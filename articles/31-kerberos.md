# Kerberos 認証プロトコルの仕組み

[前の章：第30章](30-passwords-secrets.md)｜[目次](../README.md#章一覧)｜[次の章：第32章](32-ntlm-authentication.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と、それを利用する Windows クライアントおよびサービスです。Windows Server 2016／2019／2022 との違いも扱います。[[2]](#ch31-ref-2)

<a id="ch31-key-points" name="ch31-key-points"></a>

**この章のキーポイント**

- AD は利用者のパスワードや長期鍵を業務サーバーに渡さず、信頼できる第三者である[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）が発行するチケットで認証します。これにより、業務サーバーは認証のたびに[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）へ問い合わせずに本人確認を完結できます。クライアントは最初の認証でチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を受け取り、[サービスチケット](../GLOSSARY.md#term-service-ticket)が必要になったときに TGT を KDC に提示して取得します。
- クライアントはサービスチケットと認証子を対象のサービスに提示します。サービスは自分の鍵でチケットを復号し、認証子でクライアントがセッション鍵を持つことを確かめます。
- サービスがチケットを受け入れた後も、利用者が何を操作できるかは別に判定されます。Windows のサービスは特権属性証明書（[PAC](../GLOSSARY.md#term-pac)）にある利用者やグループの情報をその判定に使い、グループ所属の変更は TGT を取り直すまで PAC に反映されません。
- Negotiate は対象の[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）が見つからない場合や既定の IP アドレス接続で NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）へ切り替えるため、接続できたこと自体は [Kerberos](../GLOSSARY.md#term-kerberos) が使われた証拠になりません。
- チケットが発行・検証されるには、SPN の一意な登録先、時計の許容差（既定 5分）、利用可能な鍵と暗号化の種類がそろう必要があります。2026年4月の更新以降、暗号化の種類の属性が設定されていないサービスには、AES のみ（`0x18`）が既定で適用されます。

**目次**

- [1. 概要：Kerberos 認証とは何か、AD 拡張 Kerberos v5 のメリット](#ch31-overview)
  - [1.1 Kerberos 認証とは何か](#ch31-overview-d4df930)
  - [1.2 AD 拡張 Kerberos v5 を既定の認証方式とするメリット](#ch31-overview-why)
  - [1.3 全体像](#ch31-overview-flow-and-related)
- [2. 基本：Kerberos 認証を成り立たせる仕組み](#ch31-basics)
  - [2.1 KDC、クライアント、サービスと鍵](#ch31-kerberos-roles)
  - [2.2 Windows の認証基盤での Kerberos](#ch31-windows-authentication-stack)
  - [2.3 AS 交換と事前認証](#ch31-as-exchange)
  - [2.4 TGS 交換とサービスチケットのキャッシュ](#ch31-tgs-exchange)
  - [2.5 AP 交換と相互認証、通信の保護](#ch31-ap-exchange)
  - [2.6 チケットの有効期間と失効](#ch31-ticket-lifetime-basics)
  - [2.7 Active Directory の拡張：PAC と認可](#ch31-pac-and-authorization)
  - [2.8 ドメイン・フォレストをまたぐ紹介と信頼](#ch31-realm-referrals)
  - [2.9 サービス名（SPN）と名前の解決](#ch31-names-transport-and-time)
  - [2.10 KDC の探索と RODC](#ch31-kdc-discovery-and-rodc)
  - [2.11 時刻の同期と許容差](#ch31-time-and-clock-skew)
  - [2.12 委任の 3つの方式](#ch31-delegation-basics)
  - [2.13 暗号化の種類の選択と 2026年の RC4 の既定](#ch31-encryption-basics)
  - [2.14 状態の確認に使う値とコマンド](#ch31-observations)
- [3. 詳細：Kerberos 認証を支える内部仕様とパラメータ](#ch31-details)
  - [3.1 鍵の種類・世代（kvno）と krbtgt の管理](#ch31-keys-and-kvno)
  - [3.2 チケットと認証子の内部構造とフラグ](#ch31-ticket-structure-and-lifetime)
  - [3.3 KDC のメッセージ、SSPI コンテキストと通信](#ch31-messages-and-transport)
  - [3.4 暗号化の種類の番号と KB5073381 の段階](#ch31-encryption-selection)
  - [3.5 PAC 署名・検証の強制と信頼境界のフィルタリング](#ch31-pac-enforcement-and-filtering)
  - [3.6 委任の詳細仕様（標準 Proxy／Forwarding・S4U・RBCD）](#ch31-delegation)
  - [3.7 拡張認証仕様（PKINIT・FAST・クレーム・User-to-user）](#ch31-pkinit-fast-and-claims)
  - [3.8 バージョンによる違いと非 Windows 実装との相互運用](#ch31-version-differences)
  - [3.9 設定値・既定値・上限の一覧](#ch31-values-and-limits)
- [4. 実機で確かめる：Kerberos 認証の動作と設定による違い](#ch31-hands-on)
  - [4.1 確認に使う環境の構成と準備](#ch31-ho-tools)
  - [4.2 認証方式の違い、シングルサインオン、KDC の動きを確かめる](#ch31-observe-overview)
  - [4.3 クライアントのチケット キャッシュとログオンの種類](#ch31-observe-client-cache)
  - [4.4 AS・TGS・AP 交換を通信で追う](#ch31-observe-as-tgs-ap-exchanges)
  - [4.5 チケットの有効期間・Protected Users・アカウント無効化の影響](#ch31-observe-ticket-structure-and-lifetime)
  - [4.6 チケット内の PAC とグループ所属の変更が反映されるタイミング](#ch31-observe-pac-and-authorization)
  - [4.7 ドメインをまたぐ紹介 TGT を確認する](#ch31-observe-realm-referrals)
  - [4.8 SPN の登録・重複・欠落を確認する](#ch31-observe-names-transport-and-time)
  - [4.9 クライアントの時計を進めて時刻のずれの影響を確認する](#ch31-observe-clock-skew)
  - [4.10 3種類の委任設定と AD 属性の違い](#ch31-observe-delegation)
  - [4.11 暗号化の種類の設定（msDS-SupportedEncryptionTypes）による RC4 と AES の違い](#ch31-observe-keys-and-kvno)
  - [4.12 鍵の世代（kvno）を確認する](#ch31-observe-key-versions)
  - [4.13 KDC との通信（UDP と TCP）と MaxPacketSize の有無](#ch31-observe-skew-and-maxpacketsize)
  - [4.14 障害の切り分け：エラーコード・属性・イベントから失敗した段階を特定する](#ch31-kerberos-diagnosis)
- [まとめ](#ch31-summary)
- [参考資料](#ch31-references)

<a id="ch31-overview" name="ch31-overview"></a>

## 1. 概要：Kerberos 認証とは何か、AD 拡張 Kerberos v5 のメリット

<a id="ch31-overview-d4df930" name="ch31-overview-d4df930"></a>
<a id="ch31-overview-be890e6" name="ch31-overview-be890e6"></a>

### 1.1 Kerberos 認証とは何か

[第30章](30-passwords-secrets.md#ch30-derived-values-kerberos)で扱ったパスワード由来の鍵を使い、チケットによってクライアントとサービスが互いの身元を確かめるネットワーク認証プロトコルが Kerberos です（米国マサチューセッツ工科大学（MIT）で設計され RFC 4120 として標準化[[50]](#ch31-ref-50)）。Active Directory では、RFC 4120 の標準に PAC などの拡張を加え、すべての DC が [`lsass.exe`](../GLOSSARY.md#term-lsass) 内の KDC として動作します[[2]](#ch31-ref-2)[[47]](#ch31-ref-47)。

NTLM と Kerberos で、サービスが本人を確かめる経路がどう違うかを[図31-1](#figure-31-kerberos-35)で比べます。

<a id="figure-31-kerberos-35" name="figure-31-kerberos-35"></a>

![図31-1 NTLM と Kerberos が本人を確かめる経路の違い](../images/31-kerberos-35.png)

**図31-1**　NTLM と Kerberos が本人を確かめる経路の違い

[図31-1](#figure-31-kerberos-35)の「NTLM」では、サービスはクライアントの応答を自分では検証せず、認証のたびに DC へ検証を任せます（[第32章 2.2節](32-ntlm-authentication.md#ch32-three-messages)）。「Kerberos」では、クライアントが KDC から取得したチケットを、サービスが自分の鍵で復号して確かめるので、接続のたびに DC へ問い合わせる必要がありません（DC への追加の PAC Validation が必要な受信を除く。[2.7.5節](#ch31-pac-and-authorization-a50dfee)）。

Kerberos 認証が AD 環境で提供する主な特徴と機能は次のとおりです[[1]](#ch31-ref-1)[[2]](#ch31-ref-2)。

| 特徴 | 内容 |
| --- | --- |
| シングルサインオン（SSO） | 端末への初回サインインで得た TGT を使い回し、ファイル共有・業務 Web アプリ・データベースへ再入力なしで接続する |
| 相互認証 | クライアントの本人確認だけでなく、接続先サーバーが正規のサービスであることもクライアント側で確認し、なりすましを防ぐ |
| [ドメイン](../GLOSSARY.md#term-domain)・[フォレスト](../GLOSSARY.md#term-forest)越えの認証 | [信頼関係](../GLOSSARY.md#term-ad-trust)のある別ドメインや別フォレストのリソースへ、紹介 TGT をたどって認証を通す |
| 多段サービスへの委任 | 前段のサービスが利用者の身元を引き継ぎ、制約付き委任などで許可された後段サービスへ接続する |
| 通信の保護 | 認証で共有したセッション鍵を使い、サーバーメッセージブロック（SMB）や軽量ディレクトリアクセスプロトコル（[LDAP](../GLOSSARY.md#term-ldap)）などの通信を署名・暗号化する |

Kerberos 認証はパスワードや長期鍵を渡さずに本人確認と相互認証を行いますが、個々のリソースに対する操作の許可は認証後の認可で別に判定します[[2]](#ch31-ref-2)[[5]](#ch31-ref-5)[[6]](#ch31-ref-6)[[26]](#ch31-ref-26)。

| 保証すること | 保証しないこと |
| --- | --- |
| パスワードや利用者の長期鍵を接続先サービスに渡さず、チケットと認証子で本人を確かめること | 認証に成功した後に個々のファイルやリソースの操作を許可すること（認可はサービスが PAC から作ったトークンと[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）のうちの[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）で別に判定する） |
| 業務サーバーが自分の長期鍵でチケットを復号し、接続のたびに DC へ問い合わせずに認証を完結できること | グループ所属の変更が、取得済みの TGT の PAC に即座に反映されること |
| チケットとセッション鍵により相互認証と通信の完全性・機密性を成り立たせること | Negotiate 経由の接続成功だけで Kerberos が使われたこと（SPN 未登録や既定の IP 接続では NTLM へ切り替わる） |

Kerberos の仕組みは、次の 3つの作業で必要になります。

- 運用：SPN 未登録・重複、時刻のずれ、エラー 41（復号失敗）、NTLM フォールバック、グループ変更が反映されない症状を切り分ける
- セキュリティ：委任の許可範囲、事前認証の無効化、`krbtgt` 鍵の管理、PAC 署名の検証、チケット悪用への対策を設計する
- 移行と回復：2026年4月の KB5073381 による RC4 既定変更への対応、非 Windows 機器との相互運用、侵害後の `krbtgt` 二重リセットを進める

<a id="ch31-overview-why" name="ch31-overview-why"></a>

### 1.2 AD 拡張 Kerberos v5 を既定の認証方式とするメリット

AD は、標準 Kerberos v5 に独自の拡張を加えて既定の認証方式とすることで、次の要件を満たします[[1]](#ch31-ref-1)[[2]](#ch31-ref-2)[[5]](#ch31-ref-5)。

- パスワードや利用者の長期秘密をネットワークにも業務サーバーにも渡さず、安全に本人確認できること
- 業務サーバーへの接続のたびに DC へ問い合わせる集中ボトルネックを避け、大規模ドメインでも認証をスケールさせること
- 1回のサインインで複数サービスへ接続でき（SSO）、サーバーのなりすましも防げること（相互認証）
- [Domain Name System](../GLOSSARY.md#term-dns)（DNS）による KDC 自動探索、AD アカウント統合、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）・グループによる認可、多段委任を Windows ドメイン運用に組み込めること

別の方式では次の制約が生じます。

- パスワードやハッシュを接続先サービスへ渡す方式では、1台の業務サーバーが侵害されるだけで利用者の長期秘密が漏えいします[[1]](#ch31-ref-1)[[2]](#ch31-ref-2)。
- NTLM のように接続のたびに業務サーバーが DC へ検証を依頼する方式では、DC が全認証のボトルネックになり、相互認証や制約付き委任も成り立ちません[[2]](#ch31-ref-2)。
- 標準 RFC 4120 をそのまま使い、認可情報や KDC 設定をサービスごとに別管理する方式では、全サービスで [keytab](../GLOSSARY.md#term-keytab) や `krb5.conf`、グループ照会を個別管理する負担が大きくなります。AD は DC の `lsass.exe` 内に KDC を統合し、DNS [SRV レコード](../GLOSSARY.md#term-srv)・SPN・PAC・セキュリティサポートプロバイダーインターフェイス（SSPI）／Negotiate・制約付き委任（MS-SFU）を備えています[[5]](#ch31-ref-5)[[6]](#ch31-ref-6)[[10]](#ch31-ref-10)[[47]](#ch31-ref-47)。

ただし、AD でも Kerberos が使われない場合があります。Negotiate は SPN 不足や既定の IP アドレス接続で NTLM へ切り替えます[[2]](#ch31-ref-2)[[26]](#ch31-ref-26)。このほか、[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）は独自の `krbtgt_<番号>` を持ち、許可されたアカウントの鍵だけをキャッシュします。非 Windows 機器と相互運用するときは、標準 RFC 4120 の範囲と keytab・暗号化の種類の整合が求められます。

AD の Kerberos は、次の課題に対応する仕組みで構成されています。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 三者の役割と鍵の分離 | 利用者の長期鍵をサービスへ渡さず認証を成り立たせる | KDC・クライアント・サービスの役割分離、長期鍵とセッション鍵 |
| アプリ統合と認証方式の選択 | アプリが暗号詳細を意識せず Kerberos を優先利用できるようにする | 標準 RFC 4120 と AD 実装の統合、SSPI／Negotiate、ログオン セッションごとのキャッシュ |
| チケット発行と提示の 3段階 | パスワード入力を初回に抑え、再利用・相互認証・失効制御を成り立たせる | 認証サービス（AS）・チケット付与サービス（TGS）・アプリケーション要求（AP）交換、有効期間と更新 |
| 認可情報の運搬と信頼境界越え | 業務サーバーが都度 AD へ問い合わせずに認可し、別ドメインへも認証を通す | PAC（MS-PAC）と署名検証、ドメイン・フォレスト間の紹介 TGT |
| 宛先・探索・時刻・委任・暗号の整合 | どのサービスの鍵で守り、どの KDC とどの暗号化の種類・時刻差でやり取りするかを一意に決める | SPN、DNS SRV／[DC Locator](../GLOSSARY.md#term-dc-locator)・RODC、時刻許容差（既定 5分）、委任の 3方式、暗号化の種類の選択（2026年の AES 既定） |

<a id="ch31-overview-flow-and-related" name="ch31-overview-flow-and-related"></a>

### 1.3 全体像

クライアント・KDC・対象サービスの三者がどの順序でチケットをやり取りするかを[図31-2](#figure-31-kerberos-04)に示します。

<a id="figure-31-kerberos-04" name="figure-31-kerberos-04"></a>

![図31-2 クライアント、KDC、対象のサービスとチケットの順序](../images/31-kerberos-04.png)

**図31-2**　クライアント、KDC、対象のサービスとチケットの順序

[図31-2](#figure-31-kerberos-04)のとおり、Kerberos 認証は①②③の3つの交換で進みます。①と②の通信先は DC 上の KDC であり、クライアントは①の AS 交換で TGT を受け取り、②の TGS 交換でその TGT を提示して対象サービス宛てのサービスチケットを取得します。③の AP 交換だけが対象サービスへ向かい、受け取ったサービスチケットと認証子を提示します。③の通信は KDC を経由しません。チケットを発行するのは KDC、チケットを検証してリソースへのアクセス可否を判定するのはサービスで、役割が分かれています。

<a id="ch31-basics" name="ch31-basics"></a>

## 2. 基本：Kerberos 認証を成り立たせる仕組み

<a id="ch31-kerberos-roles" name="ch31-kerberos-roles"></a>

### 2.1 KDC、クライアント、サービスと鍵

Kerberos では、クライアントが、KDC の発行したチケットを接続先のサービスに提示し、そのチケットに対応するセッション鍵を持つことを示して、自分の身元を証明します。相互認証を求めた場合は、サービスも同じセッション鍵を使って、自分が正規のサービスであることをクライアントに示します。

<a id="ch31-kerberos-roles-f778a3e" name="ch31-kerberos-roles-f778a3e"></a>

#### 2.1.1 認証の目的と 3つの役割

Kerberos は、ネットワーク上のクライアントとサービスが、相手の身元を確かめるための認証プロトコルです。サービスごとにユーザーのパスワードを送るのではなく、信頼する KDC が発行したチケットと、そのチケットに対応するセッション鍵の所持を利用します。ネットワーク上でパケットを読まれたり複製されたりする可能性を前提とし、秘密をそのまま相手へ提示しません。

Kerberos の認証に関わるのは、クライアント、サービス、KDC の3つの役割です。クライアントは、ユーザー、コンピューター、サービス アカウントのいずれかとして認証を求める側です。サービスは、クライアントからの要求を受ける側です。KDC は、両者が信頼するチケットの発行者で、クライアントとサービスそれぞれの長期鍵を持ち、両者の間で使うセッション鍵を作って配ります。[AD DS](../GLOSSARY.md#term-ad-ds) では DC が KDC として動作し、ドメインのディレクトリをアカウントデータベースとして参照します。[[2]](#ch31-ref-2) 三者の間でチケットが渡る順序は、[図31-2](#figure-31-kerberos-04)に示したとおりです。

リソースにアクセスできるかどうかは、Kerberos の認証とは別に、サービスが判定します。KDC が決めるのは、サービス宛てのチケットを発行するかどうかまでです。利用者がそのサービスのファイルを読めるか、データベースのどの表を更新できるかは、AP 交換（[図31-2](#figure-31-kerberos-04)の③）が成功した後に、サービスが認証の結果と Windows の認可情報を使い、対象の ACL やアプリケーションの権限で評価します。

<a id="ch31-kerberos-roles-ff18ec1" name="ch31-kerberos-roles-ff18ec1"></a>

#### 2.1.2 基本の用語と記法

principal（主体）は認証する主体の名前、realm は KDC が扱う認証領域です。AD では realm の名前はドメインの DNS 名を大文字にした形になり（たとえばドメイン名が `ad.example.com` なら `AD.EXAMPLE.COM`）、realm はドメインごとに1つあり、AD ドメインと1対1で対応します。DNS のゾーンや AD フォレストとは、範囲が異なることがあります。フォレストに複数のドメインがあれば realm も複数あり、別のドメインのサービスを使うときは、それぞれの KDC とアカウントの鍵に加えて、ドメイン間の信頼を経由する紹介（[2.8節](#ch31-realm-referrals)）が必要になります。

サービス名は、たとえば `cifs/srv01.ad.example.com` や `MSSQLSvc/sql01.ad.example.com` のような SPN で表します。クライアントは接続先のサービス名を組み立て、KDC はその SPN を登録しているアカウントを探してチケットを作ります。`sPNMappings` で `HOST/` に代用されるサービス クラスでは、`HOST/` の SPN を登録しているアカウントも対象になります。そのため、IP アドレスが同じでも、DNS に CNAME があっても、該当する SPN がどのアカウントにも登録されていなければ、チケットは発行されません（[2.9.1節](#ch31-names-transport-and-time-35fe3df)、[2.9.3節](#ch31-names-transport-and-time-c73e5d7)、[2.9.4節](#ch31-names-transport-and-time-fb08c5f)）。

TGT（英語表記は ticket-granting ticket）は、TGS に提示してサービスチケットを得るためのチケットです。通常のサービスチケットは、個別のサービスに提示します。Authenticator（認証子）は、チケットに対応するセッション鍵を持っていることと、今回の要求が新しいものであることを示します。PAC は Windows の認可情報を運ぶデータで、X.509 公開鍵証明書や OAuth の JSON Web Token（JWT）とは別のものです。

本章では暗号化されたデータを `E(鍵, 内容)` と表し、鍵の役割を次のように書き分けます。AS 交換で配るクライアントと TGS 間のセッション鍵を `Kct`、TGS 交換で配るクライアントとサービス間のセッション鍵を `Kcs`、`krbtgt` アカウントの長期鍵を `Kkrbtgt`、サービスの長期鍵を `Kservice` とします（鍵の詳細な種類と世代は[3.1節](#ch31-keys-and-kvno)）。これらは、鍵の役割を示すための説明用の記法です。実際のメッセージの処理には、暗号化の種類ごとの完全性保護、鍵利用番号、ASN.1 のデータ、Windows の拡張なども使われます。

<a id="ch31-kerberos-roles-cedc12f" name="ch31-kerberos-roles-cedc12f"></a>

#### 2.1.3 KDC に信頼を集める理由

もし各ユーザーと各サービスが、通信する相手ごとに独立した長期共有鍵を事前配布しなければならないとすると、組合せが増えるにつれて鍵管理が複雑になります。すべての主体同士に共有鍵を持たせる単純モデルなら、n 個の主体に対する組合せは n(n−1)/2 となります。これは信頼された発行者を使う理由を示す比較であり、Kerberos の実際の保存鍵数を数える式ではありません。

Kerberos では、各主体が自分の長期の秘密から作った鍵を KDC と共有し、通信する二者が使う短期のセッション鍵は、KDC が作って両者に配ります。利用者が管理するパスワードは自分のものだけで、サービスが持つ長期鍵も自分の鍵だけです。KDC は、作ったセッション鍵の写しをサービスの鍵で暗号化したチケットに入れ、同じ鍵をクライアント向けの応答にも入れて渡します。鍵を共有する相手が KDC だけになる関係を[図31-3](#figure-31-kerberos-38)に示します。

<a id="figure-31-kerberos-38" name="figure-31-kerberos-38"></a>

![図31-3 KDC に長期鍵を集める仕組み](../images/31-kerberos-38.png)

**図31-3**　KDC に長期鍵を集める仕組み

[図31-3](#figure-31-kerberos-38)では、クライアントとサービスが、それぞれ KDC とだけ長期鍵を共有しています。二者の間には、事前に共有する鍵がありません。二者が接続するときは、KDC が短期のセッション鍵を作り、チケットとクライアント向けの応答で両方へ渡します。そのため、鍵の数は主体の数と同じ n 本で済み、主体どうしが互いに鍵を共有する場合の n(n−1)/2組を管理せずに済みます。

一方で、長期鍵を KDC に集めると、KDC とアカウントデータベースに信頼が集中します。DC の侵害、krbtgt（TGT を保護する鍵を持つアカウント。[3.1.5節](#ch31-keys-and-kvno-f4e10ed)）の鍵の漏えい、サービス アカウントの鍵の誤管理は、ネットワーク上の暗号化だけでは補えません。そのため、認証基盤の管理者、バックアップ、仮想ホスト、復元手順、鍵の更新を強く保護する必要があります。

Active Directory のセキュリティの境界はフォレストです。同じフォレストの中でドメインを分けても、ドメインどうしは互いに隔離されません。別のフォレストや外部のドメインとの信頼（[2.8節](#ch31-realm-referrals)）では、KDC が信頼の鍵で紹介を確かめ、リソース側の DC が受け入れる SID とクレームをフィルタリングで絞ります（[3.5.6節](#ch31-realm-referrals-2190d04)）。どの realm を信頼し、どの SID を受け入れるかを決めておくことで、鍵を配る効率と権限の分離を両立させます。

<a id="ch31-kerberos-roles-5cb7acb" name="ch31-kerberos-roles-5cb7acb"></a>

#### 2.1.4 KDC の 2つの役割と AD DS

KDC は、AS と TGS の2つの論理的な役割を持ちます。AS は初期認証に基づいて TGT を発行します。TGS は TGT と認証子を検証し、対象サービスまたは別 realm の TGS 宛てのチケットを発行します。AD DS では、すべての DC で KDC が動き、各 DC の KDC が AS と TGS の両方の処理を行います。KDC は、ドメインの AD DS データベースをアカウントのデータベースとして使います。[[2]](#ch31-ref-2)[[47]](#ch31-ref-47)

2つの役割と、KDC が参照する AD DS の情報を[図31-4](#figure-31-kerberos-39)に示します。

<a id="figure-31-kerberos-39" name="figure-31-kerberos-39"></a>

![図31-4 KDC の2つの役割と、参照する AD DS の情報](../images/31-kerberos-39.png)

**図31-4**　KDC の2つの役割と、参照する AD DS の情報

[図31-4](#figure-31-kerberos-39)の①は、クライアントが AS に初期認証を求める AS 交換で、AS が TGT を発行します。②は、クライアントが TGT と認証子を示してサービスチケットを求める TGS 交換で、TGS が発行します。この 2つの役割は同じ KDC の中にあり、どちらも AD DS の情報をもとに判断します。サービスにチケットを提示する AP 交換は、KDC を通らず、クライアントとサービスの間で行われます（[図31-2](#figure-31-kerberos-04)の③）。

KDC は、ユーザーの名前、アカウントの状態、対応する鍵、SPN の所有者、グループ情報、信頼、ポリシーなどを、AD DS と関連するコンポーネントから得ます。KDC は鍵を、一般の LDAP 検索ではなく、DC の内部で AD DS データベースから直接参照します。Kerberos の鍵は `supplementalCredentials` に、NT ハッシュは `unicodePwd` に暗号化して保存されており[[28]](#ch31-ref-28)、通常の LDAP 検索では、管理者が実行してもこれらの属性の値は返りません。これらの属性を読み書きするのは、ローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）のコンテキストで動くプロセスです[[27]](#ch31-ref-27)。そのため、アプリケーションが LDAP 検索で鍵を読んで AS の代わりをすることはできません。ただし、[ディレクトリの複製](../GLOSSARY.md#term-ad-replication)の権限（Replicating Directory Changes All）を持つ主体は、複製の要求で秘密を受け取れます（DCSync。[第62章 3.5.1節](62-security-attacks-defense-tier-model.md#ch62-replication-and-pki-d354d55)）。DC はドメインの全アカウントの資格情報を持つ価値の高い標的になるため[[29]](#ch31-ref-29)、DC とそのバックアップ、複製権限は厳重に守る必要があります。

AS と TGS がクライアントと KDC の間の交換であるのに対し、クライアントがサービスチケットを対象のサービスに提示する交換を、AP 交換（KRB_AP_REQ と KRB_AP_REP）と呼びます。チケットを発行する KDC と、チケットを受け取って認可を行うサービスが分かれているため、アクセスが失敗したときに処理が止まった場所は 5つに分けられます。AS での TGT 取得失敗、TGS での対象 SPN の未発見、AP でのチケット復号失敗、PAC 検証の失敗、そして Kerberos 認証後の ACL による拒否です。ACL の拒否も利用者には同じ「アクセス拒否」として表示されるため、画面のメッセージだけでは暗号の障害か権限の不足かを切り分けられません。KDC が返したエラーとサービスが返したエラーを区別すると、原因の段階を絞り込めます（[4.14.1節](#ch31-kerberos-diagnosis-831b553)）。処理が止まる5つの場所を、成功までの段階と対応付けて[図31-5](#figure-31-kerberos-13)に示します。

<a id="figure-31-kerberos-13" name="figure-31-kerberos-13"></a>

![図31-5 アクセスできないときに処理が止まる5つの場所](../images/31-kerberos-13.png)

**図31-5**　アクセスできないときに処理が止まる5つの場所

[図31-5](#figure-31-kerberos-13)では、リソースへのアクセスが①から⑤の 5つの段階を順に通過して成立する流れを示しています。前の段階が成功したときだけ次へ進み、①〜④が Kerberos の認証・検証処理、⑤が Kerberos 成功後にサービス側がリソースの ACL で可否を判定する段階です。どの段階で処理が止まっても利用者には同じ「アクセス拒否」に見えるため、失敗が起きた段階を切り分けて確認することが欠かせません。各段階で返るエラーコードとイベント ID の対応は4.14.1節に整理しています。

<a id="ch31-kerberos-diagnosis-f9b8dba" name="ch31-kerberos-diagnosis-f9b8dba"></a>

KDC の監査イベント（`4768`・`4769`）、サービス側のログオン イベント（`4624`）、リソースの操作ログは、記録する場所と内容が異なります。サービスのコンピューターで認証が成立したかは、そのコンピューターの `4624` で確かめます。クライアントがキャッシュ済みのチケットで接続すると新しい `4769` は出ず、反対に TGS が成功してもネットワーク障害で AP_REQ がサービスへ届かないこともあります。そのため、1つのイベントだけでは要求から利用までの一連の流れを説明できません。

実機で確かめる：[4.2.4 KDC が `lsass.exe` の中で動くことを確認する](#ch31-screen-verify-26-31-a-section)

<a id="ch31-observe-kdc-audit-and-krbtgt" name="ch31-observe-kdc-audit-and-krbtgt"></a>

<a id="ch31-observe-kerberos-4769-audit-policy" name="ch31-observe-kerberos-4769-audit-policy"></a>

#### 2.1.5 KDC の発行記録（イベント 4768・4769）の表示

TGT やサービスチケットを発行するのは KDC の役割なので、発行の監査ログ（イベント `4768`・`4769`）はドメインコントローラーの Security ログにだけ記録され、メンバーサーバーには残りません。

ドメインコントローラーのイベント ビューアー（`eventvwr.msc`）で `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、イベント ID `4769` を開くと、KDC が発行したサービスチケットの記録を確かめられます。あわせて管理者権限の PowerShell で `auditpol` と `Get-WinEvent` をドメインコントローラーとメンバーサーバーの両方で実行し、監査ポリシーの設定状態とイベントの有無を比較します。確認コマンドの例は次のとおりです。

```powershell
Invoke-Command -ComputerName dc01.ad.example.com, srv01.ad.example.com -ScriptBlock {
    hostname
    auditpol /get /subcategory:'Kerberos Service Ticket Operations'
    Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4769 } -MaxEvents 6 -ErrorAction SilentlyContinue |
        Format-Table TimeCreated, Id, TaskDisplayName -AutoSize
}
```

<a id="ch31-screen-verify-26-25" name="ch31-screen-verify-26-25"></a>

![画面31-1 DC の Security ログに記録されたイベント 4769](../images/captures/VERIFY-31-25.png)

**画面31-1**　DC の Security ログに記録されたイベント 4769

| 確認するコンピューター | `Kerberos Service Ticket Operations` 監査 | Security ログのイベント `4769`（期待される結果） |
| --- | --- | --- |
| ドメインコントローラー（KDC が稼働） | `auditpol` で `Success` が有効であることを確認 | サービスチケット発行のたびに `4769` が記録される（[画面31-1](#ch31-screen-verify-26-25)） |
| メンバーサーバー（KDC は停止・無効） | `Success` になっていても KDC は動かない | `4769` は 0件。サービス側で残るのは受け入れ時のログオン イベント `4624` |

[画面31-1](#ch31-screen-verify-26-25)は、ドメインコントローラー（`Computer` が `DC01`）の Security ログに記録されたイベント `4769` です。`Task Category` は `Kerberos Service Ticket Operations`、`Keywords` は `Audit Success` で、`Service Name` にはチケットの発行先のサービス（画面の例では `DC02$`）が入っています。このように、`4768` や `4769` はチケットを発行するドメインコントローラーの Security ログに残ります。`MSDS-SupportedEncryptionTypes`、`Available Keys`、`Ticket Encryption Type` などの読み方は暗号化の種類の実機確認（[4.11.1節](#ch31-screen-verify-26-02-a-section)）と詳細ログ確認（[4.14.4節](#ch31-kerberos-diagnosis-033629d)）に示しています。メンバーサーバーでは `auditpol` 上で監査が `Success` に見えても KDC が動いていないため `4769` は 1件も記録されず、残るのは AP 交換を受け入れた際のイベント `4624` です。調査のときは「発行の記録は DC の `4768`・`4769`」「受け入れの記録はサーバーの `4624`」と見る場所を分けて探します。

<a id="ch31-kerberos-roles-c1eb5fb" name="ch31-kerberos-roles-c1eb5fb"></a>

#### 2.1.6 複数の DC とチケットの検証

ドメイン内の複数の書き込み可能 DC は、そのドメインのアカウントと krbtgt の鍵を複製するため、ある DC が発行した TGT を別の DC が処理できます。ただし、更新や複製の途中では、アカウントの鍵の世代、SPN、グループ、ポリシーに DC 間で差があり得ます。パスワードや SPN を変えた直後は、複製を受け取っていない DC が古い鍵でチケットを作ったり、新しい SPN を知らずにエラーを返したりします（[3.1.8節](#ch31-keys-and-kvno-3567446)、[3.1.9節](#ch31-keys-and-kvno-a6dfed4)）。

発行されたチケットはクライアントが保持し、サービスは受信したときにチケットを検証します。KDC は、ユーザーのチケットやサーバーとの接続を中央の一覧で追跡しません。この仕組みは可用性と効率に役立ちますが、アカウントを変更しても、発行済みのチケットがその時点ですべて無効になるとは限りません。

<a id="ch31-kerberos-roles-keys" name="ch31-kerberos-roles-keys"></a>

#### 2.1.7 長期鍵とセッション鍵

Kerberos の動作は、どの鍵でどのデータを保護するかの組み合わせで決まります。鍵には、アカウントの秘密から作って長く使う鍵と、交換のたびに KDC が作るセッション鍵があり、長く使う鍵には世代があります。AS・TGS・AP の3つの交換でどの鍵がどのデータを保護するかを[図31-6](#figure-31-kerberos-01)に示します。

<a id="figure-31-kerberos-01" name="figure-31-kerberos-01"></a>

![図31-6 AS・TGS・AP 交換と鍵](../images/31-kerberos-01.png)

**図31-6**　AS・TGS・AP 交換と鍵

[図31-6](#figure-31-kerberos-01)では、①②が AS 交換、③④が TGS 交換、⑤が AP 交換に対応します。KDC が扱う krbtgt の鍵とサービスの鍵は、それぞれのチケットの暗号化部分（`enc-part`）を保護する長期鍵です。一方、Kct と Kcs は交換のたびに発行され、クライアントと通信相手が認証子の作成や応答の保護に使うセッション鍵です。長期鍵はアカウントの秘密から作られて世代を重ね、セッション鍵は交換のたびに新しく作られます。以降の節の「長期鍵」と「セッション鍵」も、この意味で使います。

`Kct` はクライアントと TGS の間で、`Kcs` はクライアントとサービスの間で使います（記法は[2.1.2節](#ch31-kerberos-roles-ff18ec1)）。KDC は、それぞれのセッション鍵を使う 2者に、同じ鍵を安全に渡します。2者はこの鍵を、認証子や応答の保護と、必要に応じてメッセージの保護に使います。

TGT の暗号化部分（`enc-part`）には `Kct` が入り、この部分は krbtgt の長期鍵で保護されます。サービスチケットの暗号化部分には `Kcs` が入り、この部分はサービスの長期鍵で保護されます。チケットの暗号化部分の暗号化の種類と、中に入るセッション鍵の暗号化の種類が同じである保証はありません。

さらに詳しく：[3.1 鍵の種類・世代（kvno）と krbtgt の管理](#ch31-keys-and-kvno)

<a id="ch31-windows-authentication-stack" name="ch31-windows-authentication-stack"></a>

### 2.2 Windows の認証基盤での Kerberos

Windows では、Kerberos は認証基盤の部品の 1つとして動きます。アプリケーションは SSPI を通じて Kerberos を使い、取得したチケットは LSA がログオン セッションごとに分けて保持します。そのため、`klist` の出力や通信を調べるときは、どのログオン セッションのチケットかを確かめます。

<a id="ch31-overview-standard-vs-ad" name="ch31-overview-standard-vs-ad"></a>

#### 2.2.1 標準の Kerberos（RFC 4120）と Active Directory の実装・特徴

Kerberos は、Linux／UNIX の MIT Kerberos や Heimdal など、Active Directory 以外の幅広い環境でも使われるオープンな標準プロトコルです。Active Directory は、RFC 4120 に準拠した標準の Kerberos v5 に、Windows ドメインの運用と認可モデルに合わせた独自の実装と拡張を加えています。領域ごとの違いは次の表のとおりです。

| 領域 | 標準 Kerberos v5（RFC 4120 など） | Active Directory（Windows）での実装と特徴 |
|---|---|---|
| **KDC の配置とアカウント基盤** | 専用の KDC サーバーと独自プリンシパルデータベースを別に構築・同期する | 各 DC の `lsass.exe` 内に KDC サービスを統合し、AD DS データベースのアカウントと鍵を直接参照する（すべての DC が KDC として動作）[[47]](#ch31-ref-47) |
| **KDC の見つけ方** | クライアントの設定ファイル（`krb5.conf` など）に KDC を記述する運用が一般的 | DNS の `_kerberos._tcp.<サイト>._sites.dc._msdcs.<ドメイン>`・`_kerberos._tcp.dc._msdcs.<ドメイン>` SRV レコードと DC Locator で最寄りサイトの DC を自動検出する（非 Windows 向けに `_kerberos._tcp.<ドメイン>` も登録する） |
| **サービスの識別と鍵管理** | サービスごとの keytab ファイルを管理者が配布・更新する | コンピューターやサービス アカウントにサービスプリンシパル名（SPN、`servicePrincipalName` 属性）を登録し、コンピューター アカウントやグループ管理サービス アカウント（[gMSA](../GLOSSARY.md#term-gmsa)）のパスワード・鍵を自動で定期更新する |
| **認可情報（グループなど）の扱い** | 標準仕様は認可データの入れ物（`authorization-data`）だけを定め、中身は実装に任せる。グループ所属や権限は各アプリが別途取得するのが一般的 | チケットの暗号化部分に Microsoft 拡張の **特権属性証明書（PAC）**（MS-PAC）を埋め込み、SID・所属グループ・クレームをそのままサービスへ運ぶ |
| **認証方式の自動選択** | アプリが Generic Security Service API（GSS-API）などの Kerberos ライブラリを直接呼び出す | Windows の **SSPI／Negotiate（SPNEGO）** がアプリと認証方式の間に入り、Kerberos を優先して使えない条件だけ NTLM へ切り替える |
| **多段委任** | 標準の Proxy／Forwarding（TGT 転送）が中心 | 転送範囲を厳密に絞れる **制約付き委任**（S4U2Self／S4U2Proxy。S4U は Service for User の略）や **リソースベースの制約付き委任（RBCD）**（MS-SFU）を提供する |
| **鍵と信頼の管理** | realm 間の信頼鍵を双方で手動交換する | `krbtgt`（RODC ごとの `krbtgt_<番号>` を含む）と信頼のアカウントを AD が作り、鍵を DC に保存して複製する。信頼のパスワードは自動で更新されるが、`krbtgt` のパスワードは管理者が定期的にリセットする（[3.1.5節](#ch31-keys-and-kvno-f4e10ed)） |

この表の違いを、標準の Kerberos に何が加わったかで整理すると、[図31-7](#figure-31-kerberos-37)のように 3つのまとまりに分けられます。

<a id="figure-31-kerberos-37" name="figure-31-kerberos-37"></a>

![図31-7 標準の Kerberos と、Windows・AD が加えたもの](../images/31-kerberos-37.png)

**図31-7**　標準の Kerberos と、Windows・AD が加えたもの

[図31-7](#figure-31-kerberos-37)の「標準の Kerberos v5」は、RFC 4120 が定める共通の部分で、AS・TGS・AP の 3つの交換、チケットと鍵、認証子、proxy と転送 TGT からなります。MIT Kerberos や Heimdal など、非 Windows の実装とも共通です。「Windows が加えた拡張」の PAC、S4U と RBCD、クレームは、Microsoft が MS-PAC、MS-SFU、MS-KILE で定めた仕様です[[5]](#ch31-ref-5)[[6]](#ch31-ref-6)[[10]](#ch31-ref-10)。「AD と Windows の基盤」は、DC で動く KDC、DNS の SRV レコードによる KDC の探索、SPN、SSPI と Negotiate など、ドメインの運用に合わせて Windows が用意した仕組みです。非 Windows の機器と組み合わせるときは、標準の部分が共通でも、拡張と基盤の部分が相互運用の条件になります（[3.8.2節](#ch31-version-differences-22cdf0f)）。

<a id="ch31-windows-authentication-stack-ecdf51d" name="ch31-windows-authentication-stack-ecdf51d"></a>

#### 2.2.2 SSP と SSPI：アプリケーションと認証の分離

Windows の Kerberos クライアントはセキュリティ サポート プロバイダー（SSP、Security Support Provider）として実装され、アプリケーションは SSPI を通じて認証コンテキストを利用します。LDAP、SMB、HTTP、リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）などは、それぞれの通信で SSPI の認証用データを相手へ運びます。そのため、アプリケーションは Kerberos の鍵の管理を自分で実装せずに済みます。[[1]](#ch31-ref-1)[[2]](#ch31-ref-2)

SSPI の関数は、相手へ送る認証データ、交換を続ける必要があるかどうか、成功か失敗か、利用できるセキュリティ機能などを呼び出し元に返します。相手側もそのデータを SSPI へ渡して検証します。「SSPI トークン」はこの通信データであり、[第37章 2.1節](37-access-tokens.md#ch37-token-purpose)の Windows [アクセストークン](../GLOSSARY.md#term-access-token)[[18]](#ch31-ref-18)とは別です。

Kerberos の AS／TGS メッセージはクライアントと KDC の間を、AP メッセージはクライアントと対象サービスの間を流れます。対象サービスは、KDC の 88番ポートではなく、自分の業務プロトコルの通信の中で AP メッセージを受け取ります。HTTP なら HTTP の認証ヘッダー、SMB ならセッション確立の認証データとして AP が運ばれます。

送信側の SSPI が返した認証データを、アプリケーションが通信に載せます。受信側のアプリケーションはそれを自分の SSPI へ渡します。アプリケーション・SSPI・認証パッケージの層と、AS・TGS の通信との関係を[図31-8](#figure-31-kerberos-06)に示します。

<a id="figure-31-kerberos-06" name="figure-31-kerberos-06"></a>

![図31-8 アプリケーションと認証パッケージの境界](../images/31-kerberos-06.png)

**図31-8**　アプリケーションと認証パッケージの境界

[図31-8](#figure-31-kerberos-06)が示すように、クライアント側とサービス側のどちらでも、アプリケーションは SSPI を介して認証パッケージを呼び出します。認証データのやり取りは、アプリケーション同士が SMB や HTTP などの業務プロトコルに載せて運びます。一方、AS 交換と TGS 交換はアプリケーションを経由せず、クライアントの認証パッケージが KDC へ直接通信してチケットを取得します。

実機で確かめる：[4.4.3 サービス接続の通信に載る AP_REQ と AP_REP](#ch31-as-tgs-ap-exchanges-607373e)

<a id="ch31-windows-authentication-stack-358b94f" name="ch31-windows-authentication-stack-358b94f"></a>

#### 2.2.3 Negotiate による認証方式の選択

Negotiate は認証方式を選ぶ SSP であり、Kerberos を利用できる条件なら優先し、ポリシーや相手側の対応状況によって NTLM などが選ばれる場合があります。Negotiate を設定したこと、ブラウザーが統合認証を使ったこと、SSO が成功したことだけでは、実際に Kerberos を使った証拠にはなりません。

Negotiate は、対象の SPN のチケットを得られないと NTLM に切り替えます（フォールバック）。たとえば KDC が `KDC_ERR_S_PRINCIPAL_UNKNOWN` を返すと、クライアントは自動で NTLM を使って認証し直します[[35]](#ch31-ref-35)。また、IP アドレスで接続した場合、Windows は既定では Kerberos を試さず、NTLM などを使います[[26]](#ch31-ref-26)。

NTLM への切り替えで接続が成功すると、利用者には成功しか見えず、SPN の不足や名前の問題が隠れます。NTLM を制限している環境では、隠れていた同じ問題が失敗として表に出ます。実際に Kerberos が使われたかを見分けるには、`klist` の出力に対象の SPN のチケットがあるかを確かめるのが確実です。なお、Kerberos のエラーの中には、NTLM に切り替わらず、そのまま認証の失敗になるものもあります。NTLM が選ばれるほかの場面は、[第32章](32-ntlm-authentication.md#ch32-overview-usage)にまとめてあります。この選択の分岐を[図31-9](#figure-31-kerberos-14)に示します。

<a id="figure-31-kerberos-14" name="figure-31-kerberos-14"></a>

![図31-9 Negotiate が Kerberos と NTLM を選ぶ流れ](../images/31-kerberos-14.png)

**図31-9**　Negotiate が Kerberos と NTLM を選ぶ流れ

[図31-9](#figure-31-kerberos-14)に示すとおり、アプリケーションが Negotiate を指定して認証を求めると、Kerberos を利用できる条件がそろっているときは Kerberos で認証し、使えないときは NTLM へ切り替えます。ポリシーで NTLM を制限・禁止している環境では、切り替えが拒否されて認証そのものが失敗します。

NTLM への切り替えが起きる場面のうち、クライアントが DC（KDC）に直接届かない場合と、ローカル アカウントで別のコンピューターのリソースに接続する場合には、Microsoft が IAKerb と Local KDC を開発しています[[41]](#ch31-ref-41)。IAKerb は、クライアントが KDC に届かないときに、接続先のサービスが Kerberos のやり取りを中継し、NTLM に切り替えずにドメインの資格情報で Kerberos 認証を続けられるようにします。Local KDC は、ローカル アカウントのための Windows の中の KDC で、ワークグループやドメインに参加していないコンピューターの間でも、ローカル アカウントを Kerberos で認証できるようにします[[41]](#ch31-ref-41)。

両者は 2026年6月に Windows Insider でプレビューとして公開され、その後のプレビュー ビルドで IAKerb が既定で有効になっています。Windows Server 2025 と Windows 11 での一般提供は予定として示されている段階で[[42]](#ch31-ref-42)、2026年11月16日の時点では、どちらもプレビューでだけ使えます。製品版の Windows Server 2025 では、NTLM への切り替えは従来どおり起きます。Microsoft は、これらで NTLM への依存がすべてなくなるわけではないとしています[[41]](#ch31-ref-41)。

現在すぐ使える KDC 中継の仕組みとしては、クライアントの[グループポリシー](../GLOSSARY.md#term-group-policy)でプロキシを指定して HTTPS 経由で中継する KDC プロキシ（MS-KKDCP）があります（[2.10.1節](#ch31-names-transport-and-time-69a425a)）。NTLM の非推奨化と削減計画は段階的に進められています（[第32章](32-ntlm-authentication.md#ch32-reduction-plan)）。

実機で確かめる：[4.2.1 接続先の指定による認証方式の違いを確認する](#ch31-screen-verify-26-28-section)、[4.2.2 接続先のサーバーのイベント 4624 で Kerberos のログオンを見分ける](#ch31-screen-verify-26-29-a-section)

<a id="ch31-windows-authentication-stack-12528c6" name="ch31-windows-authentication-stack-12528c6"></a>

#### 2.2.4 LSA とログオン セッションごとのキャッシュ

LSA はログオン セッション（LUID：Locally Unique Identifier）ごとに資格情報とチケット キャッシュを分けて管理し、Kerberos SSP がそのセッション内でチケットと鍵を取得・更新します。対話型ログオン、ユーザーアカウント制御（UAC）で昇格したコンソール、サービス ログオンは、それぞれ別のセッションになります。そのため、管理者が自分のコマンド プロンプトで `klist` を実行して見えるのは、そのコマンド プロンプトのセッションのキャッシュです。障害を起こしたサービスや別のプロセスは、別のセッションのキャッシュを使っていることがあります。

クライアント端末のローカル管理者であるドメイン ユーザーがサインインすると、UAC によって、通常権限のトークンと昇格したトークンの 2つのログオン セッションが作られ、それぞれが別の LogonId とチケット キャッシュを持ちます[[25]](#ch31-ref-25)。`0x3e7` は LocalSystem の固定の LUID で[[24]](#ch31-ref-24)、`SYSTEM` として動くサービスは、そのセッションにあるコンピューター アカウントの TGT とサービスチケットを使います。サービスの認証障害を調べるときは、対象サービスの LogonId を特定し、その LUID のキャッシュを確認します[[38]](#ch31-ref-38)。この関係を[図31-10](#figure-31-kerberos-15)にまとめます。

<a id="figure-31-kerberos-15" name="figure-31-kerberos-15"></a>

![図31-10 ログオンセッションごとのチケットのキャッシュ](../images/31-kerberos-15.png)

**図31-10**　ログオンセッションごとのチケットのキャッシュ

[図31-10](#figure-31-kerberos-15)では、クライアントの LSA がログオン セッションごとに独立したチケット キャッシュを管理する様子を示しています（図中のチケット件数と LogonId は一例です）。同じユーザーであっても、通常の PowerShell と管理者として実行した PowerShell は異なる LogonId を持ち、それぞれ別のキャッシュを保持します。さらに `SYSTEM` として動作するサービスは `0x3e7` のセッションにあり、コンピューター アカウントのチケットを使います。`klist` を引数なしで実行すると現在のセッションのキャッシュだけが表示されるため、別セッションのチケットを確認したいときは `-li` で LogonId を指定します。

チケットと鍵は LSA が管理し、アプリケーションは LSA が提供する SSPI などの API を通じて、それらを間接的に使います。Credential Guard を有効にすると、TGT などは仮想化ベースのセキュリティ（VBS）で保護された領域に分離されます[[9]](#ch31-ref-9)。

実機で確かめる：[4.3.1 ログオン セッションごとのチケット キャッシュを確認する](#ch31-screen-verify-26-32-section)

<a id="ch31-windows-authentication-stack-d5fba73" name="ch31-windows-authentication-stack-d5fba73"></a>

#### 2.2.5 対話型ログオンとローカルログオン

サインイン画面から受け取った資格情報は、資格情報プロバイダー（Credential Provider。Windows Server 2008 で旧来の GINA（Graphical Identification and Authentication）を置き換えた仕組み[[17]](#ch31-ref-17)）を通じて LSA の認証パッケージへ渡されます。ドメイン アカウントのオンラインのサインインでは、このうち Kerberos の認証パッケージが DC から TGT を取得します。資格情報プロバイダーからデスクトップ開始までのサインイン処理全体は対話型ログオンの一部として動きます（[第33章 2.5節](33-interactive-logon.md#ch33-online-domain-logon)）。

Windows のドメイン ログオンは、Kerberos で得た主体と認可情報から、端末のログオン セッションと Windows のトークンを構成します。端末に対する認証や、ローカル グループと権利の評価も関係します。そのため、ログオンが成立するには、DC から TGT を得ることに加えて、端末側のログオンの許可の評価も通る必要があります。

ドメインのアカウントで対話型ログオン（種類 2）をすると、DC の記録と端末のチケット キャッシュには次のように残ります。

| 確認する場所 | 結果 |
| --- | --- |
| DC のイベント `4768` | `krbtgt` の TGT を発行した |
| DC のイベント `4769`（`4768` と同じ時刻） | `Service Name` は端末のコンピューター アカウント `CLIENT01$`。`host/client01.ad.example.com` のような SPN の形ではない |
| 端末の `klist -li <ログオン ID>` | `Cached Tickets: (1)`。TGT だけで、端末自身のサービスチケットはない |

ログオンの処理は、TGT に続けて端末自身のコンピューター アカウント宛てのサービスチケットを得ますが、そのチケットは利用者のチケット キャッシュに残りません。コンソールからのサインインでは、直後の `klist` に並ぶのは TGT と DC 宛てのサービスチケットです。上の表とは枚数が違いますが、端末自身宛てのチケットがないことは同じです（[第33章 4.2.1節](33-interactive-logon.md#ch33-screen-verify-28-04-a-section)）。

ローカルセキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）アカウントのパスワードによるログオンは、通常、ドメインの KDC の AS ではなく、MSV1_0 などのローカル認証処理が行います。この処理は、ネットワーク上で NTLMv1 を使う認証とは別の仕組みです。そのため、Windows Server 2025 で NTLMv1 が削除されたあとも、ローカル SAM のログオンは引き続き利用できます。

オフラインのキャッシュ ドメイン ログオンは、DC に AS 要求を送って新しい TGT を得るオンラインの認証とは別の処理です。キャッシュ ログオンでは端末が DC と通信しないので、TGT もサービスチケットもまだありません。画面にドメインのユーザー名が出てデスクトップが使えても、Kerberos のオンライン認証が成功したことの証拠にはなりません。ネットワークが戻った後に、チケットの取得とサービスへの認証が行われるので、それらはログオンとは別に確かめます。3つのログオンで TGT が得られるかどうかを[図31-11](#figure-31-kerberos-40)で比べます。

<a id="figure-31-kerberos-40" name="figure-31-kerberos-40"></a>

![図31-11 ログオンの種類と、TGT を得られるか](../images/31-kerberos-40.png)

**図31-11**　ログオンの種類と、TGT を得られるか

[図31-11](#figure-31-kerberos-40)の 3つのログオンのうち、TGT を新たに得られるのは、DC に AS 要求を送る「ドメインのオンライン ログオン」だけです。「キャッシュ ログオン」は、DC と通信せず端末に保存した検証情報で確かめるので、デスクトップが使えても TGT はまだなく、ネットワークが戻ってからチケットを取得します。「ローカル アカウントのログオン」は、通常はドメインの KDC の AS では処理されず、MSV1_0 などのローカルの認証処理で扱われます。Kerberos で接続できない症状を調べるときは、まず今回のログオンがどの種類かを確かめます。

ドメイン アカウントのオンライン ログオンとキャッシュ ログオンを、[第33章 4.2.1節](33-interactive-logon.md#ch33-screen-verify-28-04-a-section)の実機確認で比べると次のようになります。

| サインインの状態 | イベント `4624` の `Logon Type` | `klist` の表示 | 共有への接続 |
| --- | --- | --- | --- |
| オンライン（DC に届く） | `2`（Interactive） | TGT とサービスチケットがある | 成功する |
| キャッシュ ログオン（DC に届かない） | `11`（CachedInteractive） | `Cached Tickets: (0)`（TGT がない） | 失敗する（`PathNotFound`） |

通常のユーザー プロセスは、ログオンで作られたプライマリ トークンでリソースにアクセスします。一方、サービスが利用者の代理で処理するときは、利用者を偽装した偽装トークンでアクセスします。同じ利用者の操作でも、どちらのトークンを使ったかで、偽装のレベルや委任の有無による制約が変わります（[第33章 2.3節](33-interactive-logon.md#ch33-sessions-and-tokens)、[第37章 2.2節](37-access-tokens.md#ch37-token-kinds)）。

実機で確かめる：[第33章 4.2.1節](33-interactive-logon.md#ch33-screen-verify-28-04-a-section)

<a id="ch31-windows-authentication-stack-9e35d13" name="ch31-windows-authentication-stack-9e35d13"></a>

#### 2.2.6 キャッシュ ログオンの後にチケットが足りない例

例として、利用者が外出先でドメイン参加の端末にキャッシュ ログオンし、その後に VPN を張って共有へ接続するとします。キャッシュ ログオンそのものは、DC に新しい AS 要求を送らず、端末の検証情報でローカルの利用コンテキストを作ります。

VPN がつながった後に、必要な KDC と DNS に到達でき、使える資格情報で新しい TGT を取得できれば、共有の Kerberos 認証を開始できる場合があります。VPN で許される通信が共有の 445番ポートだけで、DNS と KDC への通信が通らない場合は、デスクトップは使えても、共有のサービスチケットを取得できず、共有へ Kerberos で認証できません。

利用者が別の端末でパスワードを変えていた場合、オフラインの端末が検証に使うキャッシュは古いパスワードのもので、DC にある新しいパスワードの秘密とは一致しません。古いパスワードでデスクトップに入れたのは、端末のキャッシュの値と照合して一致したためで、DC がその古いパスワードでオンラインの認証を許可したわけではありません。

調べるときは、今回のログオンの種別、TGT の有無と取得時刻、VPN を確立した時刻、DNS の設定、接続先の SPN、実際に使われた認証パッケージを記録します。`klist` は、実行したログオン セッションのキャッシュを表示します（[2.2.4節](#ch31-windows-authentication-stack-12528c6)）。別のユーザーで昇格したコンソールで実行すると、元のアプリケーションのキャッシュとは別のものを読むことになります。

実機で確かめる：[第33章 4.2.1節](33-interactive-logon.md#ch33-screen-verify-28-04-a-section)

さらに詳しく：[3.3 KDC のメッセージ、SSPI コンテキストと通信](#ch31-messages-and-transport)

<a id="ch31-as-tgs-ap-exchanges" name="ch31-as-tgs-ap-exchanges"></a>
<a id="ch31-as-exchange" name="ch31-as-exchange"></a>

### 2.3 AS 交換と事前認証

Kerberos の認証は、初期認証で TGT を得る AS 交換、TGT でサービスチケットを得る TGS 交換、サービスチケットをサービスに提示する AP 交換の 3つの交換で進みます。各交換は要求と応答から成り、全体では次の表の 6つの論理メッセージをやり取りします（役割と記法は[2.1節](#ch31-kerberos-roles)）。

| 段階 | 宛先 | 運ぶ主な情報・保護の鍵 | 返る情報 |
| --- | --- | --- | --- |
| AS_REQ | アカウント realm の KDC | パスワード型または公開鍵型の事前認証 | AS_REP またはエラー |
| AS_REP | クライアント | KDC からの鍵・応答の保護 | TGT とセッション鍵 Kct |
| TGS_REQ | TGT を受け取れる KDC | TGT と Kct で保護した認証子 | TGS_REP またはエラー |
| TGS_REP | クライアント | TGS との鍵による応答保護 | サービスチケットと Kcs、または紹介 TGT |
| AP_REQ | 対象サービス | サービスチケットと Kcs で保護した認証子 | AP_REP、成功状態、またはエラー |
| AP_REP | クライアント | Kcs などで保護した元の認証子の時刻 | 相互認証とコンテキスト |

<a id="ch31-as-tgs-ap-exchanges-71f102b" name="ch31-as-tgs-ap-exchanges-71f102b"></a>
<a id="ch31-as-tgs-ap-exchanges-e3a1883" name="ch31-as-tgs-ap-exchanges-e3a1883"></a>

#### 2.3.1 AS 交換と初期要求（AS_REQ）

AS 交換は、クライアントが KDC に初期認証を行って TGT を得る交換です。AS_REQ は、プロトコルのバージョン、メッセージ型、事前認証データ、KDC 要求本体を含みます。要求本体には、KDCOptions、クライアント名、realm、宛先名、希望する時刻、nonce、利用できる暗号化の種類、省略できるアドレス情報などがあります。通常の初期 TGT の要求では、宛先は `krbtgt/<realm>`（チケット付与サービス）です。

nonce は、クライアントが要求と応答を対応付けるための値で、応答のクライアント向け暗号化部分で返ってきます。クライアントは値が一致するかを確かめ、さらに時刻、事前認証、暗号による保護、応答の名前と realm が整合しているかも併せて検証します。

要求に載せる暗号化の種類の一覧は、クライアントが使える型を示すもので、アカウントの鍵がそのすべての型で使えることを示すものではありません。実際に使われる型は、KDC の許可、アカウントの鍵、事前認証の方式、要求するセッション鍵の能力で決まります。AS 応答の暗号化の種類、TGT の暗号化部分の暗号化の種類、TGT 内の Kct の暗号化の種類はこうして独立に決まるので、それぞれを確かめます。

<a id="ch31-as-tgs-ap-exchanges-2c11c3a" name="ch31-as-tgs-ap-exchanges-2c11c3a"></a>

#### 2.3.2 PREAUTH_REQUIRED と事前認証

クライアントは、最初の要求では十分な事前認証の情報を持たないことがあります。このとき KDC は KDC_ERR_PREAUTH_REQUIRED を返し、使える事前認証方式や鍵導出用の salt（realm とアカウント名から組み立てる文字列）などの情報を知らせます。これは最初の要求に事前認証データが付いていないときの正常な交渉応答であり、Microsoft も正常な動作として扱っています[[35]](#ch31-ref-35)。そのため、このエラー応答が 1件記録されただけでは、ログオンの失敗とは判断できません。

クライアントは通知された方式に従って事前認証データを付けて要求し直します。パスワード型ではアカウントの長期鍵で保護したタイムスタンプを KDC が検証し、公開鍵による初期認証（[PKINIT](../GLOSSARY.md#term-pkinit)）では公開鍵方式のデータを使います。事前認証データの型は、そのとき使う方式によって決まります。AS_REQ から AS_REP までの流れを[図31-12](#figure-31-kerberos-08)に示します。

<a id="figure-31-kerberos-08" name="figure-31-kerberos-08"></a>

![図31-12 AS 交換で最初の TGT を受け取る](../images/31-kerberos-08.png)

**図31-12**　AS 交換で最初の TGT を受け取る

[図31-12](#figure-31-kerberos-08)のとおり、AS 交換は①から④のやり取りで進みます。まず①でクライアントが事前認証なしの AS_REQ を送ると、KDC は②で PREAUTH_REQUIRED を返し、利用できる事前認証方式と salt を通知します。これは障害ではなく正常な手順の一部です。これを受けてクライアントが③で事前認証データを付けて送り直し、検証に通ると、④の AS_REP で TGT とクライアント向けの暗号化部分が返されます。クライアントは自分向けの部分を復号してセッション鍵 Kct を取り出し、受け取った TGT を次の TGS 交換で KDC へ提示します。なお、実際の往復回数は事前認証の方式やエラーの有無によって増減します（[4.4.1節](#ch31-screen-verify-26-06-a-section)）。

実機で確かめる：[4.4.1 AS 交換（PREAUTH_REQUIRED と AS_REP）を確認する](#ch31-screen-verify-26-06-a-section)

<a id="ch31-as-tgs-ap-exchanges-be9a5d7" name="ch31-as-tgs-ap-exchanges-be9a5d7"></a>

#### 2.3.3 AS 要求に対する KDC の検証

KDC は、クライアントをアカウントに解決し、事前認証における鍵や証明書の所持、時刻、アカウントの状態、利用の制約などを確認します。秘密の確認に成功しても、アカウントが無効だったり期限が切れていたり、要求された動作がポリシーに合わなかったりすれば、KDC は発行を拒否し得ます。

KDC は新しい Kct を用意し、TGT の内部にクライアント情報、Kct、時刻、フラグ、必要な認可情報を入れて、krbtgt の鍵で保護します。これとは別に、クライアント向けの暗号化された応答を作り、Kct、有効期間、nonce などを返します。

実機で確かめる：[4.14.1 エラーから止まった段階を読む](#ch31-kerberos-diagnosis-831b553)、[4.14.4 KDC のイベントとクライアント側の詳細ログ（LogLevel）を確認する](#ch31-kerberos-diagnosis-033629d)

<a id="ch31-as-tgs-ap-exchanges-a05294a" name="ch31-as-tgs-ap-exchanges-a05294a"></a>

#### 2.3.4 AS_REP

論理的には、AS_REP には `TGT = E(Kkrbtgt, クライアント情報・Kct・時刻・PAC など)` と、`E(Kreply, Kct・nonce・有効期間など)` が入っています。後者はクライアント向けの部分で、応答の保護に使う鍵 `Kreply` で暗号化されます。`Kreply` は、パスワード型ではクライアントのアカウントの鍵から、公開鍵型では PKINIT で得た鍵などから決まります。

クライアントは、自分向けの部分を復号し、要求との整合性を確認して、TGT と Kct をログオン セッションのキャッシュに保持します。返される AS_REP には 2つの鍵バージョン番号（`kvno`：Key Version Number）が含まれ、チケット部分の `kvno` は `krbtgt` の鍵世代、クライアント向け暗号化部分の `kvno` はクライアント アカウントの鍵世代を表します。TGT は krbtgt の鍵で保護されているので、クライアントは TGT の内部の PAC を書き換えて TGS に送ることはできません。TGT の保護と、クライアント向けの鍵の配布が分かれていることが、この構造の要点です。

<a id="ch31-as-tgs-ap-exchanges-a0a91cb" name="ch31-as-tgs-ap-exchanges-a0a91cb"></a>

#### 2.3.5 事前認証の防御上の意味

事前認証は、KDC がチケットを返す前に、クライアントが資格情報を持っていることを確かめる仕組みです。パスワード型では鍵で保護したタイムスタンプなど、公開鍵型では秘密鍵の所持を示すデータを使います。これにより、アカウントの秘密で保護した初期応答を受け取れるのは、資格情報を示した相手だけになります。

事前認証が防ぐのは、資格情報を示さない第三者への初期応答の配布です。弱いパスワードや侵害された端末の危険には、失敗回数の制限などのアカウント ポリシー、機械が生成する秘密、公開鍵の資格情報、Flexible Authentication Secure Tunneling（FAST）、資格情報を使うホストの安全性で備えます。FAST（Windows の Kerberos armoring）は端末の TGT で事前認証を包んで保護する仕組みです（[3.7.8節](#ch31-pkinit-fast-and-claims-54f9e10)）。事前認証は多要素認証の代わりにはなりません。

古いクライアントとの互換のために事前認証を不要にしたアカウントについて、管理者はその設定が今も必要かを監査します。事前認証を不要にする設定は、応答の暗号化部分を秘密の推測に使う攻撃（[第62章](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection-5050fba)の AS-REP Roasting）の前提になります。時刻同期の障害による失敗を避けようとしてこの設定を広く付けると、時刻の問題は解決しないまま、安全性だけが下がります。事前認証に対応するクライアントやライブラリーに更新し、正常な事前認証と時刻同期を成立させます。

Kerberos の認証失敗を診断するときは、パスワードやスマートカードの PIN をログに出しません。記録するのは、対象の主体、方式、時刻、KDC、エラー、更新状態などのメタデータです。利用者へ秘密の再入力を繰り返させる前に、アカウント解決・証明書信頼・時刻・暗号鍵・ポリシーのどの検証が失敗したかを確認します。

<a id="ch31-observe-no-preauth-accounts-check" name="ch31-observe-no-preauth-accounts-check"></a>

#### 2.3.6 事前認証を不要にしたアカウントの表示

既定では、KDC は AS 交換の中で事前認証（暗号化タイムスタンプなど）を求め、本人が鍵を持っていることを確かめてから AS_REP を返します。事前認証を不要にする設定（`DoesNotRequirePreAuth = True`）にすると、第三者でも AS_REP を取得してオフラインでパスワード推測（AS-REP Roasting）を仕掛けられる状態になります。

| `DoesNotRequirePreAuth` の状態 | AS 交換の動作 | セキュリティ上の影響 |
| --- | --- | --- |
| `False`（事前認証が必要。既定） | 初回 AS_REQ に `PREAUTH_REQUIRED`（25）を返し、暗号化タイムスタンプ付きの再要求で本人を確認してから TGT を発行 | 秘密鍵の所持を確かめてから AS_REP を返す |
| `True`（事前認証が不要） | 事前認証なしで初回 AS_REQ に対してすぐ暗号化部分を含む AS_REP を返す | 第三者でも AS_REP を取得でき、オフライン推測の対象になる |

ドメインコントローラー（または AD 管理ツールを入れた管理端末）の PowerShell で、事前認証を不要に設定されたアカウントがドメイン内に残っていないかを検索します。コンピューターなどユーザー以外のアカウントも含めて漏れなく調べるときは、`userAccountControl` の `DONT_REQ_PREAUTH`（`0x400000` = `4194304`）を LDAP フィルターで検索します。

```powershell
# ユーザー アカウントを対象に確認する
Get-ADUser -Filter 'DoesNotRequirePreAuth -eq $true' -Server dc01.ad.example.com |
    Select-Object Name, SamAccountName |
    Format-Table -AutoSize

'DoesNotRequirePreAuth count: ' + @(
    Get-ADUser -Filter 'DoesNotRequirePreAuth -eq $true' -Server dc01.ad.example.com
).Count

# コンピューターを含む全アカウントを対象にする場合
Get-ADObject -LDAPFilter '(userAccountControl:1.2.840.113556.1.4.803:=4194304)' -Server dc01.ad.example.com
```

<a id="ch31-screen-verify-26-24" name="ch31-screen-verify-26-24"></a>

![画面31-2 DoesNotRequirePreAuth=TRUE アカウントの検索結果と件数](../images/captures/VERIFY-31-24.png)

**画面31-2**　DoesNotRequirePreAuth=TRUE アカウントの検索結果と件数

[画面31-2](#ch31-screen-verify-26-24)では検索結果が空で `DoesNotRequirePreAuth count: 0` となっており、事前認証を不要にしたアカウントがないことが分かります。ここに 1件でもアカウントが挙がったときは、古いシステムとの互換要件が本当に残っているかを点検し、不要であれば設定を解除します。

さらに詳しく：[3.3 KDC のメッセージ、SSPI コンテキストと通信](#ch31-messages-and-transport)、[3.7 拡張認証仕様（PKINIT・FAST・クレーム・User-to-user）](#ch31-pkinit-fast-and-claims)

<a id="ch31-tgs-exchange" name="ch31-tgs-exchange"></a>

### 2.4 TGS 交換とサービスチケットのキャッシュ

AS 交換で TGT を得たクライアントは、サービス宛てのチケットが必要になると、TGT を使って TGS 交換を行います。同じサービス向けの有効なチケットがキャッシュにあれば、TGS 交換は省きます。

<a id="ch31-as-tgs-ap-exchanges-dca466e" name="ch31-as-tgs-ap-exchanges-dca466e"></a>
<a id="ch31-as-tgs-ap-exchanges-54fcfe2" name="ch31-as-tgs-ap-exchanges-54fcfe2"></a>

#### 2.4.1 TGS 交換とキャッシュによる省略

TGS 交換は、TGT を KDC に示して、個別のサービス宛てのチケットを得る交換です。対象のサービスへ接続する前に、クライアントは適切なサービスチケットがキャッシュにあるかを確認します。使えるチケットがあれば、新しい TGS 交換を省略し、AP の新しい認証子を作って利用します。なければ、使える TGT で TGS に要求します。キャッシュの有無による処理の分岐を[図31-13](#figure-31-kerberos-18)に示します。

<a id="figure-31-kerberos-18" name="figure-31-kerberos-18"></a>

![図31-13 サービスチケットがキャッシュにあるかの分岐](../images/31-kerberos-18.png)

**図31-13**　サービスチケットがキャッシュにあるかの分岐

[図31-13](#figure-31-kerberos-18)の分岐では、対象 SPN・有効期限・フラグなどの条件を満たすサービスチケットがキャッシュにあれば、クライアントは TGS 交換を省いてそのまま新しい認証子を作り、AP 交換へ移ります。該当するチケットがキャッシュにない場合だけ、TGT を使って TGS 交換でサービスチケットを取得し、キャッシュへ保存してから AP 交換へ移ります。サービスが別のドメインにある場合は、TGS 交換の中で紹介をたどります（[2.8節](#ch31-realm-referrals)）。`klist purge` でキャッシュを消した後は、該当するチケットがキャッシュにない場合と同じ経路でサービスチケットを取り直します。

同じ SPN に再び接続するとき、有効期限内のサービスチケットがキャッシュに残っていれば、TGS 交換は起きません。SMB のセッションのようなアプリケーション層の接続が閉じて、AP 交換をやり直す場合も同じです。反対に、同じサーバー宛てでも異なる SPN を要求すれば、別に TGS 交換が行われます。

キャッシュを使い回せるかどうかは、サービス名、realm、資格情報のコンテキスト、フラグなどが一致するかで決まります。そのため、別のユーザーのキャッシュ、別の SPN、別の realm のチケットを、サーバーの IP アドレスが同じというだけの理由で再利用することはありません。名前の変更、別名、SPN の扱いによって、キャッシュの内容や発行されるチケットの数も変わります。

シングルサインオンで利用者に見える操作と、その裏で動く Kerberos の交換との対応を、[図31-14](#figure-31-kerberos-36)に示します。

<a id="figure-31-kerberos-36" name="figure-31-kerberos-36"></a>

![図31-14 利用者に見える操作と、裏で動く Kerberos](../images/31-kerberos-36.png)

**図31-14**　利用者に見える操作と、裏で動く Kerberos

[図31-14](#figure-31-kerberos-36)の「利用者に見える操作」で、パスワードを入力するのは①のサインインの1回だけです。②から④では、ファイル共有、業務 Web アプリ、データベースを、追加の入力なしで開けます。この間に「裏で動く Kerberos」では、①のサインインで AS 交換によって TGT を取得し、②から④では、接続先ごとに同じ TGT を使って TGS 交換でチケットを取得し、AP 交換で提示します。すべての接続が同じ TGT をもとにするので、利用者はパスワードを入力し直さずに済みます。

実機で確かめる：[4.2.3 1つの TGT から複数のサービスチケットを得るシングルサインオンを確認する](#ch31-screen-verify-26-30-section)、[4.4.2 同じサービスへの再接続による TGS 交換の省略を確認する](#ch31-screen-verify-26-07-a-section)

<a id="ch31-as-tgs-ap-exchanges-2795b4f" name="ch31-as-tgs-ap-exchanges-2795b4f"></a>

#### 2.4.2 TGS_REQ

TGS_REQ は AS_REQ と共通の KDC 要求の構造を使い、事前認証データの PA-TGS-REQ に、TGT と Kct で保護した認証子を含む AP_REQ を入れます。要求本体には、対象の SPN、realm、希望する時刻、nonce、暗号化の種類、KDCOptions などが入ります。

TGS の認証子には、要求本体のチェックサムが入ります。KDC は、認証子によって送り手が Kct を持っていることを、チェックサムによって要求本体が保護されていることを検証します。そのため、拾った TGT のバイト列を送っても、Kct を持たない第三者は認証子を作れず、自由に選んだ SPN のチケットは得られません。

<a id="ch31-as-tgs-ap-exchanges-67a594a" name="ch31-as-tgs-ap-exchanges-67a594a"></a>

#### 2.4.3 TGS 要求に対する KDC の検証と分岐

KDC は TGT を適切な鍵で復号し、期限、フラグ、クライアント情報などを読み、Kct で認証子を検証します。対象の SPN を解決し、自分の realm に対象の主体があれば、そのアカウントの鍵、暗号、ポリシーを使います。別の realm なら、信頼に基づく紹介 TGT を返すことがあります。

KDC が要求を拒否する主な条件は、対象 SPN の未登録や重複による一意解決の失敗、要求された暗号化の種類と利用可能な鍵の不一致、委任の未許可、TGT の失効や不正です。どの分岐で止まったかは、発行のイベントと Kerberos のエラーで観測できます。

<a id="ch31-as-tgs-ap-exchanges-e1a92eb" name="ch31-as-tgs-ap-exchanges-e1a92eb"></a>

#### 2.4.4 TGS_REP

通常のサービス宛ての要求では、KDC は新しい Kcs を作り、`サービスチケット = E(Kservice, クライアント情報・Kcs・時刻・PAC など)` を返します。クライアント向けの応答部分は、通常は Kct、または TGS の認証子のサブキーなどで保護され、Kcs、nonce、時刻、フラグ、対象名を伝えます。

クライアントは、自分向けの部分を復号して Kcs を得ます。サービスチケットの暗号化部分はサービスの鍵で保護されているので、クライアントには復号できません。Kcs は 2か所に入っています。サービス向けのコピーはサービスチケットの中にあってサービスの鍵で保護され、クライアント向けのコピーは応答のクライアント向け部分にあって Kct などの TGS との鍵で保護されます。サービスチケットがユーザーの鍵で暗号化されることはありません。

TGS_REQ に対する KDC の判断と、返却される3種類の応答を[図31-15](#figure-31-kerberos-09)に示します。

<a id="figure-31-kerberos-09" name="figure-31-kerberos-09"></a>

![図31-15 TGS 交換でサービス宛てのチケットを取得する](../images/31-kerberos-09.png)

**図31-15**　TGS 交換でサービス宛てのチケットを取得する

[図31-15](#figure-31-kerberos-09)では、①でクライアントが TGT と認証子を添えた TGS_REQ を送ると、KDC が検証結果に応じて 3つのいずれかを返します。対象の SPN が自 realm 内にあればサービスチケットとセッション鍵 Kcs を返し、対象サービスが別の realm にある場合は最終チケットの代わりに相手先 realm への紹介 TGT を返します。検証に失敗したときは KRB-ERROR を返します。暗号化の種類の選択条件と委任（S4U2Proxy）の可否も、この TGS 交換の検証に含まれます。

さらに詳しく：[3.2 チケットと認証子の内部構造とフラグ](#ch31-ticket-structure-and-lifetime)、[3.3 KDC のメッセージ、SSPI コンテキストと通信](#ch31-messages-and-transport)

<a id="ch31-ap-exchange" name="ch31-ap-exchange"></a>

### 2.5 AP 交換と相互認証、通信の保護

サービスチケットを取得したクライアントは、KDC を介さず対象のサービスへ直接 AP 交換を行います。このとき、チケットの持ち主本人であることを証明する認証子を添え、必要に応じて相互認証や後続通信の保護まで進めます。

<a id="ch31-as-tgs-ap-exchanges-9bcb150" name="ch31-as-tgs-ap-exchanges-9bcb150"></a>

#### 2.5.1 AP 交換

AP_REQ と AP_REP のやり取りを[図31-16](#figure-31-kerberos-10)に示します。

<a id="figure-31-kerberos-10" name="figure-31-kerberos-10"></a>

![図31-16 AP 交換の相手は KDC ではなく対象サービス](../images/31-kerberos-10.png)

**図31-16**　AP 交換の相手は KDC ではなく対象サービス

[図31-16](#figure-31-kerberos-10)のとおり、AP 交換ではまずクライアントが対象サービスへサービスチケットと認証子を含む AP_REQ を送ります。相互認証が要求されている場合は、サービスが認証子の値を含む AP_REP をクライアントへ返します。AP_REQ と AP_REP は、SMB・HTTP・LDAP などのアプリケーションのプロトコルに載せて運ばれます。

<a id="ch31-as-tgs-ap-exchanges-e8c4e72" name="ch31-as-tgs-ap-exchanges-e8c4e72"></a>
<a id="ch31-as-tgs-ap-exchanges-05c8833" name="ch31-as-tgs-ap-exchanges-05c8833"></a>

#### 2.5.2 チケットだけでは足りない理由と認証子

認証子は、TGS 交換と AP 交換でチケットと一緒に送るデータです。サービスは自分の鍵でチケットを復号できますが、それだけでは、そのチケットを送った相手がチケットに書かれた本人かを確認できません。だれかが暗号化されたチケットのコピーを拾って送った可能性があるためです。認証子は、チケット内のセッション鍵を使える相手であることを示すために必要になります。[[1]](#ch31-ref-1)[[5]](#ch31-ref-5) チケットのコピーだけを送る場合と、認証子を添える場合の違いを[図31-17](#figure-31-kerberos-17)で比較します。

<a id="figure-31-kerberos-17" name="figure-31-kerberos-17"></a>

![図31-17 チケットだけでは本人を確認できない理由](../images/31-kerberos-17.png)

**図31-17**　チケットだけでは本人を確認できない理由

[図31-17](#figure-31-kerberos-17)から分かるとおり、第三者が拾ったチケットのコピーだけをサービスへ送った場合、サービスはチケット自体を復号できても、送り手が本当に正当な本人かどうかを判断できません。そこでクライアントはセッション鍵 Kcs で保護した認証子をチケットに添えて送ります。サービスは認証子を復号し、時刻の差が許容範囲内であることと、過去に使われた認証子の再送でないことを確かめて本人性を確認します。

サービスチケットは有効期限内なら繰り返し使えますが、認証子は要求ごとに作り直します。クライアントは要求のたびに、その時点の時刻などの値を入れた新しい認証子を作り、Kcs で保護します。

認証子の詳しいフィールド構成は[3.2.3節](#ch31-as-tgs-ap-exchanges-a95ec49)にまとめています。

<a id="ch31-as-tgs-ap-exchanges-4c5e30d" name="ch31-as-tgs-ap-exchanges-4c5e30d"></a>

#### 2.5.3 時刻差と再送キャッシュ

受信側は、認証子の時刻を自分の時刻と比較し、許容差を超えると拒否します。AD の既定の許容差は 5分で、ドメインの Kerberos ポリシー（`Maximum tolerance for computer clock synchronization`）で変更できます（[2.6.1節](#ch31-ticket-structure-and-lifetime-2ae3b61)）。許容差の 5分以内に届いた認証子のコピーは時刻の検査を通るので、それを止めるために再送検出が必要です。

再送キャッシュなどの検証により、すでに使われた認証子を再提示する攻撃を検出します。時刻の許容差は、正当な端末の時計の誤差を吸収するための幅であり、認証子の再利用を許す期間ではありません。再送キャッシュが認証子を覚えておく必要があるのは許容差の間だけで、それを過ぎた認証子は時刻の検査で拒否されます。複数のサービス インスタンスで再送キャッシュをどう共有するかは実装によって違います。

実機で確かめる：[4.9.1 時刻差エラー（エラー 37）と自動補正を確認する](#ch31-screen-verify-26-17-a-section)

<a id="ch31-as-tgs-ap-exchanges-664fe8b" name="ch31-as-tgs-ap-exchanges-664fe8b"></a>

#### 2.5.4 AP_REQ

クライアントは、対象のサービスへ、サービスチケットと、Kcs で保護した新しい認証子を送ります。AP オプションには、相互認証の要求などがあります。要求は対象のプロトコルが運ぶので、HTTP、SMB、LDAP などの認証処理として観測します。

サービスは自分の鍵でチケットを復号し、Kcs を取り出して認証子を検証します。あわせてサービス側では、クライアント名と realm の整合性、時刻、有効期限、再送の有無、必要な認可情報や PAC の署名を確かめます。復号と検証に成功した後に個々の操作を許すかどうかは、その後の認可で決まります。

<a id="ch31-as-tgs-ap-exchanges-0b4d035" name="ch31-as-tgs-ap-exchanges-0b4d035"></a>

#### 2.5.5 AP_REP と相互認証

相互認証を要求した場合、サービスは、認証子にあったクライアントの時刻やマイクロ秒の部分などを含む、保護された応答を返します。クライアントは Kcs などでこれを復号し、元の要求に対応する値かを検証します。これによって、そのサービスがチケット内部の Kcs を得られる正当な主体であることを確認します。

AP_REP は AS_REP とは別のメッセージです。相互認証で使うのは AP_REQ と AP_REP で、クライアントはこの交換でサービスが本物かを確かめます。AS_REQ と AS_REP は、TGT を得るための KDC との交換です。また、AP_REP が返す時刻はサーバーの現在時刻ではなく、元の要求の認証子にあった時刻です。この値によって、応答が元の要求と結び付きます。

実機で確かめる：[4.4.3 サービス接続の通信に載る AP_REQ と AP_REP](#ch31-as-tgs-ap-exchanges-607373e)

<a id="ch31-as-tgs-ap-exchanges-1162673" name="ch31-as-tgs-ap-exchanges-1162673"></a>

#### 2.5.6 Kerberos の名前と TLS 証明書の名前

Kerberos のサービス名による相手の識別と、TLS 証明書の名前の検証は、別の層で行われる処理です。Kerberos で認証できても、TLS 証明書の名前が一致するとは限らず、その逆もあります。TLS 上の [SASL](../GLOSSARY.md#term-sasl) では、チャネルバインディングトークン（[CBT](../GLOSSARY.md#term-ldap-channel-binding)）（[2.5.8節](#ch31-as-tgs-ap-exchanges-9875fb5)）でこの 2つを結び付ける場合があります。Kerberos は相手の主体を、TLS は通信路と証明書の名前を、CBT は両者の結び付きを、対象の ACL はアクセスの許可を確かめます。どれか 1つが通っただけでは「安全に認証された」とは言えません。

<a id="ch31-as-tgs-ap-exchanges-9390f50" name="ch31-as-tgs-ap-exchanges-9390f50"></a>

#### 2.5.7 認証の成功と通信の署名・暗号化

Kerberos の認証は、相手がチケットとセッション鍵を使えることを確かめる処理です。アプリケーションのデータに署名や暗号化をするかどうかは、認証とは別に、プロトコルごとの設定で決まります。相互認証の後は、SSPI／GSSAPI のコンテキストが、署名や暗号化に使う鍵と通し番号（シーケンス）を管理する場合があります。

LDAP で Kerberos の SASL 署名だけを使うと、検索の内容が改変されたことは検出できますが、内容を隠すことはできません。署名に加えて暗号化（sealing）を使えば、SASL のコンテキストの鍵で内容も暗号化され、内容を隠せます。TLS 上の LDAP では TLS が通信を守り、CBT が SASL の認証をその TLS のチャネルに結び付けます。[[14]](#ch31-ref-14)

HTTP の Kerberos 認証で交換されるのは AP トークンで、ページの本文を暗号化するのは HTTPS です。クライアントが TLS 証明書を検証しなければ、HTTPS で接続した相手が正しいサーバーかどうかを確かめられません。Kerberos の対象の SPN と TLS の名前は整合している必要がありますが、同じデータではありません。

SMB でも、セッションの認証、署名、暗号化、共有の ACL、NTFS の ACL は別の機構です。「Kerberos を使っている」ことを確認しただけでは、SMB が暗号化されているか、対象のアクセス許可が適切かは判断できません。Windows 11 24H2 と Windows Server 2025 では SMB 署名が既定で必須になりました（[第62章](62-security-attacks-defense-tier-model.md#ch62-observe-ntlm-protection)）。

<a id="ch31-as-tgs-ap-exchanges-9875fb5" name="ch31-as-tgs-ap-exchanges-9875fb5"></a>

#### 2.5.8 チャネルバインディングと再送検出の違い

再送検出は、すでに使った認証子がそのまま再提示されたことを検出します。チャネルバインディングは、認証が特定の外側の TLS などのチャネルの情報に結び付いていることを確認する仕組みです。2つは防ぐ攻撃が違います。再送検出は認証子の使い回しを防ぎ、チャネルバインディングは認証を別の通信路へ中継する攻撃を防ぎます。

Kerberos は、対象のサービス名と相互認証によって、NTLM とは別の仕組みでリレーへの耐性を持ちます。TLS と SASL を組み合わせた LDAP では、これに加えて Kerberos にも CBT を適用し、認証を外側の TLS の通信に結び付けます。CBT は NTLM だけでなく Kerberos にも使われる仕組みです[[14]](#ch31-ref-14)。NTLM リレーに対する拡張保護（EPA）の動作は NTLM 認証側の防御策として機能します（[第32章](32-ntlm-authentication.md#ch32-relay-epa)）。

CBT の値は認証のデータの中で Kerberos の鍵によって保護されるので、攻撃者が中継のために CBT の値を書き換えると、認証そのものの検証に失敗します。TLS をプロキシで終端する構成では、クライアントが見たチャネルの情報と DC 側の情報が合うかどうかを、製品の対応も含めて検証します。

LDAP の CBT のポリシーを Always にしても、適用されるのは TLS と SASL を組み合わせたバインドだけで、TLS 上のシンプルバインドは CBT の対象になりません[[14]](#ch31-ref-14)。Kerberos の AP、LDAP のバインド、TLS のハンドシェイクは別の処理なので、エラーもそれぞれの層で別に返ります。

<a id="ch31-as-tgs-ap-exchanges-5bbdd8f" name="ch31-as-tgs-ap-exchanges-5bbdd8f"></a>

#### 2.5.9 同一ドメインの共有に接続する例

ドメイン参加の PC にサインインしたユーザー `AD\user01` が、`srv01.ad.example.com` の共有を開く場合を例にとります。接続先の実際のサービスはコンピューター アカウントの鍵を使い、対象の SPN は `cifs/srv01.ad.example.com` とします。

ログオン時に、クライアントはアカウントの realm の KDC から TGT と Kct を得ます。共有へ接続すると、SMB の認証方式の交渉によって Kerberos が選ばれ、適切なサービスチケットがなければ、TGS に対象の SPN を要求します。KDC は SPN を解決し、コンピューター アカウントの鍵で保護したチケットと Kcs を返します。

クライアントは SMB の認証データとして AP_REQ を送り、サービスは自分の鍵でチケットを復号して認証子を検証します。相互認証や PAC の検証などを経て、サーバー側にクライアントのトークンを作ります。共有と NTFS の許可は、このコンテキストを使って評価されます。

この流れでは、TGS、AP の復号、PAC の検証、共有と NTFS の ACL の 4つの段階で、別々に成功か失敗かが決まります。TGS が成功しても、共有の ACL が拒否すればファイルは開けません。AP で復号に失敗すれば、対象の IP アドレスへの SMB 接続ができても認証は通りません。DC が途中で停止しても、すでに有効なチケットや SMB セッションは使える場合があります。ただし、DC での PAC 検証が行われる条件では、サービスから DC に届かなければ認証が失敗します。障害を調べるときは、この 4つの段階を分けて確認します。

この例のサービスはコンピューター アカウントの長期鍵を使います。受信側のサービスが長期鍵を持たない特殊な構成では、相手の TGT を利用する User-to-user 認証を使います（[3.7.9節](#ch31-as-tgs-ap-exchanges-0eb3a59)）。

実機で確かめる：[4.2.3 1つの TGT から複数のサービスチケットを得るシングルサインオンを確認する](#ch31-screen-verify-26-30-section)、[4.4.3 サービス接続の通信に載る AP_REQ と AP_REP](#ch31-as-tgs-ap-exchanges-607373e)

<a id="ch31-as-tgs-ap-exchanges-7d347c4" name="ch31-as-tgs-ap-exchanges-7d347c4"></a>

#### 2.5.10 発行の負荷とキャッシュの効率

Kerberos は初期認証を TGT にまとめ、サービスごとのチケットをキャッシュできるため、操作のたびにパスワード検証や DC への往復を繰り返す負担を減らせます。TGS 要求が増えるときは、キャッシュが無効になっていないか、要求する SPN が毎回変わっていないか、アプリケーションが別セッションを多数作っていないかを切り分けます。

1つのサービス アカウントを多くのアプリケーションで共用すると、管理するアカウントは減ります。その代わり、どれか 1つのホストから秘密が漏れると、そのアカウントの SPN を持つすべてのサービスが偽装の対象になり、権限も障害の影響も合わさって広がります。管理の簡単さだけで共用を増やさず、業務ごとの信頼境界を維持します。

実機で確かめる：[4.4 AS・TGS・AP 交換を通信で追う](#ch31-observe-as-tgs-ap-exchanges)

さらに詳しく：[3.2 チケットと認証子の内部構造とフラグ](#ch31-ticket-structure-and-lifetime)、[3.3 KDC のメッセージ、SSPI コンテキストと通信](#ch31-messages-and-transport)、[第69章 2.4 認証の方式と DC の負荷](69-performance-resource-consumption.md#ch69-authentication-load)

<a id="ch31-ticket-lifetime-basics" name="ch31-ticket-lifetime-basics"></a>

### 2.6 チケットの有効期間と失効

発行された TGT とサービスチケットには、有効期間と更新期限があります。アカウントを無効にすると KDC は新しい発行を拒否しますが、発行済みのチケットや確立済みのセッションは、それぞれの期限まで使われることがあります。そのため、アクセスを止めるときは、新しい発行と既存のチケット・セッションの両方に対処します。

<a id="ch31-ticket-structure-and-lifetime-2ae3b61" name="ch31-ticket-structure-and-lifetime-2ae3b61"></a>

#### 2.6.1 有効期間と更新

チケットには、初期認証、開始、終了、更新できる期限の時刻があります。Default Domain Policy の既定では、ユーザーの TGT の最大の有効期間は 10時間[[31]](#ch31-ref-31)、更新できる期間は 7日[[32]](#ch31-ref-32)、サービスチケットの最大の有効期間は 600分（10時間）、コンピューター間の時刻同期の最大許容差は 5分です。

実効値はアカウントやポリシーによって変わり、たとえば [Protected Users](../GLOSSARY.md#term-protected-users) のメンバーは TGT の有効期間と更新の期間が既定で 240分（4時間）になります[[33]](#ch31-ref-33)。

認証ポリシー（Authentication Policy）および[認証ポリシーサイロ](../GLOSSARY.md#term-authentication-silo)（Authentication Policy Silo）を割り当てたアカウントでは、TGT の有効期間をドメイン既定より短く上書きしたり、サインイン元・接続先ホストを制限したりできます。認証ポリシーとサイロは特権アクセス保護の Tier 設計に組み込まれます（[第64章 3.2節](64-tier-model.md#ch64-kdc-auth-silos)）。そのため、実際の値はドメインのポリシー、認証ポリシー、アカウント、クライアントの要求を見て確認します。

クライアントのレジストリ値 `TgtRenewalTime`（`HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters`、既定 600秒）は、TGT の更新を試みる時期を決める値です[[34]](#ch31-ref-34)。同じキーの `SkewTime`（既定 5分）は、クライアントと、Kerberos 認証を受け付けるサーバーまたは KDC の間で許される時刻差の最大値です。チケットを再利用するかどうかの判断にも使われ、期限が「現在時刻＋`SkewTime`」より前のチケットは期限切れとみなされます[[34]](#ch31-ref-34)。そのため既定では、`End Time` まで 5分を切ったチケットは再利用されません。Default Domain Policy の時刻同期の最大許容差（5分）とは、設定する場所が別です。

日常の確認では、通常の `klist`（`klist tickets`）で `Start Time`・`End Time`・`Renew Time` を読み取ります。この出力には、鍵やエンコードされたチケットの暗号化部分は含まれません。端末と DC の時刻差は、`w32tm /stripchart` などで別に確かめます。`klist tgt` は KDC との `TimeSkew` を表示しますが、セッション鍵やチケットのバイト列も出力します[[38]](#ch31-ref-38)。そのため、[4.9.1節](#ch31-screen-verify-26-17-a-section)のように `TimeSkew` の検証に使うときは、出力を画面共有や記録にそのまま残さないようにします。TGT が自動更新されると `Start Time` と `End Time` は新しくなりますが、更新期限（`Renew Time`／`renew-till`）は初期認証から 7日後のまま動きません。この有効期間と更新期限の関係を[図31-18](#figure-31-kerberos-16)に示します。

<a id="figure-31-kerberos-16" name="figure-31-kerberos-16"></a>

![図31-18 TGT の有効期間と更新](../images/31-kerberos-16.png)

**図31-18**　TGT の有効期間と更新

[図31-18](#figure-31-kerberos-16)のように、既定の TGT は最大 10時間有効で、更新期限である `renew-till`（既定では最初のサインインから 7日間）の範囲内であれば更新によって新しい `Start Time` と `End Time` を得られます。しかし更新を繰り返しても `renew-till` 自体は延びず、この期限を過ぎると更新できなくなり、改めて初期認証（AS 交換）を行う必要があります。なお、有効期間や更新期限の上限はドメインの Kerberos ポリシーや Protected Users グループへの所属によって変わります。

KDC は、要求された終了時刻、ポリシーの最大値、元の TGT の制約などから、許される終了時刻を決めます。サービスチケットだけを、元の TGT の制約を無視して永遠に新しくし続けることはできません。更新には、期限前の要求と新しい認証子などが必要になります。

endtime に到達したサービスチケットを新しい接続に提示すると、サービスは拒否し得ます。クライアントは、必要に応じて新しいチケットを要求します。

TGT の更新と、新しい AS による初期認証も別のものです。renew-till を過ぎると、同じ更新の仕組みでは続けられず、新しい初期認証のための資格情報が必要になります。Windows はログオン セッションに残っている利用可能な資格情報を使う場合がありますが、Credential Guard、スマートカード、鍵ベースの方式、アプリケーションが資格情報を保持する条件によって動作が違います。

実機で確かめる：[4.5.1 Kerberos ポリシーの既定値と TGT の有効期間](#ch31-screen-verify-26-05-section)、[4.5.2 Protected Users のメンバーの TGT 有効期間（既定で 4時間）](#ch31-observe-protected-users-lifetime)

<a id="ch31-ticket-structure-and-lifetime-6413dad" name="ch31-ticket-structure-and-lifetime-6413dad"></a>

#### 2.6.2 アカウントの状態と発行の拒否

KDC は、ユーザーやサービス アカウントの状態、パスワードの期限、ログオンの制約、認証ポリシーなどを評価します。KDC に到達でき、暗号も対応していても、アカウントが無効だったり制約に合わなかったりすれば、チケットを得られない場合があります。

アカウントを無効にした後も、既存のチケットやアプリケーションのセッションが、一定の条件で残ります。そのため、アカウントの状態だけで、現在のすべてのアクセスを説明することはできません。KDC が新しい要求を拒否したことと、サービスが以前の有効なチケットで新しい接続を受け付けたこと、既存の接続が続いていることは、それぞれ別の事実として確認します。

パスワードを変更した直後に失敗する場合は、入力した値、DC 間の複製（パスワードが一致しないときに DC が、プライマリドメインコントローラー（PDC）の役割を持つ [PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)へ問い合わせる動作を含む。[第30章 2.7.4節](30-passwords-secrets.md#ch30-lockout-pdc)）、クライアントのキャッシュ、サービスが保存している秘密を確認します。利用者の新しいパスワードが正しくても、すべてのサービスプリンシパルの鍵が正しいとは限りません。鍵の生成と更新は主体ごとに行われるからです。

実機で確かめる：[4.5.3 サービス アカウント無効化による新規発行の拒否と既存キャッシュの残存を確認する](#ch31-screen-verify-26-43-a-section)

<a id="ch31-ticket-structure-and-lifetime-6442733" name="ch31-ticket-structure-and-lifetime-6442733"></a>

#### 2.6.3 KDC の停止やアカウントの無効化の後に残るチケット

KDC が停止すると、新しい TGT やサービスチケットの取得に影響します。一方、有効なチケットと鍵をすでに持つクライアントは、既存のサービスに認証できる場合があります。ただし、受信側が PAC を検証するために問い合わせる場合や、アプリケーションが追加の問い合わせをする場合は、その問い合わせ先に到達できることも必要です。

アカウントを無効にすると、KDC はそのアカウントの新しい認証を拒否します。一方、既存のサービス セッションを KDC が中央からすぐに削除することはありません。チケットは有効期間と受信側の検証に基づいて使われます。利用者のファイル ハンドルや Web のセッションも、別の寿命を持ちます。アカウントを無効にした後も何が残るかを[図31-19](#figure-31-kerberos-32)に示します。

<a id="figure-31-kerberos-32" name="figure-31-kerberos-32"></a>

![図31-19 アカウントを無効にした後に残るもの](../images/31-kerberos-32.png)

**図31-19**　アカウントを無効にした後に残るもの

[図31-19](#figure-31-kerberos-32)が示すように、アカウントを無効にすると KDC は新しいチケット要求を拒否しますが、すでに発行済みのチケットは受信側の検証条件を満たす限り利用でき、確立済みのネットワーク接続もそれぞれの寿命に従って継続します。

権限をすぐに失効させる必要があるなら、アカウントの状態に加えて、対象サーバーのセッションの切断、アプリケーションでの再認可、端末のログオフ、資格情報の保護、鍵の更新、事故対応を組み合わせます。対策ごとに、何をどこで失効させるのかを書き出します。1つの対策で、すべての場所の権限が失効するとは限りません。

チケットの最大の有効期間を短くすると、チケットの再取得の負荷と、障害時の可用性に影響します。長くすると、資格情報が盗まれた場合に悪用される期間が広がります。固定の最適値を一律に示すことはできないので、実効のポリシー、利用者とサービスの性質、回復の設計で評価します。

実機で確かめる：[4.5.3 サービス アカウント無効化による新規発行の拒否と既存キャッシュの残存を確認する](#ch31-screen-verify-26-43-a-section)

<a id="ch31-ticket-structure-and-lifetime-c77da26" name="ch31-ticket-structure-and-lifetime-c77da26"></a>

#### 2.6.4 キャッシュの寿命とセッションの寿命

チケットのキャッシュは、ログオン セッションごとに分かれています（[2.2.4節](#ch31-windows-authentication-stack-12528c6)）。管理者が「チケットを消した」と言うときは、どのセッションを対象にしたかを確かめる必要があります。

サービスチケットの期限と、アプリケーションの接続の期限は別です。たとえば SMB のセッションが成立し、ファイル ハンドルを開いた後に、TGT やサービスチケットが期限切れになっても、既存のハンドルのすべての操作がただちに止まるとは限りません。新しい認証が必要になった時点で、チケットの再取得や拒否が起きます。

ログオフで破棄の対象になるのは、そのホストでのそのユーザーのセッションです。別のホストにいる同じユーザーのセッション、サービスのログオン、別の資格情報のセッションは、それぞれ独立して残ります。画面のロックはログオフではなく、通常のプロセスと資格情報のコンテキストを残します。権限の変更をすべての場所に反映したいときは、こうして残るセッションを管理する必要があります。

さらに詳しく：[3.2 チケットと認証子の内部構造とフラグ](#ch31-ticket-structure-and-lifetime)

<a id="ch31-pac-and-authorization" name="ch31-pac-and-authorization"></a>

### 2.7 Active Directory の拡張：PAC と認可

[2.3節](#ch31-as-tgs-ap-exchanges)〜[2.5節](#ch31-ap-exchange)の交換で確かめられるのは、利用者がだれであるかまでです。Windows のサービスが、その利用者に何を許すかを決めるには、SID やグループの情報が要ります。それをチケットの中で運ぶのが PAC です。

<a id="ch31-pac-and-authorization-4a68fba" name="ch31-pac-and-authorization-4a68fba"></a>

#### 2.7.1 PAC が運ぶ Windows の認可情報

PAC（英語表記は Privilege Attribute Certificate）は、Windows の認証・認可に必要な情報をチケットの authorization-data で運ぶデータ構造です。名前に証明書とありますが、公開鍵証明書のチェーンをそのまま入れるものではありません。KDC が生成して署名した認可情報を、サービス側が検証し、Windows のトークンなどを作るために使います。[[6]](#ch31-ref-6)

PAC の情報には、ユーザーや所属グループの識別、ログオン情報、クライアント情報、[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）／DNS、署名、必要な資格情報関連のデータ、現行の拡張であるクレームやデバイスの情報などがあります。同一ドメインのグループは[相対識別子](../GLOSSARY.md#term-rid)（RID）とドメイン SID を組み合わせて扱う構造になっていて、すべての所属が同じ長い SID の文字列として並んでいるわけではありません。

KDC が発行する PAC は、その時点のアカウント、所属、信頼、ポリシーを反映します。サービスは PAC を入力として、ローカル グループや権利などを評価し、認可のコンテキストを作ります。PAC があることは、対象ファイルの DACL をすでに通過したという意味ではありません。DACL の評価は、そのコンテキストを使って、サービス側であらためて行われます。

所属するグループが多いユーザーでは、PAC が大きくなります。PAC がトークン全体の上限（`MaxTokenSize`、既定 48,000バイト）や HTTP ヘッダーの上限に達すると、認証や Web アクセスが失敗します（[3.3.3節](#ch31-names-transport-and-time-75d5da8)、[第34章 2.6節](34-security-principals.md#ch34-membership-expansion)）。グループ設計で肥大化を抑えます（[第37章 2.3節](37-access-tokens.md#ch37-token-fields)）。

チケットのどこに PAC が格納され、受信したサービスが3つの点をどう検証するのかを[図31-20](#figure-31-kerberos-05)に示します。

<a id="figure-31-kerberos-05" name="figure-31-kerberos-05"></a>

![図31-20 サービスチケットの中の PAC と、受信側が確かめる3つのこと](../images/31-kerberos-05.png)

**図31-20**　サービスチケットの中の PAC と、受信側が確かめる3つのこと

[図31-20](#figure-31-kerberos-05)に示す構造では、サービスチケットは暗号化されない外側の部分と、サービスの鍵で保護された暗号化部分に分かれており、PAC は暗号化部分の authorization-data に格納されます（[3.2.1節](#ch31-ticket-structure-and-lifetime-d598d2a)）。受信したサービスは、①チケットを自分の鍵で復号できること、②PAC の署名が正しいこと、③リソースの DACL がアクセスを許可することの 3つを別々に確かめます。①が成り立っても②が通るとは限らず、②まで通っても③で拒否される場合があります。

②の PAC の署名のうち、サービスが自分の鍵で検証できるのはサーバー署名だけです。DC への照会の経路は[2.7.6節](#ch31-pac-and-authorization-7fb8035)で扱います。

実機で確かめる：[4.6.1 復号したサービスチケットの暗号化部分と PAC_LOGON_INFO](#ch31-screen-verify-26-09-a-section)

<a id="ch31-pac-and-authorization-a006290" name="ch31-pac-and-authorization-a006290"></a>

#### 2.7.2 グループ所属と SIDHistory

PAC に入るグループには、アカウント ドメインのグローバル グループ、フォレストのユニバーサル グループ、リソース側のドメイン ローカル グループ、[SIDHistory](../GLOSSARY.md#term-sid-history) などが関係します。所属は直接のリンクだけでなく、推移的に展開されます。そのため、`memberOf` を 1回読み取った一覧だけでは、すべての PAC やトークンの SID を再現できるとは限りません。

SIDHistory は、移行前の SID を認可情報に加えるために使われる場合があります。ただし、信頼の境界では SID がフィルタリングされることがあり、旧 SID が除かれると、移行前の SID で付いていたアクセスが失われることがあります。AD に SIDHistory の値があっても、別のフォレストのサービスが旧 SID を受け入れるのは、このフィルタリングで除かれなかった場合だけです。そのため、リソース側のグループと、受け入れる SID の範囲を確認します。

グループの変更が PAC に反映される時刻は、TGT とサービスチケットの取得・更新、KDC の複製の状況、リソース側の処理に依存します。TGT の PAC は発行した時点の所属を反映しているので、グループを変更しても、TGT を取り直すまでは古い所属が入ることがあります。古い TGT から発行したサービスチケットに、新しい所属がすべて反映されるとは限りません。変更が反映されたかどうかは、実際のチケットとサーバー側のトークンを見て確かめます。所属の情報が AD DS から PAC を通ってアクセス判定に届く経路と、グループを変更したときの反映の流れを[図31-21](#figure-31-kerberos-41)に示します。

<a id="figure-31-kerberos-41" name="figure-31-kerberos-41"></a>

![図31-21 グループの所属が、アクセス判定に届くまで](../images/31-kerberos-41.png)

**図31-21**　グループの所属が、アクセス判定に届くまで

[図31-21](#figure-31-kerberos-41)の「所属の情報が運ばれる経路」では、①から④の順に、AD DS にある所属と SID をもとに KDC が PAC を作って署名し、クライアントが保持するチケットに入れてサービスへ提示します。サービスは PAC を検証してトークンを作り、リソースの DACL と照合してアクセスを判定します。所属が決まるのは KDC が PAC を作る時点です。管理者がグループの所属を変えても、発行済みの TGT の PAC はそのままで、新しい所属が入るのは TGT を取り直した後です。複製の状況にも左右されます。

実機で確かめる：[4.6.2 グループ所属の変更が反映される時点を確認する](#ch31-screen-verify-26-34-section)

<a id="ch31-pac-and-authorization-3622604" name="ch31-pac-and-authorization-3622604"></a>

#### 2.7.3 PAC の要求と PAC を使わないサービス

標準の Kerberos では、authorization-data はチケットに拡張の情報を入れるためのフィールドで、Windows の PAC はこのフィールドに入ります。PAC は Windows の認証とトークンの生成に必要な情報を持つので、Windows の Kerberos の動作は、PAC の有無、内容、署名、検証の条件によって変わります。

クライアントは事前認証データ（`PA-PAC-REQUEST`）で、PAC が要らないことを KDC に伝えられます。しかし、2021年11月以降の更新（KB5008380）を適用した DC は、すべてのドメイン アカウントの TGT に PAC を入れます。2022年10月11日以降の強制の段階では、要求者情報を持たない TGT を使った要求は拒否されます。この対策（CVE-2021-42287、noPac）は PAC 検証の強制段階と監査イベントで管理されます（[3.5.1節](#ch31-pac-and-authorization-c2f54b3)）。

非 Windows サービスが PAC を使わない場合も、発行する KDC、ライブラリー、サービスの認可モデルを確認します。KDC がユーザーを認証したことと、サービスがユーザーの業務権限を決めることは別です。独自アプリケーションが名前だけで管理者へ対応付ける設計は、PAC の有無とは関係のない認可のリスクになります。

<a id="ch31-pac-and-authorization-92ec173" name="ch31-pac-and-authorization-92ec173"></a>

#### 2.7.4 PAC の署名の役割

PAC は、サービス側と KDC 側の検証に使う署名とチェックサムを持ちます。サービスがチケットの鍵を持っていることの確認と、KDC が認可情報を正当に発行したことの確認は別です。サービスの秘密だけを持つ攻撃者が、任意の高権限の PAC を、正規に発行したものと同じように扱わせることができないように、KDC の署名による保護が必要になります。

現行の PAC には 4つの署名・チェックサムが入ります。従来からのサーバー署名（サービス鍵で保護）と KDC 署名（`krbtgt` 鍵で保護）に加え、CVE-2020-17049（KB4598347）でチケット署名（Ticket Checksum、`0x10`）が追加されました[[51]](#ch31-ref-51)。さらに KB5020805 で完全 PAC 署名（Extended KDC Signature / Full Checksum、`0x13`）が導入されています[[6]](#ch31-ref-6)[[7]](#ch31-ref-7)。サーバー署名はサービスの鍵で、KDC 署名、チケット署名、完全 PAC 署名は `krbtgt` の鍵で保護されるので、サービスが自分で検証できるのはサーバー署名だけです[[6]](#ch31-ref-6)[[7]](#ch31-ref-7)[[8]](#ch31-ref-8)。`krbtgt` の鍵で作る KDC 署名は、[2.7.5節](#ch31-pac-and-authorization-a50dfee)で述べる DC への照会で確かめます。

暗号化はチケットの内容を隠し、署名は PAC を KDC が発行したことと、変更されていないことを確かめます。PAC が入るチケットの暗号化部分がサービスの鍵で保護されていても、署名による検証は別に必要です。PAC の署名の要件を無効にする互換スイッチは、2023年10月10日以降の更新で撤去されています（[3.5.1節](#ch31-pac-and-authorization-c2f54b3)）。

PAC の検証には、**受信側が行う PAC のサーバー署名の検証**と、**Netlogon を介して DC に依頼する追加の PAC Validation** の 2つがあります。MS-KILE の認可データの処理は、PAC を運ぶ認可データ（AD-WIN2K-PAC）を取り出し、構造が有効ならサーバー署名を検証することを必須としています。これはサービスの鍵を使う、受信側のローカルな検証です。2.7.5節で述べる、DC への追加の照会を省く条件でも、このサーバー署名の検証は省かれません。[[19]](#ch31-ref-19)

実機で確かめる：[4.6.1 復号したサービスチケットの暗号化部分と PAC_LOGON_INFO](#ch31-screen-verify-26-09-a-section)

<a id="ch31-pac-and-authorization-a50dfee" name="ch31-pac-and-authorization-a50dfee"></a>

#### 2.7.5 DC への PAC 検証が行われる条件

Kerberos の AP では、一般に、サービスがチケット、認証子、PAC のサーバー署名を受信側で検証できます。このサーバー署名の検証は必須ですが、受信側で完結するので、AP 交換のたびに DC と往復する必要はありません。ただし、受信プロセスの実行コンテキストと特権、構成によっては、サービスは DC に追加の PAC Validation を依頼し、そのときは DC と通信します。[[19]](#ch31-ref-19)[[20]](#ch31-ref-20)

Windows Server 2003 SP1 以降では、`LocalSystem`、`NetworkService`、`LocalService`、または `SeTcbPrivilege`（TCB 特権）を持つ受信コンテキストでは、既定で DC への追加の PAC Validation を省きます[[8]](#ch31-ref-8)[[20]](#ch31-ref-20)。SMB 共有や LDAP サーバーのように `SYSTEM` で動くサービスや、タスク スケジューラーの処理が代表例です。一方、サービスとして動かない通常のプロセスや特権を持たない受信コンテキストでは DC への追加の PAC Validation が行われます[[8]](#ch31-ref-8)[[20]](#ch31-ref-20)。また、適格なコンテキストでも構成によって追加検証を有効にできるため、サービス名だけでなく実際の受信プロセスと構成を確認します[[20]](#ch31-ref-20)。

サービスに `SeTcbPrivilege` を付与すると DC への照会は減りますが、そのサービスが侵害されたときの影響が大きくなります。検証を減らす目的で、この特権をサービスに付与する運用は勧めません。

<a id="ch31-pac-and-authorization-7fb8035" name="ch31-pac-and-authorization-7fb8035"></a>

#### 2.7.6 PAC 検証の経路

Windows の受信 Kerberos における PAC Validation では、Network Ticket Logon という要求を [Netlogon](../GLOSSARY.md#term-netlogon) 経由でコンピューターのドメインの DC に送り、必要に応じてサービス アカウントのドメインへ信頼をたどって転送します。DC は KDC に署名の検証を依頼し、ユーザーとデバイスの情報を返します。[[8]](#ch31-ref-8) この検証経路と、DC への照会を省く場合の違いを[図31-22](#figure-31-kerberos-20)に示します。

<a id="figure-31-kerberos-20" name="figure-31-kerberos-20"></a>

![図31-22 PAC 検証の経路と、DC への照会を省く場合](../images/31-kerberos-20.png)

**図31-22**　PAC 検証の経路と、DC への照会を省く場合

[図31-22](#figure-31-kerberos-20)のように、追加の PAC Validation を行う場合、サービスのホストは①で Network Ticket Logon を Netlogon 経由でコンピューターのドメインの DC へ送り、DC は必要に応じて②で信頼をたどってサービス アカウントのドメインの DC へ転送します。サービス アカウントのドメインの DC（KDC）が署名を検証して③で結果を返し、④でユーザーとデバイスの情報がホストへ戻ります。一方、`SYSTEM` や `SeTcbPrivilege` を持つ受信コンテキストでは、DC への照会を省く場合があります。信頼をまたぐ場合は、関係する DC が SID などをフィルタリングし、そのときは System ログにイベント 21 が記録されます。

信頼をまたぐ要求と応答では、関係する DC が認可情報をフィルタリングします。これによって、ユーザー SID、デバイス SID、複合 ID の扱いが変わる場合があります。DC がユーザー SID やデバイス SID をフィルタリングしたり、複合 ID を取り除いたりすると、System ログにイベント 21（ソースは Security-Kerberos）が記録されます[[8]](#ch31-ref-8)。最初の TGS でチケットが得られたことと、受信時の PAC 検証が通ったことは、別のことです。

ファイアウォールを調べるとき、クライアントから KDC の 88番だけを確認すると、受信側のこの追加の経路を見落とします。サービスのホストから DC、必要なら信頼先の DC、Netlogon の関連する通信、更新の適用状況も調べます。NTLM や PAC の検証に専用の固定ポートはなく、特定の RPC の動的ポートや処理の順序は、実際の構成とプロトコル仕様に照らして確認します。

さらに詳しく：[3.5 PAC 署名・検証の強制と信頼境界のフィルタリング](#ch31-pac-enforcement-and-filtering)

<a id="ch31-realm-referrals" name="ch31-realm-referrals"></a>

### 2.8 ドメイン・フォレストをまたぐ紹介と信頼

[2.3節](#ch31-as-tgs-ap-exchanges)〜[2.5節](#ch31-ap-exchange)の交換は利用者とサービスが同じドメインにある場合の流れでした。サービスが別のドメインにあるときは、利用者のドメインの KDC はそのサービスの鍵を持たないので、信頼をたどる紹介が加わります。信頼の種類や作成の手順は[第29章 2.4節](29-trusts.md#ch29-trust-types-and-transitivity)にあり、クライアントは発行された紹介 TGT をたどって相手先 KDC へ要求を送ります。

<a id="ch31-realm-referrals-f912c76" name="ch31-realm-referrals-f912c76"></a>

#### 2.8.1 紹介が必要になる理由

最終的なサービスチケットを発行するのは、サービス アカウントの realm の KDC です。ユーザーの realm A の KDC は、別の realm B にあるサービスの長期鍵を持たないため、信頼に対応する鍵（信頼のアカウントのパスワードから作る鍵[[29]](#ch31-ref-29)）で暗号化した、B の TGS に提示するための紹介 TGT をクライアントに返します。

紹介は KDC 同士がユーザーのパスワードを転送し合う処理ではありません。クライアントが紹介チケットと新しい TGS 用のセッション鍵を受け取り、次の KDC に自分で TGS 要求を送ります。[2.8.2節](#ch31-realm-referrals-ee7e819)の[図31-23](#figure-31-kerberos-21)に示すとおり、この流れはクライアントが主導するものであり、サービスへの TCP パケットが DC を順に通過する経路ではありません。

<a id="ch31-realm-referrals-ee7e819" name="ch31-realm-referrals-ee7e819"></a>

#### 2.8.2 2つの realm の間の紹介

ユーザーが A、サービスが B にあり、A と B に適切な信頼がある場合、クライアントはまず A の TGT を使って A に対象のサービスを要求します。A は、A と B の信頼に対応する鍵で保護した B 用の紹介 TGT を返します。クライアント向けの応答には、B の TGS、使うセッション鍵、対象の realm の情報が入ります。

クライアントは B の KDC を見つけ、紹介 TGT とその鍵で作った認証子を付けて、最終的なサービスチケットを要求します。B は信頼の鍵で紹介を検証し、対象の SPN のアカウントの鍵でサービスチケットを発行します。クライアントはサービスに AP を送り、通常の受信側の認証と認可に進みます。2つの realm の間で行われる紹介のやり取りを[図31-23](#figure-31-kerberos-21)に示します。

<a id="figure-31-kerberos-21" name="figure-31-kerberos-21"></a>

![図31-23 2つの realm の間の紹介](../images/31-kerberos-21.png)

**図31-23**　2つの realm の間の紹介

[図31-23](#figure-31-kerberos-21)の順路では、ユーザー側の realm A からサービス側の realm B へアクセスするとき、クライアントはまず①で A の TGT を付けた TGS_REQ を A の KDC に送り、②で信頼の鍵によって保護された B 用の紹介 TGT を受け取ります。続いて③でその紹介 TGT を付けた TGS_REQ を B の KDC へ送り、④で目的のサービスチケットを受け取ったうえでサービスへ提示します。どの段階であっても、要求を送信する主体はクライアント自身です。

実機で確かめる：[4.7.1 親ドメインから子ドメインの共有へ接続したときの紹介 TGT](#ch31-screen-verify-26-10-section)

<a id="ch31-realm-referrals-c408bcf" name="ch31-realm-referrals-c408bcf"></a>

#### 2.8.3 中間の realm を通る紹介

A から C への直接の信頼鍵がなく、A↔B↔C という経路がある場合、A は B への紹介を返し、B は C への紹介を返し、C が最終的なサービスチケットを返します。各段階で、クライアントの TGS 用のセッション鍵と紹介先が変わり、最初の Kct をすべての realm で使い続けることはありません。3つの realm を順々にたどる紹介の流れを[図31-24](#figure-31-kerberos-02)に示します。

<a id="figure-31-kerberos-02" name="figure-31-kerberos-02"></a>

![図31-24 ドメイン間紹介](../images/31-kerberos-02.png)

**図31-24**　ドメイン間紹介

[図31-24](#figure-31-kerberos-02)が示すように、クライアントは手元に保持しているチケットを使い分けながら、①〜③の順で各 realm の KDC へ自ら要求を送ります。まず A の TGT を使って A の KDC から B への紹介 TGT を取得し、次にその紹介 TGT で B の KDC から C への紹介 TGT を受け取り、最後に C の KDC から目的のサービスチケットを得ます。

紹介の段数には上限があります。Microsoft の制限一覧では、Kerberos クライアントがたどれる信頼リンクの数を最大 10としています[[45]](#ch31-ref-45)。一方、クライアントのレジストリ `MaxReferralCount`（紹介の最大回数）の既定は 6です[[34]](#ch31-ref-34)。そのため、紹介が 6回を超える経路は既定の設定では通らないおそれがあり、ショートカット信頼で段数を減らします（[3.9節](#ch31-values-and-limits)）。

紹介の途中で失敗する主な原因は、次の realm の KDC 解決失敗、信頼鍵の不一致、紹介先名のルーティング不足、暗号化の種類の不一致の 4つです。いずれも最終サービスへ到達する前の段階の障害であるため、サービス側のパスワードよりも先に、どの段階の KDC で応答が止まったかを先に確かめます。

<a id="ch31-realm-referrals-5aae884" name="ch31-realm-referrals-5aae884"></a>

#### 2.8.4 信頼の方向、名前ルーティング、ショートカット信頼

信頼の方向によって、どの realm の主体をどのリソース側が受け入れるかが決まります。片方向の信頼では認証が一方の向きにしか通らないので、構成図や設定を読むときは、双方向か片方向か、片方向ならどちら向きかを確かめます。これは、グループ所属や ACL の許可とは別の、認証の境界です。信頼があっても、リソースへのアクセス許可は別に必要になります。

同一フォレストでは、親子関係やツリー構造の信頼に沿って紹介の経路ができます。[フォレスト信頼](../GLOSSARY.md#term-forest-trust)や外部信頼には、名前サフィックスのルーティング、信頼の種類、[選択的認証](../GLOSSARY.md#term-selective-authentication)、[SID フィルタリング](../GLOSSARY.md#term-sid-filtering)などの条件があります。SPN のホスト名が名前ルーティングと合わないと、DNS で IP アドレスが引けても、紹介が失敗することがあります。

ショートカット信頼は、紹介の経路を短くすることで、紹介の交換を減らす場合があります。ただし、DNS の応答時間やサイト間の IP の経路が短くなるわけではありません。信頼の種類と名前ルーティングの設定によって実際の紹介経路が決まります。

紹介の経路を調べるときは、要求した SPN、各 TGS_REP の sname と realm、次の KDC、信頼の方向、名前サフィックスを記録します。管理画面の信頼の線だけを見て「通るはず」と判断すると、実際の動作とずれます。実際にクライアントが受け取った紹介をたどります。

<a id="ch31-realm-referrals-79aa586" name="ch31-realm-referrals-79aa586"></a>

#### 2.8.5 信頼のないドメインと別の資格情報

realm A のユーザーが、信頼のない realm B のサービスにアクセスしようとしても、A の TGT からは B への紹介を得られません。A の KDC が B への有効な紹介経路を持たなければ、通常の TGS は失敗します。NTLM などに切り替わる場合でも、その方式に必要な受け入れの条件は別に必要です。

利用者が B のアカウントを別の資格情報として提示する場合、クライアントは B の主体として B の KDC に AS 要求を送り、B の TGT を得ることがあります。この場合、B は A のユーザーを信頼したのではなく、自分のアカウントを認証しています。

別の資格情報は別のログオン セッションや別のキャッシュを持ち得ます。A の通常のコンソールで TGT を調べても、B 向けのアプリケーションのチケットが見えない場合があります。`klist` が表示するのは、`klist` を実行したログオン セッションのキャッシュです（[2.2.4節](#ch31-windows-authentication-stack-12528c6)）。B 向けのチケットを調べるときは、そのアプリケーションが動いているログオン セッションで確かめます。

同じ名前、同じパスワードのローカル アカウントや別ドメインのアカウントを使った接続が成功しても、それは相手側が自分のアカウントとして認証しただけで、Kerberos の信頼が作られた証拠にはなりません。どの認証パッケージで、どの SID として認証されたかは、サーバー側で確認します。暗黙の資格情報で信頼をたどった認証と、明示的に別の資格情報で相手ドメインへ直接サインインした認証は、使う KDC も SID も異なるため区別します。

<a id="ch31-realm-referrals-55936f9" name="ch31-realm-referrals-55936f9"></a>

#### 2.8.6 ドメインをまたぐ例：認証と認可の 2つの境界

例として、ユーザーのアカウントは `accounts.example` に、リソースを提供するサービスのアカウントは `resources.example` にあるとします。適切な信頼と名前ルーティングがあり、ユーザーは `accounts.example` のグローバル グループに、そのグループは `resources.example` のドメイン ローカル グループに所属します。

ユーザーは `accounts.example` の KDC に AS 要求を送り、TGT を得ます。`resources.example` の SPN を要求すると、`accounts.example` の KDC は紹介 TGT を返します。クライアントは、その紹介を使って `resources.example` の KDC に TGS 要求を送り、最終的なサービスチケットを得ます。`resources.example` の KDC は、サービスチケットの PAC にリソース側のドメイン ローカル グループの SID を展開して加えます。

サービスはチケットを受信し、必要なら PAC の検証と信頼境界のフィルタリングを行って、自分のホストでのクライアントのコンテキストを構成します。リソースグループの SID が適切に含まれ、対象の ACL が要求を許可すれば、リソースを利用できます。

ここには、紹介を許す認証の信頼の境界と、リソースグループと ACL による認可の境界の2つがあります。アクセスが成立するのは、信頼関係と SPN による認証に成功し、かつリソース側のグループと ACL で許可されたときだけです。認証と認可の2つの境界を[図31-25](#figure-31-kerberos-22)に示します。

<a id="figure-31-kerberos-22" name="figure-31-kerberos-22"></a>

![図31-25 認証の境界と認可の境界](../images/31-kerberos-22.png)

**図31-25**　認証の境界と認可の境界

[図31-25](#figure-31-kerberos-22)から読み取れるように、別ドメインのリソースへアクセスするには認証と認可という 2つの境界をどちらも通過する必要があります。認証の境界では、信頼関係と名前ルーティングに基づいて `accounts.example` の KDC が TGT と `resources.example` への紹介 TGT を発行し、`resources.example` の KDC がサービスチケットを返します。認可の境界では、ユーザーが所属するグローバル グループをリソース側のドメイン ローカル グループに入れ、共有の ACL でそのグループを許可しておく必要があります。この両方がそろって初めて、ユーザーはリソースを利用できます。どちらか一方だけではアクセスは成立しません。

さらに詳しく：[3.5.6 フォレストをまたぐ例：SIDHistory のフィルタリング](#ch31-realm-referrals-2190d04)

<a id="ch31-names-transport-and-time" name="ch31-names-transport-and-time"></a>

### 2.9 サービス名（SPN）と名前の解決

クライアントがサービスチケットを要求するときは、接続先のサービス名（SPN）を KDC へ伝えます。SPN が正しいアカウントに一意に登録されていないと、チケットの発行失敗やサービス側での復号失敗につながります。

<a id="ch31-names-transport-and-time-35fe3df" name="ch31-names-transport-and-time-35fe3df"></a>

#### 2.9.1 PrincipalName と SPN の解決

Kerberos のメッセージの中の名前は、名前の型と複数のコンポーネントから成る PrincipalName と、realm の組で表されます。Windows の UPN、SAM 互換名、SPN は、この形に対応付けられる場合があります。ただし、表示された文字列を区切り文字で分けるだけでは、元の PrincipalName の型や構成がそのまま得られないことがあります。

サービス名には、サービス クラス、ホスト名、必要ならポートなどが関係します。`HTTP/app.ad.example.com` と `cifs/app.ad.example.com` は、ホストの文字列が同じでも、別のサービスの要求になります。一方、Windows では、一部のサービス クラスが HOST の SPN に対応付けられます。このクラスのサービスは、自分のクラスの SPN を明示的に登録していなくても、HOST の SPN で宛先が決まります。

HOST の SPN に対応付けられるのは、`sPNMappings`[[37]](#ch31-ref-37) で既定または構成されたサービス クラスだけで、それ以外のサービス クラスは対応付けられません（SPN の構文と `sPNMappings` の構成は[第20章 2.3節](20-service-publication-spn.md#ch20-spn-and-tickets)で詳しく扱います）。そのため、マッピングの設定と、実際の SPN の所有者を確認します。また、Windows の Kerberos クライアントは見つからなかった SPN の結果もキャッシュするため（`SpnCacheTimeout`、既定 15分。[3.9節](#ch31-values-and-limits)）、SPN を追加した直後はキャッシュが残っているあいだ旧結果が返ることがあります。

主体の realm と、SPN に見えるホストの DNS サフィックスは、常に単純な文字列の一致とは限りません。別名、UPN サフィックス、フォレストのルーティング、明示されたサービス アカウントがあるからです。KDC が名前からアカウントを解決する処理と、DNS が IP アドレスを解決する処理は別のものなので、分けて調べます。クライアントが組み立てた SPN を KDC がどう扱うかを、登録されているアカウントの数で分けて[図31-26](#figure-31-kerberos-42)に示します。

<a id="figure-31-kerberos-42" name="figure-31-kerberos-42"></a>

![図31-26 SPN を登録したアカウントの数で決まること](../images/31-kerberos-42.png)

**図31-26**　SPN を登録したアカウントの数で決まること

[図31-26](#figure-31-kerberos-42)では、クライアントが `MSSQLSvc/sql01.ad.example.com` のような SPN を組み立てて要求すると、KDC がその SPN（`cifs/` のように `sPNMappings` で代用されるクラスなら `HOST/` の SPN）を登録したアカウントを探します。登録先がちょうど 1つなら、そのアカウントの鍵でチケットを保護して発行します。代用先を含めて未登録なら KDC がエラーを返し、Negotiate を使っていれば NTLM に切り替わります。NTLM が使える環境では接続が成功するので、SPN がないことに利用者は気づきません（[2.2.3節](#ch31-windows-authentication-stack-358b94f)）。複数のアカウントに登録されていると、宛先が一意に決まらず Kerberos が失敗します（[2.9.2節](#ch31-names-transport-and-time-bcd325b)）。登録先のアカウントと、サービスが実際に使う鍵が食い違う場合は、[2.9.3節](#ch31-names-transport-and-time-c73e5d7)の[図31-27](#figure-31-kerberos-28)で説明します。

実機で確かめる：[4.8.1 `sPNMappings` による cifs の SPN の代用を確認する](#ch31-screen-verify-26-16-a-section)、[4.8.2 SPN を登録していない名前と、1件登録した名前でチケットを比べる](#ch31-screen-verify-26-35-section)、[4.8.3 メンバーサーバーの SPN 一覧と所有者の検索](#ch31-observe-spn-list-query)

<a id="ch31-names-transport-and-time-bcd325b" name="ch31-names-transport-and-time-bcd325b"></a>

#### 2.9.2 SPN の登録権限と一意性

SPN は、対象のアカウントの `servicePrincipalName` 属性に登録されます。登録できるのは、この属性に書き込む権限を持つ管理者、その権限を与えられた主体、検証済み書き込みを許されたコンピューターなどです。したがって、SPN を登録できるのはドメイン管理者に限らず、これらの権限を持つ主体です。

SPN を変更できる権限は、そのサービス宛てのチケットをどのアカウントの鍵で発行するかを変えられる権限です。文字列の属性を編集するだけに見えますが、KDC は SPN が登録されたアカウントの鍵でチケットを保護するので、登録先を変えれば、チケットを復号できる主体が変わります。そのため、サービスの管理を別の管理者に任せる場合も、対象のアカウント、許可する名前、検証済み書き込みの条件を絞ります。

同じ SPN を複数の異なるアカウントに登録すると、一意に解決できない場合があり、Kerberos が失敗します。別名を追加する前には既存所有者を読み取りで確認し、重複を避けます。Windows Server 2012 R2 以降の DC は、SPN と UPN がフォレストの中で重複する書き込みを拒否します[[48]](#ch31-ref-48)。それでも重複が見つかったときは、所有者を読み取りで確かめてから整理します。SPN を全削除して再登録する手順は、関係のない名前やサービスを壊す可能性があります。

SPN の有無は、クライアントの要求と、KDC がチケットを発行する条件を左右します。一方、SPN が足りなくてもサービスが起動し、NTLM や匿名など別の方式で動作する場合があります。そのため、サービスが動いているように見えても、Kerberos が正しく構成されているとは言えません。

実機で確かめる：[4.8.4 SPN の重複登録の拒否を確認する](#ch31-screen-verify-26-36-section)、[4.8.5 フォレスト全体の SPN 重複検査](#ch31-observe-setspn-dup-check)

<a id="ch31-names-transport-and-time-c73e5d7" name="ch31-names-transport-and-time-c73e5d7"></a>

#### 2.9.3 SPN の登録先が実際のサービスと違う例

例として、利用者は `HTTP/portal.corp.example` を要求し、実サービスは `svc-web` のコンテキストで認証するにもかかわらず、その SPN が `webhost$` に登録されているとします。KDC は登録先に基づいてコンピューター鍵でチケットを保護するため、実サービスが `svc-web` の鍵だけを使うと AP を復号できません。この食い違いが失敗につながる流れを[図31-27](#figure-31-kerberos-28)に示します。

<a id="figure-31-kerberos-28" name="figure-31-kerberos-28"></a>

![図31-27 SPN の登録先と実際のサービスの鍵が違う例](../images/31-kerberos-28.png)

**図31-27**　SPN の登録先と実際のサービスの鍵が違う例

[図31-27](#figure-31-kerberos-28)では、①でクライアントが `HTTP/portal.corp.example` に対する TGS_REQ を送ると、KDC は AD DS で SPN の登録先を引き当て、②で登録先である `webhost$` の鍵で暗号化したサービスチケットを返します。しかし③でクライアントがそのチケットをサービスへ提示しても、実際のサービスは `svc-web` の鍵で復号を試みるため鍵が一致せず、AP 交換が失敗します。

DNS が接続先のホストを正しく指し、サービスが起動していて、TLS 証明書も正しく、HTTP の応答も返っていても、SPN の登録先アカウントとサービスの実行アカウントが一致していない問題は残ります。

調査では実際に認証を受ける主体、カーネル モードやアプリケーション プールなどの設定、SPN 所有者、チケットの sname、鍵世代を確認します。アプリケーションの「実行ユーザー」だけを見て SPN 登録先を決めると、製品の受信認証モデルを誤る場合があります。

修正は、正しい主体が対象の SPN の鍵を使えるように、設計を合わせる作業です。SPN の削除や追加、サービス設定の変更は、稼働中のサービスに影響するので、事前に一意性と依存する名前を確認します。NTLM への切り替えで一時的に接続できても、修正の後は、Kerberos で認証されることを確かめます。

実機で確かめる：[4.8.3 メンバーサーバーの SPN 一覧と所有者の検索](#ch31-observe-spn-list-query)、[4.14.2 復号の失敗（エラー 41）の切り分け](#ch31-kerberos-diagnosis-9a48d15)

<a id="ch31-names-transport-and-time-fb08c5f" name="ch31-names-transport-and-time-fb08c5f"></a>

#### 2.9.4 DNS の別名とロードバランサーの例

例として、`app.ad.example.com` が複数の Web ホストへ負荷分散され、各ホストが同じ gMSA で認証する場合を考えます。クライアントはその共通サービス名の SPN を要求し、KDC は gMSA の鍵でチケットを保護します。どのインスタンスも適切な gMSA 資格情報を利用できれば、負荷分散にかかわらず同じ主体として認証できます。

各ホストが別々のコンピューター アカウントだけを使う場合、同じ SPN を各コンピューターに登録すると重複になり、KDC は宛先を一意に決められません。共通の名前に対応する一意なサービスプリンシパルと、各ホストがどの鍵を使うかを、設計で決める必要があります。ロードバランサーは、Kerberos のアカウント鍵を各ホストに配りません。

TLS をロードバランサーで終端する構成は、さらに別の層です。クライアントが見た TLS 証明書、バックエンドの TLS、Kerberos の対象名、CBT や認証の拡張保護（EPA、Extended Protection for Authentication）への対応を整合させる必要があります。Web の TLS 終端の設定と LDAP の CBT ポリシーは対象も仕組みも異なるため、それぞれ独立に確認します。

フェイルオーバーの試験では、普段は選ばれないインスタンスも、同じ SPN と鍵の世代を扱えるかを確認します。通常の 1台に接続して成功しただけでは、ファーム全体の認証を検証したことになりません。

<a id="ch31-names-transport-and-time-eba2f8c" name="ch31-names-transport-and-time-eba2f8c"></a>

#### 2.9.5 DNS の名前解決と SPN の違い

DNS は、接続先の名前とアドレスを解決します。SPN は、Kerberos のチケットの宛先の主体を識別します。DNS に CNAME を追加して新しい名前で接続できても、必要な SPN が AD に登録されているか、証明書の名前と合うかは別です。

逆に、SPN が AD にあっても、DNS が誤った IP アドレスを返して別のホストに AP を送れば、そのホストは対象の鍵を持たないので、復号に失敗する場合があります。「SPN があるので DNS は関係ない」と考えても、「DNS が正しいので SPN も正しい」と考えても、見落としが生じます。

実機で確かめる：[4.8.1 `sPNMappings` による cifs の SPN の代用を確認する](#ch31-screen-verify-26-16-a-section)、[4.8.2 SPN を登録していない名前と、1件登録した名前でチケットを比べる](#ch31-screen-verify-26-35-section)

さらに詳しく：[第20章 2.5 SPN の登録と管理](20-service-publication-spn.md#ch20-spn-registration)、[3.9 設定値・既定値・上限の一覧](#ch31-values-and-limits)

<a id="ch31-kdc-discovery-and-rodc" name="ch31-kdc-discovery-and-rodc"></a>

### 2.10 KDC の探索と RODC

クライアントは DNS と DC Locator で接続先の DC（KDC）を見つけ、選んだ DC をキャッシュし、障害のときは別の DC を探します。支店に RODC を置く構成では、資格情報のキャッシュ方針によって認証を処理する DC が変わります。

<a id="ch31-names-transport-and-time-232c5f7" name="ch31-names-transport-and-time-232c5f7"></a>
<a id="ch31-names-transport-and-time-69a425a" name="ch31-names-transport-and-time-69a425a"></a>

#### 2.10.1 DNS と DC Locator による KDC の探索

クライアントは、AS や TGS の要求を送る前に、相手の realm の KDC を見つける必要があります。Windows は DNS の SRV レコードと DC Locator を使って KDC を見つけます（DC の探索の全体像は[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)で扱います）。AD 用の DNS を参照している必要があり、一般のインターネットが見えることは、対象ドメインの KDC を見つけられる証拠になりません。

AD の DC 検索では、まず自サイトの `_kerberos._tcp.<サイト名>._sites.dc._msdcs.<ドメイン名>` を引き、見つからない場合にドメイン全体の `_kerberos._tcp.dc._msdcs.<ドメイン名>` や LDAP の SRV レコードを使って DC 候補を選びます。なお、DC は非 Windows の実装向けに `_kerberos._tcp.<ドメイン名>` や `_kerberos._udp.<ドメイン名>` も登録します。KDC は名前解決、サイト、到達性、キャッシュ、KDC の対応を含めて選ばれるので、どの端末も最も近い IP アドレスの DC を必ず使うとは限りません。

社内ネットワークの外側などポート 88 で DC へ直接届かない構成では、クライアントのグループポリシー（`Specify KDC proxy servers for Kerberos clients`）でドメインの DNS サフィックスごとに KDC プロキシを指定できます。設定があると、クライアントは AS・TGS の要求を HTTPS（TCP 443）でプロキシへ送り、プロキシ（KDC Proxy Server サービス、`kpssvc`）が DC へ中継します。この方式は MS-KKDCP[[52]](#ch31-ref-52) で定められています。KDC プロキシが使われるのは、このポリシーを設定した場合だけです。KDC を見つけてから要求を送るまでの流れを[図31-28](#figure-31-kerberos-43)に示します。

<a id="figure-31-kerberos-43" name="figure-31-kerberos-43"></a>

![図31-28 クライアントが KDC を見つける流れ](../images/31-kerberos-43.png)

**図31-28**　クライアントが KDC を見つける流れ

[図31-28](#figure-31-kerberos-43)では、①でクライアントが AD 用の DNS にサイト別の `_kerberos._tcp.<サイト名>._sites.dc._msdcs.<ドメイン名>` やドメイン全体の `_kerberos._tcp.dc._msdcs.<ドメイン名>` を問い合わせ、②で KDC を動かす DC の名前とポートを受け取ります。続いて、サイト、到達性、キャッシュなどを考えて使う DC を選び、③でその DC の KDC に AS・TGS の要求を送ります。選んだ DC はキャッシュされ、障害のときは別の DC を探すことがあります（[2.10.2節](#ch31-names-transport-and-time-802fd11)）。

<a id="ch31-names-transport-and-time-802fd11" name="ch31-names-transport-and-time-802fd11"></a>

#### 2.10.2 DC の選択のキャッシュと再試行

Windows は、DC の選択や名前解決の結果をキャッシュし、障害時に別の DC を探します。クライアントの KDC 要求の既定値は、再試行回数 `KdcSendRetries` が 3回、応答待ち時間 `KdcWaitTime` が 10秒、同じサイトの DC をキャッシュする時間 `NearKdcTimeout` が 30分、別サイトの DC をキャッシュする時間 `FarKdcTimeout` が 10分です（[3.9節](#ch31-values-and-limits)）。環境や設定によって変わる場合もあるため、実機ではログとネットワークで、どの DC に何回要求したかを確かめます。

DC の `SYSTEM` のセッション（`klist -li 0x3e7`）で `Kdc Called` を見ると、同じドメインのサービスのチケットは多くがその DC 自身の発行です（`Kdc Called: DC01` のように自分の名前が出ます）。別の DC が発行したチケットが混ざることもあります。子ドメインや信頼先のフォレストのサービスのチケットは、そのドメインの DC が発行します。

キャッシュを広く削除すると、再現の条件、負荷、ユーザーの接続が変わってしまいます。そこで、最初は情報を読み取るだけにして、見つかった DC、DNS の応答、キャッシュの取得時刻、対象のサービスを記録します。そのうえで、再試行が遅いのか、誤った realm に行っているのか、KDC に到達するが明示的なエラーが返っているのかを切り分けます。

<a id="ch31-observe-kdc-discovery-and-rodc" name="ch31-observe-kdc-discovery-and-rodc"></a>
<a id="ch31-observe-kdc-srv" name="ch31-observe-kdc-srv"></a>

#### 2.10.3 KDC の SRV レコードとサイトによる選択の表示

クライアントは、AD の DNS に登録されたサイト限定の SRV レコード（`_kerberos._tcp.<サイト名>._sites.dc._msdcs.<ドメイン>`）を先に照会します。自サイトに DC が見つからない場合は、ドメイン全体の `_kerberos._tcp.dc._msdcs.<ドメイン>` を照会して KDC の候補を見つけます（[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)）。クライアント端末の PowerShell で、ドメイン全体の SRV レコード一覧と、`nltest /dsgetdc /kdc` が返す選択結果を照合します。

```powershell
# AD の DNS に登録されている KDC の SRV レコード一覧を引く
Resolve-DnsName -Name '_kerberos._tcp.dc._msdcs.ad.example.com' -Type SRV -DnsOnly |
    Format-Table Name, NameTarget, Port, Priority, Weight -AutoSize

# クライアントが実際に選ぶ KDC とその機能フラグを見る
nltest /dsgetdc:ad.example.com /kdc
```

<a id="ch31-screen-verify-26-18" name="ch31-screen-verify-26-18"></a>

![画面31-3 _kerberos._tcp.dc._msdcs の SRV 一覧と nltest /kdc の選択結果](../images/captures/VERIFY-31-18.png)

**画面31-3**　_kerberos._tcp.dc._msdcs の SRV 一覧と nltest /kdc の選択結果

[画面31-3](#ch31-screen-verify-26-18)では、まず `_kerberos._tcp.dc._msdcs` の SRV レコードにドメイン内の各ドメインコントローラーが `Port 88`・`Priority 0`・`Weight 100` で並んでいます。続く `nltest /dsgetdc /kdc` の出力では、クライアントと同じサイト（`CLOSE_SITE`）にあるドメインコントローラー（画面の例では `DC01`）が選ばれ、`Flags` に `KDC`、`LDAP`、`WRITABLE`、`DS_13`（Windows Server 2025 DC を示すフラグ）などが表示されています。KDC に届かない障害では、この SRV レコードが引けるかと、`KDC` フラグ付きのドメインコントローラーが返るかを最初に確かめます。

複数の拠点（サイト）にドメインコントローラーを置いている環境では、クライアントの属するサイトに応じて選ばれる KDC が変わります。クライアント端末で現在のサイトを確認し、既定の問い合わせと、別のサイト名（例：`Osaka`）を `/site:` で指定した問い合わせを比較します。

```powershell
# 端末が属するサイト名を確認する
nltest /dsgetsite

# 既定の問い合わせと、別サイト（例：Osaka）を指定した問い合わせで選ばれる KDC を比べる
nltest /dsgetdc:ad.example.com /kdc | Select-String 'DC:|Dc Site Name|Our Site Name'
nltest /dsgetdc:ad.example.com /kdc /site:Osaka | Select-String 'DC:|Dc Site Name|Our Site Name'
```

<a id="ch31-screen-verify-26-39" name="ch31-screen-verify-26-39"></a>

![画面31-4 サイトによる KDC の選択の違い](../images/captures/VERIFY-31-39.png)

**画面31-4**　サイトによる KDC の選択の違い

| 問い合わせ | 選ばれた DC（画面の例） | `Dc Site Name` |
| --- | --- | --- |
| 既定（クライアント自身のサイト） | `DC01` | `Default-First-Site-Name` |
| 別サイトを指定（`/site:Osaka`） | `DC03` | `Osaka` |

[画面31-4](#ch31-screen-verify-26-39)では、端末自身のサイト（`Our Site Name`）が `Default-First-Site-Name` であり、既定の問い合わせでは同じサイトにあるドメインコントローラー（`DC01`）が返ります。一方、`/site:Osaka` を指定すると、`Osaka` サイトにある別のドメインコントローラー（`DC03`）が選ばれます。クライアントは DNS に並ぶ全 DC から無作為に選ぶのではなく、サイト配置と到達性を踏まえて近い KDC を選択します。

<a id="ch31-names-transport-and-time-2487f67" name="ch31-names-transport-and-time-2487f67"></a>

#### 2.10.4 読み取り専用ドメインコントローラー（RODC）による認証

支店などのサイトでは、クライアントが見つける KDC が RODC であることがあります。RODC は読み取り専用のディレクトリを持ち、キャッシュできる資格情報にも制約があります。RODC は RODC ごとの krbtgt アカウント（`krbtgt_` に数字が続く名前）を持ち、自分が発行する TGT をその鍵で保護します[[29]](#ch31-ref-29)。そのため、RODC が盗まれても、ほかの DC が発行する TGT は偽造できません。どのユーザーやコンピューターの秘密を RODC に保存するかは、パスワード複製ポリシー（PRP）で決まります[[29]](#ch31-ref-29)。

RODC は、秘密を保存しているアカウントの要求は自分で処理し、保存していないアカウントの要求は書き込み可能な DC に転送します[[29]](#ch31-ref-29)。保存していないアカウントは、書き込み可能な DC にネットワークで届かなければ認証できません[[30]](#ch31-ref-30)。支店から認証できないときは、「RODC 自体に障害がある」のか、「対象のアカウントの秘密が RODC に保存されておらず、転送先の書き込み可能な DC へ届かない」のかを切り分けます（[2.10.5節](#ch31-names-transport-and-time-cf01178)）。RODC が要求を処理する場所の分かれ方を[図31-29](#figure-31-kerberos-44)に示します。

<a id="figure-31-kerberos-44" name="figure-31-kerberos-44"></a>

![図31-29 RODC が認証を処理する場所の分かれ方](../images/31-kerberos-44.png)

**図31-29**　RODC が認証を処理する場所の分かれ方

[図31-29](#figure-31-kerberos-44)では、支店のクライアントが見つけた KDC が RODC のとき、「RODC に秘密が保存されているか」で処理する場所が分かれます。保存している場合は、RODC が自分で処理し、TGT は RODC 専用の krbtgt の鍵で保護します。保存していない場合は、要求を書き込み可能な DC に転送し、転送先にネットワークで届かなければ、そのアカウントは認証できません。どのアカウントの秘密を RODC に保存するか、つまり各アカウントがどちらの経路をたどるかは、パスワード複製ポリシー（PRP）で決まります。RODC 専用の `krbtgt_<番号>` の `kvno` は 32ビットで、上位 16ビットが `msDS-SecondaryKrbTgtNumber`、下位 16ビットが `msDS-KeyVersionNumber` です。WAN が切れると、キャッシュ済みのアカウントだけ認証が続き、未キャッシュのアカウントは `STATUS_ACCESS_DENIED`（イベント `4625`）で失敗します。確認は[第16章](16-read-only-domain-controllers.md#ch16-screen-verify-16-16)にあります。

<a id="ch31-names-transport-and-time-cf01178" name="ch31-names-transport-and-time-cf01178"></a>

#### 2.10.5 書き込み可能な DC に届かない支店の例

例として、支店のホストは RODC には到達できるが、本社の書き込み可能な DC には到達できない場合を考えます。対象ユーザーの秘密を RODC が保持でき、必要な処理に対応していれば、支店で認証を処理できる場合があります。しかし、秘密がキャッシュされていない主体の認証と、アカウントの作成やパスワードの変更のようにディレクトリへの書き込みを伴う管理処理には、書き込み可能な DC が必要です。この支店の状態では、どちらも書き込み可能な DC に届かないので行えません。

RODC のパスワード複製ポリシーは、保持する主体の範囲を制御します。特権アカウントを安易に支店にキャッシュさせると、支店が侵害されたときの影響が広がります。到達性の障害を避けようとしてすべてのアカウントを保持可能にすると、特権アカウントの秘密まで支店に置くことになります。

支店の認証を試験するときは、サービスチケットの対象の鍵、信頼の経路、PAC の検証に加えて、管理されたサービス アカウントの扱いも確認します。gMSA と委任管理サービス アカウント（[dMSA](../GLOSSARY.md#term-dmsa)）では、RODC 側での事前準備や書き込み可能な DC への到達要件が異なるため、それぞれの条件を[第35章 2.3節](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)で確認します。

切り離された状態の試験では、新規ユーザーのログオン、既存チケットの再利用、サービスの再起動、チケットの更新、資格情報の更新、別のサイトのリソースへのアクセスを、分けて確認します。画面が使えることや、既存のサービスが動いていることだけでは、分断中に新しい認証が成功することは保証されません。

さらに詳しく：[3.3 KDC のメッセージ、SSPI コンテキストと通信](#ch31-messages-and-transport)、[3.9 設定値・既定値・上限の一覧](#ch31-values-and-limits)

<a id="ch31-time-and-clock-skew" name="ch31-time-and-clock-skew"></a>

### 2.11 時刻の同期と許容差

Kerberos は認証子のタイムスタンプで再送を防ぐため、クライアント、DC、サービス間の時刻同期が前提になります。許容差（既定 5分）を超えると、`KRB_AP_ERR_SKEW`（エラー 37）で認証が止まります（認証子と再送キャッシュは[2.5.3節](#ch31-as-tgs-ap-exchanges-4c5e30d)）。

<a id="ch31-names-transport-and-time-05e1626" name="ch31-names-transport-and-time-05e1626"></a>

#### 2.11.1 時刻の診断

認証子の時刻の差は、クライアントと KDC の間、クライアントとサービスの間の、どちらでも問題になります。ドメインの時刻の階層（[第7章 2.4節](07-windows-time.md#ch07-domain-hierarchy)）、プライマリドメインコントローラー（PDC）エミュレーター、外部の時刻源、仮想ホストの時刻、復帰・休止・移動する端末などの要因を調べます。DC だけが正しい時計でも、対象のサービスがずれていれば、AP が失敗し得ます。

証明書の期限の検証、Kerberos の許容する時刻差、チケットの starttime／endtime、ログの表示のタイムゾーンは、別々の条件です。ログを並べるときは、UTC やオフセットをそろえます。表示された時刻が 9時間違っていても、Kerberos の時計が 9時間ずれているとは限りません。判断する前に、タイムゾーンの表示を確認します。

時刻差を吸収するために許容差を大幅に広げると、再送検出や認証の安全性の前提を弱めるおそれがあります。最初に時刻源、同期の状態、ネットワーク、仮想化の設定を診断し、原因を直します。時刻の障害を避けるために事前認証を無効にしても、障害は解決せず、隠れるだけです（[2.3.5節](#ch31-as-tgs-ap-exchanges-a0a91cb)）。

実機で確かめる：[4.9.1 時刻差エラー（エラー 37）と自動補正を確認する](#ch31-screen-verify-26-17-a-section)

<a id="ch31-names-transport-and-time-e8f6e1a" name="ch31-names-transport-and-time-e8f6e1a"></a>

#### 2.11.2 時計がずれた例

例として、クライアントと DC は同期しているが、業務サーバーだけが休止・仮想化設定の影響で大きくずれている場合を考えます。このときは AS と TGS は通りますが、AP の認証子の時刻をサービスが許容差外と判定して `KRB_AP_ERR_SKEW`（37）を返します。MS-KILE 3.2.5.8節のとおり、Windows クライアントはエラー応答に含まれるサービス側の時刻をもとに AP_REQ を作り直して再試行するため、Windows どうしでは成功することがあります[[5]](#ch31-ref-5)。一方、再試行に対応しない実装では AP 交換で失敗し、KDC のログには発行成功しか残らないため、サービス側の時刻とログを確認する必要があります。

別のケースとして、クライアントの時計だけが KDC からずれている場合もあります。許容差（既定は 5分）を超えると KDC は `KRB_AP_ERR_SKEW`（37）を返しますが、そのエラーには KDC 側の現在時刻（`stime`）が入っています。Windows のクライアントはこの時刻との差（`TimeSkew`）を覚えて認証子を作り直して再試行します。そのため、エラー 37 の直後にチケットの取得が成功することがあります（[4.9.1節](#ch31-screen-verify-26-17-a-section)で TGS 要求の実機例を確かめます）。表向き成功して見えても、通信やログにエラー 37 が現れていれば時刻同期の異常を疑う手がかりになります。ずれた機器によってエラー 37 が現れる交換が変わる様子を[図31-30](#figure-31-kerberos-45)に示します。

<a id="figure-31-kerberos-45" name="figure-31-kerberos-45"></a>

![図31-30 時計がずれた機器と、エラー37が現れる交換](../images/31-kerberos-45.png)

**図31-30**　時計がずれた機器と、エラー37が現れる交換

[図31-30](#figure-31-kerberos-45)の「クライアントの時計だけがずれた場合」では、①の TGS 要求の時点で KDC が時刻の差を検出して②でエラー 37（`stime` 付き）を返します。Windows クライアントは `stime` から時刻差を補正して再試行するためチケットは得られますが、通信上はエラー 37 が残ります（自動再試行できない環境では、ここで認証が止まります）。「サービスの時計だけがずれた場合」では、①②の AS・TGS 交換は成功して KDC のログにも成功が残りますが、③の AP 要求でサービスがエラー 37 を返します。Windows どうしではエラー時刻から AP_REQ を作り直して成功することがありますが[[5]](#ch31-ref-5)、非対応の実装ではここで認証が失敗します。KDC のログとサービスのログの両方を見て、どの交換でエラー 37 が起きているかを特定します。

時刻を手動で大きく変更すると、チケットの開始と終了の判定、証明書、ログの並び、アプリケーションの時間の処理に影響します。時刻に関する試験や修正は、時刻同期の設計に従い、適切な時刻源と階層を確認して行います。認証子の許容差を広げるだけでは、根本の原因が残ります。

ログを比較するときは、UTC、ローカル時刻、タイムゾーンのオフセットを区別し、表示が違うだけなのか実際の時計がずれているのかを確認してから、Kerberos の時刻エラーを評価します。

実機で確かめる：[4.9.1 時刻差エラー（エラー 37）と自動補正を確認する](#ch31-screen-verify-26-17-a-section)

さらに詳しく：[第7章 2.4 ドメインの時刻の階層](07-windows-time.md#ch07-domain-hierarchy)、[3.9 設定値・既定値・上限の一覧](#ch31-values-and-limits)

<a id="ch31-delegation-basics" name="ch31-delegation-basics"></a>

### 2.12 委任の 3つの方式

ここまでの認証は利用者とサービスの1対1でした。Web サーバーがデータベースに接続する場合のように、サービスが利用者の身元で、さらに別のサービスに認証することを、Kerberos では委任と呼びます。委任の方式には、非制約、従来の制約付き、リソースベースの制約付きの 3つがあり、前段のサービスに渡す能力の広さが違います。

<a id="ch31-delegation-487daea" name="ch31-delegation-487daea"></a>

#### 2.12.1 二段目の認証という問題

利用者が前段の Web サービスに認証し、そのサービスが後段に利用者としてアクセスする場合、前段が利用者をローカルで偽装できるだけでは足りないことがあります。後段に新しく認証するための、適切な資格情報やチケットが必要だからです。

前段が自分自身のサービス アカウントで後段に接続すると、後段の認可は利用者ではなくサービスの主体を評価します。すべての利用者の要求をサービスの強い権限で処理する設計なら、前段のアプリケーション自身が利用者ごとの認可を行わなければなりません。Kerberos の委任は、後段にも利用者の身元を伝える、別の設計です。利用者・前段・後段・KDC の関係と許可の配置を[図31-31](#figure-31-kerberos-03)に示します。

<a id="figure-31-kerberos-03" name="figure-31-kerberos-03"></a>

![図31-31 委任と許可の配置](../images/31-kerberos-03.png)

**図31-31**　委任と許可の配置

[図31-31](#figure-31-kerberos-03)では、①で利用者が前段のサービスへ認証し、②で前段が KDC に利用者代理のチケットを要求したうえで、③で利用者として後段へ AP を送信します。許可を設定する場所は、方式によって違います。従来の制約付き委任では、前段のアカウントの `msDS-AllowedToDelegateTo` に、許可する後段の SPN を記録します。リソースベースの制約付き委任では、後段のアカウントの `msDS-AllowedToActOnBehalfOfOtherIdentity` に、許可する前段の主体を記録します。委任が許可されても、後段は利用者のアクセスを ACL で別に評価します。

Kerberos の委任は、AD の[組織単位](../GLOSSARY.md#term-ou)（OU）の管理権限の委任（[第41章 2.1節](41-administrative-delegation.md#ch41-delegation-scope)）とは別のものです。OU の管理権限の委任は、AD のオブジェクトに対する操作の権限を別の管理者に与える仕組みで、Kerberos の委任は、サービスが利用者として後段のサービスに認証する能力です。ユーザー オブジェクトを作れる権限があっても、別のユーザーとして後段のサービスに認証できるようにはならないので、2つを同じ「委任」の設定として扱いません。

<a id="ch31-delegation-e5b1fe3" name="ch31-delegation-e5b1fe3"></a>

#### 2.12.2 非制約委任

非制約委任は、前段が利用者の委任された資格情報を、広い範囲のサービスのチケットの取得に使える旧来の方式です。利用者のアカウントの制約、サービス アカウントの信頼、クライアントの要求と実装が条件になります。サービスが LocalSystem で動く場合はコンピューター アカウント、独立したドメインのセキュリティプリンシパルで動く場合はそのサービス アカウントの設定が、条件になります。

コンピューターに広い委任の信頼を与えると、そのホスト上で同じコンテキストを使う複数のサービスに影響し得ます。前段のホストに管理者がログオンし、委任された資格情報が置かれる運用も、リスクが高いです。非制約委任では、そのホストが利用者の TGT を受け取るので、ホストが侵害されると、利用者として任意のサービスに接続され得ます（標準の Kerberos の Forwarding と同じ仕組みです。[3.6.2節](#ch31-delegation-70a938e)）。そのため、一般的な二段目の失敗の解決策として、「すべてのサービスへ委任」を選びません。

Credential Guard は、非制約委任などの資格情報の機能を制限します。Protected Users、委任不可のフラグ、認証ポリシーも、利用者の身元が委任される条件を変えます。また、フォレストの信頼や外部信頼をまたぐ非制約委任は、信頼の TGT 委任の設定（信頼される側のドメインで行う `netdom trust /EnableTGTDelegation`[[53]](#ch31-ref-53)）で制御され、2019年5月・7月の更新（KB4490425）以降は既定で無効（`No`）となっています[[58]](#ch31-ref-58)。以前は通っていたアプリケーションが OS の更新で二段目だけ失敗した場合は、保護が無効だった旧状態に戻す前に、必要な機能を制約付きの方式に移せるかを検討します[[9]](#ch31-ref-9)。

実機で確かめる：[4.10.2 3種類の委任が AD のどの属性に保存されるか](#ch31-screen-verify-26-12-section)、[4.10.3 委任設定の有無によるサービスチケットのフラグ（`ok_as_delegate`）の違いを確認する](#ch31-screen-verify-26-42-section)

<a id="ch31-delegation-three-modes" name="ch31-delegation-three-modes"></a>

#### 2.12.3 3つの委任方式の違い

3つの委任方式について、前段が取得できるチケットの範囲と許可の設定先を[図31-32](#figure-31-kerberos-24)で比較します。

<a id="figure-31-kerberos-24" name="figure-31-kerberos-24"></a>

![図31-32 3つの委任方式の違い](../images/31-kerberos-24.png)

**図31-32**　3つの委任方式の違い

[図31-32](#figure-31-kerberos-24)で比べると、非制約委任では前段が広い範囲のサービス向けチケットを取得できるのに対し、従来の制約付き委任と RBCD の 2方式ではどちらも S4U2Proxy を使い、明示的に許可された後段のサービスだけに絞られます。S4U2Proxy は、前段が KDC に証拠のチケットを示し、許可された後段宛てのチケットを利用者の名前で受け取る Windows の拡張です。証拠のチケットは、利用者が前段に提示した前段宛てのサービスチケットです。利用者が Kerberos 以外の方式で前段に認証した場合は、前段がまず S4U2Self で、自分宛ての利用者のサービスチケットを証拠のチケットとして取得します（メッセージの詳細は[3.6.4節](#ch31-delegation-0ff1ec1)と[3.6.5節](#ch31-delegation-e8c8180)）。許可の設定先にも違いがあり、非制約委任は許可リストを持たず前段アカウントの `userAccountControl` にある `TRUSTED_FOR_DELEGATION` で表されます。一方、従来の制約付き委任は前段のアカウントに許可リスト（後段の SPN）を置き、RBCD は後段のアカウントに許可リスト（前段の主体）を置きます。

実機で確かめる：[4.10.2 3種類の委任が AD のどの属性に保存されるか](#ch31-screen-verify-26-12-section)

<a id="ch31-delegation-7ddaa78" name="ch31-delegation-7ddaa78"></a>

#### 2.12.4 委任の許可とリソースの認可の区別

委任の許可で決まるのは、前段が利用者として後段の Kerberos チケットを得られるかどうかです。そのチケットで何ができるかは、後段のファイルやデータベースの ACL が利用者に何を許すかで決まり、許していなければ操作は拒否されます。逆に、後段の ACL でサービス アカウントを許可しても、利用者として委任するための条件は別に整える必要があります。

二段目の失敗を調べるときは、前段への認証、前段のサービスの主体、S4U または転送された資格情報、KDC の委任の許可、後段の AP、後段の ACL の順に分けて確認します。各段階の身元が、利用者、サービス、コンピューターのどれなのかを記録しておくと、どこで身元が変わったのかが分かります。

「ホストを信頼する」という設定は、そのホスト上のサービスや管理者の影響範囲を広げ得ます。特に、認証基盤や特権アカウントへの委任は、リスクが高いです。そのため、前段の実行アカウントを分離し、必要な後段だけを許可し、利用者の保護とサーバーの侵害への耐性を併せて設計します。

<a id="ch31-delegation-be05128" name="ch31-delegation-be05128"></a>

#### 2.12.5 二段目の委任が失敗する例

例として、ユーザーは Web に Kerberos で認証できるが、Web から SQL へ利用者として接続できない場合を考えます。前段の AP が成功しても、後段の SQL のチケットを取得できるとは限りません。Web の実行主体がだれか、利用者のコンテキストにどの偽装レベルと委任された資格情報があるかを確認します。

KDC はまず前段の `msDS-AllowedToDelegateTo` で判定し、そこで許可されなかったときに後段の RBCD（`msDS-AllowedToActOnBehalfOfOtherIdentity`）を調べます。Microsoft は、同じ前段と後段の組に両方を設定しないよう求めています[[61]](#ch31-ref-61)。

従来の制約付き委任なら、Web のアカウントに SQL の正しい SPN が許可されているか、前段と後段が同じドメインにあるかを調べます。SPN のポートや接続名が実際の要求と違えば、許可の一覧に似た名前があっても要求は通りません。S4U2Self が成功しても、証拠のチケットに `forwardable` が付いていない場合や、利用者が委任不可・Protected Users のメンバーである場合は S4U2Proxy が失敗します。

RBCD なら、SQL 側のアカウントが Web の正しい主体を許しているかを調べます。サービスの表示名やホスト名を許可したつもりでも、実際に TGS を要求する主体が gMSA などなら、その SID が評価されます。そのため、許可リストには、コンピューターの主体かサービスの主体かを確かめたうえで、実際に TGS を要求する主体を入れます。

SQL に別のサービス アカウントで接続すると成功する場合、それは利用者の委任が直った証拠ではありません。後段の認可のモデルを変えただけの可能性があります。利用者ごとの監査や許可が要件なら、後段でも利用者がどの SID として認証されたかを確認します。

<a id="ch31-delegation-6198525" name="ch31-delegation-6198525"></a>

#### 2.12.6 特権ユーザーの保護による制約

Protected Users、委任不可のフラグ、認証ポリシー、認証ポリシー サイロ、Credential Guard は、特権ユーザーの資格情報を、どこで、どの方式で使えるかを制限します。Protected Users のメンバーは、非制約委任でも制約付き委任でも委任されません[[33]](#ch31-ref-33)。アカウントのプロパティにある「アカウントは重要なので委任できない」にチェックが付いていなくても委任されないため、二段目の失敗を調べるときは、このフラグとグループ所属の両方を確かめます（Protected Users メンバーの TGT 有効期間が既定で 240分になることについては[2.6.1節](#ch31-ticket-structure-and-lifetime-2ae3b61)を参照）。

これらの保護によって委任が失敗しても、保護のバグだと結論してはなりません。ユーザーが本当にその経路にログオンする必要があるか、前段のサービスが利用者の TGT を必要としているか、別の方式に移せるかを検討します。管理アカウントを一般の業務アプリケーションに入れる運用そのものを見直します。

Windows Server 2025 では、ドメインに参加していて DC ではなく、ハードウェアとライセンスの要件を満たすサーバーで、Credential Guard が既定で有効になります[[9]](#ch31-ref-9)。DC では既定で有効にならず、Microsoft は DC で有効にすることを勧めていません。また、Credential Guard は DC の AD データベースを保護する仕組みではありません[[9]](#ch31-ref-9)。Credential Guard が守るのはホスト側の資格情報であり、KDC が行うチケットの発行と署名の検証は保護の対象外です。

特権アカウントを Protected Users に追加する場合も、対応する OS、DC、鍵、アプリケーションを試験します。サービス アカウントに同じ制約を適用するかは、アカウントごとに判断します。また、セキュリティ グループ（Protected Users を含む）に追加しても、既存のトークンとチケットはすぐには消えません。

実機で確かめる：[4.5.2 Protected Users のメンバーの TGT 有効期間（既定で 4時間）](#ch31-observe-protected-users-lifetime)

さらに詳しく：[3.6 委任の詳細仕様（標準 Proxy／Forwarding・S4U・RBCD）](#ch31-delegation)

<a id="ch31-encryption-basics" name="ch31-encryption-basics"></a>

### 2.13 暗号化の種類の選択と 2026年の RC4 の既定

[2.1.7節](#ch31-kerberos-roles-keys)で見たとおり、チケットの暗号化の種類とセッション鍵の暗号化の種類は別々に決まります。サービスチケットの暗号化の種類は DC の暗号ポリシーと対象サービス アカウントの属性・鍵から決まり、セッション鍵の暗号化の種類は、その範囲とクライアントが申告する暗号化の種類の共通部分から決まります。既定の扱いは Windows Server 2025 と 2026年の更新（KB5073381）で変わりました。

<a id="ch31-encryption-selection-2ca1bbf" name="ch31-encryption-selection-2ca1bbf"></a>

#### 2.13.1 暗号化の種類を決める 3つの条件

暗号の選択には 3つの条件が関わります。クライアントが対応を申告する暗号化の種類、DC が許可する暗号ポリシー、対象のアカウントとサービスの能力（属性に記された暗号、アカウントにある鍵、サービスの実装）です。このうち、サービスチケットの暗号化部分を保護する暗号化の種類（`Ticket Encryption Type`）は、クライアントがサービスチケットを復号しないため、既定の動作ではクライアントの申告を使いません。DC の許可ポリシーと対象サービス アカウントの属性（未設定なら `DefaultDomainSupportedEncTypes`）・鍵（`Available Keys`）から、KDC が選びます。一方、セッション鍵の暗号化の種類（`Session Encryption Type`）は、クライアントの申告（`Advertized Etypes`）と DC の許可ポリシー、対象サービス アカウントが対応する暗号化の種類（`0x20` `AES-SK` を含む）の共通部分から選ばれます。3つ目の条件は、属性に AES が記されていること、アカウントに AES の鍵があること、サービスがその鍵で復号できることの 3つに分かれ、それぞれを別々に確かめる必要があります[[3]](#ch31-ref-3)[[4]](#ch31-ref-4)。

アカウントに AES の鍵がないのに、`msDS-SupportedEncryptionTypes` 属性だけを AES に変えると、KDC がその暗号でチケットを作れず、発行を拒否する場合があります。逆に、AD には AES の鍵があっても、非 Windows のサービスの keytab に古い RC4 の鍵しかなければ、KDC は AES のチケットを発行し、サービス側で復号に失敗します。同じ「AES に対応していない」でも、失敗する段階が違います。KB5073381 の記事は、2026年4月の変更の後に最もよく起きる失敗として、次の場合を挙げています。サービスの keytab には RC4 の鍵しかなく、アカウントには AES の鍵があり、属性は未設定の場合です。この失敗は、KDC ではなくサービスで起きます[[3]](#ch31-ref-3)。

チケットの暗号化部分の保護にはサービスの長期鍵が必要ですが、セッション鍵は KDC がその都度新しく作ります。したがって、セッション鍵の暗号の能力は、クライアントとサービスの通信の能力に関係し、チケットの暗号化部分の鍵があるかどうかとは別です。TGS_REQ でクライアントが示す暗号化の種類の一覧は、主にセッション鍵の暗号化の種類を選ぶときに使われます（[3.3.1節](#ch31-as-tgs-ap-exchanges-5ef9601)の表の `etype`）。

現行のイベント 4768／4769 は、この違いを見分けられるように、`MSDS-SupportedEncryptionTypes`、`Available Keys`、`Advertized Etypes`、`Ticket Encryption Type`、`Session Encryption Type` を別の項目として記録します。認証が RC4 か AES かは、1つの数値ではなく、これらの項目を合わせて判断します。暗号化の種類を決める3つの条件とイベント項目の対応を[図31-33](#figure-31-kerberos-33)に示します。

<a id="figure-31-kerberos-33" name="figure-31-kerberos-33"></a>

![図31-33 暗号化の種類を決める3つの条件と、イベントの項目](../images/31-kerberos-33.png)

**図31-33**　暗号化の種類を決める3つの条件と、イベントの項目

[図31-33](#figure-31-kerberos-33)が表すとおり、イベント `4769` には 3つの条件に対応する項目が記録されます。クライアントの要求は `Advertized Etypes`（クライアントが対応を申告する暗号化の種類）に、対象アカウントの能力は `MSDS-SupportedEncryptionTypes`（属性が未設定または 0 なら `DefaultDomainSupportedEncTypes` で補った値）と `Available Keys` に対応します。DC 自身が使ってよい暗号は、DC に適用した「ネットワーク セキュリティ: Kerberos で許可する暗号化の種類を構成する」のポリシーで決まります。サービスチケットの暗号化部分を保護した暗号化の種類は `Ticket Encryption Type` に、内部のセッション鍵に使う暗号化の種類は `Session Encryption Type` に記録されます。選び方は上の段落のとおりです。非 Windows のサービスがチケットを復号できるかどうかは、これらの項目のほかに、サービス側の keytab にある鍵の種類と世代（kvno）でも決まります（[3.4.2節](#ch31-encryption-selection-2e91e90)のケース C）。

実機で確かめる：[4.11.1 チケットの暗号化の種類とセッション鍵の暗号化の種類が分かれる様子を klist とイベント 4769 で確かめる](#ch31-screen-verify-26-02-a-section)、[4.11.2 サポート外の暗号化の種類（DES のみ）指定による KDC の発行拒否を確認する](#ch31-screen-verify-26-44-a-section)

<a id="ch31-encryption-selection-3339898" name="ch31-encryption-selection-3339898"></a>

#### 2.13.2 Windows Server 2025 の TGT と削除された機能

Windows Server 2025 の KDC は、RC4 で暗号化した TGT を発行しません[[12]](#ch31-ref-12)[[15]](#ch31-ref-15)。このため、RC4 しか使えない古い機器は、Windows Server 2025 の DC から TGT を得られず Kerberos で認証できません。一方、その機器が提供するサービスへ、ほかのクライアントが RC4 のサービスチケットで認証することは、サービス アカウントの属性で許していればできます[[15]](#ch31-ref-15)。Microsoft の資料がこの変更として述べているのは TGT の暗号だけであり、サービスチケットの暗号とセッション鍵の暗号は、サービスの属性と KB5073381 の既定（[2.13.3節](#ch31-encryption-selection-90262f2)）で決まります。

Windows Server 2025 では DES と NTLMv1 が削除されており、設定を変えても、アカウントに DES のフラグを設定しても使えません。これに対して、既定で無効の機能は設定で有効にでき、非推奨の機能（NTLMv2 など）はいまも動作します[[13]](#ch31-ref-13)。

TGT が AES になっても、RC4 のサービスチケットは残ることがあります。TGT が AES のユーザーでも、対象のサービスの属性、鍵、設定によっては、RC4 のサービスチケットが使われるからです。そのため、RC4 のサービスチケットは TGT とは別に洗い出し、非 Windows の keytab、古いサービスの主体、明示されたポリシー、更新の状態を調べます。

Windows Server 2025 は、`HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters` に直接書いた `SupportedEncryptionTypes` レジストリ値も読まなくなりました[[2]](#ch31-ref-2)。同じ設定は、グループポリシー「ネットワーク セキュリティ: Kerberos で許可する暗号化の種類を構成する」で行います[[2]](#ch31-ref-2)。名前は似ていますが、次の 3つは役割が異なります。

| 設定 | 決めるもの |
| --- | --- |
| AD の `msDS-SupportedEncryptionTypes` 属性 | アカウントごとの能力 |
| KDC の `DefaultDomainSupportedEncTypes` | 属性が未設定のアカウントに使う既定 |
| グループポリシー | そのコンピューターが使ってよい暗号化の種類 |

実機で確かめる：[4.3.2 TGT とサービスチケットを `klist` で比較する](#ch31-screen-verify-26-03-section)、[4.11.2 サポート外の暗号化の種類（DES のみ）指定による KDC の発行拒否を確認する](#ch31-screen-verify-26-44-a-section)

<a id="ch31-encryption-selection-90262f2" name="ch31-encryption-selection-90262f2"></a>
<a id="ch31-encryption-selection-3b589ca" name="ch31-encryption-selection-3b589ca"></a>

#### 2.13.3 KB5073381 による変更の対象と段階

属性が未設定（または 0）のサービスに対する KDC の既定は、2回変わりました。まず 2022年11月8日以降の更新（CVE-2022-37966、KB5021131）で既定が `0x27` になり、チケットの暗号化の種類は RC4 のまま、セッション鍵が AES になりました[[56]](#ch31-ref-56)。続いて 2026年の更新（CVE-2026-20833、KB5073381）により、未設定のサービスに対する既定が段階的に **AES-SHA1 のみの `0x18`** へ引き上げられました[[3]](#ch31-ref-3)。

TGT の RC4 廃止は Windows Server 2025 の DC だけの動作ですが、KB5073381 によるサービスチケット既定の変更は、Windows Server 2016〜2025 を含む更新適用済みのすべての DC に共通します[[3]](#ch31-ref-3)。なお、KB5073381 の記事は、ほかの Windows の DC や 非 Windows の KDC との信頼と紹介の流れには影響しないとしています[[3]](#ch31-ref-3)。[図31-34](#figure-31-kerberos-27)に、2026年の3つの段階を時系列で示します。

<a id="figure-31-kerberos-27" name="figure-31-kerberos-27"></a>

![図31-34 KB5073381による既定の変更の段階](../images/31-kerberos-27.png)

**図31-34**　KB5073381による既定の変更の段階

[図31-34](#figure-31-kerberos-27)のとおり、KB5073381 による変更は 2026年に 3段階で進みました。まず 1月13日の監査の段階で Kdcsvc のイベント 201〜209（要求ごとの 201〜204・206〜209 と、KDC サービスの開始時の 205）が導入され、4月14日の強制の段階で属性未設定のサービスに対する既定が AES-SHA1 のみの `0x18` へ切り替わりました。さらに 7月に一時的なレジストリ値 `RC4DefaultDisablementPhase`（KB では subkey とも表記）のサポートが撤去されています。3つの段階は、すべて完了しています。

<a id="ch31-encryption-selection-3731c84" name="ch31-encryption-selection-3731c84"></a>

#### 2.13.4 未設定の属性と明示した設定

サービス アカウントの `msDS-SupportedEncryptionTypes` が未設定または `0` の場合、KDC は既定値（`DefaultDomainSupportedEncTypes`、未明示なら `0x18`）をそのアカウントの能力として仮定します[[3]](#ch31-ref-3)[[56]](#ch31-ref-56)。一方、SPN を持たない一般の利用者アカウントには `msDS-SupportedEncryptionTypes` を設定する必要はありません。そのアカウント宛てのサービスチケットは発行されず、利用者が要求するチケットの暗号は要求先のサービスと端末の設定で決まるからです[[15]](#ch31-ref-15)。

KB5073381 の強制と一時的なレジストリ値の撤去の後も、明示した設定によって RC4 は使えます。個別のサービス アカウントに `0x24` のような例外として明示した値や、DC に明示した `DefaultDomainSupportedEncTypes` は、引き続き有効です（DC の既定が AES-SHA1 以外を含むと、KDC の起動のたびにイベント 205 の警告が出ます。この場合、要求ごとの 201〜204 は記録されません[[3]](#ch31-ref-3)）。明示した例外にも弱い暗号のリスクは残るため、例外ごとに対象、期限、更新の計画を管理します。

イベント 4768／4769 の `MSDS-SupportedEncryptionTypes` は AD の生の属性値ではなく KDC が処理した値であり、AD の属性値と一致しないことがあります。Windows Server 2022 以前の DC は設定に関係なく DES と RC4 を加えて表示しますが、Windows Server 2025 の DC はこれを加えません[[15]](#ch31-ref-15)。ただし、属性に明示した RC4 のビットは Windows Server 2025 でも表示されます（[4.11.1節](#ch31-screen-verify-26-02-a-section)の `0x24 (RC4, AES-SK)`）。AD 上の属性値は `Get-ADObject` などで読み取り、実際に発行された暗号はイベント 4769 の `Ticket Encryption Type` と `Session Encryption Type` で確かめます。

ローカル ホストの Kerberos の暗号ポリシー、サービスの主体の属性、DC の KDC の既定は、3つの別々の設定です。ただし、コンピューターのアカウントはグループポリシーを適用して再起動すると自分の `msDS-SupportedEncryptionTypes` を自動で書き換えます[[15]](#ch31-ref-15)。一方、ユーザーのアカウントで動かすサービスや gMSA の属性と DC の既定は、ほかの設定を変えても連動して更新されません。サービスの能力に合わせて変更する前に、対象と影響、鍵の更新、非 Windows の配置を記録します。

実機で確かめる：[4.14.3 キャッシュ・トークン・AD 属性の確認](#ch31-kerberos-diagnosis-df581bf)、[4.11.1 チケットの暗号化の種類とセッション鍵の暗号化の種類が分かれる様子を klist とイベント 4769 で確かめる](#ch31-screen-verify-26-02-a-section)、[4.8.2 SPN を登録していない名前と、1件登録した名前でチケットを比べる](#ch31-screen-verify-26-35-section)

<a id="ch31-encryption-selection-b3fea57" name="ch31-encryption-selection-b3fea57"></a>

#### 2.13.5 RC4 への依存を安全に減らす手順

最初に、対象のアカウントの SPN、使用するホスト、サービスの製品、鍵の更新方式、許可する暗号、利用できる鍵、実際のチケットの暗号を洗い出します。人のパスワードを使うサービス、gMSA、コンピューターの主体、keytab を使うサービスでは、鍵の更新と配置の手順が異なります。

次に、KDC が AES のチケットを発行できる条件と、サービスが AES のチケットを受信して復号できる条件を、別々に試験します。前者が成功して後者が失敗する場合があり、KDC のイベントだけを見て完了とすると、サービス側の失敗を見逃します。サービスのログ、AP のエラー、鍵の世代、SPN の所有者を確認します。

通常の利用に加えて、バックアップ、月次のバッチ、フェイルオーバー、停止しているホスト、別のサイト、別のドメイン、委任の二段目まで含めて試験します。監査のない短い期間に成功した認証だけを見ても、まだ使われていないワークロードの互換性は保証できません。

属性の一括変更、パスワードのリセット、keytab の作成、サービスの再起動は、影響のある管理操作です。計画には、必要な権限、対象のサービス、停止の可能性、変更前に発行されたチケットの扱い、変更がすべての DC に複製されるまでの時間、元に戻す方法、弱い例外を撤去する期限を書きます。RC4 を使う相手は 4768／4769 の暗号の欄と Kdcsvc のイベントから特定できます（[第76章 3.4節](76-cloud-identity-migration.md#ch76-rc4-detection)）。

さらに詳しく：[3.4 暗号化の種類の番号と KB5073381 の段階](#ch31-encryption-selection)

<a id="ch31-observations" name="ch31-observations"></a>

### 2.14 状態の確認に使う値とコマンド

運用で認証に失敗したときは、AS・TGS・AP の3つの交換に加えて PAC の検証とリソースのアクセス制御リスト（ACL）による判定の計5つの段階のどこで止まったかを切り分けます（[2.1.4節](#ch31-kerberos-roles-5cb7acb)）。調査で確認する主な値とコマンドは次のとおりです。

| 確認する値・記録 | 何が分かるか | 確認する場所・コマンド | 説明と実機の節 |
| --- | --- | --- | --- |
| サービスチケットの一覧 | 接続先の SPN のチケットを得たか（既定の IP 接続や SPN 不足では増えない） | クライアント（`klist`） | [2.2.3節](#ch31-windows-authentication-stack-358b94f)、[4.2.1節](#ch31-screen-verify-26-28-section) |
| イベント `4624` の `Authentication Package` | サーバーへの接続が Kerberos と NTLM のどちらで認証されたか | 接続先サーバー（Security ログ） | [1.1節](#ch31-overview-d4df930)、[4.2.2節](#ch31-screen-verify-26-29-a-section) |
| `LogonId` ごとのチケット数 | ログオン セッションごとに別々のチケット キャッシュがあること | クライアント（`klist sessions`・`klist -li`） | [2.2.4節](#ch31-windows-authentication-stack-12528c6)、[4.3.1節](#ch31-screen-verify-26-32-section) |
| SMB2 Session Setup 内の AP_REQ／AP_REP | サービスへのチケット提示と相互認証の応答 | パケット（`pktmon`・`tshark`） | [2.5.5節](#ch31-as-tgs-ap-exchanges-0b4d035)、[4.4.3節](#ch31-as-tgs-ap-exchanges-607373e) |
| TGT の `Start Time` とトークンのグループ | グループ所属の変更が TGT を取り直した後に反映されること | クライアント（`klist`・`whoami /groups`） | [2.7.2節](#ch31-pac-and-authorization-a006290)、[4.6.2節](#ch31-screen-verify-26-34-section) |
| チケットの暗号化の種類とセッション鍵の暗号化の種類 | チケットの暗号化部分とセッション鍵に別の暗号化の種類が使われ得ること | クライアント（`klist`）・DC（イベント `4769`） | [2.1.7節](#ch31-kerberos-roles-keys)、[3.1.2節](#ch31-keys-and-kvno-ada2d13)、[4.11.1節](#ch31-screen-verify-26-02-a-section) |
| `ServicePrincipalNames` と `msDS-KeyVersionNumber` | AD に登録されたサービス名とアカウントの鍵の世代（kvno） | DC（`Get-ADUser`・`setspn`） | [2.9.1節](#ch31-names-transport-and-time-35fe3df)、[3.1.8節](#ch31-keys-and-kvno-3567446)、[4.14.3節](#ch31-kerberos-diagnosis-df581bf) |
| Security イベント `4768`・`4769`・`4771` | KDC が処理した TGT・サービスチケット要求と事前認証失敗の記録 | DC（Security ログ） | [2.1.4節](#ch31-kerberos-roles-5cb7acb)、[2.1.5節](#ch31-observe-kerberos-4769-audit-policy)、[4.14.4節](#ch31-kerberos-diagnosis-033629d) |

<a id="ch31-kerberos-diagnosis-0db8bf5" name="ch31-kerberos-diagnosis-0db8bf5"></a>

Kerberos の認証の記録は、クライアント、KDC、サービス、リソースの 4つの地点に分かれて残ります。1つの地点の記録だけでは認証の全体を復元できないため、複数の地点の記録を突き合わせます。4つの地点と、それぞれに残る記録の対応を[図31-35](#figure-31-kerberos-30)に示します。

<a id="figure-31-kerberos-30" name="figure-31-kerberos-30"></a>

![図31-35 認証を記録する4つの地点](../images/31-kerberos-30.png)

**図31-35**　認証を記録する4つの地点

[図31-35](#figure-31-kerberos-30)のとおり、KDC（DC）では Security ログの `4768`・`4769`・`4771` と System ログの `201`〜`209` が記録され、クライアント側では `klist` で要求した SPN とキャッシュ済みのチケットを確認できます。サービスのコンピューターには `4624` などのログオン イベントが残り、リソース側の監査には許可または拒否された操作が記録されます。

時間範囲を絞った `Get-WinEvent` は、設定を変えずに状況を読み取る診断に向いています。ただし、イベントの本文（`Message`）の文面は OS の表示言語やイベントのバージョンで変わるため、本文を文字列で検索して数えると、結果がずれることがあります。本格的な集計では、`EventData` の構造化フィールド（[4.11.1節](#ch31-screen-verify-26-02-a-section)の例）と `ProviderName`・`Id` で分類します。特に System ログの `201`〜`209` を `Id` だけで数えると、他プロバイダーの同番号イベントが混ざって誤った集計になります。

さらに詳しく：[3.2 チケットと認証子の内部構造とフラグ](#ch31-ticket-structure-and-lifetime)、[4.14 障害の切り分け：エラーコード・属性・イベントから失敗した段階を特定する](#ch31-kerberos-diagnosis)

<a id="ch31-details" name="ch31-details"></a>

## 3. 詳細：Kerberos 認証を支える内部仕様とパラメータ

Kerberos の鍵には世代があり、チケットと認証子は決まった構造とフラグを持ち、暗号化の種類は番号で識別されます。PAC の署名と検証は更新によって強制され、委任と拡張認証には、それぞれ個別の仕様があります。

<a id="ch31-keys-and-kvno" name="ch31-keys-and-kvno"></a>

### 3.1 鍵の種類・世代（kvno）と krbtgt の管理

前提：[2.1 KDC、クライアント、サービスと鍵](#ch31-kerberos-roles)、[2.3 AS 交換と事前認証](#ch31-as-tgs-ap-exchanges)

長期鍵は、アカウントの秘密から暗号化の種類ごとに導出され、秘密を変えるたびに鍵の世代（kvno）が進みます。`krbtgt` の鍵と信頼の鍵は、通常のアカウントとは別の計画で更新します。

<a id="ch31-keys-and-kvno-a117841" name="ch31-keys-and-kvno-a117841"></a>

#### 3.1.1 長期鍵

パスワード型のユーザー鍵はパスワードから暗号化の種類に応じて導出されます。KDC はその主体に対応する鍵を持ち、クライアントは入力した資格情報から同じ種類の鍵を利用できます。コンピューターやサービス アカウントも、そのアカウントの秘密に基づく鍵を使います。

暗号化の種類によって、鍵の導出、salt、鍵長、チェックサムが異なります。RC4-HMAC の鍵は NTLM の NT ハッシュと同じ値を使いますが[[28]](#ch31-ref-28)、AES の鍵はパスワードと salt から別に導出されるため、NTLM のハッシュと AES の鍵を「同じパスワードのハッシュ 1個」とまとめることはできません。NT ハッシュと AES の鍵は別の属性に保存されます[[28]](#ch31-ref-28)（それぞれの属性と中身は[第30章](30-passwords-secrets.md#ch30-ad-storage)で扱います）。

AES の鍵はパスワードを設定したときに作られます。そのため、AES に対応する前に作られ、その後パスワードを変えていないアカウントには、AES の鍵がありません。このようなアカウントでは、暗号化の種類の属性（`msDS-SupportedEncryptionTypes`）に AES を足しても、次にパスワードを変えるまで AES の鍵はできません[[15]](#ch31-ref-15)。このようなアカウントでは、暗号化の種類の属性だけでなく、アカウントに実際にある鍵（イベント 4768、4769 の `Available Keys`[[15]](#ch31-ref-15)）を確認します。非 Windows のサービスでは、keytab（サービスの鍵を保存したファイル）の中身も確認します。

<a id="ch31-keys-and-kvno-ada2d13" name="ch31-keys-and-kvno-ada2d13"></a>

#### 3.1.2 セッション鍵と暗号化の種類の分離

チケットの暗号化部分の暗号化の種類と、中に入るセッション鍵の暗号化の種類は別々に決まります（[2.1.7節](#ch31-kerberos-roles-keys)）。この違いは、RC4 の使用を調べるときに特に重要です。チケットの暗号化の種類は、サービス アカウントが受け入れる暗号化の種類で決まります。セッション鍵の暗号化の種類は、それとは別に選ばれます。たとえば `msDS-SupportedEncryptionTypes` に 0x20（AES256-CTS-HMAC-SHA1-96-SK）のビットがあると、KDC は RC4 のセッション鍵の代わりに AES の鍵を使います[[4]](#ch31-ref-4)。そのため、サービスチケットの暗号化の種類が RC4 でも、セッション鍵が AES という場合があります。また、TGT の暗号化の種類が AES でも、すべてのサービスチケットの暗号化の種類が AES とは限りません。イベントの Ticket Encryption Type と Session Encryption Type を同じ欄とみなして Session Encryption Type だけを見ると、RC4 のチケットを見落とします。[[3]](#ch31-ref-3)[[4]](#ch31-ref-4)

実機で確かめる：[4.11.1 チケットの暗号化の種類とセッション鍵の暗号化の種類が分かれる様子を klist とイベント 4769 で確かめる](#ch31-screen-verify-26-02-a-section)

<a id="ch31-keys-and-kvno-9ffc8a2" name="ch31-keys-and-kvno-9ffc8a2"></a>

#### 3.1.3 サブキー

認証子や AP 応答には、そのアプリケーションの通信だけに使う鍵（サブキー）を入れられます。サブキーはクライアントまたはサーバーが選んだ鍵で、セッション鍵で暗号化して相手に渡します。どちらも省略したときは、チケットのセッション鍵をそのまま使います[[50]](#ch31-ref-50)。

サブキーがあるかどうか、どちらが生成するか、GSSAPI／SSPI のメッセージ保護でどう使うかは、公開仕様とアプリケーションの取り決めによります。

[3.1.1節](#ch31-keys-and-kvno-a117841)からここまでの鍵は、チケットを守る長期鍵、認証子を守るセッション鍵、アプリケーションの通信を守るサブキー（またはセッション鍵）の 3つの層に分かれます。長期鍵の不一致は AS 交換の事前認証失敗や AP 交換でのチケット復号失敗（エラー 41）、セッション鍵の不一致は認証子の検証失敗、サブキーの不一致は認証成立後のメッセージ署名・暗号化の失敗としてそれぞれ現れます。

<a id="ch31-keys-and-kvno-9307ae9" name="ch31-keys-and-kvno-9307ae9"></a>

#### 3.1.4 公開鍵

PKINIT（英語表記は Public Key Cryptography for Initial Authentication in Kerberos）では、公開鍵と対応する秘密鍵を AS 交換の事前認証と応答の鍵の保護にだけ使います。公開鍵で認証した後も、TGT とサービスチケット、短期の対称鍵を使う基本のモデルは続きます。すべての AP メッセージをユーザーの秘密鍵で毎回署名する方式に変わるわけではありません[[21]](#ch31-ref-21)[[23]](#ch31-ref-23)。証明書信頼と鍵信頼の違い、PIN の役割、証明書マッピングの規則は公開鍵の拡張認証仕様（[3.7節](#ch31-pkinit-fast-and-claims)）で定められています。

<a id="ch31-keys-and-kvno-f4e10ed" name="ch31-keys-and-kvno-f4e10ed"></a>

#### 3.1.5 krbtgt の鍵と信頼の鍵

通常のドメインの TGT は、ドメインの `krbtgt` に対応する鍵で保護されます。サービスチケットは、その SPN を持つサービス アカウントまたはコンピューター アカウントの鍵で保護されます。ドメイン間の紹介 TGT は、信頼オブジェクト（TDO）の共有パスワードから作るドメイン間の鍵で暗号化されます（信頼鍵の更新と仕組みは[第29章 2.3節](29-trusts.md#ch29-tdo-and-trust-keys)）。これらは同じ鍵ではありません。3種類のチケットと、それぞれを保護する長期鍵の対応を[図31-36](#figure-31-kerberos-31)に示します。

<a id="figure-31-kerberos-31" name="figure-31-kerberos-31"></a>

![図31-36 チケットの種類と、チケットを暗号化する鍵](../images/31-kerberos-31.png)

**図31-36**　チケットの種類と、チケットを暗号化する鍵

[図31-36](#figure-31-kerberos-31)のように、TGT・サービスチケット・ドメイン間の紹介 TGT は、それぞれ別のアカウントの長期鍵で保護されます。そのため、鍵を更新するときに確かめることも違います。krbtgt の鍵では DC 間の複製とチケットの有効期間を、サービスの鍵では利用ホストや keytab との整合を、信頼鍵では双方のドメインでの更新と紹介チケットへの影響を確かめます（[3.1.10節](#ch31-keys-and-kvno-4a2b4d4)）。なお、RODC が発行する TGT は、その RODC 専用の `krbtgt_<番号>` の鍵で保護されます（[2.10.4節](#ch31-names-transport-and-time-2487f67)）。

krbtgt の鍵が侵害されると、TGT の信頼そのものを悪用した偽装（[第62章](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection-47e5cfe)の Golden Ticket）が可能になります。サービス アカウントの鍵が侵害された場合も、そのサービス宛ての偽装（Silver Ticket）につながります。侵害されたアカウントのパスワードを変えても、新しい鍵がすべての DC に複製されるまでと、発行済みのチケットの有効期間が切れるまでは、古い鍵に基づく認証が残り得ます。事故対応では、鍵の世代、複製、有効期間、既存のセッションを併せて確認します。

<a id="ch31-observe-rodc-krbtgt-accounts" name="ch31-observe-rodc-krbtgt-accounts"></a>

#### 3.1.6 ドメインの `krbtgt` と RODC 専用の `krbtgt` アカウントの表示

ドメイン全体で共有される `krbtgt` アカウントとは別に、RODC を配置すると RODC ごとに独立した `krbtgt_<番号>` アカウントが作られます。ドメインコントローラーの PowerShell で `krbtgt*` を検索し、バックリンク属性 `msDS-KrbTgtLinkBl` がどの RODC を指しているかを確かめます。

```powershell
Get-ADUser -Filter "Name -like 'krbtgt*'" -Server dc01.ad.example.com `
    -Properties msDS-KrbTgtLinkBl |
    Select-Object Name, SamAccountName, Enabled, msDS-KrbTgtLinkBl |
    Format-Table -AutoSize
```

<a id="ch31-screen-verify-26-23" name="ch31-screen-verify-26-23"></a>

![画面31-5 krbtgt と RODC 専用 krbtgt のアカウント一覧と、msDS-KrbTgtLinkBl の対応](../images/captures/VERIFY-31-23.png)

**画面31-5**　krbtgt と RODC 専用 krbtgt のアカウント一覧と、msDS-KrbTgtLinkBl の対応

[画面31-5](#ch31-screen-verify-26-23)には、書き込み可能なドメインコントローラーが共有する `krbtgt`（`msDS-KrbTgtLinkBl` は空）と、RODC 専用の `krbtgt_29876` が並んでいます。`krbtgt_29876` の `msDS-KrbTgtLinkBl` は、RODC のコンピューター オブジェクト（画面の例では `CN=RODC01,...`）を指しています。どちらも通常のサインインには使わない KDC 用のアカウントなので、`Enabled` は仕様どおり `False` です。ドメインの `krbtgt` はドメインの作成時に自動で作られ、削除も名前の変更もできず、有効にすることもできません[[29]](#ch31-ref-29)。RODC が発行した TGT はこの独立した `krbtgt_<番号>` の鍵で保護されるため、万が一拠点の RODC が侵害されても、ドメイン全体の `krbtgt` 鍵は漏えいしません。`krbtgt` の 2世代の鍵保持と侵害回復時の 2回リセットの間隔は鍵更新計画（[3.1.10節](#ch31-keys-and-kvno-4a2b4d4)、[第66章](66-post-compromise-forest-recovery.md#ch66-credential-rotation-37eabb1)）に従います。

<a id="ch31-keys-and-kvno-d353b4c" name="ch31-keys-and-kvno-d353b4c"></a>

#### 3.1.7 EncryptedData と鍵の用途

Kerberos のメッセージの中で、チケットの暗号化部分や認証子は、EncryptedData という共通の形で運ばれます。中身は enctype、kvno（省略できる）、暗号化データの 3つです。外側に enctype があるため、受信側はどの暗号化の種類で検証するかを選べます。kvno は同じ主体に複数世代の鍵がある場合の選択に役立ちます。

Kerberos の暗号仕様は、同じ対称鍵を使う場合でも、AS 応答、TGS の認証子、AP の認証子、チェックサムなど、鍵を使う場所ごとに別の用途（key usage）を定め、用途ごとに区別して暗号化します。そのため、`AES(password, bytes)` のように鍵でデータを暗号化するだけの独自の処理では、相互運用できません。

暗号の完全性の検証に失敗する原因には、鍵の不一致、用途の不一致、データの破損、暗号化の種類や符号化の違いがあります。パケットの enctype が AES256 のとき、サービスが処理するには、同じ主体の正しい世代の鍵を、正しく導出して持っている必要があります。鍵長が同じでも、世代や導出が違えば処理できません。

鍵はアカウントごとにあるので、複数の SPN を同じアカウントに登録すると、それらの SPN は同じ鍵を共有します。人から見て別のアプリケーションの SPN でも、同じアカウントの鍵を使うなら、暗号上の信頼の範囲は共通です。そのため、SPN 単位の名前の設計と、アカウント単位の鍵の分離の両方を考えます。

<a id="ch31-keys-and-kvno-3567446" name="ch31-keys-and-kvno-3567446"></a>

#### 3.1.8 鍵バージョン番号と利用できる鍵

長期秘密が変わると、対応する鍵の世代が変わります。Kerberos の EncryptedData には、暗号化の種類と、省略できる鍵バージョン番号（kvno）があり、受信側がどの鍵を使うべきかを判断する材料になります。AD では、`msDS-KeyVersionNumber` を読むと、アカウントの現在の鍵の世代が分かります。

kvno が合っていても、暗号化の種類、salt、秘密そのもの、SPN を所有するアカウントのどれかが違えば、復号できません。反対に、バージョンが古いチケットでも、受信側がそのチケットに対応する旧世代の鍵を保持していれば、処理できる場合があります。どの世代までの鍵を受け入れるかは受信側によって違い、古い kvno のチケットがいつまでも処理できるわけではありません。

非 Windows のサービスは keytab などを使うので、アカウントのパスワードの更新と keytab の更新を同期させる必要があります。AD の属性にある kvno と、ファイルにある鍵の kvno、暗号化の種類、SPN を比べます。`ktpass` のようにアカウントのパスワードを設定しながら keytab を作る方法では、作るたびにアカウントの秘密と kvno が変わり、ほかのホストにある keytab が古くなります。そのため、復号に失敗しても keytab をすぐには作り直さず、同じアカウントの keytab を使うほかのホストへの影響を確かめてから作り直します。

DC 間の複製の遅延によって、ある DC だけが新しい鍵でチケットを発行し、サービスは古い鍵しか持たない状況が生じ得ます。調べるときは、チケットを発行した DC、発行した時刻、アカウントの秘密を更新した時刻、サービスがチケットを再取得した時刻または再起動した時刻、keytab を更新した時刻を、時系列で突き合わせます。

実機で確かめる：[4.12.1 パスワードのリセットによる kvno の変化を確認する](#ch31-screen-verify-26-41-section)、[4.14.3 キャッシュ・トークン・AD 属性の確認](#ch31-kerberos-diagnosis-df581bf)

<a id="ch31-keys-and-kvno-a6dfed4" name="ch31-keys-and-kvno-a6dfed4"></a>

#### 3.1.9 鍵の更新がサービスに届いていない例

たとえば、非 Windows のサービスがユーザー アカウントの keytab を使っていて、管理者が AD でそのアカウントのパスワードを変えたのに、サービスのホストの keytab を更新していない場合を考えます。KDC は新しい世代の鍵でサービスチケットを発行しますが、サービスは古い世代の鍵しか持っていません。

パスワードの変更より前に発行されてキャッシュに残っているチケットは古い鍵で処理できるので、新しくチケットを取得した利用者だけが失敗します。全員が同時に失敗するわけではないため、特定の利用者の権限の問題と取り違えやすくなります。チケットの発行時刻と kvno、サービス側の鍵の世代を突き合わせて確認します。

サービスを再起動して古い keytab を読み直しても、keytab に新しい鍵がない状態は変わりません。パスワードをもう一度変更すると、世代がさらに進み、影響範囲が広がります。まず、アカウントや keytab を変更せずに原因を確かめます。そのうえで、変更の手続きに従って鍵を作り直して配置し、SPN、salt、暗号化の種類をそろえます。

gMSA（グループ管理サービス アカウント。[第35章 2.3節](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)）は、秘密が自動で管理されるので、手動の keytab とは更新のモデルが違います。それでも、秘密を取得できるホストの認可、DC への到達性、アプリケーションの対応という条件は残ります。サービス アカウントの型が違えば直し方も違うので、どの型にも「パスワードをリセットして再起動する」という同じ処方を当てはめることはできません。

実機で確かめる：[4.12.1 パスワードのリセットによる kvno の変化を確認する](#ch31-screen-verify-26-41-section)、[4.14.2 復号の失敗（エラー 41）の切り分け](#ch31-kerberos-diagnosis-9a48d15)

<a id="ch31-keys-and-kvno-4a2b4d4" name="ch31-keys-and-kvno-4a2b4d4"></a>

#### 3.1.10 鍵の更新の計画

鍵を更新する方法は、主体によって次のように違います。

- 利用者：本人によるパスワードの変更と、管理者によるリセット
- コンピューター：アカウントのパスワードの更新
- gMSA：管理されたパスワードの更新
- dMSA（委任された管理サービス アカウント。[第35章 2.5節](35-managed-service-accounts.md#ch35-dmsa-host-identity)）：dMSA に対応した管理機構
- krbtgt：専用の計画に沿ったリセット
- 信頼鍵：信頼の管理

そのため、すべての主体の鍵を、1つのパスワード更新コマンドで更新することはできません。

`krbtgt` の更新では、旧世代の TGT、複製、DC、RODC に関連する鍵、既存のサービスへの影響を評価します。`krbtgt` は現在と 1つ前の 2世代の鍵を保持するため、1回のリセットだけでは旧鍵で作られた TGT が引き続き受け入れられます。侵害から回復するために旧鍵を完全に無効にするときは、すべての DC への複製の収束と、チケットの最大有効期間（既定 10時間）の経過を待ってから、2回目のリセットをします。間を置かずに 2回続けてリセットすることは避けます。リセットの後は、System ログにイベント ソース `Key-Distribution-Center` のイベント ID 9 が記録されたことを確かめます[[29]](#ch31-ref-29)。手順は[第30章 3.5.3節](30-passwords-secrets.md#ch30-nonhuman-krbtgt)と[第66章](66-post-compromise-forest-recovery.md#ch66-credential-rotation-37eabb1)で扱います。リセット回数ごとの保持鍵と既存 TGT への影響は次のとおりです。

| リセット回数 | `krbtgt` が保持する鍵（現在 / 1つ前） | 既存の TGT への影響 |
| --- | --- | --- |
| リセット前 | N / N-1 | 世代 N・N-1 の TGT が有効 |
| 1回目のリセット後 | N+1 / N | 世代 N の既存 TGT は引き続き有効（1回目のリセットでは、既存の TGT による認証は途切れない） |
| 2回目のリセット後（複製の収束と 10時間以上の待機の後） | N+2 / N+1 | 世代 N 以前の旧 TGT はすべて無効化される |

サービスの鍵を更新するときは、すべての利用ホスト、SPN、keytab、キャッシュ、サービスのチケット再取得と再起動、ユーザーの既存のチケット、委任先を確認します。サービスが複数のアプリケーションに共用されていると、変更の影響が広がります。主体を業務単位に分離する設計にしておくと、復旧が容易になります。

信頼鍵の更新では、両側の更新、方向、紹介チケット、DC の複製が関係します。最終的なサービスの鍵が正しいのに、ドメイン間の紹介だけが失敗する場合は、信頼鍵の不一致を調べます。サービス アカウントをリセットしても、信頼鍵の障害は直りません。

<a id="ch31-ticket-structure-and-lifetime" name="ch31-ticket-structure-and-lifetime"></a>

### 3.2 チケットと認証子の内部構造とフラグ

前提：[2.3 AS 交換と事前認証](#ch31-as-tgs-ap-exchanges)、[2.5 AP 交換と相互認証、通信の保護](#ch31-ap-exchange)、[2.6 チケットの有効期間と失効](#ch31-ticket-lifetime-basics)

チケットは、KDC が発行し、クライアントが保持して、宛先に提示するデータです。チケットの暗号化部分には、フラグと有効期間という使用の条件が入ります。チケットと鍵が盗まれたときの影響の範囲は、盗まれたものの種類によって変わります（[3.2.7節](#ch31-ticket-structure-and-lifetime-c505bb9)）。

<a id="ch31-ticket-structure-and-lifetime-d598d2a" name="ch31-ticket-structure-and-lifetime-d598d2a"></a>

#### 3.2.1 外側の部分と暗号化部分

Kerberos の Ticket には、バージョン、サービス realm、サービス名、暗号化部分のデータがあります。チケットの外側にあるバージョン、realm、サービス名は暗号化されていません。一方、暗号化部分に入る主体情報・セッション鍵・時刻・認可情報は、通常、チケット宛先の鍵で保護されます[[50]](#ch31-ref-50)[[5]](#ch31-ref-5)。

クライアントはチケットの暗号化部分を読めません。ただし、AS／TGS 応答のうち自分宛ての暗号化部分を復号して、セッション鍵や有効期間を得るので、チケットを管理するための情報は持てます。

チケットの中で暗号化されない外側の部分と、宛先の鍵で保護される暗号化部分の区別を[図31-37](#figure-31-kerberos-07)に示します。

<a id="figure-31-kerberos-07" name="figure-31-kerberos-07"></a>

![図31-37 Kerberos チケットの外側と暗号化部分](../images/31-kerberos-07.png)

**図31-37**　Kerberos チケットの外側と暗号化部分

[図31-37](#figure-31-kerberos-07)の構造では、チケットの外側には暗号化されないバージョン・サービス名・realm が入っており、クライアントはこれらを見てキャッシュ内のチケットを管理できます。一方、宛先の鍵で保護された暗号化部分にはクライアント名・セッション鍵・フラグ・時刻・認可情報が含まれ、クライアント自身は通常この中身を読めません。KDC からの応答には、クライアントの鍵で復号できる別の暗号化部分が添えられています。クライアントはこの部分からセッション鍵を受け取るので、チケットの暗号化部分を復号しなくてもセッション鍵を使えます。

<a id="ch31-ticket-structure-and-lifetime-134cf9c" name="ch31-ticket-structure-and-lifetime-134cf9c"></a>

#### 3.2.2 暗号化部分のフィールド

チケットの暗号化部分に入る主な要素を、次の表に示します[[50]](#ch31-ref-50)。

| 要素 | 意味 |
|---|---|
| フラグ | forwardable、renewable、initial などの使用条件と由来 |
| 鍵 | クライアントとチケット宛先が使うセッション鍵 |
| crealm／cname | クライアントの realm と principal 名 |
| transited | ドメイン間の認証で通過した realm の一覧 |
| authtime | 初期認証の時刻 |
| starttime | 有効開始時刻。省略したときは authtime を開始時刻とみなす |
| endtime | このチケットの有効期限 |
| renew-till | 更新可能な最終期限 |
| caddr | クライアントのアドレスの制約（省略できる） |
| authorization-data | PAC などの認可データ |

TGS で発行したサービスチケットの `authtime` は TGT から写されるので、サービスチケットを発行した時刻ではなく、最初に AS で認証した時刻を表します。アプリケーションはこれを見て、初期認証からの経過時間を判断できます。`endtime` と `renew-till` は別の値です。`endtime` を過ぎたチケットは使えず、更新も `endtime` の前に要求する必要があります[[50]](#ch31-ref-50)。

`caddr` は省略でき、アドレスの制約がないチケットも使われます。チケットの宛先は SPN で識別し、チケットを使う側が鍵を持っていることは認証子で、再送でないことは再送検出で確かめます。IP アドレスの制約は、これらとは別に付ける、省略できる追加の条件です。そのため、NAT、複数の NIC、VPN、移動する端末のように IP アドレスが変わる環境でも、アドレスの制約がないチケットは使えます。

Windows の既定では、チケットにアドレスの制約を付けず、検査もしません。関係するレジストリ値は次のとおりです[[34]](#ch31-ref-34)。

| 値 | 場所 | 既定 | 意味 |
|---|---|---|---|
| `ClientIpAddresses` | クライアント（`HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters`） | `0` | AS 要求にクライアントの IP アドレスを入れ、すべてのチケットの `caddr` にアドレスを入れさせるか。DHCP と NAT の問題があるため既定は `0` |
| `KdcUseClientAddresses` | KDC（`HKLM\SYSTEM\CurrentControlSet\Services\Kdc`） | `0` | TGS 応答に IP アドレスを入れるか |
| `KdcDontCheckAddresses` | KDC（`HKLM\SYSTEM\CurrentControlSet\Services\Kdc`） | `1` | TGS 要求と TGT の `caddr` のアドレスを検査しないか |

`KdcUseClientAddresses` を有効にした環境で、サービスがこのアドレスを検査し、クライアントの IP アドレスとチケットの値の不一致を見つけると、`KRB_AP_ERR_BADADDR`（Incorrect net address）が返り、ログオンは失敗します[[34]](#ch31-ref-34)。

<a id="ch31-as-tgs-ap-exchanges-a95ec49" name="ch31-as-tgs-ap-exchanges-a95ec49"></a>

#### 3.2.3 認証子の主なフィールド

認証子には、バージョン、クライアントの realm と名前、時刻が必ず入ります。時刻は、公開されている Kerberos の仕様に従い、時刻（ctime）とマイクロ秒の部分（cusec）の両方を持ちます。チェックサム、サブキー、シーケンス番号、認可データは省略できます。

TGS 要求の認証子に入るチェックサムは、要求の本体を保護し、対象の名前やオプションが途中で書き換えられることを防ぎます。AP で使う GSSAPI／SSPI のチェックサムは、チャネルバインディングやコンテキストフラグなどの拡張に関係します。このように、チェックサムは入る場所によって守る対象が違います。

<a id="ch31-ticket-structure-and-lifetime-655caf7" name="ch31-ticket-structure-and-lifetime-655caf7"></a>

#### 3.2.4 TGT

通常の TGT は `krbtgt/REALM` というチケット付与サービス宛てのチケットです。クライアントは TGT を TGS に提示します。SMB や HTTP のサービスに TGT を直接送って認証するのではなく、サービスごとにサービスチケットを取得します。

TGT があれば、クライアントはパスワードをサービスへ繰り返し送らずに認証を続けられます。TGT を使うには、TGT と、対応する Kct の両方が必要です。そのため、TGT の暗号化されたバイト列を見ただけの第三者は、新しい有効な認証子を作れません。ただし、TGT と Kct が両方とも盗まれると、重大な資格情報の漏えいになります。なお、Windows Server 2025 の KDC は RC4 の TGT を発行しません（[2.13.2節](#ch31-encryption-selection-3339898)）。

<a id="ch31-ticket-structure-and-lifetime-0d6c471" name="ch31-ticket-structure-and-lifetime-0d6c471"></a>

#### 3.2.5 サービスチケット

サービスチケットは対象 SPN のアカウント鍵で保護されます。サービスは自分の鍵で暗号化部分を復号し、Kcs とクライアント情報を得ます。クライアントは KDC 応答から Kcs を得て、AP の認証子を作ります。

同じログオン セッションで共有やサービスに接続すると、AS 交換で得た TGT（宛先 `krbtgt/REALM`、`initial` フラグと `Cache Flags` の `PRIMARY` が付く）と、TGS 交換で得たサービスチケット（宛先 SPN、`initial` フラグは付かない）がキャッシュに並びます。

同じホストに複数のサービスがあり、別のアカウントで動いている場合、宛先の SPN の所有者が違えば鍵も違います。同じ IP アドレスに届くからといって、どのサービスも同じチケットを復号できるわけではありません。逆に、複数のインスタンスが同じサービス アカウントを使うファームなら、適切な SPN と鍵の管理により、同じ主体のチケットを扱えます。

実機で確かめる：[4.3.2 TGT とサービスチケットを `klist` で比較する](#ch31-screen-verify-26-03-section)

<a id="ch31-ticket-structure-and-lifetime-4e9967e" name="ch31-ticket-structure-and-lifetime-4e9967e"></a>

#### 3.2.6 チケットフラグと要求オプション

チケット内のフラグと、AS／TGS 要求の KDCOptions は関連しますが、同じデータではありません。クライアントが要求したオプションをチケットにどう設定するかは、KDC が元の TGT、アカウントの制約、ポリシー、プロトコルの処理を評価して決めます。チケットに表示される主なフラグと、その読み方を次の表に示します。

| フラグ | 16進値 | 意味と注意 |
|---|---|---|
| `FORWARDABLE` | `0x40000000` | 適切な条件で転送可能なチケット（forwarded）の発行を許す |
| `FORWARDED` | `0x20000000` | 転送されたチケット、またはそれを元に発行されたチケットであることを示す |
| `PROXIABLE` / `PROXY` | `0x10000000` / `0x08000000` | 標準 Kerberos の代理用チケット（Windows の S4U2Proxy とは別機構） |
| `MAY-POSTDATE` / `POSTDATED` / `INVALID` | `0x04000000` / `0x02000000` / `0x01000000` | 将来開始・事前検証が必要なチケットのための標準フラグ |
| `RENEWABLE` | `0x00800000` | 更新可能であることを示す（`endtime` 前に `renew-till` まで更新可） |
| `INITIAL` | `0x00400000` | AS 交換で初期発行されたチケットであることを示す（通常のサービスチケットには付かない） |
| `PRE-AUTHENT` | `0x00200000` | 初期認証で事前認証が行われたことを示す |
| `HW-AUTHENT` | `0x00100000` | 初期認証でスマートカードなどのハードウェアを使ったことを示す（方式と強さは示さない） |
| `OK-AS-DELEGATE` | `0x00040000` | 宛先のサービスがドメインのポリシーで委任先として認められている（Windows では非制約委任が設定されている）ことを示す。すべての委任を許す設定ではない |
| `NAME_CANONICALIZE` | `0x00010000` | KDC による主体名・紹介先の正規化（canonicalization）が行われたことを示す |

クライアントで `klist` を実行したとき、初期認証で得た TGT（`krbtgt/AD.EXAMPLE.COM`）には `0x40e10000`（`forwardable renewable initial pre_authent name_canonicalize`）のように `initial` が付き、TGS で得たサービスチケットには `initial` が付きません。また、非制約委任が既定で有効な DC 宛てのチケット（`ldap/dc01.ad.example.com` など）には `ok_as_delegate` を含む `0x40a50000` が付き、委任を設定していない一般のメンバーサーバー宛てのチケット（`host/srv01.ad.example.com` や `cifs/srv01.ad.example.com`）は `0x40a10000` になります。

FORWARDABLE なチケットがあるときに、前段のサービスが利用者として振る舞えるかどうかは、クライアントの委任要求、サービス側の許可、利用者に設定された委任不可、Credential Guard や Protected Users などの制約で決まります。KDCOptions の RENEW は更新を要求する動作を、チケットの RENEWABLE は更新できる性質を表します。

NAME_CANONICALIZE（canonicalize）は、要求した主体の名前に対して、KDC が別名や紹介先の情報を返す処理に関係します。DNS の名前解決とは別に、KDC の応答で名前や realm が変わることがあります。そのため、ドメイン間の紹介や名前解決を調べるときは、DNS の結果だけでなく、返ってきたチケットの sname と realm も確認します。

実機で確かめる：[4.10.3 委任設定の有無によるサービスチケットのフラグ（`ok_as_delegate`）の違いを確認する](#ch31-screen-verify-26-42-section)、[4.3.2 TGT とサービスチケットを `klist` で比較する](#ch31-screen-verify-26-03-section)

<a id="ch31-ticket-structure-and-lifetime-c505bb9" name="ch31-ticket-structure-and-lifetime-c505bb9"></a>

#### 3.2.7 チケットと鍵が盗まれたときの影響の範囲

Kerberos はパスワードを毎回サービスに送らず、盗聴だけで秘密を簡単に得られないようにしています。しかし、クライアント、サービス、DC が侵害され、チケットと対応する鍵が盗まれると、その有効期間や制約の範囲で、身元を悪用される危険があります。

TGT と Kct が漏えいすると、新しいサービスチケットを取得できるので、リスクの範囲が広いです。個別のサービスチケットと Kcs が漏えいした場合、影響はそのチケットの対象のサービスに限られます。サービスの長期鍵が漏えいすると、そのサービス宛てのチケットを偽造できるようになります（[3.1.5節](#ch31-keys-and-kvno-f4e10ed)の Silver Ticket）。krbtgt の鍵が漏えいすると、認証基盤全体の信頼に重大な影響が及びます。

弱いサービスのパスワードと、RC4 で保護されたサービスチケットの暗号化部分は、オフラインでの解析（Kerberoasting。[第62章 3.2.1節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection-5050fba)）のリスクを増やします。長い機械生成の秘密、gMSA や適切な dMSA、AES の鍵、最小限のホストへの認可、鍵の保護と更新は防御に役立ちます。ただし、これらでは、許可されたホスト自体が侵害された場合の影響は防げません。

チケットや鍵が盗まれたときの影響は、盗まれたものの種類と、その有効期間で決まります。暗号を強くするだけでなく、秘密を利用できる場所と管理者のログオン先も絞ります。

<a id="ch31-messages-and-transport" name="ch31-messages-and-transport"></a>

### 3.3 KDC のメッセージ、SSPI コンテキストと通信

前提：[2.2 Windows の認証基盤での Kerberos](#ch31-windows-authentication-stack)、[2.3 AS 交換と事前認証](#ch31-as-tgs-ap-exchanges)、[2.10 KDC の探索と RODC](#ch31-kdc-discovery-and-rodc)

AS と TGS の要求・応答は、RFC 4120 が定める共通の構造を持ち、UDP または TCP の 88番で運ばれます。AP_REQ は KDC の 88番を通らず、各アプリケーションのプロトコルで運ばれます（[3.3.4節](#ch31-names-transport-and-time-b27280f)）。アプリケーションは SSPI のコンテキストを通じて認証を要求し、実際に得られた能力をコンテキストで確かめます（[3.3.5節](#ch31-windows-authentication-stack-97aa41c)）。

<a id="ch31-as-tgs-ap-exchanges-5ef9601" name="ch31-as-tgs-ap-exchanges-5ef9601"></a>

#### 3.3.1 KDC 要求のフィールド

AS_REQ と TGS_REQ が似た構造を持つ理由は、どちらも「特定の主体に対して、特定の条件のチケットを求める」要求だからです。違いは、AS_REQ では初期の資格情報を持つことを事前認証で示し、TGS_REQ では既存の TGT を使って TGS に要求を出す点です。そのため、取得したパケットが AS か TGS かは、メッセージの種類の名前だけでなく、`padata` などの内容からも見分けられます。RFC 4120（§5.4.1）が定める KDC 要求の各要素は、AS と TGS で次のように読めます[[50]](#ch31-ref-50)。

| KDC 要求の要素 | AS での典型的意味 | TGS での典型的意味 |
|---|---|---|
| pvno／msg-type | バージョン 5、AS_REQ | バージョン 5、TGS_REQ |
| padata | 暗号化時刻、PKINIT、FAST など | PA-TGS-REQ の AP_REQ、S4U など |
| kdc-options | 初期 TGT の希望性質 | 個別チケット、更新、委任などの要求 |
| cname | 初期認証するクライアント | 使わない（RFC 4120 では AS_REQ のみ）。主体は TGT と認証子から得る |
| realm | 対象 KDC 領域の指定 | 要求するチケットと紹介に関係 |
| sname | 通常は TGS の主体 | 対象サービスまたは別 realm の TGS |
| from | 希望開始時刻 | 希望開始・postdate などに関係 |
| till | 希望終了時刻 | 元 TGT とポリシーにも制約される |
| rtime | 希望更新可能期限 | 更新性質・元チケットに関係 |
| nonce | 要求・応答を対応付ける値 | 同左 |
| etype | クライアントが申告する暗号能力 | セッション鍵選択などの能力 |
| addresses | 省略できるアドレス条件 | 代理・転送・実装条件を含む |
| enc-authorization-data | 標準の省略できる要素 | 追加認可データの保護に関係 |
| additional-tickets | 通常初期 TGT では使わない | User-to-user や S4U 証拠などの特殊用途 |

KDC 要求の要素には、ASN.1 で省略できる（OPTIONAL）と定められたものがあり、方式によって省略されたり、別の用途に使われたりします。TGS 交換では、KDC はクライアントの主体を要求本体の `cname` 欄ではなく、TGT と認証子を検証して決めます。パケットに `additional-tickets` が含まれる TGS 要求は User-to-user や S4U2Proxy などの拡張で使われるため、通信を調べるときは `kdc-options` とあわせてどの用途の要求かを確かめます。

要求の `etype` は、クライアントが申告した暗号化の種類の一覧で、実際に使われた暗号化の種類ではありません。「この要求は RC4 だけ」と報告する前に、クライアントが申告した一覧の全体、KDC が返したチケットの暗号化の種類、セッション鍵の暗号化の種類を分けて確かめます。クライアントの能力に AES が含まれていても、サービスの長期鍵が RC4 しかないケースがあるからです。

<a id="ch31-as-tgs-ap-exchanges-bf6b5ed" name="ch31-as-tgs-ap-exchanges-bf6b5ed"></a>

#### 3.3.2 KDC 応答のフィールド

AS_REP と TGS_REP は、外側にクライアント名と realm、省略できる事前認証関連のデータ、チケット、クライアント向けの暗号化部分を持ちます[[50]](#ch31-ref-50)。チケットを守る鍵と、応答の暗号化部分を守る鍵は違うので、パケットの中で分けて読みます。チケットとクライアント向け部分がそれぞれ別の鍵で保護される構造を[図31-38](#figure-31-kerberos-19)に示します。

<a id="figure-31-kerberos-19" name="figure-31-kerberos-19"></a>

![図31-38 KDC 応答の2つの暗号化部分](../images/31-kerberos-19.png)

**図31-38**　KDC 応答の2つの暗号化部分

[図31-38](#figure-31-kerberos-19)に示したとおり、AS_REP と TGS_REP のどちらの応答にも、宛先の鍵で保護されたチケットの暗号化部分と、クライアントが復号できる応答の暗号化部分の 2つが別々に含まれています。クライアントはチケットの暗号化部分を通常読めず、自分向けの部分を復号することで、AS_REP ではセッション鍵 Kct を、TGS_REP ではセッション鍵 Kcs を取り出します。RFC 4120（§5.4.2）が定めるクライアント向け応答内部の各要素は、次のように読めます[[50]](#ch31-ref-50)。

| クライアント向け応答内部 | 読み取る意味 |
|---|---|
| 鍵 | Kct または Kcs など、今回配布する鍵 |
| last-req | 最終要求などの情報。全実装の中央監査一覧ではない |
| nonce | 直前の要求との一致確認 |
| key-expiration | 鍵の期限（RFC 4120 では非推奨。`last-req` で伝える） |
| フラグ | KDC が実際に認めたチケットの性質 |
| authtime | 初期認証の由来を追う時刻 |
| starttime | 利用開始可能な時刻 |
| endtime | 現チケットの終了時刻 |
| renew-till | 更新可能期限 |
| srealm／sname | 実際のチケット宛先。紹介なら変化を読む |
| caddr | 省略できるアドレス条件 |
| encrypted-pa-data など | 現行方式の応答保護・交渉情報 |

クライアントは、送った nonce、要求した名前と realm、返された宛先、有効期間を検証します。要求と応答を対応付けずに、復号できただけの応答を受け入れる実装は、安全ではありません。標準の検証に加えて Windows 独自の追加の検証があるので、独自に認証のコードを書くより、SSPI や対応するライブラリーを使います。

last-req は、KDC が応答に入れる最終要求などの情報で、すべてのログオンとチケット要求を残した履歴ではありません。ログオンの記録は、イベントの監査、ディレクトリのログオンの属性、応答の時刻のフィールドに、それぞれ別の情報として残ります。アクセスの履歴や課金を、Kerberos のチケットの 1つのフィールドだけから完全に再構成する設計は避けます。

<a id="ch31-names-transport-and-time-75d5da8" name="ch31-names-transport-and-time-75d5da8"></a>

#### 3.3.3 UDP、TCP、メッセージサイズ

Kerberos の AS／TGS は、UDP または TCP の 88番を利用します[[50]](#ch31-ref-50)。TCP ではメッセージの長さを含むフレーミングがあり、大きなチケットや PAC を運ぶ場合にも適しています。UDP は、応答のサイズ、経路の MTU、断片化の影響を受けます。

1,465バイトは、2つの設定の値として出てきます。1つはクライアントの `MaxPacketSize` の旧既定値で、Windows Vista 以降の既定は `0`（UDP を使わず常に TCP 88 を使用）です[[5]](#ch31-ref-5)[[34]](#ch31-ref-34)。もう 1つは KDC 側の `MaxDatagramReplySize`（`HKLM\SYSTEM\CurrentControlSet\Services\Kdc`）で、いまも既定は 1,465バイトです。KDC は UDP で返す応答がこれを超えると `KRB_ERR_RESPONSE_TOO_BIG` を返し、クライアントは TCP で要求し直します[[34]](#ch31-ref-34)[[50]](#ch31-ref-50)。実際に UDP で運べる大きさは、IP と UDP のヘッダー、IPv4 と IPv6 の違い、トンネルによっても変わります。

UDP を使うクライアント（`MaxPacketSize` を変更した Windows や、ほかの実装）では、ファイアウォールが UDP 88 だけを許可していると、小さい認証は通っても、大きなグループ所属や PAC のケースで TCP への切り替えに失敗することがあります。Windows のクライアントは既定で TCP を使うため、TCP 88 の疎通が必須です。どちらのトランスポートが使われているかを確認して、必要な通信を開けます。

PAC のサイズは、グループ、SIDHistory、クレーム、デバイス情報などに左右されます。認証トークンの Base64 化と HTTP ヘッダーの上限、プロキシの制限、SSPI のサイズの制限も別に働くので、Kerberos 側のサイズの上限だけを引き上げても、HTTP 側のヘッダーの上限は変わりません。Windows のトークン バッファーの上限 `MaxTokenSize` は、既定が 48,000バイト、最大が 65,535バイトです。HTTP で Base64 にするとサイズが増えるため、48,000バイトを超えないことが推奨されています[[34]](#ch31-ref-34)[[45]](#ch31-ref-45)。所属グループの展開によるトークン肥大化は[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)とアクセストークンの構造に起因します（[第34章 2.6.3節](34-security-principals.md#ch34-membership-expansion-bf98dbf)、[第37章 2.3節](37-access-tokens.md#ch37-token-fields)）。

実機で確かめる：[4.13.2 `MaxPacketSize` の既定状態と TCP 88 の到達性を確かめる](#ch31-observe-kerberos-maxpacketsize-tcp88)、[4.13.3 `MaxPacketSize` を設定して UDP 88 が使われる様子を比べる](#ch31-screen-verify-26-40-a-section)

<a id="ch31-names-transport-and-time-b27280f" name="ch31-names-transport-and-time-b27280f"></a>

#### 3.3.4 ポートと周辺のプロトコル

Kerberos に関係する通信の経路とポートの例を、次の表に示します。

| 経路 | 代表的なポート | 役割 |
|---|---|---|
| クライアント→KDC | TCP / UDP 88 | AS と TGS |
| Kerberos パスワード変更 | UDP／TCP 464 | チケット取得とは別のサービス |
| DNS | UDP／TCP 53 | KDC・サービスの発見 |
| 時刻同期 | 通常 UDP 123 など | 認証子の時刻前提。設計で異なる |
| クライアント→SMB | TCP 445 など | AP とリソースアクセスを SMB が運ぶ |
| クライアント→LDAP | TCP 389／636 など | SASL 認証・検索。TLS と CBT を別評価 |
| クライアント→HTTP | TCP 80／443 など | HTTP 認証データとして AP を運ぶ |
| サービス→DC | Netlogon／RPC などの関連経路 | 条件付きの PAC 検証・信頼処理 |

AD では、ほかにも、ドメイン参加、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）、証明書の失効、RDP、管理、複製などの通信があります。KDC の 88番とアプリケーションのポートを混同せず、どの交換の送信元と宛先を開けるかを記録します。OS の基盤通信とアプリケーションの通信の違いを[図31-39](#figure-31-kerberos-29)に示します。

<a id="figure-31-kerberos-29" name="figure-31-kerberos-29"></a>

![図31-39 Kerberos に関係する通信の経路とポート](../images/31-kerberos-29.png)

**図31-39**　Kerberos に関係する通信の経路とポート

[図31-39](#figure-31-kerberos-29)のとおり、Kerberos に関わる通信は大きく 2つに分かれます。OS の機能が使う基盤の通信では、AS・TGS 交換が KDC の 88番、パスワード変更が 464番、KDC やサービスの発見が DNS の 53番、時刻同期が 123番などを使います。一方、アプリケーションが AP_REQ を運ぶ通信は SMB・LDAP・HTTP といった各プロトコルのポートで直接サービスへ向かい、KDC の 88番は通りません。サービスから DC への PAC 検証の経路（表の「サービス→DC」）は、[2.7.6節](#ch31-pac-and-authorization-7fb8035)の[図31-22](#figure-31-kerberos-20)に示しています。

AP_REQ は各サービスのプロトコルの中で運ばれ、サービスはそのプロトコルを通じて Kerberos の認証データを受け取ります。そのため、HTTP の認証エラーなら HTTP 側のヘッダー、SMB ならセッションの認証を観測します。

Kerberos のチケット取得のほかに、NTLM の認証と、サービスから DC への PAC の検証もポートを使います。これらが使うポートは、用途によって変わります。認証データを運ぶアプリケーションのプロトコルと、DC へ行う検証の経路の組み合わせで決まるからです。調べるときは、この 2つを分けて確かめます。Windows のローカルの LSA の呼び出しはネットワークを通らないので、ポートは関係しません。

実機で確かめる：[4.13.1 既定で TCP 88 が使われることをパケットで確かめる](#ch31-observe-tgs-req-port88-pktmon)、[4.13.2 `MaxPacketSize` の既定状態と TCP 88 の到達性を確かめる](#ch31-observe-kerberos-maxpacketsize-tcp88)

<a id="ch31-windows-authentication-stack-97aa41c" name="ch31-windows-authentication-stack-97aa41c"></a>

#### 3.3.5 SSPI コンテキストの状態

アプリケーションは、自分の資格情報ハンドル、対象のサービス名、要求するコンテキストの能力を指定して、SSPI による認証を始めます。SSPI が返した認証データをアプリケーションが相手へ送り、相手のアプリケーションはそれを自分の SSPI の受信用の関数へ渡して、コンテキストを作ります。交換が 1回で終わらないときは、完了の状態が返るまで交換を続けます。

資格情報ハンドル、セキュリティ コンテキスト、Windows トークン、Kerberos チケットは別のオブジェクトです。アプリケーションが資格情報ハンドルを取得した時点で、新しい TGT が発行されるとは限りません。Kerberos SSP は、実際に認証データを作るときにキャッシュを調べ、必要なチケットがなければ KDC との交換を行います。

クライアントは、相互認証、整合性、機密性、委任、再送・順序の保護など、必要な能力を要求し、完了したときに実際に得られた能力を確認します。要求のフラグを設定しても、相手がそれを満たすとは限らないためです。特に、二段目のネットワーク認証に使えるのは、委任の能力を得たコンテキストだけです。

サーバーは、認証済みのコンテキストを使って、クライアントの名前を問い合わせたり、クライアントを偽装したり、メッセージを保護したりします。クライアントの名前を取得できても、そのクライアントとしてリソースにアクセスできるかどうかは、偽装のレベルで決まります。Identification ではクライアントの身元と権限を調べられるだけで、Impersonation ではサーバーのコンピューター上のリソースに、Delegation では別のコンピューターのリソースにも、クライアントとしてアクセスできます。

<a id="ch31-encryption-selection" name="ch31-encryption-selection"></a>

### 3.4 暗号化の種類の番号と KB5073381 の段階

前提：[2.13 暗号化の種類の選択と 2026年の RC4 の既定](#ch31-encryption-basics)、[3.1.2 セッション鍵と暗号化の種類の分離](#ch31-keys-and-kvno-ada2d13)

Kerberos のメッセージの enctype の番号と、AD の属性のビットは、同じ暗号化の種類を違う値で表します。暗号化の種類、属性、鍵の組み合わせによって認証の結果は 4つに分かれ、KB5073381 による既定の変更は、2026年1月・4月・7月の 3段階で完了しました。

<a id="ch31-encryption-selection-10863c4" name="ch31-encryption-selection-10863c4"></a>

#### 3.4.1 enctype の番号と AD のビットマスク

enctype の番号の代表的な例は、AES128-CTS-HMAC-SHA1-96 が 17、AES256-CTS-HMAC-SHA1-96 が 18、RC4-HMAC が 23 です。イベントでは十六進数で表示され、それぞれ 0x11、0x12、0x17 です[[3]](#ch31-ref-3)。

一方、AD の対応ビットは、RC4-HMAC が 0x4、AES128-SHA1 が 0x8、AES256-SHA1 が 0x10 であり、AES の 2種類の合計が 0x18 です。**属性の `0x18` は AES128 と AES256 の 2つのビットの組み合わせで、enctype の番号ではありません**。サービスチケットの `0x12` は enctype の番号（AES256-SHA1）なので、属性が `0x18` でチケットが `0x12` でも、設定と結果は食い違っていません。一方、`Ticket Encryption Type` の欄に出る `0x18` は enctype の番号で、enctype 24（`RC4-HMAC-EXP`）を表します[[15]](#ch31-ref-15)。

同じ暗号化の種類が、メッセージの番号と AD の属性のビットとで違う値になることを、次の表に並べます。

| 表現 | RC4-HMAC | AES128-SHA1 | AES256-SHA1 |
|---|---:|---:|---:|
| Kerberos enctype 番号 | 23 | 17 | 18 |
| 同番号の十六進表記 | 0x17 | 0x11 | 0x12 |
| AD 対応ビット | 0x4 | 0x8 | 0x10 |

`msDS-SupportedEncryptionTypes` 属性には、暗号のほかに、FAST、クレーム、複合 ID、圧縮に関係するビットもあります。AES-SK のビット `0x20` は、チケットの暗号化の種類がレガシーな暗号（RC4 など）でも、セッション鍵には AES を強制することを表します。`0x20` を含む `0x24` では、チケットの暗号化の種類は RC4 でもセッション鍵は AES になります[[4]](#ch31-ref-4)。この属性を「暗号の 3つのチェックボックス」とだけ見ると、チケットの暗号化の種類とセッション鍵の暗号化の種類が分かれることを見落とします。

仕様に暗号化の種類の名前があっても、どの OS で使えて既定で有効かは別です。RFC 8009 は、AES の暗号化はそのままに完全性の検査と鍵の導出を SHA-1 から SHA-2 の HMAC に替えた `aes128-cts-hmac-sha256-128`（enctype 19）と `aes256-cts-hmac-sha384-192`（enctype 20）を定義します[[39]](#ch31-ref-39)。MS-KILE は `msDS-SupportedEncryptionTypes` にこの 2つのビット（`0x40` と `0x80`）を定め、どちらも Windows 11 24H2 以降と Windows Server 2025 以降で対応し、既定では無効であると注記しています[[4]](#ch31-ref-4)[[40]](#ch31-ref-40)。

イベントの `Available Keys` は、パスワードから作った鍵が AD にあることを示す欄です[[15]](#ch31-ref-15)。鍵があることと、その暗号化の種類でチケットやセッション鍵を作ることは別で、既定で無効な AES-SHA2 は、鍵が表示されていても使われません[[15]](#ch31-ref-15)。KB5073381 の既定 `0x18` に含まれるのは AES-SHA1 の 2種類だけです[[3]](#ch31-ref-3)。実際に使われた暗号化の種類は、`Ticket Encryption Type` と `Session Encryption Type` で確かめます（[2.13.1節](#ch31-encryption-selection-2ca1bbf)）。Microsoft の RC4 を減らす手順の例も、許可する暗号化の種類として AES-SHA1 の 2種類だけを扱っています[[15]](#ch31-ref-15)。

実機で確かめる：[4.11.1 チケットの暗号化の種類とセッション鍵の暗号化の種類が分かれる様子を klist とイベント 4769 で確かめる](#ch31-screen-verify-26-02-a-section)

<a id="ch31-encryption-selection-2e91e90" name="ch31-encryption-selection-2e91e90"></a>

#### 3.4.2 暗号の組み合わせによる 4つの結果

暗号の組み合わせによって、認証の結果は 4つに分かれます（[図31-40](#figure-31-kerberos-26)）。ケース A は、すべてが AES に対応し鍵もそろっていて、認証に成功する場合です。ケース B は、属性（または既定）が AES-SHA1 だけなのにアカウントに AES の鍵がなく、KDC でのチケット発行に失敗する場合です。ケース C は、KDC が AES のチケットを発行しても、サービスの keytab に正しい鍵がなく、サービスでの復号に失敗する場合です。ケース D は、明示した設定により、チケットの暗号化の種類は RC4、セッション鍵は AES になり、認証が成功する場合です。

<a id="figure-31-kerberos-26" name="figure-31-kerberos-26"></a>

![図31-40 暗号の組み合わせで決まる4つの結果](../images/31-kerberos-26.png)

**図31-40**　暗号の組み合わせで決まる4つの結果

[図31-40](#figure-31-kerberos-26)は、条件の組み合わせごとに KDC での発行とサービス側での復号がどう分かれるかを比べた図です。KDC で止まるか（ケース B）、サービス側で止まるか（ケース C）によって、どちらの側のログに失敗が残るかが決まります。

ケース A は、クライアント、KDC、サービスのすべてが AES に対応し、サービス アカウントに AES の鍵があり、サービスが同じ世代（kvno）の鍵を持っている場合です。KDC はチケットの暗号化の種類もセッション鍵も AES で発行し、サービスはチケットを復号できます。認証が成功しても、リソースへのアクセスは、その ACL で別に判定されます。

ケース B は、属性（または属性が未設定のときの既定）が AES-SHA1 だけなのに、アカウントに AES の鍵がない場合です。KDC の暗号選択や鍵取得で止まり、TGS 発行エラー（暗号化の種類が合わないときの `KDC_ERR_ETYPE_NOTSUPP`＝`0xE` など）になります。強制の段階では、属性も DC の `DefaultDomainSupportedEncTypes` も未設定なら Kdcsvc のイベント 204、どちらかに AES-SHA1 だけを設定していれば 209 が記録されます[[3]](#ch31-ref-3)。AES に対応する前に設定したパスワードを変えていないアカウントで起きやすく、パスワードを変更すると AES の鍵が生成されます[[15]](#ch31-ref-15)。サービスへ AP が届く前なので、サービス側ログには復号失敗が出ません。

ケース C は、AD には AES の鍵があり KDC が AES のチケットを発行するのに、非 Windows サービスの keytab が古い世代の鍵か RC4 の鍵しか持っていない場合です。KDC のイベント 4769 は成功になりますが、サービス側で AP の復号に失敗します。イベントの `Available Keys` に AES があっても、keytab に正しい鍵が入っていることにはなりません。

ケース D は、レガシーなサービスのために明示した設定などにより、チケットの暗号化の種類に RC4 を使い、セッション鍵には AES を使う場合です。KB5073381 が非 Windows のサービスに勧める `0x24` がこの形です[[3]](#ch31-ref-3)。この場合、その後の通信は AES の鍵で守られますが、チケットの暗号化部分はサービスの RC4 の鍵で暗号化されたままで、オフライン攻撃の対象になります。リスクを報告するときは、`Ticket Encryption Type` と `Session Encryption Type` の両方を見ます。

アプリケーションから見える「認証できる／できない」だけでは、この 4つは区別できません。区別するには、KDC が発行したか、チケットの暗号化の種類、内部のセッション鍵の暗号化の種類、サービスが使える鍵、AP 交換の結果を、1件の認証ごとにまとめて記録します。

実機で確かめる：[4.11.1 チケットの暗号化の種類とセッション鍵の暗号化の種類が分かれる様子を klist とイベント 4769 で確かめる](#ch31-screen-verify-26-02-a-section)、[4.11.2 サポート外の暗号化の種類（DES のみ）指定による KDC の発行拒否を確認する](#ch31-screen-verify-26-44-a-section)

<a id="ch31-encryption-selection-0414b7a" name="ch31-encryption-selection-0414b7a"></a>

#### 3.4.3 監査の段階と Kdcsvc のイベント（2026年1月13日）

2026年1月13日の監査の段階では、将来の既定変更で影響を受ける要求を見つけるための監査イベントが導入されました。この段階では `RC4DefaultDisablementPhase` を `2` にすることで 4月を待たずに強制へ進めることもできました。この値は `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters` の REG_DWORD で、0 は監査も変更もせず、1 は警告のみ、2 は RC4 を既定では有効とみなしません[[3]](#ch31-ref-3)。

KB5073381 の更新を適用した DC は、System ログに `Kdcsvc` のイベント 201〜209 を記録します[[3]](#ch31-ref-3)。201〜204 は、サービスにも DC にも暗号の設定がないときに、要求ごとに記録されます。206〜209 は、サービスか DC の設定が AES-SHA1 だけのときに、要求ごとに記録されます。DC に `DefaultDomainSupportedEncTypes` を設定している場合は、201〜204 は記録されません。値が AES-SHA1 だけ（`0x18`）なら 206〜209 が要求ごとに記録されます。値に RC4 など AES-SHA1 以外が含まれるなら、この値による要求ごとのイベントは出ず、KDC サービスの開始時に 205 だけが記録されます。ただし、`msDS-SupportedEncryptionTypes` が AES-SHA1 だけのアカウントへの要求では、206〜209 が要求ごとに記録されることがあります。監査の段階では警告（201、202、206、207）でしたが、強制の段階では同じ条件の要求が拒否されてエラー（203、204、208、209）になります。205 は、`DefaultDomainSupportedEncTypes` が AES-SHA1 以外を明示しているときに KDC サービスの開始のたびに出る警告です。各イベントの条件の一覧は移行時の RC4 検出手順（[第76章 3.4節](76-cloud-identity-migration.md#ch76-rc4-detection)）にまとめています。

観測期間中にこれらのイベントが出なくても、非 Windows の機器が新しい AES チケットを受け入れられるとは限りません[[3]](#ch31-ref-3)。KDC が AES を発行できても、サービス側の keytab に正しい鍵がなければ受信時に失敗するからです。

実機で確かめる：[4.14.4 KDC のイベントとクライアント側の詳細ログ（LogLevel）を確認する](#ch31-kerberos-diagnosis-033629d)

<a id="ch31-encryption-selection-b5bd2af" name="ch31-encryption-selection-b5bd2af"></a>

#### 3.4.4 既定の強制（2026年4月14日）

2026年4月14日の更新から、KDC が仮定する既定値は **AES-SHA1 のみの `0x18`** に変わりました[[3]](#ch31-ref-3)。対象は、サービスの属性が未設定（または 0）で、DC にも `DefaultDomainSupportedEncTypes` を明示していない場合です。管理者が DC に `DefaultDomainSupportedEncTypes` を明示している場合はその値が引き続き使われるため、未設定のままの DC と実効動作が異なります。

4月から 7月までは、一時的なレジストリ値 `RC4DefaultDisablementPhase` で元の動作に戻せました。2026年7月以降の更新はこのレジストリ値のサポートを撤去したので[[3]](#ch31-ref-3)、レジストリに値が残っていても元の動作へ戻すことはできません。いま RC4 が必要なサービスには、そのアカウントの `msDS-SupportedEncryptionTypes` に `0x24` などを明示します（明示した例外の扱いは[2.13.4節](#ch31-encryption-selection-3731c84)）。DC 全体の `DefaultDomainSupportedEncTypes` を `0x24` に戻すのは、すべての未設定アカウントを弱い暗号にさらす最後の手段です[[3]](#ch31-ref-3)。

<a id="ch31-encryption-selection-01b14d8" name="ch31-encryption-selection-01b14d8"></a>
<a id="ch31-encryption-selection-b553254" name="ch31-encryption-selection-b553254"></a>

たとえば、SPN を持つ古いサービス アカウントで、`msDS-SupportedEncryptionTypes` が未設定、DC にも既定値を明示していない場合を考えます。4月14日以降の強制の段階では、クライアントが RC4 しか申告しないとき、またはアカウントに AES の鍵がないときに、KDC はチケットやセッション鍵を発行できず、要求を拒否します[[3]](#ch31-ref-3)。

<a id="ch31-pac-enforcement-and-filtering" name="ch31-pac-enforcement-and-filtering"></a>

### 3.5 PAC 署名・検証の強制と信頼境界のフィルタリング

前提：[2.7 Active Directory の拡張：PAC と認可](#ch31-pac-and-authorization)、[2.8 ドメイン・フォレストをまたぐ紹介と信頼](#ch31-realm-referrals)

PAC の署名と検証は、3つのセキュリティ更新（KB5008380、KB5020805、KB5037754）で強化され、いずれも強制の段階にあります。フォレストをまたぐ信頼境界では、これとは別に、SIDHistory のフィルタリングによって PAC に入る SID が制限されます。

<a id="ch31-pac-and-authorization-c2f54b3" name="ch31-pac-and-authorization-c2f54b3"></a>

#### 3.5.1 PAC 関連の強制更新の全体像

PAC の要求者確認、完全 PAC 署名、受信側での検証と信頼境界のフィルタリングは、次の 3つの更新ですべて強制の段階に達しています。

| 更新（CVE） | 強化された対象 | 強制完了日 | 撤去された互換用レジストリ値 | 主なイベント |
| --- | --- | --- | --- | --- |
| KB5008380（CVE-2021-42287） | PAC 内の要求者 SID（`PAC_REQUESTOR`）の確認 | 2022-10-11 | `PacRequestorEnforcement` | KDC System 35〜38[[43]](#ch31-ref-43) |
| KB5020805（CVE-2022-37967） | 完全 PAC 署名（Extended KDC Signature）の付与と検証 | 2023-10-10 | `KrbtgtFullPacSignature` | KDC System 43・44[[7]](#ch31-ref-7) |
| KB5037754（CVE-2024-26248 など） | 受信側の PAC 検証経路と信頼境界の SID・クレーム フィルタリング | 2025-04-08 | `PacSignatureValidationLevel`、`CrossDomainFilteringLevel` | Security-Kerberos 21〜23、Netlogon 5842・5843[[8]](#ch31-ref-8) |

KB5008380（CVE-2021-42287）を適用した DC は、すべてのドメイン アカウントの TGT に PAC を入れます（[2.7.3節](#ch31-pac-and-authorization-3622604)）。後でサービスチケットを発行するときに、PAC の要求者情報（`PAC_REQUESTOR`）で TGT を要求したアカウントを確認し、別のアカウントの名前を使って DC になりすます要求を防ぐためです[[43]](#ch31-ref-43)。CVE-2021-42278 と組み合わせたこの攻撃は「noPac」と呼ばれます。2022年10月11日以降の強制の段階では、PAC や要求者情報を持たない TGT（更新していない KDC が発行したものなど）を使った要求は拒否されます。展開の段階と KDC のイベント 35〜38 は上の表のとおりです。コンピューター アカウントの名前や種類を検証する SAM 側の対策（CVE-2021-42278）は、[第34章](34-security-principals.md#ch34-computer-accounts-50f550e)で扱います。

<a id="ch31-pac-and-authorization-4bff5cc" name="ch31-pac-and-authorization-4bff5cc"></a>

#### 3.5.2 KB5020805：PAC の署名

CVE-2022-37967 の対策（KB5020805）は、次の段階で進みました。

- 2022年11月8日：完全 PAC 署名の追加が始まる
- 2022年12月13日：監査
- 2023年6月13日：`KrbtgtFullPacSignature` の値 0（無効）の撤去
- 2023年7月11日：強制が既定になる
- 2023年10月10日以降：`KrbtgtFullPacSignature` の互換用レジストリ値と監査モードのサポートの撤去[[7]](#ch31-ref-7)

`KrbtgtFullPacSignature` の値 0／1／2 は、初期段階の展開手順で使うものです。更新済みの環境では、設定しても反映されません。更新が未適用の端末や第三者の KDC との互換性の問題は、更新と製品の対応状況を確認して解決します。

実機で確かめる：[4.6.1 復号したサービスチケットの暗号化部分と PAC_LOGON_INFO](#ch31-screen-verify-26-09-a-section)

<a id="ch31-pac-and-authorization-99283f2" name="ch31-pac-and-authorization-99283f2"></a>

#### 3.5.3 KB5037754：PAC 検証と信頼のフィルタリング

2024年4月の更新は、PAC の検証（PAC Validation）と、フォレストをまたぐ認可情報の処理を強化しました。2025年1月の更新で強制が既定になりましたが、この段階では、レジストリに設定した値によって互換の動作を続けられました。**2025年4月以降の更新は `PacSignatureValidationLevel` と `CrossDomainFilteringLevel` を廃止し、安全な動作を強制します**[[8]](#ch31-ref-8)。

更新済みの DC やサーバーはこれら 2つの互換用レジストリ値を読まなくなったため、レジストリに値を残したり設定し直したりしても互換動作へは戻りません。障害を調べるときは古いレジストリ値に頼らず、サービスのホスト、DC、信頼の経路にある相手の実装と更新状況を確認します。

この強制の後も、受信側が DC に追加の PAC Validation（[2.7.6節](#ch31-pac-and-authorization-7fb8035)の[図31-22](#figure-31-kerberos-20)の経路）を依頼するのは、[2.7.5節](#ch31-pac-and-authorization-a50dfee)の条件に当てはまる場合だけです。更新が強制するのは、追加検証を実行するときの方式と、信頼のフィルタリングです。PAC の検証の規則は、受信側で必ず実施するローカルの検証、追加検証の条件、追加検証の方式の強制の 3つの層に分かれます[[8]](#ch31-ref-8)[[19]](#ch31-ref-19)[[20]](#ch31-ref-20)。

<a id="ch31-pac-and-authorization-b0bd80a" name="ch31-pac-and-authorization-b0bd80a"></a>

#### 3.5.4 イベントによる観測

KB5020805 の署名の不足や不正には、KDC の System ログのイベント 43、44 などが関係します。KB5037754 では、受信側のサーバーの System ログに、Security-Kerberos のイベント 21（DC が SID のフィルタリングなどをした）、22（DC が拒否した）、23（転送できなかった。強制の後はエラー）と、Netlogon のイベント 5842（予期しないエラー）、5843（転送の失敗。既定では記録されない）が記録されます[[8]](#ch31-ref-8)。イベント ID だけでは同じ製品の別のイベントと取り違えるので、プロバイダー、メッセージ、対象のアカウント、DC、理由コードを併せて読みます。

互換の期間には、検証に失敗しても DC は警告を記録して認証を許していましたが、強制の後は同じ要求を拒否します。警告の件数がゼロでも、その経路の要求がまだ来ていないだけの場合があります。その経路が強制の後も通るかどうかは、ログを取った条件、実際に動いたワークロード、すべての DC の更新、既存のチケットの更新を確かめたうえで判断します。対策を撤回するのではなく、強制された検証で失敗している原因を解消します。

実機で確かめる：[4.14.4 KDC のイベントとクライアント側の詳細ログ（LogLevel）を確認する](#ch31-kerberos-diagnosis-033629d)

<a id="ch31-pac-and-authorization-9614bd3" name="ch31-pac-and-authorization-9614bd3"></a>

#### 3.5.5 サービスのホストとアカウントが別のドメインにある例

例として、サービスホストのコンピューターはドメイン A、実行するサービス アカウントはドメイン B にある場合を考えます。クライアントが B の KDC から正しいサービスチケットを得て、サービスがその鍵で復号できても、受信時の PAC 検証は、これとは別の経路で、A のドメインから B のドメインへ向かう場合があります[[8]](#ch31-ref-8)。

KB5037754 の Network Ticket Logon は、まずコンピューターのドメインの DC に送られ、サービス アカウントのドメインへ、必要な信頼経路を通って転送されます。途中の DC が古い処理しか理解しない、経路に到達できない、フィルタリングで必要な情報が除かれる、のいずれかが起きると、受信側の認証が拒否される可能性があります。

この場合、TGT、TGS、チケットの暗号化の種類、SPN の所有者がすべて正しくても、受信側の PAC 検証で拒否されることがあります。そこで、Security-Kerberos の 21〜23 や Netlogon の 5842、5843 といったイベント（[3.5.4節](#ch31-pac-and-authorization-b0bd80a)）[[8]](#ch31-ref-8)、DC と Netlogon のログ、信頼、すべての参加機器の更新を確認します。

2025年4月以降の強制の環境で、旧来の互換用レジストリ値を設定し直して元に戻すことは、対処になりません。未対応の実装や途中の機器を更新し、正しい検証の経路を成立させます。利用者 SID だけでなく、デバイス SID や複合 ID の扱いも、イベントの理由を読んで確認します。

実機で確かめる：[4.6 チケット内の PAC とグループ所属の変更が反映されるタイミング](#ch31-observe-pac-and-authorization)

<a id="ch31-realm-referrals-2190d04" name="ch31-realm-referrals-2190d04"></a>

#### 3.5.6 フォレストをまたぐ例：SIDHistory のフィルタリング

例として、移行済みのユーザーが、現在の SID と、移行元の SID（旧 SID）を入れた SIDHistory を持ち、別のフォレストの古い ACL が旧 SID を指定しているとします。ユーザーが現フォレストへログオンし TGT を得ても、別フォレストの信頼境界がその旧 SID を受け入れるかは別の条件です。

紹介をたどって、最後にサービスチケットが発行されても、認可情報のフィルタリングで旧 SID が除去されれば、古い ACL だけでは要求を許可できない場合があります。これはパスワードや AES 鍵の問題ではなく、信頼と認可の設計です。

調べるときは、AD に旧 SID があること、TGT やサービスチケットに関係する認可情報、受信側の PAC 検証、最終的なトークンの SID、対象の ACL の順に、分けて確かめます。AD に旧 SID があっても、信頼境界のフィルタリングで除かれると、PAC やトークンには入りません。属性の画面に見える SIDHistory は、AD に旧 SID があることを示すだけです。トークンに旧 SID が入ったかどうかは、トークンの SID で確かめます。信頼の種類ごとに通る SID の範囲と、除外時のイベント 4675 は、[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)で扱います。

安全な移行では、新しいリソースグループと ACL にアクセス権を付け替え、旧 SID に頼るアクセスを減らします。信頼の SID フィルタリングを広く無効にして古い ACL を通すと、認可の境界が弱くなります。そのため、この方法は一般的な障害の解決策にはなりません。

実機で確かめる：[4.7 ドメインをまたぐ紹介 TGT を確認する](#ch31-observe-realm-referrals)

<a id="ch31-delegation" name="ch31-delegation"></a>

### 3.6 委任の詳細仕様（標準 Proxy／Forwarding・S4U・RBCD）

前提：[2.12 委任の 3つの方式](#ch31-delegation-basics)

標準の Kerberos は、前段に資格情報を渡す方法として Proxy と Forwarding を定め、チケットと鍵を KRB_CRED で運びます。Active Directory の制約付き委任は、これとは別の拡張である S4U2Self と S4U2Proxy を使い、許可を前段のアカウント（従来の制約付き委任）か後段のアカウント（RBCD）の属性に記録します。

<a id="ch31-delegation-50ddfb0" name="ch31-delegation-50ddfb0"></a>
<a id="ch31-delegation-a68ee41" name="ch31-delegation-a68ee41"></a>

#### 3.6.1 標準の Proxy

Proxy は、特定のサービスのチケットだけを前段に渡す方式です。クライアントが特定の後段用のチケットと鍵を前段に渡し、その対象だけを利用させます。クライアントは、対象のサービス名や許容するアドレスなどの条件を、前もって知っておく必要があります。名前は現行の Windows の拡張 S4U2Proxy と似ていますが、別のメッセージ処理です。

クライアントが後段のチケットを取得し、KRB_CRED などでチケットに対応するセッション鍵を安全に前段へ渡します。前段はその鍵で後段向けの認証子を作り、利用者のチケットを提示します。チケットだけを渡しても、対応する鍵を知らない前段は新しい認証子を作れません。

<a id="ch31-delegation-70a938e" name="ch31-delegation-70a938e"></a>

#### 3.6.2 Forwarding

Forwarding では、利用者の TGT と対応する TGS 用の鍵を前段に渡し、前段が必要なサービスチケットを利用者として取得できるようにします。特定の後段の名前を利用者側がすべて知る必要はなくなる一方、前段に渡す能力は広がります。

このため、利用者の TGT と TGS 用の鍵を持つ前段には、高い信頼が必要になります。前段が侵害されると、利用者の身元が広い範囲で悪用される危険に直結します。前段が使う転送された TGT（forwarded）は、クライアントの forwardable な TGT をもとに KDC が発行するもので、元のチケットのフラグを 1つコピーしただけのものではありません。proxy チケットと転送された TGT の違いを[図31-41](#figure-31-kerberos-12)で比較します。

<a id="figure-31-kerberos-12" name="figure-31-kerberos-12"></a>

![図31-41 Kerberos の proxy チケットと転送された TGT](../images/31-kerberos-12.png)

**図31-41**　Kerberos の proxy チケットと転送された TGT

[図31-41](#figure-31-kerberos-12)で比べると、proxy ではクライアントが特定の後段宛てのチケットとセッション鍵だけを前段に渡すため、前段が代理認証できる相手はその後段に限られます。一方、forwarding では利用者の TGT とセッション鍵そのものを前段に渡すため、前段は KDC へ別のサービスチケットを自由に要求できます。この 2つは標準 Kerberos の方式です。現在の Windows で使う制約付き委任と、S4U のメッセージの順序は、[3.6.4節](#ch31-delegation-0ff1ec1)〜[3.6.6節](#ch31-delegation-7ec603c)と[図31-42](#figure-31-kerberos-23)で説明します。

<a id="ch31-delegation-a953f50" name="ch31-delegation-a953f50"></a>

#### 3.6.3 KRB_CRED

KRB_CRED は、チケットと、対応する鍵、名前、時刻などの情報を運ぶための標準のメッセージです。チケットの暗号化部分はすでに宛先の鍵で保護されていますが、前段に渡すセッション鍵は別に安全に保護しなければなりません。チケットが暗号化されているからといって、KRB_CRED 全体を平文で渡してよいわけではありません。

メッセージには、Ticket の一覧と、鍵、主体名、フラグ、authtime、starttime、endtime、renew-till、対象名と realm、アドレス、nonce や時刻に関係する暗号化された情報が入ります。保護の方法は、利用するコンテキストや仕様で確認します。

<a id="ch31-delegation-0ff1ec1" name="ch31-delegation-0ff1ec1"></a>

#### 3.6.4 S4U2Self とプロトコル変換

S4U2Self は、サービスが、自分宛ての利用者のサービスチケットを KDC に求める拡張です。利用者が最初にパスワード、カード、別のアプリケーションの認証などで前段に認証し、前段がその身元を Windows／Kerberos の認可コンテキストに対応付ける場合に関係します。[[10]](#ch31-ref-10)

S4U2Self で KDC が発行するのは、サービス自身宛てのサービスチケットで、ユーザーの TGT ではありません。サービスは自分の TGT で TGS 要求を送り、どの利用者のチケットが欲しいかを `PA-FOR-USER`（または `PA-S4U-X509-USER`）に入れます。`PA-FOR-USER` は暗号化されず、チェックサムで改ざんを防ぎます[[10]](#ch31-ref-10)。KDC のユーザーの解決、サービスの設定、認証ポリシーが条件になります。

従来の制約付き委任を設定した前段では、`TRUSTED_TO_AUTH_FOR_DELEGATION`（`0x1000000`）があるときにだけ、KDC は S4U2Self で発行するチケットに `forwardable` フラグを付けます[[10]](#ch31-ref-10)[[33]](#ch31-ref-33)。ただし、利用者が委任不可、または Protected Users のメンバーである場合は付けません。また、S4U2Self で発行したチケットの PAC には `S-1-18-1` ではなく `S-1-18-2`（サービスが主張した身元）が入ります。この `forwardable` の有無が、次の S4U2Proxy で委任できるかどうかを決めます（[3.6.5節](#ch31-delegation-e8c8180)）。

プロトコル変換によって得たチケットは、ユーザーが実際に KDC に秘密を提示した初期認証とは由来が異なります。サービスが身元を主張するので、前段が別の方式の認証を正しく検証していることが前提になります。偽のユーザー名を受け付けて S4U に流すと、安全な認証の設計になりません。

サービスが `LsaLogonUser` に `KERB_S4U_LOGON` を渡し、S4U の要求で利用者を認証してトークンを得るとき、トークンの偽装レベルは呼び出し元の権利で決まります。Impersonation レベルのトークンを得るには、呼び出し元が `SeTcbPrivilege`（オペレーティング システムの一部として機能）をそのコンピューターで持っている必要があり、持たないサービス アカウントには Identification レベルのトークンが返ります[[63]](#ch31-ref-63)。この呼び出しが成功する条件は次のとおりです[[63]](#ch31-ref-63)。

| 条件 | 内容 |
|---|---|
| 呼び出し元のアカウント | ドメインのアカウントであること（ドメイン メンバーの `LOCAL_SYSTEM` を含む） |
| 利用者のグループ所属の読み取り | 呼び出し元が `Pre-Windows 2000 Compatible Access` のメンバーであるか、利用者のグループ所属を読み取れること。`Windows Authorization Access Group` のメンバーであれば読み取りが保証される |

Identification レベルのトークンでは、利用者としてリソースにアクセスすることはできないので、Impersonation レベルのトークンと同じように扱ってはなりません（偽装レベルは[第37章 2.6節](37-access-tokens.md#ch37-impersonation-level)）。また、S4U を成立させるために、任意のアプリケーションに TCB 権利を広く与えることは推奨されません。

<a id="ch31-delegation-e8c8180" name="ch31-delegation-e8c8180"></a>

#### 3.6.5 S4U2Proxy と従来の制約付き委任

S4U2Proxy は、前段が、自分宛ての利用者のサービスチケットを証拠のチケット（evidence ticket）として用い、後段宛てのチケットを利用者として要求する拡張です。前段は、自分の TGT、証拠のチケット、対象の SPN を KDC に送り、KDC は委任の許可の条件を確かめたうえでチケットを発行します。ユーザーのパスワードを後段に再送する仕組みではありません。[[10]](#ch31-ref-10) S4U2Self と S4U2Proxy を組み合わせた処理の流れを[図31-42](#figure-31-kerberos-23)に示します。

<a id="figure-31-kerberos-23" name="figure-31-kerberos-23"></a>

![図31-42 S4U2Self と S4U2Proxy の流れ](../images/31-kerberos-23.png)

**図31-42**　S4U2Self と S4U2Proxy の流れ

[図31-42](#figure-31-kerberos-23)のとおり、前段のサービスはまず①②の S4U2Self で自分宛ての利用者のサービスチケットを証拠のチケットとして KDC から取得します。次に③の S4U2Proxy でその証拠のチケットを添えて後段宛てのチケットを要求し、KDC が委任の許可を確かめたうえで④でチケットを発行します。最後に前段は受け取ったチケットで利用者として⑤の AP_REQ を後段へ送り、後段が利用者の ACL に従ってアクセス可否を判定します。

従来の制約付き委任では、前段のアカウントの `msDS-AllowedToDelegateTo` に、許可する対象の SPN を設定します。KDC は、要求された後段が許可の範囲かを確認します。管理画面の選択肢のうち「Kerberos のみを使う」（Use Kerberos only）は `msDS-AllowedToDelegateTo` だけを使い、「任意の認証プロトコルを使う」（Use any authentication protocol）を選ぶと、`userAccountControl` の `TRUSTED_TO_AUTH_FOR_DELEGATION`（`0x1000000`）が加わります。非制約委任は `TRUSTED_FOR_DELEGATION`（`0x80000`）で表されます[[36]](#ch31-ref-36)。

「Kerberos のみを使う」と「任意の認証プロトコルを使う」の違いは、プロトコル変換を許すかどうか（S4U2Self のチケットに `forwardable` を付けるかどうか）です。従来の制約付き委任の S4U2Proxy は `forwardable` な証拠のチケットを要求するため、「Kerberos のみを使う」に設定された前段は、利用者が Kerberos で直接認証してきたチケットだけを後段へ委任できます。

従来の制約付き委任は前段と後段が同じドメインにある場合に限られ、設定にはドメイン管理者の権限が必要です[[11]](#ch31-ref-11)。

S4U2Proxy が失敗するときに確かめる順序は、[2.12.5節](#ch31-delegation-be05128)のとおりです。プロトコルの面では、証拠のチケットの `forwardable`、前段の主体、対象の SPN、許可リスト、ドメインと信頼の条件を確認します。

制約を SPN 単位で管理する場合、同じアカウントで多くのサービスを共有している構成では、実際の信頼の境界が SPN の文字列より広くなることがあります。そこで、サービス名と鍵を所有するアカウントを一体として設計し、前段が侵害されたときに、どの後段の主体まで影響が及ぶかを検討します。

実機で確かめる：[4.10.1 管理画面（委任タブ）での Kerberos のみとプロトコル変換の違い](#ch31-screen-verify-26-11-a-section)

<a id="ch31-delegation-7ec603c" name="ch31-delegation-7ec603c"></a>

#### 3.6.6 リソースベースの制約付き委任

リソースベースの制約付き委任（RBCD）は、後段のアカウントに、利用者の代理として接続してよい前段の主体を設定します。Windows Server 2012 以降の拡張で、前段と後段が別のドメインや信頼したフォレストにあっても構成でき、後段のリソースの所有者が受け入れを決められるモデルに変わります。[[11]](#ch31-ref-11)

`msDS-AllowedToActOnBehalfOfOtherIdentity` のセキュリティ記述子が、この許可を表します。PowerShell では、`Set-ADComputer` などの `-PrincipalsAllowedToDelegateToAccount` パラメーターでこの属性を設定し、`Get-ADComputer -Properties PrincipalsAllowedToDelegateToAccount` で読み取ります[[11]](#ch31-ref-11)。Windows Server 2012 の `domainprep`（操作 81）は、ドメイン[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）のルートに、既定の継承[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）を設定します。この ACE は、すべてのオブジェクトで `Principal Self`（`NT AUTHORITY\SELF`）に `msDS-AllowedToActOnBehalfOfOtherIdentity` の読み書きを許します。そのため、コンピューター アカウントは、自分の RBCD の許可リストを自分で更新できます[[44]](#ch31-ref-44)。この属性の書き込み権限は、前段が利用者として後段に到達する経路を作れる能力です。一般のコンピューター管理権限の一部として広く与えると、意図しない前段が利用者になりすませる経路が作られ得ます（悪用の手口と防御は[第62章 3.4.2節](62-security-attacks-defense-tier-model.md#ch62-delegation-and-policy-c832a20)で扱います）。

RBCD では、KDC が `TRUSTED_TO_AUTH_FOR_DELEGATION` の有無にかかわらずプロトコル変換を許すため、後段側は認可時に専用の SID で由来を区別します[[11]](#ch31-ref-11)。`S-1-18-1` は認証機関によって資格情報の所持に基づいて身元が主張されたこと、`S-1-18-2` はサービスによって身元が主張されたことを表します。

実機で確かめる：[4.10.2 3種類の委任が AD のどの属性に保存されるか](#ch31-screen-verify-26-12-section)

<a id="ch31-pkinit-fast-and-claims" name="ch31-pkinit-fast-and-claims"></a>

### 3.7 拡張認証仕様（PKINIT・FAST・クレーム・User-to-user）

前提：[2.3 AS 交換と事前認証](#ch31-as-tgs-ap-exchanges)、[3.1.4 公開鍵](#ch31-keys-and-kvno-9307ae9)

AS 交換の事前認証は、パスワードから作る鍵だけでなく、公開鍵でも行えます。スマートカードと [Windows Hello for Business](../GLOSSARY.md#term-whfb) がその例です。事前認証の交換を保護する FAST、認可にデバイスの情報を加えるクレームと複合 ID、長期鍵を持たない受信側のための User-to-user 認証も、基本の 3つの交換を拡張する仕様です。資格情報の入力からログオン セッションの作成までの処理は対話型ログオン側と連携して進みます（[第33章 3.1節](33-interactive-logon.md#ch33-smart-card-logon)）。

<a id="ch31-pkinit-fast-and-claims-b082656" name="ch31-pkinit-fast-and-claims-b082656"></a>

#### 3.7.1 スマートカードと所持証明

スマートカードでログオンすると、カードや鍵プロバイダーが秘密鍵の操作を行い、ユーザー証明書と、それに対応する秘密鍵を持っていることを、AS の事前認証で示します。PIN はローカルで秘密鍵の利用を許可するもので、KDC が PIN をユーザーのドメイン パスワードとして検証するわけではありません。

スマートカードなどの証明書信頼では、KDC はユーザー証明書をアカウントに対応付け、証明書チェーン、用途、期限、失効、公開鍵方式の署名などを検証します。クライアント側も、KDC の公開鍵認証に必要な証明書と信頼を検証します。一方、[3.7.4節](#ch31-pkinit-fast-and-claims-869af74)で扱う鍵信頼では、本人確認の根拠は AD に登録された公開鍵で、ユーザー側の証明機関（[CA](../GLOSSARY.md#term-ca)）のチェーンの信頼は根拠にしません。このように、ユーザー側の CA チェーンの信頼が要るかどうかは、PKINIT の方式によって違います。どちらも、秘密鍵を持っていることの証明が必要であり、証明書のテキストや UPN だけを送ればログオンできる方式ではありません。[[21]](#ch31-ref-21)[[23]](#ch31-ref-23)

<a id="ch31-pkinit-fast-and-claims-a4373ba" name="ch31-pkinit-fast-and-claims-a4373ba"></a>

#### 3.7.2 鍵合意と応答の鍵

PKINIT は、公開鍵による鍵合意を使って AS 応答を保護するための鍵を確立します。公開鍵の役割は初期認証と応答の鍵の保護に限られ、その後の TGT、TGS、AP は短期の対称鍵とチケットの基本構造を使います。

初期認証では公開鍵で署名しますが、**AS 応答の鍵を届ける方式**は、これとは別に選ばれます。**Windows Server 2025 は RFC 4556 §3.2.3.2 の Public Key Encryption（RSA 暗号化）方式をサポートせず、この方式の要求には `KRB_ERROR_GENERIC` を返します**[[22]](#ch31-ref-22)。また、Credential Guard を有効にしたクライアントも RSA 暗号化方式の PKINIT を使えません[[59]](#ch31-ref-59)。現行の Windows 環境では Diffie-Hellman（DH）鍵合意方式が前提になります。`KRB_ERROR_GENERIC` が出た場合は、証明書チェーンやアカウントのマッピングだけでなく、クライアントが要求した応答鍵の方式も確認します[[22]](#ch31-ref-22)。なお、Windows Server 2025 では PKINIT が使う暗号アルゴリズムを固定せず、より多くのアルゴリズムを選べるよう実装が改められています[[12]](#ch31-ref-12)。

PKINIT でサインインしたときだけ、KDC は PAC に資格情報のバッファー（`PAC_CREDENTIAL_INFO`）を入れます[[6]](#ch31-ref-6)。中身は NTLM の認証に使う利用者の資格情報（`PAC_CREDENTIAL_DATA`）で、AS 応答の鍵で暗号化されているため、復号できるのは AS 応答を受け取ったクライアントだけです。スマートカードや Windows Hello for Business のようにパスワードを入力せずにサインインした利用者が NTLM の接続もできるのは、この仕組みによります。

<a id="ch31-pkinit-fast-and-claims-65cfacb" name="ch31-pkinit-fast-and-claims-65cfacb"></a>

#### 3.7.3 証明書マッピングと NTAuth 検査

KB5014754 で予告された 2025年2月11日の更新以降、KDC は証明書と AD アカウントの**強い証明書マッピング**（SID 拡張または強い明示マッピング）を既定で要求します[[54]](#ch31-ref-54)。さらに 2025年9月9日以降の更新を適用した DC では、互換モードへ戻す設定（`StrongCertificateBindingEnforcement`）もサポートされなくなりました[[54]](#ch31-ref-54)。UPN の一致だけに頼る証明書は、更新済みの DC で拒否され、System ログにイベント 39（ソース Kdcsvc）が記録されます（日程と対応手順の詳細は[第58章 3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline)）。

CVE-2025-26647 への対策（KB5057784）により、アカウントの `altSecurityIdentities` に明示的な証明書マッピング（SKI［サブジェクト キー識別子］など）がある場合に、その証明書の発行元 CA が NTAuth ストア（`NTAuthCertificates`）にあるかも KDC が検証するようになりました[[55]](#ch31-ref-55)。2025年4月8日の更新で監査モード（`AllowNtAuthPolicyBypass=1`、System ログに KDC イベント 45）が既定になり、2025年7月の更新で強制モード（値 `2`）が既定へ移りました。拒否した要求には、KDC の汎用の PKINIT 失敗イベント 21 が記録されます。2025年10月以降はバイパス用レジストリ値のサポートも廃止されています[[55]](#ch31-ref-55)。なお、Windows Hello for Business の鍵信頼やドメイン参加デバイスの公開鍵認証でイベント 45 が出たケースは、KB5057784 に既知の問題として記載されています。

スマートカードのログオンが失敗する場所は多いので、リーダーと PIN、秘密鍵の操作、証明書の信頼（NTAuth ストアを含む）、失効の確認、[強い証明書マッピング](../GLOSSARY.md#term-strong-certificate-mapping)、KDC 証明書、Kerberos の時刻を、1つずつ切り分けて調べます。公開鍵認証での AS の失敗は、サービスチケットの RC4 の問題とは別の原因で起きます。

<a id="ch31-pkinit-fast-and-claims-869af74" name="ch31-pkinit-fast-and-claims-869af74"></a>

#### 3.7.4 鍵信頼と Windows Hello for Business

Windows Hello for Business の鍵信頼（key trust）は、ユーザーの公開鍵を自己署名証明書の形式で AS 要求に載せ、対応する秘密鍵で事前認証データに署名します。信頼の根拠は AD の対象アカウントに正当に登録された公開鍵であり、その自己署名証明書を CA が承認したことではありません。MS-PKCA の Key Trust は、AD をアカウントのデータベースに使う KDC に対し、`msDS-KeyCredentialLink` が提示されたものと同じ公開鍵を含むことを確認するよう、必須の要件を定めています。[[21]](#ch31-ref-21)[[23]](#ch31-ref-23)

KDC が公開鍵で見つけたアカウントと、cname で見つけたアカウントが食い違う場合、仕様は KDC_ERR_CLIENT_NAME_MISMATCH を返すよう定めています。提示された公開鍵がアカウントに登録された鍵と一致し、その鍵で信頼される場合には、ユーザー側の証明書のチェーン検証のエラーを無視するものと、仕様上はされています。これは、登録済みの鍵の一致と署名の検証を本人確認の根拠にするという意味であり、任意の自己署名証明書を受け入れる許可ではありません。[[21]](#ch31-ref-21)

ユーザー側に CA が発行した証明書が不要でも、**クライアントによる KDC 証明書の検証は別に残ります**。クライアントは、KDC 証明書の信頼チェーン、期限、失効、KDC Authentication の用途、対象ドメインに対応する名前などを確認します[[23]](#ch31-ref-23)。ユーザー側の証明書の検証が要らない鍵信頼でも、KDC 証明書の検証は省略できません。

ハイブリッドの鍵信頼では、登録した公開鍵が AD に同期されることと、初回に必要な DC への到達性が条件になります。同期の前や、別の DC に複製される前は、秘密鍵を正しく使えても、アカウント側に対応する鍵が見つからない場合があります。

Windows Server 2016 の `domainprep` は、ドメインのルートに `CN=Keys` コンテナーを作り（操作 82）、`Key Admins` と `Enterprise Key Admins` に `msDS-KeyCredentialLink` の書き込みを許す ACE を加えます（操作 85）[[44]](#ch31-ref-44)。この属性に書き込める主体は、そのアカウントでサインインできる鍵を登録できます。そのため、この属性の書き込み権限は、一般のユーザー属性の書き込み権限と同じようには与えません（悪用と防御は[第62章 3.6.1節](62-security-attacks-defense-tier-model.md#ch62-hybrid-identity-protection-76ad24c)）。

公開鍵や鍵信頼で認証したトークンには、認証方式や鍵の性質を表す特殊な SID が加わり、アクセス制御の条件に利用できます[[46]](#ch31-ref-46)（SID の一覧は[第36章 2.5節](36-security-identifiers.md#ch36-well-known-sids)）。

| SID | 名前 | 意味 |
| --- | --- | --- |
| `S-1-18-3` | Fresh Public Key Identity | 今回のサインインで公開鍵の資格情報を持っていることを示した |
| `S-1-18-4` | Key Trust Identity | 鍵信頼（Key Trust）で認証した |
| `S-1-18-5` | MFA Key Property | 多要素認証の性質を持つ鍵で認証した |
| `S-1-18-6` | Attested Key Property | ハードウェア構成証明された鍵で認証した |

公開鍵でアカウントを探す処理（鍵信頼）に対応する KDC は、Windows Server 2016 以降です[[22]](#ch31-ref-22)。鍵信頼（key trust）、証明書信頼（certificate trust）、[クラウド Kerberos 信頼](../GLOSSARY.md#term-cloud-kerberos-trust)（cloud Kerberos trust）は、それぞれ信頼と取得の経路が異なります。Hello は入力の方式であり、信頼の方式ではないので、Hello を使うサインインがすべて PKINIT の証明書信頼とは限りません。鍵信頼では KDC は登録された公開鍵を確かめ、証明書信頼では CA が発行した証明書を確かめます[[22]](#ch31-ref-22)[[23]](#ch31-ref-23)。証明書信頼と鍵信頼で KDC が検証する対象の違いを[図31-43](#figure-31-kerberos-25)で比較します。

<a id="figure-31-kerberos-25" name="figure-31-kerberos-25"></a>

![図31-43 証明書信頼と鍵信頼で KDC が確かめるもの](../images/31-kerberos-25.png)

**図31-43**　証明書信頼と鍵信頼で KDC が確かめるもの

[図31-43](#figure-31-kerberos-25)に示すとおり、証明書信頼と鍵信頼のどちらもクライアントが秘密鍵を所持していることを AS 要求の事前認証で示しますが、KDC が信頼の根拠として検証する対象が異なります。証明書信頼では CA が発行した証明書のチェーン・用途・有効期限・失効状態と、証明書とアカウントの対応付けを検証します。一方、鍵信頼ではアカウントの `msDS-KeyCredentialLink` に登録された公開鍵と一致するかどうかを確認し、CA の承認は根拠にしません。なお、KDC 側の証明書をクライアントが検証する点はどちらの方式でも共通です。

<a id="ch31-observe-pkinit-kdc-certificate" name="ch31-observe-pkinit-kdc-certificate"></a>
<a id="ch31-screen-verify-26-38-section" name="ch31-screen-verify-26-38-section"></a>

#### 3.7.5 ドメインコントローラーの証明書の EKU の表示

PKINIT で KDC がクライアントに提示する証明書には、拡張キー使用法（EKU）の `KDC Authentication` が必要です。ドメインコントローラーの管理者権限の PowerShell でローカル コンピューターの証明書ストア（`Cert:\LocalMachine\My`）を一覧表示すると、各証明書の EKU を読み取れます。

```powershell
Get-ChildItem Cert:\LocalMachine\My | Format-List Subject, NotAfter, @{n='EKU';e={$_.EnhancedKeyUsageList.FriendlyName -join ', '}}
```

<a id="ch31-screen-verify-26-38" name="ch31-screen-verify-26-38"></a>

![画面31-6 ドメインコントローラーの証明書の EKU](../images/captures/VERIFY-31-38.png)

**画面31-6**　ドメインコントローラーの証明書の EKU

[画面31-6](#ch31-screen-verify-26-38)では、ドメインコントローラーの証明書は 1つだけで、EKU は `Client Authentication, Server Authentication` の 2つです。KDC の用途である `KDC Authentication` と、`Smart Card Logon` はありません。これは、旧来の `Domain Controller` テンプレートの証明書だけが入っているときの典型的な状態です。`KDC Authentication` を含むのは `Kerberos Authentication` テンプレート（またはそれを元にした DC 用のテンプレート）の証明書で、`Domain Controller Authentication` テンプレートの証明書には含まれません。KDC 用の証明書は `Kerberos Authentication` テンプレートで発行します[[49]](#ch31-ref-49)。

<a id="ch31-screen-verify-26-37-a-section" name="ch31-screen-verify-26-37-a-section"></a>

#### 3.7.6 KDC の証明書警告イベント（32 と 29）の表示

ドメインコントローラーに適切な KDC 証明書がないと、KDC は System ログに警告イベントを記録します。ドメインコントローラーのイベント ビューアー（`eventvwr.msc`）で `Windows Logs` → `System`（Windows ログ → システム）を開き、ソース `Kerberos-Key-Distribution-Center`（KB などでは Kdcsvc と表記され、プロバイダー名は `Microsoft-Windows-Kerberos-Key-Distribution-Center` です）とイベント ID `32`・`29` で絞り込みます（ID だけで絞ると別ソースの同じ番号が混ざるため、ソースも指定します）。PowerShell で同じイベントを探す確認コマンドの例は次のとおりです。

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Kerberos-Key-Distribution-Center'; Id = 19, 29, 32 } -MaxEvents 6 |
    Format-Table TimeCreated, Id, LevelDisplayName -AutoSize
```

<a id="ch31-screen-verify-26-37-a" name="ch31-screen-verify-26-37-a"></a>

![画面31-7a Kdcsvc のイベント 32（KDC の EKU がない証明書）](../images/captures/VERIFY-31-37-a.png)

**画面31-7a**　Kdcsvc のイベント 32（KDC の EKU がない証明書）

<a id="ch31-screen-verify-26-37-b" name="ch31-screen-verify-26-37-b"></a>

![画面31-7b Kdcsvc のイベント 29（使える KDC 証明書がない）](../images/captures/VERIFY-31-37-b.png)

**画面31-7b**　Kdcsvc のイベント 29（使える KDC 証明書がない）

| イベント ID | レベル | 記録される内容 | [3.7.5節](#ch31-screen-verify-26-38-section)の状態との関係 |
| --- | --- | --- | --- |
| `32`（[画面31-7a](#ch31-screen-verify-26-37-a)） | `Warning` | KDC が KDC の EKU を持たない証明書を使っている。デバイス証明書のログオンと、ドメイン非参加端末のスマートカード ログオンが失敗することがある | DC の証明書に `KDC Authentication` がない |
| `29`（[画面31-7b](#ch31-screen-verify-26-37-b)） | `Warning` | スマートカード ログオンに使える KDC 証明書が見つからない、または検証できない | 同じ状態のため、使える KDC 証明書が見つからない |

[画面31-7a](#ch31-screen-verify-26-37-a)のイベント 32 のメッセージには、`Kerberos Authentication` テンプレートの KDC 証明書を登録すると警告が消える、と書かれています。[画面31-7b](#ch31-screen-verify-26-37-b)のイベント 29 のメッセージには、既存の KDC 証明書を `certutil.exe` で確かめるか、新しい KDC 証明書を登録するよう書かれています。

同じ System ログには、関連するイベントも記録されます。実際にスマートカード ログオンが試みられて失敗すると、同じソースにイベント 19（`Error`）が残ります。明示的マッピング（`altSecurityIdentities`）された証明書の発行元 CA が NTAuth ストアにない場合は、KB5057784 のイベント 45（監査）または 21（強制による拒否。NTAuth 以外の PKINIT の失敗でも記録される汎用のイベント）が記録されます（[3.7.3節](#ch31-pkinit-fast-and-claims-65cfacb)）[[55]](#ch31-ref-55)。KDC のそのほかの運用イベントは[第71章 4.6節](71-ad-operational-event-logs.md#ch71-observe-kdc)に一覧があります。

公開鍵による事前認証は、KDC が有効な KDC 証明書を提示できることが前提です。スマートカードや鍵信頼のサインインが失敗したときは、アカウントの対応付けや PIN を調べる前に、DC のこれらのイベントを見ます。

<a id="ch31-pkinit-fast-and-claims-9692f4c" name="ch31-pkinit-fast-and-claims-9692f4c"></a>

#### 3.7.7 スマートカードのログオンが失敗する例

例として、PIN は受け入れられるが、KDC が証明書をユーザーに強く対応付けられない場合を考えます。ローカルの秘密鍵の操作は成功しても、AS の PKINIT 認証は失敗し得ます（強制では、DC の System ログにイベント 39 が記録されます）。PIN を何度変えても、アカウントのマッピングの問題は解決しません。

別のケースでは、ユーザー証明書は有効でも、クライアントが KDC の証明書や信頼を検証できません。この場合は、DC とクライアントの双方で、KDC 証明書の EKU、信頼チェーン、DC 上での秘密鍵の利用権限、失効情報の取得経路を確認します。ユーザー証明書と KDC 証明書は、役割が対称に見えても、別の対象です。

ネットワークが隔離され、失効情報の取得先に到達できない場合、パスワードによるログオンは通るのに、カード型だけが失敗することがあります。KDC の 88番が通るだけでは、証明書に関する到達性のすべてを満たしたことになりません。必要な証明書チェーンと失効の検証の経路を調べます。

更新済みの DC では強い証明書マッピングの強制を無効にする設定はもうサポートされていないため、SID 拡張を含めた証明書の再発行か、強い明示マッピングで対応します[[54]](#ch31-ref-54)。[証明書テンプレート](../GLOSSARY.md#term-certificate-template)、証明書の発行、アカウントのマッピングを、強い証明書マッピングの要件に合わせて整えます。パスワード型のサービスに RC4 の例外を設けるかどうかは、サービスチケットの暗号化の種類の問題であり、PKINIT の証明書の信頼とは別に判断します。

<a id="ch31-pkinit-fast-and-claims-54f9e10" name="ch31-pkinit-fast-and-claims-54f9e10"></a>

#### 3.7.8 FAST（Kerberos armoring）とクレーム・複合 ID

FAST は、Windows では **Kerberos armoring（アーマリング）** として実装される事前認証の保護機構です。ドメインに参加したコンピューターは、自分の TGT のセッション鍵と、要求ごとに作るサブキーから防御用の鍵（アーマー鍵）を作り、その鍵でユーザーの事前認証データを包んで送ります。TGT は KDC へ一緒に送り、KDC も同じ鍵を作れるようにします。事前認証のデータを盗聴しても、パスワードをオフラインで推測する手掛かりになりにくくなります。KDC のエラー応答にも署名が付くため、エラーを偽って弱い方式へ誘導するダウングレードなどの改ざんを見破れます[[60]](#ch31-ref-60)。FAST は、KDC の 88番の通信を TLS で包むのではなく、Kerberos のメッセージの内側で事前認証データを保護します。

Kerberos armoring とクレームを有効にするには、DC 側とクライアント側それぞれにグループポリシーを設定します（[3.9節](#ch31-values-and-limits)）。

| 対象 | グループポリシー名 | 主な選択肢と条件 |
| --- | --- | --- |
| ドメインコントローラー | KDC support for claims, compound authentication and Kerberos armoring | `Supported` / `Always provide claims` / `Fail unarmored authentication requests`（後ろの 2つは[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）Windows Server 2012 以上が必要） |
| クライアント端末 | Kerberos client support for claims, compound authentication and Kerberos armoring | 有効化することでコンピューター TGT による Kerberos armoring とクレーム要求を行う |

`Fail unarmored authentication requests` を有効にすると、FAST に対応しないクライアントや Kerberos armoring の設定が無効な端末からの要求は拒否されるため、展開前にすべてのクライアントとサービスの対応状況を確かめます。

Windows のクレームと複合 ID は、ユーザーだけでなくデバイスの情報も認可に提供します。PAC にユーザーやデバイスのクレームと SID が入り、条件付き ACE や中央アクセス ポリシーで使われる場合があります（詳細は[第38章 2.4節](38-security-descriptors-acls.md#ch38-ace-evaluation)と[第37章 3.4節](37-access-tokens.md#ch37-claims-integrity)）。`msDS-SupportedEncryptionTypes` に FAST や compound ID、claims のビットが立っていても、それだけでは、その機能が実際に使われた証拠になりません。また、クロスフォレストでは SID とクレームのフィルタリングや変換が関係し、KB5037754 の受信側の PAC 検証でデバイス情報や複合 ID が除去されるイベント（イベント 21）が記録されることがあります[[8]](#ch31-ref-8)。

<a id="ch31-as-tgs-ap-exchanges-0eb3a59" name="ch31-as-tgs-ap-exchanges-0eb3a59"></a>
<a id="ch31-as-tgs-ap-exchanges-132c742" name="ch31-as-tgs-ap-exchanges-132c742"></a>

#### 3.7.9 User-to-user 認証と長期鍵を持たない受信側

ここまでの AP 交換は、サービスが自分のアカウントの長期鍵でチケットを復号できることを前提にしていました。しかし、利用者のコンテキストで起動したプロセスなどは、TGT とセッション鍵は持っていても、そのユーザーの長期鍵は持っていないことがあります。このようなプロセスは、長期鍵で暗号化したチケットを渡されても復号できません。標準の Kerberos は、このような受信側のために User-to-user 認証を定めています。

<a id="ch31-as-tgs-ap-exchanges-34d37b9" name="ch31-as-tgs-ap-exchanges-34d37b9"></a>

#### 3.7.10 additional-tickets と ENC-TKT-IN-SKEY

クライアントは、受信側の TGT を `additional-tickets`（追加のチケットを入れる欄）に含め、ENC-TKT-IN-SKEY を要求します。KDC はその TGT を検証して、受信側の TGT のセッション鍵を得て、通常の長期サービス鍵の代わりに、その鍵でサービスチケットを保護します。受信側は自分の TGT に対応する鍵を使ってチケットを処理できます。

受信側がクライアントに渡すのは、自分の TGT の暗号化されたバイト列だけで、TGT のセッション鍵は渡しません。KDC が TGT を開いてセッション鍵を取り出すので、クライアントがセッション鍵を知らなくても、この方式が成立します。

KDC がチケットの暗号化部分を保護する鍵が、通常のサービス認証と User-to-user 認証でどう異なるかを[図31-44](#figure-31-kerberos-11)で比較します。

<a id="figure-31-kerberos-11" name="figure-31-kerberos-11"></a>

![図31-44 通常のサービス認証と User-to-user 認証](../images/31-kerberos-11.png)

**図31-44**　通常のサービス認証と User-to-user 認証

[図31-44](#figure-31-kerberos-11)で比べると、通常のサービス認証では KDC がサービスの長期鍵でチケットを暗号化し、サービス側が自身の長期鍵で復号します。これに対して User-to-user 認証では、受信側が長期鍵を使えないため、KDC が要求に添えられた受信側の TGT を開いてそのセッション鍵を取り出し、そのセッション鍵でチケットを保護します。

<a id="ch31-as-tgs-ap-exchanges-3532a97" name="ch31-as-tgs-ap-exchanges-3532a97"></a>

#### 3.7.11 現行の環境での扱い

サービスが、SPN を登録したアカウントの長期鍵でチケットを復号できる通常の構成では、User-to-user は使われません。User-to-user が使われるのは、受信側が長期鍵を使えず、クライアントが受信側の TGT を得て、ENC-TKT-IN-SKEY を付けた TGS 要求を送る場合です。標準の Kerberos は、この方式が必要なことを伝えるエラーとして、KDC の `KDC_ERR_MUST_USE_USER2USER`（27）とサービスの `KRB_AP_ERR_USER_TO_USER_REQUIRED`（69）を定めています[[50]](#ch31-ref-50)。User-to-user が成り立つには、クライアントと受信側の実装（Windows では SSPI の Kerberos パッケージ）、受信側の資格情報のコンテキスト、KDC の条件、サービスのプロトコルがそろう必要があります。

User-to-user のチケットがキャッシュされるかどうかは、実装によって異なります。

<a id="ch31-version-differences" name="ch31-version-differences"></a>

### 3.8 バージョンによる違いと非 Windows 実装との相互運用

前提：[2.13 暗号化の種類の選択と 2026年の RC4 の既定](#ch31-encryption-basics)、[3.4 暗号化の種類の番号と KB5073381 の段階](#ch31-encryption-selection)、[3.5 PAC 署名・検証の強制と信頼境界のフィルタリング](#ch31-pac-enforcement-and-filtering)

Kerberos の標準に対応していても、OS のバージョン、更新、機能レベル、明示したポリシーによって使える機能と既定の動作が異なります。Windows の中では、既定の動作が Windows Server 2025 の DC だけで変わった項目が多くあります。非 Windows の実装との間では、Windows 独自の拡張への対応が相互運用の条件になります。

<a id="ch31-version-differences-06dcbf3" name="ch31-version-differences-06dcbf3"></a>

#### 3.8.1 Windows Server のバージョンごとの既定の違い

Windows Server 2016 から Windows Server 2025 にかけての、Kerberos に関わる主な仕様と既定の違いは次のとおりです。

| 項目 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
| --- | --- | --- | --- | --- |
| KDC による RC4 の TGT 発行[[12]](#ch31-ref-12)[[15]](#ch31-ref-15) | 発行し得る | 発行し得る | 発行し得る | 発行しない（AES のみ） |
| DES 暗号[[13]](#ch31-ref-13) | 既定無効 | 既定無効 | 既定無効 | 削除 |
| AES-SHA2（ビット `0x40`/`0x80`）[[40]](#ch31-ref-40) | 非対応 | 非対応 | 非対応 | 対応（既定無効） |
| ローカルの `SupportedEncryptionTypes`（`Lsa\Kerberos\Parameters`）[[2]](#ch31-ref-2) | 参照する | 参照する | 参照する | 読まない（グループポリシーを使用） |
| `DefaultEncryptionType`（事前認証の既定暗号）[[34]](#ch31-ref-34) | 参照する | 参照する | 参照する | 使われない |
| `StronglyEncryptDatagram` の既定値[[34]](#ch31-ref-34) | 0 | 0 | 0 | 1 |
| 4768／4769 の詳細暗号欄[[15]](#ch31-ref-15) | 2025年1月以降の累積更新で対応 | 対応 | 対応 | 対応 |
| 4768／4769 の `MSDS-SupportedEncryptionTypes` 表示[[15]](#ch31-ref-15) | DES・RC4 を常に追加表示 | DES・RC4 を常に追加表示 | DES・RC4 を常に追加表示 | DES・RC4 を加えない（明示した値は表示） |
| PKINIT 応答鍵の RSA 暗号化方式[[22]](#ch31-ref-22) | 対応 | 対応 | 対応 | 非対応（`KRB_ERROR_GENERIC`） |
| PKINIT の鍵信頼（`msDS-KeyCredentialLink`）[[22]](#ch31-ref-22) | 対応 | 対応 | 対応 | 対応 |
| KB5073381 の未設定既定 `0x18`[[3]](#ch31-ref-3) | 2026-04-14 以降の更新で共通 | 2026-04-14 以降の更新で共通 | 2026-04-14 以降の更新で共通 | 2026-04-14 以降の更新で共通 |

表のとおり、既定の動作が Windows Server 2025 の DC だけで異なる項目が多くあります。そのため、Windows Server 2025 と 2022 以前の DC が混在するドメインでは、どの DC がチケットを発行したかを、イベント 4768／4769 が記録された DC と `klist` の `Kdc Called` で確かめます。

<a id="ch31-version-differences-22cdf0f" name="ch31-version-differences-22cdf0f"></a>

#### 3.8.2 非 Windows の実装との相互運用

Kerberos は標準に基づきますが、Windows の PAC、S4U、名前のマッピング、暗号の能力、事前認証、FAST、チャネルバインディングなどの拡張が、相互運用の条件に関係します。製品が Kerberos バージョン 5 への対応を表明していても、これらの拡張にどこまで対応しているかは製品ごとに異なります。

非 Windows のサービスでは、主体名（principal 名）、realm の設定、DNS、時刻、keytab の SPN・enctype・kvno、ライブラリーのバージョン、PAC などの扱いを確認します。Windows の KDC がサービスチケットを発行できたことと、受信側のライブラリーがそれを正しく処理できることは、別の問題です。

非 Windows の KDC の realm と Windows のクライアントを組み合わせる場合は、AD のドメインに参加したときと比べて、主体や認可情報の一部が欠けることがあります。非 Windows の KDC の realm を Windows に登録する手順（`ksetup /addkdc` など）は、realm の構成ごとに必要な設定が異なるため、相手の製品の資料に合わせて確認します。チケットにクライアントのアドレスを求める 非 Windows の realm に対しては、`ksetup /setrealmflags <realm 名> sendaddress` で、その realm に限ってアドレスを送るように設定できます[[34]](#ch31-ref-34)（既定でアドレスを送らないことは[3.2.2節](#ch31-ticket-structure-and-lifetime-134cf9c)）。

KDC 側に監査のイベントがなくても、非 Windows のサービスが新しいチケットを受け入れられるとは限りません（[3.4.3節](#ch31-encryption-selection-0414b7a)）[[3]](#ch31-ref-3)。そのため、AES のチケットとセッション鍵、keytab の世代、ライブラリー、TLS と SASL を組み合わせたときの CBT、署名と暗号化（sealing）の実装を、実際のサービスで確かめます。

<a id="ch31-version-differences-bc02ecb" name="ch31-version-differences-bc02ecb"></a>

#### 3.8.3 2026年11月16日時点の暗号と PAC の強制の状態

2026年11月16日の時点で、弱い暗号に関する変更は次の 5つがあり、それぞれ対象が違います。

- Windows Server 2025 の KDC が TGT に RC4 を使わないこと
- Kerberos での RC4 の使用自体が Windows Server 2025 で非推奨になったこと[[13]](#ch31-ref-13)
- Windows Server 2025 で NTLMv1 と DES が削除されたこと
- NTLMv2 は非推奨だが、引き続き動作すること
- 2026年の更新（KB5073381）で、属性が未設定のサービスに対する既定が `0x18` になったこと

対象が違うので、「Kerberos と NTLM の弱い暗号がすべてなくなった」とまとめると、明示した例外や RC4 のサービスチケットが残り得ることを見落とします。

KB5073381 は、1月の監査、4月14日の既定の強制、7月の一時的なレジストリ値の撤去まで進んでいます（[2.13.3節](#ch31-encryption-selection-90262f2)）。KDC の既定やサービスの属性を明示している場合は、その値の影響が残るので、チケットの暗号化の種類とセッション鍵の暗号化の種類の両方を見て確かめます。監査のイベントがないことだけでは、非 Windows のサービスとの互換性は保証されません。

PAC に関する KB5008380、KB5020805、KB5037754 は、どれもすでに強制の段階にあります。古い互換用レジストリ値は更新済みの DC やサーバーでは読まれないため、障害の回避策になりません（[2.7.3節](#ch31-pac-and-authorization-3622604)、[3.5.1節](#ch31-pac-and-authorization-c2f54b3)）。署名、検証、信頼のフィルタリングが正しく通るように、更新を適用し、製品を対応したバージョンにします。これらがすべて通っても、対象の ACL による認可は、最後まで別に判定されます。

<a id="ch31-version-differences-capability-vs-usage" name="ch31-version-differences-capability-vs-usage"></a>
<a id="ch31-kerberos-diagnosis-3e36f60" name="ch31-kerberos-diagnosis-3e36f60"></a>
<a id="ch31-kerberos-diagnosis-c47a8b0" name="ch31-kerberos-diagnosis-c47a8b0"></a>

#### 3.8.4 対応していることと使われたことの区別

ある機能に対応していることと、その機能が実際の通信で使われたことは別です。機能が実際に使われるかどうかは、次の 5つの段階で別々に決まり、仕様や属性に対応の表示があるだけでは、実際の通信で使われた証拠になりません。

- クライアントやサーバーの実装が対応を通知している機能
- OS と更新プログラムが提供する機能
- ポリシーが許可している機能
- アプリケーションが要求した機能
- 実際に確立したセキュリティ コンテキストで使われた機能

FAST やクレームに対応していることを示すビット、AES-SHA2 が仕様にあること、RBCD に対応していることは、どれも今回の要求でそれが使われた証拠にはなりません。最終的な診断では、次の項目を 1組の事実として記録します。

- だれ（どの主体）が要求したか
- どの SPN と realm を求めたか
- どの DC で、どの暗号化の種類と鍵世代のチケットを得たか
- どのサービスで、何の検証に成功または失敗したか
- どのリソース操作が許可または拒否されたか

移行や暗号強化など設定を変更する前後の試験では、次の軸に分けて成功するケースと拒否されるべきケース（許可外の SPN、期限切れ、ACL 拒否など）の両方を確かめます。

| 試験軸 | 確認する事項 |
|---|---|
| 主体 | 人、コンピューター、ユーザーのアカウントで動かすサービス、gMSA、dMSA |
| 初期認証 | パスワード、PKINIT、既存コンテキスト、オフライン |
| チケット | 初期 TGT、紹介 TGT、個別サービスチケット、更新、S4U で得たチケット |
| 暗号 | チケットの暗号化の種類、セッション鍵、属性、利用可能鍵 |
| 名前 | UPN、SPN、別名、ポート、realm、DNS、ルーティング |
| 配置 | 同ドメイン、複数ドメイン、別フォレスト、RODC |
| ホスト | Windows のバージョン、非 Windows ライブラリー、keytab、ファーム |
| 保護 | PAC 強制、CBT、Credential Guard、委任不可の設定など |
| 結果 | 発行成功、AP の受け入れ、トークン、最終 ACL |

<a id="ch31-values-and-limits" name="ch31-values-and-limits"></a>

### 3.9 設定値・既定値・上限の一覧

この章で扱った Kerberos の主な設定値、既定値、プロトコル番号、上限の一覧です。説明している節と、実機で確かめる節を併記します。

| 項目 | 値・既定 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| コンピューター間の時刻同期の最大許容差 | 5分（Default Domain Policy の既定） | [2.5.3](#ch31-as-tgs-ap-exchanges-4c5e30d)、[2.6.1](#ch31-ticket-structure-and-lifetime-2ae3b61)、[2.11](#ch31-time-and-clock-skew) | [4.5.1](#ch31-screen-verify-26-05-section)、[4.9.1](#ch31-screen-verify-26-17-a-section) |
| ユーザー TGT の最大有効期間（`MaxTicketAge`） | 10時間（Default Domain Policy の既定） | [2.6.1](#ch31-ticket-structure-and-lifetime-2ae3b61) | [4.3.2](#ch31-screen-verify-26-03-section)、[4.5.1](#ch31-screen-verify-26-05-section) |
| ユーザー TGT の更新可能期間（`MaxRenewAge`） | 7日（Default Domain Policy の既定） | [2.6.1](#ch31-ticket-structure-and-lifetime-2ae3b61) | [4.3.2](#ch31-screen-verify-26-03-section)、[4.5.1](#ch31-screen-verify-26-05-section) |
| サービスチケットの最大有効期間（`MaxServiceAge`） | 600分（10時間、Default Domain Policy の既定） | [2.6.1](#ch31-ticket-structure-and-lifetime-2ae3b61) | [4.5.1](#ch31-screen-verify-26-05-section) |
| Protected Users メンバーの TGT 有効期間・更新期間 | 既定で 240分（4時間）。認証ポリシーで TGT の有効期間を指定すると、その値（更新不可）。委任は不可 | [2.6.1](#ch31-ticket-structure-and-lifetime-2ae3b61)、[2.12.6](#ch31-delegation-6198525) | [4.5.2](#ch31-observe-protected-users-lifetime) |
| TGT の更新とキャッシュの再利用に関わるクライアントの値 | `TgtRenewalTime`=600秒（TGT の更新を試みる時期を決める値）、`SkewTime`=5分（クライアントと、サーバーまたは KDC の間で許される時刻差の最大値。期限が現在時刻＋`SkewTime` より前のチケットは再利用しない）[[34]](#ch31-ref-34) | [2.6.1](#ch31-ticket-structure-and-lifetime-2ae3b61) | ― |
| チケットのアドレス（`caddr`）の設定 | クライアント `ClientIpAddresses`=0、KDC `KdcUseClientAddresses`=0、`KdcDontCheckAddresses`=1（既定ではアドレスを入れず、検査もしない）[[34]](#ch31-ref-34) | [3.2.2](#ch31-ticket-structure-and-lifetime-134cf9c)、[3.8.2](#ch31-version-differences-22cdf0f) | ― |
| クライアントが紹介でたどれる上限 | AD 制限一覧では 10本の信頼リンク[[45]](#ch31-ref-45)。クライアントの `MaxReferralCount` 既定は 6回[[34]](#ch31-ref-34) | [2.8.3](#ch31-realm-referrals-c408bcf) | ― |
| クライアントの KDC 探索・再試行・SPN 負キャッシュ既定 | `KdcSendRetries`=3、`KdcWaitTime`=10秒、`NearKdcTimeout`=30分、`FarKdcTimeout`=10分、`SpnCacheTimeout`=15分[[34]](#ch31-ref-34) | [2.9.1](#ch31-names-transport-and-time-35fe3df)、[2.10.2](#ch31-names-transport-and-time-802fd11) | [2.10.3](#ch31-observe-kdc-srv) |
| KDC 通信ポート（AS / TGS） | TCP / UDP 88（パスワード変更は TCP / UDP 464） | [3.3.4](#ch31-names-transport-and-time-b27280f) | [4.13.1](#ch31-observe-tgs-req-port88-pktmon) |
| `MaxPacketSize`（クライアントが UDP を使う上限） | `0`（Windows Vista 以降の既定。常に TCP 88 を使用。旧既定は 1,465バイト）[[34]](#ch31-ref-34) | [3.3.3](#ch31-names-transport-and-time-75d5da8) | [4.13.2](#ch31-observe-kerberos-maxpacketsize-tcp88)、[4.13.3](#ch31-screen-verify-26-40-a-section) |
| `MaxDatagramReplySize`（KDC の UDP 応答上限） | 1,465バイト（既定。超過時は `KRB_ERR_RESPONSE_TOO_BIG` で TCP 再試行を要求）[[34]](#ch31-ref-34) | [3.3.3](#ch31-names-transport-and-time-75d5da8) | ― |
| `MaxTokenSize`（Kerberos トークン バッファー上限） | 48,000バイト（既定。最大 65,535バイト）[[34]](#ch31-ref-34)[[45]](#ch31-ref-45) | [2.7.1](#ch31-pac-and-authorization-4a68fba)、[3.3.3](#ch31-names-transport-and-time-75d5da8) | ― |
| `sPNMappings` | `HOST/` SPN で代用するサービス クラスの一覧（構成 NC の `CN=Directory Service`） | [2.9.1](#ch31-names-transport-and-time-35fe3df) | [4.8.1](#ch31-screen-verify-26-16-a-section) |
| 委任に関わる `userAccountControl` ビット | `0x80000`（`TRUSTED_FOR_DELEGATION`：非制約）、`0x1000000`（`TRUSTED_TO_AUTH_FOR_DELEGATION`：プロトコル変換） | [3.6.5](#ch31-delegation-e8c8180) | [4.10.2](#ch31-screen-verify-26-12-section) |
| FAST（Kerberos armoring）のグループポリシー | DC：`KDC support for claims, compound authentication and Kerberos armoring`／クライアント：`Kerberos client support for claims, ...`（`Always provide claims`/`Fail unarmored` は DFL 2012 以上） | [3.7.8](#ch31-pkinit-fast-and-claims-54f9e10) | ― |
| Windows Server 2025 KDC の TGT の暗号化の種類 | AES のみ（RC4 の TGT は発行しない。DES は削除） | [2.13.2](#ch31-encryption-selection-3339898) | [4.3.2](#ch31-screen-verify-26-03-section)、[4.11.2](#ch31-screen-verify-26-44-a-section) |
| `DefaultDomainSupportedEncTypes` の既定 | `0x18`（2026-04-14 の KB5073381 以降。2022-11-08 の KB5021131 以降は `0x27`）。`HKLM\SYSTEM\CurrentControlSet\Services\KDC`（既定では値なし） | [2.13.3](#ch31-encryption-selection-90262f2)、[3.4.4](#ch31-encryption-selection-b5bd2af) | [4.8.2](#ch31-screen-verify-26-35-section)、[4.11.1](#ch31-screen-verify-26-02-a-section) |
| `msDS-SupportedEncryptionTypes` の暗号ビット | `0x1`／`0x2`（DES、2025 削除）、`0x4`（RC4-HMAC）、`0x8`（AES128-SHA1）、`0x10`（AES256-SHA1）、`0x20`（AES-SK）、`0x40`／`0x80`（AES-SHA2、既定無効） | [3.4.1](#ch31-encryption-selection-10863c4) | [4.11.1](#ch31-screen-verify-26-02-a-section)、[4.11.2](#ch31-screen-verify-26-44-a-section) |
| Kerberos `enctype` 番号 | `1`／`3`（DES）、`17`（`0x11`：AES128-SHA1）、`18`（`0x12`：AES256-SHA1）、`19`／`20`（AES-SHA2）、`23`（`0x17`：RC4-HMAC） | [3.4.1](#ch31-encryption-selection-10863c4) | [4.11.1](#ch31-screen-verify-26-02-a-section) |
| KB5073381 の `Kdcsvc` イベント | 警告 `201`・`202`・`206`・`207`（監査）、エラー `203`・`204`・`208`・`209`（強制拒否）、警告 `205`（KDC 起動時の非 AES-SHA1 明示） | [3.4.3](#ch31-encryption-selection-0414b7a) | [4.14.4](#ch31-kerberos-diagnosis-033629d) |
| 撤去され現在は読まれない互換設定 | `PacRequestorEnforcement`（2022-10）、`KrbtgtFullPacSignature`（2023-10）、`PacSignatureValidationLevel`／`CrossDomainFilteringLevel`（2025-04）、`StrongCertificateBindingEnforcement`（2025-09。互換モードの撤去）、`AllowNtAuthPolicyBypass`（2025-10）、`RC4DefaultDisablementPhase`（2026-07） | [3.7.3](#ch31-pkinit-fast-and-claims-65cfacb)、[3.4.4](#ch31-encryption-selection-b5bd2af)、[3.5.1](#ch31-pac-and-authorization-c2f54b3) | ― |
| `krbtgt` の保持する鍵世代と回復時のリセット間隔 | 2世代（現在と 1つ前）。侵害回復では複製収束と最大有効期間（10時間）以上の間隔をあけて 2回リセット | [3.1.10](#ch31-keys-and-kvno-4a2b4d4) | [3.1.6](#ch31-observe-rodc-krbtgt-accounts)、[4.12.1](#ch31-screen-verify-26-41-section) |
| 認証の由来と公開鍵特性を表す SID | `S-1-18-1`（認証機関主張）、`S-1-18-2`（サービス主張）、`S-1-18-3`〜`S-1-18-6`（公開鍵・鍵信頼・MFA・構成証明） | [3.6.6](#ch31-delegation-7ec603c)、[3.7.4](#ch31-pkinit-fast-and-claims-869af74) | [4.6.1](#ch31-screen-verify-26-09-a-section) |

出典は、各行の説明の節に示した参照番号のとおりです。

<a id="ch31-hands-on" name="ch31-hands-on"></a>

## 4. 実機で確かめる：Kerberos 認証の動作と設定による違い

<a id="ch31-ho-tools" name="ch31-ho-tools"></a>

### 4.1 確認に使う環境の構成と準備

確認に使う環境では、コマンドを実行するコンピューターと記録が残るコンピューターが役割ごとに決まっています。役割ごとの構成と、各コンピューターで見る情報を[図31-45](#figure-31-kerberos-46)に示します。

<a id="figure-31-kerberos-46" name="figure-31-kerberos-46"></a>

![図31-45 実機確認で使う環境の構成と、各コンピューターで見る情報](../images/31-kerberos-46.png)

**図31-45**　実機確認で使う環境の構成と、各コンピューターで見る情報

[図31-45](#figure-31-kerberos-46)では、確認に登場するコンピューターを「クライアント端末」「メンバーサーバー」「ドメインコントローラー」の 3つの役割に分けています。クライアント端末では手元のチケット（`klist`）や KDC の探索結果（`nltest`）、通信パケットを確かめます。接続を受けるファイル サーバーなどのメンバーサーバーでは、受け入れ側のログオン記録（イベント `4624`）や共有へのアクセス結果を見ます。チケットを発行するドメインコントローラーでは、`lsass.exe` の中の `kdc` サービスや発行記録（イベント `4768`・`4769`・`4771`）、AD の属性とポリシーを確認します。共有へ接続する利用者は `user01`、ドメイン間の紹介 TGT を確かめる子ドメインの DC は `eu-dc01.eu.ad.example.com` です。

本章で使う道具は、`klist`、`nltest`、`net use`、`setspn`、`pktmon`、`sc.exe`、`tasklist`、イベント ビューアー（`eventvwr.msc`）、PowerShell の ActiveDirectory モジュール、[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（`gpmc.msc`）、Active Directory ユーザーとコンピューター（`dsa.msc`）と、パケットの中身を読む節の `tshark` です。Security ログの閲覧、別セッションの `klist -li`、`lsass.exe` のサービス一覧、`pktmon` の実行には、管理者権限が要ります。`klist tgt` の出力[[38]](#ch31-ref-38)と、[4.6.1節](#ch31-screen-verify-26-09-a-section)で作る keytab には鍵が含まれます。

<a id="ch31-kerberos-diagnosis-38541bd" name="ch31-kerberos-diagnosis-38541bd"></a>

試験用のアカウント、グループ、コンピューターを作る節（[4.5.3節](#ch31-screen-verify-26-43-a-section)・[4.6.1節](#ch31-screen-verify-26-09-a-section)・[4.6.2節](#ch31-screen-verify-26-34-section)・[4.8.2節](#ch31-screen-verify-26-35-section)・[4.8.4節](#ch31-screen-verify-26-36-section)・[4.10.1節](#ch31-screen-verify-26-11-a-section)・[4.10.2節](#ch31-screen-verify-26-12-section)・[4.11.1節](#ch31-screen-verify-26-02-a-section)・[4.11.2節](#ch31-screen-verify-26-44-a-section)・[4.12.1節](#ch31-screen-verify-26-41-section)・[4.14.3節](#ch31-kerberos-diagnosis-df581bf)・[4.14.4節](#ch31-kerberos-diagnosis-033629d)）は、どれも試験用の OU `OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com` を使います。第4部を始める前に、ドメインコントローラーでこの OU を作り、すべての確認を終えてから中身ごと削除します。

```powershell
# ドメインコントローラーで、第4部で使う試験用の OU を作る（あとで削除できるよう誤削除防止を外す）
New-ADOrganizationalUnit -Name 'Kerberos' -Path 'OU=Tests,DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false -Server dc01.ad.example.com
```

```powershell
# 第4部の確認をすべて終えたら、試験用の OU を中身ごと削除する
Remove-ADOrganizationalUnit -Identity 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Recursive -Confirm:$false -Server dc01.ad.example.com
```

試験用のアカウントを作った直後に、クライアント端末がまだ複製を受け取っていない DC へチケットを要求すると、`klist get` は `0xc000018b` で失敗します。複製が済むまで待ってから、もう一度要求します。

第4部で作成・削除する主な試験用オブジェクトの一覧は次のとおりです。各節のアカウントやグループは節の末尾で個別に削除するため、頭から順に実行しても、1つの節だけを実行しても衝突しません。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Kerberos,OU=Tests` | OU | [4.1節](#ch31-ho-tools)（以降の試験オブジェクトの格納先） | [4.1節](#ch31-ho-tools)（第4部完了後に削除） |
| `svc-status` | ユーザー | [4.5.3節](#ch31-screen-verify-26-43-a-section)（無効化とキャッシュ残存） | [4.5.3節](#ch31-screen-verify-26-43-a-section) |
| `svc-app1` | ユーザー | [4.6.1節](#ch31-screen-verify-26-09-a-section)（PAC 復号）、[4.14.3節](#ch31-kerberos-diagnosis-df581bf)（属性比較） | 各節の末尾 |
| `report-readers`・共有 `reports` | グループ・共有 | [4.6.2節](#ch31-screen-verify-26-34-section)（グループ所属の反映） | [4.6.2節](#ch31-screen-verify-26-34-section) |
| `svc-web1` | ユーザー | [4.8.2節](#ch31-screen-verify-26-35-section)（作成と SPN）、[4.8.4節](#ch31-screen-verify-26-36-section)（重複の拒否）、[4.12.1節](#ch31-screen-verify-26-41-section)（kvno）。ないときは 4.8.4節・4.12.1節で作り直す | [4.12.1節](#ch31-screen-verify-26-41-section)の末尾 |
| `svc-web2` | ユーザー | [4.8.4節](#ch31-screen-verify-26-36-section)（重複の拒否） | [4.8.4節](#ch31-screen-verify-26-36-section)の末尾 |
| `deleg-g01`・`deleg-u01`・`deleg-c01`・`deleg-r01` | コンピューター | [4.10.1節](#ch31-screen-verify-26-11-a-section)・[4.10.2節](#ch31-screen-verify-26-12-section)（委任） | 各節の末尾 |
| `u-rbcd-client`・共有 `RbcdTest` | ユーザー・共有 | [4.10.2節](#ch31-screen-verify-26-12-section)（RBCD 二段目認証の前後比較） | [4.10.2節](#ch31-screen-verify-26-12-section)の末尾 |
| `svc-aes`・`svc-rc4`・`svc-des` | ユーザー | [4.11.1節](#ch31-screen-verify-26-02-a-section)・[4.11.2節](#ch31-screen-verify-26-44-a-section)（暗号化の種類の比較・DES 拒否） | 各節の末尾 |
| `svc-legacy`・`auth-test` | ユーザー | [4.14.3節](#ch31-kerberos-diagnosis-df581bf)（属性比較）、[4.14.4節](#ch31-kerberos-diagnosis-033629d)（4771 確認） | 各節の末尾 |

状態を変える操作ごとの影響と戻し方は、次の表のとおりです。

| 状態を変える操作 | 影響すること | 戻し方 |
| --- | --- | --- |
| `klist purge`（[4.3.2節](#ch31-screen-verify-26-03-section)） | 実行したログオン セッションのキャッシュが空になり、次の接続でチケットを取り直す | 必要なチケットを先に記録しておく。通常の接続で自動的に再取得される |
| 共有への接続（[4.2.1節](#ch31-screen-verify-26-28-section)・[4.2.3節](#ch31-screen-verify-26-30-section)） | SMB 接続が作られ、サービスチケットがキャッシュに加わる | `net use * /delete /y` で接続を閉じる |
| 試験用 OU・グループ・アカウント・共有の作成（[4.5.3節](#ch31-screen-verify-26-43-a-section)・[4.6.2節](#ch31-screen-verify-26-34-section)・[4.8.2節](#ch31-screen-verify-26-35-section)・[4.8.4節](#ch31-screen-verify-26-36-section)・[4.11.1節](#ch31-screen-verify-26-02-a-section)・[4.11.2節](#ch31-screen-verify-26-44-a-section)・[4.12.1節](#ch31-screen-verify-26-41-section)） | 試験用 OU にオブジェクトが増え、利用者の所属や共有フォルダー、試験アカウントの有効／無効・暗号化の種類の属性が変更される | 各節の末尾でアカウント・グループ・共有フォルダーを削除し、第4部の確認をすべて終えた後に試験用 OU を削除する（手順は[4.1節](#ch31-ho-tools)） |
| 試験用アカウントの作成と keytab の出力（[4.6.1節](#ch31-screen-verify-26-09-a-section)） | 試験用 OU に試験用アカウントが作られ、`ktpass` でパスワードと鍵の世代が更新される。UPN と SPN が設定され、keytab に長期鍵が書き出される | 確認後に DC とクライアント端末の両方の keytab を削除し、試験用アカウントを削除する |
| 時刻サービスの停止と時計の変更（[4.9.1節](#ch31-screen-verify-26-17-a-section)） | 時刻のずれが認証の許容範囲やログ時刻に影響する | 試験端末だけで行い、`Start-Service w32time` と `w32tm /resync`（必要なら `Set-Date`）で戻して `w32tm /stripchart` で確認する |
| 委任確認用の試験コンピューター作成（[4.10.1節](#ch31-screen-verify-26-11-a-section)・[4.10.2節](#ch31-screen-verify-26-12-section)） | 試験用コンピューターに委任フラグや許可リストが付く | 確認後に試験用コンピューターを削除する |
| RBCD の許可設定（`PrincipalsAllowedToDelegateToAccount`）と試験共有の作成（[4.10.2節](#ch31-screen-verify-26-12-section)） | 後段サーバー（`srv01`）の `msDS-AllowedToActOnBehalfOfOtherIdentity` に前段コンピューター（`client01$`）が追加され、試験ユーザーと共有 `RbcdTest` が作られる | 確認後に `Set-ADComputer -Identity srv01 -PrincipalsAllowedToDelegateToAccount $null` で RBCD 設定を空に戻し、試験ユーザー・共有を削除して `klist -li 0x3e7 purge` でチケットを消去する |
| `MaxPacketSize` の設定（[4.13.3節](#ch31-screen-verify-26-40-a-section)） | クライアントが UDP 88 を使うようになり、サービスチケット取得に失敗することがある | 試験端末だけで行い、確認後に `reg delete` で値を消す |
| 暗号属性の比較用の試験アカウント作成（[4.14.3節](#ch31-kerberos-diagnosis-df581bf)） | 試験用 OU にアカウントが 2つ増える | 確認後に試験アカウントを削除する |
| 事前認証失敗（4771）の監査有効化と試験アカウント作成（[4.14.4節](#ch31-kerberos-diagnosis-033629d)） | DC の監査ポリシーが変わり、試験アカウントの失敗回数が増える | 確認後に `auditpol` で元の設定へ戻し、試験アカウントを削除する |
| Kerberos イベント ログの詳細化 `LogLevel` の設定（[4.14.4節](#ch31-kerberos-diagnosis-033629d)） | System ログに Kerberos エラーの詳細イベントが増える | 調査が終わったら `LogLevel` を `0` に戻すかレジストリ値を削除する |
| `pktmon` によるパケット採取（[4.4節](#ch31-observe-as-tgs-ap-exchanges)・[4.9.1節](#ch31-screen-verify-26-17-a-section)・[4.13.1節](#ch31-observe-tgs-req-port88-pktmon)・[4.14.1節](#ch31-kerberos-diagnosis-831b553)） | ローカル端末で一時的なキャプチャが動く | `pktmon stop` と `pktmon filter remove` を実行し、一時ファイルを消す |

<a id="ch31-observe-overview" name="ch31-observe-overview"></a>

### 4.2 認証方式の違い、シングルサインオン、KDC の動きを確かめる

Kerberos 認証には、普段の運用で目に触れる特徴が 3つあります。接続先を名前で指定したときと IP アドレスで指定したときで認証方式が分かれること、サインインを 1回すれば複数のサーバーへパスワード入力なしで接続できること、KDC がドメインコントローラーの `lsass.exe` の中で動いていることです。それぞれを、普段の運用でも開く画面で確かめます。

<a id="ch31-screen-verify-26-28-section" name="ch31-screen-verify-26-28-section"></a>

#### 4.2.1 接続先の指定による認証方式の違いを確認する

ファイル サーバーの共有フォルダーへ接続するとき、相手を FQDN（ホスト名＋ドメイン名）で指定しても、IP アドレスで指定しても、どちらも同じように接続できますが、使われる認証方式は違います。名前で指定したときだけ Kerberos が使われ、IP アドレスで指定したときは既定では NTLM が選ばれます（仕組みは[1.1節](#ch31-overview-d4df930)と[2.2.3節](#ch31-windows-authentication-stack-358b94f)）。この分かれ方と、確認できる記録の違いを[図31-46](#figure-31-kerberos-47)に示します。

<a id="figure-31-kerberos-47" name="figure-31-kerberos-47"></a>

![図31-46 接続先の指定（名前か IP アドレスか）で分かれる認証と記録](../images/31-kerberos-47.png)

**図31-46**　接続先の指定（名前か IP アドレスか）で分かれる認証と記録

[図31-46](#figure-31-kerberos-47)のように、FQDN で共有へ接続すると、クライアントは KDC から `cifs/` のサービスチケットを受け取ってサーバーへ提示します。一方、IP アドレスで接続すると、Windows クライアントは既定ではそのホストに Kerberos を試さず、Negotiate が NTLM を選びます[[26]](#ch31-ref-26)。どちらも共有接続自体は成功するので、実際にどちらで認証されたかはクライアントの `klist` とサーバーのイベント `4624` を見て判断します。[図31-46](#figure-31-kerberos-47)は既定の動作です。クライアントで `TryIPSPN` を有効にし、IP アドレスの SPN を登録した場合は、IP アドレスで指定しても Kerberos を使えます（設定条件は[第32章 3.6.1節](32-ntlm-authentication.md#ch32-observe-kerberos-tryipspn-registry)）。

クライアント端末の PowerShell で、同じファイル サーバーの共有フォルダーへ「IP アドレス」と「FQDN」の二通りで順に接続し、その前後の `klist` を比べます。途中では、IP アドレス宛てのサービスチケットを `klist get` で直接要求して、失敗する様子も確かめます（接続は最後に `net use * /delete /y` で閉じます）。

```powershell
# 接続前のチケット一覧を見る
klist | Select-String 'Server: '

# IP アドレスで共有に接続し、チケットが増えないことと、IP アドレス宛ての SPN の要求が失敗することを確かめる
net use \\10.10.10.163\share
klist | Select-String 'Server: '
klist get cifs/10.10.10.163
net use * /delete /y | Out-Null

# 同じサーバーへ FQDN で接続し、cifs/ のサービス チケットが増えることを確かめる
net use \\srv01.ad.example.com\share
klist | Select-String 'Server: '
net use * /delete /y | Out-Null
```

<a id="ch31-screen-verify-26-28" name="ch31-screen-verify-26-28"></a>

![画面31-8 IP アドレスと名前で接続したときのチケットの違い](../images/captures/VERIFY-31-28.png)

**画面31-8**　IP アドレスと名前で接続したときのチケットの違い

[画面31-8](#ch31-screen-verify-26-28)では、同じファイル サーバーの共有（画面の例では IP アドレス `10.10.10.163`、FQDN `srv01.ad.example.com`）へ二通りで接続した結果を並べています。IP アドレスで接続すると `The command completed successfully.` と表示されて接続自体は成功しますが、クライアントが既定で Kerberos を試さないため、前後の `klist` はどちらも 4枚（TGT と DC 宛てのチケット）のままで、ファイル サーバー宛ての `cifs/` チケットは増えません。続いて `klist get cifs/10.10.10.163` でチケットを直接要求すると、`The specified target is unknown or unreachable`（`0x80090303`、substatus `0x35`）で失敗します。`TryIPSPN` が未設定の既定では、Windows は IP アドレス宛てのホストに Kerberos を試さない動作になっており[[26]](#ch31-ref-26)、この失敗はその動作と整合します。SPN が登録されていない名前を KDC が拒否する失敗（[4.8.1節](#ch31-screen-verify-26-16-a-section)の[画面31-22c](#ch31-screen-verify-26-16-c)）は `0xc000018b`（substatus `0x6fb`）で、返るコードが違います。`net use` が Kerberos を試さないのも同じ既定の動作によります。

これに対して、同じサーバーへ FQDN（`\\srv01.ad.example.com\share`）で接続すると、`cifs/srv01.ad.example.com` のサービスチケットが新しく加わり、一覧が 5枚になります。

| 接続先の指定 | 共有への接続 | `klist` のサービスチケット | 実際に使われた認証 |
| --- | --- | --- | --- |
| IP アドレス（`\\<IPアドレス>\share`） | 成功 | 増えない（4枚のまま） | NTLM（既定で Kerberos を試さない） |
| FQDN（`\\srv01.ad.example.com\share`） | 成功 | ファイル サーバー宛ての `cifs/` が加わる（5枚） | Kerberos |

表のとおり、共有はどちらの指定でも開けます。そのため、Kerberos が使われたかどうかは、クライアントの `klist` に対象の SPN のチケットがあるかで確かめ、接続先のサーバーのイベント ログで裏付けます（次の[4.2.2節](#ch31-screen-verify-26-29-a-section)）。IP アドレス接続で記録される NTLM のイベントは、[第32章 4.2節](32-ntlm-authentication.md#ch32-screen-verify-27-02-a)で確認できます。

<a id="ch31-screen-verify-26-29-a-section" name="ch31-screen-verify-26-29-a-section"></a>

#### 4.2.2 接続先のサーバーのイベント 4624 で Kerberos のログオンを見分ける

名前で共有に接続したあと、接続を受けた側のファイル サーバーの Security ログを開くと、Kerberos によるネットワーク ログオンがイベント ID `4624` として記録されています。イベント ビューアー（`eventvwr.msc`）で `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、イベント ID `4624` で絞り込むと確認できます（閲覧には管理者権限が必要です）。同じ条件を PowerShell で抜き出す確認コマンドの例は次のとおりです。

```powershell
$xpath = "*[System[EventID=4624] and EventData[Data[@Name='AuthenticationPackageName']='Kerberos' and Data[@Name='LogonType']='3']]"
Get-WinEvent -ComputerName srv01 -LogName Security -FilterXPath $xpath -MaxEvents 5 |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{
      Time      = $_.TimeCreated
      User      = "$($d.TargetDomainName)\$($d.TargetUserName)"
      LogonType = $d.LogonType
      Process   = $d.LogonProcessName
      Package   = $d.AuthenticationPackageName
      KeyLength = $d.KeyLength
      IpAddress = $d.IpAddress
    }
  } | Format-Table -AutoSize
```

<a id="ch31-screen-verify-26-29-a" name="ch31-screen-verify-26-29-a"></a>

![画面31-9a 4624 の前半（ログオンの種類と、ログオンした利用者）](../images/captures/VERIFY-31-29-a.png)

**画面31-9a**　4624 の前半（ログオンの種類と、ログオンした利用者）

<a id="ch31-screen-verify-26-29-b" name="ch31-screen-verify-26-29-b"></a>

![画面31-9b 4624 の後半（接続元と認証パッケージ）](../images/captures/VERIFY-31-29-b.png)

**画面31-9b**　4624 の後半（接続元と認証パッケージ）

イベント `4624` の「General」タブは縦に長いため、[画面31-9a](#ch31-screen-verify-26-29-a)に前半、[画面31-9b](#ch31-screen-verify-26-29-b)に後半を示しています。見るべき項目は次のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / イベント ID | `Security` / `4624` | ログオン セッションが作られた記録。接続先のサーバーに残る |
| `Logon Type` | `3` | ネットワーク経由のログオン。ファイル共有への接続はこの種類になる |
| `New Logon` の `Account Name` | 接続した利用者のアカウント名 | チケットを提示した利用者 |
| `Source Network Address` | 接続元クライアントの IP アドレス（画面の例では `10.10.10.190`） | 接続元の端末 |
| `Logon Process` / `Authentication Package` | `Kerberos` / `Kerberos` | チケットで認証された。NTLM では `NtLmSsp` / `NTLM` になる |
| `Workstation Name` | `-`（空） | Kerberos のログオンでは空になることが多い。NTLM では接続元のコンピューター名が入る |
| `Package Name (NTLM only)` / `Key Length` | `-` / `0` | NTLM の版と鍵長は記録されない。NTLM では `NTLM V2` と `128` が入る |

認証方式を見分けるときは、後半にある「Detailed Authentication Information」の `Authentication Package` を最初に確かめます。`Kerberos` とあれば、利用者は KDC が発行したチケットをこのサーバーへ提示して認証を済ませています。一方 `NTLM` とあれば、ドメイン アカウントの場合はサーバーがドメインコントローラーへ検証を任せた接続です。[第32章 4.2節](32-ntlm-authentication.md#ch32-screen-verify-27-02-a)の `NTLM V2` の記録と比較すると、同じ共有への接続でも、`Authentication Package`、`Workstation Name`、`Package Name (NTLM only)`、`Key Length` の値が違います。なお、ドメインコントローラー側には、Kerberos のチケット発行がイベント `4769`（[2.1.5節](#ch31-observe-kerberos-4769-audit-policy)）、NTLM の検証がイベント `4776`（[第32章 4.3節](32-ntlm-authentication.md#ch32-observe-credential-validation-4776)）として残ります。

<a id="ch31-screen-verify-26-30-section" name="ch31-screen-verify-26-30-section"></a>

#### 4.2.3 1つの TGT から複数のサービスチケットを得るシングルサインオンを確認する

Windows に一度サインインすると、別のファイル サーバーやドメインコントローラーの共有へアクセスしてもパスワードを尋ねられません（[1.1節](#ch31-overview-be890e6)）。内部では、サインイン時に得た 1枚の TGT を使い回し、接続先ごとにサービスチケットだけを新しく取得しています。

これを確かめるため、クライアント端末の PowerShell でまず現在の TGT の取得時刻（`Start Time`）を控え、続けて 3台の別々のサーバーの共有へ順に接続してから、もう一度 `klist` を表示します（接続は最後に閉じます）。

```powershell
# 接続前の TGT の取得時刻（Start Time）を見る
klist | Select-String 'Server: |Start Time'

# 3 台の別々のサーバーの共有へ順に接続する（パスワードは入力しない）
net use \\dc02.ad.example.com\netlogon | Out-Null
net use \\srv01.ad.example.com\share | Out-Null
net use \\dc03.ad.example.com\netlogon | Out-Null

# 接続後のチケット一覧と取得時刻を見る
klist | Select-String 'Server: |Start Time'
net use * /delete /y | Out-Null
```

<a id="ch31-screen-verify-26-30" name="ch31-screen-verify-26-30"></a>

![画面31-10 1つの TGT で複数のサービス チケットを得る](../images/captures/VERIFY-31-30.png)

**画面31-10**　1つの TGT で複数のサービス チケットを得る

[画面31-10](#ch31-screen-verify-26-30)の上段と下段を比べると、`krbtgt/` で始まる TGT の `Start Time` は接続の前後とも `19:09:59` のまま変わっていません。サインイン時の AS 交換で 1回だけ得た TGT を、そのまま使い続けているためです。一方、接続後の一覧には、3台のサーバーそれぞれに対する `cifs/` のサービスチケット（`19:13:26`、`19:13:30`、`19:13:34`）が新しく並んでいます。接続先が増えるたびに、同じ TGT を使って KDC へ TGS 交換を行い、そのサーバー専用のチケットだけを取得しているため、利用者はパスワードを入れ直す必要がありません。

| チケットの種類 | 接続の前 | 接続の後 | 読み方 |
| --- | --- | --- | --- |
| TGT（`krbtgt/…`） | `Start Time` 19:09:59 | 19:09:59 のまま | 初期認証（AS 交換）はやり直していない |
| 接続した 3台の `cifs/` チケット | なし | 19:13:26〜19:13:34 に追加 | 接続先ごとに TGS 交換でサービスチケットだけを得た |

<a id="ch31-screen-verify-26-31-a-section" name="ch31-screen-verify-26-31-a-section"></a>

#### 4.2.4 KDC が `lsass.exe` の中で動くことを確認する

Active Directory の環境では、KDC は独立したサーバー ソフトではなく、ドメインコントローラーの認証プロセス（`lsass.exe`）の中で動く Windows サービス（`kdc`）として組み込まれています（[2.2.1節](#ch31-overview-standard-vs-ad)、[2.1.4節](#ch31-kerberos-roles-5cb7acb)）。

この構造を確かめるため、**ドメインコントローラー**と**メンバーサーバー**のそれぞれで管理者権限の PowerShell を開き、次の3つを比較します。

- `Get-Service kdc`：KDC サービスが動いているか、起動の種類が自動か無効か
- `sc.exe qc kdc`：どの実行ファイル（プロセス）の中で動く設定になっているか
- `tasklist /svc`：`lsass.exe` プロセスの中で実際に動いているサービスの一覧

```powershell
hostname
Get-Service kdc | Format-Table Name, DisplayName, Status, StartType -AutoSize
sc.exe qc kdc | Select-String 'START_TYPE|BINARY_PATH_NAME|SERVICE_START_NAME'
tasklist /svc /fi "imagename eq lsass.exe"
```

<a id="ch31-screen-verify-26-31-a" name="ch31-screen-verify-26-31-a"></a>

![画面31-11a ドメインコントローラーの kdc サービスと lsass.exe](../images/captures/VERIFY-31-31-a.png)

**画面31-11a**　ドメインコントローラーの kdc サービスと lsass.exe

<a id="ch31-screen-verify-26-31-b" name="ch31-screen-verify-26-31-b"></a>

![画面31-11b メンバー サーバーの kdc サービスと lsass.exe](../images/captures/VERIFY-31-31-b.png)

**画面31-11b**　メンバー サーバーの kdc サービスと lsass.exe

| 確認する項目 | ドメインコントローラー（[画面31-11a](#ch31-screen-verify-26-31-a)） | メンバーサーバー（[画面31-11b](#ch31-screen-verify-26-31-b)） |
| --- | --- | --- |
| `kdc` サービスの状態 | `Running`、`Automatic`（自動開始） | `Stopped`、`Disabled`（無効） |
| 実行ファイル（`BINARY_PATH_NAME`） | `C:\WINDOWS\System32\lsass.exe` | 同じ `lsass.exe` |
| `lsass.exe` 内で動いているサービス | `Kdc`、`KdsSvc`、`KeyIso`、`Netlogon`、`NTDS`、`SamSs`、`VaultSvc` | `KeyIso`、`Netlogon`、`SamSs`、`VaultSvc` |

ドメインコントローラー（[画面31-11a](#ch31-screen-verify-26-31-a)）では、`kdc`（Kerberos Key Distribution Center）が単独のプロセスではなく、`lsass.exe` の中のサービスとして動いています。同じ `lsass.exe` の中に、AD DS のデータベースを扱う `NTDS` や、認証の窓口となる `Netlogon`、`SamSs` も同居しています。KDC がデータベースと同じプロセスにいるため、アカウント情報や鍵を AD DS から直接参照できます。なお、一覧に並ぶ `KdsSvc` は、キー配布サービス（KDS）を提供する別のサービス（Microsoft Key Distribution Service）です。KDS ルート キーから gMSA のパスワードの元になる鍵を作るもので、Kerberos の KDC ではありません（[第35章 2.3節](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)）。

一方、メンバーサーバー（[画面31-11b](#ch31-screen-verify-26-31-b)）にも `kdc` サービスの定義自体はありますが、起動の種類が `Disabled` で停止しており、`lsass.exe` のサービス一覧に `Kdc` も `NTDS` も現れません。TGT やサービスチケットを発行できるのは、このサービスが稼働しているドメインコントローラーだけです。

<a id="ch31-observe-client-cache" name="ch31-observe-client-cache"></a>

### 4.3 クライアントのチケット キャッシュとログオンの種類

取得したチケットは、クライアント端末のメモリー上でログオン セッション（LUID）ごとに分けて管理されます（[2.2節](#ch31-windows-authentication-stack)）。同じ利用者でも通常権限と昇格権限では別々のキャッシュになり、`klist` には初期認証で得た TGT と接続先ごとのサービスチケットが並びます。

<a id="ch31-screen-verify-26-32-section" name="ch31-screen-verify-26-32-section"></a>

#### 4.3.1 ログオン セッションごとのチケット キャッシュを確認する

Windows では、Administrators などの特権グループに属する利用者がユーザー アカウント制御（UAC）の有効な端末にサインインすると、「通常の権限のセッション」と「管理者権限のセッション」が別々のログオン セッションに分けられ、チケット キャッシュも独立して持ちます（[2.2.4節](#ch31-windows-authentication-stack-12528c6)）。さらに、OS やサービスが使うコンピューター アカウント（LocalSystem）にも独立したセッションがあります。

クライアント端末で管理者権限の PowerShell を開き、`klist sessions` でセッション一覧を出したあと、3つのセッションのチケット数を比べます。引数なしの `klist` は現在の管理者セッションを、`-li` は指定したログオン ID のセッションを表示します。下の例の `0x27f04` は、一覧から選んだ通常権限のセッションのログオン ID で、端末やサインインごとに変わります。`0x3e7` は、Windows が LocalSystem（コンピューター アカウント）に割り当てる固定のログオン ID です。

```powershell
# 端末上のログオン セッション一覧を表示する
klist sessions

# 現在のセッション（管理者権限）、通常権限のセッション、LocalSystem（0x3e7）のチケット数を比べる
klist | Select-String 'LogonId|Cached Tickets'
klist -li 0x27f04 | Select-String 'LogonId|Cached Tickets'
klist -li 0x3e7 | Select-String 'LogonId|Cached Tickets'
```

<a id="ch31-screen-verify-26-32" name="ch31-screen-verify-26-32"></a>

![画面31-12 ログオン セッションの一覧と、セッションごとのチケット数](../images/captures/VERIFY-31-32.png)

**画面31-12**　ログオン セッションの一覧と、セッションごとのチケット数

[画面31-12](#ch31-screen-verify-26-32)の `klist sessions` を見ると、同じ利用者の `Kerberos:Interactive` セッションが 2つ（画面の例では `0x27f04` と `0x27dd5`）並んでいます。これが UAC で分かれた通常権限と管理者権限のセッションです。そのほかにも、`LOCAL SERVICE` やコンピューター アカウント（末尾に `$` が付く名前）のサービス用セッションが並んでいます。

| セッションの役割 | 画面の例の `LogonId` | キャッシュのチケット数 | 確認コマンド |
| --- | --- | --- | --- |
| 管理者権限の PowerShell（現在のセッション） | `0x27dd5` | 3 | `klist` |
| 同じ利用者の通常権限のデスクトップ | `0x27f04` | 6 | `klist -li 0x27f04` |
| コンピューター アカウント（LocalSystem） | `0x3e7`（固定値） | 12 | `klist -li 0x3e7` |

引数なしの `klist` が見せるのは、実行したプロンプト自身のセッション（`Current LogonId`）のキャッシュだけです。通常権限で開いた共有のチケットは、管理者権限の `klist` には現れません。Windows サービスや別権限の認証トラブルを調べるときは、`klist sessions` で対象のログオン ID を探し、管理者権限で `-li` に指定してキャッシュを確認します[[38]](#ch31-ref-38)。

<a id="ch31-observe-logon-types-tgt" name="ch31-observe-logon-types-tgt"></a>

ドメインコントローラーに届かない状態のキャッシュ ログオン（`Logon Type 11`）では、デスクトップが開いても `klist` は空になり TGT はまだ発行されません（[2.2.5節](#ch31-windows-authentication-stack-d5fba73)）。オンライン ログオンとキャッシュ ログオンを実機の `klist` とイベント `4624` で比較した画面は、[第33章 4.2.1節](33-interactive-logon.md#ch33-screen-verify-28-04-a-section)（[画面33-7a](33-interactive-logon.md#ch33-screen-verify-28-04-a)・[画面33-7c](33-interactive-logon.md#ch33-screen-verify-28-04-c)・[画面33-7d](33-interactive-logon.md#ch33-screen-verify-28-04-d)）にあります。

<a id="ch31-observe-klist-ticket-lifetime" name="ch31-observe-klist-ticket-lifetime"></a>
<a id="ch31-screen-verify-26-03-section" name="ch31-screen-verify-26-03-section"></a>

#### 4.3.2 TGT とサービスチケットを `klist` で比較する

クライアント端末で `klist purge` を実行して現在のセッションのキャッシュを空にし、その直後にファイル サーバーの共有へアクセスしてから `klist` を実行すると、新しく取得された TGT とサービスチケットの 2枚だけを比較できます（構造の詳細は[3.2.5節](#ch31-ticket-structure-and-lifetime-0d6c471)、[3.2.6節](#ch31-ticket-structure-and-lifetime-4e9967e)）。各段階の `klist` の表示と、共有アクセス時に起きる動きは次の表のとおりです。

| 段階 | `klist` の表示 | 共有アクセス時に起きる動き |
| --- | --- | --- |
| `klist purge` 実行前 | 既存の TGT と複数サービスのチケットが並んでいる | 同じ SPN への再接続ではキャッシュを使い回し、TGS 要求を送らない |
| `klist purge` 実行直後 | `Cached Tickets: (0)`（空） | チケットがないため、次の接続で初期認証から取り直す |
| 共有へアクセスした後 | TGT（`#0`）と `cifs/` チケット（`#1`）の 2枚が新しい時刻で現れる | KDC との AS 交換（`4768`）と TGS 交換（`4769`）が連続して動く |

確認コマンドの例は次のとおりです。[画面31-13](#ch31-screen-verify-26-03)は、このコマンドを実行した結果です。

```powershell
# 現在のセッションのキャッシュを空にし、ファイル共有へアクセスしてから一覧を見る
klist purge
cmd /c dir \\srv01.ad.example.com\share > $null
klist
```

<a id="ch31-screen-verify-26-21" name="ch31-screen-verify-26-21"></a>
<a id="ch31-screen-verify-26-03" name="ch31-screen-verify-26-03"></a>

![画面31-13 TGT とサービス チケットを klist で並べる](../images/captures/VERIFY-31-03.png)

**画面31-13**　TGT とサービス チケットを klist で並べる

[画面31-13](#ch31-screen-verify-26-03)では、キャッシュを空にした直後の共有アクセスによって、`Cached Tickets: (2)` の 2枚だけが並んでいます。`#0` は、`Server` 欄が `krbtgt/<レルム>` の TGT です。初期認証で得た証として `Ticket Flags` に `initial` が入り、`Cache Flags` は `0x1 -> PRIMARY` になります。`#1` はファイル サーバー宛てのサービスチケット（`cifs/`）で、`initial` が付かず `Cache Flags` も `0` です。

暗号化の種類と `Session Key Type` はどちらも `AES-256-CTS-HMAC-SHA1-96` になり、`Start Time`（`15:00:53`）から `End Time`（翌 `1:00:53`）までの 10時間と、`Renew Time` までの 7日間が設定されています。1回のファイル共有アクセスの内部で、AS 交換による TGT 取得と TGS 交換によるサービスチケット取得が連続して行われたことが、この 2枚から読み取れます。

<a id="ch31-observe-as-tgs-ap-exchanges" name="ch31-observe-as-tgs-ap-exchanges"></a>

### 4.4 AS・TGS・AP 交換を通信で追う

クライアントは、AS 交換・TGS 交換・AP 交換の順で通信を進めます（仕組みは[2.3節](#ch31-as-tgs-ap-exchanges)〜[2.5節](#ch31-ap-exchange)）。ポート 88（AS・TGS 交換）とポート 445（SMB 上の AP 交換）のパケットを採取すると、各交換のメッセージとキャッシュ再利用による省略がそのまま現れます（接続先の KDC を DNS で探す流れは[2.10.3節](#ch31-observe-kdc-discovery-and-rodc)にあります）。

> [!WARNING]
> `pktmon` によるパケット キャプチャを開始・停止し、試験端末で `klist purge` を実行します。終了後は `pktmon stop` と `pktmon filter remove` でキャプチャを解除し一時ファイルを削除してください。

<a id="ch31-screen-verify-26-06-a-section" name="ch31-screen-verify-26-06-a-section"></a>

#### 4.4.1 AS 交換（PREAUTH_REQUIRED と AS_REP）を確認する

クライアントが初期認証を行う AS 交換をパケット キャプチャで追うと、事前認証なしの初回 AS_REQ に KDC が `PREAUTH_REQUIRED` を返し、クライアントが暗号化タイムスタンプを付けて送り直す流れ（[2.3.2節](#ch31-as-tgs-ap-exchanges-2c11c3a)）がそのまま見えます。[画面31-14a](#ch31-screen-verify-26-06-a)〜[画面31-14c](#ch31-screen-verify-26-06-c)は、クライアントの起動直後の通信から主な行を抜き出したものです。同じ交換を手元で起こすには、クライアント端末の管理者権限の PowerShell で `pktmon` を使ってポート 88 を採取しながら、コンピューター アカウントのキャッシュを空にして `gpupdate /target:computer /force` などを実行し、`tshark` で内容を展開します。確認コマンドの例は次のとおりです。

```powershell
# ポート 88 の通信を採取しながら、コンピューター アカウントの AS 交換を起こして変換する
pktmon filter remove
pktmon filter add -p 88
pktmon start --capture --pkt-size 0 --file-name as.etl
klist -li 0x3e7 purge | Out-Null
gpupdate /target:computer /force | Out-Null
pktmon stop
pktmon filter remove
pktmon etl2pcap as.etl --out as.pcapng

# 一覧表示と、初回要求・再要求の詳細展開（フレーム番号は採取結果に合わせて指定する）
tshark -r as.pcapng -Y kerberos -N n
tshark -r as.pcapng -Y "frame.number == 4 || frame.number == 5" -V -O kerberos
tshark -r as.pcapng -Y "frame.number == 12 || frame.number == 13" -V -O kerberos
Remove-Item .\as.etl, .\as.pcapng -Force -ErrorAction SilentlyContinue
```

<a id="ch31-screen-verify-26-06-a" name="ch31-screen-verify-26-06-a"></a>

![画面31-14a 起動時の Kerberos の通信の一覧（PREAUTH_REQUIRED の後に AS-REP）](../images/captures/VERIFY-31-06-a.png)

**画面31-14a**　起動時の Kerberos の通信の一覧（PREAUTH_REQUIRED の後に AS-REP）

<a id="ch31-screen-verify-26-06-b" name="ch31-screen-verify-26-06-b"></a>

![画面31-14b 1回目の AS-REQ と KRB-ERROR（PREAUTH_REQUIRED と salt）](../images/captures/VERIFY-31-06-b.png)

**画面31-14b**　1回目の AS-REQ と KRB-ERROR（PREAUTH_REQUIRED と salt）

<a id="ch31-screen-verify-26-06-c" name="ch31-screen-verify-26-06-c"></a>

![画面31-14c 暗号化タイムスタンプ付きの AS-REQ と AS-REP](../images/captures/VERIFY-31-06-c.png)

**画面31-14c**　暗号化タイムスタンプ付きの AS-REQ と AS-REP

[画面31-14a](#ch31-screen-verify-26-06-a)は、起動直後のクライアント（画面の例では `10.10.10.190`）とドメインコントローラー（`10.10.10.12`）の間で交わされた Kerberos パケットの一覧です。最初の AS_REQ（画面では `AS-REQ`、291バイト）に対して `KRB5KDC_ERR_PREAUTH_REQUIRED` が返り、続けて 2回目の AS_REQ（371バイト）に対して AS_REP（画面では `AS-REP`、1796バイト）が返っています。AS 交換は、エラーが返る 1往復目と AS_REP が返る 2往復目の計 2往復で完了し、そのあとにコンピューター アカウント宛ての TGS_REQ が続きます。

[画面31-14b](#ch31-screen-verify-26-06-b)で 1回目の AS_REQ（フレーム 4）と KRB-ERROR（フレーム 5）を展開すると、最初の AS_REQ の `padata` には `pA-ENC-TIMESTAMP` がなく、`etype: 3 items` と 3つの暗号化の種類を提示しています。KDC の応答は `error-code` が `eRR-PREAUTH-REQUIRED (25)` で、`pA-ETYPE-INFO2` に AES256（18）、AES128（17）、ARCFOUR-HMAC-MD5（23）が並び、AES の 2つには `salt`（`<レルム>host<FQDN の小文字>` の形）が付いています（RC4 は salt を使わないため付きません）。また、利用できる事前認証方式として `pA-ENC-TIMESTAMP`（2）や `pA-PK-AS-REQ`（16）などが返されています。

[画面31-14c](#ch31-screen-verify-26-06-c)の 2回目の AS_REQ（フレーム 12）には暗号化タイムスタンプ（`pA-ENC-TIMESTAMP`、AES256）が付与され、AS_REP（フレーム 13）は AES256（18）で返っています。AS_REP には `etype` と `kvno` の組が 2つ現れます。`SNameString: krbtgt` の直後にある組（`CNameString` と同じ深さ）はチケット側で、`krbtgt` の鍵世代を示します。最後にある、さらに浅い位置の組はクライアント向けの `enc-part` で、クライアント アカウント自身の鍵世代を示します。

<a id="ch31-screen-verify-26-07-a-section" name="ch31-screen-verify-26-07-a-section"></a>

#### 4.4.2 同じサービスへの再接続による TGS 交換の省略を確認する

一度サービスチケットを取得すると、同じ SPN への再接続では KDC へ TGS_REQ を送り直さず、手元のキャッシュを再利用します（[2.4.1節](#ch31-as-tgs-ap-exchanges-54fcfe2)）。一方、別のサーバーへ接続するときは新しい SPN が必要になるため、再び TGS_REQ が発生します。

これを確かめるため、クライアント端末の管理者権限の PowerShell でポート 88（Kerberos）とポート 445（SMB）を同時に採取しながら、1台目のサーバーの共有へ「接続 → 切断 → 再接続」を行い、続けて 2台目の別サーバーへ接続します。切断の直後に接続先 IP への TCP 445 接続が消えるまで待つのは、2回目の省略が「SMB 接続の使い回し」ではなく「サービスチケットのキャッシュ再利用」であることを確かめるためです。

```powershell
pktmon filter remove
pktmon filter add -p 88
pktmon filter add -p 445
pktmon start --capture --pkt-size 0 --file-name reuse.etl

# 1 台目のサーバーへ接続 → 切断 → 接続先への TCP 445 が閉じるまで待つ
$ip = (Resolve-DnsName dc03.ad.example.com -Type A).IPAddress
net use \\dc03.ad.example.com\netlogon
klist
net use \\dc03.ad.example.com\netlogon /delete
while (Get-NetTCPConnection -RemoteAddress $ip -RemotePort 445 -ErrorAction SilentlyContinue) { Start-Sleep 10 }
Get-SmbConnection | Select-Object ServerName, ShareName

# 同じサーバーへ再接続（TGS_REQ は出ない）し、続けて別のサーバーへ接続（TGS_REQ が出る）
net use \\dc03.ad.example.com\netlogon
klist
net use \\dc01.ad.example.com\netlogon
klist
net use * /delete /y

pktmon stop
pktmon filter remove
pktmon etl2pcap reuse.etl --out reuse.pcapng
tshark -r reuse.pcapng -Y "kerberos || smb2.cmd == 1" -N n
tshark -r reuse.pcapng -Y "kerberos.msg_type == 12 || (smb2.cmd == 1 && smb2.flags.response == 0)" `
    -T fields -e frame.number -e frame.time_relative -e _ws.col.Protocol -e kerberos.SNameString -e ip.dst
Remove-Item .\reuse.etl, .\reuse.pcapng -Force -ErrorAction SilentlyContinue
```

<a id="ch31-screen-verify-26-07-a" name="ch31-screen-verify-26-07-a"></a>

![画面31-15a 同じ SPN への 2回の接続の通信の一覧（TGS-REQ と Session Setup）](../images/captures/VERIFY-31-07-a.png)

**画面31-15a**　同じ SPN への 2回の接続の通信の一覧（TGS-REQ と Session Setup）

<a id="ch31-screen-verify-26-07-b" name="ch31-screen-verify-26-07-b"></a>

![画面31-15b 接続、切断、再接続の流れと klist（1回目と 2回目）](../images/captures/VERIFY-31-07-b.png)

**画面31-15b**　接続、切断、再接続の流れと klist（1回目と 2回目）

<a id="ch31-screen-verify-26-07-c" name="ch31-screen-verify-26-07-c"></a>

![画面31-15c 別の SPN への接続と klist（cifs/dc01 が増える）](../images/captures/VERIFY-31-07-c.png)

**画面31-15c**　別の SPN への接続と klist（cifs/dc01 が増える）

<a id="ch31-screen-verify-26-07-d" name="ch31-screen-verify-26-07-d"></a>

![画面31-15d 各要求の宛先 SPN（TGS-REQ と Session Setup Request）](../images/captures/VERIFY-31-07-d.png)

**画面31-15d**　各要求の宛先 SPN（TGS-REQ と Session Setup Request）

[画面31-15a](#ch31-screen-verify-26-07-a)を見ると、1回目の接続では KDC との TGS_REQ（画面では `TGS-REQ`、フレーム 12）・TGS_REP のあとに、接続先サーバー（画面の例では `10.10.10.13`）への SMB2 Session Setup Request（フレーム 19）が送られています。いったん接続を閉じてから同じサーバーへ再接続した 2回目（フレーム 47）では、TGS_REQ は送られず、直接 Session Setup Request が送られています。続けて別のサーバー（`10.10.10.11`）へ接続すると、新しいチケットが必要になるため再び TGS_REQ（フレーム 65）が出てから Session Setup（フレーム 72）へ移ります。

[画面31-15d](#ch31-screen-verify-26-07-d)で各パケットの宛先 SPN を並べると、2回目の Session Setup（フレーム 47）が 1回目と同じ SPN のチケットを再利用していることが分かります。[画面31-15b](#ch31-screen-verify-26-07-b)の `klist` でも 1回目のチケットの `Start Time`（`6:16:03`）は再接続後も変わらず、[画面31-15c](#ch31-screen-verify-26-07-c)で 2台目のサーバーのチケット（`6:16:38`）だけが新しく増えています。

<a id="ch31-as-tgs-ap-exchanges-607373e" name="ch31-as-tgs-ap-exchanges-607373e"></a>

#### 4.4.3 サービス接続の通信に載る AP_REQ と AP_REP

KDC とのやり取り（AS 交換・TGS 交換）はポート 88 を使いますが、取得したチケットをサービスへ渡す AP 交換は、ファイル共有（SMB の TCP 445）や HTTP など、アプリケーション自身の通信の中に埋め込まれて運ばれます（6つの論理メッセージの役割は[2.3節](#ch31-as-tgs-ap-exchanges)の表を参照）。

実際の通信のパケット数は、6つの論理メッセージの数から増減します。事前認証を求めるエラーの往復があれば増え、キャッシュの再利用で TGS 交換が省かれれば減ります。また、AP_REQ と AP_REP は SMB や HTTP の通信の中で運ばれるため、数えるにはポート 88 に加えてアプリケーションの通信（SMB なら TCP 445）も見ます。クライアント端末の管理者権限の PowerShell でポート 88 と 445 を採取しながら 2台のサーバーの共有へ接続し、SMB2 Session Setup の中身を `tshark` で展開します。確認コマンドの例は次のとおりです。

```powershell
pktmon filter remove
pktmon filter add -p 88
pktmon filter add -p 445
pktmon start --capture --pkt-size 0 --file-name ap-smb.etl

net use \\srv01.ad.example.com\share
net use \\dc02.ad.example.com\netlogon
net use * /delete /y

pktmon stop
pktmon filter remove
pktmon etl2pcap ap-smb.etl --out ap-smb.pcapng
tshark -r ap-smb.pcapng -Y "kerberos || smb2.cmd == 1" -N n
tshark -r ap-smb.pcapng -Y "frame.number == 38" -V -O smb2
tshark -r ap-smb.pcapng -Y "frame.number == 40" -V -O smb2
Remove-Item .\ap-smb.etl, .\ap-smb.pcapng -Force -ErrorAction SilentlyContinue
```

<a id="ch31-screen-verify-26-08-a" name="ch31-screen-verify-26-08-a"></a>

![画面31-16a TGS と SMB2 Session Setup の一覧](../images/captures/VERIFY-31-08-a.png)

**画面31-16a**　TGS と SMB2 Session Setup の一覧

<a id="ch31-screen-verify-26-08-b" name="ch31-screen-verify-26-08-b"></a>

![画面31-16b Session Setup Request の中の AP-REQ](../images/captures/VERIFY-31-08-b.png)

**画面31-16b**　Session Setup Request の中の AP-REQ

<a id="ch31-screen-verify-26-08-c" name="ch31-screen-verify-26-08-c"></a>

![画面31-16c Session Setup Response の中の AP-REP](../images/captures/VERIFY-31-08-c.png)

**画面31-16c**　Session Setup Response の中の AP-REP

[画面31-16a](#ch31-screen-verify-26-08-a)では、まずクライアントがファイル サーバー（画面の例では `10.10.10.163`）宛てのチケットを KDC（`10.10.10.12`）へ要求し、TCP 88 で TGS_REQ と TGS_REP（フレーム 31・33）をやり取りしています。その直後に、ファイル サーバーへの TCP 445 上で SMB2 Session Setup Request と Response（フレーム 38・40）が続きます。2台目の接続先であるドメインコントローラー（`10.10.10.12`）の共有への接続でも、TGS（フレーム 75・77）の直後に Session Setup（フレーム 83・85）が並ぶ同じ流れです。

フレーム 38 を展開した[画面31-16b](#ch31-screen-verify-26-08-b)では、SPNEGO の中に `KRB5_AP_REQ (0x0001)` の `ap-req` が格納され、`ap-options` が `20000000`（相互認証の要求）、チケットの暗号化の種類（`etype`）が `18`（AES256）、`kvno` が `2` となっています。応答のフレーム 40 を展開した[画面31-16c](#ch31-screen-verify-26-08-c)では、`NT Status` が `STATUS_SUCCESS`、選択された方式（`supportedMech`）が MS KRB5 で、`KRB5_AP_REP (0x0002)` の `ap-rep` が返っています。AP_REQ と AP_REP が KDC のポート 88 ではなく、SMB2 のセッション確立通信（TCP 445）の中でやり取りされ、サーバー側からも相互認証の応答が返っていることが確認できます。

<a id="ch31-observe-ticket-structure-and-lifetime" name="ch31-observe-ticket-structure-and-lifetime"></a>

### 4.5 チケットの有効期間・Protected Users・アカウント無効化の影響

[4.3.2節](#ch31-screen-verify-26-03-section)の `klist` に現れた「有効期間 10時間」「更新可能期間 7日間」という値は、ドメインの Kerberos ポリシーから決まります（[2.6.1節](#ch31-ticket-structure-and-lifetime-2ae3b61)、既定値の一覧は[3.9節](#ch31-values-and-limits)）。ただし、Protected Users グループのメンバーではその既定値が上書きされ、有効期間が 4時間に固定されます。また、アカウントを無効化しても、発行済みのチケットは有効期間が切れるまで端末のキャッシュに残ります（[2.6.2節](#ch31-ticket-structure-and-lifetime-6413dad)、[2.6.3節](#ch31-ticket-structure-and-lifetime-6442733)）。

> [!WARNING]
> 4.5.3節では試験用ユーザーの作成・無効化・削除を行います。手順末尾で試験用ユーザーを削除してください。

<a id="ch31-screen-verify-26-05-section" name="ch31-screen-verify-26-05-section"></a>

#### 4.5.1 Kerberos ポリシーの既定値と TGT の有効期間

[2.5.3節](#ch31-as-tgs-ap-exchanges-4c5e30d)と[2.6.1節](#ch31-ticket-structure-and-lifetime-2ae3b61)で扱った既定の設定値を、ドメインコントローラーのグループポリシー管理コンソール（`gpmc.msc`）で確かめます。Default Domain Policy の `[Computer Configuration]`（コンピューターの構成）→ `[Policies]`（ポリシー）→ `[Windows Settings]`（Windows の設定）→ `[Security Settings]`（セキュリティの設定）→ `[Account Policies]`（アカウント ポリシー）→ `[Kerberos Policy]`（Kerberos ポリシー）を開きます。

```powershell
# ドメインコントローラーでグループ ポリシー管理コンソールを開く
gpmc.msc
```

<a id="ch31-screen-verify-26-05" name="ch31-screen-verify-26-05"></a>

![画面31-17 Default Domain Policy の Kerberos ポリシーの既定値](../images/captures/VERIFY-31-05.png)

**画面31-17**　Default Domain Policy の Kerberos ポリシーの既定値

[画面31-17](#ch31-screen-verify-26-05)に表示されている 5つの既定値は次のとおりです。

| 設定 | 画面の値 | 意味 |
| --- | --- | --- |
| `Enforce user logon restrictions` | `Enabled` | チケット発行時にユーザー権利やログオン制限を検証する |
| `Maximum lifetime for service ticket` | `600 minutes` | サービスチケットの最大有効期間（10時間） |
| `Maximum lifetime for user ticket` | `10 hours` | ユーザー TGT の最大有効期間 |
| `Maximum lifetime for user ticket renewal` | `7 days` | ユーザー TGT の更新可能期間 |
| `Maximum tolerance for computer clock synchronization` | `5 minutes` | コンピューター間の時刻同期の最大許容差 |

[画面31-13](#ch31-screen-verify-26-03)の `klist` に現れた、`Start Time` から `End Time` までの 10時間は `Maximum lifetime for user ticket` で、`Renew Time` までの 7日間は `Maximum lifetime for user ticket renewal` で決まります。

<a id="ch31-observe-protected-users-lifetime" name="ch31-observe-protected-users-lifetime"></a>

#### 4.5.2 Protected Users のメンバーの TGT 有効期間（既定で 4時間）

特権アカウントを保護する Protected Users グループのメンバーでは、ドメインの Kerberos ポリシーの設定にかかわらず、TGT の有効期間と更新可能期間が既定で 240分（4時間）になります[[33]](#ch31-ref-33)（[2.6.1節](#ch31-ticket-structure-and-lifetime-2ae3b61)、[2.12.6節](#ch31-delegation-6198525)）。ただし、認証ポリシー（Authentication Policy）で TGT の有効期間を指定したアカウントでは、その値（更新不可）が優先されます。

| アカウントの状態 | TGT の有効期間（`Start Time` 〜 `End Time`） | 更新期限（`Renew Time`） | 決まる場所 |
| --- | --- | --- | --- |
| 通常のアカウント | 10時間 | 7日後 | Default Domain Policy の Kerberos ポリシー（[画面31-17](#ch31-screen-verify-26-05)） |
| Protected Users のメンバー（再サインイン後） | 4時間（240分） | `End Time` と同じ（更新不可） | Protected Users の既定値（認証ポリシーで上書き可） |

グループに追加する前後で TGT の `Start Time`・`End Time`・`RenewUntil` が 10時間／7日後から 4時間／4時間後へ切り替わる実機画面は、[第62章 4.2.2節](62-security-attacks-defense-tier-model.md#ch62-screen-verify-53-02-a-section)の[画面62-2a](62-security-attacks-defense-tier-model.md#ch62-screen-verify-53-02-a)で確認できます。また、グループ追加の手順や NTLM が拒否される動きは[第60章 4.4節](60-privileged-access.md#ch60-observe-protected-users)で詳しく扱っています。TGT はサインイン時に発行されるため、グループに追加した直後の既存 TGT は変わらず、サインインし直してから 4時間制限が適用されます。グループ所属の変更がサインインし直すまで反映されないのも、同じ理由です（[4.6.2節](#ch31-screen-verify-26-34-section)で確かめます）。

<a id="ch31-screen-verify-26-43-a-section" name="ch31-screen-verify-26-43-a-section"></a>

#### 4.5.3 サービス アカウント無効化による新規発行の拒否と既存キャッシュの残存を確認する

アカウントを無効化（`Enabled = False`）すると、KDC はそのアカウントに関する新しいチケット発行を拒否します（[2.6.2節](#ch31-ticket-structure-and-lifetime-6413dad)）。一方、無効化より前に端末が取得していたサービスチケットは、KDC が端末のキャッシュを消去しないため、有効期間（`End Time`）が切れるまでその端末のキャッシュに残ります（[2.6.3節](#ch31-ticket-structure-and-lifetime-6442733)）。

この違いを確かめるため、ドメインコントローラーで、[4.1節](#ch31-ho-tools)で作った試験用 OU に試験用のサービス アカウント（例：`svc-status`）を作成し、SPN `HTTP/statusapp.ad.example.com` を登録します（OU へのオブジェクト作成権限と書き込み権限が必要です）。アカウントが有効な状態で 1台目のクライアント端末（クライアント A）からチケットを取得したあと、アカウントを無効化し、「クライアント A のキャッシュ」と「別のクライアント端末（クライアント B）からの新規要求」を比較します。確認コマンドの例は次のとおりです。

```powershell
# ドメインコントローラーで試験用サービス アカウントを作り、SPN を登録する（有効な状態）
New-ADUser -Name 'svc-status' -Path 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Enabled $true `
    -AccountPassword (ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA1!') -AsPlainText -Force) -Server dc01.ad.example.com
Set-ADUser -Identity 'svc-status' -ServicePrincipalNames @{ Add = 'HTTP/statusapp.ad.example.com' } -Server dc01.ad.example.com
```

```powershell
# 1. 有効な状態で、クライアント A からサービス チケットを取得する
klist get HTTP/statusapp.ad.example.com | Select-String 'retrieved|failed'
klist | Select-String 'Server: HTTP/statusapp' -Context 0,4
```

```powershell
# 2. ドメインコントローラーで試験用アカウントを無効化する
Disable-ADAccount -Identity 'svc-status' -Server dc01.ad.example.com
```

```powershell
# 3. 無効化した後に、クライアント A のキャッシュと、クライアント B からの新規要求を比べる
# クライアント A（取得済みの端末）
klist | Select-String 'Server: HTTP/statusapp' -Context 0,4

# クライアント B（まだ取得していない端末）
klist get HTTP/statusapp.ad.example.com
```

```powershell
# 4. 確認後に、ドメインコントローラーで試験用アカウントを削除する
Remove-ADUser -Identity 'svc-status' -Confirm:$false -Server dc01.ad.example.com
```

<a id="ch31-screen-verify-26-43-a" name="ch31-screen-verify-26-43-a"></a>

![画面31-18a 有効なサービス アカウントのチケットを取得した状態](../images/captures/VERIFY-31-43-a.png)

**画面31-18a**　有効なサービス アカウントのチケットを取得した状態

<a id="ch31-screen-verify-26-43-b" name="ch31-screen-verify-26-43-b"></a>

![画面31-18b アカウント無効化後も取得済み端末のキャッシュに残るチケット](../images/captures/VERIFY-31-43-b.png)

**画面31-18b**　アカウント無効化後も取得済み端末のキャッシュに残るチケット

<a id="ch31-screen-verify-26-43-c" name="ch31-screen-verify-26-43-c"></a>

![画面31-18c アカウント無効化後に別端末から新規要求したときの拒否](../images/captures/VERIFY-31-43-c.png)

**画面31-18c**　アカウント無効化後に別端末から新規要求したときの拒否

| 確認した条件 | `klist` の結果 | 読み方 |
| --- | --- | --- |
| 有効な状態で取得（[画面31-18a](#ch31-screen-verify-26-43-a)） | 取得成功。有効期間 10時間（`11:32:05`〜`21:32:05`）のチケットがキャッシュに入る | 通常の TGS 発行が通る |
| 無効化後の取得済み端末（[画面31-18b](#ch31-screen-verify-26-43-b)） | 同じ `Start Time`・`End Time` のチケットがキャッシュに残ったまま | KDC は端末のキャッシュを自動で消去しない |
| 無効化後の別端末からの新規要求（[画面31-18c](#ch31-screen-verify-26-43-c)） | `0xc000018b`（`substatus 0x6fb`）で失敗する | 無効化されたアカウント宛ての新規チケット発行を KDC が拒否する |

[画面31-18a](#ch31-screen-verify-26-43-a)で取得したチケットは、ドメインコントローラーでアカウントを無効化したあとも、[画面31-18b](#ch31-screen-verify-26-43-b)のように取得済み端末のキャッシュにそのまま残ります。一方、まだチケットを持っていない別端末から新規に要求した[画面31-18c](#ch31-screen-verify-26-43-c)では、KDC に拒否されて `klist failed with 0xc000018b` になります。なお、`0xc000018b` は、未登録の SPN を要求したときにも返る NTSTATUS です（[4.8.2節](#ch31-screen-verify-26-35-section)で確かめます）。SPN が確実に登録されているのに `0xc000018b` が出る場合は、登録先アカウントが無効化されていないかもあわせて確かめます。確認後は、手順 4 で試験用アカウントを削除します。

<a id="ch31-observe-pac-and-authorization" name="ch31-observe-pac-and-authorization"></a>

### 4.6 チケット内の PAC とグループ所属の変更が反映されるタイミング

Active Directory の Kerberos では、チケットの暗号化部分に利用者の SID と所属グループをまとめた PAC が入っており、グループ所属は TGT を取り直した時点で更新されます（[2.7節](#ch31-pac-and-authorization)）。

> [!WARNING]
> 試験用アカウント・keytab・グループ・共有フォルダーの作成と削除を行います。keytab は共有場所に残さず、手順末尾ですべて削除してください。

<a id="ch31-screen-verify-26-09-a-section" name="ch31-screen-verify-26-09-a-section"></a>

#### 4.6.1 復号したサービスチケットの暗号化部分と PAC_LOGON_INFO

通常、サービスチケットの暗号化部分はサービスの長期鍵で保護されており、クライアントや通信経路からは中身を読めません。試験用のサービス アカウント（例：`svc-app1`、SPN `HTTP/app.ad.example.com`）の keytab を一時的に作成し、その後に採取した TGS_REP のパケットを `tshark` で復号すると、暗号化部分にある `PAC_LOGON_INFO` と署名バッファーを読み取れます（PAC の構成は[2.7.1節](#ch31-pac-and-authorization-4a68fba)、署名は[2.7.4節](#ch31-pac-and-authorization-92ec173)）。手順 1 では、`msDS-SupportedEncryptionTypes` を `24`（`0x18`、AES128 と AES256）にした試験用アカウントを作ります。

`ktpass /pass *` はアカウントのパスワードと鍵の世代（`kvno`）を更新するため、keytab を作る前に採取したチケットは復号できません。作業は 2台に分けて行います。まず試験用アカウントを作成するドメインコントローラー（`dc01`）で `ktpass` を実行して `svc-app1.keytab` を作り、ほかの DC にも新しい鍵の世代が渡るよう複製します。次に、keytab を `tshark` を導入したクライアント端末へ一時的にコピーして DC 側のファイルをすぐ削除し、クライアント端末の管理者権限の PowerShell でポート 88 の採取、`klist get`、復号を実行します（クライアントから DC への通信になるため `pktmon` で採取できます）。keytab には長期鍵が入るため対象は試験用アカウントに限り、確認後はすぐ両側の keytab・一時ファイル・試験用アカウントをすべて削除してください。確認コマンドの例は次のとおりです。

```powershell
# 1. ドメインコントローラー（dc01）上で試験用アカウントを作成し、keytab を生成してほかの DC へ複製する（パスワードと鍵を更新する操作）
New-ADUser -Name 'svc-app1' -Path 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Enabled $true -KerberosEncryptionType AES128, AES256 `
    -AccountPassword (ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA1!') -AsPlainText -Force) -Server dc01.ad.example.com
ktpass /out "$env:TEMP\svc-app1.keytab" /princ HTTP/app.ad.example.com@AD.EXAMPLE.COM `
    /mapuser AD\svc-app1 /crypto AES256-SHA1 /ptype KRB5_NT_PRINCIPAL /pass *
repadmin /syncall /AdeP

# 2. keytab（DC の $env:TEMP\svc-app1.keytab）をクライアント端末の $env:TEMP\svc-app1.keytab へ安全な経路で一時コピーする。コピーを終えたら、DC 側のファイルを削除する
Remove-Item "$env:TEMP\svc-app1.keytab" -Force

# 3. tshark を導入したクライアント端末の管理者権限の PowerShell でポート 88 を採取しながら要求する
klist purge | Out-Null
pktmon filter remove | Out-Null
pktmon filter add -p 88 | Out-Null
pktmon start --capture --comp nics --pkt-size 0 --file-name "$env:TEMP\tgs-app.etl" | Out-Null
klist get HTTP/app.ad.example.com | Select-String 'retrieved|failed'
pktmon stop | Out-Null
pktmon filter remove | Out-Null
pktmon etl2pcap "$env:TEMP\tgs-app.etl" -o "$env:TEMP\tgs-app.pcapng" | Out-Null

# 4. クライアント端末で TGS_REP を keytab で復号して PAC を展開表示し、終えたら keytab と一時ファイルを削除する
& 'C:\Program Files\Wireshark\tshark.exe' -r "$env:TEMP\tgs-app.pcapng" `
    -Y 'kerberos.msg_type == 13 && kerberos.SNameString contains "HTTP"' `
    -o 'kerberos.decrypt:TRUE' -o "kerberos.file:$env:TEMP\svc-app1.keytab" -V -O kerberos
Remove-Item "$env:TEMP\svc-app1.keytab", "$env:TEMP\tgs-app.etl", "$env:TEMP\tgs-app.pcapng" -Force

# 5. ドメインコントローラー上で試験用アカウントを削除する
Remove-ADUser -Identity svc-app1 -Confirm:$false -Server dc01.ad.example.com
```

<a id="ch31-screen-verify-26-09-a" name="ch31-screen-verify-26-09-a"></a>

![画面31-19a 復号したサービス チケットと PAC_LOGON_INFO](../images/captures/VERIFY-31-09-a.png)

**画面31-19a**　復号したサービス チケットと PAC_LOGON_INFO

<a id="ch31-screen-verify-26-09-b" name="ch31-screen-verify-26-09-b"></a>

![画面31-19b PAC のドメイン情報と署名のバッファー](../images/captures/VERIFY-31-09-b.png)

**画面31-19b**　PAC のドメイン情報と署名のバッファー

[画面31-19a](#ch31-screen-verify-26-09-a)では、チケットの `enc-part` の `etype` が `18`（AES256）、チケットの `kvno` が `3` で、新しく作った keytab の鍵で復号に成功しています（`Decrypted keytype 18 … using keytab`）。展開された `AD-WIN2K-PAC` には `Num Entries: 7` とあり、`PAC_LOGON_INFO` の中にアカウント名とユーザーの RID（`1118`）が格納されています。続く[画面31-19b](#ch31-screen-verify-26-09-b)の先頭には、所属グループの RID（`513`＝Domain Users）と、ExtraSids（`S-1-18-1` など）があることを示す `User Flags: 0x00000020` が並んでいます。所属グループはこのように RID として運ばれ、ドメイン SID と組み合わせて SID になります。

さらに[画面31-19b](#ch31-screen-verify-26-09-b)には、`Server: DC02` と `Domain` が並んでいます。`Server` は AS 交換で TGT を発行した（ログオンを処理した）ドメインコントローラーの NetBIOS 名で、`KERB_VALIDATION_INFO` の `LogonServer` にあたります。`Domain` はアカウント ドメインの NetBIOS 名です。その下の `S-1-18-1`（Authentication Authority Asserted Identity）は、KDC が資格情報の所持を確認したことを示します。PAC 全体には、`PAC_LOGON_INFO`、Client Info Type (10)、UPN DNS Info (12) と 4つの署名の、計 7つのバッファーが入っています[[6]](#ch31-ref-6)。4つの署名は、Server Checksum (6)、Privsvr Checksum (7)、Ticket Checksum (16)、Full Checksum (19) です。Full Checksum は、MS-PAC では Extended KDC Signature（`0x13`）と呼ばれます。なお、各署名の下にある `Type: 16` は署名の暗号方式（HMAC-SHA1-96-AES256）を表し、バッファー名の後ろの括弧内の番号（6・7・16・19）は PAC バッファーの種類を表す別の番号です。

サービスの keytab で検証できるのは、サーバー署名（`Verified Server checksum 16`）です。[画面31-19a](#ch31-screen-verify-26-09-a)では、`Verified Server checksum 16` の直下に `Missing KDC checksum 16` と `Missing KDC (for full) checksum 16` が並んでいます。[画面31-19b](#ch31-screen-verify-26-09-b)の最下部にも `Missing` が 3行あります。このうち `Missing checksum 16` の 2行は `krbtgt` の鍵による KDC 署名、3行目の `Missing keytype 18 usage 8 or 9` は TGT のセッション鍵（またはサブキー）で暗号化されたクライアント向けの応答部分です。どちらもサービスの keytab では検証も復号もできないため、`Missing` と表示されます。サービス側で KDC 署名を確かめるときは、[2.7.5節](#ch31-pac-and-authorization-a50dfee)の DC への照会を使います。

<a id="ch31-screen-verify-26-34-section" name="ch31-screen-verify-26-34-section"></a>

#### 4.6.2 グループ所属の変更が反映される時点を確認する

「管理者が利用者を AD のグループに追加したのに、利用者が共有フォルダーを開くとアクセス拒否になる」という現象は、実務でもよく起きます。これは、サービスが AD を毎回見に行くのではなく、チケットの中の PAC からアクセストークンを作るためです（[2.7.2節](#ch31-pac-and-authorization-a006290)）。グループに追加した直後と、サインインし直したあとの違いを[図31-47](#figure-31-kerberos-48)に示します。

<a id="figure-31-kerberos-48" name="figure-31-kerberos-48"></a>

![図31-47 グループに追加しても、サインインし直すまで共有を開けない理由](../images/31-kerberos-48.png)

**図31-47**　グループに追加しても、サインインし直すまで共有を開けない理由

[図31-47](#figure-31-kerberos-48)のとおり、管理者が AD でグループを追加しても、利用者がすでに持っている TGT の PAC はサインインした時点の古い所属のままです。そのまま共有へ接続すると、古い PAC をもとにアクセストークンが作られるため拒否されます。利用者がサインインし直して TGT を取り直すと、KDC が最新の所属で PAC を作り直し、共有を開けるようになります。サインアウトできないときは、`klist purge` で TGT だけを取り直す方法もあり、手順はこの節の末尾で説明します。

この動きを実機で確かめるため、ドメインコントローラーで、[4.1節](#ch31-ho-tools)で作った試験用 OU に試験用のグループ（例：`report-readers`）を作り、ファイル サーバーにそのグループだけが読める共有フォルダー（例：`reports`）を用意します。作業には、AD のオブジェクト作成権限とサーバーの管理者権限が必要です。確認コマンドの例は次のとおりです。

```powershell
# ドメインコントローラーで、試験用のグループを作る
New-ADGroup -Name 'report-readers' -GroupScope Global -Path 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Server dc01.ad.example.com

# ファイル サーバーで、このグループだけに読み取り権限を付けた共有を作る
New-Item -ItemType Directory -Path C:\reports | Out-Null
Set-Content -Path C:\reports\readme.txt -Value 'test file'
icacls C:\reports /inheritance:r /grant 'SYSTEM:(OI)(CI)F' 'BUILTIN\Administrators:(OI)(CI)F' 'AD\report-readers:(OI)(CI)RX'
New-SmbShare -Name reports -Path C:\reports -ReadAccess Everyone
```

利用者がクライアント端末にサインインしたままの状態で、ドメインコントローラーから利用者をそのグループに追加します。この時点では、手元の TGT は追加前の所属のままです。

```powershell
# ドメインコントローラーで、利用者を試験用グループに加える
Add-ADGroupMember -Identity 'report-readers' -Members 'user01' -Server dc01.ad.example.com
```

続いて、利用者のクライアント端末で、次の 4つのコマンドを「サインインし直す前」と「サインインし直した後」の 2回実行して比較します。

- `klist`：TGT の取得時刻（`Start Time`）が新しくなったか
- `net user ... /domain`：AD 上の最新データにグループが入っているか
- `whoami /groups`：クライアント端末のアクセストークンにグループが入っているか
- `dir \\srv01...\reports`：共有フォルダーを開けるか

```powershell
klist | Select-String 'Server: krbtgt' -Context 0,4
net user user01 /domain | Select-String 'Global Group'
'report-readers in the token: ' + @(whoami /groups | Select-String 'report-readers').Count
cmd /c dir \\srv01.ad.example.com\reports
```

<a id="ch31-screen-verify-26-34-a" name="ch31-screen-verify-26-34-a"></a>

![画面31-20a グループに加えたあと、サインインし直す前](../images/captures/VERIFY-31-34-a.png)

**画面31-20a**　グループに加えたあと、サインインし直す前

<a id="ch31-screen-verify-26-34-b" name="ch31-screen-verify-26-34-b"></a>

![画面31-20b サインインし直したあと](../images/captures/VERIFY-31-34-b.png)

**画面31-20b**　サインインし直したあと

| 確認した時点 | TGT の `Start Time` | AD 上の所属（`net user`） | 端末トークンのグループ | 共有へのアクセス |
| --- | --- | --- | --- | --- |
| グループに加えた直後（[画面31-20a](#ch31-screen-verify-26-34-a)） | 追加前の `19:48:52` | `report-readers` を含む | なし（`0`） | `Access is denied.` で拒否 |
| サインインし直した後（[画面31-20b](#ch31-screen-verify-26-34-b)） | 追加後の `19:59:22` | `report-readers` を含む | あり（`1`） | `readme.txt` が表示され許可 |

[画面31-20a](#ch31-screen-verify-26-34-a)では、`net user` の結果に `report-readers` がすでに載っており、AD 上では所属しています。ところが、端末のトークンには入っておらず（`0`）、共有を開いても `Access is denied.` で拒否されます。サインイン時に得た TGT（`19:48:52`）の PAC は追加前の所属のままで、サーバーにも新しい所属が届かないためです。

[画面31-20b](#ch31-screen-verify-26-34-b)では、サインインし直したことで TGT の `Start Time` が `19:59:22` へ新しくなり、PAC に `report-readers` が反映されます。端末のトークンにもグループが現れ（`1`）、共有内のファイル一覧が開けるようになります。なお、サインインがキャッシュ ログオン（[第33章 4.2.1節](33-interactive-logon.md#ch33-screen-verify-28-04-a-section)）で先に済んだ場合は、端末のトークンへの反映が 1回遅れることがあります。このとき、後から取得した TGT とサービスチケットの PAC には新しい所属が入り、サーバーへの接続にも反映されますが、`whoami /groups` に現れるのはもう 1回サインインし直した後です。

実務で端末からサインアウトできないときは、共有を開くのと同じ権限（通常はふだんのデスクトップの、管理者権限でない PowerShell）で `net use * /delete /y` を実行して既存の SMB 接続を閉じ、続けて `klist purge` を実行してください。[4.4.2節](#ch31-screen-verify-26-07-a-section)と同じように、接続先への TCP 445 の接続が消えたことを確かめてから共有へつなぎ直します。次の接続で TGT とサービスチケットが新しく発行され、新しい PAC で共有を開けるようになります（ただし、クライアント端末自身のアクセストークンを見る `whoami /groups` はサインインし直すまで変わりません）。

確認が終わったら、試験用のグループと共有フォルダーを削除して元に戻します。

```powershell
# ドメインコントローラーで、試験用のグループを削除する
Remove-ADGroup -Identity 'report-readers' -Confirm:$false -Server dc01.ad.example.com

# ファイル サーバーで、試験用の共有とフォルダーを削除する
Remove-SmbShare -Name reports -Force
Remove-Item C:\reports -Recurse -Force
```

<a id="ch31-observe-realm-referrals" name="ch31-observe-realm-referrals"></a>

### 4.7 ドメインをまたぐ紹介 TGT を確認する

親ドメインの利用者が子ドメインのファイル共有へアクセスすると、クライアントはまず親ドメインの KDC から「子ドメイン宛ての紹介 TGT」を受け取り、次に子ドメインの KDC からサービスチケットを取得します（[2.8節](#ch31-realm-referrals)、[2.8.2節](#ch31-realm-referrals-ee7e819)）。

<a id="ch31-screen-verify-26-10-section" name="ch31-screen-verify-26-10-section"></a>

#### 4.7.1 親ドメインから子ドメインの共有へ接続したときの紹介 TGT

親ドメインにサインインしたクライアント端末で、子ドメインのドメインコントローラー（例：`eu-dc01.eu.ad.example.com`）の共有を開き、`klist` から `Client`・`Server`・`Kdc Called` を抜き出して比較します。確認コマンドの例は次のとおりです。

```powershell
cmd /c dir \\eu-dc01.eu.ad.example.com\netlogon > $null
klist | Select-String 'Client:|Server:|Kdc Called:'
```

<a id="ch31-screen-verify-26-10" name="ch31-screen-verify-26-10"></a>

![画面31-21 紹介 TGT を klist で確認する（子ドメイン）](../images/captures/VERIFY-31-10.png)

**画面31-21**　紹介 TGT を klist で確認する（子ドメイン）

[画面31-21](#ch31-screen-verify-26-10)を見ると、一覧の先頭に `krbtgt/<子レルム> @ <親レルム>` という形の紹介 TGT があり、その `Kdc Called` は親ドメインのドメインコントローラーです。親ドメインの KDC が、子ドメインの KDC へ渡すための紹介チケットを信頼鍵で発行したためです。末尾にある `cifs/` のサービスチケットでは、`Kdc Called` が子ドメイン側のドメインコントローラーに変わっています。最終的なサービスチケットはサービスが属する子ドメインの KDC から発行されており、クライアントが親と子の KDC を順にたどったことが `Kdc Called` の変化から分かります。

一覧の中ほどに親ドメインの `krbtgt` が 2件並ぶのは、通常の一次 TGT に加えて、`ok_as_delegate` の付いたサーバーへ渡すために転送された TGT（`forwarded`）などがキャッシュに残ることがあるためです。どちらの種別かは、`klist` 全体の `Ticket Flags` と `Cache Flags` で見分けます。

<a id="ch31-observe-names-transport-and-time" name="ch31-observe-names-transport-and-time"></a>

### 4.8 SPN の登録・重複・欠落を確認する

サービスチケットが正しく発行・復号されるには、接続先の SPN が正しいアカウントに一意に登録されている必要があります（仕組みは[2.9節](#ch31-names-transport-and-time)）。未登録の名前はエラー 7 で拒否され、`cifs/` のような対象クラスは `sPNMappings` によって `HOST/` で代用され、重複登録は DC に拒否されます。

> [!WARNING]
> 4.8.2節・4.8.4節では試験用サービス アカウントの作成と SPN 登録を行います。手順末尾で試験用オブジェクトを削除してください。

<a id="ch31-screen-verify-26-16-a-section" name="ch31-screen-verify-26-16-a-section"></a>

#### 4.8.1 `sPNMappings` による cifs の SPN の代用を確認する

役割を追加していないメンバーサーバーのコンピューター アカウントには、既定では `cifs/` の SPN は登録されていません。それでもファイル共有への接続で `cifs/` チケットが発行されるのは、KDC が構成パーティションの `sPNMappings` 属性[[37]](#ch31-ref-37)に従って `HOST/` の SPN で代用するからです（[2.9.1節](#ch31-names-transport-and-time-35fe3df)）。同じサーバーでも、[Active Directory Lightweight Directory Services](../GLOSSARY.md#term-ad-lds)（AD LDS）などの役割が入っていなければ、`sPNMappings` の対象でなく登録もない `ldap/` は、発行が拒否されます。

役割を追加していないメンバーサーバー（例：`srv01`）の SPN 一覧をドメインコントローラーで確認したあと、クライアント端末から `cifs/` と `ldap/` のチケットをそれぞれ要求して結果を比べます。

```powershell
# ドメインコントローラーで、メンバー サーバーの登録済み SPN 一覧を見る
(Get-ADComputer -Identity 'srv01' -Properties ServicePrincipalName -Server dc01.ad.example.com).ServicePrincipalName

# クライアント端末で、sPNMappings の対象（cifs）と対象外（ldap）のチケットを要求する
klist get cifs/srv01.ad.example.com
klist get ldap/srv01.ad.example.com
```

<a id="ch31-screen-verify-26-16-a" name="ch31-screen-verify-26-16-a"></a>

![画面31-22a メンバー サーバーに登録された SPN の一覧（cifs は含まれない）](../images/captures/VERIFY-31-16-a.png)

**画面31-22a**　メンバー サーバーに登録された SPN の一覧（cifs は含まれない）

<a id="ch31-screen-verify-26-16-b" name="ch31-screen-verify-26-16-b"></a>

![画面31-22b sPNMappings による cifs チケットの取得](../images/captures/VERIFY-31-16-b.png)

**画面31-22b**　sPNMappings による cifs チケットの取得

<a id="ch31-screen-verify-26-16-c" name="ch31-screen-verify-26-16-c"></a>

![画面31-22c 未登録の ldap チケット取得の失敗](../images/captures/VERIFY-31-16-c.png)

**画面31-22c**　未登録の ldap チケット取得の失敗

[画面31-22a](#ch31-screen-verify-26-16-a)では、メンバーサーバーに登録されている SPN は `TERMSRV/`、`WSMAN/`、`RestrictedKrbHost/`、`HOST/` の 4種類です。それぞれ短いホスト名と FQDN の 2件ずつで、計 8件あります。この中に `cifs/` はありません。それでもクライアント端末で `klist get cifs/...` を実行した[画面31-22b](#ch31-screen-verify-26-16-b)では取得に成功し、AES-256 のサービスチケットがキャッシュに加わります。KDC が `sPNMappings` の定義に従って `HOST/` で代用したためです。

一方、`sPNMappings` の対象外で登録もない `ldap/` を要求した[画面31-22c](#ch31-screen-verify-26-16-c)では、`LsaCallAuthenticationPackage (GetTicket substatus): 0x6fb` と `klist failed with 0xc000018b` で失敗します。エラー文面にはワークステーション信頼関係に関する文字列が出ますが、`0xc000018b` は存在しない SPN を要求したとき（[4.14.1節](#ch31-kerberos-diagnosis-831b553)の[画面31-38c](#ch31-screen-verify-26-13-c)）と同じ NTSTATUS です。文面だけで[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)の破損と決めつけず、要求した SPN が登録されているかを確かめます。

<a id="ch31-screen-verify-26-35-section" name="ch31-screen-verify-26-35-section"></a>

#### 4.8.2 SPN を登録していない名前と、1件登録した名前でチケットを比べる

KDC がサービスチケットを発行できるかどうかは、要求された SPN を持つアカウントが AD 上に存在するかどうかで決まります（[2.9.1節](#ch31-names-transport-and-time-35fe3df)、[2.9.2節](#ch31-names-transport-and-time-bcd325b)）。[4.1節](#ch31-ho-tools)で作った試験用 OU（`Kerberos`）に試験用のサービス アカウント（例：`svc-web1`）を作り、SPN `HTTP/webapp.ad.example.com` を 1件だけ登録します。そのうえで、未登録の名前（`HTTP/nosuchapp.ad.example.com`）と登録済みの名前でチケット要求の結果を比べます。

作成と SPN 登録には、対象 OU への作成権限と `servicePrincipalName` 属性への書き込み権限が必要です（コードでは、パスワードを乱数で設定し、画面には表示しません）。このアカウントと SPN は、続く[4.8.4節](#ch31-screen-verify-26-36-section)（重複登録の拒否）と[4.12.1節](#ch31-screen-verify-26-41-section)（kvno）でも使うため、ここでは削除せず、[4.12.1節](#ch31-screen-verify-26-41-section)のコードの末尾で削除します。確認コマンドの例は次のとおりです。

```powershell
# ドメインコントローラーで、試験用のサービス アカウントを作り、SPN を 1 件だけ登録する
New-ADUser -Name 'svc-web1' -Path 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Enabled $true `
    -AccountPassword (ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA1!') -AsPlainText -Force) -Server dc01.ad.example.com
Set-ADUser -Identity 'svc-web1' -ServicePrincipalNames @{ Add = 'HTTP/webapp.ad.example.com' } -Server dc01.ad.example.com

# クライアント端末で、未登録の名前と登録済みの名前のチケットを順に要求する
klist get HTTP/nosuchapp.ad.example.com
klist get HTTP/webapp.ad.example.com | Select-String 'retrieved|failed|Error calling'
klist | Select-String 'Server: HTTP/webapp' -Context 0,2
```

<a id="ch31-screen-verify-26-35" name="ch31-screen-verify-26-35"></a>

![画面31-23 SPN を登録していない名前と、登録した名前のチケット](../images/captures/VERIFY-31-35.png)

**画面31-23**　SPN を登録していない名前と、登録した名前のチケット

| 要求した SPN | 登録先のアカウント | `klist get` の結果 | 意味 |
| --- | --- | --- | --- |
| `HTTP/nosuchapp…` | なし（0件） | `0xc000018b` で失敗する | KDC が名前からアカウントを見つけられない（エラー 7） |
| `HTTP/webapp…` | 試験用サービス アカウント（1件） | `has been retrieved successfully.` で成功する | KDC が登録先アカウントの鍵でチケットを保護して発行した |

[画面31-23](#ch31-screen-verify-26-35)の 1つ目は、どこにも登録していない `HTTP/nosuchapp…` の要求です。KDC が返したエラー 7（`KDC_ERR_S_PRINCIPAL_UNKNOWN`）が、`klist` 上では NTSTATUS `0xc000018b` として表示されます。2つ目は SPN を 1件だけ登録した `HTTP/webapp…` の要求で、成功してキャッシュにサービスチケットが加わります。2026年4月以降の更新を適用した KDC では、`msDS-SupportedEncryptionTypes` が未設定のアカウントは `0x18` とみなされるため（[3.4.4節](#ch31-encryption-selection-b5bd2af)）、AES-256 で発行されます（[4.11節](#ch31-observe-keys-and-kvno)）。このように、SPN の登録が 0件なら失敗し、1件ならそのアカウントの鍵で発行されます。

<a id="ch31-observe-spn-list-query" name="ch31-observe-spn-list-query"></a>

#### 4.8.3 メンバーサーバーの SPN 一覧と所有者の検索

どのアカウントにどの SPN が付いているかを調べるには、Windows 標準の `setspn` コマンドを使います（[2.9.1節](#ch31-names-transport-and-time-35fe3df)、[2.9.3節](#ch31-names-transport-and-time-c73e5d7)）。`-L` は指定したアカウントの SPN 一覧を表示し、`-Q` は指定した SPN を所有しているアカウントをドメイン内から逆引きします。[4.8.1節](#ch31-screen-verify-26-16-a-section)の確認の後に AD LDS と [DFS レプリケーション](../GLOSSARY.md#term-dfsr)の役割を追加したメンバーサーバー（`srv01`）で、SPN 一覧の先頭 15行と所有者の逆引き結果を確認します。

```powershell
# メンバー サーバーに登録された SPN 一覧の先頭 15 行を表示する
setspn -L srv01 | Select-Object -First 15

# 指定した SPN の所有者アカウントを逆引きする
setspn -Q HOST/srv01.ad.example.com
```

<a id="ch31-screen-verify-26-20" name="ch31-screen-verify-26-20"></a>

![画面31-24 メンバー サーバーの SPN 一覧（setspn -L）と所有者検索（setspn -Q）](../images/captures/VERIFY-31-20.png)

**画面31-24**　メンバー サーバーの SPN 一覧（setspn -L）と所有者検索（setspn -Q）

[画面31-24](#ch31-screen-verify-26-20)の `setspn -L` の先頭 15行には、`ldap/`、`E3514235-…-ADAM/`（AD LDS）、`Dfsr-…/`（DFS レプリケーション）、`TERMSRV/`、`WSMAN/` の SPN が並んでいます。このうち `ldap/`、`E3514235-…-ADAM/`、`Dfsr-…/` は、AD LDS と DFS レプリケーションの役割に対応する SPN です。サーバーに役割を追加すると、そのサービスが使う SPN がコンピューター アカウントに自動で追加されます。続く `setspn -Q` では、指定した `HOST/` の SPN を持つアカウントとしてメンバーサーバーのコンピューター アカウントが 1件だけ返り、末尾に `Existing SPN found!` と表示されています。AP 交換で復号失敗（エラー 41）が起きたときは、`setspn -Q`（マルチドメイン環境ではフォレスト全体を検索する `setspn -F -Q`）が返す所有者と、実際にサービスを動かしている実行アカウントが一致しているかを突き合わせます。

<a id="ch31-screen-verify-26-36-section" name="ch31-screen-verify-26-36-section"></a>

#### 4.8.4 SPN の重複登録の拒否を確認する

SPN はフォレスト全体で一意である必要があります（[2.9.2節](#ch31-names-transport-and-time-bcd325b)）。[4.8.2節](#ch31-screen-verify-26-35-section)で `HTTP/webapp.ad.example.com` を登録した状態のまま、2つ目の試験用アカウント（例：`svc-web2`）にも同じ SPN を登録しようとするとどうなるかを、ドメインコントローラー上で確かめます。`setspn -S`（重複チェック付き登録）と、`Set-ADUser` による属性への直接書き込みの二通りを試します。確認後は、コードの末尾で `svc-web2` を削除します（`svc-web1` は[4.12.1節](#ch31-screen-verify-26-41-section)で使うため残します）。このコードは、試験用のアカウントを作るドメインコントローラー（`dc01`）の上で実行します。確認コマンドの例は次のとおりです。

```powershell
# 4.8.2節の試験用アカウントがない場合は、同じ名前で作り直して SPN を登録する（パスワードは乱数で、表示しない）
if (-not (Get-ADUser -Filter "SamAccountName -eq 'svc-web1'" -Server dc01.ad.example.com)) {
    New-ADUser -Name 'svc-web1' -Path 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Enabled $true -ServicePrincipalNames 'HTTP/webapp.ad.example.com' `
        -AccountPassword (ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA1!') -AsPlainText -Force) -Server dc01.ad.example.com
}

# ドメインコントローラー（dc01）で実行する。2 つ目の試験用アカウントを作る
New-ADUser -Name 'svc-web2' -Path 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Enabled $true `
    -AccountPassword (ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA1!') -AsPlainText -Force) -Server dc01.ad.example.com

# 登録済みの SPN を確認したあと、別アカウントへ同じ SPN を登録しようとする
Get-ADUser svc-web1 -Properties msDS-SupportedEncryptionTypes, ServicePrincipalName | Format-List Name, msDS-SupportedEncryptionTypes, ServicePrincipalName
setspn -S HTTP/webapp.ad.example.com svc-web2
Set-ADUser svc-web2 -ServicePrincipalNames @{Add='HTTP/webapp.ad.example.com'}

# 確認後に 2 つ目の試験用アカウントを削除する
Remove-ADUser -Identity 'svc-web2' -Confirm:$false -Server dc01.ad.example.com
```

<a id="ch31-screen-verify-26-36" name="ch31-screen-verify-26-36"></a>

![画面31-25 同じ SPN の重複登録が拒否される](../images/captures/VERIFY-31-36.png)

**画面31-25**　同じ SPN の重複登録が拒否される

| 実行したコマンド | 結果 | 読み方 |
| --- | --- | --- |
| `Get-ADUser …` | `ServicePrincipalName` が `HTTP/webapp…`、`msDS-SupportedEncryptionTypes` は空 | SPN は 1つ目のアカウントに 1件だけあり、暗号化の種類は未設定 |
| `setspn -S …` | `Duplicate SPN found, aborting operation!` | 既存の登録先が見つかり、コマンド側で登録を中止する |
| `Set-ADUser … -ServicePrincipalNames @{Add=…}` | `The operation failed because SPN value provided for addition/modification is not unique forest-wide`（`ActiveDirectoryServer:8647`） | `setspn` を通さない直接書き込みでも、DC が拒否する |

[画面31-25](#ch31-screen-verify-26-36)では、`setspn -S` が既存の所有者を検出して中止するだけでなく、`Set-ADUser` で属性へ直接書き込もうとしてもドメインコントローラーが「フォレスト全体で一意でない」として拒否しています。Windows Server 2012 R2 以降のドメインコントローラーは、SPN と UPN がフォレスト内で重複する書き込みを自動で防ぎ、拒否された書き込みは DC の Directory Service ログにイベント 2974 として残ります[[48]](#ch31-ref-48)。ただし、Windows Server 2012 R2 より前の DC で作られた重複は、そのまま残っていることがあります。また、[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）に問い合わせられない DC が書き込みを受けた場合などにも、重複が残ることがあります。既存の重複は、次節の `setspn -X -F` で点検します[[48]](#ch31-ref-48)。

<a id="ch31-observe-setspn-dup-check" name="ch31-observe-setspn-dup-check"></a>

#### 4.8.5 フォレスト全体の SPN 重複検査

環境内に重複した SPN が残っていないかを一覧で調べるには、`setspn -X -F` を実行します（[2.9.2節](#ch31-names-transport-and-time-bcd325b)）。`-F` を付けることで、現在のドメインだけでなくフォレスト全体を横断して検査できます。

```powershell
setspn -X -F
```

<a id="ch31-screen-verify-26-19" name="ch31-screen-verify-26-19"></a>

![画面31-26 setspn -X -F によるフォレスト全体の SPN 重複検査の結果](../images/captures/VERIFY-31-19.png)

**画面31-26**　setspn -X -F によるフォレスト全体の SPN 重複検査の結果

[画面31-26](#ch31-screen-verify-26-19)では、フォレスト全体の検索（`Checking forest ...`）の結果、重複した SPN が 3組列挙され、末尾に `found 3 groups of duplicate SPNs.` と表示されています。1組目の `RestrictedKrbHost/` と 2組目の `HOST/` は、どちらも子ドメインの DC の短い名前の SPN で、子ドメインの DC のコンピューター オブジェクトと、親ドメインに残った同じ名前の古いコンピューター オブジェクトの両方に登録されています。このように同じ SPN が 2つのアカウントにあると、KDC が宛先を一意に決められず、TGS 交換が失敗したり NTLM へ切り替わったりします。

3組目の `kadmin/changepw` は、各ドメインの `krbtgt` が持つパスワード変更用の既定 SPN です。`-F` でフォレスト全体を検査すると必ず重複として表示されますが、これは正常な構成なので削除してはいけません。それ以外の重複があると、KDC が System ログにイベント 11（ソース `Kerberos-Key-Distribution-Center`、`duplicate names`）を記録することがあります。マルチドメイン環境では `-F` を付け忘れると他ドメインとの重複を見落とすため、必ず `-F` を付けて確認します。

<a id="ch31-observe-clock-skew" name="ch31-observe-clock-skew"></a>

### 4.9 クライアントの時計を進めて時刻のずれの影響を確認する

クライアントの時計を一時的に進めて、KDC が返すエラーと、クライアントが自動で補正して再試行する様子を確かめます（仕組みは[2.11節](#ch31-time-and-clock-skew)）。

> [!WARNING]
> 試験端末で時刻サービス（`w32time`）を停止して時計を変更し、`pktmon` でパケット採取を行います。確認後は必ず `Start-Service w32time` と `w32tm /resync` で時刻を元に戻し、`pktmon` を停止してください。

<a id="ch31-screen-verify-26-17-a-section" name="ch31-screen-verify-26-17-a-section"></a>

#### 4.9.1 時刻差エラー（エラー 37）と自動補正を確認する

Kerberos では、クライアントと KDC の時計のずれが許容差（既定 5分）を超えると `KRB_AP_ERR_SKEW`（エラー 37）が返ります（[2.5.3節](#ch31-as-tgs-ap-exchanges-4c5e30d)、[2.11.2節](#ch31-names-transport-and-time-e8f6e1a)）。ただし Windows クライアントは、KDC が返したエラーに含まれるサーバー時刻（`stime`）を読み取り、認証子を作り直して自動で再試行します。

この動きは、試験用のクライアント端末で、管理者権限の PowerShell を使って確かめます。`w32time` を一時的に止めて時計を 10分進め、`pktmon` でポート 88 を採取しながらサービスチケットを要求します。`finally` ブロックで `w32time` を再開して時刻同期を元に戻し、`w32tm /stripchart` で差が戻ったことを確かめます。`klist tgt` の出力にはセッション鍵も含まれるため、`TimeSkew` の行だけを抜き出します。

```powershell
pktmon filter remove
pktmon filter add -p 88
pktmon start --capture --pkt-size 0 --file-name skew.etl

klist tgt | Select-String 'TimeSkew'
Stop-Service w32time
Set-Date (Get-Date).AddMinutes(10)
try {
    klist get WSMAN/srv01.ad.example.com
    klist tgt | Select-String 'TimeSkew'
} finally {
    Start-Service w32time
    w32tm /resync
    pktmon stop
    pktmon filter remove
}
w32tm /stripchart /computer:dc01.ad.example.com /dataonly /samples:1

pktmon etl2pcap skew.etl --out skew.pcapng
tshark -r skew.pcapng -Y kerberos -N n
# frame.number は上の出力で確認した KRB-ERROR のフレーム番号に置き換える
tshark -r skew.pcapng -Y "frame.number == 6" -V -O kerberos
Remove-Item .\skew.etl, .\skew.pcapng -Force -ErrorAction SilentlyContinue
```

<a id="ch31-screen-verify-26-17-a" name="ch31-screen-verify-26-17-a"></a>

![画面31-27a 時計を進めてチケットを要求し、時計を戻す操作の画面](../images/captures/VERIFY-31-17-a.png)

**画面31-27a**　時計を進めてチケットを要求し、時計を戻す操作の画面

<a id="ch31-screen-verify-26-17-b" name="ch31-screen-verify-26-17-b"></a>

![画面31-27b TGS-REQ に対する KRB_AP_ERR_SKEW と、再試行の成功](../images/captures/VERIFY-31-17-b.png)

**画面31-27b**　TGS-REQ に対する KRB_AP_ERR_SKEW と、再試行の成功

<a id="ch31-screen-verify-26-17-c" name="ch31-screen-verify-26-17-c"></a>

![画面31-27c KRB_AP_ERR_SKEW の展開（stime）](../images/captures/VERIFY-31-17-c.png)

**画面31-27c**　KRB_AP_ERR_SKEW の展開（stime）

[画面31-27a](#ch31-screen-verify-26-17-a)では、時計を進める前の `TimeSkew` は `+ 0:00 minute(s)` です。時計を 10分進めた後も `klist get` は成功し、`TimeSkew` は `- 10:00 minute(s)` に変わっています。クライアントが KDC との時刻差を記憶して補正したためです。`w32time` を起動した直後の `w32tm /resync` は、画面のように `no time data was available` で失敗することがあります。続く `w32tm /stripchart` では、ドメインコントローラーとの差が `+0.0003` 秒に戻っています。差が戻らないときは、`w32tm /resync` をくり返すか、`Set-Date (Get-Date).AddMinutes(-10)` で時計を手動で戻してください。

ネットワーク上の通信を並べた[画面31-27b](#ch31-screen-verify-26-17-b)では、最初の TGS_REQ（フレーム 4）に対して KDC（画面の例では `10.10.10.12`）が `KRB5KRB_AP_ERR_SKEW`（37、フレーム 6）を返し、直後の再試行（フレーム 13）が TGS_REP で成功しています。フレーム 6 を展開した[画面31-27c](#ch31-screen-verify-26-17-c)では、`error-code` が `eRR-SKEW (37)` で、`stime` に KDC の時刻（`07:03:58`）が入っています。クライアントはこの時刻を使って認証子を作り直し、フレーム 13 で再試行します（AP 交換での同様の再試行は MS-KILE §3.2.5.8[[5]](#ch31-ref-5) に規定されています）。これに対し、時計を進めた後に `klist purge` で TGT を消去してからチケットを再取得すると、最初の `AS-REQ` に対する `KRB-ERROR(0x19)`（`KDC_ERR_PREAUTH_REQUIRED`）の `stime` で、時刻差が先に補正されます。そのため、クライアントだけのずれでは `KRB_AP_ERR_SKEW`（`0x25`）が現れない場合があります（+3分〜+120分の実測と、それでも 5分許容差が障害になる条件は[第7章](07-windows-time.md#ch07-screen-verify-07-13)）。

<a id="ch31-observe-delegation" name="ch31-observe-delegation"></a>

### 4.10 3種類の委任設定と AD 属性の違い

前段のサーバーが利用者の代わりに後段のサーバーへ接続する「委任」では、方式によって、書き換わる AD のオブジェクトと属性、および設定に必要な権限が異なります（仕組みは[2.12.2節](#ch31-delegation-e5b1fe3)・[2.12.3節](#ch31-delegation-three-modes)、詳しい仕様は[3.6.4節](#ch31-delegation-0ff1ec1)〜[3.6.6節](#ch31-delegation-7ec603c)）。

> [!WARNING]
> 試験用コンピューター アカウントの作成と委任設定を行います。確認後は試験用コンピューターを削除してください。

| 委任設定の状態 | 設定する側と AD 属性 | 設定に要る権限 | 後段サービスへの代理認証の動作 |
| --- | --- | --- | --- |
| 委任なし（オフ・既定） | `TrustedForDelegation = False`、許可属性は空 | ― | 前段サービスは利用者の身元で後段サービスへ接続できない（二段目で拒否） |
| 非制約委任（オン） | 前段側：`TrustedForDelegation = True` | `SeEnableDelegationPrivilege` と前段オブジェクトへの書き込み | 利用者の TGT が前段へ渡り、任意のサービスへ代理接続できる（高リスク） |
| 従来の制約付き委任（Kerberos のみ／任意プロトコル） | 前段側：`msDS-AllowedToDelegateTo`（任意プロトコル時は `TrustedToAuthForDelegation = True` を追加） | `SeEnableDelegationPrivilege` と前段オブジェクトへの書き込み | 登録した特定 SPN に限って前段が代理チケットを取得できる（同一ドメイン内） |
| リソースベースの制約付き委任（RBCD） | 後段（リソース）側：`msDS-AllowedToActOnBehalfOfOtherIdentity` | リソース側オブジェクトへの書き込み（ドメイン管理者は不要） | 後段側が許可した前段アカウントからのみ代理チケット発行を受け入れる。プロトコル変換は常に許される（`TrustedToAuthForDelegation` は使わない） |

<a id="ch31-screen-verify-26-11-a-section" name="ch31-screen-verify-26-11-a-section"></a>

#### 4.10.1 管理画面（委任タブ）での Kerberos のみとプロトコル変換の違い

Active Directory ユーザーとコンピューター（`dsa.msc`）で、SPN を持つコンピューターまたはサービス アカウントのプロパティを開くと `[Delegation]`（委任）タブが現れます（[3.6.5節](#ch31-delegation-e8c8180)）。従来の制約付き委任の委任タブの構成と、「任意の認証プロトコル（プロトコル変換あり）」へ切り替える選択肢の位置を、`Use Kerberos only` で `cifs` を 1件許可した試験用のコンピューター アカウント（画面の例では `deleg-g01`）で確認します。変更には `SeEnableDelegationPrivilege` と前段オブジェクトへの書き込み権限が必要です。切り替え後に `[OK]` を押すと AD の属性が書き換わるため、操作は必ず試験用のアカウントで行い、確認後に削除して元に戻します。

```powershell
# ドメインコントローラーで、画面確認用の試験コンピューターを作成して cifs SPN を 1 件許可する
$ouDn = 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com'
New-ADComputer -Name 'deleg-g01' -Path $ouDn -Server dc01.ad.example.com
Set-ADComputer -Identity 'deleg-g01' -Add @{ 'msDS-AllowedToDelegateTo' = 'cifs/dc01.ad.example.com' } `
    -Server dc01.ad.example.com

# Active Directory ユーザーとコンピューターを開き、deleg-g01 のプロパティで [Delegation] タブを確認する
dsa.msc
```

<a id="ch31-screen-verify-26-11-a" name="ch31-screen-verify-26-11-a"></a>

![画面31-28a 委任タブ（Use Kerberos only）](../images/captures/VERIFY-31-11-a.png)

**画面31-28a**　委任タブ（Use Kerberos only）

<a id="ch31-screen-verify-26-11-b" name="ch31-screen-verify-26-11-b"></a>

![画面31-28b 委任タブ（切り替える選択肢の位置）](../images/captures/VERIFY-31-11-b.png)

**画面31-28b**　委任タブ（切り替える選択肢「Use any authentication protocol」の位置）

[画面31-28a](#ch31-screen-verify-26-11-a)では、「Trust this computer for delegation to specified services only」の下で「Use Kerberos only」が選ばれ、サービス一覧に許可した後段の `cifs` サービスが 1行入っています。これは前段アカウントの `msDS-AllowedToDelegateTo` に後段 SPN を登録した状態です。[画面31-28b](#ch31-screen-verify-26-11-b)は、切り替える選択肢「Use any authentication protocol」（赤枠）の位置を示す画面で、選択は「Use Kerberos only」のままです。この選択肢へ切り替えると、サービス一覧はそのままで、`userAccountControl` の `TrustedToAuthForDelegation`（プロトコル変換の許可）が追加で有効になります[[11]](#ch31-ref-11)。この属性が `True` になった状態は、4.10.2節の[画面31-29](#ch31-screen-verify-26-12)の `deleg-c01` で確認できます。

画面を確認したら、試験用コンピューターを削除して元に戻します。

```powershell
# 確認後に試験用コンピューターを削除して元に戻す
Remove-ADComputer -Identity 'deleg-g01' -Confirm:$false -Server dc01.ad.example.com
```

<a id="ch31-screen-verify-26-12-section" name="ch31-screen-verify-26-12-section"></a>

#### 4.10.2 3種類の委任が AD のどの属性に保存されるか

非制約委任・従来の制約付き委任・RBCD の違いを AD の属性で比較するため、[4.1節](#ch31-ho-tools)で作った試験用 OU に 3台のダミー コンピューター アカウント（非制約委任用 `deleg-u01`、制約付き委任用 `deleg-c01`、RBCD 用 `deleg-r01`）を作成してそれぞれの方式を設定し、属性を並べて表示します。非制約委任と従来の制約付き委任の設定には、`SeEnableDelegationPrivilege` と前段オブジェクトへの書き込み権限が要ります。RBCD の設定には、リソース側オブジェクトへの書き込み権限が要ります。3台のアカウントは、コマンドの末尾で削除して元に戻します。

```powershell
$ouDn = 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com'
'deleg-u01', 'deleg-c01', 'deleg-r01' | ForEach-Object {
    New-ADComputer -Name $_ -Path $ouDn -Server dc01.ad.example.com
}

# 非制約委任（前段側）
Set-ADComputer -Identity 'deleg-u01' -TrustedForDelegation $true -Server dc01.ad.example.com

# 従来の制約付き委任・プロトコル変換あり（前段側）
Set-ADComputer -Identity 'deleg-c01' -Add @{ 'msDS-AllowedToDelegateTo' = 'cifs/srv01.ad.example.com' } `
    -Server dc01.ad.example.com
Set-ADAccountControl -Identity 'deleg-c01$' -TrustedToAuthForDelegation $true -Server dc01.ad.example.com

# RBCD（後段・リソース側で前段サーバーを許可する）
$frontEnd = Get-ADComputer -Identity 'srv01' -Server dc01.ad.example.com
Set-ADComputer -Identity 'deleg-r01' -PrincipalsAllowedToDelegateToAccount $frontEnd `
    -Server dc01.ad.example.com

# 3 台の属性を並べて確認する
$props = 'TrustedForDelegation', 'TrustedToAuthForDelegation',
         'msDS-AllowedToDelegateTo', 'PrincipalsAllowedToDelegateToAccount'
Get-ADComputer -Filter "Name -like 'deleg-*'" -SearchBase $ouDn -Properties $props `
    -Server dc01.ad.example.com |
    Format-List (@('Name') + $props)

(Get-ADComputer -Identity 'deleg-r01' -Properties msDS-AllowedToActOnBehalfOfOtherIdentity `
    -Server dc01.ad.example.com).'msDS-AllowedToActOnBehalfOfOtherIdentity'.Access

# 後片付け：試験用コンピューターを削除する
'deleg-u01', 'deleg-c01', 'deleg-r01' | ForEach-Object {
    Remove-ADComputer -Identity $_ -Confirm:$false -Server dc01.ad.example.com
}
```

<a id="ch31-screen-verify-26-12" name="ch31-screen-verify-26-12"></a>

![画面31-29 3種類の委任が AD のどの属性に現れるか](../images/captures/VERIFY-31-12.png)

**画面31-29**　3種類の委任が AD のどの属性に現れるか

[画面31-29](#ch31-screen-verify-26-12)に並んだ 3台の属性を比べると、許可の設定先の違いがはっきり見えます。非制約委任（`deleg-u01`）は `TrustedForDelegation` だけが `True` で、許可リストの属性は空です。従来の制約付き委任（`deleg-c01`）では、前段側の `msDS-AllowedToDelegateTo` に後段 SPN が入っています。この例ではプロトコル変換も許可したため、`TrustedToAuthForDelegation` も `True` です。一方、RBCD（`deleg-r01`）では、後段（リソース側）のオブジェクトの `PrincipalsAllowedToDelegateToAccount` に前段サーバーが表示されます。これは `msDS-AllowedToActOnBehalfOfOtherIdentity` 属性を PowerShell が読みやすく表示したもので、属性そのものには前段サーバーを許可するアクセス制御エントリ（ACE）が格納されています。

続いて、RBCD の設定有無によって `S4U2Self`＋`S4U2Proxy` の二段目認証（`client01` → `srv01` の共有 `RbcdTest`）がどう変わるかを実機で確かめます。前段の `client01$` が試験ユーザー `u-rbcd-client` のローカル偽装チケット（`S4U2Self`）を取得した状態で後段共有へアクセスし、`srv01` に RBCD を設定する前（`[State 1]`）と設定した後（`[State 2]`）の成否、`klist` のチケット、後段の Security ログ（イベント `4624`）を比べます（[画面31-30](#ch31-screen-verify-31-45)）。

> [!WARNING]
> 後段サーバー（`srv01`）の `PrincipalsAllowedToDelegateToAccount`（`msDS-AllowedToActOnBehalfOfOtherIdentity`）を一時変更し、試験ユーザーと共有を作成します。確認後に必ず RBCD 設定を空に戻し、試験ユーザーと共有を削除してください。

```powershell
# 確認コマンドの例（DC で試験ユーザーと RBCD 設定を制御し、client01 の SYSTEM コンテキストから二段目アクセスを検証）
$dc = 'dc01.ad.example.com'
$frontSvc = Get-ADComputer -Identity 'client01' -Server $dc

# [State 1] RBCD 未設定（PrincipalsAllowedToDelegateToAccount が空）を確認
Get-ADComputer -Identity 'srv01' -Properties PrincipalsAllowedToDelegateToAccount -Server $dc |
    Select-Object Name, PrincipalsAllowedToDelegateToAccount
# client01 上の SYSTEM コンテキストで u-rbcd-client の S4U2Self 偽装を行い、
# \\srv01.ad.example.com\RbcdTest を一覧する → UnauthorizedAccessException: Access is denied
klist -li 0x3e7 | Select-String 'Server:'

# [State 2] 後段 srv01 に前段 client01$ の RBCD を許可し、両側で SYSTEM キャッシュを消去
Set-ADComputer -Identity 'srv01' -PrincipalsAllowedToDelegateToAccount $frontSvc -Server $dc
klist -li 0x3e7 purge
# 同じ S4U2Self 偽装で \\srv01.ad.example.com\RbcdTest を一覧 → 成功（1 item(s)）
# 偽装 LUID の klist で cifs/srv01.ad.example.com（Cache Flags: 0）を確認
# srv01 の Security ログでイベント 4624（TargetUserName = u-rbcd-client, LogonType = 3, Kerberos）を確認
Get-WinEvent -ComputerName 'srv01.ad.example.com' -FilterHashtable @{ LogName = 'Security'; Id = 4624 } -MaxEvents 20 |
    Where-Object { $_.Properties[5].Value -eq 'u-rbcd-client' -and $_.Properties[8].Value -eq 3 } |
    Select-Object -First 1 TimeCreated, @{ N = 'User'; E = { $_.Properties[5].Value } }, @{ N = 'LogonType'; E = { $_.Properties[8].Value } }, @{ N = 'AuthPkg'; E = { $_.Properties[10].Value } }

# 後片付け：RBCD 設定を空に戻し、試験ユーザー・共有を削除してチケットを消去
Set-ADComputer -Identity 'srv01' -PrincipalsAllowedToDelegateToAccount $null -Server $dc
Remove-ADUser -Identity 'u-rbcd-client' -Confirm:$false -Server $dc
klist -li 0x3e7 purge
```

<a id="ch31-screen-verify-31-45" name="ch31-screen-verify-31-45"></a>

![画面31-30 RBCD の設定有無による S4U2Self + S4U2Proxy 二段目認証の前後比較](../images/captures/VERIFY-31-45.png)

**画面31-30**　RBCD の設定有無による S4U2Self + S4U2Proxy 二段目認証の前後比較

| 状態 | `srv01` の RBCD 設定 | 偽装状態での後段共有アクセス | `client01` の `klist` | `srv01` の Security イベント `4624` |
| --- | --- | --- | --- | --- |
| `[State 1]`（設定前） | `PrincipalsAllowedToDelegateToAccount = {}` | `FAILED: UnauthorizedAccessException: Access is denied` | `krbtgt` と自身宛て S4U チケットのみ（`cifs/srv01` なし） | 利用者としての Kerberos ログオンなし |
| `[State 2]`（設定後） | `Set-ADComputer SRV01 -PrincipalsAllowedToDelegateToAccount (Get-ADComputer CLIENT01)`＋`klist -li 0x3e7 purge` | `SUCCESS: listed RbcdTest (1 item(s))` | 偽装 LUID に `Client: u-rbcd-client`、`Server: cifs/srv01…`、`Cache Flags: 0` | `TargetUserName = u-rbcd-client`、`LogonType = 3`、`AuthPackage = Kerberos` |

[画面31-30](#ch31-screen-verify-31-45)の `[State 1]` では、`CLIENT01$` は `u-rbcd-client` に対するローカルの `S4U2Self` までは成功しても、後段共有 `\\srv01.ad.example.com\RbcdTest` への二段目アクセスが `UnauthorizedAccessException: Access is denied` で拒否され、`klist -li 0x3e7` にも `cifs/srv01` チケットは現れません。`[State 2]` で後段の `SRV01` に `CLIENT01` を許可し、両側で `klist -li 0x3e7 purge` を実行した後は、同じ偽装アクセスが `listed RbcdTest (1 item(s))` で成功します。このとき `CLIENT01` の偽装 LUID 上の `klist` に転送された `S4U2Proxy` チケット（`cifs/srv01…`、`Cache Flags: 0`）が並び、`SRV01` の Security ログのイベント `4624` にも `TargetUserName = u-rbcd-client`、`LogonType = 3 (Network)`、`AuthPackage = Kerberos` が記録されます。確認後は `SRV01` の RBCD 設定を空に戻し、試験ユーザーと共有を削除します。

<a id="ch31-screen-verify-26-42-section" name="ch31-screen-verify-26-42-section"></a>

#### 4.10.3 委任設定の有無によるサービスチケットのフラグ（`ok_as_delegate`）の違いを確認する

AD の委任設定は、管理画面や属性だけでなく、KDC が発行するサービスチケットの `Ticket Flags` にも直接現れます（[3.2.6節](#ch31-ticket-structure-and-lifetime-4e9967e)、[2.12.2節](#ch31-delegation-e5b1fe3)）。非制約委任が既定で有効になっているドメインコントローラー（`TrustedForDelegation = True`）と、委任を設定していないメンバーサーバー（`TrustedForDelegation = False`）のそれぞれに対してクライアント端末からサービスチケットを取得し、`klist` の `Ticket Flags` を比較します。

```powershell
# クライアント端末で、委任なしのメンバー サーバーと、非制約委任が有効な DC のチケットをそれぞれ取得して比べる
klist get cifs/srv01.ad.example.com | Select-String 'retrieved|failed'
klist get ldap/dc01.ad.example.com | Select-String 'retrieved|failed'
klist | Select-String 'Server: (cifs/srv01|ldap/dc01)' -Context 0,2
```

<a id="ch31-screen-verify-26-42" name="ch31-screen-verify-26-42"></a>

![画面31-31 委任設定の有無で変わるサービス チケットのフラグ（ok_as_delegate）](../images/captures/VERIFY-31-42.png)

**画面31-31**　委任設定の有無で変わるサービス チケットのフラグ（ok_as_delegate）

| 接続先サーバーの役割 | AD の `TrustedForDelegation` | `klist` の `Ticket Flags` | `ok_as_delegate` |
| --- | --- | --- | --- |
| メンバーサーバー（`cifs/srv01…`） | `False`（委任なし・既定） | `0x40a10000` | 付かない |
| ドメインコントローラー（`ldap/dc01…`） | `True`（非制約委任あり） | `0x40a50000` | 付く |

[画面31-31](#ch31-screen-verify-26-42)の 2枚は、どちらも `AES-256-CTS-HMAC-SHA1-96` のサービスチケットです。メンバーサーバー宛ての `cifs/` チケットのフラグは `0x40a10000`（`forwardable renewable pre_authent name_canonicalize`）で、ドメインコントローラー宛ての `ldap/` チケットは `ok_as_delegate` が加わって `0x40a50000` になっています。クライアントはこのフラグを手がかりに、接続先が委任の信頼対象かどうかを判断します。実際に委任されるかどうかは、`ok_as_delegate` に加えて、利用者側の委任不可設定や Credential Guard・Protected Users などの制約もあわせて評価して決まります。

<a id="ch31-observe-keys-and-kvno" name="ch31-observe-keys-and-kvno"></a>

### 4.11 暗号化の種類の設定（msDS-SupportedEncryptionTypes）による RC4 と AES の違い

Kerberos のチケットには、「チケットの暗号化部分を保護する暗号化の種類」と「通信に使うセッション鍵の暗号化の種類」の 2つの暗号化の種類があります。チケットの暗号化の種類は、主にサービス アカウントの `msDS-SupportedEncryptionTypes` で決まります。セッション鍵の暗号化の種類は、この属性に、クライアントが申告した暗号化の種類（`Advertized Etypes`）と KDC の許可を合わせて、チケットの暗号化の種類とは別に決まります（仕組みは[2.13.1節](#ch31-encryption-selection-2ca1bbf)、[3.1.2節](#ch31-keys-and-kvno-ada2d13)、暗号化の種類の番号と属性のビット値は[3.4.1節](#ch31-encryption-selection-10863c4)）。

> [!WARNING]
> 試験用サービス アカウントの作成と `msDS-SupportedEncryptionTypes` の変更を行います。確認後は試験用アカウントを削除してください。

<a id="ch31-observe-enctype-attribute-klist" name="ch31-observe-enctype-attribute-klist"></a>
<a id="ch31-screen-verify-26-02-a-section" name="ch31-screen-verify-26-02-a-section"></a>

#### 4.11.1 チケットの暗号化の種類とセッション鍵の暗号化の種類が分かれる様子を klist とイベント 4769 で確かめる

暗号化の種類の設定が異なる 2つのサービス アカウントを用意し、同じクライアントから両方のチケットを取得して結果を比べます。1つは AES 専用（`24`／`0x18`）に設定した `svc-aes`（SPN は `HTTP/aes.ad.example.com`）、もう 1つは RC4 チケット＋AES セッション鍵（`36`／`0x24`）に設定した `svc-rc4`（SPN は `HTTP/rc4.ad.example.com`）です。

| `msDS-SupportedEncryptionTypes` の設定 | チケットの暗号化の種類（`4769`） | セッション鍵の暗号化の種類（`4769`） | 動作の特徴 |
| --- | --- | --- | --- |
| `24`（`0x18`：AES128＋AES256） | `0x12`（AES256） | `0x12`（AES256） | チケット・セッション鍵とも AES。推奨構成 |
| `36`（`0x24`：RC4＋AES-SK） | `0x17`（RC4-HMAC） | `0x12`（AES256） | AES 復号できない古いサービス向けの一時設定（セッション鍵は AES を維持） |
| 未設定（空欄） | KDC 既定（2026年4月以降は `0x18` 相当） | KDC 既定（AES） | RC4 のみに対応する相手への要求は拒否され、System ログに Kdcsvc のイベント（強制後は `203`・`204`・`208`・`209`）が記録される |

クライアント端末で両方の SPN のチケットを要求して `klist` で比べたあと、ドメインコントローラーのイベント ビューアー（`eventvwr.msc` → `Windows Logs` → `Security`（Windows ログ → セキュリティ）→ イベント ID `4769`）で `svc-rc4` と `svc-aes` それぞれの発行記録を開きます。PowerShell で言語に依存せず XML の `EventData` から暗号化の種類の関連の項目を抜き出す確認コマンドの例は次のとおりです。

```powershell
# ドメインコントローラーで、暗号化の種類の設定が異なる 2 つの試験用サービス アカウントを作る（パスワードは乱数で、表示しない）
@{ Name = 'svc-aes'; Spn = 'HTTP/aes.ad.example.com'; Etypes = 24 }, @{ Name = 'svc-rc4'; Spn = 'HTTP/rc4.ad.example.com'; Etypes = 36 } | ForEach-Object {
    New-ADUser -Name $_.Name -Path 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Enabled $true -ServicePrincipalNames $_.Spn `
        -OtherAttributes @{ 'msDS-SupportedEncryptionTypes' = $_.Etypes } `
        -AccountPassword (ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA1!') -AsPlainText -Force) -Server dc01.ad.example.com
}

# クライアント端末で 2 つの SPN のチケットを取得し、暗号化の種類の行を比較する
klist get HTTP/aes.ad.example.com
klist get HTTP/rc4.ad.example.com
klist | Select-String 'Server: HTTP' -Context 0,8

# 要求を受けたドメインコントローラーで、直近のイベント 4769 の EventData から暗号化の種類に関する項目を抜き出す
Get-WinEvent -ComputerName dc01.ad.example.com -FilterHashtable @{ LogName = 'Security'; Id = 4769 } -MaxEvents 20 |
    ForEach-Object {
        $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        if ($d.ServiceName -match '^svc-(aes|rc4)$') {
            [pscustomobject]@{
                Time           = $_.TimeCreated
                ServiceName    = $d.ServiceName
                TicketEncType  = $d.TicketEncryptionType
                SessionEncType = $d.SessionKeyEncryptionType
                ServiceEtypes  = $d.ServiceSupportedEncryptionTypes
                Advertized     = $d.ClientAdvertizedEncryptionTypes
            }
        }
    } | Format-Table -AutoSize

# 確認後に試験用のサービス アカウントを削除する
'svc-aes', 'svc-rc4' | ForEach-Object { Remove-ADUser -Identity $_ -Confirm:$false -Server dc01.ad.example.com }
```

<a id="ch31-screen-verify-26-02-a" name="ch31-screen-verify-26-02-a"></a>

![画面31-32a klist で見たチケットとセッション鍵の暗号化の種類（HTTP/rc4 と HTTP/aes）](../images/captures/VERIFY-31-02-a.png)

**画面31-32a**　klist で見たチケットとセッション鍵の暗号化の種類（HTTP/rc4 と HTTP/aes）

<a id="ch31-screen-verify-26-02-b" name="ch31-screen-verify-26-02-b"></a>

![画面31-32b svc-rc4 のイベント 4769 前半（MSDS-SupportedEncryptionTypes が 0x24）](../images/captures/VERIFY-31-02-b.png)

**画面31-32b**　svc-rc4 のイベント 4769 前半（MSDS-SupportedEncryptionTypes が 0x24）

<a id="ch31-screen-verify-26-02-b2" name="ch31-screen-verify-26-02-b2"></a>

![画面31-32c svc-rc4 のイベント 4769 後半（Ticket が 0x17、Session が 0x12）](../images/captures/VERIFY-31-02-b2.png)

**画面31-32c**　svc-rc4 のイベント 4769 後半（Ticket が 0x17、Session が 0x12）

<a id="ch31-screen-verify-26-02-c" name="ch31-screen-verify-26-02-c"></a>

![画面31-32d svc-aes のイベント 4769 前半（MSDS-SupportedEncryptionTypes が 0x18）](../images/captures/VERIFY-31-02-c.png)

**画面31-32d**　svc-aes のイベント 4769 前半（MSDS-SupportedEncryptionTypes が 0x18）

<a id="ch31-screen-verify-26-02-c2" name="ch31-screen-verify-26-02-c2"></a>

![画面31-32e svc-aes のイベント 4769 後半（Ticket・Session とも 0x12）](../images/captures/VERIFY-31-02-c2.png)

**画面31-32e**　svc-aes のイベント 4769 後半（Ticket・Session とも 0x12）

| 項目 | `svc-rc4`（[画面31-32b](#ch31-screen-verify-26-02-b)・[画面31-32c](#ch31-screen-verify-26-02-b2)） | `svc-aes`（[画面31-32d](#ch31-screen-verify-26-02-c)・[画面31-32e](#ch31-screen-verify-26-02-c2)） | 読み方 |
| --- | --- | --- | --- |
| `Service Name` | `svc-rc4` | `svc-aes` | チケットの対象となったサービス アカウント |
| `MSDS-SupportedEncryptionTypes` | `0x24 (RC4, AES-SK)` | `0x18 (AES128-SHA96, AES256-SHA96)` | サービス アカウントの対応暗号設定 |
| `Available Keys` | `RC4, AES128-SHA96, AES256-SHA96, AES128-SHA256, AES256-SHA384` | 同じ | AD に保持されている鍵の一覧（使われた暗号とは別[[15]](#ch31-ref-15)） |
| `Advertized Etypes` | `AES256`, `AES128`, `RC4` ほか | 同じ | クライアントが対応を申告した暗号化の種類の一覧 |
| `Ticket Encryption Type` | `0x17`（RC4-HMAC） | `0x12`（AES256-SHA1） | チケットの暗号化部分の暗号化の種類。サービス属性の差で分かれる |
| `Session Encryption Type` | `0x12`（AES256-SHA1） | `0x12`（AES256-SHA1） | 内部セッション鍵の暗号化の種類。`0x24` でも `AES-SK`（`0x20`）により AES になる |

[画面31-32a](#ch31-screen-verify-26-02-a)の `klist` では、RC4＋AES-SK 設定（`HTTP/rc4…`）のチケットは、`KerbTicket Encryption Type` が `RSADSI RC4-HMAC(NT)`、`Session Key Type` が `AES-256-CTS-HMAC-SHA1-96` で、チケットとセッション鍵の暗号化の種類が分かれています。AES 専用（`HTTP/aes…`）はチケットもセッション鍵も `AES-256-CTS-HMAC-SHA1-96` です。

2つのアカウントへのチケット要求は、ドメインコントローラーのイベント `4769` にも同じ違いとして記録されます（画面の例はドメインコントローラー上で要求したため、`Client Address` は `::1` です）。`svc-rc4`（[画面31-32b](#ch31-screen-verify-26-02-b)・[画面31-32c](#ch31-screen-verify-26-02-b2)）と `svc-aes`（[画面31-32d](#ch31-screen-verify-26-02-c)・[画面31-32e](#ch31-screen-verify-26-02-c2)）では、`Available Keys` もクライアントが申告した `Advertized Etypes` も同じなのに、`MSDS-SupportedEncryptionTypes`（`0x24` と `0x18`）の違いによって `Ticket Encryption Type` が `0x17`（RC4-HMAC）と `0x12`（AES256）へ分かれています[[15]](#ch31-ref-15)。なお、`Available Keys` に表示される `AES128-SHA256` と `AES256-SHA384` は AD 上に鍵が存在することを示すだけで、既定では無効なため実際のチケットやセッション鍵には使われていません（[3.4.1節](#ch31-encryption-selection-10863c4)）。`0x24` のセッション鍵が AES になるのは `0x20`（AES-SK）ビットが含まれるためで[[4]](#ch31-ref-4)、`0x24` は KB5073381 で AES チケットを受け入れられない古いサービス向けに案内される一時設定でもあります（[3.4.4節](#ch31-encryption-selection-b5bd2af)、[[3]](#ch31-ref-3)）。

<a id="ch31-screen-verify-26-44-a-section" name="ch31-screen-verify-26-44-a-section"></a>

#### 4.11.2 サポート外の暗号化の種類（DES のみ）指定による KDC の発行拒否を確認する

サービスチケットの暗号化の種類（`Ticket Encryption Type`）は、「KDC が許可する暗号化の種類」と「対象アカウントの設定（未設定なら `DefaultDomainSupportedEncTypes`）と鍵」の共通部分から選ばれます。セッション鍵の暗号化の種類（`Session Encryption Type`）は、DC の許可ポリシー、対象アカウントが対応する暗号化の種類（`0x20`（`AES-SK`）を含む）、クライアントの申告（`Advertized Etypes`）の共通部分から選ばれます（[2.13.1節](#ch31-encryption-selection-2ca1bbf)、[3.4.2節](#ch31-encryption-selection-2e91e90)）。DES は Windows Server 2008 R2 以降既定で無効であり、Windows Server 2025 では削除されて有効にすることもできません[[13]](#ch31-ref-13)。そのため、サービス アカウントに DES のみを設定すると、KDC はそのアカウント宛てのチケットを発行できず、要求は発行の段階で失敗します（[2.13.2節](#ch31-encryption-selection-3339898)）。

これを確かめるため、ドメインコントローラーで試験用のサービス アカウント（例：`svc-des`）を作成して SPN `HTTP/legacyapp.ad.example.com` を登録します。そのうえで、`msDS-SupportedEncryptionTypes` を DES-CBC-MD5 のみ（`2`）に設定した状態と、AES（`24`／`0x18`）へ切り替えた状態で、クライアント端末から同じ `klist get` を実行して比較します。作業には対象 OU の作成権限と書き込み権限が必要で、確認後に試験用アカウントを削除します。確認コマンドの例は次のとおりです。

```powershell
# ドメインコントローラーで、DES-CBC-MD5 のみ（2）を設定した試験用サービス アカウントを作る
New-ADUser -Name 'svc-des' -Path 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Enabled $true `
    -AccountPassword (ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA1!') -AsPlainText -Force) -Server dc01.ad.example.com
Set-ADUser -Identity 'svc-des' -ServicePrincipalNames @{ Add = 'HTTP/legacyapp.ad.example.com' } `
    -Replace @{ 'msDS-SupportedEncryptionTypes' = 2 } -Server dc01.ad.example.com
```

```powershell
# 1. DES のみの状態で、クライアント端末からサービス チケットを要求する（KDC が拒否する）
klist get HTTP/legacyapp.ad.example.com
```

```powershell
# 2. ドメインコントローラーで、同じアカウントを AES128＋AES256（24）へ変更する
Set-ADUser -Identity 'svc-des' -Replace @{ 'msDS-SupportedEncryptionTypes' = 24 } -Server dc01.ad.example.com
```

```powershell
# 3. もう一度、クライアント端末からサービス チケットを要求する（AES-256 で成功する）
klist get HTTP/legacyapp.ad.example.com | Select-String 'retrieved|failed'
klist | Select-String 'Server: HTTP/legacyapp' -Context 0,2
```

```powershell
# 4. 確認後に、ドメインコントローラーで試験用アカウントを削除する
Remove-ADUser -Identity 'svc-des' -Confirm:$false -Server dc01.ad.example.com
```

<a id="ch31-screen-verify-26-44-a" name="ch31-screen-verify-26-44-a"></a>

![画面31-33a DES のみを設定したサービス アカウントへのチケット要求が拒否される](../images/captures/VERIFY-31-44-a.png)

**画面31-33a**　DES のみを設定したサービス アカウントへのチケット要求が拒否される

<a id="ch31-screen-verify-26-44-b" name="ch31-screen-verify-26-44-b"></a>

![画面31-33b AES（24）へ変更するとサービス チケットの取得が成功する](../images/captures/VERIFY-31-44-b.png)

**画面31-33b**　AES（24）へ変更するとサービス チケットの取得が成功する

| `msDS-SupportedEncryptionTypes` | クライアントの `klist get` | 読み方 |
| --- | --- | --- |
| `2`（DES-CBC-MD5 のみ、[画面31-33a](#ch31-screen-verify-26-44-a)） | `0xc00002fd`（`substatus 0x80090342`：`The encryption type requested is not supported by the KDC.`）で失敗 | DC が許可する暗号化の種類と、アカウントの設定・鍵で対応する暗号化の種類に共通のものがなく、KDC が発行段階で拒否（エラー 14＝`KDC_ERR_ETYPE_NOTSUPP`） |
| `24`（`0x18`：AES128＋AES256、[画面31-33b](#ch31-screen-verify-26-44-b)） | `has been retrieved successfully.` で成功し、`AES-256-CTS-HMAC-SHA1-96` のチケットを取得 | KDC とクライアント・アカウントの対応暗号が一致し、AES-256 で発行された |

[画面31-33a](#ch31-screen-verify-26-44-a)では、DES のみを指定したサービス アカウントに対して KDC が共通の暗号化の種類を見つけられず、`0xc00002fd`（`The encryption type requested is not supported by the KDC.`）を返して発行を止めています。サービス側へ AP 要求が届く前の段階で失敗するため、サービスのログには復号失敗が残らず、クライアントのエラーと KDC 側の監査で切り分けます（KDC 側の記録は[4.14.1節](#ch31-kerberos-diagnosis-831b553)）。同じアカウントの設定を `24`（AES）へ改めた[画面31-33b](#ch31-screen-verify-26-44-b)では、ただちに `AES-256-CTS-HMAC-SHA1-96` のサービスチケットが発行されます。確認後は、手順 4 で試験用アカウントを削除します。

<a id="ch31-observe-key-versions" name="ch31-observe-key-versions"></a>

### 4.12 鍵の世代（kvno）を確認する

試験用アカウントのパスワードをリセットし、AD 上の鍵の世代番号が進む様子を確かめます（仕組みは[3.1.8節](#ch31-keys-and-kvno-3567446)）。

> [!WARNING]
> 試験用サービス アカウントのパスワードをリセットして削除します。手順末尾で試験用アカウントを削除してください。

<a id="ch31-screen-verify-26-41-section" name="ch31-screen-verify-26-41-section"></a>

#### 4.12.1 パスワードのリセットによる kvno の変化を確認する

アカウントのパスワードを変えるたびに、Kerberos の長期鍵が作り直され、鍵の世代番号（`msDS-KeyVersionNumber`＝kvno）が 1つ増えます（[3.1.8節](#ch31-keys-and-kvno-3567446)、[3.1.9節](#ch31-keys-and-kvno-a6dfed4)）。

試験用アカウントを作成したドメインコントローラー（`dc01`）の PowerShell で、[4.8.2節](#ch31-screen-verify-26-35-section)の試験用サービス アカウント（例：`svc-web1`）のパスワードを乱数でリセットし、リセット前後の `msDS-KeyVersionNumber` と `PasswordLastSet` を比べます。変更しない `krbtgt` の値も比較対象として並べて表示し、確認後はコード末尾で試験用アカウントを削除します。[4.8.2節](#ch31-screen-verify-26-35-section)を実行していないなどでアカウントがないときは、コードの先頭の行で同じ名前のアカウントを作り直します。

```powershell
# 4.8.2節の試験用アカウントがない場合は、同じ名前で作り直す（パスワードは乱数で、表示しない）
if (-not (Get-ADUser -Filter "SamAccountName -eq 'svc-web1'" -Server dc01.ad.example.com)) {
    New-ADUser -Name 'svc-web1' -Path 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Enabled $true `
        -AccountPassword (ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA1!') -AsPlainText -Force) -Server dc01.ad.example.com
}

# ドメインコントローラー（dc01）で実行する。比較用の krbtgt と、リセット前の試験用アカウントの kvno を表示する
Get-ADUser krbtgt -Properties msDS-KeyVersionNumber, PasswordLastSet | Format-List Name, msDS-KeyVersionNumber, PasswordLastSet
Get-ADUser svc-web1 -Properties msDS-KeyVersionNumber, PasswordLastSet | Format-List Name, msDS-KeyVersionNumber, PasswordLastSet

# 試験用アカウントのパスワードを乱数でリセットし、kvno が 1 つ増えたことを確認する
Set-ADAccountPassword svc-web1 -Reset -NewPassword (ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA1!') -AsPlainText -Force)
Get-ADUser svc-web1 -Properties msDS-KeyVersionNumber, PasswordLastSet | Format-List Name, msDS-KeyVersionNumber, PasswordLastSet

# 確認後に試験用アカウントを削除する
Remove-ADUser -Identity 'svc-web1' -Confirm:$false -Server dc01.ad.example.com
```

<a id="ch31-screen-verify-26-41" name="ch31-screen-verify-26-41"></a>

![画面31-34 パスワードをリセットする前後の kvno](../images/captures/VERIFY-31-41.png)

**画面31-34**　パスワードをリセットする前後の kvno

| アカウント | リセット前の kvno | リセット後の kvno | `PasswordLastSet` |
| --- | --- | --- | --- |
| `krbtgt`（変更なし） | `2` | ― | 変わらず |
| 試験用サービス アカウント | `2` | `3` | `19:47:07` から `19:51:55` へ更新 |

[画面31-34](#ch31-screen-verify-26-41)では、パスワードをリセットした試験用サービス アカウントだけ kvno が `2` から `3` へ進み、`PasswordLastSet` も新しくなっています。KDC は最新の kvno の鍵でサービスチケットを保護するため、サービス側（keytab など）に古い世代の鍵が残ったままだと復号に失敗し、エラー 41（`KRB_AP_ERR_MODIFIED`）が起きます（[4.14.2節](#ch31-kerberos-diagnosis-9a48d15)）。サービスのパスワードを変更したときは、AD 上の kvno とサービス側が持つ鍵の世代がそろっているかを必ず確かめます。

<a id="ch31-observe-skew-and-maxpacketsize" name="ch31-observe-skew-and-maxpacketsize"></a>

### 4.13 KDC との通信（UDP と TCP）と MaxPacketSize の有無

Windows Vista 以降のクライアントは、既定では最初から TCP 88 を使って KDC と通信します（[3.3.3節](#ch31-names-transport-and-time-75d5da8)）。既定で TCP 88 が使われる様子をパケット採取で確かめ、レジストリ値 `MaxPacketSize` の未設定状態と TCP 88 の到達性を確認します。そのうえで、`MaxPacketSize` に値を設定すると UDP 88 が使われ、挙動が変わる様子を比べます。

> [!WARNING]
> `pktmon` によるパケット採取とレジストリ値 `MaxPacketSize` の設定を行います。確認後は `reg delete` で設定を削除して `pktmon` を停止してください。

<a id="ch31-observe-tgs-req-port88-pktmon" name="ch31-observe-tgs-req-port88-pktmon"></a>

#### 4.13.1 既定で TCP 88 が使われることをパケットで確かめる

Windows クライアントは既定で UDP 88 を試さず、最初から TCP 88 で KDC と通信します（[3.3.3節](#ch31-names-transport-and-time-75d5da8)、[3.3.4節](#ch31-names-transport-and-time-b27280f)）。クライアント端末の管理者権限の PowerShell でポート 88 を採取しながら `klist get` でサービスチケットを 1枚要求し、最初の通信が TCP ハンドシェイクから始まることを確かめます。確認コマンドの例は次のとおりです。採取の停止と後片付けは `finally` ブロックで行います。

```powershell
$etlFile = Join-Path $env:TEMP 'kerberos-port88.etl'
$txtFile = Join-Path $env:TEMP 'kerberos-port88.txt'
pktmon filter remove | Out-Null
pktmon filter add -p 88 | Out-Null
pktmon start --capture --pkt-size 128 --file-name $etlFile | Out-Null
try {
    klist get HOST/dc01.ad.example.com | Select-Object -First 6
} finally {
    pktmon stop | Out-Null
    pktmon filter remove | Out-Null
}
pktmon etl2txt $etlFile --out $txtFile | Out-Null
Select-String -Path $txtFile -Pattern '\.88(:| >)' |
    Where-Object { $_.Line -match 'Flags \[S' } |
    Select-Object -First 8 |
    ForEach-Object { $_.Line.Trim() }
Remove-Item $etlFile, $txtFile -Force -ErrorAction SilentlyContinue
```

<a id="ch31-screen-verify-26-26" name="ch31-screen-verify-26-26"></a>

![画面31-35 klist get 実行時のポート 88 パケット（pktmon）出力](../images/captures/VERIFY-31-26.png)

**画面31-35**　klist get 実行時のポート 88 パケット（pktmon）出力

[画面31-35](#ch31-screen-verify-26-26)では、上段でサービスチケットの取得が成功し、下段の `pktmon` 出力でクライアントから KDC のポート 88（`.88`）へ向けて TCP の SYN（`Flags [S]`）と SYN-ACK（`Flags [S.]`）が交わされています。同じ `seq` の SYN が複数行並ぶのは、`pktmon` が 1つのパケットをネットワーク スタックの複数のコンポーネントで記録するためであり、再送ではありません。UDP 88 で試してから切り替えるのではなく、最初から TCP 88 が選ばれていることが分かります。

<a id="ch31-observe-kerberos-maxpacketsize-tcp88" name="ch31-observe-kerberos-maxpacketsize-tcp88"></a>

#### 4.13.2 `MaxPacketSize` の既定状態と TCP 88 の到達性を確かめる

クライアント端末の PowerShell で、`Kerberos\Parameters` に `MaxPacketSize` が設定されているか、およびドメインコントローラーの TCP 88番ポートへ到達できるかを確認します。

| `MaxPacketSize` の設定状態 | KDC ポート 88 の通信方式 | 起きる動作 |
| --- | --- | --- |
| 未設定または `0`（既定） | 最初から TCP 88 のみを使用 | PAC が大きくても `KRB_ERR_RESPONSE_TOO_BIG` による UDP からの再試行が発生しない（ただし TCP 88 が閉じていると失敗） |
| `1` | 古い OS で TCP を強制する値（既定の `0` と同じく常に TCP） | 1バイト以下の要求はないため常に TCP 88 を使う |
| `2` 以上（例：`1465` や `2000`） | そのバイト数以下の要求は UDP 88 を先に試す | 応答が UDP に収まらないとエラー `52` が返る。実際の動きは[4.13.3節](#ch31-screen-verify-26-40-a-section)で確かめる |

```powershell
Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters' `
    -ErrorAction SilentlyContinue |
    Select-Object MaxPacketSize | Format-List

Test-NetConnection -ComputerName dc01.ad.example.com -Port 88 |
    Select-Object ComputerName, RemotePort, TcpTestSucceeded | Format-List
```

<a id="ch31-screen-verify-26-27" name="ch31-screen-verify-26-27"></a>

![画面31-36 MaxPacketSize の設定の有無と、DC の TCP 88 への到達性](../images/captures/VERIFY-31-27.png)

**画面31-36**　MaxPacketSize の設定の有無と、DC の TCP 88 への到達性

[画面31-36](#ch31-screen-verify-26-27)では、1つ目のコマンドが何も表示していないことから、`Kerberos\Parameters` に `MaxPacketSize` の値が設定されていない（OS 既定の `0`＝常に TCP 88 を使用する状態）ことが分かります。下の `Test-NetConnection` では、ドメインコントローラーの TCP 88番ポートへ到達できる（`TcpTestSucceeded : True`）ことが確認できます。ファイアウォールで UDP 88 だけを開けて TCP 88 を閉じていると、既定の Windows クライアントは AS / TGS 交換を行えないため、TCP 88 の疎通が欠かせません。

<a id="ch31-screen-verify-26-40-a-section" name="ch31-screen-verify-26-40-a-section"></a>

#### 4.13.3 `MaxPacketSize` を設定して UDP 88 が使われる様子を比べる

`MaxPacketSize` に `2` 以上の値（例：`1465` や `2000`）を設定すると、そのバイト数以下の要求を UDP 88 で送るようになります[[34]](#ch31-ref-34)（[3.3.3節](#ch31-names-transport-and-time-75d5da8)）。既定（`0`）、`1465`、`2000` の 3パターンで通信経路と結果がどう分かれるかを、[図31-48](#figure-31-kerberos-49)に示します。

<a id="figure-31-kerberos-49" name="figure-31-kerberos-49"></a>

![図31-48 MaxPacketSize の設定値と要求サイズで分かれる通信経路](../images/31-kerberos-49.png)

**図31-48**　MaxPacketSize の設定値と要求サイズで分かれる通信経路

[図31-48](#figure-31-kerberos-49)のとおり、通常の TGS 要求には PAC を含む TGT が入るため約 1.6 KB の大きさがあります。そのため、旧既定値と同じ `1465` を設定しても要求が上限を超えてしまい、結果的に TCP 88 で成功します。ところが上限を `2000` に広げると TGS 要求が上限内に収まって UDP 88 で送信され、KDC から応答が収まらないことを示すエラー `52`（`KRB_ERR_RESPONSE_TOO_BIG`）が返ります。

この動きは、試験用のクライアント端末で、管理者権限の PowerShell を使って確かめます。レジストリを書き換えるため、業務で使う端末では行わず、[4.13.2節](#ch31-observe-kerberos-maxpacketsize-tcp88)で `MaxPacketSize` が未設定だと確かめた端末で実行し、確認の直後に `reg delete` で値を削除します。Microsoft の手順では変更後に再起動するよう求めていますが、設定は次の要求から反映されます。`pktmon` には同じパケットの重複記録を防ぐ `--comp nics` を付け、`tshark` の `frame.protocols` 列でどのパケットが `tcp` か `udp` かをひと目で見分けられるようにします。1回目と 2回目で別のサーバー宛ての SPN（画面の例では `HOST/dc03...` と `HOST/dc02...`）を指定しているのは、キャッシュ済みの SPN だと KDC へ TGS 要求が送られないためです。

```powershell
# 1 回目：MaxPacketSize を 1465 にして TGS 要求を採取し、すぐ値を削除して戻す
reg add HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters /v MaxPacketSize /t REG_DWORD /d 1465 /f
pktmon filter remove | Out-Null; pktmon filter add -p 88 | Out-Null
pktmon start --capture --comp nics --pkt-size 0 --file-name $env:TEMP\mps.etl | Out-Null
klist get HOST/dc03.ad.example.com | Select-String 'retrieved|failed'
pktmon stop | Out-Null; pktmon filter remove | Out-Null
pktmon etl2pcap $env:TEMP\mps.etl -o $env:TEMP\mps.pcapng | Out-Null
& 'C:\Program Files\Wireshark\tshark.exe' -r $env:TEMP\mps.pcapng -Y kerberos -T fields -e frame.number -e frame.protocols -e _ws.col.Info
reg delete HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters /v MaxPacketSize /f
Remove-Item $env:TEMP\mps.etl, $env:TEMP\mps.pcapng
```

続けて値を `2000` に、要求する SPN をキャッシュにない別サーバー（例：`HOST/dc02.ad.example.com`）に変えて、同じ手順を実行します。

<a id="ch31-screen-verify-26-40-a" name="ch31-screen-verify-26-40-a"></a>

![画面31-37a MaxPacketSize を 1465 にしたときの通信](../images/captures/VERIFY-31-40-a.png)

**画面31-37a**　MaxPacketSize を 1465 にしたときの通信

<a id="ch31-screen-verify-26-40-b" name="ch31-screen-verify-26-40-b"></a>

![画面31-37b MaxPacketSize を 2000 にしたときの通信](../images/captures/VERIFY-31-40-b.png)

**画面31-37b**　MaxPacketSize を 2000 にしたときの通信

| `MaxPacketSize` | 要求の大きさ（約 1.6 KB）との関係 | 画面のプロトコル列 | 結果 |
| --- | --- | --- | --- |
| 未設定または `0`（既定） | ― | TCP 88（[画面31-35](#ch31-screen-verify-26-26)） | 成功 |
| `1465`（[画面31-37a](#ch31-screen-verify-26-40-a)） | 要求が上限より大きい | すべて `...:tcp:kerberos` | TGS 交換が成功する |
| `2000`（[画面31-37b](#ch31-screen-verify-26-40-b)） | 要求が上限に収まる | `...:udp:kerberos`（AS はエラー 52 の後に `...:tcp:kerberos` へ切り替え） | KDC がエラー 52 を返し、AS は TCP で成功するが TGS は UDP のまま再送して `0xc0000206` で失敗する |

[画面31-37a](#ch31-screen-verify-26-40-a)では、`1465` を設定しても TGS 要求が上限より大きいため、すべてのフレームが `eth:ethertype:ip:tcp:kerberos` となり、`klist get` が成功しています。一方、[画面31-37b](#ch31-screen-verify-26-40-b)で `2000` を設定すると、最初の TGS_REQ（フレーム 2）は UDP（`eth:ethertype:ip:udp:kerberos`）で送られて KDC からエラー 52（`KRB5KRB_ERR_RESPONSE_TOO_BIG`）を受けますが、UDP のまま再送され（フレーム 5）再びエラー 52 になります。続く AS_REQ も最初は UDP（フレーム 7）でエラー 52 を受けますが、こちらは TCP に切り替えて（フレーム 12〜21）AS_REP まで成功します。しかしその後の TGS_REQ（フレーム 27・30）は再び UDP で送られてエラー 52 になり、`klist get` は `0xc0000206`（`The size of the buffer is invalid for the specified operation.`）で失敗します。

このように `MaxPacketSize` を大きくして UDP を使わせると、サービスチケットの取得に失敗することがあります。既定値 `0`（常に TCP 88）のまま運用し、クライアントからドメインコントローラーまでの TCP 88 を確実に通しておくのが安定した構成です（4.13.2節）。

<a id="ch31-kerberos-diagnosis" name="ch31-kerberos-diagnosis"></a>

### 4.14 障害の切り分け：エラーコード・属性・イベントから失敗した段階を特定する

Kerberos の障害では、AS 交換・TGS 交換・AP 交換・PAC の検証・リソースのアクセス制御リスト（ACL）判定のどこで止まったかによって、エラーを返す主体とログが残る場所が変わります。たとえば、KDC がサービスプリンシパル名（SPN）を解決できない失敗（エラー 7）や事前認証の失敗（エラー 24）では、KDC との交換で止まるため、要求はサービスまで届きません。逆に、サービスの keytab やアカウント鍵の世代ずれ（エラー 41）では、KDC での発行は成功し、そのあとサービス側で失敗します。KDC のイベントだけでなく、クライアントの `klist` キャッシュとサービス側の記録を突き合わせることで、失敗した段階を切り分けられます（5つの停止地点の全体像は[図31-5](#figure-31-kerberos-13)に示します）。

> [!WARNING]
> 4.14.3節・4.14.4節では試験用アカウントの作成、監査設定の一時変更、`LogLevel` レジストリ設定を行います。確認後は監査設定・レジストリを元に戻して試験用アカウントを削除してください。

障害調査は、エラーで止まった段階を絞り、次に鍵と SPN・AD 属性を突き合わせ、最後に KDC とサービスの記録で確かめる順に進めます。

<a id="ch31-kerberos-diagnosis-831b553" name="ch31-kerberos-diagnosis-831b553"></a>

#### 4.14.1 エラーから止まった段階を読む

代表的なエラー（RFC 4120 §7.5.9[[50]](#ch31-ref-50)）と、それぞれで読み違えやすい点を次の表に示します。

| エラー／代表値 | 主な解釈 | 読み違えやすい点 |
|---|---|---|
| `KDC_ERR_C_PRINCIPAL_UNKNOWN`／6 | クライアント名を解決できない | パスワード誤りはエラー 24 で返る。6 はユーザー名そのものが見つからない |
| `KDC_ERR_S_PRINCIPAL_UNKNOWN`／7 | 対象サービス名を解決できない | DNS で名前を引けても起きる。SPN が登録されているかを確認する（[4.8.2節](#ch31-screen-verify-26-35-section)） |
| `KDC_ERR_PRINCIPAL_NOT_UNIQUE`／8 | 同じ SPN／UPN が複数のアカウントに重複登録されている | どのアカウントから消すべきかは所有者調査が必要（[4.8.5節](#ch31-observe-setspn-dup-check)） |
| `KDC_ERR_POLICY`／12 | KDC のポリシー（認証ポリシーやログオン制限など）で拒否された | どのポリシー・制限に当たったかは DC のイベントで確認 |
| `KDC_ERR_BADOPTION`／13 | 要求したオプション（委任不可・転送不可など）を KDC が許可しない | 委任設定だけでなく、利用者の Protected Users 所属や委任不可フラグも確認 |
| `KDC_ERR_ETYPE_NOTSUPP`／14（RFC 4120 と Wireshark は `KDC_ERR_ETYPE_NOSUPP`／`KRB5KDC_ERR_ETYPE_NOSUPP`） | 暗号の対応・許可・鍵が合わない | RC4 の削除のほか、アカウントに AES 鍵がないことでも起きる |
| `KDC_ERR_CLIENT_REVOKED`／18 | クライアント アカウントが無効化・ロックアウト・期限切れ | どれに該当するかは AD のアカウント状態を確認 |
| `KDC_ERR_KEY_EXPIRED`／23 | パスワード（長期鍵）の有効期限切れ | アカウントの無効化はエラー 18 で返る |
| `KDC_ERR_PREAUTH_FAILED`／24 | 事前認証を検証できない | パスワード・PIN・証明書のどの方式の事前認証で失敗したかを見分ける |
| `KDC_ERR_PREAUTH_REQUIRED`／25 | 追加の事前認証が必要 | 正常交渉の途中でも現れる |
| `KRB_AP_ERR_TKT_EXPIRED`／32 | 提示チケットの期限切れ | 確立済みのアプリケーションの接続は、切れずに続くことがある |
| `KRB_AP_ERR_REPEAT`／34 | 再送・再使用を検出 | 同じチケットの通常再利用とは別 |
| `KRB_AP_ERR_SKEW`／37 | 許容差を超える時刻 | ログの表示タイムゾーンとは別 |
| `KRB_AP_ERR_MODIFIED`／41 | 復号・完全性の検証失敗 | SPN の登録先や kvno の違いなど、鍵の不一致でも起きる（[4.14.2節](#ch31-kerberos-diagnosis-9a48d15)） |
| `KRB_ERR_RESPONSE_TOO_BIG`／52 | 応答がトランスポート条件を超える | UDP のサイズ上限で起きる通信の問題で、資格情報とは関係しない（[4.13.3節](#ch31-screen-verify-26-40-a-section)） |

存在しない SPN の要求（エラー 7）と存在しないユーザー名の要求（エラー 6）を実行し、`tshark` で `error_code` 列と展開内容を比較する確認コマンドの例は次のとおりです（`pktmon` の実行には管理者権限が必要です）。

```powershell
pktmon filter remove
pktmon filter add -p 88
pktmon start --capture --pkt-size 0 --file-name err67.etl

klist get cifs/nosuchhost.ad.example.com
net use \\dc01.ad.example.com\IPC$ /user:AD\no.such.user 'NotAValidPassword!'

pktmon stop
pktmon filter remove
pktmon etl2pcap err67.etl --out err67.pcapng
tshark -r err67.pcapng -Y kerberos -T fields -e frame.number -e frame.time_relative -e _ws.col.Protocol -e _ws.col.Info -e kerberos.error_code
# フレーム番号は上の出力で確認した KRB-ERROR と直前の AS-REQ に合わせて指定し、主な行を抜き出す
tshark -r err67.pcapng -Y "frame.number == 16 || frame.number == 23 || frame.number == 24" -V -O kerberos | Select-String 'Frame |error-code|SNameString|CNameString|msg-type'
Remove-Item .\err67.etl, .\err67.pcapng -Force -ErrorAction SilentlyContinue
```

<a id="ch31-screen-verify-26-13-a" name="ch31-screen-verify-26-13-a"></a>

![画面31-38a Kerberos の通信の一覧（error_code 列つき）](../images/captures/VERIFY-31-13-a.png)

**画面31-38a**　Kerberos の通信の一覧（error_code 列つき）

<a id="ch31-screen-verify-26-13-b" name="ch31-screen-verify-26-13-b"></a>

![画面31-38b エラー 7 と 6 の展開](../images/captures/VERIFY-31-13-b.png)

**画面31-38b**　エラー 7 と 6 の展開

<a id="ch31-screen-verify-26-13-c" name="ch31-screen-verify-26-13-c"></a>

![画面31-38c klist と net use の失敗の表示](../images/captures/VERIFY-31-13-c.png)

**画面31-38c**　klist と net use の失敗の表示

存在しない SPN のチケット要求と、存在しないユーザー名での `net use` を順に試した通信を `error_code` 列つきで表示すると、[画面31-38a](#ch31-screen-verify-26-13-a)のようになります。フレーム 16 に `KRB5KDC_ERR_S_PRINCIPAL_UNKNOWN`（7）、フレーム 24 に `KRB5KDC_ERR_C_PRINCIPAL_UNKNOWN`（6）が出ます。

[画面31-38b](#ch31-screen-verify-26-13-b)はその展開です。フレーム 16 は TGS_REQ の存在しない `cifs/nosuchhost...` に対する `eRR-S-PRINCIPAL-UNKNOWN (7)`、フレーム 23 は `cname` が `no.such.user` の AS_REQ、フレーム 24 はそれに対する `eRR-C-PRINCIPAL-UNKNOWN (6)` です。[画面31-38c](#ch31-screen-verify-26-13-c)はコマンド側の表示で、`klist` が `0xc000018b`、`net use` がシステム エラー 1326（ユーザー名またはパスワードが正しくない）でそれぞれ失敗しています。

ここから、`7` は TGS で宛先の SPN を解決できない段階、`6` は AS でクライアント名を解決できない段階であり、番号から止まった段階が分かります。なお、Negotiate を使うアプリケーションでは、エラー `7` の後に NTLM へ切り替わって認証が続くため、エラー `7` が利用者から見えないことがあります[[35]](#ch31-ref-35)。

存在しないユーザーでは事前認証の要求（25）に進まず最初の AS_REQ に `6` が返り、存在するアカウントで事前認証に失敗すると `24` になります。`25` は最初の AS_REQ に事前認証がないときの正常な応答です。

`klist` の `0xc000018b` は Windows の NTSTATUS で、KDC が返した Kerberos のエラー番号（`7`）とは別の体系です。表の値は Kerberos のエラー番号で、NTSTATUS、Win32 エラー、LDAP の result code、HTTP の status の番号とは意味が異なります。たとえば、Kerberos のイベントが十六進数で `0xE` を示していれば Kerberos の `14` に当たりますが、ほかの番号体系を使うログの `0xE` は別の意味です。Wireshark の Info 列では `KRB5KDC_ERR_…` のように `KRB5` が付き、展開表示では `eRR-…` の名前になります。

<a id="ch31-kerberos-diagnosis-9a48d15" name="ch31-kerberos-diagnosis-9a48d15"></a>

#### 4.14.2 復号の失敗（エラー 41）の切り分け

`KRB_AP_ERR_MODIFIED`（41）は、サービスが受け取ったチケットを適切な鍵で復号・検証できないときに起きます。通信途中の改ざんだけでなく、SPN が別のアカウントに登録されている、サービスが想定と違うアカウントで動いている、DNS が別のホストを指している、keytab の世代が古い、といった鍵の不一致でも起こります。

確認は次の順に進めます。

1. 実際に受信認証を行うサービスプリンシパル（IIS のカーネル モード認証やアプリケーション プールを含む）を特定する
2. `setspn -Q`／`setspn -F -Q` で SPN の所有者を突き合わせる（[4.8.3節](#ch31-observe-spn-list-query)）
3. AD の `msDS-KeyVersionNumber`（kvno）とサービス側 keytab の世代・暗号化の種類を照合する（[4.12.1節](#ch31-screen-verify-26-41-section)、次節）

原因を確かめる前にパスワードのリセットを繰り返すと鍵の世代がさらにずれます。また、keytab の確認では秘密そのものを資料やログへ出さず、principal・enctype・kvno などのメタデータだけを扱います。

<a id="ch31-kerberos-diagnosis-df581bf" name="ch31-kerberos-diagnosis-df581bf"></a>

#### 4.14.3 キャッシュ・トークン・AD 属性の確認

障害を切り分けるときは、クライアント側のチケット キャッシュ（`klist`）とトークン（`whoami`）に加え、ドメインコントローラー側で対象サービス アカウントの SPN・暗号化の種類の属性・鍵の世代（`msDS-KeyVersionNumber`）を読み取って照合します（[3.1.8節](#ch31-keys-and-kvno-3567446)、[2.13.4節](#ch31-encryption-selection-3731c84)）。以下は、暗号化の種類を明示したアカウント（例：`svc-app1`）と未設定のアカウント（例：`svc-legacy`）を試験用に作って並べて読み取り、確認後に削除する例です。実際の障害調査では、作成と削除の行を除き、対象のサービス アカウント名に置き換えて読み取りだけを行います。

```powershell
# クライアント側でチケット キャッシュとトークンを確認する
klist
whoami /user
whoami /groups

# ドメインコントローラーで、暗号化の種類を明示したアカウントと未設定のアカウントを試験用に作り、SPN を 1 件ずつ登録する（パスワードは乱数で、表示しない）
@{ Name = 'svc-app1'; Spn = 'HTTP/app1.ad.example.com' }, @{ Name = 'svc-legacy'; Spn = 'HTTP/legacy.ad.example.com' } | ForEach-Object {
    New-ADUser -Name $_.Name -Path 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Enabled $true -ServicePrincipalNames $_.Spn `
        -AccountPassword (ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA1!') -AsPlainText -Force) -Server dc01.ad.example.com
}
Set-ADUser -Identity 'svc-app1' -KerberosEncryptionType AES128, AES256 -Server dc01.ad.example.com
'svc-app1', 'svc-legacy' | ForEach-Object {
    Get-ADUser -Identity $_ -Server dc01.ad.example.com `
        -Properties ServicePrincipalNames, msDS-SupportedEncryptionTypes, msDS-KeyVersionNumber |
        Select-Object Name, ServicePrincipalNames, msDS-SupportedEncryptionTypes, msDS-KeyVersionNumber
}

# 確認後に試験用のアカウントを削除する
'svc-app1', 'svc-legacy' | ForEach-Object { Remove-ADUser -Identity $_ -Confirm:$false -Server dc01.ad.example.com }
```

<a id="ch31-screen-verify-26-14" name="ch31-screen-verify-26-14"></a>

![画面31-39 Get-ADUser で SPN・暗号属性・kvno を読み取る](../images/captures/VERIFY-31-14.png)

**画面31-39**　Get-ADUser で SPN・暗号属性・kvno を読み取る

[画面31-39](#ch31-screen-verify-26-14)では、暗号化の種類を明示したサービス アカウント（`svc-app1`）の `msDS-SupportedEncryptionTypes` が `24`（AES128 の `0x8` と AES256 の `0x10` の合計）、未設定のアカウント（`svc-legacy`）は空欄として並んでいます。未設定のアカウントは KDC の既定に従い、2026年4月以降の更新では `0x18` とみなされます（[2.13.3節](#ch31-encryption-selection-90262f2)、2.13.4節）。`msDS-KeyVersionNumber` はどちらも `2` であり、パスワードをリセットすると `3` に上がります（[4.12.1節](#ch31-screen-verify-26-41-section)）。

SPN はユーザー アカウントのほか、コンピューターや gMSA にも登録されます。`Get-ADUser` で見つからない SPN も、ほかの種類のオブジェクトに登録されていることがあるため、`Get-ADComputer` や `Get-ADServiceAccount` など、オブジェクトの種類に合ったコマンドでも読み取ります。

<a id="ch31-kerberos-diagnosis-033629d" name="ch31-kerberos-diagnosis-033629d"></a>

#### 4.14.4 KDC のイベントとクライアント側の詳細ログ（LogLevel）を確認する

チケット発行の記録はドメインコントローラーの Security ログに、受け入れの記録は接続先サーバーの Security ログに残ります（[2.1.5節](#ch31-observe-kdc-audit-and-krbtgt)）。KDC が受けた要求の詳細は、ドメインコントローラーのイベント ビューアー（`eventvwr.msc`）で `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、`Filter Current Log`（現在のログをフィルター）からイベント ID `4768, 4769, 4771` で絞り込んで確認します（4768・4771 は[[57]](#ch31-ref-57)、4769 は[[15]](#ch31-ref-15)[[62]](#ch31-ref-62)）。

KB5073381 の RC4 既定変更に関する監査・エラー（[3.4.3節](#ch31-encryption-selection-0414b7a)）は、`Windows Logs` → `System`（Windows ログ → システム）でイベント ID `201`〜`209` を取得し、プロバイダー名（`ProviderName`）が KDC 由来（`Kerberos-Key-Distribution-Center` や `Kdcsvc`）のものだけを切り分けて確認します[[3]](#ch31-ref-3)。

ドメインコントローラーの証明書警告（イベント `32`・`29`）や NTAuth 検証イベント（`45`・`21`[[55]](#ch31-ref-55)）も System ログの同じソースに記録されます（[3.7.6節](#ch31-screen-verify-26-37-a-section)）。

Kerberos のクライアント側・サーバー側の詳細なエラーは、通常は System ログに記録されません。調査中だけ対象コンピューターの `HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters` に `LogLevel`（`REG_DWORD`）を `1` で設定すると、System ログ（ソース `Kerberos`）にエラーの詳細が記録されます[[35]](#ch31-ref-35)。調査を終えたら `LogLevel` を `0` に戻すか削除してください。

PowerShell で DC の監査ログと `201`〜`209` を一括確認するコマンドの例は次のとおりです[[16]](#ch31-ref-16)。

```powershell
Get-WinEvent -FilterHashtable @{
    LogName   = 'Security'
    Id        = 4768, 4769, 4771
    StartTime = (Get-Date).AddHours(-4)
} -MaxEvents 200 |
    Select-Object TimeCreated, Id, Message

# System ログの 201〜209 は、他プロバイダーの同番号と混ざらないよう ProviderName を確認する
$ev200 = Get-WinEvent -FilterHashtable @{
    LogName   = 'System'
    Id        = 201, 202, 203, 204, 205, 206, 207, 208, 209
    StartTime = (Get-Date).AddDays(-7)
} -MaxEvents 200 -ErrorAction SilentlyContinue
$ev200 | Group-Object ProviderName | Format-Table Count, Name -AutoSize
$ev200 | Where-Object { $_.ProviderName -match 'Kerberos-Key-Distribution-Center|Kdcsvc' } |
    Select-Object TimeCreated, Id, ProviderName, Message

auditpol /get /subcategory:'Kerberos Authentication Service','Kerberos Service Ticket Operations'
```

<a id="ch31-screen-verify-26-15-a" name="ch31-screen-verify-26-15-a"></a>

![画面31-40a イベント ビューアーで見た Security ログのイベント 4769](../images/captures/VERIFY-31-15-a.png)

**画面31-40a**　イベント ビューアーで見た Security ログのイベント 4769

<a id="ch31-screen-verify-26-15-b" name="ch31-screen-verify-26-15-b"></a>

![画面31-40b 201〜209 の検索と監査の設定](../images/captures/VERIFY-31-15-b.png)

**画面31-40b**　201〜209 の検索と監査の設定

<a id="ch31-screen-verify-26-15-c" name="ch31-screen-verify-26-15-c"></a>

![画面31-40c イベント ビューアーで見た事前認証失敗のイベント 4771（Failure Code 0x18）](../images/captures/VERIFY-31-15-c.png)

**画面31-40c**　イベント ビューアーで見た事前認証失敗のイベント 4771（Failure Code 0x18）

| イベント ID | ログ名 / ソース | タスク・レベル | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `4768` | `Security` / `Microsoft-Windows-Security-Auditing` | `Kerberos Authentication Service` / `Information` | `A Kerberos authentication ticket (TGT) was requested.`、`Account Name`、`Supplied Realm Name`、`Result Code` | AS 交換での TGT 要求の成否と使用の暗号化の種類[[57]](#ch31-ref-57) |
| `4769` | `Security` / `Microsoft-Windows-Security-Auditing` | `Kerberos Service Ticket Operations` / `Information` | `A Kerberos service ticket was requested.`、`Account Name`、`Service Name`、`MSDS-SupportedEncryptionTypes`、`Available Keys`、`Ticket Encryption Type` | TGS 交換でどのサービスへどの暗号化の種類でチケットが発行されたか（[画面31-40a](#ch31-screen-verify-26-15-a)）[[15]](#ch31-ref-15)[[62]](#ch31-ref-62) |
| `4771` | `Security` / `Microsoft-Windows-Security-Auditing` | `Kerberos Authentication Service` / `Information`（キーワードは `Audit Failure`） | `Kerberos pre-authentication failed.`、`Account Name`、`Failure Code: 0x18`（エラー 24）、`Pre-Authentication Type: 2` | 事前認証の失敗（失敗監査を有効にした場合のみ記録、[画面31-40c](#ch31-screen-verify-26-15-c)）[[57]](#ch31-ref-57) |
| `19`・`29`・`32`・`45`・`21` | `System` / `Kerberos-Key-Distribution-Center` | KDC 証明書・NTAuth 検証の警告・エラー | KDC 証明書が使えない（`19`、`29`）、KDC の EKU がない（`32`）、明示マッピング証明書の発行元 CA が NTAuth にない（`45` 監査・`21` 拒否[[55]](#ch31-ref-55)） | スマートカードや鍵信頼のサインインが失敗する原因が DC の証明書や NTAuth にあるかの確認（[3.7.6節](#ch31-screen-verify-26-37-a-section)） |
| `201`・`202`・`206`・`207` | `System` / KDC（KB 表記は `Kdcsvc`） | 監査の段階の警告 | `201`・`202` は、サービスにも DC にも暗号の設定がないときの要求。`206`・`207` は、サービスか DC の設定が AES-SHA1 だけのときの要求。DC に `DefaultDomainSupportedEncTypes` を設定していると `201`・`202` は記録されない | KB5073381 の監査段階で影響対象を検出するイベント[[3]](#ch31-ref-3) |
| `203`・`204`・`208`・`209` | `System` / KDC（KB 表記は `Kdcsvc`） | 強制の段階のエラー（拒否） | 同じ条件の要求を KDC が拒否。2026年7月以降の更新を適用した DC で記録されるのはこちら | KB5073381 の強制段階で実際に拒否された要求の検出[[3]](#ch31-ref-3) |
| `205` | `System` / KDC（KB 表記は `Kdcsvc`） | KDC 起動ごとの警告 | 明示した `DefaultDomainSupportedEncTypes` が AES-SHA1 以外を含む | DC の既定設定が弱い暗号を含んでいることの警告[[3]](#ch31-ref-3) |

イベント ビューアーで `4769` を 1件開いた[画面31-40a](#ch31-screen-verify-26-15-a)では、`Account Information` に要求者が、`Service Information` にサービス名と `MSDS-SupportedEncryptionTypes`・`Available Keys` が並び、だれがどのサービスのチケットを要求したかが分かります。発行されたチケットとセッション鍵の暗号化の種類（`Ticket Encryption Type` と `Session Encryption Type`）は同じダイアログの後半にあり、[画面31-32c](#ch31-screen-verify-26-02-b2)と[画面31-32e](#ch31-screen-verify-26-02-c2)で比較できます（[4.11.1節](#ch31-screen-verify-26-02-a-section)）。

DC で管理者として開いた PowerShell で実行した[画面31-40b](#ch31-screen-verify-26-15-b)では、System ログの `201`〜`209` が `ProviderName` を問わず 0件で、`auditpol /get` は `Kerberos Authentication Service` と `Kerberos Service Ticket Operations` のどちらも `Success` だけで、失敗の監査は有効になっていません。System ログに `201`〜`209` がないのは、KB5073381 の条件（3.4.3節）に当たる要求がなかったことを示すだけです。DC に `DefaultDomainSupportedEncTypes` を設定していると `201`〜`204` は記録されないので、その設定の有無も合わせて確かめます。

`Kerberos Authentication Service` の失敗の監査を一時的に有効にして試験アカウント（画面の例では `auth-test`）で誤ったパスワードを試すと、イベント `4771` が記録されます（[画面31-40c](#ch31-screen-verify-26-15-c)）。`Keywords` は `Audit Failure`、`Failure Code` は `0x18`、`Pre-Authentication Type` は `2`（暗号化タイムスタンプ）、`Certificate Information` は空になっています。`0x18` は[4.14.1節](#ch31-kerberos-diagnosis-831b553)の表の `KDC_ERR_PREAUTH_FAILED`（24）に当たります。確認コマンドの例は次のとおりです。実行前の監査設定を一時ファイルに保存しておき、確認後はその内容に戻してから、試験アカウントを削除します。監査をグループポリシーで配っている DC では、次のポリシーの適用で `auditpol` の変更が上書きされることがあります。

```powershell
# ドメインコントローラーで、今の監査設定を一時ファイルに保存してから、失敗の監査を一時的に有効にする
$auditBackup = Join-Path $env:TEMP 'auditpol-before.csv'
auditpol /backup /file:$auditBackup
auditpol /set /subcategory:'Kerberos Authentication Service' /failure:enable

# 試験アカウントを作る（パスワードは乱数で、表示しない）
New-ADUser -Name 'auth-test' -Path 'OU=Kerberos,OU=Tests,DC=ad,DC=example,DC=com' -Enabled $true `
    -AccountPassword (ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'aA1!') -AsPlainText -Force) -Server dc01.ad.example.com

# 同じドメインコントローラーで、試験アカウントに誤ったパスワード（乱数）を付けて接続し、事前認証を失敗させる（接続は失敗する）
net use \\dc01.ad.example.com\IPC$ /user:AD\auth-test ([guid]::NewGuid().ToString('N'))

# 試験アカウントのイベント 4771 を確認する
Get-WinEvent -LogName Security -FilterXPath "*[System[EventID=4771] and EventData[Data[@Name='TargetUserName']='auth-test']]" -MaxEvents 3 |
    Format-List TimeCreated, Message

# 確認後に、保存しておいた監査設定へ戻し、一時ファイルと試験アカウントを削除する
auditpol /restore /file:$auditBackup
Remove-Item $auditBackup -Force
Remove-ADUser -Identity 'auth-test' -Confirm:$false -Server dc01.ad.example.com
```

完全なドメイン名（`\\dc01.ad.example.com\IPC$`）でエラー 1219（同じサーバーへの別資格情報による既存の接続）になるときは、短い名前（`\\dc01\IPC$`）で試してください。

`4768`・`4769`・`4771` は、該当する監査を有効にしたときだけ記録されます。そのため、イベントがないときは、要求がなかった場合と、監査が有効でなかった場合の両方を考えます。要求は複数の DC に分散するため、対象の DC をすべて確認します。また、イベントの `Available Keys` は AD が把握している利用可能な鍵の一覧であり、非 Windows のサービスに keytab が正しく配置された証拠ではない点に注意します（各欄の役割は[2.13.1節](#ch31-encryption-selection-2ca1bbf)、監査ポリシーの設計は[第67章 2.2節](67-security-audit-logs.md#ch67-auth-events)、各イベント項目の辞書は[第67章 3.1節](67-security-audit-logs.md#ch67-event-dictionary)）。

AD のログオン時刻の属性（複製されない `lastLogon` と、既定で 9〜14日間隔で更新される `lastLogonTimestamp`）は認証のたびの即時記録ではないため、非稼働アカウントの洗い出しには属性、個々の認証試行の追跡には監査イベントを使います（[第3章 3.4.4節](03-data-store.md#ch03-quotas-and-operational-attributes-893016c)）。アカウントが使われたかを調べるときは、属性と監査を使い分け、監査イベントを読む位置は 4つの観測地点（[2.14節](#ch31-observations)）で確かめ、記録が「対応している」ことなのか「実際に使った」ことなのかを区別します（[3.8.4節](#ch31-version-differences-capability-vs-usage)）。

<a id="ch31-summary" name="ch31-summary"></a>

## まとめ

Kerberos 認証は、KDC・クライアント・サービスの役割分担、チケットと短期鍵、PAC、有効期間・名前・時刻・暗号化の種類の整合で成り立っています。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 三者の役割と鍵をどう分離しているか | KDC が AD の長期鍵を使ってチケットを発行し、TGT は `krbtgt`、サービスチケットは対象アカウント、紹介 TGT は信頼鍵で保護します。パスワード変更ごとに鍵世代（kvno）が進みます | [2.1 KDC、クライアント、サービスと鍵](#ch31-kerberos-roles)、[3.1 鍵の種類・世代（kvno）と krbtgt の管理](#ch31-keys-and-kvno) |
| アプリケーション統合と認証方式の選択はどう行われるか | Windows は RFC 4120 に KDC 統合・PAC・SPN などを加え、SSPI／Negotiate が Kerberos を優先して使えない条件だけ NTLM へ切り替えます。チケットは LSA がログオン セッション（LogonId）ごとに分けて保持します | [2.2 Windows の認証基盤での Kerberos](#ch31-windows-authentication-stack)、[3.3 KDC のメッセージ、SSPI コンテキストと通信](#ch31-messages-and-transport) |
| チケットの発行と提示はどう進み、有効期間はどう管理されるか | AS 交換で TGT を得て、TGS 交換でサービスチケットを取得し、AP 交換でセッション鍵により暗号化した認証子とともに提示します。チケットは有効期間（`endtime`）と更新期限（`renew_till`）の範囲で使われます | [2.3 AS 交換と事前認証](#ch31-as-exchange)、[2.4 TGS 交換とサービスチケットのキャッシュ](#ch31-tgs-exchange)、[2.5 AP 交換と相互認証、通信の保護](#ch31-ap-exchange)、[2.6 チケットの有効期間と失効](#ch31-ticket-lifetime-basics) |
| 認可情報の運搬とドメイン・フォレスト越えはどう成り立つか | 更新を適用した KDC が、利用者の SID とグループに 4つの署名を付けた PAC をチケットへ格納し、サービスが検証してトークンを作ります。別ドメインのリソースへは信頼鍵で保護された紹介 TGT をたどります | [2.7 Active Directory の拡張：PAC と認可](#ch31-pac-and-authorization)、[2.8 ドメイン・フォレストをまたぐ紹介と信頼](#ch31-realm-referrals)、[3.5 PAC 署名・検証の強制と信頼境界のフィルタリング](#ch31-pac-enforcement-and-filtering) |
| 宛先・探索・時刻・委任・暗号化の種類の条件が欠けるとどうなるか | SPN の未登録・重複、KDC 探索の失敗、時計の許容差（既定 5分）超過、委任の不許可、暗号化の種類の不一致（2026年4月の KB5073381 以降は属性未設定の既定が `0x18`）や UDP サイズ超過（エラー 52）で発行や検証が拒否されます | [2.9 サービス名（SPN）と名前の解決](#ch31-names-transport-and-time)、[2.10 KDC の探索と RODC](#ch31-kdc-discovery-and-rodc)、[2.11 時刻の同期と許容差](#ch31-time-and-clock-skew)、[2.12 委任の 3つの方式](#ch31-delegation-basics)、[2.13 暗号化の種類の選択と 2026年の RC4 の既定](#ch31-encryption-basics)、[3.4 暗号化の種類の番号と KB5073381 の段階](#ch31-encryption-selection) |
| PKINIT や障害切り分けはどう扱うか | PKINIT は AS 交換の事前認証方式を変えるだけで、その後の TGT とサービスチケットの流れは同じです。障害時はエラーコードと 4つの観測地点の記録から止まった段階を特定します | [2.14 状態の確認に使う値とコマンド](#ch31-observations)、[3.7 拡張認証仕様（PKINIT・FAST・クレーム・User-to-user）](#ch31-pkinit-fast-and-claims)、[4.14 障害の切り分け：エラーコード・属性・イベントから失敗した段階を特定する](#ch31-kerberos-diagnosis) |

<a id="ch31-related" name="ch31-related"></a>

関係する章は次のとおりです。

- SRV レコードと DC Locator による KDC の探索：[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)
- Kerberos の時刻許容差を支えるドメイン時刻同期の階層：[第7章 2.4節](07-windows-time.md#ch07-domain-hierarchy)
- SPN の形式、HOST 代用、登録権限、重複検査と管理：[第20章 2.3節](20-service-publication-spn.md#ch20-spn-and-tickets)
- ドメイン間の信頼関係、紹介経路、SID フィルタリング：[第29章 2.6節](29-trusts.md#ch29-kerberos-referrals)
- Kerberos の鍵がパスワードから作られ、AD に保存される仕組み：[第30章 2.2節](30-passwords-secrets.md#ch30-ad-storage)
- NTLM 認証の仕組みと削減計画（Kerberos が使えない条件で Negotiate が切り替える NTLM）：[第32章 2.5節](32-ntlm-authentication.md#ch32-weaknesses)
- 対話型ログオン・キャッシュ ログオンと TGT 取得の違い：[第33章 2.6節](33-interactive-logon.md#ch33-cached-logon-and-sso)
- グループ展開と Kerberos トークン上限（`MaxTokenSize`）：[第34章 2.6節](34-security-principals.md#ch34-membership-expansion)
- gMSA・dMSA の自動鍵更新と RODC 条件：[第35章 2.3節](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)
- サービスが PAC から生成するアクセストークンと ACL 評価：[第37章 2.4節](37-access-tokens.md#ch37-logon-token)
- PKINIT の強い証明書マッピングと強制スケジュール：[第58章 3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline)
- Golden／Silver Ticket、Kerberoasting、AS-REP Roasting、委任悪用と防御：[第62章 3.2節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection)
- 認証方式ごとの DC 負荷比較とログ・監査のコスト：[第69章 2.4節](69-performance-resource-consumption.md#ch69-authentication-load)
- 症状から名前解決、認証、複製などを切り分ける順序：[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)
- イベント 4624・4768・4769・4771 の監査設計と項目辞書：[第67章 2.2節](67-security-audit-logs.md#ch67-auth-events)
- [Microsoft Entra ID](../GLOSSARY.md#term-entra-id) との Cloud Kerberos Trust：[第73章 2.6節](73-hybrid-identity-entra-connect.md#ch73-cloud-kerberos-trust)

<a id="ch31-references" name="ch31-references"></a>

## 参考資料

- [1] <a id="ch31-ref-1" name="ch31-ref-1"></a>How the Kerberos Version 5 Authentication Protocol Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc772815(v=ws.10)
- [2] <a id="ch31-ref-2" name="ch31-ref-2"></a>Kerberos authentication overview in Windows Server。https://learn.microsoft.com/windows-server/security/kerberos/kerberos-authentication-overview
- [3] <a id="ch31-ref-3" name="ch31-ref-3"></a>KB5073381、サービスアカウントチケットの RC4既定強化。https://support.microsoft.com/help/5073381
- [4] <a id="ch31-ref-4" name="ch31-ref-4"></a>MS-KILE: Supported Encryption Types Bit Flags。https://learn.microsoft.com/openspecs/windows_protocols/ms-kile/6cfc7b50-11ed-4b4d-846d-6f08f0812919
- [5] <a id="ch31-ref-5" name="ch31-ref-5"></a>MS-KILE: Kerberos Protocol Extensions。https://learn.microsoft.com/openspecs/windows_protocols/ms-kile/2a32282e-dd48-4ad9-a542-609804b02cc9
- [6] <a id="ch31-ref-6" name="ch31-ref-6"></a>MS-PAC: Privilege Attribute Certificate Data Structure。https://learn.microsoft.com/openspecs/windows_protocols/ms-pac/166d8064-c863-41e1-9c23-edaaa5f36962
- [7] <a id="ch31-ref-7" name="ch31-ref-7"></a>KB5020805: PAC 署名の変更と2023年の強制。https://support.microsoft.com/en-us/servicing/os/windows-server/2022/10/kb5020805-how-to-manage-kerberos-protocol-changes-related-to-cve-2022-37967
- [8] <a id="ch31-ref-8" name="ch31-ref-8"></a>KB5037754: PAC Validation とクロスドメインフィルタリング。https://support.microsoft.com/en-us/servicing/os/windows/2024/04/how-to-manage-pac-validation-changes-related-to-cve-2024-26248-and-cve-2024-29056
- [9] <a id="ch31-ref-9" name="ch31-ref-9"></a>Credential Guard overview。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/
- [10] <a id="ch31-ref-10" name="ch31-ref-10"></a>MS-SFU: Protocol Overview。https://learn.microsoft.com/openspecs/windows_protocols/ms-sfu/1fb9caca-449f-4183-8f7a-1a5fc7e7290a
- [11] <a id="ch31-ref-11" name="ch31-ref-11"></a>Kerberos Constrained Delegation Overview。https://learn.microsoft.com/windows-server/security/kerberos/kerberos-constrained-delegation-overview
- [12] <a id="ch31-ref-12" name="ch31-ref-12"></a>What's new in Windows Server 2025。https://learn.microsoft.com/windows-server/get-started/whats-new-windows-server-2025
- [13] <a id="ch31-ref-13" name="ch31-ref-13"></a>Features removed or no longer developed in Windows Server。https://learn.microsoft.com/windows-server/get-started/removed-deprecated-features-windows-server
- [14] <a id="ch31-ref-14" name="ch31-ref-14"></a>LDAP channel binding overview。https://learn.microsoft.com/windows-server/identity/ad-ds/ldap-channel-binding
- [15] <a id="ch31-ref-15" name="ch31-ref-15"></a>Detect and remediate RC4 usage in Kerberos。https://learn.microsoft.com/windows-server/security/kerberos/detect-remediate-rc4-kerberos
- [16] <a id="ch31-ref-16" name="ch31-ref-16"></a>Get-WinEvent。https://learn.microsoft.com/powershell/module/microsoft.powershell.diagnostics/get-winevent
- [17] <a id="ch31-ref-17" name="ch31-ref-17"></a>Credentials processes in Windows authentication。https://learn.microsoft.com/windows-server/security/windows-authentication/credentials-processes-in-windows-authentication
- [18] <a id="ch31-ref-18" name="ch31-ref-18"></a>Access tokens。https://learn.microsoft.com/windows/win32/secauthz/access-tokens
- [19] <a id="ch31-ref-19" name="ch31-ref-19"></a>MS-KILE §3.4.5.3 Processing Authorization Data。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-kile/4ad7ed1f-0bfa-4b5f-bda3-fedbc549a6c0
- [20] <a id="ch31-ref-20" name="ch31-ref-20"></a>MS-APDS Appendix A 注2、PAC Validation の製品別発動条件。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-apds/0926c518-19a2-4981-a1ac-67694f078930
- [21] <a id="ch31-ref-21" name="ch31-ref-21"></a>MS-PKCA §3.1.5.2.1.4 Key Trust。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/43cc84aa-4575-4452-bfd5-9758994b8f6f
- [22] <a id="ch31-ref-22" name="ch31-ref-22"></a>MS-PKCA Appendix A 注8／20／23、DH・Public Key Encryption・公開鍵検索の製品差。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/eb360f66-86ed-4231-beb9-a66814003513
- [23] <a id="ch31-ref-23" name="ch31-ref-23"></a>Windows Hello for Business authentication。https://learn.microsoft.com/windows/security/identity-protection/hello-for-business/how-it-works-authentication
- [24] <a id="ch31-ref-24" name="ch31-ref-24"></a>LsaGetLogonSessionData function。https://learn.microsoft.com/windows/win32/api/ntsecapi/nf-ntsecapi-lsagetlogonsessiondata
- [25] <a id="ch31-ref-25" name="ch31-ref-25"></a>How User Account Control works。https://learn.microsoft.com/windows/security/application-security/application-control/user-account-control/how-it-works
- [26] <a id="ch31-ref-26" name="ch31-ref-26"></a>Kerberos clients allow IPv4 and IPv6 address hostnames in Service Principal Names (SPNs)。https://learn.microsoft.com/windows-server/security/kerberos/configuring-kerberos-over-ip
- [27] <a id="ch31-ref-27" name="ch31-ref-27"></a>Account Database。https://learn.microsoft.com/windows/win32/secauthn/account-database
- [28] <a id="ch31-ref-28" name="ch31-ref-28"></a>Passwords technical overview。https://learn.microsoft.com/windows-server/security/kerberos/passwords-technical-overview
- [29] <a id="ch31-ref-29" name="ch31-ref-29"></a>Active Directory accounts。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-default-user-accounts
- [30] <a id="ch31-ref-30" name="ch31-ref-30"></a>Install a Windows Server 2012 Active Directory Read-Only Domain Controller (RODC) (Level 200)。https://learn.microsoft.com/windows-server/identity/ad-ds/deploy/rodc/install-a-windows-server-2012-active-directory-read-only-domain-controller--rodc---level-200-
- [31] <a id="ch31-ref-31" name="ch31-ref-31"></a>Max-Ticket-Age attribute。https://learn.microsoft.com/windows/win32/adschema/a-maxticketage
- [32] <a id="ch31-ref-32" name="ch31-ref-32"></a>Max-Renew-Age attribute。https://learn.microsoft.com/windows/win32/adschema/a-maxrenewage
- [33] <a id="ch31-ref-33" name="ch31-ref-33"></a>Protected Users security group。https://learn.microsoft.com/windows-server/security/credentials-protection-and-management/protected-users-security-group
- [34] <a id="ch31-ref-34" name="ch31-ref-34"></a>Kerberos protocol registry entries and KDC configuration keys in Windows。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/kerberos-protocol-registry-kdc-configuration-keys
- [35] <a id="ch31-ref-35" name="ch31-ref-35"></a>How to enable Kerberos event logging。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/enable-kerberos-event-logging
- [36] <a id="ch31-ref-36" name="ch31-ref-36"></a>Configuring Kerberos delegation for group Managed Service Accounts。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/group-managed-service-accounts/group-managed-service-accounts/configure-kerberos-delegation-group-managed-service-accounts
- [37] <a id="ch31-ref-37" name="ch31-ref-37"></a>SPN-Mappings attribute。https://learn.microsoft.com/windows/win32/adschema/a-spnmappings
- [38] <a id="ch31-ref-38" name="ch31-ref-38"></a>klist。https://learn.microsoft.com/windows-server/administration/windows-commands/klist
- [39] <a id="ch31-ref-39" name="ch31-ref-39"></a>RFC 8009: AES Encryption with HMAC-SHA2 for Kerberos 5。https://www.rfc-editor.org/rfc/rfc8009
- [40] <a id="ch31-ref-40" name="ch31-ref-40"></a>MS-KILE Appendix A 注14／15、AES-SHA2の暗号化の種類の対応製品と既定。https://learn.microsoft.com/openspecs/windows_protocols/ms-kile/1163bb03-7035-433e-b5a4-802247262d18
- [41] <a id="ch31-ref-41" name="ch31-ref-41"></a>Microsoft Windows IT Pro Blog、Reducing NTLM dependency: IAKerb and LocalKDC in Windows Insider Preview（2026-06-02）。https://techcommunity.microsoft.com/blog/windows-itpro-blog/reducing-ntlm-dependency-iakerb-and-localkdc-in-windows-insider-preview/4524615
- [42] <a id="ch31-ref-42" name="ch31-ref-42"></a>Microsoft Windows IT Pro Blog、Retiring NTLM: Frequently asked questions（2026-09-09）。https://techcommunity.microsoft.com/blog/windows-itpro-blog/retiring-ntlm-frequently-asked-questions/4550522
- [43] <a id="ch31-ref-43" name="ch31-ref-43"></a>KB5008380: Authentication updates（PAC の要求者の照合、強制の段階、KDC のイベント）。https://support.microsoft.com/en-us/servicing/os/windows-server/2021/11/kb5008380-authentication-updates-cve-2021-42287
- [44] <a id="ch31-ref-44" name="ch31-ref-44"></a>Domain-wide updates。https://learn.microsoft.com/windows-server/identity/ad-ds/deploy/domain-wide-updates
- [45] <a id="ch31-ref-45" name="ch31-ref-45"></a>Active Directory Domain Services maximum limits and scalability。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/active-directory-domain-services-maximum-limits
- [46] <a id="ch31-ref-46" name="ch31-ref-46"></a>Special identities。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-special-identities-groups
- [47] <a id="ch31-ref-47" name="ch31-ref-47"></a>Key Distribution Center。https://learn.microsoft.com/windows/win32/secauthn/key-distribution-center
- [48] <a id="ch31-ref-48" name="ch31-ref-48"></a>SPN and UPN uniqueness。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/component-updates/spn-and-upn-uniqueness
- [49] <a id="ch31-ref-49" name="ch31-ref-49"></a>Configure and validate the PKI in a hybrid certificate trust model（DC の証明書の要件と KDC Authentication）。https://learn.microsoft.com/windows/security/identity-protection/hello-for-business/deploy/hybrid-cert-trust-pki
- [50] <a id="ch31-ref-50" name="ch31-ref-50"></a>RFC 4120: The Kerberos Network Authentication Service (V5)。https://www.rfc-editor.org/rfc/rfc4120
- [51] <a id="ch31-ref-51" name="ch31-ref-51"></a>KB4598347: Managing deployment of Kerberos S4U changes for CVE-2020-17049（Ticket Checksum / PerformTicketSignature）。https://support.microsoft.com/topic/kb4598347-managing-deployment-of-kerberos-s4u-changes-for-cve-2020-17049-569d60b7-3267-e2b0-7d9b-e46d770332ab
- [52] <a id="ch31-ref-52" name="ch31-ref-52"></a>MS-KKDCP: Kerberos Key Distribution Center (KDC) Proxy Protocol。https://learn.microsoft.com/openspecs/windows_protocols/ms-kkdcp/5bcebb8d-b747-4ee5-9453-428aec1c5c38
- [53] <a id="ch31-ref-53" name="ch31-ref-53"></a>netdom trust（`/EnableTGTDelegation`）。https://learn.microsoft.com/windows-server/administration/windows-commands/netdom-trust
- [54] <a id="ch31-ref-54" name="ch31-ref-54"></a>KB5014754: Certificate-based authentication changes on Windows domain controllers（強い証明書マッピングの強制日程）。https://support.microsoft.com/topic/kb5014754-certificate-based-authentication-changes-on-windows-domain-controllers-ad2c23b0-15d8-4340-a468-4d4f3b188f16
- [55] <a id="ch31-ref-55" name="ch31-ref-55"></a>KB5057784: Protections for CVE-2025-26647 (Kerberos Authentication)（PKINIT における NTAuth 検証の強制）。https://support.microsoft.com/help/5057784
- [56] <a id="ch31-ref-56" name="ch31-ref-56"></a>KB5021131: How to manage the Kerberos protocol changes related to CVE-2022-37966（`DefaultDomainSupportedEncTypes` 既定 `0x27`）。https://support.microsoft.com/topic/kb5021131-how-to-manage-the-kerberos-protocol-changes-related-to-cve-2022-37966-fd837ac3-cdec-4e76-a6ec-86e67501407d
- [57] <a id="ch31-ref-57" name="ch31-ref-57"></a>Audit Kerberos Authentication Service（イベント 4768・4771）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/audit-kerberos-authentication-service
- [58] <a id="ch31-ref-58" name="ch31-ref-58"></a>KB4490425: Updates to TGT delegation across incoming trusts in Windows Server（2019年更新による TGT 委任の既定無効化）。https://support.microsoft.com/en-us/topic/updates-to-tgt-delegation-across-incoming-trusts-in-windows-server-1a6632ac-1599-0a7c-550a-a754796c291e
- [59] <a id="ch31-ref-59" name="ch31-ref-59"></a>Credential Guard considerations and known issues（PKINIT の RSA 暗号化方式の制限）。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/considerations-known-issues
- [60] <a id="ch31-ref-60" name="ch31-ref-60"></a>Additional mitigations for Credential Guard（Kerberos armoring / FAST）。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/additional-mitigations
- [61] <a id="ch31-ref-61" name="ch31-ref-61"></a>Kerberos authentication troubleshooting guidance（従来の制約付き委任と RBCD の評価順序）。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/kerberos-authentication-troubleshooting-guidance
- [62] <a id="ch31-ref-62" name="ch31-ref-62"></a>Audit Kerberos Service Ticket Operations（イベント 4769）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/audit-kerberos-service-ticket-operations
- [63] <a id="ch31-ref-63" name="ch31-ref-63"></a>LsaLogonUser function（KERB_S4U_LOGON の条件）。https://learn.microsoft.com/windows/win32/api/ntsecapi/nf-ntsecapi-lsalogonuser

[前の章：第30章](30-passwords-secrets.md)｜[目次](../README.md#章一覧)｜[次の章：第32章](32-ntlm-authentication.md)
