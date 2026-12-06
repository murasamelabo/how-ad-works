# NTLM 認証の仕組み

[前の章：第31章](31-kerberos.md)｜[目次](../README.md#章一覧)｜[次の章：第33章](33-interactive-logon.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と、Windows 11 24H2 以降のクライアントです。Windows Server 2016／2019／2022 との違いも扱います[[1]](#ch32-ref-1)[[2]](#ch32-ref-2)[[3]](#ch32-ref-3)。

<a id="ch32-key-points" name="ch32-key-points"></a>

**この章のキーポイント**

- NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）は、[Kerberos](../GLOSSARY.md#term-kerberos) 導入以前の後方互換性や、ワークグループ・ローカル アカウント・[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）に届かない環境で使われるチャレンジ応答プロトコルです。ドメイン アカウントでは、リソースを持つサーバーが [Netlogon](../GLOSSARY.md#term-netlogon) で DC に応答の検証を任せるため、認証のたびに DC への問い合わせが起きます。
- NTLM はサーバーを認証せず、応答の計算には NT ハッシュがあれば足ります。認証を接続先の名前や TLS の通信路に結び付ける仕組み（ターゲット名、チャネルバインディング）は、アプリケーションとサーバーの両方が使ったときにだけ有効になります。3つのメッセージの改ざんを検出するメッセージ完全性コード（MIC）も、サーバーは必須にしていません。このため、リレー、pass-the-hash、オフラインの推測が成立しやすくなります。
- NTLMv1 は Windows Server 2025 と Windows 11 24H2 で削除されました。NTLMv2 も非推奨で、2026年11月の更新から署名の既定が段階的に変わり始めました。減らすときは、監査で使われている場所を確かめてから、Server Message Block（SMB）の NTLM ブロックや Restrict NTLM のポリシーで止めます。

**目次**

- [1. 概要：NTLM 認証とは何か、NTLM フォールバックが解決する課題と限界](#ch32-overview)
  - [1.1 NTLM 認証とは何か](#ch32-overview-flow)
  - [1.2 NTLM フォールバックが解決する課題と限界](#ch32-ov-why)
  - [1.3 全体像](#ch32-ov-flow)
- [2. 基本：NTLM 認証を成り立たせる仕組み](#ch32-basics)
  - [2.1 Windows の認証基盤での NTLM の位置](#ch32-ntlm-position)
  - [2.2 3つのメッセージ](#ch32-three-messages)
  - [2.3 ドメイン アカウントのパススルー認証](#ch32-pass-through)
  - [2.4 ローカル アカウントとワークグループ](#ch32-local-accounts)
  - [2.5 Kerberos と比べた NTLM の弱さ](#ch32-weaknesses)
  - [2.6 LM・NTLMv1・NTLMv2 と LAN Manager 認証レベル](#ch32-lm-levels)
  - [2.7 監査と制限の基本](#ch32-audit-basics)
  - [2.8 状態の確認に使う値とコマンド](#ch32-observations)
- [3. 詳細：NTLM 認証を支えるメッセージ仕様・拡張保護・制限ポリシー](#ch32-details)
  - [3.1 メッセージの項目とフラグ](#ch32-message-fields)
  - [3.2 セッション セキュリティと署名の既定の変更](#ch32-session-security)
  - [3.3 リレーと拡張保護](#ch32-relay-epa)
  - [3.4 パススルー認証の保護](#ch32-pass-through-protection)
  - [3.5 Restrict NTLM ポリシーの詳細](#ch32-restrict-ntlm)
  - [3.6 NTLM を減らす計画と Microsoft の段階](#ch32-reduction-plan)
  - [3.7 変更前のパスワードが通る期間](#ch32-old-password)
  - [3.8 Protected Users と Credential Guard の影響](#ch32-protected-users-cg)
  - [3.9 設定値・既定値・上限の一覧](#ch32-values)
- [4. 実機で確かめる：NTLM 認証の動作と監査・制限設定による違い](#ch32-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch32-ho-tools)
  - [4.2 メンバーサーバーで NTLM のログオンを確認する](#ch32-observe-4624)
  - [4.3 DC で NTLM の資格情報の検証を確認する](#ch32-observe-4776)
  - [4.4 IP アドレスでの接続が NTLM になることを確認する](#ch32-observe-ip-ntlm)
  - [4.5 3つのメッセージをパケットで確認する](#ch32-observe-packets)
  - [4.6 NTLM の監査を有効にして Operational ログを確認する](#ch32-observe-ntlm-audit)
  - [4.7 NTLM の署名の状態をイベントで確認する](#ch32-observe-signing)
  - [4.8 SMB クライアントの NTLM ブロックを確認する](#ch32-observe-smb-block)
  - [4.9 メンバーサーバーのローカル アカウントのセキュリティ識別子（SID）を確認する](#ch32-observe-local-account-sid)
  - [4.10 NTLM の失敗を調べる順序](#ch32-diagnosis)
- [まとめ](#ch32-summary)
- [参考資料](#ch32-references)

<a id="ch32-overview" name="ch32-overview"></a>

## 1. 概要：NTLM 認証とは何か、NTLM フォールバックが解決する課題と限界

<a id="ch32-overview-flow" name="ch32-overview-flow"></a>

### 1.1 NTLM 認証とは何か

Active Directory 環境では Kerberos のチケットでクライアントとサービスが互いを確かめますが（[第31章](31-kerberos.md#ch31-overview)）、Kerberos を使えない条件では Negotiate が NTLM に切り替えて認証を続けます（応答の計算に使う NT ハッシュの生成と保存は[第30章](30-passwords-secrets.md#ch30-derived-values-nt)）。

NTLM は、Windows の `Msv1_0.dll` に入っている認証プロトコルの一群（LAN Manager、NTLMv1、NTLMv2）です[[2]](#ch32-ref-2)。サーバーが送るチャレンジに対してクライアントがパスワード由来の秘密で計算した応答を返すチャレンジ応答方式で、利用者が資格情報を知っていることをサーバーまたは DC に証明します[[2]](#ch32-ref-2)。アプリケーションはセキュリティ サポート プロバイダー インターフェイス（SSPI）を通じて Negotiate または NTLM を呼び出し、認証データは SMB、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）、HTTP などの上位プロトコルに載って運ばれます[[3]](#ch32-ref-3)。

NTLM 認証には次の4つの特徴があります[[1]](#ch32-ref-1)[[2]](#ch32-ref-2)[[3]](#ch32-ref-3)[[4]](#ch32-ref-4)。

| 特徴 | 内容 |
| --- | --- |
| チャレンジ応答方式 | パスワード平文をネットワークに流さず、サーバーからの乱数（チャレンジ）と NT ハッシュから計算した応答で資格情報を証明する |
| パススルー認証 | ドメイン アカウントの場合、クライアントは DC と直接通信せず、リソースを持つサーバーが Netlogon 経由で DC に応答の検証を任せる |
| Negotiate によるフォールバック | AD 環境では Kerberos が優先されるが、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）の欠落や IP アドレス指定などで Kerberos を使えないときに自動選択される |
| 上位プロトコルへの埋め込み | 独自のトランスポートを持たず、SMB・HTTP・LDAP・リモート プロシージャ コール（[RPC](../GLOSSARY.md#term-rpc)）などの通信に載って運ばれる |

NTLM は平文のパスワードをネットワークに流さずに資格情報の所持を証明しますが、接続先サーバーの正規性や既定での通信路との結び付きは保証しません[[1]](#ch32-ref-1)[[3]](#ch32-ref-3)[[10]](#ch32-ref-10)[[15]](#ch32-ref-15)[[36]](#ch32-ref-36)。

| 保証すること | 保証しないこと |
| --- | --- |
| 利用者がアカウントのパスワード由来の秘密（NT ハッシュ）を知っていること | 接続先が正規のサーバーであること（相互認証を行わない） |
| 認証に成功した接続で、署名や暗号化に使うセッション鍵を共有できること | 既定の状態で、認証が特定のサーバー名や TLS 通信路に結び付くこと（拡張保護の設定が要る） |
| クライアントが DC と直接通信できなくても、サーバー経由でドメイン資格情報を検証できること | AES などの現代的な暗号方式や、サーバーから後段への資格情報の委任 |

NTLM の仕組みは、運用、セキュリティ、移行と削減の作業で判断の根拠になります。

- 運用：接続は成功するのに Kerberos が使われない原因を調べる、DC のパススルー認証負荷や監査ログ（4624・4776・Operational ログ）を突き合わせる
- セキュリティ：NTLM リレー・pass-the-hash・オフライン推測の成立条件を把握し、拡張保護や署名、SMB の NTLM ブロック、Restrict NTLM で防御する
- 移行と削減：NTLMv1 の削除や署名の既定変更（2026年11月以降）に備えて既存の NTLM 利用を洗い出し、業務を止めずに段階的に Kerberos へ移す

<a id="ch32-ov-why" name="ch32-ov-why"></a>

### 1.2 NTLM フォールバックが解決する課題と限界

AD が Kerberos を標準の認証方式としながら NTLM を備えている構成では、次の要件を満たせます[[1]](#ch32-ref-1)[[2]](#ch32-ref-2)[[14]](#ch32-ref-14)。

- Kerberos を導入する前の Windows NT 世代のアプリケーションや機器との後方互換性を保つこと
- ドメインに参加していないワークグループのコンピューターどうしや、DC 以外の端末のローカル アカウントでも認証を成立させること
- クライアントが DC に到達できないネットワーク構成や、SPN・[Domain Name System](../GLOSSARY.md#term-dns)（DNS）名を使えない接続でも認証を継続できること

すべての認証で Kerberos を必須にする方式は、クライアントが[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）と通信し、接続先の SPN を正しく解決できることが前提になります。この前提を強制すると、ワークグループ端末、ローカル アカウント、IP アドレス指定や SPN 未登録の既存アプリケーションが認証できなくなります[[2]](#ch32-ref-2)[[15]](#ch32-ref-15)[[51]](#ch32-ref-51)。

Windows では、SSPI の Negotiate で Kerberos を優先しつつ、Kerberos を使えない条件ではチャレンジ応答型の NTLM にフォールバックします[[1]](#ch32-ref-1)。ドメイン アカウントの検証では、クライアントに DC との通信を求めず、リソースを持つサーバーが Netlogon の[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)経由で DC に応答を渡すパススルー認証で処理します[[4]](#ch32-ref-4)[[14]](#ch32-ref-14)。

ローカル アカウントとワークグループでは DC へのパススルーを行わず、接続先サーバー自身のセキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）で検証します[[2]](#ch32-ref-2)[[4]](#ch32-ref-4)。

構造的な弱さのため LANMAN・NTLMv1・NTLMv2 はすべて非推奨となり、NTLMv1 は Windows Server 2025 と Windows 11 24H2 で削除されました[[25]](#ch32-ref-25)[[26]](#ch32-ref-26)[[50]](#ch32-ref-50)。

Microsoft は拡張監査、IAKerb（クライアントが DC に届かないときに Kerberos のやり取りを中継する仕組み）と Windows 内部の KDC である Local KDC の提供、将来の既定無効化という3段階で NTLM の削減を進めています[[36]](#ch32-ref-36)[[37]](#ch32-ref-37)。

この設計には、次の課題があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 認証の選択と位置付け | Kerberos を優先しつつ、使えない条件や直接指定を整合的に扱う | SSPI・Negotiate と MSV1_0、フォールバック条件 |
| パスワードを送らない証明 | 平文パスワードを流さずに資格情報を証明する | 3つのメッセージ交換と NTLMv2 応答 |
| ドメイン側での検証委任 | クライアントが DC に届かない構成でドメイン資格情報を検証し、トークンを作る | Netlogon パススルー認証とドメイン振り分け |
| ローカルとドメインの切り分け | ドメイン外のアカウントを DC なしで検証し、記録の所在を区別する | 接続先 SAM での検証とローカル 4776 |
| 構造的な弱さへの対処 | サーバー未認証・NT ハッシュ再利用・接続先未結合・古い暗号による攻撃を抑える | Kerberos との差分把握、拡張保護（EPA）・署名・Credential Guard |
| 古い版の排除 | 暗号が弱い LM・NTLMv1 の応答を送受信させない | LAN Manager 認証レベル（`LmCompatibilityLevel`）と NTLMv1 削除 |
| 利用の把握と段階的な削減 | 業務を止めずに利用箇所を特定し、安全に遮断へ進める | 4624・4776・Operational ログの監査と Restrict NTLM／SMB ブロック |

<a id="ch32-ov-flow" name="ch32-ov-flow"></a>

### 1.3 全体像

ドメイン アカウントの NTLM 認証でクライアント、リソースを持つサーバー、DC の三者がどのように連携するかを[図32-1](#figure-32-ntlm-authentication-01)に示します。

<a id="figure-32-ntlm-authentication-01" name="figure-32-ntlm-authentication-01"></a>

![図32-1 NTLM の構成要素と認証の順序](../images/32-ntlm-authentication-01.png)

**図32-1**　NTLM の構成要素と認証の順序

[図32-1](#figure-32-ntlm-authentication-01)のとおり、クライアントのアプリケーションは SSPI と Negotiate を通じて NTLM（MSV1_0）を呼び出し、リソースを持つサーバーとの間で3つのメッセージ（1〜3）を交換します。ドメイン アカウントの場合、クライアントは DC と直接通信せず、サーバーの MSV1_0 が Netlogon 経由で DC に応答を渡します（4）。DC は [Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）の NT ハッシュで応答を照合し、検証情報と SessionBaseKey をサーバーへ返します（5）[[14]](#ch32-ref-14)。ローカル アカウントの場合は DC への問い合わせが起きず、サーバーが自身の SAM で検証を完結させます。

<a id="ch32-basics" name="ch32-basics"></a>

## 2. 基本：NTLM 認証を成り立たせる仕組み

<a id="ch32-ntlm-position" name="ch32-ntlm-position"></a>

### 2.1 Windows の認証基盤での NTLM の位置

Windows のアプリケーションは、認証の処理を自分では実装せず、SSPI を通じてセキュリティ パッケージを呼びます。NTLM はそのパッケージの1つで、認証のほかに、メッセージの完全性（署名）と機密性（暗号化）をアプリケーションに提供します[[1]](#ch32-ref-1)。パッケージの実体は MSV1_0 で、ローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）が呼ぶ既定の認証パッケージでもあります。MSV1_0 は SAM のアカウントを扱い、ほかのドメインのアカウントは Netlogon を通したパススルー認証で扱います[[14]](#ch32-ref-14)。

Microsoft は、アプリケーションが NTLM のパッケージを直接使わず、Negotiate を使うように求めています。Negotiate は Kerberos と NTLM のどちらかを選び、関わるシステムのどれかが Kerberos を使えない場合を除いて Kerberos を選びます[[1]](#ch32-ref-1)。アプリケーションから NTLM までの層の重なりを[図32-2](#figure-32-ntlm-authentication-03)で確認します。

<a id="figure-32-ntlm-authentication-03" name="figure-32-ntlm-authentication-03"></a>

![図32-2 アプリケーションから NTLM までの層](../images/32-ntlm-authentication-03.png)

**図32-2**　アプリケーションから NTLM までの層

[図32-2](#figure-32-ntlm-authentication-03)では、通常はアプリケーションが SSPI を通じて Negotiate を呼び出し、Negotiate が Kerberos か NTLM（MSV1_0）のどちらかを選びます。一方、アプリケーションが SSPI で NTLM のパッケージを直接指定する経路では Negotiate を通らないため、Kerberos を試す機会そのものがありません[[15]](#ch32-ref-15)。いずれの層も同じ機器の中の呼び出しであり、ネットワークへ出るのはアプリケーションのプロトコルに載った認証データだけです[[3]](#ch32-ref-3)。

Negotiate が Kerberos を使えない主な原因は、接続先の名前（SPN）が分からないとき、IP アドレスで接続するとき、DC（KDC）へ到達できないときです。アプリケーションがターゲット名（SPN）を渡さない、または正しい形でない名前を渡すと、Negotiate は Kerberos を飛ばすか、DC が「プリンシパルが見つからない」と返した後に NTLM に切り替えます[[15]](#ch32-ref-15)。IP アドレスを接続先にした場合も、Windows は既定で Kerberos を試さず NTLM を使います[[51]](#ch32-ref-51)。Negotiate による選択の全体は、[第31章 2.2.3節](31-kerberos.md#ch31-windows-authentication-stack-358b94f)で説明しています。

<a id="ch32-overview-usage" name="ch32-overview-usage"></a>

#### 2.1.1 NTLM が選ばれる場面

AD の環境で優先されるのは Kerberos ですが、ワークグループのコンピューターの認証や DC 以外のコンピューターのローカル ログオンでは今も NTLM が必要です[[2]](#ch32-ref-2)。Negotiate は、関わるシステムのどれかが Kerberos を使えないときに NTLM を選びます[[1]](#ch32-ref-1)。実際によく起きる場面を[図32-3](#figure-32-ntlm-authentication-02)に示します。

<a id="figure-32-ntlm-authentication-02" name="figure-32-ntlm-authentication-02"></a>

![図32-3 NTLM が使われる主な場面](../images/32-ntlm-authentication-02.png)

**図32-3**　NTLM が使われる主な場面

[図32-3](#figure-32-ntlm-authentication-02)のとおり、NTLM が選ばれる場面は2つに分かれます。1つ目は Kerberos を使えない条件で、IP アドレス指定のように最初から Kerberos を試さない場合と、SPN の不一致や KDC（DC）未到達で Kerberos が失敗した場合があり、いずれも Negotiate が自動で NTLM に切り替えます[[15]](#ch32-ref-15)[[37]](#ch32-ref-37)[[51]](#ch32-ref-51)。2つ目は、ローカル アカウント、ワークグループ、NTLM を直接指定したアプリケーションのように、はじめから NTLM しか選べない場合です[[2]](#ch32-ref-2)[[15]](#ch32-ref-15)。どの場面も利用者には接続が成功したことしか見えないため、どれに当たるかは監査の記録で見分けます（[2.7節](#ch32-audit-basics)）。

さらに詳しく：[3.1 メッセージの項目とフラグ](#ch32-message-fields)、[3.6 NTLM を減らす計画と Microsoft の段階](#ch32-reduction-plan)

実機で確かめる：[4.4 IP アドレスでの接続が NTLM になることを確認する](#ch32-observe-ip-ntlm)

<a id="ch32-three-messages" name="ch32-three-messages"></a>

### 2.2 3つのメッセージ

NTLM の認証は、アプリケーションが認証されたセッションを必要としたときに始まります。接続型の NTLM では、クライアントが NEGOTIATE_MESSAGE、サーバーが CHALLENGE_MESSAGE、クライアントが AUTHENTICATE_MESSAGE を送り、この3つで認証が終わります[[4]](#ch32-ref-4)。メッセージのやり取りと役割を[図32-4](#figure-32-ntlm-authentication-04)に示します。

<a id="figure-32-ntlm-authentication-04" name="figure-32-ntlm-authentication-04"></a>

![図32-4 NTLM の3つのメッセージ](../images/32-ntlm-authentication-04.png)

**図32-4**　NTLM の3つのメッセージ

[図32-4](#figure-32-ntlm-authentication-04)の流れでは、認証は3つのメッセージで進みます。①の NEGOTIATE_MESSAGE でクライアントが望むセッションの機能（署名や暗号化など）をフラグで伝え、②の CHALLENGE_MESSAGE でサーバーが合意した機能と8バイトの乱数（サーバー チャレンジ）を返します[[4]](#ch32-ref-4)[[9]](#ch32-ref-9)。③の AUTHENTICATE_MESSAGE は、ユーザー名と、パスワードを知っていることを示す応答を運びます。サーバーは受け取った応答を検証し、成功すればアプリケーションのプロトコルに戻ります。応答の検証方法は次のパススルー認証で扱います（[2.3節](#ch32-pass-through)）。

応答は、チャレンジとパスワード由来の秘密（NT ハッシュ）から計算される値です。正しい応答を計算するにはパスワードを知っている必要があり、サーバーか、サーバーが信頼する DC が、アカウントのデータベースから同じ値を計算して照合します[[3]](#ch32-ref-3)。パスワードそのものはネットワークを流れません[[1]](#ch32-ref-1)。

NTLMv2 の応答は、いくつかの値を組み合わせて順に計算します。仕様の式の流れを[図32-5](#figure-32-ntlm-authentication-05)に示します。

<a id="figure-32-ntlm-authentication-05" name="figure-32-ntlm-authentication-05"></a>

![図32-5 NTLMv2 の応答ができるまで](../images/32-ntlm-authentication-05.png)

**図32-5**　NTLMv2 の応答ができるまで

[図32-5](#figure-32-ntlm-authentication-05)が示すように、計算の出発点となる NT ハッシュは、パスワードの UTF-16LE 文字列に MD4 をかけた値です[[14]](#ch32-ref-14)。この NT ハッシュを鍵に、大文字にしたユーザー名とそのままのドメイン名をつないだ値へ HMAC-MD5 をかけて、応答の鍵（NTOWFv2）を作り[[9]](#ch32-ref-9)、さらにサーバー チャレンジと、時刻・クライアント チャレンジ・ターゲット情報を並べたデータに対してその鍵で HMAC-MD5 を計算した値が NTProofStr です。最終的な NTLMv2 応答はこの NTProofStr に先ほどのデータを連結したものであり、SessionBaseKey も応答の鍵と NTProofStr から導出されます[[9]](#ch32-ref-9)。式の中でパスワードが直接関わるのは最初の NT ハッシュだけなので、NT ハッシュを持つ者はパスワードを知らなくても応答を計算できます。これが pass-the-hash が成り立つ理由です（[2.5節](#ch32-weaknesses)）。NT ハッシュの生成と保存は、[第30章 2.1.1節](30-passwords-secrets.md#ch30-derived-values-nt)・[2.2節](30-passwords-secrets.md#ch30-ad-storage)にあります。

NTLM の版（LM、NTLMv1、NTLMv2）は、メッセージの流れが同じで、応答を計算する関数と、どの応答の欄を埋めるかだけが違います[[3]](#ch32-ref-3)。版はプロトコルの中で交渉されず、クライアントとサーバーにあらかじめ設定しておく必要があります[[9]](#ch32-ref-9)。この設定が LAN Manager 認証レベルです（[2.6節](#ch32-lm-levels)）。

さらに詳しく：[3.1 メッセージの項目とフラグ](#ch32-message-fields)

実機で確かめる：[4.5 3つのメッセージをパケットで確認する](#ch32-observe-packets)

<a id="ch32-pass-through" name="ch32-pass-through"></a>

### 2.3 ドメイン アカウントのパススルー認証

ドメイン アカウントの NT ハッシュは、リソースを持つサーバーにはありません。そこでサーバーは、ユーザー名、クライアントに送ったチャレンジ、クライアントから受け取った応答を DC に送り、DC がアカウントの NT ハッシュで応答を計算し直して照合します[[1]](#ch32-ref-1)[[4]](#ch32-ref-4)。この方式をパススルー認証と呼びます。

パススルー認証では、サーバーが Netlogon リモート プロトコル（MS-NRPC）で DC に問い合わせて検証を任せます[[13]](#ch32-ref-13)。DC は、検証に成功すると、利用者の情報を入れた検証情報（`NETLOGON_VALIDATION_SAM_INFO4`）を返し、その中の `UserSessionKey` に SessionBaseKey を入れてサーバーに渡します。アカウントが見つからなければ `STATUS_NO_SUCH_USER` を返し、ログオンは失敗します[[12]](#ch32-ref-12)。この通信は、コンピューターと DC の間のセキュアチャネルを通ります（[第29章 2.3.1節](29-trusts.md#ch29-tdo-and-trust-keys-3c06023)）。やり取りの順を[図32-6](#figure-32-ntlm-authentication-06)に示します。

<a id="figure-32-ntlm-authentication-06" name="figure-32-ntlm-authentication-06"></a>

![図32-6 パススルー認証のやり取り](../images/32-ntlm-authentication-06.png)

**図32-6**　パススルー認証のやり取り

[図32-6](#figure-32-ntlm-authentication-06)のとおり、パススルー認証ではリソースを持つサーバーがクライアントと DC の双方とやり取りします。クライアントとサーバーの間で3つのメッセージ（①〜③）を交わした後、サーバーが受け取った応答を DC へ渡し（④）、DC から検証情報と SessionBaseKey を受け取って（⑤）[アクセストークン](../GLOSSARY.md#term-access-token)を作ります。クライアントは DC と直接通信しないため、クライアントから DC への通信を追ってもこの認証の成否は分かりません。一方、サーバーからは新しいアクセストークンが必要になるたびに DC への問い合わせが発生します[[2]](#ch32-ref-2)。

ドメイン名の扱いは、Netlogon が決めます。サーバーは、AUTHENTICATE_MESSAGE のドメイン名を見て、どこで検証するかを振り分けます[[14]](#ch32-ref-14)（[図32-7](#figure-32-ntlm-authentication-07)）。

<a id="figure-32-ntlm-authentication-07" name="figure-32-ntlm-authentication-07"></a>

![図32-7 検証するドメインの選び方](../images/32-ntlm-authentication-07.png)

**図32-7**　検証するドメインの選び方

[図32-7](#figure-32-ntlm-authentication-07)の分岐では、受け取ったドメイン名が自分の SAM の名前と同じであれば、そのコンピューター自身で検証します。SAM の名前はドメインのメンバーではコンピューター名、DC ではドメイン名です。名前が信頼されたドメインのものならそのドメインへ要求を渡しますが、メンバー コンピューターは信頼の有無を自分で判断せず、常に自分のプライマリ ドメインへ転送して判断を任せます。どちらにも当てはまらない場合は、接続先のコンピューターのローカル アカウントとして、そのコンピューター自身の SAM で処理されます。Netlogon は存在しないドメイン、信頼されていないドメイン、打ち間違えたドメイン名を区別しません[[14]](#ch32-ref-14)。DC は [DC Locator](../GLOSSARY.md#term-dc-locator) で各信頼ドメインの DC を見つけて要求を中継します[[14]](#ch32-ref-14)。信頼を越える経路の全体は[第29章 3.2節](29-trusts.md#ch29-ntlm-trust-path)にあります。

さらに詳しく：[3.4 パススルー認証の保護](#ch32-pass-through-protection)

実機で確かめる：[4.3 DC で NTLM の資格情報の検証を確認する](#ch32-observe-4776)

<a id="ch32-local-accounts" name="ch32-local-accounts"></a>

### 2.4 ローカル アカウントとワークグループ

ローカル アカウントで別のコンピューターに接続すると、接続先のサーバーが、自分の SAM にある NT ハッシュで応答を検証します[[2]](#ch32-ref-2)[[4]](#ch32-ref-4)。この場合は DC が関わらず、パススルー認証もありません。ワークグループのコンピューターどうしの Windows の認証は、NTLM でなければ成り立ちません[[2]](#ch32-ref-2)。ドメインのアカウントとローカル アカウントで、検証場所と記録先の違いを[図32-8](#figure-32-ntlm-authentication-08)で比較します。

<a id="figure-32-ntlm-authentication-08" name="figure-32-ntlm-authentication-08"></a>

![図32-8 ドメイン アカウントとローカル アカウントの検証場所](../images/32-ntlm-authentication-08.png)

**図32-8**　ドメイン アカウントとローカル アカウントの検証場所

[図32-8](#figure-32-ntlm-authentication-08)のとおり、ドメイン アカウントとローカル アカウントでは、応答の検証場所・NT ハッシュの保管場所・資格情報検証イベント（4776）の記録先がすべて異なります。4776 は提示された資格情報に対して権限を持つコンピューターだけに記録されるため、ドメイン アカウントでは DC、ローカル アカウントでは接続先コンピューター自身に残ります[[29]](#ch32-ref-29)。ローカル アカウントによる NTLM は DC のログに現れないので、DC の 4776 を集めるだけでは環境全体の NTLM 利用を把握できません。

ローカル アカウントのネットワーク認証を Kerberos に置き換えるために、Microsoft は Local KDC を開発しています。Local KDC は、ローカルの対話型ログオンなどを対象にしていません[[37]](#ch32-ref-37)。MSV1_0 が SAM の情報と照合して確かめるローカルの対話型ログオンは、NTLM のネットワーク認証とは別の処理として残ります（[第33章 2.4節](33-interactive-logon.md#ch33-local-logon)）。

さらに詳しく：[3.6 NTLM を減らす計画と Microsoft の段階](#ch32-reduction-plan)

実機で確かめる：[4.9 メンバーサーバーのローカル アカウントのセキュリティ識別子（SID）を確認する](#ch32-observe-local-account-sid)

<a id="ch32-overview-risk" name="ch32-overview-risk"></a>
<a id="ch32-weaknesses" name="ch32-weaknesses"></a>

### 2.5 Kerberos と比べた NTLM の弱さ

NTLM はサーバーを認証せず、応答の計算に NT ハッシュだけがあれば足り、認証を接続先に結び付けないなど、Kerberos と異なる点があります。その1つ1つが、別の攻撃の成立条件になります。

| 比べる項目 | NTLM | Kerberos | 根拠と関連する節 |
| --- | --- | --- | --- |
| サーバーの認証 | クライアントだけを認証する。クライアントは、相手が正しいサーバーかを確かめない | AP_REP による相互認証で、サービスがチケットの鍵を持つことを確かめられる | [[15]](#ch32-ref-15)[[16]](#ch32-ref-16)[[36]](#ch32-ref-36)、[第31章 2.5.5節](31-kerberos.md#ch31-as-tgs-ap-exchanges-0b4d035) |
| 資格情報 | 応答の計算に要るのは NT ハッシュで、パスワードは要らない | チケットとセッション鍵を使う。長期鍵はパスワードから作るが、ネットワークではチケットを提示する | [[9]](#ch32-ref-9)[[14]](#ch32-ref-14)、[第31章 3.1節](31-kerberos.md#ch31-keys-and-kvno) |
| 接続先への結び付き | ターゲット名やチャネルバインディングは、アプリケーションが渡し、サーバーが検証したときだけ有効になる | [サービスチケット](../GLOSSARY.md#term-service-ticket)は SPN に宛てて発行され、そのサービスの鍵で保護される | [[7]](#ch32-ref-7)[[8]](#ch32-ref-8)[[18]](#ch32-ref-18)、[第31章 2.9.1節](31-kerberos.md#ch31-names-transport-and-time-35fe3df) |
| 推測の材料 | チャレンジと応答を受け取った者は、それを材料にパスワードの総当たりや解読を試せる | Kerberos にも、サービスチケットや AS 応答を材料にした推測がある | [[17]](#ch32-ref-17)、[第62章 3.2節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection) |
| 暗号 | AES や SHA-256 を使わない。完全性は CRC か MD5、暗号化は RC4、鍵は MD4 と DES から作る | AES の暗号化の種類を選べる。RC4 の既定は2026年に変わった | [[10]](#ch32-ref-10)、[第31章 2.13節](31-kerberos.md#ch31-encryption-basics)・[第31章 3.4節](31-kerberos.md#ch31-encryption-selection) |
| DC への依存 | 新しいアクセストークンが要るたびに、サーバーが DC に問い合わせる | 有効なチケットがあれば、サービスへの接続のたびに KDC を呼ばない | [[2]](#ch32-ref-2)、[第31章 2.5.10節](31-kerberos.md#ch31-as-tgs-ap-exchanges-7d347c4) |
| 委任（機能の違い） | サーバーは利用者のパスワードを受け取らないので、利用者として別のコンピューターへ接続できない。弱さというより、できることの違い | 制約付き委任と、リソースベースの制約付き委任で、許す後段を限定できる。制約のない委任は、それ自体が攻撃の対象になる | [[45]](#ch32-ref-45)[[43]](#ch32-ref-43)、[第62章 3.4節](62-security-attacks-defense-tier-model.md#ch62-delegation-and-policy)、[第31章 2.12節](31-kerberos.md#ch31-delegation-basics)・[第31章 3.6節](31-kerberos.md#ch31-delegation) |
| 監査 | DC の 4776 は接続元しか示さず、接続先は分からない。接続先は別のログを突き合わせる | DC の 4769 に、要求したサービスの名前が残る | [[29]](#ch32-ref-29)、[第31章 2.1.5節](31-kerberos.md#ch31-observe-kdc-audit-and-krbtgt) |
| 認可情報 | DC が検証情報を返し、サーバーがトークンを作る | チケットの特権属性証明書（PAC）に KDC の署名付きで入る | [[12]](#ch32-ref-12)、[第31章 2.7節](31-kerberos.md#ch31-pac-and-authorization) |

表の項目のうち、主な違いを[図32-9](#figure-32-ntlm-authentication-09)で比較します。

<a id="figure-32-ntlm-authentication-09" name="figure-32-ntlm-authentication-09"></a>

![図32-9 NTLM と Kerberos が守るものの違い](../images/32-ntlm-authentication-09.png)

**図32-9**　NTLM と Kerberos が守るものの違い

[図32-9](#figure-32-ntlm-authentication-09)から読み取れるように、相手の確認・資格情報の保護・接続先への結び付き・暗号・DC への問い合わせという5つの項目で比べると、NTLM は Kerberos が標準で備える保護の多くを既定では満たしていません。署名、Credential Guard、拡張保護、LM と NTLMv1 の排除といった緩和策はありますが、いずれも追加設定やアプリケーション側の対応が必要です。また、LM と NTLMv1 を排除して最も弱い応答をなくしても、NTLMv2 には依然として MD4、HMAC-MD5、RC4 が残ります[[10]](#ch32-ref-10)。

NTLM がサーバーを認証しないことは、ほかの弱さの前提になります。クライアントは相手を確かめないので、悪意のあるサーバーに誘導されても応答を送ってしまいます。SMB の NTLM ブロックの資料は、この機能が、クライアントをだまして悪意のあるサーバーへ NTLM の要求を送らせる手口を防ぎ、総当たり、解読、pass-the-hash への対策になると説明しています[[17]](#ch32-ref-17)。悪意のあるサーバーが受け取った応答は、これらの攻撃に使われます。受け取った応答を別のサーバーへそのまま渡すのがリレーで、元のクライアント自身へ返すのがリフレクションです[[15]](#ch32-ref-15)[[19]](#ch32-ref-19)。

応答の計算に NT ハッシュで足りることは、[図32-5](#figure-32-ntlm-authentication-05)の式から分かります。パスワードが長く複雑でも、取得された NT ハッシュの再利用は防げません（[第62章 3.1.2節](62-security-attacks-defense-tier-model.md#ch62-credential-protection-4453b22)）。Microsoft は、NTLM の MD4／MD5 の暗号が、pass-the-hash、総当たり、レインボー テーブルの攻撃を招くとしています[[16]](#ch32-ref-16)。

接続先への結び付きは、NTLMv2 の AUTHENTICATE_MESSAGE に入るターゲット名（`MsvAvTargetName`）とチャネルバインディングの値で補えます[[7]](#ch32-ref-7)。ただしこれは、クライアントのアプリケーションがターゲット名や TLS の情報を渡し、サーバーがそれを検証する設定のときだけ有効になります[[8]](#ch32-ref-8)[[18]](#ch32-ref-18)。Kerberos では、KDC が、要求された SPN を登録したアカウントの鍵でサービスチケットを暗号化します。そのため、アプリケーションが特別な設定をしなくても、別の鍵を使うサービスにそのチケットを流用することはできません（[第31章 2.9.1節](31-kerberos.md#ch31-names-transport-and-time-35fe3df)）。ただし、同じアカウントに登録された別の SPN のサービスは同じ鍵を使うので、この区別は鍵の単位です。TLS の上の Kerberos の認証では、チャネルバインディングトークン（[CBT](../GLOSSARY.md#term-ldap-channel-binding)）が通信路との結び付きを補います[[19]](#ch32-ref-19)。

これらの弱さが組み合わさるとどのような攻撃が成り立つかを、防御の対応とあわせて[図32-10](#figure-32-ntlm-authentication-10)に示します。

<a id="figure-32-ntlm-authentication-10" name="figure-32-ntlm-authentication-10"></a>

![図32-10 NTLM の弱さが招く攻撃と防ぐ設定](../images/32-ntlm-authentication-10.png)

**図32-10**　NTLM の弱さが招く攻撃と防ぐ設定

[図32-10](#figure-32-ntlm-authentication-10)のとおり、NTLM の弱さから生じる4つの攻撃条件には、それぞれ異なる防御設定が対応します。リレーには拡張保護と署名の強制が有効で、応答の推測には NTLMv2 の強制と SMB の NTLM ブロックが有効です。pass-the-hash には Credential Guard と [Protected Users](../GLOSSARY.md#term-protected-users)、NTLMv1 の弱い暗号には NTLMv1 の削除と LAN Manager 認証レベル 5 で対処します。ただし、どの対策も一部の経路しか閉じられないため、最終的には NTLM を使う場面そのものを減らす必要があります（[3.6節](#ch32-reduction-plan)）。

Kerberos にも弱点はあります。チケットの窃取（pass-the-ticket）、サービスチケットを材料にした推測（Kerberoasting）、[krbtgt](31-kerberos.md#ch31-keys-and-kvno-f4e10ed) の鍵が漏れた場合の偽造は、Kerberos に固有の問題です（[第62章 3.2節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection)）。NTLM を減らすことは、NTLM に固有の経路を閉じることであり、資格情報の保護や特権の分離の代わりにはなりません。

さらに詳しく：[3.3 リレーと拡張保護](#ch32-relay-epa)、[3.8 Protected Users と Credential Guard の影響](#ch32-protected-users-cg)

<a id="ch32-lm-levels" name="ch32-lm-levels"></a>

### 2.6 LM・NTLMv1・NTLMv2 と LAN Manager 認証レベル

LM の応答は、大文字と小文字を区別しない14文字までのパスワードを DES で処理した値から作られます[[14]](#ch32-ref-14)。NTLMv1 の応答は NT ハッシュから作られます[[14]](#ch32-ref-14)。MS-CHAPv2 も NTLMv1 と同じ応答の関数を使うため、弱い暗号を狙う同じ攻撃を受けます[[27]](#ch32-ref-27)。DC の LAN Manager 認証レベルを 5 に上げると NTLMv1 が拒否されるため、MS-CHAPv2 を使う VPN などの経路が残っていないかを事前に確認する必要があります[[53]](#ch32-ref-53)。NTLMv2 と LMv2 は、どちらも NT ハッシュから応答を作り、サーバーのチャレンジに加えてクライアント側のチャレンジを使います[[49]](#ch32-ref-49)。

LANMAN、NTLMv1、NTLMv2 を含む NTLM のすべての版は、2024年6月に非推奨になりました[[50]](#ch32-ref-50)。NTLMv1 は Windows 11 24H2 と Windows Server 2025 から削除されました[[25]](#ch32-ref-25)[[50]](#ch32-ref-50)。LANMAN と NTLMv2 は開発が止まった非推奨の機能で、NTLMv2 は動作を続けますが、将来のバージョンの Windows Server で削除される予定です[[26]](#ch32-ref-26)。NTLMv1 の暗号の部品は、MS-CHAPv2 のように同じ応答の関数を使う仕組みに残っています[[25]](#ch32-ref-25)[[27]](#ch32-ref-27)。

どの応答を送り、どの応答を受け付けるかは、「Network security: LAN Manager authentication level」のポリシーで決まります。レジストリの値は `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` の `LmCompatibilityLevel` です[[11]](#ch32-ref-11)[[23]](#ch32-ref-23)。Policy 構成サービスプロバイダー（CSP）は、この設定の既定値を 3 としています[[21]](#ch32-ref-21)。値ごとの動作の違いを[図32-11](#figure-32-ntlm-authentication-11)で比較します。

<a id="figure-32-ntlm-authentication-11" name="figure-32-ntlm-authentication-11"></a>

![図32-11 LAN Manager 認証レベルの 0〜5](../images/32-ntlm-authentication-11.png)

**図32-11**　LAN Manager 認証レベルの 0〜5

[図32-11](#figure-32-ntlm-authentication-11)のとおり、LAN Manager 認証レベル 0〜3 ではクライアントが送信する応答の種類だけが変わるため、DC は LM・NTLMv1・NTLMv2 の応答をすべて受け付けます。レベル 4 で DC が LM の応答を拒否するようになり、レベル 5 に上げて初めて LM と NTLMv1 の応答を拒否して NTLMv2 の応答だけを受け付けるようになります[[11]](#ch32-ref-11)[[21]](#ch32-ref-21)。クライアント側のレベルを上げても DC が古い応答を受け付けるかどうかは変わらないため、古い方式を止めるには DC 側のレベル設定が欠かせません。

1台のクライアントは、すべてのサーバーに同じ版を使います。接続先ごとに版を変える設定はありません[[22]](#ch32-ref-22)。また、セッション セキュリティの最低条件は、別のポリシー（[3.2節](#ch32-session-security)）で決めます。NTLMv1 を削除した OS で低いレベルを設定したときの動作は、資料に記載がありません。

NTLMv1 が残っていないかは、DC で成功したログオンのイベント 4624 の `Package Name (NTLM only)` で確かめます[[23]](#ch32-ref-23)。この欄の読み方には2つの注意があります。匿名のログオン（`ANONYMOUS LOGON`）は、鍵の材料がないために `NTLM V1` と記録されるので、版の調査では除きます[[23]](#ch32-ref-23)。拡張セッション セキュリティを使わない第三者のクライアントでは、実際には NTLMv2 の処理をしようとしていても、DC に NTLMv2 として届かず `NTLM V1` と記録される場合があります[[24]](#ch32-ref-24)。

<a id="ch32-observe-lm-level" name="ch32-observe-lm-level"></a>

#### 2.6.1 LAN Manager 認証レベルと NTLM の設定値の表示

LAN Manager 認証レベル（`LmCompatibilityLevel`）と、MSV1_0 配下の NTLM 設定値（[3.2節](#ch32-session-security)）は、レジストリに値がない場合 OS の既定値が使われます。ドメイン管理者の権限を持つ PowerShell でドメインコントローラーとメンバーサーバーの現在値を読み取るコマンドは次のとおりです。

```powershell
'dc01','srv01' | ForEach-Object {
  Invoke-Command -ComputerName $_ -ScriptBlock {
    $lsa = Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa'
    $msv = Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0'
    [pscustomobject]@{
      Computer                = $env:COMPUTERNAME
      LmCompatibilityLevel    = $lsa.LmCompatibilityLevel
      NtlmMinClientSec        = $msv.NtlmMinClientSec
      NtlmMinServerSec        = $msv.NtlmMinServerSec
      ClientAllowUnsignedNtlm = $msv.ClientAllowUnsignedNtlm
      ServerRequireNtlmSign   = $msv.ServerRequireNtlmSign
      BlockNtlmv1SSO          = $msv.BlockNtlmv1SSO
    }
  }
} | Format-Table -AutoSize
```

<a id="ch32-screen-verify-27-01" name="ch32-screen-verify-27-01"></a>

![画面32-1 DC とメンバーサーバーの LAN Manager 認証レベルと NTLM の設定値](../images/captures/VERIFY-32-01.png)

**画面32-1**　DC とメンバーサーバーの LAN Manager 認証レベルと NTLM の設定値

ドメインコントローラーとメンバーサーバーの設定を並べると、[画面32-1](#ch32-screen-verify-27-01)のように表示されます。`LmCompatibilityLevel` はどちらも空欄なので、OS の既定（レベル 3）で動きます。`NtlmMinClientSec` と `NtlmMinServerSec` はいずれも `536870912`（16進で `0x20000000`）で、128ビットの暗号化を要求する既定値です。`ClientAllowUnsignedNtlm`、`ServerRequireNtlmSign`、`BlockNtlmv1SSO` も空欄のため、明示のレジストリ値がなく各 OS・更新の既定どおりに動作します。

これらの設定を切り替えると、DC とサーバーが受け付ける NTLM 通信の範囲が次のように変わります。

| 設定と状態 | 起きる動作 | 確認できる結果・イベント |
| --- | --- | --- |
| `LmCompatibilityLevel` 未設定（既定 `3`） | クライアントは NTLMv2 のみ送信する。DC は LM／NTLMv1／NTLMv2 の応答を受け付ける。Windows Server 2025 と Windows 11 24H2 では NTLMv1 プロトコルが削除されたが[[25]](#ch32-ref-25)、DC が受け取った NTLMv1 の応答を検証しないことまでは公開資料に示されていないため、DC の版によらず `LmCompatibilityLevel = 5` で拒否を明示する | NTLMv1 の応答を受け付ける DC では、古いクライアントの NTLMv1 接続も通る（4624 の `Package Name` に `NTLM V1`） |
| `LmCompatibilityLevel = 5`（DC 側） | DC が LM と NTLMv1 を拒否し、NTLMv2 だけを受け付ける | NTLMv1 応答が DC の 4776 で `0xC000006D` として拒否される |
| `ServerRequireNtlmSign` 未設定（既定 `0`。2027年5月（予定）以降は既定でサーバーが署名を必須にする） | 署名あり・なしの両方の NTLM 接続を受け付ける | 署名なし接続も通る（Operational ログ `4022`／`4023` で `Session Key Status: Missing`） |
| `ServerRequireNtlmSign = 1` | サーバーが署名を提示しない NTLM クライアントを拒否する | 署名なし接続が `SEC_E_UNSUPPORTED_FUNCTION`（`0x80090302`）で失敗する |

本番から切り離した環境で `LmCompatibilityLevel` や `ServerRequireNtlmSign` のオン／オフを試すときは、`Set-ItemProperty` で値を設定して接続結果を比べたあと、`Remove-ItemProperty` で値を削除して既定状態へ戻してください。

さらに詳しく：[3.9 設定値・既定値・上限の一覧](#ch32-values)

<a id="ch32-overview-reduction" name="ch32-overview-reduction"></a>
<a id="ch32-audit-basics" name="ch32-audit-basics"></a>

### 2.7 監査と制限の基本

NTLM の記録は、クライアント、接続先のサーバー、DC に分かれて残ります。1つの記録だけでは、誰が、どこから、どこへ NTLM を使ったかがそろいません。各コンピューターに残る記録の対応を[図32-12](#figure-32-ntlm-authentication-12)に示します。

<a id="figure-32-ntlm-authentication-12" name="figure-32-ntlm-authentication-12"></a>

![図32-12 NTLM の記録が残る場所](../images/32-ntlm-authentication-12.png)

**図32-12**　NTLM の記録が残る場所

[図32-12](#figure-32-ntlm-authentication-12)のとおり、接続先のサーバーでは Security ログの 4624 がログオン セッションの作成を記録し、`Authentication Package` が `NTLM` であれば NTLM ログオンと判断できます[[28]](#ch32-ref-28)。DC の 4776 は NTLM での資格情報の検証ごとに記録されますが、接続元（`Source Workstation`）は分かっても接続先のサーバー名は分かりません[[29]](#ch32-ref-29)。

さらに、クライアント・サーバー・DC のそれぞれにある `Microsoft-Windows-NTLM/Operational` ログには、Restrict NTLM の監査を有効にしたときに 8001〜8004 が記録されます（[3.5節](#ch32-restrict-ntlm)）。同じログには、拡張 NTLM 監査によるクライアントの 4020・4021、サーバーの 4022・4023、DC の 4030〜4033 も記録されます（[3.2節](#ch32-session-security)・[3.6節](#ch32-reduction-plan)）[[55]](#ch32-ref-55)。DC の 8004 には接続先サーバーの名前（セキュアチャネルの名前）が含まれるため、4776 で欠けている接続先の情報を補えます[[32]](#ch32-ref-32)。

4624 の資料は、NTLM のログオンでは IP アドレスとポートの欄が埋まらない場合があるとしています[[28]](#ch32-ref-28)。そのため、接続元を特定するときは、4624 の `Workstation Name` と、クライアント側の記録を突き合わせます。

NTLM を止める方法は3つの層に分かれます。

| 層 | 止める単位 | 設定 |
| --- | --- | --- |
| 1 | プロトコルの版 | LAN Manager 認証レベル（[2.6節](#ch32-lm-levels)） |
| 2 | 役割（クライアントの送信、サーバーの受信、DC での検証） | Restrict NTLM のポリシー（3.5節） |
| 3 | プロトコルや機能 | SMB クライアントの NTLM ブロック（3.6節） |

どの層でも、止める前に同じ範囲を監査して、影響を受ける通信を見つけてください。Restrict NTLM の監査のポリシーは、止めるポリシーと同じ判定をして、拒否はせずに記録だけを残すように作られています[[30]](#ch32-ref-30)。

さらに詳しく：[3.5 Restrict NTLM ポリシーの詳細](#ch32-restrict-ntlm)

実機で確かめる：[4.2 メンバーサーバーで NTLM のログオンを確認する](#ch32-observe-4624)、[4.3 DC で NTLM の資格情報の検証を確認する](#ch32-observe-4776)、[4.6 NTLM の監査を有効にして Operational ログを確認する](#ch32-observe-ntlm-audit)

<a id="ch32-observations" name="ch32-observations"></a>

### 2.8 状態の確認に使う値とコマンド

次の表は、NTLM の利用状況や制限設定を調査するときに確認する値と記録を、確認方法と対応する節とあわせて並べたものです。

| 値・記録 | 何を示すか | 確認方法 | 説明と実例の節 |
| --- | --- | --- | --- |
| `LmCompatibilityLevel` | LAN Manager 認証レベル。クライアントが送る応答と、DC が受け付ける応答 | `Get-ItemProperty`（`HKLM\SYSTEM\CurrentControlSet\Control\Lsa`） | [2.6節](#ch32-lm-levels)、[2.6.1節](#ch32-observe-lm-level) |
| 4624 の `Authentication Package` と `Package Name (NTLM only)` | 接続先で作られたログオン セッションが NTLM か、NTLM のどの版か | イベントビューアー（接続先の Security ログ） | [2.7節](#ch32-audit-basics)、[4.2節](#ch32-observe-4624) |
| 4776 | アカウントを持つコンピューター（ドメイン アカウントなら DC）が NTLM で資格情報を検証した記録 | イベントビューアー（DC の Security ログ） | [2.7節](#ch32-audit-basics)、[4.3節](#ch32-observe-4776) |
| `Microsoft-Windows-NTLM/Operational` の 8001〜8004 | Restrict NTLM の監査で、止めたら拒否される NTLM の通信 | イベントビューアー（各コンピューター） | [3.5節](#ch32-restrict-ntlm)、[4.6節](#ch32-observe-ntlm-audit) |
| 同じログの 4020〜4023・4030〜4033 | NTLM の接続で交渉したフラグ、セッション鍵の有無、`Reason ID`、DC の転送検証詳細 | イベントビューアー（各コンピューター） | [3.2節](#ch32-session-security)、[3.6節](#ch32-reduction-plan)、[4.7節](#ch32-observe-signing) |
| System ログの Netlogon 5832〜5835 | 信頼や[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）を通る安全でないパススルー要求の拒否と許可 | イベントビューアー（DC の System ログ） | [3.4節](#ch32-pass-through-protection)、[4.10節](#ch32-diagnosis) |

<a id="ch32-details" name="ch32-details"></a>

## 3. 詳細：NTLM 認証を支えるメッセージ仕様・拡張保護・制限ポリシー

<a id="ch32-message-fields" name="ch32-message-fields"></a>

### 3.1 メッセージの項目とフラグ

前提：[2.2 3つのメッセージ](#ch32-three-messages)

3つのメッセージは、どれも `NegotiateFlags` の欄にフラグを持ち、送り手が対応する機能を伝えます[[6]](#ch32-ref-6)。主なフラグを次の表にまとめます。

| フラグ | 意味 |
| --- | --- |
| `NTLMSSP_NEGOTIATE_SIGN` | 署名のためのセッション鍵の交渉を求める。クライアントが送れば、サーバーは CHALLENGE_MESSAGE で返す |
| `NTLMSSP_NEGOTIATE_SEAL` | 機密性（暗号化）のためのセッション鍵の交渉を求める |
| `NTLMSSP_NEGOTIATE_ALWAYS_SIGN` | 署名の有無にかかわらずセッション鍵を作る。SIGN か SEAL があればそちらが優先される |
| `NTLMSSP_NEGOTIATE_KEY_EXCH` | 明示的な鍵交換を求める。完全性と機密性の保護を強めるので、使うべきとされる |
| `NTLMSSP_NEGOTIATE_EXTENDED_SESSIONSECURITY` | 拡張セッション セキュリティ。NTLMv1 に NTLMv2 と同じセッション セキュリティを使う。LM_KEY とは同時に使わない |
| `NTLMSSP_NEGOTIATE_TARGET_INFO` | CHALLENGE_MESSAGE の `TargetInfo` の欄に値があることを示す |
| `NTLMSSP_NEGOTIATE_128`、`NTLMSSP_NEGOTIATE_56` | 128ビット、56ビットのセッション鍵を求める |

CHALLENGE_MESSAGE の `TargetInfo` と、NTLMv2 の応答の中には、属性と値の組（AV_PAIR）の並びが入ります[[5]](#ch32-ref-5)。AUTHENTICATE_MESSAGE の主な構造と、保護に関わる AV_PAIR の関係を[図32-13](#figure-32-ntlm-authentication-13)に示します。

<a id="figure-32-ntlm-authentication-13" name="figure-32-ntlm-authentication-13"></a>

![図32-13 AUTHENTICATE_MESSAGE の欄と保護に関わる AV_PAIR](../images/32-ntlm-authentication-13.png)

**図32-13**　AUTHENTICATE\_MESSAGE の欄と保護に関わる AV\_PAIR

[図32-13](#figure-32-ntlm-authentication-13)の構造では、AUTHENTICATE_MESSAGE の NTLMv2 応答の中には複数の AV_PAIR が埋め込まれており、そのうち4つがリレー対策や改ざん検知に関わります。たとえば `MsvAvFlags` はメッセージ完全性コード（MIC）が計算されているかどうかを示し、サーバーは各 AV_PAIR と MIC をあわせて応答の正当性を検証します。それぞれの属性の意味と使い方は次のとおりです。

| 属性 | 意味と使い方 |
| --- | --- |
| `MsvAvTimestamp` | サーバーの時刻。CHALLENGE_MESSAGE に常に入り、クライアントはこれがあれば MIC を付けるべきとされます[[5]](#ch32-ref-5)[[7]](#ch32-ref-7) |
| `MsvAvFlags` | ビット 0x2 は、クライアントが MIC の欄で完全性を示したことを表します。ビット 0x4 は、ターゲットの SPN を信頼できない情報源から得たことを表します[[5]](#ch32-ref-5) |
| `MsvAvTargetName` | 接続先のサーバーの SPN です[[5]](#ch32-ref-5) |
| `MsvAvChannelBindings` | チャネルバインディングの値を MD5 で計算したハッシュです。すべて 0 の値は、チャネルバインディングがないことを表します[[5]](#ch32-ref-5) |

MIC は、3つのメッセージをつないだものを、交換したセッション鍵で HMAC-MD5 にかけた値です[[7]](#ch32-ref-7)。サーバーは、MIC があることが `MsvAvFlags` で示されていれば同じ値を計算して比べ、違えば認証を失敗させます[[8]](#ch32-ref-8)。MS-NLMP は、サーバーが MIC を必須にしないことを認めつつ、MIC を使わない実装はメッセージの改ざんに弱いと書いています[[10]](#ch32-ref-10)。MIC の検査を回避してメッセージの保護を外せた脆弱性（CVE-2019-1040）もあり、Defender for Identity はこれを狙った要求を検出します[[48]](#ch32-ref-48)。

サーバーは、アプリケーションがチャネルバインディングを渡していれば、AUTHENTICATE_MESSAGE の `MsvAvChannelBindings` と照合し、合わなければ `GSS_S_BAD_BINDINGS` を返します。アプリケーションがチャネルバインディングを必須にしていれば、値がない場合も拒否します[[8]](#ch32-ref-8)。クライアントの側は、アプリケーションが渡したターゲット名とチャネルバインディングを、AV_PAIR として応答に入れるべきとされています[[7]](#ch32-ref-7)。

署名か暗号化を使う NTLMv2 では、CHALLENGE_MESSAGE に `MsvAvNbComputerName` と `MsvAvNbDomainName` の両方がなければ、クライアントは `STATUS_LOGON_FAILURE` を返します[[7]](#ch32-ref-7)。この規則は、[3.2節](#ch32-session-security)の署名の既定の変更で、正しく実装されていない第三者の製品が失敗する原因になっています[[34]](#ch32-ref-34)。

さらに詳しく：[3.3 リレーと拡張保護](#ch32-relay-epa)

実機で確かめる：[4.5 3つのメッセージをパケットで確認する](#ch32-observe-packets)

<a id="ch32-session-security" name="ch32-session-security"></a>

### 3.2 セッション セキュリティと署名の既定の変更

前提：[2.2 3つのメッセージ](#ch32-three-messages)

NTLM は、認証のほかに、署名（完全性）と暗号化（機密性）のセッション セキュリティを提供できます[[3]](#ch32-ref-3)。署名と暗号化の鍵は、交換したセッション鍵から作られます[[7]](#ch32-ref-7)[[8]](#ch32-ref-8)。MS-NLMP は、セッション セキュリティを使う場合、クライアントはサーバーからの次のメッセージの完全性を検査したときに、サーバーが直接または間接にパスワードを知り得たことを検出できると書いています[[8]](#ch32-ref-8)。ドメイン アカウントでは、サーバーは SessionBaseKey を DC から受け取ります（[2.3節](#ch32-pass-through)）。

RPC を含む NTLM SSP のセッション セキュリティの最低条件は、クライアント向けとサーバー向けの2つのセキュリティ オプションで決めます。クライアント向けは「Network security: Minimum session security for NTLM SSP based (including secure RPC) clients」です。サーバー向けは「Network security: Minimum session security for NTLM SSP based (including secure RPC) servers」です。レジストリの値は `HKLM\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0` の `NtlmMinClientSec` と `NtlmMinServerSec` です[[22]](#ch32-ref-22)。0x20000000（128ビットの暗号化を要求）を設定すると、暗号化を使うのに128ビットを交渉できない接続は成り立ちません。0x00080000（NTLMv2 のセッション セキュリティを要求）では、NTLMv2 のセッション セキュリティを交渉できない接続が成り立ちません[[22]](#ch32-ref-22)。[Policy CSP](../GLOSSARY.md#term-policy-csp) は、クライアント向けとサーバー向けのどちらも、既定値を 536870912（0x20000000、128ビットの暗号化を要求）としています[[21]](#ch32-ref-21)。

署名に関わるフラグには、実際に署名するものと、署名の領域だけを確保するものがあります。`NTLMSSP_NEGOTIATE_SIGN`（0x10）は確立したセッション鍵で HMAC-MD5 の署名をするのに対し、`NTLMSSP_NEGOTIATE_ALWAYS_SIGN`（0x8000）は暗号の保護のない16バイトのゼロを埋める領域にすぎません[[34]](#ch32-ref-34)。SIGN には `NTLMSSP_NEGOTIATE_KEY_EXCH`（0x40000000）の鍵交換が要ります。従来は、完全性やリプレイの検出をアプリケーションが求めなければ、形だけの署名になっていました[[34]](#ch32-ref-34)。実際、2026年の更新を適用していない Windows 8〜Windows 11 と Windows Server 2012〜2025 は、アプリケーションが求めない限り、匿名でない接続の NEGOTIATE_MESSAGE に SIGN と KEY_EXCH を立てません[[11]](#ch32-ref-11)。

2026年11月10日以降の更新で、この既定が2段階で変わります[[34]](#ch32-ref-34)。切り替えの時期とクライアント・サーバー双方への影響を[図32-14](#figure-32-ntlm-authentication-14)に示します。

<a id="figure-32-ntlm-authentication-14" name="figure-32-ntlm-authentication-14"></a>

![図32-14 NTLM の署名の既定が変わる段階](../images/32-ntlm-authentication-14.png)

**図32-14**　NTLM の署名の既定が変わる段階

[図32-14](#figure-32-ntlm-authentication-14)では、まず 2026年11月10日の更新（①）でクライアントがすべての匿名でない NTLM 接続で署名を提示するようになり、この時点ではサーバーは署名あり・なしの両方を受け付けます。続いて 2027年5月（予定）の段階（②）から、サーバーが既定で署名を必須にします。署名を提示しないクライアントは、署名の強制を設定していない環境でも拒否されます[[34]](#ch32-ref-34)。対象は Windows 11（23H2〜26H2）、Windows 10 Enterprise LTSC 2021、Windows Server 2016〜2025 であり、セッション鍵を持たない匿名（ヌル セッション）やゲストの接続はどちらの段階でも対象外です[[34]](#ch32-ref-34)。Kerberos 認証も影響を受けません[[34]](#ch32-ref-34)。

署名しない接続は、`Microsoft-Windows-NTLM/Operational` ログのイベント 4020〜4023 で見つけます。拡張 NTLM 監査（KB5064479）ではクライアント側が 4020（情報）と 4021（警告）、サーバー側が 4022（情報）と 4023（警告）と定義されています[[55]](#ch32-ref-55)。Windows 11（ビルド 26300）と Windows Server 2025（ビルド 26100）でもこの対応で記録されます（[4.7節](#ch32-observe-signing)）。一方、KB5135557 の本文では 4022 をクライアント側、4023 をサーバー側と書いていますが[[34]](#ch32-ref-34)、いずれのイベントにも交渉したフラグとセッション鍵の状態（`Present` か `Missing`）が入るため、4020〜4023 をまとめて確認します。

フラグに 0x10 がなく、セッション鍵が `Missing` の匿名でない接続は、対応が要る接続です。`ServerRequireNtlmSign = 1` を設定した場合と、2027年5月（予定）以降の既定では、署名を提示しないクライアントのこうした接続が拒否対象になります。署名する接続もしない接続も警告レベルで記録される場合があるため、レベルだけで絞り込まず、フラグの値とセッション鍵の状態を見て判断します[[34]](#ch32-ref-34)。

クライアント側の 4021 には NTLM の試行と接続先の情報も記録され、ターゲット情報が `Not Found` の場合は、正しく実装されていない製品を示すことがあります[[34]](#ch32-ref-34)。これらのイベントの前提となる NTLM の拡張監査は、Windows Server 2019 以降と Windows 11 24H2 以降で利用できます（[3.6節](#ch32-reduction-plan)）[[34]](#ch32-ref-34)[[55]](#ch32-ref-55)。

KB5135557 には、2026年11月20日に既知の問題が加わりました。一部の第三者の認証プロキシ、SSO の製品、アプリケーションのパッケージ化の道具は NTLM を正しく実装しておらず、CHALLENGE_MESSAGE で TargetInfo のフラグを立てながら、TargetInfo の欄を空で返します。署名か暗号化を使う NTLMv2 では `MsvAvNbComputerName` と `MsvAvNbDomainName` が必要なので、こうした製品との認証は `STATUS_LOGON_FAILURE` で失敗します（[3.1節](#ch32-message-fields)）。KB は、パケットで空のターゲット情報を確かめるか、4021 の `Not Found` で見つけることを勧めています。対処は、一時的に `ClientAllowUnsignedNtlm` を 1 にし、その間に Kerberos を使えるかを調べるか、ベンダーに仕様に沿った更新を求めることです[[34]](#ch32-ref-34)。

KB5135557 は、2つのレジストリの値を示しています。どちらも `HKLM\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0` の REG_DWORD で、既定は 0 です[[34]](#ch32-ref-34)。

| 値 | 0（既定） | 1 |
| --- | --- | --- |
| `ClientAllowUnsignedNtlm` | クライアントが匿名でない接続で SIGN を提示する | クライアントが SIGN を提示しない。互換性のための一時的な回避策 |
| `ServerRequireNtlmSign` | サーバーが署名する接続としない接続の両方を受け付ける。2027年5月（予定）以降の既定は、サーバーが署名を必須にする | サーバーが署名しないクライアントを拒否する。再起動は不要 |

KB5135557 は、監査で署名しない接続がなくなったら、2027年5月の強制より前に `ServerRequireNtlmSign` を 1 にして署名を強制することを勧めています。Microsoft は将来これらの値を削除する可能性があるとしています[[34]](#ch32-ref-34)。署名に使うセッション鍵を確立することは、リレーの危険を減らすと説明されています[[34]](#ch32-ref-34)。

さらに詳しく：[3.9 設定値・既定値・上限の一覧](#ch32-values)

実機で確かめる：[4.7 NTLM の署名の状態をイベントで確認する](#ch32-observe-signing)

<a id="ch32-relay-epa" name="ch32-relay-epa"></a>

### 3.3 リレーと拡張保護

前提：[2.5 Kerberos と比べた NTLM の弱さ](#ch32-weaknesses)

リレーでは、中継する側が、クライアントの認証の交換を受け取り、それを別の受信サービスへ渡します。NTLM はサーバーを認証せず、既定では認証を特定の接続に結び付けないので、中継された交換を受信サービスが正規のものと区別できません[[19]](#ch32-ref-19)。中継の流れと拡張保護が認証を止める仕組みを[図32-15](#figure-32-ntlm-authentication-15)に示します。

<a id="figure-32-ntlm-authentication-15" name="figure-32-ntlm-authentication-15"></a>

![図32-15 リレーと、拡張保護が止める場所](../images/32-ntlm-authentication-15.png)

**図32-15**　リレーと、拡張保護が止める場所

[図32-15](#figure-32-ntlm-authentication-15)が示すように、中継する側は受信サービスが生成したチャレンジをそのままクライアントへ渡し、クライアントはそのチャレンジに対する応答を、自分が接続先だと思っている相手（中継する側）へ AUTHENTICATE_MESSAGE で返します（①）[[48]](#ch32-ref-48)。中継する側はその応答をそのまま受信サービスへ転送します（②）。ここで受信サービスが拡張保護の検査を行っていれば、リレーを止められます。止められるのは、応答の値が受信サービス自身の値と一致しないからです[[18]](#ch32-ref-18)[[19]](#ch32-ref-19)。

- サービス バインディング：応答に含まれるターゲット名が、中継する側の SPN になっていて、受信サービス自身の SPN と一致しない
- チャネルバインディング：応答に含まれる CBT が、クライアントと中継する側の間の TLS に結び付く値で、受信サービスとの TLS と一致しない

どちらかを検証していれば転送された認証は拒否されますが、検査しない受信サービスでは中継された認証がそのまま成立してしまいます。

この保護の仕組みを拡張保護（Extended Protection for Authentication、EPA）と呼びます。EPA は2つの情報を使います[[18]](#ch32-ref-18)。

- チャネルバインディング：外側の TLS などの安全な通信路の性質を、認証に結び付ける仕組みです。クライアントとサーバーがそれぞれ同じ値（チャネルバインディングトークン、CBT）を求め、認証の中で改ざんできない形で運びます。TLS がある場合にだけ使えます。
- サービス バインディング：クライアントが認証しようとしている相手の SPN です。値は公開されてよいものですが、通信中に挿入、削除、変更できないように保護して運びます。

更新されたクライアントは、対応するすべての認証プロトコルにこの2つを渡し、正しく設定されたサーバーは一致しない認証を拒否します。古いクライアントを受け付けるかどうかはポリシーで選べ、受け付ける構成を「部分的な強化」と呼びます[[18]](#ch32-ref-18)。NTLM の側では、これが [3.1節](#ch32-message-fields)の `MsvAvTargetName` と `MsvAvChannelBindings` に当たります。CBT に対応したクライアントが、CBT を正しく扱えない Windows 以外のサーバーやプロキシで失敗する例もあります[[20]](#ch32-ref-20)。

何がリレーを止めるかは、受信するプロトコルによって違います。

| 受信するプロトコル | リレーを止める主な保護 | 詳しい説明 |
| --- | --- | --- |
| SMB | 署名。署名は送り手と受け手の身元も確かめ、リレーを防ぐ | [[46]](#ch32-ref-46)、[第62章 3.3節](62-security-attacks-defense-tier-model.md#ch62-ntlm-protection) |
| TLS と [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）を使う LDAP | チャネルバインディング。CBT の検証がなければ NTLM のリレーに弱い | [[19]](#ch32-ref-19)、[第18章 2.4節](18-ldap-security.md#ch18-channel-binding) |
| TLS を使わない LDAP（SASL） | LDAP の資料は、NTLM では署名も暗号化（sealing）もリレーを防がないと整理している | [[19]](#ch32-ref-19)、[第18章 2.6節](18-ldap-security.md#ch18-protection-combinations) |
| HTTP（IIS など。[Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）の Web 登録を含む） | 拡張保護（CBT とサービス バインディング）と HTTPS | [[18]](#ch32-ref-18)、[第57章 3.3.2節](57-certificate-services.md#ch57-transport-permissions-299afb4)、[第62章 3.3節](62-security-attacks-defense-tier-model.md#ch62-ntlm-protection) |

LDAP のチャネルバインディングは、主に NTLM のリレーを防ぐための保護で、TLS と SASL を組み合わせたバインドにだけ適用されます。TLS 上のシンプル バインドは対象外です[[19]](#ch32-ref-19)。Kerberos は相互認証とリプレイの検出でリレーの危険を減らしますが、TLS 上の Kerberos の SASL バインドにも CBT は適用されます[[19]](#ch32-ref-19)。

リレーの多くは、認証を引き起こされたクライアントから始まります。SMB クライアントの NTLM ブロック（[3.6節](#ch32-reduction-plan)）は、クライアントが悪意のあるサーバーへ NTLM を送らないようにするので、送る側から経路を閉じます[[17]](#ch32-ref-17)。受信する側の保護と送る側の制限は、閉じる経路が別なので、両方を併せて使ってください。強制認証（coerced authentication）による NTLM リレーの具体的な攻撃手順と、認証のきっかけを減らす設計は、[第62章 3.3節](62-security-attacks-defense-tier-model.md#ch62-ntlm-protection)にあります。

<a id="ch32-observe-smb-auth-rate-limiter" name="ch32-observe-smb-auth-rate-limiter"></a>
<a id="ch32-observe-smb-signing-config" name="ch32-observe-smb-signing-config"></a>

#### 3.3.1 SMB の署名設定と認証レート リミッターの表示

NTLM リレーを防ぐ SMB の署名は、`RequireSecuritySignature` で要求するかどうかを決めます。`EnableSecuritySignature` は SMB 2 以降では無視されます[[46]](#ch32-ref-46)。Windows Server 2025 と Windows 11 24H2 以降には、SMB 認証レート リミッターの遅延設定（`InvalidAuthenticationDelayTimeInMs`、[3.6節](#ch32-reduction-plan)）もあります。どちらも PowerShell の SMB 構成コマンドレットで表示できます。

```powershell
# 送信側（SMB クライアント）の署名設定とゲストログオン・NTLM ブロック設定を確認する
Get-SmbClientConfiguration |
    Select-Object EnableSecuritySignature, RequireSecuritySignature, EnableInsecureGuestLogons, BlockNTLM |
    Format-List

# DC（dc01）の管理者 PowerShell で受信側（SMB サーバー）の署名設定と認証レート リミッターを確認する（画面32-2）
Get-SmbServerConfiguration |
    Select-Object EnableSMB1Protocol, EnableSMB2Protocol, RequireSecuritySignature, EncryptData,
                  BlockNTLM, InvalidAuthenticationDelayTimeInMs |
    Format-List
```

<a id="ch32-screen-verify-27-14" name="ch32-screen-verify-27-14"></a>

![画面32-2 DC で確認した Get-SmbServerConfiguration の署名設定と認証レート リミッター](../images/captures/VERIFY-32-14.png)

**画面32-2**　DC で確認した Get-SmbServerConfiguration の署名設定と認証レート リミッター

Windows Server 2025 のドメインコントローラーで `Get-SmbServerConfiguration` を実行した[画面32-2](#ch32-screen-verify-27-14)では、SMBv1 が無効（`EnableSMB1Protocol: False`）、SMBv2 以降が有効（`EnableSMB2Protocol: True`）になっています。あわせて、受信側の署名必須化（`RequireSecuritySignature`）が `True`、SMB 認証レート リミッターの `InvalidAuthenticationDelayTimeInMs` が既定の `2000`（2秒）です。コードで併記した `BlockNTLM` は、クライアント側の `Get-SmbClientConfiguration` にあるプロパティのため、サーバー側の出力では値が空です。

SMB 署名の既定値はコンピューターの役割によって異なります。Windows 11 24H2（Enterprise／Pro／Education）やドメインコントローラーでは、送受信ともに `RequireSecuritySignature` が既定で `True` です。一方、DC 以外の Windows Server 2025 メンバーサーバーでは送信側（`Get-SmbClientConfiguration`）だけが既定で `True` で、受信側（`Get-SmbServerConfiguration`）は既定で `False` です[[46]](#ch32-ref-46)[[56]](#ch32-ref-56)。

メンバーサーバーへの NTLM リレーを防ぐには、サーバー側でも `RequireSecuritySignature` を `True` に設定し、クライアント側で `EnableInsecureGuestLogons` が `False` であることも確かめてください。設定のオン／オフによる動作の差は次のとおりです。

| 設定と状態 | 起きる動作 | 確認できる結果 |
| --- | --- | --- |
| `RequireSecuritySignature = $true`（オン） | 署名しない SMB 接続や中継された NTLM リレーを拒否する | 署名なしの古いクライアントやリレー試行が接続確立で拒否される |
| `RequireSecuritySignature = $false`（オフ） | 相手が署名を求めない場合、署名なしの SMB セッションが成立する | パケット上で SMB2 署名フラグが立たず、NTLM リレーを受けやすい状態になる |
| `InvalidAuthenticationDelayTimeInMs = 2000`（既定オン） | NTLM／PKU2U 認証が失敗するたびにサーバーが2秒の遅延を入れる | 誤パスワード連続試行の応答が 1回ごとに約2秒遅くなり、総当たりを抑えられる |
| `InvalidAuthenticationDelayTimeInMs = 0`（オフ） | 失敗時の待機を入れず即座に応答を返す | 誤パスワード試行が遅延なく連続実行できる |

本番から切り離した環境で認証レート リミッターの差を確かめるときは、`Set-SmbServerConfiguration -InvalidAuthenticationDelayTimeInMs 0 -Force` と `2000` を切り替えて誤パスワード接続の所要時間を比べ、確認後に既定の `2000` へ戻してください[[54]](#ch32-ref-54)。

さらに詳しく：[3.5 Restrict NTLM ポリシーの詳細](#ch32-restrict-ntlm)

<a id="ch32-pass-through-protection" name="ch32-pass-through-protection"></a>

### 3.4 パススルー認証の保護

前提：[2.3 ドメイン アカウントのパススルー認証](#ch32-pass-through)

パススルー認証は、信頼や RODC を通っても DC に届きます。2022年1月11日以降の更新（CVE-2022-21857 の対策）で、DC は、信頼する側のドメインからドメインの信頼や[フォレスト](../GLOSSARY.md#term-forest)の信頼を通って届く要求と、RODC がセキュアチャネルで転送する要求に、新しい検査をするようになりました[[35]](#ch32-ref-35)。検査の内容は次の3つです。

- ドメインの信頼を通る要求は、信頼する側のドメインと同じドメイン名を使います。
- フォレストの信頼を通る要求は、信頼する側のフォレストに属し、ほかのフォレストと名前が衝突しないドメイン名を使います。
- RODC が転送する要求は、その RODC が秘密のキャッシュを許可されたクライアントの名前を使います。

フォレストの信頼の検査のために、各フォレストのルート ドメインのプライマリ ドメインコントローラー（PDC）が、8時間ごとに信頼する側のフォレストのドメイン名を LDAP で問い合わせ、信頼ドメイン オブジェクト（TDO）の `msDS-TrustForestTrustInfo` に保存します。これを信頼のスキャンと呼びます。信頼する側のフォレストが、信頼される側の PDC からの問い合わせを許さないと、NTLM のリレーの危険が残ると KB5010576 は書いています[[35]](#ch32-ref-35)。

検査の結果は DC の System ログに記録されます。既定では Netlogon がイベントを間引くので、1日に1回の集計だけが残ります[[35]](#ch32-ref-35)。

| イベント | 意味 |
| --- | --- |
| 5832 | 管理者が設定した除外のために、本来は拒否される安全でないパススルー要求を許可した数 |
| 5833 | 安全でないパススルー要求を拒否した数 |
| 5834 | 除外のために許可した個々の要求（間引きを止めたときだけ） |
| 5835 | 拒否した個々の要求（間引きを止めたときだけ） |
| LSA の 6148〜6153 | PDC の信頼のスキャンの成功、失敗、管理者による実行の結果 |

個々の要求を記録するには、`HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` に REG_DWORD の `ThrottleNTLMPassThroughAuthEvents` を作って 0 にします。再起動は不要で、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）では制御されません[[35]](#ch32-ref-35)。

パススルー認証に使う Netlogon の RPC そのものには、CVE-2020-1472 と CVE-2022-38023 の対策として sealing が要求されます（[第29章 2.3.1節](29-trusts.md#ch29-tdo-and-trust-keys-3c06023)）。パススルー認証の同時処理が DC の負荷になる問題は、[第69章 2.4.1節](69-performance-resource-consumption.md#ch69-authentication-load-4e0c15a)にあり、Netlogon の `MaxConcurrentApi` で同時処理数を調整する手順も公開されています[[52]](#ch32-ref-52)。

<a id="ch32-observe-nltest-all-trusts-scan" name="ch32-observe-nltest-all-trusts-scan"></a>

#### 3.4.1 ドメインおよびフォレストの信頼一覧の表示

Netlogon が NTLM パススルー認証を転送し得るフォレスト内およびフォレスト間の[信頼関係](../GLOSSARY.md#term-ad-trust)と属性は、クライアントやメンバーサーバーから `nltest /domain_trusts /all_trusts` を実行して一覧表示できます（[2.3節](#ch32-pass-through)）。

```powershell
nltest /domain_trusts /all_trusts
```

<a id="ch32-screen-verify-27-18" name="ch32-screen-verify-27-18"></a>

![画面32-3 クライアント端末で実行した nltest /domain_trusts /all_trusts 出力](../images/captures/VERIFY-32-18.png)

**画面32-3**　クライアント端末で実行した nltest /domain_trusts /all_trusts 出力

[画面32-3](#ch32-screen-verify-27-18)では、プライマリ ドメイン（`Forest Tree Root`）に加えて、同一フォレスト内の子ドメイン（`withinforest`、双方向）と、別フォレスト `contoso.net` への[フォレスト信頼](../GLOSSARY.md#term-forest-trust)（`foresttrans`、`Direct Outbound`＝自フォレストが信頼する側）が列挙されています。信頼する側のドメインから届く NTLM パススルー認証には、信頼される側（アカウント側）の DC で CVE-2022-21857 のドメイン名・フォレスト名検査が働きます。

フォレスト信頼のスキャンは、受信（Inbound）または双方向のフォレスト信頼を持つ側のルート ドメインの PDC が8時間ごとに実行します。`Direct Outbound` の例では、信頼される `contoso.net` 側の PDC が、信頼する側のフォレストをスキャンします[[35]](#ch32-ref-35)。

信頼を越えるアカウントだけ NTLM 認証が拒否されるときは、この信頼一覧でどちらが信頼される側（アカウント側）かを確かめ、アカウント側ドメインの DC の System ログ（Netlogon `5832`〜`5835` およびルート PDC の LSA `6148`〜`6153`）を突き合わせてください。

実機で確かめる：[4.10 NTLM の失敗を調べる順序](#ch32-diagnosis)

<a id="ch32-restrict-ntlm" name="ch32-restrict-ntlm"></a>

### 3.5 Restrict NTLM ポリシーの詳細

前提：[2.7 監査と制限の基本](#ch32-audit-basics)

Restrict NTLM のポリシーは、「Computer Configuration > Windows Settings > Security Settings > Local Policies > Security Options」にある7つの設定です。2つが監査、2つが例外、3つが役割ごとの許可と拒否です[[31]](#ch32-ref-31)。役割ごとに適用されるポリシーと監査イベントの対応を[図32-16](#figure-32-ntlm-authentication-16)に示します。

<a id="figure-32-ntlm-authentication-16" name="figure-32-ntlm-authentication-16"></a>

![図32-16 Restrict NTLM のポリシーと役割](../images/32-ntlm-authentication-16.png)

**図32-16**　Restrict NTLM のポリシーと役割

[図32-16](#figure-32-ntlm-authentication-16)から分かるとおり、Restrict NTLM のポリシーは通信の役割ごとに適用先が分かれます。クライアントでは送信（Outgoing）、サーバーでは受信（Incoming）、DC ではドメイン内の検証（in this domain）を制御し、例外の一覧を指定できるのはクライアントと DC だけでサーバーにはありません[[31]](#ch32-ref-31)。それぞれの役割で監査を有効にすると、対応する NTLM/Operational イベントが各コンピューターに記録されます[[32]](#ch32-ref-32)。

各ポリシーの値は次のとおりです。

| ポリシー（Network security: Restrict NTLM:） | 置く場所 | 値 |
| --- | --- | --- |
| Outgoing NTLM traffic to remote servers | クライアント | Allow all（既定、0）、Audit all（1）、Deny all（2）（`RestrictSendingNTLMTraffic` の実値は 0／1／2）[[21]](#ch32-ref-21) |
| Incoming NTLM traffic | サーバー | Allow all（既定）、Deny all domain accounts（ローカル アカウントは許可）、Deny all accounts[[21]](#ch32-ref-21) |
| Audit Incoming NTLM Traffic | サーバー | Disable（既定）、Enable auditing for domain accounts、Enable auditing for all accounts[[21]](#ch32-ref-21) |
| NTLM authentication in this domain | DC | Deny for domain accounts to domain servers、Deny for domain servers、Deny for domain accounts など[[30]](#ch32-ref-30) |
| Audit NTLM authentication in this domain | DC | Disable、Enable for domain accounts to domain servers、Enable for domain accounts、Enable for domain servers、Enable all[[30]](#ch32-ref-30) |
| Add remote server exceptions for NTLM authentication | クライアント | 完全修飾ドメイン名（FQDN）か NetBIOS 名を1行に1つ。`*` を使える[[21]](#ch32-ref-21) |
| Add server exceptions in this domain | DC | 例外にするサーバーの一覧[[31]](#ch32-ref-31) |

送信の例外の一覧には、アプリケーションが使う名前を書きます。すべてのアプリケーションを例外にするには、同じサーバーを FQDN と NetBIOS 名の両方で書きます[[21]](#ch32-ref-21)。ドメインの監査のポリシーを DC に置くと、その DC への認証の通信だけが記録されます[[30]](#ch32-ref-30)。レジストリでは、クライアント・サーバー向けの `RestrictSendingNTLMTraffic`、`RestrictReceivingNTLMTraffic`、`AuditReceivingNTLMTraffic` と例外リスト `ClientAllowedNTLMServers` が `HKLM\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0` に格納されます。DC 向けの `AuditNTLMInDomain`、`RestrictNTLMInDomain` と例外リスト `DCAllowedNTLMServers` は `HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` に格納されます[[21]](#ch32-ref-21)[[30]](#ch32-ref-30)[[31]](#ch32-ref-31)。

監査のイベントは、各コンピューターの `Microsoft-Windows-NTLM/Operational` に記録されます[[21]](#ch32-ref-21)[[30]](#ch32-ref-30)。次のイベントを突き合わせると、1つの接続をたどれます[[32]](#ch32-ref-32)。

| イベント | 記録される場所 | 主な内容 |
| --- | --- | --- |
| 8001 | クライアント | 拒否されるはずの送信の NTLM の監査。接続先（例：`HTTP/<IP アドレス>`）、提示したユーザー、クライアントのプロセスの名前と PID |
| 8002 | 接続先のサーバー | 拒否されるはずの受信の NTLM の監査。受信の制限を有効にした場合に遮断される認証要求が対象 |
| 8003 | 接続先のメンバーサーバー | ドメインで拒否されるはずの NTLM の監査。ユーザー、ドメイン、ワークステーション、ログオンの種類 |
| 8004 | DC | DC への NTLM 認証の監査。セキュアチャネルの名前（接続先のサーバー）、ユーザー、ワークステーション |

SMB を通る認証は、カーネル モードのリダイレクターが呼ぶので、プロセスが PID 4（SYSTEM）としか記録されません。その場合、このイベントだけでは呼び出し元のアプリケーションを特定できません[[32]](#ch32-ref-32)。8004 は、Defender for Identity が NTLM の認証の活動に接続先の情報を補うために使うイベントでもあります[[33]](#ch32-ref-33)。

拒否のポリシーを有効にすると、DC は `STATUS_NTLM_BLOCKED` を返し、サーバーはアプリケーションに `STATUS_NOT_SUPPORTED` を返します[[9]](#ch32-ref-9)。サーバー自身が受信を止めたときも、サーバーは `STATUS_NOT_SUPPORTED` を返します[[8]](#ch32-ref-8)。たとえば、DC の「Incoming NTLM traffic」を誤って「Deny all accounts」にすると、ドメイン参加が状態コード 0x32（`ERROR_NOT_SUPPORTED`）で失敗します。参加しようとするクライアントが DC と SMB のセッションを確立する最初の段階で、DC が NTLM の認証を受け付けず、SMB の SESSION SETUP に `STATUS_NOT_SUPPORTED` を返すためです[[31]](#ch32-ref-31)。監査で影響を確かめないまま拒否に進むと、このような障害が起きます。

Windows 11 24H2 以降では、Policy CSP に NTLM の新しい制御も加わっています[[39]](#ch32-ref-39)。

| 設定 | 動き |
| --- | --- |
| `BlockAll` | すべての送信の NTLM を止める |
| `BlockDomainAccountSSO` | 対話型ログオンしたドメイン アカウントの、NTLM での SSO を止める |
| `EnforceMachineBinding` | クライアントが指定した SPN のホスト部分と、NTLM のサーバーが返した名前を照合する |
| `EnhancedMachineBlockingAllowList` | 上の3つの例外を SPN で指定する |

最初の3つは、どれも無効、監査、有効を選べます[[39]](#ch32-ref-39)。Microsoft は、ブロックのポリシーを1つの制御にまとめる作業を進めているとしており、詳細はまだ公開されていません[[37]](#ch32-ref-37)。

<a id="ch32-observe-ntlm-audit-restrict-keys" name="ch32-observe-ntlm-audit-restrict-keys"></a>
<a id="ch32-observe-restrict-ntlm-registry" name="ch32-observe-restrict-ntlm-registry"></a>

#### 3.5.1 Restrict NTLM のレジストリ値の表示

Restrict NTLM の GPO から反映された値は、クライアントやサーバー側の `Control\Lsa\MSV1_0`（送信・受信の監査と制限）と、DC 側の `Services\Netlogon\Parameters`（ドメイン内 NTLM 認証の監査と制限）のレジストリで確認できます。

```powershell
# クライアントまたはメンバー サーバーで MSV1_0 配下の値を確認する（画面32-4）
Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0' -ErrorAction SilentlyContinue |
    Select-Object RestrictSendingNTLMTraffic, RestrictReceivingNTLMTraffic, AuditReceivingNTLMTraffic |
    Format-List
```

```powershell
# DC で Netlogon\Parameters 配下のドメイン単位の値を確認する
Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters' -ErrorAction SilentlyContinue |
    Select-Object AuditNTLMInDomain, RestrictNTLMInDomain |
    Format-List
```

<a id="ch32-screen-verify-27-11" name="ch32-screen-verify-27-11"></a>
<a id="ch32-screen-verify-27-17" name="ch32-screen-verify-27-17"></a>

![画面32-4 MSV1_0 の Restrict NTLM 関連レジストリ値の確認](../images/captures/VERIFY-32-17.png)

**画面32-4**　MSV1_0 の Restrict NTLM 関連レジストリ値の確認

メンバーサーバーで `MSV1_0` 配下を確認した[画面32-4](#ch32-screen-verify-27-17)では、3つの値がいずれも空欄（未構成＝既定で許可・監査オフ）になっています。既定の DC で2つ目のコマンドを実行し、`Netlogon\Parameters` の `AuditNTLMInDomain`・`RestrictNTLMInDomain` を確認した場合も、同様に空欄です。GPO で監査または制限を有効にした前後の値と動作の違いは次のとおりです。

| レジストリ値（キー） | オフ（未構成・`0`） | 監査オン | 制限オン（拒否） |
| --- | --- | --- | --- |
| `RestrictSendingNTLMTraffic`（`MSV1_0`） | すべての送信 NTLM を許可 | `1`（Audit all）で `8001` を記録 | `2`（Deny all）で例外以外の送信 NTLM を遮断 |
| `AuditReceivingNTLMTraffic` / `RestrictReceivingNTLMTraffic`（`MSV1_0`） | 受信監査オフ／すべて許可 | `Audit=1` または `2` で `8002`・`8003` を記録 | `Restrict=1` または `2` でサーバー受信を拒否（`STATUS_NOT_SUPPORTED`） |
| `AuditNTLMInDomain` / `RestrictNTLMInDomain`（`Netlogon\Parameters`） | ドメイン監査オフ／すべて許可 | `Audit=7`（Enable all）などで DC に `8004` を記録 | `Restrict` 有効化で DC が `STATUS_NTLM_BLOCKED` を返す |

さらに詳しく：[3.9 設定値・既定値・上限の一覧](#ch32-values)

実機で確かめる：[4.6 NTLM の監査を有効にして Operational ログを確認する](#ch32-observe-ntlm-audit)

<a id="ch32-reduction-plan" name="ch32-reduction-plan"></a>

### 3.6 NTLM を減らす計画と Microsoft の段階

前提：[2.7 監査と制限の基本](#ch32-audit-basics)

Microsoft は、NTLM を非推奨と位置付けたうえで、段階を追って既定で無効にする計画を2026年1月に公表しました[[36]](#ch32-ref-36)。2026年11月24日の時点での各段階と、すでに製品で使える削減機能を[図32-17](#figure-32-ntlm-authentication-17)に示します。

<a id="figure-32-ntlm-authentication-17" name="figure-32-ntlm-authentication-17"></a>

![図32-17 NTLM を減らす段階と、いま使える機能](../images/32-ntlm-authentication-17.png)

**図32-17**　NTLM を減らす段階と、いま使える機能

[図32-17](#figure-32-ntlm-authentication-17)のとおり、Microsoft の移行計画は拡張監査の提供から代替手段の導入、将来の既定無効化へと3段階で進みます。NTLMv1 の削除や SMB 側のブロック・レート制限といった削減機能は、すでに現行製品へ組み込まれています。

- 第1段階：拡張された NTLM の監査で、どこで、なぜ NTLM が使われているかを記録します。Windows Server 2025 と Windows 11 24H2 以降で使えます[[36]](#ch32-ref-36)。
- 第2段階（2026年後半）：IAKerb と Local KDC の提供と、Windows の主要な部品が Kerberos を先に交渉するようにする変更です[[36]](#ch32-ref-36)。
- 第3段階：次の主要なバージョンの Windows Server とクライアントで、ネットワークの NTLM が既定で無効になり、使うには新しいポリシーで明示的に有効にする必要があります[[36]](#ch32-ref-36)。NTLM は OS から削除されず、ポリシーで有効にし直せます[[36]](#ch32-ref-36)[[37]](#ch32-ref-37)。

既存の Windows Server 2019／2022／2025 と Windows 10／11 では、NTLM のサポートは続き、既定の無効化は将来のリリースだけが対象です[[37]](#ch32-ref-37)。

IAKerb は、クライアントが DC に届かないときに、接続先のサービスが Kerberos のやり取りを中継し、ドメインの資格情報で Kerberos の認証を続けられるようにします。Local KDC は、ローカル アカウントの認証を Kerberos で行えるようにする、Windows の中の KDC です[[38]](#ch32-ref-38)。

両者は2026年6月に Windows Insider の Canary チャネルでプレビューとして公開されました。プレビューでは IAKerb が既定で有効、Local KDC が既定で無効で、レジストリの `DisableIAKerb` と `DisableLocalKDC` で切り替えます[[38]](#ch32-ref-38)。Windows Server 2025 と Windows 11 での一般提供は「今後数か月のうち」とされ、日付は示されていません[[37]](#ch32-ref-37)。2026年11月24日の時点で製品で使えるのは第1段階の監査で、IAKerb と Local KDC はプレビュー、既定の無効化は予定の発表にとどまります[[36]](#ch32-ref-36)[[37]](#ch32-ref-37)。これらで NTLM への依存がすべてなくなるわけではないと、Microsoft 自身が書いています[[38]](#ch32-ref-38)。

拡張された NTLM の監査（KB5064479）は既定で有効になっており、`Microsoft-Windows-NTLM/Operational` ログにクライアント側で 4020・4021（`Reason ID` を含む）、サーバー側で 4022・4023、DC 側（ソース `Security-Netlogon`）で 4032・4033（同一ドメイン）および 4030・4031（信頼越え）を記録します[[55]](#ch32-ref-55)。Windows Server 2025 と Windows 11 24H2 以降に加えて、2026年10月13日以降の更新プログラムから Windows Server 2022（KB5126655）と Windows Server 2019（KB5126651）でも利用できます[[34]](#ch32-ref-34)[[55]](#ch32-ref-55)。

製品に入っている削減の機能は次の3つです。

- NTLMv1 の削除と SSO の制限：NTLMv1 は Windows Server 2025 と Windows 11 24H2 で削除されました[[25]](#ch32-ref-25)[[26]](#ch32-ref-26)[[50]](#ch32-ref-50)。NTLMv1 由来の資格情報を SSO に使う要求は、`HKLM\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0` の `BlockNtlmv1SSO` で、0 なら監査（イベント 4024）、1 なら拒否（イベント 4025）になります。2026年10月13日のセキュリティ更新から、この値がないときの既定は拒否です。この変更は Credential Guard が無効なデバイスだけが対象です[[25]](#ch32-ref-25)。
- SMB クライアントの NTLM ブロック：Windows Server 2025 と Windows 11 24H2 以降の SMB クライアントは、送信接続で NTLM を使わないように設定できます。「Computer Configuration > Administrative Templates > Network > Lanman Workstation」の「Block NTLM (LM, NTLM, NTLMv2)」を有効にするか、`Set-SmbClientConfiguration -BlockNTLM $true` を実行します。接続先は Kerberos か PKU2U を使える必要があり、ドメインに参加していないサーバーなどは「Block NTLM Server Exception List」に IP アドレス、NetBIOS 名、FQDN で例外を登録します。`NET USE \\server\share /BLOCKNTLM` のように、割り当てごとに指定することもできます[[17]](#ch32-ref-17)。
- SMB の認証のレート リミッター：Windows Server 2025 と Windows 11 24H2 以降の SMB サーバーは、NTLM か PKU2U の認証が失敗するたびに既定で 2,000ミリ秒（2秒）の遅延を入れ、総当たりの試行を遅らせます。既定で有効であり、`Set-SmbServerConfiguration -InvalidAuthenticationDelayTimeInMs` で遅延時間（`0`〜`10000` ミリ秒の `100` ミリ秒単位、`0` で無効）を変更できます[[47]](#ch32-ref-47)[[54]](#ch32-ref-54)。

OS のバージョンごとの対応状況を次の表に整理します。

| 項目 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 | Windows 11 24H2 以降 |
| --- | --- | --- | --- | --- |
| NTLMv1 | 残る | 残る | 削除[[25]](#ch32-ref-25)[[26]](#ch32-ref-26) | 削除[[25]](#ch32-ref-25)[[50]](#ch32-ref-50) |
| SMB クライアントの NTLM ブロック | 非対応 | 非対応 | 対応（既定 `False`）[[17]](#ch32-ref-17) | 対応（既定 `False`）[[17]](#ch32-ref-17) |
| SMB の認証レート リミッター | 非対応 | 非対応 | 既定 `2000` ミリ秒[[54]](#ch32-ref-54) | 既定 `2000` ミリ秒[[54]](#ch32-ref-54) |
| 拡張された NTLM の監査（KB5064479） | 対応（2026年10月13日以降の更新 KB5126651）[[55]](#ch32-ref-55) | 対応（2026年10月13日以降の更新 KB5126655）[[55]](#ch32-ref-55) | 対応（既定有効）[[55]](#ch32-ref-55) | 対応（既定有効）[[55]](#ch32-ref-55) |
| NTLM 署名の既定の変更（KB5135557） | 対象（2026年11月10日以降の更新）[[34]](#ch32-ref-34) | 対象（2026年11月10日以降の更新）[[34]](#ch32-ref-34) | 対象（2026年11月10日以降の更新）[[34]](#ch32-ref-34) | 対象（23H2〜26H2、2026年11月10日以降の更新）[[34]](#ch32-ref-34) |

NTLM を減らす作業は、次の順で進めます[[37]](#ch32-ref-37)。

1. 数週間の監査
2. 原因ごとの分類
3. SPN・NTLMv1・スクリプトなどの簡単な修正
4. IAKerb と Local KDC の試行
5. 段階的なブロックの試行
6. ベンダーとの調整

IP アドレスでの接続は、DNS 名に置き換えるのが基本で、変えられない接続先だけ、クライアントごとに `TryIPSPN` を設定し、IP アドレスの SPN を登録します[[37]](#ch32-ref-37)[[51]](#ch32-ref-51)。SPN の欠落や重複は利用側で直す必要があり、調査には `setspn -Q` と `setspn -X` を使います[[37]](#ch32-ref-37)。AD DS からクラウドの ID へ移る計画では、NTLM に依存するシステムを移行一覧の行として管理します（[第76章 2.2.3節](76-cloud-identity-migration.md#ch76-ledger-ntlm)）。

<a id="ch32-observe-kerberos-tryipspn-registry" name="ch32-observe-kerberos-tryipspn-registry"></a>

#### 3.6.1 TryIPSPN の設定値の表示

IP アドレス指定の接続でも Kerberos の SPN 照会を試す設定 `TryIPSPN`（[3.9節](#ch32-values)）は、クライアント端末のポリシー キー（`HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters`）に格納されます。現在値を表示するコマンドは次のとおりです。

```powershell
$k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters'
$p = Get-ItemProperty -Path $k -ErrorAction SilentlyContinue
[pscustomobject]@{
    Key      = $k
    TryIPSPN = if ($null -ne $p.TryIPSPN) { $p.TryIPSPN } else { '(not configured: default 0)' }
} | Format-List
```

<a id="ch32-screen-verify-27-13" name="ch32-screen-verify-27-13"></a>

![画面32-5 Policies\System\Kerberos\Parameters の TryIPSPN 設定確認](../images/captures/VERIFY-32-13.png)

**画面32-5**　Policies\System\Kerberos\Parameters の TryIPSPN 設定確認

[画面32-5](#ch32-screen-verify-27-13)では、`TryIPSPN` が `(not configured: default 0)` となっており、IP アドレス指定の接続では Kerberos を試さず NTLM を使う既定状態です。

| `TryIPSPN` の状態 | IP アドレス接続（`\\10.10.10.163\IPC$`）時の動作 | 確認できる結果 |
| --- | --- | --- |
| 未設定または `0`（オフ・既定） | クライアントは KDC に問い合わせず、そのまま NTLM を使う | `klist` に IP 宛てのサービスチケットは増えず、Operational ログ `4020` に `Reason ID: 7` が残る |
| `1`（オン）＋対象アカウントに IP の SPN を登録 | クライアントが `cifs/10.10.10.163` で TGS-REQ を送り、Kerberos 認証を試みる | SPN が登録済みなら `klist` に IP 宛てのサービスチケットが取得され、NTLM へ落ちない |

`TryIPSPN` が参照されるのは、この `Policies\System\Kerberos\Parameters` キーです（`SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters` は参照されません）[[51]](#ch32-ref-51)。本番から切り離した環境でオン／オフを比べる場合は、このキーに `TryIPSPN = 1`（REG_DWORD）を作成して動作を確認し、終了後に値を削除して既定へ戻してください。

さらに詳しく：[3.5 Restrict NTLM ポリシーの詳細](#ch32-restrict-ntlm)

実機で確かめる：[4.8 SMB クライアントの NTLM ブロックを確認する](#ch32-observe-smb-block)

<a id="ch32-old-password" name="ch32-old-password"></a>

### 3.7 変更前のパスワードが通る期間

前提：[2.3 ドメイン アカウントのパススルー認証](#ch32-pass-through)

ドメイン ユーザーが NTLM でパスワードを変更した後も、変更前のパスワードで、決まった時間だけ NTLM のネットワーク アクセスができます。複数のコンピューターにログオンしているサービス アカウントなどが、変更が伝わるまでの間もネットワークにアクセスできるようにするための動作です[[40]](#ch32-ref-40)。変更の前後でどのアクセスが受け付けられるかを[図32-18](#figure-32-ntlm-authentication-18)に示します。

<a id="figure-32-ntlm-authentication-18" name="figure-32-ntlm-authentication-18"></a>

![図32-18 パスワードの変更後に変更前のパスワードが通る期間](../images/32-ntlm-authentication-18.png)

**図32-18**　パスワードの変更後に変更前のパスワードが通る期間

[図32-18](#figure-32-ntlm-authentication-18)のように、パスワードを変更した時点（①）以降も、NTLM によるネットワーク アクセスに限っては既定で5分間、変更前のパスワードが引き続き受け入れられます。一方、対話型ログオンにはこの猶予期間はなく[[40]](#ch32-ref-40)、Kerberos を使うように作られた部品もこの動作の影響を受けません[[40]](#ch32-ref-40)。

この動作には条件があります[[40]](#ch32-ref-40)。

- 対象はドメイン ユーザーだけで、スタンドアロン サーバーやメンバーサーバーのアカウントは対象外です。
- DC の実効のパスワードポリシーで、パスワードの履歴が2個以上に設定されているときに起きます。
- 期間は DC の `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` に DWORD の `OldPasswordAllowedPeriod` を作って、分の単位で変えられます。値がなければ5分で、再起動は不要です。

KB906305 は、両方のパスワードを知っているのが本人だけなら、この動作は弱点にならないとしています。パスワードが漏れたと分かったときは、管理者がパスワードをリセットし、次回のログオンで変更させて、変更前のパスワードをできるだけ早く無効にします[[40]](#ch32-ref-40)。パスワードの変更は [PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)への即時転送を伴って処理され、履歴数などのポリシーと複製の遅延が動作に影響します（[第30章 2.4節](30-passwords-secrets.md#ch30-change-reset)・[3.1節](30-passwords-secrets.md#ch30-replication)）。

<a id="ch32-observe-old-password-period-lm" name="ch32-observe-old-password-period-lm"></a>

#### 3.7.1 OldPasswordAllowedPeriod と認証レベルの表示

パスワード変更直後に変更前のパスワードで NTLM ネットワーク アクセスを許す期間（`OldPasswordAllowedPeriod`）と `LmCompatibilityLevel`（[2.6節](#ch32-lm-levels)）は、DC の `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` キーで設定されます。現在値を表示するコマンドは次のとおりです。

```powershell
Invoke-Command -ComputerName dc01.ad.example.com -ScriptBlock {
    Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -ErrorAction SilentlyContinue |
        Select-Object OldPasswordAllowedPeriod, LmCompatibilityLevel |
        Format-List
}
```

<a id="ch32-screen-verify-27-12" name="ch32-screen-verify-27-12"></a>

![画面32-6 Control\Lsa の OldPasswordAllowedPeriod と LmCompatibilityLevel](../images/captures/VERIFY-32-12.png)

**画面32-6**　Control\Lsa の OldPasswordAllowedPeriod と LmCompatibilityLevel

[画面32-6](#ch32-screen-verify-27-12)では、`OldPasswordAllowedPeriod` と `LmCompatibilityLevel` のどちらも空欄（未構成）になっています。`OldPasswordAllowedPeriod` の有無でパスワード変更直後の動作は次のように変わります。

| `OldPasswordAllowedPeriod` の状態 | パスワード変更直後の NTLM ネットワーク接続 | 対話型ログオン |
| --- | --- | --- |
| 未設定（既定 `5` 分） | 変更後5分間は変更前のパスワードでも認証に成功する（パスワード履歴 2 以上） | 変更前のパスワードは即座に拒否される |
| `0` を設定（猶予オフ） | 変更直後から変更前のパスワードの NTLM 接続も拒否される（`4776` で `0xC000006A`） | 変更前のパスワードは即座に拒否される |

本番から切り離した環境で猶予の有無を比べるときは、DC 上で `Set-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -Name OldPasswordAllowedPeriod -Value 0 -Type DWord` を設定して変更前のパスワードでの接続が即座に拒否されることを確かめ、確認後に `Remove-ItemProperty` で値を削除して既定へ戻してください。

<a id="ch32-protected-users-cg" name="ch32-protected-users-cg"></a>

### 3.8 Protected Users と Credential Guard の影響

前提：[2.5 Kerberos と比べた NTLM の弱さ](#ch32-weaknesses)

Protected Users のメンバーには、端末側と DC 側の2つの保護が働きます。端末側では、NTLM が利用者の平文の資格情報も NT ハッシュ（NTOWF）もキャッシュしません。DC 側では、メンバーは NTLM で認証できません。DC 側の制限は、ドメインの機能レベルが Windows Server 2012 R2 以上のときに働きます[[41]](#ch32-ref-41)。DC が NTLM のサインインを拒否すると、`Applications and Services Logs\Microsoft\Windows\Authentication` の `ProtectedUserFailures-DomainController` にイベント 100 が記録されます。このログは既定で無効なので、調べる前に有効にしてください[[41]](#ch32-ref-41)。サービスやコンピューターのアカウントは、ホストにパスワードや証明書が常にあるので、Protected Users に入れても保護になりません[[41]](#ch32-ref-41)。グループの運用の注意は[第60章 2.4節](60-privileged-access.md#ch60-protected-users)にあります。

Credential Guard は、仮想化ベースのセキュリティで NTLM の NT ハッシュと Kerberos のチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を隔離し、pass-the-hash と pass-the-ticket を防ぎます[[42]](#ch32-ref-42)。Credential Guard を有効にすると、NTLMv1、MS-CHAPv2、Digest、CredSSP は、サインインした資格情報を使えないので、SSO が働きません[[42]](#ch32-ref-42)[[44]](#ch32-ref-44)。NTLMv1 と MS-CHAP で拒否されるのは SSO だけで、利用者が資格情報を入力すれば使えます。そのため、SSO に頼っていたアプリケーションは、資格情報の入力を求めるか、失敗します。これらが拒否されたことは、`Microsoft-Windows-NTLM/Operational` のイベント 4013（警告）と 4014（エラー）で確かめます[[43]](#ch32-ref-43)。

NTLM に関しては、入力画面からその都度入力した資格情報は Credential Guard の隔離対象にならず、[LSASS](../GLOSSARY.md#term-lsass) のメモリーから読まれ得ます[[44]](#ch32-ref-44)。Credential Guard は、DC の AD データベースや SAM のローカル アカウントを全面的に保護する機能ではありません。Windows Server 2025 での既定の有効化の条件は、[第33章 3.2節](33-interactive-logon.md#ch33-credential-protection)にあります。

<a id="ch32-values" name="ch32-values"></a>

### 3.9 設定値・既定値・上限の一覧

| 値 | 場所 | 既定値・範囲 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| `LmCompatibilityLevel` | `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` | 0〜5。Policy CSP の既定値は 3 | [2.6節](#ch32-lm-levels) | [2.6.1節](#ch32-observe-lm-level)、[3.7.1節](#ch32-observe-old-password-period-lm) |
| `NtlmMinClientSec`／`NtlmMinServerSec` | `...\Lsa\MSV1_0` | 0x10、0x20、0x80000、0x20000000、0x80000000 の組み合わせ。CSP の既定値はクライアント向け、サーバー向けとも 0x20000000 | [3.2節](#ch32-session-security) | [2.6.1節](#ch32-observe-lm-level) |
| `ClientAllowUnsignedNtlm` | `...\Lsa\MSV1_0` | 0（既定。署名を提示する）、1（提示しない） | [3.2節](#ch32-session-security) | [2.6.1節](#ch32-observe-lm-level)、[4.7節](#ch32-observe-signing) |
| `ServerRequireNtlmSign` | `...\Lsa\MSV1_0` | 0（既定。両方を受け付ける）、1（署名を必須にする） | [3.2節](#ch32-session-security) | [2.6.1節](#ch32-observe-lm-level)、[4.7節](#ch32-observe-signing) |
| `BlockNtlmv1SSO` | `...\Lsa\MSV1_0` | 0（監査）、1（拒否）。値がなければ、Credential Guard が無効なデバイスでは 2026年10月13日の更新から拒否 | [3.6節](#ch32-reduction-plan) | [2.6.1節](#ch32-observe-lm-level) |
| `OldPasswordAllowedPeriod` | DC の `...\Lsa` | 分の単位。値がなければ5分 | [3.7節](#ch32-old-password) | [3.7.1節](#ch32-observe-old-password-period-lm) |
| `ThrottleNTLMPassThroughAuthEvents` | DC の `...\Services\Netlogon\Parameters` | 0 で個々のイベントを記録 | [3.4節](#ch32-pass-through-protection) | — |
| `TryIPSPN` | `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters` | 既定では値がない。1 で IP アドレスの SPN を試す | [3.6節](#ch32-reduction-plan) | [3.6.1節](#ch32-observe-kerberos-tryipspn-registry) |
| Restrict NTLM の各ポリシー | `...\Lsa\MSV1_0`（`RestrictSendingNTLMTraffic`、`RestrictReceivingNTLMTraffic`、`AuditReceivingNTLMTraffic`）および DC の `...\Services\Netlogon\Parameters`（`RestrictNTLMInDomain`、`AuditNTLMInDomain`） | 既定はすべて未構成（許可・監査無効）。`RestrictSendingNTLMTraffic` は 0（許可）・1（監査）・2（拒否）、`AuditReceivingNTLMTraffic` と `RestrictReceivingNTLMTraffic` は 0〜2、`AuditNTLMInDomain` は 7（Enable all）など | [3.5節](#ch32-restrict-ntlm) | [4.6節](#ch32-observe-ntlm-audit)、[3.5.1節](#ch32-observe-restrict-ntlm-registry) |
| SMB の Block NTLM | Lanman ワークステーションの[管理用テンプレート](../GLOSSARY.md#term-admx-adml)、`Set-SmbClientConfiguration` | Windows Server 2025、Windows 11 24H2 以降（既定 `False`） | [3.6節](#ch32-reduction-plan) | [4.8節](#ch32-observe-smb-block) |
| `InvalidAuthenticationDelayTimeInMs`（SMB 認証レート リミッター） | `Get-SmbServerConfiguration` / `Set-SmbServerConfiguration` | Windows Server 2025、Windows 11 24H2 以降で既定 `2000` ミリ秒（`0`〜`10000`、`100` ミリ秒単位、`0` で無効） | [3.6節](#ch32-reduction-plan) | [3.3.1節](#ch32-observe-smb-signing-config) |
| サーバー チャレンジとクライアント チャレンジ | NTLM のメッセージ | どちらも8バイト | [2.2節](#ch32-three-messages) | [4.5節](#ch32-observe-packets) |
| PDC の信頼のスキャン | 各フォレストのルート ドメインの PDC | 8時間ごと（変更できない） | [3.4節](#ch32-pass-through-protection) | [3.4.1節](#ch32-observe-nltest-all-trusts-scan) |

`ClientAllowUnsignedNtlm`、`ServerRequireNtlmSign` は KB5135557 の値、`BlockNtlmv1SSO` は NTLMv1 の変更の資料の値で、それぞれの更新を適用したコンピューターで有効です[[25]](#ch32-ref-25)[[34]](#ch32-ref-34)。

`BlockNtlmv1SSO`、`ServerRequireNtlmSign`、SMB の Block NTLM を監査から強制へ順に切り替える移行の条件と、それぞれの対象がゼロになったことを確かめる指標、戻し方は[第76章 2.4.4節](76-cloud-identity-migration.md#ch76-gates-protocols)にまとめています。

<a id="ch32-hands-on" name="ch32-hands-on"></a>

## 4. 実機で確かめる：NTLM 認証の動作と監査・制限設定による違い

<a id="ch32-ho-tools" name="ch32-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

NTLM の設定やフォールバック、監査・制限のオン／オフによる動きとイベントログの違いを、ドメインコントローラー（コマンド例の `dc01`）、メンバーサーバー（`srv01`）、クライアント端末（`client01`）で確かめます。道具にはイベントビューアー（`eventvwr.msc`）、PowerShell の `Get-WinEvent`・`Get-SmbClientConfiguration`、コマンドの `klist`・`net use`、パケット取得の `pktmon` を使います。Security ログを読むには、そのコンピューターの管理者か、Event Log Readers の権限が必要です。DC のログには、ドメインの管理者の権限でアクセスします。[4.6節](#ch32-observe-ntlm-audit)の Restrict NTLM の監査・拒否・例外リストの比較は、本番から切り離した検証用フォレストの DC 2台（`dc01`・`dc02`）で行います。

日本語版 OS で `auditpol` を実行するときは、`auditpol /get /category:* /r` または `auditpol /list /subcategory:* /v` で確認できるグローバル一意識別子（GUID）を指定してください。

別のコンピューターのログを `Get-WinEvent -ComputerName` で読むには、対象コンピューターで Windows ファイアウォールの「Remote Event Log Management」の規則が有効になっている必要があります。`Invoke-Command` でクライアント端末やメンバーサーバーにコマンドを送るには、送る先で WinRM（PowerShell リモート処理）が有効である必要があります。どちらも、管理に使うコンピューターからの接続に限って許可し、受け付ける範囲を広げすぎないようにしてください。

> [!WARNING]
> 本番環境では、拒否のポリシー（Restrict NTLM の拒否、`ServerRequireNtlmSign`、SMB の Block NTLM の全体有効化）を監査前に有効にしないでください。NTLM に頼る業務通信やドメイン参加が直ちに失敗します。

状態を変更する主な操作と戻し方は次のとおりです。

| 操作 | 変わること | 戻し方 |
| --- | --- | --- |
| Restrict NTLM の監査の有効化（4.6節） | 監査のイベントが増え、Operational ログが早く回る。通信は止まらない | GPO の設定を「未構成」に戻して `gpupdate /force` |
| Restrict NTLM の監査・拒否・例外リストのレジストリ変更（4.6節） | `RestrictSendingNTLMTraffic = 2` にすると例外外の送信 NTLM 接続が遮断される | 本番から切り離した検証用フォレストで実施する。変更前に各ホストで `MSV1_0` 配下の値（`RestrictSendingNTLMTraffic`・`AuditReceivingNTLMTraffic`・`ClientAllowedNTLMServers`）を控え、確認後にその値へ戻す（変更前になかった値は削除する） |
| `net use` での IP アドレス・FQDN への接続（[4.4節](#ch32-observe-ip-ntlm)） | SMB のセッションが増え、FQDN 接続時にサービスチケットが取得される | `net use \\<接続先>\IPC$ /delete` |
| `/BLOCKNTLM` を付けた接続の試し（[4.8節](#ch32-observe-smb-block)） | その接続だけが NTLM を使わずに失敗する。全体の設定は変わらない | 成功した接続だけ `net use ... /delete` で削除 |
| パケットの取得（[4.5節](#ch32-observe-packets)） | `$env:TEMP` に通信内容の一時ファイルが残る | `pktmon stop` の後、一時ファイルを削除 |
| DC の Credential Validation 失敗監査と試験ユーザーでの誤パスワード試行（[4.10節](#ch32-diagnosis)） | 監査設定が一時的に変わり、試験用ドメイン ユーザーを作成する | 末尾の `finally` ブロックで監査設定を元の状態へ戻し、試験用ユーザーを削除する |
| 試験用ローカル アカウントの一時作成と削除（[4.9節](#ch32-observe-local-account-sid)） | メンバーサーバーのローカル SAM に一時ユーザーが作成される | `Remove-LocalUser` で直ちに削除する |

第4部で一時的に作成する試験用オブジェクトおよび一時ファイルの一覧は次のとおりです。

| 対象 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `$env:TEMP\ntlm.etl`、`ntlm.pcapng` | パケット採取ファイル | 4.5節で作成・変換 | 4.5節の末尾で削除 |
| `$env:TEMP\auditpol-4776-before.csv` | 監査設定の一時退避ファイル | 4.10節で作成 | 4.10節の末尾で削除 |
| `test-pw` | ドメイン ユーザー | 4.10節で誤パスワード試行の 4776 確認用に作成 | 4.10節の末尾で削除 |
| `local-ntlm-test` | ローカル ユーザー | 4.9節でメンバーサーバー上に作成 | 4.9節の末尾で削除 |

第2・3部の解説と第4部の実機確認の対応は次のとおりです。

| 第2・3部の節 | 対応する第4部の節 |
| --- | --- |
| [2.1節](#ch32-ntlm-position) | 4.4節（IP アドレス接続のフォールバック） |
| [2.2節](#ch32-three-messages)、[3.1節](#ch32-message-fields) | 4.5節（パケットでの NTLMSSP と AV_PAIR） |
| [2.3節](#ch32-pass-through)、[3.4節](#ch32-pass-through-protection) | [4.3節](#ch32-observe-4776)（DC の 4776）、4.10節（Netlogon 5832〜5835・失敗の 4776） |
| [2.4節](#ch32-local-accounts) | 4.9節（ローカル マシン [SID](../GLOSSARY.md#term-sid)） |
| [2.7節](#ch32-audit-basics)、[3.5節](#ch32-restrict-ntlm) | [4.2節](#ch32-observe-4624)（サーバーの 4624）、4.6節（Operational ログ 8001〜8004） |
| [3.2節](#ch32-session-security) | [4.7節](#ch32-observe-signing)（Operational ログ 4020〜4023） |
| [3.6節](#ch32-reduction-plan) | 4.8節（SMB クライアント NTLM ブロック） |

複数の機能にまたがる症状は、[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)の切り分けも参照してください。

<a id="ch32-observe-4624" name="ch32-observe-4624"></a>

### 4.2 メンバーサーバーで NTLM のログオンを確認する

接続先のサーバーで NTLM ログオンが成立すると、[2.7節](#ch32-audit-basics)と[2.6節](#ch32-lm-levels)で扱ったとおり Security ログにイベント ID `4624` が残ります。イベントビューアー（`eventvwr.msc`）で確認するときは、左ペインの `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、右ペインの `Filter Current Log`（現在のログをフィルター）からイベント ID `4624` で絞り込みます。詳細ペインの `Detailed Authentication Information`（詳細な認証情報）を見れば、認証パッケージと NTLM の版を読み取れます。条件に合うイベントを一覧表示したい場合は、ドメイン管理者の権限を持つ PowerShell で次のコマンドを実行します。

```powershell
$xpath = "*[System[EventID=4624] and EventData[Data[@Name='AuthenticationPackageName']='NTLM']]"
Get-WinEvent -ComputerName srv01 -LogName Security -FilterXPath $xpath -MaxEvents 20 |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{
      Time        = $_.TimeCreated
      User        = "$($d.TargetDomainName)\$($d.TargetUserName)"
      LogonType   = $d.LogonType
      Process     = $d.LogonProcessName
      PackageName = $d.LmPackageName
      KeyLength   = $d.KeyLength
      Workstation = $d.WorkstationName
      IpAddress   = $d.IpAddress
    }
  } | Format-Table -AutoSize
```

<a id="ch32-screen-verify-27-02-a" name="ch32-screen-verify-27-02-a"></a>
<a id="ch32-screen-verify-27-02-b" name="ch32-screen-verify-27-02-b"></a>

![画面32-7a イベントビューアーでメンバーサーバーの Security ログから NTLM ログオン（4624）を絞り込んだ一覧](../images/captures/VERIFY-32-02-a.png)

**画面32-7a**　イベントビューアーでメンバーサーバーの Security ログから NTLM ログオン（4624）を絞り込んだ一覧

<a id="ch32-screen-verify-27-02-a-prop" name="ch32-screen-verify-27-02-a-prop"></a>

![画面32-7b イベントのプロパティ（全般タブ）で確認した NTLM ログオンの 4624（Authentication Package: NTLM）](../images/captures/VERIFY-32-02-a-prop.png)

**画面32-7b**　イベントのプロパティ（全般タブ）で確認した NTLM ログオンの 4624（Authentication Package: NTLM）

イベントビューアー（`eventvwr.msc`）の `Windows Logs` → `Security` で **［現在のログをフィルター］**（`Filter Current Log...`）→ **［XML］** タブ → **［手動でクエリを編集する］** に次の XPath 1.0 式（上の `Get-WinEvent -FilterXPath` と同一）を指定すると、NTLM による `4624` だけを一覧で絞り込めます。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[EventID=4624] and EventData[Data[@Name='AuthenticationPackageName']='NTLM']]
```

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / ソース | `Security` / `Microsoft-Windows-Security-Auditing` | Windows のログオン監査ログ |
| イベント ID | `4624`（タスク: `Logon`、レベル: `Information`） | ログオン セッションが正常に作られた記録 |
| ログオンの種類（`LogonType`） | `3`（ネットワーク） | SMB 共有などネットワーク経由の認証 |
| ログオン プロセス / 認証パッケージ | `NtLmSsp` / `NTLM` | Kerberos ではなく NTLM で認証されたことを示す |
| パッケージ名（`Package Name (NTLM only)`） | `NTLM V2`（鍵長 `128` ビット） | NTLMv2 応答・128ビット鍵で成立している |
| 接続元（`Workstation` / `IpAddress`） | `CLIENT01` / `10.10.10.190`（経路により `-`） | 接続元端末を特定する手がかり。`-` の場合はクライアント側ログと突き合わせる |

クライアント端末からメンバーサーバーへ IP アドレスで接続した後にメンバーサーバーの `Security` ログを XPath で絞り込んだ一覧が[画面32-7a](#ch32-screen-verify-27-02-a)、代表1件を **［イベントのプロパティ］**（**［全般］** タブ）で開いたものが[画面32-7b](#ch32-screen-verify-27-02-a-prop)です。`Detailed Authentication Information` に `Logon Process: NtLmSsp`、`Authentication Package: NTLM`、`Package Name (NTLM only): NTLM V2`、`Key Length: 128` が並び、NTLMv2 のネットワーク ログオンだと分かります。経路によっては `Source Network Address`（`IpAddress`）が `-` になる行もあるため、必要に応じてクライアント側ログと突き合わせてください。匿名のログオンが `NTLM V1` と記録される場合は、NTLMv1 の利用調査から除いてください。

<a id="ch32-observe-credential-validation-4776" name="ch32-observe-credential-validation-4776"></a>
<a id="ch32-observe-4776" name="ch32-observe-4776"></a>

### 4.3 DC で NTLM の資格情報の検証を確認する

ドメイン アカウントの NTLM 認証は、[2.3節](#ch32-pass-through)で説明したパススルー認証によってメンバーサーバーから DC へ検証が渡され、DC の Security ログにイベント `4776` として残ります（ローカル アカウントとの違いは[2.4節](#ch32-local-accounts)）。イベントビューアー（`eventvwr.msc`）で DC の `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、イベント ID `4776` で絞り込むと、検証されたアカウント名・接続元ワークステーション名・結果コードを確認できます。4776 は「Credential Validation（資格情報の確認）」の監査設定に依存するため、ドメインコントローラー（`dc01`）の管理者 PowerShell で次のコマンドを実行し、監査の有効状態とイベントを並べて確認します。

```powershell
auditpol /get /subcategory:"Credential Validation"

Get-WinEvent -LogName Security -FilterXPath "*[System[EventID=4776]]" -MaxEvents 20 |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{
      Time        = $_.TimeCreated
      Account     = $d.TargetUserName
      Workstation = $d.Workstation
      Status      = $d.Status
      Package     = $d.PackageName
    }
  } | Format-Table -AutoSize
```

<a id="ch32-screen-verify-27-15" name="ch32-screen-verify-27-15"></a>
<a id="ch32-screen-verify-27-03" name="ch32-screen-verify-27-03"></a>

![画面32-8a DC の Credential Validation 監査設定と 4776 の一覧](../images/captures/VERIFY-32-03.png)

**画面32-8a**　DC の Credential Validation 監査設定と 4776 の一覧

<a id="ch32-screen-verify-27-03-ev" name="ch32-screen-verify-27-03-ev"></a>

![画面32-8b イベントビューアーのイベントのプロパティ（全般タブ）で確認した DC のイベント 4776（Error Code: 0x0）](../images/captures/VERIFY-32-03-ev.png)

**画面32-8b**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した DC のイベント 4776（Error Code: 0x0）

<a id="ch32-screen-verify-27-03-ev-list" name="ch32-screen-verify-27-03-ev-list"></a>

![画面32-8c イベントビューアーの Security ログでイベント 4776 を絞り込んだ一覧](../images/captures/VERIFY-32-03-ev-list.png)

**画面32-8c**　イベントビューアーの Security ログでイベント 4776 を絞り込んだ一覧

イベントビューアーの `Windows Logs` → `Security` で **［現在のログをフィルター］** → **［XML］** タブ → **［手動でクエリを編集する］**（および上の `Get-WinEvent -FilterXPath`）には、次の XPath 1.0 式を使います。

```xml
*[System[EventID=4776]]
```

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / ソース | `Security` / `Microsoft-Windows-Security-Auditing` | DC の資格情報検証ログ |
| イベント ID | `4776`（サブカテゴリー: `Credential Validation`） | NTLM による資格情報の検証結果 |
| 認証パッケージ（`Package`） | `MICROSOFT_AUTHENTICATION_PACKAGE_V1_0` | MSV1_0（NTLM）での検証を示す |
| 接続元（`Workstation`） | `CLIENT01` | 要求元の端末名。接続先サーバー名は記録されない |
| 状態コード（`Status`） | `0x0`（成功） | 成功は `0x0`。失敗時は `0xC000006A` などのエラーコードが入る |

ドメインコントローラーで `auditpol` を実行すると、[画面32-8a](#ch32-screen-verify-27-03)のように `Credential Validation` が `Success` になっています。イベントビューアーの **［イベントのプロパティ］**（[画面32-8b](#ch32-screen-verify-27-03-ev)）とフィルター一覧（[画面32-8c](#ch32-screen-verify-27-03-ev-list)）には、[画面32-7a](#ch32-screen-verify-27-02-a)のメンバーサーバーの 4624 と同じ時刻に、`Source Workstation`、`Error Code: 0x0`、`Authentication Package: MICROSOFT_AUTHENTICATION_PACKAGE_V1_0` の記録が残っています。

このイベントには接続先のメンバーサーバーの名前が入らないため、接続先を特定するにはサーバー側の 4624 や[4.6節](#ch32-observe-ntlm-audit)の 8004 と突き合わせます（メンバーサーバー自身の Security ログに 4776 が残るのは、そのサーバーのローカル アカウントを検証したときだけです）。

<a id="ch32-observe-ip-ntlm" name="ch32-observe-ip-ntlm"></a>

### 4.4 IP アドレスでの接続が NTLM になることを確認する

接続先の指定を **IP アドレス** にしたときと **FQDN** にしたときで、[2.1.1節](#ch32-overview-usage)と[2.1節](#ch32-ntlm-position)のとおり Negotiate が NTLM へフォールバックするか Kerberos を使うかが大きく変わります。クライアント端末からファイル サーバーへ、まず IP アドレスで接続し、続けて FQDN で接続して、それぞれの直後に `klist` の `cifs/srv01` サービスチケットの `Start Time`（取得時刻）を比較します。確認後は両方の `IPC$` 接続を削除して元に戻します。

| 接続先の指定方法 | Negotiate の選択 | `klist` とイベントログの違い |
| --- | --- | --- |
| IP アドレス指定（`\\10.10.10.163\IPC$`、`TryIPSPN` 既定 `0`） | Kerberos を試さず NTLM へフォールバック | `klist` に新しい `cifs/srv01` チケットは増えず、サーバーの `4624`（NTLM）と DC の `4776`、Operational ログ `4020`（`Reason ID: 7`）が記録される |
| FQDN 指定（`\\srv01.ad.example.com\IPC$`） | SPN `cifs/srv01.ad.example.com` で Kerberos を使用 | `klist` の `cifs/srv01` チケットが現在時刻で新規取得／更新され、NTLM のイベント（`4776`・`8001`〜`8004`）は出ない |

```powershell
$ip = (Resolve-DnsName -Name srv01.ad.example.com -Type A).IPAddress | Select-Object -First 1; $ip
net use "\\$ip\IPC$"
klist | Select-String -Pattern 'Server: cifs/srv01' -Context 0,3

net use \\srv01.ad.example.com\IPC$
klist | Select-String -Pattern 'Server: cifs/srv01' -Context 0,3

net use "\\$ip\IPC$" /delete; net use \\srv01.ad.example.com\IPC$ /delete
```

<a id="ch32-screen-verify-27-04" name="ch32-screen-verify-27-04"></a>

![画面32-9 IP アドレスでの接続と名前での接続のサービスチケットの違い](../images/captures/VERIFY-32-04.png)

**画面32-9**　IP アドレスでの接続と名前での接続のサービスチケットの違い

[画面32-9](#ch32-screen-verify-27-04)は、クライアント端末の一般ユーザーのセッションでメンバーサーバーの IP アドレス（`10.10.10.163`）へ先に接続し、次に FQDN で接続して `klist` の `Server: cifs/srv01` の取得時刻を比べた結果です。IP アドレスで `net use` に成功した直後の `klist` では、`Start Time` が過去のキャッシュ（`11/18/2026 1:35:37`）のまま変わらず、今回の接続では新しい Kerberos サービスチケットが要求されていないことが分かります。続けて FQDN（`\\srv01...`）で接続すると、`Start Time` が今回の接続時刻（`11/24/2026 20:48:35`）に更新された新しい `cifs/srv01` チケットが取得されます。IP アドレスでの接続が NTLM で認証されたことは、同じ接続時刻（`20:48:27`）に残った[画面32-7a](#ch32-screen-verify-27-02-a)の 4624 と[画面32-8a](#ch32-screen-verify-27-03)の 4776 と結び付きます。

<a id="ch32-observe-packets" name="ch32-observe-packets"></a>

### 4.5 3つのメッセージをパケットで確認する

クライアント端末で `pktmon` を使ってパケットを取得し、IP アドレスで接続したときの SMB のセッション確立に含まれる NTLMSSP の3つのメッセージ（[2.2節](#ch32-three-messages)・[3.1節](#ch32-message-fields)）を確認します。取得したファイルは pcapng に変換して Wireshark や `tshark` で確認し、終了後に一時ファイルを削除します。

```powershell
$etlFile  = Join-Path $env:TEMP 'ntlm.etl'
$pcapFile = Join-Path $env:TEMP 'ntlm.pcapng'
$ip = (Resolve-DnsName -Name srv01.ad.example.com -Type A).IPAddress | Select-Object -First 1
pktmon start --capture --file-name $etlFile
try {
    net use "\\$ip\IPC$"
} finally {
    pktmon stop
    net use "\\$ip\IPC$" /delete | Out-Null
}
pktmon etl2pcap $etlFile --out $pcapFile
# Wireshark または tshark で $pcapFile を確認したあと、一時ファイルを削除する
Remove-Item -Path $etlFile, $pcapFile -Force -ErrorAction SilentlyContinue
```

<a id="ch32-screen-verify-27-05-a" name="ch32-screen-verify-27-05-a"></a>

![画面32-10a Wireshark で表示した NTLMSSP の3つのメッセージ](../images/captures/VERIFY-32-05-a.png)

**画面32-10a**　Wireshark で表示した NTLMSSP の3つのメッセージ

<a id="ch32-screen-verify-27-05-b" name="ch32-screen-verify-27-05-b"></a>

![画面32-10b NTLMSSP_AUTH の詳細に含まれる AV_PAIR と Negotiate Flags](../images/captures/VERIFY-32-05-b.png)

**画面32-10b**　NTLMSSP_AUTH の詳細に含まれる AV_PAIR と Negotiate Flags

変換した pcapng を Wireshark で開き、表示フィルターに `ntlmssp` を入れると、[画面32-10a](#ch32-screen-verify-27-05-a)のように `SMB2 Session Setup` のやり取りとして 3 パケットがこの順に並びます。内訳は `NTLMSSP_NEGOTIATE`（クライアント → サーバー）、`STATUS_MORE_PROCESSING_REQUIRED` を伴う `NTLMSSP_CHALLENGE`（サーバー → クライアント）、`NTLMSSP_AUTH`（クライアント → サーバー）です。3つ目の `NTLMSSP_AUTH` の詳細を `tshark` で抜き出した[画面32-10b](#ch32-screen-verify-27-05-b)では、AV_PAIR にサーバーの NetBIOS 名・DNS 名、タイムスタンプ、`Flags: 0x00000002`（MIC の付与）、`Target Name: cifs/10.10.10.163` が入っています。TLS を使わない SMB のため `Channel Bindings` はすべて `0` です。`Negotiate Flags` は `0xe2888215` で、`Negotiate Sign`（`0x10`）と `Negotiate Key Exchange`（`0x40000000`）の両方が立っています。

<a id="ch32-observe-ntlm-audit" name="ch32-observe-ntlm-audit"></a>

### 4.6 NTLM の監査を有効にして Operational ログを確認する

[2.7節](#ch32-audit-basics)と[3.5節](#ch32-restrict-ntlm)の Restrict NTLM ポリシーを「未構成（オフ）」「監査のみ（オン）」「拒否（制限オン）」へ切り替えると、NTLM 通信の成否と `Microsoft-Windows-NTLM/Operational` ログの出力が次のように変わります。

| Restrict NTLM の状態 | NTLM 接続の動作 | 記録されるイベント（Operational ログ） |
| --- | --- | --- |
| 未構成（オフ・既定） | すべての NTLM 通信を許可 | `8001`〜`8004` は記録されない |
| 監査を有効化（Audit all / Enable all） | NTLM 通信は許可したまま、すべての NTLM 通信を記録 | クライアントに `8001`、サーバーに `8002` または `8003`、DC に `8004` が同じ時刻で記録される |
| 制限を有効化（Deny all など） | 例外一覧以外の NTLM 通信を遮断（`STATUS_NOT_SUPPORTED`） | 拒否された送信接続はクライアントに `4001` として記録され、接続側がエラーになる |

[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）で試験用の GPO を作り、「Computer Configuration > Windows Settings > Security Settings > Local Policies > Security Options」で、次の3つの監査を有効にします[[32]](#ch32-ref-32)[[33]](#ch32-ref-33)。

1. クライアントとサーバーで、「Network security: Restrict NTLM: Outgoing NTLM traffic to remote servers」を「Audit all」に設定してください。
2. サーバーで、「Network security: Restrict NTLM: Audit Incoming NTLM Traffic」を「Enable auditing for all accounts」に設定してください。
3. DC で、「Network security: Restrict NTLM: Audit NTLM authentication in this domain」を「Enable all」に設定してください。

ポリシー反映後に[4.4節](#ch32-observe-ip-ntlm)の IP アドレス接続を実行します。続いてイベントビューアー（`eventvwr.msc`）で `Applications and Services Logs`（アプリケーションとサービス ログ）→ `Microsoft` → `Windows` → `NTLM` → `Operational` を開き、イベント ID `8001, 8002, 8003, 8004` で絞り込んでください。確認後は試験用の GPO 設定を未構成に戻し、`gpupdate /force` で元の状態へ戻してください。PowerShell で3台のログをまとめて確認するときは、ドメイン管理者の権限を持つ PowerShell で実行します。

```powershell
Invoke-Command -ComputerName client01, srv01, dc01 -ScriptBlock { gpupdate /force | Out-Null }

# client01 で 4.4 節の IP アドレスでの接続を行った後に実行する
$(foreach ($c in 'client01','srv01','dc01') {
  Get-WinEvent -ComputerName $c -LogName 'Microsoft-Windows-NTLM/Operational' `
    -FilterXPath "*[System[(EventID=8001 or EventID=8002 or EventID=8003 or EventID=8004)]]" -MaxEvents 5 -ErrorAction SilentlyContinue |
    Select-Object @{n='Computer';e={$c}}, TimeCreated, Id, Message
}) | Format-List
```

<a id="ch32-screen-verify-27-06-a" name="ch32-screen-verify-27-06-a"></a>

![画面32-11a イベントビューアーで見た送信側のイベント 8001（送信 NTLM の監査）](../images/captures/VERIFY-32-06-a.png)

**画面32-11a**　イベントビューアーで見た送信側のイベント 8001（送信 NTLM の監査）

<a id="ch32-screen-verify-27-06-b" name="ch32-screen-verify-27-06-b"></a>

![画面32-11b 同じ接続について DC に記録された 8004 とサーバーに記録された 8003](../images/captures/VERIFY-32-06-b.png)

**画面32-11b**　同じ接続について DC に記録された 8004 とサーバーに記録された 8003

| イベント ID | ログ名 / ソース | 記録される場所 | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `8001` | `Microsoft-Windows-NTLM/Operational` / `NTLM`（`Microsoft-Windows-NTLM`） | 発信元のコンピューター（クライアント端末など） | `NTLM client blocked audit`、`Target server`（例：`cifs/10.10.10.163` や `ldap/...`）、`PID of client process`、実行ユーザー | 制限をオンにしたときに遮断される送信 NTLM の宛先と発信元プロセス |
| `8002` | `Microsoft-Windows-NTLM/Operational` | 接続先のサーバー（受信側） | `NTLM server blocked audit`、`Audit Incoming NTLM Traffic that would be blocked` | 受信の制限をオンにしたときに遮断される受信 NTLM の認証要求 |
| `8003` | `Microsoft-Windows-NTLM/Operational` / `NTLM`（`Microsoft-Windows-NTLM`） | メンバーサーバー | `Workstation: CLIENT01`、`Logon type: 3`、ユーザー名 | サーバーが受けたドメイン アカウントの NTLM 接続 |
| `8004` | `Microsoft-Windows-NTLM/Operational` / `Security-Netlogon`（`Microsoft-Windows-Security-Netlogon`） | ドメインコントローラー | `Secure Channel name: SRV01`、`Workstation name: CLIENT01`、ユーザー名 | どのサーバーからのパススルー要求だったか（4776 で欠ける接続先を補える） |

3つの監査を有効にした状態で IP アドレス接続を試すと、同じ秒に発信元・メンバーサーバー・DC の3台それぞれへイベントが記録されます。[画面32-11b](#ch32-screen-verify-27-06-b)では、クライアント端末からメンバーサーバーへ IP アドレス接続した同じ秒（`21:16:26`）に、サーバーの `8003` と DC の `8004`（`Secure Channel name: SRV01`）が対になって記録されています。SMB 接続の `8001` では発信元プロセスがカーネル モードのリダイレクター（PID 4、`SYSTEM`）になりますが、ユーザー モードのプロセスが直接 NTLM を送った場合は、[画面32-11a](#ch32-screen-verify-27-06-a)（LDAP 接続での `8001` 記録例）のように `Target server` とあわせて実行プロセス名（`powershell.exe` など）、`PID`、実行ユーザーの欄まで確認できます。同じ接続の時刻で `8001`・`8003`・`8004` の3つをつなげば、どの端末のどのプロセスが、どのユーザーで、どのサーバーへ NTLM 接続したかを一通り追えます。

続けて、本番から切り離した検証用フォレスト（`ad.example.com`）の DC 2台（発信側 `dc01`、共有サーバー側 `dc02`）を使い、Restrict NTLM のレジストリ値を「監査モード → 送信拒否モード → 例外リスト許可」の順に切り替えたときの動作差を比較します。送信の制限（`RestrictSendingNTLMTraffic`、`ClientAllowedNTLMServers`）は発信側、受信の監査（`AuditReceivingNTLMTraffic`）は共有サーバー側の `MSV1_0` に書きます。比較する結果（`8001`・`8002`・`4001`）は、これらの `MSV1_0` の値で決まります。

各段階では、`dc01` で `runas /netonly /user:EXAMPLE\testuser01 powershell.exe` を実行して開いた PowerShell（実行すると `testuser01` のパスワードを求められます。以下、testuser01 のセッション）から、IP アドレス指定の共有（`\\<共有サーバーの IP アドレス>\ntlmtest`）と FQDN 指定の共有（`\\dc02.ad.example.com\ntlmtest`）へアクセスし、`Microsoft-Windows-NTLM/Operational` のイベントを比較します。`testuser01` は Domain Users だけに属する試験用の利用者です。一般の利用者は既定では DC にローカルでサインインできませんが、`/netonly` で開いたセッションでは、`whoami` は起動した管理者のままで、ネットワーク越しの認証にだけ `testuser01` の資格情報が使われます。

変更の前に各ホストで元の値を控え、確認後はその値へ戻します。

```powershell
# 準備 1：dc01 で試験用の利用者 testuser01 を作る（パスワードは画面に表示せずに入力する）。
#         続けて runas /netonly /user:EXAMPLE\testuser01 powershell.exe で testuser01 のセッションを開く
New-ADUser -Name 'testuser01' -SamAccountName 'testuser01' -AccountPassword (Read-Host -AsSecureString 'testuser01 のパスワード') -Enabled $true

# 準備 2：dc02 で試験用の共有 ntlmtest を作り、確認用のファイルを置く（Domain Users に読み取りを許可する）
New-Item -ItemType Directory -Path C:\ntlmtest -Force | Out-Null
Set-Content -Path C:\ntlmtest\hello.txt -Value 'hello'
New-SmbShare -Name ntlmtest -Path C:\ntlmtest -ReadAccess 'EXAMPLE\Domain Users' | Out-Null

# 0. dc01 と dc02 のそれぞれで、変更前の MSV1_0 の値を控える
$key   = 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0'
$names = 'RestrictSendingNTLMTraffic', 'AuditReceivingNTLMTraffic', 'ClientAllowedNTLMServers'
$orig  = Get-ItemProperty -Path $key
#    dc01 では、共有サーバーの IP アドレスを名前から求めておく（EXAMPLE\testuser01 のセッションでも同じ行を実行する）
$ip = (Resolve-DnsName dc02.ad.example.com -Type A).IPAddress | Select-Object -First 1

# 1. 監査モード
#    dc01（発信側）で実行する
Set-ItemProperty $key RestrictSendingNTLMTraffic -Value 1 -Type DWord
#    dc02（共有サーバー側）で実行する
Set-ItemProperty $key AuditReceivingNTLMTraffic -Value 2 -Type DWord
#    dc01 の testuser01 のセッションで実行する
dir "\\$ip\ntlmtest"
#    dc01・dc02 のそれぞれで確認する
Get-WinEvent -LogName 'Microsoft-Windows-NTLM/Operational' -MaxEvents 5

# 2. 送信拒否モード（dc01 で実行する）
Set-ItemProperty $key RestrictSendingNTLMTraffic -Value 2 -Type DWord
dir "\\$ip\ntlmtest"                          # testuser01 のセッションで実行。NTLM が遮断されて失敗する
dir \\dc02.ad.example.com\ntlmtest   # testuser01 のセッションで実行。Kerberos で成功する
Get-WinEvent -LogName 'Microsoft-Windows-NTLM/Operational' -MaxEvents 5   # Id=4001 を確認する

# 3. 例外リストの追加（dc01 で実行する）
Set-ItemProperty $key ClientAllowedNTLMServers -Value @($ip) -Type MultiString
dir "\\$ip\ntlmtest"                          # testuser01 のセッションで実行。例外に一致するため再び成功する
Get-WinEvent -LogName 'Microsoft-Windows-NTLM/Operational' -MaxEvents 5   # Id=4020 だけが記録される

# 4. dc01 と dc02 のそれぞれで、手順 0 で控えた値に戻す（変更前になかった値は削除する）
foreach ($n in $names) {
    if ($null -ne $orig.$n) { Set-ItemProperty $key $n -Value $orig.$n }
    else { Remove-ItemProperty $key -Name $n -ErrorAction SilentlyContinue }
}

# 5. testuser01 のセッションを閉じてから、dc01 で試験用の利用者を削除する
Remove-ADUser -Identity 'testuser01' -Confirm:$false

# 6. dc02 で試験用の共有とフォルダーを削除する
Remove-SmbShare -Name ntlmtest -Force
Remove-Item -Path C:\ntlmtest -Recurse -Force
```

<a id="ch32-screen-verify-32-19" name="ch32-screen-verify-32-19"></a>

![画面32-11c 検証用フォレストでの Restrict NTLM 監査モード・送信拒否モード・例外リストの比較結果](../images/captures/VERIFY-32-19.png)

**画面32-11c**　検証用フォレストでの Restrict NTLM 監査モード・送信拒否モード・例外リストの比較結果

| 段階と設定 | 接続先と結果 | `Microsoft-Windows-NTLM/Operational` の記録 | 読み方 |
| --- | --- | --- | --- |
| 1. 監査モード（送信側 `RestrictSendingNTLMTraffic = 1`、受信側 `AuditReceivingNTLMTraffic = 2`） | `\\<共有サーバーの IP アドレス>\ntlmtest` → `hello.txt` を取得 | 発信側（`dc01`）に `Id=8001`（`NTLM client blocked audit`）と `Id=4020`、共有サーバー側（`dc02`）に `Id=8002`（`NTLM server blocked audit`）と `Id=4022` | 通信を止めずに、拒否モードへ切り替えた場合に遮断される発信・受信 NTLM を両側で洗い出せる |
| 2. 送信拒否モード（`RestrictSendingNTLMTraffic = 2`） | `\\<共有サーバーの IP アドレス>\ntlmtest` → `The system cannot contact a domain controller to service the authentication request. Please try again later.` で失敗、`\\dc02.ad.example.com\ntlmtest` → `hello.txt` を取得 | 発信側（`dc01`）に `Id=4001`（`NTLM client blocked: Outgoing NTLM authentication traffic to remote servers that is blocked.`） | IP アドレス指定の NTLM 接続は送信側で遮断される一方、FQDN 指定は Kerberos で認証されるため影響を受けない |
| 3. 例外リスト許可（`ClientAllowedNTLMServers = '<共有サーバーの IP アドレス>'`） | `\\<共有サーバーの IP アドレス>\ntlmtest` → `hello.txt` を再び取得 | 発信側（`dc01`）に `Id=4020` のみ記録（`Id=4001` なし） | 送信拒否を維持したまま、指定した宛先だけ NTLM を許可できる |

`AuditNTLMInDomain` は `Netlogon\Parameters` の値なので、`MSV1_0` に書いても読まれません。この比較の結果（`8001`・`8002`・`4001`・`4020`・`4022`）は `MSV1_0` の値だけで決まります。

[画面32-11c](#ch32-screen-verify-32-19)の 3段階を比べると、監査モード（1）で `8001`・`8002` により影響範囲を特定し、送信拒否モード（2）で `4001` による遮断と FQDN（Kerberos）接続の継続を確認したうえで、やむを得ない宛先だけを例外リスト（3）の `ClientAllowedNTLMServers` に登録する監査から強制へ進める移行手順の流れが分かります。

<a id="ch32-observe-signing" name="ch32-observe-signing"></a>

### 4.7 NTLM の署名の状態をイベントで確認する

[3.2節](#ch32-session-security)で説明した KB5135557 の更新を適用したコンピューターでは、`Microsoft-Windows-NTLM/Operational` ログで各 NTLM 接続の署名フラグとセッション鍵の状態を確かめられます。イベントビューアー（`eventvwr.msc`）で `Applications and Services Logs`（アプリケーションとサービス ログ）→ `Microsoft` → `Windows` → `NTLM` → `Operational` を開き、イベント ID `4020, 4021, 4022, 4023` で絞り込みます。拡張 NTLM 監査（KB5064479）ではクライアント側が 4020／4021、サーバー側が 4022／4023 として記録されます[[55]](#ch32-ref-55)。KB5135557 の本文は 4022 をクライアント側、4023 をサーバー側と書いているため[[34]](#ch32-ref-34)、4020〜4023 をまとめて確認します。PowerShell で一括取得する場合はドメイン管理者の権限を持つ PowerShell で次のコマンドを実行します。

```powershell
$(foreach ($c in 'client01','srv01') {
  Get-WinEvent -ComputerName $c -LogName 'Microsoft-Windows-NTLM/Operational' `
    -FilterXPath "*[System[(EventID=4020 or EventID=4021 or EventID=4022 or EventID=4023)]]" -MaxEvents 10 -ErrorAction SilentlyContinue |
    Select-Object @{n='Computer';e={$c}}, TimeCreated, Id, LevelDisplayName, Message
}) | Format-List
```

<a id="ch32-screen-verify-27-07-a" name="ch32-screen-verify-27-07-a"></a>

![画面32-12a イベントビューアーで見たクライアント側のイベント 4020 の詳細](../images/captures/VERIFY-32-07-a.png)

**画面32-12a**　イベントビューアーで見たクライアント側のイベント 4020 の詳細

<a id="ch32-screen-verify-27-07-b" name="ch32-screen-verify-27-07-b"></a>

![画面32-12b イベントビューアーで見たサーバー側のイベント 4022 の詳細](../images/captures/VERIFY-32-07-b.png)

**画面32-12b**　イベントビューアーで見たサーバー側のイベント 4022 の詳細

イベントビューアーの `Microsoft-Windows-NTLM/Operational` ログでクライアント側のイベント `4020` を絞り込む場合は、**［現在のログをフィルター］** → **［XML］** タブ → **［手動でクエリを編集する］**（または `Get-WinEvent -FilterXPath`）に `*[System[(EventID=4020)]]` を指定します（サーバー側を含めて 4020〜4023 を一括抽出する式は上の PowerShell 例と同じです）。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / ソース | `Microsoft-Windows-NTLM/Operational` / `Microsoft-Windows-NTLM` | NTLM の詳細監査ログ |
| イベント ID | `4020`・`4021`（クライアント側）／`4022`・`4023`（サーバー側） | レベル・タスクは `Information`（または `Warning`）／`Auditing NTLM` |
| 主な内容（`4020`・`4022`） | クライアント側は `Reason ID` と接続先、`4022` は `A remote client is using NTLM to authenticate to this workstation.`、`Process Name: SYSTEM`（`PID: 0x4`） | 発信元の理由（`Reason ID: 7`＝IP アドレス接続など）と、受け側プロセス（PID 4 はカーネルの SMB サーバー）を確認できる |
| 交渉フラグ・鍵状態 | `Negotiated Flags: 0xE2888215`（`0x10` SIGN と `0x40000000` KEY_EXCH を含む）、`NTLM Version: NTLMv2`、`Session Key Status: Present`（下方に `Channel Binding`・`Service Binding`・`MIC Status` が続く） | 署名と鍵交換が成立していれば `Present`。`Missing` かつ匿名以外なら、`ServerRequireNtlmSign = 1` の構成や、2027年5月（予定）以降の既定で拒否対象になる |

署名設定のオン／オフによる動作の違いは次のとおりです。

| 設定の状態 | 起きる動作 | 確認できるイベント・結果 |
| --- | --- | --- |
| `ClientAllowUnsignedNtlm = 0`・`ServerRequireNtlmSign = 0`（既定） | クライアントは署名を提示し、サーバーは署名あり／なし両方を受け付ける | 署名付き接続が `4020`（クライアント）／`4022`（サーバー）に `Session Key Status: Present` で記録される |
| `ClientAllowUnsignedNtlm = 1`（クライアント側の一時回避） | クライアントが SIGN を提示しなくなる | 接続は通るが、`4021`／`4023` などに `0x10` なし・`Session Key Status: Missing` として現れる |
| `ServerRequireNtlmSign = 1`（サーバー側で署名必須化） | 署名を提示しない匿名以外のクライアントを拒否する | 署名なしクライアントが `SEC_E_UNSUPPORTED_FUNCTION`（`0x80090302`）で失敗する |

[画面32-12a](#ch32-screen-verify-27-07-a)のクライアント側イベント `4020`（イベントビューアーのプロパティ画面）では、`Reason ID: 7`（`The target name contains an IP address.`）と `Negotiated Flags: 0xE2888215` が確認できます。さらに `NTLM Version: NTLMv2`、`Session Key Status: Present`、`Channel Binding: Supported`、`MIC Status: Protected` まで表示されます。[画面32-12b](#ch32-screen-verify-27-07-b)のメンバーサーバー側イベント `4022`（イベントビューアーのプロパティ画面）と対で比較し、4020〜4023 をまとめて絞り込んで `Negotiated Flags` と `Session Key Status` で署名の有無を判断します。

<a id="ch32-observe-smb-block" name="ch32-observe-smb-block"></a>

### 4.8 SMB クライアントの NTLM ブロックを確認する

クライアント端末で、[3.6節](#ch32-reduction-plan)で説明した SMB クライアントの NTLM ブロック設定を確認したうえで、接続単位の `/BLOCKNTLM` オプションを使って、NTLM ブロックがオフのときとオンのときの動作の違いを確かめます。IP アドレス宛ての接続は NTLM が使えず失敗し、FQDN 宛ての接続は Kerberos で成功します。

| SMB クライアント NTLM ブロックの状態 | IP アドレス接続（`\\10.10.10.163\IPC$`） | FQDN 接続（`\\srv01.ad.example.com\IPC$`） |
| --- | --- | --- |
| オフ（既定：`BlockNTLM = False`、`/BLOCKNTLM` なし） | NTLM へフォールバックして成功 | Kerberos で成功 |
| オン（`/BLOCKNTLM` 指定、または `Set-SmbClientConfiguration -BlockNTLM $true`） | NTLM が遮断され、資格情報エラーで失敗（`System error 1223` など） | Kerberos でそのまま成功 |

```powershell
Get-SmbClientConfiguration | Format-List *NTLM*

$ip = (Resolve-DnsName -Name srv01.ad.example.com -Type A).IPAddress | Select-Object -First 1
net use "\\$ip\IPC$" /BLOCKNTLM
net use \\srv01.ad.example.com\IPC$ /BLOCKNTLM
net use \\srv01.ad.example.com\IPC$ /delete
```

<a id="ch32-screen-verify-27-08" name="ch32-screen-verify-27-08"></a>

![画面32-13a SMB クライアントの NTLM ブロック設定と割り当てごとのブロック結果](../images/captures/VERIFY-32-08.png)

**画面32-13a**　SMB クライアントの NTLM ブロック設定と割り当てごとのブロック結果

<a id="ch32-screen-verify-27-16" name="ch32-screen-verify-27-16"></a>

![画面32-13b Windows Server 2025 で Set-SmbClientConfiguration -BlockNTLM $true を有効化した際の IP 接続拒否（System error 1937）と FQDN 接続成功](../images/captures/VERIFY-32-16.png)

**画面32-13b**　Windows Server 2025 で Set-SmbClientConfiguration -BlockNTLM $true を有効化した際の IP 接続拒否（System error 1937）と FQDN 接続成功

クライアント端末で設定と `/BLOCKNTLM` の動作を確かめると、[画面32-13a](#ch32-screen-verify-27-08)のように表示されます。`Get-SmbClientConfiguration` には `BlockNTLM` と `BlockNTLMServerExceptionList` の2つの項目があり、既定では `BlockNTLM` が `False`、例外一覧は空です。IP アドレスへ `/BLOCKNTLM` を付けて接続すると、NTLM が使えないため、認証が進まず資格情報の入力待ちになります。入力を打ち切ると `System error 1223` で終了します。同じオプションを付けた FQDN への接続は Kerberos で認証できるため成功しており、Kerberos が使える接続先なら NTLM をブロックしても影響を受けないことが分かります。

さらに、Windows Server 2025 上で `Set-SmbClientConfiguration -BlockNTLM $true -Force` を有効化してホスト全体の SMB クライアントで NTLM をブロックした例が[画面32-13b](#ch32-screen-verify-27-16)です。IP アドレス指定の `Test-Path \\10.10.10.11\SYSVOL` は `False`、`net use \\10.10.10.11\IPC$` は `System error 1937`（`Authentication failed because NTLM authentication has been disabled.`）でクライアント側から即座に遮断される一方、FQDN 指定の `SYSVOL` 接続は Kerberos で `True` を返します。確認後は `-BlockNTLM $false -Force` で既定値へ戻してください。

<a id="ch32-observe-local-account-sid" name="ch32-observe-local-account-sid"></a>

### 4.9 メンバーサーバーのローカル アカウントのセキュリティ識別子（SID）を確認する

メンバーサーバー上で試験用のローカル ユーザーを一時的に作成して削除し、[2.4節](#ch32-local-accounts)で説明したドメインのセキュリティ識別子（SID）とは独立したローカル マシン SID が割り当てられることを確かめます。ローカル管理者権限が必要であり、確認直後に `Remove-LocalUser` で削除して元の状態に戻します。

```powershell
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-LocalUser -Name 'local-ntlm-test' -Password $pw -Description 'Temp NTLM check' | Out-Null
Get-LocalUser -Name 'local-ntlm-test' | Format-Table Name, Enabled, SID -AutoSize
Remove-LocalUser -Name 'local-ntlm-test'
```

<a id="ch32-screen-verify-27-10" name="ch32-screen-verify-27-10"></a>

![画面32-14 メンバーサーバーのローカルアカウントに付与されるローカルマシン SID](../images/captures/VERIFY-32-10.png)

**画面32-14**　メンバーサーバーのローカルアカウントに付与されるローカルマシン SID

[画面32-14](#ch32-screen-verify-27-10)では、メンバーサーバーのローカル SAM に作成したアカウント `local-ntlm-test` の `SID` が `S-1-5-21-...-1002` となっています。この3つのサブオーソリティはドメイン SID ではなく、そのメンバーサーバー固有のローカル マシン SID です。2.4節で説明したとおり、ローカル アカウントでネットワーク接続した場合は DC へのパススルー認証を行わず、メンバーサーバー自身がローカル SAM の NT ハッシュで検証してイベント 4776 も自身の Security ログに記録します。ドメイン アカウントで DC がパススルー検証したときの 4624・4776 の記録例は[4.2節](#ch32-observe-4624)の[画面32-7b](#ch32-screen-verify-27-02-a-prop)および[4.3節](#ch32-observe-4776)の[画面32-8b](#ch32-screen-verify-27-03-ev)に示しています。

<a id="ch32-diagnosis" name="ch32-diagnosis"></a>

### 4.10 NTLM の失敗を調べる順序

NTLM の認証が失敗したときは、[2.3節](#ch32-pass-through)・[3.4節](#ch32-pass-through-protection)・[3.5節](#ch32-restrict-ntlm)の経路に沿って、失敗を記録する場所をクライアント、接続先のサーバー、DC の順にたどります。

1. 本当に NTLM が使われたかを、対象の接続と同じ時刻のサーバーの認証パッケージ、Operational ログ、必要なら通信の記録で確かめます。`klist` にサービスチケットがあることはキャッシュに残っている証拠であり、その接続が Kerberos を使った証拠ではありません。Kerberos の失敗後に NTLM へ切り替わる場合もあるため、チケットの存在だけで失敗を Kerberos 側と決めません（[第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis)）。
2. 接続先のサーバーで、Security ログのログオンの失敗と、Operational ログの拒否の記録を確認します。Restrict NTLM の拒否なら、サーバーはアプリケーションに `STATUS_NOT_SUPPORTED` を返しています。サーバー自身が受信を止めた場合（仕様の `ServerBlock`）も、DC が `STATUS_NTLM_BLOCKED` を返した場合も、この状態コードになります[[8]](#ch32-ref-8)[[9]](#ch32-ref-9)。
3. DC で 4776 の `Status` を見ます。`0xC000006A` はパスワードの誤り、`0xC0000234` はロックアウト、`0xC0000064` はユーザー名の誤りで、`0xC000006D` の一般的な失敗には LAN Manager 認証レベルの不一致も含まれます[[29]](#ch32-ref-29)。
4. 信頼や RODC を越える要求なら、DC の System ログの Netlogon 5832〜5835 を調べます[[35]](#ch32-ref-35)。
5. 対象が Protected Users のメンバーなら、`ProtectedUserFailures-DomainController` のイベント 100 を調べます（ログは既定で無効）[[41]](#ch32-ref-41)。
6. 署名の変更の後に失敗したなら、Operational ログの 4020〜4023 を見て、署名の有無と、ターゲット情報が `Not Found` かを判断します[[34]](#ch32-ref-34)。

DC の System ログの Netlogon イベントと、試験用ユーザーで誤ったパスワードを試したときの失敗の 4776 を確認する手順は次のとおりです。失敗の 4776 を記録するため DC で `Credential Validation` の失敗監査を一時有効にし、変更前の設定へ戻したうえで試験用ユーザーを削除します。

```powershell
# 1. ドメインコントローラー（dc01）の管理者 PowerShell で Netlogon の信頼関連イベント（5832〜5835）を確認し、
#    現在の監査設定を一時ファイルへ退避したうえで Credential Validation の失敗監査を有効化して試験ユーザーを作る
Get-WinEvent -LogName System `
  -FilterXPath "*[System[Provider[@Name='Netlogon'] and (EventID>=5832 and EventID<=5835)]]" -MaxEvents 20 -ErrorAction SilentlyContinue |
  Select-Object TimeCreated, Id, Message | Format-List

$auditBackup = Join-Path $env:TEMP 'auditpol-4776-before.csv'
auditpol /backup /file:$auditBackup | Out-Null
$subGuid = '{0CCE923F-69AE-11D9-BED3-505054503030}'
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N').Substring(0, 16) + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'test-pw' -SamAccountName 'test-pw' -AccountPassword $pw -Enabled $true -Server dc01.ad.example.com
auditpol /set /subcategory:$subGuid /failure:enable | Out-Null
```

```powershell
# 2. クライアント端末で、既存の IP アドレス接続があれば閉じてから、誤ったパスワードで接続を試す（失敗する）
$ip = (Resolve-DnsName -Name srv01.ad.example.com -Type A).IPAddress | Select-Object -First 1
net use "\\$ip\IPC$" /delete 2>$null
net use "\\$ip\IPC$" /user:AD\test-pw 'WrongPassword!' 2>&1
```

```powershell
# 3. ドメインコントローラー（dc01）の管理者 PowerShell で失敗の 4776 を抽出し、監査設定と試験ユーザーを元に戻す
try {
  Get-WinEvent -LogName Security -FilterXPath "*[System[EventID=4776]]" -MaxEvents 20 |
    ForEach-Object {
      $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
      if ($d.Status -ne '0x0') {
        [pscustomobject]@{
          Time = $_.TimeCreated; Account = $d.TargetUserName
          Workstation = $d.Workstation; Status = $d.Status; Package = $d.PackageName
        }
      }
    } | Format-Table -AutoSize
} finally {
  auditpol /restore /file:$auditBackup | Out-Null
  Remove-Item -Path $auditBackup -Force -ErrorAction SilentlyContinue
  Remove-ADUser -Identity 'test-pw' -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch32-screen-verify-27-09" name="ch32-screen-verify-27-09"></a>

![画面32-15a イベントビューアーのイベントのプロパティ（全般タブ）で確認した DC のイベント 4776（Error Code: 0xC000006A）](../images/captures/VERIFY-32-09.png)

**画面32-15a**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した DC のイベント 4776（Error Code: 0xC000006A）

<a id="ch32-screen-verify-27-09-xml" name="ch32-screen-verify-27-09-xml"></a>

![画面32-15b イベントビューアーのイベントのプロパティ（詳細・XML 表示）で確認した 4776 の Status 要素](../images/captures/VERIFY-32-09-xml.png)

**画面32-15b**　イベントビューアーのイベントのプロパティ（詳細・XML 表示）で確認した 4776 の Status 要素

イベントビューアーの `Windows Logs` → `Security` で **［現在のログをフィルター］** → **［XML］** タブ → **［手動でクエリを編集する］**（または `Get-WinEvent -LogName 'Security' -FilterXPath`）に次の XPath 1.0 式を指定すると、パスワード誤り（`0xc000006a`）の失敗 `4776` だけを絞り込めます。

```xml
*[System[EventID=4776] and EventData[Data[@Name='Status']='0xc000006a']]
```

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / ソース | `Security` / `Microsoft-Windows-Security-Auditing` | DC のイベントビューアーで `Windows Logs` → `Security`（Windows ログ → セキュリティ）をイベント ID `4776` で絞り込んで確認 |
| イベント ID | `4776`（失敗監査） | NTLM での資格情報検証が失敗した記録 |
| 状態コード（`Status` / `Error Code`） | `0xC000006A` | パスワード誤り（`0xC0000064` はユーザー不明、`0xC0000234` はロックアウト、`0xC000006D` は認証レベル不一致など） |
| 接続元（`Source Workstation` / `Workstation`） | `CLIENT01` | 誤った資格情報を送った端末名 |

DC の「資格情報の確認」の失敗監査を有効にした状態で、クライアント端末から試験ユーザーに誤ったパスワードを指定してメンバーサーバーの IP アドレスへ接続し、DC のイベントビューアーで該当の `4776` を開くと、[画面32-15a](#ch32-screen-verify-27-09)（**［全般］** タブ）と[画面32-15b](#ch32-screen-verify-27-09-xml)（**［詳細］** タブの XML 表示）のように確認できます。`Authentication Package` は `MICROSOFT_AUTHENTICATION_PACKAGE_V1_0`、`Error Code`（XML の `Status` 要素）は `0xC000006A`（パスワードの誤り）です。失敗の監査が有効でない既定の DC では失敗の 4776 が残らないため、原因調査の前に `auditpol` で失敗の監査が有効になっているかも確認してください。

<a id="ch32-summary" name="ch32-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| Windows の認証基盤で NTLM はいつ選ばれるか | アプリケーションは SSPI から Negotiate を呼び、Kerberos が優先されます。SPN 欠落・IP アドレス指定・DC 未到達で Kerberos を使えないときや、ローカル アカウント・ワークグループ・直接指定のときに NTLM が選ばれます。 | [2.1節](#ch32-ntlm-position) |
| NTLM は平文パスワードを送らずにどう証明するか | NEGOTIATE・CHALLENGE・AUTHENTICATE の 3メッセージを交換し、サーバーのチャレンジと NT ハッシュから計算した応答を返します。 | [2.2節](#ch32-three-messages) |
| ドメイン アカウントの応答は誰が検証するか | リソースを持つサーバーが Netlogon のパススルー認証で DC に応答を渡し、DC が AD DS の NT ハッシュで照合して検証情報と SessionBaseKey を返します。 | [2.3節](#ch32-pass-through) |
| ローカル アカウントとドメイン アカウントでは検証場所がどう違うか | ドメイン アカウントは DC が検証し 4776 も DC に残ります。ローカル アカウントは接続先サーバー自身の SAM で検証し、4776 もそのサーバーに残ります。 | [2.4節](#ch32-local-accounts) |
| NTLM の構造的な弱さにはどう対処するか | サーバー未認証・NT ハッシュ再利用・接続先未結合・古い暗号に対して、受信プロトコルの署名や拡張保護（EPA）、Credential Guard、Protected Users で経路を閉じます。 | [2.5節](#ch32-weaknesses)、[3.3節](#ch32-relay-epa) |
| 古い LM・NTLMv1 の応答はどう止めるか | Windows Server 2025 と Windows 11 24H2 では NTLMv1 プロトコルが削除されています。DC では、版によらず LAN Manager 認証レベルを 5 に上げて NTLMv2 のみを受け付けます。 | [2.6節](#ch32-lm-levels) |
| 業務を止めずに NTLM を減らすにはどう進めるか | 4624・4776 と Operational ログ（8001〜8004・4020〜4023・4030〜4033）で監査し、原因を修正してから SMB の NTLM ブロックや Restrict NTLM で段階的に止めます。 | [2.7節](#ch32-audit-basics)、[3.5節](#ch32-restrict-ntlm)、[3.6節](#ch32-reduction-plan) |
| 2026年11月の更新で NTLM の署名はどのように変わるか | クライアントが匿名でない接続で署名を既定で提示するようになり、2027年5月（予定）から、サーバーが既定で署名を必須にします。 | [3.2節](#ch32-session-security) |

<a id="ch32-related" name="ch32-related"></a>

関係する章は次のとおりです。Negotiate の選択や相互認証・委任の基準は[第31章](31-kerberos.md#ch31-overview)、NT ハッシュの生成・保存とパスワード変更は[第30章](30-passwords-secrets.md#ch30-derived-values-nt)が前提になります。信頼を越えるパススルー経路と Netlogon のセキュアチャネルは[第29章](29-trusts.md#ch29-ntlm-trust-path)、LDAP の署名とチャネルバインディングは[第18章](18-ldap-security.md#ch18-channel-binding)、AD CS の HTTP 登録エンドポイントへのリレー保護は[第57章](57-certificate-services.md#ch57-transport-permissions-299afb4)、攻撃防御の全体像は[第62章](62-security-attacks-defense-tier-model.md#ch62-ntlm-protection)、パススルー認証が DC にかける負荷は[第69章](69-performance-resource-consumption.md#ch69-authentication-load-4e0c15a)で扱っています。

これらのプロトコルが使われる前に、利用者がコンピューターへサインインし、資格情報の入力からログオン セッションとトークンが作られるまでの流れ（MSV1_0 がローカルの SAM と照合するログオンを含む）は、[第33章](33-interactive-logon.md#ch33-overview)にあります。

<a id="ch32-references" name="ch32-references"></a>

## 参考資料

- [1] <a id="ch32-ref-1" name="ch32-ref-1"></a>Microsoft NTLM。https://learn.microsoft.com/windows/win32/secauthn/microsoft-ntlm
- [2] <a id="ch32-ref-2" name="ch32-ref-2"></a>NTLM overview。https://learn.microsoft.com/windows-server/security/kerberos/ntlm-overview
- [3] <a id="ch32-ref-3" name="ch32-ref-3"></a>MS-NLMP 1.3 Overview。https://learn.microsoft.com/openspecs/windows_protocols/ms-nlmp/c50a85f0-5940-42d8-9e82-ed206902e919
- [4] <a id="ch32-ref-4" name="ch32-ref-4"></a>MS-NLMP 1.3.1.1 NTLM Connection-Oriented Call Flow。https://learn.microsoft.com/openspecs/windows_protocols/ms-nlmp/1fbf5c3b-04c1-4591-a4be-9dc232c4744b
- [5] <a id="ch32-ref-5" name="ch32-ref-5"></a>MS-NLMP 2.2.2.1 AV_PAIR。https://learn.microsoft.com/openspecs/windows_protocols/ms-nlmp/83f5e789-660d-4781-8491-5f8c6641f75e
- [6] <a id="ch32-ref-6" name="ch32-ref-6"></a>MS-NLMP 2.2.2.5 NEGOTIATE。https://learn.microsoft.com/openspecs/windows_protocols/ms-nlmp/99d90ff4-957f-4c8a-80e4-5bfe5a9a9832
- [7] <a id="ch32-ref-7" name="ch32-ref-7"></a>MS-NLMP 3.1.5.1.2 Client Receives a CHALLENGE_MESSAGE from the Server。https://learn.microsoft.com/openspecs/windows_protocols/ms-nlmp/c0250a97-2940-40c7-82fb-20d208c71e96
- [8] <a id="ch32-ref-8" name="ch32-ref-8"></a>MS-NLMP 3.2.5.1.2 Server Receives an AUTHENTICATE_MESSAGE from the Client。https://learn.microsoft.com/openspecs/windows_protocols/ms-nlmp/f9e6fbc4-a953-4f24-b229-ccdcc213b9ec
- [9] <a id="ch32-ref-9" name="ch32-ref-9"></a>MS-NLMP 3.3.2 NTLM v2 Authentication。https://learn.microsoft.com/openspecs/windows_protocols/ms-nlmp/5e550938-91d4-459f-b67d-75d70009e3f3
- [10] <a id="ch32-ref-10" name="ch32-ref-10"></a>MS-NLMP 5.1 Security Considerations for Implementers。https://learn.microsoft.com/openspecs/windows_protocols/ms-nlmp/1e846608-4c5f-41f4-8454-1b91af8a755b
- [11] <a id="ch32-ref-11" name="ch32-ref-11"></a>MS-NLMP Appendix B: Product Behavior（注48、注83）。https://learn.microsoft.com/openspecs/windows_protocols/ms-nlmp/a211d894-21bc-4b8b-86ba-b83d0c167b00
- [12] <a id="ch32-ref-12" name="ch32-ref-12"></a>MS-APDS 3.1 NTLM Logon Details。https://learn.microsoft.com/openspecs/windows_protocols/ms-apds/407dd91f-8854-4c05-8a85-70fee9ab11da
- [13] <a id="ch32-ref-13" name="ch32-ref-13"></a>MS-NRPC 3.2 Pass-Through Authentication Details。https://learn.microsoft.com/openspecs/windows_protocols/ms-nrpc/8ea3ca71-1107-4888-b108-f5bdcb350eea
- [14] <a id="ch32-ref-14" name="ch32-ref-14"></a>NTLM user authentication（KB102716）。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/ntlm-user-authentication
- [15] <a id="ch32-ref-15" name="ch32-ref-15"></a>Application Verifier - Tests within Application Verifier（NTLM）。https://learn.microsoft.com/windows-hardware/drivers/devtest/application-verifier-tests-within-application-verifier
- [16] <a id="ch32-ref-16" name="ch32-ref-16"></a>Protect SMB traffic from interception。https://learn.microsoft.com/windows-server/storage/file-server/smb-interception-defense
- [17] <a id="ch32-ref-17" name="ch32-ref-17"></a>Block NTLM connections on SMB。https://learn.microsoft.com/windows-server/storage/file-server/smb-ntlm-blocking
- [18] <a id="ch32-ref-18" name="ch32-ref-18"></a>Integrated Windows Authentication with Extended Protection。https://learn.microsoft.com/dotnet/framework/network-programming/integrated-windows-authentication-with-extended-protection
- [19] <a id="ch32-ref-19" name="ch32-ref-19"></a>LDAP channel binding in Active Directory。https://learn.microsoft.com/windows-server/identity/ad-ds/ldap-channel-binding
- [20] <a id="ch32-ref-20" name="ch32-ref-20"></a>Authentication failure from non-Windows NTLM or Kerberos servers（KB976918）。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/authentication-fails-non-windows-ntlm-kerberos-server
- [21] <a id="ch32-ref-21" name="ch32-ref-21"></a>Policy CSP - LocalPoliciesSecurityOptions。https://learn.microsoft.com/windows/client-management/mdm/policy-csp-localpoliciessecurityoptions
- [22] <a id="ch32-ref-22" name="ch32-ref-22"></a>How to enable NTLM 2 authentication。https://learn.microsoft.com/troubleshoot/windows-client/windows-security/enable-ntlm-2-authentication
- [23] <a id="ch32-ref-23" name="ch32-ref-23"></a>Audit use of NTLMv1 on a Windows Server-based domain controller（KB4090105）。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/audit-domain-controller-ntlmv1
- [24] <a id="ch32-ref-24" name="ch32-ref-24"></a>Audit event shows authentication package as NTLMv1 instead of NTLMv2（KB2701704）。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/authentication-package-listed-as-ntlmv1-security-audit-event
- [25] <a id="ch32-ref-25" name="ch32-ref-25"></a>Upcoming changes to NTLMv1 in Windows 11, version 24H2 and Windows Server 2025。https://support.microsoft.com/topic/upcoming-changes-to-ntlmv1-in-windows-11-version-24h2-and-windows-server-2025-c0554217-cdbc-420f-b47c-e02b2db49b2e
- [26] <a id="ch32-ref-26" name="ch32-ref-26"></a>Features removed or no longer developed in Windows Server。https://learn.microsoft.com/windows-server/get-started/removed-deprecated-features-windows-server
- [27] <a id="ch32-ref-27" name="ch32-ref-27"></a>Resources for deprecated features（NTLM）。https://learn.microsoft.com/windows/whats-new/deprecated-features-resources
- [28] <a id="ch32-ref-28" name="ch32-ref-28"></a>4624(S): An account was successfully logged on。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4624
- [29] <a id="ch32-ref-29" name="ch32-ref-29"></a>4776(S, F): The computer attempted to validate the credentials for an account。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4776
- [30] <a id="ch32-ref-30" name="ch32-ref-30"></a>Network security: Restrict NTLM: Audit NTLM authentication in this domain。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/network-security-restrict-ntlm-audit-ntlm-authentication-in-this-domain
- [31] <a id="ch32-ref-31" name="ch32-ref-31"></a>Status code 0x32 and you can't join a domain。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/status-code-0x32-cannot-join-domain
- [32] <a id="ch32-ref-32" name="ch32-ref-32"></a>Microsoft Ask the Directory Services Team、NTLM Blocking and You: Application Analysis and Auditing Methodologies in Windows 7（2009-10-08、アーカイブ）。https://learn.microsoft.com/archive/blogs/askds/ntlm-blocking-and-you-application-analysis-and-auditing-methodologies-in-windows-7
- [33] <a id="ch32-ref-33" name="ch32-ref-33"></a>Configure Windows event auditing（Microsoft Defender for Identity、イベント 8004）。https://learn.microsoft.com/defender-for-identity/deploy/configure-windows-event-collection
- [34] <a id="ch32-ref-34" name="ch32-ref-34"></a>KB5135557: NTLM signing security improvements in Windows（2026-11-10）。https://support.microsoft.com/help/5135557
- [35] <a id="ch32-ref-35" name="ch32-ref-35"></a>Windows updates add new NTLM pass-through authentication protections for CVE-2022-21857（KB5010576）。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/windows-updates-add-new-ntlm-pass-through-authentication-protections
- [36] <a id="ch32-ref-36" name="ch32-ref-36"></a>Microsoft Windows IT Pro Blog、Advancing Windows security: Disabling NTLM by default（2026-01-29）。https://techcommunity.microsoft.com/blog/windows-itpro-blog/advancing-windows-security-disabling-ntlm-by-default/4489526
- [37] <a id="ch32-ref-37" name="ch32-ref-37"></a>Microsoft Windows IT Pro Blog、Retiring NTLM: Frequently asked questions（2026-09-09、2026-10-19 更新）。https://techcommunity.microsoft.com/blog/windows-itpro-blog/retiring-ntlm-frequently-asked-questions/4550522
- [38] <a id="ch32-ref-38" name="ch32-ref-38"></a>Microsoft Windows IT Pro Blog、Reducing NTLM dependency: IAKerb and LocalKDC in Windows Insider Preview（2026-06-02）。https://techcommunity.microsoft.com/blog/windows-itpro-blog/reducing-ntlm-dependency-iakerb-and-localkdc-in-windows-insider-preview/4524615
- [39] <a id="ch32-ref-39" name="ch32-ref-39"></a>Policy CSP - NTLM。https://learn.microsoft.com/windows/client-management/mdm/policy-csp-ntlm
- [40] <a id="ch32-ref-40" name="ch32-ref-40"></a>Setting in NTLM network authentication behavior allows the use of the previous password（KB906305）。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/new-setting-modifies-ntlm-network-authentication
- [41] <a id="ch32-ref-41" name="ch32-ref-41"></a>Protected Users security group。https://learn.microsoft.com/windows-server/security/credentials-protection-and-management/protected-users-security-group
- [42] <a id="ch32-ref-42" name="ch32-ref-42"></a>Credential Guard overview。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/
- [43] <a id="ch32-ref-43" name="ch32-ref-43"></a>Considerations and known issues when using Credential Guard。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/considerations-known-issues
- [44] <a id="ch32-ref-44" name="ch32-ref-44"></a>How Credential Guard works。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/how-it-works
- [45] <a id="ch32-ref-45" name="ch32-ref-45"></a>NTLMSSP（COM のセキュリティ）。https://learn.microsoft.com/windows/win32/com/ntlmssp
- [46] <a id="ch32-ref-46" name="ch32-ref-46"></a>Overview of Server Message Block signing。https://learn.microsoft.com/windows-server/storage/file-server/smb-signing-overview
- [47] <a id="ch32-ref-47" name="ch32-ref-47"></a>What's new in Windows Server 2025（SMB authentication rate limiter）。https://learn.microsoft.com/windows-server/get-started/whats-new-windows-server-2025
- [48] <a id="ch32-ref-48" name="ch32-ref-48"></a>Microsoft Defender for Identity classic alerts（Suspected NTLM authentication tampering）。https://learn.microsoft.com/defender-for-identity/alerts-mdi-classic
- [49] <a id="ch32-ref-49" name="ch32-ref-49"></a>Passwords technical overview。https://learn.microsoft.com/windows-server/security/kerberos/passwords-technical-overview
- [50] <a id="ch32-ref-50" name="ch32-ref-50"></a>Deprecated features for Windows client。https://learn.microsoft.com/windows/whats-new/deprecated-features
- [51] <a id="ch32-ref-51" name="ch32-ref-51"></a>Configuring Kerberos for IP Address。https://learn.microsoft.com/windows-server/security/kerberos/configuring-kerberos-over-ip
- [52] <a id="ch32-ref-52" name="ch32-ref-52"></a>How to do performance tuning for NTLM authentication by using the MaxConcurrentApi setting。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/performance-tuning-ntlm-authentication-maxconcurrentapi
- [53] <a id="ch32-ref-53" name="ch32-ref-53"></a>VPN connections fail when using MS-CHAPv2（KB2811487）。https://learn.microsoft.com/troubleshoot/windows-server/networking/rras-vpn-connections-fail-ms-chapv2-authentication
- [54] <a id="ch32-ref-54" name="ch32-ref-54"></a>Configure the SMB authentication rate limiter。https://learn.microsoft.com/windows-server/storage/file-server/configure-smb-authentication-rate-limiter
- [55] <a id="ch32-ref-55" name="ch32-ref-55"></a>KB5064479: Overview of NTLM auditing enhancements in Windows 11, version 24H2, Windows Server 2019, and later versions。https://support.microsoft.com/en-us/servicing/os/windows/2025/07/overview-of-ntlm-auditing-enhancements-in-windows-11-version-24h2-and-windows-server-2025
- [56] <a id="ch32-ref-56" name="ch32-ref-56"></a>Control SMB signing behavior。https://learn.microsoft.com/windows-server/storage/file-server/smb-signing

[前の章：第31章](31-kerberos.md)｜[目次](../README.md#章一覧)｜[次の章：第33章](33-interactive-logon.md)
