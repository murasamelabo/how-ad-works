# Active Directory への攻撃経路と検知

[前の章：第61章](61-windows-laps.md)｜[目次](../README.md#章一覧)｜[次の章：第63章](63-ad-hardening.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。

<a id="ch62-key-points" name="ch62-key-points"></a>

**この章のキーポイント**

- 1台の業務端末の侵害が[ドメイン コントローラー](../GLOSSARY.md#term-dc)（DC）などのコントロール プレーンへ及ぶかは、端末に残る資格情報と、そこから行使できる変更権限の連鎖で決まります。
- BloodHound の攻撃経路グラフと PingCastle のリスク評価スコアを併用すると、管理者が気づきにくい最短の権限昇格経路や古い構成の偏りを棚卸しできます。
- 強制認証（coerced authentication。EFSRPC・Print Spooler など）と NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）リレーの組み合わせは、Server Message Block（SMB）署名だけでなく [Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）の Web 登録（ESC8）まで含めて保護しないとコントロール プレーンへ到達します。
- 検知に使うイベント（`4662`・`5136`・`4769`・`4886` など）は、監査ポリシーと対象オブジェクトの[システム アクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）がそろって初めて記録され、複数ホストの記録を突き合わせて判断します。
- 攻撃の多くは正規の AD 機能を使うため1件のイベントでは見分けられず、「あるはずの記録がない」「出どころが合わない」「量と広がりが違う」「主体と操作が合わない」の4つの差を、端末側の Microsoft Defender for Endpoint（MDE）と DC 側のイベント ログ・Microsoft Defender for Identity（MDI）の突き合わせで捉えます。どの手掛かりにも正規の例外と死角があるため、単一指標に頼らず多層で備えます。

**目次**

- [1. 概要：攻撃の経路と検知の全体像](#ch62-overview)
  - [1.1 Active Directory への攻撃経路と検知とは何か](#ch62-overview-cd7ff1d)
  - [1.2 攻撃経路の可視化と複数ホストのログ相関が解決する課題](#ch62-ov-why)
  - [1.3 全体像](#ch62-ov-flow)
- [2. 基本：守る対象、攻撃経路の全体像、検知を支える収集と相関](#ch62-basics)
  - [2.1 侵害が広がる経路と攻撃の現状](#ch62-incident-spread)
  - [2.2 守る対象と攻撃経路の全体像](#ch62-control-plane-scope)
  - [2.3 検知を支える収集、イベント、相関](#ch62-detection-and-correlation)
  - [2.4 封じ込め、回復、防御の設計](#ch62-containment-recovery)
  - [2.5 攻撃経路を見える化する評価の道具](#ch62-assessment-tools)
  - [2.6 状態の確認に使う値とコマンド](#ch62-observations)
- [3. 詳細：攻撃経路ごとの成立条件、検知、対策](#ch62-details)
  - [3.1 列挙、パスワードスプレー、資格情報の再利用](#ch62-credential-protection)
  - [3.2 Kerberos のチケットと鍵の悪用](#ch62-kerberos-protection)
  - [3.3 強制認証（coerced authentication）と NTLM リレー](#ch62-ntlm-protection)
  - [3.4 ACL、GPO、グループ、委任の濫用](#ch62-delegation-and-policy)
  - [3.5 複製と証明書によるコントロール プレーンの悪用](#ch62-replication-and-pki)
  - [3.6 鍵の登録、サービス ID、ハイブリッド環境](#ch62-hybrid-identity-protection)
  - [3.7 設定値・既定値・上限の一覧](#ch62-settings-summary)
- [4. 実機で確かめる：攻撃経路の監査と防御設定による違い](#ch62-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch62-ho-tools)
  - [4.2 LAPS の読み取り権限と Protected Users の保護を確認する](#ch62-observe-credential-protection)
  - [4.3 Kerberos チケットの暗号方式、事前認証、鍵の更新状態を確認する](#ch62-observe-kerberos-protection)
  - [4.4 SMB 署名など認証経路の保護設定を確認する](#ch62-observe-ntlm-protection)
  - [4.5 グループ・ディレクトリ変更と RBCD の記録条件を確認する](#ch62-observe-detection-and-correlation)
  - [4.6 複製権限と CA 証明書発行の監査記録を確認する](#ch62-observe-replication-and-pki)
  - [4.7 msDS-KeyCredentialLink の schemaIDGUID・設定件数・書き込み権限を確認する](#ch62-observe-keycredentiallink-acl)
  - [4.8 攻撃検知・調査の前提確認と「正常な流れとの差」の4分類](#ch62-detect-prep)
  - [4.9 探索（LDAP・ADWS・SAMR）を広い検索条件と送信元の偏りから見つける](#ch62-detect-recon)
  - [4.10 パスワード スプレーと総当たりを送信元ごとの対象アカウントの広がりから見つける](#ch62-detect-spray)
  - [4.11 Pass-the-Hash を対話型ログオンと TGT 要求の欠落から見つける](#ch62-detect-pth)
  - [4.12 Pass-the-Ticket を TGT 発行元とサービス チケット要求元の不一致から見つける](#ch62-detect-ptt)
  - [4.13 Kerberoasting を短時間の多数 SPN 要求と後続ログオンの欠落から見つける](#ch62-detect-kerberoasting)
  - [4.14 Golden Ticket を先行する TGT 発行のないサービス チケット要求から見つける](#ch62-detect-golden-ticket)
  - [4.15 特権グループ変更と RBCD 書き換えを主体と直前のコンピューター作成から見つける](#ch62-detect-priv-rbcd)
  - [4.16 強制認証（coerced authentication）と NTLM リレーを DC アカウントの非 DC 発信 NTLM ログオンから見つける](#ch62-detect-coercion-ntlm)
  - [4.17 Shadow Credentials を想定外主体の鍵登録と後続の証明書認証から見つける](#ch62-detect-shadow-cred)
  - [4.18 DCSync を非 DC 主体と想定外送信元からの複製要求から見つける](#ch62-detect-dcsync)
  - [4.19 イベントログと Advanced Hunting を前後にたどる一連の調査](#ch62-detect-investigation-flow)
- [まとめ](#ch62-summary)
- [参考資料](#ch62-references)

<a id="ch62-overview" name="ch62-overview"></a>

## 1. 概要：攻撃の経路と検知の全体像

<a id="ch62-overview-cd7ff1d" name="ch62-overview-cd7ff1d"></a>
<a id="ch62-overview-dfb7244" name="ch62-overview-dfb7244"></a>
<a id="ch62-overview-f79c6b6" name="ch62-overview-f79c6b6"></a>

### 1.1 Active Directory への攻撃経路と検知とは何か

[第60章](60-privileged-access.md#ch60-overview)で扱った特権アクセス保護の各コンポーネントを踏まえ、本章では1台の業務端末の侵害が認証基盤全体へ広がる攻撃経路、各経路の成立条件、評価ツールによる可視化、および監査ログによる検知の仕組みを扱います（管理境界を設計・導入する [Tier モデル](../GLOSSARY.md#term-tier-model)は[第64章](64-tier-model.md#ch64-overview)で扱います）。

Active Directory への攻撃は、単一の脆弱性ではなく、資格情報の露出・認証プロトコルの弱点・過剰な権限委任が連なって成立します。本章で扱う脅威の把握と検知は、次の3つの柱で成り立ちます[[1]](#ch62-ref-1)[[6]](#ch62-ref-6)[[31]](#ch62-ref-31)。

| 柱 | 対象 | 目的 |
|---|---|---|
| 攻撃経路の理解と可視化 | 資格情報、[Kerberos](../GLOSSARY.md#term-kerberos)、強制認証と NTLM リレー、[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）・[グループ ポリシー オブジェクト](../GLOSSARY.md#term-gpo)（GPO）・委任、複製、AD CS、ハイブリッド連携 | 端末の侵害からコントロール プレーンへ到達する成立条件を特定し、BloodHound や PingCastle で隠れた経路を洗い出す |
| 監査収集とイベント相関 | DC・認証用証明機関（[CA](../GLOSSARY.md#term-ca)）・メンバー サーバー・クライアントの Security ログ、[組織単位](../GLOSSARY.md#term-ou)（OU）などの SACL、Defender for Identity | 認証要求と実際の接続・属性変更を複数ホスト間で突き合わせ、正常運用と攻撃を見分ける |
| 対策と回復の連携 | 暗号・署名・チャネル保護の段階的強制と、資格情報の種類ごとの失効・回復境界 | 成立条件を閉じる優先順位を定め、侵害時に無効化すべき鍵・チケット・証明書を漏れなく切り分ける |

検知と設定強化が保証することと、単体では保証しないことを整理します[[1]](#ch62-ref-1)[[6]](#ch62-ref-6)[[31]](#ch62-ref-31)。

| 保証すること | 単体では保証しないこと |
|---|---|
| 監査ポリシー・SACL・ログ収集が正常なら、主要な権限昇格・秘密抽出の痕跡を事後および準リアルタイムに追えること | 収集が途切れた期間や SACL 未設定オブジェクトへの操作を後から復元できること |
| SMB 署名・[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）署名・[チャネル バインディング](../GLOSSARY.md#term-ldap-channel-binding)・AD CS の拡張保護（EPA）などにより中継やダウングレードの成立条件を閉じられること | 1つのプロトコルを強化するだけで別プロトコル（HTTP の Web 登録やリモート プロシージャ コール（[RPC](../GLOSSARY.md#term-rpc)）など）の経路まで同時に防げること |
| 評価ツールで既存の過剰権限や最短攻撃経路を定量化できること | 評価を実行しただけで設定の修正や進行中の攻撃の阻止まで完了すること |

攻撃経路と検知の仕組みは、次の作業で必要になります。

- セキュリティ評価：BloodHound や PingCastle の結果を読み解き、どの設定と権限から優先して閉じるかを決める
- 監視と調査：`4662`・`5136`・`4769`・`4886` などのイベントから、誤検知と実際の侵害を切り分ける
- 強化の展開：RC4 廃止、[強い証明書マッピング](../GLOSSARY.md#term-strong-certificate-mapping)、SMB／[LDAP 署名](../GLOSSARY.md#term-ldap-signing)、AD CS の EPA などを監査から強制へ安全に移行する

<a id="ch62-ov-why" name="ch62-ov-why"></a>

### 1.2 攻撃経路の可視化と複数ホストのログ相関が解決する課題

Active Directory では、認証された一般ユーザーでもディレクトリ内のグループ所属、ACL、GPO リンク、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）、[証明書テンプレート](../GLOSSARY.md#term-certificate-template)の多くを読み取れる設計になっています[[1]](#ch62-ref-1)[[59]](#ch62-ref-59)。そのため、攻撃者は管理者権限を持たない初期侵入の直後から、管理者が意図していなかった権限の連鎖を探し出し、最も抵抗の少ない経路でコントロール プレーンへ進みます[[1]](#ch62-ref-1)[[58]](#ch62-ref-58)。

攻撃は複数のプロトコルとホストをまたぐため、単一のイベント番号のアラートや DC の OS パッチ適用だけでは防御が完結しません。たとえば強制認証で DC から引き出した NTLM 認証を AD CS の Web 登録へ中継する経路（ESC8）では、DC 側のパッチ適用だけでは足りません。不要な Print Spooler の停止に加え、AD CS 側の HTTPS と認証の拡張保護（Extended Protection for Authentication、EPA）、NTLM 制限を重ねる必要があります[[59]](#ch62-ref-59)[[60]](#ch62-ref-60)。また、Kerberos の[サービス チケット](../GLOSSARY.md#term-service-ticket)要求（`4769`）は DC に残る一方、実際の接続成否（`4624`／`4625`）は接続先ホストに残るため、1台のログだけでは攻撃の成否を判定できません[[10]](#ch62-ref-10)[[36]](#ch62-ref-36)。

本章が扱う5つの課題と、それに対応する仕組み・観測点は次のとおりです。

| 課題 | 求められること | 主な仕組み・観測点 |
|---|---|---|
| コントロール プレーンへ届く隠れた経路の把握 | DC 以外のコントロール プレーン（CA・仮想化・バックアップ・同期）と権限の連鎖を漏れなく洗い出す | コントロール プレーンの範囲定義（[2.2節](#ch62-control-plane-scope)）、BloodHound・PingCastle による評価（[2.5節](#ch62-assessment-tools)） |
| 監査の空白と単一イベントの誤判定 | 収集の正常性を保ち、複数ホストのイベントを相関させて正常処理と区別する | 収集基盤・Defender for Identity・`4662`／`5136` の前提条件と相関（[2.3節](#ch62-detection-and-correlation)） |
| 資格情報と Kerberos 鍵の悪用 | パスワード スプレー、再利用、Kerberoasting、Golden／Silver Ticket の成立条件と検知点を押さえる | [Protected Users](../GLOSSARY.md#term-protected-users)、AES 移行と `4769` 暗号欄、`krbtgt` 二重リセット（[3.1節](#ch62-credential-protection)・[3.2節](#ch62-kerberos-protection)） |
| 強制認証と NTLM リレーの遮断 | EFSRPC・Print Spooler などの強制認証と、SMB・LDAP・AD CS Web 登録（ESC8）への中継を防ぐ | DC の Print Spooler 無効化、SMB／LDAP 署名・チャネル バインディングトークン（CBT）、AD CS の EPA・HTTPS・NTLM 制限（[3.3節](#ch62-ntlm-protection)） |
| ACL・委任・複製・証明書・ハイブリッド越境の悪用 | 特権グループ外の変更権、リソースベースの制約付き委任（RBCD）、DCSync、AD CS、Shadow Credentials、クラウド越境を検知・制限する | 最小権限委任、`4662`・`5136`・`4886`／`4887`・強い証明書マッピング（[3.4節](#ch62-delegation-and-policy)〜[3.6節](#ch62-hybrid-identity-protection)） |

<a id="ch62-ov-flow" name="ch62-ov-flow"></a>

### 1.3 全体像

業務端末の侵害がコントロール プレーンの侵害へつながる経路の全体像を、[図62-1](#figure-62-security-attacks-defense-tier-model-05)に示します。

<a id="figure-62-security-attacks-defense-tier-model-05" name="figure-62-security-attacks-defense-tier-model-05"></a>

![図62-1 端末の侵害がコントロール プレーンの侵害になる経路](../images/62-security-attacks-defense-tier-model-05.png)

**図62-1**　端末の侵害がコントロール プレーンの侵害になる経路

[図62-1](#figure-62-security-attacks-defense-tier-model-05)のとおり、侵害された業務端末に残る資格情報とチケット、操作できる管理セッション、その端末から使える変更権限が足掛かりとなり、攻撃者は別の主体の権利を得てコントロール プレーンへ到達します。DC、認証用 CA、GPO、同期基盤まで支配が及ぶと、最初の端末を再インストールしても侵害は終わりません。

本章では、この経路を2つの枠組みの言葉で表します。大枠は Lockheed Martin の Cyber Kill Chain で、侵害がどの段階まで進んだかを表します。段階は、偵察（Reconnaissance）、武器化（Weaponization）、配送（Delivery）、攻撃（Exploitation）、インストール（Installation）、C2（Command and Control）、目的の実行（Actions on Objectives）の7つです。本章が扱う Active Directory への攻撃のほとんどは、端末に足場を得た後、つまりインストールと C2 の後の目的の実行の中で起きます。その中で攻撃者がいま何をしているかは、MITRE ATT&CK の戦術で表します。本章で使う戦術は、探索（Discovery、TA0007）、資格情報へのアクセス（Credential Access、TA0006）、横展開（Lateral Movement、TA0008）、権限昇格（Privilege Escalation、TA0004）、永続化（Persistence、TA0003）です。2つの枠組みの関係と、各技法の群がどの戦術に当たるかは、[2.2.3節](#ch62-control-plane-scope-3ea84d7)の[図62-4](#figure-62-security-attacks-defense-tier-model-31)と表に示します。[[71]](#ch62-ref-71)[[72]](#ch62-ref-72)

<a id="ch62-basics" name="ch62-basics"></a>

## 2. 基本：守る対象、攻撃経路の全体像、検知を支える収集と相関

<a id="ch62-incident-spread" name="ch62-incident-spread"></a>

### 2.1 侵害が広がる経路と攻撃の現状

一台の業務端末の侵害は、端末に残る資格情報や管理経路を通じて認証基盤のコントロール プレーンへ広がります。公開事例が示す連鎖と、2025〜2026年の Windows による強化が作用する段階を対応付けることで、防御の優先順位が見えてきます。

<a id="ch62-incident-spread-e554fe6" name="ch62-incident-spread-e554fe6"></a>

#### 2.1.1 一台の端末の侵害が認証基盤の侵害になる経路

業務端末が侵害され、その端末へ管理者がログオンしていたとします。ここで問題になるのは、攻撃者に管理者の名前を知られることではありません。端末に露出した資格情報やチケット、操作可能な管理セッション、その端末から利用できる変更権限が、次のシステムへ進む足掛かりになります。こうした経路から別の主体の権利を得て、DC、認証用の CA、GPO、同期基盤などを制御できるようになると、最初の端末を再インストールしても侵害は終わりません。[[1]](#ch62-ref-1)[[4]](#ch62-ref-4)[[25]](#ch62-ref-25)

[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）が持つのは、単なるアカウント一覧ではありません。認証、認可情報の配布、管理設定、[信頼関係](../GLOSSARY.md#term-ad-trust)を支える情報であり、これらを制御する領域はコントロール プレーン（コントロールプレーン、control plane）と呼ばれます。認証基盤の変更権限を持つ者は、個別サーバーのアクセス制御リスト（ACL）が厳しくても、認証主体や管理設定を別の経路から操作できる場合があります。AD の防御では DC への直接侵入に加えて、コントロール プレーンへつながる管理経路、秘密情報、変更権限が中心的な保護対象となります。管理者がログオンした業務端末が侵害されたとき、その端末に残るものがコントロール プレーンへ及ぶ流れを[図62-1](#figure-62-security-attacks-defense-tier-model-05)に示します。

攻撃の名称が異なっても、侵害に使う権利、その権利が伝わる仕組み、観測点、回復する対象には共通する関係があります。次の4つを対応付けると、個々の技法を1つの侵害経路として捉えられます。

1. 攻撃者が必要とする資格情報または権限。
2. その権利が次のシステムへ伝わる仕組み。
3. 正常な処理と区別するために必要な観測点。
4. 経路を切る制御と、侵害済みの秘密・設定を回復する作業。

通信の暗号化、多要素認証（MFA）の導入、Domain Admins の削減は、いずれも重要な対策です。ただし、それぞれが保護する範囲は限られます。認証済みの主体による権限濫用、CA の秘密鍵や DC のバックアップの流出、下位の環境から上位の管理基盤を変更できる経路は、これらの対策だけでは解消されません。どの対策が経路のどこを守るのかを理解することが、防御設計の出発点になります。[[4]](#ch62-ref-4)[[5]](#ch62-ref-5)[[29]](#ch62-ref-29)

<a id="ch62-incident-spread-eda07d6" name="ch62-incident-spread-eda07d6"></a>

#### 2.1.2 公開事例に見る侵害経路

CISA と国際パートナーの「Detecting and Mitigating Active Directory Compromises」は、AD 侵害に使われる典型的な技法を、検知と緩和策とともに整理しています。そこに現れるのは、資格情報、委任、アクセス制御、証明書、複製、管理設定を横断する経路です。AD 侵害は特定の脆弱性を1つ修正すれば解決する問題とは限りません。[[1]](#ch62-ref-1)

具体例が Microsoft Threat Intelligence による Storm-0501の報告です。2024年9月に公開され、2025年8月に更新された報告では、オンプレミス環境の資格情報と管理権限が、同期基盤やクラウドの権限を介してハイブリッド環境の侵害へつながった事例が示されています。2025年8月の追加報告ではデータの持ち出しに加え、クラウド上のデータやバックアップの破壊も取り上げられています。[[2]](#ch62-ref-2)[[3]](#ch62-ref-3)

公開事例から学べるのは、攻撃が成功した条件と、権限が伝わった経路です。自組織の同期方式、クラウドロール、MFA、管理端末、バックアップ権限に同様の条件があるかを照合すれば、防御上の課題を具体化できます。一方、こうした事例は被害率を測る統計ではありません。事例の件数だけから、AD 侵害の発生率や2026年全体の被害傾向を数量的に導くことはできません。

<a id="ch62-incident-spread-536e778" name="ch62-incident-spread-536e778"></a>

#### 2.1.3 2025〜2026年の強化と既存環境に残る条件

現行 Windows では、古い暗号・認証方式の削除や既定値の強化が進んでいます。これらの変更が有効になる条件は、OS のバージョン、更新プログラム、新規展開かアップグレードか、明示的なポリシーによって異なります。新しい OS を導入しても、既存の通信やアカウントがどの設定で動作するかは、それぞれの条件で決まります。[[14]](#ch62-ref-14)[[15]](#ch62-ref-15)[[16]](#ch62-ref-16)[[18]](#ch62-ref-18)[[20]](#ch62-ref-20)

[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）は Kerberos のチケットを発行する DC のサービスです（[3.2節](#ch62-kerberos-protection)）。CBT は、TLS 上の認証をその TLS セッションに結び付ける仕組みです（[3.3節](#ch62-ntlm-protection)）。

|確認する面|現行の強化または機能|防御上の注意|
|---|---|---|
|Kerberos|RC4 依存を減らす2026年の KDC 変更（段階は[3.2.2節](#ch62-kerberos-protection-b72ce35)）|更新の適用と強制段階、明示的な暗号設定、実際の AES 鍵を確認する|
|LDAP|Server 2025の署名要求と CBT の既定|新規展開と既存設定の継承を分ける。署名と TLS と CBT は同じ機能ではない|
|Server Message Block（SMB）|OS・エディション・方向ごとの署名要求|Windows Server 2025 という名称だけで全接続の両方向署名を保証しない|
|証明書認証|証明書とアカウントの強いマッピング|CA やテンプレートの制御権、秘密鍵の窃取まで防ぐものではない|
|資格情報保護|保護された管理端末、ローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）保護など|侵害済みの管理端末から正規の管理操作を行う経路は別に残る|
|検知|Defender for Identity のセンサーと監査|センサーの対象、バージョン、更新、ライセンス、必要なログと正常性を確認する|

暗号・認証方式の強化と、権限の連鎖の整理は、異なる面を保護する作業です。AES への移行後も、弱いサービス アカウントのパスワード、誤った登録権限、広い複製権限、下位端末へ露出した上位資格情報は残り得ます。プロトコルの強化を権限設計の代わりとせず、両方を進める理由はここにあります。

実機で確かめる：[4.3.4 msDS-SupportedEncryptionTypes とローカル ポリシーの暗号設定を比較する](#ch62-observe-kerberos-enctype-ad-vs-policy)

<a id="ch62-hardening-rollout" name="ch62-hardening-rollout"></a>

#### 2.1.4 DC のセキュリティ更新の監査と強制

監査段階のイベントは、将来拒否される通信を見つける材料です。強制後のイベントは、既に止められた通信を示すことがあります。同じ接続の失敗でも、どの検査に掛かったかによって、調べる DC、端末、設定が変わります。Windows Server 2025 を含む環境では、OS 名に加え、各 DC に適用された累積更新と実効ポリシーを確かめます。

| 保護する段階 | 更新の段階と確認する記録 | 詳しい説明 |
|---|---|---|
| [Netlogon](../GLOSSARY.md#term-netlogon) の[セキュア チャネル](../GLOSSARY.md#term-netlogon-secure-channel) | CVE-2020-1472 の対策は2020年 8月に導入され、2021年2月の更新で強制へ移りました。5829 は初期段階で記録された許可、5827・5828 は端末または信頼アカウントの拒否です[[50]](#ch62-ref-50)。 | [信頼とセキュア チャネル](29-trusts.md#ch29-tdo-and-trust-keys-3c06023) |
| Netlogon のリモートプロシージャコール（RPC）の保護 | CVE-2022-38023 の対策では、署名だけではなく sealing を要求します。2023年7月の更新で `RequireSeal` の互換モードは廃止されて完全強制となり、5838（クライアント）・5839（信頼）は署名のみで拒否された接続のエラー記録です。5840 は RC4 の使用を示す警告（`RejectMd5Clients` で拒否した場合は 5841）であり、sealing の要求と RC4 の制限は別です[[51]](#ch62-ref-51)。 | [Netlogon の保護と通信](29-trusts.md#ch29-tdo-and-trust-keys-3c06023) |
| コンピューター アカウント名と特権属性証明書（[PAC](../GLOSSARY.md#term-pac)）の要求者 | セキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）の 16990・16991 はそれぞれアカウント種類または末尾 `$` 名前の制約による拒否です。KDC の 36・37・38 は PAC 自体の欠落、または PAC の要求者情報の欠落・不一致です。後者は2022年 10月以降の更新で強制となりました[[52]](#ch62-ref-52)[[53]](#ch62-ref-53)。 | [コンピューター アカウント](34-security-principals.md#ch34-computer-accounts-50f550e)、[PAC の要求者](31-kerberos.md#ch31-pac-and-authorization-c2f54b3) |
| PAC の署名 | KB5020805 は署名の追加と監査を経て、2023年10月の更新で完全強制に移りました。イベント 43・44 で署名の検証失敗と欠落を区別します[[54]](#ch62-ref-54)。 | [PAC の署名](31-kerberos.md#ch31-pac-and-authorization-4bff5cc) |
| Kerberos のサービス チケットの暗号方式 | 2026年の RC4 関連変更は、主に暗号化の種類が明示されていないアカウントに関係します。更新状況とイベントを、実際のサービスと暗号化の種類に結び付けて確認します[[14]](#ch62-ref-14)。 | [図62-18](#figure-62-security-attacks-defense-tier-model-19) |
| 証明書からアカウントへの対応付け | KB5014754 では2025年 2月に完全強制が既定となり、同年9月の更新で互換モードへの切り替えが廃止されました。KDC の記録を使い、証明書が信頼されない失敗と、対応付けの失敗を分けます[[20]](#ch62-ref-20)。 | [強制の日程](58-certificate-account-mapping.md#ch58-enforcement-timeline)、[観測点](58-certificate-account-mapping.md#ch58-mapping-diagnostics) |
| LDAP 署名とチャネル バインディング | LDAP 署名の要件と、TLS 上の認証を結び付ける CBT は別の設定です。Windows Server 2025 の新規展開と、既存の実効ポリシーを区別します。Directory Service ログで、署名の記録（2889 など）と CBT の記録（3039 など）を照合します[[15]](#ch62-ref-15)[[16]](#ch62-ref-16)。 | [LDAP の保護とイベント](18-ldap-security.md#ch18-hands-on) |

更新後に業務の通信が止まった場合は、イベントの時刻と対象アカウントを確認し、機器の更新や設定の修正で対応します。互換モードは移行期間のために用意されたものなので、恒久的な対処には使えません。監査ポリシーは GPO で各ホストへ配布し（[第47章 2.8.6節](47-security-settings.md#ch47-ad-directory-audit)）、イベントの収集と保持は中央の監視基盤へ統合します（[第67章](67-security-audit-logs.md#ch67-overview)）。

監査結果を展開の判断に使う場合は、イベントを集めた DC、対象のサービス、観測期間を一緒に記録します。イベントが0件でも、その期間に月次処理や証明書を使う機器の再接続が起きていなければ、その経路は未確認です。逆にイベントが出ても、対応する更新の段階で意味が違います。業務の成否と結び付けてから、[第74章の移行前の調査](74-windows-server-2025-migration.md#ch74-migration-prerequisites-635ba9a)に進みます。

さらに詳しく：[3.1 列挙、パスワードスプレー、資格情報の再利用](#ch62-credential-protection)、[3.2 Kerberos のチケットと鍵の悪用](#ch62-kerberos-protection)

<a id="ch62-control-plane-scope" name="ch62-control-plane-scope"></a>

### 2.2 守る対象と攻撃経路の全体像

侵害がコントロール プレーンへ届くかどうかは、攻撃者がどの資産を制御でき、どの秘密を取得できるかで決まります。DC 以外の管理基盤を含む保護対象と秘密の種類を棚卸しし、攻撃技法を段階と群に分けて対応付けると防御の抜けが見えます。

<a id="ch62-control-plane-scope-1be09ee" name="ch62-control-plane-scope-1be09ee"></a>

#### 2.2.1 DC 以外にあるコントロール プレーンへの経路

コントロール プレーンの保護対象は特権グループの一覧だけでは見えてきません。ある主体が変更できる対象と、取得できる秘密をたどると、DC 以外のシステムも認証基盤の安全性を左右していることが分かります[[4]](#ch62-ref-4)。DC の外にあって DC の動作や秘密に影響し得る対象を、[図62-2](#figure-62-security-attacks-defense-tier-model-06)に示します。

<a id="figure-62-security-attacks-defense-tier-model-06" name="figure-62-security-attacks-defense-tier-model-06"></a>

![図62-2 DC を制御できる DC 以外の対象](../images/62-security-attacks-defense-tier-model-06.png)

**図62-2**　DC を制御できる DC 以外の対象

[図62-2](#figure-62-security-attacks-defense-tier-model-06)が示すように、仮想化ホストやバックアップ、CA、GPO、特権グループの ACL、同期基盤、管理端末や監視基盤といった DC 以外のシステムも、制御できる主体しだいで DC の動作や秘密を左右できます。どの対象も、DC そのものの管理権限を持たずにコントロール プレーンへ影響を及ぼし得る点が共通します。

各対象を制御できる主体は、それぞれ次のような影響を及ぼし得ます。表の[特権アクセスワークステーション](../GLOSSARY.md#term-paw)（PAW）は、特権の管理作業に使う専用の管理端末です[[5]](#ch62-ref-5)。Endpoint Detection and Response（EDR）は、端末の活動を監視し、脅威を検出して対応する製品です。

|対象・能力|侵害時に評価する影響|
|---|---|
|DC の OS、ディレクトリ DB、認証処理|アカウント、秘密、認証結果、複製される設定を制御し得る|
|DC の仮想化ホスト、ストレージ、管理コンソール|ゲスト OS の管理権を持たなくても、ディスクやメモリー、起動・復元に影響し得る|
|DC のバックアップと復元システム|過去の秘密を含む DB を取得でき、復元する状態を選べる|
|認証に使う CA、テンプレート、登録経路|他の主体として使える証明書や、認証の信頼経路を制御し得る|
|DC・管理端末へ適用される GPO と [SYSVOL](../GLOSSARY.md#term-sysvol)|起動・ログオン・管理設定を上位の端末へ配布できる|
|特権グループ、オブジェクトの ACL・Owner|秘密や権限を得る主体を追加・変更できる|
|同期・フェデレーション・ID 管理システム|オンプレミスとクラウドの間に権限や認証結果を伝える場合がある|
|PAW、EDR、構成管理、監視基盤の管理権|上位資格情報を使う端末や上位サーバーへコード・設定を配布できる場合がある|

こうした資産の重要度は制御できる範囲によって決まります。CA であれば、発行した証明書が誰の何の認証に信頼されるかが分類の基準になります。仮想化ホストであれば、DC や認証基盤を制御できるホストと、限定された業務サーバーだけを制御するホストでは影響範囲が異なります。同じ種類の機器でも、制御できる範囲が違えば、必要な管理境界も違います。[[4]](#ch62-ref-4)[[29]](#ch62-ref-29)

<a id="ch62-control-plane-scope-20a495e" name="ch62-control-plane-scope-20a495e"></a>

#### 2.2.2 秘密の種類と回復の作業

資格情報には、パスワードのほかにハッシュ、Kerberos の鍵とチケット、証明書と秘密鍵、セッション トークンなども含まれ、それぞれ検証する主体と利用可能な期間が異なります。侵害後に何を更新・撤回するべきかは、どの資格情報がどの経路で使われたかによって変わります。

|資格情報の種類|利用・回復を考えるときの区別|
|---|---|
|NT LAN Manager（NTLM）のパスワード由来の秘密|平文を知らなくても認証へ再利用され得る。対象アカウントと受け入れる認証方式を調べる|
|Kerberos の長期鍵|ユーザー、サービス、krbtgt などで影響範囲が異なる|
|チケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）とサービス チケット|発行元、対象サービス、有効期間、キャッシュと既存セッションを区別する|
|証明書と秘密鍵|パスワード変更だけでは資格情報の失効にならない場合がある|
|クラウドのセッション・トークン|オンプレミスのパスワード変更と、クラウド側のセッション撤回は別の作業である|
|バックアップ中の秘密|現在の設定から取り除いても、保管済みデータの取扱いと権限が残る|

この違いから、回復の範囲も変わります。秘密が露出した可能性のある期間、取得できる主体、複製先、バックアップ先を把握することで、更新や失効の対象を限定できます。回復が成立するのは、問題の資格情報を使っていた検証者が、それを受け入れなくなったときです。何を変更したかに加えて、誰がいつから受け入れなくなるかが重要になります。[[21]](#ch62-ref-21)[[25]](#ch62-ref-25)[[27]](#ch62-ref-27)

<a id="ch62-control-plane-scope-3ea84d7" name="ch62-control-plane-scope-3ea84d7"></a>

#### 2.2.3 攻撃経路の段階と技法の群

典型的な侵害は、端末の侵害から、資格情報と変更権限の露出・利用、コントロール プレーンへの到達、永続化や業務影響へと進みます（[図62-3](#figure-62-security-attacks-defense-tier-model-01)）。

<a id="figure-62-security-attacks-defense-tier-model-01" name="figure-62-security-attacks-defense-tier-model-01"></a>

![図62-3 資格情報と変更権限からコントロール プレーンへ到達する経路](../images/62-security-attacks-defense-tier-model-01.png)

**図62-3**　資格情報と変更権限からコントロール プレーンへ到達する経路

[図62-3](#figure-62-security-attacks-defense-tier-model-01)のとおり、典型的な侵害は端末の侵害から資格情報と変更権限の露出・利用を経て、コントロール プレーンへの到達、さらに永続化や業務影響へと進みます。もっとも、これは侵害を理解するための1つのモデルです。公開サービスの脆弱性から直接上位サーバーへ入る場合や、広い権限を持つサービス アカウントが起点になる場合は、途中の段階から経路が始まります。

この段階を、攻撃全体の流れの中に置いたものが[図62-4](#figure-62-security-attacks-defense-tier-model-31)です。上段は Cyber Kill Chain の7つの段階で、侵害が「どの段階まで進んだか」を表します。下段は、そのうち目的の実行の中を ATT&CK の戦術で分けたもので、攻撃者が「いま何をしているか」を表します。[[71]](#ch62-ref-71)[[72]](#ch62-ref-72)

<a id="figure-62-security-attacks-defense-tier-model-31" name="figure-62-security-attacks-defense-tier-model-31"></a>

![図62-4 攻撃の流れと本章が扱う範囲](../images/62-security-attacks-defense-tier-model-31.png)

**図62-4**　攻撃の流れと本章が扱う範囲

[図62-4](#figure-62-security-attacks-defense-tier-model-31)の上段のうち、偵察から C2 までは、メールや Web を経由して業務端末に足場を置き、外から操作できるようにするまでの段階です。本章の技法のほとんどは、この足場を得た後に始まります。そのため、Kill Chain の段階としてはほとんどが目的の実行に入り（外部の認証経路へのパスワードスプレーは、足場を得る前に行われることもあります）、Kill Chain だけでは技法の違いを区別できません。下段の ATT&CK の戦術で分けると、技法の違いが見えます。探索（TA0007）ではディレクトリを読んで経路を探し、資格情報へのアクセス（TA0006）では秘密やチケットを得ます。横展開（TA0008）では得た材料でほかの端末へ入り、権限昇格（TA0004）では変更権限で上位の権利を得ます。永続化（TA0003）は、鍵やチケット、証明書で再び入れる状態を作る段階です。実際の侵害では、この順に一度だけ進むとは限りません。横展開や権限昇格で得た権利を使って探索に戻り、次の経路を探すことを繰り返します。

本章の技法の群と、ATT&CK の戦術・技術の番号、第3部で扱う節の対応は、次の表のとおりです。ATT&CK の戦術は、その技術を使う直接の目的を表します。そのため、本章の流れでの使われ方と ATT&CK の戦術が一致しない技術があります。その場合は、表の「戦術」の欄に本章の流れでの使われ方を補足しています。[[21]](#ch62-ref-21)[[22]](#ch62-ref-22)[[23]](#ch62-ref-23)[[24]](#ch62-ref-24)[[25]](#ch62-ref-25)[[73]](#ch62-ref-73)

|技法の群|ATT&CK の戦術|技術の番号|第3部の節|
|---|---|---|---|
|列挙|探索（TA0007）|T1087.002（ドメインのアカウントの探索）、T1069.002（ドメインのグループの探索）|[3.1.1節](#ch62-credential-protection-6038b3b)|
|パスワードスプレー|資格情報へのアクセス（TA0006）|T1110.003|[3.1.1節](#ch62-credential-protection-6038b3b)|
|Pass-the-Hash／Pass-the-Ticket|横展開（TA0008）|T1550.002、T1550.003|[3.1.2節](#ch62-credential-protection-4453b22)・[3.1.3節](#ch62-credential-protection-0a24a57)|
|Kerberoasting／AS-REP roasting|資格情報へのアクセス（TA0006）|T1558.003、T1558.004|[3.2.1節](#ch62-kerberos-protection-5050fba)・[3.2.2節](#ch62-kerberos-protection-b72ce35)|
|Golden Ticket／Silver Ticket|資格情報へのアクセス（TA0006）。本章の流れでは、鍵を得た後に再び入るための永続化の手段として使われる|T1558.001、T1558.002|[3.2.3節](#ch62-kerberos-protection-47e5cfe)|
|強制認証と NTLM リレー|資格情報へのアクセス（TA0006）|T1187（強制認証）、T1557.001（名前解決の偽装と SMB のリレー）|[3.3.1節](#ch62-ntlm-coercion)〜[3.3.3節](#ch62-ntlm-adcs-esc8)|
|ACL・GPO・グループ・委任の濫用|権限昇格（TA0004）、永続化（TA0003）|T1098（アカウントの操作）、T1484.001（[グループポリシー](../GLOSSARY.md#term-group-policy)の変更）|[3.4.1節](#ch62-delegation-and-policy-38f3c5f)・[3.4.2節](#ch62-delegation-and-policy-c832a20)|
|DCSync／DCShadow|DCSync は資格情報へのアクセス（TA0006）。DCShadow は、本章の5つの戦術の外にある、検知や防御の働きを損なう戦術に分類される|T1003.006、T1207|[3.5.1節](#ch62-replication-and-pki-d354d55)・[3.5.2節](#ch62-replication-and-pki-a31bc52)|
|AD CS の悪用|資格情報へのアクセス（TA0006）。本章の流れでは、他の主体として認証するための権限昇格の手段として使われる|T1649|[3.5.3節](#ch62-replication-and-pki-568b1bb)・[3.5.4節](#ch62-replication-and-pki-ecf826c)（Web 登録へのリレーは[3.3.3節](#ch62-ntlm-adcs-esc8)）|
|Shadow Credentials|永続化（TA0003）、権限昇格（TA0004）|T1098|[3.6.1節](#ch62-hybrid-identity-protection-76ad24c)|
|ハイブリッド環境への越境|資格情報へのアクセス（TA0006）、永続化（TA0003）、権限昇格（TA0004）|T1556.007（ハイブリッド ID の認証処理の変更）、T1484.002（信頼の変更）|[3.6.2節](#ch62-hybrid-identity-protection-4fe14de)|

どの段階から始まっても、追うべき要素は主体、開始端末、アクセス先、使われた権限、変更した設定、残された資格情報です。攻撃に正規の管理ツールが使われることもあるため、実行ファイル名だけでは正常と異常を識別できません。攻撃名にこれらの要素を重ねると、侵害の範囲と防御すべき経路が具体的になります。[[2]](#ch62-ref-2)[[3]](#ch62-ref-3)[[6]](#ch62-ref-6)

|技法の群|成立に必要な主な条件|中心となる防御の面|詳しい説明|
|---|---|---|---|
|列挙・パスワードスプレー|到達できる認証経路、利用可能なアカウント情報|認証経路、認証、失敗の相関と利用者保護|[3.1.1節](#ch62-credential-protection-6038b3b)|
|資格情報の取得と再利用|露出した秘密、侵害端末、受け入れる認証方式|端末保護、特権ログオン分離、資格情報の更新|[3.1.2節](#ch62-credential-protection-4453b22)・[3.1.3節](#ch62-credential-protection-0a24a57)|
|Kerberoasting／AS-REP roasting|該当するチケットやアカウント条件、推測可能な秘密|サービス ID、事前認証、暗号と鍵、KDC 監査|[3.2.1節](#ch62-kerberos-protection-5050fba)・[3.2.2節](#ch62-kerberos-protection-b72ce35)|
|チケット・証明書の偽造|検証に使う鍵や発行権限の侵害|コントロール プレーン、公開鍵基盤（PKI）、失効と回復|[3.2.3節](#ch62-kerberos-protection-47e5cfe)・[3.5.3節](#ch62-replication-and-pki-568b1bb)・[3.5.4節](#ch62-replication-and-pki-ecf826c)|
|NTLM リレー|認証を中継できる経路と、保護が不足した受信サービス|プロトコルごとの署名・結合、不要な受信経路の除去|[3.3節](#ch62-ntlm-protection)|
|ACL・GPO・委任の濫用|対象に対する変更権限や設定の組合せ|権限経路、変更監査、管理境界|[3.4節](#ch62-delegation-and-policy)|
|DCSync／DCShadow|複製権限や DC 関連の強い変更権限|複製元の識別、権限の最小化、構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）監査|[3.5.1節](#ch62-replication-and-pki-d354d55)・[3.5.2節](#ch62-replication-and-pki-a31bc52)|
|鍵の登録とハイブリッド環境への越境|代替鍵の書き込み権、同期・フェデレーション・クラウド側の権限など|複数のコントロール プレーンを含む設計、クラウド監査と撤回|[3.6節](#ch62-hybrid-identity-protection)|

各技法は独立しているとは限りません。たとえば、ACL の誤委任によって得た権利から複製を悪用し、取得した秘密をチケット偽造に使う経路があります。この場合、最初の誤委任を修正しても、既に取得された秘密は残ります。起点となった弱点の除去と、その先で得られた権利・秘密の回復は、別々に必要な作業です。

防御側が探す記録の条件は、攻撃者の工夫から決まります。たとえば Kerberoasting で RC4 のサービス チケット要求を探すのは、攻撃者が RC4 のチケットを選ぶからです。[第4部](#ch62-hands-on)の[4.9節](#ch62-detect-recon)〜[4.18節](#ch62-detect-dcsync)では、同じ技法を同じ段の番号と名前で図に示し、段ごとに記録が残る場所を実機の記録で確かめます。

さらに詳しく：[3.4 ACL、GPO、グループ、委任の濫用](#ch62-delegation-and-policy)、[3.5 複製と証明書によるコントロール プレーンの悪用](#ch62-replication-and-pki)、[3.6 鍵の登録、サービス ID、ハイブリッド環境](#ch62-hybrid-identity-protection)

<a id="ch62-detection-and-correlation" name="ch62-detection-and-correlation"></a>

### 2.3 検知を支える収集、イベント、相関

資格情報の再利用や委任・複製・証明書の悪用といった攻撃経路（[2.2.3節](#ch62-control-plane-scope-3ea84d7)）を検知するには、まず収集する記録の範囲と条件をそろえます。そのうえで、DC 側の Windows イベント ログと Microsoft Defender for Identity（MDI）、端末側の Microsoft Defender for Endpoint（MDE）を突き合わせ、相関の仮説を立てます。

<a id="ch62-detection-and-correlation-cfe53b3" name="ch62-detection-and-correlation-cfe53b3"></a>

#### 2.3.1 収集の範囲と正常性

認証基盤への攻撃経路は、複数のシステムを横断しています。DC の記録、端末・サーバーの活動、PKI・同期基盤の記録を相関し、調査・封じ込め・回復へつなぐ流れを[図62-5](#figure-62-security-attacks-defense-tier-model-02)に示します。

<a id="figure-62-security-attacks-defense-tier-model-02" name="figure-62-security-attacks-defense-tier-model-02"></a>

![図62-5 複数の観測点を相関して調査と回復へつなぐ流れ](../images/62-security-attacks-defense-tier-model-02.png)

**図62-5**　複数の観測点を相関して調査と回復へつなぐ流れ

[図62-5](#figure-62-security-attacks-defense-tier-model-02)から分かるとおり、DC の記録、端末・サーバーの活動、PKI・同期基盤の記録という複数の観測点から集めた情報を資産一覧と突き合わせることで、調査・封じ込めから回復と再発防止へつなげられます。1台の DC の記録や1種類のイベントは、この流れの一部にすぎません。検知の前提となるのは、必要な経路が収集範囲に含まれ、その記録が継続して届くことです。

|観測面|確認する記録・状態|代表的な欠落|
|---|---|---|
|DC|Kerberos／NTLM、ディレクトリ操作、複製、構成変更|一部 DC 未収集、監査未設定、SACL 不足、上書きされたログ|
|端末・業務サーバー|ログオン、プロセス、接続、資格情報へ関係する活動|DC ログだけを集め、秘密を取得した端末を観測しない|
|AD CS|要求・発行・失効、CA 設定、テンプレート、登録エンドポイント|センサー配置と CA の監査設定を別に確認していない|
|同期・フェデレーション|サービス・管理ロール・認証・設定変更|AD だけを監視し、接続先のコントロール プレーンを調べない|
|バックアップ・仮想化|読出し、エクスポート、復元、管理・削除|ゲスト DC の監査でホスト側の活動も見えると誤解する|
|収集・検知基盤|データ遅延、時刻、センサー正常性、停止・設定変更|「アラート0件」を観測欠落と区別できない|

[Windows Event Forwarding](../GLOSSARY.md#term-wef) は、選択したイベントを収集サーバーへ転送する仕組みです。元の端末で記録されていないイベントは、転送先にも現れません。したがって、収集の設計は転送設定から始まるのではなく、監査ポリシー、必要な SACL、イベントチャネルから始まります。その上に、権限、保存容量、購読、収集状態の管理が重なります。[[30]](#ch62-ref-30)

収集したログ自体も保護対象です。オブジェクト、利用者、端末、コマンドなどの機密情報が含まれる場合があり、秘密値の不要な収集・公開は別の露出経路を生みます。また、侵害された管理者が同じ権限で収集基盤の記録も消せると、調査に必要な証拠が失われます。調査者の権限、保持期間、暗号化、改変・削除の制御は、検知の仕組みと一体で設計する必要があります。

<a id="ch62-detection-and-correlation-5016caa" name="ch62-detection-and-correlation-5016caa"></a>

#### 2.3.2 Defender for Identity と Defender for Endpoint の役割分担

AD への攻撃は、端末の中で資格情報を「盗む・発信する」段階と、その資格情報や権限変更が DC やサーバーへ「届く・再利用される」段階に分かれます（[第3部](#ch62-details)の各手法の図では、下の列の起点が端末側、DC へ届く矢印が AD 側に対応します）。それぞれの面を受け持つのが、Microsoft Defender for Endpoint（MDE）と Microsoft Defender for Identity（MDI）です[[6]](#ch62-ref-6)[[89]](#ch62-ref-89)。

| 受け持つ面 | 主な製品・ログ | 捉えられる活動 | 代表的なテーブル・ルール・アラート例 |
|---|---|---|---|
| **端末側（「盗む・発信する」起点）** | **Defender for Endpoint（MDE）** ＋ 端末の Security ログ | 端末のタイムライン、[LSASS](../GLOSSARY.md#term-lsass) メモリー読み取り・資格情報窃取の行動ブロック／封じ込め、不審なプロセスの起動、DC のポート（389・636・88・135 等）や外部ホストへの発信、接続先サーバーでのトークン作成・ログオン | `DeviceProcessEvents`、`DeviceLogonEvents`（`AdditionalFields.TokenHasDomainAdminSid` 等を含む[[87]](#ch62-ref-87)）、`DeviceNetworkEvents`、`DeviceEvents`：LSASS 窃取対策の攻撃面の縮小（ASR）ルール `Block credential stealing from the Windows local security authority subsystem`（GUID `9e6c4e1f-7d60-472f-ba1a-a39ef669e4b2`）の `AsrLsassCredentialTheftAudited`／`Blocked`、PsExec／WMI 横展開のルールの `AsrPsexecWmiChildProcessAudited`／`Blocked` など[[88]](#ch62-ref-88)[[90]](#ch62-ref-90)。行動ブロック／封じ込めでは `Possible privilege escalation using NTLM relay` や LSASS ダンプ検知（`HackTool:Win32/LsassDump.H`／`.M` 等）を扱う[[89]](#ch62-ref-89)[[92]](#ch62-ref-92) |
| **DC・ID 基盤側（「再利用・変更が届く」受け側）** | **Windows イベント ログ** ＋ **Defender for Identity（MDI）** | Kerberos／NTLM の認証交換、LDAP／[ADWS](../GLOSSARY.md#term-adws)／SAMR 照会、ディレクトリ属性・ACL の変更、複製要求、AD CS 証明書発行 | `IdentityLogonEvents`、`IdentityQueryEvents`、`IdentityDirectoryEvents` と MDI アラート（[4.9節](#ch62-detect-recon)〜[4.18節](#ch62-detect-dcsync)）[[7]](#ch62-ref-7)[[68]](#ch62-ref-68) |
| **横断アラート統合** | **Microsoft Defender XDR** | MDE と MDI の双方から出たアラートを1つのインシデントと時系列に束ねる | `AlertInfo`・`AlertEvidence` の `AlertId` 結合[[91]](#ch62-ref-91) |

Defender for Identity は、ID に関係する信号を解析して検知・調査・対応を支援する製品です。記録を生成するのは Windows の監査機能で、Defender for Identity はその記録を含む信号を解析する側にあたります。端末を観測する Defender for Endpoint とは対象の面が違うため、MDE だけを導入しても [AD の複製](../GLOSSARY.md#term-ad-replication)要求やディレクトリ変更の解析はそろわず、逆に MDI だけでは端末内での LSASS 読み取りや呼び出し元プロセスは見えません[[6]](#ch62-ref-6)[[89]](#ch62-ref-89)。実際、MDI の Classic 形式 `2017`（`Suspected identity theft (pass-the-hash)`）は2026年11月末で廃止され、端末側での Pass-the-Hash や LSASS ダンプの監視は MDE の行動ブロック・封じ込めへ移行しています[[81]](#ch62-ref-81)[[89]](#ch62-ref-89)。なお、MDE には MDI のような全 EDR アラート題名の静的マスター一覧は公開されていないため、本章では、公開されている検知機能名・ASR ルール名・テーブル スキーマに基づいて、端末側の観測点を示します[[87]](#ch62-ref-87)[[88]](#ch62-ref-88)[[89]](#ch62-ref-89)[[90]](#ch62-ref-90)。

Microsoft の展開指針では、[読み取り専用ドメイン コントローラー](../GLOSSARY.md#term-rodc)（RODC）を含む全 DC へのセンサー配置が求められます。加えて、DC ではない Active Directory Federation Services（AD FS）、AD CS、[Microsoft Entra Connect](../GLOSSARY.md#term-entra-connect-sync) サーバーにも適切にセンサーを配置します。認証、証明書の発行、同期では、活動の起こる場所が異なるためです。利用する検知機能に応じて、サービス アカウント、ネットワーク、監査、センサー正常性の前提が決まります。[[9]](#ch62-ref-9)

センサーは、適用基準日時点で、v3.x と v2.x の展開条件が違います。

- **v3.x**：対象は Windows Server 2019 以降です。2026年9月以降の累積更新（Defender for Identity センサー 3.0.10 以降）などの条件があり[[43]](#ch62-ref-43)、DC と他の ID 関連サーバーでオンボードの条件も変わります。サービスの実行主体にもバージョンによる違いがあります。VPN 統合と syslog 通知には対応しないので、それらが必要な DC には v2.x を使います[[9]](#ch62-ref-9)。
- **Defender for Endpoint 未展開のサーバー**：Defender for Endpoint を展開していないサーバーで v3.x を有効にする方法は、2026年10月に一般提供になり、11月に政府機関向けのクラウドでも使えるようになりました[[48]](#ch62-ref-48)。
- **新規ワークスペースの制限**：2026年10月以降に作成したワークスペースでは、Windows Server 2019 以降の対象サーバーには v3.x を使い、v2.x は Windows Server 2016 以前のサーバーにだけ入れられます（この制限はプレビューです）[[49]](#ch62-ref-49)。

v3.x の自動監査は有効なライセンス、対応するサーバーと設定を前提とします。自動監査によってローカル監査ポリシーや必要な SACL などが変更されるため、GPO との競合が起こる場合もあります。AD CS の監査フィルターには、既存設定やサービス再起動の条件が関わります。センサーの有効化、監査設定の反映、実際の記録の発生は、それぞれ別の段階です。[[8]](#ch62-ref-8)

アラートは集めた信号の解析結果であり、調査の出発点になります。必要な信号が欠けていれば、該当する技法が使われても、期待するアラートが現れるとは限りません。さらに、従来の形式（classic）と Defender 形式などで分類や識別子が異なる場合があります。検知設計は表示名のほかに、対象となる活動、収集条件、解析結果を対応付けて管理するものになります。[[7]](#ch62-ref-7)

<a id="ch62-detection-and-correlation-2150750" name="ch62-detection-and-correlation-2150750"></a>

#### 2.3.3 イベント番号、チャネル、システムの役割

同じ Windows イベントでも、どのシステムに記録されるかによって読み取れる活動が変わります。認証を検証する DC の記録と、ログオンを受けた業務サーバーの記録は、同じセッションの異なる面を表します。イベント番号に、チャネルとシステムの役割を重ねることが、相関の前提になります。

本章で使う主なイベントについて、記録される場所と分析での注意を次にまとめます。

|記録|主な観測場所・条件|分析での用途と注意|
|---|---|---|
|4624／4625|認証を受けた Windows システムの Security ログなど|成功・失敗、ログオン種別、主体、接続元を相関する。AD とローカル認証を分ける|
|4769|KDC を実行する DC、対応する監査|サービス チケット要求を調べる。要求だけでサービスへのアクセス成功を断定しない|
|4776|資格情報を検証するシステム。AD の NTLM なら DC など|NTLM の検証を調べる。すべてのログオンを表すイベントではない|
|4662|DC、Directory Service Access 監査と一致する SACL|権利・操作の利用を調べる。権利のグローバル一意識別子（GUID）と対象、主体を識別する|
|5136|DC、Directory Service Changes 監査と適切な SACL|属性変更、旧値と新値、相関 ID を調べる|
|4728／4732／4756と対応する削除イベント|対象となるセキュリティ グループの管理を記録するシステム|グローバル、ローカル（ドメイン ローカルを含む）、ユニバーサルを区別する。対象と承認を確認する|
|4741／4743|コンピューター アカウントの追加・削除の監査|予定された展開・廃止と突き合わせる。作成したことだけでリソースベースの制約付き委任（RBCD）の成功としない|
|4688|端末・サーバー・DC の Security ログ（Audit Process Creation）|不審な列挙やチケット要求を発行した実行プロセスと親プロセスを特定する。コマンドライン記録を有効化する場合は引数の秘密露出に注意する[[55]](#ch62-ref-55)|
|4887など|CA の Security ログ、必要な CA・Windows 監査|要求の承認と発行を調べる。発行後の利用や鍵の窃取は別の観測になる|

各イベントに必要な監査設定は Defender for Identity の監査資料や個別のイベント仕様に示されています。[[8]](#ch62-ref-8)[[10]](#ch62-ref-10)[[11]](#ch62-ref-11)[[12]](#ch62-ref-12)[[31]](#ch62-ref-31)[[36]](#ch62-ref-36)[[37]](#ch62-ref-37)[[55]](#ch62-ref-55) 表に挙げたイベントが、既定ですべて発生するわけではありません。たとえば端末やサーバー側の4688は `Detailed Tracking > Audit Process Creation` の成功監査で記録されます。GPO の `Include command line in process creation events`（`Administrative Templates\System\Audit Process Creation`）を有効にすると、実行時の引数まで残せます。ただし、引数に渡された平文パスワードなどの秘密も Security ログに入るため、ログの閲覧権限を厳格に制限します（[第67章 2.6節](67-security-audit-logs.md#ch67-policy-trust-priv)）[[55]](#ch62-ref-55)。OS、更新、成功／失敗の監査、システムの役割、SACL、実効ポリシーが、記録の発生条件を決めます。監査の対象にしていない操作は記録されず、後から調べることができません。

ログオン ID は対象システムと時間の文脈の中で、他のイベントを結び付ける値です。複数の DC、利用者端末、業務サーバーに同じ数値が現れても、1つの全社共通セッション ID を表すとは限りません。[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）や [objectGUID](../GLOSSARY.md#term-object-guid)、端末の識別情報、資産一覧を併用すると、システムを越えた活動や、アカウント名が変わった後の活動も追いやすくなります。[[36]](#ch62-ref-36)

実機で確かめる：[4.5.1 グループの種類ごとの追加のイベント（4728・4732・4756）](#ch62-screen-verify-53-07-a-section)

<a id="ch62-detection-and-correlation-ee228a9" name="ch62-detection-and-correlation-ee228a9"></a>

#### 2.3.4 4662と5136の違い

4662が表すのはオブジェクトへの操作・アクセスであり、5136が表すのはディレクトリオブジェクトの変更です。必要な監査条件を満たす場合、秘密の読出しと属性の変更はそれぞれ異なる操作の記録になります。どちらの記録を必要とするかによって、監査ポリシーと SACL の設計も変わります。[[11]](#ch62-ref-11)[[12]](#ch62-ref-12)

5136では、1つの変更が旧値の削除と新値の追加という2つのイベントとして記録されることがあります。`OpCorrelationID`、対象、属性、操作種別などによって両者を関連付けると、変更前後の状態が分かります。追加の記録だけでは前の状態が、削除の記録だけでは採用された新しい状態が欠けるため、変更を一組として読みます。[[12]](#ch62-ref-12)

記録された主体が正規の管理アカウントであっても、そのアカウントの利用自体が侵害されている場合があります。変更申請、操作端末、対象、実効権限、関連する認証を結び付けることで、承認された作業と、正規の権利を悪用した活動との違いを調べられます。

4662と5136で、記録される条件と読み方がどう違うかを[図62-6](#figure-62-security-attacks-defense-tier-model-04)で比較します。4662は監査対象のディレクトリアクセス、5136は監査対象の属性変更を読むために使います。

<a id="figure-62-security-attacks-defense-tier-model-04" name="figure-62-security-attacks-defense-tier-model-04"></a>

![図62-6 ディレクトリのアクセス記録と変更記録](../images/62-security-attacks-defense-tier-model-04.png)

**図62-6**　ディレクトリのアクセス記録と変更記録

[図62-6](#figure-62-security-attacks-defense-tier-model-04)では、4662 も 5136 も、操作が起きたときに、監査ポリシー（Directory Service Access または Directory Service Changes の監査）と対象の SACL の両方がそろっている場合にだけ記録されます。条件を満たさない操作は記録されません。どちらかのイベントが見当たらない場合は、操作の有無を判断する前に監査ポリシーや収集範囲を確認します。

実機で確かめる：[4.5.2 Directory Service Changes の監査と OU の SACL](#ch62-screen-verify-53-08-a-section)

<a id="ch62-detection-and-correlation-4824632" name="ch62-detection-and-correlation-4824632"></a>

#### 2.3.5 検知のための相関の仮説

複数の観測点をそろえた後は、それらをどの仮説に沿って結び付けるかが課題になります。検知ルールは通常の管理経路から外れた活動を抽出するためのものであり、特定のイベント番号に一律の重大度を付けるだけのものではありません。次の表は相関を考えるための説明用の仮説です。固定の件数や時間枠を、そのまま本番へ適用するルールを示したものではありません。

|仮説|最初の信号|追加する文脈|確認する対策|
|---|---|---|---|
|サービス秘密の推測を狙った要求|普段と異なる主体・接続元からのサービス チケット要求|対象サービスプリンシパル名（SPN）、暗号、同一端末のプロセス、後続のサービス利用|対象 ID の秘密・権限・ホスト、暗号対応、正常業務との比較|
|複製権限の不正な利用|予期しない複製元や複製関連権利の利用|正規 DC・同期元の一覧、直前の ACL 変更、端末側の活動|複製権利と管理経路の除去、露出した秘密の範囲の確認|
|特権経路の新設|グループ、Owner、[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）、委任、鍵の変更|対象の重要度、変更者、承認、接続元、後続の利用|変更の差し戻しだけでなく、新たに取得された秘密・セッションも評価|
|証明書によるなりすまし|予定外の証明書発行、CA・テンプレート変更|要求者、用途、対象、承認、利用先の認証、登録経路|CA・テンプレート・登録経路と、発行済みの資格情報の撤回|
|管理境界違反|上位 ID が一般端末や下位サーバーから使われる|資産分類、ログオン種別、役割、緊急アクセス、実際の秘密の露出|上位 ID の扱い、端末、資格情報、管理経路の再評価|
|ハイブリッドへの越境|AD 側侵害に続くクラウドの権限・認証設定変更|同期・フェデレーションの設計、クラウドロール、セッション、データ操作|両方のコントロール プレーンの封じ込め、権利とセッションの撤回|

これらの信号は正常なバックアップ、ID 同期、管理製品、棚卸し、[DC の昇格](../GLOSSARY.md#term-dc-promotion)・廃止、証明書更新からも生まれます。正常な活動の範囲が分かるほど、異常な経路を抽出しやすくなります。検知の例外も主体だけでなく、対象、開始端末、実行時刻、所有者、期限まで限定します。共通の管理アカウントを永続的に除外すると、そのアカウントが侵害された後の活動まで見えなくなります。[[7]](#ch62-ref-7)[[8]](#ch62-ref-8)[[31]](#ch62-ref-31)

検知が運用として機能するまでには、ログの発生、収集、ルールの実行、担当者への通知、調査、封じ込めという段階があります。途中の1つが欠けても、対応にはつながりません。各段階と、それが働くための条件を[図62-7](#figure-62-security-attacks-defense-tier-model-17)に示します。

<a id="figure-62-security-attacks-defense-tier-model-17" name="figure-62-security-attacks-defense-tier-model-17"></a>

![図62-7 検知から封じ込めまでの段階と、それぞれの条件](../images/62-security-attacks-defense-tier-model-17.png)

**図62-7**　検知から封じ込めまでの段階と、それぞれの条件

[図62-7](#figure-62-security-attacks-defense-tier-model-17)にまとめたように、ログの発生から収集、ルールの実行、担当者への通知、調査、封じ込めまでの6つの段階は、それぞれ前提条件に支えられています。ログの発生と収集には記録が届くための監査・収集基盤の条件が、ルールの実行と通知には検知ルールによる抽出と例外の限定が、調査と封じ込めには判断に使う一覧や手順などの材料が不可欠です。

承認された検証環境、既知の安全な変更、匿名化した記録などを使って、これらの段階を個別に確かめ、最後に一連の流れとして検証することができます。業務環境で実際の攻撃を行うことを、検知検証の前提とする必要はありません。

さらに詳しく：[3.2.2 サービス チケットの要求と暗号をログから読む](#ch62-kerberos-protection-b72ce35)、[3.5.2 複製の観測点と限界、DCShadow](#ch62-replication-and-pki-a31bc52)

実機で確かめる：[4.5 グループ・ディレクトリ変更と RBCD の記録条件を確認する](#ch62-observe-detection-and-correlation)、[4.8 攻撃検知・調査の前提確認と「正常な流れとの差」の4分類](#ch62-detect-prep)

<a id="ch62-containment-recovery" name="ch62-containment-recovery"></a>

### 2.4 封じ込め、回復、防御の設計

検知した活動は、影響の広さに合わせて封じ込め、回復します。回復で戻す対象が分かれば、平時に減らすべき経路と、記録しておくべき情報も決まります（[2.4.3節](#ch62-containment-recovery-6904c05)）。

<a id="ch62-containment-recovery-9ea8112" name="ch62-containment-recovery-9ea8112"></a>

#### 2.4.1 疑いの段階とコントロール プレーンの侵害を分ける

侵害が疑われる端末の隔離は、活動の広がりを抑える作業です。[フォレスト全体の回復](../GLOSSARY.md#term-forest-recovery)は認証基盤の信頼を再構築する作業であり、目的も影響範囲も異なります。どこまでの回復が必要かを判断する基礎になるのは、開始端末、主体、到達先、使われた権利、変更された設定、露出した秘密、活動期間の記録です。証拠の保存、収集基盤の保護、事業継続の責任分担も、この判断と並行して必要になります。

封じ込めでは侵害の経路を切ることと、回復に必要な経路を残すことを両立させなければなりません。DC 間通信を無計画に全面遮断したり、必要な管理者を一斉に無効化したりすると、認証、複製、調査、回復の経路を同時に失う可能性があります。安全な管理端末、回復用の資格情報、連絡経路を先に確保した上で、隔離やアクセス停止の対象を限定します。

|判明した影響|回復計画に含める対象|
|---|---|
|一台の一般端末と限定された ID|端末の信頼、露出した秘密、到達した先、同種端末の横断調査|
|業務サーバー・サービス ID|権限を持つ対象、依存サービス、サービスの秘密、委任・登録された鍵や証明書|
|複製権限や特権経路の侵害|取得可能だった秘密、変更された権利、krbtgt などの鍵、接続するコントロール プレーン|
|DC・認証用 CA・同等のコントロール プレーン|OS・鍵・データ・バックアップ・管理基盤まで含む信頼の再構築|
|クラウドを含む侵害|ロール、認証・信頼の設定、セッション、アプリケーション、データ・バックアップ|

コントロール プレーンが未侵害の段階にとどまるか、コントロール プレーンまで到達されたかによって封じ込めと回復の境界がどう分かれるかを、[図62-8](#figure-62-security-attacks-defense-tier-model-27)に整理します。

<a id="figure-62-security-attacks-defense-tier-model-27" name="figure-62-security-attacks-defense-tier-model-27"></a>

![図62-8 侵害の広がりに応じた封じ込めとフォレスト回復の境界](../images/62-security-attacks-defense-tier-model-27.png)

**図62-8**　侵害の広がりに応じた封じ込めとフォレスト回復の境界

[図62-8](#figure-62-security-attacks-defense-tier-model-27)のとおり、侵害の規模にかかわらず平時から次の3つ（攻撃経路の削減、多層の監査と独立保存、信頼できる回復点と訓練）を備えておきます。侵害が一般端末や個別サーバーにとどまりコントロール プレーンが未侵害であれば、端末隔離や資格情報更新といった局所封じ込めと個別復旧で収束できます。一方、複製権限・DC・CA・同期基盤へ到達した場合は個別の対処では信頼を取り戻せず、OS・[`ntds.dit`](../GLOSSARY.md#term-ntds-dit)・`krbtgt`（2回リセット）・証明書・永続 ACL を含む[フォレスト](../GLOSSARY.md#term-forest)全体の信頼再構築（[第66章](66-post-compromise-forest-recovery.md#ch66-overview)）へ切り替わります。

<a id="ch62-containment-recovery-ae98a6b" name="ch62-containment-recovery-ae98a6b"></a>

#### 2.4.2 復元と侵害の除去

復元は保存された状態を再び利用可能にする操作です。その状態が信頼できるかどうかは、復元点の時期、保管場所、アクセスした主体、暗号鍵、復元先の環境によって決まります。復元後に変更する秘密と信頼も、回復計画の一部になります。攻撃者が操作できた管理基盤から同じ設定を再配布すれば、復元と同時に再侵入の経路を戻してしまう場合があります。[[26]](#ch62-ref-26)[[29]](#ch62-ref-29)

[AD Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin) が回復するのは、削除されたオブジェクトです。侵害された OS や秘密、未知の永続化まで元に戻す機能ではありません。同様に、VM の復元保護は復元に伴う整合性の問題を扱うものであり、侵害を自動的に除去するものではありません。回復機能ごとの目的と範囲は、[第27章 2.1節](27-recovery-recycle-bin.md#ch27-recovery-selection)と[第26章 2.6節](26-virtualized-domain-controllers.md#ch26-protection-limits)で解説しています。

回復の完了は、通常のログオンが再開した時点だけでは判断できません。上位への未承認の経路が除去され、資格情報が適切に撤回・更新され、監査が再び収集され、緊急アクセスが安全に使える状態が必要です。回復の目標は、業務の再開と、認証基盤を再び信頼できる状態にすることの両方です。

<a id="ch62-containment-recovery-6904c05" name="ch62-containment-recovery-6904c05"></a>

#### 2.4.3 防御、観測、回復を組み合わせる設計

ここまでの攻撃と検知の関係を踏まえると、推奨される防御策は攻撃経路の削減、観測、回復可能性を組み合わせた設計として理解できます。Microsoft のセキュリティベースラインやディレクトリ設定の強化（[Active Directory のハーデニング](63-ad-hardening.md)）は、その設計を構成する設定の出発点になります。ただし、対象の役割と互換性によって適用条件が変わるため、すべてのサーバーへ同じ設定を配布するだけで完成するものではありません。[[28]](#ch62-ref-28)

制御ごとに、減らす経路と制御が働いていることを確かめる材料を次に示します。

|制御|何を減らすか|完了を確認する材料|
|---|---|---|
|特権 ID と一般 ID の分離|一般の業務端末へ上位資格情報を露出する経路|ID の用途、利用できる端末、許可・拒否するログオン、違反の記録|
|PAW と安全な開始点|侵害端末から上位セッションを操作する経路|端末自身の管理者、配布・更新・EDR・鍵、利用するインターフェイス|
|最小権限と限定した委任|権利を再委任し、上位へ到達する経路|ACL・Owner・継承、管理グループ、GPO、サービスの権利と所有者|
|必要な期間・作業だけの権限|常設の広い権限の再利用|承認、対象、時間、回収、既存チケット・セッションの扱い|
|端末別のローカル秘密とサービス ID 管理|共有秘密から多数の機器へ広がる経路|[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（Windows LAPS、総称は LAPS）の取得者、サービスの実行先、資格情報の更新と取得権|
|認証方式と通信の強化|弱い暗号、認証の中継、盗聴・改変|実際の暗号、署名・CBT・Extended Protection for Authentication（EPA）、対応する相手と例外|
|DC と同等の管理基盤の保護|ホスト、バックアップ、配布基盤からのコントロール プレーン侵害|仮想化・保存・復元・配布・監視を制御できる主体と経路|
|PKI の発行と鍵の保護|他の主体として使える資格情報の取得|CA・テンプレート・登録・承認・失効・秘密鍵の状態|
|更新と例外の管理|既知の脆弱性と弱い設定の固定化|対象 OS、KB、実効設定、例外の所有者と期限|
|多層の監査と独立した保存|観測欠落と侵害後の記録削除|収集範囲、正常性、時刻、保持、変更・削除権限|
|回復訓練と緊急アクセス|侵害時の管理停止、復元不能|隔離された訓練、復元可能なバックアップ、依存関係、責任者|

DC そのものの物理面とホスト面の保護（物理設置や Trusted Platform Module（TPM）と BitLocker による暗号化、仮想 DC のホスト分離、Server Core と管理経路の限定）も論理的な ACL の前提になります。具体的な構成項目は[第63章 2.6.1節](63-ad-hardening.md#ch63-dc-physical)・[2.6.2節](63-ad-hardening.md#ch63-dc-os-admin-path)、LSA の保護や Print Spooler 停止を含む DC 保護全体は[第63章 2.6節](63-ad-hardening.md#ch63-dc-protection)、段階的な導入順は[第63章 3.5節](63-ad-hardening.md#ch63-bl-waves)で詳しく扱います[[29]](#ch62-ref-29)[[56]](#ch62-ref-56)。

運用の指標にも、この設計の広がりを反映する必要があります。管理者人数に加え、上位 ID の下位での使用、コントロール プレーンへ作用する未承認の変更権、期限のない認証例外、監査未収集の重要システム、所有者不明のサービス ID、回復訓練で判明した依存関係は、経路の弱点を具体的に表す指標になります。

設定を用意する段階と、対象で制御が働く段階も分かれます。ポリシーの存在、GPO の作成、Secure Score の改善は、取り組みの状況を表しますが、すべての必要な経路での実効制御を直接示すものではありません。評価結果の更新には遅延がある場合もあり、表示の変化と実際の設定の有効化を分けて確認します。[[19]](#ch62-ref-19)[[28]](#ch62-ref-28)

さらに詳しく：[3.2.3 Golden Ticket、Silver Ticket と信頼の回復](#ch62-kerberos-protection-47e5cfe)、[3.6.2 ハイブリッド環境への越境](#ch62-hybrid-identity-protection-4fe14de)

<a id="ch62-assessment-tools" name="ch62-assessment-tools"></a>

### 2.5 攻撃経路を見える化する評価の道具

グループ所属や ACL を1件ずつ手で確認するだけでは、入れ子のグループ、委任、ローカル管理者権限、アクティブなログオン セッションが組み合わさった権限昇格経路を見落とします。実運用では、グラフ理論で攻撃経路をたどる **BloodHound** と、構成全体の危険度と成熟度を定量評価する **PingCastle** を組み合わせて現状を棚卸しします[[58]](#ch62-ref-58)[[61]](#ch62-ref-61)[[62]](#ch62-ref-62)。

<a id="ch62-assessment-tools-bloodhound" name="ch62-assessment-tools-bloodhound"></a>

#### 2.5.1 BloodHound による攻撃経路グラフの可視化

BloodHound は、Active Directory と [Entra ID](../GLOSSARY.md#term-entra-id) 内のオブジェクトと権限の関係をノードとエッジのグラフとして取り込むツールです[[58]](#ch62-ref-58)。このグラフから、一般ユーザーや侵害された端末が Domain Admins や Tier 0 資産へ到達する最短の攻撃経路（Shortest Attack Path）を可視化できます[[58]](#ch62-ref-58)。オープンソースの BloodHound Community Edition（CE）と、継続的な収集・リスク測定・修復指針を備えた SaaS 版の BloodHound Enterprise があります[[58]](#ch62-ref-58)。

AD からのデータ収集には公式コレクターの **SharpHound** を使います[[61]](#ch62-ref-61)。既定の収集では、DC からセキュリティ グループの所属、ドメイン間の信頼、オブジェクト上の悪用可能な ACL、GPO リンク、組織単位（OU）階層、サイトとサブネット、コンピューター・グループ・ユーザーの主要属性を取得します[[61]](#ch62-ref-61)。さらに、ドメイン参加済みの Windows ホストからローカル Administrators・Remote Desktop Users・Distributed COM・Remote Management グループのメンバーと、アクティブなユーザー セッションも収集します[[61]](#ch62-ref-61)。グループ所属や ACL は頻繁には変わりませんが、管理者のログオン セッションは日々変わるため、一定時間くり返しセッションを収集する Session Loop（`--CollectionMethods Session --Loop`）を併用して、上位資格情報がどの端末へ露出しているかを把握します[[61]](#ch62-ref-61)。

BloodHound の結果を読むときは、次の3点に限定して優先順位を付けます。

1. **Tier 0 へ直結する短い経路**：一般グループ（`Domain Users`・`Authenticated Users` など）から、ACL の変更権（`GenericAll`・`WriteDacl`・`WriteOwner`）、GPO 編集権、DCSync 権限、または Tier 0 ホスト上のローカル管理者権限を経てコントロール プレーンへ届くエッジを最優先で切断します。
2. **チョークポイント（合流点）**：多数の一般アカウントからコントロール プレーンへ向かう経路が1つのグループ、1つの GPO、または1台の共有管理サーバーに集中している場合、その合流点を 1か所直すだけで大量の攻撃経路をまとめて消せます。
3. **収集データと実行バイナリの扱い**：SharpHound が生成する JSON／ZIP ファイルには組織の攻撃経路そのものが記録されるため、暗号化と厳格なアクセス制限の下で保管します。また、SharpHound CE は侵入テスト用途でも使われるため多くのウイルス対策ソフトや EDR が悪性として検知します[[61]](#ch62-ref-61)。防御側の定期評価では、運用承認を得た管理手順のもとで扱うか、署名済みコレクターを備えた Enterprise 版を検討します[[61]](#ch62-ref-61)。

<a id="ch62-assessment-tools-pingcastle" name="ch62-assessment-tools-pingcastle"></a>

#### 2.5.2 PingCastle による構成リスク評価と成熟度スコアの読み方

PingCastle（Netwrix が提供する AD セキュリティ評価ツール）は、ドメイン全体の構成リスクを短時間で点検するツールです[[62]](#ch62-ref-62)[[63]](#ch62-ref-63)。結果は Capability Maturity Model Integration（CMMI）に着想を得たレベル 1〜5 の成熟度モデルと統合リスク指標で可視化されます[[62]](#ch62-ref-62)[[63]](#ch62-ref-63)。すべての細部を網羅するために長期化するのではなく、少ない工数で重大なリスクの大半を洗い出す設計方針（80% の重要課題を 20% の時間で把握する）を採っています[[63]](#ch62-ref-63)。

PingCastle のヘルスチェック レポートは、単一ドメインだけでなく信頼で結ばれた複数ドメインの地図（Active Directory Map）とリスク指標をまとめます[[62]](#ch62-ref-62)。主な読み方は次のとおりです。

- **ドメインと信頼の境界（レベル 1〜2 の基盤）**：把握していないドメインや外部信頼、[SID フィルタリング](../GLOSSARY.md#term-sid-filtering)が欠けた信頼関係がないかを最初に確かめます[[64]](#ch62-ref-64)。
- **カテゴリ別の偏り**：古いオブジェクト（Stale Objects）、特権アカウント（Privileged Accounts）、信頼（Trusts）、構成の異常（Anomalies）といった観点ごとにリスクの集中箇所を確認し、重大度の高い項目から是正計画を組みます。
- **定期実行による推移の管理**：週次や月次で同じヘルスチェックを実行し、リスク スコアの推移と新規に増えた信頼・異常を追いかけます[[64]](#ch62-ref-64)。

PingCastle は「リスクがどこにあるか」を明らかにする評価ツールであり、それ自体が構成を修正したり、進行中の攻撃を阻止したり、侵害を回復したりするわけではありません[[64]](#ch62-ref-64)。評価で見つけた経路や弱点は、本章 第3部の対策や[第64章](64-tier-model.md#ch64-overview)の Tier モデル導入へつなげて初めてリスクが下がります。2つのツールの収集・評価の役割分担と、対策への合流点を[図62-9](#figure-62-security-attacks-defense-tier-model-28)に示します。

<a id="figure-62-security-attacks-defense-tier-model-28" name="figure-62-security-attacks-defense-tier-model-28"></a>

![図62-9 BloodHound の攻撃経路グラフと PingCastle のリスク評価の役割分担](../images/62-security-attacks-defense-tier-model-28.png)

**図62-9**　BloodHound の攻撃経路グラフと PingCastle のリスク評価の役割分担

[図62-9](#figure-62-security-attacks-defense-tier-model-28)の左列は BloodHound と SharpHound の流れで、グループ所属・ACL・GPO リンク・信頼・ローカル管理者・アクティブ セッションを集めて攻撃経路グラフを描き、Tier 0 への最短経路と合流点（チョークポイント）を特定します。右列は PingCastle の流れで、ドメイン設定・信頼境界・古いオブジェクト・特権設定・異常からリスク スコア、成熟度レベル（1〜5）、ドメイン地図を出力し、定期的な優先順位付けに用います。下段の合流枠が示すとおり、2つの評価結果を合わせて経路の切断と Tier モデルの導入（第64章）へ進みます。

| 比較項目 | BloodHound（SharpHound） | PingCastle |
|---|---|---|
| 主な強み | オブジェクト間の権限・グループ・GPO・セッションをグラフ化し、コントロール プレーンへの具体的な攻撃経路と合流点を特定する[[58]](#ch62-ref-58)[[61]](#ch62-ref-61) | ドメイン全体の構成リスク、信頼関係、古い設定、暗号・プロトコルの弱点をスコアと成熟度で全体把握する[[62]](#ch62-ref-62)[[64]](#ch62-ref-64) |
| 出力の形 | インタラクティブな攻撃経路グラフ（JSON／ZIP を取り込んで解析） | HTML／XML のヘルスチェック レポート、ドメインと信頼の地図、成熟度レベル（1〜5） |
| 適した場面 | Tier 0 への隠れた迂回路や、セッション露出による横展開経路の精密な潰し込み | 経営層・運用層での現状共有、複数ドメインの定期点検、是正の進捗追跡[[64]](#ch62-ref-64) |
| 単独では補えない範囲 | プロトコル設定の細部やパッチ水準の網羅的スコア化 | 端末間のセッション連鎖を含む詳細なグラフ探索、自動修復やリアルタイム阻止[[64]](#ch62-ref-64) |

さらに詳しく：[第64章 2.1節](64-tier-model.md#ch64-deployment-prerequisites)

<a id="ch62-observations" name="ch62-observations"></a>

### 2.6 状態の確認に使う値とコマンド

攻撃経路の監査と検知の状態を調べるときは、収集基盤が生きているか、対象のイベントが記録される前提（監査ポリシーと SACL）がそろっているか、イベントの各欄が何を示すかを区別して判断します。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| 監査ログの未到着とアラートなし | 収集の欠落と、収集した期間にアラートがないことを区別します。 | Windows Event Forwarding の収集状態と Defender for Identity のセンサー正常性 | [2.3.1節](#ch62-detection-and-correlation-cfe53b3)、[4.5節](#ch62-observe-detection-and-correlation) |
| イベント `4624`／`4625` のログオン種別・主体・接続元 | 接続を受けたシステムでの成功・失敗を区別し、DC 側の認証記録と照合する項目です。 | 接続先 Windows システムの Security ログ | [2.3.3節](#ch62-detection-and-correlation-2150750)、[4.5.1節](#ch62-screen-verify-53-07-a-section) |
| イベント `4769` の `TicketEncryptionType` | サービス チケットの実際の暗号方式（`0x17` は RC4、`0x12` は AES256）を示します。`Available Keys` とは区別します。 | DC の Security ログ（[4.3.1節](#ch62-screen-verify-53-03-a-section)） | [3.2.2節](#ch62-kerberos-protection-b72ce35)、[4.3.1節](#ch62-screen-verify-53-03-a-section) |
| イベント `4662` の `AccessMask` と権限 GUID | ドメイン ルート SACL に複製拡張権限の監査がある場合に、DCSync などの複製要求を識別します。 | DC の Security ログ（[4.6.1節](#ch62-screen-verify-53-06-a-section)） | [2.3.4節](#ch62-detection-and-correlation-ee228a9)、[3.5.2節](#ch62-replication-and-pki-a31bc52) |
| イベント `5136` の対象属性と `OpCorrelationID` | 適切な監査ポリシーと SACL がある場合に、OU や ACL・RBCD 属性の変更前（`%%14675`）と変更後（`%%14674`）を対にして追えます。 | DC の Security ログ（[4.5.2節](#ch62-screen-verify-53-08-a-section)） | [2.3.4節](#ch62-detection-and-correlation-ee228a9)、[4.5.2節](#ch62-screen-verify-53-08-a-section) |

<a id="ch62-details" name="ch62-details"></a>

## 3. 詳細：攻撃経路ごとの成立条件、検知、対策

<a id="ch62-credential-protection" name="ch62-credential-protection"></a>

### 3.1 列挙、パスワードスプレー、資格情報の再利用

前提：[2.1 侵害が広がる経路と攻撃の現状](#ch62-incident-spread)、[2.2 守る対象と攻撃経路の全体像](#ch62-control-plane-scope)

攻撃の多くは、使えるアカウントを探し、手に入れた資格情報を別の端末で使い回すところから進みます。ATT&CK の戦術でいえば、探索（Discovery、TA0007）から資格情報へのアクセス（Credential Access、TA0006）を経て、横展開（Lateral Movement、TA0008）へ進む区間です。通常の照会と区別できる観測点をそろえることと、ハッシュやチケットが下位端末に残らない管理設計を組み合わせることで、初期探索から横展開への連鎖を断てます。

<a id="ch62-credential-protection-6038b3b" name="ch62-credential-protection-6038b3b"></a>

#### 3.1.1 初期侵入、列挙、パスワードスプレー

端末に足場を得た攻撃者が最初に行うのは、アカウントの列挙（探索 TA0007、T1087.002）とパスワードスプレー（資格情報へのアクセス TA0006、T1110.003）です。列挙で得たアカウントの一覧がパスワードスプレーの対象になり、スプレーで当たったアカウントが、Kerberoasting（[3.2.1節](#ch62-kerberos-protection-5050fba)）や横展開の出発点になります。[[73]](#ch62-ref-73)

列挙は、ドメインのユーザー、グループ、SPN、コンピューター、信頼関係を照会して、攻撃の対象と経路を探す活動です。前提はドメインの一般ユーザーの権限だけで、照会には LDAP、ADWS、SAMR といった通常の管理と同じ仕組みが使われます。これらの照会は、通常のアプリケーションや管理にも必要な処理です。攻撃者は、この重なりを利用して照会を通常の照会に紛れさせます。使う仕組みには、管理製品や資産管理と同じ LDAP・ADWS・SAMR を選び、SPN を探す `(servicePrincipalName=*)` のようなよく知られた検索条件を避け、一度に広く読まずに、特権グループや SPN を持つアカウントなど次の段で使う対象に限定して読みます[[7]](#ch62-ref-7)。そのため、照会そのものよりも、誰がどの端末のどのプロセスから、何を調べたかが判定の手掛かりになります。未知のプロセスによる広範囲の列挙や、その直後に続く権限変更・サービス チケット要求は、照会を一連の活動として調べる理由になります。[[7]](#ch62-ref-7) 通常の照会と攻撃としての探索の違いを[図62-10](#figure-62-security-attacks-defense-tier-model-60)に示します。

<a id="figure-62-security-attacks-defense-tier-model-60" name="figure-62-security-attacks-defense-tier-model-60"></a>

![図62-10 探索とはどういう攻撃か](../images/62-security-attacks-defense-tier-model-60.png)

**図62-10**　探索とはどういう攻撃か

[図62-10](#figure-62-security-attacks-defense-tier-model-60)のとおり、認証された一般ユーザーはディレクトリの多くの属性を読めるため、探索の操作自体は権限違反になりません。通常の利用では特定の利用者やコンピューターを名前で照会するのに対し、探索では条件を広げて SPN 保有アカウントや特権グループの一覧を取得し、次の攻撃の対象を決めます。読めること自体は正常なので、探索の検知では検索条件の広さと送信元の役割の差を見ます。

パスワードスプレーは、多数のアカウントに対して少数の候補を試し、パスワードの弱いアカウントを1つでも当てる活動です。前提は、到達できる認証経路と、列挙などで得たアカウント名です。攻撃者の工夫は、アカウントのロックアウトにかからないように試行を分散させることにあります。1つのアカウントへの試行回数をロックアウトのしきい値より少なく抑え、試行の間隔を空け、多くの利用者や接続元へ散らすと、単一アカウントの連続失敗だけを見る検知では全体像を捉えにくくなります。試す経路も選ばれます。SMB での失敗は接続先のサーバーにイベント 4625 を残しますが、Kerberos の事前認証の失敗は DC のイベント 4771 として残るため、4625 だけを監視していると Kerberos 経由の試行を見落とします。[[73]](#ch62-ref-73)[[66]](#ch62-ref-66)[[67]](#ch62-ref-67) 通常のサインインと比べたパスワード スプレーの進み方を[図62-11](#figure-62-security-attacks-defense-tier-model-62)に示します。

<a id="figure-62-security-attacks-defense-tier-model-62" name="figure-62-security-attacks-defense-tier-model-62"></a>

![図62-11 パスワード スプレーとはどういう攻撃か](../images/62-security-attacks-defense-tier-model-62.png)

**図62-11**　パスワード スプレーとはどういう攻撃か

[図62-11](#figure-62-security-attacks-defense-tier-model-62)のとおり、正常な利用では利用者が自分のアカウントでサインインし、入力を誤っても少数回で直後に成功します。これに対してパスワード スプレーでは、攻撃者が1つの候補を多数のアカウントへ 1〜2回ずつ分散して試すことで、アカウントごとの失敗回数をロックアウトのしきい値未満に抑えながら当たりを探します。アカウント単位で見ると数回の入力誤りと見分けがつかないため、送信元単位で失敗したアカウント数を集計する必要があります。

アカウントのロックアウトは防御の一部になるものの、しきい値を低くすれば常に安全性が高まるわけではありません。しきい値を低くすると、攻撃者が多数のアカウントを意図的にロックさせて、利用者や管理者を締め出せるようになり、業務妨害につながります。

パスワード スプレーの分析には失敗数だけでなく、対象アカウントの広がり、接続元、認証経路、時間帯、成功へ転じた試行、利用者の普段の活動が必要になります。VPN、公開された管理経路、クラウドのサインイン、内部の Kerberos／NTLM は、それぞれ記録場所が異なります。クラウドのサインインログからは見えないオンプレミスの認証もあり、複数の経路の記録を結び付けて初めて、試行の広がりが分かります。単一アカウントの連続失敗との違いと、記録が分散する経路を[図62-12](#figure-62-security-attacks-defense-tier-model-20)に示します。

<a id="figure-62-security-attacks-defense-tier-model-20" name="figure-62-security-attacks-defense-tier-model-20"></a>

![図62-12 パスワードスプレーが単一アカウントの検知を避ける仕組み](../images/62-security-attacks-defense-tier-model-20.png)

**図62-12**　パスワードスプレーが単一アカウントの検知を避ける仕組み

[図62-12](#figure-62-security-attacks-defense-tier-model-20)のとおり、単一アカウントへの連続失敗は1つのアカウントに失敗が集中するため検知しやすい一方、パスワードスプレーは少数の候補を多数のアカウントへ分散させるため、アカウント単位の失敗だけを見ても全体像を捉えにくくなります。さらに、認証の記録は VPN、公開された管理経路、クラウドのサインイン、内部の Kerberos と NTLM に分かれて残ります。どれか1つの記録だけでは試行の広がりが見えないため、4つの経路の記録を横断して対象アカウントや接続元、時間帯、成功への変化を突き合わせる必要があります。

対策の中心は認証を受け付ける経路と、そこで使われるアカウントを整理することです。不要な外部認証経路の除去、対応する経路の MFA、弱いパスワードの抑止、失効したアカウントの整理、端末とネットワークの保護が互いを補います。MFA の効果はその検証がどこで要求されるかによって決まります。管理経路で MFA を要求していても、窃取済みのチケットや、その経路を経由しない内部認証が、同じ検証を受けるとは限りません。[[2]](#ch62-ref-2)[[3]](#ch62-ref-3)[[5]](#ch62-ref-5) 段ごとに、リスクを下げる設定と記録が残る場所を次の表にまとめます。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 アカウントと属性を列挙する | 一般ユーザーの権限で、LDAP・ADWS・SAMR によりユーザー、特権グループ、SPN、パスワード ポリシーを照会する | 不要な SPN と失効したアカウントの整理。列挙されても使えるアカウントを残さない | DC の Directory Service ログの1644（診断ログを一時的に上げたとき）[[65]](#ch62-ref-65)、4662（SACL を設定した対象）[[11]](#ch62-ref-11)。MDI：Possible SPN enumeration via LDAP、Possible SPN enumeration via ADWS、Suspected account enumeration (Kerberos, NTLM, AD FS)[[7]](#ch62-ref-7) |
| 2 少数のパスワードを多数のアカウントに試す | ロックアウトのしきい値に届かない回数と間隔で、Kerberos・NTLM・LDAP の各経路から試す | 弱いパスワードの抑止、不要な外部認証経路の除去、対応する経路の MFA | DC の4771（Kerberos の事前認証の失敗）[[67]](#ch62-ref-67)、4776（NTLM の資格情報の検証）[[37]](#ch62-ref-37)、接続先の4625[[66]](#ch62-ref-66)。MDI：Suspected password spray attack (Kerberos, NTLM)、Suspected password spray attack on Lightweight Directory Access Protocol (LDAP) authentication[[7]](#ch62-ref-7) |
| 3 当たったアカウントでサインインする | 正しいパスワードで認証し、そのアカウントとして次の探索や横展開へ進む | 端末とネットワークの保護、アカウントごとにサインインできる端末の制限 | DC の4768・4769、接続先の4624[[36]](#ch62-ref-36)。2 の段の失敗の直後に同じ接続元から成功した認証を、Advanced Hunting の IdentityLogonEvents で突き合わせる[[68]](#ch62-ref-68) |

1 の段の照会は、管理製品や資産管理の通常の動作と同じ形をとり、2 の段の失敗も、パスワードを忘れた利用者や古い資格情報を持つサービスから日常的に発生します。どちらもそれだけでは攻撃の証拠にならず、接続元、対象アカウントの広がり、成功への変化を重ねて初めて判断できます。

実機で確かめる：[4.9 探索（LDAP・ADWS・SAMR）を広い検索条件と送信元の偏りから見つける](#ch62-detect-recon)、[4.10 パスワード スプレーと総当たりを送信元ごとの対象アカウントの広がりから見つける](#ch62-detect-spray)

<a id="ch62-credential-protection-4453b22" name="ch62-credential-protection-4453b22"></a>

#### 3.1.2 Pass-the-Hash と Pass-the-Ticket

Pass-the-Hash（T1550.002）と Pass-the-Ticket（T1550.003）は、どちらも横展開（TA0008）の手法です。侵害した端末で管理者の権限を得た後に、その端末のメモリーから資格情報を取り出し（資格情報へのアクセス TA0006）、別の端末やサーバーで使います。成功すると、攻撃者はパスワードを知らないまま、より権限の高いアカウントとして次のサーバーへ進めます。[[25]](#ch62-ref-25)[[73]](#ch62-ref-73)

Pass-the-Hash は窃取したパスワード由来のハッシュなどを資格情報として再利用する技法です。ここで再利用されるのは平文のパスワードではなく、認証処理に使える秘密です。したがって、パスワードが複雑で解読しにくくても、取得されたハッシュの再利用は防げません。NTLM では NT ハッシュだけで応答を生成でき（[第32章 2.5節](32-ntlm-authentication.md#ch32-weaknesses)）、パスワード由来の秘密はメモリーや通信経路から取得され得ます（[第30章 3.3節](30-passwords-secrets.md#ch30-exposure)）[[25]](#ch62-ref-25)。前提は、取り出し元の端末の管理者権限と、その端末に上位のアカウントがサインインして秘密を残していることです。利用者のサインインから NT ハッシュが盗まれ、別の端末から再利用される流れを[図62-13](#figure-62-security-attacks-defense-tier-model-42)に示します。

<a id="figure-62-security-attacks-defense-tier-model-42" name="figure-62-security-attacks-defense-tier-model-42"></a>

![図62-13 Pass-the-Hash とはどういう攻撃か](../images/62-security-attacks-defense-tier-model-42.png)

**図62-13**　Pass-the-Hash とはどういう攻撃か

[図62-13](#figure-62-security-attacks-defense-tier-model-42)のとおり、正常な利用では利用者がパスワードを入力して端末にサインインした際にメモリーに NT ハッシュが生成されます。Pass-the-Hash では、攻撃者が端末の管理者権限でこの NT ハッシュを盗み、別の端末から NTLM 認証へ再利用するため、接続先サーバーは本人の認証として受け入れます。このとき別の端末には対話型サインインも Kerberos の TGT 要求も残らず、その欠落が検知の手掛かりになります。

Pass-the-Ticket では、取得された Kerberos のチケット（サービス チケットを得るために提示する TGT や、サービスへ提示するサービス チケット）などが認証に使われます。関連する活動には長期鍵を取得してチケットを偽造する場合と、既に発行された有効なチケットを窃取する場合があります。前者の回復では検証に使う鍵の信頼が問題となり、後者ではチケットやセッションの有効期間、利用経路が問題となります。同じ「チケットの悪用」でも、撤回する対象は異なります。[[7]](#ch62-ref-7)[[22]](#ch62-ref-22) 端末に保管された TGT を盗んで別の端末から DC へ提示する流れを[図62-14](#figure-62-security-attacks-defense-tier-model-44)に示します。

<a id="figure-62-security-attacks-defense-tier-model-44" name="figure-62-security-attacks-defense-tier-model-44"></a>

![図62-14 Pass-the-Ticket とはどういう攻撃か](../images/62-security-attacks-defense-tier-model-44.png)

**図62-14**　Pass-the-Ticket とはどういう攻撃か

[図62-14](#figure-62-security-attacks-defense-tier-model-44)のとおり、正常な利用ではサインインで受け取った TGT を同じ端末がそのまま DC へ提示してサービス チケットを得ます。Pass-the-Ticket では、攻撃者がメモリーから TGT を盗み出し別の端末から提示するため、DC は本人の TGT として受け入れてサービス チケットを発行します。TGT を発行した端末とサービス チケットを要求した端末が食い違う点が、検知の起点になります。

窃取される資格情報の種類ごとの再利用の仕組みと回復の対象を次の表に示します。

| 観点 | Pass-the-Hash | Pass-the-Ticket（偽造） | Pass-the-Ticket（窃取） |
|---|---|---|---|
| 盗むもの | パスワード由来のハッシュ。平文のパスワードは不要 | Kerberos の長期鍵 | 発行済みのチケット（有効な TGT・サービス チケット） |
| 使い方 | ハッシュを資格情報として再利用する。複雑なパスワードでも、ハッシュを盗まれれば再利用できる | 取得した鍵でチケットを偽造する | 窃取したチケットをそのまま提示する |
| 回復の対象 | 対象アカウントと、受け入れる認証方式 | 検証に使う鍵の信頼 | チケットやセッションの有効期間と利用経路 |

この表から読み取れるように、資格情報の再利用は、窃取する対象によって使い方と回復の焦点が異なります。パスワード ハッシュの再利用は平文のパスワードを必要としないため、パスワードの複雑さでは防げません。長期鍵からチケットを偽造された場合は検証に使う鍵の信頼そのものが回復の対象となり、発行済みのチケットを窃取された場合はチケットやセッションの有効期間と利用経路の遮断が問題になります。

資格情報の保管先は複数あります。NTDS データ（DC のディレクトリ データベース）、LSASS（Windows の認証を処理するプロセス）などのメモリー、バックアップ、管理ツールの保存資格情報、アプリケーション設定は、それぞれ異なる取得経路を持ちます。ディスクの暗号化が守るのは保存されたデータで、侵害された実行環境の中で資格情報が使われることまでは防げません。稼働中の管理権限や復号可能な主体、保存された鍵まで含めると、秘密が露出する範囲を把握しやすくなります。

攻撃者の工夫は、まず取り出し元の選び方に表れます。サインインの種類によって、接続先のメモリーに再利用できる資格情報が残るかどうかが決まります。対話型のサインインやリモート デスクトップでは NT ハッシュや TGT が LSASS に残り、ネットワーク ログオン（ログオンの種類3）では、委任が有効な場合を除いて残りません[[82]](#ch62-ref-82)。そのため攻撃者は、上位の管理者が対話型でサインインした端末や、ローカル管理者のパスワードを共用している端末を選びます。次に、使う経路を選びます。NT ハッシュは RC4 の Kerberos 鍵と同じ値なので（[3.2.1節](#ch62-kerberos-protection-5050fba)）、NTLM で認証する代わりに、NT ハッシュで RC4 の TGT を要求して Kerberos に切り替えることもできます。MDI はこの使い方を overpass-the-hash として扱います[[7]](#ch62-ref-7)[[75]](#ch62-ref-75)。Pass-the-Ticket では、サービス チケットより使い道の広い TGT を狙い、チケットの有効期間（既定10時間）の内に使い切ります。

窃取した資格情報は、使う段で接続先と DC に記録を残します。Pass-the-Hash の段を次の表にまとめます。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 端末の管理者権限を得る | 侵害した端末で、ローカル管理者の権限へ昇格する（権限昇格 TA0004） | ローカル管理者のパスワードを端末ごとに分ける（Windows LAPS）[[32]](#ch62-ref-32)。一般利用者に管理者権限を与えない | 残らない（DC の外で行われる）。端末のセキュリティ ログと EDR だけ |
| 2 メモリーから NT ハッシュを取り出す | LSASS が保持する NT ハッシュを読み取る（T1003.001） | 上位の管理者を下位の端末でサインインさせない（[3.1.3節](#ch62-credential-protection-0a24a57)）。Protected Users の利用者では、NTLM が NT ハッシュ（NTOWF）をキャッシュしない[[39]](#ch62-ref-39) | 残らない（DC の外で行われる）。端末の EDR だけ |
| 3 NT ハッシュで別のサーバーへ認証する | 取り出したハッシュで NTLM 認証を行う。または NT ハッシュで RC4 の TGT を要求する | NTLM の制限。Protected Users の利用者は NTLM 認証と RC4 の事前認証ができない[[39]](#ch62-ref-39) | 接続先の4624（ログオンの種類3、認証パッケージ NTLM）[[36]](#ch62-ref-36)。ドメイン アカウントなら DC の4776[[37]](#ch62-ref-37)（ローカル アカウントでは検証した端末自身に記録）。Protected Users の利用者の失敗は DC の ProtectedUserFailures-DomainController ログの100・104[[39]](#ch62-ref-39)。MDI：Suspicious NTLM authentication、Suspicious authentication attempt、Possible overpass-the-hash attack[[7]](#ch62-ref-7) |

Pass-the-Ticket の段は次のとおりです。1 の段は Pass-the-Hash と同じです。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 端末の管理者権限を得る | 侵害した端末で、ローカル管理者の権限へ昇格する（権限昇格 TA0004） | Pass-the-Hash の 1 の段と同じ | 残らない（DC の外で行われる） |
| 2 メモリーからチケットを取り出す | LSASS が保持する他の利用者の TGT やサービス チケットを読み取る | 上位の管理者を下位の端末でサインインさせない。Protected Users の利用者の TGT は4時間で失効し、更新できない[[39]](#ch62-ref-39) | 残らない（DC の外で行われる）。端末の EDR だけ |
| 3 別の端末でチケットを提示する | 取り出した TGT で、別の端末からサービス チケットを要求する（T1550.003） | 特権アカウントがサインインできる端末を[認証ポリシーとサイロ](../GLOSSARY.md#term-authentication-silo)で限定する[[41]](#ch62-ref-41) | DC の4769[[10]](#ch62-ref-10)で、同じアカウントの4768と送信元 IP が違う要求（別の DC での発行や中継の装置でも起こるため、端末とアカウントの組み合わせと合わせて見る）。MDI：Suspected pass-the-ticket attack[[7]](#ch62-ref-7) |

接続先の4624や DC の4776は、正規の NTLM 接続でも毎日大量に記録されます。送信元の端末とアカウントの組み合わせが普段と違うこと、同じチケットが複数の端末から使われていることを重ねて初めて、再利用を疑う根拠になります。なお、Classic 形式の MDI アラートであった `Suspected identity theft (pass-the-hash)`（External ID `2017`）は2026年11月末をもって廃止されており、端末側での Pass-the-Hash の監視は Microsoft Defender for Endpoint（MDE）へ移行しています[[81]](#ch62-ref-81)。オンプレミスの監査では、発信元端末の `4624`（`LogonType = 9`・`seclogo`）と接続先サーバーの `4624`（`NTLM`）の突き合わせ、NTLM 制限（`BlockNTLM`／`Restrict NTLM`）による遮断、および MDI の `Suspicious NTLM authentication` や `Possible overpass-the-hash attack` を組み合わせて捉えます[[7]](#ch62-ref-7)[[81]](#ch62-ref-81)。

実機で確かめる：[4.2 LAPS の読み取り権限と Protected Users の保護を確認する](#ch62-observe-credential-protection)、[4.11 Pass-the-Hash を対話型ログオンと TGT 要求の欠落から見つける](#ch62-detect-pth)、[4.12 Pass-the-Ticket を TGT 発行元とサービス チケット要求元の不一致から見つける](#ch62-detect-ptt)

<a id="ch62-credential-protection-0a24a57" name="ch62-credential-protection-0a24a57"></a>

#### 3.1.3 資格情報の露出を防ぐ管理設計

[3.1.2節](#ch62-credential-protection-4453b22)の表の 1 の段（端末の管理者権限を得る）と 2 の段（メモリーから資格情報を取り出す）は、管理の設計で断ちます。2 の段は DC の外で行われ、DC のイベントにも MDI にも記録が残らないため、検知よりも「上位の秘密を下位の端末に置かない」設計で防ぐことが中心になります。

資格情報の露出を減らす基本は、上位の管理アカウントを一般端末や下位のサーバーで使わないことです。保護された管理端末、役割ごとの ID、管理インターフェイスの制限、必要な時間だけの権限によって、上位の秘密が入る場所を限定できます。踏み台は管理経路を集約できますが、開始端末の信頼までは補えません。侵害された一般端末から踏み台へ接続しても、管理セッションの安全な開始点にはなりません。[[5]](#ch62-ref-5)

ローカル管理者のパスワードを共用していると、一台で得た秘密を別の端末でも使える場合があります。Windows LAPS のように端末ごとに異なる秘密を管理する仕組みは、この再利用経路を減らします。一方、LAPS の読取・復号権限を広く配布すると、多数の端末の管理能力が取得者へ集約されます。秘密を分ける設計と、その秘密の取得者を限定する設計は、両方が必要です。[[4]](#ch62-ref-4)[[32]](#ch62-ref-32)

資格情報保護機能には、それぞれ保護する秘密、対応 OS、実行条件、用途の制約があります。たとえば Protected Users には、サービス アカウントやコンピューター アカウントを入れてはいけません。パスワードや証明書が常にホスト上にあるためローカルの保護にならず、これらのアカウントへの受信認証が失敗するためです[[34]](#ch62-ref-34)[[39]](#ch62-ref-39)[[41]](#ch62-ref-41)。機能を選ぶ基準は保護したい資格情報と、その主体の使われ方です[[34]](#ch62-ref-34)。特権 ID の分離、PAW、[JIT](../GLOSSARY.md#term-jit) と [JEA](../GLOSSARY.md#term-jea) の具体的な仕組みは[第60章 第2部](60-privileged-access.md#ch60-basics)、Windows LAPS は[第61章 第2部](61-windows-laps.md#ch61-basics)で詳しく扱っています。

Protected Users に一般ユーザーを加えた前後で認証の挙動がどう変わるかを、[図62-15](#figure-62-security-attacks-defense-tier-model-12)で比較します。

<a id="figure-62-security-attacks-defense-tier-model-12" name="figure-62-security-attacks-defense-tier-model-12"></a>

![図62-15 Protected Users に加えたときの変化](../images/62-security-attacks-defense-tier-model-12.png)

**図62-15**　Protected Users に加えたときの変化

[図62-15](#figure-62-security-attacks-defense-tier-model-12)のとおり、同じユーザーでも Protected Users へ加入すると、TGT の有効期間は10時間から4時間に固定され、更新もできなくなります。また、IP アドレスを指定した `net use` は加入前なら NTLM で成功しますが、加入後は System error 1327で失敗し、DC のログに ID 100が記録されます（このログは既定で無効です）。この加入により、Pass-the-Ticket の 2 の段で取り出した TGT を使える時間は短くなり、Pass-the-Hash の 3 の段の NTLM 認証はできなくなります。

実機で確かめる：[4.2 LAPS の読み取り権限と Protected Users の保護を確認する](#ch62-observe-credential-protection)、[4.2.1 LAPS のパスワードを読める主体（Find-LapsADExtendedRights）](#ch62-screen-verify-53-01-section)、[4.2.2 加入後の klist tgt（有効期間4時間）](#ch62-screen-verify-53-02-a-section)

<a id="ch62-kerberos-protection" name="ch62-kerberos-protection"></a>

### 3.2 Kerberos のチケットと鍵の悪用

前提：[2.1 侵害が広がる経路と攻撃の現状](#ch62-incident-spread)、[2.3 検知を支える収集、イベント、相関](#ch62-detection-and-correlation)

Kerberos では、正規のチケット要求で得られる情報と、チケットを検証する鍵の両方が攻撃に使われます。前者を秘密の推測に使うのが Kerberoasting と AS-REP roasting（資格情報へのアクセス TA0006）、後者を偽造に使うのが Golden Ticket と Silver Ticket です。推測で得たサービス アカウントのパスワードは横展開に使われ、偽造されたチケットは、鍵を更新するまで使える永続化（Persistence、TA0003）の手段になります。

<a id="ch62-kerberos-protection-5050fba" name="ch62-kerberos-protection-5050fba"></a>

#### 3.2.1 Kerberoasting と AS-REP roasting

Kerberoasting（T1558.003）は資格情報へのアクセス（TA0006）の手法で、SPN の列挙（探索 TA0007、T1087.002）の後に行われます。成功すると、攻撃者はサービス アカウントのパスワードを得て、そのアカウントとしてほかのサーバーへ入れるようになります（横展開 TA0008）。サービス アカウントが特権グループに入っていれば、そのまま権限昇格へつながります。[[23]](#ch62-ref-23)

Kerberoasting は、サービスの SPN に対して取得できる Kerberos サービス チケットなどの暗号化部分を使い、サービス アカウントの秘密を推測する技法です。攻撃者が得たいのは、サービス アカウントの平文のパスワードです。前提はドメインの一般ユーザーの権限だけで、管理者の権限は要りません。使う仕組みは、サービス チケットがサービス アカウントの長期鍵で暗号化されていることです（[第31章 3.4節](31-kerberos.md#ch31-encryption-selection)）。チケットを手に入れれば、攻撃者は候補のパスワードから鍵を作り、チケットを復号できるかを手元で何度でも試せます。サービス チケットの要求自体は通常のドメイン利用者も行う正規の認証処理です。その正規の処理で得られる情報が、秘密の推測に利用されるところに、この技法の特徴があります。[[23]](#ch62-ref-23) 通常のサービス接続と Kerberoasting の流れの違いを[図62-16](#figure-62-security-attacks-defense-tier-model-46)に示します。

<a id="figure-62-security-attacks-defense-tier-model-46" name="figure-62-security-attacks-defense-tier-model-46"></a>

![図62-16 Kerberoasting とはどういう攻撃か](../images/62-security-attacks-defense-tier-model-46.png)

**図62-16**　Kerberoasting とはどういう攻撃か

[図62-16](#figure-62-security-attacks-defense-tier-model-46)のとおり、正常な利用では受け取ったサービス チケットをそのまま対象サーバーへ提示して接続します。Kerberoasting では、一般ユーザーの権限で取得したサービス チケットをサーバーへ送らず手元へ持ち出し、オフラインでパスワードを推測してサービス アカウントとしてサインインします。弱いパスワードのサービス アカウントは、チケット1枚からパスワードを知られます。検知の差になるのは、要求の広がりと後続接続の有無です。

攻撃者の工夫の中心は、RC4 で暗号化されたチケットを得ることです。理由は、パスワードから鍵を作る計算の重さが、RC4 と AES で大きく違うからです。RC4-HMAC の鍵は、パスワードを UTF-16 にして MD4 をかけた値で、Windows の NT ハッシュそのものです[[75]](#ch62-ref-75)。NT ハッシュにはソルトがありません[[78]](#ch62-ref-78)。一方、AES の鍵は、パスワードとソルトから、繰り返しの計算で鍵を作る標準の関数 PBKDF2（内部で HMAC-SHA1 を使う）で作られ、繰り返しの回数は既定で4096回です[[76]](#ch62-ref-76)。AD のユーザー アカウントのソルトは、大文字にしたレルムの [DNS](../GLOSSARY.md#term-dns) 名とユーザー名をつないだものです[[77]](#ch62-ref-77)。そのため、候補のパスワードを1つ試すのに、RC4 では MD4 を1回計算すれば済むのに対し、AES では HMAC-SHA1 を4096回以上繰り返す必要があります。また、ソルトがない RC4 では同じパスワードはどのアカウントでも同じ鍵になるので、候補から作った鍵を、対象のアカウントごとに作り直す必要もありません。候補を1つ試す計算がこれだけ軽いため、手元での総当たりは RC4 のチケットの方が速く進みます。

ただし、既定の動作では、チケットの暗号を攻撃者が要求の中で指定することはできません[[74]](#ch62-ref-74)。サービス チケットはサービスが復号するもので、その暗号は、対象の SPN を持つアカウントの `msDS-SupportedEncryptionTypes` と、そのアカウントが持つ鍵から DC が選びます。属性が設定されていないアカウントには、DC の既定（`DefaultDomainSupportedEncTypes`）が当てはめられます[[13]](#ch62-ref-13)[[74]](#ch62-ref-74)。この既定は、KB5073381 の強制の段階より前の DC では RC4 を含みます[[13]](#ch62-ref-13)[[14]](#ch62-ref-14)。この理由から、攻撃者は、次の条件でアカウントを選び、要求の仕方を工夫します。

- **RC4 のチケットが出るアカウント**：`msDS-SupportedEncryptionTypes` で RC4（`0x4`）だけを明示したアカウント、属性が未設定で DC の既定がまだ RC4 を含むアカウント、AES に対応する前に設定したパスワードのままで AES の鍵を持たないアカウントです[[13]](#ch62-ref-13)[[14]](#ch62-ref-14)。
- **人が決めたパスワードのアカウント**：[gMSA](../GLOSSARY.md#term-gmsa) のパスワードは DC が計算して管理し、既定で30日ごとに変わります[[33]](#ch62-ref-33)。長い無作為な値なので、総当たりで当てることは現実的でありません[[33]](#ch62-ref-33)。攻撃者は、通常のユーザー アカウントを使ったサービス アカウントで、パスワードを長く変えていないものを選びます。
- **目立たない列挙と少ない要求**：SPN を探す LDAP の検索条件を、よく知られた `(servicePrincipalName=*)` でない形にして通常の検索に紛れさせます。MDI にはこの手口を対象にしたアラートがあります[[7]](#ch62-ref-7)。チケットの要求も、権限の高い少数のアカウントに限定し、短い時間に多くの SPN を要求する形を避けます。

1つ目の選び方が、防御側が DC のイベント 4769 で暗号の種類が RC4（`0x17`）の要求を探す理由です。2つ目はパスワードの強さに関する選び方で、暗号の種類とは関係しないため、RC4 の 4769 を探す理由にはなりません。3つ目の工夫は、段1の MDI のアラートが対象にしているものです。AES の鍵を持ち AES に対応したアカウントのチケットは、通常は AES で暗号化されます。RC4 のチケットが現れるのは、古い機器や明示的な RC4 の設定がある所、属性が未設定で DC の既定がまだ RC4 を含む所（KB5073381 の強制の前）、そして攻撃者がそうしたアカウントを選んで要求した所です。

SPN を非表示にしたり、チケット要求を全面的に禁止したりする対策は、通常のサービス認証と衝突します。防御の焦点はサービス アカウントの権限、秘密の強度、利用可能なホスト、暗号と鍵の対応になります。長いランダムな秘密や、対応するサービスでの gMSA（[第35章 2.3節](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)）などの利用は、推測可能な秘密への依存を減らします。AES への移行も重要ですが、得られた情報を使うオフラインの推測という性質まで消えるわけではありません。AES は1つの候補を試す計算を重くするだけで、短いパスワードや辞書にあるパスワードは、AES のチケットからでも推測され得ます。段ごとの設定と記録を次の表にまとめます。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 SPN を持つアカウントを探す | 一般ユーザーの権限で、LDAP や ADWS により `servicePrincipalName` を持つユーザーを検索する（探索 TA0007、T1087.002） | 不要な SPN を外す。SPN を持つユーザー アカウントを棚卸しする | DC の Directory Service ログの1644（診断ログを一時的に上げたとき）[[65]](#ch62-ref-65)。MDI：Possible SPN enumeration via LDAP、Possible SPN enumeration via ADWS、Possible Kerberoasting LDAP reconnaissance[[7]](#ch62-ref-7) |
| 2 サービス チケットを要求する | RC4 のチケットが出るアカウントを選び、その SPN にサービス チケットを要求する | `msDS-SupportedEncryptionTypes` を AES だけ（`0x18`）にする。KB5073381 の更新を DC に適用し、RC4 の既定の想定をなくす[[14]](#ch62-ref-14) | DC の4769（`TicketEncryptionType` が `0x17`）[[10]](#ch62-ref-10)[[13]](#ch62-ref-13)。RC4 を受け付けない構成では失敗コード `0xE` の4769[[13]](#ch62-ref-13)。MDI：Possible Kerberoasting attack、Possible Kerberoasting attack following a suspicious LDAP query、Possible Kerberoasting attack using a stealthy LDAP search[[7]](#ch62-ref-7) |
| 3 チケットをオフラインで解読する | 手元に持ち帰ったチケットに対し、候補のパスワードから作った鍵を総当たりで試す | gMSA にする[[33]](#ch62-ref-33)。gMSA を使えないサービスは、長いランダムなパスワードにする | 残らない（DC の外、攻撃者の端末の中で行われる） |
| 4 解読したパスワードでサインインする | サービス アカウントとしてほかのサーバーへサインインする（横展開 TA0008） | サービス アカウントの権限を最小にし、サインインできる端末を認証ポリシーとサイロで限定する[[41]](#ch62-ref-41) | DC の4768・4769（サービス アカウントの、普段と違う端末からの要求）、接続先の4624[[36]](#ch62-ref-36)。Advanced Hunting の IdentityLogonEvents で端末とアカウントを突き合わせる[[68]](#ch62-ref-68) |

RC4 の4769は、RC4 しか使えない古い機器や、互換性のために RC4 を明示したサービスからも記録されます。要求数の増加も、バックアップや資産管理の製品で起こります。どちらも調査の手掛かりで、それだけで秘密が解読されたことを示す証拠にはなりません。3 の段は記録が残らないため、検知の機会は 1・2・4 の段に限られます。

AS-REP roasting（T1558.004）も資格情報へのアクセス（TA0006）の手法で、Kerberoasting と同じく、正規の応答を手元での推測に使います。Kerberos の事前認証を要求しないアカウントなどの条件を利用し、応答の暗号化部分を秘密の推測に使う技法です。事前認証が要らないアカウントでは、KDC は要求者がパスワードを知っていることを確かめずに、そのアカウントの長期鍵で暗号化した部分を含む AS-REP を返します。そのため、ここでは事前認証を不要にする設定が攻撃の前提になります。互換性のためにその設定を必要とするアカウントであっても、例外の理由と所有者を明らかにし、期限、秘密の強度、権限、観測点を設ける必要があります。例外の管理が、そのまま攻撃経路の管理につながります。[[24]](#ch62-ref-24)

攻撃者の工夫は対象と暗号の選び方にあります。事前認証が不要なアカウントのうち、人が決めたパスワードのまま長く変えていないものを選び、要求もその少数に限定します。事前認証を使わない AS-REP の本体の暗号はクライアントの申告の順で選ばれるため、攻撃者は RC4 だけを申告します[[74]](#ch62-ref-74)。

DC の4768の暗号の欄（`Ticket Encryption Type`）は発行した TGT の暗号で、応答の部分の暗号ではありません[[79]](#ch62-ref-79)。そのため手掛かりは、`Pre-Authentication Type` が `0` であることと対象のアカウント、そして `Advertized Etypes` が RC4 だけであることです[[13]](#ch62-ref-13)。

なお、KB5073381 の `KDCSVC` イベント `201`〜`209` が扱うのはサービス チケット（TGS）発行の既定変更であり、AS 交換における RC4 TGT の発行停止は Windows Server 2025 の KDC の変更として別に導入されています（[第31章 2.13.2節](31-kerberos.md#ch31-encryption-selection-3339898)）[[14]](#ch62-ref-14)。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 事前認証が不要なアカウントを探す | 一般ユーザーの権限で、事前認証を要求しない設定のアカウントを LDAP で検索する（探索 TA0007、T1087.002） | 事前認証を不要にする例外をなくす。残す例外は理由・所有者・期限を記録する | DC の Directory Service ログの1644（診断ログを一時的に上げたとき）[[65]](#ch62-ref-65) |
| 2 事前認証なしで AS-REP を要求する | 選んだアカウントの TGT を、事前認証なしで要求する | 事前認証を有効に戻す | DC の4768（`Pre-Authentication Type` が `0`）[[79]](#ch62-ref-79)。MDI：AS-REP roasting、Possible AS-REP roasting attack[[7]](#ch62-ref-7) |
| 3 AS-REP をオフラインで解読する | 手元に持ち帰った応答に対し、候補のパスワードを総当たりで試す | 例外のアカウントには長いランダムなパスワードを設定する | 残らない（DC の外、攻撃者の端末の中で行われる） |
| 4 解読したパスワードでサインインする | そのアカウントとしてほかのサーバーへサインインする（横展開 TA0008） | 例外のアカウントの権限を最小にし、サインインできる端末を限定する | DC の4768・4769、接続先の4624[[36]](#ch62-ref-36) |

`Pre-Authentication Type` が `0` の4768は、事前認証を要求しない設定が必要な古い機器や製品が正規に認証したときにも記録されます。正常な流れとの差は、事前認証が有効なアカウントでは `PreAuthType` が `0` にならず、既知の例外一覧にないアカウントで `PreAuthType = 0`（特に `ClientAdvertizedEncryptionTypes` が RC4 のみ）の4768が記録される点です。MDI にも、Classic 形式の `AS-REP roasting`（`2412`、学習期間なし）と、XDR 形式の `Possible AS-REP roasting attack`（`xdr_AsrepRoastingAttack`）が定義されており[[7]](#ch62-ref-7)[[81]](#ch62-ref-81)、例外として登録したアカウントと接続元 `IpAddress` の組み合わせから外れるかどうかで判断します。2つの技法が正規の応答から秘密の推測へ進む流れを[図62-17](#figure-62-security-attacks-defense-tier-model-07)に示します。

<a id="figure-62-security-attacks-defense-tier-model-07" name="figure-62-security-attacks-defense-tier-model-07"></a>

![図62-17 Kerberoasting と AS-REP roasting の流れ](../images/62-security-attacks-defense-tier-model-07.png)

**図62-17**　Kerberoasting と AS-REP roasting の流れ

[図62-17](#figure-62-security-attacks-defense-tier-model-07)では、Kerberoasting と AS-REP roasting がいずれも KDC との正規のやり取りを通じて暗号化された応答を受け取り、それを手元でオフライン推測にかける点で共通しています。違いは要求の対象で、Kerberoasting は SPN を指定してサービス チケットを要求し、AS-REP roasting は事前認証を要求しないアカウントを指定して AS-REP を取得します。暗号方式を AES へ移行しても、受け取った応答をオフラインで推測できるという性質自体は残ります。

実機で確かめる：[4.3.3 事前認証不要・SPN 設定アカウントの棚卸しと 4768 の PreAuthType を確認する](#ch62-observe-roasting-inventory)、[4.13 Kerberoasting を短時間の多数 SPN 要求と後続ログオンの欠落から見つける](#ch62-detect-kerberoasting)

<a id="ch62-kerberos-protection-b72ce35" name="ch62-kerberos-protection-b72ce35"></a>

#### 3.2.2 サービス チケットの要求と暗号をログから読む

Kerberoasting の 2 の段（サービス チケットを要求する）は、DC のイベント 4769 に記録されます。[3.2.1節](#ch62-kerberos-protection-5050fba)の攻撃者の工夫のとおり、攻撃者は解読の速い RC4 のチケットを求めます。そのため、4769のどの欄が RC4 を示すのか、RC4 のチケットがどういう条件で発行されるのかを読み分けることが、検知の精度を決めます。攻撃者が RC4 のチケットを得られるかどうかは、まず KDC の既定の暗号の扱いで決まります。

KB5073381 の RC4 関連変更では、2026年1月13日から監査、4月14日から既定の強制段階、7月以降の更新で、段階を戻す設定（`RC4DefaultDisablementPhase`）が廃止されるという段階が設けられています。中心となるのは、`msDS-SupportedEncryptionTypes` が設定されていないアカウントについて、KDC が既定で AES-SHA1（`0x18`）を想定するようになることです。変更は該当する更新の適用によって有効になるため、日付が過ぎても未更新の DC の動作は変わりません。また、明示的な RC4 設定があるサービスは別に評価する必要があり、すべての RC4 利用が一律に不可能になる変更ではありません[[14]](#ch62-ref-14)。2026年1月以降の更新を適用した DC の System ログには KDCSVC イベント `201`〜`209` が追加され、DC 側に弱い `DefaultDomainSupportedEncTypes` が明示設定されている場合は既定値変更の影響を受けない代わりに警告イベント `205` が記録されます。2026年7月より前の段階切り替えには `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters` の `RC4DefaultDisablementPhase`（`1`：監査、`2`：強制、再起動が必要）を使います（イベント番号ごとの条件は[第31章 3.4節](31-kerberos.md#ch31-encryption-selection)）[[14]](#ch62-ref-14)。更新の段階と変更の中心、注意点を[図62-18](#figure-62-security-attacks-defense-tier-model-19)にまとめます。

<a id="figure-62-security-attacks-defense-tier-model-19" name="figure-62-security-attacks-defense-tier-model-19"></a>

![図62-18 KDC の RC4 関連の変更の段階](../images/62-security-attacks-defense-tier-model-19.png)

**図62-18**　KDC の RC4 関連の変更の段階

[図62-18](#figure-62-security-attacks-defense-tier-model-19)に整理したとおり、KB5073381 の RC4 関連変更は、2026年1月の監査、4月の既定の強制、7月以降の、段階を戻す設定の廃止という三段階で進みます。強制の段階に入った DC では、属性が未設定のアカウントへの RC4 の要求は、そのアカウントが AES の鍵を持たない場合も含めて拒否され、System ログに KDCSVC の `203` または `204` が記録されます。攻撃者が RC4 のチケットを得られるのは、属性で RC4 を明示したアカウントと、DC に RC4 を含む `DefaultDomainSupportedEncTypes` が明示設定されている場合に限られます[[14]](#ch62-ref-14)。

サービス チケット要求の観測点となるのは、イベント 4769 です。KDC を実行する DC で、Audit Kerberos Service Ticket Operations の必要な成功・失敗監査を有効にした場合に Security ログへ記録されます。暗号移行の判断に使う拡張フィールドは Windows Server 2019 以降の KDC で記録され、Windows Server 2016 には2025年1月の累積更新で追加されました。解析に使うフィールドはイベントのバージョンによって変わるため、フィールド位置を固定した処理には注意が必要になります。[[10]](#ch62-ref-10)[[13]](#ch62-ref-13) 拡張された形式では、アカウントの `MSDS-SupportedEncryptionTypes`（アカウントが対応する暗号）、`Available Keys`（アカウントが AD に持つ鍵の種類。RC4 は使用の有無に関係なく表示されます）、`Advertized Etypes`（クライアントが申告した暗号）、`Session Encryption Type`（セッション鍵の暗号）を確認できます。[[13]](#ch62-ref-13) `Advertized Etypes` は、クライアントが RC4 にしか対応していないかを確かめるのに使う欄です[[13]](#ch62-ref-13)。チケットの暗号はアカウントの側で決まるため、RC4 のチケットの原因を調べるときは、`MSDS-SupportedEncryptionTypes` と `Available Keys` を先に見ます。

要求主体、接続元、対象サービス、要求の広がり、暗号、失敗・成功、後続のサービスへのアクセスを重ねると、通常の利用との違いが見えてきます。バックアップ、管理製品、資産管理、サービス探索も、多くのチケットを要求し得るからです。要求数の増加や RC4 の利用は調査の手掛かりになりますが、それだけで秘密が解読されたことを示す証拠にはなりません。

暗号の値は、読む場所によって意味が異なります[[10]](#ch62-ref-10)[[13]](#ch62-ref-13)。

|値を読む場所|例|意味|
|---|---|---|
|4769の `TicketEncryptionType`|`0x17`|RC4-HMAC という暗号方式の識別値|
|同じフィールド|`0x11`、`0x12`|それぞれ AES128／AES256 の該当方式|
|`msDS-SupportedEncryptionTypes` などのビットマスク|`0x18`|AES128 と AES256 のビットの組合せ|

イベントの暗号識別値は1つの方式を表し、アカウントのビットマスクは対応方式の組み合わせを表します。同じ16進表記でも、この2つを混用すると、AES の設定を RC4 と誤判定しかねません。また、`Available Keys` に RC4 が表示されるのは利用可能な鍵の情報で、そのセッションでの利用を示すものではありません。

サービス チケットはクライアントが復号しないため、チケットの暗号は、対象アカウントの対応する暗号（属性、未設定なら DC の既定）と鍵のうち、KDC が使える最も強いものから選ばれます。クライアントの申告とアカウントの対応の共通部分から選ばれるのは、セッション鍵の暗号です[[13]](#ch62-ref-13)[[74]](#ch62-ref-74)。アカウントの属性に RC4 と AES の両方があり AES の鍵もあれば、AES256（`0x12`）が選ばれます。属性で RC4（`0x4`）だけを明示しているアカウントでは、AES 鍵を持っていても、チケットは RC4（`0x17`）になります。この明示設定は、KB5073381 による既定変更の例外です（[2.1.3節](#ch62-incident-spread-536e778)、[[14]](#ch62-ref-14)）。

セッション鍵まで `0x17` になるのは、`0x4` に AES セッション鍵のビット（AES-SK、`0x20`）が含まれないためです。`0x24` であれば、セッション鍵は AES になります（[第31章 3.1.2節](31-kerberos.md#ch31-keys-and-kvno-ada2d13)）。

RC4 を受け付けない構成では、同じ要求が失敗コード `0xE`（`KDC_ERR_ETYPE_NOTSUPP`）で記録されます[[13]](#ch62-ref-13)。`srv01$`（AES の鍵と設定を持つ）と `svc-rc4`（設定が RC4 だけ）の2つのアカウントで暗号が決まる流れを[図62-19](#figure-62-security-attacks-defense-tier-model-21)にまとめます。

<a id="figure-62-security-attacks-defense-tier-model-21" name="figure-62-security-attacks-defense-tier-model-21"></a>

![図62-19 4769の暗号の欄を決める申告・設定・鍵](../images/62-security-attacks-defense-tier-model-21.png)

**図62-19**　4769の暗号の欄を決める申告・設定・鍵

[図62-19](#figure-62-security-attacks-defense-tier-model-21)が示すように、4769の暗号の欄には申告・設定・鍵が並びますが、チケットの暗号方式を決めるのはアカウントの設定と鍵です。`srv01$` は設定に AES があり AES の鍵もあるため AES256（`0x12`）が選ばれ、`svc-rc4` は設定が RC4 だけなので RC4（`0x17`）が選ばれます。読み違えやすい点として、`Available Keys` の RC4 は利用可能な鍵の存在を示すだけでセッションでの使用を意味せず、セッション鍵まで `0x17` になるのは `0x4` に AES セッション鍵のビット（AES-SK、`0x20`）が含まれないためです。

実機で確かめる：[4.3.1 klist で見たチケットの暗号（AES256 と RC4）](#ch62-screen-verify-53-03-a-section)、[4.3.4 msDS-SupportedEncryptionTypes とローカル ポリシーの暗号設定を比較する](#ch62-observe-kerberos-enctype-ad-vs-policy)、[4.13 Kerberoasting を短時間の多数 SPN 要求と後続ログオンの欠落から見つける](#ch62-detect-kerberoasting)

<a id="ch62-kerberos-protection-47e5cfe" name="ch62-kerberos-protection-47e5cfe"></a>

#### 3.2.3 Golden Ticket、Silver Ticket と信頼の回復

Golden Ticket（T1558.001）と Silver Ticket（T1558.002）は、ATT&CK では資格情報へのアクセス（TA0006）に分類される、チケットの偽造の手法です。どちらも鍵を手に入れた後に行われます。Golden Ticket の鍵は DCSync（[3.5.1節](#ch62-replication-and-pki-d354d55)）や DC の侵害で、Silver Ticket の鍵は Kerberoasting（[3.2.1節](#ch62-kerberos-protection-5050fba)）やサーバーの侵害で得られます。偽造したチケットは鍵を更新するまで何度でも作れるため、成功すると攻撃者は永続化（TA0003）の手段を得ます。[[73]](#ch62-ref-73)

チケットの信頼はそのチケットを検証する鍵に支えられています。Golden Ticket と呼ばれる偽造は、krbtgt（KDC のサービス アカウントで、そのパスワードから TGT を暗号化する鍵が作られる[[42]](#ch62-ref-42)）の鍵などの侵害によって TGT の信頼を悪用するものです。一方、Silver Ticket と呼ばれる偽造は、対象サービスの鍵などに関係します。両者では、侵害に必要な鍵、検証する主体、影響を受けるサービスの範囲が異なります。[[7]](#ch62-ref-7)[[22]](#ch62-ref-22) 攻撃者が得たいのは、任意のユーザーや任意のグループの所属を名乗れるチケットです。前提は、Golden Ticket では krbtgt の鍵、Silver Ticket では対象サービスのアカウントの鍵を持っていることです。

攻撃者の工夫は、DC に問い合わせる回数を減らすことにあります。チケットの偽造は攻撃者の端末の中で完結し、DC は関与しません。Silver Ticket では、偽造したサービス チケットをサービスへ直接提示するため、DC が受ける要求はありません。Golden Ticket では、偽造した TGT は DC が発行したものではないので、対応する TGT の要求（4768）の記録がそもそもありません。さらに攻撃者は、チケットの中のアカウント名、グループ、暗号の種類、有効期間を、正規のチケットと見分けにくい値にそろえようとします。MDI のアラートが、チケットの中の認可情報の異常を手掛かりにするのはこのためです[[7]](#ch62-ref-7)。

不審なチケットを調べるには、アカウント情報と認可情報の不整合、発行・利用の経路、接続元、暗号、サービス側の記録、変更されたグループや権限を突き合わせます。ただし、サービスアクセスのたびに DC への問い合わせが発生するとは限りません。サービス チケットを受け取ったサービスは PAC のサービス署名を自分で検証し、DC での PAC の検証は条件付きでしか行われません（[第31章 2.7節](31-kerberos.md#ch31-pac-and-authorization)）。そのため、サービスの鍵で作られたチケットの利用は、DC のログに現れないことがあります。DC のイベントは重要な観測点ですが、1つのイベントの有無だけでは、あらゆる偽造を確定したり否定したりできません。TGT とサービス チケットが別の鍵で検証される構造を[図62-20](#figure-62-security-attacks-defense-tier-model-13)に示します。

<a id="figure-62-security-attacks-defense-tier-model-13" name="figure-62-security-attacks-defense-tier-model-13"></a>

![図62-20 Golden Ticket と Silver Ticket が狙う鍵](../images/62-security-attacks-defense-tier-model-13.png)

**図62-20**　Golden Ticket と Silver Ticket が狙う鍵

[図62-20](#figure-62-security-attacks-defense-tier-model-13)で分けて見ると、クライアントが提示するチケットの検証に使う鍵は、TGT とサービス チケットで異なります。TGT は KDC が krbtgt の鍵で検証するため、krbtgt の鍵を得た攻撃者が偽造するのが Golden Ticket です。一方、サービス チケットはサービス自身が自分の鍵で検証するため、サービスの鍵を得た攻撃者が偽造するのが Silver Ticket です。サービスの鍵で作られたチケットの検証はサービス側で完結し得るため、DC のログには現れないことがあります。

`krbtgt` の鍵を盗んで手元で TGT を偽造する流れを[図62-21](#figure-62-security-attacks-defense-tier-model-48)に示します。

<a id="figure-62-security-attacks-defense-tier-model-48" name="figure-62-security-attacks-defense-tier-model-48"></a>

![図62-21 Golden Ticket とはどういう攻撃か](../images/62-security-attacks-defense-tier-model-48.png)

**図62-21**　Golden Ticket とはどういう攻撃か

[図62-21](#figure-62-security-attacks-defense-tier-model-48)のとおり、正常な利用では DC が `krbtgt` の鍵で TGT を発行してイベント 4768 を残しますが、Golden Ticket では攻撃者が盗んだ `krbtgt` の鍵で手元で TGT を偽造するため、DC に発行の記録を残さずに任意の利用者としてサービス チケットを要求できます。`krbtgt` の鍵を2回更新するまで、攻撃者は何度でも偽造 TGT を作り直せます。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 krbtgt の鍵を手に入れる | 複製の権限を使った DCSync や、DC の侵害で krbtgt の鍵を取り出す | 複製の権限を DC と必要な主体だけに限る（[3.5.1節](#ch62-replication-and-pki-d354d55)）。DC を最上位の管理層として扱う | DC の4662（複製の制御アクセス権）[[11]](#ch62-ref-11)。MDI：DCSync attack (replication of directory services)[[7]](#ch62-ref-7) |
| 2 TGT を手元で偽造する | krbtgt の鍵で、任意のユーザーとグループを名乗る TGT を作る | 防ぐ設定はない。krbtgt のパスワードを2回リセットすると、偽造済みの TGT は検証に失敗する[[27]](#ch62-ref-27)[[42]](#ch62-ref-42) | 残らない（DC の外、攻撃者の端末の中で行われる） |
| 3 偽造した TGT でサービス チケットを要求する | 偽造した TGT を DC に提示し、目的のサービスのチケットを得る | krbtgt の鍵の更新を回復計画に入れる | DC の4769（対応する4768が見当たらない要求）[[10]](#ch62-ref-10)。MDI：Possible golden ticket attack、Suspicious Kerberos ticket authorization data[[7]](#ch62-ref-7) |
| 4 得た権限でサーバーへアクセスする | 偽造した権限で、DC やファイル サーバーなどへ入る | 特権アカウントがサインインできる端末を限定する[[41]](#ch62-ref-41) | 接続先の4624[[36]](#ch62-ref-36) |

Silver Ticket では対象サービスの鍵を使って DC を通さずにサービス チケットを偽造します。正常なサービス接続と比べた Silver Ticket の流れを[図62-22](#figure-62-security-attacks-defense-tier-model-50)に示します。

<a id="figure-62-security-attacks-defense-tier-model-50" name="figure-62-security-attacks-defense-tier-model-50"></a>

![図62-22 Silver Ticket とはどういう攻撃か](../images/62-security-attacks-defense-tier-model-50.png)

**図62-22**　Silver Ticket とはどういう攻撃か

[図62-22](#figure-62-security-attacks-defense-tier-model-50)のとおり、正常な利用では DC からサービス チケットを受け取ってサーバーへ提示するのに対し、Silver Ticket では盗んだサービス アカウントの鍵で手元でチケットを偽造し、DC に問い合わせないままサーバーへ直接提示します。そのため DC 側には4769が記録されず、DC のログだけを見ていても検知できません。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 サービス アカウントの鍵を手に入れる | Kerberoasting での解読や、サービスを動かすサーバーの侵害で、サービスのアカウントの鍵を得る | gMSA にする、長いランダムなパスワードにする（[3.2.1節](#ch62-kerberos-protection-5050fba)）[[33]](#ch62-ref-33) | 鍵を得た手法の段による（Kerberoasting なら4769） |
| 2 サービス チケットを手元で偽造する | サービスの鍵で、任意のユーザーとグループを名乗るサービス チケットを作る | 防ぐ設定はない。サービスのアカウントのパスワードを変えると、偽造済みのチケットは使えなくなる | 残らない（DC の外、攻撃者の端末の中で行われる） |
| 3 偽造したチケットをサービスへ直接提示する | DC を通さずに、偽造したチケットでサービスへアクセスする | サービスのアカウントの権限を最小にする | DC には4769が残らない。接続先の4624（Kerberos）[[36]](#ch62-ref-36)と、DC の4769との突き合わせ。MDI：Suspicious Kerberos authentication (AP-REQ)[[7]](#ch62-ref-7) |

4769に対応する4768が見当たらないことは、TGT の有効期間のうちに別の DC で発行された場合や、ログの保存期間を過ぎた場合にも起こります。また、Silver Ticket（`T1558.002`）は KDC を経由せずに偽造したサービス チケット（`AP-REQ`）をメンバー サーバーへ直接提示するため、DC には `4769` が残らず、DC 上の MDI センサーが観測できる `Suspicious Kerberos authentication (AP-REQ)` もその DC 自身に着信した `AP-REQ` に限られます[[7]](#ch62-ref-7)。メンバー サーバー宛ての Silver Ticket で正常な流れと食い違う記録の有無を[図62-23](#figure-62-security-attacks-defense-tier-model-51)に示します。

<a id="figure-62-security-attacks-defense-tier-model-51" name="figure-62-security-attacks-defense-tier-model-51"></a>

![図62-23 Silver Ticket を見つける手掛かり：DC に要求のないチケットで、サーバーにログオンがある](../images/62-security-attacks-defense-tier-model-51.png)

**図62-23**　Silver Ticket を見つける手掛かり：DC に要求のないチケットで、サーバーにログオンがある

[図62-23](#figure-62-security-attacks-defense-tier-model-51)のとおり、正常な利用ではサーバーの Kerberos ログオン（`4624`）に先立って DC に `4768` と `4769` が残りますが、Silver Ticket では DC の `4769` が欠けたままサーバーの `4624` だけが残ります。Golden Ticket が「DC に `4768` がないのに `4769` がある」差を捉えるのに対し、Silver Ticket は「全 DC に一致する `4769` がないのにメンバー サーバーに Kerberos の `4624` がある」差を捉えます。ただし接続先の `4624` に対応する `4769` が見当たらない現象はチケット キャッシュの再利用や別 DC での発行でも起こるため、全 DC の `4769` をサービス チケット有効期間分さかのぼって照合し、送信元、アカウント、チケットの中身の不整合を重ねて判断します。

回復の対象は、侵害された鍵がどの主体のものかによって決まります。サービスの鍵、krbtgt、認証用 CA の秘密鍵、クラウドの署名鍵は、それぞれ別の信頼を支える資格情報であり、管理者パスワードの変更だけで一括して回復できるものではありません。さらに、秘密を取得できる変更権限が残っていれば、鍵の更新後も新しい秘密を取得される可能性があります。

krbtgt のリセットは、Golden Ticket への対処の中心になる一方、影響の大きな変更です。2回のリセットが必要な理由、待機間隔、既存セッションへの影響や RODC 専用 `krbtgt_<番号>` の扱いは[第66章 2.7.1節](66-post-compromise-forest-recovery.md#ch66-credential-rotation-37eabb1)で詳しく説明します[[27]](#ch62-ref-27)[[42]](#ch62-ref-42)。ここでは、回復計画の要点となる2回リセットの流れだけを[図62-24](#figure-62-security-attacks-defense-tier-model-14)に整理します。

<a id="figure-62-security-attacks-defense-tier-model-14" name="figure-62-security-attacks-defense-tier-model-14"></a>

![図62-24 krbtgt のパスワードを2回リセットする手順](../images/62-security-attacks-defense-tier-model-14.png)

**図62-24**　krbtgt のパスワードを2回リセットする手順

[図62-24](#figure-62-security-attacks-defense-tier-model-14)のとおり、krbtgt のパスワード履歴は2世代保持されるため、1回目のリセット後に、ユーザー チケットとサービス チケットの最長有効期間のうち長いほう（既定はどちらも10時間）を超える時間を待ってから2回目のリセットを行うことで古い鍵を履歴から押し出します。2回リセットの実行手順と確認方法は第66章 2.7節および同章第4部にまとめています。

鍵の回復と並んで必要なのが、その鍵を管理・取得できる環境の回復です。DC の OS、複製権限、管理経路、バックアップ、CA、GPO、同期基盤が再び信頼できる状態になって初めて、コントロール プレーンの回復を評価できます。この依存関係があるため、回復手順は事前に設計し、独立した環境で訓練しておく必要があります。[[26]](#ch62-ref-26)

実機で確かめる：[4.3.2 krbtgt と RODC 用の krbtgt_29876（PasswordLastSet とキー バージョン）](#ch62-screen-verify-53-04-a-section)、[4.14 Golden Ticket を先行する TGT 発行のないサービス チケット要求から見つける](#ch62-detect-golden-ticket)、[4.18 DCSync を非 DC 主体と想定外送信元からの複製要求から見つける](#ch62-detect-dcsync)

<a id="ch62-ntlm-protection" name="ch62-ntlm-protection"></a>
### 3.3 強制認証（coerced authentication）と NTLM リレー

前提：[2.1 侵害が広がる経路と攻撃の現状](#ch62-incident-spread)、[2.2 守る対象と攻撃経路の全体像](#ch62-control-plane-scope)

NTLM リレーは、被害側のコンピューターやユーザーが攻撃者の用意した中継先へ認証を行うことで初めて成立します。攻撃者は受動的に認証を待つだけでなく、正規のリモート プロシージャ コール（RPC）機能を悪用して DC やサーバーから強制的に発信認証を起こさせる「強制認証（coerced authentication）」と NTLM リレーを組み合わせます[[59]](#ch62-ref-59)[[60]](#ch62-ref-60)。強制認証で DC の認証を引き出し、NTLM リレーで別の受信サービスへ通し、その受信サービスが AD CS の Web 登録であれば DC の名義の証明書まで得られます。この3つは一続きの経路として使われることが多く、防御の表も段をつなげて読む必要があります。

<a id="ch62-ntlm-coercion" name="ch62-ntlm-coercion"></a>

#### 3.3.1 強制認証（coerced authentication）の仕組みと代表例

強制認証は、ATT&CK の資格情報へのアクセス（TA0006）の T1187（Forced Authentication）に当たります[[73]](#ch62-ref-73)。攻撃者がドメインの一般ユーザーの資格情報を得た後（[3.1.1節](#ch62-credential-protection-6038b3b)）に使う技法で、引き出した認証は NTLM リレー（[3.3.2節](#ch62-ntlm-relay-protocols)）か、非制約委任のホストで TGT を得る経路（[3.4.2節](#ch62-delegation-and-policy-c832a20)）へ渡されます。

強制認証の目的は、攻撃者が自分では持たない強い主体、特に DC のコンピューター アカウントの認証を、攻撃者が指定したホストへ向けさせることです。前提は、認証済みの一般ユーザーであることと、対象ホストの RPC インターフェイスへ到達できることだけです。攻撃者は対象ホスト（特に DC）の特定の RPC インターフェイスを呼び出し、攻撃者が指定した Universal Naming Convention（UNC）パスやホスト名を渡します[[59]](#ch62-ref-59)[[60]](#ch62-ref-60)。対象ホストはそのパスへアクセスしようとして、`SYSTEM`（コンピューター アカウント）で発信認証を行います[[59]](#ch62-ref-59)[[60]](#ch62-ref-60)。代表的な2つの経路は次のとおりです。

- **MS-EFSR（Encrypting File System Remote Protocol、EFSRPC）**：暗号化ファイル システムのリモート操作 API（`EfsRpcOpenFileRaw` など）に対し、攻撃者のホストを指すパスを渡すことで、対象 DC やサーバーから攻撃者ホストへ SMB などの認証を発生させます[[59]](#ch62-ref-59)[[93]](#ch62-ref-93)。Microsoft は KB5005413 で EFSRPC を使う強制認証を古典的な NTLM リレー攻撃として位置付けたうえで、認証を受け取る側の保護（EPA・署名）と NTLM の制限を中核対策としています[[59]](#ch62-ref-59)。
- **MS-RPRN（Print System Remote Protocol）— Print Spooler**：認証済みユーザーが DC 上で稼働する Print Spooler サービスへリモート接続し、印刷ジョブの更新通知先として攻撃者のホストを指定することで、`SYSTEM` 権限で動く Print Spooler から DC のコンピューター アカウントによる発信認証を引き出します[[60]](#ch62-ref-60)。この認証を非制約委任のホストへ向ければ DC の TGT が露出し、NTLM リレーの中継先へ向ければ権限昇格の起点になります[[60]](#ch62-ref-60)。

攻撃者は、引き出した認証が先の段で使えるように、対象、呼び出し先、向け先を選びます。対象に DC を選ぶのは、DC のコンピューター アカウントが DC としての強い権限を持ち、その名義で証明書を得たり（[3.3.3節](#ch62-ntlm-adcs-esc8)）認証を中継したりできれば、そのままドメインのコントロール プレーンに届くためです。呼び出し先には、塞がれていないインターフェイスを選びます。Print Spooler を止めた DC に対しては、EFSRPC や分散ファイル システム（DFS）のプロトコルなど、別の RPC インターフェイスを使います。強制認証に使える RPC インターフェイスは Print Spooler に限らないため、1つのインターフェイスを塞いでも経路は残ります[[59]](#ch62-ref-59)[[81]](#ch62-ref-81)。向け先は、名前でなく IP アドレスで渡されることがあります。Windows は既定で、ホスト名が IP アドレスの相手には Kerberos 認証を試みず、NTLM などのほかの認証に切り替えるため[[40]](#ch62-ref-40)、中継できる NTLM の認証を引き出しやすくなります。呼び出しそのものは認証済みユーザーの正規の RPC 要求として届き、数回で足りるため、認証失敗の多発のような量の痕跡も残しません。

DC に印刷機能は不要であるため、MDI の評価や OSConfig ベースラインは、DC と AD の管理端末で **Print Spooler サービスを無効化する**ことを勧めています[[60]](#ch62-ref-60)（Security Compliance Toolkit［SCT］のベースラインや Windows Server のサービス無効化指針との比較と判断基準は[第63章 2.6.4節](63-ad-hardening.md#ch63-dc-spooler)）。ただし、上のとおり呼び出し先のインターフェイスは Print Spooler に限らないため、発信元を塞ぐ対策と、次項以降の「受信サービス側で NTLM リレーを拒否する対策」は、両方を進める必要があります[[59]](#ch62-ref-59)。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 呼び出せる入口を探す | DC やサーバーで、強制認証に使える RPC インターフェイス（Print Spooler、EFSRPC など）が動いているかを調べる | DC と AD 管理システムの Print Spooler を GPO で無効にする。MDI のセキュリティ評価（Disable Print spooler service on domain controllers）で残りを見つける[[60]](#ch62-ref-60) | 残らないことが多い（通常の RPC の接続と区別できない） |
| 2 発信認証を起こさせる | RPC の呼び出しに、攻撃者のホストを指す UNC パスや IP アドレスを渡す | 到達できる RPC インターフェイスを減らす。この段だけでは塞ぎ切れないため、段3と 3.3.2節の受信側の保護を前提にする[[59]](#ch62-ref-59) | MDI：`Suspected PetitPotam coercion attack`（EFSRPC）[[7]](#ch62-ref-7)、classic 形式の `Suspected DFSCoerce attack using Distributed File System Protocol`（`2426`）[[81]](#ch62-ref-81)、細工した DNS 名で被害側に認証を起こさせる試みを示す `Malicious Kerberos activity and CVE-2025-33073 exploitation attempt`（`xdr_SuspectedKerberosReflection`）。DC のセキュリティ ログには、呼び出しを直接示すイベントは乏しい |
| 3 DC の認証を受け取って次へ渡す | DC のコンピューター アカウントの認証を攻撃者のホストで受け、中継（3.3.2節）か、非制約委任のホストでの TGT の取得（3.4.2節）へ回す | DC の送信 NTLM を `Network security: Restrict NTLM: Outgoing NTLM traffic to remote servers` で監査して行き先を把握し、許す相手を限る[[8]](#ch62-ref-8)。非制約委任をなくす | 受け取るのは攻撃者のホスト（DC の外）で、そこには記録が残らない。DC で送信 NTLM の監査を有効にしていれば、NTLM の Operational ログに DC から想定外の宛先への NTLM 認証が残る[[8]](#ch62-ref-8) |

EFSRPC や Print Spooler の呼び出しは正規の管理や印刷でも起こり、DC からの送信の NTLM も古い機器との通信で起こるため、どれか1つの記録だけでは攻撃と断定できません。DC の認証が一般の端末の IP アドレスへ向かったことと、その直後に同じコンピューター アカウントの名義の NTLM ログオンが別のサーバーに現れたこと（3.3.2節の段2）を、時刻でつなげて判断します。

実機で確かめる：[4.16 強制認証（coerced authentication）と NTLM リレーを DC アカウントの非 DC 発信 NTLM ログオンから見つける](#ch62-detect-coercion-ntlm)

<a id="ch62-ntlm-relay-protocols" name="ch62-ntlm-relay-protocols"></a>

#### 3.3.2 NTLM リレーの成立条件とプロトコル別の保護

NTLM リレーは、ATT&CK の資格情報へのアクセス（TA0006）の T1557.001（中間者の技術のうち、名前解決の偽装と SMB のリレー）に当たります[[73]](#ch62-ref-73)。強制認証（[3.3.1節](#ch62-ntlm-coercion)）や名前解決の偽装で引き出した認証を使い、成功すると、AD の属性の書き換え（[3.4.2節](#ch62-delegation-and-policy-c832a20)、[3.6.1節](#ch62-hybrid-identity-protection-76ad24c)）、AD CS からの証明書の取得（[3.3.3節](#ch62-ntlm-adcs-esc8)）、サーバーへの接続による横展開（TA0008）へつながります。

NTLM リレーでは、ある場所で発生した認証交換が、保護の不足する別の受信サービスへ中継されます。攻撃者が得たいのは、被害側の主体の名義で受信サービスに認証されたセッションで、被害側の秘密そのものは得ません。取得した秘密を後から再利用する Pass-the-Hash（[3.1.2節](#ch62-credential-protection-4453b22)）とは、悪用する段階が異なります。前提は、被害側の NTLM 認証を手元へ向けさせられることと、結び付きを検証しない受信サービスに到達できることです。リレーの問題は、正規の主体が認証に応じていても、その交換が意図した相手や接続へ結合されているとは限らないことにあります。NTLM のメッセージ自体は特定の接続へ結び付かないため、受信側で拡張保護や署名による結合検証が必要です（[第32章 3.3節](32-ntlm-authentication.md#ch32-relay-epa)）[[15]](#ch62-ref-15)[[16]](#ch62-ref-16)[[19]](#ch62-ref-19)。

攻撃者は、中継先と被害側の名義の組合せを選びます。中継先には、結び付きを検証しない受信サービスを選びます。SMB 署名を要求しないメンバー サーバー、署名を要求しない LDAP、CBT を要求しない TLS 上の LDAP、EPA を要求しない HTTP のエンドポイントが、その候補です。SMB で受け取った認証を LDAP や HTTP へ中継することもできるため、あるサーバーの SMB 署名を強制しても、別の LDAP や HTTP のエンドポイントは守られません。被害側の名義には、中継先で強い権限を持つ主体を選びます。DC のコンピューター アカウントの認証を AD CS の Web 登録へ通す組合せ（3.3.3節）が、その代表です。中継で得たセッションは一回限りなので、攻撃者はセッションが終わった後も効果が残る操作を選びます。委任の属性の書き換え、鍵の登録、証明書の要求がそれに当たり、どれも後から攻撃者自身の資格情報で使えます。

NTLM リレーを成立させるには、被害側に認証を発生させる活動（強制認証や名前解決の偽装）が先に必要です。防御では不要なサービス、名前解決経路、認証要求先を減らすとともに、受信サービスごとに必要な保護を強制します。正規の業務機能が使われる場合もあるため、呼び出し元の修正だけでなく、どこへ接続できるかと、接続先が認証をどう保護するかを一組として評価する必要があります。接続先の保護が弱ければ、呼び出し元だけを直しても中継される経路が残るためです。DC の認証を引き出して別のサーバーへそのまま中継する強制認証と NTLM リレーの仕組みを[図62-25](#figure-62-security-attacks-defense-tier-model-58)に示します。

<a id="figure-62-security-attacks-defense-tier-model-58" name="figure-62-security-attacks-defense-tier-model-58"></a>

![図62-25 強制認証と NTLM リレーとはどういう攻撃か](../images/62-security-attacks-defense-tier-model-58.png)

**図62-25**　強制認証と NTLM リレーとはどういう攻撃か

[図62-25](#figure-62-security-attacks-defense-tier-model-58)のとおり、正常な認証では DC のコンピューター アカウントは DC 自身の IP アドレスから相手サーバーへ直接認証します。強制認証と NTLM リレーでは、攻撃者が DC の NTLM 認証を自分の端末へ向けさせて別のサーバーへ中継するため、秘密を盗まなくても DC の名義でセッションを得られます。受信側に署名やチャネル バインディングがないと受け入れられる一方、受信サーバーの記録には DC 以外の IP アドレスから届いた DC 名義の NTLM ログオンという出どころの食い違いが残ります。

認証の発生から中継、受信サービスでの確認までの流れを[図62-26](#figure-62-security-attacks-defense-tier-model-08)に示します。

<a id="figure-62-security-attacks-defense-tier-model-08" name="figure-62-security-attacks-defense-tier-model-08"></a>

![図62-26 NTLM リレーで認証交換が中継される流れ](../images/62-security-attacks-defense-tier-model-08.png)

**図62-26**　NTLM リレーで認証交換が中継される流れ

[図62-26](#figure-62-security-attacks-defense-tier-model-08)にまとめた流れでは、NTLM リレーでクライアントの認証交換を受け取った中継者が、その交換を別の受信サービスへそのまま転送します。受信サービス側で署名、CBT、EPA などによって認証交換と接続の結び付きを検証していれば中継を防げますが、検証がなければ認証が成立します。結び付きを検証する仕組みはプロトコルと受信サービスごとに異なります。

受信先ごとに検討する保護と、取り違えやすい点は次のとおりです。EPA は、Windows の統合認証を TLS のチャネルや接続先の SPN に結び付け、認証の中継を防ぐ保護です[[47]](#ch62-ref-47)。

- **SMB**：署名の要求、必要に応じた暗号化、Kerberos、接続先名の設計が対策です。あるサーバーの SMB 署名を強制しても、別の LDAP／HTTP 接続先の保護にはなりません。
- **LDAP の非 TLS Simple Authentication and Security Layer（SASL）**：LDAP 署名と、必要に応じた暗号化（sealing）が対策です。署名は完全性の保護であり、機密性とは別です。
- **TLS 上の SASL LDAP**：TLS と CBT のポリシーと、クライアントの対応を検討します。TLS を使うだけでは、認証が別のセッションへ中継されることを防げません。
- **証明書登録の IIS エンドポイント**：対応する EPA、NTLM の扱い、不要な登録エンドポイントの除去を検討します。HTTPS を有効にしても、すべての登録経路が安全になるわけではありません。
- **証明書登録の RPC エンドポイント**：必要な RPC の認証・機密性の要求を検討します。Web の EPA だけで、RPC 側の設定まで保護したことにはなりません。

LDAP の署名と CBT の既定値は、AD の展開方法で変わります。Windows Server 2025 の新規 AD 展開では LDAP 署名が必須で CBT は `When supported` になるのに対し、Windows Server 2022 以前では署名は任意で CBT は `Never` です。インプレース アップグレードでは既存の署名ポリシーが保持され、署名ポリシーが未構成だった場合は Windows Server 2025 が署名を必須に設定します。そのため、同じ Windows Server 2025 の DC でも、新規展開かアップグレード（およびアップグレード前のポリシー有無）かで前提が異なります[[15]](#ch62-ref-15)[[16]](#ch62-ref-16)。

CBT の `When supported` が保護するのは、CBT に対応するクライアントの接続だけで、対応しない接続も受け付けます。`Always` では、対応しない接続を拒否します。CBT は TLS の上で行う [SASL](../GLOSSARY.md#term-sasl) の認証に適用され、TLS 上のシンプルバインド（simple bind）はこの仕組みの対象外です。

署名が守るのは通信の完全性であり、内容を秘匿する暗号化とは別の保護層です（[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)）。

SMB 署名にも OS と通信方向による違いがあります。Microsoft の説明では、Windows 11 24H2 の Enterprise／Pro／Education は送信と受信の両方で署名を要求し、Windows Server 2025 は送信だけを要求します。[[18]](#ch62-ref-18) 一方、DC は役割として接続を受ける側の SMB 署名を既定で要求します。SMB 2以降では `EnableSecuritySignature` は無視され、署名の要否は `RequireSecuritySignature` だけで決まり、送信側と受信側のどちらか一方が要求すれば署名が行われます（両方とも要求しないときだけ署名なしになります）。[[17]](#ch62-ref-17) したがって、受信側の署名を要求しないメンバー サーバーには、署名を要求しない古いクライアントから署名なしで接続できる余地が残ります。実効値は OS のバージョン、役割、GPO で変わるためホストごとに確かめます（[4.4.1節](#ch62-screen-verify-53-05-a-section)）。

強化後に接続できなくなったときは、相手がどの保護に対応していないかが移行の課題になります。署名や CBT を無効にすれば接続が戻る場合でも、それは保護を弱めた回避策であり、安全な構成への移行完了ではありません。対応しないクライアントは、保護を満たさないまま残る限り弱い経路になるので、更新・置換を進めます。例外が必要なら、例外が恒久化して弱い経路が残り続けないよう、対象を限定し、監視と回収の計画を持たせます。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 被害側の NTLM 認証を引き出す | 強制認証（3.3.1節）や、LAN の名前解決への偽の応答で、被害側に攻撃者のホストへ認証させる | 強制認証の入口を減らす（3.3.1節）。不要な名前解決の経路（Link-Local Multicast Name Resolution（LLMNR）、NetBIOS 名前解決）を止める[[73]](#ch62-ref-73) | 名前解決の偽装は LAN の中で完結し、DC には残らない。強制認証の記録は 3.3.1節の表のとおり |
| 2 受信サービスへ中継して認証を通す | 受け取った NTLM のメッセージを、結び付きを検証しない受信サービス（SMB、LDAP、HTTP）へそのまま転送する | SMB 署名の要求、LDAP 署名と CBT の `Always`、IIS の EPA の `Required`、`Restrict NTLM` による NTLM の制限[[15]](#ch62-ref-15)[[16]](#ch62-ref-16)[[17]](#ch62-ref-17)[[18]](#ch62-ref-18)[[47]](#ch62-ref-47)[[59]](#ch62-ref-59) | 受信サーバーの 4624（`AuthenticationPackageName` が `NTLM`、`LogonType` が `3`）[[36]](#ch62-ref-36)。受信サーバーが DC に依頼した検証の 4776[[37]](#ch62-ref-37) と、DC の NTLM 監査（`8001`〜`8004`）[[8]](#ch62-ref-8)。MDI：`Suspicious NTLM authentication`[[7]](#ch62-ref-7) |
| 3 被害側の名義で操作する | 中継で得たセッションで、AD の属性を書き換える、証明書を要求する、ファイル共有を操作する | 被害側の名義（特にコンピューター アカウント）が変更できる範囲を限る（3.4.1節） | 属性の変更は 5136（対象の SACL が必要）[[12]](#ch62-ref-12)、証明書は CA の 4886・4887（3.3.3節）。MDI の RBCD の属性の変更（3.4.2節）、Shadow Credentials（3.6.1節）、ESC8（3.3.3節）のアラート |

NTLM の 4624 と 4776 は、IP アドレスで指定した接続や古い機器との通信でも通常どおり記録されるため、NTLM であることだけでは証拠になりません。手掛かりになるのは、コンピューター アカウントの名義のログオンが、そのコンピューター自身の IP アドレス以外から届いていることです。被害側の主体と `IpAddress` の食い違いを、3.3.1節の段3と時刻でつなげて確かめます。

実機で確かめる：[4.4.1 DC・メンバー サーバー・クライアントの SMB 署名の設定](#ch62-screen-verify-53-05-a-section)、[4.4.2 Get-SmbConnection で個々の SMB 接続の署名・方言を確認する](#ch62-observe-smb-signing-conn)、[4.16 強制認証（coerced authentication）と NTLM リレーを DC アカウントの非 DC 発信 NTLM ログオンから見つける](#ch62-detect-coercion-ntlm)

<a id="ch62-ntlm-adcs-esc8" name="ch62-ntlm-adcs-esc8"></a>

#### 3.3.3 AD CS Web 登録（ESC8）への NTLM リレーと対策・検知

AD CS の Web 登録へのリレーは、ATT&CK の資格情報へのアクセス（TA0006）の T1649（Steal or Forge Authentication Certificates）に当たります[[21]](#ch62-ref-21)。この経路は強制認証（3.3.1節）と NTLM リレー（3.3.2節）の後に来ます。得た証明書で DC として TGT を得れば、攻撃者は DCSync（[3.5.1節](#ch62-replication-and-pki-d354d55)）へ進めます。

強制認証と NTLM リレーの組み合わせで最も影響が大きい経路の1つが、AD CS の HTTP ベース登録エンドポイントへ DC のコンピューター アカウント認証を中継する攻撃（一般に **ESC8** と呼ばれます）です[[59]](#ch62-ref-59)。対象となるのは、AD CS サーバー上でインターネット インフォメーション サービス（IIS）として公開される次の2つの役割サービスです[[59]](#ch62-ref-59)。

- **Certificate Authority Web Enrollment**（`/certsrv`）
- **Certificate Enrollment Web Service（CES）**

これらのエンドポイントが HTTP のまま公開されている場合や、HTTPS でも認証の拡張保護（EPA）が必須になっていない場合、リレー攻撃が成立します[[59]](#ch62-ref-59)。攻撃者は強制認証で DC から引き出した NTLM 認証を IIS へ中継し、DC 自身のコンピューター アカウント名義で証明書（Domain Controller テンプレートなど）を発行させます[[59]](#ch62-ref-59)。取得した証明書で Kerberos の公開鍵による初期認証（[PKINIT](../GLOSSARY.md#term-pkinit)）を行えば DC としての TGT を得られ、そのまま DCSync へ進んでドメイン全体を掌握できます。この強制認証から ESC8 を経由してコントロール プレーンに至る5段階の経路と遮断点を、[図62-27](#figure-62-security-attacks-defense-tier-model-29)に示します。

<a id="figure-62-security-attacks-defense-tier-model-29" name="figure-62-security-attacks-defense-tier-model-29"></a>

![図62-27 強制認証から AD CS Web 登録（ESC8）を経由してコントロール プレーンに至る経路と遮断点](../images/62-security-attacks-defense-tier-model-29.png)

**図62-27**　強制認証から AD CS Web 登録（ESC8）を経由してコントロール プレーンに至る経路と遮断点

[図62-27](#figure-62-security-attacks-defense-tier-model-29)の上段では、「1 強制認証の呼び出し」から「2 DC が NTLM 認証を発信」「3 HTTP の Web 登録へ中継」「4 証明書の発行」を経て「5 PKINIT で TGT を取得（DCSync へ到達）」へ至る連鎖を示しています。下段の「遮断点」の3枠が対応するとおり、手順 1〜2 の発信側では Print Spooler の無効化、手順 3 の受信側では Require SSL と EPA Required の必須化、手順 2〜3 のプロトコル層では NTLM 認証の制限・無効化によってそれぞれ経路を断ち切れます。

攻撃者がこの経路を選ぶ理由は、エンドポイント、名義、得るものの3点にあります。エンドポイントに HTTP の登録を選ぶのは、Web 登録が IIS の Windows 統合認証で NTLM を受け付け、EPA が必須でなければ認証と接続の結び付きを検証しないためです[[47]](#ch62-ref-47)[[59]](#ch62-ref-59)。RPC の登録エンドポイントでも、機密性の要求が欠けていれば同じ形の中継が成り立ち、Defender for Identity はこれを ESC11 として別のアラートで検知します[[7]](#ch62-ref-7)。名義に DC を選ぶのは、DC 用のテンプレートの証明書が DC そのものとしての認証に使えるためです。得るものがパスワードでなく証明書であることも、攻撃者に有利に働きます。証明書は有効期間が残る限り、DC のコンピューター アカウントのパスワードが変わっても認証に使え（[3.5.4節](#ch62-replication-and-pki-ecf826c)）[[21]](#ch62-ref-21)、PKINIT による認証はスマート カードによる正規の認証と同じ形で DC に届きます。

Microsoft の一次ガイダンス（KB5005413）が示す対策は、**主たる緩和策（EPA の必須化と HTTP の無効化）**と、**追加の緩和策（NTLM 自体の制限）**の二段構えです[[59]](#ch62-ref-59)。

1. **IIS で EPA を Required に設定する**：Certificate Authority Web Enrollment と Certificate Enrollment Web Service の双方で、Windows 認証の Extended Protection を **Required** に構成します[[59]](#ch62-ref-59)。CES を使用している場合は、`%windir%\systemdata\CES\<CA Name>_CES_Kerberos\web.config` にも `<extendedProtectionPolicy policyEnforcement="Always" />` を追加します[[59]](#ch62-ref-59)。
2. **Require SSL を有効にして HTTP を無効化する**：SSL 設定で **Require SSL** を有効にし、HTTPS 接続のみを受け付けるようにしたうえで、`iisreset /restart` で IIS を再起動して設定を反映します[[59]](#ch62-ref-59)。そもそも Web 登録が不要であれば、役割サービス自体を削除します。
3. **NTLM 認証を制限・無効化する（追加の緩和策）**：KB5005413 は、優先度の高い順に次の3段階を示しています[[59]](#ch62-ref-59)。①DC 側で `Network security: Restrict NTLM: NTLM authentication in this domain` を設定し、ドメイン全体の NTLM を制限する。②AD CS サーバー向け GPO で `Network security: Restrict NTLM: Incoming NTLM traffic` を `Deny All Accounts` または `Deny All domain accounts` に設定する。③AD CS の IIS で Windows 認証プロバイダーを `Negotiate:Kerberos` のみに限定し、`iisreset /restart` を実行する。

受信側の保護の層は[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)、NTLM の中継と EPA の仕組みは[第32章 3.3節](32-ntlm-authentication.md#ch32-relay-epa)、発行の条件を決めるテンプレートの構造は[第57章 2.2節](57-certificate-services.md#ch57-certificate-templates)で扱っています。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 DC の認証を Web 登録へ中継する | 強制認証で引き出した DC のコンピューター アカウントの NTLM 認証を、`/certsrv` や CES へ中継する | DC と管理サーバーの Print Spooler を無効にする[[60]](#ch62-ref-60)。EPA を `Required`、Require SSL、NTLM の制限（KB5005413）[[59]](#ch62-ref-59) | CA サーバーの IIS ログ（Web 登録の `/certsrv` への予期しない接続元）。CA サーバーの 4624 で、DC のコンピューター アカウントの NTLM ログオンが DC 以外の IP アドレスから届く[[36]](#ch62-ref-36)。MDI：`Suspected PetitPotam coercion attack`[[7]](#ch62-ref-7) |
| 2 DC の名義で証明書を発行させる | DC 用のテンプレートで証明書を要求し、発行を受ける | 不要な Web 登録の役割サービスを削除する[[59]](#ch62-ref-59) | CA の 4886（要求）と 4887（発行）で、要求者が DC のコンピューター アカウントの Web 登録経由のもの（[4.6.2節](#ch62-observe-ca-audit-4886-4887)）。MDI：`Suspicious Active Directory Certificate Services (AD CS) machine certificate issuance abuse (ESC8)`[[7]](#ch62-ref-7)、classic 形式の `Suspicious Domain Controller certificate request (ESC8)`（`2432`。AD CS サーバーのセンサーが必要）[[81]](#ch62-ref-81) |
| 3 証明書で DC として TGT を得る | 証明書で PKINIT を行い、DC のコンピューター アカウントの TGT を得る | 正しく発行された DC の証明書は強いマッピング（3.5.4節）でも対応付けに成功するため、この段では止まらない。発行を確かめたら証明書を失効させる | DC の 4768 で、`PreAuthType` が公開鍵による事前認証の値（`15` や `16`）になり、`CertIssuerName` などの証明書の情報が入る[[79]](#ch62-ref-79)。MDI：`Suspicious Kerberos PKINIT authentication (AS-REQ)`[[7]](#ch62-ref-7) |
| 4 DC の権限で複製を要求する | 得た TGT で DCSync（3.5.1節）を行う | 3.5.1節の表のとおり | 4662（ドメインのルートの SACL が必要）[[11]](#ch62-ref-11)。MDI：`DCSync attack (replication of directory services)`[[7]](#ch62-ref-7) |

4886 と 4887 は、DC のコンピューター アカウントの証明書の更新でも記録されるため、DC の名義の要求であることだけでは証拠になりません。正常な流れでは、DC は RPC／Distributed Component Object Model（DCOM）の自動登録で、自身の証明書を更新します。差は、この DC のコンピューター アカウントが、HTTP／IIS の Web 登録（`/certsrv`）経由で証明書を要求・取得し、CA サーバーの 4624 に DC 以外の IP アドレスからの NTLM ログオンが残る点にあります。あわせて、IIS ログの接続元、CA サーバーの 4624 の `IpAddress`、後続の PKINIT 4768、および Defender for Identity の強制認証と ESC8 のアラート（`xdr_SuspiciousAdcsEsc8MachineCertificateIssuanceAbuse`・Classic `2432`）を時刻で突き合わせ、不正発行が確認された証明書は、直ちに失効させる必要があります[[7]](#ch62-ref-7)[[81]](#ch62-ref-81)。

実機で確かめる：[4.4.1 DC・メンバー サーバー・クライアントの SMB 署名の設定](#ch62-screen-verify-53-05-a-section)、[4.4.2 Get-SmbConnection で個々の SMB 接続の署名・方言を確認する](#ch62-observe-smb-signing-conn)、[4.6.2 CA の Certification Services 監査設定とイベント 4886・4887 を確認する](#ch62-observe-ca-audit-4886-4887)、[4.16 強制認証（coerced authentication）と NTLM リレーを DC アカウントの非 DC 発信 NTLM ログオンから見つける](#ch62-detect-coercion-ntlm)

<a id="ch62-delegation-and-policy" name="ch62-delegation-and-policy"></a>

### 3.4 ACL、GPO、グループ、委任の濫用

前提：[2.2 守る対象と攻撃経路の全体像](#ch62-control-plane-scope)、[2.3 検知を支える収集、イベント、相関](#ch62-detection-and-correlation)

[3.1節](#ch62-credential-protection)〜[3.3節](#ch62-ntlm-protection)の技法は、攻撃者が資格情報や認証の交換を手に入れて使うものでした。ACL、GPO、委任の濫用で経路になるのは、主体に与えられた変更権限の組合せです。

<a id="ch62-delegation-and-policy-38f3c5f" name="ch62-delegation-and-policy-38f3c5f"></a>

#### 3.4.1 特権グループの外にある変更権限

変更権限の濫用は、本章の流れでは権限昇格（TA0004）と永続化（TA0003）の手段として使われます。技術の番号は T1098（Account Manipulation）で、グループへの追加はその T1098.007（Additional Local or Domain Groups）、GPO の変更は T1484.001（Group Policy Modification）です[[73]](#ch62-ref-73)。3.1節〜3.3節の技法で何らかのアカウントを得た後に使われ、成功すると、コントロール プレーンの権限、複製の権利（[3.5.1節](#ch62-replication-and-pki-d354d55)）、委任の書き換え（[3.4.2節](#ch62-delegation-and-policy-c832a20)）、鍵の登録（[3.6.1節](#ch62-hybrid-identity-protection-76ad24c)）へつながります。

あるアカウントが特権グループに属していなくても、他の主体の権利を変更できれば、より強い権限へ進む経路を持つ場合があります。攻撃者が得たいのは、その経路の先にある特権です。特権グループのメンバー変更、対象のパスワードリセット、Owner や DACL の変更、DC へ適用される GPO の編集、上位の管理端末へのアプリケーション配布などが、その例です。グループ名の一覧からは見えにくいこれらの権利も、特権分析の対象になります。[[4]](#ch62-ref-4)[[29]](#ch62-ref-29)

この分析では、直接の権利から先へどの権利が伝わるかをたどります。たとえば、限定した OU への委任であっても、その OU へコントロール プレーンのアカウントや端末を移すと、委任の影響範囲が変わる場合があります。Owner や継承、GPO のリンクと編集権、SYSVOL へのアクセスは、それぞれ権限の伝わり方を左右する要素です。さらに、[AdminSDHolder](../GLOSSARY.md#term-adminsdholder) と SDProp は保護されたアカウントの ACL を定期的に上書きします（[第38章 2.8節](38-security-descriptors-acls.md#ch38-adminsdholder)）。そのため、個別のアカウントの ACL だけを直しても、元に戻る場合があります。特権グループ外の変更権限がコントロール プレーンへつながる連鎖と、AdminSDHolder による上書きの関係を[図62-28](#figure-62-security-attacks-defense-tier-model-30)に示します。

<a id="figure-62-security-attacks-defense-tier-model-30" name="figure-62-security-attacks-defense-tier-model-30"></a>

![図62-28 特権グループ外の変更権限の連鎖と AdminSDHolder による ACL 上書き](../images/62-security-attacks-defense-tier-model-30.png)

**図62-28**　特権グループ外の変更権限の連鎖と AdminSDHolder による ACL 上書き

[図62-28](#figure-62-security-attacks-defense-tier-model-30)の左列は「特権グループ外からの昇格連鎖」で、特権グループのメンバーではない一般アカウントであっても、`WriteDacl`・`WriteOwner`・パスワードリセット・GPO 編集・OU 移動といった変更権限を持つと、対象オブジェクトや適用先ホストの制御を通じてコントロール プレーン（Tier 0）へ到達し得る流れを示しています。右列は「保護対象アカウントと SDProp」で、[PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)の SDProp が既定60分ごとに `AdminSDHolder` のテンプレート ACL で保護対象アカウントの個別 ACL を上書きするため、テンプレート側に過剰な [ACE](../GLOSSARY.md#term-ace) が残っていれば再付与される構造を表しています。

攻撃者は、目立つ変更を避けて同じ結果を得られる権利を選びます。特権グループの所属そのものより、所属を変えられる権利、パスワードのリセット、DACL や Owner の変更権を使います。これらの権利はグループの一覧に出ないので、棚卸しで見落とされやすいからです[[4]](#ch62-ref-4)[[29]](#ch62-ref-29)。権利の連鎖は、防御側が使うのと同じグラフの分析（[2.5.1節](#ch62-assessment-tools-bloodhound)）でたどれるので、攻撃者は特権まで最も短い経路を選びます。記録の条件の違いも選択に影響します。グループのメンバー変更はグループの管理の監査で 4728 などとして残りますが、ACL の変更が 5136 として残るのは、Directory Service Changes の監査と対象の SACL がそろうときだけです[[12]](#ch62-ref-12)。そのため攻撃者は、所属の変更より ACE の追加を選ぶことがあります。所属を変える場合も、用が済めば外し、ある時点の棚卸しに映らないようにします。保護されたアカウントを長く制御したい場合は、AdminSDHolder 自体の ACL に ACE を足します。SDProp がその ACE を保護されたアカウントへ広げるため、防御側が個別の ACL を直しても元へ戻ります。

GPO の変更権限が重要なのは、変更された設定が適用先で動く処理に影響するためです。ただし、その影響は適用対象と処理の条件に依存します。リンク、フィルター、継承、端末側の処理、AD 側と SYSVOL 側の整合によって、変更が届く対象と時点が変わります。[[31]](#ch62-ref-31) GPO を変える攻撃者は、DC や管理サーバーへ適用される GPO を選びます。SYSVOL 側のファイルの変更は AD のオブジェクトの変更ではないので、5136 には記録されません。

アクセス許可と GPO の詳しい機構は[第38章 2.4節](38-security-descriptors-acls.md#ch38-ace-evaluation)、[第39章 2.6節](39-permissions.md#ch39-ad-permissions)、[第42章 2.2節](42-core-group-policy.md#ch42-gpo-selection)、[第41章 2.3節](41-administrative-delegation.md#ch41-task-rights)にあります。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 変更できる権利の連鎖を探す | LDAP でグループ、ACL、Owner、GPO のリンクを読み、特権へ届く権利の連鎖を探す | 防御側も同じグラフを定期的に描き、連鎖を断つ（2.5.1節）。不要な委任と Owner を整理する[[4]](#ch62-ref-4)[[29]](#ch62-ref-29) | 読み取りは通常の LDAP の検索と区別しにくく、多くは残らない。MDI の LDAP の探索のアラート（[4.9節](#ch62-detect-recon)） |
| 2 グループの所属を変える | 自分や配下のアカウントを特権グループへ追加し、用が済めば外す | 特権グループの変更権をコントロール プレーンの管理者に限る。所属を定期的に確かめる[[4]](#ch62-ref-4) | 4728（グローバル）、4732（ドメイン ローカル）、4756（ユニバーサル）（[4.5.1節](#ch62-screen-verify-53-07-a-section)）。外したときは 4729、4733、4757[[80]](#ch62-ref-80)。MDI：classic 形式の `Suspicious additions to sensitive groups`（`2024`。学習期間は DC ごとに4週間）[[81]](#ch62-ref-81)[[69]](#ch62-ref-69) |
| 3 対象のパスワード・ACL・Owner を変える | 対象のパスワードをリセットする、DACL に ACE を足す、Owner を変える。AdminSDHolder の ACL に ACE を足す | 委任の範囲を OU と属性で限る。AdminSDHolder の ACL を定期的に確かめる | パスワードのリセットは 4724[[80]](#ch62-ref-80)。DACL と Owner の変更は 5136（`nTSecurityDescriptor`。Directory Service Changes の監査と対象の SACL が必要）[[12]](#ch62-ref-12)（[4.5.2節](#ch62-screen-verify-53-08-a-section)）。MDI：`Suspicious addition of ACL on-premises`[[7]](#ch62-ref-7) |
| 4 GPO を書き換えて適用先で処理を動かす | DC や管理サーバーへ適用される GPO の設定やスクリプトを変える | GPO の編集権とリンク権を、適用先と同じ階層の管理者に限る。SYSVOL のアクセス権を確かめる[[4]](#ch62-ref-4)[[29]](#ch62-ref-29) | GPO のオブジェクトの変更は 5136（SACL が必要）[[12]](#ch62-ref-12)。SYSVOL のファイルの変更は 5136 にならず、ファイルの監査（4663。フォルダーの SACL が必要）が別に要る |

これらのイベントは、委任された担当者の正規の管理作業でも同じ形で記録されるため、イベントの有無だけでは証拠になりません。変更者が委任された担当か、承認された変更か、変更の直後に変更者が新しい権利を使ったかを結び付けて判断します。

実機で確かめる：[4.5.1 グループの種類ごとの追加のイベント（4728・4732・4756）](#ch62-screen-verify-53-07-a-section)、[4.5.2 Directory Service Changes の監査と OU の SACL](#ch62-screen-verify-53-08-a-section)、[4.15 特権グループ変更と RBCD 書き換えを主体と直前のコンピューター作成から見つける](#ch62-detect-priv-rbcd)

<a id="ch62-delegation-and-policy-c832a20" name="ch62-delegation-and-policy-c832a20"></a>

#### 3.4.2 Kerberos 委任と RBCD

RBCD の悪用は、戦術としては権限昇格（TA0004）に当たります。委任の属性の書き換えは ATT&CK の T1098、代理で得るチケットは T1558（Steal or Forge Kerberos Tickets）です[[7]](#ch62-ref-7)。得たチケットでの接続は、横展開（TA0008）の T1550.003（Pass the Ticket）です[[73]](#ch62-ref-73)。この技法は、NTLM リレーで LDAP へ書き込んだ後（[3.3.2節](#ch62-ntlm-relay-protocols)）や、対象への書き込み権を得た後（[3.4.1節](#ch62-delegation-and-policy-38f3c5f)）に使われ、成功すると対象のコンピューターへ管理者として入れます。対象がコントロール プレーンのサーバーなら、そのままコントロール プレーンに届きます。

Kerberos 委任は、あるサービスが利用者の代理で別のサービスへアクセスする仕組みです。その安全性は委任先の範囲、資格情報の扱い、設定を変更できる主体に依存します。無制約委任、制約付き委任、リソースベースの制約付き委任（RBCD）は、代理アクセスを許す範囲と管理する場所が異なるため、別々の仕組みとして捉える必要があります。無制約委任ではサービスに利用者の TGT が渡ります。制約付き委任では、委任元のアカウントに委任先のサービスを列挙します。RBCD では、委任先（リソース）側の `msDS-AllowedToActOnBehalfOfOtherIdentity` に、代理を許す主体を書きます。設定を置く場所の違いと代理アクセスの関係を[図62-29](#figure-62-security-attacks-defense-tier-model-15)で比較します。

<a id="figure-62-security-attacks-defense-tier-model-15" name="figure-62-security-attacks-defense-tier-model-15"></a>

![図62-29 Kerberos 委任の3つの方式と設定の場所](../images/62-security-attacks-defense-tier-model-15.png)

**図62-29**　Kerberos 委任の3つの方式と設定の場所

[図62-29](#figure-62-security-attacks-defense-tier-model-15)のとおり、3つの Kerberos 委任方式では資格情報の扱いと設定を置く場所が異なります。無制約委任では利用者の TGT がそのままサービスへ渡ります。制約付き委任では委任元のアカウント側に委任先サービスを列挙し、RBCD では委任先のリソース側が属性に代理を許す主体を記述します。どの方式でも、安全性は委任先の範囲、資格情報の扱い、そして設定を変更できる主体をどこまで限定できるかに依存します。

RBCD の悪用で攻撃者が得たいのは、対象のコンピューターへ管理者の名義で接続することです。委任先の `msDS-AllowedToActOnBehalfOfOtherIdentity` を変更できる権利などの組合せが、不適切な代理アクセスの経路になり得ます。Windows Server 2012 の `adprep /domainprep`（操作 81）は、ドメイン NC 全体に継承される既定のアクセス制御エントリ（ACE）として、`PRINCIPAL SELF` に `msDS-AllowedToActOnBehalfOfOtherIdentity` の読み書きを許可しています。同じ `adprep` の操作 86 は、`CREATOR OWNER` と `PRINCIPAL SELF` に `DS-Validated-Write-Computer` を与えます[[57]](#ch62-ref-57)。このため、対象コンピューター自身の資格情報（または対象オブジェクトへの汎用書き込み・ACL 変更権）を得た攻撃者は RBCD の許可リストを書き換えられます。コンピューター アカウントの作成制限（`ms-DS-MachineAccountQuota`）は1つの制御ですが、既存の主体や対象 ACL から成立する経路まで取り除くものではありません。[[7]](#ch62-ref-7) 正規の委任設定と比べた RBCD の書き換えの流れを[図62-30](#figure-62-security-attacks-defense-tier-model-56)に示します。

<a id="figure-62-security-attacks-defense-tier-model-56" name="figure-62-security-attacks-defense-tier-model-56"></a>

![図62-30 RBCD の書き換えとはどういう攻撃か](../images/62-security-attacks-defense-tier-model-56.png)

**図62-30**　RBCD の書き換えとはどういう攻撃か

[図62-30](#figure-62-security-attacks-defense-tier-model-56)のとおり、正常な構成では管理者が計画に従って代理を許すサービスを属性へ登録しますが、RBCD の書き換えでは攻撃者が自分で操作できる SPN 付きアカウント（多くの場合は直前に作成したコンピューター アカウント）を標的サーバーの属性へ書き足し、そのアカウントで管理者の名義のサービス チケットを代理要求します。属性へ書き込む権利と SPN を持つアカウントがそろうと成立するため、作成と書き換えの連鎖が検知の差になります。

攻撃者は、代理を許す主体、代理する相手、委任の種類を選びます。代理を許す主体には、自分で作ったコンピューター アカウントを使うことが多くあります。一般の認証済みユーザーは既定で10個までコンピューター アカウントを作れ（[3.7節](#ch62-settings-summary)）、作った者はそのパスワードを知っており、コンピューター アカウントは SPN を持つためです。代理する相手には、委任が禁止されていない管理者を選びます。Protected Users のメンバーは制約付き委任でも非制約委任でも代理されないため[[39]](#ch62-ref-39)、それ以外の管理者が狙われます。非制約委任のホストを持っている攻撃者は、強制認証（[3.3.1節](#ch62-ntlm-coercion)）で DC をそのホストへ認証させ、DC の TGT を得ます[[60]](#ch62-ref-60)。属性の書き換えは一度で済み、その後のチケットの要求は正規の委任と同じ形で DC に届くため、要求だけを見ても区別しにくくなります。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 代理を許す主体を用意する | 新しいコンピューター アカウントを作るか、SPN を持つ既存の主体の資格情報を使う | `ms-DS-MachineAccountQuota` を `0` にし、コンピューターの作成を委任した担当に限る | 4741（コンピューター アカウントの作成）（[4.5.3節](#ch62-observe-rbcd-4741-5136)） |
| 2 対象の委任の属性を書き換える | 対象の `msDS-AllowedToActOnBehalfOfOtherIdentity` に、用意した主体を書く | 対象への書き込み権と ACL の変更権を持つ主体を棚卸しする（3.4.1節）[[57]](#ch62-ref-57) | 5136（対象の SACL が必要）[[12]](#ch62-ref-12)（[4.5.3節](#ch62-observe-rbcd-4741-5136)）。MDI：`Suspicious resource-based constrained delegation (RBCD) attribute change`[[7]](#ch62-ref-7)、classic 形式の `Suspicious modification of the Resource Based Constrained Delegation attribute by a machine account`（`2423`）[[81]](#ch62-ref-81) |
| 3 管理者の名義でサービス チケットを得る | 用意した主体で、対象のサービスへの管理者のサービス チケットを代理で要求する | 管理者を Protected Users に入れ、代理の対象から外す[[39]](#ch62-ref-39) | DC の 4769 で、`Transited Services` に値が入る[[10]](#ch62-ref-10)。MDI：`Suspicious resource-based constrained delegation (RBCD) authentication`[[7]](#ch62-ref-7) |
| 4 対象へ管理者として接続する | 得たチケットで、対象のコンピューターへ管理者として接続する | 管理者が使える端末と接続先を階層で分ける（[第64章](64-tier-model.md)） | 対象のコンピューターの 4624（Kerberos、`LogonType` が `3`）で、管理者がふだん使わない IP アドレスから届く[[36]](#ch62-ref-36) |

RBCD は正規の構成でも使われ、4769 の代理の記録も通常どおり出るため、代理の記録だけでは証拠になりません。委任に関係する設定、SPN、アカウントの権限、許可主体の変更は、代理アクセスの範囲が変わったことを読み取る観測点になります。変更者、対象、承認、実際に利用されたサービスの記録を結び付けることで、設定変更がもたらした影響を調べられます。たとえば、4741 で作られたコンピューター アカウントが 5136 で許可主体に書かれ、その主体が 4769 で代理の要求を出していれば、3つの記録が1つの経路を示します。委任の詳細は[第31章 2.12節](31-kerberos.md#ch31-delegation-basics)および[第31章 3.6節](31-kerberos.md#ch31-delegation)で解説しています。

実機で確かめる：[4.5.3 コンピューター作成とリソースベースの制約付き委任（RBCD）および 4741・5136 の記録条件を確認する](#ch62-observe-rbcd-4741-5136)、[4.15 特権グループ変更と RBCD 書き換えを主体と直前のコンピューター作成から見つける](#ch62-detect-priv-rbcd)

<a id="ch62-replication-and-pki" name="ch62-replication-and-pki"></a>

### 3.5 複製と証明書によるコントロール プレーンの悪用

前提：[2.2 守る対象と攻撃経路の全体像](#ch62-control-plane-scope)、[2.3 検知を支える収集、イベント、相関](#ch62-detection-and-correlation)

端末の資格情報や認証・委任を足掛かりにする経路の先にあるのが、ディレクトリの複製と AD CS の証明書発行基盤というコントロール プレーンそのものへの作用です。正規の複製 API やテンプレート・CA 設定の悪用は、DC へ直接ログオンしなくてもフォレスト全体の信頼を奪う経路になります。

<a id="ch62-replication-and-pki-d354d55" name="ch62-replication-and-pki-d354d55"></a>

#### 3.5.1 複製 API の濫用（DCSync）

DCSync は、ATT&CK の資格情報へのアクセス（TA0006）の T1003.006 に当たります[[22]](#ch62-ref-22)。この技法は、複製の権利を持つ主体を得た後、たとえば Web 登録へのリレーで DC の名義を得た後（[3.3.3節](#ch62-ntlm-adcs-esc8)）や、ドメインのルートに権利を足した後（[3.4.1節](#ch62-delegation-and-policy-38f3c5f)）に使われます。取り出した krbtgt の鍵は Golden Ticket（[3.2.3節](#ch62-kerberos-protection-47e5cfe)）に、利用者の NT ハッシュは Pass-the-Hash（[3.1.2節](#ch62-credential-protection-4453b22)）につながります。

DCSync はディレクトリ複製の API と必要な権限を悪用し、アカウントの秘密などを取得する技法です。攻撃者が得たいのは krbtgt や管理者などのアカウントの秘密で、前提は、ドメインのルートで複製の拡張権限（`DS-Replication-Get-Changes` と `DS-Replication-Get-Changes-All`）を持つ主体を使えることです。この経路では DC のファイルを直接コピーしたり、DC へ対話型ログオンしたりしなくても、秘密を取得し得ます。複製権限を持つ主体が別の端末からアクセスする経路も、秘密の取得経路になり得ます。[[22]](#ch62-ref-22) 正規の DC 間複製と比べた DCSync の流れを[図62-31](#figure-62-security-attacks-defense-tier-model-52)に示します。

<a id="figure-62-security-attacks-defense-tier-model-52" name="figure-62-security-attacks-defense-tier-model-52"></a>

![図62-31 DCSync とはどういう攻撃か](../images/62-security-attacks-defense-tier-model-52.png)

**図62-31**　DCSync とはどういう攻撃か

[図62-31](#figure-62-security-attacks-defense-tier-model-52)のとおり、正規の複製では DC 同士が複製権限を確かめてパスワード ハッシュや鍵を含む変更を同期します。DCSync では、攻撃者が複製の権利を持つアカウントを使い DC 以外の端末から複製 API を呼び出すため、DC は権限さえ満たせば相手が DC でなくても秘密を返します。複製を要求した主体と送信元 IP が正規の DC や同期サーバーと食い違う点が、検知の差になります。

攻撃者は、DC に痕跡を残しにくい形と、正規に見える主体を選びます。DC へのログオンもファイルのコピーもしないため、DC での対話型ログオンやデータベースのファイルの持ち出しのような痕跡が残りません。主体には、正規に複製の権利を持つ DC のコンピューター アカウントや同期のアカウントを使います。そうすれば、記録された主体を正規の DC と同期アカウントの一覧と比べても外れません。要求するアカウントも krbtgt や特定の管理者に限定し、量の多さで目立たないようにします。後から何度でも取り出せるように、通常のアカウントにドメインのルートでの複製の拡張権限を足しておくこともあります（3.4.1節の段3）。

複製に関係する権利は、正規の同期製品などが必要とする場合もあります。そのため、DC 以外の複製を一律に異常とするだけでは、正常な処理との違いを捉えられません。権利を持つアカウントの対象範囲、利用するシステム、所有者が、比較の基準になります。ただし、正規の同期基盤自体が侵害された場合には、承認されたアカウントによる活動でも、信頼を改めて評価する必要があります。

複製通信の認証・暗号化は通信相手と伝送中の情報を保護します。一方、必要な権利を持つ主体による処理が正当かどうかは、それだけでは決まりません。通信の保護に加え、実効権限、接続元、対象情報、業務としての利用経路が防御の条件になります。DC 間複製の機構は[第11章 3.7節](11-replication-model.md#ch11-getncchanges)と[第10章 2.3節](10-replication-overview.md#ch10-change-transfer)で扱っています。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 複製の権利を持つ主体を得る | 権利を持つ主体（DC のコンピューター アカウント、同期のアカウント、管理者）を奪うか、ドメインのルートに権利を足す | 複製の拡張権限を持つ主体を棚卸しし、DC と承認された同期のアカウントに限る。同期サーバーをコントロール プレーンの資産として守る | ルートの ACL の変更は 5136（ルートの SACL が必要）[[12]](#ch62-ref-12)。MDI：`Suspicious addition of ACL on-premises`[[7]](#ch62-ref-7) |
| 2 DC 以外の端末から複製を要求する | 複製の API で、対象のアカウントの秘密を要求する | 段1の棚卸しのとおり。権利を持つ主体が使う端末を限る | 4662（`Properties` に複製の拡張権限の GUID。Directory Service Access の監査とルートの SACL が必要）[[11]](#ch62-ref-11)（3.5.2節、[4.6.1節](#ch62-screen-verify-53-06-a-section)）。MDI：`DCSync attack (replication of directory services)`[[7]](#ch62-ref-7)、classic 形式の `Suspected DCSync attack (replication of directory services)`（`2006`）[[81]](#ch62-ref-81) |
| 3 取り出した秘密を使う | krbtgt の鍵でチケットを偽造し（3.2.3節）、NT ハッシュで認証する（3.1.2節） | krbtgt と取り出されたアカウントの鍵を更新する（3.2.3節、[2.4.2節](#ch62-containment-recovery-ae98a6b)） | 秘密の保管と加工は DC の外で行われ、記録は残らない。使ったときの記録は 3.2.3節と 3.1.2節の表のとおり |

SACL を整えた状態では正規の DC 間の複製でも同じ GUID の 4662 が記録されるため、イベントの有無だけでは証拠になりません。記録された主体と接続元の IP アドレスを、正規の DC と同期サーバーの一覧と比べます（3.5.2節）。

実機で確かめる：[4.18 DCSync を非 DC 主体と想定外送信元からの複製要求から見つける](#ch62-detect-dcsync)

<a id="ch62-replication-and-pki-a31bc52" name="ch62-replication-and-pki-a31bc52"></a>

#### 3.5.2 複製の観測点と限界、DCShadow

イベント 4662 の `Properties`、`AccessMask`、主体、対象オブジェクトなどからは複製に関係する拡張権利の利用を調べられます。ただし、このイベントが発生するには、適切な監査ポリシーと、対象・操作に一致する SACL（オブジェクトに対するどの操作を監査するかを定める一覧。[第38章 2.3節](38-security-descriptors-acls.md#ch38-dacl-sacl)）が必要です。DC のログを既定のまま収集するだけでは、必要な操作が記録されているとは限りません。[[11]](#ch62-ref-11) DCSync の要求から4662の記録、調査までの流れを[図62-32](#figure-62-security-attacks-defense-tier-model-09)に示します。

<a id="figure-62-security-attacks-defense-tier-model-09" name="figure-62-security-attacks-defense-tier-model-09"></a>

![図62-32 DCSync が複製の API で秘密を取得する流れ](../images/62-security-attacks-defense-tier-model-09.png)

**図62-32**　DCSync が複製の API で秘密を取得する流れ

[図62-32](#figure-62-security-attacks-defense-tier-model-09)のとおり、複製を要求する側は DC のファイルをコピーせず、対話型ログオンもしないまま、複製の API を通じて秘密を取得し得ます。DC は成功監査と一致する SACL が設定されている場合にだけイベント 4662 を記録するため、調べる側が追えるのはその条件を満たした記録に限られます。

4662 が記録されるのは、`Directory Service Access` の監査（成功）が有効で、かつ対象のオブジェクトの SACL に操作と主体に合う監査エントリがあるときです[[11]](#ch62-ref-11)。ドメイン ルートの既定の SACL には、`BUILTIN\Administrators` や `Domain Users` の全拡張権限（`ObjectType` がすべて `0`。[第38章 3.1.3節](38-security-descriptors-acls.md#ch38-ace-binary-e0aeecd)）に対する監査行があっても、`Everyone` による複製の拡張権限（`DS-Replication-Get-Changes` と `DS-Replication-Get-Changes-All`）を網羅する行は既定では含まれません（[4.6.1節](#ch62-screen-verify-53-06-a-section)）。また、SACL を整えた状態では正規の DC 間の複製でも同じ GUID の 4662 が記録されるため、イベントの有無だけでは不正な複製と区別できず、`Subject` を正規の DC や同期アカウントの一覧と比べる必要があります。

4662を正規の複製元・同期アカウントの一覧、ネットワーク上の複製活動、接続元のプロセス、直前の権限変更と相関すると、通常と異なる経路を抽出できます。それでも、イベントの存在だけで取得された秘密の内容や攻撃の成功まで判明するわけではありません。秘密の露出範囲は利用できた権利と実際の活動から、さらに評価する必要があります。

DCShadow は、ATT&CK の T1207（Rogue Domain Controller）に当たり、本章の5つの戦術の外にある、検知や防御の働きを損なう戦術（Defense Impairment、TA0112）に分類されます[[73]](#ch62-ref-73)。構成 NC や DC 関連オブジェクトを変更できるコントロール プレーンの権限をすでに得た後に使われ、成功すると、攻撃者の変更がディレクトリに残り、次の侵入や永続化の足場になります。

DCShadow は DC 関連の登録や複製機構を悪用する侵害です。攻撃者は、自分の管理するホストを一時的に DC として登録し、そのホストから正規の DC へ変更を複製として送り込みます。攻撃者がこの形を選ぶのは、変更が LDAP の書き込みとしてでなく複製として届くため、正規の DC で書き込みの監査の対象になりにくいからです。登録は変更を送り込む間だけ置き、終われば消します。正常な流れとの差は、計画された DC の昇格・降格の記録がない時間帯に、構成 NC の `CN=Servers` 配下でサーバー オブジェクトや NTDS オブジェクトが一時的に作成・削除され（`5137` の直後に `5141`）、通常の LDAP 書き込み監査を伴わない着信 DRS 複製が発生する点です。構成 NC の `5137`・`5141`、MDI の学習期間なしアラート（Classic `2028`・`2029`）[[81]](#ch62-ref-81)、および `repadmin /showobjmeta` の複製メタデータを昇格・廃止の作業記録と突き合わせて確認します。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 DC として登録する | 構成 NC にサーバーのオブジェクトなどを作り、自分のホストを DC に見せかける | 構成 NC と DC 関連オブジェクトの変更権をコントロール プレーンの管理者に限る | 構成 NC の SACL があれば、オブジェクトの作成の 5137[[80]](#ch62-ref-80)。MDI：classic 形式の `Suspected DCShadow attack (domain controller promotion)`（`2028`）[[81]](#ch62-ref-81) |
| 2 複製で変更を送り込む | 正規の DC に複製を行わせ、変更を送り込む | 段1と同じ。DC の昇格と廃止の作業記録を残す | MDI：classic 形式の `Suspected DCShadow attack (domain controller replication request)`（`2029`）[[81]](#ch62-ref-81)。正規の DC には、書き込みの監査の記録が残りにくい |
| 3 登録を消す | 作ったオブジェクトを消し、DC の一覧から外す | 段1と同じ | 構成 NC の SACL があれば、オブジェクトの削除の 5141[[80]](#ch62-ref-80) |

Defender for Identity（[2.3.2節](#ch62-detection-and-correlation-5016caa)）による検知にも、必要なセンサー、監査、観測条件があります。アラートの名前を知っていても、対象の DC にセンサーがなく、必要な監査と SACL がなければ、そのアラートは出ません。[[6]](#ch62-ref-6)[[7]](#ch62-ref-7)[[8]](#ch62-ref-8)

実機で確かめる：[4.6.1 ドメインのルートの SACL に足した複製の拡張権限の監査](#ch62-screen-verify-53-06-a-section)

<a id="ch62-replication-and-pki-568b1bb" name="ch62-replication-and-pki-568b1bb"></a>

#### 3.5.3 AD CS の発行の許可と認証の許可

証明書テンプレートと CA の設定の悪用は、ATT&CK の資格情報へのアクセス（TA0006）の T1649 に当たり[[21]](#ch62-ref-21)、本章の流れでは、別の利用者として認証するための権限昇格の手段として使われます。登録の権利やテンプレートの変更権を持つアカウントを得た後（[3.4.1節](#ch62-delegation-and-policy-38f3c5f)）に使われ、成功すると、管理者などの名義の証明書で PKINIT を行い、その利用者として入れます。証明書はパスワードを変えても撤回されないため（[3.5.4節](#ch62-replication-and-pki-ecf826c)）、永続化（TA0003）の手段にもなります。

AD CS の信頼は CA だけで完結しません。秘密鍵の保護、発行権限、テンプレートの設定・ACL、登録インターフェイス、証明書とアカウントの対応付けが、1つの認証経路を支えています。攻撃もこれらの異なる面を対象とします。証明書を発行できても、それを任意のアカウントの認証に使えるとは限らず、発行と認証の条件を分けて理解する必要があります。[[19]](#ch62-ref-19)[[20]](#ch62-ref-20)[[21]](#ch62-ref-21)

発行の条件を構成するのは、信頼される CA、認証に使える用途、要求者が指定できる情報、必要な承認・署名、Read／Enroll などの権利です。さらに、これらの条件を変更できる主体が、発行経路の安全性を左右します。登録する利用者に加えて、テンプレートの Owner や ACL を変更できる者、CA の管理権を持つ者も、権限経路に含まれます。証明書の発行の条件と認証の条件の関係を[図62-33](#figure-62-security-attacks-defense-tier-model-16)に示します。

<a id="figure-62-security-attacks-defense-tier-model-16" name="figure-62-security-attacks-defense-tier-model-16"></a>

![図62-33 証明書の発行と認証は別の条件で決まる](../images/62-security-attacks-defense-tier-model-16.png)

**図62-33**　証明書の発行と認証は別の条件で決まる

[図62-33](#figure-62-security-attacks-defense-tier-model-16)から分かるとおり、要求者が CA へ申請して証明書の発行を受け、その証明書を DC へ提示して認証されるまでの処理は、「発行の条件」と「認証の条件」の2つに分かれます。発行側では、要求者が指定できる情報や登録の権利に加え、テンプレートや CA の設定を変更できる主体も権限経路に含まれます。認証側では、強いマッピング（3.5.4節）でアカウントへ対応付けられなければ認証は拒否されますが、証明書と秘密鍵が盗まれた場合や CA を制御された場合には別の保護が必要になります。

攻撃者は、発行の条件がそろったテンプレートを探し、なければ条件を作ります。最初に探すのは、要求者が証明書の主体情報を指定でき、認証に使える用途を持ち、承認が要らず、一般の利用者が登録できるテンプレートです。この4つがそろえば、一般の利用者の権利だけで管理者の名義の証明書を要求できます。そうしたテンプレートがなければ、変更できるテンプレートの設定や ACL、CA の設定を変えて条件を作り、発行を受けた後に元へ戻します。戻せば、ある時点の評価には映りません。証明書が有効期間の残る限りパスワード変更後も認証に使える点は、[3.3.3節](#ch62-ntlm-adcs-esc8)と同じです[[21]](#ch62-ref-21)。一方、強いマッピングの強制後は、アカウントへ強い方法で対応付けられる証明書でなければ認証に使えないため[[20]](#ch62-ref-20)、攻撃者はその条件を満たす発行経路を選びます。発行の要求そのものは正規の登録と同じ形で CA に届きます。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 使えるテンプレートと CA を探す | 構成 NC の公開キー サービスの情報を読み、登録できるテンプレートと CA の設定を調べる | MDI の証明書のセキュリティ評価で、条件のそろったテンプレートと CA の設定を見つけて直す[[19]](#ch62-ref-19) | 読み取りは LDAP の検索として届く。MDI：`Possible Active Directory Certificate Services enumeration`[[7]](#ch62-ref-7) |
| 2 テンプレートや CA の設定を変える（必要な場合） | テンプレートの Owner や DACL、設定を変える。CA の管理権で設定や公開テンプレートを変える | テンプレートの Owner、DACL、権限の継承を確かめ、変更者と承認の記録を残す。CA の管理・発行権限、公開テンプレート、要求処理を限る[[19]](#ch62-ref-19) | テンプレートの変更は 5136（SACL が必要）[[12]](#ch62-ref-12)。CA の設定の変更は CA の監査（[4.6.2節](#ch62-observe-ca-audit-4886-4887)） |
| 3 別の利用者の名義で証明書を発行させる | 要求に管理者などの主体情報を入れて登録し、発行を受ける | 要求で指定できる範囲を限る。認証用途のテンプレートに承認を求める。登録権限を限る[[19]](#ch62-ref-19) | CA の 4886 と 4887 で、要求者と証明書の主体が食い違う（[4.6.2節](#ch62-observe-ca-audit-4886-4887)）。MDI：`Suspicious Active Directory Certificate Services (AD CS) misconfigured certificate template abuse (ESC1)`、`Suspicious Active Directory Certificate Services (AD CS) certificate request`[[7]](#ch62-ref-7) |
| 4 証明書で認証する | 証明書と秘密鍵で PKINIT を行い、その利用者の TGT を得る | 強いマッピングの Full Enforcement で、強い方法で対応付けられない証明書を拒否する（3.5.4節）[[20]](#ch62-ref-20)。不正に発行された証明書を失効させる[[21]](#ch62-ref-21) | DC の 4768 で、`CertIssuerName` などの証明書の情報が入る[[79]](#ch62-ref-79)。MDI：`Suspicious Kerberos PKINIT authentication (AS-REQ)`、`Kerberos authentication following AD CS compromise`[[7]](#ch62-ref-7) |

CA の 4886 と 4887、DC の証明書による 4768 は、正規の登録とスマート カードの認証でも通常どおり記録されるため、それだけでは証拠になりません。要求者と主体の食い違い、ふだん登録しない利用者による認証用途のテンプレートの要求、発行の直後にその証明書で管理者として認証したことを、時刻で結び付けて判断します。

表の段1〜3を経ずに証明書を作る経路もあります。CA の秘密鍵や、利用者の証明書と秘密鍵が盗まれた場合です。CA の秘密鍵があれば、攻撃者は任意の証明書を手元で作れるため、発行の監査には何も残りません。防御の焦点は、秘密鍵へアクセスできる主体、保存先、バックアップ、失効と信頼の更新です。Defender for Identity には、CA の証明書と秘密鍵の窃取を示す `Suspicious Certificate Authority (CA) certificate and private key theft` があります[[7]](#ch62-ref-7)。IIS と RPC の登録エンドポイントへの中継は、[3.3.3節](#ch62-ntlm-adcs-esc8)の経路です。

Microsoft の証明書セキュリティ評価では、ESC1、ESC4、ESC7、ESC8、ESC11、ESC15 などの呼称で条件が整理されています。これらが表すのは、発行や管理の異なる条件であり、AD CS に共通する1つの脆弱性ではありません。各評価の対象となる設定、更新、利用経路を読むことで、具体的な対策へつなげられます。評価機能自体が Preview であるか、センサーを必要とするかも、利用時の前提になります。[[19]](#ch62-ref-19)

実機で確かめる：[4.6.2 CA の Certification Services 監査設定とイベント 4886・4887 を確認する](#ch62-observe-ca-audit-4886-4887)

<a id="ch62-replication-and-pki-ecf826c" name="ch62-replication-and-pki-ecf826c"></a>

#### 3.5.4 強いマッピングが保護する範囲

KB5014754 による強いマッピングの強制は、名前ベースの対応付けを前提としていた攻撃経路を変えます。2025年2月11日の更新で Full Enforcement が既定となり、2025年9月9日の更新で互換モードへの切り替えが廃止されました。ただし、未更新の DC、明示的な例外、実際に使われる認証経路には、それぞれの条件が残ります。[[20]](#ch62-ref-20)

強いマッピングは提示された証明書をアカウントへ対応付ける処理の保護です。攻撃の段でいえば、証明書で認証する段（[3.5.3節](#ch62-replication-and-pki-568b1bb)の表の段4、[3.3.3節](#ch62-ntlm-adcs-esc8)の表の段3）で働きます。正しく対応付く証明書と秘密鍵が盗まれた場合や、CA を制御されて有効な資格情報を発行された場合には、別の保護が必要になります。Full Enforcement では、証明書を SID 拡張などの強い方法でアカウントへ対応付けられなければ、認証は拒否されます。[[20]](#ch62-ref-20) ただし、更新の前に発行した証明書は書き換わらず、明示的なマッピングもあるので、ある証明書を認証に使えるかどうかは、DC の更新、証明書に入っている情報、マッピングの組合せで決まります（強制の日程と明示的なマッピングは[第58章 2.4節](58-certificate-account-mapping.md#ch58-explicit-mapping)・[3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline)）。強いマッピングが保護する範囲と、その外にある2つの脅威を[図62-34](#figure-62-security-attacks-defense-tier-model-22)に示します。

<a id="figure-62-security-attacks-defense-tier-model-22" name="figure-62-security-attacks-defense-tier-model-22"></a>

![図62-34 強いマッピングが保護する処理と保護の外](../images/62-security-attacks-defense-tier-model-22.png)

**図62-34**　強いマッピングが保護する処理と保護の外

[図62-34](#figure-62-security-attacks-defense-tier-model-22)が示すように、CA が証明書を発行し、利用者の端末が証明書と秘密鍵を保持して DC へ提示する流れのうち、強いマッピングが保護するのは DC 側で証明書をアカウントへ対応付ける段階です。Full Enforcement では、SID 拡張などの強い方法で対応付けられない証明書は拒否され、認証に使えるかどうかは DC の更新、証明書の内容、マッピングの組合せで決まります。一方、CA 自体を制御されて有効な資格情報を発行された場合や、秘密鍵を盗まれて正しく対応付く証明書を使われた場合はこの保護の外にあるため、別の対策が欠かせません。

証明書に有効期間が残り、信頼とマッピングが成立している場合、利用者のパスワードを変更しても、その証明書による認証を撤回できないことがあります。回復の対象には、失効情報の配布、発行状態、CA の信頼、利用先の検証、鍵の保護が含まれます。パスワードと証明書では、資格情報を受け入れなくするための作業が異なるのです。[[21]](#ch62-ref-21)

発行・登録の機構は[第57章 2.2節](57-certificate-services.md#ch57-certificate-templates)、アカウントへの対応付けは[第58章 2.2節](58-certificate-account-mapping.md#ch58-candidate-binding)で詳しく解説しています。

実機で確かめる：[4.6.2 CA の Certification Services 監査設定とイベント 4886・4887 を確認する](#ch62-observe-ca-audit-4886-4887)

<a id="ch62-hybrid-identity-protection" name="ch62-hybrid-identity-protection"></a>

### 3.6 鍵の登録、サービス ID、ハイブリッド環境

前提：[2.2 守る対象と攻撃経路の全体像](#ch62-control-plane-scope)、[2.4 封じ込め、回復、防御の設計](#ch62-containment-recovery)

秘密を盗む代わりに、アカウントへ新しい資格情報を足す経路と、オンプレミスの外へ侵害が広がる経路もあります。どちらの経路でも、利用者のパスワードを変えただけでは、攻撃者が得た資格情報や権利が残る場合があります。

<a id="ch62-hybrid-identity-protection-76ad24c" name="ch62-hybrid-identity-protection-76ad24c"></a>

#### 3.6.1 Shadow Credentials、サービス ID と再侵入

Shadow Credentials は、ATT&CK の T1098 に当たり[[7]](#ch62-ref-7)、戦術は永続化（TA0003）と権限昇格（TA0004）です。対象の `msDS-KeyCredentialLink` への書き込み権を得た後（[3.4.1節](#ch62-delegation-and-policy-38f3c5f)）や、NTLM リレーで LDAP へ書き込んだ後（[3.3.2節](#ch62-ntlm-relay-protocols)）に使われ、成功すると、攻撃者は対象のアカウントとして認証でき、その鍵を残す限り何度でも入れます。

資格情報を悪用する経路には、既存の秘密を取得するだけでなく、アカウントへ別の鍵を登録するものもあります。Shadow Credentials と呼ばれる活動では、`msDS-KeyCredentialLink` などを変更できる権利と、登録鍵を使う認証経路が問題になります。攻撃者は対象に自分の鍵を登録し、その鍵で Kerberos の公開鍵による初期認証を行って、対象の TGT を得ます。Windows Server 2016 の `adprep /domainprep`（操作 82〜85）は、`CN=Keys` コンテナーを作り、`Key Admins` と `Enterprise Key Admins` に `msDS-KeyCredentialLink` の書き込みを許可する既定の ACE を追加します。対象オブジェクトに `GenericAll` や全属性の `WriteProperty` を持つ主体（`Account Operators` や同期アカウントなど）も、この属性を書き換えられます[[57]](#ch62-ref-57)。パスワードを変更しても、登録された認証用の鍵や、その鍵を再登録できる権利が残る場合があります。[[7]](#ch62-ref-7) 正規の鍵登録と比べた Shadow Credentials の流れを[図62-35](#figure-62-security-attacks-defense-tier-model-54)に示します。

<a id="figure-62-security-attacks-defense-tier-model-54" name="figure-62-security-attacks-defense-tier-model-54"></a>

![図62-35 Shadow Credentials とはどういう攻撃か](../images/62-security-attacks-defense-tier-model-54.png)

**図62-35**　Shadow Credentials とはどういう攻撃か

[図62-35](#figure-62-security-attacks-defense-tier-model-54)のとおり、正常な利用では本人の端末登録や同期の仕組みが `msDS-KeyCredentialLink` に公開鍵を登録します。Shadow Credentials では、書き込み権を得た攻撃者が他人のアカウントへ自分の公開鍵を書き足し、その鍵で PKINIT 認証して本人の TGT を得るため、パスワードを変えても鍵を消すまで再侵入できます。鍵を書く主体と後続の証明書認証の発信元が通常と食い違う点が、検知の差になります。

攻撃者が鍵の登録を選ぶのは、パスワードを変えずに対象として入れるからです。パスワードのリセットと違って対象の利用者は気付かず、防御側がパスワードを変えても鍵は残ります[[7]](#ch62-ref-7)。鍵信頼（key trust）では、登録鍵との一致が認証の条件になり、利用者の証明書を CA に発行させる必要がありません[[35]](#ch62-ref-35)[[38]](#ch62-ref-38)。そのため、CA の発行の監査（4886、4887）には何も残りません。書き込みには、既定で書き込みを許された主体（`Key Admins`、`Enterprise Key Admins`、`GenericAll` を持つ主体）を奪って使います[[57]](#ch62-ref-57)。正規のデバイスの登録でも同じ属性に鍵が書かれるため、鍵が入っていること自体は目立ちません。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 鍵を書き込める対象を探す | 対象の `msDS-KeyCredentialLink` に書き込める権利を、ACL から探す | 書き込み権を持つ主体を棚卸しし（[4.7節](#ch62-observe-keycredentiallink-acl)）、`Key Admins` と `Enterprise Key Admins` の所属を限る[[57]](#ch62-ref-57) | 読み取りは通常の LDAP の検索と区別しにくく、多くは残らない |
| 2 対象に鍵を足す | 自分で作った鍵を、対象の `msDS-KeyCredentialLink` に書く | 書き込みを許す ACE を、鍵を登録する正規の仕組みに限る[[57]](#ch62-ref-57) | 5136（`AttributeLDAPDisplayName` が `msDS-KeyCredentialLink`。対象の SACL が必要）[[12]](#ch62-ref-12)。MDI：`Shadow credentials added to account`[[7]](#ch62-ref-7)、classic 形式の `Suspected account takeover using shadow credentials`（`2431`）[[81]](#ch62-ref-81) |
| 3 足した鍵で認証する | 登録した鍵で PKINIT を行い、対象の TGT を得る | 鍵が登録された後は、正規の鍵による認証と同じ形になり、この段では止まらない。鍵を使わないはずのアカウントの認証を確かめる | DC の 4768（公開鍵による事前認証）[[79]](#ch62-ref-79)。MDI：`Shadow Credentials Added to Account and Used for Authentication`[[7]](#ch62-ref-7) |
| 4 鍵を残して再び入る | 鍵を消さずに置き、後から同じ鍵で認証する | 鍵の件数と登録者を定期的に確かめ（4.7節）、侵害の回復では鍵を消す | 段3と同じ |

鍵の登録は正規のデバイス・認証機能・ID 管理でも行われ、5136 と 4768 だけでは攻撃と区別できません。対象、登録者、接続元、承認、鍵の利用の記録が、正規の変更との比較に必要になります。鍵信頼（key trust）では登録鍵との一致などが認証の条件となり、ユーザー側の CA チェーン信頼とは異なる仕組みです。一方、KDC 証明書の検証は別に必要となります。[[35]](#ch62-ref-35)[[38]](#ch62-ref-38) こうした認証経路の違いは[第58章 3.2節](58-certificate-account-mapping.md#ch58-mapping-policy-variants)で扱っています。

gMSA は、人間が共有する短いパスワードへの依存を減らす設計に役立ちます。ただし、秘密を取得することを承認された主体や、そのホストが侵害されれば、秘密の利用経路は残ります。サービス ID の安全性は秘密の強度だけでなく、取得権、サービスの権限、実行するホスト、対話型ログオンの扱い、所有者によって決まります。[[7]](#ch62-ref-7)[[33]](#ch62-ref-33)

委任された管理サービス アカウント（[dMSA](../GLOSSARY.md#term-dmsa)）は Windows Server 2025 で加わった機能ですが、OS、DC、更新、移行属性、管理権限の条件があります（製品と展開前提の違いは[第64章 2.1.1節](64-tier-model.md#ch64-deployment-prerequisites-c99cf81)）。アカウント種別を新しくしても、配置先の信頼や変更権限の設計まで置き換わるわけではありません。サービス ID の機構と移行条件を理解するには、[第35章 2.5節](35-managed-service-accounts.md#ch35-dmsa-host-identity)が基礎となります。

dMSA の移行の仕組みそのものが特権の昇格の経路になった例が、2025年8月の更新で修正された CVE-2025-53779（BadSuccessor）です。Microsoft は、dMSA の `msDS-GroupMSAMembership` と、移行元を示す `msDS-ManagedAccountPrecededByLink` に書き込める攻撃者が、ドメイン管理者の権限を得られると説明しています[[44]](#ch62-ref-44)。発見者の分析によれば、修正前は、どこかの OU に dMSA を作る権限があるだけで、作った dMSA の移行元に任意のアカウントを指定し、その権限を引き継げました。修正後の KDC は、移行元の側から dMSA への逆向きのリンクもそろっているかを確かめます[[45]](#ch62-ref-45)[[46]](#ch62-ref-46)。dMSA の作成の権利は、表示上の管理者グループの一覧には現れない権利です（3.4.1節）。防御では、DC の更新に加え、dMSA を作れる OU の委任を棚卸しして Tier 0 に限り、dMSA の作成と移行のリンクの属性の変更を 5137 と 5136 で記録します（[2.3.4節](#ch62-detection-and-correlation-ee228a9)）[[12]](#ch62-ref-12)。Defender for Identity にも、dMSA に関係する不審な操作を示す `Suspicious DMSA related activity detected` があります[[7]](#ch62-ref-7)。逆向きリンクの検証と更新要件の詳細は[第35章 3.1.3節](35-managed-service-accounts.md#ch35-managed-account-security-8b26faf)にあります。修正の前と後で検証がどう変わるかを[図62-36](#figure-62-security-attacks-defense-tier-model-23)で比較します。

<a id="figure-62-security-attacks-defense-tier-model-23" name="figure-62-security-attacks-defense-tier-model-23"></a>

![図62-36 dMSA の移行元リンクの修正前と修正後](../images/62-security-attacks-defense-tier-model-23.png)

**図62-36**　dMSA の移行元リンクの修正前と修正後

[図62-36](#figure-62-security-attacks-defense-tier-model-23)では、攻撃者がどこかの OU に dMSA を作る権限だけを持ち、作った dMSA の移行元に任意のアカウントを指定した場合、修正前はそのまま移行元の権限を引き継げました。修正後の KDC は、移行元の側から dMSA への逆向きのリンクもそろっているかを確かめます。防御では、DC の更新に加え、dMSA を作れる OU の委任を限定し、イベント 5137 と 5136 の記録を組み合わせて監視します。

再侵入を防ぐには、攻撃者が変更できた範囲をたどり、別の認証・管理経路が残っていないかを調べる必要があります。対象はグループ、ACL、Owner、委任、SPN、鍵、証明書、GPO、サービス設定に加え、バックアップ、仮想化、同期基盤の管理経路まで及びます。不審なアカウントの削除はその一部にすぎません。変更された範囲のどこかが残っていれば、攻撃者はその経路から再び入れるためです。3.4節〜3.6節の各表で、変更を加える段（グループ、ACL、委任の属性、鍵、テンプレート、フェデレーションを書き換える段）が、この調査で確かめる範囲に当たります。

実機で確かめる：[4.7 msDS-KeyCredentialLink の schemaIDGUID・設定件数・書き込み権限を確認する](#ch62-observe-keycredentiallink-acl)、[4.17 Shadow Credentials を想定外主体の鍵登録と後続の証明書認証から見つける](#ch62-detect-shadow-cred)

<a id="ch62-hybrid-identity-protection-4fe14de" name="ch62-hybrid-identity-protection-4fe14de"></a>

#### 3.6.2 ハイブリッド環境への越境

ハイブリッド環境への越境は、ATT&CK の T1556.007（Hybrid Identity）、T1484.002（Trust Modification）、T1078.004（Cloud Accounts）に当たります。本章の流れでは、資格情報へのアクセス（TA0006）、永続化（TA0003）、権限昇格（TA0004）の手段として使われます[[73]](#ch62-ref-73)。オンプレミスのコントロール プレーンや同期サーバーを得た後に使われ、成功すると、クラウドの管理者の権限、クラウドのデータとバックアップの破壊へつながります[[3]](#ch62-ref-3)。

オンプレミスとクラウドは、同じ管理者名で1つの権限体系になるわけではありません。Domain Admin であることは、クラウドの Global Administrator であることを意味しません。しかし、同期、フェデレーション、管理製品、共用された資格情報、広いクラウドロールなどが両者をつなぐと、その経路を介して侵害の影響が拡張する場合があります。[[2]](#ch62-ref-2)[[3]](#ch62-ref-3)[[4]](#ch62-ref-4)

この接続を理解するには、AD 側でディレクトリのデータへアクセスする主体と、クラウド側でアカウント・設定を変更する主体を対応付ける必要があります。接続するサーバー、保存する秘密、操作できるクラウドリソースも、その経路の一部になります。同期サーバーの権限は製品や同期方式によって異なるため、影響範囲は個々の構成ごとに決まります。

Storm-0501の公開事例は経路の分離と、複数のコントロール プレーンを横断する監視の重要性を示しています。管理ロールの昇格、アプリケーションやフェデレーションの変更、クラウドのセッション、ストレージとバックアップの削除は、オンプレミス側の活動と結び付けることで、一連の侵害として理解できます。[[2]](#ch62-ref-2)[[3]](#ch62-ref-3)

この事例には、攻撃者がつながりの弱い所を選ぶ様子が表れています。攻撃者は、エンドポイントの検知と対応の製品が入っていなかった Microsoft Entra Connect Sync のサーバーを足場にし、同期のアカウント（Directory Synchronization Account）でクラウドの利用者、ロール、リソースを調べました[[3]](#ch62-ref-3)。特権を持つ利用者としての直接のサインインは条件付きアクセスと多要素認証（MFA）で止められたため、MFA の方法が登録されておらず、Global Administrator のロールを持つ、人が使わない同期済みの ID を選びました。その ID のパスワードをオンプレミスで変え、[パスワード ハッシュ同期](../GLOSSARY.md#term-phs)でクラウドへ反映させてサインインし、自分の MFA の方法を登録しています[[3]](#ch62-ref-3)。サインインにハイブリッド参加の端末が求められたため、ハイブリッド参加のサーバーへ移ってからサインインしました[[3]](#ch62-ref-3)。その後、悪意のフェデレーション ドメインを足して残る手段を作り、クラウドのデータとバックアップを消しています[[3]](#ch62-ref-3)。

| 段 | 攻撃者がすること | リスクを下げる設定 | 記録が残る場所（DC のイベント・MDI のアラート） |
|---|---|---|---|
| 1 同期サーバーと同期のアカウントを奪う | 同期サーバーへ横展開し、同期のアカウントでクラウドの利用者、ロール、リソースを調べる | 同期サーバーを重要な資産として扱い、DC と同じ水準で守る（エンドポイントの保護、トラステッド プラットフォーム モジュール（TPM）の有効化）。同期のアカウントのサインインを、条件付きアクセスで信頼できない IP アドレスから制限する[[3]](#ch62-ref-3) | MDI：`Suspicious Entra Connect account authentication`[[7]](#ch62-ref-7)。DCSync を伴えば 3.5.1節の表の記録 |
| 2 同期された強い ID を乗っ取る | MFA の登録がなく特権の高いクラウドのロールを持つ同期された ID のパスワードをオンプレミスで変え、同期でクラウドへ反映させてサインインする | 特権を持つ利用者に MFA を事前に登録させ、管理者にフィッシングに強い MFA を求める。Global Administrator はクラウド専用のアカウントにする[[3]](#ch62-ref-3) | オンプレミスのパスワードのリセットは DC の 4724[[80]](#ch62-ref-80)。サインインと MFA の登録はクラウド側の記録（AD の外） |
| 3 クラウドで残る仕組みを作る | 悪意のフェデレーション ドメインを足し、クラウドのリソースへの権限を上げる | フェデレーションの設定の変更を監視し、フェデレーションの検証の設定を強める[[3]](#ch62-ref-3) | Microsoft Defender XDR の `Federated domain backdoor was added`[[3]](#ch62-ref-3)（AD の外） |
| 4 クラウドのデータとバックアップを消す | ストレージ、スナップショット、復元ポイントを消す | 不変のストレージ、リソース ロック、Key Vault の消去保護を有効にする[[3]](#ch62-ref-3) | クラウド側の記録（AD の外） |

段2以降の記録はクラウド側にあり、オンプレミスの DC のイベントだけでは見えません。オンプレミスのパスワードのリセットも、正規の管理作業で通常どおり記録されます。対象が特権の高いクラウドのロールを持つ同期された ID であること、直後にクラウドでその ID のサインインと MFA の登録があったことを、両方の記録を時刻でつなげて判断します。

回復も両方のコントロール プレーンを対象にします。オンプレミスのパスワード変更ではクラウドのセッション、追加された資格情報、アプリケーションの権利、変更されたフェデレーションまで撤回できるとは限りません。AD 担当とクラウド担当の責任範囲と手順を事前に接続しておくことが、侵害後の対応の抜けを防ぎます。オンプレミスとクラウドをつなぐ経路と、回復時に撤回すべき範囲を[図62-37](#figure-62-security-attacks-defense-tier-model-24)に示します。

<a id="figure-62-security-attacks-defense-tier-model-24" name="figure-62-security-attacks-defense-tier-model-24"></a>

![図62-37 オンプレミスとクラウドをつなぐ経路と、回復の2つの半分](../images/62-security-attacks-defense-tier-model-24.png)

**図62-37**　オンプレミスとクラウドをつなぐ経路と、回復の2つの半分

[図62-37](#figure-62-security-attacks-defense-tier-model-24)のように、オンプレミスとクラウドは独立した境界であり、Domain Admin であることは Global Administrator であることを意味しません。しかし、同期とフェデレーション、管理製品、共用された資格情報、広いクラウドロールを通じて両者がつながると、一方の侵害がもう一方へ波及し得ます。回復でも同様で、オンプレミスのパスワードを変更しただけでは、クラウド側のセッション、追加された資格情報、アプリケーションの権利、変更されたフェデレーションまで撤回できるとは限りません。

<a id="ch62-settings-summary" name="ch62-settings-summary"></a>

### 3.7 設定値・既定値・上限の一覧

前提：[2.1 侵害が広がる経路と攻撃の現状](#ch62-incident-spread)、[2.3 検知を支える収集、イベント、相関](#ch62-detection-and-correlation)、[3.1 列挙、パスワードスプレー、資格情報の再利用](#ch62-credential-protection)、[3.2 Kerberos のチケットと鍵の悪用](#ch62-kerberos-protection)、[3.3 強制認証（coerced authentication）と NTLM リレー](#ch62-ntlm-protection)

本章で扱う監査イベントの記録条件、暗号設定、強制認証・NTLM リレー対策、および主要なセキュリティ更新の既定値・強制段階は次のとおりです。監査イベントの行は、第3部の各表の「記録が残る場所」が記録されるための条件に当たり、設定の行は、同じ表の「リスクを下げる設定」の既定値に当たります。

| 項目 | 既定値・範囲・条件 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| `4662`（複製 API 監査）の記録条件 | `Directory Service Access` 成功監査＋ドメイン ルート SACL に `Everyone` の `1131f6aa-...` / `1131f6ad-...` 成功監査（`AccessMask` `0x100`） | [2.3.4節](#ch62-detection-and-correlation-ee228a9)、[3.5.2節](#ch62-replication-and-pki-a31bc52) | [4.6.1節](#ch62-screen-verify-53-06-a-section) |
| `5136`（属性・ACL 変更）の記録条件 | `Directory Service Changes` 成功監査＋対象 OU／オブジェクトの SACL（`WriteProperty` / `WriteDacl` など）。`%%14675`（削除）と `%%14674`（追加）を `OpCorrelationID` で対にする | [2.3.4節](#ch62-detection-and-correlation-ee228a9)、[3.4.2節](#ch62-delegation-and-policy-c832a20) | [4.5.2節](#ch62-screen-verify-53-08-a-section)、[4.5.3節](#ch62-observe-rbcd-4741-5136) |
| Protected Users の TGT 制限 | チケット付与チケット（TGT）の有効期間・更新上限ともに240分固定（[ドメイン機能レベル](../GLOSSARY.md#term-dfl) 2012 R2 以上で NTLM 拒否イベント `100`）。サービス／コンピューター アカウントは加入禁止 | [3.1.3節](#ch62-credential-protection-0a24a57) | [4.2.2節](#ch62-screen-verify-53-02-a-section) |
| `4769` 暗号識別値とビットマスク | `TicketEncryptionType`：`0x17`（RC4）、`0x11`（AES128）、`0x12`（AES256）。`msDS-SupportedEncryptionTypes`：`0x4`（RC4）、`0x18`（AES128/256）、`0x1C`（RC4+AES） | [3.2.2節](#ch62-kerberos-protection-b72ce35) | [4.3.1節](#ch62-screen-verify-53-03-a-section)、[4.3.4節](#ch62-observe-kerberos-enctype-ad-vs-policy) |
| KB5073381（KDC RC4 変更）の段階 | 2026年1月監査（System ログ KDCSVC `201`〜`209`、`RC4DefaultDisablementPhase=1`）→ 4月既定強制（`2`、未設定アカウントを `0x18` 想定）→ 7月以降に段階を戻す設定を廃止（明示 RC4・DC の明示 `DefaultDomainSupportedEncTypes` は別評価、`205` 記録）[[14]](#ch62-ref-14) | [3.2.2節](#ch62-kerberos-protection-b72ce35) | [4.3.4節](#ch62-observe-kerberos-enctype-ad-vs-policy) |
| `ms-DS-MachineAccountQuota` と `4768` の `PreAuthType` | 一般認証ユーザーが作成できるコンピューター アカウント数の既定上限は `10`（RBCD 経路の前提）。イベント `4768` の `PreAuthType` は `0`＝事前認証なし（AS-REP roasting 対象）、`2`＝標準 Kerberos 事前認証 | [3.2.1節](#ch62-kerberos-protection-5050fba)、[3.4.2節](#ch62-delegation-and-policy-c832a20) | [4.3.3節](#ch62-observe-roasting-inventory)、[4.5.3節](#ch62-observe-rbcd-4741-5136) |
| LDAP 署名・CBT と SMB 署名の既定 | Server 2025 新規 AD は LDAP 署名必須・CBT `When supported`。SMB 署名は Windows 11 24H2 が送受信要求、Server 2025 一般サーバーは送信のみ要求（DC は送受信要求） | [3.3.2節](#ch62-ntlm-relay-protocols) | [4.4.1節](#ch62-screen-verify-53-05-a-section)、[4.4.2節](#ch62-observe-smb-signing-conn) |
| KB5005413（AD CS Web 登録の NTLM リレー対策）と Print Spooler | AD CS の CA Web Enrollment と CES で EPA を `Required`（CES `web.config` は `policyEnforcement="Always"`）、`Require SSL` 有効化、`iisreset /restart`、可能なら NTLM 無効化。DC と管理サーバーは Print Spooler を無効化[[59]](#ch62-ref-59)[[60]](#ch62-ref-60) | [3.3.1節](#ch62-ntlm-coercion)、[3.3.3節](#ch62-ntlm-adcs-esc8) | [4.6.2節](#ch62-observe-ca-audit-4886-4887) |
| KB5014754（強い証明書マッピング）の段階 | 2025年2月に Full Enforcement が既定、2025年9月以降の更新で互換モード廃止 | [2.1.4節](#ch62-hardening-rollout)、[3.5.4節](#ch62-replication-and-pki-ecf826c) | [4.6.2節](#ch62-observe-ca-audit-4886-4887) |

<a id="ch62-hands-on" name="ch62-hands-on"></a>

## 4. 実機で確かめる：攻撃経路の監査と防御設定による違い

<a id="ch62-ho-tools" name="ch62-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章の第4部では、検証用の Active Directory 環境に試験用 OU（`OU=Tests,DC=ad,DC=example,DC=com`）を用意し、監査設定や検知の手掛かりを実機で確認します。各節で作成・変更する試験用オブジェクトは次のとおりです。共通の親となる `OU=Tests` は演習の最初に作成し、第4部のすべての確認を終えた後に削除します。`krbtgt` 鍵やドメイン ルートの複製権限に関わる確認は本番ドメインでは実行せず、独立した検証環境でのみ実施してください。4.8〜4.19 の各節のコードは、次の変更を除いて記録を読むだけです。変更するのは、4.8・4.9 の `15 Field Engineering` などのレジストリ値と `auditpol /set`（監査設定）、および[4.6.1節](#ch62-screen-verify-53-06-a-section)でドメイン ルートの SACL に一時的に足す複製拡張権限の監査エントリで、確認後に元へ戻します。4.18 の画面に出る複製要求は、この監査エントリの下で記録されたものです。画面に出る `detect-` で始まるアカウントは記録の形を示すための例なので、同じ名前を作る必要はありません。各節のスクリプトの `$accounts` などは、調べる対象の名前に置き換えて実行してください。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節・戻し方 |
| --- | --- | --- | --- |
| `Tests`（`OU=Tests,DC=ad,DC=example,DC=com`） | OU | 4.1 で作成し、各節の試験オブジェクトの格納先として使用 | 第4部完了後に 4.1 の片付け手順で削除 |
| `prot01` | ユーザー | 4.2.2 で `OU=Tests` 配下に作成し `Protected Users` へ一時追加して挙動を確認 | 4.2.2 末尾でグループから除外・削除 |
| `laps-reader` / `laps-test01` | ユーザー／コンピューター | 4.2.1 で Windows LAPS の読み取り拡張権限付与前後のメタデータ取得可否を確認 | 4.2.1 末尾で ACE を削除し、試験オブジェクトを削除 |
| `svc-rc4` / `svc-enc` | ユーザー | 4.3.1 および 4.3.4 で `OU=Tests` 配下に作成し `msDS-SupportedEncryptionTypes`（`4` と `24`）によるチケットの暗号化の種類を確認 | 各節の末尾で削除 |
| `audit01` / `GG-Audit` / `DL-Audit` / `UG-Audit` / `AuditGrp`（`OU=AuditGrp,OU=Tests,...`） | ユーザー・セキュリティ グループ（3種）・OU | 4.5.1 で `OU=Tests` 配下に作成（`audit01` は `OU=AuditGrp` 配下）しメンバー追加・削除のイベント（4728/4732/4756 等）を確認 | 4.5.1 末尾で削除 |
| `Auditing`（`OU=Auditing,OU=Tests,...`） | OU | 4.5.2 で作成して SACL と `dsacls` 変更・イベント 5136 を確認 | 4.5.2 末尾で削除 |
| `RbcdTest`（`OU=RbcdTest,OU=Tests,...`） | OU | 4.5.3 で作成して RBCD 試験コンピューターを格納 | 4.5.3 末尾（`finally`）で削除 |
| `tmp-rbcd-src` / `tmp-rbcd-tgt` | コンピューター | 4.5.3 で作成して RBCD 属性（`PrincipalsAllowedToDelegateToAccount`）を設定・確認 | 4.5.3 末尾（`finally`）で個別に削除 |
| `DetectLab`（`OU=DetectLab,OU=Tests,...`） | OU | 4.8〜4.19 で検知・調査確認用の試験オブジェクトを格納（SACL を一時付与） | 4.8〜4.19 の確認完了後に中身ごと削除 |
| `detect-u01` / `detect-u06` | ユーザー | 4.9・4.13・4.15〜4.17（`detect-u01`）と 4.10（`detect-u06`）の画面に出る一般ユーザー | 確認完了後に `OU=DetectLab` ごと削除 |
| `detect-pth-ok` / `detect-pth-anom` / `audit-netcred01` | ユーザー | 4.9 の通常 LDAP 照会および 4.11 の正常・異常 NTLM ネットワーク ログオン突き合わせ（`audit-netcred01` は `Logon Type 9` の個別例）に使用 | 各節の確認完了後に削除 |
| `detect-krb-ok` / `detect-krb-burst` / `detect-ptt01` / `audit-kerbip01` / `detect-svc01`〜`detect-svc04` | ユーザー（`detect-svc01`〜`04` は SPN 付き） | 4.12（送信元 IP の一致・不一致）、4.13（通常利用と短時間多数 TGS 要求・RC4 TGS 要求）、4.14（正常な `4768`・`4769` の対）の観測に使用 | 各節の確認完了後に削除 |
| `detect-gt01` | ユーザー | 4.14 の `4769` の記録構造と時間枠別の先行 `4768` 照合例に使用 | 確認完了後に削除 |
| `detect-pc01$` / `detect-rbcd-tgt` / `detect-rbcd-tgt01`・`02` / `detect-key01` | コンピューター／ユーザー | 4.15（`4741` と RBCD 属性 `5136` の連鎖）および 4.17（`msDS-KeyCredentialLink` の `5136`）の観測対象として使用 | 各節の確認完了後に削除 |
| `certmap-enf01` | ユーザー（既存の証明書認証ユーザー） | 4.17 で既存の証明書による正常な PKINIT `4768`（`KeyWrites5136Before = 0`）の観測例として参照 | 既存アカウントのため削除しない（必要に応じて[第58章](58-certificate-account-mapping.md#ch58-overview)の手順で管理） |
| `detect-dcsync01` | ユーザー | 4.18 の画面に出る、DC 以外のアカウントによる複製要求（イベント `4662`）の例。本章に作成と権限付与の手順はない | 作成しないため片付けはない（ドメイン ルートの SACL は4.6.1節で戻す） |

```powershell
# 第4部の開始前に親となる試験用 OU を用意する（DC 上・Domain Admins 権限）
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'Tests'" -SearchBase 'DC=ad,DC=example,DC=com' -SearchScope OneLevel -ErrorAction SilentlyContinue)) {
    New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false
}
```

```powershell
# 第4部の確認をすべて終えたら、試験用 OU を中身ごと削除する
Remove-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -Recursive -Confirm:$false
```

変更の影響と戻し方は、操作によって異なります。次の表に、本章の第4部で扱う操作をまとめます。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 検証用グループの所属と複製（[4.2.2節](#ch62-screen-verify-53-02-a-section)・[4.5.1節](#ch62-screen-verify-53-07-a-section)） | 管理グループの所属を変えると管理権限が広がります。複製や既存のセッションにより、変更が見える時点と権限が変わる時点が異なります。 | 本番の管理グループでは試しません。追加したメンバーだけを外し、対象 DC と新しく作ったトークンで状態を確認します。 |
| 検証 OU への LAPS パスワード読み取り権の一時付与（[4.2.1節](#ch62-screen-verify-53-01-section)） | 対象 OU 配下のコンピューターに対する LAPS パスワード読み取り拡張権限が一時的に追加されます。 | 検証用 OU と試験アカウントに限定し、確認直後に追加した ACE を `RemoveAccessRule` で削除して読み取り不可へ戻ったことを確認します。 |
| ドメイン ルートや検証 OU の SACL 変更（[4.5.2節](#ch62-screen-verify-53-08-a-section)・[4.6.1節](#ch62-screen-verify-53-06-a-section)） | 監査イベントの記録量が変わります。 | 検証用 OU と試験対象だけに限定し、確認後は追加した監査エントリを削除して元へ戻します。 |
| 試験用 OU（`RbcdTest`）と試験コンピューターの作成・RBCD 設定（[4.5.3節](#ch62-observe-rbcd-4741-5136)） | AD DS 上に一時コンピューターと RBCD 許可リストが作成されます。 | 検証用 OU 配下に限定し、4.5.3 の `finally` ブロックでコンピューターと OU を確実に削除します。 |
| 監査サブカテゴリの Failure 有効化と `NTDS\Diagnostics\15 Field Engineering` の一時変更（[4.8節](#ch62-detect-prep)・[4.9節](#ch62-detect-recon)） | `Credential Validation` や `Kerberos Authentication Service` に Failure を足すと認証失敗ログが増えます。`15 Field Engineering` を `5` に上げると LDAP クエリごとにイベント `1644` が大量出力されます。 | `15 Field Engineering` は `1644` の採取直後に `0` へ戻します。監査ポリシーは組織の標準設定（既定値またはベースライン GPO）へ戻します。 |
| 全 DC の `4768`・`4769` 照合と `krbtgt` 鍵の取り扱い（[4.14節](#ch62-detect-golden-ticket)） | 4.14 の照合スクリプト自体は読み取り専用です。なお、`krbtgt` 鍵の更新を伴う検証はフォレスト全体へ影響するため本番ドメインでは実行しません。 | 読み取り専用クエリのため状態変更はありません。`krbtgt` の2回リセット手順を試す場合は独立した検証環境で行います（[4.3.2節](#ch62-screen-verify-53-04-a-section)）。 |
| ドメイン ルートの SACL への複製拡張権限の監査エントリ追加（[4.6.1節](#ch62-screen-verify-53-06-a-section)。[4.18節](#ch62-detect-dcsync)の記録の前提） | ドメイン ルートの `4662` 記録が増えます。複製を許可する ACE は付与しません。 | 確認後に4.6.1節で足した監査エントリ2行を除去して元へ戻します。 |

<a id="ch62-observe-credential-protection" name="ch62-observe-credential-protection"></a>

### 4.2 LAPS の読み取り権限と Protected Users の保護を確認する

資格情報の保護の点検では、LAPS の読み取り権限を持つ主体と、Protected Users に属するアカウントのチケット有効期間を確かめます（設計上の目的は[3.1節](#ch62-credential-protection)にあります）。

<a id="ch62-screen-verify-53-01-section" name="ch62-screen-verify-53-01-section"></a>

#### 4.2.1 LAPS のパスワードを読める主体（Find-LapsADExtendedRights）

環境の端末用 OU と委任先グループに対して LAPS 拡張権限の保持者を確認します。コマンド例の `OU=Desktops` と `Helpdesk Operators` は、環境に存在する端末用 OU 名・委任先グループ名に置き換えてください（または[第61章 4.2.1節](61-windows-laps.md#ch61-screen-verify-52-06-a-section)の試験 OU とグループを使ってください）。

```powershell
Find-LapsADExtendedRights -Identity 'OU=Desktops,DC=ad,DC=example,DC=com'
Get-ADGroupMember -Identity "Domain Admins" -Recursive | Select-Object Name, SamAccountName, objectClass
Get-ADGroupMember -Identity "Helpdesk Operators" -Recursive | Select-Object Name, SamAccountName, objectClass
```

<a id="ch62-screen-verify-53-01" name="ch62-screen-verify-53-01"></a>

![画面62-1 LAPS のパスワードを読める主体（Find-LapsADExtendedRights）](../images/captures/VERIFY-61-01.png)

**画面62-1**　LAPS のパスワードを読める主体（Find-LapsADExtendedRights）

Windows LAPS の PowerShell モジュールの `Find-LapsADExtendedRights` で、端末を置く2つの OU（`Desktops` と `Support Desktops`）の拡張権限の保持者を調べ、`Get-ADGroupMember -Identity "Domain Admins" -Recursive` で Domain Admins のメンバーを展開すると、[画面62-1](#ch62-screen-verify-53-01)のようになります。`Desktops` の `ExtendedRightHolders` は `NT AUTHORITY\SYSTEM`、`LAB\Domain Admins`、`LAB\Enterprise Admins`、`BUILTIN\Administrators` の4件で、`Support Desktops` はこれに `LAB\Helpdesk Operators` が加わった5件です。グループで現れた主体は、メンバーまで展開しないと実際の人数が分かりません。この例では Domain Admins は4人、Helpdesk Operators は3人です。

この出力は拡張権限の保持者を示しますが、暗号化されたパスワードをその全員が利用できるという意味ではありません。パスワードを得られるかどうかは、対象属性の読み取り権限・継承と、暗号化ポリシーで復号を許可された主体の、両方で決まります。暗号化された値を読めても、復号を許可された主体でなければパスワードを得られません（[第61章 2.2.3節](61-windows-laps.md#ch61-laps-storage-rights-3875786)）。広いグループへの委任は、OU ごとの読み取り範囲と復号範囲をあわせて見積もります。

実際に拡張権限の有無で `Get-LapsADPassword` と生属性 `msLAPS-Password` の取得可否がどう切り替わるかを、検証用 OU（例では `OU=Tests`）配下の試験コンピューターと一般ユーザー（例では `laps-reader`）で確かめます。パスワード文字列そのものは画面に表示せず、`PasswordLength` などのメタデータだけを確認します。

```powershell
Import-Module ActiveDirectory
$dn   = (Get-ADDomain).DistinguishedName
$ou   = "OU=Tests,$dn"
$cred = Get-Credential 'AD\laps-reader'
$show = {
    param($c)
    try {
        $a = @{ Identity = 'laps-test01'; ErrorAction = 'Stop' }
        if ($c) { $a.Credential = $c }
        $x = Get-LapsADPassword @a
        if ($x) { $x | Select-Object ComputerName, Account, ExpirationTimestamp, DecryptionStatus, @{n='PasswordLength';e={$_.Password.Length}} | Format-List }
        else { 'Get-LapsADPassword returned nothing (no right to read the password)' }
    } catch { 'Get-LapsADPassword failed: ' + $_.Exception.Message }
}

# [1] 現在の拡張権限保持者を確認
Find-LapsADExtendedRights -Identity $ou | Format-List ObjectDN, ExtendedRightHolders
# [2] 権限のある Domain Admin でメタデータのみ確認
& $show $null
# [3] 権限のない一般ユーザーで確認（空で返る）
& $show $cred
'raw attribute as reader: [' + (Get-ADComputer 'laps-test01' -Credential $cred -Properties 'msLAPS-Password').'msLAPS-Password' + ']'
# [4] 検証 OU へ読み取り権限を付与して再試行
Set-LapsADReadPasswordPermission -Identity $ou -AllowedPrincipals 'AD\laps-reader' | Format-List Status
& $show $cred
# [5] 付与した ACE を削除して再び読み取れないことを確認
$acl = Get-Acl "AD:\$ou"
$acl.Access | Where-Object IdentityReference -like '*laps-reader' | ForEach-Object { [void]$acl.RemoveAccessRule($_) }
Set-Acl "AD:\$ou" $acl
& $show $cred
```

<a id="ch62-screen-verify-61-42" name="ch62-screen-verify-61-42"></a>

![画面62-1b Windows LAPS パスワード読み取り拡張権限の付与前後における Get-LapsADPassword 結果の変化](../images/captures/VERIFY-61-42.png)

**画面62-1b**　Windows LAPS パスワード読み取り拡張権限の付与前後における Get-LapsADPassword 結果の変化

[画面62-1b](#ch62-screen-verify-61-42)の赤枠は、OU に対する LAPS 読み取り拡張権限の有無だけで、同一の一般ユーザーに対する `Get-LapsADPassword` と生属性読み取りの成否が切り替わる様子を示しています。

| 段階 | 画面の表示（赤枠） | 読み方 |
| --- | --- | --- |
| `[1]` 拡張権限の確認 | `ExtendedRightHolders : {NT AUTHORITY\SYSTEM, LAB\Domain Admins, LAB\Enterprise Admins, BUILTIN\Administrators}` | 既定では管理系主体のみが LAPS 読み取り拡張権限を保持しています。 |
| `[2]` Domain Admin での参照 | `ComputerName : laps-test01`、`Account : Administrator`、`ExpirationTimestamp : 2027/01/01 10:44:20`、`DecryptionStatus : NotApplicable`、`PasswordLength : 25` | 権限のある主体は秘密文字列を出さずにメタデータ（25文字のパスワードが格納済みであること）を取得できます。 |
| `[3]` 非特権ユーザー（権限なし） | `Get-LapsADPassword returned nothing (no right to read the password)`、`raw attribute as reader: []` | 拡張権限がない一般ユーザーにはコマンドレットも生の `msLAPS-Password` 属性も空で返ります。 |
| `[4]` `Set-LapsADReadPasswordPermission` 後 | `ComputerName : laps-test01`、`PasswordLength : 25` など `[2]` と同じメタデータ | OU へ読み取り権限を委任すると、同じ一般ユーザーが即座にパスワード メタデータを取得できるようになります。 |
| `[5]` ACE 削除後 | `Get-LapsADPassword returned nothing (no right to read the password)` | 委任 ACE を外すと再び読み取れなくなり、権限回収が即時に反映されることが確かめられます。 |

<a id="ch62-screen-verify-53-02-a-section" name="ch62-screen-verify-53-02-a-section"></a>

#### 4.2.2 加入後の klist tgt（有効期間4時間）

`Protected Users` への追加は対象ユーザーの NTLM 認証を停止させるため、試験用ユーザー `prot01` で実施し、確認後はグループから除外して削除します（[3.1.3節](#ch62-credential-protection-0a24a57)）。

```powershell
# 1. DC 上で試験ユーザーを作成し、Protected Users への追加とログの一時有効化を行う
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$logName = 'Microsoft-Windows-Authentication/ProtectedUserFailures-DomainController'
$origLogEnabled = (Get-WinEvent -ListLog $logName).IsEnabled
$pw = Read-Host -Prompt 'prot01 の試験用パスワードを入力' -AsSecureString
New-ADUser -Name 'prot01' -SamAccountName 'prot01' -UserPrincipalName 'prot01@ad.example.com' -Path $base -AccountPassword $pw -Enabled $true
wevtutil sl $logName /e:true
Add-ADGroupMember -Identity 'Protected Users' -Members 'prot01'
Get-ADGroupMember -Identity 'Protected Users' | Select-Object Name, SamAccountName

# 2. クライアント端末に prot01 でサインインし直し、TGT 有効期間とメンバー サーバー IP 宛て NTLM 接続の拒否を確かめる
klist tgt
$srvIp = (Resolve-DnsName -Name 'srv01.ad.example.com' -Type A | Select-Object -First 1).IPAddress
net use "\\$srvIp\IPC$"

# 3. 認証を処理した DC でイベント 100 を確認し、試験ユーザーとログ設定を元へ戻す
Get-WinEvent -FilterHashtable @{LogName=$logName; Id=100} -MaxEvents 5 | Format-List TimeCreated, Id, Message
Remove-ADGroupMember -Identity 'Protected Users' -Members 'prot01' -Confirm:$false
Remove-ADUser -Identity 'prot01' -Confirm:$false
if (-not $origLogEnabled) { wevtutil sl $logName /e:false }
```

<a id="ch62-screen-verify-53-02-a" name="ch62-screen-verify-53-02-a"></a>

![画面62-2a 加入後の klist tgt（有効期間4時間）](../images/captures/VERIFY-61-02-a.png)

**画面62-2a**　加入後の klist tgt（有効期間4時間）

<a id="ch62-screen-verify-53-02-b" name="ch62-screen-verify-53-02-b"></a>

![画面62-2b Protected Users のメンバーに加えた対象のアカウント](../images/captures/VERIFY-61-02-b.png)

**画面62-2b**　Protected Users のメンバーに加えた対象のアカウント

<a id="ch62-screen-verify-53-02-c" name="ch62-screen-verify-53-02-c"></a>

![画面62-2c 加入後に失敗する IP アドレス指定の net use](../images/captures/VERIFY-61-02-c.png)

**画面62-2c**　加入後に失敗する IP アドレス指定の net use

<a id="ch62-screen-verify-53-02-d" name="ch62-screen-verify-53-02-d"></a>

![画面62-2d DC に記録された NTLM の拒否（イベント 100・イベントのプロパティ General タブ）](../images/captures/VERIFY-61-02-d.png)

**画面62-2d**　DC に記録された NTLM の拒否（イベント 100・イベントのプロパティ General タブ）

加入前の TGT は、`StartTime` が 14:16:50、`EndTime` が翌日の 0:16:50 で有効期間は10時間、`RenewUntil` は7日後であり、ドメインのポリシーの既定のとおりです。IP アドレスで指定した接続は既定で Kerberos が試されず NTLM になりますが[[40]](#ch62-ref-40)、加入前はメンバー サーバー宛ての `net use \\<IPアドレス>\IPC$` が成功します。ここで `Add-ADGroupMember` でこのユーザーを Protected Users に加えると、[画面62-2b](#ch62-screen-verify-53-02-b)のように、Protected Users の Members にこのユーザーが加わります（加入前は空でした）。サインインし直した後の[画面62-2a](#ch62-screen-verify-53-02-a)では、`StartTime` が 14:22:39、`EndTime` と `RenewUntil` がどちらも 18:22:39 になり、TGT は4時間で切れて更新もできません。Protected Users のメンバーでは、TGT の有効期間と更新の上限が240分に固定されるためです[[39]](#ch62-ref-39)。

加入後に同じ IP アドレス指定の `net use` を実行すると、[画面62-2c](#ch62-screen-verify-53-02-c)のように `System error 1327 has occurred.`（`Account restrictions are preventing this user from signing in.`）で失敗し、続く `net use` の一覧は空になります。メンバー サーバーは NTLM の検証をドメインの DC に渡すので、拒否は DC のログに残ります。DC のイベント ビューアー（`eventvwr.msc`）で `Applications and Services Logs` → `Microsoft` → `Windows` → `Authentication` → `ProtectedUserFailures-DomainController` を開き、次の XPath 1.0 でイベント `100` を抽出します。

```xml
<!-- ProtectedUserFailures-DomainController ログ：イベント 100 を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Microsoft-Windows-Authentication/ProtectedUserFailures-DomainController">
    <Select Path="Microsoft-Windows-Authentication/ProtectedUserFailures-DomainController">*[System[(EventID=100)]]</Select>
  </Query>
</QueryList>
```

[画面62-2d](#ch62-screen-verify-53-02-d)は、その `ProtectedUserFailures-DomainController` ログから開いたイベント `100` のイベントのプロパティ（`General` タブ）で、`2026/11/11 14:24:31` に1件記録されています。メッセージは `NTLM authentication failed because the account was a member of the Protected User group.` で、`Account Name` はこのユーザー、`Device Name: CLIENT01`、`Error Code: 0xC000006E` です。このログは既定で無効なので、DC で有効にしておきます[[34]](#ch62-ref-34)[[39]](#ch62-ref-39)。DC 側の NTLM の拒否は、ドメインの機能レベルが Windows Server 2012 R2 以上で働きます[[34]](#ch62-ref-34)。加入前に通った NTLM が拒否され、TGT が4時間で切れることから、Protected Users が再利用できる資格情報（NTLM、長い TGT）を断つことが分かります。

<a id="ch62-observe-kerberos-protection" name="ch62-observe-kerberos-protection"></a>

### 4.3 Kerberos チケットの暗号方式、事前認証、鍵の更新状態を確認する

[Kerberos の保護](#ch62-kerberos-protection)を調べるため、サービス アカウント側の暗号設定（`msDS-SupportedEncryptionTypes`）が RC4 のみか AES 対応かで発行されるチケットとイベント `4769` がどう変わるか（[3.2.2節](#ch62-kerberos-protection-b72ce35)）、および `krbtgt` の鍵バージョン（[3.2.3節](#ch62-kerberos-protection-47e5cfe)）を確かめます。

<a id="ch62-screen-verify-53-03-a-section" name="ch62-screen-verify-53-03-a-section"></a>

#### 4.3.1 klist で見たチケットの暗号（AES256 と RC4）

```powershell
# 1. DC 上で RC4 のみを許可した試験用サービスアカウント svc-rc4 を作成する
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'svc-rc4' -SamAccountName 'svc-rc4' -Path 'OU=Tests,DC=ad,DC=example,DC=com' -AccountPassword $pw -Enabled $true -KerberosEncryptionType RC4
Set-ADUser -Identity 'svc-rc4' -ServicePrincipalNames @{Add='HTTP/rc4.ad.example.com'}

# 2. クライアント端末でサービス チケットを取得して暗号方式を確認する
klist purge
klist get cifs/srv01.ad.example.com
klist get HTTP/rc4.ad.example.com

# 3. 確認後、DC 上で試験用サービスアカウントを削除する
Remove-ADUser -Identity 'svc-rc4' -Confirm:$false
```

<a id="ch62-screen-verify-53-03-a" name="ch62-screen-verify-53-03-a"></a>

![画面62-3a klist で見たチケットの暗号（AES256 と RC4）](../images/captures/VERIFY-61-03-a.png)

**画面62-3a**　klist で見たチケットの暗号（AES256 と RC4）

ドメインの一般ユーザーがクライアントで `klist purge` の後に `cifs/srv01...` と `HTTP/rc4...` のサービス チケットを取得し、DC のイベント ビューアー（`Security` ログ）でイベント `4769` のイベントのプロパティ（`General` タブ）と、2つのアカウントの `msDS-SupportedEncryptionTypes` を確認すると、[画面62-3a](#ch62-screen-verify-53-03-a)〜[画面62-3d](#ch62-screen-verify-53-03-d)のようになります。`svc-rc4` は `HTTP/rc4...` の SPN を持ち、`-KerberosEncryptionType RC4` で RC4 だけを許可したサービス アカウントです。[画面62-3a](#ch62-screen-verify-53-03-a)の `klist` では、`cifs/srv01…` のチケットが `AES-256-CTS-HMAC-SHA1-96`、`HTTP/rc4…` が `RSADSI RC4-HMAC(NT)` で、どちらも同じ KDC（`DC01`）が発行しています。イベント ビューアーで `4769` を絞り込む XPath 1.0 は次のとおりです。

```xml
<!-- Security ログ：サービス チケット要求（イベント 4769）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4769)]]</Select>
  </Query>
</QueryList>
```

<a id="ch62-screen-verify-53-03-b" name="ch62-screen-verify-53-03-b"></a>

![画面62-3b メンバー サーバー宛てのイベント 4769（0x12・イベントのプロパティ General タブ）](../images/captures/VERIFY-61-03-b.png)

**画面62-3b**　メンバー サーバー宛てのイベント 4769（0x12・イベントのプロパティ General タブ）

[画面62-3b](#ch62-screen-verify-53-03-b)は `DC01` で記録された `SRV01$` 宛ての `4769`（`2026/12/01 17:09:34`）のイベントのプロパティ（`General` タブ）です。`Ticket Encryption Type` と `Session Encryption Type` がともに `0x12`、`Failure Code` が `0x0` で、Service の `MSDS-SupportedEncryptionTypes` は `0x1C (RC4, AES128-SHA96, AES256-SHA96)`、`Advertized Etypes` は `AES256-CTS-HMAC-SHA1-96`、`AES128-CTS-HMAC-SHA1-96`、`RC4-HMAC-NT` などが並びます。

<a id="ch62-screen-verify-53-03-c" name="ch62-screen-verify-53-03-c"></a>

![画面62-3c svc-rc4 宛てのイベント 4769（0x17・イベントのプロパティ General タブ）](../images/captures/VERIFY-61-03-c.png)

**画面62-3c**　svc-rc4 宛てのイベント 4769（0x17・イベントのプロパティ General タブ）

[画面62-3c](#ch62-screen-verify-53-03-c)は、検証用ドメインの一般ユーザー（画面上の `Account Name` は `rc4-req01`）がクライアント（`::ffff:10.10.10.190`）から `svc-rc4`（`Service ID: S-1-5-21-...-1532`）宛てに要求した `4769`（`2026/12/01 22:18:53`）のイベントのプロパティ（`General` タブ）です。`Advertized Etypes` には `AES256-CTS-HMAC-SHA1-96, AES128-CTS-HMAC-SHA1-96, RC4-HMAC-NT` が並んでいるにもかかわらず、サービス側の `Service MSDS-SupportedEncryptionTypes` が `0x4 (RC4)` のみであるため、`Ticket Encryption Type` と `Session Encryption Type` がともに `0x17`（`Failure Code: 0x0`）になっています。`Available Keys` には `RC4, AES128-SHA96, AES256-SHA96, AES128-SHA256, AES256-SHA384` が並びますが、これはアカウントが AD に持つ鍵の一覧を示すにすぎません。

<a id="ch62-screen-verify-53-03-d" name="ch62-screen-verify-53-03-d"></a>

![画面62-3d 2つのアカウントの msDS-SupportedEncryptionTypes](../images/captures/VERIFY-61-03-d.png)

**画面62-3d**　2つのアカウントの msDS-SupportedEncryptionTypes

[画面62-3d](#ch62-screen-verify-53-03-d)の属性値は `srv01` が 28（0x1C）、`svc-rc4` が 4 です。サービス アカウントの暗号設定と Kerberoasting 対策のオン／オフによる違いを整理すると、次の表のようになります。

| 対策・設定の状態 | `msDS-SupportedEncryptionTypes` | 発行されるチケット暗号（`klist` / `4769`） | Kerberoasting に対する耐性 |
| --- | --- | --- | --- |
| **対策オフ（RC4 のみ許可＋手動パスワード）** | `4`（`0x4`：RC4 のみ） | `RC4-HMAC`（`TicketEncryptionType : 0x17`） | 弱い暗号かつ人手管理の短いパスワードだとオフライン解読の標的になりやすい |
| **対策オン（AES256 対応＋長いランダム鍵または gMSA）** | `24`（`0x18`：AES128/256）または `28`（`0x1C`） | `AES-256`（`TicketEncryptionType : 0x12`） | 暗号強度が上がり、gMSA にすると長いランダムな鍵が自動で更新されるため、オフラインでの推測が現実的でなくなる |

<a id="ch62-screen-verify-53-04-a-section" name="ch62-screen-verify-53-04-a-section"></a>

#### 4.3.2 krbtgt と RODC 用の krbtgt_29876（PasswordLastSet とキー バージョン）

```powershell
Get-ADUser -Filter 'Name -like "krbtgt*"' -Properties PasswordLastSet, msDS-KeyVersionNumber | Format-Table Name, PasswordLastSet, msDS-KeyVersionNumber -AutoSize
Get-ADComputer -Identity rodc01 -Properties msDS-KrbTgtLink | Format-List Name, msDS-KrbTgtLink
```

<a id="ch62-screen-verify-53-04-a" name="ch62-screen-verify-53-04-a"></a>

![画面62-4a krbtgt と RODC 用の krbtgt_29876（PasswordLastSet とキー バージョン）](../images/captures/VERIFY-61-04-a.png)

**画面62-4a**　krbtgt と RODC 用の krbtgt_29876（PasswordLastSet とキー バージョン）

`Get-ADUser -Filter 'Name -like "krbtgt*"'` で krbtgt アカウントのパスワードの設定日時とキー バージョン番号を読み、`Get-ADComputer -Identity rodc01 -Properties msDS-KrbTgtLink` で RODC に結び付いたアカウントを調べると、[画面62-4a](#ch62-screen-verify-53-04-a)のようになります。`krbtgt` は `PasswordLastSet` が 2026/11/08 11:13:36、`msDS-KeyVersionNumber` が 2、`krbtgt_29876` は `PasswordLastSet` が 2026/11/11 10:25:41、`msDS-KeyVersionNumber` が 1 です。`RODC01` の `msDS-KrbTgtLink` は `CN=Users` 配下の `krbtgt_29876` の識別名を返し、RODC が専用の `krbtgt_29876` に結び付いていることが分かります。

<a id="ch62-screen-verify-53-04-b" name="ch62-screen-verify-53-04-b"></a>

![画面62-4b Users コンテナーの krbtgt と krbtgt_29876](../images/captures/VERIFY-61-04-b.png)

**画面62-4b**　Users コンテナーの krbtgt と krbtgt_29876

[画面62-4b](#ch62-screen-verify-53-04-b)は dsa.msc の `Users` コンテナーを開いたところで、`krbtgt` と `krbtgt_29876` が別のユーザー オブジェクトとして並び、どちらも `Description` は `Key Distribution Center …` で始まります。RODC が使う krbtgt は、書き込み可能な DC が共有する `krbtgt` とは別のアカウントなので、リセットの計画も別に立てます（[第31章 2.10.4節](31-kerberos.md#ch31-names-transport-and-time-2487f67)）。`PasswordLastSet` と `msDS-KeyVersionNumber` はパスワードを変えると更新されるので、リセットの前後で比べる基準になります。

<a id="ch62-observe-roasting-inventory" name="ch62-observe-roasting-inventory"></a>

#### 4.3.3 事前認証不要・SPN 設定アカウントの棚卸しと 4768 の PreAuthType を確認する

AS-REP roasting と Kerberoasting（[3.2.1節](#ch62-kerberos-protection-5050fba)）の前提となる属性（`DoesNotRequirePreAuth`・`servicePrincipalName`・暗号種・`PasswordLastSet`）の棚卸し結果と、DC のイベント ビューアーで見た Security ログのイベント **`4768`**（TGT 要求）を並べて確かめます。

DC でイベント ビューアー（`eventvwr.msc`）を開き、`Windows Logs` → `Security`（Windows ログ → セキュリティ）を選びます。右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に **`4768`**（XPath 1.0 では `*[System[(EventID=4768)]]`）を指定し、対象イベントのプロパティ（`General` タブ）を開くと、Kerberos 事前認証の種別（`Pre-Authentication Type`）やチケット暗号方式（`Ticket Encryption Type`）を確認できます。

<a id="ch62-screen-verify-53-12" name="ch62-screen-verify-53-12"></a>

![画面62-5 Security ログの TGT 要求（イベント 4768・イベントのプロパティ General タブ）](../images/captures/VERIFY-61-12.png)

**画面62-5**　Security ログの TGT 要求（イベント 4768・イベントのプロパティ General タブ）

[画面62-5](#ch62-screen-verify-53-12)に記録されたイベント `4768`（`2026/12/01 21:59:04`）の主な項目は次の表のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / ソース | `Security` / `Security-Auditing`（`Microsoft-Windows-Security-Auditing`） | DC の Kerberos 認証サービス監査ログ |
| イベント ID / タスク | **`4768`** / `Kerberos Authentication Service`（`Audit Success`） | TGT が要求された記録 |
| `Account Name` / `Client Address` | `MSOL_3d24e8808abc` / `::ffff:10.10.10.21` | どのアカウントがどの IP から TGT を要求したか |
| `Service Name` | `krbtgt` | TGT 発行対象（KDC の `krbtgt` サービス） |
| `Ticket Encryption Type` / `Pre-Authentication EncryptionType` | `0x12` / `0x12` | TGT 本体・事前認証ともに AES256-CTS-HMAC-SHA1-96 を使用 |
| `Pre-Authentication Type` | **`2`**（`PA-ENC-TIMESTAMP`）。事前認証不要アカウントは **`0`** | `0` が現れた場合は AS-REP roasting の標的になり得るアカウントが TGT を取得しているサイン |

あわせて AD 側の属性を棚卸しする補助コマンドと、AS-REP roasting 対策（`DoesNotRequirePreAuth`）のオン／オフによる動作の違いは次のとおりです。

```powershell
# 事前認証不要（AS-REP roasting 対象）と SPN 付きユーザー（Kerberoasting 対象）の棚卸し
Get-ADUser -Filter 'DoesNotRequirePreAuth -eq $true' -Properties DoesNotRequirePreAuth,PasswordLastSet | Format-Table SamAccountName,DoesNotRequirePreAuth,PasswordLastSet -AutoSize
Get-ADUser -LDAPFilter '(servicePrincipalName=*)' -Properties servicePrincipalName,msDS-SupportedEncryptionTypes,PasswordLastSet | Select-Object SamAccountName,@{n='SPNs';e={$_.servicePrincipalName.Count}},@{n='Enc';e={$_.'msDS-SupportedEncryptionTypes'}},PasswordLastSet | Format-Table -AutoSize
```

| `DoesNotRequirePreAuth` の状態 | 事前認証なし AS-REQ の扱い | DC のイベント `4768` の `Pre-Authentication Type` |
| --- | --- | --- |
| **オフ（`$false`：既定・安全）** | 事前認証なしの要求には `KDC_ERR_PREAUTH_REQUIRED` を返し、暗号化 AS-REP を渡さない | 正常認証時は **`2`**（パスワード鍵で時刻を暗号化する標準事前認証） |
| **オン（`$true`：脆弱な例外設定）** | 事前認証なしでパスワード鍵により暗号化された AS-REP を返してしまい、AS-REP roasting が成立する | **`0`**（事前認証なし）で記録される |

検証環境で動作差を確かめる場合は、一時テストユーザーに `Set-ADAccountControl -DoesNotRequirePreAuth $true` を設定して `4768` の `Pre-Authentication Type` が `0` になることを確認し、直後に `$false` へ戻すか、テストユーザーを削除してください。

<a id="ch62-observe-kerberos-enctype-ad-vs-policy" name="ch62-observe-kerberos-enctype-ad-vs-policy"></a>

#### 4.3.4 msDS-SupportedEncryptionTypes とローカル ポリシーの暗号設定を比較する

メンバー サーバーの AD コンピューター オブジェクト側の `msDS-SupportedEncryptionTypes` 属性と、サーバーローカルのグループ ポリシーのレジストリ値 `Kerberos\Parameters\SupportedEncryptionTypes`（[2.1.3節](#ch62-incident-spread-536e778)、[3.2.2節](#ch62-kerberos-protection-b72ce35)）を並べて確かめます。

```powershell
Import-Module ActiveDirectory; Get-ADComputer srv01 -Properties msDS-SupportedEncryptionTypes | Format-List Name,msDS-SupportedEncryptionTypes
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters' -ErrorAction SilentlyContinue | Select-Object SupportedEncryptionTypes | Format-List
```

<a id="ch62-screen-verify-53-18" name="ch62-screen-verify-53-18"></a>

![画面62-6 メンバー サーバーの AD 側 msDS-SupportedEncryptionTypes とポリシー側 SupportedEncryptionTypes](../images/captures/VERIFY-61-18.png)

**画面62-6**　メンバー サーバーの AD 側 msDS-SupportedEncryptionTypes とポリシー側 SupportedEncryptionTypes

[画面62-6](#ch62-screen-verify-53-18)の上段では AD 上の `SRV01` の `msDS-SupportedEncryptionTypes` が `28`（`0x1C`＝RC4・AES128・AES256）であり、下段ではローカル ポリシー キー `Kerberos\Parameters` が未構成（出力なし）になっています。ローカルまたは GPO で `Network security: Configure encryption types allowed for Kerberos` を構成すると、下段のレジストリ値が作られます。Netlogon はこの値を、AD 上のコンピューター オブジェクトの `msDS-SupportedEncryptionTypes` へ反映します。暗号の制限を切り分けるときは、AD 属性とホスト側ポリシーの両方を照合します。

続いて、サービス アカウント側の `msDS-SupportedEncryptionTypes` を `4`（RC4 のみ）から `24`（AES128 + AES256）へ切り替えたときに、クライアント側の `klist` と DC 側のイベント `4769`（`Ticket Encryption Type`）がどう変わるかを確かめます。

```powershell
Import-Module ActiveDirectory
$u  = 'svc-enc'
$t0 = Get-Date
$e  = 'msDS-SupportedEncryptionTypes'
$kt = {
    param($spn)
    klist get $spn | Out-Null
    klist | Select-String -Pattern "Server: $spn" -Context 0, 1 |
        ForEach-Object { ($_.Line.Trim()), ($_.Context.PostContext | ForEach-Object { $_.Trim() }) }
}
$ev = {
    Start-Sleep 3
    Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4769; StartTime = $t0 } -ErrorAction SilentlyContinue |
        Where-Object { $_.Message -match "Service Name:\s+$u" } | Sort-Object TimeCreated |
        ForEach-Object { '{0} 4769 (Security log on DC01): {1}' -f $_.TimeCreated.ToString('HH:mm:ss'), (($_.Message -split "`r?`n" | Where-Object { $_ -match 'Ticket Encryption Type' } | ForEach-Object { $_.Trim() }) -join ' ') }
}
setspn -S HTTP/enc-rc4.ad.example.com $u | Out-Null
setspn -S HTTP/enc-aes.ad.example.com $u | Out-Null

# [1] msDS-SupportedEncryptionTypes = 4（RC4 のみ）
Set-ADUser $u -Replace @{ $e = 4 }; (Get-ADUser $u -Properties $e).$e
& $kt 'HTTP/enc-rc4.ad.example.com'; & $ev

# [2] msDS-SupportedEncryptionTypes = 24（AES128 + AES256）
Set-ADUser $u -Replace @{ $e = 24 }; (Get-ADUser $u -Properties $e).$e
& $kt 'HTTP/enc-aes.ad.example.com'; & $ev
```

<a id="ch62-screen-verify-61-43" name="ch62-screen-verify-61-43"></a>

![画面62-6b msDS-SupportedEncryptionTypes の 4 と 24 の切り替えによるサービス チケットの暗号化の種類とイベント 4769 の変化](../images/captures/VERIFY-61-43.png)

**画面62-6b**　msDS-SupportedEncryptionTypes の 4 と 24 の切り替えによるサービス チケットの暗号化の種類とイベント 4769 の変化

[画面62-6b](#ch62-screen-verify-61-43)の赤枠では、同じサービス アカウントに対する TGS 要求でも、`msDS-SupportedEncryptionTypes` の値によって KDC が発行するチケットの暗号化の種類が RC4（`0x17`）から AES-256（`0x12`）へ切り替わっています。

| 段階 | 設定値 | 画面の表示（赤枠） | 読み方 |
| --- | --- | --- | --- |
| `[1]` RC4 のみ許可 | `msDS-SupportedEncryptionTypes = 4` | `KerbTicket Encryption Type: RSADSI RC4-HMAC(NT)`、`14:16:30 4769 (Security log on DC01): Ticket Encryption Type: 0x17` | KDC はアカウントが RC4 のみ対応していると判断し、`0x17`（RC4-HMAC）のサービス チケットを発行します。 |
| `[2]` AES128 + AES256 | `msDS-SupportedEncryptionTypes = 24` | `KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96`、`14:16:43 4769 (Security log on DC01): Ticket Encryption Type: 0x12` | AES を許可すると KDC は最も強い `0x12`（AES-256）を選び、Kerberoasting のオフライン解析耐性が高い暗号化の種類へ切り替わります。 |

<a id="ch62-observe-ntlm-protection" name="ch62-observe-ntlm-protection"></a>

### 4.4 SMB 署名など認証経路の保護設定を確認する

認証経路を保護する設定の例として、DC・メンバー サーバー・クライアントの SMB 署名の状態を確認します。[認証経路ごとの保護](#ch62-ntlm-protection)では要求する側（送信）と受け入れる側（受信）で既定値が異なるため、ホストごとに双方の設定を読み取ります。

<a id="ch62-screen-verify-53-05-a-section" name="ch62-screen-verify-53-05-a-section"></a>

#### 4.4.1 DC・メンバー サーバー・クライアントの SMB 署名の設定

管理対象の各端末で、受信側と送信側の署名設定を調べる読み取りの確認例です。表示されるのは端末の設定であり、個別の接続で署名を使用したことを示す出力ではありません。

```powershell
Get-SmbServerConfiguration | Select-Object RequireSecuritySignature, EnableSecuritySignature
Get-SmbClientConfiguration | Select-Object RequireSecuritySignature, EnableSecuritySignature
```

<a id="ch62-screen-verify-53-05-a" name="ch62-screen-verify-53-05-a"></a>

![画面62-7a DC の SMB 署名の設定](../images/captures/VERIFY-61-05-a.png)

**画面62-7a**　DC の SMB 署名の設定

<a id="ch62-screen-verify-53-05-b" name="ch62-screen-verify-53-05-b"></a>

![画面62-7b メンバー サーバーの SMB 署名の設定](../images/captures/VERIFY-61-05-b.png)

**画面62-7b**　メンバー サーバーの SMB 署名の設定

<a id="ch62-screen-verify-53-05-c" name="ch62-screen-verify-53-05-c"></a>

![画面62-7c Windows 11 クライアントの SMB 署名の設定](../images/captures/VERIFY-61-05-c.png)

**画面62-7c**　Windows 11 クライアントの SMB 署名の設定

DC、メンバー サーバー、Windows 11 のクライアントの管理者 PowerShell で、`Get-SmbServerConfiguration`（受信側）と `Get-SmbClientConfiguration`（送信側）の `RequireSecuritySignature` と `EnableSecuritySignature` を確認すると、[画面62-7a](#ch62-screen-verify-53-05-a)〜[画面62-7c](#ch62-screen-verify-53-05-c)のようになります。各画面の先頭には、ホスト名と OS のバージョン（`Win32_OperatingSystem` の `Caption`、`Version`、`BuildNumber`）を表示しています。以下の値は `Require` と `Enable` の順で並びます。ドメイン コントローラー（Windows Server 2025 Datacenter、10.0.26100）は役割として受信側も要求するため、受信側・送信側とも `True` / `True` になります。メンバー サーバー（Windows Server 2025 Datacenter、10.0.26100）は OS の既定どおり送信側だけを要求しており、受信側が `False` / `False`、送信側が `True` / `True` です。クライアント端末（Windows 11 Enterprise、10.0.26300）は受信側が `True` / `False`、送信側が `True` / `True` です。SMB 2 以降では `EnableSecuritySignature` が無視され、`RequireSecuritySignature` だけで判定されるため[[17]](#ch62-ref-17)、送受信とも署名が強制されます。

SMB 署名の必須化（`RequireSecuritySignature`）のオン／オフで NTLM リレー耐性は次のように変わります。

| 受信側（サーバー）の `RequireSecuritySignature` | 署名なし SMB 接続の扱い | NTLM リレー攻撃への影響 |
| --- | --- | --- |
| **オフ（`False`：一般メンバー サーバーの既定）** | 接続先サーバーが署名を要求しないため、署名なしの接続でもセッション成立 | 攻撃者が中継した NTLM 認証がそのまま通る余地が残る |
| **オン（`True`：DC や署名必須 GPO 適用後）** | 署名のない接続を拒否（`Get-SmbConnection` で `Signed : True`、設定組み合わせ別の実測は[第60章 4.2.2節](60-privileged-access.md#ch60-screen-verify-60-20)の `[C]`） | セッション鍵を知らない中継者による SMB への NTLM リレーを遮断できる |

<a id="ch62-observe-smb-signing-conn" name="ch62-observe-smb-signing-conn"></a>

#### 4.4.2 Get-SmbConnection で個々の SMB 接続の署名・方言を確認する

端末側の署名ポリシー設定（[3.3節](#ch62-ntlm-protection)、[4.4.1節](#ch62-screen-verify-53-05-a-section)）だけでなく、DC の `SYSVOL` 共有へ実際に張られた SMB セッションの方言（`Dialect`）、署名（`Signed`）、暗号化（`Encrypted`）の状態を、`Get-SmbConnection` で確かめます。

```powershell
dir \\dc01.ad.example.com\SYSVOL | Out-Null
Get-SmbConnection | Format-Table ServerName,ShareName,Dialect,Signed,Encrypted,UserName -AutoSize
```

<a id="ch62-screen-verify-53-13" name="ch62-screen-verify-53-13"></a>

![画面62-8 SYSVOL 接続時の Get-SmbConnection による Dialect・Signed・Encrypted 表示](../images/captures/VERIFY-61-13.png)

**画面62-8**　SYSVOL 接続時の Get-SmbConnection による Dialect・Signed・Encrypted 表示

[画面62-8](#ch62-screen-verify-53-13)では、対象 DC の `IPC$` と `SYSVOL` の両セッションとも `Dialect` が `3.1.1`、`Signed` が `True`、`Encrypted` が `False` になっています。`Signed : True` は、ネゴシエーションの結果、この接続でパケット署名が有効に働いていることを示します。`Encrypted : False` は、共有ごとの SMB 暗号化が有効でないことを示します。完全性は署名で保護されますが、ペイロード自体は暗号化されていません。

<a id="ch62-observe-detection-and-correlation" name="ch62-observe-detection-and-correlation"></a>

### 4.5 グループ・ディレクトリ変更と RBCD の記録条件を確認する

[イベントを突き合わせる](#ch62-detection-and-correlation)には、まずどの設定のもとで何が記録されたかを把握します。グループの種類によるイベントの違い（[2.3.3節](#ch62-detection-and-correlation-2150750)）と、OU の変更が記録される条件（[2.3.4節](#ch62-detection-and-correlation-ee228a9)）を確かめます。検証用のグループや OU への変更は試験オブジェクトに限定し、確認後に削除・復元します。

<a id="ch62-screen-verify-53-07-a-section" name="ch62-screen-verify-53-07-a-section"></a>

#### 4.5.1 グループの種類ごとの追加のイベント（4728・4732・4756）

セキュリティ グループへメンバーを追加・削除した記録を確認するには、イベント ビューアー（`eventvwr.msc`）で `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開きます。右ペインの `Filter Current Log`（現在のログをフィルター）から XML タブで次の XPath 1.0 を指定すると、追加（`4728`・`4732`・`4756`）と削除（`4729`・`4733`・`4757`）をまとめて抽出できます。

```xml
<!-- Security ログ：グループ追加・削除（4728/4732/4756/4729/4733/4757）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4728 or EventID=4732 or EventID=4756 or EventID=4729 or EventID=4733 or EventID=4757)]]</Select>
  </Query>
</QueryList>
```

<a id="ch62-screen-verify-53-07-a" name="ch62-screen-verify-53-07-a"></a>

イベント ビューアーの Security ログに記録されるグループ種別ごとのイベント ID と主な欄の対応は次の表のとおりです。

| イベント ID（追加 / 削除） | ログ名 / タスクカテゴリ | ソース | 対象のグループ種別 | 主な記録内容と読み方 |
| --- | --- | --- | --- | --- |
| **`4728`** / `4729` | `Security` / `Security Group Management` | `Security-Auditing`（`Microsoft-Windows-Security-Auditing`） | グローバル セキュリティ グループ | `A member was added to a security-enabled global group.`（[画面62-9a](#ch62-screen-verify-53-07-b)）。`Subject`（操作者）、`Member`（追加されたメンバーの SID／名）、`Group`（追加先のグループ）を確認する |
| **`4732`** / `4733` | `Security` / `Security Group Management` | `Security-Auditing`（`Microsoft-Windows-Security-Auditing`） | ローカル / ドメインローカル セキュリティ グループ | `A member was added to a security-enabled local group.`。メンバー サーバー上のローカル `Administrators` 追加や AD の `BUILTIN\Administrators` 追加も `4732` で記録される |
| `4756` / `4757` | `Security` / `Security Group Management` | `Security-Auditing`（`Microsoft-Windows-Security-Auditing`） | ユニバーサル セキュリティ グループ | `Enterprise Admins` や `Schema Admins` などの変更。詳細欄の `Group` 見出しが `Account Name`／`Account Domain` になる点に注意する |

DC 上で試験ユーザー `audit01` をグローバル（`GG-Audit`）、ドメインローカル（`DL-Audit`）、ユニバーサル（`UG-Audit`）の3つのセキュリティ グループへ追加してから削除し、詳細欄と削除イベントを比較すると、[画面62-9a](#ch62-screen-verify-53-07-b)〜[画面62-9c](#ch62-screen-verify-53-07-d)のようになります。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
try {
    New-ADOrganizationalUnit -Name 'AuditGrp' -Path $base -ProtectedFromAccidentalDeletion $false
    New-ADUser -Name 'audit01' -SamAccountName 'audit01' -Path "OU=AuditGrp,$base" -AccountPassword $pw -Enabled $true
    New-ADGroup -Name 'GG-Audit' -GroupScope Global -GroupCategory Security -Path $base
    New-ADGroup -Name 'DL-Audit' -GroupScope DomainLocal -GroupCategory Security -Path $base
    New-ADGroup -Name 'UG-Audit' -GroupScope Universal -GroupCategory Security -Path $base
    foreach ($g in 'GG-Audit','DL-Audit','UG-Audit') {
        Add-ADGroupMember -Identity $g -Members 'audit01'
        Remove-ADGroupMember -Identity $g -Members 'audit01' -Confirm:$false
    }
    Get-WinEvent -FilterHashtable @{LogName='Security'; ProviderName='Microsoft-Windows-Security-Auditing'; Id=4728,4732,4756,4729,4733,4757} -MaxEvents 12 |
        Select-Object TimeCreated, Id | Format-Table -AutoSize
} finally {
    foreach ($g in 'GG-Audit','DL-Audit','UG-Audit') { Remove-ADGroup -Identity $g -Confirm:$false -ErrorAction SilentlyContinue }
    Remove-ADUser -Identity 'audit01' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity "OU=AuditGrp,$base" -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch62-screen-verify-53-07-b" name="ch62-screen-verify-53-07-b"></a>

![画面62-9a イベント 4728 の詳細（グローバル グループ・イベントのプロパティ General タブ）](../images/captures/VERIFY-61-07-b.png)

**画面62-9a**　イベント 4728 の詳細（グローバル グループ・イベントのプロパティ General タブ）

[画面62-9a](#ch62-screen-verify-53-07-b)の `4728`（`2026/12/01 21:41:07`、`A member was added to a security-enabled global group.`）はイベントのプロパティ（`General` タブ）で、`Subject` が変更を実行した主体（画面では DC のコンピューター アカウント `DC01$`）、`Member` の `Account Name` が追加されたメンバー `CN=audit01,OU=AuditGrp,OU=Tests,…`、`Group` の欄が追加先を示す `Security ID`／`Group Name`（`GG-Audit`）／`Group Domain` であり、4732 も同じ欄の構成です。

<a id="ch62-screen-verify-53-07-c" name="ch62-screen-verify-53-07-c"></a>

![画面62-9b イベント 4756 の詳細（ユニバーサル グループ・イベントのプロパティ General タブ）](../images/captures/VERIFY-61-07-c.png)

**画面62-9b**　イベント 4756 の詳細（ユニバーサル グループ・イベントのプロパティ General タブ）

[画面62-9b](#ch62-screen-verify-53-07-c)の `4756`（`2026/12/01 21:41:11`、`UG-Audit`、`CN=audit01,OU=AuditGrp,OU=Tests,…`）はイベントのプロパティ（`General` タブ）で、`Group:` 配下の見出しが `Group Name` ではなく `Account Name`／`Account Domain` になっています。

<a id="ch62-screen-verify-53-07-d" name="ch62-screen-verify-53-07-d"></a>

![画面62-9c イベント ビューアーで絞り込んだメンバー削除イベントの一覧（4729・4733・4757）](../images/captures/VERIFY-61-07-d.png)

**画面62-9c**　イベント ビューアーで絞り込んだメンバー削除イベントの一覧（4729・4733・4757）

[画面62-9c](#ch62-screen-verify-53-07-d)はイベント ビューアーのフィルター結果一覧で、メンバーの削除が `21:41:16`（`4729`）、`21:41:18`（`4733`）、`21:41:20`（`4757`）とグループ種別ごとに別の ID で記録されています。これらは Security Group Management の監査（成功）で記録されます。種類ごとに ID が違い、4756 では欄の見出しまで違うので、1つの ID や欄の名前だけで読む検知は、ほかの種類のグループの変更を見落とします。`Group` と `Member` の欄は、種類ごとの見出しに合わせて確認します。

<a id="ch62-observe-ds-access-changes-auditpol" name="ch62-observe-ds-access-changes-auditpol"></a>
<a id="ch62-screen-verify-53-08-a-section" name="ch62-screen-verify-53-08-a-section"></a>

#### 4.5.2 Directory Service Changes の監査と OU の SACL

DC 上で監査設定を退避したうえで `Directory Service Changes` を有効化し、試験 OU（`OU=Auditing,OU=Tests,...`）へ SACL の追加と `dsacls` による DACL 変更を行ってイベント `5136` を確認します。確認後に試験 OU を削除し、監査設定を元へ戻します。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou   = "OU=Auditing,$base"
auditpol /get /subcategory:'Directory Service Access','Directory Service Changes' | Select-Object -First 12
auditpol /backup /file:"$env:TEMP\audit-ou-sacl.csv" | Out-Null
try {
    auditpol /set /subcategory:'Directory Service Changes' /success:enable | Out-Null
    if (-not (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$ou'" -ErrorAction SilentlyContinue)) {
        New-ADOrganizationalUnit -Name 'Auditing' -Path $base -ProtectedFromAccidentalDeletion:$false
    }
    $acl = Get-Acl -Path "AD:$ou" -Audit
    $everyone = New-Object System.Security.Principal.SecurityIdentifier 'S-1-1-0'
    $rights = [System.DirectoryServices.ActiveDirectoryRights]::WriteProperty -bor
              [System.DirectoryServices.ActiveDirectoryRights]::WriteDacl -bor
              [System.DirectoryServices.ActiveDirectoryRights]::WriteOwner
    $rule = New-Object System.DirectoryServices.ActiveDirectoryAuditRule(
        $everyone, $rights, [System.Security.AccessControl.AuditFlags]::Success,
        [System.DirectoryServices.ActiveDirectorySecurityInheritance]::All
    )
    $acl.AddAuditRule($rule)
    Set-Acl -Path "AD:$ou" -AclObject $acl
    dsacls $ou /G "AD\Domain Users:GR" | Select-Object -First 12
    Get-WinEvent -FilterHashtable @{LogName='Security'; ProviderName='Microsoft-Windows-Security-Auditing'; Id=5136} -MaxEvents 6 |
        Select-Object TimeCreated, Id | Format-Table -AutoSize
} finally {
    Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
    auditpol /restore /file:"$env:TEMP\audit-ou-sacl.csv" | Out-Null
    Remove-Item "$env:TEMP\audit-ou-sacl.csv" -Force -ErrorAction SilentlyContinue
}
```

<a id="ch62-screen-verify-53-08-a" name="ch62-screen-verify-53-08-a"></a>

![画面62-10 Directory Service Changes の監査と OU の SACL](../images/captures/VERIFY-61-08-a.png)

**画面62-10**　Directory Service Changes の監査と OU の SACL

<a id="ch62-screen-verify-53-17" name="ch62-screen-verify-53-17"></a>

![画面62-11 ドメイン コントローラーの auditpol（Directory Service Access・Directory Service Changes）](../images/captures/VERIFY-61-17.png)

**画面62-11**　ドメイン コントローラーの auditpol（Directory Service Access・Directory Service Changes）

<a id="ch62-screen-verify-53-08-b" name="ch62-screen-verify-53-08-b"></a>

![画面62-12a dsacls で Domain Users に読み取りを許可](../images/captures/VERIFY-61-08-b.png)

**画面62-12a**　dsacls で Domain Users に読み取りを許可

<a id="ch62-screen-verify-53-08-c-del" name="ch62-screen-verify-53-08-c-del"></a>

![画面62-12b nTSecurityDescriptor のイベント 5136（Value Deleted・イベントのプロパティ General タブ）](../images/captures/VERIFY-61-08-c-del.png)

**画面62-12b**　nTSecurityDescriptor のイベント 5136（Value Deleted・イベントのプロパティ General タブ）

<a id="ch62-screen-verify-53-08-c-add" name="ch62-screen-verify-53-08-c-add"></a>

![画面62-12c nTSecurityDescriptor のイベント 5136（Value Added・イベントのプロパティ General タブ）](../images/captures/VERIFY-61-08-c-add.png)

**画面62-12c**　nTSecurityDescriptor のイベント 5136（Value Added・イベントのプロパティ General タブ）

<a id="ch62-screen-verify-53-08-c" name="ch62-screen-verify-53-08-c"></a>

![画面62-12d nTSecurityDescriptor のイベント 5136（Details・XML View）](../images/captures/VERIFY-61-08-c.png)

**画面62-12d**　nTSecurityDescriptor のイベント 5136（Details・XML View）

<a id="ch62-screen-verify-53-08-d" name="ch62-screen-verify-53-08-d"></a>

![画面62-12e 旧値と新値の ACE の差分](../images/captures/VERIFY-61-08-d.png)

**画面62-12e**　旧値と新値の ACE の差分

4662 と 5136 を記録するには、それぞれ `DS Access` カテゴリの `Directory Service Access` と `Directory Service Changes` の監査を有効にしたうえで（[画面62-11](#ch62-screen-verify-53-17)は、両方を `Success and Failure` にした状態の `auditpol` の出力です）、対象のオブジェクトの SACL に監査エントリを置く必要があります。例の OU（`Auditing`）にこの監査と SACL を設定する操作が[画面62-10](#ch62-screen-verify-53-08-a)で、`auditpol` の `Directory Service Changes` は、設定前の `No Auditing` から `auditpol /set` で `Success` に変わり、OU の SACL には Everyone／`Success`／`WriteProperty, WriteDacl, WriteOwner`／`All` を足した行と、親から継承した `WriteProperty` の2行が並びます。続いて、その OU の DACL を `dsacls` で変更し、Domain Users に汎用の読み取り（`GR`）を許可します。[画面62-12a](#ch62-screen-verify-53-08-b)はその出力の先頭で、`Allow` の `Domain Users` に `SPECIAL ACCESS`、`READ PERMISSONS`（dsacls の出力のつづりのまま）、`LIST CONTENTS`、`READ PROPERTY`、`LIST OBJECT` が加わっています。

DC のイベント ビューアーで `nTSecurityDescriptor` の変更（`5136`）だけを抜き出すには、次の XPath 1.0 を指定します。

```xml
<!-- Security ログ：nTSecurityDescriptor の変更（イベント 5136）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=5136)] and EventData[Data[@Name='AttributeLDAPDisplayName']='nTSecurityDescriptor']]</Select>
  </Query>
</QueryList>
```

[画面62-12b](#ch62-screen-verify-53-08-c-del)と[画面62-12c](#ch62-screen-verify-53-08-c-add)は、`2026/12/01 21:45:03` に記録された対のイベント `5136` のイベントのプロパティ（`General` タブ）で、同じ `Correlation ID`（`{dbeffc7f-9a62-41be-8f81-66a2bf525854}`）を持ち、前者が `Type: Value Deleted`、後者が `Type: Value Added` として並んでいます。[画面62-12d](#ch62-screen-verify-53-08-c)はその `Details` タブ（`XML View`）で、対象 `OU=Auditing,...` の `AttributeLDAPDisplayName` が `nTSecurityDescriptor`、`OperationType` が `%%14674`（`Value Added`）であることを確認できます。セキュリティ記述子（SDDL 文字列）は長いため、対になる2件から差分 ACE を取り出す比較は PowerShell で行います。[画面62-12e](#ch62-screen-verify-53-08-d)では旧値の ACE が46個、新値が47個で、新値にだけ `(A;;LCRPLORC;;;DU)`（Domain Users）が加わっています。いずれも `Subject` は DACL を変更した管理者のアカウント、`Object` の `Class` は `organizationalUnit` です。DACL の変更は、セキュリティ記述子全体の削除と追加の2件として記録されます。2件は同じ `Correlation ID`（XML では `OpCorrelationID`）を持つので、これで対にして差分の ACE を探します。この例では、差分は Domain Users への読み取りの許可1つです。ACL・属性変更の検知は、監査ポリシーと SACL のオン／オフによって次のように変わります[[12]](#ch62-ref-12)。

| `Directory Service Changes` 監査 | 対象 OU／オブジェクトの SACL | DACL や属性を変更したときのイベント `5136` |
| --- | --- | --- |
| **オフ（`No Auditing`）** | あり／なしを問わず | **0件**（記録されない） |
| **オン（`Success` 以上）** | **オフ（該当操作の監査行なし）** | **0件**（記録されない） |
| **オン（`Success` 以上）** | **オン（`WriteProperty` / `WriteDacl` などを設定）** | 変更前の `Value Deleted`（`%%14675`）と変更後の `Value Added`（`%%14674`）が**対で記録**される |

<a id="ch62-observe-rbcd-4741-5136" name="ch62-observe-rbcd-4741-5136"></a>

#### 4.5.3 コンピューター作成とリソースベースの制約付き委任（RBCD）および 4741・5136 の記録条件を確認する

[4.1節](#ch62-ho-tools)で用意した検証用 OU の配下に、一時 OU と一時コンピューター 2台を作成し、`PrincipalsAllowedToDelegateToAccount`（内部属性は `msDS-AllowedToActOnBehalfOfOtherIdentity`、[3.4.2節](#ch62-delegation-and-policy-c832a20)）を設定します。対象 OU の SACL の有無によって、DC の Security ログに `4741` と `5136`（[2.3.4節](#ch62-detection-and-correlation-ee228a9)）がどう記録されるかを確かめます。以下は DC 上で実行する確認コマンドの例です。

> [!WARNING]
> 一時的な OU とコンピューター オブジェクトを作成して RBCD 属性を書き込むため、本番オブジェクトとは分離した検証用 OU（`OU=Tests` 配下）で実行し、確認後は `finally` ブロックが、試験コンピューターと一時 OU を削除し、監査設定を元へ戻します。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou   = "OU=RbcdTest,$base"
auditpol /backup /file:"$env:TEMP\audit-rbcd.csv" | Out-Null
try {
    auditpol /set /subcategory:"Directory Service Changes" /success:enable | Out-Null
    if (-not (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$ou'" -ErrorAction SilentlyContinue)) {
        New-ADOrganizationalUnit -Name 'RbcdTest' -Path $base -ProtectedFromAccidentalDeletion:$false
    }
    $acl = Get-Acl -Path "AD:$ou" -Audit
    $everyone = New-Object System.Security.Principal.SecurityIdentifier 'S-1-1-0'
    $rule = New-Object System.DirectoryServices.ActiveDirectoryAuditRule(
        $everyone,
        [System.DirectoryServices.ActiveDirectoryRights]::WriteProperty,
        [System.Security.AccessControl.AuditFlags]::Success,
        [System.DirectoryServices.ActiveDirectorySecurityInheritance]::All
    )
    $acl.AddAuditRule($rule)
    Set-Acl -Path "AD:$ou" -AclObject $acl

    New-ADComputer -Name 'tmp-rbcd-src' -Path $ou
    New-ADComputer -Name 'tmp-rbcd-tgt' -Path $ou
    Set-ADComputer -Identity 'tmp-rbcd-tgt' -PrincipalsAllowedToDelegateToAccount (Get-ADComputer -Identity 'tmp-rbcd-src')
    Get-ADComputer -Identity 'tmp-rbcd-tgt' -Properties PrincipalsAllowedToDelegateToAccount | Select-Object Name,@{n='RBCD';e={$_.PrincipalsAllowedToDelegateToAccount -join ','}} | Format-Table -AutoSize
    Get-WinEvent -FilterHashtable @{LogName='Security'; ProviderName='Microsoft-Windows-Security-Auditing'; Id=4741,5136} -MaxEvents 6 |
        Select-Object TimeCreated, Id | Format-Table -AutoSize
} finally {
    # 確認後に一時コンピューター・検証用 OU を削除し、監査設定を元へ戻す
    Remove-ADComputer -Identity 'tmp-rbcd-tgt' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADComputer -Identity 'tmp-rbcd-src' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
    auditpol /restore /file:"$env:TEMP\audit-rbcd.csv" | Out-Null
    Remove-Item "$env:TEMP\audit-rbcd.csv" -Force -ErrorAction SilentlyContinue
}
```

DC のイベント ビューアー（`eventvwr.msc`）で `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、`Filter Current Log`（現在のログをフィルター）の XML タブで次の XPath 1.0 を指定すると、コンピューター作成（`4741`）と RBCD 属性の変更（`5136`）をまとめて確認できます。

```xml
<!-- Security ログ：コンピューター作成（4741）と属性変更（5136）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4741 or EventID=5136)]]</Select>
  </Query>
</QueryList>
```

<a id="ch62-screen-verify-61-38-a" name="ch62-screen-verify-61-38-a"></a>

![画面62-13a コンピューター作成のイベント 4741（tmp-rbcd-tgt$・イベントのプロパティ General タブ）](../images/captures/VERIFY-61-38-a.png)

**画面62-13a**　コンピューター作成のイベント 4741（tmp-rbcd-tgt$・イベントのプロパティ General タブ）

<a id="ch62-screen-verify-61-38-b" name="ch62-screen-verify-61-38-b"></a>

![画面62-13b RBCD 属性書き込みのイベント 5136（msDS-AllowedToActOnBehalfOfOtherIdentity・イベントのプロパティ General タブ）](../images/captures/VERIFY-61-38-b.png)

**画面62-13b**　RBCD 属性書き込みのイベント 5136（msDS-AllowedToActOnBehalfOfOtherIdentity・イベントのプロパティ General タブ）

[画面62-13a](#ch62-screen-verify-61-38-a)は `2026/12/01 21:41:32` に `tmp-rbcd-tgt$` が作成されたイベント `4741` のイベントのプロパティ（`General` タブ）で、`Old UAC Value: 0x0`、`New UAC Value: 0x81` が記録されています。続いて `2026/12/01 21:41:38` に、RBCD 属性を書き込んだイベント `5136` が記録され、[画面62-13b](#ch62-screen-verify-61-38-b)では、`CN=tmp-rbcd-tgt,OU=RbcdTest,OU=Tests,…` に対する `Attribute LDAP Display Name: msDS-AllowedToActOnBehalfOfOtherIdentity` と `Type: Value Added` を確認できます。主な項目は次の表のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / ソース | `Security` / `Security-Auditing`（`Microsoft-Windows-Security-Auditing`） | DC のセキュリティ監査ログ |
| イベント ID / タスク | **`5136`** / `Directory Service Changes`（`Audit Success`） | AD オブジェクトの属性が変更された記録 |
| `Subject` | 変更を実行したアカウント名・ドメイン・`Logon ID` | 誰が RBCD 属性やオブジェクトを変更したかを特定する欄 |
| `Directory Service` | `ad.example.com` / `Active Directory Domain Services` | 対象ドメイン名とサービス種別 |
| `Object` / `Attribute` | 変更されたコンピューター オブジェクト（`CN=tmp-rbcd-tgt,...`、`Class: computer`）と変更属性 `msDS-AllowedToActOnBehalfOfOtherIdentity` | どのコンピューターに代理許可リストが書き込まれたかを特定する欄。`eventvwr.msc` の `GUID` 欄は XML の `%{ObjectGUID}` を現在の識別名（[DN](../GLOSSARY.md#term-dn)）へ解決して表示する |

RBCD 設定や OU・オブジェクト属性の変更に対する SACL のオン／オフによる記録差は次のとおりです。

| 対象 OU の SACL 設定（`Directory Service Changes` 監査有効時） | コンピューター作成（イベント `4741`） | RBCD／属性変更（イベント `5136`） |
| --- | --- | --- |
| **SACL オフ（監査エントリなし）** | `Computer Account Management` が有効なら **記録される** | **0件**（`msDS-AllowedToActOnBehalfOfOtherIdentity` を書き換えても `5136` は出ない） |
| **SACL オン（`Everyone` の `WriteProperty` 成功監査あり）** | **記録される** | 変更のたびに **`5136` が記録**（削除 `Value Deleted`＋追加 `Value Added`）され、RBCD や属性の改変を検知できる |

`4741` だけでは「コンピューターが作られた」事実しか分からず、RBCD 属性の不正な書き換えを `5136` で捉えるには、上位コンテナーから継承される SACL の設計が欠かせません。

<a id="ch62-observe-replication-and-pki" name="ch62-observe-replication-and-pki"></a>

### 4.6 複製権限と CA 証明書発行の監査記録を確認する

[コントロール プレーンを守るための記録](#ch62-replication-and-pki)のうち複製権限（DCSync 検知）の監査では、ドメイン ルートの SACL に複製の拡張権限を追加してイベント 4662 の記録条件を確かめます（[3.5.2節](#ch62-replication-and-pki-a31bc52)）。判断には、ログの有無に加えて、対象、操作した主体、監査設定を照合します。ドメイン ルートの SACL への監査エントリ追加は複製ごとのイベント量を増やすため、検証後は追加した監査エントリを除去して元の SACL に戻します。CA の要求・発行を示す 4886・4887 は[4.6.2節](#ch62-observe-ca-audit-4886-4887)で確認します。

<a id="ch62-screen-verify-53-06-a-section" name="ch62-screen-verify-53-06-a-section"></a>

#### 4.6.1 ドメインのルートの SACL に足した複製の拡張権限の監査

DC 上でドメイン ルートの SACL へ `DS-Replication-Get-Changes` と `DS-Replication-Get-Changes-All` の成功監査エントリを一時追加し、`repadmin /replicate` でイベント `4662` の記録を確かめたうえで、追加した2行を除去して元へ戻します。

```powershell
$rootDn = (Get-ADDomain).DistinguishedName
$everyone = New-Object System.Security.Principal.SecurityIdentifier 'S-1-1-0'
$guids = @(
    [guid]'1131f6aa-9c07-11d1-f79f-00c04fc2dcd2', # DS-Replication-Get-Changes
    [guid]'1131f6ad-9c07-11d1-f79f-00c04fc2dcd2'  # DS-Replication-Get-Changes-All
)
$rules = foreach ($g in $guids) {
    New-Object System.DirectoryServices.ActiveDirectoryAuditRule(
        $everyone,
        [System.DirectoryServices.ActiveDirectoryRights]::ExtendedRight,
        [System.Security.AccessControl.AuditFlags]::Success,
        $g,
        [System.DirectoryServices.ActiveDirectorySecurityInheritance]::None
    )
}
$acl = Get-Acl -Path "AD:$rootDn" -Audit
foreach ($r in $rules) { $acl.AddAuditRule($r) }
Set-Acl -Path "AD:$rootDn" -AclObject $acl
try {
    repadmin /replicate dc02.ad.example.com dc01.ad.example.com $rootDn
    Get-WinEvent -FilterHashtable @{LogName='Security'; ProviderName='Microsoft-Windows-Security-Auditing'; Id=4662} -MaxEvents 20 |
        Where-Object { ([xml]$_.ToXml()).Event.EventData.Data | Where-Object { $_.Name -eq 'Properties' -and $_.'#text' -match '1131f6a[ad]' } } |
        Select-Object -First 6 TimeCreated, Id | Format-Table -AutoSize
} finally {
    $acl2 = Get-Acl -Path "AD:$rootDn" -Audit
    foreach ($r in $rules) { [void]$acl2.RemoveAuditRule($r) }
    Set-Acl -Path "AD:$rootDn" -AclObject $acl2
}
```

<a id="ch62-screen-verify-53-06-a" name="ch62-screen-verify-53-06-a"></a>

![画面62-14a ドメインのルートの SACL に足した複製の拡張権限の監査](../images/captures/VERIFY-61-06-a.png)

**画面62-14a**　ドメインのルートの SACL に足した複製の拡張権限の監査

Everyone を対象に、2つの複製の拡張権限（`1131f6aa-9c07-11d1-f79f-00c04fc2dcd2` と `1131f6ad-9c07-11d1-f79f-00c04fc2dcd2`）の成功を監査する行を、継承なしでドメインのルートの SACL に足すと、[画面62-14a](#ch62-screen-verify-53-06-a)のようになります。この状態で複製パートナー DC に複製元 DC からドメインのデータを複製させると（`repadmin /replicate`）、複製元 DC の Security ログに 4662 が記録されます。[画面62-14a](#ch62-screen-verify-53-06-a)は、Everyone／`ExtendedRight`／`Success`／`None` の2行を足した直後の一覧です。

イベント ビューアー（`Security` ログ）で制御アクセス権の行使（`AccessMask = 0x100`）を伴う `4662` を抽出する XPath 1.0 は次のとおりです。

```xml
<!-- Security ログ：Control Access（0x100）を伴うイベント 4662 を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4662)] and EventData[Data[@Name='AccessMask']='0x100']]</Select>
  </Query>
</QueryList>
```

<a id="ch62-screen-verify-53-06-b" name="ch62-screen-verify-53-06-b"></a>

![画面62-14b イベント ビューアーで絞り込んだ複製パートナー DC の 4662 一覧](../images/captures/VERIFY-61-06-b.png)

**画面62-14b**　イベント ビューアーで絞り込んだ複製パートナー DC の 4662 一覧

[画面62-14b](#ch62-screen-verify-53-06-b)はイベント ビューアーのフィルター結果一覧で、複製パートナー DC（`DC02$`）による `4662` が `16:22:13`〜`16:23:37` に4件並んでいます。

<a id="ch62-screen-verify-53-06-c" name="ch62-screen-verify-53-06-c"></a>

![画面62-14c イベント 4662 の詳細（Control Access と権限の GUID・イベントのプロパティ General タブ）](../images/captures/VERIFY-61-06-c.png)

**画面62-14c**　イベント 4662 の詳細（Control Access と権限の GUID・イベントのプロパティ General タブ）

[画面62-14c](#ch62-screen-verify-53-06-c)は `16:23:37` の `4662` を開いたイベントのプロパティ（`General` タブ）で、`Subject` が `DC02$`、`Accesses: Control Access`、`Access Mask: 0x100`、`Properties` 欄に `{1131f6aa-9c07-11d1-f79f-00c04fc2dcd2}` が記録されており、1件のイベントに出る権限の GUID は1つです。

<a id="ch62-screen-verify-53-06-d" name="ch62-screen-verify-53-06-d"></a>

![画面62-14d 複製の拡張権限の GUID と名前](../images/captures/VERIFY-61-06-d.png)

**画面62-14d**　複製の拡張権限の GUID と名前

[画面62-14d](#ch62-screen-verify-53-06-d)では、`1131f6aa-…` が `DS-Replication-Get-Changes`（`Replicating Directory Changes`）、`1131f6ad-…` が `DS-Replication-Get-Changes-All`（`Replicating Directory Changes All`）と引けます。この GUID はどのフォレストでも同じなので、検知の条件にそのまま使えます。DCSync 検知の監査設定と複製権限のオン／オフによる違いは次のとおりです。

| 設定・権限の状態 | 複製 API 呼び出しの成否 | DC の Security ログ（イベント `4662`） |
| --- | --- | --- |
| **複製権限なし（一般ユーザー）** | アクセス拒否で失敗 | 失敗監査がない限り `4662` は記録されない |
| **複製権限あり＋ドメイン ルート SACL オフ（既定のまま）** | 複製が成功 | 権限 GUID（`1131f6aa`/`1131f6ad`）に対応する `Everyone` 監査行がない主体では `4662` が**記録されない** |
| **複製権限あり＋`Directory Service Access` 監査＋ドメイン ルート SACL オン** | 複製が成功 | DC に **`4662`**（`Access Mask: 0x100`、GUID `1131f6aa`/`1131f6ad`）が記録され、`Subject` が DC 以外で、Microsoft Entra Connect の同期アカウントなど既知の正規の主体でもなければ、DCSync の強い兆候として検知できる |

<a id="ch62-observe-ca-audit-4886-4887" name="ch62-observe-ca-audit-4886-4887"></a>

#### 4.6.2 CA の Certification Services 監査設定とイベント 4886・4887 を確認する

エンタープライズ CA サーバー上で、OS 側の `Object Access > Certification Services` サブカテゴリ設定と、Security ログの証明書要求受信（`4886`）・承認および発行（`4887`）・拒否（`4888`）イベントの記録状態（[2.3.3節](#ch62-detection-and-correlation-2150750)、[3.5.3節](#ch62-replication-and-pki-568b1bb)）を確かめます。

```powershell
auditpol /get /subcategory:'Certification Services'
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4886,4887,4888} -MaxEvents 6 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,TaskDisplayName -AutoSize
```

CA サーバーのイベント ビューアー（`Security` ログ）で証明書要求・発行・拒否を絞り込む XPath 1.0 は次のとおりです。

```xml
<!-- CA の Security ログ：証明書要求（4886）・発行（4887）・拒否（4888）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4886 or EventID=4887 or EventID=4888)]]</Select>
  </Query>
</QueryList>
```

<a id="ch62-screen-verify-53-16" name="ch62-screen-verify-53-16"></a>

![画面62-15a auditpol Certification Services 設定と Security ログの4886・4887・4888 イベント](../images/captures/VERIFY-61-16.png)

**画面62-15a**　auditpol Certification Services 設定と Security ログの4886・4887・4888 イベント

<a id="ch62-screen-verify-53-16-ev" name="ch62-screen-verify-53-16-ev"></a>

![画面62-15b CA のイベント ビューアーで絞り込んだ 4886・4887 の一覧](../images/captures/VERIFY-61-16-ev.png)

**画面62-15b**　CA のイベント ビューアーで絞り込んだ 4886・4887 の一覧

<a id="ch62-screen-verify-53-16-ev-b" name="ch62-screen-verify-53-16-ev-b"></a>

![画面62-15c 証明書発行のイベント 4887（イベントのプロパティ General タブ）](../images/captures/VERIFY-61-16-ev-b.png)

**画面62-15c**　証明書発行のイベント 4887（イベントのプロパティ General タブ）

[画面62-15a](#ch62-screen-verify-53-16)の下段および[画面62-15b](#ch62-screen-verify-53-16-ev)のイベント ビューアー一覧には、監査が有効だった期間に記録された `4886`（要求受信）と `4887`（発行）が同じ秒（`2026/11/15 17:58:23`、`18:01:12`）に対で残っています。[画面62-15c](#ch62-screen-verify-53-16-ev-b)は `2026/11/15 18:01:12` の `4887` を開いたイベントのプロパティ（`General` タブ）で、`Request ID: 68`、`Requester: LAB\SRV01$`、`Subject: CN=SRV01.ad.example.com`、`Certificate Template: Machine` が記録されています。一方、[画面62-15a](#ch62-screen-verify-53-16)の上段の現在の `auditpol` では `Certification Services` は `No Auditing` です。CA の監査設定のオン／オフによる違いは次のとおりです。

| CA の `AuditFilter` と OS の `Certification Services` 監査 | 証明書発行時のイベント `4886`・`4887`・`4888` |
| --- | --- |
| **どちらか一方でもオフ**（例：`auditpol` が `No Auditing`） | 新たな発行・拒否が Security ログに**記録されない**（過去ログだけが残って誤認しやすい） |
| **両方ともオン**（`AuditFilter` 有効＋`Success and Failure`） | 要求受信（`4886`）・承認発行（`4887`）・拒否（`4888`）が Security ログへ継続して記録される |

過去のイベントがログに残っていることだけを見て現在の監査が有効だと誤認しないよう、`auditpol` の実効値をあわせて点検します（[第57章 3.2節](57-certificate-services.md#ch57-ca-records)、テンプレートの `Enroll` 権限有無による `4887`・`4888` 記録の比較は[第57章 4.11.3節](57-certificate-services.md#ch57-screen-verify-57-31)）。

<a id="ch62-observe-keycredentiallink-acl" name="ch62-observe-keycredentiallink-acl"></a>

### 4.7 msDS-KeyCredentialLink の schemaIDGUID・設定件数・書き込み権限を確認する

Shadow Credentials（[3.6.1節](#ch62-hybrid-identity-protection-76ad24c)）の標的となる `msDS-KeyCredentialLink` 属性について、`schemaIDGUID` と、ドメイン内で同属性が設定されているオブジェクト数を調べます。あわせて、コンピューター オブジェクト上で同属性へ書き込める ACE（属性指定の ACE と、全属性対象の `GenericAll`／`WriteProperty`）を持つ主体を確かめます。

```powershell
$sch = (Get-ADRootDSE).schemaNamingContext; $g = [guid](Get-ADObject -SearchBase $sch -LDAPFilter '(lDAPDisplayName=msDS-KeyCredentialLink)' -Properties schemaIDGUID).schemaIDGUID
"msDS-KeyCredentialLink schemaIDGUID: $g"
"Accounts with msDS-KeyCredentialLink set: $((Get-ADObject -LDAPFilter '(msDS-KeyCredentialLink=*)').Count)"
(Get-Acl "AD:$((Get-ADComputer client01).DistinguishedName)").Access | Where-Object { ($_.ObjectType -eq $g -and $_.ActiveDirectoryRights -match 'GenericAll|WriteProperty') -or ($_.ActiveDirectoryRights -match 'GenericAll|WriteProperty' -and $_.ObjectType -eq [guid]::Empty) } | Select-Object IdentityReference,ActiveDirectoryRights,ObjectType | Select-Object -First 8 | Format-Table -AutoSize
```

<a id="ch62-screen-verify-53-14" name="ch62-screen-verify-53-14"></a>

![画面62-16 msDS-KeyCredentialLink の GUID・設定アカウント数・コンピューター ACL 棚卸し](../images/captures/VERIFY-61-14.png)

**画面62-16**　msDS-KeyCredentialLink の GUID・設定アカウント数・コンピューター ACL 棚卸し

[画面62-16](#ch62-screen-verify-53-14)では、`msDS-KeyCredentialLink` の `schemaIDGUID` が `5b47d60f-6090-40b2-9f37-2a4de88f3063`、設定済みオブジェクト数が11件と表示されます。対象コンピューター（`client01`）の ACL 一覧には、`NT AUTHORITY\SYSTEM`、`BUILTIN\Account Operators`、`Domain Admins` の `GenericAll`（`ObjectType` がすべて `0`）が並びます。これに加えて、Entra Connect Sync のコネクタ アカウント（`MSOL_...`）、`Key Admins`、`Enterprise Key Admins` には、`msDS-KeyCredentialLink` への属性指定の `WriteProperty` が付いており、一部のコネクタ アカウントには全属性への `ReadProperty, WriteProperty`（`ObjectType` がすべて `0`）も並んでいます。属性指定の ACE を持つ主体だけでなく、`Account Operators` や全属性の書き込み権を持つ同期アカウントも、鍵登録によって資格情報を追加できることが、この ACL から分かります。

<a id="ch62-detect-prep" name="ch62-detect-prep"></a>

### 4.8 攻撃検知・調査の前提確認と「正常な流れとの差」の4分類

Active Directory への攻撃の多くは、LDAP 照会、NTLM 認証、Kerberos チケット要求、ディレクトリ属性変更、複製 API といった正規の機能をそのまま使います。そのため、1件のイベントを単独で抽出しても正常な業務利用と区別できません。攻撃の手掛かりが見えるのは、複数ホストや複数イベントを突き合わせて**正常な流れとの差**が浮かび上がったときです。[4.9節](#ch62-detect-recon)〜[4.18節](#ch62-detect-dcsync)では、次の4つの差の種類を軸に、正常なときの記録、攻撃のときに変わる所、突き合わせ方、実機での比較、そして手掛かりの限界を確認します。

| 差の種類 | 意味 | 該当する主な手法と節 |
|---|---|---|
| あるはずの記録がない | 正常な手順を踏んでいれば先に残るはずの記録が見当たらない | Pass-the-Hash（対話型ログオンと `4768` がないのに NTLM の `4624`・`4776` だけが届く、[4.11節](#ch62-detect-pth)）。Golden Ticket（`4768` がないのに `4769` が届く、[4.14節](#ch62-detect-golden-ticket)）。Silver Ticket（全 DC に `4769` がないのにサーバーに Kerberos の `4624` が残る、[3.2.3節](#ch62-kerberos-protection-47e5cfe)） |
| 出どころが合わない | 記録の中の端末や主体が、その操作を行うはずのものと食い違う | Pass-the-Ticket（`4768` の送信元と `4769` の送信元が違う、[4.12節](#ch62-detect-ptt)）。強制認証と NTLM リレー（DC のコンピューター アカウントの NTLM ログオンが DC 以外の IP アドレスから届く、[4.16節](#ch62-detect-coercion-ntlm)）。DCSync（DC でない主体や送信元から複製を要求する、[4.18節](#ch62-detect-dcsync)） |
| 量と広がりが違う | 1件ずつは正常でも、送信元や主体ごとにまとめると正常な利用にない形になる | 探索（一般端末から SPN 全件やグループ全件など広い条件の検索が出る、4.9節）。パスワード スプレー（1つの送信元から多数アカウントへ少数ずつの失敗が並ぶ、[4.10節](#ch62-detect-spray)）。Kerberoasting（1つのアカウントが短時間に多数の未使用サービスのチケットを要求する、[4.13節](#ch62-detect-kerberoasting)） |
| 主体と操作が合わない | その属性やグループを変更するはずのない主体が変更している | 特権グループ変更と RBCD（直前にコンピューターを作成した主体が別オブジェクトの委任属性を書き換える、[4.15節](#ch62-detect-priv-rbcd)）。Shadow Credentials（本人や登録の仕組み以外の主体が鍵属性を書き、別端末から証明書で認証する、[4.17節](#ch62-detect-shadow-cred)） |

攻撃を検知・調査する手順に入る前に、DC の監査ポリシー、対象オブジェクトの SACL、および Microsoft Defender for Identity（MDI）センサーと端末側の Microsoft Defender for Endpoint（MDE）の稼働状態をそろえます（収集基盤と役割分担は[2.3節](#ch62-detection-and-correlation)）。10の攻撃手法に対して DC のイベント ログ、MDI、端末側の MDE がそれぞれ何を観測し、どの差の種類で捉えるかの対応を次の表に示します。

| 攻撃手法 | DC のイベント ログ | MDI で見る場所と検知 | 端末の側（MDE） | 突き合わせで見る差 |
|---|---|---|---|---|
| 探索（LDAP・ADWS・SAMR） | Directory Service 1644、Security 4662 | IdentityQueryEvents（ハニートークン検知） | DeviceNetworkEvents（LDAP を照会したプロセス） | 量と広がりが違う |
| パスワード スプレー | Security 4625・4776、4771（`0x18`） | IdentityLogonEvents（失敗急増の相関） | DeviceNetworkEvents（認証を試したプロセス） | 量と広がりが違う |
| Pass-the-Hash | Security 4624（NTLM）・4776。先行する 4768 がない | IdentityLogonEvents（不審な NTLM 認証の検知） | DeviceEvents（LSASS へのアクセスの MDE アラート） | あるはずの記録がない |
| Pass-the-Ticket | Security 4768 と 4769。送信元 IP が違う | IdentityLogonEvents（pass-the-ticket の検知） | DeviceEvents（LSASS へのアクセスの MDE アラート） | 出どころが合わない |
| Kerberoasting | Security 4769（RC4 の `0x17`、または AES の多数要求）。接続先の 4624 がない | IdentityLogonEvents（多数の SPN 要求の検知） | DeviceNetworkEvents（チケットを要求したプロセス） | 量と広がりが違う |
| Golden Ticket | Security 4769。先行する 4768 がない | IdentityLogonEvents（golden ticket の検知） | DeviceEvents（DC の LSASS へのアクセス） | あるはずの記録がない |
| 特権グループ・RBCD 変更 | Security 4728・4732・4756、5136 | IdentityDirectoryEvents（委任属性変更の検知） | DeviceNetworkEvents（DC へ書き込んだプロセス） | 主体と操作が合わない |
| 強制認証・NTLM リレー | Security 4624（NTLM）。NTLM Operational 8001・8004 | IdentityLogonEvents（EFSRPC などの強制認証の検知） | DeviceNetworkEvents（攻撃者のホストへの発信） | 出どころが合わない |
| Shadow Credentials | Security 5136（`msDS-KeyCredentialLink`） | IdentityDirectoryEvents（鍵資格情報追加の検知） | DeviceNetworkEvents（DC へ書き込んだプロセス） | 主体と操作が合わない |
| DCSync | Security 4662（`1131f6aa`・`1131f6ad`） | ディレクトリ複製要求（非 DC からの要求を検知） | DeviceNetworkEvents（DC 以外の端末から DC への接続） | 出どころが合わない |

この表のとおり、資格情報の窃取や発信の起点となる端末側の活動は、MDE（`DeviceEvents`・`DeviceProcessEvents`・`DeviceNetworkEvents`・`DeviceLogonEvents` と行動ブロック／アラート）で捉えます。認証要求や属性変更・複製が届く DC 側の活動は、Windows イベント ログと MDI（`IdentityQueryEvents`・`IdentityLogonEvents`・`IdentityDirectoryEvents` と専用アラート）で捉えます[[7]](#ch62-ref-7)[[68]](#ch62-ref-68)[[87]](#ch62-ref-87)[[88]](#ch62-ref-88)。両方の観測点を同じ時刻軸で突き合わせ、前述の4つの差の種類（あるはずの記録がない、出どころが合わない、量と広がりが違う、主体と操作が合わない）へ当てはめることで、片方だけでは見えにくい実行プロセスや送信元 IP、前後の操作を補完できます。なお、4.9節〜4.18節の流れ図では、2.3節で勧める監査設定（SACL・NTLM 監査）や MDE 展開によって記録が残る欄を緑の枠、診断ログを一時的に上げたときなどにだけ残る欄を枠なし、記録が残らない欄を灰色の破線の枠で示します。

DC 側では、MDI センサーのサービス稼働状況（v3.x の場合は `Sense` サービスおよび `SenseIdentity` プロセス[[43]](#ch62-ref-43)[[48]](#ch62-ref-48)）と、監査サブカテゴリの現在値を確かめておきます。特に `Credential Validation`（資格情報の検証）や `Kerberos Authentication Service`（Kerberos 認証サービス）が `Success`（成功）のみになっていると、パスワード誤りによる失敗イベント `4771`（`Status = 0x18`）や `4776`（`Status = 0xC000006A`）が DC の Security ログに一切残りません[[8]](#ch62-ref-8)[[67]](#ch62-ref-67)。また、LDAP クエリを記録する Directory Service ログのイベント `1644` は既定では無効であり、採取するときだけ、レジストリの `15 Field Engineering` を `5` に引き上げ、終了後に必ず `0` へ戻してください[[65]](#ch62-ref-65)。

```powershell
# DC 上で MDI センサー（v3.x）の稼働状態と必要な監査サブカテゴリを確認する（読み取り専用）
Get-Service Sense | Select-Object Name, Status, StartType
Get-Process SenseIdentity -ErrorAction SilentlyContinue | Select-Object Name, Id, StartTime
auditpol /get /subcategory:"Credential Validation","Kerberos Authentication Service","Kerberos Service Ticket Operations","Directory Service Access","Directory Service Changes"
```

```powershell
# イベント 1644 を採取する直前のみ Field Engineering を有効化し、完了後に必ず 0 へ戻す（DC 上）
$diagKey = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics'
$paramKey = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters'
# 採取開始時
Set-ItemProperty -Path $diagKey -Name '15 Field Engineering' -Value 5
Set-ItemProperty -Path $paramKey -Name 'Expensive Search Results Threshold' -Value 1
Set-ItemProperty -Path $paramKey -Name 'Inefficient Search Results Threshold' -Value 1
# 採取終了後（既定へ戻す）
Set-ItemProperty -Path $diagKey -Name '15 Field Engineering' -Value 0
Remove-ItemProperty -Path $paramKey -Name 'Expensive Search Results Threshold','Inefficient Search Results Threshold','Search Time Threshold (msecs)' -ErrorAction SilentlyContinue
```

<a id="ch62-screen-verify-61-20" name="ch62-screen-verify-61-20"></a>

![画面62-17a DC 上の MDI センサー（Sense／SenseIdentity）稼働状態と監査サブカテゴリ設定](../images/captures/VERIFY-61-20.png)

**画面62-17a**　DC 上の MDI センサー（Sense／SenseIdentity）稼働状態と監査サブカテゴリ設定

[画面62-17a](#ch62-screen-verify-61-20)では、`Sense` サービスが `Running`（スタートアップの種類 `Automatic`）、`SenseIdentity` プロセスが稼働中であることが確認できます。`auditpol /get` の結果では 5サブカテゴリのうち4つが `Success and Failure` である一方、`Kerberos Authentication Service` だけは `Success` のみとなっています。このままでは 4.10節で観測する Kerberos 事前認証失敗（イベント `4771`）が記録されないため、事前に `auditpol /set /subcategory:"Kerberos Authentication Service" /success:enable /failure:enable` で `Failure` を有効にします。MDI のアラートには、導入直後から発火するものと、正常行動を学習する期間（Classic 形式の記載では5日・8日・1週間・15日・4週間・1か月）が必要なものがあります。検知精度の前提として、送信元端末の名前解決（Network Name Resolution、NNR）が正常に機能している必要もあります[[69]](#ch62-ref-69)。

続けて、端末側の観測を行う MDE センサーについても、DC・メンバー サーバー・クライアント端末それぞれの `Sense` サービス、`SenseNdr`／`SenseIdentity` プロセス、およびオンボード状態（`HKLM\SOFTWARE\Microsoft\Windows Advanced Threat Protection\Status` の `OnboardingState = 1` と `LastConnected`）を確かめます。次の関数 `Get-MdeStatus` を定義し、DC・メンバー サーバー（およびクライアント端末自身のセッション）で実行します。

```powershell
# DC・メンバー サーバー・クライアント端末の MDE／MDI センサー稼働とオンボード状態を確認する（読み取り専用）
function Get-MdeStatus {
    param([string[]]$ComputerName = @('DC01', 'SRV01', 'CLIENT01'))
    $opt = New-CimSessionOption -Protocol Dcom
    foreach ($c in $ComputerName) {
        $s = New-CimSession -ComputerName $c -SessionOption $opt
        $dr = (Get-CimInstance -CimSession $s Win32_ComputerSystem).DomainRole
        $procs = @(Get-CimInstance -CimSession $s Win32_Process -Filter "Name='SenseNdr.exe' OR Name='SenseIdentity.exe' OR Name='MsSense.exe'").Name
        $reg = {
            param($n, $t)
            Invoke-CimMethod -CimSession $s -Namespace root\default -ClassName StdRegProv -MethodName $t -Arguments @{
                hDefKey     = [uint32]2147483650
                sSubKeyName = 'SOFTWARE\Microsoft\Windows Advanced Threat Protection\Status'
                sValueName  = $n
            }
        }
        $ob = & $reg 'OnboardingState' 'GetDWORDValue'
        $lc = & $reg 'LastConnected' 'GetQWORDValue'
        $role = switch ($dr) {
            { $_ -in 4, 5 } { if ($procs -contains 'SenseIdentity.exe') { 'DC (MDI + MDE)' } else { 'DC (MDE)' } }
            { $_ -in 2, 3 } { 'Member Server (MDE)' }
            default         { 'Client (MDE)' }
        }
        [pscustomobject]@{
            ComputerName    = $c
            Role            = $role
            Sense           = (Get-CimInstance -CimSession $s Win32_Service -Filter "Name='Sense'").State
            SenseNdr        = if ($procs -contains 'SenseNdr.exe') { 'Running' } else { '-' }
            SenseIdentity   = if ($procs -contains 'SenseIdentity.exe') { 'Running' } else { '-' }
            OnboardingState = $ob.uValue
            LastConnected   = [datetime]::FromFileTime([int64]$lc.uValue).ToString('yyyy/MM/dd HH:mm:ss')
        }
        Remove-CimSession $s
    }
}

# DC 上から DC とメンバー サーバーを照会する（DCOM が閉じているクライアントはサービス状態のみ確認し、詳細はクライアント上で実行する）
Get-MdeStatus -ComputerName DC01, SRV01 | Format-Table ComputerName, Role, Sense, SenseNdr, SenseIdentity, OnboardingState, LastConnected -AutoSize
Get-Service Sense -ComputerName CLIENT01 | Format-Table MachineName, Name, Status -AutoSize

# クライアント端末上で同じ関数を実行する
Get-MdeStatus -ComputerName CLIENT01 | Format-Table ComputerName, Role, Sense, SenseNdr, SenseIdentity, OnboardingState, LastConnected -AutoSize
```

<a id="ch62-screen-verify-61-60" name="ch62-screen-verify-61-60"></a>

![画面62-17b DC01・SRV01・CLIENT01 の MDE／MDI センサー稼働と OnboardingState の確認結果](../images/captures/VERIFY-61-60.png)

**画面62-17b**　DC01・SRV01・CLIENT01 の MDE／MDI センサー稼働と OnboardingState の確認結果

[画面62-17b](#ch62-screen-verify-61-60)のとおり、`DC01` は `Role = DC (MDI + MDE)` として `Sense`・`SenseNdr`・`SenseIdentity` の3つがすべて `Running`、`OnboardingState = 1` で稼働しています。一方、メンバー サーバーの `SRV01`（`Member Server (MDE)`）とクライアント端末の `CLIENT01`（`Client (MDE)`）では、ID 基盤向けの `SenseIdentity` は `-`（非搭載）であるのに対し、端末を監視する `Sense` と `SenseNdr` が `Running`、`OnboardingState = 1`（`LastConnected` も直近時刻に更新済み）となっています。このように、DC 側で MDI＋MDE、メンバー サーバーとクライアント側で MDE が稼働している状態が、4.8節の表で示した二層観測を機能させる前提になります。

<a id="ch62-detect-recon" name="ch62-detect-recon"></a>

### 4.9 探索（LDAP・ADWS・SAMR）を広い検索条件と送信元の偏りから見つける

探索では、認証済みの一般ユーザーが LDAP・ADWS・SAMR を使って SPN を持つアカウントや特権グループの一覧を広く読み取り、次の攻撃対象を選びます（仕組みと軽減策は[3.1.1節](#ch62-credential-protection-6038b3b)と[図62-10](#figure-62-security-attacks-defense-tier-model-60)）。この SPN の探索は、[図62-38](#figure-62-security-attacks-defense-tier-model-32)の段1「アカウントと属性を列挙する」に当たり、Kerberoasting の段1「SPN を持つアカウントを探す」とも重なります。

<a id="figure-62-security-attacks-defense-tier-model-32" name="figure-62-security-attacks-defense-tier-model-32"></a>

![図62-38 列挙とパスワード スプレーの流れと検知の余地](../images/62-security-attacks-defense-tier-model-32.png)

**図62-38**　列挙とパスワード スプレーの流れと検知の余地

[図62-38](#figure-62-security-attacks-defense-tier-model-32)の段1と段2は、一般ユーザーの権限で DC に届く照会と認証なので、DC のイベントと MDI のアラートの両方に記録が残ります。ただし段1の `1644` は Directory Service の診断ログを一時的に上げたときだけ記録され、`4662` は SACL を設定した対象への操作だけが記録されます。段3は正しいパスワードによる認証で、正規のサインインと同じ形をとります。そのため、段2の失敗の直後に同じ接続元から成功した認証を、Advanced Hunting の `IdentityLogonEvents` で突き合わせて見つけます。端末側（MDE）では、DC へ照会や認証を発信したプロセスを `DeviceNetworkEvents` と `DeviceProcessEvents` で特定できます。

#### 正常なときに残る記録

通常の業務端末では、ファイル共有やログオン処理に伴い特定のアカウント名やグループ名を条件にした狭い照会が行われます。広い条件の検索は、既知の管理サーバー、同期サーバー、資産管理・監視製品から出る場合に限られます。

| 順 | どこに | 記録 | 意味 |
|---|---|---|---|
| 1 | DC（Directory Service） | `1644`（診断ログ有効時：`Filter` が `(sAMAccountName=<特定名>)` など、`Visited entries`・`Returned entries` が数件） | 特定の利用者やコンピューターを名前で照会した |
| 2 | DC（MDI センサー） | `IdentityQueryEvents`（既知の管理・監視端末からの定期クエリ、または一般端末からの少数ターゲット照会） | 普段の役割に沿ったディレクトリ照会を行った |

#### 攻撃のときに変わる所

探索では、管理作業を行わない一般端末や一般ユーザーから、`(servicePrincipalName=*)` や全グループ列挙のように走査件数・返却件数が多い検索条件が連続して発行されます。また、業務では誰も参照しないおとりアカウント（ハニートークン）が読まれた場合は、1件でも通常の業務操作では発生しません。

**手掛かりは、LDAP や SAMR の検索が発生したことではなく、管理用でない端末・アカウントから広い条件の検索や未使用のおとりアカウントへの読み取りが出ていることです。** 認証済みユーザーによる読み取り自体は正常な仕様であるため、検索の広さと送信元の役割の差で切り分けます。正常な検索と探索の記録の差を[図62-39](#figure-62-security-attacks-defense-tier-model-61)に示します。

<a id="figure-62-security-attacks-defense-tier-model-61" name="figure-62-security-attacks-defense-tier-model-61"></a>

![図62-39 探索を見つける手掛かり：ふつうの端末が出さない、広い検索](../images/62-security-attacks-defense-tier-model-61.png)

**図62-39**　探索を見つける手掛かり：ふつうの端末が出さない、広い検索

[図62-39](#figure-62-security-attacks-defense-tier-model-61)のとおり、正常な利用では名前を指定した狭い検索だけが出るのに対し、探索では一般端末から全 SPN や全グループを返す広い検索や、使われないアカウントへの照会が現れます。ただし棚卸しの道具や監視製品も広い検索を出すため、既知の送信元一覧との突き合わせが前提になります。

Defender for Identity では、次のアラートがこの差を捉えます[[7]](#ch62-ref-7)[[69]](#ch62-ref-69)[[81]](#ch62-ref-81)。

| アラート名 | 見ている差（公開仕様の範囲） | 学習期間（Classic 形式の記載） | 出たときにまず見る所 |
|---|---|---|---|
| `Possible SPN enumeration via LDAP`（`xdr_PossibleSpnEnumerationLdap`）／`Possible SPN enumeration via ADWS`（`xdr_PossibleSpnEnumerationAdws`）／`Possible Kerberoasting LDAP reconnaissance`（`xdr_PossibleKerberoastingLdapRecon`） | LDAP や ADWS による SPN 保持オブジェクトの網羅的な列挙や Kerberoasting 向けの事前 LDAP 探索 | 公開資料に記載なし | `DeviceName`・`IPAddress`・`AccountName` が既知の管理・監視ホストか、直後に `4769` が続いているか |
| `Possible Active Directory enumeration via ADWS`（`xdr_PossibleActiveDirectoryEnumerationAdws`）／`Suspicious LDAP query targeting sensitive attributes`（`xdr_SuspiciousSensitiveAttributeLdapQuery`） | ADWS による広範な列挙や、機密属性を対象にした不審な LDAP クエリ | 公開資料に記載なし | 実行端末とアカウントの役割、クエリ対象属性の種類 |
| `Suspected account enumeration (Kerberos, NTLM, AD FS)` | Kerberos・NTLM・AD FS 経由での不審なアカウント存在確認・列挙 | 公開資料に記載なし | 送信元 IP が正規の認証基盤・プロキシか、直後にパスワード スプレーや成功ログオンがないか |
| `Anomalous Samr activity (Preview)`（`xdr_SamrReconnaissanceSecurityAlert`） | SAMR を使った異常なアカウント・グループ列挙 | 公開資料に記載なし | 送信元端末が通常の管理端末か、直後のログオン失敗や横展開がないか |
| `Honeytoken was queried via LDAP`（Classic `2429`）／`Account Enumeration reconnaissance (LDAP)`（Classic `2437`） | ハニートークンへの LDAP 照会、または LDAP によるアカウント列挙 | Classic `2429`・`2437` はなし | 照会元端末のプロセスとログイン中ユーザー（ハニートークンは1件でも調査対象） |
| `Security principal reconnaissance (LDAP)`（Classic `2038`）／`User and Group membership reconnaissance (SAMR)`（Classic `2021`） | 普段の端末・DC の行動から逸脱した LDAP・SAMR の探索 | Classic `2038` は端末ごとに15日、`2021` は DC ごとに4週間 | 学習済みベースラインから外れた送信元端末と、直後の Kerberos／NTLM 認証 |

#### 突き合わせる

イベント `1644` は `NTDS\Diagnostics\15 Field Engineering` の区分で記録されます。しきい値記録を有効にするには、`15 Field Engineering` を `5` に上げ、`NTDS\Parameters` の `Expensive Search Results Threshold` と `Inefficient Search Results Threshold` を設定します。`1644` は、走査件数（既定 10,000）、返却件数に対する非効率（既定 1,000）、検索時間（`Search Time Threshold (msecs)`、既定 30,000）のいずれかのしきい値に当たる検索を記録します[[65]](#ch62-ref-65)[[86]](#ch62-ref-86)。調査は次の手順で行います。

1. DC の `Directory Service` ログで `1644`（またはハニートークンに SACL を設定した `Security` ログの `4662`）から、送信元 IP（`Client`）、実行ユーザー（`User`）、`Filter`、`Visited entries`、`Returned entries` を取り出します。
2. 既知の管理端末、同期サーバー、監視・資産管理サーバーの IP 一覧と照合し、一覧にない一般端末からの広範なフィルター（`servicePrincipalName=*`、全グループ・全ユーザー列挙など）を抽出します。
3. 抽出した送信元 IP とアカウントについて、探索時刻から15分〜1時間以内の `4769`（Kerberoasting）や `4771`・`4625`（パスワード スプレー）が続いていないかを突き合わせます。
4. 送信元端末に MDE が展開されている場合は、同じ時刻窓で `DeviceNetworkEvents`（DC のポート 389・636・9389 への接続）と `DeviceProcessEvents` を確認し、探索を発行した実行プロセスと親プロセスを特定します[[88]](#ch62-ref-88)。

15分〜1時間の時間枠は、探索で得た一覧を直後のスプレーやチケット要求に引き渡す一連の操作を 1まとまりとして捉えるための実用上の目安であり、運用環境の照会頻度や自動処理の周期に合わせて調整します。イベント ビューアーで `1644` を抽出する XPath 1.0 は次のとおりです[[65]](#ch62-ref-65)[[70]](#ch62-ref-70)。

```xml
<!-- Directory Service ログ：イベント 1644 を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Directory Service">
    <Select Path="Directory Service">*[System[(EventID=1644)]]</Select>
  </Query>
</QueryList>
```

複数件の `1644` から既知の管理サーバーを除き、対象クライアント IP の通常照会と広い検索の `Filter`・走査件数・返却件数を並べて比較するには、PowerShell を使います（日常の監視では末尾の `Where-Object` を `$_.VisitedEntries -ge 20 -or $_.Filter -like '*servicePrincipalName*'` に置き換えて広い検索だけを抽出します）。

```powershell
# DC 上で直近 12 時間のイベント 1644 から既知の管理サーバー以外を抽出し、検索条件と走査・返却件数を並べる
$knownMgmtIps = @('192.0.2.20', '192.0.2.25')
$targetClientIp = '192.0.2.190'
Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 1644; StartTime = (Get-Date).AddHours(-12) } | ForEach-Object {
    $m = $_.Message
    $pick = { param($k) if ($m -match "(?m)^$k\s*:?\s*(.*?)\s*$") { $Matches[1] } }
    $client = & $pick 'Client'
    $ip = ($client -split ':')[0]
    if ($ip -notin $knownMgmtIps) {
        [pscustomobject]@{
            Time            = $_.TimeCreated.ToString('HH:mm:ss')
            Client          = $client
            Filter          = & $pick 'Filter'
            VisitedEntries  = [int](& $pick 'Visited entries')
            ReturnedEntries = [int](& $pick 'Returned entries')
        }
    }
} | Where-Object { $_.Client -like "$targetClientIp*" -and $_.Filter -notmatch '^\(objectClass=(\*|dMD)\)$' } | Sort-Object Time | Format-Table -AutoSize
```

イベント `1644` は常時有効にするとログ容量を圧迫するため、日常の監視では Defender XDR の Advanced Hunting で `IdentityQueryEvents` から既知の管理・監視端末を除外し、15分窓で対象件数と SPN 照会を集計します[[68]](#ch62-ref-68)[[83]](#ch62-ref-83)。あわせて、MDE 展開済み端末では `DeviceNetworkEvents` で DC の LDAP／ADWS ポート（`389`・`636`・`9389`）へ接続した `InitiatingProcessFileName` を同じ時刻窓で確認します[[88]](#ch62-ref-88)。

```kql
// 既知の管理・監視端末を除き、15分窓で広い照会や SPN 列挙を行う送信元を抽出する
let knownInventoryDevices = dynamic(["mgmt01.ad.example.com", "monitor01.ad.example.com"]);
IdentityQueryEvents
| where Timestamp > ago(24h)
| where Protocol in~ ("Ldap", "Samr", "Adws")
| where not(DeviceName in~ (knownInventoryDevices))
| summarize QueryCount = count(), DistinctTargets = dcount(QueryTarget),
            SpnQueryCount = countif(Query has "servicePrincipalName"),
            SampleQueries = make_set(Query, 5)
    by IPAddress, DeviceName, AccountName, Protocol, bin(Timestamp, 15m)
| where DistinctTargets >= 10 or SpnQueryCount > 0 or tostring(SampleQueries) has "servicePrincipalName"
| order by QueryCount desc
```

#### 実機での見え方

[画面62-18](#ch62-screen-verify-61-53)は、同じクライアント端末（`10.10.10.190`）から実行した3種類の照会（特定のユーザー名照会、SPN 全件探索、グループ全件列挙）を `1644` で並べた結果です。個々の `1644` の各欄は、SPN 探索の記録を開いた[画面62-19a](#ch62-screen-verify-61-21-a)と[画面62-19b](#ch62-screen-verify-61-21-b)で確かめます。

<a id="ch62-screen-verify-61-53" name="ch62-screen-verify-61-53"></a>

![画面62-18 同一端末からの通常 LDAP 照会と広範囲探索（1644）の走査・返却件数の比較](../images/captures/VERIFY-61-53.png)

**画面62-18**　同一端末からの通常 LDAP 照会と広範囲探索（1644）の走査・返却件数の比較

<a id="ch62-screen-verify-61-21-a" name="ch62-screen-verify-61-21-a"></a>

![画面62-19a Directory Service ログ イベント 1644（SPN 全件探索記録の例・General タブ）](../images/captures/VERIFY-61-21-a.png)

**画面62-19a**　Directory Service ログ イベント 1644（SPN 全件探索記録の例・General タブ）

<a id="ch62-screen-verify-61-21-b" name="ch62-screen-verify-61-21-b"></a>

![画面62-19b Directory Service ログ イベント 1644（SPN 全件探索記録の例・Details XML View）](../images/captures/VERIFY-61-21-b.png)

**画面62-19b**　Directory Service ログ イベント 1644（SPN 全件探索記録の例・Details XML View）

[画面62-18](#ch62-screen-verify-61-53)では、同じ `10.10.10.190` からの照会でも、`18:24:13` の特定ユーザー名指定 `(sAMAccountName=detect-pth-ok)` が `VisitedEntries = 1`・`ReturnedEntries = 1` で終わるのに対し、`18:24:16` の `(servicePrincipalName=*)` は135件を走査して22件、`18:24:19` のグループ全件検索は98件を走査して52件を返しています。SPN 探索の記録（`2026/12/01 15:35:45`、`Visited entries = 114`・`Returned entries = 19`）を開いた[画面62-19a](#ch62-screen-verify-61-21-a)および[画面62-19b](#ch62-screen-verify-61-21-b)では、`Search scope = subtree`、`Attribute selection = sAMAccountName,servicePrincipalName`、実行主体 `User`（`detect-u01`）まで1件単位で確認できます。走査件数と返却件数は検索した時点のディレクトリの内容で変わるため、画面ごとに値が違います。

同じ SPN 探索を Microsoft Defender ポータルの MDI アラートで確認した画面が[画面62-19c](#ch62-screen-verify-61-61)です。`Possible SPN enumeration via LDAP`（重大度 `Medium`、分類 `Discovery`）が発火し、画面上部のバナーには後続の活動と束ねられた `Part of case: Multi-stage incident involving Persistence & Discovery on multiple endpoints` が表示されます。説明欄に送信元 IP `10.10.10.190` が示され、下部の関連イベント欄に `CLIENT01`（画面では FQDN で表示されます）上の `detect-u01` による `LdapSearchEvent` が5件並んでいます。

<a id="ch62-screen-verify-61-61" name="ch62-screen-verify-61-61"></a>

![画面62-19c Microsoft Defender ポータルの MDI アラート（Possible SPN enumeration via LDAP、Medium、CLIENT01 上の detect-u01 による LdapSearchEvent 5件）](../images/captures/VERIFY-61-61.png)

**画面62-19c**　Microsoft Defender ポータルの MDI アラート（Possible SPN enumeration via LDAP、Medium、CLIENT01 上の detect-u01 による LdapSearchEvent 5件）

| 見る所 | 正常なとき（画面62-18 の1行目） | 攻撃のとき（画面62-18 の 2〜3行目／個別の例：画面62-19a〜c） |
|---|---|---|
| `Filter` | `(sAMAccountName=detect-pth-ok)` のように特定の対象を指定 | `(servicePrincipalName=*)` や `objectCategory=CN=Group,...` など網羅的な条件 |
| `Visited entries`／`Returned entries` | `1`／`1`（数件で完了） | 画面62-18 は `135`／`22`・`98`／`52`、画面62-19a は `114`／`19`（走査・返却ともに急増） |
| 送信元端末の役割・MDI アラート | 管理・監視サーバー以外からは狭い照会のみ | 一般クライアント端末（`CLIENT01`、`10.10.10.190`）から広範な検索が連続し、画面62-19c のように `Possible SPN enumeration via LDAP` が発火 |

#### 手掛かりの限界

探索の検知は、正規の管理・開発作業との重なりや収集条件に左右されます。

| 場合 | なぜ同じ形になる、または見えないか | どう扱うか |
|---|---|---|
| 棚卸しの道具、監視製品、管理ツール、開発者の検索 | 正規の業務でも全ユーザーや SPN を網羅的に照会する | 既知の送信元端末とサービス アカウントを一覧化し、そこからの定常クエリを除外する |
| `15 Field Engineering` を上げていない期間 | 既定ではイベント `1644` は記録されない | 常時監視は MDI の `IdentityQueryEvents` とハニートークンの `4662` に寄せ、`1644` は一時的な調査に限定する |
| 複数 DC に分散した検索 | クライアントが別の DC へ接続すると、1台の DC の `1644` には映らない | 全 DC のログまたは MDI の統合テーブルを横断して集計する |
| 条件を細分化した低速な照会 | 1回あたりの返却件数や時間枠の件数がしきい値を超えない | 後続の `4769` や `4771` など、次の段の記録とつなげて調査する |

#### 防ぐ側

一般ユーザーが読める属性や古い互換グループの権限を減らす設定（`Pre-Windows 2000 Compatible Access` の整理や不要な SPN の削除）は[第63章 2.4節](63-ad-hardening.md#ch63-directory-config)で扱い、探索されても悪用できる特権経路を残さない管理境界と管理端末の分離は[第64章 1.4節](64-tier-model.md#ch64-boundary-controls)および[第65章 1.2節](65-paw-build-example.md#ch65-requirements)で設計します。

<a id="ch62-detect-spray" name="ch62-detect-spray"></a>

### 4.10 パスワード スプレーと総当たりを送信元ごとの対象アカウントの広がりから見つける

パスワード スプレーでは、単一アカウントのロックアウトしきい値を避けながら多数のアカウントへ少数のパスワード候補を試します（仕組みと軽減策は[3.1.1節](#ch62-credential-protection-6038b3b)と[図62-11](#figure-62-security-attacks-defense-tier-model-62)）。この試行は[図62-38](#figure-62-security-attacks-defense-tier-model-32)の段2「少数のパスワードを多数のアカウントに試す」に当たり、どれか1件でも当たると同じ送信元から段3「当たったアカウントでサインインする」が続きます。

#### 正常なときに残る記録

通常のパスワード入力誤りは、利用者が自分の端末から自分のアカウントに対して1〜数回失敗し、直後に同じアカウントで認証に成功します。

| 順 | どこに | 記録 | 意味 |
|---|---|---|---|
| 1 | DC または接続先サーバー | `4771`（`Status = 0x18`）、`4776`（`Status = 0xc000006a`）、または `4625`（`SubStatus = 0xc000006a`） | 1つの端末から1つのアカウントへ少数のパスワード誤りが起きた |
| 2 | DC および接続先サーバー | 同じアカウントの `4768`・`4624`（成功） | 利用者が正しいパスワードを入れ直してサインインした |

#### 攻撃のときに変わる所

パスワード スプレーでは、攻撃者は1つのアカウントあたりの失敗数を1〜2回に抑え、ロックアウト（イベント `4740`）も発生しません。しかし同じ送信元 IP で束ねて数えると、短い時間に多数の異なるアカウントへパスワード誤りの失敗が並び、当たったアカウントだけ同じ送信元から成功に転じます。

**手掛かりは、認証失敗の件数そのものではなく、1つの送信元からロックアウトしきい値未満の失敗が多数の異なるアカウントへ横に広がっていることです。** アカウント単位の監視では1回の入力誤りに埋もれるため、送信元単位で失敗した異なるアカウント数を集計します。正常な入力誤りとパスワード スプレーの差を[図62-40](#figure-62-security-attacks-defense-tier-model-63)に示します。

<a id="figure-62-security-attacks-defense-tier-model-63" name="figure-62-security-attacks-defense-tier-model-63"></a>

![図62-40 パスワード スプレーを見つける手掛かり：1つの送信元から、多数のアカウントに少しずつ](../images/62-security-attacks-defense-tier-model-63.png)

**図62-40**　パスワード スプレーを見つける手掛かり：1つの送信元から、多数のアカウントに少しずつ

[図62-40](#figure-62-security-attacks-defense-tier-model-63)のとおり、入力誤りは1つのアカウントに少数回起きて終わるのに対し、パスワード スプレーではアカウントごとの失敗回数をしきい値未満に保ったまま、1つの送信元から多数のアカウントへ失敗が横に並び、どちらの場合もロックアウト（`4740`）は起きません。共有端末やプロキシ配下では正規の失敗も同じ送信元 IP にまとまるため、送信元の役割と直後の成功ログオンの有無を重ねて判定します。

Defender for Identity では、次のアラートがこの差を捉えます[[7]](#ch62-ref-7)[[69]](#ch62-ref-69)[[81]](#ch62-ref-81)。

| アラート名 | 見ている差（公開仕様の範囲） | 学習期間（Classic 形式の記載） | 出たときにまず見る所 |
|---|---|---|---|
| `Suspected password spray attack (Kerberos, NTLM)`（`xdr_OnPremPasswordSpray`） | Kerberos や NTLM で1つの送信元から複数アカウントへ広がるパスワード誤り | 公開資料に記載なし | 失敗元 `IPAddress` から同じ時間帯に `LogonSuccess` へ転じたアカウントがないか |
| `Suspected brute-force attack (Kerberos, NTLM)`（`xdr_OnPremBruteforce`） | 単一または少数アカウントへの集中した認証失敗 | 公開資料に記載なし | 対象アカウントのロックアウト状況と送信元が古い資格情報のサービスでないか |
| `Suspected password spray attack on Lightweight Directory Access Protocol (LDAP) authentication`／`Suspected brute-force attack on Lightweight Directory Access Protocol (LDAP) authentication`（`xdr_LdapBindBruteforce`） | [LDAP バインド](../GLOSSARY.md#term-ldap-bind)経路でのスプレーまたは総当たり | 公開資料に記載なし | LDAP クライアントの `IPAddress` と成功バインドの有無 |
| `Account compromised following a password-spray attack`（`xdr_PasswordSprayToSuccessfulLogon`） | パスワード スプレーの直後に同じ送信元から認証に成功したアカウント | 公開資料に記載なし | 当たったアカウントの即時隔離・パスワード変更と後続操作の追跡 |
| `Suspected Brute Force attack (Kerberos, NTLM)`（Classic `2023`）／`Suspected Brute Force attack (SMB)`（Classic `2033`） | 縦の総当たりと横のスプレー双方の失敗急増 | Classic `2023` は1週間、`2033` はなし | 送信元 IP が NAT・プロキシでないことと、成功ログオンの有無 |

#### 突き合わせる

認証失敗をアカウント別ではなく送信元 IP 別に束ね、異なるアカウント数と直後の成功ログオンを突き合わせます。

1. 認証を処理した DC の `Security` ログから `4771`（`Status = 0x18`）と `4776`（`Status = 0xc000006a`）、および接続先サーバーの `4625`（`SubStatus = 0xc000006a`）を取り出し、時刻・アカウント名・送信元 IP を控えます。
2. 15分窓ごとに送信元 IP で集計し、失敗した異なるアカウント数（`DistinctAccounts`）と、1アカウントあたりの最大失敗数（`MaxPerAccount`）、ロックアウト件数（`4740`）を並べます。
3. 複数アカウントへ広がった送信元 IP について、その窓から1時間以内に同じ IP から認証に成功した `4624`・`4768` がないかを突き合わせます。
4. 接続先サーバーや送信元端末に MDE が展開されている場合は、`DeviceLogonEvents`（`ActionType == "LogonFailed"` の `RemoteIP` 集計および同 IP からの `LogonSuccess`）と `DeviceProcessEvents` で認証を試行したプロセスを確認します[[87]](#ch62-ref-87)[[88]](#ch62-ref-88)。

15分の時間枠は、一般的なロックアウト観測期間を目安に、環境の設定に合わせて調整します。観測期間は、セキュリティ ベースラインなどで 15〜30分程度に設定されることが多く、Default Domain Policy の既定値ではしきい値が `0`（ロックアウト無効）です。Windows Server 2025 のドメイン オブジェクト属性 `lockOutObservationWindow` の既定値は `10分` です（[第30章 2.5.3節](30-passwords-secrets.md#ch30-observe-domain-policy)）。イベント ビューアーでパスワード誤りの失敗をまとめて抽出する XPath 1.0 は次のとおりです[[37]](#ch62-ref-37)[[66]](#ch62-ref-66)[[67]](#ch62-ref-67)[[70]](#ch62-ref-70)。

```xml
<!-- Security ログ：パスワード誤りによる失敗（4625 / 4771 / 4776）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4625 or EventID=4771 or EventID=4776)] and EventData[Data[@Name='Status']='0xc000006a' or Data[@Name='SubStatus']='0xc000006a' or Data[@Name='Status']='0x18']]</Select>
  </Query>
</QueryList>
```

複数アカウントへの広がりを送信元 IP・時間帯別に集計するには、全 DC と接続先サーバーから `Invoke-Command` で `4625`・`4771`・`4776`・`4740` を取得して束ねます（リモート イベント ログ用 RPC が閉じているサーバーでも WinRM 経由で安全に読み取れます）。

```powershell
# 全 DC と接続先サーバーから直近 1 時間の認証失敗（4625 / 4771 / 4776）とロックアウト（4740）を読み、15分窓・送信元 IP ごとに集計する（読み取り専用）
$since = (Get-Date).AddHours(-1)
$windowMs = [int64]((Get-Date) - $since).TotalMilliseconds
$dcs = (Get-ADDomainController -Filter *).HostName
$hosts = $dcs + 'srv01.ad.example.com'
$readSec = {
    param($xpath)
    Get-WinEvent -LogName Security -FilterXPath $xpath -ErrorAction SilentlyContinue | ForEach-Object {
        $d = @{ Id = $_.Id; Time = $_.TimeCreated; DC = $env:COMPUTERNAME }
        ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        $d
    }
}
$xpath = "*[System[(EventID=4625 or EventID=4771 or EventID=4776 or EventID=4740) and TimeCreated[timediff(@SystemTime) <= $windowMs]]]"
$ev = Invoke-Command -ComputerName $hosts -ScriptBlock $readSec -ArgumentList $xpath -ErrorAction SilentlyContinue
$fail = $ev | Where-Object { $_['SubStatus'] -eq '0xc000006a' -or $_['Status'] -in '0x18', '0xc000006a' }
$bucketOf = {
    param([datetime]$t)
    $start = $t.AddMinutes(-($t.Minute % 15)).AddSeconds(-$t.Second).AddMilliseconds(-$t.Millisecond)
    '{0:HH:mm}-{1:HH:mm}' -f $start, $start.AddMinutes(15)
}
$result = $fail | Where-Object { $_['Id'] -in 4625, 4771 } | Group-Object { '{0}|{1}' -f (& $bucketOf $_['Time']), ($_['IpAddress'] -replace '^::ffff:') } | ForEach-Object {
    $win, $ip = $_.Name -split '\|', 2
    $per = $_.Group | Group-Object { $_['TargetUserName'] }
    $ws = @($_.Group | ForEach-Object { $_['WorkstationName'] } | Where-Object { $_ -and $_ -ne '-' } | Sort-Object -Unique)
    $dc4776 = @($fail | Where-Object { $_['Id'] -eq 4776 -and (& $bucketOf $_['Time']) -eq $win -and ($ws.Count -eq 0 -or $_['Workstation'] -in $ws) })
    $lock = @($ev | Where-Object { $_['Id'] -eq 4740 -and (& $bucketOf $_['Time']) -eq $win -and ($ws.Count -eq 0 -or $_['TargetDomainName'] -in $ws) })
    [pscustomobject]@{
        Window             = $win
        SourceIP           = $ip
        FailedAccountCount = $per.Count
        FailedTotal        = $_.Count
        MaxPerAccount      = ($per | Measure-Object Count -Maximum).Maximum
        DC4776Failures     = $dc4776.Count
        Lockout4740Count   = $lock.Count
    }
}
$result | Sort-Object Window, SourceIP | Format-Table -AutoSize
```

Defender XDR の Advanced Hunting では、`IdentityLogonEvents` で15分窓の失敗集計と、直後1時間以内の同一 IP からの成功ログオンを左外部結合して、段2から段3へ進んだ兆候まで1度で抽出します（なお、KQL で最終時刻の列に別名を付ける場合は、`last` が KQL の予約語であるため `LastSeen` などの名前を使います）[[68]](#ch62-ref-68)。MDE 展開済み端末・サーバーでの認証試行プロセスまで追う場合は、`DeviceLogonEvents` の `ActionType == "LogonFailed"` を同じ15分窓で集計し、`InitiatingProcessFileName` を確認します[[87]](#ch62-ref-87)。

```kql
// 15分窓で複数アカウントへ失敗した送信元 IP と、1時間以内の同一 IP からの成功ログオンを突き合わせる
let spraySources =
    IdentityLogonEvents
    | where Timestamp > ago(24h)
    | where ActionType == "LogonFailed"
    | summarize FailedAttempts = count(), DistinctAccounts = dcount(AccountName), LastSeen = max(Timestamp), FailedUsers = make_set(AccountName, 10)
        by IPAddress, Protocol, Window = bin(Timestamp, 15m)
    | where DistinctAccounts >= 5 or FailedAttempts >= 20;
let successes =
    IdentityLogonEvents
    | where Timestamp > ago(24h)
    | where ActionType == "LogonSuccess"
    | project SuccessTime = Timestamp, IPAddress, SuccessAccount = AccountName, DestinationDeviceName;
spraySources
| join kind=leftouter successes on IPAddress
| summarize LastSeen = take_any(LastSeen),
            FailedUsers = take_any(FailedUsers),
            SucceededUsersInWindow = make_set_if(SuccessAccount, SuccessTime between (Window .. (Window + 1h)), 20),
            SucceededTargetsInWindow = make_set_if(DestinationDeviceName, SuccessTime between (Window .. (Window + 1h)), 20)
    by Window, IPAddress, Protocol, FailedAttempts, DistinctAccounts
| order by Window desc
```

```kql
// 端末側（MDE）：DeviceLogonEvents で認証失敗を発信したプロセス名（InitiatingProcessFileName）を 15分窓で集計する
DeviceLogonEvents
| where Timestamp > ago(24h)
| where ActionType == "LogonFailed"
| summarize FailedAttempts = count(), DistinctAccounts = dcount(AccountName), LastSeen = max(Timestamp)
    by DeviceName, LogonType, FailureReason, InitiatingProcessFileName, Window = bin(Timestamp, 15m)
| where FailedAttempts >= 20 or DistinctAccounts >= 5
| order by Window desc, FailedAttempts desc
```

#### 実機での見え方

[画面62-20](#ch62-screen-verify-61-54)は、同じ送信元端末（`10.10.10.190`）から、1アカウントへ1回だけパスワードを誤った場合（行 A）と、異なる 5アカウントへ各1回ずつ失敗した場合（行 B）を送信元 IP で集計した結果です。2つの試行は同じ15分窓に入りますが、画面では行 A と行 B を比べやすいように、試行ごとの時刻範囲（A は `00:22:00`〜`00:22:15`、B は `00:22:20`〜`00:22:50`）で集計しています。上のスクリプトの15分窓で集計すると、2つは `00:15-00:30` の1行にまとまります。個々のイベントの各欄は、認証失敗の記録を開いた Kerberos 事前認証失敗（`4771`、[画面62-21a](#ch62-screen-verify-61-22-a)）と NTLM 失敗（`4625`、[画面62-21b](#ch62-screen-verify-61-22-b)）で確かめます。

<a id="ch62-screen-verify-61-54" name="ch62-screen-verify-61-54"></a>

![画面62-20 送信元 IP 別の認証失敗集計（単一アカウントの入力誤り A と 5アカウントへの分散失敗 B の比較）](../images/captures/VERIFY-61-54.png)

**画面62-20**　送信元 IP 別の認証失敗集計（単一アカウントの入力誤り A と 5アカウントへの分散失敗 B の比較）

<a id="ch62-screen-verify-61-22-a" name="ch62-screen-verify-61-22-a"></a>

![画面62-21a Security ログ イベント 4771（認証失敗記録の例：Kerberos 事前認証失敗・General タブ）](../images/captures/VERIFY-61-22-a.png)

**画面62-21a**　Security ログ イベント 4771（認証失敗記録の例：Kerberos 事前認証失敗・General タブ）

<a id="ch62-screen-verify-61-22-b" name="ch62-screen-verify-61-22-b"></a>

![画面62-21b Security ログ イベント 4625（認証失敗記録の例：NTLM ログオン失敗・Details XML View）](../images/captures/VERIFY-61-22-b.png)

**画面62-21b**　Security ログ イベント 4625（認証失敗記録の例：NTLM ログオン失敗・Details XML View）

[画面62-20](#ch62-screen-verify-61-54)では、行 A・B ともに `MaxPerAccount = 1`・`Lockout4740Count = 0` でアカウント単位のロックアウトには一切掛からない一方、送信元 IP `10.10.10.190` で集計すると時間帯 B だけ `FailedAccountCount = 5`・`DC4776Failures = 5` へ広がっています。認証失敗の記録を開いた[画面62-21a](#ch62-screen-verify-61-22-a)の `4771`（`2026/12/01 15:17:01`、`detect-u06`）では `Failure Code = 0x18`（`KDC_ERR_PREAUTH_FAILED`）・`Pre-Authentication Type = 2`、[画面62-21b](#ch62-screen-verify-61-22-b)の `4625` XML では `Status = 0xc000006d`・`SubStatus = 0xc000006a`・`IpAddress = 10.10.10.190` が確認できます[[66]](#ch62-ref-66)[[67]](#ch62-ref-67)。複数 DC 環境では、パスワード不一致を受けた DC が PDC エミュレーターへパスワード検証を問い合わせるため、PDC 側の `4771` には問い合わせ元 DC の IP アドレス（画面62-21a では PDC エミュレーター以外の DC の `::ffff:10.10.10.16`）が記録されます。クライアント端末の IP は、最初に認証要求を受けた DC の `4771` と突き合わせて確定します。

送信元単位の広がりは、Microsoft Defender XDR の Advanced Hunting でも確かめられます。[画面62-21c](#ch62-screen-verify-61-62-a)と[画面62-21d](#ch62-screen-verify-61-62-b)は、`10.10.10.190` から存在しないアカウント名150件へ1回ずつ認証を試みた例を、上の KQL の失敗の集計の部分に `FailureReason` を加えて、DC 側（`IdentityLogonEvents`）と端末側（`DeviceLogonEvents`）で集計した結果です。存在しない名前への試行は `FailureReason = UnknownUser` になり、パスワード誤りだけを拾う前掲の XPath とスクリプトには掛かりません。DC 側の `IdentityLogonEvents`（[画面62-21c](#ch62-screen-verify-61-62-a)）では、15分窓（`Dec 3, 2026 4:15:00 PM`）に `IPAddress = 10.10.10.190` から `Protocol = Kerberos`・`FailureReason = UnknownUser` の試行が `FailedAttempts = 150`・`DistinctAccounts = 150` と送信元単位の広がりまで捉えられる一方、実行プロセス名は現れません。同じ時刻窓の端末側 `DeviceLogonEvents`（[画面62-21d](#ch62-screen-verify-61-62-b)）を見ると、`client01` 上で `LogonType = Network`・`FailureReason = InvalidUserNameOrPassword` の試行が `FailedAttempts = 100` 記録され（2つのテーブルは取り込みの時点が異なるため、件数は一致しないことがあります）、**`InitiatingProcessFileName = powershell.exe` によって発信元プロセスを特定できるのは端末側の `DeviceLogonEvents` だけ**であることが分かります。

<a id="ch62-screen-verify-61-62-a" name="ch62-screen-verify-61-62-a"></a>

![画面62-21c Advanced Hunting（IdentityLogonEvents）：15分窓で 10.10.10.190 から Kerberos・UnknownUser の失敗150件・150アカウントを集計](../images/captures/VERIFY-61-62-a.png)

**画面62-21c**　Advanced Hunting（IdentityLogonEvents）：15分窓で 10.10.10.190 から Kerberos・UnknownUser の失敗150件・150アカウントを集計

<a id="ch62-screen-verify-61-62-b" name="ch62-screen-verify-61-62-b"></a>

![画面62-21d Advanced Hunting（DeviceLogonEvents）：同じ時刻窓の client01 で Network・InvalidUserNameOrPassword の失敗100件と発信プロセス powershell.exe を特定](../images/captures/VERIFY-61-62-b.png)

**画面62-21d**　Advanced Hunting（DeviceLogonEvents）：同じ時刻窓の client01 で Network・InvalidUserNameOrPassword の失敗100件と発信プロセス powershell.exe を特定

| 見る所 | 正常なとき（画面62-20：行 A） | 攻撃のとき（画面62-20：行 B／Advanced Hunting：画面62-21c・d） |
|---|---|---|
| 送信元 IP あたりの失敗アカウント数（`FailedAccountCount`／`DistinctAccounts`） | `1` | 画面62-20 は `5`、画面62-21c は `150`（多数へ横に広がる） |
| 1アカウントあたりの最大失敗数（`MaxPerAccount`） | `1` | `1`（しきい値未満のまま） |
| アカウント ロックアウト（`4740`） | `0` | `0`（ロックアウト監視では見えない） |
| DC の検証失敗と端末側の発信プロセス | `DC4776Failures = 1` | DC 側は `DC4776Failures = 5`（画面62-20）・`FailedAttempts = 150`（画面62-21c）、端末側 `DeviceLogonEvents`（画面62-21d）で `InitiatingProcessFileName = powershell.exe`（100件）を特定 |

#### 手掛かりの限界

送信元 IP 単位の集計は有効ですが、正規の失敗も同じ形になり得ます。

| 場合 | なぜ同じ形になる、または見えないか | どう扱うか |
|---|---|---|
| 共有端末、NAT、プロキシ、VPN ゲートウェイ | 多数の利用者の入力誤りが1つの送信元 IP にまとまる | 既知のゲートウェイ IP を識別し、内側の接続ログや `WorkstationName` と組み合わせて判定する |
| パスワード変更後に古い資格情報が残ったサービスやアプリ | 定期実行のたびに認証失敗が繰り返される | 単一アカウントの周期的な失敗として切り分け、設定を更新する |
| 送信元を分散させた超低速な試行 | 1つの送信元・短い時間枠にまとまらない | 時間枠を日単位へ広げ、成功ログオンの端末変化や異常時間帯と合わせて追う |
| 複数 DC 環境での検証問い合わせ | PDC エミュレーター側の `4771` は問い合わせ元 DC（PDC エミュレーター以外の DC）の IP を記録する | 全 DC のログを収集し、最初に受信した DC の `4771` でクライアント IP を特定する |

#### 防ぐ側

推測されやすいパスワードの抑止、不要な外部認証経路の削減、NTLM の制限は、[第63章 2.5節](63-ad-hardening.md#ch63-protocols)で扱う設定で強化できます。特権アカウントの分離と、フィッシング耐性のある多要素認証・スマート カードによるサインインは、[第64章 2.3節](64-tier-model.md#ch64-stage3-accounts-paw)と[第65章 2.8節](65-paw-build-example.md#ch65-s07-credentials)の設計と構築手順に従って構成します。

<a id="ch62-detect-pth" name="ch62-detect-pth"></a>

### 4.11 Pass-the-Hash を対話型ログオンと TGT 要求の欠落から見つける

Pass-the-Hash（`T1550.002`）では、すでに管理者として操作できる端末のメモリーから別アカウントの NT ハッシュを取り出し、パスワードを知らないまま別の端末からサーバーへ NTLM で認証します（成立条件と防御設計は[3.1.2節](#ch62-credential-protection-4453b22)・[3.1.3節](#ch62-credential-protection-0a24a57)と[図62-13](#figure-62-security-attacks-defense-tier-model-42)）。接続先サーバーと DC に痕跡が現れるのは、[図62-41](#figure-62-security-attacks-defense-tier-model-39)の段3「NT ハッシュで別のサーバーへ認証する」です。

<a id="figure-62-security-attacks-defense-tier-model-39" name="figure-62-security-attacks-defense-tier-model-39"></a>

![図62-41 Pass-the-Hash の流れと検知の余地](../images/62-security-attacks-defense-tier-model-39.png)

**図62-41**　Pass-the-Hash の流れと検知の余地

[図62-41](#figure-62-security-attacks-defense-tier-model-39)の段1「端末の管理者権限を得る」と段2「メモリーから NT ハッシュを取り出す」は侵害された端末の中で完結するため、DC のイベント ログや MDI のアラートには記録が残りません。一方で端末側（MDE）では、段1の特権ログオンや昇格プロセスが `4672`・`DeviceProcessEvents` に、段2の LSASS メモリー読み取りが MDE の行動ブロック／アラートや `DeviceEvents` に残ります。DC と接続先サーバーのログに痕跡が現れるのは段3であり、接続先サーバーの `4624`（`LogonType = 3`・`NTLM`）と `DeviceLogonEvents`、DC の `4776`、MDI の `Suspicious NTLM authentication` を起点に、その前にあるはずの記録が欠けているかを確認します。

#### 正常なときに残る記録

利用者が自分の端末 `client01` に対話型でサインインし、メンバー サーバー `srv01` の共有にホスト名で接続したとき、記録は次の順で残ります[[36]](#ch62-ref-36)[[79]](#ch62-ref-79)[[10]](#ch62-ref-10)。

| 順 | どこに | 記録 | 意味 |
|---|---|---|---|
| 1 | `client01` | `4624`（`LogonType = 2`・`10`・`11`） | 対話型でサインインした |
| 2 | DC | `4768`（送信元 `IpAddress` は `client01`） | TGT を要求した |
| 3 | DC | `4769`（送信元は `client01`、`ServiceName` は `SRV01$`） | `srv01` のサービス チケットを要求した |
| 4 | `srv01` | `4624`（`LogonType = 3`、`AuthenticationPackageName = Kerberos`） | Kerberos でネットワーク ログオンした |

#### 攻撃のときに変わる所

Pass-the-Hash では、対象アカウントの本人は発信元の端末にサインインしません。攻撃者が使うのは NT ハッシュだけなので、NTLM で認証する場合は Kerberos のチケット要求（`4768`・`4769`）を経ずにサーバーへ認証します。そのため上の表の 1〜3 が残らず、次の記録だけが残ります（発信元でネットワーク資格情報を差し替えた場合は `4624` の `LogonType = 9`・`seclogo` が残ることがあります）。`4776` の `Workstation` と `4624` の `WorkstationName` はクライアント側が名乗る文字列で、偽装できます。ホスト間の突き合わせには、送信元 IP アドレスを結合のキーとして使います[[36]](#ch62-ref-36)[[37]](#ch62-ref-37)。

| どこに | 記録 | 意味 |
|---|---|---|
| `srv01` | `4624`（`LogonType = 3`、`AuthenticationPackageName = NTLM`、`LogonProcessName = NtLmSsp`、送信元は `client01`） | NTLM でネットワーク ログオンした |
| DC | `4776`（`TargetUserName` は対象アカウント、`Workstation` は `client01`、`Status = 0x0`） | `srv01` からの依頼で NTLM 応答を検証した |

**手掛かりは、NTLM のネットワーク ログオンがあることではなく、その前にあるはずの対話型ログオンと TGT 要求が同じ送信元に残っていないことです。** 利用者が実際に端末を使っているなら、対話型ログオンと `4768` が先に残ります。それがないまま、その端末から NTLM 認証だけが届いたなら、パスワード入力を経ずに資格情報材料が使われた疑いが生じます。正常な認証と Pass-the-Hash で残る記録の差を[図62-42](#figure-62-security-attacks-defense-tier-model-43)に示します。

<a id="figure-62-security-attacks-defense-tier-model-43" name="figure-62-security-attacks-defense-tier-model-43"></a>

![図62-42 Pass-the-Hash を見つける手掛かり：あるはずの記録がない](../images/62-security-attacks-defense-tier-model-43.png)

**図62-42**　Pass-the-Hash を見つける手掛かり：あるはずの記録がない

[図62-42](#figure-62-security-attacks-defense-tier-model-43)のとおり、正常な認証では発信元の対話型ログオン、DC の `4768` と `4769`、接続先の Kerberos `4624` がそろうのに対し、Pass-the-Hash では発信元の対話型ログオンと DC の `4768`・`4769` が欠けたまま NTLM の `4624` と DC の `4776` だけが残ります。ただし IP アドレス指定の接続やドメイン未参加機器でも NTLM 認証は発生するため、先行する `4768` と対話型ログオンの有無を必ず合わせて確認します。

Defender for Identity では、Classic 形式の `Suspected identity theft (pass-the-hash)`（External ID `2017`）が2026年11月末で廃止され、端末側の Pass-the-Hash や LSASS 資格情報窃取の監視は Microsoft Defender for Endpoint（MDE）の行動ブロックと封じ込めへ移行しています[[81]](#ch62-ref-81)[[89]](#ch62-ref-89)。端末側の窃取は、次の2つで捉えます。LSASS ダンプの行動検知（`HackTool:Win32/LsassDump.H`／`.M`）と、ASR ルール `Block credential stealing from the Windows local security authority subsystem`（GUID `9e6c4e1f-7d60-472f-ba1a-a39ef669e4b2`）による `DeviceEvents` の `AsrLsassCredentialTheftAudited`／`Blocked` です[[90]](#ch62-ref-90)[[92]](#ch62-ref-92)。AD 側では、次の現行 MDI アラートが異常な NTLM 認証や NT ハッシュからの Kerberos 切替え（overpass-the-hash）を捉えます[[7]](#ch62-ref-7)[[69]](#ch62-ref-69)[[81]](#ch62-ref-81)。

| アラート名 | 見ている差（公開仕様の範囲） | 学習期間（Classic 形式の記載） | 出たときにまず見る所 |
|---|---|---|---|
| `Suspicious NTLM authentication`（`xdr_SuspiciousNtlmAuthentication`）／`Suspicious SMB NTLM authentication attempt`（`xdr_SuspiciousSmbNtlmAuthenticationAttempt`） | 普段の行動や認証経路から外れた不審な NTLM／SMB NTLM 認証 | 公開資料に記載なし | 該当アカウントが直前10時間以内に発信元端末で対話型ログオン・`4768` を行っているか |
| `Suspicious authentication attempt`（`xdr_SuspiciousAuthAttempt`） | 通常の認証パターンから逸脱した不審な認証試行 | 公開資料に記載なし | 発信元 `DeviceName`・`IPAddress` と対象アカウントの Tier 整合性 |
| `Possible overpass-the-hash attack`（`xdr_PossibleOverPassTheHash`） | NT ハッシュなどの Kerberos 鍵で Kerberos チケットを取得する兆候 | 公開資料に記載なし | `4768` の暗号種別と発信元端末の EDR プロセス履歴 |
| `Suspected overpass-the-hash attack (Kerberos)`（Classic `2002`）／`Suspected over-pass-the-hash attack (forced encryption type)`（Classic `2008`） | RC4 を強制した不審な Kerberos 初期認証（overpass-the-hash） | Classic `2002` はなし、`2008` は1か月 | 送信元端末が AES 対応 OS なのに RC4 だけを要求していないか |

#### 突き合わせる

接続先サーバーの NTLM ネットワーク ログオンを起点にして、同じアカウントと同じ送信元の先行記録を全 DC と発信元端末で、時間をさかのぼって探します。

1. 接続先サーバーの `Security` ログから `4624`（`LogonType = 3`、`AuthenticationPackageName = NTLM`）を取り出し、`TargetUserName`、送信元 `IpAddress`、時刻を控えます。
2. すべての DC の `Security` ログで、同じアカウントの `4768` を、その時刻から TGT の有効期間（既定10時間）さかのぼって探し、同じ送信元 IP の記録があるかを確認します。
3. 発信元端末の `Security` ログで、同じアカウントの対話型ログオン（`4624` の `LogonType` が `2`・`10`・`11`）と、ネットワーク資格情報の差し替え（`LogonType = 9`・`seclogo`）を同じ期間で探します。
4. 全 DC に一致する `4768` がなく、発信元端末にも対話型ログオンがなければ、手掛かりとして調査へ回します。

さかのぼる長さを TGT の有効期間（既定10時間）にするのは、朝に端末へサインインして TGT を受け取った利用者が、夕方に初めてサーバーへ IP アドレスで接続するといった正規の業務を誤って拾わないためです。イベント ビューアーの XPath 1.0 クエリは次のとおりです[[36]](#ch62-ref-36)[[37]](#ch62-ref-37)[[70]](#ch62-ref-70)[[79]](#ch62-ref-79)。

```xml
<!-- 接続先サーバー Security ログ：NTLM によるネットワーク ログオン（4624・LogonType 3・NTLM）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4624)] and EventData[Data[@Name='LogonType']='3' and Data[@Name='AuthenticationPackageName']='NTLM']]</Select>
  </Query>
</QueryList>
```

```xml
<!-- DC Security ログ：対象アカウントの 4768・4769・4776 を並べて先行 TGT の有無を見る XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4768 or EventID=4769 or EventID=4776)] and EventData[Data[@Name='TargetUserName']='user01' or Data[@Name='TargetUserName']='user01@AD.EXAMPLE.COM']]</Select>
  </Query>
</QueryList>
```

```xml
<!-- 発信元端末 Security ログ：ネットワーク資格情報ログオン（4624・LogonType 9・seclogo）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4624)] and EventData[Data[@Name='LogonType']='9' and Data[@Name='LogonProcessName']='seclogo']]</Select>
  </Query>
</QueryList>
```

複数サーバーと全 DC を横断して「直前10時間に先行 `4768` がないログオン」を比較・抽出するには、`Invoke-Command` で接続先サーバーの `4624`（`LogonType 3`）と全 DC の `4768` を突き合わせます。発信元クライアントの WinRM／RPC が閉じている環境では、発信元端末上の対話型 `4624` や `LogonType 9` を、端末側または MDE の `DeviceLogonEvents` で別途照合します。例では比較対象を絞るため `$accounts` に試験用アカウント名を指定していますが、実際の調査では対象アカウント名へ置き換えるか `Where-Object` の絞り込みを外して全利用者を点検します。

```powershell
# 接続先サーバーのネットワーク ログオン（4624 LogonType 3）を起点に、全 DC の直前10時間の 4768（同一アカウント・同一送信元 IP）を突き合わせる（読み取り専用）
$accounts = 'detect-pth-ok', 'detect-pth-anom'
$targetServer = 'srv01.ad.example.com'
$dcs = (Get-ADDomainController -Filter *).HostName
$lookback = New-TimeSpan -Hours 10
$readSec = {
    param($xpath)
    Get-WinEvent -LogName Security -FilterXPath $xpath -ErrorAction SilentlyContinue | ForEach-Object {
        $d = @{ Id = $_.Id; Time = $_.TimeCreated; DC = $env:COMPUTERNAME }
        ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        $d
    }
}
$srv = Invoke-Command -ComputerName $targetServer -ScriptBlock $readSec -ErrorAction SilentlyContinue `
    -ArgumentList "*[System[(EventID=4624) and TimeCreated[timediff(@SystemTime) <= 86400000]] and EventData[Data[@Name='LogonType']='3']]" |
    Where-Object { $_['TargetUserName'] -in $accounts } | Sort-Object { $_['Time'] }
$tgts = Invoke-Command -ComputerName $dcs -ScriptBlock $readSec -ErrorAction SilentlyContinue `
    -ArgumentList "*[System[(EventID=4768) and TimeCreated[timediff(@SystemTime) <= 122400000]]]"
$srv | ForEach-Object {
    $row = $_; $ip = $row['IpAddress'] -replace '^::ffff:'
    $prior4768 = @($tgts | Where-Object { $_['TargetUserName'] -eq $row['TargetUserName'] -and ($_['IpAddress'] -replace '^::ffff:') -eq $ip -and $_['Time'] -le $row['Time'] -and $_['Time'] -ge ($row['Time'] - $lookback) }).Count
    [pscustomobject]@{
        Account          = $row['TargetUserName']
        TargetServer     = ($row['DC'] -split '\.')[0]
        SourceIP         = $ip
        TargetLogonPkg   = $row['AuthenticationPackageName']
        PriorDC4768Count = $prior4768
    }
} | Format-Table -AutoSize
```

Defender XDR の Advanced Hunting では、`IdentityLogonEvents` の NTLM ログオン成功（`Protocol =~ "Ntlm"`）に同じ `AccountName` と `IPAddress` の Kerberos ログオン成功を左外部結合し、各 NTLM ログオンから直前10時間以内の Kerberos ログオン件数が0件の組み合わせだけを抽出します[[68]](#ch62-ref-68)。さらに端末側（MDE）では、`DeviceEvents` の LSASS 資格情報窃取 ASR イベント（`AsrLsassCredentialTheftAudited`／`Blocked`）と接続先サーバーの `DeviceLogonEvents`（`Protocol =~ "Ntlm"`、および2026年8月追加の `AdditionalFields.TokenHasDomainAdminSid` 等の特権トークン情報）を同じ時刻範囲で照合します[[87]](#ch62-ref-87)[[88]](#ch62-ref-88)[[90]](#ch62-ref-90)。

```kql
// 同じアカウント・同じ送信元 IP で各 NTLM ログオンの直前10時間以内に Kerberos ログオンがない記録を抽出する
let lookback = 10h;
let ntlmLogons =
    IdentityLogonEvents
    | where Timestamp > ago(24h)
    | where Protocol =~ "Ntlm" and ActionType == "LogonSuccess"
    | where not(AccountName endswith "$")
    | extend AccountKey = tolower(AccountName)
    | project NtlmTime = Timestamp, AccountKey, AccountName, IPAddress, DeviceName, DestinationDeviceName, LogonType;
let kerbLogons =
    IdentityLogonEvents
    | where Timestamp > ago(24h + lookback)
    | where Protocol =~ "Kerberos" and ActionType == "LogonSuccess"
    | extend AccountKey = tolower(AccountName)
    | project KerbTime = Timestamp, AccountKey, IPAddress;
ntlmLogons
| join kind=leftouter kerbLogons on AccountKey, IPAddress
| summarize AccountName = take_any(AccountName),
            PriorKerbCount = countif(KerbTime between ((NtlmTime - lookback) .. NtlmTime))
    by NtlmTime, AccountKey, IPAddress, DeviceName, DestinationDeviceName, LogonType
| where PriorKerbCount == 0
| project NtlmTime, AccountName, IPAddress, DeviceName, DestinationDeviceName, LogonType, PriorKerbCount
| order by NtlmTime desc
```

```kql
// 端末側（MDE）：LSASS 窃取 ASR イベントや接続先サーバーへの NTLM ネットワーク ログオン（特権トークン含む）を抽出する
union
    (DeviceEvents
     | where Timestamp > ago(24h)
     | where ActionType in ("AsrLsassCredentialTheftAudited", "AsrLsassCredentialTheftBlocked")
     | project Timestamp, Source = "MDE-ASR", DeviceName, AccountName = InitiatingProcessAccountName, RemoteIP = "", Detail = strcat(InitiatingProcessFileName, " ", InitiatingProcessCommandLine)),
    (DeviceLogonEvents
     | where Timestamp > ago(24h)
     | where ActionType == "LogonSuccess" and LogonType == "Network" and Protocol =~ "Ntlm"
     | where not(AccountName endswith "$")
     | extend HasDomainAdmin = tostring(parse_json(AdditionalFields).TokenHasDomainAdminSid)
     | project Timestamp, Source = "MDE-Logon", DeviceName, AccountName, RemoteIP, Detail = strcat("Protocol=", Protocol, " DA=", HasDomainAdmin))
| order by Timestamp desc
```

#### 実機での見え方

`detect-pth-ok` がクライアント端末 `CLIENT01`（`10.10.10.190`）へ対話型でサインインし、メンバー サーバー `SRV01` へホスト名で接続したときの記録は、次のとおりです。DC 側の `Security` ログ（[画面62-22a](#ch62-screen-verify-61-50-a)）には `18:02:30` の `4768` に続いて `CLIENT01$` 宛て（`18:02:30`）と `SRV01$` 宛て（`18:02:33`、`Logon GUID = {b0207084-89f2-05c4-cb97-3b9e505d0a24}`）の `4769` が並び、`4776` は0件です。接続先 `SRV01` の `4624`（[画面62-22b](#ch62-screen-verify-61-50-b)）は、同じ `Logon GUID` で `Logon Type = 3`・`Logon Process = Kerberos`・`Authentication Package = Kerberos`・`Source Network Address = 10.10.10.190` として記録されます。

<a id="ch62-screen-verify-61-50-a" name="ch62-screen-verify-61-50-a"></a>

![画面62-22a 正常なとき：DC01 の Security ログ絞り込み一覧（detect-pth-ok の 4768 と 4769 が並び、4776 は0件）](../images/captures/VERIFY-61-50-a.png)

**画面62-22a**　正常なとき：DC01 の Security ログ絞り込み一覧（detect-pth-ok の 4768 と 4769 が並び、4776 は0件）

<a id="ch62-screen-verify-61-50-b" name="ch62-screen-verify-61-50-b"></a>

![画面62-22b 正常なとき：SRV01 のイベント 4624（detect-pth-ok、Logon Type 3・Authentication Package Kerberos）](../images/captures/VERIFY-61-50-b.png)

**画面62-22b**　正常なとき：SRV01 のイベント 4624（detect-pth-ok、Logon Type 3・Authentication Package Kerberos）

次に、`detect-pth-anom` が一度もサインインしていない端末 `CLIENT01` から、そのアカウントの資格情報を指定して `SRV01` へ IP アドレスで接続すると、Pass-the-Hash と同じ「先行する対話型ログオンも `4768` もないまま NTLM ネットワーク ログオンだけが届く」記録の形になります。同じ絞り込み条件で DC を見ると（[画面62-22c](#ch62-screen-verify-61-50-c)）、`4768` と `4769` は0件で `18:02:52` の `4776`（`Logon Account: detect-pth-anom`、`Source Workstation: CLIENT01`）だけが残り、`SRV01` の `4624`（[画面62-22d](#ch62-screen-verify-61-50-e)）は `Workstation Name = CLIENT01`・`Source Network Address = 10.10.10.190`・`Logon Process = NtLmSsp`・`Authentication Package = NTLM` になります。接続先 `SRV01` の `4624` と全 DC の `4768` を突き合わせた結果が[画面62-22e](#ch62-screen-verify-61-50-d)です。

<a id="ch62-screen-verify-61-50-c" name="ch62-screen-verify-61-50-c"></a>

![画面62-22c 先行ログオンがないとき：DC01 の Security ログ絞り込み一覧（detect-pth-anom は 4776 のみで 4768・4769 は0件）](../images/captures/VERIFY-61-50-c.png)

**画面62-22c**　先行ログオンがないとき：DC01 の Security ログ絞り込み一覧（detect-pth-anom は 4776 のみで 4768・4769 は0件）

<a id="ch62-screen-verify-61-50-e" name="ch62-screen-verify-61-50-e"></a>

![画面62-22d 先行ログオンがないとき：SRV01 のイベント 4624（detect-pth-anom、Logon Type 3・Logon Process NtLmSsp・Authentication Package NTLM）](../images/captures/VERIFY-61-50-e.png)

**画面62-22d**　先行ログオンがないとき：SRV01 のイベント 4624（detect-pth-anom、Logon Type 3・Logon Process NtLmSsp・Authentication Package NTLM）

<a id="ch62-screen-verify-61-50-d" name="ch62-screen-verify-61-50-d"></a>

![画面62-22e SRV01 の 4624 と全 DC の 4768 の突き合わせ結果（detect-pth-ok は Kerberos・PriorDC4768Count 1、detect-pth-anom は NTLM・PriorDC4768Count 0）](../images/captures/VERIFY-61-50-d.png)

**画面62-22e**　SRV01 の 4624 と全 DC の 4768 の突き合わせ結果（detect-pth-ok は Kerberos・PriorDC4768Count 1、detect-pth-anom は NTLM・PriorDC4768Count 0）

発信元端末側でネットワーク資格情報を差し替えたセッションの個別の記録は、アカウント `audit-netcred01`（`2026/12/02 9:15:59`）の例で確かめます。発信元端末の `4624`（`Logon Type = 9`・`Logon Process = seclogo`・`Network Account Name = audit-netcred01`、[画面62-23a](#ch62-screen-verify-61-39-a)）と、接続先サーバーの `4624`（`Logon Type = 3`・`NTLM`・`NTLM V2`・`Source Network Address = 10.10.10.190`、[画面62-23b](#ch62-screen-verify-61-39-b)）が同じ秒に対になって記録されます。

<a id="ch62-screen-verify-61-39-a" name="ch62-screen-verify-61-39-a"></a>

![画面62-23a 発信元端末 Security ログ イベント 4624（差し替えの例：LogonType 9・seclogo・General タブ）](../images/captures/VERIFY-61-39-a.png)

**画面62-23a**　発信元端末 Security ログ イベント 4624（差し替えの例：LogonType 9・seclogo・General タブ）

<a id="ch62-screen-verify-61-39-b" name="ch62-screen-verify-61-39-b"></a>

![画面62-23b 接続先サーバー Security ログ イベント 4624（差し替えの例：LogonType 3・NTLM・General タブ）](../images/captures/VERIFY-61-39-b.png)

**画面62-23b**　接続先サーバー Security ログ イベント 4624（差し替えの例：LogonType 3・NTLM・General タブ）

| 見る所 | 正常なとき（`detect-pth-ok`：画面62-22a・b・e） | 先行ログオンがないとき（`detect-pth-anom`：画面62-22c・d・e／個別の例 `audit-netcred01`：画面62-23a・b） |
|---|---|---|
| DC の `4768`（同じアカウント、同じ送信元、直前10時間） | ある（`PriorDC4768Count = 1`、`18:02:30`） | ない（`PriorDC4768Count = 0`） |
| DC の `4769`（対象サーバー宛て） | ある（`SRV01$`、`18:02:33`） | ない（0件） |
| DC の `4776`（NTLM 検証） | ない（0件） | ある（`18:02:52`、`Workstation = CLIENT01`） |
| 接続先 `SRV01` の `4624` 認証パッケージ | `Kerberos`（`Logon Type = 3`） | `NTLM`（`NtLmSsp`、`Logon Type = 3`；個別の例 画面62-23b では `NTLM V2` も確認） |
| 発信元端末の `4624`（端末側または MDE で確認） | 対話型（`2`・`10`・`11`）がある | 対話型は0件（ネットワーク資格情報差し替え時は画面62-23a のように `Logon Type = 9`・`seclogo` が残る場合あり） |

#### 手掛かりの限界

この突き合わせだけで、すべての Pass-the-Hash を過不足なく判別できるわけではありません。

| 場合 | なぜ同じ形になる、または見えないか | どう扱うか |
|---|---|---|
| サーバーへ IP アドレスで接続した正規の利用 | IP アドレス指定では Kerberos を使えず NTLM になるが、利用者は端末にサインインしているため対話型ログオンと `4768` は残る | 直前10時間に同じ送信元の `4768` があれば手掛かりから外す |
| ドメイン未参加機器、NTLM 専用アプリ、管理者による正規の `runas /netonly` | 対話型ログオンも `4768` もないまま NTLM だけが届き、`runas /netonly` でも `Logon Type = 9` が残る | 既知の送信元とアカウントの組み合わせを一覧にして除外し、呼び出し元プロセス（`4688` や MDE `DeviceProcessEvents`）と Tier を確認する |
| 盗んだ NT ハッシュで RC4 の TGT（`4768`）を要求し Kerberos で接続した（Overpass-the-Hash） | NT ハッシュは RC4-HMAC の鍵でもあるため `4768`（`TicketEncryptionType = 0x17`）と Kerberos の `4624` が残り、NTLM 起点の突き合わせに掛からない | AES 対応 OS の端末から RC4 の `4768`（`0x17`）が出ていないかを別に確認し、MDI の `Possible overpass-the-hash attack`（`xdr_PossibleOverPassTheHash`）、Classic の `2002`・`2008` と MDE 端末監視を併用する |
| 対象アカウントの本人が実際にその端末へサインインしていた | 対話型ログオンも `4768` も残っているため、ログの有無だけでは差が出ない | 端末側の MDE 監視（LSASS アクセス検知・ASR）と、上位アカウントを下位端末に残さない設計で補う |
| 複数 DC 環境でのログ分散 | NTLM の `4776` が DC01 に、Kerberos の `4768` が DC02 に分かれて記録されることがある | 1台の DC だけで `4768` がないと判断せず、必ず全 DC の `4768` を横断照会する |

#### 防ぐ側

Protected Users への加入は[第60章 2.4節](60-privileged-access.md#ch60-protected-users)で、Windows Server 2025／Windows 11 24H2 以降の `BlockNTLM` による NTLM 認証の遮断は[第63章 2.5節](63-ad-hardening.md#ch63-protocols)で設定します（`BlockNTLM` の実機確認は[第32章 4.8節](32-ntlm-authentication.md#ch32-observe-smb-block)）。さらに、上位 Tier の資格情報を下位端末のメモリーへ残さない境界分離と Credential Guard・専用管理端末の構成は[第64章 1.4節](64-tier-model.md#ch64-boundary-controls)および[第65章 2.8節](65-paw-build-example.md#ch65-s07-credentials)で設計します。

<a id="ch62-detect-ptt" name="ch62-detect-ptt"></a>

### 4.12 Pass-the-Ticket を TGT 発行元とサービス チケット要求元の不一致から見つける

Pass-the-Ticket（`T1550.003`）では、ある端末のメモリーから取り出した Kerberos チケット（主に TGT）を別の端末へ持ち込み、パスワードやハッシュを使わずにサービス チケットを要求します（仕組みと軽減策は[3.1.2節](#ch62-credential-protection-4453b22)と[図62-14](#figure-62-security-attacks-defense-tier-model-44)）。DC のログで異常を捉えられるのは、[図62-43](#figure-62-security-attacks-defense-tier-model-40)の段3「別の端末でチケットを提示する」です。

<a id="figure-62-security-attacks-defense-tier-model-40" name="figure-62-security-attacks-defense-tier-model-40"></a>

![図62-43 Pass-the-Ticket の流れと検知の余地](../images/62-security-attacks-defense-tier-model-40.png)

**図62-43**　Pass-the-Ticket の流れと検知の余地

[図62-43](#figure-62-security-attacks-defense-tier-model-40)の段1・段2は Pass-the-Hash と同じく端末の中で完結するため、DC のログや MDI のアラートには記録が残りません。一方で端末側（MDE）では、段1の昇格プロセスが `DeviceProcessEvents` に、段2の LSASS からのチケット読み出しが MDE アラートや `DeviceEvents` に残ります。DC 側で異常を捉えられるのは段3であり、ある IP アドレスに対して発行した TGT（`4768`）が、その IP とは異なる別の端末の IP アドレスからサービス チケット要求（`4769`）として提示された不一致が、DC のイベントと MDI アラート（`Suspected pass-the-ticket attack`／Classic `2018`）の根拠になります。別端末からの DC ポート `88` への発信プロセスは MDE の `DeviceNetworkEvents` で追えます。

#### 正常なときに残る記録

通常の利用では、利用者がサインインして TGT を受け取った端末が、そのまま DC へサービス チケットを要求します[[79]](#ch62-ref-79)[[10]](#ch62-ref-10)[[36]](#ch62-ref-36)。

| 順 | どこに | 記録 | 意味 |
|---|---|---|---|
| 1 | DC | `4768`（`TargetUserName = user01`、`IpAddress` は端末 A） | 端末 A が TGT を要求して受け取った |
| 2 | DC | `4769`（`TargetUserName = user01@AD.EXAMPLE.COM`、`IpAddress` は同じ端末 A） | TGT を持つ同じ端末 A がサービス チケットを要求した |
| 3 | 接続先サーバー | `4624`（`Kerberos`、`LogonGuid` が `4769` と一致、送信元は端末 A） | 端末 A がサービス チケットを提示してログオンした |

#### 攻撃のときに変わる所

Pass-the-Ticket では、TGT を受け取った端末 A とは別の端末 B にチケットが持ち込まれるため、端末 B からの `4768` が一度もないまま、端末 B の IP アドレスから同じアカウントの `4769` が DC へ届きます。

**手掛かりは、サービス チケットの要求（`4769`）があることではなく、その `4769` の送信元 IP アドレスに同じアカウントの先行する `4768`（TGT 発行）が1件も対応していないことです。** TGT は取得した端末上でそのまま使われるのが通常の流れであるため、発行先 IP と利用元 IP の食い違いが持ち出しの兆候になります。正常な利用と Pass-the-Ticket で生じる送信元の差を[図62-44](#figure-62-security-attacks-defense-tier-model-45)に示します。

<a id="figure-62-security-attacks-defense-tier-model-45" name="figure-62-security-attacks-defense-tier-model-45"></a>

![図62-44 Pass-the-Ticket を見つける手掛かり：チケットを受け取った端末と、使った端末が違う](../images/62-security-attacks-defense-tier-model-45.png)

**図62-44**　Pass-the-Ticket を見つける手掛かり：チケットを受け取った端末と、使った端末が違う

[図62-44](#figure-62-security-attacks-defense-tier-model-45)のとおり、正常な利用では `4768` と `4769` の送信元 IP アドレスが一致するのに対し、Pass-the-Ticket では `4768` の送信元と `4769` の送信元が食い違います。ただしアドレスが切り替わる端末や NAT 配下でも同じ不一致が見えるため、ネットワーク構成と全 DC の `4768` を確認してください。

Defender for Identity では、次のアラートがこの差を捉えます[[7]](#ch62-ref-7)[[69]](#ch62-ref-69)[[81]](#ch62-ref-81)。

| アラート名 | 見ている差（公開仕様の範囲） | 学習期間（Classic 形式の記載） | 出たときにまず見る所 |
|---|---|---|---|
| `Suspected pass-the-ticket attack`（`xdr_PassTheTicketAttack`） | ある端末で発行された Kerberos チケットが別の端末で再利用されたこと | 公開資料に記載なし | 全 DC の `4768` で2台目の IP に正規の TGT 発行がないか、Wi-Fi／VPN の切替えでないか |
| `Suspected identity theft (pass-the-ticket)`（Classic `2018`） | 同一の Kerberos チケットが2台以上の異なるコンピューターで使われたこと | Classic `2018` はなし | 2台の端末が同一利用者の正規端末でないか、直後の接続先サーバーと操作内容 |

#### 突き合わせる

すべての DC の `4769` を起点にして、同じアカウント・同じ送信元 IP の `4768` が TGT 有効期間（既定10時間）の内にあるかを突き合わせます。

1. 全 DC の `Security` ログから `4769` を取り出し、アカウント名（`@レルム` より前）、送信元 `IpAddress`、`ServiceName`、`LogonGuid`、時刻を控えます。
2. 同じく全 DC の `Security` ログから `4768` を取得し、`4769` の時刻から TGT の有効期間（既定10時間）さかのぼった範囲に「同じアカウントかつ同じ送信元 IP」の `4768` があるかを照合します。
3. 一致する `4768` がない `4769` について、同じアカウントの `4768` が別 IP に出ていれば、2台の端末の所有者とネットワーク切替えの有無を確認します。

10時間の時間枠は、TGT の既定の有効期間に合わせて、朝に受け取った TGT をそのまま同じ端末で午後まで使う正規の動作を一致扱いにするためです。イベント ビューアーで対象アカウントの `4768` と `4769` を並べて見る XPath 1.0 クエリは次のとおりです（`4768` の `TargetUserName` はユーザー名単体、`4769` は `ユーザー名@レルム` 形式のため両方を条件に含めます）[[10]](#ch62-ref-10)[[70]](#ch62-ref-70)[[79]](#ch62-ref-79)。

```xml
<!-- DC Security ログ：対象アカウントの TGT 発行（4768）と TGS 要求（4769）を並べて抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4768 or EventID=4769)] and EventData[Data[@Name='TargetUserName']='user01' or Data[@Name='TargetUserName']='user01@AD.EXAMPLE.COM']]</Select>
  </Query>
</QueryList>
```

全 DC を横断して「`4769` の送信元 IP に対応する直前10時間の同一アカウント `4768` があるか（`MatchingTGT`）」を照合するには、`Invoke-Command` で全 DC の `4768` と `4769` を突き合わせます（日常監視では末尾に `| Where-Object { -not $_.MatchingTGT }` を付けて不一致行だけを抽出します）。例では `$accounts` に対象アカウント名を並べています。実運用では調査対象名へ差し替えるか `Where-Object` の絞り込みを外して全アカウントを点検します。

```powershell
# 全 DC 横断で、4769 の送信元 IP に直前10時間の同一アカウント 4768 が対応するかを照合し、対応の有無（MatchingTGT）を並べる（読み取り専用）
$accounts = 'detect-krb-ok', 'detect-ptt01'
$dcs = (Get-ADDomainController -Filter *).HostName
$lifetime = New-TimeSpan -Hours 10
$readSec = {
    param($xpath)
    Get-WinEvent -LogName Security -FilterXPath $xpath -ErrorAction SilentlyContinue | ForEach-Object {
        $d = @{ Id = $_.Id; Time = $_.TimeCreated; DC = $env:COMPUTERNAME }
        ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        $d
    }
}
$readKerb = {
    param($id, $windowMs)
    Invoke-Command -ComputerName $dcs -ScriptBlock $readSec -ErrorAction SilentlyContinue -ArgumentList "*[System[(EventID=$id) and TimeCreated[timediff(@SystemTime) <= $windowMs]]]" |
        ForEach-Object { [pscustomobject]@{ DC = $_['DC']; Time = $_['Time']; Account = ($_['TargetUserName'] -replace '@.*$'); Service = $_['ServiceName']; Ip = ($_['IpAddress'] -replace '^::ffff:') } } |
        Where-Object { $_.Account -in $accounts }
}
$tgts = & $readKerb 4768 (46 * 3600 * 1000)
$tgss = & $readKerb 4769 (46 * 3600 * 1000)
$tgss | Sort-Object Time | ForEach-Object {
    $s = $_
    $hit = $tgts | Where-Object { $_.Account -eq $s.Account -and $_.Ip -eq $s.Ip -and $_.Time -le $s.Time -and $_.Time -ge ($s.Time - $lifetime) } | Select-Object -First 1
    [pscustomobject]@{
        Time4769       = $s.Time.ToString('MM/dd HH:mm:ss')
        Account        = $s.Account
        Service        = $s.Service
        ClientAddr4769 = $s.Ip
        ClientAddr4768 = if ($hit) { $hit.Ip } else { '-' }
        MatchingTGT    = [bool]$hit
    }
} | Format-Table -AutoSize
```

Defender XDR の Advanced Hunting では、`IdentityLogonEvents` の Kerberos リソース アクセス（`Protocol =~ "Kerberos"`、`Resource Access`・`Delegated Resource Access`）に同じ `AccountName` と `IPAddress` の TGT／初期認証を左外部結合し、各アクセスから直前10時間以内の先行認証件数が0件の組み合わせだけを抽出します[[68]](#ch62-ref-68)。該当端末が MDE 登録済みであれば、同じ時刻に DC のポート `88` へ接続したプロセス（`DeviceNetworkEvents`）と、先行する端末側の LSASS 異常アクセス（`DeviceEvents`）を重ねて確認します[[88]](#ch62-ref-88)。

```kql
// 各 Kerberos リソース アクセスの直前10時間以内に、同じ送信元 IP からの Kerberos 初期認証がない記録を抽出する
let lookback = 10h;
let tgsActivity =
    IdentityLogonEvents
    | where Timestamp > ago(24h)
    | where Protocol =~ "Kerberos" and ActionType == "LogonSuccess"
    | where LogonType in ("Resource Access", "Delegated Resource Access")
    | where not(AccountName endswith "$")
    | extend AccountKey = tolower(AccountName)
    | project AccessTime = Timestamp, AccountKey, AccountName, IPAddress, DeviceName, DestinationDeviceName;
let tgtOrInteractive =
    IdentityLogonEvents
    | where Timestamp > ago(24h + lookback)
    | where Protocol =~ "Kerberos" and ActionType == "LogonSuccess"
    | where LogonType in ("Interactive Logon", "Interactive Logon with Certificate", "Credentials Validation")
    | extend AccountKey = tolower(AccountName)
    | project AuthTime = Timestamp, AccountKey, IPAddress;
tgsActivity
| join kind=leftouter tgtOrInteractive on AccountKey, IPAddress
| summarize AccountName = take_any(AccountName),
            PriorTgtSameIp = countif(AuthTime between ((AccessTime - lookback) .. AccessTime))
    by AccessTime, AccountKey, IPAddress, DeviceName, DestinationDeviceName
| where PriorTgtSameIp == 0
| project AccessTime, AccountName, IPAddress, DeviceName, DestinationDeviceName, PriorTgtSameIp
| order by AccessTime desc
```

#### 実機での見え方

[画面62-24](#ch62-screen-verify-61-51)は、全 DC を横断して `detect-krb-ok` と `detect-ptt01` の `4769` に対して同じ送信元 IP の先行 `4768` を照合した結果です。`detect-krb-ok`（`12/03 18:03:08`、`SRV01$`）および `detect-ptt01` がクライアント端末 `CLIENT01`（`10.10.10.190`）自身から出した4件の `4769`（`18:05:19`〜`18:11:50`）では、`ClientAddr4769` と `ClientAddr4768` がともに `10.10.10.190` で一致し `MatchingTGT = True` になります。一方、最終行（`12/03 18:23:08`、`detect-ptt01`、`DC01$`）では、`detect-ptt01` が `CLIENT01`（`10.10.10.190`）で受け取った TGT を使って別ホスト `SRV01`（`10.10.10.163`）から TGS 要求を送っているため、`.163` からの先行 `4768` が存在せず `ClientAddr4768 = -`、`MatchingTGT = False` として浮かび上がります。個々のイベントの `Client Address` と `Logon GUID` の位置は、別アカウント（`audit-kerbip01`）の `DC02` ログである `4768`（`CLIENT01` の `::ffff:10.10.10.190`、`9:30:34`、[画面62-25a](#ch62-screen-verify-61-40-a)）と、`SRV01`（`::ffff:10.10.10.163`）からの `DC01$` 宛て `4769`（`9:30:43`、[画面62-25b](#ch62-screen-verify-61-40-b)）で確認できます。

<a id="ch62-screen-verify-61-51" name="ch62-screen-verify-61-51"></a>

![画面62-24 全 DC の 4768・4769 送信元 IP 突き合わせ結果（detect-krb-ok・CLIENT01 発の detect-ptt01 は MatchingTGT True、SRV01 10.10.10.163 発の detect-ptt01 は ClientAddr4768 -・MatchingTGT False）](../images/captures/VERIFY-61-51.png)

**画面62-24**　全 DC の 4768・4769 送信元 IP 突き合わせ結果（detect-krb-ok・CLIENT01 発の detect-ptt01 は MatchingTGT True、SRV01 10.10.10.163 発の detect-ptt01 は ClientAddr4768 -・MatchingTGT False）

<a id="ch62-screen-verify-61-40-a" name="ch62-screen-verify-61-40-a"></a>

![画面62-25a DC02 の Security ログ イベント 4768（CLIENT01 10.10.10.190 への TGT 発行・General タブ）](../images/captures/VERIFY-61-40-a.png)

**画面62-25a**　DC02 の Security ログ イベント 4768（CLIENT01 10.10.10.190 への TGT 発行・General タブ）

<a id="ch62-screen-verify-61-40-b" name="ch62-screen-verify-61-40-b"></a>

![画面62-25b DC02 の Security ログ イベント 4769（SRV01 10.10.10.163 からの TGS 要求・General タブ）](../images/captures/VERIFY-61-40-b.png)

**画面62-25b**　DC02 の Security ログ イベント 4769（SRV01 10.10.10.163 からの TGS 要求・General タブ）

| 見る所 | 正常なとき（画面62-24 の 1〜5行目：`detect-krb-ok`・`detect-ptt01`） | 別ホストから TGT を提示したとき（画面62-24 の最終行：`detect-ptt01`／個別欄は画面62-25a・b） |
|---|---|---|
| `4768` の `Client Address` | `10.10.10.190`（`CLIENT01`）で自身の `4768` を取得 | 取得元の端末 IP（`10.10.10.190`）のみに `4768` がある |
| `4769` の `Client Address` | `10.10.10.190`（`4768` と一致） | 持ち込み先の別ホスト IP（`10.10.10.163`、`SRV01`）から `4769` が届く |
| `4769` の送信元 IP に対する先行 `4768` | ある（`ClientAddr4768 = 10.10.10.190`、`MatchingTGT = True`） | ない（`ClientAddr4768 = -`、`MatchingTGT = False`） |
| `4769` の `Logon GUID` | 接続先 `4624` の `LogonGuid` と一致する | 画面62-25b の `{bcd3cecf-a281-f4fa-6c5d-e0ebfe861031}` を手掛かりに、後続の `4624` を追跡できる |

#### 手掛かりの限界

送信元 IP の不一致は、正規のネットワーク変動や Kerberos 委任でも生じます。

| 場合 | なぜ同じ形になる、または見えないか | どう扱うか |
|---|---|---|
| Wi-Fi と有線 LAN の切替え、DHCP 再割り当て、VPN 再接続 | 同一端末のまま IP アドレスだけが変わるため、古い IP の `4768` と新しい IP の `4769` が並ぶ | DHCP／VPN の払い出し記録で2つの IP が同一端末の MAC・デバイス ID に属するかを照合する |
| 非制約委任（Unconstrained Delegation）が有効なサーバーによる転送 TGT の使用 | 利用者から転送可能な TGT を受け取った委任先サーバーの IP アドレスから利用者名義の `4769` が DC へ送信されるため、利用者の `4768` の IP と一致しない | 委任を許可したサーバーの IP を既知一覧として区別しつつ、非制約委任そのものを廃止する（[3.4.2節](#ch62-delegation-and-policy-c832a20)） |
| 複数 DC 環境でのログ分散 | `4768` を発行した DC と `4769` を受けた DC が別になることがある | 1台の DC だけで判定せず、全 DC の `4768` と `4769` を集約してから突き合わせる |
| NAT 装置やロード バランサー配下 | 送信元 IP が変換され、端末単位の対応が崩れる | デバイス名や MDE の端末ログ（`DeviceNetworkEvents`）と合わせて識別する |
| チケットを盗んだのと同じ端末の中でそのまま使用した | `4768` と `4769` の送信元 IP が一致し、差が出ない | 端末側の MDE 監視（LSASS アクセス検知・ASR）と特権アカウントの端末分離で補う |

#### 防ぐ側

Protected Users への加入により TGT 有効期間を4時間に短縮して更新を禁止する仕組みと、加入の手順は[第60章 2.4節](60-privileged-access.md#ch60-protected-users)で説明します。さらに、認証ポリシーとサイロで特権アカウントの TGT を使える端末自体を KDC 側で制限する構成は[第64章 3.2節](64-tier-model.md#ch64-kdc-auth-silos)、専用管理端末へのログオンの限定は[第65章 2.5節](65-paw-build-example.md#ch65-s04-logon)、専用管理端末の保守は[第65章 2.9節](65-paw-build-example.md#ch65-s08-baseline)で設計します。

<a id="ch62-detect-kerberoasting" name="ch62-detect-kerberoasting"></a>

### 4.13 Kerberoasting を短時間の多数 SPN 要求と後続ログオンの欠落から見つける

Kerberoasting（`T1558.003`）では、一般ユーザーが SPN を持つサービス アカウント宛てのサービス チケット（TGS）を DC から取得し、サーバーへ接続せずに手元へ持ち出してオフラインでパスワードを推測します（成立条件と暗号欄の読み方は[3.2.1節](#ch62-kerberos-protection-5050fba)・[3.2.2節](#ch62-kerberos-protection-b72ce35)と[図62-16](#figure-62-security-attacks-defense-tier-model-46)）。オフライン解読自体は DC の外で行われるため、DC で捉えられるのは[図62-45](#figure-62-security-attacks-defense-tier-model-34)の段1「SPN を持つアカウントを探す」（[4.9節](#ch62-detect-recon)）と段2「サービス チケットを要求する」です。

<a id="figure-62-security-attacks-defense-tier-model-34" name="figure-62-security-attacks-defense-tier-model-34"></a>

![図62-45 Kerberoasting の流れと検知の余地](../images/62-security-attacks-defense-tier-model-34.png)

**図62-45**　Kerberoasting の流れと検知の余地

[図62-45](#figure-62-security-attacks-defense-tier-model-34)で記録が残らないのは段3だけです。段2で受け取ったチケットを攻撃者の端末で解読する処理は DC と通信しないため、防御側が検知できるのは解読前の段1・段2と、解読後にサービス アカウントとしてサインインする段4に限られます。端末側（MDE）では、段1の LDAP 照会と段2の DC ポート `88` への接続プロセスが `DeviceNetworkEvents` に、段4の接続先サーバーへのログオン成功が `DeviceLogonEvents` に残ります。

#### 正常なときに残る記録

通常の利用では、利用者は自分が実際にアクセスする少数のサービス（ファイル共有や業務アプリなど）のチケットだけを要求し、直後にその対象サーバーへ Kerberos で接続します[[10]](#ch62-ref-10)[[36]](#ch62-ref-36)。

| 順 | どこに | 記録 | 意味 |
|---|---|---|---|
| 1 | DC | `4769`（使用する少数の `ServiceName`、`TicketEncryptionType = 0x12` の AES256） | 接続先サービスのチケットを要求した |
| 2 | 接続先サーバー | `4624`（`LogonType = 3`、`Kerberos`、`LogonGuid` が `4769` と一致） | 受け取ったチケットを使って実際にサービスへ接続した |

#### 攻撃のときに変わる所

Kerberoasting では、1つのアカウントが短時間に多数の異なる、ユーザーのアカウントで動かすサービス（`ServiceName` の末尾が `$` 以外で、`krbtgt` 以外の対象）へ `4769` を連続発行します。しかも目的はオフライン解読なので、チケットを取得した対象サーバーへの後続ログオン（`4624`）が続きません。RC4 が許可されたアカウントが存在する環境では、計算の軽い `TicketEncryptionType = 0x17`（RC4-HMAC）が要求される点も目立ちます。

**手掛かりは、`4769` が1件出たことではなく、1つのアカウントが短時間に普段使わない多数のサービス アカウントのチケットをまとめて要求し、その先にサーバーへの接続（`4624`）が続いていないことです。** 暗号方式が AES（`0x12`）であっても、要求するサービス数の急増と後続ログオンの欠落、直前の SPN 探索（4.9節）の連鎖で差が現れます。正常な利用と Kerberoasting の差を[図62-46](#figure-62-security-attacks-defense-tier-model-47)に示します。

<a id="figure-62-security-attacks-defense-tier-model-47" name="figure-62-security-attacks-defense-tier-model-47"></a>

![図62-46 Kerberoasting を見つける手掛かり：使わないサービスのチケットを、まとめて求める](../images/62-security-attacks-defense-tier-model-47.png)

**図62-46**　Kerberoasting を見つける手掛かり：使わないサービスのチケットを、まとめて求める

[図62-46](#figure-62-security-attacks-defense-tier-model-47)のとおり、正常な利用では少数のサービス チケット要求に続けて対象サーバーの `4624` が残るのに対し、Kerberoasting では使わない多数のサービス アカウントへの `4769` が短時間に並び、後続の接続が欠けます。ただし時間をかけて1件ずつ要求されると件数の差は小さくなるため、暗号種別や直前の LDAP 探索も合わせて見てください。

Defender for Identity では、次のアラートがこの差を捉えます[[7]](#ch62-ref-7)[[69]](#ch62-ref-69)[[81]](#ch62-ref-81)。

| アラート名 | 見ている差（公開仕様の範囲） | 学習期間（Classic 形式の記載） | 出たときにまず見る所 |
|---|---|---|---|
| `Possible Kerberoasting attack`（`xdr_PossibleKerberoastingAttack`） | 短時間の多数 SPN 要求や異常な暗号指定を伴う TGS 要求 | 公開資料に記載なし | 要求元アカウントが要求した異なる SPN 数、`TicketEncryptionType`、`ServiceSupportedEncryptionTypes` |
| `Possible Kerberoasting attack following a suspicious LDAP query`（`xdr_PossibleKerberoastingFollowingSuspiciousLdapQuery`）／`Possible Kerberoasting attack using a stealthy LDAP search`（`xdr_PossibleStealthyLdapKerberoastingAttack`）／`Possible Kerberoasting LDAP reconnaissance`（`xdr_PossibleKerberoastingLdapRecon`） | 直前の SPN 探索（段1）と、それに続く TGS 要求（段2）の連鎖 | 公開資料に記載なし | 同一 `IPAddress` の `IdentityQueryEvents` と `4769` の時刻差、対象サービス アカウントの権限 |
| `Suspicious Kerberos SPN request`（`xdr_SuspiciousAuthAttempt`） | 通常の利用傾向から外れた SPN へのチケット要求 | 公開資料に記載なし | 要求元の端末が普段そのサービスを使う役割か |
| `Suspected Kerberos SPN exposure`（Classic `2410`） | Kerberoasting の対象となり得る不審な SPN チケット要求 | Classic `2410` はなし | 対象サービス アカウントのパスワード強度と AES 移行状態 |

Microsoft Defender XDR では、[4.9節](#ch62-detect-recon)の `Possible SPN enumeration via LDAP`（段1）と、それに続く `Possible Kerberoasting attack following a suspicious LDAP query` や `Suspected Kerberos SPN exposure`（段2）が、同一アカウント・同一端末・近い時刻によって1つの多段階インシデント（Incident）へ自動的に相関されます[[7]](#ch62-ref-7)。

#### 突き合わせる

全 DC の `4769` を要求元アカウントごとに集計し、異なるサービス数・暗号種別・直前の LDAP 探索・後続のサーバー `4624` を突き合わせます。

1. 全 DC の `Security` ログから `4769`（`Status = 0x0`、`ServiceName` が `krbtgt` 以外で末尾 `$` を除く、ユーザーのアカウントで動かすサービス）を取り出し、`TargetUserName`、`ServiceName`、`TicketEncryptionType`、`ServiceSupportedEncryptionTypes`、`ClientAdvertizedEncryptionTypes`、`IpAddress`、時刻を控えます。
2. 15分窓で要求元アカウントごとに集計し、異なる `ServiceName` の件数、所要秒数、および `0x17`（RC4）の有無を確認します。
3. 多数の SPN を要求したアカウントと送信元 IP について、直前15分の SPN 探索（`1644`／`IdentityQueryEvents`）の有無と、要求先サーバーでの後続 `4624`（`LogonType = 3`）が0件でないかを突き合わせます。

15分の時間枠は、SPN 一覧を取得してから対象サービスのチケットを一括要求する一連の処理をひとまとまりとして集計するための実用上の目安であり、環境の通常利用頻度に合わせて調整します。イベント ビューアーで RC4 暗号の `4769` を抽出する XPath 1.0 は次のとおりです[[10]](#ch62-ref-10)[[13]](#ch62-ref-13)[[70]](#ch62-ref-70)。

```xml
<!-- Security ログ：RC4 暗号（0x17）のサービス チケット要求（4769）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4769)] and EventData[Data[@Name='TicketEncryptionType']='0x17' and Data[@Name='ServiceName']!='krbtgt']]</Select>
  </Query>
</QueryList>
```

AES 暗号のチケット要求も含めて「短時間に多数の異なるサービスへ `4769` を出した要求元」と「接続先サーバーでの後続 `4624`（`LogonType 3`）の有無」を並べて比較するには、`Invoke-Command` で全 DC と対象サーバーを突き合わせます（実運用では SPN をホストする全対象サーバーを `$targetServers` へ並べ、`$accounts` の絞り込みを対象アカウントへ置き換えるか外して全利用者を点検し、必要に応じて `$_.Service -ne 'krbtgt' -and $_.Service -notlike '*$'` でユーザーのアカウントで動かすサービスだけに絞ります）。

```powershell
# 全 DC 横断で 4769 を要求元アカウント別に集計し、接続先サーバーの 4624（ネットワーク ログオン）が続いたかを並べる（読み取り専用）
$accounts = 'detect-krb-ok', 'detect-krb-burst'
$targetServers = @('srv01.ad.example.com')
$dcs = (Get-ADDomainController -Filter *).HostName
$readSec = {
    param($xpath)
    Get-WinEvent -LogName Security -FilterXPath $xpath -ErrorAction SilentlyContinue | ForEach-Object {
        $d = @{ Id = $_.Id; Time = $_.TimeCreated; DC = $env:COMPUTERNAME }
        ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        $d
    }
}
$evs = Invoke-Command -ComputerName $dcs -ScriptBlock $readSec -ErrorAction SilentlyContinue `
    -ArgumentList "*[System[(EventID=4769) and TimeCreated[timediff(@SystemTime) <= 86400000]] and EventData[Data[@Name='Status']='0x0']]" |
    ForEach-Object { [pscustomobject]@{ Time = $_['Time']; Account = ($_['TargetUserName'] -replace '@.*$'); Service = $_['ServiceName']; Enc = $_['TicketEncryptionType'] } } |
    Where-Object { $_.Account -in $accounts }
$srv = Invoke-Command -ComputerName $targetServers -ScriptBlock $readSec -ErrorAction SilentlyContinue `
    -ArgumentList "*[System[(EventID=4624) and TimeCreated[timediff(@SystemTime) <= 86400000]] and EventData[Data[@Name='LogonType']='3']]"
$evs | Group-Object Account | ForEach-Object {
    $t = $_.Group.Time | Sort-Object
    $acct = $_.Name
    [pscustomobject]@{
        Account              = $acct
        Requests4769         = $_.Count
        DistinctServices     = ($_.Group.Service | Sort-Object -Unique).Count
        Services             = (($_.Group.Service | Sort-Object -Unique) -join ',')
        EncryptionTypes      = (($_.Group.Enc | Sort-Object -Unique) -join ',')
        Seconds              = [math]::Round(($t[-1] - $t[0]).TotalSeconds, 1)
        TargetLogon4624Count = @($srv | Where-Object { $_['TargetUserName'] -eq $acct -and $_['Time'] -ge $t[0] }).Count
    }
} | Format-Table -AutoSize
```

Defender XDR の Advanced Hunting では、`IdentityLogonEvents`（`Protocol =~ "Kerberos"`、`LogonType == "Resource Access"`）で15分窓の異なるターゲット数・RC4 該当数を集計し、**TGS 要求より前**の `IdentityQueryEvents`（LDAP／ADWS 照会）および**TGS 要求より後**の端末側 MDE `DeviceLogonEvents`（対象サーバーへの `Network` ログオン成功）をアカウント名の大文字・小文字をそろえて（`tolower(AccountName)`）突き合わせ、後続ログオンが0件の連続要求を抽出します[[68]](#ch62-ref-68)[[83]](#ch62-ref-83)[[87]](#ch62-ref-87)。`AdditionalFields` のキー名は、環境やテーブルの[スキーマ](../GLOSSARY.md#term-schema)の更新で変わる場合があります。実際の値は、ポータルでテーブルのスキーマを開いて確認してください。

```kql
// 15分窓の多数 TGS 要求／RC4 要求に対し、先行 LDAP 照会と後続の接続先ログオン（MDE DeviceLogonEvents）の有無を大文字・小文字をそろえて突き合わせる
let tgsBurst =
    IdentityLogonEvents
    | where Timestamp > ago(24h)
    | where Protocol =~ "Kerberos" and ActionType == "LogonSuccess"
    | where LogonType == "Resource Access"
    | where not(AccountName endswith "$")
    | extend AccountKey = tolower(AccountName)
    | summarize FirstTgs = min(Timestamp), LastTgs = max(Timestamp),
                AccountName = take_any(AccountName),
                DistinctTargets = dcount(TargetDeviceName),
                Rc4Hits = countif(tostring(AdditionalFields) has_any ("RC4", "0x17")),
                Targets = make_set(TargetDeviceName, 10)
        by AccountKey, IPAddress, Window = bin(Timestamp, 15m)
    | where DistinctTargets >= 4 or Rc4Hits >= 1;
let priorLdap =
    IdentityQueryEvents
    | where Timestamp > ago(25h)
    | where Protocol in~ ("Ldap", "Adws")
    | extend AccountKey = tolower(AccountName)
    | project LdapTime = Timestamp, IPAddress, AccountKey;
let followupLogons =
    DeviceLogonEvents
    | where Timestamp > ago(24h)
    | where ActionType == "LogonSuccess" and LogonType == "Network"
    | extend AccountKey = tolower(AccountName)
    | project LogonTime = Timestamp, AccountKey, RemoteIP;
tgsBurst
| join kind=leftouter priorLdap on IPAddress, AccountKey
| summarize FirstTgs = take_any(FirstTgs), LastTgs = take_any(LastTgs), AccountName = take_any(AccountName), Targets = take_any(Targets),
            PriorLdapQueries = countif(LdapTime between ((FirstTgs - 15m) .. FirstTgs))
    by Window, AccountKey, IPAddress, DistinctTargets, Rc4Hits
| join kind=leftouter followupLogons on AccountKey, $left.IPAddress == $right.RemoteIP
| summarize AccountName = take_any(AccountName), Targets = take_any(Targets),
            TargetDeviceLogons = countif(LogonTime between (FirstTgs .. (LastTgs + 15m)))
    by Window, AccountKey, IPAddress, DistinctTargets, Rc4Hits, PriorLdapQueries
| where TargetDeviceLogons == 0 or Rc4Hits >= 1
| project Window, AccountName, IPAddress, DistinctTargets, Rc4Hits, PriorLdapQueries, TargetDeviceLogons, Targets
| order by Window desc
```

#### 実機での見え方

[画面62-26](#ch62-screen-verify-61-52)は、通常の共有接続（`detect-krb-ok`）と、4つのサービス アカウント（`detect-svc01`〜`detect-svc04`）のチケットを0.2秒で連続要求し接続を行わない操作（`detect-krb-burst`）について、全 DC の `4769` と接続先サーバー `SRV01` の後続 `4624` を突き合わせた結果です。RC4 のみ許可されたサービス アカウントの `4769` の各欄は、個別の記録（`2026/12/01 16:20:30`、`detect-u01` から `detect-svc01` への要求）を開いた[画面62-27a](#ch62-screen-verify-61-23-a)と[画面62-27b](#ch62-screen-verify-61-23-b)で確かめます（Windows Server 2025 の `4769` に表示される `Request ticket hash`／`Response ticket hash` は要求・応答チケットの識別用ハッシュであり、画面ではハッシュの欄を隠しています）。

<a id="ch62-screen-verify-61-52" name="ch62-screen-verify-61-52"></a>

![画面62-26 4769 と接続先 SRV01 の 4624 の突き合わせ（通常利用 detect-krb-ok と短時間多数要求・接続なし detect-krb-burst の比較）](../images/captures/VERIFY-61-52.png)

**画面62-26**　4769 と接続先 SRV01 の 4624 の突き合わせ（通常利用 detect-krb-ok と短時間多数要求・接続なし detect-krb-burst の比較）

<a id="ch62-screen-verify-61-23-a" name="ch62-screen-verify-61-23-a"></a>

![画面62-27a Security ログ イベント 4769（別の RC4 TGS 要求記録の例・General タブ）](../images/captures/VERIFY-61-23-a.png)

**画面62-27a**　Security ログ イベント 4769（別の RC4 TGS 要求記録の例・General タブ）

<a id="ch62-screen-verify-61-23-b" name="ch62-screen-verify-61-23-b"></a>

![画面62-27b Security ログ イベント 4769（別の RC4 TGS 要求記録の例・Details XML View）](../images/captures/VERIFY-61-23-b.png)

**画面62-27b**　Security ログ イベント 4769（別の RC4 TGS 要求記録の例・Details XML View）

[画面62-26](#ch62-screen-verify-61-52)では、どちらも暗号方式は AES256（`0x12`）であるにもかかわらず、`detect-krb-ok` は `SRV01$` の1件のみで `SRV01` 側の後続ログオン（`TargetLogon4624Count = 1`）が続いているのに対し、`detect-krb-burst` は0.2秒間に異なる4サービス（`detect-svc01`〜`detect-svc04`）を要求したまま `TargetLogon4624Count = 0`（`SRV01` 上の後続 `4624` なし）で終わっています。暗号種別の切り分けでは、別の RC4 要求記録である[画面62-27a](#ch62-screen-verify-61-23-a)と[画面62-27b](#ch62-screen-verify-61-23-b)の3項目（`ClientAdvertizedEncryptionTypes`、`ServiceSupportedEncryptionTypes`、`TicketEncryptionType`）を照合します[[10]](#ch62-ref-10)[[13]](#ch62-ref-13)。クライアントが AES256 まで申告しているのに `TicketEncryptionType = 0x17` となったこの例では、`ServiceSupportedEncryptionTypes = 0x4 (RC4)` がサービス側の明示設定による RC4 選択を示しています（[4.3.1節](#ch62-screen-verify-53-03-a-section)と対応します）。

同じアカウントの組（`detect-u01` による SPN 探索と `detect-svc01` への TGS 要求）の活動を Microsoft Defender ポータルの MDI アラートで確認した画面が[画面62-27c](#ch62-screen-verify-61-63-a)と[画面62-27d](#ch62-screen-verify-61-63-b)です。[画面62-27c](#ch62-screen-verify-61-63-a)では `Suspected Kerberos SPN exposure`（重大度 `High`、分類 `Credential Access`）が発火し、アラート グラフ上に `detect-u01`（Source Account）→ `CLIENT01`（`10.10.10.190`）→ `detect-svc01`（Destination Account）の関係と処理先の DC が示されます。[画面62-27d](#ch62-screen-verify-61-63-b)の `Possible Kerberoasting attack following a suspicious LDAP query`（重大度 `High`）では、`Alert timeline` に `3:05 PM` の `Possible SPN enumeration via LDAP`（[4.9節](#ch62-detect-recon)）と `3:21 PM` の `Possible Kerberoasting attack following a suspicious LDAP query` が1本の多段階インシデントとして並び、関連イベントに `Suspicious Kerberos TGS Requests Collection on CLIENT01 by detect-u01` が記録されています。

<a id="ch62-screen-verify-61-63-a" name="ch62-screen-verify-61-63-a"></a>

![画面62-27c Microsoft Defender ポータルの MDI アラート（Suspected Kerberos SPN exposure、High、detect-u01 → CLIENT01 → detect-svc01 のアラート グラフと処理先の DC）](../images/captures/VERIFY-61-63-a.png)

**画面62-27c**　Microsoft Defender ポータルの MDI アラート（Suspected Kerberos SPN exposure、High、detect-u01 → CLIENT01 → detect-svc01 のアラート グラフと処理先の DC）

<a id="ch62-screen-verify-61-63-b" name="ch62-screen-verify-61-63-b"></a>

![画面62-27d Microsoft Defender ポータルの MDI アラート（Possible Kerberoasting attack following a suspicious LDAP query、High、SPN 列挙から Kerberoasting へのタイムライン相関）](../images/captures/VERIFY-61-63-b.png)

**画面62-27d**　Microsoft Defender ポータルの MDI アラート（Possible Kerberoasting attack following a suspicious LDAP query、High、SPN 列挙から Kerberoasting へのタイムライン相関）

| 見る所 | 正常なとき（画面62-26：`detect-krb-ok`） | 攻撃のとき（画面62-26：`detect-krb-burst`／個別の例 画面62-27a〜d：`detect-u01` → `detect-svc01`） |
|---|---|---|
| 短時間に要求した異なるサービス数（`DistinctServices`） | `1`（`SRV01$` のみ） | `4`（`detect-svc01`〜`detect-svc04` を0.2秒で連続要求） |
| 対象サーバー（`SRV01`）での後続 `4624`（`TargetLogon4624Count`） | `1`（取得後に実際へ接続） | `0`（チケット取得のみで接続なし） |
| 暗号方式・MDI アラートの相関 | `0x12`（AES256）、アラートなし | AES でも発生（画面62-26）。RC4 明示対象では `0x17`（画面62-27a・b、`ServiceSupportedEncryptionTypes = 0x4`）、ポータルでは `Suspected Kerberos SPN exposure` と `Possible Kerberoasting attack following a suspicious LDAP query` が先行 LDAP 探索と相関（画面62-27c・d） |

#### 手掛かりの限界

要求件数や暗号種別だけでは切り分けきれない場面があります。

| 場合 | なぜ同じ形になる、または見えないか | どう扱うか |
|---|---|---|
| 監視製品、バックアップ、資産管理、アプリ サーバー | 正規の処理でも多数のサービス チケットを短時間に要求する | 既知の監視・管理アカウントを一覧化し、一般ユーザーからの要求と分けて評価する |
| 古いクライアントや RC4 明示のレガシー サービス | 正規の業務でも `0x17` の `4769` が出続ける | `ClientAdvertizedEncryptionTypes` と `ServiceSupportedEncryptionTypes` で原因を特定し、AES 移行を進める |
| 時間をかけて1〜2件だけ AES のチケットを要求する | 15分窓の件数しきい値にも RC4 条件にも掛からない | 普段そのサービスを使わない一般アカウントの `4769` と後続 `4624` 欠落、直前の LDAP 探索を長めの窓で追う |
| 複数 DC への要求分散 | クライアントが複数 DC に分かれて `4769` を送ると、1台だけでは件数が減る | 全 DC の `4769` を集約してからアカウント別に集計する |

#### 防ぐ側

ユーザーのアカウントで動かすサービスを gMSA へ移行し、移行できないものは長いランダムなパスワードと AES 専用（`0x18`）・KB5073381 適用へ切り替える手順は[第63章 2.5節](63-ad-hardening.md#ch63-protocols)で設定します。サービス アカウントに過剰な特権を与えない棚卸しと Tier 分離は[第64章 2.1節](64-tier-model.md#ch64-deployment-prerequisites)、管理端末の保護は[第65章 2.8節](65-paw-build-example.md#ch65-s07-credentials)で設計します。

<a id="ch62-detect-golden-ticket" name="ch62-detect-golden-ticket"></a>

### 4.14 Golden Ticket を先行する TGT 発行のないサービス チケット要求から見つける

Golden Ticket（`T1558.001`）では、`krbtgt` の鍵を得た攻撃者が DC に問い合わせず手元で TGT を偽造し、任意の権限を名乗ってサービス チケット（TGS）を要求します（仕組みと2回リセットの原則は[3.2.3節](#ch62-kerberos-protection-47e5cfe)と[図62-21](#figure-62-security-attacks-defense-tier-model-48)）。DC のログに異常が現れるのは[図62-47](#figure-62-security-attacks-defense-tier-model-41)の段3「偽造した TGT でサービス チケットを要求する」です。

<a id="figure-62-security-attacks-defense-tier-model-41" name="figure-62-security-attacks-defense-tier-model-41"></a>

![図62-47 Golden Ticket の流れと検知の余地](../images/62-security-attacks-defense-tier-model-41.png)

**図62-47**　Golden Ticket の流れと検知の余地

[図62-47](#figure-62-security-attacks-defense-tier-model-41)の段1「`krbtgt` の鍵を手に入れる」には先行する DCSync（`4662`）や DC 上の MDE による LSASS アクセス検知（`DeviceEvents` 等）が残り得ますが、段2「TGT を手元で偽造する」は攻撃者の端末の中でオフライン完結するため、DC にも MDI にも記録が残りません。再び観測点に現れるのは段3であり、KDC が発行していない TGT でサービス チケットを要求した痕跡を DC の `4769` と MDI アラート（`Possible golden ticket attack`／Classic `2022`・`2027`・`2032`）で捉え、段4の接続先サーバーへのアクセスは `4624` および MDE の `DeviceLogonEvents` で追います。

#### 正常なときに残る記録

通常の Kerberos 認証では、サービス チケットの要求（`4769`）に先立って、同じアカウントの TGT 発行（`4768`）が、Kerberos 認証サービスの成功を監査していればいずれかの DC に記録されます[[79]](#ch62-ref-79)[[10]](#ch62-ref-10)[[36]](#ch62-ref-36)。

| 順 | どこに | 記録 | 意味 |
|---|---|---|---|
| 1 | いずれかの DC | `4768`（`ServiceName = krbtgt`、対象アカウント） | KDC が TGT を発行した |
| 2 | いずれかの DC | `4769`（同じアカウント、対象 `ServiceName`） | 発行された TGT を提示してサービス チケットを要求した |
| 3 | 接続先サーバー | `4624`（`LogonType = 3`、`Kerberos`、`LogonGuid` が `4769` と一致） | サービス チケットでネットワーク ログオンした |

#### 攻撃のときに変わる所

Golden Ticket では、攻撃者が手元で TGT を偽造してそのまま TGS-REQ を送るため、どの DC にも先行する `4768` が残っていない状態で `4769` だけが届きます。また、偽造チケットにディレクトリやポリシーと食い違う有効期間・存在しないアカウント・不自然な暗号ダウングレード・異常な PAC が含まれる場合もあります。

**手掛かりは、`4769` が出たことではなく、そのアカウントに対して TGT 有効期間内に発行された `4768` が、そのアカウントが属するドメインのどの DC にも存在しないことです。** 正規の TGT であれば、監査が有効な限りアカウント側ドメインのいずれかの DC が発行時に `4768` を残すため、全 DC 横断での `4768` 欠落が偽造 TGT の強い手掛かりになります。正常な流れと Golden Ticket の記録の差を[図62-48](#figure-62-security-attacks-defense-tier-model-49)に示します。

<a id="figure-62-security-attacks-defense-tier-model-49" name="figure-62-security-attacks-defense-tier-model-49"></a>

![図62-48 Golden Ticket を見つける手掛かり：発行の記録がない TGT が使われる](../images/62-security-attacks-defense-tier-model-49.png)

**図62-48**　Golden Ticket を見つける手掛かり：発行の記録がない TGT が使われる

[図62-48](#figure-62-security-attacks-defense-tier-model-49)のとおり、正常な利用では `4769` の前に `4768` が DC に残るのに対し、Golden Ticket では `4768` が欠けたまま `4769` だけが現れます。判定には、別 DC で発行された `4768` を見落とさないよう全 DC のログを調べ、ログ上書きによる欠落と切り分ける必要があります。

Defender for Identity では、次のアラートがこの差と偽造チケットの異常を捉えます[[7]](#ch62-ref-7)[[69]](#ch62-ref-69)[[81]](#ch62-ref-81)。

| アラート名 | 見ている差（公開仕様の範囲） | 学習期間（Classic 形式の記載） | 出たときにまず見る所 |
|---|---|---|---|
| `Possible golden ticket attack`（`xdr_PossibleGoldenTicketAttacks`）／`Possible golden ticket attack (suspicious ticket)`（`xdr_PossibleGoldenTicketAttack_SuspiciousTicket`） | 偽造 TGT の使用、または TGT の不整合（時間・属性・暗号など） | 公開資料に記載なし | 全 DC の `4768` の有無、`krbtgt` の鍵のバージョン番号（KVNO）と最終更新日時、先行する DCSync（`4662`） |
| `Suspicious Kerberos ticket authorization data`（`xdr_AnomalousKerberosTicket`） | Kerberos チケットの認可データ（PAC）の不整合 | 公開資料に記載なし | チケット内の特権グループ所属と実際の AD グループ所属の食い違い |
| `Possible Kerberos key list attack`（`xdr_PossibleKerberosKeyListAttack`） | RODC の鍵リスト取得を悪用した不審な Kerberos 活動 | 公開資料に記載なし | 対象 RODC のパスワード複製ポリシー（PRP）と送信元端末 |
| `Suspected Golden Ticket usage`（Classic `2022` 時間異常／`2027` 存在しないアカウント／`2032` チケット異常／`2013` 認可データ偽造／`2009` 暗号ダウングレード） | 偽造 TGT に現れる時間・アカウント・PAC・暗号の矛盾 | Classic `2022`・`2027`・`2032`・`2013` はなし、`2009` は DC 監視開始から5日 | 偽造が確認された場合は即時 Tier 0 侵害としてフォレスト回復判断へ移る |

#### 突き合わせる

すべての DC の `4769` を起点にして、同じアカウントの `4768` がドメイン内のいずれかの DC に存在するかをさかのぼって照合します。

1. 全 DC の `Security` ログから `4769` を抽出し、アカウント名、`ServiceName`、`IpAddress`、`LogonGuid`、`TicketEncryptionType`、時刻を控えます。
2. 同じく全 DC の `Security` ログから、直近12時間以上（TGT の既定有効期間10時間に余裕を加えた幅）に記録された `4768`（`ServiceName = krbtgt`）のアカウント一覧を作成します。
3. 全 DC の `4768` 一覧に含まれないアカウントの `4769` を抽出し、ログの上書きや更新済み TGT の長期利用でないかを確認します。

さかのぼる幅を12時間以上にするのは、TGT の既定有効期間（10時間）に加えて時刻差や更新直後の境界を吸収するためです。イベント ビューアーで対象アカウントの `4768` と `4769` を並べる XPath 1.0 クエリは次のとおりです[[10]](#ch62-ref-10)[[70]](#ch62-ref-70)[[79]](#ch62-ref-79)。

```xml
<!-- DC Security ログ：対象アカウントの 4768（TGT 発行）と 4769（TGS 要求）を並べて確認する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4768 or EventID=4769)] and EventData[Data[@Name='TargetUserName']='user01' or Data[@Name='TargetUserName']='user01@AD.EXAMPLE.COM']]</Select>
  </Query>
</QueryList>
```

複数 DC 環境では別 DC で発行された TGT を別 DC へ提示するのが通常動作であり、また別ドメイン・信頼先フォレストからの紹介チケット（リファラル）による `4769` は自ドメインに `4768` を残しません。さらに、`4768` の `TargetDomainName` は DNS 名（FQDN）と NetBIOS 名のどちらの形式で記録される場合もあり、窓の始まり近くの `4769` を誤って拾わないよう `4768` 側は調査窓よりさらに TGT 有効期間（10時間）多くさかのぼって取得する必要があります。次の PowerShell スクリプトでは全 DC 横断で `DNSRoot` と `NetBIOSName` の両方を受け、さかのぼる幅（`2秒`・`60秒`・`10時間`）ごとに先行 `4768` が見つからない `4769` の件数を比べます（例では `$accounts` に比較対象を指定していますが、実運用では調査対象名へ差し替えるか絞り込みを外して全利用者を点検します）。

```powershell
# 全 DC 横断で、直近 12 時間の 4769（TGS 要求）に対し、先行する 4768（TGT 発行）がどれかの DC にあるかを、さかのぼる幅ごとに数える（読み取り専用）
$accounts = 'detect-gt01', 'detect-krb-ok', 'detect-pth-ok'
$dom = Get-ADDomain
$realms = @($dom.DNSRoot, $dom.NetBIOSName)
$dcs = (Get-ADDomainController -Filter *).HostName
$since = (Get-Date).AddHours(-12)
$readSec = {
    param($xpath)
    Get-WinEvent -LogName Security -FilterXPath $xpath -ErrorAction SilentlyContinue | ForEach-Object {
        $d = @{ Id = $_.Id; Time = $_.TimeCreated; DC = $env:COMPUTERNAME }
        ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        $d
    }
}
$readKerb = {
    param($id, $from)
    $ms = [int64]((Get-Date) - $from).TotalMilliseconds
    Invoke-Command -ComputerName $dcs -ScriptBlock $readSec -ErrorAction SilentlyContinue -ArgumentList "*[System[(EventID=$id) and TimeCreated[timediff(@SystemTime) <= $ms]]]"
}
$tgts = & $readKerb 4768 $since.AddHours(-10) | Where-Object { $_['TargetUserName'] -and $_['TargetDomainName'] -in $realms } |
    ForEach-Object { [pscustomobject]@{ Account = ($_['TargetUserName'] -split '@')[0]; Time = $_['Time'] } }
$tgss = & $readKerb 4769 $since | ForEach-Object {
    $parts = $_['TargetUserName'] -split '@', 2
    [pscustomobject]@{ Account = $parts[0]; Realm = if ($parts.Count -eq 2) { $parts[1] } else { $_['TargetDomainName'] }; Time = $_['Time']; Status = $_['Status'] }
} | Where-Object { $_.Realm -in $realms -and $_.Account -in $accounts -and $_.Status -eq '0x0' }
$lookbacks = [ordered]@{ '2s' = (New-TimeSpan -Seconds 2); '60s' = (New-TimeSpan -Seconds 60); '10h' = (New-TimeSpan -Hours 10) }
$tgss | Group-Object Account | ForEach-Object {
    $row = [ordered]@{ Account = $_.Name; Tgs4769 = $_.Count }
    foreach ($k in $lookbacks.Keys) {
        $row["NoPrior4768_$k"] = @($_.Group | Where-Object { $s = $_; -not ($tgts | Where-Object { $_.Account -eq $s.Account -and $_.Time -le $s.Time -and $_.Time -ge ($s.Time - $lookbacks[$k]) }) }).Count
    }
    [pscustomobject]$row
} | Format-Table -AutoSize
```

Defender XDR の Advanced Hunting では、`IdentityLogonEvents` の Kerberos `Resource Access`（`Protocol =~ "Kerberos"`）に同じ `AccountName`・`AccountDomain` の初期認証（`Interactive Logon`・`Interactive Logon with Certificate`・`Credentials Validation`）を左外部結合し、各アクセスから直前12時間以内の初期認証件数が0件の記録だけを抽出します[[68]](#ch62-ref-68)。段4の接続先サーバー側では、MDE の `DeviceLogonEvents`（`AdditionalFields.TokenHasDomainAdminSid` 等）で偽造特権チケットによるログオン先を追跡します[[87]](#ch62-ref-87)。

```kql
// 各 Kerberos サービス アクセスの直前12時間以内に、同一アカウント・同一ドメインで Kerberos 初期認証がない記録を抽出する
let lookback = 12h;
let serviceAccess =
    IdentityLogonEvents
    | where Timestamp > ago(24h)
    | where Protocol =~ "Kerberos" and ActionType == "LogonSuccess"
    | where LogonType == "Resource Access"
    | where not(AccountName endswith "$")
    | extend AccountKey = tolower(AccountName), DomainKey = tolower(AccountDomain)
    | project AccessTime = Timestamp, AccountKey, DomainKey, AccountName, AccountDomain, IPAddress, DeviceName, DestinationDeviceName;
let initialAuth =
    IdentityLogonEvents
    | where Timestamp > ago(24h + lookback)
    | where Protocol =~ "Kerberos" and ActionType == "LogonSuccess"
    | where LogonType in ("Interactive Logon", "Interactive Logon with Certificate", "Credentials Validation")
    | extend AccountKey = tolower(AccountName), DomainKey = tolower(AccountDomain)
    | project AuthTime = Timestamp, AccountKey, DomainKey;
serviceAccess
| join kind=leftouter initialAuth on AccountKey, DomainKey
| summarize AccountName = take_any(AccountName),
            AccountDomain = take_any(AccountDomain),
            PriorTgt = countif(AuthTime between ((AccessTime - lookback) .. AccessTime))
    by AccessTime, AccountKey, DomainKey, IPAddress, DeviceName, DestinationDeviceName
| where PriorTgt == 0
| project AccessTime, AccountName, AccountDomain, IPAddress, DeviceName, DestinationDeviceName, PriorTgt
| order by AccessTime desc
```

#### 実機での見え方

正常な認証では、[画面62-28](#ch62-screen-verify-61-55)のように DC の `Security` ログ絞り込み一覧に `detect-krb-ok` の `4768` と `4769`（`SRV01$` 宛て）が `2026/12/03 18:03:08` に2件並んで記録されます。一方、[画面62-29a](#ch62-screen-verify-61-41-a)〜[画面62-29c](#ch62-screen-verify-61-55-b)は、2台の DC がある構成での `detect-gt01`・`detect-krb-ok`・`detect-pth-ok` の照合例です。[画面62-29a](#ch62-screen-verify-61-41-a)の `4769`（DC 自身のコンピューター アカウント宛て、`2026/12/02 9:51:50`）では `Client Address = ::1`・`Client Port = 0`（DC 自身から発行された要求）と `Logon GUID = {01445283-7b2b-a498-0a5e-1c66baa46b8c}` が確認でき、直近の短い時間枠に絞った[画面62-29b](#ch62-screen-verify-61-41-b)には `4769` の2件だけが並びます。

上の PowerShell スクリプトで全 DC を横断し、さかのぼる幅を `2秒`（`NoPrior4768_2s`）・`60秒`（`NoPrior4768_60s`）・`10時間`（`NoPrior4768_10h`）に変えて先行 `4768` の欠落件数を数えた結果が[画面62-29c](#ch62-screen-verify-61-55-b)です。`detect-krb-ok`（`Tgs4769 = 5`）は2秒窓で `2` 件、`detect-pth-ok`（`Tgs4769 = 13`）は2秒窓で `4` 件、`detect-gt01`（`Tgs4769 = 6`）は2秒窓・60秒窓で各 `1` 件が「先行 `4768` なし」に見えますが、10時間枠（`NoPrior4768_10h`）では 3アカウントともすべて `0` になります。**短い窓で欠落に見えても誤判定しないよう、必ず全 DC を TGT の有効期間（既定10時間）以上さかのぼって照合し、偽造された TGT が使われた場合はその10時間枠でも全 DC 横断で `NoPrior4768_10h >= 1` が残る点**を基準にします。

<a id="ch62-screen-verify-61-55" name="ch62-screen-verify-61-55"></a>

![画面62-28 正常なとき：DC01 の Security ログ絞り込み一覧（detect-krb-ok の 4768 と 4769 が対で並ぶ）](../images/captures/VERIFY-61-55.png)

**画面62-28**　正常なとき：DC01 の Security ログ絞り込み一覧（detect-krb-ok の 4768 と 4769 が対で並ぶ）

<a id="ch62-screen-verify-61-41-a" name="ch62-screen-verify-61-41-a"></a>

![画面62-29a BENCHDC01 の Security ログ イベント 4769（detect-gt01 の TGS 要求・Client Address ::1・General タブ）](../images/captures/VERIFY-61-41-a.png)

**画面62-29a**　BENCHDC01 の Security ログ イベント 4769（detect-gt01 の TGS 要求・Client Address ::1・General タブ）

<a id="ch62-screen-verify-61-41-b" name="ch62-screen-verify-61-41-b"></a>

![画面62-29b BENCHDC01 のイベントビューアー絞り込み一覧（2秒窓では 4768 が0件・4769 のみ2件）](../images/captures/VERIFY-61-41-b.png)

**画面62-29b**　BENCHDC01 のイベントビューアー絞り込み一覧（2秒窓では 4768 が0件・4769 のみ2件）

<a id="ch62-screen-verify-61-55-b" name="ch62-screen-verify-61-55-b"></a>

![画面62-29c 全 DC 横断の時間枠別 4768 照合結果（2秒・60秒窓では欠落が出ても10時間枠 NoPrior4768_10h では 3アカウントとも0件）](../images/captures/VERIFY-61-55-b.png)

**画面62-29c**　全 DC 横断の時間枠別 4768 照合結果（2秒・60秒窓では欠落が出ても10時間枠 NoPrior4768_10h では 3アカウントとも0件）

| 見る所 | 正常なとき（画面62-28：`detect-krb-ok`） | 短い窓と全 DC 10時間枠の対比（画面62-29a〜c：`detect-krb-ok`・`detect-pth-ok`・`detect-gt01`） | 偽造された TGT が使われた場合（画面なし） |
|---|---|---|---|
| `4769`（TGS 要求） | `SRV01$` 宛て（`18:03:08`） | `detect-krb-ok` `5` 件、`detect-pth-ok` `13` 件、`detect-gt01` `6` 件（個別例は DC 自身のコンピューター アカウントと `krbtgt`、`Client Address = ::1`） | 偽造 TGT を提示した `4769` が記録される |
| 直前2秒・60秒窓の欠落件数 | `0`（直前に `4768` あり） | `NoPrior4768_2s` は `2`・`4`・`1`、`60s` は `0`・`0`・`1`（画面62-29c） | `1` 以上 |
| 全 DC 横断・10時間枠の欠落件数（`NoPrior4768_10h`） | `0` | 3アカウントとも `0`（画面62-29c：全 DC に先行 TGT あり） | **アカウント側ドメインの全 DC で先行 `4768` なし（`1` 以上）** |

#### 手掛かりの限界

全 DC 横断の突き合わせでも、運用上の理由で `4768` が見当たらない場合や、偽造が紛れ込む場合があります。

| 場合 | なぜ同じ形になる、または見えないか | どう扱うか |
|---|---|---|
| 別のドメインや信頼先フォレストの利用者 | 紹介チケット（リファラル TGT）による `4769` だけがリソース側ドメインの DC に残り、`4768` はアカウント側ドメインの DC に残る | `4769` の `TargetUserName` の `@レルム`（`AccountDomain`）を確認し、自ドメインのアカウントに絞るか、アカウント側ドメインの DC のログと突き合わせる |
| 別の DC で TGT が発行された | 1台の DC だけを見ると `4768` がなく、`4769` だけが見える | 必ずアカウント側ドメインの全 DC の `Security` ログまたは SIEM／MDI を横断して照合する |
| ログの上書き（ロールオーバー）や DC の再起動 | 10時間前の `4768` がすでにログから押し出されている | `Security` ログの保持サイズと外部転送（WEF／SIEM）を確保し、最古のイベント時刻を確認する |
| 更新（Renew）された長期 TGT | 既定で最長7日間は `4768` を再発行せず TGT を更新し続けられる | TGT 更新のイベント `4770` や、`4769` のアカウント・PAC・暗号の整合性を合わせて点検する |
| 実在の利用者の名義で偽造された TGT | 本人が直近10時間以内に正規サインインしていれば全 DC に `4768` が残るため、アカウント単位の照合だけでは0件にならない | アカウント単位の `4768` 有無だけでなく、`4768` と `4769` の送信元 IP の一致（[4.12節](#ch62-detect-ptt)）や PAC・暗号の整合性も合わせて照合する |
| ポリシー・ディレクトリと矛盾しない値で偽造された TGT | 時間異常や存在しないアカウントといった単体異常が出にくい | 全 DC の `4768` 欠落と送信元 IP の照合に加え、先行する DCSync（`4662`）の痕跡を必ず突き合わせる |

#### 防ぐ側

Golden Ticket の前提となる `krbtgt` 鍵の流出を防ぐため、DC の保護と複製権限の制限は[第63章 2.6節](63-ad-hardening.md#ch63-dc-protection)、Tier 0 境界の定義と専用管理端末の構成は[第64章 1.5節](64-tier-model.md#ch64-administrative-boundaries-42f5004)および[第65章 1.2節](65-paw-build-example.md#ch65-requirements)で設計します。侵害で Golden Ticket の使用や `krbtgt` 鍵の流出が確認された場合は、アカウント無効化だけでは回復できず、[第66章 2.7節](66-post-compromise-forest-recovery.md#ch66-credential-rotation)の手順に従って `krbtgt` パスワードの2回更新とフォレスト回復を実行します[[27]](#ch62-ref-27)。

<a id="ch62-detect-priv-rbcd" name="ch62-detect-priv-rbcd"></a>

### 4.15 特権グループ変更と RBCD 書き換えを主体と直前のコンピューター作成から見つける

特権グループへのメンバー追加や、コンピューター オブジェクトの `msDS-AllowedToActOnBehalfOfOtherIdentity` 属性（RBCD）の書き換えは、権限昇格と永続化の代表的な経路です（成立条件は[3.4.1節](#ch62-delegation-and-policy-38f3c5f)・[3.4.2節](#ch62-delegation-and-policy-c832a20)と[図62-30](#figure-62-security-attacks-defense-tier-model-56)）。セキュリティ グループへの追加・削除イベント（`4728`・`4732`・`4756`・`4729`）の基本画面は[4.5.1節](#ch62-screen-verify-53-07-a-section)で確かめており、ここでは[図62-49](#figure-62-security-attacks-defense-tier-model-35)の段1（コンピューター作成 `4741`）と段2（RBCD 属性書き換え `5136`）の連鎖を中心に確認します。

<a id="figure-62-security-attacks-defense-tier-model-35" name="figure-62-security-attacks-defense-tier-model-35"></a>

![図62-49 RBCD の書き換えの流れと検知の余地](../images/62-security-attacks-defense-tier-model-35.png)

**図62-49**　RBCD の書き換えの流れと検知の余地

[図62-49](#figure-62-security-attacks-defense-tier-model-35)の4つの段は、どれも DC か対象のコンピューターへの要求なので、すべての段に記録が残ります。ただし残る場所と条件は段ごとに異なり、段1のコンピューター アカウント作成は `4741`、段2の属性書き換えは対象オブジェクトに SACL があるときだけ `5136`、段3の代理要求は `4769` の `Transited Services`、段4の接続は対象コンピューターの `4624` に残ります。

#### 正常なときに残る記録

通常の運用では、特権グループのメンバー変更や RBCD 属性の設定は、承認された変更手続きのもとで決まった管理アカウントまたは展開基盤が実施します[[12]](#ch62-ref-12)[[80]](#ch62-ref-80)。

| 順 | どこに | 記録 | 意味 |
|---|---|---|---|
| 1 | DC | `4728`・`4732`・`4756`（実行主体 `SubjectUserName` が決まった Tier 0 管理者、変更申請あり） | 承認された手続きに沿ってグループ所属を更新した |
| 2 | DC | `5136`（`AttributeLDAPDisplayName = msDS-AllowedToActOnBehalfOfOtherIdentity`、実行主体が既存の管理者・展開基盤、直前に同じ主体による `4741` なし） | 計画されたサービス構成として委任属性を設定した |

#### 攻撃のときに変わる所

特権グループ変更の悪用では、変更手続きにない時間帯や普段管理作業を行わないアカウントが `4728`・`4732`・`4756` を発生させます。RBCD の書き換えでは、一般アカウントや侵害アカウントが代理用のコンピューター アカウントを新規作成し（`4741`）、その直後に同じ主体が別の標的コンピューターの `msDS-AllowedToActOnBehalfOfOtherIdentity` を書き換える（`5136`）という不自然な連鎖が起きます。

**手掛かりは、`5136` やグループ変更が1件出たことではなく、承認された管理主体以外のアカウントが変更を行っていること、そしてコンピューター作成（`4741`）の直後に同じ主体が別オブジェクトの委任属性を書き換えていることです。** 正規の端末展開でも作成と設定は起きますが、一般ユーザーが作成した直後に別サーバーの委任属性へ書き込む連鎖は通常の運用にありません。正常な構成変更と RBCD 書き換えの差を[図62-50](#figure-62-security-attacks-defense-tier-model-57)に示します。

<a id="figure-62-security-attacks-defense-tier-model-57" name="figure-62-security-attacks-defense-tier-model-57"></a>

![図62-50 RBCD の書き換えを見つける手掛かり：作られたばかりのアカウントが、代理を許される](../images/62-security-attacks-defense-tier-model-57.png)

**図62-50**　RBCD の書き換えを見つける手掛かり：作られたばかりのアカウントが、代理を許される

[図62-50](#figure-62-security-attacks-defense-tier-model-57)のとおり、正規の登録では決まった管理者が手続きに沿って設定するのに対し、RBCD の書き換えでは一般の利用者がコンピューター アカウントを作った直後に別サーバーの委任属性が書き換わり、そのアカウントによる代理要求が続きます。正規の自動化でも作成と設定が連続することがあるため、変更記録および実行主体の役割と照合してください。

Defender for Identity では、次のアラートがこの差を捉えます[[7]](#ch62-ref-7)[[69]](#ch62-ref-69)[[81]](#ch62-ref-81)。

| アラート名 | 見ている差（公開仕様の範囲） | 学習期間（Classic 形式の記載） | 出たときにまず見る所 |
|---|---|---|---|
| `Suspicious resource-based constrained delegation (RBCD) attribute change`（`xdr_SuspiciousRbcdAttributeChange`） | `msDS-AllowedToActOnBehalfOfOtherIdentity` 属性の不審な変更 | 公開資料に記載なし | `SubjectUserName`・`SubjectLogonId` → `4624` の送信元 IP、直前1時間の `4741` 有無 |
| `Suspicious addition of device on-premises`（`xdr_SuspiciousAdditionOfOnPremDevice`） | オンプレミス AD での不審なコンピューター オブジェクト作成（段1 の `4741` に相当） | 公開資料に記載なし | 作成主体が直後に別コンピューターの RBCD や鍵属性を書き換えていないか |
| `Suspicious resource-based constrained delegation (RBCD) authentication`（`xdr_SuspiciousRBCDAuthentication`） | RBCD を用いた不審な S4U 代理認証 | 公開資料に記載なし | 代理を許された主体名と標的サーバー、直前の `5136` |
| `Suspicious addition of ACL on-premises`（`xdr_SuspiciousAdditionOfAcl`） | オンプレミス AD での不審な ACL 追加 | 公開資料に記載なし | 変更されたオブジェクト DN と追加された権利（`WriteDacl`・`GenericAll` 等） |
| `Suspicious modification of the Resource Based Constrained Delegation attribute by a machine account`（Classic `2423`）／`Suspicious Kerberos delegation attempt by a newly created computer`（Classic `2422`） | コンピューター アカウントによる RBCD 書き換え、または新規作成コンピューターによる委任試行 | Classic `2423`・`2422` はなし | 作成元アカウントと標的サーバーの正当性 |
| `Suspicious additions to sensitive groups`（Classic `2024`）／`Suspicious modification of domain AdminSdHolder`（Classic `2430`） | 機密グループへの不審な追加、または `AdminSDHolder` の変更 | Classic `2024` は DC ごとに4週間、`2430` はなし | 変更申請の有無と追加されたメンバーの即時確認（`2024` は学習期間があるため `4728`／`4732`／`4756` を常時監視） |

Defender XDR では、同一アカウントによる `Suspicious addition of device on-premises`（直前のコンピューター作成）と `Suspicious resource-based constrained delegation (RBCD) attribute change`（RBCD 属性書き換え）、さらに同じ対象への `Shadow credentials added to account`（4.17節）が、共通の資格情報・端末・IP アドレスによって1つの多段階インシデントへ束ねられます。

#### 突き合わせる

`5136`（RBCD 属性追加）および `4728`・`4732`・`4756`（特権グループ追加）を起点に、同じ `SubjectUserName` による先行 `4741`（コンピューター作成）と、同一 DC の `4624`（送信元 IP）を突き合わせます。

1. 全 DC の `Security` ログから `5136`（`AttributeLDAPDisplayName = msDS-AllowedToActOnBehalfOfOtherIdentity`、`OperationType = %%14674`）および特権グループ対象の `4728`・`4732`・`4756` を抽出し、`SubjectUserName`、`SubjectLogonId`、`ObjectDN`、時刻を控えます。
2. 抽出した `SubjectUserName` について、`5136` の時刻から5分〜1時間さかのぼり、全 DC の `4741`（コンピューター アカウント作成）に同一主体の記録がないかを照合します[[85]](#ch62-ref-85)。
3. `5136` と同じ DC の `Security` ログで `TargetLogonId = <SubjectLogonId>` の `4624` を探し、変更元の `IpAddress` を特定して変更管理記録と照合します。

5分〜1時間の時間枠は、代理用コンピューター アカウントの作成（段1）から標的コンピューターの属性書き換え（段2）までを連続した一連の操作として結び付けるための実用上の目安です（直後の連続操作は5分、手作業で間隔が空く手順まで広げる場合は1時間など、環境に合わせて調整します）。イベント ビューアーでグループ追加と RBCD 属性変更をまとめて抽出する XPath 1.0 クエリは次のとおりです[[12]](#ch62-ref-12)[[70]](#ch62-ref-70)[[80]](#ch62-ref-80)。

```xml
<!-- Security ログ：グループ追加（4728 / 4732 / 4756）と RBCD 属性変更（5136）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4728 or EventID=4732 or EventID=4756)]]</Select>
    <Select Path="Security">*[System[(EventID=5136)] and EventData[Data[@Name='AttributeLDAPDisplayName']='msDS-AllowedToActOnBehalfOfOtherIdentity']]</Select>
  </Query>
</QueryList>
```

全 DC を横断して「同じ主体が `4741` でコンピューターを作成してから5分以内に `5136` で RBCD 属性や鍵属性を書き換えた連鎖」を並べるには、`Invoke-Command` で `4741` と `5136` を突き合わせます。

```powershell
# 全 DC 横断で直近 24 時間の 5136（RBCD・鍵の属性の追加）と、先行する同一主体の 4741（コンピューター作成）を突き合わせる（読み取り専用）
$dcs = (Get-ADDomainController -Filter *).HostName
$readSec = {
    param($xpath)
    Get-WinEvent -LogName Security -FilterXPath $xpath -ErrorAction SilentlyContinue | ForEach-Object {
        $d = @{ Id = $_.Id; Time = $_.TimeCreated; DC = $env:COMPUTERNAME }
        ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        $d
    }
}
$readDs = {
    param($id)
    Invoke-Command -ComputerName $dcs -ScriptBlock $readSec -ErrorAction SilentlyContinue -ArgumentList "*[System[(EventID=$id) and TimeCreated[timediff(@SystemTime) <= 86400000]]]" |
        ForEach-Object { [pscustomobject]@{ DC = $_['DC']; Time = $_['Time']; Subject = $_['SubjectUserName']; LogonId = $_['SubjectLogonId']; Target = $_['TargetUserName']; Dn = $_['ObjectDN']; Attr = $_['AttributeLDAPDisplayName']; Op = $_['OperationType'] } }
}
$creates = & $readDs 4741
$writes  = & $readDs 5136 | Where-Object { $_.Attr -in 'msDS-AllowedToActOnBehalfOfOtherIdentity', 'msDS-KeyCredentialLink' -and $_.Op -eq '%%14674' }
$rows = foreach ($w in $writes | Sort-Object Time) {
    $prev = $creates | Where-Object { $_.Subject -eq $w.Subject -and $_.Time -le $w.Time -and $_.Time -ge $w.Time.AddMinutes(-5) } | Sort-Object Time | Select-Object -Last 1
    [pscustomobject]@{
        Subject      = $w.Subject
        Created4741  = if ($prev) { $prev.Target } else { '-' }
        Time4741     = if ($prev) { $prev.Time.ToString('HH:mm:ss') } else { '-' }
        Time5136     = $w.Time.ToString('HH:mm:ss')
        Attribute    = $w.Attr
        TargetObject = ($w.Dn -replace ',OU=.*$')
        DeltaSec     = if ($prev) { [int]($w.Time - $prev.Time).TotalSeconds } else { $null }
    }
}
$rows | Format-Table -AutoSize
```

Defender XDR の Advanced Hunting では、`IdentityDirectoryEvents` で RBCD 属性への変更を起点にし、直前1時間以内の同一 `Actor` によるコンピューター作成イベントと左外部結合します[[68]](#ch62-ref-68)[[84]](#ch62-ref-84)。`ActionType` や `AdditionalFields` の具体的な値は、テナントやテーブルのスキーマの更新で変わる場合があります。実際の値は、ポータルでテーブルのスキーマを開いて確認し、条件を調整してください。また、変更元端末が MDE 登録済みであれば、同じ時刻の `DeviceNetworkEvents`（DC のポート 389・636 への接続）と `DeviceProcessEvents` で書き換えを実行したプロセスを特定します[[88]](#ch62-ref-88)。

```kql
// RBCD 属性変更と、同一実行主体による直前1時間以内のコンピューター作成操作を突き合わせる（ActionType・AdditionalFields の実値は環境のテーブル スキーマで確認する）
let rbcdEdits =
    IdentityDirectoryEvents
    | where Timestamp > ago(24h)
    | where tostring(AdditionalFields) has "msDS-AllowedToActOnBehalfOfOtherIdentity"
    | extend ActorKey = tolower(AccountName)
    | project EditTime = Timestamp, ActorKey, Actor = AccountName, TargetDevice = TargetDeviceName, TargetAccount = TargetAccountDisplayName, DestinationDeviceName, AdditionalFields;
let recentComputerCreates =
    IdentityDirectoryEvents
    | where Timestamp > ago(25h)
    | where ActionType has_any ("Create", "Add")
        and (ActionType has_any ("Computer", "Device", "Account") or isnotempty(TargetDeviceName) or tostring(AdditionalFields) has "computer")
    | extend ActorKey = tolower(AccountName)
    | project PriorTime = Timestamp, ActorKey, PriorAction = ActionType, PriorTarget = coalesce(TargetDeviceName, TargetAccountDisplayName);
rbcdEdits
| join kind=leftouter recentComputerCreates on ActorKey
| summarize Actor = take_any(Actor), AdditionalFields = take_any(AdditionalFields),
            CreatedComputersIn1h = make_set_if(strcat(PriorAction, ":", PriorTarget), PriorTime between ((EditTime - 1h) .. EditTime) and PriorTime < EditTime, 10)
    by EditTime, ActorKey, TargetDevice, TargetAccount, DestinationDeviceName
| project EditTime, Actor, TargetDevice, TargetAccount, DestinationDeviceName, CreatedComputersIn1h, AdditionalFields
| order by EditTime desc
```

#### 実機での見え方

[画面62-30](#ch62-screen-verify-61-56)は、先行する `4741` を伴わない正規の委任設定（`SYSTEM`、`17:15:26`、`CN=detect-rbcd-tgt01`）と、一般アカウント `detect-u01` がコンピューター `detect-pc01$` を作成（`4741`、`17:18:55`）した11秒後に別オブジェクト `CN=detect-rbcd-tgt02` の `msDS-AllowedToActOnBehalfOfOtherIdentity` を書き換えた操作（`5136`、`17:19:06`）を突き合わせた結果です。個々の `5136` イベントの各欄は、RBCD 属性追加の記録（`2026/12/01 15:33:45`、`detect-u01` → `CN=detect-rbcd-tgt`）を開いた[画面62-31a](#ch62-screen-verify-61-24-a)と[画面62-31b](#ch62-screen-verify-61-24-b)で確かめます。さらに Microsoft Defender ポータルでの MDI アラート画面が[画面62-31c](#ch62-screen-verify-61-64)です。

<a id="ch62-screen-verify-61-56" name="ch62-screen-verify-61-56"></a>

![画面62-30 4741 と 5136 の突き合わせ結果（SYSTEM による単独設定 detect-rbcd-tgt01 と、detect-u01 が detect-pc01$ 作成の11秒後に detect-rbcd-tgt02 の RBCD 属性を書き換えた連鎖の比較）](../images/captures/VERIFY-61-56.png)

**画面62-30**　4741 と 5136 の突き合わせ結果（SYSTEM による単独設定 detect-rbcd-tgt01 と、detect-u01 が detect-pc01$ 作成の11秒後に detect-rbcd-tgt02 の RBCD 属性を書き換えた連鎖の比較）

<a id="ch62-screen-verify-61-24-a" name="ch62-screen-verify-61-24-a"></a>

![画面62-31a Security ログ イベント 5136（RBCD 属性追加記録の例・General タブ）](../images/captures/VERIFY-61-24-a.png)

**画面62-31a**　Security ログ イベント 5136（RBCD 属性追加記録の例・General タブ）

<a id="ch62-screen-verify-61-24-b" name="ch62-screen-verify-61-24-b"></a>

![画面62-31b Security ログ イベント 5136（RBCD 属性追加記録の例・Details XML View）](../images/captures/VERIFY-61-24-b.png)

**画面62-31b**　Security ログ イベント 5136（RBCD 属性追加記録の例・Details XML View）

<a id="ch62-screen-verify-61-64" name="ch62-screen-verify-61-64"></a>

![画面62-31c Microsoft Defender ポータルの MDI アラート（Suspicious resource-based constrained delegation (RBCD) attribute change、Medium、detect-u01 による DirectoryServicesObjectModificationEvent 3件）](../images/captures/VERIFY-61-64.png)

**画面62-31c**　Microsoft Defender ポータルの MDI アラート（Suspicious resource-based constrained delegation (RBCD) attribute change、Medium、detect-u01 による DirectoryServicesObjectModificationEvent 3件）

[画面62-30](#ch62-screen-verify-61-56)では、1行目の `SYSTEM` は直前5分以内の `4741` なし（`Created4741 = -`、`DeltaSec` 空欄）であるのに対し、2行目の `detect-u01` は `detect-pc01$` の作成（`17:18:55`）から `DeltaSec = 11` 秒後に別オブジェクト `CN=detect-rbcd-tgt02` へ書き込んでいます。RBCD 属性追加の記録を開いた[画面62-31a](#ch62-screen-verify-61-24-a)と[画面62-31b](#ch62-screen-verify-61-24-b)では、`SubjectUserName = detect-u01`、`SubjectLogonId = 0x4f9b6530`（送信元 IP 逆引きの相関キー）、`AttributeLDAPDisplayName = msDS-AllowedToActOnBehalfOfOtherIdentity`、`OperationType = %%14674`（Value Added）を確認できます[[12]](#ch62-ref-12)。なお、`Value` 欄が `Malformed Security Descriptor` と表示されるのは、イベント ビューアーがバイナリ形式のセキュリティ記述子値をそのまま整形表示できない場合の仕様によるものです。また、対象オブジェクトが削除されていると、`GUID` 欄には `\0ADEL:...,CN=Deleted Objects` が表示されます。Microsoft Defender ポータル（[画面62-31c](#ch62-screen-verify-61-64)）でも、`Suspicious resource-based constrained delegation (RBCD) attribute change`（重大度 `Medium`、実行ユーザー `detect-u01`）が同じ多段階インシデントの一部として記録され、関連イベント欄に `DirectoryServicesObjectModificationEvent by detect-u01` が3件並んでいます。

| 見る所 | 正常なとき（画面62-30 の1行目：`SYSTEM`） | 攻撃のとき（画面62-30 の2行目・画面62-31a〜c：`detect-u01`） |
|---|---|---|
| 変更主体（`SubjectUserName`） | `SYSTEM`（承認された管理アカウント・展開基盤） | 委任権限を持たないはずの一般アカウント（`detect-u01`） |
| 直前5分以内の同一主体による `4741` | なし（`Created4741 = -`） | あり（画面62-30 では `detect-pc01$` 作成から `DeltaSec = 11` 秒後に別オブジェクトへ `5136`） |
| 対象オブジェクト・属性・MDI アラート | 変更申請に記載された対象のみ（`CN=detect-rbcd-tgt01`） | 作成直後のコンピューターとは別の標的コンピューター（`CN=detect-rbcd-tgt02`／`CN=detect-rbcd-tgt`）に `msDS-AllowedToActOnBehalfOfOtherIdentity` を追加（`%%14674`）、ポータルで `Suspicious resource-based constrained delegation (RBCD) attribute change` が発火（画面62-31c） |

#### 手掛かりの限界

ディレクトリ変更の突き合わせでは、監査の前提条件と正規自動化の切り分けが課題になります。

| 場合 | なぜ同じ形になる、または見えないか | どう扱うか |
|---|---|---|
| 正規のサーバー展開や構成管理ツールの実行 | 自動展開でもコンピューター作成の直後に属性設定が続くことがある | 既知の展開用サービス アカウントを把握し、変更管理チケットと照合する |
| `Directory Service Changes` 監査や対象 OU の SACL が未設定 | `5136` が一切記録されず、属性書き換えが見えない | [4.5.2節](#ch62-screen-verify-53-08-a-section)の手順で対象 OU に SACL を配置し、MDI のセンサー監視を併用する |
| 既存の侵害済みコンピューター アカウントを代理主体に使った | 新たな `4741` を作らないため、作成との連鎖が出ない | `5136` 単体でも RBCD 属性への書き込み主体を常時レビューし、後続の S4U `4769` を追う |
| `4741` と `5136` が異なる DC へ送られた | 1台の DC のログだけを見ると作成と書き換えの対が欠ける | 全 DC の `4741`・`5136` を集約して突き合わせる |

#### 防ぐ側

一般ユーザーによるコンピューター作成を止める `ms-DS-MachineAccountQuota = 0`、不要な ACL 委任と `AdminSDHolder` の棚卸しは[第63章 2.2節](63-ad-hardening.md#ch63-reduce-privilege)および[第63章 2.4節](63-ad-hardening.md#ch63-directory-config)で設定します。特権アカウントを代理対象から外す Protected Users への加入は[第60章 2.4節](60-privileged-access.md#ch60-protected-users)で扱います。上位資産への変更権限を階層内に閉じる設計は[第64章 1.4節](64-tier-model.md#ch64-boundary-controls)、管理対象 OU の分離は[第65章 2.2節](65-paw-build-example.md#ch65-s01-places)で構築します。

<a id="ch62-detect-coercion-ntlm" name="ch62-detect-coercion-ntlm"></a>

### 4.16 強制認証（coerced authentication）と NTLM リレーを DC アカウントの非 DC 発信 NTLM ログオンから見つける

強制認証と NTLM リレーでは、EFSRPC や Print Spooler の呼び出しによって DC やサーバーから攻撃者の端末へ NTLM 認証を発信させ、その認証交換を署名・EPA の欠けた別サーバーや AD CS Web 登録（ESC8）へそのまま中継します（仕組みと防御設定は[3.3.1節](#ch62-ntlm-coercion)・[3.3.2節](#ch62-ntlm-relay-protocols)と[図62-25](#figure-62-security-attacks-defense-tier-model-58)）。受信サーバーのログに痕跡が現れるのは、[図62-51](#figure-62-security-attacks-defense-tier-model-36)のリレーの段2「受信サービスへ中継して認証を通す」です。

<a id="figure-62-security-attacks-defense-tier-model-36" name="figure-62-security-attacks-defense-tier-model-36"></a>

![図62-51 強制認証から NTLM リレーへの流れと検知の余地](../images/62-security-attacks-defense-tier-model-36.png)

**図62-51**　強制認証から NTLM リレーへの流れと検知の余地

[図62-51](#figure-62-security-attacks-defense-tier-model-36)の強制認証の段1〜3は、DC の `Security` ログに、強制認証を直接示すイベントがほとんど残りません。主な観測点は、DC 宛ての RPC を解析する MDI アラートと、DC からの送信 NTLM の監査（`Microsoft-Windows-NTLM/Operational` ログの `8001`、拡張された NTLM の監査（KB5064479）が使える DC では `4020`・`4021`）です。`8001` は送信 NTLM の監査設定で記録され、`4020`・`4021` は拡張監査で記録されるので、記録の条件が別です。拡張監査は既定で有効で、Windows Server 2025 と Windows 11 24H2 以降に加え、2026年10月13日以降の更新プログラムで Windows Server 2022（KB5126655）と Windows Server 2019（KB5126651）でも使えます（[第32章 3.6節](32-ntlm-authentication.md#ch32-reduction-plan)）。リレーの段2・段3は受信サーバー、DC、CA への要求なので、受信サーバーの `4624`、DC の `4776` およびドメイン内パススルー NTLM 検証監査の `8004`（`Secure Channel name` で中継先の受信サーバー名を特定）、さらに属性変更の `5136` や CA の `4886`・`4887` が残ります。端末側（MDE）では、RPC 呼び出し元の `DeviceProcessEvents`・`DeviceNetworkEvents`、DC から攻撃者ホストへの発信（DC に MDE がある場合）、受信サーバーの `DeviceLogonEvents`、および行動ブロック／封じ込め（例：`Possible privilege escalation using NTLM relay`）で補完します[[87]](#ch62-ref-87)[[88]](#ch62-ref-88)[[89]](#ch62-ref-89)。

#### 正常なときに残る記録

DC 同士の通信や、DC のコンピューター アカウントが他のサーバーへ認証するときは、その DC 自身の IP アドレスから Kerberos で直接接続します[[36]](#ch62-ref-36)。

| 順 | どこに | 記録 | 意味 |
|---|---|---|---|
| 1 | 受信側 DC またはサーバー | `4624`（`LogonType = 3`、`TargetUserName = DC02$`、`AuthenticationPackageName = Kerberos`、`IpAddress` が `DC02` の固定 IP） | DC 自身が正しい IP アドレスから Kerberos で認証した |

#### 攻撃のときに変わる所

強制認証で引き出した DC のコンピューター アカウント認証を攻撃者の端末が別のサーバーや CA へ中継すると、受信サーバーの `4624`（`LogonType = 3`）には、`TargetUserName` が DC のコンピューター アカウント（`DC01$`・`DC02$` など）であるにもかかわらず、`AuthenticationPackageName = NTLM` かつ `IpAddress` がその DC の IP 一覧にない端末のアドレスとして記録されます。

**手掛かりは、NTLM の `4624` があることではなく、DC（またはサーバー）のコンピューター アカウントの NTLM ネットワーク ログオンが、その DC 自身の IP アドレスではない送信元から届いていることです。** コンピューター アカウントの認証は通常そのホスト自身から発信されるため、アカウント名と送信元 IP の食い違いがリレーの強い兆候になります。正常な認証とリレーされた認証の差を[図62-52](#figure-62-security-attacks-defense-tier-model-59)に示します。

<a id="figure-62-security-attacks-defense-tier-model-59" name="figure-62-security-attacks-defense-tier-model-59"></a>

![図62-52 強制認証と NTLM リレーを見つける手掛かり：DC の認証が、DC でない所から届く](../images/62-security-attacks-defense-tier-model-59.png)

**図62-52**　強制認証と NTLM リレーを見つける手掛かり：DC の認証が、DC でない所から届く

[図62-52](#figure-62-security-attacks-defense-tier-model-59)のとおり、正常な認証では DC のコンピューター アカウントが DC 自身のアドレスから Kerberos で届くのに対し、リレーでは DC 以外の端末のアドレスから NTLM で届きます。負荷分散や NAT 配下では正規の接続でも送信元 IP が変わって見えることがあるため、ネットワーク構成と送信 NTLM 監査・後続操作を重ねて確認してください。

Defender for Identity では、次のアラートが強制認証・NTLM リレー・関連する Kerberos リフレクションを捉えます[[7]](#ch62-ref-7)[[69]](#ch62-ref-69)[[81]](#ch62-ref-81)。

| アラート名 | 見ている差（公開仕様の範囲） | 学習期間（Classic 形式の記載） | 出たときにまず見る所 |
|---|---|---|---|
| `Suspected PetitPotam coercion attack`（`xdr_SuspectedPetitPotamCoercion`） | DC 宛ての EFSRPC による強制認証呼び出し | 公開資料に記載なし | 呼び出し元の `SourceIpAddress` と、直後に DC 名義で別サーバーや CA に NTLM ログオンがないか |
| `Suspicious NTLM authentication`（`xdr_SuspiciousNtlmAuthentication`） | 普段の経路と異なる不審な NTLM 認証 | 公開資料に記載なし | 認証されたアカウントが DC／サーバーの `$` アカウントか、`IPAddress` が本人ホストか |
| `Malicious Kerberos activity and CVE-2025-33073 exploitation attempt`（`xdr_SuspectedKerberosReflection`） | CVE-2025-33073 を悪用した Kerberos リフレクション試行 | 公開資料に記載なし | 標的サーバーの更新適用状態と送信元ホストの隔離 |
| `Suspected DFSCoerce attack using Distributed File System Protocol`（Classic `2426`）／`Suspected NTLM relay attack (Exchange account)`（Classic `2037`）／`Suspected NTLM authentication tampering`（Classic `2039`） | MS-DFSNM（DFS 名前空間管理プロトコル）を使う強制認証、Exchange アカウントへのリレー、または NTLM 認証改ざん | Classic `2426`・`2037`・`2039` はなし | 呼び出し元端末と、中継先での属性書き換え・証明書発行の有無 |
| `Suspicious Active Directory Certificate Services (AD CS) machine certificate issuance abuse (ESC8)`（`xdr_SuspiciousAdcsEsc8MachineCertificateIssuanceAbuse`）／Classic `2432` | AD CS Web 登録経由での DC 証明書発行悪用（ESC8、AD CS センサー要） | Classic `2432` はなし（`xdr_` 形式は公開資料に記載なし） | CA の `4886`・`4887` と IIS ログを確認し、不正発行された DC 証明書を即座に失効 |

あわせて、端末側（MDE）の行動ブロック・封じ込めでも NTLM リレーによる権限昇格（例：`Possible privilege escalation using NTLM relay`）を捉え、ポータルで名前付きパイプ（`\pipe\efsrpc`・`\pipe\lsarpc` 等[[93]](#ch62-ref-93)）のアクセスや DC への RPC 接続プロセスを追えます[[89]](#ch62-ref-89)。

#### 突き合わせる

受信サーバーおよび CA の `4624`（`LogonType = 3`・`NTLM`）を起点に、DC コンピューター アカウントと正規の DC IP 一覧を照合し、DC の NTLM Operational ログ（`8001`・`8004`）と中継先での操作を時刻でつなぎます。

1. メンバー サーバー、DC、AD CS サーバーの `Security` ログから `4624`（`LogonType = 3`、`AuthenticationPackageName = NTLM`）を抽出し、`TargetUserName` が DC コンピューター アカウント（`DC01$`・`DC02$` など）の記録を選びます。
2. 抽出した `4624` の `IpAddress` を正規の DC IP アドレス一覧と照合し、一覧にない送信元 IP から届いた記録を抜き出します。
3. 該当時刻の前後5分で、強制認証を受けた DC の `Microsoft-Windows-NTLM/Operational` ログから **`8001`**（`Outgoing NTLM traffic to remote servers = Audit all`：DC 自身から非 DC 端末宛ての送信 NTLM と発信元プロセス；拡張監査が使える DC では `4020`・`4021` も併せて確認。適用範囲は上の説明のとおり）と、認証を検証した DC の **`8004`**（`Audit NTLM authentication in this domain`：`Secure Channel name` により中継先の受信サーバーを特定）を照合する[[8]](#ch62-ref-8)。さらに中継先が CA なら `4886`・`4887`（[4.6.2節](#ch62-observe-ca-audit-4886-4887)）、DC なら `5136`（RBCD・Shadow Credentials）が続いていないかを突き合わせます。

5分の時間枠は、強制認証の呼び出しからリレー先のセッション確立・属性変更または証明書発行までが数秒〜数分で完結するプロトコル動作に基づいています。イベント ビューアーで NTLM のネットワーク ログオンを抽出する XPath 1.0 クエリは次のとおりです[[36]](#ch62-ref-36)[[70]](#ch62-ref-70)。

```xml
<!-- Security ログ：ネットワーク ログオン（LogonType 3）のうち NTLM 認証を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4624)] and EventData[Data[@Name='LogonType']='3' and Data[@Name='AuthenticationPackageName']='NTLM']]</Select>
  </Query>
</QueryList>
```

複数サーバーを横断して「DC のコンピューター アカウントが正規 DC 以外の IP アドレスから NTLM でログオンした記録」を抽出するには、PowerShell を使います。

```powershell
# 受信サーバー群から、DC コンピューター アカウントが非 DC の IP アドレスから NTLM でログオンした 4624 を抽出する
$dcAccounts = @('DC01$', 'DC02$')
$dcIps      = @('192.0.2.15', '192.0.2.16')
$targets    = @('dc01.ad.example.com', 'dc02.ad.example.com', 'ca01.ad.example.com', 'srv01.ad.example.com')
$xpath      = "*[System[(EventID=4624) and TimeCreated[timediff(@SystemTime) <= 86400000]] and EventData[Data[@Name='LogonType']='3' and Data[@Name='AuthenticationPackageName']='NTLM']]"
foreach ($hostName in $targets) {
    Get-WinEvent -ComputerName $hostName -LogName Security -FilterXPath $xpath -ErrorAction SilentlyContinue | ForEach-Object {
        $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        $ip = ($d['IpAddress'] -replace '^::ffff:')
        if ($d['TargetUserName'] -in $dcAccounts -and $ip -notin $dcIps) {
            [pscustomobject]@{ TargetHost = $hostName; Time = $_.TimeCreated; Account = $d['TargetUserName']; SourceIP = $ip; Workstation = $d['WorkstationName'] }
        }
    }
}
```

Defender XDR の Advanced Hunting では、`IdentityLogonEvents` から DC コンピューター アカウントの NTLM 認証（`Protocol =~ "Ntlm"`）のうち、送信元 `IPAddress` が既知の DC IP 一覧にないものだけを抽出します[[68]](#ch62-ref-68)。受信サーバーや DC が MDE 登録済みであれば、同じ条件を `DeviceLogonEvents`（`Protocol =~ "Ntlm"`、`AccountName in~ (dcAccounts)`、`not(RemoteIP in (dcIps))`）でも照合できます[[87]](#ch62-ref-87)。

```kql
// DC コンピューター アカウントが正規 DC の IP アドレス以外から NTLM で認証した記録を抽出する
let dcAccounts = dynamic(["DC01$", "DC02$"]);
let dcIps = dynamic(["192.0.2.15", "192.0.2.16"]);
IdentityLogonEvents
| where Timestamp > ago(24h)
| where Protocol =~ "Ntlm"
| where AccountName in~ (dcAccounts)
| where not(IPAddress in (dcIps))
| project Timestamp, AccountName, SourceIP = IPAddress, SourceDevice = DeviceName, DestinationDeviceName, ActionType, AdditionalFields
| order by Timestamp desc
```

#### 実機での見え方

正常な DC 間認証（[画面62-32](#ch62-screen-verify-61-57)）では、`DC01` の `Security` ログに `2026/12/03 0:43:48` の `4624`（`Logon Type = 3`）が `Account Name = DC02$`、`Source Network Address = 10.10.10.12`（`DC02` 自身のアドレス）、`Logon Process = Kerberos`、`Authentication Package = Kerberos` として記録されます。一方、NTLM ネットワーク ログオンの `4624` でどの欄にプロトコルや送信元 IP が入るかを一般利用者の例で示したものが[画面62-33a](#ch62-screen-verify-61-25-a)と[画面62-33b](#ch62-screen-verify-61-25-b)です（`CLIENT01`［`10.10.10.190`］から一般ユーザー `detect-u01` が行った通常の NTLM ログオンで、欄の入り方を示す例です）。画面のとおり `LogonType = 3`、`LogonProcessName = NtLmSsp`、`AuthenticationPackageName = NTLM`、`LmPackageName = NTLM V2`、`IpAddress = 10.10.10.190` が記録されます。実際の強制認証と NTLM リレー発生時には、この同じ構造のまま **`Account Name`（`TargetUserName`）に被害側 DC のコンピューター アカウント（`DC01$` 等）が入り、`Source Network Address`（`IpAddress`）にその DC 以外の非 DC 端末の IP アドレスが現れます**[[36]](#ch62-ref-36)。

<a id="ch62-screen-verify-61-57" name="ch62-screen-verify-61-57"></a>

![画面62-32 正常なとき：DC01 のイベント 4624（DC02$ が DC02 自身の IP 10.10.10.12 から Kerberos でログオン）](../images/captures/VERIFY-61-57.png)

**画面62-32**　正常なとき：DC01 のイベント 4624（DC02$ が DC02 自身の IP 10.10.10.12 から Kerberos でログオン）

<a id="ch62-screen-verify-61-25-a" name="ch62-screen-verify-61-25-a"></a>

![画面62-33a NTLM ネットワーク ログオンのイベント 4624 の記録構造（一般利用者の例・General タブ）](../images/captures/VERIFY-61-25-a.png)

**画面62-33a**　NTLM ネットワーク ログオンのイベント 4624 の記録構造（一般利用者の例・General タブ）

<a id="ch62-screen-verify-61-25-b" name="ch62-screen-verify-61-25-b"></a>

![画面62-33b NTLM ネットワーク ログオンのイベント 4624 の記録構造（一般利用者の例・Details XML View）](../images/captures/VERIFY-61-25-b.png)

**画面62-33b**　NTLM ネットワーク ログオンのイベント 4624 の記録構造（一般利用者の例・Details XML View）

| 見る所 | 正常な DC 間通信（画面62-32：Kerberos） | NTLM ネットワーク ログオンの記録構造（画面62-33a・b） | 強制認証＋NTLM リレー発生時（画面なし） |
|---|---|---|---|
| `Logon Process`／`Authentication Package` | `Kerberos`／`Kerberos` | `NtLmSsp`／`NTLM`（`NTLM V2`） | `NtLmSsp`／`NTLM`（`NTLM V2`） |
| `Account Name`（`TargetUserName`） | `DC02$`（DC のコンピューター アカウント） | `detect-u01`（一般利用者） | 被害側 DC 等のコンピューター アカウント（`DC01$` 等） |
| `Source Network Address`（`IpAddress`） | `10.10.10.12`（`DC02` 本人の固定 IP） | `10.10.10.190`（`CLIENT01`） | その DC の IP 一覧にない、DC 以外の端末・攻撃者ホストの IP |

#### 手掛かりの限界

送信元 IP とプロトコルの差だけでは見分けにくい、またはログに出ない条件があります。

| 場合 | なぜ同じ形になる、または見えないか | どう扱うか |
|---|---|---|
| 負荷分散装置、NAT、複数 IP を持つ DC | 正規の通信でも送信元 IP が代表アドレスや別アドレスに見える | ネットワーク構成の一覧に DC の全アドレスと NAT を反映し、既知アドレスとして区別する |
| 強制認証の呼び出し自体（段1・段2） | RPC 呼び出しは DC の `Security` ログに直接のイベントを残しにくい | MDI の強制認証アラートと、DC の送信 NTLM の監査（`8001`、拡張監査が使える DC では `4020`・`4021`）およびパススルー NTLM 監査（`8004`）を有効にして補う |
| 受信側が署名・CBT・EPA で保護されている | 中継が拒否されるため成功の `4624` は残らない | 拒否された試行も、DC の `8001`（送信 NTLM）・`8004`（中継先からの検証）や MDI の強制認証アラートから攻撃者の端末を特定する |
| 認証リフレクション（CVE-2025-33073 等） | NTLM ではなく Kerberos を悪用する経路では NTLM の条件では抽出されない | セキュリティ更新の適用と、`xdr_SuspectedKerberosReflection` などの最新アラートを監視する |

#### 防ぐ側

DC での Print Spooler 無効化、SMB 署名・LDAP 署名・CBT の強制、AD CS Web 登録の HTTPS 必須化と EPA `Required`、および NTLM 制限は[第63章 2.5節](63-ad-hardening.md#ch63-protocols)および[第63章 2.6節](63-ad-hardening.md#ch63-dc-protection)で適用します（SMB 署名の実機確認は[4.4節](#ch62-observe-ntlm-protection)）。Tier 0 資産の範囲管理と通信先制限は[第64章 1.5節](64-tier-model.md#ch64-administrative-boundaries-42f5004)および[第65章 2.6節](65-paw-build-example.md#ch65-s05-network)で設計します。

<a id="ch62-detect-shadow-cred" name="ch62-detect-shadow-cred"></a>

### 4.17 Shadow Credentials を想定外主体の鍵登録と後続の証明書認証から見つける

Shadow Credentials（`T1098`）では、標的アカウントの `msDS-KeyCredentialLink` 属性へ攻撃者の公開鍵を書き足し、PKINIT を使ってパスワードを知らないまま TGT を取得します（仕組みと防御策は[3.6.1節](#ch62-hybrid-identity-protection-76ad24c)と[図62-35](#figure-62-security-attacks-defense-tier-model-54)、書き込み権限の事前確認は[4.7節](#ch62-observe-keycredentiallink-acl)）。DC で捉えられるのは、[図62-53](#figure-62-security-attacks-defense-tier-model-37)の段2「対象に鍵を足す」（`5136`）と、それに続く段3「足した鍵で認証する」（公開鍵事前認証の `4768`）です。

<a id="figure-62-security-attacks-defense-tier-model-37" name="figure-62-security-attacks-defense-tier-model-37"></a>

![図62-53 Shadow Credentials の流れと検知の余地](../images/62-security-attacks-defense-tier-model-37.png)

**図62-53**　Shadow Credentials の流れと検知の余地

[図62-53](#figure-62-security-attacks-defense-tier-model-37)で記録が残らないのは段1の権限探索だけです。段2の書き込みは対象オブジェクトの SACL があれば `5136` に残り、段3は登録した鍵による PKINIT として正規の鍵認証と同じ形の `4768` に残ります。段2の書き込み主体と、段3の認証発信元を突き合わせることで、鍵が置かれただけか実際に悪用されたかまで切り分けられます。

#### 正常なときに残る記録

通常の運用では、`msDS-KeyCredentialLink` への書き込みは対象オブジェクトの種別によって主体が異なります[[12]](#ch62-ref-12)[[38]](#ch62-ref-38)[[79]](#ch62-ref-79)[[94]](#ch62-ref-94)。コンピューター オブジェクトでは、ドメイン参加コンピューター自身が検証済み書き込み権限（`DS-Validated-Write-Computer`、`SELF`）で自分の属性を書き込むため、`SubjectUserName` が対象コンピューターと同じ `...$` になります[[94]](#ch62-ref-94)。一方、ユーザー オブジェクトの [Windows Hello for Business](../GLOSSARY.md#term-whfb)（WHfB） では利用者本人が直接 AD に書くのではなく、構成によって書き込み主体が分かれます。オンプレミスのキー信頼モデル（On-premises Key Trust）では `Key Admins` グループに属する AD FS サービス アカウントが公開鍵を書き込み、ハイブリッドのキー信頼モデル（Hybrid Key Trust）では Microsoft Entra Connect Sync の同期サービス アカウント（`MSOL_...`）がクラウドから公開鍵を書き戻します[[38]](#ch62-ref-38)。続く証明書認証（PKINIT `4768`）は、その利用者やコンピューターが普段使う端末から届きます。

| 順 | どこに | 記録 | 意味 |
|---|---|---|---|
| 1 | DC | `5136`（`AttributeLDAPDisplayName = msDS-KeyCredentialLink`；コンピューター オブジェクトなら対象自身の `...$` による Validated Write、ユーザー オブジェクトなら Entra Connect／AD FS 等の承認済み同期サービス アカウント） | 正規のコンピューター自己登録や WHfB 同期で公開鍵を登録した |
| 2 | DC | `4768`（`PreAuthType = 15` または `16`、送信元 `IpAddress` が対象の登録済み端末） | 登録した鍵または証明書を使って正規の端末から PKINIT 認証した |

#### 攻撃のときに変わる所

Shadow Credentials では、正規のプロビジョニング基盤やコンピューター自身以外の主体（`Key Admins` や対象への `GenericAll` を奪ったアカウントなど）が他のユーザーまたはコンピューターの `msDS-KeyCredentialLink` に値を追加し（`OperationType = %%14674`）、その直後に標的アカウントの PKINIT `4768` が普段とは異なる端末から届きます。なお、パスワード自体は一切書き換わらないため、パスワード変更のイベント（`4723`・`4724`）は残らず、パスワード変更監視だけでは気付けません。

**手掛かりは、`msDS-KeyCredentialLink` が書き換わったことそのものではなく、鍵を登録するはずのない主体が他人のアカウントに鍵を書き込み、続けて普段と違う端末からそのアカウントの証明書認証（`4768`）が届いていることです。** 正規の鍵登録でも同じ `5136` が記録されるため、書き込み主体を承認済み一覧と照合し、後続の PKINIT `4768` と結び付けます。正常な登録と Shadow Credentials の差を[図62-54](#figure-62-security-attacks-defense-tier-model-55)に示します。

<a id="figure-62-security-attacks-defense-tier-model-55" name="figure-62-security-attacks-defense-tier-model-55"></a>

![図62-54 Shadow Credentials を見つける手掛かり：鍵を登録するはずのない主体が、鍵を書く](../images/62-security-attacks-defense-tier-model-55.png)

**図62-54**　Shadow Credentials を見つける手掛かり：鍵を登録するはずのない主体が、鍵を書く

[図62-54](#figure-62-security-attacks-defense-tier-model-55)のとおり、正規の鍵登録では承認済みの仕組みやコンピューター自身が書き込み、普段の端末から認証が届くのに対し、Shadow Credentials では想定外の主体が書き込みを行い、普段と違う端末から公開鍵認証が届きます。また、パスワード変更の記録（`4723`・`4724`）はどちらも発生しないため、鍵属性と PKINIT 認証の監視が必要です。Windows Hello for Business の展開期は正規の書き込みが増えるため、書き込み主体の識別が要点になります。

Defender for Identity では、次のアラートがこの差を捉えます[[7]](#ch62-ref-7)[[69]](#ch62-ref-69)[[81]](#ch62-ref-81)。

| アラート名 | 見ている差（公開仕様の範囲） | 学習期間（Classic 形式の記載） | 出たときにまず見る所 |
|---|---|---|---|
| `Shadow credentials added to account`（`xdr_ShadowCredentialsAttack`） | 正規プロビジョニング以外の主体による `msDS-KeyCredentialLink` への鍵追加 | 公開資料に記載なし | 書き込み主体（`SubjectUserName`）が承認された WHfB／同期アカウントか、送信元 IP はどこか |
| `Shadow Credentials Added to Account and Used for Authentication`（`xdr_ShadowCredentialsAttack`） | 追加された鍵が後続の認証（PKINIT）に実際に使われたこと | 公開資料に記載なし | 標的アカウントの即座の保護、不正な鍵エントリの削除、後続の `4769`・`4624` |
| `Suspicious Kerberos PKINIT authentication (AS-REQ)`（`xdr_SusKerberosPkinitAuth_AsReq`） | 不審な公開鍵・証明書ベースの Kerberos 初期認証 | 公開資料に記載なし | `4768` の `CertIssuerName`・`CertThumbprint`・送信元 `IpAddress` |
| `Suspected account takeover using shadow credentials`（Classic `2431`） | Shadow Credentials を用いたアカウント乗っ取りの疑い | Classic `2431` はなし | 対象アカウントの `msDS-KeyCredentialLink` 値一覧と後続の認証履歴 |

Defender XDR では、`Shadow credentials added to account` アラートの詳細画面で「どの DC 上で・だれが・いつ・どの対象へ鍵を書き込んだか」までを即座に確認でき、同じアカウントや端末で発生した RBCD 属性変更やコンピューター作成のアラートと1つの多段階インシデントへ統合されます。後続の PKINIT 認証や属性値の確認は、続く Advanced Hunting と DC の `5136`・`4768` で追います。

#### 突き合わせる

`5136`（`msDS-KeyCredentialLink` の追加）を起点に、正規の書き込み主体一覧から外れる操作を抜き出し、後続の PKINIT `4768` と同一 DC の `4624`（送信元 IP）を突き合わせます。

1. 全 DC の `Security` ログから `5136`（`AttributeLDAPDisplayName = msDS-KeyCredentialLink`、`OperationType = %%14674`）を抽出し、`SubjectUserName`、`SubjectLogonId`、`ObjectDN`、時刻を控えます。
2. 承認済みの WHfB／デバイス登録／同期アカウントの一覧にない `SubjectUserName` を抽出し、同じ DC の `4624`（`TargetLogonId = <SubjectLogonId>`）で送信元 IP を特定します。
3. 書き換えられた標的アカウントについて、`5136` の時刻から2時間以内の全 DC の `4768`（`PreAuthType = 15` または `16`）を照合し、追加した鍵による TGT 取得まで進んでいるかを確認します。

2時間の時間枠は、鍵の追加（段2）から PKINIT による TGT 取得（段3）までの即時悪用を 1連の事象として捉えるための実用上の目安であり、環境に合わせて調整します（承認外主体の `5136` 自体は後続の `4768` がなくても調査対象にします）。イベント ビューアーで `msDS-KeyCredentialLink` の変更を抽出する XPath 1.0 は次のとおりです[[12]](#ch62-ref-12)[[70]](#ch62-ref-70)。

```xml
<!-- Security ログ：msDS-KeyCredentialLink 属性の変更（5136）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=5136)] and EventData[Data[@Name='AttributeLDAPDisplayName']='msDS-KeyCredentialLink']]</Select>
  </Query>
</QueryList>
```

全 DC を横断して、証明書による Kerberos 事前認証（`4768`、`PreAuthType 15`・`16`）をアカウントごとにまとめ、直前の `msDS-KeyCredentialLink` 追加（`5136`）の有無を並べるには、`Invoke-Command` で突き合わせます（`KeyWrites5136Before` が `1` 以上の行や、承認済み同期アカウント以外の `5136` について、同一 DC の `4624` で書き込み元 IP を確認します）。

```powershell
# 全 DC 横断で、証明書による Kerberos 事前認証（4768、PreAuthType 15・16）を主体ごとにまとめ、直前の msDS-KeyCredentialLink 追加（5136）の有無を並べる（読み取り専用）
$dcs = (Get-ADDomainController -Filter *).HostName
$readSec = {
    param($xpath)
    Get-WinEvent -LogName Security -FilterXPath $xpath -ErrorAction SilentlyContinue | ForEach-Object {
        $d = @{ Id = $_.Id; Time = $_.TimeCreated; DC = $env:COMPUTERNAME }
        ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        $d
    }
}
$windowMs = 46 * 3600 * 1000
$writes = Invoke-Command -ComputerName $dcs -ScriptBlock $readSec -ErrorAction SilentlyContinue `
    -ArgumentList "*[System[(EventID=5136) and TimeCreated[timediff(@SystemTime) <= $windowMs]] and EventData[Data[@Name='AttributeLDAPDisplayName']='msDS-KeyCredentialLink' and Data[@Name='OperationType']='%%14674']]"
$pkinit = Invoke-Command -ComputerName $dcs -ScriptBlock $readSec -ErrorAction SilentlyContinue `
    -ArgumentList "*[System[(EventID=4768) and TimeCreated[timediff(@SystemTime) <= $windowMs]] and EventData[Data[@Name='PreAuthType']='15' or Data[@Name='PreAuthType']='16']]"
$pkinit | Group-Object { $_['TargetUserName'] } | ForEach-Object {
    $user = $_.Name
    $first = $_.Group | Sort-Object { $_['Time'] } | Select-Object -First 1
    [pscustomobject]@{
        Account             = $user
        Requests4768        = $_.Count
        PreAuthType         = $first['PreAuthType']
        CertIssuer          = $first['CertIssuerName']
        FirstAuth           = $first['Time'].ToString('MM/dd HH:mm:ss')
        DC                  = ($first['DC'] -split '\.')[0]
        KeyWrites5136Before = @($writes | Where-Object { ($_['ObjectDN'] -replace '^CN=([^,]+),.*$', '$1') -eq ($user -replace '\$$') -and $_['Time'] -le $first['Time'] }).Count
    }
} | Sort-Object FirstAuth | Format-Table -AutoSize
```

Defender XDR の Advanced Hunting では、`IdentityDirectoryEvents` の承認外主体による `msDS-KeyCredentialLink` 書き込みと、`IdentityLogonEvents` の2時間以内の証明書ログオン（`Protocol =~ "Kerberos"`、`Interactive Logon with Certificate`）を結合します。コンピューター アカウントには通常 [UPN](../GLOSSARY.md#term-upn) がなく、また `IdentityDirectoryEvents.TargetDeviceName` は FQDN（`host.ad.example.com`）で記録される一方、`IdentityLogonEvents.AccountName` は末尾 `$` 付きのホスト名（`host$`）で記録されます（なお `IdentityDirectoryEvents.AccountSid` は実行主体側の SID であり標的側ではありません）。そのため、`TargetDeviceName` の先頭ラベルと `trim_end("$", AccountName)` へ正規化して突き合わせます[[68]](#ch62-ref-68)[[84]](#ch62-ref-84)。あわせて、MDE 登録済み端末では書き込み時刻の `DeviceNetworkEvents`（DC のポート 389・636）と `DeviceProcessEvents` で鍵を書き込んだプロセスを特定します[[88]](#ch62-ref-88)。

```kql
// 承認外主体による msDS-KeyCredentialLink の書き込みと、2時間以内の対象アカウントの証明書 Kerberos ログオンを突き合わせる（コンピューター アカウント対応）
let authorizedWriters = dynamic(["ADFS-SVC", "MSOL_sync"]);
let keyWrites =
    IdentityDirectoryEvents
    | where Timestamp > ago(24h)
    | where tostring(AdditionalFields) has "msDS-KeyCredentialLink"
    | where not(AccountName in~ (authorizedWriters))
    | extend TargetKey = tolower(coalesce(TargetAccountUpn, iff(isnotempty(TargetDeviceName), tostring(split(TargetDeviceName, ".")[0]), ""), TargetAccountDisplayName))
    | where isnotempty(TargetKey)
    | project WriteTime = Timestamp, Actor = AccountName, TargetKey, TargetDisplay = coalesce(TargetAccountDisplayName, TargetDeviceName), DestinationDeviceName;
let certLogons =
    IdentityLogonEvents
    | where Timestamp > ago(24h)
    | where Protocol =~ "Kerberos" and LogonType == "Interactive Logon with Certificate"
    | extend TargetKey = tolower(coalesce(AccountUpn, trim_end("$", AccountName)))
    | where isnotempty(TargetKey)
    | project AuthTime = Timestamp, TargetKey, AuthIP = IPAddress, AuthDevice = DeviceName;
keyWrites
| join kind=leftouter certLogons on TargetKey
| summarize FollowupCertLogonIPs = make_set_if(AuthIP, AuthTime between (WriteTime .. (WriteTime + 2h)), 10),
            FollowupCertLogonDevices = make_set_if(AuthDevice, AuthTime between (WriteTime .. (WriteTime + 2h)), 10)
    by WriteTime, Actor, TargetKey, TargetDisplay, DestinationDeviceName
| order by WriteTime desc
```

#### 実機での見え方

まず、承認外主体による `msDS-KeyCredentialLink` への書き込み（`5136`）をイベント ビューアーで確認した画面を[画面62-34a](#ch62-screen-verify-61-26-a)と[画面62-34b](#ch62-screen-verify-61-26-b)に示します。[画面62-34a](#ch62-screen-verify-61-26-a)と[画面62-34b](#ch62-screen-verify-61-26-b)では、`SubjectUserName = detect-u01`、`SubjectLogonId = 0x4f9b65b1`（同一 DC の `4624` と照合して送信元 IP を特定する相関キー）、`ObjectClass = user`、`AttributeLDAPDisplayName = msDS-KeyCredentialLink`、`AttributeSyntaxOID = 2.5.5.7`（DN-Binary 構文）、`OperationType = %%14674`（Value Added）が記録されています[[12]](#ch62-ref-12)。同じ活動を Microsoft Defender ポータルの MDI アラートで確認した画面が[画面62-34c](#ch62-screen-verify-61-65)であり、`Shadow credentials added to account`（重大度 `High`）が同じ多段階インシデントの一部として発火し、`by detect-u01` の関連イベントが3件並んでいます。

<a id="ch62-screen-verify-61-26-a" name="ch62-screen-verify-61-26-a"></a>

![画面62-34a 攻撃のとき：Security ログ イベント 5136（msDS-KeyCredentialLink 追加・General タブ）](../images/captures/VERIFY-61-26-a.png)

**画面62-34a**　攻撃のとき：Security ログ イベント 5136（msDS-KeyCredentialLink 追加・General タブ）

<a id="ch62-screen-verify-61-26-b" name="ch62-screen-verify-61-26-b"></a>

![画面62-34b 攻撃のとき：Security ログ イベント 5136（msDS-KeyCredentialLink 追加・Details XML View）](../images/captures/VERIFY-61-26-b.png)

**画面62-34b**　攻撃のとき：Security ログ イベント 5136（msDS-KeyCredentialLink 追加・Details XML View）

<a id="ch62-screen-verify-61-65" name="ch62-screen-verify-61-65"></a>

![画面62-34c Microsoft Defender ポータルの MDI アラート（Shadow credentials added to account、High、detect-u01 による関連イベント3件）](../images/captures/VERIFY-61-65.png)

**画面62-34c**　Microsoft Defender ポータルの MDI アラート（Shadow credentials added to account、High、detect-u01 による関連イベント3件）

次に、正常な証明書ベースの Kerberos 事前認証（PKINIT `4768`）と直前の `5136` の有無を全 DC 横断で突き合わせた結果を[画面62-34d](#ch62-screen-verify-61-59-b)に示します。`CA01$`・`LDS01$`・`SRV01$`・`CLIENT01$` などのコンピューター アカウントと、既存の証明書認証ユーザーのいずれも `PreAuthType = 16` で正規に証明書認証しており、直前の `msDS-KeyCredentialLink` 追加（`KeyWrites5136Before`）はすべて `0` です。Shadow Credentials で追加された鍵が使われた場合は、同じ形の `PreAuthType = 15` または `16` の `4768` に対して、直前に承認外主体による `5136` が対応する（`KeyWrites5136Before >= 1`）点で差が出ます。

<a id="ch62-screen-verify-61-59-b" name="ch62-screen-verify-61-59-b"></a>

![画面62-34d 正常なとき：全 DC の証明書ベース PKINIT 4768 と直前 5136 鍵追加の突き合わせ結果（PreAuthType 16・KeyWrites5136Before 0）](../images/captures/VERIFY-61-59-b.png)

**画面62-34d**　正常なとき：全 DC の証明書ベース PKINIT 4768 と直前 5136 鍵追加の突き合わせ結果（PreAuthType 16・KeyWrites5136Before 0）

| 見る所 | 正常なとき | 攻撃のとき（`detect-u01`） |
|---|---|---|
| `5136` の書き込み主体（`SubjectUserName`） | 正規の WHfB 同期サービス（Entra Connect／AD FS）またはコンピューター自身（画面なし） | 鍵登録基盤ではない一般アカウント（`detect-u01`：画面62-34a・b、ポータルで `Shadow credentials added to account` が発火：画面62-34c） |
| 対象オブジェクトとの関係 | コンピューター自身の Validated Write または承認済み同期基盤によるプロビジョニング（画面なし） | 他人のユーザー（`detect-key01`）への `msDS-KeyCredentialLink` 追加（`%%14674`） |
| 後続の PKINIT `4768`（`PreAuthType = 15`／`16`） | 既存証明書による通常認証は `KeyWrites5136Before = 0`（画面62-34d：`CA01$` など、`PreAuthType = 16`） | 鍵登録後に普段使わない端末から `PreAuthType = 15`／`16` の `4768` が届く（`KeyWrites5136Before >= 1`；未認証なら段2の `5136` と MDI アラートで発見） |

#### 手掛かりの限界

鍵登録の監視には、正規展開期やコンピューター自己書き込みの悪用、永続化の時間差に注意が要ります。

| 場合 | なぜ同じ形になる、または見えないか | どう扱うか |
|---|---|---|
| NTLM リレーでコンピューター アカウント自身が自分の `msDS-KeyCredentialLink` を書き込んだ | `SubjectUserName` が対象コンピューター自身（`...$`）になるため、「書き込み主体が想定外」という条件だけでは正規の自己登録（Validated Write）と区別できない | 同じ DC の `4624`（`TargetLogonId = SubjectLogonId`）の送信元 IP がそのコンピューター自身の IP かを必ず突き合わせ、LDAP 署名・CBT でリレー自体を防ぐ（[4.16節](#ch62-detect-coercion-ntlm)） |
| Windows Hello for Business の展開期 | 多数の利用者に対して正規の `msDS-KeyCredentialLink` 書き込みが集中する | 正規の同期サービス アカウント（Entra Connect／AD FS）と対象 OU を把握し、承認外主体からの書き込みを分離する |
| 対象 OU に SACL が未設定、または `Directory Service Changes` 監査が無効 | `5136` が残らないため段2が見えない | 重要 OU と特権アカウントに SACL を配置し、MDI のセンサー監視と `msDS-KeyCredentialLink` 件数の定期棚卸し（4.7節）を併用する |
| 鍵の書き込みと PKINIT 認証が異なる DC へ送られた、または数日後に使われた | 1台の DC や2時間枠だけでは段2と段3が結び付かない | 全 DC のログを集約し、承認外主体の `5136` は後続認証の有無にかかわらず即座に調査する |

#### 防ぐ側

`Key Admins`・`Enterprise Key Admins` の所属最小化と `msDS-KeyCredentialLink` への過剰な書き込み ACE の整理は[第63章 2.2節](63-ad-hardening.md#ch63-reduce-privilege)および[第63章 2.4節](63-ad-hardening.md#ch63-directory-config)で実施します。上位 Tier のアカウントへ下位主体が書き込めない境界設計は[第64章 1.4節](64-tier-model.md#ch64-boundary-controls)および[第65章 2.2節](65-paw-build-example.md#ch65-s01-places)、侵害後の不正な鍵エントリ除去は[第66章 2.6節](66-post-compromise-forest-recovery.md#ch66-directory-integrity-review)で実行します。

<a id="ch62-detect-dcsync" name="ch62-detect-dcsync"></a>

### 4.18 DCSync を非 DC 主体と想定外送信元からの複製要求から見つける

DCSync（`T1003.006`）では、複製権限を持つアカウントを使って DC 以外の端末からディレクトリ複製プロトコルを呼び出し、パスワード ハッシュや `krbtgt` 鍵などの秘密を取得します（成立条件と正規複製との違いは[3.5.1節](#ch62-replication-and-pki-d354d55)・[3.5.2節](#ch62-replication-and-pki-a31bc52)と[図62-31](#figure-62-security-attacks-defense-tier-model-52)）。DC 側で捉えられるのは[図62-55](#figure-62-security-attacks-defense-tier-model-38)の段2「DC 以外の端末から複製を要求する」です。

<a id="figure-62-security-attacks-defense-tier-model-38" name="figure-62-security-attacks-defense-tier-model-38"></a>

![図62-55 DCSync の流れと検知の余地](../images/62-security-attacks-defense-tier-model-38.png)

**図62-55**　DCSync の流れと検知の余地

[図62-55](#figure-62-security-attacks-defense-tier-model-38)の段1と段2は DC への変更と要求なので、ドメイン ルートに SACL があれば `5136` と `4662` が残り、MDI も段2の DCSync アラート（および段1の ACL 追加アラート）を出します。端末側（MDE）では、段1の権限を持つ主体のログオン成功が `DeviceLogonEvents` に、段2の DC 以外の端末から DC の複製 API（RPC 135 番および動的ポート）へ接続したプロセスが `DeviceNetworkEvents` に残ります。段3で取り出した秘密を保管・加工するのは攻撃者の端末の中であり、記録は残りません。

#### 正常なときに残る記録

通常のディレクトリ複製は、ドメイン内の正規 DC コンピューター アカウント（`DC01$`・`DC02$` など）が DC 自身の IP アドレスから実行します（Entra Connect のパスワード ハッシュ同期など承認済みの同期サーバーだけが例外として加わります）[[11]](#ch62-ref-11)。

| 順 | どこに | 記録 | 意味 |
|---|---|---|---|
| 1 | 対象 DC | `4624`（`TargetUserName = DC02$`、`IpAddress` が正規 DC の IP、`TargetLogonId` を発行） | パートナー DC が正規のアドレスからログオンした |
| 2 | 対象 DC | `4662`（`SubjectUserName = DC02$`、`SubjectLogonId` が手順1と一致、`AccessMask = 0x100`、`Properties` に複製 GUID） | 正規 DC が複製拡張権限を行使した |

#### 攻撃のときに変わる所

DCSync では、DC ではないアカウント（侵害された管理者アカウントや ACE を追加された一般アカウント）が複製拡張権限を行使して `4662` を残します。また、侵害した DC アカウントや Entra Connect 同期アカウントの名義が使われた場合でも、対応する `4624` をたどると送信元 `IpAddress` が正規 DC・同期サーバーの一覧にない端末になります。

**手掛かりは、複製 GUID を含む `4662` が記録されたことではなく、その実行主体（`SubjectUserName`）または `SubjectLogonId` からたどった送信元 IP（`4624` の `IpAddress`）が、正規の DC と承認済み同期サーバーの一覧から外れていることです。** 正規の DC 間複製でも同じ `4662` が記録されるため、主体名と送信元 IP の両方を一覧と突き合わせます。正常な複製と DCSync の差を[図62-56](#figure-62-security-attacks-defense-tier-model-53)に示します。

<a id="figure-62-security-attacks-defense-tier-model-53" name="figure-62-security-attacks-defense-tier-model-53"></a>

![図62-56 DCSync を見つける手掛かり：DC でない相手が、複製を求める](../images/62-security-attacks-defense-tier-model-53.png)

**図62-56**　DCSync を見つける手掛かり：DC でない相手が、複製を求める

[図62-56](#figure-62-security-attacks-defense-tier-model-53)のとおり、正常な複製では DC のコンピューター アカウントが DC のアドレスから要求するのに対し、DCSync では DC 以外のアカウントや端末から同じ複製拡張権限の要求が届きます。同期やバックアップの製品も複製を要求するため、承認済み例外の一覧と照合して切り分けます。

Defender for Identity では、次のアラートがこの差を捉えます[[7]](#ch62-ref-7)[[69]](#ch62-ref-69)[[81]](#ch62-ref-81)。

| アラート名 | 見ている差（公開仕様の範囲） | 学習期間（Classic 形式の記載） | 出たときにまず見る所 |
|---|---|---|---|
| `DCSync attack (replication of directory services)`（`xdr_DcSyncAttackDetected`） | DC 以外の送信元（`SourceIpAddress`・`SourceAccountName`）からの DRS 複製要求 | 公開資料に記載なし | 送信元 IP とアカウントが DC・Entra Connect サーバーの一覧にあるか、`Get-Changes-All` が行使されたか |
| `Suspicious addition of ACL on-premises`（`xdr_SuspiciousAdditionOfAcl`） | ドメイン ルート等への複製権限 ACE 追加（段1） | 公開資料に記載なし | 変更されたオブジェクト DN と追加された複製拡張権限（`1131f6aa`／`1131f6ad`） |
| `Suspicious Entra Connect account authentication`（`xdr_SuspiciousEntraConnectAccountAuthentication`） | Entra Connect 同期アカウントが正規の同期サーバー以外から認証したこと | 公開資料に記載なし | 同期アカウントの認証元 IP と、同時刻の複製要求（`4662`）の有無 |
| `Suspected DCSync attack (replication of directory services)`（Classic `2006`） | 非 DC コンピューターからのディレクトリ複製要求 | Classic `2006` はなし | 送信元ホストの隔離と、複製 ACE の棚卸しおよび Tier 0 侵害判断 |

#### 突き合わせる

イベント `4662` には送信元 IP アドレスの欄がないため、同じ DC 上の `4624` と `SubjectLogonId` で突き合わせて送信元 IP を確定します。

1. 全 DC の `Security` ログから `4662`（`AccessMask = 0x100`、`ObjectType = %{19195a5b-6da0-11d0-afd3-00c04fd930c9}`、`Properties` に `1131f6aa-9c07-11d1-f79f-00c04fc2dcd2` または `1131f6ad-9c07-11d1-f79f-00c04fc2dcd2` を含む）を取り出し、`SubjectUserName`、`SubjectLogonId`、時刻を控えます。
2. 同じ DC の `Security` ログで、`TargetLogonId = <SubjectLogonId>` の `4624` をログオン セッションが長く維持される場合に備え、10時間程度（目安）さかのぼって探し、`IpAddress` と `WorkstationName` を取得します。
3. 取得した `SubjectUserName` と `IpAddress` の組を正規 DC および承認済み同期サーバーの一覧と照合し、どちらか一方でも一覧にない組を手掛かりとして抽出します。

10時間程度のさかのぼりは、複製を実行するセッションが数時間前に確立されたまま維持されている場合にも、対応する `4624` を取りこぼさないための幅です。イベント ビューアーで既知 DC 以外の `4662` を絞り込む XPath 1.0 クエリは次のとおりです（XPath 1.0 は `contains()` や `ends-with()` に非対応のため、既知 DC 名を `!=` で除外します）[[11]](#ch62-ref-11)[[70]](#ch62-ref-70)。

```xml
<!-- Security ログ：既知 DC 以外からの Control Access（4662・0x100）を抽出する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4662)] and EventData[Data[@Name='AccessMask']='0x100' and Data[@Name='SubjectUserName']!='DC01$' and Data[@Name='SubjectUserName']!='DC02$']]</Select>
  </Query>
</QueryList>
```

`Properties` の複製 GUID 判定と `SubjectLogonId` → `4624` の送信元 IP 突き合わせを一括で行い、許可された主体（正規 DC・承認済み同期アカウント）と許可された IP の両方から外れる組を抽出するには、PowerShell を使います。

```powershell
# 全 DC 横断で複製 GUID の 4662 を抽出し、同一 DC の 4624（TargetLogonId）と突き合わせて主体・IP のどちらか一方でも一覧外の要求を出す
$allowedSubjects = @('DC01$', 'DC02$', 'MSOL_sync')
$allowedIps = @('192.0.2.15', '192.0.2.16', '192.0.2.25')
$dcs = (Get-ADDomainController -Filter *).HostName
foreach ($dc in $dcs) {
    $logonMap = @{}
    Get-WinEvent -ComputerName $dc -LogName Security -FilterXPath "*[System[(EventID=4624) and TimeCreated[timediff(@SystemTime) <= 86400000]]]" -ErrorAction SilentlyContinue | ForEach-Object {
        $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        $logonMap[$d['TargetLogonId']] = ($d['IpAddress'] -replace '^::ffff:')
    }
    Get-WinEvent -ComputerName $dc -LogName Security -FilterXPath "*[System[(EventID=4662) and TimeCreated[timediff(@SystemTime) <= 86400000]] and EventData[Data[@Name='AccessMask']='0x100']]" -ErrorAction SilentlyContinue | ForEach-Object {
        $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        if ($d['Properties'] -match '1131f6aa-9c07-11d1-f79f-00c04fc2dcd2|1131f6ad-9c07-11d1-f79f-00c04fc2dcd2') {
            $subj = $d['SubjectUserName']
            $ip = $logonMap[$d['SubjectLogonId']]
            if ($subj -notin $allowedSubjects -or $ip -notin $allowedIps) {
                [pscustomobject]@{ DC = $dc; Time = $_.TimeCreated; Subject = $subj; LogonId = $d['SubjectLogonId']; SourceIP = $ip; HasGetChangesAll = ($d['Properties'] -match '1131f6ad-9c07-11d1-f79f-00c04fc2dcd2') }
            }
        }
    }
}
```

Defender XDR の Advanced Hunting では、`IdentityDirectoryEvents` の許可外 IP からの複製操作と、`IdentityLogonEvents` の同期アカウントによる許可外 IP からの認証を `union` でまとめて抽出します[[68]](#ch62-ref-68)[[84]](#ch62-ref-84)。`ActionType` や `AdditionalFields` の具体的な値は、環境やテーブルのスキーマの更新で変わる場合があります。実際の値は、ポータルでテーブルのスキーマを開いて確認してください。送信元端末が MDE 登録済みであれば、同じ時刻の `DeviceNetworkEvents`（DC の RPC 135 番および動的ポートへの接続）から複製 API を呼び出したプロセスを特定できます[[88]](#ch62-ref-88)。

```kql
// 許可された DC・同期サーバー IP 以外からの複製操作と、同期アカウントの想定外 IP 認証を抽出する
let allowedReplicationIps = dynamic(["192.0.2.15", "192.0.2.16", "192.0.2.25"]);
let replicationAccounts = dynamic(["MSOL_sync"]);
union
    (IdentityDirectoryEvents
     | where Timestamp > ago(24h)
     | where ActionType has "Replication" or tostring(AdditionalFields) has_any ("1131f6aa-9c07-11d1-f79f-00c04fc2dcd2", "1131f6ad-9c07-11d1-f79f-00c04fc2dcd2")
     | where not(IPAddress in (allowedReplicationIps))
     | project Timestamp, Source = "Directory", AccountName, IPAddress, DeviceName, DestinationDeviceName, Detail = tostring(AdditionalFields)),
    (IdentityLogonEvents
     | where Timestamp > ago(24h)
     | where AccountName in~ (replicationAccounts)
     | where not(IPAddress in (allowedReplicationIps))
     | project Timestamp, Source = "Logon", AccountName, IPAddress, DeviceName, DestinationDeviceName, Detail = strcat(Protocol, ":", ActionType))
| order by Timestamp desc
```

#### 実機での見え方

正規の DC 間複製（[画面62-35](#ch62-screen-verify-61-58)）では、`DC01` の `Security` ログに `2026/12/03 0:37:23` の `4662` が `Account Name = DC02$`、`Logon ID = 0x5C098F02`、`Object Name` はドメインのルート DN（画面では DN で表示されます）、`Access Mask = 0x100`、`Properties = {1131f6aa-9c07-11d1-f79f-00c04fc2dcd2}` として記録されます（[4.6.1節](#ch62-screen-verify-53-06-a-section)のパートナー DC 複製確認と一致します）。これに対し、非 DC 端末（`CLIENT01`）から非 DC アカウント `detect-dcsync01` で複製を要求した[画面62-36a](#ch62-screen-verify-61-27-a)と[画面62-36b](#ch62-screen-verify-61-27-b)では、`ObjectType`・`AccessMask`・`Properties` の GUID は正規複製と同一である一方、`SubjectUserName = detect-dcsync01`（末尾 `$` のない一般ユーザー名）および `SubjectLogonId = 0x505ba5ff` が記録されています[[11]](#ch62-ref-11)。なお、画面の `4662` は `DS-Replication-Get-Changes`（`1131f6aa-9c07-11d1-f79f-00c04fc2dcd2`）のみを持つアカウントの要求を記録したものです。パスワード ハッシュなどの秘密属性の複製には `DS-Replication-Get-Changes-All`（`1131f6ad-9c07-11d1-f79f-00c04fc2dcd2`）も必要になり、その場合は `Properties` に両方の GUID が並びます。

<a id="ch62-screen-verify-61-58" name="ch62-screen-verify-61-58"></a>

![画面62-35 正常なとき：DC01 のイベント 4662（正規パートナー DC02$ による複製拡張権限 1131f6aa の行使）](../images/captures/VERIFY-61-58.png)

**画面62-35**　正常なとき：DC01 のイベント 4662（正規パートナー DC02$ による複製拡張権限 1131f6aa の行使）

<a id="ch62-screen-verify-61-27-a" name="ch62-screen-verify-61-27-a"></a>

![画面62-36a 攻撃のとき：Security ログ イベント 4662（非 DC アカウントによる DS-Replication-Get-Changes 要求・General タブ）](../images/captures/VERIFY-61-27-a.png)

**画面62-36a**　攻撃のとき：Security ログ イベント 4662（非 DC アカウントによる DS-Replication-Get-Changes 要求・General タブ）

<a id="ch62-screen-verify-61-27-b" name="ch62-screen-verify-61-27-b"></a>

![画面62-36b 攻撃のとき：Security ログ イベント 4662（Details・XML View）](../images/captures/VERIFY-61-27-b.png)

**画面62-36b**　攻撃のとき：Security ログ イベント 4662（Details・XML View）

| 見る所 | 正常なとき（`DC02$` → `DC01`） | 攻撃のとき（`detect-dcsync01`） |
|---|---|---|
| `Subject` の `Account Name`（`SubjectUserName`） | `DC02$`（正規パートナー DC） | `detect-dcsync01`（DC 以外のアカウント） |
| `Object Type`／`Access Mask`／`Properties` | `domainDNS`／`0x100`／`{1131f6aa-...}` | 同じ形式（秘密属性の複製時は `1131f6ad-...` も並ぶ） |
| `SubjectLogonId` → `4624` の送信元 IP | `DC02` 自身の固定 IP（個別 `4624` は画面なし） | DC・同期サーバー一覧にない非 DC 端末の IP（`4624` と `4662` の時系列並びは[4.19節](#ch62-detect-investigation-flow)の[画面62-37b](#ch62-screen-verify-61-28-b)を参照） |

#### 手掛かりの限界

複製要求の監視では、例外アカウントの悪用と監査の前提条件が死角になり得ます。

| 場合 | なぜ同じ形になる、または見えないか | どう扱うか |
|---|---|---|
| 承認済みの同期製品（Entra Connect）、バックアップ、監視製品 | 正規の処理でも非 DC アカウントから複製 GUID の `4662` が出る。そのアカウント自体が侵害されると主体名だけでは区別できない | 主体名だけでなく、対応する `4624` の送信元 IP が承認済みサーバーの IP かを必ず突き合わせる |
| ドメイン ルートの SACL 未設定、または `Directory Service Access` 監査が無効 | `4662` が一切記録されない | 4.6.1節の手順でドメイン ルートに複製拡張権限の SACL を配置し、ネットワーク層で RPC を監視する MDI センサーを併用する |
| `4624` のログ上書き | 長時間維持されたセッションでは `SubjectLogonId` に対応する `4624` が押し出され、送信元 IP を特定できない | DC の `Security` ログ容量を確保し、WEF／SIEM へ常時転送する |
| `4662` 単体では読み取られた秘密の範囲までは分からない | 1件の `4662` に複製された個別アカウント名までは記録されない | `1131f6ad`（`Get-Changes-All`）の行使が確認された時点で `krbtgt` を含む Tier 0 侵害として扱う |

#### 防ぐ側

ドメイン ルートの複製拡張権限を DC と必要最小限の同期サーバーだけに限定する棚卸しと Entra Connect サーバーの Tier 0 保護は[第63章 2.2節](63-ad-hardening.md#ch63-reduce-privilege)および[第63章 2.7節](63-ad-hardening.md#ch63-control-plane-trust)で実施します。コントロール プレーンの管理境界と専用管理端末の構成は[第64章 1.5節](64-tier-model.md#ch64-administrative-boundaries-42f5004)および[第65章 1.2節](65-paw-build-example.md#ch65-requirements)で設計し、`DS-Replication-Get-Changes-All` の不正行使が確認された場合は[第66章 2.7節](66-post-compromise-forest-recovery.md#ch66-credential-rotation)の鍵更新とフォレスト回復手順へ移行します。

<a id="ch62-detect-investigation-flow" name="ch62-detect-investigation-flow"></a>

### 4.19 イベントログと Advanced Hunting を前後にたどる一連の調査

個別のアラートやイベントを手掛かりとして拾った後は、それらを1本の時系列として結び付け、侵入範囲と封じ込め先を確定します（収集と相関の設計は[2.3節](#ch62-detection-and-correlation)、封じ込めと回復の判断は[2.4節](#ch62-containment-recovery)）。1つのアラートは、攻撃の流れの1つの段の記録です。そのため調査は、アラートの段から流れを前後へたどる作業になります。前の段へたどるのは、その段に至った経路と起点を確かめるためです。たとえば Kerberoasting のアラート（[図62-45](#figure-62-security-attacks-defense-tier-model-34)の段2）なら、同じ送信元から直前に行われた SPN の探索（段1）を調べます。記録は `IdentityQueryEvents`・`1644`、端末側 MDE の `DeviceNetworkEvents` にあります。後の段へたどるのは、攻撃がどこまで進んだかを確かめるためです。同じ例では、要求されたサービス アカウントが普段と違う端末からサインインしていないか（段4。`4768`・`4769`・`4624` および MDE の `DeviceLogonEvents`）を探します。段3のように記録が残らない段は、前後の段の記録の時刻と送信元から、その間に起きたことを推定します。

前後へたどる調査は、クラウド側の Microsoft Defender ポータル（MDI・MDE）からオンプレミス DC のイベント ビューアーへ、順に調べる4段階の手順で行います。その手順を[図62-57](#figure-62-security-attacks-defense-tier-model-26)に示します。

<a id="figure-62-security-attacks-defense-tier-model-26" name="figure-62-security-attacks-defense-tier-model-26"></a>

![図62-57 MDI・MDE のアラートから、端末と DC の記録を同じ時刻でたどる調査手順](../images/62-security-attacks-defense-tier-model-26.png)

**図62-57**　MDI・MDE のアラートから、端末と DC の記録を同じ時刻でたどる調査手順

[図62-57](#figure-62-security-attacks-defense-tier-model-26)の調査は、クラウド側で端末と DC の全体像・時刻窓を絞り込み、最後に DC の生のイベント XML で詳細を確定する順に進みます。段階 1 の MDI・MDE アラート画面で深刻度・MITRE ATT&CK・対象アカウント・対象端末・検知時刻を特定し、段階 2 のインシデントとタイムラインで端末と ID の前後関係を同じ時刻軸に並べます。Microsoft Defender XDR では、同じ資格情報・同じ端末・近い IP アドレスに紐づく複数段階のアラート（たとえば[4.13節](#ch62-detect-kerberoasting)の[画面62-27d](#ch62-screen-verify-61-63-b)のタイムラインで示した `Possible SPN enumeration via LDAP` → `Possible Kerberoasting attack following a suspicious LDAP query` の2段階と、同じ多段階インシデント内の[画面62-27c](#ch62-screen-verify-61-63-a) `Suspected Kerberos SPN exposure`、あるいは `Suspicious addition of device on-premises` → `Suspicious resource-based constrained delegation (RBCD) attribute change` → `Shadow credentials added to account` の連鎖）が1つの多段階インシデント（Multi-stage incident）として自動的に束ねられるため、個別アラートを点で見るのではなく攻撃の流れ全体を一望できます。段階 3 の Advanced Hunting（KQL）では、「盗む・発信する」端末側の記録（MDE：`DeviceEvents`・`DeviceProcessEvents`・`DeviceNetworkEvents`・`DeviceLogonEvents`）と「再利用・変更が届く」DC 側の記録（MDI：`IdentityQueryEvents`・`IdentityLogonEvents`・`IdentityDirectoryEvents`）を同じアカウント・送信元 IP・時刻範囲（UTC とローカル時刻の基準をそろえて比較）で結び付けます。その確定した時刻範囲と対象 DN を引き継いで段階 4 のオンプレミス DC イベント ビューアー（XPath 1.0）へ移り、イベント XML の詳細フィールド（GUID・暗号種別・`AccessMask`）を確かめてから封じ込めへつなぎます。

クラウド側の段階 3（Advanced Hunting）では、まず `AlertInfo` と `AlertEvidence` を `AlertId` で結合して Defender XDR・MDI・MDE すべてのアラートから対象アカウント・対象端末・送信元 IP・時刻範囲を取り出し、次に DC 側の `Identity*Events`（3テーブル）と端末側の `Device*Events`（4テーブル）を1本の UTC 時系列へ統合します（`ServiceSource` 等の文字列値は環境のテーブル スキーマの参照で確認し、大文字・小文字を区別しない `in~` で照合します）[[68]](#ch62-ref-68)[[87]](#ch62-ref-87)[[88]](#ch62-ref-88)[[91]](#ch62-ref-91)。

```kql
// 段階 3a：AlertInfo と AlertEvidence を結合し、Defender XDR・MDI・MDE のアラートから調査対象のアカウント・端末・IP・時刻範囲を取り出す
AlertInfo
| where Timestamp > ago(7d)
| where ServiceSource in~ ("Microsoft Defender XDR", "Microsoft Defender for Identity", "Microsoft Defender for Endpoint")
| join kind=inner (AlertEvidence | where Timestamp > ago(7d)) on AlertId
| project AlertTime = Timestamp, ServiceSource, Severity, Title, EntityType, AccountName, DeviceName, RemoteIP, EvidenceRole
| order by AlertTime desc
```

```kql
// 段階 3b：確定した対象アカウント・送信元 IP・端末について、DC 側（Identity*Events）と端末側（Device*Events）を同じ UTC 時刻窓で統合する
let windowStart   = datetime(2026-12-01T06:00:00Z);
let windowEnd     = datetime(2026-12-01T07:30:00Z);
let targetIp      = "192.0.2.190";
let targetAccount = "<調査対象アカウント名>";
let targetDevice  = "client01.ad.example.com";
union
    (IdentityQueryEvents     | where Timestamp between (windowStart .. windowEnd) | where IPAddress == targetIp or AccountName =~ targetAccount | project Timestamp, Source = "MDI-Query",     Device = DeviceName, Actor = AccountName, Action = strcat(Protocol, ":", QueryType), Target = QueryTarget, Detail = Query),
    (IdentityLogonEvents     | where Timestamp between (windowStart .. windowEnd) | where IPAddress == targetIp or AccountName =~ targetAccount | project Timestamp, Source = "MDI-Logon",     Device = DeviceName, Actor = AccountName, Action = strcat(Protocol, ":", ActionType), Target = DestinationDeviceName, Detail = tostring(AdditionalFields)),
    (IdentityDirectoryEvents | where Timestamp between (windowStart .. windowEnd) | where AccountName =~ targetAccount | project Timestamp, Source = "MDI-Directory", Device = DeviceName, Actor = AccountName, Action = ActionType, Target = coalesce(TargetAccountDisplayName, TargetDeviceName), Detail = tostring(AdditionalFields)),
    (DeviceEvents            | where Timestamp between (windowStart .. windowEnd) | where DeviceName =~ targetDevice and ActionType startswith "Asr" | project Timestamp, Source = "MDE-Event",     Device = DeviceName, Actor = InitiatingProcessAccountName, Action = ActionType, Target = FileName, Detail = InitiatingProcessCommandLine),
    (DeviceProcessEvents     | where Timestamp between (windowStart .. windowEnd) | where DeviceName =~ targetDevice and AccountName =~ targetAccount | project Timestamp, Source = "MDE-Process",   Device = DeviceName, Actor = AccountName, Action = ActionType, Target = FileName, Detail = ProcessCommandLine),
    (DeviceNetworkEvents     | where Timestamp between (windowStart .. windowEnd) | where DeviceName =~ targetDevice and RemotePort in (88, 135, 389, 445, 636, 9389) | project Timestamp, Source = "MDE-Network",   Device = DeviceName, Actor = InitiatingProcessAccountName, Action = strcat(Protocol, ":", RemotePort), Target = RemoteIP, Detail = InitiatingProcessFileName),
    (DeviceLogonEvents       | where Timestamp between (windowStart .. windowEnd) | where RemoteIP == targetIp or AccountName =~ targetAccount | project Timestamp, Source = "MDE-Logon",     Device = DeviceName, Actor = AccountName, Action = strcat(Protocol, ":", LogonType, ":", ActionType), Target = RemoteIP, Detail = tostring(AdditionalFields))
| order by Timestamp asc
```

段階 4 では、Advanced Hunting で確定した UTC 時刻窓（ここでは `2026-12-01T06:10:00.000Z`〜`2026-12-01T07:25:00.000Z`）を使い、オンプレミス DC のイベント ビューアーで `Filter Current Log` → `XML` タブの `Edit query manually`（クエリを手動で編集）を有効にして、複数イベント ID を1本の XPath 1.0 クエリで時系列表示します[[70]](#ch62-ref-70)。

```xml
<!-- 段階 4：確定した UTC 時刻窓で一連の検知イベントを時系列表示する XPath 1.0 クエリ -->
<QueryList>
  <Query Id="0" Path="Security">
    <Select Path="Security">*[System[(EventID=4662 or EventID=5136 or EventID=4769 or EventID=4624 or EventID=4625 or EventID=4771) and TimeCreated[@SystemTime&gt;='2026-12-01T06:10:00.000Z' and @SystemTime&lt;='2026-12-01T07:25:00.000Z']]]</Select>
  </Query>
</QueryList>
```

<a id="ch62-screen-verify-61-28-a" name="ch62-screen-verify-61-28-a"></a>

![画面62-37a イベントビューアー Filter Current Log（XML タブ・時系列調査クエリ入力）](../images/captures/VERIFY-61-28-a.png)

**画面62-37a**　イベントビューアー Filter Current Log（XML タブ・時系列調査クエリ入力）

<a id="ch62-screen-verify-61-28-b" name="ch62-screen-verify-61-28-b"></a>

![画面62-37b Security ログ 時系列相関結果（認証失敗・属性変更・TGS 要求・複製要求の一覧）](../images/captures/VERIFY-61-28-b.png)

**画面62-37b**　Security ログ 時系列相関結果（認証失敗・属性変更・TGS 要求・複製要求の一覧）

[画面62-37a](#ch62-screen-verify-61-28-a)で手動 XML クエリを適用すると、[画面62-37b](#ch62-screen-verify-61-28-b)のように `4625`・`4771`（パスワード スプレー試行）、`4624`（ネットワーク ログオンと `LogonId` 相関）、`5136`（RBCD および `msDS-KeyCredentialLink` 書き換え）、`4769`（RC4 の TGS 要求）、`4662`（非 DC からの複製要求）が1つの一覧に時系列で並びます。この一覧では、パスワード スプレー（[図62-38](#figure-62-security-attacks-defense-tier-model-32)の段2）、属性の書き換え（[図62-49](#figure-62-security-attacks-defense-tier-model-35)・[図62-53](#figure-62-security-attacks-defense-tier-model-37)の段2）、TGS の要求（[図62-45](#figure-62-security-attacks-defense-tier-model-34)の段2）、複製の要求（[図62-55](#figure-62-security-attacks-defense-tier-model-38)の段2）の記録が、時刻の順に読めます。MDI・MDE の証拠と、対応するオンプレミス DC のログ、初動封じ込めの判断基準は、次の表のとおりです。

| MDI・MDE の証拠・テーブル | 記録する段 | 対応する DC・ホストのログとイベント ID | 主な相関キー | 確認後の初動封じ込め |
| --- | --- | --- | --- | --- |
| MDE：`DeviceEvents`（`AsrLsassCredentialTheft*` 等）・`DeviceProcessEvents`・行動ブロック | 端末内の権限昇格・資格情報窃取（[図62-41](#figure-62-security-attacks-defense-tier-model-39)・[図62-43](#figure-62-security-attacks-defense-tier-model-40)の段1・2、[図62-47](#figure-62-security-attacks-defense-tier-model-41)の段1） | 端末の `Security` `4672`・`4688` | `Timestamp`・`DeviceName`・`InitiatingProcessAccountName`・`ProcessId` | 端末のネットワーク隔離、同一端末にサインインしていた全アカウントの資格情報リセット |
| MDE：`DeviceNetworkEvents`・`DeviceLogonEvents`（`TokenHasDomainAdminSid` 等） | 発信プロセスと接続先サーバーのログオン（各流れ図の端末側・接続先） | 接続先サーバー `Security` `4624`・`4625`、DC `4768`・`4769` | `Timestamp`・`RemoteIP`・`RemotePort`・`AccountName`・`LogonId` | 発信元プロセスの停止と接続先サーバーのセッション調査・隔離 |
| MDI：`IdentityQueryEvents`（SPN・ハニートークン探索） | [図62-38](#figure-62-security-attacks-defense-tier-model-32)・[図62-45](#figure-62-security-attacks-defense-tier-model-34)の段1 | `Directory Service` `1644` / `Security` `4662` | `TimeCreated`・送信元 IP・`User` | 送信元端末のネットワーク隔離と実行ユーザーのセッション確認 |
| MDI：`IdentityLogonEvents`（認証失敗急増・NTLM・TGS・チケット再利用） | [図62-38](#figure-62-security-attacks-defense-tier-model-32)の段2・3、[図62-41](#figure-62-security-attacks-defense-tier-model-39)・[図62-43](#figure-62-security-attacks-defense-tier-model-40)の段3、[図62-45](#figure-62-security-attacks-defense-tier-model-34)の段2・4、[図62-47](#figure-62-security-attacks-defense-tier-model-41)の段3、[図62-51](#figure-62-security-attacks-defense-tier-model-36)のリレーの段2 | `Security` `4625`・`4771`・`4776`・`4624`（Type 3 / 9）・`4768`・`4769`、`NTLM/Operational` `8001`・`8004` | `TimeCreated`・`IpAddress`・`TargetUserName`・`LogonGuid` | 侵害アカウントのパスワードを変更し、サービス アカウントを AES へ移行する。偽造 TGT を確認したときは、`krbtgt` の2回更新を判断する |
| MDI：`IdentityDirectoryEvents`（特権グループ・RBCD・鍵登録） | [3.4.1節](#ch62-delegation-and-policy-38f3c5f)の段2、[図62-49](#figure-62-security-attacks-defense-tier-model-35)の段2、[図62-53](#figure-62-security-attacks-defense-tier-model-37)の段2・3 | `Security` `4728`・`4732`・`4756`・`5136`・`4768` | `ObjectDN`・`SubjectLogonId` → `4624` の `TargetLogonId` | 不正追加されたメンバー・RBCD 値・`msDS-KeyCredentialLink` 値の削除と権限の見直し |
| MDI：DCSync アラート（`xdr_DcSyncAttackDetected` / `2006`） | [図62-55](#figure-62-security-attacks-defense-tier-model-38)の段2 | `Security` `4662`（`1131f6aa` / `1131f6ad`） | `SubjectUserName`・`SubjectLogonId` → `4624` の `TargetLogonId` | 複製 ACE の即時剥奪に加え、`Get-Changes-All` 行使時は Tier 0 侵害として[第66章](66-post-compromise-forest-recovery.md#ch66-overview)のフォレスト回復判断へ移行 |

<a id="ch62-summary" name="ch62-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 攻撃を段に分けて読むと、防御と調査で何が分かるか | 段ごとに、その段を断つか難しくする設定と、記録が残る場所（DC のイベント、MDI のアラート）が分かり、記録が残らない段（Kerberoasting のチケットの解読、DCSync で取り出した秘密の加工など）も分かります。設定は有効に働く段に置き、検知は記録が残る段で行い、アラートを受けたらその段から前と後ろの段の記録をたどります。 | [2.2.3節](#ch62-control-plane-scope-3ea84d7)、[第3部](#ch62-details)、[4.9節](#ch62-detect-recon)〜[4.19節](#ch62-detect-investigation-flow) |
| 管理者グループの一覧を点検するだけでは、コントロール プレーンへ至る攻撃経路を把握できないのはなぜか | DC の仮想化基盤・バックアップ・AD CS・同期サーバーもコントロール プレーンの一部であり、入れ子のグループ、ACL、GPO、セッション露出が連鎖する経路は BloodHound や PingCastle などの評価ツールで可視化して初めて全体を追えるためです。 | [2.2節](#ch62-control-plane-scope)、[2.5節](#ch62-assessment-tools) |
| ドメイン ルートで `4662` を、OU で `5136` を記録するために共通して必要な2つの条件は何か | DC の監査ポリシー（`Directory Service Access` または `Directory Service Changes`）を有効にすることと、対象オブジェクトの SACL に該当する操作と主体の監査エントリを置くことです。 | [2.3.4節](#ch62-detection-and-correlation-ee228a9)、[4.5.2節](#ch62-screen-verify-53-08-a-section)、[4.6.1節](#ch62-screen-verify-53-06-a-section) |
| イベント `4769` の `Available Keys` に RC4 が表示されているとき、そのセッションで RC4 が使われたと判断できるか | 判断できません。`Available Keys` はアカウントが AD に保持する鍵の種類を示すだけであり、実際の暗号は `TicketEncryptionType` と `Session Encryption Type` で確かめます。 | [3.2.2節](#ch62-kerberos-protection-b72ce35)、[4.3.1節](#ch62-screen-verify-53-03-a-section) |
| EFSRPC や Print Spooler を使う強制認証と NTLM リレーによる ESC8（AD CS Web 登録悪用）を防ぐには何が必要か | DC と管理サーバーで Print Spooler を無効化したうえで、AD CS の CA Web Enrollment と CES で、EPA を `Required` に設定し（CES は `web.config` に `policyEnforcement="Always"`）、`Require SSL` を有効にします。可能なら、NTLM 認証自体も制限します。 | [3.3節](#ch62-ntlm-protection)、[4.4節](#ch62-observe-ntlm-protection)、[4.6.2節](#ch62-observe-ca-audit-4886-4887) |
| DCSync や強い証明書マッピング、ハイブリッド越境に対して、管理者パスワード変更だけでは回復が完了しないのはなぜか | ACL による複製権、発行済みの証明書、Shadow Credentials の公開鍵、同期・フェデレーション経路などの永続化が残っていれば、パスワード変更後も再度コントロール プレーンへ侵入できるためです。 | [3.4節](#ch62-delegation-and-policy)〜[3.6節](#ch62-hybrid-identity-protection)、[4.5節](#ch62-observe-detection-and-correlation)〜[4.7節](#ch62-observe-keycredentiallink-acl) |
| Golden Ticket への対処として書き込み可能な DC の `krbtgt` パスワードを、ユーザー チケットとサービス チケットの最長有効期間のうち長いほう（既定はどちらも10時間）を超える間隔をあけて2回リセットするのはなぜか | `krbtgt` はパスワード履歴を2世代保持するため古い鍵を消すのに2回の変更が必要であり、連続実行すると既存の有効な TGT（既定最長10時間）まで即座に失効して広範な認証障害を起こすためです。 | [3.2.3節](#ch62-kerberos-protection-47e5cfe)、[4.3.2節](#ch62-screen-verify-53-04-a-section) |
| イベント `4662` や `5136` に送信元 IP アドレスが載らないとき、オンプレミス DC のログだけで送信元端末を特定するにはどうするか | `4662`・`5136` の `SubjectLogonId` を相関キーにし、同一 DC の Security ログから同じ値を `TargetLogonId` に持つ直前の `4624` を検索して `IpAddress` と `WorkstationName` を取得します。 | [4.15節](#ch62-detect-priv-rbcd)、[4.18節](#ch62-detect-dcsync)、[4.19節](#ch62-detect-investigation-flow) |
| Microsoft Defender for Identity の導入直後に発火しないアラートと即座に発火するアラートの違いは何か | Classic 形式の記載では、Honeytoken 照会（`2429`）・Pass-the-Ticket（`2018`）・Kerberoasting 向けの SPN 露出（`2410`）・Golden Ticket の `2022`・`2027`・`2032`・`2013`・RBCD 書き換え（`2423`）・強制認証（`2426`）・Shadow Credentials（`2431`）・DCSync（`2006`）に学習期間がありません。学習期間があるのは、Golden Ticket の暗号ダウングレード `2009`（5日）、DNS 偵察 `2007`（8日）、行動ベースの総当たり `2023`（1週間）、LDAP 列挙 `2038`（15日）、SAMR 列挙 `2021` と機密グループ追加 `2024`（4週間）、over-pass-the-hash `2008`（1か月）です。学習期間があるアラートは、DC 監査ログや Advanced Hunting と併用します。XDR 形式のアラートの学習期間は、公開資料に記載がありません。 | [4.8節](#ch62-detect-prep)〜[4.18節](#ch62-detect-dcsync) |
| 1件のイベントだけでは攻撃を見分けられないのはなぜか、また DC（MDI）と端末（MDE）をどう組み合わせて限界を補うか | 攻撃の多くは正規の AD 機能を使うため単一イベントでは正常利用と区別できず、「あるはずの記録がない」「出どころが合わない」「量と広がりが違う」「主体と操作が合わない」の4分類で複数ホストの記録を突き合わせる必要があります。「盗む・発信する」端末側の起点は MDE（`Device*Events`・LSASS 行動ブロック）、「再利用・変更が届く」DC 側はイベント ログと MDI（`Identity*Events`）で捉えて同じ時刻で結び、どの手掛かりにも正規の例外（委任・信頼越え・管理製品等）と死角がある前提で複数層を重ねます。 | [2.3節](#ch62-detection-and-correlation)、[4.8節](#ch62-detect-prep)〜[4.19節](#ch62-detect-investigation-flow) |

関係する章は次のとおりです。LDAP の署名・TLS・CBT は[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)、仮想化 DC の復元保護と管理境界は[第26章 2.6節](26-virtualized-domain-controllers.md#ch26-protection-limits)、オブジェクトとフォレストの回復は[第27章 2.1節](27-recovery-recycle-bin.md#ch27-recovery-selection)で扱っています。信頼を越える認証・認可境界は[第29章 2.3節](29-trusts.md#ch29-tdo-and-trust-keys)、Kerberos の鍵・チケット・委任は[第31章 3.6節](31-kerberos.md#ch31-delegation)、NTLM と EPA の仕組みは[第32章 3.3節](32-ntlm-authentication.md#ch32-relay-epa)、gMSA・dMSA の仕組みは[第35章 2.5節](35-managed-service-accounts.md#ch35-dmsa-host-identity)が該当します。ACL と継承は[第38章 2.4節](38-security-descriptors-acls.md#ch38-ace-evaluation)、GPO 適用の条件は[第42章 2.2節](42-core-group-policy.md#ch42-gpo-selection)、AD CS とテンプレートは[第57章 2.2節](57-certificate-services.md#ch57-certificate-templates)、強い証明書マッピングは[第58章 2.2節](58-certificate-account-mapping.md#ch58-candidate-binding)の内容です。特権保護のコンポーネントは[第60章](60-privileged-access.md#ch60-overview)、Windows LAPS は[第61章](61-windows-laps.md#ch61-overview)、AD Tier モデルの設計と導入は[第64章](64-tier-model.md#ch64-overview)、侵害からのフォレスト回復は[第66章](66-post-compromise-forest-recovery.md#ch66-overview)、症状別の切り分けは[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)、監査ログの体系は[第67章](67-security-audit-logs.md#ch67-overview)にあります。

[第63章「Active Directory のハーデニング」](63-ad-hardening.md#ch63-overview)では、既定のまま残る互換性設定と蓄積した特権を6つの層で強化する項目と、セキュリティ ベースラインの段階的な導入手順を説明します。

<a id="ch62-references" name="ch62-references"></a>

## 参考資料

- [1] <a id="ch62-ref-1" name="ch62-ref-1"></a>CISA／国際パートナー、Detecting and Mitigating Active Directory Compromises。https://www.cisa.gov/resources-tools/resources/detecting-and-mitigating-active-directory-compromises
- [2] <a id="ch62-ref-2" name="ch62-ref-2"></a>Microsoft Threat Intelligence、Storm-0501: Ransomware attacks expanding to hybrid cloud environments（2024-09-26、2025-08-27更新）。https://www.microsoft.com/en-us/security/blog/2024/09/26/storm-0501-ransomware-attacks-expanding-to-hybrid-cloud-environments/
- [3] <a id="ch62-ref-3" name="ch62-ref-3"></a>Microsoft Threat Intelligence、Storm-0501’s evolving techniques lead to cloud-based ransomware（2025-08-27）。https://www.microsoft.com/en-us/security/blog/2025/08/27/storm-0501s-evolving-techniques-lead-to-cloud-based-ransomware/
- [4] <a id="ch62-ref-4" name="ch62-ref-4"></a>Microsoft Learn、AD DS Tier Model for Privileged Access Security in Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/tier-model
- [5] <a id="ch62-ref-5" name="ch62-ref-5"></a>Microsoft、Why are privileged access devices important。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-devices
- [6] <a id="ch62-ref-6" name="ch62-ref-6"></a>Microsoft、Defender for Identity overview。https://learn.microsoft.com/defender-for-identity/what-is
- [7] <a id="ch62-ref-7" name="ch62-ref-7"></a>Microsoft、Defender for Identity alerts in Microsoft Defender format。https://learn.microsoft.com/defender-for-identity/alerts-xdr
- [8] <a id="ch62-ref-8" name="ch62-ref-8"></a>Microsoft、Configure Windows event auditing。https://learn.microsoft.com/defender-for-identity/deploy/configure-windows-event-collection
- [9] <a id="ch62-ref-9" name="ch62-ref-9"></a>Microsoft、Defender for Identity deployment overview。https://learn.microsoft.com/defender-for-identity/deploy/deploy-defender-identity
- [10] <a id="ch62-ref-10" name="ch62-ref-10"></a>Microsoft、4769: A Kerberos service ticket was requested。https://learn.microsoft.com/windows/security/threat-protection/auditing/event-4769
- [11] <a id="ch62-ref-11" name="ch62-ref-11"></a>Microsoft、4662: An operation was performed on an object。https://learn.microsoft.com/windows/security/threat-protection/auditing/event-4662
- [12] <a id="ch62-ref-12" name="ch62-ref-12"></a>Microsoft、5136: A directory service object was modified。https://learn.microsoft.com/windows/security/threat-protection/auditing/event-5136
- [13] <a id="ch62-ref-13" name="ch62-ref-13"></a>Microsoft、Detect and remediate RC4 usage in Kerberos。https://learn.microsoft.com/windows-server/security/kerberos/detect-remediate-rc4-kerberos
- [14] <a id="ch62-ref-14" name="ch62-ref-14"></a>Microsoft、KB5073381: How to manage Kerberos KDC usage of RC4 for service account ticket issuance changes related to CVE-2026-20833。https://support.microsoft.com/help/5073381
- [15] <a id="ch62-ref-15" name="ch62-ref-15"></a>Microsoft、LDAP signing overview for AD DS。https://learn.microsoft.com/windows-server/identity/ad-ds/ldap-signing
- [16] <a id="ch62-ref-16" name="ch62-ref-16"></a>Microsoft、LDAP channel binding overview for AD DS。https://learn.microsoft.com/windows-server/identity/ad-ds/ldap-channel-binding
- [17] <a id="ch62-ref-17" name="ch62-ref-17"></a>Microsoft、What is Server Message Block signing。https://learn.microsoft.com/windows-server/storage/file-server/smb-signing-overview
- [18] <a id="ch62-ref-18" name="ch62-ref-18"></a>Microsoft、Control SMB signing behavior。https://learn.microsoft.com/windows-server/storage/file-server/smb-signing
- [19] <a id="ch62-ref-19" name="ch62-ref-19"></a>Microsoft、Security assessment: Certificates。https://learn.microsoft.com/defender-for-identity/security-posture-assessments/certificates
- [20] <a id="ch62-ref-20" name="ch62-ref-20"></a>Microsoft、KB5014754: Certificate-based authentication changes on Windows domain controllers。https://support.microsoft.com/help/5014754
- [21] <a id="ch62-ref-21" name="ch62-ref-21"></a>MITRE ATT&CK、T1649: Steal or Forge Authentication Certificates。https://attack.mitre.org/techniques/T1649/
- [22] <a id="ch62-ref-22" name="ch62-ref-22"></a>MITRE ATT&CK、T1003.006: DCSync。https://attack.mitre.org/techniques/T1003/006/
- [23] <a id="ch62-ref-23" name="ch62-ref-23"></a>MITRE ATT&CK、T1558.003: Kerberoasting。https://attack.mitre.org/techniques/T1558/003/
- [24] <a id="ch62-ref-24" name="ch62-ref-24"></a>MITRE ATT&CK、T1558.004: AS-REP Roasting。https://attack.mitre.org/techniques/T1558/004/
- [25] <a id="ch62-ref-25" name="ch62-ref-25"></a>MITRE ATT&CK、T1550.002: Pass the Hash。https://attack.mitre.org/techniques/T1550/002/
- [26] <a id="ch62-ref-26" name="ch62-ref-26"></a>Microsoft、Active Directory Forest Recovery: Devise an AD forest recovery plan。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/ad-forest-recovery-guide
- [27] <a id="ch62-ref-27" name="ch62-ref-27"></a>Microsoft、Active Directory Forest Recovery: Reset the krbtgt password。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-reset-the-krbtgt-password
- [28] <a id="ch62-ref-28" name="ch62-ref-28"></a>Microsoft、Security baselines。https://learn.microsoft.com/windows/security/operating-system-security/device-management/windows-security-configuration-framework/windows-security-baselines
- [29] <a id="ch62-ref-29" name="ch62-ref-29"></a>Microsoft、Securing domain controllers against attack。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/securing-domain-controllers-against-attack
- [30] <a id="ch62-ref-30" name="ch62-ref-30"></a>Microsoft、Use Windows Event Forwarding to help with intrusion detection。https://learn.microsoft.com/windows/security/operating-system-security/device-management/use-windows-event-forwarding-to-assist-in-intrusion-detection
- [31] <a id="ch62-ref-31" name="ch62-ref-31"></a>Microsoft、Monitoring Active Directory for Signs of Compromise。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/monitoring-active-directory-for-signs-of-compromise
- [32] <a id="ch62-ref-32" name="ch62-ref-32"></a>Microsoft、What is Windows LAPS?。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-overview
- [33] <a id="ch62-ref-33" name="ch62-ref-33"></a>Microsoft、Service accounts（gMSAのパスワード管理と複数ホストの利用）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-service-accounts
- [34] <a id="ch62-ref-34" name="ch62-ref-34"></a>Microsoft、Guidance about how to configure protected accounts（Protected Usersの対象と制約）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/how-to-configure-protected-accounts
- [35] <a id="ch62-ref-35" name="ch62-ref-35"></a>Microsoft、MS-PKCA 3.1.5.2.1.4 Key Trust。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/43cc84aa-4575-4452-bfd5-9758994b8f6f
- [36] <a id="ch62-ref-36" name="ch62-ref-36"></a>Microsoft、4624: An account was successfully logged on。https://learn.microsoft.com/en-us/windows/security/threat-protection/auditing/event-4624
- [37] <a id="ch62-ref-37" name="ch62-ref-37"></a>Microsoft、4776: The computer attempted to validate the credentials for an account。https://learn.microsoft.com/en-us/windows/security/threat-protection/auditing/event-4776
- [38] <a id="ch62-ref-38" name="ch62-ref-38"></a>Microsoft、Hybrid key trust deployment guide（KDC証明書の信頼）。https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/deploy/hybrid-key-trust-pki
- [39] <a id="ch62-ref-39" name="ch62-ref-39"></a>Microsoft、Protected Users security group。https://learn.microsoft.com/en-us/windows-server/security/credentials-protection-and-management/protected-users-security-group
- [40] <a id="ch62-ref-40" name="ch62-ref-40"></a>Microsoft、Kerberos clients allow IPv4 and IPv6 address hostnames in Service Principal Names (SPNs)。https://learn.microsoft.com/en-us/windows-server/security/kerberos/configuring-kerberos-over-ip
- [41] <a id="ch62-ref-41" name="ch62-ref-41"></a>Microsoft、Authentication Policies and Authentication Policy Silos。https://learn.microsoft.com/en-us/windows-server/security/credentials-protection-and-management/authentication-policies-and-authentication-policy-silos
- [42] <a id="ch62-ref-42" name="ch62-ref-42"></a>Microsoft、Active Directory accounts（KRBTGT account）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-default-user-accounts
- [43] <a id="ch62-ref-43" name="ch62-ref-43"></a>Microsoft、Deploy the Microsoft Defender for Identity sensor v3.x。https://learn.microsoft.com/defender-for-identity/deploy/deploy-sensor-v3
- [44] <a id="ch62-ref-44" name="ch62-ref-44"></a>Microsoft Security Response Center、CVE-2025-53779: Windows Kerberos Elevation of Privilege Vulnerability（2025-08-12）。https://msrc.microsoft.com/update-guide/vulnerability/CVE-2025-53779
- [45] <a id="ch62-ref-45" name="ch62-ref-45"></a>Akamai（Yuval Gordon）、BadSuccessor: Abusing dMSA to Escalate Privileges in Active Directory（2025-05-21）。https://www.akamai.com/blog/security-research/abusing-dmsa-for-privilege-escalation-in-active-directory
- [46] <a id="ch62-ref-46" name="ch62-ref-46"></a>Akamai（Yuval Gordon）、BadSuccessor Is Dead, Long Live BadSuccessor (?)（2025-08-27）。https://www.akamai.com/blog/security-research/badsuccessor-is-dead-analyzing-badsuccessor-patch
- [47] <a id="ch62-ref-47" name="ch62-ref-47"></a>Microsoft、Windows Extended Protection <extendedProtection>（IIS）。https://learn.microsoft.com/iis/configuration/system.webserver/security/authentication/windowsauthentication/extendedprotection/
- [48] <a id="ch62-ref-48" name="ch62-ref-48"></a>Microsoft、What's new in Microsoft Defender for Identity（2026年10月：Defender for Endpointを使わないセンサーv3.xの有効化の一般提供、2026年11月：政府機関向けのクラウドでの対応）。https://learn.microsoft.com/defender-for-identity/whats-new
- [49] <a id="ch62-ref-49" name="ch62-ref-49"></a>Microsoft、Download and install a Microsoft Defender for Identity sensor v2.x（2026年10月以降に作成したワークスペースでのv2.xの導入の制限）。https://learn.microsoft.com/defender-for-identity/deploy/install-sensor
- [50] <a id="ch62-ref-50" name="ch62-ref-50"></a>Microsoft Support: Netlogon secure channel changes for CVE-2020-1472。https://support.microsoft.com/en-us/servicing/os/windows-server/2020/10/how-to-manage-the-changes-in-netlogon-secure-channel-connections-associated-with-cve-2020-1472
- [51] <a id="ch62-ref-51" name="ch62-ref-51"></a>KB5021130: Netlogon RPC sealing。https://support.microsoft.com/en-us/servicing/os/windows/2022/10/kb5021130-how-to-manage-the-netlogon-protocol-changes-related-to-cve-2022-38023
- [52] <a id="ch62-ref-52" name="ch62-ref-52"></a>KB5008102: Active Directory Security Accounts Manager hardening changes。https://support.microsoft.com/en-us/servicing/os/windows-server/2021/11/kb5008102-active-directory-security-accounts-manager-hardening-changes-cve-2021-42278
- [53] <a id="ch62-ref-53" name="ch62-ref-53"></a>KB5008380: Authentication updates。https://support.microsoft.com/en-us/servicing/os/windows-server/2021/11/kb5008380-authentication-updates-cve-2021-42287
- [54] <a id="ch62-ref-54" name="ch62-ref-54"></a>KB5020805: Kerberos PAC の署名。https://support.microsoft.com/en-us/servicing/os/windows-server/2022/10/kb5020805-how-to-manage-kerberos-protocol-changes-related-to-cve-2022-37967
- [55] <a id="ch62-ref-55" name="ch62-ref-55"></a>Microsoft、Command line process auditing（Audit Process Creation とイベント 4688）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/component-updates/command-line-process-auditing
- [56] <a id="ch62-ref-56" name="ch62-ref-56"></a>Microsoft、Planning Regional Domain Controller Placement（物理保護できない拠点での RODC 配置）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/planning-regional-domain-controller-placement
- [57] <a id="ch62-ref-57" name="ch62-ref-57"></a>Microsoft、Domain-wide updates（domainprep 操作 81・82〜86 による既定 ACE）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/domain-wide-updates
- [58] <a id="ch62-ref-58" name="ch62-ref-58"></a>SpecterOps、Introduction to BloodHound（BloodHound CE／Enterprise、グラフ理論による攻撃経路の可視化）。https://bloodhound.specterops.io/get-started/introduction
- [59] <a id="ch62-ref-59" name="ch62-ref-59"></a>Microsoft Support、KB5005413: Mitigating NTLM Relay Attacks on Active Directory Certificate Services (AD CS)（EFSRPC による強制認証、CA Web Enrollment・CES の EPA と Require SSL、NTLM 制限）。https://support.microsoft.com/en-us/topic/kb5005413-mitigating-ntlm-relay-attacks-on-active-directory-certificate-services-ad-cs-3612b773-4043-4aa9-b23d-b87910cd3429
- [60] <a id="ch62-ref-60" name="ch62-ref-60"></a>Microsoft、Identity infrastructure security posture assessments（Disable Print spooler service on domain controllers）。https://learn.microsoft.com/en-us/defender-for-identity/security-posture-assessments/identity-infrastructure
- [61] <a id="ch62-ref-61" name="ch62-ref-61"></a>SpecterOps、SharpHound Community Edition（収集項目、Session Loop、AV 検知と取り扱い）。https://bloodhound.specterops.io/collect-data/ce-collection/sharphound
- [62] <a id="ch62-ref-62" name="ch62-ref-62"></a>Netwrix、PingCastle（AD リスク評価、統合リスク指標、Active Directory Map）。https://www.pingcastle.com/
- [63] <a id="ch62-ref-63" name="ch62-ref-63"></a>Netwrix、PingCastle GitHub Repository（80% の重要課題を 20% の時間で評価する設計）。https://github.com/netwrix/pingcastle
- [64] <a id="ch62-ref-64" name="ch62-ref-64"></a>Netwrix、PingCastle Methodology（CMMI に着想を得た成熟度レベル 1〜5、定期点検、評価ツールの境界）。https://www.pingcastle.com/methodology/
- [65] <a id="ch62-ref-65" name="ch62-ref-65"></a>Microsoft、How to configure Active Directory and LDS diagnostic event logging（Field Engineering とイベント 1644）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/configure-ad-and-lds-event-logging
- [66] <a id="ch62-ref-66" name="ch62-ref-66"></a>Microsoft、4625: An account failed to log on。https://learn.microsoft.com/en-us/windows/security/threat-protection/auditing/event-4625
- [67] <a id="ch62-ref-67" name="ch62-ref-67"></a>Microsoft、4771: Kerberos pre-authentication failed。https://learn.microsoft.com/en-us/windows/security/threat-protection/auditing/event-4771
- [68] <a id="ch62-ref-68" name="ch62-ref-68"></a>Microsoft、Advanced hunting schema: IdentityLogonEvents / IdentityQueryEvents / IdentityDirectoryEvents。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-identitylogonevents-table
- [69] <a id="ch62-ref-69" name="ch62-ref-69"></a>Microsoft、Best practices before offensive security testing for Microsoft Defender for Identity（アラート学習期間・テスト前提）。https://learn.microsoft.com/en-us/defender-for-identity/security-testing-best-practices
- [70] <a id="ch62-ref-70" name="ch62-ref-70"></a>Microsoft、Consuming Events（Windows イベント ログにおける XPath 1.0 の制限）。https://learn.microsoft.com/en-us/windows/win32/wes/consuming-events
- [71] <a id="ch62-ref-71" name="ch62-ref-71"></a>Lockheed Martin、The Cyber Kill Chain®。https://www.lockheedmartin.com/en-us/capabilities/cyber/cyber-kill-chain.html
- [72] <a id="ch62-ref-72" name="ch62-ref-72"></a>MITRE ATT&CK、Enterprise Tactics (v20.1)。https://attack.mitre.org/tactics/enterprise/
- [73] <a id="ch62-ref-73" name="ch62-ref-73"></a>MITRE ATT&CK、Enterprise Techniques（T1087.002・T1110.003・T1550.003・T1558.001・T1558.002・T1187・T1557.001・T1098・T1484・T1207・T1556.007・T1078.004 など）。https://attack.mitre.org/techniques/enterprise/
- [74] <a id="ch62-ref-74" name="ch62-ref-74"></a>Microsoft Open Specifications Blog、Encryption Type Selection in Kerberos Exchanges。https://learn.microsoft.com/en-us/archive/blogs/openspecification/encryption-type-selection-in-kerberos-exchanges
- [75] <a id="ch62-ref-75" name="ch62-ref-75"></a>IETF、RFC 4757: The RC4-HMAC Kerberos Encryption Types Used by Microsoft Windows。https://www.rfc-editor.org/rfc/rfc4757.html
- [76] <a id="ch62-ref-76" name="ch62-ref-76"></a>IETF、RFC 3962: Advanced Encryption Standard (AES) Encryption for Kerberos 5。https://www.rfc-editor.org/rfc/rfc3962.html
- [77] <a id="ch62-ref-77" name="ch62-ref-77"></a>Microsoft、MS-KILE 3.1.1.2 Cryptographic Material。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-kile/7a7b081d-c0c6-46f4-acbf-a439664270b8
- [78] <a id="ch62-ref-78" name="ch62-ref-78"></a>Microsoft、Passwords technical overview。https://learn.microsoft.com/en-us/windows-server/security/kerberos/passwords-technical-overview
- [79] <a id="ch62-ref-79" name="ch62-ref-79"></a>Microsoft、4768(S, F): A Kerberos authentication ticket (TGT) was requested。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4768
- [80] <a id="ch62-ref-80" name="ch62-ref-80"></a>Microsoft、Appendix L: Events to Monitor。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/appendix-l--events-to-monitor
- [81] <a id="ch62-ref-81" name="ch62-ref-81"></a>Microsoft、Defender for Identity alerts in classic format。https://learn.microsoft.com/en-us/defender-for-identity/alerts-mdi-classic
- [82] <a id="ch62-ref-82" name="ch62-ref-82"></a>Microsoft、Administrative tools and logon types。https://learn.microsoft.com/en-us/windows-server/identity/securing-privileged-access/reference-tools-logon-types
- [83] <a id="ch62-ref-83" name="ch62-ref-83"></a>Microsoft、Advanced hunting schema: IdentityQueryEvents。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-identityqueryevents-table
- [84] <a id="ch62-ref-84" name="ch62-ref-84"></a>Microsoft、Advanced hunting schema: IdentityDirectoryEvents。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-identitydirectoryevents-table
- [85] <a id="ch62-ref-85" name="ch62-ref-85"></a>Microsoft、4741(S): A computer account was created。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4741
- [86] <a id="ch62-ref-86" name="ch62-ref-86"></a>Microsoft、Use Event1644Reader to analyze LDAP query performance（15 Field Engineering と Expensive/Inefficient Search Results Threshold）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/event1644reader-analyze-ldap-query-performance
- [87] <a id="ch62-ref-87" name="ch62-ref-87"></a>Microsoft、Advanced hunting schema: DeviceLogonEvents（2026年8月追加の AdditionalFields.TokenHasDomainAdminSid 等）。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-devicelogonevents-table
- [88] <a id="ch62-ref-88" name="ch62-ref-88"></a>Microsoft、Advanced hunting schema: DeviceProcessEvents / DeviceNetworkEvents / DeviceEvents。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-deviceprocessevents-table
- [89] <a id="ch62-ref-89" name="ch62-ref-89"></a>Microsoft、Behavioral blocking and containment（LSASS 資格情報ダンプ・Pass-the-Hash・NTLM リレー行動ブロック）。https://learn.microsoft.com/en-us/defender-endpoint/behavioral-blocking-containment
- [90] <a id="ch62-ref-90" name="ch62-ref-90"></a>Microsoft、Attack surface reduction rules reference（LSASS 窃取防止 GUID 9e6c4e1f-7d60-472f-ba1a-a39ef669e4b2・PsExec/WMI 横展開防止 GUID d1e49aac-8f56-4280-b9ba-993a6d77406c 等）。https://learn.microsoft.com/en-us/defender-endpoint/attack-surface-reduction-rules-reference
- [91] <a id="ch62-ref-91" name="ch62-ref-91"></a>Microsoft、Advanced hunting schema: AlertInfo。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-alertinfo-table
- [92] <a id="ch62-ref-92" name="ch62-ref-92"></a>Microsoft Security Intelligence、HackTool:Win32/LsassDump.M threat description。https://www.microsoft.com/en-us/wdsi/threats/malware-encyclopedia-description?Name=HackTool:Win32/LsassDump.M
- [93] <a id="ch62-ref-93" name="ch62-ref-93"></a>Microsoft、MS-EFSR: Encrypting File System Remote (EFSRPC) Protocol（\pipe\lsarpc・\pipe\efsrpc エンドポイント定義）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-efsr/403c7ae0-1a3a-4e96-8efc-54e79a2cc451
- [94] <a id="ch62-ref-94" name="ch62-ref-94"></a>Microsoft、MS-ADTS: msDS-KeyCredentialLink（コンピューター オブジェクトの DS-Validated-Write-Computer 検証済み書き込み仕様）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/f70afbcc-780e-4d91-850c-cfadce5bb15c

[前の章：第61章](61-windows-laps.md)｜[目次](../README.md#章一覧)｜[次の章：第63章](63-ad-hardening.md)
