# 特権アクセスの保護の仕組み

[前の章：第59章](59-passwordless-public-key-auth.md)｜[目次](../README.md#章一覧)｜[次の章：第61章](61-windows-laps.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と現行 Windows クライアントです。Windows Server 2016、2019、2022 との対応条件の違いも扱います。

<a id="ch60-key-points" name="ch60-key-points"></a>

**この章のキーポイント**

- 特権の範囲は管理者グループの所属だけでは決まりません。[ドメイン コントローラー](../GLOSSARY.md#term-dc)（DC）を変更できる仮想化基盤や、DC のバックアップを扱う基盤も保護の対象になります。
- [特権アクセスワークステーション](../GLOSSARY.md#term-paw)（PAW）は接続元、Just-In-Time（[JIT](../GLOSSARY.md#term-jit)）は時間、[Just Enough Administration](../GLOSSARY.md#term-jea)（JEA）は操作範囲、[Protected Users](../GLOSSARY.md#term-protected-users) は資格情報の露出という異なる面を制限します。
- Protected Users に入れたアカウントは、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）認証、キャッシュ ログオン、DES／RC4 を使えなくなり、チケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)） の有効期間が240分に固定されます。サービス アカウント、コンピューター アカウント、緊急用アカウントは入れません。

**目次**

- [1. 概要：特権アクセスの保護とは](#ch60-overview)
  - [1.1 特権アクセスの保護とは何か](#ch60-overview-d51b5bd)
  - [1.2 特権アクセスを4つの面に分けて守る理由](#ch60-ov-why)
  - [1.3 全体像](#ch60-ov-flow)
- [2. 基本：特権アクセスを分離して守る仕組み](#ch60-basics)
  - [2.1 特権アクセスの範囲とコントロール プレーン](#ch60-privileged-control-plane)
  - [2.2 クリーンソース（信頼できる起点）と PAW](#ch60-trusted-admin-workstations)
  - [2.3 JIT と JEA をどこへ使うか](#ch60-jit-jea)
  - [2.4 Protected Users の用途と境界](#ch60-protected-users)
  - [2.5 状態の確認に使う値とコマンド](#ch60-observations)
- [3. 詳細：RDP の資格情報の保護、要塞フォレスト、認証ポリシーと設定値](#ch60-details)
  - [3.1 RDP の接続先に資格情報を渡さない方式](#ch60-rdp-credentials)
  - [3.2 MIM PAM の要塞フォレストとシャドウ プリンシパル](#ch60-mim-pam-bastion)
  - [3.3 認証ポリシーと認証ポリシー サイロ](#ch60-authentication-policies)
  - [3.4 設定値・既定値・上限の一覧](#ch60-settings-limits)
- [4. 実機で確かめる：特権アクセスの保護の動作と設定による違い](#ch60-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch60-ho-tools)
  - [4.2 Restricted Admin の設定と接続動作の違いを確認する](#ch60-observe-trusted-admin-workstations)
  - [4.3 期限付きのグループ所属と JEA の操作範囲を確認する](#ch60-observe-jit-jea)
  - [4.4 Protected Users の所属変更とチケットの有効期間を確認する](#ch60-observe-protected-users)
- [まとめ](#ch60-summary)
- [参考資料](#ch60-references)

<a id="ch60-overview" name="ch60-overview"></a>

## 1. 概要：特権アクセスの保護とは

<a id="ch60-overview-d51b5bd" name="ch60-overview-d51b5bd"></a>
<a id="ch60-overview-86d94d2" name="ch60-overview-86d94d2"></a>
<a id="ch60-overview-3c5f205" name="ch60-overview-3c5f205"></a>

### 1.1 特権アクセスの保護とは何か

[第58章](58-certificate-account-mapping.md#ch58-overview)と[第59章](59-passwordless-public-key-auth.md#ch59-overview)の認証の仕組みを受け、本章では、認証基盤そのものを変更できる特権アクセスを守る仕組みを扱います。

特権アクセスとは、DC、仮想化基盤、バックアップ、[グループポリシー](../GLOSSARY.md#term-group-policy)、公開鍵基盤（PKI）など、ディレクトリ全体の認証と認可に影響する対象を変更できる経路を指します。この経路を守るために、Windows と [AD DS](../GLOSSARY.md#term-ad-ds) には次の4つのコンポーネントが用意されています[[1]](#ch60-ref-1)[[2]](#ch60-ref-2)[[3]](#ch60-ref-3)[[4]](#ch60-ref-4)。

| コンポーネント | 制限する対象 | 主な役割 |
|---|---|---|
| クリーンソースと PAW | 接続元端末 | 日常業務から分離した管理専用端末を起点にし、入力や資格情報の窃取を防ぐ |
| JIT（期限付き所属など） | 権限を持つ時間 | 必要な時間だけ特権グループへ所属させ、常設の管理者権限を減らす |
| JEA | 実行できる操作 | 接続先エンドポイントで許可するコマンドと引数だけを代理実行させる |
| Protected Users | 資格情報の露出 | NTLM とキャッシュ ログオンを拒否し、チケット有効期間を短縮する |

4つのコンポーネントは侵害の波及を面ごとに抑えますが、単体では防げないこともあります[[2]](#ch60-ref-2)[[4]](#ch60-ref-4)[[5]](#ch60-ref-5)。

| 保証すること | 単体では保証しないこと |
|---|---|
| 接続元・時間・操作・資格情報の露出を面ごとに分け、侵害の波及を抑えること | すでに侵害された端末から開始された管理セッションの安全性 |
| 期限付きの所属で、特権グループに属する時間を限ること | 権限を回収した直後に、既存のログオン セッションやトークンをすべて即座に無効化すること |
| Protected Users で、特権アカウントの NTLM 認証とキャッシュ ログオンを拒否すること | Protected Users に対応しない古い OS の端末で、同じ資格情報の保護を働かせること |

これらの仕組みは、次の作業で必要になります。

- 運用：ヘルプデスクやサーバー運用へ、必要な操作だけを JEA で委任し、常設の管理者権限を減らす
- セキュリティ：管理者グループの外にある制御経路を洗い出し、PAW・JIT・JEA・Protected Users を組み合わせてコントロール プレーンへの到達を防ぐ
- 設計：[Tier モデル](../GLOSSARY.md#term-tier-model)（[第64章](64-tier-model.md#ch64-overview)）の境界ごとに、どのコンポーネントを重ねるかを決める

<a id="ch60-ov-why" name="ch60-ov-why"></a>

### 1.2 特権アクセスを4つの面に分けて守る理由

AD の管理権限を守るうえで、Domain Admins の人数を減らすだけでは十分ではありません[[1]](#ch60-ref-1)。仮想化ホストやバックアップ基盤を制御できる主体は、管理者グループに属さなくても、認証と認可を制御する対象（コントロール プレーン）へ到達できるためです[[1]](#ch60-ref-1)。

特権アクセスで保護すべき対象は「接続元」「時間」「操作」「資格情報の露出」という異なる面に分かれているため、単一の仕組みだけではすべての経路を閉じられません[[2]](#ch60-ref-2)[[7]](#ch60-ref-7)。たとえば踏み台サーバーの前段で多要素認証を課しても、操作を始める端末が侵害されていれば入力やセッション自体を奪えます（クリーンソースの原則）[[2]](#ch60-ref-2)[[7]](#ch60-ref-7)。

4つのコンポーネントを組み合わせて、次の4つの課題に対処します。

| 課題 | 求められること | 主な仕組み |
|---|---|---|
| コントロール プレーンの範囲の把握 | 管理者グループの外にある仮想化・バックアップ・[グループ ポリシー オブジェクト](../GLOSSARY.md#term-gpo)（GPO）・PKI などの変更経路を含めて保護対象を定める | 制御能力に基づく範囲定義（[2.1節](#ch60-privileged-control-plane)） |
| 接続元端末からの資格情報窃取 | 一般業務端末の侵害が管理セッションへ波及しない起点と接続方式を用意する | クリーンソースの原則、PAW、Restricted Admin／Remote Credential Guard（[2.2節](#ch60-trusted-admin-workstations)） |
| 常設の広範な特権の削減 | 権限を有効にする時間と、接続先で実行できる操作の範囲をそれぞれ制限する | 期限付きグループ所属（JIT）と JEA エンドポイント（[2.3節](#ch60-jit-jea)） |
| 資格情報の露出とダウングレード | 特権アカウントの NTLM 利用、キャッシュ資格情報の残留、有効期間の長い TGT を防ぎつつ、業務停止を避ける | Protected Users（入れるアカウントの範囲を守る）（[2.4節](#ch60-protected-users)） |

<a id="ch60-ov-flow" name="ch60-ov-flow"></a>

### 1.3 全体像

AD の Tier モデル（Tier 0・Tier 1・Tier 2）の境界と、本章で扱う4つの保護コンポーネントがそれぞれどの面を守るかを、[図60-1](#figure-60-privileged-access-04)に示します。

<a id="figure-60-privileged-access-04" name="figure-60-privileged-access-04"></a>

![図60-1 Tier 境界と特権アクセス保護コンポーネントの対応](../images/60-privileged-access-04.png)

**図60-1**　Tier 境界と特権アクセス保護コンポーネントの対応

[図60-1](#figure-60-privileged-access-04)は、制御範囲で分けた Tier 0（コントロール プレーン）・Tier 1（業務サーバー）・Tier 2（一般業務端末）の3層に、PAW・JIT・Protected Users・JEA の4つの保護コンポーネントがどう対応するかを示します。下位層から上位層を変更できる経路と、上位層の資格情報が下位層へ露出する経路を断つために、接続元・時間・操作範囲・資格情報の露出という異なる面へコンポーネントを重ねて保護します。Tier 2 の一般業務端末には、これらのコンポーネントで、特権アカウントの資格情報も管理セッションも持ち込ませません。

<a id="ch60-basics" name="ch60-basics"></a>

## 2. 基本：特権アクセスを分離して守る仕組み

<a id="ch60-privileged-control-plane" name="ch60-privileged-control-plane"></a>

### 2.1 特権アクセスの範囲とコントロール プレーン

特権アクセスは認証の成立、権限の配布、OS、アプリケーション、鍵、バックアップ、仮想化基盤などを変更できる経路です。Domain Admins の人数だけを減らしても、DC の仮想マシン（VM）ディスクを読み出せる者、バックアップを復元できる者、DC 向け GPO を編集できる者、認証証明書を発行できる者が残ります。これらの担当者が一般の IT 運用と同じ低い管理境界に置かれていれば、そこを経由してコントロール プレーンへ入る経路が残ります。

AD の Tier モデルでは、サーバーかクライアントかという機器の種別ではなく「侵害されたときにどこまで制御できるか」を基準に資産を3つの層へ分けます[[1]](#ch60-ref-1)。Tier 0 は[フォレスト](../GLOSSARY.md#term-forest)全体の認証・認可を制御できる最上位のコントロール プレーン（DC、[Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）、ID 同期基盤、DC を収容する仮想化・バックアップ基盤、Tier 0 用 PAW など）です。Tier 1 は業務アプリケーションとデータを扱うサーバー群、Tier 2 は一般利用者が日常業務に使う端末とアカウントを指します[[1]](#ch60-ref-1)。これらの境界に対してどの保護コンポーネントを重ねるかを[図60-1](#figure-60-privileged-access-04)に示しています。オンプレミス AD の Tier モデルの設計と導入手順は[第64章](64-tier-model.md)、この考え方をハイブリッド環境とクラウドへ広げた構成（エンタープライズ アクセス モデルと急速な近代化計画（RaMP））は[第73章 2.8節](73-hybrid-identity-entra-connect.md#ch73-eam-ramp)で扱います。

管理者グループの所属には現れなくてもコントロール プレーンに届く能力は、次の8つです。

|制御能力|保護対象に含める理由|
|---|---|
|DC の OS/NTDS/[LSASS](../GLOSSARY.md#term-lsass)|ID と認証結果を制御できる|
|DC のハイパーバイザー／VM コンソール／エクスポート|ゲストの OS・メモリー・ディスクを制御できる|
|DC のバックアップ／復元／暗号鍵|認証データベースと過去の秘密を扱える|
|GPO／[SYSVOL](../GLOSSARY.md#term-sysvol)／[組織単位](../GLOSSARY.md#term-ou)（OU）へのリンク|特権エンドポイントへスクリプトやセキュリティ ポリシーを適用できる|
|PKI の発行・マッピング・テンプレート|認証可能な ID を生成・対応付けできる場合がある|
|特権グループのメンバー／[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）／所有者|権利の取得者と再委任を変更できる|
|[Windows LAPS](../GLOSSARY.md#term-windows-laps)（Local Administrator Password Solution）のパスワードの読取／復号|該当デバイスのローカル管理者や[ディレクトリ サービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）へ入れる|
|同期／ID 管理／サービスの自動化|別の ID 基盤（コントロールプレーン）へ権限を伝える場合がある|

表に挙げた8つの能力がコントロール プレーンへ届く関係を[図60-2](#figure-60-privileged-access-18)に示します。

<a id="figure-60-privileged-access-18" name="figure-60-privileged-access-18"></a>

![図60-2 管理者グループの外にあるコントロール プレーンへの能力](../images/60-privileged-access-18.png)

**図60-2**　管理者グループの外にあるコントロール プレーンへの能力

[図60-2](#figure-60-privileged-access-18)に挙げた、DC そのもの・DC のバックアップ・GPO に関わる能力と、PKI・特権グループの ACL・LAPS の読取・同期や ID 管理に関わる能力は、いずれもコントロール プレーンへ届きます。どれも管理者グループの所属には現れませんが、コントロール プレーンを左右できる能力として保護対象に含めます。Domain Admins の人数だけを減らしても、こうした経路は残ります。

保護の範囲は、機種ではなく、何を制御できるかで決まります。端末でも DC 管理用 PAW なら上位のコントロール プレーンに関係し、サーバーでも1つの業務アプリケーションだけ管理するロールなら限定されたワークロード範囲になり得ます。誰が何を制御でき、どのアカウントがそこへログオンするかを、経路として整理してください。管理に使う経路と越えてはならない境界を[図60-3](#figure-60-privileged-access-01)に示します。

<a id="figure-60-privileged-access-01" name="figure-60-privileged-access-01"></a>

![図60-3 クリーンソースとコントロール プレーンへの管理経路](../images/60-privileged-access-01.png)

**図60-3**　クリーンソースとコントロール プレーンへの管理経路

[図60-3](#figure-60-privileged-access-01)のとおり、コントロール プレーンへの管理操作は、PAW（特権アクセスワークステーション。[2.2節](#ch60-trusted-admin-workstations)）から必要な権限だけを JIT と JEA で制限して行います。一般端末やワークロードの運用には上位の資格情報を持ち込まず、下位の管理権限からコントロール プレーンを変更できる経路を断ちます。ネットワークが分かれているだけでは隔離されたことになりません。管理エージェント、バックアップ、GPO、ハイパーバイザーは区画をまたいで対象を操作するように作られており、これらの制御経路はネットワーク境界を越えるためです。

さらに詳しく：[第62章 2.2節](62-security-attacks-defense-tier-model.md#ch62-control-plane-scope)、[第63章 2.2 特権を減らす](63-ad-hardening.md#ch63-reduce-privilege)・[第63章 2.3 特権グループのログオン先を制限する](63-ad-hardening.md#ch63-logon-restriction)、[第64章 1.3節](64-tier-model.md#ch64-administrative-boundaries)

<a id="ch60-trusted-admin-workstations" name="ch60-trusted-admin-workstations"></a>

### 2.2 クリーンソース（信頼できる起点）と PAW

クリーンソースの原則は、管理対象のすべてのセキュリティ依存先が対象と同じだけ信頼できることを求める考え方です。管理操作を始める端末も依存先の1つです。対象を制御できる主体はすべて依存先であり、攻撃者は依存先を1つ制御すれば対象を制御できます。そのため、接続元の信頼水準は接続先と同じかそれ以上でなければなりません。低い水準の端末から接続するリスクは、特権アクセス管理（Privileged Access Management、PAM）や特権 ID 管理（Privileged Identity Management、PIM）の製品だけでは補えません[[7]](#ch60-ref-7)。

管理セッションの安全性は、開始するデバイスの安全性が上限になります。デバイスを制御する攻撃者は利用者になりすまし、資格情報を盗めるので、侵害された一般端末から踏み台サーバーへ接続しても、入力・トークン・資格情報の窃取やセッション操作の危険は消えません。つまり、デバイス、アカウント、中継（intermediary）、インターフェイスを端から端まで保護する必要があります[[2]](#ch60-ref-2)。

接続元の信頼水準がそろった経路と、侵害された端末から踏み台サーバーを経由する経路の違いを[図60-4](#figure-60-privileged-access-05)で比較します。

<a id="figure-60-privileged-access-05" name="figure-60-privileged-access-05"></a>

![図60-4 クリーンソースの原則と依存先](../images/60-privileged-access-05.png)

**図60-4**　クリーンソースの原則と依存先

[図60-4](#figure-60-privileged-access-05)のとおり、管理端末も踏み台も管理対象と同じ水準で保護していれば端から端までの信頼を保てます。しかし、攻撃者が制御する一般端末から踏み台サーバーを経由してコントロール プレーンへ接続すると、間に踏み台を挟んでも入力・トークン・資格情報の窃取やセッション操作の危険は消えません。

PAW は、特権セッションを張るためだけの端末です。メールや Web 閲覧は攻撃コードが端末に入る主な経路なので、一般のメール、任意の Web 閲覧、未承認のアプリケーションを特権セッションと同じ端末で混ぜると、特権セッションが攻撃の届く範囲に入ってしまいます。そのため PAW では、管理に使うインターフェイスを許可されたものだけに限定します。あわせて端末自体のローカル管理者、ソフトウェア配布、Endpoint Detection and Response（EDR）、ファームウェア、Secure Boot、Trusted Platform Module（TPM）、ディスク暗号化、更新、アプリケーション制御などを保護します。PAW を管理する主体は、その PAW で使う特権 ID を制御できてしまうため、PAW 自体と同等の境界へ置きます。これはクリーンソースの原則[[7]](#ch60-ref-7) を、PAW の管理者に当てはめたものです。PAW で使い守るものと、同じ端末で混ぜないものは[図60-5](#figure-60-privileged-access-06)のとおりです。

<a id="figure-60-privileged-access-06" name="figure-60-privileged-access-06"></a>

![図60-5 PAW で使うもの・混ぜないもの](../images/60-privileged-access-06.png)

**図60-5**　PAW で使うもの・混ぜないもの

[図60-5](#figure-60-privileged-access-06)が示すように、PAW で使い、守る対象は、許可された管理インターフェイス、端末自体の保護、そして PAW を管理する主体の3つです。これに対し、一般のメール、任意の Web 閲覧、未承認のアプリケーションは同じ端末で混ぜません。Secure Boot、TPM、Credential Guard、ディスク暗号化、ハイパーバイザーで保護されたコードの整合性（HVCI）、およびローカルの `Administrators` の構成員は、1台の端末の中でも、満たすものと満たさないものが混在し得ます。項目ごとに点検してください（[2.2.1節](#ch60-screen-verify-52-01-section)の[画面60-1](#ch60-screen-verify-52-01)）。

個人の一般アカウント、ワークロード管理アカウント、ID やコントロール プレーンの管理アカウントを分けてください。上位のアカウントを低信頼の端末やサーバーへサインインさせると、その端末の管理者が上位アカウントの資格情報を得られてしまうので、そうしたログオンをさせないでください[[7]](#ch60-ref-7)。あわせて、ログオンの禁止・許可、リモート管理の経路、保存された資格情報、サービスアカウントの使い方、緊急アクセスまで定義します。アカウント名を分けただけでは、資格情報の露出（credential exposure）を防げません。同じ端末で使えば、どちらの資格情報もその端末に残るためです。

Remote Desktop Protocol（RDP）のモード、認証方法、Credential Guard、ローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）保護などは、それぞれ守る範囲が決まっています。たとえば Credential Guard は端末に保存された資格情報を保護する機能であり、管理セッション自体の安全には信頼できる接続元端末が別途必要です[[7]](#ch60-ref-7)。Protected Users や多要素認証（MFA）も資格情報の露出や認証強度を補う対策であるため、侵害された端末からの管理操作を防ぐには PAW と組み合わせます[[7]](#ch60-ref-7)。クラウドの Conditional Access が評価するのは [Entra ID](../GLOSSARY.md#term-entra-id) へのサインインであり、オンプレミス DC との [Kerberos](../GLOSSARY.md#term-kerberos)／NTLM 交換にはオンプレミス側の保護を別に設計します。PAW の構築手順は、GPO で構成する場合、Intune・Conditional Access で構成する場合、Azure Bastion 経由でオンプレミス AD を管理する場合に分けて、[第65章](65-paw-build-example.md)で扱います。RDP の接続先へ資格情報を渡さない2つの方式は[3.1節](#ch60-rdp-credentials)で比べます。

<a id="ch60-screen-verify-52-01-section" name="ch60-screen-verify-52-01-section"></a>

#### 2.2.1 PAW 端末の保護状態の表示

PAW として使う端末では、ハードウェア保護・資格情報保護・ローカル管理者一覧が 1台ごとに有効かどうかを次のコマンドで表示できます。

```powershell
hostname
Confirm-SecureBootUEFI
Get-Tpm | Select-Object TpmPresent, TpmReady, ManufacturerVersion
Get-BitLockerVolume -MountPoint C: | Select-Object MountPoint, VolumeStatus, ProtectionStatus, EncryptionMethod
Get-CimInstance -ClassName Win32_DeviceGuard -Namespace root\Microsoft\Windows\DeviceGuard | Select-Object VirtualizationBasedSecurityStatus, SecurityServicesRunning
Get-LocalGroupMember -Group Administrators
```

<a id="ch60-screen-verify-52-01" name="ch60-screen-verify-52-01"></a>

![画面60-1 PAW 端末の保護状態を読み取る](../images/captures/VERIFY-60-01.png)

**画面60-1**　PAW 端末の保護状態を読み取る

クライアント（Windows 11 Enterprise）の管理者 PowerShell で、Secure Boot、TPM、BitLocker、仮想化ベースのセキュリティ（VBS）、ローカルの Administrators を読む 5つのコマンドを続けて実行します。その結果が[画面60-1](#ch60-screen-verify-52-01)です（先頭の `hostname` は `CLIENT01` を返します）。`Confirm-SecureBootUEFI` は `True`、`Get-Tpm` は `TpmPresent` と `TpmReady` がともに `True` です。一方、`Get-BitLockerVolume -MountPoint C:` は `VolumeStatus` が `FullyDecrypted`、`ProtectionStatus` が `Off`、`EncryptionMethod` が `None` です。`Win32_DeviceGuard` は `VirtualizationBasedSecurityStatus` が 2、`SecurityServicesRunning` が `{1}` で、1 は Credential Guard が動作中であることを表します。Windows 11 22H2 以降では、要件を満たすデバイスで Credential Guard が既定で有効になります[[8]](#ch60-ref-8)。`SecurityServicesRunning` に HVCI を表す 2 は含まれず、HVCI は動いていません。このように PAW として満たす項目と満たさない項目が 1台に混在し得るため、端末の保護状態は項目ごとに確かめます。

`Get-LocalGroupMember -Group Administrators` は 4件で、ローカルの2件（組み込みの `CLIENT01\Administrator` ともう 1つのローカル アカウント）と、ドメインの2件（`Domain Admins` と、この端末を使う管理者のドメイン アカウント）です。Domain Admins はドメイン参加のときに既定で加わります（[第34章 3.2.2節](34-security-principals.md#ch34-built-in-privilege-paths-b3c6da6)）。この端末のローカル管理者はサインインする特権 ID の資格情報を盗める立場にあるため[[2]](#ch60-ref-2)、この一覧も保護の対象になります。

<a id="ch60-jit-jea" name="ch60-jit-jea"></a>

### 2.3 JIT と JEA をどこへ使うか

JIT は、常設の強い権限を減らし、承認済みの目的と時間だけロールを有効にする考え方です。JIT を運用するときは、承認者、対象、理由、最大時間、回収、緊急時の遮断、監査を定義してください。

オンプレミスの AD DS には、グループの所属に有効期間（TTL）を付けられる Privileged Access Management の機能（以下「期限付き所属の機能」）があります。この機能はフォレストの機能レベル2016が前提で（[第23章 3.2節](23-functional-levels.md#ch23-feature-requirements)）、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）は TGT の有効期間を、時間制限付きの所属の残り時間（複数あるときは最も短いもの）に合わせます。[[5]](#ch60-ref-5)

所属が期限で消えても、[アクセス トークン](../GLOSSARY.md#term-access-token)はログオンのときに作られ、その後のグループの変更を反映しません（[第37章 2.4.6節](37-access-tokens.md#ch37-logon-token-2269378)）。トークン、TGT、[サービス チケット](../GLOSSARY.md#term-service-ticket)、セッションの寿命も考慮する必要があり、「グループから除いた時刻＝すべての実効権が消えた時刻」とは限りません。期限付きの所属、TGT、トークンの寿命が時間とともにどうずれるかを[図60-6](#figure-60-privileged-access-07)に示します。

<a id="figure-60-privileged-access-07" name="figure-60-privileged-access-07"></a>

![図60-6 期限付きの所属と TGT・トークンの寿命](../images/60-privileged-access-07.png)

**図60-6**　期限付きの所属と TGT・トークンの寿命

[図60-6](#figure-60-privileged-access-07)から分かるとおり、TTL を付けて追加したグループの所属は期限が来ると消え、TGT の有効期間も残りの所属時間に合わせて制限されます。しかし、サインイン時に作られたアクセス トークンは、所属が消えた後もそのグループを持ち続けます。追加の直後の所属、TGT の有効期間、期限が切れた後の所属は、[4.3.1節](#ch60-screen-verify-52-02-a-section)の[画面60-5a](#ch60-screen-verify-52-02-a)〜[画面60-5c](#ch60-screen-verify-52-02-c)で確認できます。

Microsoft Entra Privileged Identity Management（Entra PIM）が管理するのは、Entra ID や Azure などのクラウドリソースへのアクセスです。オンプレミスの AD DS グループを扱う Microsoft Identity Manager（MIM）の Privileged Access Management（MIM PAM）とは対象が異なるため、混同しないでください[[6]](#ch60-ref-6)。

要塞フォレストを使う MIM PAM は、インターネットに接続する環境での新規展開には推奨されず、現行の Microsoft の案内では、インターネットに接続しない分離環境向けの構成とされています[[6]](#ch60-ref-6)。要塞フォレストを使う MIM PAM は、承認の仕組みを別の管理基盤に置く構成です（[3.2節](#ch60-mim-pam-bastion)）。

フォレストの[信頼関係](../GLOSSARY.md#term-ad-trust)にある PIM 信頼（`TRUST_ATTRIBUTE_PIM_TRUST`）を設定すると、信頼する側のフォレストは、自分のフォレストのものである[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）も、相手から受け入れます。これは強い境界の緩和です。そのため、一般の SID フィルター解除の代わりにも、簡易な JIT の代わりにもせず、専用の要件がある構成に限ります（[第29章 3.1.5節](29-trusts.md#ch29-pac-and-sid-filtering-54835a6)）。

JEA は、PowerShell で扱うタスクについて、公開するコマンド、引数、実行主体を制限する方法です。利用者に広いローカルやドメインの管理者権限を直接付けず、専用のエンドポイントが必要な操作を代わりに実行します。[[3]](#ch60-ref-3) エンドポイントを仮想アカウント（一時的なアカウント）で実行すると、そのアカウントは、メンバー サーバーではローカルの Administrators、DC では Domain Admins に属します。[[9]](#ch60-ref-9) つまりエンドポイントは管理者の権限でコマンドを実行するので、ロール機能、セッション構成、モジュール、実行アカウントを変更できる者は、その権限を左右できます。ログとトランスクリプトには、実行したコマンドが残るので、秘密を含まないよう設計し、同じ担当者が無制限に消せない場所へ保存してください。JEA エンドポイントを通る接続から実行、記録までの流れを[図60-7](#figure-60-privileged-access-08)に示します。

<a id="figure-60-privileged-access-08" name="figure-60-privileged-access-08"></a>

![図60-7 JEA エンドポイントの仕組み](../images/60-privileged-access-08.png)

**図60-7**　JEA エンドポイントの仕組み

[図60-7](#figure-60-privileged-access-08)では、管理者ではない利用者が JEA エンドポイントへ接続します。エンドポイントは接続できる主体、公開するコマンド、引数を制限し、公開したコマンドだけを仮想アカウントの権限で実行します。接続者と実行したコマンドはトランスクリプトに記録されます。登録から実行、記録までの動作は、[4.3.2節](#ch60-screen-verify-52-03-a-section)の[画面60-6a](#ch60-screen-verify-52-03-a)〜[画面60-6c](#ch60-screen-verify-52-03-c)で確認できます。

JEA は「どのコマンドを呼べるか」、AD の ACL による委任は「どのディレクトリ オブジェクトに何ができるか」、PAW は「どの安全な接続元から管理するか」、JIT は「いつ権限を持つか」を制限します。PAW、JIT、JEA、ACL による委任が制限する面の違いを[図60-8](#figure-60-privileged-access-09)に示します。

<a id="figure-60-privileged-access-09" name="figure-60-privileged-access-09"></a>

![図60-8 管理操作を制限する4つの仕組み](../images/60-privileged-access-09.png)

**図60-8**　管理操作を制限する4つの仕組み

[図60-8](#figure-60-privileged-access-09)のように、1つの管理操作に対して、PAW、JIT、JEA、ACL による委任が異なる面から重なります。制限する面が別なので、どれか1つで他の代わりにはなりません。

JEA で LAPS のパスワードの取得を仲介するエンドポイントは、対象デバイスの範囲と承認を検証し、パスワードの値をトランスクリプトへ出さないよう構成します。出力すると、トランスクリプトの閲覧者がパスワードを得てしまうためです。

さらに詳しく：[第23章 3.2節](23-functional-levels.md#ch23-feature-requirements)、[第37章 2.4.6節](37-access-tokens.md#ch37-logon-token-2269378)

実機で確かめる：[4.3.1 期限付きでグループに追加した直後の member（TTL が残っている）](#ch60-screen-verify-52-02-a-section)、[4.3.2 JEA のセッション構成とエンドポイントの登録結果](#ch60-screen-verify-52-03-a-section)

<a id="ch60-protected-users" name="ch60-protected-users"></a>

### 2.4 Protected Users の用途と境界

Protected Users は、人間の利用者を中心に、資格情報の露出と認証方式を制限するグローバル セキュリティ グループです。クライアント側の保護は対応 OS（Windows 8.1／Windows Server 2012 R2以降）に、DC 側の制限は[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）が Windows Server 2012 R2以上であることに依存します[[4]](#ch60-ref-4)。Windows Server 2016〜2025 のドメインでも、実環境の機能レベルとサインイン先デバイスの OS 対応を合わせて確かめてください。メンバーに適用される制限が端末側と DC 側のどちらで働くかを[図60-9](#figure-60-privileged-access-19)に示します。

<a id="figure-60-privileged-access-19" name="figure-60-privileged-access-19"></a>

![図60-9 Protected Users の制限が効く場所](../images/60-privileged-access-19.png)

**図60-9**　Protected Users の制限が効く場所

[図60-9](#figure-60-privileged-access-19)では、Protected Users のメンバーに働く制限が端末側と DC 側で分かれています。端末側では、Windows 8.1／Windows Server 2012 R2以降のホストが平文や NT One-Way Function（NTOWF、NT ハッシュ）などの資格情報をキャッシュせず、ログオン検証子も作らないことで保護が働きます（それより前の OS では同じ保護になりません）。DC 側では、DFL が Windows Server 2012 R2以上のときに、NTLM 認証の拒否、DES／RC4 の禁止、委任の制限、TGT の期間の固定が適用されます。

Protected Users のメンバーに適用される制限を、次の表にまとめます。

|保護|重要な条件・影響|
|---|---|
|NTLM の制限|対応するドメインでは NTLM 認証を拒否する。NTLM に依存する管理や業務が失敗し得る|
|Kerberos の暗号|事前認証で DES／RC4 を使えず、AES の鍵が必要|
|資格情報のキャッシュの制限|NTOWF のキャッシュと、CredSSP（既定の資格情報の委任）・Windows Digest の平文のキャッシュを作らない。「既定の資格情報の委任」を許可するポリシーを有効にしていても同じ。古いデバイスでは同じ保護にならない|
|オフライン サインインの制限|キャッシュされたログオン検証子を作らず、オフラインのログオンに影響する|
|委任の制限|制約付き委任・非制約委任へ影響する|
|TGT の有効期間|TGT の有効期間と更新の期間が240分に固定（認証ポリシーで設定した場合を除く）[[4]](#ch60-ref-4)|

DFL が 2012 R2 以上のドメインでは、追加前の TGT は、ドメインのポリシーの既定（10時間、更新 7日。[第31章 2.6.1節](31-kerberos.md#ch31-ticket-structure-and-lifetime-2ae3b61)）に従います。追加後は、有効期間も更新期限も 240分になります。[[4]](#ch60-ref-4) `RenewUntil` が `EndTime` と一致するため、4時間後には再認証が必要です。TGT はサインインのときに取得されるため、グループに加えただけでは既存の TGT は変わらず、サインインし直して初めて新しい有効期間になります。

Protected Users には、事前に影響を確認したうえで段階的に追加します[[4]](#ch60-ref-4)。サービス アカウント、コンピューター アカウント、緊急用アカウントは入れません。サービス アカウントとコンピューター アカウントはホスト上にパスワードや証明書を保持する必要があり、ユーザーと同じローカル保護が働かないため、このグループの用途に適しません[[4]](#ch60-ref-4)。緊急用アカウント（break-glass）も、NTLM 拒否やキャッシュ制限によって障害時の回復経路が塞がれるのを防ぐため対象外とします。サービス ID には、グループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）／委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）（[第35章 2.2節](35-managed-service-accounts.md#ch35-managed-account-types)）などの対応機能を使い、接続できるホストの範囲、認証ポリシー、NTLM 制限、委任制限で守ってください。

すべての Domain Admins/Enterprise Admins を一度に Protected Users へ入れると、AES の鍵を持たないアカウントは、メンバーになった途端に認証できなくなります。NTLM などの旧来の方式に依存する管理経路も使えなくなり、管理者全員が締め出される可能性があります。試験の対象を限定し、対応デバイス、AES 鍵、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）/[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）、Kerberos 接続、RDP／Windows Remote Management（WinRM）／アプリケーションの互換性、緊急アクセスを試験します。Protected Users の制限は個別に外せず、外すにはグループから抜けるしかありません。TGT の有効期間だけは、認証ポリシーで設定できます（[認証ポリシー サイロ](../GLOSSARY.md#term-authentication-silo)とあわせて[3.3節](#ch60-authentication-policies)で扱います）[[4]](#ch60-ref-4)。

さらに詳しく：[第32章「NTLM 認証の仕組み」](32-ntlm-authentication.md#ch32-protected-users-cg)、[第62章 3.1.3節](62-security-attacks-defense-tier-model.md#ch62-credential-protection-0a24a57)

実機で確かめる：[4.4 Protected Users の所属変更とチケットの有効期間を確認する](#ch60-observe-protected-users)

<a id="ch60-observe-protected-users-and-cached-logons" name="ch60-observe-protected-users-and-cached-logons"></a>

#### 2.4.1 Protected Users の所属状態と CachedLogonsCount 設定の表示

ドメイン側の `Protected Users` グループの所属メンバーと、端末側の `Winlogon\CachedLogonsCount` レジストリ設定は次のコマンドで並べて表示できます。

```powershell
Get-ADGroup 'Protected Users' -Properties Members | Format-List Name,DistinguishedName,Members
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon' | Select-Object CachedLogonsCount | Format-List
```

<a id="ch60-screen-verify-52-16" name="ch60-screen-verify-52-16"></a>

![画面60-2 Protected Users メンバーと Winlogon\CachedLogonsCount（既定 10）](../images/captures/VERIFY-60-16.png)

**画面60-2**　Protected Users メンバーと Winlogon\CachedLogonsCount（既定 10）

[画面60-2](#ch60-screen-verify-52-16)では、`Protected Users` の `Members` が空（`{}`）で、`Winlogon` キーの `CachedLogonsCount` は Windows の既定値の `10`（直近 10 アカウント分のキャッシュされたログオン検証子を残す設定）です。端末全体の `CachedLogonsCount` が `10` のままでも、対応 OS では `Protected Users` のメンバーにキャッシュ検証子が作られません[[4]](#ch60-ref-4)。

<a id="ch60-observations" name="ch60-observations"></a>

### 2.5 状態の確認に使う値とコマンド

特権アクセスの保護の状態を調べるときは、接続元の端末、権限を持つ時間、資格情報の露出を別々の値で確認します。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| PAW 端末の保護状態 | Secure Boot、TPM、BitLocker、Credential Guard、ローカル Administrators の有効状態を示します。 | `Confirm-SecureBootUEFI`、`Get-Tpm`、`Get-BitLockerVolume`、`Win32_DeviceGuard`（[2.2.1節](#ch60-screen-verify-52-01-section)） | [2.2節](#ch60-trusted-admin-workstations) |
| `Protected Users` の所属と `CachedLogonsCount` | 特権アカウントがキャッシュ検証子を残さない状態かを確かめる手掛かりです。端末全体の `CachedLogonsCount` が既定の `10` のままでも、対応 OS では `Protected Users` のメンバーにキャッシュ検証子が作られません。 | `Get-ADGroup 'Protected Users' -Properties Members`、`Winlogon\CachedLogonsCount`（[2.4.1節](#ch60-observe-protected-users-and-cached-logons)） | [2.4節](#ch60-protected-users) |
| 期限付き所属の残り時間 | 期限付き所属の機能で追加したメンバーに付く残り時間（TTL、秒）です。期限が来ると所属は消えます。 | `Get-ADGroup -Properties member -ShowMemberTimeToLive`（[4.3.1節](#ch60-screen-verify-52-02-a-section)） | [2.3節](#ch60-jit-jea) |
| `DisableRestrictedAdmin` | 接続先のサーバーが、資格情報を渡さない RDP（Restricted Admin と Remote Credential Guard）を受け入れるかを決める値です。未構成または `1` で拒否、`0` で許可します。 | `HKLM\SYSTEM\CurrentControlSet\Control\Lsa`（[4.2.1節](#ch60-observe-restricted-admin-default)） | [3.1節](#ch60-rdp-credentials) |

<a id="ch60-details" name="ch60-details"></a>

## 3. 詳細：RDP の資格情報の保護、要塞フォレスト、認証ポリシーと設定値

<a id="ch60-rdp-credentials" name="ch60-rdp-credentials"></a>

### 3.1 RDP の接続先に資格情報を渡さない方式

前提：[2.2 クリーンソース（信頼できる起点）と PAW](#ch60-trusted-admin-workstations)

RDP で管理するときに使える Remote Credential Guard と Restricted Admin は、接続先へ管理者の資格情報を渡さない点は共通していますが、接続先からさらに別のサービスへアクセスするときに使う ID が異なります[[10]](#ch60-ref-10)。

| 方式 | 接続先への資格情報の渡し方 | セッションから別のサービスを使うとき |
|---|---|---|
| Remote Credential Guard | 接続先に資格情報を渡さず、Kerberos の要求を接続元へ戻します。NTLM へは切り替えません。 | 利用者の ID でシングル サインオンできます。ただし、接続中に侵害された接続先からそのセッションを利用される余地があります。 |
| Restricted Admin | 接続先に利用者の資格情報を渡しません。接続先の管理者権限が必要です。 | 利用者ではなく、接続先コンピューターの ID で別のサービスに接続します。 |

導入時は接続元と接続先のポリシー、接続経路、Remote Credential Guard を使う場合は Kerberos の成立条件を確認してください。イベント 4624 のログオンの種類はセッションを照合する材料ですが、種類が 10（RemoteInteractive）というだけでどちらの保護が働いたかは決まりません（Restricted Admin では `RestrictedAdminMode` が `Yes` になります）。どちらの方式も、信頼できる管理端末と権限の分離を置き換えるものではありません。

さらに詳しく：[第64章 1.4節](64-tier-model.md#ch64-boundary-controls)、[第64章 3.1節](64-tier-model.md#ch64-logon-deny-rights)

実機で確かめる：[4.2 Restricted Admin の設定と接続動作の違いを確認する](#ch60-observe-trusted-admin-workstations)

<a id="ch60-mim-pam-bastion" name="ch60-mim-pam-bastion"></a>

### 3.2 MIM PAM の要塞フォレストとシャドウ プリンシパル

前提：[2.3 JIT と JEA をどこへ使うか](#ch60-jit-jea)

MIM PAM の要塞フォレスト（bastion forest）は、既存フォレストの管理用 ID と承認の仕組みを別の管理基盤に置く構成です[[6]](#ch60-ref-6)。構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）にあるシャドウ プリンシパルは、`msDS-ShadowPrincipalSid` で既存フォレストの主体の SID を参照します。期限付き所属の機能が有効なとき、対応する期限付きの所属から、その外部の SID が認可情報に加わります[[11]](#ch60-ref-11)。期限付きの所属だけを同じフォレストで使う設計とは、信頼と管理基盤の境界が異なります。

インターネットに接続しない分離環境などで MIM PAM を既に使っている場合は、要塞フォレストを管理できる主体、参照する SID、所属の期限、承認記録をそれぞれ確かめます[[6]](#ch60-ref-6)。

<a id="ch60-authentication-policies" name="ch60-authentication-policies"></a>

### 3.3 認証ポリシーと認証ポリシー サイロ

前提：[2.4 Protected Users の用途と境界](#ch60-protected-users)

認証ポリシーと認証ポリシー サイロ（authentication policy／silo）は、ユーザー、コンピューター、管理されたサービス アカウントの認証条件や TGT の有効期間を制限する、Protected Users とは別の仕組みです。認証ポリシーはアカウントの種類ごとに TGT の有効期間やサインインできるデバイスの条件を設定でき、Active Directory 管理センター（ADAC）で作成すると既定では強制モードになります[[4]](#ch60-ref-4)。「Only audit policy restrictions」で監査モードにして影響を検証したうえで強制モードへ切り替えます。認証ポリシーが制限として働くのは、アカウントのドメインが DFL 2012 R2 以上で、強制モードで動いているときです。TGT の有効期間の設定には、これ以外の前提はありません。サインインできるデバイスの条件を使う場合は、さらに KDC とクライアントの両方で、クレーム、複合認証、Kerberos アーマリングへの対応（[Dynamic Access Control](../GLOSSARY.md#term-dac) のサポート）が要ります。監査モードでは、条件に合わない要求も通したうえで記録だけを残します。

<a id="ch60-settings-limits" name="ch60-settings-limits"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.2 クリーンソース（信頼できる起点）と PAW](#ch60-trusted-admin-workstations)、[2.3 JIT と JEA をどこへ使うか](#ch60-jit-jea)、[2.4 Protected Users の用途と境界](#ch60-protected-users)

特権アクセスの保護（Restricted Admin、期限付きグループ所属、Protected Users）に関わる主な設定値・既定値・上限は次のとおりです。

| 設定 | 既定値・範囲・動作条件 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| `DisableRestrictedAdmin`／`DisableRestrictedAdminOutboundCreds` | `HKLM\SYSTEM\CurrentControlSet\Control\Lsa`（`REG_DWORD`）。`DisableRestrictedAdmin` は未構成または `1` で Restricted Admin と Remote Credential Guard の着信を拒否（既定）、`0` で許可 | [3.1節](#ch60-rdp-credentials) | [4.2節](#ch60-observe-trusted-admin-workstations) |
| 期限付きグループ所属（PAM Optional Feature） | [フォレスト機能レベル](../GLOSSARY.md#term-ffl) 2016 以上が必要。一度有効化すると無効化不可（`IsDisableable=False`）。KDC は TGT 有効期間を残り TTL に制限 | [2.3節](#ch60-jit-jea) | [4.3.1節](#ch60-screen-verify-52-02-a-section) |
| `Protected Users` と `CachedLogonsCount` | クライアント保護は Windows 8.1／Server 2012 R2 以降、DC 側制限（NTLM・DES／RC4・委任拒否、TGT 有効期間・更新期限 240分固定）は DFL 2012 R2 以上[[4]](#ch60-ref-4)。端末全体の `Winlogon\CachedLogonsCount` 既定は `10` | [2.4節](#ch60-protected-users) | [4.4節](#ch60-observe-protected-users) |

<a id="ch60-hands-on" name="ch60-hands-on"></a>

## 4. 実機で確かめる：特権アクセスの保護の動作と設定による違い

<a id="ch60-ho-tools" name="ch60-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章の実機確認で使う道具は、次のとおりです。

- 管理コンソール：`eventvwr.msc`（イベント ビューアー）
- コマンド：`klist`、`whoami`、`reg`、`mstsc`、`qwinsta`、`net`
- PowerShell：`ActiveDirectory` モジュール、`SmbShare` モジュール、`Get-WinEvent`、JEA のセッション構成のコマンドレット（`New-PSRoleCapabilityFile`、`Register-PSSessionConfiguration` など）

`Protected Users` への追加・解除には Domain Admins 相当の権限、Restricted Admin・SMB 署名・JEA エンドポイントの操作には対象サーバー（`srv01`）のローカル Administrators 権限が必要です。4.3.1節の期限付きグループ所属の確認には、Privileged Access Management Feature を有効化した別フォレストの DC（`fdc01`、`contoso.net`）を使います。

本章の第4部で使用・変更・削除する試験用オブジェクトと設定は次のとおりです。各グループ・検証用ユーザーはあらかじめ検証環境へ作成しておく前提です。

| オブジェクト・設定名 | 種類 | 作成・使用する節 | 片付ける節・戻し方 |
| --- | --- | --- | --- |
| `JIT-Admins`・`ops01`（`contoso.net`） | グループ・ユーザー | 4.3.1 で 10分の期限付き所属を確認 | TTL 満了で自動的に所属が消える |
| `JEA-SvcOperators`・`svcop01`・`SvcMaintenance` | グループ・ユーザー・JEA エンドポイント | 4.3.2 で JEA の接続と制限を確認 | 4.3.2 末尾でエンドポイント登録と、作成した `ServiceRoles` モジュール フォルダー・`C:\JeaTranscripts` を削除 |
| `sales01` | 一般ユーザー | 4.4.1 で `Protected Users` へ一時追加して TGT の変化を確認 | 4.4.1 確認後に `Remove-ADGroupMember` で解除 |

本章の第4部で扱う操作の影響と戻し方は、次の表のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| `Control\Lsa\DisableRestrictedAdmin` の変更（[4.2節](#ch60-observe-trusted-admin-workstations)） | 接続先サーバーでの Restricted Admin RDP 接続の受け入れ可否が変わります。 | 変更前の値を控えておき、確認後は元の値へ戻します（未構成だった場合のみ `Remove-ItemProperty` で削除します）。 |
| SMB サーバー／クライアントの署名設定の変更（[4.2.2節](#ch60-observe-restricted-admin-smb-signing)） | `srv01` と `client01` の間でネゴシエーションされる SMB 署名の必須条件が変わります。 | 変更前の `EnableSecuritySignature` と `RequireSecuritySignature` を両側で控え、確認後に `Set-SmbServerConfiguration`・`Set-SmbClientConfiguration` で元の値へ戻して `Get-SmbConnection` で確かめます。 |
| JEA エンドポイントの登録（[4.3.2節](#ch60-screen-verify-52-03-a-section)） | 対象サーバーの WinRM に新しいセッション構成が追加されます。 | `Unregister-PSSessionConfiguration -Name SvcMaintenance -Force` と、作成した `ServiceRoles` モジュール フォルダーおよび `C:\JeaTranscripts` の削除で元に戻します。 |
| `Protected Users` への試験ユーザー追加（[4.4.1節](#ch60-screen-verify-52-04-a-section)） | 対象ユーザーの NTLM 認証とオフライン サインインが拒否され、TGT が 4時間固定になります。 | 試験ユーザーに限定し、確認後に `Remove-ADGroupMember -Identity 'Protected Users' -Members <ユーザー> -Confirm:$false` で外します。 |

<a id="ch60-observe-trusted-admin-workstations" name="ch60-observe-trusted-admin-workstations"></a>
<a id="ch60-observe-restricted-admin-lsa-reg" name="ch60-observe-restricted-admin-lsa-reg"></a>

### 4.2 Restricted Admin の設定と接続動作の違いを確認する

RDP 接続時の資格情報保護に関わる `Control\Lsa` キーの `DisableRestrictedAdmin`（接続先での Restricted Admin 受け入れ制御）と `DisableRestrictedAdminOutboundCreds`（接続先からの送信資格情報ブロック制御）の既定状態を確かめます。続いて、値を変えたときの接続動作とログオン イベントの違い（[3.1節](#ch60-rdp-credentials)）と、管理接続で併用される Server Message Block（SMB）3.1.1 署名のネゴシエーションを確かめます。

<a id="ch60-observe-restricted-admin-default" name="ch60-observe-restricted-admin-default"></a>

#### 4.2.1 メンバー サーバーの既定のレジストリ構成

`srv01` の `Control\Lsa` キーで `DisableRestrictedAdmin` と `DisableRestrictedAdminOutboundCreds` の現在値を確認します。

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -ErrorAction SilentlyContinue | Select-Object DisableRestrictedAdmin,DisableRestrictedAdminOutboundCreds | Format-List
```

<a id="ch60-screen-verify-52-13" name="ch60-screen-verify-52-13"></a>

![画面60-3 メンバー サーバーの Control\Lsa における Restricted Admin 関連レジストリ値](../images/captures/VERIFY-60-13.png)

**画面60-3**　メンバー サーバーの Control\Lsa における Restricted Admin 関連レジストリ値

[画面60-3](#ch60-screen-verify-52-13)では、`DisableRestrictedAdmin` と `DisableRestrictedAdminOutboundCreds` の両方が空欄（未構成）になっています。この値を `0` にするかどうかで、`mstsc /restrictedAdmin` の動作は次のように変わります。

| `DisableRestrictedAdmin` の値 | Restricted Admin 接続（`mstsc /restrictedAdmin`） | 接続先での資格情報の扱い |
| --- | --- | --- |
| **未構成 または `1`（既定）** | 接続先が Restricted Admin を**拒否**（ポリシー制限によるサインイン拒否） | 通常 RDP のみ許可。資格情報を渡さない方式（Restricted Admin、Remote Credential Guard）は、接続先がこの値を `0` にしていないと、どちらも使えない |
| **`0`（許可）** | 接続先のローカル管理者権限があれば Restricted Admin 接続を**許可** | 接続先へ利用者のパスワードやチケットを渡さない。接続先からの外部接続は、`DisableRestrictedAdminOutboundCreds` で止めない限り、接続先のコンピューター アカウントを使う |

<a id="ch60-observe-restricted-admin-smb-signing" name="ch60-observe-restricted-admin-smb-signing"></a>

#### 4.2.2 DisableRestrictedAdmin の切り替えと SMB 3.1.1 署名のネゴシエーション

`srv01` の `DisableRestrictedAdmin` を未構成（既定の拒否）から `0x0`（許可）へ切り替え、`mstsc /restrictedAdmin` の接続結果、`Security` ログのイベント `4624`、`qwinsta` のセッション変化を確かめます。続けて、同じサーバー・クライアント間の SMB 3.1.1 署名ネゴシエーションを確かめます。

> [!WARNING]
> `DisableRestrictedAdmin` の設定および SMB の署名要求（`RequireSecuritySignature`・`EnableSecuritySignature`）の変更は、対象サーバーとクライアントの接続要件を変えます。隔離された検証環境で変更前の値を記録したうえで実行し、確認後は必ず元の値へ戻してください。

```powershell
# [A] srv01: DisableRestrictedAdmin 未構成（既定。Restricted Admin を拒否）の状態で Restricted Admin 接続を試行
reg query HKLM\SYSTEM\CurrentControlSet\Control\Lsa /v DisableRestrictedAdmin

# CLIENT01（srv01 のローカル管理者権限を持つアカウントのセッション）から接続
mstsc /v:srv01.ad.example.com /restrictedAdmin

# srv01: Security ログ（4624/4625）と RDP セッションの有無を確認
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4624,4625; StartTime=(Get-Date).AddMinutes(-5)} |
    Select-Object -First 5 TimeCreated, Id, Message
qwinsta

# [B] srv01: DisableRestrictedAdmin = 0x0 を設定して同じ接続を再試行
Set-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -Name DisableRestrictedAdmin -Type DWord -Value 0
reg query HKLM\SYSTEM\CurrentControlSet\Control\Lsa /v DisableRestrictedAdmin

# CLIENT01 から同じコマンドで接続し、srv01 で 4624 と qwinsta を確認
mstsc /v:srv01.ad.example.com /restrictedAdmin
qwinsta

# 確認後、未構成だった DisableRestrictedAdmin を削除して元へ戻す
Remove-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -Name DisableRestrictedAdmin

# [C] SMB 3.1.1 署名のネゴシエーション（SRV01 と CLIENT01 で元の設定を記録してから実施）
# srv01: 初期設定の確認（EnableSecuritySignature=False, RequireSecuritySignature=False）
Get-SmbServerConfiguration | Select-Object EnableSecuritySignature, RequireSecuritySignature

# [1] 初期値（SRV01 任意・CLIENT01 必須）で接続し Signed を確認
net use \\srv01.ad.example.com\IPC$
Get-SmbConnection -ServerName srv01.ad.example.com | Select-Object ServerName, Dialect, Signed, Encrypted

# [2] CLIENT01 の必須を解除（双方 RequireSecuritySignature=False）
Set-SmbClientConfiguration -EnableSecuritySignature $true -RequireSecuritySignature $false -Force
net use \\srv01.ad.example.com\IPC$
Get-SmbConnection -ServerName srv01.ad.example.com | Select-Object ServerName, Dialect, Signed, Encrypted

# [3] srv01 側で署名を必須化（RequireSecuritySignature=True）
Set-SmbServerConfiguration -RequireSecuritySignature $true -Force
net use \\srv01.ad.example.com\IPC$
Get-SmbConnection -ServerName srv01.ad.example.com | Select-Object ServerName, Dialect, Signed, Encrypted

# [4] CLIENT01 側で EnableSecuritySignature=False も指定（Enable は SMB 2/3 で無視される。SRV01 が必須のままなので署名は維持される）
Set-SmbClientConfiguration -EnableSecuritySignature $false -RequireSecuritySignature $false -Force
net use \\srv01.ad.example.com\IPC$
Get-SmbConnection -ServerName srv01.ad.example.com | Select-Object ServerName, Dialect, Signed, Encrypted

# 後片付け：SRV01・CLIENT01 双方の SMB 署名設定を元の値へ復元
Set-SmbServerConfiguration -EnableSecuritySignature $false -RequireSecuritySignature $false -Force
Set-SmbClientConfiguration -EnableSecuritySignature $true -RequireSecuritySignature $true -Force
```

<a id="ch60-screen-verify-60-20" name="ch60-screen-verify-60-20"></a>

![画面60-4 Restricted Admin の拒否／許可（4624・qwinsta）と SMB 3.1.1 署名のネゴシエーション](../images/captures/VERIFY-60-20.png)

**画面60-4**　Restricted Admin の拒否／許可（4624・qwinsta）と SMB 3.1.1 署名のネゴシエーション

[画面60-4](#ch60-screen-verify-60-20)の `[A]`・`[B]` は `DisableRestrictedAdmin` の有無による Restricted Admin RDP 接続の差とクライアント側のエラー表示、`[C]` は SMB 3.1.1 署名の設定組み合わせごとの `Get-SmbConnection` の結果を示しています。

**Restricted Admin の切り替え結果（`[A]`・`[B]`）**

| 段階 | `DisableRestrictedAdmin` | `Security` ログ（`4624`）とセッション（`qwinsta`） | 読み方 |
| --- | --- | --- | --- |
| `[A]` 未構成（既定。拒否） | `ERROR: The system was unable to find the specified registry key or value.` | 前段のネットワーク Kerberos 認証（`LogonType=3`、`RestrictedAdminMode=-`、`AuthPackage=Kerberos`）のみ記録。対話型 RDP ログオンはクライアント側で `"Account restrictions are preventing this user from signing in. For example: blank passwords aren't allowed, sign-in times are limited, or a policy restriction has been enforced."` により拒否され、`qwinsta` に RDP セッションは作られない | 接続先が Restricted Admin を許可していないため、ローカル管理者であっても `/restrictedAdmin` での対話型ログオンは成立しない |
| `[B]` `0x0`（許可） | `DisableRestrictedAdmin REG_DWORD 0x0` | `LogonType=10`・**`RestrictedAdminMode=Yes`**・`AuthPackage=Negotiate` のイベント `4624` が記録され、`qwinsta` に `Active` な `rdp-tcp#0` セッションが作成される | 再利用可能な平文パスワードや NTLM 資格情報を接続先の LSASS へ配置せずに RDP セッションが成立している |

**SMB 3.1.1 署名のネゴシエーション結果（`[C]` `[1]`〜`[4]`）**

| 段階 | サーバー側（`Enable` / `Require`） | クライアント側（`Enable` / `Require`） | `Get-SmbConnection`（`Dialect` / `Signed`） | 読み方 |
| --- | --- | --- | --- | --- |
| `[1]` 初期値 | `False` / `False` | `True` / `True` | `3.1.1` / **`True`** | クライアント側が署名を必須としているため署名付きで接続される |
| `[2]` 双方で必須を解除 | `False` / `False` | `True` / `False` | `3.1.1` / **`False`** | サーバー・クライアントのどちらも `RequireSecuritySignature = True` を指定しない場合、SMB 接続は未署名になる |
| `[3]` サーバー側で必須化 | `True` / `True` | `True` / `False` | `3.1.1` / **`True`** | サーバー側で `RequireSecuritySignature = True` を有効にすると、クライアント側が任意でも署名が強制される |
| `[4]` クライアント側で `Enable = False` | `True` / `True` | `False` / `False` | `3.1.1` / **`True`** | SMB 2 以降では `EnableSecuritySignature` は無視され、署名は一方が必須（`RequireSecuritySignature = True`）かどうかだけで決まる。サーバーが必須のままなので、クライアント側を `False` / `False` にしても `Signed = True` が続く |

確認後は、サーバー側（`False` / `False`）とクライアント側（`True` / `True`）の SMB 署名設定を、どちらも初期値へ戻してください。

<a id="ch60-observe-jit-jea" name="ch60-observe-jit-jea"></a>

### 4.3 期限付きのグループ所属と JEA の操作範囲を確認する

[JIT と JEA](#ch60-jit-jea) では、権限が有効な時間と実行できる操作を別々に制限します。画面では、グループ所属の残り時間と、JEA の接続先で利用できる操作を確認します。

> [!WARNING]
> Privileged Access Management Feature の有効化はフォレスト全体に対する不可逆な変更（無効化不可）であるため、本番フォレストでは絶対に実行せず、分離した検証用のフォレストだけで試してください。また、JEA エンドポイントの登録は対象サーバーの WinRM 構成を変更するため、確認後は `Unregister-PSSessionConfiguration -Name SvcMaintenance -Force` と、作成した `ServiceRoles` モジュール フォルダーおよび `C:\JeaTranscripts` の削除を実行して元に戻してください。

<a id="ch60-screen-verify-52-02-a-section" name="ch60-screen-verify-52-02-a-section"></a>

#### 4.3.1 期限付きでグループに追加した直後の member（TTL が残っている）

DC（`fdc01`）の管理者 PowerShell で、`JIT-Admins` に `ops01` を 10分の期限付きで追加し、直後の `member` 属性の TTL を確認します。

```powershell
Add-ADGroupMember -Identity 'JIT-Admins' -Members 'ops01' -MemberTimeToLive (New-TimeSpan -Minutes 10)
Get-ADGroup JIT-Admins -Properties member -ShowMemberTimeToLive | Format-List Name, member
```

<a id="ch60-screen-verify-52-02-a" name="ch60-screen-verify-52-02-a"></a>

![画面60-5a 期限付きでグループに追加した直後の member（TTL が残っている）](../images/captures/VERIFY-60-02-a.png)

**画面60-5a**　期限付きでグループに追加した直後の member（TTL が残っている）

続いて `ops01` の資格情報で TGT を取得し、有効期間を確認します。

```powershell
# runas /netonly /user:ops01@contoso.net powershell で開いたセッションから DC 共有へアクセスして TGT を取得する
dir \\fdc01.contoso.net\netlogon | Out-Null
klist tgt | Select-String 'ClientName|StartTime|EndTime|RenewUntil'
```

<a id="ch60-screen-verify-52-02-b" name="ch60-screen-verify-52-02-b"></a>

![画面60-5b 追加の後に取得した TGT の有効期間（残りの所属時間に制限される）](../images/captures/VERIFY-60-02-b.png)

**画面60-5b**　追加の後に取得した TGT の有効期間（残りの所属時間に制限される）

約 10分後に同じグループを再度確認します。

```powershell
Get-ADGroupMember JIT-Admins
Get-ADGroup JIT-Admins -Properties member -ShowMemberTimeToLive | Format-List Name, member
```

<a id="ch60-screen-verify-52-02-c" name="ch60-screen-verify-52-02-c"></a>

![画面60-5c 期限が満了した後のグループ（TTL の満了で所属が消えている）](../images/captures/VERIFY-60-02-c.png)

**画面60-5c**　期限が満了した後のグループ（TTL の満了で所属が消えている）

一方、`ops01` でサインインしたセッションをそのまま保ち、時間をおいて `whoami /groups` を 2 回実行します。

```powershell
whoami; Get-Date
whoami /groups | findstr JIT-Admins
# 時間をおいて、同じサインイン済みのセッションで再実行
Get-Date; whoami /groups | findstr JIT-Admins
```

<a id="ch60-screen-verify-52-02-d" name="ch60-screen-verify-52-02-d"></a>

![画面60-5d サインイン済みのセッションで時間をおいて 2 回確かめた、トークンのグループ](../images/captures/VERIFY-60-02-d.png)

**画面60-5d**　サインイン済みのセッションで時間をおいて 2 回確かめた、トークンのグループ

別のフォレスト `contoso.net` の DC（`fdc01`）では、Privileged Access Management Feature が有効になっています（`EnabledScopes` に `CN=Partitions,CN=Configuration,DC=contoso,DC=net` が入ります）。有効化は `Enable-ADOptionalFeature 'Privileged Access Management Feature' -Scope ForestOrConfigurationSet -Target 'contoso.net'` で行い、実行時に元に戻せない操作だと警告されます。グループ `JIT-Admins` に、管理者ではないユーザー `ops01` を 10分の期限付きで追加すると、[画面60-5a](#ch60-screen-verify-52-02-a)のようになります。追加直後の `member` は `<TTL=594>,CN=ops01,CN=Users,DC=contoso,DC=net` で、残り時間が秒で付きます。その後、`ops01` の資格情報でネットワーク接続する PowerShell（`runas /netonly /user:ops01@contoso.net powershell` で開いたもの）で、DC の共有 `\\fdc01.contoso.net\netlogon` に接続して TGT を取得し、`klist tgt` を実行すると、[画面60-5b](#ch60-screen-verify-52-02-b)のようになります。`StartTime` が 20:55:24、`EndTime` が 21:05:08 で、有効期間は約 10分、`RenewUntil` も `EndTime` と同じです。所属の残り時間に合わせて、ドメインの既定（10時間、7日。[第31章 2.6.1節](31-kerberos.md#ch31-ticket-structure-and-lifetime-2ae3b61)）より短くなっています。

約 10分後の[画面60-5c](#ch60-screen-verify-52-02-c)では、`Get-ADGroupMember JIT-Admins` の出力も、`Get-ADGroup JIT-Admins -Properties member -ShowMemberTimeToLive` の `member` も空になっています。

[画面60-5d](#ch60-screen-verify-52-02-d)は、`ops01` でサインインしたセッションをそのまま保ち、時間をおいて `whoami /groups | findstr JIT-Admins` を 2 回実行した結果で、2 回とも `CONTOSO\JIT-Admins` が返ります。

実行時の警告のとおり、期限付き所属の機能は一度有効にすると無効にできず（`IsDisableable` が False）、範囲はフォレスト全体（`CN=Partitions`）です。`<TTL=594>` は、10分（600秒）から数秒たった残り時間を表します。期限が来ると、外す操作をしなくても所属は消えます。期限切れの判定は DC がその場で行うため、メンバーの削除はどの DC でも即座に反映されます（追加は複製を待ちます）。[[6]](#ch60-ref-6) 期限付きの所属で得た TGT の有効期間は、残りの時間に制限されます（[画面60-5b](#ch60-screen-verify-52-02-b)）。[[5]](#ch60-ref-5) 一方、アクセス トークンはサインインのときに作られ、そのセッションの間は作り直されません。そのため、期限の前にサインインして作成されたトークンは、所属が消えた後もグループを持ち続けます（[第37章 2.4.6節](37-access-tokens.md#ch37-logon-token-2269378)）。

<a id="ch60-screen-verify-52-03-a-section" name="ch60-screen-verify-52-03-a-section"></a>

#### 4.3.2 JEA のセッション構成とエンドポイントの登録結果

メンバー サーバー（`srv01`）で JEA のロール機能ファイルとセッション構成ファイルを作成して登録し、クライアント端末から非管理者ユーザー（`svcop01`）で接続した後にトランスクリプトを確認して片付けます。

```powershell
# メンバー サーバー srv01（管理者 PowerShell）でロール機能・セッション構成を作成し登録する
$m = 'C:\Program Files\WindowsPowerShell\Modules\ServiceRoles'; New-Item -ItemType Directory -Path ($m + '\RoleCapabilities'), 'C:\JeaTranscripts' -Force | Out-Null
New-ModuleManifest -Path ($m + '\ServiceRoles.psd1')
New-PSRoleCapabilityFile -Path ($m + '\RoleCapabilities\SvcRestart.psrc') -VisibleCmdlets 'Get-Service', @{ Name = 'Restart-Service'; Parameters = @{ Name = 'Name'; ValidateSet = 'Spooler' } }
$rd = @{ 'AD\JEA-SvcOperators' = @{ RoleCapabilities = 'SvcRestart' } }
New-PSSessionConfigurationFile -Path ($m + '\SvcMaintenance.pssc') -SessionType RestrictedRemoteServer -RunAsVirtualAccount -TranscriptDirectory C:\JeaTranscripts -RoleDefinitions $rd
Register-PSSessionConfiguration -Name SvcMaintenance -Path ($m + '\SvcMaintenance.pssc') -Force | Out-Null

# クライアント端末から svcop01 として接続し許可・拒否を確認する
$s = New-PSSession -ComputerName srv01.ad.example.com -ConfigurationName SvcMaintenance
Invoke-Command -Session $s -ScriptBlock { Get-Command; Get-Service -Name Spooler; Restart-Service -Name Spooler; Restart-Service -Name W32Time; Get-Process }
Remove-PSSession $s

# メンバー サーバー srv01 で最新トランスクリプトの接続者と実行主体を確認し、確認後に登録と作成したフォルダーを削除する
$t = Get-ChildItem C:\JeaTranscripts -Recurse -File | Sort-Object LastWriteTime | Select-Object -Last 1
Select-String -Path $t.FullName -Pattern 'Username:|RunAs User:|Configuration Name:|CommandInvocation\(Restart-Service\)|ParameterBinding\(Restart-Service\)' | ForEach-Object Line
Get-WinEvent -FilterHashtable @{LogName='System'; Id=7036} -MaxEvents 20 | Where-Object { $_.Message -like '*Print Spooler*' } | Select-Object -First 2 | Format-Table TimeCreated, Message -AutoSize
Unregister-PSSessionConfiguration -Name 'SvcMaintenance' -Force
Remove-Item $m, 'C:\JeaTranscripts' -Recurse -Force -ErrorAction SilentlyContinue
```

<a id="ch60-screen-verify-52-03-a" name="ch60-screen-verify-52-03-a"></a>

![画面60-6a ロール機能とセッション構成を作り、エンドポイント SvcMaintenance を登録する](../images/captures/VERIFY-60-03-a.png)

**画面60-6a**　ロール機能とセッション構成を作り、エンドポイント SvcMaintenance を登録する

<a id="ch60-screen-verify-52-03-b" name="ch60-screen-verify-52-03-b"></a>

![画面60-6b 管理者ではない利用者が JEA のセッションで行う操作と、範囲外の拒否](../images/captures/VERIFY-60-03-b.png)

**画面60-6b**　管理者ではない利用者が JEA のセッションで行う操作と、範囲外の拒否

<a id="ch60-screen-verify-52-03-c" name="ch60-screen-verify-52-03-c"></a>

![画面60-6c トランスクリプトに残る接続者と実行主体](../images/captures/VERIFY-60-03-c.png)

**画面60-6c**　トランスクリプトに残る接続者と実行主体

メンバー サーバーの昇格した PowerShell で、ロール機能ファイル `SvcRestart.psrc` とセッション構成ファイル（`.pssc`）を作り、`Register-PSSessionConfiguration` でエンドポイント `SvcMaintenance` を登録すると、[画面60-6a](#ch60-screen-verify-52-03-a)のようになります。ロール機能ファイルは、セッション構成のロール名から参照されるよう、モジュール `ServiceRoles` の `RoleCapabilities` フォルダーに置きます。`SvcRestart.psrc` の `VisibleCmdlets` は、`Get-Service` と、`Name` パラメーターを `Spooler` だけに限った `Restart-Service` です。セッション構成ファイルは `SessionType` が `RestrictedRemoteServer`、`TranscriptDirectory` が `C:\JeaTranscripts`、`RunAsVirtualAccount` が `$true` で、`RoleDefinitions` は `JEA-SvcOperators` に `SvcRestart` を割り当てます。`RoleDefinitions` は、主体ごとに割り当てるロールを表します。登録した構成の `Permission` はそのグループに対する `AccessAllowed` だけで、接続できる主体は `RoleDefinitions` に書いた主体です。[[9]](#ch60-ref-9) コマンドは、メンバー サーバーのローカル管理者に属する一時的なアカウント（仮想アカウント）で動きます。[[9]](#ch60-ref-9)

別の端末（クライアント）で、Domain Admins ではない `JEA-SvcOperators` のメンバー（`svcop01`）として、このエンドポイントに `New-PSSession` で接続すると、[画面60-6b](#ch60-screen-verify-52-03-b)のようになります。`Get-Command` は `Clear-Host`、`Exit-PSSession`、`Get-Command`、`Get-FormatData`、`Get-Help`、`Get-Service`、`Measure-Object`、`Out-Default`、`Restart-Service`、`Select-Object` の10件に制限されます。`Get-Service -Name Spooler` は `Running` を返し、`Restart-Service -Name Spooler` は何も出力せずに成功します。`Restart-Service -Name W32Time` は `The argument "W32Time" does not belong to the set "Spooler" specified by the ValidateSet attribute.` で拒否されます。`Get-Process` は `The term 'Get-Process' is not recognized as the name of a cmdlet, ...` となります。10件のうち 8件は、`RestrictedRemoteServer` のセッションで既定で使えるコマンドで、ロールで公開した `Get-Service` と `Restart-Service` の2件が加わっただけです。[[9]](#ch60-ref-9) 範囲外の引数値は ValidateSet で、公開していないコマンドは存在しないものとして拒否されます。この利用者は管理者ではありませんが、公開された `Restart-Service` だけはエンドポイントの仮想アカウントの権限で実行できます。ただし、利用者が既定のエンドポイントや RDP でサーバーに接続できる場合、その経路は JEA に制限されません。JEA の効果が出るのは、利用者を広い管理者ロールから外したときです。[[3]](#ch60-ref-3)

[画面60-6c](#ch60-screen-verify-52-03-c)は、同じメンバー サーバーの昇格した PowerShell で、`TranscriptDirectory` にある最新のトランスクリプトから、接続者と実行主体の行を取り出したものです。出力には `Username`（`svcop01`）、`RunAs User`（`WinRM Virtual Users\WinRM VA_1_..._svcop01`）、`Configuration Name`（`SvcMaintenance`）、および `Restart-Service` の `Name` に `Spooler` を渡した記録が残っています。System ログのイベント 7036 には、Print Spooler が停止して実行中に戻った記録（2件）が並びます。接続したのは利用者本人のアカウントですが、コマンドは仮想アカウントで動いたことと、実行した内容が記録に残ることを確かめられます。

<a id="ch60-observe-protected-users" name="ch60-observe-protected-users"></a>

### 4.4 Protected Users の所属変更とチケットの有効期間を確認する

[Protected Users](#ch60-protected-users) の所属とドメイン機能レベルを調べ、グループへ追加する前と、追加して再サインインした後で TGT の有効期間や認証方式がどう変わるかを比較します（端末側の `CachedLogonsCount` の表示は[2.4.1節](#ch60-observe-protected-users-and-cached-logons)）。グループへの追加は対象ユーザーの NTLM 認証やオフライン サインインを止めるため、試験用のユーザーに限定し、確認後は `Remove-ADGroupMember -Identity 'Protected Users' -Members <ユーザー> -Confirm:$false` で元に戻してください。

<a id="ch60-screen-verify-52-04-a-section" name="ch60-screen-verify-52-04-a-section"></a>

#### 4.4.1 Protected Users の種類・ドメインの機能レベルとグループへの追加

DC（`dc01`）の管理者 PowerShell で、`Protected Users` の属性とドメイン機能レベルを確かめ、試験用ユーザーを追加します（確認後に `Remove-ADGroupMember` で外します）。

```powershell
Get-ADGroup 'Protected Users' | Select-Object Name, GroupScope, GroupCategory
(Get-ADDomain).DomainMode
Add-ADGroupMember -Identity 'Protected Users' -Members 'sales01'
Get-ADGroupMember -Identity 'Protected Users' | Select-Object Name, SamAccountName
```

<a id="ch60-screen-verify-52-04-a" name="ch60-screen-verify-52-04-a"></a>

![画面60-7a Protected Users の種類・ドメインの機能レベルと、グループへの追加](../images/captures/VERIFY-60-04-a.png)

**画面60-7a**　Protected Users の種類・ドメインの機能レベルと、グループへの追加

追加前と、グループ追加後に再サインインした後で、クライアント端末の PowerShell から `klist tgt` を実行します。

```powershell
whoami; Get-Date
klist tgt | Select-String 'ClientName|StartTime|EndTime|RenewUntil'
```

<a id="ch60-screen-verify-52-04-b" name="ch60-screen-verify-52-04-b"></a>

![画面60-7b 追加前の TGT の有効期間](../images/captures/VERIFY-60-04-b.png)

**画面60-7b**　追加前の TGT の有効期間

<a id="ch60-screen-verify-52-04-d" name="ch60-screen-verify-52-04-d"></a>

![画面60-7c 追加後に再サインインしたときの TGT の有効期間](../images/captures/VERIFY-60-04-d.png)

**画面60-7c**　追加後に再サインインしたときの TGT の有効期間

```powershell
# 確認後、試験ユーザーを Protected Users から外す（dc01 の管理者 PowerShell）
Remove-ADGroupMember -Identity 'Protected Users' -Members 'sales01' -Confirm:$false
```

画面60-7a〜7c の内容は次のとおりです。

- [画面60-7a](#ch60-screen-verify-52-04-a)：DC の管理者 PowerShell で、`Protected Users` が `GroupScope` `Global`、`GroupCategory` `Security` であることと、`(Get-ADDomain).DomainMode` が `Windows2016Domain`（DC 側の制限の条件である 2012 R2 以上を満たす値）であることを確かめ、`Add-ADGroupMember` で対象ユーザーを追加してメンバーが 1件であることを確認しています。
- [画面60-7b](#ch60-screen-verify-52-04-b)：追加前の TGT で、`StartTime` が `11/15/2026 19:40:04`、`EndTime` が `11/16/2026 5:40:04`（10時間後）、`RenewUntil` が `11/22/2026 19:40:04`（7日後）です。
- [画面60-7c](#ch60-screen-verify-52-04-d)：グループに加えた後にクライアントを再起動してサインインし直した結果で、`StartTime` が `20:17:27`、`EndTime` が `0:17:27`（4時間後）、`RenewUntil` が `0:17:27` で `EndTime` と同じになっています。

次の表は、`Protected Users` への追加の前後、Tier 0 アカウントの下位端末へのログオンを拒否する GPO の有無、ローカル アカウントのネットワーク／RDP ログオンを拒否する設定の有無で、何が変わるかをまとめたものです。

| 設定・状態 | 適用前（既定） | 適用後 | 確認できる変化 |
| --- | --- | --- | --- |
| **`Protected Users` への追加**（DFL 2012 R2 以上） | TGT は既定の **10時間**、更新期限 **7日**。NTLM・キャッシュ資格情報も利用可 | 再サインイン後の TGT は **4時間（240分）**固定、更新不可。NTLM・DES／RC4・オフライン検証子を拒否 | `klist tgt` の `EndTime` と `RenewUntil` が 4時間で一致（[画面60-7b](#ch60-screen-verify-52-04-b)→[画面60-7c](#ch60-screen-verify-52-04-d)） |
| **Tier 0 アカウントの下位端末へのログオン拒否 GPO**（`Deny log on locally` / `Deny log on through Remote Desktop Services` など） | 誤って Tier 0 管理者で一般端末へサインインでき、端末に資格情報が残る | 下位端末へのサインインが即時拒否され、資格情報の露出を防止 | 拒否時にログオン画面で拒否メッセージが表示され、端末の Security ログにイベント `4625`（状態 `0xC000015B`）が記録される |
| **ローカル アカウントのネットワーク／RDP ログオン拒否**（`S-1-5-113`（すべてのローカル アカウント）または `S-1-5-114`（Administrators に属するローカル アカウント）を拒否 GPO へ追加） | 取得した LAPS パスワードでネットワーク越しに SMB/RDP 接続できてしまう | コンソールからの緊急保守だけを残し、ネットワーク・RDP 経由の横展開を遮断 | ネットワーク／RDP 接続が拒否され、イベント `4625` が記録される |

`S-1-5-113` を拒否すると、管理者ではないローカル アカウントのログオンも止まります。フェールオーバー クラスターは、管理者ではないローカル アカウント（`CLIUSR`）をノードの管理に使うため、クラスターでは `S-1-5-114` を使います。

<a id="ch60-summary" name="ch60-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| Domain Admins の人数を減らすだけでコントロール プレーンを守れないのはなぜか | DC の仮想化ホスト、バックアップ、GPO、PKI、LAPS の読取・復号権限など、管理者グループの外にもコントロール プレーンを変更できる経路が存在するためです。 | [2.1節](#ch60-privileged-control-plane) |
| クリーンソースの原則において、踏み台サーバーだけで一般端末からの特権操作を守れないのはなぜか | 管理セッションの安全性は接続元デバイスの信頼水準が上限になり、侵害された一般端末では入力や資格情報・セッションを奪えるためです。 | [2.2節](#ch60-trusted-admin-workstations)、[4.2節](#ch60-observe-trusted-admin-workstations) |
| AD の期限付きグループ所属が満了した直後でも、既存セッションの権限が残ることがあるのはなぜか | KDC が発行する TGT の寿命は残り時間に制限されますが、サインイン済みのローカル セッションのアクセス トークンは再サインインまで更新されないためです。 | [2.3節](#ch60-jit-jea)、[4.3節](#ch60-observe-jit-jea) |
| Protected Users にサービス アカウントやコンピューター アカウントを入れないのはなぜか | ホスト上にパスワードや証明書を持つため同じローカル保護にならず、DC 側の制限（NTLM 拒否や着信認証の失敗、240分 TGT 固定）で業務や管理通信が停止するためです。 | [2.4節](#ch60-protected-users)、[4.4節](#ch60-observe-protected-users) |

Protected Users の NTLM 制限は[第32章 3.8節](32-ntlm-authentication.md#ch32-protected-users-cg)、サインイン済みセッションのトークン更新は[第37章 2.4節](37-access-tokens.md#ch37-logon-token)、権限の委任は[第41章](41-administrative-delegation.md#ch41-overview)にあります。常設の特権削減とログオン先制限を含む構成の強化は[第63章「Active Directory のハーデニング」](63-ad-hardening.md#ch63-overview)、Tier モデルの設計と導入手順は[第64章「Active Directory Tier モデルの設計と導入」](64-tier-model.md#ch64-overview)、PAW の具体的な構築は[第65章](65-paw-build-example.md#ch65-overview)にあります。

[第61章「Windows LAPS の仕組み」](61-windows-laps.md#ch61-overview)では、ローカル管理者と DSRM のパスワードをデバイスごとに管理し、1台の侵害がほかのデバイスへ広がる横展開を防ぐ仕組みを説明します。

<a id="ch60-references" name="ch60-references"></a>

## 参考資料
- [1] <a id="ch60-ref-1" name="ch60-ref-1"></a>AD DS Tier Model for Privileged Access Security in Windows Server（AD Tier モデルとコントロール プレーンの分離）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/tier-model
- [2] <a id="ch60-ref-2" name="ch60-ref-2"></a>Why are privileged access devices important（クリーンソース、端末と全経路）。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-devices
- [3] <a id="ch60-ref-3" name="ch60-ref-3"></a>Overview of Just Enough Administration。https://learn.microsoft.com/en-us/powershell/scripting/security/remoting/jea/overview
- [4] <a id="ch60-ref-4" name="ch60-ref-4"></a>Guidance about how to configure protected accounts（Protected Users、サービス アカウントとコンピューター アカウントの制約）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/how-to-configure-protected-accounts
- [5] <a id="ch60-ref-5" name="ch60-ref-5"></a>What's new in Windows Server 2016（Privileged access management、期限付きのグループ所属と TGT）。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-in-windows-server-2016
- [6] <a id="ch60-ref-6" name="ch60-ref-6"></a>Privileged Access Management for Active Directory Domain Services（MIM PAM、要塞フォレスト、期限切れの評価、新規展開の推奨）。https://learn.microsoft.com/en-us/microsoft-identity-manager/pam/privileged-identity-management-for-active-directory-domain-services
- [7] <a id="ch60-ref-7" name="ch60-ref-7"></a>Success criteria for privileged access strategy（クリーンソースの原則）。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-success-criteria
- [8] <a id="ch60-ref-8" name="ch60-ref-8"></a>Configure Credential Guard（既定の有効化、SecurityServicesRunning の値）。https://learn.microsoft.com/en-us/windows/security/identity-protection/credential-guard/configure
- [9] <a id="ch60-ref-9" name="ch60-ref-9"></a>JEA Session Configurations（RestrictedRemoteServer、仮想アカウント、セッション構成ファイル）。https://learn.microsoft.com/en-us/powershell/scripting/security/remoting/jea/session-configurations
- [10] <a id="ch60-ref-10" name="ch60-ref-10"></a>Microsoft Learn: Remote Credential Guard（Restricted Admin との相違と前提）。https://learn.microsoft.com/en-us/windows/security/identity-protection/remote-credential-guard
- [11] <a id="ch60-ref-11" name="ch60-ref-11"></a>MS-ADTS: ExpandShadowPrincipal（外部の SID と期限付きの所属）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/23b503c1-1db4-4d15-9cfa-35372e52feb5

[前の章：第59章](59-passwordless-public-key-auth.md)｜[目次](../README.md#章一覧)｜[次の章：第61章](61-windows-laps.md)
