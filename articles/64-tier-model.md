# Active Directory Tier モデルの設計と導入

<!-- chapter-format: playbook -->

[前の章：第63章](63-ad-hardening.md)｜[目次](../README.md#章一覧)｜[次の章：第65章](65-paw-build-example.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-02**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）およびドメイン参加済みの Windows Server 2016／2019／2022／2025、Windows 11 クライアントです。公開リポジトリ `ActiveDirectoryTierModel` の説明は v2.1.0（2026年9月8日）時点の構成を対象とします[[1]](#ch64-ref-1)[[2]](#ch64-ref-2)[[19]](#ch64-ref-19)。

<a id="ch64-key-points" name="ch64-key-points"></a>

**この章のキーポイント**

- [AD Tier モデル](../GLOSSARY.md#term-tier-model)は、下位の層に攻撃者が侵入・残存している前提（Assume Breach）に立つ設計です。「侵害されたときにどこまで制御できるか」で資産を Tier 0・Tier 1・Tier 2 に分け、下位の層に攻撃者が残っていても、[ドメイン コントローラー](../GLOSSARY.md#term-dc)（DC）と Tier 0 を再び奪えない状態を保ちます。
- 上位の Tier の資格情報を下位の Tier の端末へ置かず、管理操作は同じ Tier の管理端末（[特権アクセスワークステーション](../GLOSSARY.md#term-paw)（PAW））から行います。Tier 0 の保護はユーザー権利の割り当て（`SeDeny*LogonRight`）と [Protected Users](../GLOSSARY.md#term-protected-users)（NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）を禁じ [Kerberos](../GLOSSARY.md#term-kerberos) に限る資格情報保護）を基盤とし、その上に接続元の端末を制限する仕組みとして[認証ポリシーとサイロ](../GLOSSARY.md#term-authentication-silo)（新規導入の推奨）または Windows ファイアウォールと [IPsec](../GLOSSARY.md#term-ipsec) を重ねます。
- 平常時の導入は「測る → 監査 → 一部で試す → 強制 → 続けて確かめる」の型に沿った 7段階で進め、侵害からの追い出し（eviction）では対象を Tier 0 だけに限定して監査待ちを省く短縮手順を採ります。
- 導入後に難しいのは運用を続けることです。展開範囲を運用設計で決め、緩めてはいけない不変条件とあらかじめ設計する運用手順を切り分けることで、例外の積み重ねによる境界の崩壊を防ぎます。

**目次**

- [1. Tier モデルとは何か](#ch64-overview)
  - [1.1 この章で分かること](#ch64-overview-7fc4fe9)
  - [1.2 管理者の資格情報と変更権限がコントロール プレーンへ届く経路](#ch64-administrative-boundaries-675c910)
  - [1.3 Tier モデルとは：制御できる範囲で資産を Tier 0・Tier 1・Tier 2 に分ける](#ch64-administrative-boundaries)
  - [1.4 守る原則：上の Tier の資格情報を下の Tier に置かない、管理は同じ Tier の端末から行う](#ch64-boundary-controls)
  - [1.5 Tier 0 に含まれるもの](#ch64-administrative-boundaries-42f5004)
  - [1.6 Tier モデルで防げること、防げないこと](#ch64-overview-9dcb4e4)
- [2. 段階ごとの進め方](#ch64-basics)
  - [2.1 段階1 現状の棚卸し](#ch64-deployment-prerequisites)
  - [2.2 段階2 Tier 0 の範囲を決める](#ch64-stage2-scope)
  - [2.3 段階3 管理アカウントと PAW を用意する](#ch64-stage3-accounts-paw)
  - [2.4 段階4 監査モードでログオンを制限する](#ch64-stage4-audit)
  - [2.5 段階5 強制に切り替える](#ch64-staged-enforcement)
  - [2.6 段階6 Tier 1・Tier 2 へ広げる](#ch64-stage6-expand)
  - [2.7 段階7 構成のずれを管理する運用へ移る](#ch64-stage7-drift)
- [3. 詳細：制御の仕組み、公開リポジトリ、運用と短縮手順](#ch64-details)
  - [3.1 ユーザー権利の割り当てによるログオン拒否の仕組み](#ch64-logon-deny-rights)
  - [3.2 認証ポリシーとサイロによる KDC での制限](#ch64-kdc-auth-silos)
  - [3.3 手作業の最小構成と公開リポジトリ（ActiveDirectoryTierModel）](#ch64-tier-deployment-plan)
  - [3.4 構成のずれの検出](#ch64-tier-drift-audit)
  - [3.5 追い出しのときの短縮した進め方](#ch64-eviction-abbreviated-rollout)
  - [3.6 導入後の運用を続ける：例外による崩壊を防ぐ](#ch64-sustained-operations)
  - [3.7 設定値・既定値・上限の一覧](#ch64-settings-summary)
- [4. 段階ごとの確認手順](#ch64-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch64-ho-tools)
  - [4.2 段階1の確認：既存の特権グループと認証ポリシーを確認する](#ch64-deployment-prerequisites-308bdaa)
  - [4.3 段階1・2の確認：CN=Computers コンテナーへの GPO リンク拒否を確認する](#ch64-observe-computers-container-gpo)
  - [4.4 段階3・6・7の確認：Tier の展開計画と適用結果を確認する](#ch64-observe-tier-deployment-plan)
  - [4.5 段階4の確認：認証ポリシーとサイロがフォレスト共通の構成 NC に保存されることを確認する](#ch64-observe-authn-policy-config-ad)
  - [4.6 段階4の確認：Kerberos Armoring（EnableCbacAndArmor）が無効のままだとデバイス条件を評価できない前提を確認する](#ch64-observe-cbac-and-armor-reg)
  - [4.7 段階4の確認：監査モードの認証ポリシーとサイロの条件・割り当てを ADAC で確認する](#ch64-observe-kdc-auth-silos)
  - [4.8 段階5の確認：Tier 間のログオンを拒否する設定と 4624・4625 の変化を確認する](#ch64-observe-tier-logon-deny)
  - [4.9 段階4・5の確認：認証ポリシーとサイロの監査（305）と強制（105）の動作を確認する](#ch64-observe-auth-policy-enforce)
  - [4.10 段階5の確認：ネットワーク ログオン拒否（SeDenyNetworkLogonRight）と特権削除後の adminCount・トークン残存を確認する](#ch64-observe-deny-network-and-token-persistence)
- [まとめ](#ch64-summary)
- [参考資料](#ch64-references)

<a id="ch64-overview" name="ch64-overview"></a>

## 1. Tier モデルとは何か

<a id="ch64-overview-7fc4fe9" name="ch64-overview-7fc4fe9"></a>

### 1.1 この章で分かること

ドメイン コントローラー（DC）を管理するアカウントで日常業務の端末にもサインインできる構成では、端末と DC を別の[組織単位](../GLOSSARY.md#term-ou)（OU）に置くだけで管理を分離したことにはなりません。[第63章 2.3節「特権グループのログオン先を制限する」](63-ad-hardening.md#ch63-logon-restriction)で導入したログオン先の制限を、オンプレミスの [AD DS](../GLOSSARY.md#term-ad-ds) [フォレスト](../GLOSSARY.md#term-forest)全体の資産・管理アカウント・管理端末の3層構造へ広げた体系が **AD Tier モデル**です。PAW・Protected Users・[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（Windows LAPS、総称は LAPS）などの部品は[第60章](60-privileged-access.md#ch60-overview)と[第61章](61-windows-laps.md#ch61-overview)の仕組みを、攻撃経路は[第62章](62-security-attacks-defense-tier-model.md#ch62-overview)の整理を前提にします。

AD Tier モデルの設計の前提は **Assume Breach（侵害を前提にする）**です。一般端末（Tier 2）や業務サーバー（Tier 1）の侵害を完全にゼロにすることは難しいため、**下位の層に攻撃者が残っていても、DC と Tier 0 を再び奪えない状態を保つ**ことを目的にします。この条件は、侵害からの回復における追い出しの完了条件とも一致します（[第66章 1.3節](66-post-compromise-forest-recovery.md#ch66-eviction-premises)）。

オンプレミスの Tier モデルの考え方をハイブリッド環境やクラウドへ広げたものがエンタープライズ アクセス モデル（Enterprise Access Model）であり、移行の優先順位は急速な近代化計画（Rapid Modernization Plan、RaMP）にまとめられています。ハイブリッド環境でのエンタープライズ アクセス モデルと RaMP の構成は[第73章 2.8節](73-hybrid-identity-entra-connect.md#ch73-eam-ramp)に譲ります。

<a id="ch64-administrative-boundaries-675c910" name="ch64-administrative-boundaries-675c910"></a>

### 1.2 管理者の資格情報と変更権限がコントロール プレーンへ届く経路

Active Directory の環境で 1台の一般端末の侵害から短時間でフォレスト全体が掌握されるのは、「認証に使った端末に資格情報が残る」という性質と、「上位の管理権限を持つ主体が下位の対象も操作できる」という運用慣行が重なるためです[[3]](#ch64-ref-3)[[4]](#ch64-ref-4)。

たとえば Domain Admins に所属する管理者が、日常業務の一般端末の障害調査のためにその端末へ対話型ログオンまたは Remote Desktop Protocol（RDP）で接続したとします。その端末上ではログオン セッションが作られ、[Local Security Authority Subsystem Service](../GLOSSARY.md#term-lsass)（LSASS）のメモリー空間やチケット キャッシュにチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）や資格情報が残ります（[第33章 2.3節](33-interactive-logon.md#ch33-sessions-and-tokens)、[第37章 2.4節](37-access-tokens.md#ch37-logon-token)）。もしその一般端末がマルウェアなどで既に侵害されていれば、ローカルの SYSTEM 権限を持つ攻撃者はその資格情報を取り出し、DC へ接続してディレクトリ全体を制御できます[[3]](#ch64-ref-3)[[4]](#ch64-ref-4)。

パスワードを長くしても、この経路は塞がりません。踏み台サーバーの前段で多要素認証（MFA）を使っていても、侵害された端末上に有効な TGT やハッシュが置かれれば、攻撃者はパスワードを知らずにそれを再利用できるためです（Pass-the-Hash と Pass-the-Ticket は[第62章 3.1.2節](62-security-attacks-defense-tier-model.md#ch62-credential-protection-4453b22)）。また、資格情報の露出がなくても、下位の運用担当者に与えた[グループ ポリシー オブジェクト](../GLOSSARY.md#term-gpo)（GPO）編集権限や OU の[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）変更権限が DC や上位管理者の端末へ及んでいる場合があります。バックアップの復元権限や仮想化ホストの操作権限も同様で、設定変更を通じてコントロール プレーンへ到達できます[[4]](#ch64-ref-4)。ログオン経由と変更権限経由の2つの道筋を[図64-1](#figure-64-tier-model-03)に示します。

<a id="figure-64-tier-model-03" name="figure-64-tier-model-03"></a>

![図64-1 上位の管理者のログオンと下位の変更権限がコントロール プレーンへ届く経路](../images/64-tier-model-03.png)

**図64-1**　上位の管理者のログオンと下位の変更権限がコントロール プレーンへ届く経路

[図64-1](#figure-64-tier-model-03)のとおり、Tier 0 の管理者が侵害済みの Tier 2 端末へログオンすると TGT や資格情報が奪われて DC へ進まれる経路が開き、逆に Tier 1 など下位の担当者に上位の GPO 編集権や OU の ACL 変更権があるとログオンを介さずコントロール プレーンを改ざんされます。AD Tier モデルは、この双方向の近道を構造的に断つための管理モデルです。

<a id="ch64-administrative-boundaries" name="ch64-administrative-boundaries"></a>

### 1.3 Tier モデルとは：制御できる範囲で資産を Tier 0・Tier 1・Tier 2 に分ける

AD Tier モデルでは、サーバーかクライアントかという機器の見た目や Virtual Local Area Network（VLAN）で資産を分類しません[[1]](#ch64-ref-1)[[4]](#ch64-ref-4)。「その資産やアカウントを奪った者が、どの範囲の認証・認可・コード実行を制御できるか」という**制御範囲（Control Scope）**を基準に、AD 環境を次の3つの層（Tier）に分けます[[1]](#ch64-ref-1)[[4]](#ch64-ref-4)。

| 層（Tier） | 制御範囲の定義 | 主な対象資産 | 管理主体の原則 |
|---|---|---|---|
| **Tier 0** | フォレスト全体の認証・認可・ID 基盤を制御できる最上位のコントロール プレーン | DC、[Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）、[Microsoft Entra Connect](../GLOSSARY.md#term-entra-connect-sync)、DC の仮想化・バックアップ基盤、Tier 0 用 PAW | 少数の専用 Tier 0 管理者のみが Tier 0 PAW から操作し、Tier 1・2 には一切ログオンしない |
| **Tier 1** | 業務アプリケーションやデータを提供するサーバー群の層（制御範囲が業務ワークロードに閉じる） | データベース、ファイル サーバー、Web／業務アプリ サーバー、Tier 1 用 PAW | Tier 1 管理者が Tier 1 PAW から操作し、Tier 0 の変更権を持たず、Tier 2 にはログオンしない |
| **Tier 2** | 一般の利用者が日常業務（メール、Web 閲覧、文書作成など）に使うエンドポイントの層 | 一般業務用 PC、仮想デスクトップ（VDI）、一般ユーザー アカウント、Tier 2 用 PAW | ヘルプデスクなどの Tier 2 運用者が Tier 2 のみを管理し、Tier 0・1 の資産へは作用しない |

見た目の分類と、実際の制御能力に基づく層の違いを[図64-2](#figure-64-tier-model-04)に示します。

<a id="figure-64-tier-model-04" name="figure-64-tier-model-04"></a>

![図64-2 見た目の分類ではなく制御できる範囲で決まる層](../images/64-tier-model-04.png)

**図64-2**　見た目の分類ではなく制御できる範囲で決まる層

[図64-2](#figure-64-tier-model-04)のとおり、クライアント端末であっても Tier 0 操作に使う PAW は Tier 0、メンバー サーバーであっても証明書を発行するエンタープライズ証明機関（[CA](../GLOSSARY.md#term-ca)）や ID 同期サーバーは Tier 0 に分類されます。互いを制御できる資産はすべて同じ Tier に収めるのが原則です[[1]](#ch64-ref-1)[[4]](#ch64-ref-4)。特に、DC へ接続するために使う踏み台サーバー（ジャンプ サーバー）は、触れる資格情報の信頼水準を引き継ぐため **Tier 0 資産**に分類します。境界ネットワーク セグメントに置いていても、踏み台サーバーを別の独立した中間層として扱うことは誤りです[[1]](#ch64-ref-1)。

<a id="ch64-boundary-controls" name="ch64-boundary-controls"></a>

### 1.4 守る原則：上の Tier の資格情報を下の Tier に置かない、管理は同じ Tier の端末から行う

Tier モデルで境界を維持するには、**Control Path（変更権限の向き）**は下位から上位へ、**Logon Path（資格情報の露出の向き）**は上位から下位へ向かいます。境界は、下位から上位への変更経路（上向き制御）と、上位から下位へのログオン経路（下向き露出）の両方を絶つことで成立します[[1]](#ch64-ref-1)[[2]](#ch64-ref-2)。

OU に「Tier 0」「Tier 1」「Tier 2」と名前を付けてオブジェクトを移しただけでは、だれがどこへログオンできるか、だれが何を変更できるかは変わりません。層をまたぐ侵害を止めるには、次の3つの制御を重ねます[[1]](#ch64-ref-1)[[2]](#ch64-ref-2)。

| 制御の柱 | 防ぐ経路 | 主に使う AD・Windows の機能 | 単独での限界 |
|---|---|---|---|
| **変更権限の分離（上向き制御の遮断）** | 下位 Tier の管理者やサービスが、上位 Tier のアカウント・OU・GPO・グループを書き換える経路 | OU 設計、[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）の最小権限委任、継承保護、GPO 編集権の分離、[`AdminSDHolder`](../GLOSSARY.md#term-adminsdholder) 保護の把握（[第38章 2.7節](38-security-descriptors-acls.md#ch38-ace-inheritance)、[第41章 2.3節](41-administrative-delegation.md#ch41-task-rights)） | 上位管理者が自分から下位端末へログオンして秘密を露出する行動は防げない |
| **ログオン先と認証の分離（下向き露出の遮断）** | 上位 Tier の資格情報・TGT が、下位 Tier の OS 上に置かれる経路 | GPO のユーザー権利の割り当て（`SeDeny*LogonRight`）、Protected Users、認証ポリシーとサイロ（[3.1節](#ch64-logon-deny-rights)、[3.2節](#ch64-kdc-auth-silos)） | ファイル共有の ACL や AD オブジェクトの書き込み権限によるリモート変更は防げない |
| **起点端末と管理通信の分離（クリーンソース）** | 侵害された一般端末から踏み台や WinRM／MMC 経由で上位操作を乗っ取る経路 | PAW、Trusted Platform Module（TPM）・Secure Boot・仮想化ベースのセキュリティ（VBS）／Credential Guard によるハードウェア保護、IPsec／ファイアウォール制限（[第60章 2.2節](60-privileged-access.md#ch60-trusted-admin-workstations)） | PAW 自体の展開・更新・EDR 管理を下位管理者が握っていれば境界が崩れる |

3つの制御がそれぞれどの侵害経路を遮断するかを[図64-3](#figure-64-tier-model-05)に示します。

<a id="figure-64-tier-model-05" name="figure-64-tier-model-05"></a>

![図64-3 3つの制御が塞ぐ経路](../images/64-tier-model-05.png)

**図64-3**　3つの制御が塞ぐ経路

[図64-3](#figure-64-tier-model-05)のように、変更権限の分離・ログオンと認証の分離・起点端末の分離はいずれも互いの穴を補い合います。どれか1つを欠くと、残った経路からコントロール プレーンへ到達できます。

Tier 0 のログオン先と資格情報を守る仕組みは、2段に重ねて設計します。まず**基盤**として、公開リポジトリ（`ActiveDirectoryTierModel`）と同様に**ユーザー権利の割り当て（`SeDeny*LogonRight`）**で接続先のローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）における不要なログオンを拒否し[[1]](#ch64-ref-1)[[2]](#ch64-ref-2)、あわせて **`Protected Users`** により NT LAN Manager（NTLM）と資格情報キャッシュを禁じて Kerberos に限ります（[第60章 2.4節](60-privileged-access.md#ch60-protected-users)）。その基盤の上に、管理に使う**接続元の端末を制限する仕組み**として導入時期や環境要件に応じて次のいずれかを重ねます。

1. **認証ポリシーとサイロ**（新規導入の推奨）：[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）がチケット発行時にサインイン元端末と TGT 有効期間を判定します（[3.2節](#ch64-kdc-auth-silos)）。
2. **Windows ファイアウォールと IPsec ポリシー**（以前に導入した環境での方式）：許可した管理端末からの管理ポート接続だけをネットワーク層で通します（IPsec によるサーバー隔離は[第52章 2.7節](52-ipsec-policy.md#ch52-isolation-design)、PAW 側の通信制限は[第65章 2.6節](65-paw-build-example.md#ch65-s05-network)）。

これから新しく Tier モデルを導入する場合は、ユーザー権利の割り当てと `Protected Users` を基盤に**認証ポリシーとサイロを重ねる構成**が妥当です。接続先端末の LSA で拒否する仕組み（[3.1節](#ch64-logon-deny-rights)）と DC の KDC でチケット発行を制限する仕組みを重ねることで、下位端末の設定改ざんがあっても境界を保てます。Intune で構成する PAW から Azure Bastion 経由でオンプレミスの Tier 0 へ接続する経路を併用する場合は、選んだ制限方法と両立するかを、先に試験環境で確かめてください。認証ポリシーとサイロを使う場合は、サインイン元の許可条件に、AD のコンピューター アカウントを持つ機器（管理用サーバーなど）を含めます（具体的な経路構成は[第65章 1.4節](65-paw-build-example.md#ch65-cloud-premises)）。

<a id="ch64-administrative-boundaries-42f5004" name="ch64-administrative-boundaries-42f5004"></a>

### 1.5 Tier 0 に含まれるもの

Tier 0 には、DC そのものだけでなく、DC の認証・秘密・OS・コード実行を直接または間接に制御できるすべての基盤、アカウント、グループ、GPO、管理ツールを含めます[[1]](#ch64-ref-1)[[4]](#ch64-ref-4)。代表的な対象は次のとおりです。

| 資産・システムの例 | 一見した分類 | Tier 0 に含める技術的理由 |
|---|---|---|
| ドメイン コントローラー（書き込み可能 DC・[読み取り専用ドメイン コントローラー](../GLOSSARY.md#term-rodc)（RODC）） | サーバー | ディレクトリ DB、KDC、複製を直接処理する中核基盤 |
| AD CS のエンタープライズ CA | メンバー サーバー | Kerberos の公開鍵による初期認証（[PKINIT](../GLOSSARY.md#term-pkinit)）で任意の AD アカウントへ対応付く証明書を発行し得る[[5]](#ch64-ref-5) |
| Microsoft Entra Connect・Active Directory Federation Services（AD FS）などの ID 同期・フェデレーション サーバー | メンバー サーバー | ディレクトリ変更の複製権限、[パスワードハッシュ同期](../GLOSSARY.md#term-phs)、またはトークン署名鍵を保持する[[6]](#ch64-ref-6) |
| DC の仮想マシンを収容するハイパーバイザー・ストレージ管理 | インフラ基盤 | ゲスト OS へログオンせず [`ntds.dit`](../GLOSSARY.md#term-ntds-dit) の読み出しやスナップショット操作が可能 |
| DC・Tier 0 サーバーのバックアップ基盤 | 運用基盤 | 認証データベースと過去の秘密を含む [System State](../GLOSSARY.md#term-system-state) を取得・復元できる |
| DC や Tier 0 PAW へエージェントを入れる EDR・構成管理・パッチ配布基盤 | 運用サーバー | Tier 0 資産上で SYSTEM 権限のコード実行を行える |
| Tier 0 管理者が操作の起点に使う PAW・踏み台サーバー（ジャンプ サーバー） | クライアント端末／管理サーバー | 端末や踏み台の侵害がそのまま Tier 0 セッションの侵害になる（踏み台を別の中間層にしない）[[1]](#ch64-ref-1)[[3]](#ch64-ref-3) |
| 上記すべてを管理できるアカウント、グループ（`Backup Operators`、`Server Operators` などの組み込みグループを含む）、GPO、スクリプト、管理ツール | ID・設定 | 権限の変更やコード配布を通じて Tier 0 資産を直接制御できる |

人間の Tier 0 管理者数は 5人未満を目安に最小限に抑え、`Domain Admins` にサービス アカウントを置かないことが基本です[[1]](#ch64-ref-1)[[4]](#ch64-ref-4)。

<a id="ch64-overview-9dcb4e4" name="ch64-overview-9dcb4e4"></a>
<a id="ch64-overview-c0aa475" name="ch64-overview-c0aa475"></a>

### 1.6 Tier モデルで防げること、防げないこと

Tier モデルは強力な管理境界ですが、AD セキュリティのすべての脅威を単独で防ぐわけではありません。次の表の右列の脅威には、別の対策を組み合わせます。

| Tier モデルで防げること | Tier モデル単独では防げないこと（組み合わせる対策） |
|---|---|
| 一般端末（Tier 2）や業務サーバー（Tier 1）の侵害から、上位管理者の資格情報を奪って Tier 0 へ昇格する横展開 | Tier 0 内部の脆弱性や未パッチ DC の悪用（迅速なセキュリティ更新、DC に印刷が不要であれば Print Spooler を無効化：判断は[第63章 2.6.4節](63-ad-hardening.md#ch63-dc-spooler)） |
| 下位の運用者が GPO 編集・ACL 変更・委任経由で上位 Tier の資産を書き換える上向き制御 | 同じ Tier 内部での横展開（端末ごとのローカル管理者パスワード分離は Windows LAPS：[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)） |
| 上位アカウントが誤って下位端末へ RDP／Server Message Block（SMB）ログオンする運用上の事故 | 強制モードの認証ポリシーから除外される組み込み `Administrator`（[相対識別子](../GLOSSARY.md#term-rid)（RID）500）やキャッシュ ログオン（[3.2.2節](#ch64-kdc-auth-silos-0d9d293)） |
| 認証ポリシーとサイロによる KDC 側での非許可端末からのチケット発行阻止 | AD CS テンプレート誤設定や NTLM リレー（ESC8）などのプロトコル経路（[第62章 3.3節](62-security-attacks-defense-tier-model.md#ch62-ntlm-protection)・[3.5節](62-security-attacks-defense-tier-model.md#ch62-replication-and-pki)） |

<a id="ch64-basics" name="ch64-basics"></a>

## 2. 段階ごとの進め方

平常時の導入は、[第63章 3.4節](63-ad-hardening.md#ch63-bl-rollout)と同じ **測る → 監査 → 一部で試す → 強制 → 続けて確かめる** の流れに沿った 7段階で進めます。構成の構築は、必要な OU・グループ・拒否 GPO を最小限に組む**手作業の最小構成**と、Microsoft の公開リポジトリ `ActiveDirectoryTierModel` による一括展開のどちらでも進められます（使い分けは[3.3.3節](#ch64-manual-vs-public-impl)）。侵害からの追い出し時は、監査期間を省いて Tier 0 だけを緊急強制する短縮手順を採ります（[3.5節](#ch64-eviction-abbreviated-rollout)）。

<a id="ch64-deployment-prerequisites" name="ch64-deployment-prerequisites"></a>

### 2.1 段階1 現状の棚卸し

**目的**：「測る」の最初の作業として、現在の AD 環境で誰がどの特権を持ち、どのような攻撃経路が存在するか、また公開リポジトリの前提条件を満たしているかを把握します。

**始める条件**：フォレストおよびドメインの読み取り権限（棚卸し用アカウント）と、評価結果の機密レポートを安全に保管できる管理領域が用意されていること。

**作業**：

1. `Domain Admins`、`Enterprise Admins`、`Schema Admins`、`Administrators`、`Account Operators`、`Backup Operators` などの組み込み特権グループの実効メンバー（入れ子を含む）を一覧化し、サービス アカウントや休眠アカウントが混在していないかを記録します（特権グループの常設メンバー削減と休眠アカウント整理は[第63章 2.2.1節](63-ad-hardening.md#ch63-reduce-privilege-members)、管理用アカウントの分離は[第63章 2.2.4節](63-ad-hardening.md#ch63-reduce-privilege-accounts)）。
2. 既定のコンピューター作成先（`ComputersContainer`）とユーザー作成先（`UsersContainer`）が `CN=Computers`／`CN=Users` のままか、既存の認証ポリシー・サイロがあるかを調べます。
3. BloodHound や PingCastle などの評価ツール（[第62章 2.5節](62-security-attacks-defense-tier-model.md#ch62-assessment-tools)）で、特権グループの外にある ACL 変更権、GPO 編集権、DCSync 権限、セッション露出の経路を洗い出します。
4. 公開リポジトリ `microsoft/ActiveDirectoryTierModel` を利用する場合は、次の前提条件を環境と突き合わせます（手作業の最小構成で進める場合は、AD DS の製品要件だけを確認します）。

<a id="ch64-deployment-prerequisites-c99cf81" name="ch64-deployment-prerequisites-c99cf81"></a>

#### 2.1.1 ツールの前提条件と製品の要件

スクリプトが前提にしている条件は、AD DS の製品としての要件とは別に決まっています。スクリプトが止まった理由を製品の制約と取り違えると、設計を誤ります[[2]](#ch64-ref-2)[[12]](#ch64-ref-12)。

1. **英語（`en-US`）の環境**: リポジトリの前提条件は、スクリプトを実行するホストの OS と、対象の AD の両方が英語（`en-US`）であることを求めています。英語以外の環境は、前提条件の検証の段階で検出され、展開が止まります（v1.2.2で追加された検査です）[[14]](#ch64-ref-14)[[15]](#ch64-ref-15)[[19]](#ch64-ref-19)。日本語版の Windows Server で作ったドメインには、そのままでは適用できません。スクリプトを実行するホストの OS を英語版でインストールし、Domain Admins などの既知のグループの名前が英語のドメインであれば、書式や表示言語を日本語にしていても、この検査を通過します。
2. **委任された管理サービス アカウント（dMSA）のオプション（`-IncludeDmsa`）の機能レベル**: 製品としては、クライアントやメンバー サーバーから見つけられる Windows Server 2025 の DC が1台以上あれば、[dMSA](../GLOSSARY.md#term-dmsa) を使えます。[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）を2025に上げる必要はありません（[第35章 2.5節](35-managed-service-accounts.md#ch35-dmsa-host-identity)）[[12]](#ch64-ref-12)。一方、v2.1.0の `-IncludeDmsa` は、事前の検査で DFL が2025（`Windows2025Domain`）であることを求め、満たさなければ止まります[[2]](#ch64-ref-2)。
3. **Windows LAPS のスキーマ**: `-IncludeWinLaps` は LAPS の委任と GPO を設定しますが、スクリプト自身がフォレストの[スキーマ](../GLOSSARY.md#term-schema)を拡張することはありません。Windows LAPS のスキーマの拡張（`msLAPS-Password` などの属性）が先に済んでいなければ、LAPS の処理を進めません[[15]](#ch64-ref-15)。スキーマの拡張（`Update-LapsADSchema`）は、Schema Admins の権限で行う計画作業として先に済ませておいてください（[第61章 2.2節](61-windows-laps.md#ch61-laps-storage-rights)）。
4. **複数のドメインを持つフォレスト**: 子ドメインでは、Enterprise Admins のようにフォレストのルート ドメインにしかない主体を GPO の設定に入れようとして、GPO の展開が失敗するという未解決の報告（Issue #60、2026年9月22日）があります[[21]](#ch64-ref-21)。1つのドメインで確かめた結果を、そのまま複数のドメインを持つフォレストに当てはめず、使うバージョンで Issue の状態を確かめてください。
5. **Pester 5.x**: 前提条件の検査は、テスト用のモジュールである Pester の5.x 系がホストにあることも求めます。Windows Server に最初から入っている Pester は3.4.0で、これだけでは `No supported Pester 5.x release found` と表示して、計画を作る前に止まります（[4.4.2節](#ch64-screen-verify-54-05-d-section)）。インターネットへ出られないホストでは、Pester 5.x を別に持ち込んで、モジュールの検索パスに置きます。

さらに詳しく：[3.3.1 リポジトリの目的と計画モード](#ch64-tier-deployment-plan-bd3fcc7)

実機で確かめる：[4.2 段階1の確認：既存の特権グループと認証ポリシーを確認する](#ch64-deployment-prerequisites-308bdaa)、[4.3 段階1・2の確認：CN=Computers コンテナーへの GPO リンク拒否を確認する](#ch64-observe-computers-container-gpo)

**終わる条件**：

- [ ] すべての組み込み特権グループの実効メンバー一覧と、サービス アカウントの棚卸し表が完成している。
- [ ] `ComputersContainer` の現状と、既存の認証ポリシー・サイロの有無を確認している。
- [ ] BloodHound／PingCastle などで抽出した Tier 0 への高リスク経路を一覧化している。

確認コマンド（1行確認）：`Get-ADGroupMember 'Domain Admins' -Recursive | Select-Object Name,ObjectClass,SamAccountName`（詳しい確認手順は[4.2節](#ch64-deployment-prerequisites-308bdaa)および[4.3節](#ch64-observe-computers-container-gpo)）

<a id="ch64-stage2-scope" name="ch64-stage2-scope"></a>

### 2.2 段階2 Tier 0 の範囲を決める

**目的**：[1.5節](#ch64-administrative-boundaries-42f5004)の基準に従い、自組織のどのサーバー・基盤・アカウントを Tier 0 として隔離するかを確定し、緊急回復経路と新規コンピューターの隔離先を整えます。

**始める条件**：段階1の棚卸し結果（特権グループ・攻撃経路・周辺基盤の一覧）がそろっていること。

**作業**：

1. DC に加えて、AD CS、Entra Connect、AD FS、DC を収容するハイパーバイザー・ストレージ、DC のバックアップ基盤、DC へエージェントを入れる EDR・構成管理基盤、および DC 管理に使う踏み台サーバーをすべて Tier 0 資産一覧へ登録します[[1]](#ch64-ref-1)。
2. 平常時の導入では、最初から全資産へ広げようとせず、まず Tier 0 だけを保護するか Tier 1・Tier 2 まで展開するかを運用設計として決めます（[3.6節](#ch64-sustained-operations)）。
3. 通常の GPO や認証ポリシー・サイロの設定事故で管理者が締め出された場合でも回復できるよう、接続元やサインイン方式を制限するポリシー（認証ポリシーとサイロ、スマート カードの必須など）から除外した**緊急用アカウント（break-glass）**と、検証済みの System State バックアップを確保します（[第27章 2.5節](27-recovery-recycle-bin.md#ch27-system-state-backup)）。
4. 新規にドメイン参加したコンピューターが `CN=Computers`（GPO をリンクできない `container` クラス）に放置されないよう、`redircmp` で管理用の Quarantine／Staging OU へ既定の作成先を変更する計画を定めます[[2]](#ch64-ref-2)。
5. Tier 0／1／2 の OU 階層、役割グループ命名規則、および Domain Admins で動作している監視・バックアップなどのサービスを専用サービス アカウント（グループ管理サービス アカウント（[gMSA](../GLOSSARY.md#term-gmsa)）／dMSA、[第35章 2.2節](35-managed-service-accounts.md#ch35-managed-account-types)）へ移す計画を確定します。

オンプレミス AD の緊急用アカウント（break-glass）は、`Domain Admins` に2つ以上用意します。管理者を締め出すおそれのある接続元・サインイン方式の制限ポリシー（認証ポリシーとサイロ、スマート カードの必須など）の対象から外した専用のアカウントにし、組み込みの `Administrator`（RID 500）とは別に用意します。組み込みの `Administrator` は認証ポリシーの強制対象から仕様上除外され、DC へのローカル ログオンが残るためです（[第63章 2.2.2節](63-ad-hardening.md#ch63-reduce-privilege-builtin)、[本章 3.2.2節](#ch64-kdc-auth-silos-0d9d293)）。複数台の PAW を含めた細部は[第65章 2.1.1節](65-paw-build-example.md#ch65-multi-paw-breakglass)、[Entra ID](../GLOSSARY.md#term-entra-id) クラウド側の緊急用アカウントは[第65章 2.11節](65-paw-build-example.md#ch65-s09-accounts)にあります。下位の層（Tier 1・Tier 2）の OU にリンクしたログオン拒否 GPO は、緊急用アカウントにも適用したままにします。使う場所は DC のコンソールに限ります（`Domain Controllers` OU には下位の層向けのログオン拒否 GPO が届かない構成にします。[3.1.2節](#ch64-logon-deny-rights-169eeba)）。パスワードで運用する場合は、長いパスワードを設定し、2つに分けて別々の物理金庫などへ保管することを義務とします。そうでなければスマート カードでのサインインを求め、カードを厳重に保管します。日常管理には一切使いません。利用を常に監視し、想定した用途以外で使われた場合は侵害とみなして対処します。

さらに詳しく：[1.5 Tier 0 に含まれるもの](#ch64-administrative-boundaries-42f5004)、[3.1.2 GPO で拒否を配るときの注意点と抜け道](#ch64-logon-deny-rights-169eeba)

**終わる条件**：

- [ ] DC 以外の周辺基盤（CA・同期・仮想化・バックアップ・EDR）を含む Tier 0 資産一覧が承認されている。
- [ ] 緊急用アカウント（break-glass）の保管手順・監視体制、接続元・サインイン方式を制限するポリシー（認証ポリシーとサイロ、スマート カードの必須など）からの除外、および DC のコンソールで使う前提（`Domain Controllers` OU に下位の層向けのログオン拒否 GPO が届かないこと）が確定している。
- [ ] 新規コンピューターの既定作成先（`redircmp` 先の OU）と Tier 別 OU 構成が決まっている。

確認コマンド（1行確認）：`Get-ADObject (Get-ADDomain).ComputersContainer -Properties objectClass | Select-Object DistinguishedName,ObjectClass`（詳しい確認手順は[4.3節](#ch64-observe-computers-container-gpo)）

<a id="ch64-stage3-accounts-paw" name="ch64-stage3-accounts-paw"></a>

### 2.3 段階3 管理アカウントと PAW を用意する

**目的**：既存の業務サーバーや端末を動かす前に、Tier 別の管理アカウント、クリーンソース要件を満たす PAW、並行の OU・グループ構造、および Windows LAPS によるローカル管理者パスワード分離を整えます。

**始める条件**：段階2で Tier 0 の範囲、OU 設計、緊急回復経路が確定していること。

**作業**：

1. **並行 OU と役割グループの作成**：既存資産を元の OU に置いたまま、Tier 0／1／2 の OU と役割グループを作成します。手作業の最小構成では Tier 0 用の OU・管理グループ・ログオン拒否 GPO を最小限に作成し、公開リポジトリを使う場合は `Deploy-TierModel.ps1` を計画モード（`-ConfirmApply` なし）で検証してから適用します（[3.3節](#ch64-tier-deployment-plan)）。
2. **Tier 別管理アカウントの発行と保護**：個人ごとに一般業務用 ID（Tier 2）と Tier 別の管理用 ID（例：`adm-t0-...`、`adm-t1-...`）を分けます。Tier 0 の人間用管理アカウントは、AES の鍵と NTLM 非依存を確認しながら 1人ずつ `Protected Users` へ追加し、サービス アカウント・コンピューター アカウント・緊急用アカウント（break-glass）は入れません（[第60章 2.4節](60-privileged-access.md#ch60-protected-users)）。
3. **PAW の準備（2台以上）**：Secure Boot、TPM、BitLocker、VBS／Credential Guard を備え、日常の Web 閲覧やメールを遮断した専用端末を Tier 0 管理の起点として **2台以上**用意します（1台が DC へ届かなくなっても別の PAW から Windows LAPS のパスワードを復号できるようにするためです）。GPO で構成する PAW（オンプレミス Tier 0 用）の構成例は[第65章 2.1節](65-paw-build-example.md#ch65-ex1-overview)、Intune で構成する PAW の構成例は[第65章 2.10節](65-paw-build-example.md#ch65-ex2-overview)（基本要件は[第60章 2.2節](60-privileged-access.md#ch60-trusted-admin-workstations)）にあります。
4. **Windows LAPS の段階的な導入**（[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)〜[2.4節](61-windows-laps.md#ch61-dsrm-recovery)）：
   - デバイスを Tier 0（DC の[ディレクトリサービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）を含む）、Tier 1、Tier 2 に分類し、パスワードの読取者と復号主体（`ADPasswordEncryptionPrincipal`）の境界を Tier ごとに分けます。
   - OS・累積更新・参加状態・DFL・スキーマ拡張を記録し、AD 保存ではスキーマ、コンピューターの `SELF` 権、機密属性の読み取り権限、有効期限権限、復号主体グループを準備します（Entra のみへ保存する端末では不要な AD 変更を行いません）。
   - 既存の OU の拡張権限・Owner・`WRITE_DAC`・GPO 編集権を棚卸ししたうえで、小さな試験用 OU でポリシー処理、AD 書き込み、ローカル更新、取得と復号、および取得できないはずの主体での否定試験を確かめます。
   - レガシ LAPS から移行する場合は、レガシの[クライアント側拡張機能](../GLOSSARY.md#term-cse)（CSE）の有無とネイティブ ポリシー優先条件を確認し、2つの実装が同じアカウントを同時に制御しないように切り替えます。
5. **サービス アカウントの権限削減**：Domain Admins などで動いているバックアップ・監視・業務サービスを、必要な対象サーバーだけの権限を持つ gMSA／dMSA または Tier 別アカウントへ移します。

さらに詳しく：[3.3 手作業の最小構成と公開リポジトリ（ActiveDirectoryTierModel）](#ch64-tier-deployment-plan)

**終わる条件**：

- [ ] Tier 0／1／2 の並行 OU と役割グループが作成され、Tier 別の管理アカウントと 2台以上の PAW が稼働している。
- [ ] 試験用 OU で Windows LAPS の暗号化保存・更新・読取と復号の境界（否定試験を含む）を確認済みである。
- [ ] Domain Admins などの Tier 0 グループから、業務サーバー向けサービス アカウントの移行計画または分離が完了している。

確認コマンド（1行確認）：`Get-ADOrganizationalUnit -Filter 'Name -like "Tier*"' | Select-Object Name,DistinguishedName`（詳しい確認手順は[4.4節](#ch64-observe-tier-deployment-plan)）

<a id="ch64-stage4-audit" name="ch64-stage4-audit"></a>

### 2.4 段階4 監査モードでログオンを制限する

**目的**：「監査」の段として、業務を止めずに、強制モードへ切り替えた場合に拒否される管理接続やサービス認証を全 DC から洗い出します。KDC でチケット発行条件を判定する認証ポリシーとサイロの働きは[3.2節](#ch64-kdc-auth-silos)にまとめています。なお、基盤となるログオン拒否 GPO には監査モードがないため、強制前にイベント `4624` で上位アカウントの接続先を調べておく必要があります。

**始める条件**：段階3で並行 OU・Tier 別アカウント・PAW の準備が完了し、DFL 2012 R2 以上を満たしていること。

**作業**：

1. **Kerberos Armoring（FAST）の有効化**：サインイン元デバイスの条件（`UserAllowedToAuthenticateFrom`）を KDC が評価できるよう、DC 側とクライアント側の双方で `EnableCbacAndArmor` を有効化します（[3.2.1節](#ch64-kdc-auth-silos-975b1f4)）。
2. **全 DC での監査チャネル有効化**：既定では無効になっている `Microsoft-Windows-Authentication/AuthenticationPolicyFailures-DomainController` ログを、フォレスト内の**すべての DC** で有効化し、中央のログ基盤へ収集します[[10]](#ch64-ref-10)[[11]](#ch64-ref-11)。
3. **監査モードでの認証ポリシーとサイロの割り当て**：認証ポリシーとサイロを `Enforce = $false`（監査モード）で作成・割り当てます。PowerShell では `-Enforce` を付けなければ監査モードです。ADAC で認証ポリシーを新規作成するときは既定が強制のため、`Only audit policy restrictions` を選びます。公開リポジトリの `-IncludeAuthSilos` を使う場合も既定で監査モードとして作成されます[[2]](#ch64-ref-2)[[16]](#ch64-ref-16)。
4. **イベント `305` と `4624` の観測**：一定期間（代表業務サイクルを含む期間）、全 DC のイベント `305`（TGT の条件不一致）および `306`（[サービス チケット](../GLOSSARY.md#term-service-ticket)の条件不一致）と、Tier 1／Tier 2 ホストの `4624` を観測し、上位 ID が下位ホストへログオンしている箇所を特定して解消します[[10]](#ch64-ref-10)[[16]](#ch64-ref-16)。
5. **NTLM・Lightweight Directory Access Protocol（LDAP）シンプルバインド経路の個別点検**：NTLM 認証と [LDAP](../GLOSSARY.md#term-ldap) シンプルバインドは、監査モードの `305` に現れません。強制すると、NTLM は既定では拒否され（イベント `101`。認証ポリシーの `UserAllowedNTLMNetworkAuthentication` を設定したアカウントは例外）、LDAP シンプルバインドは認証ポリシーの判定を受けません。Remote Authentication Dial-In User Service（RADIUS）／VPN などの依存経路は、`305` とは別に棚卸しします[[16]](#ch64-ref-16)。

段階1から段階7までの全体の流れと強制前の確認条件を[図64-4](#figure-64-tier-model-07)に示します。

<a id="figure-64-tier-model-07" name="figure-64-tier-model-07"></a>

![図64-4 既存環境へ Tier モデルを導入する7つの段階](../images/64-tier-model-07.png)

**図64-4**　既存環境へ Tier モデルを導入する7つの段階

[図64-4](#figure-64-tier-model-07)のとおり、現状の棚卸し、Tier 0 の範囲確定、管理アカウントと PAW の準備、監査モードでの検証を経てから強制へ切り替え、Tier 1・2 への展開と構成ドリフト管理へ進みます。

さらに詳しく：[3.2.1 TGT とサービス チケットの発行条件](#ch64-kdc-auth-silos-975b1f4)、[3.2.2 KDC の判定が届かない経路](#ch64-kdc-auth-silos-0d9d293)

**終わる条件**：

- [ ] 全 DC と対象クライアントで `EnableCbacAndArmor` が有効化され、全 DC の `AuthenticationPolicyFailures-DomainController` ログが収集されている。
- [ ] 条件外の端末からの試験接続でイベント `305` が記録され、監視基盤へ届くことを実証済みである[[16]](#ch64-ref-16)。
- [ ] 代表的な運用期間において、未解消のイベント `305` が全 DC で 0件であり、緊急用アカウントがどのサイロにも入っていない[[16]](#ch64-ref-16)。
- [ ] NTLM・LDAP シンプルバインドに依存する経路（RADIUS／VPN など）の点検が完了している。

確認コマンド（1行確認）：`Get-ADAuthenticationPolicy -Filter * | Select-Object Name,Enforce,UserTGTLifetimeMins`（詳しい確認手順は[4.5節](#ch64-observe-authn-policy-config-ad)・[4.6節](#ch64-observe-cbac-and-armor-reg)・[4.7節](#ch64-observe-kdc-auth-silos)・[4.9節](#ch64-observe-auth-policy-enforce)）

<a id="ch64-staged-enforcement" name="ch64-staged-enforcement"></a>
<a id="ch64-staged-enforcement-bb765d1" name="ch64-staged-enforcement-bb765d1"></a>

### 2.5 段階5 強制に切り替える

**目的**：「一部で試す → 強制」の段として、監査モードで異常がないことを確認した対象から、ログオン拒否 GPO と認証ポリシー・サイロを強制モードへ切り替え、Tier 0 境界を技術的に閉じます。

**始める条件**：段階4のすべての終わる条件（未解消の `305` が 0件、緊急用アカウントの分離確認、NTLM 依存経路の点検完了）を満たしていること。

**作業**：

1. **試行 OU でのログオン拒否 GPO の適用**：まず少数の検証用サーバーとクライアント端末を Tier 1／Tier 2 の OU へ移し、5種類の拒否権利（`SeDeny*LogonRight`、[3.1.1節](#ch64-logon-deny-rights-b36eee3)）を含む `Account Restrictions` GPO が適用され、上位アカウントの接続が拒否されてイベント `4625`（`0xC000015B`）が記録されることと、業務通信が継続することを確かめます[[7]](#ch64-ref-7)[[8]](#ch64-ref-8)。
2. **Tier 0 認証ポリシーとサイロの強制化**：Tier 0 の認証ポリシーとサイロの `Enforce` を `$true` へ切り替え、条件外の端末からの接続が `KDC_ERR_POLICY`（クライアント側 `System error 2240`）で拒否され、DC にイベント `105` が記録されることを確かめます[[10]](#ch64-ref-10)[[16]](#ch64-ref-16)。
3. **権限を外した後に残る `adminCount` とチケットの後始末**：旧特権グループから外したアカウントに残る設定を整理します。

<a id="ch64-staged-enforcement-6b51a3d" name="ch64-staged-enforcement-6b51a3d"></a>

#### 2.5.1 権限を外した後に残る adminCount とチケット

特権グループからアカウントを外しても、`AdminSDHolder` と SDProp が設定した `adminCount = 1` と DACL 継承の無効化は自動で戻りません。`adminCount` の仕組みと整理の手順は[第63章 2.2.1節](63-ad-hardening.md#ch63-reduce-privilege-members)（詳細は[第38章 2.8節](38-security-descriptors-acls.md#ch38-adminsdholder)・[第41章 2.6節](41-administrative-delegation.md#ch41-protected-inheritance)）で解説しており、保護グループからの除外確認後にアカウント単位で復旧します[[13]](#ch64-ref-13)。

発行済みの Kerberos の TGT やサービス チケット、確立済みの Server Message Block（SMB）セッションは、グループ変更や GPO 変更の直後には失効せず、有効期限が切れるか破棄されるまで使えます（[第31章 2.6節](31-kerberos.md#ch31-ticket-lifetime-basics)）。権限切り替えの完了は、発行済みチケットの最長有効期間が過ぎた時点と合わせて判断します（[図64-5](#figure-64-tier-model-16)）。

<a id="figure-64-tier-model-16" name="figure-64-tier-model-16"></a>

![図64-5 権限を外した後に残るもの](../images/64-tier-model-16.png)

**図64-5**　権限を外した後に残るもの

[図64-5](#figure-64-tier-model-16)のとおり、旧特権グループから外したアカウントの `adminCount` と継承無効は個別に計画して戻し、発行済みチケットとセッションは最長有効期間の経過または明示的な破棄まで考慮します。`Domain Admins` から除外した後も `adminCount = 1` と既存セッションのトークンはすぐには消えず、権限が外れるのは新しくサインインしたセッションからです。

さらに詳しく：[3.1.1 拒否の権利と評価される段階](#ch64-logon-deny-rights-b36eee3)、[3.1.2 GPO で拒否を配るときの注意点と抜け道](#ch64-logon-deny-rights-169eeba)、[3.2.2 KDC の判定が届かない経路](#ch64-kdc-auth-silos-0d9d293)

**終わる条件**：

- [ ] 試行対象の端末・サーバーで、上位 Tier アカウントの RDP およびネットワーク ログオンが拒否され、イベント `4625`（`0xC000015B`）が記録されている。
- [ ] Tier 0 の認証ポリシーとサイロが `Enforce = $true` で稼働し、許可 PAW からの管理操作が成功し、条件外の端末からの要求が拒否されてイベント `105` が記録されている。
- [ ] 旧特権グループから除外したアカウントの `adminCount` と DACL 継承の整理が完了している。

確認コマンド（1行確認）：`Get-ADAuthenticationPolicySilo -Filter * | Select-Object Name,Enforce,UserAuthenticationPolicy`（詳しい確認手順は[4.4.7節](#ch64-screen-verify-54-05-i-section)〜[4.4.9節](#ch64-screen-verify-54-05-k-section)・[4.8節](#ch64-observe-tier-logon-deny)・[4.9節](#ch64-observe-auth-policy-enforce)・[4.10節](#ch64-observe-deny-network-and-token-persistence)）

<a id="ch64-stage6-expand" name="ch64-stage6-expand"></a>

### 2.6 段階6 Tier 1・Tier 2 へ広げる

**目的**：段階2の運用設計で Tier 1・Tier 2 まで展開する方針を採った場合に、Tier 0 の強制が安定した後に残りの業務サーバー（Tier 1）と一般業務端末（Tier 2）へ OU 分離、ログオン拒否 GPO、および各 Tier 専用の管理運用を広げます（[3.6節](#ch64-sustained-operations)）。

**始める条件**：段階5で Tier 0 の強制と緊急回復経路の動作が安定し、Microsoft Learn が推奨する Tier 0 → Tier 1 → Tier 2 の順序で次の層へ進む承認が得られていること[[1]](#ch64-ref-1)。

**作業**：

1. 業務サーバー群をシステム単位で `Tier 1 Member Servers` 配下の OU へ順次移動し、`Account Restrictions` GPO（Tier 0 と Tier 2 の管理グループを拒否）が適用された状態で業務が継続することを確かめます。
2. 一般業務用 PC を部署単位で `Tier 2 End-User Devices` 配下の OU へ順次移動し、Tier 0 および Tier 1 の管理グループからのログオンを拒否します。
3. Tier 1・Tier 2 の管理アカウントについても、段階4と同様に監査モードの認証ポリシーとサイロを適用して `305` が 0件であることを確認したうえで強制へ切り替えます。
4. Tier モデルの外にある未分類コンピューターには、安全網として、Tier 0 の管理グループを対象にしたドメイン ルート直下の制限 GPO（公開リポジトリでは `*- Tier Model Account Restrictions`）をリンクします。有効化の前に、`Domain Controllers` OU、DC 以外の Tier 0 資産（AD CS、Entra Connect、仮想化・バックアップ基盤など）の OU、Tier 0 PAW の OU が適用対象から除外されていることと、組み込みの `Administrator` の扱いを確かめてください（除外の仕組みは[3.1.2節](#ch64-logon-deny-rights-169eeba)）[[14]](#ch64-ref-14)。あわせて `redircmp` の適用を完了させます。

さらに詳しく：[3.3.2 展開の順序と作られるオブジェクト](#ch64-tier-deployment-plan-914c790)、[3.6 導入後の運用を続ける：例外による崩壊を防ぐ](#ch64-sustained-operations)

**終わる条件**：

- [ ] 本番の業務サーバー（Tier 1）と一般業務端末（Tier 2）が所定の Tier OU へ収容され、`CN=Computers` に未管理コンピューターが残っていない。
- [ ] Tier 1 サーバーと Tier 2 端末の制限 GPO のリンクが有効化され、自分の Tier の管理者だけがログオンできる状態になっている。
- [ ] Tier 1・Tier 2 の管理運用が専用管理アカウントと PAW へ移行している。

確認コマンド（1行確認）：`Get-GPO -All | Where-Object DisplayName -match 'Account Restrictions$' | Select-Object DisplayName,GpoStatus`（詳しい確認手順は[4.4.6節](#ch64-screen-verify-54-05-h-section)〜[4.4.9節](#ch64-screen-verify-54-05-k-section)）

<a id="ch64-stage7-drift" name="ch64-stage7-drift"></a>

### 2.7 段階7 構成のずれを管理する運用へ移る

**目的**：「続けて確かめる」の段として、導入後に新規サーバーの追加、権限委任、サービス変更、一時的な例外の積み重ねによって境界が崩れる「構成ドリフト」を継続的に検出し、是正できる運用体制へ移行します（例外管理と運用継続の設計は[3.6節](#ch64-sustained-operations)）。

**始める条件**：段階6までの Tier 0〜2 の展開が完了し、監査スクリプトとログ監視基盤が稼働していること。

**作業**：

1. `Audit-TierModel.ps1`（公開リポジトリを使う場合）を定期的に実行し、OU の削除防止・継承ブロック、GPO のリンク順、OU 委任の[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）、[ADMX](../GLOSSARY.md#term-admx-adml) ハッシュのずれを JSON／HTML で記録します（[3.4.1節](#ch64-tier-drift-audit-6a9a475)）[[17]](#ch64-ref-17)。
2. 監査スクリプトの検査対象外となる「特権グループのメンバー変化」「期待していない余分な ACE」「Tier 1／2 ホストへの Tier 0 アカウントのログオン（`4624`）」を、イベント監視（`4728`／`4732`／`4756`・`5136`・`4624`）と定期棚卸しスクリプトで継続監視します（[3.4.2節](#ch64-tier-drift-audit-235fdc7)）。
3. 周辺 Tier 0 基盤（AD CS テンプレート ACL、Entra Connect、ハイパーバイザー、バックアップ基盤）の管理者一覧も、AD 側の権限棚卸しと同じ周期で突き合わせます。

さらに詳しく：[3.4 構成のずれの検出](#ch64-tier-drift-audit)、[3.6 導入後の運用を続ける：例外による崩壊を防ぐ](#ch64-sustained-operations)

**終わる条件**：

- [ ] 定期的な構成ドリフト監査（`Audit-TierModel.ps1` など）と、特権グループ変更・ACL 変更・Tier 越境ログオン（`4624`）のアラートが稼働している。
- [ ] 展開結果の `Converged: True`（または既知差分の一覧化）と、周辺 Tier 0 基盤を含めた月次・四半期の棚卸し手順が運用に組み込まれている。

確認コマンド（1行確認）：`Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4625} -MaxEvents 10 | Select-Object TimeCreated,Id,Message`（詳しい確認手順は[4.4.5節](#ch64-screen-verify-54-05-g-section)および[4.8節](#ch64-observe-tier-logon-deny)）

<a id="ch64-details" name="ch64-details"></a>

## 3. 詳細：制御の仕組み、公開リポジトリ、運用と短縮手順

<a id="ch64-logon-deny-rights" name="ch64-logon-deny-rights"></a>

### 3.1 ユーザー権利の割り当てによるログオン拒否の仕組み

前提：[1.4 守る原則：上の Tier の資格情報を下の Tier に置かない、管理は同じ Tier の端末から行う](#ch64-boundary-controls)、[2.4 段階4 監査モードでログオンを制限する](#ch64-stage4-audit)

上位の資格情報を下位の端末に置かせない制御のうち、最も基本になるのが、接続先のコンピューターでログオンそのものを拒否する方法です。5つの拒否権利は接続先の LSA でそれぞれ異なる段階に評価され、GPO のリンク先や継承の設定を誤ると上位資格情報の露出を防げません。

<a id="ch64-logon-deny-rights-b36eee3" name="ch64-logon-deny-rights-b36eee3"></a>

#### 3.1.1 拒否の権利と評価される段階

下位の層のコンピューターで上位の層のアカウントが使われるのを防ぐ第一の手段は、GPO のセキュリティ設定（`SecEdit`／`GptTmpl.inf`）で配る拒否（Deny）のログオン権です。ログオンの種類ごとに、次の5つがあります[[7]](#ch64-ref-7)[[8]](#ch64-ref-8)。Microsoft の Tier モデルの資料も、Tier 0 の管理者を Tier 1／Tier 2 へ、Tier 1 の管理者を Tier 2 へログオンさせない制限を強制する手段として、この5つと、認証ポリシーとサイロを挙げています[[20]](#ch64-ref-20)。

| 内部定数名（GPO の設定ファイルに書かれる権利名） | 英語 UI 表示名（日本語 UI 表示名） | 拒否するログオン種別（4624/4625の Logon Type） | Tier 分離での主な用途と注意点 |
|---|---|---|---|
| `SeDenyInteractiveLogonRight` | Deny log on locally（ローカル ログオンを拒否する） | Type 2（コンソール対話型、`runas` など） | Tier 1／2端末のコンソールで上位管理者がサインインするのを防ぐ |
| `SeDenyRemoteInteractiveLogonRight` | Deny log on through Remote Desktop Services（リモート デスクトップ サービスを使ったログオンを拒否する） | Type 10（RDP 接続） | 下位ホストへの RDP 接続による資格情報露出を防ぐ。ネットワーク接続（Server Message Block（SMB）など）は止まらない |
| `SeDenyNetworkLogonRight` | Deny access to this computer from the network（ネットワーク経由でコンピューターへアクセスすることを拒否する） | Type 3（SMB、リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）、WinRM、Lightweight Directory Access Protocol（LDAP）などのネットワーク認証） | 最も影響範囲が広い。AD のプログラムはネットワーク ログオンでアクセスするので、DC に設定するときは特に慎重にする[[7]](#ch64-ref-7) |
| `SeDenyBatchLogonRight` | Deny log on as a batch job（バッチ ジョブとしてログオンを拒否する） | Type 4（スケジュールタスクなど） | 上位アカウントのパスワードをタスクに保存させる運用を禁止する |
| `SeDenyServiceLogonRight` | Deny log on as a service（サービスとしてログオンを拒否する） | Type 5（Windows サービス起動アカウント） | 特権ユーザーアカウントが下位サーバーのサービス実行 ID に流用されるのを防ぐ |

これらの権利が評価されるタイミングは、KDC がチケットを発行する時点ではなく、**接続先のコンピューターのローカルセキュリティ機関（LSA）がログオン セッションを作る時点**です（[第33章 2.3節](33-interactive-logon.md#ch33-sessions-and-tokens)）。たとえば、`SeDenyNetworkLogonRight` を設定したメンバー サーバーへ Tier 0 の管理者が SMB でアクセスすると、クライアントは KDC から対象サーバー宛てのサービス チケットを取得できます（DC には `4769` が記録されます）。その後、対象サーバーに `AP-REQ` を提示した時点で、対象サーバーの LSA がログオンを拒否し、対象サーバーの Security ログにイベント `4625` を記録します。`0xC000015B` は、要求した種類のログオンの権利が与えられていないことを示す値です[[8]](#ch64-ref-8)[[9]](#ch64-ref-9)。イベント `4625` のどの欄に `0xC000015B` とアカウント名が出るかは、認証経路と失敗した時点によって次のように変わります。

| 接続経路と拒否された権利 | `Logon Type` | `Status` / `Sub Status` | `Account Name` の記録 | 実機確認 |
|---|---|---|---|---|
| **RDP のリモート対話ログオン拒否**（`SeDenyRemoteInteractiveLogonRight`） | `10`（先に Network Level Authentication（NLA）の `4624` `Logon Type 3` が成功） | `Status: 0xC000015B` / `Sub Status: 0x0` | アカウント名あり（例：`t0admin01`） | [4.8節](#ch64-observe-tier-logon-deny) |
| **SMB などの直接の Kerberos ネットワーク ログオン拒否**（`SeDenyNetworkLogonRight`） | `3` | `Status: 0xC000015B` / `Sub Status: 0x0` | アカウント名あり（例：`u-tier0`） | [4.10節](#ch64-observe-deny-network-and-token-persistence) |
| **RDP の NLA 先行認証でのネットワーク ログオン拒否**（`SeDenyNetworkLogonRight`） | `3` | `Status: 0xC000006D` / `Sub Status: 0xC000015B` | 空欄（`NULL SID`） | [4.8節](#ch64-observe-tier-logon-deny) |

このように `0xC000015B` は `Status` と `Sub Status` のどちらにも出得るため、監視では両方の欄を確認します。また、RDP の NLA 先行認証で拒否された場合のようにアカウント名が空欄（`NULL SID`）になる例もあるため、時刻・`Sub Status`・接続元アドレスで前後の記録と突き合わせます[[8]](#ch64-ref-8)。KDC でのチケット発行と接続先サーバーの LSA による拒否判定の流れを[図64-6](#figure-64-tier-model-06)に示します。

<a id="figure-64-tier-model-06" name="figure-64-tier-model-06"></a>

![図64-6 ログオンの拒否は接続先の LSA が判定する](../images/64-tier-model-06.png)

**図64-6**　ログオンの拒否は接続先の LSA が判定する

[図64-6](#figure-64-tier-model-06)では、クライアントが TGS-REQ を送ると KDC はサービス チケットを返し、DC にはイベント `4769` が記録されるだけで、この段階ではログオン拒否の権利は判定されません。続いてクライアントが接続先サーバーへ AP-REQ を提示した時点で、接続先の LSA がログオンの種類ごとの権利を調べます。拒否の対象であればログオンを拒否し、接続先の Security ログにイベント `4625`（`0xC000015B`）を記録します。

実機で確かめる：[4.4.7節](#ch64-screen-verify-54-05-i-section)、[4.4.8節](#ch64-screen-verify-54-05-j-section)、[4.4.9節](#ch64-screen-verify-54-05-k-section)、[4.8 段階5の確認：Tier 間のログオンを拒否する設定と 4624・4625 の変化を確認する](#ch64-observe-tier-logon-deny)

<a id="ch64-logon-deny-rights-169eeba" name="ch64-logon-deny-rights-169eeba"></a>

#### 3.1.2 GPO で拒否を配るときの注意点と抜け道

拒否の権利は、どのコンピューターにどの GPO が届くかで効き方が決まります。そのため、GPO の配り方を誤ると、保護が届かない端末が残ったり、逆に必要な管理者まで締め出したりします。

> [!CAUTION]
> AD のプログラムはネットワーク ログオンで DC へアクセスするため[[7]](#ch64-ref-7)、Default Domain Controllers Policy や DC を置いた OU の GPO で、`SeDenyNetworkLogonRight` に幅広いグループを入れてはなりません。管理ツールの接続や GPO の取得まで拒否され、GPO を直す操作もできなくなるおそれがあります。

設計と配布で押さえるべき注意点は、次の3つです。

1つ目は、**GPO が届かないことによる保護の空白**です。ユーザー権利の割り当ては、接続先のコンピューターに適用される GPO で決まります。新しくドメインに参加させたコンピューターが既定の `Computers` コンテナーに置かれたままだと、専用 OU にリンクした拒否の GPO の対象にはなりません。ただし、ドメインやサイトにリンクした GPO は `CN=Computers` のコンピューターにも適用され得るため、配置先だけでは Tier 0 のログオンが成功するかどうかは決まりません。実効権利を確認し、`redircmp` で既定の作成先を管理下の OU へ変えるか、未分類の端末向け安全網としてドメインのルートにリンクする拒否 GPO と組み合わせます[[2]](#ch64-ref-2)。

安全網の GPO をドメインのルートに置くときは、[第63章 2.3節](63-ad-hardening.md#ch63-logon-restriction)の決まり（災害復旧で組み込みの `Administrator` が使えなくなるおそれを防ぐため、組み込みの `Administrator` を拒否する GPO はドメイン直下にリンクしない）を守ります。この決まりを守ったまま、Tier モデルでログオン拒否 GPO を届ける範囲は、次の2つで決めます。

- **OU 単位でのリンク（基本）**：Tier 0 の管理グループのログオンを拒否する GPO は、ドメイン直下ではなく、Tier 1・Tier 2 のメンバー サーバーやワークステーションの OU だけにリンクします。これにより、**`Domain Controllers` OU、DC 以外の Tier 0 資産（AD CS、Entra Connect、仮想化・バックアップ基盤など）の OU、および Tier 0 PAW の OU**には拒否 GPO 自体が届きません。
- **ドメイン直下に安全網の拒否 GPO を置く場合の除外方法**：`CN=Computers` など未分類のコンピューターを補う安全網としてドメインのルートへリンクする GPO（[3.3節](#ch64-tier-deployment-plan)の公開リポジトリでは `*- Tier Model Account Restrictions`）は、組み込みの `Administrator` 向け GPO とは別個に設け、リンクを無効にした状態で作って除外を確認してから有効にします[[14]](#ch64-ref-14)。ドメイン直下の GPO は配下のすべての OU へ継承されるため、`Domain Controllers` OU で継承をブロックする（ドメイン直下のほかの GPO まで届かなくなる）のではなく、次の手段で Tier 0 の資産と PAW を適用対象から除外します。
  - **DC への適用除外**：GPO のセキュリティ フィルター（ACL）で `Domain Controllers` と `Read-only Domain Controllers` に **`Apply group policy`（グループ ポリシーの適用）の明示的な拒否（Deny）**を設定します。明示的な拒否はリンクを「強制（Enforced）」にしても優先されるため、誤操作があっても DC へ適用されません[[14]](#ch64-ref-14)。
  - **DC 以外の Tier 0 資産および Tier 0 PAW への適用除外**：同じように Tier 0 サーバー／PAW のコンピューター グループへ `Apply group policy` の明示的な拒否を設定するか、公開リポジトリと同じように各 Tier 0 OU に専用の `Account Restrictions` GPO をリンクして5つの `SeDeny*LogonRight` を上書きします（ユーザー権利の割り当ては親 GPO と合算されず、下位 OU の設定で置き換わるためです[[14]](#ch64-ref-14)）。上書きに頼る場合は、ドメイン直下の GPO リンクを「強制（Enforced）」にしないでください（強制にすると親の GPO が優先され、Tier 0 の資産と PAW へ拒否が届いてしまいます）。
  - **組み込みの `Administrator`（RID 500）の扱い**：ユーザー権利の拒否では、グループへの拒否から特定のユーザーだけを外せません。組み込みの `Administrator` は既定で `Domain Admins` に属するため、**拒否の一覧に組み込みの `Administrator` を直接入れない**ことに加え、非常時のローカル復旧で RID 500 を残す必要がある安全網 GPO では `Domain Admins` ではなく**組み込みの `Administrator` を含まない専用の Tier 0 管理グループ（`Tier0Admins` や `Tier0Operators` など、[4.4.9節](#ch64-screen-verify-54-05-k-section)）**を拒否の対象にします（`Domain Admins` への拒否は、下位の層の OU にリンクした GPO で適用します）。

2つ目は、**許可と拒否の優先関係**です。あるアカウントが、同じ端末の実効ポリシーで `SeRemoteInteractiveLogonRight`（許可）と `SeDenyRemoteInteractiveLogonRight`（拒否）の両方に当たる場合、拒否が優先されます[[7]](#ch64-ref-7)。緊急用アカウント（break-glass）や自動化のアカウントが、DC や Tier 0 の機器に届く GPO の拒否の対象に入れ子のグループ経由で入っていると、必要なときに DC のコンソールでも使えなくなります。下位の層向けのログオン拒否 GPO には、入ったままで構いません。導入の前に、DC や Tier 0 に適用される GPO の拒否対象と、入れ子になったグループのメンバーを、入れ子をたどって確かめてください。

3つ目は、**接続先の OS の設定が改ざんされると、端末側の拒否では保護を保てないこと**です。拒否を判定するのは接続先の OS なので、攻撃者が接続先のローカル管理者の権限をすでに奪い、ローカルのセキュリティ ポリシーや[グループポリシー](../GLOSSARY.md#term-group-policy)の処理を改ざんしていれば、端末の側だけでは拒否を保てません。この限界を DC（KDC）の側で補うのが、次節の認証ポリシーとサイロです。GPO でログオン拒否を配るときの3つの注意点と対処を[図64-7](#figure-64-tier-model-15)に示します。

<a id="figure-64-tier-model-15" name="figure-64-tier-model-15"></a>

![図64-7 GPO で拒否を配るときの3つの失敗](../images/64-tier-model-15.png)

**図64-7**　GPO で拒否を配るときの3つの失敗

[図64-7](#figure-64-tier-model-15)のとおり、GPO でログオン拒否を配るときは、次の3点に注意が要ります。第1に、`Computers` コンテナーに置かれたコンピューターには OU の拒否 GPO が当たらないため、作成先の変更やドメイン ルートへの GPO リンクで補います。第2に、拒否は許可に優先するため、DC や Tier 0 の機器に届く拒否 GPO に入れ子のグループ経由で緊急用アカウントや自動化アカウントが入っていないか、導入前に入れ子をたどって確かめることが欠かせません（下位の層向けのログオン拒否 GPO には入ったままで構いません）。第3に、拒否を判定するのは接続先の OS 自身なので、その OS の設定が改ざんされると保護を保てず、KDC 側からの制御で補うことになります。

ドメイン直下に安全網のログオン拒否 GPO を置く場合の拒否対象と適用除外、および緊急用アカウントの扱いを[図64-8](#figure-64-tier-model-18)に整理します。

<a id="figure-64-tier-model-18" name="figure-64-tier-model-18"></a>

![図64-8 ドメイン直下のログオン拒否 GPO の除外方式と緊急用アカウントの扱い](../images/64-tier-model-18.png)

**図64-8**　ドメイン直下のログオン拒否 GPO の除外方式と緊急用アカウントの扱い

[図64-8](#figure-64-tier-model-18)のとおり、安全網の拒否 GPO では組み込みの `Administrator` を含む `Domain Admins` ではなく、専用の Tier 0 管理グループ（`Tier0Admins` など）を拒否の対象にし、リンクを「強制（Enforced）」にしません（`Domain Admins` への拒否は下位の層の OU にリンクした GPO で適用します）。この GPO は Tier 1・Tier 2 の端末と OU にだけ適用し、`Domain Controllers` と `Read-only Domain Controllers` はセキュリティ フィルターで `Apply group policy` を拒否して適用対象から除きます。DC 以外の Tier 0 サーバー OU と Tier 0 PAW OU も同様に `Apply group policy` の拒否か各 OU の専用 GPO による上書きで除きます。一方、緊急用アカウントは認証ポリシー・サイロ・スマート カード必須など接続元やサインイン方式を制限するポリシーだけから外し、下位の層の OU にリンクしたログオン拒否 GPO は適用したままにし、DC のコンソールに限って使います。ドメイン直下の安全網 GPO にも緊急用アカウントの拒否を適用する場合は、DC を適用対象から除外したうえで、組み込みの `Administrator` 以外の専用緊急用アカウントもその拒否対象の専用グループに含めます（[第65章 2.1.1節](65-paw-build-example.md#ch65-multi-paw-breakglass)）。

さらに詳しく：[3.3.2 展開の順序と作られるオブジェクト](#ch64-tier-deployment-plan-914c790)、[第47章 2.5節](47-security-settings.md#ch47-user-rights)

実機で確かめる：[4.3 段階1・2の確認：CN=Computers コンテナーへの GPO リンク拒否を確認する](#ch64-observe-computers-container-gpo)

<a id="ch64-kdc-auth-silos" name="ch64-kdc-auth-silos"></a>

### 3.2 認証ポリシーとサイロによる KDC での制限

前提：[1.4 守る原則：上の Tier の資格情報を下の Tier に置かない、管理は同じ Tier の端末から行う](#ch64-boundary-controls)、[2.4 段階4 監査モードでログオンを制限する](#ch64-stage4-audit)

[3.1節](#ch64-logon-deny-rights)の拒否は、接続先の端末が判定します。これに対して、認証ポリシーとサイロは、チケットを発行する KDC が判定します。端末の設定を改ざんされても、DC が条件を満たさない要求にチケットを出さなければ、上位のアカウントは使えません。

<a id="ch64-kdc-auth-silos-975b1f4" name="ch64-kdc-auth-silos-975b1f4"></a>

#### 3.2.1 TGT とサービス チケットの発行条件

認証ポリシー（Authentication Policy）とサイロ（Authentication Policy Silo）は、ドメイン機能レベル（DFL）が Windows Server 2012 R2 以上のドメインで利用できます。接続先の端末ではなく、**KDC が TGT やサービス チケットを発行する時点**で条件を判定する仕組みです[[10]](#ch64-ref-10)。サイロは、ユーザー、コンピューター、サービスのアカウントをまとめる単位で、アカウントは1つのサイロにしか属せません。サイロに属するアカウントのサインインでは、所属するサイロを示すクレームがチケットに加わります[[10]](#ch64-ref-10)[[11]](#ch64-ref-11)。Kerberos Armoring（FAST）との関係は[第31章 3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims)で解説しています。サイロ、認証ポリシー、KDC の関係と判定結果を[図64-9](#figure-64-tier-model-08)に示します。

<a id="figure-64-tier-model-08" name="figure-64-tier-model-08"></a>

![図64-9 認証ポリシーとサイロの関係と判定の場所](../images/64-tier-model-08.png)

**図64-9**　認証ポリシーとサイロの関係と判定の場所

[図64-9](#figure-64-tier-model-08)のとおり、サイロが対象アカウントをまとめ、サイロに紐づく認証ポリシーが TGT の有効期間、サインインできるデバイス、サービス チケットの発行条件という3つの条件を定めます。たとえば Tier 0 の PAW のグループに属するコンピューターから要求されたときだけ TGT を発行する、といった条件を KDC がチケット発行の時点で判定します。条件を満たさない要求は、強制モードなら拒否して記録され、監査モードなら発行したうえで記録が残ります（TGT はイベント `105` と `305`、サービス チケットは `106` と `306`）。

認証ポリシーでは、割り当てたアカウントについて、主に次の3つを制御できます[[10]](#ch64-ref-10)[[11]](#ch64-ref-11)。

1. **TGT の有効期間の短縮（`UserTGTLifetimeMins`）**: ドメインの Kerberos ポリシー（既定10時間。`Protected Users` のメンバーは4時間）より短い時間（例：Tier 0 の管理者に120分）をアカウント単位で強制します。ポリシーを強制すると、DC は設定した有効期間の、更新できない TGT を返します（ドメインの TGT の有効期間のほうが短ければ、そちらになります）。
2. **ユーザーがサインインできるデバイスの制限（`UserAllowedToAuthenticateFrom`）**: Kerberos Armoring（FAST）で保護されたデバイスの TGT と、複合 ID（compound identity）のクレームを使って接続元端末を判定します。「Tier 0 の PAW のグループに属するコンピューターから要求された場合だけ TGT を発行する」といった条件を、セキュリティ記述子定義言語（SDDL）の式で KDC に評価させます。
3. **サービス チケットの発行条件（`ComputerAllowedToAuthenticateTo` など）**: 認証される側のアカウント（コンピューターやサービス）のポリシーに、そこへ認証してよいユーザーやデバイスの条件を書きます。たとえば、Tier 0 のサーバーのコンピューター アカウントに、Tier 0 のサイロに属する主体だけを許す条件を設定すると、それ以外の主体には、KDC がそのサーバー宛てのサービス チケットを発行しません。なお、`UserAllowedToAuthenticateTo` は、ユーザー アカウントで動くサービスへ認証してよい主体を決める設定で、ユーザーの接続先を制限する設定ではありません[[10]](#ch64-ref-10)。

実機で確かめる：[4.5 段階4の確認：認証ポリシーとサイロがフォレスト共通の構成 NC に保存されることを確認する](#ch64-observe-authn-policy-config-ad)、[4.6 段階4の確認：Kerberos Armoring（EnableCbacAndArmor）が無効のままだとデバイス条件を評価できない前提を確認する](#ch64-observe-cbac-and-armor-reg)、[4.7 段階4の確認：監査モードの認証ポリシーとサイロの条件・割り当てを ADAC で確認する](#ch64-observe-kdc-auth-silos)

<a id="ch64-kdc-auth-silos-0d9d293" name="ch64-kdc-auth-silos-0d9d293"></a>

#### 3.2.2 KDC の判定が届かない経路

認証ポリシーとサイロの判定は、主に新しい TGT とサービス チケットの発行時に行われます。判定を通らない経路があるので、有効にしただけでは、すべての認証が制限されるわけではありません。強制モードでの経路ごとの挙動と、組み合わせる対策は次のとおりです[[10]](#ch64-ref-10)[[11]](#ch64-ref-11)。

| 認証・アクセスの経路 | 認証ポリシー／サイロ強制時の挙動 | 設計・監査で組み合わせる対策 |
|---|---|---|
| 新規の Kerberos TGT 要求（AS-REQ） | KDC がデバイス条件などを評価し、不一致なら拒否して DC の `AuthenticationPolicyFailures-DomainController` ログにイベント `105`（監査モードなら `305`）を記録する[[10]](#ch64-ref-10)[[16]](#ch64-ref-16) | 全 DC で該当 Operational ログを有効化して収集する |
| NT LAN Manager（NTLM）認証 | アクセス制御条件が設定されたユーザーは NTLM でデバイス条件を証明できないため、既定では DC での NTLM 検証が拒否されイベント `101` が記録される（認証ポリシーの `UserAllowedNTLMNetworkAuthentication` を設定したアカウントは例外）[[10]](#ch64-ref-10) | Protected Users への加入も併用し、クライアント側でも NTLM 秘密の生成を抑止する |
| 端末にキャッシュされたログオン資格情報 | DC へ問い合わせずに端末ローカルのキャッシュ検証だけで対話型サインインが成立する場合があり、その場合 `klist` のチケットは0枚だがローカル画面には入れる | PAW 以外の端末での GPO ログオン拒否権（`SeDenyInteractiveLogonRight`）およびキャッシュログオン回数制限を併用する |
| 相対識別子（RID）が 500 のドメイン組み込み `Administrator` | ポリシーやサイロを割り当てても、仕様上、常に**認証ポリシーの対象から除外される**[[11]](#ch64-ref-11) | RID 500は日常管理に使わず、長大な秘密で緊急用に厳重保管し、使用時はイベントで即時検知する |
| LDAP シンプルバインド／証明書マッピングなどの別経路 | TGT 発行時のデバイス Armoring とは判定経路が異なる | [LDAP 署名](../GLOSSARY.md#term-ldap-signing)・チャネルバインディングトークン（[CBT](../GLOSSARY.md#term-ldap-channel-binding)）強制（[第18章 2.4節](18-ldap-security.md#ch18-channel-binding)）と[強い証明書マッピング](../GLOSSARY.md#term-strong-certificate-mapping)（[第58章 2.2節](58-certificate-account-mapping.md#ch58-candidate-binding)）を併用する |

表に挙げた経路を、KDC の判定が届くものと届かないものに分けて[図64-10](#figure-64-tier-model-17)に示します。

<a id="figure-64-tier-model-17" name="figure-64-tier-model-17"></a>

![図64-10 KDC の判定が届く経路と届かない経路](../images/64-tier-model-17.png)

**図64-10**　KDC の判定が届く経路と届かない経路

[図64-10](#figure-64-tier-model-17)から分かるとおり、KDC の判定が直接働くのは新規の TGT 要求と NTLM 認証の2つです。新規の TGT 要求では KDC がデバイス条件などを評価して不一致なら拒否しイベント `105`（監査モードは `305`）を記録し、NTLM 認証ではデバイス条件を証明できないため、既定では DC が拒否して `101` を記録します（`UserAllowedNTLMNetworkAuthentication` を設定したアカウントは例外です）。一方、キャッシュされたログオン資格情報、組み込みの RID 500、LDAP シンプルバインド、証明書マッピングといった別経路には、この判定が届きません。これらには GPO によるログオン拒否やキャッシュ制限、RID 500の緊急時限定運用、LDAP 署名・CBT 強制、強い証明書マッピングをそれぞれ組み合わせます。

サービス チケットの条件（[3.2.1節](#ch64-kdc-auth-silos-975b1f4)の3つ目）に合わない要求は、強制モードではイベント `106`、監査モードでは `306` として記録されます[[10]](#ch64-ref-10)。監査モードの `305` で、強制したときに拒否される利用者とデバイスを前もって洗い出せます（監査と強制の切り替えによるイベント `305`／`105` の実機比較は[4.9節](#ch64-observe-auth-policy-enforce)にあります）。

このように、ログオン先と認証の分離に使う仕組みは、それぞれ別の段階で働きます。[1.4節](#ch64-boundary-controls)の整理のとおり、ユーザー権利の割り当て（接続先の端末の LSA）と `Protected Users`（クライアントでの資格情報キャッシュ抑止と NTLM 禁止、[第60章 2.4節](60-privileged-access.md#ch60-protected-users)）を基盤にし、その上に接続元の端末を制限する仕組みとして新規導入では認証ポリシーとサイロ（KDC でのチケット発行制限）を重ねます（以前に導入した環境では、認証ポリシーとサイロの代わりに、Windows ファイアウォールと IPsec で接続元を制限している例があります：[第52章 2.7節](52-ipsec-policy.md#ch52-isolation-design)、[第65章 2.6節](65-paw-build-example.md#ch65-s05-network)）。これらの仕組みがどの段階で働くかを[図64-11](#figure-64-tier-model-09)に示します。

<a id="figure-64-tier-model-09" name="figure-64-tier-model-09"></a>

![図64-11 ログオン先と認証を制御する仕組みが働く場所](../images/64-tier-model-09.png)

**図64-11**　ログオン先と認証を制御する仕組みが働く場所

[図64-11](#figure-64-tier-model-09)のように、ログオン先と認証の分離に使う3つの仕組みは、認証の流れの中で互いに異なる段階で働きます。認証ポリシーとサイロは KDC がチケットを発行する時点、Protected Users はクライアントが資格情報を扱う時点、ユーザー権利の割り当ては接続先の端末がログオンを受ける時点で働きます。基盤の上に重ねることで、認証ポリシーの判定の外にある経路にも制限が及びます。

さらに詳しく：[3.3.2 展開の順序と作られるオブジェクト](#ch64-tier-deployment-plan-914c790)、[第31章 3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims)

実機で確かめる：[4.9 段階4・5の確認：認証ポリシーとサイロの監査（305）と強制（105）の動作を確認する](#ch64-observe-auth-policy-enforce)

<a id="ch64-tier-deployment-plan" name="ch64-tier-deployment-plan"></a>

### 3.3 手作業の最小構成と公開リポジトリ（ActiveDirectoryTierModel）

前提：[2.1 段階1 現状の棚卸し](#ch64-deployment-prerequisites)、[3.1 ユーザー権利の割り当てによるログオン拒否の仕組み](#ch64-logon-deny-rights)、[3.2 認証ポリシーとサイロによる KDC での制限](#ch64-kdc-auth-silos)

[3.1節](#ch64-logon-deny-rights)と[3.2節](#ch64-kdc-auth-silos)で解説した制御は、既存の OU 構造に合わせて手作業で最小限に組むことも、Microsoft の公開リポジトリ `ActiveDirectoryTierModel` を使って一括展開することもできます。公開リポジトリのスクリプトは計画モードでの事前検証を既定とし、OU・グループ・ACL・GPO・サイロを定義データから一貫して展開します。

<a id="ch64-tier-deployment-plan-bd3fcc7" name="ch64-tier-deployment-plan-bd3fcc7"></a>

#### 3.3.1 リポジトリの目的と計画モード

OU の階層、役割のグループ、ACL の委任、ログオンを拒否する GPO、認証ポリシーとサイロを手作業で設計して作ると、ACE の設定漏れやグループ名の不一致が起きやすいです。GitHub のリポジトリ `microsoft/ActiveDirectoryTierModel` は、Tier 0／Tier 1／Tier 2 の標準の構成を、PowerShell のスクリプトと構成データ（JSON の定義、GPO のバックアップ、管理用テンプレートである ADMX／ADML）から展開する宣言的なフレームワークとして提供されています[[2]](#ch64-ref-2)[[1]](#ch64-ref-1)。

公開リリース v2.1.0の構成には、次の特徴があります[[2]](#ch64-ref-2)[[14]](#ch64-ref-14)[[15]](#ch64-ref-15)。

1. **計画モードが既定**: 展開のスクリプト `Deploy-TierModel.ps1` は、`-ConfirmApply` を付けない限り AD へ書き込みません。前提条件を確かめ、既存の環境と比べて作成・更新・リンクの予定（Deployment Plan）を出力するだけです。実行時は必須パラメーターの `-PreferredDc` で操作先の DC を指定してください。実行には PowerShell 7以降、ActiveDirectory と GroupPolicy のモジュール、Domain Admins の権限が要ります（Windows PowerShell 5.1は対象外です）。
2. **範囲を限定した展開**: `-FullDeployment` による一括の展開のほかに、`-OuOnly`、`-GroupOnly`、`-UserOnly`、`-OuAclsOnly`、`-GposOnly`、`-AdmxOnly` で段階ごとに適用できます。
3. **任意の機能の選択**: `-IncludeMsa`、`-IncludeGmsa`、`-IncludeDmsa`、`-IncludeWinLaps` で、各種のサービス アカウントと Windows LAPS の委任を加えられます。`-IncludeAuthSilos`（v2.0.0で追加）は認証ポリシーとサイロを作り、`-EnableAuditing` は Sentinel での監視に向けて、ドメインのルートに監査のエントリ（[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL））を設定します。これらは標準の `-FullDeployment` には含まれません。
4. **監査のスクリプト**: 同じ範囲の指定で `Audit-TierModel.ps1` を実行すると、展開した構成と現状の差分を、AD を変更せずに報告します（[3.4.1節](#ch64-tier-drift-audit-6a9a475)）。

展開スクリプトと監査スクリプト、そして構成データの関係を[図64-12](#figure-64-tier-model-10)に示します。

<a id="figure-64-tier-model-10" name="figure-64-tier-model-10"></a>

![図64-12 展開スクリプトと監査スクリプトの役割](../images/64-tier-model-10.png)

**図64-12**　展開スクリプトと監査スクリプトの役割

[図64-12](#figure-64-tier-model-10)のとおり、展開スクリプトと監査スクリプトはいずれも JSON の構成、GPO のバックアップ、ADMX のテンプレートという共通の構成データを読み込みます。展開スクリプトは既定では計画を出力するだけで、`-ConfirmApply` を付けたときだけ AD へ書き込みます。監査スクリプトは構成データと AD の現状を比較し、AD を変更せずに差分を報告します。

実機で確かめる：[4.4.1 管理者の PowerShell 7のバージョンとスクリプトの構成](#ch64-screen-verify-54-05-a-section)、[4.4.2 計画モードの実行の先頭（前提条件の検査と Phase 1 の予定）](#ch64-screen-verify-54-05-d-section)、[4.4.3 計画の要約（Action の件数）](#ch64-screen-verify-54-05-e-section)

<a id="ch64-tier-deployment-plan-914c790" name="ch64-tier-deployment-plan-914c790"></a>

#### 3.3.2 展開の順序と作られるオブジェクト

`-FullDeployment` で構成が作られる順序と、展開後に加える作業を[図64-13](#figure-64-tier-model-02)に示します。

<a id="figure-64-tier-model-02" name="figure-64-tier-model-02"></a>

![図64-13 ActiveDirectoryTierModel の展開フェーズと構成対象](../images/64-tier-model-02.png)

**図64-13**　ActiveDirectoryTierModel の展開フェーズと構成対象

[図64-13](#figure-64-tier-model-02)にまとめた流れでは、`Deploy-TierModel.ps1` の `-FullDeployment` が Phase 1から Phase 6までを順に実行し、その後に任意の機能の追加や現状との差分監査へと続きます。後の Phase が前の Phase で作られたオブジェクトを参照するため、実行の順序には意味があります。各 Phase で作成・構成される対象は、次の表のとおりです[[2]](#ch64-ref-2)[[14]](#ch64-ref-14)[[15]](#ch64-ref-15)。

| フェーズ | 作成・構成される主な対象 | セキュリティ設計上の役割 |
|---|---|---|
| **Phase 1: OU 構造** | ドメインのルートに `Tier Model Administration` の OU を作り、その下の `Tier 0`／`Tier 1`／`Tier 2` に、それぞれ `Tier N Accounts`、`Tier N Groups`、`Tier N PAW Devices`、`Tier N Service Accounts` を置く（ほかに `PAW Staging`、`PAW VPN Accounts`）。管理される側の OU はドメインのルートに置く（`Tier 0 Member Servers`、`Tier 1 Member Servers` と各 `Server Staging`、`Tier 2 End-User Accounts`／`Devices`／`Groups`、`Tier Model Computer Quarantine`）[[18]](#ch64-ref-18) | 管理する主体と管理される資産を層ごとに分け、ACL の継承と GPO のリンクの境界を一致させる |
| **Phase 2: セキュリティ グループ** | 各 Tier の管理者ロールグループ、PAW／サーバー／端末の資産グループ、ドメイン参加委任用グループ、ログオン拒否対象を集約するグループ | 個人アカウントを直接 ACL や GPO に書かず、役割グループ経由で権限と制限を付与する（[第34章 2.5節](34-security-principals.md#ch34-group-scopes)） |
| **Phase 3: ドメイン参加用のアカウント** | PAW、Tier 1 のサーバー、Tier 2 の端末を所定の OU へドメイン参加させる専用のユーザー アカウント3つ（`svc-pawdomainjoin`、`svc-t1srvdomainjoin`、`svc-t2euddomainjoin`）。無効の状態で作られ、自動の展開に使うときだけ有効にする | ドメイン参加の作業に Domain Admins を使わせず、層ごとの対象 OU に対する最小の権限だけで参加させる |
| **Phase 4: OU の ACL 委任** | 各サブ OU に対するユーザー管理・グループ管理・コンピューター管理などのきめ細かな ACE 付与 | Tier 1 管理者が Tier 1 配下だけを、Tier 2 ヘルプデスクが Tier 2 配下だけを操作でき、上位 OU へ一切書き込めない状態を構築する |
| **Phase 5: GPO 作成・インポート・リンク** | 各 OU への GPO の作成とリンク。ログオンの拒否と制限付きグループを設定する Account Restrictions の GPO は、Tier 0／Tier 1 のサーバー、Tier 2 の端末、PAW の OU でリンクが有効になる。DC の OU には[高度な監査ポリシー](../GLOSSARY.md#term-advanced-audit-policy)の GPO がリンクされる。セキュリティ ベースラインなどの多くの GPO は、リンクを無効にした状態で置かれる | 上位 ID の下位端末へのログオン拒否と、層ごとのセキュリティ設定・監査設定を適用する |
| **Phase 6: ADMX／ADML** | [SYSVOL](../GLOSSARY.md#term-sysvol) 上の [Central Store](../GLOSSARY.md#term-central-store) への管理用テンプレートの配置。監査のスクリプトはファイルの有無とハッシュを比べる | GPO が参照する管理用テンプレートをそろえる |

表の Phase 1が作る OU を、管理する側と管理される側に分けて[図64-14](#figure-64-tier-model-11)に示します。

<a id="figure-64-tier-model-11" name="figure-64-tier-model-11"></a>

![図64-14 展開される OU の構造](../images/64-tier-model-11.png)

**図64-14**　展開される OU の構造

[図64-14](#figure-64-tier-model-11)から読み取れるように、ドメインのルート配下に管理する側の `Tier Model Administration` と管理される側の各 OU が分かれて配置されます。`Tier Model Administration` では Tier 0・1・2ごとに `Accounts`、`Groups`、`PAW Devices`、`Service Accounts` の OU を持ち、同じ番号の Tier に属する管理対象（`Tier 0 Member Servers`、`Tier 1 Member Servers` とそれぞれの `Server Staging`、`Tier 2 End-User Accounts`／`Devices`／`Groups`）を管理します。これに加えて、管理用の一時領域として `PAW Staging` と `PAW VPN Accounts`、隔離先として `Tier Model Computer Quarantine` が設けられます。

任意の機能は、この6つの Phase の後に加わります。`-IncludeMsa`／`-IncludeGmsa`／`-IncludeDmsa` は、各 Tier の `Service Accounts` の OU で、管理者のグループにそれぞれの種類のサービス アカウントを作成・管理させる ACL の委任を加えます（アカウント自体は作りません）。`-IncludeWinLaps` は、LAPS の読み取りやリセットの委任と、LAPS の GPO の `ADPasswordEncryptionPrincipal` を設定します[[15]](#ch64-ref-15)[[22]](#ch64-ref-22)。

`-IncludeAuthSilos` は、Tier 0／Tier 1／Tier 2 の管理者用と Tier 2 の端末（End-User Device、EUD）用に、認証ポリシーとサイロを4つずつ作ります。どれも監査モード（`Enforce` が `False`）で作られ、TGT の有効期間は Tier 0 が120分、Tier 1 が240分、Tier 2 が360分で、Tier 2 EUD はドメインの既定のままです。認証ポリシーのサインイン元条件（`UserAllowedToAuthenticateFrom`）には各 Tier のデバイス グループを許可する SDDL 式が設定され、サイロ自体には展開時点で対象デバイス グループ内のコンピューター アカウントだけが登録されます[[2]](#ch64-ref-2)[[16]](#ch64-ref-16)。特権ユーザーとサービス アカウントは展開スクリプトではサイロへ自動登録されないため、補助スクリプト（`optional/Update-TierModelMembership.ps1`）で認証ポリシーを直接割り当てるか、直接割り当てを消したうえで運用者がサイロへ登録します（両方重ねて設定することは避けます）[[16]](#ch64-ref-16)。

Phase 5で作成される Account Restrictions の GPO では、サーバーの OU には自分の Tier の管理者を除く上位・下位の Tier の管理グループへのログオン拒否が設定され、端末の OU には自分の Tier の管理者を除く上位の Tier への拒否が設定されます（[4.4.9節](#ch64-screen-verify-54-05-k-section)）。2つの制限 GPO がどの Tier の管理グループを拒否対象に入れるかを[図64-15](#figure-64-tier-model-14)に示します。

<a id="figure-64-tier-model-14" name="figure-64-tier-model-14"></a>

![図64-15 制限 GPO が拒否する Tier の管理グループ](../images/64-tier-model-14.png)

**図64-15**　制限 GPO が拒否する Tier の管理グループ

[図64-15](#figure-64-tier-model-14)で比べると、Tier 1 のサーバーの OU に当てる制限 GPO は Tier 0 と Tier 2 の管理グループを拒否し、Tier 2 の端末の OU に当てる制限 GPO は Tier 0 と Tier 1 の管理グループを拒否します。自分の Tier については管理者を拒否せず、自分の Tier の VPN 用グループだけを拒否対象に含めます。

<a id="ch64-manual-vs-public-impl" name="ch64-manual-vs-public-impl"></a>

#### 3.3.3 手作業の最小構成と公開リポジトリの使い分け

すべての環境で `ActiveDirectoryTierModel` をそのまま実行できるわけではありません。日本語版の Windows Server で作成したドメインは公開リポジトリの `en-US` 前提を満たさず（[2.1.1節](#ch64-deployment-prerequisites-c99cf81)）、既存の OU 構造を大きく組み替えられない環境や、侵害からの追い出し時に Tier 0 だけを急いで保護する場面でも、手作業の最小構成が現実的です。両者の違いは次のとおりです。

| 比較項目 | 手作業の最小構成 | 公開リポジトリ（`ActiveDirectoryTierModel`） |
| --- | --- | --- |
| **向いている環境・場面** | 日本語版 OS のドメイン、既存 OU を大きく変えられない環境、まず Tier 0 だけを保護したい場合、追い出し時の短縮手順（[3.5節](#ch64-eviction-abbreviated-rollout)） | 英語（`en-US`）環境で、Tier 0〜2 の標準 OU・役割グループ・ACL・GPO・ADMX を新規または大規模に一括展開したい場合 |
| **最小限そろえる要素** | Tier 0 用の管理アカウント・役割グループ・PAW（2台以上）、メンバー サーバー（Tier 0 以外の層）とワークステーションの OU へ適用するログオン拒否 GPO（`Domain Admins`・`Enterprise Admins`・Tier 0 管理グループに5種、`Administrators` は非ローカルの3種のみ。DC・AD CS・Entra Connect などの Tier 0 資産と PAW の OU は除外。詳細は[第63章 2.3節](63-ad-hardening.md#ch63-logon-restriction)）、`Protected Users` への段階的編入、接続元の端末の制限として新規導入なら認証ポリシーとサイロ | Phase 1〜6 の OU・グループ・ドメイン参加アカウント・OU 委任 ACL・各種 GPO・ADMX／ADML と任意のオプション（`-IncludeAuthSilos`、`-IncludeWinLaps` など） |
| **強みと注意点** | 既存設計への影響が小さく、必要な範囲からすぐ強制できる。一方、手作業ゆえに拒否対象の漏れや GPO リンク順の誤りを防ぐ点検一覧が必須 | 宣言的な計画モードと `Audit-TierModel.ps1` による差分監査が使える。一方、前提条件（PowerShell 7、Pester 5.x、`en-US`）や子ドメインの既知 Issue を事前確認する必要がある |

手作業の最小構成を採る場合でも、公開リポジトリの JSON 定義や Account Restrictions GPO の拒否対象一覧（[4.4.9節](#ch64-screen-verify-54-05-k-section)）は設計の参照基準として活用できます。

実機で確かめる：[4.4 段階3・6・7の確認：Tier の展開計画と適用結果を確認する](#ch64-observe-tier-deployment-plan)

<a id="ch64-tier-drift-audit" name="ch64-tier-drift-audit"></a>

### 3.4 構成のずれの検出

前提：[2.5 段階5 強制に切り替える](#ch64-staged-enforcement)、[2.7 段階7 構成のずれを管理する運用へ移る](#ch64-stage7-drift)

導入した時点で境界ができていても、運用中の変更で少しずつ崩れます。展開した構成から実際の構成がずれることを、構成ドリフトと呼びます。展開スクリプトの再実行や監査スクリプトでは検査しきれないメンバー変化や余分な ACE があるため、不変条件を継続して監視する仕組みが要ります。

<a id="ch64-tier-drift-audit-6a9a475" name="ch64-tier-drift-audit-6a9a475"></a>

#### 3.4.1 再実行と監査のスクリプトで確かめられる範囲

`Deploy-TierModel.ps1` を後から再実行すると、すでにある OU、グループ、ユーザー、GPO の作成は飛ばされます。再実行では、OU の ACL はグループの ACE が1つでもあれば委任を飛ばす存在確認にとどまり、個々の権利の突き合わせは行いません。GPO のリンク順が違っていても警告を出すだけで、既存の順序をそのまま維持します。後から追加された余分な ACE もそのまま残ります[[22]](#ch64-ref-22)。そのため、スクリプトがエラーなく再実行できても、環境の権限と設定が初めの状態に保たれているとは言えません。

差分を調べるには、`Audit-TierModel.ps1` を使います。このスクリプトは AD を変更せず、OU（削除防止と継承のブロックを含む）、グループ、ユーザー、GPO の有無とリンクと順序、OU の委任の ACE の有無、ADMX のハッシュ、任意で LAPS や各種サービス アカウントの委任を、構成データと比べて報告します。出力はコンソールの要約のほか、JSON、HTML、NUnit の XML で得られます[[17]](#ch64-ref-17)。ただし、グループのメンバーの変化や、期待していない余分な ACE は、検査の対象に入っていません[[17]](#ch64-ref-17)。たとえば、運用中にだれかが Tier 0 の OU や GPO に許可の ACE を1行加えたり、Tier 0 の管理者グループへ一般のアカウントを一時的に加えて戻し忘れたりしても、展開と監査のスクリプトだけでは見つかりません。再実行と監査スクリプトが確かめられる範囲と、どちらの検査にも入らない変化を[図64-16](#figure-64-tier-model-13)に示します。

<a id="figure-64-tier-model-13" name="figure-64-tier-model-13"></a>

![図64-16 再実行と監査のスクリプトが確かめる範囲](../images/64-tier-model-13.png)

**図64-16**　再実行と監査のスクリプトが確かめる範囲

[図64-16](#figure-64-tier-model-13)のとおり、展開スクリプトの再実行はすでに存在するオブジェクトを飛ばすだけで、後から足された余分な ACE を消す処理はありません。監査スクリプトは OU、グループ、ユーザー、GPO、OU の委任 ACE の有無、ADMX のハッシュを構成データと比較しますが、グループのメンバー変化や期待していない余分な ACE は検査の対象外です。どちらの検査にも入らない変化は、[3.4.2節](#ch64-tier-drift-audit-235fdc7)の条件を定期的に確かめて見つけます。

実機で確かめる：[4.4.5 展開の結果（Errors と Converged）](#ch64-screen-verify-54-05-g-section)

<a id="ch64-tier-drift-audit-235fdc7" name="ch64-tier-drift-audit-235fdc7"></a>

#### 3.4.2 継続して確かめる条件

スクリプトの検査の外にある条件は、定期的な読み取りのスクリプトとイベントの監視で確かめます。Tier モデルを導入した後も、構成ドリフトの監視、特権の操作の監査、層をまたぐ使用の検出を続ける必要があります[[1]](#ch64-ref-1)。`5136` などのディレクトリの変更のイベントは、監査ポリシーと対象の SACL がそろって初めて記録されます（[第62章 2.3.4節](62-security-attacks-defense-tier-model.md#ch62-detection-and-correlation-ee228a9)）。確かめる条件とデータの出どころ、崩れていた場合に起きるリスクは次のとおりです[[1]](#ch64-ref-1)[[4]](#ch64-ref-4)。

| 検証する不変条件 | 確認するデータ源・イベント | 構成ドリフトが見つかった場合のリスク |
|---|---|---|
| **1. Tier 0 主体の露出ゼロ** | Tier 1／Tier 2 ホストのイベント `4624`（Logon Type 2, 10, 3など）に Tier 0 アカウントの[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）が現れないこと | 1回でも侵害端末に対話ログオンした時点で、その Tier 0 アカウントの資格情報は露出したものとして更新が必要になる |
| **2. 特権グループと Tier 0 OU のメンバーの範囲** | `Domain Admins` などの保護グループや Tier 0 管理グループに、Tier 1／2のアカウントや用途不明のサービス ID が混入していないこと（イベント `4728`/`4732`/`4756`） | 常設特権の肥大化と境界の崩壊につながる |
| **3. 上位 OU・GPO・AdminSDHolder の ACL 整合** | Tier 0 の OU、DC 向け GPO、`CN=AdminSDHolder,CN=System,...`、ドメインルートの Owner と DACL に下位主体への書き込み・委任 ACE がないこと（イベント `5136`） | 下位 Tier からコントロール プレーンへの直接昇格経路（DCSync 権付与や GPO 改ざん）になる |
| **4. 拒否 GPO とサイロの実効適用** | Tier 1／2の OU で継承ブロックやリンク無効化がされておらず、新規コンピューターが未保護コンテナーに放置されていないこと | 制限 GPO の未適用端末が上位管理者の踏み台として悪用される |
| **5. 周辺 Tier 0 基盤の境界一致** | AD CS テンプレート ACL、Entra Connect サーバー、DC の仮想化ホスト・バックアップ基盤の管理者 ID が Tier 1／2と共用されていないこと | AD 内の OU 分離を迂回してコントロール プレーンを掌握される |

点検の単位は、グループの名前ではなく「どの ID が、どの管理端末から、どのリソースを操作できるか」です。たとえば DC の管理者が分離されていても、その DC を載せる仮想化基盤やバックアップの管理を下位の層の ID が行えるなら、管理境界はそろっていません[[1]](#ch64-ref-1)[[4]](#ch64-ref-4)。AD 上の OU・GPO・サイロに加え、周辺基盤の権限一覧も同じ表に載せます。入れ子のグループは、差分が見つかったときにどの所属を直すべきか分かるよう、直接の所属と入れ子を解いた後の所属を分けて記録します。

実機で確かめる：[4.2 段階1の確認：既存の特権グループと認証ポリシーを確認する](#ch64-deployment-prerequisites-308bdaa)

<a id="ch64-eviction-abbreviated-rollout" name="ch64-eviction-abbreviated-rollout"></a>

### 3.5 追い出しのときの短縮した進め方

前提：[1.1 この章で分かること](#ch64-overview-7fc4fe9)、[2.1 段階1 現状の棚卸し](#ch64-deployment-prerequisites)

第2部の7段階は平常時の計画的な導入を前提にしています。これに対して、すでにコントロール プレーンが侵害された環境で稼働中のディレクトリから攻撃者を計画的に追い出す場合（[第66章 1.2節](66-post-compromise-forest-recovery.md#ch66-coordinated-eviction-d29f2da)）は、インターネットから切断した直後にその日だけ使う一時的な特権アカウントを作り、先に DC を入れ替えます（新 DC の追加・[FSMO](../GLOSSARY.md#term-fsmo) の移行・旧 DC と RODC の降格と廃棄、および 1回目の `krbtgt` リセット。[第66章 2.4節](66-post-compromise-forest-recovery.md#ch66-stage5-replace-dcs)）。続いて回復の段階5「安全な管理環境を作り直す」（[第66章 2.5節](66-post-compromise-forest-recovery.md#ch66-post-recovery-hardening)）では、依存するサービスやスケジュール タスクの切り替え、特権を外せるサービス アカウントの特権グループ除外、および特権を残すサービス アカウントの作り直しを先に済ませたうえで、監査の待機期間を省いて **Tier 0 だけに限定した最小のログオン拒否 GPO を直ちに強制**します。

追い出しでは、攻撃者に気づかれて永続化を追加されないよう計画を秘匿する必要があり、関係者と連絡手段が限られます（[第66章 1.5節](66-post-compromise-forest-recovery.md#ch66-oob-comms-and-secrecy)）。部門・拠点と調整する Tier 1・Tier 2 の整備は切断前後には行えないため、完了条件の「**下位の層に攻撃者が残っていても、DC と Tier 0 を再び奪えない状態**」を優先し、Tier 1・Tier 2 は再接続後へ送ります。

平常時の7段階のうち、追い出しでどれを Tier 0 に縮め、どれを省き、どれを再接続後へ送るかの対応は次のとおりです。

| 平常時の段階 | 追い出し時の扱い | 対応する回復工程 |
| --- | --- | --- |
| **段階1 現状の棚卸し** | Tier 0 の特権グループと高リスク経路の洗い出しに縮める | [第66章 2.1節](66-post-compromise-forest-recovery.md#ch66-containment-recovery-choice)（気付かれないように調べる） |
| **段階2 Tier 0 の範囲を決める** | Tier 0 資産（DC・AD CS・Entra Connect・仮想化／バックアップ等）の最小範囲と、接続元・サインイン方式の制限ポリシーから外す緊急用アカウント（break-glass）の設計に縮める（下位の層へのログオン拒否 GPO は適用したままにする。[第65章 2.1.1節](65-paw-build-example.md#ch65-multi-paw-breakglass)） | [第66章 2.2節](66-post-compromise-forest-recovery.md#ch66-eviction-prep)（準備する） |
| **段階3 管理アカウントと PAW を用意する** | 公式のクリーン メディアから構築した Tier 0 用 PAW（2台以上）は、切断前にドメイン参加の直前まで構築し（[第65章 2.3節](65-paw-build-example.md#ch65-s02-device)。AD 側の OU・GPO・LAPS の設定は切断後に行う）、切断と DC の入れ替えの直後に PAW のドメイン参加と人が使う新しい Tier 0 管理アカウントの作成・`Protected Users` への追加を行う | [第66章 2.2節](66-post-compromise-forest-recovery.md#ch66-eviction-prep)（PAW 構築）・[2.5.1節](66-post-compromise-forest-recovery.md#ch66-hardening-tactical)（PAW 参加とアカウント作成） |
| **段階4 監査モードでログオンを制限する** | 認証ポリシーとサイロは監査モードでの作成と割り当てまでを回復の段階5で行ってよいが、業務サイクルを通じたイベント `305` の観測と強制への切り替えは再接続後へ先送りする。一方、ログオン拒否 GPO の対象調査（ログオンの種類 `4`・`5` を中心とした `4624` 確認：確認項目は[第63章 2.3節](63-ad-hardening.md#ch63-logon-restriction)）と、特権を持つサービス アカウントに特権が要るかどうかの見極めは切断前の準備へ移す | [第66章 2.2節](66-post-compromise-forest-recovery.md#ch66-eviction-prep)（事前の `4624` 調査とサービス アカウント確認）・[2.5.1節](66-post-compromise-forest-recovery.md#ch66-hardening-tactical)（監査モードでの作成と割り当て） |
| **段階5 強制に切り替える** | 試行 OU を省き、DC の入れ替え後に依存するサービスとスケジュール タスクの切り替え、特権を外せるサービス アカウントの特権グループ除外、および特権を残すサービス アカウントの作り直しを先に済ませてから、最小のログオン拒否 GPO を強制する | [第66章 2.5.1節](66-post-compromise-forest-recovery.md#ch66-hardening-tactical)（管理環境の作り直し） |
| **段階6 Tier 1・Tier 2 へ広げる** | 再接続後へ先送りする | [第66章 2.9.1節](66-post-compromise-forest-recovery.md#ch66-hardening-strategic)（再接続後の戦略的な強化） |
| **段階7 構成のずれを管理する運用へ移る** | 再接続後へ先送りする | [第66章 2.10節](66-post-compromise-forest-recovery.md#ch66-post-recovery-monitoring)（侵害を想定して監視） |

DC 入れ替え後の回復の段階5で強制する**最小のログオン拒否 GPO の組**は、特権グループのログオン先制限の規則（[第63章 2.3節](63-ad-hardening.md#ch63-logon-restriction)）と矛盾しないよう、次のように対象グループとリンク先を決めます。

- **拒否の対象グループと権利**：メンバー サーバーとワークステーションの OU にリンクする GPO では、`Domain Admins`、`Enterprise Admins`、および新しく作成する Tier 0 管理グループに 5種類の `SeDeny*LogonRight` をすべて設定し、`Administrators` にはローカル管理とサービス継続を壊さないよう非ローカルの 3種類（ネットワーク・バッチ・サービス）だけを設定します。組み込みの `Administrator`（RID 500）については、ネットワーク・バッチ・サービス・リモート デスクトップの 4種類を拒否する別 GPO を対象の OU（メンバー サーバー・ワークステーションおよび DC の各 OU。ドメイン直下にはリンクしない）へ適用します（細部は[第63章 2.3節](63-ad-hardening.md#ch63-logon-restriction)。下位の OU では `Domain Admins` への 5種類の拒否が重なるためローカル ログオンも拒否されますが、DC では `Domain Admins` の拒否を当てないためコンソールでのローカル ログオンだけが残ります）。
- **リンク先と除外**：通常のメンバー サーバーとワークステーションの OU へリンクし、**`Domain Controllers` OU、DC 以外の Tier 0 資産（AD CS、Entra Connect、仮想化・バックアップ基盤など）の OU、および Tier 0 PAW の OU は適用対象から除外**します。OU 分離を先送りする間に `CN=Computers` にすでに残っている未分類端末は、ログオン拒否 GPO をリンクした管理下 OU へ移します（`Move-ADObject`）。これからドメイン参加する端末の既定の作成先は `redircmp` で管理下 OU へ変更します（`redircmp` は既存のコンピューターを移動しません）。すぐに移動できない場合は、`Domain Controllers` OU・DC 以外の Tier 0 資産 OU・Tier 0 PAW OU をセキュリティ フィルターや下位 OU の上書きで除外したドメイン ルート GPO を一時的な安全網として併用します。この安全網 GPO では、`Domain Admins` ではなく組み込みの `Administrator` を含まない専用の Tier 0 管理グループ（`Tier0Admins` など）を拒否の対象にし、`Domain Admins` への拒否は下位の層の OU にリンクした GPO で適用します（除外と拒否対象の仕組みは[3.1.2節](#ch64-logon-deny-rights-169eeba)）。
- **新しい Tier 0 管理アカウントの `Protected Users` への追加**：DC 入れ替え後の回復の段階5で作成する人が使う新しい Tier 0 管理アカウントは、AES の鍵と NTLM 非依存を確認しながら1人ずつ `Protected Users` へ追加し、サービス アカウント・コンピューター アカウント・緊急用アカウント（break-glass）は入れません（[第60章 2.4節](60-privileged-access.md#ch60-protected-users)、[第66章 2.5.1節](66-post-compromise-forest-recovery.md#ch66-hardening-tactical)）。

監査期間を省くと、ログオン拒否 GPO には監査モードがないため、強制した時点で Tier 0 アカウントで動くサービス・スケジュール タスク・バッチ処理（`SeDenyServiceLogonRight`／`SeDenyBatchLogonRight`）が直ちに止まります。そのため、切断前の準備（[第66章 2.2節](66-post-compromise-forest-recovery.md#ch66-eviction-prep)）でイベント `4624`（ログオンの種類 `4`・`5`）を調べて（確認項目は[第63章 2.3節](63-ad-hardening.md#ch63-logon-restriction)）、移行先と特権の要否を決めておいてください。回復の段階5では**依存するサービスとスケジュール タスクの切り替え、特権を外せるサービス アカウントの特権グループ除外、および特権を残すサービス アカウントの作り直しをログオン拒否 GPO の強制より先に済ませてください**。緊急用アカウントは接続元・サインイン方式の制限ポリシーだけから外し、下位の層への拒否 GPO は適用したまま DC コンソールで使います（[第65章 2.1.1節](65-paw-build-example.md#ch65-multi-paw-breakglass)）。切り替えるときは、まず 1台の DC と 1台の PAW で疎通を確認してから広げてください。

切断前の準備、切断後・DC 入れ替え直後の実施、および再接続後へ先送りできる作業の切り分けは次のとおりです。

| 区分 | 具体的な作業 | 判断の理由 |
| --- | --- | --- |
| **省けない（切断前に準備）** | 公式クリーン メディアから構築した Tier 0 用 PAW（2台以上）を、ドメイン参加の直前まで構築しておくこと（[第65章 2.3節](65-paw-build-example.md#ch65-s02-device)） | 既存端末は侵害前提（Assume Breach）であり、切断後に一から構築する余裕がないため |
| **省けない（切断前に準備）** | Tier 0 資産（DC・AD CS・Entra Connect・仮想化／バックアップ等）の最小範囲特定と、緊急用アカウントの設計・保管（制限ポリシーのみ対象外、下位の層向けの拒否 GPO は有効のまま DC コンソールで使用。[第65章 2.1.1節](65-paw-build-example.md#ch65-multi-paw-breakglass)） | 保護漏れのある Tier 0 基盤や切り戻し手段を欠いた強制は再侵害・復旧不能を招くため |
| **省けない（切断前に準備）** | イベント `4624`（種類 `4`・`5`）による事前依存調査と、特権サービス アカウントの特権要否の見極め（[第63章 2.3節](63-ad-hardening.md#ch63-logon-restriction)・[第66章 2.2節](66-post-compromise-forest-recovery.md#ch66-eviction-prep)） | 拒否 GPO に監査モードがないため、移行先と特権の要否を切断前に固めておく |
| **省けない（DC 入れ替え直後）** | PAW のドメイン参加、人が使う新しい Tier 0 管理アカウントの作成と `Protected Users` への追加（緊急用は除外） | 古い DC へ新資格情報を入れないよう先に DC を入れ替えたうえで新管理基盤を用意するため（回復の段階4〜5の AD 作業はその日だけ使う一時的な特権アカウントで進め、回復の段階5の最後に人が使う新しい Tier 0 管理アカウントでの管理を確かめる。回復の段階6〜8はそのアカウントを基本に進め、一時的な特権アカウントは予備として残して回復の段階9の冒頭で削除する） |
| **省けない（DC 入れ替え直後）** | ログオン拒否 GPO の強制前に行う、旧特権依存のサービス・タスク切り替え、特権を外せるサービス アカウントの特権グループ除外、および特権を残すサービス アカウントの作り直し | 強制すると特権グループのサービス・バッチ ログオンが直ちに止まるため、先に移行・特権グループ除外・作り直しを済ませる |
| **省けない（DC 入れ替え直後）** | 最小ログオン拒否 GPO の即時強制（`Domain Controllers` OU・他 Tier 0 資産 OU・Tier 0 PAW OU を除外、監査待ちなし） | 再接続後に下位端末へ攻撃者が残っていても Tier 0 資格情報の露出経路を断つため |
| **再接続後へ先送り** | Tier 1・Tier 2 の OU 分離、サーバー・端末管理者アカウントの分離と移行 | 部門横断の調整が必要で、秘匿が必要な追い出し期間中には完了できない |
| **再接続後へ先送り** | 認証ポリシーとサイロの業務サイクルを通じた監査（イベント `305`）と強制への切り替え（監査モードの作成・割り当て自体は回復の段階5で可） | `EnableCbacAndArmor` 展開と業務サイクル観測が必要なため、再接続後に平常時の段階4・5 → 段階6 → 段階7 へ合流して進める |
| **再接続後へ先送り** | 公開リポジトリによる完全展開と構成ドリフト監査の定常化 | 切断中は手作業の最小構成（[3.3.3節](#ch64-manual-vs-public-impl)）で保護し、再接続後に定着させる |

切断期間中の全体の流れでは、回復の段階4〜5のオンプレミス AD 作業をその日だけ使う一時的な特権アカウントで進め、回復の段階6〜8は人が使う新しい Tier 0 管理アカウントを基本に進めます（どちらも DC、PAW、AD CS のサーバーなど Tier 0 の機器だけで使うため、回復の段階5の下位の層へのログオン拒否 GPO によって遮断されません。一時的な特権アカウントは、新しいアカウントが使えなくなった場合の予備として残します）。まず DC の入れ替えと 1回目の `krbtgt` リセットを終えてから（[第66章 2.4節](66-post-compromise-forest-recovery.md#ch66-stage5-replace-dcs)）、回復の段階5で依存するサービス・スケジュール タスクの切り替え、特権を外せるサービス アカウントの特権グループ除外、および特権を残すサービス アカウントの作り直しを先に済ませたうえで、本章の最小 Tier 0 制限、第1波の AD ハーデニング項目、人が使うこれまでの特権アカウントの特権グループからの除外と無効化、新しい DC への ITDR（Identity Threat Detection and Response）・EDR センサー導入を実施します。最後に、人が使う新しい Tier 0 管理アカウントで PAW から管理できることを確かめます（[第66章 2.5.1節](66-post-compromise-forest-recovery.md#ch66-hardening-tactical)）。

永続化の仕掛けの除去（回復の段階6）の後の回復の段階7（[第66章 2.7節](66-post-compromise-forest-recovery.md#ch66-credential-rotation)）では、人が使う古い管理者アカウントと緊急用アカウントの削除と作り直し（消せない組み込みの `Administrator` は更新）、役目を終えた旧特権サービス アカウントの削除、特権を外して残したサービス アカウントの可能な範囲でのパスワード更新、および 2回目の `krbtgt` リセットを行います。

再接続の前（回復の段階9）の冒頭で、人が使う新しい Tier 0 管理アカウントと PAW だけで管理操作が通ることを最終確認してから、一時的な特権アカウントを削除します。インターネットへ再接続して再侵入の兆候がないことを確認した後は、暫定の最小構成のまま放置せず、[第66章 2.9.1節](66-post-compromise-forest-recovery.md#ch66-hardening-strategic)の計画（60日をめどにした収束）に沿って第2部の通常の進め方へ合流します。具体的には、**段階4・5（認証ポリシーとサイロの監査から強制）→ 段階6（次節の運用設計で決めた範囲の Tier 1・Tier 2 展開）→ 段階7（構成ドリフト監視の定着）**の順で境界を完成させます。

<a id="ch64-sustained-operations" name="ch64-sustained-operations"></a>

### 3.6 導入後の運用を続ける：例外による崩壊を防ぐ

前提：[1.4 守る原則：上の Tier の資格情報を下の Tier に置かない、管理は同じ Tier の端末から行う](#ch64-boundary-controls)、[2.7 段階7 構成のずれを管理する運用へ移る](#ch64-stage7-drift)

Tier モデルの構築そのものは手順や構成要素がある程度決まっているため、技術的な難度はそれほど高くありません。本当に難しいのは、**導入した後に運用を続け、境界を保ち続けること**です。

平常時に Tier モデルを導入するときは、最初からすべてのサーバーと端末を理想形へ押し込めようとせず、**どこまで展開するか（まず Tier 0 だけを保護して運用を定着させるか、Tier 1・Tier 2 まで広げるか）を運用設計で決めてから導入する**ことが出発点になります。運用体制が追いつかない範囲まで急激に制限を広げると、現場の業務が回らなくなり、後述する例外が噴出してかえって境界が崩れます。

Tier モデルを導入した後の現場では、限られた端末（PAW）と限られたアカウントからしか DC や Tier 0 資産を操作できなくなることで、これまで意識せずにできていた日常作業に大きな制限がかかります。特に摩擦が出やすいのは次の2点です。

- **ログや診断情報の採取と受け渡し**：DC や Tier 0 サーバーから取得したイベント ログ、診断レポート、パケット キャプチャなどを、分析ツールやサポート窓口、他チームへ渡す経路が遮断されます。PAW からは一般のメール、チャット、ファイル共有へ直接送れないため、調査のたびに手戻りが起きます。
- **画面共有による共同作業**：障害調査や構成変更のレビューで、他チームや外部ベンダーとオンライン会議の画面共有をしながら DC を操作する従来のやり方が使えなくなります。PAW 上で一般の会議ツールを動かせないため、連携の段取りそのものを変える必要があります。

こうした運用上の不便さを解決する仕組みがないまま運用を始めると、「急ぎの障害対応だから」「ベンダーの保守作業で一時的に必要だから」という名目で**例外の対応**が増え、Tier モデルが少しずつ崩れていくことがあります。たとえば、一般端末や共用の踏み台サーバーからの DC 接続を一時的に許可して戻し忘れる、調査用のサービス アカウントを `Domain Admins` に加えたまま放置する、拒否 GPO の適用除外 OU に対象サーバーを逃がす、といった例外が積み重なり、気づいたときには Tier 0 の境界が実質的に失われます。

境界を守りながら運用を続けるには、**絶対に緩めてはいけない不変条件**と、**あらかじめ安全な手順を設計して現場の負荷を逃がす領域**を次のように分けることを勧めます。

| 区分 | 具体的な項目 | 運用での扱い方 |
| --- | --- | --- |
| **緩めてはいけない不変条件** | 上位の Tier の資格情報を下位の Tier の端末へ置かない | 緊急時であっても、Tier 0 アカウントで Tier 1・Tier 2 の端末や共用の踏み台サーバーへ対話ログオン・RDP させない |
| **緩めてはいけない不変条件** | Tier 0 の操作は Tier 0 の PAW からだけ行う | 一般業務 PC からのリモート管理ツール接続や、ブラウザー経由の未保護端末からの操作を例外として認めない |
| **緩めてはいけない不変条件** | 下位の運用者に上位の OU・GPO・ACL 変更権を与えない | 運用都合で Tier 0 資産や GPO の編集権を下位グループへ委任しない |
| **あらかじめ手順を設計する領域** | 診断情報・ログの採取と受け渡し | PAW や DC から直接メールやチャットへ送らず、読み取り専用の受け渡し領域（単方向コピーや承認済み共有）と検疫手順を事前に用意する。クリーン ソースの原則（[第60章 2.2節](60-privileged-access.md#ch60-trusted-admin-workstations)）に沿い、受け渡し手順を整備する場合も Tier 0 の資格情報を下位ホストへ置かない原則は変えない |
| **あらかじめ手順を設計する領域** | 画面共有・共同作業のやり方 | 共同作業の相手や外部ベンダーが下位 Tier の端末を使う場合は、Tier 0 の生画面を共有しない。機密をマスクして採取済みの記録や静止資料を読み取り専用で渡し、操作と説明を分離する |
| **あらかじめ手順を設計する領域** | ベンダー保守・やむを得ない一時例外 | 例外を設ける場合は、[第63章 3.6.1節](63-ad-hardening.md#ch63-bl-exceptions-register)と項目をそろえて**対象・設定・理由（直せない理由と直す計画）・所有者・期限・見直し**を一覧へ記録し、例外が恒久化しないよう定期点検で閉じる（[第63章 3.6.2節](63-ad-hardening.md#ch63-bl-exceptions-failures)） |

PAW が 1台だけでは障害や設定誤りで DC に届かなくなったときに Windows LAPS のパスワードも復号できなくなるため、**PAW は 2台以上**を前提にし、接続元・サインイン方式を制限するポリシー（認証ポリシーとサイロ、スマート カードの必須など）から除外した**緊急用アカウント（break-glass）**の保管と常時監視を運用へ組み込みます（[2.2節](#ch64-stage2-scope)、オンプレミスの設計は[第65章 2.1.1節](65-paw-build-example.md#ch65-multi-paw-breakglass)、Entra ID クラウド側の緊急用アカウントは[第65章 2.11節](65-paw-build-example.md#ch65-s09-accounts)）。

例外は「ゼロにする」と宣言するだけでは現場の迂回を招きます。不変条件を侵さない範囲で現実的な受け渡し・共同作業の手順を先に整え、それでも残る一時例外には必ず所有者と期限を付けて段階7（[2.7節](#ch64-stage7-drift)）の構成ドリフト点検と同じ周期で見直すことが、Tier モデルを長く機能させる鍵になります。

<a id="ch64-settings-summary" name="ch64-settings-summary"></a>

### 3.7 設定値・既定値・上限の一覧

前提：[3.1 ユーザー権利の割り当てによるログオン拒否の仕組み](#ch64-logon-deny-rights)、[3.2 認証ポリシーとサイロによる KDC での制限](#ch64-kdc-auth-silos)、[3.3 手作業の最小構成と公開リポジトリ（ActiveDirectoryTierModel）](#ch64-tier-deployment-plan)

本章で扱うログオン拒否、認証ポリシーとサイロ、Kerberos Armoring、および `microsoft/ActiveDirectoryTierModel` v2.1.0 の主な設定値と条件は次のとおりです。

| 項目 | 既定値・範囲・条件 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| ログオン拒否のユーザー権利（5種類） | `SeDenyInteractiveLogonRight`、`SeDenyRemoteInteractiveLogonRight`、`SeDenyNetworkLogonRight`、`SeDenyBatchLogonRight`、`SeDenyServiceLogonRight`（許可より拒否が優先、接続先 LSA で評価） | [3.1.1節](#ch64-logon-deny-rights-b36eee3)、[3.1.2節](#ch64-logon-deny-rights-169eeba) | [4.4.7節](#ch64-screen-verify-54-05-i-section)〜[4.4.9節](#ch64-screen-verify-54-05-k-section)、[4.8節](#ch64-observe-tier-logon-deny)、[4.10節](#ch64-observe-deny-network-and-token-persistence) |
| イベント `4625` のログオン拒否コード | `0xC000015B`（`STATUS_LOGON_TYPE_NOT_GRANTED`）。RDP リモート対話拒否（`Logon Type 10`）および SMB などの直接 Kerberos ネットワーク拒否（`Logon Type 3`）は `Status: 0xC000015B` / `Sub Status: 0x0`（アカウント名あり）。RDP の NLA 先行認証でのネットワーク拒否（`Logon Type 3`）は `Status: 0xC000006D` / `Sub Status: 0xC000015B`（アカウント名は空欄） | [3.1.1節](#ch64-logon-deny-rights-b36eee3) | [4.8節](#ch64-observe-tier-logon-deny)、[4.10節](#ch64-observe-deny-network-and-token-persistence) |
| 新規コンピューター既定作成先（`ComputersContainer`） | 既定は `CN=Computers`（`container` クラスのため GPO リンク不可）。`redircmp` で OU へ変更 | [2.2節](#ch64-stage2-scope)、[3.1.2節](#ch64-logon-deny-rights-169eeba) | [4.2節](#ch64-deployment-prerequisites-308bdaa)、[4.3節](#ch64-observe-computers-container-gpo) |
| 認証ポリシー・サイロの `Enforce` | PowerShell で作るときは、`-Enforce` を付けなければ `$false`（監査モード：TGT `305`／サービス チケット `306`）。ADAC で認証ポリシーを新規作成するときは既定が強制で、監査モードにするには `Only audit policy restrictions` を選ぶ（サイロは既定で監査）。`$true` で強制（TGT `105`／サービス チケット `106`／NTLM `101`）。組み込み `Administrator`（RID 500）は除外 | [3.2.1節](#ch64-kdc-auth-silos-975b1f4)、[3.2.2節](#ch64-kdc-auth-silos-0d9d293) | [4.7節](#ch64-observe-kdc-auth-silos)、[4.9節](#ch64-observe-auth-policy-enforce) |
| `-IncludeAuthSilos` の TGT 有効期間（`UserTGTLifetimeMins`） | Tier 0：120分、Tier 1：240分、Tier 2：360分、Tier 2 EUD：ドメイン既定（いずれも監査モードで作成、DFL 2012 R2 以上が必要） | [3.2.1節](#ch64-kdc-auth-silos-975b1f4)、[3.3.2節](#ch64-tier-deployment-plan-914c790) | [4.5節](#ch64-observe-authn-policy-config-ad)、[4.7節](#ch64-observe-kdc-auth-silos) |
| Kerberos Armoring（`EnableCbacAndArmor`） | DC：`HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\KDC\Parameters`（`EnableCbacAndArmor` = `1`、`CbacAndArmorLevel` = `1` 以上）、クライアント：`Policies\System\Kerberos\Parameters`（`EnableCbacAndArmor` = `1`） | [3.2.1節](#ch64-kdc-auth-silos-975b1f4) | [4.6節](#ch64-observe-cbac-and-armor-reg) |
| `Deploy-TierModel.ps1` の前提と主要スイッチ | PowerShell 7 以降、Pester 5.x、`en-US` 環境、`-PreferredDc` 必須。既定は計画モード（`-ConfirmApply` で適用）。`-IncludeDmsa` は DFL 2025 を事前検査、`-IncludeWinLaps` は既存スキーマ拡張が前提 | [2.1.1節](#ch64-deployment-prerequisites-c99cf81)、[3.3.1節](#ch64-tier-deployment-plan-bd3fcc7) | [4.4.1節](#ch64-screen-verify-54-05-a-section)〜[4.4.5節](#ch64-screen-verify-54-05-g-section) |
| 人間の Tier 0 管理者数の目安 | 5人未満を目安とし、`Domain Admins` にサービス アカウントを置かない | [1.5節](#ch64-administrative-boundaries-42f5004) | [4.2節](#ch64-deployment-prerequisites-308bdaa) |

<a id="ch64-hands-on" name="ch64-hands-on"></a>

## 4. 段階ごとの確認手順

<a id="ch64-ho-tools" name="ch64-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

実機確認では、ドメイン コントローラー（DC）上で Active Directory 管理センター（`dsac.exe`）、[グループ ポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）、PowerShell（ActiveDirectory／GroupPolicy モジュール、展開確認は PowerShell 7 以降）を使います。本章の第4部で登場するホストとドメインの役割は次のとおりです（本文の例示名と画面表示名の対応は[本書の画面について](../README.md#本書の画面について)）。

| ホスト／ドメインの例 | 本章の第4部での役割 | 主に使う節 |
| --- | --- | --- |
| `dc01.ad.example.com`（ドメイン `ad.example.com`） | 例のドメイン `ad.example.com` の DC（[PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)、GPO・認証ポリシー・`SDProp` の操作先） | 4.2、4.3、4.5〜4.10 |
| `srv01.ad.example.com` | メンバー サーバー（ログオン拒否 GPO・`SeDenyNetworkLogonRight` の適用先、または認証ポリシーの許可先） | 4.8、4.9、4.10 |
| `client02` | ドメイン参加クライアント端末（ログオン拒否・認証ポリシー条件外の接続元端末） | 4.8、4.9、4.10 |
| `FDC01.contoso.net`（フォレスト `contoso.net`） | 公開リポジトリ `microsoft/ActiveDirectoryTierModel` の計画モードと一括展開を見せる別のフォレストの DC | 4.4 |

本章の第4部で状態を変える操作と戻し方は、次の表のとおりです。

| 状態を変える操作（該当節） | 影響すること | 戻し方 |
| --- | --- | --- |
| `Deploy-TierModel.ps1 -ConfirmApply` による展開（[4.4節](#ch64-observe-tier-deployment-plan)） | ドメイン配下に Tier 0〜2 の OU、グループ、ユーザー、ACL、GPO、ADMX が一括作成・適用される | 途中で失敗しても自動ロールバックされないため、検証用のフォレストで実行し、変更前のスナップショットやバックアップから戻す |
| `EnableCbacAndArmor` 向け GPO 設定の有効化（[4.6節](#ch64-observe-cbac-and-armor-reg)） | KDC とクライアントが Kerberos Armoring（FAST）とクレームを有効化する | 確認後に DC 向け・クライアント向け GPO の該当設定を未構成へ戻し、`gpupdate /force` を実行する |
| 認証ポリシー・サイロの作成と `Enforce` の切り替え（[4.7節](#ch64-observe-kdc-auth-silos)・[4.9節](#ch64-observe-auth-policy-enforce)） | 条件外の端末からの対象アカウントの TGT・サービス チケット発行と NTLM 認証が拒否される | `Set-ADAuthenticationPolicy` と `Set-ADAuthenticationPolicySilo` で `-Enforce $false` へ戻し、試験用オブジェクトを削除する |
| ログオン拒否 GPO の試験適用（[4.8節](#ch64-observe-tier-logon-deny)） | 試験 OU 配下のホストに対する対象グループの RDP・ネットワーク ログオンが拒否される | 確認後にホストを元の OU へ戻し、ローカル グループ登録・試験用 GPO・一時 OU・試験オブジェクトを削除して `gpupdate /force` を実行する |
| `SeDenyNetworkLogonRight` の付与と特権グループへの一時追加（[4.10節](#ch64-observe-deny-network-and-token-persistence)） | 対象アカウントのネットワーク ログオンが一時的に拒否され、`Domain Admins` へ追加したアカウントは `SDProp` により `adminCount = 1` と継承無効が設定される | 確認後に `SeDenyNetworkLogonRight` から対象アカウントを外し、特権グループから除外したうえで `adminCount` の消去と DACL 継承の再有効化を行う |

本章の第4部で作成・変更・削除する試験用オブジェクトは次のとおりです。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節・戻し方 |
| --- | --- | --- | --- |
| `Tier Model Administration` 配下の OU・グループ・GPO・ADMX 群 | Tier 構造一式（別フォレスト `contoso.net`） | 4.4 で `Deploy-TierModel.ps1` により展開・確認 | 検証用のフォレストで実行し、変更前のスナップショットやバックアップから復元 |
| `t0admin01` / `T0-Admin-Policy` / `T0-Silo` | ユーザー・認証ポリシー・サイロ | 4.7 で ADAC の監査モード・TGT 有効期間・条件式を確認 | 4.7.2 末尾で割り当て解除・サイロ・ポリシー・ユーザーを削除 |
| `OU=Tests` | 試験用の親 OU（`OU=Tests,DC=ad,DC=example,DC=com`） | 4.8.1・4.9.1 の冒頭で未作成なら自動作成して使用 | 4.8・4.9 の試験オブジェクトを削除後、空であることを確認して必要に応じ削除 |
| `TierDenyTest` / `t0admin01` / `Tier0 Admins` / `Tier0 Logon Restrictions` | OU・ユーザー・グループ・GPO | 4.8 で対象ホストを試験対象にしてログオン拒否 GPO の2段階設定と `4624`／`4625` を確認 | 4.8.1 末尾で対象ホスト復帰・ローカル グループ解除・GPO と試験オブジェクトを削除 |
| `t0admin01` / `T0-AuthPolicy` / `T0-Silo` | ユーザー・認証ポリシー・サイロ | 4.9 で認証ポリシーの監査（`305`）と強制（`105`）を確認 | 4.9.1 末尾で割り当て解除・サイロ・ポリシー・ユーザー削除とログ設定復元 |
| `u-tier0` / `u-privtemp` / `u-sales01` | 試験ユーザー（`ad.example.com`） | 4.10 で `srv01` への `SeDenyNetworkLogonRight` 実行時拒否と `adminCount = 1`・既存セッション トークン残存を確認 | 4.10 末尾で拒否権利・特権グループ解除後に `adminCount` と DACL 継承を復元し、試験ユーザーを削除 |

> [!WARNING]
> Tier の構成を展開すると、OU、GPO、アカウント、ログオンの許可・拒否が変わります。計画の出力を確認し、管理経路を確保した検証用ドメインに限って実行します。途中で失敗しても展開前の状態に自動では戻りません。この実行で作ったものと既存の構成を分け、変更前の記録からリンクと設定を戻します。戻した後は、管理用アカウントで必要な操作ができ、想定外のログオンが許可されていないことを確認します。

<a id="ch64-observe-tier-audit-inventory" name="ch64-observe-tier-audit-inventory"></a>
<a id="ch64-observe-auth-policy-silo" name="ch64-observe-auth-policy-silo"></a>
<a id="ch64-observe-ad-auth-policies-list" name="ch64-observe-ad-auth-policies-list"></a>
<a id="ch64-observe-ad-auth-silos-list" name="ch64-observe-ad-auth-silos-list"></a>
<a id="ch64-screen-verify-54-08" name="ch64-screen-verify-54-08"></a>
<a id="ch64-screen-verify-54-09" name="ch64-screen-verify-54-09"></a>
<a id="ch64-screen-verify-54-10" name="ch64-screen-verify-54-10"></a>
<a id="ch64-screen-verify-54-11" name="ch64-screen-verify-54-11"></a>
<a id="ch64-deployment-prerequisites-308bdaa" name="ch64-deployment-prerequisites-308bdaa"></a>

### 4.2 段階1の確認：既存の特権グループと認証ポリシーを確認する

Tier モデルを導入する前や導入後の状態を点検するときは、まず AD の特権グループの実効メンバー数、新しいコンピューターとユーザーの既定の作成先、および認証ポリシーとサイロ（[3.2節](#ch64-kdc-auth-silos)・[2.1節](#ch64-deployment-prerequisites)）の有無を調べます。

```powershell
# 1. フォレスト ルートの DC で組み込みグループのメンバーを確認する
$server = 'dc01.ad.example.com'
'Enterprise Admins', 'Schema Admins', 'Domain Admins', 'Administrators', 'Backup Operators', 'Account Operators', 'Server Operators', 'Print Operators' |
    ForEach-Object {
        $m = @(Get-ADGroupMember -Server $server -Identity $_ -Recursive -ErrorAction Stop)
        [PSCustomObject]@{
            GroupName   = $_
            MemberCount = $m.Count
            Members     = ($m.SamAccountName -join ', ')
        }
    } | Format-Table -AutoSize

# 2. 既定のコンピューター・ユーザー作成先（redircmp / redirusr の状態）を確認する
Get-ADDomain -Server $server | Select-Object DistinguishedName, ComputersContainer, UsersContainer

# 3. 既存の Authentication Policy と Silo および強制状態（Enforce）を確認する
Get-ADAuthenticationPolicy -Server $server -Filter * | Select-Object Name, Enforce, UserTGTLifetimeMins, UserAllowedToAuthenticateFrom, ComputerAllowedToAuthenticateTo, RollingNTLMSecret
Get-ADAuthenticationPolicySilo -Server $server -Filter * | Select-Object Name, Enforce, UserAuthenticationPolicy, ComputerAuthenticationPolicy, Members
```

1つ目は英語名の例です。グループ名を変更した環境では、該当する名前または SID に置き換えます。`Enterprise Admins` と `Schema Admins` はフォレスト ルートで照会し、各ドメインの管理グループはそのドメインの DC でも調べます。照会が失敗した行のメンバー数は不明です。0件の行とは区別し、失敗の原因を取り除いてやり直してください。

<a id="ch64-screen-verify-54-06" name="ch64-screen-verify-54-06"></a>

![画面64-1 特権グループの実効メンバー数と、既定の作成先・認証ポリシーの有無](../images/captures/VERIFY-62-06.png)

**画面64-1**　特権グループの実効メンバー数と、既定の作成先・認証ポリシーの有無

[画面64-1](#ch64-screen-verify-54-06)は、この3つの読み取りをドメイン管理者の PowerShell で順に実行した結果です。1つ目の表では、`Enterprise Admins` と `Schema Admins` が `Administrator` の1人だけで、`Domain Admins` は `Administrator` のほかに管理用のアカウント3つを加えた4人になっています（[1.5節](#ch64-administrative-boundaries-42f5004)の推奨目安である5人未満に収まっているかを数値で確認できます）。`Administrators` に同じ4人が並ぶのは、`Domain Admins` が入れ子で `Administrators` に入っているためで、`-Recursive` で入れ子をたどらないとこの重なりは直接のメンバー一覧からは見えません。`Backup Operators`、`Account Operators`、`Server Operators`、`Print Operators` は0人で、メンバーを入れていないことが確かめられます。

2つ目の出力では、`ComputersContainer` がドメイン直下の `CN=Computers`、`UsersContainer` が `CN=Users` のままです。新しく参加したコンピューターは `CN=Computers` に作られる設定であり、専用 OU にリンクした制限 GPO の対象にはなりません（[4.3節](#ch64-observe-computers-container-gpo)）。3つ目のブロックの2つのコマンドは何も表示せずに戻っており、この時点では認証ポリシーもサイロも未作成で、`Enforce` を調べる対象自体がまだ存在しないことが分かります。

<a id="ch64-observe-computers-container-gpo" name="ch64-observe-computers-container-gpo"></a>

### 4.3 段階1・2の確認：CN=Computers コンテナーへの GPO リンク拒否を確認する

既定のコンピューター作成先である `CN=Computers` は `organizationalUnit` ではなく `container` クラスのため、専用 OU の拒否 GPO（[2.2節](#ch64-stage2-scope)・[3.1.2節](#ch64-logon-deny-rights-169eeba)）を直接リンクできません。`ComputersContainer` のオブジェクト クラスを確認し、`container` のままの場合に `New-GPLink` が AD 側で拒否される挙動を確かめます（すでに `redircmp` でステージング OU へ変更済みのドメインではリンクを作成せず、変更済みの識別名（[DN](../GLOSSARY.md#term-dn)）だけを表示します）。

```powershell
$compDn = (Get-ADDomain).ComputersContainer
$compObj = Get-ADObject $compDn -Properties objectClass
$compObj | Format-List DistinguishedName,ObjectClass
if ($compObj.ObjectClass -eq 'container') {
    try { New-GPLink -Name 'Default Domain Policy' -Target $compDn } catch { '[Link GPO to CN=Computers rejected] ' + $_.Exception.Message }
} else {
    "ComputersContainer is already redirected to an OU: $compDn"
}
```

<a id="ch64-screen-verify-54-07" name="ch64-screen-verify-54-07"></a>

![画面64-2 CN=Computers の container クラス確認と New-GPLink 拒否エラー](../images/captures/VERIFY-62-07.png)

**画面64-2**　CN=Computers の container クラス確認と New-GPLink 拒否エラー

[画面64-2](#ch64-screen-verify-54-07)の上段では、`ComputersContainer` の `ObjectClass` が `container` であることが表示されています。下段でその識別名に対して `New-GPLink` を試みると、`container` は GPO のリンク先にならず、`0x80072030` で拒否されます。以下の表では、変更前は[画面64-2](#ch64-screen-verify-54-07)で確認した結果、変更後は Microsoft の文書に基づく動作（`redircmp` で管理用ステージング OU へ変更した場合[[2]](#ch64-ref-2)）を対比しています。

| 既定コンピューター作成先（`ComputersContainer`） | `New-GPLink` の成否 | 新規ドメイン参加直後の端末への制限 GPO 適用 |
| --- | --- | --- |
| **変更前（既定の `CN=Computers`：`container`）** | `0x80072030` で**拒否**（[画面64-2](#ch64-screen-verify-54-07)） | 専用 OU の制限 GPO が届かず、手動移動まで空白が生じる |
| **変更後（`redircmp` で Quarantine／Staging OU へ変更：`organizationalUnit`）** | リンク可能 | ドメイン参加直後から Quarantine／Staging OU の制限 GPO が適用対象になる |

<a id="ch64-observe-tier-deployment-plan" name="ch64-observe-tier-deployment-plan"></a>

### 4.4 段階3・6・7の確認：Tier の展開計画と適用結果を確認する

公開リポジトリの[展開計画](#ch64-tier-deployment-plan)に示された作成・更新の予定と、別のフォレスト（`contoso.net`）における実際の適用結果を比較します。適用結果の `Errors` と `Converged` の値は、`Audit-TierModel.ps1` で構成の定義と比べて確かめます（[3.4.1節](#ch64-tier-drift-audit-6a9a475)）。

<a id="ch64-screen-verify-54-05-a-section" name="ch64-screen-verify-54-05-a-section"></a>

#### 4.4.1 管理者の PowerShell 7のバージョンとスクリプトの構成

展開スクリプトを動かす前に、PowerShell のバージョンと操作対象のドメインが[展開の前提](#ch64-tier-deployment-plan-bd3fcc7)を満たしているかを確かめます。

```powershell
$PSVersionTable.PSVersion
([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
(Get-ADDomain).DNSRoot
Get-ChildItem C:\tiermodel\TierModel
Get-Command .\Deploy-TierModel.ps1 -Syntax
```

<a id="ch64-screen-verify-54-05-a" name="ch64-screen-verify-54-05-a"></a>

![画面64-3a 管理者の PowerShell 7 のバージョンと操作するドメイン、スクリプトのフォルダーの中身](../images/captures/VERIFY-62-05-a.png)

**画面64-3a**　管理者の PowerShell 7 のバージョンと操作するドメイン、スクリプトのフォルダーの中身

<a id="ch64-screen-verify-53-10-a" name="ch64-screen-verify-53-10-a"></a>

![画面64-3b Deploy-TierModel.ps1 の構文](../images/captures/VERIFY-61-10-a.png)

**画面64-3b**　Deploy-TierModel.ps1 の構文

[画面64-3a](#ch64-screen-verify-54-05-a)は、展開のスクリプトを動かす前の確認です。管理者として開いた PowerShell 7で、`$PSVersionTable.PSVersion` は `7.7.0`、管理者権限の判定は `True`、`(Get-ADDomain).DNSRoot` は `contoso.net` です。この画面では、スクリプトの前提のうち、PowerShell 7以降であること、管理者として実行していること、ドメインに参加したホストから操作していること、操作対象のドメインが `contoso.net` であることを確かめられます。フォルダー `C:\tiermodel\TierModel` には、`Deploy-TierModel.ps1` と `Audit-TierModel.ps1`、`CHANGELOG.md`、`LICENSE`、`package-info.json` のほか、構成データの `config`、スクリプトが読み込むモジュールの `modules`、任意で使う補助スクリプトの `optional` があります。[画面64-3b](#ch64-screen-verify-53-10-a)は `Get-Command .\Deploy-TierModel.ps1 -Syntax` の構文の例です。`-PreferredDc` が必須であり、範囲指定の `-OuOnly`〜`-FullDeployment` と、任意オプションの `-ConfirmApply`、`-IncludeMsa`、`-IncludeGmsa`、`-IncludeDmsa`、`-IncludeWinLaps`、`-IncludeAuthSilos`、`-EnableAuditing` などがそろっています。

<a id="ch64-screen-verify-54-05-d-section" name="ch64-screen-verify-54-05-d-section"></a>

#### 4.4.2 計画モードの実行の先頭（前提条件の検査と Phase 1 の予定）

Pester 5.x の読み込みを確認したうえで、`-ConfirmApply` を付けずに計画モードを実行します（[2.1.1節](#ch64-deployment-prerequisites-c99cf81)）。

```powershell
Get-Module -ListAvailable Pester
.\Deploy-TierModel.ps1 -FullDeployment -PreferredDc FDC01.contoso.net
```

<a id="ch64-screen-verify-54-05-d" name="ch64-screen-verify-54-05-d"></a>

![画面64-3c 計画モードの実行の先頭：Pester 5.7.1 が見つかり、前提条件の検査を通って、Phase 1 の作成の予定が並ぶ](../images/captures/VERIFY-62-05-d.png)

**画面64-3c**　計画モードの実行の先頭：Pester 5.7.1 が見つかり、前提条件の検査を通って、Phase 1 の作成の予定が並ぶ

[画面64-3c](#ch64-screen-verify-54-05-d)は、`.\Deploy-TierModel.ps1 -FullDeployment -PreferredDc FDC01.contoso.net` を、`-ConfirmApply` なしで実行した出力の先頭です。このスクリプトの前提条件の検査は、テストのためのモジュールである Pester の5.x 系を必須にしており、Windows Server に最初から入っている `3.4.0` だけでは、`No supported Pester 5.x release found (reference 5.7.1). Highest installed: 3.4.0.` と表示して、計画を作る前に止まります。Pester 5.x も、展開の前提条件の1つです（2.1.1節）。Pester 5.x をモジュールの検索パス（`$env:PSModulePath` に通したフォルダー）へ配置しておくと、画面の `Get-Module -ListAvailable Pester` のように `5.7.1` とシステム既定の `3.4.0` が並んで認識されます。`5.7.1` が見つかるため、`Prerequisites validation passed.` と `Configuration validation passed.` が出て、`=== Full Deployment ===`、`Building deployment plan...` に進み、`Phase 1: Analyzing OUs...` の `Create OU:` の予定が並びます。言語の検査（2.1.1節）もこの前提条件の検査に含まれます。

<a id="ch64-screen-verify-54-05-e-section" name="ch64-screen-verify-54-05-e-section"></a>

#### 4.4.3 計画の要約（Action の件数）

<a id="ch64-screen-verify-54-05-e" name="ch64-screen-verify-54-05-e"></a>

![画面64-3d 計画の要約：Action 673件（Create 373、Update 148、Link 130、Configure 22、Already exist 0）](../images/captures/VERIFY-62-05-e.png)

**画面64-3d**　計画の要約：Action 673件（Create 373、Update 148、Link 130、Configure 22、Already exist 0）

計画モードの実行後に Tier の OU が作成されていないことを、次のコマンドで確かめます。

```powershell
Get-ADOrganizationalUnit -Filter 'Name -like "Tier*"' | Select-Object Name,DistinguishedName
```

<a id="ch64-screen-verify-53-10-d" name="ch64-screen-verify-53-10-d"></a>

![画面64-3e 計画の後も Tier の OU がないこと](../images/captures/VERIFY-61-10-d.png)

**画面64-3e**　計画の後も Tier の OU がないこと

[画面64-3d](#ch64-screen-verify-54-05-e)は、計画の出力の末尾です。`=== Deployment Plan ===` の要約は、`Action count: 673`、`Create count: 373`、`Update count: 148`、`Link count: 130`、`Configure count: 22`、`Already exist: 0` で、`Use -ConfirmApply to execute the deployment plan` と `Deploy script completed.` で終わります。既存の同名オブジェクトやテンプレートがすでにあるドメインでは該当分が `Already exist` に数えられますが、まだ Tier 関連オブジェクトが何もない新規ドメインへ展開する計画では `Already exist` が `0` となり、すべて `Create` 側に計上されます。また、[画面64-3e](#ch64-screen-verify-53-10-d)のように計画モードの実行後に `Get-ADOrganizationalUnit -Filter 'Name -like "Tier*"'` を実行しても何も返らず、`-ConfirmApply` を付けない既定モードでは AD が書き換わらないことが確かめられます。

<a id="ch64-screen-verify-54-05-f-section" name="ch64-screen-verify-54-05-f-section"></a>

#### 4.4.4 展開の途中（Phase 3 のパスワード要件エラー）

`-ConfirmApply` を付けて適用を実行すると、Phase 1〜6 が順に進み、途中のエラーも出力されます（[3.3.2節](#ch64-tier-deployment-plan-914c790)）。

```powershell
.\Deploy-TierModel.ps1 -FullDeployment -PreferredDc FDC01.contoso.net -ConfirmApply
```

<a id="ch64-screen-verify-54-05-f" name="ch64-screen-verify-54-05-f"></a>

![画面64-3f 展開の途中：Phase 3 で、2つのユーザーの作成がパスワードの要件で失敗する](../images/captures/VERIFY-62-05-f.png)

**画面64-3f**　展開の途中：Phase 3 で、2つのユーザーの作成がパスワードの要件で失敗する

[画面64-3f](#ch64-screen-verify-54-05-f)は、`-ConfirmApply` を付けて実行した出力の途中です。`WARNING: You are about to execute Active Directory changes!` の確認に `Y` を入力すると、Phase 1の OU、Phase 2のグループが `Created` として進みます。画面の Phase 3（ユーザー）では、`svc-pawdomainjoin` と `svc-t1srvdomainjoin` の作成が赤字の `Failed to create user account` で失敗しています。理由は `The password does not meet the length, complexity, or history requirement of the domain.`（`ADPasswordComplexityException`）です。スクリプトは、ドメイン参加用のアカウントの初期パスワードを乱数で作り、次回のログオンで変更させる設定にしますが、その乱数がドメインのパスワードの要件を満たさない場合があり、この画面では2つの作成が失敗しています。3つ目の `svc-t2euddomainjoin` は作成でき、`Tier2EUDDomainJoin` のグループにも加わっています。続く Phase 4の OU の ACL は、`Applied ACL:` が進んでいます。このほか、Phase 5の GPO のインポートでも1件、`*- Tier 0 Servers MSFT Windows Server 2025 v2506 - Domain Security` が `The directory is not empty. (0x80070091)` で失敗しています。パスワードの値は、画面にもスクリプトの出力にも出ません。

<a id="ch64-screen-verify-54-05-g-section" name="ch64-screen-verify-54-05-g-section"></a>

#### 4.4.5 展開の結果（Errors と Converged）

<a id="ch64-screen-verify-54-05-g" name="ch64-screen-verify-54-05-g"></a>

![画面64-3g 展開の結果：Applied 648、Errors 4、Converged False](../images/captures/VERIFY-62-05-g.png)

**画面64-3g**　展開の結果：Applied 648、Errors 4、Converged False

[画面64-3g](#ch64-screen-verify-54-05-g)は、展開の出力の末尾です。ADMX と ADML の配置で `Successfully deployed 60 ADMX/ADML files` と出た後、`Full deployment execution completed.` に続く `=== Deployment Results ===` は、`Applied: 648`、`Skipped: 0`、`Errors: 4`、`Duration: 54s`、`Converged: False` です。計画の673件のうち648件を適用し、実行時間は54秒でした。`Errors` が `4`、`Converged` が `False` なので、実行の後の状態は、構成の定義と一致していません。展開は一度の実行で完了するとは限りません。`Errors` の内容を確認し、`Audit-TierModel.ps1` で定義との差を確かめてから、足りない部分を補います（[3.4.1節](#ch64-tier-drift-audit-6a9a475)）。

<a id="ch64-screen-verify-54-05-h-section" name="ch64-screen-verify-54-05-h-section"></a>

#### 4.4.6 グループ ポリシー管理コンソール（GPMC）の OU 階層とリンク済み GPO

<a id="ch64-screen-verify-54-05-h" name="ch64-screen-verify-54-05-h"></a>

![画面64-3h GPMC の左ペイン：Tier 0／1／2 の OU の階層と、Tier 1 Member Servers にリンクされた12個の GPO](../images/captures/VERIFY-62-05-h.png)

**画面64-3h**　GPMC の左ペイン：Tier 0／1／2 の OU の階層と、Tier 1 Member Servers にリンクされた12個の GPO

[画面64-3h](#ch64-screen-verify-54-05-h)は、グループ ポリシー管理コンソール（GPMC）で `contoso.net` の下の OU の階層を開いた画面です。ドメイン直下に、管理される側の `Tier 0 Member Servers`、`Tier 1 Member Servers`、`Tier 2 End-User Accounts`／`Devices`／`Groups`、`Tier Model Computer Quarantine` があり、管理する側の `Tier Model Administration` の下に、`PAW Staging`、`PAW VPN Accounts`、`Tier 0`、`Tier 1`、`Tier 2` が並びます。`Tier 0`〜`Tier 2` の下には、それぞれ `Tier N Accounts`、`Tier N Groups`、`Tier N PAW Devices`、`Tier N Service Accounts` があります。`Tier 1 Member Servers` を選んだ右ペインの `Linked Group Policy Objects` には、12個の GPO が並び、リンク順の1番が `*- Tier 1 Servers Account Restrictions` で、`Link Enabled` は `Yes` です。残りの11個は、`Link Enabled` が `Yes` のもの（PowerShell Auditing Policy、Edge、Internet Explorer 11、Domain Security）と、`No` のものに分かれています。リンク無効（`No`）の GPO は SOE、SHF、Member Server、Defender Antivirus、BitLocker、Windows LAPS、MDE Tier 1 Group Tag です。[3.3.2節](#ch64-tier-deployment-plan-914c790)の表の Phase 5のとおり、ベースラインなどの多くの GPO はリンクを無効にした状態で配置されます。

<a id="ch64-screen-verify-54-05-i-section" name="ch64-screen-verify-54-05-i-section"></a>

#### 4.4.7 Tier 1 の制限 GPO の User Rights Assignment

<a id="ch64-screen-verify-54-05-i" name="ch64-screen-verify-54-05-i"></a>

![画面64-3i Tier 1 の制限 GPO の User Rights Assignment：5つの Deny 権利に拒否の対象が入っている](../images/captures/VERIFY-62-05-i.png)

**画面64-3i**　Tier 1 の制限 GPO の User Rights Assignment：5つの Deny 権利に拒否の対象が入っている

[画面64-3i](#ch64-screen-verify-54-05-i)は、`*- Tier 1 Servers Account Restrictions` を[グループ ポリシー管理エディター](../GLOSSARY.md#term-gpo-editor)で開き、`Computer Configuration` > `Policies` > `Windows Settings` > `Security Settings` > `Local Policies` > `User Rights Assignment` を表示した画面です。`Deny access to this computer from the network`、`Deny log on as a batch job`、`Deny log on as a service`、`Deny log on locally`、`Deny log on through Remote Desktop Services` の5つに、`CONTOSO\DnsUpdateProxy,CONTOSO\DnsAdmins,CONTOSO\Schema Admins,…` と、拒否の対象が並びます。`Access this computer from the network` は `Authenticated Users`、`Allow log on locally` と `Allow log on through Remote Desktop Services` は `Administrators` で、これらは許可の側です。

<a id="ch64-screen-verify-54-05-j-section" name="ch64-screen-verify-54-05-j-section"></a>

#### 4.4.8 Tier 2 の制限 GPO の User Rights Assignment

<a id="ch64-screen-verify-54-05-j" name="ch64-screen-verify-54-05-j"></a>

![画面64-3j Tier 2 の制限 GPO の User Rights Assignment：同じ5つの Deny 権利](../images/captures/VERIFY-62-05-j.png)

**画面64-3j**　Tier 2 の制限 GPO の User Rights Assignment：同じ5つの Deny 権利

[画面64-3j](#ch64-screen-verify-54-05-j)は、`*- Tier 2 EUD Account Restrictions` について同じ場所を開いた画面です。5つの Deny 権利に、同じように拒否の対象が並びます。許可の側の `Access this computer from the network` などは `Not Defined` で、Tier 1 の制限 GPO と違い、許可を指定していません。

<a id="ch64-screen-verify-54-05-k-section" name="ch64-screen-verify-54-05-k-section"></a>

#### 4.4.9 制限 GPO のネットワーク ログオン拒否に含まれる Tier グループ

`SeDenyNetworkLogonRight` の対象グループの全体は、SYSVOL 上の `GptTmpl.inf` から SID を読み取ってアカウント名へ解決すると確かめられます（[3.1.1節](#ch64-logon-deny-rights-b36eee3)・[3.3.2節](#ch64-tier-deployment-plan-914c790)）。

```powershell
$dns = (Get-ADDomain).DNSRoot
Get-GPO -All | Where-Object DisplayName -match 'Tier (1 Servers|2 EUD) Account Restrictions$' | ForEach-Object {
    $inf = "\\$dns\SYSVOL\$dns\Policies\{$($_.Id)}\Machine\Microsoft\Windows NT\SecEdit\GptTmpl.inf"
    $line = Select-String -Path $inf -Pattern '^SeDenyNetworkLogonRight\s*='
    $names = ($line.Line -replace '^[^=]+=\s*', '') -split ',' | ForEach-Object {
        $s = $_.Trim().TrimStart('*')
        if ($s -match '^S-1-') { (New-Object System.Security.Principal.SecurityIdentifier $s).Translate([System.Security.Principal.NTAccount]).Value } else { $s }
    }
    [PSCustomObject]@{ GPO = $_.DisplayName; TierGroups = ($names | Where-Object { $_ -match 'Tier' }) -join ', ' }
} | Format-List
```

<a id="ch64-screen-verify-54-05-k" name="ch64-screen-verify-54-05-k"></a>

![画面64-3k 2つの制限 GPO の、ネットワーク ログオンの拒否の対象に入っている Tier のグループ](../images/captures/VERIFY-62-05-k.png)

**画面64-3k**　2つの制限 GPO の、ネットワーク ログオンの拒否の対象に入っている Tier のグループ

[画面64-3k](#ch64-screen-verify-54-05-k)は、[画面64-3i](#ch64-screen-verify-54-05-i)と[画面64-3j](#ch64-screen-verify-54-05-j)に表示された拒否の対象のうち、`Deny access to this computer from the network`（`SeDenyNetworkLogonRight`）に入っている Tier のグループを、SYSVOL の `GptTmpl.inf` から名前に解決して並べた出力です。`*- Tier 1 Servers Account Restrictions` には `Tier0Admins`、`Tier0Operators`、`Tier0ServerOperators`、`Tier0ServiceAccounts`、`Tier0VpnAccounts` の5つと `Tier1VpnAccounts`、さらに `Tier2Admins`、`Tier2Operators`、`Tier2HelpdeskOperators` など11個の `Tier2…` グループが入っており、`Tier1Admins` と `Tier1Operators` は入っていません。これに対し、`*- Tier 2 EUD Account Restrictions` には `Tier0…` の5つと、`Tier1Admins`、`Tier1Operators`、`Tier1ServerOperators`、`Tier1ServiceAccounts`、`Tier1VpnAccounts`、`Tier2VpnAccounts` が入っています。Tier 1 のサーバーの OU には自分の Tier の管理者を除く上位・下位の Tier への拒否を設定した GPO が、Tier 2 の端末の OU には自分の Tier の管理者を除く上位の Tier への拒否を設定した GPO がリンクされており、OU 階層・役割グループ・制限 GPO が1つの設計として連動していることが確かめられます。

Tier 別のログオン拒否 GPO（`Account Restrictions`）のリンク有効／無効による動作の違いは次のとおりです。

| ログオン拒否 GPO の状態（対象 OU のリンク） | 上位 Tier 管理者による下位ホストへのログオン | 確認できる結果・イベント |
| --- | --- | --- |
| **オフ（リンク無効、または `CN=Computers` に放置）** | RDP・SMB・対話ログオンがそのまま**成功**し、上位資格情報が下位ホストへ残る | 接続先の Security ログに `4624`（`LogonType` 2・3・10）が記録される |
| **オン（`Account Restrictions` GPO のリンク有効）** | 5つの `SeDeny*LogonRight` により接続先 LSA がログオンを**拒否** | 接続先の Security ログに `4625`（`Status` / `SubStatus` に `0xC000015B`）が記録される |

検証環境で動作確認するときは、試験用コンピューター 1台だけを Tier 1 または Tier 2 の OU へ移して `gpupdate /force` 後にログオン拒否を確かめ、確認後に元の OU へ戻してください（`SeDenyNetworkLogonRight` の付与・解除による `net use` 拒否とイベント `4625`／`4624` の実行時挙動は[4.10節](#ch64-observe-deny-network-and-token-persistence)）。

<a id="ch64-observe-authn-policy-config-ad" name="ch64-observe-authn-policy-config-ad"></a>

### 4.5 段階4の確認：認証ポリシーとサイロがフォレスト共通の構成 NC に保存されることを確認する

認証ポリシーとサイロ（[3.2.1節](#ch64-kdc-auth-silos-975b1f4)）の定義は、ドメインの[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）ではなくフォレスト共通の構成 NC（`CN=AuthN Policy Configuration,CN=Services,CN=Configuration,...`）配下に格納されます。そのコンテナー構造をドメイン コントローラー上で確かめます。

```powershell
Import-Module ActiveDirectory; Get-ADObject -SearchBase "CN=AuthN Policy Configuration,CN=Services,$((Get-ADRootDSE).configurationNamingContext)" -Filter * | Select-Object -First 10 Name,ObjectClass | Format-Table -AutoSize
```

<a id="ch64-screen-verify-54-12" name="ch64-screen-verify-54-12"></a>

![画面64-4 CN=AuthN Policy Configuration,CN=Services 配下のポリシー・サイロコンテナー](../images/captures/VERIFY-62-12.png)

**画面64-4**　CN=AuthN Policy Configuration,CN=Services 配下のポリシー・サイロコンテナー

[画面64-4](#ch64-screen-verify-54-12)では、`CN=AuthN Policy Configuration`（`container`）の下に `AuthN Policies`（`msDS-AuthNPolicies`）と `AuthN Silos`（`msDS-AuthNPolicySilos`）の2つのコンテナーが存在しています。ポリシーやサイロを作成するとこれらの下に個別オブジェクトが追加され、構成 NC の複製によってフォレスト内の全 DC（KDC）へ配布されます。

<a id="ch64-observe-cbac-and-armor-reg" name="ch64-observe-cbac-and-armor-reg"></a>

### 4.6 段階4の確認：Kerberos Armoring（EnableCbacAndArmor）が無効のままだとデバイス条件を評価できない前提を確認する

認証ポリシーでサインイン元デバイスの条件（`UserAllowedToAuthenticateFrom`、[3.2.1節](#ch64-kdc-auth-silos-975b1f4)）を評価するには、KDC 側とクライアント側の双方でクレーム・複合認証・Kerberos Armoring（`EnableCbacAndArmor`）を有効にする必要があります。次のコマンドで、DC 側とクライアント側のポリシー レジストリ値が構成されているかを確かめます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\KDC\Parameters' -ErrorAction SilentlyContinue | Select-Object EnableCbacAndArmor, CbacAndArmorLevel | Format-List
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters' -ErrorAction SilentlyContinue | Select-Object EnableCbacAndArmor | Format-List
```

<a id="ch64-screen-verify-54-13" name="ch64-screen-verify-54-13"></a>

![画面64-5 Policies\System\KDC\Parameters および Kerberos\Parameters の EnableCbacAndArmor](../images/captures/VERIFY-62-13.png)

**画面64-5**　Policies\System\KDC\Parameters および Kerberos\Parameters の EnableCbacAndArmor

[画面64-5](#ch64-screen-verify-54-13)では、DC 側のポリシー キー `Policies\System\KDC\Parameters` とクライアント側の `Policies\System\Kerberos\Parameters` がともに未構成（出力なし）になっています。以下の表は、オフ（未構成または `0`）とオンの動作差を Microsoft の文書に基づいて整理したものです[[10]](#ch64-ref-10)[[11]](#ch64-ref-11)。有効化した状態でサインイン元デバイスの条件が実際に評価される挙動は[4.9節](#ch64-observe-auth-policy-enforce)で確認します。

| KDC・クライアント双方の `EnableCbacAndArmor` | TGT 有効期間短縮（`UserTGTLifetimeMins`） | デバイス条件・サイロクレーム（`UserAllowedToAuthenticateFrom`） |
| --- | --- | --- |
| **オフ（未構成または `0`）** | 機能する（`Enforce` 有効時に短縮 TGT を発行） | デバイスクレームが送られず、サインイン元端末の条件評価が機能しない（強制時は許可端末でも拒否され得る） |
| **オン（DC の `EnableCbacAndArmor` = `1`・`CbacAndArmorLevel` = `1` 以上、かつクライアントの `EnableCbacAndArmor` = `1`）** | 機能する | Kerberos Armoring（FAST）経由で端末クレームが KDC へ届き、指定 PAW からのみ TGT を許可する制御が働く（[4.9節](#ch64-observe-auth-policy-enforce)） |

検証環境でオンにする場合は、DC 向け GPO の `KDC support for claims, compound authentication and Kerberos armoring` を Supported 以上に設定します。あわせてクライアント向け GPO の `Kerberos client support for claims, compound authentication and Kerberos armoring` を Enabled にして `gpupdate /force` を実行し、確認後は両方の GPO 設定を未構成へ戻します（[第31章 3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims)）。

<a id="ch64-observe-kdc-auth-silos" name="ch64-observe-kdc-auth-silos"></a>

### 4.7 段階4の確認：監査モードの認証ポリシーとサイロの条件・割り当てを ADAC で確認する

[認証ポリシーとサイロ](#ch64-kdc-auth-silos)を Active Directory 管理センター（`dsac.exe`）で開くと、対象アカウント、適用するポリシー、監査モード（オフ相当）と強制モード（オン）の設定をひと目で確かめられます。ADAC で認証ポリシーを新規作成するときは既定が強制のため、監査モードにするには `Only audit policy restrictions` を選びます。

<a id="ch64-screen-verify-54-02-a-section" name="ch64-screen-verify-54-02-a-section"></a>

#### 4.7.1 ADAC で開いた認証ポリシー（監査モード・TGT 有効期間・アクセス制御条件）

試験用ユーザー `t0admin01`・認証ポリシー `T0-Admin-Policy`・サイロ `T0-Silo` を監査モードで作成したうえで Active Directory 管理センター（`dsac.exe`）を開き、TGT の有効期間とサインイン元端末の条件（[3.2.1節](#ch64-kdc-auth-silos-975b1f4)）を1画面で確認します。

```powershell
# 試験アカウント・認証ポリシー・サイロを監査モードで作成し、ADAC で確認する
$pw = Read-Host -Prompt 't0admin01 の試験用パスワードを入力' -AsSecureString
New-ADUser -Name 't0admin01' -SamAccountName 't0admin01' -UserPrincipalName 't0admin01@ad.example.com' -AccountPassword $pw -Enabled $true
New-ADAuthenticationPolicy -Name 'T0-Admin-Policy' -UserTGTLifetimeMins 120 -UserAllowedToAuthenticateFrom 'O:SYG:SYD:(XA;OICI;CR;;;WD;(@USER.ad://ext/AuthenticationSilo == "T0-Silo"))' -Enforce:$false -ProtectedFromAccidentalDeletion:$false
New-ADAuthenticationPolicySilo -Name 'T0-Silo' -UserAuthenticationPolicy 'T0-Admin-Policy' -Enforce:$false -ProtectedFromAccidentalDeletion:$false
Grant-ADAuthenticationPolicySiloAccess -Identity 'T0-Silo' -Account 't0admin01'
Set-ADAccountAuthenticationPolicySilo -Identity 't0admin01' -AuthenticationPolicy 'T0-Admin-Policy' -AuthenticationPolicySilo 'T0-Silo'
dsac.exe
```

<a id="ch64-screen-verify-54-02-a" name="ch64-screen-verify-54-02-a"></a>

![画面64-6a ADAC で開いた認証ポリシー：監査モードの選択、割り当て先のアカウントとサイロ、TGT の有効期間、アクセス制御の条件](../images/captures/VERIFY-62-02-a.png)

**画面64-6a**　ADAC で開いた認証ポリシー：監査モードの選択、割り当て先のアカウントとサイロ、TGT の有効期間、アクセス制御の条件

[画面64-6a](#ch64-screen-verify-54-02-a)は、ADAC の左のナビゲーションで `Authentication` > `Authentication Policies` を開き、認証ポリシー `T0-Admin-Policy` をダブルクリックして開いたフォームです。GPO のセキュリティ設定とは別に、この設定は AD DS の構成 NC の `CN=AuthN Policy Configuration` 配下のオブジェクトとして保存され、ADAC はそれを編集する画面です。一番上の `General` では `Only audit policy restrictions`（制限を監査するだけ）が選ばれ、`Enforce policy restrictions`（制限を強制する）は選ばれていないため、条件に合わない要求も通したうえで記録だけを残す監査モードになっています。その下の `Accounts` には直接割り当てた `t0admin01`（`User`）が並び、`Assigned Silos` にはこのポリシーを参照するサイロ `T0-Silo`（`User Account Policy` にチェック）が並びます。

続く `User Sign On` のセクションが、3.2.1節の1つ目と2つ目の設定に当たります。`Specify a Ticket Granting Ticket lifetime for user accounts` にチェックが入り、`Ticket-Granting-Ticket Lifetime (minutes)` は `120`（`UserTGTLifetimeMins` に対応）です。そのすぐ下の `Click Edit to define conditions` 欄には、サインイン元の端末に課す条件式 `(User.AuthenticationSilo Equals "T0-Silo")` が表示されています（ここでの `User` は SDDL の評価対象であるサインイン元コンピューター アカウントを指します[[11]](#ch64-ref-11)）。さらに下の `Service Tickets for User Accounts`、`Service Sign On`、`Service Tickets for Service Accounts`、`Computer` は3.2.1節の3つ目に当たるサービス チケット発行条件およびサービス・コンピューター向けの設定で、ここでは `All Resources`（条件なし）のままです。

認証ポリシーとサイロの `Enforce`（強制）設定をオフ（監査モード）からオン（強制モード）へ切り替えたときの仕様上の動作差（Microsoft の文書[[10]](#ch64-ref-10)[[11]](#ch64-ref-11)、実機での比較は[4.9節](#ch64-observe-auth-policy-enforce)）は次のとおりです。

| 設定状態（ADAC / PowerShell） | 条件外の端末からの TGT / サービス チケット要求 | DC の `AuthenticationPolicyFailures` ログ |
| --- | --- | --- |
| **監査モード（`Only audit` / `Enforce = $false`）** | チケットが発行され**認証は成功**（業務を止めずに影響を洗い出せる） | 条件不一致の TGT で **`305`**、サービス チケットで **`306`** を記録 |
| **強制モード（`Enforce policy restrictions` / `Enforce = $true`）** | KDC が発行を**拒否**（`KDC_ERR_POLICY` / クライアント側で `System error 2240`）。NTLM も既定では拒否 | TGT 拒否で **`105`**、サービス チケット拒否で **`106`**、NTLM 拒否で **`101`** を記録 |

検証環境で監査と強制を切り替える場合は、1件の試験用アカウントとサイロだけを対象にします。先に許可端末のコンピューター アカウントもサイロへ登録・割り当て（または[4.9.1節](#ch64-screen-verify-59-11-a-section)のように許可端末の SID 条件を指定）し、DC とクライアント双方で Kerberos Armoring（[4.6節](#ch64-observe-cbac-and-armor-reg)）を有効化します。そのうえで `Set-ADAuthenticationPolicy -Identity 'T0-Admin-Policy' -Enforce $true` と `Set-ADAuthenticationPolicySilo -Identity 'T0-Silo' -Enforce $true` で強制を試し、確認後は `-Enforce $false` へ戻します。コンピューター アカウントがサイロに未登録のまま `User.AuthenticationSilo` 条件を強制すると、許可端末を含むすべての端末からサインインが拒否されるため注意が必要です。

<a id="ch64-screen-verify-54-02-b-section" name="ch64-screen-verify-54-02-b-section"></a>

#### 4.7.2 ADAC で開いたサイロ（許可したアカウントと認証ポリシー）

<a id="ch64-screen-verify-54-02-b" name="ch64-screen-verify-54-02-b"></a>

![画面64-6b ADAC で開いたサイロ：許可したアカウントと、サイロが使う認証ポリシー](../images/captures/VERIFY-62-02-b.png)

**画面64-6b**　ADAC で開いたサイロ：許可したアカウントと、サイロが使う認証ポリシー

[画面64-6b](#ch64-screen-verify-54-02-b)は、同じ `Authentication` 配下の `Authentication Policy Silos` からサイロ `T0-Silo` を開いたフォームです。`General` ではポリシーと同じく `Only audit silo policies` が選ばれており、強制はされていません。`Permitted Accounts` にはサイロへの参加を許可したアカウント `t0admin01`（`User`）が並び、`Assigned` 列にチェックが入っています。アカウントは1つのサイロにしか属せないため（[3.2.1節](#ch64-kdc-auth-silos-975b1f4)）、この割り当てがサインイン時にチケットへ加わるサイロ クレームの根拠になります。下段の `Authentication Policy` セクションでは `Use a separate authentication policy for each type of principal` が選ばれ、`User account policy` に `T0-Admin-Policy` が指定されています（[画面64-6a](#ch64-screen-verify-54-02-a)の `Assigned Silos` はこの指定の裏返しです）。`Managed Service Account policy` と `Computer account policy` は空欄であり、サイロはアカウントをまとめる単位で、実際のチケット発行条件はサイロが指すポリシーの側にあることが分かります。

```powershell
# 確認後、試験用に作成したサイロ・認証ポリシー・ユーザーを削除して元へ戻す
Set-ADUser -Identity 't0admin01' -Clear msDS-AssignedAuthNPolicy, msDS-AssignedAuthNPolicySilo
Revoke-ADAuthenticationPolicySiloAccess -Identity 'T0-Silo' -Account 't0admin01' -Confirm:$false
Remove-ADAuthenticationPolicySilo -Identity 'T0-Silo' -Confirm:$false
Remove-ADAuthenticationPolicy -Identity 'T0-Admin-Policy' -Confirm:$false
Remove-ADUser -Identity 't0admin01' -Confirm:$false
```

<a id="ch64-observe-tier-logon-deny" name="ch64-observe-tier-logon-deny"></a>

### 4.8 段階5の確認：Tier 間のログオンを拒否する設定と 4624・4625 の変化を確認する

Tier 間の境界を構成する拒否の権利（[3.1.1節](#ch64-logon-deny-rights-b36eee3)）を、エディターの User Rights Assignment で確認します。リモート対話型とネットワークの拒否権利ごとに、対象となる管理グループとイベント 4625 の記録差を確かめます。ログオン拒否の GPO は対象 OU のホストに対する管理接続を遮断するため、試験用メンバー サーバー（`srv01`）を置いた一時 OU に限定してリンクし、確認後にリンクを解除します。

<a id="ch64-screen-verify-59-09-a-section" name="ch64-screen-verify-59-09-a-section"></a>

#### 4.8.1 GPO エディターで見た 2つの拒否の権利（User Rights Assignment）

DC 上で試験アカウント `t0admin01`・グループ `Tier0 Admins`・検証用 GPO を用意し、対象ホスト `srv01` を置いた一時 OU へリンクします。1回目は `Deny log on through Remote Desktop Services` のみ、2回目は `Deny access to this computer from the network` も加えて適用し（`gpupdate /force`）、クライアント端末 `client02` から `mstsc /v:srv01.ad.example.com` で接続を試みた後に、`srv01` の Security ログから `4624`・`4625` を抽出します。確認後に検証用 GPO・グループ・試験ユーザーを削除して元へ戻してください。

```powershell
# 1. DC 上で親 OU（OU=Tests）を用意し、試験アカウント・グループ・一時 OU・検証用 GPO を作成して srv01 を一時 OU へ移動してリンクする
$domainDn   = 'DC=ad,DC=example,DC=com'
$base       = "OU=Tests,$domainDn"
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'Tests'" -SearchBase $domainDn -SearchScope OneLevel -ErrorAction SilentlyContinue)) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $domainDn -ProtectedFromAccidentalDeletion:$false
}
$targetOu   = "OU=TierDenyTest,$base"
$target     = Get-ADComputer -Identity 'srv01'
$origParent = $target.DistinguishedName -replace '^CN=[^,]+,', ''
New-ADOrganizationalUnit -Name 'TierDenyTest' -Path $base -ProtectedFromAccidentalDeletion:$false
Move-ADObject -Identity $target.DistinguishedName -TargetPath $targetOu
$pw = Read-Host -Prompt 't0admin01 の試験用パスワードを入力' -AsSecureString
New-ADUser -Name 't0admin01' -SamAccountName 't0admin01' -UserPrincipalName 't0admin01@ad.example.com' -Path $base -AccountPassword $pw -Enabled $true
New-ADGroup -Name 'Tier0 Admins' -GroupScope Global -GroupCategory Security -Path $base
Add-ADGroupMember -Identity 'Tier0 Admins' -Members 't0admin01'
New-GPO -Name 'Tier0 Logon Restrictions' | New-GPLink -Target $targetOu
# gpmc.msc で User Rights Assignment の 2 つの拒否権に AD\Tier0 Admins を段階的に設定する

# 2. 対象ホスト（srv01）上で Remote Desktop Users へ追加して GPO を反映し、client02 からの mstsc 試行後に 4624 / 4625 を確認する
Add-LocalGroupMember -Group 'Remote Desktop Users' -Member 'AD\Tier0 Admins' -ErrorAction SilentlyContinue
gpupdate /force
Get-WinEvent -FilterHashtable @{LogName='Security'; ProviderName='Microsoft-Windows-Security-Auditing'; Id=4624,4625} -MaxEvents 10 |
    ForEach-Object {
        $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        [PSCustomObject]@{ Time=$_.TimeCreated; Id=$_.Id; Type=$d['LogonType']; User=$d['TargetUserName']; Status=$d['Status']; SubStatus=$d['SubStatus'] }
    } | Format-Table -AutoSize

# 3. 確認後、srv01 の Remote Desktop Users から除外し、DC 上で srv01 復帰・GPO と試験オブジェクト削除後に gpupdate /force を実行する
# （対象ホスト srv01 上）Remove-LocalGroupMember -Group 'Remote Desktop Users' -Member 'AD\Tier0 Admins' -ErrorAction SilentlyContinue
Move-ADObject -Identity (Get-ADComputer -Identity 'srv01').DistinguishedName -TargetPath $origParent
Remove-GPO -Name 'Tier0 Logon Restrictions' -ErrorAction SilentlyContinue
Remove-ADOrganizationalUnit -Identity $targetOu -Recursive -Confirm:$false -ErrorAction SilentlyContinue
Remove-ADGroup -Identity 'Tier0 Admins' -Confirm:$false -ErrorAction SilentlyContinue
Remove-ADUser -Identity 't0admin01' -Confirm:$false -ErrorAction SilentlyContinue
# （対象ホスト srv01 上）gpupdate /force
```

<a id="ch64-screen-verify-59-09-a" name="ch64-screen-verify-59-09-a"></a>

![画面64-7a GPO エディターで見た2つの拒否の権利（User Rights Assignment）](../images/captures/VERIFY-61-09-a.png)

**画面64-7a**　GPO エディターで見た2つの拒否の権利（User Rights Assignment）

<a id="ch64-screen-verify-59-09-b" name="ch64-screen-verify-59-09-b"></a>

![画面64-7b secpol.msc の Deny log on through Remote Desktop Services](../images/captures/VERIFY-61-09-b.png)

**画面64-7b**　secpol.msc の Deny log on through Remote Desktop Services

<a id="ch64-screen-verify-59-09-c" name="ch64-screen-verify-59-09-c"></a>

![画面64-7c RDP の拒否だけのときの mstsc（サインイン画面で拒否）](../images/captures/VERIFY-61-09-c.png)

**画面64-7c**　RDP の拒否だけのときの mstsc（サインイン画面で拒否）

<a id="ch64-screen-verify-59-09-d" name="ch64-screen-verify-59-09-d"></a>

![画面64-7d ネットワークの拒否も加えた後の mstsc](../images/captures/VERIFY-61-09-d.png)

**画面64-7d**　ネットワークの拒否も加えた後の mstsc

<a id="ch64-screen-verify-59-09-e" name="ch64-screen-verify-59-09-e"></a>

![画面64-7e イベントビューアーで見た対象ホストの Security ログ（4624・4625）一覧](../images/captures/VERIFY-61-09-e.png)

**画面64-7e**　イベントビューアーで見た対象ホストの Security ログ（4624・4625）一覧

<a id="ch64-screen-verify-59-09-e-prop" name="ch64-screen-verify-59-09-e-prop"></a>

![画面64-7f イベントビューアーで見た1回目のイベント 4625 のプロパティ（RDP 拒否のみ：Logon Type 10・Status: 0xC000015B）](../images/captures/VERIFY-61-09-e-prop.png)

**画面64-7f**　イベントビューアーで見た1回目のイベント 4625 のプロパティ（RDP 拒否のみ：`Logon Type 10`・`Status: 0xC000015B`）

<a id="ch64-screen-verify-59-09-e-prop-b" name="ch64-screen-verify-59-09-e-prop-b"></a>

![画面64-7g イベントビューアーで見た2回目のイベント 4625 のプロパティ（ネットワーク拒否追加：Logon Type 3・Status: 0xC000006D／Sub Status: 0xC000015B）](../images/captures/VERIFY-61-09-e-prop-b.png)

**画面64-7g**　イベントビューアーで見た2回目のイベント 4625 のプロパティ（ネットワーク拒否追加：`Logon Type 3`・`Status: 0xC000006D`／`Sub Status: 0xC000015B`）

GPO エディターで User Rights Assignment を開くと、[画面64-7a](#ch64-screen-verify-59-09-a)のように `Deny log on through Remote Desktop Services` に `Tier0 Admins`、`Deny access to this computer from the network` に `Guest` と `Tier0 Admins` が入っています。対象ホストの `secpol.msc`（[画面64-7b](#ch64-screen-verify-59-09-b)）でも追加・削除ボタンが無効になり、ドメイン GPO の拒否権利をローカルからは変更できません。

RDP 拒否のみで `mstsc` 接続するとサインイン画面で、Remote Desktop Services 経由のサインインの権利が必要という趣旨のメッセージ（英語環境では `To sign in remotely, you need the right to sign in through Remote Desktop Services.`）で拒否されます（[画面64-7c](#ch64-screen-verify-59-09-c)）。ネットワーク拒否も加えるとサインイン画面の前に、管理者がログオンの種類を制限しているという趣旨のメッセージ（英語環境では `The system administrator has restricted the types of logon (network or interactive) that you may use.`）で遮断されます（[画面64-7d](#ch64-screen-verify-59-09-d)）[[23]](#ch64-ref-23)。

対象ホストの `Security` ログで `4624`・`4625` を絞る XPath 1.0 式は次のとおりです。

```xml
*[System[(EventID=4624 or EventID=4625)]]
```

一覧（[画面64-7e](#ch64-screen-verify-59-09-e)）と 2件の `4625`（[画面64-7f](#ch64-screen-verify-59-09-e-prop)・[画面64-7g](#ch64-screen-verify-59-09-e-prop-b)）の比較結果を次にまとめます。RDP 拒否のみでは NLA の `4624` 後に `Logon Type: 10` の `4625` が記録され、ネットワーク拒否も加えると NLA 段階で最初から `Logon Type: 3` の `4625` で遮断されます。

| ログオン拒否 GPO の状態 | `mstsc` での接続結果 | 対象ホストの Security ログ |
| --- | --- | --- |
| **オフ（拒否設定なし）** | 接続成功し、上位アカウントの資格情報が下位ホストに残る | `4624`（`Logon Type` 3・10）のみ記録 |
| **RDP 拒否のみオン**（`Deny log on through Remote Desktop Services`） | NLA 先行認証の後にサインイン画面で拒否（[画面64-7c](#ch64-screen-verify-59-09-c)） | 先に `4624`（`Logon Type` 3）が成功し、続いて `4625`（`Logon Type` 10、`t0admin01`、`Status: 0xC000015B` / `Sub Status: 0x0`、[画面64-7f](#ch64-screen-verify-59-09-e-prop)） |
| **RDP 拒否＋ネットワーク拒否オン** | サインイン画面へ進む前に遮断（[画面64-7d](#ch64-screen-verify-59-09-d)） | 最初から `4625`（`Logon Type` 3、アカウント名空欄、`Status: 0xC000006D` / `Sub Status: 0xC000015B`、[画面64-7g](#ch64-screen-verify-59-09-e-prop-b)）で拒否 |

<a id="ch64-observe-auth-policy-enforce" name="ch64-observe-auth-policy-enforce"></a>

### 4.9 段階4・5の確認：認証ポリシーとサイロの監査（305）と強制（105）の動作を確認する

認証ポリシーとサイロ（[3.2.1節](#ch64-kdc-auth-silos-975b1f4)・[3.2.2節](#ch64-kdc-auth-silos-0d9d293)）について、監査モード（オフ相当）と強制モード（オン）を切り替えたときの接続結果とイベントの違いを確かめます。認証ポリシーとサイロの `Enforce : True` 化は対象アカウントのログオンを拒否するため、試験アカウント 1件だけに割り当てて検証し、確認後に割り当て解除・削除します。

<a id="ch64-observe-auth-policy-failure-channels" name="ch64-observe-auth-policy-failure-channels"></a>
<a id="ch64-screen-verify-59-11-a-section" name="ch64-screen-verify-59-11-a-section"></a>

#### 4.9.1 監査モードで作った認証ポリシー（Enforce False、TGT 120分）

すべてのドメイン コントローラーと接続元端末で Kerberos Armoring（`EnableCbacAndArmor`、[4.6節](#ch64-observe-cbac-and-armor-reg)）を有効にしたうえで、全ドメイン コントローラーの `AuthenticationPolicyFailures-DomainController` チャネルを一時的に有効化し、試験用アカウント `t0admin01`・認証ポリシー `T0-AuthPolicy`・サイロ `T0-Silo` を監査モード（`Enforce : False`）で作成します。

```powershell
# 1. 全 DC で関連チャネルの状態を確認し、一時的に有効化する
$logName = 'Microsoft-Windows-Authentication/AuthenticationPolicyFailures-DomainController'
$dcs = (Get-ADDomainController -Filter *).HostName
$origLogEnabled = @{}
foreach ($dc in $dcs) {
    $origLogEnabled[$dc] = Invoke-Command -ComputerName $dc -ScriptBlock {
        param($n)
        $l = Get-WinEvent -ListLog $n
        if (-not $l.IsEnabled) { wevtutil sl $n /e:true }
        $l.IsEnabled
    } -ArgumentList $logName
}
Get-WinEvent -ListLog '*Authentication*' -ErrorAction SilentlyContinue | Select-Object LogName,IsEnabled,RecordCount | Format-Table -AutoSize

# 2. 親 OU（OU=Tests）を確認・作成し、試験アカウント・認証ポリシー・サイロを監査モードで作成して割り当てる（許可端末は srv01 の SID 条件）
$domainDn = 'DC=ad,DC=example,DC=com'
$base = "OU=Tests,$domainDn"
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'Tests'" -SearchBase $domainDn -SearchScope OneLevel -ErrorAction SilentlyContinue)) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $domainDn -ProtectedFromAccidentalDeletion:$false
}
$pw = Read-Host -Prompt 't0admin01 の試験用パスワードを入力' -AsSecureString
New-ADUser -Name 't0admin01' -SamAccountName 't0admin01' -UserPrincipalName 't0admin01@ad.example.com' -Path $base -AccountPassword $pw -Enabled $true
$srvSid = (Get-ADComputer -Identity 'srv01').SID.Value
New-ADAuthenticationPolicy -Name 'T0-AuthPolicy' -UserTGTLifetimeMins 120 -UserAllowedToAuthenticateFrom "O:SYG:SYD:(XA;OICI;CR;;;WD;(Member_of {SID($srvSid)}))" -Enforce:$false -ProtectedFromAccidentalDeletion:$false
New-ADAuthenticationPolicySilo -Name 'T0-Silo' -UserAuthenticationPolicy 'T0-AuthPolicy' -Enforce:$false -ProtectedFromAccidentalDeletion:$false
Grant-ADAuthenticationPolicySiloAccess -Identity 'T0-Silo' -Account 't0admin01'
Set-ADAccountAuthenticationPolicySilo -Identity 't0admin01' -AuthenticationPolicy 'T0-AuthPolicy' -AuthenticationPolicySilo 'T0-Silo'
```

<a id="ch64-screen-verify-59-19" name="ch64-screen-verify-59-19"></a>

![画面64-8 AuthenticationPolicyFailures-DomainController などのチャネル一覧と既定状態](../images/captures/VERIFY-61-19.png)

**画面64-8**　AuthenticationPolicyFailures-DomainController などのチャネル一覧と既定状態

<a id="ch64-screen-verify-59-11-a" name="ch64-screen-verify-59-11-a"></a>

![画面64-9a 監査モードで作った認証ポリシー（Enforce False、TGT 120分）](../images/captures/VERIFY-61-11-a.png)

**画面64-9a**　監査モードで作った認証ポリシー（Enforce False、TGT 120分）

<a id="ch64-screen-verify-59-11-b" name="ch64-screen-verify-59-11-b"></a>

![画面64-9b イベントビューアーで見た監査モードのイベント ID 305 のプロパティ（全般タブ・認証処理 DC）](../images/captures/VERIFY-61-11-b.png)

**画面64-9b**　イベントビューアーで見た監査モードのイベント ID 305 のプロパティ（全般タブ・認証処理 DC）

<a id="ch64-screen-verify-59-11-c" name="ch64-screen-verify-59-11-c"></a>

![画面64-9c イベントビューアーで見た強制モードのイベント ID 105 のプロパティ（全般タブ・認証処理 DC）](../images/captures/VERIFY-61-11-c.png)

**画面64-9c**　イベントビューアーで見た強制モードのイベント ID 105 のプロパティ（全般タブ・認証処理 DC）

DC の `Applications and Services Logs` → `Microsoft` → `Windows` → `Authentication` → `AuthenticationPolicyFailures-DomainController` チャネルで、監査イベント `305` と強制拒否イベント `105` を絞り込む XPath 1.0 式（イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` 共通）は次のとおりです。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[(EventID=305 or EventID=105)]]
```

条件外のクライアント端末（`client02`）からメンバー サーバーへ接続して、監査モードでの成功と強制モードでの拒否を比較します。強制へ切り替えて再試行する前に既存の SMB 接続とチケットを破棄しておかないと、既存の接続が残るかエラー `1219` になるため、接続の削除と `klist purge` を挟みます。

```powershell
whoami; hostname
net use \\srv01.ad.example.com\IPC$ /delete 2>$null
klist purge
net use \\srv01.ad.example.com\IPC$ /user:AD\t0admin01
# 確認後に接続を閉じる：net use \\srv01.ad.example.com\IPC$ /delete
```

監査モードでの接続成功とイベント `305` を確かめたら、DC 上でポリシーとサイロを強制モード（`-Enforce:$true`）へ切り替え、クライアント側で上の接続コマンドを再実行して拒否（エラー `2240`・イベント `105`）を確認した後に試験オブジェクトとログ設定を片付けます。

```powershell
# 3. 監査モード接続後のイベント 305 を全 DC から確認し、強制モードへ切り替える
foreach ($dc in $dcs) {
    Invoke-Command -ComputerName $dc -ScriptBlock {
        param($n)
        Get-WinEvent -FilterHashtable @{ LogName = $n; Id = 305, 105 } -MaxEvents 5 -ErrorAction SilentlyContinue |
            Select-Object TimeCreated, MachineName, Id, Message
    } -ArgumentList $logName
}
Set-ADAuthenticationPolicy -Identity 'T0-AuthPolicy' -Enforce:$true
Set-ADAuthenticationPolicySilo -Identity 'T0-Silo' -Enforce:$true
# 切り替え後に client02 で上の net use 手順を再実行し、全 DC から ID 105 を同様に確認する

# 4. 確認後、DC 上で割り当てを解除してサイロ・認証ポリシー・試験ユーザーを削除し、全 DC のログ設定を戻す
Set-ADUser -Identity 't0admin01' -Clear msDS-AssignedAuthNPolicy, msDS-AssignedAuthNPolicySilo
Revoke-ADAuthenticationPolicySiloAccess -Identity 'T0-Silo' -Account 't0admin01' -Confirm:$false
Remove-ADAuthenticationPolicySilo -Identity 'T0-Silo' -Confirm:$false
Remove-ADAuthenticationPolicy -Identity 'T0-AuthPolicy' -Confirm:$false
Remove-ADUser -Identity 't0admin01' -Confirm:$false
foreach ($dc in $dcs) {
    if (-not $origLogEnabled[$dc]) {
        Invoke-Command -ComputerName $dc -ScriptBlock { param($n) wevtutil sl $n /e:false } -ArgumentList $logName
    }
}
```

<a id="ch64-screen-verify-59-11-d" name="ch64-screen-verify-59-11-d"></a>

![画面64-9d 強制後のクライアント（接続が拒否される）](../images/captures/VERIFY-61-11-d.png)

**画面64-9d**　強制後のクライアント（接続が拒否される）

<a id="ch64-screen-verify-59-11-e" name="ch64-screen-verify-59-11-e"></a>

![画面64-9e 監査モードのクライアント（接続が成功する）](../images/captures/VERIFY-61-11-e.png)

**画面64-9e**　監査モードのクライアント（接続が成功する）

[画面64-8](#ch64-screen-verify-59-19)のとおり、DC 上で `Get-WinEvent -ListLog '*Authentication*'` を調べると、`ProtectedUserFailures-DomainController` や `AuthenticationPolicyFailures-DomainController` は既定で `IsEnabled : False` になっています。観測を始める前に、すべての DC でこれらのチャネルを有効化してください[[11]](#ch64-ref-11)。そのうえで認証ポリシー `T0-AuthPolicy` を `Enforce : False`、`UserTGTLifetimeMins : 120` の監査モードで作り、`T0-Silo` 経由で `t0admin01` に割り当てた状態が[画面64-9a](#ch64-screen-verify-59-11-a)です（許可するデバイス条件はメンバー サーバー `srv01` の SID、サイロの `Members` は `t0admin01` だけです）。KDC はサインイン元コンピューターの Armor TGT を `User` として評価するため[[11]](#ch64-ref-11)、条件式には `Member_of {SID(...)}` を指定しています。

この状態で条件外のクライアント端末（`client02`）からメンバー サーバーの `IPC$` へ接続すると、[画面64-9e](#ch64-screen-verify-59-11-e)のように監査モードでは接続が成功し、要求を処理したドメイン コントローラーに[画面64-9b](#ch64-screen-verify-59-11-b)の ID `305`（`Account Name: t0admin01`、`Silo Name: T0-Silo`、`Policy Name: T0-AuthPolicy`、`TGT Lifetime: 120`、`Result Code: 0x12`＝`KDC_ERR_CLIENT_REVOKED`）が記録されます[[10]](#ch64-ref-10)。

続いてポリシーとサイロの `Enforce` を `True` に切り替えて同じ接続を試すと、[画面64-9d](#ch64-screen-verify-59-11-d)のように `System error 2240 has occurred.`（`The user is not allowed to log on from this workstation.`）で拒否されます。認証を処理したドメイン コントローラーには[画面64-9c](#ch64-screen-verify-59-11-c)の ID `105`（`Account Name: t0admin01`、`Silo Name: T0-Silo`、`Policy Name: T0-AuthPolicy`、`TGT Lifetime: 120`、`Result Code: 0xC`＝`KDC_ERR_POLICY`）が記録されます。監査モードの `305` は強制モードなら拒否される要求を `0x12`（`KDC_ERR_CLIENT_REVOKED`）として記録しつつ TGT を発行するのに対し、強制モードの `105` はポリシー違反として `0xC`（`KDC_ERR_POLICY`）を返して TGT 発行を止めるため、両イベントで結果コードが異なります。イベントは要求を処理した DC にだけ残るため、すべての DC でチャネルを有効化してログを集約してください。認証ポリシー・サイロの強制設定のオン／オフによる違いは次のとおりです。

| 認証ポリシー・サイロの `Enforce` | 条件外の端末からの接続（`net use`） | 処理した DC の `AuthenticationPolicyFailures` ログ |
| --- | --- | --- |
| **オフ（`Enforce : False`：監査モード）** | TGT が発行され**接続成功**（[画面64-9e](#ch64-screen-verify-59-11-e)） | イベント **`305`**（`T0-Silo`／`T0-AuthPolicy`／`TGT Lifetime: 120`／`Result Code: 0x12`＝`KDC_ERR_CLIENT_REVOKED`）を記録（[画面64-9b](#ch64-screen-verify-59-11-b)） |
| **オン（`Enforce : True`：強制モード）** | `System error 2240` で**接続拒否**（[画面64-9d](#ch64-screen-verify-59-11-d)） | イベント **`105`**（`T0-Silo`／`T0-AuthPolicy`／`TGT Lifetime: 120`／`Result Code: 0xC`＝`KDC_ERR_POLICY`）を記録（[画面64-9c](#ch64-screen-verify-59-11-c)） |

同じ `UserTGTLifetimeMins = 120` の認証ポリシーを監査モード（イベント `305`、TGT 有効期間 10時間）から強制モードへ切り替えたとき、条件外の端末でイベント `105` が記録されて拒否される一方、許可された端末では 120分の短縮 TGT が発行される実機対比は[第40章 4.6節](40-claims-compound-auth-dac.md#ch40-screen-verify-40-06)に示しています。

<a id="ch64-observe-deny-network-and-token-persistence" name="ch64-observe-deny-network-and-token-persistence"></a>

### 4.10 段階5の確認：ネットワーク ログオン拒否（SeDenyNetworkLogonRight）と特権削除後の adminCount・トークン残存を確認する

[4.4.7節](#ch64-screen-verify-54-05-i-section)〜[4.4.9節](#ch64-screen-verify-54-05-k-section)で確認した `SeDenyNetworkLogonRight` の実行時の遮断と解除（Part A）、および[2.5.1節](#ch64-staged-enforcement-6b51a3d)の「特権グループから外した後に残る `adminCount = 1`・継承無効と、既存セッションのトークン残存」（Part B）を実機の手順で確かめます。Part A では接続先ホストをメンバー サーバー `srv01.ad.example.com`、接続元をクライアント `client02` として Kerberos による SMB（`IPC$`）接続の拒否と解除を比較し、Part B では PDC エミュレーター `dc01.ad.example.com` 上で `AdminSDHolder` の `SDProp` とセッション トークンの挙動を確かめます。

> [!WARNING]
> `SeDenyNetworkLogonRight` の変更は対象ホストへのネットワーク接続を遮断し、`Domain Admins` への一時追加は `SDProp` によって `adminCount = 1` と DACL 継承の無効化を残します。隔離した検証用のドメインで、Domain Admins の権限を使い、試験用のアカウント（`u-tier0`・`u-privtemp`・`u-sales01`）に限定して実行し、確認後に拒否権利の解除、特権グループからの除外、`adminCount` の消去および DACL 継承の再有効化を行ってください。

```powershell
# === Part A: 対象サーバー（srv01）で u-tier0 に SeDenyNetworkLogonRight を付与・解除して Kerberos SMB 接続を比べる ===
# 1. srv01（管理者）で現在のユーザー権利を控え、u-tier0 の SID を SeDenyNetworkLogonRight へ一時追加する
#    ※ GPO で配る場合は gpmc.msc の User Rights Assignment で対象サーバー OU に設定して gpupdate /force を実行する
$workDir = Join-Path $env:TEMP 'tier-deny-test'
New-Item -ItemType Directory -Path $workDir -Force | Out-Null
secedit /export /areas USER_RIGHTS /cfg "$workDir\before.inf" /quiet
$uSid = (New-Object System.Security.Principal.NTAccount('AD\u-tier0')).Translate([System.Security.Principal.SecurityIdentifier]).Value
$inf = Get-Content "$workDir\before.inf"
if ($inf -match '^SeDenyNetworkLogonRight\s*=') {
    $inf = $inf -replace '^(SeDenyNetworkLogonRight\s*=\s*.+)$', "`$1,*$uSid"
} else {
    $inf += "SeDenyNetworkLogonRight = *$uSid"
}
$inf | Set-Content -Path "$workDir\deny.inf" -Encoding Unicode
secedit /configure /db "$workDir\deny.sdb" /cfg "$workDir\deny.inf" /areas USER_RIGHTS /quiet

# 2. クライアント（client02）から srv01 の IPC$ へ接続し、System error 1385 で拒否されることを確認する
net use \\srv01.ad.example.com\IPC$ /user:AD\u-tier0 *

# 3. 対象サーバー（srv01）のイベントビューアー（Windows Logs -> Security）で 4625 を確認する
#    （XPath フィルター：*[System[(EventID=4625)]]）

# 4. 対象サーバー（srv01）で控えの before.inf を戻して SeDenyNetworkLogonRight を解除する
secedit /configure /db "$workDir\restore.sdb" /cfg "$workDir\before.inf" /areas USER_RIGHTS /quiet

# 5. クライアント（client02）で同じ net use を再試行して成功と srv01 側の 4624 を確認し、接続を閉じる
net use \\srv01.ad.example.com\IPC$ /user:AD\u-tier0 *
net use \\srv01.ad.example.com\IPC$ /delete
```

```powershell
# === Part B: dc01 で Domain Admins 追加→SDProp→除外→SDProp の前後で adminCount・継承保護・トークン残存を比べる ===
Get-ADUser u-privtemp -Properties adminCount | Select-Object SamAccountName, adminCount
Add-ADGroupMember -Identity 'Domain Admins' -Members 'u-privtemp'

# PDC エミュレーター（dc01）の RootDSE へ runProtectAdminGroupsTask = 1 を書き込んで SDProp を即時実行する
# （GUI の場合は ldp.exe で dc01 に接続・バインド後、DN 空欄の Modify で属性 runProtectAdminGroupsTask に 1 を設定する）
$rootDse = [ADSI]'LDAP://dc01.ad.example.com/RootDSE'
$rootDse.Put('runProtectAdminGroupsTask', '1')
$rootDse.SetInfo()
Get-ADUser u-privtemp -Properties adminCount, nTSecurityDescriptor |
    Select-Object adminCount, @{n='AreAccessRulesProtected';e={$_.nTSecurityDescriptor.AreAccessRulesProtected}}

# [session A]（除外前に u-privtemp でサインイン済みのセッション）で whoami /groups と Set-ADUser u-sales01 を確認する
whoami /groups | findstr /i "Domain Admins"
Set-ADUser u-sales01 -Replace @{description = 'before-removal'}

# Domain Admins から除外して SDProp を再実行する
Remove-ADGroupMember -Identity 'Domain Admins' -Members 'u-privtemp' -Confirm:$false
$rootDse.Put('runProtectAdminGroupsTask', '1')
$rootDse.SetInfo()
Get-ADUser u-privtemp -Properties adminCount, nTSecurityDescriptor |
    Select-Object adminCount, @{n='AreAccessRulesProtected';e={$_.nTSecurityDescriptor.AreAccessRulesProtected}}

# 除外後、同じ [session A] と新しくサインインした [session B] のそれぞれで whoami /groups と Set-ADUser u-sales01 を比べる
whoami /groups | findstr /i "Domain Admins"
Set-ADUser u-sales01 -Replace @{description = 'after-removal'}

# 確認後、u-privtemp の adminCount 消去と DACL 継承の再有効化を行う（手順の詳細は第63章 2.2.1節）
Set-ADUser u-privtemp -Clear adminCount
$obj = Get-ADUser u-privtemp -Properties nTSecurityDescriptor
$acl = Get-Acl "AD:$($obj.DistinguishedName)"
$acl.SetAccessRuleProtection($false, $true)
Set-Acl -Path "AD:$($obj.DistinguishedName)" -AclObject $acl
```

<a id="ch64-screen-verify-62-14" name="ch64-screen-verify-62-14"></a>

![画面64-10 イベントビューアーで見た SeDenyNetworkLogonRight によるネットワーク ログオン拒否（イベント 4625・Logon Type 3・Status: 0xC000015B）](../images/captures/VERIFY-62-14.png)

**画面64-10**　イベントビューアーで見た `SeDenyNetworkLogonRight` によるネットワーク ログオン拒否（イベント `4625`・`Logon Type 3`・`Status: 0xC000015B`）

[画面64-10](#ch64-screen-verify-62-14)は、Part A で `SeDenyNetworkLogonRight` を付与した `srv01` へ `u-tier0` が `IPC$` へ Kerberos 接続したときに記録された Security ログのイベント `4625` です。クライアント側では `System error 1385` で拒否され、`srv01` には `Logon Type: 3`、`Account Name: u-tier0`、`Status: 0xC000015B`、`Sub Status: 0x0`（認証パッケージ `Kerberos`）が記録されます。[4.8節](#ch64-observe-tier-logon-deny)の NLA 先行認証の拒否（[画面64-7g](#ch64-screen-verify-59-09-e-prop-b)：`Status: 0xC000006D`／`Sub Status: 0xC000015B`・アカウント名空欄）と異なり、直接の Kerberos ネットワーク ログオン拒否では `Status` に `0xC000015B` と `Account Name` が記録されます。

次の表は、Part A 拒否中（[画面64-10](#ch64-screen-verify-62-14)）と、仕様に基づく Part A 解除後および Part B の動作（`AdminSDHolder`／`SDProp`[[13]](#ch64-ref-13)、トークンは[第37章 2.4節](37-access-tokens.md#ch37-logon-token)）の整理です。

| 検証パート | 確認する状態 | 読み取れる動作 |
| --- | --- | --- |
| **Part A**：`SeDenyNetworkLogonRight` 付与中 | `net use \\srv01.ad.example.com\IPC$` が `System error 1385` で失敗。`srv01` にイベント `4625`（`Logon Type: 3`、`Account Name: u-tier0`、`Status: 0xC000015B`、`Sub Status: 0x0`、Kerberos 認証）を記録（[画面64-10](#ch64-screen-verify-62-14)） | Kerberos 認証自体は成功しても、接続先の LSA が `SeDenyNetworkLogonRight` によりネットワーク ログオンを拒否します。 |
| **Part A**：`SeDenyNetworkLogonRight` 解除後 | 同じ `net use` が成功し、`srv01` にイベント `4624`（`Logon Type: 3`、Kerberos 認証）が記録される | 拒否権利を外すと、次の新しいネットワーク ログオンから即座に接続が許可されます。 |
| **Part B**：`Domain Admins` 追加→除外後の `adminCount`・継承保護 | 追加＋`runProtectAdminGroupsTask` 後に `adminCount : 1`・`AreAccessRulesProtected : True` となり、除外＋再実行後も **`adminCount : 1` と `AreAccessRulesProtected : True` がそのまま残る**（[第63章 2.2.1節](63-ad-hardening.md#ch63-reduce-privilege-members)）[[13]](#ch64-ref-13) | 特権グループから外して SDProp が再実行されても、`adminCount` と DACL 継承無効は自動では元に戻りません。 |
| **Part B**：既存 `[session A]` と新規 `[session B]` の対比 | 除外前に確立済みの `[session A]` では `whoami /groups` に `Domain Admins` が残って `Set-ADUser` による変更が成功する一方、除外後に新しくサインインした `[session B]` ではトークンから `Domain Admins` が消えて変更が拒否される（[第37章 2.4節](37-access-tokens.md#ch37-logon-token)） | 既存ログオン セッションのトークンには除外前のグループ SID が残るため、権限剥奪の完了は既存セッションの破棄または有効期限の満了まで含めて判断します。 |

Part B の挙動から、特権グループからアカウントを外した直後は「`adminCount` と継承保護の手動復旧」（[第63章 2.2.1節](63-ad-hardening.md#ch63-reduce-privilege-members)）だけでなく、「既存ログオン セッションの破棄または有効期限の満了」まで含めて権限剥奪の完了を判断する必要があります。

<a id="ch64-summary" name="ch64-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 機器の種別や VLAN ではなく、制御できる範囲で Tier を決めるのはなぜか | AD CS、Entra Connect、仮想化基盤、バックアップ、PAW などは見た目上サーバーやクライアントであっても DC や認証を制御できるため、制御範囲が同じ資産を同じ Tier 0 へまとめないと迂回路が残るからです。 | [1.3節](#ch64-administrative-boundaries)、[1.5節](#ch64-administrative-boundaries-42f5004) |
| GPO によるログオン拒否権（`SeDeny*LogonRight`）と認証ポリシー・サイロは、それぞれどこでいつ評価されるか | ログオン拒否権は接続先の Windows の LSA がログオンを受け付ける時点で評価し、認証ポリシーとサイロは DC の KDC が TGT やサービス チケットを発行する時点で評価します。 | [3.1.1節](#ch64-logon-deny-rights-b36eee3)、[3.2.1節](#ch64-kdc-auth-silos-975b1f4)、[4.8節](#ch64-observe-tier-logon-deny)、[4.9節](#ch64-observe-auth-policy-enforce) |
| 新規参加したコンピューターが既定の `CN=Computers` に置かれたままだと、OU の制限 GPO が適用されないのはなぜか | `CN=Computers` は OU ではなく `container` クラスであり、GPO を直接リンクできないため、専用 OU にリンクした拒否 GPO の対象外になるからです。 | [2.2節](#ch64-stage2-scope)、[3.1.2節](#ch64-logon-deny-rights-169eeba)、[4.3節](#ch64-observe-computers-container-gpo) |
| 認証ポリシーを強制モードにしても制限対象から除外されるアカウントと経路には何があるか | ドメインの組み込み `Administrator`（RID 500）は仕様上除外され、端末ローカルのキャッシュ資格情報による対話サインインも KDC を通らないため別途ログオン拒否 GPO が必要です。 | [3.2.2節](#ch64-kdc-auth-silos-0d9d293) |
| `Deploy-TierModel.ps1` の実行結果で `Errors` が残り `Converged: False` になったときはどう扱うか | 一部のオブジェクトが適用されても定義全体へ収束していないため、エラー原因（パスワード要件不一致など）を解消し `Audit-TierModel.ps1` で差分を確認します。 | [3.3.2節](#ch64-tier-deployment-plan-914c790)、[3.4.1節](#ch64-tier-drift-audit-6a9a475)、[4.4.5節](#ch64-screen-verify-54-05-g-section) |
| 侵害からの追い出し時に、平常時の7段階をそのまま踏めない場合はどう進めるか | 秘匿と連絡の制約から対象を Tier 0 だけに限定し、クリーンな PAW を切断の前に用意したうえで、切断と DC 入れ替えの直後に新しい Tier 0 管理アカウントの作成、依存サービス・タスクの切り替え・特権を外せるサービス アカウントの特権グループ除外・特権を残すサービス アカウントの作り直し、および最小のログオン拒否 GPO の強制を監査待ちなしで行い、再接続後に段階4・5 → 段階6 → 段階7 へ合流します。 | [3.5節](#ch64-eviction-abbreviated-rollout) |
| Tier モデル導入後に、例外の積み重ねによる境界の崩壊を防ぐにはどう運用するか | 平常時の展開範囲を運用設計で決め、上位資格情報を下位に置かないなどの不変条件は絶対に緩めず、診断情報の受け渡し・共同作業・期限付きベンダー保守の手順を事前に設計して定期点検で例外を閉じます。 | [3.6節](#ch64-sustained-operations) |

複数機能にまたがる切り分けは[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)で扱います。

<a id="ch64-references" name="ch64-references"></a>

## 参考資料

- [1] <a id="ch64-ref-1" name="ch64-ref-1"></a>Microsoft Learn、AD DS Tier Model for Privileged Access Security in Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/tier-model
- [2] <a id="ch64-ref-2" name="ch64-ref-2"></a>GitHub、microsoft/ActiveDirectoryTierModel（v2.1.0および展開スクリプトドキュメント）。https://github.com/microsoft/ActiveDirectoryTierModel
- [3] <a id="ch64-ref-3" name="ch64-ref-3"></a>Microsoft Learn、Privileged access devices（Clean source principle and PAW）。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-devices
- [4] <a id="ch64-ref-4" name="ch64-ref-4"></a>Microsoft Learn、Best practices for securing Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/best-practices-for-securing-active-directory
- [5] <a id="ch64-ref-5" name="ch64-ref-5"></a>Microsoft Learn、Certificate security posture assessments - Microsoft Defender for Identity。https://learn.microsoft.com/en-us/defender-for-identity/security-posture-assessments/certificates
- [6] <a id="ch64-ref-6" name="ch64-ref-6"></a>Microsoft Learn、Microsoft Entra Connect: Accounts and permissions。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/reference-connect-accounts-permissions
- [7] <a id="ch64-ref-7" name="ch64-ref-7"></a>Microsoft Learn、User Rights Assignment - Deny access to this computer from the network and related logon rights。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/deny-access-to-this-computer-from-the-network
- [8] <a id="ch64-ref-8" name="ch64-ref-8"></a>Microsoft Learn、4625(F): An account failed to log on（Logon Type and Sub Status codes）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4625
- [9] <a id="ch64-ref-9" name="ch64-ref-9"></a>Microsoft Open Specifications、[MS-ERREF] NTSTATUS Values（`STATUS_LOGON_TYPE_NOT_GRANTED` `0xC000015B`）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-erref/596a1078-e883-4972-9bbc-49e60bebca55
- [10] <a id="ch64-ref-10" name="ch64-ref-10"></a>Microsoft Learn、Authentication Policies and Authentication Policy Silos。https://learn.microsoft.com/en-us/windows-server/security/credentials-protection-and-management/authentication-policies-and-authentication-policy-silos
- [11] <a id="ch64-ref-11" name="ch64-ref-11"></a>Microsoft Learn、Guidance about how to configure protected accounts（Protected Users・認証ポリシーの構成手順と RID 500 の除外仕様）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/how-to-configure-protected-accounts
- [12] <a id="ch64-ref-12" name="ch64-ref-12"></a>Microsoft Learn、Delegated Managed Service Accounts (dMSA) overview and FAQ。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/delegated-managed-service-accounts/delegated-managed-service-accounts-overview
- [13] <a id="ch64-ref-13" name="ch64-ref-13"></a>Microsoft Learn、AdminSDHolder, Protected Groups and SDProp。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/appendix-c--protected-accounts-and-groups-in-active-directory
- [14] <a id="ch64-ref-14" name="ch64-ref-14"></a>Microsoft ActiveDirectoryTierModel、Quick Deployment Guide（前提条件、計画と適用のコマンド、Account Restrictions GPO）。https://microsoft.github.io/ActiveDirectoryTierModel/quick-deployment-guide/
- [15] <a id="ch64-ref-15" name="ch64-ref-15"></a>Microsoft ActiveDirectoryTierModel、Detailed Deployment Guide（スイッチ、展開の順序、Windows LAPSの前提）。https://microsoft.github.io/ActiveDirectoryTierModel/detailed-deployment-guide/
- [16] <a id="ch64-ref-16" name="ch64-ref-16"></a>Microsoft ActiveDirectoryTierModel、Authentication Policy Silos Operations Guide。https://microsoft.github.io/ActiveDirectoryTierModel/auth-silos-operations-guide/
- [17] <a id="ch64-ref-17" name="ch64-ref-17"></a>Microsoft ActiveDirectoryTierModel、Drift Detection（Audit-TierModel.ps1の検査範囲）。https://microsoft.github.io/ActiveDirectoryTierModel/drift-detection-details/
- [18] <a id="ch64-ref-18" name="ch64-ref-18"></a>Microsoft ActiveDirectoryTierModel、OUの構成データ（v2.1.0のconfig/tiermodel-ous.json）。https://github.com/microsoft/ActiveDirectoryTierModel/blob/v2.1.0/config/tiermodel-ous.json
- [19] <a id="ch64-ref-19" name="ch64-ref-19"></a>Microsoft ActiveDirectoryTierModel、Releases（v2.1.0は2026年9月8日。v1.2.2で英語環境の前提を強制）。https://github.com/microsoft/ActiveDirectoryTierModel/releases
- [20] <a id="ch64-ref-20" name="ch64-ref-20"></a>Microsoft Learn、Tier model for partitioning administrative privileges（ログオンの制限の手段）。https://learn.microsoft.com/en-us/microsoft-identity-manager/pam/tier-model-for-partitioning-administrative-privileges
- [21] <a id="ch64-ref-21" name="ch64-ref-21"></a>Microsoft ActiveDirectoryTierModel、Issue #60: GPO deployment fails on sub-domains。https://github.com/microsoft/ActiveDirectoryTierModel/issues/60
- [22] <a id="ch64-ref-22" name="ch64-ref-22"></a>Microsoft ActiveDirectoryTierModel、Deployment Methodology（再実行時の存在確認、任意の委任）。https://microsoft.github.io/ActiveDirectoryTierModel/deployment-methodology/
- [23] <a id="ch64-ref-23" name="ch64-ref-23"></a>Microsoft Learn、"The system administrator has restricted the types of logon" error when connecting to a computer。https://learn.microsoft.com/troubleshoot/windows-server/remote/system-admin-restrict-types-logon

[前の章：第63章](63-ad-hardening.md)｜[目次](../README.md#章一覧)｜[次の章：第65章](65-paw-build-example.md)
