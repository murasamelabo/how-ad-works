# Active Directory のネットワークとファイアウォール設計の仕組み

[前の章：第8章](08-rpc.md)｜[目次](../README.md#章一覧)｜[次の章：第10章](10-replication-overview.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と Windows 11 クライアントです。[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)[[3]](#ch09-ref-3)

<a id="ch09-key-points" name="ch09-key-points"></a>

**この章のキーポイント**

- [AD DS](../GLOSSARY.md#term-ad-ds) は名前解決・時刻同期・認証・ディレクトリ検索・ファイル共有・複製を標準プロトコルと Windows 固有の複数プロセスで分担しているため、単一のポートやプロキシへ集約できません。[Domain Name System](../GLOSSARY.md#term-dns)（DNS）、[Kerberos](../GLOSSARY.md#term-kerberos)、[Windows Time サービス](../GLOSSARY.md#term-w32time)（W32Time）、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）、[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）、リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）[エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)（EPM）と動的ポート、Server Message Block（SMB）、[Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）、Internet Control Message Protocol（ICMP）の経路を、通信ペア（通信を開始する側と受ける側の組）ごとに設計します。
- RPC 通信では、TCP 135 の EPM に続いて動的ポート範囲（既定で TCP 49152–65535）へ接続します。境界で高ポートを絞る場合は、NT Directory Services（NTDS）、[Netlogon](../GLOSSARY.md#term-netlogon)、分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）の3サービスへ重複しない静的ポートを割り当てます。
- 書き込み可能な[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）を Demilitarized Zone（DMZ）や Network Address Translation（NAT）の内側に置くと DC 探索やサイト判定が崩れます。また、DC 前面にロードバランサーを挟む構成では、VIP 名宛ての Kerberos の[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）の一意性、TLS 終端時のチャネルバインディングトークン（[CBT](../GLOSSARY.md#term-ldap-channel-binding)）、[LDAP リフェラル](../GLOSSARY.md#term-ldap-referral)、状態を持つ検索（ページング Cookie など）が成立しない場合があります（LDAP のみを通す限定的な構成でも、SPN の一意性と TLS 終端時の CBT は同じ制約を受けます）。
- ポートが開いていても、Kerberos が既定で UDP を使わず TCP 88 を使う動作、Path MTU Discovery（PMTUD）で使う ICMP Type 3 Code 4、ステートフルファイアウォールのアイドル切断時間と TCP KeepAlive の不整合によって通信が途絶することがあります。

**目次**

- [1. 概要：Active Directory のネットワークとファイアウォール設計とは何か、複数プロトコルとクライアント自律型 DC 選択のメリット](#ch09-overview)
  - [1.1 Active Directory のネットワークとファイアウォール設計とは何か](#ch09-overview-protocols)
  - [1.2 複数プロトコルとクライアント自律型 DC 選択のメリット](#ch09-ov-why)
  - [1.3 全体像](#ch09-ov-flow)
- [2. 基本：Active Directory の通信と境界設計を成り立たせる仕組み](#ch09-basics)
  - [2.1 プロトコルと通信ペアごとの必須ポートと方向](#ch09-overview-matrix)
  - [2.2 処理フェーズごとに使われるポートの順序](#ch09-basics-port-sequence)
  - [2.3 RPC エンドポイントマッパーと動的ポート制御・静的固定](#ch09-basics-rpc-ports)
  - [2.4 ファイアウォール境界と DC・代替サービスの配置パターン](#ch09-basics-placement)
  - [2.5 DC 前面のロードバランサーで認証や通信が失敗する理由](#ch09-basics-load-balancer)
  - [2.6 状態の確認に使う値とコマンド](#ch09-observations)
- [3. 詳細：プロトコル別の通信仕様・パケットサイズ・制限パラメータ](#ch09-details)
  - [3.1 UDP と TCP の使い分け・MTU と断片化の制御](#ch09-details-udp-tcp-mtu)
  - [3.2 ステートフルファイアウォールのアイドル切断と KeepAlive](#ch09-details-idle-keepalive)
  - [3.3 Windows Defender ファイアウォール既定規則と IPsec 連携](#ch09-details-host-fw-ipsec)
  - [3.4 OS バージョンによる違い（Windows Server 2016〜2025）](#ch09-details-version-diff)
  - [3.5 設定値・既定値・上限の一覧](#ch09-settings-limits)
- [4. 実機で確かめる：ポート到達性と遮断時の動作差](#ch09-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch09-ho-tools)
  - [4.2 メンバーサーバーから DC への必須ポート到達性を確認する](#ch09-observe-port-reachability)
  - [4.3 ADWS（TCP 9389）を一時遮断し LDAP との動作差を確認する](#ch09-observe-adws-block)
  - [4.4 読み取りコマンドでネットワーク障害の層を切り分ける](#ch09-diagnosis)
- [まとめ](#ch09-summary)
- [参考資料](#ch09-references)

<a id="ch09-overview" name="ch09-overview"></a>

## 1. 概要：Active Directory のネットワークとファイアウォール設計とは何か、複数プロトコルとクライアント自律型 DC 選択のメリット

<a id="ch09-overview-protocols" name="ch09-overview-protocols"></a>

### 1.1 Active Directory のネットワークとファイアウォール設計とは何か

DNS による名前解決、時刻同期、RPC の個別機構は、[第5章](05-dns-ad.md#ch05-overview)から[第8章](08-rpc.md#ch08-overview)までで扱っています。実際の企業ネットワークでは、クライアント端末、メンバーサーバー、DC のあいだにファイアウォールやルーター、広域回線、境界セグメントが存在します。Active Directory のネットワークとファイアウォール設計とは、複数のプロトコルとプロセスで動く AD DS の通信について、どの通信ペア（クライアントと DC、DC 同士など、通信を開始する側と受ける側の組）でどのポートと開始方向を通し、どの境界機器を間に置いてはいけないかを定める設計です[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)。

AD DS の通信には、次の4つの特徴があります[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)。

| 特徴 | 内容 |
| --- | --- |
| 複数プロトコルの連携 | DNS、W32Time、Kerberos、LDAP／GC、SMB、RPC、ADWS、ICMP が役割を分担して連携し、1つでも経路が欠けると特定の機能だけが失敗する |
| 通信ペアによる方向性の違い | クライアントやメンバーサーバーから DC、および[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）から書き込み可能 DC は片方向開始で成立し、書き込み可能 DC 同士は双方向開始を必要とする |
| 動的ポートとエンドポイント解決 | 複製や Netlogon などの RPC 通信は、TCP 135 の EPM で待ち受けポートを問い合わせたうえで動的ポート（既定 49152–65535）または静的固定ポートへ接続する |
| 実ホスト名・実 IP と暗号化の前提 | DC 探索、Kerberos SPN、CBT、LDAP リフェラルが各 DC の実 IP と実ホスト名に結び付くため、経路上のアドレス変換や TLS 終端と衝突する |

境界設計で確保できる範囲と、この設計だけでは決まらない範囲は次のとおりです[[1]](#ch09-ref-1)[[5]](#ch09-ref-5)[[15]](#ch09-ref-15)。

| 保証すること | 保証しないこと |
| --- | --- |
| 通信ペアごとに必要な開始方向とポートを絞り込み、不要な方向の通信を遮断すること | AD DS の全機能を単一ポートや単一プロキシへ集約して動かすこと |
| NTDS・Netlogon・DFSR の 3サービス静的ポート固定や RODC／[Active Directory Lightweight Directory Services](../GLOSSARY.md#term-ad-lds)（AD LDS）の配置で境界の露出を抑えること | NAT や TLS 終端ロードバランサーを挟んだ構成で認証・探索・リフェラルを透過的に成立させること |
| ホストファイアウォール既定規則と [IPsec](../GLOSSARY.md#term-ipsec) 接続セキュリティ規則を組み合わせて端末単位の保護を重ねること | ポート番号を開放するだけで、MTU 断片化やステートフルファイアウォールのアイドル切断を防ぐこと |

ネットワークとファイアウォール設計の仕組みは、運用、セキュリティ、移行と刷新の作業で必要になります。運用では、ping や単一ポートの疎通は成功するのに[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）適用・PowerShell 管理・複製だけが失敗する原因を切り分け、拠点追加時に必要なファイアウォール規則を定義します。セキュリティでは、DC セグメントの分離や静的 RPC ポート固定で攻撃面を絞り、DMZ に書き込み可能 DC を置かずに認証やディレクトリ参照を実現します。移行と刷新では、VPN やクラウド閉域接続の導入時に PMTUD やアイドル切断を調整し、Windows Server 2025 の暗号化既定強化と経路上のディープパケットインスペクション（DPI）／SSL インスペクションの衝突を避けます。

<a id="ch09-ov-why" name="ch09-ov-why"></a>

### 1.2 複数プロトコルとクライアント自律型 DC 選択のメリット

複数プロトコルの連携とクライアント自律型の DC 選択による構成では、名前解決、認証、時刻同期、ディレクトリ検索、ファイル共有、複製、管理サービス（ADWS）の各機能が、既存のインターネット標準と Windows 基盤プロトコルを用いて独立したサービス・プロセスとして動作するので、相互運用性を保てます。また、複数拠点に分散した多数の DC へクライアントが自律的に振り分けられるので、中央のロードバランサーや単一障害点なしに冗長化できます[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)[[7]](#ch09-ref-7)。

すべての機能を1つの独自ポートへまとめる方式や、複数 DC の前面に NAT や L4／L7 ロードバランサーを置いて単一の仮想アドレスへ隠す方式では、AD DS の標準的な探索と Kerberos 認証が成立しない場合があります（NAT 越しの Active Directory は、Microsoft がテストしておらず、サポート対象外としています[[5]](#ch09-ref-5)）。AD DS では、DNS の [SRV レコード](../GLOSSARY.md#term-srv)と Connectionless LDAP（CLDAP）の [LDAP ping](../GLOSSARY.md#term-ldap-ping) を使ってクライアント自身が最寄り DC を選びます[[7]](#ch09-ref-7)。NAT で IP アドレスを書き換えると、サイト判定と DNS 応答が崩れます（[2.4節](#ch09-basics-placement)）。ロードバランサーの仮想ホスト名や TLS 終端は、Kerberos SPN の一意性、CBT、LDAP リフェラルと衝突します（[2.5節](#ch09-basics-load-balancer)）。LDAP のみを仮想アドレス経由で通す構成でも、VIP 名宛ての Kerberos は SPN の一意性で成立せず、TLS を終端する場合は CBT が一致しません[[15]](#ch09-ref-15)。

AD DS の境界設計では、各プロトコルの実ポートと各 DC の実 IP・実ホスト名を前提に、通信ペアごとに開始方向とポートを決めます[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)。例外として、書き込み可能 DC を置けない DMZ や外部公開境界では、片方向複製の RODC や[フォレスト](../GLOSSARY.md#term-forest)から独立した AD LDS、アウトバウンド通信（TCP 443 と 80）だけを使う Microsoft Entra Application Proxy を使い分けます[[1]](#ch09-ref-1)。境界ポリシーで RPC の動的ポート範囲（49152–65535）を開けられない場合は、NTDS・Netlogon・DFSR の3サービスを静的ポートへ固定して範囲を絞ります[[3]](#ch09-ref-3)。

この方式では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 複数プロトコルと処理順序の整合 | 通信ペアごとの開始方向と、ドメイン参加・ログオン・GPO・複製・管理の各段階で必要なポートを漏れなく通す | 通信ペア別の必須ポートと方向、処理フェーズごとのポート順序（[2.1節](#ch09-overview-matrix)、[2.2節](#ch09-basics-port-sequence)） |
| RPC 動的ポートの境界制御 | TCP 135 の案内を保ちながら、高ポート範囲の露出とポート重複・枯渇を防ぐ | RPC エンドポイントマッパー、NTDS・Netlogon・DFSR の 3サービス静的ポート固定（[2.3節](#ch09-basics-rpc-ports)） |
| 非信頼セグメントへの配置と NAT・ロードバランサーの回避 | DMZ や拠点の要件を満たしつつ、NAT では DC 探索とサイト判定、ロードバランサーでは SPN・CBT・リフェラル・状態を持つ検索が成立しない構成を避ける | 境界配置の4パターン、書き込み可能 DC の DMZ／NAT 回避、ロードバランサー回避（[2.4節](#ch09-basics-placement)、[2.5節](#ch09-basics-load-balancer)） |
| ポート開放後の経路・タイマー不整合の防止 | 大きな Kerberos チケットや無通信状態による断絶と、OS 既定暗号化との衝突を防ぐ | Kerberos が既定で UDP を使わず TCP を使う動作、ICMP Type 3 Code 4 による PMTUD、アイドル切断と KeepAlive の整合（[3.1節](#ch09-details-udp-tcp-mtu)、[3.2節](#ch09-details-idle-keepalive)） |

<a id="ch09-ov-flow" name="ch09-ov-flow"></a>

### 1.3 全体像

AD DS の各通信が通信元からファイアウォール境界を経て DC 上のどの待ち受けプロセスへ届くかを、[図9-1](#figure-09-network-firewall-architecture-01)に示します。

<a id="figure-09-network-firewall-architecture-01" name="figure-09-network-firewall-architecture-01"></a>

![図9-1 Active Directory 通信の全体像とプロトコル層](../images/09-network-firewall-architecture-01.png)

**図9-1**　Active Directory 通信の全体像とプロトコル層

[図9-1](#figure-09-network-firewall-architecture-01)では、通信元からの要求がファイアウォール境界を通過し、DC 側で3つの系統のプロセスへ振り分けられます。第1の系統は、DNS（53）を処理する `dns.exe` と、時刻同期（123）を処理する `W32Time` サービスです[[2]](#ch09-ref-2)。第2の系統は [`lsass.exe`](../GLOSSARY.md#term-lsass) です。Kerberos（88・464）、LDAP（389・636）、GC（3268・3269）、および NTDS・Netlogon・[Security Account Manager](../GLOSSARY.md#term-sam)（SAM）系の動的 RPC は、[Local Security Authority](../GLOSSARY.md#term-lsa)（LSA）の `lsass.exe` に集約されています[[2]](#ch09-ref-2)。第3の系統は、RPC EPM（135）を待ち受ける `svchost.exe`（RpcSs サービス）、SMB（445）を待ち受けるカーネルの `System` プロセス、ADWS（9389）を待ち受ける独立した `Microsoft.ActiveDirectory.WebServices` サービスです[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)。同じ DC 宛てでも担当プロセスが分かれているため、1つのサービスやポートの遮断は他のプロトコルへ影響せずに部分障害として現れます。

<a id="ch09-basics" name="ch09-basics"></a>

## 2. 基本：Active Directory の通信と境界設計を成り立たせる仕組み

<a id="ch09-overview-matrix" name="ch09-overview-matrix"></a>

### 2.1 プロトコルと通信ペアごとの必須ポートと方向

すべてのセグメントへ一律にポートを開くと攻撃面が広がるので、管理者は通信ペアごとに必要なポートと開始方向だけを許可します[[1]](#ch09-ref-1)。

#### 2.1.1 主要プロトコル・ポートと担当プロセス

AD DS はインターネット標準と Windows 固有の複数プロトコルを組み合わせて動作します[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)。名前解決を行う DNS（TCP／UDP 53）、時刻をそろえる W32Time の [Network Time Protocol](../GLOSSARY.md#term-ntp)（NTP：UDP 123）、認証チケットを発行する Kerberos（TCP／UDP 88・464）が、ほかの通信の前提となる基本のプロトコルです[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)。さらに、ディレクトリを検索・更新する LDAP と GC（TCP／UDP 389、TCP 636・3268・3269）、ファイル共有を運ぶ SMB（TCP 445）、遠隔手続きを実行する RPC（EPM の TCP 135 と動的ポート 49152–65535）が連携します[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)。管理用 Web サービスの ADWS（TCP 9389）と、経路の最大転送単位（MTU）を伝える ICMP も欠かせません[[1]](#ch09-ref-1)。

たとえば、ドメイン参加済みのクライアント端末がサインインして日常業務を始めるだけでも、複数のプロトコルが順に呼ばれます。最初に DNS で最寄りの DC を探し、CLDAP（UDP 389）で DC の生存と所属サイトを確かめたうえで、Kerberos でチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）と[サービスチケット](../GLOSSARY.md#term-service-ticket)を取得します[[1]](#ch09-ref-1)[[7]](#ch09-ref-7)。あわせて、Kerberos 認証の前提として、背景で動作する W32Time により端末と DC の時刻が許容差の範囲にそろっている必要があります。続いて GPO を適用する段階では、LDAP でポリシーのメタデータを読み取り、SMB で [SYSVOL](../GLOSSARY.md#term-sysvol) 共有から設定ファイルを取得します。さらにドメイン参加やパスワード変更、アカウント管理、DC 間の複製では RPC EPM と動的ポートが使われます。

AD DS で必須となる主要なプロトコル、ポート、担当プロセス、用途の対応は次の表のとおりです[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)。

| プロトコル／サービス | ポートとトランスポート | DC 側の主な担当プロセス | 主な用途 |
| --- | --- | --- | --- |
| DNS | TCP／UDP 53 | `dns.exe` | DC の SRV レコード探索、ホスト名解決、動的更新、ゾーン転送 |
| Kerberos 認証 | TCP／UDP 88 | `lsass.exe` | TGT とサービスチケットの発行（Windows Server 2008 以降は既定で UDP を使わず TCP を使う） |
| Kerberos パスワード変更 | TCP／UDP 464 | `lsass.exe` | パスワードの変更とリセット要求 |
| W32Time（NTP） | UDP 123 | `svchost.exe`（W32Time） | ドメイン階層に沿った時刻同期 |
| RPC EPM | TCP 135 | `svchost.exe`（RpcSs） | RPC インターフェイス UUID から実際の待ち受けポートを案内 |
| RPC 動的ポート | TCP 49152–65535 | `lsass.exe`・`dfsrs.exe` など | AD DS 複製、Netlogon、DFSR、SAM／LSA |
| LDAP／CLDAP | TCP／UDP 389 | `lsass.exe` | ディレクトリ検索・更新（TCP）、[DC Locator](../GLOSSARY.md#term-dc-locator) の LDAP ping（UDP） |
| [LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS） | TCP 636 | `lsass.exe` | TLS で暗号化された LDAP 通信 |
| グローバルカタログ（GC） | TCP 3268／3269 | `lsass.exe` | フォレスト全体の検索とユニバーサルグループ展開（3269 は TLS） |
| SMB（Direct Hosting） | TCP 445 | `System` | SYSVOL／NETLOGON 共有アクセス、GPO テンプレート取得、名前付きパイプ |
| ADWS | TCP 9389 | `Microsoft.ActiveDirectory.WebServices` | PowerShell AD モジュール、Active Directory 管理センター（ADAC） |
| ICMP | ICMPv4 Type 3 Code 4 など | カーネル | Path MTU Discovery（PMTUD）と経路到達確認。LDAP クライアントと Windows リダイレクターは ICMP の ping も使う[[1]](#ch09-ref-1) |

ここで見落としやすいのが、UDP と TCP の両方が記載されているポートの扱いです。DNS（53）は通常照会で UDP を使い、応答サイズが拡張制限を超える場合やゾーン転送で TCP へ切り替わります[[1]](#ch09-ref-1)。LDAP（389）は通常のディレクトリ検索が TCP ですが、DC 探索の生存確認（CLDAP ping）は UDP を使います[[7]](#ch09-ref-7)。Kerberos（88）は現行の Windows では既定で UDP を使わず、TCP を使います[[6]](#ch09-ref-6)。ファイアウォール規則では、ポート番号だけを見て UDP か TCP の片方だけを許可せず、プロトコルごとの役割に合わせて、TCP と UDP の両方か片方かを決めます。

<a id="ch09-observe-listen-ports" name="ch09-observe-listen-ports"></a>

#### 2.1.2 DC 上の待ち受けポートと担当プロセスの表示

DC 上で主要 10ポートが `Listen` 状態にあり、どのプロセスが待ち受けているかは、`Get-NetTCPConnection` で確認できます。ドメイン管理者または対象 DC の管理者権限で PowerShell を開き、ドメインコントローラー上で次のコマンドを実行してください。

```powershell
Get-NetTCPConnection -State Listen |
  Where-Object LocalPort -in 53,88,135,389,445,464,636,3268,3269,9389 |
  Select-Object LocalPort, OwningProcess, @{ N = 'Process'; E = { (Get-Process -Id $_.OwningProcess).Name } } |
  Sort-Object LocalPort -Unique |
  Format-Table -AutoSize
```

<a id="ch09-screen-verify-09-01" name="ch09-screen-verify-09-01"></a>

![画面9-1 DC 上の主要 AD ポートの待ち受け状態と担当プロセス](../images/captures/VERIFY-09-01.png)

**画面9-1**　DC 上の主要 AD ポートの待ち受け状態と担当プロセス

[画面9-1](#ch09-screen-verify-09-01)では、53番から 9389番までの 10ポートすべてが `Listen` 状態にあり、役割ごとに担当プロセスが分かれていることが確認できます。出力の読み方は次の表のとおりです。

| 項目（ポート） | 値（プロセス名） | 読み方 |
| --- | --- | --- |
| `53` | `dns`（PID `6192`） | DNS サーバーサービスが TCP 53 で待ち受けている |
| `88`・`389`・`464`・`636`・`3268`・`3269` | `lsass`（同一 PID `872`） | Kerberos・LDAP・LDAPS・GC がすべて LSA プロセス（`lsass.exe`）内で動作している |
| `135` | `svchost`（PID `8`） | RPC エンドポイントマッパー（RpcSs）が動的ポート案内のため待ち受けている |
| `445` | `System`（PID `4`） | カーネルの SMB サーバーが SYSVOL／NETLOGON 共有と名前付きパイプを受け付けている |
| `9389` | `Microsoft.ActiveDirectory.WebServices`（PID `3064`） | PowerShell AD モジュールが使う ADWS は `lsass` とは別プロセスで稼働している |

この確認で `636` や `3269` が一覧に現れない場合は、DC にサーバー認証用の有効な証明書が配置されておらず LDAPS が起動していない状態です。また、`389` は `Listen` なのに `9389` だけが見当たらない場合は、ADWS サービス（`ADWS`）の停止を疑います。

#### 2.1.3 通信ペアごとの必須プロトコルと方向

ステートフルファイアウォールでは、接続の開始方向（クライアント起点か双方向か）を正しく定義すれば、応答パケットは状態表によって自動的に返送されます[[1]](#ch09-ref-1)。不要な方向の開始許可を省くことで、万が一クライアント端末や DMZ サーバーが侵害されたときの横展開（ラテラルムーブメント）を抑止できます。

AD DS の運用で設計対象となる代表的な5つの通信ペアを[図9-2](#figure-09-network-firewall-architecture-02)に示します。

<a id="figure-09-network-firewall-architecture-02" name="figure-09-network-firewall-architecture-02"></a>

![図9-2 通信ペアごとの必須プロトコルと方向](../images/09-network-firewall-architecture-02.png)

**図9-2**　通信ペアごとの必須プロトコルと方向

[図9-2](#figure-09-network-firewall-architecture-02)に整理した5つのペアには、明確な方向性の違いがあります。クライアント端末やメンバーサーバーと DC のあいだは、原則として端末・サーバー側から DC へ向かう片方向の開始許可で成立します[[1]](#ch09-ref-1)。DC 側から一般クライアント端末へ新規接続を開始する標準処理は存在しないため、DC からクライアント方向の新規許可は不要です。一方、書き込み可能な DC 同士は、ディレクトリ変更の引き取り（プル複製）と SYSVOL の同期を互いに実行するため、双方向の開始許可が必要になります[[1]](#ch09-ref-1)。

RODC と書き込み可能 DC の関係は、通信の開始方向が一方に偏っているため、境界設計で利用できます。RODC は書き込み可能 DC に対して片方向で変更の複製と資格情報の転送要求を開始し、書き込み可能 DC から RODC へ複製接続を開始しません。そのため、DMZ や物理セキュリティの低い拠点に RODC を置く場合でも、内部ネットワークから DMZ 側へ向けた複製用ポートの開放を省けます。

5つの通信ペアごとの開始方向、必須ポート、設計上の注意点は次の表のとおりです[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)。

| 通信ペア | 接続開始方向 | 必須プロトコル・ポート | 設計上の注意点 |
| --- | --- | --- | --- |
| クライアント → DC | 片方向（クライアント起点） | DNS 53、NTP 123、Kerberos 88／464、LDAP 389（TCP／UDP）／636、SMB 445、RPC 135＋動的 | 一般端末には管理用の ADWS 9389 を開く必要はない。UDP 389（CLDAP）を落とすと DC 探索が遅れる |
| メンバーサーバー → DC | 片方向（メンバーサーバー起点） | クライアントの必須項目＋GC 3268／3269、管理端末のみ ADWS 9389 | NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）パススルー認証を行うアプリサーバーは、DC への Netlogon RPC と SMB 445 を使う |
| 書き込み可能 DC ↔ 書き込み可能 DC | 双方向 | DNS 53、NTP 123、Kerberos 88／464、LDAP 389／636、GC 3268／3269、SMB 445、RPC 135＋動的（NTDS・Netlogon・DFSR） | サイト間複製トポロジーで通信するブリッジヘッド DC 同士は、MS-DRSR と DFSR の双方で RPC ポートを通す |
| RODC → 書き込み可能 DC | 片方向（RODC 起点） | DNS 53、NTP 123、Kerberos 88／464、LDAP 389／636、GC 3268／3269、SMB 445、RPC 135＋動的 | 書き込み可能 DC から RODC への複製開始ポートを開かずに境界を維持できる |
| フォレスト間信頼（DC ↔ DC・クライアント → 相手 DC） | 信頼の方向に応じて片方向または双方向 | DNS 53、Kerberos 88、LDAP 389／636、GC 3268／3269、SMB 445、RPC 135＋動的 | DC 間の信頼検証だけでなく、Kerberos 紹介チケットを追跡するクライアントから相手フォレストの DC への Kerberos 88 と DNS 経路も設計する |

フォレスト間信頼の設計で特によく抜けるのが、クライアント端末から相手フォレストの DC への通信経路です。Kerberos の信頼越し認証では、クライアントが自フォレストの DC から紹介チケットを受け取ったあと、クライアント自身が相手フォレストの DC（TCP 88）へ直接サービスチケットを要求します（[第29章 2.6節](29-trusts.md#ch29-kerberos-referrals)）。DC 同士の通信だけを許可してクライアントから相手 DC への経路を閉じていると、Kerberos 認証が成立せず NTLM へフォールバックするか、認証自体が失敗します。

<a id="ch09-overview-failures" name="ch09-overview-failures"></a>

#### 2.1.4 ファイアウォール遮断と経路変更で起きる主な障害

AD DS のネットワーク障害が現場で長引きやすい最大の理由は、「疎通確認の ping や単一ポートの接続テストは通るのに、特定の業務機能や特定のユーザーだけが失敗する」という部分障害の形をとるためです。単純な回線断であれば全サービスが一斉に止まるため原因がすぐ見えますが、ファイアウォール規則の抜け、NAT 変換、ロードバランサーの介在、ICMP 遮断といった構成ミスは、症状が認証エラーやアプリケーションタイムアウトとして現れます[[1]](#ch09-ref-1)[[5]](#ch09-ref-5)。

ネットワーク側の問題と AD DS 側で観測される症状の対応を[図9-3](#figure-09-network-firewall-architecture-03)に示します。

<a id="figure-09-network-firewall-architecture-03" name="figure-09-network-firewall-architecture-03"></a>

![図9-3 ファイアウォール遮断と経路変更が引き起こす主な障害](../images/09-network-firewall-architecture-03.png)

**図9-3**　ファイアウォール遮断と経路変更が引き起こす主な障害

[図9-3](#figure-09-network-firewall-architecture-03)の 4パターンは、いずれも運用現場で頻繁に遭遇する典型例です。第1の RPC 動的ポート遮断では、TCP 135 の EPM までは届くためポート確認ツールで 135番が成功しても、後続の高ポート接続がタイムアウトして複製やドメイン参加が止まります[[3]](#ch09-ref-3)。第2の ADWS 単独遮断では、LDAP（TCP 389）が開いているため従来の管理ツールやアプリケーションの検索は動く一方、PowerShell の ActiveDirectory モジュールや Active Directory 管理センター（ADAC）だけが接続エラーになります[[1]](#ch09-ref-1)。

第3の NAT・ロードバランサー介在は、ネットワーク機器がパケットの IP アドレスや TLS セッションを書き換えることで、Kerberos の SPN 検証やチャネルバインディング検証、DC Locator のサイト判定が気付かないうちに失敗することがある事象です（チャネルバインディングについては[[15]](#ch09-ref-15)）。第4の ICMP 全面遮断では、小さなパケットはすべて通過するため普段は問題が見えず、所属グループ数が増えて Kerberos チケットが大きくなったユーザーや VPN 経由の拠点端末だけで認証や GPO 取得がハングします。

さらに詳しく：[3.1 UDP と TCP の使い分け・MTU と断片化の制御](#ch09-details-udp-tcp-mtu)

実機で確かめる：[4.2 メンバーサーバーから DC への必須ポート到達性を確認する](#ch09-observe-port-reachability)、[4.3 ADWS（TCP 9389）を一時遮断し LDAP との動作差を確認する](#ch09-observe-adws-block)

<a id="ch09-basics-port-sequence" name="ch09-basics-port-sequence"></a>

### 2.2 処理フェーズごとに使われるポートの順序

AD DS の各操作は、単一のポートへ 1回接続して完結するのではなく、複数のポートを段階的に通過して処理を進めます。障害調査で「どこまで進んで止まったか」を見極めるには、処理フェーズごとのポートの順序を頭に入れておくことが有効です[[1]](#ch09-ref-1)[[2]](#ch09-ref-2)。代表的な5つの操作（ドメイン参加、ログオン、GPO 適用、DC 間複製、AD 管理）で通過するポートの順序を[図9-4](#figure-09-network-firewall-architecture-04)に示します。

<a id="figure-09-network-firewall-architecture-04" name="figure-09-network-firewall-architecture-04"></a>

![図9-4 処理フェーズごとに使われるポートの順序](../images/09-network-firewall-architecture-04.png)

**図9-4**　処理フェーズごとに使われるポートの順序

[図9-4](#figure-09-network-firewall-architecture-04)のとおり、ドメイン参加とログオンは DNS 53 と CLDAP 389 による DC 探索から始まります。GPO 適用は LDAP の次に SMB 445、DC 間複製は DNS 53 と Kerberos 88 の次に RPC EPM 135 と動的 RPC、AD 管理は DNS 53 と Kerberos 88 の次に ADWS TCP 9389 へ進みます。

#### 2.2.1 ドメイン参加とログオンのポート順序

ドメイン参加を開始した端末は、最初に DNS（TCP／UDP 53）へ `_ldap._tcp.dc._msdcs.<ドメイン名>` などの SRV レコードを照会し、候補 DC のホスト名と IP アドレスを取得します（[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)）。次に候補 DC へ CLDAP（UDP 389）の LDAP ping を送り、書き込み可能な DC であることと自身の所属サイトを確認します[[7]](#ch09-ref-7)。ここまでが探索段階であり、DNS 53 または UDP 389 が遮断されていると「ドメインに接続できません」という初期エラーで止まります。

探索が終わると、参加用の管理者資格情報で Kerberos（TCP 88）の認証を受け、LDAP（TCP 389／636）でコンピューターオブジェクトの存在を確認して属性を設定します。続いて SMB（TCP 445）上の名前付きパイプや RPC（TCP 135＋動的ポート）を使い、SAM・LSA・Netlogon の各インターフェイスを呼び出します[[1]](#ch09-ref-1)。この通信によってコンピューターアカウントのパスワード登録と[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)確立が完了します（[第25章](25-domain-join-secure-channel.md#ch25-overview)）。

日常のドメインログオンでも、同じく DNS 53 と CLDAP 389 で最寄り DC を選んだうえで、W32Time（UDP 123）によって時刻差が Kerberos の許容範囲（既定 5分）に収まっていることを前提に Kerberos（TCP 88）で TGT を取得します[[1]](#ch09-ref-1)。マルチドメインのフォレストでは、認証を受け付けた DC がユニバーサルグループの所属を展開するために GC（TCP 3268／3269）へ問い合わせます（[第15章 2.7節](15-global-catalog.md#ch15-access-and-ports)）。また、ユーザーが期限切れパスワードを変更する場面では Kerberos パスワード変更用の TCP／UDP 464 が使われるため、88番だけを開けて 464番を閉じていると、通常ログオンはできるのにパスワード変更だけが失敗します[[1]](#ch09-ref-1)。

#### 2.2.2 GPO 適用・DC 間複製・PowerShell 管理のポート順序

ログオン後や定期更新のタイミングで走る GPO 適用は、ディレクトリ層とファイル共有層の 2段階に分かれます（[第42章](42-core-group-policy.md#ch42-overview)）。端末は最初に LDAP（TCP 389／636）で DC 上の[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC）から適用対象の GPO 一覧とバージョン番号を取得し、続けて SMB（TCP 445）で DC の `SYSVOL` 共有へ接続して[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT）の実体ファイルを読み取ります。LDAP だけを通し SMB 445 を遮断していると、端末は GPO の存在を認識しながら設定ファイルを取得できず、イベントログに GPO 処理失敗を記録します。

書き込み可能な DC 同士の複製では、宛先 DC が DNS 53 で提供元 DC の Globally Unique Identifier（GUID）ベースの CNAME レコードを名前解決します[[1]](#ch09-ref-1)。続いて Kerberos 88 で相互認証を済ませ、TCP 135 の EPM へ Directory Replication Service Remote Protocol（MS-DRSR）または DFSR のエンドポイントを問い合わせます[[3]](#ch09-ref-3)。その後、EPM から返された動的ポート（または静的固定ポート）へ接続して差分データを転送する順序です。

PowerShell の ActiveDirectory モジュール（`Get-ADDomain`、`Get-ADUser` など）や ADAC は、DNS 53 と Kerberos 88 で名前解決と認証を済ませたあと、DC の **ADWS（TCP 9389）** へ接続します[[1]](#ch09-ref-1)。従来の `ldp.exe` や `dsa.msc`（Active Directory ユーザーとコンピューター）は LDAP（TCP 389／636）と RPC を使います。PowerShell AD モジュールは LDAP ではなく ADWS を使うため、TCP 389 が疎通していても TCP 9389 が遮断されていればコマンドレットは動作しません。管理端末セグメントのファイアウォール規則では、この 2つの経路を別々に許可するかどうかを決めます。

さらに詳しく：[3.1 UDP と TCP の使い分け・MTU と断片化の制御](#ch09-details-udp-tcp-mtu)

実機で確かめる：[4.2 メンバーサーバーから DC への必須ポート到達性を確認する](#ch09-observe-port-reachability)、[4.3 ADWS（TCP 9389）を一時遮断し LDAP との動作差を確認する](#ch09-observe-adws-block)

<a id="ch09-basics-rpc-ports" name="ch09-basics-rpc-ports"></a>

### 2.3 RPC エンドポイントマッパーと動的ポート制御・静的固定

境界ファイアウォールの設計で最も判断を迫られる項目が、RPC の高ポート範囲の扱いです。Windows Server 2008 以降、Windows の TCP／IP 動的ポート範囲は Internet Assigned Numbers Authority（IANA）の勧告に合わせて **49152–65535** へ拡張されました[[4]](#ch09-ref-4)。開始ポートが 49152、ポート数が 16,384 という構成です。Windows Server 2003 以前の旧範囲（1025–5000）とは異なるため、古い設計書を流用すると高ポート通信がすべて遮断されます[[4]](#ch09-ref-4)。

AD DS の[ディレクトリ複製](../GLOSSARY.md#term-ad-replication)を行う NTDS（MS-DRSR）、セキュアチャネルを処理する Netlogon（Netlogon Remote Protocol：MS-NRPC）、SYSVOL 複製を行う DFSR は、既定で動的ポートを使います[[3]](#ch09-ref-3)[[12]](#ch09-ref-12)。これら3サービスは起動時に 49152–65535 の範囲から空いている TCP ポートを確保し、EPM（TCP 135）へ自身のインターフェイス UUID とポート番号を登録します[[3]](#ch09-ref-3)。クライアントや複製先の DC が呼び出す際は、まず TCP 135 の EPM へ問い合わせて該当ポート番号を受け取り、続けてその高ポートへ新しく TCP 接続を張る2段階の動作になります（[第8章 2.2節](08-rpc.md#ch08-endpoint-binding)）[[3]](#ch09-ref-3)。

セキュリティ監査や境界ポリシーの要件によって TCP 49152–65535 の全面開放を避けたい場合は、AD DS の主要3サービスに静的ポートを固定して開放範囲を絞り込めます[[3]](#ch09-ref-3)。既定の動的ポート方式と静的ポート固定方式の違いを[図9-5](#figure-09-network-firewall-architecture-05)に示します。

<a id="figure-09-network-firewall-architecture-05" name="figure-09-network-firewall-architecture-05"></a>

![図9-5 RPC 動的ポート方式と静的ポート固定方式の比較](../images/09-network-firewall-architecture-05.png)

**図9-5**　RPC 動的ポート方式と静的ポート固定方式の比較

[図9-5](#figure-09-network-firewall-architecture-05)のとおり、静的ポートへ固定した場合でも、クライアントは最初のエンドポイント探索に TCP 135 の EPM を使い続けます[[3]](#ch09-ref-3)。したがって、静的ポートを固定しても **TCP 135 の許可は外せません**。固定対象となる 3サービスの設定先、既定値、運用上の注意点は次の表のとおりです[[2]](#ch09-ref-2)[[3]](#ch09-ref-3)。

| 対象サービス | 設定場所・コマンド | 既定の挙動 | 静的固定時の注意点 |
| --- | --- | --- | --- |
| NTDS（Directory Replication Service（DRS）による AD DS 複製、SAM／LSA 系 RPC） | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` の `TCP/IP Port`（`REG_DWORD`） | 値なし（動的 49152–65535） | 設定後は DC の再起動が必要。`DCTcpipPort` と同じ番号を割り当ててはいけない[[3]](#ch09-ref-3) |
| Netlogon（MS-NRPC・セキュアチャネル） | `HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` の `DCTcpipPort`（`REG_DWORD`） | 値なし（動的 49152–65535） | `TCP/IP Port` と重複すると System ログに Netlogon エラー **Event 5809** が記録され、固定が機能しない[[3]](#ch09-ref-3) |
| DFSR（SYSVOL 複製・管理） | `dfsrdiag StaticRPC /port:<番号>`（Windows Management Instrumentation（WMI）`root/microsoftdfs` の `DfsrMachineConfig`） | `RpcPortAssignment = 0`（動的） | 設定後に DFSR サービスの再起動が必要。NTDS・Netlogon とは別の未使用ポートを割り当てる[[2]](#ch09-ref-2) |

静的ポートを固定するときは、次の3点で設定の不備が起きやすくなります。

1. **片方だけの固定による取りこぼし**：クライアント端末は Netlogon RPC だけでなく、SAM RPC、LSA RPC、DRS インターフェイスも呼び出します[[3]](#ch09-ref-3)。`DCTcpipPort` だけを設定して NTDS の `TCP/IP Port` を未設定のままにすると、SAM／LSA 系の RPC が動的ポート範囲を使い続け、境界ファイアウォールで遮断されます[[3]](#ch09-ref-3)。必ず NTDS・Netlogon・DFSR の 3サービスをセットで固定し、すべての DC で同じ設計基準へそろえます。
2. **ポート番号の重複による Event 5809**：NTDS の `TCP/IP Port` と Netlogon の `DCTcpipPort` に同じポート番号を指定すると、後から起動した Netlogon がポート占有に失敗し、System イベントログに **Event 5809** を記録します。ただし、重複のない固定ポートでも、Netlogon サービスを再起動したときに同じ 5809 が記録されます。これは RPC ランタイムのポート管理による設計どおりの動作で、再起動後はそのポートが使われるため無視して構いません[[3]](#ch09-ref-3)。固定ポートには、3サービスで重複せず、ほかの常駐サービスとも衝突しない番号を割り当てます。既定の動的ポート範囲（`49152–65535`）と重ならない 40000番台の空き番号が使えます。動的ポート範囲内の番号を使う場合は、ほかに同じ番号を使うものがないことを確認し、必要に応じて `netsh int ipv4 add excludedportrange` で専用の番号として予約します。
3. **OS 動的ポート範囲の過度な縮小**：`netsh int ipv4 set dynamicport tcp start=<開始> num=<個数>` を使えば OS の動的ポート範囲自体を狭められますが、設定可能な最小個数は 255ポート（開始最小 1025、終了最大 65535）です[[4]](#ch09-ref-4)。多数のクライアントや他 DC と同時に通信する DC で動的ポート数を極端に削ると、DC 自身が送信元として使うエフェメラルポートが枯渇し、LDAP や DNS、複製などの発信接続が失敗します。ファイアウォールの許可範囲を絞る目的なら、OS の動的ポート範囲を無理に縮めるのではなく、上記の 3サービス静的固定と送信元・宛先 IP の限定を組み合わせる方が安全です。

<a id="ch09-observe-dynamic-ports" name="ch09-observe-dynamic-ports"></a>

#### 2.3.1 動的ポート範囲（TCP／UDP）の表示

Windows Server 2008 以降の既定動的ポート範囲（49152–65535）は、DC 上の IPv4 TCP および UDP の設定として `netsh` で確認できます。ドメインコントローラー上で次のコマンドを実行してください。

```powershell
netsh int ipv4 show dynamicport tcp
netsh int ipv4 show dynamicport udp
```

<a id="ch09-screen-verify-09-02" name="ch09-screen-verify-09-02"></a>

![画面9-2 netsh で確認した IPv4 TCP および UDP の動的ポート範囲](../images/captures/VERIFY-09-02.png)

**画面9-2**　netsh で確認した IPv4 TCP および UDP の動的ポート範囲

[画面9-2](#ch09-screen-verify-09-02)のとおり、TCP と UDP のいずれも開始ポート `49152`、ポート数 `16384` の既定範囲が設定されています[[4]](#ch09-ref-4)。

| 項目 | 値 | 読み方 |
| --- | --- | --- |
| `Start Port`（TCP／UDP） | `49152` | 動的ポート割り当ての開始番号（IANA 勧告準拠） |
| `Number of Ports`（TCP／UDP） | `16384` | 割り当て総数。`49152 + 16384 - 1 = 65535` までが動的範囲になる |

境界ファイアウォールで RPC の動的範囲を許可する設計では、DC 側の `Start Port` と `Number of Ports` から求めた範囲とファイアウォール規則の許可範囲が一致しているかを突き合わせてください。

<a id="ch09-observe-static-rpc" name="ch09-observe-static-rpc"></a>

#### 2.3.2 NTDS・Netlogon・DFSR の静的 RPC ポート設定の表示

NTDS、Netlogon、DFSR の3つの RPC サービスについて、静的ポート固定が設定されているか、既定の動的割り当てのままであるかは、ドメインコントローラー上のレジストリと WMI で確認できます。ドメイン管理者または対象 DC の管理者権限で次のコマンドを実行してください。

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' |
  Select-Object 'TCP/IP Port'
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters' |
  Select-Object 'DCTcpipPort'
Get-CimInstance -Namespace root/microsoftdfs -ClassName DfsrMachineConfig |
  Select-Object StaticRpcPortAssignment, RpcPortAssignment
```

<a id="ch09-screen-verify-09-03" name="ch09-screen-verify-09-03"></a>

![画面9-3 NTDS・Netlogon・DFSR の静的 RPC ポート設定の現在値](../images/captures/VERIFY-09-03.png)

**画面9-3**　NTDS・Netlogon・DFSR の静的 RPC ポート設定の現在値

[画面9-3](#ch09-screen-verify-09-03)では、NTDS の `TCP/IP Port` と Netlogon の `DCTcpipPort` が空欄であり、DFSR の `RpcPortAssignment` が `0` を返しています。各出力の読み方は次の表のとおりです。

| 項目 | 値 | 読み方 |
| --- | --- | --- |
| `NTDS\Parameters` の `TCP/IP Port` | 空欄（未定義） | AD DS 複製・SAM／LSA 系の RPC は動的ポート範囲（49152–65535）から自動割り当てされる |
| `Netlogon\Parameters` の `DCTcpipPort` | 空欄（未定義） | Netlogon RPC（MS-NRPC）も動的ポート範囲から自動割り当てされる |
| `DfsrMachineConfig` の `RpcPortAssignment` | `0` | DFSR の静的ポート固定は無効であり、SYSVOL 複製は動的ポートを使う |

静的ポート固定を適用済みの DC では、これら 3か所に互いに重複しないポート番号が表示され、サービス再起動後は `Get-NetTCPConnection -State Listen` でもその番号が `lsass` や `dfsrs` によって待ち受けられていることを確かめられます。

さらに詳しく：[3.3 Windows Defender ファイアウォール既定規則と IPsec 連携](#ch09-details-host-fw-ipsec)、[3.5 設定値・既定値・上限の一覧](#ch09-settings-limits)

<a id="ch09-basics-placement" name="ch09-basics-placement"></a>

### 2.4 ファイアウォール境界と DC・代替サービスの配置パターン

企業ネットワークの境界設計では、セグメントの信頼度と必要な認証・ディレクトリ機能に応じて、DC や代替サービスの配置パターンを選び分けます。代表的な4つの配置パターン（内部セグメント分割、拠点 WAN 配置、DMZ の RODC／AD LDS、Microsoft Entra Application Proxy）を[図9-6](#figure-09-network-firewall-architecture-06)に示します。

<a id="figure-09-network-firewall-architecture-06" name="figure-09-network-firewall-architecture-06"></a>

![図9-6 境界配置の 4 パターンと適用先](../images/09-network-firewall-architecture-06.png)

**図9-6**　境界配置の 4 パターンと適用先

[図9-6](#figure-09-network-firewall-architecture-06)の 4パターンは、社内の VLAN 間で DC を分離する構成、拠点で最寄りの DC へ誘導する構成、DMZ に RODC か AD LDS を置く構成、DC を置かずに Microsoft Entra Application Proxy で公開する構成です。

- **内部セグメント分割（DC 専用 VLAN と業務 VLAN の分離）**：社内ネットワークの中で DC 群を専用セグメントへ集約し、内部ファイアウォールで必須ポート（および静的固定した3つの RPC ポート、または送信元・宛先 IP を絞った動的範囲）だけを許可します。PowerShell 管理用の ADWS（TCP 9389）やリモート管理ポートは管理端末セグメントからだけに限定すると、一般クライアントセグメントからの攻撃面を大きく減らせます。
- **拠点 WAN 配置**：支社やブランチ拠点では、[Active Directory サイト](../GLOSSARY.md#term-ad-site)とサブネットを正確に定義し、拠点内クライアントが最寄りの DC または RODC へ接続するように誘導します（[第5章 2.6節](05-dns-ad.md#ch05-site-selection)）。サブネット定義が漏れていると、拠点端末が WAN 越しに本社 DC へ接続してしまい、認証遅延や想定外のファイアウォール遮断を引き起こします。拠点間の複製はサイト間トポロジー（[第12章](12-replication-topology.md#ch12-overview)）で集約し、ブリッジヘッド DC 同士の経路だけを明示的に許可します。
- **DMZ への RODC または AD LDS 配置**：DMZ 上のアプリケーションサーバーが AD 認証や属性参照を必要とする場合、書き込み可能な DC は配置せず、用途に応じて RODC（[第16章](16-read-only-domain-controllers.md#ch16-overview)）か AD LDS（[第21章](21-ad-lds.md#ch21-overview)）を選びます。RODC はパスワード複製ポリシー（PRP）で明示的に許可したアカウントの秘密しかキャッシュせず、内部の書き込み可能 DC に対して片方向で複製を開始するため、DMZ 側が侵害されたときの被害範囲を限定できます。Windows ドメイン認証そのものが不要でアプリケーション専用の LDAP ストアだけで足りるなら、フォレストから完全に独立させられる AD LDS が適しています。
- **Microsoft Entra Application Proxy（DMZ に DC を置かない公開方式）**：外部ユーザーへ社内の Web アプリケーションを公開し、社内 AD 認証（Kerberos 制約付き委任など）と連携させたい場合は、DMZ に DC を置く代わりに、社内側に配置したコネクタからアウトバウンドの TCP 443 と TCP 80（[証明書失効リスト](../GLOSSARY.md#term-crl)の取得）だけでクラウドへ接続する構成を採ります。インターネット側から DMZ や社内 DC への受信ポート開放を一切設けずに済む点が強みです。

#### 2.4.1 書き込み可能 DC を DMZ や NAT の内側に置いてはいけない理由

境界設計で繰り返し検討されながらも避けるべき構成が、「DMZ に書き込み可能な DC を直接置く構成」と「DC 間またはクライアント–DC 間に NAT を挟む構成」です。Microsoft は NAT 越しの Active Directory 運用をテストしておらず、サポート対象外としています（クライアント側だけがプライベート NAT の内側にあり、すべてのサーバーがパブリック側にある構成を除く）[[5]](#ch09-ref-5)。書き込み可能 DC を DMZ や NAT の内側に置いたときに何が壊れるかを[図9-7](#figure-09-network-firewall-architecture-07)に示します。

<a id="figure-09-network-firewall-architecture-07" name="figure-09-network-firewall-architecture-07"></a>

![図9-7 書き込み可能 DC を DMZ や NAT 内に置くと破綻する仕組み](../images/09-network-firewall-architecture-07.png)

**図9-7**　書き込み可能 DC を DMZ や NAT 内に置くと破綻する仕組み

[図9-7](#figure-09-network-firewall-architecture-07)のとおり、この構成が成り立たない理由は運用ポリシー上の懸念だけでなく、AD DS のプロトコル構造そのものに根ざしています。

1. **DC 探索とサイト判定の失敗**：DC は自身が持つローカル IP アドレスを DNS の A／AAAA レコードとして動的に登録します。NAT 装置が経路上で IP アドレスを書き換えると、DNS から返された IP へクライアントが到達できなかったり、CLDAP ping（`[MS-ADTS]` 6.3.3）で DC がクライアントの送信元 IP をサブネットオブジェクトと照合する際に NAT 装置の IP を使って誤ったサイトを返したりします[[7]](#ch09-ref-7)。
2. **Kerberos SPN と LDAP リフェラル・RPC バインディングの失敗**：NAT 用の変換後アドレスや外部別名を使って接続すると、DC のコンピューターアカウントに登録された SPN と一致せず Kerberos 認証が失敗することがあります。さらに、LDAP のリフェラル応答や RPC EPM のバインディング情報に DC 自身の内部ホスト名やローカル IP が含まれる場合があり、NAT 境界をまたぐ後続通信が途絶することがあります。
3. **境界防御の形骸化と侵害波及**：書き込み可能な DC は、フォレスト内の他 DC と双方向でディレクトリと SYSVOL を複製し、ドメイン全体の資格情報データベース（[`ntds.dit`](../GLOSSARY.md#term-ntds-dit)）を保持します。DMZ から内部 DC へ向けて双方向の RPC・LDAP・Kerberos・SMB ポートを開くこと自体が DMZ の隔離目的と矛盾しており、DMZ の書き込み可能 DC が侵害されれば、ドメイン管理者権限の奪取とフォレスト全体への複製を通じた完全侵害へ直結します。

さらに詳しく：[3.3 Windows Defender ファイアウォール既定規則と IPsec 連携](#ch09-details-host-fw-ipsec)

<a id="ch09-basics-load-balancer" name="ch09-basics-load-balancer"></a>

### 2.5 DC 前面のロードバランサーで認証や通信が失敗する理由

LDAP や LDAPS を使う業務アプリケーションやアプライアンス機器の設定先を1つにまとめたいという理由から、複数台の DC の前面に L4／L7 ロードバランサーを置き、仮想 IP アドレス（VIP）と共通ホスト名（例：`ldap.ad.example.com`）へ通信を集約する設計案が出ることがあります。しかし、AD DS は本来、クライアントが DNS の SRV レコードと DC Locator・サイト定義を使って最寄りの DC を自分で選ぶ作りで、複数の DC があることで冗長になります。そのため、DC 前面のロードバランサーは、AD DS の認証とディレクトリ検索の仕様と、複数の点で衝突します（[第18章 2.7節](18-ldap-security.md#ch18-tls-endpoints)）。

ロードバランサーを挟んだときに個別 DC 側で起きる4つの問題を[図9-8](#figure-09-network-firewall-architecture-08)に示します。

<a id="figure-09-network-firewall-architecture-08" name="figure-09-network-firewall-architecture-08"></a>

![図9-8 DC 前面のロードバランサーが認証とディレクトリ通信を壊す仕組み](../images/09-network-firewall-architecture-08.png)

**図9-8**　DC 前面のロードバランサーが認証とディレクトリ通信を壊す仕組み

[図9-8](#figure-09-network-firewall-architecture-08)の4つの問題は、ロードバランサーのセッション維持（スティッキーセッション）設定だけでは解消できません。

- **Kerberos SPN の一意性が保てなくなる**：Kerberos のサービスチケット発行では、接続先ホスト名に対応する SPN（例：`LDAP/ldap.ad.example.com`）がフォレスト内でただ1つのアカウントに一意に登録されている必要があります。複数の DC コンピューターアカウントへ同じ VIP 名の SPN を重複登録することはできないため、VIP 名宛ての Kerberos 認証は成立しません。結果として NTLM や平文の簡易バインドを使わざるを得なくなり、セキュリティ要件と衝突します。
- **チャネルバインディングトークン（CBT）の不一致**：LDAPS（TCP 636）でロードバランサーが TLS を終端（オフロード）し、背後 DC へ別の TLS セッションで再暗号化すると、クライアントが見た外側 TLS 証明書のハッシュ値と、背後 DC が終端した TLS セッションの値が食い違います[[15]](#ch09-ref-15)。DC 側で `LdapEnforceChannelBinding` が有効な環境では、この不一致が中継攻撃の兆候と判定されて認証が拒否されます（[第18章 2.4節](18-ldap-security.md#ch18-channel-binding)）[[15]](#ch09-ref-15)。
- **LDAP リフェラルと動的 RPC の迂回**：LDAP 検索が別ドメインや別パーティションのリフェラルを返すとき、応答に含まれる参照先は、フォレストの `crossRef` が持つ DNS 名で示され、ロードバランサーの VIP 名とは限りません（[第17章 2.6節](17-directory-search.md#ch17-referrals)）。クライアントがリフェラルを追跡しようとすると、参照先へ VIP を経由しない新しい接続を張るため、VIP 経由だけを許可したファイアウォールで遮断されることがあります。RPC でも EPM 応答後の高ポート接続が個別 DC へ向かうため同じ不整合が起きます。
- **状態を持つ検索（ページング Cookie など）の喪失**：[LDAP のページング](../GLOSSARY.md#term-ldap-paging)検索では、Cookie が発行した DC の中の検索の状態を指します（[第17章 2.9.1節](17-directory-search.md#ch17-paging-and-range-f0dbeaf)）。ロードバランサーが同じクライアントからの続行要求を別の DC へ振り分けると、元の DC の Cookie では同じ結果の続きが得られるとは限らず、検索が途中で失敗することがあります。変更通知の検索も、通知が届くのは接続を張っている間だけです。

DNS SRV レコードに対応しない古い機器やアプライアンスを接続する必要がある場合は、DC の前にロードバランサーを置かないでください。まず機器側で複数の DC ホスト名をプライマリ／セカンダリの優先リストとして登録できるかを確認してください。単一ホスト名しか入力できない制約がある場合に限って、ドメイン名（例：`ad.example.com`）の DNS ラウンドロビンや、該当用途へ限定した AD LDS インスタンスの利用を検討してください。やむを得ず既存機器の前段に L4 転送を置く場合でも、ロードバランサーで TLS を終端しないパススルー構成と各 DC 証明書の Subject Alternative Name（SAN）整合性を確認してください。あわせて CBT および簡易バインドの影響範囲を個別に検証し、適用範囲を限定してください（[第18章 2.7節](18-ldap-security.md#ch18-tls-endpoints)）。

さらに詳しく：[3.2 ステートフルファイアウォールのアイドル切断と KeepAlive](#ch09-details-idle-keepalive)

<a id="ch09-observations" name="ch09-observations"></a>

### 2.6 状態の確認に使う値とコマンド

ネットワーク設計の妥当性を点検したり、通信障害の切り分けを進めたりするときは、DC 側で待ち受けているポートとプロセス、OS の動的ポート範囲、3サービスの静的 RPC 設定、クライアント側からの到達性、ホストファイアウォール規則を、段階的に確かめてください。主な確認対象と読み取りコマンドは次の表のとおりです。

| 確認する対象 | 何が分かるか | 読む方法（コマンド） | 説明と実例の節 |
| --- | --- | --- | --- |
| DC の待ち受けポートと担当プロセス | 各 AD ポートが `Listen` 状態か、どのプロセスが占有しているか | `Get-NetTCPConnection -State Listen` | [2.1節](#ch09-overview-matrix)、[2.1.2節](#ch09-observe-listen-ports) |
| OS の動的ポート範囲 | TCP／UDP の開始ポートとポート数（既定 49152 から 16,384個） | `netsh int ipv4 show dynamicport tcp` | [2.3節](#ch09-basics-rpc-ports)、[2.3.1節](#ch09-observe-dynamic-ports) |
| NTDS・Netlogon・DFSR の静的 RPC ポート | 動的割り当てか、特定の静的ポートに固定されているか | `Get-ItemProperty`（NTDS／Netlogon）、`Get-CimInstance DfsrMachineConfig` | [2.3節](#ch09-basics-rpc-ports)、[2.3.2節](#ch09-observe-static-rpc) |
| クライアントから DC への TCP 到達性 | 経路上のファイアウォールで各ポートが通るか | `Test-NetConnection <DC> -Port <番号>` | [2.1節](#ch09-overview-matrix)、[4.2節](#ch09-observe-port-reachability) |
| ホストファイアウォールの AD DS 規則 | DC 自身で有効な既定規則と方向・許可状態 | `Get-NetFirewallRule -DisplayGroup 'Active Directory Domain Services'` | [3.3節](#ch09-details-host-fw-ipsec)、[3.3.1節](#ch09-observe-fw-rules) |
| LDAP 接続のアイドル切断設定 | `MaxConnIdleTime` や `InitRecvTimeout` の既定のクエリポリシーでの現在値 | `ntdsutil "ldap policies" connections ... "Show Values"` | [3.2節](#ch09-details-idle-keepalive)、[4.4節](#ch09-diagnosis) |

さらに詳しく：[3.5 設定値・既定値・上限の一覧](#ch09-settings-limits)

実機で確かめる：[4.2 メンバーサーバーから DC への必須ポート到達性を確認する](#ch09-observe-port-reachability)〜[4.4 読み取りコマンドでネットワーク障害の層を切り分ける](#ch09-diagnosis)

<a id="ch09-details" name="ch09-details"></a>

## 3. 詳細：プロトコル別の通信仕様・パケットサイズ・制限パラメータ

<a id="ch09-details-udp-tcp-mtu" name="ch09-details-udp-tcp-mtu"></a>

### 3.1 UDP と TCP の使い分け・MTU と断片化の制御

前提：[2.1 プロトコルと通信ペアごとの必須ポートと方向](#ch09-overview-matrix)、[2.2 処理フェーズごとに使われるポートの順序](#ch09-basics-port-sequence)

AD DS の通信で「小さな要求は通るのに、大きな応答や特定のユーザーだけが失敗する」という事象が起きるときは、UDP から TCP へのフォールバック設定と、経路上の MTU・断片化処理を確認します。DNS、CLDAP、Kerberos、および Path MTU Discovery（PMTUD）の3領域の関係を[図9-9](#figure-09-network-firewall-architecture-09)に示します。

<a id="figure-09-network-firewall-architecture-09" name="figure-09-network-firewall-architecture-09"></a>

![図9-9 UDP と TCP の使い分け・Kerberos と MTU の制御](../images/09-network-firewall-architecture-09.png)

**図9-9**　UDP と TCP の使い分け・Kerberos と MTU の制御

[図9-9](#figure-09-network-firewall-architecture-09)では、DNS と CLDAP が UDP を使い、DNS は応答が大きいときに TCP へ切り替わります。Kerberos 88 は既定で UDP を使わずに TCP を使い、PMTUD は ICMP Type 3 Code 4 の通知で成り立ちます。

#### 3.1.1 DNS と CLDAP（UDP 389）の動作

DNS（ポート 53）は通常の問い合わせを軽量な UDP で行いますが、複数の SRV レコードや Domain Name System Security Extensions（[DNSSEC](../GLOSSARY.md#term-dnssec)）署名を含む応答ではサイズが大きくなります[[1]](#ch09-ref-1)。応答が UDP のメッセージ上限を超える場合、サーバーは応答ヘッダーに TC（Truncated）ビットを立てて返します[[1]](#ch09-ref-1)。この上限は拡張なしでは 512バイトで、Extension Mechanisms for DNS（EDNS0）の OPT 擬似レコードで受信可能サイズ（例：4,096バイト）を通知した場合はその値になります。クライアントは TC ビットが立った応答を受け取ると、直ちに TCP 53 で同じ問い合わせを再送します。また、セカンダリゾーンへのゾーン転送（AXFR／IXFR）も TCP 53 を使います。ファイアウォールで UDP 53 だけを許可し TCP 53 を遮断していると、平時の A レコード解決は動くのに大規模な SRV 応答や DNSSEC 検証だけが失敗します。

一方、DC Locator が候補 DC の生存と所属サイトを確かめる LDAP ping（`[MS-ADTS]` 6.3.3）は、UDP 389 上の CLDAP で RootDSE の `netlogon` 属性を照会します[[7]](#ch09-ref-7)。DC はクライアントの送信元 IP アドレスとフィルタ条件を評価し、`NETLOGON_SAM_LOGON_RESPONSE_EX` 構造体にサイト名、DC フラグ、ドメイン／フォレスト名を詰めて UDP で返します。DC フラグは、GC か、[鍵配布センター](../GLOSSARY.md#term-kdc)（KDC）か、書き込み可能か RODC かを示します[[7]](#ch09-ref-7)[[8]](#ch09-ref-8)。TCP 389（通常 LDAP）だけを開けて UDP 389 を遮断すると、DC Locator の生存確認がタイムアウトしてログオンやドメイン参加が大幅に遅延するか失敗します。Windows Server 2025 では、Remote Mailslot が SMB と DC ロケーターの両方で既定で無効です[[16]](#ch09-ref-16)。

#### 3.1.2 Kerberos の `MaxPacketSize` と、既定で UDP を使わない動作

Windows Server 2003 以前の OS では、1,465バイト以下の Kerberos メッセージを UDP 88 で送り、超過時のみ TCP 88 へ切り替える既定動作でした[[6]](#ch09-ref-6)。しかし多数のセキュリティグループに所属するユーザーでは、チケットに埋め込まれる特権属性証明書（PAC）が数キロバイトから十数キロバイトへ膨らみ、VPN や拠点 WAN の途中で UDP パケットが断片化・欠落して認証エラーが多発しました[[6]](#ch09-ref-6)。

この問題を防ぐため、Windows Vista および Windows Server 2008 以降では、`HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters` の `MaxPacketSize`（`REG_DWORD`）の既定値が **`0`** に変更されました[[6]](#ch09-ref-6)。`MaxPacketSize = 0` は Kerberos クライアントの UDP 使用を無効にし、最初から TCP 88 で KDC へ接続する動作を意味します（旧 OS 互換や明示的な強制として **`1`** を設定した場合も同様に TCP 88 を使います）[[6]](#ch09-ref-6)。そのため、現行の Windows 環境でファイアウォールが UDP 88 だけを許可して TCP 88 を閉じていると、Kerberos 認証は最初から成立しません。

#### 3.1.3 MTU と Path MTU Discovery（ICMP Type 3 Code 4）

IPsec VPN、Generic Routing Encapsulation（GRE）トンネル、クラウドの閉域接続回線、あるいは仮想ネットワークのオーバーレイを経由すると、カプセル化ヘッダーの分だけ経路上の MTU が標準の Ethernet 1,500バイトより小さくなります（例：1,400〜1,420バイト）。Windows の TCP スタックは送信パケットの IP ヘッダーに DF（Don't Fragment）ビットを立てて送出します。経路上で MTU を超えたルーターは、**ICMP Type 3 Code 4（Destination Unreachable: Fragmentation Needed）**を返します（IPv6 環境では ICMPv6 Type 2 Packet Too Big）。送信元はこの通知を受け取って最大セグメントサイズ（MSS）を自動的に引き下げる仕組みです。

ところが、セキュリティ強化を意図して境界ファイアウォールで ICMP を全面遮断すると、ルーターが返した Type 3 Code 4 の通知が送信元へ届きません。結果として、TCP 3 ウェイハンドシェイクや短い認証要求のように MTU 以下に収まるパケットは正常に通り抜けます。一方、大きい Kerberos チケット、多数の属性を返す LDAP 検索、あるいは SYSVOL からの GPO ファイル転送のようにフルサイズの TCP セグメントを送る瞬間だけ通信がハングします。これが「PMTUD ブラックホール」です。ICMPv4 Type 3 Code 4 と ICMPv6 Type 2 は、経路制御に不可欠な通信として必ず許可してください。Echo Request（ping）の制限にも注意が必要です。Microsoft の LDAP クライアントは、LDAP 要求の応答を長く待つとき、ICMP の ping でサーバーがネットワーク上にいるかを確かめ、応答がなければ `LDAP_TIMEOUT` で要求を失敗させます。Windows リダイレクターも、接続の前や DFS でサーバーを見つけたときに ICMP の ping を使います[[1]](#ch09-ref-1)。

さらに詳しく：[3.5 設定値・既定値・上限の一覧](#ch09-settings-limits)

実機で確かめる：[4.4 読み取りコマンドでネットワーク障害の層を切り分ける](#ch09-diagnosis)

<a id="ch09-details-idle-keepalive" name="ch09-details-idle-keepalive"></a>

### 3.2 ステートフルファイアウォールのアイドル切断と KeepAlive

前提：[2.3 RPC エンドポイントマッパーと動的ポート制御・静的固定](#ch09-basics-rpc-ports)、[2.4 ファイアウォール境界と DC・代替サービスの配置パターン](#ch09-basics-placement)

すべての必須ポートが開いていて MTU にも問題がないにもかかわらず、一定時間操作しなかったあとの初回要求だけで RPC エラー（1722「RPC サーバーを利用できません」）や LDAP の応答遅延・切断が断続的に起きることがあります。この事象の多くは、ステートフルファイアウォールのセッションアイドルタイムアウト、DC の LDAP アイドル切断タイマー、Windows OS の TCP KeepAlive 間隔という3つのタイマーの不整合から生まれます[[10]](#ch09-ref-10)。

3つのタイマーの時間軸と、サイレント破棄によって起きる障害の連鎖を[図9-10](#figure-09-network-firewall-architecture-10)に示します。

<a id="figure-09-network-firewall-architecture-10" name="figure-09-network-firewall-architecture-10"></a>

![図9-10 ステートフル ファイアウォールのアイドル切断と KeepAlive の関係](../images/09-network-firewall-architecture-10.png)

**図9-10**　ステートフル ファイアウォールのアイドル切断と KeepAlive の関係

[図9-10](#figure-09-network-firewall-architecture-10)が示すように、3つのタイマーの既定値には大きな差があります。

- **LDAP の `MaxConnIdleTime`（既定 900秒＝15分）**：AD DS の既定の LDAP クエリポリシー（`Default Query Policy`）では、クライアントからの要求が途絶えた LDAP 接続を DC 側から切断する上限 `MaxConnIdleTime` が 900秒に設定されています[[10]](#ch09-ref-10)。あわせて、新規接続後に最初の要求を待つ `InitRecvTimeout` の既定値は 120秒です[[10]](#ch09-ref-10)。DC 側が正常にタイムアウトに到達した場合は、LDAP の切断通知と TCP FIN を送信して接続を正常に終了します。
- **Windows OS の `KeepAliveTime`（既定 7,200,000 ms＝2時間）**：Windows の TCP／IP スタックがアイドル接続へ死活確認パケットを送り始める既定の間隔（`HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\KeepAliveTime`）は 2時間です。RPC や常駐の LDAP 接続プールが 1本の TCP コネクションを長く保持していても、OS レベルでは 2時間経過するまで無通信の相手へ確認パケットを送りません。この確認パケットは、アプリケーションが接続ごとに `SO_KEEPALIVE` を有効にした場合だけ送られます[[14]](#ch09-ref-14)。
- **ステートフルファイアウォールのサイレント破棄**：ファイアウォール側の TCP アイドルタイムアウトが短く（例：5〜15分）、しかも状態表からエントリを削除する際に双方へ TCP RST を送出せず通知せずに破棄する設定になっていると、クライアントも DC も接続が生きていると誤認したまま残ります。次にアプリケーションや RPC ランタイムがそのキャッシュ済み接続へパケットを送った瞬間、ファイアウォールに一致するセッションがないためパケットが破棄され、TCP 再送タイムアウトまで数十秒から数分間の停止や RPC 1722 エラーが発生します。

この不整合を防ぐ対策は3つあり、組み合わせて使います。第1に、AD DS 通信を通す内部ファイアウォール規則の TCP セッションアイドルタイムアウトを 30分以上（理想的には 60分）へ延ばし、少なくとも LDAP の `MaxConnIdleTime`（15分）より十分に長くします。第2に、セッション表から削除する際にファイアウォールがクライアント・DC 双方へ TCP RST を送出する設定を有効にし、両端の OS が切断を即座に検知して新規接続を張り直せるようにします。第3に、ファイアウォール側のタイムアウトを延長できない環境で長時間接続を安定させたい場合は、キープアライブを有効にしている接続について、対象サーバーの `KeepAliveTime` をファイアウォールのアイドル時間より短く調整します（たとえばファイアウォールが 15分なら 5〜10分程度）。ただし全端末へ一律に極端な短間隔を配るとネットワーク上の制御パケットが増えるため、対象サーバーを絞って効果を測定します。

さらに詳しく：[3.5 設定値・既定値・上限の一覧](#ch09-settings-limits)

実機で確かめる：[4.4 読み取りコマンドでネットワーク障害の層を切り分ける](#ch09-diagnosis)

<a id="ch09-details-host-fw-ipsec" name="ch09-details-host-fw-ipsec"></a>

### 3.3 Windows Defender ファイアウォール既定規則と IPsec 連携

前提：[2.1 プロトコルと通信ペアごとの必須ポートと方向](#ch09-overview-matrix)、[2.4 ファイアウォール境界と DC・代替サービスの配置パターン](#ch09-basics-placement)

境界ファイアウォールだけでなく、DC 自身の OS 上で動作する Windows Defender ファイアウォール（セキュリティが強化された Windows Defender ファイアウォール）も通信を許可または遮断して保護します。サーバーを DC へ昇格すると、表示グループ **`Active Directory Domain Services`** に属する多数の既定規則が自動的に有効化されます。このグループには、LDAP（TCP／UDP 389）、Secure LDAP（TCP 636）、GC（TCP 3268／3269）、RPC 動的ポート（`lsass.exe` 宛て）の受信規則が含まれます。さらに SAM／LSA、W32Time（UDP 123）、ICMPv4／ICMPv6 Echo Request などの規則も含まれます。

ホスト側で通信の通過可否を決めるファイアウォール規則と、IP 層での相互認証と暗号化を決める Internet Protocol Security（IPsec）接続セキュリティ規則の違いを[図9-11](#figure-09-network-firewall-architecture-11)に示します。

<a id="figure-09-network-firewall-architecture-11" name="figure-09-network-firewall-architecture-11"></a>

![図9-11 Windows Defender ファイアウォールと IPsec 接続セキュリティ規則の役割の違い](../images/09-network-firewall-architecture-11.png)

**図9-11**　Windows Defender ファイアウォールと IPsec 接続セキュリティ規則の役割の違い

[図9-11](#figure-09-network-firewall-architecture-11)が示すとおり、ファイアウォール規則と接続セキュリティ規則（IPsec）は独立した 2種類の制御です（[第52章 1.3節](52-ipsec-policy.md#ch52-overview-86a179f)）。IPsec の接続セキュリティ規則で IKEv2 や AuthIP による相互認証とセキュリティアソシエーション（SA）を確立しても、そのパケットをポートへ通すか遮断するかはファイアウォール規則が判定します。逆に、ファイアウォール規則で`Allow the connection if it is secure`（接続がセキュリティで保護されている場合のみ許可）を指定すると、IPsec で認証・保護された通信だけを受け入れるドメイン隔離やサーバー隔離を構成できます（[第52章 2.7節](52-ipsec-policy.md#ch52-isolation-design)）。

IPsec によるドメイン隔離を AD DS 環境へ導入するときは、認証のブートストラップ例外を必ず設計に組み込んでください。起動直後のクライアント端末はまだ Kerberos チケットを持っていません。そのため DC の **Kerberos（88）、DNS（53）、W32Time（123）、および ICMP** を IPsec 必須の対象から除外しておかないと、IPsec の認証に必要なチケットを DC から取得できずデッドロックに陥ります。

DC 上の Windows Defender ファイアウォールサービス（`mpssvc`）を、トラブルシューティングや運用簡略化のために停止・無効化する構成は推奨されません。サービスを止めると IPsec の接続セキュリティ規則も機能しなくなり、ドメインプロファイルとパブリックプロファイルの分離やリモート IP スコープによる制御も行われなくなります。通信元を絞りたい場合は、既定の `Active Directory Domain Services` 規則を有効にしたまま、対象規則のスコープ（リモート IP アドレス）を管理セグメントや拠点サブネットへ限定する運用を採ります。

<a id="ch09-observe-fw-rules" name="ch09-observe-fw-rules"></a>

#### 3.3.1 DC の Windows Defender ファイアウォール既定規則の表示

サーバーを DC へ昇格すると `Active Directory Domain Services` 表示グループの既定規則が有効になります。ドメインコントローラー上で現在有効になっている規則の一覧は、ドメイン管理者または対象 DC の管理者権限で次のコマンドを実行して確認できます。

```powershell
Get-NetFirewallRule -DisplayGroup 'Active Directory Domain Services' |
  Where-Object Enabled -eq 'True' |
  Select-Object DisplayName, Direction, Action |
  Select-Object -First 12 |
  Format-Table -AutoSize
```

<a id="ch09-screen-verify-09-05" name="ch09-screen-verify-09-05"></a>

![画面9-4 DC で有効になっている AD DS 既定ファイアウォール規則の一覧](../images/captures/VERIFY-09-05.png)

**画面9-4**　DC で有効になっている AD DS 既定ファイアウォール規則の一覧

[画面9-4](#ch09-screen-verify-09-05)では、Secure LDAP、GC 用 LDAP、RPC、TCP／UDP の LDAP、SAM／LSA、W32Time（NTP-UDP-In）、ICMPv4／ICMPv6 Echo Request の既定規則がいずれも `Allow` として有効化されていることが分かります。

| 項目（規則表示名） | 方向・動作 | 読み方 |
| --- | --- | --- |
| `Secure LDAP (TCP-In)`・`LDAP for Global Catalog (TCP-In)` | `Inbound` / `Allow` | LDAPS（636）と GC（3268）の受信を許可する既定規則 |
| `Active Directory Domain Controller (RPC)` | `Inbound` / `Allow` | `lsass.exe` 宛ての RPC 動的ポート通信を許可する規則 |
| `LDAP (TCP-In)`・`LDAP (UDP-In)` | `Inbound` / `Allow` | TCP 389 のディレクトリ検索と UDP 389 の CLDAP ping の双方を許可している |
| `W32Time (NTP-UDP-In)` | `Inbound` / `Allow` | ドメインメンバーからの時刻同期要求（UDP 123）を受け付ける規則 |

先頭 12件以降にも Kerberos（TCP／UDP 88・464）や GC over TLS（3269）の規則が同じグループに並んでいます。全件を一覧するときは `Select-Object -First 12` を外して実行してください。

<a id="ch09-details-version-diff" name="ch09-details-version-diff"></a>

### 3.4 OS バージョンによる違い（Windows Server 2016〜2025）

前提：[2.1 プロトコルと通信ペアごとの必須ポートと方向](#ch09-overview-matrix)、[2.3 RPC エンドポイントマッパーと動的ポート制御・静的固定](#ch09-basics-rpc-ports)

AD DS の基本ポート番号（53、88、123、135、389、445、464、636、3268、3269、9389）と動的ポート範囲（49152–65535）は Windows Server 2016 から 2025 まで共通です[[1]](#ch09-ref-1)[[4]](#ch09-ref-4)。一方、通信の暗号化・署名・トランスポート保護の既定値は、世代とセキュリティ更新プログラムによって段階的に強化されてきました[[9]](#ch09-ref-9)[[12]](#ch09-ref-12)。とくに Windows Server 2025 では既定の暗号化要件と SMB over Quick UDP Internet Connections（QUIC）の対応範囲が大きく変わっています[[9]](#ch09-ref-9)[[11]](#ch09-ref-11)。Windows Server 2016・2019・2022・2025 の違いを次の表で比較します。

| 項目 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
| --- | --- | --- | --- | --- |
| 動的ポート範囲（TCP／UDP） | 49152–65535（16,384個）[[4]](#ch09-ref-4) | 49152–65535（16,384個）[[4]](#ch09-ref-4) | 49152–65535（16,384個）[[4]](#ch09-ref-4) | 49152–65535（16,384個）[[4]](#ch09-ref-4) |
| Kerberos `MaxPacketSize` 既定値 | `0`（UDP を使わず TCP 88 を使う）[[6]](#ch09-ref-6) | `0`（UDP を使わず TCP 88 を使う）[[6]](#ch09-ref-6) | `0`（UDP を使わず TCP 88 を使う）[[6]](#ch09-ref-6) | `0`（UDP を使わず TCP 88 を使う）[[6]](#ch09-ref-6) |
| Netlogon RPC 暗号化強制（CVE-2022-38023／`RequireSeal`） | 2023年 6月 13日の更新から既定で強制、7月 11日の更新で互換モードが廃止[[13]](#ch09-ref-13) | 2023年 6月 13日の更新から既定で強制、7月 11日の更新で互換モードが廃止[[13]](#ch09-ref-13) | 2023年 6月 13日の更新から既定で強制、7月 11日の更新で互換モードが廃止[[13]](#ch09-ref-13) | —（KB5021130 の適用対象は Windows Server 2022 まで） |
| LDAP クライアント／サーバー保護の既定（新規構成時） | サーバー署名要求は既定で「なし」 | サーバー署名要求は既定で「なし」 | サーバー署名要求は既定で「なし」 | ポリシー未設定時にサーバー署名要求、およびクライアントの [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）バインド後に既定で暗号化[[9]](#ch09-ref-9) |
| LDAP チャネルバインディング（`LdapEnforceChannelBinding`）の既定（新規構成時） | `0`（Never） | `0`（Never） | `0`（Never） | `1`（When supported）[[15]](#ch09-ref-15) |
| SMB over QUIC（UDP 443） | 非対応 | 非対応 | Azure Edition のみ対応 | Standard／Datacenter を含む全エディションのファイルサーバーで利用可能（AD 参加ファイルサーバーは DC への内部経路を別途維持）[[11]](#ch09-ref-11) |
| クライアント SMB 署名の既定 | サーバー要求時のみ（`SYSVOL`・`NETLOGON` への接続は必須） | サーバー要求時のみ（`SYSVOL`・`NETLOGON` への接続は必須） | サーバー要求時のみ（`SYSVOL`・`NETLOGON` への接続は必須） | すべての送信 SMB 接続で既定により署名を必須化[[16]](#ch09-ref-16) |

Windows Server 2025 で全エディションへ拡大された SMB over QUIC は、インターネット越しや非信頼ネットワークからファイルサーバーへ接続する際に、従来の TCP 445 に代えて TLS 1.3 で保護された **UDP 443** のトンネルを使う機能です[[11]](#ch09-ref-11)。ただし、AD 参加済みのファイルサーバーが利用者を認証するには、ファイルサーバーから社内 DC への通信経路（Kerberos 利用時は KDC プロキシなど）が必要であり、DC 自体をインターネットへ直接公開する仕組みではありません[[11]](#ch09-ref-11)。

Windows Server 2025 で新しく構築した DC および Windows 11 24H2 以降のクライアントでは、SASL バインド後の LDAP 通信が既定で暗号化され、サーバー側ポリシー未設定時にも [LDAP 署名](../GLOSSARY.md#term-ldap-signing)が要求されます[[9]](#ch09-ref-9)。Netlogon RPC の暗号化（Sealing）は、CVE-2022-38023 への対応として、Windows Server 2022 以前の DC でも 2023年 6月 13日の更新から既定で強制されます[[13]](#ch09-ref-13)。こうした保護の強化に伴い、経路上のファイアウォールで DPI や TLS 復号（SSL インスペクション）を AD 通信へ誤って適用すると、改ざん検知や CBT 不一致で通信が即座に拒否されます。AD DS の通信経路では、暗号化済みプロトコルの復号・書き換えを除外対象として設計することが前提になります。

<a id="ch09-settings-limits" name="ch09-settings-limits"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.3 RPC エンドポイントマッパーと動的ポート制御・静的固定](#ch09-basics-rpc-ports)、[3.1 UDP と TCP の使い分け・MTU と断片化の制御](#ch09-details-udp-tcp-mtu)〜[3.3 Windows Defender ファイアウォール既定規則と IPsec 連携](#ch09-details-host-fw-ipsec)

本章で解説した主要な設定値、既定値、上限、および確認先の節は次の表のとおりです。

| 項目 | 場所・設定名 | 既定値・仕様・上限 | 説明している節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| TCP／UDP 動的ポート範囲 | `netsh int ipv4 show dynamicport tcp`（および `udp`） | 開始 `49152`、個数 `16384`（`49152–65535`）。設定可能な最小個数は `255`、開始最小 `1025`、終了最大 `65535`[[4]](#ch09-ref-4) | [2.3節](#ch09-basics-rpc-ports) | [2.3.1節](#ch09-observe-dynamic-ports) |
| NTDS 静的 RPC ポート | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters\TCP/IP Port`（`REG_DWORD`） | 既定は値なし（動的割り当て）。固定時は `DCTcpipPort` と重複不可[[3]](#ch09-ref-3) | [2.3節](#ch09-basics-rpc-ports) | [2.3.2節](#ch09-observe-static-rpc) |
| Netlogon 静的 RPC ポート | `HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters\DCTcpipPort`（`REG_DWORD`） | 既定は値なし（動的割り当て）。NTDS と重複すると Event 5809 を記録[[3]](#ch09-ref-3) | [2.3節](#ch09-basics-rpc-ports) | [2.3.2節](#ch09-observe-static-rpc) |
| DFSR 静的 RPC ポート | `dfsrdiag StaticRPC /port:<番号>`（`DfsrMachineConfig.RpcPortAssignment`） | 既定は `0`（動的割り当て）[[2]](#ch09-ref-2) | [2.3節](#ch09-basics-rpc-ports) | [2.3.2節](#ch09-observe-static-rpc) |
| Kerberos の UDP／TCP 切り替えしきい値 | `HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters\MaxPacketSize`（`REG_DWORD`） | Windows Server 2008 以降は既定 `0`（UDP を使わず TCP 88 を使う）。`1` でも TCP 強制[[6]](#ch09-ref-6) | [3.1節](#ch09-details-udp-tcp-mtu) | —（実機確認は [第31章 4.13節](31-kerberos.md#ch31-observe-skew-and-maxpacketsize)） |
| LDAP アイドル切断時間 | `Default Query Policy` の `MaxConnIdleTime` | 既定 `900` 秒（15分）[[10]](#ch09-ref-10) | [3.2節](#ch09-details-idle-keepalive) | [4.4節](#ch09-diagnosis) |
| LDAP 初回受信タイムアウト | `Default Query Policy` の `InitRecvTimeout` | 既定 `120` 秒[[10]](#ch09-ref-10) | [3.2節](#ch09-details-idle-keepalive) | [4.4節](#ch09-diagnosis) |
| Windows TCP KeepAlive 間隔 | `HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\KeepAliveTime`（`REG_DWORD`） | 既定 `7,200,000` ミリ秒（2時間）。`SO_KEEPALIVE` を有効にした接続にだけ適用[[14]](#ch09-ref-14) | [3.2節](#ch09-details-idle-keepalive) | [4.4節](#ch09-diagnosis) |
| ADWS 待ち受けポート | `Microsoft.ActiveDirectory.WebServices` | TCP `9389`[[1]](#ch09-ref-1) | [2.1節](#ch09-overview-matrix)、[2.2節](#ch09-basics-port-sequence) | [2.1.2節](#ch09-observe-listen-ports)、[4.3節](#ch09-observe-adws-block) |

<a id="ch09-hands-on" name="ch09-hands-on"></a>

## 4. 実機で確かめる：ポート到達性と遮断時の動作差

この部では、ドメインコントローラーとメンバーサーバーの 2台を使いを使います。

<a id="ch09-ho-tools" name="ch09-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

実機の確認には、PowerShell のネットワーク管理コマンドレット（`Test-NetConnection`、`New-NetFirewallRule`、`Remove-NetFirewallRule`）、`nltest`、`ping`、`ntdsutil` を使います。Remote Server Administration Tools（RSAT）に含まれる ActiveDirectory モジュールの `Get-ADDomain` も使います。4.2.1節と 4.3節でメンバーサーバー上に一時的なファイアウォール規則を作成・削除するには、メンバーサーバーのローカル管理者権限が必要です。

実機確認の環境構成と各節で確かめる項目の関係を[図9-12](#figure-09-network-firewall-architecture-12)に示します。

<a id="figure-09-network-firewall-architecture-12" name="figure-09-network-firewall-architecture-12"></a>

![図9-12 実機確認の構成と一時遮断による動作差の検証](../images/09-network-firewall-architecture-12.png)

**図9-12**　実機確認の構成と一時遮断による動作差の検証

[図9-12](#figure-09-network-firewall-architecture-12)では、メンバーサーバーから DC への到達性の確認（4.2節）と一時遮断（4.3節）を行い、DC 側では待ち受けポート、動的範囲と静的設定、ホストファイアウォール規則を確かめます。環境の状態を変える操作を含むのは **4.2.1節と 4.3節** です。4.2節前半のポート到達性確認と 4.4節は、通信状態と設定の読み取りのみを行います。4.2.1節と 4.3節の一時遮断はメンバーサーバー側の送信規則のみに限定し、確認の直後に規則を削除して元の状態へ戻してください。

| 操作 | 変わること | 戻し方 |
| --- | --- | --- |
| ポート別の送信遮断規則 `Temp-PortMatrix` の作成・切替（[4.2.1節](#ch09-observe-port-block-matrix)） | メンバーサーバーから DC への指定ポート（TCP 88／3268／636／445／464）の送信のみが一時的に遮断され、該当機能の通信が失敗する | 各ステップの切替時と節の末尾（`finally` ブロック）で、コードが `Remove-NetFirewallRule -DisplayName 'Temp-PortMatrix'` を実行して規則を削除する。出力で全 6ポートの疎通と機能回復を確かめる |
| 送信遮断規則 `Temp-Block-ADWS-Out` の作成（[4.3節](#ch09-observe-adws-block)） | メンバーサーバーから TCP 9389（ADWS）への送信のみが一時的に遮断され、PowerShell AD モジュールの接続が失敗する | 同じ節の末尾で `Remove-NetFirewallRule -Name 'Temp-Block-ADWS-Out'` を実行して即座に削除し、`Get-ADDomain` の成功を確かめる |

試験用に作成・後片付けする一時オブジェクトは次の 2件です。

| オブジェクト名 | 種類 | 作成／使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `Temp-PortMatrix` | Windows Defender ファイアウォール送信遮断規則（メンバーサーバー上） | [4.2.1節](#ch09-observe-port-block-matrix) | [4.2.1節](#ch09-observe-port-block-matrix)（コマンド末尾で削除） |
| `Temp-Block-ADWS-Out` | Windows Defender ファイアウォール送信遮断規則（メンバーサーバー上） | [4.3節](#ch09-observe-adws-block) | [4.3節](#ch09-observe-adws-block)（コマンド末尾で削除） |

<a id="ch09-observe-port-reachability" name="ch09-observe-port-reachability"></a>

### 4.2 メンバーサーバーから DC への必須ポート到達性を確認する

DC 側で各ポートが待ち受けていても、途中のファイアウォールやルーティングで遮断されていればクライアントやメンバーサーバーからは通信できません。メンバーサーバー上で次の `Test-NetConnection` を実行し、DC（`dc01`）の主要 10ポートへの TCP 到達性を一括で確かめてください。

```powershell
53,88,135,389,445,464,636,3268,3269,9389 | ForEach-Object {
  $r = Test-NetConnection dc01 -Port $_ -WarningAction SilentlyContinue
  [pscustomobject]@{
    Port             = $_
    TcpTestSucceeded = $r.TcpTestSucceeded
    RemoteAddress    = $r.RemoteAddress
  }
} | Format-Table -AutoSize
```

<a id="ch09-screen-verify-09-04" name="ch09-screen-verify-09-04"></a>

![画面9-5 メンバーサーバーから DC への主要10ポートの TCP 到達性確認](../images/captures/VERIFY-09-04.png)

**画面9-5**　メンバーサーバーから DC への主要10ポートの TCP 到達性確認

[画面9-5](#ch09-screen-verify-09-04)のとおり、53番から 9389番までの全 10ポートで `TcpTestSucceeded` が `True` を返し、名前解決された `RemoteAddress`（DC の IP アドレス）まで TCP 3 ウェイハンドシェイクが成立しています。

| 項目 | 値 | 読み方 |
| --- | --- | --- |
| `Port` | `53`〜`9389`（10ポート） | AD DS の名前解決、認証、LDAP／GC、RPC EPM、SMB、ADWS の主要ポート |
| `TcpTestSucceeded` | すべて `True` | メンバーサーバーから DC までの経路とホストファイアウォールで全 10ポートの TCP 接続が許可されている |
| `RemoteAddress` | DC の IP アドレス | DNS で解決された接続先 IP。NAT 変換が入っていない実 IP であることを確認する |

`Test-NetConnection` が確かめるのは TCP 3 ウェイハンドシェイクの成否であり、UDP ポート（DNS 53／UDP、CLDAP 389／UDP、NTP 123／UDP）や RPC 動的ポートの通過までは検証しません。UDP や MTU の確認は [4.4節](#ch09-diagnosis)のコマンドを組み合わせて行います。

<a id="ch09-observe-port-block-matrix" name="ch09-observe-port-block-matrix"></a>

#### 4.2.1 ポート別の一時送信遮断による部分障害を確認する

> [!WARNING]
> メンバーサーバー（`srv01`）上で DC 向けの送信ポート（TCP 88／3268／636／445／464）を1つずつ一時遮断します。ローカル管理者権限の PowerShell を使い、検証環境だけで実行してください。コードの `finally` ブロックが `Remove-NetFirewallRule` で規則を削除します。出力の `rules found = 0` と全 6ポートの復旧を確かめてください。

全ポートが開通している状態から、特定の 1ポートだけを遮断したときにどの機能が止まり、どの機能が動き続けるか（[2.1節](#ch09-overview-matrix)・[2.2節](#ch09-basics-port-sequence)）を実機で対比します。メンバーサーバー上で `dc01`（および全 DC の IP アドレス）に対する送信遮断規則を順に切り替え、Kerberos チケット取得（88）、LDAP 検索（389）、GC（3268）、LDAPS バインド（636）、SYSVOL の GPT 読み取り（445）、LDAP の GPC 読み取り（389）の成否を並べて確かめます。各段階で6ポートの TCP 到達性と6つの機能の成否を `OK`／`FAIL <メッセージ>` の形で出力する確認コマンドの例は次のとおりです。

```powershell
# メンバーサーバー（srv01）のローカル管理者 PowerShell で実行
Add-Type -AssemblyName System.DirectoryServices.Protocols
$dc       = 'dc01.ad.example.com'
$dc01Ip   = (Resolve-DnsName $dc -Type A -DnsOnly | Where-Object Type -eq 'A').IPAddress
# ドメイン名の A レコードには、各 DC が自分のアドレスを登録している
$allDcIps = (Resolve-DnsName 'ad.example.com' -Type A -DnsOnly | Where-Object Type -eq 'A').IPAddress
$domainDn = ([ADSI]"LDAP://$dc/RootDSE").defaultNamingContext.Value
$ruleName = 'Temp-PortMatrix'

# 1つの機能を試し、成功なら OK と補足、失敗なら FAIL と例外のメッセージを出す
function Write-AdCheck([string]$Proto, [string]$Name, [scriptblock]$Test) {
    try   { '    {0,-11}{1,-24}: OK    ({2})' -f $Proto, $Name, (& $Test) }
    catch { '    {0,-11}{1,-24}: FAIL {2}' -f $Proto, $Name, $_.Exception.Message.Trim() }
}

function Test-AdPortMatrix([string]$Label) {
    $tcp = (88, 389, 3268, 636, 445, 464 | ForEach-Object {
        $ok = (Test-NetConnection $dc -Port $_ -WarningAction SilentlyContinue).TcpTestSucceeded
        "$_=$ok"
    }) -join '  '
    "[$Label] TCP reachable: $tcp"
    Write-AdCheck 'Kerberos' 'klist get ldap/dc01' {
        $out = klist get "ldap/$dc" 2>&1 | Out-String
        if ($out -match 'Error calling API.*') { throw $Matches[0] }
        $blk = ($out -split '#\d+>') | Where-Object { $_ -match "Server:\s*ldap/$([regex]::Escape($dc))" } | Select-Object -First 1
        if ($blk -match 'Kdc Called:\s*(\S+)') { "KDC = $($Matches[1])" } else { 'ticket acquired' }
    }
    Write-AdCheck 'LDAP :389' 'Negotiate search' {
        [void]([adsisearcher]::new([ADSI]"LDAP://$dc/$domainDn", '(objectClass=domainDNS)')).FindOne(); 'Negotiate bind'
    }
    Write-AdCheck 'GC :3268' 'Global Catalog' {
        [void]([adsisearcher]::new([ADSI]"GC://$dc", '(objectClass=domainDNS)')).FindOne(); 'GC search'
    }
    Write-AdCheck 'LDAPS:636' 'TLS bind' {
        $c = [System.DirectoryServices.Protocols.LdapConnection]::new(
            [System.DirectoryServices.Protocols.LdapDirectoryIdentifier]::new($dc, 636))
        $c.SessionOptions.SecureSocketLayer = $true
        $c.AuthType = [System.DirectoryServices.Protocols.AuthType]::Negotiate
        try { $c.Bind() } finally { $c.Dispose() }
        'bound over TLS'
    }
    Write-AdCheck 'SMB :445' 'dir \\dc01\SYSVOL (GPT)' {
        $items = @(Get-ChildItem "\\$dc\SYSVOL" -ErrorAction Stop); "SYSVOL: $($items.Count) item"
    }
    Write-AdCheck 'LDAP :389' 'read GPC (GPO)' {
        $s = [adsisearcher]::new([ADSI]"LDAP://$dc/CN=Policies,CN=System,$domainDn", '(objectClass=groupPolicyContainer)')
        $s.PageSize = 500
        "$($s.FindAll().Count) GPC objects read over LDAP"
    }
}

try {
    Test-AdPortMatrix 'baseline (no rule)'

    # 1. dc01 への TCP 88 のみ遮断（別 KDC へフェイルオーバーするか確認）
    New-NetFirewallRule -DisplayName $ruleName -Direction Outbound -Action Block -Protocol TCP -RemotePort 88 -RemoteAddress $dc01Ip | Out-Null
    Test-AdPortMatrix 'block TCP 88 to dc01'
    Remove-NetFirewallRule -DisplayName $ruleName

    # 2. 全 DC への TCP 88 を遮断（Kerberos 全体と依存プロトコルへの波及を確認）
    New-NetFirewallRule -DisplayName $ruleName -Direction Outbound -Action Block -Protocol TCP -RemotePort 88 -RemoteAddress $allDcIps | Out-Null
    Test-AdPortMatrix 'block TCP 88 to ALL DCs'
    Remove-NetFirewallRule -DisplayName $ruleName

    # 3. dc01 への TCP 3268・636・445・464 を 1 ポートずつ遮断して機能差を確認
    foreach ($p in 3268, 636, 445, 464) {
        New-NetFirewallRule -DisplayName $ruleName -Direction Outbound -Action Block -Protocol TCP -RemotePort $p -RemoteAddress $dc01Ip | Out-Null
        Test-AdPortMatrix "block TCP $p to dc01"
        Remove-NetFirewallRule -DisplayName $ruleName
    }
} finally {
    Remove-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
    $left = @(Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue).Count
    "rules found = $left"
}
Test-AdPortMatrix 'after removal'
```

<a id="ch09-screen-verify-09-07" name="ch09-screen-verify-09-07"></a>

![画面9-6 メンバーサーバーから DC 向けの各ポートを1つずつ一時遮断したときの機能別成否と復旧](../images/captures/VERIFY-09-07.png)

**画面9-6**　メンバーサーバーから DC 向けの各ポートを1つずつ一時遮断したときの機能別成否と復旧

[画面9-6](#ch09-screen-verify-09-07)では、ベースライン（全 6ポート `True`・全機能 `OK`）から各ポートの単独遮断、さらに規則削除後の完全復旧（`rules found = 0`、全 6ポート `True`・全機能 `OK`）までの動作差が 1 画面に並んでいます。

| 遮断したポートと対象 | 失敗した機能とエラー | 正常なまま残る機能 | 障害切り分けでの読み方 |
| --- | --- | --- | --- |
| TCP `88`（`dc01` のみ） | なし（`88=False` でも、`klist get` は遮断していない別の DC を KDC にしているため `OK`） | 全機能 `OK`（KDC は遮断していない別の DC） | クライアントが別の DC を KDC として使っていれば、1台の DC への 88 遮断は機能の失敗として表に出ない |
| TCP `88`（全 DC） | `klist get` が `LsaCallAuthenticationPackage (GetTicket substatus): 0x51f` で失敗。連動して GC `:3268` は `A local error has occurred.`、LDAPS `:636` は `A local error occurred.` で失敗 | LDAP `:389` の Negotiate 検索、SMB `:445` の SYSVOL 読み取り、LDAP の GPC 読み取りは `OK` | Kerberos の全遮断はチケット取得だけでなく、Negotiate 認証で新たにチケットを取得する上位通信（GC・LDAPS）へ連鎖する。キャッシュ済みのチケットで認証できる通信は、遮断の直後には動き続けることがある |
| TCP `3268`（`dc01`） | GC 検索が `The server is not operational.` で失敗 | LDAP `:389`・LDAPS `:636`・SYSVOL `:445` は `OK` | 通常の LDAP は通るのにフォレスト横断検索や GC 照会だけが止まる |
| TCP `636`（`dc01`） | LDAPS TLS バインドが `The LDAP server is unavailable.` で失敗 | 平文／Negotiate の LDAP `:389`・GC `:3268` は `OK` | 暗号化 LDAP だけを要求するアプリや管理ツールが選択的に失敗する |
| TCP `445`（`dc01`） | `dir \\dc01\SYSVOL` の GPT 読み取りが `Cannot find path ... because it does not exist.` で失敗 | LDAP `:389` による GPC 読み取り（`19 GPC objects read over LDAP`）は `OK` | AD 上の GPO オブジェクト（GPC）は読めるのに SYSVOL 上のテンプレート（GPT）へ届かない典型的な GPO 適用障害になる |
| TCP `464`（`dc01`） | `464=False`（パスワード変更／リセット専用ポートのみ到達不能） | Kerberos チケット取得（`88`）・LDAP（`389`）・GC（`3268`）・LDAPS（`636`）・SMB（`445`）はすべて `OK` | 通常サインインやリソースアクセスは正常なのに、Kerberos パスワード変更（kpasswd）だけが失敗する症状として切り分けられる |

<a id="ch09-observe-adws-block" name="ch09-observe-adws-block"></a>

### 4.3 ADWS（TCP 9389）を一時遮断し LDAP との動作差を確認する

[2.1.4節](#ch09-overview-failures)と[2.2節](#ch09-basics-port-sequence)で述べた「特定のポートだけが遮断されたときの部分障害」を実機で再現します。メンバーサーバー上で次のコマンドを実行し、送信 TCP 9389 のみを遮断する一時規則 `Temp-Block-ADWS-Out` の作成から削除後の復旧までを確かめてください。

```powershell
# 1. メンバー サーバー上で送信 TCP 9389（ADWS）のみを一時遮断する
New-NetFirewallRule -Name 'Temp-Block-ADWS-Out' `
  -DisplayName 'Temp Block ADWS 9389' `
  -Direction Outbound -Protocol TCP -RemotePort 9389 -Action Block |
  Select-Object Name, Direction, Action, Enabled

# 2. ADWS を使う Get-ADDomain の失敗と、LDAP（TCP 389）の成功を並べて確認する
try { Get-ADDomain -Server dc01 -ErrorAction Stop } catch { $_.Exception.Message }
Test-NetConnection dc01 -Port 389 -WarningAction SilentlyContinue |
  Select-Object ComputerName, RemotePort, TcpTestSucceeded

# 3. 後片付け：一時遮断規則を削除し、ADWS 接続の復旧を確認する
Remove-NetFirewallRule -Name 'Temp-Block-ADWS-Out'
(Get-ADDomain -Server dc01).DNSRoot
```

<a id="ch09-screen-verify-09-06" name="ch09-screen-verify-09-06"></a>

![画面9-7 TCP 9389 の一時遮断による Get-ADDomain 失敗と LDAP 389 到達性・削除後の復旧](../images/captures/VERIFY-09-06.png)

**画面9-7**　TCP 9389 の一時遮断による Get-ADDomain 失敗と LDAP 389 到達性・削除後の復旧

[画面9-7](#ch09-screen-verify-09-06)では、一時遮断規則の作成、ADWS 接続不能エラー、`Port 389` の `True` 維持、規則削除後の `DNSRoot` 取得成功という 4段階の変化を連続して確認できます。

| 段階・項目 | 値 | 読み方 |
| --- | --- | --- |
| 一時遮断規則の作成 | `Temp-Block-ADWS-Out` / `Outbound` / `Block` / `True` | メンバーサーバーからの TCP 9389 送信のみが遮断された状態 |
| 遮断中の `Get-ADDomain` | `Unable to contact the server... Active Directory Web Services running.` | ADWS（TCP 9389）へ到達できず、PowerShell AD モジュールが失敗する |
| 遮断中の `Test-NetConnection dc01 -Port 389` | `RemotePort = 389` / `TcpTestSucceeded = True` | 同じ DC に対して LDAP 経路は正常に開通したままである |
| 規則削除後の `(Get-ADDomain -Server dc01).DNSRoot` | ドメインの DNS ルート名（本文の例では `ad.example.com`） | 規則の削除直後に ADWS 接続が復旧し、ドメイン情報を正常に取得できる |

遮断していないときと遮断したときを比べると、TCP 9389 だけを遮断しても LDAP（TCP 389）の接続性は維持され、ADWS 経由の管理操作（PowerShell AD モジュールや ADAC）だけが失敗します。LDAP に到達できても ADWS の経路が正常とは限らないので、障害の切り分けでは、失敗したツールが使うポートを直接確認します。

<a id="ch09-diagnosis" name="ch09-diagnosis"></a>

### 4.4 読み取りコマンドでネットワーク障害の層を切り分ける

運用環境で「特定の拠点やセグメントからだけ認証・複製・管理操作が失敗する」事象が起きたときは、設定を変更する前に、次の順に読み取りコマンドで状態を確かめてください（[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)）。

```powershell
# 1. DNS SRV 解決と CLDAP（UDP 389）を含む DC Locator の応答を確認する
nltest /dsgetdc:ad.example.com /force

# 2. 経路上の MTU を確認する（DF ビット付き ping：1472 バイトはデータ部の長さで、IP ヘッダー（20 バイト）と ICMP ヘッダー（8 バイト）を足して MTU 1500 相当）
ping dc01 -f -l 1472

# 3. DC 側で現在の LDAP ポリシー（MaxConnIdleTime・InitRecvTimeout）を確認する
ntdsutil "ldap policies" connections "connect to server dc01" quit "Show Values" quit quit

# 4. Windows の TCP KeepAlive 設定（未定義なら既定 7,200,000 ms）を確認する
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters' -Name KeepAliveTime -ErrorAction SilentlyContinue

# 5. Netlogon の静的 RPC ポート重複エラー（Event 5809）が記録されていないか確認する
Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'NETLOGON'; Id = 5809 } -MaxEvents 10 -ErrorAction SilentlyContinue
```

各コマンドの出力から、障害が起きている層を次のように絞り込んでください。

- `nltest /dsgetdc` が失敗する場合は、DNS（TCP／UDP 53）の名前解決、または CLDAP（UDP 389）の到達性に問題があります。返却された `Client Site Name` が想定外のサイトになっている場合は、NAT による送信元 IP 変換かサブネット定義漏れを疑います。
- `ping dc01 -f -l 1472` で断片化が必要（Packet needs to be fragmented）の応答が返らずタイムアウトし、`ping dc01` は通る場合は、経路上で ICMP Type 3 Code 4 が遮断されている可能性があります（Echo Request の遮断でも同じ結果になります）。データ部の長さを `1400`、`1360` へと下げながら応答が返る最大サイズを測り、経路 MTU と ICMP 規則を見直します。
- `ntdsutil` が表示するのは `Default Query Policy` の値だけです。DC の `NTDS Settings` の `queryPolicyObject` に別のクエリポリシーが割り当てられている場合は、そのオブジェクトの `lDAPAdminLimits` を確認します[[10]](#ch09-ref-10)。
- `ntdsutil` の `MaxConnIdleTime`（既定 900秒）と、ファイアウォールの TCP セッションアイドルタイムアウト、および `KeepAliveTime`（既定 2時間）を照合し、ファイアウォール側が先にサイレント破棄する時間関係になっていないかを確認します。
- 静的 RPC ポートを導入した直後に認証や複製が不安定になった場合は、System ログの Netlogon **Event 5809** を確かめます。5809 が記録されていれば、NTDS の `TCP/IP Port` と Netlogon の `DCTcpipPort` が同じ番号になっていないかを点検します。重複がなければ、Netlogon の再起動時に記録された 5809 は無視して構いません（[2.3節](#ch09-basics-rpc-ports)）[[3]](#ch09-ref-3)。

<a id="ch09-summary" name="ch09-summary"></a>

## まとめ

Active Directory のネットワークとファイアウォール設計は、通信ペアごとの開始方向とポート制御、RPC 動的ポートの扱い、境界配置とプロトコル整合性を組み合わせることで成り立ちます。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 複数プロトコルと処理順序をどう整合させるか | 名前解決（DNS 53）、時刻（NTP 123）、認証（Kerberos 88／464）、検索（LDAP／GC）、共有（SMB 445）、RPC（135＋動的）、管理（ADWS 9389）、ICMP の役割と開始方向を通信ペアごとに定義し、処理フェーズ順に漏れなく通します | [2.1 プロトコルと通信ペアごとの必須ポートと方向](#ch09-overview-matrix)、[2.2 処理フェーズごとに使われるポートの順序](#ch09-basics-port-sequence) |
| RPC の動的ポート範囲（49152–65535）を境界でどう制御するか | TCP 135 の EPM 許可を残したまま、NTDS（`TCP/IP Port`）、Netlogon（`DCTcpipPort`）、DFSR（`StaticRPC`）の 3サービスへ重複しない静的ポートを割り当てます | [2.3 RPC エンドポイントマッパーと動的ポート制御・静的固定](#ch09-basics-rpc-ports) |
| 非信頼セグメントへの配置と NAT・ロードバランサーをどう扱うか | 書き込み可能 DC を DMZ や NAT 内に置かず、RODC・AD LDS・Entra Application Proxy を使い分けます。DC 前面にロードバランサーを置くと Kerberos SPN の一意性、CBT、LDAP リフェラル、状態を持つ検索が成立しない場合があります | [2.4 ファイアウォール境界と DC・代替サービスの配置パターン](#ch09-basics-placement)、[2.5 DC 前面のロードバランサーで認証や通信が失敗する理由](#ch09-basics-load-balancer) |
| ポートを開けた後の大規模応答やアイドル切断をどう防ぐか | Kerberos 用に TCP 88 を許可し、PMTUD 用の ICMPv4 Type 3 Code 4（ICMPv6 Type 2）を通します。ファイアウォールのアイドル切断時間は LDAP の `MaxConnIdleTime` より長くし、切断時の TCP RST 送出や `KeepAliveTime` で整合させます | [3.1 UDP と TCP の使い分け・MTU と断片化の制御](#ch09-details-udp-tcp-mtu)、[3.2 ステートフルファイアウォールのアイドル切断と KeepAlive](#ch09-details-idle-keepalive) |
| ホストファイアウォールと IPsec をどう組み合わせるか | DC の Windows Defender ファイアウォールは無効化せず、昇格時の既定規則を基準にリモート IP スコープや IPsec 接続セキュリティ規則（ブートストラップ例外付き）を重ねます | [3.3 Windows Defender ファイアウォール既定規則と IPsec 連携](#ch09-details-host-fw-ipsec) |
| ネットワーク障害と AD サービス障害をどう切り分けるか | DC の待ち受けポート、動的範囲、静的 RPC 設定、クライアントからの TCP 到達性、ホストファイアウォール規則を順に確かめ、LDAP と ADWS などの経路差を照合します | [2.6 状態の確認に使う値とコマンド](#ch09-observations)、[4.2 メンバーサーバーから DC への必須ポート到達性を確認する](#ch09-observe-port-reachability)〜[4.4 読み取りコマンドでネットワーク障害の層を切り分ける](#ch09-diagnosis) |

<a id="ch09-related" name="ch09-related"></a>

関係する章は次のとおりです。

- DNS による DC 探索と CLDAP（UDP 389）：[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)
- 時刻同期と Kerberos の時刻許容差：[第7章](07-windows-time.md#ch07-overview)
- RPC エンドポイントマッパーとポート要件：[第8章 2.7節](08-rpc.md#ch08-firewall-ports)
- 書き込み可能 DC 間の複製とサイト間トポロジー：[第10章](10-replication-overview.md#ch10-overview)、[第12章](12-replication-topology.md#ch12-overview)
- 旧 [File Replication Service](../GLOSSARY.md#term-frs)（FRS）の後継である DFSR による SYSVOL ファイル複製と静的 RPC ポート設定：[第13章](13-sysvol-dfsr.md#ch13-overview)
- DMZ や拠点へ配置する RODC の片方向複製とパスワード複製ポリシー：[第16章](16-read-only-domain-controllers.md#ch16-overview)
- LDAPS、SASL 暗号化、CBT とロードバランサー終端時の制約：[第18章 2.7節](18-ldap-security.md#ch18-tls-endpoints)
- TCP 9389 を使う ADWS と PowerShell AD モジュールの通信構造：[第19章](19-management-interfaces-adws.md#ch19-overview)
- DMZ 向けディレクトリ用途で AD DS の代替となる AD LDS：[第21章](21-ad-lds.md#ch21-overview)
- ドメイン参加と MS-NRPC セキュアチャネル維持の通信：[第25章](25-domain-join-secure-channel.md#ch25-overview)
- フォレスト間・ドメイン間信頼で必要となる DNS・Kerberos・RPC 経路：[第29章](29-trusts.md#ch29-overview)
- Windows ファイアウォール規則と組み合わせる IPsec 保護設計：[第52章](52-ipsec-policy.md#ch52-overview)
- ネットワーク・DNS・時刻・認証を下の層から切り分ける手順：[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)

[第10章](10-replication-overview.md#ch10-overview)では、この通信を使って複数の DC がディレクトリデータベースを同期するマルチマスター複製の保証範囲、[名前付けコンテキスト](../GLOSSARY.md#term-nc)ごとのデータ転送、競合解決の全体像を説明します。

<a id="ch09-references" name="ch09-references"></a>

## 参考資料

- [1] <a id="ch09-ref-1" name="ch09-ref-1"></a>How to configure a firewall for Active Directory domains and trusts。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/config-firewall-for-ad-domains-and-trusts
- [2] <a id="ch09-ref-2" name="ch09-ref-2"></a>Service overview and network port requirements for Windows。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [3] <a id="ch09-ref-3" name="ch09-ref-3"></a>Restrict Active Directory RPC traffic to a specific port。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/restrict-ad-rpc-traffic-to-specific-port
- [4] <a id="ch09-ref-4" name="ch09-ref-4"></a>The default dynamic port range for TCP/IP has changed in Windows Vista and in Windows Server 2008。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/default-dynamic-port-range-tcpip-chang
- [5] <a id="ch09-ref-5" name="ch09-ref-5"></a>Support for Active Directory over NAT。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/support-for-active-directory-over-nat
- [6] <a id="ch09-ref-6" name="ch09-ref-6"></a>How to force Kerberos to use TCP instead of UDP in Windows。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/force-kerberos-use-tcp-instead-udp
- [7] <a id="ch09-ref-7" name="ch09-ref-7"></a>[MS-ADTS] 6.3.3 Lightweight Directory Access Protocol (LDAP) Ping。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/895a7744-aff3-4f64-bcfa-f8c05915d2e9
- [8] <a id="ch09-ref-8" name="ch09-ref-8"></a>[MS-ADTS] 6.3.3.2 Domain Controller Response to an LDAP Ping。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/3d71aefb-787e-4d14-9a8a-a70def9e1f6c
- [9] <a id="ch09-ref-9" name="ch09-ref-9"></a>LDAP Signing Overview for Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing
- [10] <a id="ch09-ref-10" name="ch09-ref-10"></a>View and set Lightweight Directory Access Protocol (LDAP) policy with Ntdsutil。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/view-set-ldap-policy-using-ntdsutil
- [11] <a id="ch09-ref-11" name="ch09-ref-11"></a>SMB over QUIC。https://learn.microsoft.com/en-us/windows-server/storage/file-server/smb-over-quic
- [12] <a id="ch09-ref-12" name="ch09-ref-12"></a>[MS-NRPC] Netlogon Remote Protocol。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-nrpc/ff8f970f-3e37-40f7-bd4b-af7336e4792f
- [13] <a id="ch09-ref-13" name="ch09-ref-13"></a>KB5021130: How to manage the Netlogon protocol changes related to CVE-2022-38023。https://support.microsoft.com/topic/kb5021130-how-to-manage-the-netlogon-protocol-changes-related-to-cve-2022-38023-46ea3067-3989-4d40-963c-680fd9e8ee25
- [14] <a id="ch09-ref-14" name="ch09-ref-14"></a>SO_KEEPALIVE socket option。https://learn.microsoft.com/en-us/windows/win32/winsock/so-keepalive
- [15] <a id="ch09-ref-15" name="ch09-ref-15"></a>LDAP channel binding overview for Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-channel-binding
- [16] <a id="ch09-ref-16" name="ch09-ref-16"></a>What's new in Windows Server 2025。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025

[前の章：第8章](08-rpc.md)｜[目次](../README.md#章一覧)｜[次の章：第10章](10-replication-overview.md)
