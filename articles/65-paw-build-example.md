# PAW の構築例

<!-- chapter-format: playbook -->

[前の章：第64章](64-tier-model.md)｜[目次](../README.md#章一覧)｜[次の章：第66章](66-post-compromise-forest-recovery.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-02**。主対象は、Windows Server 2025 の Active Directory Domain Services（AD DS）のドメインに参加する Windows 11 Enterprise の特権アクセスワークステーション（PAW）です。例2と、Azure Bastion を使う経路は、2026年12月2日時点の Microsoft Entra と Microsoft Intune を対象にします。

> [!CAUTION]
> **PAW を実際の環境に構築するときは、必ず専門家と協議し、その指示のもとで進めてください。本章の手順だけを頼りに、実際の環境で作業を始めないでください。**
> 本章は、PAW の構築で何をする必要があるかを理解するための、概要と見本です。実際の環境では、組織の構成や運用に合わせて、手順の調整や組み替えが必要になります。

<a id="ch65-key-points" name="ch65-key-points"></a>

**この章のキーポイント**

- [特権アクセスワークステーション](../GLOSSARY.md#term-paw)（PAW）は、特権アカウントを使うための専用の端末です。メール、Web 閲覧、業務アプリを置かず、管理者も PAW の上では標準の利用者として使います。
- オンプレミスの [Tier 0](../GLOSSARY.md#term-tier-model) を管理する PAW（例1：[グループ ポリシー オブジェクト](../GLOSSARY.md#term-gpo)（GPO）で構成する PAW）は、GPO だけで作れます。[Microsoft Entra ID](../GLOSSARY.md#term-entra-id)、Azure、Microsoft のクラウド サービスを守る PAW（例2：Microsoft Entra ID、Intune、Defender for Endpoint で構成する PAW）は、Intune と条件付きアクセスで作ります。どちらの例でも、PAW 自体は専用の物理端末として用意します。[ドメイン コントローラー](../GLOSSARY.md#term-dc)（DC）を管理する PAW は、その用途の専用にします。
- Intune で構成する PAW は本来クラウドの特権を守るための端末ですが、オンプレミスの AD の管理に統合して使う構成の例として、Azure Bastion を経由する経路があります。この経路では、途中の部品（管理用サーバー）と、Intune で構成する PAW（資格情報を入力する端末） がすべて Tier 0 になります。条件付きアクセス、Intune、Privileged Identity Management（PIM）、Azure のサブスクリプションを変えられる管理者も、Tier 0 として守ります。
- 組み込みの特権グループのメンバー（Domain Admins など）は、cloud [Kerberos](../GLOSSARY.md#term-kerberos) 信頼や FIDO2 セキュリティ キーでオンプレミスの AD にサインインできません。Tier 0 のアカウントの強い認証は、スマート カードなどで行います。
- この章の例は最低限の見本です。本番環境では、アクセス先の URL を段階的に制限し、PAW と途中の部品の上でできる管理操作を厳しく制限する構成を足します。

**目次**

- [1. 判断の枠組み](#ch65-overview)
  - [1.1 この章で作るもの](#ch65-scope)
  - [1.2 PAW の要件](#ch65-requirements)
  - [1.3 どの形を選ぶか](#ch65-choose)
  - [1.4 Intune で構成する PAW からオンプレミスの AD を管理するときの前提](#ch65-cloud-premises)
- [2. 段階ごとの進め方](#ch65-basics)
  - [2.1 例1の全体：作る GPO と OU](#ch65-ex1-overview)
  - [2.2 段階1 例1：置き場所を作る](#ch65-s01-places)
  - [2.3 段階2 例1：端末を用意する](#ch65-s02-device)
  - [2.4 段階3 例1：ローカルの管理者を固定する](#ch65-s03-local-admin)
  - [2.5 段階4 例1：ログオンできる利用者と端末を限定する](#ch65-s04-logon)
  - [2.6 段階5 例1：通信先を制限する](#ch65-s05-network)
  - [2.7 段階6 例1：実行できるアプリを制限する](#ch65-s06-apps)
  - [2.8 段階7 例1：資格情報を守る](#ch65-s07-credentials)
  - [2.9 段階8 例1：ベースラインを当て、保守の方法を決める](#ch65-s08-baseline)
  - [2.10 例2の全体：要る製品と前提](#ch65-ex2-overview)
  - [2.11 段階9 例2：アカウントと役割を分ける](#ch65-s09-accounts)
  - [2.12 段階10 例2：端末を登録する](#ch65-s10-enroll)
  - [2.13 段階11 例2：端末の設定を厳しくする](#ch65-s11-harden)
  - [2.14 段階12 例2：条件付きアクセスで管理ポータルへの接続を限定する](#ch65-s12-ca)
  - [2.15 Bastion の形の全体：構成と、接続を限定する仕組み](#ch65-bastion)
  - [2.16 段階13 Bastion の形：Azure の仮想ネットワークと管理用サーバーを用意する](#ch65-s13-azure-base)
  - [2.17 段階14 Bastion の形：Bastion を作り、サインインの方式を確かめる](#ch65-s14-bastion)
  - [2.18 段階15 Bastion の形：PIM と条件付きアクセスで Bastion への接続を限定する](#ch65-s15-pim-ca)
  - [2.19 段階16 Bastion の形：通しで確かめ、記録と緊急の経路を整える](#ch65-s16-e2e)
- [3. 詳細と備え](#ch65-details)
  - [3.1 要件の突き合わせ](#ch65-requirements-crosscheck)
  - [3.2 Azure Bastion の SKU と機能](#ch65-bastion-sku)
  - [3.3 Azure Bastion 経由でオンプレミス AD を管理するときの責務と境界](#ch65-compare)
  - [3.4 最低限の見本に足すもの](#ch65-additions)
  - [3.5 よくある失敗](#ch65-mistakes)
  - [3.6 設定値・既定値・上限の一覧](#ch65-settings-summary)
- [4. 段階ごとの確認手順](#ch65-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch65-ho-tools)
  - [4.2 事前の確認：Tier 0 のアカウントの保護のもとで、クラウド経由のサインインが成立するかを確かめる](#ch65-check-pre)
  - [4.3 段階1の確認：OU とグループを確かめる](#ch65-check-s01)
  - [4.4 段階2の確認：Windows LAPS の復号、ローカルの管理者でのサインイン、BitLocker の回復情報を確かめる](#ch65-check-s02)
  - [4.5 段階3の確認：PAW の利用者のトークンから Administrators が外れることを確かめる](#ch65-check-s03)
  - [4.6 段階4の確認：PAW へのログオンの許可と、一般の端末でのログオンの拒否を確かめる](#ch65-check-s04)
  - [4.7 段階5の確認：送信と受信の遮断、適用の後のポリシーの更新、DC に届かないときの戻し方を確かめる](#ch65-check-s05)
  - [4.8 段階6の確認：許可していないプログラムが、監査で記録され、強制で止まることを確かめる](#ch65-check-s06)
  - [4.9 段階7の確認：スマート カードの必須、昇格の画面での動作、RDP の接続先に資格情報が残らないことを確かめる](#ch65-check-s07)
  - [4.10 段階8の確認：ベースラインの優先度と、適用された GPO を確かめる](#ch65-check-s08)
  - [4.11 段階9の確認：特権ロールのアカウントがクラウド専用であることを確かめる](#ch65-check-s09)
  - [4.12 段階10の確認：端末の参加の状態と、PAW の目印を確かめる](#ch65-check-s10)
  - [4.13 段階11の確認：準拠の状態、アプリの制御、通信先の制限を確かめる](#ch65-check-s11)
  - [4.14 段階12の確認：PAW 以外の端末から管理ポータルに入れないことと、端末のリスクの条件の設定の場所を確かめる](#ch65-check-s12)
  - [4.15 段階13の確認：管理用サーバーの受信の規則と、役割の割り当てを確かめる](#ch65-check-s13)
  - [4.16 段階14の確認：Bastion を通したサインインの方式と、接続の記録を確かめる](#ch65-check-s14)
  - [4.17 段階15の確認：有効化しないと接続できないことと、PAW 以外の端末で有効化できないことを確かめる](#ch65-check-s15)
  - [4.18 段階16の確認：PIM の有効化から DC までの記録と、例1の PAW からの経路を確かめる](#ch65-check-s16)
- [まとめ](#ch65-summary)
- [参考資料](#ch65-references)

<a id="ch65-overview" name="ch65-overview"></a>

## 1. 判断の枠組み

<a id="ch65-scope" name="ch65-scope"></a>

### 1.1 この章で作るもの

前の章の段階3（[第64章 2.3節](64-tier-model.md#ch64-stage3-accounts-paw)）は、管理の起点になる端末を PAW として用意することを求めています。この章では、PAW を作る手順の例を2つ（例1：GPO で構成する PAW、例2：Microsoft Entra ID、Intune、Defender for Endpoint で構成する PAW。以下、短く「Intune で構成する PAW」と呼びます）と、Intune で構成する PAW をオンプレミスの AD の管理にも統合して使う Bastion の経路の例を1つ示します。

| 区分と構成 | 守るもの | 作り方 | 段階 |
|---|---|---|---|
| PAW の例1（GPO で構成する PAW） | オンプレミスの AD（Tier 0） | 専用の物理端末をドメインに参加させ、GPO で設定を厳しくする | [段階1〜8](#ch65-ex1-overview) |
| PAW の例2（Intune で構成する PAW） | Microsoft Entra ID、Azure、Microsoft のクラウド サービスの特権 | 専用の物理端末を Microsoft Entra 参加にし、Intune と条件付きアクセスで設定を厳しくする | [段階9〜12](#ch65-ex2-overview) |
| 統合の経路（Bastion の形） | 例2の PAW をオンプレミスの AD 管理にも統合して使う経路 | Azure に置いた管理用サーバーへ、Azure Bastion で入る | [段階13〜16](#ch65-bastion) |

> [!CAUTION]
> この章の例は、PAW の最低限の見本です。本番環境では、PAW と途中の部品からアクセスできる URL を許可した宛先だけに段階的に制限し、PAW と途中の部品の上でできる管理操作（アプリの実行、コピー＆ペースト、ファイルの受け渡し、接続先の機能のリダイレクト）も厳しく制限してください。見本のまま本番環境へ適用しないでください。追加する構成の一覧は[3.4節](#ch65-additions)にあります。

例2の PAW の主な目的は、Microsoft Entra ID、Azure、および Microsoft のクラウド サービスを守ることです。Bastion の形は、その Intune で構成する PAW をオンプレミスの AD の管理にも統合して使う、実際の環境で使われている構成の例として紹介します。Microsoft の Tier モデルのページは、Intune などクラウドのサービスで管理する PAW から Tier 0 に入る経路を図で示しています[[11]](#ch65-ref-11)（ハイブリッド環境全体のモデルと移行の優先順位は[第73章 2.8節](73-hybrid-identity-entra-connect.md#ch73-eam-ramp)）。このページは、Azure Bastion を標準経路として名指ししていません。この章の Bastion の形は、本書がその経路に当てはめた具体的な構成の例です。Azure Bastion は中継（intermediary）の指針で攻撃面の小さいクラウド サービスとして挙げられています[[1]](#ch65-ref-1)。

管理の起点となる端末と途中の部品が、接続先と同じ層（Tier 0）に含まれる関係を[図65-1](#figure-65-paw-build-example-01)に示します。

<a id="figure-65-paw-build-example-01" name="figure-65-paw-build-example-01"></a>

![図65-1 管理の起点と途中の部品は、接続先と同じ層になる](../images/65-paw-build-example-01.png)

**図65-1**　管理の起点と途中の部品は、接続先と同じ層になる

[図65-1](#figure-65-paw-build-example-01)のように、接続先の層を決めるのはネットワーク上の置き場所ではなく、資格情報を入力する起点端末と、管理の途中で触れる部品です。Tier 0 の DC を管理する PAW、更新サーバー、途中の踏み台サーバーはすべて Tier 0 の枠の内側に置き、Tier 2 の一般端末を経路に入れません。

<a id="ch65-requirements" name="ch65-requirements"></a>

### 1.2 PAW の要件

PAW の要件は、3つの資料から取ります。

- Microsoft の現行の指針：端末の水準を Enterprise、Specialized、Privileged の3つに分け、Privileged の水準の端末を PAW とします。Microsoft Entra の管理者の役割のほか、Domain Admins や Enterprise Admins などのメンバーが対象です[[2]](#ch65-ref-2)[[3]](#ch65-ref-3)。
- Microsoft の保管用の指針：オンプレミスの AD の Tier 0 向けの作り方が、GPO だけの手順として載っています[[4]](#ch65-ref-4)。
- 米国防情報システム局（DISA）の Windows PAW のセキュリティ技術導入ガイド（STIG）：Microsoft の文書ではなく、米国防総省向けの技術要件です。米国国立標準技術研究所（NIST）のチェックリストの一覧に、Ver 3 Rel 3（2026年4月）として登録されています[[5]](#ch65-ref-5)。この章は、公開されている規則の一覧から、要件の主題だけを使います[[6]](#ch65-ref-6)。

| 番号 | 要件 | 理由 |
|---:|---|---|
| 1 | メール、Web 閲覧、業務アプリを置かない | 攻撃コードが端末に入る主な経路を、特権のセッションと同じ端末から取り除くため[[3]](#ch65-ref-3) |
| 2 | 管理者を標準の利用者として使い、ローカルの管理者権限を与えない | 端末の管理者は、そこでサインインする特権アカウントの資格情報を盗める立場にあるため[[3]](#ch65-ref-3) |
| 3 | ローカルの特権グループのメンバーを固定する | メンバーが増えると、PAW を制御できる者の範囲が見えなくなるため[[4]](#ch65-ref-4) |
| 4 | PAW へのログオンと、PAW 以外へのログオンを制限する | 上位の資格情報を、信頼の低い端末に置かないため[[4]](#ch65-ref-4) |
| 5 | 受信を遮断し、インターネットへの送信を遮断する（URL は既定で拒否） | 外からの接続と、外部へ出る経路を断つため[[3]](#ch65-ref-3) |
| 6 | アプリの実行を制御する | 許可していないコードを動かさないため[[3]](#ch65-ref-3) |
| 7 | アプリは管理された経路でだけ導入する | 利用者が自分でアプリを入れられると、実行の制御が崩れるため[[3]](#ch65-ref-3) |
| 8 | ハードウェアで起動と鍵を守る | 端末の改ざんと、ディスクの持ち出しに備えるため。トラステッド プラットフォーム モジュール（TPM）2.0、Secure Boot、BitLocker、仮想化ベースのセキュリティを使う[[3]](#ch65-ref-3) |
| 9 | 資格情報を端末と接続先で守る | 資格情報の窃取と再利用を防ぐため。Credential Guard、[Protected Users](../GLOSSARY.md#term-protected-users)、接続先に資格情報を渡さない RDP を使う[[3]](#ch65-ref-3)[[4]](#ch65-ref-4)[[7]](#ch65-ref-7) |
| 10 | 特権アカウントに強い認証（2要素）を使う | パスワードだけでは、盗まれたときに防げないため[[8]](#ch65-ref-8) |
| 11 | 構築と更新の元を信頼できるものにする | 管理する側の信頼を、管理される側以上にするため[[9]](#ch65-ref-9) |
| 12 | PAW のローカルの管理者のアカウントと、AD を管理するアカウントを分け、同じセッションで同時に使わない | Tier 0 の資格情報があるセッションで昇格した処理を動かすと、その処理から資格情報を盗まれうるため[[3]](#ch65-ref-3)[[6]](#ch65-ref-6) |
| 13 | DC を管理する PAW は、その用途の専用にする | 用途を兼ねると、一方の侵害が他方へ届くため[[6]](#ch65-ref-6) |
| 14 | 端末を管理し、状態を確かめ続ける | 状態が崩れた端末を、特権の操作に使う端末から外すため。現行の指針は、Intune、Defender for Endpoint、準拠の判定を使う[[3]](#ch65-ref-3)[[10]](#ch65-ref-10) |

14の要件を、守る対象ごとに6つの防御と継続的な監視にまとめた見方を[図65-2](#figure-65-paw-build-example-07)に示します。

<a id="figure-65-paw-build-example-07" name="figure-65-paw-build-example-07"></a>

![図65-2 PAW が満たす6つの防御要件](../images/65-paw-build-example-07.png)

**図65-2**　PAW が満たす6つの防御要件

[図65-2](#figure-65-paw-build-example-07)のとおり、要件表の1〜13行は、端末そのものを信頼できる状態に保つ防御（クリーンな起点・ローカルの管理者の剥奪・アプリ実行の制御）と、特権の資格情報が通る道を限定する防御（相互のログオン制限・通信経路の制限・資格情報の保護）の6つに分かれ、14行目の継続的な管理がこれらを支えます。構成ごとの充足度には差があるため、採用前に要件表と突き合わせて不足分を補います。

要件11のクリーンソースの原則（[第60章 2.2節](60-privileged-access.md#ch60-trusted-admin-workstations)）は、本章の構築では、踏み台サーバーではなく PAW を起点にすること、途中の部品（踏み台サーバー、更新サーバー、クラウド経由の管理用サーバー）を接続先と同じ Tier 0 として扱うこと[[11]](#ch65-ref-11)、そして PAW の[組織単位](../GLOSSARY.md#term-ou)（OU）の GPO・ローカルの管理者・[Windows LAPS](../GLOSSARY.md#term-windows-laps)（Windows Local Administrator Password Solution）の復号できる主体・BitLocker の回復情報読取者を Tier 0 のみに限ることで具体化します。

<a id="ch65-choose" name="ch65-choose"></a>

### 1.3 どの形を選ぶか

選ぶ構成は、守りたい特権がどこにあるかで決まります。

| 場合 | 選ぶ構成 | 理由 |
|---|---|---|
| オンプレミスの AD の管理者を守りたい | 例1（GPO で構成する PAW） | AD と GPO だけで作れ、クラウドのサービスに依存しない |
| Entra ID、Azure、Microsoft クラウド サービスの管理者を守りたい | 例2（Intune で構成する PAW。AD の特権もあれば、AD 側に例1） | 準拠した PAW だけから管理ポータルに入れる |
| Intune で構成する PAW を、オンプレミスの AD の管理にも統合して使いたい | 例1と例2を作り、Bastion の形を足す | クラウドの経路が止まったときに DC へ入る経路として、例1の PAW が要る |

例1（GPO で構成する PAW）と例2（Intune で構成する PAW）のどちらでも、PAW そのものは専用の物理的な端末として用意します。一般の PC 上の仮想マシンや、一般の端末から接続するリモート デスクトップを PAW の代わりにはしません。管理者がキーボードで操作し資格情報を入力する物理端末が侵害されていれば、その先の中継サーバーや管理対象がどれだけ保護されていても、入力した資格情報が盗まれるためです（クリーン キーボードの原則。信頼できる起点の考え方は[第60章 2.2節](60-privileged-access.md#ch60-trusted-admin-workstations)）。Microsoft の Tier モデルのページも、層を決めるのは IP アドレスではなく資格情報とキーボードであり、信頼は最初にサインインする物理キーボードから始まるとしています[[11]](#ch65-ref-11)。同様に、PAW の指針も、セッションの保証は起点となる端末の保証の強さに制限されるとしています[[3]](#ch65-ref-3)。

[1.1節](#ch65-scope)のとおり、例2の PAW はクラウドの特権を守る端末であり、原則として例1の PAW とは別の物理端末にします。理由は2つです。

- DC を管理する PAW は、その用途の専用にします。例2の PAW には、管理ポータルを開くブラウザーと、クラウド宛ての通信が要ります。例1の PAW は、その2つを持たない構成です。
- 管理する面が違います。例1の PAW を制御できるのは AD の Tier 0 の管理者で、例2の PAW を制御できるのは Intune などクラウドの管理者です。1台に重ねると、その1台を、両方の管理者が制御できることになります。

Bastion の形は、Intune で構成する PAW をオンプレミスの AD の管理に統合して使う構成の例です。この形では、例2の PAW がオンプレミスの AD の管理にも使われ、前項の2つの理由（用途の専用、管理する面の分離）が一部成り立たなくなります。AD の Tier 0 のアカウントの資格情報は、例2の PAW のブラウザーで入力します。本書では、この用途に使う Intune で構成する PAW と、その PAW を管理するクラウドの役割（Intune の管理者など）を、オンプレミスの AD の Tier 0 として扱います。理由は、Tier モデルが、層を決めるものを、資格情報と、それを入力する端末（キーボード）としているためです[[11]](#ch65-ref-11)。Tier 0 として守る範囲がクラウドの側へ広がることが、この形の代償です。

PAW の2つの例と、Intune で構成する PAW をオンプレミス管理に統合する経路の対応を[図65-3](#figure-65-paw-build-example-08)に示します。

<a id="figure-65-paw-build-example-08" name="figure-65-paw-build-example-08"></a>

![図65-3 PAW の2つの例と、Intune で構成する PAW をオンプレミス管理に統合する経路](../images/65-paw-build-example-08.png)

**図65-3**　PAW の2つの例と、Intune で構成する PAW をオンプレミス管理に統合する経路

[図65-3](#figure-65-paw-build-example-08)のとおり、PAW の例1（GPO で構成する PAW）と例2（Intune で構成する PAW）は別々の物理端末に分け、Bastion の形は例1の PAW を直接経路として残したうえで足します。統合経路では、Azure 上の管理用サーバーに加え、Intune で構成する PAW（資格情報を入力する端末） とクラウド側の管理ロール（条件付きアクセス・Intune・PIM・Azure）まで Tier 0 の保護対象に広がります。

<a id="ch65-cloud-premises" name="ch65-cloud-premises"></a>

### 1.4 Intune で構成する PAW からオンプレミスの AD を管理するときの前提

Bastion の形でオンプレミスの AD を管理するときは、次の4点を先に決めます。

| 前提 | 内容 |
|---|---|
| 途中の部品は Tier 0 | 管理用サーバーを、Tier 0 の機器として保護します（[1.2節](#ch65-requirements)） |
| AD の認証は、Entra ID の制御と別に行う | Entra ID の制御（条件付きアクセス、PIM）が守るのは、Azure portal と Bastion への接続までです。AD の Tier 0 のアカウントは、その先で、パスワードやスマート カードで AD に認証します。組み込みの特権グループのメンバーが cloud Kerberos 信頼を使えない理由は、[2.8節](#ch65-s07-credentials)にあります |
| クラウドの管理ロールも Tier 0 | 本書では、条件付きアクセス、Intune の準拠の判定、PIM、Azure のサブスクリプションの設定を変えられる役割を、オンプレミスの Tier 0 と同じ水準で守るものとして扱います。理由は2つです。1つ目は、Tier モデルが、Tier 0 に ID の仕組みを運用し管理するシステムまで含めているためです[[11]](#ch65-ref-11)。2つ目は、PIM の設定の説明が、条件付きアクセスを管理できる主体は要件を変更・削除できるため、高い特権として守るよう求めているためです[[12]](#ch65-ref-12) |
| クラウドに依存しない経路を残す | 例1の PAW から DC へ直接入る経路を残します。Entra ID の側の障害には、緊急用アカウント（[2.11節](#ch65-s09-accounts)）で備えます。緊急用アカウントは Entra ID にサインインするためのアカウントであり、Bastion が止まったときに AD を管理する手段にはなりません |

AD の特権アカウントは、Entra ID に同期しません。Microsoft は、特権ロールを持つアカウントをクラウド専用にし、オンプレミスの特権アカウントを同期しないよう勧めています[[13]](#ch65-ref-13)[[14]](#ch65-ref-14)。Intune で構成する PAW にサインインするクラウド専用のアカウントと、その先で使う AD の Tier 0 のアカウントは、別のアカウントです。

Intune で構成する PAW から Tier 0 を管理するときのアカウント分離と、チケット保証チケット（[TGT](../GLOSSARY.md#term-tgt)）の要求元の関係を[図65-4](#figure-65-paw-build-example-09)に示します。

<a id="figure-65-paw-build-example-09" name="figure-65-paw-build-example-09"></a>

![図65-4 Intune で構成する PAW から Tier 0 を管理するときのアカウント分離](../images/65-paw-build-example-09.png)

**図65-4**　Intune で構成する PAW から Tier 0 を管理するときのアカウント分離

[図65-4](#figure-65-paw-build-example-09)は構成の全体像です。Entra ID のクラウド専用アカウントとオンプレミス AD の Tier 0 アカウントは同期せず分離したまま、Intune で構成する PAW を起点に二段階で認証します。Bastion の形で TGT を要求する端末は、[4.2節](#ch65-check-pre)の監査モードで確かめます。この章は、AD に参加した管理用サーバー（`mgmt01$`）を許可範囲に入れて試験します。

<a id="ch65-pretest" name="ch65-pretest"></a>

#### 1.4.1 構築の前に試験環境で確かめること

Tier 0 の保護は、**ログオン拒否 GPO と Protected Users による保護**と**接続元の端末の制限**の2段で考えます（[第64章 1.4節](64-tier-model.md#ch64-boundary-controls)、[第63章 2.3節](63-ad-hardening.md#ch63-logon-restriction)）。

- **ログオン拒否 GPO と Protected Users による保護**（どの構成でも入れる）：**ユーザー権利の割り当て（ログオンの許可と拒否の GPO）**と **Protected Users**。Protected Users は接続元の端末を制限する仕組みではなく、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）を禁じて Kerberos に限り、資格情報のキャッシュを抑える保護です（[第60章 2.4節](60-privileged-access.md#ch60-protected-users)）。
- **接続元の端末の制限**（上の保護に重ねる）：これから新しく導入する場合は、管理のしやすさと[鍵配布センター](../GLOSSARY.md#term-kdc)（KDC）側での制御の強さから**認証ポリシーとサイロ**を重ねます（本章の例1でもこの構成を採ります）。以前に導入した環境では、**Windows ファイアウォールと IPsec のポリシー**を使う構成もあります。

これらの保護は、Bastion を経由する経路のサインインに直接影響します。チケット保証チケット（TGT）を得られる端末を限る認証ポリシーは、要求元の端末が許可した範囲の AD コンピューター アカウントであることを求め、NTLM を拒否します[[15]](#ch65-ref-15)。Bastion の形で TGT を求める端末が何かは、Learn の資料に記述がありません。[4.2節](#ch65-check-pre)の監査モードで確かめ、管理用サーバー（`mgmt01$`）を許可範囲に入れて試験します。

Bastion の形を作る前に、選んだログオン拒否 GPO・Protected Users と、端末を制限する方法の組み合わせごとに、試験環境で次を確かめます。確かめた組み合わせだけを使います。成立しなかった場合は、保護の設定をそのままにして、例1の PAW から管理します。

| 保護の仕組み | Bastion の形で確かめること |
|---|---|
| Protected Users（NTLM 禁止・Kerberos 限定） | 管理用サーバーへのサインインが Kerberos で成立するか。Bastion の Kerberos は Azure portal からの接続だけで使え、DC が同じ仮想ネットワークの Azure 仮想マシンであることなどの条件がある[[16]](#ch65-ref-16)。オンプレミスの DC だけの構成は Learn の条件を満たさないため、成立しないことがある。[UPN](../GLOSSARY.md#term-upn) でサインインして確かめる |
| 接続元の端末の制限：[認証ポリシーとサイロ](../GLOSSARY.md#term-authentication-silo)（新規導入の推奨） | 管理用サーバー（`mgmt01$`）を許可範囲に入れて試験し、監査モードのイベント 305 が記録されないことを確かめる。記録されたときは、Device 欄の端末が TGT を求めた端末である |
| 接続元の端末の制限：Windows ファイアウォールと [IPsec](../GLOSSARY.md#term-ipsec)（以前の導入環境） | Azure の管理用サーバーからオンプレミス DC への管理通信が、ファイアウォールと IPsec の許可対象に含まれ接続できることを確かめる |

<a id="ch65-basics" name="ch65-basics"></a>

## 2. 段階ごとの進め方

<a id="ch65-ex1-overview" name="ch65-ex1-overview"></a>

### 2.1 例1の全体：作る GPO と OU

例1（GPO で構成する PAW）は、AD に参加した専用の物理端末の設定を、GPO だけで厳しくします。Intune と Entra ID は使いません。段階は8つで、段階ごとに GPO を分けます。

| 段階 | すること | 作る GPO |
|---|---|---|
| 段階1 | 置き場所を作る（OU、グループ、アカウント） | なし |
| 段階2 | 端末を用意する（Windows LAPS、ドメインへの参加、BitLocker、更新） | `T0-PAW-LAPS`、`T0-PAW-BitLocker`、`T0-PAW-Update` |
| 段階3 | ローカルの管理者を固定する | `T0-PAW-LocalGroups` |
| 段階4 | ログオンできる利用者と端末を限定する | `T0-PAW-Logon` |
| 段階5 | 通信先を制限する | `T0-PAW-Network` |
| 段階6 | 実行できるアプリを制限する | `T0-PAW-AppControl` |
| 段階7 | 資格情報を守る | `T0-PAW-Credentials`（PAW の OU にリンク）、`T0-Target-RestrictedAdmin`（接続先となる `Domain Controllers` OU・Tier 0 サーバーの OU にリンク） |
| 段階8 | ベースラインを当て、保守の方法を決める | `T0-PAW-Baseline` |

PAW 向けの9つの GPO は、PAW の OU（`Tier 0 PAW Devices`）にリンクします（接続先用の `T0-Target-RestrictedAdmin` だけは `Domain Controllers` OU と Tier 0 サーバーの OU にリンクします）。OU の名前は、Microsoft の公開リポジトリ `ActiveDirectoryTierModel`（以下、公開リポジトリ）が作る構造（[第64章 3.3.2節](64-tier-model.md#ch64-tier-deployment-plan-914c790)）に合わせます。

例1で作る4つの OU と、PAW 用の9つの GPO および接続先用の GPO のリンク構成を[図65-5](#figure-65-paw-build-example-02)に示します。

<a id="figure-65-paw-build-example-02" name="figure-65-paw-build-example-02"></a>

![図65-5 PAW の OU と、リンクする GPO](../images/65-paw-build-example-02.png)

**図65-5**　PAW の OU と、リンクする GPO

[図65-5](#figure-65-paw-build-example-02)のとおり、`Tier Model Administration` 配下の `Tier 0` に4つの OU（`Tier 0 PAW Devices`、`Tier 0 Accounts`、`Tier 0 Groups`、`Tier 0 Servers`）を置き、`Tier 0 PAW Devices` に段階ごとの9つの GPO をリンクします。最後にリンクするベースライン（`T0-PAW-Baseline`）を最も低い優先度に置くことで、重なる設定では段階2〜7の GPO が優先されます（公開リポジトリの Account Restrictions が順序 1 に先にリンクされている環境では、9つの GPO の順序は 2 から 10 にずれます）。一方、接続先用の `T0-Target-RestrictedAdmin`（段階7）は PAW の OU ではなく、`Domain Controllers` と `Tier 0 Servers`（公開リポジトリでは `Tier 0 Member Servers`）にリンクします。

**GPO は、作る、設定する、リンクする、の順に扱います。** 空の GPO や、設定の途中の GPO を PAW に配らないためです。どの段階でも、設定を終えてからリンクします。GPO を作るコマンドとリンクするコマンドは、認証ポリシーを強制にする前（段階1〜8の構築中）は DC またはリモート サーバー管理ツール（RSAT）を入れた Tier 0 の端末で、段階8の後に2台以上の PAW をそろえて認証ポリシーを強制にした後は PAW から RSAT または RDP で、Tier 0 の管理者として実行します。コマンドの `$ou` は、PAW の OU の識別名です。PowerShell を開き直したときは、次の行を先に実行します。

```powershell
$ou = "OU=Tier 0 PAW Devices,OU=Tier 0,OU=Tier Model Administration,$((Get-ADDomain).DistinguishedName)"
```

**前の章の公開リポジトリを使った環境**では、PAW の OU に、Account Restrictions の GPO が有効な状態でリンクされています。この GPO は、ログオンの拒否と制限付きグループ（Restricted Groups）を設定します。この章の GPO は、その GPO と同じ設定を重ねません。

| 設定 | 公開リポジトリを使った環境 | 使っていない環境 |
|---|---|---|
| Tier 0 サーバーの OU（段階1・段階7・段階13） | 公開リポジトリがドメイン直下に作る `OU=Tier 0 Member Servers,<ドメイン>` を使う（[第64章 3.3.2節](64-tier-model.md#ch64-tier-deployment-plan-914c790)） | 段階1で `OU=Tier 0 Servers,OU=Tier 0,OU=Tier Model Administration,<ドメイン>` を作る |
| PAW の資産グループ（段階1・段階4） | 公開リポジトリが作る Tier 0 PAW 用のコンピューター グループを使う | 段階1で `PAW Devices` を作る |
| ローカル グループのメンバー（段階3） | Account Restrictions の GPO が Restricted Groups で管理しているグループは、その GPO の側でメンバーを直す。`T0-PAW-LocalGroups` には、管理されていないグループだけを入れる | `T0-PAW-LocalGroups` で、すべてのグループを固定する |
| ログオンの拒否（段階4） | Account Restrictions の GPO に任せる。`T0-PAW-Logon` には、ログオンの許可（**Allow log on locally**）だけを入れる | 下位の層向けに拒否の GPO（`T0-Deny-Tier0-On-Lower`）を前の章の手順で作る |
| ドメインへの参加（段階2） | 公開リポジトリが作る参加用のアカウント `svc-pawdomainjoin` を使う | 段階1で `svc-pawdomainjoin` を作り、PAW の OU にコンピューター オブジェクトを作る権限だけを委任する |

**アカウントは、役割で分けます。** PAW を制御できるアカウントは、どれも Tier 0 として扱います（[1.2節](#ch65-requirements)）。PAW の保守のための専用のグループは作らず、Tier 0 の管理者が保守を担います。以下、例1では、Tier 0 の管理者のアカウントを「管理用のアカウント」と呼びます。

| アカウント | 例 | 役割 | PAW の上での権限 |
|---|---|---|---|
| 管理用のアカウント（Tier 0 の管理者のアカウント） | `adm-t0-…`（例 `adm-t0-01`。`Domain Admins`） | AD を管理する。`WLapsAdmin` のパスワードを復号する。`PAW Users` に入れる | 標準の利用者 |
| Windows LAPS が管理するローカルの管理者 | `WLapsAdmin` | 通常の保守と、PAW が DC に届かないときのコンソールからのサインイン。PAW のローカルの Administrators の有効なメンバーは、このアカウントだけ。パスワードは AD に保存し、Tier 0 の管理者（この例では `Domain Admins`）だけが復号できる。使った後は、`Reset-LapsPassword` か期限の変更で更新する（[2.9節](#ch65-s08-baseline)） | ローカルの管理者 |
| 参加用のアカウント | `svc-pawdomainjoin` | PAW をドメインに参加させる。使うときだけ有効にする | なし |
| オンプレミスの緊急用アカウント | [2.1.1小節](#ch65-multi-paw-breakglass)で用意する専用アカウント（2つ以上） | 管理者が全員入れなくなったときに、DC のコンソールで使う。PAW では使わない | なし |

**戻し方は、設定の種類で違います。** GPO のリンクを無効にすると、次のポリシーの更新から、その GPO は配られなくなります。適用済みの設定のうち、[管理用テンプレート](../GLOSSARY.md#term-admx-adml)やファイアウォールなどは次の更新で外れますが、ユーザー権利の割り当てなどは残るため、戻したい値を設定した GPO を配り直します。

| 設定の種類 | 使う段階 | リンクを無効にした後 |
|---|---|---|
| 管理用テンプレート、Windows ファイアウォール、[AppLocker](../GLOSSARY.md#term-applocker) | 段階2、段階5、段階6、段階7 | 次のポリシー更新で設定が外れる |
| ユーザー権利の割り当て、セキュリティ オプション | 段階4、段階7 | 最後に適用された値が残る |
| [Group Policy Preferences](../GLOSSARY.md#term-gpp)（ローカル グループ、レジストリ） | 段階3、段階5、段階7 | 最後に適用された値が残る |

PAW が DC に接続できなくなった場合、PAW は新しいポリシーを取得できません。GPO を直しても、リンクを無効にしても、その PAW には反映されません。このときは、ローカルの管理者（`WLapsAdmin`）で、PAW のコンソールからサインインして直します。直せないときは、段階2からやり直して作り直します。

<a id="ch65-multi-paw-breakglass" name="ch65-multi-paw-breakglass"></a>

#### 2.1.1 2台以上の PAW と緊急用アカウント（break-glass）

段階4の認証ポリシーを強制にした後は、Tier 0 の管理者が TGT を得られるのは PAW だけです。このため、Windows LAPS のパスワードを復号できるのも PAW からだけになります。PAW が1台だけの構成では、その1台が DC に届かなくなった時点で、パスワードを読む端末がなくなります。このため、**PAW は2台以上用意する**ことを前提にします。

やむを得ず1台で構築を始める場合は、復号の代替手順を事前に決めておきます。復号は、Tier 0 の管理者（例では `adm-t0-01`、`Domain Admins`）が `Get-LapsADPassword -Identity paw01 -AsPlainText` を実行して行います。実行する場所は、次のとおりです。

- **認証ポリシーの強制前**：DC のコンソールで Tier 0 の管理者が復号する。
- **認証ポリシーの強制後（2台目の PAW がない非常時）**：Tier 0 の管理者は PAW 以外から TGT を得られないため、緊急用アカウント（`Domain Admins` 所属）で DC のコンソールから復号する。

あわせて、管理者が全員入れなくなったときに使うオンプレミス AD 用の**緊急用アカウント（break-glass）**を用意します（Entra ID クラウド側の緊急用アカウントは[2.11節](#ch65-s09-accounts)）。

| 項目 | 内容 |
|---|---|
| 用意の仕方 | 組み込みの `Administrator`（[相対識別子](../GLOSSARY.md#term-rid)（RID）500）とは別に、オンプレミス AD に専用の緊急用アカウント（`Domain Admins` 所属）を2つ以上用意します（[第64章 2.2節](64-tier-model.md#ch64-stage2-scope)）。日常管理には一切使わず、`Protected Users` にも入れません。 |
| 管理者を締め出すおそれのあるポリシーの対象から外す | 認証ポリシーとサイロ、およびスマート カードの必須（端末側 GPO の **Interactive logon: Require Windows Hello for Business or smart card** とアカウント属性の `SmartcardLogonRequired`）など、管理者を締め出すおそれのあるポリシーの対象から外します（ドメインの組み込み `Administrator` は仕様上、認証ポリシー強制の対象外です）。使う場所は DC のコンソールに限り、下位の層（Tier 1・Tier 2）向けのログオン拒否 GPO からは除外しません。 |
| 厳重に保管する | パスワードで運用する場合は長いパスワードを設定し、2つに分けて物理金庫など別々の場所へ保管することを義務にします。パスワードを使わずスマート カードで運用する場合は（端末側 GPO ではなく対象アカウントのスマート カード運用として管理し、認証ポリシーとサイロからは外したままにします）、そのカードを厳重に保管し、使用する DC から証明書の失効情報（[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）とオンライン証明書状態プロトコル（[OCSP](../GLOSSARY.md#term-ocsp)））と機関情報アクセス（AIA）へ到達できる前提を確かめます（[2.6節](#ch65-s05-network)、[第59章 2.2節](59-passwordless-public-key-auth.md#ch59-smartcard-requirements)）。 |
| 常時監視し、想定外の利用は侵害として対処する | ログオン監査ログ（[第67章 2.3節](67-security-audit-logs.md#ch67-logon-events)のイベント 4624 や [2.2節](67-security-audit-logs.md#ch67-auth-events)のイベント 4768）でサインインを常に監視します。使う予定のない時点で使われた場合は、侵害とみなして対処します。 |

<a id="ch65-s01-places" name="ch65-s01-places"></a>

### 2.2 段階1 例1：置き場所を作る

**目的**：PAW の端末と、PAW を使う管理者を、別の場所とグループに置きます。

**始める条件**：

- [第64章 2.2節](64-tier-model.md#ch64-stage2-scope)の段階2で Tier 0 の範囲が決まっており、[2.1.1小節](#ch65-multi-paw-breakglass)のオンプレミスの緊急用アカウントと保管・使用手順が整っている。
- 前の章の段階3の作業1（並行の OU と役割グループ）が済んでいる。または、この段階で OU を作れる権限がある（[第64章 2.3節](64-tier-model.md#ch64-stage3-accounts-paw)）。

**作業**：DC、または RSAT を入れた Tier 0 の端末で、Tier 0 の管理者として実行します。

1. OU を確かめます。
   ```powershell
   Get-ADOrganizationalUnit -Filter 'Name -like "Tier 0*"' | Select-Object Name,DistinguishedName
   ```
2. `Tier 0 PAW Devices`、`Tier 0 Accounts`、`Tier 0 Groups`、`Tier 0 Servers` のうち未作成の OU だけを作ります（前の章の公開リポジトリを使った環境では、Tier 0 サーバーの置き場所としてドメイン直下の `OU=Tier 0 Member Servers,<ドメイン>` が作成済みのため、`Tier 0 Servers` は省いてそちらを使います）。下の例は親と子の各 OU の有無を確かめ、すでに存在する OU を飛ばして作成します。
   ```powershell
   $domain = (Get-ADDomain).DistinguishedName
   $ouDefs = @(
       @{ Name = 'Tier Model Administration'; Path = $domain }
       @{ Name = 'Tier 0';                    Path = "OU=Tier Model Administration,$domain" }
       @{ Name = 'Tier 0 Accounts';           Path = "OU=Tier 0,OU=Tier Model Administration,$domain" }
       @{ Name = 'Tier 0 Groups';             Path = "OU=Tier 0,OU=Tier Model Administration,$domain" }
       @{ Name = 'Tier 0 PAW Devices';        Path = "OU=Tier 0,OU=Tier Model Administration,$domain" }
       @{ Name = 'Tier 0 Servers';            Path = "OU=Tier 0,OU=Tier Model Administration,$domain" }
   )
   foreach ($d in $ouDefs) {
       if (-not (Get-ADOrganizationalUnit -Filter "Name -eq '$($d.Name)'" -SearchBase $d.Path -SearchScope OneLevel)) {
           New-ADOrganizationalUnit -Name $d.Name -Path $d.Path
       }
   }
   ```
3. グループを2つ作ります。`PAW Users` は PAW にサインインする管理者のグループ、`PAW Devices` は段階4の認証ポリシーで PAW 端末を識別するためのコンピューター用グループです（公開リポジトリを使っている環境では、既存の PAW 用グループを使います）。
   ```powershell
   $grp = "OU=Tier 0 Groups,OU=Tier 0,OU=Tier Model Administration,$((Get-ADDomain).DistinguishedName)"
   New-ADGroup -Name 'PAW Users' -GroupScope Global -GroupCategory Security -Path $grp `
       -Description 'Tier 0 の PAW にサインインして AD を管理する管理者'
   New-ADGroup -Name 'PAW Devices' -GroupScope Global -GroupCategory Security -Path $grp `
       -Description '認証ポリシーで TGT の取得元として許可する Tier 0 の PAW 端末'
   ```
4. 公開リポジトリを使っていない環境では、PAW をドメインに参加させる専用のアカウント（`svc-pawdomainjoin`）を無効な状態で作り、`Tier 0 PAW Devices` の OU にコンピューター オブジェクトを作成する権限だけを委任します（公開リポジトリを使った環境ではすでに作成・委任済みのため不要です）。
   ```powershell
   $ou = "OU=Tier 0 PAW Devices,OU=Tier 0,OU=Tier Model Administration,$((Get-ADDomain).DistinguishedName)"
   $acc = "OU=Tier 0 Accounts,OU=Tier 0,OU=Tier Model Administration,$((Get-ADDomain).DistinguishedName)"
   New-ADUser -Name 'svc-pawdomainjoin' -SamAccountName 'svc-pawdomainjoin' -Path $acc `
       -AccountPassword (Read-Host -AsSecureString 'svc-pawdomainjoin のパスワード') -Enabled $false
   $joinSid = (Get-ADUser 'svc-pawdomainjoin').SID
   $computerGuid = [guid](Get-ADObject -SearchBase (Get-ADRootDSE).schemaNamingContext `
       -LDAPFilter '(lDAPDisplayName=computer)' -Properties schemaIDGUID).schemaIDGUID
   $acl = Get-Acl "AD:\$ou"
   $acl.AddAccessRule((New-Object System.DirectoryServices.ActiveDirectoryAccessRule(
       $joinSid,
       [System.DirectoryServices.ActiveDirectoryRights]::CreateChild,
       [System.Security.AccessControl.AccessControlType]::Allow,
       $computerGuid
   )))
   Set-Acl -Path "AD:\$ou" -AclObject $acl
   ```
5. Tier 0 の管理者のアカウント（`adm-t0-…`）を、`PAW Users` に入れます。前の章の公開リポジトリが作った Tier 0 の管理者のロール グループがある場合は、そのグループを `PAW Users` に入れ子にします。
6. `Tier 0 PAW Devices` の OU で、GPO のリンクと OU の変更ができる主体が、Tier 0 の管理者だけであることを確かめます。コンピューター オブジェクトを作れる主体は、Tier 0 の管理者と、参加用のアカウントだけにします（[2.1節](#ch65-ex1-overview)の表）。

段階1で用意する OU・グループと役割分担の全体像を[図65-6](#figure-65-paw-build-example-20)に示します。

<a id="figure-65-paw-build-example-20" name="figure-65-paw-build-example-20"></a>

![図65-6 段階1で作る置き場所と役割分担](../images/65-paw-build-example-20.png)

**図65-6**　段階1で作る置き場所と役割分担

[図65-6](#figure-65-paw-build-example-20)のとおり、4つの OU に役割ごとにオブジェクトを分け、`Tier 0 Accounts` の管理用のアカウントは `Tier 0 Groups` の `PAW Users` に所属させ、PAW の端末を見分けるコンピューター用グループとして `PAW Devices` も同じ OU に置きます。`Tier 0 PAW Devices` では GPO のリンクと OU の変更を Tier 0 の管理者に限り、コンピューター オブジェクトの作成も管理者と参加用のアカウントだけに限定します。管理用サーバーなど Tier 0 の接続先は `Tier 0 Servers`（公開リポジトリでは `Tier 0 Member Servers`）に置きます。

**終わる条件**：

- [ ] `Tier 0 PAW Devices`、`Tier 0 Accounts`、`Tier 0 Groups`、および Tier 0 サーバーの OU（`Tier 0 Servers`、公開リポジトリでは `Tier 0 Member Servers`）がある。
- [ ] `PAW Users` と `PAW Devices`（公開リポジトリでは既存の PAW 資産グループ）があり、Tier 0 の管理者のアカウントが `PAW Users` に入っている。
- [ ] PAW の OU にコンピューター オブジェクトを作れる参加用のアカウントが決まっている。

確かめる1行：`Get-ADGroupMember 'PAW Users' | Select-Object Name,SamAccountName`（[段階1の確認](#ch65-check-s01)）

<a id="ch65-s02-device" name="ch65-s02-device"></a>

### 2.3 段階2 例1：端末を用意する

**目的**：Microsoft の公式の入手元から新しく取得し、ハッシュを確かめた媒体から入れた Windows 11 Enterprise の端末を、PAW の OU に参加させます。ローカルの管理者のパスワードは Windows LAPS で管理し、ディスクは BitLocker で暗号化します。通常の保守と、DC に届かないときのコンソールからのサインインに使うローカルの管理者も、この段階で用意します。

**始める条件**：

- 段階1が済んでいる。
- **PAW は2台以上用意する**（[2.1.1小節](#ch65-multi-paw-breakglass)）。やむを得ず1台で始める場合は、その1台が DC に届かなくなったときの代替手順を事前に決めておく。
  - **認証ポリシーの強制前**：DC のコンソールで Tier 0 の管理者が復号する。
  - **認証ポリシーの強制後**：緊急用アカウントで DC のコンソールから復号する。
- 端末が、TPM 2.0、UEFI の Secure Boot、仮想化ベースのセキュリティに対応し、Windows 11 Enterprise または Education（Credential Guard を使えるエディション）を用意している。
- 信頼できる供給元から入手した端末と、Microsoft の公式の入手元から新しく取得してハッシュを検証したインストール媒体・RSAT 用オンデマンド機能（FoD）の媒体がある。クリーンソースの原則（[第60章 2.2節](60-privileged-access.md#ch60-trusted-admin-workstations)）に従い、社内に既存のインストール メディア、ISO、OS イメージは使い回さない（侵害や改ざんのおそれがあるため）。
- GPO を編集する端末または[セントラル ストア](../GLOSSARY.md#term-central-store)に、Windows Server 2025／Windows 11 バージョン 24H2 以降の `LAPS.admx`／`LAPS.adml` が入っている（自動アカウント管理の設定項目を表示する前提）。
- Tier 0 用の更新サーバーがあり、アドレスが分かっている。この例は Windows Server Update Services（WSUS）を使います。PAW の更新サーバーは、PAW が依存する先なので Tier 0 として扱い、一般の端末用の更新サーバーと分けます[[8]](#ch65-ref-8)。
- PAW をつなぐネットワークから、インターネットへ出られない。DC と更新サーバーには届く。

**作業（DC で行うもの）**：DC、または RSAT を入れた Tier 0 の端末で、Tier 0 の管理者として実行します。

1. Windows LAPS を準備します（仕組みは[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)、権限は[第61章 2.2節](61-windows-laps.md#ch61-laps-storage-rights)）。PAW の OU のコンピューターが自分のパスワードを書き込めるようにし、読み取りと有効期限の変更を Tier 0 の管理者（この例では `Domain Admins`）に許可します。読み取りの権限だけでは復号できず、復号できる主体は、手順2の GPO で決めます。期限の変更の許可（`Set-LapsADResetPasswordPermission`）は、PAW のコンソールに入れないときなどに、Tier 0 の管理者が別の端末から `Set-LapsADPasswordExpirationTime` で期限を早め、パスワードを更新させるためのものです（[2.9節](#ch65-s08-baseline)）。
   ```powershell
   $ou = "OU=Tier 0 PAW Devices,OU=Tier 0,OU=Tier Model Administration,$((Get-ADDomain).DistinguishedName)"
   Update-LapsADSchema
   Set-LapsADComputerSelfPermission -Identity $ou
   Set-LapsADReadPasswordPermission  -Identity $ou -AllowedPrincipals 'Domain Admins'
   Set-LapsADResetPasswordPermission -Identity $ou -AllowedPrincipals 'Domain Admins'
   ```
2. GPO を3つ作ります（`T0-PAW-LAPS`、`T0-PAW-BitLocker`、`T0-PAW-Update`）。
   ```powershell
   'T0-PAW-LAPS','T0-PAW-BitLocker','T0-PAW-Update' | ForEach-Object { New-GPO -Name $_ }
   ```
   まず `T0-PAW-LAPS` について、[GPO エディター](../GLOSSARY.md#term-gpo-editor)で **Computer Configuration\Policies\Administrative Templates\System\LAPS** を設定します。AD に保存するパスワードは既定で暗号化され、読み取りの権限だけでは平文を得られません。復号を担当するのは Tier 0 の管理者です（[第61章 2.2.3節](61-windows-laps.md#ch61-laps-storage-rights-3875786)）。復号できる主体は、未設定でも `Domain Admins` が既定ですが、この例では `AD\Domain Admins` を明示して、意図を設定として残します。緊急用アカウントも `Domain Admins` に所属するため、復号できます。

   | GPO エディターの表示名 | 設定値・選択肢（英語 UI） | 意図 |
   |---|---|---|
   | **Configure password backup directory** | **Enabled**。**Backup directory** に **Active Directory** | パスワードを AD に保存する |
   | **Configure authorized password decryptors** | **Enabled**。**Authorized password decryptor** に `AD\Domain Admins` | 復号できる主体を、Tier 0 の管理者のグループにする。未設定の既定と同じ値を明示する。復号できる主体は1つだけ指定できる |
   | **Configure automatic account management**（`AutomaticAccountManagementEnabled`） | **Enabled**。**Specify the target account to manage:** に **Manage a custom admin account**（組み込み管理者を対象にする場合は **Manage the built-in admin account**）、**Automatic account name (or name prefix):** に `WLapsAdmin`（未指定時の既定と同じ）、**Enable the managed account** をオン（任意で **Randomize the name of the managed account** も選べる） | Windows LAPS が専用のローカルの管理者を作り、有効にする |

   **Configure automatic account management** は、Windows 11 バージョン 24H2 以降と Windows Server 2025／24H2 版の `LAPS.admx` で使えます。Microsoft は、この方式で専用のアカウントを作り、組み込みの Administrator は無効のままにすることを勧めています[[17]](#ch65-ref-17)[[18]](#ch65-ref-18)。24H2 より前の Windows 11 では、組み込みの Administrator を管理の対象にします。Windows 11 のクリーン インストールでは組み込みの Administrator は無効であり、Windows LAPS は無効のアカウントのパスワードも管理しますが有効にはしないため[[17]](#ch65-ref-17)、この場合は手順9で組み込みの Administrator を有効にします。
3. `T0-PAW-BitLocker` を設定します。**Computer Configuration\Policies\Administrative Templates\Windows Components\BitLocker Drive Encryption\Operating System Drives** の **Choose how BitLocker-protected operating system drives can be recovered** を **Enabled** にし、**Save BitLocker recovery information to AD DS for operating system drives** と、**Do not enable BitLocker until recovery information is stored to AD DS for operating system drives** を選びます。回復情報を読む権限は、Tier 0 の管理者のままにし、ほかへ委任しません。
4. `T0-PAW-Update` を設定します。**Computer Configuration\Policies\Administrative Templates\Windows Components\Windows Update** の **Configure Automatic Updates** を **4 - Auto download and schedule the install** にし、**Specify intranet Microsoft update service location** に更新サーバーを指定します。WSUS の既定のポートは、HTTP が 8530、HTTPS が 8531 です。HTTPS を使います。
5. 3つの GPO を、PAW の OU にリンクします。
   ```powershell
   'T0-PAW-LAPS','T0-PAW-BitLocker','T0-PAW-Update' |
       ForEach-Object { New-GPLink -Name $_ -Target $ou -LinkEnabled Yes }
   ```
6. 参加用のアカウントを有効にします。公開リポジトリの `svc-pawdomainjoin` は、無効の状態で作られています。
   ```powershell
   Enable-ADAccount -Identity svc-pawdomainjoin
   ```

**作業（PAW で行うもの）**：

7. ネットワークから切断したまま、Microsoft の公式の入手元から新しく取得してハッシュを検証した媒体から Windows 11 Enterprise を入れます。社内に既存の ISO、OS イメージ、配布の仕組みは使い回しません（侵害や改ざんの可能性を排除するため）。最初のセットアップでは、ローカルの管理者アカウントを作ります。
8. ドメインに参加させる前に、Credential Guard が動いていることを確かめます。Credential Guard は、ドメインへの参加の前か、ドメインの利用者が初めてサインインする前に有効にします[[19]](#ch65-ref-19)。Windows 11 バージョン 22H2 以降は、要件を満たす端末で既定で有効です[[20]](#ch65-ref-20)。
   ```powershell
   (Get-CimInstance -ClassName Win32_DeviceGuard -Namespace root\Microsoft\Windows\DeviceGuard).SecurityServicesRunning
   ```
   結果に 1 が含まれなければ、次の値を設定して再起動します。段階7で、同じ値を GPO で配ります。
   ```powershell
   $dg = 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard'
   New-ItemProperty -Path $dg -Name EnableVirtualizationBasedSecurity -Value 1 -PropertyType DWord -Force
   New-ItemProperty -Path $dg -Name RequirePlatformSecurityFeatures -Value 1 -PropertyType DWord -Force   # Secure Boot
   New-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -Name LsaCfgFlags -Value 2 -PropertyType DWord -Force  # UEFI ロックなし
   ```
9. 24H2 より前の Windows 11 の場合だけ、組み込みの Administrator にパスワードを設定して有効にします。
   ```powershell
   Set-LocalUser -Name Administrator -Password (Read-Host -AsSecureString 'Administrator のパスワード')
   Enable-LocalUser -Name Administrator
   ```
10. 端末をネットワークにつなぎ、参加用のアカウントで、PAW の OU に参加させます。資格情報は、プロンプトに入力します。
    ```powershell
    Add-Computer -DomainName ad.example.com -Credential (Get-Credential) -Restart `
        -OUPath 'OU=Tier 0 PAW Devices,OU=Tier 0,OU=Tier Model Administration,DC=ad,DC=example,DC=com'
    ```

**作業（参加の後）**：

11. DC で、参加用のアカウントを無効に戻し、PAW のコンピューター アカウントを、段階1で作った `PAW Devices` グループに入れます（公開リポジトリを使っている環境では、公開リポジトリの PAW 用コンピューター グループ名に置き換えます）。段階4の認証ポリシーが、このグループで端末を見分けます。
    ```powershell
    Disable-ADAccount -Identity svc-pawdomainjoin
    Add-ADGroupMember -Identity 'PAW Devices' -Members 'paw01$'
    ```
12. PAW を再起動し、手順7で作ったローカルの管理者アカウントの管理者権限でポリシーを適用します。Windows LAPS のポリシーの処理は、待たずに実行できます（[第61章 2.3節](61-windows-laps.md#ch61-laps-rotation)）。
    ```powershell
    gpupdate /force
    Invoke-LapsPolicyProcessing
    Get-LocalUser | Select-Object Name,Enabled
    ```
13. 同じ管理者セッションで、PAW の BitLocker を有効にします。手順3の GPO（回復情報が [AD DS](../GLOSSARY.md#term-ad-ds) に保存されるまで有効化しない設定）が適用された後に行います。回復パスワード保護機能を先に追加してから TPM 保護機能で有効化します（GPO 適用前に有効化した BitLocker の回復情報は自動では AD に保存されません[[21]](#ch65-ref-21)）。
    ```powershell
    Add-BitLockerKeyProtector -MountPoint C: -RecoveryPasswordProtector
    Enable-BitLocker -MountPoint C: -EncryptionMethod XtsAes256 -TpmProtector
    ```
    AD に回復情報がない場合は、`Backup-BitLockerKeyProtector` で保存します。
14. 同じ管理者セッションで、ほかのソフトを入れる前に、更新サーバーから更新プログラムをすべて適用します。
15. ローカルの管理者でサインインできることを確かめます。次のいずれかの環境から、Tier 0 の管理者（`adm-t0-01`、`Domain Admins`）で、`WLapsAdmin`（24H2 より前は組み込みの `Administrator`）のパスワードを平文で取得します。そのパスワードで、PAW のコンソールにサインインします。
    - **すでに別の PAW があるとき（2台目以降の構築時）**：既存の PAW から Tier 0 の管理者で実行する。
    - **まだ別の PAW がないとき（1台目の構築時）**：認証ポリシーの強制前なので、DC のコンソールで Tier 0 の管理者が実行する。DC の上では `Get-LapsADPassword` は昇格したセッションを求めるため、PowerShell を **管理者として実行** で開く（昇格していないと `This cmdlet requires elevation when invoked on a domain controller.` で止まる）。
    ```powershell
    Get-LapsADPassword -Identity paw01 -AsPlainText
    ```
16. 段階3に進む前に、PAW のコンソールで `WLapsAdmin`（24H2 より前は組み込みの `Administrator`）としてサインインし、手順7のセットアップで作ったローカルの管理者アカウントを `Remove-LocalUser` で削除します。

**戻し方**：この段階の GPO は、PAW の操作や通信を制限する設定を含みません。問題が出たら、PAW をドメインから外し、クリーンな媒体（段階2の始める条件の媒体）から入れ直します。

**終わる条件**：

- [ ] 端末が `Tier 0 PAW Devices` にあり、`PAW Devices` グループに入っている。
- [ ] Secure Boot、TPM、Credential Guard、BitLocker が有効で、BitLocker の回復情報が AD に保存されている。
- [ ] ローカルの管理者（`WLapsAdmin`）が有効で、PAW のコンソールからサインインできる。
- [ ] Tier 0 の管理者（`Domain Admins`）が、Windows LAPS のパスワードを平文で得られる。`Domain Admins` に入っていないアカウントは得られない。
- [ ] 参加用のアカウントが無効に戻っている。

確かめる1行：`Get-LapsADPassword -Identity paw01 -AsPlainText | Select-Object Account,PasswordUpdateTime,Source`（Tier 0 の管理者で実行。[段階2の確認](#ch65-check-s02)）

<a id="ch65-s03-local-admin" name="ch65-s03-local-admin"></a>

### 2.4 段階3 例1：ローカルの管理者を固定する

**目的**：PAW のローカルの Administrators の有効なメンバーを、ローカルの管理者（`WLapsAdmin`）だけにします（無効な組み込みの `Administrator` は残ります）。Tier 0 の管理者のアカウントは、PAW の上では標準の利用者にします。管理者権限が要る保守は、Tier 0 の管理者のセッションからサインアウトし、PAW のコンソールで `WLapsAdmin` としてサインインし直して行います（[2.9節](#ch65-s08-baseline)）。

**始める条件**：

- 段階2の終わる条件を、すべて満たしている。とくに、ローカルの管理者でサインインできること。ローカルの管理者でサインインできないままメンバーを固定すると、DC に届かなくなったときに、PAW に管理者として入れなくなります。
- 公開リポジトリを使った環境では、PAW の OU の Account Restrictions の GPO が Restricted Groups で管理しているローカル グループを、`Get-GPOReport` で確かめてある（[2.1節](#ch65-ex1-overview)）。

**作業**：

1. GPO `T0-PAW-LocalGroups` を作ります。
   ```powershell
   New-GPO -Name 'T0-PAW-LocalGroups'
   ```
2. GPO エディターで、**Computer Configuration\Preferences\Control Panel Settings\Local Users and Groups** に、**Local Group** の項目を作ります。
   - Action：**Update**、Group name：**Administrators (built-in)**。
   - **Delete all member users** と **Delete all member groups** にチェックを入れます。
   - ドメインのグループやアカウントは、メンバーに追加しません。`PAW Users` も追加しません。
   - 自動アカウント管理のアカウントは、メンバーに書かなくても残ります。メンバーをすべて削除する設定は、このアカウントを Administrators から外しません[[18]](#ch65-ref-18)。組み込みの Administrator を Windows LAPS で管理している場合は、メンバーに **Administrator (built-in)** も追加します[[4]](#ch65-ref-4)。
3. ほかのローカルの特権グループを空にします。同じ **Local Group** の項目を、**Backup Operators**、**Cryptographic Operators**、**Hyper-V Administrators**、**Network Configuration Operators**、**Power Users**、**Remote Desktop Users**、**Replicators** に作ります。Action は **Update** にし、2つの削除にチェックを入れ、メンバーは追加しません[[4]](#ch65-ref-4)。
4. GPO をリンクします。リンクは、DC または RSAT を入れた Tier 0 の端末で、Tier 0 の管理者として実行します。次に、PAW のコンソールで `WLapsAdmin` としてサインインし（パスワードは、Tier 0 の管理者が[2.3節](#ch65-s02-device)の手順で復号したものを使います）、管理者として開いた PowerShell で `gpupdate /force` を実行して、すぐに反映します。
   ```powershell
   New-GPLink -Name 'T0-PAW-LocalGroups' -Target $ou -LinkEnabled Yes
   ```
5. `PAW Users` のメンバー（`adm-t0-01`）で PAW にサインインし、トークンに `BUILTIN\Administrators` が含まれず、自分の権限ではアプリの導入も管理者への昇格もできないことを確かめます（昇格の画面に `WLapsAdmin` の資格情報を入れれば昇格できるのは、この時点の既定の動作です）。この時点のユーザー アカウント制御（UAC）は Windows の既定のままです。標準の利用者の昇格を自動で拒否にするのは段階7です（[2.8節](#ch65-s07-credentials)）。

ローカル グループを固定する方法には、Restricted Groups もあります（[第47章 2.6節](47-security-settings.md#ch47-restricted-groups)）。同じグループは、Restricted Groups と Group Policy Preferences のどちらか一方だけで管理します。公開リポジトリを使った環境では、Account Restrictions の GPO が管理しているグループを、手順2と手順3から除きます。

段階2の端末の構成と段階3のローカルの管理者の固定の流れを[図65-7](#figure-65-paw-build-example-10)に示します。

<a id="figure-65-paw-build-example-10" name="figure-65-paw-build-example-10"></a>

![図65-7 段階2・段階3：端末の土台と、ローカルの管理者の固定](../images/65-paw-build-example-10.png)

**図65-7**　段階2・段階3：端末の土台と、ローカルの管理者の固定

[図65-7](#figure-65-paw-build-example-10)のとおり、段階2でハードウェアの保護と Windows LAPS による回復用のサインインを整えたうえで、段階3で Administrators の有効なメンバーを `WLapsAdmin` だけに限定し、ほかの7つの特権グループを空にします。`PAW Users` のメンバーはトークンに Administrators が入らず、自分の権限では管理者になりません。標準の利用者の昇格を自動で拒否にするのは段階7です。メンバーを固定する前に、ローカルの管理者でコンソールからサインインできることを確かめ、DC に届かないときの回復経路を残します。

**戻し方**：Group Policy Preferences が変えたメンバーは、リンクを無効にしても戻りません。メンバーを変えたいときは、項目のメンバーを書き換えて配ります。PAW が DC に届かないときは、ローカルの管理者でサインインし、ローカルで直します。

**終わる条件**：

- [ ] PAW のローカルの Administrators の有効なメンバーが、ローカルの管理者（`WLapsAdmin`）だけになっている（無効な組み込みの `Administrator` は残る）。
- [ ] 手順3の7つのローカル グループに、メンバーがいない。
- [ ] `PAW Users` のメンバーのトークンに `Administrators` が含まれず、自分の権限では管理者にならない。この時点の既定では、`WLapsAdmin` の資格情報を入れれば昇格できる（自動で拒否にするのは段階7）。

確かめる1行：`Get-LocalGroupMember -Group Administrators`（PAW で実行。[段階3の確認](#ch65-check-s03)）

<a id="ch65-s04-logon" name="ch65-s04-logon"></a>

### 2.5 段階4 例1：ログオンできる利用者と端末を限定する

**目的**：PAW にローカルでログオンできるのを、PAW の利用者と、ローカルの管理者（`WLapsAdmin`）だけにします。あわせて、Tier 0 のアカウントが、PAW と Tier 0 の機器以外にログオンできないようにします。

**始める条件**：

- 段階3が済んでいる。
- 設定を誤っても、Tier 0 の管理者が、別の端末から GPO を編集して戻せる。その端末は、認証ポリシーの状態によって異なる。
  - 監査モードのまま進めている間：別の Tier 0 の端末、または DC。
  - 強制にした後：別の PAW から、RSAT または RDP で。
  - 強制にした後で、2台目の PAW がない非常時：緊急用アカウントで、DC のコンソールから。
- オンプレミスの緊急用アカウントと、その保管と使用の手順が決まっている（[2.1.1小節](#ch65-multi-paw-breakglass)）。

**作業**：

1. GPO `T0-PAW-Logon` を作ります。
   ```powershell
   New-GPO -Name 'T0-PAW-Logon'
   ```
2. GPO エディターで、**Computer Configuration\Policies\Windows Settings\Security Settings\Local Policies\User Rights Assignment** の **Allow log on locally** を、`AD\PAW Users` と **Administrators** だけにします[[4]](#ch65-ref-4)。**Administrators** を残すので、`WLapsAdmin` はコンソールからサインインできます。
3. PAW の OU に適用されている GPO が、Tier 0 の管理者のログオンを拒否していないことを確かめます。公開リポジトリを使った環境では、Account Restrictions の GPO の拒否の一覧も見ます。PAW の OU で拒否するのは、自分の Tier 以外の管理グループです。
   ```powershell
   (Get-GPInheritance -Target $ou).InheritedGpoLinks | Select-Object DisplayName,Enabled,Order
   ```
4. GPO をリンクします（Tier 0 の管理者として、DC または RSAT を入れた Tier 0 の端末で実行します）。続けて、PAW のコンソールで `WLapsAdmin` としてサインインし、管理者として開いた PowerShell で `gpupdate /force` を実行します。
   ```powershell
   New-GPLink -Name 'T0-PAW-Logon' -Target $ou -LinkEnabled Yes
   ```
5. Tier 0 のアカウントが、PAW と Tier 0 の機器以外にログオンできないようにします。[1.4.1小節](#ch65-pretest)の整理のとおり、**ユーザー権利の割り当て（ログオンの許可と拒否の GPO）**と **Protected Users**（段階7で追加）を基本の保護とし、その上に接続元の端末を制限する仕組みとして、これから新しく導入する場合は**認証ポリシーとサイロ**を重ねます（以前に導入した環境では、Windows ファイアウォールと IPsec のポリシーを使う構成もあります）。PAW のローカルの管理者（`WLapsAdmin`）はコンソール専用なので、PAW でも `S-1-5-114`（Administrators 所属のローカル アカウント）にネットワーク ログオンとリモート デスクトップ ログオンの拒否を設定します（[第61章 2.1.1節](61-windows-laps.md#ch61-laps-platform-8f69882)）。段階5のファイアウォールの受信遮断とあわせて、ローカルの管理者はコンソールだけで使えるようになります。
   - 下位の層の端末とサーバーで、Tier 0 の管理グループのログオンを拒否します（[第64章 3.1節](64-tier-model.md#ch64-logon-deny-rights)）。公開リポジトリを使わない環境では、下位の層の OU 向けに拒否の GPO（この章の例では `T0-Deny-Tier0-On-Lower`）を作り、`PAW Users`（および Tier 0 管理グループ）のログオンを拒否します。この GPO は、[第64章 3.5節](64-tier-model.md#ch64-eviction-abbreviated-rollout)・[第63章 2.3節](63-ad-hardening.md#ch63-logon-restriction)の最小の組（Tier 0 の管理グループへの拒否）に `PAW Users` を足した形です。`PAW Users` を足すのは、PAW の利用者のアカウントを、PAW 以外の下位の端末で使わせないためです。公開リポジトリを使った環境では、Account Restrictions の GPO として作成済みです。DC を管理する PAW を、拒否の GPO がリンクされていない OU に置く点は、ハーデニングの章と同じです（[第63章 2.3節](63-ad-hardening.md#ch63-logon-restriction)）。
   - 認証ポリシーとサイロで、Tier 0 のアカウントが TGT を得られる端末を、`PAW Devices` グループに限ります（[第64章 3.2節](64-tier-model.md#ch64-kdc-auth-silos)）。グループに入れるものは、次のとおりです。
     - 段階1で作った `PAW Devices`（公開リポジトリでは既存の PAW 資産グループ）。
     - Bastion の経路を併用する場合は、管理用サーバーなど AD のコンピューター アカウントを持つ許可対象の機器。
   - 認証ポリシーは、まず監査モードで始めます。段階8まで完了し、**2台以上の PAW が `PAW Devices` に入ってから**、記録（イベント `305`）を見て強制に切り替えます。強制にした後は、GPO の編集などの操作も、Tier 0 の管理者が PAW から RSAT または RDP で実行します。
   - 以前に導入した環境で Windows ファイアウォールと IPsec のポリシーを使う場合は、管理通信の許可対象に PAW と Tier 0 資産をそろえます。
6. 認証ポリシーの対象を、次のとおりに決めます。

   | アカウント | 認証ポリシー | 理由 |
   |---|---|---|
   | 管理用のアカウント | 対象にする | PAW 以外で TGT を得られないようにする。Windows LAPS のパスワードを読む2台目の PAW などが `PAW Devices` に入っていることを確かめる |
   | オンプレミスの緊急用アカウント | 対象外（[2.1.1小節](#ch65-multi-paw-breakglass)の扱いに従う） | 管理者を締め出すおそれのあるポリシー（認証ポリシー、スマート カードの必須など）の対象から外す（ドメインの組み込みの Administrator は、認証ポリシーを強制にしても対象から除かれる。[第64章 3.2.2節](64-tier-model.md#ch64-kdc-auth-silos-0d9d293)） |

   クラウド経由の経路を使う予定がある場合は、[1.4.1小節](#ch65-pretest)の確認を、強制に切り替える前に済ませます。

段階4でログオンできる利用者と端末を双方向に限定する仕組みを[図65-8](#figure-65-paw-build-example-11)に示します。

<a id="figure-65-paw-build-example-11" name="figure-65-paw-build-example-11"></a>

![図65-8 段階4：ログオンできる利用者と端末を双方向に限定する](../images/65-paw-build-example-11.png)

**図65-8**　段階4：ログオンできる利用者と端末を双方向に限定する

[図65-8](#figure-65-paw-build-example-11)のとおり、PAW の側では `Allow log on locally` と認証ポリシー・サイロを重ねて Tier 0 の管理者だけを許可し、一般端末と下位サーバーの側では拒否の GPO（公開リポジトリでは Account Restrictions、手作業では `T0-Deny-Tier0-On-Lower`）で Tier 0 のログオンを拒否します。DC を管理する PAW の OU には下位向け拒否の GPO をリンクせず、正規の管理経路を保ちます。

**戻し方**：ユーザー権利の割り当ては、リンクを無効にしても戻りません。**Allow log on locally** に戻したいメンバーを設定して、配り直します。PAW に誰もログオンできなくなったときは、ローカルの管理者（Administrators のメンバー）でサインインします。認証ポリシーは、強制から監査モードに戻します。

**終わる条件**：

- [ ] **Allow log on locally** が、`PAW Users` と Administrators だけになっている。
- [ ] `PAW Users` のメンバーは PAW にログオンでき、一般の利用者はできない。
- [ ] Tier 0 の管理者が一般の端末にログオンしようとすると、拒否され、イベントが残る。

確かめる1行：`secedit /export /areas USER_RIGHTS /cfg $env:TEMP\ur.inf; Select-String SeInteractiveLogonRight $env:TEMP\ur.inf`（PAW のコンソールで `WLapsAdmin` としてサインインして実行。[段階4の確認](#ch65-check-s04)）

<a id="ch65-s05-network" name="ch65-s05-network"></a>

### 2.6 段階5 例1：通信先を制限する

**目的**：外からの接続をすべて遮断し、PAW が接続する先を、DC と Tier 0 の管理の対象に限ります。インターネットへは出しません。

**始める条件**：

- 段階4が済んでいる。
- PAW が接続する先の IP アドレスが分かっている。DC、Tier 0 の管理の対象、更新サーバー、ドメイン ネーム システム（[DNS](../GLOSSARY.md#term-dns)）のサーバー、証明書の失効情報の配布元（CRL の配布ポイントと、OCSP の応答者）です。失効情報に届かないと、段階7でスマート カードを必須にした時点で、サインインできなくなります（[第59章 2.2節](59-passwordless-public-key-auth.md#ch59-smartcard-requirements)）。
- ローカルの管理者で、PAW のコンソールからサインインできる（段階2）。

**作業**：送信の既定を遮断にする設定と、許可の規則は、必ず同時に配ります。遮断だけが先に届くと、PAW は DC に届かなくなり、それ以降のポリシーを取得できません。このため、GPO はリンクせずに作り、規則と既定の動作を1回の保存でまとめて書き込み、内容を確かめてからリンクします。

1. GPO `T0-PAW-Network` を作ります。リンクはしません。
   ```powershell
   New-GPO -Name 'T0-PAW-Network'
   ```
2. GPO を手元のセッションに読み込み、許可の規則、既定の動作の順に設定して、まとめて保存します[[22]](#ch65-ref-22)。Domain Admins のメンバーで実行します。アドレスとポートは例です。自分の環境の値に置き換えます（本番でも[3.4節](#ch65-additions)のとおり、広いサブネットではなくアドレスとポートの単位まで限定します）。
   ```powershell
   $g = Open-NetGPO -PolicyStore 'ad.example.com\T0-PAW-Network'
   New-NetFirewallRule -GPOSession $g -DisplayName 'PAW to DCs and Tier 0 targets' `
       -Direction Outbound -Action Allow -Profile Any -RemoteAddress '10.0.10.11','10.0.10.12'
   New-NetFirewallRule -GPOSession $g -DisplayName 'PAW to update server' `
       -Direction Outbound -Action Allow -Profile Any -RemoteAddress 10.0.10.50 -Protocol TCP -RemotePort 8531
   New-NetFirewallRule -GPOSession $g -DisplayName 'PAW to CRL and OCSP' `
       -Direction Outbound -Action Allow -Profile Any -RemoteAddress 10.0.10.60 -Protocol TCP -RemotePort 80
   New-NetFirewallRule -GPOSession $g -DisplayName 'PAW DHCP' `
       -Direction Outbound -Action Allow -Profile Any -Protocol UDP -LocalPort 68 -RemotePort 67
   Set-NetFirewallProfile -GPOSession $g -All -Enabled True `
       -DefaultInboundAction Block -DefaultOutboundAction Block `
       -AllowLocalFirewallRules False -AllowLocalIPsecRules False -LogBlocked True
   Save-NetGPO -GPOSession $g
   ```
   DC が DNS サーバーを兼ねる構成では、名前解決は1つ目の規則に含まれます。別のサーバーを使う場合は、UDP/TCP 53 の規則を足します。宛先を限らない HTTP と HTTPS の許可は、作りません。
3. 保存した内容を確かめます。許可の規則が4つあり、DC のアドレスが入っていることを見ます。
   ```powershell
   Get-NetFirewallRule -PolicyStore 'ad.example.com\T0-PAW-Network' | Select-Object DisplayName,Direction,Action
   ```
4. 同じ GPO に、Web 閲覧を誤って行わないための、利用者のプロキシの設定を足します。**Computer Configuration\Policies\Administrative Templates\System\Group Policy** の **Configure user Group Policy loopback processing mode** を **Enabled**、**Replace** にします。次に、**User Configuration\Preferences\Windows Settings\Registry** に、`HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Internet Settings` の `ProxyEnable`（DWORD、1）と `ProxyServer`（文字列、`127.0.0.1:80`）を作ります[[4]](#ch65-ref-4)。127.0.0.1 では何も待ち受けていないため、このプロキシを使うアプリは接続に失敗します。
   - **ループバック処理（Replace）の副作用**：Replace を有効にすると、PAW にログオンするすべての利用者について、利用者の OU にリンクされたユーザー設定 GPO が適用されなくなり、PAW の OU に適用されるユーザー設定だけになります（仕組みは[第42章 2.4節](42-core-group-policy.md#ch42-loopback)）。すでに Tier 0 アカウントの OU に管理者向けのユーザー設定 GPO をリンクして運用している環境では、ループバックを使わず、保管用の指針[[4]](#ch65-ref-4)と同様にユーザー設定専用の GPO を Tier 0 アカウントの OU にリンクする方式も選べます。
5. 試験用の PAW 1台で先に確かめます。PAW が複数ある場合は、GPO のセキュリティ フィルターで適用対象を試験用の1台（`paw01$`）に限定してからリンクします。`Authenticated Users` を削除するとコンピューターが GPO を読み取れなくなるため、`GpoRead` の読み取り権限だけを残し、`GpoApply` を試験用の1台に与えます（[第42章 2.3節](42-core-group-policy.md#ch42-security-wmi-filtering)）。あわせて、ループバック処理（手順4）による利用者側のプロキシ設定も試験中に適用するため、`PAW Users` にも試験の間だけ `GpoApply` を与えます。
   ```powershell
   Set-GPPermission -Name 'T0-PAW-Network' -TargetName 'Authenticated Users' -TargetType Group -PermissionLevel GpoRead -Replace
   Set-GPPermission -Name 'T0-PAW-Network' -TargetName 'paw01$' -TargetType Computer -PermissionLevel GpoApply
   Set-GPPermission -Name 'T0-PAW-Network' -TargetName 'PAW Users' -TargetType Group -PermissionLevel GpoApply
   New-GPLink -Name 'T0-PAW-Network' -Target $ou -LinkEnabled Yes
   ```
6. 試験用の PAW で `gpupdate /force` を2回実行し、2回目も成功することを確かめます。続けて、DHCP の更新（`ipconfig /renew`）、再起動の後のサインイン、DC への接続、およびプロキシ設定の反映を確かめます。問題がなければ、`Authenticated Users` の `GpoApply` を戻し、試験用の個別許可を外して全台に広げます。
   ```powershell
   Set-GPPermission -Name 'T0-PAW-Network' -TargetName 'Authenticated Users' -TargetType Group -PermissionLevel GpoApply -Replace
   Set-GPPermission -Name 'T0-PAW-Network' -TargetName 'paw01$' -TargetType Computer -PermissionLevel None
   Set-GPPermission -Name 'T0-PAW-Network' -TargetName 'PAW Users' -TargetType Group -PermissionLevel None
   ```

インターネットへの送信を止めているのは、手順2のファイアウォールです。手順4のプロキシの設定は、標準の利用者が自分で書き換えられる場所にあり、この設定に従わないプログラムには適用されません。プロキシの設定の役割は、利用者が誤ってブラウザーで外部を開こうとしたときに、失敗させることです。ファイアウォール（手順2）、プロキシの設定（手順4）、ブラウザーを動かさない設定（段階6）の3つで、外部への接続を重ねて止めます。

段階5のファイアウォール規則で許可する接続先と遮断する通信を[図65-9](#figure-65-paw-build-example-03)に示します。

<a id="figure-65-paw-build-example-03" name="figure-65-paw-build-example-03"></a>

![図65-9 PAW が接続できる先と、遮断するもの](../images/65-paw-build-example-03.png)

**図65-9**　PAW が接続できる先と、遮断するもの

[図65-9](#figure-65-paw-build-example-03)のとおり、PAW の送信先は DC、Tier 0 の管理対象、更新サーバー、失効情報の配布元、DNS（53）・DHCP だけに限り、インターネットへの送信とすべての端末からの受信はファイアウォールで遮断します。利用者のプロキシ設定は誤操作時の補助として重ねます。

**戻し方**：

- PAW が DC に届く場合：GPO の規則を直して `Save-NetGPO` で保存するか、リンクを無効にして、PAW で `gpupdate /force` を実行します。
- PAW が DC に届かない場合：GPO を直しても PAW には反映されないため、次の5手順で復旧します（確認手順は[4.7.1小節](#ch65-check-s05-recovery)）。
  1. 2台目の PAW から RSAT で（認証ポリシー強制前は DC 側から、強制後に2台目の PAW がない非常時は緊急用アカウントで DC のコンソールから）`T0-PAW-Network` の許可規則を正しい値に修正して `Save-NetGPO` で保存します（またはリンクを無効にします）。
  2. 2台目の PAW から、Tier 0 の管理者（`adm-t0-01`、`Domain Admins`）で `Get-LapsADPassword -Identity paw01 -AsPlainText` を実行してパスワードを読みます（2台目の PAW がない非常時は、認証ポリシー強制前は DC のコンソールで Tier 0 の管理者が、強制後は DC のコンソールで緊急用アカウントが実行します）。
  3. 届かなくなった PAW のコンソールに、ローカルの管理者でサインインします。
  4. ローカルのファイアウォール ポリシー レジストリ キー（`HKLM:\SOFTWARE\Policies\Microsoft\WindowsFirewall`）を削除し、PAW を再起動（`Restart-Computer -Force`）します。この確認では、レジストリ キーを削除しただけでは遮断が解除されないため、再起動が必須です（Learn の Windows Firewall tools は、レジストリの書き込みや削除を受けて Windows フィルター プラットフォームがフィルターを更新すると説明していますが[[52]](#ch65-ref-52)、実機では解除されませんでした）。キーを削除してから、再起動後に修正済み GPO が適用されるまでの間は、PAW にファイアウォールのポリシーがありません。
  5. 再起動後、`WLapsAdmin` で PAW のコンソールにサインインし、修正済みの GPO が DC から取得され、DC への接続と既定遮断プロファイルが戻ったことを確かめます。確かめたら、同じセッションで `Reset-LapsPassword` を実行し、使った LAPS のパスワードを更新します（[2.9節](#ch65-s08-baseline)）。戻せないときは、段階2からやり直します。
- 手順4のレジストリの値は、リンクを無効にしても残ります。`ProxyEnable` を 0 にする項目を配って戻します。

**終わる条件**：

- [ ] 受信と送信の既定が遮断で、ローカルの規則の併合が無効になっている。
- [ ] PAW から DC、管理の対象、更新サーバー、失効情報の配布元に接続でき、インターネットへの接続は失敗する。
- [ ] 他の端末から PAW への接続が拒否される。
- [ ] 適用の後も、ポリシーの更新、DHCP の更新、再起動の後のサインインが成功する。

確かめる1行：`Get-NetFirewallProfile -PolicyStore ActiveStore | Select-Object Name,DefaultInboundAction,DefaultOutboundAction`（PAW で実行。[段階5の確認](#ch65-check-s05)）

<a id="ch65-s06-apps" name="ch65-s06-apps"></a>

### 2.7 段階6 例1：実行できるアプリを制限する

**目的**：管理に要るアプリだけを置き、許可したもの以外は動かないようにします。

**始める条件**：段階5が済んでいる。RSAT の媒体（FoD）が手元にある。

**作業**：

1. メールと業務アプリを、PAW に入れません。Microsoft Edge は Windows に含まれ、取り除けないため、手順5の規則で実行を止めます。
2. 管理のツールは、RSAT だけを入れます。インターネットに出られないため、FoD の媒体から入れます。管理者権限が要るため、PAW のコンソールで `WLapsAdmin` としてサインインし、管理者として実行します。
   ```powershell
   'Rsat.ActiveDirectory.DS-LDS.Tools~~~~0.0.1.0','Rsat.GroupPolicy.Management.Tools~~~~0.0.1.0','Rsat.Dns.Tools~~~~0.0.1.0' |
       ForEach-Object { Add-WindowsCapability -Online -Name $_ -Source D:\FoD -LimitAccess }
   ```
3. GPO `T0-PAW-AppControl` を作ります。この例は、GPO で配れる AppLocker を使います（仕組みは[第50章 2.2節](50-application-control.md#ch50-enforcement-points)）。
   ```powershell
   New-GPO -Name 'T0-PAW-AppControl'
   ```
4. GPO エディターで、次を設定します。
   - **Computer Configuration\Policies\Windows Settings\Security Settings\System Services** の **Application Identity** を、起動の種類 **Automatic** にします。
   - **Computer Configuration\Policies\Windows Settings\Security Settings\Application Control Policies\AppLocker** で、**Executable Rules**、**Windows Installer Rules**、**Script Rules**、**Packaged app Rules** のそれぞれに、**Create Default Rules** を実行します。
   - **AppLocker** のプロパティの **Enforcement** で、4つの規則の種類を **Configured**、**Audit only** にします。
5. 既定の規則を、PAW に合わせて限定します。既定の規則のままでは、Program Files と Windows のフォルダーにあるものと、署名されたパッケージ アプリが、すべての利用者に許可されます。

   | 既定の規則が許可するもの | PAW での直し方 |
   |---|---|
   | Program Files のフォルダーにあるすべての実行ファイル | Microsoft Edge を拒否する規則を足す（発行元の規則で Microsoft Edge のバイナリを指定するか、パス規則で `%PROGRAMFILES%\Microsoft\Edge\Application\msedge.exe` を `PAW Users` に対して拒否する。AppLocker の `%PROGRAMFILES%` は 64ビット版と 32ビット版（`Program Files (x86)`）の双方を指す） |
   | 署名されたすべてのパッケージ アプリ | この規則を削り、管理に要るアプリだけを許可する規則に置き換える |
   | Administrators のメンバーには、すべてのファイル | 残す（ローカルの管理者が、更新やツールの追加に使う） |

6. GPO をリンクし、監査の期間を置きます。イベント ビューアー（`eventvwr.msc`）の **Applications and Services Logs\Microsoft\Windows\AppLocker** で、3つのログを見ます[[23]](#ch65-ref-23)。
   ```powershell
   New-GPLink -Name 'T0-PAW-AppControl' -Target $ou -LinkEnabled Yes
   ```

   | ログ | 監査のイベント（強制にすると止まる実行） | 強制のイベント（止めた実行） |
   |---|---|---|
   | **EXE and DLL** | 8003 | 8004 |
   | **MSI and Script** | 8006 | 8007 |
   | **Packaged app-Execution** | 8021 | 8022 |

   監査のイベントに、管理に要るツールが出なくなるまで、規則を直します。
7. **Enforcement** を **Enforce rules** に切り替えます。切り替えの判断と、更新と復旧の試験は、[第50章 2.5節](50-application-control.md#ch50-audit-to-enforce)に従います。
   - **Script Rules 強制後の PowerShell の動作**：Script Rules を強制にすると、標準の利用者（`PAW Users`）が開く対話の PowerShell は**制約された言語モード（`ConstrainedLanguage`）**になります（[第50章 3.4節](50-application-control.md#ch50-script-msi-control)）。Windows や Program Files など許可パスのモジュール（`ActiveDirectory` や `GroupPolicy` など）は引き続き使えますが、未署名スクリプトの実行や一部の .NET 型の直接呼び出しが制限されるため、監査期間中に日常の管理コマンドが動くことを確かめておきます。

この例は、ライブラリ（DLL）の規則を使いません。より強い制御には、[App Control for Business](../GLOSSARY.md#term-app-control) を使います（[3.4節](#ch65-additions)）。

段階6で設定するアプリ制御の許可対象と強制への移行手順を[図65-10](#figure-65-paw-build-example-12)に示します。

<a id="figure-65-paw-build-example-12" name="figure-65-paw-build-example-12"></a>

![図65-10 段階6：アプリ制御の許可対象と、強制への移行](../images/65-paw-build-example-12.png)

**図65-10**　段階6：アプリ制御の許可対象と、強制への移行

[図65-10](#figure-65-paw-build-example-12)のとおり、既定の規則から Microsoft Edge の拒否追加とパッケージ アプリの制限を行い、Administrators への許可を残したうえで、Audit only で3つのログ（8003・8006・8021）を点検してから Enforce rules へ移行します。管理に要るツールが監査イベントに出なくなってから強制へ切り替えるのが要点です。

**戻し方**：強制にして管理のツールが動かなくなったら、**Enforcement** を **Audit only** に戻して配ります。Administrators（ローカルの管理者）は、既定の規則で、すべてのファイルを実行できます。

**終わる条件**：

- [ ] RSAT 以外の、管理に不要なアプリが、PAW に入っていない。
- [ ] 監査の期間に3つのログを確かめ、規則を直してある。
- [ ] 強制に切り替えた後、`PAW Users` のメンバーが、Microsoft Edge と、許可していないプログラムを実行できない。

確かめる1行：`Get-AppLockerPolicy -Effective -Xml | Select-String EnforcementMode`（PAW で実行。[段階6の確認](#ch65-check-s06)）

<a id="ch65-s07-credentials" name="ch65-s07-credentials"></a>

### 2.8 段階7 例1：資格情報を守る

**目的**：PAW の上の特権アカウントの資格情報を、端末と、RDP の接続先から守ります。Tier 0 のアカウントの認証は、スマート カードで強めます。

**始める条件**：

- 段階6が済んでいる。
- Tier 0 の管理者に、スマート カードを発行してある（成立の条件は[第59章 2.2節](59-passwordless-public-key-auth.md#ch59-smartcard-requirements)）。
- PAW から、証明書の失効情報の配布元に届く（段階5の規則）。

**作業**：

1. GPO `T0-PAW-Credentials` を作ります。
   ```powershell
   New-GPO -Name 'T0-PAW-Credentials'
   ```
2. Credential Guard を、ポリシーとして配ります。**Computer Configuration\Policies\Administrative Templates\System\Device Guard** の **Turn On Virtualization Based Security** を **Enabled** にし、**Credential Guard Configuration** を **Enabled without lock** にします[[19]](#ch65-ref-19)。段階2の手順8と同じ値です。
3. RDP の接続元（PAW）の設定を入れます。**Computer Configuration\Policies\Administrative Templates\System\Credentials Delegation** の **Restrict delegation of credentials to remote servers** を **Enabled**（`RestrictedRemoteAdministration = 1`）にし、**Use the following restricted mode** で方式を選びます[[7]](#ch65-ref-7)。方式の違いは[第60章 3.1節](60-privileged-access.md#ch60-rdp-credentials)にあります。Microsoft は侵害のおそれがある接続先への接続に Restricted Admin を勧めており[[7]](#ch65-ref-7)、本章では第2部・第4部を通じて **Require Restricted Admin**（`RestrictedRemoteAdministrationType = 1`）を基本とします（Remote Credential Guard を併用または必須とする環境では `3` または `2` を選びます）。

   | 方式（`RestrictedRemoteAdministrationType` の値） | 動作と条件 |
   |---|---|
   | **Require Restricted Admin**（`1`、本章の基本） | 接続先に再利用可能な資格情報を渡さない。接続先の管理者のグループのメンバーとして入ることが条件 |
   | **Require Remote Credential Guard**（`2`） | Kerberos だけを使い、接続先に資格情報を渡さずシングル サインオンできる。PAW から DC に届くこと、接続先が AD に参加していることが条件。リモート デスクトップ ゲートウェイおよびリモート デスクトップ接続ブローカー経由の接続には使えない[[7]](#ch65-ref-7) |
   | **Restrict Credential Delegation**（`3`） | Restricted Admin または Remote Credential Guard のいずれかを必須にし、Remote Credential Guard を優先して試して使えない場合は Restricted Admin に切り替える[[7]](#ch65-ref-7) |

4. RDP の接続先（DC および管理用サーバーなどほかの Tier 0 の管理対象）の設定を入れます。まず接続先用の GPO `T0-Target-RestrictedAdmin` を作ります（リンクはまだしません）。
   ```powershell
   New-GPO -Name 'T0-Target-RestrictedAdmin'
   ```
   次に GPO エディターの **Computer Configuration\Preferences\Windows Settings\Registry** で新しいレジストリ項目を作成します（Action：**Update**、Hive：`HKEY_LOCAL_MACHINE`、Key Path：`SYSTEM\CurrentControlSet\Control\Lsa`、Value name：`DisableRestrictedAdmin`、Value type：`REG_DWORD`、Value data：`0`）。この値は、**Computer Configuration\Policies\Administrative Templates\System\Credentials Delegation** の **Remote host allows delegation of nonexportable credentials** を **Enabled** にしたときと同じ設定で、Restricted Admin と Remote Credential Guard の両方に必要です[[7]](#ch65-ref-7)。設定を終えたら、`Domain Controllers` OU と Tier 0 サーバーの OU（段階1で作った `Tier 0 Servers`、公開リポジトリを使った環境では `OU=Tier 0 Member Servers,<ドメイン>`。存在しない場合は先に作成する）の両方にリンクし、手順9で RDP 接続を試す前に接続先で `gpupdate /force` を実行します。
   ```powershell
   $domain  = (Get-ADDomain).DistinguishedName
   $dcOu    = "OU=Domain Controllers,$domain"
   $t0SrvOu = "OU=Tier 0 Servers,OU=Tier 0,OU=Tier Model Administration,$domain"  # 公開リポジトリでは "OU=Tier 0 Member Servers,$domain"
   New-GPLink -Name 'T0-Target-RestrictedAdmin' -Target $dcOu    -LinkEnabled Yes
   New-GPLink -Name 'T0-Target-RestrictedAdmin' -Target $t0SrvOu -LinkEnabled Yes
   # 接続先（DC および Tier 0 サーバー）でポリシーを反映する：gpupdate /force
   ```
5. Tier 0 の管理者のアカウントを、Protected Users に入れます（[第60章 2.4節](60-privileged-access.md#ch60-protected-users)）。全員を一度に入れると、AES の鍵がないアカウントや、NTLM に依存する経路で、管理者が全員認証できなくなるおそれがあります。1人ずつ入れて確かめます。サービス アカウントとコンピューター アカウントは入れません。オンプレミスの緊急用アカウントも入れません。
6. カードでサインインできることを、管理用のアカウントで確かめます。
7. PAW のサインインに、スマート カードを必須にします。`T0-PAW-Credentials` の **Computer Configuration\Policies\Windows Settings\Security Settings\Local Policies\Security Options** で、**Interactive logon: Require Windows Hello for Business or smart card** を **Enabled** にします[[24]](#ch65-ref-24)。以前の名前は **Interactive logon: Require smart card** です。あわせて、同じ **Security Options** の **User Account Control: Behavior of the elevation prompt for standard users**（`ConsentPromptBehaviorUser`）を **Automatically deny elevation requests**（`0`）にし、標準セッションからの昇格を禁じます。管理者権限が要る保守は、サインアウトして `WLapsAdmin` でコンソールからサインインし直して行います（[2.9節](#ch65-s08-baseline)）。段階8の Windows 11 セキュリティ ベースラインも既定でこの項目を `0` にしますが、Windows 11 の既定は昇格画面で資格情報を求める動作なので、上位優先度の `T0-PAW-Credentials` に明示しておきます。標準セッションの UAC の昇格画面に `WLapsAdmin` の資格情報を入力して昇格する方法は、既定とは別に選ぶ運用です。Tier 0 の資格情報があるデスクトップで昇格したプロセスが動き、そのプロセスから資格情報を盗まれうるため、通常は採りません。この運用を採る場合に限り、この項目を **Prompt for credentials on the secure desktop**（`1`）にします。
8. `T0-PAW-Credentials` をリンクし、PAW で `gpupdate /force` を実行して再起動します。PAW が複数ある場合は、段階5と同じく試験用の1台で先に適用し、スマート カード必須を適用した後も、ローカルの管理者（24H2 以降の自動管理アカウントおよび 24H2 より前の組み込み Administrator）がパスワードでコンソールからサインインできること、および標準セッションからの昇格要求が拒否されることを確かめてから全台へ広げます（手順7で資格情報を昇格の画面に入れる運用を選んだときは、その動作どおりに動くことも確かめます）。
   ```powershell
   New-GPLink -Name 'T0-PAW-Credentials' -Target $ou -LinkEnabled Yes
   ```
9. DC への RDP は、手順3で選んだ方式を指定して接続します（**Require Restricted Admin** では `/restrictedAdmin` を使います。Remote Credential Guard を選んだ環境では `/remoteGuard` を指定します）。
   ```
   mstsc /restrictedAdmin /v:dc01.ad.example.com
   ```

手順7の設定は、PAW に対話でサインインする、すべてのドメインのアカウントに適用されます。Windows LAPS が管理するローカルのアカウントは、この設定の対象から除かれます[[25]](#ch65-ref-25)。この除外があるため、カードの失効情報に届かないときも、ローカルの管理者でコンソールからサインインできます。ただし 24H2 より前の組み込み Administrator での挙動は、全台に配る前に試験用の PAW 1台で確かめます。手順7で資格情報を昇格の画面に入れる運用を選ぶ場合は、ユーザー アカウント制御（UAC）の昇格画面で `WLapsAdmin` の資格情報のプロンプトが表示され、昇格できるかも、同じ1台で確かめます。

本書では、Tier 0 のアカウントの強い認証に、スマート カードを使うものとして扱います。理由は、組み込みの特権グループのメンバーが、[Windows Hello for Business](../GLOSSARY.md#term-whfb) の cloud Kerberos 信頼と FIDO2 セキュリティ キーを、オンプレミスの AD へのサインインに使えないためです。この2つの方式は、Microsoft Entra Kerberos のサーバー オブジェクトの、既定のパスワード複製ポリシーに従います。このポリシーは、組み込みの特権グループの直接と間接のメンバーを許可しません。Microsoft は、このポリシーを緩めることを勧めていません[[26]](#ch65-ref-26)（[第59章 2.4節](59-passwordless-public-key-auth.md#ch59-cloud-kerberos-fido2)）。組織で作った Tier 0 の管理グループは、既定の拒否の一覧に入っていません。Microsoft Entra Kerberos のサーバー オブジェクト（`AzureADKerberos`）のパスワード複製ポリシーの拒否の一覧に、そのグループを追加します（[第73章 2.7節](73-hybrid-identity-entra-connect.md#ch73-kerberos-privileged-scope)）。キー信頼と証明書信頼の Windows Hello for Business も使えますが、どちらも証明書の基盤が要ります。

段階7で端末側と接続先側の双方から資格情報を多重に守る構成を[図65-11](#figure-65-paw-build-example-13)に示します。

<a id="figure-65-paw-build-example-13" name="figure-65-paw-build-example-13"></a>

![図65-11 段階7：資格情報を端末と接続先で多重に守る](../images/65-paw-build-example-13.png)

**図65-11**　段階7：資格情報を端末と接続先で多重に守る

[図65-11](#figure-65-paw-build-example-13)のとおり、入力と認証ではスマート カード必須化と Protected Users で資格情報の露出を抑え、PAW の端末では Credential Guard で隔離し、標準の利用者の UAC の昇格も自動で拒否します。接続先（DC など）では、基本の Restricted Admin（併用する場合は Remote Credential Guard）で資格情報を残さない保護を重ねます。スマート カード必須化の対象から `WLapsAdmin` は除外されるため、DC に届かないときの回復経路は維持されます。

**戻し方**：手順7の設定はセキュリティ オプションなので、リンクを無効にしても戻りません。設定を **Disabled** にして配ります。PAW が DC に届かないときは、ローカルの管理者でサインインします。接続先用の `T0-Target-RestrictedAdmin` が Group Policy Preferences で書き込んだ `DisableRestrictedAdmin` もリンクを外すだけでは残るため、同じレジストリ項目を Action：**Delete**（または変更前の値へ **Update**）に変更して配り直し、接続先で `gpupdate /force` を実行してからリンクを外します。Protected Users は、入れたアカウントを1つずつ外して戻します。

**終わる条件**：

- [ ] Credential Guard が動作している。
- [ ] Tier 0 の管理者のアカウントが、Protected Users に入っている。
- [ ] ドメインのアカウントでの PAW へのサインインに、スマート カードが要る。ローカルの管理者は、パスワードでサインインできる。
- [ ] DC への RDP は、方式を指定した接続だけが成功し、接続先に資格情報が残らない。

確かめる1行：`(Get-CimInstance -ClassName Win32_DeviceGuard -Namespace root\Microsoft\Windows\DeviceGuard).SecurityServicesRunning`（1 を含めば動作中。[段階7の確認](#ch65-check-s07)）

<a id="ch65-s08-baseline" name="ch65-s08-baseline"></a>

### 2.9 段階8 例1：ベースラインを当て、保守の方法を決める

**目的**：Windows 11 のセキュリティ ベースラインを当て、PAW の保守を、PAW と同じ層の仕組みで続けられるようにします。

**始める条件**：段階2から段階7までの GPO が、PAW の OU にリンクされている。

**作業**：

1. Security Compliance Toolkit から、使っている Windows 11 のバージョンのベースラインを入手します[[27]](#ch65-ref-27)。ダウンロードは PAW とは別の端末で行い、ハッシュを確かめてから、信頼できる媒体で持ち込みます。
2. ベースラインのうち、コンピューターの設定の GPO のバックアップを、`T0-PAW-Baseline` に取り込みます。バックアップの名前は、入手したベースラインに含まれる名前に置き換えます。BitLocker と Credential Guard は、段階2と段階7の GPO で設定済みなので、ベースラインのその GPO は取り込みません。
   ```powershell
   New-GPO -Name 'T0-PAW-Baseline'
   Import-GPO -BackupGpoName '<ベースラインのコンピューターの GPO の名前>' -Path 'D:\Baseline\GPOs' -TargetName 'T0-PAW-Baseline'
   ```
3. 最後にリンクします。`New-GPLink` で `-Order` を省略すると、既存のリンクの末尾（最も低い優先度）に追加されます（公開リポジトリの Account Restrictions が順序 1 にある環境では、段階2〜7の GPO が順序 2〜9、`T0-PAW-Baseline` が順序 10 になります）。リンク後に `Get-GPInheritance` で末尾にあることを確かめ、重なる設定では段階2から段階7の GPO の値が勝つ状態を保ちます。
   ```powershell
   New-GPLink -Name 'T0-PAW-Baseline' -Target $ou -LinkEnabled Yes
   (Get-GPInheritance -Target $ou).GpoLinks | Select-Object Order,DisplayName,Enabled
   ```
4. PAW で `gpresult /scope computer /h report.html` を実行し、ログオンの権利、Credential Guard、ファイアウォール、および UAC（**User Account Control: Behavior of the elevation prompt for standard users**）の設定が、ベースラインの値に上書きされていないことを確かめます。Windows 11 のセキュリティ ベースラインは既定で標準の利用者の昇格要求を自動拒否（`Automatically deny elevation requests` = `0`）にします。段階7の `T0-PAW-Credentials` の値（`0`）が優先されていることを確かめます。段階7で資格情報を昇格の画面に入れる運用を選び、**Prompt for credentials on the secure desktop**（`1`）を指定している場合は、その値が優先されていることと、実際の UAC 昇格画面で資格情報プロンプトが表示されることも確かめます。
5. 保守の方法を決め、運用の文書に書きます。Windows LAPS のパスワードの復号と BitLocker 回復パスワードの読取は、どちらも Tier 0 の管理者（この例では `Domain Admins`）の権限で行います。

   | 場面 | 使うアカウント | 方法 |
   |---|---|---|
   | 通常の保守（更新の確認、ツールの追加） | ローカルの管理者（`WLapsAdmin`） | Tier 0 の管理者が、スマート カードで PAW に標準の利用者としてサインインし、`Get-LapsADPassword -Identity <PAW の名前> -AsPlainText` でパスワードを復号する。そのセッションからサインアウトし、PAW のコンソールで `WLapsAdmin` としてサインインし直して作業する。作業の最後に、使ったパスワードを更新する（下の「使ったパスワードの更新」） |
   | PAW が DC に届かないとき | ローカルの管理者（`WLapsAdmin`） | 2台目の PAW の標準セッションで、Tier 0 の管理者が通常の保守と同じ要領でパスワードを復号し、届かなくなった PAW のコンソールからサインインする。使った後のパスワードの更新も、通常の保守と同じ（DC に届くようになってから行う） |
   | BitLocker の回復が要るとき（TPM の状態変化など） | 管理用のアカウント（Tier 0 の管理者） | AD に保存された BitLocker の回復パスワードを読み取り、PAW の回復画面に入力する |
   | AD の管理 | 管理用のアカウント | PAW の上では標準の利用者として使い、管理者権限は持たせない |

   **使ったパスワードの更新**：復号して使った `WLapsAdmin` のパスワードは、次のどちらかで更新します（`Reset-LapsPassword` は、管理対象の PAW の上で、管理者として実行するコマンドです）。どちらも行わなくても、既定では、`WLapsAdmin` で認証してから24時間後に自動で変わり、そのセッションはサインアウトされます[[17]](#ch65-ref-17)。

   - 保守の最後に、`WLapsAdmin` のセッションで `Reset-LapsPassword` を実行します。
   - PAW に入れないときなどは、Tier 0 の管理者が別の端末から `Set-LapsADPasswordExpirationTime -Identity <PAW の名前>` で期限を早めます。PAW が次のポリシー処理（毎時）で更新します。この操作の許可は、[2.3節](#ch65-s02-device)の手順1で与えています。

   期限が来るとパスワードが更新される仕組みは、[第61章 2.3節](61-windows-laps.md#ch61-laps-rotation)で解説しています。

   スマート カードが使えないと、ドメインのアカウントは、2台目以降を含むどの PAW にもサインインできません。この場合にローカルの管理者のパスワードを復号するのは、オンプレミスの緊急用アカウントです。DC のコンソールで使います（[2.1.1小節](#ch65-multi-paw-breakglass)）。標準セッションの UAC の昇格画面に `WLapsAdmin` の資格情報を入力する方法は、既定では採りません。Tier 0 の資格情報があるデスクトップで昇格したプロセスが動き、そのプロセスから資格情報を盗まれうるためです。採る場合は、段階7の手順7の任意の設定が要ります。

6. 侵害の疑いがある PAW は、修理せず、クリーンな媒体から作り直します（段階2からやり直す）[[10]](#ch65-ref-10)。
7. セキュリティ情報イベント管理（SIEM）の仕組みがあれば、Windows イベント転送で、PAW のイベントを集めます。集める基盤は、DC と同じ水準で守ります[[4]](#ch65-ref-4)。
8. 2台以上の PAW が `PAW Devices` グループに入り、段階4で監査モードにしておいた認証ポリシーとサイロのログ（DC の `Microsoft-Windows-Authentication/AuthenticationPolicyFailures-DomainController` のイベント 305）に想定外の失敗が出ていないことを確かめたら、認証ポリシーとサイロを強制モードへ切り替えます（手順は[第64章 3.2節](64-tier-model.md#ch64-kdc-auth-silos)）。

段階8のベースライン適用順位と保守経路の分離を[図65-12](#figure-65-paw-build-example-14)に示します。

<a id="figure-65-paw-build-example-14" name="figure-65-paw-build-example-14"></a>

![図65-12 段階8：ベースラインの優先順位と、保守経路の分離](../images/65-paw-build-example-14.png)

**図65-12**　段階8：ベースラインの優先順位と、保守経路の分離

[図65-12](#figure-65-paw-build-example-14)のとおり、段階2から段階7の GPO の下に `T0-PAW-Baseline` を最も低い優先度でリンクし、重なる設定が上書きされないようにします。あわせて PAW の保守に使うローカルの管理者（`WLapsAdmin`）と、AD 管理用のアカウントを分離し、更新サーバーも Tier 0 専用に分けて、侵害の疑いがある端末は修理せずクリーンな媒体から作り直します。

**戻し方**：ベースラインで問題が出たら、`T0-PAW-Baseline` のリンクを無効にします。ベースラインが変えたユーザー権利の割り当てとセキュリティ オプションは残るため、段階4と段階7の GPO の値が適用されていることを、手順4で確かめ直します。

**終わる条件**：

- [ ] ベースラインの GPO が、PAW の OU で最も低い優先度にあり、段階2から段階7の設定（UAC の昇格プロンプト設定を含む）が変わっていない。
- [ ] PAW が、Tier 0 用の更新サーバーから更新を受け取っている。
- [ ] 4つの場面で使うアカウントが、運用の文書に書かれている。
- [ ] 2台以上の PAW が `PAW Devices` に入り、DC のイベント 305 に想定外の失敗がないことを確かめたうえで、認証ポリシーとサイロを強制モードへ切り替えている（[第64章 3.2節](64-tier-model.md#ch64-kdc-auth-silos)）。

確かめる1行：`gpresult /scope computer /r`（適用された GPO が、Default Domain Policy、`T0-PAW-` で始まる9つの GPO、公開リポジトリの GPO だけであること。[段階8の確認](#ch65-check-s08)）

<a id="ch65-ex2-overview" name="ch65-ex2-overview"></a>

### 2.10 例2の全体：要る製品と前提

例2（Microsoft Entra ID、Intune、Defender for Endpoint で構成する PAW）は、Microsoft Entra ID、Azure、Microsoft 365 などのクラウド サービスと管理ポータルを守るための物理端末の PAW です。クラウドの特権ロールを守ることが主な目的であり、作り方は Microsoft の現行の指針（特権アクセスの展開ガイドと、Zero Trust の導入ガイド）に沿います[[10]](#ch65-ref-10)[[28]](#ch65-ref-28)。端末は Microsoft Intune で管理し、端末のリスクは Microsoft Defender for Endpoint で監視し、管理ポータルへの接続は条件付きアクセスで制御します。例1の PAW とは別の物理端末にします（[1.3節](#ch65-choose)）。

| 製品・機能 | この例での用途 | ライセンス |
|---|---|---|
| Microsoft Entra ID | クラウド専用の管理者のアカウント、端末の参加、条件付きアクセス | 条件付きアクセスには Entra ID P1 が要る |
| Microsoft Entra Privileged Identity Management（PIM） | 管理者の役割を、使うときだけ有効にする | Entra ID P2 または Entra ID Governance が要る |
| Microsoft Intune | 端末の登録、構成プロファイル、準拠性ポリシー、更新リング | 契約によって異なる。導入の前に、契約の内容で確かめる |
| Microsoft Defender for Endpoint | 端末の監視と、端末のリスクの判定 | 同上 |
| Windows Autopilot | 端末の初期のプロビジョニング（使う場合） | 同上 |

Microsoft の展開ガイドは、Microsoft 365 E5 に相当するライセンスを前提にしています[[10]](#ch65-ref-10)。

オンプレミスの AD を知る読者向けに、例2以降で使う Microsoft Entra と Intune の主な用語を AD の概念と対比して示します（Bastion に固有の用語は[2.15節](#ch65-bastion)で補います）。

| 用語 | 意味 | オンプレミス AD での近い概念 |
|---|---|---|
| Microsoft Entra 参加／ハイブリッド参加 | Entra 参加は AD に参加せず Entra ID にだけ参加する形態。ハイブリッド参加は AD と Entra ID の両方に参加する形態 | ドメイン参加（コンピューター オブジェクト） |
| 準拠（Intune 準拠性ポリシー） | 暗号化や端末リスクなどの条件を満たしているかを Intune が継続判定した結果 | GPO による設定の適用状態（ただし動的な合否判定は AD 単体にはない） |
| 動的グループ | デバイスの属性などの条件式でメンバーを自動更新する Entra のグループ | 管理者が手動またはスクリプトで管理するセキュリティ グループ |
| PIM／適格な割り当て | 特権ロールを常時ではなく、利用者が有効化した時間だけ付与する仕組み | 時間制限付きグループ メンバーシップ（Privileged Access Management、PAM） |
| レポート専用（Report-only） | 条件付きアクセスを実際には遮断せず、評価結果だけサインイン ログへ記録する状態 | 認証ポリシーや AppLocker の監査モード |
| 認証強度（Authentication Strength） | 条件付きアクセスで求める認証方式の組み合わせ（FIDO2 などフィッシングに強い方式） | スマート カード必須ポリシー |
| 条件付きアクセスのデバイスのフィルター | 端末の属性（`extensionAttribute1` など）でポリシーの適用対象や除外を分ける条件 | GPO のセキュリティ フィルター／Windows Management Instrumentation（WMI）フィルター |
| Entra の役割と Azure の役割 | Entra の役割はディレクトリや Entra サービスを管理する権限、Azure の役割はサブスクリプションや仮想マシンなど Azure リソースを管理する権限 | AD の管理グループ（Domain Admins など）とサーバーのローカルの管理者 |

Microsoft が公開している設定の見本（`Azure/securedworkstation`）は、出発点として示されたサンプルです。Windows 10 の時期の内容を含みます[[29]](#ch65-ref-29)。この章は、サンプルのファイルではなく、設定の名前と意図を示します。

例2で準拠した PAW だけを管理ポータルへ通す制御を[図65-13](#figure-65-paw-build-example-04)に示します。

<a id="figure-65-paw-build-example-04" name="figure-65-paw-build-example-04"></a>

![図65-13 例2の入口：準拠した PAW だけが管理ポータルに入れる](../images/65-paw-build-example-04.png)

**図65-13**　例2の入口：準拠した PAW だけが管理ポータルに入れる

[図65-13](#figure-65-paw-build-example-04)のとおり、クラウド専用の管理者アカウントが管理ポータルへ到達できるのは、Intune に準拠した PAW から条件付きアクセスと PIM（有効化済み）の制御を通ったときだけです。一般端末からの経路は条件付きアクセスで遮断し、障害時に使う緊急用アカウントを別経路で残します。

<a id="ch65-s09-accounts" name="ch65-s09-accounts"></a>

### 2.11 段階9 例2：アカウントと役割を分ける

**目的**：クラウドの特権ロールを、オンプレミスから切り離したクラウド専用のアカウントに集め、常時の権限をなくします。

**始める条件**：

- 役割の割り当てを管理できる役割（Privileged Role Administrator など）を持つ担当者がいる。
- PIM を使える（[2.10節](#ch65-ex2-overview)の表）。

**作業**：

1. 管理者ごとに、クラウド専用の管理用のアカウントを作ります。オンプレミスの AD から同期したアカウントには、特権ロールを与えません。オンプレミスの侵害を、クラウドの特権に届かせないためです[[30]](#ch65-ref-30)。メールや業務に使う一般のアカウントとも分けます。
2. 管理用のアカウントの役割を、PIM の適格な割り当てにします。役割を直接は付けず、有効にできる時間を限ります[[30]](#ch65-ref-30)。
3. 緊急用アカウントを2つ以上作ります。クラウド専用（`*.onmicrosoft.com`）で、同期とフェデレーションを使わないアカウントにします。認証は、通常の管理者と別の方式の、フィッシングに強い方式（FIDO2 または証明書ベースの認証）にします。PIM では、役割を常に有効な割り当てにします[[31]](#ch65-ref-31)。
4. 緊急用アカウントの運用を決めます。90日ごとに、サインインできることを確かめます。サインインがあったら警報が上がるようにします。使う端末は、PAW のような、決めた安全な端末にします[[31]](#ch65-ref-31)。
5. グループを作ります。PAW の利用者、PAW の管理者、緊急用アカウントのグループと、PAW の端末の動的グループ（AD の `PAW Devices` と区別するため `Entra-PAW-Devices` などとします）です[[10]](#ch65-ref-10)。
6. 条件付きアクセスと PIM の設定を変えられる役割（Conditional Access Administrator、Privileged Role Administrator など）を持つアカウントを、少数にします。これらの役割は管理ポータルへの接続の制御を外せるため、同じく PIM の適格な割り当てにし、PAW から使います[[12]](#ch65-ref-12)。

オンプレミスの緊急用の経路と、クラウドの緊急用の経路は、互いに依存させません[[31]](#ch65-ref-31)。

**戻し方**：誤って作成したアカウントや割り当ては、個別に削除または修正します。アカウントと役割の分離、緊急用アカウントの作成そのものは元に戻しません。

**終わる条件**：

- [ ] 特権ロールを持つアカウントが、すべてクラウド専用のアカウントである。
- [ ] 管理用のアカウントに、常に有効な特権ロールがない（適格な割り当てだけ）。
- [ ] 緊急用アカウントが2つ以上あり、直近90日以内にサインインを確かめてある。

確かめる1行：`Get-MgUser -All -Filter "onPremisesSyncEnabled eq true" -Property UserPrincipalName | Select-Object UserPrincipalName`（同期されたアカウントの一覧。特権ロールの割り当てと突き合わせ、一致するアカウントがないことを見る[[14]](#ch65-ref-14)。[段階9の確認](#ch65-check-s09)）

<a id="ch65-s10-enroll" name="ch65-s10-enroll"></a>

### 2.12 段階10 例2：端末を登録する

**目的**：PAW にする端末を Microsoft Entra 参加にし、Intune の管理下に置きます。条件付きアクセスが、PAW とそれ以外の端末を見分けられるようにします。

**始める条件**：

- 段階9が済んでいる。
- 管理者1人につき1台以上の、Windows の端末がある。端末は、TPM 2.0、UEFI の Secure Boot、BitLocker、仮想化ベースのセキュリティのメモリー整合性、Windows Update によるファームウェアとドライバーの更新に対応している。Microsoft は、この水準を満たさない端末を、特権アクセスに使ってはならないとしています[[28]](#ch65-ref-28)。

**作業**：

1. Microsoft Entra 管理センターの端末の設定で、次の3つを設定します[[10]](#ch65-ref-10)。

   | 設定 | 値 | 意図 |
   |---|---|---|
   | **Users may join devices to Microsoft Entra ID** | **Selected**（PAW の利用者のグループ） | ほかの利用者が PAW を作れないようにする |
   | **Additional local administrators on Microsoft Entra joined devices** | **None** | 参加させた利用者を含め、ローカルの管理者権限を与えない |
   | **Require Multi-Factor Auth to join devices** | **Yes** | 参加の操作を、多要素認証（MFA）で守る |

2. Intune の登録の制限で、Windows のモバイル デバイス管理（MDM）以外の種別と、個人所有の端末を、ブロックします[[10]](#ch65-ref-10)。
3. Autopilot を使う場合は、デプロイ プロファイルで、利用者のアカウントの種類を **Standard** にします。登録の状態のページ（Enrollment Status Page）で、アプリと構成が入るまで、端末を使えないようにします[[28]](#ch65-ref-28)[[10]](#ch65-ref-10)。
4. PAW の目印を付けます。PAW の端末に、条件付きアクセスのデバイスのフィルターで使える属性（`extensionAttribute1` など）を設定します。属性の名前と値は、組織で決めます。Microsoft Learn の例の値は `SAW` です[[32]](#ch65-ref-32)。
5. PAW の端末の動的グループ（`Entra-PAW-Devices`）を、構成プロファイルの割り当て先にします。

デバイスのフィルターが属性を評価できるのは、Intune が管理している端末、準拠している端末、ハイブリッド参加の端末です[[32]](#ch65-ref-32)。

段階9のクラウド専用特権アカウント作成と段階10の PAW 登録の流れを[図65-14](#figure-65-paw-build-example-15)に示します。

<a id="figure-65-paw-build-example-15" name="figure-65-paw-build-example-15"></a>

![図65-14 段階9・段階10：クラウド専用の特権アカウントと PAW の登録](../images/65-paw-build-example-15.png)

**図65-14**　段階9・段階10：クラウド専用の特権アカウントと PAW の登録

[図65-14](#figure-65-paw-build-example-15)のとおり、段階9で特権ロールをクラウド専用の管理用アカウントと緊急用アカウントへ分けて同期アカウントを除外し、段階10で Autopilot から Entra 参加・Intune 登録を経てデバイス属性による PAW の目印を付けます。この登録と目印が端末の動的グループとデバイスのフィルターへつながり、条件付きアクセスの評価基盤になります。

**戻し方**：テナント全体の端末参加設定（**Users may join devices to Microsoft Entra ID** など）や Intune の登録の制限で業務端末の登録が止まった場合は、該当の設定を元の値へ戻します。個別の PAW をやり直す場合は、Intune からワイプまたはリタイアを実行し、Entra ID からデバイス オブジェクトを削除して登録し直します。

**終わる条件**：

- [ ] PAW の端末が Entra 参加で、Intune に登録されている。
- [ ] ローカルの `Administrators` グループに、利用者が入っていない。
- [ ] PAW の端末だけが、PAW の目印を持つ。
- [ ] 個人所有の端末を、Intune に登録できない。

確かめる1行：`dsregcmd /status | Select-String "AzureAdJoined","DeviceId"`（PAW で実行し、`AzureAdJoined : YES` を見る。[段階10の確認](#ch65-check-s10)）

<a id="ch65-s11-harden" name="ch65-s11-harden"></a>

### 2.13 段階11 例2：端末の設定を厳しくする

**目的**：PAW を、管理に使う機能だけを持つ端末にします。管理者権限を与えず、アプリと通信先を制限し、端末の状態を監視します。

**始める条件**：段階10が済み、PAW の端末の動的グループ（`Entra-PAW-Devices`）と、先に1台だけで試すための試験用グループがある。

**作業**：設定は、Intune の構成プロファイルと準拠性ポリシーで、まず試験用の1台のグループへ割り当てて Intune 同期と管理ポータルへの接続が維持されることを確かめてから、PAW の端末の動的グループ（`Entra-PAW-Devices`）へ広げます。

1. アプリの導入を、Intune からだけにします。利用者が自分でアプリを入れられないようにし、管理ポータルに要るブラウザーなど、配るアプリを最小にします[[3]](#ch65-ref-3)。運用や確認で Azure CLI（`az`）や Microsoft Graph PowerShell を PAW 上で使う場合は、配布して許可するアプリの一覧に含めます。メール、一般の Web 閲覧、業務アプリは、別のアカウントと別の端末で使います[[28]](#ch65-ref-28)。
2. アプリの実行を制御します。AppLocker または App Control for Business を、監査してから強制にします。Microsoft の指針の水準の表は、Privileged の水準（PAW）でこの制御を必須にしています[[3]](#ch65-ref-3)。進め方は[第50章 2.5節](50-application-control.md#ch50-audit-to-enforce)にあります。
3. ファイアウォールを設定します。受信は遮断します。送信は、既定を遮断にする設定と同時に、宛先を指定した許可の規則を配ります。許可するのは、DNS、DHCP、時刻の同期、Microsoft Intune と Microsoft Entra ID の管理・認証エンドポイント、管理に要る宛先です（Intune と Entra ID への通信を許可に入れずに既定遮断を適用すると、端末が Intune に届かなくなりポリシーを直せなくなります）。宛先を限らない HTTP と HTTPS の許可は、作りません[[33]](#ch65-ref-33)。試験用の1台で、許可した宛先と Intune 同期に届くことを確かめてから全台へ広げます。
4. ブラウザーで開ける宛先を制限します。展開ガイドの例は、ループバックのプロキシと、許可するドメインの一覧を、構成プロファイルで配ります[[10]](#ch65-ref-10)。
5. 端末を Microsoft Defender for Endpoint に登録し、Intune と連携させます。Intune の準拠性ポリシーで、許容する端末のリスク レベル（マシン リスク スコア）の上限を **Low** に設定し、リスクが上がった端末を非準拠にして管理ポータルへの接続から外します[[10]](#ch65-ref-10)[[33]](#ch65-ref-33)。
6. Intune のセキュリティ ベースライン（Windows）を適用します[[3]](#ch65-ref-3)。BitLocker ですべてのローカルのディスクを暗号化し、Credential Guard を使います。
7. Windows Update のリングを、PAW 専用にします。品質更新と機能更新の延期を3日にし、自動でインストールして再起動させ、利用者による一時停止をブロックし、期限を3日にします[[28]](#ch65-ref-28)。

侵害の疑いがある PAW は、修理せず、Autopilot などでリセットして、プロビジョニングし直します[[28]](#ch65-ref-28)。

**戻し方**：PAW が Intune に届く場合は、問題のある構成プロファイルや準拠性ポリシーの割り当てを解除して端末を同期します（アプリ制御は監査モードへ戻します）。ファイアウォールやアプリ制御の誤設定で PAW が Intune に届かなくなった場合は、該当の構成プロファイルの割り当てを外したうえで、対象端末を Autopilot でリセットしてプロビジョニングし直します。

**終わる条件**：

- [ ] PAW の端末が、Intune の準拠性ポリシーに準拠している。
- [ ] 利用者が、ローカルの管理者に昇格できない。
- [ ] 許可していないアプリが起動しない。
- [ ] 許可していない宛先に、ブラウザーから接続できない。
- [ ] 端末が Microsoft Defender for Endpoint に登録され、リスクが判定されている。

確かめる1行：`Get-NetFirewallProfile -PolicyStore ActiveStore | Select-Object Name,Enabled,DefaultInboundAction,DefaultOutboundAction`（PAW で実行。[段階11の確認](#ch65-check-s11)）

<a id="ch65-s12-ca" name="ch65-s12-ca"></a>

### 2.14 段階12 例2：条件付きアクセスで管理ポータルへの接続を限定する

**目的**：特権ロールを持つ利用者が管理ポータルに入れる条件を、準拠した PAW から、強い認証を満たしたときだけにします。

**始める条件**：

- 段階9から段階11が済み、PAW で管理ポータルにサインインできる。
- 緊急用アカウントのグループがある（段階9）。

**作業**：

1. 次の4つのポリシーを、レポート専用で作ります。対象アプリには、Azure portal・Microsoft Entra 管理センター・Microsoft 365 管理センター・Microsoft Defender ポータルなどをまとめて指定できる **Microsoft 管理ポータル**（Microsoft Admin Portals）を選びます[[34]](#ch65-ref-34)。Azure CLI や Azure PowerShell を含む Azure Resource Manager の操作まで対象に広げる場合は、あわせて **Windows Azure Service Management API** を対象にします（Microsoft Graph PowerShell は対象外です）[[34]](#ch65-ref-34)。

   | ポリシー | 対象 | 条件と制御 |
   |---|---|---|
   | 管理ポータルを準拠した PAW に限る | 特権のディレクトリの役割、および **Microsoft 管理ポータル**（必要に応じて **Windows Azure Service Management API**） | MFA と、準拠した端末を求める（段階11の Intune 準拠性ポリシーで Defender for Endpoint の端末リスク Low を条件に含める）[[33]](#ch65-ref-33) |
   | PAW 以外の端末をブロックする | 同じ利用者とアプリ | デバイスのフィルターで、PAW の目印を持つ端末を除外し、残りをブロックする[[33]](#ch65-ref-33)[[32]](#ch65-ref-32) |
   | フィッシングに強い認証を求める | 同じ利用者 | 認証強度で、FIDO2 などの方式を求める[[33]](#ch65-ref-33) |
   | レガシ認証をブロックする | 管理者 | MFA を避ける経路を残さない[[10]](#ch65-ref-10) |

2. 緊急用アカウントを、サインインをブロックまたは制限するポリシーから除外します。レポート専用のポリシーからは、除外しなくてかまいません[[31]](#ch65-ref-31)。
3. サインインのログで、レポート専用のポリシーの結果を見ます。影響を確かめてから、ポリシーを有効にします。
4. 特権を持たせたカスタムの役割がある場合は、グループを対象にしたポリシーを足します。役割を対象にするポリシーは、組み込みの役割にだけ適用されます。カスタムの役割と、管理単位に範囲を限った割り当てには、適用されません[[35]](#ch65-ref-35)。

端末のリスク判定（Microsoft Defender for Endpoint の端末リスクが Low）は、Intune 準拠性ポリシーで評価し、その結果を条件付きアクセスの「準拠した端末」の条件が使います（[4.14節](#ch65-check-s12)）。

段階11の準拠判定と段階12の条件付きアクセスによる多段制御を[図65-15](#figure-65-paw-build-example-16)に示します。

<a id="figure-65-paw-build-example-16" name="figure-65-paw-build-example-16"></a>

![図65-15 段階11・段階12：準拠判定と条件付きアクセスの多段の制御](../images/65-paw-build-example-16.png)

**図65-15**　段階11・段階12：準拠判定と条件付きアクセスの多段の制御

[図65-15](#figure-65-paw-build-example-16)のとおり、特権ロールで管理ポータルへ到達するには、端末の準拠・PAW の目印・フィッシングに強い認証強度の3段をすべて満たす必要があります。準拠していない端末や準拠済みの一般端末、従来の MFA だけの認証はいずれも3段の制御のどこかで遮断されるため、有効化の前にレポート専用でサインイン ログへの影響を確かめます。

**戻し方**：条件付きアクセスの設定誤りで管理者が入れなくなった場合は、除外してある緊急用アカウントでサインインし、該当のポリシーをレポート専用またはオフへ戻します。

**終わる条件**：

- [ ] 準拠した PAW から、特権ロールの利用者が管理ポータルに入れる。
- [ ] PAW 以外の端末（準拠した一般の端末を含む）から、同じ利用者が管理ポータルに入れない。
- [ ] 緊急用アカウントが、ブロックまたは制限のポリシーから除外され、サインインできる。
- [ ] ポリシーの結果が、サインインのログの条件付きアクセスの欄に残る。

確かめる1行：`Get-MgIdentityConditionalAccessPolicy | Select-Object DisplayName,State`（ポリシーの状態が `enabled` であること。[段階12の確認](#ch65-check-s12)）

<a id="ch65-bastion" name="ch65-bastion"></a>

### 2.15 Bastion の形の全体：構成と、接続を限定する仕組み

[1.1節](#ch65-scope)の Bastion の形（最低限の見本）では、例2の PAW から Azure portal を開き、Azure Bastion を経由して、Azure の仮想ネットワークに置いた管理用サーバーに RDP で入ります。管理用サーバーは、踏み台サーバーの一種です。RSAT を入れ、VPN または ExpressRoute（オンプレミスと Azure を結ぶ専用線のサービス）でつながったオンプレミスの DC を管理します。作る前に、[1.4節](#ch65-cloud-premises)の前提と、[1.4.1小節](#ch65-pretest)の確認を済ませます。

[2.10節](#ch65-ex2-overview)の用語に加えて、この形で新しく使う Azure と Entra の用語は次のとおりです。

| 用語 | 一言の説明 |
|---|---|
| Azure Bastion | Azure portal（ブラウザー）またはコマンド ラインから、Azure の仮想マシンに RDP や SSH で入るためのサービス。仮想マシンに公開 IP アドレスを付けなくてよい[[36]](#ch65-ref-36) |
| SKU | 提供プラン。Bastion には Developer、Basic、Standard、Premium の4つがあり、使える機能が違う（[3.2節](#ch65-bastion-sku)） |
| ネットワーク セキュリティ グループ（NSG） | Azure のサブネットや仮想マシンに付ける、通信の許可と拒否の規則 |
| リソース グループ／サブスクリプション／管理グループ | Azure のリソースを束ねる権限と課金の階層（下からリソース グループ → サブスクリプション → 管理グループ） |
| 認証コンテキスト | 条件付きアクセスのポリシーに結び付ける識別子。PIM の有効化のような操作にこの識別子を求めさせ、準拠した端末や認証強度の条件を課す[[34]](#ch65-ref-34) |

流れは、次のとおりです。

1. PAW に、Entra ID のクラウド専用のアカウントでサインインします。
2. 条件付きアクセスが、Azure portal へのアクセスを評価します（準拠した PAW、MFA）。
3. Bastion で接続するための Azure の役割を、PIM で有効化します。認証コンテキストの条件付きアクセスが、有効化を評価します。
4. Bastion が、管理用サーバーに RDP を中継します。サインインには、AD の Tier 0 のアカウントを使います。
5. 管理用サーバーから、RSAT や RDP で DC を管理します。

Entra ID の制御が守るのは、手順3までです。管理用サーバーの中の操作と、DC に対する認証は、AD の資格情報で行います。

Azure Bastion を使う形の通信経路と各所で働く制御を[図65-16](#figure-65-paw-build-example-05)に示します。

<a id="figure-65-paw-build-example-05" name="figure-65-paw-build-example-05"></a>

![図65-16 Bastion の形の経路と、各所で効く制御](../images/65-paw-build-example-05.png)

**図65-16**　Bastion の形の経路と、各所で効く制御

[図65-16](#figure-65-paw-build-example-05)のように、条件付きアクセスと PIM が守るのは Azure portal と Bastion への接続までであり、管理用サーバーへのサインインから先のオンプレミス DC 管理は AD の認証と NSG・Tier 0 の保護で行います。Intune で構成する PAW（資格情報を入力する端末） から管理用サーバーまでを Tier 0 の範囲として守ります。

**Bastion への接続は、3つの設定を重ねて限定します。**

- Bastion で接続するための役割を、PIM の適格な割り当てにします。要る役割は、対象の仮想マシン、そのネットワーク インターフェイス、Bastion のリソースに対する閲覧者（Reader）です。Bastion が別の仮想ネットワークにあり、ピアリングでつながっている場合は、仮想マシンの仮想ネットワークの閲覧者も要ります[[37]](#ch65-ref-37)[[38]](#ch65-ref-38)。Bastion のセキュリティの指針も、PIM で、時間を限ったアクセスにするよう書いています[[36]](#ch65-ref-36)。
- PIM の有効化に、認証コンテキストを求めます。認証コンテキストを対象にした条件付きアクセスのポリシーで、準拠した端末と、フィッシングに強い認証強度を求めます。役割と認証コンテキストを、同じポリシーの対象にしません。有効化の前は、利用者にまだ役割がなく、ポリシーが適用されないためです。サインインの頻度を「毎回」にすると、有効化のたびに再認証を求めます。再認証の後の10分間は、別の役割の有効化で、再認証を求めません[[12]](#ch65-ref-12)。
- 対象の管理者に、準拠した PAW を求める条件付きアクセスを、直接かけます。PIM の有効化のときに準拠した端末を求めても、有効化の後は、同じアカウントで、別の端末や別のブラウザーから、有効化済みの役割を使えるためです[[12]](#ch65-ref-12)。

適格な割り当ては、管理用サーバーを入れた専用のリソース グループに作ります。Azure portal のアクセス制御（IAM）のページで作れる適格な割り当ては、管理グループ、サブスクリプション、リソース グループの範囲までです。個別のリソースの範囲には作れません[[39]](#ch65-ref-39)。PIM の設定は、役割ごと、リソースごとに行い、上位の範囲から引き継がれません[[12]](#ch65-ref-12)。

**管理用サーバーは、Tier 0 として設定を厳しくします。** AD の Tier 0 のアカウントの資格情報が載るためです。例1の段階を、次のように使います。

| 例1の段階 | 管理用サーバーでの使い方 |
|---|---|
| [段階2](#ch65-s02-device)（参加、Windows LAPS） | AD に参加させ、Tier 0 サーバーの OU（`Tier 0 Servers`、公開リポジトリでは `Tier 0 Member Servers`）に置く。コンピューター アカウントを、認証ポリシーで許可する範囲に入れる |
| [段階3](#ch65-s03-local-admin)（ローカルの管理者） | 同じ。ただし **Remote Desktop Users** は空にせず、Tier 0 の管理者のグループだけを入れる |
| [段階4](#ch65-s04-logon)（ログオン） | Tier 0 以外のアカウントのログオンを拒否する。RDP でのログオンの許可（**Allow log on through Remote Desktop Services**）を、Tier 0 の管理者のグループだけにする |
| [段階5](#ch65-s05-network)（通信） | 受信は、Bastion のサブネットからの RDP だけを許可する。送信は、DC と管理の対象に限る |
| [段階6](#ch65-s06-apps)（アプリ） | 同じ。RSAT だけを置く |
| [段階7](#ch65-s07-credentials)（資格情報） | Credential Guard と Protected Users は同じ。サインインの方式は、段階14で確かめたものを使う |

管理用サーバーは **Remote Desktop Users** の維持や Bastion のサブネットからの受信 RDP 許可など PAW とは要件が異なるため、`T0-PAW-*` の GPO をそのままリンクせず、管理用サーバー用の GPO を別に作成して `Tier 0 Servers`（公開リポジトリでは `Tier 0 Member Servers`）にリンクします。この OU には `T0-PAW-LAPS` もリンクしないため、管理用サーバー用の GPO にも、Windows LAPS の設定（**Configure password backup directory** と **Configure authorized password decryptors**）を入れます。あわせて、段階2で PAW の OU へ設定した Windows LAPS の権限（`Set-LapsADComputerSelfPermission`、`Set-LapsADReadPasswordPermission`、`Set-LapsADResetPasswordPermission`）も、同じ Tier 0 サーバーの OU へ個別に設定します。復号できるのは、指定した復号できる主体（未設定なら `Domain Admins`）だけです。PAW 用 OU と Tier 0 管理用サーバー OU の GPO・LAPS 構成分離を[図65-17](#figure-65-paw-build-example-23)に示します。

<a id="figure-65-paw-build-example-23" name="figure-65-paw-build-example-23"></a>

![図65-17 PAW 用 OU と Tier 0 管理用サーバー OU の GPO・LAPS 分離](../images/65-paw-build-example-23.png)

**図65-17**　PAW 用 OU と Tier 0 管理用サーバー OU の GPO・LAPS 分離

[図65-17](#figure-65-paw-build-example-23)のように、同じ Tier 0 の保護対象でも、すべての受信 RDP を遮断する `OU=Tier 0 PAW Devices` と、`AzureBastionSubnet` からの受信 RDP と Tier 0 の管理者のみの **Remote Desktop Users** を維持する `OU=Tier 0 Servers`（公開リポジトリでは `OU=Tier 0 Member Servers`）とでは、リンクする GPO と Windows LAPS の委任先を分けて管理します。`T0-PAW-*` をリンクしない管理用サーバーの OU では、管理用サーバー用の GPO に Windows LAPS の設定を入れます。RSAT のみのアプリ制限、Credential Guard、Protected Users の適用は両 OU に共通です。

Microsoft Defender for Endpoint で監視し、準拠の状態を条件付きアクセスに返すことも、中継の指針が求めています[[1]](#ch65-ref-1)。

**Azure の側から仮想マシンを操作できる者も、Tier 0 として扱います。** 仮想マシンの拡張機能、実行コマンド（Run Command）、ディスクへのアクセスは、仮想マシンの中の操作に及びます。本書では、これらの権限を持つ者と、サブスクリプション、リソース グループ、仮想マシンの所有者（Owner）と共同作成者（Contributor）を、Tier 0 として扱います。理由は、Tier モデルが、Tier 0 の機器が動く仮想化のホストの管理者を、Tier 0 に含めるためです[[11]](#ch65-ref-11)[[40]](#ch65-ref-40)。管理用サーバーを置くサブスクリプションは、Tier 0 専用にするか、専用のリソース グループに権限を限定します。

<a id="ch65-s13-azure-base" name="ch65-s13-azure-base"></a>

### 2.16 段階13 Bastion の形：Azure の仮想ネットワークと管理用サーバーを用意する

**目的**：公開 IP アドレスも、外からの RDP の受信も持たない管理用サーバーを、Tier 0 専用の場所に置きます。

**始める条件**：

- 例1の PAW から DC に入る経路が使える（[1.4節](#ch65-cloud-premises)）。
- 例2の PAW がある（段階9〜12）。
- オンプレミスと Azure の間に、VPN または ExpressRoute がある。
- 管理用サーバーを置く、専用のサブスクリプションまたはリソース グループを決めてある。
- [1.4.1小節](#ch65-pretest)の確認で、管理用サーバーへのサインインの方式を決めてある。

**作業**：

1. 管理用サーバー用の仮想ネットワークとサブネット、Bastion 用のサブネット（`AzureBastionSubnet`）を作ります。仮想ネットワークの DNS サーバーには、DC を指定します。Bastion の Kerberos を使う場合、Learn の条件では、DC は Bastion と同じ仮想ネットワークにある Azure の仮想マシンです。Bastion と DC の NSG では、ポート 53、88、389、464、636 の受信と送信を許可します[[16]](#ch65-ref-16)。
2. 管理用サーバーの仮想マシンを作ります。公開 IP アドレスは付けません。NSG で、受信の RDP（TCP 3389）を、`AzureBastionSubnet` からだけ許可します[[41]](#ch65-ref-41)。
3. 管理用サーバーを AD に参加させ、Tier 0 サーバーの OU（`Tier 0 Servers`、公開リポジトリでは `Tier 0 Member Servers`）に置いたうえで、[2.15節](#ch65-bastion)の表のとおり管理用サーバー専用の GPO をリンクし、この OU にも Windows LAPS の権限を設定します。あわせて、段階7の `T0-Target-RestrictedAdmin` がこの OU にリンクされていることを確かめます。
4. 管理用サーバーのコンピューター アカウントを、認証ポリシーで許可する範囲に入れます。
5. サブスクリプションとリソース グループの役割の割り当てを棚卸しします。所有者、共同作成者、ユーザー アクセス管理者（User Access Administrator）を、Tier 0 の管理者と同じ水準で審査した人だけにします。

0.0.0.0/0 の既定ルートを ExpressRoute や VPN で広告し、その経路が Bastion の仮想ネットワークに入る構成（強制トンネリング）では、そのままでは Bastion は動きません[[38]](#ch65-ref-38)。BGP の経路の伝播を無効にするなどの回避策もあります[[51]](#ch65-ref-51)。Bastion のサブネットでは、0.0.0.0/0 を Internet 以外へ向けるユーザー定義のルートも使えません[[51]](#ch65-ref-51)。一般のユーザー定義のルートも、Learn の IP ベースの接続の資料は Bastion のサブネットで未対応としています[[50]](#ch65-ref-50)。

**戻し方**：NSG の受信規則や認証ポリシーの許可対象に誤りがある場合は、該当の規則やグループを修正します。構成自体を取り消す場合は、専用のリソース グループ（`rg-t0`）を削除し、認証ポリシーの許可範囲と AD から管理用サーバーのコンピューター オブジェクトを外します。

**終わる条件**：

- [ ] 管理用サーバーに公開 IP アドレスがなく、NSG が `AzureBastionSubnet` 以外からの 3389 を許可していない。
- [ ] 管理用サーバーから DC に、必要なポートで届く。
- [ ] 管理用サーバーを置く場所の所有者、共同作成者、ユーザー アクセス管理者が、Tier 0 の管理者と同じ水準の人だけである。

確かめる1行：`az network nsg rule list --resource-group rg-t0 --nsg-name nsg-t0-mgmt --query "[?destinationPortRange=='3389'].{name:name,src:sourceAddressPrefix,access:access}"`（[段階13の確認](#ch65-check-s13)）

<a id="ch65-s14-bastion" name="ch65-s14-bastion"></a>

### 2.17 段階14 Bastion の形：Bastion を作り、サインインの方式を確かめる

**目的**：要件に合う SKU の Bastion を作り、使うサインインの方式が、実際に成立することを確かめます。

**始める条件**：段階13が済んでいる。画面の録画と、公開 IP アドレスを持たない構成（プライベート専用）が要るかを決めてある（[3.2節](#ch65-bastion-sku)）。

**作業**：

1. 要件に合う SKU で、Bastion を作ります。録画とプライベート専用には、Premium が要ります。プライベート専用は、作るときにしか選べません。
2. 共有リンクを無効にします。無効にできない場合は、作成と削除の権限を、Tier 0 の管理者に限定します。Web クライアントのコピー＆ペーストを無効にします（Standard 以上）。
3. 診断設定で、接続の記録を Log Analytics のワークスペースに送ります。診断設定のカテゴリの名前は `BastionAuditLogs` です。送り先のテーブルの種類は、リソース固有にします。そのときのテーブルの名前は `MicrosoftAzureBastionAuditLogs` です。Azure 診断の種類で送ると、記録は `AzureDiagnostics` に入ります[[42]](#ch65-ref-42)。
4. 管理用サーバーへのサインインを、使う予定の方式で試します。

   | 試す方式 | 見ること |
   |---|---|
   | Protected Users に入れた Tier 0 のアカウントのパスワード | サインインが成立するか。成立したとき、Kerberos と NTLM のどちらが使われたか |
   | スマート カード | Bastion のブラウザーの接続で使えるか |
   | Restricted Admin、Remote Credential Guard | Bastion の接続で使えるか |

   成立した方式だけを使います。接続先に資格情報を渡さない方式が使えない場合、AD の Tier 0 のアカウントの資格情報は、管理用サーバーに渡ります。そのことを前提に、管理用サーバーの設定を厳しくします。

**戻し方**：共有リンク、コピー＆ペースト、診断設定は個別に変更して戻せます。プライベート専用など作成後に変更できない SKU や構成を誤った場合は、Bastion リソースを削除して作り直します。

**終わる条件**：

- [ ] Bastion の SKU が、要件（録画、プライベート専用、ネイティブ クライアント）を満たしている。
- [ ] 試験の接続が、接続の記録に残る。
- [ ] 使うサインインの方式が、実機で成立している。成立していない方式に依存していない。

確かめる1行：`az network bastion show --name bastion-t0 --resource-group rg-t0 --query "{sku:sku.name,scaleUnits:scaleUnits}"`（[段階14の確認](#ch65-check-s14)）

<a id="ch65-s15-pim-ca" name="ch65-s15-pim-ca"></a>

### 2.18 段階15 Bastion の形：PIM と条件付きアクセスで Bastion への接続を限定する

**目的**：Bastion を使えるのを、準拠した PAW から、PIM で有効化した間だけにします。

**始める条件**：段階14が済んでいる。PAW が準拠し、PAW の目印が付いている（段階10、段階11）。緊急用アカウントがある（段階9）。

**作業**：

1. 認証コンテキストを作ります。その認証コンテキストを対象に、準拠した端末と、フィッシングに強い認証強度を求める条件付きアクセスのポリシーを作ります。
2. 管理用サーバーのリソース グループで、[2.15節](#ch65-bastion)の閲覧者の役割を、PIM の適格な割り当てにします。PIM の役割の設定に、認証コンテキストを求める項目（**On activation, require Microsoft Entra Conditional Access authentication context**）があることを確かめ、手順1の認証コンテキストを選びます。あわせて、有効化の最大の時間、理由の入力、承認を設定します。承認を使う場合は、承認者を少なくとも 1 人指定します。承認者の不在に備え、2人以上の指定を勧めます[[12]](#ch65-ref-12)。
3. 「Windows Azure Service Management API」を対象に、閲覧者の役割を適格な割り当てにした管理者について、PAW の目印を持たない端末からのアクセスをブロックするポリシーを作ります。レポート専用で影響を確かめてから、有効にします。緊急用アカウントは除外します。
4. 条件付きアクセスと PIM を変えられる Entra の役割の割り当てを、Tier 0 の管理者と同じ水準で審査した人だけにします。

段階15の PIM 有効化から段階16の DC 操作へ至る手順を[図65-18](#figure-65-paw-build-example-17)に示します。

<a id="figure-65-paw-build-example-17" name="figure-65-paw-build-example-17"></a>

![図65-18 段階15・段階16：PIM の有効化から DC の操作まで](../images/65-paw-build-example-17.png)

**図65-18**　段階15・段階16：PIM の有効化から DC の操作まで

[図65-18](#figure-65-paw-build-example-17)のとおり、PAW でのサインインから管理ポータルの条件付きアクセス、PIM による閲覧者の役割の有効化、Azure Bastion による中継を経て、管理用サーバーとオンプレミスの DC へ到達します。Entra ID の制御が及ぶのは Bastion の中継までであり、管理用サーバーへのサインインから先は AD の Tier 0 資格情報で認証します。

**戻し方**：認証コンテキストや条件付きアクセスの設定誤りで Bastion へ接続できなくなった場合は、緊急用アカウントでサインインし、手順1または手順3の条件付きアクセス ポリシーをレポート専用へ戻すか、PIM の役割設定から認証コンテキストの必須を外します。クラウド側の管理経路自体が使えないときは、例1の PAW からオンプレミスの DC を直接管理します。

**終わる条件**：

- [ ] 有効化していない管理者は、Bastion の接続の画面から、管理用サーバーに接続できない。
- [ ] PAW 以外の端末では、有効化も、有効化済みの役割の利用もできない。
- [ ] 緊急用アカウントが、手順3のポリシーから除外されている。

確かめる1行：`az role assignment list --scope /subscriptions/<id>/resourceGroups/rg-t0 --query "[?roleDefinitionName=='Reader'].principalName"`（有効化の前は、対象の管理者の名前が出ないこと。[段階15の確認](#ch65-check-s15)）

<a id="ch65-s16-e2e" name="ch65-s16-e2e"></a>

### 2.19 段階16 Bastion の形：通しで確かめ、記録と緊急の経路を整える

**目的**：PIM の有効化から DC までを通して動かし、記録が残ることと、クラウドが止まったときの経路が使えることを確かめます。

**始める条件**：段階15が済んでいる。

**作業**：

1. 準拠した PAW で役割を有効化し、Bastion から管理用サーバーに入り、RSAT で DC を操作します。
2. 準拠していない端末で同じ操作を試し、有効化と接続が拒否されることを確かめます。
3. 操作が、次の記録に残ることを確かめます。

   | 記録 | 残るもの |
   |---|---|
   | Bastion の接続の記録 | だれが、どの仮想マシンに、いつ、どこから、どのプロトコルで接続したか |
   | Entra ID のサインイン ログと監査ログ | PIM の有効化、条件付きアクセスの評価 |
   | Azure のアクティビティ ログ、NSG のフロー ログ | 管理の操作、通信の流れ |
   | Bastion の録画（Premium） | セッションの中の画面 |
   | 管理用サーバーと DC のイベント ログ | AD のアカウントでのサインイン、DC に対する操作 |

   セッションの中の操作は、録画を除くと、Bastion の側には残りません。操作の記録は、管理用サーバーと DC のイベント ログで取ります[[36]](#ch65-ref-36)。
4. クラウドを使わずに、例1の PAW から DC に直接入れることを確かめます。

**戻し方**：なし（本段階は通し確認のため設定変更は行いません。確認で問題が見つかった場合は、該当する段階13〜15の戻し方で修正します）。

**終わる条件**：

- [ ] 準拠した PAW からだけ、有効化から DC の管理までが通る。
- [ ] 一連の操作を、サインイン ログ、Bastion の接続の記録、DC のイベント ログで追える。
- [ ] 例1の PAW からの直接の経路が使える。

確かめる1行：`az monitor log-analytics query -w <workspace-id> --analytics-query "MicrosoftAzureBastionAuditLogs | top 5 by TimeGenerated desc | project TimeGenerated,UserName,TargetResourceId,ClientIpAddress"`（[段階16の確認](#ch65-check-s16)）

<a id="ch65-details" name="ch65-details"></a>

## 3. 詳細と備え

<a id="ch65-requirements-crosscheck" name="ch65-requirements-crosscheck"></a>

### 3.1 要件の突き合わせ

[1.2節](#ch65-requirements)の14の要件に、3つの構成を対応させます。「満たす」は、その構成の段階を行えば要件を充足できること、「一部」は、一部の部品だけが要件を充足すること、「足す」は、この章の見本だけでは充足できず、[3.4節](#ch65-additions)の構成が要ることを指します。「対象外」は、その構成には要件の前提がないことを指します。Bastion の形は、PAW の側の要件を例2で満たし、途中の部品とオンプレミスの側の要件を足す作りです。

| 番号 | 要件 | 例1 | 例2 | Bastion の形 |
|---:|---|---|---|---|
| 1 | メール、Web 閲覧、業務アプリを置かない | 満たす：入れない。Edge は規則で止める（[段階6](#ch65-s06-apps)） | 一部：管理ポータルを開くブラウザーが要る。宛先を制限する（[段階11](#ch65-s11-harden)） | 一部：PAW は例2と同じ。管理用サーバーにも置かない |
| 2 | 管理者を標準の利用者として使い、ローカルの管理者権限を与えない | 満たす（[段階3](#ch65-s03-local-admin)）：Tier 0 の管理者のアカウントは標準の利用者。ローカルの管理者権限を持つのは `WLapsAdmin` だけ | 満たす（[段階10](#ch65-s10-enroll)） | 一部：PAW は満たす。管理用サーバーでは、Tier 0 の管理者が RDP で入る |
| 3 | ローカルの特権グループのメンバーを固定する | 満たす（[段階3](#ch65-s03-local-admin)） | 一部：追加のローカルの管理者をなしにする。ほかのグループは足す | 足す：管理用サーバーで例1の段階3を行う |
| 4 | PAW へのログオンと、PAW 以外へのログオンを制限する | 満たす（[段階4](#ch65-s04-logon)） | 一部：管理ポータルへの接続は条件付きアクセスで限定する。AD の層の間の制限は対象外 | 足す：管理用サーバーで、ログオンの拒否と認証ポリシーを使う |
| 5 | 受信を遮断し、インターネットへの送信を遮断する（URL は既定で拒否） | 満たす：送信は DC などに限る（[段階5](#ch65-s05-network)） | 一部：送信は管理の宛先に限る。URL 単位の制限は足す | 一部：管理用サーバーは、Bastion のサブネットからの RDP だけを受ける |
| 6 | アプリの実行を制御する | 一部：AppLocker。STIG は、より強い制御（コード整合性のポリシー）を主題にする[[6]](#ch65-ref-6) | 満たす（[段階11](#ch65-s11-harden)） | 一部：PAW は例2と同じ。管理用サーバーは別に制御する |
| 7 | アプリは管理された経路でだけ導入する | 満たす：ローカルの管理者だけが導入する | 満たす：Intune からだけ導入する | 一部：管理用サーバーの導入の経路を別に決める |
| 8 | ハードウェアで起動と鍵を守る | 満たす（[段階2](#ch65-s02-device)） | 満たす（[段階10](#ch65-s10-enroll)、[段階11](#ch65-s11-harden)） | 一部：PAW は満たす。管理用サーバーは仮想マシンで、Azure の管理者が制御できる |
| 9 | 資格情報を端末と接続先で守る | 満たす（[段階7](#ch65-s07-credentials)） | 一部：Credential Guard を使う。AD の資格情報は扱わない | 足す：接続先に資格情報を渡さない方式が使えるかを確かめる（[段階14](#ch65-s14-bastion)） |
| 10 | 特権アカウントに強い認証（2要素）を使う | 満たす：スマート カード | 満たす：フィッシングに強い認証強度 | 一部：Entra の制御は Bastion に届くまで。管理用サーバーでは AD の資格情報を使う |
| 11 | 構築と更新の元を信頼できるものにする | 満たす：クリーンな媒体と、Tier 0 用の更新サーバー | 満たす：Autopilot と、PAW 専用の更新リング | 一部：管理用サーバーの媒体と更新を別に管理する |
| 12 | PAW のローカルの管理者のアカウントと、AD を管理するアカウントを分け、同じセッションで同時に使わない | 満たす（[段階3](#ch65-s03-local-admin)、[段階8](#ch65-s08-baseline)）：分ける単位はアカウント。人は同じ Tier 0 の管理者で、AD の管理は管理用のアカウント（Tier 0 の管理者のアカウント）、PAW の保守は `WLapsAdmin` にサインインし直して行う | 満たす：クラウド専用の管理用のアカウントと、PIM | 一部：クラウドのアカウントと、AD の Tier 0 のアカウントは別 |
| 13 | DC を管理する PAW は、その用途の専用にする | 満たす | 対象外：DC を管理しない | 足す：この形の PAW は、クラウドの管理と兼ねる。代償は[1.3節](#ch65-choose) |
| 14 | 端末を管理し、状態を確かめ続ける | 足す：GPO で設定するだけでは、準拠の判定がない | 満たす（[段階11](#ch65-s11-harden)、[段階12](#ch65-s12-ca)） | 一部：PAW は満たす。管理用サーバーの監視を足す |

<a id="ch65-bastion-sku" name="ch65-bastion-sku"></a>

### 3.2 Azure Bastion の SKU と機能

この用途にかかわる機能と、要る SKU は、次のとおりです[[43]](#ch65-ref-43)[[44]](#ch65-ref-44)。Developer は、共用の基盤を使う検証向けの SKU なので、この用途では使いません。

| 機能 | 要る SKU と状態 | この用途での扱い |
|---|---|---|
| Azure portal からの RDP の接続 | Basic 以上 | 基本の接続の方法 |
| Kerberos の認証（AD に参加した仮想マシン） | Basic 以上。Azure portal からの接続だけ | 成立する条件が限られる（下の一覧）。[1.4.1小節](#ch65-pretest)で確かめる |
| ネイティブ クライアントでの接続（`az network bastion rdp`） | Standard 以上 | 使うかどうかは、[段階14](#ch65-s14-bastion)の結果で決める |
| 共有リンク | Standard 以上 | Tier 0 の経路では使わない（下の説明） |
| Web クライアントのコピー＆ペーストの無効化 | Standard 以上 | 既定では有効（テキストだけ）。無効にする |
| セッションの録画 | Premium だけ。ネイティブ クライアントでは使えない。Azure portal からの RDP の Entra ID 認証とは、同時に使えない[[45]](#ch65-ref-45) | セッションの中の操作が残るのは、録画だけ。有効にすると、その Bastion を通るすべてのセッションを記録する |
| プライベート専用（公開 IP アドレスなし） | Premium だけ。作るときに決め、後から変えられない[[46]](#ch65-ref-46) | 公開の面を持たない構成にできる |
| RDP の Entra ID 認証 | 2026年12月2日時点でプレビュー（Azure portal からの接続は Basic 以上、ネイティブ クライアントは Standard 以上）[[37]](#ch65-ref-37)[[44]](#ch65-ref-44) | 本番の Tier 0 の経路を、プレビューの機能に依存させるかを判断する。録画とは同時に使えない |

Bastion の Kerberos が成立する条件は、次のとおりです[[16]](#ch65-ref-16)。オンプレミスの DC だけを使う構成は、1つ目の条件を満たしません。

- DC が、Bastion と同じ仮想ネットワークにある、Azure の仮想マシンです。
- 接続先が、オンプレミスから移行した仮想マシンではありません。
- レルムをまたぐ認証ではありません。
- DC が複数あっても、Bastion が使うのは、最初に認識した DC だけです。
- DNS サーバーを変えたときは、Bastion を作り直してください。
- Bastion と DC に付けた NSG で、ポート 53、88、389、464、636 の受信と送信を許可します。
- サインインには、ユーザー プリンシパル名（UPN）を使います。
- 接続先で `Network security: Restrict NTLM: Incoming NTLM traffic` を `Deny all domain accounts` にします。Kerberos を有効にしただけでは、NTLM へのフォールバックは防げません。

共有リンクを使うと、Azure の資格情報を持たない利用者が、仮想マシンのサインインの画面に届きます[[47]](#ch65-ref-47)。本書では、共有リンクを、Azure portal の条件付きアクセスと PIM を通らない経路として扱います。理由は、リンクを使う利用者が、Azure portal にサインインしないためです。

本番環境では、Bastion の構成に、URL の制限、コピー＆ペーストやリダイレクトの禁止、録画、プライベート専用を追加します（[3.4節](#ch65-additions)）。

Azure Bastion の接続方式と SKU ごとの境界を[図65-19](#figure-65-paw-build-example-21)に示します。

<a id="figure-65-paw-build-example-21" name="figure-65-paw-build-example-21"></a>

![図65-19 Azure Bastion の接続方式と SKU 境界](../images/65-paw-build-example-21.png)

**図65-19**　Azure Bastion の接続方式と SKU 境界

[図65-19](#figure-65-paw-build-example-21)のとおり、Azure Bastion は接続方式と保護機能ごとに必要な SKU が異なります。Azure portal からの接続は、Basic 以上で Kerberos に、Premium でセッション録画に対応します。Azure CLI からのネイティブ クライアント接続は Standard 以上が要り、録画は併用できません。共有リンク（Standard 以上）は Tier 0 の経路では使わず、コピー＆ペーストは無効にします（無効化は Standard 以上）。

<a id="ch65-compare" name="ch65-compare"></a>

### 3.3 Azure Bastion 経由でオンプレミス AD を管理するときの責務と境界

Intune で構成する PAW から Azure Bastion を経由してオンプレミスの AD を管理する場合、Tier 0 として増える機器と役割、および記録と制約の境界は次のとおりです。

| 観点 | Bastion の形での構成と責務 |
|---|---|
| 要る部品（クラウド） | Azure のサブスクリプション、仮想ネットワーク、Bastion、管理用サーバーの仮想マシン |
| 要る部品（オンプレミス） | VPN または ExpressRoute の終端。DC は、管理用サーバーからの管理の通信を受ける |
| 要るライセンス（Entra） | Entra ID P1（条件付きアクセス）。P2 または Governance（PIM） |
| 資格情報を入力する場所 | PAW のブラウザー |
| 資格情報が最後に載る場所 | Azure の管理用サーバー |
| Tier 0 として増えるもの（機器） | 管理用サーバー、それを置いたサブスクリプション（および、資格情報を入力する PAW。Intune で構成する） |
| Tier 0 として増えるもの（役割） | Azure の所有者と共同作成者、Bastion と NSG の管理者、条件付きアクセスと PIM と Intune の管理者 |
| 記録が残る場所 | Bastion の接続の記録と録画、Entra ID のログ、Azure のアクティビティ ログ、管理用サーバーと DC のイベント ログ |
| 2026年12月2日時点の状態 | Bastion は一般提供（GA）。RDP の Entra ID 認証はプレビュー |
| 制約 | Kerberos が成立する条件が限られる。オンプレミスから ExpressRoute や VPN で既定ルート（0.0.0.0/0）を広告している構成では、Bastion が動かない |
| 条件付きアクセスや PIM を通らずに届く経路になりうるもの | 共有リンク、閲覧者の役割の常時の割り当て、サブスクリプションの権限 |
| 向く場面 | Azure の仮想ネットワークとオンプレミスの接続がすでにある。操作の録画が要る |

この形を採用するかどうかは、管理用サーバーやサブスクリプション、クラウド側の管理ロールを含めて Tier 0 として増える責務を、自分の組織で守りきれるかで判断します。

Azure Bastion 経由でオンプレミス AD を管理するときの責務と境界を[図65-20](#figure-65-paw-build-example-19)に示します。

<a id="figure-65-paw-build-example-19" name="figure-65-paw-build-example-19"></a>

![図65-20 Azure Bastion 経由でオンプレミス AD を管理するときの責務と境界](../images/65-paw-build-example-19.png)

**図65-20**　Azure Bastion 経由でオンプレミス AD を管理するときの責務と境界

[図65-20](#figure-65-paw-build-example-19)のとおり、Entra ID の条件付きアクセスと PIM が守るのは Azure portal と Bastion への接続までであり、その先の管理用サーバーでは AD の Tier 0 資格情報が使われます。採用するかどうかは、Intune で構成する PAW、クラウド側の管理ロール、Azure サブスクリプション、管理用サーバーまでを含めた Tier 0 の責務を、自組織で守りきれるかで決めてください。クラウドに依存しない緊急の経路として、例1の PAW も残してください。

<a id="ch65-additions" name="ch65-additions"></a>

### 3.4 最低限の見本に足すもの

「根拠・扱い」の列は、Microsoft の資料にある項目か、本書の扱いかを示します。

| 足すもの | 内容 | 根拠・扱い |
|---|---|---|
| PAW から届く先の URL を制限する | PAW から開ける宛先を、管理に要るものだけの許可の一覧にする。例1では、許可の規則を、アドレスとポートの単位まで限定する。例2では、ブラウザーで開ける URL を一覧で限る | 水準の表で、PAW は URL を既定で拒否にする[[3]](#ch65-ref-3) |
| 途中の部品から届く先を制限する | 管理用サーバーの NSG と送信の規則を、DC と管理の対象だけにする | 中継は、セッションの保証を保つか高めることが求められる[[1]](#ch65-ref-1) |
| PAW の上でできる操作を制限する | アプリの実行を、AppLocker から App Control for Business へ強める。GPO で配れる App Control のポリシーは、単一ポリシーの形式だけである[[48]](#ch65-ref-48) | 水準の表で、PAW はアプリの制御が必須[[3]](#ch65-ref-3) |
| 途中の部品の上でできる操作を制限する | Bastion の Web クライアントのコピー＆ペーストを無効にする。ファイルの受け渡しと、接続先へのドライブやクリップボードのリダイレクトを、RDP の設定で止める | コピー＆ペーストの無効化は Bastion の機能[[43]](#ch65-ref-43)。リダイレクトの制限は本書の扱い。理由：持ち込みと持ち出しの経路になるため |
| 管理者の権限を限定する | 与える役割を、作業に要る最小のものにする。常時の割り当てをなくし、PIM で、有効化の時間、承認、理由を設定する | PIM の設定の項目[[12]](#ch65-ref-12) |
| 有効化の後も、準拠した PAW を求める | 準拠した PAW を求める条件付きアクセスを、利用者に直接かける（[2.15節](#ch65-bastion)） | PIM の設定の説明[[12]](#ch65-ref-12) |
| 録画 | 管理用サーバーへの接続の画面を録画する（Bastion の Premium） | Bastion の機能[[45]](#ch65-ref-45) |
| 例1の PAW の状態を確かめ続ける | Microsoft Defender for Endpoint などの監視を足し、設定の状態を定期に点検する | 現行の指針は、PAW の監視を前提にする[[10]](#ch65-ref-10) |
| 端末の構成とトークンの保護 | Autopilot で、出荷時の状態から構成する。トークンを端末に結び付けるトークン保護は、2026年12月2日時点で、ブラウザーからの Azure Resource Manager へのアクセスについてはプレビューである | Entra の資料[[49]](#ch65-ref-49) |
| 保守の経路の分離 | PAW を管理する仕組み（Intune、更新サーバー、監視）を、PAW と同じ水準の管理者と端末で扱う | クリーンソースの原則[[9]](#ch65-ref-9) |
| 監視とログの転送 | サインインのログ、条件付きアクセスの結果、端末の警告を、1か所に集める。転送先と保存の期間は、自分の環境の監視の仕組みに合わせて決める。転送先も、Tier 0 と同じ水準で守る | 本書の扱い。理由：ログを変えられる者は、操作の跡を消せるため |
| 共有リンクを使わない | Bastion の共有リンクを、Tier 0 の経路では作らない。作成と削除の権限も限定する | 本書の扱い（[3.2節](#ch65-bastion-sku)） |
| 緊急用の経路 | クラウドの緊急用アカウントと、例1の PAW からの経路を、定期に確かめる | 緊急用アカウントの資料[[31]](#ch65-ref-31) |

<a id="ch65-mistakes" name="ch65-mistakes"></a>

### 3.5 よくある失敗

| 失敗 | 起きること | 避け方 |
|---|---|---|
| 1台で、日常の作業と管理を兼ねる | メールや Web を開く端末に、特権の資格情報が載る | 管理は PAW だけで行い、日常の作業は、別の端末と別のアカウントで行う[[3]](#ch65-ref-3) |
| 踏み台サーバーだけの設定を厳しくする | 起点の端末が弱ければ、踏み台サーバーの手前で資格情報を奪われる | 起点の PAW と、途中の部品の両方を、同じ水準で保護する[[11]](#ch65-ref-11) |
| PAW の保守を、下の層の道具やアカウントで行う | PAW を管理する道具が侵害されると、PAW も侵害される | PAW を管理する道具を、PAW 以上に信頼できるものにする[[9]](#ch65-ref-9) |
| 送信の遮断を、許可の規則より先に配る | PAW が DC に届かなくなり、直した GPO も反映されない | 規則と既定の動作を、1回の保存で書き込み、リンクを最後にする（[段階5](#ch65-s05-network)） |
| ローカルの管理者でのサインインを用意せずに、メンバーとログオンを固定する | DC に届かないとき、PAW に管理者として入れない | PAW は2台以上を前提にし、ローカルの管理者でサインインできることを先に確かめる（[2.1.1小節](#ch65-multi-paw-breakglass)、[段階2](#ch65-s02-device)） |
| Windows LAPS の読み取りの権限だけを与える | Tier 0 の管理者が、平文のパスワードを得られない | 復号できる主体を、GPO で指定する（[段階2](#ch65-s02-device)） |
| 緊急用の経路を用意しない | オンプレミスの認証ポリシーやスマート カード必須の設定誤り、またはクラウドの条件付きアクセス・PIM・経路の障害で、管理者が全員入れなくなる | オンプレミス AD では管理者を締め出すおそれのあるポリシー（認証ポリシー、スマート カードの必須など）の対象から外した緊急用アカウントを2つ以上用意して厳重に保管・常時監視し（[2.1.1小節](#ch65-multi-paw-breakglass)）、クラウド（Entra ID）では条件付きアクセスから除外したクラウド専用の緊急用アカウントを2つ以上用意して90日ごとに確認し、オンプレミス直接管理用の例1の PAW も残す（[2.11節](#ch65-s09-accounts)）[[31]](#ch65-ref-31) |
| クラウドの機能を使うために、AD の Tier 0 のアカウントを Entra ID に同期する | クラウドの侵害が、AD の Tier 0 のアカウントに届く経路ができる | 特権ロールはクラウド専用のアカウントで使い、AD の特権アカウントは同期しない（[1.4節](#ch65-cloud-premises)）。パスワード複製ポリシーも緩めない（[段階7](#ch65-s07-credentials)） |
| Tier 0 のアカウントの保護を、クラウド経由の経路に合わせて緩める | Protected Users と接続元の端末の制限（認証ポリシーなど）の効果がなくなる | 作る前に、保護をかけた状態でサインインが成立するかを確かめる（[1.4.1小節](#ch65-pretest)） |
| 古い見本を、そのまま取り込む | 今の Windows 11 で確かめていない設定が、PAW に入る | 見本は照らし合わせに使い、設定は自分の環境で確かめてから入れる[[29]](#ch65-ref-29) |
| 条件付きアクセスのポリシーで、自分をロックアウトする | 管理者が全員入れなくなる | レポート専用で影響を見てから有効にし、緊急用アカウントを除外する[[31]](#ch65-ref-31) |

ロックアウトを防ぐための、2台以上の PAW による相互復旧と緊急用アカウントの分離・監視の仕組みを[図65-21](#figure-65-paw-build-example-22)に示します。

<a id="figure-65-paw-build-example-22" name="figure-65-paw-build-example-22"></a>

![図65-21 2台以上の PAW による相互復旧と、緊急用アカウントの分離・監視](../images/65-paw-build-example-22.png)

**図65-21**　2台以上の PAW による相互復旧と、緊急用アカウントの分離・監視

[図65-21](#figure-65-paw-build-example-22)のとおり、1台目の PAW が DC に届かなくなった場合は2台目の PAW から Tier 0 の管理者が LAPS パスワードを読み、コンソールでファイアウォール ポリシーのレジストリ キーを削除して再起動することで復旧します。管理者が全員入れなくなる場合に備えて、緊急用アカウントを専用に2つ以上用意します。このアカウントは `Protected Users` に入れず、管理者を締め出すおそれのあるポリシー（認証ポリシーとサイロ、スマート カードの必須など）の対象から外します。下位の層へのログオン拒否 GPO からは外さず、使用は DC のコンソールに限ります。長いパスワードを2つに分けて金庫に保管するか、スマート カードで厳重に保管し、利用を常に監視して、想定外の利用は侵害とみなして対処します。

<a id="ch65-settings-summary" name="ch65-settings-summary"></a>

### 3.6 設定値・既定値・上限の一覧

| 設定 | 値・状態 | 節 |
|---|---|---|
| Windows LAPS のパスワードの保存先（**Configure password backup directory**） | Active Directory | [2.3節](#ch65-s02-device) |
| Windows LAPS の復号できる主体（`ADPasswordEncryptionPrincipal`） | `AD\Domain Admins`（未設定でも既定は Domain Admins。この例では明示する） | [2.3節](#ch65-s02-device) |
| Windows LAPS の自動アカウント管理 | 既定は無効。有効にしても、作られるアカウントは既定で無効なので、**Enable the managed account** が別に要ります。既定の名前は `WLapsAdmin`。Windows 11 バージョン 24H2 以降 | [2.3節](#ch65-s02-device) |
| Windows LAPS のパスワードを使った後の動作 | 既定では、認証から24時間後にパスワードを変え、サインアウトさせる。すぐに変えるときは、`WLapsAdmin` のセッションで `Reset-LapsPassword`。PAW に入れないときは、別の端末から `Set-LapsADPasswordExpirationTime` で期限を早める | [2.9節](#ch65-s08-baseline) |
| Credential Guard のレジストリの値 | `EnableVirtualizationBasedSecurity` = 1、`RequirePlatformSecurityFeatures` = 1、`LsaCfgFlags` = 2（UEFI ロックなし） | [2.3節](#ch65-s02-device) |
| Credential Guard の既定 | Windows 11 バージョン 22H2 以降は、要件を満たす端末で既定で有効 | [2.3節](#ch65-s02-device) |
| **Configure Automatic Updates** | 4 - Auto download and schedule the install | [2.3節](#ch65-s02-device) |
| WSUS の既定のポート | HTTP 8530、HTTPS 8531 | [2.3節](#ch65-s02-device) |
| **Allow log on locally** | `PAW Users`、Administrators | [2.5節](#ch65-s04-logon) |
| Windows ファイアウォールの既定の動作（例1） | 受信 Block、送信 Block、ローカルの規則の併合なし | [2.6節](#ch65-s05-network) |
| 利用者のプロキシ（例1） | `ProxyEnable` = 1、`ProxyServer` = `127.0.0.1:80` | [2.6節](#ch65-s05-network) |
| AppLocker のイベント | 監査：8003、8006、8021。強制：8004、8007、8022 | [2.7節](#ch65-s06-apps) |
| RDP の資格情報委任の制限（`RestrictedRemoteAdministration` / `RestrictedRemoteAdministrationType`） | 有効（`1`）。`1` = Require Restricted Admin（本章の基本）、`2` = Require Remote Credential Guard、`3` = Restrict Credential Delegation。接続先には `DisableRestrictedAdmin = 0` | [2.8節](#ch65-s07-credentials) |
| スマート カードの必須（**Interactive logon: Require Windows Hello for Business or smart card**） | Enabled。Windows LAPS が管理するローカルのアカウントは対象外 | [2.8節](#ch65-s07-credentials) |
| 標準の利用者の UAC の昇格（**User Account Control: Behavior of the elevation prompt for standard users**、`ConsentPromptBehaviorUser`） | `0`（**Automatically deny elevation requests**。段階7で設定）。Windows の既定は `3`（**Prompt for credentials**）。`WLapsAdmin` の資格情報を昇格の画面に入れる運用を選ぶ場合は `1`（**Prompt for credentials on the secure desktop**） | [2.8節](#ch65-s07-credentials) |
| 緊急用アカウント | 2つ以上。90日ごとに確かめる。PIM では常に有効な割り当て | [2.11節](#ch65-s09-accounts) |
| **Users may join devices to Microsoft Entra ID** | Selected（PAW の利用者のグループ） | [2.12節](#ch65-s10-enroll) |
| **Additional local administrators on Microsoft Entra joined devices** | None | [2.12節](#ch65-s10-enroll) |
| **Require Multi-Factor Auth to join devices** | Yes | [2.12節](#ch65-s10-enroll) |
| PAW の目印 | `extensionAttribute1` など。Microsoft Learn の例の値は `SAW` | [2.12節](#ch65-s10-enroll) |
| Windows Update のリング（例2） | 品質更新と機能更新の延期3日、期限3日、一時停止のブロック | [2.13節](#ch65-s11-harden) |
| 役割を対象にする条件付きアクセスの範囲 | 組み込みの役割だけ | [2.14節](#ch65-s12-ca) |
| PIM の有効化の後の再認証 | 再認証の後の10分間は、別の役割の有効化で求めない | [2.15節](#ch65-bastion) |
| アクセス制御（IAM）のページで作れる適格な割り当ての範囲 | 管理グループ、サブスクリプション、リソース グループ | [2.15節](#ch65-bastion) |
| 管理用サーバーの受信 | `AzureBastionSubnet` からの TCP 3389 だけ | [2.16節](#ch65-s13-azure-base) |
| Bastion の録画とプライベート専用 | Premium だけ | [3.2節](#ch65-bastion-sku) |
| Bastion の共有リンク、ネイティブ クライアント、コピー＆ペーストの無効化 | Standard 以上 | [3.2節](#ch65-bastion-sku) |
| Bastion の RDP の Entra ID 認証 | 2026年12月2日時点でプレビュー | [3.2節](#ch65-bastion-sku) |
| トークン保護（ブラウザーからの Azure Resource Manager） | 2026年12月2日時点でプレビュー | [3.4節](#ch65-additions) |

<a id="ch65-hands-on" name="ch65-hands-on"></a>

## 4. 段階ごとの確認手順

<a id="ch65-ho-tools" name="ch65-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

この章の確認では、オンプレミス側（例1）で PowerShell（`ActiveDirectory`、`GroupPolicy`、`LAPS`、`AppLocker`、`NetSecurity` モジュール）、[グループ ポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）、イベント ビューアー（`eventvwr.msc`）、および `secedit`、`gpresult`、`auditpol`、`mstsc` を使います。クラウド側（例2・Bastion の形）では、Microsoft Graph PowerShell（`Microsoft.Graph.Users`、`Microsoft.Graph.Identity.SignIns`、`Microsoft.Graph.Identity.Governance`）、Azure CLI（`az`）、Microsoft Entra 管理センター、Microsoft Intune 管理センター、Azure portal を使います。

段階4の認証ポリシーを強制にする前（段階1〜8の構築中）は、DC 上の操作を、DC または RSAT を入れた Tier 0 の端末で実行できます。段階8の後に2台以上の PAW をそろえて認証ポリシーを強制にした後は、DC 上で GPO を編集したり確認したりする操作も、PAW から RSAT または Restricted Admin の RDP で実行します。2台目の PAW がない非常時は、緊急用アカウントで DC のコンソールから実行します。

この章のコマンド例で新しく登場するホスト名と役割の対応は次のとおりです（`dc01`、`dc02`、`rodc02`、`srv01`、`client01` などの共通ホストは README の[本書の画面について](../README.md#本書の画面について)と同じです）。

| コマンド例の表記 | 役割 |
|---|---|
| `paw01.ad.example.com` | 例1のオンプレミス Tier 0 の PAW（Windows 11 Enterprise、`Tier 0 PAW Devices` OU） |
| `work01.ad.example.com` | 例1の確認で PAW 以外の一般端末として使うドメイン参加済み端末 |
| `wsus01.ad.example.com` | 例1の PAW が参照する Tier 0 専用の更新サーバー（WSUS、HTTPS 8531） |
| `paw-intune01` | 例2の Intune で構成する PAW（Entra 参加、Intune 準拠、`extensionAttribute1 = SAW`） |
| `mgmt01.ad.example.com` | Bastion の形で Azure 仮想ネットワークに置く Tier 0 管理用サーバー（AD 参加、公開 IP なし） |

この章固有の状態を変える操作と、影響および戻し方は次のとおりです。

| 状態を変える操作（該当節） | 影響すること | 戻し方 |
|---|---|---|
| OU・グループの作成（[4.3節](#ch65-check-s01)） | `Tier Model Administration` 配下に OU・グループが追加される | 試した後は、作ったオブジェクトを削除するか、試した環境を元の状態へ戻します |
| LAPS・BitLocker・更新 GPO のリンクと端末参加（[4.4節](#ch65-check-s02)） | `paw01` に自動管理アカウント（`WLapsAdmin`）が作成され、C ドライブが暗号化される | 試した後に `paw01` をドメインから外し、クリーンな媒体から入れ直します |
| ローカル グループの固定（[4.5節](#ch65-check-s03)） | `paw01` の `Administrators` から `WLapsAdmin` と組み込みの `Administrator` 以外が削除され、他の7グループが空になる | リンクを解除してもメンバーは戻らないため、元のメンバーを明示した GPO を配り直すか、ローカルの管理者でローカル修正します |
| ログオン許可・拒否と認証ポリシー強制（[4.6節](#ch65-check-s04)） | 対象外アカウントの PAW へのログオンと、Tier 0 アカウントの PAW 以外の端末へのログオンが拒否される | ユーザー権利は元の値を設定した GPO で配り直し、`T0-Deny-Tier0-On-Lower` のリンクを外します。認証ポリシーは `-Enforce $false` へ戻します |
| ファイアウォール既定遮断とプロキシ設定（[4.7節](#ch65-check-s05)） | 許可外通信がすべて遮断され、誤設定時は DC から GPO を受け取れなくなる | DC へ届くときは GPO を修正して `gpupdate /force` を実行します。届かないときは2台目の PAW から RSAT で（認証ポリシー強制前は DC 側から、強制後に2台目がない非常時は緊急用アカウントで DC のコンソールから）GPO を修正・保存したうえで、PAW コンソールからローカルの管理者で `HKLM:\SOFTWARE\Policies\Microsoft\WindowsFirewall` を削除し再起動します。プロキシは `ProxyEnable = 0` を配り直します |
| ファイアウォール遮断イベント（5157）の失敗監査の有効化（[4.7節](#ch65-check-s05)） | `paw01` の Security ログに Windows フィルター プラットフォームの接続拒否（イベント 5157）が記録される | 試験前に `auditpol /get /subcategory:"Filtering Platform Connection"` で確認した元の設定へ戻します（既定が `No Auditing` の場合は `auditpol /set /subcategory:"Filtering Platform Connection" /failure:disable`） |
| AppLocker の監査から強制への切り替え（[4.8節](#ch65-check-s06)） | 許可規則にない実行ファイル・Edge・スクリプトがブロックされる | `EnforcementMode` を `AuditOnly` に戻して `gpupdate /force` を実行し、試験用バイナリ（`C:\Users\Public\unapproved\paw-unapproved.exe`）を削除します |
| Restricted Admin 強制、Protected Users 追加、スマート カード必須（[4.9節](#ch65-check-s07)） | 通常 RDP、NTLM 認証、パスワードでのドメイン対話サインインが拒否される | `T0-PAW-Credentials` の設定を無効化して配り直し、`Protected Users` から対象アカウントを外します。PAW 側の `scforceoption` や接続先 DC の `DisableRestrictedAdmin` を変更した場合は元の値へ戻します（`T0-Target-RestrictedAdmin` の `DisableRestrictedAdmin` は Action を **Delete** にして配り直します） |
| ベースライン GPO のリンク（[4.10節](#ch65-check-s08)） | Windows 11 ベースラインの各種設定が `paw01` に適用される | `T0-PAW-Baseline` のリンクを無効化し、残留するユーザー権利・セキュリティ オプションを段階4・7の GPO で再確認します |
| 試験用テナントの条件付きアクセス・Intune・PIM・Azure 構成（[4.11節](#ch65-check-s09)〜[4.18節](#ch65-check-s16)） | 試験用テナントのサインイン制御・端末構成・Azure リソースが変更される | 試験用ポリシーはレポート専用から開始し、試した後に試験用ポリシーとリソース グループ（`rg-t0`）を削除します |

例1の確認で作成・使用する試験用オブジェクトは次のとおりです。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付け方 |
|---|---|---|---|
| `Tier 0 PAW Devices`、`Tier 0 Accounts`、`Tier 0 Groups`、`Tier 0 Servers` | OU | 4.3〜4.10 | 試した後は、作った OU を再帰削除するか試した環境を元の状態へ戻します |
| `PAW Users`、`PAW Devices` | セキュリティ グループ | 4.3〜4.10 | 試した後に削除します |
| `adm-t0-01`、`u-general01`、`svc-pawdomainjoin` | ユーザー アカウント | 4.3〜4.10 | 試した後に削除します（`svc-pawdomainjoin` は参加直後に無効化します） |
| `T0-PAW-LAPS`〜`T0-PAW-Baseline`（9本）、`T0-Deny-Tier0-On-Lower`、`T0-Target-RestrictedAdmin` | GPO | 4.4〜4.10 | リンク解除後に削除します（リンクを外しても値が残る設定は、先に復元用の GPO を配ります） |
| `C:\Users\Public\unapproved\paw-unapproved.exe` | 試験用実行ファイル | 4.8 | 確かめた後に削除します |

例2および Bastion の形の確認で試験用テナントに用意する設定とリソースは次のとおりです。**［テナント全体］** はテナント内のほかの利用者・端末にも影響する設定、**［課金・要ライセンス］** は有料ライセンスまたは Azure の利用料が発生する項目です。

| 分類 | 試験用テナントに作成・用意するもの | 影響と費用の区分 | 用途と確認する節 |
|---|---|---|---|
| ライセンス・セキュリティ基盤 | Microsoft Entra ID P2（PIM）、Microsoft Intune、Microsoft Defender for Endpoint オンボード | ［課金・要ライセンス］ | PIM、端末リスク判定（4.11〜4.18） |
| Entra アカウント・グループ・端末設定 | クラウド専用管理者（`adm-cloud-01`）、緊急用アカウント2つ、動的端末グループ（`Entra-PAW-Devices`）、**Users may join devices** などの端末参加設定 | ［テナント全体］（端末参加設定） | 同期アカウントとの分離、参加制限、PIM 昇格（4.11・4.12・4.17） |
| 条件付きアクセス・認証強度・認証コンテキスト | ポリシー6本（管理ポータル制限、PAW 以外の端末ブロック、フィッシングに強い認証強度、レガシ認証ブロック、PIM 有効化用認証コンテキスト `c1`、Windows Azure Service Management API の PAW 以外の端末ブロック） | ［テナント全体］（有効化時は緊急用アカウントを必ず除外） | PAW 以外の端末の遮断、認証コンテキスト評価（4.14・4.17） |
| Intune 構成・準拠性・登録制限 | 登録制限（BYOD・Windows MDM 以外ブロック）、Autopilot プロファイル（Standard）、構成プロファイル（ファイアウォール・URL プロキシ・AppLocker／App Control・Defender 連携・Windows セキュリティ ベースライン）、準拠性ポリシー、PAW 用更新リング | ［テナント全体］（登録制限） | 端末の準拠判定、アプリ・通信制御（4.12・4.13） |
| PIM 設定 | Entra 管理ロールの適格な割り当て、Azure リソース グループ（`rg-t0`）の `Reader` 適格な割り当て（認証コンテキスト `c1` 必須） | ［テナント全体］（役割設定の変更） | 有効化前の拒否と有効化後の許可（4.11・4.17） |
| Azure リソース | リソース グループ `rg-t0`、VNet・`AzureBastionSubnet`、`nsg-t0-mgmt`、管理用 VM `mgmt01`、VPN、Azure Bastion（`bastion-t0`、Standard または Premium）、Log Analytics ワークスペース | ［課金・要ライセンス］ | Bastion 接続・録画・監査ログ（4.15〜4.18） |

<a id="ch65-check-pre" name="ch65-check-pre"></a>

### 4.2 事前の確認：Tier 0 のアカウントの保護のもとで、クラウド経由のサインインが成立するかを確かめる

Bastion の形を採用する前に、サインインが成立するかを試験環境で確かめます。前提にするのは、[1.4.1小節](#ch65-pretest)の整理にある、ログオン拒否 GPO と `Protected Users`、および接続元の端末の制限（認証ポリシーとサイロ、または Windows ファイアウォールと IPsec）です。RDP の対話ログオン（種類10）ではイベント 4624 の認証パッケージが `Negotiate` になる場合があるため、Kerberos か NTLM かの判定は DC の Security ログ（Kerberos の 4768・4769、NTLM の 4776）と、事前に有効化した認証ポリシー監査ログ（[第64章 2.4節](64-tier-model.md#ch64-stage4-audit)の `AuthenticationPolicyFailures-DomainController`）で確かめます。

```powershell
# DC（dc01）で Tier 0 の管理者として実行する
# 1. 認証ポリシーが監査モード（Enforce = False）であり、監査ログが有効であることを確認する
Get-ADAuthenticationPolicy -Filter * | Select-Object Name, Enforce, UserAllowedToAuthenticateFrom
wevtutil gl 'Microsoft-Windows-Authentication/AuthenticationPolicyFailures-DomainController' | Select-String 'enabled'

# 2. Bastion 経由（mgmt01）で、Protected Users のメンバー（adm-t0-01）の UPN（adm-t0-01@ad.example.com）で
#    サインインを試行した後、DC の Security ログで Kerberos（4768/4769）と NTLM（4776）を確認する
Get-WinEvent -FilterHashtable @{
    LogName = 'Security'; Id = 4768, 4769, 4776; StartTime = (Get-Date).AddMinutes(-15)
} | ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [PSCustomObject]@{ Time=$_.TimeCreated; Id=$_.Id; User=$d['TargetUserName']; Status=$d['Status'] }
} | Where-Object User -like 'adm-t0-01*' | Format-Table -AutoSize

# 3. DC で認証ポリシー監査ログ（イベント 305：監査モードで、強制すると拒否される TGT 要求。強制後に拒否されたときは 105。Message の Device が TGT を求めた端末）を確認する
Get-WinEvent -LogName 'Microsoft-Windows-Authentication/AuthenticationPolicyFailures-DomainController' -MaxEvents 20 |
    Where-Object Id -in 305, 105 | Select-Object TimeCreated, Id, Message
```

Bastion の形で TGT を求める端末は、Learn の資料に記述がありません。管理用サーバー（`mgmt01$`）を認証ポリシーの許可範囲に入れたうえで、UPN でサインインを試し、DC の Security ログで Kerberos（イベント `4768`・`4769`）が使われて NTLM（イベント `4776`）へ落ちないことを確かめます。監査モードの `AuthenticationPolicyFailures-DomainController` ログにイベント `305` が記録されたときは、Device 欄で TGT を求めた端末を確かめ、許可範囲にない端末であれば、その端末を前提に許可範囲と構成を見直します。イベント `4768` の `IpAddress` も、要求元が管理用サーバーか Bastion のサブネットかを見る手がかりです。条件を満たさず成立しない場合は Tier 0 の保護を緩めず、例1の PAW から直接管理する構成を選びます。

<a id="ch65-check-s01" name="ch65-check-s01"></a>

### 4.3 段階1の確認：OU とグループを確かめる

[2.2節](#ch65-s01-places)で作成した OU 構造、`PAW Users` と `PAW Devices` のグループ、および PAW の OU の委任権限を確かめます。第4部の確認で使う試験用アカウント（`adm-t0-01` と `u-general01`）がまだない場合は、ここで作成します。

```powershell
# 0. 第4部で使う試験用の管理用アカウント（adm-t0-01）と一般アカウント（u-general01）を作成する（未作成の場合）
$domain = (Get-ADDomain).DistinguishedName
$acc    = "OU=Tier 0 Accounts,OU=Tier 0,OU=Tier Model Administration,$domain"
New-ADUser -Name 'adm-t0-01' -SamAccountName 'adm-t0-01' -Path $acc `
    -AccountPassword (Read-Host -AsSecureString 'adm-t0-01 のパスワード') -Enabled $true
Add-ADGroupMember -Identity 'PAW Users'     -Members 'adm-t0-01'
Add-ADGroupMember -Identity 'Domain Admins' -Members 'adm-t0-01'   # 第64章の公開リポジトリでは Tier 0 の管理ロール グループ。試験環境の Tier 0 管理権限を付与する
New-ADUser -Name 'u-general01' -SamAccountName 'u-general01' -Path "CN=Users,$domain" `
    -AccountPassword (Read-Host -AsSecureString 'u-general01 のパスワード') -Enabled $true

# 1. Tier 0 の4つの OU（`Tier 0 Servers`。第64章の公開リポジトリでは `Tier 0 Member Servers`）と PAW Devices グループが存在することを確認する
Get-ADOrganizationalUnit -Filter 'Name -like "Tier 0*"' | Select-Object Name, DistinguishedName
Get-ADGroup 'PAW Devices' | Select-Object Name, GroupScope, DistinguishedName

# 2. PAW Users のメンバーを確認する
Get-ADGroupMember 'PAW Users' -Recursive | Select-Object Name, SamAccountName

# 3. Tier 0 PAW Devices OU の ACL で GPO リンク権限とコンピューター作成権限の主体を確認する
$ou = "OU=Tier 0 PAW Devices,OU=Tier 0,OU=Tier Model Administration,$((Get-ADDomain).DistinguishedName)"
(Get-Acl "AD:\$ou").Access |
    Where-Object { $_.ActiveDirectoryRights -match 'WriteProperty|CreateChild|GenericAll' } |
    Select-Object IdentityReference, ActiveDirectoryRights, AccessControlType | Format-Table -AutoSize
```

手順0で試験用の管理用アカウント `adm-t0-01` に試験環境の Tier 0 管理権限（`Domain Admins` または第64章の公開リポジトリの Tier 0 管理ロール グループ）を付与しておくことで、この節の手順1〜3や[4.5節](#ch65-check-s03)・[4.9節](#ch65-check-s07)の DC 管理（Restricted Admin の RDP を含む）が実行できる状態になります。`adm-t0-01` の `Protected Users` への追加とスマート カードの発行は段階7（4.9節の前）で行います。手順2の出力に `adm-t0-01` が含まれることを確かめます。あわせて手順3の[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）の出力で、GPO のリンク権限が Tier 0 の管理者のみ、コンピューター作成権限が Tier 0 の管理者と参加用のアカウント（`svc-pawdomainjoin`）のみであることを確かめます。

<a id="ch65-check-s02" name="ch65-check-s02"></a>

### 4.4 段階2の確認：Windows LAPS の復号、ローカルの管理者でのサインイン、BitLocker の回復情報を確かめる

[2.3節](#ch65-s02-device)の適用後、Tier 0 の管理者（`Domain Admins` のメンバーである `adm-t0-01`）が Windows LAPS のパスワードを復号できること、読み取りと復号のどちらの権限もない `u-general01` は復号できないこと、BitLocker 回復情報が AD に保存されていること、および `WLapsAdmin` で PAW のコンソールへサインインできることを確かめます。復号できるかどうかは、`adm-t0-01` と `u-general01` の結果を比べて判断します。

```powershell
# 1. Tier 0 の管理者（adm-t0-01）のセッションで、別の Tier 0 端末（2台目以降の PAW）から復号できることを確認する
#    （1台目の構築時は、認証ポリシーの強制前なので DC のコンソールで、昇格した PowerShell から実行する）
Get-LapsADPassword -Identity paw01 -AsPlainText |
    Select-Object ComputerName, Account, PasswordUpdateTime, Source

# 2. 読み取りと復号のどちらの権限もない一般のアカウント（u-general01）のセッションで同じコマンドを実行し、何も返らないことを確かめる
Get-LapsADPassword -Identity paw01 -AsPlainText

# 3. DC で paw01 の BitLocker 回復情報オブジェクトと参加用のアカウントの無効化を確認する
$pawDn = (Get-ADComputer paw01).DistinguishedName
Get-ADObject -Filter 'objectClass -eq "msFVE-RecoveryInformation"' -SearchBase $pawDn -Properties whenCreated |
    Select-Object Name, whenCreated
Get-ADUser svc-pawdomainjoin | Select-Object SamAccountName, Enabled

# 4. paw01 で Secure Boot、TPM、Credential Guard、BitLocker、ローカルの管理者（WLapsAdmin）を確認する
Confirm-SecureBootUEFI
(Get-Tpm).TpmReady
(Get-CimInstance -ClassName Win32_DeviceGuard -Namespace root\Microsoft\Windows\DeviceGuard).SecurityServicesRunning
Get-BitLockerVolume -MountPoint C: | Select-Object MountPoint, ProtectionStatus, EncryptionMethod
Get-LocalUser | Select-Object Name, Enabled
```

復号した `WLapsAdmin`（24H2 未満では組み込みの `Administrator`）のパスワードを使い、実際に `paw01` のコンソールからサインインできることを確かめてから段階3へ進みます。`adm-t0-01` と `u-general01` で `Get-LapsADPassword` を実行すると、復号できるのは `adm-t0-01` だけです（[画面65-1](#ch65-screen-verify-75-11)）。

<a id="ch65-check-s03" name="ch65-check-s03"></a>

### 4.5 段階3の確認：PAW の利用者のトークンから Administrators が外れることを確かめる

[2.4節](#ch65-s03-local-admin)の `T0-PAW-LocalGroups` を適用する前後で、次の4点を比較します。`paw01` のローカル特権グループのメンバー、`WLapsAdmin` の有効状態と LAPS のイベント ログ、`PAW Users` メンバー（`adm-t0-01`）のトークン、そして `adm-t0-01`（`Domain Admins`）と `u-general01`（読み取りと復号のどちらの権限もない）の Windows LAPS の復号の可否です。この節で確かめるのは、`adm-t0-01` のトークンから `BUILTIN\Administrators` が外れることです。標準の利用者の昇格の画面での動作は、段階7で設定を入れた後に[4.9節](#ch65-check-s07)で確かめます。比較を明確にするため、適用前に一時的に `PAW Users` を `Administrators` に、`adm-t0-01` を `Backup Operators` と `Network Configuration Operators` に、`Domain Users` を `Remote Desktop Users` に入れた状態から始め、`T0-PAW-LocalGroups` の適用でこれらが一括で削除されることを確かめます。

> [!WARNING]
> `T0-PAW-LocalGroups` をリンクして適用すると、`paw01` の `Administrators` から `WLapsAdmin` と組み込みの `Administrator` 以外のメンバーが削除され、他の7つのローカル特権グループも空になります。事前に Tier 0 の管理者による Windows LAPS の復号と、`WLapsAdmin` でのコンソールからのサインインを確かめてから実行してください。

```powershell
# 0. 前後比較のため、適用前の paw01 の管理者セッションで試験用のメンバーを一時的に追加する
Add-LocalGroupMember -Group 'Administrators'                -Member 'AD\PAW Users'
Add-LocalGroupMember -Group 'Backup Operators'              -Member 'AD\adm-t0-01'
Add-LocalGroupMember -Group 'Network Configuration Operators' -Member 'AD\adm-t0-01'
Add-LocalGroupMember -Group 'Remote Desktop Users'          -Member 'AD\Domain Users'

# 1. paw01 の管理者セッションで OS エディション、ローカル特権グループのメンバー、WLapsAdmin の有効状態を確かめる
(Get-CimInstance Win32_OperatingSystem).Caption
Get-LocalGroupMember -Group Administrators | Format-Table Name, ObjectClass -AutoSize
'Backup Operators', 'Network Configuration Operators', 'Remote Desktop Users' |
    ForEach-Object { $m = (Get-LocalGroupMember -Group $_).Name -join ', '; '{0,-34}{1}' -f $_, $m }
Get-LocalUser WLapsAdmin | Format-Table Name, Enabled -AutoSize

# 2. adm-t0-01 の標準セッションで Administrators SID と整合性レベル、LAPS の復号の可否を確かめる
whoami /groups | findstr /i /c:"S-1-5-32-544" /c:"Mandatory Level"
Get-LapsADPassword -Identity PAW01 | Format-List ComputerName, Account, PasswordUpdateTime, ExpirationTimestamp, DecryptionStatus

# 3. paw01 の管理者セッション（WLapsAdmin）で gpupdate /force を実行して T0-PAW-LocalGroups を適用し、
#    手順 1〜2 を再実行して、LAPS のイベントと adm-t0-01 の取得結果を確かめる
gpupdate /force | Select-String 'Computer Policy'
Get-WinEvent -LogName 'Microsoft-Windows-LAPS/Operational' | Where-Object Id -in 10018, 10020 |
    Select-Object -First 2 | Format-Table TimeCreated, Id, Message -Wrap
# u-general01 のセッションで実行する（Tier 0 の管理者ではなく、パスワードの属性を読む権限もないため、何も返らない）
Get-LapsADPassword -Identity PAW01 | Format-List ComputerName, Account, PasswordUpdateTime, ExpirationTimestamp, DecryptionStatus
```

<a id="ch65-screen-verify-75-11" name="ch65-screen-verify-75-11"></a>

![画面65-1 ローカル グループ固定の前後比較と Windows LAPS の復号の可否](../images/captures/VERIFY-75-11.png)

**画面65-1**　ローカル グループ固定の前後比較と Windows LAPS の復号の可否

[画面65-1](#ch65-screen-verify-75-11)は、`Microsoft Windows 11 Enterprise` の PAW 端末（`PAW01`）上で `T0-PAW-LocalGroups`（Group Policy Preferences の Local Users and Groups でメンバーの全削除と追加を設定）を適用した前後の比較です。手順0で比較用のメンバーを追加した適用前は、`Administrators` に `AD\Domain Admins`、`AD\PAW Users`、無効な組み込みの `PAW01\Administrator`、および Windows LAPS 自動管理アカウントの `PAW01\WLapsAdmin` が含まれ、`Backup Operators` と `Network Configuration Operators` には `AD\adm-t0-01`、`Remote Desktop Users` には `AD\Domain Users` が入っています。この状態で `adm-t0-01` が標準の UAC フィルター済みセッションを開くと、`whoami /groups` に `BUILTIN\Administrators`（`S-1-5-32-544`、`Group used for deny only`）と `Medium Mandatory Level`（`S-1-16-8192`）が表示されます。

`T0-PAW-LocalGroups` を `gpupdate /force` で適用した後は、`Administrators` が無効な組み込みの `PAW01\Administrator` と `PAW01\WLapsAdmin`（Windows LAPS が管理するアカウントなので、全メンバー削除の適用後も残る）の2つに固定され、有効なメンバーは `WLapsAdmin` だけになります。`AD\Domain Admins` と `AD\PAW Users` は削除されます。あわせて `Backup Operators`、`Network Configuration Operators`、`Remote Desktop Users` の3グループは空になります。`Get-LocalUser WLapsAdmin` は `Enabled : True` のままで、`Microsoft-Windows-LAPS/Operational` ログにはイベント 10020（`LAPS successfully updated the local admin account with the new password.`、`Account name: WLapsAdmin`）とイベント 10018（`LAPS successfully updated Active Directory with the new password.`）が記録されています。

適用後に `adm-t0-01` の標準セッションを確認すると、`whoami /groups` から `BUILTIN\Administrators`（`S-1-5-32-544`）自体が消えて `Medium Mandatory Level` のみになります。`Domain Admins` のメンバーである `adm-t0-01` が `Get-LapsADPassword -Identity PAW01` を実行すると、`Account : WLapsAdmin`、`PasswordUpdateTime`、`ExpirationTimestamp`、`DecryptionStatus : Success` が返ります。読み取りと復号のどちらの権限もない `u-general01` では、`Get-LapsADPassword` は何も返しません。Windows LAPS のパスワードを復号できるのは Tier 0 の管理者（`Domain Admins`）だけで、`T0-PAW-LocalGroups` の適用後も PAW の上の `adm-t0-01` は標準の利用者のままです。

ローカル グループの構成を戻す場合は、`T0-PAW-LocalGroups` のリンクを外したうえで、元のメンバーを明示した復元 GPO を適用するか、ローカルの管理者で手動修正します。

<a id="ch65-check-s04" name="ch65-check-s04"></a>

### 4.6 段階4の確認：PAW へのログオンの許可と、一般の端末でのログオンの拒否を確かめる

[2.5節](#ch65-s04-logon)の `T0-PAW-Logon` と PAW 以外の端末側の拒否 GPO（`T0-Deny-Tier0-On-Lower`）を適用する前後で、3つの組み合わせ（`adm-t0-01` の `paw01` への対話ログオン成功、一般の利用者 `u-general01` の `paw01` への対話ログオン拒否、`adm-t0-01` の PAW 以外の一般端末 `work01` への対話ログオン拒否）を比較します。

> [!WARNING]
> `SeInteractiveLogonRight` や `SeDenyInteractiveLogonRight` を誤ったグループへ設定すると、Tier 0 の管理者を含めて対話ログオンできなくなります。適用前に `PAW Users` と `Administrators` が許可側に残っていることを確かめてください。

```powershell
# 1. paw01 で SeInteractiveLogonRight の適用前後を比較する
secedit /export /areas USER_RIGHTS /cfg $env:TEMP\ur.inf | Out-Null
Select-String -Path $env:TEMP\ur.inf -Pattern 'SeInteractiveLogonRight'

# 2. DC で PAW の OU のリンク順と、PAW 以外の端末向けの拒否 GPO（T0-Deny-Tier0-On-Lower）の適用対象を確かめる
$ou = "OU=Tier 0 PAW Devices,OU=Tier 0,OU=Tier Model Administration,$((Get-ADDomain).DistinguishedName)"
(Get-GPInheritance -Target $ou).GpoLinks | Format-Table DisplayName, Enabled, Order -AutoSize
Get-GPPermission -Name 'T0-Deny-Tier0-On-Lower' -All | Format-Table Trustee, Permission -AutoSize

# 3. paw01 のコンソールで adm-t0-01、u-general01 の対話サインイン（LogonType 2）を試行した後、
#    Security ログのイベント 4624 とイベント 4625 を確かめる
Get-WinEvent -FilterHashtable @{ LogName='Security'; Id=4624,4625; StartTime=(Get-Date).AddMinutes(-3) } |
    ForEach-Object {
        $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        [PSCustomObject]@{ Time=$_.TimeCreated.ToString('HH:mm:ss'); Id=$_.Id; Type=$d['LogonType']; User=$d['TargetUserName']; Status=$d['Status']; SubStatus=$d['SubStatus'] }
    } | Where-Object { $_.Type -eq '2' -and $_.User -in 'adm-t0-01','u-general01' } |
    Select-Object -First 4 | Format-Table -AutoSize

# 4. PAW 以外の一般端末（work01）で SeDenyInteractiveLogonRight を確かめ、
#    adm-t0-01 の対話サインインを試行してイベント 4625 を確かめる
secedit /export /areas USER_RIGHTS /cfg $env:TEMP\ur-nonpaw.inf | Out-Null
Select-String -Path $env:TEMP\ur-nonpaw.inf -Pattern 'SeDenyInteractiveLogonRight'
Get-WinEvent -FilterHashtable @{ LogName='Security'; Id=4624,4625; StartTime=(Get-Date).AddMinutes(-3) } |
    ForEach-Object {
        $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        [PSCustomObject]@{ Time=$_.TimeCreated.ToString('HH:mm:ss'); Id=$_.Id; Type=$d['LogonType']; User=$d['TargetUserName']; Status=$d['Status']; SubStatus=$d['SubStatus'] }
    } | Where-Object { $_.Type -eq '2' -and $_.User -eq 'adm-t0-01' } |
    Select-Object -First 2 | Format-Table -AutoSize

# 5. 認証ポリシーとサイロを重ねている場合は、DC 側の認証ポリシー監査・拒否イベント（305/105）も確認する
Get-WinEvent -ComputerName dc01.ad.example.com -LogName 'Microsoft-Windows-Authentication/AuthenticationPolicyFailures-DomainController' -MaxEvents 10 |
    Where-Object Id -in 305, 105 | Select-Object TimeCreated, Id, Message
```

<a id="ch65-screen-verify-64-32" name="ch65-screen-verify-64-32"></a>

![画面65-2 PAW へのログオン限定と PAW 以外の端末での Tier 0 拒否の前後比較](../images/captures/VERIFY-64-32.png)

**画面65-2**　PAW へのログオン限定と PAW 以外の端末での Tier 0 拒否の前後比較

[画面65-2](#ch65-screen-verify-64-32)のとおり、`T0-PAW-Logon` 適用前の Windows 11 の PAW（`PAW01`）では、`SeInteractiveLogonRight` に既定の `Guest`、`Administrators`（`*S-1-5-32-544`）、`Users`（`*S-1-5-32-545`）、`Backup Operators`（`*S-1-5-32-551`）が含まれており、`adm-t0-01` に加えて一般の利用者 `u-general01` の対話ログオン（`LogonType 2`）もイベント 4624 で成功します。`T0-PAW-Logon` の適用後は、`SeInteractiveLogonRight` が `PAW Users` の [SID](../GLOSSARY.md#term-sid)（`*S-1-5-21-…`）と `Administrators`（`*S-1-5-32-544`）だけに限定されます。`adm-t0-01` は引き続きイベント 4624 で成功し、`u-general01` は Security ログにイベント 4625（`LogonType 2`、`Status = 0xc000015b`、`SubStatus = 0x0`、`STATUS_LOGON_TYPE_NOT_GRANTED`）が記録されて拒否されます。PAW 以外の端末（`WORK01`）で `T0-Deny-Tier0-On-Lower` を適用すると、`SeDenyInteractiveLogonRight` に `PAW Users` と、Tier 0 の管理グループの例として `Domain Admins`（RID 512）の SID（`*S-1-5-21-…`）が設定され、`adm-t0-01` の対話ログオンがイベント 4625（`LogonType 2`、`Status = 0xc000015b`、`SubStatus = 0x0`）で拒否されます。この2つの GPO により、PAW では Tier 0 の管理者だけがログオンでき、PAW 以外では Tier 0 の管理者のログオンが拒否される、双方向の制限になることを確かめられます。認証ポリシーとサイロを重ねている環境では、DC の `AuthenticationPolicyFailures-DomainController` ログのイベント 305（監査）またはイベント 105（強制）もあわせて確かめます。

確認後は出力した一時ファイル（`$env:TEMP\ur.inf`、`ur-nonpaw.inf`）を削除します。ユーザー権利を元へ戻す場合は、`T0-PAW-Logon` と `T0-Deny-Tier0-On-Lower` のリンクを外すだけではローカルのセキュリティ データベースに値が残るため、元の SID を設定した復元 GPO を配り直して `gpupdate /force` を実行します。

<a id="ch65-check-s05" name="ch65-check-s05"></a>

### 4.7 段階5の確認：送信と受信の遮断、適用の後のポリシーの更新、DC に届かないときの戻し方を確かめる

[2.6節](#ch65-s05-network)の `T0-PAW-Network` を適用する前後で、ファイアウォール プロファイルの設定、許可先（DC）への接続、許可外宛先への送信遮断とイベント 5157 の記録、他端末から PAW への受信遮断、および適用後の `gpupdate /force` 2回実行を確かめます。Windows の既定では監査のサブカテゴリ `Filtering Platform Connection` が `No Auditing` であり、段階8のベースライン適用前にはイベント 5157 が記録されないため、確認の前に現在の設定を確かめ、無効であれば試験の間だけ失敗監査を有効にします。

> [!WARNING]
> `DefaultOutboundAction = Block` と `AllowLocalFirewallRules = False` を適用すると、許可規則に含まれない宛先への通信はすべて遮断されます。DC の IP アドレスを誤ったまま適用すると PAW が DC に届かなくなるため、試験用の PAW 1台から確かめてください。

```powershell
# 1. paw01 でファイアウォールのプロファイル（適用前は Outbound Allow / LocalRules True、適用後は Block / False）と
#    Filtering Platform Connection の現在の監査設定を確認する
Get-NetFirewallProfile -PolicyStore ActiveStore |
    Format-Table Name, Enabled, DefaultInboundAction, DefaultOutboundAction, AllowLocalFirewallRules -AutoSize
auditpol /get /subcategory:"Filtering Platform Connection"

# 2. paw01 から対象 DC（dc02.ad.example.com の 389/88/445）と、許可外宛先（work01 の 445、外部 1.1.1.1 の 443）への接続を確認する
@(@('dc02.ad.example.com',389),@('dc02.ad.example.com',88),@('dc02.ad.example.com',445),@('work01.ad.example.com',445),@('1.1.1.1',443)) |
    ForEach-Object { Test-NetConnection $_[0] -Port $_[1] -WarningAction SilentlyContinue } |
    Format-Table ComputerName, RemotePort, TcpTestSucceeded -AutoSize

# 3. 失敗監査を有効化したうえで T0-PAW-Network を適用し、gpupdate /force を 2 回実行して手順 1〜2 を再実行し、
#    DHCP 更新と Security ログの送信遮断（イベント 5157）を確認する
auditpol /set /subcategory:"Filtering Platform Connection" /failure:enable
gpupdate /force | Select-String 'Computer Policy'
gpupdate /force | Select-String 'Computer Policy'
ipconfig /renew
$work01Ip = (Resolve-DnsName work01.ad.example.com -Type A).IPAddress
Get-WinEvent -FilterHashtable @{ LogName='Security'; Id=5157; StartTime=(Get-Date).AddMinutes(-2) } -MaxEvents 15 |
    ForEach-Object {
        $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        [PSCustomObject]@{ Time=$_.TimeCreated.ToString('HH:mm:ss'); Id=$_.Id; Dest=$d['DestAddress']; Port=$d['DestPort']; Direction=if($d['Direction'] -eq '%%14593'){'Outbound'}else{$d['Direction']} }
    } | Where-Object { $_.Dest -in $work01Ip,'1.1.1.1' } | Select-Object -First 4 | Format-Table -AutoSize

# 4. 別の端末（work01）から paw01 への受信（SMB 445・WinRM 5985）が適用前後とも遮断されることを確認する
445, 5985 | ForEach-Object { Test-NetConnection paw01.ad.example.com -Port $_ -WarningAction SilentlyContinue } |
    Format-Table ComputerName, RemotePort, TcpTestSucceeded -AutoSize
```

<a id="ch65-screen-verify-64-33" name="ch65-screen-verify-64-33"></a>

![画面65-3 ファイアウォール既定遮断の適用前後における通信成否とイベント 5157 の比較](../images/captures/VERIFY-64-33.png)

**画面65-3**　ファイアウォール既定遮断の適用前後における通信成否とイベント 5157 の比較

[画面65-3](#ch65-screen-verify-64-33)のとおり、`T0-PAW-Network` の適用前は、クリーンな Windows 11 の既定状態で `DefaultInboundAction = Block`、`DefaultOutboundAction = Allow`、`AllowLocalFirewallRules = True` になっています。そのため PAW（`PAW01`）からの送信は DC（`dc02.ad.example.com` の `389`・`88`・`445`）だけでなく許可対象外の一般端末 `work01.ad.example.com`（`445`）へも `True` で通り、ローカルのファイアウォール規則の追加も許される状態です（外部アドレス `1.1.1.1` の `443` は、この確認用のネットワークではインターネットへ出られないため、適用前から `False` です）。

DC、更新サーバー、失効情報の配布元、DHCP だけを許可して既定をすべて遮断する `T0-PAW-Network` を適用し、`Filtering Platform Connection` の失敗監査を有効化すると、`gpupdate /force` が2回とも成功したうえで全プロファイルが `Block / Block / False`（ローカル規則の併合も無効）に切り替わります。送信先では `dc02.ad.example.com` の `389`・`88`・`445` が `True` のまま維持される一方、`work01.ad.example.com`（`445`）は `True` から `False` へ切り替わり、Security ログに Windows フィルター プラットフォーム（WFP）の遮断イベント 5157（`Direction = Outbound`、`work01` のアドレス `10.10.88.30` のポート `445` および `1.1.1.1` のポート `443`、あわせて `Test-NetConnection` の疎通確認に伴うポート `0`）が記録されます。別端末 `WORK01` から `PAW01` への受信（`445`・`5985`）も `False` のまま維持され、ローカル規則による受信ポートの解放も防がれます。

確認後は、試験のために有効化した失敗監査を元の設定へ戻します（既定が `No Auditing` の場合は `auditpol /set /subcategory:"Filtering Platform Connection" /failure:disable`）。

<a id="ch65-check-s05-recovery" name="ch65-check-s05-recovery"></a>

#### 4.7.1 DC に届かなくなったときの復旧を確かめる

誤った DC アドレスを `T0-PAW-Network` に保存して PAW が DC へ届かなくなった状態を再現し、別の Tier 0 端末（2台目の PAW など）からの Windows LAPS 復号とコンソール サインインによる[2.6節](#ch65-s05-network)の復旧手順が成立することを確かめます。

> [!WARNING]
> この確認は意図的に PAW と DC の通信を遮断します。ローカルの管理者のパスワードを2台目の PAW など別の Tier 0 端末から復号できること、および PAW の物理またはハイパーバイザーのコンソールへ接続できることを事前に確かめてください。

```powershell
# 1. DC（認証ポリシー強制後は2台目の PAW から RSAT）で T0-PAW-Network の DC 許可先を誤った IP（例：10.0.99.250）へ一時変更して保存する
$g = Open-NetGPO -PolicyStore 'ad.example.com\T0-PAW-Network'
Set-NetFirewallRule -GPOSession $g -DisplayName 'PAW to DCs and Tier 0 targets' -RemoteAddress 10.0.99.250
Save-NetGPO -GPOSession $g

# 2. paw01 で gpupdate /force を実行し、DC（dc02.ad.example.com の 389/88/445）への通信が遮断されることを確認する
gpupdate /force
389, 88, 445 | ForEach-Object { Test-NetConnection dc02.ad.example.com -Port $_ -WarningAction SilentlyContinue } |
    Format-Table ComputerName, RemotePort, TcpTestSucceeded -AutoSize

# 3. 許可先を正しい DC の IP アドレス（dc02 と rodc02）に戻して保存する（この時点では paw01 に届かない）
$g = Open-NetGPO -PolicyStore 'ad.example.com\T0-PAW-Network'
Set-NetFirewallRule -GPOSession $g -DisplayName 'PAW to DCs and Tier 0 targets' -RemoteAddress '10.10.88.12','10.10.88.15'
Save-NetGPO -GPOSession $g

# 4. 2台目の PAW（まだ2台目がない段階では別の Tier 0 の DC コンソール。下位のサーバーは使わない）で
#    Tier 0 の管理者（adm-t0-01）が PAW01 の LAPS パスワードを読み（DC の上では昇格した PowerShell で実行する）、
#    paw01 のコンソールにローカルの管理者（WLapsAdmin）でサインインして、ポリシーのレジストリ キーを削除し再起動する
Get-LapsADPassword -Identity PAW01 -AsPlainText
# （paw01 のコンソールでローカルの管理者として実行）
Remove-Item 'HKLM:\SOFTWARE\Policies\Microsoft\WindowsFirewall' -Recurse -Force
Restart-Computer -Force

# 5. 再起動後に paw01 で ActiveStore、DC への接続（389/88/445）、および正しい許可先アドレスが取得されていることを確認する
Get-NetFirewallProfile -PolicyStore ActiveStore | Format-Table Name, DefaultInboundAction, DefaultOutboundAction, AllowLocalFirewallRules -AutoSize
389, 88, 445 | ForEach-Object { Test-NetConnection dc02.ad.example.com -Port $_ -WarningAction SilentlyContinue } |
    Format-Table ComputerName, RemotePort, TcpTestSucceeded -AutoSize
Get-NetFirewallRule -PolicyStore ActiveStore -PolicyStoreSourceType GroupPolicy |
    Where-Object DisplayName -eq 'PAW to DCs and Tier 0 targets' |
    Get-NetFirewallAddressFilter | Format-Table RemoteAddress -AutoSize
```

<a id="ch65-screen-verify-64-34" name="ch65-screen-verify-64-34"></a>

![画面65-4 DC に届かなくなった PAW に対する LAPS コンソール サインインと再起動による復旧](../images/captures/VERIFY-64-34.png)

**画面65-4**　DC に届かなくなった PAW に対する LAPS コンソール サインインと再起動による復旧

[画面65-4](#ch65-screen-verify-64-34)のとおり、①誤った DC の IP アドレスを `T0-PAW-Network` に保存して反映すると、`PAW01` で `gpupdate /force` が `Computer policy could not be updated successfully.` で失敗し、`dc02.ad.example.com` への接続確認（`389`・`88`・`445`）はすべて `False` になります。②ここで GPO の許可先を正しい値へ戻したうえで、別の Tier 0 端末（2台目の PAW がない場合は、Tier 0 の DC のコンソールで実行します。下位のサーバーからは実行しません）で Tier 0 の管理者 `ad\adm-t0-01`（`Domain Admins`）が昇格した PowerShell（DC の上では昇格が必要）で `Get-LapsADPassword -Identity PAW01` を実行すると、`Account : WLapsAdmin`、`DecryptionStatus : Success` でパスワードを復号できます。

③復号したパスワードを使って `PAW01` のコンソールに `paw01\wlapsadmin` でサインインし、`Remove-Item 'HKLM:\SOFTWARE\Policies\Microsoft\WindowsFirewall' -Recurse -Force` を実行した直後（再起動前）に確認すると、`dc02.ad.example.com` の `389`・`88`・`445` は依然すべて `False` のままです。Learn の Windows Firewall tools は、レジストリの書き込みや削除を受けて WFP がフィルターを更新すると説明していますが[[52]](#ch65-ref-52)、この確認ではキーを削除しても遮断は解除されませんでした。④続けて `PAW01` を**再起動**すると、起動時に修正済みの `T0-PAW-Network` が DC から取得され、`ActiveStore` の全プロファイルが `Block / Block / False` に戻ったうえで `dc02.ad.example.com` の `389`・`88`・`445` がすべて `True` へ回復します。`PAW to DCs and Tier 0 targets` 規則の `RemoteAddress` にも、修正した許可先 `{10.10.88.12, 10.10.88.15}`（`dc02` と[読み取り専用 DC](../GLOSSARY.md#term-rodc) の `rodc02`）が反映されています。復旧後は、`PAW01` のコンソールの `WLapsAdmin` のセッションで `Reset-LapsPassword` を実行し、使用した LAPS のパスワードを更新します。

確認後に `T0-PAW-Network` を元へ戻す場合は、正しい許可規則を維持したままにするか、リンクを無効にして `gpupdate /force` を実行します。プロキシ設定（段階5手順4）も併用した場合は、`ProxyEnable = 0` を配り直して戻します。

<a id="ch65-check-s06" name="ch65-check-s06"></a>

### 4.8 段階6の確認：許可していないプログラムが、監査で記録され、強制で止まることを確かめる

[2.7節](#ch65-s06-apps)の `T0-PAW-AppControl` を、`AuditOnly`（監査）と `Enabled`（強制、GPO の画面では **Enforce rules**）の2段階で比較します。`PAW Users` のメンバー（`adm-t0-01`）で `paw01` にサインインし、標準の許可済み実行ファイル（`C:\Windows\System32\whoami.exe`）と利用者領域に置いた未許可実行ファイル（`C:\Users\Public\unapproved\paw-unapproved.exe`、既定のパス規則のみを前提とした例）、Microsoft Edge の起動、および Script Rules 強制前後の PowerShell 言語モードを確かめます。

> [!WARNING]
> AppLocker の `Exe` 規則を強制（**Enforce rules**）へ切り替えると、許可規則（`Windows`、`Program Files`、`Administrators` など）に含まれない実行ファイルは即時にブロックされます。必ず監査（`AuditOnly`）で必要な管理ツールが `8002` で許可され、誤検知の `8003` がないことを確認してから切り替えてください。

```powershell
# 1. paw01 で AppIDSvc の稼働状態と AppLocker ポリシーの適用モードを確認する
Get-Service AppIDSvc | Format-Table Name, Status, StartType -AutoSize
([xml](Get-AppLockerPolicy -Effective -Xml)).AppLockerPolicy.RuleCollection | Format-Table Type, EnforcementMode -AutoSize

# 2. 試験用の未許可実行ファイルを配置し、adm-t0-01 で許可済み（whoami.exe）・未許可バイナリ・Edge・言語モードを確認する
New-Item -Path 'C:\Users\Public\unapproved' -ItemType Directory -Force | Out-Null
Copy-Item 'C:\Windows\System32\whoami.exe' 'C:\Users\Public\unapproved\paw-unapproved.exe' -Force
# adm-t0-01 のセッションで次を実行する
# $ExecutionContext.SessionState.LanguageMode
# cmd /c C:\Windows\System32\whoami.exe
# cmd /c C:\Users\Public\unapproved\paw-unapproved.exe
# cmd /c C:\PROGRA~2\Microsoft\Edge\Application\msedge.exe --headless --disable-gpu --dump-dom about:blank 2>&1 | Select-String '<html|blocked'

# 3. EXE and DLL ログから許可（8002）・監査（8003）・ブロック（8004）を集計する
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-AppLocker/EXE and DLL'; Id = 8002, 8003, 8004; StartTime = (Get-Date).AddMinutes(-15) } |
    Where-Object { $_.Message -match 'UNAPPROVED|MSEDGE|WHOAMI' } |
    Group-Object Id, { ($_.Message -split ' was ')[0] } |
    Sort-Object { [int]($_.Name -split ',')[0] } | Format-Table Count, Name -AutoSize

# 4. MSI/Script（8006/8007）やパッケージ アプリ（8021/8022）も有効化している場合はあわせて確認する
'Microsoft-Windows-AppLocker/MSI and Script',
'Microsoft-Windows-AppLocker/Packaged app-Execution' |
    ForEach-Object {
        Get-WinEvent -LogName $_ -MaxEvents 10 -ErrorAction SilentlyContinue |
            Where-Object Id -in 8006, 8007, 8021, 8022 |
            Select-Object LogName, TimeCreated, Id, Message
    } | Format-Table -AutoSize
```

<a id="ch65-screen-verify-75-12" name="ch65-screen-verify-75-12"></a>

![画面65-5 AppLocker の監査（8003）と強制（8004）、および PowerShell 言語モードの変化](../images/captures/VERIFY-75-12.png)

**画面65-5**　AppLocker の監査（8003）と強制（8004）、および PowerShell 言語モードの変化

[画面65-5](#ch65-screen-verify-75-12)のとおり、監査モード（`Exe`・`Script` ともに `AuditOnly`）では `adm-t0-01` の PowerShell は `FullLanguage` のままで、`whoami.exe`、`C:\Users\Public\unapproved\paw-unapproved.exe`、および `msedge.exe`（ヘッドレス実行による HTML 出力）がいずれも実行できます。`Exe` と `Script` を強制モード（`Enabled`、**Enforce rules**）へ切り替えると、`adm-t0-01` の PowerShell は `ConstrainedLanguage` に変わり、`whoami.exe` は引き続き成功する（イベント `8002`）一方、`paw-unapproved.exe` と `msedge.exe`（`%PROGRAMFILES%\MICROSOFT\EDGE\APPLICATION\MSEDGE.EXE` に対する拒否規則）はどちらも `This program is blocked by group policy.` で停止します。管理者セッションで `Microsoft-Windows-AppLocker/EXE and DLL` ログを集計すると、`%SYSTEM32%\WHOAMI.EXE` の許可（`8002`）に加え、`paw-unapproved.exe` と `msedge.exe` が監査時の `8003` と強制時の `8004` の両方で記録されていることを確認できます。`whoami.exe` の複製である `paw-unapproved.exe` が拒否されるのは、既定のパス規則だけで、発行元規則を追加していないためです。

確認後は試験用に作成した未許可バイナリ（`Remove-Item 'C:\Users\Public\unapproved' -Recurse -Force`）を削除します。強制を戻す場合は、`T0-PAW-AppControl` の `EnforcementMode` を `AuditOnly` に戻して `gpupdate /force` を実行します。

<a id="ch65-check-s07" name="ch65-check-s07"></a>

### 4.9 段階7の確認：スマート カードの必須、昇格の画面での動作、RDP の接続先に資格情報が残らないことを確かめる

[2.8節](#ch65-s07-credentials)の `T0-PAW-Credentials` と `T0-Target-RestrictedAdmin`、および `Protected Users` を適用した後、次の点を確かめます。

- PAW 側の Restricted Admin 強制ポリシー
- 接続先 DC の `DisableRestrictedAdmin = 0`
- `Protected Users` のメンバー
- `Win32_DeviceGuard` の Credential Guard 稼働
- `adm-t0-01` による DC への Kerberos チケット取得
- 通常の RDP と Restricted Admin 接続の比較
- スマート カード必須下でのサインインと UAC 昇格の動作

> [!WARNING]
> `Protected Users` への追加と `RestrictedRemoteAdministration` の強制、およびスマート カード必須（`scforceoption`）の適用は、NTLM 認証、通常 RDP、パスワードでのドメイン対話サインインを拒否します。保守用のローカルの管理者（`WLapsAdmin`）でコンソールからサインインできることを事前に確かめてください。

```powershell
# 1. DC で T0-PAW-Credentials の Restricted Admin 強制値、Protected Users、接続先 DC の DisableRestrictedAdmin を確かめる
Get-GPRegistryValue -Name 'T0-PAW-Credentials' -Key 'HKLM\Software\Policies\Microsoft\Windows\CredentialsDelegation' |
    Format-Table ValueName, Value -AutoSize
Get-ADPrincipalGroupMembership adm-t0-01 | Format-Table Name -AutoSize
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' | Format-Table DisableRestrictedAdmin -AutoSize

# 2. paw01（adm-t0-01）で gpupdate /force 後に適用されたレジストリ値、Protected Users、Credential Guard 稼働、DC への Kerberos チケットを確かめる
gpupdate /force
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\CredentialsDelegation' |
    Format-Table RestrictedRemoteAdministration, RestrictedRemoteAdministrationType -AutoSize
Get-ADPrincipalGroupMembership adm-t0-01 | Format-Table Name -AutoSize
Get-CimInstance -ClassName Win32_DeviceGuard -Namespace root\Microsoft\Windows\DeviceGuard |
    Format-Table SecurityServicesRunning -AutoSize
# adm-t0-01 のセッションで対象 DC（dc02.ad.example.com）の IPC$ へ接続し、klist で cifs/dc02 のサービス チケット発行を確かめる
net use \\dc02.ad.example.com\IPC$
klist
net use \\dc02.ad.example.com\IPC$ /delete

# 3. paw01 の対話デスクトップから通常の RDP と Restricted Admin の RDP を比べ、接続先 DC（dc02.ad.example.com）のセッション内で
#    klist（0件）、DisableRestrictedAdmin、およびイベント 4624 を確かめる
# mstsc /v:dc02.ad.example.com                    # Require Restricted Admin により拒否される
# mstsc /restrictedAdmin /v:dc02.ad.example.com   # DisableRestrictedAdmin = 0 設定後に接続成功
# 接続先 DC の Restricted Admin セッション（rdp-tcp）内で次を実行する
whoami; hostname; (quser | Select-String 'adm-t0-01').ToString().Trim()
klist
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' | Format-Table DisableRestrictedAdmin -AutoSize
Get-WinEvent -FilterHashtable @{ LogName='Security'; Id=4624; StartTime=(Get-Date).AddMinutes(-20) } -MaxEvents 20 |
    ForEach-Object {
        $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        [PSCustomObject]@{
            Time            = $_.TimeCreated.ToString('HH:mm:ss')
            User            = $d['TargetUserName']
            Type            = $d['LogonType']
            RestrictedAdmin = switch ($d['RestrictedAdminMode']) { '%%1842' { 'Yes' } '%%1843' { 'No' } default { $d['RestrictedAdminMode'] } }
        }
    } | Where-Object Type -eq '10' | Select-Object -First 3 | Format-Table -AutoSize
```

PAW の OU にリンクした `T0-PAW-Credentials` に `RestrictedRemoteAdministration = 1` と `RestrictedRemoteAdministrationType = 1`（**Require Restricted Admin**。Remote Credential Guard を併用する **Restrict Credential Delegation** の場合は `3`、Remote Credential Guard 必須は `2`）が設定され、`Protected Users` に `adm-t0-01` が含まれていることを、DC で確かめます。接続先側では、`T0-Target-RestrictedAdmin` がリンクされ、接続先 DC で `DisableRestrictedAdmin = 0` が有効になっていることを確かめます。PAW 側でも `gpupdate /force` の後に同じレジストリ値が反映され、`Win32_DeviceGuard` の `SecurityServicesRunning` に `1`（Credential Guard 稼働中）が含まれることを確かめます。`Protected Users` 適用下で Kerberos が使われたこと自体は、`net use` の成否だけではなく `klist` の[サービス チケット](../GLOSSARY.md#term-service-ticket)や DC のイベント 4769 で裏付けます。

<a id="ch65-screen-verify-64-35" name="ch65-screen-verify-64-35"></a>

![画面65-6 Restricted Admin 強制時の通常 RDP 拒否、DisableRestrictedAdmin の有無による接続比較、klist 0件とイベント 4624](../images/captures/VERIFY-64-35.png)

**画面65-6**　Restricted Admin 強制時の通常 RDP 拒否、DisableRestrictedAdmin の有無による接続比較、klist 0件とイベント 4624

[画面65-6](#ch65-screen-verify-64-35)は、`PAW01`（`ad\adm-t0-01`）に **Require Restricted Admin** を配布した状態で、接続先 DC（`dc02.ad.example.com`）への RDP 接続を比べた結果です。①`PAW01` 側で `RestrictedRemoteAdministration = 1`、`RestrictedRemoteAdministrationType = 1` が適用され、`Get-ADPrincipalGroupMembership` で見た `adm-t0-01` の所属に `Domain Admins`、`PAW Users` と並んで `Protected Users` が含まれています。この状態では、通常の `mstsc /v:dc02.ad.example.com` は接続元ポリシーによりサインイン前に拒否されます。②`mstsc /restrictedAdmin /v:dc02.ad.example.com` でも、接続先 DC の `DisableRestrictedAdmin` が未設定（既定）のままだと `Account restrictions are preventing this user from signing in...` で拒否されます。③接続先 DC に `T0-Target-RestrictedAdmin`（`DisableRestrictedAdmin = 0`）を適用した後に `mstsc /restrictedAdmin /v:dc02.ad.example.com` を実行すると接続が成功します。④接続先 DC（`DC02`）のアクティブな Restricted Admin セッション（`rdp-tcp#0`、`ad\adm-t0-01`）内で `klist` を実行すると `Cached Tickets: (0)` となり、再利用可能な Kerberos TGT や資格情報が接続先へ残らないことを確かめられます。あわせて `DisableRestrictedAdmin = 0` と、Security ログのイベント 4624（`User = adm-t0-01`、`Type = 10`、`RestrictedAdmin = Yes`、生の XML 値 `%%1842`）が記録されていることも確認できます。

[画面65-6](#ch65-screen-verify-64-35)で確認した RDP 経路に加え、スマート カードを発行済みの環境では `paw01` の対話デスクトップ上で次の2点を GUI 操作で確認します。

1. **スマート カードの必須とローカルの管理者の除外**：`scforceoption = 1` を適用して再起動した `paw01` で、ドメイン アカウント（`adm-t0-01`）の対話サインインではスマート カードが求められる一方、ローカルの管理者（`WLapsAdmin`）はパスワードでコンソールからサインインできることを確かめます。
2. **UAC の昇格の動作**：`adm-t0-01`（標準の利用者）のセッションから管理者権限を要する操作を開き、昇格の要求が拒否されることを確かめます（`ConsentPromptBehaviorUser` = `0`）。[2.8節](#ch65-s07-credentials)の手順7で資格情報を昇格の画面に入れる運用を選び、`T0-PAW-Credentials` で **Prompt for credentials on the secure desktop**（`1`）を設定している場合は、UAC の昇格画面で `WLapsAdmin` の資格情報プロンプトが表示され、昇格できることを確かめます。段階8の Windows 11 セキュリティ ベースラインは既定でこの項目を `0` に設定するため、段階8の後も、`T0-PAW-Credentials` の値を上位優先度で維持していることを[4.10節](#ch65-check-s08)でも再確認します。

設定を元へ戻す場合は、`T0-PAW-Credentials` の `CredentialsDelegation` 値や `scforceoption` を無効化して配り直し、`Protected Users` から試験アカウントを外します。接続先 DC および Tier 0 サーバーの `T0-Target-RestrictedAdmin`（`DisableRestrictedAdmin`）はリンクを外すだけでは値が残るため、[2.8節](#ch65-s07-credentials)の戻し方のとおり Group Policy Preferences のレジストリ項目の Action を **Delete**（または変更前の値へ **Update**）に変更して配り直し、接続先で `gpupdate /force` を実行してからリンクを外します。

<a id="ch65-check-s08" name="ch65-check-s08"></a>

### 4.10 段階8の確認：ベースラインの優先度と、適用された GPO を確かめる

[2.9節](#ch65-s08-baseline)で `T0-PAW-Baseline` をリンクした後、リンク順序（優先度）と適用結果を確かめ、段階2〜7で設定した値（ログオン権利、ファイアウォール、Credential Guard、スマート カード必須、および UAC の標準の利用者の昇格プロンプト設定）がベースラインに上書きされていないかを確かめます。

```powershell
# 1. DC で Tier 0 PAW Devices OU のリンク順と継承ブロックの状態を確認し、T0-PAW-Baseline が最後（最も低い優先度）であることを確かめる
$ou = "OU=Tier 0 PAW Devices,OU=Tier 0,OU=Tier Model Administration,$((Get-ADDomain).DistinguishedName)"
(Get-GPInheritance -Target $ou).GpoLinks | Select-Object Order, DisplayName, Enabled | Format-Table -AutoSize
(Get-GPInheritance -Target $ou).GpoInheritanceBlocked

# 2. paw01 で適用済み GPO の一覧と HTML レポートを出力し、競合する設定の勝者（Winning GPO）を確認する
gpresult /scope computer /r
gpresult /scope computer /h C:\Users\Public\paw-gpresult.html
```

<a id="ch65-screen-verify-75-13" name="ch65-screen-verify-75-13"></a>

![画面65-7 Tier 0 PAW Devices OU の GPO リンク順序と継承ブロックの確認](../images/captures/VERIFY-75-13.png)

**画面65-7**　Tier 0 PAW Devices OU の GPO リンク順序と継承ブロックの確認

[画面65-7](#ch65-screen-verify-75-13)のとおり、`New-GPLink` を `-Order` なしで段階順に実行すると、`Order 1` の `T0-PAW-LAPS` から `Order 9` の `T0-PAW-Baseline` まで順に末尾へ追加され、`GpoInheritanceBlocked` は `False` になります。前の章の公開リポジトリが作成する `Account Restrictions` が先に順序 1 としてリンクされている環境では、`-Order` を明示しない限り9本の GPO の順序は `2`〜`10` へずれます。いずれの構成でも `T0-PAW-Baseline` が最も低い優先度にあることを確かめたうえで、出力した HTML レポートで `SeInteractiveLogonRight`、ファイアウォールの既定動作、Credential Guard、および UAC（`ConsentPromptBehaviorUser`）のそれぞれにどの GPO（Winning GPO）が適用されているかを点検し、段階2〜7の GPO が上書きされていないことを確かめます。確認後、作成した HTML レポート（`C:\Users\Public\paw-gpresult.html`）は削除します。

<a id="ch65-check-s09" name="ch65-check-s09"></a>

### 4.11 段階9の確認：特権ロールのアカウントがクラウド専用であることを確かめる

[2.11節](#ch65-s09-accounts)の構成後、オンプレミスから同期されたアカウントに特権ロールが付与されていないこと、管理用のアカウントに常時の特権ロール割り当てがないこと、および緊急用アカウント2つがサインインと警報を含めて機能することを、Microsoft Graph PowerShell を導入した管理端末または PAW で確かめます。

```powershell
Connect-MgGraph -Scopes 'User.Read.All', 'RoleManagement.Read.Directory', 'AuditLog.Read.All'

# 1. オンプレミス同期済みアカウントと、有効なディレクトリ ロール割り当ての重複を確認する
$syncedIds = @(Get-MgUser -All -Filter 'onPremisesSyncEnabled eq true' -Property Id, UserPrincipalName)
$activeAssignments = @(Get-MgRoleManagementDirectoryRoleAssignment -All)
$overlap = $activeAssignments | Where-Object { $_.PrincipalId -in $syncedIds.Id }
[PSCustomObject]@{ SyncedUserCount = $syncedIds.Count; ActiveRoleOverlap = $overlap.Count }

# 2. 適格な割り当ての一覧を確認し、通常の管理者が常時有効でないことと、同期済みアカウントへの適格な割り当てがないことを確かめる
$eligible = @(Get-MgRoleManagementDirectoryRoleEligibilityScheduleInstance -All)
$eligible | Select-Object PrincipalId, RoleDefinitionId, StartDateTime, EndDateTime
[PSCustomObject]@{ EligibleCount = $eligible.Count; EligibleRoleOverlap = ($eligible | Where-Object { $_.PrincipalId -in $syncedIds.Id }).Count }

# 3. 緊急用アカウントの直近のサインイン履歴（90日以内の疎通確認と警報の発火元）を確認する
Get-MgAuditLogSignIn -Top 10 -Filter "userPrincipalName eq 'breakglass01@example.onmicrosoft.com'" |
    Select-Object CreatedDateTime, AppDisplayName, Status
```

`ActiveRoleOverlap` と `EligibleRoleOverlap` がどちらも 0件であり、常時有効な割り当てに含まれるのが緊急用アカウントなど設計で認めた最小限だけであること、および緊急用アカウントで試験サインインした際に監視警報が上がることを確かめます。

<a id="ch65-check-s10" name="ch65-check-s10"></a>

### 4.12 段階10の確認：端末の参加の状態と、PAW の目印を確かめる

[2.12節](#ch65-s10-enroll)の登録後、`paw-intune01` が Entra 参加済みで Intune に登録されていること、ローカルの `Administrators` グループに利用者が含まれていないこと、および PAW の端末だけが条件付きアクセス用の目印（例：`extensionAttribute1 = SAW`）を持つことを確かめます。手順2は Microsoft Graph PowerShell を導入した管理端末または PAW で実行します。

```powershell
# 1. paw-intune01 で Entra 参加状態と DeviceId を確かめる
dsregcmd /status | Select-String 'AzureAdJoined', 'DeviceId', 'TenantName'
Get-LocalGroupMember -Group Administrators

# 2. Microsoft Graph で PAW の目印（extensionAttribute1）が付いている端末一覧を確かめる
Connect-MgGraph -Scopes 'Device.Read.All'
Get-MgDevice -All -Property DisplayName, DeviceId, ExtensionAttributes |
    Where-Object { $_.ExtensionAttributes.ExtensionAttribute1 -eq 'SAW' } |
    Select-Object DisplayName, DeviceId
```

あわせて、個人所有の試験端末から Intune への登録を試行し、登録の制限でブロックされることを確かめます。

<a id="ch65-check-s11" name="ch65-check-s11"></a>

### 4.13 段階11の確認：準拠の状態、アプリの制御、通信先の制限を確かめる

[2.13節](#ch65-s11-harden)の構成プロファイルと準拠性ポリシーを割り当てた後、`paw-intune01` が Intune で準拠（Compliant）と判定され、アプリの実行制御・ファイアウォール送信遮断・ブラウザーの URL 制限・Defender for Endpoint 連携が動作していることを確かめます。

```powershell
# 1. paw-intune01 でファイアウォール既定遮断と Defender for Endpoint センサー（Sense）の状態を確かめる
Get-NetFirewallProfile -PolicyStore ActiveStore |
    Select-Object Name, Enabled, DefaultInboundAction, DefaultOutboundAction
Get-Service Sense | Select-Object Name, Status, StartType

# 2. ブラウザーまたはプロキシ経由の HTTP 要求で、許可先の管理ポータルと許可していない外部サイトを比較する
Invoke-WebRequest -Uri 'https://entra.microsoft.com' -UseBasicParsing -MaximumRedirection 0 -ErrorAction SilentlyContinue
Invoke-WebRequest -Uri 'https://example.org' -UseBasicParsing -ErrorAction SilentlyContinue

# 3. アプリ実行制御のイベントを確かめる
#    AppLocker：監査 8003、ブロック 8004
Get-WinEvent -LogName 'Microsoft-Windows-AppLocker/EXE and DLL' -MaxEvents 10 -ErrorAction SilentlyContinue |
    Where-Object Id -in 8003, 8004 | Select-Object TimeCreated, Id, Message
#    App Control for Business：監査 3076、ブロック 3077（CodeIntegrity の Operational ログ）
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-CodeIntegrity/Operational'; Id = 3076, 3077 } -MaxEvents 10 -ErrorAction SilentlyContinue |
    Select-Object TimeCreated, Id, Message
```

App Control for Business のイベントは、監査が 3076、強制が 3077 です[[53]](#ch65-ref-53)。ブラウザー画面でも `https://entra.microsoft.com` は開ける一方、`https://example.org` はループバック プロキシまたはファイアウォールで遮断されることを比較します。あわせて Intune 管理センターのデバイス画面で `paw-intune01` の準拠状態、Defender for Endpoint ポータルで端末のリスク レベルを確かめます。

<a id="ch65-check-s12" name="ch65-check-s12"></a>

### 4.14 段階12の確認：PAW 以外の端末から管理ポータルに入れないことと、端末のリスクの条件の設定の場所を確かめる

[2.14節](#ch65-s12-ca)の条件付きアクセス ポリシーをレポート専用から有効へ切り替えた前後で、準拠した `paw-intune01` からの管理ポータルへのサインイン、PAW の目印を持たない準拠した一般の端末からのサインイン試行、および緊急用アカウントの除外動作を比較します。あわせて、Intune 準拠性ポリシー側の端末リスク条件（Defender for Endpoint のリスク `Low`）と条件付きアクセスの「準拠した端末」条件の連動を確かめます。

```powershell
# Microsoft Graph PowerShell を導入した管理端末または PAW で実行する
# 1. 条件付きアクセス ポリシーの状態が enabled であることを確かめる
Connect-MgGraph -Scopes 'Policy.Read.All', 'AuditLog.Read.All'
Get-MgIdentityConditionalAccessPolicy | Select-Object DisplayName, State

# 2. 直近のサインイン ログから、paw-intune01 と PAW 以外の端末の条件付きアクセス評価結果を比較する
Get-MgAuditLogSignIn -Top 10 -Filter "userPrincipalName eq 'adm-cloud-01@example.onmicrosoft.com'" |
    Select-Object CreatedDateTime, AppDisplayName, ConditionalAccessStatus, @{n='Device';e={$_.DeviceDetail.DisplayName}}
```

同じクラウド専用の管理用アカウント（`adm-cloud-01@example.onmicrosoft.com`）で `paw-intune01` と PAW の目印を持たない準拠した一般端末の双方から Microsoft 管理ポータルへサインインを試行し、Entra 管理センターのサインイン ログ（［条件付きアクセス］タブと［デバイス情報］タブ）および `Get-MgAuditLogSignIn` の結果で、準拠した `paw-intune01` のみが成功し、PAW の目印を持たない端末はデバイスのフィルターによりブロックされることを確かめます。あわせて、Intune 準拠性ポリシーのマシン リスク スコア上限（`Low`）が条件付きアクセスの「準拠した端末」条件と連動すること、および緊急用アカウントがブロックまたは制限ポリシーから除外されてサインインできることを確かめます（有効化の前に必ずレポート専用で影響を確かめます）。

<a id="ch65-check-s13" name="ch65-check-s13"></a>

### 4.15 段階13の確認：管理用サーバーの受信の規則と、役割の割り当てを確かめる

[2.16節](#ch65-s13-azure-base)で作成した管理用サーバー `mgmt01` に公開 IP アドレスがなく、NSG が `AzureBastionSubnet` からの TCP 3389 だけを許可していること、および `rg-t0` の特権ロール割り当てが Tier 0 担当者に限定されていることを、Azure CLI（`az`）を導入した管理端末または PAW で確かめます。

```powershell
# 1. mgmt01 に公開 IP アドレスが付いていないことを確かめる
az vm list-ip-addresses --resource-group rg-t0 --name mgmt01 --output table

# 2. NSG の TCP 3389 受信規則が AzureBastionSubnet からのみ許可であることを確かめる
az network nsg rule list --resource-group rg-t0 --nsg-name nsg-t0-mgmt `
    --query "[?destinationPortRange=='3389'].{name:name,src:sourceAddressPrefix,access:access,dir:direction}" --output table

# 3. rg-t0 の Owner / Contributor / User Access Administrator を棚卸しする
az role assignment list --resource-group rg-t0 `
    --query "[?roleDefinitionName=='Owner' || roleDefinitionName=='Contributor' || roleDefinitionName=='User Access Administrator'].{role:roleDefinitionName,principal:principalName}" --output table
```

あわせて、`AzureBastionSubnet` 以外のサブネットにある試験端末から `mgmt01` の TCP 3389 へ接続を試みて NSG で拒否されること、`mgmt01` が AD の認証ポリシー許可対象グループに入っていること、および `mgmt01` からオンプレミス DC への管理ポート接続を確かめます。

<a id="ch65-check-s14" name="ch65-check-s14"></a>

### 4.16 段階14の確認：Bastion を通したサインインの方式と、接続の記録を確かめる

[2.17節](#ch65-s14-bastion)で作成した `bastion-t0` の SKU・無効化設定・診断設定を Azure CLI で確かめ、実際に使うサインイン方式（Protected Users のパスワード、スマート カード、Restricted Admin または Remote Credential Guard）の成否と監査ログの出力を試験環境で記録します。

```powershell
# 1. Bastion の SKU、Kerberos、共有リンク無効、コピー＆ペースト無効の状態を確かめる
az network bastion show --name bastion-t0 --resource-group rg-t0 `
    --query "{sku:sku.name,kerberos:enableKerberos,shareableLink:enableShareableLink,disableCopyPaste:disableCopyPaste,tunneling:enableTunneling}" --output table

# 2. 診断設定で BastionAuditLogs が Log Analytics へ送信されていることを確かめる
$bastionId = az network bastion show --name bastion-t0 --resource-group rg-t0 --query id -o tsv
az monitor diagnostic-settings list --resource $bastionId --output table

# 3. 試験接続の記録が MicrosoftAzureBastionAuditLogs に出力されたことを確かめる
az monitor log-analytics query -w '<workspace-id>' `
    --analytics-query "MicrosoftAzureBastionAuditLogs | top 5 by TimeGenerated desc | project TimeGenerated, UserName, TargetResourceId, Protocol" `
    --output table
```

UPN で試験接続した後に `dc01` のイベント 4768・4769・4776 および `mgmt01` のイベント 4624 で Kerberos と NTLM のどちらが使われたかを確かめ、成立した方式だけを運用手順に採用します。

<a id="ch65-check-s15" name="ch65-check-s15"></a>

### 4.17 段階15の確認：有効化しないと接続できないことと、PAW 以外の端末で有効化できないことを確かめる

[2.18節](#ch65-s15-pim-ca)の PIM と認証コンテキストを構成した後、有効化前の Bastion 接続試行、PAW 以外の端末からの PIM 有効化試行、および準拠した `paw-intune01` で有効化した直後の接続の3状態を比較します（Azure CLI は導入済みの管理端末または PAW で実行します）。

```powershell
# 1. 有効化前に rg-t0 の Reader 割り当て一覧を確かめる
az role assignment list --scope /subscriptions/<subscription-id>/resourceGroups/rg-t0 `
    --query "[?roleDefinitionName=='Reader'].principalName" --output table

# 2. paw-intune01 で PIM から Reader を有効化した後、同じコマンドを実行して変化を比較する
az role assignment list --scope /subscriptions/<subscription-id>/resourceGroups/rg-t0 `
    --query "[?roleDefinitionName=='Reader'].principalName" --output table
```

PIM 有効化前の状態では `rg-t0` の `Reader` 割り当てに対象の管理者が出ず、Azure portal から `mgmt01` の Bastion 接続画面を開いても権限不足となることを確かめます。次に、認証コンテキスト（`c1`）の条件付きアクセスのポリシーをオンにしたうえで、PAW 以外の端末から PIM で `Reader` の有効化を試み、そのポリシーにより有効化が止まることを Entra ID サインイン ログで確かめます。最後に準拠した `paw-intune01` から PIM で `Reader` を有効化し、`az role assignment list` に対象の管理者が現れて有効期限内だけ Bastion 経由で `mgmt01` に接続できることを確かめます（Azure Bastion と仮想マシンには利用料が発生するため、試験後はリソース グループ `rg-t0` を削除します）。

<a id="ch65-check-s16" name="ch65-check-s16"></a>

### 4.18 段階16の確認：PIM の有効化から DC までの記録と、例1の PAW からの経路を確かめる

[2.19節](#ch65-s16-e2e)の通し確認として、`paw-intune01` での PIM 有効化から `mgmt01` 経由の DC 操作までを実行し、クラウド側とオンプレミス側の記録が時系列で突き合わせられることと、クラウド非依存の例1の PAW（`paw01`）から DC へ直接入れることを確かめます。

```powershell
# Log Analytics から直近の Bastion 接続記録（MicrosoftAzureBastionAuditLogs）を照会する
az monitor log-analytics query -w '<workspace-id>' `
    --analytics-query "MicrosoftAzureBastionAuditLogs | top 5 by TimeGenerated desc | project TimeGenerated, UserName, TargetResourceId, ClientIpAddress, Protocol" `
    --output table
```

取得した時刻と照合し、Entra ID の監査ログ（PIM 有効化）、`mgmt01` のイベント 4624、および `dc01` の管理操作イベントが一貫して追えることを確かめます。続けて、Azure や Entra ID に依存せず `paw01` から `dc01` へ直接接続できることを確かめます。

<a id="ch65-summary" name="ch65-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| PAW は、ふつうの管理用の端末と何が違うか | メール、Web 閲覧、業務アプリを置かず、管理者も標準の利用者として使う、特権アカウント専用の端末です。受信と、インターネットへの送信を遮断し、動かせるアプリを限ります。 | [1.2節](#ch65-requirements) |
| 例1の PAW と例2の PAW を、別の端末にするのはなぜか | DC を管理する PAW は専用にするためと、2つの PAW を制御できる管理者が違うためです。 | [1.3節](#ch65-choose) |
| 送信を遮断する GPO は、どの順で配るか | GPO をリンクせずに作り、許可の規則と既定の動作を1回の保存で書き込み、内容を確かめてから、最後にリンクします。 | [2.6節](#ch65-s05-network) |
| PAW が DC に届かなくなったら、どこから入るか | 2台目の PAW で Tier 0 の管理者が Windows LAPS のパスワードを読み、届かない PAW のコンソールからローカルの管理者でサインインして、ファイアウォールのポリシー レジストリ キーを削除して再起動します。 | [2.1.1小節](#ch65-multi-paw-breakglass)、[2.3節](#ch65-s02-device)、[2.6節](#ch65-s05-network) |
| Tier 0 のアカウントの強い認証に、cloud Kerberos 信頼を使わないのはなぜか | 組み込みの特権グループのメンバーは、既定のパスワード複製ポリシーにより、この方式でオンプレミスの AD にサインインできないためです。スマート カードを使います。 | [2.8節](#ch65-s07-credentials) |
| Intune で構成する PAW からオンプレミスの AD を管理すると、Tier 0 として守る範囲はどう変わるか | 途中の部品（管理用サーバー）、Intune で構成する PAW（資格情報を入力する端末）、条件付きアクセスと PIM の制御を変えられるクラウドの役割と Azure のサブスクリプションが、Tier 0 に加わります。 | [1.3節](#ch65-choose)、[1.4節](#ch65-cloud-premises) |
| Bastion の形を作る前に、何を確かめるか | ログオン拒否 GPO・Protected Users、および接続元の端末の制限（認証ポリシーとサイロ、またはファイアウォールと IPsec）のもとで、管理用サーバーへのサインインが成立するかを試験環境で確かめます。 | [1.4.1小節](#ch65-pretest) |
| この章の見本に、何を足すか | 届く先の URL の制限、PAW と途中の部品の上でできる操作の制限、管理者の権限の限定、監視です。 | [3.4節](#ch65-additions) |

関係する章は次のとおりです。

| 話題 | 章 |
|---|---|
| PAW とクリーンソースの考え方、RDP の接続先に資格情報を渡さない方式、`Protected Users` | [第60章「特権アクセスの保護の仕組み」](60-privileged-access.md#ch60-overview) |
| Windows LAPS | [第61章「Windows LAPS の仕組み」](61-windows-laps.md#ch61-overview) |
| 層の分け方、ログオンの拒否、認証ポリシーとサイロ | [第64章 3.1節](64-tier-model.md#ch64-logon-deny-rights)、[3.2節](64-tier-model.md#ch64-kdc-auth-silos) |
| アプリケーション制御の監査から強制への移行、PowerShell の制約された言語モード | [第50章 2.5節](50-application-control.md#ch50-audit-to-enforce)、[3.4節](50-application-control.md#ch50-script-msi-control) |
| GPO のセキュリティ フィルターとループバック処理 | [第42章 2.3節](42-core-group-policy.md#ch42-security-wmi-filtering)、[2.4節](42-core-group-policy.md#ch42-loopback) |
| Restricted Groups | [第47章 2.6節](47-security-settings.md#ch47-restricted-groups) |
| スマート カードと cloud Kerberos 信頼 | [第59章 2.2節](59-passwordless-public-key-auth.md#ch59-smartcard-requirements)、[2.4節](59-passwordless-public-key-auth.md#ch59-cloud-kerberos-fido2) |
| 緊急用アカウントの監視に使うログオン監査ログ | [第67章 2.3節](67-security-audit-logs.md#ch67-logon-events) |
| パスワード複製ポリシー、ハイブリッドのエンタープライズ アクセス モデル、RaMP | [第73章 2.7節](73-hybrid-identity-entra-connect.md#ch73-kerberos-privileged-scope)、[2.8節](73-hybrid-identity-entra-connect.md#ch73-eam-ramp) |
| 特権グループのログオン先の制限、DC 自体の保護 | [第63章 2.3節](63-ad-hardening.md#ch63-logon-restriction)、[2.6節](63-ad-hardening.md#ch63-dc-protection) |

PAW を整えても、すでにコントロール プレーン（Tier 0）が侵害された後は、稼働中の DC や既存の管理端末をそのまま信頼できません。[第66章「AD 侵害からの回復：攻撃者の追い出しとフォレスト回復」](66-post-compromise-forest-recovery.md#ch66-overview)では、稼働中のディレクトリから攻撃者を計画的に追い出す工程や[フォレスト回復](../GLOSSARY.md#term-forest-recovery)の中で、クリーンな起点となる PAW をどう組み込むかを説明します。

<a id="ch65-references" name="ch65-references"></a>

## 参考資料

- [1] <a id="ch65-ref-1" name="ch65-ref-1"></a>Microsoft Learn、Privileged access: Intermediaries。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-intermediaries
- [2] <a id="ch65-ref-2" name="ch65-ref-2"></a>Microsoft Learn、Privileged access: Security levels。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-security-levels
- [3] <a id="ch65-ref-3" name="ch65-ref-3"></a>Microsoft Learn、Privileged access: Devices。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-devices
- [4] <a id="ch65-ref-4" name="ch65-ref-4"></a>Microsoft Learn、Legacy privileged access guidance（保管用の文書）。https://learn.microsoft.com/en-us/security/privileged-access-workstations/legacy-privileged-access-devices
- [5] <a id="ch65-ref-5" name="ch65-ref-5"></a>NIST、Microsoft Windows Privileged Access Workstation (PAW) STIG（NIST のチェックリスト 833。名称と版の確認に使用）。https://ncp.nist.gov/checklist/833
- [6] <a id="ch65-ref-6" name="ch65-ref-6"></a>Windows PAW STIG V3R3 の規則の一覧（DISA の公式の配布物ではない一覧。要件の主題の確認に使用）。https://cyber.trackr.live/stig/Windows_PAW/3/3
- [7] <a id="ch65-ref-7" name="ch65-ref-7"></a>Microsoft Learn、Remote Credential Guard。https://learn.microsoft.com/en-us/windows/security/identity-protection/remote-credential-guard
- [8] <a id="ch65-ref-8" name="ch65-ref-8"></a>Microsoft Learn、Implementing secure administrative hosts。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/implementing-secure-administrative-hosts
- [9] <a id="ch65-ref-9" name="ch65-ref-9"></a>Microsoft Learn、Privileged access: Success criteria。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-success-criteria
- [10] <a id="ch65-ref-10" name="ch65-ref-10"></a>Microsoft Learn、Privileged access: Deployment。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-deployment
- [11] <a id="ch65-ref-11" name="ch65-ref-11"></a>Microsoft Learn、Tier model for Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/tier-model
- [12] <a id="ch65-ref-12" name="ch65-ref-12"></a>Microsoft Learn、Configure Azure resource role settings in Privileged Identity Management。https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-resource-roles-configure-role-settings
- [13] <a id="ch65-ref-13" name="ch65-ref-13"></a>Microsoft Learn、Protect Microsoft 365 from on-premises attacks。https://learn.microsoft.com/en-us/entra/architecture/protect-m365-from-on-premises-attacks
- [14] <a id="ch65-ref-14" name="ch65-ref-14"></a>Microsoft Learn、Configure Microsoft Entra for Zero Trust: Protect identities and secrets。https://learn.microsoft.com/en-us/entra/fundamentals/zero-trust-protect-identities
- [15] <a id="ch65-ref-15" name="ch65-ref-15"></a>Microsoft Learn、Authentication Policies and Authentication Policy Silos。https://learn.microsoft.com/en-us/windows-server/security/credentials-protection-and-management/authentication-policies-and-authentication-policy-silos
- [16] <a id="ch65-ref-16" name="ch65-ref-16"></a>Microsoft Learn、Configure Bastion for Kerberos authentication。https://learn.microsoft.com/en-us/azure/bastion/kerberos-authentication-portal
- [17] <a id="ch65-ref-17" name="ch65-ref-17"></a>Microsoft Learn、Configure policy settings for Windows LAPS。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-management-policy-settings
- [18] <a id="ch65-ref-18" name="ch65-ref-18"></a>Microsoft Learn、Windows LAPS account management modes。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-concepts-account-management-modes
- [19] <a id="ch65-ref-19" name="ch65-ref-19"></a>Microsoft Learn、Configure Credential Guard。https://learn.microsoft.com/en-us/windows/security/identity-protection/credential-guard/configure
- [20] <a id="ch65-ref-20" name="ch65-ref-20"></a>Microsoft Learn、Credential Guard overview。https://learn.microsoft.com/en-us/windows/security/identity-protection/credential-guard/
- [21] <a id="ch65-ref-21" name="ch65-ref-21"></a>Microsoft Learn、BitLocker FAQ。https://learn.microsoft.com/en-us/windows/security/operating-system-security/data-protection/bitlocker/faq
- [22] <a id="ch65-ref-22" name="ch65-ref-22"></a>Microsoft Learn、Manage Windows Firewall with the command line。https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/configure-with-command-line
- [23] <a id="ch65-ref-23" name="ch65-ref-23"></a>Microsoft Learn、Using Event Viewer with AppLocker。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/applocker/using-event-viewer-with-applocker
- [24] <a id="ch65-ref-24" name="ch65-ref-24"></a>Microsoft Learn、Smart Card Group Policy and Registry Settings。https://learn.microsoft.com/en-us/windows/security/identity-protection/smart-cards/smart-card-group-policy-and-registry-settings
- [25] <a id="ch65-ref-25" name="ch65-ref-25"></a>Microsoft Learn、Key concepts in Windows LAPS。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-concepts-overview
- [26] <a id="ch65-ref-26" name="ch65-ref-26"></a>Microsoft Learn、Cloud Kerberos trust deployment guide。https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/deploy/hybrid-cloud-kerberos-trust
- [27] <a id="ch65-ref-27" name="ch65-ref-27"></a>Microsoft Learn、Security Compliance Toolkit。https://learn.microsoft.com/en-us/windows/security/operating-system-security/device-management/windows-security-configuration-framework/security-compliance-toolkit-10
- [28] <a id="ch65-ref-28" name="ch65-ref-28"></a>Microsoft Learn、Phase 2: Implement privileged access devices。https://learn.microsoft.com/en-us/security/zero-trust/adopt/implement-privileged-access-devices
- [29] <a id="ch65-ref-29" name="ch65-ref-29"></a>GitHub、Azure/securedworkstation（GitHub）。https://github.com/Azure/securedworkstation
- [30] <a id="ch65-ref-30" name="ch65-ref-30"></a>Microsoft Learn、Phase 1: Implement privileged access identity。https://learn.microsoft.com/en-us/security/zero-trust/adopt/implement-privileged-access-identity
- [31] <a id="ch65-ref-31" name="ch65-ref-31"></a>Microsoft Learn、Manage emergency access accounts in Microsoft Entra ID。https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access
- [32] <a id="ch65-ref-32" name="ch65-ref-32"></a>Microsoft Learn、Conditional Access: Filter for devices。https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-condition-filters-for-devices
- [33] <a id="ch65-ref-33" name="ch65-ref-33"></a>Microsoft Learn、Phase 3: Enforce privileged access policies。https://learn.microsoft.com/en-us/security/zero-trust/adopt/implement-privileged-access-enforce
- [34] <a id="ch65-ref-34" name="ch65-ref-34"></a>Microsoft Learn、Conditional Access: Target resources。https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-cloud-apps
- [35] <a id="ch65-ref-35" name="ch65-ref-35"></a>Microsoft Learn、Require phishing-resistant multifactor authentication for administrators。https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-admin-phish-resistant-mfa
- [36] <a id="ch65-ref-36" name="ch65-ref-36"></a>Microsoft Learn、Secure your Azure Bastion deployment。https://learn.microsoft.com/en-us/azure/bastion/secure-bastion
- [37] <a id="ch65-ref-37" name="ch65-ref-37"></a>Microsoft Learn、Configure Microsoft Entra ID authentication for Azure Bastion。https://learn.microsoft.com/en-us/azure/bastion/bastion-entra-id-authentication
- [38] <a id="ch65-ref-38" name="ch65-ref-38"></a>Microsoft Learn、Azure Bastion FAQ。https://learn.microsoft.com/en-us/azure/bastion/bastion-faq
- [39] <a id="ch65-ref-39" name="ch65-ref-39"></a>Microsoft Learn、Eligible and time-bound role assignments in Azure RBAC。https://learn.microsoft.com/en-us/azure/role-based-access-control/pim-integration
- [40] <a id="ch65-ref-40" name="ch65-ref-40"></a>Microsoft Learn、Virtualizing domain controllers with Hyper-V。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/virtual-dc/virtualized-domain-controllers-hyper-v
- [41] <a id="ch65-ref-41" name="ch65-ref-41"></a>Microsoft Learn、Configure NSG rules for Azure Bastion。https://learn.microsoft.com/en-us/azure/bastion/bastion-nsg
- [42] <a id="ch65-ref-42" name="ch65-ref-42"></a>Microsoft Learn、Azure Bastion monitoring data reference。https://learn.microsoft.com/en-us/azure/bastion/monitor-bastion-reference
- [43] <a id="ch65-ref-43" name="ch65-ref-43"></a>Microsoft Learn、Choose the right Azure Bastion SKU。https://learn.microsoft.com/en-us/azure/bastion/bastion-sku-comparison
- [44] <a id="ch65-ref-44" name="ch65-ref-44"></a>Microsoft Learn、Create an RDP connection to a Windows VM using Azure Bastion。https://learn.microsoft.com/en-us/azure/bastion/bastion-connect-vm-rdp-windows
- [45] <a id="ch65-ref-45" name="ch65-ref-45"></a>Microsoft Learn、Configure Bastion session recording。https://learn.microsoft.com/en-us/azure/bastion/session-recording
- [46] <a id="ch65-ref-46" name="ch65-ref-46"></a>Microsoft Learn、Deploy Bastion as private-only。https://learn.microsoft.com/en-us/azure/bastion/private-only-deployment
- [47] <a id="ch65-ref-47" name="ch65-ref-47"></a>Microsoft Learn、Create a shareable link for Bastion。https://learn.microsoft.com/en-us/azure/bastion/shareable-link
- [48] <a id="ch65-ref-48" name="ch65-ref-48"></a>Microsoft Learn、Deploy App Control policies using Group Policy。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/deployment/deploy-appcontrol-policies-using-group-policy
- [49] <a id="ch65-ref-49" name="ch65-ref-49"></a>Microsoft Learn、Conditional Access: Token Protection。https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-token-protection
- [50] <a id="ch65-ref-50" name="ch65-ref-50"></a>Microsoft Learn、About Azure Bastion IP-based connection。https://learn.microsoft.com/en-us/azure/bastion/connect-ip-address
- [51] <a id="ch65-ref-51" name="ch65-ref-51"></a>Microsoft Learn、Troubleshoot Azure Bastion connection failures caused by routing and forced tunneling。https://learn.microsoft.com/en-us/troubleshoot/azure/bastion/troubleshoot-connection-fails-routing-forced-tunneling
- [52] <a id="ch65-ref-52" name="ch65-ref-52"></a>Microsoft Learn、Windows Firewall tools。https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/tools
- [53] <a id="ch65-ref-53" name="ch65-ref-53"></a>Microsoft Learn、Understanding App Control events。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/operations/event-id-explanations

[前の章：第64章](64-tier-model.md)｜[目次](../README.md#章一覧)｜[次の章：第66章](66-post-compromise-forest-recovery.md)
