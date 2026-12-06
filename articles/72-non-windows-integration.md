# 非 Windows 環境と Active Directory 連携の仕組み

[前の章：第71章](71-ad-operational-event-logs.md)｜[目次](../README.md#章一覧)｜[次の章：第73章](73-hybrid-identity-entra-connect.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と、Debian・Red Hat Enterprise Linux（RHEL）系の Linux ホスト、macOS クライアントです。Linux 側の対象は `realmd`・`adcli`・System Security Services Daemon（SSSD）、macOS 側の対象は従来の AD バインドと Kerberos シングルサインオン（SSO）拡張・Platform SSO です。標準の Lightweight Directory Access Protocol（LDAP）・Kerberos 対応アプライアンスと、Windows Server 2016／2019／2022 との違いも対象にします[[1]](#ch72-ref-1)[[2]](#ch72-ref-2)[[6]](#ch72-ref-6)[[15]](#ch72-ref-15)[[16]](#ch72-ref-16)[[17]](#ch72-ref-17)。

<a id="ch72-key-points" name="ch72-key-points"></a>

**この章のキーポイント**

- 非 Windows 環境には Windows 固有の基盤（[Local Security Authority](../GLOSSARY.md#term-lsa)（LSA）など）がないため、[AD DS](../GLOSSARY.md#term-ad-ds) との連携は標準の仕組みで成り立ちます。層1は [Domain Name System](../GLOSSARY.md#term-dns)（DNS）・[Network Time Protocol](../GLOSSARY.md#term-ntp)（NTP）、層2は [Kerberos](../GLOSSARY.md#term-kerberos)・[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）／[StartTLS](../GLOSSARY.md#term-starttls)・[Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）、層3は ID 解決とアクセス制御の Portable Operating System Interface（POSIX）のユーザー識別子（UID）／グループ識別子（GID）・Name Service Switch（NSS）／Pluggable Authentication Modules（PAM）・[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）です。
- 連携方式は、Linux ホスト単位のドメイン参加（`realmd`＋`adcli`＋[SSSD](../GLOSSARY.md#term-sssd) または Samba Winbind）、サービス単位の [keytab](../GLOSSARY.md#term-keytab) 連携、アプライアンス向けの [LDAP バインド](../GLOSSARY.md#term-ldap-bind)の3つに分かれ、macOS では従来の AD バインドからローカルアカウント＋Kerberos SSO 拡張または Platform SSO へ移行が進んでいます。
- Linux の UID／GID マッピングは、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）からの動的計算（`ldap_id_mapping = True`）と AD DS の RFC 2307 属性参照（`ldap_id_mapping = False`）の2種類があり、共有ストレージを参照するホスト群で混在させるとファイルの所有者が一致しなくなります。
- サービス用 keytab は、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）、Advanced Encryption Standard（AES）の AES128・AES256 などの暗号化の種類、鍵の世代番号（Key Version Number、kvno）の3点が AD DS と一致して初めて復号できます。KB5073381 による Rivest Cipher 4（RC4）の非推奨化以降は、属性未設定のサービスアカウントに対して、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）が既定で AES128 と AES256（`0x18`）の鍵で暗号化したチケットを発行します。
- [LDAP](../GLOSSARY.md#term-ldap) を使う非 Windows アプリや機器では、平文 Simple Bind が [LDAP 署名](../GLOSSARY.md#term-ldap-signing)強制で拒否され、TLS 上の SASL バインドや TLS 終端ロードバランサー越しの構成はチャネルバインディングトークン（[Channel Binding Token](../GLOSSARY.md#term-ldap-channel-binding)、CBT）強制の影響を受けます。

**目次**

- [1. 概要：非 Windows 環境と AD DS の連携とは何か](#ch72-overview)
  - [1.1 非 Windows 環境と AD DS の連携とは何か](#ch72-overview-layers)
  - [1.2 標準プロトコルと用途別の3つの連携方式が解決する課題](#ch72-overview-why)
  - [1.3 全体像](#ch72-overview-flow)
- [2. 基本：連携方式・Linux 参加・ID マッピング・keytab・macOS・LDAP 保護の仕組み](#ch72-basics)
  - [2.1 3つの連携方式と障害が起きやすい境界](#ch72-overview-patterns)
  - [2.2 Linux ドメイン参加スタックと SSSD の役割](#ch72-linux-join-stack)
  - [2.3 UID／GID マッピングの2方式と共有ストレージの注意点](#ch72-id-mapping)
  - [2.4 サービス用 keytab の仕組みと生成ツールの違い](#ch72-service-keytab)
  - [2.5 macOS と AD DS の連携：従来の AD バインドと Kerberos SSO 拡張・Platform SSO](#ch72-macos-integration)
  - [2.6 アプライアンスと OSS の LDAP バインドと署名・チャネルバインディング強制の影響](#ch72-appliance-ldap)
  - [2.7 状態の確認に使う値とコマンド](#ch72-overview-observations)
  - [2.8 既存の MIT Kerberos レルムとの連携：レルム信頼と ksetup](#ch72-mit-realm)
- [3. 詳細：SSSD SID ハッシュ計算・暗号ソルト・GPO アクセス制御とバージョン差](#ch72-details)
  - [3.1 SSSD の SID ハッシュによるスライス割り当てと RID 上限](#ch72-sssd-idmap-hash)
  - [3.2 MS-KILE における Kerberos AES ソルトと主体名正規化](#ch72-kerberos-salt-canon)
  - [3.3 SSSD AD アクセスプロバイダーによる GPO ログオン権の評価](#ch72-sssd-gpo-access)
  - [3.4 Windows Server バージョン差と RC4 非推奨化の影響](#ch72-version-diff)
  - [3.5 設定値・既定値・上限の一覧](#ch72-values)
- [4. 実機で確かめる：ID マッピング切り替え・keytab 検証・GSSAPI バインドと切り分け](#ch72-hands-on)
  - [4.1 道具、権限、環境構成と状態変更の注意](#ch72-ho-tools)
  - [4.2 ldap_id_mapping の True／False 切り替えによる UID／GID の変化を確認する](#ch72-observe-id-mapping-toggle)
  - [4.3 サービス用 keytab による TGT 取得と暗号化の種類を確認する](#ch72-observe-http-keytab)
  - [4.4 マシン keytab と SASL GSSAPI による LDAP バインドと失敗時の挙動を確認する](#ch72-observe-gssapi-ldap)
  - [4.5 非 Windows 連携の障害切り分け手順](#ch72-diagnosis)
- [まとめ](#ch72-summary)
- [参考資料](#ch72-references)

<a id="ch72-overview" name="ch72-overview"></a>

## 1. 概要：非 Windows 環境と AD DS の連携とは何か

<a id="ch72-overview-layers" name="ch72-overview-layers"></a>

### 1.1 非 Windows 環境と AD DS の連携とは何か

AD DS の DNS（[第5章](05-dns-ad.md#ch05-overview)）、時刻同期（[第7章](07-windows-time.md#ch07-overview)）、LDAP セキュリティ（[第18章](18-ldap-security.md#ch18-overview)）、SPN（[第20章](20-service-publication-spn.md#ch20-overview)）、Kerberos（[第31章](31-kerberos.md#ch31-overview)）は、Windows だけでなく非 Windows 環境の認証やディレクトリ統合でも前提になります。

Linux サーバーへの Secure Shell（SSH）ログオンや Apache HTTP Server・Nginx・PostgreSQL・Java による SSO は、AD DS へ統合して運用できます。macOS 端末の認証やネットワーク機器・オープンソースソフトウェア（OSS）のアカウント照会も同様です。しかし、非 Windows 環境には [Netlogon](../GLOSSARY.md#term-netlogon) の[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)や LSA がありません。[Security Accounts Manager](../GLOSSARY.md#term-sam) Remote Protocol（SAMR）や Windows Management Instrumentation（WMI）といった Windows 固有の基盤も持ちません。それでも連携が成り立つのは、AD DS が標準プロトコルを実装しているためです。具体的には、DNS の [SRV レコード](../GLOSSARY.md#term-srv)、NTP、Kerberos v5（RFC 4120）および Generic Security Services Application Program Interface（GSSAPI）を利用します。ディレクトリ照会には LDAPv3（RFC 4511）と RFC 2307 互換の POSIX スキーマを使います[[1]](#ch72-ref-1)[[2]](#ch72-ref-2)[[3]](#ch72-ref-3)[[4]](#ch72-ref-4)[[12]](#ch72-ref-12)。

非 Windows 環境と AD DS の連携は、下位から上位へ依存する3つの層に分けて整理できます。

| 層 | 役割 | 主なプロトコルと部品 |
| --- | --- | --- |
| 層1：名前解決と時刻 | [ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）と KDC の探索、時刻差5分以内の維持 | DNS SRV レコード、NTP（`chrony`／`systemd-timesyncd` と [Windows Time サービス](../GLOSSARY.md#term-w32time)（W32Time））[[3]](#ch72-ref-3)[[14]](#ch72-ref-14) |
| 層2：認証と通信保護 | 身元の証明と盗聴・改ざん・中継の防止 | Kerberos v5（チケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）・[サービスチケット](../GLOSSARY.md#term-service-ticket)）、GSSAPI、LDAPS／StartTLS、SASL[[1]](#ch72-ref-1)[[3]](#ch72-ref-3)[[7]](#ch72-ref-7) |
| 層3：ID 解決とアクセス制御 | OS やアプリが扱う数値 ID・グループ・ログオン権の判定 | SID から POSIX UID／GID への変換、NSS／PAM、`sudo`、GPO ログオン権評価[[4]](#ch72-ref-4)[[9]](#ch72-ref-9) |

層1〜3の連携において、標準プロトコルだけで成り立つ範囲と別途の設計・運用が要る範囲は次のとおりです。

| 標準プロトコルで成り立つこと | 標準プロトコルだけでは成り立たず、別途の設計・運用が要ること |
| --- | --- |
| Windows 専用エージェントを入れずに、AD DS のアカウントとグループで認証・SSO・属性照会を統合できること | Windows クライアントと同じすべての GPO 設定（レジストリ・ソフトウェア配布など）を Linux や macOS へ適用する仕組みを用意すること |
| 層1〜3の設定と暗号化の種類・鍵世代・TLS 証明書がそろっていれば、OS やベンダーをまたいで相互運用できること | 異なる ID マッピング実装（SSSD 動的計算・RFC 2307・Winbind）の間で数値 UID／GID を一致させること |
| DC 側のセキュリティ強化（RC4 非推奨、LDAP 署名、CBT）に対して、AES 鍵と保護された LDAP バインドで対応できること | 古い RC4 専用 keytab や平文 Simple Bind が更新後の DC でも使い続けられるように、AES 鍵や LDAPS／StartTLS へ移行すること |

非 Windows 環境との連携の仕組みは、次の作業で必要になります。

- 運用：Linux サーバーの SSH ログオンや共有ストレージの所有権、macOS 端末の Kerberos SSO、アプライアンスの LDAP 照会を障害を起こさず運用し、障害時にどの層で止まったかを切り分ける
- セキュリティ：KB5073381 に伴う RC4 非推奨化への対応、DC の LDAP 署名強制およびチャネルバインディング強制で影響を受ける非 Windows クライアントの事前特定と修正、keytab の秘密鍵管理
- 移行：既存の UNIX／Linux 数値 UID 体系を AD DS へ統合する、macOS の従来の AD バインドから Kerberos SSO 拡張や Platform SSO へ移行する

<a id="ch72-overview-why" name="ch72-overview-why"></a>

### 1.2 標準プロトコルと用途別の3つの連携方式が解決する課題

非 Windows 環境と AD DS の連携には、次の要件があります。

- Linux・UNIX・macOS・ネットワーク機器・業務 OSS という異なる OS や実装に対して、AD DS を共通の認証・ディレクトリ基盤として使えること
- すべての非 Windows 機器へ Windows 固有のプロトコルや専用エージェントを実装しなくても、長期的に相互運用できること
- ホスト全体の統合管理、Web・データベース単位のパスワードレス SSO、軽量なディレクトリ照会という異なる用途に過不足なく対応できること

すべてのクライアント OS に Windows 固有の Netlogon や LSA 相当のクライアントを移植して保守し続ける方式では、Linux ディストリビューションや商用 UNIX、ネットワーク機器、組み込み OSS の多様性に対応できません。AD DS はインターネット標準の Kerberos v5・LDAPv3・DNS SRV・NTP・RFC 2307 スキーマを実装しており、非 Windows 側はこれらを用いて用途別の3つの連携方式（ホスト参加・サービス用 keytab・LDAP バインド）を使い分けます[[1]](#ch72-ref-1)[[2]](#ch72-ref-2)[[3]](#ch72-ref-3)[[4]](#ch72-ref-4)。macOS では、Directory Utility による AD バインドとモバイルアカウントが使われてきました。しかし、社外ネットワークでの到達性や、パスワードとキーチェーンの不整合が課題になったため、現在はローカルアカウントを基本とした Kerberos SSO 拡張や Platform SSO へ移行しています[[15]](#ch72-ref-15)[[16]](#ch72-ref-16)[[17]](#ch72-ref-17)。

Linux や macOS を AD と連携させるときは、ドメイン参加やコンピューターアカウント鍵の更新などを管理者が明示的に構成します。この構成では次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 連携方式の選択と障害境界の把握 | 用途に応じた方式を選び、4つの障害境界（DNS・時刻、鍵・暗号化の種類、ID 解決、通信保護・認可）を分離して管理する | 3つの連携方式の使い分け、段階別の検証手順 |
| Linux ホストの参加と自動保守 | コンピューターアカウントのパスワードとホスト keytab を継続的に更新しつつ、オフライン認証とアクセス制御を両立する | `realmd`＋`adcli`＋SSSD（または Samba Winbind）、定期的なコンピューターアカウント鍵の更新（SSSD 既定30日／Winbind 既定7日）、GPO ログオン権評価 |
| UID／GID の一貫性 | AD DS の可変長 SID と POSIX の32ビット整数を、共有ストレージを含めて矛盾なく対応付ける | 動的 SID ハッシュ計算（`ldap_id_mapping = True`）と RFC 2307 属性参照（`False`）の統一、[相対識別子](../GLOSSARY.md#term-rid)（RID）スライス設計 |
| サービス鍵の整合と暗号化の種類 | OS をドメイン参加させずに Kerberos SSO を復号し、kvno ずれや RC4 非推奨化での停止を防ぐ | サービス用 keytab（`ktpass`・`msktutil`）、AES128／256（`msDS-SupportedEncryptionTypes = 24`）、AES ソルトと DNS 正規化制御 |
| macOS の認証と移動運用 | 社内外を移動する Mac でパスワード同期と社内リソースへの Kerberos SSO を問題なく維持する | 従来の AD バインドからの移行、Kerberos SSO 拡張、[Entra ID](../GLOSSARY.md#term-entra-id) 連携の Platform SSO＋[Cloud Kerberos Trust](../GLOSSARY.md#term-cloud-kerberos-trust) |
| LDAP アプリと署名・CBT の強制 | Kerberos 非対応の機器や OSS が、DC の LDAP 署名・CBT 強制下でも安全かつ確実に認証できること | LDAPS／StartTLS＋Simple Bind、SASL GSSAPI 署名・暗号化、イベント 2886〜2889・3039 による強制前の影響調査 |

<a id="ch72-overview-flow" name="ch72-overview-flow"></a>

### 1.3 全体像

非 Windows 環境と AD DS を結ぶ3つの標準プロトコル層を[図72-1](#figure-72-non-windows-integration-01)に示します。

<a id="figure-72-non-windows-integration-01" name="figure-72-non-windows-integration-01"></a>

![図72-1 非 Windows 環境と AD DS を結ぶ3つの連携層](../images/72-non-windows-integration-01.png)

**図72-1**　非 Windows 環境と AD DS を結ぶ3つの連携層

[図72-1](#figure-72-non-windows-integration-01)のとおり、層1の DNS SRV と NTP が正しく動いていないと、層2の Kerberos チケット交換や保護された LDAP バインドは成立せず、層3の UID／GID 解決とアクセス制御も機能しません。非 Windows ホストでは各層を別々の設定ファイル（`/etc/resolv.conf`、`/etc/chrony.conf`、`/etc/krb5.conf`、`/etc/sssd/sssd.conf`、`/etc/nsswitch.conf`、`/etc/pam.d/`）で管理するため、設計でも切り分けでも下位層から順に確認します。

連携方式は用途と要件に応じて選びます。OS 全体のアカウントと認可を統合する場合は「方式1：ホストのドメイン参加」、OS を参加させず Web・データベースの SSO だけを受ける場合は「方式2：サービス単位 Kerberos」、Kerberos 非対応の機器や OSS 向けには「方式3：LDAP バインド連携」を選択します。方式ごとの特性と鍵の更新主体の違いは、[2.1節](#ch72-overview-patterns)の表で比較します。

<a id="ch72-basics" name="ch72-basics"></a>

## 2. 基本：連携方式・Linux 参加・ID マッピング・keytab・macOS・LDAP 保護の仕組み

<a id="ch72-overview-patterns" name="ch72-overview-patterns"></a>

### 2.1 3つの連携方式と障害が起きやすい境界

対象機器の役割と管理範囲に合わせて、3つの連携方式から選びます。3つの方式の特性、AD 側のオブジェクト、鍵の更新主体、運用上の注意点は次のとおりです。このほかに、既存の MIT Kerberos のレルムとレルム信頼で結ぶ方法と、ドメイン未参加の Windows を MIT のレルムで使う方法があります（[2.8節](#ch72-mit-realm)）。

| 観点 | 方式1：ホスト単位のドメイン参加 | 方式2：サービス単位の Kerberos 連携 | 方式3：LDAP バインド連携 |
| --- | --- | --- | --- |
| 主な実装 | `realmd`＋`adcli`＋SSSD、または Samba Winbind | Apache／Nginx（`mod_auth_gssapi`）、Java Authentication and Authorization Service（JAAS）、PostgreSQL、SQL Server on Linux | ファイアウォール、VPN 装置、スイッチ、GitLab・Grafana などの OSS |
| AD 側の対象 | コンピューターアカウント（`HOST$`） | サービス用ユーザーアカウント（またはコンピューター）＋SPN | 検索専用の低権限ユーザーアカウント |
| 鍵・資格情報の更新 | SSSD は既定30日周期で `adcli update` によりコンピューターアカウントのパスワードを更新し、Samba Winbind は `smb.conf` の `machine password timeout`（既定 604,800秒＝7日）に従って更新 | 管理者が keytab の再生成・配布・kvno 整合を管理 | バインド用アカウントのパスワードを管理者が定期更新 |
| パスワードの扱い | Kerberos チケット交換（平文送信なし） | クライアントはチケット提示のみ（平文送信なし） | TLS 暗号化通信路上でパスワードを送信（Simple Bind 時） |
| 認可・属性取得 | NSS／PAM による UID／GID、グループ、`sudo`、GPO 評価 | 認証が主目的（グループ認可は別途 LDAP 照会や [Privilege Attribute Certificate](../GLOSSARY.md#term-pac)（PAC）解析） | LDAP 検索フィルターと `memberOf` 属性でグループ判定 |
| 運用上の主な注意点 | UID／GID マッピング方式の統一と GPO ログオン権の把握 | `ktpass` 実行時の kvno 増加と RC4 非推奨への対応 | DC サーバー証明書の信頼、LDAP 署名強制・CBT との整合 |

Linux サーバーへ管理者が AD アカウントで SSH ログオンし、`sudo` 権限や共有ストレージのファイル所有権を AD グループで一元管理する場合は方式1を選びます。書き換えできないコンテナーやアプライアンス型の Web・データベースで OS のドメイン参加を避けつつ、Windows クライアントからのパスワードレス SSO だけを実現する場合は方式2を選びます。Kerberos に対応していないネットワーク機器や外部 OSS では、必ず TLS で通信路を保護した方式3を採用します。1台の Linux サーバーが方式1でドメイン参加しつつ、その上で動く Apache や PostgreSQL が別アカウントの keytab で方式2を併用する場合もあります。この構成では、OS のマシン keytab（`/etc/krb5.keytab`）とサービス専用の keytab（`/etc/krb5.http.keytab` など）を明確に分離し、権限と更新周期が干渉しないように管理してください。

<a id="ch72-overview-failure-boundaries" name="ch72-overview-failure-boundaries"></a>

非 Windows 環境と AD DS の間では、Windows 同士なら意識せずに済む仕様差や前提条件が障害の境界になります。[図72-2](#figure-72-non-windows-integration-03)に、障害が集中しやすい4つの境界と典型的な症状を示します。

<a id="figure-72-non-windows-integration-03" name="figure-72-non-windows-integration-03"></a>

![図72-2 非 Windows 連携で認証・認可が止まる主な箇所](../images/72-non-windows-integration-03.png)

**図72-2**　非 Windows 連携で認証・認可が止まる主な箇所

[図72-2](#figure-72-non-windows-integration-03)のとおり、認証・認可が進む順に4つの境界で典型的な障害が起きます。境界1の名前解決と時刻では、DNS SRV レコードを名前解決できない障害が多く、MIT Kerberos クライアントの既定動作による逆引き（PTR レコード）の正規化で、CNAME やロードバランサー配下のサービスに対して意図しない SPN を要求する問題も起きます[[10]](#ch72-ref-10)[[13]](#ch72-ref-13)。仮想マシンの一時停止や NTP 未同期で DC との時刻差が5分を超えると、Kerberos 要求が即座に拒否されます[[3]](#ch72-ref-3)。

境界2の鍵と暗号化の種類では、AD 側でパスワードが更新されたのにサービス側の keytab が古いまま残る kvno の世代ずれが代表的です。さらに 2026年4月の更新（KB5073381）の強制段階以降は、AD の `msDS-SupportedEncryptionTypes` が未設定（または `0`）のサービスアカウントに対する KDC の既定の暗号化の種類が `0x18`（AES128＋AES256）へ引き上げられました（明示設定された値は上書きされません）[[6]](#ch72-ref-6)。その結果、古い RC4 専用 keytab を使う非 Windows サービスは復号に失敗します[[6]](#ch72-ref-6)。

境界3の UID／GID 解決では、共有ストレージを参照する複数ホストで動的マッピングと RFC 2307 属性参照が混在する障害が代表的です。大規模ドメインで相対識別子（RID）が既定スライス幅（200,000）を超えたり、RFC 2307 モードで対象ユーザーに `uidNumber`／`gidNumber` が未設定だったりすると、ユーザーの名前解決に失敗したり、ファイルの所有者が一致しなくなったりします[[9]](#ch72-ref-9)。

境界4の通信保護と認可では、DC 側で LDAP 署名（`LDAPServerIntegrity = 2`）やチャネルバインディング（`LdapEnforceChannelBinding = 2`）を強制したタイミングで平文バインドや CBT 非対応の機器が拒否されます[[7]](#ch72-ref-7)[[8]](#ch72-ref-8)。さらに SSSD は既定で AD の GPO ログオン権を強制評価するため、Windows 向けの制限 GPO や DC への Server Message Block（SMB）通信（TCP 445）の遮断によって Linux の SSH ログオンだけが拒否されるケースもよく見られます[[9]](#ch72-ref-9)。

さらに詳しく：[3.1 SSSD の SID ハッシュによるスライス割り当てと RID 上限](#ch72-sssd-idmap-hash)、[3.2 MS-KILE における Kerberos AES ソルトと主体名正規化](#ch72-kerberos-salt-canon)、[3.3 SSSD AD アクセスプロバイダーによる GPO ログオン権の評価](#ch72-sssd-gpo-access)
実機で確かめる：[4.5 非 Windows 連携の障害切り分け手順](#ch72-diagnosis)

<a id="ch72-linux-join-stack" name="ch72-linux-join-stack"></a>

### 2.2 Linux ドメイン参加スタックと SSSD の役割

現行のエンタープライズ Linux（RHEL 系、Ubuntu、Debian など）を AD DS ドメインへ参加させる標準構成は、`realmd`・`adcli`・SSSD の3つのコンポーネントを組み合わせる方式です[[9]](#ch72-ref-9)[[10]](#ch72-ref-10)。それぞれの役割と DC との通信経路を[図72-3](#figure-72-non-windows-integration-04)に示します。

<a id="figure-72-non-windows-integration-04" name="figure-72-non-windows-integration-04"></a>

![図72-3 Linux ドメイン参加と認証・名前解決の構成要素](../images/72-non-windows-integration-04.png)

**図72-3**　Linux ドメイン参加と認証・名前解決の構成要素

[図72-3](#figure-72-non-windows-integration-04)は、Linux ホスト（`realmd`・`adcli`・SSSD）と AD DS（DC）の間で進むドメイン参加と日常認証のやり取りを示しています。

管理者が `realm discover ad.example.com` や `realm join ad.example.com` を実行すると、`realmd` はまず DNS の `_ldap._tcp.dc._msdcs.ad.example.com` などの SRV レコードを照会してドメインコントローラーの一覧を取得します。次に、見つかった DC へ Connectionless LDAP（CLDAP、UDP 389）の Netlogon ping を送り、ドメイン名、クライアントが属する [AD サイト](../GLOSSARY.md#term-ad-site)名、DC の書き込み可否を確認します[[10]](#ch72-ref-10)。DC の探索が終わると、`realmd` はメンバーシップ管理ツールの `adcli` を呼び出します。`adcli` は管理者の資格情報を使って AD DS へコンピューターアカウント（例：`LINUX01$`）を作成し、ランダムで強度の高いパスワードを設定します。続けて、`LINUX01$@AD.EXAMPLE.COM` や `host/linux01.ad.example.com@AD.EXAMPLE.COM` の AES128・AES256 鍵を `/etc/krb5.keytab` へ書き出します[[10]](#ch72-ref-10)。あわせて `realmd` は `/etc/sssd/sssd.conf` を生成し、NSS（`/etc/nsswitch.conf`）と PAM の設定を SSSD 経由へ切り替えて `sssd` サービスを起動します。

ドメイン参加後の日常動作では、**PAM によるユーザー認証**と **NSS／LDAP による ID・グループ照会**の2つの経路が分かれて動きます[[9]](#ch72-ref-9)。

- **PAM ユーザー認証（`pam_sss`）**：利用者が SSH などでログインすると、`pam_sss` が SSSD デーモンへ認証を依頼します。SSSD は KDC（TCP／UDP 88）と `AS-REQ`／`AS-REP` を交換して利用者の TGT を取得し、続けてホスト自身の `/etc/krb5.keytab` を使ってその TGT を検証します（`krb5_verify_init_creds` 相当）。これにより、偽装された KDC の応答を受け入れるなりすまし（KDC spoofing）を防ぎます[[9]](#ch72-ref-9)[[10]](#ch72-ref-10)。
- **NSS／LDAP による ID・グループ照会（`libnss_sss`）**：`id`、`getent`、`ls -l` といったユーザー・グループ情報の照会は `libnss_sss` が受け取り、まず `/var/lib/sss/mc` の高速メモリーキャッシュを参照します。キャッシュにない場合だけ SSSD デーモンへ問い合わせ、SSSD は `/etc/krb5.keytab` から**マシンプリンシパル（例：`LINUX01$`）の TGT** を取得したうえで、DC へ SASL GSSAPI で認証された LDAP バインドを行って属性を取得します[[9]](#ch72-ref-9)。

取得した属性と資格情報のハッシュは `/var/lib/sss/db` にキャッシュされるため、ネットワーク障害などで一時的に DC へ到達できない状態でも、過去にログオンした利用者のオフライン認証を継続できます。

コンピューターアカウントのパスワード更新も Windows メンバーと同様に自動化されます。SSSD の AD プロバイダーは既定で 30日周期（`ad_maximum_machine_account_password_age = 30`）で `adcli update` を呼び出し、AD DS 上のコンピューターパスワードと `/etc/krb5.keytab` を同期更新します[[9]](#ch72-ref-9)。この仕組みにより、長期稼働する Linux サーバーでも管理者が手動でマシン keytab を再発行する必要がありません。

Debian や Ubuntu の最小構成サーバーやコンテナー環境では、`realm join` の実行時に実務上よくある落とし穴があります。`realmd` は既定で `PackageKit` 経由の自動パッケージ導入を試みるため、`packagekit` が導入されていない最小環境では、必要なパッケージ（`sssd`、`adcli`、`libnss-sss`、`libpam-sss` など）をすべて手動で入れてあっても `realm join` が失敗する場合があります。この挙動を避けるには、必要なパッケージを事前に `apt` などで導入したうえで `realm join --install=/ ad.example.com` のように `--install=/` オプションを付けて PackageKit 呼び出しを抑止するか、`adcli join` を直接実行し、`/etc/sssd/sssd.conf` と PAM／NSS を手作業で構成してください。

Linux のドメイン参加には、SSSD 構成のほかに Samba の `winbindd`（Samba Winbind）を使う構成もあります。両者の使い分けを次の表に整理します。

| 比較項目 | `realmd`＋`adcli`＋SSSD | Samba Winbind（`winbindd`） |
| --- | --- | --- |
| 主な得意領域 | SSH ログオン、`sudo` 連携、GPO アクセス制御、オフラインキャッシュ | Linux 上で SMB ファイルサーバー（Samba `smbd`）を提供し、Windows クライアントから NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）／Kerberos 共有を受け入れる構成 |
| 認証・検索の仕組み | Kerberos＋SASL GSSAPI の LDAP 照会が中心 | Netlogon セキュアチャネルや SMB／[Remote Procedure Call](../GLOSSARY.md#term-rpc)（RPC）互換処理を含む |
| 構成の簡潔さ | `/etc/sssd/sssd.conf` 中心で管理しやすい | `smb.conf` の `idmap config` 設計が必要 |
| 併用の制約 | 同一ホストで Samba ファイル共有を公開する場合、Samba 4.8 以降では `winbindd` が必須となり、SSSD と ID マッピング範囲が衝突しない設計が要る | 単独で NSS／PAM と SMB 共有の双方を統合できる |

ファイルサーバーとして Windows クライアントへ SMB 共有を公開しない通常の Linux サーバーでは、構成が簡潔でオフラインキャッシュと GPO 制御に優れた `realmd`＋`adcli`＋SSSD が第一選択になります[[10]](#ch72-ref-10)。逆に、Linux 上で Samba による Windows 向けファイル共有を構築する場合は、最初から Samba Winbind を軸に ID マッピングを設計するほうがトラブルを避けられます。

<a id="ch72-observe-realm-keytab" name="ch72-observe-realm-keytab"></a>

#### 2.2.1 Linux ホストのドメイン参加状態とマシン keytab の表示

`realmd`・`adcli`・SSSD でドメイン参加が完了した Linux ホストでは、`realm list` に Kerberos メンバーとしての参加構成が表示され、`/etc/krb5.keytab` にコンピューターアカウント（`LINUX01$`）と `host/` SPN の AES128・AES256 鍵が格納されます。

```bash
# Linux ホスト上でドメイン参加状態とマシン keytab の先頭エントリを表示する
realm list
klist -ke /etc/krb5.keytab | head -n 10
```

<a id="ch72-screen-verify-66-02" name="ch72-screen-verify-66-02"></a>

![画面72-1 realm list による参加状態とマシン keytab の AES 鍵エントリ](../images/captures/VERIFY-69-02.png)

**画面72-1**　realm list による参加状態とマシン keytab の AES 鍵エントリ

[画面72-1](#ch72-screen-verify-66-02)の `realm list` の構成値と `klist -ke` の keytab エントリから次の状態が読み取れます。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `configured` | `kerberos-member` | Linux ホストが Kerberos メンバーとしてドメイン参加済みであることを示す |
| `server-software`／`client-software` | `active-directory`／`sssd` | 接続先が AD DS であり、認証・ID 解決を SSSD が処理していることを示す |
| `login-formats`／`login-policy` | `%U`／`allow-realm-logins` | ドメイン修飾なしの短いユーザー名形式と、レルムログオンの許可方針を示す |
| `KVNO`／`Principal`（`LINUX01$` および `host/`） | `2`・`LINUX01$@AD...`・`host/LINUX01@AD...`・`host/linux01.ad...@AD...`（`aes128-cts-hmac-sha1-96`・`aes256-cts-hmac-sha1-96`） | コンピューターアカウント本体（`LINUX01$`）とホスト SPN（`host/LINUX01`・`host/linux01...`）の AES128・AES256 鍵が kvno `2` で格納されている。`DEPRECATED:arcfour-hmac` が併記されていても、AES 鍵があるため現行の KDC と AES で通信できる |

さらに詳しく：[3.1 SSSD の SID ハッシュによるスライス割り当てと RID 上限](#ch72-sssd-idmap-hash)、[3.3 SSSD AD アクセスプロバイダーによる GPO ログオン権の評価](#ch72-sssd-gpo-access)

<a id="ch72-id-mapping" name="ch72-id-mapping"></a>

### 2.3 UID／GID マッピングの2方式と共有ストレージの注意点

AD DS はユーザーとグループを可変長の SID（例：`S-1-5-21-...-1501`）で一意に識別しますが、Linux カーネルと POSIX ファイルシステムは32ビット符号なし整数の UID と GID でファイル所有権やアクセス権を判定します。そのため Linux を AD DS と連携させるときは、SID と数値の UID／GID をどう対応付けるかを最初に決める必要があります。

SSSD の AD プロバイダーは、[図72-4](#figure-72-non-windows-integration-05)に示す2つのマッピング方式を備えています[[9]](#ch72-ref-9)。

<a id="figure-72-non-windows-integration-05" name="figure-72-non-windows-integration-05"></a>

![図72-4 UID／GID マッピングの二方式と共有ストレージへの影響](../images/72-non-windows-integration-05.png)

**図72-4**　UID／GID マッピングの二方式と共有ストレージへの影響

[図72-4](#figure-72-non-windows-integration-05)のとおり、動的マッピング（方式 A：`ldap_id_mapping = True`）と RFC 2307 属性参照（方式 B：`ldap_id_mapping = False`）では入力と出力の数値が異なり、同じ共有ストレージ上で混在させるとファイルの所有者が一致しなくなります。

方式 A（`ldap_id_mapping = True`）は `realm join` 時の既定動作です。SSSD は AD DS のオブジェクト SID（Domain SID と末尾の RID）だけを読み取り、決定的アルゴリズムで数値の UID／GID を算出します[[9]](#ch72-ref-9)。同じアルゴリズムとスライス設定を使う SSSD ホスト同士であれば、AD DS 側へ POSIX 属性を登録しなくても、全ホストで同一ユーザーに同じ数値（例：`uid=544601501`）が割り当たります。AD 側で UID の採番一覧や重複チェックを運用する必要がなく、新規ユーザーを作成した直後から Linux へログオンできる点が大きな利点です。

方式 B（`ldap_id_mapping = False`）は、[AD DS のスキーマ](../GLOSSARY.md#term-schema)に標準で定義されている RFC 2307 互換属性（`uidNumber`、`gidNumber`、`unixHomeDirectory`、`loginShell`、`gecos`）をそのまま読み取る方式です[[4]](#ch72-ref-4)[[9]](#ch72-ref-9)。既存の UNIX／Linux 環境から AD DS へ認証統合するとき、すでにファイルシステム上にあるファイル所有権（例：`uid=10051`）を変えずに引き継げる点が最大の利点です。なお、方式 B を選ぶと、AD DS 上に `uidNumber` と `gidNumber` のどちらか一方でも設定されていないユーザーや、`gidNumber` が設定されていないグループは Linux 側で名前解決されません。たとえばプライマリグループである `Domain Users` に `gidNumber` が入っていない場合、`id` の出力にグループ名が付かない数値だけが残ったり、グループ権限の判定から漏れたりします。

両方式の比較を表にまとめます。

| 観点 | 方式 A：動的マッピング（`ldap_id_mapping = True`） | 方式 B：RFC 2307 属性（`ldap_id_mapping = False`） |
| --- | --- | --- |
| AD 側の事前準備 | 不要（通常の AD ユーザー／グループのまま利用可能） | 対象ユーザーに `uidNumber`・`gidNumber`、対象グループに `gidNumber` を一意に設定する必要あり |
| 割り当てられる数値 | 大きな数値領域（既定 `200,000`〜`2,000,200,000`） | 管理者が指定した任意の数値（例：`10000` 番台） |
| 異なる実装間での一致 | SSSD 同士は一致するが、Samba Winbind の `rid` 方式や商用 NAS とは一致しない | AD の属性値を読むため、SSSD・Winbind・NAS 機器の間でも数値を統一できる |
| 既定のホーム／シェル | `sssd.conf` の `fallback_homedir`・`default_shell` を使用 | AD の `unixHomeDirectory`・`loginShell` を使用（未設定時はフォールバック） |
| 主な適用場面 | 新規構築の Linux 群、SSSD のみで統一された環境 | 既存 UID 体系の継承、Network File System（NFS）や商用 NAS と SSSD・Winbind が混在する環境 |

共有ストレージ（NFS や共有ファイルシステム）を参照するホスト群では、方式 A と方式 B を混在させないでください。本番稼働後に、計画なく切り替えることも避けてください。同一の `linuser1` であっても、方式 A のホストでは `544601501`、方式 B のホストでは `10051` として扱われます。NFSv3 や数値 UID ベースの共有マウントでは、片方のホストで作ったファイルが別ホストから所有者不明の数値表示や別ユーザー扱いになり、書き込み拒否や意図しないアクセス許可を招きます。やむを得ずマッピング方式を切り替える場合は、サービス停止枠を設けたうえで全対象ホストの `sssd.conf` を一斉変更し、SSSD キャッシュを消去（`sss_cache -E`）して再起動し、ローカルおよび共有ファイルシステムの所有権（`chown`）を計画的に移行してください。

<a id="ch72-observe-ad-posix-svc" name="ch72-observe-ad-posix-svc"></a>

#### 2.3.1 AD DS の POSIX 属性とサービスアカウントの暗号化の種類・kvno の表示

AD DS の標準スキーマには RFC 2307 の POSIX 属性（`uidNumber`・`gidNumber`・`unixHomeDirectory`・`loginShell`）が定義されており、サービスアカウントには Kerberos の暗号化の種類（`msDS-SupportedEncryptionTypes`）と鍵世代番号（`msDS-KeyVersionNumber`）が保持されています。検証用の[組織単位](../GLOSSARY.md#term-ou)（OU）である `OU=UnixSystems,DC=ad,DC=example,DC=com` に、試験用ユーザー `linuser1`（`uidNumber=10051`・`gidNumber=10050`・`unixHomeDirectory=/home/linuser1`・`loginShell=/bin/bash`）とグループ `unix-ops`（`gidNumber=10050`）を用意します。あわせて、SPN 形式の[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）と `msDS-SupportedEncryptionTypes=24` を設定した `svc-linweb` を用意しておくと、ドメインコントローラー上の PowerShell で次のとおり表示されます（作成・削除コマンドは[4.1節](#ch72-ho-tools)に示します）。

```powershell
# 1. 一般ユーザー linuser1 の POSIX（RFC 2307）属性を表示する
Get-ADUser linuser1 -Properties uidNumber,gidNumber,unixHomeDirectory,loginShell |
  Format-List SamAccountName,UserPrincipalName,uidNumber,gidNumber,unixHomeDirectory,loginShell

# 2. サービスアカウント svc-linweb の UPN・許可する暗号化の種類・kvno を表示する
Get-ADUser svc-linweb -Properties UserPrincipalName,'msDS-SupportedEncryptionTypes','msDS-KeyVersionNumber' |
  Format-List SamAccountName,UserPrincipalName,'msDS-SupportedEncryptionTypes','msDS-KeyVersionNumber'
```

<a id="ch72-screen-verify-66-01" name="ch72-screen-verify-66-01"></a>

![画面72-2 AD DS 上の POSIX 属性とサービスアカウントの暗号化の種類・kvno](../images/captures/VERIFY-69-01.png)

**画面72-2**　AD DS 上の POSIX 属性とサービスアカウントの暗号化の種類・kvno

[画面72-2](#ch72-screen-verify-66-01)に表示される `linuser1` の POSIX 属性と `svc-linweb` の暗号化の種類・kvno の値は次のとおりです。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `uidNumber`／`gidNumber` | `10051`／`10050` | `linuser1` に登録された RFC 2307 の数値 UID とプライマリ GID（`unix-ops` グループの `gidNumber` に対応） |
| `unixHomeDirectory`／`loginShell` | `/home/linuser1`／`/bin/bash` | `ldap_id_mapping = False` のときに Linux 側が採用するホームディレクトリとログインシェル |
| `msDS-SupportedEncryptionTypes` | `24` | `0x18`（`0x08` AES128 ＋ `0x10` AES256）。RC4 を含まない AES 構成であることを示す |
| `msDS-KeyVersionNumber` | `3` | `svc-linweb` の現行 kvno。サービス側 keytab の KVNO 列も `3` でなければ復号できない |

さらに詳しく：[3.1 SSSD の SID ハッシュによるスライス割り当てと RID 上限](#ch72-sssd-idmap-hash)
実機で確かめる：[4.2 ldap_id_mapping の True／False 切り替えによる UID／GID の変化を確認する](#ch72-observe-id-mapping-toggle)

<a id="ch72-service-keytab" name="ch72-service-keytab"></a>

### 2.4 サービス用 keytab の仕組みと生成ツールの違い

Linux や UNIX 上の Apache HTTP Server、Nginx、Java アプリケーション（Spring Security／Tomcat）、PostgreSQL、SQL Server on Linux では、Windows クライアントからの SSO を受け入れられます。この認証には Kerberos（Simple and Protected GSSAPI Negotiation Mechanism（SPNEGO）や GSSAPI）を使いますが、サービスを動かす OS 自体はドメイン参加していなくても動作します。その代わりに必要になるのが、サービスの長期鍵を格納したバイナリファイルである `keytab` です[[3]](#ch72-ref-3)[[5]](#ch72-ref-5)。

[図72-5](#figure-72-non-windows-integration-06)に、AD DS のサービスアカウントから keytab を生成し、クライアントのサービスチケットをローカルで復号するまでの流れを示します。

<a id="figure-72-non-windows-integration-06" name="figure-72-non-windows-integration-06"></a>

![図72-5 サービス keytab の生成・配置とチケット復号の流れ](../images/72-non-windows-integration-06.png)

**図72-5**　サービス keytab の生成・配置とチケット復号の流れ

[図72-5](#figure-72-non-windows-integration-06)のとおり、管理者は、AD DS 上のサービスアカウント（例：`svc-linweb`）へ SPN（`HTTP/linux01.ad.example.com`）と許可する暗号化の種類（`msDS-SupportedEncryptionTypes = 24`）を設定し、長期鍵を keytab ファイル（`/etc/krb5.http.keytab`）へ書き出してサービスホストへ配置します。クライアントが KDC から取得したサービスチケット（Ticket Granting Service（TGS）応答）を `Authorization: Negotiate` ヘッダーなどで提示すると、サービスは DC へ都度問い合わせることなく、手元の keytab にある鍵だけでチケットの暗号化部分を復号してクライアントの身元を検証します[[3]](#ch72-ref-3)。

復号が成立するには、サービスチケットに含まれる次の3つと keytab 内のエントリが完全に一致している必要があります。

- **主体名（SPN とレルム）**：例 `HTTP/linux01.ad.example.com@AD.EXAMPLE.COM`。レルム部は大文字が標準です。
- **鍵の世代番号（kvno）**：AD DS 側の `msDS-KeyVersionNumber` 属性と keytab 内の KVNO 列が一致している必要があります。
- **暗号化の種類（enctype）**：KDC がチケット暗号化に使った暗号化の種類（例：`aes256-cts-hmac-sha1-96`）に対応する鍵が keytab に入っている必要があります。

GSSAPI のアプリケーションはサービス名を `HTTP@linux01.ad.example.com` のような `service@host` の形式（`gss_nt_service_name`）で指定します。Windows の Security Support Provider Interface（SSPI）はこの形式を解釈しないため、Windows 側では `HTTP/linux01.ad.example.com@AD.EXAMPLE.COM` のような完全な SPN を使います[[31]](#ch72-ref-31)。SSPI と GSSAPI を組み合わせるアプリケーションでは、メッセージの保護にも対応する関数を使います。`GSS_Wrap`／`GSS_Unwrap` には `EncryptMessage`／`DecryptMessage` が、`gss_get_mic`／`gss_verify_mic` には `MakeSignature`／`VerifySignature` が対応します[[31]](#ch72-ref-31)。

特に 2026年4月の更新（KB5073381）の強制段階以降、AD DS の属性 `msDS-SupportedEncryptionTypes` が未設定（または `0`）のサービスアカウントに対する KDC の既定の暗号化の種類が AES128＋AES256（`0x18`＝10進数 `24`）へ引き上げられました[[6]](#ch72-ref-6)。なお、個別のアカウントに明示設定された値や DC の `DefaultDomainSupportedEncTypes` は上書きされません[[6]](#ch72-ref-6)。これにより、属性未設定のまま過去に RC4（`rc4-hmac`／`arcfour-hmac`）だけで生成された keytab を使っている非 Windows サービスは、KDC が AES で発行したサービスチケットを復号できず認証失敗を起こします[[6]](#ch72-ref-6)。新規作成時は必ず `AES256-SHA1`（または AES128 と AES256 の両方）で keytab を生成し、AD 側の `msDS-SupportedEncryptionTypes` を `24`（AES128＋AES256）または `16`（AES256 のみ）へ明示してください。

keytab を生成する代表的なツールには、Windows 側の `ktpass.exe` と、Linux 側の `msktutil`・`adcli` があります。それぞれの違いを表に整理します。

| 比較項目 | `ktpass.exe`（Windows DC／管理端末） | `msktutil`（Linux） | `adcli`（Linux） |
| --- | --- | --- | --- |
| 対象アカウント | ユーザーアカウント（またはコンピューター） | コンピューターアカウント（またはユーザー） | コンピューターアカウント（`adcli create-user` も可） |
| 実行場所と配布 | Windows 側で生成し、安全な経路で Linux へ転送 | Linux ホスト上から AD へ直接更新し、ローカルに keytab を書き出す | Linux ホスト上から AD へ直接更新し、ローカルに keytab を書き出す |
| パスワードと kvno の扱い | AD に対して `/mapuser` と `/pass` を付け、`-SetPass` でパスワード変更を抑止せずに実行すると AD のパスワードを再設定し、`kvno` が 1 増加する（オフライン生成のみの場合は AD を変更しない）。オフライン生成では `/kvno`（既定 1）で AD の kvno を指定する（[4.3節](#ch72-observe-http-keytab)）[[5]](#ch72-ref-5) | ランダム鍵を自動生成・更新できる。`--auto-update` による定期更新には `cron` や `systemd` タイマーの定期実行が必要（ホスト keytab を内蔵タイマー `ad_machine_account_password_renewal_opts` で自動更新する SSSD とは異なる） | コンピューターアカウントのパスワードと keytab の定期更新（`adcli update`）に対応（SSSD からは内蔵タイマーで自動呼び出し） |
| 運用上の注意点 | 同じアカウントで `ktpass /mapuser ... /pass` を別ホスト向けに再実行すると、前のホストの keytab が即座に失効する。1つのユーザーアカウントに対応付けられる keytab の主体は1つだけである（SPN は後から足せる）。既定では keytab に SPN に加えて UPN も設定する（`{-|+}setupn`）。`/mapuser` を付けると AD の `userPrincipalName` も `/princ` の値になる。既定の暗号化の種類が古い MIT の版に基づくため、`/crypto` を必ず指定する[[5]](#ch72-ref-5) | AD へのコンピューター作成／更新権限を持つ Kerberos チケットが要る | サービス専用アカウントよりホスト単位のコンピューター管理が主用途 |

`ktpass.exe` を使う際に最も多い事故は、複数台の Web サーバーで同じサービスアカウントを共有している状態で、1台の作業のために `ktpass /mapuser ... /pass` を（`-SetPass` でパスワード変更を抑止せず）再実行してしまうケースです。AD に対して `/pass` 付きで実行すると AD DS 上のパスワードが書き換わって `msDS-KeyVersionNumber` が進むため、同じアカウントを参照する他のすべてのサーバーの keytab が古い kvno になり、即座に復号失敗（`KRB_AP_ERR_MODIFIED`）を引き起こします[[5]](#ch72-ref-5)。複数ホストで 1つの仮想ホスト名（ロードバランサー配下の `HTTP/app.ad.example.com` など）を共有する場合は、1度だけ生成した keytab を安全な経路で全ノードへ配布するか、各ノードが別々の SPN・アカウントを持つ設計にします。keytab ファイルにはパスワードと同等の長期鍵が入るため、パーミッションはサービス実行ユーザーのみ読み取り可能（`0600` または `0640`）に制限し、転送元の一時ファイルは配布後に必ず削除してください。

`ktpass` の既定では、`/princ` に指定した主体名が SPN だけでなく UPN としても keytab ファイルに設定されます。また、`/mapuser` で1つのユーザーアカウントに結びつく主体は1つで、別の `/princ` で実行すると UPN は新しい値に置き換わります[[5]](#ch72-ref-5)。サービス用ユーザーアカウントの UPN が変わると、AES のソルトも変わります（[3.2節](#ch72-kerberos-salt-canon)）。`/pass` でパスワードも変わるので、前の keytab は使えなくなります。別のサービスには別のアカウントを用意してください。

Windows Server 2025 の DC で、サービス用のユーザーアカウント（UPN は `svc-web@ad.example.com`、SPN なし）に `ktpass` を 3通りに実行すると、AD の属性は次のようになります。どれも `/ptype KRB5_NT_PRINCIPAL /crypto AES256-SHA1` を付けています。

| 実行 | `userPrincipalName` | `servicePrincipalName` | `msDS-KeyVersionNumber` | keytab の kvno |
| --- | --- | --- | --- | --- |
| 実行前 | `svc-web@ad.example.com` | なし | `2` | — |
| (a) `/princ HTTP/web.ad.example.com@AD.EXAMPLE.COM /mapuser AD\svc-web /pass <パスワード>` | `HTTP/web.ad.example.com@AD.EXAMPLE.COM` | `HTTP/web.ad.example.com` | `3` | `3` |
| (b) (a) のあとに、同じ `/princ` で `/mapuser` を付けずに実行（`/pass` は付ける） | 変わらない | 変わらない | `3` のまま | `1` |
| (c) 同じアカウントに、別の `/princ HTTP/web2.ad.example.com@AD.EXAMPLE.COM` で `/mapuser` と `/pass` を付けて実行 | `HTTP/web2.ad.example.com@AD.EXAMPLE.COM` | `HTTP/web2.ad.example.com` と `HTTP/web.ad.example.com` | `4` | `4` |

`/mapuser` を付けると、`ktpass` は keytab だけでなく AD の `userPrincipalName` も `/princ` の値に書き換えます。別の `/princ` で実行し直すと、SPN は前の値を残したまま足されますが、UPN は新しい値に置き換わり、kvno も進みます。そのため、(a) で作った keytab は (c) のあとには使えません。`/mapuser` を付けない (b) は AD を変えず、keytab の kvno は既定の `1` になり、`ktpass` は `pType and account type do not match` の警告を出します。

`/princ` は大文字小文字を区別し、`ktpass` は UPN の大文字小文字と一致するかを検査しません。大文字小文字を区別する Kerberos の実装では、一致しないと事前認証で失敗することがあります[[5]](#ch72-ref-5)。

さらに詳しく：[3.2 MS-KILE における Kerberos AES ソルトと主体名正規化](#ch72-kerberos-salt-canon)、[3.4 Windows Server バージョン差と RC4 非推奨化の影響](#ch72-version-diff)
実機で確かめる：[4.3 サービス用 keytab による TGT 取得と暗号化の種類を確認する](#ch72-observe-http-keytab)

<a id="ch72-macos-integration" name="ch72-macos-integration"></a>

### 2.5 macOS と AD DS の連携：従来の AD バインドと Kerberos SSO 拡張・Platform SSO

macOS 端末を AD DS と連携させる方式は、従来の「Mac 本体のドメインバインド」から、ローカルアカウントを基本とした「Kerberos SSO 拡張」および Entra ID と連携する「Platform SSO」へ移行しています[[15]](#ch72-ref-15)[[16]](#ch72-ref-16)[[17]](#ch72-ref-17)。方式の違いは、Mac 本体を AD DS のコンピューターオブジェクトとして参加させるかどうか、および Kerberos TGT をどの経路で取得するかにあります。

#### 2.5.1 従来の AD バインド（Directory Utility／`dsconfigad`）と運用上の課題

macOS には Directory Utility（CLI では `dsconfigad`）による組み込みの Active Directory コネクタがあり、スキーマ拡張なしで Mac を AD DS ドメインへバインドできます[[15]](#ch72-ref-15)。Linux の SSSD と同様に、DNS SRV レコードで AD トポロジーを探索し、Kerberos で認証、LDAPv3 でユーザー・グループ情報を取得します[[15]](#ch72-ref-15)。[AD ドメイン](../GLOSSARY.md#term-domain)の機能レベルは少なくとも Windows Server 2008 以上が前提であり、[信頼関係](../GLOSSARY.md#term-ad-trust)を含むドメイン間で Kerberos AES 暗号を有効にしておく必要があります[[15]](#ch72-ref-15)。

従来の AD バインドでは、社外へ持ち出すノート型 Mac 向けに、AD アカウントの資格情報をローカルへキャッシュする**モバイルアカウント**（mobile account）が使われてきました[[15]](#ch72-ref-15)。しかし、モバイルアカウント構成では次の運用課題が繰り返し発生します。

- **社外でのパスワード変更による不整合**：DC へ到達できないネットワーク上で、Web ポータルなど別の経路から AD パスワードを変更すると、AD 側のパスワード、Mac のローカルログインパスワード、ログインキーチェーンのパスワードが食い違い、キーチェーンのロック解除失敗や認証ループを招きます。
- **ネットワーク到達性と FileVault 起動時の制約**：AD バインドは社内ネットワークから DC（DNS・Kerberos・LDAP）へ継続的に到達できる前提が強く、テレワーク中心の環境ではコンピューターアカウントのパスワード更新失敗やドメイン信頼関係の破損が起きやすくなります。

#### 2.5.2 Kerberos SSO 拡張（Extensible Enterprise SSO）によるオンプレミス AD 連携

上記の課題を解消するため、Apple は Mac を AD DS へバインドせず、**ローカルアカウント＋Kerberos SSO 拡張**（Extensible Enterprise SSO の構成プロファイル）を使う構成を推奨しています[[16]](#ch72-ref-16)。モバイルデバイス管理（MDM）から Kerberos SSO 拡張の構成プロファイルを配布すると、ドメイン未参加の Mac でも次の動作が成り立ちます[[16]](#ch72-ref-16)。

- **自動的な Kerberos TGT 取得**：社内ネットワークや VPN など AD DS へ到達できるネットワーク状態へ切り替わると、拡張機能が自動的に AD の KDC へ接続して Kerberos TGT を取得します。Safari や対応アプリが Kerberos 認証を求める社内サイト・SMB 共有へアクセスするときにも自動でチケットが使われます[[16]](#ch72-ref-16)。
- **AD パスワードとローカルパスワードの同期**：有効期限が近づいた際の通知や AD パスワード変更を拡張機能から行え、ローカルアカウントのパスワードを AD パスワードへ同期させる運用ができます[[16]](#ch72-ref-16)。

Kerberos SSO 拡張が安定して動くには、AD DS 側で次の要件を満たす必要があります。

- Mac から AD の DNS SRV レコード（`_kerberos._tcp.<ドメイン>`、`_ldap._tcp.dc._msdcs.<ドメイン>`）を名前解決でき、AD サイトに対応した KDC（TCP／UDP 88）へ到達できること
- 時刻同期（NTP）により DC との時刻差を5分以内に保つこと
- 構成プロファイルのレルム名を大文字（例：`AD.EXAMPLE.COM`）で指定し、対象サービスアカウントが AES128／AES256 暗号化の種類に対応していること[[6]](#ch72-ref-6)[[16]](#ch72-ref-16)

#### 2.5.3 Platform SSO と Cloud Kerberos Trust によるハイブリッド連携

Entra ID を併用する環境では、Apple の Kerberos SSO 拡張単体は Entra ID 認証の用途ではないため、Microsoft Enterprise SSO プラグインによる **macOS Platform SSO** を使います[[16]](#ch72-ref-16)[[17]](#ch72-ref-17)。前提は、macOS 14.6 Sonoma 以降、MDM 管理、Intune ポータルサイト 5.2408.0 以降の3つです。Platform SSO は Mac を Entra ID へ参加させ、ハードウェア結合鍵・スマートカード・Entra ID パスワードで Primary Refresh Token（PRT）を取得します[[17]](#ch72-ref-17)。

オンプレミス AD DS のリソース（SMB ファイル共有や社内 Web アプリなど）へも Kerberos SSO を行いたい場合は、AD DS 側で Microsoft Entra Kerberos（Cloud Kerberos Trust。[第73章 2.6節](73-hybrid-identity-entra-connect.md#ch73-cloud-kerberos-trust)）を構成したうえで、Apple の Kerberos SSO 拡張の MDM プロファイルを併用します[[17]](#ch72-ref-17)。Platform SSO は PRT に加えて、オンプレミス AD 用（`tgt_ad`）とクラウド用（`tgt_cloud`）の Kerberos TGT を macOS のネイティブ Kerberos スタックへ受け渡します。オンプレミス AD 用プロファイルで `usePlatformSSOTGT = true` と `performKerberosOnly = true` を設定すると、ローカルアカウントのまま Entra ID 認証からオンプレミス AD DS への Kerberos 認証までを一貫してつなげられます（取得済みの `tgt_ad`／`tgt_cloud` はターミナルで `app-sso platform -s` により確認できます）[[17]](#ch72-ref-17)。

macOS と AD DS の連携は、次の3つの構成に分けて比べられます[[15]](#ch72-ref-15)[[16]](#ch72-ref-16)[[17]](#ch72-ref-17)。

| 比較観点 | 従来の AD バインド（Directory Utility／`dsconfigad`） | Kerberos SSO 拡張（オンプレミス AD 単体） | Platform SSO＋Kerberos SSO 拡張（Entra ID 併用） |
| --- | --- | --- | --- |
| Mac の AD ドメイン参加 | 必要（AD にコンピューターオブジェクト作成） | 不要（ローカルアカウントを推奨） | 不要（Entra ID 参加＋MDM 管理） |
| 主な認証基盤 | オンプレミス AD DS（Kerberos＋LDAPv3） | オンプレミス AD DS（KDC へ直接 TGT 要求） | Entra ID（PRT）＋AD DS（Cloud Kerberos Trust で `tgt_ad` 連携） |
| パスワード同期・運用 | モバイルアカウントで社外変更時のキーチェーン不整合が起きやすい | 拡張機能から AD パスワード変更・ローカル同期・期限通知が可能 | Platform SSO で Entra ID 資格情報と統合し、パスワードレス鍵にも対応 |
| AD DS 側の主な要件 | [ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）2008 以上、AES 対応、DC への常時または定期到達 | DNS SRV 解決、KDC（88）到達、AES 対応、NTP 同期 | 上記に加え、AD DS 側への `AzureADKerberos`（Cloud Kerberos Trust）構成 |

さらに詳しく：[3.4 Windows Server バージョン差と RC4 非推奨化の影響](#ch72-version-diff)、[第73章 2.6節](73-hybrid-identity-entra-connect.md#ch73-cloud-kerberos-trust)

<a id="ch72-appliance-ldap" name="ch72-appliance-ldap"></a>

### 2.6 アプライアンスと OSS の LDAP バインドと署名・チャネルバインディング強制の影響

ネットワーク機器（ファイアウォール、VPN 装置、無線 LAN コントローラー）や、Kerberos 認証を持たない OSS アプリケーションは、AD DS を LDAPv3 ディレクトリとして参照します。一般的には「検索専用のバインドアカウントでユーザーの識別名（[DN](../GLOSSARY.md#term-dn)）を検索し、取得した DN と利用者の入力パスワードで再度 LDAP バインドして認証する」2段階方式を採ります。検索フィルターに `memberOf`（入れ子グループを展開する場合は `memberOf:1.2.840.113556.1.4.1941:=<グループDN>` の一致規則オブジェクト識別子（OID））を組み合わせることで、特定のセキュリティグループに属する利用者だけを許可する認可も実装できます。

このとき最も影響が大きいのが、DC 側で強化されている LDAP 通信保護（LDAP 署名 `LDAPServerIntegrity` とチャネルバインディング `LdapEnforceChannelBinding`）との整合です[[7]](#ch72-ref-7)[[8]](#ch72-ref-8)。Windows Server 2025 の新規展開 DC では、LDAP 署名が既定で必須、チャネルバインディングが既定で「サポートされている場合（When supported）」になっています（既定値とアップグレード差は[第18章 3.1節](18-ldap-security.md#ch18-server-defaults)）。[図72-6](#figure-72-non-windows-integration-07)に、4つの LDAP バインド方式と DC 側の応答の違いを示します。

<a id="figure-72-non-windows-integration-07" name="figure-72-non-windows-integration-07"></a>

![図72-6 アプライアンスと OSS の LDAP バインド方式と保護要件](../images/72-non-windows-integration-07.png)

**図72-6**　アプライアンスと OSS の LDAP バインド方式と保護要件

[図72-6](#figure-72-non-windows-integration-07)の4つの組み合わせ（SASL 連携を TLS 併用の有無で分けたもの）は、DC の強制ポリシー下で次のように挙動が分かれます[[7]](#ch72-ref-7)[[8]](#ch72-ref-8)。

| LDAP バインド方式 | `LDAPServerIntegrity = 2`（署名必須）の挙動 | `LdapEnforceChannelBinding = 2`（CBT 常時強制）の挙動 | 非 Windows 機器・アプリ側の注意点 |
| --- | --- | --- | --- |
| 1. 平文 Simple Bind（TCP 389） | **拒否**（結果コード 8：`Stronger authentication required`） | TLS 未使用のため対象外（署名要件で先に拒否） | パスワードが平文送信されるため廃止し、LDAPS／StartTLS へ移行する |
| 2. LDAPS（636）／StartTLS（389）＋ Simple Bind | **許可**（TLS 暗号化通信路が署名要件を満たす） | **原則許可**（Simple Bind 自体は CBT 検証の対象外）[[8]](#ch72-ref-8) | DC サーバー証明書の認証局（[CA](../GLOSSARY.md#term-ca)）信頼・サブジェクト代替名（SAN）一致・失効確認が必要。TLS 終端ロードバランサー越しでも Simple Bind 自体は通るが、証明書名の不一致に注意 |
| 3. SASL GSSAPI（TCP 389、署名・暗号化あり） | **許可**（SASL の `auth-int`／`auth-conf` が署名要件を満たす） | TLS 未使用のため CBT 検証の対象外 | 未署名 SASL は拒否。クライアント側で `minssf`／署名・暗号化を有効にする |
| 4. LDAPS／StartTLS ＋ SASL（GSSAPI／NTLM） | **許可** | **有効な CBT が必須**。CBT 未送信または不一致は拒否（`1` では CBT 非対応のクライアントは許可）[[8]](#ch72-ref-8) | 古い OpenLDAP／Java／Python ライブラリーは CBT を送れない場合がある。また、**TLS 終端ロードバランサーやリバースプロキシ**が間に入るとクライアント側と DC 側で TLS 証明書ハッシュが異なり CBT 不一致で失敗する |

「1. 平文 Simple Bind（TCP 389）」は DN とパスワードがネットワーク上を平文で流れるため盗聴・改ざんの危険があり、DC 側で `LDAPServerIntegrity = 2`（署名を要求）が有効な環境では接続自体が拒否されます[[7]](#ch72-ref-7)。

「2. LDAPS（636）／StartTLS（389）＋ Simple Bind」は、アプライアンスや OSS で最も広く使われる安全な構成です。LDAPS は接続開始時から TCP 636 上で TLS トンネルを確立し、StartTLS は TCP 389 で平文接続した直後に拡張操作（OID `1.3.6.1.4.1.1466.20037`）で TLS へ昇格します。どちらも TLS によって通信路が暗号化されるため、DC の LDAP 署名要求（`LDAPServerIntegrity = 2`）を満たします[[7]](#ch72-ref-7)。アプライアンス側には、DC のサーバー証明書を発行した CA のルート証明書（および中間 CA 証明書）を信頼ストアへ登録してください。そのうえで、証明書の SAN の DNS 名と接続先完全修飾ドメイン名（FQDN）の一致、および[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）確認の成否を確かめてください。Simple Bind は TLS 層と認証層を結び付ける CBT の対象外であるため、DC で `LdapEnforceChannelBinding = 2`（常時強制）を有効にしても Simple Bind over LDAPS／StartTLS 自体は CBT 違反になりません[[8]](#ch72-ref-8)。

「3・4. SASL GSSAPI（Kerberos 認証＋署名・暗号化）」は、SSSD や OpenLDAP クライアント（`ldapwhoami -Y GSSAPI` など）が使う方式です。クライアントは TGT から `ldap/<DC の FQDN>` のサービスチケットを取得してバインドし、SASL 層で署名（`auth-int`）や暗号化（sealing、`auth-conf`）をネゴシエートするため、TCP 389 のままでも LDAP 署名要求を満たします[[7]](#ch72-ref-7)。実際に署名のみになるか暗号化まで有効になるかは、クライアントとサーバー双方の SASL セキュリティプロパティ（`ssf`／`maxssf`）およびすでに TLS が有効かどうかに依存します。一方、LDAPS や StartTLS の上で SASL GSSAPI または SASL NTLM を行う構成では、DC が `LdapEnforceChannelBinding = 2`または `1`（When supported）を適用している場合に注意が要ります。この構成では、`2` のときクライアントが TLS サーバー証明書に基づく正しい CBT を送る必要があり、古い OpenLDAP・Java ライブラリーなど CBT を送出できないクライアントのバインドは拒否されます。`1` では CBT に対応しないクライアントは許可され、CBT を送るクライアントのトークンが不正なとき（クライアントと DC の間に TLS を終端するロードバランサーが存在して双方の見ているサーバー証明書が異なる場合など）に拒否されます[[8]](#ch72-ref-8)。そのため SASL GSSAPI を使うときは、TCP 389＋SASL 署名・暗号化を使うか、TLS パススルー構成かつ CBT 対応版ライブラリーへ更新してください（LDAP 署名と CBT の詳細は[第18章 2.4節](18-ldap-security.md#ch18-channel-binding)）。

Windows Server 2025 の DC は、暗号化されていない LDAP 接続での機密属性（例：レガシー LAPS の `ms-Mcs-AdmPwd`）の扱いにも制限をかけます。非 Windows の LDAP クライアントが暗号化なしで検索すると、機密属性は結果から除かれ、クライアントにエラーは返りません（イベント 3079）。暗号化なしで追加・変更すると `INSUFF_ACCESS_RIGHTS` で失敗します（イベント 3080・3081）。Windows Server 2025 のメンバー サーバーと Windows 11 24H2 の LDAP クライアントは既定で暗号化するため対象外です。LDAPS／StartTLS を使うか、LDAP クライアントに暗号化の設定（SASL の `auth-conf` など）を有効にして解消します[[32]](#ch72-ref-32)。

LDAP 署名や CBT を強制へ切り替える前には、全 DC の `Directory Service` ログ（ソース：`Microsoft-Windows-ActiveDirectory_DomainService`）で次のイベント ID を観測し、影響を受ける非 Windows クライアントの IP アドレスとバインド主体を事前に洗い出します[[7]](#ch72-ref-7)[[8]](#ch72-ref-8)。

| イベント ID | 記録条件・周期 | 読み方と強制前の確認での使い方 |
| --- | --- | --- |
| `2886` | 署名強制が未設定（None）のとき、起動時および 24時間ごと | DC が LDAP 署名を強制していないことを示す通知[[8]](#ch72-ref-8) |
| `2887` | 署名強制が未設定で、過去 24時間に未署名 SASL または平文 Simple Bind が 1件以上あったとき（24時間ごと） | 影響を受けるクライアントが存在することを示す集計通知。件数が 0 になるまで強制へ進めない[[7]](#ch72-ref-7)[[8]](#ch72-ref-8) |
| `2888` | 署名強制を有効にした後、未署名バインドを拒否したとき（24時間ごと） | 強制後に拒否された接続の集計[[7]](#ch72-ref-7) |
| `2889` | 診断ログ レベル `16 LDAP Interface Events` を `2`（Basic）へ上げたとき、未署名・平文バインドごとに記録 | 接続元 IP アドレスと認証主体、バインド種別（未署名 SASL か平文 Simple Bind か）を特定できる[[7]](#ch72-ref-7)[[8]](#ch72-ref-8) |
| `3039` | CBT が `When supported`（`1`）または `Always`（`2`）のとき、TLS 上の SASL バインドで CBT 検証に失敗した場合に記録 | CBT 形式不正・TLS 終端機器による不一致・CBT 対応クライアントからの未送出を特定できる。`3039` は診断ログ `16 LDAP Interface Events` をレベル 2 にしたときに記録される。同じ条件で、`3074` は不正な形式の CBT を送ったクライアント、`3075` は CBT 対応クライアントが CBT を送らなかった場合の個別の記録[[8]](#ch72-ref-8) |

さらに詳しく：[3.4 Windows Server バージョン差と RC4 非推奨化の影響](#ch72-version-diff)、[第18章 2.8節](18-ldap-security.md#ch18-policy-rollout)
実機で確かめる：[4.4 マシン keytab と SASL GSSAPI による LDAP バインドと失敗時の挙動を確認する](#ch72-observe-gssapi-ldap)

<a id="ch72-overview-observations" name="ch72-overview-observations"></a>

### 2.7 状態の確認に使う値とコマンド

非 Windows 連携の設計確認と障害調査では、AD DS 側の属性・イベントと Linux・macOS 側の設定・キャッシュを突き合わせて読みます。確認に使う主な値と取得方法は次のとおりです。

| 確認する値・記録 | 何を示すか | 主な確認方法（コマンド・ログ） | 説明と実例の節 |
| --- | --- | --- | --- |
| `uidNumber`・`gidNumber`・`unixHomeDirectory`・`loginShell` | AD DS に保存された RFC 2307 の POSIX 属性 | `Get-ADUser <名> -Properties uidNumber,gidNumber,unixHomeDirectory,loginShell` | [2.3節](#ch72-id-mapping)、[2.3.1節](#ch72-observe-ad-posix-svc) |
| `msDS-SupportedEncryptionTypes`・`msDS-KeyVersionNumber` | AD アカウントが許可する Kerberos の暗号化の種類と現行 kvno | `Get-ADUser <名> -Properties msDS-SupportedEncryptionTypes,msDS-KeyVersionNumber` | [2.4節](#ch72-service-keytab)、[2.3.1節](#ch72-observe-ad-posix-svc) |
| Linux のドメイン参加構成状態 | `realmd` が認識するレルム、クライアント実装、ログイン方針 | `realm list` | [2.2節](#ch72-linux-join-stack)、[2.2.1節](#ch72-observe-realm-keytab) |
| keytab 内の鍵一覧 | 保存された主体名、kvno、暗号化の種類（AES／RC4） | `klist -ke /etc/krb5.keytab`、`klist -ke /etc/krb5.http.keytab` | [2.4節](#ch72-service-keytab)、[2.2.1節](#ch72-observe-realm-keytab)、[4.3節](#ch72-observe-http-keytab) |
| Linux 上の UID／GID 解決結果 | SSSD が NSS 経由で返した数値 UID・GID と所属グループ | `id <ユーザー>`、`getent passwd <ユーザー>`、`grep ldap_id_mapping /etc/sssd/sssd.conf` | [2.3節](#ch72-id-mapping)、[4.2節](#ch72-observe-id-mapping-toggle) |
| macOS の Kerberos チケットと SSO 状態 | Platform SSO で取得された `tgt_ad`／`tgt_cloud`、Kerberos SSO 拡張の構成一覧、AD バインド状態 | `klist`、`app-sso platform -s`（Platform SSO）、`app-sso -l`（SSO 拡張一覧）、`dsconfigad -show` | [2.5節](#ch72-macos-integration) |
| keytab によるチケット取得と SASL バインド | 鍵・ソルト・kvno の整合と Kerberos 経由の LDAP 認証成否 | `kinit -k -t <keytab> <主体名>`、`klist`、`ldapwhoami -Y GSSAPI -H ldap://<DC>` | [2.4節](#ch72-service-keytab)、[4.3節](#ch72-observe-http-keytab)、[4.4節](#ch72-observe-gssapi-ldap) |
| DC 側の監査・運用イベント | チケット発行の暗号化の種類や未署名 LDAP バインド・CBT 検証失敗の記録 | Security ログ（4768・4769・4771）、Directory Service ログ（2886〜2889・3039） | [2.6節](#ch72-appliance-ldap)、[4.5節](#ch72-diagnosis) |

<a id="ch72-mit-realm" name="ch72-mit-realm"></a>

### 2.8 既存の MIT Kerberos レルムとの連携：レルム信頼と ksetup

組織にすでに Massachusetts Institute of Technology（MIT）の Kerberos などの非 Windows の KDC があり、利用者がそのレルムの主体を持っている場合は、AD DS のドメインとそのレルムの間にレルム信頼を結べます。レルム間の認証では、2つのレルムがレルム間鍵を共有し、それぞれの TGS を相手のレルムに主体として登録します。鍵は方向ごとに別にできます[[3]](#ch72-ref-3)。TGS の主体名は、`krbtgt` と、その TGT を受け入れるレルムの名前からなります。たとえば `MIT.EXAMPLE.COM` の利用者が AD DS 側のサービスを使うときは、`MIT.EXAMPLE.COM` の KDC が `krbtgt/AD.EXAMPLE.COM@MIT.EXAMPLE.COM` の TGT を発行します[[3]](#ch72-ref-3)。

AD DS が `MIT.EXAMPLE.COM` を信頼する場合の設定は次のとおりです。

| 作業 | 実行する場所とコマンド | 注意点 |
| --- | --- | --- |
| 相手のレルムの KDC を登録する | DC で `ksetup /addkdc MIT.EXAMPLE.COM kdc1.mit.example.com` | DC はこの設定を使って、相手のレルムの KDC を探す。設定は `HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Domains` に保存され、再起動後に使われる[[19]](#ch72-ref-19)[[20]](#ch72-ref-20) |
| レルム信頼を作る | DC で `netdom trust AD.EXAMPLE.COM /domain:MIT.EXAMPLE.COM /add /realm /passwordt:*` | `AD.EXAMPLE.COM` が `MIT.EXAMPLE.COM` を信頼する一方向の信頼になる。`/realm` には `/passwordt` が必要。信頼のパスワードは Windows 側にだけ設定され、相手のレルムの資格情報は要らない[[18]](#ch72-ref-18) |
| 推移性を設定する | DC で `netdom trust AD.EXAMPLE.COM /domain:MIT.EXAMPLE.COM /transitive:yes` | `/transitive` は非 Windows のレルムとの信頼にだけ使える。値を付けないと現在の設定を表示する[[18]](#ch72-ref-18) |
| 信頼の暗号化の種類を設定する | DC で `ksetup /setenctypeattr MIT.EXAMPLE.COM AES256-CTS-HMAC-SHA1-96 AES128-CTS-HMAC-SHA1-96` | 複数の暗号化の種類は空白で区切る。1回に指定できるドメインは1つ[[19]](#ch72-ref-19)[[21]](#ch72-ref-21) |
| 相手のレルムに TGS の主体を作る | `MIT.EXAMPLE.COM` の KDC で `krbtgt/AD.EXAMPLE.COM@MIT.EXAMPLE.COM` を作る（双方向にするなら `krbtgt/MIT.EXAMPLE.COM@AD.EXAMPLE.COM` も） | Windows 側の信頼と同じレルム間鍵を持たせる[[3]](#ch72-ref-3)。作り方は相手の KDC の製品の資料に従う |
| 相手の主体を AD のユーザーへ対応付ける | 対象ユーザーの `altSecurityIdentities` 属性に `Kerberos:user1@MIT.EXAMPLE.COM` を加える | Kerberos は、対応付けたユーザーのアカウントからトークンを作る[[28]](#ch72-ref-28) |

`altSecurityIdentities` は複数の値を持てる属性で、X.509 証明書の対応付けにも使われます[[28]](#ch72-ref-28)。相手のレルムの利用者には対応付けたユーザーのトークンが作られるので、そのユーザーの所属グループと[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）で認可できます[[28]](#ch72-ref-28)。推移性で対象の範囲がどう変わるかは[第29章 2.4.5節](29-trusts.md#ch29-trust-types-and-transitivity-70df25f)を参照してください。

Windows Server 2025 の DC で、AD DS 側だけでレルム信頼を作り、`netdom trust ... /transitive` で読むと、作った直後は `The trust is not transitive.` と表示されます。`/transitive:yes` を実行すると表示は `The trust is transitive.` に変わり、`Get-ADTrust` の `TrustAttributes` は `0`（`DisallowTransivity: False`）になります。

`netdom trust AD.EXAMPLE.COM /domain:MIT.EXAMPLE.COM /remove /force` でレルム信頼を削除できます。対象ユーザーの `altSecurityIdentities` には、`Set-ADUser <ユーザー> -Add @{altSecurityIdentities='Kerberos:user1@MIT.EXAMPLE.COM'}` で値を加えられます。

逆に、ドメインに参加していない Windows のコンピューターを、MIT Kerberos のレルムのクライアントとして使うこともできます。ksetup でレルムを設定すると、利用者はそのレルムのアカウントでサインインできます[[19]](#ch72-ref-19)。主な設定は次のとおりです。

| 設定 | コマンド | 注意点 |
| --- | --- | --- |
| レルムを設定する | `ksetup /setrealm MIT.EXAMPLE.COM` | DC では設定できない（警告が出て失敗する）[[22]](#ch72-ref-22) |
| KDC を登録する | `ksetup /addkdc MIT.EXAMPLE.COM kdc1.mit.example.com` | KDC 名を省くと DNS で KDC を探す[[20]](#ch72-ref-20) |
| パスワード変更のサーバーを登録する | `ksetup /addkpasswd MIT.EXAMPLE.COM kdc1.mit.example.com` | レルムが Kerberos のパスワード変更プロトコルに対応している場合に使う[[25]](#ch72-ref-25) |
| コンピューターのパスワードを設定する | `ksetup /setcomputerpassword <パスワード>` | コンピューターのアカウント（ホスト主体）のパスワードを設定する。反映には再起動が必要[[19]](#ch72-ref-19)[[23]](#ch72-ref-23) |
| 主体をローカルアカウントへ対応付ける | `ksetup /mapuser * *` | レルムの各アカウントを同じ名前のローカルアカウントへ対応付ける。外部の KDC とレルムの設定を変えたら再起動が必要[[24]](#ch72-ref-24) |

ksetup では、レルムの設定を複数のコンピューターへ配布できません[[20]](#ch72-ref-20)。[グループポリシー](../GLOSSARY.md#term-group-policy)で配る場合は、「Define interoperable Kerberos V5 realm settings」（`Kerberos.admx` の MitRealms）を使います[[27]](#ch72-ref-27)。この設定は「コンピューターの構成 > ポリシー > [管理用テンプレート](../GLOSSARY.md#term-admx-adml) > システム > Kerberos」にあり、相互運用する Kerberos V5 のレルムと KDC を指定します[[27]](#ch72-ref-27)。

さらに詳しく：[3.2 MS-KILE における Kerberos AES ソルトと主体名正規化](#ch72-kerberos-salt-canon)、[3.4 Windows Server バージョン差と RC4 非推奨化の影響](#ch72-version-diff)

<a id="ch72-details" name="ch72-details"></a>

## 3. 詳細：SSSD SID ハッシュ計算・暗号ソルト・GPO アクセス制御とバージョン差

<a id="ch72-sssd-idmap-hash" name="ch72-sssd-idmap-hash"></a>

### 3.1 SSSD の SID ハッシュによるスライス割り当てと RID 上限

前提：[2.3 UID／GID マッピングの2方式と共有ストレージの注意点](#ch72-id-mapping)

SSSD で `ldap_id_mapping = True` が有効なとき、SSSD はドメインごとに独立した数値範囲（スライス）を割り当て、その基底値へオブジェクトの RID を足して POSIX の UID／GID を算出します[[9]](#ch72-ref-9)。[図72-7](#figure-72-non-windows-integration-08)に、この計算手順と RID 上限を超えた場合の分岐を示します。

<a id="figure-72-non-windows-integration-08" name="figure-72-non-windows-integration-08"></a>

![図72-7 SSSD の SID ハッシュによるスライス割り当てと RID 上限](../images/72-non-windows-integration-08.png)

**図72-7**　SSSD の SID ハッシュによるスライス割り当てと RID 上限

[図72-7](#figure-72-non-windows-integration-08)の計算手順に沿って、まず SSSD は AD ドメインの Domain SID（例：`S-1-5-21-xxxxxxxxxx-yyyyyyyyyy-zzzzzzzzzz`）を入力として、非暗号学的ハッシュ関数である MurmurHash3（32ビット）を計算します[[9]](#ch72-ref-9)。既定値は `ldap_idmap_range_min = 200,000`、`ldap_idmap_range_max = 2,000,200,000`、1スライスの幅 `ldap_idmap_range_size = 200,000` です。したがって利用可能なスライス数は `(2,000,200,000 - 200,000) ÷ 200,000 = 10,000` 個になります。SSSD は得られたハッシュ値をこのスライス数で剰余し、そのドメインのスライス番号を決めます。スライスの基底値は次の式で求まります[[9]](#ch72-ref-9)。

`スライス基底値 = ldap_idmap_range_min + (スライス番号 × ldap_idmap_range_size)`

たとえばスライス基底値が `544,600,000` になったドメインでは、RID `513`（Domain Users）は `544,600,513`、RID `1500` のグループは `544,601,500`、RID `1501` のユーザーは `544,601,501` に決まります。入力の Domain SID とスライス設定が同じであれば、中央の ID 管理サーバーを置かなくても、異なる Linux ホストすべてで完全に同じ数値が再現されます。複数ドメインや信頼された別[フォレスト](../GLOSSARY.md#term-forest)のユーザーが混在しても、Domain SID が異なるため別スライスへ分離され、数値 UID の衝突を避けられます。

大規模ドメインや長年運用されたドメインでは、ここで RID 上限の落とし穴が生じます。既定の 1スライス幅は `200,000` であるため、累積作成数が多いドメインでユーザーの RID が `200,000` 以上になると一次スライスに収まりません[[9]](#ch72-ref-9)。新しいバージョンの SSSD は `ldap_idmap_autorid_compat = False`（既定）のもとでセカンダリスライス（`Domain SID` とインデックスから追加ハッシュを計算）を自動割り当てします。しかし、古い SSSD や `ldap_idmap_range_size` の設定がホスト間で食い違っている環境では、RID 200,000 以上のユーザーだけ `id` で解決できない事象や、ホストごとに別スライスへ落ちて所有権がずれる事象が発生します。すでにオブジェクト数や累積 RID が 200,000 に近い大規模ドメインで動的マッピングを採用する場合は、**最初のホストを参加させる前の設計段階**で全ホスト共通の `ldap_idmap_range_size`（例：`1,000,000` や `2,000,000`）を決めてください。あるいは RFC 2307 属性による固定管理（`ldap_id_mapping = False`）を選択します。

実機で確かめる：[4.2 ldap_id_mapping の True／False 切り替えによる UID／GID の変化を確認する](#ch72-observe-id-mapping-toggle)

<a id="ch72-kerberos-salt-canon" name="ch72-kerberos-salt-canon"></a>

### 3.2 MS-KILE における Kerberos AES ソルトと主体名正規化

前提：[2.4 サービス用 keytab の仕組みと生成ツールの違い](#ch72-service-keytab)

Kerberos の RC4-HMAC 鍵はパスワードの UTF-16LE に対する MD4 ハッシュ（NT ハッシュ）であり、ソルトを使いませんでした。これに対して AES128／AES256（`aes128-cts-hmac-sha1-96`、`aes256-cts-hmac-sha1-96`）の長期鍵は、パスワードと**ソルト文字列**から PBKDF2-HMAC-SHA1（反復 4,096回）で導出されます[[1]](#ch72-ref-1)[[3]](#ch72-ref-3)。このソルトの導出規則は `[MS-KILE]` で厳密に定められているため、非 Windows 側で keytab を手動生成したり `kinit` したりするときに誤りが起きやすくなります。[図72-8](#figure-72-non-windows-integration-09)に、ユーザーアカウントとコンピューターアカウントのソルト導出の違い、および `ktpass /pass` による kvno ずれの発生経路を示します。

<a id="figure-72-non-windows-integration-09" name="figure-72-non-windows-integration-09"></a>

![図72-8 Kerberos AES ソルトの導出と kvno 世代ずれの発生](../images/72-non-windows-integration-09.png)

**図72-8**　Kerberos AES ソルトの導出と kvno 世代ずれの発生

[図72-8](#figure-72-non-windows-integration-09)のとおり、AD DS（`[MS-KILE]` §3.1.1.2）における AES ソルトの導出規則はアカウントの種類によって次のとおり分かれます[[1]](#ch72-ref-1)。

- **ユーザーアカウント**：大文字の DNS ドメイン名（レルム）に、ユーザー名部分を連結します。`userPrincipalName`（UPN）が設定されている場合は UPN の `@` より前（ただし `ktpass /princ HTTP/host.ad.example.com@AD.EXAMPLE.COM /mapuser svc-linweb` のように UPN へ SPN 形式を書き込んだ場合は、`HTTP` と `host.ad.example.com` を区切り文字なしで連結した文字列）、UPN が未設定の場合は `sAMAccountName` が使われます[[1]](#ch72-ref-1)[[5]](#ch72-ref-5)。
- **コンピューターアカウント**：大文字の DNS ドメイン名に、固定文字列 `"host"` に続けて小文字の FQDN（ホスト名.DNS ドメイン名、末尾の `$` なし）を連結します（例：`AD.EXAMPLE.COMhostlinux01.ad.example.com`）[[1]](#ch72-ref-1)。

この規則と keytab の運用から、次の3つの運用上の注意点が生まれます。第1に、サービス用ユーザーアカウントの UPN を後から変更すると、AD 側が期待する AES ソルトが変化します。パスワードを再設定するまで既存の鍵は旧ソルトのままですが、パスワード変更や `ktpass` 実行時に新ソルトへ切り替わるため、`ktutil` などでパスワードから直接 keytab を手動計算する場合は、`ktpass` の出力するソルト文字列または KDC の `ETYPE-INFO2` 応答と完全に一致させる必要があります[[1]](#ch72-ref-1)[[5]](#ch72-ref-5)。第2に、Linux 側の `/etc/krb5.conf` では、`default_realm` と `[realms]` セクションのレルム名を必ず大文字（`AD.EXAMPLE.COM`）で記述してください。小文字で書くと、ソルト計算や TGT 要求の正規化で不一致が起きる場合があります[[13]](#ch72-ref-13)。第3に、サービス用ユーザーアカウントに `PasswordNeverExpires`（`UF_DONT_EXPIRE_PASSWD`）を設定してパスワード有効期限による突然の停止を防ぐ一方で、定期的な鍵の更新計画を持たないと keytab 漏えい時の影響が長期化します。

AD に対して `/mapuser` と `/pass` を付け、`-SetPass` でパスワード変更を抑止せずに `ktpass` を実行すると AD DS のパスワードが上書きされ、`msDS-KeyVersionNumber`（kvno）が1進みます（[図72-8](#figure-72-non-windows-integration-09)）[[5]](#ch72-ref-5)。KDC は常に最新 kvno の鍵でサービスチケットを暗号化するため、同じアカウントの旧 keytab を持つ未更新ホストはチケットを復号できず、`KRB_AP_ERR_MODIFIED`（エラー 41）で失敗します。さらに MIT Kerberos クライアントは既定で DNS の逆引き（`rdns = true`）や CNAME 展開（`dns_canonicalize_hostname = true`）を使ってサーバー名を正規化しようとします。ロードバランサーの仮想 IP や CNAME に対して別の PTR レコードが返ると、クライアントが意図しない SPN（実ホスト名側）で TGS 要求を送り、`KDC_ERR_S_PRINCIPAL_UNKNOWN`（エラー 7）や復号失敗を招きます。非 Windows 環境の `/etc/krb5.conf` の `[libdefaults]` では `dns_canonicalize_hostname = false` および `rdns = false` を明示するのが問題なく動かすための基本設定です[[10]](#ch72-ref-10)[[13]](#ch72-ref-13)。

サービスのホスト名がどのレルムに属するかは、MIT Kerberos では `krb5.conf` の `[domain_realm]` セクションで決めます。各エントリはドメイン名とその下位のドメインをレルムへ対応付け、先頭がピリオドのエントリは下位のドメインだけに当てはまります[[13]](#ch72-ref-13)。一致するエントリがないと、クライアントは自分のレルムの KDC に紹介（referral）を求めます。紹介も得られなければ、ホスト名のドメイン部分を大文字にした名前をレルムとみなします[[13]](#ch72-ref-13)。`app.example.net` のように AD DS の DNS 名前空間の外にある名前で SPN を登録したサービスでは、紹介に頼らずにレルムを決めるため、`[domain_realm]` に `app.example.net = AD.EXAMPLE.COM` と書きます。

Windows のクライアントで同じ対応付けをするには `ksetup /addhosttorealmmap app.example.net AD.EXAMPLE.COM` を使います。値は `HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\HostToRealm` に保存されます[[26]](#ch72-ref-26)。多数のコンピューターには、グループポリシーの「Define host name-to-Kerberos realm mappings」で配れます。ホスト名と DNS サフィックスの一覧が 2,048文字を超えると、このポリシーは適用されません[[27]](#ch72-ref-27)。

実機で確かめる：[4.3 サービス用 keytab による TGT 取得と暗号化の種類を確認する](#ch72-observe-http-keytab)、[4.5 非 Windows 連携の障害切り分け手順](#ch72-diagnosis)

<a id="ch72-sssd-gpo-access" name="ch72-sssd-gpo-access"></a>

### 3.3 SSSD AD アクセスプロバイダーによる GPO ログオン権の評価

前提：[2.2 Linux ドメイン参加スタックと SSSD の役割](#ch72-linux-join-stack)

Linux ホストは Windows のグループポリシー エンジン自体を持ちませんが、SSSD の AD アクセスプロバイダー（`access_provider = ad`）は、AD DS の GPO に設定された「ユーザー権利の割り当て（ログオン権）」を読み取って Linux の PAM アクセス制御へ適用できます[[9]](#ch72-ref-9)[[10]](#ch72-ref-10)。[図72-9](#figure-72-non-windows-integration-10)に、その評価の流れを示します。

<a id="figure-72-non-windows-integration-10" name="figure-72-non-windows-integration-10"></a>

![図72-9 SSSD による AD グループポリシーのアクセス制御評価](../images/72-non-windows-integration-10.png)

**図72-9**　SSSD による AD グループポリシーのアクセス制御評価

[図72-9](#figure-72-non-windows-integration-10)のとおり、利用者が SSH などでパスワード認証や Kerberos 認証を通過した直後に、PAM サービスが SSSD のアクセスプロバイダーを呼び出します（手順1）。SSSD は AD DS へ LDAP で問い合わせて、Linux コンピューターアカウントが属するサイト・ドメイン・組織単位（OU）にリンクされた GPO 一覧と、各 GPO の `gPCFileSysPath` 属性・セキュリティフィルターを取得します（手順2）。続いて、そのパスを使って DC の SMB 共有（[SYSVOL](../GLOSSARY.md#term-sysvol)、TCP 445）へ接続し、各 GPO の `Machine\Microsoft\Windows NT\SecEdit\GptTmpl.inf` をダウンロードします（手順3〜4）[[9]](#ch72-ref-9)。

SSSD は `GptTmpl.inf` の `[Privilege Rights]` セクションにある Windows のログオン権を、次のように Linux の PAM サービスへ対応付けて許可・拒否を判定します（手順5）。拒否（Deny）ルールが存在する場合は許可（Allow）より優先されます[[9]](#ch72-ref-9)。

| Windows のログオン権（`GptTmpl.inf`） | 対応する Linux の主な PAM サービス |
| --- | --- |
| `SeInteractiveLogonRight`／`SeDenyInteractiveLogonRight` | `login`、`gdm`、`lightdm` などのローカル対話ログオン |
| `SeRemoteInteractiveLogonRight`／`SeDenyRemoteInteractiveLogonRight` | `sshd`、`cockpit` などのリモート対話ログオン |
| `SeNetworkLogonRight`／`SeDenyNetworkLogonRight` | `ftp`、`samba` などのネットワーク サービス |
| `SeBatchLogonRight`／`SeDenyBatchLogonRight` | `crond`、`atd` などのバッチジョブ |
| `SeServiceLogonRight`／`SeDenyServiceLogonRight` | `systemd-user` などのサービス起動 |

`ad_gpo_access_control` の既定値は `enforcing` です[[9]](#ch72-ref-9)。そのため、Windows サーバー向けの GPO で「リモートデスクトップ サービスを通じたログオンを許可する（`SeRemoteInteractiveLogonRight`）」を特定グループだけに絞っていると、同じ OU に置いた Linux サーバーへの SSH ログオンまで拒否されます。Linux サーバーを配置する OU を Windows サーバーと分け、必要に応じて `ad_gpo_access_control = permissive`（警告ログのみ記録して許可）や `disabled` へ調整するか、Linux 専用の GPO で `SeRemoteInteractiveLogonRight` を明示設計してください。また、SSSD が SYSVOL を読むため、Linux ホストから DC への TCP 445（SMB）がファイアウォールで閉じられていると、`enforcing` モードでは GPO 取得失敗によりログオン自体が拒否される点にも注意が必要です[[9]](#ch72-ref-9)。

さらに詳しく：[第47章 セキュリティ設定（GPO）の仕組み](47-security-settings.md#ch47-basics)

<a id="ch72-version-diff" name="ch72-version-diff"></a>

### 3.4 Windows Server バージョン差と RC4 非推奨化の影響

前提：[2.4 サービス用 keytab の仕組みと生成ツールの違い](#ch72-service-keytab)、[2.6 アプライアンスと OSS の LDAP バインドと署名・チャネルバインディング強制の影響](#ch72-appliance-ldap)

非 Windows 連携に関わる AD DS 側の仕様は、Windows Server のバージョンとセキュリティ更新プログラムによって段階的に強化されてきました。現行サポート対象の Windows Server 2016〜2025 における主な差分を表に整理します[[6]](#ch72-ref-6)[[7]](#ch72-ref-7)[[8]](#ch72-ref-8)[[11]](#ch72-ref-11)。

| 機能・仕様 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
| --- | --- | --- | --- | --- |
| RFC 2307 スキーマ属性（`uidNumber` など） | 標準スキーマに存在（Identity Management for UNIX（IDMU）管理 GUI・Server for Network Information Service（NIS）は削除済み）[[11]](#ch72-ref-11) | 標準スキーマに存在（属性エディターや PowerShell で管理） | 標準スキーマに存在 | 標準スキーマに存在 |
| KDC の TGT の暗号化の種類の既定 | AES（ポリシーで RC4 許可可） | AES（ポリシーで RC4 許可可） | AES（ポリシーで RC4 許可可） | RC4 を TGT に使用しない。RC4 自体が非推奨、Data Encryption Standard（DES）・NTLMv1 削除[[6]](#ch72-ref-6) |
| 属性未設定サービスへの KDC 既定の暗号化の種類（KB5073381） | 初期リリース時は RC4 許容（2022年11月更新で `0x27`）→ 2026年4月の KB5073381 強制以降は `0x18`（AES128＋AES256）。明示設定値は上書きしない[[6]](#ch72-ref-6) | 初期リリース時は RC4 許容（2022年11月更新で `0x27`）→ 2026年4月の KB5073381 強制以降は `0x18`。明示設定値は上書きしない[[6]](#ch72-ref-6) | 初期リリース時は RC4 許容（2022年11月更新で `0x27`）→ 2026年4月の KB5073381 強制以降は `0x18`。明示設定値は上書きしない[[6]](#ch72-ref-6) | 初期リリース時は `0x27` → 2026年4月の KB5073381 強制以降は `0x18`。明示設定値は上書きしない[[6]](#ch72-ref-6) |
| LDAP 署名・CBT の強化 | 更新適用後に監査・強制可能[[7]](#ch72-ref-7)[[8]](#ch72-ref-8) | 更新適用後に監査・強制可能[[7]](#ch72-ref-7)[[8]](#ch72-ref-8) | 更新適用後に監査・強制可能[[7]](#ch72-ref-7)[[8]](#ch72-ref-8) | 既定の強化と機密属性保護の拡充（暗号化されていない接続での機密属性の検索・追加・変更を拒否または除外：イベント 3079〜3081。3076〜3078 は `dsHeuristics` で要件を外したときの起動時イベント） |
| SMB 署名・SYSVOL 接続（SSSD GPO 用） | 従来は SYSVOL／NETLOGON 共有への接続時のみ既定で署名必須 | 従来は SYSVOL／NETLOGON 共有への接続時のみ既定で署名必須 | 従来は SYSVOL／NETLOGON 共有への接続時のみ既定で署名必須 | 送信 SMB 接続（SMB クライアント）でも SMB 署名が既定で必須化（署名非対応の SMB サーバーへは接続不可） |

Windows Server 2012 R2 まで提供されていた IDMU および Server for NIS は、Windows Server 2016 で削除されました[[11]](#ch72-ref-11)。そのため「Active Directory ユーザーとコンピューター」の「UNIX 属性」タブは現行 OS に表示されません。ただし、AD DS のスキーマから RFC 2307 属性が消えたわけではありません（`uidNumber`・`gidNumber`・`unixHomeDirectory`・`loginShell` など）。現行環境では「属性エディター」タブ、PowerShell（`Set-ADUser -Replace @{uidNumber=...}`）、または ID 管理基盤から直接これらの属性を読み書きします。

2026年4月の KB5073381 強制適用以降は、Windows Server 2016〜2025 のいずれの DC でも、`msDS-SupportedEncryptionTypes` が未設定（または `0`）のサービスアカウントに対する KDC の既定の暗号化の種類が `0x18`（AES128＋AES256）へ移行しています[[6]](#ch72-ref-6)。アカウント側に明示設定された値や DC の `DefaultDomainSupportedEncTypes` はそのまま有効です[[6]](#ch72-ref-6)。属性未設定のまま非 Windows サービスの keytab に古い RC4 鍵しか入っていない場合、KDC 側は正常に AES チケットを発行し、サービス側で復号エラーが起きます。DC の監査ログにエラーが出ていなくても、非 Windows サービス単位で keytab の暗号化の種類を棚卸しする必要があります（KB5073381 の段階と監査の詳細は[第31章 3.4節](31-kerberos.md#ch31-encryption-selection)）[[6]](#ch72-ref-6)。

<a id="ch72-values" name="ch72-values"></a>

### 3.5 設定値・既定値・上限の一覧

本章で扱う主な設定値、既定値、ポート、上限を一覧にまとめます。

| 設定・項目 | 既定値／代表的な値 | 役割と注意点 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| Kerberos 許容時刻差 | 5分（300秒） | DC と非 Windows ホストの時刻差が超えると `KRB_AP_ERR_SKEW` で失敗[[3]](#ch72-ref-3) | [1.1節](#ch72-overview-layers) | [4.5節](#ch72-diagnosis) |
| `ldap_id_mapping`（`sssd.conf`） | `True`（`realm join` 時） | `True` は SID ハッシュ動的計算、`False` は AD の RFC 2307 属性を使用[[9]](#ch72-ref-9) | [2.3節](#ch72-id-mapping) | [4.2節](#ch72-observe-id-mapping-toggle) |
| `ldap_idmap_range_min` | `200,000` | SSSD 動的 ID マッピングの最小 POSIX ID[[9]](#ch72-ref-9) | [3.1節](#ch72-sssd-idmap-hash) | [4.2節](#ch72-observe-id-mapping-toggle) |
| `ldap_idmap_range_max` | `2,000,200,000` | SSSD 動的 ID マッピングの最大 POSIX ID[[9]](#ch72-ref-9) | [3.1節](#ch72-sssd-idmap-hash) | — |
| `ldap_idmap_range_size` | `200,000` | 1スライスあたりの RID 収容幅。RID 200,000 超のドメインでは設計検討が必要[[9]](#ch72-ref-9) | [3.1節](#ch72-sssd-idmap-hash) | — |
| `ad_maximum_machine_account_password_age` | `30`（日） | SSSD が `adcli` でコンピューターアカウントのパスワードと `/etc/krb5.keytab` を自動更新する周期[[9]](#ch72-ref-9) | [2.2節](#ch72-linux-join-stack) | [2.2.1節](#ch72-observe-realm-keytab) |
| `ad_gpo_access_control` | `enforcing` | AD GPO のログオン権を Linux PAM へ強制適用（SYSVOL の TCP 445 が必要）[[9]](#ch72-ref-9) | [3.3節](#ch72-sssd-gpo-access) | — |
| `msDS-SupportedEncryptionTypes` | `24`（`0x18`：AES128＋AES256） | KB5073381 以降の未設定時既定と同等。AES256 のみなら `16`（`0x10`）[[6]](#ch72-ref-6) | [2.4節](#ch72-service-keytab)、[3.4節](#ch72-version-diff) | [2.3.1節](#ch72-observe-ad-posix-svc) |
| macOS Platform SSO（Kerberos 連携） | macOS 14.6 Sonoma 以降、`usePlatformSSOTGT = true`・`performKerberosOnly = true` | Entra ID 参加 Mac で Cloud Kerberos Trust の `tgt_ad` を Kerberos SSO 拡張へ受け渡す[[17]](#ch72-ref-17) | [2.5節](#ch72-macos-integration) | — |
| LDAP 署名・CBT 監査イベント | `2886`〜`2889`（署名）、`3039`（CBT 失敗） | 診断レベル `16 LDAP Interface Events = 2` で未署名・平文バインド元を個別特定[[7]](#ch72-ref-7)[[8]](#ch72-ref-8) | [2.6節](#ch72-appliance-ldap) | [4.4節](#ch72-observe-gssapi-ldap) |
| `rdns`／`dns_canonicalize_hostname`（`krb5.conf`） | `false`（推奨） | 逆引きによる意図しない SPN 書き換えを防ぐ[[10]](#ch72-ref-10)[[13]](#ch72-ref-13) | [3.2節](#ch72-kerberos-salt-canon) | [4.5節](#ch72-diagnosis) |
| `[domain_realm]`（`krb5.conf`）、`HostToRealm`（Windows） | 未設定（KDC の紹介、次にホスト名のドメイン部分を大文字にした名前） | AD DS の DNS 名前空間の外にあるホスト名をレルムへ対応付ける。グループポリシーの一覧は 2,048文字まで[[13]](#ch72-ref-13)[[26]](#ch72-ref-26)[[27]](#ch72-ref-27) | [3.2節](#ch72-kerberos-salt-canon) | — |
| 主要通信ポート | DNS 53、NTP 123、KDC 88、LDAP／CLDAP 389、LDAPS 636、SMB 445、kpasswd 464 | ホスト参加では 53・88・123・389・445・464、LDAP 連携では 636 または 389（StartTLS）が必要 | [1.1節](#ch72-overview-layers)、[2.6節](#ch72-appliance-ldap) | [4.1節](#ch72-ho-tools) |

<a id="ch72-hands-on" name="ch72-hands-on"></a>

## 4. 実機で確かめる：ID マッピング切り替え・keytab 検証・GSSAPI バインドと切り分け

<a id="ch72-ho-tools" name="ch72-ho-tools"></a>

### 4.1 道具、権限、環境構成と状態変更の注意

第4部では、Windows Server 2025 のドメインコントローラーとドメイン参加済みの Linux ホストを使って実機動作を確認します。扱う内容は、SSSD の ID マッピング切り替え、サービス用 keytab の TGT 取得、マシン keytab による SASL GSSAPI バインドの挙動、および障害切り分けです。確認環境の構成を[図72-10](#figure-72-non-windows-integration-11)に示します。

<a id="figure-72-non-windows-integration-11" name="figure-72-non-windows-integration-11"></a>

![図72-10 実機確認環境の構成と通信経路](../images/72-non-windows-integration-11.png)

**図72-10**　実機確認環境の構成と通信経路

[図72-10](#figure-72-non-windows-integration-11)のとおり、確認環境は Windows 側（ドメインコントローラーと管理端末）と非 Windows 側（ドメイン参加済み Linux ホスト）で構成します。本章の手順で使用する主な道具とパッケージは次の表のとおりです。

| ホスト | 主な導入要素・道具 |
| --- | --- |
| `dc01.ad.example.com` | AD DS、DNS、KDC、LDAP、NTP、`ActiveDirectory` PowerShell モジュール、`ktpass` |
| `client01.ad.example.com` | PowerShell（リモートサーバー管理ツール（RSAT））、OpenSSH クライアント（`ssh`） |
| `linux01.ad.example.com` | Debian Linux、`realmd`、`adcli`、`sssd`、`sssd-tools`、`krb5-user`、`ldap-utils` |

keytab ファイルにはパスワードと同等の秘密鍵が含まれるため、`klist -ke` のようなメタデータ確認だけを行い、鍵のバイト列（`klist -K` など）をログや共有資料へ残さないでください。

第4部で使用する試験用オブジェクト（`OU=UnixSystems` 配下の `linuser1`・`unix-ops`・`svc-linweb`）と設定変更・戻し方は次の表のとおりです。

| 試験用オブジェクト・設定 | 作成／変更する節 | 使う節 | 状態変更の内容 | 戻し方・後片付け |
| --- | --- | --- | --- | --- |
| `OU=UnixSystems`、`linuser1`、`unix-ops`、`svc-linweb` | 本節（下の事前準備コマンド） | [2.3.1節](#ch72-observe-ad-posix-svc)、[4.2節](#ch72-observe-id-mapping-toggle)、[4.3節](#ch72-observe-http-keytab) | 試験用 OU・ユーザー・グループ・サービスアカウントと POSIX 属性・暗号化の種類を設定 | 確認終了後に下の片付けコマンドで `svc-linweb`、`linuser1`、`unix-ops`、`OU=UnixSystems` を削除 |
| `/etc/sssd/sssd.conf` の `ldap_id_mapping` | [4.2節](#ch72-observe-id-mapping-toggle) | [4.2節](#ch72-observe-id-mapping-toggle) | `True` から `False` へ一時変更し、`sss_cache -E` と SSSD 再起動を実行 | 同じ節の末尾で `True` へ戻し、`sss_cache -E` と SSSD 再起動で復旧 |
| `/etc/krb5.http.keytab` | 事前準備（[4.3節](#ch72-observe-http-keytab)の冒頭） | [4.3節](#ch72-observe-http-keytab) | `dc01` で `ktpass` により `AD\svc-linweb` 用の AES256 keytab を生成し、`linux01` へ転送して `0600` で配置（`dc01` 上の一時ファイルは削除） | 確認終了後に `rm -f /etc/krb5.http.keytab` で削除し、`kdestroy` でキャッシュ破棄 |

```powershell
# 事前準備（dc01 の管理者 PowerShell で実行）：試験用 OU・グループ・ユーザー・サービスアカウントを作成する
$baseDn = (Get-ADDomain).DistinguishedName
New-ADOrganizationalUnit -Name 'UnixSystems' -Path $baseDn -ProtectedFromAccidentalDeletion $false
$ouDn = "OU=UnixSystems,$baseDn"
New-ADGroup -Name 'unix-ops' -Path $ouDn -GroupScope Global -GroupCategory Security -OtherAttributes @{ gidNumber = 10050 }
$pwUser = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'linuser1' -SamAccountName 'linuser1' -UserPrincipalName 'linuser1@ad.example.com' -Path $ouDn `
  -AccountPassword $pwUser -Enabled $true `
  -OtherAttributes @{ uidNumber = 10051; gidNumber = 10050; unixHomeDirectory = '/home/linuser1'; loginShell = '/bin/bash' }
Add-ADGroupMember -Identity 'unix-ops' -Members 'linuser1'
$pwSvc = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'svc-linweb' -SamAccountName 'svc-linweb' -UserPrincipalName 'HTTP/linux01.ad.example.com@AD.EXAMPLE.COM' -Path $ouDn `
  -AccountPassword $pwSvc -Enabled $true -PasswordNeverExpires $true `
  -OtherAttributes @{ 'msDS-SupportedEncryptionTypes' = 24 }
Remove-Variable pwUser, pwSvc

# 後片付け（確認終了後に dc01 の管理者 PowerShell で実行）：試験用オブジェクトと OU を削除する
Remove-ADUser -Identity 'svc-linweb' -Confirm:$false
Remove-ADUser -Identity 'linuser1' -Confirm:$false
Remove-ADGroup -Identity 'unix-ops' -Confirm:$false
Remove-ADOrganizationalUnit -Identity "OU=UnixSystems,$((Get-ADDomain).DistinguishedName)" -Confirm:$false
```

<a id="ch72-observe-id-mapping-toggle" name="ch72-observe-id-mapping-toggle"></a>

### 4.2 ldap_id_mapping の True／False 切り替えによる UID／GID の変化を確認する

[2.3節](#ch72-id-mapping)と[3.1節](#ch72-sssd-idmap-hash)で説明した2種類の ID マッピング方式の違いを、同じ Linux ホスト上で `ldap_id_mapping` を `True` から `False` へ切り替え、SSSD のキャッシュを消去して再起動した前後の `id linuser1` 出力で比較します。確認後は必ず `True` へ戻してください。

```bash
# 1. 既定の動的マッピング（ldap_id_mapping = True）で UID/GID を確認する
grep ldap_id_mapping /etc/sssd/sssd.conf
id linuser1

# 2. RFC 2307 属性参照（ldap_id_mapping = False）へ一時変更し、キャッシュ消去・再起動して確認する
sed -i 's/ldap_id_mapping = True/ldap_id_mapping = False/' /etc/sssd/sssd.conf
sss_cache -E
systemctl restart sssd
sleep 2
grep ldap_id_mapping /etc/sssd/sssd.conf
id linuser1

# 3. 元の設定（ldap_id_mapping = True）へ戻し、キャッシュ消去・再起動する
sed -i 's/ldap_id_mapping = False/ldap_id_mapping = True/' /etc/sssd/sssd.conf
sss_cache -E
systemctl restart sssd
```

実行結果を[画面72-3](#ch72-screen-verify-66-03)に示します。

<a id="ch72-screen-verify-66-03" name="ch72-screen-verify-66-03"></a>

![画面72-3 ldap_id_mapping の True／False 切り替え前後の id 出力比較](../images/captures/VERIFY-69-03.png)

**画面72-3**　ldap_id_mapping の True／False 切り替え前後の id 出力比較

[画面72-3](#ch72-screen-verify-66-03)の上段（`True`）と下段（`False`）を比較すると、同じ `linuser1` の数値 ID が大きく変化していることが分かります。

| 状態 | 画面の `id linuser1` 出力 | 読み方 |
| --- | --- | --- |
| `ldap_id_mapping = True`（上段） | `uid=544601501(linuser1)` `gid=544600513(domain users)` `groups=544600513(domain users),544601500(unix-ops)` | Domain SID からハッシュ計算されたスライス基底値 `544600000` に、各オブジェクトの RID（`513`＝Domain Users、`1500`＝`unix-ops`、`1501`＝`linuser1`）が加算されている |
| `ldap_id_mapping = False`（下段） | `uid=10051(linuser1)` `gid=10050(unix-ops)` `groups=10050(unix-ops),544600513` | [画面72-2](#ch72-screen-verify-66-01)で確認した AD の `uidNumber=10051` と `gidNumber=10050` がそのまま採用された。末尾の `544600513` にグループ名が付いていないのは、`Domain Users` に `gidNumber` が未設定で名前解決できないため |

このように、設定値の1行を変えただけで同一ユーザーの UID が `544601501` から `10051` へ切り替わります。共有ストレージを使う環境で両方式を混在させてはいけない理由が、数値の差として明確に確認できます。

<a id="ch72-observe-http-keytab" name="ch72-observe-http-keytab"></a>

### 4.3 サービス用 keytab による TGT 取得と暗号化の種類を確認する

[2.4節](#ch72-service-keytab)で説明したサービス用 keytab（`/etc/krb5.http.keytab`）が、AD DS の `svc-linweb` アカウントと kvno・暗号化の種類・ソルトのすべてで正しく一致しているかを、`klist -ke` と `kinit -k -t` で単体検証します。前提となる keytab がまだない場合は、先にドメインコントローラー（`dc01`）で `ktpass` を実行して生成し、Linux ホスト（`linux01`）へ安全に転送してパーミッションを `0600` へ絞ってください。転送後は `dc01` 上の一時ファイルを削除してください。検証後は `kdestroy` で一時キャッシュを破棄してください。

```powershell
# 事前準備（dc01 の管理者 PowerShell で実行）：svc-linweb 用の AES256 keytab を生成
ktpass /out C:\Temp\krb5.http.keytab /princ HTTP/linux01.ad.example.com@AD.EXAMPLE.COM /mapuser AD\svc-linweb /pass '<強力なパスワード>' /crypto AES256-SHA1 /ptype KRB5_NT_PRINCIPAL
# Linux ホストへ安全に転送し、dc01 側の一時ファイルを削除
scp C:\Temp\krb5.http.keytab root@linux01.ad.example.com:/etc/krb5.http.keytab
Remove-Item C:\Temp\krb5.http.keytab -Force
```

```bash
# Linux ホスト（linux01）で権限を制限し、keytab の主体名・kvno・暗号化の種類を確認する
chmod 600 /etc/krb5.http.keytab
klist -ke /etc/krb5.http.keytab

# keytab を使って KDC から TGT を取得し、チケットキャッシュを確認後に破棄する
kinit -k -t /etc/krb5.http.keytab HTTP/linux01.ad.example.com@AD.EXAMPLE.COM
klist
kdestroy
```

実行結果を[画面72-4](#ch72-screen-verify-66-04)に示します。

<a id="ch72-screen-verify-66-04" name="ch72-screen-verify-66-04"></a>

![画面72-4 サービス用 keytab の AES256 鍵確認と kinit による TGT 取得](../images/captures/VERIFY-69-04.png)

**画面72-4**　サービス用 keytab の AES256 鍵確認と kinit による TGT 取得

[画面72-4](#ch72-screen-verify-66-04)の `klist -ke` と `klist` の出力を上から順に読み取ります。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| keytab エントリ（`klist -ke` 出力） | KVNO `3`、`HTTP/linux01...@AD...`、`(aes256-cts-hmac-sha1-96)` | [画面72-2](#ch72-screen-verify-66-01)の `msDS-KeyVersionNumber: 3` および AES 構成（`24`）と一致している |
| `Default principal`（`klist` 上段） | `HTTP/linux01...@AD...` | `kinit -k -t` がエラーなく完了し、サービスプリンシパルとして資格情報キャッシュ（`FILE:/tmp/krb5cc_0`）が作成された |
| 取得済みチケット（`klist` 下段） | `Valid starting`〜`Expires`（10時間）、`krbtgt/AD...@AD...` | KDC が AES256 鍵とソルトの一致を検証し、正規の TGT を発行した証拠となる |

Apache や Nginx などのアプリケーション側で SPNEGO 認証が失敗するときは、アプリ本体の設定を疑う前にこの `kinit -k -t` テストを実行してください。ここで TGT が取れれば、AD 側のアカウント鍵・kvno・AES ソルト・KDC 到達性の4点は正常であると切り分けられます。

一方、運用中に AD 側でサービスアカウントのパスワードをリセットすると `msDS-KeyVersionNumber`（kvno）だけが繰り上がり、Linux ホストに残った旧 keytab では事前認証に失敗します。次の手順では、`dc01` で `ktpass` により keytab を生成して `linux01` へ配布し、`Set-ADAccountPassword -Reset` で kvno を進めたときの失敗と、再生成による復旧を一連で確認します。

```powershell
# dc01（または管理端末）の管理者 PowerShell から実行する
Import-Module ActiveDirectory
$u     = 'svc-linweb'
$spn   = 'HTTP/linux01.ad.example.com'
$princ = "$spn@AD.EXAMPLE.COM"
$kt    = "$env:TEMP\svc-linweb.keytab"
$lx    = 'root@linux01.ad.example.com'
$rnd   = { 'Aa1!' + (New-Guid).Guid.Replace('-', '').Substring(0, 20) }
$kv    = { 'AD  msDS-KeyVersionNumber = ' + (Get-ADUser $u -Properties msDS-KeyVersionNumber).'msDS-KeyVersionNumber' }
$mk    = {
    param($v)
    ktpass -out $kt -princ $princ -mapuser "AD\$u" -pass $v -ptype KRB5_NT_PRINCIPAL -crypto AES256-SHA1 2>&1 |
        ForEach-Object { "$_" -replace '\(0x[0-9a-f]+\)', '(key hidden)' } |
        Select-String 'vno|Successfully mapped'
    scp -q $kt "${lx}:/root/svc-linweb.keytab"
}
$lk    = {
    ssh $lx "klist -ke /root/svc-linweb.keytab | tail -n 1; kinit -k -t /root/svc-linweb.keytab $princ 2>&1 && echo 'kinit -kt: SUCCEEDED' && klist | grep -E 'Default principal|krbtgt'; kdestroy 2>/dev/null; true"
}

# [1] keytab を生成・配布して TGT 取得が成功することを確認
& $mk (& $rnd); & $kv; & $lk
# [2] DC 側でパスワードをリセットし、旧 keytab のまま再試行（kvno 不一致で失敗）
Set-ADAccountPassword $u -Reset -NewPassword (ConvertTo-SecureString (& $rnd) -AsPlainText -Force)
& $kv; & $lk
# [3] 最新の kvno で keytab を再生成・再配布して復旧を確認
& $mk (& $rnd); & $kv; & $lk
# [4] 後片付け（両側の keytab ファイルを削除）
ssh $lx 'rm -f /root/svc-linweb.keytab; ls /root/svc-linweb.keytab 2>&1'
Remove-Item $kt -Force; Test-Path $kt
```

<a id="ch72-screen-verify-69-07" name="ch72-screen-verify-69-07"></a>

![画面72-5 AD 側のパスワードリセットによる kvno 不一致エラーと keytab 再生成での復旧](../images/captures/VERIFY-69-07.png)

**画面72-5**　AD 側のパスワードリセットによる kvno 不一致エラーと keytab 再生成での復旧

[画面72-5](#ch72-screen-verify-69-07)の赤枠は、AD 側の `msDS-KeyVersionNumber` と Linux 側 keytab の kvno が一致しているかによって、`kinit -k -t` の成否が即座に切り替わる様子を示しています。

| 段階 | 画面の表示（赤枠） | 読み方 |
| --- | --- | --- |
| `[1]` keytab 初回生成・配布 | `AD msDS-KeyVersionNumber = 6`、keytab の `6 ... (aes256-cts-hmac-sha1-96)`、`kinit -kt: SUCCEEDED` | `ktpass` が `vno 6`（鍵値は伏せ表示）で生成した keytab と AD の kvno が一致し、TGT を取得できています。 |
| `[2]` DC でパスワードリセット | `AD msDS-KeyVersionNumber = 7`、keytab は `6` のまま、`kinit: Preauthentication failed while getting initial credentials` | AD 側の kvno が `7` へ進んだのに対し、Linux 側の keytab が古い `6` のまま残っているため、事前認証に失敗します。 |
| `[3]` keytab 再生成・再配布 | `AD msDS-KeyVersionNumber = 8`、keytab の `8 ... (aes256-cts-hmac-sha1-96)`、`kinit -kt: SUCCEEDED` | `ktpass` で再生成して kvno が `8` にそろうと、同じ `kinit -k -t` で TGT を再び取得できます。 |
| `[4]` 後片付け | `ls: cannot access ...: No such file or directory`、`False` | Linux 側・Windows 側の双方から一時 keytab ファイルが削除されています。 |

`/kvno` を省略した `ktpass` の既定値は 1 です[[5]](#ch72-ref-5)。`/mapuser` と `/pass` で AD のパスワードを設定する実行では、keytab の kvno は AD の `msDS-KeyVersionNumber` と同じ値（`[1]` は `6`、`[3]` は `8`）になります。AD を変更せずに keytab だけを作る場合は、AD の `msDS-KeyVersionNumber` の値を `/kvno` で指定します。

<a id="ch72-observe-gssapi-ldap" name="ch72-observe-gssapi-ldap"></a>

### 4.4 マシン keytab と SASL GSSAPI による LDAP バインドと失敗時の挙動を確認する

[2.6節](#ch72-appliance-ldap)で説明した SASL GSSAPI による LDAP バインドでは、事前に有効な Kerberos TGT がチケットキャッシュに存在している必要があります。さらに Linux のシェルからコンピューターアカウント（末尾に `$` を含む `LINUX01$`）を扱う際には、シェルによる `$@` の変数展開を防ぐクォートやエスケープが欠かせません。

SSH 経由のコマンド文字列内で `$@` をエスケープせずに渡すと、次のとおり2段階のエラーが発生します（[画面72-6](#ch72-screen-verify-66-05)）。続けて、正しくクォートして実行する手順も併記します。

```bash
# 1. シェルで $@ が展開されてしまう失敗例（画面72-6 の再現）
ssh root@linux01.ad.example.com 'kinit -k -t /etc/krb5.keytab LINUX01$@AD.EXAMPLE.COM; ldapwhoami -Y GSSAPI -H ldap://dc01.ad.example.com; kdestroy'

# 2. 正しい実行例（$ をエスケープしてマシン TGT を取得し、SASL GSSAPI で LDAP バインドする）
kinit -k -t /etc/krb5.keytab 'LINUX01$@AD.EXAMPLE.COM'
ldapwhoami -Y GSSAPI -H ldap://dc01.ad.example.com
kdestroy
```

失敗時の出力を[画面72-6](#ch72-screen-verify-66-05)に示します。

<a id="ch72-screen-verify-66-05" name="ch72-screen-verify-66-05"></a>

![画面72-6 主体名不一致による kinit 失敗と TGT 不在時の GSSAPI LDAP バインドエラー](../images/captures/VERIFY-69-05.png)

**画面72-6**　主体名不一致による kinit 失敗と TGT 不在時の GSSAPI LDAP バインドエラー

[画面72-6](#ch72-screen-verify-66-05)に表示される 2つのエラーは、1段目の `kinit` 失敗が資格情報キャッシュを空のままにし、その結果として後続の `ldapwhoami -Y GSSAPI` がローカル段階で失敗する因果の連鎖を示しています。

| 項目 | 画面の出力 | 読み方 |
| --- | --- | --- |
| `kinit` のエラー（上段） | `kinit: Keytab contains no suitable keys for LINUX01AD...@AD... while getting initial credentials` | リモート シェルが `$@` を空文字へ展開したため、`$@` が抜けた主体名で keytab を検索し、一致する鍵が見つからず TGT 取得に失敗した |
| `ldapwhoami` のエラー（下段） | `ldap_sasl_interactive_bind: Local error (-2)`／`GSSAPI Error: No credentials were supplied ... (No Kerberos credentials available (default cache: FILE:/tmp/krb5cc_0))` | 直前の `kinit` 失敗により既定のチケットキャッシュが空のままになったため、SASL GSSAPI バインドがローカル段階（DC へ送る前）で即座に失敗した |

このように、`Keytab contains no suitable keys` が出たときは主体名の綴り（特に `$` のエスケープや大文字・小文字）と暗号化の種類を `klist -ke` の出力と照合し、`No Kerberos credentials available` が出たときは `klist` で有効な TGT の有無を確かめます。Linux ホスト上で `'LINUX01$@AD.EXAMPLE.COM'` を正しくクォートして `kinit -k` を成功させると、続けて実行する `ldapwhoami -Y GSSAPI -H ldap://dc01.ad.example.com` の SASL GSSAPI バインドが、署名・暗号化つきで成功します。結果には、`u:AD\LINUX01$` のように AD DS が認識した認証済み主体名が返ります。Windows Server 2025 既定の LDAP 署名強制下で、平文 Simple Bind が拒否され、署名付きバインドや LDAPS が成功する実測は[第18章 4.7.2節](18-ldap-security.md#ch18-screen-verify-18-19)にあります。

<a id="ch72-diagnosis" name="ch72-diagnosis"></a>

### 4.5 非 Windows 連携の障害切り分け手順

非 Windows 環境でログイン不能、SSO 失敗、LDAP バインド拒否が起きたときは、[図72-11](#figure-72-non-windows-integration-12)のとおり下位の手順から4段階で切り分けます。確認の対象は、[2.4節](#ch72-service-keytab)（鍵と暗号化の種類）、[2.6節](#ch72-appliance-ldap)（LDAP 署名と CBT）、[3.1節](#ch72-sssd-idmap-hash)（ID 解決）、[3.3節](#ch72-sssd-gpo-access)（ログオン権）です。

<a id="figure-72-non-windows-integration-12" name="figure-72-non-windows-integration-12"></a>

![図72-11 非 Windows 連携の障害切り分け手順（4段階の確認順）](../images/72-non-windows-integration-12.png)

**図72-11**　非 Windows 連携の障害切り分け手順（4段階の確認順）

[図72-11](#figure-72-non-windows-integration-12)のとおり、切り分けは下位の手順から上位の手順へ向かって1〜4の順に確認します。

1. **手順1（DNS と時刻）**：`dig SRV _ldap._tcp.dc._msdcs.ad.example.com` と `dig SRV _kerberos._tcp.ad.example.com` で DC が返るか、`/etc/krb5.conf` に `rdns = false` があるか、`chronyc tracking`（または `timedatectl`）で DC との時刻差が5分以内かを確かめます。
2. **手順2（鍵と暗号化の種類）**：`klist -ke <keytab>` で主体名・kvno・暗号化の種類を確認し、AD DS 側の `msDS-KeyVersionNumber` と `msDS-SupportedEncryptionTypes`（`24`＝AES128＋AES256）を突き合わせます。`kinit -k -t <keytab> <主体名>` が失敗するときは、keytab の世代ずれ、RC4 のみの旧鍵、ソルト不一致のほか、主体名の綴りの誤り（[4.4節](#ch72-observe-gssapi-ldap)）が考えられます。
3. **手順3（ID とキャッシュ）**：`id <ユーザー>` や `getent passwd <ユーザー>` が失敗するときは、`ldap_id_mapping` の設定値を確認します。`False` の場合は AD DS に `uidNumber` と `gidNumber` の両方が入っているかを調べ、設定変更直後なら `sss_cache -E` でキャッシュを消去して再確認します。
4. **手順4（LDAP と認可）**：`ldapwhoami -Y GSSAPI` や `openssl s_client -connect dc01.ad.example.com:636` で LDAP の認証と証明書検証を切り分けます。SSH ログオンだけが拒否されるときは `/var/log/sssd/sssd_*.log`（`debug_level = 6` 以上で詳細出力）と `ad_gpo_access_control` の判定を確認し、あわせて DC 側の Security ログ（4768・4769・4771）と Directory Service ログ（2889）を照合します。

主な症状ごとの原因と対処を表にまとめます。

| 観測されるエラー・症状 | 主な原因 | 優先して確認する項目 |
| --- | --- | --- |
| `Clock skew too great`（エラー 37） | DC と非 Windows ホストの時刻差が 5分を超過 | `chronyc sources`、NTP 参照先、仮想マシンの時刻同期設定 |
| `KRB_AP_ERR_MODIFIED`（エラー 41） | keytab の kvno ずれ、SPN 重複、RC4 のみ旧 keytab に対する AES チケット発行 | `klist -ke` と AD の `msDS-KeyVersionNumber`・`msDS-SupportedEncryptionTypes`、DC のイベント 4769 |
| `Keytab contains no suitable keys` | 主体名の綴り・大文字小文字・`$` のエスケープ誤り、または暗号化の種類の不一致 | `klist -ke` の厳密な主体名と `kinit` 引数の照合 |
| `KDC_ERR_S_PRINCIPAL_UNKNOWN`（エラー 7） | SPN 未登録、または DNS 逆引きによるホスト名書き換え | `setspn -Q`、`/etc/krb5.conf` の `rdns = false`・`dns_canonicalize_hostname = false` |
| `Stronger authentication required`（LDAP 結果コード 8） | DC の LDAP 署名強制に対し、平文 Simple Bind や未署名 SASL で接続 | LDAPS（636）／StartTLS（389）への切り替え、SASL 署名有効化、DC のイベント 2889 |
| 認証成功直後に SSH が `Permission denied` で切断 | SSSD の GPO アクセス制御（`ad_gpo_access_control = enforcing`）による拒否、または TCP 445 遮断 | `/var/log/sssd/sssd_ad.example.com.log`、対象 OU の GPO `SeRemoteInteractiveLogonRight`、DC への SMB 445 到達性 |
| RC4 を無効にしたホストから、特定の古いユーザーだけ `kinit` に失敗する | AES の鍵が作られるようになる前に作られ、その後パスワードを一度も変えていないアカウントには AES の鍵がない[[29]](#ch72-ref-29) | DC のイベント 4768 の `Available Keys`。パスワードをリセットすると AES の鍵が作られる（[第31章 3.4節](31-kerberos.md#ch31-encryption-selection)）[[29]](#ch72-ref-29) |
| Linux のコンピューターアカウントの `msDS-SupportedEncryptionTypes` を `24` にしても、チケットの暗号化の種類が変わらない | `operatingSystemVersion` が数字で始まり、最初のピリオドまでの値が 6 未満（例：`3.10.0`）のため、KDC が `msDS-SupportedEncryptionTypes` を無視してドメインの既定の暗号化の種類を使う。ドメインの既定が RC4 を含むと、イベント 4769 の `Ticket Encryption Type` が `0x17`＝RC4 になる。GPO で RC4 を止めても直らない[[30]](#ch72-ref-30) | `operatingSystemVersion` を削除するか、先頭を数字以外（例：`Linux 3.10.0`）にする[[30]](#ch72-ref-30) |

<a id="ch72-summary" name="ch72-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 非 Windows 環境を AD DS へつなぐ方式はどう選び、どの境界で障害が起きやすいか | OS 統合はホスト参加（`realmd`＋`adcli`＋SSSD）、Web・DB の SSO はサービス用 keytab、Kerberos 非対応機器は TLS 保護の LDAP バインドを選びます。障害は DNS・時刻、鍵・暗号化の種類、ID 解決、通信保護・認可の4つの境界で起きます。 | [1.1節](#ch72-overview-layers)、[2.1節](#ch72-overview-patterns)、[4.5節](#ch72-diagnosis) |
| Linux ホストを AD DS へ参加させた後、鍵更新やログオン権の制御はどう動くか | `realmd`・`adcli`・SSSD がコンピューターアカウントと `/etc/krb5.keytab` を30日周期で自動更新し、`ad_gpo_access_control = enforcing`（既定）が SYSVOL の `GptTmpl.inf` を読んで PAM ログオン権を評価します。 | [2.2節](#ch72-linux-join-stack)、[3.3節](#ch72-sssd-gpo-access) |
| UID／GID マッピングの2方式はどう選び、何に注意すべきか | 動的 SID ハッシュ計算（`ldap_id_mapping = True`）と RFC 2307 属性参照（`False`）は異なる数値を返すため、共有ストレージを使うホスト群で混在させません。大規模ドメインでは RID 200,000 のスライス幅も事前設計します。 | [2.3節](#ch72-id-mapping)、[3.1節](#ch72-sssd-idmap-hash)、[4.2節](#ch72-observe-id-mapping-toggle) |
| サービス用 keytab で Kerberos SSO を安定して復号させる条件は何か | SPN・kvno・暗号化の種類（AES128／256、`msDS-SupportedEncryptionTypes = 24`）と AES ソルトを AD DS と一致させ、`ktpass /pass` による kvno 増加と RC4 非推奨化（KB5073381）に備えます。 | [2.4節](#ch72-service-keytab)、[3.2節](#ch72-kerberos-salt-canon)、[3.4節](#ch72-version-diff)、[4.3節](#ch72-observe-http-keytab) |
| macOS と AD DS は従来の AD バインド以外にどう連携するか | 社外でのモバイルアカウント不整合を避けるため、ローカルアカウント＋Kerberos SSO 拡張（オンプレミス AD 単体）または Entra ID 併用の Platform SSO＋Cloud Kerberos Trust（`tgt_ad`）へ移行します。 | [2.5節](#ch72-macos-integration) |
| DC の LDAP 署名・チャネルバインディング強制は非 Windows アプリへどう影響するか | 平文 Simple Bind は署名強制で拒否され、TLS 上の SASL バインドや TLS 終端ロードバランサー越しの構成は CBT 強制で失敗し得ます。移行前に全 DC のイベント 2886〜2889・3039 で影響対象を特定します。 | [2.6節](#ch72-appliance-ldap)、[3.4節](#ch72-version-diff)、[4.4節](#ch72-observe-gssapi-ldap) |
| 既存の MIT Kerberos のレルムとは、どう連携するか | AD DS 側で `ksetup /addkdc` と `netdom trust /realm` によりレルム信頼を作り、相手の KDC にもレルム間の TGS の主体を作ります。ドメイン未参加の Windows は `ksetup` でレルムを設定して使います。 | [2.8節](#ch72-mit-realm) |

関係する章は次のとおりです。RFC 2307 属性を含むスキーマの構造は[第2章](02-schema.md#ch02-basics)、DNS SRV による DC・KDC 探索は[第5章](05-dns-ad.md#ch05-overview)、NTP と時刻同期は[第7章](07-windows-time.md#ch07-overview)、LDAP 検索フィルターは[第17章](17-directory-search.md#ch17-basics)、LDAP 署名とチャネルバインディングの詳細は[第18章](18-ldap-security.md#ch18-basics)にあります。SPN の一意性は[第20章](20-service-publication-spn.md#ch20-basics)、コンピューターアカウントと30日周期の鍵更新は[第25章](25-domain-join-secure-channel.md#ch25-basics)、Kerberos の暗号化の種類の選択と KB5073381 は[第31章](31-kerberos.md#ch31-version-differences-22cdf0f)にあります。SID と RID の構造は[第36章](36-security-identifiers.md#ch36-basics)、`GptTmpl.inf` のユーザー権利は[第47章](47-security-settings.md#ch47-basics)、DC 側の Kerberos 監査と未署名 LDAP イベントは[第67章](67-security-audit-logs.md#ch67-basics)と[第71章](71-ad-operational-event-logs.md#ch71-search-ldap)を参照してください。

次の[第73章](73-hybrid-identity-entra-connect.md#ch73-overview)は、オンプレミスの AD DS をクラウドの Microsoft Entra ID と同期し、クラウド資格情報でサインインした利用者がオンプレミスのリソースで Kerberos 認証を使えるようにする仕組みを扱います。

<a id="ch72-references" name="ch72-references"></a>

## 参考資料

- [1] <a id="ch72-ref-1" name="ch72-ref-1"></a>Microsoft Learn, [MS-KILE]: Kerberos Protocol Extensions, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-kile/2a32282e-dd48-4ad9-a542-609804b02cc9
- [2] <a id="ch72-ref-2" name="ch72-ref-2"></a>Microsoft Learn, [MS-ADTS]: Active Directory Technical Specification, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/d2435927-0999-4c62-8c6d-13ba31a52e1a
- [3] <a id="ch72-ref-3" name="ch72-ref-3"></a>IETF, RFC 4120: The Kerberos Network Authentication Service (V5), https://datatracker.ietf.org/doc/html/rfc4120
- [4] <a id="ch72-ref-4" name="ch72-ref-4"></a>IETF, RFC 2307: An Approach for Using LDAP as a Network Information Service, https://datatracker.ietf.org/doc/html/rfc2307
- [5] <a id="ch72-ref-5" name="ch72-ref-5"></a>Microsoft Learn, ktpass Command Reference, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/ktpass
- [6] <a id="ch72-ref-6" name="ch72-ref-6"></a>Microsoft Support, KB5073381: Manage Kerberos encryption types and RC4 deprecation in Active Directory, https://support.microsoft.com/en-us/topic/kb5073381-manage-kerberos-encryption-types-and-rc4-deprecation-in-active-directory-d4a62c6f-6f59-4b15-9a50-24bc69135147
- [7] <a id="ch72-ref-7" name="ch72-ref-7"></a>Microsoft Learn, Enable LDAP signing in Windows Server, https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/enable-ldap-signing-in-windows-server
- [8] <a id="ch72-ref-8" name="ch72-ref-8"></a>Microsoft Support, KB4520412: 2020 LDAP channel binding and LDAP signing requirements for Windows, https://support.microsoft.com/en-us/topic/2020-ldap-channel-binding-and-ldap-signing-requirements-for-windows-kb4520412-ef185fb8-00f7-167d-744c-f299a66fc00a
- [9] <a id="ch72-ref-9" name="ch72-ref-9"></a>SSSD Documentation, Active Directory Provider (sssd-ad), https://sssd.io/docs/ad/ad-provider.html
- [10] <a id="ch72-ref-10" name="ch72-ref-10"></a>Red Hat Documentation, Integrating RHEL systems directly with Windows Active Directory, https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/integrating_rhel_systems_directly_with_windows_active_directory/index
- [11] <a id="ch72-ref-11" name="ch72-ref-11"></a>Microsoft Learn, Features removed or planned for replacement starting with Windows Server 2016 (Identity Management for UNIX), https://learn.microsoft.com/en-us/windows-server/get-started/removed-deprecated-features-windows-server-2016
- [12] <a id="ch72-ref-12" name="ch72-ref-12"></a>Microsoft Learn, Kerberos Interoperability Step-by-Step Guide, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/bb742433(v=technet.10)
- [13] <a id="ch72-ref-13" name="ch72-ref-13"></a>MIT Kerberos Documentation, krb5.conf Configuration Reference, https://web.mit.edu/kerberos/krb5-latest/doc/admin/conf_files/krb5_conf.html
- [14] <a id="ch72-ref-14" name="ch72-ref-14"></a>Microsoft Learn, How the Windows Time Service Works, https://learn.microsoft.com/en-us/windows-server/networking/windows-time-service/how-the-windows-time-service-works
- [15] <a id="ch72-ref-15" name="ch72-ref-15"></a>Apple Platform Deployment, Integrate Mac computers with Active Directory, https://support.apple.com/guide/deployment/integrate-mac-computers-with-active-directory-depd1a7cad1f/web
- [16] <a id="ch72-ref-16" name="ch72-ref-16"></a>Apple Platform Deployment, Kerberos Single Sign-on extension with Apple devices, https://support.apple.com/en-me/guide/deployment/depe6a1cda64/web
- [17] <a id="ch72-ref-17" name="ch72-ref-17"></a>Microsoft Learn, Enable Kerberos SSO to on-premises Active Directory and Microsoft Entra ID Kerberos Resources in Platform SSO, https://learn.microsoft.com/en-us/entra/identity/devices/device-join-macos-platform-single-sign-on-kerberos-configuration
- [18] <a id="ch72-ref-18" name="ch72-ref-18"></a>Microsoft Learn, netdom trust, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netdom-trust
- [19] <a id="ch72-ref-19" name="ch72-ref-19"></a>Microsoft Learn, ksetup, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/ksetup
- [20] <a id="ch72-ref-20" name="ch72-ref-20"></a>Microsoft Learn, ksetup addkdc, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/ksetup-addkdc
- [21] <a id="ch72-ref-21" name="ch72-ref-21"></a>Microsoft Learn, ksetup setenctypeattr, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/ksetup-setenctypeattr
- [22] <a id="ch72-ref-22" name="ch72-ref-22"></a>Microsoft Learn, ksetup setrealm, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/ksetup-setrealm
- [23] <a id="ch72-ref-23" name="ch72-ref-23"></a>Microsoft Learn, ksetup setcomputerpassword, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/ksetup-setcomputerpassword
- [24] <a id="ch72-ref-24" name="ch72-ref-24"></a>Microsoft Learn, ksetup mapuser, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/ksetup-mapuser
- [25] <a id="ch72-ref-25" name="ch72-ref-25"></a>Microsoft Learn, ksetup addkpasswd, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/ksetup-addkpasswd
- [26] <a id="ch72-ref-26" name="ch72-ref-26"></a>Microsoft Learn, ksetup addhosttorealmmap, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/ksetup-addhosttorealmmap
- [27] <a id="ch72-ref-27" name="ch72-ref-27"></a>Microsoft Learn, Policy CSP - ADMX_Kerberos (MitRealms, HostToRealm), https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-kerberos
- [28] <a id="ch72-ref-28" name="ch72-ref-28"></a>Microsoft Learn, User Security Attributes (altSecurityIdentities), https://learn.microsoft.com/en-us/windows/win32/ad/security-properties
- [29] <a id="ch72-ref-29" name="ch72-ref-29"></a>Microsoft Learn, Detect and remediate RC4 usage in Kerberos, https://learn.microsoft.com/en-us/windows-server/security/kerberos/detect-remediate-rc4-kerberos
- [30] <a id="ch72-ref-30" name="ch72-ref-30"></a>Microsoft Learn, Linux accounts can't get AES-encrypted tickets in AD DS, https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/linux-accounts-cannot-get-aes-tickets
- [31] <a id="ch72-ref-31" name="ch72-ref-31"></a>Microsoft Learn, SSPI/Kerberos Interoperability with GSSAPI, https://learn.microsoft.com/en-us/windows/win32/secauthn/sspi-kerberos-interoperability-with-gssapi
- [32] <a id="ch72-ref-32" name="ch72-ref-32"></a>Microsoft Learn, Unexpected results for operations on confidential attributes on Windows Server 2025 DCs, https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/confidential-attributes-unexpected-behavior-using-windows-server-2025-dc

[前の章：第71章](71-ad-operational-event-logs.md)｜[目次](../README.md#章一覧)｜[次の章：第73章](73-hybrid-identity-entra-connect.md)
