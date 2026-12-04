# 無線ネットワークポリシーの仕組み

[前の章：第52章](52-ipsec-policy.md)｜[目次](../README.md#章一覧)｜[次の章：第54章](54-browser-policy.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と Network Policy Server（NPS）、およびサポート中の Windows クライアントです。

<a id="ch53-key-points" name="ch53-key-points"></a>

**この章のキーポイント**

- 企業 Wi-Fi では、端末へ接続設定を配る処理と、接続時に本人確認とアクセス許可を行う処理が分かれています。[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）は Service Set Identifier（SSID）や認証方式を記した Wireless LAN（WLAN）プロファイルだけを配り、実際の認証・承認はアクセスポイント（AP）と Remote Authentication Dial-In User Service（RADIUS）サーバー（[NPS](../GLOSSARY.md#term-nps)）が IEEE 802.1X で行います。
- Extensible Authentication Protocol（EAP）の代表方式である [EAP-TLS](../GLOSSARY.md#term-eap-tls) や Protected EAP（PEAP）では、端末がサーバー証明書を検証して正規の接続先を確かめます。WLAN プロファイル、信頼するルート証明書、端末・利用者の証明書は別経路で配布されます。
- サインイン前の接続ではコンピューター認証が[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）への到達手段になり、サインイン後にユーザー認証へ切り替える構成では NPS の許可条件や VLAN 割り当ても連動します。
- 端末にプロファイルが届いても接続できるとは限らないため、SSID 検出、関連付け、802.1X／EAP 認証、NPS の承認、IP 取得のどの段階で止まったかをログで切り分けます。

**目次**

- [1. 概要：無線ネットワークポリシーと 802.1X 認証とは何か、役割分離のメリット](#ch53-overview)
  - [1.1 無線ネットワークポリシーと 802.1X 認証とは何か](#ch53-overview-5ad6744)
  - [1.2 無線プロファイル配布と認証基盤を分離するメリット](#ch53-overview-03253ed)
  - [1.3 全体像](#ch53-overview-e18d06f)
- [2. 基本：無線ネットワークポリシーと 802.1X 認証を成り立たせる仕組み](#ch53-basics)
  - [2.1 無線ポリシーとネットワーク認証の境界](#ch53-policy-auth-boundary)
  - [2.2 GPO から WLAN プロファイルが届くまで](#ch53-wlan-profile-delivery)
  - [2.3 無線の接続と 802.1X 認証の構成](#ch53-dot1x-flow)
  - [2.4 EAP-TLS の証明書検証](#ch53-eap-tls-validation)
  - [2.5 PEAP、TEAP とパスワードによる認証](#ch53-peap-teap)
  - [2.6 コンピューター認証、ユーザー認証、サインイン](#ch53-machine-user-auth)
  - [2.7 NPS の役割と設置上の制約](#ch53-nps-policy)
  - [2.8 配布と認証の更新を段階的に進める](#ch53-wireless-rollout)
  - [2.9 状態の確認に使う値とコマンド](#ch53-observations)
- [3. 詳細：無線ネットワークポリシーと 802.1X 認証を支える内部の構造と動作](#ch53-details)
  - [3.1 WPA2/WPA3 と無線機器の対応](#ch53-wpa-compatibility)
  - [3.2 Windows 11 でのサーバー証明書の検証の変化](#ch53-windows11-validation)
  - [3.3 初回の信頼と TOD](#ch53-initial-trust)
  - [3.4 TLS 1.3 と NPS の対応](#ch53-nps-tls13)
  - [3.5 設定値・既定値・上限の一覧](#ch53-settings-defaults)
- [4. 実機で確かめる：無線ネットワーク ポリシーと NPS の動作・設定による違い](#ch53-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch53-ho-tools)
  - [4.2 SSID と端末の自動接続設定を確認する](#ch53-observe-policy-auth-boundary)
  - [4.3 配布するプロファイルと PEAP の信頼設定を確認する](#ch53-observe-wlan-profile-delivery)
  - [4.4 NPS の RADIUS クライアントと許可条件を確認する](#ch53-observe-dot1x-flow)
  - [4.5 EAP-TLS で使う証明書の用途を確認する](#ch53-observe-eap-tls-validation)
  - [4.6 プロファイルで選べる EAP 方式を確認する](#ch53-observe-peap-teap)
  - [4.7 コンピューター認証とユーザー認証の設定を確認する](#ch53-observe-machine-user-auth)
  - [4.8 無線接続が止まった段階を確認する](#ch53-wireless-diagnostics)
- [まとめ](#ch53-summary)
- [参考資料](#ch53-references)

<a id="ch53-overview" name="ch53-overview"></a>

## 1. 概要：無線ネットワークポリシーと 802.1X 認証とは何か、役割分離のメリット

<a id="ch53-overview-5ad6744" name="ch53-overview-5ad6744"></a>

### 1.1 無線ネットワークポリシーと 802.1X 認証とは何か

[第52章](52-ipsec-policy.md#ch52-overview)の [IPsec](../GLOSSARY.md#term-ipsec) がネットワーク到達後の IP 通信を保護するのに対し、端末が企業 Wi-Fi へ入る段階の接続設定と認証を制御するのが無線ネットワークポリシーと IEEE 802.1X 認証です（前提：[第42章](42-core-group-policy.md#ch42-gpo-selection)、[第57章](57-certificate-services.md#ch57-enrollment-renewal)）[[1]](#ch53-ref-1)[[3]](#ch53-ref-3)。

無線ネットワークポリシーと 802.1X 認証には、次の 4つの特徴があります[[1]](#ch53-ref-1)[[3]](#ch53-ref-3)[[4]](#ch53-ref-4)[[5]](#ch53-ref-5)。

| 特徴 | 内容 |
| --- | --- |
| プロファイル配布と接続承認の分離 | GPO やモバイルデバイス管理（MDM）が端末へ SSID・暗号・EAP 設定（WLAN プロファイル）を配り、AP と NPS が接続時に 802.1X／RADIUS で認証・承認する |
| サーバー証明書による接続先の検証 | SSID は単なる識別名にすぎないため、端末が NPS のサーバー証明書と信頼ルート・サーバー名を検証してなりすまし AP を防ぐ |
| プロファイルと証明書の独立配布 | WLAN プロファイル、信頼するルート証明機関（[CA](../GLOSSARY.md#term-ca)）証明書、端末・利用者のクライアント証明書は別々の経路で端末へ届く |
| サインイン前後の認証主体切り替え | 認証モードの設定により、サインイン前はコンピューター認証で DC へ到達し、サインイン後はユーザー認証へ切り替えられる |

無線ネットワークポリシーと 802.1X 認証では、信頼する CA とサーバー名検証によって、端末は接続先を確かめられます。ただし、プロファイルを配布しただけでは、接続の完了も、任意の EAP 方式への対応も実現しません[[1]](#ch53-ref-1)[[3]](#ch53-ref-3)[[4]](#ch53-ref-4)[[13]](#ch53-ref-13)。

| 保証すること | 保証しないこと |
| --- | --- |
| 信頼する CA とサーバー名検証を構成した端末が、正規の NPS と相互認証した無線ネットワークだけへ接続すること | GPO で WLAN プロファイルを配っただけで接続できること（証明書、AP の RADIUS 登録、NPS ポリシーが別に必要） |
| AP が NPS の `Access-Accept` を受けるまで、未認証端末の業務ネットワーク向け通信を遮断すること | [GPO エディター](../GLOSSARY.md#term-gpo-editor)で選べるすべての EAP 方式（Tunnel EAP（TEAP）や Tunneled TLS（EAP-TTLS）など）や TLS 1.3 を、Windows の NPS がそのまま終端できること |
| コンピューター認証を有効にすれば、利用者のサインイン前でも端末が無線経由で DC や GPO へ到達できること | NPS が許可（イベント `6272`）しただけで、想定の VLAN や IP・[Domain Name System](../GLOSSARY.md#term-dns)（DNS）で業務通信が通ること |

無線ネットワークポリシーと 802.1X の仕組みは、次の場面で必要になります。

- 運用：プロファイルは届いているのに Wi-Fi に接続できない原因を、無線関連付け、サーバー証明書検証、クライアント認証、NPS 拒否、VLAN／IP 取得に分けて切り分ける
- セキュリティ：サーバー証明書検証の無効化やなりすまし AP への資格情報送信を防ぐ。また、Credential Guard を有効にしていない端末では、2026年10月13日以降の更新から PEAP-MSCHAPv2 の NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）v1 派生シングルサインオン（SSO）が既定で拒否されるため、その移行に対応する（[2.5節](#ch53-peap-teap)）[[13]](#ch53-ref-13)
- 移行と保守：Windows 11 への更新で必要になる、プロファイルへのルート CA またはサーバー証明書の thumbprint の指定と、CA・NPS サーバー証明書・EAP 方式の無停止の切り替えを計画する

<a id="ch53-overview-03253ed" name="ch53-overview-03253ed"></a>

### 1.2 無線プロファイル配布と認証基盤を分離するメリット

GPO によるプロファイル配布、[Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）などによる証明書配布、AP・NPS による 802.1X／RADIUS 認証を分離する構成は、次の要件を満たします[[1]](#ch53-ref-1)[[3]](#ch53-ref-3)[[4]](#ch53-ref-4)。

- 共通の事前共有鍵（WPA-Personal）を全端末へ配る方式の漏えい・再配布リスクを避け、AD のコンピューターやユーザー単位で個別に認証・失効させること
- 同じ SSID を広告する不正な AP へ端末が自動接続して資格情報を渡す攻撃を、サーバー証明書の暗号学的検証で防ぐこと
- 端末の起動直後（サインイン前）の GPO 取得や初回ドメインサインインと、サインイン後の利用者単位のアクセス制御を両立させること

共通の事前共有鍵を使う構成では、AD グループ変更やアカウント無効化も接続時に即座に反映できません[[1]](#ch53-ref-1)[[3]](#ch53-ref-3)。また、SSID の名前一致だけで接続先を信頼する方式では、同じ SSID を名乗る不正 AP を見分けられません[[4]](#ch53-ref-4)。

これに対し無線ネットワークポリシーでは、GPO（または MDM）で WLAN プロファイル（SSID・暗号・EAP 方針・信頼ルート条件）だけを配り、端末の `WlanSvc` が AP 経由で EAP over LAN（EAPOL）と RADIUS を通じて NPS と認証します[[1]](#ch53-ref-1)[[3]](#ch53-ref-3)[[12]](#ch53-ref-12)。証明書は AD CS などの別経路で配布します。ただし、NPS を提供する Network Policy and Access Services（NPAS）役割は Desktop Experience 専用で、Windows クライアントが対応する TEAP・EAP-TTLS・TLS 1.3 をサーバー側ではサポートしません[[1]](#ch53-ref-1)[[4]](#ch53-ref-4)[[7]](#ch53-ref-7)。Windows 11 のサーバー証明書の信頼条件は[3.2節](#ch53-windows11-validation)、NTLMv1 派生 SSO の既定の変更は[2.5節](#ch53-peap-teap)で扱います。

プロファイル配布・証明書配布・802.1X 認証を分離する設計のため、無線ネットワークの運用には次の課題があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| プロファイル・証明書・信頼ルートの分離配布 | 初回接続前に 3要素を端末へ届け、GPO 格納と端末適用（`WlanSvc`）のずれを防ぐ | GPO の WLAN XML（`ms-net-ieee-80211-GroupPolicy`）、AD CS 自動登録、信頼ルート GPO |
| 802.1X と RADIUS の多段承認 | サプリカント・AP・NPS の 3役割間で要求を中継し、接続要求とネットワークポリシーを正しく評価する | EAPOL、RADIUS（UDP `1812`/`1813`）、NPS の接続要求ポリシーとネットワークポリシー |
| EAP-TLS の相互証明書検証 | サーバー名・サブジェクト代替名（SAN）・拡張キー使用法（EKU）・チェーン・失効確認、およびクライアント証明書の強いマッピングを満たす | EAP-TLS、`TrustedRootCA`・`ServerNames`、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）拡張、[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）／[CRL 配布ポイント](../GLOSSARY.md#term-cdp)（CDP） |
| パスワード系 EAP の制約と互換性 | クライアントが選べる方式と NPS が終端できる方式の差、および `BlockNtlmv1SSO` 強化に対応する | PEAP-MSCHAPv2、NPS が TEAP を終端できないこと、`BlockNtlmv1SSO` とイベント `4024`／`4025` |
| サインイン前後の認証主体と VLAN 連動 | サインイン前の DC 到達とサインイン後のユーザー認証・VLAN 切り替えの齟齬を防ぐ | `OneX` の `authMode`（`machineOrUser`／`machine`／`user`）、SSO、NPS グループ条件 |
| NPS の設置制約と段階的な更新 | Server Core 非対応や複数 NPS の整合、CA・EAP 方式更新時の未接続端末締め出しを防ぐ | Desktop Experience 要件、NPS 冗長・構成エクスポート、新旧並行の段階移行 |

<a id="ch53-overview-e18d06f" name="ch53-overview-e18d06f"></a>

### 1.3 全体像

無線ネットワークでは SSID だけで正規の接続先を判別できず、端末が NPS のサーバー証明書を検証できるかどうかで接続できるかが決まります。正規 AP と不正 AP に対する検証の違いを[図53-1](#figure-53-wireless-policy-04)に示します。

<a id="figure-53-wireless-policy-04" name="figure-53-wireless-policy-04"></a>

![図53-1 SSID だけでは接続先を確かめられない](../images/53-wireless-policy-04.png)

**図53-1**　SSID だけでは接続先を確かめられない

[図53-1](#figure-53-wireless-policy-04)では、正規 AP と不正 AP が同じ SSID を広告していても、端末が信頼された CA とサーバー名条件に照らして証明書を検証するため、不正なサーバーへの接続を拒めることが分かります。検証条件を省略すると、同じ SSID を名乗る不正 AP と正規 AP の区別がつかなくなります。

<a id="ch53-basics" name="ch53-basics"></a>

## 2. 基本：無線ネットワークポリシーと 802.1X 認証を成り立たせる仕組み

<a id="ch53-policy-auth-boundary" name="ch53-policy-auth-boundary"></a>

### 2.1 無線ポリシーとネットワーク認証の境界

無線ネットワークポリシーは、クライアントがどのネットワークへ、どの認証と暗号化を使って接続するかを設定します。SSID、接続方式、優先順位、802.1X の認証モード、EAP 設定、信頼するサーバー証明書などが対象です。管理者は GPO、モバイルデバイス管理（MDM）の Wi-Fi 構成サービスプロバイダー（CSP）、手動のいずれかの方法でプロファイルを配り、クライアントの WLAN 機能がそのプロファイルを使います [[1]](#ch53-ref-1)。プロファイル編集画面の暗号方式の表示と、書き出した XML の `encryption` 要素の表記には差が出る場合があります（`WLAN_profile` スキーマでは `AES` が 802.11i などの AES 方式を表します [[11]](#ch53-ref-11)）。切り分けの際はエディターの表示だけでなく、XML の値や NPS 側の承認条件もあわせて確かめてください（[4.2.1節](#ch53-screen-verify-47-01-a-section)、[4.4.1節](#ch53-screen-verify-47-04-a-section)）。

実際にネットワークへのアクセスを認証・承認するのは、AP と RADIUS サーバーの組み合わせです。RADIUS は、AP と認証サーバーの間で認証・承認・アカウンティングをやり取りするプロトコルです。企業向け 802.1X では、Windows クライアントはサプリカント（supplicant）、AP はオーセンティケーター（authenticator）、NPS などは認証サーバー（authentication server）という役割を持ちます。無線の電波が強く、SSID が見えていても、証明書や認証方針が一致しなければ業務ネットワークへ入れません。AP は、NPS が Access-Accept を返すまで、業務ネットワークへの通信を通さないためです（[2.3節](#ch53-dot1x-flow)）。

SSID はネットワークを選ぶ名前であり、その AP や認証サーバーが正しい組織のものであることを暗号学的に証明しません。同じ SSID を広告する不正 AP があり得るため、クライアントが NPS などのサーバー証明書を検証することが必要です（[図53-1](#figure-53-wireless-policy-04)）。証明書検証を無効にして接続問題を回避すると、クライアントは正しいサーバーと通信しているかを確かめられなくなり、知らずに不正なネットワークへつながるおそれがあります [[1]](#ch53-ref-1)。PEAP-MSCHAPv2（Microsoft Challenge Handshake Authentication Protocol version 2 を内側に使う PEAP）の構成なら、その相手にパスワードに基づく認証の材料を渡すことにもなります（[2.5節](#ch53-peap-teap)）。

GPO が端末に届く段階と、端末がプロファイルを選んで無線接続と EAP 認証を行う段階は、別の処理です。IEEE 802.11 の企業向け認証（WPA2-Enterprise／WPA3-Enterprise、WPA は Wi-Fi Protected Access）、IEEE 802.1X（EAPOL）、EAP、RADIUS 自体は、ベンダーを問わず使われる標準プロトコルです。EAP の具体的な方式には EAP-TLS、PEAP、TEAP、Tunneled TLS（EAP-TTLS）などがあります。Windows と Active Directory の環境では、これらの標準の上に[グループポリシー](../GLOSSARY.md#term-group-policy)によるプロファイル配布、AD CS の証明書連携、NPS による承認が組み合わさります [[1]](#ch53-ref-1)[[3]](#ch53-ref-3)[[4]](#ch53-ref-4)。標準仕様と Windows／Active Directory での実装・配布の違いは次のとおりです。

| 観点 | 標準仕様（IEEE 802.11 / 802.1X / EAP / RADIUS） | Windows／Active Directory での実装と GPO 配布 |
| --- | --- | --- |
| サプリカントと認証サーバー | 端末のサプリカント、AP のオーセンティケーター、RADIUS サーバーの3役割で EAP を中継・認証 | 端末は `WlanSvc`（有線は `dot3svc`）が処理し、Windows の RADIUS サーバーは NPS（Network Policy and Access Services、NPAS 役割。Desktop Experience 専用）。Windows クライアントは TEAP・EAP-TTLS・TLS 1.3 に対応する一方、NPS は EAP-TLS・PEAP・EAP-MSCHAPv2 のみ終端し TEAP・EAP-TTLS・TLS 1.3 に非対応 [[1]](#ch53-ref-1)[[3]](#ch53-ref-3)[[4]](#ch53-ref-4) |
| プロファイルと資格情報の配布 | 接続プロファイルと証明書を端末へ構成する手順は実装依存 | GPO の `Wireless Network (IEEE 802.11) Policies`（MS-GPWL・`ms-net-ieee-80211-GroupPolicy`）または MDM Wi-Fi CSP で WLAN XML（`OneX`・`EapHostConfig`）を配布。ルート CA 証明書とクライアント証明書は AD CS や別 GPO で独立配布 [[1]](#ch53-ref-1)[[11]](#ch53-ref-11)[[12]](#ch53-ref-12) |
| 認証主体とサインイン連携 | サプリカントが指定された資格情報で 802.1X 認証を実行 | `OneX` の `authMode`（既定 `machineOrUser`／`machine`／`user`）とシングルサインオン（SSO）の設定でサインイン前のコンピューター認証とサインイン後のユーザー認証を切り替え、NPS が AD グループ所属を評価 [[1]](#ch53-ref-1)[[5]](#ch53-ref-5) |
| サーバー証明書検証と互換強化 | X.509 チェーン・サブジェクト代替名（SAN）・失効確認・証明書拡張（Trust Override Disable、TOD など）でサーバーを検証 | Windows 11 ではプロファイルへの thumbprint 指定が信頼の条件（[3.2節](#ch53-windows11-validation)）。2026年10月13日以降の更新から NTLMv1 派生 SSO が既定で拒否（[2.5節](#ch53-peap-teap)）[[4]](#ch53-ref-4)[[13]](#ch53-ref-13) |

さらに詳しく：[3.1 WPA2/WPA3 と無線機器の対応](#ch53-wpa-compatibility)、[3.5 設定値・既定値・上限の一覧](#ch53-settings-defaults)

<a id="ch53-observe-wlan-adapter-service" name="ch53-observe-wlan-adapter-service"></a>

#### 2.1.1 ネットワークアダプター一覧と WlanSvc サービス状態の表示

クライアント端末のネットワークアダプター一覧と、WLAN プロファイルを処理する `WlanSvc`（WLAN AutoConfig）サービスの状態・スタートアップの種類は、次のコマンドで表示できます（障害切り分けの段階は[4.8節](#ch53-wireless-diagnostics)）。

```powershell
Get-NetAdapter | Select-Object Name,InterfaceDescription,Status,LinkSpeed | Format-Table -AutoSize
Get-Service WlanSvc -ErrorAction SilentlyContinue | Format-Table Name,Status,StartType -AutoSize
```

<a id="ch53-screen-verify-47-11" name="ch53-screen-verify-47-11"></a>

![画面53-1 Get-NetAdapter 一覧と WlanSvc サービス状態](../images/captures/VERIFY-53-11.png)

**画面53-1**　Get-NetAdapter 一覧と WlanSvc サービス状態

[画面53-1](#ch53-screen-verify-47-11)は、無線 NIC を持たない端末（有線アダプター `Ethernet`、`10 Gbps` のみ）での実行結果で、`WlanSvc` は `StartType : Manual` のまま `Status : Stopped` になっています。物理無線 NIC を搭載したノート PC などでは `WlanSvc` が稼働して GPO 配布プロファイルの適用と `WLAN-AutoConfig/Operational` ログの記録を行い、有線 802.1X を使う端末では対応する `dot3svc`（Wired AutoConfig）サービスが同様に動作します [[1]](#ch53-ref-1)[[10]](#ch53-ref-10)。GPO を適用してもプロファイルが見えないときは、まず無線 NIC の認識と `WlanSvc` の稼働状態を確かめます。

実機で確かめる：[4.2.1 GPO の無線プロファイル設定（Connection・Security・Advanced）](#ch53-screen-verify-47-01-a-section)

<a id="ch53-wlan-profile-delivery" name="ch53-wlan-profile-delivery"></a>

### 2.2 GPO から WLAN プロファイルが届くまで

管理者は、`Computer Configuration` > `Policies` > `Windows Settings` > `Security Settings` の `Wireless Network (IEEE 802.11) Policies` でプロファイルを管理します [[1]](#ch53-ref-1)。これは端末が接続する無線ネットワークの方針であり、NPS のネットワークポリシーとは別の管理対象です。ただし、双方で許される EAP 方式や証明書条件は一致させる必要があります。クライアントはプロファイルに書かれた EAP 方式で認証を始め、NPS はネットワークポリシーの制約（Constraints）にその方式がなければ要求を拒否するためです [[5]](#ch53-ref-5)。一方を変えたら、もう一方も合わせて変えます。

有線 LAN の 802.1X も、同じ `Security Settings` の `Wired Network (IEEE 802.3) Policies` で構成します [[1]](#ch53-ref-1)。端末側のサービスは `dot3svc`、イベントログは `Wired-AutoConfig/Operational` です。プロファイルの XML は、無線と同じ `MSM` > `security` > `OneX` > `EAPConfig` の下に EAP の設定を持ち、認証に使う EAP 方式・証明書検証・NPS の仕組みは無線と共通です [[1]](#ch53-ref-1)。

Group Policy エンジンはコンピューターの対象 GPO（[第42章 2.2節](42-core-group-policy.md#ch42-gpo-selection)）を決め、無線・有線の拡張が方針を取得してクライアントへ反映します。この方針を記述する形式は MS-GPWL（Group Policy: Wireless/Wired Protocol Extension）が定めており、WLAN プロファイルの XML、802.1X の OneX 要素、EapHostConfig を使う構造が中心になります [[1]](#ch53-ref-1)。WLAN プロファイルはネットワークと認証の設定を保持し、実際の資格情報や秘密鍵そのものは含みません。

無線のプロファイルが端末に届くのは、グループポリシーが適用されたときです。コンピューターをドメインに参加させると最初のグループポリシーが自動的に適用され、その後の変更は、グループポリシーの定期的な更新、ドメインユーザーのサインアウトとサインインのし直し、再起動してドメインにサインインしたときのいずれかで反映されます。すぐに反映するには、端末で `gpupdate` を実行します [[20]](#ch53-ref-20)。無線のポリシーをいつ処理するかは、[管理用テンプレート](../GLOSSARY.md#term-admx-adml) `Configure wireless policy processing`（`Computer Configuration` > `Administrative Templates` > `System` > `Group Policy`）で変えられます。選択肢は、低速リンクでも処理する、バックグラウンド更新では適用しない、GPO が変わっていなくても処理する、の 3つです。無効か未構成なら動作に影響しません。この設定の値を書くレジストリのキーは `Software\Policies\Microsoft\Windows\Group Policy\{0ACDD40C-75AC-47ab-BAA0-BF6DE7E7FE63}` です [[21]](#ch53-ref-21)。

WLAN の XML には、ネットワーク識別、接続モード、認証・暗号方式、802.1X 使用、EAP の設定などが含まれます。入れ子は、`MSM` > `security` > `OneX` > `EAPConfig` の下に `EapHostConfig` が入る形です。EapHostConfig は外側の EAP 方式とその方式ごとの設定を含みます。EAP-TLS であれば証明書選択とサーバー検証、PEAP であれば TLS トンネルと内側方式の設定などが入ります。単一の「EAP を有効」という値だけでは、正しい認証構成を表せません [[1]](#ch53-ref-1)。

無線の接続に必要なものは、別々の経路で届きます。プロファイルは GPO の無線の拡張で、信頼するルート証明書は信頼されたルートの配布で、クライアント証明書は自動登録など（[第57章 2.4節](57-certificate-services.md#ch57-enrollment-renewal)）で届きます。それぞれが独立に失敗するため、組み合わせの不備が生じます。プロファイルが届いても、秘密鍵付きの証明書が届かなければ EAP-TLS は成立しません。証明書の自動登録が成功しても、無線プロファイルのサーバー名検証が間違っていれば接続できません。端末に届く3つの要素とそれぞれの配布経路を[図53-2](#figure-53-wireless-policy-05)に示します。

<a id="figure-53-wireless-policy-05" name="figure-53-wireless-policy-05"></a>

![図53-2 端末に届く3つのもの](../images/53-wireless-policy-05.png)

**図53-2**　端末に届く3つのもの

[図53-2](#figure-53-wireless-policy-05)では、無線プロファイル、信頼するルート証明書、秘密鍵付きのクライアント証明書がそれぞれ別の仕組みで端末へ配布され、端末内の異なる格納先に保持される関係を示しています。EAP 認証ではこの3つがすべてそろう必要があり、1つでも欠けると認証は成立しません。さらに、3つがそろっていてもサーバー名検証の不一致や秘密鍵へのアクセス不可などがあれば、接続は失敗します。

複数のプロファイルが存在する場合、どのプロファイルで接続するかによって EAP の設定が変わり、同じ SSID でも結果が変わります。そのため、プロファイルの優先順位、管理されたプロファイルと利用者作成のプロファイルの区別、接続を許すネットワークの制限を調べ、意図しないプロファイルで接続していないかを確かめます。GPO のプロファイルの一覧は優先順で、端末は自分が使える最初のプロファイルで接続します。対応する方式が端末によって違うときは、最も強い方式（例えば WPA2-Enterprise と AES）のプロファイルを一覧の上に置き、その方式を使えない端末が次のプロファイルへ進むようにします。1つのプロファイルで全端末に合わせると、全端末が対応する最も弱い方式になります [[19]](#ch53-ref-19)。利用者が作成した同名 SSID のプロファイルがあるからといって、それが企業 GPO のプロファイルと同じ認証条件を持つとは限りません。

端末で使う WLAN プロファイルには接続先や認証方式が入ります。NPS のネットワークポリシーはそのプロファイルには入らないので、端末とサーバーの両側で条件が合っているかを確認します。管理側での編集から接続時の認証までの流れを[図53-3](#figure-53-wireless-policy-03)に示します。

<a id="figure-53-wireless-policy-03" name="figure-53-wireless-policy-03"></a>

![図53-3 無線 GPO の編集・端末への反映・接続時の認証](../images/53-wireless-policy-03.png)

**図53-3**　無線 GPO の編集・端末への反映・接続時の認証

[図53-3](#figure-53-wireless-policy-03)に整理した役割分担では、管理側の GPO が決めるのは接続先の SSID と認証方式、EAP の設定までです。端末は配布されたプロファイルを取得して指定の EAP 方式で AP 経由の認証を始め、接続要求を受け取った NPS がサーバー側で条件を評価して認可します。接続を許可するかどうかを決めるのは NPS であり、秘密鍵や利用者の資格情報は GPO のプロファイルには含まれません。

さらに詳しく：[3.2節](#ch53-windows11-validation)、[3.5 設定値・既定値・上限の一覧](#ch53-settings-defaults)

<a id="ch53-observe-wireless-policy-schema" name="ch53-observe-wireless-policy-schema"></a>

#### 2.2.1 AD DS 上の無線ポリシーオブジェクトクラス（msieee80211-Policy）のスキーマ定義の表示

[AD DS のスキーマ](../GLOSSARY.md#term-schema)[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）に定義されている無線ポリシー関連クラス（`msieee80211-Policy`）の属性（`Name`・`lDAPDisplayName`・`governsID`・`subClassOf`）は、次のコマンドで表示できます。

```powershell
Get-ADObject -SearchBase (Get-ADRootDSE).schemaNamingContext `
    -LDAPFilter '(lDAPDisplayName=msieee80211-Policy)' `
    -Properties lDAPDisplayName,governsID,subClassOf |
    Format-List Name,lDAPDisplayName,governsID,subClassOf
```

<a id="ch53-screen-verify-47-10" name="ch53-screen-verify-47-10"></a>

![画面53-2 スキーマ NC における msieee80211-Policy クラスの governsID と継承元定義](../images/captures/VERIFY-53-10.png)

**画面53-2**　スキーマ NC における msieee80211-Policy クラスの governsID と継承元定義

[画面53-2](#ch53-screen-verify-47-10)では、`Name : ms-ieee-80211-Policy`（`lDAPDisplayName : msieee80211-Policy`、`governsID : 1.2.840.113556.1.5.240`、`subClassOf : top`）が確認できます。これは旧世代（Windows XP／Windows Server 2003）の無線ポリシー用クラスで、現行の無線ネットワーク（IEEE 802.11）ポリシーは別クラスの `ms-net-ieee-80211-GroupPolicy` を使います [[12]](#ch53-ref-12)[[16]](#ch53-ref-16)。[AD DS](../GLOSSARY.md#term-ad-ds) 上で無線ポリシーオブジェクトを検索するときは、どちらのクラスを対象にするかをフィルターで指定します。

グループポリシー管理エディターで `Wireless Network (IEEE 802.11) Policies` を右クリックすると、「Create a new Wireless Policy for Windows Vista and Later Releases」と Windows XP 用の 2種類を作れます。XP の種類で作ったポリシーは、名前を変えても一覧の `Type` 列が `XP` のままで、もう一方は `Vista and Later Releases` と表示されます [[17]](#ch53-ref-17)。一方の種類を作ると、その種類は右クリックの選択肢から消え、ポリシーを削除すると選択肢に戻ります [[18]](#ch53-ref-18)。`Vista and Later Releases` の種類は、複数のプロファイルを構成し、優先順位を付けられます [[17]](#ch53-ref-17)。

実機で確かめる：[4.3.1 書き出した WLAN プロファイル XML の構造](#ch53-screen-verify-47-02-a-section)

<a id="ch53-dot1x-flow" name="ch53-dot1x-flow"></a>

### 2.3 無線の接続と 802.1X 認証の構成

最初に Windows クライアントは、SSID や無線能力、プロファイルに基づき AP へ関連付けを行います。その後、企業向けの 802.1X では通常のデータ通信を許可する前に、EAPOL を通して認証を開始します。AP は受け取った EAP を RADIUS メッセージとして NPS などへ中継します（[図53-4](#figure-53-wireless-policy-01)）。

<a id="figure-53-wireless-policy-01" name="figure-53-wireless-policy-01"></a>

![図53-4 EAP の相手と RADIUS 中継](../images/53-wireless-policy-01.png)

**図53-4**　EAP の相手と RADIUS 中継

[図53-4](#figure-53-wireless-policy-01)が示すように、EAP の論理的な認証相手は端末と NPS であり、AP は両者の間で EAP を中継する立場にあります。端末と AP の間は EAPOL で、AP と NPS の間は RADIUS で EAP を運びます。したがって、NPS でいう RADIUS クライアントは AP であり、Windows の利用者端末ではありません [[3]](#ch53-ref-3)。認証の過程では、端末はサーバー証明書を、EAP-TLS の場合は NPS がクライアント証明書を、それぞれ公開鍵基盤（PKI）の情報で検証し、NPS は承認のために Active Directory Domain Services（AD DS）のアカウントとグループを参照します。

NPS は AP を登録済みの RADIUS クライアントとして確認し、接続要求ポリシーを評価します。Access-Request は、少なくとも1つの接続要求ポリシーに合うときだけ処理または転送され、どれにも合わなければ Access-Reject になります。既定のポリシーだけなら、NPS がすべての要求をローカルで処理します。転送するポリシーに合う要求は、リモート RADIUS サーバーグループへ転送されます [[6]](#ch53-ref-6)。

ローカルで処理する場合、NPS はネットワークポリシーを一覧の順に評価します。ポリシーの条件（Conditions）に合わなければ次のポリシーへ進み、条件と制約（Constraints）の両方に合えば、そのポリシーの Access Permission（許可か拒否）に従います。条件に合っても制約に合わなければ拒否され、どの条件にも合わなければ拒否されます。ユーザーアカウントのダイヤルインのプロパティで Network Access Permission を許可または拒否に設定している場合は、ネットワークポリシーの Access Permission の値より、そちらが優先されます [[5]](#ch53-ref-5)。既定の「Control access through NPS Network Policy」では、ポリシーの Access Permission が許可か拒否かを決めるため、特別な理由がなければ既定のまま保つことが勧められています [[20]](#ch53-ref-20)。ポリシーで `Ignore user account dial-in properties` を選ぶと、アカウント側の Network Access Permission は使われません [[5]](#ch53-ref-5)。NPS が1つの要求を判定する順序を[図53-5](#figure-53-wireless-policy-06)で追います。

<a id="figure-53-wireless-policy-06" name="figure-53-wireless-policy-06"></a>

![図53-5 NPS が要求を判定する順序](../images/53-wireless-policy-06.png)

**図53-5**　NPS が要求を判定する順序

[図53-5](#figure-53-wireless-policy-06)の流れでは、NPS は AP から届いた要求を段階的に判定します。最初の段階で条件に合致しなければ要求自体を受け付けず、後続の判定で条件や制約に合致しなければ Access-Reject を返します。接続要求ポリシー、ネットワークポリシーの条件、制約をすべて満たした場合だけ、NPS は Access-Accept と設定した属性を AP へ返します。

EAP 方式の認証が成功しても、ネットワークポリシーの承認条件に合わなければアクセスは許可されません。例えば証明書が有効でも、対象コンピューターが許可グループに属さなければ、NPS は条件・制約・Access Permission の判定で要求を拒否します [[5]](#ch53-ref-5)。NPS の Security ログでは、許可がイベント 6272、拒否が 6273 として記録されます。拒否が認証の失敗によるのか承認条件の不一致によるのかは、6273 の Reason Code で区別でき、合った接続要求ポリシーとネットワークポリシーの名前もそこに入ります [[10]](#ch53-ref-10)。

成功時、NPS は Access-Accept と、設定された属性を AP へ返します。AP はその結果に基づいて無線アクセスを許可し、必要な鍵の導出・配布と無線リンクの暗号化を進めます。VLAN や接続属性を返す構成なら、その属性を AP が理解して実際に適用することも必要です。

EAP 認証の成功は、無線のリンクが開くところまでを意味します。その先の DHCP、Domain Name System（DNS）、DC への到達は、VLAN や DHCP スコープなど別の設定で決まります。EAP に成功したあとで IP アドレスを取得できないときの原因は、EAP の証明書ではなく後段の IP ネットワークにあります。VLAN、DHCP スコープ、DNS を調べます。

さらに詳しく：[3.1 WPA2/WPA3 と無線機器の対応](#ch53-wpa-compatibility)、[3.5 設定値・既定値・上限の一覧](#ch53-settings-defaults)

実機で確かめる：[4.4.1 NPS の RADIUS クライアント・接続要求ポリシー・ネットワーク ポリシー](#ch53-screen-verify-47-04-a-section)、[4.8 無線接続が止まった段階を確認する](#ch53-wireless-diagnostics)

<a id="ch53-eap-tls-validation" name="ch53-eap-tls-validation"></a>

### 2.4 EAP-TLS の証明書検証

EAP-TLS は TLS と証明書を用いる相互認証方式です。クライアントはサーバー証明書を検証し、サーバーはクライアント証明書と秘密鍵の所持を確認します。パスワードを AP へ直接送りません。認証には秘密鍵が必要なので、証明書だけをコピーした端末は認証に失敗します [[1]](#ch53-ref-1)。

サーバー証明書は、次の 4つの条件を満たす必要があります [[8]](#ch53-ref-8)。

- サブジェクト名に値がある（空なら使えない）
- 拡張キー使用法（EKU）に Server Authentication（`1.3.6.1.5.5.7.3.1`）を含む
- 信頼されたルート CA につながる
- SAN を使うなら、サーバーの DNS 名を含む

クライアントは、これに加えて許可されたサーバー名も確認します。Windows 10 以前では、信頼するルート CA もサーバー名も指定しない場合、端末の信頼ストアにあるどのルート CA が発行した証明書でも受け入れました [[1]](#ch53-ref-1)。そのため、そのルートが署名した別の認証サーバーも信頼対象になりました。Windows 11 では thumbprint の指定が信頼の条件になります（[3.2節](#ch53-windows11-validation)）。企業の NPS 名と必要なルートを限定し、未承認サーバーを利用者がその場で承認できる構成を避けます。

クライアント証明書は、エンタープライズ CA が発行したものか、AD のアカウントに対応付けられたものである必要があります。EKU に Client Authentication（`1.3.6.1.5.5.7.3.2`）を含み、ユーザー証明書なら SAN に[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）、コンピューター証明書なら SAN に FQDN（DNS 名）を持たせます [[8]](#ch53-ref-8)。さらに、DC では KB5014754 による[強い証明書マッピング](../GLOSSARY.md#term-strong-certificate-mapping)が強制されるため、SAN の名前だけでなく、エンタープライズ CA が AD 情報から付与するセキュリティ識別子（SID）拡張（`1.3.6.1.4.1.311.25.2`）または強い `altSecurityIdentities` による対応付けを用意しておきます（[第58章 2.3節](58-certificate-account-mapping.md#ch58-certificate-sid)、[2.5.2節](58-certificate-account-mapping.md#ch58-schannel-path-8ffe11a)）。認証主体がユーザーかコンピューターかに応じて、証明書ストア、秘密鍵へのアクセス、発行者、証明書選択も調べ、使う証明書が意図したものかを確かめます。Windows の自動選択が複数の証明書から選ぶこともあるため、証明書が 1枚見えているだけでは、正しい証明書を使っているとは言えません。EAP-TLS で端末と NPS が互いに確かめる項目を[図53-6](#figure-53-wireless-policy-07)に示します。

<a id="figure-53-wireless-policy-07" name="figure-53-wireless-policy-07"></a>

![図53-6 EAP-TLS で互いに確かめるもの](../images/53-wireless-policy-07.png)

**図53-6**　EAP-TLS で互いに確かめるもの

[図53-6](#figure-53-wireless-policy-07)のとおり、EAP-TLS ではまず NPS がサーバー証明書を提示し、続いて端末がクライアント証明書を提示します。端末側はサーバー証明書の信頼チェーンやサーバー名などを確認し、NPS 側はクライアント証明書の有効性や発行者、アカウントとの対応を確認します。

Windows 11 ではサーバー証明書の信頼条件がより一貫して適用され、Windows 10 から移行したプロファイルで検証が失敗することがあります（具体的な判定条件とバージョン差は[3.2節](#ch53-windows11-validation)）[[4]](#ch53-ref-4)。

失効確認には、証明書失効リスト（CRL）と、CRL 配布ポイント（CDP）への到達性が関係します。NPS は既定で、クライアントの証明書チェーンのすべてについて失効を確かめ、1つでも失敗すれば接続を拒否します。CDP に届かない、証明書に CDP がない、CRL が期限切れである、CRL の発行者が違う、のどれでも失敗します。CRL は有効期間のあいだ NPS にキャッシュされるため、失効させた証明書でも、新しい CRL が反映されるまでは使えてしまうことがあります。CRL は、すべての NPS から届く主と副の2か所以上に公開します [[9]](#ch53-ref-9)。認証前のクライアントはまだ企業ネットワークの一般通信を使えないため、PKI の配布と検証を、認証前でも成り立つ形で設計する必要があります。

証明書更新では、同じ SSID のまま NPS の証明書名、ルート、中間 CA、鍵方式が変わる場合があります。新しい NPS の証明書を、古い信頼設定のままの端末が検証できないと、その端末だけ接続できなくなります。そのため、旧証明書が有効なうちに新しい信頼設定を配り、複数の NPS と代表端末で試験します。CA の更新と無線プロファイルの更新を別々の部門が行うなら、公開順序と責任を明確にします。

さらに詳しく：[3.2節](#ch53-windows11-validation)、[3.3 初回の信頼と TOD](#ch53-initial-trust)

実機で確かめる：[4.3.2 PEAP のサーバー名・信頼ルート指定と XML の変化](#ch53-screen-verify-47-01-e-section)、[4.5.1 Server Authentication を持つ NPS サーバー証明書の確認](#ch53-screen-verify-47-05-a-section)

<a id="ch53-peap-teap" name="ch53-peap-teap"></a>

### 2.5 PEAP、TEAP とパスワードによる認証

PEAP は TLS トンネルの内側に EAP を包む方式です。内側に EAP-MSCHAPv2 を使えばパスワードベース、内側に EAP-TLS を使えば証明書ベースとなります。PEAP という名称だけでは、クライアントの認証資格情報と保護の全体は決まりません [[1]](#ch53-ref-1)。

PEAP-EAP-MSCHAPv2 はパスワードを使う構成で利用されてきました [[2]](#ch53-ref-2)。MSCHAPv2 に基づく接続は NT LAN Manager（NTLM）、特に NTLMv1 と同様の攻撃を受けるおそれがあるため、高い保証が必要な構成では、この方式を選ぶ理由を文書に残してください。Windows 11 Enterprise 22H2（ビルド 22621）以降や Windows Server 2025（DC 以外のドメイン参加サーバー）などで Credential Guard が有効になると、サインイン資格情報を再利用する接続ができなくなります。対象は、内側が EAP-MSCHAPv2 で `UseWinLogonCredentials` が `true` のプロファイル（[4.3.1節](#ch53-screen-verify-47-02-a-section)）などです。手動で都度入力する接続は可能ですが、資格情報の保存はできません [[23]](#ch53-ref-23)。192-bit mode で許されるのは証明書を用いる EAP-TLS だけです [[1]](#ch53-ref-1)。

MSCHAPv2 によるシングルサインオンには、2026年に既定の変更も加わりました。対象は KB5066470 の適用対象である Windows 11 24H2・25H2・26H1・26H2 と Windows Server 2025 です[[13]](#ch53-ref-13)。2026年10月13日以降のセキュリティ更新を適用し、Credential Guard が無効で、レジストリ `HKLM\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0` の `BlockNtlmv1SSO` が未設定の場合、内部の既定が監査（0）から強制（1）に変わります。更新はこのレジストリ値を作成・変更しません。強制では、NTLMv1 から導かれるシングルサインオンの資格情報の要求が拒否され、`Microsoft-Windows-NTLM/Operational` ログにイベント 4025 が記録されます（監査では許可したうえで 4024 を記録します）。影響を受けるのは、ドメインに参加した端末で、PEAP-MSCHAPv2 や EAP-MSCHAPv2 の接続にサインインの資格情報を自動で使う構成（Wi-Fi、有線、VPN）です。利用者が資格情報を入力する接続は、強制でも使えます。Credential Guard を有効にした端末は、この既定変更の対象ではありません。値を 0 にすれば一時的に許可できますが、NTLMv1 由来の資格情報を許すことになるため、対象範囲と期間を限って運用します [[13]](#ch53-ref-13)。

サーバー証明書検証を無効にした PEAP は、利用者が資格情報を不正なサーバーへ送ってしまうおそれがあります。AP の SSID を知っていることや、接続画面で「企業 Wi-Fi」と見えることはサーバーの本人確認ではありません。未承認 CA やサーバーを利用者が許可するプロンプトも、運用上の回避経路になり得ます。このため、利用者に新しいサーバーを承認させない設定（`Don't ask user to authorize new servers or trusted CAs`）で、利用者が攻撃者のサーバーを誤って信頼することを防ぎます [[1]](#ch53-ref-1)。

TEAP は TLS トンネル内で複数の認証を結び付ける EAP chaining を可能にします。ユーザーとコンピューターを同じ認証セッションで扱う設計に有用ですが、Windows クライアントが TEAP を使えることと、Windows NPS が TEAP サーバーとして処理できることは別です。TEAP のクライアント側の対応は Windows 10 2004（ビルド19041）と Windows Server 2022 からであり、NPS は TEAP も EAP-TTLS もサーバー側でサポートしません [[1]](#ch53-ref-1)。プロファイルで選べる方式と、NPS の一覧にある方式の重なりを[図53-7](#figure-53-wireless-policy-08)で比較します。

<a id="figure-53-wireless-policy-08" name="figure-53-wireless-policy-08"></a>

![図53-7 選べる EAP 方式と、NPS の一覧にある方式](../images/53-wireless-policy-08.png)

**図53-7**　選べる EAP 方式と、NPS の一覧にある方式

[図53-7](#figure-53-wireless-policy-08)では、プロファイルで選べる 7方式のうち 5方式は NPS の一覧に含まれず、そのうち TEAP と EAP-TTLS は NPS がサーバー側でサポートしていません。双方で共通して使えるのは EAP-TLS と PEAP の 2方式です。反対に、パスワードで認証する EAP-MSCHAPv2 は NPS の一覧にだけあり、プロファイル側の一覧には現れません。したがって、プロファイルで選べる方式は 7つ、NPS の一覧にある方式は 3つという非対称な関係になります。

Windows Server 2019 以前の UI では、TEAP を構成できませんでした [[1]](#ch53-ref-1)。Windows Server 2025 の管理 UI に TEAP の選択肢があり、XML を扱えても、NPS が TEAP を終端できるわけではありません。TEAP を使うなら、サーバー側で TEAP を支える別の RADIUS 製品が必要になり、その製品と Windows クライアントの相互運用を確認します。

EAP の外側 ID を匿名化する ID privacy は、サーバー認証前に利用者の恒久的な名前を無線上へ明示することを減らすための設定です。たとえば匿名 ID に `anonymous` を入れると、`alice@example` は `anonymous@example` として、空にすると `@example` として送られます [[1]](#ch53-ref-1)。外側 ID を匿名にしても、内側で誰を認証し、NPS が誰を承認するかは変わりません。また、外側 ID の realm（`@` より後の部分）は、接続要求ポリシーが転送先を決めるのに使われます [[6]](#ch53-ref-6)。外側 ID、内側 ID、証明書の主体、AD の対応アカウントをそれぞれ確かめると、realm による RADIUS 転送と認証の不一致を切り分けられます。

さらに詳しく：[3.4 TLS 1.3 と NPS の対応](#ch53-nps-tls13)、[3.5 設定値・既定値・上限の一覧](#ch53-settings-defaults)

<a id="ch53-observe-blockntlmv1sso" name="ch53-observe-blockntlmv1sso"></a>

#### 2.5.1 BlockNtlmv1SSO 設定と OS ビルド・NTLM イベントの表示

2026年10月更新以降の PEAP-MSCHAPv2 の SSO 接続に影響する `MSV1_0\BlockNtlmv1SSO` レジストリ値、OS ビルド・最新更新プログラム、および `Microsoft-Windows-NTLM/Operational` のイベント 4024（監査）・4025（強制拒否）の有無は、イベントビューアーと PowerShell で表示できます。

イベントビューアー（`eventvwr.msc`）では、左ペインの `Applications and Services Logs`（アプリケーションとサービスログ）→ `Microsoft` → `Windows` → `NTLM` → `Operational` を開き、`Filter Current Log...`（現在のログをフィルター）でイベント ID `4024,4025` を指定すると確認できます。PowerShell でレジストリ値と OS ビルドをあわせて見る場合は、次のコマンドを実行します。

```powershell
$v = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0' -Name BlockNtlmv1SSO -ErrorAction SilentlyContinue
"BlockNtlmv1SSO: $(if($v){$v.BlockNtlmv1SSO}else{'(not set)'})"
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' | Select-Object ProductName,CurrentBuild,UBR | Format-List
Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 3 HotFixID,InstalledOn | Format-Table -AutoSize
$ev = Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-NTLM/Operational'; Id=4024,4025} -MaxEvents 5 -ErrorAction SilentlyContinue
"NTLM 4024/4025 count: $(@($ev).Count)"
```

<a id="ch53-screen-verify-47-09" name="ch53-screen-verify-47-09"></a>

![画面53-3 BlockNtlmv1SSO 未設定状態・OS ビルド 26300・NTLM 4024/4025 件数](../images/captures/VERIFY-53-09.png)

**画面53-3**　BlockNtlmv1SSO 未設定状態・OS ビルド 26300・NTLM 4024/4025 件数

[画面53-3](#ch53-screen-verify-47-09)では、`BlockNtlmv1SSO` は `(not set)` であり、更新適用済みの `CurrentBuild : 26300`（`UBR : 9974`）上で `NTLM 4024/4025 count: 0` となっています。なお、レジストリ `CurrentVersion` の `ProductName` は、互換性維持のため Windows 11 でも `Windows 10 Enterprise` と出力されます。Windows 11 24H2 以降かどうかは、`CurrentBuild` が `26100` 以上かで判別します。2026年10月以降の更新を適用した端末で PEAP-MSCHAPv2 の自動サインインが突然拒否される場合は、この `Microsoft-Windows-NTLM/Operational` ログにイベント `4025` が記録されていないかを最初に確かめます [[13]](#ch53-ref-13)。

| `BlockNtlmv1SSO` の設定（2026年10月更新以降・Credential Guard 無効時） | PEAP-MSCHAPv2 SSO の動作 | 記録される NTLM イベント（`Microsoft-Windows-NTLM/Operational`） |
| --- | --- | --- |
| `0`（監査・一時許可） | NTLMv1 派生 SSO 要求を許可する | イベント `4024`（監査記録） |
| 未設定または `1`（強制・既定） | NTLMv1 派生 SSO 要求を拒否する（利用者による手動入力は可） | イベント `4025`（ブロック記録） |

試験用の環境で `0` へ一時的に切り替える場合は、`New-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0' -Name BlockNtlmv1SSO -PropertyType DWord -Value 0 -Force` を使い、試験後は `Remove-ItemProperty` で値を削除して既定へ戻します。

実機で確かめる：[4.6.1 GPO プロファイルと NPS で選択できる EAP 方式の比較](#ch53-screen-verify-47-06-a-section)

<a id="ch53-machine-user-auth" name="ch53-machine-user-auth"></a>

### 2.6 コンピューター認証、ユーザー認証、サインイン

コンピューター認証は、ユーザーがサインインしていない時点で、端末の資格情報または証明書を使ってネットワークへアクセスします。起動時 GPO の取得、ユーザーのドメインサインイン、グループポリシーによるソフトウェアのインストール（[GPSI](../GLOSSARY.md#term-gpsi)。[第49章 2.2節](49-software-installation.md#ch49-assignment-publication)）、証明書の自動登録は、いずれもサインイン前にネットワークを必要とするので、コンピューター認証が欠かせません。ユーザー認証だけにすると、サインイン前の DC 通信が使えない構成になることがあります。その場合、コンピューターの起動時の GPO や、初めてサインインするユーザーの認証が DC に届きません。

ユーザー認証はサインインしたユーザーの資格情報とグループ条件を使います。認証モードには、`User or computer`、`Computer`、`User`、`Guest` の4つがあり、既定は `User or computer`（XML では `machineOrUser`）です [[1]](#ch53-ref-1)。`machineOrUser` などのモードでは、サインイン前後で認証主体が変わります。NPS 側のポリシーが許可する主体（コンピューターだけか、ユーザーも許可するか）と、端末の EAP 設定が使う主体は、一致させておきます。食い違うと、端末が使う主体を NPS が承認せず、認証が拒否されます。サインインの前後で認証主体が切り替わる様子を[図53-8](#figure-53-wireless-policy-09)に示します。

<a id="figure-53-wireless-policy-09" name="figure-53-wireless-policy-09"></a>

![図53-8 サインインの前後で変わる認証の主体](../images/53-wireless-policy-09.png)

**図53-8**　サインインの前後で変わる認証の主体

[図53-8](#figure-53-wireless-policy-09)では、サインイン前は端末の資格情報やコンピューター証明書によるコンピューター認証でネットワークへ接続します。この段階では、起動時の GPO 適用、ドメインサインイン、GPSI、証明書の自動登録などにネットワーク到達性が必要です。サインイン後はユーザーの資格情報とグループ条件を使うユーザー認証へ切り替わり得ます。AP が認証主体ごとに異なる VLAN を適用する構成では、この切り替えによって IP アドレス、DNS、既存の接続、DC 到達性が変化します。

プロファイルには、`This network uses different VLAN for authentication with machine and user credentials` の設定があり、ユーザー別の VLAN を指定できます [[1]](#ch53-ref-1)。認証成功後のネットワーク切り替えでサインインが遅れる場合、EAP の成功と後段の IP ネットワークを分けて調べます。

シングルサインオン（SSO）の設定は、ユーザーサインインの直前または直後に認証を行うタイミング、接続を待つ最大の時間（既定は10秒）、追加のダイアログの許可（既定は不可）、ユーザー別 VLAN などを扱います。SSO は既定でオフです [[1]](#ch53-ref-1)。この設定は認証を行うタイミングを決めるもので、サインイン資格情報を自動で使う動作（[2.5節](#ch53-peap-teap)）は別に決まります。うまくいかないときは、端末の資格情報がまだ利用できない時点、証明書が選べない時点、ネットワークが準備できていない時点のどこで止まったかを、WLAN-AutoConfig のログで確かめます [[10]](#ch53-ref-10)。

初回導入では、企業 Wi-Fi へ接続する前にプロファイルと証明書をそろえる必要があります。そのためには、証明書サービスへ最初に到達する手段を設計します。ドメインに参加していない端末を無線で使い始める方法として、IT 担当者が有線でドメインに参加させてから利用者に渡す方法と、利用者が IT 担当者の手順に従って一時的なブートストラップ用の無線プロファイルを構成し、無線でドメインに参加する方法もあります [[19]](#ch53-ref-19)。いずれも認証前のネットワークを一般業務ネットワークと同じ信頼にしないこと、信頼ルートと秘密鍵の配布を安全にすることが条件になります。

さらに詳しく：[3.2節](#ch53-windows11-validation)、[3.5 設定値・既定値・上限の一覧](#ch53-settings-defaults)

実機で確かめる：[4.7.1 Authentication Mode の切り替えによるプロファイル XML の差分](#ch53-screen-verify-47-07-a-section)

<a id="ch53-nps-policy" name="ch53-nps-policy"></a>

### 2.7 NPS の役割と設置上の制約

NPS は RADIUS サーバー、RADIUS プロキシ、Accounting を組み合わせて構成できます。AD DS またはローカルのセキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）を使い、認証されたユーザーやコンピューターについてネットワークポリシーでアクセスを承認します。NPS を DC と同じサーバーに置く必要はなく、役割と可用性に応じて配置を設計します [[3]](#ch53-ref-3)。

接続要求ポリシーはどの要求をどこで処理するかを決め、ネットワークポリシーはアクセス承認の条件と制約を決めます。転送するポリシーに合った要求はリモート RADIUS サーバーグループへ送られ、NPS はそこでは認証しません [[6]](#ch53-ref-6)。異なるドメインや RADIUS サーバーへ転送する場合、プロキシの realm 判定、転送先、共有秘密、信頼、証明書の名前が関係します。NPS が要求を受けたことだけで、そこで認証したとは限りません。要求を受けた NPS が転送しただけなら、実際に認証したサーバーのログを見る必要があります。

NPAS の役割は、Standard/Datacenter の Desktop Experience で利用でき、Server Core では利用できません。サーバーの OS のエディションだけでなくインストールオプションを確認します。Network Access Protection（NAP）、Health Registration Authority（HRA）、Host Credential Authorization Protocol（HCAP）は Windows Server 2016 以降では提供されないので、旧 Internet Authentication Service（IAS）と NAP の説明は、現行の NPS には当てはまりません [[3]](#ch53-ref-3)。

RADIUS 認証と Accounting は別の通信で、ポートも別です（認証は UDP 1812、Accounting は UDP 1813。[4.8節](#ch53-wireless-diagnostics)）。そのため、認証成功の Access-Accept だけでは、Accounting の Start/Stop や記録が成功したことまで証明しません。監査を必要とする組織では、NPS のログ保存、SQL またはファイル、AP 側の Accounting 設定、時間同期、個人情報の閲覧制御を確認します。

AP と NPS 間の共有秘密（RADIUS クライアント登録の `Shared secret`。[4.4.1節](#ch53-screen-verify-47-04-a-section)）は、AP を RADIUS クライアントとして信頼するための材料であり、EAP-TLS のクライアント秘密鍵とは別です。AP の RADIUS 登録と共有秘密が間違っている場合、NPS が AP からの要求を受け付けないので、ユーザー証明書を何度発行しても解決しません。端末は証明書で認証されるため、AP の登録の管理と端末の証明書認証は別の管理です。

複数の NPS を用いる場合は、すべての NPS で証明書名、信頼、ネットワークポリシー、RADIUS クライアント登録をそろえます。同じサーバーのコンピューター個人ストアに条件を満たす証明書が複数存在することもあるため（[4.5.1節](#ch53-screen-verify-47-05-a-section)）、各 NPS のネットワークポリシーにある EAP のプロパティで実際に選択されている証明書を確かめます [[10]](#ch53-ref-10)。1台で成功しても、障害で別の NPS に切り替わったときに、その NPS の名前や EAP 条件が異なると、接続できなくなります。

さらに詳しく：[3.4 TLS 1.3 と NPS の対応](#ch53-nps-tls13)、[3.5 設定値・既定値・上限の一覧](#ch53-settings-defaults)

<a id="ch53-observe-nps-feature-and-auditpol" name="ch53-observe-nps-feature-and-auditpol"></a>

#### 2.7.1 NPAS 機能状態と NPS 監査サブカテゴリの表示

サーバー上の `NPAS`（Network Policy and Access Services）役割の導入状態と、イベント 6272・6273 の記録を制御する監査サブカテゴリ `Network Policy Server` の設定は、次のコマンドで表示できます（ログの読み方は[4.8節](#ch53-wireless-diagnostics)）。

```powershell
Get-WindowsFeature NPAS | Select-Object Name,DisplayName,InstallState | Format-Table -AutoSize
# サブカテゴリ GUID で指定（英語版 OS の 'Network Policy Server' と同じで言語非依存）
auditpol /get /subcategory:'{0CCE9243-69AE-11D9-BED3-505054503030}'
```

<a id="ch53-screen-verify-47-12" name="ch53-screen-verify-47-12"></a>

![画面53-4 Get-WindowsFeature NPAS と auditpol Network Policy Server 設定](../images/captures/VERIFY-53-12.png)

**画面53-4**　Get-WindowsFeature NPAS と auditpol Network Policy Server 設定

[画面53-4](#ch53-screen-verify-47-12)の `Get-WindowsFeature NPAS` 出力では、`NPAS` が未導入（`InstallState : Available`）の状態が確認できます（NPS として構成する Desktop Experience サーバーでは `Install-WindowsFeature NPAS -IncludeManagementTools` で導入すると `Installed` になります [[7]](#ch53-ref-7)）。続く `auditpol` の結果では、`Logon/Logoff` 配下の `Network Policy Server` サブカテゴリが既定で `Success and Failure` になっており、NPS 稼働時に許可（6272）と拒否（6273）の双方が Security ログへ記録される設定であることが確認できます [[10]](#ch53-ref-10)。コード例では OS の表示言語によらず動作するよう、サブカテゴリの Globally Unique Identifier（GUID）を指定しています。イベントが出ない場合は、GPO の詳細な監査ポリシー構成で上書きされていないかを確かめます。

| `Network Policy Server` 監査設定 | Security ログ（イベントビューアー）への記録 | 障害切り分けへの影響 |
| --- | --- | --- |
| `Success and Failure`（オン・既定） | 許可は `6272`、拒否は `6273` が記録される | 一致したポリシー名と `Reason Code` を即座に追える |
| `No Auditing`（オフ） | NPS が認証を処理しても `6272`／`6273` が記録されない | 拒否原因がログから追えなくなるため、`auditpol /set /subcategory:"{0CCE9243-69AE-11D9-BED3-505054503030}" /success:enable /failure:enable`（または GPO の[高度な監査ポリシー](../GLOSSARY.md#term-advanced-audit-policy)）で有効に戻す |

実機で確かめる：[4.4.1 NPS の RADIUS クライアント・接続要求ポリシー・ネットワーク ポリシー](#ch53-screen-verify-47-04-a-section)、[4.8 無線接続が止まった段階を確認する](#ch53-wireless-diagnostics)

<a id="ch53-wireless-rollout" name="ch53-wireless-rollout"></a>

### 2.8 配布と認証の更新を段階的に進める

ここまでの条件は、証明書、プロファイル、NPS、AP がそろって初めて満たされます。CA の更新や EAP 方式の変更では、それらを変える順序が結果を左右します。

更新では、まずクライアントへ必要な信頼と対応プロファイルを配り、次に NPS と AP の設定を代表環境で試し、旧方式を撤去する順序を定義します。この順序でないと、まだネットワークへ入れない端末へ新しい GPO を取得させるという循環依存を作ってしまいます。

検証は、新規端末、既存端末、サインイン前、サインイン後、移動、VPN または閉域、異なる NIC とドライバーを含めます。コンピューター証明書の期限とユーザー証明書の期限、NPS サーバー証明書の更新は、別に記録します。全部を「Wi-Fi 証明書」とまとめると、更新の責任が曖昧になるためです。

切替後は、期待する EAP 方式とサーバー本人を認証し、正しい VLAN と IP 設定が適用され、DC と業務先へ到達し、許可されない端末は拒否されることを確認します。成功する端末だけで検証すると、弱いフォールバックや利用者の手動信頼による回避が見逃されます。

NPS のネットワークポリシーに割り当てた EAP のサーバー証明書は、期限が切れても自動では差し替わりません。証明書の自動登録を構成していない NPS では、更新後に、証明書を使うネットワークポリシーごとに EAP のプロパティで新しい証明書を選び直し、IAS サービスを再起動します。差し替えるまで、そのポリシーを使う端末は認証できません [[22]](#ch53-ref-22)。

さらに詳しく：[3.2節](#ch53-windows11-validation)、[3.3 初回の信頼と TOD](#ch53-initial-trust)

実機で確かめる：[4.8 無線接続が止まった段階を確認する](#ch53-wireless-diagnostics)

<a id="ch53-observations" name="ch53-observations"></a>

### 2.9 状態の確認に使う値とコマンド

無線ネットワークポリシーの適用状態や 802.1X 認証の成否を切り分ける際は、端末の WLAN プロファイル・サービス状態、NPS のポート待ち受け、クライアントと NPS のイベントログを組み合わせて確認します。主な値と確認手段は次のとおりです。

| 値・状態 | 意味 | 確認方法・コマンド | 関連する節 |
| --- | --- | --- | --- |
| `WlanSvc` と無線 NIC の状態 | GPO 配布プロファイルを適用できる無線アダプターとサービスの稼働状態 | `Get-NetAdapter`、`Get-Service WlanSvc`、`netsh wlan show profiles` | [2.1.1節](#ch53-observe-wlan-adapter-service)、[4.2.1節](#ch53-screen-verify-47-01-a-section) |
| `ServerNames`・`TrustedRootCA`・`authMode` | サーバー証明書検証条件とサインイン前後の認証主体（`machineOrUser`／`machine`／`user`） | 書き出した WLAN XML（`Select-String`）、GPO プロファイル > Security | [2.2節](#ch53-wlan-profile-delivery)、[4.3.2節](#ch53-screen-verify-47-01-e-section)、[4.7.1節](#ch53-screen-verify-47-07-a-section) |
| `BlockNtlmv1SSO` と NTLM イベント `4024`／`4025` | 2026年10月更新以降の PEAP-MSCHAPv2 の NTLMv1 派生 SSO 拒否状態 | `HKLM:\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0\BlockNtlmv1SSO`、`Microsoft-Windows-NTLM/Operational` | [2.5.1節](#ch53-observe-blockntlmv1sso) |
| RADIUS の待ち受けポートと NPAS 監査 | NPS（`IAS`）の UDP `1812`・`1813`（旧 `1645`・`1646`）待ち受けと監査設定 | `Get-NetUDPEndpoint`、`auditpol /get`、NPS > Ports | [2.7.1節](#ch53-observe-nps-feature-and-auditpol)、[4.8節](#ch53-wireless-diagnostics) |
| イベント `6272`／`6273` と `WLAN-AutoConfig/Operational` | NPS の許可・拒否（`Reason Code`）と端末側で止まった段階（`8001`/`8002`・`12011`〜`12014`） | NPS の Security ログ、クライアントの `WLAN-AutoConfig/Operational` | [4.8節](#ch53-wireless-diagnostics) |

<a id="ch53-details" name="ch53-details"></a>

## 3. 詳細：無線ネットワークポリシーと 802.1X 認証を支える内部の構造と動作

<a id="ch53-wpa-compatibility" name="ch53-wpa-compatibility"></a>

### 3.1 WPA2/WPA3 と無線機器の対応

前提：[2.1 無線ポリシーとネットワーク認証の境界](#ch53-policy-auth-boundary)、[2.3 無線の接続と 802.1X 認証の構成](#ch53-dot1x-flow)

WPA3 は無線リンクの認証・暗号化の要件であり、EAP は 802.1X の認証方式です。WPA3-Enterprise は、EAP と NPS を使う企業向けの方式で、XML では `WPA3ENT` と書きます [[11]](#ch53-ref-11)。192-bit mode は `WPA3ENT192` で、古い `WPA3` の値は非推奨（`WPA3ENT192` と同義）です [[11]](#ch53-ref-11)。WPA3-Personal は、事前共有秘密と SAE（Simultaneous Authentication of Equals。パスワードに基づく鍵交換）を使う方式で、XML では `WPA3SAE` と書きます。NPS のユーザー認証とは別の仕組みです。

WPA3-Enterprise 192-bit mode は、通常の WPA3-Enterprise より厳しい要求があります。192-bit mode では EAP-TLS が必要で、TLS の暗号スイート、AES-256、P-384、SHA-384、RSA を使う場合の鍵長などに追加の制約があります。Windows が対応する暗号スイートも、`TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384` と `TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384` だけに限られます [[1]](#ch53-ref-1)。

OS が WPA3 をサポートするだけでは接続できません。WPA3 の接続は、NIC、ドライバー、ファームウェア、AP または無線コントローラー、管理フレーム保護、設定された暗号方式、RADIUS と証明書の能力がそろって初めて成立するためです。OS のバージョンだけで判断せず、これらを合わせて確認します。Server 2025 という OS 名だけで、すべての USB 無線アダプターが WPA3-Enterprise 192-bit に対応するとは限りません。

WPA3-Enterprise と 192-bit mode は、Windows 10 バージョン 2004、Windows Server 2022 以降で利用可能になりました。Windows 11 では、WPA3-Enterprise が独立した認証方式として扱われます。これはクライアントの機能対応であり、NPS のすべての EAP 方式対応を拡張するものではありません [[1]](#ch53-ref-1)。

証明書の鍵を強くするだけでは不十分です。TLS 暗号提案、AP の Enterprise 設定、無線ドライバーの実装、サーバー証明書の署名と鍵、クライアント証明書選択のどれか1つでもそろわなければ、192-bit の接続は成立しません。通常の WPA3 で成功する端末が192-bit でも成功するとは限らないので、別に検証します。

WEP と初期の WPA は 802.11i が策定された時期の方式です [[2]](#ch53-ref-2)。現在の企業ネットワークでは WEP を採用しません。古い端末との互換性のため弱い方式を残す場合は、信頼された企業 SSID から隔離し、廃止時期を決めます。同じ SSID に混在させると、弱い方式を許す構成になってしまうためです。

実機で確かめる：[4.2.1 GPO の無線プロファイル設定（Connection・Security・Advanced）](#ch53-screen-verify-47-01-a-section)

<a id="ch53-windows11-validation" name="ch53-windows11-validation"></a>

### 3.2 Windows 11 でのサーバー証明書の検証の変化

前提：[2.2 GPO から WLAN プロファイルが届くまで](#ch53-wlan-profile-delivery)、[2.4 EAP-TLS の証明書検証](#ch53-eap-tls-validation)

[2.4節](#ch53-eap-tls-validation)の基本検証に加え、Windows 11 に付属する（first-party）EAP 方式は Wi-Fi だけでなく Ethernet と VPN でもサーバー証明書を一貫して検証するため、Windows 10 で成功していたプロファイルが更新後に失敗することがあります。Windows 11 がサーバー証明書を信頼するのは、次のどちらかの条件を満たすときです[[4]](#ch53-ref-4)。

1. サーバー証明書の thumbprint がプロファイルに保存されていること。
2. 証明書のチェーンが信頼され（認証モードに応じてコンピューターまたはユーザーの信頼されたルート証明機関ストアで検証されます）、かつルート証明書の thumbprint がプロファイルに指定されていること。さらに、推奨設定であるサーバー名の検証を有効にしている場合は、証明書のサーバー名もプロファイルの指定と一致していること。

Windows 10 では、特定条件でルート証明書が OS の信頼ストアにあるだけで PEAP や EAP-TLS の検証に成功した場合があります。Windows 11 へ更新して継続的に失敗するときは、多くの場合、プロファイルにルートの thumbprint を指定すると解消します [[4]](#ch53-ref-4)。信頼ストアの証明書を何度入れ直しても、プロファイル側の条件不足は解決しません。[画面53-6b](#ch53-screen-verify-47-02-b)の既定のプロファイルはルートの指定が空の状態であり、[画面53-8](#ch53-screen-verify-47-02-c)はルートとサーバー名を指定した状態です。

事前のプロファイルがない場合や、プロファイルで確認を有効にしている場合、初回に利用者が確認画面でサーバーを受け入れると、サーバー証明書の thumbprint がプロファイルへ加わります [[4]](#ch53-ref-4)。そのため、試験端末だけ過去に手動承認して成功し、初めて使う本番端末で失敗するという差が生じ得ます。試験の結果は、手動承認で thumbprint が加わったプロファイルと、管理された配布設定のプロファイルとを分けて評価します。信頼の判定条件と初回の確認画面の関係を[図53-9](#figure-53-wireless-policy-10)に示します。

<a id="figure-53-wireless-policy-10" name="figure-53-wireless-policy-10"></a>

![図53-9 Windows 11 がサーバー証明書を信頼する条件](../images/53-wireless-policy-10.png)

**図53-9**　Windows 11 がサーバー証明書を信頼する条件

[図53-9](#figure-53-wireless-policy-10)の判定手順では、Windows 11 はまずサーバー証明書の thumbprint がプロファイルに登録されているかを調べ、一致すればそのまま信頼します。登録がなければ証明書チェーンとルートの条件を検証し、合致すれば信頼します。どちらも満たさない場合、事前のプロファイルがない構成や確認を有効にしている構成では初回の確認画面が表示され、利用者が受け入れると thumbprint がプロファイルへ追加されます。Windows 11 へ更新したあとも失敗が続く場合は、プロファイルにルート証明書の thumbprint を指定すると解消することが多くあります。

Windows 11 21H2（ビルド 22000）のサーバー名一致は大文字小文字を区別し、22H2（ビルド 22621）では区別しない動作に戻りました。このように、バージョンと更新によって動作が変わるので、バージョンと更新を記録します。移行検証では証明書名と配布したプロファイルの文字列を比較します [[4]](#ch53-ref-4)。

証明書の SAN に DNS 名があれば、Windows は DNS 名の一致を調べるときにサブジェクトのコモンネーム（Common Name、CN）を使いません。ワイルドカードについては、Windows 11 では CN にワイルドカード（`*`）を含むサーバー証明書であっても、それだけでは即座に拒否されなくなりました。SAN の DNS 名のワイルドカードは以前から使えます [[4]](#ch53-ref-4)。いずれの場合も、チェーンの信頼とプロファイルの条件は、同じく必要です。ワイルドカードを使えることと、安全であることは別です。企業の NPS 名は、ワイルドカードを使わず限定します。

実機で確かめる：[4.3.2 PEAP のサーバー名・信頼ルート指定と XML の変化](#ch53-screen-verify-47-01-e-section)

<a id="ch53-initial-trust" name="ch53-initial-trust"></a>

### 3.3 初回の信頼と TOD

前提：[2.4 EAP-TLS の証明書検証](#ch53-eap-tls-validation)、[3.2節](#ch53-windows11-validation)

WPA3-Enterprise では、サーバー証明書の検証に失敗すると EAP のフェーズ 2 に進みません。事前に構成したプロファイルでプロンプトが抑止されていなければ、Windows クライアントは証明書を信頼できないときに確認画面を出し、接続を続けるかを利用者に尋ねます。この確認の仕組みが User Override of Server Certificate（UOSC）です。事前に構成したプロファイルのない端末で UOSC を無効にするのが TOD です。TOD はサーバー証明書の Certificate Policies 拡張に指定する方針で、通常の GPO のサーバー名検証を代替する万能設定ではありません [[4]](#ch53-ref-4)。

TOD-STRICT（OID `1.3.6.1.4.1.40808.1.3.1`）では、サーバー証明書を信頼できなければ、利用者への承認プロンプトを出さず、認証を失敗させます。TOD-TOFU（Trust On First Use、OID `1.3.6.1.4.1.40808.1.3.2`）では、最初の接続だけ利用者が承認でき、受け入れるとサーバー証明書がプロファイルに加わり、以降は信頼されていることを求めて再び尋ねません [[4]](#ch53-ref-4)。Trust On First Use（TOFU）は最初に出会ったものを自動的に正しい企業サーバーと証明する機構ではありません。

企業の管理端末では、必要な CA、NPS 名、プロファイルを事前に配布し、利用者が接続のたびに未承認サーバーを許可しないようにする設計が必要です。初回のプロンプトに頼る方式では、最初の接続先が同じ SSID の不正 AP だった場合に、その不正なサーバーを受け入れてしまうおそれが残ります。

サーバー証明書を更新する場合、直接 thumbprint で承認した履歴を持つ端末と、CA・名前条件で管理されたプロファイルの端末で、挙動が分かれます。前者は thumbprint が変わった新しい証明書を信頼できず、旧証明書へ初回信頼した端末だけ失敗します。この問題を避けるため、更新試験は新規端末と既存端末、承認履歴のあるプロファイルと管理済みプロファイルで行います。

実機で確かめる：[4.3.2 PEAP のサーバー名・信頼ルート指定と XML の変化](#ch53-screen-verify-47-01-e-section)

<a id="ch53-nps-tls13" name="ch53-nps-tls13"></a>

### 3.4 TLS 1.3 と NPS の対応

前提：[2.4 EAP-TLS の証明書検証](#ch53-eap-tls-validation)、[2.5 PEAP、TEAP とパスワードによる認証](#ch53-peap-teap)、[2.7 NPS の役割と設置上の制約](#ch53-nps-policy)

Windows 11 は TLS 1.3 を既定で有効にし、EAP-TLS は TLS 1.3 を使います。PEAP と EAP-TTLS は、22H2 から既定で TLS 1.3 を使います。一方、NPS は現時点で TLS 1.3 をサポートしません [[4]](#ch53-ref-4)。クライアントが TLS 1.3 に対応していても、NPS との認証が TLS 1.3 になるわけではありません。

相手の RADIUS サーバーが TLS 1.3 を正しく支えない場合、提案と実際の認証が失敗することがあります。古い第三者製の RADIUS サーバーが、TLS 1.3 への対応を誤って広告していることがあり、その場合は RADIUS 側を更新するか、TLS 1.3 を無効にします [[4]](#ch53-ref-4)。企業の無線接続が失敗したとき、OS 全体の TLS を安易に弱める前に、EAP と相手製品の組み合わせを特定します。

Windows の EAP は、TLS 1.3 を使うときのセッションの再開（session resumption）を現時点でサポートしておらず、Windows クライアントは常に完全な認証（full authentication）を行います [[4]](#ch53-ref-4)。そのため、ローミングや再接続のたびに完全な認証が必要になり、旧 PEAP の fast reconnect よりラウンドトリップが増えることがあります。

WPA3-Enterprise 192-bit の暗号条件と、NPS で交渉できる TLS のバージョンは別の確認です。192-bit モードの仕様に TLS 1.3 の記述があっても、Server 2025 の NPS が TLS 1.3 に対応するという意味にはなりません。実際の OS、RADIUS、証明書、暗号提案の組み合わせで確かめます。

<a id="ch53-settings-defaults" name="ch53-settings-defaults"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.2 GPO から WLAN プロファイルが届くまで](#ch53-wlan-profile-delivery)、[2.6 コンピューター認証、ユーザー認証、サインイン](#ch53-machine-user-auth)、[3.2節](#ch53-windows11-validation)、[3.3 初回の信頼と TOD](#ch53-initial-trust)

無線プロファイル（802.1X／EAP）、証明書 OID、および NPS の動作を左右する主な設定値と既定値は次の表のとおりです。[[1]](#ch53-ref-1)[[3]](#ch53-ref-3)[[4]](#ch53-ref-4)[[7]](#ch53-ref-7)[[8]](#ch53-ref-8)[[10]](#ch53-ref-10)[[13]](#ch53-ref-13)

| 項目 | 場所・要素名 | 既定値・代表的な値 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| AD DS 無線ポリシークラス（現行） | スキーマクラス | `ms-net-ieee-80211-GroupPolicy`（設定は `ms-net-ieee-80211-GP-PolicyData`、識別子は `ms-net-ieee-80211-GP-PolicyGUID`）[[12]](#ch53-ref-12)[[14]](#ch53-ref-14)[[15]](#ch53-ref-15) | [2.2節](#ch53-wlan-profile-delivery) | [2.2.1節](#ch53-observe-wireless-policy-schema) |
| AD DS 無線ポリシークラス（Windows Server 2003 世代） | スキーマクラス | `ms-ieee-80211-Policy`（設定は `msieee80211-Data`）[[12]](#ch53-ref-12)[[16]](#ch53-ref-16) | [2.2節](#ch53-wlan-profile-delivery) | [2.2.1節](#ch53-observe-wireless-policy-schema) |
| 802.1X 認証モード | `OneX` > `authMode` | 既定：`machineOrUser`（`User or computer`）。ほか `machine`・`user`・`guest` の 4値 [[1]](#ch53-ref-1) | [2.6節](#ch53-machine-user-auth) | [4.7.1節](#ch53-screen-verify-47-07-a-section) |
| 802.1X タイマー・失敗回数 | `OneX`（`Enforce advanced 802.1X settings` 有効時） | 失敗回数 `1`、`maxStart` `3`、`startPeriod` `5` 秒、`heldPeriod` `1` 秒、`authPeriod` `18` 秒。SSO 最大待機既定 `10` 秒 [[1]](#ch53-ref-1) | [2.6節](#ch53-machine-user-auth) | [4.2.1節](#ch53-screen-verify-47-01-a-section) |
| PMK キャッシュ | `PMKCacheMode` / `PMKCacheTTL` / `PMKCacheSize` | `enabled` / `720` 分 / `128` エントリ（高速ローミング用）[[1]](#ch53-ref-1) | [2.1節](#ch53-policy-auth-boundary) | [4.2.1節](#ch53-screen-verify-47-01-a-section)、[4.3.1節](#ch53-screen-verify-47-02-a-section) |
| 主な EAP Type 番号 | `EapMethod` > `Type` | `13`（EAP-TLS）、`25`（PEAP）、`26`（EAP-MSCHAPv2）、`55`（TEAP）。NPS がサーバー側で終端できるのは `13`・`25`・`26` のみ [[1]](#ch53-ref-1) | [2.5節](#ch53-peap-teap) | [4.3.1節](#ch53-screen-verify-47-02-a-section)、[4.6.1節](#ch53-screen-verify-47-06-a-section) |
| 証明書 EKU と TOD ポリシー OID | サーバー／クライアント証明書 | Server Auth `1.3.6.1.5.5.7.3.1`、Client Auth `1.3.6.1.5.5.7.3.2`、SID 拡張 `1.3.6.1.4.1.311.25.2`、TOD-STRICT `1.3.6.1.4.1.40808.1.3.1`、TOD-TOFU `1.3.6.1.4.1.40808.1.3.2`。 [[4]](#ch53-ref-4)[[8]](#ch53-ref-8) | [2.4節](#ch53-eap-tls-validation)、[3.2節](#ch53-windows11-validation)、[3.3節](#ch53-initial-trust) | [4.3.2節](#ch53-screen-verify-47-01-e-section)、[4.5.1節](#ch53-screen-verify-47-05-a-section) |
| NPS 待ち受けポートと監査イベント | NPS（`IAS` サービス）/ Security ログ | 認証 UDP `1812`・`1645`、アカウンティング UDP `1813`・`1646` / イベント `6272`（許可）・`6273`（拒否）。NPAS は Desktop Experience 専用 [[3]](#ch53-ref-3)[[7]](#ch53-ref-7)[[10]](#ch53-ref-10) | [2.7節](#ch53-nps-policy) | [4.4.1節](#ch53-screen-verify-47-04-a-section)、[2.7.1節](#ch53-observe-nps-feature-and-auditpol)、[4.8節](#ch53-wireless-diagnostics) |
| クライアント側無線監査イベント | `WLAN-AutoConfig/Operational` | `8001`（接続成功）・`8002`（接続失敗）・`11000`〜`11010`（関連付け）・`12011`〜`12014`（802.1X／EAP 開始・成功・失敗）。ID は OS のイベントプロバイダーの定義による | [2.3節](#ch53-dot1x-flow) | [4.8節](#ch53-wireless-diagnostics) |
| `BlockNtlmv1SSO` | `HKLM\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0` | 未設定（2026年10月更新以降、Credential Guard 無効時は強制 `1` 相当でイベント `4025`、`0` は監査で `4024`）[[13]](#ch53-ref-13) | [2.5節](#ch53-peap-teap) | [2.5.1節](#ch53-observe-blockntlmv1sso) |

<a id="ch53-hands-on" name="ch53-hands-on"></a>

## 4. 実機で確かめる：無線ネットワーク ポリシーと NPS の動作・設定による違い

<a id="ch53-ho-tools" name="ch53-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（`gpmc.msc`）、NPS 管理コンソール（`nps.msc`）、`netsh wlan`、`Export-NpsConfiguration`／`Import-NpsConfiguration`、イベントビューアーです。GPO の無線ネットワークポリシー変更には Domain Admins 相当の権限、NPS 構成の変更と退避には NPS サーバー（`srv01`）のローカル Administrators 権限、クライアント端末での WLAN プロファイル操作にはローカル Administrators 権限が必要です。

本章で固有に使うサーバー役割、試験用オブジェクト、一時ファイルは次のとおりです。

| 表記の例 | 役割 |
|---|---|
| `srv01.ad.example.com` | NPS（Network Policy Server）を構成するメンバーサーバー |
| `Corp-WiFi`、`Corp-WLAN` | GPO で配布する試験用の無線プロファイル名と無線ネットワークポリシー名 |
| `AP01`（`192.0.2.50`） | NPS に RADIUS クライアントとして登録する AP（文書用アドレス）。AP と NPS の共有秘密（`Shared secret`）は乱数から作り、文書やファイルに残さない |
| `Wireless-Corp` | NPS のネットワークポリシー（条件：`Windows Groups` と `NAS Port Type`＝`Wireless - IEEE 802.11`、EAP 方式：PEAP） |
| `WLAN-Computers` | `Wireless-Corp` の `Windows Groups` 条件で無線接続を許可するコンピューターグループ |
| `C:\Profiles\Corp-WiFi.xml` など | GPO エディターや `netsh wlan export profile` で書き出した比較用 XML ファイル |
| `C:\Backup\nps-before.xml` | 変更前に `Export-NpsConfiguration` で退避する NPS 構成バックアップ |

確認用に作成した一時ファイル（`C:\Profiles\*.xml` や `C:\Backup\nps-before.xml`）は、確認後に `Remove-Item` で削除してください。

無線プロファイルや NPS のポリシーを変更すると、接続先や認証の可否が変わります。無線経由でリモート管理している端末では、変更を始める前に有線やコンソールなど別の管理経路を確保してください。状態を変える操作の影響と戻し方は次のとおりです。

| 操作 | 変わること | 戻し方と確認 |
| --- | --- | --- |
| GPO の無線ネットワークポリシーまたは端末 WLAN プロファイルの変更 | 対象となる[組織単位](../GLOSSARY.md#term-ou)（OU）の端末で自動接続先 SSID・EAP 方式・サーバー証明書検証条件が書き換わり、条件不一致時は無線接続が切断されます。 | 変更前に GPO バックアップまたは `netsh wlan export profile` で既存プロファイル XML を控え、試験用 OU・試験用 SSID に限定してください。戻す際は GPO の復元（またはリンク解除）と `gpupdate /force` を実行し、`netsh wlan show profiles` と接続状態を確認してください。 |
| NPS の RADIUS クライアント・接続要求ポリシー・ネットワークポリシーの変更 | AP からの要求受領や、コンピューター／ユーザーの承認可否・返却属性（VLAN など）が変わります。 | 変更前に `Export-NpsConfiguration -Path C:\Backup\nps-before.xml` で構成を控え、問題発生時は `Import-NpsConfiguration` または `nps.msc` で元の順序・条件に戻して Security ログ（6272／6273）を確認してください。 |

<a id="ch53-observe-policy-auth-boundary" name="ch53-observe-policy-auth-boundary"></a>

### 4.2 SSID と端末の自動接続設定を確認する

Connection タブに指定された SSID と自動接続の条件を確認します。これらは端末が接続先を選ぶための設定であり、NPS による接続の許可とは別です（[2.1節](#ch53-policy-auth-boundary)）。

<a id="ch53-screen-verify-47-01-a-section" name="ch53-screen-verify-47-01-a-section"></a>

#### 4.2.1 GPO の無線プロファイル設定（Connection・Security・Advanced）

関連する説明：[2.1節](#ch53-policy-auth-boundary)、[3.1節](#ch53-wpa-compatibility)

グループポリシー管理コンソール（`gpmc.msc`）から対象 GPO のグループポリシー管理エディターを開き、`Wireless Network (IEEE 802.11) Policies` の無線プロファイル（`Corp-WiFi`）の各タブと、クライアント端末に反映されたプロファイル一覧を確かめます。

```powershell
# 管理端末でGPMCを開いて対象GPOの Wireless Network (IEEE 802.11) Policies を参照
gpmc.msc

# 無線クライアント端末で配布済みプロファイルを確認する場合
netsh wlan show profiles
```

<a id="ch53-screen-verify-47-01-a" name="ch53-screen-verify-47-01-a"></a>

![画面53-5a 無線プロファイルの Connection タブ（SSID と自動接続）](../images/captures/VERIFY-53-01-a.png)

**画面53-5a**　無線プロファイルの Connection タブ（SSID と自動接続）

<a id="ch53-screen-verify-47-01-b" name="ch53-screen-verify-47-01-b"></a>

![画面53-5b 同じプロファイルの Security タブ（WPA2-Enterprise と PEAP）](../images/captures/VERIFY-53-01-b.png)

**画面53-5b**　同じプロファイルの Security タブ（WPA2-Enterprise と PEAP）

<a id="ch53-screen-verify-47-01-c" name="ch53-screen-verify-47-01-c"></a>

![画面53-5c Authentication の選択肢（11項目）](../images/captures/VERIFY-53-01-c.png)

**画面53-5c**　Authentication の選択肢（11項目）

<a id="ch53-screen-verify-47-01-d" name="ch53-screen-verify-47-01-d"></a>

![画面53-5d Advanced security settings（802.1X の既定値と PMK キャッシュ）](../images/captures/VERIFY-53-01-d.png)

**画面53-5d**　Advanced security settings（802.1X の既定値と PMK キャッシュ）

グループポリシー管理エディターで `Computer Configuration` > `Policies` > `Windows Settings` > `Security Settings` > `Wireless Network (IEEE 802.11) Policies` のポリシー `Corp-WLAN` にあるプロファイル `Corp-WiFi` を開くと、[画面53-5a](#ch53-screen-verify-47-01-a)〜[画面53-5d](#ch53-screen-verify-47-01-d)のようになります。[画面53-5a](#ch53-screen-verify-47-01-a)の `Connection` タブでは、`Profile Name` と `Network Name(s) (SSID)` が `Corp-WiFi`、`Network Type` が `Access Point Based` です。範囲内の自動接続（`Connect automatically when this network is in range`）とより優先度の高いネットワークへの切り替え（`Connect to a more preferred network if available`）はオン、ステルス SSID 接続（`Connect even if the network is not broadcasting`）はオフです。このオプションは、ビーコンを出さない AP を使うときに選びます。有効にすると、無線クライアントが周囲の無線ネットワークを探して接続を試みるため安全上のリスクになり、既定では無効です [[18]](#ch53-ref-18)。[画面53-5b](#ch53-screen-verify-47-01-b)の `Security` タブでは、`Authentication` が `WPA2-Enterprise`、`Encryption` が新規作成時は `AES-CCMP` です（保存後に開き直すと[画面53-12a](#ch53-screen-verify-47-07-a)のように `AES-GCMP` と表示されますが、書き出した XML の `encryption` は `AES` のままです [[11]](#ch53-ref-11)）。ネットワーク認証方法は `Microsoft: Protected EAP (PEAP)`、`Authentication Mode` は既定の `User or Computer authentication`、`Max Authentication Failures` は既定の `1` です [[1]](#ch53-ref-1)。

[画面53-5c](#ch53-screen-verify-47-01-c)の `Authentication` には、`Open`・`Shared`・`WPA-Enterprise`・`WPA-Personal`・`WPA2-Enterprise`・`WPA2-Personal`・`WPA3-Enterprise 192 Bits`・`WPA3-Enterprise`・`WPA3-Personal`・`Opportunistic Wireless Encryption`・`Open with 802.1X` の 11項目が並びます。Windows Server 2025 の管理 UI では、`WPA3-Enterprise` と `WPA3-Enterprise 192 Bits` を独立に選択できます（[3.1節](#ch53-wpa-compatibility)）。[画面53-5d](#ch53-screen-verify-47-01-d)の `Advanced` では、`Enforce advanced 802.1X settings` が未チェックのため、灰色の表示値（Max Eapol-Start Msgs `3`、Start Period `5` 秒、Held Period `1` 秒、Auth Period `18` 秒）は強制されず既定値が使われます [[1]](#ch53-ref-1)。`Enable Single Sign On for this network` も未チェックで、`Fast Roaming` の PMK キャッシュは有効（`720` 分・`128` エントリ）です。下端の `Perform cryptography in FIPS 140-2 certified mode` は新規作成時の画面に現れ、オンにすると XML の `FIPSMode` が `true` になります（保存後に開き直した画面には表示されません）。

| 画面 | 項目 | 画面の値 | 読み方 |
| --- | --- | --- | --- |
| 画面53-5a | `Network Name(s) (SSID)` | `Corp-WiFi` | 端末が選ぶ接続先の名前 |
| 画面53-5a | `Connect automatically when this network is in range` | オン | 範囲内に入ると自動で接続を試みる |
| 画面53-5a | `Connect even if the network is not broadcasting` | オフ | ステルス SSID への接続は有効にしていない |
| 画面53-5b | `Authentication`、`Encryption` | `WPA2-Enterprise`、`AES-CCMP` | 無線リンクの認証方式と暗号 |
| 画面53-5b | ネットワーク認証方法 | `Microsoft: Protected EAP (PEAP)` | 802.1X の EAP 方式 |
| 画面53-5b | `Authentication Mode` | `User or Computer authentication` | XML では `machineOrUser` |
| 画面53-5c | `Authentication` の選択肢 | 11項目 | `WPA3-Enterprise` と `WPA3-Enterprise 192 Bits` を独立に選べる |
| 画面53-5d | `Enforce advanced 802.1X settings` | オフ | 灰色の値は強制されない |
| 画面53-5d | `PMK Time to Live (minutes)`、`Number of Entries in PMK Cache` | `720`、`128` | PMK キャッシュの既定値 |
| 画面53-5d | `Perform cryptography in FIPS 140-2 certified mode` | オン | XML の `FIPSMode` が `true` になる |

試験用 OU に GPO をリンクしてクライアントで `gpupdate /target:computer /force` を実行すると、プロファイル配布前後で端末の見え方が次のように変わります（確認後は試験用 OU のリンクを外し再度 `gpupdate` を実行して元に戻します）。

| プロファイル配布の状態 | `netsh wlan show profiles` の表示 | 端末での接続・編集の挙動 |
| --- | --- | --- |
| 配布前（GPO 未適用・オフ） | `Group Policy Profiles (read only)` 欄は `<None>` | 利用者が手動接続するまで SSID のプロファイルは作られない |
| 配布後（GPO 適用済み・オン） | `Group Policy Profiles (read only)` に `Corp-WiFi` が追加される | 範囲内に入ると自動接続を試み、利用者による設定変更や削除はロックされる |

<a id="ch53-observe-wlan-profile-delivery" name="ch53-observe-wlan-profile-delivery"></a>

### 4.3 配布するプロファイルと PEAP の信頼設定を確認する

GPO で配布する WLAN プロファイルについて、書き出した XML と設定画面を照合します（[2.2節](#ch53-wlan-profile-delivery)）。PEAP の設定では、指定したサーバー名と信頼するルートも確認できます。

<a id="ch53-screen-verify-47-02-a-section" name="ch53-screen-verify-47-02-a-section"></a>

#### 4.3.1 書き出した WLAN プロファイル XML の構造

関連する説明：[2.2節](#ch53-wlan-profile-delivery)

書き出し先として `C:\Profiles` を作成します。グループポリシー管理エディターの無線ポリシーのプロパティでプロファイル `Corp-WiFi` を選び、`Export` で `C:\Profiles\Corp-WiFi.xml` に保存します（適用済みの無線クライアント端末では `netsh wlan export profile name="Corp-WiFi" folder="C:\Profiles"` でも書き出せます）。そのあと、中身を確かめます。

```powershell
# 手順 1：エクスポート保存先フォルダーを作成
New-Item -ItemType Directory -Path 'C:\Profiles' -Force | Out-Null

# 手順 2：GPO エディターの [Export] で C:\Profiles\Corp-WiFi.xml へ書き出した後に内容を確認
Get-Content -LiteralPath 'C:\Profiles\Corp-WiFi.xml'
```

<a id="ch53-screen-verify-47-02-a" name="ch53-screen-verify-47-02-a"></a>

![画面53-6a 書き出したプロファイルの XML（先頭から EAPConfig まで）](../images/captures/VERIFY-53-02-a.png)

**画面53-6a**　書き出したプロファイルの XML（先頭から EAPConfig まで）

<a id="ch53-screen-verify-47-02-b" name="ch53-screen-verify-47-02-b"></a>

![画面53-6b 同じ XML の後半（EapHostConfig とサーバー検証の設定）](../images/captures/VERIFY-53-02-b.png)

**画面53-6b**　同じ XML の後半（EapHostConfig とサーバー検証の設定）

[画面53-6a](#ch53-screen-verify-47-02-a)は書き出した `Corp-WiFi.xml` の先頭から `EAPConfig` の途中までです。`name` と SSID の `name` は `Corp-WiFi`（`hex` は `436F72702D57694669`）、`connectionType` は `ESS`、`connectionMode` は `auto`、`autoSwitch` は `true` です。続く `MSM` > `security` では、`authentication` が `WPA2`、`encryption` が `AES`、`useOneX` が `true`、`profile/v2` 名前空間の `FIPSMode` が `true`、`PMKCacheMode` が `enabled`（TTL `720`・サイズ `128`）です。`OneX` の `authMode` は `machineOrUser` で、[画面53-5a](#ch53-screen-verify-47-01-a)〜[画面53-5d](#ch53-screen-verify-47-01-d)の各チェック項目と 1対1 で対応しています [[11]](#ch53-ref-11)。

[画面53-6b](#ch53-screen-verify-47-02-b)は後半で、`EapHostConfig` の外側の `EapMethod` > `Type` が `25`（PEAP）、内側の `Type` が `26`（EAP-MSCHAPv2）、内側の `UseWinLogonCredentials` が `true`（Windows サインイン資格情報の再利用）です [[1]](#ch53-ref-1)。また既定状態のため `PerformServerValidation` は `true` ですが、`ServerNames` は空で `TrustedRootCA` 要素もなく、`DisableUserPromptForServerValidation` は `false` になっています。

| 画面 | 要素 | 画面の値 | 読み方 |
| --- | --- | --- | --- |
| 画面53-6a | `authentication`、`encryption` | `WPA2`、`AES` | 無線リンクの認証と暗号 |
| 画面53-6a | `useOneX`、`FIPSMode` | `true`、`true` | 802.1X を使い、FIPS モードがオン |
| 画面53-6a | `PMKCacheMode`、`PMKCacheTTL`、`PMKCacheSize` | `enabled`、`720`、`128` | PMK キャッシュの設定 |
| 画面53-6a | `authMode` | `machineOrUser` | サインイン前後で認証主体が切り替わる |
| 画面53-6b | 外側と内側の `EapMethod` > `Type` | `25`、`26` | PEAP の内側が EAP-MSCHAPv2 |
| 画面53-6b | `UseWinLogonCredentials` | `true` | Windows のサインイン資格情報を再利用する |
| 画面53-6b | `PerformServerValidation` | `true` | サーバー証明書の検証は有効 |
| 画面53-6b | `ServerNames`、`TrustedRootCA` | 空、要素なし | サーバー名とルートは未指定 |
| 画面53-6b | `DisableUserPromptForServerValidation` | `false` | 未承認のサーバーに対して利用者へ確認が出る |

<a id="ch53-screen-verify-47-01-e-section" name="ch53-screen-verify-47-01-e-section"></a>

#### 4.3.2 PEAP のサーバー名・信頼ルート指定と XML の変化

関連する説明：[2.4節](#ch53-eap-tls-validation)、[3.2節](#ch53-windows11-validation)

`Security` タブの `Properties` から `Protected EAP Properties` を開き、接続先 NPS のサーバー名、信頼するルート CA、未承認サーバーに対するプロンプト抑止を設定します。続けて `C:\Profiles\Corp-WiFi-Validated.xml` として書き出し（`C:\Profiles` 未作成時は先に `New-Item -ItemType Directory -Path 'C:\Profiles' -Force` を実行）、`ServerValidation` 要素を確認します。

```powershell
Select-String -Path 'C:\Profiles\Corp-WiFi-Validated.xml' -Pattern 'PerformServerValidation|ServerNames|TrustedRootCA|DisableUserPrompt|AcceptServerName'
```

<a id="ch53-screen-verify-47-01-e" name="ch53-screen-verify-47-01-e"></a>

![画面53-7 Protected EAP Properties（サーバー名と信頼するルートを指定）](../images/captures/VERIFY-53-01-e.png)

**画面53-7**　Protected EAP Properties（サーバー名と信頼するルートを指定）

<a id="ch53-screen-verify-47-02-c" name="ch53-screen-verify-47-02-c"></a>

![画面53-8 サーバー検証を指定したプロファイルの XML（ServerNames と TrustedRootCA）](../images/captures/VERIFY-53-02-c.png)

**画面53-8**　サーバー検証を指定したプロファイルの XML（ServerNames と TrustedRootCA）

[画面53-7](#ch53-screen-verify-47-01-e)では、`Verify the server's identity by validating the certificate` がオンです。あわせて、`Connect to these servers` に NPS サーバーの FQDN を指定し、`Trusted Root Certification Authorities` で組織のルート CA にチェックを入れ、`Notifications before connecting` を `Don't ask user to authorize new servers or trusted CAs` に設定しています。このプロファイルを書き出した[画面53-8](#ch53-screen-verify-47-02-c)では、`ServerValidation` 内の `DisableUserPromptForServerValidation` が `true`、`ServerNames` が NPS サーバーの FQDN、`TrustedRootCA` がルート CA 証明書の thumbprint（16進バイト列）に変わり、`PeapExtensions` の `AcceptServerName` も `true` になっています。`ServerNames` と `TrustedRootCA` の 2要素が埋まることで、[3.2節](#ch53-windows11-validation)の Windows 11 のサーバー証明書信頼条件（ルート thumbprint のプロファイル指定とサーバー名の一致）を、利用者プロンプトなしで満たせます [[1]](#ch53-ref-1)[[4]](#ch53-ref-4)。保存済みのプロファイルを開き直して保存し直すと、`FIPSMode` 要素は出力されません。

802.1X のサーバー証明書検証設定をオフ（未指定・既定）のままにした場合と、オン（サーバー名＋信頼ルート＋プロンプト抑止を指定）に切り替えた場合の差分は次のとおりです。

| サーバー証明書検証の設定 | XML に書き出される値 | Windows 11 端末での接続動作と安全性 |
| --- | --- | --- |
| 既定のまま（サーバー名・ルート CA 未指定、[画面53-6b](#ch53-screen-verify-47-02-b)） | `ServerNames` 空、`TrustedRootCA` なし、`DisableUserPromptForServerValidation = false` | Windows 11 では自動信頼できず接続失敗するか、利用者へ確認画面が出て不正 AP を誤承認する余地が残る |
| 検証自体をオフ（`Verify the server's identity` オフ） | `PerformServerValidation = false` | どのサーバー証明書でも確認せずに接続してしまい、なりすまし AP へ資格情報を渡す危険がある |
| サーバー名・信頼ルート・プロンプト抑止をオン（[画面53-8](#ch53-screen-verify-47-02-c)） | `ServerNames` に NPS FQDN、`TrustedRootCA` にルート thumbprint、`DisableUserPromptForServerValidation = true` | 条件に合う正規 NPS にはプロンプトなしで自動接続し、不一致のサーバーは静かに拒否する |

動作の違いを試験用の環境で確かめた後は、必ずサーバー名・信頼ルート・プロンプト抑止を有効にしたプロファイル（または変更前に控えた XML）へ戻しておきます。

<a id="ch53-observe-dot1x-flow" name="ch53-observe-dot1x-flow"></a>

### 4.4 NPS の RADIUS クライアントと許可条件を確認する

NPS には、802.1X 認証を中継する AP が RADIUS クライアントとして登録されます（[2.3節](#ch53-dot1x-flow)）。登録された接続元と、NPS が接続を許可する条件を、それぞれの画面で確かめます。

<a id="ch53-screen-verify-47-04-a-section" name="ch53-screen-verify-47-04-a-section"></a>

#### 4.4.1 NPS の RADIUS クライアント・接続要求ポリシー・ネットワーク ポリシー

関連する説明：[2.3節](#ch53-dot1x-flow)、[2.7節](#ch53-nps-policy)

NPS サーバー上で `nps.msc` および `Get-NpsRadiusClient` を使い、要求が評価される順に RADIUS クライアント、接続要求ポリシー、ネットワークポリシー（Conditions と Constraints）を確かめます。

```powershell
nps.msc
Get-NpsRadiusClient | Select-Object Name, Address, Enabled, VendorName | Format-Table -AutoSize
```

<a id="ch53-screen-verify-47-04-a" name="ch53-screen-verify-47-04-a"></a>

![画面53-9a RADIUS クライアントとして登録した AP](../images/captures/VERIFY-53-04-a.png)

**画面53-9a**　RADIUS クライアントとして登録した AP

<a id="ch53-screen-verify-47-04-b" name="ch53-screen-verify-47-04-b"></a>

![画面53-9b 接続要求ポリシー（既定の 1件）](../images/captures/VERIFY-53-04-b.png)

**画面53-9b**　接続要求ポリシー（既定の 1件）

<a id="ch53-screen-verify-47-04-c" name="ch53-screen-verify-47-04-c"></a>

![画面53-9c ネットワーク ポリシーの Conditions（グループと NAS Port Type）](../images/captures/VERIFY-53-04-c.png)

**画面53-9c**　ネットワーク ポリシーの Conditions（グループと NAS Port Type）

<a id="ch53-screen-verify-47-04-d" name="ch53-screen-verify-47-04-d"></a>

![画面53-9d 同じポリシーの Constraints（認証方法）](../images/captures/VERIFY-53-04-d.png)

**画面53-9d**　同じポリシーの Constraints（認証方法）

[画面53-9a](#ch53-screen-verify-47-04-a)は `RADIUS Clients` に登録した AP（`AP01`、文書用アドレス `192.0.2.50`）のプロパティで、`Enable this RADIUS client` がオン、`Shared secret` が手動設定されています。RADIUS クライアントとして登録するのは AP であり、利用者端末ではありません [[3]](#ch53-ref-3)。[画面53-9b](#ch53-screen-verify-47-04-b)の `Connection Request Policies` には既定の `Use Windows authentication for all users`（`Processing Order : 999999`）の 1件があり、すべての要求をこの NPS 上でローカル認証します [[6]](#ch53-ref-6)。

[画面53-9c](#ch53-screen-verify-47-04-c)はネットワークポリシー `Wireless-Corp` の `Conditions` タブで、`Windows Groups` に無線接続を許可するコンピューターグループ、`NAS Port Type` に `Wireless - IEEE 802.11` が指定されています。[画面53-9d](#ch53-screen-verify-47-04-d)の `Constraints` > `Authentication Methods` では `EAP Types` に `Microsoft: Protected EAP (PEAP)` が登録されています。制約に一致しない接続要求は拒否されます [[5]](#ch53-ref-5)。

下欄の `Less secure authentication methods` では、`Microsoft Encrypted Authentication version 2 (MS-CHAP-v2)` と `Microsoft Encrypted Authentication (MS-CHAP)` がオンで、CHAP、PAP/SPAP、認証方式なしの接続はオフです。このうち `MS-CHAP-v2` は、PEAP トンネル内の EAP-MSCHAPv2 とは別の項目です。

| 画面 | 項目 | 画面の値 | 読み方 |
| --- | --- | --- | --- |
| 画面53-9a | `Enable this RADIUS client` | オン（`Friendly name` は `AP01`、`Address` は `192.0.2.50`、`Shared secret` は `Manual`） | AP を RADIUS クライアントとして登録している |
| 画面53-9b | `Use Windows authentication for all users` | `Enabled`、`Processing Order` は `999999` | 既定の接続要求ポリシー 1 件で、すべての要求をローカルで処理する |
| 画面53-9c | `Windows Groups`、`NAS Port Type` | コンピューターグループ、`Wireless - IEEE 802.11` | この 2 条件に合う要求が対象になる |
| 画面53-9d | `EAP Types` | `Microsoft: Protected EAP (PEAP)` のみ | 制約に合う EAP 方式は PEAP だけ |
| 画面53-9d | `Microsoft Encrypted Authentication version 2 (MS-CHAP-v2)`、`Microsoft Encrypted Authentication (MS-CHAP)` | オン（それぞれの `User can change password after it has expired` もオン） | EAP を使わない MS-CHAP 系も許可されている |
| 画面53-9d | `Encrypted authentication (CHAP)`、`Unencrypted authentication (PAP, SPAP)`、`Allow clients to connect without negotiating an authentication method` | オフ | CHAP、PAP/SPAP、認証方式なしの接続は許可されていない |

<a id="ch53-observe-eap-tls-validation" name="ch53-observe-eap-tls-validation"></a>

### 4.5 EAP-TLS で使う証明書の用途を確認する

EAP-TLS では NPS と端末が互いの証明書を検証するため、NPS サーバー証明書に Server Authentication の用途、接続先と一致する名前、信頼されたルート CA までの証明のパスがそろっている必要があります（[2.4節](#ch53-eap-tls-validation)）。

<a id="ch53-screen-verify-47-05-a-section" name="ch53-screen-verify-47-05-a-section"></a>

#### 4.5.1 Server Authentication を持つ NPS サーバー証明書の確認

関連する説明：[2.4節](#ch53-eap-tls-validation)

NPS サーバーの `Cert:\LocalMachine\My` ストアで、Server Authentication（`1.3.6.1.5.5.7.3.1`）の拡張キー使用法を持つ証明書のサブジェクト・SAN（DNS 名）・発行者・有効期限と証明のパスを確かめます。

```powershell
Get-ChildItem Cert:\LocalMachine\My |
    Where-Object { $_.EnhancedKeyUsageList.ObjectId -contains '1.3.6.1.5.5.7.3.1' } |
    Format-List Subject, DnsNameList, EnhancedKeyUsageList, NotAfter, Issuer, Thumbprint
```

<a id="ch53-screen-verify-47-05-a" name="ch53-screen-verify-47-05-a"></a>

![画面53-10a Server Authentication を持つ NPS のサーバーの証明書（PowerShell）](../images/captures/VERIFY-53-05-a.png)

**画面53-10a**　Server Authentication を持つ NPS のサーバーの証明書（PowerShell）

<a id="ch53-screen-verify-47-05-b" name="ch53-screen-verify-47-05-b"></a>

![画面53-10b 証明書の詳細：拡張キー使用法](../images/captures/VERIFY-53-05-b.png)

**画面53-10b**　証明書の詳細：拡張キー使用法

<a id="ch53-screen-verify-47-05-c" name="ch53-screen-verify-47-05-c"></a>

![画面53-10c 証明書の詳細：サブジェクト代替名](../images/captures/VERIFY-53-05-c.png)

**画面53-10c**　証明書の詳細：サブジェクト代替名

<a id="ch53-screen-verify-47-05-d" name="ch53-screen-verify-47-05-d"></a>

![画面53-10d 証明のパス](../images/captures/VERIFY-53-05-d.png)

**画面53-10d**　証明のパス

[画面53-10a](#ch53-screen-verify-47-05-a)では、条件を満たす証明書が 2件（RAS and IAS Server 複製テンプレートからの発行分とコンピューター自動登録分）出力されています。いずれも `Subject` と `DnsNameList` に NPS サーバーの FQDN、`EnhancedKeyUsageList` に Server Authentication と Client Authentication、エンタープライズ CA の `Issuer` を持っています。`FriendlyName` は OS の表示言語で変わるため、Server Authentication の OID（`1.3.6.1.5.5.7.3.1`）で抽出します。どちらも NPS のサーバー証明書要件を満たすため [[8]](#ch53-ref-8)、NPS が実際にどちらの証明書を提示しているかはネットワークポリシーの `Constraints` > `Authentication Methods` にある EAP／PEAP のプロパティ画面で特定します [[10]](#ch53-ref-10)。

証明書ダイアログの `Details` タブを開いた[画面53-10b](#ch53-screen-verify-47-05-b)では拡張キー使用法（`1.3.6.1.5.5.7.3.1`・`1.3.6.1.5.5.7.3.2`）と `CRL Distribution Points` の存在、[画面53-10c](#ch53-screen-verify-47-05-c)ではサブジェクト代替名（SAN）の `DNS Name`、[画面53-10d](#ch53-screen-verify-47-05-d)ではルート CA からサーバー証明書へつながる証明のパス（`This certificate is OK.`）が確認できます。Windows クライアントは名前の一致判定に SAN の DNS 名を使うため [[4]](#ch53-ref-4)、[4.3.2節](#ch53-screen-verify-47-01-e-section)のプロファイル側 `ServerNames` と `TrustedRootCA` にはこの SAN の DNS 名とルート CA を指定します。

| 画面 | 項目 | 画面の値 | 読み方 |
| --- | --- | --- | --- |
| 画面53-10a | 出力された証明書の数 | 2 件 | 条件を満たす証明書が複数ある |
| 画面53-10a | `Subject`、`DnsNameList` | NPS サーバーの FQDN（2 件とも同じ） | 名前の一致判定に使われる |
| 画面53-10a | `EnhancedKeyUsageList` | `Server Authentication (1.3.6.1.5.5.7.3.1)`、`Client Authentication (1.3.6.1.5.5.7.3.2)` | サーバー証明書の用途を満たす |
| 画面53-10a | `Issuer`、`NotAfter` | エンタープライズ CA、2027/11/11 | 発行元と有効期限 |

<a id="ch53-observe-peap-teap" name="ch53-observe-peap-teap"></a>

### 4.6 プロファイルで選べる EAP 方式を確認する

GPO のエディターと NPS の設定画面に並ぶ EAP 方式を比較します。項目を選べることと、端末とサーバーが同じ方式で認証できることは別です（[2.5節](#ch53-peap-teap)）。

<a id="ch53-screen-verify-47-06-a-section" name="ch53-screen-verify-47-06-a-section"></a>

#### 4.6.1 GPO プロファイルと NPS で選択できる EAP 方式の比較

関連する説明：[2.5節](#ch53-peap-teap)

GPO の無線プロファイル（`gpmc.msc`）の `Security` タブと、NPS（`nps.msc`）のネットワークポリシー作成ウィザードの `Add EAP` ダイアログで選択できる EAP 方式の一覧を比較します。

```powershell
# 管理端末でGPMC、NPSサーバーでNPSコンソールを開いてEAP一覧を比較
gpmc.msc
nps.msc
```

<a id="ch53-screen-verify-47-06-a" name="ch53-screen-verify-47-06-a"></a>

![画面53-11a GPO のプロファイルで選べる EAP 方式（7項目）](../images/captures/VERIFY-53-06-a.png)

**画面53-11a**　GPO のプロファイルで選べる EAP 方式（7項目）

<a id="ch53-screen-verify-47-06-b" name="ch53-screen-verify-47-06-b"></a>

![画面53-11b NPS のネットワーク ポリシーに追加できる EAP 方式（3項目）](../images/captures/VERIFY-53-06-b.png)

**画面53-11b**　NPS のネットワーク ポリシーに追加できる EAP 方式（3項目）

GPO の無線プロファイル側の選択肢である[画面53-11a](#ch53-screen-verify-47-06-a)には、`Microsoft: Smart Card or other certificate (EAP-TLS)`・`Protected EAP (PEAP)`・`EAP-SIM`・`EAP-TTLS`・`EAP-AKA`・`EAP-AKA'`・`Tunnel EAP (TEAP)` の 7項目が並びます。一方、NPS のネットワークポリシー側の `Add EAP` ダイアログである[画面53-11b](#ch53-screen-verify-47-06-b)には、`Smart Card or other certificate (EAP-TLS)`・`Protected EAP (PEAP)`・`Secured password (EAP-MSCHAP v2)` の 3項目しかなく、`EAP-TTLS` も `TEAP` も含まれていません。GPO 側で TEAP などを選べるのは Windows クライアントのサプリカント対応を示すだけであり、NPS を認証サーバーとする場合は双方に共通する EAP-TLS または PEAP を選びます [[1]](#ch53-ref-1)。

| 画面 | 項目 | 画面の値 | 読み方 |
| --- | --- | --- | --- |
| 画面53-11a | GPO のプロファイルで選べる EAP 方式 | 7 項目（EAP-TLS、PEAP、EAP-SIM、EAP-TTLS、EAP-AKA、EAP-AKA'、TEAP） | クライアント側で選べる方式 |
| 画面53-11b | NPS の `Add EAP` の方式 | 3 項目（EAP-TLS、PEAP、EAP-MSCHAP v2） | NPS が終端できる方式 |
| 画面53-11b | `EAP-TTLS`、`TEAP` | 一覧にない | NPS では選べない |

<a id="ch53-observe-machine-user-auth" name="ch53-observe-machine-user-auth"></a>

### 4.7 コンピューター認証とユーザー認証の設定を確認する

サインイン前後の認証主体は、プロファイルの Authentication Mode で決まります（[2.6節](#ch53-machine-user-auth)）。設定画面の選択肢と書き出された XML の `authMode` を照合します。

<a id="ch53-screen-verify-47-07-a-section" name="ch53-screen-verify-47-07-a-section"></a>

#### 4.7.1 Authentication Mode の切り替えによるプロファイル XML の差分

関連する説明：[2.6節](#ch53-machine-user-auth)

プロファイルの `Security` タブで `Authentication Mode` だけを `User or Computer authentication` と `Computer authentication` に切り替え、それぞれ `C:\Profiles\mode-userorcomputer.xml` と `C:\Profiles\mode-computer.xml` に書き出します。2つの XML は `Compare-Object` と `Select-String` で比べます。確認後は一時フォルダー `C:\Profiles` を削除してください。

```powershell
Compare-Object (Get-Content 'C:\Profiles\mode-userorcomputer.xml') (Get-Content 'C:\Profiles\mode-computer.xml')
Select-String -Path 'C:\Profiles\mode-*.xml' -Pattern '<authMode>'

# 確認後の片付け（一時書き出しフォルダー C:\Profiles を削除）
Remove-Item -LiteralPath 'C:\Profiles' -Recurse -Force -ErrorAction SilentlyContinue
```

<a id="ch53-screen-verify-47-07-a" name="ch53-screen-verify-47-07-a"></a>

![画面53-12a Authentication Mode が User or Computer authentication の場合](../images/captures/VERIFY-53-07-a.png)

**画面53-12a**　Authentication Mode が User or Computer authentication の場合

<a id="ch53-screen-verify-47-07-b" name="ch53-screen-verify-47-07-b"></a>

![画面53-12b Authentication Mode が Computer authentication の場合](../images/captures/VERIFY-53-07-b.png)

**画面53-12b**　Authentication Mode が Computer authentication の場合

<a id="ch53-screen-verify-47-07-c" name="ch53-screen-verify-47-07-c"></a>

![画面53-12c 2つの XML の差分（Compare-Object と Select-String）](../images/captures/VERIFY-53-07-c.png)

**画面53-12c**　2つの XML の差分（Compare-Object と Select-String）

[画面53-12a](#ch53-screen-verify-47-07-a)（`User or Computer authentication`）と[画面53-12b](#ch53-screen-verify-47-07-b)（`Computer authentication`）から書き出した 2つの XML を比較した[画面53-12c](#ch53-screen-verify-47-07-c)では、差分は 27行目の `<authMode>machineOrUser</authMode>` と `<authMode>machine</authMode>` の 1要素だけです。[画面53-9c](#ch53-screen-verify-47-04-c)のように NPS 側の許可条件をコンピューターグループのみに絞っている場合、`machineOrUser` のままだとサインイン後にユーザー認証へ切り替わった時点で拒否されるため、プロファイル側も `Computer authentication`（`machine`）に揃えるか、NPS 側にもユーザー許可条件を用意します [[1]](#ch53-ref-1)[[5]](#ch53-ref-5)。

| `Authentication Mode`（XML の `authMode`） | サインイン前の接続 | サインイン後の接続 | NPS にコンピューターグループ条件しかない場合 |
| --- | --- | --- | --- |
| `User or Computer authentication`（`machineOrUser`・既定） | コンピューター認証で接続 | ユーザー認証へ切り替え | サインイン直後にユーザー要求が NPS で拒否（イベント `6273`）され切断される |
| `Computer authentication`（`machine`） | コンピューター認証で接続 | コンピューター認証のまま継続 | サインイン前後を通じて接続が維持される |
| `User authentication`（`user`） | 接続されない | ユーザー認証で接続 | 初回ドメインサインインや起動時 GPO が無線経由で届かない |

<a id="ch53-wireless-diagnostics" name="ch53-wireless-diagnostics"></a>

### 4.8 無線接続が止まった段階を確認する

関連する説明：[2.3節](#ch53-dot1x-flow)、[2.7節](#ch53-nps-policy)

クライアントと AP の間の 802.1X は EAPOL を使い、TCP ポートを使いません。AP と NPS の間では、RADIUS 認証に通常 UDP 1812、アカウンティングに UDP 1813 を使います。NPS は既定で旧来の 1645・1646 も待ち受けます [[7]](#ch53-ref-7)。GPO の情報を取得する [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）は TCP 389、[SYSVOL](../GLOSSARY.md#term-sysvol) のファイルを取得する Server Message Block（SMB）は TCP 445 です [[2]](#ch53-ref-2)[[3]](#ch53-ref-3)。NPS のコンソールと PowerShell で RADIUS 用 UDP ポートの待ち受けプロセスを確かめます。

```powershell
Get-NetUDPEndpoint -LocalPort 1812,1813,1645,1646
Get-CimInstance Win32_Service -Filter "Name='IAS'" | Select-Object Name, State, ProcessId
```

<a id="ch53-screen-verify-47-08-a" name="ch53-screen-verify-47-08-a"></a>

![画面53-13a NPS のプロパティの Ports タブ](../images/captures/VERIFY-53-08-a.png)

**画面53-13a**　NPS のプロパティの Ports タブ

<a id="ch53-screen-verify-47-08-b" name="ch53-screen-verify-47-08-b"></a>

![画面53-13b RADIUS のポートの待ち受け（Get-NetUDPEndpoint）](../images/captures/VERIFY-53-08-b.png)

**画面53-13b**　RADIUS のポートの待ち受け（Get-NetUDPEndpoint）

NPS のコンソールで `NPS (Local)` のプロパティの `Ports` タブを開いた[画面53-13a](#ch53-screen-verify-47-08-a)では、`Authentication` が既定の `1812,1645`、`Accounting` が既定の `1813,1646` になっています [[7]](#ch53-ref-7)。`Get-NetUDPEndpoint` を実行した[画面53-13b](#ch53-screen-verify-47-08-b)では、4つのポートそれぞれについて IPv6 リンクローカルと IPv4 射影アドレスの計 8行が同じ `OwningProcess`（`IAS` サービス）で待ち受けていることが確認できます。AP が既定以外のポートを使う場合は、この設定とファイアウォール例外の双方を揃えます [[7]](#ch53-ref-7)。

EAP-TLS の TLS は EAP メッセージの中で運ばれるため、通常の HTTPS（TCP 443）の通信は使いません。認証には、証明書の取得と失効確認の HTTP(S)、AD への認証通信、RADIUS、EAPOL の 4つの経路が、別々に使われます。端末、AP、NPS、DC、CA の間の通信を経路ごとに[図53-10](#figure-53-wireless-policy-11)に示します。

<a id="figure-53-wireless-policy-11" name="figure-53-wireless-policy-11"></a>

![図53-10 無線認証で使う通信の経路](../images/53-wireless-policy-11.png)

**図53-10**　無線認証で使う通信の経路

[図53-10](#figure-53-wireless-policy-11)のように、端末と AP の間は一般の TCP ポートを使わない EAPOL で通信し、AP と NPS の間は RADIUS でやり取りします。NPS は既定で UDP 1812・1813 に加えて旧来の UDP 1645・1646 も待ち受けます。これとは別に、端末は GPO 取得のために DC へ接続し、NPS はアカウントとグループ参照のために AD DS を参照します。さらに、端末と NPS の双方が証明書の取得と失効確認のために CA や CDP へ HTTP(S) で通信します。

クライアントでは、イベントビューアー（`eventvwr.msc`）の左ペインで `Applications and Services Logs`（アプリケーションとサービスログ）→ `Microsoft` → `Windows` → `WLAN-AutoConfig` → `Operational` を開きます。有線 802.1X の場合は `Wired-AutoConfig` → `Operational` を開きます [[10]](#ch53-ref-10)。右ペインの `Filter Current Log...`（現在のログをフィルター）で失敗イベントや接続開始イベントを絞り込むと、使われたプロファイル、認証方式、止まった段階を追えます。証明書検証の詳細を追う場合は、`Applications and Services Logs`（アプリケーションとサービスログ）→ `Microsoft` → `Windows` → `CAPI2` → `Operational` を右クリックして `Enable Log`（ログの有効化）を選び、現象を再現します。調査が終わったら `Disable Log`（ログの無効化）を選んで元に戻してください。NPS サーバー側では、イベントビューアーの `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、イベント ID `6272,6273` で絞り込みます（NPS の監査は既定で成功・失敗とも有効です）[[10]](#ch53-ref-10)。

| イベント ID | ログ名（イベントビューアー上の場所） | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `8001` / `8002` | `WLAN-AutoConfig/Operational` | `WLAN-AutoConfig` | 接続に成功（`8001`）または失敗（`8002`）した SSID、プロファイル名、接続理由・失敗理由 | 端末がどのプロファイルを選び、接続のどこで止まったか |
| `11000`〜`11010` / `12011`〜`12014` | `WLAN-AutoConfig/Operational` | `WLAN-AutoConfig` | 無線関連付け・セキュリティ処理（`11000`〜`11010`）、および 802.1X 認証の開始・成功・失敗・EAP 方式・EAP エラーコード（`12011`〜`12014`） | 無線関連付けと、その後の EAP／サーバー証明書検証のどちらで止まったか |
| `15503` / `15505` / `15506` / `15514` | `Wired-AutoConfig/Operational` | `Wired-AutoConfig` | 有線 802.1X 認証の開始（`15503`）・成功（`15505`）・失敗とエラーコード（`15514`）・試行の一時中断（`15506`） | 有線 LAN の 802.1X 認証の成否と失敗理由・ブロックタイマー待機状態 |
| `6272` / `6273` | `Security`（NPS サーバー） | `Microsoft-Windows-Security-Auditing` | 接続元 AP、認証主体、一致した接続要求・ネットワークポリシー名、`Reason Code` | NPS がアクセスを許可（`6272`）したか拒否（`6273`）したかとその理由 |
| `11` / `30` / `41` | `CAPI2/Operational`（要有効化） | `CAPI2` | 証明書チェーン構築・失効確認（CRL/CDP 到達結果）・エラー詳細 | サーバー証明書やクライアント証明書の検証失敗原因 |

端末の WLAN-AutoConfig ログと NPS の結果を突き合わせるときは、接続時刻と、接続した AP、要求を処理した NPS をそろえます。NPS が複数台ある場合、別のサーバーを見て「要求が来ていない」と誤認しないためです。6272 が残っていても、NPS がその要求を許可したところまでしか分かりません。その後に端末が想定の VLAN に入り、IP アドレスや DNS を取得したかは、AP と端末の記録で調べます [[10]](#ch53-ref-10)。プロファイルのパスワードや秘密鍵を含むエクスポートや利用者履歴を含むログは、閲覧者と保存期間を限定して扱います。

「接続できない」ときは、次の順に段階を分けて確認します。

1. SSID の発見
2. 無線の関連付け
3. EAP の開始
4. TLS のサーバー検証
5. クライアント認証
6. NPS の承認
7. 無線鍵の確立
8. IP の取得
9. DNS と DC への到達

たとえば NPS に要求が全く来ないときは、まず AP との関連付けと RADIUS の経路を確認します。NPS のユーザーグループ規則を変更するのは、その後です。このうち設定と判定に関わる段階を[図53-11](#figure-53-wireless-policy-02)に示します。

<a id="figure-53-wireless-policy-02" name="figure-53-wireless-policy-02"></a>

![図53-11 信頼の準備と認証の段階](../images/53-wireless-policy-02.png)

**図53-11**　信頼の準備と認証の段階

[図53-11](#figure-53-wireless-policy-02)に示す段階をたどると、無線接続は事前の準備でプロファイル、信頼する CA、秘密鍵をそろえたうえで、EAP の開始、端末によるサーバー証明書の検証、クライアント認証、NPS による承認を経て業務ネットワークへ到達します。途中の無線関連付けに成功しても、認証と承認を通過するまでは、業務ネットワークへ届きません。

証明書検証で止まる場合、期限、チェーン、サーバー名、許可ルート、用途、秘密鍵を調べます。接続の失敗の多くは、証明書の問題（無効、期限切れ、チェーン、失効確認）だからです [[10]](#ch53-ref-10)。成功時にも、どの証明書とどのサーバーを認証したかを確かめて記録すると、名前検証を弱めた結果の成功を見落とさずに済みます。症状から、調べる項目を絞れます。

- 移動中だけ失敗する：AP 間のローミング、再認証、VLAN、IP アドレス、ドライバー、プロファイルの優先度
- サインイン前だけ失敗する：コンピューター証明書と認証モード
- ユーザーのサインイン後だけ失敗する：ユーザー証明書と承認条件

<a id="ch53-summary" name="ch53-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| GPO で WLAN プロファイルを配布しただけで企業 Wi-Fi へ安全に接続できるわけではなく、他に何がそろう必要があるか | 端末側では信頼するルート CA 証明書とクライアント証明書（秘密鍵付き）が別経路で届く必要があり、ネットワーク側では AP の RADIUS 登録と NPS の接続要求・ネットワークポリシー承認が一致する必要があります。 | [2.1節](#ch53-policy-auth-boundary)、[2.2節](#ch53-wlan-profile-delivery) |
| 802.1X 認証で AP に接続できたのに業務ネットワークへ入れない場合、NPS はどの順で要求を判定しているか | NPS は接続要求ポリシーで処理先を決めたあと、ネットワークポリシーの条件（グループや NAS Port Type）と制約（EAP 方式）に一致したときに `Access-Accept` を返し、AP がその応答を受けて通信を通します。 | [2.3節](#ch53-dot1x-flow) |
| EAP-TLS で、端末と NPS は互いの証明書をどう確かめるか | 端末は NPS のサーバー証明書の信頼チェーン、サーバー名、用途（Server Authentication）を確かめ、NPS はクライアント証明書の有効性、発行者、失効状態、AD アカウントとの対応を確かめます。 | [2.4節](#ch53-eap-tls-validation) |
| GPO エディターで TEAP を選べても NPS 構成でそのまま使えない理由と、PEAP-MSCHAPv2 の SSO の制約は何か | エディターの選択肢は Windows クライアントの対応を示すだけで、NPS は TEAP・EAP-TTLS・TLS 1.3 に非対応です。PEAP-MSCHAPv2 の NTLMv1 派生 SSO は、2026年10月13日以降の更新から既定で拒否されます（[2.5節](#ch53-peap-teap)）[[13]](#ch53-ref-13)。 | [2.5節](#ch53-peap-teap)、[3.4節](#ch53-nps-tls13) |
| サインイン前の GPO 適用や初回ドメインサインインを無線経由で行うには、認証モードと NPS 条件をどう揃えるか | プロファイルの Authentication Mode でコンピューター認証（`machineOrUser` または `machine`）を有効にし、コンピューター証明書・資格情報と NPS 側のコンピューターグループ許可条件を揃えます。 | [2.6節](#ch53-machine-user-auth) |
| NPS の設置や CA・EAP 方式の更新で、未接続端末を締め出さないために何を押さえる必要があるか | NPS は Desktop Experience 専用で複数台構成時は設定を揃え、更新時は新しい信頼ルートと対応プロファイルを先に配布して代表端末で検証してから旧方式を撤去します。 | [2.7節](#ch53-nps-policy)、[2.8節](#ch53-wireless-rollout) |

課題の表に対応しない節の問いは次のとおりです。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| Windows 10 で接続できていた無線プロファイルが Windows 11 への更新後に失敗する代表的な原因は何か | Windows 11 ではサーバー証明書の thumbprint、またはルート CA の thumbprint（サーバー名の検証を有効にしているときはサーバー名の一致も）がプロファイルに指定されていることが、信頼の条件になったためです。 | [3.2節](#ch53-windows11-validation) |

<a id="ch53-related" name="ch53-related"></a>

関係する章は次のとおりです。

- [第32章](32-ntlm-authentication.md#ch32-reduction-plan)：PEAP-MSCHAPv2 の SSO に影響する NTLMv1 削減と移行計画
- [第42章](42-core-group-policy.md#ch42-gpo-selection)：無線プロファイルを端末へ届けるグループポリシーの取得と適用
- [第49章](49-software-installation.md#ch49-assignment-publication)：サインイン前のコンピューター認証を必要とする起動時ソフトウェア配布
- [第52章](52-ipsec-policy.md#ch52-overview)：通信を IPsec で保護するポリシーと適用条件
- [第54章](54-browser-policy.md#ch54-overview)：ブラウザーのポリシーで現在利用できる管理方式
- [第57章](57-certificate-services.md#ch57-enrollment-renewal)：証明書の発行、配布、信頼と失効の仕組み
- [第58章](58-certificate-account-mapping.md#ch58-certificate-sid)：EAP-TLS クライアント証明書の SID 拡張と強いアカウント対応付け
- [第70章](70-troubleshooting-diagnostics.md#ch70-symptom-reference)：複数機能にまたがる症状を切り分ける順序

<a id="ch53-references" name="ch53-references"></a>

## 参考資料

- [1] <a id="ch53-ref-1" name="ch53-ref-1"></a>Extensible Authentication Protocol (EAP) for network access。https://learn.microsoft.com/en-us/windows-server/networking/technologies/extensible-authentication-protocol/network-access
- [2] <a id="ch53-ref-2" name="ch53-ref-2"></a>How Wireless Network Policies Extension Works（Windows Server 2003）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc778631(v=ws.10)
- [3] <a id="ch53-ref-3" name="ch53-ref-3"></a>Network Policy Server overview。https://learn.microsoft.com/en-us/windows-server/networking/technologies/nps/nps-top
- [4] <a id="ch53-ref-4" name="ch53-ref-4"></a>EAP - What's changed in Windows 11。https://learn.microsoft.com/en-us/windows-server/networking/technologies/extensible-authentication-protocol/windows-11-changes
- [5] <a id="ch53-ref-5" name="ch53-ref-5"></a>Access Permission（NPS のネットワーク ポリシー）。https://learn.microsoft.com/en-us/windows-server/networking/technologies/nps/nps-np-access
- [6] <a id="ch53-ref-6" name="ch53-ref-6"></a>Connection Request Policies（NPS）。https://learn.microsoft.com/en-us/windows-server/networking/technologies/nps/nps-crp-crpolicies
- [7] <a id="ch53-ref-7" name="ch53-ref-7"></a>Install Network Policy Server。https://learn.microsoft.com/en-us/windows-server/networking/technologies/nps/nps-manage-install
- [8] <a id="ch53-ref-8" name="ch53-ref-8"></a>Configure Certificate Templates for PEAP and EAP requirements。https://learn.microsoft.com/en-us/windows-server/networking/technologies/nps/nps-manage-cert-requirements
- [9] <a id="ch53-ref-9" name="ch53-ref-9"></a>Network Policy Server Certificate Revocation List overview。https://learn.microsoft.com/en-us/windows-server/networking/technologies/nps/network-policy-server-certificate-revocation-list-overview
- [10] <a id="ch53-ref-10" name="ch53-ref-10"></a>Advanced troubleshooting 802.1X authentication。https://learn.microsoft.com/en-us/troubleshoot/windows-client/networking/802-1x-authentication-issues-troubleshooting
- [11] <a id="ch53-ref-11" name="ch53-ref-11"></a>authEncryption (security) element（WLAN_profile スキーマ）。https://learn.microsoft.com/en-us/windows/win32/nativewifi/wlan-profileschema-authencryption-security-element
- [12] <a id="ch53-ref-12" name="ch53-ref-12"></a>ms-net-ieee-80211-GroupPolicy class（Active Directory のスキーマ）。https://learn.microsoft.com/en-us/windows/win32/adschema/c-ms-net-ieee-80211-grouppolicy
- [13] <a id="ch53-ref-13" name="ch53-ref-13"></a>KB5066470（BlockNtlmv1SSO による NTLMv1から導かれるシングル サインオンの資格情報の制御。2026年10月13日の更新で既定が強制に変わった）。https://support.microsoft.com/help/5066470
- [14] <a id="ch53-ref-14" name="ch53-ref-14"></a>ms-net-ieee-80211-GP-PolicyData attribute（Active Directory のスキーマ）。https://learn.microsoft.com/en-us/windows/win32/adschema/a-ms-net-ieee-80211-gp-policydata
- [15] <a id="ch53-ref-15" name="ch53-ref-15"></a>ms-net-ieee-80211-GP-PolicyGUID attribute（Active Directory のスキーマ）。https://learn.microsoft.com/en-us/windows/win32/adschema/a-ms-net-ieee-80211-gp-policyguid
- [16] <a id="ch53-ref-16" name="ch53-ref-16"></a>ms-ieee-80211-Data attribute（Active Directory のスキーマ）。https://learn.microsoft.com/en-us/windows/win32/adschema/a-msieee80211-data
- [17] <a id="ch53-ref-17" name="ch53-ref-17"></a>Wireless Access Deployment Overview。https://learn.microsoft.com/en-us/windows-server/networking/core-network-guide/cncg/wireless/b-wireless-access-deploy-overview
- [18] <a id="ch53-ref-18" name="ch53-ref-18"></a>Wireless Access Deployment。https://learn.microsoft.com/en-us/windows-server/networking/core-network-guide/cncg/wireless/e-wireless-access-deployment
- [19] <a id="ch53-ref-19" name="ch53-ref-19"></a>Wireless Access Deployment Planning。https://learn.microsoft.com/en-us/windows-server/networking/core-network-guide/cncg/wireless/d-wireless-access-planning
- [20] <a id="ch53-ref-20" name="ch53-ref-20"></a>Wireless Access Deployment Process。https://learn.microsoft.com/en-us/windows-server/networking/core-network-guide/cncg/wireless/c-wireless-access-deploy-process
- [21] <a id="ch53-ref-21" name="ch53-ref-21"></a>Policy CSP - ADMX_GroupPolicy（CSE_Wireless）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy
- [22] <a id="ch53-ref-22" name="ch53-ref-22"></a>Manage Certificates Used with NPS。https://learn.microsoft.com/en-us/windows-server/networking/technologies/nps/nps-manage-certificates
- [23] <a id="ch53-ref-23" name="ch53-ref-23"></a>Considerations and known issues when using Credential Guard。https://learn.microsoft.com/en-us/windows/security/identity-protection/credential-guard/considerations-known-issues

[前の章：第52章](52-ipsec-policy.md)｜[目次](../README.md#章一覧)｜[次の章：第54章](54-browser-policy.md)
