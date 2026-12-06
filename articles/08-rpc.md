# RPC の仕組み

[前の章：第7章](07-windows-time.md)｜[目次](../README.md#章一覧)｜[次の章：第9章](09-network-firewall-architecture.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 です。Windows Server 2016、2019、2022 にも共通する Microsoft リモートプロシージャコール（RPC）の動作を扱います。

<a id="ch08-key-points" name="ch08-key-points"></a>

**この章のキーポイント**

- Windows は Distributed Computing Environment（DCE）1.1 [RPC](../GLOSSARY.md#term-rpc) を拡張した Microsoft RPC（MS-RPCE）を使い、Active Directory の複製や管理サービスが別プロセスの手続きを共通の基盤で呼び出します。動的ポートの解決は[エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)（EPM）が処理します。
- RPC は別のプロセスの手続きを呼び出す仕組みです。インターフェイスが使える手続きを定め、スタブが引数と結果を通信でやり取りできる形に変換します。
- 動的な TCP エンドポイントを使う場合、クライアントは TCP 135 の EPM に問い合わせ、応答で知ったポートへ改めて接続します。135 に届くだけでは呼び出しは成立しません。
- [Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）の複製と [Domain Name System](../GLOSSARY.md#term-dns)（DNS）などのサービスの管理は、それぞれ別の RPC インターフェイスを使います。接続できても、認証や操作の権限の確認で呼び出しを拒否されることがあります。

**目次**

- [1. 概要：RPC とは何か、共通の RPC 基盤と EPM 仲介のメリット](#ch08-overview)
  - [1.1 RPC とは何か](#ch08-overview-cc9de38)
  - [1.2 共通の RPC 基盤と EPM による動的ポート仲介のメリット](#ch08-overview-3b655ef)
  - [1.3 全体像](#ch08-overview-6cc50ea)
- [2. 基本：RPC を成り立たせる仕組みと AD DS での利用](#ch08-basics)
  - [2.1 RPC の役割と構成要素](#ch08-rpc-components)
  - [2.2 バインディングとエンドポイントマッパー](#ch08-endpoint-binding)
  - [2.3 1回の呼び出しの流れ](#ch08-call-flow)
  - [2.4 呼び出しを運ぶトランスポート](#ch08-transports)
  - [2.5 認証と通信の保護](#ch08-rpc-protection)
  - [2.6 AD DS が使う RPC インターフェイス](#ch08-ad-interfaces)
  - [2.7 ポートとファイアウォール](#ch08-firewall-ports)
  - [2.8 状態の確認に使う値とコマンド](#ch08-observations)
- [3. 詳細：RPC を支える内部仕様、状態管理とパラメータ](#ch08-details)
  - [3.1 呼び出しをまたぐ状態と context handle](#ch08-call-flow-c312a8b)
  - [3.2 セキュリティコンテキストの多重化](#ch08-rpc-protection-d8d81e5)
  - [3.3 バージョンによる違いと歴史的背景](#ch08-version-history)
  - [3.4 設定値・既定値・上限の一覧](#ch08-settings-limits)
- [4. 実機で確かめる：RPC の通信・保護と障害切り分け](#ch08-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch08-ho-tools)
  - [4.2 管理ツールでの複製操作と RPC の待ち受け・確立ポートを確認する](#ch08-ho-entry)
  - [4.3 EPM への問い合わせと動的ポートへの接続を確認する](#ch08-observe-endpoint-binding)
  - [4.4 名前付きパイプ（TCP 445）の通信を確認する](#ch08-observe-transports)
  - [4.5 RPC の認証レベルとパケットの保護を確認する](#ch08-observe-rpc-protection)
  - [4.6 TCP 135 と動的ポートの遮断による失敗箇所の違いを確認する](#ch08-observe-firewall-ports)
  - [4.7 RPC 呼び出しが失敗する段階を確認する](#ch08-diagnosis)
- [まとめ](#ch08-summary)
- [参考資料](#ch08-references)

<a id="ch08-overview" name="ch08-overview"></a>

## 1. 概要：RPC とは何か、共通の RPC 基盤と EPM 仲介のメリット

<a id="ch08-overview-cc9de38" name="ch08-overview-cc9de38"></a>

### 1.1 RPC とは何か

RPC は、別のプロセスにある手続きをネットワーク越しに呼び出すための共通の基盤で、Active Directory Domain Services（AD DS）の複製や多くの管理ツールが使います。[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）を DNS で見つけ（[第6章](06-dns.md#ch06-overview)）、認証に必要な時刻がそろうと（[第7章](07-windows-time.md#ch07-overview)）、この基盤を使ってサービス同士が通信できます。RPC は DCE 1.1 RPC の標準仕様に基づき、Windows と Active Directory 向けの拡張（MS-RPCE）を加えた仕組みです[[2]](#ch08-ref-2)[[3]](#ch08-ref-3)。

RPC には次の4つの特徴があります[[2]](#ch08-ref-2)[[3]](#ch08-ref-3)[[6]](#ch08-ref-6)。

| 特徴 | 内容 |
| --- | --- |
| インターフェイス定義とスタブ | Interface Definition Language（IDL）で手続きと引数を定義し、クライアントとサーバーのスタブが Network Data Representation（NDR）への変換を行う |
| EPM による動的ポート解決 | 動的な TCP ポートを使うサービスは起動時に EPM（TCP 135）へ登録し、クライアントは EPM でポートを調べてからサービス本体へ接続する |
| 複数トランスポートの共通化 | TCP/IP（動的ポート49152–65535）、Server Message Block（SMB）上の名前付きパイプ（TCP 445）、同一端末向けのローカル RPC（`ncalrpc`）などを共通のモデルで扱う |
| SSPI による認証と保護レベル | Security Support Provider Interface（SSPI）経由で [Kerberos](../GLOSSARY.md#term-kerberos) や Negotiate を使い、署名（`PKT_INTEGRITY`）や暗号化（`PKT_PRIVACY`）をインターフェイスごとに指定する |

複数のサービスが共通の基盤として RPC を使う構造を[図8-1](#figure-08-rpc-03)に示します。

<a id="figure-08-rpc-03" name="figure-08-rpc-03"></a>

![図8-1 RPC は複数のサービスが使う共通の土台](../images/08-rpc-03.png)

**図8-1**　RPC は複数のサービスが使う共通の土台

[図8-1](#figure-08-rpc-03)のとおり、[AD DS の複製](../GLOSSARY.md#term-ad-replication)は Directory Replication Service Remote Protocol（MS-DRSR）、[Netlogon](../GLOSSARY.md#term-netlogon) は Netlogon Remote Protocol（MS-NRPC）を使います。このように各サービスは固有の RPC インターフェイス仕様を定義し、共通の RPC 基盤の上で動きます。呼び出しを運ぶトランスポート層では、TCP/IP を使う場合に EPM が 135番ポートで待ち受け、サービス本体は別のポートで待ち受けます。

RPC で保証される範囲と、RPC の層だけでは決まらない範囲は次のとおりです[[2]](#ch08-ref-2)[[6]](#ch08-ref-6)[[9]](#ch08-ref-9)。

| 保証すること | 保証しないこと |
| --- | --- |
| インターフェイス UUID とバージョン、NDR 形式に従って別プロセス間の引数と結果を正確に受け渡すこと | TCP 135（EPM）に到達できただけで、サービス本体の動的ポートへの接続まで成功すること |
| 指定された認証レベル（`PKT_INTEGRITY`・`PKT_PRIVACY`）に従ってパケットの改ざん検知や暗号化を行うこと | RPC を使うすべての呼び出しが既定で暗号化されること（保護レベルはサービス・呼び出し側で決まる） |
| 呼び出しの成立可否や通信・認証エラーを RPC ステータスとして返すこと | 通信・認証が成功しただけで、対象サービスの操作権限（[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）や拡張権限）まで許可されること |

RPC の仕組みは、次の作業で必要になります。

- 運用：TCP 135 に接続できるのに AD 複製や管理ツールが失敗する原因（動的ポート遮断・権限不足・エラー 1722／1753／5／8453）を切り分けるとき
- セキュリティ：MS-DRSR の `PKT_PRIVACY` 必須要件や、Windows Server 2025 で変更された旧 [Security Account Manager](../GLOSSARY.md#term-sam)（SAM）RPC・[Local Security Authority](../GLOSSARY.md#term-lsa)（LSA）転送の既定の動作を確認するとき
- 移行と設計：ファイアウォール越えの DC 間通信で動的ポート範囲（49152–65535）を許可するか、AD DS と Netlogon のポートを固定するかを設計するとき

<a id="ch08-overview-3b655ef" name="ch08-overview-3b655ef"></a>

### 1.2 共通の RPC 基盤と EPM による動的ポート仲介のメリット

共通の RPC 基盤（MS-RPCE）と EPM による動的ポート仲介は、Windows と Active Directory の多数のサービスに対して次の要件を満たします[[2]](#ch08-ref-2)[[3]](#ch08-ref-3)[[4]](#ch08-ref-4)。

- AD DS 複製、Netlogon、LSA、SAM、DNS 管理など多数のサービスが、ソケット通信やデータ直列化を個別に実装せずに遠隔呼び出しを扱えること
- 1台のサーバーに多数のサービスが同居しても、固定ポートの枯渇や衝突を避けながらクライアントが待ち受け先を発見できること
- 64ビット環境での性能（NDR64）、SMB 名前付きパイプやローカル RPC を含む多様なトランスポート、および強化された認証・暗号化・エラー診断に対応できること

サービスごとに独自の固定ポートと独自プロトコルを割り当てる方式では、ポート管理と通信・認証の実装コストがサービス数に応じて膨らみます。また、標準の DCE 1.1 RPC だけでは64ビット向けの NDR64転送構文、SMB 名前付きパイプやローカル RPC、EPM と遠隔管理のセキュリティ拡張、詳細なエラー診断（MS-EERR）が不足し、Windows の要件を満たせません[[3]](#ch08-ref-3)。

MS-RPCE は DCE 1.1 RPC への拡張としてこれらを備えています。動的に割り当てたポートを TCP 135 の EPM で仲介し、SSPI による統合認証と複数トランスポートを共通化しています[[2]](#ch08-ref-2)[[3]](#ch08-ref-3)[[4]](#ch08-ref-4)。ただし例外もあります。ファイアウォール設計のため AD DS（`TCP/IP Port`）や Netlogon（`DCTcpipPort`）のポートを固定する構成や、名前付きパイプ（TCP 445）を使う通信では、動的ポートの割り当て方が変わります[[5]](#ch08-ref-5)[[14]](#ch08-ref-14)。また、通常の [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）検索、DNS 照会、[NTP](../GLOSSARY.md#term-ntp) 時刻同期は RPC を使いません。

この方式では、次の5つの課題に対応する仕組みが必要になります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 異種プロセス間の手続き定義とデータ変換 | 異なるプロセス・アーキテクチャ間で型と引数を誤りなく受け渡す | IDL、インターフェイス UUID、スタブ、NDR マーシャリング、ランタイム（[2.1節](#ch08-rpc-components)） |
| 動的エンドポイントの発見と呼び出し手順 | 事前にポートを知らないクライアントが目的のサービスへ確実に接続する | バインディング、EPM（TCP 135）による2段階接続と1回の呼び出しの流れ（[2.2節](#ch08-endpoint-binding)、[2.3節](#ch08-call-flow)） |
| 用途に応じた通信路の選択 | 同一端末内・TCP/IP・SMB 名前付きパイプなどの経路を適切に使い分ける | ローカル RPC（`ncalrpc`）、TCP/IP、名前付きパイプ（`ncacn_np`）、HTTP（[2.4節](#ch08-transports)） |
| 通信保護とサービス認可の分離 | 認証方式・署名・暗号化を保証しつつ、業務操作の権限検査と区別する | SSPI（Kerberos／Negotiate）、認証レベル（`PKT_INTEGRITY`・`PKT_PRIVACY`）（[2.5節](#ch08-rpc-protection)） |
| AD 固有サービスの共存とポート設計 | 複製・Netlogon・LSA・SAM の境界と、ファイアウォール上の動的／固定ポートを整理する | MS-DRSR・MS-NRPC・MS-LSAT・MS-SAMR、動的ポート範囲（49152–65535）とポート固定（[2.6節](#ch08-ad-interfaces)、[2.7節](#ch08-firewall-ports)） |

<a id="ch08-overview-6cc50ea" name="ch08-overview-6cc50ea"></a>

### 1.3 全体像

動的な TCP エンドポイントを使う RPC 呼び出しでは、EPM への問い合わせとサービス本体への接続が[図8-2](#figure-08-rpc-01)の2段階で進みます。

<a id="figure-08-rpc-01" name="figure-08-rpc-01"></a>

![図8-2 RPC の探索と本体通信](../images/08-rpc-01.png)

**図8-2**　RPC の探索と本体通信

[図8-2](#figure-08-rpc-01)のとおり、サービス側は起動時に自分のエンドポイントを同じサーバー上のローカル EPM へ登録しておきます。クライアントはまず TCP 135 の EPM へ目的インターフェイスのエンドポイントを問い合わせ、サービスのポート番号を受け取ります（1、2）。続いて返されたポートへ改めて接続し、認証・保護レベルを確立したうえで手続きの呼び出しと結果の受け取りを行います（3、4）。EPM は接続先の案内だけを行い、アプリケーションのデータ自体は中継しません。

<a id="ch08-basics" name="ch08-basics"></a>

## 2. 基本：RPC を成り立たせる仕組みと AD DS での利用

<a id="ch08-rpc-components" name="ch08-rpc-components"></a>

### 2.1 RPC の役割と構成要素

RPC は、呼び出し側からはローカルの関数呼び出しと同じ形に見えますが、その裏側では、インターフェイス定義に従って、スタブが引数を変換し、ランタイムがネットワーク通信を処理します。

<a id="ch08-rpc-components-3fa229d" name="ch08-rpc-components-3fa229d"></a>

#### 2.1.1 遠隔の手続きを呼び出す仕組み

RPC は、別プロセスの手続きを呼び出し、その引数と結果を交換するための仕組みです。別プロセスは同じコンピューター上でも、別コンピューター上でも構いません。呼び出し側からは関数のように見えますが、内部では通信、認証、データ表現の変換、サーバー側の処理が行われます[[2]](#ch08-ref-2)。

RPC は AD DS 専用の複製プロトコルではありません。AD DS 複製、DNS 管理、時刻サービス管理、その他の Windows サービスが、RPC 上の異なるインターフェイスを利用します。TCP 135 はエンドポイントマッパー（[2.2.2節](#ch08-endpoint-binding-599400b)）が待ち受けるポートで、各サービスの本体は別のエンドポイントで待ち受けています。そのため、TCP 135 への接続が成功しても、どのサービスのメソッドを使えるかも、実際の待ち受けエンドポイントへ到達できるかも分かりません。RPC を使うサービスと、RPC が呼び出しを運ぶトランスポートの関係を[図8-1](#figure-08-rpc-03)に示します。

「ローカル関数のように見える」ことは、ローカル関数と同じ失敗・性能・セキュリティの条件を保証するものではありません。遠隔側で処理した後に応答が失われた場合、呼び出し側からは結果が不明になることがあります。ネットワーク断、サービス再起動、認証拒否、プロトコル不一致といった失敗は、呼び出し元のアプリケーション自身が想定して対処しなければなりません。

<a id="ch08-rpc-components-03b485d" name="ch08-rpc-components-03b485d"></a>

#### 2.1.2 インターフェイスと Interface Definition Language（IDL）

RPC サービスはインターフェイスの Universally Unique Identifier（UUID）とバージョン、メソッド、引数の型を定義します。IDL は、この境界をコンパイラーなどへ示す契約です。クライアントとサーバーが同じ手続き番号でも違う型やバージョンを想定していれば正しく交換できません[[2]](#ch08-ref-2)[[3]](#ch08-ref-3)。

アプリケーションが呼ぶのは手続きの本体ではなく、アプリケーションにコンパイル・リンクされたクライアントスタブ（stub）です。スタブは引数を取り出し、ワイヤー上の表現（NDR）へ変換し、ランタイム（runtime）へ渡します。サーバーではスタブが受信表現を解釈して、そのサーバープロセスの型とメモリーへ戻し、実際の手続きを呼び出します[[2]](#ch08-ref-2)。

UUID はインターフェイスを識別する番号で、サービスの人間向け表示名や TCP ポート番号ではありません。ポートが変わっても同じインターフェイスを提供できますし、同じポートで複数インターフェイスを提供することもあります。後の[画面8-1b](#ch08-screen-verify-08-01-b)でも、Directory Replication Service（DRS）の RPC インターフェイス（`drsuapi`、Wireshark などの表示では `DRSUAPI`）の1つの UUID が、4つの異なるエンドポイントに登録されています。RPC では、インターフェイスの識別とトランスポート上の到達先を別に扱います。

<a id="ch08-rpc-components-e827873" name="ch08-rpc-components-e827873"></a>

#### 2.1.3 スタブとマーシャリング

クライアントとサーバーは別のアドレス空間を持ちます。クライアントのポインター値をそのままサーバーへ渡しても、同じアドレスに同じデータがあるとは限りません。マーシャリング（marshalling）は値、文字列、配列、構造体、参照などを、相手が解釈できる形式へ直列化します。アンマーシャリング（unmarshalling）はそれを受信側の値へ戻します[[2]](#ch08-ref-2)。

NDR は RPC の標準化されたデータ表現です。転送構文には NDR20 と、64ビット環境での効率化のために追加された NDR64 があります[[3]](#ch08-ref-3)。クライアントとサーバーは Bind で互いに扱える転送構文を選ぶため、OS が64ビットでも通信が常に NDR64 になるとは限りません。[画面8-6a](#ch08-screen-verify-08-02-a)では、同じ2台の間でも、EPM への問い合わせは32bit NDR、DRSUAPI の呼び出しは64bit NDR と表示されています。

データ表現の変換には、サイズ、整列、型、配列の個数、文字列の長さなどの検証が関係します。ネットワークから来た長さを無条件に信用してメモリーへ書くと、確保した領域を超えて書き込む危険があります。RPC ランタイムと生成されたスタブは、受け取ったデータが IDL で定義した型に合うかをある程度検査しますが、値が業務上許される範囲か、呼び出し元にその操作を許すかまでは判断しません。そのため、アプリケーション固有の範囲検査や権限チェックは必要です。

クライアントのスタブ、ランタイム、サーバーのスタブを経由する呼び出しの順序を[図8-3](#figure-08-rpc-02)に示します。

<a id="figure-08-rpc-02" name="figure-08-rpc-02"></a>

![図8-3 スタブとランタイムを通る RPC 呼び出し](../images/08-rpc-02.png)

**図8-3**　スタブとランタイムを通る RPC 呼び出し

[図8-3](#figure-08-rpc-02)の流れでは、クライアントのアプリケーションが行った呼び出しはクライアントスタブで NDR 形式へ変換され、RPC ランタイムとサーバー側スタブを経てサーバーの手続きへ届きます（1〜5）。処理結果の応答は同じ層を逆順にたどってクライアントへ戻ります（6〜10）。引数と結果の変換を行うのがスタブ、通信の送受信を処理するのがランタイムであり、両側のスタブは共通の IDL で定められたインターフェイス定義に従います。

<a id="ch08-rpc-components-0a5696e" name="ch08-rpc-components-0a5696e"></a>

#### 2.1.4 ランタイムの役割

Windows の RPC ランタイムは、アプリケーションとネットワークスタックやローカルのカーネルとの間で、バインディングや呼び出しの送受信を処理します。認証機構やスタブも呼び出します。アプリケーションにリンクするインポートライブラリと、実行時に使うダイナミックリンクライブラリ（DLL、`rpcrt4.dll`）で提供されます[[1]](#ch08-ref-1)[[2]](#ch08-ref-2)。

RPC は、定義された引数と結果を交換する基盤を提供します。手続きの業務的な意味を扱うのは、ランタイムではなく各サービスで、AD DS の属性競合解決は AD DS の DRSR 処理、DNS 管理のゾーン設定は DNS サービスの処理です。

サーバー側のサービスは、起動時にインターフェイスを登録し、待ち受けに使うプロトコルシーケンスを選び、認証情報を設定し、必要に応じて EPM へエンドポイントを登録します[[2]](#ch08-ref-2)[[12]](#ch08-ref-12)。エンドポイントを指定せずにプロトコルシーケンスを使うと、ランタイムが動的エンドポイントを自動的に割り当てます[[12]](#ch08-ref-12)。待ち受けポートを開いただけでは、目的の業務インターフェイスが登録されたことにはなりません。

さらに詳しく：[3.3 バージョンによる違いと歴史的背景](#ch08-version-history)

Windows の RPC は、DCE 1.1 RPC の標準仕様に基づいています。これに、Microsoft 独自の拡張仕様である Remote Procedure Call Protocol Extensions（MS-RPCE）と、Active Directory 向けの専用インターフェイスを組み合わせています[[3]](#ch08-ref-3)。

| 観点 | 標準の DCE 1.1 RPC（Open Software Foundation：OSF DCE 1.1） | Microsoft RPC（MS-RPCE）と Active Directory 実装 |
| --- | --- | --- |
| データ表現（転送構文） | Network Data Representation（NDR）の32ビット形式（NDR20） | NDR20 に加え、64ビット環境向けの NDR64 を交渉できる[[3]](#ch08-ref-3) |
| トランスポート | TCP/IP や UDP など汎用トランスポート | TCP/IP（動的ポート49152–65535）に加え、Server Message Block（SMB）上の名前付きパイプ（`ncacn_np`）や同一端末向けのローカル RPC（`ncalrpc`）を使う[[1]](#ch08-ref-1)[[3]](#ch08-ref-3)[[5]](#ch08-ref-5) |
| 認証と保護 | 汎用的なセキュリティ層と認証レベル | Windows の Security Support Provider Interface（SSPI）を通じて Kerberos や Negotiate を利用し、1本の接続でのセキュリティコンテキスト多重化にも対応する[[3]](#ch08-ref-3)[[6]](#ch08-ref-6) |
| AD 固有のインターフェイスと要件 | 汎用 RPC 仕様のため規定なし | 複製（MS-DRSR）、Netlogon（MS-NRPC）、名前・[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）変換の Local Security Authority（LSA）Translation Methods Remote Protocol（MS-LSAT）、アカウント操作の Security Account Manager（SAM）Remote Protocol（MS-SAMR）などが独自インターフェイスを定義し、MS-DRSR では DC 間の通信に `PKT_PRIVACY` による暗号化を必須とする[[8]](#ch08-ref-8)[[9]](#ch08-ref-9)[[18]](#ch08-ref-18)[[19]](#ch08-ref-19) |

<a id="ch08-endpoint-binding" name="ch08-endpoint-binding"></a>

### 2.2 バインディングとエンドポイントマッパー

部品がそろっても、クライアントは呼び出す相手がネットワーク上のどこで待ち受けているかを知らなければなりません。その情報を表すのがバインディングで、待ち受けの場所が起動のたびに変わるサービスでは、クライアントはエンドポイントマッパーに問い合わせてそれを知ります。

<a id="ch08-endpoint-binding-cbba912" name="ch08-endpoint-binding-cbba912"></a>

#### 2.2.1 バインディングとエンドポイント

バインディング（binding）は、クライアントがどの相手へどのトランスポートで、どの RPC インターフェイスを呼ぶかを表す情報です。ネットワークアドレス、プロトコルシーケンス（protocol sequence）、エンドポイント、オブジェクト UUID などで構成され、このうちプロトコルシーケンスは TCP、名前付きパイプ、ローカル呼び出しなどの種類を示します[[3]](#ch08-ref-3)。

TCP 上のバインディング文字列を構成する3つの要素を[図8-4](#figure-08-rpc-04)に示します。

<a id="figure-08-rpc-04" name="figure-08-rpc-04"></a>

![図8-4 バインディングの文字列の読み方](../images/08-rpc-04.png)

**図8-4**　バインディングの文字列の読み方

[図8-4](#figure-08-rpc-04)に示した `ncacn_ip_tcp:dc01.ad.example.com[64174]` というバインディング文字列は、トランスポートの種類を示すプロトコルシーケンス、接続先ホストを示すネットワークアドレス、角括弧内のエンドポイントという3つの要素で構成されます。同じ形式の文字列は[画面8-1b](#ch08-screen-verify-08-01-b)の DRS エントリにも現れます。

エンドポイント（endpoint）はそのトランスポート上の具体的な接続先です。TCP ならポート、名前付きパイプならパイプ名などであり、すべてが TCP 番号ではありません。動的エンドポイントを使う場合、クライアントはそれを発見する必要があります。既知エンドポイントや別の発見方法を用いるインターフェイスなら、EPM 探索を省く場合もあります[[4]](#ch08-ref-4)。DC が既知のポートで提供するサービスは、EPM に登録されません[[11]](#ch08-ref-11)。

[画面8-1b](#ch08-screen-verify-08-01-b)で1つの DRS UUID に登録されていた4つのエンドポイントを[図8-5](#figure-08-rpc-05)に示します。

<a id="figure-08-rpc-05" name="figure-08-rpc-05"></a>

![図8-5 1つのインターフェイスと複数のエンドポイント](../images/08-rpc-05.png)

**図8-5**　1つのインターフェイスと複数のエンドポイント

[図8-5](#figure-08-rpc-05)のように、DRS インターフェイスの UUID は1つですが、EPM にはその1つの UUID に対して複数のトランスポート別エントリが登録されています。具体的には `ncacn_np` のパイプ `lsass`、`ncacn_ip_tcp` のポート64174、`ncacn_http` のポート64175、`ncacn_np` のパイプ `2f798022dfed7ace` の4つです。TCP で接続するクライアントからの問い合わせには、EPM が `ncacn_ip_tcp` の64174 を返します（[2.2.2節](#ch08-endpoint-binding-599400b)）。

クライアントがバインディングを作成する段階では、まだ接続先の情報を組み立てただけなので、バインディングを作成できたことは相手が応答する証拠ではありません。相手プロセスが利用可能か、要求する UUID とバージョンを提供するか、認証が受理されるかは、実際に呼び出すまで分かりません。接続失敗をすべて「バインディング文字列の形式が違う」と考えると、これらの段階の失敗を見落とします。

<a id="ch08-endpoint-binding-599400b" name="ch08-endpoint-binding-599400b"></a>

#### 2.2.2 エンドポイントマッパー（EPM）

EPM は、インターフェイスの UUID やバージョンと現在のエンドポイントとの対応を管理するサービスです。動的エンドポイントを使うサーバーは起動時にローカル EPM へ対応を登録し、クライアントは相手の EPM へ問い合わせて目的サービスのエンドポイントを解決します[[4]](#ch08-ref-4)。

EPM の役割は対応を答えることだけで、業務サービスの通信を中継しません。TCP の場合、クライアントはまず TCP 135 の EPM に目的のインターフェイスのエンドポイントを問い合わせ、返されたサービスのポートへ改めて接続します[[11]](#ch08-ref-11)。呼び出しの引数と結果は、135番ではなく、返されたサービスのポートへの接続で運ばれます。この2段階の通信の流れは、[1.3節](#ch08-overview-6cc50ea)の[図8-2](#figure-08-rpc-01)のとおりです。

サービスが停止すると、そのサービスが登録したエントリは EPM から自動的に削除されます[[12]](#ch08-ref-12)。TCP 135 には届くのに、EPM が目的のインターフェイスを見つけられないときは、EPM がエラー1753 を返します[[11]](#ch08-ref-11)。原因には、目的のサービスが起動していない、初期化に失敗して登録できなかった、途中で停止した、名前解決の誤りで別のコンピューターの EPM に問い合わせたなどがあります。逆に、EPM へ到達してポートを解決できても、そのポートがファイアウォールで遮断されれば呼び出しは失敗します。登録の存在、TCP 到達、インターフェイスバインド、認証、メソッド処理の各段階で失敗のしかたが違うので、どの段階で止まったかを分けて調べてください（[4.7.1節](#ch08-diagnosis-5d8b293)）。

EPM に関係するサービスは2つあります。RPC サービス（`RpcSs`）は EPM と Component Object Model（COM）の Service Control Manager を兼ね、多くのサービスが起動に `RpcSs` を必要とします[[5]](#ch08-ref-5)。RPC Endpoint Mapper サービス（`RpcEptMapper`）は、RPC インターフェイスの識別子をトランスポートのエンドポイントに解決するサービスで、`RpcSs` とは別に登録されています。停止または無効にすると、RPC を使うプログラムが正常に動作しなくなります[[24]](#ch08-ref-24)。

ある Windows Server 2025 の DC で TCP 135 を待ち受けているプロセスを調べると、`0.0.0.0` と `::` の 135 番はどちらも同じ `svchost.exe` で、`tasklist /svc` ではこのプロセスに `RpcEptMapper` と `RpcSs` の2つのサービスが載っています。サービスの設定（`sc.exe qc`）では、実行ファイルは `svchost.exe -k RPCSS -p`（`RpcSs` は `-k rpcss -p`）。開始の種類はどちらも自動で、`NT AUTHORITY\NetworkService` で動き、`RpcSs` は `RpcEptMapper` と `DcomLaunch` に依存します。どちらかの停止または無効は、Windows Update のインストールが `EPT_S_NOT_REGISTERED`（0x800706D9。下位の 0x6D9 は10進で1753）で失敗する原因になります[[23]](#ch08-ref-23)。

EPM への問い合わせは、RPC クライアントの呼び出しそのものが RPC の認証を使う場合でも、既定では匿名で行われます。[グループポリシー](../GLOSSARY.md#term-group-policy)の「Enable RPC Endpoint Mapper Client Authentication」（レジストリ値 `EnableAuthEpResolution`）を有効にすると、認証情報を持つ呼び出しのための問い合わせを NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）で認証します。この設定は、NTLM の受信をすべて拒否するポリシーや、遠隔サーバーへの NTLM の送信をすべて拒否するポリシーとは併用できず、この設定と NTLM の制限のどちらかを選ぶなら、NTLM の制限が勧められています。変更は再起動で有効になります[[22]](#ch08-ref-22)。

さらに詳しく：[3.3 バージョンによる違いと歴史的背景](#ch08-version-history)、[3.4 設定値・既定値・上限の一覧](#ch08-settings-limits)

<a id="ch08-screen-verify-08-01-a-section" name="ch08-screen-verify-08-01-a-section"></a>

#### 2.2.3 EPM に登録されたインターフェイスとエンドポイントの表示

対象 DC の EPM に登録されているインターフェイスとエンドポイントの一覧は、`PortQry` で表示できます（バインディングとエンドポイントの構造は[2.2.1節](#ch08-endpoint-binding-cbba912)）。

```powershell
PortQry.exe -n dc01.ad.example.com -e 135
```

<a id="ch08-screen-verify-08-01-a" name="ch08-screen-verify-08-01-a"></a>

![画面8-1a EPM の一覧の先頭（RemoteRegistry のエントリ）](../images/captures/VERIFY-08-01-a.png)

**画面8-1a**　EPM の一覧の先頭（RemoteRegistry のエントリ）

Microsoft が配布するポートの診断ツール PortQry で `PortQry.exe -n dc01.ad.example.com -e 135` を実行すると、対象 DC の EPM（[2.2.2節](#ch08-endpoint-binding-599400b)）に登録されたインターフェイスとエンドポイントの一覧が表示されます[[11]](#ch08-ref-11)。[画面8-1a](#ch08-screen-verify-08-01-a)は一覧の先頭、[画面8-1b](#ch08-screen-verify-08-01-b)は DRS のインターフェイスの行、[画面8-1c](#ch08-screen-verify-08-01-c)は名前付きパイプの行です。[画面8-1a](#ch08-screen-verify-08-01-a)では、対象 DC の IPv4アドレスへ名前を解決して `TCP port 135 (epmap service): LISTENING` を確かめた後、`Querying Endpoint Mapper Database...` に続いて、`UUID:` の行と、その到達先を示す名前付きパイプ `[\PIPE\winreg]`（`ncacn_np`）の行が組になって並びます。

<a id="ch08-screen-verify-08-01-b" name="ch08-screen-verify-08-01-b"></a>

![画面8-1b DRS インターフェイスの4つのエンドポイント](../images/captures/VERIFY-08-01-b.png)

**画面8-1b**　DRS インターフェイスの4つのエンドポイント

[画面8-1b](#ch08-screen-verify-08-01-b)では、DRS の UUID `e3514235-4b06-11d1-ab04-00c04fc2dcd2`（`MS NT Directory DRS Interface`）が4回現れ、到達先は `ncacn_np` の `[\\pipe\\lsass]`、`ncacn_ip_tcp` の `[64174]`、`ncacn_http` の `[64175]`、`ncacn_np` の `[\\pipe\\2f798022dfed7ace]` です。サーバーはインターフェイスと待ち受けのバインディングの組ごとに別々のエントリを EPM に登録します[[12]](#ch08-ref-12)。そのため、1つのインターフェイスがプロトコルシーケンスごとに並びます。エンドポイントは TCP ならポート番号、名前付きパイプならパイプ名であり、UUID とは別の情報であることが分かります。

<a id="ch08-screen-verify-08-01-c" name="ch08-screen-verify-08-01-c"></a>

![画面8-1c 名前付きパイプのエンドポイントと名前のない UUID](../images/captures/VERIFY-08-01-c.png)

**画面8-1c**　名前付きパイプのエンドポイントと名前のない UUID

[画面8-1c](#ch08-screen-verify-08-01-c)の3つ目の UUID `29770a8f-829b-4158-90a2-78cd488501f7` のように、名前の付いていないエントリもあります。UUID の後の名前は登録時に省略できる注記で、RPC はこれを接続先の選択に使いません[[12]](#ch08-ref-12)。DRS の `ncacn_ip_tcp` の64174 は、[4.3.1節](#ch08-screen-verify-08-02-a-section)の[画面8-6a](#ch08-screen-verify-08-02-a)で EPM が実際に返すポートです。

実機で確かめる：[4.3 EPM への問い合わせと動的ポートへの接続を確認する](#ch08-observe-endpoint-binding)、[4.3.1 EPM への問い合わせと動的ポートへの接続](#ch08-screen-verify-08-02-a-section)、[4.6.1 TCP 135 の送信遮断時の失敗と規則解除後の復旧を確認する](#ch08-observe-rpc-1722-block)

<a id="ch08-call-flow" name="ch08-call-flow"></a>

### 2.3 1回の呼び出しの流れ

バインディングとエンドポイントが決まると、クライアントのスタブが引数をマーシャリングして要求を送り、サーバーが対応する手続きを実行して応答を返します（呼び出しをまたいで状態を維持する仕組みは[3.1節](#ch08-call-flow-c312a8b)で扱います）。

<a id="ch08-call-flow-6514c5e" name="ch08-call-flow-6514c5e"></a>

#### 2.3.1 呼び出しの開始から要求の送信まで

呼び出し側の手続きは引数を使ってローカルのスタブを呼び出します。スタブは IDL の契約に従って引数を NDR などの形式へ変換し、ランタイムへ要求を渡します。要求を受けたランタイムは相手のバインディングとトランスポートを確認し、必要であればエンドポイントを探索して接続を開きます。そのうえでインターフェイスと転送構文を交渉し、認証を確立します[[2]](#ch08-ref-2)[[3]](#ch08-ref-3)。

確立済みの関係を再利用できる場合は、メソッドごとに TCP 135 で新たに探索するとは限りません。エンドポイント探索の通信が1回だけ行われた後にも、サービスポート上で多くの呼び出しがやり取りされることがあります。[画面8-6a](#ch08-screen-verify-08-02-a)でも、135番への問い合わせは1回だけで、その後の `DsBind` と `DsReplicaGetInfo` は64174番への同じ接続で行われています。パケット数とメソッド数は同一ではありません。

引数が大きければ複数のトランスポート単位へ分かれます。RPC のメソッド1回、RPC の Protocol Data Unit（PDU）、TCP セグメント、IP パケットは異なる粒度です。後の[画面8-8a](#ch08-screen-verify-08-03-a)でも、1回の `DsReplicaGetInfo` の応答が3つのフラグメント（`1st`、`Mid`、`Last`）に分かれています。ネットワークトレースで複数パケットが見えたから、アプリケーションが複数回同じ変更を実行したとは限りません。

<a id="ch08-call-flow-72985d2" name="ch08-call-flow-72985d2"></a>

#### 2.3.2 受信、手続きの実行、応答

サーバーのランタイムは要求を受け、インターフェイスとメソッドを識別し、認証などを処理してスタブへ渡します。スタブはネットワーク表現を検査・変換し、サーバー側の実手続きを呼びます。その手続きはアプリケーション固有の認可を判断し、データを更新し、結果を作ります[[2]](#ch08-ref-2)。

結果と出力引数はサーバーのスタブからワイヤー表現へ変換され、ランタイムを通じてクライアントへ戻ります。クライアントのスタブはそれをローカル表現へ戻し、呼び出し元へ結果を返します。RPC の成功と、戻り値が示す業務操作の成功は別です。通信は成功したものの要求対象が見つからなかった、権限が足りなかった、前提が成立しなかったという結果もあります。後の[画面8-11](#ch08-screen-verify-08-05-d)で、RPC の接続と認証は通ったのに複製の状態の読み取りが8453 で拒否されているのは、その例です。

応答が来ない場合、手続きが未実行なのか、実行中なのか、実行済みだが戻りが失われたのかは、クライアント側の確認だけでは明らかにならないことがあります。状態を変更する呼び出しを無条件に再試行すると、二重適用を起こすサービスもあります。アプリケーションの冪等性、要求識別、結果確認の設計が必要です。

さらに詳しく：[3.1 呼び出しをまたぐ状態と context handle](#ch08-call-flow-c312a8b)

実機で確かめる：[4.3.1 EPM への問い合わせと動的ポートへの接続](#ch08-screen-verify-08-02-a-section)

<a id="ch08-transports" name="ch08-transports"></a>

### 2.4 呼び出しを運ぶトランスポート

[2.2.1節](#ch08-endpoint-binding-cbba912)で見たプロトコルシーケンスは、呼び出しを運ぶトランスポートの種類を表します。同じインターフェイスでも、どのトランスポートで呼ぶかによって、必要なポートや経由する仕組みが変わります。

<a id="ch08-transports-166a213" name="ch08-transports-166a213"></a>

#### 2.4.1 ローカル RPC

同一コンピューター上の別プロセスへは、ローカル RPC のトランスポートを利用できます。クライアントとサーバーのアドレス空間を分けたまま、カーネル側のプロセス間通信（Inter-Process Communication：IPC）機構を使います。これはループバック TCP で常に通信することとは別の仕組みで、遠隔 RPC 用のネットワークポートを必ず必要とするわけではありません[[1]](#ch08-ref-1)[[3]](#ch08-ref-3)。

ローカルであることは認可不要を意味しません。同じコンピューターの中でも、別ユーザー、別サービス、特権プロセスの間の呼び出しは安全境界になるので、サービスはローカルからの呼び出しでも呼び出し元を確かめ、アクセスを制御する必要があります。また、ローカルの呼び出しはネットワークの名前解決やファイアウォールを通らないので、ローカル呼び出しが成功したことは、遠隔の名前解決・EPM・ファイアウォール条件も正常であることの根拠になりません。

<a id="ch08-transports-4601f9c" name="ch08-transports-4601f9c"></a>

#### 2.4.2 TCP、名前付きパイプ、HTTP

AD DS 複製で重要なのは RPC over TCP/IP です。名前付きパイプを使用する RPC もあり、通常は SMB の TCP 445 が関係します。名前付きパイプのエンドポイント名と、RPC over TCP の動的ポートは別の表現です[[1]](#ch08-ref-1)[[3]](#ch08-ref-3)[[5]](#ch08-ref-5)。 [画面8-1b](#ch08-screen-verify-08-01-b)の DRS のように、1つのインターフェイスが両方で待ち受けていることもあります。名前付きパイプはファイル共有と同じ SMB のセッションの上で開かれるので、名前付きパイプ上の RPC のファイアウォールの条件は、「ファイルとプリンターの共有」と同じになります。EPM 自身も名前付きパイプでサービスを提供しています[[5]](#ch08-ref-5)。

RPC over HTTP 系の方式は対応するサービスとプロキシ構成を必要とします。[画面8-1b](#ch08-screen-verify-08-01-b)のように DRS が `ncacn_http` のエンドポイントを登録していても、全 AD DS 複製を HTTP 443 へ自動的に置き換える機能があるわけではありません。Windows のポート要件一覧に HTTP/HTTPS や593番などの歴史的なポートが挙がっていても、すべての現行 RPC サービスがその全部を使うわけではありません[[5]](#ch08-ref-5)。ローカル RPC を含む4つのトランスポートとそれぞれのプロトコルシーケンスを[図8-6](#figure-08-rpc-06)で比較します。

<a id="figure-08-rpc-06" name="figure-08-rpc-06"></a>

![図8-6 RPC を運ぶトランスポートの種類](../images/08-rpc-06.png)

**図8-6**　RPC を運ぶトランスポートの種類

[図8-6](#figure-08-rpc-06)に整理したとおり、トランスポートによって必要となる通信条件は異なります。TCP/IP では EPM の135番とサービス本体のポート、名前付きパイプでは SMB の TCP 445、HTTP では対応するサービスとプロキシ構成が必要になり、ローカル RPC は同一コンピューター上の別プロセスへ直接届きます。実際にどの方式が使われているかは EPM に登録された内容で確かめる必要があり、ポート一覧に挙がっている方式でも現行サービスがすべて使うとは限りません。

さらに詳しく：[3.3 バージョンによる違いと歴史的背景](#ch08-version-history)、[3.4 設定値・既定値・上限の一覧](#ch08-settings-limits)

<a id="ch08-observe-fqdn-smb-kerberos-ticket" name="ch08-observe-fqdn-smb-kerberos-ticket"></a>

#### 2.4.3 FQDN 接続時の TCP 445疎通と Kerberos チケットの表示

完全修飾ドメイン名（FQDN）で DC（`dc01`）の TCP 445 へ接続するときの到達性と、キャッシュ済みの Kerberos [サービスチケット](../GLOSSARY.md#term-service-ticket)の[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）および暗号化方式（[2.5.1節](#ch08-rpc-protection-43f2c68)）は、次のコマンドで表示できます。

```powershell
Test-NetConnection -ComputerName dc01.ad.example.com -Port 445 |
    Select-Object ComputerName, RemoteAddress, TcpTestSucceeded |
    Format-List
klist | Select-String -Pattern 'Server:|KerbTicket' | Select-Object -First 10
```

<a id="ch08-screen-verify-08-09" name="ch08-screen-verify-08-09"></a>

![画面8-2 DC の TCP 445 疎通確認と klist の Kerberos サービスチケット一覧](../images/captures/VERIFY-08-09.png)

**画面8-2**　DC の TCP 445 疎通確認と klist の Kerberos サービスチケット一覧

[画面8-2](#ch08-screen-verify-08-09)の上段では、`dc01` の TCP 445 に対して `TcpTestSucceeded : True` が返っています。下段の `klist` には、チケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）である `krbtgt/...` に加えて、`HOST/dc01...` や `LDAP/DC01` などの SPN に対するサービスチケットが `AES-256-CTS-HMAC-SHA1-96` で発行されていることが表示されています。FQDN による接続先の名前解決と SPN の一致が Kerberos 認証の前提になる点は、[2.5.1節](#ch08-rpc-protection-43f2c68)のとおりです。

実機で確かめる：[4.4 名前付きパイプ（TCP 445）の通信を確認する](#ch08-observe-transports)

<a id="ch08-rpc-protection" name="ch08-rpc-protection"></a>

### 2.5 認証と通信の保護

トランスポートが届けるのは引数のバイト列だけです。相手が本当に名乗ったとおりの主体か、途中で読まれたり書き換えられたりしないかは、RPC の認証方式、保護レベル、接続の多重化の設定によって決まります。

<a id="ch08-rpc-protection-43f2c68" name="ch08-rpc-protection-43f2c68"></a>

#### 2.5.1 SSPI と認証

RPC ランタイムは SSPI などの認証サービスと標準化された接点を持ちます。Kerberos、NT LAN Manager（NTLM）などの利用条件はサービスの構成、相手識別、ドメイン関係、ポリシーによって決まります。どの認証サービスを使うかは呼び出し側が指定し、Negotiate を指定すれば Kerberos と NTLM のどちらかが交渉で選ばれます。RPC を使うだけですべての呼び出しが自動的に Kerberos で暗号化されるわけではありません[[6]](#ch08-ref-6)[[13]](#ch08-ref-13)。 Kerberos によるチケットの取得と検証は Windows 認証基盤の上で動作します（[第31章 2.2節](31-kerberos.md#ch31-windows-authentication-stack)）。

相手名は認証にも影響します。Kerberos では、接続先サービスの SPN に対してチケットを求めるので、DNS 名や SPN の条件が合わないと、想定した Kerberos を使えない場合があります。たとえば名前と IP の対応が誤っていて別の DC に接続すると、その相手は要求した SPN の主体ではないので Kerberos の要求を復号できず、`The target principal name is incorrect`（-2146893022）で失敗します[[11]](#ch08-ref-11)。IP アドレスで接続すると、名前で接続したときとは別の SPN で認証されることがあるため、TCP 接続の成功は、認証の問題の解消を示しません。

認証は主体を確認し、認可はその主体にメソッドや対象データの操作を許すかを決めます。正しい資格情報で RPC 接続できても、AD DS 複製権限や DNS 管理権限などのサービス固有チェックで拒否される場合があります（[画面8-11](#ch08-screen-verify-08-05-d)）。ネットワークを開放しても権限は与えられないので、ポートを開ければ複製や管理の操作ができるようになるわけではありません。

<a id="ch08-rpc-protection-664f87a" name="ch08-rpc-protection-664f87a"></a>

#### 2.5.2 認証レベルと保護

RPC には認証なし、接続時認証、呼び出しの認証（CALL）、パケットに対する認証、完全性、機密性の6段階の保護レベルがあります。PKT_INTEGRITY は改ざんを検出し、PKT_PRIVACY はそれに加えて遠隔引数の暗号化を含みます。これらは同じ安全性ではありません[[7]](#ch08-ref-7)。

「認証された RPC」だけでは、データが第三者から見えないことを保証しません。完全性と機密性のどちらが必要か、サービスが要求するレベルは何かを明示する必要があります。また、RPC ランタイムは指定されたレベルに対応していない場合、自動的に次に高いレベルへ上げます。たとえば RPC_C_AUTHN_LEVEL_CALL は、ncacn で始まる接続指向のプロトコルシーケンスには適用されず、RPC_C_AUTHN_LEVEL_PKT が使われます[[7]](#ch08-ref-7)。そのため、API の定数名だけでは実際の保護を断定できません。実際に使われたレベルは、[画面8-8a](#ch08-screen-verify-08-03-a)のようにパケットの Auth level で確認できます。

AD DS の DC クライアントについては、MS-DRSR が具体的に RPC_C_AUTHN_LEVEL_PKT_PRIVACY を MUST 要件として定めます。相互認証を要求するかにかかわらず、メッセージの完全性と暗号化を要求します。前段で述べた一般 RPC の選択肢と違い、DC 複製で自由に完全性だけへ下げてよいという仕様ではありません[[9]](#ch08-ref-9)。

RPC の保護レベルの段階と、DC 複製で必須とされるレベルを[図8-7](#figure-08-rpc-07)に示します。

<a id="figure-08-rpc-07" name="figure-08-rpc-07"></a>

![図8-7 RPC の認証レベル](../images/08-rpc-07.png)

**図8-7**　RPC の認証レベル

[図8-7](#figure-08-rpc-07)から分かるとおり、RPC の認証レベルには強さの段階があり、完全性（PKT_INTEGRITY）はパケット単位の改ざんを検出し、機密性（PKT_PRIVACY）はさらに引数の暗号化まで行います。接続指向の `ncacn` では CALL を指定しても実際には PKT が使われ、AD DS 複製を定める MS-DRSR では DC クライアントに PKT_PRIVACY が必須要件として求められます。実際の複製通信でも、パケット上にこの認証レベルが記録されます（[4.5.1節](#ch08-screen-verify-08-03-a-section)の[画面8-8a](#ch08-screen-verify-08-03-a)）。

ローカルの ncalrpc は、指定した定数にかかわらず常に RPC_C_AUTHN_LEVEL_PKT_PRIVACY を使います。ローカルの場合の PKT_PRIVACY は安全なチャネルを使うことを意味し、遠隔の場合のように各呼び出しの引数を暗号化したパケットがネットワーク上を流れるという意味ではありません[[7]](#ch08-ref-7)。

さらに詳しく：[3.2 セキュリティコンテキストの多重化](#ch08-rpc-protection-d8d81e5)

実機で確かめる：[4.5 RPC の認証レベルとパケットの保護を確認する](#ch08-observe-rpc-protection)

<a id="ch08-ad-interfaces" name="ch08-ad-interfaces"></a>

### 2.6 AD DS が使う RPC インターフェイス

ここまでの説明は、RPC を使うどのサービスにも共通します。AD DS の DC は、この共通の基盤の上に、複製、認証、LSA による名前と SID の変換、SAM によるアカウント操作などのインターフェイスを持ちます。それぞれの仕様が、RPC の共通部分に独自の要件を加えています。

<a id="ch08-ad-interfaces-4e65b41" name="ch08-ad-interfaces-4e65b41"></a>

#### 2.6.1 複製のインターフェイス（MS-DRSR）

AD DS 複製の MS-DRSR は RPC を使って[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）の差分取得などを行うプロトコルです。取得側 DC が提供側 DC のサービスへ接続して `IDL_DRSGetNCChanges` で既知の進捗を示すと、提供側は属性とメタデータを返し、取得側 DC が競合を解決して変更を反映します[[8]](#ch08-ref-8)。差分の算出と競合解決の方法は複製モデル（[第11章 3.7節](11-replication-model.md#ch11-getncchanges)）、取得相手の決め方は複製トポロジー（[第12章 2.5節](12-replication-topology.md#ch12-kcc-processing)）の仕組みによります。

DC クライアントは対象 DC を利用するサービスに対応した SPN で認証しなければなりません。相互認証を要求する場合は、Kerberos プロバイダー RPC_C_AUTHN_GSS_KERBEROS を指定します。認証レベルは、相互認証の要求の有無にかかわらず、[2.5.2節](#ch08-rpc-protection-664f87a)のとおり RPC_C_AUTHN_LEVEL_PKT_PRIVACY が必須です。これは MS-DRSR の DC クライアントに対する明示要件であり、DNS 管理や時刻管理を含むすべての RPC の一律既定ではありません[[9]](#ch08-ref-9)。

<a id="ch08-ad-interfaces-761319d" name="ch08-ad-interfaces-761319d"></a>

#### 2.6.2 Netlogon、LSA、SAM のインターフェイス

DC が RPC で提供するのは複製だけではありません。Netlogon サービスは、MS-NRPC で定められた RPC インターフェイスを使い、ドメインのネットワークで、ユーザーとコンピューターを認証します。また、ドメインのメンバーと DC の間、同じドメインの DC 同士、ドメインをまたぐ DC の間の関係を維持し、その関係を探索し、管理します[[18]](#ch08-ref-18)。たとえば、利用者の資格情報を DC へ渡し、ドメインの SID と利用者の権利を受け取る処理は、パススルー認証と呼ばれ、Netlogon が処理します[[5]](#ch08-ref-5)。メンバーのコンピューターでは、Netlogon は名前付きパイプ上の RPC を使い、DC では名前付きパイプ上の RPC と TCP/IP 上の RPC の両方を使います[[5]](#ch08-ref-5)。

MS-LSAT は、[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)の識別子を、人が読める名前と機械が扱う形（SID）の間で変換する RPC のプロトコルです[[19]](#ch08-ref-19)。クライアントはこれらに加えて、SAM の RPC や DRS のインターフェイスも DC に対して使います[[14]](#ch08-ref-14)。このため、[2.7.3節](#ch08-firewall-ports-b3bda5f)で述べるようにポートを固定するときは、Netlogon だけでなく、DRS などほかのインターフェイスのポートも考える必要があります。

Windows Server 2025 の LSA は、コンピューターアカウント間で名前や SID の照会を転送するとき、Kerberos と [DC Locator](../GLOSSARY.md#term-dc-locator) を使います。相手が旧 OS の場合は、互換性のために従来の [Netlogon セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)に切り替わることがあります[[20]](#ch08-ref-20)。変わるのは照会の転送方法であり、SID の名前解決そのものが Lightweight Directory Access Protocol（LDAP）検索になるわけではありません。名前に解決できない SID の表示になることと、アクセス判定の結果は別です（[第36章](36-security-identifiers.md#ch36-sid-name-resolution)）。

<a id="ch08-ad-interfaces-f465012" name="ch08-ad-interfaces-f465012"></a>

#### 2.6.3 RPC を使う管理と RPC を使わない通信

DNS Server の管理と時刻サービスの管理は、複製や Netlogon とは別の RPC インターフェイスを使います。DNS の通常 QUERY は DNS プロトコル、時刻同期は NTP、AD の一般検索は LDAP を使い、管理操作に RPC を使っても、これらの通常の通信は RPC に置き換わりません。[画面8-6c](#ch08-screen-verify-08-02-c)でも、`repadmin` の通信の一部は LDAP（389）です。RPC で動く処理と RPC を使わない通信の違いを[図8-8](#figure-08-rpc-08)で比較します。

<a id="figure-08-rpc-08" name="figure-08-rpc-08"></a>

![図8-8 RPC で動く処理と、RPC を使わない通信](../images/08-rpc-08.png)

**図8-8**　RPC で動く処理と、RPC を使わない通信

[図8-8](#figure-08-rpc-08)のとおり、AD DS 複製（MS-DRSR）や Netlogon（MS-NRPC）をはじめとする6つの処理は、それぞれ専用のインターフェイス仕様を持つ RPC の上で動きます。これに対して、DNS の通常 QUERY は DNS プロトコル、時刻同期は NTP、AD の一般検索は LDAP を使っており、管理操作の一部に RPC が使われていても通常の通信まで RPC に置き換わるわけではありません。

RPC の障害を調べるときに「AD が必要」とひとまとめにすると、どこを調べればよいかが分からなくなります。Kerberos の認証、DNS による相手探索、DRSR の複製、管理権限の照会は別の接点であり、失敗のしかたも違います。RPC は AD DS を前提とせず、ドメインに参加していないコンピューター上のアプリケーションでも使えます。

さらに詳しく：[3.1 呼び出しをまたぐ状態と context handle](#ch08-call-flow-c312a8b)、[第10章「Active Directory 複製の全体像」](10-replication-overview.md#ch10-overview)

実機で確かめる：[4.4.1 セキュアチャネル照会時の TCP 445通信の有無を確認する](#ch08-observe-rpc-namedpipe-445-pktmon)

<a id="ch08-firewall-ports" name="ch08-firewall-ports"></a>

### 2.7 ポートとファイアウォール

[2.2節](#ch08-endpoint-binding)で見たとおり、TCP 上の RPC は、EPM の135番と、サービスの動的ポートの2段階で接続するため、ファイアウォールでは両方の許可が必要です。Windows Server では動的ポートの既定範囲を変更したり、特定サービスのポートを固定したりして通過範囲を制限できます。

<a id="ch08-firewall-ports-109e1a4" name="ch08-firewall-ports-109e1a4"></a>

#### 2.7.1 動的ポートの範囲

Windows Server 2008 以降の Windows では、既定の動的 TCP ポート範囲は49152–65535 です。RPC over TCP のサービスが動的エンドポイントを使う場合、TCP 135 への EPM 問い合わせに加えて、その範囲内の実サービスエンドポイントへ到達できる必要があります[[5]](#ch08-ref-5)。

Windows Server 2008 より前の Windows の動的ポートは1025–5000だったので、その時代の表を Windows Server 2025 の標準として使うと、必要なポートを許可できません[[5]](#ch08-ref-5)。また、[2.7.2節](#ch08-screen-verify-08-04-section)の[画面8-3](#ch08-screen-verify-08-04)で示すとおり、同じ範囲は RPC サービスの待ち受けだけでなく、クライアントが接続を始める側になるときの一時的な送信元ポートにも使われます。この範囲のポートをすべて「サーバーの待ち受け」と見なさず、パケットの方向、送信元、宛先、接続を始めた側（SYN を送った側）を見て判断する必要があります。

既定の範囲があっても、サービス固有の固定エンドポイントや、管理者による範囲の変更があれば、そちらが使われます。固定ポートがあるアプリケーションならそのポートを使い、名前付きパイプなら SMB という別トランスポートの条件になります。そのため、「RPC という名前の通信は全部49152–65535」と無条件に一般化すると、ファイアウォールの設計を誤ります。

<a id="ch08-screen-verify-08-04-section" name="ch08-screen-verify-08-04-section"></a>

#### 2.7.2 動的ポート範囲と実際の待ち受けポートの表示

DC（`dc01`）上の IPv4 の TCP 動的ポート範囲と、その範囲内で待ち受けているポート（`Listen`）および確立済みの接続（`Established`）は、`netsh` と `Get-NetTCPConnection` で表示できます。

```powershell
netsh int ipv4 show dynamicport tcp
$l = Get-NetTCPConnection -State Listen | Where-Object LocalPort -ge 49152 | Sort-Object LocalPort
$l | Select-Object State, LocalPort, @{n='Process';e={(Get-Process -Id $_.OwningProcess).ProcessName}}
Get-NetTCPConnection -State Established |
    Where-Object LocalPort -ge 49152 |
    Select-Object State, LocalPort, RemoteAddress, RemotePort -First 10
```

<a id="ch08-screen-verify-08-04" name="ch08-screen-verify-08-04"></a>

![画面8-3 動的ポート範囲と実際の待ち受けポートを読む](../images/captures/VERIFY-08-04.png)

**画面8-3**　動的ポート範囲と実際の待ち受けポートを読む

[画面8-3](#ch08-screen-verify-08-04)では、`Start Port` が49152、`Number of Ports` が16384 であり、動的ポートの範囲は既定どおり49152から65535 です。`Listen` の行には、49664から49681 の `lsass`、`wininit`、`svchost`、`spoolsv` と、64174から64258 の `lsass`、`services`、`dfsrs`、`dns` が並びます。[画面8-1b](#ch08-screen-verify-08-01-b)で DRS が登録していた64174と64175 は、どちらも `lsass` が待ち受けています。AD DS は [`lsass.exe`](../GLOSSARY.md#term-lsass) のプロセスの中で動くからです[[5]](#ch08-ref-5)。同じ `LocalPort` とプロセスの行が2行ずつあるのは、IPv4（`0.0.0.0`）と IPv6（`::`）の双方で待ち受けているためです。

続く `Established` の10行を見ると、同じ範囲のポートが待ち受け以外にも使われていることが分かります。相手のアドレスは `::1` とこの DC 自身のリンクローカルアドレスで、ここに並ぶのは DC が自分自身に接続している通信です。`LocalPort` が64256、64188、64177、64176、53628、53582 の行は相手の `RemotePort` が389 で、DC が LDAP のクライアントとして接続するときの一時的な送信元ポートです。一方、64174 は `Listen` で `lsass` が待ち受けるポートであり、`Established` では相手の `RemotePort` 64190、51419、51349 との接続の `LocalPort` として現れ、逆に `LocalPort` 64190 の行の相手は `RemotePort` 64174 になっています。動的ポートの範囲は、RPC サービスの待ち受けと、接続を始める側の一時的な送信元ポートの両方に使われるため、番号が範囲内にあることだけでは役割を区別できません。

<a id="ch08-firewall-ports-b3bda5f" name="ch08-firewall-ports-b3bda5f"></a>

#### 2.7.3 ポートの固定とファイアウォールの設計

サービスによっては固定 RPC ポートを設定できます。AD DS は `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` の `TCP/IP Port`、Netlogon は `HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` の `DCTcpipPort` で設定し、両者は別の値です。前者はコンピューターの再起動、後者は Netlogon サービスの再起動で有効になります。クライアントは Netlogon だけでなく SAM や LSA の RPC、DRS のインターフェイスも使うので、AD DS と Netlogon の両方で固定ポートを設定し、両方のポートをファイアウォールで開ける必要があります[[14]](#ch08-ref-14)。分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）の設定もこれらとは別です[[5]](#ch08-ref-5)。1つを固定しただけで DC が使用する全 RPC サービスが同じポートへ集まるわけではありません。ポートを固定しても、AD DS は EPM への登録を続け、固定したポートは標準の動的ポートに加えて EPM に登録されます[[11]](#ch08-ref-11)[[14]](#ch08-ref-14)。

ポートの固定は、動的範囲の全体を許可せずに済むよう、制御しやすいエンドポイントを設ける設計です。採用する前に、サービスが固定に対応していること、番号が競合しないこと、再起動の条件、複数 DC で設定がそろっていること、監視の方法、戻し方を確かめてください。`TCP/IP Port` と `DCTcpipPort` に同じ番号を設定すると、ポートが使用中になり Netlogon がイベント 5809 を記録します。一意な番号でも Netlogon サービスの再起動で同じイベントが記録されるため、5809 の有無だけでは競合かどうかを決められません[[14]](#ch08-ref-14)。

RPC ランタイム全体の動的ポートを狭める方法もあります。`HKLM\Software\Microsoft\Rpc\Internet` キーを作り、`Ports`（`REG_MULTI_SZ`。`5984` のような単一のポートか `5000-6000` のような範囲を1行ずつ）、`PortsInternetAvailable`（`REG_SZ`、`Y`）、`UseInternetPorts`（`REG_SZ`、`Y`）の3つの値を組で設定します。`PortsInternetAvailable` が `Y` なら `Ports` の一覧が「インターネットから使えるポート」の集合になり、`UseInternetPorts` が `Y` なら、既定の方針に従うプロセスにその集合からポートが割り当てられます。ここでの「インターネット」は RPC ランタイムがポートを分類する名前で、通信相手の場所とは関係しません。キーも値も既定では存在せず、設定はコンピューターの再起動で有効になります。`Ports` に0–65535 の範囲外の値や解釈できない文字列が1つでもあると、RPC ランタイムは構成全体を無効として扱います[[15]](#ch08-ref-15)。

EPM の応答を見てポートを許可する方法もあります。ファイアウォールの製品によっては、EPM の応答からインターフェイスの UUID とポート番号を学習し、そのポートへの後続の `Bind` だけを通す UUID フィルターを使えるものがあり、動的範囲を開けずに済みます[[15]](#ch08-ref-15)。

`Rpc\Internet` の `Ports` に設定した範囲が小さすぎると、通信量の多いコンピューターでポートが枯渇します。設定の誤りやポートの不足があると、EPM は動的エンドポイントのサーバーを登録できません。設定の誤りではエラー87（0x57、`ERROR_INVALID_PARAMETER`）になり、Windows 自身の RPC サーバーも影響を受けます。たとえば Netlogon は AuthZ の RPC インターフェイスを追加できず、System ログにイベント 5820 を記録してサービスが終了します。範囲を制限する場合でも、少なくとも100個のポートを開けることが勧められています。この方法は、サーバーのポートを指定する手段がない RPC サーバーのためのもので、AD DS と Netlogon のように固定ポートを設定できるサービスでは、前段の固定ポートを使います[[15]](#ch08-ref-15)。

EPM の135番だけを開放しても、返されたポートへ接続できないので呼び出しは失敗します。逆に、動的範囲をどこからでも許可すると、通信の必要がない相手にまでサービスを公開することになります。必要な送信元・宛先の役割へ絞って許可し、そのうえで認証と認可も維持する必要があります。ネットワークで許可したからといって、未認証のメソッドが安全になるわけではありません。ファイアウォールで許可するポートの4つの選び方と、固定ポートの設定先を[図8-9](#figure-08-rpc-09)に示します。

<a id="figure-08-rpc-09" name="figure-08-rpc-09"></a>

![図8-9 ファイアウォールで許可するポートの選び方](../images/08-rpc-09.png)

**図8-9**　ファイアウォールで許可するポートの選び方

[図8-9](#figure-08-rpc-09)のとおり、135番だけの許可ではサービス本体のポートへ届かず呼び出しが失敗し、135番と動的ポート範囲の全面許可では不要な相手にもサービスを公開してしまいます。安全に運用するには送信元・宛先を絞って動的範囲を許可するか、サービスごとにポートを固定して範囲を限定します。ポートを固定する場合、AD DS と Netlogon ではレジストリ値が別々に分かれており、DFSR の設定もそれらとは別の場所で行います。

さらに詳しく：[3.3 バージョンによる違いと歴史的背景](#ch08-version-history)、[3.4 設定値・既定値・上限の一覧](#ch08-settings-limits)

<a id="ch08-observe-netlogon-static-port-epm" name="ch08-observe-netlogon-static-port-epm"></a>

#### 2.7.4 Netlogon の固定ポート設定と EPM への到達性の表示

`HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` の `DCTcpipPort` による固定ポート設定の有無（[3.4節](#ch08-settings-limits)）と、DC（`dc01`）の EPM（TCP 135）への到達性は、次のコマンドで表示できます。

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters' -ErrorAction SilentlyContinue |
    Select-Object DCTcpipPort |
    Format-List
Test-NetConnection -ComputerName dc01.ad.example.com -Port 135 |
    Select-Object ComputerName, RemotePort, TcpTestSucceeded |
    Format-List
```

<a id="ch08-screen-verify-08-07" name="ch08-screen-verify-08-07"></a>

![画面8-4 Netlogon\Parameters の DCTcpipPort 設定確認と DC の TCP 135 到達性](../images/captures/VERIFY-08-07.png)

**画面8-4**　Netlogon\Parameters の DCTcpipPort 設定確認と DC の TCP 135 到達性

[画面8-4](#ch08-screen-verify-08-07)では、`DCTcpipPort` が空欄（未設定）であり、既定では Netlogon の RPC ポートが固定されず動的ポート範囲から割り当てられることが分かります。下段では `dc01` のポート135 に対して `TcpTestSucceeded : True` が返っており、動的ポートを解決するための EPM に到達できることを示しています。なお、[4.6.2節](#ch08-observe-dynamic-port-block)で確かめるとおり、ポート135 の疎通成功は EPM への到達を示すだけで、解決された動的ポートへの到達までは保証しません。

**固定ポート（`DCTcpipPort`）のオフ／オンで変わる待ち受け動作**

| `DCTcpipPort` の状態 | Netlogon の待ち受けポート | 確認できる結果・イベント |
|---|---|---|
| オフ（未設定・既定：[画面8-4](#ch08-screen-verify-08-07)） | 起動のたびに `49152–65535` から動的割り当て | `PortQry -e 135` の Netlogon 登録ポートが再起動ごとに変わる |
| オン（例：`49154` を設定し Netlogon 再起動） | 指定した番号が EPM へ追加登録される | `PortQry -e 135` と `Get-NetTCPConnection -State Listen` に指定ポートが現れる。Netlogon の再起動で `System` ログにイベント `5809` が記録される（一意な番号でも記録される。AD DS の `TCP/IP Port` と同じ番号にしたときも同じイベントなので、競合かどうかは番号の重複で判断する） |

手元の検証用の環境で固定ポートの動作を確かめる場合は、変更前に `DCTcpipPort` の有無と値を控えてください。続いて、DC の `HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` に `REG_DWORD` の `DCTcpipPort`（未使用の番号、例：`49154`）を設定し、`Restart-Service Netlogon` を実行してください。未使用の一意なポート番号を設定した場合でも、DC 上で Netlogon サービスを再起動したときには RPC ランタイムの仕様により System ログへイベント `5809` が記録されますが、再起動後にそのポートで待ち受けていれば問題ありません[[14]](#ch08-ref-14)。`PortQry.exe -n dc01.ad.example.com -e 135` で固定ポートの登録を確認した後は、`Remove-ItemProperty` で `DCTcpipPort` を削除（または控えた元の値へ復元）し、再度 `Restart-Service Netlogon` を実行して既定へ戻してください。

<a id="ch08-observations" name="ch08-observations"></a>

### 2.8 状態の確認に使う値とコマンド

RPC 呼び出しの障害を切り分けるときは、EPM 登録、動的ポートへの到達性、認証レベル、権限検査の結果を段階ごとに確認します。EPM 応答の Floor 4 は解決された TCP ポートを、`TcpTestSucceeded` はそのポートまでの接続の成否を、`Packet privacy` は認証レベルが暗号化を含むことを、`status 8453` は権限の検査で呼び出しが拒否されたことを示します。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| EPM 登録の一覧 | 対象 DC の EPM に登録されているインターフェイス UUID とエンドポイント | `PortQry -n dc01 -e 135`（[画面8-1a](#ch08-screen-verify-08-01-a)〜[画面8-1c](#ch08-screen-verify-08-01-c)） | [2.2.2節](#ch08-endpoint-binding-599400b)、[2.2.3節](#ch08-screen-verify-08-01-a-section) |
| EPM 応答の Floor 4 | 解決されたインターフェイスの TCP ポート | `tshark` によるパケット解析（[画面8-6b](#ch08-screen-verify-08-02-b)） | [2.2.2節](#ch08-endpoint-binding-599400b)、[4.3.1節](#ch08-screen-verify-08-02-a-section) |
| `TcpTestSucceeded` と動的ポート範囲 | 指定ポートまでの TCP 疎通と、IPv4 TCP 動的ポートの範囲・待ち受け状態 | `Test-NetConnection`、`netsh int ipv4 show dynamicport tcp`（[画面8-3](#ch08-screen-verify-08-04)） | [2.7.2節](#ch08-screen-verify-08-04-section)、[4.6.2節](#ch08-observe-dynamic-port-block) |
| `Packet privacy` | RPC の認証レベルがパケット本体の暗号化（レベル6）を含むこと | `tshark` の `dcerpc.auth_level`（[画面8-8b](#ch08-screen-verify-08-03-b)） | [2.5.2節](#ch08-rpc-protection-664f87a)、[4.5.1節](#ch08-screen-verify-08-03-a-section) |
| `DsReplicaGetInfo` の `status 8453` | RPC 接続の開始ではなく、複製情報を取得する呼び出しが権限の検査で拒否された状態 | `repadmin /showrepl`（[画面8-11](#ch08-screen-verify-08-05-d)） | [4.7.2節](#ch08-diagnosis-b7d18dc) |

実機で確かめる：[4.7 RPC 呼び出しが失敗する段階を確認する](#ch08-diagnosis)

<a id="ch08-details" name="ch08-details"></a>

## 3. 詳細：RPC を支える内部仕様、状態管理とパラメータ

<a id="ch08-call-flow-c312a8b" name="ch08-call-flow-c312a8b"></a>

### 3.1 呼び出しをまたぐ状態と context handle

前提：[2.3 1回の呼び出しの流れ](#ch08-call-flow)

RPC インターフェイスには、呼び出し間でサーバー状態を関連付ける context handle などを使うものがあります。永続セッションを使わないインターフェイスもあります。状態の寿命、切断後の後始末（状態の解放）、サーバー再起動時の扱いはサービスの契約に依存します[[3]](#ch08-ref-3)。

DNS 管理の MS-DNSP は各メソッド呼び出しを独立した要求として扱い、複数メソッド間のロックを保証しないと明示します。たとえば、1回列挙したゾーンがその後プロパティを読むまでに削除される可能性があります。このようなサービス固有の一貫性を、RPC 共通機能だけで保証できません。

AD DS の DRSR はバインド、対象 NC（名前付けコンテキスト。複製の単位となるディレクトリの区画）、カーソル、複数応答を使って複製サイクルを処理します。RPC 自体のセッション状態と、ディレクトリの複製進捗（[high-watermark](../GLOSSARY.md#term-high-watermark) など。[第11章 2.4節](11-replication-model.md#ch11-progress)）は別です。TCP 接続を作り直しても、DC が保存している複製の進捗が消えるわけではありません。

<a id="ch08-rpc-protection-d8d81e5" name="ch08-rpc-protection-d8d81e5"></a>

### 3.2 セキュリティコンテキストの多重化

前提：[2.5 認証と通信の保護](#ch08-rpc-protection)

接続指向 RPC は、1本の接続で複数のセキュリティコンテキストを扱えます。中間サーバーが複数の利用者の要求を扱う場合に、利用者ごとに別の TCP 接続を作る負荷を減らせます[[1]](#ch08-ref-1)[[3]](#ch08-ref-3)。

1本の接続を共有しても、異なる利用者の権限が1つにまとめられるわけではありません。サーバーは、各呼び出しがどのセキュリティコンテキストに属するかを識別し、正しい主体として認可する必要があります。そのため、物理接続1つに認証主体が1つ対応すると考えてトレースを読むと、誰の呼び出しかを読み違えることがあります。

どのサービスがこの多重化を使うかは、サービスの実装とプロトコルの仕様で決まります。多重化で減るのは TCP 接続の数であり、各呼び出しはそれぞれのセキュリティコンテキストで個別に認証されます。また、中間のサーバーが利用者に代わって別のサーバーを呼ぶには、同じ TCP 接続を使い回すだけでなく、委任や偽装（サーバーが利用者の権限で動作すること）の条件を別に満たす必要があります。

<a id="ch08-version-history" name="ch08-version-history"></a>

### 3.3 バージョンによる違いと歴史的背景

前提：[2.1 RPC の役割と構成要素](#ch08-rpc-components)、[2.4 呼び出しを運ぶトランスポート](#ch08-transports)、[2.7 ポートとファイアウォール](#ch08-firewall-ports)

RPC のスタブ・ランタイムの仕組み、EPM（TCP 135）と動的ポート範囲（49152–65535）は Windows Server 2016、2019、2022、2025 に共通します。動的ポートの既定の範囲は、Windows Server 2008 より前の1025–5000 から現在の49152–65535 に変わりました（[2.7.1節](#ch08-firewall-ports-109e1a4)）。一方、AD DS 周辺の個別 RPC インターフェイスの既定動作は Windows Server 2025 で2点変更されています。1つ目は、LSA の名前・SID 照会転送が Netlogon セキュアチャネル（MS-NRPC）から Kerberos 認証と DC Locator を使う経路へ切り替わった点です（[2.6.2節](#ch08-ad-interfaces-761319d)）。2つ目は SAM RPC（MS-SAMR）の遠隔パスワード変更であり、RC4 などを使う旧メソッド（`SamrChangePasswordUser`・`SamrOemChangePasswordUser2`・`SamrUnicodeChangePasswordUser2`）が DC 上で既定ブロックされました。

通常のドメインアカウントに対して既定で許可されるのは AES を使う `SamrUnicodeChangePasswordUser4` のみです。[`Protected Users`](../GLOSSARY.md#term-protected-users) メンバーと、ドメインのメンバーコンピューターのローカルアカウントは、遠隔 SAM RPC パスワード変更が `SamrUnicodeChangePasswordUser4` を含む全メソッドで既定ブロックになります。この動作は、グループ ポリシーの Computer Configuration > Administrative Templates > System > Security Account Manager > Configure SAM change password RPC methods policy で制御します[[20]](#ch08-ref-20)。

Windows Server 2016〜2025 における RPC 関連の主な既定値と仕様差は次のとおりです。

| 項目 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
| --- | --- | --- | --- | --- |
| EPM（TCP 135）と動的 TCP ポート既定範囲 | `49152–65535`[[5]](#ch08-ref-5) | `49152–65535`[[5]](#ch08-ref-5) | `49152–65535`[[5]](#ch08-ref-5) | `49152–65535`[[5]](#ch08-ref-5) |
| LSA の名前・SID 照会転送の既定経路 | Netlogon セキュアチャネル（MS-NRPC） | 同左 | 同左 | Kerberos＋DC Locator（旧 OS 相手は互換フォールバック）[[20]](#ch08-ref-20) |
| SAM RPC（MS-SAMR）遠隔パスワード変更の旧メソッド | 既定許可 | 既定許可 | 既定許可 | 旧メソッド既定ブロック、通常ドメインアカウントは `SamrUnicodeChangePasswordUser4` のみ許可[[20]](#ch08-ref-20) |

Microsoft RPC では、IDL で定義したインターフェイスに従ってスタブが引数や応答を変換し、ランタイムがバインディングに基づいて、選んだトランスポートで呼び出しを送受信します。認証や通信の保護を経て、サービス固有の手続きが実行されます。MS-RPCE は DCE 1.1 RPC への拡張として、NDR64、保護、交渉、診断などを定義します[[3]](#ch08-ref-3)。

Windows Server 2003 の時代には、RPC のプロトコルシーケンスとして SPX、NetBIOS、Cluster Datagram Protocol（[CDP](../GLOSSARY.md#term-cdp)）などもありました[[1]](#ch08-ref-1)。プロトコルの仕様に名称が残っていても、現在の OS が対応していない方式や、対象のサービスが使わない方式があります。実際に使われる方式は、サービスが EPM に登録したプロトコルシーケンス（[2.2.3節](#ch08-screen-verify-08-01-a-section)の[画面8-1a](#ch08-screen-verify-08-01-a)〜[画面8-1c](#ch08-screen-verify-08-01-c)）と、稼働中の OS の仕様で確かめます。

UDP 上のデータグラム（コネクションレス）の RPC を表すプロトコルシーケンス `ncadg_ip_udp` は、廃止されたプロトコルファミリーで、新しいアプリケーションでは使わないものとされています[[21]](#ch08-ref-21)。Windows Server 2025 の DC では `Get-NetUDPEndpoint -LocalPort 135` と `netstat -ano -p udp` の、メンバーサーバーでは `Get-NetUDPEndpoint -LocalPort 135` の結果がどちらも空で、135番を待ち受けるのは TCP だけです。UDP 135 を待ち受けるエンドポイントはありません。一方、クライアント側のプロトコルの一覧（`HKLM\Software\Microsoft\Rpc\ClientProtocols`）には、`ncacn_http`、`ncacn_ip_tcp`、`ncacn_np` と並んで `ncadg_ip_udp` も `rpcrt4.dll` の値として残っています。「Restrictions for Unauthenticated RPC Clients」（`RestrictRemoteClients`）を `Disabled` 以外にすると、コネクションレスのプロトコルを使う RPC 呼び出しは失敗します[[22]](#ch08-ref-22)。

<a id="ch08-settings-limits" name="ch08-settings-limits"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.2 バインディングとエンドポイントマッパー](#ch08-endpoint-binding)、[2.5 認証と通信の保護](#ch08-rpc-protection)、[2.7 ポートとファイアウォール](#ch08-firewall-ports)

RPC の通信条件は、エンドポイントマッパー、動的ポート範囲、各サービスの固定ポート設定、認証定数に分かれます。

| 項目・設定 | 値・設定先と適用条件 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| EPM のポート | TCP 135（名前付きパイプでは `\pipe\epmapper` 上で SMB の TCP 445）[[5]](#ch08-ref-5) | [2.2.2 エンドポイントマッパー（EPM）](#ch08-endpoint-binding-599400b)、[2.4.2 TCP、名前付きパイプ、HTTP](#ch08-transports-4601f9c) | [2.2.3](#ch08-screen-verify-08-01-a-section)、[4.6.1](#ch08-observe-rpc-1722-block) |
| 動的 TCP ポートの既定範囲 | Windows Server 2008 以降は `49152–65535`（16,384ポート）。Windows Server 2003 以前は `1025–5000`[[5]](#ch08-ref-5) | [2.7.1 動的ポートの範囲](#ch08-firewall-ports-109e1a4)、[3.3 バージョンによる違いと歴史的背景](#ch08-version-history) | [2.7.2](#ch08-screen-verify-08-04-section)、[4.6.2](#ch08-observe-dynamic-port-block) |
| 動的ポート範囲を狭める設定（`Rpc\Internet`） | `HKLM\Software\Microsoft\Rpc\Internet` の `Ports`（`REG_MULTI_SZ`）、`PortsInternetAvailable`（`REG_SZ`、`Y`）、`UseInternetPorts`（`REG_SZ`、`Y`）の3値を組で作る。既定では存在しない（Windows Server 2025 の DC とメンバーサーバーでもキーがない）。再起動で有効。誤りがあるとエラー `87`、Netlogon はイベント `5820` で終了[[15]](#ch08-ref-15) | [2.7.3 ポートの固定とファイアウォールの設計](#ch08-firewall-ports-b3bda5f) | [2.7.2](#ch08-screen-verify-08-04-section) |
| 動的ポート範囲の下限 | `Rpc\Internet` で狭めるときは、少なくとも `100` ポートを開けることが勧められています[[15]](#ch08-ref-15)。`netsh int ipv4 set dynamicport tcp` で動的ポート範囲を変更するときの最小は `255` ポートです[[25]](#ch08-ref-25)（狭すぎるとポート枯渇や EPM 登録失敗を招く） | [2.7.3 ポートの固定とファイアウォールの設計](#ch08-firewall-ports-b3bda5f) | [2.7.2](#ch08-screen-verify-08-04-section) |
| 名前付きパイプ RPC（`ncacn_np`）のポート | SMB の TCP 445[[5]](#ch08-ref-5) | [2.4.2 TCP、名前付きパイプ、HTTP](#ch08-transports-4601f9c) | [4.4.1](#ch08-observe-rpc-namedpipe-445-pktmon)、[2.4.3](#ch08-observe-fqdn-smb-kerberos-ticket) |
| RPC over HTTP（`ncacn_http`）のポート | TCP 593（HTTP 上の EPM）およびプロキシ構成に応じた HTTP/HTTPS（443 など）[[5]](#ch08-ref-5) | [2.4.2 TCP、名前付きパイプ、HTTP](#ch08-transports-4601f9c) | [2.2.3](#ch08-screen-verify-08-01-a-section) |
| AD DS（NTDS）の固定 RPC ポート | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` の `TCP/IP Port`（`REG_DWORD`）。OS の再起動で有効[[14]](#ch08-ref-14) | [2.7.3 ポートの固定とファイアウォールの設計](#ch08-firewall-ports-b3bda5f) | ― |
| Netlogon の固定 RPC ポート | `HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` の `DCTcpipPort`（`REG_DWORD`）。Netlogon サービスの再起動で有効。Netlogon の再起動でイベント `5809` を記録（一意な番号でも、`TCP/IP Port` と同じ番号でも記録される）[[14]](#ch08-ref-14) | [2.7.3 ポートの固定とファイアウォールの設計](#ch08-firewall-ports-b3bda5f) | [2.7.4](#ch08-observe-netlogon-static-port-epm) |
| RPC 認証サービス定数（主な値） | `RPC_C_AUTHN_GSS_NEGOTIATE`＝`9`（Simple and Protected GSS-API Negotiation Mechanism：SPNEGO）、`RPC_C_AUTHN_GSS_KERBEROS`＝`16`（Kerberos）、`RPC_C_AUTHN_WINNT`＝`10`（NTLM）、`RPC_C_AUTHN_GSS_SCHANNEL`＝`14`（Schannel：Secure Sockets Layer（SSL）と Transport Layer Security（TLS））[[9]](#ch08-ref-9)[[13]](#ch08-ref-13) | [2.5.1 SSPI と認証](#ch08-rpc-protection-43f2c68) | [4.5.1](#ch08-screen-verify-08-03-a-section) |
| MS-DRSR（AD DS 複製）の必須認証レベル | `RPC_C_AUTHN_LEVEL_PKT_PRIVACY`＝`6`（完全性の検証＋引数の暗号化が必須）[[7]](#ch08-ref-7)[[9]](#ch08-ref-9) | [2.5.2 認証レベルと保護](#ch08-rpc-protection-664f87a)、[2.6.1 複製のインターフェイス（MS-DRSR）](#ch08-ad-interfaces-4e65b41) | [4.5.1](#ch08-screen-verify-08-03-a-section) |
| EPM に関係するサービス | `RpcSs`（EPM と COM の Service Control Manager を兼ねる）[[5]](#ch08-ref-5)と `RpcEptMapper`（表示名 RPC Endpoint Mapper。RPC インターフェイスの識別子をエンドポイントに解決する）[[24]](#ch08-ref-24)。Windows Server 2025 の DC では、2つのサービスが同じ `svchost.exe` に載り、そのプロセスが TCP 135 を待ち受ける。どちらかの停止・無効は、Windows Update のエラー 0x800706D9（`EPT_S_NOT_REGISTERED`）の原因になる[[23]](#ch08-ref-23) | [2.2.2 エンドポイントマッパー（EPM）](#ch08-endpoint-binding-599400b) | [4.7.3](#ch08-diagnosis-39718ba) |
| 未認証の RPC クライアントの制限（`RestrictRemoteClients`） | 「Restrictions for Unauthenticated RPC Clients」。値は `Disabled`、`Authenticated`、`Authenticated without exceptions` の3つで、`Disabled` 以外が「有効」。サーバー向けのエディションの既定は `Disabled`（Windows Server 2025 の DC とメンバーサーバーでは、ポリシーの値を置く `HKLM\Software\Policies\Microsoft\Windows NT\Rpc` キー自体がない）。有効にすると匿名の遠隔呼び出しとコネクションレスの RPC 呼び出しが失敗し、EPM にも匿名では問い合わせられない。名前付きパイプ（`ncacn_np`）は対象外。変更は再起動で有効[[22]](#ch08-ref-22) | [3.3 バージョンによる違いと歴史的背景](#ch08-version-history) | ― |
| EPM への問い合わせの認証（`EnableAuthEpResolution`） | 「Enable RPC Endpoint Mapper Client Authentication」。既定は `Disabled`（問い合わせは匿名。Windows Server 2025 の DC とメンバーサーバーでは値がない）。有効にすると NTLM で認証し、NTLM をすべて拒否するポリシーとは併用できない。変更は再起動で有効[[22]](#ch08-ref-22) | [2.2.2 エンドポイントマッパー（EPM）](#ch08-endpoint-binding-599400b) | ― |
| データグラム RPC（`ncadg_ip_udp`） | 廃止されたプロトコルファミリーで、新しいアプリケーションでは使わない[[21]](#ch08-ref-21) | [3.3 バージョンによる違いと歴史的背景](#ch08-version-history) | ― |

<a id="ch08-hands-on" name="ch08-hands-on"></a>

## 4. 実機で確かめる：RPC の通信・保護と障害切り分け

<a id="ch08-ho-tools" name="ch08-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

Active Directory サイトとサービス（`dssite.msc`）と `repadmin` は AD DS の役割を入れた DC または RSAT を導入した管理端末で使えます。パケット解析（[4.3.1節](#ch08-screen-verify-08-02-a-section)・[4.5.1節](#ch08-screen-verify-08-03-a-section)）には `pktmon` と `tshark` を使います。

変更の影響と戻し方は、操作によって異なります。

| 操作・一時オブジェクト | 作成・使用する節 | 変わること | 戻し方と片付ける節 |
|---|---|---|---|
| `pktmon` フィルターと一時キャプチャファイル（`C:\cap\rpc.etl`・`$env:TEMP\rpc-445.etl`） | [4.3.1](#ch08-screen-verify-08-02-a-section)、[4.4.1](#ch08-observe-rpc-namedpipe-445-pktmon)、[4.5.1](#ch08-screen-verify-08-03-a-section) | 管理者権限で一時的なパケットフィルターとキャプチャを開始し、機密を含み得るパケットを記録します。 | 各節の末尾（[4.3.1](#ch08-screen-verify-08-02-a-section) で採取した `C:\cap\rpc.*` は[4.5.1](#ch08-screen-verify-08-03-a-section) の解析後）で `pktmon stop`・`pktmon filter remove` と一時ファイルの削除を行います。 |
| レジストリ値 `DCTcpipPort`（`Netlogon\Parameters`）と Netlogon サービスの再起動 | [2.7.4](#ch08-observe-netlogon-static-port-epm) | 固定 RPC ポートを設定し、Netlogon サービスを再起動します。 | 同じ[2.7.4](#ch08-observe-netlogon-static-port-epm) の末尾で `Remove-ItemProperty` により値を削除（または控えた元の値へ復元）し、`Restart-Service Netlogon` を実行します。 |
| 送信遮断ファイアウォール規則 `Block-RPC-EPM-135` | [4.6.1](#ch08-observe-rpc-1722-block) | メンバーサーバーから対象 DC の TCP 135（EPM）への送信を遮断します。 | 同じ[4.6.1](#ch08-observe-rpc-1722-block) の末尾で `Remove-NetFirewallRule` により削除し、`repadmin /showrepl` の復旧を確認します。 |
| 送信遮断ファイアウォール規則 `Block RPC Dynamic Ports` | [4.6.2](#ch08-observe-dynamic-port-block) | クライアント端末から対象 DC の動的ポート（49152–65535）への送信を遮断し、`DsBindWithCred` が失敗します。 | 同じ[4.6.2](#ch08-observe-dynamic-port-block) の末尾で `Remove-NetFirewallRule` により削除し、`repadmin /showrepl` の復旧を確認します。 |

<a id="ch08-ho-entry" name="ch08-ho-entry"></a>

### 4.2 管理ツールでの複製操作と RPC の待ち受け・確立ポートを確認する

Active Directory の管理ツールから DC 間の複製を実行すると、背後では、実行した側の DC が相手 DC の EPM（TCP 135）へ問い合わせたうえで、動的 TCP ポートへ接続し、Directory Replication Service（DRS）の RPC インターフェイスを呼び出します（[2.2節](#ch08-endpoint-binding)・[2.6.1節](#ch08-ad-interfaces-4e65b41)・[2.7節](#ch08-firewall-ports)）。

<a id="ch08-ho-entry-gui" name="ch08-ho-entry-gui"></a>

#### 4.2.1 Active Directory サイトとサービスで今すぐ複製を実行する

Active Directory サイトとサービス（`dssite.msc`）から接続オブジェクトを選んで手動複製を実行すると、管理ツールは接続オブジェクトの持ち主である複製を受け取る側の DC に DRS の RPC 呼び出し（`IDL_DRSReplicaSync`）を送り、その DC が複製元 DC から変更を取得します。Domain Admins または複製管理の権限を持つアカウントで次の手順を行います。

1. `dc01.ad.example.com` または RSAT を導入した管理端末で `dssite.msc` を開きます。
2. 左ペインで `Sites` → `Default-First-Site-Name` → `Servers` → `dc01` → `NTDS Settings` を展開します。
3. 右ペインに表示される `dc02` からの接続オブジェクト（`<automatically generated>`）を右クリックし、`Replicate Now`（今すぐ複製）を選びます。
4. `Active Directory Domain Services has replicated the connections.` のダイアログが表示されることを確かめて `OK` で閉じます。

<a id="ch08-screen-verify-08-10" name="ch08-screen-verify-08-10"></a>

![画面8-5 Active Directory サイトとサービスの NTDS Settings と Replicate Now 完了ダイアログ](../images/captures/VERIFY-08-10.png)

**画面8-5**　Active Directory サイトとサービスの NTDS Settings と Replicate Now 完了ダイアログ

[画面8-5](#ch08-screen-verify-08-10)は、`DC01` 上で `dssite.msc` を開き、`DC01` 配下の `NTDS Settings` から `DC02` の接続オブジェクトを選んで `Replicate Now` を実行した直後の状態です。

| 項目 | 画面の表示 | 読み方 |
|---|---|---|
| 左ペインの選択先 | `Sites` → `Default-First-Site-Name` → `Servers` → `DC01` → `NTDS Settings`（赤枠） | 複製を受け取る側（`DC01`）の `nTDSDSA` 配下を開いており、右ペインに `DC01` 宛ての受信接続オブジェクトが並びます。 |
| 右ペインの接続一覧 | `<automatically generated>`（`From Server`：`DC2022`・`DC02`・`DC03`、`Type`：`Connection`） | 選択中の `DC02`（同一サイト内）のほか、`DC2022` や別サイト `Osaka` の `DC03` からの受信接続が表示されています。 |
| 完了ダイアログ | `Replicate Now` / `Active Directory Domain Services has replicated the connections.`（赤枠） | `DC01` が `DC02` の EPM（TCP 135）へ DRS のエンドポイントを問い合わせたうえで動的 TCP ポートへ接続し、複製同期を完了した結果です。 |

<a id="ch08-ho-entry-cli" name="ch08-ho-entry-cli"></a>

#### 4.2.2 同じ複製確認をコマンドで行い TCP 135 と動的ポートの接続を見る

4.2.1節で `dssite.msc` から行った複製要求と結果の確認は、コマンドラインでは `repadmin /replicate` と `repadmin /showrepl` に当たります。実行とあわせて `Get-NetTCPConnection -State Established` で対象 DC との TCP 接続を確認すると、EPM（TCP 135）と動的ポート範囲（49152–65535）での接続を観測できます。

```powershell
# dc01.ad.example.com または管理端末上の管理者 PowerShell で実行する
repadmin /replicate dc01.ad.example.com dc02.ad.example.com DC=ad,DC=example,DC=com
repadmin /showrepl dc01.ad.example.com

# dc02.ad.example.com との間で確立している TCP 135 および動的ポート範囲の接続を確認する
$dc2Ip = (Resolve-DnsName dc02.ad.example.com -Type A).IPAddress
Get-NetTCPConnection -State Established -RemoteAddress $dc2Ip |
    Where-Object { $_.RemotePort -eq 135 -or ($_.RemotePort -ge 49152 -and $_.RemotePort -le 65535) } |
    Sort-Object RemotePort |
    Format-Table LocalAddress, LocalPort, RemoteAddress, RemotePort, State, OwningProcess -AutoSize
```

<a id="ch08-observe-endpoint-binding" name="ch08-observe-endpoint-binding"></a>

### 4.3 EPM への問い合わせと動的ポートへの接続を確認する

<a id="ch08-screen-verify-08-02-a-section" name="ch08-screen-verify-08-02-a-section"></a>

#### 4.3.1 EPM への問い合わせと動的ポートへの接続

`pktmon` で対象ドメインコントローラー（`dc01`）との通信を記録しながら `repadmin /showrepl` を実行し、TCP 135 の EPM への問い合わせと返された動的ポート（この例では `64174`）への接続が別の TCP セッションで行われること（[2.2.2節](#ch08-endpoint-binding-599400b)）を確かめます。実行には管理者権限が必要であり、取得後は `pktmon stop` と `pktmon filter remove` でキャプチャとフィルターを解除してください。作成した `C:\cap\rpc.pcapng` は後の[4.5.1節](#ch08-screen-verify-08-03-a-section)でも解析に使うので、解析が終わってから削除してください。本節だけを実行する場合は、[4.5.1節](#ch08-screen-verify-08-03-a-section)の末尾と同じ手順で、直後に `C:\cap\rpc.etl` と `C:\cap\rpc.pcapng` を削除してください。

コード内のポート番号 `64174` は[2.2.3節](#ch08-screen-verify-08-01-a-section)で調べた対象 DC の DRS 待ち受けポート番号に、`frame.number` の番号（`34`）は直前の `tshark` 一覧に現れた `Map response` のフレーム番号にそれぞれ置き換えてください。フレーム番号を指定せず、`-Y 'epm && dcerpc.pkt_type == 2'` のように種類で絞ることもできます。

```powershell
New-Item -ItemType Directory -Path 'C:\cap' -Force | Out-Null
$dcIp = (Resolve-DnsName dc01.ad.example.com -Type A).IPAddress
pktmon filter remove | Out-Null
pktmon filter add -i $dcIp
pktmon start --capture --comp nics --pkt-size 0 -f C:\cap\rpc.etl
repadmin /showrepl dc01.ad.example.com | Out-Null
pktmon stop
pktmon filter remove
pktmon etl2pcap C:\cap\rpc.etl -o C:\cap\rpc.pcapng

$env:Path += ';C:\Program Files\Wireshark'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
tshark -r C:\cap\rpc.pcapng -Y "(tcp.port==135 || tcp.port==64174) && ((tcp.flags.syn==1 && tcp.flags.ack==0) || epm || dcerpc)" -T fields -e frame.number -e tcp.srcport -e tcp.dstport -e _ws.col.Info
```

<a id="ch08-screen-verify-08-02-a" name="ch08-screen-verify-08-02-a"></a>

![画面8-6a 135番の EPM への問い合わせと、別の接続での動的ポート（64174）への接続](../images/captures/VERIFY-08-02-a.png)

**画面8-6a**　135番の EPM への問い合わせと、別の接続での動的ポート（64174）への接続

続いて、EPM の応答フレーム（この例ではフレーム34）の Floor 詳細と、動的ポート `64174` 宛ての `Bind`、および TCP 会話ごとのフレーム数・バイト数を確認します。

```powershell
tshark -r C:\cap\rpc.pcapng -Y 'frame.number==34' -V -O epm |
    Select-String 'Floor|UUID|TCP Port|IP:'
tshark -r C:\cap\rpc.pcapng -Y 'tcp.dstport==64174 && dcerpc.pkt_type==11' -T fields -e frame.number -e tcp.srcport -e tcp.dstport -e _ws.col.Info
tshark -r C:\cap\rpc.pcapng -q -z conv,tcp
```

<a id="ch08-screen-verify-08-02-b" name="ch08-screen-verify-08-02-b"></a>

![画面8-6b EPM の応答（Floor 4 のポート64174）と、そのポートへの Bind](../images/captures/VERIFY-08-02-b.png)

**画面8-6b**　EPM の応答（Floor 4 のポート64174）と、そのポートへの Bind

<a id="ch08-screen-verify-08-02-c" name="ch08-screen-verify-08-02-c"></a>

![画面8-6c TCP の会話ごとのフレーム数とバイト数](../images/captures/VERIFY-08-02-c.png)

**画面8-6c**　TCP の会話ごとのフレーム数とバイト数

`rpc.pcapng` を `tshark` で確認すると、EPM への問い合わせと本体の通信という2段階の通信がそのまま現れます。[画面8-6a](#ch08-screen-verify-08-02-a)は、135番か64174番との通信のうち、接続の開始（`SYN`）、EPM、DCE/RPC のパケットだけを、フレーム番号、送信元ポート、宛先ポート、概要の列で表示したものです。

| 画面 | 画面の表示 | 読み方 |
|---|---|---|
| [画面8-6a](#ch08-screen-verify-08-02-a) | クライアントの59623番から135番への接続（フレーム28）、EPM の `Bind` と `Bind_ack`、`Map request, DRSUAPI`、フレーム34 の `Map response, DRSUAPI`。直後に別の送信元ポート59624から64174番への接続（フレーム35）、DRSUAPI の `Bind`（フレーム38）、`DsBind`、`DsReplicaGetInfo request`（フレーム45） | 送信元ポートが違うので、EPM との通信と DRSUAPI の通信は別の接続です。 |
| [画面8-6b](#ch08-screen-verify-08-02-b) | フレーム34 の Floor 1 が `DRSUAPI (e3514235-4b06-11d1-ab04-00c04fc2dcd2)`、Floor 4 が `TCP Port: 64174`、Floor 5 が対象 DC の IPv4アドレス。64174番宛ての `Bind` はフレーム38 | クライアントは EPM が返したポートへ接続し直しています。このポートは[画面8-1b](#ch08-screen-verify-08-01-b)で EPM に登録されていた DRS の `ncacn_ip_tcp` のエンドポイントと同じです。 |
| [画面8-6c](#ch08-screen-verify-08-02-c) | 135番との会話（59623）は8フレーム1064バイト、64174番との会話（59624）は17フレーム19 kB。389番との3つの会話。最後の2行（135番と64192番）は4フレームだけの短い接続 | EPM との会話は短い問い合わせで終わり、呼び出しの本体は動的ポートとの会話で運ばれます。389番は `repadmin` が LDAP で読み取る部分です。最後の2行にデータのやり取りはありません。 |

[画面8-6a](#ch08-screen-verify-08-02-a)では、EPM の `Map request` には `32bit NDR`、DRSUAPI の `Alter_context` には `64bit NDR` と表示されています。同じ2台の間でも、インターフェイスごとに転送構文が交渉されています（[2.1.3節](#ch08-rpc-components-e827873)）。

<a id="ch08-observe-transports" name="ch08-observe-transports"></a>

### 4.4 名前付きパイプ（TCP 445）の通信を確認する

<a id="ch08-observe-rpc-namedpipe-445-pktmon" name="ch08-observe-rpc-namedpipe-445-pktmon"></a>

#### 4.4.1 セキュアチャネル照会時の TCP 445通信の有無を確認する

メンバーサーバー上で `pktmon` により TCP 445 を監視しながら `nltest /sc_query` を実行し、Netlogon セキュアチャネルの照会結果と SMB（TCP 445）パケットの有無（[2.4.2節](#ch08-transports-4601f9c)・[2.6.2節](#ch08-ad-interfaces-761319d)）を確かめます。確認コマンドの例は次のとおりです。実行には管理者権限が必要です。コード内の `finally` ブロックと末尾のとおり、終了時は一時キャプチャとフィルターを解除して一時ファイルを削除してください。

```powershell
$etl = "$env:TEMP\rpc-445.etl"
$txt = "$env:TEMP\rpc-445.txt"
pktmon filter remove | Out-Null
pktmon filter add -p 445 | Out-Null
pktmon start --capture --pkt-size 128 --file-name $etl | Out-Null
try {
    nltest /sc_query:ad.example.com | Select-Object -First 4
} finally {
    pktmon stop | Out-Null
    pktmon filter remove | Out-Null
}
pktmon etl2txt $etl --out $txt | Out-Null
Select-String -Path $txt -Pattern '[.]445[: ]' | Select-Object -First 8 | ForEach-Object { $_.Line.Trim() }
Remove-Item $etl, $txt -Force -ErrorAction SilentlyContinue
```

<a id="ch08-screen-verify-08-08" name="ch08-screen-verify-08-08"></a>

![画面8-7 nltest /sc_query 時の出力と TCP 445 パケット監視結果](../images/captures/VERIFY-08-08.png)

**画面8-7**　nltest /sc_query 時の出力と TCP 445 パケット監視結果

[画面8-7](#ch08-screen-verify-08-08)は、メンバーサーバーで `nltest /sc_query` を実行し、TCP 445 を `pktmon` で監視した結果です。

| 項目 | 画面の表示 | 読み方 |
|---|---|---|
| `nltest /sc_query` | `Authentication Service: Netlogon`、`Trusted DC Name \\DC01...`、`Status = 0 0x0 NERR_Success` | セキュアチャネルの照会は正常に終了しています。 |
| `pktmon`（TCP 445 で絞り込み） | 該当パケットが1行も出力されていない | この照会では SMB（TCP 445）の通信が起きていません。 |

ローカルで実行する `nltest /sc_query` はローカルの Netlogon サービスが保持する前回のセキュアチャネル状態を照会する操作であり、その場で DC への SMB（TCP 445）接続を発生させないためです。

DC との間でセキュアチャネルを再確立し、TCP 445 と動的 RPC ポートのどちらが使われるかを確かめるには、同じメンバーサーバーで `nltest /sc_reset:ad.example.com` を実行し、TCP 445 と対象 DC の IP アドレスの双方を `pktmon` で監視してください（[第29章 4.9.1節](29-trusts.md#ch29-observe-cross-domain-sc-445-pktmon)も参照）。

<a id="ch08-observe-rpc-protection" name="ch08-observe-rpc-protection"></a>

### 4.5 RPC の認証レベルとパケットの保護を確認する

<a id="ch08-screen-verify-08-03-a-section" name="ch08-screen-verify-08-03-a-section"></a>

#### 4.5.1 認証の種類（9）とレベル（6）を持つ DRSUAPI のパケット

[4.3.1節](#ch08-screen-verify-08-02-a-section)で取得した `C:\cap\rpc.pcapng` に対して、認証レベルのフィールドを持つ DCE/RPC パケットを抽出し、`auth_type` と `auth_level` の値、および暗号化されたスタブデータ（[2.5.2節](#ch08-rpc-protection-664f87a)）を確かめます。

```powershell
$env:Path += ';C:\Program Files\Wireshark'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
tshark -r C:\cap\rpc.pcapng -Y dcerpc.auth_level -T fields -e frame.number -e tcp.srcport -e tcp.dstport -e dcerpc.auth_type -e dcerpc.auth_level -e _ws.col.Info
```

<a id="ch08-screen-verify-08-03-a" name="ch08-screen-verify-08-03-a"></a>

![画面8-8a 認証の種類（9）とレベル（6）を持つ DRSUAPI のパケット](../images/captures/VERIFY-08-03-a.png)

**画面8-8a**　認証の種類（9）とレベル（6）を持つ DRSUAPI のパケット

[画面8-8a](#ch08-screen-verify-08-03-a)では、フレーム38から49 の `Bind`、`Bind_ack`、`Alter_context`、`Alter_context_resp`、`DsBind`、`DsReplicaGetInfo request` と、その応答の3つのフラグメント（`Response`）がすべて種類 `9`、レベル `6` となっています。要求だけでなく `Bind` の応答や `DsBind` も認証の情報を持っていることが分かります。135番の EPM とのやり取りはこの項目を持たないので、一覧に出ません。

続いて、`Bind`（この例ではフレーム38）と `DsReplicaGetInfo` の `Request`（フレーム45）を展開し、認証定数名と引数の暗号化状態を確認します。コード内の `frame.number` の番号（`38`・`45`）は、直前の `tshark` 一覧に現れた `Bind` と `DsReplicaGetInfo request` のフレーム番号に置き換えてください。フレーム番号を指定せず、`-Y 'dcerpc.auth_level && (dcerpc.pkt_type == 11 || dcerpc.pkt_type == 0)'` のように種類で絞ることもできます。解析が終わったら一時キャプチャファイルを削除してください。

```powershell
tshark -r C:\cap\rpc.pcapng -Y 'frame.number==38 || frame.number==45' -V -O dcerpc |
    Select-String 'Frame |Packet type:|Opnum:|Auth type:|Auth level:|Encrypted stub data'
Remove-Item 'C:\cap\rpc.etl', 'C:\cap\rpc.pcapng' -Force -ErrorAction SilentlyContinue
Remove-Item 'C:\cap' -Force -ErrorAction SilentlyContinue
```

<a id="ch08-screen-verify-08-03-b" name="ch08-screen-verify-08-03-b"></a>

![画面8-8b Bind と Request の認証レベル（Packet privacy）と暗号化された引数](../images/captures/VERIFY-08-03-b.png)

**画面8-8b**　Bind と Request の認証レベル（Packet privacy）と暗号化された引数

[画面8-8b](#ch08-screen-verify-08-03-b)は、フレーム38 の `Bind` とフレーム45 の `Request`（`Opnum: 19`、`DsReplicaGetInfo`）の詳細を `-V` で展開し、`Select-String` で必要な行に絞ったものです。

| フレーム | パケット | 画面の表示 | 読み方 |
|---|---|---|---|
| 38 | `Bind` | `Auth type: SPNEGO (9)`、`Auth level: Packet privacy (6)` | Negotiate による認証で、認証レベルは暗号化を含みます。 |
| 45 | `Request`（`Opnum: 19`、`DsReplicaGetInfo`） | `Auth type: SPNEGO (9)`、`Auth level: Packet privacy (6)`、引数は `Encrypted stub data` | 引数は暗号化されていて読めません。 |

Packet privacy は RPC_C_AUTHN_LEVEL_PKT_PRIVACY のことで、MS-DRSR が DC のクライアントに必須とする暗号化までの保護が、管理端末からの `repadmin` の呼び出しでも使われていることが分かります。`Auth type` の9 は Negotiate（RPC_C_AUTHN_GSS_NEGOTIATE）で、Kerberos と NTLM のどちらを使うかを交渉する方式であり、Kerberos を直接指定する RPC_C_AUTHN_GSS_KERBEROS（16）とは値が違います[[13]](#ch08-ref-13)。認証レベルはサービスごとに決まるので、ほかの RPC サービスでは異なる値になり得ます。

<a id="ch08-observe-firewall-ports" name="ch08-observe-firewall-ports"></a>

### 4.6 TCP 135 と動的ポートの遮断による失敗箇所の違いを確認する

<a id="ch08-observe-rpc-1722-block" name="ch08-observe-rpc-1722-block"></a>

#### 4.6.1 TCP 135 の送信遮断時の失敗と規則解除後の復旧を確認する

メンバーサーバー上で宛先ドメインコントローラー（`dc02`）の TCP 135（EPM、[2.2.2節](#ch08-endpoint-binding-599400b)）への送信を一時的に遮断したときに `repadmin /showrepl` がどの呼び出しで失敗するかと（[4.7.1節](#ch08-diagnosis-5d8b293)）、規則を削除した後に `DsReplicaGetInfo` まで復旧することを確かめます。確認コマンドの例は次のとおりです。

> [!WARNING]
> 対象 DC の TCP 135 を遮断すると、その端末から対象 DC への動的 RPC エンドポイント解決がすべて失敗します。隔離された検証用メンバーサーバーに限定して管理者権限で実行し、確認後は追加した規則を即座に削除して復旧を確かめてください。

```powershell
$dc2Ip = (Resolve-DnsName dc02.ad.example.com -Type A).IPAddress
New-NetFirewallRule -DisplayName 'Block-RPC-EPM-135' -Direction Outbound -RemoteAddress $dc2Ip -Protocol TCP -RemotePort 135 -Action Block | Out-Null
repadmin /showrepl dc02.ad.example.com 2>&1 |
    Select-String '1722|error|failed|unavailable' |
    Select-Object -First 6
Remove-NetFirewallRule -DisplayName 'Block-RPC-EPM-135'
repadmin /showrepl dc02.ad.example.com |
    Select-String 'Last attempt' |
    Select-Object -First 3
```

<a id="ch08-screen-verify-08-06" name="ch08-screen-verify-08-06"></a>

![画面8-9 一時ファイアウォール規則による TCP 135 送信遮断時の status 5 と解除後の showrepl 出力](../images/captures/VERIFY-08-06.png)

**画面8-9**　一時ファイアウォール規則による TCP 135 送信遮断時の status 5 と解除後の showrepl 出力

[画面8-9](#ch08-screen-verify-08-06)の上段では、送信側のローカルファイアウォールで宛先 TCP 135 を `Block` にした状態で `repadmin /showrepl` を実行すると、[4.6.2節](#ch08-observe-dynamic-port-block)で動的ポートへの送信をローカルで遮断したときと同じく、`DsBindWithCred` が `status 5 (0x5)` で失敗しています。送信元ホスト自身のファイアウォールで遮断したときは、ネットワーク経路や相手側での遮断でよく見られる `1722 (RPC server is unavailable)` ではなく `5` が返ります。下段では、規則を削除した直後の `repadmin /showrepl` が `dc02` の `Last attempt` 行を返しており、EPM と DRS への RPC 通信が復旧して `dc02` の受信履歴（過去の別パートナーからの試行結果 `result 1722 (0x6ba)` を含む一覧）を取得できています。

**TCP 135遮断のオン／オフで変わる動作**

| TCP 135遮断規則の状態 | EPM 問い合わせの成否 | `repadmin /showrepl` の結果 |
|---|---|---|
| オン（送信側ローカルで遮断） | 送信側で遮断され、接続が成立しない | `DsBindWithCred` が `status 5`（Access is denied）で失敗する |
| オン（途中経路や相手側で遮断） | TCP 135 への接続がタイムアウト／拒否される | `1722 (0x6ba): The RPC server is unavailable.` で失敗する |
| オフ（規則を削除して復旧） | EPM が DRS の動的ポートを返し接続成功 | `Last attempt` を含む複製状態一覧が正常に返る |

<a id="ch08-observe-dynamic-port-block" name="ch08-observe-dynamic-port-block"></a>

#### 4.6.2 動的ポートの送信遮断と規則解除後の復旧を確認する

クライアントから DC（`dc01`）への動的ポートの送信を一時的に遮断した場合に、TCP 135（EPM）と動的ポートへの疎通および `repadmin /showrepl` の結果がどう変わるかを確かめます。

> [!WARNING]
> ファイアウォール規則の追加は、その端末から対象 DC への動的ポート通信をすべて遮断します。隔離された検証用クライアントに限定して管理者権限で実行し、確認後は追加した規則（`Block RPC Dynamic Ports`）を確実に削除して、元の RPC 呼び出しが成功することを確かめてください。

まず基準の出力を確認し、対象 DC の動的ポート範囲への送信を遮断する規則を追加します。

```powershell
repadmin /showrepl dc01.ad.example.com | Select-Object -First 17
$ip = (Resolve-DnsName dc01.ad.example.com -Type A).IPAddress; $ip
New-NetFirewallRule -DisplayName 'Block RPC Dynamic Ports' -Direction Outbound -Protocol TCP -RemoteAddress $ip -RemotePort 49152-65535 -Action Block |
    Select-Object DisplayName, Direction, Action, Enabled
```

<a id="ch08-screen-verify-08-05-a" name="ch08-screen-verify-08-05-a"></a>

![画面8-10a 基準の出力と動的ポートを遮断する規則](../images/captures/VERIFY-08-05-a.png)

**画面8-10a**　基準の出力と動的ポートを遮断する規則

次に、規則が有効な状態で EPM（135番）と DRS の待ち受けポート（64174番）への到達性、および `repadmin /showrepl` の結果を確認します。

```powershell
Test-NetConnection dc01.ad.example.com -Port 135 | Select-Object ComputerName, RemotePort, TcpTestSucceeded
Test-NetConnection dc01.ad.example.com -Port 64174 | Select-Object ComputerName, RemotePort, TcpTestSucceeded
repadmin /showrepl dc01.ad.example.com | Select-Object -First 17
```

<a id="ch08-screen-verify-08-05-b" name="ch08-screen-verify-08-05-b"></a>

![画面8-10b 135番には届くが動的ポートには届かず、status 5 で失敗する](../images/captures/VERIFY-08-05-b.png)

**画面8-10b**　135番には届くが動的ポートには届かず、status 5 で失敗する

`TcpTestSucceeded` はポート135 で `True` ですが、64174 では `False` になります。64174 はこの DC で DRS がサービス起動時に登録した待ち受け用の動的ポート（サービスの起動ごとに変わり得る値）であるため、手元の環境で確かめるときは、[4.3節](#ch08-observe-endpoint-binding)で調べた DRS の待ち受けポート番号に置き換えてください。

続いて、追加した送信遮断規則を削除し、規則が残っていないことと `repadmin /showrepl` が復旧することを確認します。

```powershell
Remove-NetFirewallRule -DisplayName 'Block RPC Dynamic Ports'
Get-NetFirewallRule -DisplayName 'Block RPC Dynamic Ports' -ErrorAction SilentlyContinue |
    Measure-Object |
    Select-Object Count
repadmin /showrepl dc01.ad.example.com | Select-Object -First 17
```

<a id="ch08-screen-verify-08-05-c" name="ch08-screen-verify-08-05-c"></a>

![画面8-10c 規則を削除した後の出力](../images/captures/VERIFY-08-05-c.png)

**画面8-10c**　規則を削除した後の出力

[画面8-10a](#ch08-screen-verify-08-05-a)から[画面8-10c](#ch08-screen-verify-08-05-c)は、クライアントから `repadmin /showrepl dc01.ad.example.com` を実行し、動的ポートの遮断前後で出力を比べたものです。出力の最初には、サイトと DC の名前、`DSA Options`、`DSA object GUID` などのヘッダーが表示され、その後に複製の相手の情報が続きます。

| 画面 | 状態 | 画面の表示 | 読み方 |
|---|---|---|---|
| [画面8-10a](#ch08-screen-verify-08-05-a) | 基準 | `INBOUND NEIGHBORS` とドメイン NC の見出しまでエラーなしで表示される。続けて `New-NetFirewallRule` で、クライアントから対象 DC の TCP 49152–65535 への送信を遮断する規則を作る | 遮断前の正常な出力です。 |
| [画面8-10b](#ch08-screen-verify-08-05-b) | 規則あり | ポート135 の `TcpTestSucceeded` は `True`。EPM が返した DRS のポート64174（[画面8-6a](#ch08-screen-verify-08-02-a)）は `WARNING: TCP connect to (... : 64174) failed` と表示されて `False`。`repadmin /showrepl` はヘッダーの直後で `DsBindWithCred ... failed with status 5 (0x5): Access is denied.` となって止まる | EPM には届きますが、動的ポートへは届きません。 |

`DsBindWithCred` は DC との RPC セッションを始める呼び出しであり[[17]](#ch08-ref-17)、EPM が返した動的ポートへ接続できないため、この最初の段階で失敗しています。ヘッダーは遮断の影響を受けずに表示されているので、動的ポートの RPC を使わずに（[画面8-6c](#ch08-screen-verify-08-02-c)の LDAP で）読まれていることも分かります。エラーが1722 ではなく5（Access is denied）になるのは、この例ではクライアント自身のファイアウォールが送信を止めた場合の結果です。RPC は下位の層の失敗を RPC のエラーとして返します[[10]](#ch08-ref-10)。

[画面8-10c](#ch08-screen-verify-08-05-c)は規則を削除した後で（`Count` は `0`）、`INBOUND NEIGHBORS` まで表示されて基準と同じに戻っています。遮断した規則を削除すれば元の状態に戻るので、ファイアウォール全体を無効にする必要はありません。

<a id="ch08-diagnosis" name="ch08-diagnosis"></a>

### 4.7 RPC 呼び出しが失敗する段階を確認する

ここまでに見た段階（名前解決、EPM、動的ポートへの接続、インターフェイスのバインド、認証、メソッドの処理）は、そのまま障害を切り分ける順序になります。エラー番号だけでは止まった段階を一意に決められないため、呼び出しの段階と動的ポート遮断・権限不足の挙動を突き合わせて原因を絞り込みます。

<a id="ch08-diagnosis-5d8b293" name="ch08-diagnosis-5d8b293"></a>

#### 4.7.1 処理の段階による障害の分類

RPC の呼び出しは、次の6つの段階を順に進みます。どの段階で止まったかによって、調べる場所が変わります。

1. 相手名の解決（名前から正しい IP アドレスを得る）
2. 必要なトランスポートの EPM または既知エンドポイントへの到達
3. 目的の UUID とバージョンに対応するエンドポイントの解決
4. 返されたサービスのエンドポイントへの接続
5. インターフェイスのバインドと転送構文の交渉
6. 認証・認可とメソッド処理の実行

これら6つの段階と、各段階で止まったときに現れる症状の例を[図8-10](#figure-08-rpc-10)に示します。

<a id="figure-08-rpc-10" name="figure-08-rpc-10"></a>

![図8-10 RPC の呼び出しが止まる段階と症状](../images/08-rpc-10.png)

**図8-10**　RPC の呼び出しが止まる段階と症状

[図8-10](#figure-08-rpc-10)に整理した6つの段階を RPC の呼び出しは順に進むため、観測した症状がどの段階の失敗に当てはまるかをたどれば確認箇所を絞り込めます。なお、段階2 と段階3 はいずれも TCP 135番が関わる失敗ですが、段階2 は TCP 接続自体が成立しない状態であるのに対し、段階3は135番へ接続できたうえで EPM が目的の UUID を見つけられない状態です。

「RPC server is unavailable」（1722）は広い症状を示し、必ず RpcSs サービスを再起動すれば直るという意味ではありません。RPC はネットワークのトランスポートとアプリケーションのプロトコルの間の層であり、下位の層の失敗を RPC のエラーに置き換えて返します[[10]](#ch08-ref-10)。そのため、名前解決、ポート遮断、サービス停止、登録不整合などを分けて調べる必要があります。一方、1753（There are no more endpoints available from the endpoint mapper）は、135番の EPM には届いたものの、目的のインターフェイスが登録されていなかったことを示します。135番や動的ポートへの到達の失敗では起きません[[11]](#ch08-ref-11)。アクセス拒否なら、接続到達だけの問題とは違い、認証とサービス権限を調べます。ただし、[4.6.2節](#ch08-observe-dynamic-port-block)の[画面8-10b](#ch08-screen-verify-08-05-b)のように、遮断の場所によっては到達の失敗もアクセス拒否として返るので、エラー番号だけで段階を決めつけず、どの呼び出しまで進んだかを合わせて確かめる必要があります。

管理端末の PowerShell で、名前解決（段階1）、TCP 135到達性（段階2）、および DC への DRS RPC 呼び出し（段階3〜6）を順に切り分ける確認コマンドの例は次のとおりです。

```powershell
Resolve-DnsName dc01.ad.example.com -Type A
Test-NetConnection dc01.ad.example.com -Port 135
repadmin /showrepl dc01.ad.example.com /errorsonly
```

<a id="ch08-diagnosis-b7d18dc" name="ch08-diagnosis-b7d18dc"></a>

#### 4.7.2 例：標準ユーザーでの権限不足と動的ポート遮断の比較

複製監視の権限を持たない標準ユーザーの PowerShell で `repadmin /showrepl` を実行し、[4.6.2節](#ch08-observe-dynamic-port-block)の動的ポート遮断とどの呼び出しで止まるかを比較します。

```powershell
whoami
repadmin /showrepl dc01.ad.example.com | Select-Object -First 14
repadmin /showrepl dc01.ad.example.com | Select-Object -Last 8
```

<a id="ch08-screen-verify-08-05-d" name="ch08-screen-verify-08-05-d"></a>

![画面8-11 標準ユーザーでの失敗（status 8453）](../images/captures/VERIFY-08-05-d.png)

**画面8-11**　標準ユーザーでの失敗（status 8453）

[画面8-11](#ch08-screen-verify-08-05-d)は、管理者ではない標準ユーザー（先頭の `whoami` の結果）で実行した場合です。今度は `INBOUND NEIGHBORS` まで表示され、出力の末尾は `DsReplicaGetInfo() failed with status 8453 (0x2105): Replication access was denied.` になります。`DsBindWithCred` は成功して RPC の接続と認証は通っており、複製の状態を読むメソッドの段階で、AD DS 自身の権限の確認によって拒否されたことが分かります。複製の監視データの読み取りは、Monitor Active Directory Replication（DS-Replication-Monitor-Topology）のような拡張権限で許されます[[16]](#ch08-ref-16)。

4.6.2節の[画面8-10a](#ch08-screen-verify-08-05-a)〜[画面8-10c](#ch08-screen-verify-08-05-c)と[画面8-11](#ch08-screen-verify-08-05-d)の3つの状態を並べると、クライアント側で送信を遮断した失敗はアクセス拒否（5）として、権限の不足は AD DS 固有の8453 として現れており、エラーの番号だけでは段階を決められないことが分かります。どこで止まったかは、ヘッダーの後のどの呼び出し（`DsBindWithCred` か `DsReplicaGetInfo` か）が、どのエラーで失敗したかを確認します。これら3つの状態でどこで止まるかの違いを[図8-11](#figure-08-rpc-11)で比較します。

<a id="figure-08-rpc-11" name="figure-08-rpc-11"></a>

![図8-11 動的ポートの遮断と権限の不足の違い](../images/08-rpc-11.png)

**図8-11**　動的ポートの遮断と権限の不足の違い

[図8-11](#figure-08-rpc-11)のとおり、基準となる正常実行、動的ポートを遮断した場合、標準ユーザーで実行した場合では、進んだ範囲・止まった呼び出し・エラーの3点がはっきり分かれます。基準では `INBOUND NEIGHBORS` までエラーなく完了します。動的ポートを遮断すると 135番には届いても 64174番へ届かず、`DsBindWithCred` が status 5 で止まります。一方、標準ユーザーでは RPC の接続と認証まで通過したうえで `DsReplicaGetInfo` が status 8453 で拒否されます。エラー番号だけでなくどの呼び出しで止まったかを照合することで、到達不能と権限不足を切り分けられます。

**ファイアウォール遮断と権限の有無で変わる結果**

| 状態（オン／オフ） | TCP 135（EPM） | 動的ポート（例：`64174`） | `repadmin /showrepl` の結果 | 止まった段階 |
|---|---|---|---|---|
| 遮断規則オフ＋管理者権限（[画面8-10a](#ch08-screen-verify-08-05-a)／[画面8-10c](#ch08-screen-verify-08-05-c)） | 成功（`True`） | 成功（`True`） | `INBOUND NEIGHBORS` まで正常表示 | なし（成功） |
| 動的ポート遮断オン＋管理者権限（[画面8-10b](#ch08-screen-verify-08-05-b)） | 成功（`True`） | 失敗（`False`） | `DsBindWithCred` が `status 5`（Access is denied）で失敗 | 動的ポートへの接続 |
| 遮断規則オフ＋標準ユーザー（[画面8-11](#ch08-screen-verify-08-05-d)） | 成功（`True`） | 成功（`True`） | `DsReplicaGetInfo` が `status 8453`（Replication access was denied）で失敗 | AD DS 側の権限確認 |

<a id="ch08-diagnosis-39718ba" name="ch08-diagnosis-39718ba"></a>

#### 4.7.3 診断で確認するときの注意点

確認できた成功は、どの段階の成功なのかを分けて記録してください。TCP 135 に接続できても、EPM に届いたことを示すだけです。実エンドポイントに対する接続成功だけでも、対象 UUID のメソッド成功は保証しません。さらにメソッド成功と、AD DS で新しい属性が採用されたことは別です。[画面8-10b](#ch08-screen-verify-08-05-b)でも、`Test-NetConnection` は135番で成功していますが、その後の呼び出しは失敗しています。

管理端末からの疎通と、実際に RPC クライアントになる DC からの疎通は異なる場合があります。ファイアウォールの規則、DNS の結果、IPv6 の使用、複数アドレス、認証に使う主体が、端末と DC で違いうるからです。別名や IP へ置き換えて診断したときは、Kerberos の条件が変わる可能性（[2.5.1節](#ch08-rpc-protection-43f2c68)）も記録しておいてください。

サービスを再起動する操作は、進行中の呼び出し、状態、他利用者へ影響します。そのため、診断中に無条件で実行せず、まずネットワークトレース、サービスの待ち受け、エンドポイント登録、アプリログ、DC の複製状態などを確認して照合してください。

RPC 引数と認証情報を含むトレースは機密情報を含み得るため、保存場所、閲覧者、保存期間を限定してください。ポートの変更、範囲の制限、サービスの再起動、更新を伴うメソッドの実行は、ここで取り上げた確認やパケット取得とは別の変更作業なので、影響を見積もってから実施してください。

書き込み可能 DC（例では `dc01`）上の管理者 PowerShell で、サービスを再起動する前に RPC 関連サービス（`RpcSs` と `RpcEptMapper`、[2.2.2節](#ch08-endpoint-binding-599400b)）・動的ポート範囲・`lsass` の待ち受けポートを採取する確認コマンドの例は次のとおりです。

```powershell
Get-Service RpcSs, RpcEptMapper, NTDS
netsh int ipv4 show dynamicport tcp
$lsassPid = (Get-Process lsass).Id
Get-NetTCPConnection -State Listen -OwningProcess $lsassPid |
  Sort-Object LocalPort | Format-Table LocalAddress, LocalPort -AutoSize
```

<a id="ch08-summary" name="ch08-summary"></a>

## まとめ

RPC は、IDL で定義したインターフェイスとスタブによる変換、EPM による動的ポート解決、SSPI による認証と保護によって、Active Directory の複製や管理サービスに共通の遠隔呼び出し基盤を提供しています。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| RPC は別プロセス間の手続きと引数をどう受け渡しているか | IDL でインターフェイス（UUID とバージョン）を定義し、クライアントとサーバーのスタブが引数を NDR へ変換し、ランタイムがバインディングに従って相手へ届けます | [2.1 RPC の役割と構成要素](#ch08-rpc-components) |
| TCP 135だけを許可しても RPC の呼び出しが成功しないのはなぜか | 135番の EPM が返すのはサービスが待ち受ける動的ポートであり、呼び出し本体はそのポートへの別の接続で行うためです（既定の動的ポート範囲は49152–65535） | [2.2 バインディングとエンドポイントマッパー](#ch08-endpoint-binding)、[2.3 1回の呼び出しの流れ](#ch08-call-flow) |
| 名前付きパイプ上の RPC はどのポートを使うか | SMB の TCP 445 です。名前付きパイプでは、EPM も `\pipe\epmapper` 上の TCP 445 を使います | [2.4 呼び出しを運ぶトランスポート](#ch08-transports) |
| 認証された RPC は引数の暗号化まで保証するか | 保証しません。`PKT_INTEGRITY` は改ざん検知まで、`PKT_PRIVACY` は暗号化までを含みます。AD DS 複製の MS-DRSR は DC クライアントに `PKT_PRIVACY` を必須としています | [2.5 認証と通信の保護](#ch08-rpc-protection) |
| Netlogon のポートを固定しても AD DS の RPC ポートは固定されないのはなぜか | AD DS（`TCP/IP Port`）と Netlogon（`DCTcpipPort`）は別のレジストリ値であり、クライアントは SAM・LSA・DRS のインターフェイスも使うため、それぞれを設定してポートを開ける必要があるからです | [2.6 AD DS が使う RPC インターフェイス](#ch08-ad-interfaces)、[2.7 ポートとファイアウォール](#ch08-firewall-ports) |
| AD の通信はすべて RPC か | 違います。DNS の通常照会は DNS プロトコル、時刻同期は NTP、AD の一般検索は LDAP を使い、管理操作の一部に RPC があっても通常通信が RPC に置き換わるわけではありません | [2.6 AD DS が使う RPC インターフェイス](#ch08-ad-interfaces) |
| エラー番号だけで RPC 呼び出しが止まった段階を決められないのはなぜか | RPC は下位層の失敗を RPC エラーとして返すためです（例：送信遮断が status 5、権限不足が status 8453）。どの呼び出しで止まったかまで確かめます | [4.7 RPC 呼び出しが失敗する段階を確認する](#ch08-diagnosis) |

<a id="ch08-related" name="ch08-related"></a>

関係する章は次のとおりです。

- RPC 接続先の名前解決：[第6章](06-dns.md#ch06-overview)
- Kerberos 認証の前提となる時刻同期：[第7章](07-windows-time.md#ch07-overview)
- ファイアウォールやネットワーク境界での DNS・[Windows Time](../GLOSSARY.md#term-w32time)・RPC・LDAP・Kerberos などの通信の制御：[第9章](09-network-firewall-architecture.md#ch09-overview)
- ディレクトリ複製と [SYSVOL](../GLOSSARY.md#term-sysvol) 複製の全体像：[第10章](10-replication-overview.md#ch10-overview)
- DC 間で変更を取得し、競合を解決する複製モデル：[第11章](11-replication-model.md#ch11-overview)
- 複製の相手とサイト間トポロジーを決める仕組み：[第12章](12-replication-topology.md#ch12-overview)
- Netlogon のセキュアチャネルと[信頼関係](../GLOSSARY.md#term-ad-trust)：[第29章](29-trusts.md#ch29-overview)
- RPC の認証と通信保護に使う Kerberos チケットと SPN：[第31章](31-kerberos.md#ch31-overview)
- ログオン時の DC とのやり取り：[第33章](33-interactive-logon.md#ch33-online-domain-logon)
- MS-LSAT による名前と SID の変換と SID 構造：[第36章](36-security-identifiers.md#ch36-overview)
- 症状から名前解決、認証、複製などを切り分ける順序：[第70章](70-troubleshooting-diagnostics.md#ch70-overview)

<a id="ch08-references" name="ch08-references"></a>

## 参考資料

- [1] <a id="ch08-ref-1" name="ch08-ref-1"></a>How RPC Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc738291(v=ws.10)
- [2] <a id="ch08-ref-2" name="ch08-ref-2"></a>Win32 RPC: How RPC Works。https://learn.microsoft.com/en-us/windows/win32/rpc/how-rpc-works
- [3] <a id="ch08-ref-3" name="ch08-ref-3"></a>MS-RPCE: Overview。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rpce/fb1ee8ad-3d98-4a17-a4d6-3d1693626410
- [4] <a id="ch08-ref-4" name="ch08-ref-4"></a>MS-RPCE: Registering a Dynamic Endpoint with Endpoint Mapper。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rpce/ff7e452a-8d7e-447f-affc-67dc43cf7a61
- [5] <a id="ch08-ref-5" name="ch08-ref-5"></a>Service overview and network port requirements for Windows。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [6] <a id="ch08-ref-6" name="ch08-ref-6"></a>Security (RPC)。https://learn.microsoft.com/en-us/windows/win32/rpc/security
- [7] <a id="ch08-ref-7" name="ch08-ref-7"></a>Authentication-Level Constants。https://learn.microsoft.com/en-us/windows/win32/rpc/authentication-level-constants
- [8] <a id="ch08-ref-8" name="ch08-ref-8"></a>MS-DRSR: IDL_DRSGetNCChanges。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-drsr/b63730ac-614c-431c-9501-28d6aca91894
- [9] <a id="ch08-ref-9" name="ch08-ref-9"></a>MS-DRSR: Security Provider。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-drsr/2fe42873-129f-4f10-a0fa-2e2360fe6ce9
- [10] <a id="ch08-ref-10" name="ch08-ref-10"></a>Troubleshoot common Active Directory replication errors。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/common-active-directory-replication-errors
- [11] <a id="ch08-ref-11" name="ch08-ref-11"></a>Active Directory Replication Error 1753: There are no more endpoints available from the endpoint mapper。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/replication-error-1753
- [12] <a id="ch08-ref-12" name="ch08-ref-12"></a>RpcEpRegister function (rpcdce.h)。https://learn.microsoft.com/en-us/windows/win32/api/rpcdce/nf-rpcdce-rpcepregister
- [13] <a id="ch08-ref-13" name="ch08-ref-13"></a>Authentication-Service Constants。https://learn.microsoft.com/en-us/windows/win32/rpc/authentication-service-constants
- [14] <a id="ch08-ref-14" name="ch08-ref-14"></a>How to restrict Active Directory RPC traffic to a specific port。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/restrict-ad-rpc-traffic-to-specific-port
- [15] <a id="ch08-ref-15" name="ch08-ref-15"></a>How to configure RPC dynamic port allocation to work with firewalls。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/configure-rpc-dynamic-port-allocation-with-firewalls
- [16] <a id="ch08-ref-16" name="ch08-ref-16"></a>DS-Replication-Monitor-Topology extended right。https://learn.microsoft.com/en-us/windows/win32/adschema/r-ds-replication-monitor-topology
- [17] <a id="ch08-ref-17" name="ch08-ref-17"></a>Domain Controller and Replication Management Functions。https://learn.microsoft.com/en-us/windows/win32/ad/dc-and-replication-management-functions
- [18] <a id="ch08-ref-18" name="ch08-ref-18"></a>MS-NRPC: Netlogon Remote Protocol。https://learn.microsoft.com/en-us/openspecs/windows_protocols/MS-NRPC/ff8f970f-3e37-40f7-bd4b-af7336e4792f
- [19] <a id="ch08-ref-19" name="ch08-ref-19"></a>MS-LSAT: Local Security Authority (Translation Methods) Remote Protocol。https://learn.microsoft.com/en-us/openspecs/windows_protocols/MS-LSAT/1ba21e6f-d8a9-462c-9153-4375f2020894
- [20] <a id="ch08-ref-20" name="ch08-ref-20"></a>What's new in Windows Server 2025（LSA Name/SID Lookups）。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [21] <a id="ch08-ref-21" name="ch08-ref-21"></a>ncadg_ip_udp attribute。https://learn.microsoft.com/en-us/windows/win32/midl/ncadg-ip-udp
- [22] <a id="ch08-ref-22" name="ch08-ref-22"></a>RPC Interface Restriction。https://learn.microsoft.com/en-us/windows-server/security/rpc-interface-restrict
- [23] <a id="ch08-ref-23" name="ch08-ref-23"></a>Troubleshoot Windows Update error 0x800706D9。https://learn.microsoft.com/en-us/troubleshoot/windows-client/installing-updates-features-roles/troubleshoot-windows-update-error-0x800706d9
- [24] <a id="ch08-ref-24" name="ch08-ref-24"></a>Guidance on disabling system services on Windows Server 2016 with Desktop Experience（RPC Endpoint Mapper）。https://learn.microsoft.com/en-us/windows-server/security/windows-services/security-guidelines-for-disabling-system-services-in-windows-server
- [25] <a id="ch08-ref-25" name="ch08-ref-25"></a>The default dynamic port range for TCP/IP has changed since Windows Vista and in Windows Server 2008。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/default-dynamic-port-range-tcpip-chang

[前の章：第7章](07-windows-time.md)｜[目次](../README.md#章一覧)｜[次の章：第9章](09-network-firewall-architecture.md)
