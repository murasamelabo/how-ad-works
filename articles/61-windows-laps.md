# Windows LAPS の仕組み

[前の章：第60章](60-privileged-access.md)｜[目次](../README.md#章一覧)｜[次の章：第62章](62-security-attacks-defense-tier-model.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と現行 Windows クライアントです。Windows Server 2016、2019、2022 の対応条件は、Windows Server 2025 と異なります。

<a id="ch61-key-points" name="ch61-key-points"></a>

**この章のキーポイント**

- [Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（Windows LAPS）は、デバイスごとにローカル管理者や[ディレクトリサービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）のパスワードを生成・更新し、AD または [Microsoft Entra ID](../GLOSSARY.md#term-entra-id) に保存します。同じパスワードの使い回しによる横展開（ラテラルムーブメント）を防ぐ仕組みで、ドメインの特権そのものを守る仕組みではありません。
- AD に暗号化して保存する構成では、期限の管理、属性の読み取り、パスワードの復号に必要な権限は別です。
- 期限を短縮しただけではパスワードの更新は完了せず、管理対象デバイスがポリシーを処理して AD への保存とローカル側の反映を終える必要があります。
- [ドメイン コントローラー](../GLOSSARY.md#term-dc)（DC）の DSRM のパスワードは AD にだけ暗号化して保存でき、全 DC が停止したときは稼働中の AD に問い合わせる通常の手順では取り出せません。

**目次**

- [1. 概要：Windows LAPS とは](#ch61-overview)
  - [1.1 Windows LAPS とは何か](#ch61-overview-laps)
  - [1.2 パスワードをデバイスごとに分けて管理するメリット](#ch61-ov-why-laps)
  - [1.3 全体像](#ch61-ov-flow-laps)
- [2. 基本：Windows LAPS の仕組み](#ch61-basics)
  - [2.1 Windows LAPS の仕組みと対応する環境](#ch61-laps-platform)
  - [2.2 保存先、属性、読取と復号の権限](#ch61-laps-storage-rights)
  - [2.3 更新の順序とポリシー処理](#ch61-laps-rotation)
  - [2.4 DSRM とフォレスト回復](#ch61-dsrm-recovery)
  - [2.5 ディレクトリとの通信・認可と診断](#ch61-laps-rollout-diagnostics)
  - [2.6 状態の確認に使う値とコマンド](#ch61-observations)
- [3. 詳細：更新を補う仕組み、OS とドメインの機能レベルの条件と設定値](#ch61-details)
  - [3.1 更新を補う仕組み](#ch61-laps-rotation-safeguards)
  - [3.2 OS の対応とドメインの機能レベル](#ch61-laps-platform-b28ab24)
  - [3.3 設定値・既定値・上限の一覧](#ch61-settings-limits)
- [4. 実機で確かめる：Windows LAPS の動作と設定による違い](#ch61-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch61-ho-tools)
  - [4.2 LAPS の読み取り・復号権限の変更と結果を確認する](#ch61-observe-laps-storage-rights)
  - [4.3 LAPS のポリシー設定、有効期限の前倒し、認証後アクションによる更新を確認する](#ch61-observe-laps-rotation)
  - [4.4 DC の DSRM バックアップ属性と LAPS/Operational ログを確認する](#ch61-observe-laps-10031-and-expiration)
  - [4.5 LAPS\State レジストリキーと Get-LapsDiagnostics の動作を確認する](#ch61-observe-laps-state-and-diagnostics)
  - [4.6 期限を変更したのに更新されないときの切り分け](#ch61-troubleshoot-no-rotation)
- [まとめ](#ch61-summary)
- [参考資料](#ch61-references)

<a id="ch61-overview" name="ch61-overview"></a>

## 1. 概要：Windows LAPS とは

<a id="ch61-overview-laps" name="ch61-overview-laps"></a>

### 1.1 Windows LAPS とは何か

Windows LAPS は、管理対象デバイスのローカル管理者アカウントと、DC の DSRM アカウントのパスワードを生成・更新・バックアップする、Windows 組み込みの機能です[[1]](#ch61-ref-1)[[2]](#ch61-ref-2)。多くの組織では、展開を簡単にするために、同じローカル管理者のパスワードを多数のデバイスで使ってきました。この状態では、攻撃者は1台のデバイスで奪ったパスワードを使って、ほかのデバイスへ次々に入れます。Windows LAPS は、デバイスごとに異なるパスワードを自動で更新し、この横展開を防ぎます。

Windows LAPS が守るのは、デバイスのローカルにある秘密です。ドメインの特権グループや、DC・仮想化基盤などのコントロール プレーンを直接守る仕組みではありません。ただし、保存したパスワードを読める主体は、そのデバイスにローカル管理者として入れます。DC の DSRM のパスワードを読める主体は DC に入れるので、その読取と復号の権限はコントロール プレーンへの能力として扱います（[第60章 2.1節](60-privileged-access.md#ch60-privileged-control-plane)）。第60章で扱った特権アクセスの保護と組み合わせて使います。

Windows LAPS が保証することと、単体では保証しないことを整理します[[1]](#ch61-ref-1)[[2]](#ch61-ref-2)[[3]](#ch61-ref-3)。

| 保証すること | 単体では保証しないこと |
|---|---|
| デバイスごとに異なるパスワードを維持し、AD に暗号化して保存するときは読み取り権限と復号権限を分けること | 権限回収やパスワード更新の直後に既存のログオン セッションやトークンをすべて即座に無効化すること |
| DSRM パスワードを AD に暗号化保存して手動変更をブロックすること | 全 DC が停止した状態で通常の AD 照会だけで DSRM パスワードを取り出せること |

Windows LAPS は、次の作業で必要になります。

| 作業 | 目的 |
|---|---|
| 運用 | ヘルプデスクやサーバー運用へ最小権限を委任し、ローカル管理者パスワードを安全に払い出す |
| セキュリティ | ローカル管理者のパスワードの使い回しをなくし、1台の侵害からの横展開を防ぐ |
| 回復 | 全 DC 停止や侵害後の[フォレスト回復](../GLOSSARY.md#term-forest-recovery)に備え、DSRM パスワードを安全に保管して取り出せる手順を整える |

<a id="ch61-ov-why-laps" name="ch61-ov-why-laps"></a>

### 1.2 パスワードをデバイスごとに分けて管理するメリット

ローカル管理者のパスワードを長くしても、すべてのデバイスで同じなら、1台の侵害から全台への横展開を許します[[1]](#ch61-ref-1)。パスワードを手作業でデバイスごとに変える方法では、更新と保管の手間が台数に比例して増え、続きません。Windows LAPS は、生成、更新、保存をデバイス自身に任せ、保存したパスワードを誰が読めるかをディレクトリの権限で制御します[[2]](#ch61-ref-2)[[3]](#ch61-ref-3)。

保存先を AD にした構成では、属性を読める主体と平文へ復号できる主体を別に管理できるので、属性の参照の委任と平文の閲覧権を独立して制御できます[[2]](#ch61-ref-2)[[3]](#ch61-ref-3)。

この方式では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
|---|---|---|
| パスワードの使い回し | デバイスごとに異なるパスワードを自動で生成して更新する | 毎時のポリシー処理と有効期限（[2.3節](#ch61-laps-rotation)） |
| 読み取りと復号の権限の分離 | パスワードを払い出す担当を限り、属性を読めるだけでは平文を得られないようにする | 機密属性の読み取り権限と暗号化の復号主体（[2.2節](#ch61-laps-storage-rights)） |
| 利用後や巻き戻し後の古いパスワード | 使われたパスワードや、古い状態へ戻ったデバイスのパスワードを放置しない | 事後認証のリセットと OS の巻き戻しの検出（[2.3節](#ch61-laps-rotation)、[3.1節](#ch61-laps-rotation-safeguards)） |
| DC の DSRM のパスワード | 全 DC 停止やフォレスト回復に備えて、DSRM のパスワードを安全に保管して取り出せるようにする | DSRM のバックアップ（[2.4節](#ch61-dsrm-recovery)） |

<a id="ch61-ov-flow-laps" name="ch61-ov-flow-laps"></a>

### 1.3 全体像

同じパスワードを使い回す場合と、Windows LAPS でデバイスごとに管理する場合の違いを[図61-1](#figure-61-windows-laps-01)に示します。

<a id="figure-61-windows-laps-01" name="figure-61-windows-laps-01"></a>

![図61-1 パスワードの使い回しとデバイスごとの管理](../images/61-windows-laps-01.png)

**図61-1**　パスワードの使い回しとデバイスごとの管理

[図61-1](#figure-61-windows-laps-01)が示す違いは、デバイス1の侵害が全台へ広がるか、デバイス1で止まるかです。パスワードを読める主体と復号できる主体を限っておくことで、保存したパスワード自体が新しい横展開の経路になることも防ぎます。

<a id="ch61-basics" name="ch61-basics"></a>

## 2. 基本：Windows LAPS の仕組み

<a id="ch61-laps-platform" name="ch61-laps-platform"></a>

### 2.1 Windows LAPS の仕組みと対応する環境

Windows LAPS は OS に組み込まれた機能で、前身のレガシ Microsoft LAPS とは、保存形式や対応する OS・機能レベルの条件が異なります。

<a id="ch61-laps-platform-8f69882" name="ch61-laps-platform-8f69882"></a>

#### 2.1.1 Windows LAPS が保護する秘密

Windows LAPS が生成・更新・バックアップするのは、管理対象デバイスの**ローカル管理者アカウントのパスワード**、または DC の**DSRM アカウントのパスワード**です。[[1]](#ch61-ref-1)[[2]](#ch61-ref-2) 対象はデバイスのローカル管理者と DSRM のアカウントのパスワードに限られ、ドメイン ユーザーの資格情報は扱いません。Windows LAPS は、同じローカル管理者のパスワードを多数のデバイスで使い回すことによる横展開（1台の侵害から他のデバイスへ広がること）を減らします（[1.3節](#ch61-ov-flow-laps)の[図61-1](#figure-61-windows-laps-01)）。

デバイスごとに異なる秘密を生成しても、そのデバイスをローカル管理者として制御できる主体は、依然として強い権限を持ちます。LAPS は、侵害された OS 内部のすべての秘密を守る仕組みではありません。パスワードの読取者や、復号を許可された主体（以後「復号主体」）は、そのデバイスの管理者の能力を得ます。そのため、DC 管理用の[特権アクセス ワークステーション](../GLOSSARY.md#term-paw)（PAW）のパスワードを読める主体はコントロール プレーンに、一般端末のパスワードを読める主体は一般端末の範囲に置くというように、パスワードの読取者と復号主体の範囲をコントロール プレーン・ワークロード・一般端末で分けます。分け方はデバイスの重要度に合わせて変えてかまいません（たとえば現場の端末はヘルプデスク、役員のノート PC はより狭い範囲にします）。[[2]](#ch61-ref-2)

LAPS で端末ごとにパスワードを分けても、取得したローカル管理者のパスワードをネットワーク越しに使われる余地は残ります。[グループ ポリシー](../GLOSSARY.md#term-group-policy)のユーザー権利の割り当てで、ローカル アカウントのネットワーク ログオン（`Deny access to this computer from the network`）とリモート デスクトップ ログオン（`Deny log on through Remote Desktop Services`）を拒否すると、これを防げます。[[10]](#ch61-ref-10)[[11]](#ch61-ref-11) この指定には、アカウント名に依存しないよく知られた[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）を使います（[第36章 2.5節](36-security-identifiers.md#ch36-well-known-sids)）。`S-1-5-114`（`NT AUTHORITY\Local account and member of Administrators group`）は、Administrators に属するローカル アカウントだけを対象にします。`S-1-5-113`（`NT AUTHORITY\Local account`）は全ローカル アカウントが対象で、ネットワーク ログオンの拒否に使うと、Administrators に属さない `CLIUSR` を使うフェールオーバー クラスターが動かなくなります。メンバー サーバーのネットワーク ログオンの拒否には `S-1-5-114` を使います。[[10]](#ch61-ref-10)[[11]](#ch61-ref-11) SID で指定すれば、組み込みの `Administrator` を改名した場合でも、自動アカウント管理（Automatic Account Management）でカスタム アカウント名をランダム化した場合でも、拒否が効きます。コンソールからの緊急保守だけを残して、ネットワーク経由の横展開を一貫して遮断できます。

Windows LAPS とレガシ Microsoft LAPS は別の実装です。Windows LAPS は OS に組み込まれ、AD への暗号化保存と履歴、Entra へのバックアップ、DSRM などを提供します。レガシ Microsoft LAPS は `ms-Mcs-AdmPwd` 属性に平文で保存し、レガシ エミュレーション モードも移行用の互換動作として AD に平文でしか保存しないため、暗号化も履歴も使えません。新機能がレガシ属性へ自動で付くわけではありません。[[1]](#ch61-ref-1)

<a id="ch61-laps-platform-8e1295f" name="ch61-laps-platform-8e1295f"></a>

#### 2.1.2 レガシ LAPS と組み込みエミュレーション

**レガシ Microsoft LAPS 製品は Windows 11 23H2 以降で非推奨（deprecated）となり、新しい OS ではレガシ MSI パッケージのインストールがブロックされます[[1]](#ch61-ref-1)。** レガシ製品への新しいコード変更は行われず、Windows 11 23H2 より前の対応 OS では、その OS の通常のサポート終了まで引き続きサポートされます[[1]](#ch61-ref-1)。Server 2025や新しい Windows にレガシ MSI と[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）を導入する方式は、新規導入には使いません。Windows LAPS 本体は、別のダウンロードや MSI を必要としない、OS 組み込みの機能です。

一方、Windows LAPS の**組み込みレガシ エミュレーション モード**は、別の互換機能として残ります。条件は、対象デバイスにレガシ CSE が**入っていない**こと、ネイティブの Windows LAPS ポリシーが適用されていないことなどです。レガシ CSE と Windows LAPS が同じローカル アカウントを同時に管理する構成は非対応です。ネイティブの Windows LAPS ポリシーが存在すれば、構成サービス プロバイダー（CSP）、グループ ポリシー、レジストリの直接変更のどの経路で適用されていても、レガシ ポリシーより優先します[[5]](#ch61-ref-5)。 レガシ MSI のインストールがブロックされるのはレガシ製品の話で、組み込みのエミュレーション モードは残ります。新しい OS にレガシ CSE を入れると、Windows LAPS はそちらに任せてエミュレーションを無効にするので、エミュレーションを使うときはレガシ CSE を入れません。[[1]](#ch61-ref-1) どの実装がパスワードを管理するかの判定順序を[図61-2](#figure-61-windows-laps-02)に示します。

<a id="figure-61-windows-laps-02" name="figure-61-windows-laps-02"></a>

![図61-2 どの実装がパスワードを管理するか](../images/61-windows-laps-02.png)

**図61-2**　どの実装がパスワードを管理するか

[図61-2](#figure-61-windows-laps-02)のとおり、管理主体はネイティブのポリシーとレガシ CSE の有無の二段階で決まります。ネイティブの Windows LAPS ポリシーがあれば、CSP、[グループ ポリシー オブジェクト](../GLOSSARY.md#term-gpo)（GPO）、レジストリのどの経路で適用されていてもネイティブが優先します。ネイティブのポリシーがない場合はレガシ CSE の有無で分岐し、入っていればレガシに任せてエミュレーションは無効になり、入っていなければエミュレーションが動いてレガシのポリシーに従って AD へ平文で保存します。

エミュレーションは、既存のレガシのスキーマ、[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）、ポリシーを前提とし、AD へ平文形式で互換的に保存します。ネイティブの AD での暗号化と履歴、Entra へのバックアップ、DC の DSRM 管理は、レガシ ポリシーでは使えません。Windows LAPS のスキーマ更新（`Update-LapsADSchema`）はレガシのスキーマを追加しないので、レガシのスキーマには `Update-AdmPwdADSchema` が要ります。レガシの GPO の定義ファイルと ACL の管理も、Windows LAPS は提供しません。さらに DC では、Windows LAPS は常にレガシのポリシーを無視します。組み込みのコンポーネントが存在することと、レガシの管理基盤が準備できていることは別です。移行では最終的にネイティブ ポリシーとネイティブの属性・権限へ移し、管理対象アカウントを二重に制御しないようにします。[[5]](#ch61-ref-5)

さらに詳しく：[3.2 OS の対応とドメインの機能レベル](#ch61-laps-platform-b28ab24)

<a id="ch61-laps-storage-rights" name="ch61-laps-storage-rights"></a>

### 2.2 保存先、属性、読取と復号の権限

Windows LAPS が生成したパスワードは、デバイスの参加状態に応じた1つの保存先へ送られます。AD 保存では、その秘密がコンピューター オブジェクトの属性になるので、だれが属性を読めて、だれが復号できるかが保護の中心になります。

<a id="ch61-laps-storage-rights-99c27cb" name="ch61-laps-storage-rights-99c27cb"></a>

#### 2.2.1 AD と Entra の保存先

管理者はデバイスの参加状態（join state）に応じて保存先をポリシーで指定します。AD のみに参加したデバイスは AD、Entra のみに参加したデバイスは Entra、ハイブリッド参加のデバイスはどちらかを選べます。**1つの LAPS ポリシーで両方へ同時にバックアップはできません**。Entra に職場参加（workplace-joined）しただけのデバイスには、Windows LAPS は対応していません。[[1]](#ch61-ref-1) 参加状態ごとに選べる保存先を[図61-3](#figure-61-windows-laps-03)に示します。

<a id="figure-61-windows-laps-03" name="figure-61-windows-laps-03"></a>

![図61-3 LAPS の保存先の二者択一](../images/61-windows-laps-03.png)

**図61-3**　LAPS の保存先の二者択一

[図61-3](#figure-61-windows-laps-03)が示すように、AD に参加したデバイスは AD のコンピューター オブジェクト、Entra に参加したデバイスは Entra のデバイス オブジェクトへパスワードを保存します。ハイブリッド参加のデバイスだけがどちらか一方を選べますが、保存先はデバイスが直接書き込む 1か所だけであり、2つのディレクトリの間で複製されることはありません。閲覧の制御も保存先に応じて分かれ、AD では ACL、Entra ID ではロールベース アクセス制御（RBAC、Entra RBAC）で管理します（DSRM パスワードの保存先は AD に限られます）。また、AD から Entra へ通常のユーザー同期でパスワードが複製される仕組みもありません。

AD と Entra では、格納場所、閲覧制御、期限の扱いが次のように違います。

|比較|Windows Server [AD DS](../GLOSSARY.md#term-ad-ds)|Microsoft Entra ID|
|---|---|---|
|保存オブジェクト|コンピューター オブジェクトの LAPS 属性|デバイス オブジェクトのローカル管理者の資格情報|
|デバイスの認証|AD のコンピューター ID|Entra のデバイス ID|
|閲覧制御|AD の ACL、機密属性、暗号化時の復号主体|Entra RBAC と対応する API／ポータル。既定で平文を取得できるのは Global Administrator、Cloud Device Administrator、Intune Administrator のロール[[2]](#ch61-ref-2)|
|期限確認|デバイスが AD の有効期限を定期的に問い合わせる|デバイスがローカルに置いた期限を使う|
|スキーマ準備|Windows LAPS の属性と、SELF・読取・期限の権限が必要|Entra だけへ保存するなら [AD のスキーマ](../GLOSSARY.md#term-schema)拡張は不要|
|DSRM|対応 DC で暗号化した AD 保存のみ|非対応|
|履歴|AD の暗号化履歴の機能|使えない（履歴のサイズの設定は AD に保存するときだけ適用される）[[6]](#ch61-ref-6)|

<a id="ch61-laps-storage-rights-9f93ed5" name="ch61-laps-storage-rights-9f93ed5"></a>

#### 2.2.2 AD 属性と LAPS の権限

AD 保存では、管理対象デバイスに、自分のコンピューター オブジェクトへ LAPS 属性を書き込む権限（SELF 権）を与えます。この設定には `Set-LapsADComputerSelfPermission`、`Set-LapsADReadPasswordPermission`、`Set-LapsADResetPasswordPermission` の各コマンドがあり、いずれも[組織単位](../GLOSSARY.md#term-ou)（OU）に継承される許可を設定します。読取者にはパスワード関連属性を読む権限を、期限管理者には有効期限を読み書きする権限を与え、暗号化する場合は復号主体としての能力を設計します。Domain Admins は、取得と有効期限の権限を既定で持ちますが、取得の権限は復号の権限を意味しません。[[3]](#ch61-ref-3) これらの権限は、1つの「LAPS 管理者」にまとめて全ドメインへ与えず、役割ごとに分けて与えます。有効期限の権限は「重要だが破壊的ではない」（攻撃者は更新を頻繁に起こせる）のに対し、読み取りと復号の権限は重要で監視が要ります[[2]](#ch61-ref-2)。読み取りと復号の権限は、守る端末の重要度に合わせたグループに与えます。コントロール プレーンの端末では、[Tier 0](../GLOSSARY.md#term-tier-model) として扱うグループ（既定では Domain Admins。分けて指定する場合は Tier 0 として保護する専用のグループ）に限ります。期限管理、属性読取、復号の 3つの能力と、それぞれが関わる属性の関係を[図61-4](#figure-61-windows-laps-04)に示します。

<a id="figure-61-windows-laps-04" name="figure-61-windows-laps-04"></a>

![図61-4 期限管理、属性読取、復号の別能力](../images/61-windows-laps-04.png)

**図61-4**　期限管理、属性読取、復号の別能力

[図61-4](#figure-61-windows-laps-04)が表すのは、期限管理・属性読取・復号が互いに独立した3つの能力であり、同じ主体にまとめる前提ではないという点です。期限管理者は有効期限の属性を書き、デバイスはその期限を参照して次の処理で更新を判断します。属性の読取者は暗号化されたペイロードを読んで暗号文を得られますが、平文を取り出せるのは暗号化時に指定された単一の SID 主体（復号主体）が復号したときだけです。つまり、平文のパスワードを得るには読取と復号の両方の能力が必要です。

Windows LAPS がコンピューター オブジェクトに使う主な属性と、暗号化に関わるポリシーの意味は次のとおりです。

|分類|代表属性・ポリシー|意味|
|---|---|---|
|非暗号化パスワード|msLAPS-Password|秘密が属性内で平文形式。機密属性と ACL で保護|
|有効期限|msLAPS-PasswordExpirationTime|次の更新の判定に使う期限|
|暗号化パスワード|msLAPS-EncryptedPassword|デバイスが暗号化したペイロード|
|暗号化履歴|msLAPS-EncryptedPasswordHistory|過去の暗号化パスワード。残す上限を設計する（既定は0 [[6]](#ch61-ref-6)）|
|DSRM|msLAPS-EncryptedDSRMPassword など|DC の回復用の秘密を暗号化して AD 保存|
|2025のロールバック バージョン|msLAPS-CurrentPasswordVersion|ローカルと AD の保存世代の不一致を検出|
|復号主体ポリシー|ADPasswordEncryptionPrincipal|暗号化時点の単一の SID 主体|

スキーマでは、平文、暗号化、履歴、DSRM の属性が別に定義されます。`msLAPS-CurrentPasswordVersion` は Windows Server 2025 の[フォレスト](../GLOSSARY.md#term-forest) スキーマの属性で、最初の 2025 の [DC の昇格](../GLOSSARY.md#term-dc-promotion)で入り、`Update-LapsADSchema` では入りません[[2]](#ch61-ref-2)（[3.1.2節](#ch61-laps-rotation-safeguards-8e0596f)）。また、`Set-LapsADAuditing` で管理対象 OU に[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）を構成し、DC の監査ポリシーで `Directory Service Access` を有効にすると、LAPS パスワード属性が読み取られた際に DC の Security ログへイベント `4662` を記録できます（監査イベントの見方は[第67章 2.5節](67-security-audit-logs.md#ch67-ds-access-changes)）。

機密属性（confidential 属性）を読むには、通常の Read Property に加えて、その属性かプロパティ セットへの CONTROL_ACCESS が要ります。すべての拡張権限（All Extended Rights）やフル コントロールを持つ主体は、この条件を満たします[[8]](#ch61-ref-8)（機密属性の検索条件は[第17章 2.8.2節](17-directory-search.md#ch17-search-visibility-5317d18)）。Windows LAPS のパスワード属性はすべて機密属性なので、OU にすべての拡張権限を持つ主体がいると、意図した読取者でなくてもパスワードの属性を読めます。[[3]](#ch61-ref-3) `Find-LapsADExtendedRights` は、その棚卸しを助けるコマンドです。[[3]](#ch61-ref-3) スキーマを拡張して属性を追加しても、OU にすでにある広い委任（[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE））は自動的には最小化されません。

暗号化を使う場合、**ペイロードを読み出せることと、復号できることは別**です。[[3]](#ch61-ref-3) 読取の ACL だけを追加しても、ADPasswordEncryptionPrincipal に対応する復号の能力がなければ、平文は得られません。反対に、復号主体だけを定めても、対象属性の読み取り権限とディレクトリへの到達がなければ、暗号文を読み出せません。そのため、2つの層を分けて試します。読み取り権限だけの主体で `Unauthorized` になり、復号主体で `Success` になることを確かめます（[4.2.2節](#ch61-screen-verify-52-07-a-section)の[画面61-7a](#ch61-screen-verify-52-07-a)〜[画面61-7d](#ch61-screen-verify-52-07-d)）。

実機で確かめる：[4.2.1 拡張権限を持つ主体：既定の状態、ヘルプデスク用のグループに与えた後、取り除いた後](#ch61-screen-verify-52-06-a-section)

<a id="ch61-laps-storage-rights-3875786" name="ch61-laps-storage-rights-3875786"></a>

#### 2.2.3 パスワードの暗号化と復号する主体

AD でのパスワード暗号化には[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）2016以上が必要です。デバイスは、CNG DPAPI（Cryptography API: Next Generation の Data Protection API）でペイロードを暗号化してから、ディレクトリへ送ります。CNG DPAPI は、内部でキー配布サービス（KDS）のルートキーの仕組みを使います。暗号化には AES-256を使い、暗号化の対象は単一の AD の[セキュリティ プリンシパル](../GLOSSARY.md#term-security-principal)です。[[2]](#ch61-ref-2) CNG DPAPI は複数の主体への暗号化に対応しますが、暗号化したデータが大きくなるので、Windows LAPS は単一の主体だけに対応しています。[[2]](#ch61-ref-2) 複数のロールに復号させたいときは、関係する主体をメンバーにした専用のグループを作り、そのグループを復号主体に指定します。このグループは、守る端末の重要度に合わせて分けます。コントロール プレーンの端末（DC 管理用 PAW など）の復号主体は Tier 0 として保護するグループに限り、メンバーシップと管理者をコントロール プレーンと同等の境界で守ります。

ADPasswordEncryptionPrincipal が未設定なら、管理対象デバイスのドメインの Domain Admins が既定の復号主体になります。[[2]](#ch61-ref-2)[[6]](#ch61-ref-6) 設定する場合、デバイスは暗号化の前に、その主体が名前か SID として解決できるかを確かめます。`ADPasswordEncryptionPrincipal` に解決できない無効な名前を指定すると、イベント `10035` が記録されてポリシーの処理が失敗し、パスワードはバックアップされないと、グループ ポリシー設定の資料とトラブルシューティングの資料に書かれています。一方、LAPS CSP の資料には、指定した主体が無効な場合は `Domain Admins` にフォールバックするという、異なる記述があります。導入経路ごとの挙動は、実機のイベントで確かめます。[[6]](#ch61-ref-6)[[7]](#ch61-ref-7)[[9]](#ch61-ref-9) ADPasswordEncryptionEnabled の既定値は True です。[[6]](#ch61-ref-6)

復号主体は、暗号化した後に変更できません。[[2]](#ch61-ref-2) したがって、ポリシーで主体を変えても、適用されるのは次の更新で作られる新しいペイロードからです。それまでの暗号文と履歴の古いペイロードは、暗号化した時点の主体でしか復号できません。ポリシーで復号主体を変えた前後の暗号文と、復号できる主体の対応を[図61-5](#figure-61-windows-laps-05)に示します。

<a id="figure-61-windows-laps-05" name="figure-61-windows-laps-05"></a>

![図61-5 復号主体は暗号化した時点で決まる](../images/61-windows-laps-05.png)

**図61-5**　復号主体は暗号化した時点で決まる

[図61-5](#figure-61-windows-laps-05)から読み取れるように、各暗号文の復号主体は暗号化された時点で固定されます。ポリシー変更前に作られた暗号文を復号できるのは、元の復号主体である Domain Admins のメンバーだけです。反対に変更後の更新で作られた暗号文は、読み取り権限を既定で持つ Domain Admins のメンバーであっても、新しい復号主体である LAPS-Decryptors に入っていなければ復号できません。[画面61-7a](#ch61-screen-verify-52-07-a)〜[画面61-7d](#ch61-screen-verify-52-07-d)は復号主体を変える前の状態、[画面61-7e](#ch61-screen-verify-52-07-e)〜[画面61-7h](#ch61-screen-verify-52-07-h)は変えた後の状態です。

読み取り権限（暗号文を取得できる）と復号（平文を得られる）が別の層であることは、[画面61-7d](#ch61-screen-verify-52-07-d)と[画面61-7g](#ch61-screen-verify-52-07-g)のように、読み取り権限があっても復号主体でなければ `Unauthorized` になることから確認できます。

暗号化は、AD を制御できる最上位の管理者に対して秘密を完全に隔離する仕組みではありません。復号主体はグループで指定するので、そのグループの所属を変えられる者や、ADPasswordEncryptionPrincipal のポリシーを変えられる者は、次の更新からの復号主体を左右できます。DC を制御できる者は、ディレクトリ全体を制御できます。したがって、暗号化とは別に、DC、グループのメンバーシップ、デバイス、ポリシー、属性のクエリ範囲、復号主体、GPO の管理、バックアップの閲覧・復元を、同じコントロール プレーンとして守ります。

履歴は、暗号化を有効にした場合の AD 機能で、平文での AD 保存では同じ履歴を使えません。[[2]](#ch61-ref-2) 新しいパスワードを更新する際、デバイスは現在の暗号化パスワードを読み、履歴へ移して、上限に従って古いものを整理します。履歴は暗号文のまま移すので、デバイスが復号する必要はありません。そのため、現在のペイロードを読むための SELF の権限は要りますが、自分自身を含め、どのデバイスにも復号の権限を与えないことを推奨します。[[2]](#ch61-ref-2)

さらに詳しく：[3.1 更新を補う仕組み](#ch61-laps-rotation-safeguards)、[3.2 OS の対応とドメインの機能レベル](#ch61-laps-platform-b28ab24)、[3.3 設定値・既定値・上限の一覧](#ch61-settings-limits)

実機で確かめる：[4.2.2 LAPS の読み取り権限を与えた後の拡張権限の保持者](#ch61-screen-verify-52-07-a-section)、[4.2.3 復号主体と履歴の設定がパスワード更新後に現れる結果](#ch61-screen-verify-52-07-e-section)

<a id="ch61-screen-verify-52-05-section" name="ch61-screen-verify-52-05-section"></a>

#### 2.2.4 LAPS 属性の定義とコンピューター オブジェクトの保存状態の表示

スキーマの `msLAPS-*` 属性一覧と、メンバー サーバー（`srv01`）のコンピューター オブジェクト上の暗号化保存状態は、DC（`dc01`）の管理者 PowerShell で次のように表示できます。

```powershell
Import-Module ActiveDirectory; $s = (Get-ADRootDSE).schemaNamingContext
Get-ADObject -SearchBase $s -LDAPFilter '(lDAPDisplayName=msLAPS-*)' -Properties lDAPDisplayName | Sort-Object lDAPDisplayName | Select-Object lDAPDisplayName
$p = 'msLAPS-PasswordExpirationTime','msLAPS-EncryptedPassword'; $c = Get-ADComputer srv01 -Properties $p
[pscustomobject]@{ Name = $c.Name; Expires = [DateTime]::FromFileTime($c.'msLAPS-PasswordExpirationTime'); EncryptedBytes = $c.'msLAPS-EncryptedPassword'.Length }
```

<a id="ch61-screen-verify-52-05" name="ch61-screen-verify-52-05"></a>

![画面61-1 LAPS 属性の定義と、コンピューター オブジェクトの保存状態](../images/captures/VERIFY-60-05.png)

**画面61-1**　LAPS 属性の定義と、コンピューター オブジェクトの保存状態

DC の PowerShell で、スキーマ [NC](../GLOSSARY.md#term-nc)（スキーマ ネーミング コンテキスト）の `msLAPS-*` 属性の定義と、メンバー サーバーのコンピューター オブジェクトの LAPS の状態を確認すると、[画面61-1](#ch61-screen-verify-52-05)のようになります。`Get-ADObject` でスキーマを `(lDAPDisplayName=msLAPS-*)` で検索した一覧は次の 7件です。`msLAPS-CurrentPasswordVersion`、`msLAPS-EncryptedDSRMPassword`、`msLAPS-EncryptedDSRMPasswordHistory`、`msLAPS-EncryptedPassword`、`msLAPS-EncryptedPasswordHistory`、`msLAPS-Password`、`msLAPS-PasswordExpirationTime`。メンバー サーバーの1行は、`Name` が `SRV01`、`Expires`（`msLAPS-PasswordExpirationTime` を日時に変換した値）が 2026/12/10 11:35:01、`EncryptedBytes`（`msLAPS-EncryptedPassword` の長さ）が 1311 です。コンピューター オブジェクトに保存されているのは 1,311バイトの暗号文と有効期限であり、属性を読めたとしても平文のパスワードはそのままでは得られません。

<a id="ch61-observe-laps-ace" name="ch61-observe-laps-ace"></a>

#### 2.2.5 LAPS 属性の schemaIDGUID とコンピューター ACL の対応の表示

スキーマの `msLAPS-*` 属性の `schemaIDGUID` と、対象コンピューター オブジェクトの ACL に継承された `SELF` の LAPS 関連 ACE は、次のコマンドで対応付けて表示できます。

```powershell
$sch = (Get-ADRootDSE).schemaNamingContext
$lapsAttrs = Get-ADObject -SearchBase $sch -LDAPFilter '(lDAPDisplayName=msLAPS-*)' -Properties lDAPDisplayName,schemaIDGUID | ForEach-Object { [pscustomobject]@{ Attr=$_.lDAPDisplayName; Guid=([guid]$_.schemaIDGUID).ToString() } }
$guidMap = @{}; $lapsAttrs | ForEach-Object { $guidMap[$_.Guid] = $_.Attr }
$lapsAttrs | Select-Object -First 6 | Format-Table -AutoSize
(Get-Acl "AD:$((Get-ADComputer client02).DistinguishedName)").Access | Where-Object { $guidMap.ContainsKey($_.ObjectType.ToString()) } | Select-Object IdentityReference,ActiveDirectoryRights,@{n='LapsAttr';e={$guidMap[$_.ObjectType.ToString()]}},IsInherited | Format-Table -AutoSize
```

<a id="ch61-screen-verify-52-10" name="ch61-screen-verify-52-10"></a>

![画面61-2 msLAPS-* 属性の schemaIDGUID とコンピューター ACL 上の SELF 権限 ACE](../images/captures/VERIFY-60-10.png)

**画面61-2**　msLAPS-* 属性の schemaIDGUID とコンピューター ACL 上の SELF 権限 ACE

[画面61-2](#ch61-screen-verify-52-10)の上段には各 `msLAPS-*` 属性の `lDAPDisplayName` と `schemaIDGUID` が並び、下段には対象クライアント（`client02`）の ACL のうち個別属性の `schemaIDGUID` に一致する ACE が抽出されています。上位 OU から継承（`IsInherited : True`）された `NT AUTHORITY\SELF` の `WriteProperty`（`msLAPS-Password`）と `ReadProperty, WriteProperty`（`msLAPS-PasswordExpirationTime`）が確認できます。なお、`msLAPS-EncryptedPassword` などの暗号化・世代管理の 5 属性はプロパティ セット `ms-LAPS-Encrypted-Password-Attributes`（グローバル一意識別子（GUID） `f3531ec6-6330-4f8e-8d39-7a671fbac605`）に束ねられており、`Set-LapsADComputerSelfPermission` はこのプロパティ セット GUID に対して `NT AUTHORITY\SELF` の `ReadProperty, WriteProperty` を付与します[[12]](#ch61-ref-12)。暗号化属性分の ACE も同じ一覧に出すには、上の `$guidMap` に `$guidMap['f3531ec6-6330-4f8e-8d39-7a671fbac605'] = 'ms-LAPS-Encrypted-Password-Attributes'` を加えて照合します。

<a id="ch61-laps-rotation" name="ch61-laps-rotation"></a>

### 2.3 更新の順序とポリシー処理

Windows LAPS は、内部のバックグラウンド タスクで**毎時**、有効なポリシーを処理します。この処理は内部のバックグラウンド タスクで動くため、タスク スケジューラには現れず、周期も変えられません。レガシ LAPS は GPO の CSE として GPO の更新周期で動きましたが、Windows LAPS は CSE ではないので、周期は1時間に固定で、GPO の更新間隔を変えても変わりません。一方、GPO の変更通知には反応し、手動では、`gpupdate.exe /target:computer /force`、または対象を絞れて推奨される `Invoke-LapsPolicyProcessing` で、処理を前倒しできます。[[2]](#ch61-ref-2)

グループ ポリシーの設定は `HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\LAPS` に配られます。Windows LAPS は、CSP・グループ ポリシーなどのポリシー ルート キーを優先順に調べ、設定が1つでもある最初のルートだけを有効なポリシーとして使い、そのルートに書かれていない設定は既定値にします。[[6]](#ch61-ref-6) たとえば `BackupDirectory` が `2`（AD への保存）、`PasswordAgeDays` が `30`、`ADPasswordEncryptionEnabled` が `1` であれば、パスワード長などの未構成項目には既定値（長さ14など）が使われます。[[3]](#ch61-ref-3)[[6]](#ch61-ref-6) `Microsoft-Windows-LAPS/Operational` ログには、毎時の処理開始・完了として `10003` と `10004` が記録され、`Invoke-LapsPolicyProcessing` による手動要求では `10053`（管理者要求による処理）、`10055`（使用した DC 名）、およびまだ期限内であれば `10016`（現時点では更新不要）が記録されます。

処理の流れは[図61-6](#figure-61-windows-laps-06)のとおりです。まずポリシーと保存先を決め、管理対象アカウントを特定します。続いて有効期限と条件を確かめたうえで、ポリシーに適合するランダムなパスワードを生成・検証し、ディレクトリへパスワードと PasswordAgeDays から計算した有効期限を書き込みます。最後にローカルの管理対象パスワードを更新し、その結果を記録します[[2]](#ch61-ref-2)。

<a id="figure-61-windows-laps-06" name="figure-61-windows-laps-06"></a>

![図61-6 パスワード更新の処理の流れと確かめる記録](../images/61-windows-laps-06.png)

**図61-6**　パスワード更新の処理の流れと確かめる記録

[図61-6](#figure-61-windows-laps-06)のように、管理対象デバイスはポリシーと対象アカウントを確認したうえで新しいパスワードを生成し、まずディレクトリ（AD）へパスワードと有効期限を書き込んで成功の応答を受け取ってから、ローカル アカウントを更新します。有効期限を書き換えただけではパスワードの更新は完了しません。更新が完了したかどうかは、AD の `PasswordUpdateTime`、ローカルの `PasswordLastSet`、イベント 10018 と 10020 で確かめます（[4.3.2節](#ch61-screen-verify-52-09-a-section)の[画面61-9a](#ch61-screen-verify-52-09-c)）。

AD では、デバイスがディレクトリの有効期限を問い合わせるため、期限管理者が `Set-LapsADPasswordExpirationTime` で期限を現在時刻に早めると（`Status` が `PasswordReset` になります）、次のポリシー処理（または `Invoke-LapsPolicyProcessing`）で更新が起きます。[[2]](#ch61-ref-2)[[3]](#ch61-ref-3) Entra では、デバイスはクラウドの期限を問い合わせず、ローカルに保存した期限を使います。[[2]](#ch61-ref-2) したがって、AD の期限属性を変更して更新させる方法は、Entra では使えません。期限より前に更新させる手段は、`Reset-LapsPassword`、CSP の ResetPassword、ディレクトリの有効期限の変更（AD のみ）、管理対象アカウントで認証したときの更新です。[[2]](#ch61-ref-2) 認証に使われたパスワードは、認証を検出して猶予（既定は24時間）の後に更新します。デバイスが古い状態へ巻き戻されたときは、AD とローカルの世代を表す GUID を処理周期ごとに比べて検出し、すぐに更新します（[3.1節](#ch61-laps-rotation-safeguards)）。

管理対象は、組み込みのローカル管理者を[相対識別子](../GLOSSARY.md#term-rid)（RID）の末尾 `-500` で識別する場合と、指定したカスタム アカウントの場合があります。組み込みのローカル管理者はロケールで名前が変わるため RID で識別します。従来の手動モードでは Windows LAPS がカスタム アカウントを作成しないため、事前にアカウントを作成しておく必要があります[[3]](#ch61-ref-3)。一方、Windows 11 24H2／Windows Server 2025 以降の自動アカウント管理（Automatic Account Management）を使うと、アカウントの作成、名前の設定、有効・無効の切り替え、名前のランダム化まで LAPS 側で行えます[[1]](#ch61-ref-1)。アカウントの自動作成は、自動アカウント管理に限られます。LAPS を有効にしただけでは、アカウントは有効になりません。

さらに詳しく：[3.1 更新を補う仕組み](#ch61-laps-rotation-safeguards)、[3.2 OS の対応とドメインの機能レベル](#ch61-laps-platform-b28ab24)、[3.3 設定値・既定値・上限の一覧](#ch61-settings-limits)

実機で確かめる：[4.3 LAPS のポリシー設定、有効期限の前倒し、認証後アクションによる更新を確認する](#ch61-observe-laps-rotation)

<a id="ch61-observe-laps-policy-10021" name="ch61-observe-laps-policy-10021"></a>
<a id="ch61-observe-laps-policy-and-operational-log" name="ch61-observe-laps-policy-and-operational-log"></a>

#### 2.3.1 LAPS ポリシーのレジストリ構成と Operational ログの定期記録の表示

管理対象サーバーで実際に有効になっている LAPS ポリシーの中身は、毎時のバックグラウンド処理開始時に `Microsoft-Windows-LAPS/Operational` ログのイベント **`10021`** へ記録されます。

イベント ビューアー（`eventvwr.msc`）で **Applications and Services Logs**（アプリケーションとサービス ログ）→ **Microsoft** → **Windows** → **LAPS** → **Operational** を開きます。続いて、右ペインの **Filter Current Log...**（現在のログをフィルター）でイベント ID に **`10021`** を指定します。

<a id="ch61-screen-verify-52-12" name="ch61-screen-verify-52-12"></a>
<a id="ch61-screen-verify-52-11" name="ch61-screen-verify-52-11"></a>

![画面61-3 イベントビューアーで見たメンバー サーバーの LAPS/Operational ログ（イベント 10021）](../images/captures/VERIFY-60-11.png)

**画面61-3**　イベントビューアーで見たメンバー サーバーの LAPS/Operational ログ（イベント 10021）

[画面61-3](#ch61-screen-verify-52-11)に記録されたイベント `10021` の内容は、次の表のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Microsoft-Windows-LAPS/Operational` | Windows LAPS の運用ログ |
| ソース / イベント ID | `LAPS`（プロバイダー名 `Microsoft-Windows-LAPS`） / **`10021`** | 毎時の処理開始時に現在有効な LAPS ポリシー一覧を書き出すイベント |
| レベル / 記録タイミング | `Information` / 1時間ごとのバックグラウンド処理サイクルごと（画面では `2026/11/27 13:19:53`） | GPO 更新間隔とは無関係に内部タイマーで毎時記録される |
| `Policy source` / `Backup directory` | `GPO` / `Active Directory` | グループ ポリシー由来の設定で AD へバックアップしている |
| `Password age in days` / `complexity` / `length` | `30` / `4` / `20` | 30日周期・複雑さレベル 4・20文字で生成する構成 |
| `Password encryption enabled` / `target principal` | `1` / 空欄（既定は `Domain Admins`） | AD 暗号化保存がオン。空欄のときはドメインの `Domain Admins` が復号主体になる |
| `Backup DSRM password on domain controllers` | メンバー サーバーでは `0`（DC 向け GPO 有効時は DC 側で `1`） | DC で DSRM バックアップをオンにしているかを見分ける項目 |

あわせてレジストリ側でネイティブ LAPS キーとレガシ `AdmPwd` キーの競合がないかを確かめるときは、次のコマンドを補助的に使います。

```powershell
# ネイティブ LAPS キーとレガシ AdmPwd キーの確認（レガシ側が空なら二重制御なし）
foreach ($p in 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\LAPS','HKLM:\SOFTWARE\Policies\Microsoft Services\AdmPwd') {
    $v = Get-ItemProperty $p -ErrorAction SilentlyContinue
    "=== $p ==="
    if ($v) { $v | Select-Object * -ExcludeProperty PS* | Format-List } else { '(not configured)' }
}
```

<a id="ch61-observe-local-users-for-laps-aam" name="ch61-observe-local-users-for-laps-aam"></a>

#### 2.3.2 メンバー サーバーのローカル ユーザー一覧と PasswordLastSet の表示

手動モードと自動アカウント管理（Automatic Account Management）のどちらが働いているかは、メンバー サーバーのローカル ユーザー一覧と `PasswordLastSet` に現れます。

```powershell
Get-LocalUser | Select-Object Name,Enabled,PasswordLastSet | Format-Table -AutoSize
```

<a id="ch61-screen-verify-52-18" name="ch61-screen-verify-52-18"></a>

![画面61-4 メンバー サーバーの Get-LocalUser 一覧（Name・Enabled・PasswordLastSet）](../images/captures/VERIFY-60-18.png)

**画面61-4**　メンバー サーバーの Get-LocalUser 一覧（Name・Enabled・PasswordLastSet）

[画面61-4](#ch61-screen-verify-52-18)では、組み込みの `Administrator` のみが `Enabled : True` かつ直近の `PasswordLastSet`（`2026/11/15 20:27:09`）を持ち、`DefaultAccount`、`Guest`、`WDAGUtilityAccount` はすべて `Enabled : False` になっています。手動モードで組み込み RID `-500` を管理している場合はこの `Administrator` 行の `PasswordLastSet` がパスワード更新のたびに書き換わり、自動アカウント管理で専用管理アカウントの自動作成・組み込みアカウント無効化を構成した場合は新しいローカル アカウントの追加と `Administrator` の `False` 化がこの一覧に現れます。

<a id="ch61-dsrm-recovery" name="ch61-dsrm-recovery"></a>

### 2.4 DSRM とフォレスト回復

Windows LAPS は、対応する DC の DSRM パスワードを**暗号化して AD へだけ**バックアップできます。Entra への DSRM のバックアップには対応しません。[[2]](#ch61-ref-2)[[3]](#ch61-ref-3) DFL 2016 以上、対応する DC OS、暗号化の有効化に加えて、`ADBackupDSRMPassword` の有効化が必要です。DSRM では `ADPasswordEncryptionPrincipal` の指定は使われず、復号主体は DC のドメインの Domain Admins になります[[6]](#ch61-ref-6)。一般端末向けに復号主体を設定しても、DSRM のパスワードの復号主体は変わりません。DSRM の読取の委任は、一般端末のヘルプデスクのロールとは別に与えます。復号できるのは Domain Admins だけです。

DSRM のパスワードの取得経路は、DC が使えるかどうかで2つに分かれます（[図61-7](#figure-61-windows-laps-07)）。DC が1台でも使えれば、どの DC の現在の DSRM パスワードも取得できます[[2]](#ch61-ref-2)。しかし全 DC が停止すると、稼働中の AD へ問い合わせる通常の手順は使えません。この場合は、DC のバックアップを `dsamain.exe` でマウントし、`Get-LapsADPassword` に `-Port` を付けて問い合わせます[[3]](#ch61-ref-3)。Windows Insider のビルド 27695 以降では、`-Port` と `-RecoveryMode` を併用すると、稼働中の DC へ接続せずに復号でき、ワークグループ端末でも実行できます[[3]](#ch61-ref-3)。`-RecoveryMode` は、通常の方法で復号できなくなったときの最後の手段で、書き込み可能な DC にドメイン管理者でローカル サインインして使うと、コマンドレットのリファレンスに書かれており、資料間で前提が異なります。使うビルドの動作で確かめてください[[14]](#ch61-ref-14)。`dsamain.exe` は既定では入っておらず、クライアントでは `DirectoryServices-ADAM-Client`、サーバーでは `DirectoryServices-ADAM` の機能を有効にします[[3]](#ch61-ref-3)。そのため、バックアップ、`dsamain.exe` を使える環境、復号主体のアカウントを、事前に試験してください。バックアップからパスワードを回復する手順は[[2]](#ch61-ref-2)[[3]](#ch61-ref-3)にあります。フォレスト回復は[第27章 2.7節](27-recovery-recycle-bin.md#ch27-forest-recovery)、侵害後の隔離回復と資格情報の更新は[第66章 3.2節](66-post-compromise-forest-recovery.md#ch66-first-dc-restore)の内容に従います。

<a id="figure-61-windows-laps-07" name="figure-61-windows-laps-07"></a>

![図61-7 DSRM のパスワードを取得する2つの経路](../images/61-windows-laps-07.png)

**図61-7**　DSRM のパスワードを取得する2つの経路

[図61-7](#figure-61-windows-laps-07)では、DC が1台でも利用できれば AD からどの DC の現在の DSRM パスワードも取得できます。全 DC が停止して AD を利用できない場合は、DC のバックアップを `dsamain.exe` でマウントし、オフラインのディレクトリへ問い合わせたうえで復号主体が復号します。

回復用の資格情報は、チャットやメール、一般のチケットへ貼らないでください。閲覧者が広く、後から消せないため、貼ると資格情報が漏れます。回復用の資格情報を誰が取得・使用・承認できるか、使用後の更新と記録、どのバックアップ時点へ適用できるかを決めます。LAPS を導入しても、フォレスト回復の秘密の管理が不要になるわけではありません。

さらに詳しく：[3.1.1 利用後の更新、改変の防止、DSRM](#ch61-laps-rotation-safeguards-d2fc7ef)、[3.2 OS の対応とドメインの機能レベル](#ch61-laps-platform-b28ab24)

実機で確かめる：[4.4 DC の DSRM バックアップ属性と LAPS/Operational ログを確認する](#ch61-observe-laps-10031-and-expiration)

<a id="ch61-observe-laps-dsrm-schema-attr" name="ch61-observe-laps-dsrm-schema-attr"></a>

#### 2.4.1 スキーマ NC の msLAPS-EncryptedDSRMPassword 属性定義の表示

DC の DSRM パスワードを暗号化保存するための `msLAPS-EncryptedDSRMPassword` 属性は、通常のローカル管理者用属性とは独立してフォレストのスキーマ NC に定義されています。オブジェクト識別子（OID、`attributeID`）を含めた定義は次のコマンドで表示できます。

```powershell
Get-ADObject -SearchBase (Get-ADRootDSE).schemaNamingContext -LDAPFilter '(lDAPDisplayName=msLAPS-EncryptedDSRMPassword)' -Properties lDAPDisplayName,attributeID | Format-List Name,lDAPDisplayName,attributeID
```

<a id="ch61-screen-verify-52-15" name="ch61-screen-verify-52-15"></a>

![画面61-5 スキーマ NC の msLAPS-EncryptedDSRMPassword 属性定義](../images/captures/VERIFY-60-15.png)

**画面61-5**　スキーマ NC の msLAPS-EncryptedDSRMPassword 属性定義

[画面61-5](#ch61-screen-verify-52-15)では、スキーマ NC 上に `Name : ms-LAPS-EncryptedDSRMPassword`、`lDAPDisplayName : msLAPS-EncryptedDSRMPassword`、`attributeID : 1.2.840.113556.1.6.44.1.5` が返っており、通常のローカル管理者用（`msLAPS-EncryptedPassword`）とは独立したスキーマ属性として DSRM 用の暗号化保存領域が用意されていることを確認できます。

<a id="ch61-laps-rollout-diagnostics" name="ch61-laps-rollout-diagnostics"></a>

### 2.5 ディレクトリとの通信・認可と診断

Windows LAPS の導入手順（Tier ごとの対象分類、試験 OU での検証、レガシ LAPS からの段階的な移行）は、管理アカウントと PAW の準備と合わせて進めます（[第64章 2.3節](64-tier-model.md#ch64-stage3-accounts-paw)）。導入後の運用で問題が起きた場合は、秘密の取得を試す前に、症状ごとの前提条件とイベントログから切り分けてください。

導入後によく出る症状と、まず見る条件、避けるべき対処は次のとおりです。

|症状|まず見る条件|安易に行わないこと|
|---|---|---|
|パスワードが保存されない|OS の機能、有効なポリシー、保存先、SELF、ディレクトリへの到達、ADPasswordEncryptionPrincipal の名前が解決できるか|全 OU へ Full Control|
|暗号文は読めるが復号できない|ADPasswordEncryptionPrincipal、グループ、暗号化時点、DFL|暗号化の無効化|
|期限を変更したのに更新されない|デバイスがオンラインか、処理周期、AD と Entra の違い|期限の変更を完了扱いにする|
|カスタム アカウントがない|手動か自動か（モード）、OS の条件、アカウントの作成|全 OS で自動作成を仮定|
|DSRM が扱えない|対応 DC OS、DFL、暗号化、通常起動|Entra へ保存しようとする|
|ロールバック後のローカル ログオンの失敗|バージョンの機能、スキーマ、コンピューターの認証、履歴|[VM-Generation ID](../GLOSSARY.md#term-vm-generation-id)（VMGID）がすべて直すと仮定|
|一般担当も秘密が読める|広い拡張権限、入れ子のグループ、ACL|個人への Deny だけを追加|

診断では、Microsoft-Windows-LAPS/Operational など対応するログ、ポリシーの処理結果、AD 保存の成功を示すイベント 10018などを使います。[[3]](#ch61-ref-3) 秘密の取得を診断の最初の一歩にしません。取得すると、その操作が秘密を露出させ、取得の記録も残るためです。まずイベントと処理結果で、ディレクトリへの書き込みとローカルのパスワード更新の双方が起きたかを確かめ（[画面61-9a](#ch61-screen-verify-52-09-c) の `10018` と、[4.3.2節](#ch61-screen-verify-52-09-a-section)の表の `10020`）、秘密の値をログや資料に残しません。`Get-LapsDiagnostics` などはログを生成するので、保存先、内容、ネットワーク トレース、閲覧者を確認してから使ってください。

<a id="ch61-laps-rollout-diagnostics-24a2417" name="ch61-laps-rollout-diagnostics-24a2417"></a>

#### 2.5.1 ディレクトリとの通信と認可

AD 保存では、デバイスがコンピューター ID でディレクトリへ認証し、自身のコンピューター オブジェクトの属性を更新します。保存に失敗するときは、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）／TLS 通信、コンピューター認証、DC への到達性、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）の名前解決を順に確かめてください。パスワード属性はすべて機密属性なので[[3]](#ch61-ref-3)、2025の DC は機密属性の追加・検索・変更を暗号化された LDAP 接続でだけ許し、暗号化していない検索では機密属性を結果から外します（エラーにはなりません）。そのため、古い LDAP クライアントでは、ACL が正しくても属性が返らないことがあります。この場合、DC の Directory Service ログにイベント `3079` が記録されます。Windows 11 24H2 と Server 2025 以降のクライアントは既定で暗号化します（[第17章 2.8.2節](17-directory-search.md#ch17-search-visibility-5317d18)）。管理者の AD モジュールや管理ツールは、[Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）の TCP 9389などの別経路を使う場合があります。[[4]](#ch61-ref-4) Entra 保存は、HTTPS 系のクラウド エンドポイントとデバイス ID を使い、AD の TCP 389/636を開けても Entra へバックアップできるわけではありません。プロキシ、TLS 検査、許可するエンドポイントは、対象サービスの現行の要件で確認します。

ネットワークで暗号化したことと、保存されたパスワードのペイロードを ADPasswordEncryptionPrincipal で暗号化することは別です。TLS は通信路（transport）を保護し、AD の ACL は読取者を制御し、パスワードの暗号化はペイロードの復号主体を制御します。2025の DC では接続の暗号化が機密属性の前提にもなりますが、ACL とペイロードの暗号化の代わりにはなりません。PAW、Just-In-Time（[JIT](../GLOSSARY.md#term-jit)）／[Just Enough Administration](../GLOSSARY.md#term-jea)（JEA）、読取者と復号主体のグループ、バックアップの保護も別の層で、いずれか1つだけで特権の資格情報の全体を守れたと判断しません。これら3つの層の重なりを[図61-8](#figure-61-windows-laps-08)に示します。

<a id="figure-61-windows-laps-08" name="figure-61-windows-laps-08"></a>

![図61-8 通信路・ACL・暗号化の3つの層](../images/61-windows-laps-08.png)

**図61-8**　通信路・ACL・暗号化の3つの層

[図61-8](#figure-61-windows-laps-08)のとおり、読取者が保存されたパスワードへ届くまでには、TLS と暗号化された LDAP による通信路の保護、AD の ACL と機密属性による読取者の制御、復号主体だけに復号を許すペイロードの暗号化という3つの層が重なります。どの層もほかの層の代わりにはなりません。さらに、PAW、JIT／JEA、読取者と復号主体のグループ分離、バックアップの保護も、この3つとは別の防御層として組み合わせます。

さらに詳しく：[3.1 更新を補う仕組み](#ch61-laps-rotation-safeguards)、[第17章 2.8.2節](17-directory-search.md#ch17-search-visibility-5317d18)

実機で確かめる：[4.5 LAPS\State レジストリキーと Get-LapsDiagnostics の動作を確認する](#ch61-observe-laps-state-and-diagnostics)、[4.6 期限を変更したのに更新されないときの切り分け](#ch61-troubleshoot-no-rotation)

<a id="ch61-observations" name="ch61-observations"></a>

### 2.6 状態の確認に使う値とコマンド

Windows LAPS の状態を調べるときは、権限の委任、毎時のポリシー処理、実際のパスワード更新を別々の値と記録で確認します。OU の拡張権限はパスワード属性の読み取り委任、イベント `10004` はポリシー処理サイクルの完了、イベント `10018` は新しいパスワードの AD 保存完了をそれぞれ示します。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| OU に対する LAPS の拡張権限の主体 | パスワード属性の読み取りに関わる委任を点検する手掛かりです。復号できる主体の一覧ではありません。 | `Find-LapsADExtendedRights`（[4.2.1節](#ch61-screen-verify-52-06-a-section)） | [2.2.2節](#ch61-laps-storage-rights-9f93ed5)、[4.2.1節](#ch61-screen-verify-52-06-a-section) |
| イベント `10021` | 毎時の処理開始時に、端末で実際に有効になっている LAPS ポリシー一覧を記録します。 | `Microsoft-Windows-LAPS/Operational`（[2.3.1節](#ch61-observe-laps-policy-10021)） | [2.3節](#ch61-laps-rotation) |
| イベント `10004` | Windows LAPS のポリシー処理が正常に終わったことを示します。実際の更新の有無は別のイベントで確かめます。 | `Microsoft-Windows-LAPS/Operational`（[4.4.1節](#ch61-observe-dc-laps-dsrm-detail)） | [2.3節](#ch61-laps-rotation)、[4.4節](#ch61-observe-laps-10031-and-expiration) |
| イベント `10018`・`10020` | `10018` は端末がパスワードを AD に保存したこと、`10020` は端末内のローカル管理者アカウントを更新したことを示します。 | `Microsoft-Windows-LAPS/Operational`（[4.3.2節](#ch61-screen-verify-52-09-a-section)） | [2.3節](#ch61-laps-rotation)、[4.3.2節](#ch61-screen-verify-52-09-a-section) |

<a id="ch61-details" name="ch61-details"></a>

## 3. 詳細：更新を補う仕組み、OS とドメインの機能レベルの条件と設定値

<a id="ch61-laps-rotation-safeguards" name="ch61-laps-rotation-safeguards"></a>

### 3.1 更新を補う仕組み

前提：[2.3 更新の順序とポリシー処理](#ch61-laps-rotation)、[2.4 DSRM とフォレスト回復](#ch61-dsrm-recovery)

[2.3節](#ch61-laps-rotation)の更新は、有効期限に従って定期的に進みます。これに加えて、パスワードが認証に使われた後の更新と、デバイスが古い状態へ巻き戻されたことの検出があります。

<a id="ch61-laps-rotation-safeguards-d2fc7ef" name="ch61-laps-rotation-safeguards-d2fc7ef"></a>

#### 3.1.1 利用後の更新、改変の防止、DSRM

事後認証のリセット（after-authentication reset）は、管理対象のローカル管理者アカウントが認証に使われたことを検出し、猶予時間の後にパスワードを更新する機能です。秘密が使える時間を減らすことが目的です。猶予（`PostAuthenticationResetDelay`）は既定で24時間で、0〜24時間を指定できます。0にすると、事後認証の動作は無効になります。動作（`PostAuthenticationActions`）は既定が 3 で、値ごとに次のようになります[[6]](#ch61-ref-6)。

- `1`：パスワードをリセットします。
- `3`：リセットし、管理対象アカウントの対話型セッションを終了して、Server Message Block（SMB）セッションを削除します。対話型セッションには 2分の警告が出ます。
- `5`：リセットして、1分後に再起動します。
- `11`：`3` に加えて残りのプロセスも終了します。Windows 11 24H2／Windows Server 2025 以降のみ対応し、未対応 OS では既定の `3` で動作します。

突然の終了や再起動はデータの損失につながりうるので、猶予とログオフや再起動などの動作は、業務への影響を評価して決めます。リセットだけ（動作 `1`）はパスワードを変えるだけで、セッションを終わらせません。既存のセッション、トークン、プロセスは、パスワードのリセットだけでは即時に失効するとは限りません。また、有効なパスワードで管理者権限を得た悪意のある利用者は、これらの仕組みを妨げたり回避したりできます。[[7]](#ch61-ref-7) 事後認証のリセットの流れと、動作の値ごとの違いを[図61-9](#figure-61-windows-laps-09)に示します。

<a id="figure-61-windows-laps-09" name="figure-61-windows-laps-09"></a>

![図61-9 事後認証のリセットの流れ](../images/61-windows-laps-09.png)

**図61-9**　事後認証のリセットの流れ

[図61-9](#figure-61-windows-laps-09)の流れのとおり、認証検出後に猶予時間が経過すると、選んだ動作に応じて、パスワードのリセット、セッションの終了、再起動までが実行されます。動作は、業務への影響と資格情報が露出する時間を比べて選びます。

事後認証のリセットはローカル管理者アカウントを対象とする機能であり、DC の DSRM アカウントは対象外です[[2]](#ch61-ref-2)。また、Windows LAPS は通常起動の OS 上で動作し、セーフ モードや DSRM などの特殊起動時には無効のまま待機します[[2]](#ch61-ref-2)。事故対応で最初に復旧する DC では、通常起動へ戻った後に Windows LAPS が動作を再開する前提で手順を組みます。

管理対象アカウントのパスワードを手動で変更しようとすると、`STATUS_POLICY_CONTROLLED_ACCOUNT`（0xC000A08B）または `ERROR_POLICY_CONTROLLED_ACCOUNT`（0x21CE）で拒否され、LAPS のイベント 10031に記録されます[[2]](#ch61-ref-2)[[13]](#ch61-ref-13)。この防止は DSRM アカウントにも及びます[[2]](#ch61-ref-2)。拒否を解除するためにポリシーを無効化せず、正式なリセットや更新の機構を使ってください。管理者が任意の共通パスワードへ上書きする運用は、デバイスごとに秘密が違うという前提を崩し、1台の侵害が他のデバイスへの横展開につながるので避けます（[2.1.1節](#ch61-laps-platform-8f69882)）。

実機で確かめる：[4.3.3 認証後アクションによる即時更新](#ch61-observe-laps-post-auth)、[4.4 DC の DSRM バックアップ属性と LAPS/Operational ログを確認する](#ch61-observe-laps-10031-and-expiration)

<a id="ch61-laps-rotation-safeguards-8e0596f" name="ch61-laps-rotation-safeguards-8e0596f"></a>

#### 3.1.2 OS の巻き戻しの検出

Windows 11 24H2／Windows Server 2025 以降には、AD 保存時にランダムなグローバル一意識別子（GUID）をディレクトリとローカルの両方に記録し、処理周期で両方のバージョンを比較するロールバックの検出があります。`msLAPS-CurrentPasswordVersion` は Server 2025のフォレスト スキーマの属性で、最初の2025の DC の昇格で含まれ、通常の `Update-LapsADSchema` では追加されません。[[2]](#ch61-ref-2)

VM のスナップショットの復元などでデバイスのローカルのパスワードが古いものに戻り、ディレクトリには新しいパスワードが残っている状態（torn state）が起き得ます。両者のバージョンが一致しないことでこれを検出すると、デバイスはすぐにパスワードを更新します。[[2]](#ch61-ref-2) この機能は、パスワードの保存先が AD のときだけ働き、**Entra には対応しません**。さらに、コンピューター アカウントが現在も AD へ認証できることが必要で、コンピューター アカウントのパスワードの不一致などで認証できない場合は、別の回復が必要になります（たとえばコンピューター アカウントのパスワードのリセット）。[[2]](#ch61-ref-2) 通常の状態と巻き戻し後の食い違い、そしてバージョン比較による更新の流れを[図61-10](#figure-61-windows-laps-10)に示します。

<a id="figure-61-windows-laps-10" name="figure-61-windows-laps-10"></a>

![図61-10 OS の巻き戻しの検出](../images/61-windows-laps-10.png)

**図61-10**　OS の巻き戻しの検出

[図61-10](#figure-61-windows-laps-10)のように、巻き戻し後の不整合（デバイス側のバージョン A と AD 側のバージョン B の食い違い）を次の処理周期で検知して即時更新させることで、古いパスワードのまま放置される時間を短くできます。前提は、保存先が AD であることと、コンピューター アカウントが AD へ認証できることです。

ロールバックの検出は、AD DS の VMGID による保護とは別の機構です。VMGID は DC の [invocationID](../GLOSSARY.md#term-invocation-id) や RID の再利用を防ぎ（[第26章 2.3節](26-virtualized-domain-controllers.md#ch26-vm-generation-id)）、LAPS のバージョンは管理対象パスワードの保存世代のずれを扱います。LAPS のロールバックの検出は、ディスクをどの状態へ戻しても安全にする仕組みではありません。VMGID があっても、LAPS のパスワードが必ず一致するとは限りません。巻き戻したデバイスでは、履歴にある古いパスワードが使えることがあり、回復の助けになる場合もありますが、履歴はスナップショット回復の万能の手段ではありません。[[2]](#ch61-ref-2)

実機で確かめる：[4.5 LAPS\State レジストリキーと Get-LapsDiagnostics の動作を確認する](#ch61-observe-laps-state-and-diagnostics)

<a id="ch61-laps-platform-b28ab24" name="ch61-laps-platform-b28ab24"></a>

### 3.2 OS の対応とドメインの機能レベル

前提：[2.1 Windows LAPS の仕組みと対応する環境](#ch61-laps-platform)

Windows LAPS が使えるかどうかは、DC の DFL と、管理対象デバイス自身の OS 対応という2つの軸で決まります。どちらか一方だけを満たしても機能全体は有効になりません。

Windows LAPS を持つ OS の条件と、機能ごとの DFL・OS の前提条件は次のとおりです。

| 項目 | 対応・前提条件 | 実機で確かめる節 |
| --- | --- | --- |
| Windows Server 2025 | Windows LAPS を OS の機能として持つ | [2.3.1 LAPS ポリシーのレジストリ構成と Operational ログの定期記録の表示](#ch61-observe-laps-policy-10021) |
| Windows Server 2019/2022 | 2023-04-11以降の対応更新が必要 | [2.3.1 LAPS ポリシーのレジストリ構成と Operational ログの定期記録の表示](#ch61-observe-laps-policy-10021) |
| Windows Server 2016 | Windows LAPS の対応 OS に含まれない（対応は2019以降）。DFL の2016とは別 | — |
| Windows 11 | 23H2 以降は OS に含まれる。21H2・22H2 は2023-04-11の更新以降。24H2 以降の追加機能は別に確認 | [2.2.5 LAPS 属性の schemaIDGUID とコンピューター ACL の対応の表示](#ch61-observe-laps-ace) |
| Windows 10 | 2023-04-11の更新以降。2025-10-14にサポートが終了し、Extended Security Updates（ESU）などで更新を受け続ける端末でだけ使える | — |
| AD のパスワード暗号化 | DFL 2016 以上が必要 | [4.2.2 LAPS の読み取り権限を与えた後の拡張権限の保持者](#ch61-screen-verify-52-07-a-section)、[4.2.3 復号主体と履歴の設定がパスワード更新後に現れる結果](#ch61-screen-verify-52-07-e-section) |
| DC の DSRM 管理 | 暗号化が有効で、対応する Windows LAPS の DC OS が必要 | [4.4 DC の DSRM バックアップ属性と LAPS/Operational ログを確認する](#ch61-observe-laps-10031-and-expiration)、[2.4.1 スキーマ NC の msLAPS-EncryptedDSRMPassword 属性定義の表示](#ch61-observe-laps-dsrm-schema-attr) |
| Automatic Account Management・パスフレーズ（`PasswordComplexity` 5〜8）・事後認証動作 11 | Windows 11 24H2／Windows Server 2025 以降（未対応 OS では既定値で動作）[[6]](#ch61-ref-6) | [2.3.2 メンバー サーバーのローカル ユーザー一覧と PasswordLastSet の表示](#ch61-observe-local-users-for-laps-aam) |
| OS ロールバックの検出 | 同じ新しい OS 群と、Server 2025のフォレスト スキーマの追加属性 | [4.5 LAPS\State レジストリキーと Get-LapsDiagnostics の動作を確認する](#ch61-observe-laps-state-and-diagnostics) |

DFL 2016だからといって、Server 2016の DC 自身が DSRM のパスワードを Windows LAPS で管理できるわけではありません。DFL が2016のドメインに Windows Server 2016 の DC が残っていても、DSRM を管理できるのは、DFL と対応条件を満たした**2019以降の対応 DC**だけです。[[3]](#ch61-ref-3) DFL が2016未満ではパスワードを暗号化できないので、暗号化を無効にした平文の保存だけが使え、DSRM は管理できません。[[3]](#ch61-ref-3) ドメインが暗号化に対応していることと、管理対象デバイス自身に LAPS のバイナリがあることは別です。

古い OS で Windows LAPS のコンポーネントが動かない場合、スキーマを拡張して GPO を作っただけでは、パスワードは更新されません。パスワードを生成して書き込むのはデバイス自身だからです。機能の有無、OS のサポート期間、累積更新、DFL、スキーマ、ポリシーは、それぞれ別に確認します。たとえば Windows 10 には機能を導入する更新がありますが、通常のサポートは 2025-10-14に終了しています。Long-Term Servicing Channel（LTSC）などの特定のエディションや ESU の期限も、機能の有無とは別に確認します。

<a id="ch61-settings-limits" name="ch61-settings-limits"></a>

### 3.3 設定値・既定値・上限の一覧

前提：[2.2 保存先、属性、読取と復号の権限](#ch61-laps-storage-rights)、[2.3 更新の順序とポリシー処理](#ch61-laps-rotation)、[3.1 更新を補う仕組み](#ch61-laps-rotation-safeguards)

Windows LAPS に関わる主な設定値・既定値・上限・イベント ID は次のとおりです[[6]](#ch61-ref-6)。Windows LAPS では、未構成の項目や対象 OS が対応していない値を指定した項目には既定値が適用されます（ただし、`ADPasswordEncryptionPrincipal` に解決できない無効な名前を指定した場合は既定へ戻らずポリシー処理が失敗します）[[6]](#ch61-ref-6)。

| 設定 | 既定値・範囲・動作条件 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| ローカル アカウントのネットワーク／RDP 拒否 SID | `S-1-5-113`（ローカル アカウント）と `S-1-5-114`（Administrators 所属ローカル アカウント）。メンバー サーバーのネットワーク ログオンの拒否には、`CLIUSR` を拒否しない `S-1-5-114` を使う[[10]](#ch61-ref-10)[[11]](#ch61-ref-11) | [2.1.1節](#ch61-laps-platform-8f69882) | [第60章 4.4.1節](60-privileged-access.md#ch60-screen-verify-52-04-a-section) |
| Windows LAPS の処理周期と主要イベント ID | バックグラウンド処理周期は 1時間固定（変更不可）[[2]](#ch61-ref-2)。`Microsoft-Windows-LAPS/Operational` に `10003`/`10004`（開始／完了）、`10016`（期限内）、`10018`（AD 保存完了）、`10020`（ローカル更新完了）、`10021`（有効ポリシー）、`10031`（手動変更拒否）、`10035`（復号主体解決失敗）を記録[[9]](#ch61-ref-9)[[13]](#ch61-ref-13) | [2.3節](#ch61-laps-rotation)、[3.1.1節](#ch61-laps-rotation-safeguards-d2fc7ef) | [2.3.1節](#ch61-observe-laps-policy-10021)、[4.3.2節](#ch61-screen-verify-52-09-a-section)、[4.4節](#ch61-observe-laps-10031-and-expiration) |
| `BackupDirectory` | `0`＝無効（既定）、`1`＝Entra のみ、`2`＝AD のみ。`0` のときほかの設定は無視される | [2.2.1節](#ch61-laps-storage-rights-99c27cb) | [2.3.1節](#ch61-observe-laps-policy-10021)、[4.3.1節](#ch61-screen-verify-52-08-a-section) |
| `AdministratorAccountName` | 未設定（組み込みローカル管理者を RID `-500` で自動識別）。`AutomaticAccountManagementEnabled` が有効なときは無視される | [2.3節](#ch61-laps-rotation) | [2.3.2節](#ch61-observe-local-users-for-laps-aam) |
| `PasswordAgeDays` | 既定 30日。範囲は 1〜365日（保存先が Entra のときは 7〜365日）。変更しても、現在のパスワードの期限は変わらず、更新も起きない | [2.3節](#ch61-laps-rotation) | [2.3.1節](#ch61-observe-laps-policy-10021)、[4.3.1節](#ch61-screen-verify-52-08-a-section) |
| `PasswordLength` | 既定 14文字。範囲は 8〜64文字。`PasswordComplexity` がパスワードの方式（`1`〜`5`）のときだけ使う | [2.3節](#ch61-laps-rotation) | [2.3.1節](#ch61-observe-laps-policy-10021)、[4.3.1節](#ch61-screen-verify-52-08-a-section) |
| `PassphraseLength` | 既定6語。範囲は3〜10語。Windows 11 24H2／Windows Server 2025 以降で、`PasswordComplexity` がパスフレーズの方式（`6`〜`8`）のときだけ使う | [2.3節](#ch61-laps-rotation) | [4.3.1節](#ch61-screen-verify-52-08-a-section) |
| `PasswordComplexity` | 既定 `4`（大文字・小文字・数字・記号）。`1`〜`4` は従来形式、`5`（視認性向上）および `6`〜`8`（パスフレーズ）は Windows 11 24H2／Windows Server 2025 以降のみ対応 | [2.3節](#ch61-laps-rotation) | [2.3.1節](#ch61-observe-laps-policy-10021)、[4.3.1節](#ch61-screen-verify-52-08-a-section) |
| `PasswordExpirationProtectionEnabled` | 既定 `1`（True、最大有効期限を超える設定を強制制限。レガシ エミュレーション時は False）。AD 保存時のみ適用 | [2.3節](#ch61-laps-rotation) | [2.3.1節](#ch61-observe-laps-policy-10021) |
| `ADPasswordEncryptionEnabled` | 既定 `1`（True）。AD 保存かつ DFL 2016 以上が必要 | [2.2.3節](#ch61-laps-storage-rights-3875786) | [4.2.2節](#ch61-screen-verify-52-07-a-section)、[4.3.1節](#ch61-screen-verify-52-08-a-section) |
| `ADPasswordEncryptionPrincipal` | 未設定時は管理対象デバイスのドメインの `Domain Admins`。単一のユーザーまたはグループ（名前または SID）を指定。DSRM バックアップでは無視され常に `Domain Admins` | [2.2.3節](#ch61-laps-storage-rights-3875786)、[2.4節](#ch61-dsrm-recovery) | [4.2.3節](#ch61-screen-verify-52-07-e-section) |
| `ADEncryptedPasswordHistorySize` | 既定 `0`（無効）。範囲は `0`〜`12` 世代。AD 暗号化保存時のみ適用（DSRM にも適用） | [2.2.3節](#ch61-laps-storage-rights-3875786) | [4.2.3節](#ch61-screen-verify-52-07-e-section) |
| `ADBackupDSRMPassword` | 既定 `0`（False）。`1`（True）には AD 暗号化有効・DFL 2016 以上・対応 DC OS が必要 | [2.4節](#ch61-dsrm-recovery) | [4.4節](#ch61-observe-laps-10031-and-expiration) |
| `PostAuthenticationResetDelay`／`PostAuthenticationActions` | 猶予は既定 24時間（0〜24時間、0 で無効）。動作は既定 `3`（`1`、`3`、`5`、`11`）。`11` は Windows 11 24H2／Windows Server 2025 以降のみ対応 | [3.1.1節](#ch61-laps-rotation-safeguards-d2fc7ef) | [2.3.1節](#ch61-observe-laps-policy-10021)、[4.3.3節](#ch61-observe-laps-post-auth) |
| `AutomaticAccountManagementEnabled`（および関連 4 設定） | 既定 `0`（False）。Windows 11 24H2／Windows Server 2025 以降のみ対応。対象は既定 `1`（新規カスタム アカウント）、名前既定 `WLapsAdmin`、有効化・名前ランダム化は既定 `0`（ランダム化時は 6桁の接尾辞が付くためプレフィックスは 14文字以内） | [2.3節](#ch61-laps-rotation) | [2.3.2節](#ch61-observe-local-users-for-laps-aam) |

<a id="ch61-hands-on" name="ch61-hands-on"></a>

## 4. 実機で確かめる：Windows LAPS の動作と設定による違い

<a id="ch61-ho-tools" name="ch61-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章の実機確認で使う道具は、次のとおりです。

| 区分 | 道具 |
|---|---|
| 管理コンソール | `eventvwr.msc`（イベント ビューアー）、`gpmc.msc`（[グループ ポリシー管理コンソール](../GLOSSARY.md#term-gpmc)） |
| コマンド | `dsacls`、`gpupdate`、`reg` |
| PowerShell | `LAPS` モジュール、`ActiveDirectory` モジュール、`Get-WinEvent` |

LAPS の権限委任と LAPS の GPO の変更には、Domain Admins 相当の権限が必要です。

本章の第4部で使用・変更・削除する試験用オブジェクトと設定は次のとおりです。各 OU、グループ、ユーザーは、あらかじめ作成しておいてください。

| オブジェクト・設定名 | 種類 | 作成・使用する節 | 片付ける節・戻し方 |
| --- | --- | --- | --- |
| `OU=Pilot Servers,DC=ad,DC=example,DC=com` | OU（`srv01` を配置） | 4.2.1・4.2.2・4.2.3・4.3.1 で拡張権限・GPO を確認 | 追加した ACE と GPO の変更を、下の行と各節の末尾で元に戻す |
| `Helpdesk Operators`・`LAPS-Readers`・`LAPS-Decryptors`・`helpdesk01`・`helpdesk02` | グループ・一般ユーザー | 4.2.1〜4.2.3 で LAPS 拡張権限・読み取り権限・復号主体を確認 | 4.2.1 末尾で `Helpdesk Operators` の ACE を `dsacls ... /R` で削除する。4.2.3 末尾で `LAPS-Readers` の ACE を削除し、GPO の `ADPasswordEncryptionPrincipal` と `ADEncryptedPasswordHistorySize` を未構成に戻す |

変更の影響と戻し方は、操作によって異なります。次の表に、本章の第4部で扱う操作をまとめます。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| パスワードの更新（[4.3.2節](#ch61-screen-verify-52-09-a-section)） | 更新後は、以前のパスワードは使えなくなります。 | 旧パスワードへの書き戻しは手戻しに使いません。承認された管理経路で、更新後の有効期限を確認します。 |
| LAPS の認証後アクション（`PostAuthenticationResetDelay`・`PostAuthenticationActions`）の一時変更（[4.3.3節](#ch61-observe-laps-post-auth)） | 管理対象のローカル管理者アカウントで認証が行われた後、猶予時間（`1` 時間）の満了を契機にパスワードが即時更新され、後処理アクションが実行されます。 | 確認後は一時値を削除し、GPO に設定がない項目を既定値（猶予 24時間、動作 `3`）へ戻します。 |
| LAPS の読み取り委任と設定変更（[4.2.1節](#ch61-screen-verify-52-06-a-section)〜[4.2.3節](#ch61-screen-verify-52-07-e-section)） | 委任を増やすとパスワードを読める主体が広がります。OU の権限を変えると下位にも影響します。 | 追加した委任と元の ACL を記録し、試験で追加した ACE だけを外します。許可される主体をメタデータと権限で確認し、パスワードの値は表示・保存しません。 |
| `Get-LapsDiagnostics` の実行（[4.5節](#ch61-observe-laps-state-and-diagnostics)） | 内部で `Invoke-LapsPolicyProcessing` を実行してポリシー処理を行い、`%TEMP%\LapsDiagnostics` 配下に診断 `.zip` ファイルを書き出します。 | 確認後に `%TEMP%\LapsDiagnostics` 配下の診断 `.zip` ファイルを `Remove-Item` で削除し、端末上に残しません。 |

<a id="ch61-observe-laps-storage-rights" name="ch61-observe-laps-storage-rights"></a>

### 4.2 LAPS の読み取り・復号権限の変更と結果を確認する

AD に保存している場合、AD 属性の読み取り（拡張権限、[2.2.2節](#ch61-laps-storage-rights-9f93ed5)）と暗号化された値の復号（復号主体、[2.2.3節](#ch61-laps-storage-rights-3875786)）は[別の権限](#ch61-laps-storage-rights)です。ここではそれを確認します。OU の拡張権限を確認するだけでは、暗号化された値を誰が復号できるかまでは分かりません。ACL や GPO の復号主体を変更する確認は試験用の OU とサーバーに限定し、確認後は追加した ACE（`dsacls ... /R`）の削除と GPO 設定の復元を行ってください。

<a id="ch61-screen-verify-52-06-a-section" name="ch61-screen-verify-52-06-a-section"></a>

#### 4.2.1 拡張権限を持つ主体：既定の状態、ヘルプデスク用のグループに与えた後、取り除いた後

[LAPS の権限の棚卸し](#ch61-laps-storage-rights-9f93ed5)で、管理対象サーバーを置いた OU（`OU=Pilot Servers,DC=ad,DC=example,DC=com`）に拡張権限を付与する前・与えた後・取り除いた後の3回で `Find-LapsADExtendedRights` の出力を比べます。

```powershell
$ou = 'OU=Pilot Servers,DC=ad,DC=example,DC=com'
Find-LapsADExtendedRights -Identity $ou
dsacls $ou /I:T /G 'AD\Helpdesk Operators:CA'
Find-LapsADExtendedRights -Identity $ou
dsacls $ou /R 'AD\Helpdesk Operators'
Find-LapsADExtendedRights -Identity $ou
```

<a id="ch61-screen-verify-52-06-a" name="ch61-screen-verify-52-06-a"></a>

![画面61-6 拡張権限を持つ主体：既定の状態、ヘルプデスク用のグループに与えた後、取り除いた後](../images/captures/VERIFY-60-06-a.png)

**画面61-6**　拡張権限を持つ主体：既定の状態、ヘルプデスク用のグループに与えた後、取り除いた後

サーバーを置いた OU（`OU=Pilot Servers`）で、`Find-LapsADExtendedRights` を、拡張権限を与える前、ヘルプデスク用のグループ（`Helpdesk Operators`）に与えた後、取り除いた後の3回実行すると、[画面61-6](#ch61-screen-verify-52-06-a)のようになります。1回目の与える前は、`NT AUTHORITY\SYSTEM`、`AD\Domain Admins`、`AD\Enterprise Admins`、`BUILTIN\Administrators` の4件です。`dsacls $ou /I:T /G 'AD\Helpdesk Operators:CA'` でヘルプデスク用のグループにその OU への拡張権限（`CA`）を継承付きで与えた後の2回目は、そのグループが 3番目に加わった 5件になります。`dsacls $ou /R 'AD\Helpdesk Operators'` で取り除いた後の3回目は、元の4件に戻ります。

`CA` は制御アクセス（CONTROL_ACCESS）で、対象の権限を指定していないため、すべての拡張権限を与えたことになります。[[8]](#ch61-ref-8) [画面61-6](#ch61-screen-verify-52-06-a)の1回目の4件は SYSTEM と組み込みの管理者グループで、すべてのオブジェクトに制御アクセスを既定で持つのは管理者だけです。[[8]](#ch61-ref-8) SYSTEM、Domain Admins、Enterprise Admins、BUILTIN\Administrators のような管理者だけの出力であれば、信頼できる主体だけなので対処は要りません。[[3]](#ch61-ref-3) 棚卸しで探すのは、2回目のように、管理者ではないのに加わった主体です。拡張権限があればパスワードの機密属性を読めますが、読めることと復号できることは別で、暗号化している場合は復号する主体が別に必要になります。

<a id="ch61-screen-verify-52-07-a-section" name="ch61-screen-verify-52-07-a-section"></a>

#### 4.2.2 LAPS の読み取り権限を与えた後の拡張権限の保持者

DC（`dc01`）の管理者 PowerShell で `LAPS-Readers` に読み取り権限を与え、権限の違うアカウントで `Get-LapsADPassword` の出力を比較します。

```powershell
# dc01（管理者 PowerShell）で LAPS の読み取り権限を付与し、拡張権限の保持者を確認する
$ou = 'OU=Pilot Servers,DC=ad,DC=example,DC=com'
Set-LapsADReadPasswordPermission -Identity $ou -AllowedPrincipals 'AD\LAPS-Readers'
Find-LapsADExtendedRights -Identity $ou
```

<a id="ch61-screen-verify-52-07-a" name="ch61-screen-verify-52-07-a"></a>

![画面61-7a LAPS の読み取り権限を与えた後の拡張権限の保持者](../images/captures/VERIFY-60-07-a.png)

**画面61-7a**　LAPS の読み取り権限を与えた後の拡張権限の保持者

続けて、Domain Admins のメンバー、読み取り権限のないアカウント、`LAPS-Readers` のメンバー（`helpdesk01`）のそれぞれで次のコマンドを実行します。

```powershell
whoami
Get-LapsADPassword -Identity srv01
```

<a id="ch61-screen-verify-52-07-b" name="ch61-screen-verify-52-07-b"></a>

![画面61-7b Domain Admins のメンバーが取得した結果（復号に成功）](../images/captures/VERIFY-60-07-b.png)

**画面61-7b**　Domain Admins のメンバーが取得した結果（復号に成功）

<a id="ch61-screen-verify-52-07-c" name="ch61-screen-verify-52-07-c"></a>

![画面61-7c 読み取り権限のないアカウントでの取得（出力なし）](../images/captures/VERIFY-60-07-c.png)

**画面61-7c**　読み取り権限のないアカウントでの取得（出力なし）

<a id="ch61-screen-verify-52-07-d" name="ch61-screen-verify-52-07-d"></a>

![画面61-7d 読み取り権限はあるが復号主体ではないアカウントでの取得](../images/captures/VERIFY-60-07-d.png)

**画面61-7d**　読み取り権限はあるが復号主体ではないアカウントでの取得

`Set-LapsADReadPasswordPermission` で読み取り権限を与えたうえで、`Get-LapsADPassword -Identity srv01` を `-AsPlainText` なしで権限の異なるアカウントから実行した結果は次のとおりです。

- [画面61-7a](#ch61-screen-verify-52-07-a)：`LAPS-Readers` に読み取り権限を与えた後の `Find-LapsADExtendedRights` の結果で、`ExtendedRightHolders` は `NT AUTHORITY\SYSTEM`、`AD\Domain Admins`、`AD\LAPS-Readers`、`AD\Enterprise Admins`、`BUILTIN\Administrators` の5件です。
- [画面61-7b](#ch61-screen-verify-52-07-b)：Domain Admins のメンバーでの出力で、`Account` が `Administrator`、`Password` が `System.Security.SecureString`、`Source` が `EncryptedPassword`、`DecryptionStatus` が `Success`、`AuthorizedDecryptor` が `AD\Domain Admins` です。
- [画面61-7c](#ch61-screen-verify-52-07-c)：読み取り権限のないアカウント（メンバー サーバーのローカル管理者であるものの、Domain Admins のメンバーではない）で実行した結果で、何も出力されずエラーも出ません。
- [画面61-7d](#ch61-screen-verify-52-07-d)：`LAPS-Readers` のメンバーで Domain Admins ではないアカウント（`helpdesk01`）の結果で、`Account` と `Password` が空、`DecryptionStatus` が `Unauthorized`、`AuthorizedDecryptor` は `AD\Domain Admins` です。

`Find-LapsADExtendedRights` の一覧には、LAPS の読み取り権限として与えた主体も並びます（[画面61-7a](#ch61-screen-verify-52-07-a)）。[画面61-6](#ch61-screen-verify-52-06-a)の広い拡張権限と見た目では区別できないため、名前を確かめます。`Password` が `SecureString` なのは、`-AsPlainText` を付けていないためです。`Source` の `EncryptedPassword` は、暗号化が有効であることを示します。[[3]](#ch61-ref-3) [画面61-7c](#ch61-screen-verify-52-07-c)のように、読み取り権限がなければ機密属性が返らず、エラーなしに出力が空になります（[2.2.2節](#ch61-laps-storage-rights-9f93ed5)）。[画面61-7d](#ch61-screen-verify-52-07-d)のように、読み取り権限があっても復号主体でなければ、暗号文は取得できても `Unauthorized` になります。出力の形が違うので、どちらの層で止まったかを切り分けられます。

<a id="ch61-screen-verify-52-07-e-section" name="ch61-screen-verify-52-07-e-section"></a>

#### 4.2.3 復号主体と履歴の設定がパスワード更新後に現れる結果

[グループ ポリシー管理エディター](../GLOSSARY.md#term-gpo-editor)では、OU にリンクした GPO を開き、`Computer Configuration > Policies > Administrative Templates > System > LAPS` で設定します。OU にリンクした GPO で `ADPasswordEncryptionPrincipal` に `AD\LAPS-Decryptors`、`ADEncryptedPasswordHistorySize` に `2` を設定したうえで、メンバー サーバー（`srv01`）の管理者 PowerShell でポリシーを反映して更新させます。

```powershell
# メンバー サーバー srv01（管理者 PowerShell）で GPO を反映しパスワードを更新させて確認する
gpupdate /target:computer /force
# 新しい復号主体で現在値と履歴1件目を作り、変更前の世代も履歴2件目に残すため2回更新させる
Reset-LapsPassword
Start-Sleep -Seconds 15
Reset-LapsPassword
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\LAPS' | Format-List
Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-LAPS/Operational'; Id=10018} -MaxEvents 1 | Format-List TimeCreated, Id, Message
```

<a id="ch61-screen-verify-52-07-e" name="ch61-screen-verify-52-07-e"></a>

![画面61-7e グループ ポリシーで復号主体と履歴の数を設定し、ローカル管理者のパスワードを更新させる](../images/captures/VERIFY-60-07-e.png)

**画面61-7e**　グループ ポリシーで復号主体と履歴の数を設定し、ローカル管理者のパスワードを更新させる

続いて、`helpdesk02`（`LAPS-Readers`＋`LAPS-Decryptors`）、`helpdesk01`（`LAPS-Readers` のみ）、Domain Admins のメンバーのそれぞれで取得結果を比べます。

```powershell
whoami
Get-LapsADPassword -Identity srv01 -IncludeHistory
```

<a id="ch61-screen-verify-52-07-f" name="ch61-screen-verify-52-07-f"></a>

![画面61-7f 読み取り権限と復号主体の両方を持つアカウントでの取得（履歴を含む）](../images/captures/VERIFY-60-07-f.png)

**画面61-7f**　読み取り権限と復号主体の両方を持つアカウントでの取得（履歴を含む）

<a id="ch61-screen-verify-52-07-g" name="ch61-screen-verify-52-07-g"></a>

![画面61-7g 読み取り権限だけを持つアカウントでの取得（復号主体を変えた後）](../images/captures/VERIFY-60-07-g.png)

**画面61-7g**　読み取り権限だけを持つアカウントでの取得（復号主体を変えた後）

<a id="ch61-screen-verify-52-07-h" name="ch61-screen-verify-52-07-h"></a>

![画面61-7h Domain Admins のメンバーでの取得（復号主体を変えた後、履歴を含む）](../images/captures/VERIFY-60-07-h.png)

**画面61-7h**　Domain Admins のメンバーでの取得（復号主体を変えた後、履歴を含む）

サーバーを置いた OU にリンクした GPO で、`ADPasswordEncryptionPrincipal`（Configure authorized password decryptors）に `AD\LAPS-Decryptors` を、`ADEncryptedPasswordHistorySize`（Configure size of encrypted password history）に 2 を設定します。そのうえで、サーバーの管理者 PowerShell で `gpupdate /target:computer /force` を実行してから `Reset-LapsPassword` で更新させます。結果は次のとおりです。

- [画面61-7e](#ch61-screen-verify-52-07-e)：ポリシーのレジストリ値に復号主体の `AD\LAPS-Decryptors` と履歴の数 2 が現れ、更新のイベント 10018 が 20:01:07 に記録されています。
- [画面61-7f](#ch61-screen-verify-52-07-f)：`LAPS-Readers` と `LAPS-Decryptors` の両方のメンバー（`helpdesk02`）が `Get-LapsADPassword -Identity srv01 -IncludeHistory` を実行した結果で、3件が返ります。現在のパスワード（20:01:07）と 1つ前の履歴（20:00:50）は `DecryptionStatus` が `Success`、`AuthorizedDecryptor` が `AD\LAPS-Decryptors` で、`Source` は現在のものが `EncryptedPassword`、履歴が `EncryptedPasswordHistory` です。残る 1件の履歴（19:58:48）はポリシーを変える前に作られたもので、`AuthorizedDecryptor` が `AD\Domain Admins` のため、このアカウントでは `Unauthorized` になり `Account` と `Password` が空になります。
- [画面61-7g](#ch61-screen-verify-52-07-g)：読み取り権限だけを持つ `helpdesk01` が現在のパスワードを取得した結果で、`Unauthorized` のまま、`AuthorizedDecryptor` が `AD\LAPS-Decryptors` に変わっています。
- [画面61-7h](#ch61-screen-verify-52-07-h)：Domain Admins のメンバーの結果で、現在のパスワードと 20:00:50 の履歴は `Unauthorized`（`AuthorizedDecryptor` は `AD\LAPS-Decryptors`）、19:58:48 の履歴だけが `Success`（`AD\Domain Admins`）になります。

[画面61-7f](#ch61-screen-verify-52-07-f)〜[画面61-7h](#ch61-screen-verify-52-07-h)の比較で分かるのは、復号できる主体が保存した世代ごとに異なることです。

暗号化バックアップ（`ADPasswordEncryptionEnabled`）のオン／オフと、読取者の権限ごとの結果は、次の表のとおりです。

| 設定・権限の状態 | AD に保存される属性 | `Get-LapsADPassword` の結果 | 確認できる違い |
| --- | --- | --- | --- |
| **暗号化オフ（`ADPasswordEncryptionEnabled = 0`）** | 平文の `msLAPS-Password`（履歴は保存不可） | 読み取り権限があれば復号主体に関係なく取得できる | `Source` が `CleartextPassword`。復号主体の分離が働かない |
| **暗号化オン（`1`）・読み取り権限なし** | 暗号文の `msLAPS-EncryptedPassword` | 出力なし（エラーも出ない） | 機密属性が返らない（[画面61-7c](#ch61-screen-verify-52-07-c)） |
| **暗号化オン（`1`）・読み取り権限のみ（復号主体外）** | 暗号文の `msLAPS-EncryptedPassword` | `DecryptionStatus : Unauthorized`（`Password` は空） | `AuthorizedDecryptor` に復号可能な主体名が表示される（[画面61-7d](#ch61-screen-verify-52-07-d)・[画面61-7g](#ch61-screen-verify-52-07-g)） |
| **暗号化オン（`1`）・読み取り権限＋復号主体一致** | 暗号文の `msLAPS-EncryptedPassword`（履歴設定時は `History` も） | `DecryptionStatus : Success`（`SecureString` を取得） | 新設定前に作られた旧世代の履歴は旧復号主体だけが復号可能（[画面61-7f](#ch61-screen-verify-52-07-f)・[画面61-7h](#ch61-screen-verify-52-07-h)） |

いまのポリシーの値だけでは、すでに保存された履歴の復号主体は分かりません。日常の点検では、まず OU の読み取り権、適用中のポリシー、更新のイベントと期限を照合します。復号そのものを確かめる必要がある場合も、試験用の端末で結果の成否だけを記録し、パスワードの値はログや作業記録に残さないでください。

試験が終わったら、付与した読み取り権限の ACE を削除し、GPO の復号主体と履歴の設定を未構成に戻します。

```powershell
# 確認後、試験用に付与した読み取り権限 ACE を削除し、GPO の復号主体・履歴設定を未構成に戻す
$ou = 'OU=Pilot Servers,DC=ad,DC=example,DC=com'
dsacls $ou /R 'AD\LAPS-Readers'
$gpo = '<OU にリンクした GPO の名前>'
$key = 'HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\LAPS'
Remove-GPRegistryValue -Name $gpo -Key $key -ValueName 'ADPasswordEncryptionPrincipal'
Remove-GPRegistryValue -Name $gpo -Key $key -ValueName 'ADEncryptedPasswordHistorySize'
# srv01 で gpupdate /target:computer /force を実行して反映する
```

<a id="ch61-observe-laps-rotation" name="ch61-observe-laps-rotation"></a>

### 4.3 LAPS のポリシー設定、有効期限の前倒し、認証後アクションによる更新を確認する

AD 上で有効期限を早めた時点ではまだパスワードは変わらず、管理対象サーバーがポリシーを処理して初めて AD への保存とローカル アカウントの更新が行われます（[2.3節](#ch61-laps-rotation)）。ポリシー設定、AD の記録、サーバーのイベント、ローカル ユーザーの更新時刻を照合すると、有効期限を現在時刻に早めてから更新が完了するまでの順序を追えます。`Set-LapsADPasswordExpirationTime` と `Invoke-LapsPolicyProcessing` を実行すると対象サーバーのローカル管理者パスワードが即時に更新されるため、試験対象のサーバー（`srv01`）で試してください。

<a id="ch61-screen-verify-52-08-a-section" name="ch61-screen-verify-52-08-a-section"></a>

#### 4.3.1 グループ ポリシー管理エディターの LAPS ノードの設定一覧

<a id="ch61-screen-verify-52-08-a" name="ch61-screen-verify-52-08-a"></a>

![画面61-8a グループ ポリシー管理エディターの LAPS ノードの設定一覧](../images/captures/VERIFY-60-08-a.png)

**画面61-8a**　グループ ポリシー管理エディターの LAPS ノードの設定一覧

<a id="ch61-screen-verify-52-08-b" name="ch61-screen-verify-52-08-b"></a>

![画面61-8b LAPS のバックアップ先の設定](../images/captures/VERIFY-60-08-b.png)

**画面61-8b**　LAPS のバックアップ先の設定

<a id="ch61-screen-verify-52-08-c" name="ch61-screen-verify-52-08-c"></a>

![画面61-8c LAPS のパスワードの設定](../images/captures/VERIFY-60-08-c.png)

**画面61-8c**　LAPS のパスワードの設定

<a id="ch61-screen-verify-52-08-d" name="ch61-screen-verify-52-08-d"></a>

![画面61-8d LAPS のパスワード暗号化の設定](../images/captures/VERIFY-60-08-d.png)

**画面61-8d**　LAPS のパスワード暗号化の設定

サーバーを置いた OU にリンクした GPO を Group Policy Management Editor で開きます。`Computer Configuration > Policies > Administrative Templates > System > LAPS` を選ぶと、[画面61-8a](#ch61-screen-verify-52-08-a)のようになります（UI は英語版です）。10件の設定のうち `Enable password encryption`、`Configure password backup directory`、`Password Settings` の3件が `Enabled` で、残りは `Not configured` です。[画面61-8b](#ch61-screen-verify-52-08-b)ではバックアップ先が `Active Directory`、[画面61-8c](#ch61-screen-verify-52-08-c)では `Password Age (Days)` が 30 になっています。[画面61-8d](#ch61-screen-verify-52-08-d)では `Enable password encryption` が `Enabled` です。[画面61-8c](#ch61-screen-verify-52-08-c)の `Password Length` 14 と `Passphrase Length` 6 は、値を変更せずに有効化したときにエディターが入れる初期値であり、未構成時の既定値と同じです[[6]](#ch61-ref-6)。なお、パスフレーズは Windows 11 24H2／Windows Server 2025 以降で対応し、`PasswordComplexity` に 6〜8 を選んだときだけ使われます[[6]](#ch61-ref-6)。

<a id="ch61-screen-verify-52-09-a-section" name="ch61-screen-verify-52-09-a-section"></a>

#### 4.3.2 更新前後の AD の記録と Operational ログ

パスワードが有効期限内にある通常状態と、`Set-LapsADPasswordExpirationTime` で期限切れにして即時更新させた後の動作の違いを、イベントビューアーと `Get-LapsADPassword` で比較します。

管理対象サーバー（`srv01`）でイベント ビューアー（`eventvwr.msc`）を開きます。左ツリーから **Applications and Services Logs**（アプリケーションとサービス ログ）→ **Microsoft** → **Windows** → **LAPS** → **Operational** を選びます。右ペインの **Filter Current Log...**（現在のログをフィルター）でイベント ID に **`10018`** を指定すると、AD への新しいパスワードの保存が完了した履歴を確認できます。

```powershell
# 有効期限の前倒しの前後に実行して AD 側の更新時刻と有効期限を確認する例
Get-LapsADPassword -Identity srv01
Set-LapsADPasswordExpirationTime -Identity srv01
Invoke-LapsPolicyProcessing
Get-LapsADPassword -Identity srv01
```

<a id="ch61-screen-verify-52-09-a" name="ch61-screen-verify-52-09-a"></a>
<a id="ch61-screen-verify-52-09-b" name="ch61-screen-verify-52-09-b"></a>
<a id="ch61-screen-verify-52-09-c" name="ch61-screen-verify-52-09-c"></a>

![画面61-9a イベントビューアーにおけるイベント 10018 の詳細](../images/captures/VERIFY-60-09-c.png)

**画面61-9a**　イベントビューアーにおけるイベント 10018 の詳細

[画面61-9a](#ch61-screen-verify-52-09-c)のイベント 10018 と、更新サイクルで前後に出る主要イベントは次の表のとおりです。

| イベント ID | ログ名 | ソース | レベル | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- | --- |
| `10003` / `10053` | `Microsoft-Windows-LAPS/Operational` | `LAPS` | `Information` | 定期処理の開始（`10003`）または管理者要求による開始（`10053`） | LAPS ポリシー処理が開始された |
| `10016` | `Microsoft-Windows-LAPS/Operational` | `LAPS` | `Information` | 現在のパスワードはまだ有効期限内であり更新不要 | **期限内（リセット前）**はここで終わり、`10018` は出ない |
| **`10018`** | `Microsoft-Windows-LAPS/Operational` | `LAPS` | `Information` | `LAPS successfully updated Active Directory with the new password.` | **有効期限の前倒し後**に新しいパスワードの AD 保存が完了した（[画面61-9a](#ch61-screen-verify-52-09-c)） |
| `10020` | `Microsoft-Windows-LAPS/Operational` | `LAPS` | `Information` | `LAPS successfully updated the local admin account with the new password.` | AD 保存に続いて端末内のローカル管理者アカウントの更新も完了した[[13]](#ch61-ref-13) |
| `10004` | `Microsoft-Windows-LAPS/Operational` | `LAPS` | `Information` | `LAPS policy processing succeeded.` | 1回のポリシー処理サイクルがエラーなく終わった |

<a id="ch61-screen-verify-52-09-d" name="ch61-screen-verify-52-09-d"></a>

有効期限を前倒しする前と後で、LAPS の動作と記録は次のように変わります。

| 状態 | `LAPS/Operational` のイベント | AD の `PasswordUpdateTime` / `ExpirationTimestamp` | ローカルの `PasswordLastSet` |
| --- | --- | --- | --- |
| **有効期限の前倒し前（期限内）** | `10003` → `10016`（更新不要）→ `10004`。`10018` は記録されない | 前回更新時の時刻と 30日後の期限のまま変わらない | 前回更新時のまま変わらない |
| **有効期限の前倒し後（`Set-LapsADPasswordExpirationTime`＋処理実行）** | `10053` → `10055`（使用 DC）→ **`10018`**（AD 保存完了）→ `10020`（ローカル更新完了）→ `10004` | `Get-LapsADPassword` の `PasswordUpdateTime` が更新時刻、`ExpirationTimestamp` が 30日後へ進む（出力項目の形は[画面61-7b](#ch61-screen-verify-52-07-b)と同様） | `Get-LocalUser`（RID `-500`）の `PasswordLastSet` も同じ時刻へ更新される |

このように、パスワードの平文を画面に出さなくても、イベント `10018`・`10020` と AD・ローカル双方の更新時刻を照合することで、ディレクトリ保存とローカル更新の両方が終わったことを確かめられます。

<a id="ch61-observe-laps-post-auth" name="ch61-observe-laps-post-auth"></a>

#### 4.3.3 認証後アクションによる即時更新

通常の30日サイクルとは別に、管理対象のローカル管理者アカウントが使用（認証）されたことを契機に、猶予時間後に自動でリセットする事後認証のリセット（認証後アクション、Post-authentication actions）の動作も `srv01` で確かめます。事前状態の `msLAPS-PasswordExpirationTime = 2026/12/15 20:27:09` に対し、一時ポリシーで `PostAuthenticationResetDelay = 1`（時間）、`PostAuthenticationActions = 0x3` を適用し、管理対象のローカル `Administrator` で認証したうえで猶予時間が満了した結果が[画面61-10](#ch61-screen-verify-60-21)です。

> [!WARNING]
> 認証後アクション（`PostAuthenticationActions = 3`）は猶予時間満了時に管理対象アカウントのパスワードを即時リセットし、該当セッションをサインアウトさせます。試験対象のサーバー（`srv01`）だけで実行し、確認後に一時ポリシーを元の GPO 値へ戻してください。

イベントは、イベント ビューアー（`eventvwr.msc`）で確認します。左ツリーの **Applications and Services Logs** → **Microsoft** → **Windows** → **LAPS** → **Operational** を開き、右ペインの **Filter Current Log...** で **XML** タブの **Edit query manually** を選んで、次の XPath を入力します。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。猶予の予約（`10041`）、満了（`10042`）、リセット完了（`10044`）、AD 保存（`10018`）、ローカル更新（`10020`）に絞り込めます。

```text
*[System[(EventID=10041 or EventID=10042 or EventID=10044 or EventID=10018 or EventID=10020)]]
```

次のコードは、有効期限の前後と、イベントの時刻を突き合わせるための例です。

```powershell
# 事後認証のリセットの前後で有効期限と LAPS/Operational イベント連鎖を確認する例
$dc = 'dc01.ad.example.com'
$lapsKey = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\LAPS'

# 事前状態の有効期限を確認
(Get-LapsADPassword -Identity 'srv01' -DomainController $dc).ExpirationTimestamp

# 一時ポリシーとして猶予 1 時間・認証後アクション 3（パスワード リセット＋サインアウト）を適用
Set-ItemProperty -Path $lapsKey -Name 'PostAuthenticationResetDelay' -Value 1 -Type DWord
Set-ItemProperty -Path $lapsKey -Name 'PostAuthenticationActions' -Value 3 -Type DWord
Invoke-LapsPolicyProcessing

# 管理対象のローカル Administrator で認証し、猶予（1 時間）が満了するのを待ってから、イベント連鎖を確認
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-LAPS/Operational'; Id = 10041,10042,10051,10018,10020,10044,10073,10077,10084,10074 } -MaxEvents 20 |
    Sort-Object TimeCreated |
    Select-Object TimeCreated, Id, Message

# 更新後の有効期限が先へ進んだことを確認
(Get-LapsADPassword -Identity 'srv01' -DomainController $dc).ExpirationTimestamp

# 後片付け：一時設定を削除して元の GPO 値を再適用
Remove-ItemProperty -Path $lapsKey -Name 'PostAuthenticationResetDelay', 'PostAuthenticationActions' -ErrorAction SilentlyContinue
gpupdate /target:computer /force
```

<a id="ch61-screen-verify-60-21" name="ch61-screen-verify-60-21"></a>

![画面61-10 Windows LAPS の事後認証のリセット（PostAuthenticationResetDelay）による即時更新とイベント連鎖](../images/captures/VERIFY-60-21.png)

**画面61-10**　Windows LAPS の事後認証のリセット（PostAuthenticationResetDelay）による即時更新とイベント連鎖

| 時刻 | `LAPS/Operational` のイベント連鎖 | 確認できる動作 |
| --- | --- | --- |
| `13:55:16` | `10041` | 管理対象アカウントの認証成功を検知し、猶予時間後に認証後アクションを実行するバックグラウンド タスクを予約 |
| `13:55:32` | `10042` → `10051` → `10018` → `10020` → `10044` | `10041` に記録された猶予の期限に達して `10042` が記録され、続けて AD 保存（`10018`）とローカル アカウント更新（`10020`）を経てリセット完了（`10044`） |
| `13:55:32` | `10073` → `10077` → `10084` → `10074` | 構成済みの認証後アクションを実行（対話セッション `0` 件・ファイル共有セッション `0` 件を確認して完了） |

[画面61-10](#ch61-screen-verify-60-21)の末尾が示すとおり、認証後アクションが完了した時点で `msLAPS-PasswordExpirationTime` は `2026/12/15 20:27:09` から `2027/01/01 13:55:32` へ進み、通常の30日満了を待たずにパスワードが即時更新されています。`10041` には猶予の期限（`Password reset timer deadline`）が記録され、その期限に達したときに `10042` が記録されます[[13]](#ch61-ref-13)。この画面では `10041` から `10042` までが16秒で、猶予に設定した1時間より短くなっています。

<a id="ch61-observe-laps-10031-and-expiration" name="ch61-observe-laps-10031-and-expiration"></a>
<a id="ch61-observe-dc-laps-dsrm-attributes" name="ch61-observe-dc-laps-dsrm-attributes"></a>

### 4.4 DC の DSRM バックアップ属性と LAPS/Operational ログを確認する

DC のイベントビューアーで毎時の処理完了イベント（`10004`）と手動変更の拒否イベント（`10031`、[3.1.1節](#ch61-laps-rotation-safeguards-d2fc7ef)）を確かめ、あわせて DC のコンピューター オブジェクトの DSRM バックアップ属性を確認します（スキーマ NC 上の属性定義は[2.4.1節](#ch61-observe-laps-dsrm-schema-attr)）。

<a id="ch61-observe-dc-laps-dsrm-detail" name="ch61-observe-dc-laps-dsrm-detail"></a>

#### 4.4.1 DC の LAPS/Operational ログと DSRM バックアップ属性

DC 上でイベント ビューアー（`eventvwr.msc`）を開き、**Applications and Services Logs**（アプリケーションとサービス ログ）→ **Microsoft** → **Windows** → **LAPS** → **Operational** を選びます。続いて、**Filter Current Log...**（現在のログをフィルター）を使い、イベント ID に **`10003,10004`**（手動変更拒否も合わせて見る場合は `10003,10004,10031`）を指定します。

<a id="ch61-screen-verify-52-14" name="ch61-screen-verify-52-14"></a>

![画面61-11a イベントビューアーで見た DC の LAPS/Operational ログ（イベント 10004）](../images/captures/VERIFY-60-14.png)

**画面61-11a**　イベントビューアーで見た DC の LAPS/Operational ログ（イベント 10004）

[画面61-11a](#ch61-screen-verify-52-14)に記録されたイベントと、DSRM 手動変更拒否イベント `10031` の読み方は次の表のとおりです。

| イベント ID | ログ名 | ソース | レベル | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- | --- |
| `10003` | `Microsoft-Windows-LAPS/Operational` | `LAPS` | `Information` | `LAPS policy processing is now starting.` | DC の毎時ポリシー処理が開始した |
| **`10004`** | `Microsoft-Windows-LAPS/Operational` | `LAPS` | `Information` | `LAPS policy processing succeeded.` | ポリシー処理がエラーなく終わった（画面では `2026/11/27 13:47:40`。更新が走ったかは `10018` で別に確認） |
| `10031` | `Microsoft-Windows-LAPS/Operational` | `LAPS` | `Warning` | 管理対象アカウント（DSRM 含む）に対する手動のパスワード変更をブロック | 0件なら通常運用。出ている場合は誰かが `ntdsutil` などで手動上書きを試みたサイン |

あわせて、DC のコンピューター オブジェクトに DSRM の暗号化データが入っているかを確認するコマンド例と結果が[画面61-11b](#ch61-screen-verify-52-19)です（平文は復号・表示せず存在の有無だけ判定します）。

```powershell
Get-ADComputer dc01 -Properties msLAPS-PasswordExpirationTime,msLAPS-EncryptedDSRMPassword |
    Select-Object Name,msLAPS-PasswordExpirationTime,@{N='HasDsrmBlob';E={$null -ne $_.'msLAPS-EncryptedDSRMPassword'}} |
    Format-List
```

<a id="ch61-screen-verify-52-19" name="ch61-screen-verify-52-19"></a>

![画面61-11b ドメイン コントローラーの msLAPS-PasswordExpirationTime・HasDsrmBlob と LAPS/Operational ログ](../images/captures/VERIFY-60-19.png)

**画面61-11b**　ドメイン コントローラーの msLAPS-PasswordExpirationTime・HasDsrmBlob と LAPS/Operational ログ

<a id="ch61-screen-verify-52-19-ev" name="ch61-screen-verify-52-19-ev"></a>

![画面61-11c イベントビューアーで見た LAPS/Operational イベント 10018 のプロパティ（DSRM パスワード バックアップ・全般タブ）](../images/captures/VERIFY-60-19-ev.png)

**画面61-11c**　イベントビューアーで見た LAPS/Operational イベント 10018 のプロパティ（DSRM パスワード バックアップ・全般タブ）

イベントビューアーの `Applications and Services Logs` → `Microsoft` → `Windows` → `LAPS` → `Operational` で、毎時処理（`10004`）・DSRM パスワード保存（`10018`）・手動変更拒否（`10031`）を絞り込む XPath 1.0 式（`Get-WinEvent -FilterXPath` と共通）は次のとおりです。

```xml
*[System[(EventID=10004 or EventID=10018 or EventID=10031)]]
```

[画面61-11b](#ch61-screen-verify-52-19)では、`DC01` の `msLAPS-PasswordExpirationTime` に FILETIME 形式の整数値（`134412489256699857`）が入り、`HasDsrmBlob` が `True` になっています。対応する DSRM パスワードの AD バックアップ記録をイベントビューアーの［イベントのプロパティ］（［全般］タブ）で確認した画面が[画面61-11c](#ch61-screen-verify-52-19-ev)（イベント `10018`）です。`ADBackupDSRMPassword` ポリシーのオン／オフによる違いは次のとおりです。

| `ADBackupDSRMPassword` の設定 | `msLAPS-EncryptedDSRMPassword` | `ntdsutil` などでの手動 DSRM 変更 | `LAPS/Operational` ログ |
| --- | --- | --- | --- |
| **オフ（未構成／`0`）** | 空（`HasDsrmBlob : False`）。LAPS は DSRM を管理しない | 手動変更がそのまま通る | DSRM バックアップは行われず、`10003`/`10004` のみ記録 |
| **オン（`1`＋暗号化有効＋DFL 2016 以上）** | 暗号化済みデータが保存される（`HasDsrmBlob : True`） | `ERROR_POLICY_CONTROLLED_ACCOUNT` で拒否 | 保存時に `10018`、手動変更の試行時に **`10031`** が記録される |

このように、DSRM パスワードを復号して画面へ露出させることなく、AD への暗号化バックアップと毎時処理の正常性を確かめられます。

<a id="ch61-observe-laps-state-and-diagnostics" name="ch61-observe-laps-state-and-diagnostics"></a>

### 4.5 LAPS\State レジストリキーと Get-LapsDiagnostics の動作を確認する

管理対象サーバーがローカルに記録する `CurrentVersion\LAPS\State` レジストリ値（OS ロールバック検出用のパスワード世代 GUID など、[3.1.2節](#ch61-laps-rotation-safeguards-8e0596f)）と、診断収集コマンドレット `Get-LapsDiagnostics` の出力（[2.5節](#ch61-laps-rollout-diagnostics)）を確認します。

> [!NOTE]
> レジストリの参照だけではファイルは作られませんが、`Get-LapsDiagnostics` は内部で `Invoke-LapsPolicyProcessing` を実行したうえで、実行ユーザーの `%TEMP%\LapsDiagnostics` 配下に設定・イベントログをまとめた `.zip` ファイルを書き出します。確認後は生成された `.zip` ファイルを削除し、不要な診断アーカイブを端末上に残さないでください。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\LAPS\State' -ErrorAction SilentlyContinue | Format-List
Get-LapsDiagnostics -ErrorAction SilentlyContinue | Select-Object -First 6
# 確認後、生成された診断アーカイブを削除する
Remove-Item "$env:TEMP\LapsDiagnostics\*" -Recurse -Force -ErrorAction SilentlyContinue
```

<a id="ch61-screen-verify-52-17" name="ch61-screen-verify-52-17"></a>

![画面61-12 メンバー サーバーの LAPS\State レジストリと Get-LapsDiagnostics 出力](../images/captures/VERIFY-60-17.png)

**画面61-12**　メンバー サーバーの LAPS\State レジストリと Get-LapsDiagnostics 出力

[画面61-12](#ch61-screen-verify-52-17)の上段では、`LAPS\State` キーに `LastPasswordVersion`（AD の `msLAPS-CurrentPasswordVersion` と照合してスナップショット巻き戻しを検知するための GUID）、`PolicySource : 2`（グループ ポリシー由来）、`LastAccountRidUpdated : 500`（組み込みローカル管理者）、`LastEncryptionTargetSid`（末尾 `-512`＝Domain Admins）、およびスキーマ検証済みを表す `NewADSchemaValidated : 1`・`CurrentPasswordVersionAttributeValidated : 1` が記録されています。下段では `Get-LapsDiagnostics` が一時フォルダー配下に診断 `.zip` を出力したパスを返しており、調査後に削除すべき対象ファイルの位置を確認できます。

<a id="ch61-troubleshoot-no-rotation" name="ch61-troubleshoot-no-rotation"></a>

### 4.6 期限を変更したのに更新されないときの切り分け

AD 上の有効期限を早めても、管理対象サーバーがポリシーを処理するまでパスワードは変わりません（[2.3節](#ch61-laps-rotation)）。更新されないときは、パスワードの値を取得せず、`Microsoft-Windows-LAPS/Operational` ログのイベントで、処理が動いたか、期限に達したと判断されたか、AD とローカルの更新が終わったかを順に確かめます。

| 確かめること | 見るイベントと値 | 分かることと次に見る点 |
| --- | --- | --- |
| 処理が動いたか | `10003`（定期処理の開始）、`10053`（`Invoke-LapsPolicyProcessing` による管理者要求） | 出ていなければ、サーバーがオンラインか、処理周期（毎時）を過ぎたかを確かめます。保存先が Entra のときは、AD の期限属性を変更しても更新されません（[2.3節](#ch61-laps-rotation)） |
| 期限に達したと判断されたか | `10016` と、`Get-LapsADPassword` の `ExpirationTimestamp` | `10016` は現在のパスワードがまだ期限内で更新不要と判断したことを示します。`ExpirationTimestamp` が現在時刻まで早まっているかを確かめます |
| AD へ保存できたか | `10018`（[画面61-9a](#ch61-screen-verify-52-09-c)） | 出ていなければ、AD との通信、SELF の権限、復号主体の名前の解決（`10035`）を確かめます（[2.2.3節](#ch61-laps-storage-rights-3875786)、[2.5.1節](#ch61-laps-rollout-diagnostics-24a2417)） |
| ローカルを更新できたか | `10020`、ローカルの `PasswordLastSet` | `10018` が出ているのに `10020` が出ないときは、ローカルの `PasswordLastSet` と、同じログの警告・エラーのイベントを確かめます |

<a id="ch61-summary" name="ch61-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| Windows LAPS は何を防ぐ仕組みか | 同じローカル管理者のパスワードを複数のデバイスで使い回したときに、1台の侵害がほかのデバイスへ広がる横展開を防ぎます。ドメインの特権グループやコントロール プレーンを直接守る仕組みではないため、特権アクセスの保護（第60章）と組み合わせて使います。 | [1.1節](#ch61-overview-laps)、[2.1節](#ch61-laps-platform) |
| OU に対する `Find-LapsADExtendedRights` の主体と、暗号化パスワードを復号できる主体はどう違うか | 拡張権限は機密属性の暗号文を読み取れる委任を示しますが、平文への復号には暗号化時点で指定された復号主体（`ADPasswordEncryptionPrincipal`）の権限が別に必要です。 | [2.2節](#ch61-laps-storage-rights)、[4.2節](#ch61-observe-laps-storage-rights) |
| 使われたパスワードや、巻き戻したデバイスのパスワードは、どう更新されるか | 管理対象アカウントが認証に使われたことを検出し、猶予（既定は24時間）の後に更新します。OS の巻き戻しは、AD とローカルの世代を表す GUID の食い違いで検出し、すぐに更新します。巻き戻しの検出は、保存先が AD のときだけ働きます。 | [2.3節](#ch61-laps-rotation)、[3.1節](#ch61-laps-rotation-safeguards) |
| 全 DC が停止したとき、DSRM のパスワードを AD への問い合わせで取り出せないのはなぜか | DSRM のパスワードは稼働中の AD に暗号化して保存されており、DC が1台でも使えれば取得できますが、全 DC が停止すると問い合わせる先がないためです。この場合に備えて、取り出す経路を回復手順に含めておきます。 | [2.4節](#ch61-dsrm-recovery) |
| LAPS の Operational ログにおけるイベント `10004` とイベント `10018` は何を区別するか | `10004` はポリシー処理サイクルの正常完了を示し、`10018` は新しいパスワードが実際に AD へ保存されたことを示します（期限内なら `10016` となり `10018` は出ません）。 | [2.3節](#ch61-laps-rotation)、[4.3節](#ch61-observe-laps-rotation) |

機密属性の LDAP 検索条件は[第17章 2.8.2節](17-directory-search.md#ch17-search-visibility-5317d18)、Windows LAPS の暗号化に要るドメイン機能レベルは[第23章 3.2節](23-functional-levels.md#ch23-feature-requirements)で扱っています。コントロール プレーンへ届く特権アクセスの保護は[第60章](60-privileged-access.md#ch60-overview)、全 DC 停止や侵害時の DSRM を用いたフォレスト回復は[第66章 3.2節](66-post-compromise-forest-recovery.md#ch66-first-dc-restore)、症状からの切り分けは[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)にあります。

<a id="ch61-references" name="ch61-references"></a>

## 参考資料
- [1] <a id="ch61-ref-1" name="ch61-ref-1"></a>Windows LAPS overview（対応する OS、参加状態の制約、AD と Entra への同時バックアップ不可、追加機能）。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-overview
- [2] <a id="ch61-ref-2" name="ch61-ref-2"></a>Windows LAPS architecture（毎時処理、暗号化、復号主体、DSRM、ロールバック検出）。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-concepts-overview
- [3] <a id="ch61-ref-3" name="ch61-ref-3"></a>Get started with Windows LAPS and Windows Server Active Directory（DFL と DC OS、SELF・読取・期限管理の権限、機密属性）。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-scenarios-windows-server-active-directory
- [4] <a id="ch61-ref-4" name="ch61-ref-4"></a>Service overview and network port requirements。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [5] <a id="ch61-ref-5" name="ch61-ref-5"></a>Get started with Windows LAPS in legacy Microsoft LAPS emulation mode（レガシ CSE がない場合の動作、ネイティブ ポリシーの優先、互換保存の制約）。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-scenarios-legacy
- [6] <a id="ch61-ref-6" name="ch61-ref-6"></a>Configure policy settings for Windows LAPS（ポリシーのルート キー、既定値、事後認証の動作）。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-management-policy-settings
- [7] <a id="ch61-ref-7" name="ch61-ref-7"></a>LAPS CSP（事後認証の動作の限界、ADPasswordEncryptionPrincipal）。https://learn.microsoft.com/en-us/windows/client-management/mdm/laps-csp
- [8] <a id="ch61-ref-8" name="ch61-ref-8"></a>Mark an attribute as confidential in Windows Server 2003 Service Pack 1（KB922836。機密属性と CONTROL_ACCESS）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/mark-attribute-as-confidential
- [9] <a id="ch61-ref-9" name="ch61-ref-9"></a>Windows LAPS troubleshooting guidance（イベント 10035 と復号主体解決失敗）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/windows-laps-troubleshooting-guidance#event-id-10035
- [10] <a id="ch61-ref-10" name="ch61-ref-10"></a>Security identifiers（よく知られた SID `S-1-5-113`・`S-1-5-114`）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-security-identifiers
- [11] <a id="ch61-ref-11" name="ch61-ref-11"></a>Block the remote use of local accounts in Windows（`S-1-5-113` と `S-1-5-114`、フェールオーバー クラスターの `CLIUSR`）。https://learn.microsoft.com/en-us/troubleshoot/sql/database-engine/security/block-remote-use-local-accounts
- [12] <a id="ch61-ref-12" name="ch61-ref-12"></a>Windows LAPS schema and rights extensions for Windows Server Active Directory（属性定義と ms-LAPS-Encrypted-Password-Attributes）。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-technical-reference
- [13] <a id="ch61-ref-13" name="ch61-ref-13"></a>Use Windows LAPS event logs（イベント 10018・10020・10031）。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-management-event-log
- [14] <a id="ch61-ref-14" name="ch61-ref-14"></a>Get-LapsADPassword（`-Port` と `-RecoveryMode` の説明）。https://learn.microsoft.com/en-us/powershell/module/laps/get-lapsadpassword

[前の章：第60章](60-privileged-access.md)｜[目次](../README.md#章一覧)｜[次の章：第62章](62-security-attacks-defense-tier-model.md)
