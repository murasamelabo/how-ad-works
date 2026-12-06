# グループポリシー基盤の仕組み

[前の章：第41章](41-administrative-delegation.md)｜[目次](../README.md#章一覧)｜[次の章：第43章](43-gpmc.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象: Windows Server 2025 の Active Directory Domain Services（AD DS）、ドメイン参加済み Windows Server 2016/2019/2022/2025、サポート対象の Windows クライアント。

<a id="ch42-key-points" name="ch42-key-points"></a>

**この章のキーポイント**

- Active Directory（AD）の[グループポリシー](../GLOSSARY.md#term-group-policy)は、端末が必要な設定を取得して処理するプル型の基盤です。サーバーから全端末へ一斉に送信しないため、大規模な[ドメイン](../GLOSSARY.md#term-domain)での負荷集中を避け、断続的な接続環境やオフライン端末にも対応できます。
- 1つの[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）は、[AD DS](../GLOSSARY.md#term-ad-ds) の管理情報である[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC）と、[SYSVOL](../GLOSSARY.md#term-sysvol) の設定ファイル群である[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT）に分かれます。GPC は[ディレクトリ複製](../GLOSSARY.md#term-ad-replication)、GPT は分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）で届くため、編集後に片方だけが更新された[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）もあり得ます。
- 端末はリンクの場所と優先順位から GPO の候補を集め、セキュリティフィルターと Windows Management Instrumentation（WMI）フィルターで対象を絞ります。リンクされているだけで適用されるわけではありません。
- 設定を端末で処理するのは[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）です。どの GPO が選ばれたかと、拡張が設定を反映したかは別に確かめます。

**目次**

- [1. 概要：グループポリシー基盤とは何か](#ch42-overview)
  - [1.1 グループポリシー基盤とは何か](#ch42-overview-7a2f112)
  - [1.2 端末が設定を取得して処理する方式のメリット](#ch42-overview-5880e35)
  - [1.3 全体像](#ch42-overview-07c2afc)
- [2. 基本：グループポリシー基盤を成り立たせる仕組み](#ch42-basics)
  - [2.1 GPO の単位と管理・保存・適用の3つの領域](#ch42-gp-purpose)
  - [2.2 適用する GPO の一覧を作る](#ch42-gpo-selection)
  - [2.3 セキュリティフィルターと WMI フィルター](#ch42-security-wmi-filtering)
  - [2.4 ループバック処理](#ch42-loopback)
  - [2.5 処理の契機、キャッシュ、低速リンク](#ch42-processing-triggers)
  - [2.6 CSE の呼び出しと設定の消費](#ch42-cse-processing)
  - [2.7 複製と整合性](#ch42-gpo-replication)
  - [2.8 状態の確認に使う値とコマンド](#ch42-observations)
- [3. 詳細：GPC・GPT の内部構造・通信経路と既定値](#ch42-details)
  - [3.1 GPO の名前、GPC、リンク](#ch42-gpc-links)
  - [3.2 GPT の物理構造とバージョン](#ch42-gpt-versions)
  - [3.3 プロトコル、ポート、信頼境界](#ch42-protocol-boundaries)
  - [3.4 Windows Server 2025 での状態](#ch42-server-version)
  - [3.5 設定値・既定値・上限の一覧](#ch42-settings-limits)
- [4. 実機で確かめる：グループポリシーの取得・適用と設定による違い](#ch42-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch42-ho-tools)
  - [4.2 グループポリシー管理コンソールとコマンドで GPO を作成・リンクして適用を確認する](#ch42-ho-entry)
  - [4.3 GPC の属性と OU のリンクを確認する](#ch42-observe-gpc-links)
  - [4.4 SYSVOL のファイルと GPO のバージョンを確認する](#ch42-observe-gpt-versions)
  - [4.5 適用された GPO と競合した設定値を確認する](#ch42-observe-gpo-selection)
  - [4.6 フィルターと取得権限による適用の違いを確認する](#ch42-observe-security-wmi-filtering)
  - [4.7 ループバック処理で選ばれる GPO を確認する](#ch42-observe-loopback)
  - [4.8 更新時の拡張の処理をイベントで確認する](#ch42-observe-processing-triggers)
  - [4.9 GPO の取得に使う通信を確認する](#ch42-observe-protocol-boundaries)
  - [4.10 グループポリシーが失敗する段階を確認する](#ch42-gp-diagnosis)
- [まとめ](#ch42-summary)
- [参考資料](#ch42-references)

<a id="ch42-overview" name="ch42-overview"></a>

## 1. 概要：グループポリシー基盤とは何か

<a id="ch42-overview-7a2f112" name="ch42-overview-7a2f112"></a>

### 1.1 グループポリシー基盤とは何か

[第41章](41-administrative-delegation.md#ch41-overview)までの第VI部で扱った[アクセストークン](../GLOSSARY.md#term-access-token)と[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）の基盤の上で、ドメインに参加した Windows 端末へ構成やセキュリティ設定を一元配布する仕組みがグループポリシー基盤です[[1]](#ch42-ref-1)。管理者が GPO を作成してサイト・ドメイン・[組織単位](../GLOSSARY.md#term-ou)（OU）へリンクすると、端末の Group Policy Client サービス（GPSvc）が該当する GPO を選んで取得し、機能ごとの CSE が設定を適用します[[1]](#ch42-ref-1)[[2]](#ch42-ref-2)。

この基盤には、次の4つの特徴があります[[1]](#ch42-ref-1)[[2]](#ch42-ref-2)。

| 特徴 | 内容 |
| --- | --- |
| プル型の取得 | DC から設定を送信するのではなく、端末が起動・ログオン・定期更新の契機で DC から GPO を読み取る |
| 階層構造に沿った継承と上書き | ローカル・サイト・ドメイン・OU（LSDOU）の順で候補を集め、後段の設定や Enforced の規則で競合を解決する |
| 管理情報（GPC）と実体ファイル（GPT）の分離 | 識別子・バージョン・拡張のグローバル一意識別子（GUID）などの管理情報は AD DS の GPC に、設定ファイル群は SYSVOL の GPT に分けて保存する |
| 拡張（CSE）による処理の分担 | 基盤は対象 GPO の一覧構築と取得までを行い、レジストリ・セキュリティ・スクリプトなどの解釈と反映は端末の CSE が実行する |

グループポリシー基盤が実現する範囲と、対象外の条件は次のとおりです[[1]](#ch42-ref-1)[[2]](#ch42-ref-2)[[5]](#ch42-ref-5)。

| 保証すること | 保証しないこと |
| --- | --- |
| 同じリンク構造・権限・フィルター条件のもとで、LSDOU と Enforced の規則どおりに適用候補と優先順位を決めること | 編集直後に全 DC で GPC と GPT が同時にそろい、全端末へ即座に同じ設定が反映されること |
| 前回の処理から GPO の一覧とバージョンが変わっていない場合、未変更の再処理を省略して負荷を抑えること | すべての設定がバックグラウンド更新だけで直ちに反映され、再起動や再ログオンが不要であること |
| 定期的なバックグラウンド更新により、対象端末で設定の再評価と再適用を継続すること | 侵害されて管理者権限を奪われた端末に対し、ポリシーの適用を強制し続けること |

グループポリシー基盤の仕組みは、次の作業で必要になります。

- 運用：設定が反映されない原因がリンク・権限・WMI フィルター・複製遅延・CSE のいずれにあるかを切り分ける、高速ログオンや低速リンクで反映が遅れる理由を説明する
- セキュリティ：MS16-072 以降のコンピューター取得権限を壊さずに適用対象を絞る、GPO の編集権限や SYSVOL 改ざんの影響範囲を見積もる
- 移行と構成変更：OU の再編やドメインコントローラーの増設、[Group Policy Preferences](../GLOSSARY.md#term-gpp)（GPP）やモバイルデバイス管理（MDM）との併用境界を設計する

<a id="ch42-overview-5880e35" name="ch42-overview-5880e35"></a>

### 1.2 端末が設定を取得して処理する方式のメリット

端末が GPO を取得し、GPC・GPT 分離と CSE で処理する構成は、次の要件を同時に満たします[[1]](#ch42-ref-1)[[12]](#ch42-ref-12)。

- 組織の拠点（サイト）や部門（OU）の階層に合わせて設定を継承させ、下位で例外を上書きできること
- 数千から数万台の端末、低速な WAN 回線、一時的にオフラインになる端末でも動作が成り立つこと
- レジストリ設定だけでなく、セキュリティ設定、スクリプト、ソフトウェア配布など多様な設定分野を後から追加できること

この要件に対し、中央のサーバーから全端末へ常時接続で一括プッシュする方式では、オフライン端末の扱いや大規模環境での負荷集中が問題になります[[1]](#ch42-ref-1)[[12]](#ch42-ref-12)。また、すべての設定ファイルやスクリプト本体を AD DS のディレクトリデータベース（NTDS.dit）へ直接格納すると、データベース容量とディレクトリ複製の負荷が過大になります[[12]](#ch42-ref-12)。

これに対し、端末側が設定を取得するプル型と、軽量な管理情報（GPC）を AD DS に置き実体ファイル（GPT）を SYSVOL へ分離する二層構造では、オフライン端末や大規模環境での負荷を抑えながら設定を配布できます[[1]](#ch42-ref-1)[[2]](#ch42-ref-2)[[12]](#ch42-ref-12)。さらに、設定の解釈を端末側の CSE が処理する構成により、基盤本体を変えずに新しい設定分野を追加できます[[1]](#ch42-ref-1)[[16]](#ch42-ref-16)。

ただし、すべての処理が一律に動くわけではありません。ドメインに参加していない端末やドメイン設定を補う用途にはローカル GPO が単独で処理され[[15]](#ch42-ref-15)、ソフトウェア配布や[フォルダーリダイレクト](../GLOSSARY.md#term-folder-redirection)のようにログオン完了前に済ませる必要がある設定は非同期の高速ログオン最適化の例外として同期フォアグラウンド処理を要求します[[2]](#ch42-ref-2)。また、[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）は端末へ GPO を読み取らせますが、管理者が編集を書き込む先にはなりません[[1]](#ch42-ref-1)。

この方式では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 適用対象の決定と競合解決 | サイト・ドメイン・OU にまたがる複数 GPO の優先順位を一意に決め、必要に応じて継承を制御する[[14]](#ch42-ref-14)[[15]](#ch42-ref-15) | LSDOU の評価順、Enforced と Block Inheritance、適用 GPO の上限（999件）[[22]](#ch42-ref-22) |
| 適用対象の絞り込みと取得権限 | OU 構造だけでは分けられない対象を絞り、ユーザー GPO も安全に取得できるようにする[[7]](#ch42-ref-7)[[15]](#ch42-ref-15) | セキュリティフィルター（Read／Apply）、MS16-072 のコンピューター Read 要件、WMI フィルター |
| 端末単位のユーザー設定制御 | 共有端末やリモートデスクトップサーバーなどで、ログオン先コンピューターの場所に応じたユーザー設定を適用する[[2]](#ch42-ref-2) | ループバック処理（Merge／Replace） |
| 処理タイミングと回線・オフラインへの対応 | 起動・ログオンの待ち時間を抑えつつ、低速回線やオフライン時でも処理が止まらないようにする[[2]](#ch42-ref-2) | フォアグラウンド／バックグラウンド・同期／非同期、キャッシュ、低速リンク判定 |
| 多様な設定の解釈と機能への反映 | 変更があった設定だけを対応する機能へ渡し、範囲外になったときの扱いも制御する[[1]](#ch42-ref-1)[[16]](#ch42-ref-16) | 拡張 GUID による CSE の呼び出し、未変更時スキップ、機能ごとの反映・解除規則 |
| 分離された保存先の複製整合性 | AD DS 複製と DFSR で別々に運ばれる GPC と GPT のずれを検知し、編集の衝突を避ける[[1]](#ch42-ref-1)[[2]](#ch42-ref-2) | ユーザー・コンピューター別の世代番号照合、プライマリドメインコントローラー（PDC）エミュレーター優先の編集と同時編集回避 |

<a id="ch42-overview-07c2afc" name="ch42-overview-07c2afc"></a>

### 1.3 全体像

GPO の作成から保存・複製、端末での適用までの関係は、管理、保存と複製、適用の 3つの領域に分けて捉えられます（[図42-1](#figure-42-core-group-policy-08)）。

<a id="figure-42-core-group-policy-08" name="figure-42-core-group-policy-08"></a>

![図42-1 GPO を管理、保存と複製、適用の3つの領域で見る](../images/42-core-group-policy-08.png)

**図42-1**　GPO を管理、保存と複製、適用の3つの領域で見る

[図42-1](#figure-42-core-group-policy-08)のとおり、管理の領域では管理者が[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）と編集ツールで GPO の作成・リンク・設定の編集を行い、保存と複製の領域にある AD DS（GPC）と SYSVOL（GPT）へ書き込みます（①）。適用の領域では、端末の GPSvc が参照先の DC から GPC と GPT を読み取り（②）、対象となる GPO を選んで CSE を呼び出し、設定を反映して履歴とイベントを記録します。3つの領域が独立しているため、DC 上に保存された設定、端末が選択した設定、端末上に実現した設定は、同じ時点で一致するとは限りません。

<a id="ch42-basics" name="ch42-basics"></a>

## 2. 基本：グループポリシー基盤を成り立たせる仕組み

<a id="ch42-gp-purpose" name="ch42-gp-purpose"></a>

### 2.1 GPO の単位と管理・保存・適用の3つの領域

グループポリシーでは、管理者が GPO を作成して適用範囲を定め、端末側の Group Policy サービスが必要な GPO を選び、設定分野ごとのクライアント側拡張（CSE）が実際の構成を変更します。DC がディレクトリに置いた設定を一方的に端末へ配る仕組みではなく、DC への保存から複製と端末側の更新契機を経て段階的に適用されます。[[1]](#ch42-ref-1)[[2]](#ch42-ref-2)

個々の設定項目（[管理用テンプレート](../GLOSSARY.md#term-admx-adml)、セキュリティ設定、スクリプトなど）は、この基盤の上でそれぞれの CSE が解釈します。

設定が実現するかどうかは、対象の OS にその設定を処理する CSE や機能があるか、再起動や再ログオンなどの反映の条件を満たすか、必要な権限があるか、その機能が廃止されていないかで決まります。

前提知識は、AD DS のドメイン・サイト・OU、ユーザーとコンピューターの[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)、[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）です。通信面では、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）による DC 探索、[Kerberos](../GLOSSARY.md#term-kerberos)、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）、Server Message Block（SMB）を使います。OU はディレクトリ上の管理範囲であり、コンピューターの物理的な設置場所ではありません。サイトはネットワーク位置に基づく別の軸であり、ユーザー OU とコンピューター OU は独立しています。

Windows Server 2025 を導入しても、すべての端末に同じ CSE や同じ設定を使う機能があるとは限りません。サーバー OS のバージョン、クライアント OS のエディションと更新、AD DS 機能レベル、管理端末の ADMX、各 GPO の内容は別々の条件です。ADMX は管理側で設定を表示・編集するための定義であり、端末がその設定を実装しているかどうかは OS と更新で決まるため、新しい ADMX で設定できても古い OS が処理できるとは限りません。AD DS 機能レベルは DC 側の機能を制御する設定であり、メンバー端末のポリシー処理の実装とは独立しています。

Windows Server 2003 では、SYSVOL の複製に旧ファイル複製サービス（[FRS](../GLOSSARY.md#term-frs)）が使われ、管理用テンプレートには ADM の自動コピーがありました。[[12]](#ch42-ref-12) 現在は、SYSVOL の複製には DFSR を、管理用テンプレートの定義には ADMX／ADML を使います。GPO の保存先と複製、対象選択の条件、拡張による処理は、それぞれ別の段階で成否が決まります。

<a id="ch42-management-storage-client" name="ch42-management-storage-client"></a>

<a id="ch42-management-storage-client-94a6342" name="ch42-management-storage-client-94a6342"></a>

#### 2.1.1 管理の領域

GPMC は GPO の作成、リンク、委任、フィルター、バックアップ、レポートを管理します。個々の設定を編集するときは [Group Policy Management Editor](../GLOSSARY.md#term-gpo-editor) を開きます。管理端末が DC である必要はなく、リモートサーバー管理ツール（RSAT）を備えた適切な管理端末から実行できます。管理者の資格情報で AD DS と SYSVOL を読み書きするので、この通信は通常のクライアントによる読み取りとは権限が異なります。[[3]](#ch42-ref-3)

編集用の Microsoft 管理コンソール（MMC）拡張は、旧来「サーバー側拡張」と呼ばれます。この名称は管理側の拡張という意味であり、拡張の DLL が必ず DC 上で動くという意味ではありません。編集する側と処理する側は別なので、管理端末の編集拡張が設定を保存できても、対象端末に対応する CSE がなければ設定は実現しません。反対に、管理端末で設定の名前が表示できなくても、端末が既存の設定ファイルを処理できる場合があります。

<a id="ch42-management-storage-client-c9f77e6" name="ch42-management-storage-client-c9f77e6"></a>

#### 2.1.2 保存と複製の領域

ドメイン GPO は AD DS の Group Policy Container（GPC）と SYSVOL の Group Policy Template（GPT）で構成される論理的な単位です。GPC は GPO の識別、状態、バージョン、拡張情報、GPT への参照などを持ち、GPT は [Registry.pol](../GLOSSARY.md#term-registry-pol)、セキュリティテンプレート、スクリプトなどのファイルを収めています。拡張によっては AD DS にも固有のオブジェクトを持ちます。[[1]](#ch42-ref-1)[[12]](#ch42-ref-12)

GPC と GPT は独立に複製されます。GPC は AD DS の複製で、GPT は SYSVOL の複製（DFSR）で運ばれます。SYSVOL の複製に FRS を使う構成については、FRS に対応する最後の Long-Term Servicing Channel（LTSC）が Windows Server 2016 であり、2019以降の DC を導入する前に DFSR へ移行する必要があります（[第13章 2.7節](13-sysvol-dfsr.md#ch13-frs-migration)）。Windows Server 2025環境の SYSVOL は DFSR を前提とします。AD DS 複製が健全でも SYSVOL が健全とは限らず、SYSVOL 共有にファイルが見えても GPC が整合しているとは限りません。この独立性が、編集直後だけ一部端末で結果が異なる現象の重要な原因になります。[[2]](#ch42-ref-2)[[10]](#ch42-ref-10)

<a id="ch42-management-storage-client-73c9dce" name="ch42-management-storage-client-73c9dce"></a>

#### 2.1.3 適用の領域

Windows Server 2003 までは Winlogon が Userenv.dll の中の CSE を呼び出していましたが、現在の Windows では Group Policy Client サービス（GPSvc）が処理の中心であり、詳細ログも GPSvc のログとして記録されます。[[5]](#ch42-ref-5) 対話ログオン機構、サービス、拡張、各機能のプロセスが協調して動作し、拡張を実装するホストや DLL は拡張によって異なる場合があります。[[1]](#ch42-ref-1)

基盤の主要な仕事は処理開始条件の判定、対象 GPO 一覧の構築、アクセスとフィルターの評価、拡張ごとの変更一覧・範囲外一覧の準備、CSE 呼び出し、処理履歴とイベントの記録です。基盤は設定の中身を解釈しません。セキュリティテンプレートの項目をローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）へどう適用するか、スクリプトが何を変更するかは、それぞれの CSE が決めます。管理端末、DC、適用する端末にこれら 3つの領域がどのように配置され、GPC と GPT が運ばれるかを[図42-2](#figure-42-core-group-policy-01)に示します。

<a id="figure-42-core-group-policy-01" name="figure-42-core-group-policy-01"></a>

![図42-2 GPC と GPT の保存先と、編集から読み取りまでの経路](../images/42-core-group-policy-01.png)

**図42-2**　GPC と GPT の保存先と、編集から読み取りまでの経路

[図42-2](#figure-42-core-group-policy-01)が示すように、管理端末から編集先の DC-A、参照先の DC-B を経て適用先の端末へ届くまで、GPC と GPT は別の経路で動きます。どの DC も AD DS に GPC、SYSVOL に GPT を持ち、GPC の `gPCFileSysPath` 属性が GPT の場所を参照します（[3.1.2節](#ch42-gpc-links-1a45ded)）。編集から読み取りまでの流れは次の順に進みます。

1. 管理端末の GPMC と編集ツールが、DC-A の GPC を LDAP で、GPT を SMB で書き換えます。
2. GPC は AD DS の複製で、GPT は SYSVOL の複製（DFSR）で、別々に DC-B へ届きます。
3. 適用する端末の Group Policy Client サービス（GPSvc）が、参照する DC-B から GPC を LDAP で、GPT を SMB で読みます。

管理者が書き込む DC と端末が読み取る DC は同じとは限らず、その間を二本の別々の複製がつなぎます。AD DS と SYSVOL は別々に書き込まれ、別々に複製されるので、片方だけが新しい状態になる時間があり、両者を1つのトランザクションのように扱うことはできません。端末は1つの GPO として両方を使うため、調べるときは、端末が参照した DC の GPC と GPT の両方を見ます。

さらに詳しく：[3.1 GPO の名前、GPC、リンク](#ch42-gpc-links)、[3.2 GPT の物理構造とバージョン](#ch42-gpt-versions)、[3.4 Windows Server 2025 での状態](#ch42-server-version)、[3.5 設定値・既定値・上限の一覧](#ch42-settings-limits)

実機で確かめる：[4.10.3 読み取り中心の診断例](#ch42-gp-diagnosis-71e951c)

<a id="ch42-gpo-selection" name="ch42-gpo-selection"></a>

### 2.2 適用する GPO の一覧を作る

端末の Group Policy サービスは、自身のコンピューターオブジェクトとログオンユーザーが属するサイト、ドメイン、OU に付いたリンクを読み、適用の候補となる GPO の一覧を作ります。

<a id="ch42-gpo-selection-26f4135" name="ch42-gpo-selection-26f4135"></a>

#### 2.2.1 コンピューター側とユーザー側

コンピューター構成はコンピューターオブジェクトを起点に選びます。ユーザー構成は通常ユーザーオブジェクトを起点に選びます。ログオンしたユーザーがコンピューター OU の配下へ移動するわけではありません。例えばサーバー OU にコンピューターだけを置き、そこへユーザー設定だけの GPO をリンクしても、通常処理ではそのユーザー設定は対象ユーザーへ適用されません。コンピューターとユーザーが異なる OU にあるときの適用対象の違いを[図42-3](#figure-42-core-group-policy-11)に示します。

<a id="figure-42-core-group-policy-11" name="figure-42-core-group-policy-11"></a>

![図42-3 ユーザーの構成を選ぶ起点はユーザーの OU](../images/42-core-group-policy-11.png)

**図42-3**　ユーザーの構成を選ぶ起点はユーザーの OU

[図42-3](#figure-42-core-group-policy-11)では、コンピューターを置く `OU=Servers` とユーザーを置く `OU=Sales` が分かれている場合、`OU=Servers` にリンクしたコンピューター設定の GPO はコンピューターに、`OU=Sales` にリンクしたユーザー設定の GPO はユーザーにそれぞれ適用される関係を示しています。一方、`OU=Servers` にユーザー設定だけの GPO をリンクしても、ユーザーオブジェクトはその OU に存在しないため、通常処理では対象ユーザーへ届きません。ログオン先コンピューターの場所を基準にユーザー設定を選ぶ方法は、[2.4節](#ch42-loopback)のループバック処理で扱います。

ここでいうサイトは処理するコンピューターのネットワーク位置に関連し、サイトオブジェクトは構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）に保存されます。ユーザーに「所属サイト」という OU のような固定の親子関係があるわけではありません。VPN 接続、サブネット定義、DC 探索結果を変えるとサイト関連の候補が変わる可能性があります。サイト判定の誤りは DC の選択だけでなく、サイトにリンクした GPO の範囲にも影響します。

一覧構築は大まかに、対象の識別と DC 探索、サイト・ドメイン・OU 階層の参照、リンクと継承の整理、GPO 状態とアクセス権の確認、WMI フィルターの評価、CSE 別の一覧作成という順で処理します。具体的には、サイト・ドメイン・OU の各管理範囲（SOM）に記録されたリンク一覧属性（`gPLink`）と継承ブロック属性（`gPOptions`）を読んで無効のリンクを外し、リンクされた GPO をドメインごとに LDAP で検索し、そのあとでアクセス権を検査し、WMI フィルターを評価します[[14]](#ch42-ref-14)（属性の書式は[3.1.4節](#ch42-gpc-links-2f638bb)で扱います）。ここに挙げた順は条件評価の依存関係であり、実装のすべての LDAP 要求がこの順に 1回ずつ発生するわけではありません。[[1]](#ch42-ref-1)[[2]](#ch42-ref-2)

1つのユーザーアカウントまたはコンピューターアカウントに対して処理できる GPO の上限は、それぞれ 999件です。この上限を超える数の GPO は処理できないため、GPO を細かく分けすぎないようにしてください。[[22]](#ch42-ref-22)

<a id="ch42-gpo-selection-3ab2f9e" name="ch42-gpo-selection-3ab2f9e"></a>

#### 2.2.2 LSDOU と競合解決

基本の順序は Local、Site、Domain、OU です。OU は上位から下位へ進み、対象オブジェクトを直接含む OU のリンクが通常最後になります。同一サイト・ドメイン・OU 内では、GPMC でリンク順序の数値が小さいほど優先度が高く、リンク順序1が通常最も後で結果へ反映されます。[[2]](#ch42-ref-2)[[3]](#ch42-ref-3)

この順序は「GPO 全体を最後の1つで置き換える」という意味ではありません。互いに異なる設定は共存します。同じ設定に対する競合は拡張の規則で解決されます。レジストリの1つの値を設定する場合と、ファイアウォール規則を複数追加する場合と、制限されたグループのメンバー一覧を定義する場合では結合の意味が違います。常に単純な辞書の上書きで説明できるわけではありません。

例として、ドメイン GPO で設定 X を有効、親 OU で設定 Y を有効、子 OU で設定 X を無効にしたとします。通常の継承なら X は子 OU 側が優先し、Y は親 OU から残ります。子 OU に X の定義がなければ、子 OU の GPO が存在するだけでドメインの X が消えることはありません。設定を「未構成」にすることは上位の定義を拒否する操作ではありません。この例での評価順と競合の解決結果を[図42-4](#figure-42-core-group-policy-05)に示します。

<a id="figure-42-core-group-policy-05" name="figure-42-core-group-policy-05"></a>

![図42-4 設定の競合を LSDOU の順に解決する例](../images/42-core-group-policy-05.png)

**図42-4**　設定の競合を LSDOU の順に解決する例

[図42-4](#figure-42-core-group-policy-05)のとおり、ポリシーはローカル、サイト、ドメイン、親 OU、子 OU の順に評価され、後から処理された定義が競合時に優先されます。そのため、設定 X はドメインの有効を子 OU の無効が上書きして最終的に無効となり、親 OU だけが定義している設定 Y は上書きされずに残ります。異なる設定は共存し、子 OU に GPO がリンクされているだけで上位の定義が消えることはありません。上位リンクに Enforced が付いた場合や下位 OU で Block Inheritance が有効な場合は、通常の継承順とは異なる結果になります。

「コンピューター設定がユーザー設定より優先する」という説明は、HKLM のすべての値が HKCU を機械的に上書きするという意味ではありません。同じ機能にコンピューター側とユーザー側の設定がある場合は、その機能の仕様が優先順位を決めます。LSDOU の順序が決めるのは、それぞれの適用一覧の組み立てです。

実機で確かめる：[4.5.1 上位の 2つの GPO の値が両方残る](#ch42-screen-verify-36-05-a-section)、[4.5.2 適用された GPO の一覧（gpresult）](#ch42-screen-verify-36-05-b-section)、[4.5.3 子 OU の GPO で X を無効にした後](#ch42-screen-verify-36-05-c-section)

<a id="ch42-gpo-selection-94f0d5a" name="ch42-gpo-selection-94f0d5a"></a>

#### 2.2.3 Enforced と Block Inheritance

Enforced は GPO リンクの属性であり、そのリンク経路の設定を下位コンテナーの競合設定で上書きさせません。Block Inheritance はコンテナーの属性であり、通常の上位リンクからの継承を止めます。Enforced のリンクはこのブロックに遮断されません。[[2]](#ch42-ref-2) Block Inheritance を設定した子 OU にどのリンクが届くかを、子 OU へ届き得る 4種類のリンクで比べると、次の表のとおりです。

| リンク | ブロックなし | Block Inheritance あり |
| --- | --- | --- |
| ドメインの通常のリンク | 候補に残る（通常の継承） | 外れる（ブロックされる） |
| ドメインの Enforced のリンク | 候補に残る（Enforced として継承） | 残る（Enforced は止まらない） |
| 親 OU の通常のリンク | 候補に残る（通常の継承） | 外れる（ブロックされる） |
| 子 OU への直接のリンク | 候補に残る | 残る（直接のリンクは止まらない） |

表のとおり、ブロックなしでは 4種類のリンクがすべて子 OU の候補に入りますが、子 OU で Block Inheritance を設定すると、ドメインと親 OU の通常のリンクは継承から外れます。一方、Enforced が付いたリンクと子 OU へ直接リンクした GPO はブロックの影響を受けずに残ります。なお、候補に残ったリンクも、その後に Read・Apply、WMI フィルター、GPO 状態の評価を受けます。

Enforced と Block Inheritance を「強制」という一語にまとめると、障害調査を誤ります。Enforced が変えるのは、競合する設定があるときのリンクの優先順位と、Block Inheritance で外されないことの2点です。リンクが無効、対象側が無効、必要な Read/Apply が不足、WMI フィルターが偽のいずれかに当てはまる GPO は、Enforced であっても適用対象の一覧から除かれます。Enforced はアクセス制御リスト（ACL）を突破する特権でも対象 OS へ機能を追加する仕組みでもないため、Enforced の表示だけで適用を断定できません。

Block Inheritance は、端末が SOM 一覧（OU・ドメイン・サイト）を下位から上位へたどるときにコンテナーの継承ブロック属性（`gPOptions`、[3.1.4節](#ch42-gpc-links-2f638bb)）を見て、それより上位のコンテナー（親 OU・ドメイン・サイト）から届く Enforced でないリンクを外す仕組みです。[[14]](#ch42-ref-14) その OU へ直接リンクした GPO は止めません。また、ローカル GPO は AD の SOM 一覧とは別に処理されるため、Block Inheritance では止まりません。[[2]](#ch42-ref-2)の概要には Local も含めた列挙がありますが、プロトコル仕様[[14]](#ch42-ref-14)で Block Inheritance の対象になるのは AD の SOM です。ローカル GPO の処理を止めるには、専用のポリシー「Turn off Local Group Policy Objects processing」（`DisableLGPOProcessing`）を使います。[[13]](#ch42-ref-13)

同じ適用一覧に入る複数の Enforced リンクが同じ設定を競合して定義した場合、同一コンテナー内ではリンク順序 1 側の優先度が高いです。異なる階層間では、通常の非 Enforced リンクが下位の OU を優先するのとは逆に、Enforced リンクは上位の階層が優先します。例えばドメインと子 OU の双方のリンクを Enforced にして同じレジストリ値を異なる値へ設定したなら、両方が適用条件を満たす同じ一覧ではドメイン側が優先します。[[14]](#ch42-ref-14)

処理の順序としては、対象識別名（[DN](../GLOSSARY.md#term-dn)）の直接の OU から親 OU、ドメイン、サイトの順に SOM 一覧を組み立て、非 Enforced のリンク一覧を先に、Enforced のリンク一覧をその後に結合します。非 Enforced 側は通常の上位から下位へ、Enforced 側は下位から上位へ結果へ反映する順序になるため、上位の強制設定が後で優先します。この順序でも Read/Apply、WMI、GPO 状態の確認は省略されず、集合・一覧・ACL などの結合規則は引き続き CSE と設定の仕様に従います。実機では GPMC の Group Policy Inheritance と結果レポートの Winning GPO を併用して確認します。[[14]](#ch42-ref-14)

<a id="ch42-observe-disable-local-gpo-reg" name="ch42-observe-disable-local-gpo-reg"></a>

#### 2.2.4 ローカル GPO 処理制御（DisableLGPOProcessing）のレジストリ設定の表示

ローカル GPO 処理を無効化する `DisableLGPOProcessing` はクライアント端末の `HKLM:\SOFTWARE\Policies\Microsoft\Windows\System` に記録されます（既定値は[3.5節](#ch42-settings-limits)）。CSE ごとの未変更時再処理 `NoGPOListChanges` は `HKLM:\SOFTWARE\Policies\Microsoft\Windows\Group Policy\<CSE-GUID>` 配下に置かれます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System' -ErrorAction SilentlyContinue |
    Select-Object DisableLGPOProcessing |
    Format-List
Get-ChildItem 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Group Policy' -ErrorAction SilentlyContinue |
    ForEach-Object { Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue | Select-Object PSChildName,NoGPOListChanges } |
    Format-Table -AutoSize
```

<a id="ch42-screen-verify-36-26" name="ch42-screen-verify-36-26"></a>

![画面42-1 Policies\Microsoft\Windows\System の DisableLGPOProcessing 確認](../images/captures/VERIFY-42-26.png)

**画面42-1**　Policies\Microsoft\Windows\System の DisableLGPOProcessing 確認

[画面42-1](#ch42-screen-verify-36-26)では、1つ目のコマンド（`SOFTWARE\Policies\Microsoft\Windows\System` の `DisableLGPOProcessing`）にも 2つ目のコマンド（`SOFTWARE\Policies\Microsoft\Windows\Group Policy` 配下の各 CSE キーの `NoGPOListChanges`）にも出力がありません。ローカル GPO 処理の無効化（「Turn off Local Group Policy Objects processing」）も、CSE ごとの未変更時再処理（`NoGPOListChanges`）も未構成であり、既定状態で動作していることが分かります。

| 「Turn off Local Group Policy Objects processing」の状態 | `DisableLGPOProcessing` の値 | ローカル GPO（`gpedit.msc`）の扱い |
| --- | --- | --- |
| 未構成／無効（既定） | 値なし（または `0`） | LSDOU の先頭（Local）としてローカル GPO の設定も評価される |
| 有効（ドメイン GPO から設定） | `1` | すべてのローカル GPO の処理がスキップされ、ドメイン側の設定だけが評価される |

さらに詳しく：[3.1.4 リンクは GPO ではなく管理範囲の側の属性](#ch42-gpc-links-2f638bb)、[3.5 設定値・既定値・上限の一覧](#ch42-settings-limits)

実機で確かめる：[4.5 適用された GPO と競合した設定値を確認する](#ch42-observe-gpo-selection)、[4.3.7 Enforced と Block Inheritance の組み合わせで継承結果が変わることを確認する](#ch42-observe-enforced-vs-block)

<a id="ch42-security-wmi-filtering" name="ch42-security-wmi-filtering"></a>

### 2.3 セキュリティフィルターと WMI フィルター

リンクから集めた候補は、そのまま適用されるわけではありません。GPO の ACL によるセキュリティフィルターと、端末で評価する WMI フィルターが、候補をさらに絞ります。リンクから集めた候補が実際の適用対象へ絞り込まれる流れを[図42-5](#figure-42-core-group-policy-02)に示します。

<a id="figure-42-core-group-policy-02" name="figure-42-core-group-policy-02"></a>

![図42-5 適用候補が絞り込まれる流れ](../images/42-core-group-policy-02.png)

**図42-5**　適用候補が絞り込まれる流れ

[図42-5](#figure-42-core-group-policy-02)から分かるとおり、リンクと継承で集めた候補は、GPO の状態、アクセス許可（セキュリティフィルター）、WMI フィルターの順に評価され、条件が偽の GPO は適用対象から外れます。WMI フィルターの評価そのものが失敗した場合は、失敗の種類によって扱いが異なります（[2.3.4節](#ch42-security-wmi-filtering-1367c86)）。すべての条件を通過した GPO だけが、CSE ごとの一覧（変更された GPO、範囲外の GPO、処理の条件）として渡されます。Enforced が作用するのは競合時の優先順位と Block Inheritance の影響であり、権限や WMI の評価を省略させる仕組みではありません。対象外になった理由は、結果レポートとイベントで確認します。

<a id="ch42-security-wmi-filtering-d14147e" name="ch42-security-wmi-filtering-d14147e"></a>

#### 2.3.1 適用を許可する権利

通常の GPO 適用には、対象プリンシパルの Read と Apply Group Policy の両方の権利が必要です。GPMC の Security Filtering に対象グループを追加することは、リンクから到達する候補にアクセス制御上の条件を加えることであり、OU の全オブジェクトをそのグループに移すことではありません。[[2]](#ch42-ref-2)[[7]](#ch42-ref-7)[[15]](#ch42-ref-15)

グループの[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）は、ログオン時にアクセストークンへ入り、Kerberos のチケットにも入ります（トークンの生成順序は[第37章 2.4節](37-access-tokens.md#ch37-logon-token)）。グループにユーザーを追加しても、反映されるのは新しい認証情報を得てプロセストークンを作り直した時点からであり、既存のプロセストークンや発行済みのチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）はそのまま残ります。

コンピューターの所属を変えた場合も、新しい認証情報を得るまでは既存のチケットや接続に反映されません[[21]](#ch42-ref-21)。そのため、再起動後の結果や、AD でそのグループに入っているという確認だけでは、今回の GPO の取得が新しい所属で行われたかを判断できません。判断するには、今回の取得に使ったチケットの内容と接続を調べてください。チケットを削除すると既存のセッションの状態が変わるので、削除しないでください。

実機で確かめる：[4.6.7 コンピューター対象グループによる GPO セキュリティフィルター構成を確認する](#ch42-observe-computer-secfilter)

Deny は意図せず広い範囲へ適用されるため、Allow を必要な対象に限定します。Authenticated Users には、ユーザーだけでなくコンピューターも含まれます。たとえばコンピューターを除外する目的で Authenticated Users に Read の Deny を設定すると、そこに含まれる利用者も GPO を読めなくなり、本来の適用対象の取得まで妨げます。[実効アクセス](../GLOSSARY.md#term-effective-access)を評価し、取得する主体と適用を受ける主体を別に考えます。

<a id="ch42-security-wmi-filtering-5f81b20" name="ch42-security-wmi-filtering-5f81b20"></a>

#### 2.3.2 MS16-072以降のユーザー GPO の取得

2016年6月14日の MS16-072は、ユーザーの GPO を取得する通信をユーザーのセキュリティコンテキストからコンピューターのセキュリティコンテキストへ変更しました。現在サポートされる Windows は、すべてこの動作です。ユーザー設定を適用するには、ユーザー側の適用条件に加えて、ログオン先コンピューターがその GPO を Read できなければなりません。[[7]](#ch42-ref-7)

ユーザー限定の GPO では、適用を受けるユーザーグループに Read と Apply Group Policy を与え、取得するコンピューター群には Read だけを与える役割分離が可能です。コンピューターに必要なのは取得のための Read だけであり、Apply Group Policy まで与える必要はありません。GPMC の `Delegation`（委任）タブで Read だけを与える方法と、Security Filtering へ追加して Read と Apply の両方を与える方法は結果が違います。取得するだけのコンピューターに Security Filtering を使うと、そのコンピューターまで適用対象になってしまうため、役割分離をしたいときは `Delegation` タブで Read だけを与えます。ユーザー限定の GPO において、取得する側と適用を受ける側にそれぞれ必要な権限を[図42-6](#figure-42-core-group-policy-13)に示します。

<a id="figure-42-core-group-policy-13" name="figure-42-core-group-policy-13"></a>

![図42-6 ユーザー限定の GPO に必要な権限](../images/42-core-group-policy-13.png)

**図42-6**　ユーザー限定の GPO に必要な権限

[図42-6](#figure-42-core-group-policy-13)のとおり、ユーザー限定の GPO ではコンピューターとユーザーで役割と権限を分けます。まずログオン先のコンピューターが GPO を取得できるように、Delegation でコンピューター群に Read だけを付与します。次に適用を受けるユーザーには、Security Filtering で Read と Apply を付与します。端末側に Read がないと GPC が検索結果に返らず、アクセス拒否と表示されないまま対象外になります。逆に、端末を Security Filtering に入れると Apply まで付いてしまい、そのコンピューター自身も適用対象になってしまいます。

例として、営業ユーザー用 GPO から Authenticated Users を Security Filtering で削除し、営業ユーザーグループだけを追加したとします。ユーザーは Apply を持っていても、端末が Read を失うと取得に失敗し得ます。解決策は必要な端末グループ、Domain Computers、または Authenticated Users へ Read を与える設計であり、ユーザー限定の意図を壊して全員に Apply を戻すことではありません。[[7]](#ch42-ref-7)

Domain Computers だけでは、別ドメインのコンピューターや DC など対象構成のすべてを表していない可能性があります。必要な読み取り集合を実際のログオン先に合わせて定めます。DC には Enterprise Domain Controllers の既定の Read があるため（[画面42-21a](#ch42-screen-verify-36-06-a)）、同じ設定でもメンバー端末と症状が異なることがあります。DC で GPO が正常に適用されていても、ACL が正常だとは限りません。

GPT ファイルにも必要な読み取り権限が要ります。GPMC は GPO の AD と SYSVOL の許可を一体として管理しますが、直接の NT File System（NTFS）変更や継承破損で両側がずれる場合があります。Read を追加して解決しないときは、GPC と GPT の実効アクセスを個別に調べてください。

実機で確かめる：[4.6.1 利用者だけをフィルターにした GPO の Delegation（委任）タブ](#ch42-screen-verify-36-06-a-section)、[4.6.2 端末に Read がないときの gpresult](#ch42-screen-verify-36-06-b-section)、[4.6.3 Domain Computers に Read を加えた Delegation（委任）タブ](#ch42-screen-verify-36-06-c-section)、[4.6.4 Read を加えた後の gpresult](#ch42-screen-verify-36-06-d-section)

<a id="ch42-security-wmi-filtering-fcbfa0c" name="ch42-security-wmi-filtering-fcbfa0c"></a>

#### 2.3.3 管理権限との違い

GPO を編集する権限は GPO のアクセス許可、OU へリンクする権限は OU 側のリンク情報（gPLink）への書き込み、端末が適用する権限は GPO の Apply Group Policy というように、与える場所が別です。編集権限・リンク権限・適用権限は互いに独立しているため、GPO の編集権限だけで全 OU の gPLink を変更したり、OU のリンク権限だけで GPO の内部設定を編集したりすることはできません。同様に、Read と Apply を持つ一般ユーザーであっても編集権限は別に管理されます。[[3]](#ch42-ref-3)

ただし GPO 編集の委任は強力な権限です。GPO を編集できる者は、適用先の端末でスクリプトを SYSTEM として実行させたり、ユーザー権利、サービス、セキュリティ設定を変更したりできます。そのため、DC にリンクした GPO と特権管理端末用の GPO、およびそれらの GPT フォルダーに対する書き込み権限は、適用先の端末の管理者権限と同等のものとして管理してください。

<a id="ch42-security-wmi-filtering-1367c86" name="ch42-security-wmi-filtering-1367c86"></a>

#### 2.3.4 WMI フィルター

WMI フィルターは対象コンピューターで評価する WMI Query Language（WQL）条件であり、本体はドメインの `CN=SOM,CN=WMIPolicy,CN=System` 配下に `msWMI-Som` クラスのオブジェクトとして保存されます。フィルターに複数のクエリがあるときは、すべてのクエリが結果を返したときだけ対象になります。[[19]](#ch42-ref-19) ユーザー GPO へ関連付けた場合も、ユーザー属性の LDAP フィルターを評価するのではなくログオン先コンピューターの WMI データを使います。フィルターは GPO 全体の対象を絞り、個々の設定の一部だけを選ぶ仕組みではありません。Preferences の Item-level targeting とは別です。[[2]](#ch42-ref-2)

WMI フィルターのクエリ本体は GPO の中ではなくドメイン内の専用オブジェクト（`msWMI-Som`）に保存され、GPO の GPC 側は `gPCWQLFilter` 属性による参照だけを持ちます（属性の具体的な書式は[3.1.2節](#ch42-gpc-links-1a45ded)）。GPC と WMI フィルター本体の参照関係、および端末側での評価の流れを[図42-7](#figure-42-core-group-policy-14)に示します。

<a id="figure-42-core-group-policy-14" name="figure-42-core-group-policy-14"></a>

![図42-7 WMI フィルターの本体と、ログオン先での評価](../images/42-core-group-policy-14.png)

**図42-7**　WMI フィルターの本体と、ログオン先での評価

[図42-7](#figure-42-core-group-policy-14)のように、GPC の `gPCWQLFilter` 属性は WQL 本文を保持する `msWMI-Som` オブジェクトを参照し、端末はその WQL を自身の WMI データに対して評価します。たとえば `ProductType = 1` のコンピューターだけを対象とするフィルターでは、ワークステーションの `CLIENT01` は条件が成立して適用され、メンバーサーバーの `SRV01` は不成立となって対象外になります。ユーザー GPO に付けた場合でも、評価対象になるのはログオン先のコンピューターです。

1つの GPO へ関連付けられる WMI フィルターは1つですが、1つのフィルターを複数 GPO で共有できます。複数クエリを持つフィルターでは、それぞれの条件を満たす必要があります。[[19]](#ch42-ref-19) フィルターを共有すると、GPO ごとにフィルターを複製する場合より管理は容易になりますが、1 つのフィルターの編集が、共有する多数の GPO の結果に影響します。

対象 OS、ProductType、機能の有無などに基づく条件は有用ですが、WMI 取得には処理コストと障害のリスクが伴います。クエリが遅い、プロバイダーが応答しない、対象クラスがない、文字列比較の条件が誤っている場合は、ポリシーの適用対象とログオン時間に影響します。OS バージョンの文字列表現だけで後続バージョンの大小を推論すると、桁数や表記の違いを誤る可能性があります。

ソフトウェアの有無を `Win32_Product` で判定すると、WMI が Windows Installer のすべての製品を列挙し、整合性の確認と修復も始めるため、起動やログオンが遅くなり、製品ごとにイベント 1035 が記録されることがあります[[24]](#ch42-ref-24)。WMI フィルターには必要最小限の条件を指定し、代表端末で応答時間を確かめてください。OU やセキュリティグループで条件を表せる場合は、WMI の問い合わせが必要かを先に判断してください。

モデリングで WMI 条件を仮定して得た結果は、実機がその時点で同じクエリ結果を返した証拠ではありません。WMI フィルターのクエリが結果を返さないとき、その GPO は適用対象外になります。一方、LDAP でフィルター情報を取得できない場合はフィルター評価が省略されて許可扱いになり、クライアント側のローカルエラーで評価できない場合はポリシー処理が中断されてイベントが記録されます[[29]](#ch42-ref-29)。実際の扱いは、結果レポートとイベントに出る理由で確かめます。

さらに詳しく：[3.1.2 GPC にあるメタデータ](#ch42-gpc-links-1a45ded)、[3.4 Windows Server 2025 での状態](#ch42-server-version)

実機で確かめる：[4.6 フィルターと取得権限による適用の違いを確認する](#ch42-observe-security-wmi-filtering)、[4.6.5 WMI フィルターの本体（msWMI-Som）を Get-ADObject で読んだ出力](#ch42-screen-verify-36-07-a-section)、[4.6.6 ワークステーションでの gpresult（適用）](#ch42-screen-verify-36-07-c-section)

<a id="ch42-loopback" name="ch42-loopback"></a>

### 2.4 ループバック処理

ここまでの絞り込みでは、ユーザーの構成はユーザーのいる OU のリンクから選ばれます。ループバック処理は、ユーザーがログオンしたコンピューターの場所に応じて、ユーザーの構成を足したり置き換えたりします。

<a id="ch42-loopback-eb37f5c" name="ch42-loopback-eb37f5c"></a>

#### 2.4.1 なぜ必要か

共有端末、教室、キオスク、Remote Desktop Services（RDS）セッションホストでは、ユーザーの所属部署よりログオン先の役割に合わせてユーザー環境を制限したいことがあります。このときコンピューター設定でループバック処理を有効にし、コンピューターを起点に選ばれる GPO の User Configuration をユーザーへ反映できます。[[2]](#ch42-ref-2)

ループバック処理で変わるのは、ユーザー設定の GPO を取得するリンク元だけです。HKCU へ適用する設定は、そのまま HKCU へ適用されます。ここでいう「コンピューター側の GPO」は、その GPO の Computer Configuration ではなく、コンピューターの場所から候補になる GPO を指します。

<a id="ch42-loopback-8851aaa" name="ch42-loopback-8851aaa"></a>

#### 2.4.2 Merge

Merge では通常のユーザー側一覧を取得した後、コンピューターの場所から取得した一覧のユーザー設定を追加します。通常ユーザーの部署別設定を維持しつつ、共有端末向けの設定が競合部分で優先する設計に向きます。Merge で作られるのは適用する GPO の一覧です。同じ設定が競合したときにどちらの値が残るかは、一覧の順序を踏まえて、各 CSE の処理規則が決めます。[[2]](#ch42-ref-2)

例えば利用者の OU から印刷環境とデスクトップ設定を選び、セッションホスト OU から操作制限を選びます。操作制限が同じユーザー設定を定義するなら後者が通常優先しますが、未定義の設定は前者から残ります。上位の Enforced リンク、各 GPO の Security Filtering、WMI 条件は別途評価対象です。

<a id="ch42-loopback-95e1543" name="ch42-loopback-95e1543"></a>

#### 2.4.3 Replace

Replace では通常のユーザー側一覧を用いず、コンピューターの場所を起点にした一覧の User Configuration を使います。端末役割で一貫したユーザー環境を作る用途に向きますが、ユーザー OU に置いた重要設定も通常一覧から外れます。ループバックを有効にしただけで、それまでのユーザー設定がすべて希望どおりの既定値へ戻るとは限りません。変わるのは選ばれる GPO の一覧であり、すでに書き込まれた値を戻すかどうかは各 CSE の解除の規則に従うためです。

Replace で一覧から外れた GPO の設定は、CSE の除去の規則によって消える場合も残る場合もあります（[4.10.2節](#ch42-gp-diagnosis-7a6743b)）。そのため、除去後に残る設定、GPO 以外の管理手段が維持する設定、ユーザーの通常設定は個々に確認します。Replace はドメインユーザーの権限や所属グループを置き換えるものでも、ログオン先を別ドメインにするものでもありません。

通常（未構成）、Merge、Replace の各モードで、ユーザー設定の GPO を選ぶ一覧の使い方は次の表のように変わります。

| ユーザー設定の GPO を選ぶ一覧 | 通常（未構成） | Merge | Replace |
| --- | --- | --- | --- |
| コンピューター側（ログオン先の OU などのリンク） | 使わない | 使う（競合では優先する） | 使う（この一覧だけを使う） |
| ユーザー側（ユーザーの OU などのリンク） | 使う | 使う（競合しない設定が残る） | 使わない（一覧から外れる） |

表のとおり、ループバック処理のモードによって、ユーザー設定の GPO をユーザー側（ユーザーの OU などのリンク）から取得するかコンピューター側（ログオン先の OU などのリンク）から取得するかが変わります。未構成ではユーザー側だけを使い、Merge では両方を使ったうえで競合時にコンピューター側を優先します。Replace ではコンピューター側だけを使い、ユーザー側の一覧は適用されません。変わるのはユーザー設定の GPO を取得するリンク元だけであり、HKCU へ適用する設定自体はそのまま HKCU へ反映されます。

実機で確かめる：[4.7.1 ループバック未構成を確認する](#ch42-screen-verify-36-08-a-section)

<a id="ch42-loopback-dfec591" name="ch42-loopback-dfec591"></a>

#### 2.4.4 2つの対象の確認

まず、ループバックを有効にするコンピューター設定が対象端末に実際に適用されていることを確かめてください。これが適用されていなければ、コンピューターの場所から GPO が選ばれず、ユーザー設定の一覧は通常のままだからです。次に、選ばれた GPO のユーザー設定が対象ユーザーに適用できることを確かめてください。取得用のコンピューター Read、ユーザー側 Apply、ユーザー構成が有効であることを確認してください。コンピューター用とユーザー用の設定を別の GPO に分ける場合も、それぞれの GPO で使う側（コンピューター構成またはユーザー構成）を無効にしてはいけません。無効にした側の設定は処理されないからです。[[7]](#ch42-ref-7)

特定利用者にだけ共有端末のユーザー制限を適用する場合は、ログオン先の条件と利用者条件を両方設計します。GPO 名に「RDS」と付いていることや、Security Filtering に端末があることは、その GPO が候補になる条件の一部にすぎません。ログオンしたユーザーが読み取りと適用の権限を持つか、通常の一覧とどう結合されるかは別に決まるため、これだけではユーザー側の適用を証明できません。GPMC Modeling は仮説の検査に使い、実際の利用者・端末の組合せは Results で確認してください。[[8]](#ch42-ref-8)

<a id="ch42-observe-gpo-loopback-mode-reg" name="ch42-observe-gpo-loopback-mode-reg"></a>

#### 2.4.5 ループバック処理モード（UserPolicyMode）のレジストリ設定の表示

ループバック処理モードを表す `UserPolicyMode` とクロスフォレストポリシー許可設定（`AllowX-ForestPolicy-and-RUP`）は、クライアント端末の `HKLM:\SOFTWARE\Policies\Microsoft\Windows\System` に格納されます（既定値は[3.5節](#ch42-settings-limits)）。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System' -ErrorAction SilentlyContinue |
    Select-Object UserPolicyMode,'AllowX-ForestPolicy-and-RUP' |
    Format-List
```

<a id="ch42-screen-verify-36-19" name="ch42-screen-verify-36-19"></a>

![画面42-2 Policies\Microsoft\Windows\System の UserPolicyMode 設定確認](../images/captures/VERIFY-42-19.png)

**画面42-2**　Policies\Microsoft\Windows\System の UserPolicyMode 設定確認

[画面42-2](#ch42-screen-verify-36-19)では出力が空になっており、対象クライアントに `UserPolicyMode` も `AllowX-ForestPolicy-and-RUP` も構成されていないことが分かります。ループバック処理を有効にした端末では `UserPolicyMode` に `1`（Merge）または `2`（Replace）が書き込まれます。実際のユーザー GPO 一覧がどう切り替わるかは[4.7節](#ch42-observe-loopback)の前後比較表と合わせて確認します。

さらに詳しく：[3.5 設定値・既定値・上限の一覧](#ch42-settings-limits)

実機で確かめる：[4.7 ループバック処理で選ばれる GPO を確認する](#ch42-observe-loopback)

<a id="ch42-processing-triggers" name="ch42-processing-triggers"></a>

### 2.5 処理の契機、キャッシュ、低速リンク

適用する GPO が決まっても、いつ処理するか、ネットワークからどこまで取得するかは、起動やログオンなどの契機、フォアグラウンドとバックグラウンド・同期と非同期の区別、キャッシュ、低速リンクの判定、オフライン時の条件で変わります。

<a id="ch42-processing-triggers-d5ece86" name="ch42-processing-triggers-d5ece86"></a>

#### 2.5.1 2つの分類軸

フォアグラウンドはコンピューター起動時とユーザーログオン時の処理です。バックグラウンドは起動・ログオン後の定期更新や要求された更新を指します。同期と非同期は、後続の起動・ログオンの進行をポリシー処理の完了まで待つかという別の分類です。フォアグラウンドが必ず同期とは限らず、非同期だからバックグラウンドという意味でもありません。たとえば、起動とログオンは同期または非同期のフォアグラウンド、定期の更新と `gpupdate /force` は非同期のバックグラウンドです。[[2]](#ch42-ref-2)[[21]](#ch42-ref-21)

同期のコンピューター処理ではポリシー適用を待って起動を進め、同期のユーザー処理ではユーザー環境の適用を待ってログオンを進めます。非同期では、同期が必要な変更がなければ起動やデスクトップ表示が処理完了前に進みます。この結果、ユーザーが画面を使い始めた後に設定が反映される場合があります。同期と非同期の進み方の違いと、バックグラウンド更新の位置づけを[図42-8](#figure-42-core-group-policy-16)に示します。

<a id="figure-42-core-group-policy-16" name="figure-42-core-group-policy-16"></a>

![図42-8 処理の契機と、進行が処理を待つかどうか](../images/42-core-group-policy-16.png)

**図42-8**　処理の契機と、進行が処理を待つかどうか

[図42-8](#figure-42-core-group-policy-16)では、フォアグラウンド・同期ではポリシー処理が完了してからデスクトップを使い始める一方、非同期では処理の完了を待たずに画面操作が始まるため、設定の反映が利用開始より後になることがある違いを整理しています。これらとは別に、起動やログオンの後に走るのがバックグラウンド更新（定期更新や `gpupdate` による更新）です。フォアグラウンドかバックグラウンドかという軸と、同期か非同期かという軸は別であり、起動とログオンは条件によって同期にも非同期にもなります。

GPSvc によるグループポリシー処理全体の上限は 60分のタイムアウトで固定されており、この値は変更できません[[2]](#ch42-ref-2)。60分は処理全体の上限であり、個々の CSE やスクリプトが 60分まで動き続けられるという意味ではありません。スクリプトの最大待機時間（`MaxGPOScriptWait`、既定 600秒）やネットワークの待機時間は、これとは別に設定できます。失敗や再試行、必要なログオンや再起動は、拡張側の仕様で決まります[[2]](#ch42-ref-2)。

<a id="ch42-observe-gp-operational-4000-8000" name="ch42-observe-gp-operational-4000-8000"></a>

#### 2.5.2 GroupPolicy/Operational ログの更新開始・完了イベントの表示

起動・ログオン時のポリシー処理開始（`4000`／`4001`）、CSE 完了（`5016`）、全体完了（`8000`／`8001`）は、クライアント端末の `Microsoft-Windows-GroupPolicy/Operational` ログに記録されます（`ActivityID` による追跡は[4.10.4節](#ch42-gp-diagnosis-332c94b)）。

イベントビューアー（`eventvwr.msc`）で `Applications and Services Logs`（アプリケーションとサービスログ）→ `Microsoft` → `Windows` → `GroupPolicy` → `Operational` を開きます。続いて `Filter Current Log`（現在のログをフィルター）でイベント ID に `4000, 8001`（または `4000, 4001, 5016, 8000, 8001`）を指定すると、起動からユーザーログオン完了までの流れを時系列で追えます。

<a id="ch42-screen-verify-36-27" name="ch42-screen-verify-36-27"></a>

![画面42-3 イベントビューアーで見た GroupPolicy/Operational ログのイベント 8001（ユーザーログオン処理の完了）](../images/captures/VERIFY-42-27.png)

**画面42-3**　イベントビューアーで見た GroupPolicy/Operational ログのイベント 8001（ユーザーログオン処理の完了）

起動・ログオン処理の開始と完了で記録される主なイベントの内容は、次の表のとおりです。

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `4000` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | `Starting computer boot policy processing for <ドメイン>\<端末名>$.` / `Activity id: {GUID}` | コンピューター起動時のポリシー処理開始と `Activity id` |
| `8000` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | コンピューター起動ポリシー処理の完了と所要秒数 | 起動時のコンピューター側処理が正常終了したこと |
| `4001` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | ユーザーログオン時のポリシー処理開始 | 対話ログオンに伴うユーザー側処理の開始 |
| `8001` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | `Completed user logon policy processing for <ドメイン>\<ユーザー名> in 0 seconds.` | ユーザーログオン処理の完了と所要秒数（0〜1秒） |

[画面42-3](#ch42-screen-verify-36-27)は、ユーザーログオン処理の完了イベント `8001` の詳細です。`2026/11/25 1:50:07` に処理時間 `0 seconds` で完了したことが記録されています。イベントビューアーの一覧で `4000`・`8000`・`4001`・`8001` を時刻順に並べて確認するか、補助的に `Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-GroupPolicy/Operational'; Id=4000,4001,5016,8000,8001 }` を使うと、起動からサインイン完了までの流れを一括で追えます。

<a id="ch42-processing-triggers-566072b" name="ch42-processing-triggers-566072b"></a>

#### 2.5.3 同期が必要な設定

フォルダーリダイレクトや Group Policy によるソフトウェアインストールなどは、通常のバックグラウンド更新だけでは完了しません。ユーザーがファイルを利用している間やアプリケーションを実行している間に、その保存先のパスを変更・削除すると問題になるため、ログオン・起動時の条件に依存します。更新を検出した次のフォアグラウンドで同期処理が必要になる場合があります。[[2]](#ch42-ref-2)

「Always wait for the network at computer startup and logon」（`SyncForegroundPolicy`）は、高速ログオン最適化（Fast Logon Optimization）による非同期の起動とログオンを、ネットワークの準備完了を待つ同期処理に切り替える設定です。

既定の動作は、OS の種類で異なります[[20]](#ch42-ref-20)。

| 対象 | 起動時（未構成） | ログオン時（未構成） | この設定を有効にしたときの効果 |
| --- | --- | --- | --- |
| Windows クライアント | 非同期（ネットワーク初期化を待たない） | 非同期（キャッシュされた資格情報でログオンし、ネットワーク利用可能後に適用。Software Installation や Folder Redirection は反映まで 2回の起動・ログオンを要することがある） | 起動・ログオンともにネットワークの初期化を待って同期フォアグラウンドで処理する |
| Windows Server 2008 以降のサーバー OS | 常に同期（この設定を無視する） | 既定で同期（RDS セッションホストで「Allow asynchronous user Group Policy processing when logging on through Terminal Services」を有効にしたときだけ非同期） | RDS で非同期ログオンを許可している場合、ログオン時の同期処理を強制する |

移動プロファイル、ホームディレクトリ、ユーザーオブジェクトのログオンスクリプトを持つ利用者と、その端末へ初めてログオンする利用者は、未構成でもクライアントがネットワークを待って同期で処理します[[20]](#ch42-ref-20)。この設定はネットワークを待つだけで通信障害を修復しないので、起動時 VPN、Wi-Fi 認証、DNS、DC 到達性が未確立なら、待ち時間が伸びるだけになることがあります。

<a id="ch42-observe-sync-foreground-policy" name="ch42-observe-sync-foreground-policy"></a>

#### 2.5.4 SyncForegroundPolicy 設定の表示

起動・ログオン時のネットワーク待機と同期フォアグラウンド処理を制御する `SyncForegroundPolicy` は、クライアント端末の `Winlogon` ポリシー キーと既定キーに保持されます（既定値は[3.5節](#ch42-settings-limits)）。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows NT\CurrentVersion\Winlogon' -ErrorAction SilentlyContinue |
    Select-Object SyncForegroundPolicy | Format-List
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon' -ErrorAction SilentlyContinue |
    Select-Object SyncForegroundPolicy | Format-List
```

<a id="ch42-screen-verify-36-20" name="ch42-screen-verify-36-20"></a>

![画面42-4 Winlogon ポリシーおよび既定キーにおける SyncForegroundPolicy 設定確認](../images/captures/VERIFY-42-20.png)

**画面42-4**　Winlogon ポリシーおよび既定キーにおける SyncForegroundPolicy 設定確認

[画面42-4](#ch42-screen-verify-36-20)では、1行目のポリシー キーは存在せず出力がなく、2行目の OS 既定キーでも `SyncForegroundPolicy` が空欄（未設定）になっています。Windows クライアント OS で「Always wait for the network at computer startup and logon」（高速ログオン最適化の無効化）を未構成（または無効）にした場合と有効にした場合の動作差は次のとおりです。有効にすると、高速ログオン最適化は働かなくなります。

| 設定の状態 | `SyncForegroundPolicy` の値 | 起動・ログオン時の動作（Windows クライアント） |
| --- | --- | --- |
| 未構成／無効（高速ログオン最適化が働く・既定） | 値なし（または `0`） | 非同期フォアグラウンドでデスクトップ表示を先に進める。同期が必要な CSE は反映まで 2回のログオン・再起動を要することがある |
| 有効（高速ログオン最適化が働かない） | `1`（`Policies\...\Winlogon` に作成） | ネットワーク準備完了と同期フォアグラウンド処理の完了を待ってから起動・サインインを進める |

試験用の GPO でこのポリシーを有効にし、`gpupdate /force` を実行して再起動すると、上のコマンドで `SyncForegroundPolicy : 1` を、`Operational` ログで同期処理を確認できます。元へ戻すときはポリシーを「未構成」に戻して `gpupdate /force` を実行してください。Windows Server は既定で同期処理を行うので、この確認はサーバー OS には当てはまりません。

<a id="ch42-processing-triggers-87feff0" name="ch42-processing-triggers-87feff0"></a>

#### 2.5.5 定期更新

グループポリシーの定期更新は、一般のメンバー端末では既定で 90分ごとで、これに最大 30分のランダムなオフセットが加わります。DC では、コンピューターのポリシーを既定で 5分ごとに確認します。これらはクライアントが変更を確認する周期であり、DC 間の AD DS 複製周期や DFSR の転送周期ではありません。[[2]](#ch42-ref-2) 間隔はコンピューター、ユーザー、DC の 3つの更新間隔のポリシー（「Set Group Policy refresh interval for computers」など）で 0〜64,800分（45日）の範囲に変えられ、0分にすると 7秒ごとに更新を試みます。[[2]](#ch42-ref-2)[[13]](#ch42-ref-13)

ランダム化は多数端末が同時に DC へ集中することを避けます。更新周期を短くしても変更の即時反映は保証されず、DC 負荷とネットワーク負荷が増えます。切断中の端末、ログオンしていないユーザー、バックグラウンドを処理しない CSE、参照 DC にまだ変更が届いていない端末には別の制約が残ります。

CSE は、変更された GPO の一覧と削除された GPO の一覧を受け取ります。どちらも空のときは、多くの CSE が再適用を省略し、呼ばれない CSE もあります。[[16]](#ch42-ref-16) 呼ばれない CSE は、変更がなく強制もしないとき、処理の開始と終了を記録しません。[画面42-25b](#ch42-screen-verify-36-09-b)のように、変更がなくても処理される Security 拡張は、`(No changes were detected.)` として 4016 を記録します。

セキュリティ設定は、変更がなくても既定で 16時間（960分）ごとにバックグラウンドで再適用します[[25]](#ch42-ref-25)。CSE ごとの処理条件のポリシーで、変更がなくても処理するか、定期的なバックグラウンド処理で適用しないか、低速リンクでも処理するかを個別に構成できます[[13]](#ch42-ref-13)。そのため、処理の頻度は基盤全体の周期だけでは決まりません。選べる項目は拡張ごとに違います（[2.5.11節](#ch42-processing-triggers-e537014)の表）。

<a id="ch42-observe-refresh-interval" name="ch42-observe-refresh-interval"></a>

#### 2.5.6 DC とクライアントのグループポリシー更新間隔の表示

DC（既定 5分）と一般のメンバーサーバー・クライアント（既定 90分＋ランダムオフセット最大 30分）の更新間隔の違いは、`Microsoft-Windows-GroupPolicy/Operational` ログの定期処理イベントに表れます（既定値は[3.5節](#ch42-settings-limits)）。

イベントビューアー（`eventvwr.msc`）では、`Applications and Services Logs`（アプリケーションとサービスログ）→ `Microsoft` → `Windows` → `GroupPolicy` → `Operational` を開き、右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に `4006`（コンピューターポリシーの定期処理開始）を指定します。一覧の `Date and Time` 列で前回の定期処理からの間隔を確認でき、個々のイベントを開くと対象コンピューターと `Activity id` を確かめられます。

<a id="ch42-screen-verify-36-14-b" name="ch42-screen-verify-36-14-b"></a>

![画面42-5a イベントビューアーで見たメンバー サーバーのイベント 4006 の詳細（コンピューター定期処理の開始）](../images/captures/VERIFY-42-14-b.png)

**画面42-5a**　イベントビューアーで見たメンバー サーバーのイベント 4006 の詳細（コンピューター定期処理の開始）

<a id="ch42-screen-verify-36-14-a" name="ch42-screen-verify-36-14-a"></a>

![画面42-5b DC における 5分間隔のグループポリシー定期更新イベント（4006・PowerShell 集計）](../images/captures/VERIFY-42-14-a.png)

**画面42-5b**　DC における 5分間隔のグループポリシー定期更新イベント（4006・PowerShell 集計）

[画面42-5a](#ch42-screen-verify-36-14-b)はメンバーサーバーのイベントビューアーで開いた個別のイベント `4006` の詳細です。続けて複数回の発生間隔を数値で集計したものが[画面42-5b](#ch42-screen-verify-36-14-a)で、DC 上で `Get-WinEvent` によりイベント `4006` の間隔（`DeltaMin`）を集計すると、最新の 1件は差を取る相手の記録がないため `DeltaMin` が空で、残りの 7件はすべて `DeltaMin = 5`（5分間隔）です。定期更新イベントの内容と間隔の読み方は、次の表のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Microsoft-Windows-GroupPolicy/Operational` | グループポリシー処理の運用ログ |
| ソース | `Microsoft-Windows-GroupPolicy` | Group Policy Client サービス（GPSvc）からの記録 |
| イベント ID / レベル | `4006` / `Information`（完了は `8006`） | コンピューターポリシーの定期バックグラウンド処理開始を示す正常イベント |
| 主な記録内容 | `Starting periodic policy processing for computer <ドメイン>\<端末名>$.` / `Activity id: {GUID}` | 対象コンピューターアカウントと、この 1回の処理を束ねる `Activity id` |
| 定期処理の間隔 | DC は既定 5分間隔（[画面42-5b](#ch42-screen-verify-36-14-a)で `DeltaMin = 5`）、一般端末・メンバーサーバーは既定 90分＋0〜30分のランダムオフセット（90〜120分間隔） | 下の PowerShell 集計またはイベントビューアーの一覧の `Date and Time` 列で前回 `4006` からの経過分数を確かめられる |

手動（要求された）更新の開始・完了はコンピューター側が `4004`／`8004`、ユーザー側が `4005`／`8005` であり、定期処理（コンピューター `4006`／`8006`、ユーザー `4007`／`8007`）と分けて確認できます。間隔の差分を数値で集計するには、次の PowerShell コマンドを使います。

```powershell
# コンピューター側の定期更新開始（4006）および起動・手動完了（8000・8004）を抽出し、定期完了（8006）の混在を避けて間隔を計算する
$ev = Get-WinEvent -FilterHashtable @{
    LogName      = 'Microsoft-Windows-GroupPolicy/Operational'
    ProviderName = 'Microsoft-Windows-GroupPolicy'
    Id           = 8000,8004,4006
} -MaxEvents 12 -ErrorAction SilentlyContinue |
    Sort-Object TimeCreated -Descending |
    Select-Object -First 8
$prev = $null
$ev | ForEach-Object {
    $diff = if ($prev) { [math]::Round(($prev - $_.TimeCreated).TotalMinutes, 2) } else { $null }
    $prev = $_.TimeCreated
    [pscustomobject]@{ Time=$_.TimeCreated; Id=$_.Id; DeltaMin=$diff }
} | Format-Table -AutoSize
```

<a id="ch42-processing-triggers-42eb8ee" name="ch42-processing-triggers-42eb8ee"></a>

#### 2.5.7 要求された更新

`gpupdate` は端末で処理を要求する操作であり、診断だけを行う読み取りコマンドではありません。`/force` を使うと強制更新として CSE に伝わり、設定を再処理させます[[16]](#ch42-ref-16)。ただし、全設定をその場で反映することは保証されません。再起動やログオフが必要な設定は依然としてその条件を持ちます。

管理者は、GPMC の OU 単位の Group Policy Update や Invoke-GPUpdate で端末に更新を要求できます。Invoke-GPUpdate は、端末で `gpupdate` を実行するタスクを予約するコマンドレットです。更新の完了は待たず、実行時刻にはネットワーク負荷を避けるランダムな遅れが加わります[[30]](#ch42-ref-30)。設定を取得して処理するのは端末です。[[2]](#ch42-ref-2)[[12]](#ch42-ref-12) 必要なリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）やリモート管理の通信、タスクを実行する権限は、通常の GPO 取得とは別に確認します。[[2]](#ch42-ref-2)

実機で確かめる：[4.8.1 gpupdate /force の後の 4016 と 5016](#ch42-screen-verify-36-09-a-section)、[4.8.2 イベント 4016 の変更検出表示と /force なしの gpupdate](#ch42-screen-verify-36-09-b-section)、[4.8.3 設定を 1つ変えた後の gpupdate](#ch42-screen-verify-36-09-c-section)

<a id="ch42-processing-triggers-169a4ce" name="ch42-processing-triggers-169a4ce"></a>

#### 2.5.8 キャッシュは一種類ではない

DC 探索のキャッシュ、分散ファイルシステム（DFS）参照キャッシュ、ログオン資格情報のキャッシュ、Group Policy 設定のキャッシュ、CSE ごとの処理履歴は別のものです。端末が過去にポリシーを適用したことと、今回ネットワークなしで最新の GPT を取得できることは同じではありません。資格情報のキャッシュでログオンできても、新しい GPO や外部ファイルが入手できるとは限りません。端末が保持する 5つのキャッシュは、それぞれ次の表のように記憶する情報が違います。

| キャッシュ | 記憶する情報・役割 |
| --- | --- |
| DC 探索のキャッシュ | 接続する DC の探索結果 |
| DFS 参照のキャッシュ | SYSVOL の UNC パスから実際の DC への参照 |
| ログオン資格情報のキャッシュ | ネットワークなしでログオンするための資格情報 |
| Group Policy 設定のキャッシュ | 適用可能な GPO と設定 |
| CSE ごとの処理履歴 | 前回の一覧との比較に使う履歴 |

現行 Windows クライアントには適用可能な GPO と設定をキャッシュし、同期フォアグラウンド処理時のネットワーク読み取りを軽減する Group Policy caching があります。ただし Windows Server は、キャッシュを有効にする設定も、未構成のときの既定も、クライアントと異なります（[2.5.9節](#ch42-processing-triggers-4b41e39)）。同期フォアグラウンド以外の処理では最新の情報をネットワークから取得するので、キャッシュを有効にしても、オフライン端末が最新の設定を持つことは保証されません。[[13]](#ch42-ref-13)

履歴やキャッシュを無差別に削除すると、前回の一覧との比較や、範囲外となった設定を除去するかの判断に使う情報を失い、元の失敗の証拠も消えます。そのため、トラブル時にはまず取得元 DC、処理時刻、一覧と世代、CSE の結果を記録してから、必要な修復手順を決めてください。キャッシュと比較する世代や一覧が誤っていれば、再処理の判定も期待と異なります。

<a id="ch42-processing-triggers-4b41e39" name="ch42-processing-triggers-4b41e39"></a>

#### 2.5.9 キャッシュの設定と時間の条件

Windows 11などの Windows クライアント向け Configure Group Policy Caching（`EnableLogonOptimization`）の説明では、Enabled または未構成でバックグラウンド処理後に適用可能 GPO と設定をキャッシュし、Disabled ではキャッシュしません。同期フォアグラウンドではキャッシュを利用して処理を速める一方、バックグラウンドまたは非同期フォアグラウンドでは最新のポリシー情報をネットワークから取得します。[[13]](#ch42-ref-13)

Windows Server には、別の設定「Enable Group Policy Caching for Servers」（`EnableLogonOptimizationOnServerSKU`）があります。この設定は、Enabled のときだけキャッシュし、Disabled と未構成ではキャッシュしません。Windows Server 2025 の既定（未構成）では、クライアントと違い、キャッシュしません。サーバーで有効化した場合は、バックグラウンド処理後のキャッシュ、同期フォアグラウンドでの利用、バックグラウンド・非同期フォアグラウンドでの最新情報取得という機構を使います。[[13]](#ch42-ref-13)

2つの設定の状態ごとにキャッシュが使われるかどうかは次のとおりです。

| 対象と設定 | Enabled | Disabled | 未構成 |
|---|---|---|---|
| Windows クライアント: Configure Group Policy Caching | キャッシュする | キャッシュしない | キャッシュする |
| Windows Server: Enable Group Policy Caching for Servers | キャッシュする | キャッシュしない | キャッシュしない |

表の挙動は各 ADMX 設定の定義であり、実環境では対象 OS と GroupPolicy.admx、明示ポリシーの適用結果を確認してください。構成サービスプロバイダー（CSP）である [Policy CSP](../GLOSSARY.md#term-policy-csp) の適用対象の表は、モバイルデバイス管理（MDM）で提供される条件を示します。ADMX で設定する Windows Server の提供条件とは別です[[13]](#ch42-ref-13)。

同期処理で DC へ接続してリンクを判断する際の応答待ち時間は既定500ミリ秒、接続なしと判定する時間は既定5000ミリ秒です[[13]](#ch42-ref-13)。この2つはキャッシュと同期処理に関わる時間であり、[2.5.11節](#ch42-processing-triggers-e537014)の低速リンクのしきい値（500 kbps）、全 CSE のタイムアウト、Kerberos の時間許容、DFSR の複製周期とは別の値で、Windows Server 2025 のすべての接続判断に共通して使われる値でもありません。

キャッシュを無効にすると、同期処理でも毎回ネットワークから設定情報を取得します。そのため、原因を切り分けずにキャッシュを無効化するとログオン時間や帯域使用だけが増えることがあります。先に Operational ログのイベントと参照パスから、DC 接続判定のタイムアウト・保存済み世代のずれ・外部 Universal Naming Convention（UNC）の取得失敗のどれが起きているかを特定してください。

<a id="ch42-observe-gp-cache" name="ch42-observe-gp-cache"></a>

#### 2.5.10 クライアントとサーバーにおけるグループポリシーキャッシュの表示

クライアント（Windows 11）とメンバーサーバー（Windows Server 2025）におけるグループポリシーキャッシュ既定値の違いは、`C:\Windows\System32\GroupPolicy\DataStore` の有無として現れます（既定値は[3.5節](#ch42-settings-limits)）。

```powershell
$p = 'C:\Windows\System32\GroupPolicy\DataStore'
"Exists: $(Test-Path $p)"
Get-ChildItem $p -Recurse -Depth 3 -Force -ErrorAction SilentlyContinue |
    Select-Object FullName,LastWriteTime |
    Format-Table -AutoSize
```

<a id="ch42-screen-verify-36-16-a" name="ch42-screen-verify-36-16-a"></a>

![画面42-6a クライアントに存在する GroupPolicy DataStore キャッシュ](../images/captures/VERIFY-42-16-a.png)

**画面42-6a**　クライアントに存在する GroupPolicy DataStore キャッシュ

<a id="ch42-screen-verify-36-16-b" name="ch42-screen-verify-36-16-b"></a>

![画面42-6b メンバー サーバーで既定では存在しない GroupPolicy DataStore](../images/captures/VERIFY-42-16-b.png)

**画面42-6b**　メンバー サーバーで既定では存在しない GroupPolicy DataStore

[画面42-6a](#ch42-screen-verify-36-16-a)のクライアントでは `DataStore\0\sysvol\<ドメイン名>\Policies` ディレクトリが作られ、バックグラウンド更新後に取得済みのポリシーファイルが保存されています。一方、[画面42-6b](#ch42-screen-verify-36-16-b)のメンバーサーバーでは `Exists: False` が返っています。クライアント向け `Configure Group Policy Caching` は未構成時に有効、サーバー向け `Enable Group Policy Caching for Servers` は未構成時に無効という既定値の違いがファイルシステムの有無として現れています。

| キャッシュ設定の状態 | `DataStore` フォルダー | 同期フォアグラウンド時の動作 |
| --- | --- | --- |
| 有効（クライアント既定／サーバーで明示有効） | 作成され、取得済み GPT を保存する | キャッシュを使ってネットワーク読み取りを減らす（バックグラウンド時は最新を取得） |
| 無効（サーバー既定／クライアントで明示無効） | 作成されない（または参照されない） | 同期処理でも毎回ネットワーク経由で DC から取得する |

<a id="ch42-processing-triggers-e537014" name="ch42-processing-triggers-e537014"></a>

#### 2.5.11 低速リンクは CSE へ渡す条件

基盤はネットワーク条件を評価し、低速リンクとして扱うかを CSE へ伝えます。各 CSE はその条件と自身のポリシーに応じて処理するかどうかを決めます。したがって低速リンクなら全 GPO を適用しない、という一律の規則ではありません。管理用テンプレートやセキュリティ設定と、インストールやフォルダーリダイレクトでは影響が異なります。[[2]](#ch42-ref-2)[[12]](#ch42-ref-12)

現行の Windows では、「Configure Group Policy slow link detection」で低速リンクのしきい値が決まります。このポリシーはコンピューターの構成とユーザーの構成に別々にあり、未構成または無効のときの既定は500 kbps で、0にするとすべて高速とみなします。[[13]](#ch42-ref-13) [画面42-20b](#ch42-screen-verify-36-05-b)と[画面42-21b](#ch42-screen-verify-36-06-b)の gpresult にも、`Group Policy slow link threshold: 500 kbps` と `Connected over a slow link?: No` が表示されています。低速リンクのときの扱いは CSE ごとに違い、登録の `NoSlowLink` が 1 の CSE は、低速リンクでは処理されません（登録の値は[2.5.12節](#ch42-observe-cse-noslowlink-flags)の表）。[[13]](#ch42-ref-13) 旧 OS で使われた測定方式は、VPN や現行 OS にはそのまま当てはまりません。低速リンクと認識されたか、該当 CSE が処理を抑制したかは、gpresult や実機イベントでそのつど確認します。

CSE ごとの処理条件のポリシー（「Configure ... policy processing」）で選べる項目は、拡張によって違います。[[13]](#ch42-ref-13)

| ポリシー（対象の拡張） | Allow processing across a slow network connection | Do not apply during periodic background processing | Process even if the Group Policy objects have not changed |
| --- | --- | --- | --- |
| Configure registry policy processing（管理用テンプレート） | なし | あり | あり |
| Configure security policy processing（Security Settings） | なし | あり | あり |
| Configure scripts policy processing | あり | あり | あり |
| Configure software Installation policy processing | あり | なし | あり |
| Configure folder redirection policy processing | あり | なし | あり |
| Configure disk quota / EFS recovery / IP security / wired / wireless policy processing | あり | あり | あり |

Registry と Security は、ポリシーに低速リンクでの処理を切り替える項目がなく、実機の登録にも低速リンクで処理を止める `NoSlowLink` の値（1）がないため、低速リンクでも処理されます。Software Installation と Folder Redirection は、バックグラウンドの項目がないので、バックグラウンドの更新では処理されません。Folder Redirection はユーザーのログオン時に、Software Installation は起動時とログオン時にだけ処理されます。[[2]](#ch42-ref-2)[[13]](#ch42-ref-13)

「Change Group Policy processing to run asynchronously when a slow network connection is detected.」（`SlowlinkDefaultToAsync`）は、低速リンクを検出したときの処理を常に非同期にする設定です。有効にすると、端末は起動とログオンでネットワークの初期化を待ちません。この処理はバックグラウンドの扱いなので、同期処理が必要な Software Installation、Folder Redirection、Preferences のドライブマップは適用されません。ドメイン参加後の最初の起動と、「Always wait for the network at computer startup and logon」が有効なときは、この設定があっても同期で処理します。[[13]](#ch42-ref-13)

DirectAccess の接続で帯域を測れなかったときは、既定で低速リンクとみなします。「Configure Direct Access connections as a fast network connection」（`SlowLinkDefaultForDirectAccess`）を有効にすると、高速リンクとみなします。[[13]](#ch42-ref-13)

低速リンクの扱いを変更しても、スクリプト本体やインストール元共有の ACL は変わりません。通信速度の条件とファイルの可用性は別です。キャッシュされた設定から外部 UNC を参照した場合にも、その外部サーバーへの接続が必要になります。

<a id="ch42-observe-cse-noslowlink-flags" name="ch42-observe-cse-noslowlink-flags"></a>

#### 2.5.12 各 CSE の NoSlowLink フラグの表示

低速リンク判定時に処理が抑止される拡張と継続される拡張の違いは、クライアント端末の `Winlogon\GPExtensions` 配下の各 CSE にある `NoSlowLink` 値で決まります（既定値は[3.5節](#ch42-settings-limits)）。

```powershell
Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions' |
    ForEach-Object {
        $p = Get-ItemProperty $_.PSPath
        [pscustomobject]@{ Name=$p.'(default)'; NoSlowLink=$p.NoSlowLink }
    } |
    Select-Object -First 12 |
    Format-Table -AutoSize
```

<a id="ch42-screen-verify-36-21" name="ch42-screen-verify-36-21"></a>

![画面42-7 GPExtensions 配下各 CSE の名称と NoSlowLink 設定値一覧](../images/captures/VERIFY-42-21.png)

**画面42-7**　GPExtensions 配下各 CSE の名称と NoSlowLink 設定値一覧

[画面42-7](#ch42-screen-verify-36-21)では、先頭 12件の拡張のうち `Folder Redirection` と `Microsoft Disk Quota` に `NoSlowLink : 1` が設定されており、既定では低速リンク（500 kbps 未満）と判定されたときに処理を見送ることが分かります。一方、`Wireless Group Policy` や `Group Policy Environment`、`Group Policy Local Users and Groups` などは `NoSlowLink` が空欄であり（名称が空欄の行は組み込みの Registry CSE）、低速リンク時でも適用対象になります。

Windows Server 2025 の DC（ビルド 26100）と Windows 11（ビルド 26300）で `GPExtensions` の全サブキーを読むと、登録されている CSE は DC が 58 件、Windows 11 が 57 件です。違いは DC にだけある Quick Machine Recovery の CSE（`{8D4B2F9A-6E3C-4A71-B5D8-2F9C7E1A3B60}`）だけで、共通の CSE の `DllName`、`NoSlowLink`、`NoBackgroundPolicy`、`GenerateGroupPolicy` などの値はすべて同じです。低速リンクとバックグラウンドの処理に関わる値は次のとおりです（「なし」は値がないことを表します）。

| CSE | `DllName` | `NoSlowLink` | `NoBackgroundPolicy` | `NoGPOListChanges` |
| --- | --- | --- | --- | --- |
| Folder Redirection | `fdeploy.dll` | 1 | 0 | 0 |
| Software Installation | `appmgmts.dll` | 1 | 0 | なし |
| Scripts | `gpscript.dll` | 1 | なし | 1 |
| Microsoft Disk Quota | `dskquota.dll` | 1 | 0 | 1 |
| Deployed Printer Connections | `gpprnext.dll` | 1 | 0 | 0 |
| Work Folders | `WorkFoldersGPExt.dll` | 0 | 0 | 0 |
| Windows Search Group Policy Extension | `srchadmin.dll` | 0 | 0 | 1 |
| Microsoft [Offline Files](../GLOSSARY.md#term-offline-files) | `cscobj.dll` | 0 | 0 | 0 |
| Security | `scecli.dll` | なし | なし | 1 |
| Wireless Group Policy、802.3 Group Policy | `wlgpclnt.dll`、`dot3gpclnt.dll` | なし | なし | 1 |
| Registry（`{35378EAC-…}`） | なし | なし | なし | なし |

`NoSlowLink` が 1 の CSE は上の 5 つだけで、`NoBackgroundPolicy` が 1 の CSE は 1 つもありません。Folder Redirection と Software Installation は `NoBackgroundPolicy` が 0 ですが、[2.5.11節](#ch42-processing-triggers-e537014)のとおりバックグラウンドの更新では処理されません。登録の `NoBackgroundPolicy` の値だけでは、バックグラウンドの更新で処理されるかを判断できません。

「Configure Group Policy slow link detection」（`GroupPolicyMinTransferRate`）の設定による動作差は次のとおりです。

| 低速リンク検出の設定 | しきい値と `gpresult` の表示 | `NoSlowLink=1` の CSE（Folder Redirection など）の動作 |
| --- | --- | --- |
| 未構成／無効（既定） | `500 kbps` 未満を低速リンクと判定（`Connected over a slow link?: Yes/No`） | 低速リンク判定時は処理を見送り、Registry や Security など既定対象のみ処理する |
| 有効で `0` kbps を指定（低速リンク検出 OFF） | すべての接続を高速リンク扱い（しきい値 `0`） | 回線速度にかかわらずすべての対象 CSE が処理される |
| 有効で任意の kbps（例：`2000`）を指定 | 指定値未満を低速リンクと判定 | 判定が厳しくなり、VPN などの低帯域回線で `NoSlowLink=1` の拡張が抑止されやすくなる |

試験でしきい値を変更した場合は、確認後にポリシーを「未構成」へ戻し、`gpupdate /force` を実行した後の `gpresult /r` で `Group Policy slow link threshold: 500 kbps` へ戻ったことを確かめてください。

<a id="ch42-processing-triggers-9f161d6" name="ch42-processing-triggers-9f161d6"></a>

#### 2.5.13 オフラインでのログオンと設定の取得

切断した端末が資格情報のキャッシュでログオンでき、前回のユーザー環境が見える場合でも、今回最新のドメイン GPO を取得した証拠にはなりません。既存レジストリ、プロファイル、過去に構成されたファイルやサービスがそのまま残っていることがあります。端末に前回の設定が残っていることと、最新の設定を取得したことは別です。

VPN が後から接続された場合、バックグラウンドで取得できる設定は更新される可能性があります。しかしインストールやフォルダーリダイレクトのようにフォアグラウンドが必要な処理は、接続が戻っただけで即座に完了するとは限らず、クライアントでは反映に2回のログオンを要することもあります。[[20]](#ch42-ref-20)スクリプトも割当情報の更新後に対応イベントが必要になります。[[2]](#ch42-ref-2)

同じ利用者に対して「LAN ログオン」「VPN 接続前ログオン」「VPN 接続後の更新」「次回の接続済みログオン」を別の試験条件にしてください。どの条件で最初に設定が実現したかを記録すれば、ネットワーク待機やキャッシュ、CSE の契機を調整する根拠になります。

さらに詳しく：[3.5 設定値・既定値・上限の一覧](#ch42-settings-limits)

実機で確かめる：[4.8 更新時の拡張の処理をイベントで確認する](#ch42-observe-processing-triggers)

<a id="ch42-cse-processing" name="ch42-cse-processing"></a>

### 2.6 CSE の呼び出しと設定の消費

処理の契機が来ると、基盤は GPC に記録された拡張情報から呼び出す CSE を決め、それぞれに変更のあった GPO と範囲外になった GPO の一覧を渡します。設定を実際に構成へ反映するのは CSE です。

<a id="ch42-cse-processing-a9b063c" name="ch42-cse-processing-a9b063c"></a>

#### 2.6.1 拡張情報の突き合わせ

端末の Group Policy Client サービス（GPSvc）は、GPC に列挙された CSE 識別情報と、端末に登録された CSE を突き合わせます。CSE は `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions` の下にグローバル一意識別子（GUID）ごとに登録され、LocalSystem で呼び出されます。[[16]](#ch42-ref-16) この登録は、どの拡張にどの呼び出し関数と処理条件があるかを示し、GPC の拡張名の GUID がこの登録と対応します（[画面42-15b](#ch42-screen-verify-36-01-d)）。キー名に Winlogon が含まれるのは歴史的な経緯であり、処理が Winlogon の中で動くことを示すものではないので、名称だけで現行のホストプロセスを断定しません。この登録キーは診断時に調べる手がかりになります。[[5]](#ch42-ref-5)[[12]](#ch42-ref-12)

GPSvc は CSE ごとに、ユーザー処理かコンピューター処理か、フォアグラウンドかバックグラウンドか、低速リンクか、前回の処理から一覧・世代が変わったか、強制再処理かを判断します。CSE には、変更された GPO の一覧と削除された GPO の一覧が渡され、バックグラウンド、低速リンク、変更なし、強制更新などを表すフラグも渡されます。[[16]](#ch42-ref-16) 新たに適用される GPO、変更された GPO、範囲外となった GPO は意味が異なります。範囲外一覧は設定の削除・終了処理に関わります。

拡張の GUID を GPC へ手書きしても、端末に DLL と対応機能がなければ動作しません。第三者拡張には対象 OS、32/64ビット、インストール、更新、[ポリシーの結果セット](../GLOSSARY.md#term-rsop)（RSoP）への情報提供の要件があります。GPO を別ドメインへコピーしても CSE のソフトウェア自体が各端末へ自動配布されるわけではありません。

AD に登録された拡張の GUID は、クライアント側にその処理が入っていることを保証しません。端末に対応する CSE があり、呼び出し条件を満たすと、CSE が取得した設定をその機能へ反映します。GPC の拡張情報と端末側の登録を突き合わせて CSE を呼び出す流れを[図42-9](#figure-42-core-group-policy-06)に示します。

<a id="figure-42-core-group-policy-06" name="figure-42-core-group-policy-06"></a>

![図42-9 GPO の拡張情報から端末の CSE を呼び出す](../images/42-core-group-policy-06.png)

**図42-9**　GPO の拡張情報から端末の CSE を呼び出す

[図42-9](#figure-42-core-group-policy-06)が表すように、GPSvc はまず GPC の拡張名属性から GUID を読み取り、端末側に登録されている CSE 一覧と突き合わせます。対応する CSE が見つかると、変更された GPO の一覧、範囲外になった GPO の一覧、処理条件のフラグを渡して呼び出します。たとえば `{35378EAC…}` はレジストリ（管理用テンプレート）、`{42B5FAAE…}` はスクリプト、`{827D319E…}` はセキュリティの CSE に対応します。端末に登録のない GUID は、GPC に記載されていても処理されません。

<a id="ch42-observe-cse-gpsvc" name="ch42-observe-cse-gpsvc"></a>

#### 2.6.2 端末に登録された CSE と GPSvc サービスの表示

代表的な CSE（Registry・Scripts・Security）の GUID・DLL・処理条件フラグはクライアントの `HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions` に登録されており、`gpsvc` サービスは `LocalSystem` として稼働します（適用の領域の役割は[2.1.3節](#ch42-management-storage-client-73c9dce)）。

```powershell
Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions' |
    ForEach-Object {
        $p = Get-ItemProperty $_.PSPath
        [pscustomobject]@{
            Guid = $_.PSChildName
            Name = $p.'(default)'
            Dll = $p.DllName
            NoGPOListChanges = $p.NoGPOListChanges
            NoBackgroundPolicy = $p.NoBackgroundPolicy
            NoSlowLink = $p.NoSlowLink
        }
    } |
    Where-Object { $_.Guid -in '{35378EAC-683F-11D2-A89A-00C04FBBCFA2}','{42B5FAAE-6536-11D2-AE5A-0000F87571E3}','{827D319E-6EAC-11D2-A4EA-00C04F79F83A}' } |
    Format-Table -AutoSize
Get-CimInstance Win32_Service -Filter "Name='gpsvc'" | Format-List Name,State,PathName,StartName
```

<a id="ch42-screen-verify-36-15-a" name="ch42-screen-verify-36-15-a"></a>

![画面42-8 端末の GPExtensions 登録と LocalSystem で稼働する gpsvc](../images/captures/VERIFY-42-15-a.png)

**画面42-8**　端末の GPExtensions 登録と LocalSystem で稼働する gpsvc

[画面42-8](#ch42-screen-verify-36-15-a)の `GPExtensions` 一覧では、管理用テンプレート（`Registry.pol`）を担当する `{35378EAC-…}` は GPSvc 内部で直接処理されるため、`Name`・`Dll`・`NoGPOListChanges` 列がいずれも空欄です（GPSvc 内部の既定でも未変更時の再処理は省略されます）。一方、`Scripts`（`{42B5FAAE-…}`）には `gpscript.dll`、`Security`（`{827D319E-…}`）には `scecli.dll` が登録されており、どちらも `NoGPOListChanges` に `1`（GPO の一覧と世代に変化がない通常の更新では再処理を省略）が設定されています。低速リンク時の動作を決める `NoSlowLink` の既定値（[2.5.12節](#ch42-observe-cse-noslowlink-flags)）と合わせて、拡張ごとの処理条件を確認できます。`Win32_Service` の出力では、`gpsvc` サービスが `State : Running`、`StartName : LocalSystem` として `svchost.exe -k GPSvcGroup` のホストプロセスで動作しており、Winlogon キー配下に登録があっても処理の主体は GPSvc であることが確認できます。

<a id="ch42-cse-processing-f1b73bd" name="ch42-cse-processing-f1b73bd"></a>

#### 2.6.3 拡張ごとの入力と出力

Registry CSE は Registry.pol を処理し、ポリシー用レジストリ値を構成します。セキュリティ拡張はテンプレートを統合し、LSA、セキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）、サービス、ファイル・レジストリのセキュリティなどを変更します。スクリプト拡張はイベントごとの実行情報を扱い、スクリプトが何を行うかまでは、基盤は解釈しません。

Preferences では各項目が Create、Update、Replace、Delete などの動作を持ち、項目順、Item-level targeting、エラー時の中止、Apply once などの条件が作用します。GPO のセキュリティフィルターは GPO 全体、Item-level targeting は拡張内の項目に作用します。レジストリの設定、ファイルコピー、ドライブマップは操作する対象が違い、元に戻る条件も項目ごとの動作設定に依存するため、同一のロールバック規則で説明できません。[[2]](#ch42-ref-2)

1回の処理の中で CSE が呼ばれる順は、GroupPolicy/Operational ログの 4016（拡張の処理の開始）を同じ `ActivityID` ごとに時刻順に並べると分かります。Windows 11（ビルド 26300）では、`gpupdate /target:computer /force` を 3回実行したどの回でも、Registry の 4016 が先頭で、Security がその後に並びます。コンピューター側の設定を持つ拡張が、この 2つだけの場合です。

ある CSE の処理が別の CSE の処理の完了を前提にする場合、GPO の一覧だけでは、その前提が満たされることを保証できません。[[12]](#ch42-ref-12) たとえばスクリプトがソフトウェアの導入を前提とするなら、導入済みかを処理内で確かめるか、別の展開機構で依存関係を管理します。

<a id="ch42-cse-processing-02a107b" name="ch42-cse-processing-02a107b"></a>

#### 2.6.4 反映時点は機能ごとに違う

レジストリへ新しい値が書かれても、既存プロセスが値を再読み込みしない場合は挙動が変わりません。サービス再起動、次回ログオン、次回起動などの条件がある設定は、その条件を満たして初めて実効動作が変わります。ポリシーの変更は、次の2つの方法でアプリケーションに通知できます。1つは `RegisterGPNotification` で登録したイベントオブジェクトがシグナル状態になる方法で、コンピューターのポリシーとユーザーのポリシーを分けて登録します。もう1つはブロードキャストされる `WM_SETTINGCHANGE` メッセージで、`wParam` はコンピューターのポリシーなら `1`、ユーザーのポリシーなら `0`、`lParam` は文字列 `Policy` を指します。[[26]](#ch42-ref-26) 通知を受けて値を読み直すかどうかはアプリケーションの実装で決まり、製品ごとに違います。

GPO の処理成功は、外部アプリケーションのすべての処理が成功した証拠ではありません。例えばスクリプトの呼び出しが成功しても、スクリプト内のファイルコピーが失敗し、エラー処理が不十分なら基盤の報告だけでは検出できません。結果は基盤、CSE、設定を使う機能の三層に分けて確かめます。基盤では適用一覧とイベント、CSE では4016/5016と拡張ごとのログ、設定を使う機能では実際の値や動作を確認します。処理の契機から機能への反映までの各層と、それぞれで確認する記録を次の表にまとめます。

| 順 | 層 | 行うこと | 確かめる記録 |
| --- | --- | --- | --- |
| 1 | 契機 | 起動・ログオン・定期更新・要求更新で処理を始める。起動・ログオンの進行が処理の完了を待つか（同期か非同期か）が決まる | ― |
| 2 | GPSvc（基盤） | 一覧・世代・CSE の条件を判断する | 適用一覧とイベント |
| 3 | CSE | 設定を構成へ反映し、再読み込みさせる | 4016／5016 と拡張ごとのログ |
| 4 | 設定を使う機能 | アプリケーションやサービスなどが構成を使う | 実際の値や動作 |

表のとおり、契機によって GPSvc が起動すると、GPSvc が CSE へ一覧と条件を渡し、CSE が各機能の構成を書き換えます。基盤が一覧を準備した時点、CSE が構成を変えた時点、機能が実際に構成を使う時点の間にはずれが生じ得るため、基盤では適用一覧とイベント、CSE では 4016／5016 と拡張ごとのログ、機能側では実際の値や動作を分けて確かめます。スクリプトは、割当情報が更新された後、起動・ログオン・ログオフ・シャットダウンのうち対応するイベントで本体が実行されます。

さらに詳しく：[3.2 GPT の物理構造とバージョン](#ch42-gpt-versions)、[3.4 Windows Server 2025 での状態](#ch42-server-version)

実機で確かめる：[4.8 更新時の拡張の処理をイベントで確認する](#ch42-observe-processing-triggers)

<a id="ch42-gpo-replication" name="ch42-gpo-replication"></a>

### 2.7 複製と整合性

端末が読む GPC と GPT は、管理者が書いた DC から複製されて届きます。[2.1.2節](#ch42-management-storage-client-c9f77e6)のとおり2つは別の仕組みで運ばれるので、複製の時間差が生じ、別々の DC で同時に編集すると競合し、正常に戻ったかどうかは複数の段階で判断することになります。

<a id="ch42-gpo-replication-cdb355a" name="ch42-gpo-replication-cdb355a"></a>

#### 2.7.1 2つの独立した転送

AD DS はディレクトリ属性を複製し、DFSR は SYSVOL 内のファイルを複製します。編集時に GPC と GPT を一体として更新しても、全 DC で同時に両者が切り替わるわけではありません。受信側で GPC が先に届いた場合も、GPT が先に届いた場合もあり得ます。GPT.ini と拡張の複数のファイルは、すべての[レプリカ](../GLOSSARY.md#term-replica)で1つの不可分なトランザクションとして読めるとは限りません。[[2]](#ch42-ref-2)[[4]](#ch42-ref-4) GPC と GPT の片方だけが先に届いたときに端末が読む組み合わせを[図42-10](#figure-42-core-group-policy-04)に示します。

<a id="figure-42-core-group-policy-04" name="figure-42-core-group-policy-04"></a>

![図42-10 GPC と GPT が別々に届く間に端末が読む組み合わせ](../images/42-core-group-policy-04.png)

**図42-10**　GPC と GPT が別々に届く間に端末が読む組み合わせ

[図42-10](#figure-42-core-group-policy-04)のとおり、1回の編集で更新された GPC と GPT は、編集先の DC から端末の参照先の DC へ、AD DS 複製と SYSVOL 複製という別々の経路で届きます。そのため参照先の DC で切り替わるタイミングがずれ、GPC が先に届いて GPT がまだ古い間に端末が読むと、新しい GPC と古い GPT という食い違う組を受け取ります（GPT が先に届いた場合は、古い GPC と新しい GPT の組になります）。

1つの設定の変更でも、書き換わる場所は複数あります。Windows Server 2025 の DC で、どこにもリンクしていない GPO に `Set-GPRegistryValue` でコンピューター側の値を 1つ足すと、`Machine\Registry.pol` と `GPT.INI` の更新時刻がどちらも変わり（差は 50 ミリ秒未満）、GPC の `versionNumber` が 0 から 1 に、`gPCMachineExtensionNames` が空から Registry の拡張の組に変わります。2つのファイルは DFSR で、GPC の属性は AD DS の複製で、それぞれほかの DC へ届きます。

端末が読むのは参照先 DC の組です。食い違いは、端末が参照した DC の GPC の `versionNumber` と、同じ DC の SYSVOL にある `GPT.ini` の `Version` を照合して調べます（確かめ方は[画面42-29c](#ch42-screen-verify-36-13-b)、[3.2.3節](#ch42-gpt-versions-7d40a36)、[3.2.4節](#ch42-gpt-versions-e9852ed)）。編集した DC の2つの値は、どちらが新しい版かを知る基準になります。別々の DC の値どうしを比べても、端末が受け取った組は分かりません。

2つの複製の間隔と、食い違う組を読んだ端末で各 CSE がどう振る舞うかは、条件によって異なります。複製の遅延時間は構成条件によって変動します。

旧ドメインからの昇格やアップグレードの計画では、SYSVOL が DFSR へ移行済みか、および移行後のバックログや回復状態に問題がないかを先に確認してください（[第13章 2.7節](13-sysvol-dfsr.md#ch13-frs-migration)）。GPO の設定が新しい ADMX で編集されたことは、SYSVOL の複製方式を切り替えた証拠ではありません。[[10]](#ch42-ref-10)

<a id="ch42-observe-gpt-ini-across-dcs" name="ch42-observe-gpt-ini-across-dcs"></a>

#### 2.7.2 複数 DC の SYSVOL にある同一 GPO の GPT.INI バージョンの表示

DC 間で SYSVOL 側の `Version` が一致しているかは、複数の DC を個別に指定した UNC パスから同一 GPO の `GPT.INI` を読み取ることで比較できます（ファイルアクセス経路は[3.2.4節](#ch42-gpt-versions-e9852ed)）。

```powershell
@('dc01.ad.example.com','dc03.ad.example.com') | ForEach-Object {
    $p = "\\$_\SYSVOL\ad.example.com\Policies\{31B2F340-016D-11D2-945F-00C04FB984F9}\GPT.INI"
    [pscustomobject]@{ DC=$_; GptIni=((Get-Content $p) -join ' | ') }
} | Format-List
```

<a id="ch42-screen-verify-36-23" name="ch42-screen-verify-36-23"></a>

![画面42-9 別サイトの DC 間における SYSVOL 内 Default Domain Policy GPT.INI の比較](../images/captures/VERIFY-42-23.png)

**画面42-9**　別サイトの DC 間における SYSVOL 内 Default Domain Policy GPT.INI の比較

[画面42-9](#ch42-screen-verify-36-23)では、`dc01` と別サイトの `dc03` の双方で `GPT.INI` の内容が `[General] | Version=3` で一致しており、[画面42-10](#ch42-screen-verify-36-22)で確認した GPC の `versionNumber`（`3`）ともそろっています。ドメイン名 UNC ではなく DC 名を明示した UNC パスを使うことで、DFS 参照に左右されずに各レプリカの SYSVOL 収束状態を直接比較できます。

実機で確かめる：[4.10.5 GPO を読む DC と書く DC](#ch42-gp-diagnosis-6d25da9)

<a id="ch42-gpo-replication-d1e2494" name="ch42-gpo-replication-d1e2494"></a>

#### 2.7.3 「15分」は決まった値ではない

Learn は、SYSVOL のサイト内の複製を 15分ごとと記し、サイト間の複製はサイトトポロジーとスケジュールで決まる間隔（最短 15分）で行われると記します[[2]](#ch42-ref-2)。これに対し DFSR は、スケジュールが開いていれば変更の検出後まもなく（通常は数秒以内）複製を始めます（[第13章](13-sysvol-dfsr.md)）。どの値も固定の遅延として障害判断に使ってはいけません。DFSR の変更検出、接続、ステージング、バックログ、トポロジー、スケジュール、DC の負荷、AD 設定の取得などが関与します。AD DS のサイト間スケジュールも別の軸です。[[2]](#ch42-ref-2)[[10]](#ch42-ref-10)

遅延は、変更検出、ステージング、バックログ、スケジュールによって前後します。そのため、編集した DC の両側の状態、参照した DC の両側の状態、正常な複製相手、バックログとイベントを見て判断します。15分以内でも障害のことがあり、15分を超えても DFSR の故障とは限りません。正常な伝播待ちと、停止・権限破損・不正な手動編集を分けて調べます。

<a id="ch42-gpo-replication-27a4651" name="ch42-gpo-replication-27a4651"></a>

#### 2.7.4 同時編集

複数管理者が別 DC で同じ GPO を編集すると、AD DS 属性と GPT ファイルの競合解決が同じ単位で動くとは限りません。設定 X と設定 Y を別々に変更したつもりでも、双方が Registry.pol という同じファイルを更新すると片方の内容が失われる可能性があります。複製が成功した状態は、両管理者の意図が完全に統合された状態を意味しません。別の DC で同じ GPO を同時に編集したときに片方の変更が失われる流れを[図42-11](#figure-42-core-group-policy-18)に示します。

<a id="figure-42-core-group-policy-18" name="figure-42-core-group-policy-18"></a>

![図42-11 別の DC で同じ GPO を同時に編集した場合](../images/42-core-group-policy-18.png)

**図42-11**　別の DC で同じ GPO を同時に編集した場合

[図42-11](#figure-42-core-group-policy-18)が示すように、管理者 A と管理者 B が別々の DC で同じ GPO の `Registry.pol` に設定 X と設定 Y を書き込むと、DFSR が変更後の `Registry.pol` を複製します。複製自体は成功しても、ファイル単位の競合解決ではどちらか一方の内容だけが残る場合があり、もう一方の設定が失われます。複製の成功は二人の意図が統合されたことを意味しないため、編集する接続先 DC と担当範囲をあらかじめそろえて運用します。

複数の管理者が同じ GPO を編集するときは、GPMC が読み書きする DC を全員でそろえ、GPO 単位の編集の責任者と時間帯を整理してください。GPO エディターのスナップインが読み書きする DC は、ユーザーの構成のポリシー「Configure Group Policy domain controller selection」で選べます。選択肢は、[PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)（既定）、Active Directory のスナップインと同じ DC、利用できる任意の DC の 3つです（[第43章 2.3節](43-gpmc.md#ch43-dc-selection)）。[[13]](#ch42-ref-13) PDC エミュレーターを管理上の基準にする既定・運用はありますが（[画面42-29a](#ch42-screen-verify-36-13-c)）、それだけがすべてのクライアントの取得元になるわけではありません（端末が別の DC から読む例は[画面42-29c](#ch42-screen-verify-36-13-b)）。管理 DC を固定しても、複製と対象端末での検証は必要です。

<a id="ch42-gpo-replication-02b3aa5" name="ch42-gpo-replication-02b3aa5"></a>

#### 2.7.5 正常に戻ったと判断する条件

設定が全 DC に届いたことを確かめてから、代表端末の GPO 一覧、CSE 結果、実際の設定値、アプリケーション動作を確認してください。GPC と GPT の世代が一致していること、ファイルが存在してアクセスできること、CSE の処理が成功したこと、機能に反映されたことを、段階ごとに検査してください。バージョン値だけを合わせる手動修正は、内容と権限を修復せず症状を隠すおそれがあります。

GPO を復元することは、AD DS や DFSR の複製機構を修復することとは違います。保存内容の修復が必要なら GPMC のバックアップ・復元を使い、複製が停止しているなら複製側の原因も修復します。正常な DC を基準にどちらの内容を採用するかは、変更記録とバックアップを根拠に決めます。[[4]](#ch42-ref-4)

さらに詳しく：[3.2 GPT の物理構造とバージョン](#ch42-gpt-versions)、[3.3 プロトコル、ポート、信頼境界](#ch42-protocol-boundaries)

実機で確かめる：[4.4 SYSVOL のファイルと GPO のバージョンを確認する](#ch42-observe-gpt-versions)

<a id="ch42-observations" name="ch42-observations"></a>

### 2.8 状態の確認に使う値とコマンド

グループポリシーの動作や障害を切り分ける際は、GPC と GPT の世代、権限の構成、選ばれた GPO の一覧、処理イベントの 4つを対応するコマンドやログで確認してください。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| UserVersion と ComputerVersion の AD／SysVol | ユーザー側とコンピューター側それぞれで、GPC と GPT の世代を比較できます。 | `Get-GPO` | [3.2.2節](#ch42-gpt-versions-beb40b1)、[4.4.2節](#ch42-screen-verify-36-04-a-section) |
| Read と Read (from Security Filtering) | 取得のために Read だけを持つ主体と、フィルターで Read と Apply を与えた主体を区別できます。 | GPMC の `Delegation`（委任）タブ（[画面42-21a](#ch42-screen-verify-36-06-a)、[画面42-21c](#ch42-screen-verify-36-06-c)）、`Get-GPPermission` | [2.3.2節](#ch42-security-wmi-filtering-5f81b20)、[4.6.1節](#ch42-screen-verify-36-06-a-section) |
| 適用と除外の一覧 | 今回の処理で選ばれた GPO と、フィルターなどで外れた GPO を確認できます。 | `gpresult /r`、`gpresult /h` | [4.10.2節](#ch42-gp-diagnosis-7a6743b)、[4.10節](#ch42-gp-diagnosis) |
| ActivityID | 同じ 1回の処理に属するイベントを関連付け、取得と拡張処理のどこで失敗したかを絞れます。 | `Microsoft-Windows-GroupPolicy/Operational` ログ、`Get-WinEvent` | [4.10.4節](#ch42-gp-diagnosis-332c94b)、[4.10節](#ch42-gp-diagnosis) |

<a id="ch42-details" name="ch42-details"></a>

## 3. 詳細：GPC・GPT の内部構造・通信経路と既定値

<a id="ch42-gpc-links" name="ch42-gpc-links"></a>

### 3.1 GPO の名前、GPC、リンク

前提：[2.1 GPO の単位と管理・保存・適用の3つの領域](#ch42-gp-purpose)、[2.2 適用する GPO の一覧を作る](#ch42-gpo-selection)

保存と複製の領域のうち、AD DS の側にあるのが GPC と、GPO を管理範囲に結び付けるリンクです。

<a id="ch42-gpc-links-3ff5b89" name="ch42-gpc-links-3ff5b89"></a>

#### 3.1.1 GPO の名前は 3種類ある

GPO には、説明名、GPO 識別子、AD DS オブジェクトの [objectGUID](../GLOSSARY.md#term-object-guid) という3つの名前があります。GPMC に表示される説明名（表示名）は人間が変更できる説明なので、参照の永続的な鍵としては不十分です。GPO 識別子は GPT フォルダー名と GPC の CN に使われる GUID 形式の名前で、GPO を作るときに決まります。AD DS は、その GPC オブジェクトにこれとは別に objectGUID を付けます。つまり2つの GUID は別のもので、[画面42-15a](#ch42-screen-verify-36-01-a)のように、GPC の cn と objectGUID は異なる値になります。[[12]](#ch42-ref-12)

例として、`ad.example.com` ドメインの GPO 識別子を `{11111111-2222-4333-8444-555555555555}` とします。その GPC の DN は次のようになります。

```text
CN={11111111-2222-4333-8444-555555555555},CN=Policies,CN=System,DC=ad,DC=example,DC=com
```

GPT への UNC 参照例は次のとおりです。

```text
\\ad.example.com\SYSVOL\ad.example.com\Policies\{11111111-2222-4333-8444-555555555555}
```

これは架空のドメインと識別子を使った構造例であり、そのまま実行・作成する手順ではありません。GPO は OU に格納されるのではなく、ドメインの System\Policies 配下に格納され、OU などからリンクされます。表示名を変更しても、通常この識別子やリンク先 DN を変更する必要はありません。GPO の 3つの名前と、GPC・GPT を結び付ける識別子の関係を[図42-12](#figure-42-core-group-policy-09)に示します。

<a id="figure-42-core-group-policy-09" name="figure-42-core-group-policy-09"></a>

![図42-12 GPO の名前と、GPC と GPT を結ぶ識別子](../images/42-core-group-policy-09.png)

**図42-12**　GPO の名前と、GPC と GPT を結ぶ識別子

[図42-12](#figure-42-core-group-policy-09)では、AD DS 側の GPC の `cn` と SYSVOL 側の GPT フォルダー名に同じ GPO 識別子（GUID）が使われ、両者を結び付けている構造を示しています。`gPCFileSysPath` にはその GPT フォルダーの UNC パスが入り、`objectGUID` は AD DS がオブジェクトに別途割り当てる値のため `cn` とは一致しません。`displayName` は人間向けの説明名にすぎないため参照の鍵にはせず、GPC の DN と GPT の UNC に共通して現れる GPO 識別子で対応付けを確認します。

Default Domain Policy と Default Domain Controllers Policy の GPO 識別子には既定の値があります。前者は `{31B2F340-016D-11D2-945F-00C04FB984F9}`、後者は `{6AC1786C-016F-11D2-945F-00C04FB984F9}` です。同じ値が別ドメインにも現れるため、識別にはドメインも含めます。識別子が既定の値であっても、GPO の中身が編集されている可能性があり、表示名のよく似た別 GPO も作成できます。そのため、既定の識別子や表示名だけで内容が既定・正常・安全であるとは断定せず、識別子と中身の両方で判断します。[[12]](#ch42-ref-12)

<a id="ch42-gpc-links-1a45ded" name="ch42-gpc-links-1a45ded"></a>

#### 3.1.2 GPC にあるメタデータ

GPC は groupPolicyContainer クラスのオブジェクトです。設定ファイルを検索するための情報と、一覧に含めるかを判断する情報を持ちます。主な属性の役割を次の表に示します。3列目は、値の意味を取り違えやすい点です。

| 属性・情報 | 役割 | 誤解しやすい点 |
|---|---|---|
| displayName | 管理者向けの説明名 | 一意識別子ではない |
| gPCFileSysPath | GPT の UNC 参照 | AD 内に GPT 本体が埋め込まれるわけではない |
| versionNumber | ユーザー側・コンピューター側の変更世代 | 更新日時や OS バージョンではない |
| `flags` | ユーザー側・コンピューター側の無効状態 | リンク有効・無効とは別 |
| gPCMachineExtensionNames | コンピューター設定に関わる拡張識別情報 | インストール済み CSE 一覧ではない |
| gPCUserExtensionNames | ユーザー設定に関わる拡張識別情報 | すべての GPO で同じ値ではない |
| gPCFunctionalityVersion | GPO 形式・機能世代に関する情報 | Server 2025という製品番号ではない |
| gPCWQLFilter | 関連する WMI フィルターへの参照情報 | 生の WQL 本文ではない |
| nTSecurityDescriptor | 読み取り、適用、編集などのアクセス制御 | GPT の NTFS ACL と同一オブジェクトではない |

拡張名属性（`gPCMachineExtensionNames` と `gPCUserExtensionNames`）は、`[{CSEのGUID}{編集拡張のGUID}…]` のように、CSE の GUID と管理側の編集拡張の GUID などを組として並べた文字列です。各組の先頭の GUID が端末で設定を処理する CSE を表し、`35378EAC…` はレジストリ（管理用テンプレート）、`42B5FAAE…` はスクリプト、`827D319E…` はセキュリティ設定の CSE です。[[13]](#ch42-ref-13) 各組の2番目以降の GUID は編集側の拡張を表します。端末は先頭の GUID を手がかりに、その GPO を処理する拡張の一覧を作ります。[[14]](#ch42-ref-14) したがって拡張名は、端末にインストールされた CSE の一覧ではなく、その GPO が設定データを持つ分野の一覧として読みます。

`flags` 属性は GPO 本体の有効状態を表します。`0` は両方有効、`1` はユーザー構成の無効、`2` はコンピューター構成の無効、`3` は両方の無効です。コンピューターの構成かユーザーの構成の一方だけに設定を持つ GPO では、使わない側を無効にすると、端末はその部分を走査しないので処理時間が短くなります。ただしループバック処理を使う GPO では、コンピューターの構成とユーザーの構成の両方を有効にしておく必要があります。[[2]](#ch42-ref-2)

`nTSecurityDescriptor` について、[スキーマ](../GLOSSARY.md#term-schema)が groupPolicyContainer クラスに定める Windows Server 2003 以降の既定のセキュリティ記述子は次のとおりです。どのエントリも子オブジェクトへ継承されます。[[27]](#ch42-ref-27)

| 主体 | 既定のアクセス |
|---|---|
| Domain Admins、Enterprise Admins、CREATOR OWNER、SYSTEM | 読み取り、書き込み、子オブジェクトの作成と削除、削除、アクセス許可と所有者の変更 |
| Authenticated Users | 読み取りと、Apply Group Policy 拡張権利（`edacfd8f-ffb3-11d1-b41d-00a0c968f939`） |
| ENTERPRISE DOMAIN CONTROLLERS | 読み取り |

スキーマの既定の記述子にある CREATOR OWNER の[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）は、継承される ACE では作成者の SID に置き換えられます（[第38章 2.7.4節](38-security-descriptors-acls.md#ch38-ace-inheritance-e4aa020)）。一方、GPO の許可を `Get-GPPermission -All` で読むと、CREATOR OWNER は出力に現れません（[画面42-27b](#ch42-screen-verify-36-11-b)）。出力に並ぶのは、`GpoApply` の Authenticated Users、`GpoEditDeleteModifySecurity` の Domain Admins、Enterprise Admins、SYSTEM、`GpoRead` の ENTERPRISE DOMAIN CONTROLLERS です。

Windows Server 2025 の DC で新しく作った GPO の GPC を `(Get-Acl "AD:<GPC の DN>").Access` で読むと、上の表の 6つの主体の ACE が、どれも継承されない明示の ACE として並びます。このうち CREATOR OWNER の ACE だけは、`InheritanceType` が `Descendents`（子オブジェクトだけに効く継承専用）です。GPC 自身へのアクセスは CREATOR OWNER 以外の ACE で決まります。CREATOR OWNER の ACE は、前の段落のとおり子オブジェクトへ継承されるときに作成者の SID に置き換わります。同じ GPC の下には `CN=Machine` と `CN=User` の 2つの container オブジェクトが作られ、`gPCFunctionalityVersion` は 2 です。同じドメインのほかの 19 個の GPO（既定の 2つの GPO を含む）でも、`gPCFunctionalityVersion` はすべて 2 です。

GPT のフォルダーの NTFS の ACL は、GPC の ACL と別に作られます。同じ DC で `icacls` を使って読んだ結果は次のとおりです。

| GPT のフォルダー | ACL |
| --- | --- |
| 新しく作った GPO | Domain Admins、Enterprise Admins、SYSTEM がフル コントロール、ENTERPRISE DOMAIN CONTROLLERS と Authenticated Users が読み取りと実行。どれもサブフォルダーとファイルへ継承（`(OI)(CI)`）。CREATOR OWNER は継承専用（`(OI)(CI)(IO)`）のフル コントロール |
| Default Domain Policy | Authenticated Users と Server Operators が読み取りと実行、SYSTEM がフル コントロール。Administrators は、このフォルダーには読み取り・書き込み・アクセス許可と所有者の変更、サブフォルダーとファイルにはフル コントロール。どの主体も、このフォルダーへの ACE と継承専用（`(OI)(CI)(IO)`）の ACE を分けて持つ。CREATOR OWNER は継承専用のフル コントロール |

ドメインの作成時に作られる Default Domain Policy と、GPMC などで後から作る GPO とでは、GPT の ACL の主体が違います。

拡張名の GUID と GPT のファイルがずれると、設定があるのに CSE の呼び出し対象から漏れたり、逆に対象になってもファイルが見つからなかったりする食い違いが生じます。文字列が存在するだけでは設定の完全性を証明できず、Active Directory Service Interfaces（ADSI）Edit で書式を推測して手書きするとこうした食い違いを招きます。編集には必ず GPMC と公式仕様に従った手順を使ってください。

WMI フィルターは別の参照で結ばれます。GPC が持つのは、`gPCWQLFilter` 属性による参照だけです。この属性は、ドメインの完全修飾ドメイン名（FQDN）とフィルターの GUID を並べた `[<ドメインのFQDN>;{フィルターのGUID};0]` 形式で、フィルター本体は同一ドメインの `CN=SOM,CN=WMIPolicy,CN=System` 配下にある `msWMI-Som` オブジェクトに置かれます（[2.3.4節](#ch42-security-wmi-filtering-1367c86)、[画面42-22a](#ch42-screen-verify-36-07-a)）。`msWMI-Som` は表示名を `msWMI-Name`、説明を `msWMI-Parm1` に持ち、`msWMI-Parm2` にクエリ数と各要素の文字数に続けてクエリ言語（`WQL`）・名前空間（例：`root\CIMv2`）・WQL クエリ本文をセミコロン区切りで保持します（値の例は[4.6.5節](#ch42-screen-verify-36-07-a-section)の `1;3;10;57;WQL;…`）。

スキーマ上は省略できる属性であっても、実際に正常な GPO として使用するには必要な値があります。例えば GPT 参照が欠けた GPC は、ディレクトリ検索に現れてもファイル取得に失敗し得ます。GPC があること、GPT へ到達できること、ファイルの内容が正しいことは別々の原因で失敗するため、1つが確認できても残りは別の検査で確かめる必要があります。

実機で確かめる：[4.3.1 ADSI Edit で開いた Default Domain Policy の GPC](#ch42-screen-verify-36-01-a-section)、[4.3.2 Get-ADObject で読んだ GPC の属性](#ch42-screen-verify-36-01-d-section)、[4.3.3 Default Domain Policy の GPT フォルダー](#ch42-screen-verify-36-01-b-section)

<a id="ch42-observe-gpc-flags-version" name="ch42-observe-gpc-flags-version"></a>

#### 3.1.3 CN=Policies 配下 GPO オブジェクトの flags 属性と versionNumber の表示

ユーザー側・コンピューター側の有効状態を表す `flags` 属性と合成世代番号 `versionNumber` は、`CN=Policies,CN=System` 配下の `groupPolicyContainer` オブジェクトに保持されています（世代番号の構造は[3.2.2節](#ch42-gpt-versions-beb40b1)、既定値は[3.5節](#ch42-settings-limits)）。

```powershell
Get-ADObject -SearchBase 'CN=Policies,CN=System,DC=ad,DC=example,DC=com' `
    -LDAPFilter '(objectClass=groupPolicyContainer)' `
    -Properties displayName,flags,versionNumber |
    Select-Object -First 8 displayName,flags,versionNumber |
    Format-Table -AutoSize
```

<a id="ch42-screen-verify-36-22" name="ch42-screen-verify-36-22"></a>

![画面42-10 groupPolicyContainer の displayName・flags・versionNumber 一覧](../images/captures/VERIFY-42-22.png)

**画面42-10**　groupPolicyContainer の displayName・flags・versionNumber 一覧

[画面42-10](#ch42-screen-verify-36-22)では、表示された 8件すべての GPO で `flags` が `0`（ユーザー構成・コンピューター構成ともに有効）になっています。`versionNumber` はコンピューター設定だけを持つ `Default Domain Policy` が `3`（上位 0、下位 3）、`Default Domain Controllers Policy` が `4`（上位 0、下位 4）であるのに対し、ユーザー設定も編集された `Kiosk-Loopback` は `65539`（`1 × 65536 + 3`、ユーザー世代 1・コンピューター世代 3）となっており、上位 16ビットと下位 16ビットの合成構造がそのまま読めます。GPMC の `GPO Status` を切り替えると `flags` が `0`（両方有効）・`1`（ユーザー構成無効）・`2`（コンピューター構成無効）・`3`（両方無効）へ変わり、無効化した側はその GPO がリンクされていてもすべての端末で処理されなくなります。

<a id="ch42-gpc-links-2f638bb" name="ch42-gpc-links-2f638bb"></a>

#### 3.1.4 リンクは GPO ではなく管理範囲の側の属性

サイト・ドメイン・OU は gPLink に GPC へのリンクとリンクオプションを記録します。gPOptions は継承ブロックに関係します。[[15]](#ch42-ref-15) したがって GPO の設定バックアップとリンクのバックアップは範囲が異なります。GPO を復元しても削除された OU リンクが自動的に再構成されるとは限りません。[[3]](#ch42-ref-3)[[4]](#ch42-ref-4)

`gPLink` の末尾の数値はビットマスクで、0 が有効、1 が無効、2 が Enforced（3 は無効かつ Enforced）を表します。[[15]](#ch42-ref-15) 継承のブロックは `gPOptions` に現れ、値が "1" のときだけブロックされ、空や 0 はブロックなしです。[[14]](#ch42-ref-14) 新しいリンクは `gPLink` の先頭に入り、右端のリンクが最も優先度が高くなります。[[15]](#ch42-ref-15) リンク情報の保存場所と `gPLink` の値の読み方を[図42-13](#figure-42-core-group-policy-10)に示します。

<a id="figure-42-core-group-policy-10" name="figure-42-core-group-policy-10"></a>

![図42-13 gPLink の読み方と GPO への参照](../images/42-core-group-policy-10.png)

**図42-13**　gPLink の読み方と GPO への参照

[図42-13](#figure-42-core-group-policy-10)のとおり、OU などのコンテナー側の `gPLink` には対象 GPC の DN と末尾の状態数値が組で並び、先頭から末尾へ向かうほど優先度が高くなります。リンクの状態はコンテナー側の属性に記録されるため、GPO 本体のバックアップにはリンク情報が含まれません。

リンクの無効化はその場所からの適用経路を止めます。同じ GPO が別の OU にもリンクされていれば別経路は残ります。GPO 状態でユーザー構成を無効にすると、どのリンクから選ばれてもそのユーザー側を処理しません。GPO そのものを削除すると、GPC と GPT が失われ、残存リンクは無効参照になり得ます。

サイトオブジェクトは構成パーティションにあり、ドメインと OU はそれぞれのドメインパーティションにあります。サイトにリンクした GPO の本体は、どれかのドメインにあります。端末は、GPO のあるドメインが自分のドメインと違えば、そのドメインの DC に接続し直して GPO を確認します。[[14]](#ch42-ref-14) [フォレスト](../GLOSSARY.md#term-forest)に複数ドメインがあるとき、端末は参照先のドメインの DC へ到達でき、アクセス権を持っている必要があります。到達できない端末や応答の遅い端末では、GPO の取得が失敗したり遅れたりします。通常の OU 設計で対応できる設定を、クロスドメインリンクやサイトのリンクへ集約すると、取得の失敗や遅れが起こる範囲が広がります。

`CN=Users` や `CN=Computers` は、OU ではない通常のコンテナーなので、OU と同じ方法では GPO を直接リンクできません。ドメインへのリンクは適用され得ますが、役割別の範囲制御は OU を作成し、その中にオブジェクトを配置して設計します。グループへの所属はリンク範囲を絞る条件であり、リンクそのものの代わりにはなりません。

DC のコンピューターオブジェクトは、既定の `Domain Controllers` OU から移動しないことが推奨されています。他の OU へ移動させると `Default Domain Controllers Policy` の適用対象から外れ、DC の動作に必須のユーザー権利や監査・セキュリティ設定が適用されなくなり、DC が正常に機能しなくなることがあります。[[23]](#ch42-ref-23)

実機で確かめる：[4.3.4 リンク直後と Enforced にした後の gPLink](#ch42-screen-verify-36-02-a-section)、[4.3.5 リンクの無効化と継承のブロックで変わる gPLink と gPOptions](#ch42-screen-verify-36-02-b-section)、[4.3.6 ブロックを解除した後の gPOptions と継承されるリンク](#ch42-screen-verify-36-02-c-section)

<a id="ch42-observe-site-gplink-gpoptions" name="ch42-observe-site-gplink-gpoptions"></a>

#### 3.1.5 構成 NC 配下サイトオブジェクトの gPLink・gPOptions 属性の表示

サイト単位の GPO リンクと継承ブロック設定は、構成 NC の `CN=Sites` 配下にある `site` オブジェクトの `gPLink` と `gPOptions` 属性に格納されています（起点の扱いは[2.2.1節](#ch42-gpo-selection-26f4135)）。

```powershell
Get-ADObject -SearchBase "CN=Sites,$((Get-ADRootDSE).configurationNamingContext)" `
    -LDAPFilter '(objectClass=site)' -Properties gPLink,gPOptions |
    Format-Table Name,gPLink,gPOptions -AutoSize
```

<a id="ch42-screen-verify-36-24" name="ch42-screen-verify-36-24"></a>

![画面42-11 CN=Sites 配下サイトオブジェクトの gPLink・gPOptions 一覧](../images/captures/VERIFY-42-24.png)

**画面42-11**　CN=Sites 配下サイトオブジェクトの gPLink・gPOptions 一覧

[画面42-11](#ch42-screen-verify-36-24)では、`Default-First-Site-Name` と `Osaka` の2つのサイトオブジェクトが表示され、どちらも `gPLink` と `gPOptions` が空欄（サイトにリンクした GPO なし）です。サイトオブジェクトはフォレスト全体へ複製される構成パーティションにあるため、ここに `gPLink` が設定されている場合は、そのサイトに属する端末がリンク先 GPO を持つドメインの DC へ接続できるかも確認してください。

<a id="ch42-gpt-versions" name="ch42-gpt-versions"></a>

### 3.2 GPT の物理構造とバージョン

前提：[2.1 GPO の単位と管理・保存・適用の3つの領域](#ch42-gp-purpose)、[2.7 複製と整合性](#ch42-gpo-replication)

GPC が GPO の識別と状態を持つのに対し、設定の中身の多くは SYSVOL の GPT にファイルとして置かれます。GPT の GPT.ini と GPC の両方にあるバージョン番号は、端末が処理を省略するかどうかの判断や、複製の遅れを調べるときの手掛かりになります。

<a id="ch42-gpt-versions-d12a19b" name="ch42-gpt-versions-d12a19b"></a>

#### 3.2.1 ファイル構成

GPT のルートには GPT.ini があります。コンピューター設定は Machine、ユーザー設定は User に分かれ、必要な拡張のファイルやサブディレクトリが作成されます。GPT の構成の例を次に示します。存在するファイルは GPO によって異なります。

```text
{GPO識別子}\
  GPT.ini
  Machine\
    Registry.pol
    Microsoft\Windows NT\SecEdit\GptTmpl.inf
    Scripts\scripts.ini
    Scripts\Startup\
    Scripts\Shutdown\
  User\
    Registry.pol
    Scripts\scripts.ini
    Scripts\Logon\
    Scripts\Logoff\
```

`GPT.ini` の `[General]` セクションには `Version=<合成世代値>` が記録されます。`GPT.ini` に `displayName` 行が含まれる場合もありますが、端末が使う表示名は GPC の `displayName` 属性から取得するため、`GPT.ini` 側の `displayName` が GPO の現在の表示名と一致するとは限らず、表示名の根拠にはしません。[[14]](#ch42-ref-14) Windows Server 2025 の DC で `New-GPO -Name '<GPO名>'` で名前を付けて GPO を作っても、`GPT.ini` の `displayName` は `New Group Policy Object` になります。

管理用テンプレートの ADMX/ADML はこの GPO ごとの設定ペイロードとは別であり、ドメインの [Central Store](../GLOSSARY.md#term-central-store) を使用する場合は Policies\PolicyDefinitions に置きます。Registry.pol は選択したレジストリ設定を収めます。ADMX の更新で既存の Registry.pol が自動生成され直すことはなく、ADMX 削除で既存設定が自動解除されることもありません。[[6]](#ch42-ref-6)

セキュリティ設定には、GptTmpl.inf 以外にも複数の保存形式があります。[高度な監査](../GLOSSARY.md#term-advanced-audit-policy)、Windows Firewall、証明書、自動登録などはそれぞれ独自の拡張と保存形式を持ちます。編集画面ではどれも Windows Settings\Security Settings の下に並びますが、同じ CSE・同じファイルで処理されるとは限りません。別の CSE と保存形式を持つ設定は処理が始まる契機や失敗のしかたも異なるため（たとえば[4.10.4節](#ch42-gp-diagnosis-332c94b)で見る高度な監査の `E_PENDING`）、編集画面上の配置を同じ適用契機の根拠にはしません。

実機で確かめる：[4.4.1 ドメイン名の UNC で読んだ GPT と GPT.ini](#ch42-screen-verify-36-03-a-section)

<a id="ch42-gpt-versions-beb40b1" name="ch42-gpt-versions-beb40b1"></a>

#### 3.2.2 2つの16ビット世代

GPC の versionNumber と GPT.ini の Version は、ユーザー側とコンピューター側の世代を1つの値に組み合わせます。上位16ビットがユーザー側、下位16ビットがコンピューター側です。例えばユーザー世代2、コンピューター世代7なら、合成値は `2 × 65536 + 7 = 131079` です。これは数値の例であり、値を書き換える手順ではありません。[[12]](#ch42-ref-12)

GPMC でユーザー側・コンピューター側それぞれの AD のバージョンと SYSVOL のバージョンを比較できます。編集操作により関連する世代が更新され、端末は以前処理した世代との違いを判断材料にします。リンクの変更、OU 移動、フィルター変更では、GPO 内部の設定ファイルを変更しなくても適用一覧が変わります。そのため「Version が同じなら何も変化していない」とは言えません。

世代は内容の暗号学的ハッシュでも、全 DC 共通のコミット識別子でもありません。同じ世代番号なのに不適切な直接ファイル編集で内容が異なることも、異なる世代で同じ内容になることもあり得ます。世代を照合すると、GPC と GPT が同じ編集の結果かを確かめられます。ただし、破損、権限、拡張データ、署名の検査の代わりにはなりません。

実機で確かめる：[4.4.2 変更前の 3つのバージョンの値](#ch42-screen-verify-36-04-a-section)、[4.4.3 コンピューターの構成を 1つ変えた後](#ch42-screen-verify-36-04-b-section)、[4.4.4 ユーザーの構成を 1つ変えた後](#ch42-screen-verify-36-04-c-section)、[4.4.5 リンクの無効化と有効化の前後](#ch42-screen-verify-36-04-d-section)

<a id="ch42-gpt-versions-7d40a36" name="ch42-gpt-versions-7d40a36"></a>

#### 3.2.3 2つの世代を分解して読む例

検証の例として、管理 DC の GPC と GPT.ini のバージョン番号が共に131079で、受信 DC では GPC が131079、GPT.ini が131078だとします。上位16ビットのユーザー世代は両方2であり、下位16ビットのコンピューター世代だけが7と6で異なります。ユーザー設定も必ず古い、と合成値だけから判断してはいけません。

この場合は、コンピューター側の変更が GPT へ到達していない可能性を調べます。ただしそれが唯一の原因とは限りません。編集途中、複製停止、直接ファイル編集、バックアップの不適切な展開などを、実際の変更記録とファイル内容に照らします。値の差が1だから1つの設定だけ未反映、と設定項目の数に変換してはいけません。世代は編集のたびに増え、1回の編集に複数の設定が含まれうるからです。

次に、目的 CSE のファイルを確かめてください。管理用テンプレートなら Machine\Registry.pol、セキュリティなら該当の GptTmpl.inf または固有データ、スクリプトなら割当情報と本体を確認してください。世代が一致していても、ファイルがない、内容が破損している、読み取り主体がアクセスできない状態は、世代とは別に確かめる必要があります。

管理 DC の設定レポート、受信 DC の設定レポート、GPT.ini、ファイルの存在と内容を比較します。管理者として読めた状態と、端末がコンピューターコンテキストで読めた状態を分けます。調査用にコピーしたファイルを、本番の SYSVOL へ書き戻して整合させてはいけません。SYSVOL に書いた変更は DFSR によって全 DC へ複製され、本来の内容を上書きするおそれがあります。

<a id="ch42-gpt-versions-e9852ed" name="ch42-gpt-versions-e9852ed"></a>

#### 3.2.4 ファイルアクセス経路

ドメイン名の SYSVOL UNC は DFS 参照を利用して実際の DC へ到達します。調査時には `\\ad.example.com\SYSVOL\...` というドメイン経路と、`\\dc01.ad.example.com\SYSVOL\...` という特定 DC 経路を使い分けます。前者は通常の利用経路の検査に、後者は特定レプリカの比較に役立ちます。どちらも名前解決、SMB 認証、共有とファイルのアクセス許可が必要になります。コンピューターの構成には「Enable AD/DFS domain controller synchronization during policy refresh」（`ResetDfsClientInfoDuringRefreshPolicy`）というポリシーがあります。有効にすると、Group Policy クライアントは、AD DS の読み取りに使っている DC と同じ DC に DFS 共有を接続します。[[13]](#ch42-ref-13)

Windows 11（ビルド 26300）で `gpupdate /target:computer /force` を実行した直後に調べると、GPC を読んだ DC と SYSVOL の接続先は同じ DC です。

| 確かめた値 | 結果 |
| --- | --- |
| `gpresult /scope computer /v` の `Group Policy was applied from` | `DC02.ad.example.com` |
| GroupPolicy/Operational ログの 5308 の `Domain Controller Name` | `DC02.ad.example.com` |
| `\\ad.example.com\SYSVOL` の DFS の参照先（`NetDfsGetClientInfo` で読んだ、状態値 `0x6`（online かつ active）の参照先） | `DC02.ad.example.com\sysvol` |
| `Get-SmbConnection` の `ServerName`（共有 `sysvol`） | `DC02.ad.example.com` |

これは 1回の確認の結果で、常に同じ DC になることを示すものではありません。GPC と GPT を別の DC から読んでいないかは、この表の値を並べて確かめます。

コンピューターのポリシー処理では、CSE は LocalSystem として呼び出され、ネットワークへはコンピューターのトークン、つまりコンピューターアカウントとして接続します。[[16]](#ch42-ref-16) そのため、管理者の資格情報でエクスプローラーから GPT.ini を開けても、コンピューターアカウントで読めるとは限りません。GPT のファイルを読めないエラー（イベント 1058）を調べるときも、失敗したユーザーまたはコンピューターの資格情報で確認します。[[5]](#ch42-ref-5) 読み取る主体と接続先を合わせて検証します。ユーザー GPO を取得するときのセキュリティコンテキストは、2016年の更新の前後で違います（[2.3.2節](#ch42-security-wmi-filtering-5f81b20)）。

<a id="ch42-observe-client-gpt-ini-read" name="ch42-observe-client-gpt-ini-read"></a>

#### 3.2.5 クライアント端末からの SYSVOL 上の GPT.INI 読み取りの表示

DFS 参照・SMB 認証・NTFS 読み取り権限が正常に機能している場合、クライアント端末からドメイン名ベースの SYSVOL UNC パスで `GPT.INI` を読み取れます（ファイル構成は[3.2.1節](#ch42-gpt-versions-d12a19b)）。

```powershell
$ini = '\\ad.example.com\SYSVOL\ad.example.com\Policies\{31B2F340-016D-11D2-945F-00C04FB984F9}\GPT.INI'
Get-ChildItem $ini | Select-Object Name,Length,LastWriteTime | Format-Table -AutoSize
Get-Content $ini
```

<a id="ch42-screen-verify-36-28" name="ch42-screen-verify-36-28"></a>

![画面42-12 クライアント端末からの GPT.INI ファイル情報と内容確認](../images/captures/VERIFY-42-28.png)

**画面42-12**　クライアント端末からの GPT.INI ファイル情報と内容確認

[画面42-12](#ch42-screen-verify-36-28)では、22バイトの `GPT.INI` のメタデータに続いて、`[General]` と `Version=3` の 2行が正常に読み取れています。イベント `1058` が発生している端末では、同じパスへのアクセスで名前解決失敗・到達不能・アクセス拒否のいずれが返るかを切り分けます（コンピューターポリシーの取得主体であるコンピューターアカウントの権限もあわせて確認してください）。

<a id="ch42-protocol-boundaries" name="ch42-protocol-boundaries"></a>

### 3.3 プロトコル、ポート、信頼境界

前提：[2.1 GPO の単位と管理・保存・適用の3つの領域](#ch42-gp-purpose)、[2.7 複製と整合性](#ch42-gpo-replication)

GPO の処理は1つの通信経路で完結せず、GPC の読み取り、GPT の読み取り、リモート管理のそれぞれが別のプロトコルとポートを使います。いずれか1つを塞ぐ変更は、他の経路を正常に見せたまま特定の機能だけを止め得ます。

| 通信 | 主な用途 | 代表的なポート・注意 |
|---|---|---|
| DNS | DC 探索、DC/共有名の解決 | TCP/UDP 53 |
| Kerberos | ドメイン認証、[サービスチケット](../GLOSSARY.md#term-service-ticket) | TCP/UDP 88。時刻同期と[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）も関係 |
| LDAP | SOM、リンク、GPC、属性の読み取り・管理 | 通常 TCP 389。署名などを別途検討 |
| SMB | GPT.ini、Registry.pol、スクリプトなど | TCP 445。認証・署名・UNC 保護も必要 |
| RPC/Distributed Component Object Model（DCOM）/WMI | リモート Results、Modeling、管理機能 | TCP 135と対象構成の動的 RPC。通常の GPT 取得とは別 |
| AD DS/DFSR の DC 間通信 | GPC/GPT の複製 | 端末向けの389/445だけで説明できない |

表に挙げた通信のうち、端末が GPO を取得するときに使う 4つのプロトコルとその順序を[図42-14](#figure-42-core-group-policy-19)に示します。

<a id="figure-42-core-group-policy-19" name="figure-42-core-group-policy-19"></a>

![図42-14 GPO の取得で端末が使う通信](../images/42-core-group-policy-19.png)

**図42-14**　GPO の取得で端末が使う通信

[図42-14](#figure-42-core-group-policy-19)のとおり、端末の GPSvc はまず DNS で DC の名前を解決し、次に Kerberos でチケットを取得し、LDAP で GPC やリンクを読み取ったうえで、SMB で GPT のファイルを確認します。ただし DNS・Kerberos・LDAP・SMB に応答する DC は常に同じとは限らず、チケットを発行した DC と GPO を読み取る DC が別になることもあります（実機のパケット記録は[4.9節](#ch42-observe-protocol-boundaries)で確認します）。RPC・DCOM・WMI によるリモート管理や DC 間の複製は、上の表のとおり別の経路で行われます。

ファイアウォールを設計するときは、この表の通信に加えて、ドメイン参加、信頼、パスワード変更、時刻同期、DC 間の複製に必要な通信も許可してください。NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）が使われる構成もありますが、現行の署名・認証強化方針の下で、問題解決のため無条件に NTLM や匿名アクセスを許可する設計は避けてください。許可すると、署名と認証の強化で守っていたものを外すことになるからです。[[5]](#ch42-ref-5)[[11]](#ch42-ref-11)

LDAP の署名は LDAP 通信の完全性、SMB 署名は SMB 通信の完全性に関係します。両者は別の層です。GPT のファイルが読めない場合に [LDAP 署名](../GLOSSARY.md#term-ldap-signing)を弱めても原因に作用しない可能性があります。SYSVOL/NETLOGON の Hardened UNC Paths などの保護も、GPO ファイルへ到達する通信の信頼性を守るもので、GPO の Apply 権限を与える機能ではありません。

外部 UNC を参照するスクリプトやソフトウェア配布では、その外部共有への通信も必要となります。GPO 取得に必要な DC 通信が正常でも配布元が停止していれば拡張は失敗し得ます。外部共有に同じファイル名を置ける人は、そのファイルを取得する端末で実行される内容を変えられるため、共有の書き込み権限も GPO と同様に管理する必要があります。

<a id="ch42-observe-gp-1006-1058-1129-events" name="ch42-observe-gp-1006-1058-1129-events"></a>

#### 3.3.1 System ログの GroupPolicy エラーイベント（1006・1058・1129）の表示

取得段階の代表的な失敗は、クライアント端末の `System` ログに `Microsoft-Windows-GroupPolicy` プロバイダーのイベント `1006`・`1058`・`1129` として記録されます（`ActivityID` による追跡は[4.10.4節](#ch42-gp-diagnosis-332c94b)、一覧は[3.5節](#ch42-settings-limits)）。

イベントビューアー（`eventvwr.msc`）では、`Windows Logs` → `System`（Windows ログ → システム）を開き、右ペインの `Filter Current Log`（現在のログをフィルター）でイベントソースに `GroupPolicy`、イベント ID に `1006, 1058, 1129` を指定します。XML タブの手動クエリや PowerShell の `Get-WinEvent -FilterXPath` で共通して使える XPath 1.0 式は次のとおりです。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[Provider[@Name='Microsoft-Windows-GroupPolicy'] and (EventID=1006 or EventID=1058 or EventID=1129)]]
```

PowerShell で手早く件数と日時を一覧したい場合は次のコマンドも使えます。

```powershell
Get-WinEvent -LogName 'System' -FilterXPath "*[System[Provider[@Name='Microsoft-Windows-GroupPolicy'] and (EventID=1006 or EventID=1058 or EventID=1129)]]" -MaxEvents 6 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated,Id,LevelDisplayName -AutoSize
```

<a id="ch42-screen-verify-36-25" name="ch42-screen-verify-36-25"></a>

![画面42-13 System ログの Microsoft-Windows-GroupPolicy 1006/1058/1129 検索結果](../images/captures/VERIFY-42-25.png)

**画面42-13**　System ログの Microsoft-Windows-GroupPolicy 1006/1058/1129 検索結果

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `1006` | `System` | `Microsoft-Windows-GroupPolicy` | DC への [LDAP バインド](../GLOSSARY.md#term-ldap-bind)失敗（エラーコード・対象 DC） | 認証・Kerberos チケット・LDAP 署名／接続に問題がある |
| `1058` | `System` | `Microsoft-Windows-GroupPolicy` | SYSVOL 上の `gpt.ini` 読み取り失敗（UNC パス） | SMB（TCP 445）・DFS 参照・SYSVOL 共有／NTFS 権限に問題がある |
| `1129` | `System` | `Microsoft-Windows-GroupPolicy` | ネットワーク接続不足によるポリシー処理失敗（`Error`） | DC へのネットワーク到達性が確立できていない |

[画面42-13](#ch42-screen-verify-36-25)では、`2026/11/17 11:34:33` と `11:34:35` に `Id : 1129`（`LevelDisplayName : Error`）が 2件記録されており、それ以降に新しいエラーは出ていません。`1006`・`1058`・`1129` のどれが出ているかによって調査先が認証・SMB・ネットワーク到達性に分かれ、各イベントの詳細にある `ActivityID` から `Operational` ログへ追跡できます。

実機で確かめる：[4.9.1 Kerberos で絞った一覧（DC の対応表つき）](#ch42-screen-verify-36-10-a-section)、[4.9.2 LDAP で絞った一覧](#ch42-screen-verify-36-10-b-section)、[4.9.3 SMB2 で絞った一覧（SYSVOL の読み取り）](#ch42-screen-verify-36-10-d-section)、[4.10.4 ActivityID で1回の処理を追う](#ch42-gp-diagnosis-332c94b)

<a id="ch42-server-version" name="ch42-server-version"></a>

### 3.4 Windows Server 2025 での状態

前提：[2.1 GPO の単位と管理・保存・適用の3つの領域](#ch42-gp-purpose)、[2.3 セキュリティフィルターと WMI フィルター](#ch42-security-wmi-filtering)、[2.7 複製と整合性](#ch42-gpo-replication)

Windows Server 2025 でも GPC と GPT の二重保存、LSDOU、リンク、フィルター、CSE という基本モデルは継続します。GPC は AD DS、GPT は SYSVOL（DFSR）で別々に複製されるので、[2.7節](#ch42-gpo-replication)の注意がそのまま当てはまります。GPT が AD のデータベースに統合されたわけでも、DFSR が AD DS 複製の一部になったわけでもありません。[[1]](#ch42-ref-1)[[2]](#ch42-ref-2)

管理用テンプレートは ADMX/ADML と Central Store を基準にします（Central Store とローカル定義の扱いは[第46章 2.3節](46-administrative-templates.md#ch46-central-store)）。Central Store は自動生成・自動更新されず、管理者が管理します。新しい Windows クライアントの ADMX を配置すると、表示できる項目は増えますが対象 OS の実装までは増えません。旧 ADM のようにタイムスタンプを比較して更新する仕組みや、GPO ごとにファイルが自動コピーされる仕組みはないため、管理者が更新しなければ Central Store の内容は古いままになります。[[6]](#ch42-ref-6)

MS16-072のコンピューター Read 要件は、ユーザー GPO のフィルター設計の必須条件です。[2.3.2節](#ch42-security-wmi-filtering-5f81b20)で確認したとおり、ユーザーの Read/Apply とコンピューターの取得 Read を切り分け、GPMC の Scope だけを見ず Delegation と GPT アクセスも確認してください。[[7]](#ch42-ref-7)

セキュリティ構成では、Security Compliance Toolkit（SCT）の Windows Server 2025 用ベースライン、役割別の差、OSConfig など GPO 以外の管理手段との競合に注意が要ります。GPO の適用順が決めるのは GPO 同士の競合だけで、別の仕組みが同じ設定を書き込む場合にどちらが勝つかは決められません。高度な監査や各機能の固有処理もあわせて確かめてください。

スクリプトは、ログオン、ログオフ、起動、シャットダウンの契機で実行されます。バックグラウンド更新のたびにスクリプトが実行されるわけではありません。VBScript は Windows Server 2025 ではオンデマンド機能（FOD）として事前にインストールされますが、非推奨です。Windows PowerShell 2.0は2025年9月の更新で削除されましたが、これは Windows PowerShell 5.1の存在とは別の話であり、Scripts 拡張そのものの削除でもありません（[第48章](48-scripts.md#ch48-script-runtimes)）。

<a id="ch42-settings-limits" name="ch42-settings-limits"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.2 適用する GPO の一覧を作る](#ch42-gpo-selection)、[2.4 ループバック処理](#ch42-loopback)、[2.5 処理の契機、キャッシュ、低速リンク](#ch42-processing-triggers)、[3.1 GPO の名前、GPC、リンク](#ch42-gpc-links)、[3.2 GPT の物理構造とバージョン](#ch42-gpt-versions)

本章で扱うグループポリシー基盤の主な属性値、レジストリ設定先、タイマー既定値、上限は次のとおりです。[[2]](#ch42-ref-2)[[5]](#ch42-ref-5)[[12]](#ch42-ref-12)[[13]](#ch42-ref-13)[[14]](#ch42-ref-14)[[15]](#ch42-ref-15)[[20]](#ch42-ref-20)[[22]](#ch42-ref-22)[[23]](#ch42-ref-23)

| 項目・設定 | 保存先・識別子 | 既定値・値の意味・上限 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| 1 プリンシパルあたりの適用 GPO 上限 | GPSvc の評価一覧上限 | ユーザー・コンピューターあたり最大 `999` 件[[22]](#ch42-ref-22) | [2.2.1 コンピューター側とユーザー側](#ch42-gpo-selection-26f4135) | [4.5.2節](#ch42-screen-verify-36-05-b-section) |
| 既定のシステム GPO の識別子 | `CN=Policies,CN=System,<ドメインDN>` | Default Domain Policy：`{31B2F340-016D-11D2-945F-00C04FB984F9}`、Default Domain Controllers Policy：`{6AC1786C-016F-11D2-945F-00C04FB984F9}`（DC のコンピューターオブジェクトは `Domain Controllers` OU から移動しないことが推奨される[[23]](#ch42-ref-23)） | [3.1.1 GPO の名前は 3種類ある](#ch42-gpc-links-3ff5b89)、[3.1.4 リンクは GPO ではなく管理範囲の側の属性](#ch42-gpc-links-2f638bb) | [4.3.1節](#ch42-screen-verify-36-01-a-section)、[4.3.3節](#ch42-screen-verify-36-01-b-section) |
| GPC の `versionNumber` / `GPT.ini` の `Version` | GPC 属性・`SYSVOL\...\GPT.ini` | 32ビット整数（上位 16ビット＝ユーザー世代 `Version >> 16`、下位 16ビット＝コンピューター世代 `Version & 0xFFFF`）[[12]](#ch42-ref-12)[[14]](#ch42-ref-14) | [3.2.2 2つの16ビット世代](#ch42-gpt-versions-beb40b1) | [4.4.2節](#ch42-screen-verify-36-04-a-section)、[2.7.2節](#ch42-observe-gpt-ini-across-dcs) |
| GPC の `flags` 属性 | GPC 属性 | `0`：両方有効、`1`：ユーザー構成無効、`2`：コンピューター構成無効、`3`：両方無効[[14]](#ch42-ref-14) | [3.1.2 GPC にあるメタデータ](#ch42-gpc-links-1a45ded) | [3.1.3節](#ch42-observe-gpc-flags-version) |
| SOM の `gPLink` オプション値と `gPOptions` | サイト・ドメイン・OU の属性 | `gPLink` 末尾：`0`＝有効、`1`＝リンク無効、`2`＝Enforced、`3`＝無効かつ Enforced（右端が最優先）。`gPOptions`：`1`＝Block Inheritance（空または `0` はブロックなし）[[14]](#ch42-ref-14)[[15]](#ch42-ref-15) | [2.2.3 Enforced と Block Inheritance](#ch42-gpo-selection-94f0d5a)、[3.1.4 リンクは GPO ではなく管理範囲の側の属性](#ch42-gpc-links-2f638bb) | [4.3.4節](#ch42-screen-verify-36-02-a-section)、[4.3.7節](#ch42-observe-enforced-vs-block)、[3.1.5節](#ch42-observe-site-gplink-gpoptions) |
| ループバック処理モード | `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` の `UserPolicyMode` | 未構成：通常処理、`1`：Merge（通常一覧の後にコンピューター場所の一覧を追加）、`2`：Replace（コンピューター場所の一覧で置換）[[2]](#ch42-ref-2)[[13]](#ch42-ref-13) | [2.4 ループバック処理](#ch42-loopback) | [4.7節](#ch42-observe-loopback)、[2.4.5節](#ch42-observe-gpo-loopback-mode-reg) |
| 高速ログオン最適化の無効化（ネットワーク待機） | `HKLM\SOFTWARE\Policies\Microsoft\Windows NT\CurrentVersion\Winlogon` の `SyncForegroundPolicy` | Windows クライアント既定：未構成（非同期フォアグラウンド優先）。有効時 `1`：起動・ログオン時にネットワーク待機して同期処理。Windows Server 2008 以降は既定で同期処理[[20]](#ch42-ref-20) | [2.5.3 同期が必要な設定](#ch42-processing-triggers-566072b) | [2.5.4節](#ch42-observe-sync-foreground-policy) |
| バックグラウンド定期更新間隔 | `HKLM`（コンピューター・DC）および `HKCU`（ユーザー）の `SOFTWARE\Policies\Microsoft\Windows\System` の `GroupPolicyRefreshTime` / `GroupPolicyRefreshTimeOffset`（DC は `...DC`）、`HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\<CSE-GUID>` の `MaxNoGPOListChangesInterval` | 一般端末：`90` 分＋ランダムオフセット最大 `30` 分。DC のコンピューター側：`5` 分（変更なし時のセキュリティ再適用は既定 `960` 分＝16時間）。ポリシーで指定できる範囲は `0`〜`64,800` 分で、`0` 分は 7秒ごと[[2]](#ch42-ref-2)[[13]](#ch42-ref-13)[[25]](#ch42-ref-25) | [2.5.5 定期更新](#ch42-processing-triggers-87feff0) | [2.5.6節](#ch42-observe-refresh-interval) |
| グループポリシー処理全体の上限時間 | GPSvc 全体タイムアウト | `60` 分（変更不可。個々のスクリプト待ち時間とは別）[[2]](#ch42-ref-2) | [2.5.1 2つの分類軸](#ch42-processing-triggers-d5ece86) | [2.5.2節](#ch42-observe-gp-operational-4000-8000) |
| Group Policy キャッシュ | `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` の `EnableLogonOptimization`（クライアント）/ `EnableLogonOptimizationOnServerSKU`（サーバー） | クライアント既定（未構成）：有効（`%SystemRoot%\System32\GroupPolicy\DataStore` に保持、DC 応答待ち既定 `500` ms／切断判定 `5000` ms）。サーバー既定（未構成）：無効[[13]](#ch42-ref-13) | [2.5.9 キャッシュの設定と時間の条件](#ch42-processing-triggers-4b41e39) | [2.5.10節](#ch42-observe-gp-cache) |
| 低速リンク検出しきい値と CSE 制御 | `HKLM` および `HKCU` の `SOFTWARE\Policies\Microsoft\Windows\System` の `GroupPolicyMinTransferRate`、`HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\<CSE-GUID>` の `NoSlowLink` | 既定しきい値：`500` kbps（指定できる範囲は `0`〜`4,294,967,200` kbps、`0` で常に高速扱い）。`NoSlowLink=1` の CSE（Folder Redirection など）は既定で低速リンク時に抑止[[13]](#ch42-ref-13) | [2.5.11 低速リンクは CSE へ渡す条件](#ch42-processing-triggers-e537014) | [2.5.12節](#ch42-observe-cse-noslowlink-flags) |
| CSE ごとの処理条件ポリシー上書き | `HKLM\SOFTWARE\Policies\Microsoft\Windows\Group Policy\<CSE-GUID>` の `NoGPOListChanges`・`NoBackgroundPolicy`・`NoSlowLink` | 未構成時は `Winlogon\GPExtensions\<CSE-GUID>` の既定値に従う。ポリシー有効化で未変更時再処理（`NoGPOListChanges=0`）・定期更新抑止（`NoBackgroundPolicy=1`）・低速リンク時処理許可（`NoSlowLink=0`）を上書き[[13]](#ch42-ref-13)[[16]](#ch42-ref-16) | [2.5.5 定期更新](#ch42-processing-triggers-87feff0)、[2.6.1 拡張情報の突き合わせ](#ch42-cse-processing-a9b063c) | [2.6.2節](#ch42-observe-cse-gpsvc)、[2.2.4節](#ch42-observe-disable-local-gpo-reg) |
| ローカル GPO 処理の無効化 | `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` の `DisableLGPOProcessing` | ポリシーを有効にすると `1`：すべてのローカル GPO を処理しない。無効または未構成のとき（`0` か値なし）：ローカル GPO が引き続き適用される。ドメイン参加のコンピューターでは、このポリシーをドメイン GPO でだけ構成することが推奨される[[13]](#ch42-ref-13) | [2.2.3 Enforced と Block Inheritance](#ch42-gpo-selection-94f0d5a) | [2.2.4節](#ch42-observe-disable-local-gpo-reg) |
| 主要通信ポートとイベント ID | DNS (`53`), Kerberos (`88`), LDAP (`389`), SMB (`445`), RPC (`135`＋動的) | System ログ：`1054`（DC 名取得失敗）、`1006`（LDAP Bind 失敗）、`1129`（DC ネットワーク接続不足）、`1058`（SYSVOL `gpt.ini` 読み取り失敗）。Operational ログ：起動・ログオン `4000`/`4001`→`8000`/`8001`、手動 `4004`/`4005`→`8004`/`8005`、定期 `4006`/`4007`→`8006`/`8007`、CSE `4016`→`5016`/`7016`[[5]](#ch42-ref-5) | [3.3 プロトコル、ポート、信頼境界](#ch42-protocol-boundaries) | [4.9節](#ch42-observe-protocol-boundaries)、[4.10.4節](#ch42-gp-diagnosis-332c94b)、[3.3.1節](#ch42-observe-gp-1006-1058-1129-events) |

<a id="ch42-hands-on" name="ch42-hands-on"></a>

## 4. 実機で確かめる：グループポリシーの取得・適用と設定による違い

<a id="ch42-ho-tools" name="ch42-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、`gpmc.msc`、`adsiedit.msc`、`gpresult`、`gpupdate`、`nltest`、`pktmon`、`tshark`、イベントビューアー（`eventvwr.msc`）、PowerShell の ActiveDirectory・GroupPolicy モジュールです。GPO や試験用 OU の作成・リンク変更には Domain Admins 相当の権限が、パケット採取やファイアウォール一時規則の操作には対象端末のローカル Administrators 権限が必要です。複数の機能にまたがる症状では、段階ごとの確認が必要です（[第70章 3.7節](70-troubleshooting-diagnostics.md#ch70-group-policy-triage)）。

試験用の OU と GPO をコマンドで作成する節（[4.2節](#ch42-ho-entry)・[4.3.4節](#ch42-screen-verify-36-02-a-section)〜[4.3.6節](#ch42-screen-verify-36-02-c-section)・[4.3.7節](#ch42-observe-enforced-vs-block)・[4.6.7節](#ch42-observe-computer-secfilter)）は、試験用 OU `OU=Tests,DC=ad,DC=example,DC=com` を共通の格納先として使います。第4部を始める前にドメインコントローラーで作成し、すべての確認を終えた後に削除してください。

```powershell
# 第4部で使う共通の試験用 OU を作る（削除できるよう誤削除防止を外す）
New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false
```

```powershell
# 第4部の確認をすべて終えたら、試験用 OU を削除する
Remove-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -Recursive -Confirm:$false
```

第4部で作成・削除する主な試験用オブジェクトの一覧は次のとおりです。各節の末尾（`finally` ブロック）で一時 GPO・グループ・子 OU を削除するため、必要な節だけ単独で試せます。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests` | 試験用親 OU | 本節（以降の検証オブジェクトの格納先） | 本節（第4部完了後に削除） |
| `Entry-Test-GPO` | 一時 GPO（`OU=Tests` へリンク） | [4.2節](#ch42-ho-entry)（GPMC・PowerShell による作成・リンク・適用確認） | 4.2.1・4.2.2 の末尾でリンク解除および `Remove-GPO` により削除 |
| `OU=Servers`・`Server-Baseline`・`Server-Extra` | 子 OU・一時 GPO（`OU=Tests` 配下） | [4.3.4節](#ch42-screen-verify-36-02-a-section)〜[4.3.6節](#ch42-screen-verify-36-02-c-section)（リンク・`Enforced`・継承一覧の確認） | 4.3.6節の末尾で `Remove-GPO`・`Remove-ADOrganizationalUnit` により削除 |
| `LS-*`・`Sales-User-GPO`・`Kiosk-*`・`User-Standard`・`Workstation-Only` | 画面例で参照する例示 GPO・WMI フィルター | [4.5節](#ch42-observe-gpo-selection)〜[4.7節](#ch42-observe-loopback)（競合解決・フィルター・ループバックの画面確認） | 手元の環境で作成して試した場合は確認後に `Remove-GPO` 等で削除 |
| `OU=ParentOU`・`OU=ChildOU`・`TestGpo-Parent`・`TestGpo-Normal` | 親子 OU・一時 GPO | [4.3.7節](#ch42-observe-enforced-vs-block)（Block Inheritance と Enforced の比較） | 4.3.7節の `finally` ブロック |
| `OU=SecFilterTest`・`TestComputers`・`TestGpo-SecFilter` | 子 OU・グループ・一時 GPO | [4.6.7節](#ch42-observe-computer-secfilter)（セキュリティフィルター構成確認） | 4.6.7節の `finally` ブロック |
| `Refresh-Test-GPO` | 一時 GPO（`OU=Domain Controllers` へリンク） | [4.8.4節](#ch42-observe-bg-refresh-and-gpt-missing)（定期バックグラウンド更新と SYSVOL GPT 欠落・復旧の確認） | 4.8.4節の `finally` ブロックで GPT 復元・リンク解除・`Remove-GPO` により削除 |
| `$env:TEMP\Traces`・`Block-SMB-Outbound`・`Block-LDAP-Outbound` | 一時フォルダー・一時ファイアウォール規則 | [4.9節](#ch42-observe-protocol-boundaries)（パケット採取）・[4.10.4節](#ch42-gp-diagnosis-332c94b)（通信遮断再現） | 各節の `finally` ブロック |

変更の影響と戻し方は、操作によって異なります。本章の確認で扱う操作は次のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| GPO の作成、リンク、継承と適用権限（4.2節・[4.3節](#ch42-observe-gpc-links)〜4.7節） | GPO のリンクだけでも適用される GPO と順序が変わります。継承のブロックや権限の変更は対象 OU 全体に影響します。 | 試験用 OU と一時 GPO で試し、リンクの順序・強制・継承・適用権限の元の値を控えたうえで、各節の末尾で一時 GPO・グループ・子 OU を削除してください。 |
| DC 向け定期更新間隔の一時変更と SYSVOL GPT フォルダーの一時改名（[4.8.4節](#ch42-observe-bg-refresh-and-gpt-missing)） | `GroupPolicyRefreshTimeDC` を 1分へ短縮すると DC のポリシー更新頻度が増え、対象 GPO の GPT フォルダーを改名している間は `gpupdate` がイベント `1058`（`ErrorCode = 3`）で失敗します。 | 分離した検証ドメインの一時 GPO に限定し、`finally` ブロックで GPT フォルダーを元の GUID 名へ戻したうえで一時 GPO を削除し、`gpupdate /target:computer /force` の成功を確かめてください。 |
| パケット取得と一時的な送信遮断規則（4.9節・4.10.4節） | `pktmon` は管理者権限でキャプチャセッションを開始し、一時ファイアウォール規則は対象端末のポリシー取得通信を止めます。 | 検証用の端末に限定し、確認後は直ちに `pktmon stop`・`Remove-NetFirewallRule` を実行して規則と一時トレースファイルを削除し、`gpupdate` が正常に通ることを確かめてください。 |
| サブネットとサイトの関連付け変更（[4.10.5節](#ch42-gp-diagnosis-6d25da9)） | 対象サブネット内の全端末が参照するサイトと DC・RODC の選択先が変わります。 | 分離した検証環境のサブネットだけで試し、変更前の `SiteObject` を控えて確認後に `Set-ADReplicationSubnet` で元のサイトへ戻し、`nltest /dsgetdc:<ドメイン名> /force` で復帰を確かめてください。 |

<a id="ch42-ho-entry" name="ch42-ho-entry"></a>

### 4.2 グループポリシー管理コンソールとコマンドで GPO を作成・リンクして適用を確認する

GPO の作成、OU へのリンク、設定の構成、および端末への反映は、グループポリシー管理コンソール（`gpmc.msc`）と GroupPolicy PowerShell モジュールのどちらからでも同じ手順で行え、端末側では `gpupdate` と `gpresult` で結果を確認できます（[2.1節](#ch42-gp-purpose)、[2.2節](#ch42-gpo-selection)）。

<a id="ch42-ho-entry-gui" name="ch42-ho-entry-gui"></a>

#### 4.2.1 GPMC で GPO を作成して OU へリンクし gpupdate と gpresult で反映を確認する

検証用 OU（`OU=Tests`）にドメイン参加クライアント `client01` が配置されている状態で、`dc01` のグループポリシー管理コンソール（`gpmc.msc`）から一時 GPO を作成・リンクし、コンピューター設定を 1つ構成して `client01` で反映を確かめます。

> [!WARNING]
> OU へリンクした GPO は、配下の全端末へ適用されます。Domain Admins 相当の権限で検証用 OU（`OU=Tests`）に限定して実行し、確認後はリンクの解除と一時 GPO の削除を行ってください。

1. `dc01` でグループポリシー管理コンソール（`gpmc.msc`）を開き、フォレスト → `Domains` → `ad.example.com` → `Tests` OU を展開します。
2. `Tests` OU を右クリックして `Create a GPO in this domain, and Link it here...`（このドメインに GPO を作成し、このコンテナーにリンクする）を選び、名前に `Entry-Test-GPO` と入力して `OK` をクリックします。
3. 作成した `Entry-Test-GPO` を右クリックして `Edit...`（編集）を選び、グループポリシー管理エディターを開きます。
4. `Computer Configuration` → `Policies` → `Administrative Templates` → `System` → `Logon` を開き、影響の小さい確認用設定（例：`Always wait for the network at computer startup and logon`）を `Enabled`（有効）にして `OK` をクリックし、エディターを閉じます。
5. `client01` でコマンドプロンプトまたは PowerShell を開き、`gpupdate /force` を実行したあと、`gpresult /r /scope computer` で `Applied Group Policy Objects` に `Entry-Test-GPO` が現れることを確かめます。
6. 確認を終えたら、`gpmc.msc` で `Tests` OU の `Entry-Test-GPO` リンクを削除し、`Group Policy Objects` コンテナーから `Entry-Test-GPO` 本体を削除します。

<a id="ch42-screen-verify-42-29" name="ch42-screen-verify-42-29"></a>

![画面42-14 GPMC での Entry-Test-GPO 作成・Tests OU リンクと Scope タブ](../images/captures/VERIFY-42-29.png)

**画面42-14**　GPMC での Entry-Test-GPO 作成・Tests OU リンクと Scope タブ

[画面42-14](#ch42-screen-verify-42-29)は、`dc01` のグループポリシー管理コンソール（`gpmc.msc`）で `Tests` OU に `Entry-Test-GPO` を作成してリンクし、`Scope` タブを表示した状態です。

| 項目 | 画面の表示 | 読み方 |
|---|---|---|
| 左ペインのツリー | `Tests` OU 配下にリンクされた `Entry-Test-GPO`（赤枠） | `Create a GPO in this domain, and Link it here...` で作成した GPO が、`Group Policy Objects` の実体へのリンクとして `Tests` OU 配下に配置されています。 |
| 右ペイン `Scope` タブの `Links` | `Location`: `Tests`、`Enforced`: `No`、`Link Enabled`: `Yes`（赤枠） | `Tests` OU へのリンクが有効（`Link Enabled: Yes`）かつ非強制（`Enforced: No`）で登録されており、配下の対象オブジェクトへ適用される状態になっています。 |
| 右ペイン `Scope` タブの `Security Filtering` | `Name`: `Authenticated Users`（赤枠）、下の `WMI Filtering` は `<none>` | 既定で `Authenticated Users` に読み取りと適用が許可されているため、追加のフィルター構成なしで `Tests` OU 配下のドメイン参加コンピューターにも適用されます。 |

<a id="ch42-ho-entry-cli" name="ch42-ho-entry-cli"></a>

#### 4.2.2 同じ GPO の作成・リンク・設定・削除を PowerShell で行う

4.2.1 と同じ GPO の作成、レジストリポリシー値の設定、OU へのリンク、端末での更新・適用結果の確認、および後片付けは、GroupPolicy モジュールのコマンドレットで行えます。`Invoke-GPUpdate` は、対象の端末で `gpupdate` を実行するタスクを予約するだけで、完了を待ちません。リモートの端末には、Remote Scheduled Tasks Management（RPC）、Remote Scheduled Tasks Management（RPC-ERMAP）、Windows Management Instrumentation（WMI-IN）のファイアウォール規則が必要です[[30]](#ch42-ref-30)。

```powershell
# dc01（Domain Admins）：GPO を作成し、コンピューター向けレジストリ値を設定して OU=Tests へリンクする
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
$gpoName = 'Entry-Test-GPO'
New-GPO -Name $gpoName -Server dc01 | Out-Null
Set-GPRegistryValue -Name $gpoName -Key 'HKLM\SOFTWARE\Policies\Microsoft\Windows NT\CurrentVersion\Winlogon' `
    -ValueName 'SyncForegroundPolicy' -Type DWord -Value 1 -Server dc01 | Out-Null
New-GPLink -Name $gpoName -Target $ou -LinkEnabled Yes -Server dc01 | Out-Null

# 端末の更新を予約する（-RandomDelayInMinutes 0 で直ちに実行。完了は待たないので、待ってから結果を取る）
Invoke-GPUpdate -Computer client01 -Force -RandomDelayInMinutes 0
Start-Sleep -Seconds 60
# 適用された GPO の結果（RSoP）を HTML で出力する
Get-GPResultantSetOfPolicy -Computer client01 -ReportType Html -Path "$env:TEMP\rsop-entry.html"

# 戻し方：リンクを解除して一時 GPO とレポートを削除する
Remove-GPLink -Name $gpoName -Target $ou -Server dc01
Remove-GPO -Name $gpoName -Server dc01
Remove-Item "$env:TEMP\rsop-entry.html" -ErrorAction SilentlyContinue
```

<a id="ch42-observe-gpc-links" name="ch42-observe-gpc-links"></a>

### 4.3 GPC の属性と OU のリンクを確認する

GPO 本体の属性と、参照する OU に記録されたリンク（[3.1節](#ch42-gpc-links)）を分けて調べます。

<a id="ch42-screen-verify-36-01-a-section" name="ch42-screen-verify-36-01-a-section"></a>

#### 4.3.1 ADSI Edit で開いた Default Domain Policy の GPC

<a id="ch42-screen-verify-36-01-a" name="ch42-screen-verify-36-01-a"></a>

![画面42-15a ADSI Edit で開いた Default Domain Policy の GPC](../images/captures/VERIFY-42-01-a.png)

**画面42-15a**　ADSI Edit で開いた Default Domain Policy の GPC

ADSI Edit（`adsiedit.msc`）で既定の名前付けコンテキスト（NC）に接続し、`CN=System` の下の `CN=Policies` にある Default Domain Policy の GPC を開くと、[画面42-15a](#ch42-screen-verify-36-01-a)のように表示されます（メタデータの構造は[3.1.2節](#ch42-gpc-links-1a45ded)）。`cn` と `name` は `{31B2F340-016D-11D2-945F-00C04FB984F9}`、`displayName` は `Default Domain Policy`、`flags` は 0、`gPCFunctionalityVersion` は 2 です。`objectGUID` は `373da87e-…` で始まり、`cn` とは別の値になっています。GPO 識別子と、AD DS が付ける objectGUID が別のものであることがここから分かります。

<a id="ch42-screen-verify-36-01-d-section" name="ch42-screen-verify-36-01-d-section"></a>

#### 4.3.2 Get-ADObject で読んだ GPC の属性

属性エディターで値が途中までしか表示されない場合は、GPC の属性を一覧できます（属性の役割は[3.1.2節](#ch42-gpc-links-1a45ded)）。`{GPOのGUID}` は対象 GPO の識別子に置き換えます。

確認するコマンドの例：

```powershell
$dn = 'CN={GPOのGUID},CN=Policies,CN=System,DC=ad,DC=example,DC=com'
Get-ADObject -Identity $dn -Server 'dc01.ad.example.com' `
  -Properties versionNumber,gPCFileSysPath,gPCMachineExtensionNames,gPCUserExtensionNames |
  Format-List versionNumber,gPCFileSysPath,gPCMachineExtensionNames,gPCUserExtensionNames
```

<a id="ch42-screen-verify-36-01-d" name="ch42-screen-verify-36-01-d"></a>

![画面42-15b Get-ADObject で読んだ GPC の属性](../images/captures/VERIFY-42-01-d.png)

**画面42-15b**　Get-ADObject で読んだ GPC の属性

属性エディターは値の列が狭く、`gPCFileSysPath` や拡張名が途中で切れます。同じ属性を `Get-ADObject` と `Format-List` で確認すると、[画面42-15b](#ch42-screen-verify-36-01-d)のようになります。Default Domain Policy では、`versionNumber` は 3、`gPCFileSysPath` は `\\<ドメイン名>\sysvol\<ドメイン名>\Policies\{31B2F340-…}` という SYSVOL への参照で、GPT の中身は属性に入っていません。`gPCMachineExtensionNames` には 3組の GUID があり、`gPCUserExtensionNames` は空です。サーバー基本設定用の例示 GPO（`Server-Baseline`）では、`gPCMachineExtensionNames` が `{35378EAC-…}{D02B1F72-…}`、`{42B5FAAE-…}{40B6664F-…}`、`{827D319E-…}{803E14A0-…}` の 3組、`gPCUserExtensionNames` が `{35378EAC-…}{D02B1F73-…}` で、`versionNumber` は 262152（上位16ビットが4、下位16ビットが8）です。

<a id="ch42-screen-verify-36-01-b-section" name="ch42-screen-verify-36-01-b-section"></a>

#### 4.3.3 Default Domain Policy の GPT フォルダー

<a id="ch42-screen-verify-36-01-b" name="ch42-screen-verify-36-01-b"></a>

![画面42-15c Default Domain Policy の GPT フォルダー](../images/captures/VERIFY-42-01-b.png)

**画面42-15c**　Default Domain Policy の GPT フォルダー

<a id="ch42-screen-verify-36-01-c" name="ch42-screen-verify-36-01-c"></a>

![画面42-15d 例示 GPO の GPT フォルダー](../images/captures/VERIFY-42-01-c.png)

**画面42-15d**　例示 GPO の GPT フォルダー

`gPCFileSysPath` の UNC をエクスプローラーで開くと、Default Domain Policy は[画面42-15c](#ch42-screen-verify-36-01-b)、例示 GPO（`Server-Baseline`）は[画面42-15d](#ch42-screen-verify-36-01-c)のように表示されます（GPC 側の参照属性は[3.1.2節](#ch42-gpc-links-1a45ded)）。フォルダー名は `cn` と同じで、`objectGUID` とは異なります。Default Domain Policy のフォルダーには `MACHINE`、`USER`、`GPT.INI` だけがあり、例示 GPO のフォルダーにはコメント用の `GPO.cmt` が加わります。フォルダーの中身は GPO ごとに異なります。

<a id="ch42-screen-verify-36-02-a-section" name="ch42-screen-verify-36-02-a-section"></a>

#### 4.3.4 リンク直後と Enforced にした後の gPLink

リンクの状態は OU の属性に記録されます（仕組みは[3.1.4節](#ch42-gpc-links-2f638bb)）。[画面42-16a](#ch42-screen-verify-36-02-a)では、同じ DC で読んだリンクと継承の属性を比較しています。

確認するコマンドの例：

ドメインコントローラーの管理者 PowerShell で、`OU=Tests` 配下に試験用の `Servers` OU と 2つの一時 GPO を作成してリンクし、通常リンクと `Enforced` に切り替えた前後の `gPLink` と `gPOptions` を読みます。作成したオブジェクトは、[4.3.6節](#ch42-screen-verify-36-02-c-section)まで確認した後で削除してください。

```powershell
# ドメインコントローラー：OU=Tests 配下に試験用 OU と一時 GPO を作成し、gPLink と gPOptions の変化を確認する例
$S = 'dc01.ad.example.com'
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'Servers' -Path $base -Server $S -ProtectedFromAccidentalDeletion:$false
$T = "OU=Servers,$base"
New-GPO -Name 'Server-Baseline' -Server $S | Out-Null
New-GPO -Name 'Server-Extra' -Server $S | Out-Null
New-GPLink -Name 'Server-Baseline' -Target $T -Server $S | Out-Null
New-GPLink -Name 'Server-Extra' -Target $T -Server $S | Out-Null

Get-ADOrganizationalUnit -Identity $T -Server $S -Properties gPLink,gPOptions |
  Select-Object DistinguishedName,gPLink,gPOptions

Set-GPLink -Name 'Server-Baseline' -Target $T -Enforced Yes -Server $S | Out-Null
Get-ADOrganizationalUnit -Identity $T -Server $S -Properties gPLink,gPOptions |
  Select-Object DistinguishedName,gPLink,gPOptions
```

<a id="ch42-screen-verify-36-02-a" name="ch42-screen-verify-36-02-a"></a>

![画面42-16a リンク直後と Enforced にした後の gPLink](../images/captures/VERIFY-42-02-a.png)

**画面42-16a**　リンク直後と Enforced にした後の gPLink

例として作った `Servers` OU に、2つの GPO（`Server-Baseline`、`Server-Extra`）の順に `New-GPLink` でリンクします。すべてのコマンドに `-Server` で同じ DC（`dc01`）を指定しておくと、書き込んだ直後の値を書き込んだ DC から読み取れます。`Get-ADOrganizationalUnit` で `gPLink` と `gPOptions` を確認すると、[画面42-16a](#ch42-screen-verify-36-02-a)の上半分のようになります。`gPLink` は `[LDAP://cn={GUID},cn=policies,cn=system,<ドメインDN>;0]` の形のエントリーを2つ連ねた1つの文字列で、後からリンクした `Server-Extra` が先頭、`Server-Baseline` が 2番目に並び、どちらも末尾は 0、`gPOptions` は空です。続けて `Set-GPLink -Enforced Yes` で `Server-Baseline` を Enforced にすると、画面の下半分のように、その末尾だけが 2 になります。

<a id="ch42-screen-verify-36-02-b-section" name="ch42-screen-verify-36-02-b-section"></a>

#### 4.3.5 リンクの無効化と継承のブロックで変わる gPLink と gPOptions

<a id="ch42-screen-verify-36-02-b" name="ch42-screen-verify-36-02-b"></a>

![画面42-16b リンクの無効化と継承のブロックで変わる gPLink と gPOptions](../images/captures/VERIFY-42-02-b.png)

**画面42-16b**　リンクの無効化と継承のブロックで変わる gPLink と gPOptions

```powershell
# ドメインコントローラー：リンクの無効化、継承のブロック、元に戻す操作の例（$S と $T は 4.3.4節のもの）
Set-GPLink -Name 'Server-Baseline' -Target $T -Enforced No -LinkEnabled No -Server $S | Out-Null
Get-ADOrganizationalUnit -Identity $T -Server $S -Properties gPLink,gPOptions | Format-List Name,gPLink,gPOptions

Set-GPInheritance -Target $T -IsBlocked Yes -Server $S | Out-Null
Get-ADOrganizationalUnit -Identity $T -Server $S -Properties gPLink,gPOptions | Format-List Name,gPLink,gPOptions

Set-GPLink -Name 'Server-Baseline' -Target $T -LinkEnabled Yes -Server $S | Out-Null; Set-GPInheritance -Target $T -IsBlocked No -Server $S | Out-Null
Get-ADOrganizationalUnit -Identity $T -Server $S -Properties gPLink,gPOptions | Format-List Name,gPLink,gPOptions
```

続けて `Set-GPLink -Name 'Server-Baseline' -Target $T -Enforced No -LinkEnabled No` を実行すると、[画面42-16b](#ch42-screen-verify-36-02-b)の 1つ目の読み取りのように、`Server-Baseline` のエントリーの末尾が 1 になります（値の定義は[3.1.4節](#ch42-gpc-links-2f638bb)）。続けて `Set-GPInheritance -IsBlocked Yes` を実行すると、2つ目の読み取りのように、`gPLink` は変わらず `gPOptions` が 1 になります。`-LinkEnabled Yes` でリンクを有効に戻し、`-IsBlocked No` でブロックも解除すると、3つ目の読み取りのように、`gPLink` の末尾は両方とも 0 に戻り、`gPOptions` も 0 になります。どのコマンドにも `-Server` で同じ DC を指定しているので、変更の直後に読んでも、変更を受け付けた DC の値が表示されます。変更と確認で別の DC に接続すると、複製が届くまで古い値が見えることがあります（複製の遅れは[第10章 2.1節](10-replication-overview.md#ch10-replica-consistency)）。

<a id="ch42-screen-verify-36-02-c-section" name="ch42-screen-verify-36-02-c-section"></a>

#### 4.3.6 ブロックを解除した後の gPOptions と継承されるリンク

ブロックを解除した後の継承一覧を確認し、[4.3.4節](#ch42-screen-verify-36-02-a-section)で作成した一時 GPO と子 OU を削除するコマンドの例は次のとおりです（仕組みは[3.1.4節](#ch42-gpc-links-2f638bb)）。

```powershell
# ドメインコントローラー：継承一覧を確認し、確認後に一時 GPO と試験用 OU を削除する例
$S = 'dc01.ad.example.com'; $T = 'OU=Servers,OU=Tests,DC=ad,DC=example,DC=com'
Get-GPInheritance -Target $T -Server $S | Format-List Name,GpoInheritanceBlocked,GpoLinks,InheritedGpoLinks

# 確認後に作成した一時 GPO と子 OU を削除する
Remove-GPO -Name 'Server-Baseline' -Server $S -ErrorAction SilentlyContinue
Remove-GPO -Name 'Server-Extra' -Server $S -ErrorAction SilentlyContinue
Remove-ADOrganizationalUnit -Identity $T -Server $S -Recursive -Confirm:$false -ErrorAction SilentlyContinue
```

<a id="ch42-screen-verify-36-02-c" name="ch42-screen-verify-36-02-c"></a>

![画面42-16c ブロックを解除した後の gPOptions と継承されるリンク](../images/captures/VERIFY-42-02-c.png)

**画面42-16c**　ブロックを解除した後の gPOptions と継承されるリンク

継承のブロックを解除した状態で `Get-GPInheritance` を実行すると、[画面42-16c](#ch42-screen-verify-36-02-c)のように `GpoInheritanceBlocked` が `False`、`GpoLinks` が `{Server-Baseline, Server-Extra}`、`InheritedGpoLinks` が `{Server-Baseline, Server-Extra, Default Domain Policy}` になります。`GpoInheritanceBlocked` の `False` は、`gPOptions` が 0 でブロックされていないことに対応します。`GpoLinks` は直接のリンク、`InheritedGpoLinks` はクライアントで適用される GPO を優先度の順に並べたものなので、[[18]](#ch42-ref-18) `Server-Baseline` が最も優先され、ドメインから継承した `Default Domain Policy` が最後になることが分かります。

リンクの有効／無効と強制（Enforced）、継承のブロックを切り替えたときの属性値と動作の変化は次のとおりです。

| 設定の切り替え | `gPLink` 末尾の値 / `gPOptions` | 端末への適用動作 |
| --- | --- | --- |
| リンク有効（既定） | `gPLink` 末尾が `0` | 通常どおり候補一覧へ入る |
| リンク無効（`-LinkEnabled No`） | `gPLink` 末尾が `1` | その OU 経路からの適用対象から外れる（別 OU のリンクには影響しない） |
| 強制（`-Enforced Yes`） | `gPLink` 末尾が `2`（無効と併用時は `3`） | 下位 OU の継承ブロックを越えて残り、競合時は下位リンクより優先される |
| 継承のブロック OFF → ON（`-IsBlocked Yes`） | `gPOptions` が `0`（または空）→ `1` | 上位の通常リンクが継承一覧から外れる（直接リンクと Enforced リンクは残る） |

<a id="ch42-observe-enforced-vs-block" name="ch42-observe-enforced-vs-block"></a>

#### 4.3.7 Enforced と Block Inheritance の組み合わせで継承結果が変わることを確認する

ドメインコントローラー（または RSAT を導入した管理端末）の PowerShell で親子 2段の試験用 OU と試験用 GPO を使い、子 OU の継承一覧（`Get-GPInheritance` の `InheritedGpoLinks`）が 3段階でどう切り替わるかを確かめます。既定の状態から子 OU の「継承のブロック（Block Inheritance）」を有効にし、続けて親リンクの「強制（Enforced）」を有効にします（仕組みは[2.2.3節](#ch42-gpo-selection-94f0d5a)と[3.1.4節](#ch42-gpc-links-2f638bb)にあります）。

> [!WARNING]
> 試験用の OU と GPO を作成・リンクして削除するため、対象 OU での作成・リンク権限と GPO 作成権限（Domain Admins など）が必要です。本番オブジェクトを含まない試験用 OU（`OU=Tests`）配下に限定して実行し、確認後は作成した一時 GPO と一時 OU を削除して元の状態に戻してください。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'ParentOU' -Path $base -ProtectedFromAccidentalDeletion:$false
$top = "OU=ParentOU,$base"
New-ADOrganizationalUnit -Name 'ChildOU' -Path $top -ProtectedFromAccidentalDeletion:$false
$sub = "OU=ChildOU,$top"
New-GPO -Name 'TestGpo-Parent' | Out-Null
New-GPO -Name 'TestGpo-Normal' | Out-Null
try {
    # 段階1: 両方 OFF（通常リンク）
    New-GPLink -Name 'TestGpo-Parent' -Target $top | Out-Null
    New-GPLink -Name 'TestGpo-Normal' -Target $top | Out-Null
    '=== Stage 1: Default ==='
    (Get-GPInheritance -Target $sub).InheritedGpoLinks | Format-Table Order,DisplayName,Enforced,Enabled -AutoSize

    # 段階2: 子 OU で継承のブロック ON
    Set-GPInheritance -Target $sub -IsBlocked Yes | Out-Null
    '=== Stage 2: Block Inheritance ==='
    (Get-GPInheritance -Target $sub).InheritedGpoLinks | Format-Table Order,DisplayName,Enforced,Enabled -AutoSize

    # 段階3: ブロック ON のまま親 GPO リンクを Enforced ON
    Set-GPLink -Name 'TestGpo-Parent' -Target $top -Enforced Yes | Out-Null
    '=== Stage 3: Block + Enforced ==='
    (Get-GPInheritance -Target $sub).InheritedGpoLinks | Format-Table Order,DisplayName,Enforced,Enabled -AutoSize
} finally {
    Remove-GPO -Name 'TestGpo-Parent' -ErrorAction SilentlyContinue
    Remove-GPO -Name 'TestGpo-Normal' -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit $sub -Recursive -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit $top -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch42-screen-verify-36-17" name="ch42-screen-verify-36-17"></a>

![画面42-17 上位 OU の Enforced GPO が下位 OU の Block Inheritance を越えて継承される結果](../images/captures/VERIFY-42-17.png)

**画面42-17**　上位 OU の Enforced GPO が下位 OU の Block Inheritance を越えて継承される結果

3段階の切り替えで `Get-GPInheritance` の `InheritedGpoLinks` に起きる変化をまとめると、次のようになります。

| 段階 | 子 OU の継承ブロック | 親 GPO リンクの強制（Enforced） | 子 OU の `InheritedGpoLinks` の変化 |
| --- | --- | --- | --- |
| 段階1（既定） | OFF（`IsBlocked: No`） | OFF（`Enforced: No`） | 親 OU の `TestGpo-Parent`・`TestGpo-Normal`・ドメインの `Default Domain Policy` がすべて**含まれる（適用対象）** |
| 段階2 | ON（`IsBlocked: Yes`） | OFF（`Enforced: No`） | 上位の通常リンクがすべて**消える（適用除外）** |
| 段階3 | ON（`IsBlocked: Yes`） | ON（`Enforced: Yes`） | 強制指定した親 GPO（`TestGpo-Parent`）だけが継承ブロックを越えて**再び現れる（適用対象に戻る）**（[画面42-17](#ch42-screen-verify-36-17)） |

[画面42-17](#ch42-screen-verify-36-17)では、段階1 で親 OU の `TestGpo-Parent`・`TestGpo-Normal` と `Default Domain Policy` が並んでいた状態から、段階2 の継承ブロックでいったんすべて除外され、段階3 で強制指定した `TestGpo-Parent` だけが `Order: 1`、`Enforced: True`、`Enabled: True` として再び残っています。同じ親 OU に通常リンクした `TestGpo-Normal` やドメイン直下の `Default Domain Policy` は `Block Inheritance` によって候補一覧から外れたままであり、Enforced リンクだけが継承ブロックを通過します。検証後は `finally` ブロックの `Remove-GPO` と `Remove-ADOrganizationalUnit` で一時オブジェクトを削除すると、元の状態へ戻ります。

<a id="ch42-observe-gpt-versions" name="ch42-observe-gpt-versions"></a>

### 4.4 SYSVOL のファイルと GPO のバージョンを確認する

SYSVOL 上にある GPT の設定ファイル（[3.2節](#ch42-gpt-versions)）を確認してください。次に、ユーザー側とコンピューター側の世代を、AD DS と SYSVOL で照合してください。

<a id="ch42-screen-verify-36-03-a-section" name="ch42-screen-verify-36-03-a-section"></a>

#### 4.4.1 ドメイン名の UNC で読んだ GPT と GPT.ini

ドメイン名を使った SYSVOL の UNC パスで、GPT のファイルと `GPT.ini` を確認します（ファイル構成は[3.2.1節](#ch42-gpt-versions-d12a19b)）。[画面42-18b](#ch42-screen-verify-36-03-b)では、同じ GPO を DC 名で指定して比べています。

確認するコマンドの例：

```powershell
$gpt = '\\ad.example.com\SYSVOL\ad.example.com\Policies\{GPOのGUID}'
Get-ChildItem -LiteralPath $gpt -Recurse -Force
Get-Content -LiteralPath (Join-Path $gpt 'GPT.ini')
```

<a id="ch42-screen-verify-36-03-a" name="ch42-screen-verify-36-03-a"></a>

![画面42-18a ドメイン名の UNC で読んだ GPT と GPT.ini](../images/captures/VERIFY-42-03-a.png)

**画面42-18a**　ドメイン名の UNC で読んだ GPT と GPT.ini

<a id="ch42-screen-verify-36-03-b" name="ch42-screen-verify-36-03-b"></a>

![画面42-18b DC を指定した UNC で読んだ同じ GPT](../images/captures/VERIFY-42-03-b.png)

**画面42-18b**　DC を指定した UNC で読んだ同じ GPT

例示 GPO（`Server-Baseline`）の GPT を `Get-ChildItem -Recurse -Force` で再帰的に表示すると、[画面42-18a](#ch42-screen-verify-36-03-a)（ドメイン名の UNC）と[画面42-18b](#ch42-screen-verify-36-03-b)（DC を指定した UNC）のどちらも同じ一覧になります（2つの経路の違いは[3.2.4節](#ch42-gpt-versions-e9852ed)）。

- **ルート**：`Machine`、`User`、`GPO.cmt`（46バイト）、`GPT.INI`（65バイト）が並びます。
- **`Machine` の下**：`Registry.pol`（130バイト）、`Microsoft\Windows NT\SecEdit\GptTmpl.inf`（228バイト）、`Scripts\scripts.ini`（112バイト）、起動スクリプト本体（`Scripts\Startup` 配下の `.cmd`、31バイト）と空の `Scripts\Shutdown` が並びます。
- **`User` の下**：`Registry.pol`（124バイト）だけです。
- **`GPT.ini` の中身**：`[General]` の下に `Version=65539`（上位 16ビットが 1 でユーザー世代 1、下位 16ビットが 3 でコンピューター世代 3）と `displayName=New Group Policy Object` を持ち、GPC 側の `displayName` とは一致していません（端末は GPC の `displayName` を使います[[14]](#ch42-ref-14)）。

ファイルは設定のある分野の分だけ作られ、その組み合わせは[画面42-15b](#ch42-screen-verify-36-01-d)の拡張名と同じです。[画面42-15c](#ch42-screen-verify-36-01-b)の Default Domain Policy のフォルダーと比べると、すべての GPO に同じファイルがあるわけではないことが分かります。[画面42-18a](#ch42-screen-verify-36-03-a)・[画面42-18b](#ch42-screen-verify-36-03-b)の `Version=65539` は、[画面42-19a](#ch42-screen-verify-36-04-a)の 196613 とは別の時点の値です。同じ時点の GPC と GPT の値は、[画面42-19a](#ch42-screen-verify-36-04-a)で比べます。

<a id="ch42-screen-verify-36-04-a-section" name="ch42-screen-verify-36-04-a-section"></a>

#### 4.4.2 変更前の 3つのバージョンの値

`UserVersion` と `ComputerVersion` には、AD DS と SYSVOL の両方の値が表示されます（仕組みは[3.2.2節](#ch42-gpt-versions-beb40b1)）。[画面42-19a](#ch42-screen-verify-36-04-a)では、これらを `versionNumber` と `GPT.ini` の値に対応付けています。

確認するコマンドの例：

```powershell
# 既定の Default Domain Policy で確認する例（任意の GPO 名に置き換え可。画面は例示 GPO Server-Baseline の出力）
Get-GPO -Name 'Default Domain Policy' -Domain 'ad.example.com' -Server 'dc01.ad.example.com' |
  Select-Object UserVersion,ComputerVersion
```

<a id="ch42-screen-verify-36-04-a" name="ch42-screen-verify-36-04-a"></a>

![画面42-19a 変更前の 3つのバージョンの値](../images/captures/VERIFY-42-04-a.png)

**画面42-19a**　変更前の 3つのバージョンの値

例示 GPO（`Server-Baseline`）について、`versionNumber`（`Get-ADObject`）、DC の SYSVOL にある GPT.ini の `Version=`、`Get-GPO` の `UserVersion` と `ComputerVersion` を読み、`versionNumber` を `-shr 16` と `-band 0xFFFF` で上位と下位に分けると、[画面42-19a](#ch42-screen-verify-36-04-a)のようになります。変更前は、`versionNumber` と GPT.ini の `Version=` がどちらも 196613 で、`Get-GPO` は `UserVersion` が AD 3 / SysVol 3、`ComputerVersion` が AD 5 / SysVol 5 を示します。196613 を分解すると上位が3、下位が5になり、`Get-GPO` の値と一致します。

<a id="ch42-screen-verify-36-04-b-section" name="ch42-screen-verify-36-04-b-section"></a>

#### 4.4.3 コンピューターの構成を 1つ変えた後

<a id="ch42-screen-verify-36-04-b" name="ch42-screen-verify-36-04-b"></a>

![画面42-19b コンピューターの構成を 1つ変えた後](../images/captures/VERIFY-42-04-b.png)

**画面42-19b**　コンピューターの構成を 1つ変えた後

コンピューターの構成（`HKLM` のキー）の値を `Set-GPRegistryValue` で1つ書くと、[画面42-19b](#ch42-screen-verify-36-04-b)のように `versionNumber` は 196614（上位3、下位6）になり、GPT.ini も同じ値になります（2つの 16ビット世代の構造は[3.2.2節](#ch42-gpt-versions-beb40b1)）。コンピューターの構成になるかユーザーの構成になるかは、書き込むキーのハイブ（`HKLM` か `HKCU`）で決まります。[[17]](#ch42-ref-17)

<a id="ch42-screen-verify-36-04-c-section" name="ch42-screen-verify-36-04-c-section"></a>

#### 4.4.4 ユーザーの構成を 1つ変えた後

<a id="ch42-screen-verify-36-04-c" name="ch42-screen-verify-36-04-c"></a>

![画面42-19c ユーザーの構成を 1つ変えた後](../images/captures/VERIFY-42-04-c.png)

**画面42-19c**　ユーザーの構成を 1つ変えた後

続けてユーザーの構成（`HKCU` のキー）に値を1つ書くと、[画面42-19c](#ch42-screen-verify-36-04-c)のように `versionNumber` は 262150（上位4、下位6）になります（世代の仕組みは[3.2.2節](#ch42-gpt-versions-beb40b1)）。`UserVersion` は AD 4 / SysVol 4、`ComputerVersion` は AD 6 / SysVol 6 です。1回の変更で増えるのは変更した側の世代だけで、1ずつ増えます。AD 側と SYSVOL 側の値は、各時点で一致しています。

<a id="ch42-screen-verify-36-04-d-section" name="ch42-screen-verify-36-04-d-section"></a>

#### 4.4.5 リンクの無効化と有効化の前後

<a id="ch42-screen-verify-36-04-d" name="ch42-screen-verify-36-04-d"></a>

![画面42-19d リンクの無効化と有効化の前後](../images/captures/VERIFY-42-04-d.png)

**画面42-19d**　リンクの無効化と有効化の前後

`Set-GPLink -LinkEnabled No` でリンクを無効にし、`Yes` へ戻した前後を比べると、[画面42-19d](#ch42-screen-verify-36-04-d)のように `versionNumber` はどちらも 262150 のままで、`ModificationTime` も[画面42-19c](#ch42-screen-verify-36-04-c)と同じ `2026/11/10 19:42:20` です（[3.2.2節](#ch42-gpt-versions-beb40b1)）。リンクの変更は GPO の世代に現れないので、「世代が同じなら何も変わっていない」とは言えません。

<a id="ch42-observe-gpo-selection" name="ch42-observe-gpo-selection"></a>

### 4.5 適用された GPO と競合した設定値を確認する

端末に適用された GPO の一覧と、端末が持つ値を比べます。一覧に複数の GPO があっても、どの設定値が残るかは競合の解決順序（[2.2節](#ch42-gpo-selection)）によって変わります。

<a id="ch42-screen-verify-36-05-a-section" name="ch42-screen-verify-36-05-a-section"></a>

#### 4.5.1 上位の 2つの GPO の値が両方残る

<a id="ch42-screen-verify-36-05-a" name="ch42-screen-verify-36-05-a"></a>

![画面42-20a 上位の 2つの GPO の値が両方残る](../images/captures/VERIFY-42-05-a.png)

**画面42-20a**　上位の 2つの GPO の値が両方残る

ドメイン、親 OU、子 OU の 3段に上から例示 GPO（`LS-Domain`、`LS-Parent`、`LS-Child`）をリンクし、クライアント端末を最も下の OU に置きます（競合解決の順序は[2.2.2節](#ch42-gpo-selection-3ab2f9e)）。設定 X は Event Log Service の Application の「Specify the maximum log file size (KB)」（40960）でドメイン側の GPO に、設定 Y は System の同名の設定（81920）で親 OU の GPO に書き、子 OU の GPO にはどちらも構成しません。クライアント端末で `gpupdate /force /target:computer` を実行した後に `reg query` で実効値を確認すると、[画面42-20a](#ch42-screen-verify-36-05-a)のように Application の `MaxSize` が `0xa000`（40960）、System の `MaxSize` が `0x14000`（81920）になります。子 OU の GPO が適用されても、上位の X も Y も残ります。

<a id="ch42-screen-verify-36-05-b-section" name="ch42-screen-verify-36-05-b-section"></a>

#### 4.5.2 適用された GPO の一覧（gpresult）

対象端末で、コンピューター側の処理結果を表示します（順序の仕組みは[2.2.2節](#ch42-gpo-selection-3ab2f9e)）。

```text
gpresult /scope computer /r
```

<a id="ch42-screen-verify-36-05-b" name="ch42-screen-verify-36-05-b"></a>

![画面42-20b 適用された GPO の一覧（gpresult）](../images/captures/VERIFY-42-05-b.png)

**画面42-20b**　適用された GPO の一覧（gpresult）

`gpresult /scope computer /r` を実行すると、[画面42-20b](#ch42-screen-verify-36-05-b)のように、適用済みの GPO に `LS-Child`、`LS-Parent`、`LS-Domain`、`Default Domain Policy` の 4件が並びます。ドメインにリンクされた `Default Domain Policy` も含まれます。ローカル GPO は設定が空なので `Not Applied (Empty)` と表示されます。

<a id="ch42-screen-verify-36-05-c-section" name="ch42-screen-verify-36-05-c-section"></a>

#### 4.5.3 子 OU の GPO で X を無効にした後

<a id="ch42-screen-verify-36-05-c" name="ch42-screen-verify-36-05-c"></a>

![画面42-20c 子 OU の GPO で X を無効にした後](../images/captures/VERIFY-42-05-c.png)

**画面42-20c**　子 OU の GPO で X を無効にした後

子 OU の GPO（`LS-Child`）で設定 X を「無効」にします（競合解決の仕組みは[2.2.2節](#ch42-gpo-selection-3ab2f9e)）。管理用テンプレートの「無効」は、定義に応じて無効時の値か削除指示を `Registry.pol` に書き込みます（[第44章 2.4.2節](44-gpo-editor.md#ch44-editor-save-flow-50c5267)）。この設定 X には無効時の値がないため、値の削除指示（`Set-GPRegistryValue -Disable` 相当）が書かれ、適用時にクライアントのその値が削除されます。[[17]](#ch42-ref-17) `gpupdate /force /target:computer` の後に `reg query` を実行すると、[画面42-20c](#ch42-screen-verify-36-05-c)のように System の `MaxSize` だけが残り（`1 match(es)`）、Application の `MaxSize` は消えます。「未構成」は上位の定義を打ち消さず、「無効」は打ち消すことが、端末上の実効値で対比できます。

<a id="ch42-observe-security-wmi-filtering" name="ch42-observe-security-wmi-filtering"></a>

### 4.6 フィルターと取得権限による適用の違いを確認する

セキュリティフィルターと WMI フィルター（[2.3節](#ch42-security-wmi-filtering)）では、対象に含まれる条件が異なります。セキュリティフィルターでは、端末に GPO の Read がないと GPO を取得できません。WMI フィルターは、ログオン先のコンピューターで評価され、条件に合わない端末では GPO が除外されます。

<a id="ch42-screen-verify-36-06-a-section" name="ch42-screen-verify-36-06-a-section"></a>

#### 4.6.1 利用者だけをフィルターにした GPO の Delegation（委任）タブ

<a id="ch42-screen-verify-36-06-a" name="ch42-screen-verify-36-06-a"></a>

![画面42-21a 利用者だけをフィルターにした GPO の Delegation（委任）タブ](../images/captures/VERIFY-42-06-a.png)

**画面42-21a**　利用者だけをフィルターにした GPO の Delegation（委任）タブ

ユーザーの構成に設定を1つ持つユーザー向け GPO（`Sales-User-GPO`）を、対象ユーザーを置いた OU にリンクし、セキュリティフィルターから Authenticated Users を外してそのユーザーだけにすると、GPMC の `Delegation`（委任）タブは[画面42-21a](#ch42-screen-verify-36-06-a)のようになります（MS16-072 以降の取得権限は[2.3.2節](#ch42-security-wmi-filtering-5f81b20)）。そのユーザーは `Read (from Security Filtering)`、Domain Admins と Enterprise Admins は `Edit settings, delete, modify security`、ENTERPRISE DOMAIN CONTROLLERS は `Read`、SYSTEM は `Edit settings, delete, modify security` で、Authenticated Users と Domain Computers は一覧にありません。つまり、端末のコンピューターアカウントには、この GPO の Read がありません。

<a id="ch42-screen-verify-36-06-b-section" name="ch42-screen-verify-36-06-b-section"></a>

#### 4.6.2 端末に Read がないときの gpresult

対象の利用者がサインインした端末で、ユーザー側の適用結果を表示します（取得要件は[2.3.2節](#ch42-security-wmi-filtering-5f81b20)）。[画面42-21b](#ch42-screen-verify-36-06-b)と[画面42-21d](#ch42-screen-verify-36-06-d)は、同じコマンドの結果を比べたものです。

```text
gpresult /scope user /r
```

<a id="ch42-screen-verify-36-06-b" name="ch42-screen-verify-36-06-b"></a>

![画面42-21b 端末に Read がないときの gpresult](../images/captures/VERIFY-42-06-b.png)

**画面42-21b**　端末に Read がないときの gpresult

この状態でクライアント端末にそのユーザーでサインインし、`gpupdate /force /target:user` の後に `gpresult /scope user /r` を実行すると、[画面42-21b](#ch42-screen-verify-36-06-b)のように `Applied Group Policy Objects` は `N/A` になり、`filtered out` に `Sales-User-GPO` が `Filtering:  Not Applied (Unknown Reason)` で並びます。ユーザー GPO の検索はコンピューターの資格情報で行われ、[[7]](#ch42-ref-7) 端末に Read がないと、GPC は検索結果に含まれません。検索結果に含まれなかった GPO は、アクセスの検査の前に無視される[[14]](#ch42-ref-14)ので、アクセス拒否とは表示されません。端末側の Read は、`Delegation`（委任）タブで確かめます。

<a id="ch42-screen-verify-36-06-c-section" name="ch42-screen-verify-36-06-c-section"></a>

#### 4.6.3 Domain Computers に Read を加えた Delegation（委任）タブ

<a id="ch42-screen-verify-36-06-c" name="ch42-screen-verify-36-06-c"></a>

![画面42-21c Domain Computers に Read を加えた Delegation（委任）タブ](../images/captures/VERIFY-42-06-c.png)

**画面42-21c**　Domain Computers に Read を加えた Delegation（委任）タブ

`Set-GPPermission` で Domain Computers に Read を加えると、[画面42-21c](#ch42-screen-verify-36-06-c)のように `Delegation`（委任）タブに Domain Computers が `Read` で加わります（役割の分離は[2.3.2節](#ch42-security-wmi-filtering-5f81b20)）。

<a id="ch42-screen-verify-36-06-d-section" name="ch42-screen-verify-36-06-d-section"></a>

#### 4.6.4 Read を加えた後の gpresult

確認するコマンドは次のとおりです（仕組みは[2.3.2節](#ch42-security-wmi-filtering-5f81b20)）。

```powershell
gpresult /scope user /r
```

<a id="ch42-screen-verify-36-06-d" name="ch42-screen-verify-36-06-d"></a>

![画面42-21d Read を加えた後の gpresult](../images/captures/VERIFY-42-06-d.png)

**画面42-21d**　Read を加えた後の gpresult

この変更が、端末が接続する DC に複製されてから同じコマンドを再実行すると、[画面42-21d](#ch42-screen-verify-36-06-d)のように `Applied Group Policy Objects` に `Sales-User-GPO` が入ります。ユーザーに Apply があっても、端末に Read がなければ GPO を取得できません。Authenticated Users の Apply を戻さなくても、Domain Computers の Read を加えるだけで GPO が適用されます。[[7]](#ch42-ref-7)

<a id="ch42-screen-verify-36-07-a-section" name="ch42-screen-verify-36-07-a-section"></a>

#### 4.6.5 WMI フィルターの本体（msWMI-Som）を Get-ADObject で読んだ出力

WMI フィルター本体のディレクトリオブジェクトと、GPO 側の GPC 属性に記録された参照を照合します（仕組みは[2.3.4節](#ch42-security-wmi-filtering-1367c86)）。

```powershell
Get-ADObject -SearchBase 'CN=SOM,CN=WMIPolicy,CN=System,DC=ad,DC=example,DC=com' `
  -LDAPFilter '(objectClass=msWMI-Som)' -Properties msWMI-Name,msWMI-Parm1,msWMI-Parm2 |
  Format-List Name,msWMI-Name,msWMI-Parm1,msWMI-Parm2
```

<a id="ch42-screen-verify-36-07-a" name="ch42-screen-verify-36-07-a"></a>

![画面42-22a WMI フィルターの本体（msWMI-Som）を Get-ADObject で読んだ出力](../images/captures/VERIFY-42-07-a.png)

**画面42-22a**　WMI フィルターの本体（msWMI-Som）を Get-ADObject で読んだ出力

<a id="ch42-screen-verify-36-07-b" name="ch42-screen-verify-36-07-b"></a>

![画面42-22b GPC の gPCWQLFilter の参照](../images/captures/VERIFY-42-07-b.png)

**画面42-22b**　GPC の gPCWQLFilter の参照

`Get-ADObject` でドメインの `CN=SOM,CN=WMIPolicy,CN=System` を検索すると、[画面42-22a](#ch42-screen-verify-36-07-a)のように WMI フィルターの本体が `msWMI-Som` オブジェクトとして表示されます。`Name` は `{A279B118-…}`、`msWMI-Name` は `Workstation-Only`、`msWMI-Parm1`（説明）は `Applies to workstations only`、`msWMI-Parm2` は `1;3;10;57;WQL;root\CIMv2;SELECT * FROM Win32_OperatingSystem WHERE ProductType = 1;` です。`msWMI-Parm2` にクエリ言語（`WQL`）、名前空間（`root\CIMv2`）、および `Win32_OperatingSystem` の `ProductType = 1`（クライアント OS）だけを選ぶクエリが1つの文字列として格納されています。一方、このフィルターを関連付けたユーザー向け GPO（`Kiosk-User-GPO`）の GPC を ADSI Edit で開いた[画面42-22b](#ch42-screen-verify-36-07-b)では、`gPCWQLFilter` が `[<ドメイン名>;{A279B118-…};0]` となっています。GPC には `CN=SOM` 配下のオブジェクトの GUID への参照だけがあり、WQL 本文は別のオブジェクトに保存されていることが確認できます。[[19]](#ch42-ref-19)

<a id="ch42-screen-verify-36-07-c-section" name="ch42-screen-verify-36-07-c-section"></a>

#### 4.6.6 ワークステーションでの gpresult（適用）

ワークステーションとメンバーサーバーでユーザー側の適用結果を比較するコマンドは次のとおりです（評価の仕組みは[2.3.4節](#ch42-security-wmi-filtering-1367c86)）。

```powershell
gpresult /scope user /r
```

<a id="ch42-screen-verify-36-07-c" name="ch42-screen-verify-36-07-c"></a>

![画面42-22c ワークステーションでの gpresult（適用）](../images/captures/VERIFY-42-07-c.png)

**画面42-22c**　ワークステーションでの gpresult（適用）

メンバーサーバーでも同じコマンドを実行してください。

```powershell
gpresult /scope user /r
```

<a id="ch42-screen-verify-36-07-d" name="ch42-screen-verify-36-07-d"></a>

![画面42-22d メンバー サーバーでの gpresult（WMI で除外）](../images/captures/VERIFY-42-07-d.png)

**画面42-22d**　メンバー サーバーでの gpresult（WMI で除外）

このフィルターを付けたユーザーの構成だけの GPO を対象ユーザーの OU にリンクし、クライアント端末とメンバーサーバーにそれぞれ一般のドメインユーザーでサインインして `gpupdate /force /target:user` の後に `gpresult /scope user /r` を実行します。`OS Configuration` が `Member Workstation` のクライアント端末では、[画面42-22c](#ch42-screen-verify-36-07-c)のように `Kiosk-User-GPO` が `Applied Group Policy Objects` に入ります。`Member Server` のメンバーサーバーでは、[画面42-22d](#ch42-screen-verify-36-07-d)のように `Applied Group Policy Objects` が `N/A` になり、`filtered out` に `Kiosk-User-GPO` が `Filtering:  Denied (WMI Filter)`、`WMI Filter: Workstation-Only` で並びます。同じ種類のユーザーでも、ユーザー GPO に付けた WMI フィルターはログオン先のコンピューターで評価されます。

<a id="ch42-observe-computer-secfilter" name="ch42-observe-computer-secfilter"></a>

#### 4.6.7 コンピューター対象グループによる GPO セキュリティフィルター構成を確認する

ドメインコントローラー（または RSAT を導入した管理端末）の PowerShell で試験用 OU にコンピューター用グループと一時 GPO を作成し、対象グループへ `GpoApply` を与えて `Get-GPPermission -All` で GPO の権限一覧を確認します（仕組みは[2.3.1節](#ch42-security-wmi-filtering-d14147e)と[2.3.2節](#ch42-security-wmi-filtering-5f81b20)）。

> [!WARNING]
> 試験用の OU、セキュリティグループ、GPO を作成して権限を変更するため、GPO 作成権限と対象 OU での作成権限が必要です。本番 OU へリンクしない未リンクの試験用 GPO で実施し、確認後は `Remove-GPO` と `Remove-ADOrganizationalUnit` で一時オブジェクトを削除してください。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'SecFilterTest' -Path $base -ProtectedFromAccidentalDeletion:$false
$ou = "OU=SecFilterTest,$base"
New-ADGroup -Name 'TestComputers' -GroupScope Global -Path $ou
New-GPO -Name 'TestGpo-SecFilter' | Out-Null
try {
    Set-GPPermission -Name 'TestGpo-SecFilter' -TargetName 'Authenticated Users' -TargetType Group -PermissionLevel GpoRead -Replace | Out-Null
    Set-GPPermission -Name 'TestGpo-SecFilter' -TargetName 'TestComputers' -TargetType Group -PermissionLevel GpoApply | Out-Null
    Get-GPPermission -Name 'TestGpo-SecFilter' -All |
        Select-Object @{N='Trustee';E={$_.Trustee.Name}}, Permission |
        Format-Table -AutoSize
} finally {
    Remove-GPO -Name 'TestGpo-SecFilter' -ErrorAction SilentlyContinue
    Remove-ADGroup -Identity 'TestComputers' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch42-screen-verify-36-18" name="ch42-screen-verify-36-18"></a>

![画面42-23 Authenticated Users を GpoRead、対象コンピューターグループを GpoApply に設定した GPO 権限](../images/captures/VERIFY-42-18.png)

**画面42-23**　Authenticated Users を GpoRead、対象コンピューターグループを GpoApply に設定した GPO 権限

[画面42-23](#ch42-screen-verify-36-18)では、`-Replace` スイッチを付けて `Authenticated Users` の権限を引き下げた結果、`Authenticated Users` と `ENTERPRISE DOMAIN CONTROLLERS` が `GpoRead`、対象グループ `TestComputers` だけが `GpoApply` になっています（ほかに管理者・`SYSTEM` の `GpoEditDeleteModifySecurity` が 3件並びます）。PowerShell で扱う際は2つの点に注意してください。第1 に、`Trustee` プロパティは `GPTrustee` オブジェクトであるため、そのまま `Select-Object Trustee` とすると型名 `Microsoft.GroupPolicy.GPTrustee` が表示されます。プリンシパル名を読むには上のコード例のように `$_.Trustee.Name` を展開します。第2 に、新規 GPO で既定の `GpoApply` を持つ `Authenticated Users` を `GpoRead` に引き下げるには `-Replace` スイッチを付ける必要があります。`-Replace` を省略すると既存のより強い権限（`GpoApply`）がそのまま残るため、変更後は必ず `Trustee.Name` と `Permission` の組で `Authenticated Users` が `GpoRead`、対象コンピューターグループだけが `GpoApply` に変わっているかを照合してください。

<a id="ch42-observe-loopback" name="ch42-observe-loopback"></a>

### 4.7 ループバック処理で選ばれる GPO を確認する

ループバック処理（[2.4節](#ch42-loopback)）が未構成の場合と、Merge または Replace を指定した場合とで、ユーザー側の GPO の一覧を比べます。

<a id="ch42-screen-verify-36-08-a-section" name="ch42-screen-verify-36-08-a-section"></a>

#### 4.7.1 ループバック未構成を確認する

対象端末で次を実行し、ユーザー側で適用された GPO を確認します（Merge と Replace の違いは[2.4.3節](#ch42-loopback-95e1543)）。

```text
gpresult /scope user /r
```

<a id="ch42-screen-verify-36-08-a" name="ch42-screen-verify-36-08-a"></a>

![画面42-24a ループバック未構成の一覧](../images/captures/VERIFY-42-08-a.png)

**画面42-24a**　ループバック未構成の一覧

Merge 設定後に同じコマンドで確認してください。

```powershell
gpresult /scope user /r
```

<a id="ch42-screen-verify-36-08-b" name="ch42-screen-verify-36-08-b"></a>

![画面42-24b Merge の一覧](../images/captures/VERIFY-42-08-b.png)

**画面42-24b**　Merge の一覧

Replace 設定後にも同じコマンドで確認してください。

```powershell
gpresult /scope user /r
```

<a id="ch42-screen-verify-36-08-c" name="ch42-screen-verify-36-08-c"></a>

![画面42-24c Replace の一覧](../images/captures/VERIFY-42-08-c.png)

**画面42-24c**　Replace の一覧

ユーザーの構成だけの通常 GPO（`User-Standard`）を対象ユーザーのいる OU に、別のユーザー設定を持つループバック用 GPO（`Kiosk-Loopback`）をクライアント端末のある OU にリンクします。そのうえでコンピューター側の「Configure user Group Policy loopback processing mode」を切り替え、`gpupdate /force` の後に `gpresult /scope user /r` を実行すると、[画面42-24a](#ch42-screen-verify-36-08-a)から[画面42-24c](#ch42-screen-verify-36-08-c)のようになります。未構成の[画面42-24a](#ch42-screen-verify-36-08-a)では、`Applied Group Policy Objects` は `User-Standard` だけです。Merge の[画面42-24b](#ch42-screen-verify-36-08-b)では `Kiosk-Loopback` と `User-Standard` の 2件が並び、`Kiosk-Loopback` が先に表示されます。Replace の[画面42-24c](#ch42-screen-verify-36-08-c)では `Kiosk-Loopback` だけが残ります。Merge はユーザーの場所から取得した一覧の後にコンピューターの場所の一覧を足すので、競合ではコンピューター側が優先され、Replace はコンピューターの場所の一覧だけを使います。[[2]](#ch42-ref-2)

| ループバック設定の状態 | `UserPolicyMode` の値 | 適用されるユーザー側 GPO の一覧 | 競合・挙動の違い |
| --- | --- | --- | --- |
| 未構成（OFF） | 値なし | ユーザー OU の GPO のみ（`User-Standard`） | 端末 OU のユーザー設定は使われない |
| 有効：Merge | `1` | ユーザー OU の GPO ＋ 端末 OU の GPO（`Kiosk-Loopback` が上位） | 競合しない設定は両方残り、競合時は端末 OU 側が優先される |
| 有効：Replace | `2` | 端末 OU の GPO のみ（`Kiosk-Loopback` のみ） | ユーザー OU の通常一覧が丸ごと置き換わる |

確認後に元へ戻すときは、コンピューター側の「Configure user Group Policy loopback processing mode」を「未構成」に戻し、`gpupdate /force` を実行して `gpresult /scope user /r` で通常の一覧へ戻ったことを確かめてください。

<a id="ch42-observe-processing-triggers" name="ch42-observe-processing-triggers"></a>

### 4.8 更新時の拡張の処理をイベントで確認する

更新を要求したときに、拡張が処理を始めたか、終了したかをイベントビューアー（`eventvwr.msc`）で確かめます。処理の契機と条件（[2.5節](#ch42-processing-triggers)）によって、同じ更新でも処理対象は変わります。

イベントビューアーでの開き方：`eventvwr.msc` を起動し、左ペインの `Applications and Services Logs`（アプリケーションとサービスログ）→ `Microsoft` → `Windows` → `GroupPolicy` → `Operational` を開きます。右ペインの `Filter Current Log`（現在のログをフィルター）から、イベント ID に `4016, 5016`（拡張の開始・終了）または `4016`（開始のみ）を指定すると、必要な記録だけを一覧できます。

<a id="ch42-screen-verify-36-09-a-section" name="ch42-screen-verify-36-09-a-section"></a>

#### 4.8.1 gpupdate /force の後の 4016 と 5016

クライアント端末でコンピューター側の強制更新を実行し、ポリシー更新の時刻とイベントの発生時刻を照合すると、どの CSE が処理を実行し、何ミリ秒で完了したかが分かります（要求された更新の仕組みは[2.5.7節](#ch42-processing-triggers-42eb8ee)）。

```powershell
gpupdate /force /target:computer
```

イベントビューアーで `Microsoft-Windows-GroupPolicy/Operational` の完了イベント `5016` のプロパティを開いた画面が[画面42-25a](#ch42-screen-verify-36-09-a)です（対になる開始イベント `4016` のプロパティは続く[画面42-25b](#ch42-screen-verify-36-09-b)で確認します）。

<a id="ch42-screen-verify-36-09-a" name="ch42-screen-verify-36-09-a"></a>

![画面42-25a イベントビューアーで見た GroupPolicy/Operational ログのイベント 5016（拡張の処理の完了）](../images/captures/VERIFY-42-09-a.png)

**画面42-25a**　イベントビューアーで見た GroupPolicy/Operational ログのイベント 5016（拡張の処理の完了）

CSE の開始・完了で記録される `4016` と `5016` の主な項目は、次の表のとおりです。[[5]](#ch42-ref-5)

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `4016` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | `Starting Security Extension Processing.` / `List of applicable Group Policy objects: ...` など | CSE が処理を開始した時点と、変更検出の有無・対象 GPO 名 |
| `5016` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | `Completed Security Extension Processing in 297 milliseconds.` など | 該当 CSE が正常に完了したことと処理時間（ミリ秒） |

`gpupdate /force /target:computer` を実行すると、変更がない GPO でも各 CSE（Registry、Scripts、Security など）が強制的に再処理され、開始の `4016` と完了の `5016` が対になって記録されます。PowerShell で時刻順に集計したい場合は、`Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-GroupPolicy/Operational'; Id=4016,5016 }` を補助的に併用できます。

<a id="ch42-screen-verify-36-09-b-section" name="ch42-screen-verify-36-09-b-section"></a>

#### 4.8.2 イベント 4016 の変更検出表示と /force なしの gpupdate

クライアント端末で変更がない状態のまま `/force` なしの更新を実行してください。

```powershell
gpupdate /target:computer
```

<a id="ch42-screen-verify-36-09-b" name="ch42-screen-verify-36-09-b"></a>

![画面42-25b イベントビューアーで見た GroupPolicy/Operational ログ（イベント 4016 の詳細）](../images/captures/VERIFY-42-09-b.png)

**画面42-25b**　イベントビューアーで見た GroupPolicy/Operational ログ（イベント 4016 の詳細）

[画面42-25b](#ch42-screen-verify-36-09-b)は、[4.8.1節](#ch42-screen-verify-36-09-a-section)の[画面42-25a](#ch42-screen-verify-36-09-a)と対になる開始イベント `4016` のプロパティの `General`（全般）タブを開いた状態です（要求された更新の仕組みは[2.5.7節](#ch42-processing-triggers-42eb8ee)）。GPO 自体の世代が変わっていない状態で `/force` や 16時間ごとの定期再適用によって CSE が動いたため、詳細欄には `(No changes were detected.)` と記録されています。一方、変更がない状態で `/force` を付けずに `gpupdate /target:computer` を実行した場合は、`NoGPOListChanges=1` を持つ CSE は呼び出し自体が省略され、新しい `4016`／`5016` は記録されません。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Microsoft-Windows-GroupPolicy/Operational` | グループポリシー処理の運用ログ |
| ソース | `Microsoft-Windows-GroupPolicy` | Group Policy Client サービス（GPSvc）からの記録 |
| イベント ID / レベル | `4016` / `Information` | 各 CSE の処理開始を示す正常イベント |
| 変更なし時の本文例 | `Starting Security Extension Processing.` / `List of applicable Group Policy objects: (No changes were detected.)` / `Default Domain Policy` | 変更がなくても既定 16時間ごとや `/force` で Security 拡張が動く場合の記録 |
| 変更あり時の本文例 | `Starting Registry Extension Processing.` / `List of applicable Group Policy objects: (Changes were detected.)` / 対象 GPO 名 | GPO のバージョン変化を検出し、Registry 拡張が再処理に入った記録 |

Security 拡張の 16時間ごとの定期再適用や「変更がなくても処理する」設定を有効にした CSE は `(No changes were detected.)` として処理が走ります。[[16]](#ch42-ref-16)

<a id="ch42-screen-verify-36-09-c-section" name="ch42-screen-verify-36-09-c-section"></a>

#### 4.8.3 設定を 1つ変えた後の gpupdate

<a id="ch42-screen-verify-36-09-c" name="ch42-screen-verify-36-09-c"></a>

![画面42-25c 設定を 1つ変えた後の gpupdate](../images/captures/VERIFY-42-09-c.png)

**画面42-25c**　設定を 1つ変えた後の gpupdate

`Set-GPRegistryValue` で例示 GPO（`Server-Baseline`）の設定を1つ変えた後に、`/force` なしで `gpupdate /target:computer` を実行すると、[画面42-25c](#ch42-screen-verify-36-09-c)のように Registry（47 ms）、Scripts（31 ms）、Security（390 ms）の 3組が再び記録されます（要求された更新の仕組みは[2.5.7節](#ch42-processing-triggers-42eb8ee)）。変更は GPO 単位で検出されるので、変えたのがレジストリの 1項目でも、その GPO を処理する3つの CSE（[画面42-15b](#ch42-screen-verify-36-01-d)の 3組）がすべて処理されます。

| 更新の条件 | `4016`（開始）/ `5016`（完了）の出方 | 動作の違い |
| --- | --- | --- |
| 変更なし＋`gpupdate`（`/force` なし） | 既定の多くの CSE は出力されない（定期再適用時のみ `(No changes were detected.)`） | 世代変化がないため再処理を省略する |
| 変更あり＋`gpupdate`（`/force` なし） | 変更 GPO に関わる全 CSE で `(Changes were detected.)` の `4016`／`5016` が出る | 1項目変えただけでも同じ GPO に紐づく CSE がまとめて動く |
| `gpupdate /force` | 変更の有無にかかわらず全対象 CSE で `4016`／`5016` が出る | すべての適用対象 GPO を強制的に再処理する |

<a id="ch42-observe-bg-refresh-and-gpt-missing" name="ch42-observe-bg-refresh-and-gpt-missing"></a>

#### 4.8.4 gpupdate なしの定期バックグラウンド更新と SYSVOL GPT 欠落時のエラー・復旧

定期バックグラウンド更新では、`gpupdate` を実行しなくても、更新間隔の経過後に変更が自動で反映されます（[2.5.5節](#ch42-processing-triggers-87feff0)）。

GPC（AD DS）と GPT（SYSVOL）は独立して保存・複製されます（[2.7.1節](#ch42-gpo-replication-cdb355a)、[3.2節](#ch42-gpt-versions)）。GPC が残ったまま SYSVOL の GPT フォルダーだけがなくなると、`gpt.ini` の読み取りでエラーになり、GPT を戻すと次の更新から正常に処理されます。

[4.8.1節](#ch42-screen-verify-36-09-a-section)・[4.8.2節](#ch42-screen-verify-36-09-b-section)でイベントビューアー上の個別イベント（`5016`・`4016`）を確認したうえで、ここでは PowerShell を用いて時刻の経過に伴うレジストリ値の変化と `Microsoft-Windows-GroupPolicy/Operational`・`System` 両ログのイベントを時系列で突き合わせます。

> [!WARNING]
> DC 向け更新間隔の短縮（`GroupPolicyRefreshTimeDC = 1`）と SYSVOL の GPT フォルダーの一時改名は、ドメインコントローラーのグループポリシー処理へ直接影響します。分離した検証ドメインの一時 GPO のみで実行し、確認後は `finally` ブロックで GPT フォルダーの復元と一時 GPO の削除を必ず行ってください。

```powershell
# 昇格した PowerShell（DC 上）で、一時 GPO の定期バックグラウンド更新と GPT 欠落・復旧を順に確認する
# （画面では例示 GPO 名 GPO-RefreshTest、キー HKLM\SOFTWARE\Policies\RefreshTest を使用）
$gpoName = 'Refresh-Test-GPO'
$dcOu    = 'OU=Domain Controllers,DC=ad,DC=example,DC=com'
$regKey  = 'HKLM\SOFTWARE\Policies\RefreshTest'
$gpo     = New-GPO -Name $gpoName
$guid    = "{$($gpo.Id.ToString().ToUpper())}"
$gptPath = "C:\Windows\SYSVOL\domain\Policies\$guid"
$missing = "$gptPath.missing"

try {
    New-GPLink -Name $gpoName -Target $dcOu | Out-Null
    # Part A: DC 向け更新間隔を 1 分・オフセット 0 分にし、初期値 v1 を一度だけ gpupdate で適用する
    Set-GPRegistryValue -Name $gpoName -Key 'HKLM\SOFTWARE\Policies\Microsoft\Windows\System' -ValueName 'GroupPolicyRefreshTimeDC' -Type DWord -Value 1 | Out-Null
    Set-GPRegistryValue -Name $gpoName -Key 'HKLM\SOFTWARE\Policies\Microsoft\Windows\System' -ValueName 'GroupPolicyRefreshTimeOffsetDC' -Type DWord -Value 0 | Out-Null
    Set-GPRegistryValue -Name $gpoName -Key $regKey -ValueName 'Marker' -Type String -Value 'v1' | Out-Null
    gpupdate /target:computer /force
    Get-ItemProperty "HKLM:\SOFTWARE\Policies\RefreshTest" | Select-Object Marker

    # gpupdate を実行せずに値を v2 へ変更し、定期バックグラウンド更新による自動反映を待つ
    $since = Get-Date
    Set-GPRegistryValue -Name $gpoName -Key $regKey -ValueName 'Marker' -Type String -Value 'v2' | Out-Null
    Get-ItemProperty "HKLM:\SOFTWARE\Policies\RefreshTest" | Select-Object Marker
    Start-Sleep -Seconds 65
    Get-ItemProperty "HKLM:\SOFTWARE\Policies\RefreshTest" | Select-Object Marker
    Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-GroupPolicy/Operational'; StartTime=$since } |
        Where-Object { $_.Id -in 4126,5126,4016,5016 } |
        Sort-Object TimeCreated |
        Format-Table TimeCreated,Id,LevelDisplayName,Message -AutoSize

    # Part B: AD 上の GPC を残したまま SYSVOL の GPT フォルダーだけを改名し、エラーと復旧を確かめる
    Rename-Item -Path $gptPath -NewName "$guid.missing"
    Test-Path $gptPath
    $errSince = Get-Date
    gpupdate /target:computer /force
    Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-GroupPolicy/Operational'; Level=2; StartTime=$errSince } |
        Format-List TimeCreated,Id,LevelDisplayName,Message
    Get-WinEvent -FilterHashtable @{ LogName='System'; ProviderName='Microsoft-Windows-GroupPolicy'; StartTime=$errSince } -MaxEvents 1 |
        Format-List TimeCreated,Id,Message

    # GPT フォルダーを元の名前へ戻して再適用する
    Rename-Item -Path $missing -NewName $guid
    Test-Path $gptPath
    $okSince = Get-Date
    gpupdate /target:computer /force
    Get-WinEvent -FilterHashtable @{ LogName='Microsoft-Windows-GroupPolicy/Operational'; StartTime=$okSince } |
        Where-Object { $_.Id -in 4126,5126,4016,5016,8004 } |
        Sort-Object TimeCreated |
        Format-Table TimeCreated,Id,LevelDisplayName,Message -AutoSize
} finally {
    if (Test-Path $missing) { Rename-Item -Path $missing -NewName $guid -ErrorAction SilentlyContinue }
    Remove-GPLink -Name $gpoName -Target $dcOu -ErrorAction SilentlyContinue
    Remove-GPO -Name $gpoName -ErrorAction SilentlyContinue
    Remove-Item -Path 'HKLM:\SOFTWARE\Policies\RefreshTest' -Recurse -Force -ErrorAction SilentlyContinue
    gpupdate /target:computer /force | Out-Null
}
```

<a id="ch42-screen-verify-42-30" name="ch42-screen-verify-42-30"></a>

![画面42-25d gpupdate なしの定期バックグラウンド更新と SYSVOL GPT 欠落・復旧の実行結果](../images/captures/VERIFY-42-30.png)

**画面42-25d**　gpupdate なしの定期バックグラウンド更新と SYSVOL GPT 欠落・復旧の実行結果

[画面42-25d](#ch42-screen-verify-42-30)の Part A では、`GPO-RefreshTest` に `GroupPolicyRefreshTimeDC=1`・`GroupPolicyRefreshTimeOffsetDC=0` と `HKLM\SOFTWARE\Policies\RefreshTest` の `Marker`（`'v1'`）を構成して初回のみ `gpupdate /target:computer /force` で適用した後、`13:43:42` に `Marker` を `'v2'` へ変更しています。変更直後の `13:43:42` では `Marker : v1` のままですが、`gpupdate` を実行せずに待機すると 48秒後の `13:44:30` に `Marker : v2` へ自動で切り替わり、`Microsoft-Windows-GroupPolicy/Operational` に `4126`・`5126`（適用対象 GPO の取得）、`4016`（`Starting Registry Extension Processing.`）、`5016`（`Completed Registry Extension Processing in 15 milliseconds.`）が記録されています。

Part B では、AD 上の GPC を残したまま SYSVOL の GPT フォルダー `{EE095A6B-C89F-45A8-88DF-7F25D8F1B1AC}` を `.missing` へ改名して `Test-Path` が `False` になった状態で `gpupdate /target:computer /force` を実行しています。`Computer policy could not be updated successfully.` と `Windows attempted to read the file \\<ドメイン名>\SysVol\<ドメイン名>\Policies\{EE095A6B-C89F-45A8-88DF-7F25D8F1B1AC}\gpt.ini from a domain controller and was not successful.` が出力され、`13:45:35` に `Microsoft-Windows-GroupPolicy/Operational` へ `7017`（`Error`、`The call failed after 0 milliseconds.`）、`System` ログ（`Microsoft-Windows-GroupPolicy`）へ `1058`（`ErrorCode = 3 (The system cannot find the path specified.)`）が記録されます。続けて GPT フォルダーを元の GUID 名へ戻して `Test-Path` が `True` になると、次の `gpupdate /target:computer /force` は即座に `Computer Policy update has completed successfully.` へ復旧し、`13:45:47`〜`13:45:48` に `4126`・`5126`・`4016`・`5016`（Registry 拡張 `32 milliseconds`、Security 拡張 `406 milliseconds`）と `8004`（`Completed manual processing of policy for computer <ドメイン>\<コンピューター名>$ in 0 seconds.`）が記録されます。

| 段階 | 操作と状態 | 主な出力・イベント | ここから分かること |
| --- | --- | --- | --- |
| Part A：定期バックグラウンド更新 | `GroupPolicyRefreshTimeDC=1`・`OffsetDC=0` を適用後、`13:43:42` に `Marker` を `'v1'` → `'v2'` へ変更（`gpupdate` なし） | 48秒後の `13:44:30` に `Marker : v2` へ自動更新。Operational ログに `4126`・`5126`・`4016`・`5016`（Registry 拡張 `15 ms`） | 手動で `gpupdate` を実行しなくても、定期更新周期の到来で変更が検出され CSE が自動処理する |
| Part B：GPT 欠落時 | AD の GPC を残したまま SYSVOL の `{EE095A6B-...}` を `.missing` へ改名し `gpupdate /target:computer /force` を実行 | `gpt.ini` 読み取り失敗。`13:45:35` に Operational `7017`（`Error`、`0 ms`）と System `1058`（`ErrorCode = 3`） | GPC が存在しても SYSVOL 側の GPT が欠けると即時にパス不在（`ErrorCode = 3`）で取得が失敗する |
| Part B：GPT 復旧後 | GPT フォルダーを元の GUID 名へ戻し `gpupdate /target:computer /force` を再実行 | `Computer Policy update has completed successfully.`。`13:45:47`〜`13:45:48` に `4126`・`5126`・`4016`・`5016`（Registry `32 ms`・Security `406 ms`）と `8004`（`0 seconds`） | SYSVOL 側の GPT が戻れば、AD 側の再編集なしで次のポリシー更新から正常に適用へ復帰する |

<a id="ch42-observe-protocol-boundaries" name="ch42-observe-protocol-boundaries"></a>

### 4.9 GPO の取得に使う通信を確認する

取得時の通信記録には、認証、GPC の問い合わせ、SYSVOL の読み取りが別のプロトコルとして現れます。通信ごとの役割と保護（[3.3節](#ch42-protocol-boundaries)）のとおり、ポートに到達できても取得が成功したとは限りません。

> [!WARNING]
> `pktmon` によるパケット取得と `gpupdate /force` は管理者権限を必要とし、一時ファイルの作成とポリシーの再処理を伴います。既存のキャプチャが動作中でないことを確認したうえで試験用の端末で実行し、確認後は `pktmon stop` を実行して取得データを削除または保護してください。また、通信を強制発生させる目的で DNS キャッシュや `SYSTEM` のチケットを削除すると既存の通信やセッションに影響するため、削除しないでください。

クライアント上で `gpupdate /force /target:computer` 実行中の通信を `pktmon` で取得し、`pcapng` 形式へ変換して `tshark` でプロトコル別に絞り込む手順は次のとおりです。

```powershell
$dir = "$env:TEMP\Traces"
New-Item -ItemType Directory -Force $dir | Out-Null
try {
    pktmon start --capture --comp nics --pkt-size 0 -f "$dir\gp.etl"
    gpupdate /force /target:computer
    pktmon stop
    pktmon etl2pcap "$dir\gp.etl" -o "$dir\gp.pcapng"

    # 1. DNS・Kerberos・LDAP（4.9.1節・4.9.2節）を抽出する
    tshark -r "$dir\gp.pcapng" -Y 'dns && !(dns.qry.name contains "microsoft")'
    tshark -r "$dir\gp.pcapng" -Y 'kerberos'
    tshark -r "$dir\gp.pcapng" -Y 'ldap' | Select-Object -First 40
    # SASL GSS-API Privacy フレーム（例：フレーム番号 88）の暗号化フラグ詳細を見る場合
    # tshark -r "$dir\gp.pcapng" -Y 'frame.number == 88' -V

    # 2. SYSVOL に対する SMB2 Read 要求のファイルパス（4.9.3節）を抽出する
    tshark -r "$dir\gp.pcapng" -Y 'smb2.cmd == 8 && smb2.flags.response == 0'
} finally {
    pktmon stop 2>$null | Out-Null
    Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
}
```

<a id="ch42-screen-verify-36-10-a-section" name="ch42-screen-verify-36-10-a-section"></a>

#### 4.9.1 Kerberos で絞った一覧（DC の対応表つき）

上の `tshark` で DNS を表示すると、クライアント端末が DNS サーバーを兼ねる DC（例示の `dc01`）へ、ポリシー参照先の別 DC（例示の `dc04`）の A レコードを照会し、DC が応答します（通信経路は[3.3節](#ch42-protocol-boundaries)）。続いてホスト名をサフィックスに付けた `_ldap._tcp.<サイト名>._sites.<DC名>` などの [SRV](../GLOSSARY.md#term-srv) 照会に対して `No such name` が返り、再び A レコード照会が行われます。この否定応答があっても処理は継続し、[画面42-26d](#ch42-screen-verify-36-10-d)のとおり SYSVOL を正常に読み取れているため、単発の `No such name` は障害の証拠になりません。

DC 対応表を表示するコマンドは次のとおりです。

```powershell
Get-ADDomainController -Filter * | Sort-Object IPv4Address | Format-Table Name, IPv4Address, Site -AutoSize
```

<a id="ch42-screen-verify-36-10-a" name="ch42-screen-verify-36-10-a"></a>

![画面42-26a Kerberos で絞った一覧（DC の対応表つき）](../images/captures/VERIFY-42-10-a.png)

**画面42-26a**　Kerberos で絞った一覧（DC の対応表つき）

DC の名前とアドレスの対応は、`Get-ADDomainController` で確認できます。DC 対応表で各 DC とクライアント端末の IP アドレスを確認したうえで表示フィルターを `kerberos` にすると、[画面42-26a](#ch42-screen-verify-36-10-a)のように AS-REQ、`KRB5KDC_ERR_PREAUTH_REQUIRED`、AS-REQ、AS-REP、TGS-REQ、TGS-REP の順に並びます。最初の `KRB5KDC_ERR_PREAUTH_REQUIRED` は、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）が事前認証を求める通常の応答で、障害ではありません。この例ではチケットを発行した KDC（`dc02` 相当）と、GPO の情報を LDAP で読み、DRSUAPI で名前を変換する参照先 DC（`dc04` 相当）が別になっており、チケットを出す DC と GPO を読む DC は別に選ばれ得ます。Kerberos の認証を含む通信なので、一覧には LDAP の `bindRequest … sasl` と `bindResponse success`、DRSUAPI への DCERPC の `Bind` も入ります。

<a id="ch42-screen-verify-36-10-b-section" name="ch42-screen-verify-36-10-b-section"></a>

#### 4.9.2 LDAP で絞った一覧

<a id="ch42-screen-verify-36-10-b" name="ch42-screen-verify-36-10-b"></a>

![画面42-26b LDAP で絞った一覧](../images/captures/VERIFY-42-10-b.png)

**画面42-26b**　LDAP で絞った一覧

<a id="ch42-screen-verify-36-10-c" name="ch42-screen-verify-36-10-c"></a>

![画面42-26c 暗号化された LDAP のフレーム](../images/captures/VERIFY-42-10-c.png)

**画面42-26c**　暗号化された LDAP のフレーム

表示フィルターを `ldap` にして先頭の約40件を表示すると、[画面42-26b](#ch42-screen-verify-36-10-b)のように `bindRequest … "<ROOT>" sasl` と `bindResponse success` の後はほとんどが `SASL GSS-API Privacy: payload (N bytes)` で、内容は読めません。例外として、フレーム466と467には `searchRequest "<ROOT>" baseObject` と `searchResEntry`（[rootDSE](../GLOSSARY.md#term-rootdse) の読み取り。[第17章 2.2.7節](17-directory-search.md#ch17-ldap-information-model-734633b)）が平文で見えます。`SASL GSS-API Privacy` のフレームの1つ（フレーム88）の詳細を調べると、[画面42-26c](#ch42-screen-verify-36-10-c)のように `ldap.sasl_buffer_length` が277、`spnego.krb5.tok_id` が `0x0405`（`KRB_TOKEN_CFX_WRAP`）、`spnego.krb5.cfx_flags` が `0x06` です。`0x06` は、フラグのうち `Sealed`（0x02）と `AcceptorSubkey`（0x04）が立っていることを表します。このことから、グループポリシーの LDAP は、署名だけでなく Kerberos による暗号化（sealing）まで使っていることが分かります（署名と暗号化の違いは[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)）。

<a id="ch42-screen-verify-36-10-d-section" name="ch42-screen-verify-36-10-d-section"></a>

#### 4.9.3 SMB2 で絞った一覧（SYSVOL の読み取り）

<a id="ch42-screen-verify-36-10-d" name="ch42-screen-verify-36-10-d"></a>

![画面42-26d SMB2 で絞った一覧（SYSVOL の読み取り）](../images/captures/VERIFY-42-10-d.png)

**画面42-26d**　SMB2 で絞った一覧（SYSVOL の読み取り）

表示フィルターを `smb2.cmd == 8 && smb2.flags.response == 0`（SMB2 の Read 要求だけ）にすると、[画面42-26d](#ch42-screen-verify-36-10-d)のように、ポリシー参照先の DC に対する Read 要求が並びます。対象は、3つの GPO の `gpt.ini`（`Len:22`、`60`、`59`）と `Machine\Registry.pol`（`Len:2782`、`1036`、`1076`）、Default Domain Policy の `GptTmpl.inf`（`Len:1098`）です。同じファイルが複数回読まれています。GPO ごとに gpt.ini を読むのは、対象 GPO の一覧を作る段階の処理です。[[14]](#ch42-ref-14) GPO の処理では、DNS、Kerberos、LDAP（GPC）、SMB（GPT）が別のプロトコルとポートの会話として現れます。LDAP は暗号化されて内容が読めませんが、SMB2では SYSVOL 配下のファイルパスが確認できます。

<a id="ch42-gp-diagnosis" name="ch42-gp-diagnosis"></a>

### 4.10 グループポリシーが失敗する段階を確認する

GPO が適用されない原因は、リンク、フィルター、取得、CSE の処理、複製のどの段階で止まったかで異なります。適用結果、イベントログ、参照先 DC の選択を段階ごとに照合すると、停止した段階を絞り込めます。

<a id="ch42-gp-diagnosis-ffc0809" name="ch42-gp-diagnosis-ffc0809"></a>

#### 4.10.1 設定がないのか対象ではないのか

最初に GPO を特定し、設定が保存されていることと、対象側が有効であることを確かめてください。次に対象ユーザー・コンピューターの DN、リンク範囲、継承、Enforced、Security Filtering、WMI を確認してください。GPO が存在すること、OU にリンクされていること、GPMC レポートに設定があることは、対象端末が今回その GPO を選択した証拠ではありません。

適用一覧へ入らなかったときはリンク・権限・フィルターを中心に調べ、一覧へ入ったが CSE 処理で失敗したときは GPT 取得、世代、CSE 固有データとエラーを中心に調べてください。最後に、設定は構成されたがアプリケーションが再読み込みしていない場合を切り分けてください。

たとえば、設定を編集した直後に一部の端末だけが古い値を使う場合は、GPO の GUID、編集時に接続した DC、端末が処理時に選んだ DC、ユーザー側とコンピューター側のどちらを変えたかを控えてください。そのうえで、2つの DC で同じ側の GPC と GPT のバージョンを比べてください。参照先が違うまま値を比べると、複製途中の状態を編集の失敗と見誤りかねません。両 DC で世代がそろっていることが分かったら、端末がその世代を処理した時刻と、拡張が必要とする更新の契機を調べてください。

<a id="ch42-gp-diagnosis-7a6743b" name="ch42-gp-diagnosis-7a6743b"></a>

#### 4.10.2 「候補」「取得」「適用対象」「処理」「反映」の 5段階

GPO は、リンクから候補になり、GPC と GPT が取得され、状態・権限・WMI で適用対象に選別され、該当する CSE で処理され、必要な契機を経て端末へ反映される、という 5つの段階で進みます。各段階で失敗する対象と確認先は異なるので、「GPO が適用されない」という症状は段階ごとに切り分けます。処理の 5つの段階と、各段階で落ちる条件および確認先を[図42-15](#figure-42-core-group-policy-20)に示します。

<a id="figure-42-core-group-policy-20" name="figure-42-core-group-policy-20"></a>

![図42-15 GPO が効かないとき、落ちる段階と確かめる場所](../images/42-core-group-policy-20.png)

**図42-15**　GPO が効かないとき、落ちる段階と確かめる場所

[図42-15](#figure-42-core-group-policy-20)のとおり、GPO が候補に挙がってから端末に設定が反映されるまでは 5つの段階に分かれており、それぞれ落ちる条件と確認すべき記録が異なります。

各段階でその GPO が落ちる条件と確かめる場所（結果レポートとログ）は次のとおりです。[[2]](#ch42-ref-2)[[5]](#ch42-ref-5)

| 段階 | 落ちる条件 | 確かめる場所 |
|---|---|---|
| 候補になる | リンクがない | OU 側の `gPLink`（[3.1.4節](#ch42-gpc-links-2f638bb)） |
| 取得する | 端末に Read がない。GPC が検索結果に返らず、無視される[[14]](#ch42-ref-14) | `Delegation`（委任）タブ、gpresult の `filtered out`（[画面42-21b](#ch42-screen-verify-36-06-b)） |
| 適用対象になる | Apply がない、または WMI フィルターが偽 | 結果レポートとイベントに出る理由 |
| 処理する | 世代も処理条件も変わらないとき、処理を省略する CSE がある | Operational ログの4016と5016（[画面42-25b](#ch42-screen-verify-36-09-b)） |
| 反映する | CSE に必要なフォアグラウンドがまだ起きていなければ、次の契機を待つ | 次のログオン・起動後のイベントと実際の値 |

前回は対象だった GPO が、OU の移動、リンクの解除、ユーザー構成の無効化、フィルターの変更などで今回の一覧にないとき、基盤は範囲外の情報を拡張へ渡します。拡張は、管理していた設定を除去することも、残すこともあります。GPO が対象外になっても、端末の変更がすべて取り消されるとは限りません。

ユーザー構成を無効にしても、GPO を削除した状態にはなりません。GPO は残り、コンピューター構成の処理は続く可能性があります。リンクを無効にすると、そのサイト・ドメイン・OU の経路だけが止まり、別の管理範囲からのリンクは残ります。GPO の内容を空にしたときに設定が解除されるかどうかは、世代、対象一覧、CSE の解除規則で確かめます。

<a id="ch42-gp-diagnosis-71e951c" name="ch42-gp-diagnosis-71e951c"></a>

#### 4.10.3 読み取り中心の診断例

診断で参照する「保存内容」「Results」「Modeling」の3つは、それぞれ出どころと分かる範囲が異なります（[図42-16](#figure-42-core-group-policy-07)）。

<a id="figure-42-core-group-policy-07" name="figure-42-core-group-policy-07"></a>

![図42-16 GPO の保存内容、Results、Modeling で分かること](../images/42-core-group-policy-07.png)

**図42-16**　GPO の保存内容、Results、Modeling で分かること

[図42-16](#figure-42-core-group-policy-07)のとおり、保存内容は DC 上にある GPO の設定とリンクを管理端末から読むものであり、対象端末がその GPO を選んだ証拠にはなりません。Results は対象端末自身が記録した処理結果を読み取るため、どの GPO が選ばれ、拒否され、競合に勝ったのかを確認できます。Modeling は DC のサービスが仮定した条件から結果を試算する予測であり、実機の適用結果ではありません（Results と Modeling の出力の違いは[第45章 2.2節](45-rsop.md#ch45-evidence-types)）。

以下は診断の例であり、実際の出力は対象ドメインの構成や GPO の内容によって変わります。GroupPolicy モジュールを持つ管理端末で、対象ドメインの GPO を Read できる資格情報を使用してください。出力には構成・SID・共有名などが含まれ得るため、収集先と閲覧権限を制限してください。[[9]](#ch42-ref-9)

```powershell
# 既定の Default Domain Policy で確認する例（任意の GPO 名に置き換え可。画面は例示 GPO Server-Baseline の出力）
Get-GPO -Name 'Default Domain Policy' -Domain 'ad.example.com' -Server 'dc01.ad.example.com'
Get-GPPermission -Name 'Default Domain Policy' -Domain 'ad.example.com' -All
Get-GPOReport -Name 'Default Domain Policy' -Domain 'ad.example.com' -ReportType Xml
```

対象端末で RSoP 情報を取得するコマンドは、設定を適用しません。コンピューター側の情報取得には昇格が必要な場合があります。別ユーザーの情報を見る際は、そのユーザーの処理記録が存在するかを確認します。

```text
gpresult /scope computer /r
gpresult /scope user /r
gpresult /h .\gpresult.html
```

HTML の例はファイルを新規に作成するので、書き込み可能で非公開の調査用ディレクトリを使います。出力先に同名のファイルがないことも確かめてください。これらのコマンドは読み取り用の情報アクセス権限で実行でき、GPO 編集権限は不要です。診断コマンドには平文のパスワードを含めず、コマンド履歴や画面への露出を防いでください。

<a id="ch42-screen-verify-36-11-a" name="ch42-screen-verify-36-11-a"></a>

![画面42-27a Get-GPO の出力](../images/captures/VERIFY-42-11-a.png)

**画面42-27a**　Get-GPO の出力

上の管理側のコマンドを、対象ドメインと `dc01` を指定して例示 GPO（`Server-Baseline`）に実行してください。`Get-GPO` は、[画面42-27a](#ch42-screen-verify-36-11-a)のように `GpoStatus` が `AllSettingsEnabled`、`ModificationTime` が `2026/11/10 20:36:52`、`UserVersion` が AD 4 / SysVol 4、`ComputerVersion` が AD 8 / SysVol 8 の値を返します。

<a id="ch42-screen-verify-36-11-b" name="ch42-screen-verify-36-11-b"></a>

![画面42-27b Get-GPPermission の出力](../images/captures/VERIFY-42-11-b.png)

**画面42-27b**　Get-GPPermission の出力

`Get-GPPermission -All` は、[画面42-27b](#ch42-screen-verify-36-11-b)のように Authenticated Users が `GpoApply`、Domain Admins、Enterprise Admins、SYSTEM が `GpoEditDeleteModifySecurity`、ENTERPRISE DOMAIN CONTROLLERS が `GpoRead` で、いずれも `Inherited` は `False` です。

<a id="ch42-screen-verify-36-11-c" name="ch42-screen-verify-36-11-c"></a>

![画面42-27c Get-GPOReport（XML）の主な要素](../images/captures/VERIFY-42-11-c.png)

**画面42-27c**　Get-GPOReport（XML）の主な要素

`Get-GPOReport -ReportType Xml` の出力は長いので、`><` で改行して `Select-String` で `<Name>`、`<SOMPath>`、`<Enabled>` などの行に絞り、先頭30行を表示すると、[画面42-27c](#ch42-screen-verify-36-11-c)のようになります。GPO 名は `Server-Baseline`、拡張データは Scripts、Security（`MinimumPasswordAge`）、Registry（`MachineSetting`、`UserSetting`）で、2つの OU へのリンクが `SOMPath` に出ます。

<a id="ch42-screen-verify-36-11-d" name="ch42-screen-verify-36-11-d"></a>

![画面42-27d 読み取りの後の Get-GPO](../images/captures/VERIFY-42-11-d.png)

**画面42-27d**　読み取りの後の Get-GPO

これらを実行した後に同じ `Get-GPO` を再実行すると、[画面42-27d](#ch42-screen-verify-36-11-d)のように `ModificationTime` と両方のバージョンは[画面42-27a](#ch42-screen-verify-36-11-a)から変化していません。これらの出力は GPO が持つ設定内容を示すものであり、GPO があり、リンクされ、レポートに設定があることは、端末が今回その GPO を選んだ証拠にはなりません。

<a id="ch42-gp-diagnosis-332c94b" name="ch42-gp-diagnosis-332c94b"></a>

#### 4.10.4 ActivityID で1回の処理を追う

System ログの Group Policy 警告・エラーから、処理の ActivityID（1回のポリシー処理ごとに付く識別子）を取り、`Microsoft-Windows-GroupPolicy/Operational` をその ID でたどります。コンピューター起動、ユーザーログオン、定期更新は別の処理インスタンスであり、RDS などでは複数利用者の処理が並行しています。時間が近いだけでは、別の処理の開始と終了のイベントを同じ処理のものとは言えません。ActivityID は処理1回ごとに割り当てられ、更新のたびに変わります。[[5]](#ch42-ref-5)

イベント 4016は CSE 処理の開始、5016は成功した終了を確かめる手がかりになります。5016 の戻り値に `2147483658`（`0x8000000A`、E_PENDING）が記録されることがありますが、高度な監査の拡張が非同期のスレッドを正常に始めた結果で、失敗ではありません。実際の監査構成は、`Security-Audit-Configuration-Client` の `Operational` ログで確認してください。[[5]](#ch42-ref-5)

失敗した段階によって、記録されるイベント ID が違います。GPT のファイルを読めないときは1058、LDAP の Bind に失敗したときは1006、DC へのネットワーク接続がないときは1129です。[[5]](#ch42-ref-5) ただし、TCP 389 だけを遮断したときに記録されたのは、1129 ではなく、DC の名前を得られないことを示す 1054 でした。同じ「ポリシーが適用されない」でも失敗段階が違うので、パス、DC、エラーコードから段階を見分けてください。1058 のメッセージに File Replication Service という語が残っていても、それだけでは、SYSVOL を FRS で複製している証拠になりません。取得処理のどの段階で失敗したかと、System ログに記録されるイベント ID の対応を[図42-17](#figure-42-core-group-policy-21)に示します。

<a id="figure-42-core-group-policy-21" name="figure-42-core-group-policy-21"></a>

![図42-17 失敗した段階と System ログのイベント ID](../images/42-core-group-policy-21.png)

**図42-17**　失敗した段階と System ログのイベント ID

[図42-17](#figure-42-core-group-policy-21)のとおり、端末が GPO を取得する各段階には対応する System ログのイベント ID があります。TCP 445 を塞ぐと GPT の読み取り失敗としてイベント ID 1058 が記録されます。TCP 389 だけを塞いだときに記録されたのは、1129 ではなく DC 名の取得失敗を示す 1054 でした。イベント ID だけでなく、パス・接続先 DC・エラーコードを合わせて段階を見分けてください。

> [!WARNING]
> 一時ファイアウォール規則で TCP 445 や TCP 389 の送信を遮断すると、その端末のポリシー取得やディレクトリ接続が失敗します。必ず分離された検証用クライアントで実行し、確認後は直ちに `Remove-NetFirewallRule` で規則を削除してください。

```powershell
# 昇格した PowerShell で全 DC への TCP 445 送信を一時遮断して 1058 を再現し、必ず finally で規則を削除する
$dcIps = (Get-ADDomainController -Filter *).IPv4Address
try {
    New-NetFirewallRule -DisplayName 'Block-SMB-Outbound' -Direction Outbound -Protocol TCP -RemotePort 445 -RemoteAddress $dcIps -Action Block | Out-Null
    gpupdate /force /target:computer
} finally {
    Remove-NetFirewallRule -DisplayName 'Block-SMB-Outbound' -ErrorAction SilentlyContinue
}
```

<a id="ch42-screen-verify-36-12-a" name="ch42-screen-verify-36-12-a"></a>

![画面42-28a SMB（TCP 445）を遮断したときの gpupdate のエラー](../images/captures/VERIFY-42-12-a.png)

**画面42-28a**　SMB（TCP 445）を遮断したときの gpupdate のエラー

クライアント端末で、ドメインのすべての DC（`Get-ADDomainController -Filter *` で得た 5台の IPv4 アドレス）への TCP 445 の送信を遮断する規則 `Block-SMB-Outbound` を作り、`gpupdate /force /target:computer` を実行します。すると、[画面42-28a](#ch42-screen-verify-36-12-a)のように、`Windows attempted to read the file \\<ドメイン名>\sysvol\<ドメイン名>\Policies\{31B2F340-016D-11D2-945F-00C04FB984F9}\gpt.ini from a domain controller and was not successful` というエラーと、原因の候補 a) から c) が出力されます。一部の DC だけを遮断しても、クライアントが遮断していない別の DC を選べば処理は成功するので、すべての DC を対象にします。

<a id="ch42-screen-verify-36-12-b" name="ch42-screen-verify-36-12-b"></a>

![画面42-28b 1058 の ActivityID で絞った Operational ログ](../images/captures/VERIFY-42-12-b.png)

**画面42-28b**　1058 の ActivityID で絞った Operational ログ

System ログに記録された1058（`Error`）の `ActivityID` で `Microsoft-Windows-GroupPolicy/Operational` を絞ると、[画面42-28b](#ch42-screen-verify-36-12-b)のように4004、5340、5320、4017/5017、4326、5308、5326（DC の発見は16ミリ秒で成功）、4126、4257、5327、5314と進みます。4017（ファイルへのアクセス）が19:58:11、7017と7257（`Downloaded policies with error.`）が19:58:45で、最後の5126と8004（`…in 33 seconds.`）まで約34秒かかっています。DC の発見は成功し、一覧を作る段階の gpt.ini の読み取り[[14]](#ch42-ref-14)で失敗したことが分かります。イベントビューアー（`eventvwr.msc`）では、`Windows Logs` → `System`（Windows ログ → システム）でイベント `1058` を開き、`Details`（詳細）タブの `Correlation` → `ActivityID` を控えます。続けて `Applications and Services Logs`（アプリケーションとサービスログ）→ `Microsoft` → `Windows` → `GroupPolicy` → `Operational` で、XML フィルターまたは `Get-WinEvent -FilterXPath` に次の XPath 1.0 式を指定して同じ `ActivityID` のイベントを追跡します。

```xml
*[System[Correlation[@ActivityID='{<控えたActivityID>}']]]
```

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `1058` | `System` | `Microsoft-Windows-GroupPolicy` | `gpt.ini` の読み取り失敗（UNC パス・エラーコード・`ActivityID`） | SYSVOL（SMB / TCP 445）側の取得失敗 |
| `5326` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | DC 発見の成功（所要 16 ms） | DNS・DC 探索までは正常に通過した |
| `4017` → `7017` / `7257` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | ファイルアクセス開始後、約 34秒で `Downloaded policies with error.` | 一覧構築時の `gpt.ini` 読み取りで止まった |
| `1054` | `System` | `Microsoft-Windows-GroupPolicy` | DC 名の取得失敗（`Windows could not obtain the name of a domain controller`） | TCP 389 だけを遮断したときに記録された（1129 ではない） |

<a id="ch42-screen-verify-36-12-d" name="ch42-screen-verify-36-12-d"></a>

![画面42-28c LDAP（TCP 389）を遮断したときのエラーと 1054](../images/captures/VERIFY-42-12-d.png)

**画面42-28c**　LDAP（TCP 389）を遮断したときのエラーと 1054

TCP 389の遮断（上のコード例で `-DisplayName 'Block-LDAP-Outbound'`・`-RemotePort 389` に替え、`finally` で同じ規則を削除）で同じ操作をすると、[画面42-28c](#ch42-screen-verify-36-12-d)のように `Windows could not obtain the name of a domain controller` というエラーが出力されます。続けて `Get-WinEvent` で System ログの Group Policy のイベントを開始時刻以降で絞って表示すると、1054（`Error`）が記録され、1129は含まれません。TCP 389 だけを遮断したときに記録されたのは 1054 で、出典[[5]](#ch42-ref-5)が LDAP ポート 389 の遮断の例に挙げる 1129 ではありませんでした。DC の探索（[DC Locator](../GLOSSARY.md#term-dc-locator)）が使う UDP 389[[28]](#ch42-ref-28)は、TCP だけを対象にしたこの規則では止まりません。1054 になる内部の段階は、資料からは分かりません。メッセージは DNS を疑わせますが、原因は TCP 389の遮断です。そのため、イベント ID と文面だけで原因を決めず、詳細の DC 名とエラーコード[[5]](#ch42-ref-5)と Operational ログの進み具合を合わせて確認してください。

調査では、まず Operational ログと System ログを確認し、必要に応じて CSE ごとのログを調べます。GPSvc の詳細ログは出力量が多く、性能とディスク容量に影響し、機密情報も含み得るため、必要なときだけ有効にします。[[5]](#ch42-ref-5) Userenv.log は Windows Server 2003 で使われていたログです。[[12]](#ch42-ref-12)

<a id="ch42-gp-diagnosis-6d25da9" name="ch42-gp-diagnosis-6d25da9"></a>

#### 4.10.5 GPO を読む DC と書く DC

対象端末が GPO を読む DC と管理者が書く DC は同じである必要はありません。読み取り用のレプリカから正常に情報を読めても、そこで管理者が GPO を書き込めるという意味ではありません。読み取り専用ドメインコントローラー（RODC）は GPO を読ませますが書き込みは受け付けないので（[第1章](01-domains-forests.md#ch01-partitions-8dcf49c)、[第11章 2.1節](11-replication-model.md#ch11-model)）、RODC を含む構成では、編集する DC、複製の経路、読み取りに使う DC がそれぞれ別になります。この例では、端末が RODC から GPO を読みます（[画面42-29c](#ch42-screen-verify-36-13-b)）。

PDC エミュレーターの管理上の選択と、端末のサイトに近い DC 選択も別です。PDC で編集したから全端末が PDC の GPT を読むと考えると、他サイトの複製遅延を見落とします。エラーで記録された DC 名、実際の SYSVOL 参照先、管理 DC を並べて確認します。管理側が書き込む DC と、別サイトの端末が読み取る DC が異なる具体例を[図42-18](#figure-42-core-group-policy-22)に示します。

<a id="figure-42-core-group-policy-22" name="figure-42-core-group-policy-22"></a>

![図42-18 書き込む DC と端末が読む DC](../images/42-core-group-policy-22.png)

**図42-18**　書き込む DC と端末が読む DC

[図42-18](#figure-42-core-group-policy-22)のように、管理者が PDC エミュレーターの `DC01` へ書き込んだ変更は `Osaka` サイトへ複製されますが、そのサイトのクライアント端末（図上の `CLIENT01`）が参照する DC は必ずしも `DC01` とは限りません。この例では、クライアント端末は `nltest` の応答として `DC03` を得つつ、GPO 自体は `RODC01` から読み取っていました。

クライアント端末のサブネットを `Osaka` サイトに関連付けると、クライアント端末は `Osaka` サイトに属します（`Osaka` サイトには `DC03` と `RODC01` があります）。管理側の基準として、ドメインコントローラーで `(Get-ADDomain).PDCEmulator` を実行すると、[画面42-29a](#ch42-screen-verify-36-13-c)のように `DC01` の FQDN を返します。

<a id="ch42-screen-verify-36-13-c" name="ch42-screen-verify-36-13-c"></a>

![画面42-29a 管理側の基準になる PDC エミュレーター](../images/captures/VERIFY-42-13-c.png)

**画面42-29a**　管理側の基準になる PDC エミュレーター

確認するコマンドの例：

```powershell
gpupdate /force /target:computer
nltest /dsgetdc:ad.example.com
nltest /dsgetsite
```

<a id="ch42-screen-verify-36-13-a" name="ch42-screen-verify-36-13-a"></a>

![画面42-29b Osaka サイトでの nltest /dsgetdc](../images/captures/VERIFY-42-13-a.png)

**画面42-29b**　Osaka サイトでの nltest /dsgetdc

クライアント端末で `gpupdate /force /target:computer` を実行した後に `nltest /dsgetdc:ad.example.com` を実行すると、[画面42-29b](#ch42-screen-verify-36-13-a)のように `DC` に `DC03` とその IP アドレスが返り、`Dc Site Name` と `Our Site Name` は `Osaka` です。`nltest /dsgetsite` も `Osaka` を返します。

端末のポリシー処理で記録された DC と、現在の SMB 接続先を区別して表示します。

確認するコマンドの例：

```powershell
gpresult /scope computer /r
Get-SmbConnection
```

<a id="ch42-screen-verify-36-13-b" name="ch42-screen-verify-36-13-b"></a>

![画面42-29c gpresult の取得元 DC と SYSVOL の接続先](../images/captures/VERIFY-42-13-b.png)

**画面42-29c**　gpresult の取得元 DC と SYSVOL の接続先

`gpresult /scope computer /r` では `Site Name` が `Osaka`、`Group Policy was applied from` が `RODC01` で、`Get-SmbConnection` で確認した `sysvol` の接続先も `RODC01`（コンピューターアカウント接続）です（[画面42-29c](#ch42-screen-verify-36-13-b)）。GPO の取得元と SYSVOL の接続先は `RODC01` で、`nltest` が返した `DC03` とも、管理側の `DC01` とも違います。DC は呼び出しごとに選ばれるので、グループポリシーが実際に使った DC は、gpresult の `Group Policy was applied from` やイベントの詳細にある DC 名で確かめます。[[5]](#ch42-ref-5) `DC01` で編集した変更は、`Osaka` サイトに複製されるまで端末には届きません。

確認するコマンドの例：

```powershell
nltest /dsgetdc:ad.example.com /force
nltest /dsgetsite
```

<a id="ch42-screen-verify-36-13-d" name="ch42-screen-verify-36-13-d"></a>

![画面42-29d サイトを戻した後の nltest](../images/captures/VERIFY-42-13-d.png)

**画面42-29d**　サイトを戻した後の nltest

サブネットの関連付けを元に戻して `nltest /dsgetdc:ad.example.com /force` で探し直すと、[画面42-29d](#ch42-screen-verify-36-13-d)のように `DC` に `DC01` が返り、`Dc Site Name` と `Our Site Name` は `Default-First-Site-Name` に戻ります。`nltest /dsgetsite` も `Default-First-Site-Name` を返します。

<a id="ch42-gp-diagnosis-235560b" name="ch42-gp-diagnosis-235560b"></a>

#### 4.10.6 典型的な誤診

編集端末の Central Store に障害があって設定名が見えなくても、端末は保存済みの Registry.pol を直接処理するため、Registry.pol の適用自体は継続し得ます。設定名の表示は管理側の ADMX に依存する別の層です。また、管理者が GPT を開けても、端末は SYSTEM のコンテキストでファイルを読むので、取得できるとは限りません。

モデリングは仮定した条件での試算であり実機の結果とは異なるため、実際の WMI 条件・ネットワーク・CSE の成否は実機で確かめる必要があります。GPO を解除した後も、セキュリティ設定やスクリプトによる変更は CSE の除去規則によってそのまま残る場合があります（[4.10.2節](#ch42-gp-diagnosis-7a6743b)）。

再現条件をそろえるには、対象ユーザーと端末、接続サイト、OS と更新、参照 DC、処理の種別、時刻、GPO 世代、WMI 結果を記録してください。単に「gpupdate を何回か実行して直った」という記録では、複製待ち、資格情報更新、次回同期、CSE 再試行のどれが作用したのか区別できません。

<a id="ch42-gp-diagnosis-0c833ad" name="ch42-gp-diagnosis-0c833ad"></a>

#### 4.10.7 機構ごとの成功の基準

レジストリ設定なら GPO に保存された設定の値・型、CSE の結果、端末の値、製品の再読み込みを確かめてください。ユーザー権利なら GPO の一覧、LSA の結果、新しいログオン・サービス動作を調べてください。スクリプトなら割当、本体のバージョン、イベント、実行主体、内部の成否を確認してください。同じ「GPO 更新成功」でも必要な裏付けが違います。

解除試験も同様です。対象一覧から外れたことだけで終えず、管理対象値の除去、上位設定の復帰、持続するセキュリティ設定、スクリプトなどのコードが加えた変更を調べます。適用の成功基準と解除の成功基準を別に定めると、GPO 削除後に残った状態を異常か仕様か判定できます。

<a id="ch42-summary" name="ch42-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 複数のサイト・ドメイン・OU にリンクされた GPO が競合したとき、どの設定が優先されるか | ローカル・サイト・ドメイン・OU（LSDOU）の順に評価され、後の設定が上書きします。子 OU で「未構成」なら上位の値が残り、「無効」なら上書きします。上位の Enforced リンクは Block Inheritance を越えて最後に評価されます。 | [2.2節](#ch42-gpo-selection)、[4.5節](#ch42-observe-gpo-selection)、[4.3.7節](#ch42-observe-enforced-vs-block) |
| ユーザー限定 GPO の Security Filtering から Authenticated Users を外したとき、なぜ適用されなくなることがあるか | MS16-072 以降はユーザー GPO もコンピューターの資格情報で取得するため、端末側に Read 権限がないと GPO を読み取れないからです。Delegation タブで Domain Computers や対象端末グループに Read を与えます。 | [2.3節](#ch42-security-wmi-filtering)、[4.6節](#ch42-observe-security-wmi-filtering)、[4.6.7節](#ch42-observe-computer-secfilter) |
| 特定のコンピューターにログオンしたときだけ、ユーザーの OU とは別のユーザー設定を適用するにはどうするか | コンピューター側でループバック処理を有効にします。Merge は通常のユーザー設定にコンピューター側のユーザー設定を追加し、Replace は通常のユーザー設定を置き換えます。 | [2.4節](#ch42-loopback)、[4.7節](#ch42-observe-loopback) |
| Windows クライアントと Windows Server で、起動・ログオン時の同期処理とキャッシュの既定はどう違うか | クライアントは既定で非同期フォアグラウンド（高速ログオン最適化）かつ GPO キャッシュ有効ですが、Server は既定で同期処理を行い GPO キャッシュは無効です。 | [2.5節](#ch42-processing-triggers)、[4.8節](#ch42-observe-processing-triggers) |
| GPO が適用一覧に含まれているのに、端末の設定や動作が変わらないことがあるのはなぜか | 設定を実際に処理するのは機能ごとの CSE であり、端末に対応する CSE がない場合や、再起動・再ログオンなど機能側の反映条件を満たしていない場合は動作が変わらないからです。 | [2.6節](#ch42-cse-processing)、[4.8節](#ch42-observe-processing-triggers) |
| 編集直後に一部の端末だけで設定が食い違うことがあるのはなぜか | GPC は AD DS 複製、GPT は DFSR で独立に運ばれるため、端末が参照した DC で片方だけが先に更新された組を読む時間帯が生じ得るからです。 | [2.7節](#ch42-gpo-replication)、[3.2.2節](#ch42-gpt-versions-beb40b1)、[4.4節](#ch42-observe-gpt-versions) |
| GPO の取得や適用が失敗したとき、どの順序で原因を切り分けるか | 候補の選択（`gpresult`）、取得通信（LDAP／SMB のエラーと参照 DC）、CSE 処理（`Operational` ログの `ActivityID`）、機能側の反映の順に段階を分けて確かめます。 | [2.8節](#ch42-observations)、[3.3節](#ch42-protocol-boundaries)、[4.10節](#ch42-gp-diagnosis) |

<a id="ch42-related" name="ch42-related"></a>

| 章 | 扱う内容 |
| --- | --- |
| [第41章](41-administrative-delegation.md#ch41-overview) | OU や対象オブジェクトへの権限委任 |
| [第13章](13-sysvol-dfsr.md#ch13-overview) | SYSVOL の DFSR 複製と旧 FRS からの移行 |
| [第43章](43-gpmc.md#ch43-overview) | GPMC の画面操作とバックアップ |
| [第44章](44-gpo-editor.md#ch44-overview) | 編集ツールの仕組み |
| [第45章](45-rsop.md#ch45-overview) | ポリシーの結果セット（RSoP）による結果調査 |
| [第70章](70-troubleshooting-diagnostics.md#ch70-overview) | 症状からの横断切り分け |
| [第56章](56-group-policy-preferences.md#ch56-overview) | Group Policy Preferences の内部挙動と MDM 併用時の境界 |

<a id="ch42-references" name="ch42-references"></a>

## 参考資料

- [1] <a id="ch42-ref-1" name="ch42-ref-1"></a>Microsoft Learn, Group Policy overview for Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-overview
- [2] <a id="ch42-ref-2" name="ch42-ref-2"></a>Microsoft Learn, Group Policy processing。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-processing
- [3] <a id="ch42-ref-3" name="ch42-ref-3"></a>Microsoft Learn, Group Policy Management Console。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-management-console
- [4] <a id="ch42-ref-4" name="ch42-ref-4"></a>Microsoft Learn, Back up, restore, migrate, and copy Group Policy Objects。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-backup-restore
- [5] <a id="ch42-ref-5" name="ch42-ref-5"></a>Microsoft Learn, Applying Group Policy troubleshooting guidance。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/applying-group-policy-troubleshooting-guidance
- [6] <a id="ch42-ref-6" name="ch42-ref-6"></a>Microsoft Learn, How to create and manage the Central Store, KB3087759。https://learn.microsoft.com/en-us/troubleshoot/windows-client/group-policy/create-and-manage-central-store
- [7] <a id="ch42-ref-7" name="ch42-ref-7"></a>Microsoft Learn, Can't apply user Group Policy settings if computer objects don't have GPO Read permissions。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/cannot-apply-user-gpo-when-computer-objects-dont-have-read-permissions
- [8] <a id="ch42-ref-8" name="ch42-ref-8"></a>Microsoft Learn, Group Policy Modeling and Group Policy Results。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-modeling-results
- [9] <a id="ch42-ref-9" name="ch42-ref-9"></a>Microsoft Learn, GroupPolicy コマンド参照、gpresult。
  https://learn.microsoft.com/en-us/powershell/module/grouppolicy/get-gpo?view=windowsserver2025-ps
  https://learn.microsoft.com/en-us/powershell/module/grouppolicy/get-gppermission?view=windowsserver2025-ps
  https://learn.microsoft.com/en-us/powershell/module/grouppolicy/get-gporeport?view=windowsserver2025-ps
  https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/gpresult
- [10] <a id="ch42-ref-10" name="ch42-ref-10"></a>Microsoft Learn, Features removed or no longer developed in Windows Server。https://learn.microsoft.com/en-us/windows-server/get-started/removed-deprecated-features-windows-server-2025
- [11] <a id="ch42-ref-11" name="ch42-ref-11"></a>Microsoft Learn, Configure firewall for AD domains and trusts。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/config-firewall-for-ad-domains-and-trusts
- [12] <a id="ch42-ref-12" name="ch42-ref-12"></a>How Core Group Policy Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc784268(v=ws.10)
- [13] <a id="ch42-ref-13" name="ch42-ref-13"></a>Microsoft Learn, Policy CSP - ADMX_GroupPolicy（設定説明の参照。MDM 配信をドメイン GPO と同一視しない）。
  https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy
  https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy#enablelogonoptimization
  https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy#enablelogonoptimizationonserversku
- [14] <a id="ch42-ref-14" name="ch42-ref-14"></a>Microsoft Open Specifications, MS-GPOL: Domain SOM Search / GPO Search（SOM 一覧と非 Enforced・Enforced 一覧の優先順位）。
  https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpol/6fc6f0fc-c26d-455f-af8f-1856cf5d2a4b
  https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpol/5c7ecdad-469f-4b30-94b3-450b7fff868f
- [15] <a id="ch42-ref-15" name="ch42-ref-15"></a>Microsoft Learn, Group Policy scope。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-scope
- [16] <a id="ch42-ref-16" name="ch42-ref-16"></a>Microsoft Learn, PFNPROCESSGROUPPOLICY callback function (userenv.h)。https://learn.microsoft.com/en-us/windows/win32/api/userenv/nc-userenv-pfnprocessgrouppolicy
- [17] <a id="ch42-ref-17" name="ch42-ref-17"></a>Microsoft Learn, Set-GPRegistryValue。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/set-gpregistryvalue?view=windowsserver2025-ps
- [18] <a id="ch42-ref-18" name="ch42-ref-18"></a>Microsoft Learn, Get-GPInheritance。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/get-gpinheritance?view=windowsserver2025-ps
- [19] <a id="ch42-ref-19" name="ch42-ref-19"></a>Microsoft Learn, ms-WMI-Som class。https://learn.microsoft.com/en-us/windows/win32/adschema/c-mswmi-som
- [20] <a id="ch42-ref-20" name="ch42-ref-20"></a>Microsoft Learn, Policy CSP - ADMX_Logon。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-logon
- [21] <a id="ch42-ref-21" name="ch42-ref-21"></a>Microsoft Learn, Group membership changes don't update over some VPN connections。https://learn.microsoft.com/en-us/troubleshoot/windows-client/group-policy/group-membership-changes-not-updating-over-some-vpn-connections
- [22] <a id="ch42-ref-22" name="ch42-ref-22"></a>Microsoft Learn, Active Directory Domain Services maximum limits and scalability。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/active-directory-domain-services-maximum-limits
- [23] <a id="ch42-ref-23" name="ch42-ref-23"></a>Microsoft Learn, Delegating administration of default containers and OUs。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/delegating-administration-of-default-containers-and-ous
- [24] <a id="ch42-ref-24" name="ch42-ref-24"></a>Microsoft Learn, Event ID 1035 when Win32_Product WMI class is queried in Group Policy WMI filters。https://learn.microsoft.com/en-us/troubleshoot/windows-server/admin-development/windows-installer-reconfigured-all-applications
- [25] <a id="ch42-ref-25" name="ch42-ref-25"></a>Microsoft Open Specifications, [MS-GPSB]: Security Parameters Affecting Behavior of the Protocol。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpsb/63bab776-e9eb-4693-bb3e-2d13aac8802b
- [26] <a id="ch42-ref-26" name="ch42-ref-26"></a>Microsoft Learn, RegisterGPNotification function (userenv.h)。https://learn.microsoft.com/en-us/windows/win32/api/userenv/nf-userenv-registergpnotification
- [27] <a id="ch42-ref-27" name="ch42-ref-27"></a>Microsoft Learn, Group-Policy-Container class。https://learn.microsoft.com/en-us/windows/win32/adschema/c-grouppolicycontainer
- [28] <a id="ch42-ref-28" name="ch42-ref-28"></a>Microsoft Learn, Service overview and network port requirements for Windows。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [29] <a id="ch42-ref-29" name="ch42-ref-29"></a>Microsoft Open Specifications, MS-GPOL: 3.2.5.1.7 WMI Filter Evaluation。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpol/494e3623-391d-40ba-a648-672119a07b5f
- [30] <a id="ch42-ref-30" name="ch42-ref-30"></a>Microsoft Learn, Invoke-GPUpdate。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/invoke-gpupdate?view=windowsserver2025-ps

[前の章：第41章](41-administrative-delegation.md)｜[目次](../README.md#章一覧)｜[次の章：第43章](43-gpmc.md)
