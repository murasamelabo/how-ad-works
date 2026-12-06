# Active Directory のハーデニング

[前の章：第62章](62-security-attacks-defense-tier-model.md)｜[目次](../README.md#章一覧)｜[次の章：第64章](64-tier-model.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-02**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）で、オンプレミスの環境を扱います。Windows Server 2016、2019、2022 のドメイン コントローラーが残る環境との違いも扱います。

<a id="ch63-key-points" name="ch63-key-points"></a>

**この章のキーポイント**

- ハーデニングは、既定のまま残っている互換性のための設定と、たまった特権を減らして、攻撃の流れ（第62章）の段を断つ作業です。
- 対象は6つの層です。特権、ディレクトリの構成、認証プロトコル、[ドメイン コントローラー](../GLOSSARY.md#term-dc)（DC）自体、DC 以外のコントロール プレーンと信頼、監視と評価に分かれます。
- Microsoft のセキュリティ ベースラインは DC の OS の設定を強化しますが、ディレクトリの中の設定（MachineAccountQuota、委任、アカウント フラグなど）は含みません。両方が要ります。
- どの項目も、現状を測り、監査で影響を調べ、一部で試してから強制します。新しいリスクが増えるのを先に止め、たまったものは後から片付けます。
- 特権グループのログオン先を制限する設定を、資産の層と管理端末まで広げて体系にしたものが、[次の章](64-tier-model.md#ch64-overview)の [Tier モデル](../GLOSSARY.md#term-tier-model)です。

**目次**

- [1. 概要：Active Directory のハーデニングとは何か](#ch63-overview)
  - [1.1 ハーデニングとは何か](#ch63-overview-what)
  - [1.2 6つの層で監査から段階的に強化するメリット](#ch63-ov-why)
  - [1.3 全体像](#ch63-ov-flow)
- [2. 基本：何を強化するか](#ch63-basics)
  - [2.1 基準にする資料と項目の選び方](#ch63-sources)
  - [2.2 特権を減らす](#ch63-reduce-privilege)
  - [2.3 特権グループのログオン先を制限する](#ch63-logon-restriction)
  - [2.4 ディレクトリの構成を強化する](#ch63-directory-config)
  - [2.5 認証プロトコルを強化する](#ch63-protocols)
  - [2.6 DC 自体を守る](#ch63-dc-protection)
  - [2.7 DC 以外のコントロール プレーンと信頼](#ch63-control-plane-trust)
  - [2.8 監視と評価を続ける](#ch63-monitoring)
  - [2.9 状態の確認に使う値とコマンド](#ch63-observations)
- [3. 詳細：セキュリティ ベースラインの中身と導入の進め方](#ch63-details)
  - [3.1 セキュリティ ベースラインの配り方](#ch63-bl-delivery)
  - [3.2 DC 用のベースラインが設定する主な値](#ch63-bl-dc-values)
  - [3.3 ベースラインに入っていないもの](#ch63-bl-not-covered)
  - [3.4 導入の型](#ch63-bl-rollout)
  - [3.5 進める順番](#ch63-bl-waves)
  - [3.6 例外の管理とよくある失敗](#ch63-bl-exceptions)
  - [3.7 Windows Server 2025 で安全側に変わった既定](#ch63-bl-ws2025-defaults)
  - [3.8 設定値・既定値・上限の一覧](#ch63-bl-values)
- [4. 実機で確かめる：設定を変える前と後の動作の違い](#ch63-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch63-ho-tools)
  - [4.2 現状を測る](#ch63-observe-inventory)
  - [4.3 委任不可のフラグの有無による、前段への TGT の委任の違いを確認する](#ch63-observe-not-delegated)
  - [4.4 Pre-Windows 2000 Compatible Access を空にした前後で、一般ユーザーが読める属性を比べる](#ch63-observe-pre2000)
  - [4.5 パスワード不要のフラグの有無による、空のパスワードの設定の成否を確認する](#ch63-observe-passwd-notreqd)
  - [4.6 DC の Print Spooler を止める前後の応答を確認する](#ch63-observe-spooler)
  - [4.7 ベースラインとの差と、適用・解除による変化を確認する](#ch63-observe-baseline)
  - [4.8 LSA の保護の監査モードと有効化を確認する](#ch63-observe-lsa)
  - [4.9 設定を厳しくした後に動かなくなったときの調べ方](#ch63-hardening-diagnosis)
- [まとめ](#ch63-summary)
- [参考資料](#ch63-references)

<a id="ch63-overview" name="ch63-overview"></a>

## 1. 概要：Active Directory のハーデニングとは何か

<a id="ch63-overview-what" name="ch63-overview-what"></a>

### 1.1 ハーデニングとは何か

ハーデニング（hardening）は、攻撃者が使える経路を設定の変更で減らす作業です。Active Directory（AD）では、DC とディレクトリに既定のまま残っている設定と、運用のあいだにたまった特権の2つを減らします。[第62章](62-security-attacks-defense-tier-model.md#ch62-overview)は、侵害が端末からコントロール プレーンへ広がる流れと、段ごとの記録を扱いました。本章は同じ流れを、その段を成り立たなくする設定から読みます。

攻撃への備えは、防ぐ、見つける、戻すの3つに分かれ、ハーデニングは防ぐ備えです。見つける備えは第62章と[第67章](67-security-audit-logs.md#ch67-overview)、戻す備えは[第66章](66-post-compromise-forest-recovery.md#ch66-overview)にあります。設定を厳しくしても、すでに侵害された管理端末から正規の管理操作を行う経路は残ります（[第62章 2.1.3節](62-security-attacks-defense-tier-model.md#ch62-incident-spread-536e778)）。ハーデニングは検知と回復の代わりにならず、両方と組み合わせて使います。

第62章は、侵害を探索、資格情報へのアクセス、横展開、権限昇格、永続化という流れで整理しています（[第62章 2.2.3節](62-security-attacks-defense-tier-model.md#ch62-control-plane-scope-3ea84d7)）。各段を断つ項目は、次の表のとおりです。

| 攻撃の流れの段 | 第62章 | 断つ項目 | 本章 |
| --- | --- | --- | --- |
| 探索：アカウントと属性の列挙 | [3.1.1節](62-security-attacks-defense-tier-model.md#ch62-credential-protection-6038b3b) | 不要な[サービス プリンシパル名](../GLOSSARY.md#term-spn)（SPN）と使われていないアカウントの整理、広い読み取りの見直し | [2.4節](#ch63-directory-config) |
| 資格情報へのアクセス：Kerberoasting、AS-REP roasting | [3.2.1節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection-5050fba) | 特権アカウントの SPN の除去、事前認証を省く例外の解消、RC4 の除去 | 2.4節、[2.5節](#ch63-protocols) |
| 横展開：窃取したハッシュの再利用 | [3.1.2節](62-security-attacks-defense-tier-model.md#ch62-credential-protection-4453b22) | 端末ごとに違うローカル管理者のパスワード、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）の制限 | 2.5節 |
| 横展開：上位の資格情報が下位の端末に残る | [3.1.3節](62-security-attacks-defense-tier-model.md#ch62-credential-protection-0a24a57) | 常設メンバーの削減、特権グループのログオン先の制限 | [2.2節](#ch63-reduce-privilege)、[2.3節](#ch63-logon-restriction) |
| 資格情報へのアクセス：強制認証（coerced authentication） | [3.3.1節](62-security-attacks-defense-tier-model.md#ch62-ntlm-coercion) | DC の Print Spooler の無効化、プリンターのリモート プロシージャ コール（[RPC](../GLOSSARY.md#term-rpc)）の設定 | [2.6節](#ch63-dc-protection) |
| 資格情報へのアクセス：NTLM リレー | [3.3.2節](62-security-attacks-defense-tier-model.md#ch62-ntlm-relay-protocols) | Server Message Block（SMB）の署名、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）の署名とチャネル バインディング、NTLM の制限 | 2.5節 |
| 権限昇格：[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）、グループ、[グループ ポリシー オブジェクト](../GLOSSARY.md#term-gpo)（GPO）の変更権限 | [3.4.1節](62-security-attacks-defense-tier-model.md#ch62-delegation-and-policy-38f3c5f) | 特権グループの変更権、委任、GPO の編集権の整理 | 2.2節、2.4節 |
| 権限昇格：委任の悪用 | [3.4.2節](62-security-attacks-defense-tier-model.md#ch62-delegation-and-policy-c832a20) | MachineAccountQuota を 0 にする、非制約委任をなくす | 2.4節 |
| 資格情報へのアクセス：複製の権利の濫用 | [3.5.1節](62-security-attacks-defense-tier-model.md#ch62-replication-and-pki-d354d55) | 複製の権利を DC と必要な主体に限る | 2.4節 |
| 権限昇格・永続化：DCShadow | [3.5.2節](62-security-attacks-defense-tier-model.md#ch62-replication-and-pki-a31bc52) | 特権の削減、サイトとサービスの変更権限の限定、複製・オブジェクト変更の監視 | 2.2節、2.4節、[2.8節](#ch63-monitoring) |
| 権限昇格：[Active Directory 証明書サービス](../GLOSSARY.md#term-ad-cs)（AD CS）の発行と認証の許可の悪用 | [3.5.3節](62-security-attacks-defense-tier-model.md#ch62-replication-and-pki-568b1bb) | AD CS の役割の権限と[証明書テンプレート](../GLOSSARY.md#term-certificate-template)の整理、証明書の強い対応付け | 2.5節、[2.7節](#ch63-control-plane-trust) |
| 権限昇格・永続化：Shadow Credentials | [3.6.1節](62-security-attacks-defense-tier-model.md#ch62-hybrid-identity-protection-76ad24c) | アカウント属性（`msDS-KeyCredentialLink`）への書き込み権限の整理 | 2.4節 |
| 横展開・権限昇格：ハイブリッド環境への越境 | [3.6.2節](62-security-attacks-defense-tier-model.md#ch62-hybrid-identity-protection-4fe14de) | [Microsoft Entra Connect](../GLOSSARY.md#term-entra-connect-sync) の同期基盤とコネクタ アカウントの保護 | 2.7節 |
| 永続化：チケットの偽造（第62章の攻撃の流れでの位置づけ。MITRE ATT&CK の戦術は資格情報へのアクセス） | [3.2.3節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection-47e5cfe) | krbtgt のパスワードの古さの管理、DC 自体の保護 | 2.4節、2.6節 |

AD CS と、Microsoft Entra Connect などの同期基盤は DC の外にありますが、DC と同じ結果に届く経路なので、同じ水準で強化します。

ハーデニングの知識が要る場面は、次のとおりです。

- 運用：特権グループの棚卸しと、管理用のアカウントの分け方を決めます。
- セキュリティ：Microsoft Defender for Identity（MDI）の評価やベースラインとの差を、直す順番に並べます。
- 移行：Windows Server 2025 の DC を導入するときに、新しい環境にだけ当たる既定と既存の環境に残る設定を切り分けて対処を決めます。

<a id="ch63-ov-why" name="ch63-ov-why"></a>

### 1.2 6つの層で監査から段階的に強化するメリット

AD の既定値には、古いクライアントやアプリケーションとの互換性を保つ設定が残っています。たとえば Pre-Windows 2000 Compatible Access グループは Windows NT 4.0 以前のコンピューター向けの互換用で、メンバーはドメインの全ユーザーとグループを読めます[[1]](#ch63-ref-1)。認証されたユーザーがドメインに参加させられるコンピューターの数も、既定で10台です[[2]](#ch63-ref-2)。こうした値は、互換性が要らなくなった環境でも、誰かが変えるまで残ります。

Windows Server 2025 では、[LDAP 署名](../GLOSSARY.md#term-ldap-signing)の要求や RC4 のチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）の廃止など、安全な値へ変わった既定があります[[3]](#ch63-ref-3)。ただし、その多くは新しく作った環境か Windows Server 2025 の DC だけに当たり、既存のアカウント、設定、ポリシーに残る値は変わりません。ハーデニングの効果は、DC の OS 名ではなく、各 DC の実効値で確かめます。

既定を一度に厳しくすると、署名に対応しないクライアントや、RC4 しか使えない機器が止まります。RC4 しか使えない機器は、Windows Server 2025 の DC では [Kerberos](../GLOSSARY.md#term-kerberos) で認証できません[[4]](#ch63-ref-4)。Microsoft の手順も、NTLM を拒否する前に同じ項目の監査設定で利用状況を調べ、例外の一覧を作る順になっています[[5]](#ch63-ref-5)。一方で、互換モードは移行期間のための設定であり、更新による強制の段階が進むと使えなくなるため恒久の対処にはなりません（[第62章 2.1.4節](62-security-attacks-defense-tier-model.md#ch62-hardening-rollout)）。

このため、項目ごとに監査で影響を調べてから強制します。順番は、新しいリスクが増えるのを先に止め、たまったものを後から片付ける順です。MachineAccountQuota を 0 にすると、これから作られるアカウントの経路が止まります。すでにあるコンピューター アカウント、特権グループの古いメンバー、長く使われていないアカウントは、所有者に確かめながら後から整理します。この方針から、次の課題が生じます。

| 課題 | 答える仕組み |
| --- | --- |
| 常設の特権と、特権アカウントの資格情報が残る端末を減らす | 特権グループの整理（2.2節）、ログオン先の制限（2.3節） |
| ディレクトリの中に残る互換のための値と、たまった権限を直す | ディレクトリの構成の点検（2.4節） |
| 古い相手を止めずに、認証プロトコルの既定を強化する | 強化する順序と依存関係（2.5節） |
| DC と、DC を制御できる周辺のシステムを同じ水準で守る | DC 自体の保護（2.6節）、DC 以外のコントロール プレーンと信頼（2.7節） |
| 強化した設定が、例外や新しい設定でずれていくのを見つける | 監査、態勢の評価、定期の点検（[2.8節](#ch63-monitoring)） |

<a id="ch63-ov-flow" name="ch63-ov-flow"></a>

### 1.3 全体像

強化する対象の6つの層と、層ごとに設定する場所を[図63-1](#figure-63-ad-hardening-01)に示します。

<a id="figure-63-ad-hardening-01" name="figure-63-ad-hardening-01"></a>

![図63-1 ハーデニングの6つの層](../images/63-ad-hardening-01.png)

**図63-1**　ハーデニングの6つの層

[図63-1](#figure-63-ad-hardening-01)のとおり、特権とディレクトリの構成は、ディレクトリの中のオブジェクトと属性にあります。認証プロトコルと DC 自体は DC の OS の設定で、GPO やベースラインで配ります。ベースラインが扱うのは OS の設定だけなので、特権とディレクトリの構成は別に直します。監視と評価の層は、ほかの5つの層の状態を測り続けます。

どの項目にも共通する進め方を[図63-2](#figure-63-ad-hardening-02)に示します。

<a id="figure-63-ad-hardening-02" name="figure-63-ad-hardening-02"></a>

![図63-2 導入の型](../images/63-ad-hardening-02.png)

**図63-2**　導入の型

[図63-2](#figure-63-ad-hardening-02)のとおり、監査の段階で止まる通信が見つかったときは、強制へ進まずに、相手の機器やアプリケーションを直すか、期限付きの例外にします。戻し方は、強制へ進む前にあらかじめ決めて試しておきます。

<a id="ch63-basics" name="ch63-basics"></a>

## 2. 基本：何を強化するか

<a id="ch63-sources" name="ch63-sources"></a>

### 2.1 基準にする資料と項目の選び方

強化する項目は、次の3つの資料を根拠に選びます。3つは見る範囲が重ならないので、組み合わせて使います。

| 資料 | 決めるもの | 主な対象の層 | 範囲の限界 |
| --- | --- | --- | --- |
| Microsoft の「Active Directory のセキュリティ保護のベスト プラクティス」 | 特権グループの扱い、組み込みアカウントの保護、ログオンを拒否する GPO、DC と管理用のホストの保護、監視の方針 | 特権、DC 自体、監視と評価 | 設定値の一覧ではなく、方針と手順の文書。画面の操作の記述には古い OS のものが含まれる |
| セキュリティ ベースライン（Security Compliance Toolkit（SCT）の GPO、OSConfig） | DC の OS に当てる設定値（ユーザー権利、セキュリティ オプション、サービス、監査のサブカテゴリなど） | 認証プロトコル、DC 自体 | 配るのは OS の設定。ディレクトリの中のオブジェクトと属性は直さない |
| MDI の態勢の評価（security posture assessments） | ディレクトリの中の不備の検出と、是正の手順 | 特権、ディレクトリの構成、DC 以外のコントロール プレーン | 評価ごとに、センサーの導入などの前提が違う |

ベスト プラクティスの文書は、特権と DC の保護の考え方を与えます。ベースラインは、その一部を設定値にして配る手段です。たとえば、DC 用の OSConfig のシナリオは347の設定を持ちます[[6]](#ch63-ref-6)。それでも、特権グループのメンバー、MachineAccountQuota、アカウント フラグは、GPO で配る値ではなく、ディレクトリの中にある値です。この部分の不備を見つけるのが MDI の態勢の評価です。評価は Hybrid security、Identity infrastructure、Certificates、Group policy、Accounts、Cloud identities の6つのカテゴリに分かれます[[7]](#ch63-ref-7)。本章は、オンプレミスの [AD DS](../GLOSSARY.md#term-ad-ds) に当たる評価を取り上げ、項目に評価の名前を英語の表記のまま添えます。

項目は、次の基準で選びます。

- 攻撃の流れの段を断つ項目（[1.1節](#ch63-overview-what)の表）を優先します。
- Microsoft の文書で、既定値と勧める値が確かめられる項目を取り上げます。

古い指針は、現行の推奨から外れています。管理用[フォレスト](../GLOSSARY.md#term-forest)（Enhanced Security Admin Environment、ESAE）は過去に推奨された構成で、現在は例外的な場合のカスタム構成と位置づけられ、推奨は特権アクセス戦略と急速な近代化計画（Rapid Modernization Plan、RaMP）に置き換わっています[[8]](#ch63-ref-8)。組み込みの Administrator を無効にする指針も、以前のガイドから削除されています（[2.2.2節](#ch63-reduce-privilege-builtin)）。

さらに詳しく：[3.1 セキュリティ ベースラインの配り方](#ch63-bl-delivery)、[3.3 ベースラインに入っていないもの](#ch63-bl-not-covered)

<a id="ch63-reduce-privilege" name="ch63-reduce-privilege"></a>

### 2.2 特権を減らす

特権アカウントの資格情報が盗まれたときの被害は、そのアカウントが持つ権限の広さで決まります。Enterprise Admins、Domain Admins、Administrators の3つは、いずれかのメンバーがほかの2つのメンバーになれるため、実質的に同等です[[9]](#ch63-ref-9)。この3つのグループへ日常のアカウントを入れないことが、特権を減らす中心の作業です（各グループの役割は[第34章 3.2.2節](34-security-principals.md#ch34-built-in-privilege-paths-6a748e1)、コントロール プレーンに届く能力の範囲は[第60章 2.1節](60-privileged-access.md#ch60-privileged-control-plane)）。

<a id="ch63-reduce-privilege-members" name="ch63-reduce-privilege-members"></a>

#### 2.2.1 常設のメンバーの扱い

Enterprise Admins は、日常のメンバーを置きません。例外は、組み込みの Administrator だけです。Domain Admins と Administrators も、構築と災害復旧のときだけ必要で、日常用のアカウントを入れません[[10]](#ch63-ref-10)[[11]](#ch63-ref-11)[[12]](#ch63-ref-12)。必要になったときは、アカウントを一時的に追加して作業を監査し、作業が終わったら直ちに削除します。Microsoft は、できれば1人が作業し、もう1人が立ち会うことを勧めています。追加と削除は、手動の手順と文書でも、特権 ID 管理の製品でも、その併用でも実現できます[[13]](#ch63-ref-13)。

特権グループのメンバー削減は、2段階で進めます。最初に、特権グループにいる休眠アカウントを外します。MDI の態勢の評価 Dormant entities in sensitive groups は、特権グループに属するアカウントのうち180日使われていないものを休眠として洗い出します[[14]](#ch63-ref-14)。一般アカウントを含めた週次のアカウントの棚卸しで使う90日の基準（[第68章 2.2節](68-routine-operations.md#ch68-weekly-ops)）とは対象が異なります。次に、日常の運用で使われている常設のメンバーを減らし、必要なときだけ追加する運用へ移します。メンバーを外す前には、そのアカウントで動いているサービスとタスクを調べます。Domain Admins のアカウントで動くサービスやタスクは、外すと止まるためです。特権グループにあるサービス アカウントの洗い出しには、MDI の態勢の評価 Identify service accounts in privileged groups を使えます[[14]](#ch63-ref-14)。

既定のネストは変えません。Enterprise Admins を各ドメインの Administrators から外すか、Domain Admins を各コンピューターのローカル Administrators から外すと、フォレストの災害復旧に必要な権限が使えなくなります。サポート性も損なわれます[[10]](#ch63-ref-10)[[11]](#ch63-ref-11)。すでに外してある環境では、元に戻してから[2.3節](#ch63-logon-restriction)の拒否を入れます。Domain Admins をローカル Administrators へ戻すには、GPO の制限されたグループ（Restricted Groups）を使います（[第47章 2.6節](47-security-settings.md#ch47-restricted-groups)）。

Schema Admins は、スキーマを変更するときだけ、一時的にメンバーを入れます。権限の範囲は前の3つより狭いものの、監視と管理は必要です[[15]](#ch63-ref-15)。

グループから外した後も、`adminCount` の値と継承の無効は残ります。そのため、外したアカウントに[組織単位](../GLOSSARY.md#term-ou)（OU）の委任が届かないことがあります（[第34章 3.3.2節](34-security-principals.md#ch34-protected-principals-5d5afbc)、[第38章 2.8節](38-security-descriptors-acls.md#ch38-adminsdholder)）。

<a id="ch63-reduce-privilege-builtin" name="ch63-reduce-privilege-builtin"></a>

#### 2.2.2 組み込みの Administrator の保護

各ドメインの組み込みの Administrator は、初期の構築と、場合によって災害復旧に使うアカウントです。既定のメンバーシップ（Domain Admins と Administrators。フォレスト ルート ドメインでは Enterprise Admins も）は変えません。ほかに使えるアカウントがないときに、修復へ使えるようにするためです[[16]](#ch63-ref-16)。

このアカウントには、［アカウント］タブのアカウント オプションで、次の2つを有効にします[[16]](#ch63-ref-16)。

- 「アカウントは重要なので委任できない」（Account is sensitive and cannot be delegated）：委任によって、このアカウントの資格情報がほかのシステムで使われることを防ぎます。本章では、この設定を「委任不可のフラグ」と呼びます。
- 「対話型ログオンにスマート カードが必要」（Smart card is required for interactive logon）：有効にすると、パスワードがランダムな値に置き換わり、誰も知らない状態になります。

ただし、パスワードをリセットできる権限を持つ者が既知の値に設定し直すと、そのユーザー名とパスワードで、ネットワーク経由などの非対話型のログオンができます。そのため、フラグに加えて、2.3節のログオンを拒否する GPO と、使用やパスワードのリセットに対するアラートを組み合わせます[[16]](#ch63-ref-16)。MDI の態勢の評価 Change password of built-in domain Administrator account は、このアカウントのパスワードが180日を超えて変わっていないと指摘します[[14]](#ch63-ref-14)。

このアカウントを無効にすることは、現在の推奨ではありません。以前のガイドは無効化を勧めていましたが、[フォレストの回復](../GLOSSARY.md#term-forest-recovery)の手順がこのアカウントを使うため、推奨から外されました[[16]](#ch63-ref-16)。[Protected Users](../GLOSSARY.md#term-protected-users) への追加は、影響を確かめられるまで避けます。高特権アカウントを入れると、ロックアウトが起きることがあります。[相対識別子](../GLOSSARY.md#term-rid)（RID）が 500 の組み込みの Administrator は、認証ポリシーの対象にもなりません[[17]](#ch63-ref-17)。Protected Users の仕組みは[第60章 2.4節](60-privileged-access.md#ch60-protected-users)にあります。

<a id="ch63-reduce-privilege-operators" name="ch63-reduce-privilege-operators"></a>

#### 2.2.3 Operators のグループと DnsAdmins

Server Operators、Backup Operators、Print Operators、Account Operators は、管理者のグループより狭い役割で作られています。しかし、DC へのサインインやドライバーの読み込みなどを通じて、管理者と同じ結果に届く経路があります（[第34章 3.2.3節](34-security-principals.md#ch34-built-in-privilege-paths-cf60d5a)）。MDI の態勢の評価 Locate accounts in built-in Operator Groups は、これらのグループのメンバーを見つけ、不要なら削除し、必要な権限だけを委任することを勧めています[[14]](#ch63-ref-14)。外す前に、メンバーが行っていた日常の作業を洗い出し、作業に要る権利だけを委任します（[第41章 2.3節](41-administrative-delegation.md#ch41-task-rights)）。

DnsAdmins は、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）のサーバー サービスを管理するグループで、ゾーンやレコードの管理、DNS の設定の変更ができます。DNS や DHCP を担当するネットワーク部門など、AD の管理者でない担当へ委任されやすく、侵害の標的になりやすいグループです。MDI の態勢の評価 Unsafe permissions on the DnsAdmins group は、特権アカウントでないメンバーを見つけ、グループから外すこと、権限が要るアカウントには必要なアクセスだけを与えることを勧めています[[18]](#ch63-ref-18)。このグループは、DNS サーバーの役割が DC に入っている（または入っていた）ドメインにだけあります[[1]](#ch63-ref-1)。

<a id="ch63-reduce-privilege-accounts" name="ch63-reduce-privilege-accounts"></a>

#### 2.2.4 管理用のアカウントの分離

管理の作業に使うアカウントは、メール、Web、業務アプリケーションに使う日常のアカウントと分けます。管理用のアカウントでは、メールやインターネットを使いません。信頼の低いホストで、管理用の資格情報が盗まれることを防ぐためです[[19]](#ch63-ref-19)。Microsoft は、分け方を3つの段階で示しています。

| 段階 | 分け方 |
| --- | --- |
| 最低限 | Domain Admins や Enterprise Admins などを別のアカウントにして、ドメインのデータと DC の管理だけに使う |
| より良い | ワークステーションの管理者や、OU の委任を受けた担当のように、権限を限定した管理にも別のアカウントを作る |
| 理想 | 1人が複数の信頼レベルの職務を持つときは、ワークステーションの管理、サーバーの管理、ドメインの管理など、職務ごとに別のアカウントを使う |

この3つの段階の延長にあるのが、管理の経路を層で分ける Tier モデルです。管理端末を一般の業務の端末と分ける[特権アクセスワークステーション](../GLOSSARY.md#term-paw)（PAW）の考え方は、[第60章 2.2節](60-privileged-access.md#ch60-trusted-admin-workstations)にあります。

特権グループを管理できるアカウントは既定でそれ自体が特権になるため、メンバーを増減するだけで、ほかの権限を持たない管理アカウントを作る方法もあります。この管理アカウントは、使わない間は無効にします。グループのメンバーシップを書ける権限は、自分自身を追加できる権限でもあるので、書き込みを監視します[[20]](#ch63-ref-20)。

2.2.1節から2.2.4節のどの項目も、グループの変更を監査してアラートにする設定と組み合わせます。Enterprise Admins、Domain Admins、Administrators、Schema Admins のプロパティとメンバーシップの変更が、監視する対象です[[21]](#ch63-ref-21)。

特権を減らす2つの作業のまとまりを[図63-3](#figure-63-ad-hardening-12)に示します。

<a id="figure-63-ad-hardening-12" name="figure-63-ad-hardening-12"></a>

![図63-3 特権を減らす2つの作業](../images/63-ad-hardening-12.png)

**図63-3**　特権を減らす2つの作業

[図63-3](#figure-63-ad-hardening-12)に示す2つの作業では、特権グループの整理で特権を持つ主体の数を減らし、管理用のアカウントを日常のアカウントから切り離します。アカウントの分離は、最低限のドメイン管理の分離から職務ごとの分離へ粒度を高めるほど、資格情報が漏れる範囲を狭められます。どちらの作業も、グループ変更の監査と組にして運用します。

さらに詳しく：[3.5 進める順番](#ch63-bl-waves)

実機で確かめる：[4.2 現状を測る](#ch63-observe-inventory)

<a id="ch63-logon-restriction" name="ch63-logon-restriction"></a>

### 2.3 特権グループのログオン先を制限する

特権グループの人数を減らしても、残った管理者が一般のサーバーやワークステーションにログオンすれば、その端末に資格情報が残ります。端末が侵害されると、そこから管理者の資格情報が盗まれます。これを防ぐ基本になるのが、特権グループにログオンを拒否する権利を GPO で割り当てる設定と、NTLM などを禁じて Kerberos に限る `Protected Users`（[第60章 2.4節](60-privileged-access.md#ch60-protected-users)）です[[19]](#ch63-ref-19)。ログオンを拒否する権利は、ログオンの種類（ネットワーク、バッチ ジョブ、サービス、ローカル、リモート デスクトップ サービス）ごとに5つあります。同じ主体に許可と拒否の両方が当たると拒否が優先される規則や、接続先のローカル セキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）で評価される仕組みは、[第64章 3.1節](64-tier-model.md#ch64-logon-deny-rights)にあります。

設定する場所は、GPO の「コンピューターの構成\ポリシー\Windows の設定\セキュリティの設定\ローカル ポリシー\ユーザー権利の割り当て」です。Microsoft の文書は、対象ごとに拒否する権利と、GPO のリンク先を分けています[[16]](#ch63-ref-16)[[10]](#ch63-ref-10)[[11]](#ch63-ref-11)[[12]](#ch63-ref-12)。

| 対象 | ネットワーク | バッチ | サービス | ローカル | リモート デスクトップ | 拒否の GPO のリンク先 |
| --- | --- | --- | --- | --- | --- | --- |
| 組み込みの Administrator（`DOMAIN\Administrator`） | 拒否する | 拒否する | 拒否する | 拒否しない | 拒否する | メンバー サーバーとワークステーションのすべての OU。DC にも、Default Domain Controllers Policy か Domain Controllers OU にリンクした GPO で、同じ4つを拒否する |
| Enterprise Admins | 拒否する | 拒否する | 拒否する | 拒否する | 拒否する | メンバー サーバーとワークステーションの OU（各ドメイン）。DC には当てない |
| Domain Admins | 拒否する | 拒否する | 拒否する | 拒否する | 拒否する | メンバー サーバーとワークステーションの OU。DC には当てない |
| Administrators | 拒否する | 拒否する | 拒否する | 拒否しない | 拒否しない | メンバー サーバーとワークステーションの OU。DC には当てず、Domain Controllers OU では、ネットワークからのアクセス、ローカル ログオン、リモート デスクトップ サービスを使ったログオンを Administrators に許可する |

拒否の GPO と、リンクする OU の関係を[図63-4](#figure-63-ad-hardening-03)に示します。

<a id="figure-63-ad-hardening-03" name="figure-63-ad-hardening-03"></a>

![図63-4 拒否の GPO のリンク先](../images/63-ad-hardening-03.png)

**図63-4**　拒否の GPO のリンク先

[図63-4](#figure-63-ad-hardening-03)のとおり、拒否の GPO はメンバー サーバーとワークステーションの OU に適用し、Domain Controllers OU と管理端末（PAW や踏み台サーバー）の OU には Enterprise Admins や Domain Admins の拒否を当てません。この2か所に拒否を置くと、DC を管理する経路が失われるためです。上の表と合わせると、次の点が重要になります。

- 組み込みの Administrator は、DC へのローカル ログオンを拒否されません。災害復旧のときに、少なくとも1台の DC へ物理的にアクセスできるか、DC にリモート接続できる別のアカウントがあることを前提にした設計です[[16]](#ch63-ref-16)。
- Administrators に拒否するのは3つだけです。この GPO の制限は、ドメインの Administrators に加えて、各コンピューターのローカル Administrators のメンバーにも当たります。ローカル ログオンとリモート デスクトップ経由のログオンまで拒否すると、正当なローカルの管理ができなくなります。Administrators の権限で動くサービスがあると、サービスやアプリケーションも動かなくなります[[12]](#ch63-ref-12)。
- Enterprise Admins はフォレスト ルート ドメインにあります。複数のドメインがあるフォレストでは、各ドメインに同じ GPO を作り、拒否の権利へ追加するときの Locations でフォレスト ルート ドメインを選びます[[10]](#ch63-ref-10)。

ローカルの Administrator にも、同じ4つ（ネットワーク、バッチ、サービス、リモート デスクトップ）の拒否を設定します。ユーザー名は、ローカルの場合は `Administrator` とだけ入力し、ドメインの場合は `DOMAIN\Administrator` と入力します。`Administrator` だけを入力するとローカルのアカウントを指すので、ドメインのアカウントは別に追加します。アカウントの名前を変えていても、ポリシーは適用されます。ローカル ログオンは拒否しません。ドメインに接続できなくなったときに、セーフ モードでローカルの Administrator を有効にして修復するためです[[22]](#ch63-ref-22)[[13]](#ch63-ref-13)。ローカルの Administrator は、無効にしてあってもセーフ モードや GPO で有効にできるので、無効かどうかによらず、この拒否を設定します[[23]](#ch63-ref-23)。パスワードは、端末ごとに異なる値にします（[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)）。

> [!CAUTION]
> 組み込みの Administrator を拒否する GPO は、ドメイン直下にリンクしません。組み込みの Administrator が、災害復旧でも使えなくなるおそれがあります[[16]](#ch63-ref-16)。Domain Users を拒否の対象にすることも避けます。すべてのアカウントが含まれるためです[[19]](#ch63-ref-19)。

一方、Tier モデルを展開する環境では、`CN=Computers` に置かれた未分類のコンピューターを漏れなく保護する安全網として、Tier 0 の管理者グループを対象にしたログオン拒否の GPO をドメイン直下にリンクする構成が採られることがあります（[第64章 3.1.2節](64-tier-model.md#ch64-logon-deny-rights-169eeba)）。この構成では、組み込みの Administrator 向けの拒否とは GPO を分け、**`Domain Controllers` OU、DC 以外の Tier 0 資産（AD CS、Entra Connect、仮想化・バックアップ基盤など）の OU、および Tier 0 PAW の OU**にあるコンピューターを適用対象から除外します。除外には、これらの OU に属するコンピューターをまとめたコンピューター グループに対するセキュリティ フィルターでの `Apply group policy` の明示的な拒否、または下位 OU の GPO による上書きを使います（具体的な手順は第64章 3.1.2節）。また、ユーザー権利の拒否では、グループ全体への拒否から特定のメンバーだけを外せません。そのため、拒否の一覧には組み込みの Administrator（RID 500）を直接入れません。非常時のローカル復旧で組み込みの Administrator を使えるように保つ場合は、`Domain Admins` の代わりに、組み込みの Administrator を含まない専用の Tier 0 管理グループ（`Tier 0 Admins` や `PAW Users` など）を拒否の対象にします。

リンクの前に、次の点を確かめます。

- GPO がリンクされていない OU のコンピューターでは、制限が働きません。すべての OU を洗い出します[[19]](#ch63-ref-19)。新しく参加したコンピューターの既定の保存先である `CN=Computers` は、OU ではなくコンテナーなので、GPO を直接リンクできません（第64章 3.1.2節）。
- DC や AD を管理する踏み台サーバー（ジャンプ サーバー）は、拒否の GPO がリンクされていない OU に置きます。Enterprise Admins、Domain Admins、Administrators の3つの文書が、同じ例外を挙げています[[10]](#ch63-ref-10)[[11]](#ch63-ref-11)[[12]](#ch63-ref-12)。踏み台サーバーは、Enterprise Admins や Domain Admins がログオンできる場所になるので、管理専用にして、メール、Web、業務アプリケーションを動かしません[[24]](#ch63-ref-24)。
- DC にローカルでアクセスできることを確かめ、少なくとも1台の管理専用の端末（PAW）を用意します[[19]](#ch63-ref-19)。
- 対象のアカウントのログオンの記録（イベント 4624）で、どの端末へ何の用途でログオンしているかを調べます。サービスやタスクが Domain Admins のアカウントで動いていると、拒否の後に動かなくなります。この運用そのものが資格情報を盗まれやすい使い方なので、別のアカウントへ置き換えます[[19]](#ch63-ref-19)。

ログオン先の制限は、2つの手段を重ねて設計します。基本は、ここまでに述べたユーザー権利の割り当て（ログオン拒否の GPO）と、NTLM を禁じて Kerberos に限る `Protected Users` です。その基本の上に、管理端末を制限する仕組みを重ねます。新たに導入する場合は、接続先の端末設定が改ざんされても[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）で認証条件を判定する[認証ポリシーとサイロ](../GLOSSARY.md#term-authentication-silo)（[第64章 3.2節](64-tier-model.md#ch64-kdc-auth-silos)）を使います。以前に導入した環境では、Windows Defender ファイアウォールと [IPsec](../GLOSSARY.md#term-ipsec) による端末制限が採られていることがあります（[第9章 3.3節](09-network-firewall-architecture.md#ch09-details-host-fw-ipsec)）。

本節の GPO の組は、ログオン先の制限のうち最小の形です。断つのは、Enterprise Admins、Domain Admins、Administrators の資格情報がメンバー サーバーとワークステーションに残る経路だけで、次のものは扱いません。

- サーバーの管理者やワークステーションの管理者のように、3つのグループ以外の管理者の資格情報が、より信頼の低い端末に残る経路
- どの管理者がどの端末から操作するかという、管理端末の分離
- 層をまたいで動くサービス アカウント
- 基本の上に重ねる接続元の端末の制限（認証ポリシーとサイロなど）

Tier モデルは、資産を3つの層に分け、拒否の対象を層ごとの管理者へ広げ、管理端末の分離と KDC での接続元の制限を層ごとに割り当てて、上の4項目を1つの体系にします（[次の章](64-tier-model.md#ch64-overview)）。

さらに詳しく：[3.4 導入の型](#ch63-bl-rollout)、[3.6.2 よくある失敗](#ch63-bl-exceptions-failures)

実機で確かめる：[第64章 4.8節](64-tier-model.md#ch64-observe-tier-logon-deny)

<a id="ch63-directory-config" name="ch63-directory-config"></a>

### 2.4 ディレクトリの構成を強化する

ディレクトリの中に保存されている設定は、GPO では配れないので、項目ごとに点検して直します。セキュリティ ベースラインの GPO が強化するのは、DC の OS の設定（ユーザー権利、セキュリティ オプション、監査、サービス）です。ドメインのルート オブジェクトの属性、アカウント フラグ、グループの所属、ACL は、その対象に入りません。たとえば、OSConfig の DC 用の一覧には、MachineAccountQuota にあたる設定も、ユーザー権利「ワークステーションをドメインに追加する」の行もありません[[25]](#ch63-ref-25)。

この節の項目は、MDI の態勢の評価が検出するものと重なります。評価は、不備のあるオブジェクトを一覧にして是正の手順を示すので、強化する対象の洗い出しに使えます。

点検する場所は、ドメインのルート、[AdminSDHolder](../GLOSSARY.md#term-adminsdholder)、アカウントとグループ、GPO の4か所に分かれます。場所ごとの項目を[図63-5](#figure-63-ad-hardening-04)に示します。

<a id="figure-63-ad-hardening-04" name="figure-63-ad-hardening-04"></a>

![図63-5 ディレクトリの中で点検する場所](../images/63-ad-hardening-04.png)

**図63-5**　ディレクトリの中で点検する場所

[図63-5](#figure-63-ad-hardening-04)に示す4つの点検場所のうち、ドメインのルートと AdminSDHolder は1つの値や ACL の不備がドメイン全体や保護された特権アカウントすべてに波及します。一方、アカウントとグループ、および GPO はオブジェクトの数だけ点検対象が広がるため、一覧を作って順に整理します。項目ごとの属性、既定値、勧める状態は、次の表のとおりです。

<a id="ch63-directory-config-table" name="ch63-directory-config-table"></a>

| 項目 | 確かめる属性・場所 | 既定値 | 勧める状態 | 態勢の評価の名前 | 詳しい節 |
|---|---|---|---|---|---|
| MachineAccountQuota | ドメインのルート オブジェクトの `ms-DS-MachineAccountQuota` | 10 | 0。参加は、作成の権限を委任した OU で行う | Resolve unsecure domain configurations（推奨アクション：Set ms-DS-MachineAccountQuota to "0"） | [2.4.1節](#ch63-machine-account-quota) |
| Pre-Windows 2000 Compatible Access | `CN=Builtin` のグループ（[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）は `S-1-5-32-554`）のメンバー | ドメインを作ったときの権限の互換モードで決まる | NT 4.0 以前の機器がなければメンバーを空にする | ― | [2.4.2節](#ch63-pre-win2000) |
| 非制約委任 | DC 以外のアカウントの `userAccountControl` の `TRUSTED_FOR_DELEGATION`（`0x80000`） | 付いていない（DC を除く） | なくす。必要なら制約付き委任かリソース ベースの制約付き委任へ移す | Unsecure Kerberos delegation | [2.4.3節](#ch63-delegation) |
| 特権アカウントの委任不可のフラグ | `userAccountControl` の `NOT_DELEGATED`（`0x100000`） | 付いていない | 特権アカウントすべてに付ける（委任が正当に要るアカウントを除く） | Ensure privileged accounts are not delegated | 2.4.3節 |
| 認証を弱くするアカウント フラグ | `userAccountControl` の `PASSWD_NOTREQD`、`DONT_REQ_PREAUTH`、`ENCRYPTED_TEXT_PWD_ALLOWED`、`USE_DES_KEY_ONLY`、`DONT_EXPIRE_PASSWORD` | 通常のユーザーの既定値（`0x200`）には含まれない。信頼アカウントの既定値（`0x820`）には `PASSWD_NOTREQD` が含まれる | 付いているアカウントを洗い出して外す。残す例外は、理由、所有者、期限を記録する | Unsecure account attributes | [2.4.4節](#ch63-account-flags) |
| 特権アカウントの SPN | `servicePrincipalName` | 付いていない | 機密のアカウントから SPN を外す。サービスは、グループ管理サービス アカウント（[gMSA](../GLOSSARY.md#term-gmsa)）か特権のないアカウントへ移す | Unsecure account attributes（推奨アクション：Remove a Service Principal Name (SPN)。機密のアカウントだけが対象）、Identify service accounts in privileged groups | 2.4.4節 |
| [SIDHistory](../GLOSSARY.md#term-sid-history) | `sIDHistory` | 移行したアカウントだけに付く | 移行が終わったら外す。特権の SID を持つ非特権アカウントからは直ちに外す | Unsecure SID History attributes | [2.4.5節](#ch63-sidhistory) |
| krbtgt のパスワード | `krbtgt` の `pwdLastSet` | 自動では変わらない | 古さを測り、計画して変更する | Change password for krbtgt account | [2.4.6節](#ch63-krbtgt) |
| 複製の権利 | ドメインのルート オブジェクトの ACL の Replicating Directory Changes と Replicating Directory Changes All | DC のグループと `BUILTIN\Administrators` が持つ。Microsoft Entra Connect の AD DS コネクタ アカウントには導入時に付く | 管理者でない主体から外す | Remove non-admin accounts with DCSync permissions | [2.4.7節](#ch63-acl) |
| 機密グループへの権限 | 機密グループの ACL（メンバーのパスワードのリセット、WriteDACL） | 環境ごとに違う（現状を読み取る） | 管理者でない主体の権限を外す | Ensure non-admin accounts cannot reset passwords for sensitive groups、Ensure non-admin identities cannot have WriteDACL permissions on sensitive groups | 2.4.7節 |
| AdminSDHolder の ACL | `CN=AdminSDHolder,CN=System,<ドメイン>` のセキュリティ | 環境ごとに違う（現状を読み取る） | 機密でないアカウントのエントリを外す | Remove access rights on suspicious accounts with the Admin SDHolder permission | 2.4.7節 |
| GPO の編集権限 | GPO の ACL（AD の[グループポリシー コンテナー](../GLOSSARY.md#term-gpc)と [SYSVOL](../GLOSSARY.md#term-sysvol) のテンプレートの両方） | 環境ごとに違う（現状を読み取る） | 標準ユーザーが変更できる GPO をなくす | GPO can be modified by unprivileged accounts | 2.4.7節 |
| [グループ ポリシーの基本設定](../GLOSSARY.md#term-gpp)（GPP）のパスワード | SYSVOL の基本設定の XML の `cpassword` | MS14-025 より前に作った GPO に残りうる | 項目を GPO から消し、露出したパスワードを変更する | Reversible passwords found in GPOs | 2.4.7節 |
| 組み込みの Guest | `Guest` の `ACCOUNTDISABLE` | 無効 | 無効のまま保つ | Built-in Active Directory Guest account is enabled | [2.4.8節](#ch63-guest-account) |

MachineAccountQuota の既定値は Microsoft の技術情報の値で[[2]](#ch63-ref-2)、評価の名前と推奨アクションは MDI の文書のものです[[26]](#ch63-ref-26)[[14]](#ch63-ref-14)[[27]](#ch63-ref-27)。誰がどの権利を持つかのように、ドメインの運用で決まる値は環境ごとに違うので、勧める状態へ変える前に現状を読み取ります（[2.9節](#ch63-observations)）。

態勢の評価にはこのほか、過去90日ログオンのないアカウント（Remove stale Active Directory accounts）や、`primaryGroupId` が既定値でないアカウント（Accounts with non-default Primary Group ID）などがあります[[14]](#ch63-ref-14)。これらは、特権の整理（[2.2節](#ch63-reduce-privilege)）と同じ棚卸しの中で確かめます。

<a id="ch63-machine-account-quota" name="ch63-machine-account-quota"></a>

#### 2.4.1 MachineAccountQuota

既定では、認証済みの一般ユーザーが最大10台のコンピューター アカウントを作れます[[2]](#ch63-ref-2)。一般ユーザーの資格情報が1件侵害されるだけで、攻撃者が作成者になるコンピューター アカウントをドメインへ足せるので、この枠を 0 にします。属性の仕組みは[第25章 2.2節](25-domain-join-secure-channel.md#ch25-join-delegation)、0 にする前後の動作は[第25章 4.8節](25-domain-join-secure-channel.md#ch25-observe-on-off)にあります。この項目は、新しいリスクが増えるのを止める項目なので、早い段階で行います。ただし、次の準備が先に要ります。

- 0 にしても、参加できる主体は残ります。Administrators と Domain Admins のメンバーと、コンピューター オブジェクトの作成と削除をコンテナーに委任されたユーザーは、この枠の対象外です[[2]](#ch63-ref-2)。展開を担当するグループを作り、対象の OU への `Create Computer objects` と `Delete Computer objects` を委任します。
- 0 にする前に、枠を使っている利用者を調べます。コンピューター アカウントの `ms-DS-CreatorSID` が作成者を示します[[2]](#ch63-ref-2)。一般ユーザーが日常的に端末を参加させている運用があれば、委任した参加の手順へ移してから 0 にします。
- 属性はドメインのルート オブジェクトにあり、更新には Domain Admins 相当の権限が要ります[[2]](#ch63-ref-2)。複数のドメインがあるフォレストでは、ドメインごとに設定します。
- ユーザー権利「ワークステーションをドメインに追加する」は、この枠とは別の設定です。既定では Authenticated Users に付与されています。

0 にした後に止まるのは、委任を受けていない一般ユーザーによる端末の参加です。参加は `0x216d`（十進 `8557`、`ERROR_DS_MACHINE_ACCOUNT_QUOTA_EXCEEDED`：枠の超過）で失敗します。作成の権限がない OU を指定した参加も、同じ `0x216d` になります（[第25章 4.8.2節](25-domain-join-secure-channel.md#ch25-observe-join-quota)）。

<a id="ch63-pre-win2000" name="ch63-pre-win2000"></a>

#### 2.4.2 Pre-Windows 2000 Compatible Access

このグループは、Windows NT 4.0 以前のコンピューター向けの互換のためのもので、メンバーはドメイン内のすべてのユーザーとグループを読めます。グループ自体は、名前の変更も削除もできません[[1]](#ch63-ref-1)。

既定のメンバーは、ドメインを作ったときに選んだ権限の互換モードで決まります。Pre-Windows 2000 互換の権限モードでは Everyone と Anonymous、Windows 2000 専用の権限モードでは Authenticated Users です[[1]](#ch63-ref-1)。匿名のトークンには Everyone の SID が入らないので、匿名のアクセスを許す構成では Anonymous が別のメンバーとして入ります[[28]](#ch63-ref-28)。ドメインを作った時期と経緯でメンバーが違うため、Windows Server 2025 で新しく作ったドメインでも、自分のドメインで現在のメンバーを確かめてから判断します。

Microsoft は、Windows NT 4.0 以前のシステムがなく、すべての部品が AD に対応していれば、メンバーを空にすべきだとしています[[1]](#ch63-ref-1)。Everyone、Anonymous、Authenticated Users のような広い主体が入っていて、NT 4.0 以前の機器がなければ、メンバーを空にします。

空にすると、このグループを通じて `tokenGroupsGlobalAndUniversal`（TGGAU）属性などを読んでいたアプリケーションが、拒否されることがあります[[29]](#ch63-ref-29)。その場合も、匿名や広い主体は戻しません。必要な主体だけを、このグループか Windows Authorization Access Group に加えます（[第34章 3.2.6節](34-security-principals.md#ch34-built-in-privilege-paths-a79e95c)）。

<a id="ch63-delegation" name="ch63-delegation"></a>

#### 2.4.3 非制約委任と委任不可のフラグ

非制約委任では、前段のサービスが利用者の TGT を受け取ります。前段のホストが侵害されると、そのホストに認証した利用者として、任意のサービスへ接続されます（[第31章 2.12.2節](31-kerberos.md#ch31-delegation-e5b1fe3)）。MDI の態勢の評価 Unsecure Kerberos delegation は、委任を無効にするか、特定のサービスだけに限定する制約付き委任へ移すよう勧めています[[14]](#ch63-ref-14)。外すと、そのサービスが利用者の代わりに後段へ接続する処理が止まるので、先に制約付き委任へ移します。

委任不可のフラグは、特権アカウントすべてに付けます。このフラグは、ログオンの能力や権限には影響せず、制約付き委任と非制約委任の場面にだけ働きます。委任が正当に要るアカウントには付けません。ユーザーには ［アカウント］タブのアカウント オプションで、コンピューターには `Set-ADAccountControl -AccountNotDelegated:$true` か、`userAccountControl` の `NOT_DELEGATED`（`0x100000`）で設定します[[14]](#ch63-ref-14)。Microsoft の文書も、機密のアカウントすべてへの設定を勧め、事前に十分に試すよう添えています[[19]](#ch63-ref-19)。

Protected Users は、影響を確かめた、人が使う特権アカウントに、このフラグに加えて使います。Protected Users のメンバーには、DC が非制約委任も制約付き委任も認めなくなります。ただし、サービス アカウントとコンピューター アカウントには使えず、Domain Admins などを一度に入れると、AES の鍵がないアカウントや NTLM に頼る管理経路が止まります（[第60章 2.4節](60-privileged-access.md#ch60-protected-users)）。サービス アカウントとコンピューター アカウントで、アカウント側から委任を拒否する手段は、委任不可のフラグになります。

ベースラインは、ユーザー権利「コンピューターとユーザーのアカウントに委任時の信頼を付与」を、DC では Administrators だけに割り当て、メンバー サーバーでは誰にも割り当てません[[25]](#ch63-ref-25)。この権利が決めるのは、誰が委任の設定を変えられるかです。すでに `TRUSTED_FOR_DELEGATION` が付いているアカウントを探して外す作業は、ベースラインでは行われません。

[フォレスト信頼](../GLOSSARY.md#term-forest-trust)や外部信頼を越える非制約委任は、2019年5月と7月の更新以降、信頼ごとの設定で既定で無効です[[30]](#ch63-ref-30)（[2.7.2節](#ch63-trust-hardening)）。

<a id="ch63-account-flags" name="ch63-account-flags"></a>

#### 2.4.4 アカウント フラグと特権アカウントの SPN

アカウント フラグ（`userAccountControl` のビット）のうち、認証を弱くするものは次の5つです[[31]](#ch63-ref-31)。

| フラグ | ビット | 意味 | MDI の推奨アクション | 外すときの注意 |
|---|---|---|---|---|
| `PASSWD_NOTREQD` | `0x20` | パスワードが要らない。信頼アカウント（`INTERDOMAIN_TRUST_ACCOUNT`）には既定で付いているので、洗い出しでは除く | Remove Password not required | フラグが付いている間は、パスワードがなくてもよいアカウントとして扱われる。外すときに、アカウントにパスワードが設定されていることを確かめる |
| `DONT_REQ_PREAUTH` | `0x400000` | Kerberos の事前認証をしない。オフライン解析のリスクが増える（[第34章 2.2.5節](34-security-principals.md#ch34-user-accounts-84babfa)） | Remove Don't require Kerberos preauthentication | 事前認証を省く古い機器やアプリケーションの認証が止まる |
| `ENCRYPTED_TEXT_PWD_ALLOWED` | `0x80` | パスワードを可逆暗号化で保存する。平文で保存するのと本質的に同じ（[第30章 3.3.4節](30-passwords-secrets.md#ch30-exposure-reversible)） | Remove Store password using reversible encryption | 保存済みの値は、次にパスワードを設定したときに消える。外した後にパスワードを変更するかリセットする |
| `USE_DES_KEY_ONLY` | `0x200000` | DES の鍵だけを使う。Windows Server 2025 では DES が削除され、フラグを付けても使えない（[第31章 2.13.2節](31-kerberos.md#ch31-encryption-selection-3339898)） | Remove Use Kerberos DES encryption types for this account | DES しか使えない機器は認証できなくなる。評価には、AES を有効にする推奨アクション Enable Kerberos AES encryption support もある |
| `DONT_EXPIRE_PASSWORD` | `0x10000` | パスワードが期限切れにならない。漏えいした値が使われ続ける | ― | 期限を守る運用へ移すか、gMSA へ移す |

Windows Server 2025 では、`-AccountPassword` を指定せずに `New-ADUser` を実行しても作成されるのは無効なアカウント（`userAccountControl = 514`）であり、`PASSWD_NOTREQD`（`0x20`）は自動では付きません。一方、組み込みの `Guest`（`66082`）や、`dsadd`・`net user /add` などの旧来の作成経路、移行で引き継いだアカウントには `0x20` が残ることがあります。フラグが付いたアカウントはドメインのパスワード ポリシーによる長さ・複雑さの検査をすり抜けて空のパスワードを受け付けるため、不要なフラグは外します（[4.5節](#ch63-observe-passwd-notreqd)）。

評価 Unsecure account attributes は、このほかに弱い暗号で保存されたパスワード（Remove Password stored with weak encryption）を検出します。スマート カードの必須を外したアカウント（Reset password as SmartcardRequired setting was removed）も対象であり、どちらもパスワードのリセットを是正としています[[14]](#ch63-ref-14)。

フラグは、対象を洗い出し、各アカウントの使い道を確かめてから外します。ベースラインの Domain Security の GPO は、ドメイン全体で可逆暗号化を無効にしますが（`ClearTextPassword = 0`）、これはドメインの方針で、アカウントごとに残ったフラグは変えません。アカウントごとのフラグは、評価か2.9節のコマンドで見つけます。

SPN を持つアカウントには、認証済みのユーザーなら誰でも[サービス チケット](../GLOSSARY.md#term-service-ticket)を要求でき、チケットからそのアカウントのパスワードをオフラインで推測できます（[第62章 3.2.1節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection-5050fba)）。特権アカウントに SPN があると、推測に成功したときに得られる権限が大きくなります。特権アカウントからは SPN を外し、サービスは gMSA か特権のないアカウントへ移します[[14]](#ch63-ref-14)。SPN を外すと、その SPN を指定した Kerberos 認証はできなくなるので、サービスの移行を先に済ませます。SPN の棚卸しの方法は[第20章 3.1節](20-service-publication-spn.md#ch20-publication-security)にあります。

<a id="ch63-sidhistory" name="ch63-sidhistory"></a>

#### 2.4.5 SIDHistory の整理

`sIDHistory` は、移行したアカウントが旧ドメインの SID を引き継ぐための属性です（[第36章 2.4節](36-security-identifiers.md#ch36-sid-history)）。移行が終わっても残っていると、高い権限の SID を持つアカウントが残る余地になります。MDI の態勢の評価 Unsecure SID History attributes は、たとえば機密でないアカウントが Enterprise Admins の SID を持つ場合を検出し、`Set-ADUser -Remove @{SIDHistory='S-1-5-21-...'}` で外すよう示しています[[14]](#ch63-ref-14)。

外す前に、旧 SID を ACL、ローカル グループ、サービスの設定、タスク、アプリケーションの認可で使っていないかを確かめます。使っていると、外した後のトークンから旧 SID が消えて、アクセスに失敗します（[第36章 2.4.3節](36-security-identifiers.md#ch36-sid-history-ddfe197)）。

<a id="ch63-krbtgt" name="ch63-krbtgt"></a>

#### 2.4.6 krbtgt のパスワードの古さ

`krbtgt` のパスワードは自動では変わらないので、古さ（`pwdLastSet` からの経過日数）を測り、計画して更新します。Microsoft は定期的な更新を勧め、MDI の態勢の評価 Change password for krbtgt account は、最終設定から180日を超えると指摘します[[14]](#ch63-ref-14)。更新の周期の日数は Microsoft の文書では固定されていないので、組織で決めます。

更新の対象には、書き込み可能な DC が持つ各ドメインの `krbtgt` に加え、[読み取り専用ドメイン コントローラー](../GLOSSARY.md#term-rodc)（RODC）ごとの `krbtgt_<番号>` も含めます。履歴の2世代を踏まえた平時の2回更新の手順と周期の考え方は[第68章 2.4.2節](68-routine-operations.md#ch68-krbtgt-cadence)に、侵害の後にユーザー チケットとサービス チケットの最長有効期間のうち長いほう（既定はどちらも10時間）を超える間隔をあけて2回更新する手順と条件は[第66章 2.7.1節](66-post-compromise-forest-recovery.md#ch66-credential-rotation-37eabb1)にあります[[14]](#ch63-ref-14)[[32]](#ch63-ref-32)。

2.4.3節から本節までに扱った委任、アカウント フラグ、SPN、`krbtgt` の点検項目を[図63-6](#figure-63-ad-hardening-13)に示します。

<a id="figure-63-ad-hardening-13" name="figure-63-ad-hardening-13"></a>

![図63-6 委任、フラグ、krbtgt の点検](../images/63-ad-hardening-13.png)

**図63-6**　委任、フラグ、krbtgt の点検

[図63-6](#figure-63-ad-hardening-13)のとおり、委任、アカウント フラグと SPN、`krbtgt` の3領域はいずれも現状を洗い出してから設定を変えます。非制約委任の除去や特権アカウントからの SPN 削除では、制約付き委任や gMSA への移行を先に済ませないと業務や認証が止まります。`krbtgt` のパスワードは、平時も侵害後も、両チケットの最長有効期間の長いほう（既定はどちらも10時間）を超える間隔をあけて2回更新し、2世代の履歴から古い鍵を消します。平時は組織で決めた周期で行い、侵害後はすぐに行います。

<a id="ch63-acl" name="ch63-acl"></a>

#### 2.4.7 ディレクトリの ACL と GPO の権限

ディレクトリ全体の制御につながる権限は、ACL の棚卸しで見つけます。見る場所は次の4つです。

- **複製の権利**：Replicating Directory Changes と Replicating Directory Changes All の両方を持つ主体は、DC でなくても、複製の要求でアカウントの秘密を取り出せます（[第11章 2.9.3節](11-replication-model.md#ch11-rights)）。ドメインのルートで、DC のグループ、`BUILTIN\Administrators`、Microsoft Entra Connect のコネクタ アカウント以外の主体に付いていれば、付与した理由を確かめます（[第30章 3.3.2節](30-passwords-secrets.md#ch30-exposure-replication-rights)）。評価は、管理者でない主体から両方の権利を外すよう示しています[[14]](#ch63-ref-14)。外すと、その主体による複製の要求（同期の製品など）が失敗します。
- **機密グループと AdminSDHolder の ACL**：管理者でない主体が、機密グループのメンバーのパスワードをリセットできる権限や、機密グループへの WriteDACL を持っていると、特権を取れる経路になります。AdminSDHolder の ACL は保護されたアカウントとグループに写されるので、機密でないアカウントのエントリが1つあると、特権アカウントすべてに権限が届きます（[第38章 2.8節](38-security-descriptors-acls.md#ch38-adminsdholder)）。評価は、不要な権限を外し、承認した管理の役割に限るよう示しています[[14]](#ch63-ref-14)。
- **GPO の編集権限**：GPO を変えられる主体は、その GPO が当たるすべてのコンピューターを制御できます。編集の可否は、AD のグループ ポリシー コンテナーと SYSVOL のテンプレートの両方の権限で決まります（[第41章 2.5節](41-administrative-delegation.md#ch41-gpo-delegation)、[第43章 2.4節](43-gpmc.md#ch43-management-rights)）。評価 GPO can be modified by unprivileged accounts は、標準ユーザーが変更できる GPO を検出します[[27]](#ch63-ref-27)。ドメインや Domain Controllers OU にリンクした GPO を編集できる主体は、特に少なくします。
- **GPP のパスワード**：MS14-025 の更新より前に、基本設定でパスワードを配った GPO は、SYSVOL に `cpassword` を残していることがあります。ファイルはドメインのユーザーが読め、暗号化の鍵は公開されています。評価 Reversible passwords found in GPOs の是正は、該当の項目を GPO から消し、SYSVOL に残っていないことを確かめ、露出したパスワードを変更することです[[27]](#ch63-ref-27)。項目を消しても、すでに読まれたパスワードは無効になりません（[第56章 3.2節](56-group-policy-preferences.md#ch56-legacy-password-remediation)）。

<a id="ch63-guest-account" name="ch63-guest-account"></a>

#### 2.4.8 組み込みの Guest アカウント

組み込みの Guest は、無効のまま保ちます。有効だと、パスワードなしでの匿名のアクセスの足がかりになりえます。MDI の態勢の評価 Built-in Active Directory Guest account is enabled は、有効な Guest を無効にするよう示しています[[26]](#ch63-ref-26)。ベースラインも、セキュリティ オプション「Accounts: Guest account status」を無効（`0`）にします[[25]](#ch63-ref-25)。Microsoft の既定のアカウントの文書は、Guest を無効のままにし、システムのシャットダウンの権利やイベント ログの閲覧を与えないよう勧めています[[19]](#ch63-ref-19)。なお、`Guest` には既定で `PASSWD_NOTREQD`（`userAccountControl = 66082`）が付いているため、2.9節の弱いフラグの点検に現れますが、アカウントが無効のままなら直接の危険は小さく、残す理由を記録して管理します（フラグを外すときの注意は[4.5節](#ch63-observe-passwd-notreqd)）。

さらに詳しく：[3.3 ベースラインに入っていないもの](#ch63-bl-not-covered)、[3.5 進める順番](#ch63-bl-waves)

実機で確かめる：[4.2節](#ch63-observe-inventory)、[4.3節](#ch63-observe-not-delegated)、[4.4節](#ch63-observe-pre2000)、[4.5節](#ch63-observe-passwd-notreqd)

<a id="ch63-protocols" name="ch63-protocols"></a>

### 2.5 認証プロトコルを強化する

認証プロトコルの既定には、古いクライアントのために、署名や強い暗号を求めない設定が残っています。主な項目を強化する理由は、次のとおりです。

- LDAP の署名とチャネル バインディング、SMB 署名は、中継された NTLM 認証（NTLM リレー）が DC やサーバーに受け入れられるのを止めます（[第62章 3.3.2節](62-security-attacks-defense-tier-model.md#ch62-ntlm-relay-protocols)）。
- NTLM の制限と [Windows LAPS](../GLOSSARY.md#term-windows-laps)（Local Administrator Password Solution）は、盗んだハッシュやパスワードをほかの端末で使い回す横展開を止めます。
- RC4 の除去は、取得されたサービス チケットからパスワードを推測する攻撃を難しくします。
- [Netlogon](../GLOSSARY.md#term-netlogon) の[セキュア チャネル](../GLOSSARY.md#term-netlogon-secure-channel)と証明書の強い対応付けは、コンピューターやユーザーへのなりすましを止めます。

どの項目も、強制すると、対応していない相手の通信が止まります。先に記録で相手を調べ、相手を直してから強制します。項目ごとの勧める状態は、次の表のとおりです。

| 項目 | 勧める状態 | 詳しい章 |
|---|---|---|
| LDAP 署名 | DC で署名を必須にする。Windows Server 2025 の新しい展開では既定で必須 | [第18章 2.8節](18-ldap-security.md#ch18-policy-rollout)、[3.1節](18-ldap-security.md#ch18-server-defaults) |
| LDAP のチャネル バインディング | When supported で調べてから Always へ。SCT の GPO の値は Always（`2`） | [第18章 2.5節](18-ldap-security.md#ch18-cbt-policy) |
| NTLM の監査と制限 | 先に監査（ベースラインは監査を有効にする）、後から制限 | [第32章 2.7節](32-ntlm-authentication.md#ch32-audit-basics)、[3.5節](32-ntlm-authentication.md#ch32-restrict-ntlm)、[3.6節](32-ntlm-authentication.md#ch32-reduction-plan) |
| LM と NTLMv1（LAN Manager 認証レベル） | ベースラインの値は 5（NTLMv2 だけを受け付ける）。LM ハッシュは保存しない | [第32章 2.6節](32-ntlm-authentication.md#ch32-lm-levels) |
| Kerberos の RC4 | RC4 の例外を外し、AES だけにする | [第31章 2.13節](31-kerberos.md#ch31-encryption-basics)、[3.4節](31-kerberos.md#ch31-encryption-selection) |
| Netlogon のセキュア チャネル | RPC のシールを使う保護された通信（更新済みの DC では強制済み） | [第25章 2.4節](25-domain-join-secure-channel.md#ch25-secure-channel) |
| SMB 署名 | サーバーとクライアントの両方で署名を必須にする | [第62章 3.3.2節](62-security-attacks-defense-tier-model.md#ch62-ntlm-relay-protocols)、[第32章 3.3節](32-ntlm-authentication.md#ch32-relay-epa) |
| SMBv1 | サーバーとクライアントのドライバーを無効にする | [2.5.1節](#ch63-smbv1) |
| 証明書の強い対応付け | Full Enforcement（既定。互換モードへは戻せない） | [第58章 3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline) |
| パスワード ポリシー、細かい設定のパスワード ポリシー（FGPP）、Microsoft Entra Password Protection | ドメインの値を決め、特権アカウントには FGPP を使う。禁止パスワードの検査は全 DC で行う | [第30章 2.5節](30-passwords-secrets.md#ch30-domain-policy)、[2.6節](30-passwords-secrets.md#ch30-fgpp)、[3.2節](30-passwords-secrets.md#ch30-filters) |
| Windows LAPS | 端末ごとのローカル管理者と、DC の[ディレクトリ サービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）のパスワードを更新する | [第61章 2.1節](61-windows-laps.md#ch61-laps-platform) |

ドメインのパスワードとロックアウトの値は、SCT の Domain Security の GPO が設定します。最小長14文字、複雑さの要件、履歴24世代、ロックアウトのしきい値3回などで、パスワードの有効期間は含みません[[33]](#ch63-ref-33)。

Microsoft Entra のパスワード ポリシーの指針（最小8文字、複雑さを必須にしない、定期変更を強制しない）は、Microsoft Entra のポリシーの説明です[[34]](#ch63-ref-34)。オンプレミスの AD DS の長さの推奨として読まず、ドメインの値は Domain Security の GPO の値を出発点に決めます。

Windows LAPS は、OSConfig ではメンバー サーバー用のシナリオだけがあります[[6]](#ch63-ref-6)。DC の DSRM のパスワードは、第61章 2.1節のポリシーで構成します。Windows LAPS のパスワードを読める主体は、その端末の管理者と同じ能力を持つため、復号を許可する主体は Tier 0 として扱うグループに限ります（[第61章 2.2.3節](61-windows-laps.md#ch61-laps-storage-rights-3875786)、[第65章 2.3節](65-paw-build-example.md#ch65-s02-device)）。

<a id="ch63-smbv1" name="ch63-smbv1"></a>

#### 2.5.1 SMBv1

SMBv1 は、サーバーとクライアントの両方で無効にします。OSConfig の DC 用の一覧は、SMBv1 のサーバー（レジストリの `SMB1` を 0）とクライアントのドライバー（`MrxSmb10` の `Start` を 4、つまり無効）の両方を無効にし、クライアントのサービスの依存関係からも外します[[25]](#ch63-ref-25)。SCT の GPO にも、「Configure SMB v1 server」を無効にし、「Configure SMB v1 client driver」を有効にして「Disable driver (recommended)」を選ぶ設定があります[[33]](#ch63-ref-33)。クライアントの設定は、ポリシーを「Disabled」にするのではなく、有効にしてドライバーの無効を選びます。GPO の説明文が、「Disabled」を選ばないよう警告しています。

ベースラインは、あわせて SMB 3.0 以上を要求します。古い機器や Linux の Samba に影響します[[25]](#ch63-ref-25)[[6]](#ch63-ref-6)。無効にする前に、SMBv1 でしか接続できない機器を、機器の管理表から洗い出します。

<a id="ch63-protocols-order" name="ch63-protocols-order"></a>

#### 2.5.2 強化する順序と依存関係

項目は、次の表の順に進めます。先に要ることが済むまで、その項目を強制しません。

| 順 | 項目 | 先に要ること | 詳しい章 |
|---|---|---|---|
| 1 | 監査の有効化 | LDAP の診断レベル、NTLM の監査、Kerberos のチケットの成功の監査、SMB の監査を、強制の前に有効にする。監査の期間に、通常の処理のほか、月次の処理と復旧の処理を含める。記録が増えるので、診断レベルを上げる DC、期間、読む担当、戻す時期を先に決める | [第18章 2.8.2節](18-ldap-security.md#ch18-policy-rollout-steps) |
| 2 | 強制済みの項目の確認 | Netlogon のセキュア チャネル、証明書の強い対応付け（2025年2月の更新で既定が Full Enforcement になり、2025年9月以降の更新では互換モードへ戻せない）は、拒否の記録がないかを確かめる。Windows Server 2025 の DC では、NTLMv1 と DES が削除されている | 第25章 2.4節、第58章 3.1節 |
| 3 | LAN Manager 認証レベル | Windows Server 2022 以前の DC が残る環境で、NTLMv1 を使う機器と MS-CHAPv2 の経路を調べてから、レベルを 5 にする | 第32章 2.6節 |
| 4 | LDAP 署名 | 署名しないバインドの記録がなくなる | 第18章 2.8節 |
| 5 | LDAP のチャネル バインディング | Always にすると失敗する接続の記録がなくなる | 第18章 2.5節 |
| 6 | RC4 の除去 | RC4 のチケットを要求しているアカウントとサービスを洗い出す。AES の鍵がないアカウントのパスワードを変更し、Windows 以外のサービスの [keytab](../GLOSSARY.md#term-keytab) を更新する | [第31章 3.4.2節](31-kerberos.md#ch31-encryption-selection-2e91e90)、[第76章 3.4節](76-cloud-identity-migration.md#ch76-rc4-detection) |
| 7 | SMB 署名と SMBv1 | 署名に対応しない相手と、SMBv1 でしか接続できない機器を洗い出す。受信と送信の両方を点検する | [第62章 3.3.2節](62-security-attacks-defense-tier-model.md#ch62-ntlm-relay-protocols) |
| 8 | NTLM の制限 | 数週間の監査、原因ごとの分類、SPN やスクリプトなどの簡単な修正、段階的なブロックの試行、ベンダーとの調整 | 第32章 3.6節、[第76章 2.4.4節](76-cloud-identity-migration.md#ch76-gates-protocols) |
| ― | パスワード ポリシー、Windows LAPS | ほかの項目と独立に進められる。Microsoft Entra Password Protection の DC エージェントは全 DC に入れる | [第30章 3.2節](30-passwords-secrets.md#ch30-filters) |

順序の理由が分かりにくい項目は、次の4つです。

- LDAP の署名とチャネル バインディングは、守るセッションが違います。署名は TLS を使わない [SASL](../GLOSSARY.md#term-sasl) のセッションを、チャネル バインディングは TLS 上の SASL のセッションを守るので、片方を必須にしても、もう片方のセッションには適用されません（[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)）。両方を、署名、チャネル バインディングの順に進めます。
- RC4 の除去は、AES の鍵があることに依存します。AES の鍵がないアカウントに AES だけを指定すると、KDC がチケットの発行を拒否します。AD に AES の鍵があっても、Windows 以外のサービスの keytab に RC4 の鍵しかなければ、サービスがチケットを復号できません。RC4 のチケットは、発行に成功した記録に現れるので、成功の監査がないと洗い出せません。
- SMB 署名を必須にしても、LDAP や HTTP のエンドポイントは守られません。LDAP や HTTP のエンドポイントが署名を要求していなければ、署名なしの接続が残ります。
- NTLM の制限を最後にするのは、範囲が最も広いためです。DC の「Incoming NTLM traffic」を監査なしで拒否にすると、ドメインの参加が止まる例があります（第32章 3.5節）。NTLM の署名は、今後サーバーで既定で必須になる予定なので、先に監査で署名しない接続を見つけます（[第32章 3.2節](32-ntlm-authentication.md#ch32-session-security)）。

Microsoft Entra Password Protection を一部の DC だけに入れる構成は、試験用です。ポリシーを取得していない DC は、警告のイベントを残すだけで、パスワードを検査せずに受け付けます[[35]](#ch63-ref-35)。

強化する順序を[図63-7](#figure-63-ad-hardening-05)に示します。

<a id="figure-63-ad-hardening-05" name="figure-63-ad-hardening-05"></a>

![図63-7 認証プロトコルを強化する順序](../images/63-ad-hardening-05.png)

**図63-7**　認証プロトコルを強化する順序

[図63-7](#figure-63-ad-hardening-05)のとおり、認証プロトコルの強化は、8段階の順に進めます。最初に監査を有効にし、続いて強制済みの確認、LAN Manager 認証レベル、LDAP 署名、LDAP のチャネル バインディング、RC4、SMB、NTLM の順に強制します。RC4 の除去は AES の鍵の用意が前提になり、NTLM の制限は十分な期間の監査と依存の解消が前提になるため、依存関係を守って順に強制します。パスワード ポリシーと Windows LAPS はこれらに依存しないため、並行して進められます。

さらに詳しく：[3.4 導入の型](#ch63-bl-rollout)、[3.7 Windows Server 2025 で安全側に変わった既定](#ch63-bl-ws2025-defaults)、[3.8 設定値・既定値・上限の一覧](#ch63-bl-values)

実機で確かめる：[4.7 ベースラインとの差と、適用・解除による変化を確認する](#ch63-observe-baseline)

<a id="ch63-dc-protection" name="ch63-dc-protection"></a>

### 2.6 DC 自体を守る

DC が侵害されると、ディレクトリのデータベース全体と、そのディレクトリに管理されるすべてのシステムが危険にさらされます。DC の侵害の後にフォレストを信頼できる状態へ戻すには、既知の正常なバックアップからの復旧が必要で、攻撃者の準備によっては、数分から数時間で回復できない損害が出ます[[36]](#ch63-ref-36)。このため DC は、一般のサーバーとは別の、より厳しい基準で守ります。

DC を守る項目は、DC を外から内へ包む層に分かれます。層の重なりを[図63-8](#figure-63-ad-hardening-06)に示します。

<a id="figure-63-ad-hardening-06" name="figure-63-ad-hardening-06"></a>

![図63-8 DC を守る層](../images/63-ad-hardening-06.png)

**図63-8**　DC を守る層

[図63-8](#figure-63-ad-hardening-06)に示す5つの層を重ねて、DC への被害を抑えます。物理保護と仮想化基盤（[2.6.1節](#ch63-dc-physical)）、OS・Server Core・管理経路（[2.6.2節](#ch63-dc-os-admin-path)）、更新・構成管理の分離と導入ソフト（[2.6.3節](#ch63-dc-software)）で基盤を保護し、不要サービスの停止と LSA 保護（[2.6.4節](#ch63-dc-spooler)、[2.6.5節](#ch63-dc-lsa)）、アプリ制御・ファイアウォール・RODC（[2.6.6節](#ch63-dc-others)）を重ねます。セキュリティ ベースラインが配るのは OS の設定の一部に限られるため、物理保護や Server Core、管理経路、更新の別系統は本節の設計で補います。

<a id="ch63-dc-physical" name="ch63-dc-physical"></a>

#### 2.6.1 物理保護と仮想化基盤

物理の DC は、データセンターの一般のサーバーから分けた、専用のラックかケージに置きます。トラステッド プラットフォーム モジュール（TPM）を構成できるなら、DC のすべてのボリュームを BitLocker で保護します。ディスクを持ち出されても内容を読めず、ブート ファイルを改変する攻撃も、サーバーが回復モードで起動するので緩和できます[[36]](#ch63-ref-36)。

BitLocker を使えない構成があります。ソフトウェア RAID、SAS、SAN や NAS のストレージ、ダイナミック ボリュームです。可能なら、ローカル接続のストレージ（ハードウェア RAID は使えます）を選びます。BitLocker には、わずかな性能のオーバーヘッドがあります[[36]](#ch63-ref-36)。

支店の DC は、施錠した部屋に置けるかどうかで対応が分かれます[[36]](#ch63-ref-36)。

| 拠点の状況 | Microsoft が示す対応 |
|---|---|
| 物理の DC を置く（施錠できる） | TPM と BitLocker（サーバーのすべてのボリューム） |
| 物理の DC を置く（施錠した部屋に置けない） | RODC を検討する |
| 仮想の DC を置き、ほかの仮想マシン（VM）と別の物理ホストにできる | 別のホストで動かす |
| 仮想の DC を置き、ホストを分けられない | DC を動かすホストに TPM と BitLocker（可能ならすべてのホスト）。規模と物理の保護によっては RODC を検討する |
| 物理的に1台しか置けない遠隔の拠点 | 仮想化に対応したサーバーを置いてすべてのボリュームを BitLocker で保護し、1つの VM を RODC に、ほかのサーバーを別の VM にする |

仮想の DC は、ほかの VM とは別の物理ホストで動かします。仮想化基盤の管理者は、ゲスト OS にログオンしなくてもディスクとメモリーを扱えるので、DC の管理者と同じ扱いにします（[第26章 2.9節](26-virtualized-domain-controllers.md#ch26-hypervisor-trust)）。Microsoft は、ほかの仮想化基盤を使っている組織にも、DC を Windows Server の Hyper-V に置くことを検討するよう勧めています。攻撃面が小さく、DC と同じ管理で運用できるためです。System Center Virtual Machine Manager を使う場合は、DC のホストと DC を、許可した管理者へ委任します。仮想の DC のストレージは分け、ストレージの管理者に VM のファイルを見せません。重要度の低い VM と同じホストに置くなら、職務の分離を強制するシールドされた VM を検討します[[36]](#ch63-ref-36)。

<a id="ch63-dc-os-admin-path" name="ch63-dc-os-admin-path"></a>

#### 2.6.2 OS、Server Core、管理経路

すべての DC は、組織でサポートされる最新の Windows Server で動かします。古い OS の DC が残るドメインとフォレストでは、新しい機能の一部が使えないので、古い DC の廃止を優先します[[36]](#ch63-ref-36)。

Server Core は、Microsoft が推奨する構成です（必須ではありません）。運用と管理はすべて、PAW などの保護された端末からリモートで行います。攻撃面が減り、性能が上がり、人的なミスも減ります。DC の上で GUI の道具を直接使う運用は止まるので、リモート管理の経路を先に用意します[[36]](#ch63-ref-36)。

管理経路は、次の4点で制限します[[36]](#ch63-ref-36)。

| 対象 | 勧める状態 | 設定する場所 |
|---|---|---|
| リモート デスクトップ プロトコル（RDP）の接続元 | DC を置くすべての OU にリンクした GPO で、承認したユーザーとシステム（踏み台サーバーなど）だけに許可する | ユーザー権利の割り当てと Windows Defender ファイアウォールの組み合わせ |
| Web ブラウザー | DC で使わない。ポリシーと技術的な制御で起動を制限する | [AppLocker](../GLOSSARY.md#term-applocker)、「ブラックホール」プロキシ、ファイアウォール |
| インターネットへの送信接続 | 境界のファイアウォールで遮断する。サイト間の通信は、AD のファイアウォールの構成ガイド（KB 179442）に従って許可する | 境界のファイアウォール |
| 管理端末 | DC の管理は、DC と同じ水準で保護した端末から行う | PAW（[第60章 2.2節](60-privileged-access.md#ch60-trusted-admin-workstations)、構築例は[第65章](65-paw-build-example.md#ch65-overview)） |

RDP の制限を GPO で配ると、設定が回避されても、次の[グループ ポリシー](../GLOSSARY.md#term-group-policy)の更新で元に戻ります[[36]](#ch63-ref-36)。この制限を入れると、管理者が手元の端末から DC へ直接接続する運用は止まります。

DC の OU に置くログオンの権利は、メンバー サーバーやワークステーションの OU とは違います。DC では、ローカル ログオンとリモート デスクトップ サービスを使ったログオンを Administrators に許可します。拒否の権利のうち DC の OU に置くのは、組み込みの Administrator の4つの拒否だけで、Enterprise Admins と Domain Admins の拒否は DC には当てません（[2.3節](#ch63-logon-restriction)）。

ブラウザーを禁じるのは、実際に使われているためです。Microsoft が数千台の DC を分析した結果、特権ユーザーが DC からイントラネットとインターネットを閲覧していた例が多くありました[[36]](#ch63-ref-36)。

インターネットの遮断には、Microsoft の文書が挙げる例外があります。ハイブリッドの環境では、MDI のセンサーを DC に入れ、プロキシと特定のエンドポイントを経由した一方向の接続で、クラウドの保護につなぎます。オンプレミスだけで運用する要件がある組織は、この例外を置かず、DC のインターネット通信を全面的に制限します[[36]](#ch63-ref-36)。Microsoft Entra Password Protection も、DC をインターネットへ直接は接続させません。DC にはエージェントだけを入れ、[Microsoft Entra ID](../GLOSSARY.md#term-entra-id) との中継は、ドメインに参加した別のコンピューターのプロキシ サービスが行います[[35]](#ch63-ref-35)（[第30章 3.2節](30-passwords-secrets.md#ch30-filters)）。

<a id="ch63-dc-software" name="ch63-dc-software"></a>

#### 2.6.3 更新と構成管理の分離、DC 上のソフトウェア

DC などの重要な基盤は、一般の Windows 環境とは別の系統で、更新し、構成を管理します。すべてのコンピューターを管理する構成管理の基盤が侵害されると、その配下の DC まで侵害や破壊に使われるためです。Microsoft は、DC、証明機関、管理用のホストを、一般の管理基盤とは別の配布基盤で更新するよう勧めています。専用の Windows Server Update Services（WSUS）サーバーと GPO で足り、手動の更新手順は勧められていません[[36]](#ch63-ref-36)[[24]](#ch63-ref-24)（更新を当てる順序は[第68章 3.1節](68-routine-operations.md#ch68-patching-and-enforcement)）。

DC では、DC の機能か DC の保護に必要でないソフトウェアを動かしません。標準のビルドに入っているだけのアプリケーションとユーティリティも入れません。ソフトウェアが増えると、開くポート、強い権限のサービス アカウント、DC に接続できる利用者が増えます。実際の侵害でも、DC の上にすでにあった道具が、AD のデータベースの改変に使われました[[23]](#ch63-ref-23)。AD CS を DC に入れることも勧められていません[[37]](#ch63-ref-37)。Microsoft は、DC 上のアプリケーションを減らし、不要なものは削除し、必要なものは DC 以外へ移すことを、優先度の高い推奨に挙げています[[8]](#ch63-ref-8)。

DC の上で動くエージェント（監視、バックアップ、構成管理、エンドポイントの検出と対応の EDR）は、SYSTEM の権限でコードを実行できます。そのため、エージェントを配る基盤も、DC と同じ水準で守る対象になります（[2.7.1節](#ch63-control-plane-systems)）。

<a id="ch63-dc-spooler" name="ch63-dc-spooler"></a>

#### 2.6.4 Print Spooler

DC の Print Spooler サービス（`Spooler`）は、DC を印刷サーバーとして使っていなければ無効にします。認証済みの利用者は DC の Print Spooler に接続でき、通知先を非制約委任のシステムへ向けさせると、DC のコンピューター アカウントの資格情報が露出しえます。MDI の態勢の評価 Disable Print spooler service on domain controllers は、DC と AD の管理端末で、このサービスを GPO で無効にするよう勧めています[[26]](#ch63-ref-26)。OSConfig の DC 用の一覧も、サービスを無効（スタートアップの種類 4）にします[[25]](#ch63-ref-25)。

一方で、DC のサービスを止めない扱いもあります。Windows Server のサービスの無効化の指針（Windows Server 2016 向け）は、Print Spooler を「印刷サーバーでも DC でもなければ無効にしてよい」としていて、DC の Print Spooler は無効にしてよい対象に入れていません[[38]](#ch63-ref-38)。SCT の DC 用の GPO も、サービスを無効にせず、プリンターの RPC（送信側は RPC over TCP と認証、受け付け側は RPC over TCP と Negotiate）と、ドライバーのインストールを管理者に限る設定で強化します[[33]](#ch63-ref-33)。MDI は、無効にしたときの代償として、AD から古い印刷キュー オブジェクトを自動で削除する処理（プリンターの刈り込み）が止まることを挙げています[[26]](#ch63-ref-26)。

Print Spooler を無効にしても、強制認証に使えるインターフェイスはほかにも残ります。中継された認証を受ける側の保護（[2.5節](#ch63-protocols)）も、あわせて進めます（[第62章 3.3.1節](62-security-attacks-defense-tier-model.md#ch62-ntlm-coercion)）。

判断は、DC が印刷に関わっているかで分かれます。印刷サーバーとして使い続ける DC について、MDI は、Print Spooler の悪用の警告の予防として、CVE-2021-34527 の更新を DC に最優先で適用するよう案内しています[[39]](#ch63-ref-39)。

| DC の使われ方 | 判断 | 代償と、あわせて行うこと |
|---|---|---|
| 印刷サーバーとして使っていない | 無効にする | その DC から印刷できなくなる。古い印刷キュー オブジェクトの自動の削除が止まるので、定期的に削除する。SCT の GPO だけを当てた DC ではサービスが動いたままなので、別の GPO で無効にする |
| 印刷サーバーとして使っている | 止めずに設定を厳しくする。印刷の役割を DC 以外へ移す計画を立てる | SCT の GPO の RPC とドライバーの設定を当て、更新を最優先で当てる |

<a id="ch63-dc-lsa" name="ch63-dc-lsa"></a>

#### 2.6.5 LSA の保護と Credential Guard

ローカル セキュリティ機関（LSA）の保護は DC でも有効にし、Credential Guard は DC では有効にしません。2つは別の機能です。仕組みと守る範囲は[第33章 3.2節](33-interactive-logon.md#ch33-credential-protection)にあります。

Microsoft の DC 用のベースラインは、DC で LSA の保護を有効にします。SCT の DC 用の GPO は「Configures [LSASS](../GLOSSARY.md#term-lsass) to run as a protected process」を「Enabled with UEFI Lock」にし、OSConfig の DC 用の一覧も同じ設定を `1` か `2` で要求します[[33]](#ch63-ref-33)[[25]](#ch63-ref-25)。あわせて、DC ではカスタムのセキュリティ サポート プロバイダー（SSP）と認証パッケージ（AP）の LSASS への読み込みも無効にします。サーバーでは自動では有効にならないので、構成していない DC では、この保護は動いていません（Windows Server 2025 の DC の例は[第33章 3.2.1節](33-interactive-logon.md#ch33-observe-credential-protection)）。

DC に当てる前に、監査モードで試します。保護を有効にすると、Microsoft の署名がない LSA のプラグイン（スマート カードのドライバー、暗号のプラグイン、パスワード フィルターなど）は読み込まれません。監査モードは、読み込みに失敗するはずのプラグインを、止めずに記録します[[40]](#ch63-ref-40)。Windows Server 2025 の DC で確かめると、監査モードの値（`IFEO\LSASS.exe` の `AuditLevel = 8`）は既定で設定されています。既定で設定されていない OS では、監査モードを有効にして再起動してください（[4.8節](#ch63-observe-lsa)）。DC にパスワード フィルターや他社の認証の部品を入れている場合は、記録に出たものを、署名されたものへ入れ替えてから有効にします。有効にするには再起動が要ります。

UEFI ロックを使うかどうかも、強制の前に決めます。

> [!CAUTION]
> UEFI ロック付き（値 `1`）で LSA の保護を有効にすると、設定がファームウェアの UEFI 変数に保存され、レジストリやポリシーを戻しても無効になりません。解除には専用の道具が要ります[[40]](#ch63-ref-40)。Microsoft は、UEFI ロックについて、一部のハードウェアで使えない、元に戻しにくい、性能や安定性に影響しうる、という注意も挙げています[[41]](#ch63-ref-41)。

UEFI ロックなしの設定（値 `2`、ポリシーの「Enabled without UEFI Lock」）は Windows 11 バージョン 22H2 以降で文書化されています[[40]](#ch63-ref-40)。Windows Server の DC で採用する場合は、本番へ展開する前に試験用の DC へ設定して再起動し、System ログに Wininit イベント `12`（`LSASS.exe was started as a protected process with level: 4.`）が記録されることを確認します（[4.8節](#ch63-observe-lsa)）。

Credential Guard を DC で有効にしないのは、DC に追加の保護を与えず、アプリケーションの互換性の問題を起こしうるためです。AD のデータベースも保護しません。Windows Server 2025 で既定で有効になるのは、要件を満たすドメイン参加のサーバーのうち、DC 以外です[[42]](#ch63-ref-42)。SCT の配布物でも、Credential Guard を有効にする GPO はメンバー サーバー用だけです[[33]](#ch63-ref-33)。

Print Spooler、LSA の保護、Credential Guard の DC での扱いの違いを[図63-9](#figure-63-ad-hardening-14)に示します。

<a id="figure-63-ad-hardening-14" name="figure-63-ad-hardening-14"></a>

![図63-9 DC の秘密を守る3つの対策](../images/63-ad-hardening-14.png)

**図63-9**　DC の秘密を守る3つの対策

[図63-9](#figure-63-ad-hardening-14)のとおり、Print Spooler は印刷用途がなければ無効にし、LSA の保護は監査モードで未署名プラグインの有無を確かめてから有効にする一方、Credential Guard は DC では有効にしません。導入前にそれぞれの副作用（古い印刷キューの自動削除の停止、未署名プラグインの読み込み失敗、互換性への影響）を把握してから適用します。

<a id="ch63-dc-others" name="ch63-dc-others"></a>

#### 2.6.6 アプリケーション制御、ファイアウォール、RODC

アプリケーション制御は、DC の上で動く実行ファイルとスクリプトを、承認したものに制限します。Microsoft は、DC、管理用のホスト、そのほかの重要なシステムで、アプリケーションの許可リストを使うことを勧めています[[9]](#ch63-ref-9)。許可リストは、監査で DC の上で動いているものを調べてから強制します（[第50章 2.5節](50-application-control.md#ch50-audit-to-enforce)）。

Windows Defender ファイアウォールは無効にしません。役割を追加すると、必要な規則が自動で構成されます[[23]](#ch63-ref-23)。ベースラインは、DC のファイアウォールをすべてのプロファイルで有効にします[[25]](#ch63-ref-25)。DC の通信に必要なポートは[第9章 2.4節](09-network-firewall-architecture.md#ch09-basics-placement)、既定の規則と IPsec との関係は[第9章 3.3節](09-network-firewall-architecture.md#ch09-details-host-fw-ipsec)にあります。

物理の保護が弱い拠点には、RODC を置く選択肢があります。RODC は、パスワードを複製する範囲を決められるので、盗まれた場合の影響の範囲も決まります（[第16章 2.4節](16-read-only-domain-controllers.md#ch16-prp)、[第16章 2.9節](16-read-only-domain-controllers.md#ch16-compromise-radius)）。書き込みを伴う処理と一部のアプリケーションは、RODC だけの拠点では動きません。

さらに詳しく：[3.2 DC 用のベースラインが設定する主な値](#ch63-bl-dc-values)、[3.3.1 DC 用の仮想化ベースのセキュリティの GPO](#ch63-bl-not-covered-cg)、[3.4 導入の型](#ch63-bl-rollout)

実機で確かめる：[4.6 DC の Print Spooler を止める前後の応答を確認する](#ch63-observe-spooler)、[4.8 LSA の保護の監査モードと有効化を確認する](#ch63-observe-lsa)

<a id="ch63-control-plane-trust" name="ch63-control-plane-trust"></a>

### 2.7 DC 以外のコントロール プレーンと信頼

DC の設定を強化しても、DC の認証や秘密を制御できる別のシステムが弱ければ、DC が侵害されたのと同じ結果になります。信頼する相手のフォレストやドメインも、設定によっては同じ経路になります。

<a id="ch63-control-plane-systems" name="ch63-control-plane-systems"></a>

#### 2.7.1 DC を制御できるシステム

AD CS、ID の同期サーバー、バックアップ、仮想化基盤、監視や配布の基盤は、DC と同じ水準で守ります。Tier モデルでは、どれも Tier 0 に入ります（[次の章 1.5節](64-tier-model.md#ch64-administrative-boundaries-42f5004)）。DC と、DC を制御できるシステムの関係を[図63-10](#figure-63-ad-hardening-07)に示します。

<a id="figure-63-ad-hardening-07" name="figure-63-ad-hardening-07"></a>

![図63-10 DC を制御できるシステム](../images/63-ad-hardening-07.png)

**図63-10**　DC を制御できるシステム

[図63-10](#figure-63-ad-hardening-07)に挙げた周辺システムは、それぞれ異なる経路で DC を制御できます。AD CS は任意のアカウントへの証明書発行、Entra Connect は[ディレクトリの複製](../GLOSSARY.md#term-ad-replication)、バックアップ基盤は秘密を含む復元の経路、仮想化基盤はホスト側からのディスクとメモリーの操作、監視・配布基盤は SYSTEM 権限でのコード実行を通じて DC に影響します。いずれも DC 自体と同等のコントロール プレーンであるため、システムごとに次の表の項目を強化します。

| 対象 | 強化する項目 | 詳しい章 |
|---|---|---|
| AD CS（証明機関のサーバー） | 証明機関の役割の権限、証明書テンプレートの権限、登録エンドポイントの保護、ローカル管理者の削減 | [第57章 3.3.2節](57-certificate-services.md#ch57-transport-permissions-299afb4)、[第62章 3.3.3節](62-security-attacks-defense-tier-model.md#ch62-ntlm-adcs-esc8)、[第62章 3.5.3節](62-security-attacks-defense-tier-model.md#ch62-replication-and-pki-568b1bb) |
| Microsoft Entra Connect（同期サーバー） | コネクタ アカウントの権限とパスワード、Seamless SSO のアカウントの保護 | [第73章 3.1節](73-hybrid-identity-entra-connect.md#ch73-connector-staging) |
| バックアップ基盤 | 取得と復元ができる管理者と経路の限定、変更できない保存先 | [第68章 2.1節](68-routine-operations.md#ch68-daily-ops) |
| 仮想化基盤 | ホストとストレージの管理者の限定（[2.6.1節](#ch63-dc-physical)） | [第26章 2.9節](26-virtualized-domain-controllers.md#ch26-hypervisor-trust) |
| 監視・配布の基盤とエージェント | 一般の基盤と別の系統にする。サービス アカウントを高特権のグループに入れない | [第60章 2.1節](60-privileged-access.md#ch60-privileged-control-plane) |

AD CS は、任意の AD アカウントに対応付く証明書を発行しえます。そのため、証明機関（[CA](../GLOSSARY.md#term-ca)）の役割の権限（Manage CA、Issue and Manage Certificates）を特権のない主体に与えず、証明書テンプレートの所有者、ACL、登録の権限を制限します。Web 登録のエンドポイントで NTLM を許す場合は、HTTPS と認証の拡張保護（EPA）を強制し、RPC の登録インターフェイスでは暗号化を強制します。証明機関のサーバーのローカル管理者も減らし、DC には同居させません[[43]](#ch63-ref-43)[[37]](#ch63-ref-37)。

Microsoft Entra Connect の AD DS コネクタ アカウントは、ディレクトリの変更を複製する権限を持ちます。コネクタ アカウントを Enterprise Admins や Domain Admins にせず、[パスワード ハッシュ同期](../GLOSSARY.md#term-phs)を使わないなら複製の権利を外します。コネクタ アカウントと Seamless SSO のアカウントは、特権のない主体が変更できないようにし、パスワードを期限内に変えます[[44]](#ch63-ref-44)。

バックアップ基盤は、認証データベースと過去の秘密を含む [System State](../GLOSSARY.md#term-system-state) を取得し、復元できます。そのため、取得と復元ができる管理者と経路を、DC の管理者と同じ扱いにします。AD のバックアップは、変更できない保存先に定期的に取ります[[8]](#ch63-ref-8)。

監視や配布の基盤は、DC にエージェントを入れているかぎり、DC の上で SYSTEM の権限のコードを実行できます。EDR、構成管理、更新の配布の基盤は、一般の基盤と別の系統にします（[2.6.3節](#ch63-dc-software)）。基盤のサービス アカウントを、高特権のグループに入れる設計も避けます[[13]](#ch63-ref-13)。

MDI のセンサーは、DC に加えて、AD CS、Microsoft Entra Connect、Active Directory フェデレーション サービス（AD FS）のサーバーにも入れます。センサーのないサーバーは、態勢の評価で指摘されます[[26]](#ch63-ref-26)。AD CS では、証明書テンプレートの評価は AD CS があれば使えますが、証明機関の評価は、AD CS のサーバーにセンサーを入れた場合だけ表示されます[[7]](#ch63-ref-7)。

Microsoft は、Tier モデルの考え方をハイブリッドの環境とクラウドへ広げたものを、エンタープライズ アクセス モデルとして示し、移行の優先順位を RaMP にまとめています[[8]](#ch63-ref-8)。両者の位置づけと項目の整理は、[第73章 2.8節](73-hybrid-identity-entra-connect.md#ch73-eam-ramp)にあります。

<a id="ch63-trust-hardening" name="ch63-trust-hardening"></a>

#### 2.7.2 信頼の設定

ほかのフォレストやドメインとの信頼は、相手の管理者を、自分のリソースに対してどこまで信頼するかを決める設定です。相手が主張する SID を境界で落とす [SID フィルタリング](../GLOSSARY.md#term-sid-filtering)には、外部信頼の検疫（quarantine）と、フォレスト信頼の境界の規則の2つがあり、設定も既定も別です（[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)）。強化する設定は次の5つです。

| 設定 | 既定値 | 勧める状態 | 厳しくすると止まるもの |
|---|---|---|---|
| 外部信頼の検疫（`netdom trust` の `/quarantine`） | 新しく作った外部信頼は有効（直接信頼した相手のドメインの SID だけを通す） | 有効のまま使う | 相手のドメイン以外の SID（SID 履歴など）によるリソースへのアクセス |
| フォレスト信頼の SID フィルタリング | 新しく作ったフォレスト信頼は適用（相手のフォレストのドメインの SID だけを通す）。`Get-ADTrust` の `SIDFilteringQuarantined` が False でも働く | 適用したまま使う | 自分のフォレストの SID や第三のフォレストの SID の持ち込み |
| SID 履歴の許可（`/enablesidhistory`。発信のフォレスト信頼だけ） | 無効 | 相手のフォレストの管理者を信頼できる移行の期間だけ有効にし、移行が終わったら無効へ戻す | 移行したアカウントの、SID 履歴によるリソースへのアクセス |
| [選択的認証](../GLOSSARY.md#term-selective-authentication) | 無効（フォレスト全体の認証。外部信頼ではドメイン全体の認証） | 発信のフォレスト信頼と外部信頼で有効にし、認証を許す利用者とサーバーの組を個別に許可する | 許可していない利用者の、信頼を越えた認証（エラー 1935） |
| TGT の委任（`EnableTGTDelegation`） | 無効（2019年5月と7月の更新以降、新しい信頼と既存の信頼の両方） | 無効のまま使う | 信頼の向こうにある、非制約委任のサービス。制約付き委任は影響を受けない |

既定値と境界の規則は、第29章 3.1.3節、[第29章 2.7.1節](29-trusts.md#ch29-authentication-and-resource-access-6bd71e5)、[第29章 3.4節](29-trusts.md#ch29-version-differences)の説明のとおりです。信頼は、作った時期や後からの変更で値が違うことがあるので、`Get-ADTrust` と `netdom trust` で現在の値を読みます（[第29章 2.8.3節](29-trusts.md#ch29-trust-lifecycle-ecbdba3)）。

TGT の委任には、次の制約があります。検疫が有効な信頼では、TGT の委任を有効にできません。TGT の委任を有効にする場合は、リスクを下げるために Credential Guard の有効化も勧められています[[30]](#ch63-ref-30)。無効にしたことで影響を受けるサービスは、DC のイベント 4768、4769、4770 の `TargetDomainName` と、信頼を越える非制約委任のサービス アカウントの一覧から調べます[[30]](#ch63-ref-30)。4769 と 4770 は成功の監査で記録されるので、調べる間は Kerberos Service Ticket Operations の成功の監査を有効にします。

認証要求の対象の検証（`netdom trust` の `/authtargetvalidation`）を無効にすると、相手のフォレストからのリスクが高まるので、必要な場合に限ります[[45]](#ch63-ref-45)。信頼を作れるグループにも注意します。Incoming Forest Trust Builders は、TGT の委任を許す着信の信頼を作れるので、メンバーを調べます[[37]](#ch63-ref-37)。

上の5つの設定は、既定のまま保つ項目と運用で切り替える項目に分かれます。外部信頼の検疫、フォレスト信頼の SID フィルタリング、TGT の委任は既定のまま安全側を保つ一方、SID 履歴の許可は移行期間に限定して有効化し、選択的認証は認証を許す利用者とサーバーの組を個別に許可する運用へ切り替えます。

さらに詳しく：[3.5 進める順番](#ch63-bl-waves)

<a id="ch63-monitoring" name="ch63-monitoring"></a>

### 2.8 監視と評価を続ける

強化した設定は、新しい設定の追加や例外の積み重ねで少しずつずれます。ずれを見つける手段は、監査、評価の道具、定期の点検の3つです。

<a id="ch63-monitoring-audit" name="ch63-monitoring-audit"></a>

#### 2.8.1 監査ポリシー

監査は、従来の9つのカテゴリではなく、[高度な監査ポリシー](../GLOSSARY.md#term-advanced-audit-policy)のサブカテゴリで設定します。セキュリティ オプションの「Audit: Force audit policy subcategory settings (Windows Vista or later) to override audit policy category settings」を有効にします。これにより、従来のカテゴリの設定によるサブカテゴリの上書きを防ぎます。現在の実効値は `auditpol /get /category:*` で確かめます。GPO の表示は、実効の監査ポリシーと合わないことがあります[[21]](#ch63-ref-21)。サブカテゴリごとの推奨と記録の読み方は、[第67章 2.1節](67-security-audit-logs.md#ch67-subcategories)にあります。

強化した設定を監視するときは、次の点に注意します。

- Directory Service Access の成功の監査は記録が多いので、成功を取る DC と、対象のオブジェクトの[システム アクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）を決めて有効にします[[21]](#ch63-ref-21)（[第67章 3.3節](67-security-audit-logs.md#ch67-sacl-design)）。
- 特権グループ（Administrators、Domain Admins、Enterprise Admins、Schema Admins）のプロパティとメンバーシップの変更、特権アカウントの ［アカウント］タブの属性（`cn`、`name`、`sAMAccountName`、`userPrincipalName`、`userAccountControl`）の変更、無効にしてある特権アカウントの有効化を、アラートの対象にします[[21]](#ch63-ref-21)。
- アラートは、1回の発生で調べるものと、基準を超えて積み上がったときに調べるものに分けます。Domain Admins のログオン先を DC に限っているなら、一般の端末へのログオンは1回で調査の対象です。Audit Special Logon のイベント 4964 で見つけやすくなります[[46]](#ch63-ref-46)。

Microsoft のイベントの一覧で重要度が High のものに、4719（システムの監査ポリシーの変更）、4765（SID 履歴の追加）、4794（DSRM の設定の試行）、4964（特別なグループが新しいログオンに割り当てられた）があります。1102（監査ログの消去）は Medium to High です。High は、1回でも調べます。この一覧のイベントには、監査の設定が未構成のままだと記録されないものがあります。4964 は、特別なグループの登録も要ります。構成を確かめてから、アラートにします[[47]](#ch63-ref-47)。

<a id="ch63-monitoring-assessment" name="ch63-monitoring-assessment"></a>

#### 2.8.2 攻撃経路の評価の道具

BloodHound や PingCastle のような評価の道具は、AD の中の権限と委任の関係を読み取り、特権への経路と弱い設定を一覧にします（[第62章 2.5節](62-security-attacks-defense-tier-model.md#ch62-assessment-tools)）。設定を強化した効果は、設定を変える前と後に同じ道具で測り、経路の数が減ったかで確かめます。

<a id="ch63-monitoring-mdi" name="ch63-monitoring-mdi"></a>

#### 2.8.3 態勢の評価による繰り返しの点検

MDI の態勢の評価は、AD の構成の不備を点検し、是正の手順を示します。カテゴリと、本章の節の対応は次のとおりです[[7]](#ch63-ref-7)。

| カテゴリ | 評価が見るもの | 本章の節 |
|---|---|---|
| Identity infrastructure | Print Spooler、ドメインの構成（LDAP 署名、MachineAccountQuota）、センサーのないサーバー、組み込みの Guest | [2.4節](#ch63-directory-config)、[2.5節](#ch63-protocols)、[2.6節](#ch63-dc-protection) |
| Accounts | 委任、アカウント フラグ、SID 履歴、krbtgt、複製の権利、特権グループと Operators のグループ、AdminSDHolder | [2.2節](#ch63-reduce-privilege)、2.4節 |
| Certificates | 証明書テンプレートの権限と所有者、証明機関の ACL と設定、登録エンドポイントの保護 | [2.7節](#ch63-control-plane-trust) |
| Group policy | GPO の編集権限、GPO によるローカル グループへの割り当て、GPO に残るパスワード | 2.4節 |
| Hybrid security | Microsoft Entra Connect のコネクタ アカウントと Seamless SSO のアカウント | 2.7節 |

評価は、次のように繰り返しの点検へ組み込みます。

1. 評価の結果を、日付を付けて保存し、前回との差を見ます。新しく現れた項目は、新しいリスクが増えた印です。
2. センサーのないサーバー（Unmonitored domain controllers、AD CS、AD FS、Microsoft Entra Connect）の指摘を最初に直します。評価の前提が欠けているためです。
3. 指摘された項目は、新しいリスクを増やす設定（MachineAccountQuota、委任、アカウント フラグ）を先に、たまったアカウントや権限の整理を後に並べます。どの項目も、測る、監査で影響を調べる、一部で試す、強制、の順に進めます。
4. 評価のしきい値を、運用の周期と取り違えないようにします。評価が指摘する基準は、krbtgt のパスワードの最終設定が180日超、DC のコンピューター アカウントのパスワードが45日超、特権グループの休眠した機密アカウントが180日、ログオンのない一般アカウントが90日、Microsoft Entra Connect のコネクタ アカウントが90日、LAPS の管理するパスワードが60日超です[[14]](#ch63-ref-14)[[26]](#ch63-ref-26)[[44]](#ch63-ref-44)。特権グループの180日は、週次の一般アカウントの棚卸しで使う90日の基準（[第68章 2.2節](68-routine-operations.md#ch68-weekly-ops)）とは対象が異なります。変更の周期は、基準に掛からないように組織で決めます。
5. LM ハッシュや NTLMv1 のような古い方式の利用は、評価に出るのを待たず、[2.9節](#ch63-observations)のコマンドと第32章の確認で直接測ります。

MDI の適用範囲とセンサーの要件は[第62章 2.3.2節](62-security-attacks-defense-tier-model.md#ch62-detection-and-correlation-5016caa)、評価の画面と読み方は[第76章 4.3節](76-cloud-identity-migration.md#ch76-observe-assessments)にあります。

<a id="ch63-monitoring-routine" name="ch63-monitoring-routine"></a>

#### 2.8.4 定期の点検

定期の点検は、周期ごとに確かめる項目を決めて続けます。

| 周期 | 確かめること | 詳しい節 |
|---|---|---|
| 週次 | 特権グループの変更と、アカウントの棚卸し（退職者、休眠、無期限のパスワード） | [第68章 2.2節](68-routine-operations.md#ch68-weekly-ops) |
| 月次 | 更新の適用、構成のずれ、定期の態勢の評価 | [第68章 2.3節](68-routine-operations.md#ch68-monthly-ops) |
| 評価のたび | 評価の道具の結果の読み方と優先順位 | [第68章 3.3節](68-routine-operations.md#ch68-assessment-triage) |

Microsoft は、所有者のいないユーザーを毎日抽出して調べる運用と、新しいアカウントの作成を所有者へ通知する運用も示しています。攻撃者が作る、正規に見えるアカウントを見つけやすくなります[[48]](#ch63-ref-48)。

監査から評価、是正、再測定までの点検サイクルを[図63-11](#figure-63-ad-hardening-15)に示します。

<a id="figure-63-ad-hardening-15" name="figure-63-ad-hardening-15"></a>

![図63-11 監視と評価の点検サイクル](../images/63-ad-hardening-15.png)

**図63-11**　監視と評価の点検サイクル

[図63-11](#figure-63-ad-hardening-15)のとおり、監査による記録、攻撃経路の評価、MDI の態勢評価で現状のずれをつかみ、導入の型に沿って是正したうえで、同じ道具で再測定して経路が減ったかを確認します。一度強化して終わりにせず、定期の点検に組み込んで設定のずれを継続的に検出します。

さらに詳しく：[3.2.4 監査のサブカテゴリ](#ch63-bl-dc-audit)、[3.4 導入の型](#ch63-bl-rollout)、[3.6 例外の管理とよくある失敗](#ch63-bl-exceptions)

<a id="ch63-observations" name="ch63-observations"></a>

### 2.9 状態の確認に使う値とコマンド

次の表は、層ごとに、現在の状態を読み取る1行のコマンドです。すべて読み取りだけで、状態を変えません。名前は例で、DC を `dc01`、ドメインを `ad.example.com`（識別名（[DN](../GLOSSARY.md#term-dn)）は `DC=ad,DC=example,DC=com`）としています。実行には、リモート サーバー管理ツール（RSAT）の ActiveDirectory モジュールと、対象への読み取りの権限が要ります。レジストリ、サービス、イベントの値は、DC の上で実行するか、`Invoke-Command -ComputerName dc01 -ScriptBlock { <コマンド> }` の中に入れて実行します。Print Spooler の行だけは、コマンドの `-ComputerName` で DC を指定しています。

| 層 | 測るもの | コマンド | 見方 |
|---|---|---|---|
| 特権 | 特権グループの実効のメンバー | `foreach ($g in 'Domain Admins', 'Enterprise Admins', 'Administrators', 'Schema Admins') { "== $g"; Get-ADGroupMember -Identity $g -Recursive -Server dc01 }` | 勧める状態では、日常のメンバーがいない。例外は、保護した組み込みの Administrator（[2.2節](#ch63-reduce-privilege)） |
| アカウント | 認証を弱くするフラグ（パスワード不要、可逆暗号化、DES のみ、事前認証なし）を持つユーザー | `Get-ADUser -LDAPFilter '(&(userAccountControl:1.2.840.113556.1.4.804:=6291616)(!(userAccountControl:1.2.840.113556.1.4.803:=2048)))' -Properties userAccountControl` | 信頼アカウントは、フィルターで除いてある。結果に出たアカウントを1件ずつ、`Enabled` と使い道で判断する。組み込みのアカウントが出ることがある（[2.4.4節](#ch63-account-flags)） |
| アカウント | パスワードの期限がない（`DONT_EXPIRE_PASSWORD`）ユーザー | `Get-ADUser -LDAPFilter '(userAccountControl:1.2.840.113556.1.4.803:=65536)' -Properties userAccountControl` | 結果に特権アカウントとサービス アカウントが含まれていないかを見る。組み込みのアカウントが出ることがある |
| アカウント | 特権の印（`adminCount=1`）があり、委任不可のフラグがないユーザー | `Get-ADUser -LDAPFilter '(&(adminCount=1)(!(userAccountControl:1.2.840.113556.1.4.803:=1048576)))' -Properties adminCount, userAccountControl` | 勧める状態では、現在の特権アカウントが出なくなる。過去に特権だったアカウントに残る `adminCount` や、委任不可のフラグを持たない `krbtgt` も結果に出る |
| アカウント | 特権の印があり、SPN を持つユーザー | `Get-ADUser -LDAPFilter '(&(adminCount=1)(servicePrincipalName=*))' -Properties servicePrincipalName` | 勧める状態では、`krbtgt`（`kadmin/changepw`）だけになる（[第20章 3.1.3節](20-service-publication-spn.md#ch20-observe-spn-inventory)） |
| 委任 | 非制約委任のアカウント（DC を除く） | `Get-ADObject -LDAPFilter '(&(userAccountControl:1.2.840.113556.1.4.803:=524288)(!(primaryGroupID=516)))' -Properties userAccountControl, servicePrincipalName` | 勧める状態は0件。結果に出たものを1件ずつ確かめ、必要なものは制約付き委任へ移す |
| ディレクトリ | MachineAccountQuota | `Get-ADObject -Identity 'DC=ad,DC=example,DC=com' -Properties 'ms-DS-MachineAccountQuota'` | `0`（既定は `10`） |
| ディレクトリ | Pre-Windows 2000 Compatible Access のメンバー | `Get-ADGroup -Identity 'Pre-Windows 2000 Compatible Access' -Properties member` | NT 4.0 以前の機器がなければ、`member` が空（[2.4.2節](#ch63-pre-win2000)） |
| ディレクトリ | krbtgt のパスワードの最終設定 | `Get-ADUser -Identity krbtgt -Properties PasswordLastSet` | 最終設定からの日数を読む。変え方は[2.4.6節](#ch63-krbtgt) |
| ディレクトリ | ドメインのルートと AdminSDHolder の ACL | `(Get-Acl -Path 'AD:\CN=AdminSDHolder,CN=System,DC=ad,DC=example,DC=com').Access` | 管理者でない主体のエントリがない。ドメインのルートは、パスを `AD:\DC=ad,DC=example,DC=com` に替える。複製の権利だけを抜き出す方法は[第30章 2.2.5節](30-passwords-secrets.md#ch30-observe-replication-rights) |
| ディレクトリ | GPO の権限 | `Get-GPPermission -Name 'Default Domain Controllers Policy' -All` | AD のグループ ポリシー コンテナーで、編集の権限を持つ主体が管理者だけ。GPO ごとに実行する。SYSVOL のテンプレートの権限は、このコマンドでは読めないので、フォルダーの ACL を別に読む |
| ディレクトリ | 信頼の設定 | `Get-ADTrust -Filter * -Server dc01` | [2.7.2節](#ch63-trust-hardening)の表と比べる |
| 認証 | LDAP 署名とチャネル バインディング（DC のレジストリ） | `Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' -Name LDAPServerIntegrity, LDAPServerEnforceIntegrity, LdapEnforceChannelBinding -ErrorAction SilentlyContinue` | `LDAPServerEnforceIntegrity` が `1`、または `LDAPServerIntegrity` が `2` なら署名を要求している。`LdapEnforceChannelBinding` は `2` が Always。値が現れないときは OS の既定が働く（[第18章 3.1節](18-ldap-security.md#ch18-server-defaults)） |
| 認証 | LAN Manager 認証レベル | `Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -Name LmCompatibilityLevel -ErrorAction SilentlyContinue` | ベースラインの値は `5`。値が現れないときの実効値は `3`（[第32章 2.6.1節](32-ntlm-authentication.md#ch32-observe-lm-level)） |
| DC | Print Spooler の状態 | `Get-CimInstance -ClassName Win32_Service -Filter "Name='Spooler'" -ComputerName dc01 -Property Name, State, StartMode` | 無効にした DC では `StartMode` が `Disabled`（[2.6.4節](#ch63-dc-spooler)） |
| DC | LSA の保護の設定（レジストリ） | `Get-ItemProperty -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System', 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -Name RunAsPPL -ErrorAction SilentlyContinue` | どちらかのキーの `RunAsPPL` が `1` か `2`。ベースラインのポリシーの値は `SOFTWARE\Policies` のキーに入る。動いているかは次の行で確かめる |
| DC | LSASS が保護されたプロセスとして起動した記録 | `Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Wininit'; Id = 12 } -MaxEvents 1` | 直近の起動の後にイベント 12 がある |
| DC | Credential Guard が動いていないこと | `Get-CimInstance -Namespace root\Microsoft\Windows\DeviceGuard -ClassName Win32_DeviceGuard -Property SecurityServicesRunning` | `SecurityServicesRunning` に `1`（Credential Guard）が含まれない（[2.6.5節](#ch63-dc-lsa)） |
| 監視 | DC の実効の監査ポリシー | `auditpol /get /category:*` | 必要なサブカテゴリが `No Auditing` になっていない（[2.8.1節](#ch63-monitoring-audit)） |

表のコマンドには、次の注意があります。

- `Get-ADGroupMember -Recursive` は、入れ子のグループを展開した、ユーザーとコンピューターの一覧を返します。途中のグループそのものは結果に出ません。Enterprise Admins と Schema Admins はフォレスト ルート ドメインにあるので、複数のドメインがあるフォレストでは、`-Server` にフォレスト ルート ドメインの DC を指定します。
- `userAccountControl` のフィルターは、LDAP の照合規則 `1.2.840.113556.1.4.803`（指定したビットがすべて立っている）と `1.2.840.113556.1.4.804`（指定したビットのどれかが立っている）を使います。`6291616` は、パスワード不要（`0x20`）、可逆暗号化（`0x80`）、DES のみ（`0x200000`）、事前認証なし（`0x400000`）の和です。`2048`（`0x800`）は信頼アカウント、`524288`（`0x80000`）は非制約委任、`1048576`（`0x100000`）は委任不可、`65536`（`0x10000`）はパスワードの期限なしです。
- レジストリの値が現れない場合は、GPO か OS の既定が実効値を決めます。LDAP の署名とチャネル バインディングの既定は、Windows Server 2025 の新しい展開とアップグレードとで違います。
- `Get-Acl` の `AD:` ドライブは、ActiveDirectory モジュールを読み込むと使えます。`Get-GPPermission` には、GroupPolicy モジュール（グループ ポリシーの管理の機能）が要ります。

これらの値は、設定を変える前の現状の把握と、変えた後の継続の確認の両方に使います。

実機で確かめる：[4.2 現状を測る](#ch63-observe-inventory)

<a id="ch63-details" name="ch63-details"></a>

## 3. 詳細：セキュリティ ベースラインの中身と導入の進め方

<a id="ch63-bl-delivery" name="ch63-bl-delivery"></a>

### 3.1 セキュリティ ベースラインの配り方

前提：[2.1 基準にする資料と項目の選び方](#ch63-sources)、[第47章 3.3 Windows Server 2025 のベースライン](47-security-settings.md#ch47-role-baselines)

Windows Server 2025 のベースラインを DC へ届ける方法は2つあります。SCT の GPO のバックアップをドメインに取り込む方法と、Windows Server 2025 に組み込まれた OSConfig で適用する方法です[[49]](#ch63-ref-49)[[6]](#ch63-ref-6)。2つは、対象の OS、ずれの戻し方、設定の中身が違います。配る仕組みと、ほかの GPO との競合の起き方は、第47章 3.3節にあります。

<a id="ch63-bl-delivery-sct" name="ch63-bl-delivery-sct"></a>

#### 3.1.1 SCT の GPO

SCT の「Windows Server 2025 Security Baseline」の 2602 版は、Microsoft ダウンロード センターの Security Compliance Toolkit 1.0 から入手します。中身は、GPO のバックアップ、AD へ取り込むスクリプト（`Baseline-ADImport.ps1`）、設定の一覧の Excel、Policy Analyzer 用のルール ファイル、[管理用テンプレート](../GLOSSARY.md#term-admx-adml)（`SecGuide.admx`、`MSS-legacy.admx`）です。GPO の集合を比べる Policy Analyzer と、ローカル ポリシーを扱う LGPO は、別にダウンロードします[[49]](#ch63-ref-49)[[33]](#ch63-ref-33)。

GPO のバックアップは、次の8つです。DC に関係するのは1〜3です[[33]](#ch63-ref-33)。

| 順 | GPO の表示名 | 設定するもの | リンクする場所 |
| --- | --- | --- | --- |
| 1 | MSFT Windows Server 2025 v2602 - Domain Controller | DC の OS の設定（[3.2節](#ch63-bl-dc-values)） | DC を置く OU |
| 2 | MSFT Windows Server 2025 v2602 - Domain Controller Virtualization Based Security | DC の仮想化ベースのセキュリティ（[3.3.1節](#ch63-bl-not-covered-cg)） | DC を置く OU（ハードウェアの対応を確かめてから） |
| 3 | MSFT Windows Server 2025 v2602 - Domain Security | ドメインのパスワードとロックアウト（[3.2.5節](#ch63-bl-domain-security)） | ドメインのルート |
| 4 | MSFT Windows Server 2025 v2602 - Member Server | メンバー サーバーの OS の設定 | メンバー サーバーの OU |
| 5 | MSFT Windows Server 2025 v2602 - Member Server Credential Guard | メンバー サーバーの Credential Guard | メンバー サーバーの OU |
| 6 | MSFT Windows Server 2025 v2602 - Defender Antivirus | Defender ウイルス対策 | ― |
| 7・8 | MSFT Internet Explorer 11 - Computer／- User | Internet Explorer 11 | ― |

表の3（Domain Security）をドメインのルートにリンクするのは、DC が、パスワードとロックアウトのポリシーを、ドメインのルートにリンクした GPO からだけ取るためです（[第47章 2.4.1節](47-security-settings.md#ch47-account-policy-75e23ec)）。メンバー サーバー用の GPO は、DC の OU にリンクしません（[第47章 3.3.2節](47-security-settings.md#ch47-role-baselines-e7e1526)）。

2つの管理用テンプレートは、GPO を取り込む前に[中央ストア](../GLOSSARY.md#term-central-store)へ置きます。ベースラインの一部の設定（SMBv1 のクライアント ドライバー、NetBT のノード タイプ、MSS の IP ソース ルーティングなど）は、このテンプレートがないと [GPO エディター](../GLOSSARY.md#term-gpo-editor)に設定名が表示されません[[50]](#ch63-ref-50)。

<a id="ch63-bl-delivery-osconfig" name="ch63-bl-delivery-osconfig"></a>

#### 3.1.2 OSConfig

OSConfig は Windows Server 2025 だけが対象です。ベースラインは、シナリオの名前で選びます[[6]](#ch63-ref-6)。

| 種別 | シナリオ名 | 設定の数など |
| --- | --- | --- |
| DC | `SecurityBaseline/WindowsServer/2025/DomainController` | 347（前の版は319） |
| メンバー サーバー | `SecurityBaseline/WindowsServer/2025/MemberServer` | 344 |
| ワークグループ | `SecurityBaseline/WindowsServer/2025/WorkgroupMember` | 319 |
| 付随 | `SecuredCore`、`Defender/Antivirus/WindowsServer/2025`、`LAPS/WindowsServer/2025/MemberServer` | Windows LAPS はメンバー サーバーだけ |

適用は `Set-OSConfigDesiredConfiguration -Scenario <シナリオ名> -Default`、確認は `Get-OSConfigDesiredConfiguration -Scenario <シナリオ名>`、解除は `Remove-OSConfigDesiredConfiguration -Scenario <シナリオ名>` で行います。適用と解除の後は、再起動が要ります。適用した後に設定がずれると、OSConfig が自動で戻します（ドリフト制御）。個別の値は `-Setting <名前> -Value <値>` で変えられ、変えた値もドリフト制御の対象になります。モジュール（`Microsoft.OSConfig`）を更新して同じシナリオを適用し直すと、新しい版が前の版を丸ごと置き換えます[[6]](#ch63-ref-6)。

解除しても、設定が適用の前へ戻るとは限りません。戻るかどうかは、設定ごとに違います[[6]](#ch63-ref-6)。

<a id="ch63-bl-delivery-choose" name="ch63-bl-delivery-choose"></a>

#### 3.1.3 配り方の選択

2つの配り方の違いを[図63-12](#figure-63-ad-hardening-08)に示します。

<a id="figure-63-ad-hardening-08" name="figure-63-ad-hardening-08"></a>

![図63-12 ベースラインの2つの配り方](../images/63-ad-hardening-08.png)

**図63-12**　ベースラインの2つの配り方

[図63-12](#figure-63-ad-hardening-08)のとおり、SCT の GPO はドメインのグループ ポリシーで設定を配り次回の更新で戻すのに対し、OSConfig は Windows Server 2025 上で直接適用しドリフト制御で設定のずれを自動で戻します。観点ごとの違いは、次の表のとおりです。

| 観点 | SCT の GPO | OSConfig |
| --- | --- | --- |
| 対象の OS | Windows Server 2025 のほか、2022、2019、2016 など、版ごとのベースライン（[第47章 3.3.1節](47-security-settings.md#ch47-role-baselines-1c296a1)） | Windows Server 2025 だけ |
| 配る手段 | ドメインの GPO。当てる範囲は、リンクする OU で決める | 各サーバーでコマンドを実行する。大きな規模では、Azure Policy のマシン構成で監視する |
| 設定のずれ | 次のグループ ポリシーの更新で GPO の値に戻る | ドリフト制御で自動的に戻る |
| 変更の単位 | GPO を編集する。取り込んだ版と独自の変更を記録する | `-Setting` で1設定ずつ変える。版はモジュールが持つ |
| 比較の道具 | Policy Analyzer のルール ファイル | `Get-OSConfigDesiredConfiguration` の準拠の一覧 |

選ぶときは、次の点を見ます。

- DC に Windows Server 2022 以前が残る間は、その DC に OSConfig を使えません。DC の OS が混ざる環境には、OS ごとのベースラインを GPO で配る方法が合います。
- Windows Server 2025 の DC だけなら、どちらも使えます。ずれを自動で戻すことを重く見るなら OSConfig、変更の承認と履歴を GPO のバックアップで残すことを重く見るなら GPO を選びます。
- 同じ設定には、1つの方法だけで値を入れます。2つの方法で違う値を入れると、ドリフト制御と GPO が互いに値を戻し合います。GPO を Enforced にしても、OSConfig の書き込みは止まりません（[第47章 3.3.4節](47-security-settings.md#ch47-role-baselines-fedf760)）。OSConfig の手順は、値が違うときに一方の元を外すよう求めています[[6]](#ch63-ref-6)。

同じ Windows Server 2025 の DC 用でも、SCT の GPO と OSConfig の一覧は、設定の集合が同じではありません。次の表は、SCT の GPO の 2602 版と、OSConfig の一覧の 2606 版を比べたものです。版が違うので、行によっては、配り方の違いではなく版の違いによる差が含まれます。配る前に、使う版どうしで比べ直します[[33]](#ch63-ref-33)[[25]](#ch63-ref-25)。

| 設定 | SCT の GPO（2602 版） | OSConfig の一覧 |
| --- | --- | --- |
| Print Spooler サービス | 設定しない | 無効（`Start` = 4） |
| プリンターの RPC での Kerberos の強制 | 認証プロトコルは Negotiate | 強制する |
| パスワードの最長と最短の有効期間 | 設定しない | 最長は1〜60日、最短は1日以上 |
| 最小パスワード長 | 14（Domain Security の GPO） | DC 用の行がない |
| Deny access to this computer from the network | DC 用の GPO に行がない | 少なくとも Guests |
| Allow log on through Remote Desktop Services | Administrators | Administrators と Remote Desktop Users まで |
| Load and unload device drivers | Administrators | Administrators と Print Operators まで |
| Kerberos Service Ticket Operations の監査 | 失敗 | 成功と失敗 |
| Logoff、Directory Service Replication、Distribution Group Management、IPsec Driver の監査 | 定義しない | 定義する |
| RDP のネットワーク レベル認証 | DC 用の GPO にない | 必須 |
| カーネル モードのスタック保護 | Not Configured | `1` か `2` を要求 |

3.2節から3.8節の値は、SCT の GPO のものです。OSConfig で配るときは、上の表の行を読み替えます。

どちらの方法でも、本番へ当てる前に試験します。Microsoft は、互換性に影響が出やすいロックアウト、LSA、NTLM、イベント ログのポリシーは、パイロットから始めるよう勧めています[[50]](#ch63-ref-50)。

<a id="ch63-bl-dc-values" name="ch63-bl-dc-values"></a>

### 3.2 DC 用のベースラインが設定する主な値

前提：[3.1 セキュリティ ベースラインの配り方](#ch63-bl-delivery)、[第47章 2.5 ユーザー権利とログオン制御](47-security-settings.md#ch47-user-rights)、[第47章 2.10 セキュリティオプション](47-security-settings.md#ch47-security-options)

この節の表の値は、SCT の 2602 版の DC 用の GPO（MSFT Windows Server 2025 v2602 - Domain Controller）のものです[[33]](#ch63-ref-33)。設定の名前と選択肢は、GPO のレポートの表示名に合わせています。GPO エディターでの場所は、ユーザー権利が `Computer Configuration\Policies\Windows Settings\Security Settings\Local Policies\User Rights Assignment`、セキュリティ オプションが同じ階層の `Security Options`、高度な監査が `Advanced Audit Policy Configuration` です。

DC 用の GPO と Domain Security の GPO がそれぞれ構成する領域を[図63-13](#figure-63-ad-hardening-16)に示します。

<a id="figure-63-ad-hardening-16" name="figure-63-ad-hardening-16"></a>

![図63-13 DC 用ベースラインが構成する領域](../images/63-ad-hardening-16.png)

**図63-13**　DC 用ベースラインが構成する領域

[図63-13](#figure-63-ad-hardening-16)に示すとおり、DC 用のベースラインは役割の異なる2つの GPO に分かれます。Domain Controller の GPO はユーザー権利、通信署名と NTLM の制限、LSA とサービス、監査のサブカテゴリといった DC の OS 設定を適用し、Domain Security の GPO はドメイン全体のパスワードとロックアウトを設定します。いずれも適用前に既存の GPO の値を記録しておく必要があります。

<a id="ch63-bl-dc-userrights" name="ch63-bl-dc-userrights"></a>

#### 3.2.1 ユーザー権利の割り当て

ログオンの権利は、4つが DC 用に設定されています。GPO の中の `S-1-5-9` は Enterprise Domain Controllers、`S-1-5-11` は Authenticated Users、`S-1-5-32-546` は Guests、`S-1-5-32-544` は Administrators です。

| 設定（GPO エディターでの名前） | 値 | その値の意味 |
| --- | --- | --- |
| Access this computer from the network（ネットワーク経由でコンピューターへアクセス） | Enterprise Domain Controllers、Authenticated Users、Administrators | DC へのネットワーク ログオンを、DC 同士、認証済みの利用者、管理者に限る。AD の通信はネットワーク ログオンなので、Authenticated Users を残す |
| Allow log on locally（ローカル ログオンを許可） | Enterprise Domain Controllers、Administrators | コンソールからのログオンを管理者に限る |
| Allow log on through Remote Desktop Services（リモート デスクトップ サービスを使ったログオンを許可） | Administrators | RDP でのログオンを管理者に限る。接続元は、ファイアウォールと別の GPO で制限する（[2.6.2節](#ch63-dc-os-admin-path)） |
| Deny log on through Remote Desktop Services | Guests | Guests の RDP でのログオンを拒否する |
| Enable computer and user accounts to be trusted for delegation（コンピューターとユーザーのアカウントに委任時の信頼を付与） | Administrators | アカウントの委任の設定を変えられる主体を管理者に限る（メンバー サーバー用は空。[2.4.3節](#ch63-delegation)） |
| Act as part of the operating system／Create a token object／Create permanent shared objects／Lock pages in memory／Access Credential Manager as a trusted caller | 空 | 誰にも与えない |
| Back up files and directories／Restore files and directories／Debug programs／Take ownership／Load and unload device drivers／Create a pagefile／Perform volume maintenance tasks／Profile single process／Force shutdown from a remote system／Modify firmware environment values | Administrators | 特権の強い権利を管理者に限る |
| Create global objects | NETWORK SERVICE（`S-1-5-20`）、LOCAL SERVICE（`S-1-5-19`）、SERVICE（`S-1-5-6`）、Administrators | 既定の主体に限る |
| Impersonate a client after authentication | SERVICE、`RESTRICTED SERVICES\PrintSpoolerService`（`S-1-5-99-216390572-…`）、NETWORK SERVICE、LOCAL SERVICE、Administrators | Print Spooler のサービスを加えた一覧にする |

権利と特権がトークンに入る仕組みは、[第37章](37-access-tokens.md#ch37-overview)にあります。

この GPO は、`Deny access to this computer from the network` の行を持ちません（メンバー サーバー用は Guests と `S-1-5-114`）。`Add workstations to domain`（`SeMachineAccountPrivilege`）の行もありません。ベースラインが定義しない権利には、ほかの GPO（Default Domain Controllers Policy など）の値が残ります（[第47章 2.3.2節](47-security-settings.md#ch47-security-processing-25443e2)）。`Add workstations to domain` を Authenticated Users に与えている既定は、この GPO を当てても変わりません。

> [!CAUTION]
> `Access this computer from the network` と `Allow log on locally` は、GPO の値で一覧ごと置き換わります。Default Domain Controllers Policy にある値（たとえば、バックアップや管理の用途で加えた主体）は、ベースラインの GPO が優先されると消えます。取り込む前に、優先される GPO と現行の値を `secedit /export` などで記録します（[第47章 2.9.3節](47-security-settings.md#ch47-settings-persistence-a749e01)）。

<a id="ch63-bl-dc-secopts" name="ch63-bl-dc-secopts"></a>

#### 3.2.2 LDAP、SMB、NTLM、Netlogon、匿名アクセスのセキュリティ オプション

| 設定（GPO エディターでの名前） | 値 | その値の意味 | 関係する章 |
| --- | --- | --- | --- |
| Domain controller: LDAP server signing requirements Enforcement | 1 | 署名の要件を強制する（署名のないバインドと、TLS を使わないシンプル バインドを拒否する） | [第18章 2.8節](18-ldap-security.md#ch18-policy-rollout) |
| Domain controller: LDAP server channel binding token requirements | 2 | Always（TLS 上の SASL バインドのすべてに、有効なチャネル バインディング トークン（[CBT](../GLOSSARY.md#term-ldap-channel-binding)）を求める） | [第18章 2.5節](18-ldap-security.md#ch18-cbt-policy) |
| Network security: LDAP client signing requirements | 1 | Negotiate signing（サーバーが対応していれば署名する） | [第18章 3.1.4節](18-ldap-security.md#ch18-server-defaults-dbf1103) |
| Microsoft network server: Digitally sign communications (always) | 1 | SMB サーバーで署名を必須にする | [第62章 3.3.2節](62-security-attacks-defense-tier-model.md#ch62-ntlm-relay-protocols) |
| Microsoft network client: Digitally sign communications (always) | 1 | SMB クライアントで署名を必須にする | 同上 |
| Microsoft network client: Send unencrypted password to third-party SMB servers | 0 | 他社の SMB サーバーへ平文のパスワードを送らない | 同上 |
| Network security: LAN Manager authentication level | 5 | Send NTLMv2 response only. Refuse LM & NTLM（NTLMv2 の応答だけを送り、LM と NTLM を拒否する） | [第32章 2.6節](32-ntlm-authentication.md#ch32-lm-levels) |
| Network security: Minimum session security for NTLM SSP based (including secure RPC) clients／servers | 537395200 | Require NTLMv2 session security と Require 128-bit encryption の2つを有効にする | [第32章 3.2節](32-ntlm-authentication.md#ch32-session-security) |
| Network security: Restrict NTLM: Audit NTLM authentication in this domain | 7 | Enable all（ドメインの中の NTLM 認証の監査をすべて有効にする）。DC だけに設定される | [第32章 3.5節](32-ntlm-authentication.md#ch32-restrict-ntlm) |
| Network security: Restrict NTLM: Audit Incoming NTLM Traffic | 2 | Enable auditing for all accounts | 同上 |
| Network security: Restrict NTLM: Outgoing NTLM traffic to remote servers | 1 | Audit all（拒否せずに監査する） | 同上 |
| Domain member: Digitally encrypt or sign secure channel data (always) | 1 | セキュア チャネルの署名か暗号化を必須にする | [第25章 2.4節](25-domain-join-secure-channel.md#ch25-secure-channel) |
| Domain member: Digitally encrypt secure channel data (when possible)／Digitally sign secure channel data (when possible)／Require strong (Windows 2000 or later) session key | 1／1／1 | 可能なら暗号化と署名を行い、強いセッション キーを必須にする | 同上 |
| セキュリティ アカウント マネージャー（[SAM](../GLOSSARY.md#term-sam)）への匿名のアクセス制限（Do not allow anonymous enumeration of SAM accounts and shares／Do not allow anonymous enumeration of SAM accounts／Restrict anonymous access to Named Pipes and Shares／Allow LocalSystem NULL session fallback／Limit local account use of blank passwords to console logon only） | 1／1／1／0／1 | 匿名での SAM のアカウントと共有の列挙、名前付きパイプと共有への匿名のアクセス、NULL セッションへのフォールバックを許さない。空のパスワードのローカル アカウントは、コンソールでのログオンだけに使える | [第47章 2.10節](47-security-settings.md#ch47-security-options) |
| Audit: Force audit policy subcategory settings to override audit policy category settings | 1 | サブカテゴリの監査の設定を優先する | [第67章 2.1節](67-security-audit-logs.md#ch67-subcategories) |

匿名のアクセスの制限を当てると、匿名での列挙や NULL セッションに頼る古い機器と道具は、列挙や接続に失敗します。

LDAP の2つの値は、`NTDS\Parameters` の `LDAPServerEnforceIntegrity` と `LdapEnforceChannelBinding` に書かれます。Windows Server 2025 の新しい展開では、署名の強制のポリシーが未構成でも署名が要求されます。ベースラインは、それを明示の値にします。チャネル バインディングは、新しい展開の既定が When supported で、ベースラインの値は Always です。Windows Server 2025 の新しい DC でも、ベースラインを当てると CBT の要求が1段厳しくなります（[第18章 3.1節](18-ldap-security.md#ch18-server-defaults)）。

同じ GPO は、管理用テンプレートの設定で SMB と名前解決も強化します。SMB では、サーバーとクライアントの両方で最小バージョンを SMB 3.0.0 にし、SMBv1 と安全でないゲスト ログオンを無効にし、未対応の機器を監査し、認証のレート リミッターを設定します。あわせて、リモート メールスロットとマルチキャスト名前解決を無効にし、Hardened UNC Paths を適用します。

<a id="ch63-bl-dc-lsa" name="ch63-bl-dc-lsa"></a>

#### 3.2.3 サービスと LSA、そのほか

| 設定（GPO エディターでの名前） | 値 | その値の意味 | 関係する節・章 |
| --- | --- | --- | --- |
| Configures LSASS to run as a protected process（`System\Local Security Authority`） | Enabled with UEFI Lock | LSASS を保護されたプロセスとして動かす。UEFI ロックあり | [2.6.5節](#ch63-dc-lsa) |
| Allow Custom SSPs and APs to be loaded into LSASS | Disabled | カスタムの SSP と AP を LSASS へ読み込ませない（メンバー サーバー用は Enabled）。DC に入れた他社の認証の部品は読み込まれなくなる | 2.6.5節 |
| Configure validation of ROCA-vulnerable WHfB keys during authentication（`System\Security Account Manager`） | Enabled：Block ROCA-vulnerable WHfB keys on use | ROCA の脆弱性を持つ [Windows Hello for Business](../GLOSSARY.md#term-whfb) の鍵の使用を、DC が拒否する。DC だけに設定される | [第59章](59-passwordless-public-key-auth.md#ch59-overview) |
| Configure hash algorithms for certificate logon（`System\KDC`、`System\Kerberos`） | SHA-1 は Default | 証明書でのログオンに使うハッシュの扱いを、既定から変えない | [第58章](58-certificate-account-mapping.md#ch58-overview) |
| `AppIDSvc`（Application Identity）のサービスの起動 | Automatic | AppLocker などの許可リストが使うサービスを、自動で起動する。DC だけに設定される | [第50章](50-application-control.md#ch50-overview) |
| イベント ログのサイズ（Security／Application／System） | 196608 KB／32768 KB／32768 KB | Security ログは 192 MB、ほかの2つは 32 MB | [第47章 2.7.6節](47-security-settings.md#ch47-resource-security-7b2294f) |
| Include command line in process creation events | Enabled | プロセスの作成のイベント 4688 に、コマンド ラインを含める | 第67章 2.1節 |
| Windows Defender Firewall: Protect all network connections | Enabled | ドメイン プロファイルでファイアウォールを有効にする | [第9章](09-network-firewall-architecture.md#ch09-overview) |
| Interactive logon: Machine inactivity limit | 900秒 | 無操作の上限を900秒（15分）にする | [第33章](33-interactive-logon.md#ch33-overview) |

サービスの設定は `AppIDSvc` だけで、Print Spooler は無効にしません（[2.6.4節](#ch63-dc-spooler)）。LSA の保護は UEFI ロック付きで有効になるので、当てる前に[2.6.5節](#ch63-dc-lsa)の確認を済ませます。

<a id="ch63-bl-dc-audit" name="ch63-bl-dc-audit"></a>

#### 3.2.4 監査のサブカテゴリ

高度な監査は、30のサブカテゴリを設定します。

| カテゴリ | サブカテゴリと値 | 主なイベント |
| --- | --- | --- |
| Account Logon | Credential Validation：成功と失敗。Kerberos Authentication Service：成功と失敗。Kerberos Service Ticket Operations：失敗 | 4776、4768・4771、4769 |
| Account Management | Computer Account Management：成功。Other Account Management Events：成功。Security Group Management：成功。User Account Management：成功と失敗 | 4741〜4743、4728 など、4720〜4726・4738・4740 |
| Detailed Tracking | PNP Activity：成功。Process Creation：成功 | 4688 |
| DS Access | Directory Service Access：失敗。Directory Service Changes：成功 | 4662、5136〜5141 |
| Logon/Logoff | Account Lockout：失敗。Group Membership：成功。Logon：成功と失敗。Other Logon/Logoff Events：成功と失敗。Special Logon：成功 | 4625、4624・4625、4672 |
| Object Access | Detailed File Share：失敗。File Share：成功と失敗。Other Object Access Events：成功と失敗。Removable Storage：成功と失敗 | ― |
| Policy Change | Audit Policy Change：成功と失敗。Authentication Policy Change：成功。Authorization Policy Change：成功。MPSSVC Rule-Level Policy Change：成功と失敗。Other Policy Change Events：失敗 | 4719、4706 など |
| Privilege Use | Sensitive Privilege Use：成功と失敗 | ― |
| System | Other System Events：成功と失敗。Security State Change：成功。Security System Extension：成功。System Integrity：成功と失敗 | ― |

この GPO の値には、当てた後に記録が減るものが2つあります。

1つ目は Kerberos Service Ticket Operations です。SCT の GPO は、このサブカテゴリを失敗だけにします。RC4 で発行されたサービス チケットは、成功の 4769（`Ticket Encryption Type` が `0x17`）に現れます。そのため、この GPO の値が実効になった DC では、RC4 のチケットが残っていても 4769 に記録されず、RC4 がなくなったように見えます。RC4 の利用（[2.5.2節](#ch63-protocols-order)）や、信頼を越える委任（[2.7.2節](#ch63-trust-hardening)）を調べる間は、このサブカテゴリを成功と失敗の両方にした GPO を、ベースラインの GPO より優先される位置にリンクします。RC4 を除いた後も、再び使われていないかを見るために、成功の監査を残します。

2つ目は Directory Service Access です。DC の既定では成功を記録しますが、この GPO を当てると失敗だけになり、4662 の成功の記録が出なくなります。Microsoft の監査ポリシーの推奨は、DC でこのサブカテゴリを成功と失敗の両方にします（第67章 2.1節）。成功の記録が要る DC には、成功を加えた GPO を重ねます。

この GPO が定義していないサブカテゴリにも注意します。高度な監査の GPO を当てると、その GPO が定義していないサブカテゴリの監査が止まることがあります。1つのサブカテゴリだけを定義した GPO を当てた端末で、定義していないサブカテゴリがすべて `No Auditing` になった例が、[第47章 4.6節](47-security-settings.md#ch47-audit-policy-cfc3a86)にあります。SCT の GPO の30のサブカテゴリは、Logoff、Directory Service Replication、Distribution Group Management、IPsec Driver などを含みません。適用の前後で `auditpol /get /category:*` の出力を全体で比べ、要るサブカテゴリは GPO で定義します。GPO のリンクを外したときも、その GPO が定義していたサブカテゴリは `No Auditing` になります（[第47章 2.9.1節](47-security-settings.md#ch47-settings-persistence-81f375c)）。

<a id="ch63-bl-domain-security" name="ch63-bl-domain-security"></a>

#### 3.2.5 Domain Security の GPO のパスワードとロックアウト

「MSFT Windows Server 2025 v2602 - Domain Security」の GPO が設定するのは、次の8つです。パスワードの最長有効期間（`MaximumPasswordAge`）は含みません[[33]](#ch63-ref-33)。

| 設定（GPO エディターでの名前） | 値 | その値の意味 | 既定（Default Domain Policy） |
| --- | --- | --- | --- |
| Minimum password length | 14 | 14文字以上 | 7 |
| Password must meet complexity requirements | 1 | 有効 | 1 |
| Enforce password history | 24 | 24世代 | 24 |
| Store passwords using reversible encryption | 0 | 無効 | 無効 |
| Account lockout threshold | 3 | 3回の失敗でロックアウトする | 0（ロックアウトしない） |
| Reset account lockout counter after | 15 | 15分で失敗の回数を戻す | ― |
| Account lockout duration | 15 | 15分でロックアウトを解除する | ― |
| Allow Administrator account lockout | 1 | 組み込みの Administrator もロックアウトの対象にする | ― |

既定の列は、[第47章 3.4節](47-security-settings.md#ch47-settings-limits)の値です。「―」の3行は、既定ではロックアウトのしきい値が 0 なので、働いていない設定です。ユーザーやグループごとに値を変える Password Settings Object（PSO）は、この GPO の値より優先されます（[第47章 2.4.3節](47-security-settings.md#ch47-account-policy-88a0b2a)）。

しきい値を3回にすると、古いパスワードを持つサービスや端末の繰り返しの試行で、アカウントがすぐにロックアウトされます。`Allow Administrator account lockout` を有効にすると、組み込みの Administrator も対象になります。災害復旧に使うアカウントが止まらないよう、ロックアウトの記録（4740、4625）を先に調べてから当てます（[第67章 4.7節](67-security-audit-logs.md#ch67-observe-lockout)）。パスワードの長さと禁止リストの考え方は、[第30章](30-passwords-secrets.md#ch30-overview)にあります。

<a id="ch63-bl-dc-diff" name="ch63-bl-dc-diff"></a>

#### 3.2.6 DC 用とメンバー サーバー用の違い

DC 用の GPO とメンバー サーバー用の GPO の違いは、次のとおりです[[33]](#ch63-ref-33)。

| 設定 | DC 用 | メンバー サーバー用 |
| --- | --- | --- |
| LDAP サーバーの署名の強制（`LDAPServerEnforceIntegrity`） | 1 | なし |
| LDAP のチャネル バインディング（`LdapEnforceChannelBinding`） | 2（Always） | なし |
| NTLM のドメインの中の監査（`AuditNTLMInDomain`） | 7（Enable all） | なし |
| ROCA の鍵の検証 | Block | なし |
| `AppIDSvc` の起動 | Automatic | なし |
| ローカル ログオンを許可 | Enterprise Domain Controllers と Administrators | Administrators |
| ネットワーク経由でのアクセス | Enterprise Domain Controllers、Authenticated Users、Administrators | Administrators、Authenticated Users |
| リモート デスクトップ サービスを使ったログオンを許可 | Administrators | 行なし |
| 委任時の信頼を付与 | Administrators | 空 |
| Allow Custom SSPs and APs to be loaded into LSASS | Disabled | Enabled |
| ネットワーク経由でのアクセスを拒否 | 行なし | Guests と `S-1-5-114`（`NT AUTHORITY\Local account and member of Administrators group`） |
| リモート デスクトップ サービスを使ったログオンを拒否 | Guests | Guests と `S-1-5-114` |
| Manage auditing and security log（`SeSecurityPrivilege`） | 行なし | Administrators |
| SAM へのリモート呼び出しの制限（`RestrictRemoteSAM`） | なし | 設定あり |
| ローカル アカウントへのユーザー アカウント制御（UAC）の制限、未認証の RPC クライアントの制限、ローカル ユーザーの列挙 | なし | 設定あり |

`S-1-5-114`（ローカル アカウントで、Administrators のメンバーでもある主体）の拒否は、メンバー サーバー用にだけあります。DC とメンバー サーバーは、必要なログオンの主体が違います。DC にメンバー サーバー用の値を当てると、DC 同士の通信と管理に必要なログオンが失われます（[第47章 3.3.2節](47-security-settings.md#ch47-role-baselines-e7e1526)）。

<a id="ch63-bl-not-covered" name="ch63-bl-not-covered"></a>

### 3.3 ベースラインに入っていないもの

前提：[2.4 ディレクトリの構成を強化する](#ch63-directory-config)、[3.2 DC 用のベースラインが設定する主な値](#ch63-bl-dc-values)

ベースラインが扱う範囲と、別に行う作業の範囲を[図63-14](#figure-63-ad-hardening-09)に示します。

<a id="figure-63-ad-hardening-09" name="figure-63-ad-hardening-09"></a>

![図63-14 ベースラインと対象の範囲](../images/63-ad-hardening-09.png)

**図63-14**　ベースラインと対象の範囲

[図63-14](#figure-63-ad-hardening-09)が示すとおり、ベースラインを適用して値がそろう範囲は DC の OS 設定とドメインのパスワード ポリシーまでであり、ディレクトリの中の属性や ACL、特権グループのメンバーシップは変わりません。SCT の GPO に入っていないものと、代わりに行うことは、次のとおりです。

| SCT の GPO に入っていないもの | 代わりに行うこと |
| --- | --- |
| ディレクトリの中の設定（MachineAccountQuota、Pre-Windows 2000 Compatible Access、非制約委任、アカウント フラグ、SPN、SIDHistory、krbtgt のパスワードの古さ、複製の権利、GPO の編集権限など） | GPO は AD の中のオブジェクトと属性を変えないので、2.4節の項目を1つずつ点検して直す |
| MachineAccountQuota に関わるユーザー権利 | `Add workstations to domain` の行がなく、`ms-DS-MachineAccountQuota`（既定は10）も変わらない。0 にする作業と、参加の権限の委任を別に行う（[2.4.1節](#ch63-machine-account-quota)） |
| 特権グループの整理と、ログオンを拒否する GPO | グループのメンバーは GPO の値ではない。メンバー サーバーとワークステーションの OU へ配る拒否の GPO も含まれないので、[2.2節](#ch63-reduce-privilege)と[2.3節](#ch63-logon-restriction)の作業を行う |
| DC の Credential Guard | DC では有効にしない（[2.6.5節](#ch63-dc-lsa)）。DC 用の仮想化ベースのセキュリティの GPO は、Credential Guard を Disabled にする |
| DC の Windows LAPS | DSRM のパスワードの管理は、別に構成する（[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)） |
| Print Spooler の無効化 | SCT の GPO は無効にしない。無効にする DC では、別の GPO で止める（[2.6.4節](#ch63-dc-spooler)） |

<a id="ch63-bl-not-covered-cg" name="ch63-bl-not-covered-cg"></a>

#### 3.3.1 DC 用の仮想化ベースのセキュリティの GPO

「Domain Controller Virtualization Based Security」の GPO は、仮想化ベースのセキュリティ（VBS）を DC で有効にします。値は次のとおりです[[33]](#ch63-ref-33)。

| 設定 | 値 |
| --- | --- |
| Turn On Virtualization Based Security | 有効 |
| プラットフォームのセキュリティ レベル | Secure Boot |
| 仮想化ベースのコード整合性の保護 | Enabled with UEFI lock |
| UEFI Memory Attributes Table | 必須 |
| Secure Launch | Enabled |
| Credential Guard の構成 | Disabled |
| Machine Identity Isolation、カーネル モードのスタック保護 | Not Configured |

> [!CAUTION]
> この GPO は UEFI ロックを含むので、対応するハードウェアが要り、当てた後は戻しにくくなります。DC へ当てる前に、仮想マシンとハードウェアの対応を確かめます（[第26章 2.9節](26-virtualized-domain-controllers.md#ch26-hypervisor-trust)）。

<a id="ch63-bl-rollout" name="ch63-bl-rollout"></a>

### 3.4 導入の型

前提：[1.3 全体像](#ch63-ov-flow)、[3.2 DC 用のベースラインが設定する主な値](#ch63-bl-dc-values)、[第68章 3.1 更新プログラムを当てる順序と段階的な強制の追い方](68-routine-operations.md#ch68-patching-and-enforcement)

強化する項目の多くは、強制した時点で、古いクライアントや機器の通信を止めます。Microsoft が AD 向けに出す、段階的に強制される更新も、導入、監査、強制の3段階で進みます（第68章 3.1節）。本章の項目にも、同じ型（[図63-2](#figure-63-ad-hardening-02)）を使います。

| 段階 | すること | 終わりの条件 |
| --- | --- | --- |
| 測る | 現行の値と、その値で動いている機器や利用者を記録する（[2.9節](#ch63-observations)）。戻すための現行の設定も書き出す | 対象の DC と値の一覧がある |
| 監査で影響を調べる | 強制しない設定で、止まる通信の記録を出す。期間に、通常の処理、月次の処理、復旧の処理を含める | 記録に出た相手を、すべて説明できる |
| 一部で試す | 1つのサイト、1台の DC、試験用の OU で強制する。強制の前に、戻す設定と手順を決めて試しておく | 拒否と許可の両方と、戻す手順を確かめた |
| 強制 | 全体へ広げる。DC の間で値がそろったことを確かめる | 止まる通信の記録がない |
| 続けて確かめる | 強制の後も、拒否の記録を見る | 定期の点検に入っている（[第68章 2.3節](68-routine-operations.md#ch68-monthly-ops)） |

保護の水準は、問題を避けるために全体で下げないでください。未対応の機器やアプリケーションだけを個別に直し、直せないものは期限付きの例外にします（[3.6節](#ch63-bl-exceptions)）。

測る、監査で影響を調べる、一部で試す、強制、続けて確かめるという5つの段階と、次へ進む条件を[図63-15](#figure-63-ad-hardening-17)に示します。

<a id="figure-63-ad-hardening-17" name="figure-63-ad-hardening-17"></a>

![図63-15 導入の5つの段階と進む条件](../images/63-ad-hardening-17.png)

**図63-15**　導入の5つの段階と進む条件

[図63-15](#figure-63-ad-hardening-17)のとおり、導入は現状を測って戻し方の記録を取ったうえで監査で依存を洗い出し、一部で許可と拒否の両方を確かめてから全体へ強制し、強制後も拒否の記録を定期点検で追い続ける5段階で進めます。戻し方は強制の前に決めて試しておき、各段階の判定条件を満たしてから次へ進みます。

項目ごとの、影響を調べる記録、止まりやすいもの、戻し方は次のとおりです。

| 項目 | 影響を調べる監査の記録 | 止まりやすいもの | 戻し方 | 詳しい節 |
| --- | --- | --- | --- | --- |
| LDAP 署名 | Directory Service ログの 2886（署名を要求していない DC の警告）、2887（許可した保護なしのバインドの24時間の集計）、2888（拒否の集計）、2889（接続元とアカウント。診断レベル `16 LDAP Interface Events` を 2 にする） | 署名のない SASL バインドや、TLS を使わないシンプル バインドを使う機器とアプリケーション | 署名の要求（強制のポリシーとレベル）を戻す | [第18章 2.8節](18-ldap-security.md#ch18-policy-rollout)、[第76章 3.3節](76-cloud-identity-migration.md#ch76-ldap-audit-events) |
| LDAP のチャネル バインディング | 3039（検証の失敗）、3040・3041（ポリシーが Never のときの通知）、3074・3075（Always にすると失敗する接続元。診断レベル 2） | CBT に対応しない、TLS で接続する LDAP のクライアント、プロキシ、ロード バランサー | ポリシーを When supported（1）へ戻す | [第18章 2.5節](18-ldap-security.md#ch18-cbt-policy) |
| NTLM の監査と制限 | 各コンピューターの `Microsoft-Windows-NTLM/Operational` の 8001（クライアントの発信）、8002（サーバーの受信）、8003（メンバー サーバーのドメイン向け監査）。DC には 8004。拡張監査は、クライアントとサーバーの 4020〜4023 と、DC の 4030〜4033。DC の Security ログの 4776 | IP アドレスでの接続、ローカル アカウント、NTLM を直接呼ぶアプリケーション | 拒否のポリシーを外すか、例外の一覧へ加える | [第32章 3.5節](32-ntlm-authentication.md#ch32-restrict-ntlm)、[第76章 3.2節](76-cloud-identity-migration.md#ch76-ntlm-audit-events) |
| LAN Manager 認証レベル（DC で 5） | DC の Security ログの 4624 の `Package Name (NTLM only)`（匿名ログオンを除く） | NTLMv1 だけを使う機器、MS-CHAPv2 を使う経路 | `LmCompatibilityLevel` を前の値へ戻す | [第32章 2.6節](32-ntlm-authentication.md#ch32-lm-levels) |
| NTLMv1 に由来する資格情報のシングル サインオン（SSO） | `Microsoft-Windows-NTLM/Operational` の 4024（監査で許可）と 4025（拒否） | Credential Guard が無効な端末の SSO | 対象を限って、一時的に `BlockNtlmv1SSO` を 0 にする | [第76章 2.4.4節](76-cloud-identity-migration.md#ch76-gates-protocols) |
| Kerberos の RC4 | DC の Security ログの 4768 と 4769 の `Ticket Encryption Type`（RC4 は `0x17`）。4769 は成功の監査が要る（SCT の GPO は Kerberos Service Ticket Operations を失敗だけにするので、成功を加える。[3.2.4節](#ch63-bl-dc-audit)）。System ログの Kdcsvc の 201〜209 | RC4 だけの keytab を使う機器、AES の鍵を持たないサービス アカウント | 対象のアカウントの `msDS-SupportedEncryptionTypes` に例外を明示する。DC 全体の既定を変えるのは最後の手段 | [第31章 2.13節](31-kerberos.md#ch31-encryption-basics)、[第76章 3.4節](76-cloud-identity-migration.md#ch76-rc4-detection) |
| Netlogon のセキュア チャネル | DC の System ログの 5827・5828（拒否） | RPC のシールを使えない Windows 以外の機器 | 更新済みの DC では強制済み。機器を直す | [第25章 2.4節](25-domain-join-secure-channel.md#ch25-secure-channel) |
| SMB 署名 | ベースラインが有効にする SMB の監査（署名や暗号化に対応しないクライアントとサーバー） | 署名に対応しない古いクライアントや機器 | 署名の必須（`RequireSecuritySignature`）を前の値へ戻す | [第62章 3.3.2節](62-security-attacks-defense-tier-model.md#ch62-ntlm-relay-protocols) |
| 証明書の強い対応付け | System ログの Kdcsvc の 39・40・41 | SID 拡張のない証明書、弱い対応付けだけの証明書 | 互換モードへ戻す設定は、2025年9月9日以降の更新ではサポートされない。証明書の再発行か、強い明示の対応付けで直す | [第58章 3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline) |
| ログオンを拒否する権利（[2.3節](#ch63-logon-restriction)） | 導入の前は、対象のアカウントの 4624（ログオン先と用途）。導入の後は、接続先の Security ログの 4625（`Status` または `Sub Status` の `0xC000015B`。どちらの欄に出るかは経路で変わる。第64章 3.1.1節） | 特権アカウントで動くサービスとタスク、緊急用のアカウント | GPO のリンクを外す。値が戻るかは、端末に以前の値の記録があるかで決まるので、記録しておいた値で上書きする | [次の章 3.1.1節](64-tier-model.md#ch64-logon-deny-rights-b36eee3)、[第47章 2.9節](47-security-settings.md#ch47-settings-persistence) |
| LSA の保護（[2.6.5節](#ch63-dc-lsa)） | 監査モード（`LSASS.exe` の `AuditLevel` を 8）の CodeIntegrity/Operational の 3065・3066。有効にした後の読み込みの失敗は 3033・3063。起動の確認は WinInit の 12 | Microsoft の署名のないプラグイン（スマート カードのドライバー、パスワード フィルターなど） | UEFI ロックなしなら、ポリシーのオプションを Disabled にする。UEFI ロックありは、専用の道具で UEFI 変数を消す | [第33章 3.2節](33-interactive-logon.md#ch33-credential-protection) |
| ロックアウトとパスワード | Security ログの 4740、4625、4771 | 古い資格情報で繰り返し試行する端末とサービス | Domain Security の GPO の値を戻す。対象を分けるには PSO を使う | [第67章 4.7節](67-security-audit-logs.md#ch67-observe-lockout) |
| MachineAccountQuota | 作成されたコンピューターの `ms-DS-CreatorSID` と、DC の 4741（作成者）で、枠を使っている利用者を調べる。0 にした後の失敗は、参加を試みた端末の `NetSetup.LOG` の `0x216d`（十進 `8557`）で確かめる | 委任を受けていない利用者による端末の参加 | `ms-DS-MachineAccountQuota` を前の値へ戻す | [第25章 2.2節](25-domain-join-secure-channel.md#ch25-join-delegation)、[第25章 4.8節](25-domain-join-secure-channel.md#ch25-observe-on-off) |

高度な監査の設定（3.2.4節）は、通信を止める変更ではありませんが、記録が増えるサブカテゴリと減るサブカテゴリがあります。増える分は、Security ログの量に影響します。ベースラインは Security ログを 192 MB にします（ログのサイズ、転送、保存の設計は[第67章 2.7節](67-security-audit-logs.md#ch67-volume-retention)）。

<a id="ch63-bl-waves" name="ch63-bl-waves"></a>

### 3.5 進める順番

前提：[3.4 導入の型](#ch63-bl-rollout)

項目は、準備に要るものの重さで3つの波に分け、波と関係なく進められる項目を別に置きます。新しいリスクが増えるのを先に止め、たまったものを後から片付ける順です。この分け方は本章の整理で、Microsoft の文書にある区分ではありません。波の違いを[図63-16](#figure-63-ad-hardening-10)に示します。

<a id="figure-63-ad-hardening-10" name="figure-63-ad-hardening-10"></a>

![図63-16 3つの波](../images/63-ad-hardening-10.png)

**図63-16**　3つの波

[図63-16](#figure-63-ad-hardening-10)のとおり、第1波から第3波へ進むほど強制の前に要する準備と設計の変更が大きくなります。一方、パスワード ポリシーと Windows LAPS はほかの波に依存せず並行して進められます。2.2節から2.7節の項目を波に割り当てると、次の表になります。

| 波 | 条件 | 項目 | 準備に要るもの |
| --- | --- | --- | --- |
| 第1波：すぐできて、影響が対象のアカウントや設定に限られる | 読み取りで足りる。または、影響が対象のアカウントや設定1つに限られ、すぐ戻せる | 現状の測定（[2.9節](#ch63-observations)）。監査の設定の現状の記録と、増やす監査の追加（監査のサブカテゴリ、LDAP の診断レベル、NTLM の監査）。MachineAccountQuota を 0 にする。特権アカウントに委任不可のフラグを付ける。組み込みの Administrator の2つのアカウント オプション。Schema Admins を空にする。特権グループにいる休眠アカウントを外す作業と、Operators のグループと DnsAdmins のメンバーの整理（[2.2節](#ch63-reduce-privilege)）。認証を弱くするアカウント フラグのうち、`DONT_EXPIRE_PASSWORD` を除く4つ（`PASSWD_NOTREQD`、`DONT_REQ_PREAUTH`、`ENCRYPTED_TEXT_PWD_ALLOWED`、`USE_DES_KEY_ONLY`）と、特権アカウントの SPN の除去（[2.4節](#ch63-directory-config)）。Pre-Windows 2000 Compatible Access の点検。組み込みの Guest が無効であることの確認。GPP のパスワードの項目の削除と、露出したパスワードの変更。信頼の SID フィルタリングと選択的認証の現状の確認 | 現行の値の記録。緊急用のアカウントの確保。対象のアカウントで動くサービス、タスク、機器の確認。MachineAccountQuota は、委任した参加の手順があること |
| 第2波：調べる期間が要る | 強制すると通信や処理が止まり、止まる相手を、監査の記録か棚卸しで見つけられる | SCT の監査の GPO の適用（減る記録を別の GPO で補ってから。[3.2.4節](#ch63-bl-dc-audit)）。Netlogon のセキュア チャネルと証明書の強い対応付けの、拒否の記録の確認。LAN Manager 認証レベルを 5 にする。LDAP 署名とチャネル バインディングの強制。RC4 の除去。SMB 署名と SMBv1 の無効化。NTLM の制限。LSA の保護（監査モードから）。DC の Print Spooler の無効化（[2.6.4節](#ch63-dc-spooler)）。DC のファイアウォールの有効化と、アプリケーション制御（監査から）。非制約委任の除去（制約付き委任へ移してから）。影響を確かめた、人が使う特権アカウントを `Protected Users` へ段階的に編入（[2.4.3節](#ch63-delegation)）。`DONT_EXPIRE_PASSWORD`（無期限パスワード）の整理（[2.4.4節](#ch63-account-flags)）。SIDHistory の整理（旧 SID への依存を調べてから）。複製の権利、機密グループ、AdminSDHolder、GPO の編集権限の ACL の整理（付与した理由を確かめてから）。krbtgt のパスワードの古さへの対処（[2.4.6節](#ch63-krbtgt)） | 3.4節の記録、調べる期間、パイロット。ACL と委任は、権限を使っている製品と担当の確認 |
| 第3波：設計の変更が要る | 運用の仕組みや構成を変える | 特権グループの常設のメンバーの削減（必要なときだけ足す運用への移行。[2.2.1節](#ch63-reduce-privilege-members)）。管理用のアカウントの分離。Tier モデルの導入（展開の範囲を運用の設計で決めてから。[次の章](64-tier-model.md#ch64-overview)）。特権グループのログオンを拒否する GPO（[2.3節](#ch63-logon-restriction)）と、PAW と踏み台サーバーへの管理経路の移行。DC の管理経路の制限（RDP の接続元、ブラウザー、インターネットへの接続）。DC の更新と構成管理の分離と、DC 上の不要なソフトウェアの削減。DC の OS の更新と Server Core への移行。物理の保護、仮想化基盤のホストの分離、RODC の配置。AD CS、Microsoft Entra Connect、バックアップ、仮想化基盤、監視・配布の基盤の見直し（[2.7節](#ch63-control-plane-trust)）。選択的認証への切り替えなど、信頼の設計の変更 | 管理端末、変更の計画、展開の範囲の決定 |
| 波と独立に進める | ほかの項目に依存しない | ドメインのパスワード ポリシー、FGPP、Microsoft Entra Password Protection。Windows LAPS | ロックアウトのしきい値を下げる前に、ロックアウトの記録を調べる（[3.2.5節](#ch63-bl-domain-security)）。Windows LAPS は、パスワードを復号できる主体を Tier 0 として扱うグループに限る（[2.5節](#ch63-protocols)、[第61章 2.2.3節](61-windows-laps.md#ch61-laps-storage-rights-3875786)、[第65章 2.3節](65-paw-build-example.md#ch65-s02-device)） |

MachineAccountQuota は、新しいリスクを止める項目なので第1波に置きます。0 にしても、Administrators、Domain Admins、作成の権限を委任された主体は参加を続けられるので、委任した参加の手順があれば、止まるのは委任を受けていない利用者の参加だけです（[第25章 2.2節](25-domain-join-secure-channel.md#ch25-join-delegation)）。その手順がまだない環境では、先に手順を作ってください。

第2波のうち、認証プロトコルの項目の並びは、2.5.2節の順序に従います。ベースラインの GPO は、第2波の項目を配る手段です。監査の設定を先に配り、止まる通信の記録がなくなった項目から、強制の値を配ります。

第3波のうち、特権の経路を断つ設計が Tier モデルです（[次の章](64-tier-model.md#ch64-overview)）。平常時に Tier モデルを導入するときは、展開の範囲（Tier 0 だけを対象にするか、Tier 1・Tier 2 まで広げるか）を運用の設計で決めてから進めます。PAW と管理経路（[第65章](65-paw-build-example.md#ch65-overview)）を用意する前に拒否の GPO を配ると、管理者が DC やサーバーを管理できなくなります。

侵害後に攻撃者を追い出す場合は、第66章の次の段階で、この章の第1波から第3波の項目を適用します。第66章の段階4〜段階5は、切断後にその日だけ使う一時的な特権アカウントで進め、段階6以降は人が使う新しい Tier 0 管理アカウントを基本に進めます。

- 段階4（[第66章 2.4節](66-post-compromise-forest-recovery.md#ch66-stage5-replace-dcs)）：クリーンな OS とホストへ DC を入れ替えます。
- 段階5（[第66章 2.5節](66-post-compromise-forest-recovery.md#ch66-post-recovery-hardening)）：下位の層へのログオン拒否 GPO を強制する前に、依存するサービスとスケジュール タスクを切り替え、事前の調査に基づき特権グループに入っているサービス アカウントを整理します（特権を外して残すものはグループから外し、特権を残す必要があるものはこの段階で作り直します）。あわせて、第1波の項目（MachineAccountQuota を 0 にすること、特権アカウントへの委任不可フラグ、Schema Admins の空化、弱いフラグと SPN の除去など）と、第2波のうち印刷に使っていない DC の Print Spooler の無効化を適用します。
- 段階7（[第66章 2.7節](66-post-compromise-forest-recovery.md#ch66-credential-rotation)）：組み込みの Administrator や `krbtgt` など削除できないアカウントを除き、人が使う古い管理アカウントはパスワード変更にとどめず削除し（新しい管理アカウントは段階5で作成済みです）、緊急用アカウントは削除して作り直し、特権を外したサービス アカウントのパスワード更新や切替済みの旧特権サービス アカウントの削除を行います。
- 段階9（[第66章 2.9節](66-post-compromise-forest-recovery.md#ch66-dc-redeployment)）：再接続の直前に、新しい Tier 0 管理アカウントによる管理を最終確認してから、予備として残していた一時的な特権アカウントを削除します。

一方、事前の監査や個別確認なしに一斉適用すると既存の認証や運用を止めうる項目（広範な `Protected Users` への一斉編入や、監査を経ない認証プロトコルの強制など）は、再接続の後に第2波・第3波として順に進めます（[第66章 2.9.1節](66-post-compromise-forest-recovery.md#ch66-hardening-strategic)）。

<a id="ch63-bl-exceptions" name="ch63-bl-exceptions"></a>

### 3.6 例外の管理とよくある失敗

前提：[3.4 導入の型](#ch63-bl-rollout)、[3.5 進める順番](#ch63-bl-waves)

直せない機器やアプリケーションは、対象を限定した例外にして、期限と所有者を付けて管理します。

<a id="ch63-bl-exceptions-register" name="ch63-bl-exceptions-register"></a>

#### 3.6.1 例外の記録

例外は、次の項目を付けて記録します。

| 項目 | 内容 | 例 |
| --- | --- | --- |
| 対象 | 例外にする機器、アカウント、サービス | 特定のサーバー1台、特定のサービス アカウント |
| 設定 | どの設定の、どの値か | RC4 の例外（アカウントの `msDS-SupportedEncryptionTypes` に `0x24`）、NTLM の例外の一覧 |
| 理由 | 直せない理由と、直す計画 | ベンダーが AES に未対応 |
| 所有者 | 判断し、解消する担当 | アプリケーションの担当 |
| 期限 | 解消か再承認の日 | 日付 |
| 見直し | 期限の前に、記録がまだ出ているかを確かめる | 監査のイベントの有無 |

例外は、広い設定ではなく、対象を限定した明示の設定で置きます。RC4 の例外は、DC 全体の `DefaultDomainSupportedEncTypes` を変えるのではなく、対象のサービス アカウントへ明示します。DC の既定が AES-SHA1 以外を含むと、KDC の起動のたびにイベント 205 の警告が出ます（[第31章 2.13.4節](31-kerberos.md#ch31-encryption-selection-3731c84)）。NTLM のブロックも、例外の一覧（`Block NTLM Server Exception List` など）へ対象を加えます（[第32章 3.6節](32-ntlm-authentication.md#ch32-reduction-plan)）。明示した例外にも弱い暗号のリスクは残るので、例外ごとに、対象、期限、解消の計画を管理します。

緊急用のアクセス（ブレーク グラスのアカウント）も、接続元やサインイン方式を制限して管理者を全員締め出すおそれのあるポリシー（認証ポリシーとサイロ、スマート カードの必須など）の対象から外す特別な例外として管理します。一方、下位の層へのログオン拒否の GPO は緊急用アカウントにも効かせたままとし、使う場所は DC のコンソールに限ります。このアカウントの利用は常に監視し、想定していない場面で使われたときは侵害とみなして対処します。パスワードで運用する場合は長いパスワードを2つに分けて金庫などに保管し、そうでなければスマート カードでのサインインを求めてカードを厳重に保管します。監視に使うイベント（4624・4768 など）は[第67章 2.2節](67-security-audit-logs.md#ch67-auth-events)・[2.3節](67-security-audit-logs.md#ch67-logon-events)にあります。また、PAW は2台以上を前提にして、1台が DC に届かなくなっても別の PAW から Windows LAPS のパスワードを復号できる状態を保ちます。オンプレミスのブレーク グラスのアカウントと複数台の PAW の設計は[第65章 2.1.1節](65-paw-build-example.md#ch65-multi-paw-breakglass)に、クラウド側の緊急用アカウントは[第65章 2.11節](65-paw-build-example.md#ch65-s09-accounts)にあります。

<a id="ch63-bl-exceptions-failures" name="ch63-bl-exceptions-failures"></a>

#### 3.6.2 よくある失敗

| 失敗 | 何が起きるか | 防ぎ方 |
| --- | --- | --- |
| 監査なしで強制する | 止まる相手が分からないまま、通信が止まる。DC の「Incoming NTLM traffic」を Deny all accounts にすると、ドメインの参加が状態コード 0x32 で失敗する（[第32章 3.5節](32-ntlm-authentication.md#ch32-restrict-ntlm)） | 監査の記録で、止まる相手を先に調べる（3.4節） |
| 管理者がログオンできなくなる | 組み込みの Administrator を拒否する GPO をドメイン直下にリンクすると、災害復旧に使えなくなるおそれがある。DC に Enterprise Admins や Domain Admins などの拒否が誤って適用されると、拒否は許可より優先されるため、入れ子のグループを通じて DC を管理するアカウントや緊急用アカウントまで DC へログオンできなくなる | 組み込みの Administrator の拒否はドメイン直下にリンクしない。Enterprise Admins、Domain Admins、Administrators の拒否はメンバー サーバーとワークステーションの OU に限り、DC の OU に置く拒否は組み込みの Administrator の4つだけにする。Tier 0 管理者向けの拒否 GPO を未分類端末の安全網としてドメイン直下に置く場合は、`Domain Controllers` OU、DC 以外の Tier 0 資産の OU、Tier 0 PAW の OU を除外し、拒否の対象のグループに組み込みの Administrator が入っていないことを確かめる（除外の方法は[2.3節](#ch63-logon-restriction)、[第64章 3.1.2節](64-tier-model.md#ch64-logon-deny-rights-169eeba)）。展開前にグループを展開して対象を確かめる |
| 例外が恒久になる | 期限のない例外が積み重なり、強化した設定が実質的に元へ戻る | 所有者と期限を付け、見直しを定期の点検に入れる（3.6.1節） |
| ベースラインと既存の GPO が競合する | 同じ権利や値を2つの GPO が定義し、優先される GPO の一覧で丸ごと置き換わる | 取り込む前に、Policy Analyzer で既存の GPO と比べ、優先される GPO を `gpresult` などで確かめる（[第47章 2.3節](47-security-settings.md#ch47-security-processing)） |
| 解除したのに戻らない | ACL、UEFI ロックのある設定、高度な監査は、GPO を外しても元の値に戻らない | 解除した後の値を項目ごとに決めておき、記録しておいた値で上書きする |

例外を一覧で管理した場合と、記録を置かずに運用した場合の分岐を[図63-17](#figure-63-ad-hardening-18)に示します。

<a id="figure-63-ad-hardening-18" name="figure-63-ad-hardening-18"></a>

![図63-17 例外の台帳と期限](../images/63-ad-hardening-18.png)

**図63-17**　例外の台帳と期限

[図63-17](#figure-63-ad-hardening-18)のとおり、一覧に対象、理由、所有者、期限を記録して期限前に見直せば例外は解消か再承認へ収束するのに対し、一覧を置かずに例外を積み重ねると見直しが抜け、強化した設定が実質的に元へ戻ってしまいます。

<a id="ch63-bl-ws2025-defaults" name="ch63-bl-ws2025-defaults"></a>

### 3.7 Windows Server 2025 で安全側に変わった既定

前提：[第74章 1.2 移行で変わる既定の動作とセキュリティ強化](74-windows-server-2025-migration.md#ch74-ov-security-changes)、[第18章 3.1 Windows Server 2025 の既定とアップグレード](18-ldap-security.md#ch18-server-defaults)

Windows Server 2025 では、DC のハーデニングに関わる既定のいくつかが、安全な値へ変わりました[[3]](#ch63-ref-3)。新しく作った環境にだけ当たるものと、既存の環境に前の設定が残るものがあります。移行のときの影響は[第74章 1.2節](74-windows-server-2025-migration.md#ch74-ov-security-changes)に示します。

| 領域 | Windows Server 2025 の既定 | 既存の環境での当たり方 | 詳しい節 |
| --- | --- | --- | --- |
| LDAP 署名 | 新しい AD の展開では、署名が必須。強制のポリシーは、未構成でも有効として扱われる | アップグレードでは、設定済みの署名のポリシーが維持される。署名のポリシーが未設定だった DC は、アップグレードの後に署名を要求する。既存のフォレストへ Windows Server 2025 の DC を足しても、ほかの DC の要件は変わらない。Windows Server 2022 以前の DC では、署名は任意のまま | 第18章 3.1節 |
| LDAP のチャネル バインディング | 新しい展開では When supported。CBT のない接続の監査は、既定で有効 | アップグレードでは、設定済みのポリシーが維持される。アップグレードや DC の追加では、GPO と各 DC の `LdapEnforceChannelBinding` の実効値を読む | 第18章 3.1節 |
| LDAP の機密属性 | 機密属性の追加、検索、変更は、接続が暗号化されているときだけ許可する | `dsHeuristics` の31文字目で、この要件を無効にできる | 第74章 1.2節 |
| Kerberos の暗号 | DC は RC4 の TGT を発行しない。`SupportedEncryptionTypes` のレジストリは無視され、GPO の値を使う | Windows Server 2025 の DC だけの動作。サービス チケットの既定が AES-SHA1 だけになる変更（KB5073381）は、この更新を適用した DC に共通 | [第31章 2.13.3節](31-kerberos.md#ch31-encryption-selection-90262f2) |
| 証明書の強い対応付け | Full Enforcement（2025年2月11日の更新で既定） | 更新を当てた DC の動作。未更新の DC は変わらない | [第58章 3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline) |
| SAM のリモートからのパスワード変更 | 古いメソッド（`SamrChangePasswordUser`、`SamrOemChangePasswordUser2`、`SamrUnicodeChangePasswordUser2`）は、既定で拒否する。AES を使う `SamrUnicodeChangePasswordUser4` は許可する。Protected Users のメンバーと、メンバー サーバーのローカル アカウントは、`SamrUnicodeChangePasswordUser4` も拒否する | GPO「Configure SAM change password RPC methods policy」で制御する | 第74章 1.2節 |
| コンピューター アカウントの既定のパスワード | コンピューター名と同じ既定のパスワードの設定を、DC が拒否する。Active Directory 管理センターと Active Directory ユーザーとコンピューターは、pre-Windows 2000 のコンピューター アカウントを作らない | GPO「Domain controller: Refuse setting default machine account password」で制御する | 第74章 1.2節 |
| NetBIOS による DC の探索、メールスロット | NetBIOS による探索は、既定で許可しない（`BlockNetBIOSDiscovery`）。リモート メールスロットは、既定で無効 | DNS の `_msdcs` の [SRV レコード](../GLOSSARY.md#term-srv)の解決が前提になる | 第74章 1.2節 |
| NTLM、SMB | NTLMv1 を削除。SMB クライアントの NTLM のブロックを追加。SMB の認証のレート リミッターは、既定で2000ミリ秒。SMB 署名は、送信接続で既定で必須 | NTLMv1 の削除と SMB の機能は、Windows Server 2025 と Windows 11 24H2 以降の動作。OS、エディション、接続の方向で署名の要求が違うので、すべての接続で署名が保証されるわけではない | [第32章 3.6節](32-ntlm-authentication.md#ch32-reduction-plan) |
| LAN Manager のハッシュ | 「Do not store LAN Manager hash value on next password change」の GPO は削除された | 新しい Windows には適用されない | [第32章](32-ntlm-authentication.md#ch32-overview) |
| Credential Guard | 要件を満たすドメイン参加のサーバーで、既定で有効（UEFI ロックなし） | DC は対象外（[2.6.5節](#ch63-dc-lsa)） | [第33章 3.2節](33-interactive-logon.md#ch33-credential-protection) |
| 新しいフォレスト | 機能レベルは、Windows Server 2016 以上が必須 | 既存のフォレストは対象外 | [第23章](23-functional-levels.md#ch23-overview) |

「既存の環境での当たり方」の列に設定の名前だけを挙げた行は、Windows Server 2025 の DC の動作です。その設定の実効値を、DC ごとに読んで確かめてください。

既定が変わっても、環境の実効値は DC ごとに違います。新しい DC を既存のフォレストへ足すと、署名の要件が既存の DC とそろわない時期ができます。ベースラインの GPO で明示の値にして、DC の間の差をなくします。

Windows Server 2025 の新しい展開で安全側に変わった既定であっても、既存のドメインでは手動での強化と確認が残ります。アップグレード時の既存ポリシーの維持、Windows Server 2022 以前の DC の混在、Credential Guard の DC 対象外といった条件があるためです。

<a id="ch63-bl-values" name="ch63-bl-values"></a>

### 3.8 設定値・既定値・上限の一覧

前提：[3.2 DC 用のベースラインが設定する主な値](#ch63-bl-dc-values)、[3.7 Windows Server 2025 で安全側に変わった既定](#ch63-bl-ws2025-defaults)

| 設定 | OS の既定値 | SCT の GPO の値 | 節 |
| --- | --- | --- | --- |
| LDAP サーバーの署名の強制（`NTDS\Parameters\LDAPServerEnforceIntegrity`） | Windows Server 2025 の新しい展開は、未構成で有効として扱う。2022 以前は署名が任意 | 1 | [3.2.2節](#ch63-bl-dc-secopts) |
| LDAP のチャネル バインディング（`NTDS\Parameters\LdapEnforceChannelBinding`） | 0 Never（2022 以前）。1 When supported（2025 の新しい展開） | 2 Always | 3.2.2節 |
| LDAP クライアントの署名（`Services\LDAP\LDAPClientIntegrity`） | 1 Negotiate signing | 1 | 3.2.2節 |
| LAN Manager 認証レベル（`Lsa\LmCompatibilityLevel`） | 値がないときの実効値は 3（Send NTLMv2 response only） | 5 | 3.2.2節 |
| NTLM のドメインの中の監査（`Netlogon\Parameters\AuditNTLMInDomain`） | 未設定（Disable） | 7 Enable all | 3.2.2節 |
| NTLM の受信の監査（`MSV1_0\AuditReceivingNTLMTraffic`） | 未設定（Disable） | 2 | 3.2.2節 |
| NTLM の送信（`MSV1_0\RestrictSendingNTLMTraffic`） | 0 Allow all | 1 Audit all | 3.2.2節 |
| NTLM のセッション セキュリティ（`NTLMMinClientSec`／`NTLMMinServerSec`） | 536870912（128ビットの暗号化だけ。[第32章 2.6.1節](32-ntlm-authentication.md#ch32-observe-lm-level)） | 537395200 | 3.2.2節 |
| SMB の署名（サーバーとクライアントの `RequireSecuritySignature`） | Windows Server 2025 は、送信接続で既定で必須 | 1 | 3.2.2節 |
| SMB の最小バージョン | 設定なし | SMB 3.0.0 | 3.2.2節 |
| セキュア チャネル（`requiresignorseal` など4つ） | 1 | 1 | 3.2.2節 |
| 匿名の列挙（`RestrictAnonymous`、`RestrictAnonymousSAM`） | ― | 1、1 | 3.2.2節 |
| LSA の保護（`RunAsPPL`） | 未構成 | Enabled with UEFI Lock | [3.2.3節](#ch63-bl-dc-lsa) |
| LSASS へのカスタムの SSP と AP の読み込み | Enabled | Disabled | 3.2.3節 |
| Security ログの最大サイズ | 20 MB（[第47章 3.4節](47-security-settings.md#ch47-settings-limits)） | 196608 KB（192 MB） | 3.2.3節 |
| 高度な監査の優先（`SCENoApplyLegacyAuditPolicy`） | 実効は有効。既定の GPO では未定義 | 1 | 3.2.2節 |
| ROCA の鍵の検証 | Audit | Block | 3.2.3節 |
| Kerberos Service Ticket Operations の監査 | ― | 失敗 | [3.2.4節](#ch63-bl-dc-audit) |
| パスワードとロックアウト（8つの設定） | [3.2.5節](#ch63-bl-domain-security)の表の「既定」の列 | 3.2.5節の表の「値」の列 | 3.2.5節 |
| パスワードの最長有効期間 | 42日（Default Domain Policy） | 設定しない | 3.2.5節 |
| MachineAccountQuota（`ms-DS-MachineAccountQuota`） | 10 | 設定しない（勧める値は 0） | [3.3節](#ch63-bl-not-covered) |
| Credential Guard | DC は既定の有効化の対象外 | Disabled（DC 用の VBS の GPO） | [3.3.1節](#ch63-bl-not-covered-cg) |
| Print Spooler（`Spooler`） | 動作 | 設定しない（OSConfig の一覧は無効） | [2.6.4節](#ch63-dc-spooler) |
| NTLMv1 の SSO（`BlockNtlmv1SSO`） | 値がなければ、Credential Guard が無効なデバイスでは 2026年10月13日の更新から拒否。MS-CHAPv2 を使う Wi-Fi・有線・VPN の SSO に影響する | 設定しない | [3.4節](#ch63-bl-rollout) |
| RC4（`DefaultDomainSupportedEncTypes`） | 明示していないときは `0x18`（AES-SHA1 だけ） | 設定しない | 3.4節 |
| 証明書の強い対応付け（`StrongCertificateBindingEnforcement`） | 未設定は Full Enforcement（値 2） | 設定しない | 3.4節 |

「設定しない」は、SCT の GPO がその値を定義していないことを表します。「―」は、OS の既定値を本章で扱っていない行です。既定値の説明は、[第18章 3.2節](18-ldap-security.md#ch18-reference-values)、[第47章 3.4節](47-security-settings.md#ch47-settings-limits)、[第67章 3.5節](67-security-audit-logs.md#ch67-values)にあります。

<a id="ch63-hands-on" name="ch63-hands-on"></a>

## 4. 実機で確かめる：設定を変える前と後の動作の違い

<a id="ch63-ho-tools" name="ch63-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

この章の確認は、設定値の表示ではなく、設定を変える前と後で動作がどう変わるかを比べます。各コマンドの1行目のコメントに、実行する機械と権限を示します。指定がなければ、Domain Admins のメンバーとして管理者で起動した PowerShell で、`dc01` 上で実行してください。`dc02` のコマンドは、`dc01` から `Enter-PSSession -ComputerName dc02.ad.example.com` または `Invoke-Command` で実行します。4.7.3節の GPO を当てた後の `dc02` では、組み込みの Administrator（RID 500）ではなく、Domain Admins のメンバーの別のアカウントを使います（理由は[4.7.3節](#ch63-observe-baseline-apply)）。

使う道具は、PowerShell の ActiveDirectory、GroupPolicy、PrintManagement の各モジュール、`klist`、`repadmin`、`auditpol`、`secedit`、`gpupdate`、`gpresult`、[グループ ポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）、イベントビューアー（`eventvwr.msc`）です。4.7節では、Microsoft の Security Compliance Toolkit（SCT）のベースラインの zip（`Windows Server 2025 Security Baseline - 2602.zip`、`GptTmpl.inf` と `audit.csv` を含む）と Policy Analyzer を使います。DC ではブラウザーを使わないので（[2.6.2節](#ch63-dc-os-admin-path)）、これらはインターネットに出られる別の端末で入手し、`dc01` と `dc02` の両方の `C:\Hardening\sct` へコピーします。zip は、4.7.1節（`dc02`）と 4.7.3節（`dc01`）でそれぞれの `C:\Hardening\sct\baseline` へ展開して使います。OSConfig で配る環境では、省略できる PowerShell モジュール `Microsoft.OSConfig` を使います。入手端末で `Save-Module -Name Microsoft.OSConfig -Path <保存先>` として保存し、`dc02` へコピーして、`Import-Module <保存先>\Microsoft.OSConfig\*\Microsoft.OSConfig.psd1` で読み込みます[[6]](#ch63-ref-6)。

権限は、状態を変える操作と、一覧の作成で違います。試験用のオブジェクトの作成と属性の変更は Domain Admins 相当で行います。4.2節の一覧は、対象のすべての属性を読める権限で実行します。`userAccountControl` や `pwdLastSet` は Account Restrictions のプロパティ セットで、Authenticated Users の既定の読み取りに含まれません[[51]](#ch63-ref-51)。読めない権限で実行すると、フィルターがエラーなしで少ない件数を返します。4.4節の確認では、権限の違いによる読み取りの差を見ます。この比べは、一般の試験用ユーザーで行います。

4.7節は DC の OS の設定を変え、4.8節は再起動まで及びます。この確認は、使い捨てにできる試験用のフォレストで行い、戻しは、取っておいた記録を使うコマンドで行います。戻した後は、当てる前の記録と比べて、元の状態に戻ったことを確かめます。戻せなくなったときは、DC を作り直せることが前提です。仮想 DC をチェックポイントへ戻してよいのは、[VM-Generation ID](../GLOSSARY.md#term-vm-generation-id) に対応した基盤の仮想 DC だけです。標準チェックポイントは、Active Directory のようにノード間で複製するシステムでデータ不整合を招くおそれがあります（[第26章 2.6節](26-virtualized-domain-controllers.md#ch26-protection-limits)）。チェックポイントへ戻した場合は、[第26章 4.5節](26-virtualized-domain-controllers.md#ch26-observe-safe-restore)の確認を行います。

最初に、記録の保存先と試験用の OU を用意してください。後の確認で使う、記録が空でないことを確かめる関数も、ここで定義します。関数は、使う機械（`dc01`、`dc02`）ごとに一度定義します。

```powershell
# dc01 で。第4部の開始前に実行する
New-Item -ItemType Directory -Path 'C:\Hardening' -Force | Out-Null
$base = 'DC=ad,DC=example,DC=com'
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'Tests'" -SearchBase $base -SearchScope OneLevel -Server dc01.ad.example.com)) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $base -ProtectedFromAccidentalDeletion $false -Server dc01.ad.example.com
}
New-ADOrganizationalUnit -Name 'Hardening' -Path "OU=Tests,$base" -ProtectedFromAccidentalDeletion $false -Server dc01.ad.example.com

# 記録のファイルがない、または空のときに、例外で止める関数
function Assert-Record {
    param([string[]]$Path)
    foreach ($p in $Path) {
        if (-not (Test-Path -LiteralPath $p) -or (Get-Item -LiteralPath $p).Length -eq 0) { throw "記録がありません：$p" }
    }
}
```

```powershell
# dc01 で。第4部のすべての確認と、各節の戻しを終えたら、試験用の OU と両 DC のフォルダーを削除する
Remove-ADOrganizationalUnit -Identity "OU=Hardening,OU=Tests,DC=ad,DC=example,DC=com" -Recursive -Confirm:$false -Server dc01.ad.example.com
Remove-Item -LiteralPath 'C:\Hardening' -Recurse -Force -ErrorAction SilentlyContinue
Invoke-Command -ComputerName 'dc02.ad.example.com' -ScriptBlock { Remove-Item -LiteralPath 'C:\Hardening' -Recurse -Force -ErrorAction SilentlyContinue }
```

第4部で作成・変更するオブジェクトを次の表に示します。試験用のユーザーは `OU=Hardening,OU=Tests,DC=ad,DC=example,DC=com` に作ります。

| オブジェクト | 種類 | 作成・使用する節 | 片付ける節・戻し方 |
| --- | --- | --- | --- |
| `C:\Hardening`（`dc01`、`dc02`） | フォルダー（記録、CSV、zip の展開先） | 4.1 で `dc01` に作り、各節で使う | 4.1 の末尾の片付け。4.4、4.7、4.8 の記録は、戻したことを比べた後に消す |
| `Hardening`（`OU=Hardening,OU=Tests,…`） | OU | 4.1 で作成し、4.3〜4.5・4.7 の試験用ユーザーを置く | 4.1 の末尾の片付けで削除 |
| `hd-deleg-u01`、`Remote Management Users` の一時所属 | 試験用ユーザー（`AccountNotDelegated` を切り替え）と WinRM 接続用の一時所属 | 4.3 | 4.3 の末尾でグループから外してユーザーを削除 |
| `dc01`・`dc02` の Credential Guard | 既存の機能の状態（接続元・接続先の両方で確認） | 4.3 の最初で確かめる | 原則変更しない（動作している場合は無効な端末・DC を使うか、使い捨ての検証環境でのみ一時無効化して戻す） |
| `hd-pre-u01`、`hd-pre-t01` | 試験用ユーザー | 4.4 | 4.4 の末尾で削除 |
| Pre-Windows 2000 Compatible Access のメンバー | 既存のグループの属性 | 4.4 で一時的に空にする | 4.4 の末尾で、記録した値へ戻し、一致を確かめる |
| `hd-pwd-u01` | 試験用ユーザー（`PasswordNotRequired` を切り替え） | 4.5 | 4.5 の末尾で削除 |
| `dc02` の `Spooler` | 既存のサービス | 4.6 で停止して無効にする | 4.6 の末尾で、記録した元の起動の種類へ戻して起動 |
| `hd-ntlm-u01` | 試験用ユーザー（NTLM 接続試験用） | 4.7.2 で作成し、4.7.2・4.7.4 で使用 | 4.7.4 の末尾で削除 |
| `Hardening-Test-DC`、`Hardening-Test-KerbAudit` | GPO（Domain Controllers OU にリンク、`dc02$` だけに適用） | 4.7.3 | 4.7.4 でリンクと GPO を削除 |
| `dc02` の実効の設定（権利、レジストリの値、監査、`AppIDSvc`） | GPO で変わる設定 | 4.7.3 | 4.7.4 で、記録で上書きし、4種類の比較で一致を確かめる |
| `dc02` の `LSASS.exe` の `AuditLevel`、`Lsa` の `RunAsPPL` | レジストリの値 | 4.8 | 4.8 の末尾で、記録した値へ戻して再起動 |

状態を変える操作を次の表に示します。

| 操作 | 変わること | 戻し方と確認 |
| --- | --- | --- |
| 試験用ユーザー `hd-deleg-u01` を `Remote Management Users` へ一時追加し、委任不可のフラグ（`AccountNotDelegated`）を切り替える（4.3節） | 一般ユーザーが `dc02` へ WinRM 接続できるようになり、非制約委任が既定で有効な `dc02` への接続時に TGT が転送されるかを前後で比べられる | 確認の直後に `Remote Management Users` から外し、試験用ユーザーを削除する |
| Pre-Windows 2000 Compatible Access のメンバーを空にし、`ADWS` を再起動する（4.4節） | ドメイン内のオブジェクトを一般ユーザーが読める属性の範囲が狭まり、`ADWS` のキャッシュ済みトークンが更新される | 記録したメンバーを戻し、`Compare-Object` で記録と一致したことを確かめ、`ADWS` を再起動してから試験用ユーザーを削除する |
| 試験用ユーザーに `PASSWD_NOTREQD`（`0x20`）を付け外しして空のパスワードを設定する（4.5節） | フラグが付いている間はドメインのパスワード ポリシーにかかわらず空のパスワードが受理される | 確認の直後に試験用ユーザーを削除する。有効にしたまま残さない |
| `dc02` の Print Spooler を停止して無効にする（4.6節） | `dc02` で `Get-Printer` などの印刷 RPC が失敗し、古い印刷キューの自動削除が止まる | 記録した起動の種類へ戻して起動し、4.6節の確認コマンドを再実行する |
| ベースラインの GPO を `dc02$` だけに当てる（4.7.3節） | ユーザー権利、セキュリティ オプション、`AppIDSvc` の起動の種類、高度な監査のサブカテゴリが GPO の値に変わる | リンクと GPO を削除しても、`SecEdit` が書き込んだ一部のレジストリ値は残り（タトゥーイング）、高度な監査も適用前の設定へは戻らない。4.7.2節の記録（`audit.csv`、`values.xml`、`secpol.inf`）で上書きし、4.7.4節の比較で差分 0 を確かめる |
| `dc02` で LSA の保護を監査モード（`AuditLevel = 8`）、続けて UEFI ロックなし（`RunAsPPL = 2`）で有効にして再起動する（4.8節） | 再起動の後、`lsass.exe` が保護されたプロセス（level 4）として起動し、署名要件を満たさないプラグインが読み込まれなくなる | 記録した `Lsa` の `RunAsPPL` と `LSASS.exe` の `AuditLevel` の値へ戻して再起動し、起動後の WinInit イベント 12 が 0件であることを確かめる。UEFI ロック付き（値 1）は使わない |

前後の比較がほかの章にすでにある項目もあります。MachineAccountQuota（[2.4.1節](#ch63-machine-account-quota)）は[第25章 4.8節](25-domain-join-secure-channel.md#ch25-observe-on-off)、特権グループの拒否の権利（[2.3節](#ch63-logon-restriction)）は[次の章 4.8節](64-tier-model.md#ch64-observe-tier-logon-deny)と[4.10節](64-tier-model.md#ch64-observe-deny-network-and-token-persistence)（[画面64-10](64-tier-model.md#ch64-screen-verify-62-14)）で確認できます。LDAP の署名とチャネル バインディング（[2.5節](#ch63-protocols)）は[第18章 4.3節](18-ldap-security.md#ch18-cbt-policy-250e863)と[第18章 4.6節](18-ldap-security.md#ch18-signing-cbt-events)（[画面18-19a](18-ldap-security.md#ch18-screen-verify-16-07-a)）、NTLM の監査は[第32章 4.6節](32-ntlm-authentication.md#ch32-observe-ntlm-audit)にあります。

<a id="ch63-observe-inventory" name="ch63-observe-inventory"></a>

### 4.2 現状を測る

前提：[2.9 状態の確認に使う値とコマンド](#ch63-observations)

設定を変える前の最初の作業は、直す対象の一覧を作ることです。[2.9節](#ch63-observations)の表のコマンドは、どれも読み取りだけで、1項目ずつ結果を見ます。次のスクリプトは、同じフィルターを続けて実行し、結果を1行1対象の一覧にして CSV へ書き出します。状態を変える操作はありません。`Wave` の列は、[3.5節](#ch63-bl-waves)で項目を割り当てた波です。対象のすべての属性を読める権限（Domain Admins 相当）で実行します。読めない権限で実行すると、`userAccountControl` を使うフィルターは該当なしになり、一覧が少なく出ます（[4.1節](#ch63-ho-tools)）。このコードを `C:\Hardening\inventory.ps1` として保存し、`C:\Hardening` で `.\inventory.ps1` として実行します。

```powershell
# dc01 で（Domain Admins）。読み取りだけ
$server = 'dc01.ad.example.com'
$root   = 'DC=ad,DC=example,DC=com'
$rows   = [System.Collections.Generic.List[object]]::new()
function Add-Row {
    param([string]$Item, [string]$Section, [string]$Wave, $Objects)
    @($Objects) | Where-Object { $_ } | ForEach-Object {
        $rows.Add([pscustomobject]@{ Wave = $Wave; Item = $Item; Target = "$_"; Section = $Section })
    }
}

$quota = (Get-ADObject -Identity $root -Properties 'ms-DS-MachineAccountQuota' -Server $server).'ms-DS-MachineAccountQuota'
if ($quota -ne 0) { Add-Row 'MachineAccountQuota' '2.4.1' 'Wave1' "ms-DS-MachineAccountQuota = $quota" }

$pre2000 = (Get-ADGroup -Identity 'Pre-Windows 2000 Compatible Access' -Properties member -Server $server).member
Add-Row 'Pre-Windows 2000 Compatible Access members' '2.4.2' 'Wave1' $pre2000

Add-Row 'Privileged accounts without NOT_DELEGATED' '2.4.3' 'Wave1' (
    Get-ADUser -LDAPFilter '(&(adminCount=1)(!(userAccountControl:1.2.840.113556.1.4.803:=1048576)))' -Server $server |
    Where-Object SamAccountName -ne 'krbtgt' | ForEach-Object SamAccountName)
Add-Row 'Unconstrained delegation (non-DC)' '2.4.3' 'Wave2' (
    Get-ADObject -LDAPFilter '(&(userAccountControl:1.2.840.113556.1.4.803:=524288)(!(primaryGroupID=516)))' -Server $server |
    ForEach-Object Name)
Add-Row 'Weak account flags' '2.4.4' 'Wave1' (
    Get-ADUser -LDAPFilter '(&(userAccountControl:1.2.840.113556.1.4.804:=6291616)(!(userAccountControl:1.2.840.113556.1.4.803:=2048)))' -Server $server |
    ForEach-Object SamAccountName)
Add-Row 'Privileged accounts with SPN' '2.4.4' 'Wave1' (
    Get-ADUser -LDAPFilter '(&(adminCount=1)(servicePrincipalName=*))' -Server $server |
    Where-Object SamAccountName -ne 'krbtgt' | ForEach-Object SamAccountName)
Add-Row 'PasswordNeverExpires (enabled)' '2.4.4' 'Wave2' (
    Get-ADUser -LDAPFilter '(&(userAccountControl:1.2.840.113556.1.4.803:=65536)(!(userAccountControl:1.2.840.113556.1.4.803:=2)))' -Server $server |
    ForEach-Object SamAccountName)

$pwdLastSet = (Get-ADUser -Identity krbtgt -Properties PasswordLastSet -Server $server).PasswordLastSet
$age = (New-TimeSpan -Start $pwdLastSet -End (Get-Date)).Days
Add-Row 'krbtgt password age (days)' '2.4.6' 'Wave2' "$age (pwdLastSet $($pwdLastSet.ToString('yyyy/MM/dd')))"

foreach ($g in 'Enterprise Admins', 'Domain Admins', 'Administrators', 'Schema Admins') {
    Add-Row "$g effective members" '2.2.1' 'Wave1/Wave3' (
        Get-ADGroupMember -Identity $g -Recursive -Server $server | ForEach-Object { "$g : $($_.SamAccountName)" })
}

$rows | Sort-Object Wave, Section | Export-Csv -Path 'C:\Hardening\inventory.csv' -NoTypeInformation -Encoding UTF8
$rows | Group-Object Item | Select-Object Count, Name | Sort-Object Name

# 書き出した一覧の先頭と、2.4節のディレクトリ構成の項目を確認する
Import-Csv C:\Hardening\inventory.csv | Select-Object -First 10 | Format-Table -AutoSize
Import-Csv C:\Hardening\inventory.csv | Where-Object Section -match '^2\.4' | Format-Table -AutoSize
```

<a id="ch63-screen-verify-74-01" name="ch63-screen-verify-74-01"></a>

![画面63-1 現状測定スクリプトの集計とディレクトリ構成の項目一覧](../images/captures/VERIFY-74-01.png)

**画面63-1**　現状測定スクリプトの集計とディレクトリ構成の項目一覧

[画面63-1](#ch63-screen-verify-74-01)は、項目ごとの件数（`Count`、`Name`）、`inventory.csv` の先頭10行、2.4節のディレクトリ構成の項目の順に示します。主な読み方を次の表に示します。

| 画面の箇所 | 出力の例 | 読み方 |
| --- | --- | --- |
| `MachineAccountQuota`（`2.4.1`） | `ms-DS-MachineAccountQuota = 10` | 既定値 `10` のまま残っています。第1波で `0` に下げます（[2.4.1節](#ch63-machine-account-quota)） |
| `Pre-Windows 2000 Compatible Access members`（`2.4.2`） | `CN=S-1-5-11,CN=ForeignSecurityPrincipals,…` | `Authenticated Users`（`S-1-5-11`）が含まれています。第1波で影響を確認して外します（[2.4.2節](#ch63-pre-win2000)） |
| `Privileged accounts with SPN`（`2.4.4`） | `adm-spn` | SPN を持つ特権アカウントです。Kerberoasting の標的になるため第1波で SPN の移行を計画します（[2.4.4節](#ch63-account-flags)） |
| `Weak account flags`（`2.4.4`） | `Guest`、`u-asrep` | 組み込み `Guest` の `PasswordNotRequired` と、事前認証不要（`DoesNotRequirePreAuth`）のアカウントが一覧化されます |
| `PasswordNeverExpires (enabled)`（`2.4.4`） | `u-neverexp` など（`Wave2`） | 無期限パスワード（`DONT_EXPIRE_PASSWORD`）が有効なアカウントです。サービスや機器への影響を確認して第2波で整理します（2.4.4節） |
| `krbtgt password age (days)`（`2.4.6`） | `<日数> (pwdLastSet <日付>)` | `krbtgt` のパスワード経過日数です。180日を超える場合は第2波で計画して更新します（[2.4.6節](#ch63-krbtgt)） |

一覧の `Item` と `Target` は1行が1つの対象で、件数の多い項目は集計で規模を見てから、対象ごとに所有者を決めます。`Section` は外す前に確かめることを書いた節、`Wave` は3.5節の波です。特権グループの実効のメンバーの行（`Wave1/Wave3`）は、休眠アカウントの除去を第1波、実際に使われている常設メンバーの削減を第3波として段階的に進めます（[2.2.1節](#ch63-reduce-privilege-members)）。そのまま機械的に削除せず、日常のメンバーがいないことと例外が保護した組み込みの Administrator だけであることを人が判断します。`adminCount=1` の行には過去に特権だったアカウントも出ます。

この手順は読み取りだけで、ディレクトリへの変更はありません。書き出した `C:\Hardening\inventory.csv` は、第4部全体の終了後に4.1節の片付けで削除します。

<a id="ch63-observe-not-delegated" name="ch63-observe-not-delegated"></a>

### 4.3 委任不可のフラグの有無による、前段への TGT の委任の違いを確認する

前提：[2.4.3 非制約委任と委任不可のフラグ](#ch63-delegation)、[第31章 4.10節](31-kerberos.md#ch31-observe-delegation)

「アカウントは重要なので委任できない」（`AccountNotDelegated`、委任不可のフラグ）は、委任の場面でそのアカウントの資格情報をほかのサービスに使わせない設定であり、ログオンの能力や権限には影響しません[[14]](#ch63-ref-14)。ドメイン コントローラーには既定で非制約委任（`TRUSTED_FOR_DELEGATION`）が付与されているため（[2.4.3節](#ch63-delegation)）、ここでは追加の設定変更なしに `dc02` を前段の委任先として使います。試験用ユーザー `hd-deleg-u01` の `AccountNotDelegated` を `False` から `True` へ切り替え、`dc02` 上のログオン セッションに利用者の TGT が転送されるかを比べます。非制約委任の仕組みは[第31章 2.12.2節](31-kerberos.md#ch31-delegation-e5b1fe3)にあります。

既定では一般ユーザーは DC への WinRM 接続を許可されていないため、この確認の間だけ `hd-deleg-u01` を `BUILTIN\Remote Management Users` に追加して `Invoke-Command` を実行できるようにし、確認後の片付けで必ず削除します（環境によっては `Microsoft.PowerShell` セッション構成の ACL 確認も必要です）。

> [!WARNING]
> 使い捨てにできる試験用のフォレストだけで行う操作です。試験用ユーザーを作成して `Remote Management Users` へ一時追加し、`AccountNotDelegated` を切り替えます。接続元の `dc01` または接続先の `dc02` で Credential Guard が動作していると（`SecurityServicesRunning` に `1` が含まれる場合）、フラグの有無にかかわらず Kerberos の非制約委任がブロックされます[[52]](#ch63-ref-52)。両方の機械で無効であることを事前に確かめ、接続元で有効になっている場合は Credential Guard が無効な別の端末から実行するか、使い捨ての試験用のフォレストでのみ一時的に無効化して確認後に戻してください。

```powershell
# dc01 で。接続元の dc01 と接続先の dc02 の両方で Credential Guard が無効（1 を含まない）であること、および dc02 の TrustedForDelegation を確かめる
'dc01.ad.example.com', 'dc02.ad.example.com' | ForEach-Object {
    $dg = Get-CimInstance -ComputerName $_ -Namespace root\Microsoft\Windows\DeviceGuard -ClassName Win32_DeviceGuard
    [pscustomobject]@{ Host = $_; SecurityServicesRunning = ($dg.SecurityServicesRunning -join ',') }
} | Format-Table -AutoSize
Get-ADComputer -Identity 'dc02' -Properties TrustedForDelegation -Server 'dc01.ad.example.com' |
    Format-Table Name, TrustedForDelegation -AutoSize

# 試験用ユーザーを作り、WinRM 接続のため Remote Management Users へ一時追加してから、委任不可のフラグが False の状態で dc02 へ接続する
$ouDn   = 'OU=Hardening,OU=Tests,DC=ad,DC=example,DC=com'
$server = 'dc01.ad.example.com'
$pw     = Read-Host -Prompt '試験用ユーザーのパスワード' -AsSecureString
New-ADUser -Name 'hd-deleg-u01' -SamAccountName 'hd-deleg-u01' -UserPrincipalName 'hd-deleg-u01@ad.example.com' `
    -Path $ouDn -AccountPassword $pw -Enabled $true -Server $server
Add-ADGroupMember -Identity 'Remote Management Users' -Members 'hd-deleg-u01' -Server $server
# dc02 への複製を待ってから接続する（未複製だと認証や WinRM の権限判定に失敗することがある）
$deadline = (Get-Date).AddMinutes(5)
do {
    $ok = (Get-ADGroupMember -Identity 'Remote Management Users' -Server 'dc02.ad.example.com' -ErrorAction SilentlyContinue).SamAccountName -contains 'hd-deleg-u01'
    if (-not $ok) { Start-Sleep -Seconds 5 }
} until ($ok -or (Get-Date) -gt $deadline)
if (-not $ok) { throw 'Remote Management Users への追加が dc02 に複製されていません' }
$c1 = [pscredential]::new('AD\hd-deleg-u01', $pw)

Get-ADUser 'hd-deleg-u01' -Properties AccountNotDelegated -Server $server | Format-Table SamAccountName, AccountNotDelegated -AutoSize
Invoke-Command -ComputerName 'dc02.ad.example.com' -Credential $c1 -ScriptBlock {
    whoami; klist | Where-Object { $_ -match 'Cached|Client:|Ticket Flags' }
}

# 委任不可のフラグを True に変えて、同じ接続と klist tgt を確かめる
Set-ADAccountControl -Identity 'hd-deleg-u01' -AccountNotDelegated $true -Server $server
Get-ADUser 'hd-deleg-u01' -Properties AccountNotDelegated -Server $server | Format-Table SamAccountName, AccountNotDelegated -AutoSize
Invoke-Command -ComputerName 'dc02.ad.example.com' -Credential $c1 -ScriptBlock {
    whoami; klist | Where-Object { $_ -match 'Cached|Client:|Ticket Flags' }
}
Invoke-Command -ComputerName 'dc02.ad.example.com' -Credential $c1 -ScriptBlock {
    klist tgt 2>&1 | Where-Object { $_ -match 'failed' }
}
```

<a id="ch63-screen-verify-74-02" name="ch63-screen-verify-74-02"></a>

![画面63-2 AccountNotDelegated の有無による TGT 委任の比較](../images/captures/VERIFY-74-02.png)

**画面63-2**　`AccountNotDelegated` の有無による TGT 委任の比較

[画面63-2](#ch63-screen-verify-74-02)では、`SecurityServicesRunning` が `{0}`（Credential Guard 無効）かつ `TrustedForDelegation = True` の `dc02` に対し、`hd-deleg-u01` のフラグを切り替えた前後の結果が並んでいます。

| 状態 | `AccountNotDelegated` | `whoami` | `dc02` 上の `klist` / `klist tgt` の結果 |
| --- | --- | --- | --- |
| 設定を変える前 | `False` | 接続成功 | `Cached Tickets: (1)`。転送された `krbtgt` TGT がキャッシュされ、`Ticket Flags 0x60a10000`（`forwardable forwarded renewable pre_authent name_canonicalize`）が付く |
| 設定を変えた後 | `True` | 接続成功 | `Cached Tickets: (0)`。`klist tgt` は `0x8009030e`（`No credentials are available in the security package`）を返し、TGT は転送されない |

接続そのもの（`whoami`）は前後とも成功しており、`AccountNotDelegated` が通常のログオンや管理操作を妨げず、委任による TGT 転送だけを止めることが確認できます。

確認を終えたら、`Remote Management Users` から外したうえで試験用ユーザーを削除して元へ戻してください。

```powershell
# dc01 で。一時所属を外し、試験用ユーザーを削除する
Remove-ADGroupMember -Identity 'Remote Management Users' -Members 'hd-deleg-u01' -Confirm:$false -Server 'dc01.ad.example.com'
Remove-ADUser -Identity 'hd-deleg-u01' -Confirm:$false -Server 'dc01.ad.example.com'
```

<a id="ch63-observe-pre2000" name="ch63-observe-pre2000"></a>

### 4.4 Pre-Windows 2000 Compatible Access を空にした前後で、一般ユーザーが読める属性を比べる

前提：[2.4.2 Pre-Windows 2000 Compatible Access](#ch63-pre-win2000)

このグループは、ユーザー オブジェクトに対して、一覧の表示、すべてのプロパティの読み取り、アクセス許可の読み取りの権限を持ちます。メンバーがドメインの全利用者を含む Authenticated Users などの広い主体だと、ほかのユーザーの属性を一般のユーザーが広く読めます[[51]](#ch63-ref-51)。Authenticated Users 自身に既定で与えられている権限は、全般、公開、個人、Web の情報と、アクセス許可の読み取りです[[51]](#ch63-ref-51)。`userAccountControl` と `pwdLastSet` は Account Restrictions のプロパティ セットに属し、この範囲に含まれません。このグループは、`tokenGroupsGlobalAndUniversal`（TGGAU）属性の読み取りにも使われます[[29]](#ch63-ref-29)。

確認は、一般の試験用ユーザー `hd-pre-u01` が、別のユーザー `hd-pre-t01` の属性のうち読めるものを、グループに `Authenticated Users`（`S-1-5-11`）がある状態と空にした状態で比べます。[Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）はトークンをキャッシュするため、グループ変更の前後に `Restart-Service ADWS` を実行してキャッシュ済みトークンを更新し、新しいトークンで評価させます。

> [!WARNING]
> 使い捨てにできる試験用のフォレストだけで行う操作です。組み込みグループ `Pre-Windows 2000 Compatible Access` のメンバーを一時的に空にし、`dc01` の `ADWS` サービスを再起動します。変更前に現在のメンバーを XML に記録し、確認の直後に復元して一致を確かめてください。

```powershell
# dc01 で。試験用ユーザーを作り、グループの現在のメンバーを記録する
$server = 'dc01.ad.example.com'
$ouDn   = 'OU=Hardening,OU=Tests,DC=ad,DC=example,DC=com'
$grp    = 'Pre-Windows 2000 Compatible Access'
$pw     = Read-Host -Prompt '試験用ユーザーのパスワード' -AsSecureString
'hd-pre-u01', 'hd-pre-t01' | ForEach-Object {
    New-ADUser -Name $_ -SamAccountName $_ -UserPrincipalName "$_@ad.example.com" -Path $ouDn `
        -AccountPassword $pw -Enabled $true -Description '試験用' -Department '試験' -Server $server
}
$cred = [pscredential]::new('AD\hd-pre-u01', $pw)
$members = [string[]]@((Get-ADGroup -Identity $grp -Properties member -Server $server).member)
Export-Clixml -InputObject $members -Path 'C:\Hardening\pre2000-members.xml' -ErrorAction Stop
Assert-Record 'C:\Hardening\pre2000-members.xml'
if ($members.Count -eq 0) {
    # メンバーが空の環境では、設定を変える前の状態を作るために Authenticated Users を一時的に加える
    Add-ADGroupMember -Identity $grp -Members ([System.Security.Principal.SecurityIdentifier]'S-1-5-11') -Server $server
}

function Get-ReadResult {
    param([string]$Tag)
    $dn = "CN=hd-pre-t01,$ouDn"
    $o  = Get-ADObject -Identity $dn -Server $server -Credential $cred -Properties *, tokenGroupsGlobalAndUniversal
    $o.PropertyNames | Sort-Object | Set-Content -Path "C:\Hardening\pre2000-$Tag.txt"
    [pscustomobject]@{
        Tag = $Tag; AttributeCount = @($o.PropertyNames).Count
        userAccountControl = $o.userAccountControl; pwdLastSet = $o.pwdLastSet
        TGGAU = ($o.tokenGroupsGlobalAndUniversal | Measure-Object).Count
    }
}

# 設定を変える前の読み取り（ADWS を再起動してキャッシュ済みトークンを更新）
(Get-ADGroup $grp -Properties member -Server $server).member
Restart-Service ADWS -WarningAction SilentlyContinue
Get-ReadResult -Tag 'before' | Format-Table -AutoSize

# 記録が確かにあるときだけメンバーを空にし、ADWS を再起動して読み直す
Assert-Record 'C:\Hardening\pre2000-members.xml'
Set-ADGroup $grp -Remove @{ member = [string[]](Get-ADGroup $grp -Properties member -Server $server).member } -Server $server
@((Get-ADGroup $grp -Properties member -Server $server).member).Count
Restart-Service ADWS -WarningAction SilentlyContinue
Get-ReadResult -Tag 'after' | Format-Table -AutoSize
Compare-Object (Get-Content C:\Hardening\pre2000-before.txt) (Get-Content C:\Hardening\pre2000-after.txt) | Format-Table -AutoSize
```

<a id="ch63-screen-verify-74-03" name="ch63-screen-verify-74-03"></a>

![画面63-3 Pre-Windows 2000 Compatible Access を空にした前後の属性読み取り結果](../images/captures/VERIFY-74-03.png)

**画面63-3**　`Pre-Windows 2000 Compatible Access` を空にした前後の属性読み取り結果

[画面63-3](#ch63-screen-verify-74-03)では、グループに `S-1-5-11`（`Authenticated Users`）がある状態（`before`）と、メンバーを `0` にして `ADWS` を再起動した状態（`after`）の差を示します。

| 状態 | `AttributeCount` | `userAccountControl` | `pwdLastSet` | `TGGAU` |
| --- | --- | --- | --- | --- |
| 設定を変える前（`before`） | `42` | `512` | 取得できる（FileTime 値） | `1` |
| 設定を変えた後（`after`） | `26` | 取得できない（空） | 取得できない（空） | `0` |

`Compare-Object` で `<=` が付いた 16個の属性（`userAccountControl`、`pwdLastSet`、`tokenGroupsGlobalAndUniversal`、`badPwdCount`、`lastLogon`、`logonCount`、`whenCreated` など）が、一般ユーザーから読めなくなりました。これは、一般ユーザーの読める範囲が `Authenticated Users` の既定の権限まで狭まった結果です。`tokenGroupsGlobalAndUniversal`（TGGAU）の件数が `0` になるため、この属性を読むアプリケーションが動かなくなることがあります。その場合は、`Authenticated Users` を戻さず、必要なコンピューター アカウントやサービス アカウントだけを `Windows Authorization Access Group` または本グループへ加えてください（[第34章 3.2.6節](34-security-principals.md#ch34-built-in-privilege-paths-a79e95c)）。アップグレードで引き継いだドメインでは、WAA に TGGAU の読み取りが自動では付かないため、先に確かめてください。

片付けとして、メンバーを元へ戻し、記録と一致したことを確かめ、`ADWS` を再起動してから試験用ユーザーを削除してください。

```powershell
# dc01 で
$server = 'dc01.ad.example.com'; $grp = 'Pre-Windows 2000 Compatible Access'
& {
    $ErrorActionPreference = 'Stop'
    Assert-Record 'C:\Hardening\pre2000-members.xml'
    $orig = @(Import-Clixml -Path 'C:\Hardening\pre2000-members.xml' | Where-Object { $_ })
    if ($orig.Count -gt 0) { Add-ADGroupMember -Identity $grp -Members $orig -Server $server }
    $now   = @((Get-ADGroup -Identity $grp -Properties member -Server $server).member)
    $extra = @($now | Where-Object { $_ -notin $orig })
    if ($extra.Count -gt 0) { Remove-ADGroupMember -Identity $grp -Members $extra -Confirm:$false -Server $server }
    $now = @((Get-ADGroup -Identity $grp -Properties member -Server $server).member)
    if (Compare-Object $orig $now) { throw 'メンバーが記録と違います。試験用ユーザーを削除せず、手で戻してください' }
    Restart-Service ADWS -WarningAction SilentlyContinue
    'hd-pre-u01', 'hd-pre-t01' | ForEach-Object { Remove-ADUser -Identity $_ -Confirm:$false -Server $server }
    Remove-Item -LiteralPath 'C:\Hardening\pre2000-members.xml', 'C:\Hardening\pre2000-before.txt', 'C:\Hardening\pre2000-after.txt' -ErrorAction SilentlyContinue
}
```

<a id="ch63-observe-passwd-notreqd" name="ch63-observe-passwd-notreqd"></a>

### 4.5 パスワード不要のフラグの有無による、空のパスワードの設定の成否を確認する

前提：[2.4.4 アカウント フラグと特権アカウントの SPN](#ch63-account-flags)

`PASSWD_NOTREQD`（`0x20`）が付いたアカウントは、ドメインのパスワード ポリシーによる長さ・複雑さの要件にかかわらずパスワードなしを許す扱いになります[[31]](#ch63-ref-31)[[53]](#ch63-ref-53)。Windows Server 2025 では、`-AccountPassword` を指定せずに `New-ADUser` を実行しても作成されるのは無効なアカウント（`userAccountControl = 514`）であり、`PASSWD_NOTREQD`（`0x20`）は自動では付きません。一方、組み込みの `Guest`（`66082`）や、`dsadd`・`net user /add` などの旧来の作成経路、移行で引き継いだアカウントには `0x20` が残ることがあります。ここでは、試験用ユーザーに `PASSWD_NOTREQD` を付けた状態（`546`）と外した状態（`514`）で空のパスワードのリセットを試し、結果を比べます。

> [!WARNING]
> 使い捨てにできる試験用のフォレストだけで行う操作です。試験用ユーザーに一時的に `PASSWD_NOTREQD` を付けて空のパスワードを受理させます。アカウントは無効（`-Enabled $false`）のまま扱い、確認の直後に削除してください。

```powershell
# dc01 で
$server = 'dc01.ad.example.com'
$ouDn   = 'OU=Hardening,OU=Tests,DC=ad,DC=example,DC=com'
Get-ADDefaultDomainPasswordPolicy -Server $server | Format-Table MinPasswordLength, ComplexityEnabled -AutoSize

# パスワードを指定せずに作成すると無効なアカウント（514）ができ、PASSWD_NOTREQD は付かない
New-ADUser -Name 'hd-pwd-u01' -SamAccountName 'hd-pwd-u01' -Path $ouDn -Enabled $false -Server $server

function Test-EmptyPasswordReset {
    param([string]$Name)
    try {
        Set-ADAccountPassword -Identity $Name -Reset -NewPassword (New-Object System.Security.SecureString) -Server $server -ErrorAction Stop
        $result = 'accepted'
    } catch {
        $result = 'rejected: ' + $_.Exception.Message
    }
    $u = Get-ADUser -Identity $Name -Server $server -Properties PasswordNotRequired, userAccountControl, PasswordLastSet
    [pscustomobject]@{ Name = $Name; PasswordNotRequired = $u.PasswordNotRequired; userAccountControl = $u.userAccountControl; Result = $result; PasswordLastSet = $u.PasswordLastSet }
}

# PASSWD_NOTREQD（0x20）を付けた状態（546）で空のパスワードを設定する
Set-ADAccountControl -Identity 'hd-pwd-u01' -PasswordNotRequired $true -Server $server
Get-ADUser 'hd-pwd-u01' -Properties PasswordNotRequired, userAccountControl -Server $server |
    Format-Table SamAccountName, PasswordNotRequired, userAccountControl -AutoSize
Test-EmptyPasswordReset -Name 'hd-pwd-u01' | Format-List

# PASSWD_NOTREQD を外した状態（514）で同じ操作を試す
Set-ADAccountControl -Identity 'hd-pwd-u01' -PasswordNotRequired $false -Server $server
Test-EmptyPasswordReset -Name 'hd-pwd-u01' | Format-List

# 組み込み Guest のフラグも確認する
Get-ADUser Guest -Properties PasswordNotRequired, userAccountControl, Enabled -Server $server |
    Format-Table SamAccountName, Enabled, PasswordNotRequired, userAccountControl -AutoSize
```

<a id="ch63-screen-verify-74-04" name="ch63-screen-verify-74-04"></a>

![画面63-4 PASSWD_NOTREQD の有無による空パスワード設定の成否と Guest の属性](../images/captures/VERIFY-74-04.png)

**画面63-4**　`PASSWD_NOTREQD` の有無による空パスワード設定の成否と `Guest` の属性

[画面63-4](#ch63-screen-verify-74-04)では、ドメインのパスワード ポリシーが `MinPasswordLength = 7`、`ComplexityEnabled = True` であるにもかかわらず、`PasswordNotRequired = True`（`userAccountControl = 546`）のときは空のパスワードの設定が `accepted` となり、`PasswordLastSet` が更新されています。フラグを外して `PasswordNotRequired = False`（`userAccountControl = 514`）に戻した直後は、同じ操作が `rejected: The password does not meet the length, complexity, or history requirement of the domain.` で拒否されます。`Guest` は `Enabled = False` のまま `PasswordNotRequired = True`（`userAccountControl = 66082`）が残っていることが分かります。

`PASSWD_NOTREQD` はアカウント単位のビットであり、ドメインのパスワード ポリシーを強化しても自動では消えません。運用中のアカウントから外すときは、先にポリシーを満たすパスワードが設定されていることを確かめます（[2.4.4節](#ch63-account-flags)）。

確認の直後に、試験用ユーザーを削除します。

```powershell
# dc01 で。確認の直後に試験用ユーザーを削除する
Remove-ADUser -Identity 'hd-pwd-u01' -Confirm:$false -Server 'dc01.ad.example.com'
```

<a id="ch63-observe-spooler" name="ch63-observe-spooler"></a>

### 4.6 DC の Print Spooler を止める前後の応答を確認する

前提：[2.6.4 Print Spooler](#ch63-dc-spooler)

Print Spooler を止めると、DC のサービスの状態は停止になり、スプーラーへの RPC 呼び出し（`Get-Printer -ComputerName`）が失敗する一方、AD DS の複製や Kerberos 認証には影響しないことを確認します。Windows 11 22H2 以降では既定で RPC over TCP が使われ、名前付きパイプ `spoolss` の受け付けは既定で無効です[[54]](#ch63-ref-54)。Windows Server 2025 の DC でも、`PipeSpoolss` 列は止める前から `False` になることがあります。

> [!WARNING]
> 使い捨てにできる試験用のフォレストだけで行う操作です。`dc02` の `Spooler` サービスを一時的に停止して無効にします。停止中は `dc02` からの印刷および古い印刷キューの自動削除が止まるため、元の起動の種類を記録してから実行し、確認の直後に戻してください。

`dc01` を比較対象に残し、`dc02` だけを止めて確認します。

```powershell
# dc01 で（管理者）。止める前に、dc02 の起動の種類を記録する
function Get-SpoolerState {
    param([string]$Dc)
    $svc  = Get-CimInstance -ClassName Win32_Service -Filter "Name='Spooler'" -ComputerName $Dc -Property Name, State, StartMode
    $rpc  = try { $null = Get-Printer -ComputerName $Dc -ErrorAction Stop; 'responded' } catch { 'FAILED: ' + $_.Exception.Message }
    $pipe = Invoke-Command -ComputerName $Dc -ScriptBlock { Test-Path '\\.\pipe\spoolss' }
    [pscustomobject]@{ DC = $Dc; State = $svc.State; StartMode = $svc.StartMode; GetPrinter = $rpc; PipeSpoolss = $pipe }
}
$dcs  = 'dc01.ad.example.com', 'dc02.ad.example.com'
$orig = (Get-CimInstance -ClassName Win32_Service -Filter "Name='Spooler'" -ComputerName 'dc02.ad.example.com').StartMode
Export-Clixml -InputObject $orig -Path 'C:\Hardening\spooler-startmode.xml' -ErrorAction Stop
Assert-Record 'C:\Hardening\spooler-startmode.xml'
$dcs | ForEach-Object { Get-SpoolerState -Dc $_ } | Format-Table -AutoSize

# dc02 の Spooler だけを停止して無効にし、AD DS の複製と Kerberos が正常なままか確かめる
Invoke-Command -ComputerName 'dc02.ad.example.com' -ScriptBlock { Stop-Service Spooler -Force; Set-Service Spooler -StartupType Disabled }
$dcs | ForEach-Object { Get-SpoolerState -Dc $_ } | Format-Table -AutoSize
repadmin /replsummary
klist get krbtgt/ad.example.com | Select-String 'retrieved'
```

<a id="ch63-screen-verify-74-05" name="ch63-screen-verify-74-05"></a>

![画面63-5 Print Spooler 停止前後の応答と AD DS 複製・Kerberos の正常性](../images/captures/VERIFY-74-05.png)

**画面63-5**　Print Spooler 停止前後の応答と AD DS 複製・Kerberos の正常性

[画面63-5](#ch63-screen-verify-74-05)では、停止前は両 DC（`dc01`・`dc02`）とも `Running / Auto / responded` だったのに対し、`dc02` だけを停止して無効にした後は `dc02` が `Stopped / Disabled` となり `GetPrinter` が `FAILED` に変わっています。`dc01` は `Running / Auto / responded` のままです。`PipeSpoolss` は停止前から `False` なので、RPC の応答は `Get-Printer` で確かめます。この状態で `repadmin /replsummary` は送信側（Source DSA）・受信側（Destination DSA）とも失敗0件（`0 / 5`）で、`klist get` も `has been retrieved successfully.` を返し、AD DS の複製と Kerberos 認証に影響がないことを示します。

確認後、記録した起動の種類へ戻して起動し、応答が回復したことを確かめます。

```powershell
# dc01 で。記録した起動の種類へ戻して起動し、応答を確かめる
$orig = Import-Clixml -Path 'C:\Hardening\spooler-startmode.xml'
$type = @{ Auto = 'Automatic'; Manual = 'Manual'; Disabled = 'Disabled' }[$orig]
Invoke-Command -ComputerName 'dc02.ad.example.com' -ArgumentList $type -ScriptBlock {
    param($t) Set-Service Spooler -StartupType $t; if ($t -ne 'Disabled') { Start-Service Spooler }
}
$dcs | ForEach-Object { Get-SpoolerState -Dc $_ } | Format-Table -AutoSize
Remove-Item -LiteralPath 'C:\Hardening\spooler-startmode.xml'
```

<a id="ch63-observe-baseline" name="ch63-observe-baseline"></a>

### 4.7 ベースラインとの差と、適用・解除による変化を確認する

前提：[3.1 セキュリティ ベースラインの配り方](#ch63-bl-delivery)、[3.2 DC 用のベースラインが設定する主な値](#ch63-bl-dc-values)

当てる確認は、使い捨てにできる試験用のフォレストだけで行います。

<a id="ch63-observe-baseline-compare" name="ch63-observe-baseline-compare"></a>

#### 4.7.1 現状との差を測る

DC の現状をベースラインと比べる方法は2つあります。SCT の GPO を配る環境は Policy Analyzer、OSConfig で配る環境は準拠の一覧を使います（[3.1.3節](#ch63-bl-delivery-choose)）。どちらも、比べたい DC の上で実行します。Policy Analyzer は、GPO の集合を、現在のローカル ポリシーとローカルのレジストリの設定に比べるので、`dc02` 以外の機械で動かすと、その機械の状態と比べた結果になります[[49]](#ch63-ref-49)。

```powershell
# dc02 のセッションで（管理者）。コピーした zip を、新しい空のフォルダーへ展開する
Expand-Archive -Path 'C:\Hardening\sct\Windows Server 2025 Security Baseline - 2602.zip' -DestinationPath 'C:\Hardening\sct\baseline'
Get-ChildItem 'C:\Hardening\sct\baseline' -Recurse -Filter '*.PolicyRules' | Select-Object FullName
```

Policy Analyzer は、`dc02` のコンソールか RDP で起動し、次の順で比べます。

1. 展開した zip の `Documentation` にある `.PolicyRules` のファイルを追加します。
2. 比べる相手に、現在のローカル ポリシーとレジストリの設定を選びます。
3. 比較を実行し、DC 用の GPO の行から、`dc02` の現状と値が違う行だけを抽出して見ます。結果は Excel へ書き出せます。

Policy Analyzer の GUI のほか、展開した DC 用の `GptTmpl.inf` と `audit.csv` を PowerShell で `dc02` の現行レジストリ・`secedit`・`auditpol` と突き合わせて差分を集計することもできます。次のコードを `dc02` の `C:\Hardening\compare-baseline.ps1` として保存し、`C:\Hardening` で `.\compare-baseline.ps1` として実行します（4.7.4節の適用後の確認でも同じスクリプトを再実行します）。OSConfig で配る環境では、省略できる PowerShell モジュール `Microsoft.OSConfig` を4.1節の方法で導入して準拠の一覧を取ります。

```powershell
# dc02 のセッションで（管理者）。展開した DC 用ベースライン（GptTmpl.inf・audit.csv）と現状を PowerShell で比較する
$gpo = Get-ChildItem 'C:\Hardening\sct\baseline' -Recurse -Filter GptTmpl.inf |
    Where-Object { Select-String -Path $_.FullName -Pattern 'AuditNTLMInDomain' -Quiet } | Select-Object -First 1
$inf = $gpo.FullName
$csv = Join-Path (Split-Path $gpo.DirectoryName -Parent) 'Audit\audit.csv'

# 1. [Registry Values] の全項目と現行レジストリを比較する
$regDiff = Get-Content $inf | ForEach-Object {
    if ($_ -match '^MACHINE\\(?<p>.+)\\(?<n>[^\\]+)=\d+,(?<v>.+)$') {
        $cur = (Get-ItemProperty "HKLM:\$($Matches.p)" -Name $Matches.n -EA SilentlyContinue).($Matches.n)
        $base = $Matches.v.Trim('"')
        [pscustomobject]@{ Name = $Matches.n; Baseline = $base; Current = if ($null -eq $cur) { '(not set)' } else { "$cur" }; Differs = ("$cur" -ne $base) }
    }
}
$regDiff | Group-Object Differs | Format-Table Count, Name -AutoSize
$regDiff | Where-Object Differs | Where-Object Name -match 'LdapEnforceChannelBinding|AuditNTLMInDomain|LmCompatibilityLevel|FilterAdministratorToken|LDAPServerEnforceIntegrity|RestrictSendingNTLMTraffic' | Format-Table -AutoSize

# 2. [Privilege Rights]（GptTmpl.inf と secedit /export）の差分を確認する（SID は名前にして比べる）
Remove-Item C:\Hardening\cur-secpol.inf, C:\Hardening\cur-audit.csv -ErrorAction SilentlyContinue
secedit /export /cfg C:\Hardening\cur-secpol.inf /areas USER_RIGHTS | Out-Null
$baseRights = @{}; $curRights = @{}
foreach ($pair in @(@($inf, $baseRights), @('C:\Hardening\cur-secpol.inf', $curRights))) {
    $inSection = $false
    foreach ($line in Get-Content $pair[0]) {
        if ($line -match '^\[(.+)\]') { $inSection = ($Matches[1] -eq 'Privilege Rights'); continue }
        if ($inSection -and $line -match '^(?<r>Se\w+)\s*=\s*(?<v>.*)$') {
            $pair[1][$Matches.r] = (($Matches.v -split ',') | ForEach-Object { $_.Trim().TrimStart('*') } | Where-Object { $_ } |
                ForEach-Object { try { ([Security.Principal.SecurityIdentifier]$_).Translate([Security.Principal.NTAccount]).Value -replace '^[^\\]+\\' } catch { $_ } } |
                Sort-Object) -join ','
        }
    }
}
$rightsDiff = $baseRights.Keys | Sort-Object | ForEach-Object {
    [pscustomobject]@{ Right = $_; Baseline = $baseRights[$_]; Current = "$($curRights[$_])"; Differs = ($baseRights[$_] -ne "$($curRights[$_])") }
}
$rightsDiff | Group-Object Differs | Format-Table Count, Name -AutoSize
$rightsDiff | Where-Object Differs | Format-Table -AutoSize -Wrap

# 3. 高度な監査（audit.csv と auditpol /backup）の差分を確認する（auditpol /backup は既存ファイルを上書きしないため上で削除済み）
auditpol /backup /file:C:\Hardening\cur-audit.csv | Out-Null
$setting = @{ '0' = 'No Auditing'; '1' = 'Success'; '2' = 'Failure'; '3' = 'Success and Failure' }
$curAudit = Import-Csv C:\Hardening\cur-audit.csv | Group-Object 'Subcategory GUID' -AsHashTable -AsString
$auditDiff = Import-Csv $csv | ForEach-Object {
    $c = $curAudit[$_.'Subcategory GUID'] | Select-Object -First 1
    [pscustomobject]@{ Subcategory = $_.Subcategory -replace '^Audit '; Baseline = $setting[$_.'Setting Value']; Current = $setting[$c.'Setting Value']; Differs = ($_.'Setting Value' -ne $c.'Setting Value') }
}
$auditDiff | Group-Object Differs | Format-Table Count, Name -AutoSize
$auditDiff | Where-Object Differs | Format-Table -AutoSize

if (-not (Get-Module -ListAvailable Microsoft.OSConfig)) { 'Microsoft.OSConfig is not installed on this DC' }

# Microsoft.OSConfig を導入した環境では、次のコマンドで準拠の一覧を取得できる
# Get-OSConfigDesiredConfiguration -Scenario 'SecurityBaseline/WindowsServer/2025/DomainController' |
#     Format-Table Name, @{ Name = 'Status'; Expression = { $_.Compliance.Status } }, @{ Name = 'Reason'; Expression = { $_.Compliance.Reason } } -AutoSize -Wrap
```

<a id="ch63-screen-verify-74-06" name="ch63-screen-verify-74-06"></a>

![画面63-6 DC 用のセキュリティ ベースラインと現状の差分比較](../images/captures/VERIFY-74-06.png)

**画面63-6**　DC 用のセキュリティ ベースラインと現状の差分比較

[画面63-6](#ch63-screen-verify-74-06)は、ベースライン未適用の Windows Server 2025 DC（`dc02`）を SCT の DC 用ベースラインと比べた結果です。

| 比較の区分 | 差分件数 | 主な差分の例（ベースライン値 vs 現状） |
| --- | --- | --- |
| レジストリ（全32項目） | 17項目が不一致・15項目が一致 | `AuditNTLMInDomain`（`7` vs 未設定）、`LdapEnforceChannelBinding`（`2` vs 未設定）、`LDAPServerEnforceIntegrity`（`1` vs 未設定）、`LmCompatibilityLevel`（`5` vs 未設定）、`FilterAdministratorToken`（`1` vs 未設定）、`RestrictSendingNTLMTraffic`（`1` vs 未設定） |
| ユーザー権利（全22項目） | 7項目が不一致・15項目が一致 | `SeNetworkLogonRight`（`Everyone` と `Pre-Windows 2000 Compatible Access` を削除）、`SeInteractiveLogonRight`（各種 Operators を削除）、`SeDenyRemoteInteractiveLogonRight`（`Guests` を追加） |
| 高度な監査のサブカテゴリ（全30項目） | 22項目が不一致・8項目が一致 | `Kerberos Service Ticket Operations`（ベースライン `Failure` vs 現状 `Success`）。そのまま当てると RC4 利用の成功イベント `4769` が止まる（[3.2.4節](#ch63-bl-dc-audit)） |

`Microsoft.OSConfig` は既定では DC に導入されていません（OSConfig を導入して準拠の一覧も取る場合は、SCT の GPO と版が異なるため、一部の項目で差の出方が変わります。[3.1.3節](#ch63-bl-delivery-choose)）。差の行はそのまま強制する対象ではなく、[3.4節](#ch63-bl-rollout)の表で、止まりやすいものと、影響を調べる記録を確かめ、[3.5節](#ch63-bl-waves)の波に割り当てます。この比較は読み取りだけで、DC の設定は変わりません。

<a id="ch63-observe-baseline-record" name="ch63-observe-baseline-record"></a>

#### 4.7.2 当てる前の状態を記録し、当てる前の接続を確かめる

GPO を当てると、DC 用の GPO の `[Registry Values]` に並ぶ値、ユーザー権利、`AppIDSvc` の起動の種類、高度な監査のサブカテゴリが変わります。戻したことを確かめるために、当てる前の状態を保存します。レジストリの値と `AppIDSvc` の起動の種類は、GPO のバックアップに並ぶ値を対象に現在の値を読んで保存し、ユーザー権利は `secedit`、高度な監査は `auditpol` で書き出します。

構成を[図63-18](#figure-63-ad-hardening-11)に示します。

<a id="figure-63-ad-hardening-11" name="figure-63-ad-hardening-11"></a>

![図63-18 ベースラインを当てる試験の構成](../images/63-ad-hardening-11.png)

**図63-18**　ベースラインを当てる試験の構成

[図63-18](#figure-63-ad-hardening-11)のとおり、リンクは `Domain Controllers` OU 全体ですが、適用は `dc02$` だけです。`dc01` と `dc02` の間で IP アドレスを指定した NTLM 接続を双方向に行い、GPO を適用した `dc02` にイベント `8001`（発信）・`8002`（受信）が記録され、適用していない `dc01` には記録されないことを比べます。

```powershell
# dc02 のセッションで（管理者）。当てる前の記録と、セッション再接続後も使える復元用ヘルパーを保存する
New-Item -ItemType Directory -Path 'C:\Hardening\before' -Force | Out-Null

# DC 用の GPO のバックアップにある [Registry Values] の全行から、対象の値の一覧を作って保存する
$inf = Get-ChildItem 'C:\Hardening\sct\baseline' -Recurse -Filter GptTmpl.inf |
    Where-Object { Select-String -Path $_.FullName -Pattern 'AuditNTLMInDomain' -Quiet } | Select-Object -First 1
if (-not $inf) { throw 'DC 用の GptTmpl.inf が見つかりません' }
$lines = Get-Content -LiteralPath $inf.FullName
$start = ($lines | Select-String -SimpleMatch '[Registry Values]' | Select-Object -First 1).LineNumber
$targets = for ($i = $start; $i -lt $lines.Count -and $lines[$i] -notmatch '^\['; $i++) {
    if ($lines[$i] -match '^MACHINE\\(?<path>.+)\\(?<name>[^\\]+)=(?<type>\d+),') { [pscustomobject]@{ Path = 'HKLM:\' + $Matches.path; Name = $Matches.name } }
}
$targets | Export-Clixml -Path 'C:\Hardening\before\targets.xml' -ErrorAction Stop
"対象の値：$(@($targets).Count) 個"

@'
function Assert-Record {
    param([string[]]$Path)
    foreach ($p in $Path) { if (-not (Test-Path -LiteralPath $p) -or (Get-Item -LiteralPath $p).Length -eq 0) { throw "記録がありません：$p" } }
}
function Get-BaselineSnapshot {
    $targets = Import-Clixml -Path 'C:\Hardening\before\targets.xml'
    $targets | ForEach-Object {
        $k = Get-Item -LiteralPath $_.Path -ErrorAction SilentlyContinue
        $exists = [bool]($k -and ($k.GetValueNames() -contains $_.Name))
        [pscustomobject]@{
            Path = $_.Path; Name = $_.Name; Exists = $exists
            Kind = if ($exists) { $k.GetValueKind($_.Name).ToString() } else { '' }
            Value = if ($exists) { $k.GetValue($_.Name) } else { $null }
        }
    }
    $svc = Get-CimInstance -ClassName Win32_Service -Filter "Name='AppIDSvc'"
    [pscustomobject]@{ Path = 'Service'; Name = 'AppIDSvc'; Exists = $true; Kind = 'StartMode'; Value = $svc.StartMode }
}
function Restore-BaselineSnapshot {
    param($Snapshot)
    foreach ($s in $Snapshot) {
        if ($s.Path -eq 'Service') {
            # AppIDSvc は保護されており Set-Service が Access is denied で失敗するため、secedit で起動の種類を戻す
            $code = @{ Auto = 2; Manual = 3; Disabled = 4 }[$s.Value]
            $svcInf = "[Unicode]`r`nUnicode=yes`r`n[Version]`r`nsignature=`"`$CHICAGO`$`"`r`nRevision=1`r`n[Service General Setting]`r`n`"$($s.Name)`",$code,`"`"`r`n"
            Set-Content -Path 'C:\Hardening\before\appid.inf' -Value $svcInf -Encoding Unicode
            secedit /configure /db C:\Hardening\before\appid.sdb /cfg C:\Hardening\before\appid.inf /areas SERVICES | Out-Null
            continue
        }
        if ($s.Exists) {
            if (-not (Test-Path -LiteralPath $s.Path)) { New-Item -Path $s.Path -Force | Out-Null }
            Set-ItemProperty -LiteralPath $s.Path -Name $s.Name -Value $s.Value -Type $s.Kind
        } else {
            Remove-ItemProperty -LiteralPath $s.Path -Name $s.Name -ErrorAction SilentlyContinue
        }
    }
}
'@ | Set-Content -Path 'C:\Hardening\before\baseline-helpers.ps1' -Encoding UTF8

. 'C:\Hardening\before\baseline-helpers.ps1'
Get-BaselineSnapshot | Export-Clixml -Path C:\Hardening\before\values.xml -ErrorAction Stop
# auditpol /backup は既存ファイルがあるとエラーで止まるため先に削除する
Remove-Item C:\Hardening\before\audit.csv, C:\Hardening\before\secpol.inf -ErrorAction SilentlyContinue
auditpol /backup /file:C:\Hardening\before\audit.csv
secedit /export /cfg C:\Hardening\before\secpol.inf | Out-Null
Assert-Record 'C:\Hardening\before\targets.xml', 'C:\Hardening\before\values.xml', 'C:\Hardening\before\audit.csv', 'C:\Hardening\before\secpol.inf'
auditpol /get /subcategory:"Kerberos Service Ticket Operations"
```

続けて、当てる前の NTLM の接続を確かめます。接続試験用の一般ユーザー `hd-ntlm-u01` を試験用 OU（`OU=Hardening,OU=Tests,DC=ad,DC=example,DC=com`）に作成し、`dc02` への複製を確認します。次に、IP アドレスを指定した SMB 接続（NTLM 認証）を `dc01` → `dc02` と `dc02` → `dc01` の双方向で行います。最後に、`Microsoft-Windows-NTLM/Operational` のイベント `8001`（発信 NTLM 監査）・`8002`（受信 NTLM 監査）・`8004`（メンバー サーバー経由の DC パススルー NTLM 監査）の件数を、両 DC で記録します。リモート イベント ログ管理のファイアウォール規則が閉じていると、`Get-WinEvent -ComputerName` は RPC 接続に失敗します。`-ErrorAction SilentlyContinue` 付きでは黙って `0` 件に見えるため、ここでは WinRM 経由の `Invoke-Command` で各 DC のローカルから件数を集計します。

```powershell
# dc01 で。接続試験用の一般ユーザー hd-ntlm-u01 を作成し、dc02 への複製を確認してから IP アドレスで双方向の NTLM 接続を行って切断する
$secPw = Read-Host -Prompt 'hd-ntlm-u01 の試験用パスワード' -AsSecureString
New-ADUser -Name 'hd-ntlm-u01' -SamAccountName 'hd-ntlm-u01' -UserPrincipalName 'hd-ntlm-u01@ad.example.com' `
    -Path 'OU=Hardening,OU=Tests,DC=ad,DC=example,DC=com' -AccountPassword $secPw -Enabled $true -Server 'dc01.ad.example.com'
$deadline = (Get-Date).AddMinutes(5)
do {
    $u = Get-ADUser -Filter "SamAccountName -eq 'hd-ntlm-u01'" -Server 'dc02.ad.example.com'
    if (-not $u) { Start-Sleep -Seconds 5 }
} until ($u -or (Get-Date) -gt $deadline)
if (-not $u) { throw 'hd-ntlm-u01 が dc02 に複製されていません' }
Get-ADUser -Identity 'hd-ntlm-u01' -Server 'dc02.ad.example.com' | Format-Table SamAccountName, Enabled -AutoSize
$pw     = [Net.NetworkCredential]::new('', $secPw).Password
$dc01Ip = (Resolve-DnsName 'dc01.ad.example.com' -Type A | Select-Object -First 1).IPAddress
$dc02Ip = (Resolve-DnsName 'dc02.ad.example.com' -Type A | Select-Object -First 1).IPAddress
$count  = {
    param($t)
    [pscustomobject]@{
        DC     = $env:COMPUTERNAME
        Ev8001 = @(Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-NTLM/Operational'; Id = 8001; StartTime = $t } -EA SilentlyContinue).Count
        Ev8002 = @(Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-NTLM/Operational'; Id = 8002; StartTime = $t } -EA SilentlyContinue).Count
        Ev8004 = @(Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-NTLM/Operational'; Id = 8004; StartTime = $t } -EA SilentlyContinue).Count
    }
}

$t0 = Get-Date
net use "\\$dc02Ip\IPC$" /user:AD\hd-ntlm-u01 $pw
net use "\\$dc02Ip\IPC$" /delete
Invoke-Command -ComputerName 'dc02.ad.example.com' -ArgumentList $dc01Ip, $pw -ScriptBlock {
    param($ip, $p)
    net use "\\$ip\IPC$" /user:AD\hd-ntlm-u01 $p
    net use "\\$ip\IPC$" /delete
}

# 両 DC で NTLM 監査イベント（8001・8002・8004）の件数を数える（当てる前はすべて 0 件）
'dc01.ad.example.com', 'dc02.ad.example.com' | ForEach-Object {
    Invoke-Command -ComputerName $_ -ScriptBlock $count -ArgumentList $t0
} | Format-Table DC, Ev8001, Ev8002, Ev8004 -AutoSize
```

<a id="ch63-observe-baseline-apply" name="ch63-observe-baseline-apply"></a>

#### 4.7.3 DC 用の GPO を取り込み、dc02 だけに当てる

DC 用の GPO だけを取り込み、セキュリティ フィルターで適用対象を `dc02$` だけに限定します。ドメイン全体にかかる Domain Security の GPO（ロックアウトのしきい値 3回などを含む）と、VBS の GPO は、この確認では取り込みません。

> [!WARNING]
> 使い捨てにできる試験用のフォレストだけで行う操作です。DC 用の GPO はユーザー権利、セキュリティ オプション、`AppIDSvc` の起動の種類、高度な監査のサブカテゴリを書き換えます。取り込んだ `Hardening-Test-DC` からは LSA の保護（UEFI ロック付き）の設定を必ず外し、4.7.2節の記録（`targets.xml`、`values.xml`、`audit.csv`、`secpol.inf`）がそろっていることを確かめてからリンクしてください。

```powershell
# dc01 で。SCT のベースライン zip を C:\Hardening\sct\baseline へ展開してから、DC 用の GPO を取り込む
if (-not (Test-Path -LiteralPath 'C:\Hardening\sct\baseline')) {
    Expand-Archive -Path 'C:\Hardening\sct\Windows Server 2025 Security Baseline - 2602.zip' -DestinationPath 'C:\Hardening\sct\baseline' -Force
}
$manifest = Get-ChildItem 'C:\Hardening\sct\baseline' -Recurse -Filter manifest.xml | Select-Object -First 1
if (-not $manifest) { throw 'manifest.xml が見つかりません。C:\Hardening\sct へのコピーと展開を確かめてください' }
Import-GPO -BackupGpoName 'MSFT Windows Server 2025 v2602 - Domain Controller' -Path $manifest.DirectoryName `
    -TargetName 'Hardening-Test-DC' -CreateIfNeeded -Server dc01.ad.example.com
New-GPO -Name 'Hardening-Test-KerbAudit' -Server dc01.ad.example.com | Out-Null
```

取り込んだ `Hardening-Test-DC` で、GPMC から GPO を右クリックして `Edit` を選び、`Computer Configuration` → `Policies` → `Administrative Templates` → `System` → `Local Security Authority` の「Configures LSASS to run as a protected process」を `Not Configured` に変更してください。ベースラインの値は UEFI ロック付きで、有効にするとレジストリを戻しても無効にならないためです。PowerShell で外す場合、この管理用テンプレートの `RunAsPPL` は `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` ではなくポリシー用の `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` に格納されているため、ポリシー用のキーを指定して削除します。

`Hardening-Test-KerbAudit` では、`Computer Configuration` → `Policies` → `Windows Settings` → `Security Settings` → `Advanced Audit Policy Configuration` → `Audit Policies` → `Account Logon` の「Audit Kerberos Service Ticket Operations」を `Success` と `Failure` の両方に設定してください。ベースラインの値は失敗だけなので、成功を残すために、ベースラインの GPO より優先される位置（リンク順の番号が小さいほう）にリンクします（[3.2.4節](#ch63-bl-dc-audit)）。

```powershell
# dc01 で。PowerShell から RunAsPPL を外す場合はポリシー用のキーを指定し、設定が消えたことを確かめる（Select-String に何も出なければよい）
Remove-GPRegistryValue -Name 'Hardening-Test-DC' -Key 'HKLM\SOFTWARE\Policies\Microsoft\Windows\System' -ValueName 'RunAsPPL' -Server dc01.ad.example.com -ErrorAction SilentlyContinue | Out-Null
Get-GPOReport -Name 'Hardening-Test-DC' -ReportType Xml -Server dc01.ad.example.com | Select-String -Pattern 'protected process'

# 適用対象を dc02 だけに限定し、権限を確かめる
foreach ($name in 'Hardening-Test-DC', 'Hardening-Test-KerbAudit') {
    Set-GPPermission -Name $name -TargetName 'Authenticated Users' -TargetType Group -PermissionLevel GpoRead -Replace -Server dc01.ad.example.com
    Set-GPPermission -Name $name -TargetName 'dc02$' -TargetType Computer -PermissionLevel GpoApply -Server dc01.ad.example.com
    Get-GPPermission -Name $name -All -Server dc01.ad.example.com |
        Where-Object { $_.Trustee.Name -match 'Authenticated|DC02' } |
        Select-Object @{ n = 'GPO'; e = { $name } }, @{ n = 'Trustee'; e = { $_.Trustee.Name } }, Permission | Format-Table -AutoSize
}
```

`dc02` が `GpoApply`、Authenticated Users が `GpoRead` になったことを確かめてから、リンクします。リンクの前に、AD と SYSVOL の複製が `dc02` に届くまで待ちます。`-TargetName 'dc02$'` の指定が失敗したときは、`-TargetName 'dc02'` を指定します。

```powershell
# dc01 で。dc02 に GPO が届いたことを確かめてから、リンクする
& {
    $ErrorActionPreference = 'Stop'
    foreach ($name in 'Hardening-Test-DC', 'Hardening-Test-KerbAudit') {
        $deadline = (Get-Date).AddMinutes(15)
        do {
            $g  = Get-GPO -Name $name -Server dc02.ad.example.com -ErrorAction SilentlyContinue
            $ok = $g -and $g.Computer.DSVersion -gt 0 -and $g.Computer.DSVersion -eq $g.Computer.SysvolVersion
            if (-not $ok) { Start-Sleep -Seconds 15 }
        } until ($ok -or (Get-Date) -gt $deadline)
        if (-not $ok) { throw "$name が dc02 に届いていません" }
    }
    $ou = 'OU=Domain Controllers,DC=ad,DC=example,DC=com'
    New-GPLink -Name 'Hardening-Test-KerbAudit' -Target $ou -Order 1 -Server dc01.ad.example.com | Format-Table Target, Order, Enabled -AutoSize
    New-GPLink -Name 'Hardening-Test-DC' -Target $ou -Order 2 -Server dc01.ad.example.com | Format-Table Target, Order, Enabled -AutoSize
}
# 両方の DC でポリシーを反映し、適用された GPO を比べる
'dc01.ad.example.com', 'dc02.ad.example.com' | ForEach-Object {
    "== $_"
    Invoke-Command -ComputerName $_ -ScriptBlock {
        gpupdate /force | Out-Null
        gpresult /r /scope:computer | Where-Object { $_ -match 'Applied Group Policy|not applied|Hardening-Test|Default Domain|Local Group Policy|Filtering' }
    }
}
```

`gpresult` の出力を確認します。適用された GPO の一覧に `Hardening-Test-KerbAudit` と `Hardening-Test-DC` があるのは `dc02` だけです。`dc01` では、この2つはセキュリティ フィルターで適用されない GPO の一覧に載ります。

当てた後は、`dc02` の設定で、組み込みの Administrator が管理者承認モードになり（`FilterAdministratorToken`）、ローカル ログオンは Administrators と `ENTERPRISE DOMAIN CONTROLLERS` だけ、RDP は Administrators だけになります（[3.2.1節](#ch63-bl-dc-userrights)）。確認には Domain Admins のメンバーの別のアカウントを使い、`dc02` へは `Enter-PSSession` で接続してください。

<a id="ch63-observe-baseline-ntlm" name="ch63-observe-baseline-ntlm"></a>

#### 4.7.4 当てた後の動作を見て、戻す

ベースラインの GPO により `RestrictSendingNTLMTraffic = 1`、`AuditReceivingNTLMTraffic = 2`、`AuditNTLMInDomain = 7` が設定された `dc02` では、IP アドレス指定の NTLM 接続に対して `Microsoft-Windows-NTLM/Operational` ログに監査イベントが記録されます（[第32章 4.6節](32-ntlm-authentication.md#ch32-observe-ntlm-audit)）。DC への直接の受信 NTLM 接続はイベント `8002`、DC からの発信 NTLM 接続はイベント `8001` として記録されます。イベント `8004` は、メンバー サーバーがセキュア チャネル越しに NTLM 認証を DC へ引き渡す場合に記録されるため、DC への直接の接続では `0` 件です。4.7.2節と同じ IP アドレス接続を、`dc01` → `dc02` および `dc02` → `dc01` の両方で行い、GPO を適用した `dc02` と適用していない `dc01` を比べます。

```powershell
# dc01 で。4.7.2節の $pw・$dc01Ip・$dc02Ip・$count を使い、dc01 -> dc02 と dc02 -> dc01 の両方向で接続して 8001・8002・8004 を比べる
$t0 = Get-Date
net use "\\$dc02Ip\IPC$" /user:AD\hd-ntlm-u01 $pw
net use "\\$dc02Ip\IPC$" /delete
Invoke-Command -ComputerName 'dc02.ad.example.com' -ArgumentList $dc01Ip, $pw -ScriptBlock {
    param($ip, $p)
    net use "\\$ip\IPC$" /user:AD\hd-ntlm-u01 $p
    net use "\\$ip\IPC$" /delete
}
'dc01.ad.example.com', 'dc02.ad.example.com' | ForEach-Object {
    Invoke-Command -ComputerName $_ -ScriptBlock $count -ArgumentList $t0
} | Format-Table DC, Ev8001, Ev8002, Ev8004 -AutoSize
Invoke-Command -ComputerName 'dc02.ad.example.com' -ArgumentList $t0 -ScriptBlock {
    param($t) Get-WinEvent -MaxEvents 1 -FilterHashtable @{ LogName = 'Microsoft-Windows-NTLM/Operational'; Id = 8002; StartTime = $t } | Format-List TimeCreated, Id, Message
}
```

<a id="ch63-screen-verify-74-07-a" name="ch63-screen-verify-74-07-a"></a>

![画面63-7a セキュリティ フィルターによる dc02 限定適用と NTLM 監査イベントの記録](../images/captures/VERIFY-74-07.png)

**画面63-7a**　セキュリティ フィルターによる `dc02` 限定適用と NTLM 監査イベントの記録

[画面63-7a](#ch63-screen-verify-74-07-a)では、GPO リンク前に、`hd-ntlm-u01` が `dc02` へ複製済みであることを確認したうえで双方向の IP アドレス NTLM 接続を行っており、両 DC とも `Ev8001`・`Ev8002`・`Ev8004` がすべて `0` 件です。

`Hardening-Test-DC` と `Hardening-Test-KerbAudit` の `GpoApply` は `dc02$` だけに付与され、`gpresult /r /scope:computer` でも `dc02` だけに両 GPO が適用されています（`dc01` は両 GPO とも `Filtering: Denied (Security)` で除外）。

適用後の双方向接続（`dc01` → `dc02` および `Invoke-Command` による `dc02` → `dc01`）では、`dc01` はすべて `0` 件のまま、GPO を適用した `dc02` だけで `Ev8001` と `Ev8002` が1件ずつ記録され、`Ev8004` は0件のままです。イベント `8002` の本文には `NTLM server blocked audit: Audit Incoming NTLM Traffic that would be blocked` が出力されます。

続けて、`dc02` のレジストリ値、ユーザー権利、高度な監査のサブカテゴリを当てる前の記録と比べます。`gpupdate /force` によるユーザー権利の更新でセッションが切れている場合は、Domain Admins の別アカウントで `Enter-PSSession -ComputerName dc02.ad.example.com` を張り直してから実行します。

```powershell
# dc02 のセッションで（C:\Hardening に移動して実行）。4.7.2節の記録と 4.7.1節の compare-baseline.ps1 で適用後の状態を確認する
Set-Location C:\Hardening
Get-Item C:\Hardening\before\* | Format-Table Name, Length -AutoSize
Import-Csv C:\Hardening\before\audit.csv | Where-Object Subcategory -eq 'Kerberos Service Ticket Operations' |
    Format-Table Subcategory, 'Inclusion Setting' -AutoSize
.\compare-baseline.ps1

. 'C:\Hardening\before\baseline-helpers.ps1'
Compare-Object (Import-Clixml C:\Hardening\before\values.xml) (Get-BaselineSnapshot) -Property Path, Name, Exists, Value |
    Where-Object SideIndicator -eq '=>' | Format-Table Name, Exists, Value -AutoSize
auditpol /get /subcategory:'Kerberos Service Ticket Operations'
```

<a id="ch63-screen-verify-74-07-b" name="ch63-screen-verify-74-07-b"></a>

![画面63-7b 適用前の記録と適用後のベースライン一致・Kerberos 監査の確認](../images/captures/VERIFY-74-07-b.png)

**画面63-7b**　適用前の記録と適用後のベースライン一致・Kerberos 監査の確認

[画面63-7b](#ch63-screen-verify-74-07-b)は、4.7.2節で保存した適用前の記録5ファイル（`audit.csv`、`baseline-helpers.ps1`、`secpol.inf`、`targets.xml`、`values.xml`）と適用前の `Kerberos Service Ticket Operations = Success`、4.7.1節の `.\compare-baseline.ps1` を再実行した結果、適用前から変化した項目と監査の確認を示します。レジストリは全32項目、ユーザー権利は全22項目がベースラインと一致し（`Differs` 列が `False` の件数が `32`、`22`）、高度な監査は29項目が一致し（`29 False`）、意図どおり1項目だけ不一致（`1 True`：`Kerberos Service Ticket Operations` がベースライン `Failure` に対して `Success and Failure`）になります。適用前から変化したのは18項目（`AuditNTLMInDomain = 7`、`LdapEnforceChannelBinding = 2`、`LDAPServerEnforceIntegrity = 1`、`LmCompatibilityLevel = 5` など 17個のレジストリ値と `AppIDSvc = Auto`）です。`Kerberos Service Ticket Operations` は適用前の `Success` に対し、Order 1 にリンクした `Hardening-Test-KerbAudit` の効果で成功の監査も加わり `Success and Failure` になります。

最後に、リンクと GPO を削除して `dc02` へ複製し、`gpupdate /force` と `gpresult /r /scope:computer` で両 GPO が適用一覧から外れたことを確かめます。そのうえで、GPO を外すだけでは戻らない設定（タトゥーイング）を確認し、4.7.2節の記録から元の状態へ戻して差分 0 を検証します。

```powershell
# dc01 で。リンクと GPO を削除して dc02 へ複製し、ポリシーを更新して適用一覧から外れたことを確かめる
foreach ($name in 'Hardening-Test-DC', 'Hardening-Test-KerbAudit') {
    Remove-GPLink -Name $name -Target 'OU=Domain Controllers,DC=ad,DC=example,DC=com' -Server dc01.ad.example.com | Out-Null
    Remove-GPO -Name $name -Server dc01.ad.example.com
}
repadmin /replicate dc02.ad.example.com dc01.ad.example.com DC=ad,DC=example,DC=com
Invoke-Command -ComputerName 'dc02.ad.example.com' -ScriptBlock {
    gpupdate /force | Out-Null
    gpresult /r /scope:computer | Where-Object { $_ -match 'Applied Group Policy|not applied|Hardening-Test|Default Domain|Local Group Policy|Filtering' }
}
Get-GPO -All -Server dc01.ad.example.com | Format-Table DisplayName -AutoSize
```

```powershell
# dc02 のセッションで。4.7.2節のヘルパーを読み込み、リンク解除後に残る設定を確認してから記録で復元し、適用前と比較する
. 'C:\Hardening\before\baseline-helpers.ps1'
auditpol /get /subcategory:'Kerberos Service Ticket Operations'
Compare-Object (Import-Clixml C:\Hardening\before\values.xml) (Get-BaselineSnapshot) -Property Path, Name, Exists, Value |
    Where-Object SideIndicator -eq '=>' | Format-Table Name, Exists, Value -AutoSize

& {
    $ErrorActionPreference = 'Stop'
    Assert-Record 'C:\Hardening\before\targets.xml', 'C:\Hardening\before\values.xml', 'C:\Hardening\before\audit.csv', 'C:\Hardening\before\secpol.inf'
    auditpol /restore /file:C:\Hardening\before\audit.csv
    Restore-BaselineSnapshot -Snapshot (Import-Clixml C:\Hardening\before\values.xml)
    secedit /configure /db C:\Hardening\before\restore.sdb /cfg C:\Hardening\before\secpol.inf /areas USER_RIGHTS
    # 適用前に空だった SeDenyRemoteInteractiveLogonRight は secpol.inf に出力されず Guests（*S-1-5-32-546）が残るため明示的に空へ戻す
    if (-not (Select-String -Path C:\Hardening\before\secpol.inf -SimpleMatch 'SeDenyRemoteInteractiveLogonRight' -Quiet)) {
        $denyInf = "[Unicode]`r`nUnicode=yes`r`n[Version]`r`nsignature=`"`$CHICAGO`$`"`r`nRevision=1`r`n[Privilege Rights]`r`nSeDenyRemoteInteractiveLogonRight = `r`n"
        Set-Content -Path 'C:\Hardening\before\deny.inf' -Value $denyInf -Encoding Unicode
        secedit /configure /db C:\Hardening\before\deny.sdb /cfg C:\Hardening\before\deny.inf /areas USER_RIGHTS | Out-Null
    }
}

# 適用前と同じ状態に戻ったことを 4 区分（レジストリ・AppIDSvc・監査・ユーザー権利）で比べる（出力が空なら一致）
Remove-Item C:\Hardening\before\audit-after.csv, C:\Hardening\before\secpol-after.inf -ErrorAction SilentlyContinue
auditpol /backup /file:C:\Hardening\before\audit-after.csv
secedit /export /cfg C:\Hardening\before\secpol-after.inf | Out-Null
Compare-Object (Import-Clixml C:\Hardening\before\values.xml) (Get-BaselineSnapshot) -Property Path, Name, Exists, Kind, Value
Compare-Object (Get-Content C:\Hardening\before\audit.csv) (Get-Content C:\Hardening\before\audit-after.csv)
Compare-Object (Get-Content C:\Hardening\before\secpol.inf | Where-Object { $_ -notmatch '^(\[|MaximumLogSize)' }) `
    (Get-Content C:\Hardening\before\secpol-after.inf | Where-Object { $_ -notmatch '^(\[|MaximumLogSize)' })
```

`secedit /export` は適用前に空だったユーザー権利を出力しないため、GPO が追加した `SeDenyRemoteInteractiveLogonRight = *S-1-5-32-546`（`Guests`）は `secpol.inf` の再適用だけでは消えません。上の手順のように、空の右辺を書いた `.inf` を `secedit /configure /areas USER_RIGHTS` で適用して明示的に空へ戻します。`[System Access]` セクションの値（`LSAAnonymousNameLookup` など）に差分が出た場合は、適用前の値へ戻します。`audit-after.csv` の比較にグローバル SACL の行（`FileGlobalSacl`・`RegistryGlobalSacl`）だけが残る場合は、サブカテゴリの値が一致していることを確かめます。

<a id="ch63-screen-verify-74-07-c" name="ch63-screen-verify-74-07-c"></a>

![画面63-7c GPO 削除後に残るタトゥーイングと記録からの復元結果](../images/captures/VERIFY-74-07-c.png)

**画面63-7c**　GPO 削除後に残るタトゥーイングと記録からの復元結果

[画面63-7c](#ch63-screen-verify-74-07-c)では、2つの GPO のリンクと本体を削除して複製し、`gpupdate /force` を実行した後の状態を示しています（`gpresult /r /scope:computer` でも `Get-GPO -All` でも既定の 2 GPO のみ）。それでも `dc02` 上では、`Kerberos Service Ticket Operations` は適用前の `Success` へ戻らず `No Auditing` に変わります。適用時に変化した18項目（17個のレジストリ値と `AppIDSvc`）のうち11個のレジストリ値（`AuditReceivingNTLMTraffic`、`RestrictSendingNTLMTraffic`、`AuditNTLMInDomain`、`allownullsessionfallback`、`InactivityTimeoutSecs`、`SCENoApplyLegacyAuditPolicy`、`FilterAdministratorToken`、`LmCompatibilityLevel`、`RequireSecuritySignature`、`LdapEnforceChannelBinding`、`LDAPServerEnforceIntegrity`）が残存します（`AppIDSvc` と残りの6個のレジストリ値は戻ります。GPO タトゥーイングについては[3.6.2節](#ch63-bl-exceptions-failures)および[第47章 2.9.1節](47-security-settings.md#ch47-settings-persistence-81f375c)）。続けて `auditpol /restore`、`Restore-BaselineSnapshot`、`secedit /configure`、および空の `SeDenyRemoteInteractiveLogonRight` を適用する `deny.inf` の手順を実行した後の比較では、`values.xml`（レジストリ値と `AppIDSvc`）、`audit.csv`、`secpol.inf` のいずれも出力が空のまま末尾のプロンプトへ戻り、適用前の状態へ復元されたことを確認できます。

一致を確かめた後、記録フォルダー、4.7.1節で作った比較用の一時ファイル、4.7.2節で作成した試験用ユーザー `hd-ntlm-u01` を削除します。

```powershell
# dc02 で。一致を確かめた後に記録と4.7.1節の比較用一時ファイルを削除する
Remove-Item -LiteralPath 'C:\Hardening\before', 'C:\Hardening\cur-secpol.inf', 'C:\Hardening\cur-audit.csv' -Recurse -Force -ErrorAction SilentlyContinue
# dc01 で。接続試験用の一般ユーザー hd-ntlm-u01 を削除し、変数に残ったパスワードを消去する
Remove-ADUser -Identity 'hd-ntlm-u01' -Confirm:$false -Server 'dc01.ad.example.com'
$pw = $null; $secPw = $null
```

<a id="ch63-observe-lsa" name="ch63-observe-lsa"></a>

### 4.8 LSA の保護の監査モードと有効化を確認する

前提：[2.6.5 LSA の保護と Credential Guard](#ch63-dc-lsa)、[第33章 3.2節](33-interactive-logon.md#ch33-credential-protection)

LSA の保護は、有効にする前に監査モードで、LSASS に読み込めないプラグインを見つけます。監査モードでは、読み込みに失敗するはずのプラグインが、止めずに `CodeIntegrity` の Operational ログに記録されます。イベント 3065 は共有セクションが要件を満たさない読み込み、3066 は Microsoft の署名の要件を満たさない読み込みです。有効にした後は、同じ読み込みが失敗し、3063（共有セクション）と 3033（署名）が記録されます[[40]](#ch63-ref-40)。この確認は、`dc02` に元から読み込まれているものを観察するだけで、署名のないプラグインなどを足しません。何も読み込まれていなければ、監査モードの記録は0件になります。

最初に、現在の設定を記録します。ポリシーの `RunAsPPL` が既にある場合は、レジストリを変えても次のポリシーの更新で戻ります。4.7節の GPO を外してから、この確認を行ってください。UEFI ロック付き（値 1）の場合は戻せなくなるため、この確認は行わないでください。

> [!WARNING]
> 使い捨てにできる試験用のフォレストだけで行う操作です。`dc02` のレジストリ（`LSASS.exe` の `AuditLevel` および `Lsa\RunAsPPL`）を変更し、合計3回再起動します。再起動のたびに PowerShell セッションの変数と関数は消えるため、最初のブロックで復元用スクリプト（`C:\Hardening\lsa-restore.ps1`）を保存し、各再起動の後は新しい `Enter-PSSession -ComputerName dc02.ad.example.com` を開いてから読み込んで実行してください。UEFI ロック付き（値 1）は使用せず、元の値を XML に記録してから進めてください。

```powershell
# dc02 のセッションで。現在の設定を記録し、再起動後も読み込める変数・復元関数を C:\Hardening\lsa-restore.ps1 へ保存する
New-Item -ItemType Directory -Path 'C:\Hardening' -Force | Out-Null
@'
$lsaKey = 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa'
$polKey = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System'
$ifeo   = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\LSASS.exe'
function Assert-Record {
    param([string[]]$Path)
    foreach ($p in $Path) { if (-not (Test-Path -LiteralPath $p) -or (Get-Item -LiteralPath $p).Length -eq 0) { throw "記録がありません：$p" } }
}
function Restore-LsaRecord {
    Assert-Record 'C:\Hardening\lsa-record.xml'
    foreach ($r in (Import-Clixml 'C:\Hardening\lsa-record.xml')) {
        if ($r.Exists) {
            if (-not (Test-Path -LiteralPath $r.Path)) { New-Item -Path $r.Path -Force | Out-Null }
            Set-ItemProperty -LiteralPath $r.Path -Name $r.Name -Value $r.Value -Type DWord
        } else {
            Remove-ItemProperty -LiteralPath $r.Path -Name $r.Name -ErrorAction SilentlyContinue
        }
    }
}
'@ | Set-Content -Path 'C:\Hardening\lsa-restore.ps1' -Encoding UTF8

. 'C:\Hardening\lsa-restore.ps1'
$lsaRecord = @(
    @{ Path = $lsaKey; Name = 'RunAsPPL' }, @{ Path = $polKey; Name = 'RunAsPPL' }, @{ Path = $ifeo; Name = 'AuditLevel' }
) | ForEach-Object {
    $p = Get-ItemProperty -LiteralPath $_.Path -Name $_.Name -ErrorAction SilentlyContinue
    [pscustomobject]@{ Path = $_.Path; Name = $_.Name; Exists = [bool]$p; Value = if ($p) { $p.($_.Name) } else { $null } }
}
Export-Clixml -InputObject $lsaRecord -Path 'C:\Hardening\lsa-record.xml' -ErrorAction Stop
$lsaRecord | Format-Table -AutoSize
```

```powershell
# dc02 のセッションで。記録があり、RunAsPPL が未設定のときだけ、AuditLevel = 8 が未設定なら設定して1回目の再起動を行う
# （Windows Server 2025 では AuditLevel = 8 が既定で設定済みのため、そのまま再起動後の監査イベントを確認できる）
& {
    $ErrorActionPreference = 'Stop'
    . 'C:\Hardening\lsa-restore.ps1'
    Assert-Record 'C:\Hardening\lsa-record.xml'
    $rec = Import-Clixml 'C:\Hardening\lsa-record.xml'
    if ($rec | Where-Object { $_.Exists -and $_.Name -eq 'RunAsPPL' -and $_.Value -in 1, 2 }) { throw 'RunAsPPL が既に設定されています。この確認は行いません' }
    if (-not (Test-Path -LiteralPath $ifeo)) { New-Item -Path $ifeo | Out-Null }
    $curAudit = (Get-ItemProperty -LiteralPath $ifeo -Name AuditLevel -ErrorAction SilentlyContinue).AuditLevel
    if ($curAudit -ne 8) { New-ItemProperty -Path $ifeo -Name AuditLevel -PropertyType DWord -Value 8 -Force | Out-Null }
    Restart-Computer -Force
}
```

1回目の再起動が完了したら、新しい `Enter-PSSession -ComputerName dc02.ad.example.com` を開きます。イベントビューアーで `Applications and Services Logs` → `Microsoft` → `Windows` → `CodeIntegrity` → `Operational` を開き、次の XPath の式でイベント `3065`・`3066` を抽出します。

```
*[System[(EventID=3065 or EventID=3066)]]
```

```powershell
# 1回目の再起動後、新しい Enter-PSSession -ComputerName dc02.ad.example.com で。現在の起動より後の記録だけを数える
$boot = (Get-CimInstance -ClassName Win32_OperatingSystem).LastBootUpTime
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-CodeIntegrity/Operational'; Id = 3065, 3066; StartTime = $boot } -ErrorAction SilentlyContinue |
    Group-Object Id | Select-Object Name, Count
```

記録に出たプラグインは、署名されたものへ入れ替えてから有効にします。記録が0件のときは、監査の期間に読み込まれたプラグインのすべてが要件を満たしています。カーネル デバッガーが接続され有効になっている間は、この記録は出ません[[40]](#ch63-ref-40)。

次に、同じ新しいセッションで `C:\Hardening\lsa-restore.ps1` を読み込み、監査モードを外して UEFI ロックなしの値 `2` で有効にし、2回目の再起動を行います。

```powershell
# 新しい dc02 のセッションで。変数と関数を読み込んでから、監査モードを外し RunAsPPL を 2（UEFI ロックなし）にして2回目の再起動を行う
. 'C:\Hardening\lsa-restore.ps1'
Remove-ItemProperty -LiteralPath $ifeo -Name AuditLevel -ErrorAction SilentlyContinue
Set-ItemProperty -LiteralPath $lsaKey -Name RunAsPPL -Value 2 -Type DWord
Restart-Computer -Force
```

2回目の再起動が完了したら、再び新しい `Enter-PSSession -ComputerName dc02.ad.example.com` を開いて起動ログを確認します。

```powershell
# 2回目の再起動後、新しい Enter-PSSession -ComputerName dc02.ad.example.com で。保護されたプロセスとして起動した記録と読み込みの失敗を確認する
$boot = (Get-CimInstance -ClassName Win32_OperatingSystem).LastBootUpTime
Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Wininit'; Id = 12; StartTime = $boot } -ErrorAction SilentlyContinue | Format-List TimeCreated, Id, Message
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-CodeIntegrity/Operational'; Id = 3033, 3063; StartTime = $boot } -ErrorAction SilentlyContinue
```

<a id="ch63-screen-verify-74-08" name="ch63-screen-verify-74-08"></a>

![画面63-8 LSA 保護の監査モード・RunAsPPL = 2 有効化・復元の結果](../images/captures/VERIFY-74-08.png)

**画面63-8**　LSA 保護の監査モード・`RunAsPPL = 2` 有効化・復元の結果

[画面63-8](#ch63-screen-verify-74-08)は、Windows Server 2025 DC（`dc02`）で4段階の操作を行った結果を時系列で示します。

| 段階 | 設定 | 観測された結果 |
| --- | --- | --- |
| 1. 現状の記録 | 変更前 | Windows Server 2025 では `IFEO\LSASS.exe` の `AuditLevel = 8` が既定で設定済み（`Exists = True`、`Value = 8`）。`RunAsPPL` は 2か所とも未設定 |
| 2. 監査モード | `AuditLevel = 8` で再起動 | `Microsoft-Windows-CodeIntegrity/Operational` のイベント `3065`・`3066` は `0` 件（`3099`・`3116`・`3084` は記録されており、ログは稼働している） |
| 3. 有効化（UEFI ロックなし） | `AuditLevel` を削除し `Lsa\RunAsPPL = 2` で再起動 | `System` ログに `Microsoft-Windows-Wininit` イベント `12`（`LSASS.exe was started as a protected process with level: 4.`）が記録され、`3033`・`3063` は `0` 件 |
| 4. 復元 | `Restore-LsaRecord` 後に再起動 | `RunAsPPL` は未設定に戻り、再起動後の `Microsoft-Windows-Wininit` イベント `12` は `0` 件 |

`RunAsPPL = 2`（UEFI ロックなし）は Windows 11 バージョン 22H2 以降向けに文書化された値ですが、Windows Server の DC で採用する際はこのように再起動後の `System` ログで `Wininit` イベント `12`（`LSASS.exe was started as a protected process with level: 4.`）を確認してから本番へ展開します（[第33章 3.2.2節](33-interactive-logon.md#ch33-observe-credguard-ppl)）。

> [!CAUTION]
> UEFI ロック付き（値 1）で有効にすると、レジストリを戻しても無効になりません。Secure Boot を使う端末では、Microsoft の Local Security Authority (LSA) Protected Process Opt-out tool（`LsaPplConfig.efi`）で UEFI の変数を消す必要があります[[40]](#ch63-ref-40)。この確認では、値 1 を使いません。

戻すには、新しいセッションで `C:\Hardening\lsa-restore.ps1` を読み込んで記録した値へ戻し、3回目の再起動を行います。ポリシーで有効にした場合は、「未構成」にしても以前の設定は消えません。「Enabled」にして、オプションを「Disabled」にします[[40]](#ch63-ref-40)。

```powershell
# 2回目の再起動後の新しい dc02 セッションで。復元関数を読み込んで元の値へ戻し、3回目の再起動を行う
. 'C:\Hardening\lsa-restore.ps1'
Restore-LsaRecord
Restart-Computer -Force
```

3回目の再起動が完了したら、新しい `Enter-PSSession -ComputerName dc02.ad.example.com` を開き、現在の起動より後のイベント `12` が `0` 件であることを確かめてから記録ファイルを削除します。

```powershell
# 3回目の再起動後、新しい Enter-PSSession -ComputerName dc02.ad.example.com で。復元を確かめて記録を削除する
$boot = (Get-CimInstance -ClassName Win32_OperatingSystem).LastBootUpTime
@(Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Wininit'; Id = 12; StartTime = $boot } -ErrorAction SilentlyContinue).Count
Remove-Item -LiteralPath 'C:\Hardening\lsa-record.xml', 'C:\Hardening\lsa-restore.ps1'
```

<a id="ch63-hardening-diagnosis" name="ch63-hardening-diagnosis"></a>

### 4.9 設定を厳しくした後に動かなくなったときの調べ方

前提：[3.4 導入の型](#ch63-bl-rollout)、[3.6 例外の管理とよくある失敗](#ch63-bl-exceptions)

設定を厳しくした後に動かなくなったときは、症状が出た時刻と対象の端末を決め、対象と DC のログを同じ時刻で見ます。直前に変えた設定を確かめたうえで、止まった相手を直すか、期限付きの例外にします。保護の水準を全体で下げる対処は避けてください（[3.4節](#ch63-bl-rollout)）。切り分けの手順と主な症状の戻し方を[図63-19](#figure-63-ad-hardening-21)に示します。

<a id="figure-63-ad-hardening-21" name="figure-63-ad-hardening-21"></a>

![図63-19 設定を厳しくした後に動かなくなったときの調べ方](../images/63-ad-hardening-21.png)

**図63-19**　設定を厳しくした後に動かなくなったときの調べ方

[図63-19](#figure-63-ad-hardening-21)のとおり、症状ごとに戻し方を変えます。証明書の強い対応付けのように、互換モードへ戻せず再発行が要る項目もあります。

次の表は、主な症状ごとに、見る記録と戻し方を示します。3.4節の表の全項目は扱いません。

| 症状 | まず見る記録（ログとイベント番号） | 関係する設定 | 戻し方 | 詳しい節 |
| --- | --- | --- | --- | --- |
| LDAP の署名のないバインドや、TLS を使わないシンプル バインドが失敗する | DC の Directory Service ログの 2889（診断レベル 2）、2887、2888 | LDAP サーバーの署名の強制（`LDAPServerEnforceIntegrity`） | 署名の要求を戻し、接続元を直す | [第18章 4.9節](18-ldap-security.md#ch18-diagnosis)、[3.4節](#ch63-bl-rollout) |
| TLS 上の LDAP のバインドが失敗する | Directory Service ログの 3039、3074・3075（診断レベル 2 で、チャネル バインディングが When supported か Always のとき） | チャネル バインディング（`LdapEnforceChannelBinding`） | When supported（1）へ戻す | [第18章 4.6.2節](18-ldap-security.md#ch18-signing-cbt-events-0faf693) |
| NTLM で接続できない、認証が拒否される | 接続元の 8001、接続先のサーバーの 8002・8003、DC の 8004（いずれも `Microsoft-Windows-NTLM/Operational`）、DC の Security ログの 4776 | Restrict NTLM の各ポリシー | 拒否を外すか、例外の一覧へ加える | [第32章 4.10節](32-ntlm-authentication.md#ch32-diagnosis) |
| NTLMv1 や MS-CHAPv2 を使う機器が認証できない | DC の Security ログの 4624 の `Package Name (NTLM only)` | LAN Manager 認証レベル（`LmCompatibilityLevel` = 5） | `LmCompatibilityLevel` を前の値へ戻し、機器を直す | [第32章 2.6節](32-ntlm-authentication.md#ch32-lm-levels)、[3.4節](#ch63-bl-rollout) |
| サービスへの Kerberos 認証が失敗する | DC の Security ログの 4768・4769（`Ticket Encryption Type`）、System ログの Kdcsvc 201〜209 | `msDS-SupportedEncryptionTypes`、AES の鍵の有無 | 対象のアカウントへ例外を明示する。DC 全体の既定を変えるのは最後の手段 | [第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis) |
| RC4 の利用の記録が出ない（成功の 4769 がない） | `auditpol /get /subcategory:"Kerberos Service Ticket Operations"`（成功が有効か） | Kerberos Service Ticket Operations の監査 | 成功と失敗の両方にした GPO を、ベースラインの GPO より優先される位置（リンク順の番号が小さいほう）へリンクする | [3.2.4節](#ch63-bl-dc-audit) |
| 二段目の接続（委任）だけ失敗する | DC の 4769 の失敗コード（`KDC_ERR_BADOPTION` など）。非制約委任では、TGT が渡らないだけで、DC にエラーが出ないことがある | 委任不可のフラグ、Protected Users、Credential Guard、委任の設定 | 設定を確かめる。委任が正当に要るアカウントには付けない | [第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis)、[4.3節](#ch63-observe-not-delegated) |
| 端末のセキュア チャネルが拒否される | DC の System ログの 5827・5828 | Netlogon のセキュア チャネル | 更新済みの DC では強制済み。機器を直す | [第25章 4.9節](25-domain-join-secure-channel.md#ch25-diagnosis) |
| 証明書でのログオンが失敗する | System ログの Kdcsvc 39・40・41 | 証明書の強い対応付け | 互換モードへは戻せない。証明書の再発行か、強い明示の対応付け | [第58章 4.7節](58-certificate-account-mapping.md#ch58-mapping-diagnostics) |
| 古い機器が SMB で接続できない | 接続元の接続の失敗と、ベースラインが有効にする SMB の監査 | SMB の署名、SMBv1、SMB の最小バージョン | `RequireSecuritySignature` を前の値へ戻す | [2.5.1節](#ch63-smbv1)、[3.4節](#ch63-bl-rollout) |
| 管理者が、拒否の GPO を当てた端末にログオンできない | 接続先の Security ログの 4625（`Status` または `Sub Status` の `0xC000015B`。経路で欄が変わる。[次の章 3.1.1節](64-tier-model.md#ch64-logon-deny-rights-b36eee3)） | ログオンを拒否する権利 | GPO のリンクを外し、記録しておいた値で上書きする | [次の章 4.8節](64-tier-model.md#ch64-observe-tier-logon-deny)、[第33章 4.6節](33-interactive-logon.md#ch33-logon-diagnosis) |
| 端末をドメインに参加できない | 参加を試みた端末の `NetSetup.LOG` の `0x216d`（十進 `8557`）、DC の 4741 | `ms-DS-MachineAccountQuota`、参加の権限の委任 | 値を戻すか、委任した参加の手順へ移す | [第25章 4.9節](25-domain-join-secure-channel.md#ch25-diagnosis) |
| アカウントがロックアウトされる | Security ログの 4740、4625、4771 | Domain Security の GPO のロックアウトの値 | 値を戻す。対象を分けるには PSO を使う | [第67章 4.7節](67-security-audit-logs.md#ch67-observe-lockout) |
| LSASS にプラグインが読み込まれない | CodeIntegrity/Operational の 3033・3063 | LSA の保護（`RunAsPPL`） | 署名されたものへ入れ替える。ポリシーは Enabled にしてオプションを Disabled にする。UEFI ロックは専用のツール（`LsaPplConfig.efi`）で解除する | [4.8節](#ch63-observe-lsa)、[2.6.5節](#ch63-dc-lsa) |
| DC から印刷できない、古い印刷キューが残る | `Get-CimInstance Win32_Service` の `Spooler` の状態 | Print Spooler の無効化 | 自動起動へ戻して起動する。古い印刷キューは定期的に削除する | [4.6節](#ch63-observe-spooler)、[2.6.4節](#ch63-dc-spooler) |
| アプリケーションが、グループ メンバーシップの属性を読めない | アプリケーション側のアクセス拒否の記録 | Pre-Windows 2000 Compatible Access | 必要な主体だけを加える。広い主体は戻さない | [4.4節](#ch63-observe-pre2000)、[2.4.2節](#ch63-pre-win2000) |
| 監査の記録が減った、なくなった | `auditpol /get /category:*`、4719 | 高度な監査の GPO | 要るサブカテゴリを GPO で定義する。記録した `auditpol` の値で上書きする | [3.2.4節](#ch63-bl-dc-audit)、[第47章 4.6節](47-security-settings.md#ch47-audit-policy-cfc3a86) |

<a id="ch63-summary" name="ch63-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 特権を減らし、特権の資格情報が残る端末を減らすには | Enterprise Admins、Domain Admins、Administrators に日常のメンバーを置かず、組み込みの Administrator を保護します。特権グループには、メンバー サーバーとワークステーションへのログオンを拒否する GPO を当てます | [2.2節](#ch63-reduce-privilege)、[2.3節](#ch63-logon-restriction) |
| ディレクトリの中に残る値と、たまった権限は、どう直すか | MachineAccountQuota、委任、アカウント フラグ、SPN、SIDHistory、krbtgt、ACL を1つずつ点検します。GPO では配れません | [2.4節](#ch63-directory-config)、[4.2節](#ch63-observe-inventory)〜[4.5節](#ch63-observe-passwd-notreqd) |
| 古い相手を止めずに、認証プロトコルを強化するには | 監査、強制済みの項目の確認、LDAP、RC4、SMB、NTLM の順に、相手を直してから強制します | [2.5節](#ch63-protocols)、[2.5.2節](#ch63-protocols-order) |
| DC と、DC を制御できる周辺のシステムを守るには | 物理、管理経路、更新の別系統、Print Spooler、LSA の保護で DC を守り、AD CS や同期基盤などを同じ水準で守ります | [2.6節](#ch63-dc-protection)、[2.7節](#ch63-control-plane-trust)、[4.6節](#ch63-observe-spooler)、[4.8節](#ch63-observe-lsa) |
| 強化した設定が、ずれていくのを見つけるには | 監査、態勢の評価、定期の点検で測り続けます | [2.8節](#ch63-monitoring)、[2.9節](#ch63-observations) |
| ベースラインは何を設定し、何を設定しないか | DC の OS の設定とドメインのパスワード ポリシーを配ります。ディレクトリの中と特権グループの整理は配りません。SCT の GPO と OSConfig を同じ設定に重ねません | [3.1節](#ch63-bl-delivery)〜[3.3節](#ch63-bl-not-covered)、[4.7節](#ch63-observe-baseline) |
| 何から、どの順で進めるか | 測る、監査で影響を調べる、一部で試す、強制、続けて確かめる段階で、新しいリスクを止める項目を先に進めます | [3.4節](#ch63-bl-rollout)、[3.5節](#ch63-bl-waves) |
| 例外と、よくある失敗はどう扱うか | 例外には所有者と期限を付けます。GPO を外しても戻らない設定があります | [3.6節](#ch63-bl-exceptions) |
| Windows Server 2025 の DC にすれば、自動で強化されるのか | 新しく作った環境だけに当たる既定があり、既存の設定は変わりません。DC ごとの実効値で確かめます | [1.2節](#ch63-ov-why)、[3.7節](#ch63-bl-ws2025-defaults) |
| 設定を厳しくした後に動かなくなったら | 症状から見る記録と戻す設定を引きます | [4.9節](#ch63-hardening-diagnosis) |

| 主題 | 章 |
|---|---|
| 特権アクセスの保護 | [第60章](60-privileged-access.md#ch60-overview) |
| Windows LAPS | [第61章](61-windows-laps.md#ch61-overview) |
| 攻撃の流れと検知 | [第62章](62-security-attacks-defense-tier-model.md#ch62-overview) |
| 侵害からの回復 | [第66章](66-post-compromise-forest-recovery.md#ch66-overview) |
| 監査ログ | [第67章](67-security-audit-logs.md#ch67-overview) |
| 平時の運用 | [第68章](68-routine-operations.md#ch68-overview) |
| 認証プロトコルの個別の仕組み | [第18章](18-ldap-security.md#ch18-overview)、[第25章](25-domain-join-secure-channel.md#ch25-overview)、[第31章](31-kerberos.md#ch31-overview)、[第32章](32-ntlm-authentication.md#ch32-overview)、[第58章](58-certificate-account-mapping.md#ch58-overview) |
| 信頼 | [第29章](29-trusts.md#ch29-overview) |
| ベースラインを配る仕組み | [第47章](47-security-settings.md#ch47-overview) |
| ハイブリッドの環境 | [第73章](73-hybrid-identity-entra-connect.md#ch73-overview) |
| Windows Server 2025 への移行 | [第74章](74-windows-server-2025-migration.md#ch74-overview) |

2.3節のログオン先の制限は、3つのグループと、メンバー サーバーおよびワークステーションだけを対象にした最小の形です。この制限を、資産の3つの層、層ごとの管理者、管理端末、KDC での制限まで広げて体系にしたものが、[次の章](64-tier-model.md#ch64-overview)の Tier モデルです。PAW の具体的な構築例は[第65章](65-paw-build-example.md#ch65-overview)にあります。

<a id="ch63-references" name="ch63-references"></a>

## 参考資料

- [1] <a id="ch63-ref-1" name="ch63-ref-1"></a>Active Directory security groups。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-security-groups
- [2] <a id="ch63-ref-2" name="ch63-ref-2"></a>Default limit to number of workstations a user can join to the domain。https://learn.microsoft.com/troubleshoot/windows-server/identity/default-workstation-numbers-join-domain
- [3] <a id="ch63-ref-3" name="ch63-ref-3"></a>What's new in Windows Server 2025。https://learn.microsoft.com/windows-server/get-started/whats-new-windows-server-2025
- [4] <a id="ch63-ref-4" name="ch63-ref-4"></a>Detect and remediate RC4 usage in Kerberos。https://learn.microsoft.com/windows-server/security/kerberos/detect-remediate-rc4-kerberos
- [5] <a id="ch63-ref-5" name="ch63-ref-5"></a>Network security: Restrict NTLM: Incoming NTLM traffic。https://learn.microsoft.com/windows/security/threat-protection/security-policy-settings/network-security-restrict-ntlm-incoming-ntlm-traffic
- [6] <a id="ch63-ref-6" name="ch63-ref-6"></a>Configure security baselines with OSConfig。https://learn.microsoft.com/windows-server/security/osconfig/osconfig-how-to-configure-security-baselines
- [7] <a id="ch63-ref-7" name="ch63-ref-7"></a>Microsoft Defender for Identity security posture assessments。https://learn.microsoft.com/defender-for-identity/security-assessment
- [8] <a id="ch63-ref-8" name="ch63-ref-8"></a>Enhanced Security Admin Environment (ESAE) architecture mainstream retirement。https://learn.microsoft.com/security/privileged-access-workstations/esae-retirement
- [9] <a id="ch63-ref-9" name="ch63-ref-9"></a>Best practices for securing Active Directory。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/best-practices-for-securing-active-directory
- [10] <a id="ch63-ref-10" name="ch63-ref-10"></a>Appendix E: Securing Enterprise Admins groups in Active Directory。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/appendix-e--securing-enterprise-admins-groups-in-active-directory
- [11] <a id="ch63-ref-11" name="ch63-ref-11"></a>Appendix F: Securing Domain Admins groups in Active Directory。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/appendix-f--securing-domain-admins-groups-in-active-directory
- [12] <a id="ch63-ref-12" name="ch63-ref-12"></a>Appendix G: Securing Administrators groups in Active Directory。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/appendix-g--securing-administrators-groups-in-active-directory
- [13] <a id="ch63-ref-13" name="ch63-ref-13"></a>Implementing least-privilege administrative models。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/implementing-least-privilege-administrative-models
- [14] <a id="ch63-ref-14" name="ch63-ref-14"></a>Security posture assessments: Accounts。https://learn.microsoft.com/defender-for-identity/security-posture-assessments/accounts
- [15] <a id="ch63-ref-15" name="ch63-ref-15"></a>Reducing the Active Directory attack surface。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/reducing-the-active-directory-attack-surface
- [16] <a id="ch63-ref-16" name="ch63-ref-16"></a>Appendix D: Securing built-in Administrator accounts in Active Directory。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/appendix-d--securing-built-in-administrator-accounts-in-active-directory
- [17] <a id="ch63-ref-17" name="ch63-ref-17"></a>Protected Users security group。https://learn.microsoft.com/windows-server/security/credentials-protection-and-management/protected-users-security-group
- [18] <a id="ch63-ref-18" name="ch63-ref-18"></a>Security assessment: Unsafe permissions on the DnsAdmins group。https://learn.microsoft.com/defender-for-identity/unsafe-permissions-dns-admins-group
- [19] <a id="ch63-ref-19" name="ch63-ref-19"></a>Active Directory accounts（Restrict and protect sensitive domain accounts、Guest）。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-default-user-accounts
- [20] <a id="ch63-ref-20" name="ch63-ref-20"></a>Appendix I: Creating management accounts for protected accounts and groups in Active Directory。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/component-updates/appendix-i--creating-management-accounts-for-protected-accounts-and-groups-in-active-directory
- [21] <a id="ch63-ref-21" name="ch63-ref-21"></a>Monitoring Active Directory for signs of compromise。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/monitoring-active-directory-for-signs-of-compromise
- [22] <a id="ch63-ref-22" name="ch63-ref-22"></a>Appendix H: Securing local Administrator accounts and groups。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/appendix-h--securing-local-administrator-accounts-and-groups
- [23] <a id="ch63-ref-23" name="ch63-ref-23"></a>Avenues to compromise。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/avenues-to-compromise
- [24] <a id="ch63-ref-24" name="ch63-ref-24"></a>Implementing secure administrative hosts。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/implementing-secure-administrative-hosts
- [25] <a id="ch63-ref-25" name="ch63-ref-25"></a>SecurityBaseline_WindowsServer_2025-2606.csv（microsoft/osconfig）。https://github.com/microsoft/osconfig/blob/main/security/SecurityBaseline_WindowsServer_2025-2606.csv
- [26] <a id="ch63-ref-26" name="ch63-ref-26"></a>Security posture assessments: Identity infrastructure。https://learn.microsoft.com/defender-for-identity/security-posture-assessments/identity-infrastructure
- [27] <a id="ch63-ref-27" name="ch63-ref-27"></a>Security posture assessments: Group policy。https://learn.microsoft.com/defender-for-identity/security-posture-assessments/group-policy
- [28] <a id="ch63-ref-28" name="ch63-ref-28"></a>Requirements for network management functions on Active Directory domain controllers。https://learn.microsoft.com/windows/win32/netmgmt/requirements-for-network-management-functions-on-active-directory-domain-controllers
- [29] <a id="ch63-ref-29" name="ch63-ref-29"></a>Apps or APIs that require access to the TGGAU attribute。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/apps-apis-require-access
- [30] <a id="ch63-ref-30" name="ch63-ref-30"></a>Updates to TGT delegation across incoming trusts in Windows Server。https://support.microsoft.com/help/4490425/updates-to-tgt-delegation-across-incoming-trusts-in-windows-server
- [31] <a id="ch63-ref-31" name="ch63-ref-31"></a>Use the UserAccountControl flags to manipulate user account properties。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/useraccountcontrol-manipulate-account-properties
- [32] <a id="ch63-ref-32" name="ch63-ref-32"></a>AD forest recovery: Reset the krbtgt password。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-reset-the-krbtgt-password
- [33] <a id="ch63-ref-33" name="ch63-ref-33"></a>Windows Server 2025 Security Baseline - 2602（Security Compliance Toolkit 1.0 の GPO のバックアップ、GPO のレポート、スクリプト、テンプレート）。https://www.microsoft.com/en-us/download/details.aspx?id=55319
- [34] <a id="ch63-ref-34" name="ch63-ref-34"></a>Microsoft Entra password policy FAQ。https://learn.microsoft.com/entra/identity/authentication/tutorial-password-policy-overview-frequently-asked-questions
- [35] <a id="ch63-ref-35" name="ch63-ref-35"></a>Microsoft Entra Password Protection for on-premises Active Directory。https://learn.microsoft.com/entra/identity/authentication/concept-password-ban-bad-on-premises
- [36] <a id="ch63-ref-36" name="ch63-ref-36"></a>Securing domain controllers against attack。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/securing-domain-controllers-against-attack
- [37] <a id="ch63-ref-37" name="ch63-ref-37"></a>Appendix B: Privileged accounts and groups in Active Directory。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/appendix-b--privileged-accounts-and-groups-in-active-directory
- [38] <a id="ch63-ref-38" name="ch63-ref-38"></a>Security guidelines for disabling system services in Windows Server。https://learn.microsoft.com/windows-server/security/windows-services/security-guidelines-for-disabling-system-services-in-windows-server
- [39] <a id="ch63-ref-39" name="ch63-ref-39"></a>Defender for Identity security alerts（lateral movement alerts）。https://learn.microsoft.com/defender-for-identity/alerts-mdi-classic
- [40] <a id="ch63-ref-40" name="ch63-ref-40"></a>Configuring additional LSA protection。https://learn.microsoft.com/windows-server/security/credentials-protection-and-management/configuring-additional-lsa-protection
- [41] <a id="ch63-ref-41" name="ch63-ref-41"></a>Security Baseline for Windows Server 2025, version 2506。https://techcommunity.microsoft.com/blog/microsoft-security-baselines/security-baseline-for-windows-server-2025-version-2506/4426431
- [42] <a id="ch63-ref-42" name="ch63-ref-42"></a>Credential Guard overview。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/
- [43] <a id="ch63-ref-43" name="ch63-ref-43"></a>Security posture assessments: Certificates。https://learn.microsoft.com/defender-for-identity/security-posture-assessments/certificates
- [44] <a id="ch63-ref-44" name="ch63-ref-44"></a>Security posture assessments: Hybrid security。https://learn.microsoft.com/defender-for-identity/security-posture-assessments/hybrid-security
- [45] <a id="ch63-ref-45" name="ch63-ref-45"></a>netdom trust。https://learn.microsoft.com/windows-server/administration/windows-commands/netdom-trust
- [46] <a id="ch63-ref-46" name="ch63-ref-46"></a>Audit policy recommendations。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/audit-policy-recommendations
- [47] <a id="ch63-ref-47" name="ch63-ref-47"></a>Appendix L: Events to monitor。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/appendix-l--events-to-monitor
- [48] <a id="ch63-ref-48" name="ch63-ref-48"></a>Maintaining a more secure environment。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/maintaining-a-more-secure-environment
- [49] <a id="ch63-ref-49" name="ch63-ref-49"></a>Microsoft Security Compliance Toolkit 1.0。https://learn.microsoft.com/windows/security/operating-system-security/device-management/windows-security-configuration-framework/security-compliance-toolkit-10
- [50] <a id="ch63-ref-50" name="ch63-ref-50"></a>Windows Server 2025 Security Baseline（Microsoft Security Baselines Blog）。https://techcommunity.microsoft.com/blog/microsoft-security-baselines/windows-server-2025-security-baseline/4358733
- [51] <a id="ch63-ref-51" name="ch63-ref-51"></a>Troubleshoot password writeback access rights and permissions。https://learn.microsoft.com/troubleshoot/entra/entra-id/user-prov-sync/password-writeback-access-rights-permissions
- [52] <a id="ch63-ref-52" name="ch63-ref-52"></a>Considerations and known issues when using Credential Guard。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/considerations-known-issues
- [53] <a id="ch63-ref-53" name="ch63-ref-53"></a>Creating a User。https://learn.microsoft.com/windows/win32/ad/creating-a-user
- [54] <a id="ch63-ref-54" name="ch63-ref-54"></a>RPC connection updates for print in Windows 11。https://learn.microsoft.com/troubleshoot/windows-client/printing/windows-11-rpc-connection-updates-for-print

[前の章：第62章](62-security-attacks-defense-tier-model.md)｜[目次](../README.md#章一覧)｜[次の章：第64章](64-tier-model.md)
