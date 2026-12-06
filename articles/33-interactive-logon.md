# 対話型ログオンの仕組み

[前の章：第32章](32-ntlm-authentication.md)｜[目次](../README.md#章一覧)｜[次の章：第34章](34-security-principals.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 のメンバーサーバーと Active Directory Domain Services（AD DS）ドメインへのログオンです。

<a id="ch33-key-points" name="ch33-key-points"></a>

**この章のキーポイント**

- Windows の対話型ログオンは、入力を集める資格情報プロバイダー、信頼された経路を提供する Winlogon、検証とセッションの管理を行うローカル セキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）と認証パッケージに役割を分けており、これにより偽のサインイン画面による資格情報の窃取を抑えながら多様な認証方式を追加できます。
- ローカル アカウントは端末のセキュリティ アカウント マネージャー（[SAM](../GLOSSARY.md#term-sam)）で確認します。[ドメイン](../GLOSSARY.md#term-domain) アカウントでキャッシュ ログオンができた場合は端末だけで照合しており、そのログオンで[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）からチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を受け取ったわけではありません。
- 資格情報が正しくても、端末でその種類のログオンを許可されていなければサインインできません。サインイン後にリソースを操作できるかは、リソース側で別に判定します。

**目次**

- [1. 概要：対話型ログオンとは何か、資格情報収集の分離と認証集約のメリット](#ch33-overview)
  - [1.1 対話型ログオンとは何か](#ch33-overview-d8c6fad)
  - [1.2 資格情報の入力と検証を分離するメリット](#ch33-ov-why)
  - [1.3 全体像](#ch33-ov-flow)
- [2. 基本：対話型ログオンを成り立たせる仕組み](#ch33-basics)
  - [2.1 ログオン、認証、認可を分ける](#ch33-logon-authentication-authorization)
  - [2.2 ログオンに関わる構成要素](#ch33-logon-components)
  - [2.3 資格情報、ログオン セッション、トークン](#ch33-sessions-and-tokens)
  - [2.4 ローカル アカウントでのログオン](#ch33-local-logon)
  - [2.5 DC に届く状態のドメイン ログオン](#ch33-online-domain-logon)
  - [2.6 キャッシュ ログオンと SSO](#ch33-cached-logon-and-sso)
  - [2.7 ログオン後の状態の変化](#ch33-logon-state-transitions)
  - [2.8 UAC と昇格](#ch33-uac-elevation)
  - [2.9 状態の確認に使う値とコマンド](#ch33-observations)
- [3. 詳細：公開鍵ログオン・資格情報保護・ARSO とパラメータ](#ch33-details)
  - [3.1 スマートカードと公開鍵](#ch33-smart-card-logon)
  - [3.2 資格情報の保護と Windows Server 2025 での変化](#ch33-credential-protection)
  - [3.3 プロトコルとポート](#ch33-logon-transport)
  - [3.4 Winlogon 自動再起動サインオン（ARSO）](#ch33-arso)
  - [3.5 設定値・既定値・上限の一覧](#ch33-values-and-limits)
- [4. 実機で確かめる：対話型ログオン・キャッシュ・UAC の動作と設定による違い](#ch33-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch33-ho-tools)
  - [4.2 オンラインとキャッシュ ログオンの記録を確認する](#ch33-observe-cached-logon-and-sso)
  - [4.3 ローカル ログオンの主体とチケットの有無を確認する](#ch33-observe-local-logon)
  - [4.4 UAC の確認画面と昇格したプロセスを確認する](#ch33-observe-uac-elevation)
  - [4.5 対話型ログオンの拒否とイベントを確認する](#ch33-observe-logon-authentication-authorization)
  - [4.6 ログオンの種類と失敗理由を確認する](#ch33-logon-diagnosis)
- [まとめ](#ch33-summary)
- [参考資料](#ch33-references)

<a id="ch33-overview" name="ch33-overview"></a>

## 1. 概要：対話型ログオンとは何か、資格情報収集の分離と認証集約のメリット

<a id="ch33-overview-d8c6fad" name="ch33-overview-d8c6fad"></a>

### 1.1 対話型ログオンとは何か

[Kerberos](../GLOSSARY.md#term-kerberos)（[第31章](31-kerberos.md#ch31-as-tgs-ap-exchanges)）と NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）（[第32章](32-ntlm-authentication.md#ch32-overview)）はネットワーク越しにサービスへ認証するプロトコルです。これらのプロトコルを使う前に、利用者がコンピューターへサインインしてデスクトップとログオン セッションを開く処理が対話型ログオンです。本章では、対話型セッションを持つコンピューターを「端末」と呼びます。

対話型ログオンでは、Winlogon と資格情報プロバイダー（Credential Provider）が集めた資格情報を LSA と認証パッケージが検証します。そのあと、端末のローカルなユーザー権利の確認を経て、プロセスが使う[アクセストークン](../GLOSSARY.md#term-access-token)とログオン セッションを作成します[[1]](#ch33-ref-1)[[2]](#ch33-ref-2)[[3]](#ch33-ref-3)。

対話型ログオンには次の 4つの特徴があります[[1]](#ch33-ref-1)[[2]](#ch33-ref-2)[[4]](#ch33-ref-4)[[5]](#ch33-ref-5)。

| 特徴 | 内容 |
| --- | --- |
| 信頼された経路での収集 | SAS（Secure Attention Sequence、Ctrl+Alt+Delete）と Winlogon の専用デスクトップにより、一般アプリケーションから隔離した状態で資格情報を受け取る |
| 認証・ログオン許可・認可の分離 | 資格情報の検証（DC または SAM）、その端末へのログオン許可（ユーザー権利）、[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）によるリソースへのアクセス許可を別々に判定する |
| オンライン・オフライン・ローカルの切替 | ドメイン アカウントは DC の[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）へ問い合わせ、DC 未到達時は端末のキャッシュで代替し、ローカル アカウントは端末の SAM で完結させる |
| ユーザーアカウント制御（UAC）による分割トークン | 管理者承認モードのローカル管理者には、通常操作用のフィルター済みトークンと管理操作用の昇格トークンの 2つを発行する |

対話型ログオンは認証と端末のログオン権利を満たした主体にだけトークンとセッションを作ります。DC での認証成功は全端末へのサインインを許可せず、オフライン時には DC 上の変更が即時には反映されません[[2]](#ch33-ref-2)[[4]](#ch33-ref-4)[[5]](#ch33-ref-5)[[12]](#ch33-ref-12)。

| 保証すること | 成り立たないこと |
| --- | --- |
| 認証と端末側のログオン権利の両方を満たした主体にだけ、ログオン セッションとアクセストークンを作成すること | DC で認証に成功すれば、すべての端末へのサインインやリソースへの操作が許可されること |
| オンラインのドメイン ログオンで、後続のシングルサインオン（SSO）に使える TGT を LSA のセッションに保持すること | キャッシュ ログオンでは、そのログオンで新しい TGT は発行されず、DC 上のパスワード変更やアカウント無効化も、端末が DC に届くまで反映されないこと |
| ユーザーアカウント制御（UAC）が有効な管理者でも、明示的な昇格なしに一般プロセスへ Administrators 権限を渡さないこと | サインイン後に AD 上で変更したグループ所属が、既存のログオン セッションのトークンへ自動反映されること |

対話型ログオンの仕組みは、次の作業で必要になります。

- 運用：サインイン拒否・キャッシュ ログオン・ロック解除失敗・グループ追加後の権限未反映の原因を、DC と端末のログおよび `klist`・`whoami` から切り分ける
- セキュリティ：ユーザー権利によるログオン制限、UAC の境界、Credential Guard や LSA 保護による資格情報の隔離範囲を設計・確認する
- 移行と構成変更：スマートカードや [Windows Hello for Business](../GLOSSARY.md#term-whfb) の導入、Windows Server 2025 での既定の保護強化（Credential Guard や NTLMv1 削除）の影響を見積もる

<a id="ch33-ov-why" name="ch33-ov-why"></a>

### 1.2 資格情報の入力と検証を分離するメリット

Windows の対話型ログオンは、資格情報の収集を分離し、認証とセッション管理を Winlogon と LSA に集約します[[1]](#ch33-ref-1)[[2]](#ch33-ref-2)[[4]](#ch33-ref-4)[[5]](#ch33-ref-5)。

端末ごとのログオン許可やリソース認可まで DC に集約すると、サーバー役割に応じたログオン拒否やオフライン時の継続利用が成り立ちません。

現行の Windows では、資格情報の収集を複数の資格情報プロバイダーへ分離し、セキュリティ判断とセッション・トークン管理を Winlogon と LSA・認証パッケージへ集約しています[[2]](#ch33-ref-2)。さらに、DC に届かないドメイン端末向けにキャッシュ ログオンを備え[[4]](#ch33-ref-4)、管理者には UAC の分割トークンを適用しています[[5]](#ch33-ref-5)。

例外として、ローカル アカウントは DC を介さず、端末の SAM を認証パッケージの MSV1_0 が検証します[[14]](#ch33-ref-14)。また、ドメイン アカウントでも DC に到達できないときはキャッシュ検証値でサインインしますが、そのログオンでは新しい TGT は得られません[[4]](#ch33-ref-4)[[21]](#ch33-ref-21)。

この設計が満たす要件は次のとおりです。

| 要件 | 求められること | 主な仕組み |
| --- | --- | --- |
| 認証・ログオン許可・認可の切り分け | 資格情報の正しさ、端末へのサインイン可否、リソースへの操作可否を混同せず判定する | DC・端末ユーザー権利・リソース DACL の 3段階判定 |
| 安全な入力と方式の拡張 | 偽画面を防ぎつつ複数の認証方式を LSA へ統一的に渡す | Winlogon・SAS・LogonUI・資格情報プロバイダー・LSA |
| セッションとトークンの管理 | 1人の利用者が持つ複数のログオン セッションと実行コンテキストを区別する | ユーザー[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）・ログオン ID・セッション番号・アクセストークン |
| ローカルとドメインの検証先の分離 | 端末固有のアカウントを DC なしで検証し、ドメイン アカウントと区別する | 端末 SAM での MSV1_0 検証 |
| オンライン時のドメイン検証と遅延吸収 | 正しい DC を見つけて検証し、パスワード変更直後の複製遅延を補う | [DC ロケーター](../GLOSSARY.md#term-dc-locator)・KDC 検証・プライマリ ドメインコントローラー（PDC）エミュレーターへの問い合わせ |
| オフライン時の継続利用と SSO | DC 未到達時でもサインインさせつつ、オンライン時の資格情報再利用を成り立たせる | キャッシュ ログオン（`CachedLogonsCount`）と LSA の資格情報保持 |
| サインイン後の状態管理 | ロック・切断・ログオフごとにセッションと資格情報の寿命を制御する | プロファイル初期化、ロック解除、切断とログオフの境界 |
| 管理者の最小権限運用 | 管理者アカウントでも平時は標準権限で動かし、必要時だけ昇格させる | UAC のフィルター済みトークンと昇格トークン |

<a id="ch33-ov-flow" name="ch33-ov-flow"></a>

### 1.3 全体像

サインインからリソースの利用までに行われる「認証」「ログオンの許可」「認可」という3つの判断の流れを[図33-1](#figure-33-interactive-logon-05)に示します。

<a id="figure-33-interactive-logon-05" name="figure-33-interactive-logon-05"></a>

![図33-1 認証、ログオンの許可、認可の3つの判断](../images/33-interactive-logon-05.png)

**図33-1**　認証、ログオンの許可、認可の3つの判断

[図33-1](#figure-33-interactive-logon-05)のとおり、サインインの成否とリソースへのアクセス権は、DC、端末、リソースの3段階で順に判定されます。DC での認証に成功すると端末へ移り（1）、端末がユーザー権利でログオンを許可してアクセストークンを作った後、そのトークンを用いてリソース側で認可が行われます（2）。DC で認証に成功しても端末のユーザー権利が許さなければログオンは成立せず、逆にログオンできてもリソースの権限がなければアクセスは拒否されます。端末の SAM で認証するローカル アカウントの場合は DC を介しません。

<a id="ch33-basics" name="ch33-basics"></a>

## 2. 基本：対話型ログオンを成り立たせる仕組み

<a id="ch33-logon-authentication-authorization" name="ch33-logon-authentication-authorization"></a>

### 2.1 ログオン、認証、認可を分ける

ログオンは Windows がログオン セッションを作り、そのセッションに関連する資格情報とトークンを管理する処理です。認証は提示された資格情報がアカウントに対応することを確かめる処理、認可はその主体に具体的な操作を許す処理です。この3つは連続するものの役割が異なり、順に満たされることで初めてリソースへアクセスできます。たとえば DC の認証に成功しても、端末で「ローカルログオンを拒否」が適用されていると対話型ログオンは拒否されます。同様に、ログオンが成立したあとでも、ファイルを開くには[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）の DACL で読み取りが許可されている必要があります。この3つの判断をどこでだれが下すかを[図33-1](#figure-33-interactive-logon-05)に示します。

メンバーサーバーや端末が、DC での認証に成功したあとにローカルのユーザー権利で拒否した場合、ログオン失敗のイベント 4625 は拒否したコンピューターにだけ記録されるため[[12]](#ch33-ref-12)、DC のログだけを見ても拒否の原因は見つかりません。

端末がどの種類のログオンを許すかは、ログオンの種類ごとのユーザー権利で決まります。主な権利と、既定で権利を持つグループは次のとおりです。

| ユーザー権利（定数） | 必要になるログオン（`Logon Type`） | ワークステーション、メンバーサーバーの既定 | DC（Default Domain Controllers Policy）の既定 |
| --- | --- | --- | --- |
| Allow log on locally（`SeInteractiveLogonRight`）[[38]](#ch33-ref-38) | コンソールでの対話型ログオン（2） | Administrators、Backup Operators、Users | Account Operators、Administrators、Backup Operators、Enterprise Domain Controllers、Print Operators、Server Operators |
| Allow log on through Remote Desktop Services（`SeRemoteInteractiveLogonRight`）[[39]](#ch33-ref-39) | リモート デスクトップでのサインイン（10） | Administrators、Remote Desktop Users | Administrators |
| Access this computer from the network（`SeNetworkLogonRight`）[[40]](#ch33-ref-40) | 共有への接続などネットワークからのログオン（3） | Everyone、Administrators、Users、Backup Operators | Everyone、Administrators、Authenticated Users、Enterprise Domain Controllers、Pre-Windows 2000 Compatible Access |

それぞれの権利には対になる拒否の権利（「Deny log on locally」など）があり、許可と拒否の両方の対象になったアカウントでは拒否が優先します（[第47章 2.5節](47-security-settings.md#ch47-user-rights)）。権利の割り当ての変更は、そのアカウントが次にログオンしたときから効きます[[38]](#ch33-ref-38)。

組み込みの Users グループには Domain Users が入っているので、ワークステーションとメンバーサーバーではドメインの一般ユーザーもコンソールにサインインできます。DC の「Allow log on locally」には Users が入っていません。そのため、一般ユーザーが DC のコンソールにサインインしようとすると、資格情報が正しくても、ログオンの種類の権利がないので拒否されます。権利不足による拒否は、`4625` の `Status: 0xC000015B` として記録されます[[12]](#ch33-ref-12)。DC の既定の割り当てに Users が入っていないことは、既定値の一覧にあります[[38]](#ch33-ref-38)。

ドメインの DC はすべて Default Domain Controllers Policy を共有するので、DC が共有するこのポリシーで「Allow log on locally」をあるアカウントに与えると、ドメインのすべての DC でローカル ログオンを許したことになります[[38]](#ch33-ref-38)。また、「Allow log on locally」を持たないアカウントでも、「Allow log on through Remote Desktop Services」を持っていればリモート デスクトップで対話型のセッションを開けます[[38]](#ch33-ref-38)。この権利でサインインするには、Remote Desktop Users または Administrators のメンバーで、かつ権利を持つ必要があります[[39]](#ch33-ref-39)。

Windows Server 2025 の DC で、Domain Users だけに属する利用者が `LogonUser` API で対話型ログオン（種類 2）を行うと、DC の KDC は TGT（`4768`）と DC 自身のコンピューター アカウント宛ての[サービスチケット](../GLOSSARY.md#term-service-ticket)（`4769`、`Service Name: DC01$`）を発行し、そのあとログオンは拒否されます。拒否した端末が DC 自身なので、`4768` と `4625` は同じ DC のログに残ります。このときの DC の Security ログの `4625` は次のとおりです。

| フィールド | 値 |
| --- | --- |
| `Logon Type` | `2` |
| `Failure Reason` | `The user has not been granted the requested logon type at this machine.` |
| `Status` | `0xC000015B` |
| `Sub Status` | `0x0` |
| `Logon Process` | `Advapi` |
| `Authentication Package` | `Negotiate` |

`4768` が成功し、`4625` が `0xC000015B` なので、パスワードの確認は通り、そのあとのログオンの種類の権利の確認で拒否されたと分かります。上の表の DC の列は、同じ DC で `secedit /export /areas USER_RIGHTS /cfg <ファイル>` で書き出した割り当てと一致します。

「ドメイン ユーザーでサインインした」という一文には、少なくとも5つの情報が含まれます。どのアカウントを選んだか（[2.2.4節](#ch33-logon-components-f72a3bb)）、DC と通信したか（[2.5節](#ch33-online-domain-logon)、[2.6節](#ch33-cached-logon-and-sso)）、どの認証パッケージが処理したか（[2.2.3節](#ch33-logon-components-16b424e)）、端末上のログオンの種類は何か（[2.3.2節](#ch33-sessions-and-tokens-80dfe0c)）、どのトークンでシェルが起動したか（[2.3.3節](#ch33-sessions-and-tokens-b3fde0f)、[2.8節](#ch33-uac-elevation)）です。障害調査では、これら5つの段階をイベント ログや `klist`、`whoami` で別々に確かめてください。画面にドメイン名が表示されていても、今回 DC が資格情報を新たに検証した証拠にはなりません。オフラインのキャッシュ ログオンでも、ドメイン アカウントの表示名が使われるからです。[画面33-7c](#ch33-screen-verify-28-04-c)のように、DC に届かない状態でも、ドメインのユーザー名でデスクトップを使えます。

端末は、利用者の手元にある物理 PC に限りません。リモート デスクトップ プロトコル（RDP）で接続する場合は、対話型セッションとシェルは接続先サーバー側に作られます。ドメイン ログオンの前段では、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）による DC 検出（[第5章](05-dns-ad.md#ch05-dc-locator)）と、Kerberos の AS／チケット付与サービス（TGS）交換（[第31章](31-kerberos.md#ch31-as-exchange)）が行われます。

さらに詳しく：[3.2 資格情報の保護と Windows Server 2025 での変化](#ch33-credential-protection)

実機で確かめる：[4.5 対話型ログオンの拒否とイベントを確認する](#ch33-observe-logon-authentication-authorization)、[4.6 ログオンの種類と失敗理由を確認する](#ch33-logon-diagnosis)

<a id="ch33-logon-components" name="ch33-logon-components"></a>

### 2.2 ログオンに関わる構成要素

ログオンは資格情報を集める部品、安全な経路で調整する部品、検証する部品に分かれています。入力からシェルが起動するまでの流れを[図33-2](#figure-33-interactive-logon-01)に示します。

<a id="figure-33-interactive-logon-01" name="figure-33-interactive-logon-01"></a>

![図33-2 入力からシェル起動まで](../images/33-interactive-logon-01.png)

**図33-2**　入力からシェル起動まで

[図33-2](#figure-33-interactive-logon-01)では、処理が資格情報の受け取りから LSA での検証・トークン作成へと順に進みます。まず LogonUI の資格情報プロバイダーが集めた資格情報を、Winlogon が安全なログオン経路でセッションを調整しながら LSA の認証パッケージへ渡します（1〜3）。続いて認証パッケージが主体とユーザー権利を検証し、成功すると LSA がトークンを作ってユーザー シェルを起動します（4・5）。資格情報プロバイダーは入力を集めて直列化するだけでトークンを発行せず、セキュリティの強制、認証の最終判断、ログオン セッションの管理はすべて LSA と認証パッケージが行います[[2]](#ch33-ref-2)。アプリケーションが独自のウィンドウにサインイン画面を描いても、入力は Winlogon と LSA を通らずそのアプリケーションに渡るだけのため信頼されたログオン経路にならず、次の[2.2.1節](#ch33-logon-components-491b3c3)で扱う SAS が必要になります。

<a id="ch33-logon-components-491b3c3" name="ch33-logon-components-491b3c3"></a>

#### 2.2.1 Winlogon と SAS

Winlogon はセッション内の安全なユーザー操作、ログオン／ログオフ、ロック／ロック解除と関連するデスクトップ管理を調整する Windows コンポーネントです。Ctrl+Alt+Delete は SAS（Secure Attention Sequence）と呼ばれます。通常のアプリケーションが同じキー操作を横取りして、Windows のログオン処理そのものになりすますことを避けるため、OS の信頼された経路で扱います。Winlogon は SAS を受けると LogonUI を起動します[[2]](#ch33-ref-2)。SAS を必須にするかは、ポリシー「Interactive logon: Do not require CTRL+ALT+DEL」とログオン方式に依存します[[13]](#ch33-ref-13)。Ctrl+Alt+Delete を求めると、パスワードを渡す相手が信頼された経路であることが保証されます。求めないと、標準のサインイン画面に似せたマルウェアにパスワードを取られ得ます[[13]](#ch33-ref-13)。すべての現行サインインが必ず Ctrl+Alt+Delete の手入力から始まるとは限りません[[2]](#ch33-ref-2)。

ログオン画面は Winlogon の安全なデスクトップに表示され、利用者のアプリケーションは通常のユーザー デスクトップで動きます。デスクトップを切り替えることで、ログオンの処理はログオンに関わらない通常のアプリケーションから切り離され、ウィンドウ メッセージや入力処理の境界も分かれます[[1]](#ch33-ref-1)[[2]](#ch33-ref-2)。

対話型のウィンドウ ステーション（`WinSta0`）には、既定で Default、ScreenSaver、Winlogon の 3つのデスクトップがあり、表示して入力を受けるのは一度に 1つだけです。ウィンドウ メッセージは同じデスクトップのプロセスの間でしか送れません。各デスクトップの使われ方は次のとおりです[[41]](#ch33-ref-41)。

| デスクトップ | 使われる場面 |
| --- | --- |
| Winlogon | サインインの間。シェルが表示の準備を終えるか 30 秒たつと Default に切り替わる。セッション中は、Ctrl+Alt+Delete を押したときと UAC の確認画面が開いているときに切り替わる |
| ScreenSaver | 安全なスクリーンセーバーが動いている間（安全でないスクリーンセーバーは Default で動く） |
| Default | Winlogon がサインインした利用者の最初のプロセスを起動した後の、利用者の操作 |

Winlogon デスクトップのセキュリティ記述子は、LocalSystem を含むごく限られたアカウントにしかアクセスを許しません。一般のアプリケーションのトークンにはそれらの SID がないので、アプリケーションは Winlogon デスクトップにアクセスできず、Winlogon デスクトップが表示されている間に別のデスクトップへ切り替えることもできません[[41]](#ch33-ref-41)。

安全なデスクトップは、資格情報の窃取をすべて防ぐものではありません。悪意ある資格情報プロバイダーのように信頼された経路の内側で動くもの、すでに侵害された信頼コンポーネント、利用者が偽の画面に自分で入力すること、端末への物理的な侵害は、デスクトップの分離では防げないので、別の防御が要ります。

SAS を使う正規のログオン経路と、アプリケーションが描いたサインイン画面の違いを[図33-3](#figure-33-interactive-logon-06)で比較します。

<a id="figure-33-interactive-logon-06" name="figure-33-interactive-logon-06"></a>

![図33-3 SAS が作る信頼された経路](../images/33-interactive-logon-06.png)

**図33-3**　SAS が作る信頼された経路

[図33-3](#figure-33-interactive-logon-06)のとおり、SAS を使う経路では利用者が押した Ctrl+Alt+Delete を Winlogon が直接受け取り（1）、Winlogon の安全なデスクトップで集めた資格情報が LSA へ渡ります（2）。一方、SAS を通らずにアプリケーションが通常のユーザー デスクトップへサインイン画面を描いた場合は、入力はそのアプリケーションにそのまま渡り、Winlogon にも LSA にも届きません。

<a id="ch33-logon-components-0ca4156" name="ch33-logon-components-0ca4156"></a>

#### 2.2.2 LogonUI と資格情報プロバイダー

Windows Server 2003 までは、Winlogon が Graphical Identification and Authentication（GINA）の DLL を読み込み、ログオン画面と資格情報の収集を GINA に任せていました。Windows Server 2008 で導入された資格情報プロバイダーが GINA を置き換え、現在の Windows は LogonUI と資格情報プロバイダーを使います[[1]](#ch33-ref-1)[[2]](#ch33-ref-2)。

LogonUI は利用可能なプロバイダーが提示する資格情報タイルを列挙し、表示します。プロバイダーは、パスワード、スマートカード、Windows Hello for Business の PIN や生体認証、FIDO のセキュリティ キーなど、方式ごとに必要なフィールドや入力操作を提供します。入力が揃うと、資格情報は、認証パッケージが理解できる形式にシリアライズされます。プロバイダーの役割は入力を集めてパッケージ化することであり、AD の認証結果を代わりに判定することではありません[[2]](#ch33-ref-2)。Windows Hello for Business の鍵と信頼の方式では、Kerberos の公開鍵拡張を使って認証を成立させます（[第31章 3.7.4節](31-kerberos.md#ch31-pkinit-fast-and-claims-869af74)）。

<a id="ch33-logon-components-16b424e" name="ch33-logon-components-16b424e"></a>

#### 2.2.3 LSA、LSASS、認証パッケージ

LSA は Local Security Authority、Windows のローカル セキュリティ機関です。[LSASS](../GLOSSARY.md#term-lsass) はその主要なユーザーモードプロセスであり、一般に `lsass.exe` として動作します。LSA は認証パッケージを通じて資格情報を検証し、ログオン セッション、認証に使う資格情報、ユーザー権利に関する情報を管理します。成功時には、端末でプロセスを開始できるアクセストークンがログオン処理へ返されます[[2]](#ch33-ref-2)[[3]](#ch33-ref-3)。LSA は、ローカルのセキュリティ ポリシーの保持と、名前と SID の相互の変換も受け持ちます。ポリシーやキャッシュ ログオンの情報、SAM の写しは、レジストリの `HKEY_LOCAL_MACHINE\SECURITY` に置かれます[[2]](#ch33-ref-2)。

Winlogon は、利用者が安全なデスクトップで入力した資格情報を `secur32.dll` を通じて LSA に渡します。LSA の側では、LSA Server サービス（`lsasrv.dll`）がセキュリティ パッケージを管理し、その中の Negotiate が Kerberos と NTLM のどちらを使うかを選びます[[2]](#ch33-ref-2)。Windows はユーザーの認証に `LsaLogonUser` API を使い、この API が認証パッケージを呼び出します[[16]](#ch33-ref-16)。`LsaLogonUser` は、認証に成功すると新しいログオン セッションを作ってトークンを返し、ログオンの種類が対話型かバッチならプライマリ トークンを、ネットワークなら偽装トークンを作ります[[45]](#ch33-ref-45)（プライマリ トークンと偽装トークンは[第37章 2.2節](37-access-tokens.md#ch37-token-kinds)）。

再起動の後も使う必要がある資格情報は、LSA シークレットとして暗号化してディスクに保存されます。LSA シークレットを読めるのは SYSTEM のプロセスだけです。コンピューターの AD アカウントのパスワード（[第25章 2.5節](25-domain-join-secure-channel.md#ch25-password-rotation)の `$MACHINE.ACC`）、サービスとスケジュールされたタスクに設定したアカウントのパスワード、IIS のアプリケーション プールのパスワードなどがこれに当たります[[2]](#ch33-ref-2)。

Kerberos と MSV1_0 は、LSA が読み込む認証パッケージです。LSA はレジストリの構成情報に従って認証パッケージを読み込むので、複数のパッケージを並べて使えます[[46]](#ch33-ref-46)。ドメインのアカウントのログオンは Kerberos パッケージが扱い、DC の KDC から TGT を得ます[[15]](#ch33-ref-15)。ローカルのアカウントのログオンは MSV1_0 が扱い、ローカルの SAM で確かめます[[14]](#ch33-ref-14)[[15]](#ch33-ref-15)。MSV1_0 は、[Netlogon](../GLOSSARY.md#term-netlogon) を通したドメインへのパススルーと、DC に届かないときのキャッシュによる確認も処理します[[14]](#ch33-ref-14)。パススルー認証では、リソースを持つサーバーが Netlogon 経由で DC に応答の検証を任せます（[第32章](32-ntlm-authentication.md#ch32-pass-through)）。Windows Server 2025 で削除されたのはネットワークで使う NTLMv1 のプロトコルであり[[7]](#ch33-ref-7)、ローカルのログオンで MSV1_0 が SAM の情報と照合する処理とは別です。そのため、NTLMv1 の削除後もローカル アカウントでログオンできます。

Windows 11 の端末から `LogonUser` API で対話型（種類 2）のログオンを 3通りに要求したときの、`4624` の値、ログオン セッションの認証パッケージ、Windows Server 2025 の DC の記録は、次のとおりです。

| ログオン | `4624` の `Logon Type` | `Logon Process` | `Authentication Package` | `klist sessions` の認証パッケージ | DC の記録 | ログオン直後のチケット |
| --- | --- | --- | --- | --- | --- | --- |
| ドメインのアカウント（DC に届く） | `2` | `Advapi` | `Negotiate` | `Kerberos` | `4768` と `4769`（`Service Name: CLIENT01$`） | TGT の 1枚 |
| ドメインのアカウント（ネットワーク アダプターを無効にして DC に届かない） | `11` | `Advapi` | `Negotiate` | `Kerberos` | なし | 0枚 |
| ローカルのアカウント | `2` | `Advapi` | `Negotiate` | `NTLM` | なし | 0枚 |

`4624` の `Authentication Package` は 3つとも `Negotiate` なので、Negotiate が最終的にどのパッケージを選んだかは `4624` からは分かりません。選ばれたパッケージは、`klist sessions` のログオン セッションの行（`Kerberos:Interactive`、`NTLM:Interactive`）で確かめます。DC に届かないときは、種類 2 を要求しても `4624` には `11`（CachedInteractive）が記録されます。`Logon Process` は呼び出し元で変わり、コンソールのサインインは `User32`、`LogonUser` API は `Advapi`、Secondary Logon サービス（`runas` など）を通したログオンは `seclogo` です。コンソールのサインインでは、サインイン後の処理で DC 宛てのサービスチケットも加わり、[4.2.1節](#ch33-screen-verify-28-04-a-section)の例では 5枚です。

セキュリティ サポート プロバイダー インターフェイス（SSPI）はアプリケーションが認証コンテキストを扱うインターフェイスで、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）、Server Message Block（SMB）、HTTP などの通信に認証データを載せるときに使われます。アプリケーションは SSPI を呼ぶだけで、サーバーに送る認証データは、LSA の中の Kerberos や NTLM のパッケージが、ログオン セッションに残した資格情報（TGT など）から作ります。LSASS はサインイン中の利用者の資格情報をメモリーに持ち、そのおかげで利用者はサービスごとにパスワードを入れ直さずに済みます[[2]](#ch33-ref-2)。アプリケーションと LSA の役割分担を[図33-4](#figure-33-interactive-logon-07)に示します。

<a id="figure-33-interactive-logon-07" name="figure-33-interactive-logon-07"></a>

![図33-4 アプリケーションと LSA の分担](../images/33-interactive-logon-07.png)

**図33-4**　アプリケーションと LSA の分担

[図33-4](#figure-33-interactive-logon-07)が示すように、アプリケーションは SSPI を呼び出すだけであり（1）、実際の認証データは LSA の中にある Kerberos または NTLM の認証パッケージが、ログオン セッションに保持した資格情報から生成し（2）、サーバーへ送ります（3）。TGT などの資格情報は LSA 側が管理し、Kerberos と NTLM のどちらを使うかは Negotiate が選びます。

Windows のシングル サインオン（SSO）は、アプリケーションがパスワードを各サーバーへ再送する方式ではなく、LSA が保持した資格情報から認証データを作る方式です。

認証パッケージのほかに、複数プロバイダー ルーター（MPR）に入口を提供するプロバイダーにも、ログオンとパスワード変更の通知が届きます。この種のプロバイダーを Win32 の資料は credential manager と呼びますが、利用者が資格情報を保存する Windows の資格情報マネージャーとは別のものです。Winlogon はログオンやパスワード変更の途中で MPR の関数を呼び、MPR は各プロバイダーの入口を、利用者のコンテキストではなく LocalSystem で呼びます[[42]](#ch33-ref-42)。通知を受ける関数 `NPLogonNotify` には、ログオンに成功した資格情報を収めた構造体（`MSV1_0_INTERACTIVE_LOGON` または `KERB_INTERACTIVE_LOGON`）が渡されます。この API は非推奨とされ、将来のリリースで削除される予定です[[43]](#ch33-ref-43)。

ネットワーク プロバイダーは、`HKLM\SYSTEM\CurrentControlSet\Control\NetworkProvider\Order` の `ProviderOrder` 値にコンマ区切りで登録されます。各プロバイダーの設定は `HKLM\SYSTEM\CurrentControlSet\Services\<プロバイダー名>\NetworkProvider` にあり、`ProviderPath`（または `AuthentProviderPath`）が DLL のパス、`Class` が提供する機能を表します。`Class` に資格情報管理の値（`WN_CREDENTIAL_CLASS`）を含むプロバイダーが、ログオンの通知を受け取ります[[44]](#ch33-ref-44)。導入した覚えのないプロバイダーがこの一覧にあれば、DLL のパスを確かめてください。`Class` に `WN_CREDENTIAL_CLASS` を含むプロバイダーなら、ログオンのたびに資格情報を受け取ります。

<a id="ch33-logon-components-f72a3bb" name="ch33-logon-components-f72a3bb"></a>

#### 2.2.4 SAM と AD DS の境界

メンバーサーバーやワークステーションのローカル アカウントは、そのコンピューターの SAM にあります。ドメイン アカウントは DC の [Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）にあります。ユーザー名の前にコンピューター名を付けると、そのコンピューターの SAM で確かめます。ドメイン名を付けると、そのドメインのアカウントとして DC で確かめます。通常の対話型ログオンでは Kerberos パッケージが KDC と通信し[[15]](#ch33-ref-15)、NTLM が使われる場合は Netlogon で DC へパススルーします[[16]](#ch33-ref-16)。このため、同名の `Administrator` や同名の一般ユーザーが双方にあっても、確かめる相手（SAM か AD DS か）と SID が異なります（SID は[第36章](36-security-identifiers.md#ch36-sid-based-access)）。ローカル コンピューター名を指定したサインインとドメイン名を指定したサインインは、単に表示方法を変える操作ではありません。

DC では、利用者のアカウントは AD DS のドメイン アカウントです。DC のローカルの管理者としては[ディレクトリサービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）の管理者があり、DSRM で起動すると AD DS は動かず、ログオンはレジストリの SAM で確かめられます[[19]](#ch33-ref-19)。DSRM の管理者の資格情報は、通常の起動中に使うドメインの Administrator の資格情報とは別物です。回復の手順で取り違えるとサインインできません（DSRM は[第27章 2.5節](27-recovery-recycle-bin.md#ch27-system-state-backup)）。

さらに詳しく：[3.4 Winlogon 自動再起動サインオン（ARSO）](#ch33-arso)

<a id="ch33-observe-logon-components" name="ch33-observe-logon-components"></a>

<a id="ch33-screen-verify-28-02-a-section" name="ch33-screen-verify-28-02-a-section"></a>

#### 2.2.5 登録された資格情報プロバイダーの表示

現在の Windows に登録された資格情報プロバイダーのグローバル一意識別子（GUID）と名前は `Credential Providers` キーのサブキーに並び、`Winlogon` キーには旧式の `GinaDLL` 値が存在しません。これらを一覧表示するコマンドは次のとおりです。

```powershell
$cpPath = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Authentication\Credential Providers'
Get-ChildItem -Path $cpPath | ForEach-Object {
    [pscustomobject]@{
        GUID = $_.PSChildName
        Name = (Get-ItemProperty -Path $_.PSPath).'(default)'
    }
} | Format-Table -AutoSize

$wlProps = (Get-Item -Path 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon').GetValueNames()
"Winlogon values: $($wlProps.Count), GinaDLL present: $($wlProps -contains 'GinaDLL')"
```

<a id="ch33-screen-verify-28-02-a" name="ch33-screen-verify-28-02-a"></a>

![画面33-1a Credential Providers キーのサブキーと値](../images/captures/VERIFY-33-02-a.png)

**画面33-1a**　Credential Providers キーのサブキーと値

<a id="ch33-screen-verify-28-02-b" name="ch33-screen-verify-28-02-b"></a>

![画面33-1b プロバイダーの GUID と名前の一覧](../images/captures/VERIFY-33-02-b.png)

**画面33-1b**　プロバイダーの GUID と名前の一覧

<a id="ch33-screen-verify-28-02-c" name="ch33-screen-verify-28-02-c"></a>

![画面33-1c Winlogon キーの値の名前（GinaDLL がない）](../images/captures/VERIFY-33-02-c.png)

**画面33-1c**　Winlogon キーの値の名前（GinaDLL がない）

<a id="ch33-screen-verify-28-02-d" name="ch33-screen-verify-28-02-d"></a>

![画面33-1d ドメイン参加の端末のサインイン画面](../images/captures/VERIFY-33-02-d.png)

**画面33-1d**　ドメイン参加の端末のサインイン画面

`Credential Providers` のサブキーと既定値、および `Winlogon` の値の名前を表示すると、[画面33-1a](#ch33-screen-verify-28-02-a)から[画面33-1c](#ch33-screen-verify-28-02-c)のようになります。GUID のサブキーは 21個あり、既定値は `PasswordProvider`、`PINLogonProvider`、`FaceCredentialProvider`、`Smartcard Credential Provider`、`FIDO Credential Provider`、`RdpCredentialProvider` など方式ごとに別のプロバイダー名になっています。`Winlogon` の値の名前は 36個で、`GinaDLL` は含まれません。方式ごとのプロバイダーが登録され、Winlogon に GINA を読み込む設定がないので、現在の Windows は GINA ではなく資格情報プロバイダーで資格情報を受け付けていると分かります。[画面33-1d](#ch33-screen-verify-28-02-d)は、クライアント端末でローカル アカウントの利用者がサインアウトした後のサインイン画面で、中央にユーザー名とパスワードの欄があり、左下にそのアカウントと `Other user` が並びます。

資格情報の収集を資格情報プロバイダーに分ける設計には、入力機器や認証方式を追加しても LSA の認証とトークン管理の基本を保てるという利点があります。一方、独自のプロバイダーを導入すると、サインインだけでなくロック解除、パスワード変更、Credential UI（UAC の確認画面を含む）、セーフ モード、RDP など多くの場面で動作確認が必要になります[[2]](#ch33-ref-2)。現行の Windows は GINA の仕組みを使わないため[[2]](#ch33-ref-2)、旧 GINA DLL を移植せずにレジストリへ登録しても動作しません（[画面33-1c](#ch33-screen-verify-28-02-c)に `GinaDLL` の値はありません）。

<a id="ch33-sessions-and-tokens" name="ch33-sessions-and-tokens"></a>

### 2.3 資格情報、ログオン セッション、トークン

<a id="ch33-sessions-and-tokens-56c725a" name="ch33-sessions-and-tokens-56c725a"></a>

#### 2.3.1 資格情報の入力とシリアライズ結果

パスワード型の入力にはユーザー名、アカウントを解決するドメイン、パスワードが含まれます。スマートカード型では証明書、鍵を扱うプロバイダー、カードにアクセスするための情報が必要になります。PIN はカード上の秘密鍵操作を許可するローカルな要素であり、通常のドメインパスワードとして DC が比較するものではありません。

シリアライズ結果の形式は、ログオン方式と認証パッケージによって決まり、入力フォームのテキストが AD の属性へそのまま書き込まれることはありません。AD のパスワードは一方向関数の値として保存され[[16]](#ch33-ref-16)、一般の LDAP 検索では読み出せません。検証も、ログオン時にパスワード属性を読み出して比べるのではなく、DC の KDC や Netlogon の処理の中で行われます。秘密情報の検証は権限を持つセキュリティ コンポーネントの処理です。

<a id="ch33-sessions-and-tokens-80dfe0c" name="ch33-sessions-and-tokens-80dfe0c"></a>

#### 2.3.2 ログオン セッションの識別

LSA のログオン セッションは同じユーザーに対して複数作成できます。対話型ログオン、サービス起動、別資格情報での接続は別の認証コンテキストを持ち得ます。ログオン セッションは認証に成功したときに認証パッケージが作り、その LUID（ログオン ID）がトークンに入ります[[17]](#ch33-ref-17)。`klist` の 1行目の `Current LogonId` がこの値です（[画面33-9a](#ch33-screen-verify-28-03-a)の `0x2717d` と `0x580c7`）[[18]](#ch33-ref-18)。ユーザー SID、ログオン ID（ローカル一意識別子、LUID）、デスクトップや RDP のセッション番号はいずれも別の識別子であり、ユーザー SID はアカウント自体、ログオン ID は認証で作られたログオン セッション、セッション番号は画面表示や接続の単位をそれぞれ表します。3つの識別子の関係を[図33-5](#figure-33-interactive-logon-08)に示します。

<a id="figure-33-interactive-logon-08" name="figure-33-interactive-logon-08"></a>

![図33-5 ユーザー SID、ログオン ID、セッション番号](../images/33-interactive-logon-08.png)

**図33-5**　ユーザー SID、ログオン ID、セッション番号

[図33-5](#figure-33-interactive-logon-08)の関係では、アカウント自体を区別するユーザー SID の下に、対話型ログオンや昇格セッションなど複数のログオン セッションが同時に存在でき、それぞれに別のログオン ID が割り当てられます。例に挙げた `0x580c7` は[画面33-9b](#ch33-screen-verify-28-03-b)の `klist` に出た値であり、同じアカウントでも昇格したプロセスは昇格していないプロセスとは別のログオン ID を持ちます。また、デスクトップや RDP の接続単位を表すセッション番号は、これらとは独立した別の識別子です。

`klist` は、何も指定しなければ、実行したプロセスのログオン セッションのチケットだけを表示します[[18]](#ch33-ref-18)。サービスは別のログオン セッションで動くので、そのサービスが持つチケットは、管理者のコマンド プロンプトからは見えません。`klist sessions` でログオン セッションの一覧を、`klist -li 0x3e7` でコンピューター自身（SYSTEM）のセッションのチケットを表示できます[[18]](#ch33-ref-18)。同じ管理者でも、昇格した PowerShell と昇格していない PowerShell ではログオン ID が違います（[第37章](37-access-tokens.md#ch37-uac)）。障害を起こしたプロセスと別のセッションで調べると、別のキャッシュを見て結論を出すことになります。したがって、障害を再現したプロセスがどのログオン セッションに所属するかを確かめ、そのコンテキストで診断してください。別ユーザーで起動したツールの結果は、元のアプリケーションとは別のログオン セッションの情報です。

ログオンの種類は、イベント 4624（成功）と 4625（失敗）の `Logon Type` に記録されます[[12]](#ch33-ref-12)[[48]](#ch33-ref-48)。主な値は次のとおりです。

| 種類 | 名前 | 意味 |
|---|---|---|
| 2 | Interactive | コンピューターでの対話型のログオン |
| 3 | Network | ネットワークからのログオン（共有への接続など） |
| 4 | Batch | スケジュールされたタスクなど、利用者の操作なしにプロセスを動かすログオン |
| 5 | Service | サービス コントロール マネージャーによるサービスの起動 |
| 7 | Unlock | ワークステーションのロック解除 |
| 9 | NewCredentials | 現在のトークンを複製し、送信接続にだけ別の資格情報を使うログオン |
| 10 | RemoteInteractive | リモート デスクトップでのログオン |
| 11 | CachedInteractive | 端末に保存した資格情報でのログオン（DC には問い合わせていない） |

スケジュールされたタスク（種類 4）とサービス（種類 5）に設定したアカウントのパスワードは、ログオン セッションの資格情報とは別に、LSA シークレットとしてディスクにも保存されます[[27]](#ch33-ref-27)（LSA シークレットは[2.2.3節](#ch33-logon-components-16b424e)）。

<a id="ch33-sessions-and-tokens-b3fde0f" name="ch33-sessions-and-tokens-b3fde0f"></a>

#### 2.3.3 アクセストークン

トークンはユーザー SID、適用されるグループ SID、端末のローカルポリシーから得た特権、ログオンの種類を表す特殊 SID、所有者、既定 DACL などを含みます。ログオン成功時に生成され、その後のプロセスやスレッドの認可で使います。パスワード、Kerberos チケット、OAuth のアクセストークンとは異なる Windows のセキュリティオブジェクトです[[3]](#ch33-ref-3)。

グループの情報は出どころが分かれています。利用者のドメインのグローバル グループは、そのドメインの DC が知っています。ほかのドメインに作られたユニバーサル グループは DC だけでは知りえず、[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）が必要になります（[第15章](15-global-catalog.md#ch15-logon-and-gc)）。リソース側のドメイン ローカル グループ（[第31章 2.7.2節](31-kerberos.md#ch31-pac-and-authorization-a006290)）や、端末自身のローカル グループ（Administrators など）は、それぞれリソース側や端末の側で加わります。このため、1台の DC がすべてのグループの一覧を渡すというモデルでは、ドメインをまたぐ所属や、同じ利用者のトークンが端末ごとに違う理由（[2.5.2節](#ch33-online-domain-logon-2402667)）を説明できません（[第34章](34-security-principals.md#ch34-membership-expansion)、[第37章](37-access-tokens.md#ch37-logon-token)）。トークンに入る情報とその出どころを[図33-6](#figure-33-interactive-logon-09)に示します。

<a id="figure-33-interactive-logon-09" name="figure-33-interactive-logon-09"></a>

![図33-6 トークンの中身と出どころ](../images/33-interactive-logon-09.png)

**図33-6**　トークンの中身と出どころ

[図33-6](#figure-33-interactive-logon-09)に示すとおり、アクセストークンに入る情報はディレクトリ側とリソース・端末側から別々に集まります。ディレクトリから得るのは、利用者のドメインの DC が知るグローバル グループと、GC の参照が必要になる他ドメインのユニバーサル グループです。そこにリソース側のドメインでドメイン ローカル グループが加わり、さらに端末側でローカル グループとローカル ポリシーに基づく特権が付与されます。なお、トークンに含まれるログオンの種類を表す特殊 SID、所有者、既定 DACL はこれらとは別に設定されます。

さらに詳しく：[第37章 2.3 トークンの論理構造](37-access-tokens.md#ch37-token-fields)

実機で確かめる：[4.3 ローカル ログオンの主体とチケットの有無を確認する](#ch33-observe-local-logon)

<a id="ch33-observe-qwinsta-logontypes" name="ch33-observe-qwinsta-logontypes"></a>

#### 2.3.4 セッション番号と LSA ログオン セッションの表示

デスクトップ／RDP のセッション番号（`qwinsta`）と、LSA が管理する `Win32_LogonSession` の `LogonType` 別件数は別の単位で数えられます（[2.7.3節](#ch33-logon-state-transitions-8b9bdc2)）。クライアント端末で両者を並べて表示するコマンドは次のとおりです。

```powershell
qwinsta

Get-CimInstance -ClassName Win32_LogonSession |
    Group-Object LogonType |
    Select-Object Name, Count |
    Sort-Object Name |
    Format-Table -AutoSize
```

<a id="ch33-screen-verify-28-10" name="ch33-screen-verify-28-10"></a>

![画面33-2 qwinsta によるセッション状態と Win32_LogonSession の LogonType 別件数](../images/captures/VERIFY-33-10.png)

**画面33-2**　qwinsta によるセッション状態と Win32_LogonSession の LogonType 別件数

[画面33-2](#ch33-screen-verify-28-10)の上段の `qwinsta` では、対話型の `console` セッション（`ID 1`、`Active`）が 1つだけ表示されています。一方、下段の `Win32_LogonSession` の集計では、システム用の `LogonType 0`（1件）やサービス用の `LogonType 5`（2件）に加えて、対話型の `LogonType 2` が `6` 件存在しています。1つのデスクトップ セッション（`ID 1`）の背後でも、UAC による分割トークンや DWM（デスクトップ ウィンドウ マネージャー）・UMFD（ユーザーモード フォント ドライバー）などの補助セッションとして複数の LSA ログオン セッション（LUID）が作られるため、[2.3.2節](#ch33-sessions-and-tokens-80dfe0c)で説明したとおりセッション番号とログオン ID を混同しないでください。

<a id="ch33-local-logon" name="ch33-local-logon"></a>

### 2.4 ローカル アカウントでのログオン

パスワード型のローカル ログオンは、論理的には次の順に進みます。

1. 利用者がローカル コンピューターのアカウントを選びます。ユーザー名に付けた端末名（例：`端末名\ユーザー名`）によって、どのアカウント データベースで確かめるかが決まります[[16]](#ch33-ref-16)。
2. LogonUI と資格情報プロバイダーが資格情報を収集し、Winlogon が、その資格情報を信頼されたログオン経路を通じて LSA の認証処理へ渡します。
3. 認証パッケージ（MSV1_0）が SAM の該当アカウントを調べます[[14]](#ch33-ref-14)。SAM には一方向関数の値（NT ハッシュ）が保存されている[[16]](#ch33-ref-16)ので、入力したパスワードから同じ計算をして比べます。保存値を平文のパスワードに戻すのではなく、一方向のハッシュ値どうしを比べます。
4. アカウントの無効化や制約、必要なユーザー権利を評価します。認証に成功しても、ログオンが許可されなければ失敗します。[画面33-11a](#ch33-screen-verify-28-01-a)で扱う拒否はこの段階で起きます。
5. LSA がセッションとトークンを作成します。Winlogon 側の処理は成功結果を受け、プロファイルのロードやユーザー初期化を進めます。
6. シェルがそのユーザーの実行コンテキストで起動します。起動したアプリケーションは通常、その起動元プロセスのトークンに基づく権限で動きます。

このログオン自体に DC は不要です。端末がドメイン参加していても、ローカル アカウントを選んだだけでドメイン ユーザーへ変換されません。そのユーザーが後で共有へ接続すると、そのネットワーク接続は別の認証判断になります。サーバーは、渡されたドメイン名（ここではコンピューター名）が自分の信頼するドメインでなければ自分のアカウントとして処理するので、サーバーに同じ名前とパスワードのローカル アカウントがあれば通ることがあります[[16]](#ch33-ref-16)。保存資格情報や明示資格情報でアクセスできる場合もあります。いずれにしても、ローカル ログオンだけではドメインの TGT が発行された証拠になりません。

ローカル アカウントとドメイン アカウントで資格情報の検証先がどう分かれるかを[図33-7](#figure-33-interactive-logon-03)で比較します。

<a id="figure-33-interactive-logon-03" name="figure-33-interactive-logon-03"></a>

![図33-7 ローカル ログオンとドメイン ログオンの検証先](../images/33-interactive-logon-03.png)

**図33-7**　ローカル ログオンとドメイン ログオンの検証先

[図33-7](#figure-33-interactive-logon-03)で比べると、コンピューター名を指定したローカル アカウントでは、認証パッケージの MSV1_0 が端末自身の SAM と照合するため DC は関わりません。一方、ドメイン名を指定したドメイン アカウントでは、Kerberos が DC を探して AS 要求を送り、DC の KDC が検証して TGT を返します。いずれの場合でも、最終的にログオンを許可するかどうかを判断するのは端末側です。DC に到達できないときは、端末に保存された検証情報を使うキャッシュ ログオンの経路へ切り替わります（[2.6節](#ch33-cached-logon-and-sso)）。

さらに詳しく：[3.2 資格情報の保護と Windows Server 2025 での変化](#ch33-credential-protection)

実機で確かめる：[4.3 ローカル ログオンの主体とチケットの有無を確認する](#ch33-observe-local-logon)

<a id="ch33-online-domain-logon" name="ch33-online-domain-logon"></a>

### 2.5 DC に届く状態のドメイン ログオン

<a id="ch33-online-domain-logon-cb31f5c" name="ch33-online-domain-logon-cb31f5c"></a>

#### 2.5.1 コンピューターの認証とユーザーの認証

ドメイン参加端末は、コンピューター アカウントの資格情報を用いてドメインと通信します。利用者がサインインする前から、コンピューターの[グループポリシー](../GLOSSARY.md#term-group-policy)やドメイン サービスの利用が必要になるからです。コンピューターの[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)は Netlogon が維持します。NTLM で認証する場合、Netlogon はこのチャネルで利用者の資格情報の検証を DC に任せ、ドメインの SID とユーザー権利を受け取ります[[2]](#ch33-ref-2)。Kerberos で認証する場合、端末は利用者の AS 要求を KDC へ直接送ります。セキュアチャネルの状態は `nltest /sc_query:<ドメイン>` で確かめられます（DC に届かないときの結果は[画面33-8b](#ch33-screen-verify-28-05-b)にあります）。コンピューターのセキュアチャネルと、ユーザーの Kerberos 認証は相互に関係しますが別のコンテキストです。この2つの認証の違いを[図33-8](#figure-33-interactive-logon-10)に示します。

<a id="figure-33-interactive-logon-10" name="figure-33-interactive-logon-10"></a>

![図33-8 コンピューターとユーザーの2つの認証](../images/33-interactive-logon-10.png)

**図33-8**　コンピューターとユーザーの2つの認証

[図33-8](#figure-33-interactive-logon-10)のとおり、コンピューター自身の認証では端末がコンピューター アカウントの資格情報を使い、Netlogon が維持するセキュアチャネル経由で DC と通信します（1）。これとは別に、ユーザーの認証では利用者の資格情報による AS 要求を KDC が検証します（2）。コンテキストが別であるため、コンピューター パスワードの不整合でセキュアチャネルが壊れる障害と、ユーザー パスワードの誤りやロックアウトといった障害は切り分けて対処する必要があります。

この 2つの主体の資格情報は別々に保存され、独立して検証されます。そのため、壊れたコンピューター アカウントの共有秘密を直すにはセキュアチャネルやドメイン参加側の修復が必要であり、ユーザーのパスワード変更では復旧できません。反対に、ユーザーのアカウント ロックアウトやスマートカードの証明書マッピングの問題はユーザー側の対処が要り、コンピューターのドメイン参加を修復しても解消しません。障害調査では、認証がどちらの主体で失敗したかを先に分類してください。

<a id="ch33-online-domain-logon-2402667" name="ch33-online-domain-logon-2402667"></a>

#### 2.5.2 DC の発見とアカウントの検証

端末は DNS と DC ロケーターの情報を使い、対象ドメインの DC を選びます。サイト、到達性、キャッシュ、利用可能なサービスが選択に関係するので、同じ LAN にある DC が必ず選ばれるとは限りません。DC ロケーターは AD が DNS に登録した [SRV レコード](../GLOSSARY.md#term-srv)で DC を探す（[第5章](05-dns-ad.md#ch05-dc-locator)）ので、AD のゾーンを持たない DNS サーバー（インターネットの公開 DNS など）を指定すると、インターネットには接続できても DC が見つからず、ドメイン ログオンが遅延または失敗します。

Kerberos を使う通常のドメイン パスワード ログオンでは、端末がユーザーの秘密に基づく事前認証を含む AS 要求を送り、DC の KDC がユーザーを検証します。成功すると TGT とクライアントが利用するセッション鍵が返ります[[15]](#ch33-ref-15)。Windows はログオン用の認証・認可情報から、端末で使うトークンを構成します[[1]](#ch33-ref-1)[[2]](#ch33-ref-2)。利用者の SID やグループを運ぶ特権属性証明書（[PAC](../GLOSSARY.md#term-pac)）と、端末が実際に使うトークンは別の記録です。グループが期待どおりかを調べるときは、ログオンの種類と認証パッケージをイベントで特定し、ログオン後の `whoami /groups` と突き合わせます。PAC は KDC の署名付きでチケットの暗号化部分に入り、受け手側で検証されます（[第31章](31-kerberos.md#ch31-pac-and-authorization)）。

DC の認証成功が端末へ返ると、端末はローカルポリシーに基づくユーザー権利と特権を適用します。ファイルへのアクセス権は DC ではなく、リソース側の認可で判定されます。同じドメイン ユーザーでも、メンバーサーバー A と B でローカル グループ所属とユーザー権利が異なれば、起動後のトークンは異なります。[画面33-11a](#ch33-screen-verify-28-01-a)では、DC が TGT を発行した後に端末が拒否します。DC を探してからトークンを作るまでの流れを[図33-9](#figure-33-interactive-logon-11)に示します。

<a id="figure-33-interactive-logon-11" name="figure-33-interactive-logon-11"></a>

![図33-9 ドメイン ログオンで DC を探して検証する流れ](../images/33-interactive-logon-11.png)

**図33-9**　ドメイン ログオンで DC を探して検証する流れ

[図33-9](#figure-33-interactive-logon-11)の手順では、まず端末が DNS サーバーへ DC の所在を問い合わせ（1）、応答を受け取ります（2）。続いて見つかった DC の KDC へ AS 要求を送り（3）、検証に成功すると TGT とセッション鍵が返ります（4）。最後に端末がローカルのログオン権利と特権を適用してアクセストークンを作成します（グループ情報の出どころと展開は[2.3.3節](#ch33-sessions-and-tokens-b3fde0f)、[第34章 2.6節](34-security-principals.md#ch34-membership-expansion)）。

<a id="ch33-online-domain-logon-3fc0181" name="ch33-online-domain-logon-3fc0181"></a>

#### 2.5.3 パスワード失敗とドメインに届かない場合の分岐

キャッシュによる確認は DC が利用できないときに使われます[[14]](#ch33-ref-14)。DC に届いて DC がパスワードを誤りと判定した場合は、キャッシュの古い情報で通ることはありません。[画面33-8c](#ch33-screen-verify-28-05-c)と[画面33-8d](#ch33-screen-verify-28-05-d)がこの場合で、DC に再接続した後は、キャッシュで通っていた古いパスワードが拒否されます。キャッシュでサインインできるかどうかは、ネットワークの状態、アカウントの状態、ポリシー、資格情報の方式によって決まります。

複製遅延があると、選んだ DC が最新のパスワード変更をまだ知らないことがあります。ただし、書き込み可能な DC はパスワード変更をすぐ [PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)へ送ります。ほかの DC は、自分のデータベースで誤りと判定したパスワードを PDC に問い合わせ、PDC で正しければ認証を通します[[20]](#ch33-ref-20)。そのため、変更の直後に別の DC へ届いても通常は認証できます。`AvoidPdcOnWan` などの設定により PDC へ問い合わせない条件では、DC が手元の古い値で判定するので、変更の直後の認証は失敗します（[第30章](30-passwords-secrets.md#ch30-lockout-pdc)）。[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）が誤ったパスワードの認証を受けた場合は、要求がハブの書き込み可能な DC を経て PDC へ送られます（[第30章 2.7.7節](30-passwords-secrets.md#ch30-lockout-rodc)）。

[AD の複製](../GLOSSARY.md#term-ad-replication)は変更を全 DC へ同時には反映しないため（[第10章](10-replication-overview.md#ch10-replica-consistency)）、変更の直後には DC ごとに持つ状態に差が生じ得ます。認証エラーが出たときは、利用者の入力ミスと決める前に、利用した DC、パスワードの変更時刻、PDC エミュレーターの到達性、複製状態を突き合わせてください（[第14章](14-operations-masters.md#ch14-pdc-emulator-971d702)）。

さらに詳しく：[3.3 プロトコルとポート](#ch33-logon-transport)

実機で確かめる：[4.5 対話型ログオンの拒否とイベントを確認する](#ch33-observe-logon-authentication-authorization)、[4.2 オンラインとキャッシュ ログオンの記録を確認する](#ch33-observe-cached-logon-and-sso)、[4.6 ログオンの種類と失敗理由を確認する](#ch33-logon-diagnosis)

<a id="ch33-overview-4787bda" name="ch33-overview-4787bda"></a>
<a id="ch33-cached-logon-and-sso" name="ch33-cached-logon-and-sso"></a>

### 2.6 キャッシュ ログオンと SSO

ドメイン アカウントのログオンは DC に届くかどうかで確かめる場所が変わります。オンラインとオフラインの分岐を[図33-10](#figure-33-interactive-logon-02)に示します。

<a id="figure-33-interactive-logon-02" name="figure-33-interactive-logon-02"></a>

![図33-10 オンラインとオフライン](../images/33-interactive-logon-02.png)

**図33-10**　オンラインとオフライン

[図33-10](#figure-33-interactive-logon-02)の分岐では、端末はまず DC に到達できるかどうかで処理を分けます。DC に届く場合は DC へ認証を要求し、Kerberos であれば新しい TGT の発行を受けます。DC に届かない場合は、端末にキャッシュが残っていればローカルで照合してログオンを成立させますが、新しい TGT は得られません。どちらの経路でも最終的にトークンを作るのは端末です。分岐の条件はあくまで DC への到達性であり、DC がパスワードを拒否したときにキャッシュの確認へフォールバックするわけではありません（[2.5.3節](#ch33-online-domain-logon-3fc0181)）。キャッシュの保持件数はポリシーで制御されます（[2.6.1節](#ch33-cached-logon-and-sso-2a75336)）。オフライン経路では TGT を持たないため、ドメインでの確認が必要なネットワーク リソースには接続できません（[画面33-7c](#ch33-screen-verify-28-04-c)）。

<a id="ch33-cached-logon-and-sso-2a75336" name="ch33-cached-logon-and-sso-2a75336"></a>

#### 2.6.1 キャッシュにあるもの

ドメインにログオンするたびに、Windows は提示された資格情報を元にした情報をレジストリのセキュリティ ハイブ（`HKEY_LOCAL_MACHINE\SECURITY`）に保存し、DC に接続できないときは、この情報でログオンを確かめます[[2]](#ch33-ref-2)。保存されるのはパスワードの検証値で、ほかのコンピューターへの認証には使えず、ローカルでの確認にだけ使えます[[22]](#ch33-ref-22)。保持する件数は「Interactive logon: Number of previous logons to cache (in case domain controller is not available)」のポリシーで決まり、既定は 10件、0 でキャッシュしない、最大は 50 です[[4]](#ch33-ref-4)[[21]](#ch33-ref-21)。件数はグループポリシーで変えられるので、端末ごとにレジストリの `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon` の `CachedLogonsCount`（文字列型）を読んで確かめてください（実機の確認は[2.6.4節](#ch33-observe-cached-logons-count)）[[21]](#ch33-ref-21)。

キャッシュで確かめたログオンでは、DC に AS 要求を送っていないので、新しい TGT はありません。4624 のログオンの種類 11（CachedInteractive）の説明にも、資格情報を確かめるために DC には問い合わせていないとあります[[48]](#ch33-ref-48)。端末はローカル リソースを使うためのコンテキストを作ります。ネットワーク サービスを使えるかどうかは、既存チケット、再接続時の認証、到達性、サーバーの認可などに依存します。キャッシュで確かめたログオンのとき DC が利用できなければ、ドメインでの確認が必要なネットワークリソースにはアクセスできません[[21]](#ch33-ref-21)。なお、環境変数の `%LOGONSERVER%` にはオフライン時でも前回の DC 名が入ったままになることがあるため、オンラインかオフラインかは `%LOGONSERVER%` ではなく、`klist` の TGT の有無とイベント 4624 の `Logon Type`（`2` か `11` か）で見分けます。キャッシュ ログオン成功を「AD は正常」「ユーザーは今回オンライン認証済み」と報告してはいけません。DC には届いておらず、AD の状態もパスワードの現在の正しさも確かめていないからです。

DC でアカウントを無効化したりパスワードを変更したりしても、その変更が端末へ伝わるのは次に端末が DC へ到達できた時点です。ネットワークから切り離された端末は手元のキャッシュだけで検証を完結させるため、オフラインの間は、DC での変更が端末に反映されません。したがって、紛失した端末の保護は AD でのアカウント無効化に加えて、ディスク暗号化、端末管理、資格情報保護、物理的な制御を組み合わせて設計します。AD 側の無効化だけでオフライン端末のローカル データが消去されるわけではありません。

実機で確かめる：[4.2.1 オンラインのサインイン（1）](#ch33-screen-verify-28-04-a-section)

<a id="ch33-cached-logon-and-sso-dd20ea6" name="ch33-cached-logon-and-sso-dd20ea6"></a>

#### 2.6.2 パスワードを別の端末で変えた場合

利用者が別の端末でドメイン パスワードを変更しても、オフライン端末のキャッシュ検証情報は即時に更新されません。古いパスワードでその端末のキャッシュ ログオンが成功し、新パスワードで失敗する状況があり得ます。キャッシュの情報はドメインへのログオンが成功するたびに保存し直される[[2]](#ch33-ref-2)ので、更新されるのは、ネットワークへ戻って DC に届く状態でサインインに成功したときです。

DC に届かない間は、端末のキャッシュ（リセット前の情報）で確かめるので古いパスワードが通り、DC に届くと、DC が新しいパスワードで判定するので同じパスワードが拒否されます。古いパスワードが通るのは、端末のキャッシュが古いままだからです。この時間経過を[図33-11](#figure-33-interactive-logon-12)に示します。

<a id="figure-33-interactive-logon-12" name="figure-33-interactive-logon-12"></a>

![図33-11 オフラインで古いパスワードが通る理由](../images/33-interactive-logon-12.png)

**図33-11**　オフラインで古いパスワードが通る理由

[図33-11](#figure-33-interactive-logon-12)のとおり、ネットワークから切断された状態で DC 側のパスワードがリセットされても、その変更は端末へ届かないため、端末のキャッシュはリセット前のまま残ります。そのままオフラインでサインインすると、端末は DC に問い合わせずキャッシュと照合するため古いパスワードでサインインできてしまいます。その後、端末をネットワークへつなぎ直すと、DC が新しいパスワードを基準に検証するため、同じ古いパスワードは拒否されます（1・2）。端末のキャッシュが新しい内容へ更新されるのは、DC に到達できる状態でサインインに成功したときだけです。

VPN をサインイン前に確立できるかどうかで、ログオンの経路が変わります。Windows には、ローカルのコンピューターへサインインする前にネットワーク（VPN など）へ接続するための Pre-Logon Access Provider（PLAP）の仕組みがあります[[2]](#ch33-ref-2)。サインインの前に接続できれば、DC に届く状態でログオンできます。サインインの後にしか接続できなければ、ログオン自体はキャッシュによるもの（種類 11、TGT なし。[画面33-7c](#ch33-screen-verify-28-04-c)）になり、パスワードを変更した後なら古いパスワードでしか入れません。画面上で接続済みと表示されていても、DNS で DC を見つけられるか、KDC（88番）に届くかは別に確かめてください。

実機で確かめる：[4.2.2 DC でパスワードをリセット](#ch33-screen-verify-28-05-a-section)

<a id="ch33-cached-logon-and-sso-6349981" name="ch33-cached-logon-and-sso-6349981"></a>

#### 2.6.3 シングルサインオンの意味

オンラインログオンで得た資格情報コンテキストや TGT を使い、必要なサービスのチケットを後から取得するため、利用者は通常、各共有やアプリケーションで再びパスワードを入力しなくて構いません。SSO は認証を省略する機能ではありません。認証が裏側で行われ、サービス側の認可もその都度またはセッション確立時に行われます[[2]](#ch33-ref-2)。

別資格情報で起動したアプリケーション、非ドメイン サービス、ブラウザーのゾーン設定、HTTP の認証方式、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）の不足、Kerberos 委任の可否などにより、SSO が成立しないことがあります。これらはどれも、対話型ログオンが終わった後に、サービスごとに行う認証の段階の問題です。デスクトップが使えるのに共有だけが要求を拒否する場合は、共有先の認証（SPN やチケット。SPN は[第20章](20-service-publication-spn.md#ch20-spn-and-tickets)）と認可（アクセス制御リスト（ACL））を調べます。

さらに詳しく：[3.5 設定値・既定値・上限の一覧](#ch33-values-and-limits)

実機で確かめる：[4.2 オンラインとキャッシュ ログオンの記録を確認する](#ch33-observe-cached-logon-and-sso)

<a id="ch33-observe-cached-logons-count" name="ch33-observe-cached-logons-count"></a>

#### 2.6.4 キャッシュ ログオン件数のレジストリ設定の表示

キャッシュ ログオンの保持件数（`CachedLogonsCount`）と、ロック解除時に DC へのオンライン確認を必須にする設定（`ForceUnlockLogon`、[2.7.2節](#ch33-logon-state-transitions-4c6ce8a)）は、クライアントやメンバーサーバーの `Winlogon` レジストリ キーに格納されます。現在値を表示するコマンドは次のとおりです。

```powershell
Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon' |
    Select-Object CachedLogonsCount, ForceUnlockLogon |
    Format-List
```

<a id="ch33-screen-verify-28-11" name="ch33-screen-verify-28-11"></a>

![画面33-3 Winlogon キーの CachedLogonsCount（既定 10）および ForceUnlockLogon](../images/captures/VERIFY-33-11.png)

**画面33-3**　Winlogon キーの CachedLogonsCount（既定 10）および ForceUnlockLogon

[画面33-3](#ch33-screen-verify-28-11)では、`CachedLogonsCount` が既定の `10`、`ForceUnlockLogon`（「Interactive logon: Require Domain Controller authentication to unlock workstation」）が `0` になっています。これらをオン／オフしたときの動作の違いは次のとおりです。

| 設定と状態 | DC に届かない状態のサインイン／ロック解除 | 確認できる結果・イベント |
| --- | --- | --- |
| `CachedLogonsCount = "10"`（既定オン） | 直近 10名分の検証値でオフラインサインインが通る | 端末の Security ログに `4624`（`Logon Type: 11`）が記録される |
| `CachedLogonsCount = "0"`（キャッシュ無効） | DC に届かない状態ではサインインできない | サインイン画面でログオン サーバー不在のエラーになり、`4625`（`Status: 0xC000005E`）が記録される |
| `ForceUnlockLogon = 0`（既定オフ） | ロック解除時は端末のキャッシュでも解除できる | オフライン中でも画面ロックを解除できる |
| `ForceUnlockLogon = 1`（オンライン確認必須） | ロック解除時に DC とのオンライン確認を求める | DC に届かない状態や、DC 側で無効化・パスワード変更済みならロック解除が拒否される |

特権アカウントが使う管理端末や、オフラインでのサインインを一切認めないサーバーでは、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）で `CachedLogonsCount` を `0` に変更し、このレジストリ値に反映されているかを確認してください[[4]](#ch33-ref-4)[[21]](#ch33-ref-21)。本番から切り離した環境で動作の違いを試すときは、`secpol.msc` の「Interactive logon: Number of previous logons to cache」で一時的に `0` へ変更します（または `Set-ItemProperty` で `"0"` に設定して再起動します[[21]](#ch33-ref-21)）。これによりオフライン サインインが拒否されることを確かめ、確認後に既定の `10` へ戻してください。

<a id="ch33-logon-state-transitions" name="ch33-logon-state-transitions"></a>

### 2.7 ログオン後の状態の変化

<a id="ch33-logon-state-transitions-0e414ca" name="ch33-logon-state-transitions-0e414ca"></a>

#### 2.7.1 プロファイルとユーザー初期化

認証成功後、ユーザー プロファイルをロードし、ユーザーのレジストリハイブを利用可能にし、グループポリシーとログオン関連処理を進め、シェルを起動します。シェルを起動する前にユーザー プロファイルがレジストリに読み込まれ、利用者のプロセスが `HKEY_CURRENT_USER` を使えます[[47]](#ch33-ref-47)。認証自体が成功した後で、プロファイルの破損、プロファイル保存先への到達不能、スクリプト待ち、シェル設定によってデスクトップの表示が遅れることがあります[[1]](#ch33-ref-1)。

「ようこそ画面で長時間待つ」ときに、ログオンの 4624 がすでに記録されていれば（[4.6.1節](#ch33-logon-diagnosis-da096a1)）、待ち時間は KDC ではなく、認証の後の処理で生じています。プロファイルのロードとポリシー適用は、Winlogon と、User Profile Service やグループポリシー クライアントとの協調で進みます（グループポリシーの処理は[第42章](42-core-group-policy.md#ch42-processing-triggers)）。そのため、どちらで時間がかかっているかを、それぞれの記録で分けて確かめてください。

<a id="ch33-logon-state-transitions-4c6ce8a" name="ch33-logon-state-transitions-4c6ce8a"></a>

#### 2.7.2 ロックとロック解除

ロックはユーザー セッションを破棄するログオフではありません。プロセス、開いたファイル、既存ネットワーク セッションが残り、入力と表示が保護されます。トークンはログオンのときに作られ、その利用者のために動くプロセスはそのコピーを持ちます[[3]](#ch33-ref-3)。ロックを解除するときに資格情報が再確認されても、すでに動いているプロセスのトークンが新しいグループ所属で作り直される保証はありません。したがって、AD のグループ所属の変更を確実に反映したいときは、ロック解除ではなく、サインアウトしてサインインし直してください。

スクリーンセーバーや無操作ロックは、表示と入力を保護する状態であり、ログオン セッションは続いています。LSASS が保持する資格情報は、閉じられていないログオン セッションに結び付いている[[2]](#ch33-ref-2)ので、画面が暗くなったことだけで資格情報キャッシュやチケットが消えたとはいえません。そのため共有された管理端末では、ロックまでの時間を短くするだけでは、管理者の特権を持つセッションが端末に残る問題は解決しません。

<a id="ch33-logon-state-transitions-8b9bdc2" name="ch33-logon-state-transitions-8b9bdc2"></a>

#### 2.7.3 ログオフと切断

ログオフはユーザーのプロセスの終了とセッションの破棄へ向かいます。ログオン セッションは、それを指すトークンの参照がすべてなくなったときに消えます[[17]](#ch33-ref-17)。また、チケットはコンピューターごと、ログオン セッションごとに保持されます。そのため、1台からサインアウトしても、ほかのコンピューターのセッションが持つチケットは影響を受けません。

RDP の切断は接続だけを終了し、接続先のログオン セッションを残すことがあります。RDP（種類 10）のログオンでは、LSA のセッションが再利用できる資格情報を持ちます[[27]](#ch33-ref-27)。切断された管理者セッションにプロセスや資格情報が残るなら、端末を離れた管理者の権限もそこに残っています。リモート デスクトップ サービス（RDS）は既定で切断したセッションを無期限に保つので、ポリシー「Set time limit for disconnected sessions」で一定時間の後に終わらせます（コンソールのセッションには適用されません）[[28]](#ch33-ref-28)。

ロック、RDP の切断、ログオフのそれぞれでセッションに何が残るかを[図33-12](#figure-33-interactive-logon-04)で比較します。

<a id="figure-33-interactive-logon-04" name="figure-33-interactive-logon-04"></a>

![図33-12 ロック・切断とログオフで残るもの](../images/33-interactive-logon-04.png)

**図33-12**　ロック・切断とログオフで残るもの

[図33-12](#figure-33-interactive-logon-04)から分かるとおり、ロックと RDP の切断はどちらもログオン セッションを維持したまま画面操作を離れる操作です。そのため、ロックを解除しても動作中プロセスのトークンが作り直される保証はなく、切断された RDP セッションも RDS の既定では無期限に保持されます。これに対してログオフは利用者のプロセスを終了し、トークンへの最後の参照がなくなった時点でログオン セッションそのものを破棄します。ただし、別の端末にあるセッションとチケットは、この破棄の影響を受けません。

さらに詳しく：[3.4 Winlogon 自動再起動サインオン（ARSO）](#ch33-arso)

実機で確かめる：[4.6 ログオンの種類と失敗理由を確認する](#ch33-logon-diagnosis)

<a id="ch33-overview-e0252f2" name="ch33-overview-e0252f2"></a>
<a id="ch33-uac-elevation" name="ch33-uac-elevation"></a>

### 2.8 UAC と昇格

管理者が Admin Approval Mode でログオンすると、通常利用向けのフィルター済みトークンと管理用の昇格トークンが関連付けられます。通常のシェルは標準ユーザー相当のトークンを使い、管理作業では同意または資格情報入力を経て昇格したプロセスを起動します。ユーザー SID が変わらなくても、Administrators SID の扱い、特権、整合性レベルが異なります。既定では、Admin Approval Mode の管理者には同意の確認（consent prompt）、標準ユーザーには資格情報の確認（credential prompt）が出ます。どちらも既定で安全なデスクトップに表示されます。この安全なデスクトップは、サインイン画面と同じ Winlogon デスクトップです（[2.2.1節](#ch33-logon-components-491b3c3)）[[41]](#ch33-ref-41)。

管理者が使う2つのトークンと UAC による昇格の仕組みを[図33-13](#figure-33-interactive-logon-14)に示します。

<a id="figure-33-interactive-logon-14" name="figure-33-interactive-logon-14"></a>

![図33-13 UAC が分ける2つのトークン](../images/33-interactive-logon-14.png)

**図33-13**　UAC が分ける2つのトークン

[図33-13](#figure-33-interactive-logon-14)のように、昇格していない通常のプロセスが UAC の確認を経ると（1）、管理者権限を持つ昇格プロセスとして起動します（2）。通常のプロセスが使うフィルター済みトークンでは Administrators の SID が拒否専用（Deny-only）になり、整合性レベルは Medium、`IsInRole(Administrator)` は False になります。一方、昇格プロセスが使う昇格トークンでは Administrators の SID が有効になり、整合性レベルは High、`IsInRole(Administrator)` は True になります。どちらのトークンでもユーザー SID は同一で、異なるのは Administrators SID の扱い、保持する特権、整合性レベルの3点です。

昇格していないトークンでは、Administrators の SID が拒否専用（`Group used for deny only`）になります。この SID は拒否の[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）と照合するときだけに使われ、許可には使われません。整合性レベルは `Medium Mandatory Level`（`S-1-16-8192`）です（[第37章](37-access-tokens.md#ch37-uac)）。昇格トークンでは Administrators の SID が有効（`Enabled group`）になり、整合性レベルは `High Mandatory Level`（`S-1-16-12288`）になります。ユーザー名が同じでも、プロセスごとにトークンが違います。管理者には同意だけ、標準ユーザーには管理者の資格情報が求められるのは、UAC の既定の動作です[[5]](#ch33-ref-5)。

標準ユーザーが管理者資格情報を入力する場合は、その別アカウントのコンテキストで管理プロセスが起動します。元の標準ユーザーの全プロセスに管理者権限が追加されるわけではありません。`whoami` のユーザー名が同じでも、昇格していないウィンドウはフィルター済みトークンで動くため、ドメイン管理者であっても管理操作はできません。権限が不足するときは、対象プロセスが昇格済みかを先に確かめてください。

昇格プロンプトは既定で安全なデスクトップを使います。Windows Server 2019 以降では安全なデスクトップへのクリップボード貼り付けができないため、資格情報を貼り付けて入力する前提の操作手順はここでは成立しません[[5]](#ch33-ref-5)。UAC は、管理者と一般の利用者を分ける完全なセキュリティ境界の代わりにはなりません。管理者のアカウントでは、同意の確認に Yes と答えるだけで昇格トークンのプロセスが動く（[画面33-10a](#ch33-screen-verify-28-06-a)）からです。そのため、日常の操作は標準ユーザーで行い、特権を持つ管理用のアカウントを分けます。

さらに詳しく：[3.5 設定値・既定値・上限の一覧](#ch33-values-and-limits)

実機で確かめる：[4.4 UAC の確認画面と昇格したプロセスを確認する](#ch33-observe-uac-elevation)

<a id="ch33-observe-process-identity-whoami" name="ch33-observe-process-identity-whoami"></a>

#### 2.8.1 実行中プロセスのユーザー SID と所属グループの表示

現在実行中のプロセスに付いたアクセストークン内のユーザー SID と所属グループ一覧・属性（[2.3.3節](#ch33-sessions-and-tokens-b3fde0f)）は、`whoami /user /groups` で表示できます。

```powershell
whoami /user /groups | Select-Object -First 16
```

<a id="ch33-screen-verify-28-12" name="ch33-screen-verify-28-12"></a>

![画面33-4 クライアント端末における whoami /user /groups 出力](../images/captures/VERIFY-33-12.png)

**画面33-4**　クライアント端末における whoami /user /groups 出力

昇格したコンソールで実行した[画面33-4](#ch33-screen-verify-28-12)では、`USER INFORMATION` にドメイン ユーザーのアカウント名とドメイン SID ベースのユーザー SID が表示され、`GROUP INFORMATION` に `Everyone`（`S-1-1-0`）や `BUILTIN\Administrators`（`S-1-5-32-544`、`Enabled group`）が並んでいます。ここに表示されるのは AD の現在の属性を再検索した結果ではなく、このプロセスが保持しているアクセストークンの中身そのものです。グループを追加したのに権限が反映されないときは、まず対象コンソールで `whoami /groups` を実行し、追加したグループ SID がトークンに入っているかと、`Enabled group` になっているか（フィルター済みトークンで `Group used for deny only` になっていないか）を確認します。

<a id="ch33-observations" name="ch33-observations"></a>

### 2.9 状態の確認に使う値とコマンド

イベント 4624・4625、`whoami /groups`、`klist` に現れる値は、それぞれ認証の経路と失敗理由、実行中プロセスのトークン、現在のコンテキストで使えるチケットという異なる段階の状態を表します。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| 4624 の `Logon Type` 11 | DC に問い合わせず、端末に保存した検証情報で行ったログオン | [画面33-7d](#ch33-screen-verify-28-04-d) | [4.2.1節](#ch33-screen-verify-28-04-a-section)、[4.6.1節](#ch33-logon-diagnosis-da096a1) |
| 4625 の `Status` と `Sub Status` | ログオンに失敗した理由を絞り込むための値 | [画面33-12](#ch33-screen-verify-28-08-d) | [4.6.1節](#ch33-logon-diagnosis-da096a1)、[4.6節](#ch33-logon-diagnosis) |
| 現在のプロセスのグループ SID と属性 | AD の最新の所属ではなく、そのプロセスのトークンに含まれる情報 | `whoami /groups` | [2.8.1節](#ch33-observe-process-identity-whoami)、[4.6.2節](#ch33-logon-diagnosis-6aee0c9) |
| チケットの宛先と有効期間 | 実行したコンテキストで使えるチケット。表示だけでは今回のログオンで得たかどうかは分からない | `klist` | [4.3節](#ch33-observe-local-logon)、[4.6.2節](#ch33-logon-diagnosis-6aee0c9) |

<a id="ch33-details" name="ch33-details"></a>

## 3. 詳細：公開鍵ログオン・資格情報保護・ARSO とパラメータ

<a id="ch33-smart-card-logon" name="ch33-smart-card-logon"></a>

### 3.1 スマートカードと公開鍵

前提：[2.2 ログオンに関わる構成要素](#ch33-logon-components)、[2.5 DC に届く状態のドメイン ログオン](#ch33-online-domain-logon)

スマートカードはユーザーの秘密鍵と証明書を扱います。PIN を入力するとカードまたは鍵プロバイダーが秘密鍵操作を許可し、クライアントは公開鍵事前認証 [PKINIT](../GLOSSARY.md#term-pkinit)（Kerberos の初期認証である AS 交換を公開鍵で行う拡張。[第31章](31-kerberos.md#ch31-pkinit-fast-and-claims)）のデータを KDC へ送ります。DC は証明書の信頼、用途、アカウントへの対応付けなどを検証します。この方式は「証明書を持っている」と「対応する秘密鍵を使用できる」を分けて証明するもので、秘密鍵をネットワークへ送ることはありません。PIN が正しいかは端末が確かめ、利用者の認証は DC がカードの資格情報で行います[[1]](#ch33-ref-1)[[2]](#ch33-ref-2)。

失敗する場所は層ごとに違います。カードと PIN は端末の中で確かめられ、証明書の信頼と失効の確認、アカウントへの対応付けは DC が行い、DC の証明書（KDC 証明書）はクライアントが確かめます[[23]](#ch33-ref-23)。失効の確認はクライアントと DC の両方で成功する必要があり、[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）を取得できない、CRL が無効、状態が不明な場合も失敗として扱われ、DC はログオンを拒否します[[23]](#ch33-ref-23)。このため、端末で正しい PIN が通った場合でも、DC の証明書検証や失効確認の段階で失敗し得ます。証明書を使うスマートカード固有の失効確認障害は、証明書を使わないパスワード ログオンでは再現しません。証明書の有効期間の確認と、Kerberos の時刻差の確認は別の検査です。確認が行われる場所と順序を[図33-14](#figure-33-interactive-logon-13)に示します。

<a id="figure-33-interactive-logon-13" name="figure-33-interactive-logon-13"></a>

![図33-14 スマートカード ログオンで確かめる場所](../images/33-interactive-logon-13.png)

**図33-14**　スマートカード ログオンで確かめる場所

[図33-14](#figure-33-interactive-logon-13)では、PKINIT を用いたログオンで端末と DC の双方にまたがる3つの検証が順に行われます。まず PIN を端末の中で確かめた後、端末が PKINIT のデータを送ると（1）、DC が証明書の信頼、用途、失効、アカウントへの対応付けを検証します。さらに AS 応答を受け取った端末側でも KDC 証明書を確かめます（2）。検証の場所ごとに失敗の原因が異なるうえ、失効の確認はクライアントと DC の両方で成功する必要があります。

2025年2月11日以降の更新を適用した DC は既定で Full Enforcement で動き、証明書を AD アカウントへ強く対応付けられなければ認証を拒否します。2025年9月9日以降の更新では、`StrongCertificateBindingEnforcement` で互換モードに戻す設定もサポートされません[[24]](#ch33-ref-24)。強い対応付けの要件や既存の証明書を発行し直す手順は、段階的な強制スケジュールに沿って定められています（[第58章 3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline)）。

Windows Hello for Business の鍵信頼（key trust）、証明書信頼（certificate trust）、[クラウド Kerberos 信頼](../GLOSSARY.md#term-cloud-kerberos-trust)（cloud Kerberos trust）では、PKINIT の応答鍵を届ける方式が異なります。Windows Server 2025 の KDC は、RFC 4556 の Public Key Encryption による鍵配送には対応しません（第31章 3.7節）[[9]](#ch33-ref-9)[[10]](#ch33-ref-10)[[11]](#ch33-ref-11)。サーバー OS 上の対話型ログオンでは、クライアント向けのすべての Hello の機能が同じ条件で使えるわけではないので、適用する OS、展開の方式、信頼の方式を確かめてから導入します。KDC 証明書の信頼チェーン、有効期限、失効、用途、ドメイン名は、クライアントが AS 応答を信用するために別に確かめられます[[9]](#ch33-ref-9)。

<a id="ch33-credential-protection" name="ch33-credential-protection"></a>

### 3.2 資格情報の保護と Windows Server 2025 での変化

前提：[2.2.3 LSA、LSASS、認証パッケージ](#ch33-logon-components-16b424e)、[2.3 資格情報、ログオン セッション、トークン](#ch33-sessions-and-tokens)

Credential Guard は仮想化ベースのセキュリティ（VBS。ハイパーバイザーで OS から隔離した環境）により一部のドメイン資格情報を通常の OS 環境から分離します。NTLM ハッシュや Kerberos TGT などを保護し、LSASS のメモリーを読める攻撃だけでそれらを直接得るリスクを減らします。認可済みのプロセスを悪用して操作させる攻撃は防げず、DC の AD データベースと SAM のローカル アカウントも保護の対象外です[[6]](#ch33-ref-6)。

Credential Guard は、Windows Server 2025 では、要件を満たし、明示的に無効化されていないドメイン参加の非 DC で、既定で有効になります。DC は既定の有効化の対象外です。DC で有効にしても追加の保護はなく、アプリケーションの互換性の問題を起こしうるので、有効にすることは推奨されていません。明示的に設定した値は既定の有効化より優先されます（更新の前に明示的に無効にしてあった端末は、更新後も無効のままです）。有効にするには、ハードウェア、ソフトウェア、ライセンスの条件も満たす必要があります。Windows 11 では 22H2 以降の既定有効化がありますが、エディションなどの条件を別途満たす必要があります[[6]](#ch33-ref-6)。

LSA 保護（`RunAsPPL`）は、Credential Guard とは別の機能です。LSASS を保護されたプロセスとして起動し、信頼されないコードの LSA への注入と、プロセスのメモリーのダンプを防ぎます（LSA に読み込むプラグインには Microsoft の署名が必要です）。Credential Guard と補い合う関係にあります。Windows 11 22H2 以降のクライアントのうち、新規インストール（アップグレードでない）で、企業参加（AD・Entra・ハイブリッド）し、ハイパーバイザー保護コード整合性（HVCI）に対応する端末では既定で有効になります。保護されたプロセスとして起動すると、System ログに WinInit のイベント 12 が記録されます[[26]](#ch33-ref-26)。

Credential Guard と LSA 保護のそれぞれの守備範囲を[図33-15](#figure-33-interactive-logon-15)で比較します。

<a id="figure-33-interactive-logon-15" name="figure-33-interactive-logon-15"></a>

![図33-15 Credential Guard と LSA 保護が守るもの](../images/33-interactive-logon-15.png)

**図33-15**　Credential Guard と LSA 保護が守るもの

[図33-15](#figure-33-interactive-logon-15)に示すとおり、Credential Guard と LSA 保護は役割が異なる別個の機能であり、互いに補い合います。Credential Guard は VBS によって NTLM ハッシュや Kerberos TGT などを通常の OS 環境から分離し、LSASS のメモリーを読み取る攻撃だけではそれらを直接奪われにくくします。ただし、認可済みのプロセスを悪用して操作させる攻撃や DC の AD データベース、SAM のローカル アカウントは保護対象外です。一方の LSA 保護は、LSASS 自体を保護されたプロセスとして起動することで、信頼されないコードの注入やメモリーのダンプを防ぎます。なお、Windows Server 2025 では要件を満たす環境で Credential Guard が既定で有効になります。

実機での稼働状態は、次の 3 か所の値を組み合わせて確かめます[[25]](#ch33-ref-25)[[26]](#ch33-ref-26)。

- `Win32_DeviceGuard` の `SecurityServicesRunning`：`1` で Credential Guard が実行中、`0` で未実行
- レジストリの `LsaCfgFlags` と `RunAsPPL`
- System ログの WinInit イベント：`13` が Credential Guard 起動、`12` が LSASS の保護プロセス起動

Credential Guard を有効にすると、Kerberos の DES、制約のない委任、TGT の取り出し、NTLMv1 を必要とするアプリケーションは動かなくなります。Digest、資格情報の委任、Microsoft Challenge Handshake Authentication Protocol version 2（MS-CHAPv2）、Credential Security Support Provider（CredSSP）を必要とするアプリケーションは、資格情報の入力を求めたうえで、その資格情報を危険にさらします。ファイル共有やリモート デスクトップのように Kerberos に頼るサービスは影響を受けません[[6]](#ch33-ref-6)。障害を見て単純に無効化する前に、アプリケーションが要求する資格情報機能を明確にし、制約付き委任、適切なサービス アカウント、現行の認証方式へ移せるかを検討してください。

Windows Server 2025 で、ログオンと認証に関わる既定が変わった項目は次のとおりです。

| 項目 | 変更 | 詳しい説明 |
| --- | --- | --- |
| NTLMv1、DES | 削除。NTLMv2 は非推奨だが動作する[[7]](#ch33-ref-7) | [第32章 2.6節](32-ntlm-authentication.md#ch32-lm-levels)、[第31章 2.13.2節](31-kerberos.md#ch31-encryption-selection-3339898) |
| Kerberos の RC4 | DC は RC4 の TGT を発行しない（サービスチケットには RC4 が残る場合がある）。サービスチケットの既定は 2026年の更新で段階的に変わる | [第31章 2.13節](31-kerberos.md#ch31-encryption-basics) |
| NTLM の署名 | 2026年11月10日以降の更新（KB5135557）からクライアントが署名を既定で提示し、2027年5月からサーバーが既定で必須にする予定[[36]](#ch33-ref-36) | [第32章 3.2節](32-ntlm-authentication.md#ch32-session-security) |
| SAM リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）のパスワード変更 | DC では、`SamrUnicodeChangePasswordUser4` より前のメソッドを、リモートからの呼び出しで既定で拒否[[35]](#ch33-ref-35) | [第30章 2.4.5節](30-passwords-secrets.md#ch30-change-reset-samr) |
| スマートカード必須のアカウントの秘密 | 2016 以降の[ドメイン機能レベル](../GLOSSARY.md#term-dfl)では、設定によりパスワード由来の秘密を期限に従って更新できる（証明書の期限や失効には影響しない） | [第30章 3.5.4節](30-passwords-secrets.md#ch30-nonhuman-smartcard)、[第23章](23-functional-levels.md#ch23-feature-requirements-30277cc) |
| PKINIT | 暗号の柔軟性が加わり、選べるアルゴリズムが増えた[[35]](#ch33-ref-35)。RFC 4556 の Public Key Encryption による鍵配送には対応せず、KDC は `KRB_ERROR_GENERIC` を返す[[11]](#ch33-ref-11) | [第31章 3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims) |

NTLM を減らす作業の対象は、ネットワークを通した認証です。ネットワーク認証の NTLM 依存を検出して減らす作業と Local KDC は、[2.4節](#ch33-local-logon)の MSV1_0 によるローカル SAM への対話型ログオンには及びません[[33]](#ch33-ref-33)。

ログオン元を認証ポリシーで制限したユーザーのネットワーク NTLM は対話型ログオンとは別の制御を受けるため、対話型ログオンが成功してもネットワーク NTLM が許可されたことにはなりません。次の主要なバージョンの Windows でネットワークの NTLM を既定で無効にする計画があり、SMB クライアントでは NTLM の接続を拒否する設定もあります（[第32章 3.6節](32-ntlm-authentication.md#ch32-reduction-plan)）[[32]](#ch33-ref-32)[[34]](#ch33-ref-34)。

<a id="ch33-observe-credential-protection" name="ch33-observe-credential-protection"></a>

<a id="ch33-screen-verify-28-07-a-section" name="ch33-screen-verify-28-07-a-section"></a>

#### 3.2.1 メンバーサーバーと DC の Credential Guard の表示

Windows Server 2025 のメンバーサーバーと DC では、`Win32_DeviceGuard`、WinInit のイベント `12`・`13`、`Lsa` レジストリ値、および `msinfo32` の出力に、Credential Guard が有効なサーバーと対象外の DC の違いが表れます。イベントビューアー（`eventvwr.msc`）では `Windows Logs` → `System`（Windows ログ → システム）を開き、ソース `Microsoft-Windows-Wininit`、イベント ID `12, 13` で絞り込みます。

| Credential Guard の状態 | `Win32_DeviceGuard`（`SecurityServicesRunning`） | System ログ（WinInit） | 保護と影響 |
| --- | --- | --- | --- |
| オン（ドメイン参加の非 DC のメンバーサーバー） | `{1}`（`VirtualizationBasedSecurityStatus = 2`） | イベント `13`（Credential Guard 起動）が記録される | NTLM ハッシュ・TGT を VBS に隔離。NTLMv1・DES・制約なし委任は使用不可 |
| オフ（DC、または明示的に無効化） | `{0}`（または空） | イベント `13` は記録されない | VBS による隔離なし（DC は仕様上対象外） |

```powershell
Get-CimInstance -Namespace root\Microsoft\Windows\DeviceGuard -ClassName Win32_DeviceGuard |
    Select-Object SecurityServicesConfigured, SecurityServicesRunning, VirtualizationBasedSecurityStatus

Get-WinEvent -FilterHashtable @{
    LogName      = 'System'
    ProviderName = 'Microsoft-Windows-Wininit'
    Id           = 12, 13
} -MaxEvents 5 -ErrorAction SilentlyContinue |
    Select-Object TimeCreated, Id, Message

Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -ErrorAction SilentlyContinue |
    Select-Object LsaCfgFlags, RunAsPPL | Format-List

msinfo32
```

<a id="ch33-screen-verify-28-07-a" name="ch33-screen-verify-28-07-a"></a>

![画面33-5a メンバーサーバーの Credential Guard の状態](../images/captures/VERIFY-33-07-a.png)

**画面33-5a**　メンバーサーバーの Credential Guard の状態

<a id="ch33-screen-verify-28-07-b" name="ch33-screen-verify-28-07-b"></a>

![画面33-5b ドメインコントローラーの Credential Guard の状態](../images/captures/VERIFY-33-07-b.png)

**画面33-5b**　ドメインコントローラーの Credential Guard の状態

<a id="ch33-screen-verify-28-07-c" name="ch33-screen-verify-28-07-c"></a>

![画面33-5c メンバーサーバーの msinfo32](../images/captures/VERIFY-33-07-c.png)

**画面33-5c**　メンバーサーバーの msinfo32

<a id="ch33-screen-verify-28-07-d" name="ch33-screen-verify-28-07-d"></a>

![画面33-5d ドメインコントローラーの msinfo32](../images/captures/VERIFY-33-07-d.png)

**画面33-5d**　ドメインコントローラーの msinfo32

メンバーサーバーとドメインコントローラー（どちらも Windows Server 2025）で確認すると、[画面33-5a](#ch33-screen-verify-28-07-a)と[画面33-5b](#ch33-screen-verify-28-07-b)のようになります。メンバーサーバーは `SecurityServicesRunning` が `1`（Credential Guard 実行中、`VirtualizationBasedSecurityStatus` は `2`）で、System ログに WinInit のイベント `13`（`Credential Guard was started and will protect LSA credentials.`）が記録されています。一方、ドメインコントローラーは `SecurityServicesRunning` が `0`（未実行、`VirtualizationBasedSecurityStatus` は `0`）で、イベント `13` もありません。どちらもレジストリの `LsaCfgFlags` は空欄（未設定）です。そのため、メンバーサーバーで動いているのはドメイン参加の非 DC サーバーに対する Windows Server 2025 の既定の有効化によるものであり、ドメインコントローラーは仕様どおり既定の有効化の対象外になっていることが分かります[[6]](#ch33-ref-6)[[25]](#ch33-ref-25)。また両サーバーとも `RunAsPPL` が未設定でイベント `12` がないため、LSA 保護は稼働していません。[画面33-5c](#ch33-screen-verify-28-07-c)と[画面33-5d](#ch33-screen-verify-28-07-d)の `msinfo32` 最下部でも、メンバーサーバーは `Virtualization-based security Services Running` が `Credential Guard`、ドメインコントローラーは `Virtualization-based security` が `Not enabled` と表示されています。

<a id="ch33-observe-credguard-ppl" name="ch33-observe-credguard-ppl"></a>

#### 3.2.2 Windows 11 クライアントの Credential Guard と LSA 保護の表示

ドメイン参加の Windows 11 クライアントでは、Credential Guard に加えて LSA 保護（`RunAsPPL`）も稼働している状態を `Win32_DeviceGuard`、`Lsa` レジストリ、および WinInit イベント `12`・`13` で確認できます（Windows Server 2025 との対比は[3.2.1節](#ch33-observe-credential-protection)）。イベントビューアー（`eventvwr.msc`）の `Windows Logs` → `System`（Windows ログ → システム）でイベント ID `12, 13` を絞り込んでも同じ起動記録を確認できます。

```powershell
Get-CimInstance -Namespace root\Microsoft\Windows\DeviceGuard -ClassName Win32_DeviceGuard |
    Select-Object SecurityServicesConfigured, SecurityServicesRunning, VirtualizationBasedSecurityStatus |
    Format-List

$lsa = Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -ErrorAction SilentlyContinue
[pscustomobject]@{ LsaCfgFlags = $lsa.LsaCfgFlags; RunAsPPL = $lsa.RunAsPPL } | Format-List

Get-WinEvent -FilterHashtable @{
    LogName      = 'System'
    ProviderName = 'Microsoft-Windows-Wininit'
    Id           = 12, 13
} -MaxEvents 4 -ErrorAction SilentlyContinue |
    Select-Object TimeCreated, Id, @{ n = 'Summary'; e = { ($_.Message -split "`r?`n")[0] } } |
    Format-Table -AutoSize
```

<a id="ch33-screen-verify-28-09" name="ch33-screen-verify-28-09"></a>

![画面33-6a Windows 11 クライアントでの Win32_DeviceGuard・RunAsPPL と Wininit イベント 12・13](../images/captures/VERIFY-33-09.png)

**画面33-6a**　Windows 11 クライアントでの Win32_DeviceGuard・RunAsPPL と Wininit イベント 12・13

<a id="ch33-screen-verify-28-09-ev" name="ch33-screen-verify-28-09-ev"></a>

![画面33-6b イベントビューアーのイベントのプロパティ（全般タブ）で確認した System ログの Wininit イベント 12](../images/captures/VERIFY-33-09-ev.png)

**画面33-6b**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した System ログの Wininit イベント 12

イベントビューアーの `Windows Logs` → `System` で **［現在のログをフィルター］**（`Filter Current Log...`）→ **［XML］** タブ → **［手動でクエリを編集する］**（または `Get-WinEvent -LogName 'System' -FilterXPath`）に次の XPath 1.0 式を指定すると、Wininit イベント `12`・`13` を絞り込めます。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[Provider[@Name='Microsoft-Windows-Wininit'] and (EventID=12 or EventID=13)]]
```

[画面33-6a](#ch33-screen-verify-28-09)では、`VirtualizationBasedSecurityStatus : 2`（稼働中）、`SecurityServicesRunning : {1}`（Credential Guard 稼働中）、`RunAsPPL : 2`（UEFI ロックなしの LSA 保護有効）が確認できます。System ログにも起動ごとの Wininit イベント `12`（`LSASS.exe was started as a protected process with level: 4.`、イベントビューアーの **［イベントのプロパティ］** は[画面33-6b](#ch33-screen-verify-28-09-ev)）とイベント `13`（`Credential Guard was started and will protect LSA credentials.`）の両方が記録されています。3.2.1節の Windows Server 2025（`RunAsPPL` 未設定）と異なり、要件を満たす新規インストールの Windows 11 企業参加端末では LSA 保護も既定で有効になることが確認できます[[26]](#ch33-ref-26)。

<a id="ch33-logon-transport" name="ch33-logon-transport"></a>

### 3.3 プロトコルとポート

前提：[2.5 DC に届く状態のドメイン ログオン](#ch33-online-domain-logon)

対話型ログオンは、名前解決からチケット取得、リソースアクセスまで複数の通信を積み重ねて成立します。代表的な通信とログオンとの関係を整理すると次のようになります。

| 通信／機構 | 主なポートまたは境界 | ログオンとの関係 |
|---|---|---|
| ローカル資格情報収集、LSA 呼出し | 端末内部 | 端末内で完結し、ポートの開放や遮断の影響を受けない |
| DNS | UDP／TCP 53 | ドメイン、DC、KDC の名前解決 |
| Kerberos AS／TGS | UDP／TCP 88 | ユーザー・コンピューターのチケット取得 |
| Kerberos パスワード変更 | UDP／TCP 464 | 通常のチケット取得と別のサービス |
| DC Locator の関連通信 | LDAP／CLDAP など | DC 検出・関連するドメイン処理 |
| SMB／RPC | SMB は TCP 445、RPC は TCP 135（[エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)）と動的ポート（既定 49152–65535）[[31]](#ch33-ref-31)。RPC は[第8章](08-rpc.md#ch08-firewall-ports)で扱う | ポリシー、セキュアチャネルなどの周辺処理 |
| [LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS） | TCP 636、または389の [STARTTLS](../GLOSSARY.md#term-starttls) | ディレクトリ関連操作。ログオンとは別の通信 |
| RDP | 通常 TCP／UDP 3389 | 対話型セッションへの到達。KDC の通信とは別 |

ドメイン参加、ポリシー、証明書失効確認、RDP ゲートウェイなど、利用する構成によって、表の通信のほかにも必要な通信が増えます。NTLM には専用の固定ポートがありません。NTLM の認証のやり取りは SMB、HTTP、LDAP、RPC などのプロトコルの中で運ばれるので、通信を調べるときはそれらのプロトコルの通信を確認してください。DC の RPC で使うポートは、動的範囲から固定できます（[第8章 2.7.3節](08-rpc.md#ch08-firewall-ports-b3bda5f)）。

<a id="ch33-arso" name="ch33-arso"></a>

### 3.4 Winlogon 自動再起動サインオン（ARSO）

前提：[2.2.1 Winlogon と SAS](#ch33-logon-components-491b3c3)、[2.7.2 ロックとロック解除](#ch33-logon-state-transitions-4c6ce8a)

Winlogon 自動再起動サインオン（Automatic Restart Sign-On、ARSO）は、更新プログラム適用後の再起動のときに、直前に対話型でサインインしていた利用者の資格情報を一時的にディスクへ暗号化保存し、再起動後に自動ログオンさせたうえで即座に画面をロックした状態にする仕組みです[[37]](#ch33-ref-37)。画面をロックしたままバックグラウンドの初期化やアプリの復元を済ませられるのが利点です。Windows Server の各エディションでは機能自体が無効です[[37]](#ch33-ref-37)。管理対象のクライアント端末ではトラステッド プラットフォーム モジュール（TPM）2.0・Secure Boot・BitLocker が前提です。AD または [Microsoft Entra ID](../GLOSSARY.md#term-entra-id) に参加した端末では、動作するのは **Windows Update が開始した再起動**や、`shutdown /g`、`SHUTDOWN_ARSO`／`EWX_ARSO` フラグを指定した API による再起動のときに限られ、利用者が行う通常の再起動やシャットダウンでは資格情報を保存しません[[37]](#ch33-ref-37)。公式資料[[37]](#ch33-ref-37)では管理対象端末を Microsoft Entra ID 参加端末に限るとする記述と、AD または Microsoft Entra 参加端末およびドメイン アカウントを対象とする記述が併存しているため、AD 単独参加環境では実機の `Microsoft-Windows-LSA/Operational` イベント `320`〜`322` で動作を確認してください。

ドメイン アカウントに対して保存される資格情報には、パスワードのハッシュ、資格情報のキー、Kerberos の TGT（ハイブリッド参加端末では Primary Refresh Token も含む）があり、保護の条件は 2つのグループポリシー設定で決まります[[37]](#ch33-ref-37)。

- 「Sign-in and lock last interactive user automatically after a restart」（`DisableAutomaticRestartSignOn`）：クライアント OS では未構成のとき既定で有効になります。
- 「Configure the mode of automatically signing in and locking last interactive user after a restart or cold boot」（`AutomaticRestartSignOnConfig`）：既定では **BitLocker が有効で、かつ保護が一時停止していないときだけ**資格情報を保存して自動サインオンを行います。

自動サインオンが実行されると、Data Protection API（DPAPI）で保護された利用者のデータもメモリー上で復号可能な状態になるため、物理的な盗難リスクが高い持ち出し端末などでは無効化も検討してください。動作の成否は `Microsoft-Windows-LSA/Operational` ログのイベント `320`、`321`、`322` で確認できます[[37]](#ch33-ref-37)。

<a id="ch33-values-and-limits" name="ch33-values-and-limits"></a>

### 3.5 設定値・既定値・上限の一覧

この章で述べた対話型ログオンに関する主な設定値、既定値、識別子を一覧にします。

| 項目 | 値・既定 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| キャッシュ ログオンの保持件数（`CachedLogonsCount`） | 既定 `10` 件、範囲 `0`〜`50`（`0` はキャッシュしない） | [2.6.1節](#ch33-cached-logon-and-sso-2a75336) | [2.6.4節](#ch33-observe-cached-logons-count) |
| LocalSystem のログオン ID（LUID） | `0x3e7` | [2.3.2節](#ch33-sessions-and-tokens-80dfe0c) | [2.3.4節](#ch33-observe-qwinsta-logontypes) |
| UAC フィルター済みトークンの整合性レベル | Medium（`S-1-16-8192`、`BUILTIN\Administrators` は拒否専用） | [2.8節](#ch33-uac-elevation) | [4.4節](#ch33-observe-uac-elevation)、[2.8.1節](#ch33-observe-process-identity-whoami) |
| UAC 昇格トークンの整合性レベル | High（`S-1-16-12288`、`BUILTIN\Administrators` が有効） | [2.8節](#ch33-uac-elevation) | [4.4節](#ch33-observe-uac-elevation)、[2.8.1節](#ch33-observe-process-identity-whoami) |
| 「Allow log on locally」の既定 | ワークステーションとメンバーサーバーは Administrators、Backup Operators、Users。DC は Account Operators、Administrators、Backup Operators、Enterprise Domain Controllers、Print Operators、Server Operators（Users を含まない） | [2.1節](#ch33-logon-authentication-authorization) | [4.5.1節](#ch33-screen-verify-28-01-a-section) |
| イベント 4624 / 4625 の主な `Logon Type` | `2`（Interactive）、`3`（Network）、`4`（Batch）、`5`（Service）、`7`（Unlock）、`9`（NewCredentials）、`10`（RemoteInteractive）、`11`（CachedInteractive） | [2.3.2節](#ch33-sessions-and-tokens-80dfe0c) | [4.2節](#ch33-observe-cached-logon-and-sso)、[4.6.1節](#ch33-logon-diagnosis-da096a1) |
| イベント 4625 の主な失敗コード | `0xC000006A`（パスワード誤り）、`0xC000015B`（要求したログオン種類の権利なし）、`0xC000005E`（ログオン サーバーなし） | [2.1節](#ch33-logon-authentication-authorization) | [4.5.1節](#ch33-screen-verify-28-01-a-section)、[4.6.1節](#ch33-logon-diagnosis-da096a1) |
| Credential Guard の既定（Windows Server 2025） | 要件を満たすドメイン参加の非 DC で既定有効（DC は対象外。起動イベントは WinInit `13`） | [3.2節](#ch33-credential-protection) | [3.2.1節](#ch33-observe-credential-protection)、[3.2.2節](#ch33-observe-credguard-ppl) |
| LSA 保護（`RunAsPPL`）の起動記録 | System ログの WinInit イベント `12` | [3.2節](#ch33-credential-protection) | [3.2.2節](#ch33-observe-credguard-ppl) |
| RPC のエンドポイント マッパーと動的ポート | TCP `135` および動的ポート（既定 `49152`〜`65535`） | [3.3節](#ch33-logon-transport) | — |
| ARSO（自動再起動サインオン）の動作条件 | クライアント OS で TPM 2.0・Secure Boot・BitLocker（有効かつ非中断）を満たす Windows Update 再起動や `shutdown /g` など（Server OS は無効）。`HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` の `DisableAutomaticRestartSignOn`（`0` 有効／`1` 無効）、`AutomaticRestartSignOnConfig`（`0` BitLocker 有効時／`1` 常時）。記録は LSA Operational の `320`〜`322` | [3.4節](#ch33-arso) | — |

出典は、各行の説明の節に示した参照番号のとおりです。

<a id="ch33-hands-on" name="ch33-hands-on"></a>

## 4. 実機で確かめる：対話型ログオン・キャッシュ・UAC の動作と設定による違い

<a id="ch33-ho-tools" name="ch33-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

この部の確認では、クライアントまたはメンバーサーバー上の `whoami`、`klist`、`nltest`、`auditpol`、`Get-WinEvent`、ローカル セキュリティ ポリシー（`secpol.msc`）、タスク マネージャー、および DC 上の `Set-ADAccountPassword` と Security ログの照会を使います。Security ログや `auditpol` の読み取り、ユーザー権利の変更にはローカルまたはドメインの管理者権限が必要です。

日本語版 OS で `auditpol` を実行するときは、`auditpol /get /category:* /r` または `auditpol /list /subcategory:* /v` で確認できる GUID を指定してください。

複数の機能にまたがる症状は、層ごとに切り分けて調べてください（[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)）。状態を変える操作の影響と戻し方は次のとおりです。

| 操作 | 変わること | 戻し方と確認 |
| --- | --- | --- |
| 試験ユーザーのパスワード リセットと端末のネットワーク一時切断（[4.2節](#ch33-observe-cached-logon-and-sso)） | DC 上のパスワードが変わり、切断中の試験端末からネットワークへ到達できなくなる | 試験用ユーザーだけを使い、確認後にネットワーク アダプターを再接続して新しいパスワードでサインインできることを確かめる。試験用ユーザーは [4.5.1節](#ch33-screen-verify-28-01-a-section)の末尾で削除する（4.2 節だけで終える場合は、[4.2.2節](#ch33-screen-verify-28-05-a-section)の末尾で削除する） |
| 「Deny log on locally」への試験ユーザー追加（[4.5.1節](#ch33-screen-verify-28-01-a-section)） | 対象ユーザーがその端末に対話型サインインできなくなる（広く適用すると管理者も締め出される） | 別の管理者セッションを維持したまま試験用ユーザー 1名だけを対象にし、確認後に `secpol.msc` で当該ユーザーを削除する |

第4部で作成・使用する試験用オブジェクトは次のとおりです。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `test-cache01` | 試験用ドメイン ユーザー | [4.2.1節](#ch33-screen-verify-28-04-a-section)のオンライン／オフライン比較、[4.2.2節](#ch33-screen-verify-28-05-a-section)のパスワード リセット確認、[4.5.1節](#ch33-screen-verify-28-01-a-section)のローカル ログオン拒否確認（各節単独で実行するときはその節で作成・削除） | [4.5.1節](#ch33-screen-verify-28-01-a-section)の末尾で削除（既存アカウントは対象にしない） |

第2・3部の解説と第4部の実機確認の対応は次のとおりです。

| 第2・3部の節 | 対応する第4部の節 |
| --- | --- |
| [2.5節](#ch33-online-domain-logon)、[2.6節](#ch33-cached-logon-and-sso) | [4.2節](#ch33-observe-cached-logon-and-sso)（オンライン／オフライン比較とパスワード リセット） |
| [2.4節](#ch33-local-logon) | [4.3節](#ch33-observe-local-logon)（ローカルとドメインのセキュリティプリンシパル・チケット比較） |
| [2.8節](#ch33-uac-elevation) | [4.4節](#ch33-observe-uac-elevation)（UAC 確認画面と昇格プロセス） |
| [2.1節](#ch33-logon-authentication-authorization) | [4.5節](#ch33-observe-logon-authentication-authorization)（ログオン拒否と 4768／4625）、[4.6節](#ch33-logon-diagnosis)（ログオンの種類と失敗理由） |

<a id="ch33-observe-cached-logon-and-sso" name="ch33-observe-cached-logon-and-sso"></a>

### 4.2 オンラインとキャッシュ ログオンの記録を確認する

同じ利用者でも、[2.5.3節](#ch33-online-domain-logon-3fc0181)と[2.6節](#ch33-cached-logon-and-sso)のとおりオンラインの場合とキャッシュで照合した場合では、ログオン時に得られるチケットとイベントの `Logon Type`、および DC 側でのパスワード変更の反映のされ方が異なります。

<a id="ch33-screen-verify-28-04-a-section" name="ch33-screen-verify-28-04-a-section"></a>

#### 4.2.1 オンラインのサインイン（1）

同じドメインの一般ユーザーで、DC に届く状態（オンライン）とネットワークから切り離した状態（オフライン）のそれぞれでクライアント端末にサインインし、[2.6.1節](#ch33-cached-logon-and-sso-2a75336)の挙動を `whoami`、`%LOGONSERVER%`、`klist`、共有アクセス、および Security ログの 4624 で比較します。試験用ユーザー `test-cache01` を使う場合は、[4.5.1節](#ch33-screen-verify-28-01-a-section)と同じ手順で作成し、ローカル ログオン拒否が設定されていないことを確認してから進めてください。イベントビューアー（`eventvwr.msc`）の `Windows Logs` → `Security` でイベント ID `4624` を開くか、PowerShell の `Get-WinEvent` で同じログを確認できます。試験端末のネットワークを一時的に切断するため、確認後は再接続して元の状態へ戻してください。

| ネットワーク・DC 到達性の状態 | サインイン結果と `Logon Type`（`4624`） | `klist` と共有アクセス |
| --- | --- | --- |
| オンライン（DC へ到達可能） | 成功（`Logon Type: 2`、Interactive） | 新しい TGT とサービスチケットを取得（例：5枚）。共有アクセスも成功 |
| オフライン（ネットワーク切断・`CachedLogonsCount > 0`） | 端末のキャッシュで成功（`Logon Type: 11`、CachedInteractive） | `Cached Tickets: (0)`（TGT なし）。共有アクセスは `PathNotFound` で失敗 |

```powershell
whoami
cmd /c "echo %LOGONSERVER%"
klist
dir \\srv01.ad.example.com\share
```

<a id="ch33-screen-verify-28-04-a" name="ch33-screen-verify-28-04-a"></a>

![画面33-7a オンラインのサインイン（1）](../images/captures/VERIFY-33-04-a.png)

**画面33-7a**　オンラインのサインイン（1）

<a id="ch33-screen-verify-28-04-b" name="ch33-screen-verify-28-04-b"></a>

![画面33-7b オンラインのサインイン（2）](../images/captures/VERIFY-33-04-b.png)

**画面33-7b**　オンラインのサインイン（2）

<a id="ch33-screen-verify-28-04-c" name="ch33-screen-verify-28-04-c"></a>

![画面33-7c DC に届かない状態のサインイン](../images/captures/VERIFY-33-04-c.png)

**画面33-7c**　DC に届かない状態のサインイン

<a id="ch33-screen-verify-28-04-d" name="ch33-screen-verify-28-04-d"></a>

![画面33-7d イベントビューアーの Security ログで 4624（LogonType 2・11）を絞り込んだ一覧](../images/captures/VERIFY-33-04-d.png)

**画面33-7d**　イベントビューアーの Security ログで 4624（LogonType 2・11）を絞り込んだ一覧

<a id="ch33-screen-verify-28-04-d-prop" name="ch33-screen-verify-28-04-d-prop"></a>

![画面33-7e イベントビューアーのイベントのプロパティ（全般タブ）で確認したキャッシュログオン 4624（Logon Type: 11）](../images/captures/VERIFY-33-04-d-prop.png)

**画面33-7e**　イベントビューアーのイベントのプロパティ（全般タブ）で確認したキャッシュログオン 4624（Logon Type: 11）

イベントビューアーの `Windows Logs` → `Security` で **［現在のログをフィルター］** → **［XML］** タブ → **［手動でクエリを編集する］**（または `Get-WinEvent -LogName 'Security' -FilterXPath`）に次の XPath 1.0 式を指定すると、オンライン（`2`）とキャッシュ（`11`）のイベント `4624` だけを一覧で比較できます。

```xml
*[System[(EventID=4624)] and EventData[(Data[@Name='LogonType']='2' or Data[@Name='LogonType']='11')]]
```

オンラインの 9:10 のサインインでは、`whoami` がドメイン付きのユーザー名、`%LOGONSERVER%` が `\\DC01`、`klist` が `Cached Tickets: (5)` を返します。TGT（`initial pre_authent`、`Kdc Called: DC01`）に加えて各ドメインコントローラー向けのサービスチケットが並びます（[画面33-7a](#ch33-screen-verify-28-04-a)と[画面33-7b](#ch33-screen-verify-28-04-b)）。一方、ネットワークから切り離した 9:29 のサインイン（[画面33-7c](#ch33-screen-verify-28-04-c)）では、キャッシュで照合したため `klist` は `Cached Tickets: (0)` で TGT がなく、共有への参照もサーバーに届かず `PathNotFound` で失敗します。`%LOGONSERVER%` はオフラインでも `\\DC01` のまま変わらないため、オンラインかどうかは `klist` の TGT の有無（5枚と 0枚）と 4624 の `Logon Type`（`2` と `11`）で区別します。イベントビューアーで絞り込んだ[画面33-7d](#ch33-screen-verify-28-04-d)の一覧および `Logon Type: 11` の **［イベントのプロパティ］**（[画面33-7e](#ch33-screen-verify-28-04-d-prop)）でも、オンライン時は種類 `2`、切断中のキャッシュ ログオンは種類 `11` として記録されることを確認できます。

<a id="ch33-screen-verify-28-05-a-section" name="ch33-screen-verify-28-05-a-section"></a>

#### 4.2.2 DC でパスワードをリセット

DC 上で試験ユーザーのパスワードをリセットしたあと、ネットワーク切断中のクライアント端末ではリセット前の古いパスワードでサインインが通り、再接続後は同じ古いパスワードが拒否されることを確かめます（仕組みは[2.5.3節](#ch33-online-domain-logon-3fc0181)と[2.6.2節](#ch33-cached-logon-and-sso-dd20ea6)）。試験用アカウントに限って実行してください。試験用ユーザーは[4.5.1節](#ch33-screen-verify-28-01-a-section)でも使うため、続けて進める場合は削除せず、本節だけで終える場合に削除します。

```powershell
# 準備（DC 上）：試験用ユーザー test-cache01 が未作成なら作成する
$testUser = 'test-cache01'
if (-not (Get-ADUser -Filter "SamAccountName -eq '$testUser'" -Server dc01.ad.example.com)) {
    $initPw = Read-Host -AsSecureString "$testUser の初期パスワード（英大文字・小文字・数字・記号を含む値）"
    New-ADUser -Name $testUser -SamAccountName $testUser -AccountPassword $initPw -Enabled $true -Server dc01.ad.example.com
}
# 作成後、クライアント端末に初期パスワードで 1回オンライン サインインしてキャッシュを作り、サインアウトしておく
```

```powershell
# 1. DC（dc01）で試験用ユーザーのパスワードを新しい値へリセットする（画面33-8a）
$testUser = 'test-cache01'
Set-ADAccountPassword -Identity $testUser -Reset `
    -NewPassword (Read-Host -AsSecureString '新しいパスワード（英大文字・小文字・数字・記号を含む値）') -Server dc01.ad.example.com
Get-ADUser -Identity $testUser -Properties PasswordLastSet -Server dc01.ad.example.com |
    Select-Object SamAccountName, PasswordLastSet
```

```powershell
# 2. ネットワークを切断したクライアント端末にリセット前の古いパスワードでサインインし、状態を確認する（画面33-8b）
nltest /sc_query:ad.example.com
whoami
```

```powershell
# 3. サインアウト後にクライアント端末のネットワークを再接続し、古いパスワードが拒否されること（画面33-8c）と
#    新しいパスワードでサインインできることを確かめたうえで、端末の管理者 PowerShell で拒否の 4625 を確認する（画面33-8d）
Get-WinEvent -LogName 'Security' `
    -FilterXPath "*[System[EventID=4625] and EventData[Data[@Name='TargetUserName']='test-cache01']]" -MaxEvents 3 |
    Format-List TimeCreated, Id, Message

# 4. 本節だけで終える場合は、DC 上で試験用ユーザーを削除する（4.5.1 節へ続ける場合は削除しない）
# Remove-ADUser -Identity 'test-cache01' -Server dc01.ad.example.com -Confirm:$false
```

<a id="ch33-screen-verify-28-05-a" name="ch33-screen-verify-28-05-a"></a>

![画面33-8a DC でパスワードをリセット](../images/captures/VERIFY-33-05-a.png)

**画面33-8a**　DC でパスワードをリセット

<a id="ch33-screen-verify-28-05-b" name="ch33-screen-verify-28-05-b"></a>

![画面33-8b DC に届かない状態で古いパスワードのサインインが通る](../images/captures/VERIFY-33-05-b.png)

**画面33-8b**　DC に届かない状態で古いパスワードのサインインが通る

<a id="ch33-screen-verify-28-05-c" name="ch33-screen-verify-28-05-c"></a>

![画面33-8c 再接続後は古いパスワードが拒否される](../images/captures/VERIFY-33-05-c.png)

**画面33-8c**　再接続後は古いパスワードが拒否される

<a id="ch33-screen-verify-28-05-d" name="ch33-screen-verify-28-05-d"></a>

![画面33-8d イベントビューアーのイベントのプロパティ（全般タブ）で確認した拒否の 4625（Sub Status: 0xC000006A）](../images/captures/VERIFY-33-05-d.png)

**画面33-8d**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した拒否の 4625（Sub Status: 0xC000006A）

パスワード誤りによるイベント `4625` をイベントビューアー（**［現在のログをフィルター］** → **［XML］** タブ → **［手動でクエリを編集する］**）や `Get-WinEvent -LogName 'Security' -FilterXPath` で絞り込む XPath 1.0 式は次のとおりです。

```xml
*[System[(EventID=4625)] and EventData[Data[@Name='SubStatus']='0xc000006a']]
```

[画面33-8a](#ch33-screen-verify-28-05-a)はドメインコントローラーで `Set-ADAccountPassword -Reset` を実行し、`PasswordLastSet` が 9:09:47 から 9:32:17 に更新されたところです。[画面33-8b](#ch33-screen-verify-28-05-b)では、ネットワーク アダプターが `Disconnected` で `nltest /sc_query` が `ERROR_NO_LOGON_SERVERS`（`0x51f`）を返す状態のため、端末の古いキャッシュ検証値で確認が行われ、リセット前の古いパスワードでサインインが通っています（[画面33-7d](#ch33-screen-verify-28-04-d)の種類 `11` の 4624 が対応します）。続いてアダプターを再接続して同じ古いパスワードを入力すると、[画面33-8c](#ch33-screen-verify-28-05-c)のように DC が新しいパスワードと突き合わせて拒否し、[画面33-8d](#ch33-screen-verify-28-05-d)のとおり 4625 が記録されます。

| DC との通信状態（パスワードリセット後） | 古いパスワードでのサインイン | イベントビューアー（端末の Security ログ） |
| --- | --- | --- |
| オフライン（DC へ到達不可） | 端末キャッシュと一致するため成功 | `4624`（`Logon Type: 11`）が記録される |
| オンライン復帰後（DC へ到達可能） | DC が最新パスワードで検証するため拒否 | `4625`（`Logon Type: 2`、`Status: 0xC000006D`、`Sub Status: 0xC000006A`）が記録される |

<a id="ch33-observe-local-logon" name="ch33-observe-local-logon"></a>

### 4.3 ローカル ログオンの主体とチケットの有無を確認する

[2.4節](#ch33-local-logon)で説明したローカル ログオンとドメイン ログオンについて、サインインした主体とそのセッションのチケット キャッシュを比較します。

<a id="ch33-screen-verify-28-03-a-section" name="ch33-screen-verify-28-03-a-section"></a>

#### 4.3.1 ローカル アカウントの klist（チケットなし）

同じクライアント端末にローカル アカウントとドメイン アカウントでそれぞれサインインし、[2.3.2節](#ch33-sessions-and-tokens-80dfe0c)と[2.4節](#ch33-local-logon)で説明した実行中の主体とチケット キャッシュの有無を比べます。

```powershell
whoami
klist
```

<a id="ch33-screen-verify-28-03-a" name="ch33-screen-verify-28-03-a"></a>

![画面33-9a ローカル アカウントの klist（チケットなし）](../images/captures/VERIFY-33-03-a.png)

**画面33-9a**　ローカル アカウントの klist（チケットなし）

<a id="ch33-screen-verify-28-03-b" name="ch33-screen-verify-28-03-b"></a>

![画面33-9b ドメイン アカウントの klist（1）](../images/captures/VERIFY-33-03-b.png)

**画面33-9b**　ドメイン アカウントの klist（1）

<a id="ch33-screen-verify-28-03-c" name="ch33-screen-verify-28-03-c"></a>

![画面33-9c ドメイン アカウントの klist（2）](../images/captures/VERIFY-33-03-c.png)

**画面33-9c**　ドメイン アカウントの klist（2）

同じクライアント端末にローカル アカウントとドメイン アカウントでそれぞれサインインして `whoami` と `klist` を実行すると、[画面33-9a](#ch33-screen-verify-28-03-a)から[画面33-9c](#ch33-screen-verify-28-03-c)のようになります。[画面33-9a](#ch33-screen-verify-28-03-a)はローカル アカウントで、`whoami` が端末名の付いた名前（`端末名\…`）、`klist` が `Current LogonId is 0:0x2717d`、`Cached Tickets: (0)` を返し、チケットは 1枚もありません。[画面33-9b](#ch33-screen-verify-28-03-b)と[画面33-9c](#ch33-screen-verify-28-03-c)はドメイン アカウントの `klist` 出力で、`Current LogonId is 0:0x580c7`、`Cached Tickets: (6)` を返します。`#0` が `krbtgt/<レルム>` の TGT で、`Ticket Flags` は `0x40e10000`（`forwardable renewable initial pre_authent name_canonicalize`）、`Cache Flags` は `0x1 -> PRIMARY`、`Kdc Called` は `DC01` です。ほかの 5枚はドメインコントローラー向けの LDAP、CIFS、ProtectedStorage などのサービスチケットです。ローカルのログオンには TGT がなく、ドメインのログオンではドメインコントローラーの KDC が発行した TGT とサービスチケットが保持されます。2つのログオン ID が違うのは、別々のログオン セッションだからです（2.3.2節）。

<a id="ch33-observe-uac-elevation" name="ch33-observe-uac-elevation"></a>

### 4.4 UAC の確認画面と昇格したプロセスを確認する

[2.8節](#ch33-uac-elevation)のとおり、管理者には同意の確認、標準ユーザーには資格情報の確認が出ること（[2.8節](#ch33-uac-elevation)）と、起動したプロセスのトークンおよびタスク マネージャーの `Elevated` 列の違いを確かめます。

<a id="ch33-screen-verify-28-06-a-section" name="ch33-screen-verify-28-06-a-section"></a>

#### 4.4.1 管理者に出る同意の確認

昇格していない通常の PowerShell と「管理者として実行」した PowerShell で `IsInRole(Administrator)` と `whoami /groups` を比べ、あわせて管理者と標準ユーザーの UAC プロンプトおよびタスク マネージャーの `Elevated` 列を確認します。

| 実行方法・UAC の状態 | `IsInRole(Administrator)` | `BUILTIN\Administrators` 属性と整合性レベル | タスク マネージャー `Elevated` 列 |
| --- | --- | --- | --- |
| 通常の起動（UAC オン・未昇格） | `False` | `Group used for deny only` / `Medium`（`S-1-16-8192`） | `No` |
| 管理者として実行（UAC オン・昇格済み） | `True` | `Enabled group` / `High`（`S-1-16-12288`） | `Yes` |
| 管理者承認モードをオフ（`EnableLUA = 0`・非推奨） | 常に `True` | 最初から昇格トークンで起動（昇格確認なし） | 常に `Yes` |

```powershell
# 通常の PowerShell と、管理者として実行した PowerShell のそれぞれで実行して比較する
$env:USERNAME
([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)
whoami /groups | Select-String 'Mandatory Label|Administrators'
```

<a id="ch33-screen-verify-28-06-a" name="ch33-screen-verify-28-06-a"></a>

![画面33-10a 管理者に出る同意の確認](../images/captures/VERIFY-33-06-a.png)

**画面33-10a**　管理者に出る同意の確認

<a id="ch33-screen-verify-28-06-b" name="ch33-screen-verify-28-06-b"></a>

![画面33-10b 標準ユーザーに出る資格情報の確認](../images/captures/VERIFY-33-06-b.png)

**画面33-10b**　標準ユーザーに出る資格情報の確認

<a id="ch33-screen-verify-28-06-c" name="ch33-screen-verify-28-06-c"></a>

![画面33-10c タスク マネージャーの Elevated 列](../images/captures/VERIFY-33-06-c.png)

**画面33-10c**　タスク マネージャーの Elevated 列

ローカルの Administrators に所属するドメイン ユーザーが PowerShell の昇格を求めると、[画面33-10a](#ch33-screen-verify-28-06-a)のように「Do you want to allow this app to make changes to your device?」という同意確認（`Yes` / `No`）だけが表示され、資格情報の入力欄は出ません。一方、標準ユーザーが同じ昇格を求めると、[画面33-10b](#ch33-screen-verify-28-06-b)のように「To continue, enter an admin username and password.」とユーザー名・パスワードの入力欄が表示されます。タスク マネージャーの「Details」タブに `Elevated` 列を追加して `powershell.exe` を絞り込んだ[画面33-10c](#ch33-screen-verify-28-06-c)では、同じユーザーのプロセスが、`Elevated` が `Yes` の 2行と `No` の 1行に分かれて表示されます。昇格した方は `Elevated` が `Yes`（`IsInRole` が `True`、`BUILTIN\Administrators` が有効、整合性レベル `High`）です。一方、昇格していない方は `No`（`IsInRole` が `False`、`BUILTIN\Administrators` が `Group used for deny only`、整合性レベル `Medium`）として並びます。

<a id="ch33-observe-logon-authentication-authorization" name="ch33-observe-logon-authentication-authorization"></a>

### 4.5 対話型ログオンの拒否とイベントを確認する

ログオンの種類を拒否した場合、画面に出るメッセージとイベントに残る理由を比較します。ログオン権利の判定は、資格情報の検証のあとに端末が行います（[2.1節](#ch33-logon-authentication-authorization)）。

<a id="ch33-screen-verify-28-01-a-section" name="ch33-screen-verify-28-01-a-section"></a>

#### 4.5.1 「Deny log on locally」に利用者を加えた設定

拒否の権利の設定の有無でサインインの成否とイベントログがどう分かれるかを確かめます（仕組みは[2.1節](#ch33-logon-authentication-authorization)と[2.5.2節](#ch33-online-domain-logon-2402667)）。試験端末のローカル セキュリティ ポリシーで「Deny log on locally」（`SeDenyInteractiveLogonRight`）に試験用のドメイン ユーザーを 1名追加する前（オフ）と追加した後（オン）で動作を比較し、DC の `4768`（認証成功）と端末の `4625`（ログオン拒否）が分かれて記録されることを確認します。管理者まで締め出さないよう別の管理者アカウントを残したうえで試験ユーザーだけを追加し、確認後は直ちにリストから外します。

| 「Deny log on locally」の設定状態 | DC の認証（Security ログ `4768`） | 端末のサインイン結果と Security ログ |
| --- | --- | --- |
| 対象ユーザーなし（オフ・既定） | TGT 発行成功（`Result Code: 0x0`） | サインイン成功。端末の Security ログに `4624`（`Logon Type: 2`）が記録される |
| 対象ユーザーを追加（オン） | TGT 発行成功（`Result Code: 0x0`） | サインイン拒否画面が表示され、端末の Security ログに `4625`（`Status: 0xC000015B`）が記録される |

確認には、DC と試験端末の双方でイベントビューアー（`eventvwr.msc`）を開き、`Windows Logs` → `Security`（Windows ログ → セキュリティ）を選択して右ペインの `Filter Current Log`（現在のログをフィルター）からイベント ID `4768, 4625` で絞り込みます。PowerShell で試験用ユーザーを作成し、詳細を抜き出す場合は次を併用します。

```powershell
# 準備（DC 上）：試験用ユーザー test-cache01 が未作成なら作成する
# （本節だけ単独で実行したときも、4.2 節から続けて実行したときも、本節の末尾の手順 4 で削除する）
$testUser = 'test-cache01'
if (-not (Get-ADUser -Filter "SamAccountName -eq '$testUser'" -Server dc01.ad.example.com)) {
    $initPw = Read-Host -AsSecureString "$testUser の初期パスワード（英大文字・小文字・数字・記号を含む値）"
    New-ADUser -Name $testUser -SamAccountName $testUser -AccountPassword $initPw -Enabled $true -Server dc01.ad.example.com
}
```

```powershell
# 1. 試験端末でローカル セキュリティ ポリシーを開き、[Local Policies] -> [User Rights Assignment] -> [Deny log on locally] に test-cache01 を追加する
secpol.msc

# 2. サインイン拒否を確認したあと、試験端末上のドメイン管理者 PowerShell で DC の 4768 と端末の 4625（画面33-11c）を確認する
$testUser = 'test-cache01'
Get-WinEvent -ComputerName dc01.ad.example.com -LogName 'Security' `
    -FilterXPath "*[System[EventID=4768] and EventData[Data[@Name='TargetUserName']='$testUser']]" -MaxEvents 3 |
    Format-List TimeCreated, Id, Message

Get-WinEvent -LogName 'Security' `
    -FilterXPath "*[System[EventID=4625] and EventData[Data[@Name='TargetUserName']='$testUser']]" -MaxEvents 3 |
    Format-List TimeCreated, Id, Message

# 3. 確認後、直ちに secpol.msc の [Deny log on locally] から test-cache01 を削除して元に戻す

# 4. DC 上で試験用ユーザーを削除する（4.2 節から続けて実行した場合も、ここで削除する）
Remove-ADUser -Identity 'test-cache01' -Server dc01.ad.example.com -Confirm:$false
```

<a id="ch33-screen-verify-28-01-a" name="ch33-screen-verify-28-01-a"></a>

![画面33-11a 「Deny log on locally」に利用者を加えた設定](../images/captures/VERIFY-33-01-a.png)

**画面33-11a**　「Deny log on locally」に利用者を加えた設定

`secpol.msc` の「Local Policies」→「User Rights Assignment」で「Deny log on locally」にドメインの試験ユーザーを 1人加え、そのユーザーでクライアント端末にサインインしようとすると、[画面33-11a](#ch33-screen-verify-28-01-a)から[画面33-11c](#ch33-screen-verify-28-01-d)のようになります。[画面33-11a](#ch33-screen-verify-28-01-a)では、「Deny log on locally」の Security Setting に加えたユーザーと `Guest` が並びます。

<a id="ch33-screen-verify-28-01-b" name="ch33-screen-verify-28-01-b"></a>

![画面33-11b 拒否されたサインインの画面](../images/captures/VERIFY-33-01-b.png)

**画面33-11b**　拒否されたサインインの画面

[画面33-11b](#ch33-screen-verify-28-01-b)は拒否されたサインインの画面で、ユーザー名の下に「The sign-in method you're trying to use isn't allowed. For more info, contact your network administrator.」と表示され、OK のボタンだけがあります。

<a id="ch33-screen-verify-28-01-c" name="ch33-screen-verify-28-01-c"></a>
<a id="ch33-screen-verify-28-01-d" name="ch33-screen-verify-28-01-d"></a>

![画面33-11c イベントビューアーのイベントのプロパティ（全般タブ）で確認した端末の Security ログ（イベント 4625・Status: 0xC000015B による拒否）](../images/captures/VERIFY-33-01-d.png)

**画面33-11c**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した端末の Security ログ（イベント 4625・Status: 0xC000015B による拒否）

ログオン権利不足（`0xC000015B`）のイベント `4625` をイベントビューアーの XML フィルターまたは `Get-WinEvent -LogName 'Security' -FilterXPath` で絞り込む XPath 1.0 式は次のとおりです。

```xml
*[System[(EventID=4625)] and EventData[Data[@Name='Status']='0xc000015b']]
```

| イベント ID | ログ名 / ソース | 記録される場所 | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `4768` | `Security` / `Microsoft-Windows-Security-Auditing` | ドメインコントローラー | タスク `Kerberos Authentication Service`、要求アカウント、`Supplied Realm Name: AD.EXAMPLE.COM`、`Service Name: krbtgt`、`Result Code: 0x0`、`Ticket Encryption Type: 0x12`（AES256） | DC の KDC はパスワードを正常に検証し、TGT を発行している |
| `4625` | `Security` / `Microsoft-Windows-Security-Auditing` | サインイン先の端末 | `Logon Type: 7`（[画面33-11c](#ch33-screen-verify-28-01-d)。`LogonUser` API の試験では `2`、[2.1節](#ch33-logon-authentication-authorization)）、`Failure Reason: The user has not been granted the requested logon type at this machine.`、`Status: 0xC000015B`、`Sub Status: 0x0` | DC 認証の後に端末側がローカルのユーザー権利で対話型ログオンを拒否している |

このように DC では認証に成功して表のとおりイベント `4768`（成功）が残る一方、端末側では[画面33-11c](#ch33-screen-verify-28-01-d)のとおりトークンを作る前にローカルのユーザー権利で拒否されて `4625`（`0xC000015B`[[12]](#ch33-ref-12)）が残ります。認証（DC）とログオン許可（端末）の役割分担が 2つのログに分かれて現れるため、DC のログだけを追っても端末側の拒否理由にはたどり着けません。端末と DC の記録時刻には数秒の時計差が生じることがあるので、前後の時刻を含めて突き合わせてください。

<a id="ch33-logon-diagnosis" name="ch33-logon-diagnosis"></a>

### 4.6 ログオンの種類と失敗理由を確認する

処理の分岐は、端末の Security ログ、`klist`、`whoami` の出力から読み取れます。原因は、イベントのログオンの種類と状態コード、調べる順序、症状ごとの確認先を組み合わせて切り分けます。

<a id="ch33-logon-diagnosis-da096a1" name="ch33-logon-diagnosis-da096a1"></a>

#### 4.6.1 イベントとログオンの種類の確認

端末の監査ポリシーと直近のログオン成功（`4624`）・失敗（`4625`）を確認します。イベントビューアー（`eventvwr.msc`）で `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に `4624, 4625` を指定すると、ログオンの種類や失敗理由を一覧でたどれます。`auditpol` で監査ポリシーを取得するには、監査ポリシーのセキュリティ記述子での読み取り権限、または「Manage auditing and security log」（`SeSecurityPrivilege`）が必要です。これらを持たないアカウントで実行すると `Error 0x00000522`（`A required privilege is not held by the client.`）で拒否されます[[8]](#ch33-ref-8)。

```powershell
# 昇格した PowerShell で Logon/Logoff カテゴリの監査設定と直近の 4624・4625 を確認する
auditpol /get /category:"Logon/Logoff"

whoami /user
whoami /groups
whoami /priv
klist

Get-WinEvent -FilterHashtable @{
    LogName   = 'Security'
    Id        = 4624, 4625
    StartTime = (Get-Date).AddHours(-2)
} -MaxEvents 50
```

4624 はログオン成功、4625 は失敗を確認するときに使います。イベントのログオンの種類、認証パッケージ、アカウントとドメイン、ログオン ID、失敗の `Status`／`Sub Status` を確認します。対話型、ネットワーク、リモート対話型は同じイベント ID の別の場合です。`Logon Type` は認証経路の違いを表す値です（[2.3.2節](#ch33-sessions-and-tokens-80dfe0c)、[図33-16](#figure-33-interactive-logon-16)）。

<a id="figure-33-interactive-logon-16" name="figure-33-interactive-logon-16"></a>

![図33-16 ログオンの種類とその意味](../images/33-interactive-logon-16.png)

**図33-16**　ログオンの種類とその意味

[図33-16](#figure-33-interactive-logon-16)のとおり、ログオンの種類はコンソールや RDP、キャッシュ ログオンといった認証経路の違いに対応します。たとえば種類 11 は、DC に問い合わせず端末に保存した資格情報で確かめたキャッシュ ログオンです。ただし、画面の見た目とログオンの種類の値は必ずしも一対一ではありません。ロック解除の失敗は種類 7（Unlock）、サインイン画面での対話ログオン失敗は種類 2 として記録されます。環境や解除経路によっては、ロック解除の失敗が種類 2 になる場合もあります。ログオン権利による拒否は、[画面33-11c](#ch33-screen-verify-28-01-d)では種類 7、`LogonUser` API の試験（[2.1節](#ch33-logon-authentication-authorization)）では種類 2 で記録されます。拒否の理由は `Failure Reason` と `Status` で読み、種類の値だけで利用者の操作を決めつけないでください。

失敗の理由は `Status` と `Sub Status` で確認します。たとえば `0xC000006A` はパスワードの誤り、`0xC000015B` はログオンの種類の権利がないこと、`0xC000005E` はログオン サーバーがないことを表します[[12]](#ch33-ref-12)。失敗を記録するには監査を有効にしておく必要があり、監査が無効なら失敗のイベントは残りません。

<a id="ch33-screen-verify-28-08-a" name="ch33-screen-verify-28-08-a"></a>
<a id="ch33-screen-verify-28-08-d" name="ch33-screen-verify-28-08-d"></a>

![画面33-12 イベントビューアーのイベントのプロパティ（全般タブ）で確認したロック解除失敗の 4625（Logon Type: 7）](../images/captures/VERIFY-33-08-d.png)

**画面33-12**　イベントビューアーのイベントのプロパティ（全般タブ）で確認したロック解除失敗の 4625（Logon Type: 7）

ロック解除（`Logon Type: 7`）の失敗イベント `4625` をイベントビューアーの XML フィルターまたは `Get-WinEvent -LogName 'Security' -FilterXPath` で絞り込む XPath 1.0 式は次のとおりです。

```xml
*[System[(EventID=4625)] and EventData[Data[@Name='LogonType']='7']]
```

| イベント ID | ログ名 / ソース | タスク・レベル | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `4624` | `Security` / `Microsoft-Windows-Security-Auditing` | `Logon` / `Information` | `An account was successfully logged on.`、`Logon Type`（`2` オンライン、`11` キャッシュ、`7` ロック解除）、`Logon ID`、`Elevated Token`（`Yes` / `No`） | オンライン認証かキャッシュ認証か、UAC で昇格トークンと通常トークンが対で作られたかを見分けられる |
| `4625` | `Security` / `Microsoft-Windows-Security-Auditing` | `Logon` / `Audit Failure` | `Logon Type`（`7` ロック解除または `2` 対話型）、`Failure Reason: Unknown user name or bad password.`、`Status: 0xC000006D`、`Sub Status: 0xC000006A` | ロック解除の失敗は種類 `7`（Unlock）、サインイン画面での対話ログオン失敗は種類 `2` として記録される。権利拒否は、[画面33-11c](#ch33-screen-verify-28-01-d)では種類 `7`、`LogonUser` API の試験では種類 `2` で記録される。`Status`／`Sub Status` で原因を絞る |

イベントビューアーでクライアント端末の `4624` の詳細を開くと、`Logon Information` の `Logon Type`（オンラインの対話型は `2`）と `Elevated Token`、`New Logon` のアカウント名と `Logon ID` を確認できます。DC に届く状態のサインイン（種類 `2`）と届かない状態のサインイン（種類 `11`）の違いは[画面33-7d](#ch33-screen-verify-28-04-d)のとおりであり、ロック解除は種類 `7` として記録されます。ローカルの Administrators に所属するユーザーでは、対話型サインインのたびに同じ時刻に `Elevated Token` が `Yes`（昇格トークン）と `No`（フィルター済みトークン）の 2件が別々の `Logon ID` で記録されます（[2.8節](#ch33-uac-elevation)）。

[画面33-12](#ch33-screen-verify-28-08-d)は、ロック解除（`Logon Type: 7`）で、端末がこのユーザーのログオンを許可しなかったときの `4625`（イベントビューアーの **［全般］** タブ）です。`Failure Reason` は `User not allowed to logon at this computer.`、`Status` は `0xC000006E`、`Sub Status` は `0xC0000070` です。誤ったパスワードの場合の `0xC000006D`／`0xC000006A` は[画面33-8d](#ch33-screen-verify-28-05-d)のとおりです。[画面33-11c](#ch33-screen-verify-28-01-d)のログオン権利による拒否（`0xC000015B`）は、種類 `7` で記録されます。`LogonUser` API の試験（[2.1節](#ch33-logon-authentication-authorization)）では種類 `2` で記録されます。画面の見た目と `Logon Type` は一対一ではないので、種類の値だけで利用者の操作を決めつけず、時刻・`LogonId`・`Status`／`Sub Status` を組み合わせて読んでください。

<a id="ch33-logon-diagnosis-6aee0c9" name="ch33-logon-diagnosis-6aee0c9"></a>

#### 4.6.2 調べる順序

`klist` は実行したコンテキストのチケットを表示します[[18]](#ch33-ref-18)。TGT の有無はオンライン認証の判断材料ですが、既存チケットの取得時刻と今回のログオン時刻が同一とは限りません。昇格コンソール、サービス、別資格情報のアプリケーションは別のコンテキストを持ち得ます（[2.3.2節](#ch33-sessions-and-tokens-80dfe0c)）。`whoami` は AD の現在の全所属を検索するのではなく、現在のプロセスに付いた実効コンテキストを表示します。

調査順序は次のようにします。

1. ローカル／ドメイン、パスワード／スマートカード、オンライン／キャッシュ、コンソール／RDP を分類します（[2.1節](#ch33-logon-authentication-authorization)）。
2. 認証イベントの時刻とログオン ID を押さえ、プロファイル失敗と認証失敗を分けます（[2.7.1節](#ch33-logon-state-transitions-0e414ca)、[4.6.1節](#ch33-logon-diagnosis-da096a1)）。
3. DNS と DC 到達性、選ばれた DC の更新・複製状態を調べます（[2.5.2節](#ch33-online-domain-logon-2402667)、[2.5.3節](#ch33-online-domain-logon-3fc0181)）。
4. アカウント状態とログオン許可・拒否の実効ポリシーを確認します（2.1節、2.5.2節）。
5. シェル起動後はトークン、UAC、アプリケーションが使う別資格情報を調べます（[2.3.3節](#ch33-sessions-and-tokens-b3fde0f)、[2.8節](#ch33-uac-elevation)）。
6. 特定の共有やサービスだけなら、そのサービスの SPN、認証方式、ACL、委任の確認に移ります（[2.6.3節](#ch33-cached-logon-and-sso-6349981)）。

<a id="ch33-logon-diagnosis-9bf3c9b" name="ch33-logon-diagnosis-9bf3c9b"></a>

#### 4.6.3 典型的な症状と原因の切り分け

本章の機構は、症状として現れると区別がつきにくくなります。よくある症状ごとの、最初に切り分ける事項と陥りやすい誤解は次のとおりです。

| 症状 | 最初に分ける事項 | 陥りやすい誤解 |
|---|---|---|
| オフラインで古いパスワードだけ通る | キャッシュ検証情報と DC の新パスワード | AD が古いパスワードへ戻った |
| サインイン成功後に共有が開けない | ネットワーク認証、チケット、共有側 ACL | ログオン成功なら全リソースにアクセス可能 |
| グループを追加しても管理操作ができない | トークン作成時刻、ローカルグループ、UAC | ロック解除すれば全トークン更新 |
| RDP 接続前に失敗 | ネットワーク レベル認証（NLA）、CredSSP、ゲートウェイ、到達性 | すべて Winlogon の失敗 |
| 正しい PIN でもカードログオン失敗 | 証明書、信頼、失効、アカウントマッピング | PIN 成功はドメイン認証成功 |
| 昇格画面だけ操作が異なる | 安全なデスクトップとポリシー | 端末の一般入力障害 |
| 一般ユーザーが DC にだけサインインできない | DC の「Allow log on locally」の既定（Users を含まない）と `4625` の `0xC000015B` | DC の認証の障害 |

NLA を有効にすると、リモートのセッションが作られる前に利用者が認証されます[[29]](#ch33-ref-29)。この認証は CredSSP が TLS の通信路の中で Kerberos か NTLM を使って行います[[30]](#ch33-ref-30)。ここで失敗したときは、リモートのセッションがまだ作られていないので、NLA、CredSSP、ゲートウェイ、到達性の側から調べてください。

<a id="ch33-summary" name="ch33-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| DC で認証に成功したのに端末へサインインできないのはなぜか | 認証・ログオンの許可・認可は別の判断であり、端末側のユーザー権利（Deny log on locally など）で拒否されるためです。 | [2.1節](#ch33-logon-authentication-authorization) |
| 資格情報プロバイダー、Winlogon、LSA はどう役割を分けているか | 資格情報プロバイダーが入力を集め、Winlogon が信頼された経路で受け渡し、LSA と認証パッケージが検証とセッション・トークンの作成を行います。 | [2.2節](#ch33-logon-components) |
| ユーザー SID、ログオン ID、セッション番号の違いは何か | ユーザー SID はアカウント、ログオン ID（LUID）は LSA のログオン セッション、セッション番号はデスクトップ／RDP セッションをそれぞれ識別します。 | [2.3節](#ch33-sessions-and-tokens) |
| ローカル アカウントとドメイン アカウントでは検証先がどう違うか | ローカル アカウントは端末の SAM で MSV1_0 が検証し、DC を介さずにその端末だけで完結します。 | [2.4節](#ch33-local-logon) |
| オンラインのドメイン ログオンではどのように DC を見つけ、パスワード変更直後の複製遅延を補うか | 端末が DNS と DC ロケーターで DC を選んで KDC へ AS 要求を送り、選んだ DC でパスワード不一致となった場合は PDC エミュレーターへ問い合わせて検証します。 | [2.5節](#ch33-online-domain-logon) |
| キャッシュ ログオンでサインインできた後にネットワーク共有へ接続できないのはなぜか | DC に到達できない間は端末の検証情報だけでサインインしており、新しい Kerberos TGT を取得できず Kerberos での接続ができないためです。 | [2.6節](#ch33-cached-logon-and-sso) |
| ロック・切断とログオフではセッションと資格情報の残存がどう違うか | ロックや切断ではセッションと資格情報が端末に残りますが、ログオフではログオン セッションと関連プロセスが終了します。 | [2.7節](#ch33-logon-state-transitions) |
| 管理者が UAC 有効の環境で通常のシェルを開いても管理操作ができないのはなぜか | 管理者承認モードでは標準権限相当のフィルター済みトークン（Administrators は拒否専用、Medium 整合性）で通常プロセスが起動するためです。 | [2.8節](#ch33-uac-elevation) |
| Credential Guard と LSA 保護（RunAsPPL）はそれぞれ何を防ぐか | Credential Guard は VBS でドメイン資格情報を分離し、LSA 保護は LSASS を保護プロセスとしてコード注入やメモリー ダンプを防ぎます。 | [3.2節](#ch33-credential-protection) |

<a id="ch33-related" name="ch33-related"></a>

関係する章は次のとおりです。Kerberos のチケットと鍵の交換は[第31章](31-kerberos.md#ch31-as-tgs-ap-exchanges)、NTLM のチャレンジ応答とパススルー認証は[第32章](32-ntlm-authentication.md#ch32-pass-through)が前提になります。パスワード検証値とキャッシュは[第30章](30-passwords-secrets.md#ch30-derived-values)、セキュリティ主体の種類は[第34章](34-security-principals.md#ch34-principal-authorities)、アクセストークンの構造は[第37章](37-access-tokens.md#ch37-logon-token)、証明書の強いマッピングは[第58章](58-certificate-account-mapping.md#ch58-candidate-binding)、Windows Hello for Business とクラウド Kerberos 信頼は[第73章](73-hybrid-identity-entra-connect.md#ch73-cloud-kerberos-trust)、サインイン失敗やセキュアチャネル破損の切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-logon-secure-channel)で扱っています。

[第34章](34-security-principals.md#ch34-overview)では、ログオン後にアクセストークンの対象となる[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)の種類と、その保存・管理の仕組みを説明します。

<a id="ch33-references" name="ch33-references"></a>

## 参考資料

- [1] <a id="ch33-ref-1" name="ch33-ref-1"></a>How Interactive Logon Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc780332(v=ws.10)
- [2] <a id="ch33-ref-2" name="ch33-ref-2"></a>Credentials processes in Windows authentication。https://learn.microsoft.com/windows-server/security/windows-authentication/credentials-processes-in-windows-authentication
- [3] <a id="ch33-ref-3" name="ch33-ref-3"></a>Access tokens。https://learn.microsoft.com/windows/win32/secauthz/access-tokens
- [4] <a id="ch33-ref-4" name="ch33-ref-4"></a>キャッシュログオンのポリシー。https://learn.microsoft.com/windows/security/threat-protection/security-policy-settings/interactive-logon-number-of-previous-logons-to-cache-in-case-domain-controller-is-not-available
- [5] <a id="ch33-ref-5" name="ch33-ref-5"></a>How User Account Control works。https://learn.microsoft.com/windows/security/application-security/application-control/user-account-control/how-it-works
- [6] <a id="ch33-ref-6" name="ch33-ref-6"></a>Credential Guard overview。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/
- [7] <a id="ch33-ref-7" name="ch33-ref-7"></a>Windows Server の削除・非推奨機能。https://learn.microsoft.com/windows-server/get-started/removed-deprecated-features-windows-server
- [8] <a id="ch33-ref-8" name="ch33-ref-8"></a>auditpol get。https://learn.microsoft.com/windows-server/administration/windows-commands/auditpol-get
- [9] <a id="ch33-ref-9" name="ch33-ref-9"></a>Windows Hello for Business authentication。https://learn.microsoft.com/windows/security/identity-protection/hello-for-business/how-it-works-authentication
- [10] <a id="ch33-ref-10" name="ch33-ref-10"></a>MS-PKCA Key Trust。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/43cc84aa-4575-4452-bfd5-9758994b8f6f
- [11] <a id="ch33-ref-11" name="ch33-ref-11"></a>MS-PKCA Appendix A 注8／20／23。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/eb360f66-86ed-4231-beb9-a66814003513
- [12] <a id="ch33-ref-12" name="ch33-ref-12"></a>4625(F): An account failed to log on。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4625
- [13] <a id="ch33-ref-13" name="ch33-ref-13"></a>Interactive logon: Do not require CTRL+ALT+DEL。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/interactive-logon-do-not-require-ctrl-alt-del
- [14] <a id="ch33-ref-14" name="ch33-ref-14"></a>MSV1_0 Authentication Package。https://learn.microsoft.com/windows/win32/secauthn/msv1-0-authentication-package
- [15] <a id="ch33-ref-15" name="ch33-ref-15"></a>Kerberos SSP/AP。https://learn.microsoft.com/windows/win32/secauthn/kerberos-ssp-ap
- [16] <a id="ch33-ref-16" name="ch33-ref-16"></a>NTLM user authentication。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/ntlm-user-authentication
- [17] <a id="ch33-ref-17" name="ch33-ref-17"></a>LSA Logon Sessions。https://learn.microsoft.com/windows/win32/secauthn/lsa-logon-sessions
- [18] <a id="ch33-ref-18" name="ch33-ref-18"></a>klist。https://learn.microsoft.com/windows-server/administration/windows-commands/klist
- [19] <a id="ch33-ref-19" name="ch33-ref-19"></a>Restoring an Active Directory Server。https://learn.microsoft.com/windows/win32/ad/restoring-an-active-directory-server
- [20] <a id="ch33-ref-20" name="ch33-ref-20"></a>Password change processing and conflict resolution functionality in Windows。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/password-change-processing-conflict-resolution-function
- [21] <a id="ch33-ref-21" name="ch33-ref-21"></a>Cached domain logon information。https://learn.microsoft.com/troubleshoot/windows-server/user-profiles-and-logon/cached-domain-logon-information
- [22] <a id="ch33-ref-22" name="ch33-ref-22"></a>How Credential Guard works。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/how-it-works
- [23] <a id="ch33-ref-23" name="ch33-ref-23"></a>Guidelines for enabling smart card logon with third-party certification authorities。https://learn.microsoft.com/troubleshoot/windows-server/certificates-and-public-key-infrastructure-pki/enabling-smart-card-logon-third-party-certification-authorities
- [24] <a id="ch33-ref-24" name="ch33-ref-24"></a>KB5014754: Certificate-based authentication changes on Windows domain controllers。https://support.microsoft.com/en-us/servicing/os/windows-server/2022/05/kb5014754-certificate-based-authentication-changes-on-windows-domain-controllers
- [25] <a id="ch33-ref-25" name="ch33-ref-25"></a>Configure Credential Guard。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/configure
- [26] <a id="ch33-ref-26" name="ch33-ref-26"></a>Configure added LSA protection。https://learn.microsoft.com/windows-server/security/credentials-protection-and-management/configuring-additional-lsa-protection
- [27] <a id="ch33-ref-27" name="ch33-ref-27"></a>Administrative tools and logon types。https://learn.microsoft.com/windows-server/identity/securing-privileged-access/reference-tools-logon-types
- [28] <a id="ch33-ref-28" name="ch33-ref-28"></a>Policy CSP - ADMX_TerminalServer。https://learn.microsoft.com/windows/client-management/mdm/policy-csp-admx-terminalserver
- [29] <a id="ch33-ref-29" name="ch33-ref-29"></a>Enable Remote Desktop on your PC。https://learn.microsoft.com/windows-server/remote/remote-desktop-services/remotepc/remote-desktop-allow-access
- [30] <a id="ch33-ref-30" name="ch33-ref-30"></a>Credential Security Support Provider。https://learn.microsoft.com/windows/win32/secauthn/credential-security-support-provider
- [31] <a id="ch33-ref-31" name="ch33-ref-31"></a>Service overview and network port requirements for Windows。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [32] <a id="ch33-ref-32" name="ch33-ref-32"></a>Microsoft Windows IT Pro Blog、Advancing Windows security: Disabling NTLM by default（2026-01-29）。https://techcommunity.microsoft.com/blog/windows-itpro-blog/advancing-windows-security-disabling-ntlm-by-default/4489526
- [33] <a id="ch33-ref-33" name="ch33-ref-33"></a>Microsoft Windows IT Pro Blog、Retiring NTLM: Frequently asked questions（2026-09-09）。https://techcommunity.microsoft.com/blog/windows-itpro-blog/retiring-ntlm-frequently-asked-questions/4550522
- [34] <a id="ch33-ref-34" name="ch33-ref-34"></a>Block NTLM connections on SMB。https://learn.microsoft.com/windows-server/storage/file-server/smb-ntlm-blocking
- [35] <a id="ch33-ref-35" name="ch33-ref-35"></a>What's new in Windows Server 2025。https://learn.microsoft.com/windows-server/get-started/whats-new-windows-server-2025
- [36] <a id="ch33-ref-36" name="ch33-ref-36"></a>KB5135557（2026年11月10日以降の更新による NTLM の署名の既定の変更と、2027年5月の第2段階）。https://support.microsoft.com/help/5135557
- [37] <a id="ch33-ref-37" name="ch33-ref-37"></a>Winlogon Automatic Restart Sign-On (ARSO)。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/component-updates/winlogon-automatic-restart-sign-on--arso-
- [38] <a id="ch33-ref-38" name="ch33-ref-38"></a>Allow log on locally - security policy setting。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/allow-log-on-locally
- [39] <a id="ch33-ref-39" name="ch33-ref-39"></a>Allow log on through Remote Desktop Services。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/allow-log-on-through-remote-desktop-services
- [40] <a id="ch33-ref-40" name="ch33-ref-40"></a>Access this computer from the network - security policy setting。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/access-this-computer-from-the-network
- [41] <a id="ch33-ref-41" name="ch33-ref-41"></a>Desktops。https://learn.microsoft.com/windows/win32/winstation/desktops
- [42] <a id="ch33-ref-42" name="ch33-ref-42"></a>Credential Manager。https://learn.microsoft.com/windows/win32/secauthn/credential-manager
- [43] <a id="ch33-ref-43" name="ch33-ref-43"></a>NPLogonNotify function (npapi.h)。https://learn.microsoft.com/windows/win32/api/npapi/nf-npapi-nplogonnotify
- [44] <a id="ch33-ref-44" name="ch33-ref-44"></a>Authentication Registry Keys。https://learn.microsoft.com/windows/win32/secauthn/authentication-registry-keys
- [45] <a id="ch33-ref-45" name="ch33-ref-45"></a>LsaLogonUser function (ntsecapi.h)。https://learn.microsoft.com/windows/win32/api/ntsecapi/nf-ntsecapi-lsalogonuser
- [46] <a id="ch33-ref-46" name="ch33-ref-46"></a>Authentication Packages。https://learn.microsoft.com/windows/win32/secauthn/authentication-packages
- [47] <a id="ch33-ref-47" name="ch33-ref-47"></a>Responsibilities of Winlogon。https://learn.microsoft.com/windows/win32/secauthn/responsibilities-of-winlogon
- [48] <a id="ch33-ref-48" name="ch33-ref-48"></a>4624(S): An account was successfully logged on。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4624

[前の章：第32章](32-ntlm-authentication.md)｜[目次](../README.md#章一覧)｜[次の章：第34章](34-security-principals.md)
