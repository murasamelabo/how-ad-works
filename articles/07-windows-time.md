# Windows Time サービスの仕組み

[前の章：第6章](06-dns.md)｜[目次](../README.md#章一覧)｜[次の章：第8章](08-rpc.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 です。Windows Server 2016、2019、2022 と Windows クライアントにも共通する動作、およびバージョンによる違いを扱います。

<a id="ch07-key-points" name="ch07-key-points"></a>

**この章のキーポイント**

- Active Directory（AD）では [Kerberos](../GLOSSARY.md#term-kerberos) 認証や複製の競合解決で全コンピューターの時刻の一貫性が必要です。[Windows Time サービス](../GLOSSARY.md#term-w32time)（W32Time）は、個別設定を不要にするドメイン階層（`NT5DS`）と [Netlogon](../GLOSSARY.md#term-netlogon) セッション鍵による認証付き [Network Time Protocol](../GLOSSARY.md#term-ntp)（NTP）を使います。
- W32Time は NTP のやり取りから通信の遅延と時計のずれを見積もり、採用した測定値に従って時計を補正します。
- ドメインメンバーが通常使う時刻源は[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）です。既定のドメイン階層を上流へたどると、[フォレスト](../GLOSSARY.md#term-forest)ルートドメインのプライマリドメインコントローラー（[PDC](../GLOSSARY.md#term-pdc-emulator)）エミュレーターに行き着きます。
- ドメイン内で時刻がそろっていることと、協定世界時（UTC）に対して正確なことは別です。高精度の同期には、上流の時刻源から対象の機器までの経路全体が条件を満たす必要があります。

**目次**

- [1. 概要：Windows Time サービスとは何か、ドメイン時刻階層と認証付き NTP のメリット](#ch07-overview)
  - [1.1 Windows Time サービスとは何か](#ch07-overview-a986d61)
  - [1.2 ドメイン時刻階層と認証付き NTP のメリット](#ch07-overview-0532c86)
  - [1.3 全体像](#ch07-overview-57a40cc)
- [2. 基本：Windows Time サービスを成り立たせる仕組み](#ch07-basics)
  - [2.1 Windows Time サービスの目的と AD での役割](#ch07-time-in-ad)
  - [2.2 W32Time の構成要素とプロトコル](#ch07-w32time-components)
  - [2.3 時刻の測定と時計の補正](#ch07-clock-discipline)
  - [2.4 ドメインの時刻の階層](#ch07-domain-hierarchy)
  - [2.5 時刻の通信と認証](#ch07-time-authentication)
  - [2.6 時刻源と同期の構成](#ch07-source-configuration)
  - [2.7 状態の確認に使う値とコマンド](#ch07-observations)
- [3. 詳細：高精度時刻同期の条件とパラメータ](#ch07-details)
  - [3.1 高精度の時刻と仮想化](#ch07-precision-virtualization)
  - [3.2 偏差と遅延の計算例](#ch07-clock-discipline-8e513cb)
  - [3.3 設定値・既定値・上限の一覧](#ch07-settings-limits)
- [4. 実機で確かめる：時刻同期の動作と設定による違い](#ch07-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch07-ho-tools)
  - [4.2 往復遅延と時計のずれを確認する](#ch07-observe-clock-discipline)
  - [4.3 ドメインの時刻階層と再探索・親子 PDC 同期を確認する](#ch07-observe-domain-hierarchy)
  - [4.4 時刻の通信と認証を確認する](#ch07-observe-time-authentication)
  - [4.5 時刻源とポリシーによる構成の変化を確認する](#ch07-observe-source-configuration)
  - [4.6 時刻同期が失敗する段階を確認する](#ch07-diagnosis)
- [まとめ](#ch07-summary)
- [参考資料](#ch07-references)

<a id="ch07-overview" name="ch07-overview"></a>

## 1. 概要：Windows Time サービスとは何か、ドメイン時刻階層と認証付き NTP のメリット

<a id="ch07-overview-a986d61" name="ch07-overview-a986d61"></a>

### 1.1 Windows Time サービスとは何か

[第6章](06-dns.md#ch06-overview)で見た [Domain Name System](../GLOSSARY.md#term-dns)（DNS）および DNS Security Extensions（[DNSSEC](../GLOSSARY.md#term-dnssec)）の署名検証、さらには Kerberos 認証や DC 間の複製は、コンピューター同士の時計がそろっていることを前提にしています。Windows Time サービス（W32Time）は、[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）環境のシステム時刻を同期する標準サービスです。標準の NTP アルゴリズムを使い、ドメイン階層に沿った時刻源の自動探索と認証拡張を組み合わせます[[2]](#ch07-ref-2)[[10]](#ch07-ref-10)。

W32Time には次の4つの特徴があります[[2]](#ch07-ref-2)[[6]](#ch07-ref-6)[[8]](#ch07-ref-8)。

| 特徴 | 内容 |
| --- | --- |
| NTP による測定と時計補正 | 要求と応答の4つの時刻から往復遅延と時計のずれを推定し、フィルタリングと補正上限の範囲内で時計の進み方を調整する |
| ドメイン階層（`NT5DS`）による自動探索 | ドメイン参加機は上流の DC を自動で探索し、上流をたどるとフォレストルートの PDC エミュレーターに集約される |
| Netlogon 鍵による時刻応答の認証 | ドメイン階層内の同期では Netlogon が管理するセッション鍵で MS-SNTP 署名を付与し、未署名や改ざんされた応答を拒否する |
| プロバイダー分離と遠隔管理 | 入力（`NtpClient`・`VMICTimeProvider` など）と出力（`NtpServer`）をプロバイダーとして分離し、遠隔管理にリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）ベースの MS-W32T を使う |

時刻の状態を判断するとき、ドメイン内でそろっているか（一貫性）と UTC に近いか（正確さ）は別の指標です。その違いを[図7-1](#figure-07-windows-time-03)に示します。

<a id="figure-07-windows-time-03" name="figure-07-windows-time-03"></a>

![図7-1 正確さと一貫性は別の指標](../images/07-windows-time-03.png)

**図7-1**　正確さと一貫性は別の指標

[図7-1](#figure-07-windows-time-03)では、時刻の状態を「ドメイン内で時刻がそろっているか（一貫性）」と「UTC にどれだけ近いか（正確さ）」の2つの観点で4つに分けています。全員が同じ誤った時刻を使えば互いの差は小さくても UTC からは離れ、逆に各端末が別々の外部時刻源へ同期すると UTC に近くても端末どうしのずれが広がり得ます。Kerberos のように相手と時刻を比べる処理では一貫性が、ログを外部の記録と突き合わせる場面では正確さが求められます。

W32Time で保証される範囲と、このサービスだけでは保証されない範囲は次のとおりです[[2]](#ch07-ref-2)[[4]](#ch07-ref-4)[[10]](#ch07-ref-10)。

| 保証すること | 保証しないこと |
| --- | --- |
| ドメイン参加機が `NT5DS` により個別設定なしでドメイン階層へ自動同期し、認証付き NTP で時刻の一貫性を保つこと | 最上位の PDC エミュレーターに適切な外部時刻源を設定せずに、UTC に対する正確さが保たれること |
| 大きな異常値や未認証の応答をフィルタリングと位相補正上限で退け、時計の急変を防ぐこと | 既定の構成のままで1ms・50ms といった高精度の同期が達成されること（経路全体と仮想化ホストの条件が必要） |
| 同期状態、採用中の時刻源、設定の由来を `w32tm` とパフォーマンスカウンターで観測できること | `w32tm /stripchart` の応答が得られた相手を、サービス本体もそのまま時刻源として採用すること |

この仕組みは、次の作業で必要になります。

- 運用：Kerberos 認証の時刻ずれエラーを切り分ける、想定外の時刻源（`Local CMOS Clock` やホスト同期）が選ばれた原因を調べる、仮想マシンで時計がずれる問題に対処する
- セキュリティ：MS-SNTP 署名が使えるドメイン階層と署名の付かない外部 NTP の境界を確認し、位相補正上限や `UtilizeSslTimeData` の既定値を検証するとき
- 移行と設計：PDC エミュレーターの役割を別 DC へ移した後の外部時刻源設定を引き継ぎ、高精度時刻同期（50ms・1ms）のサポート境界を満たす経路を設計する

<a id="ch07-overview-0532c86" name="ch07-overview-0532c86"></a>

### 1.2 ドメイン時刻階層と認証付き NTP のメリット

W32Time は、Kerberos V5 認証プロトコルの時刻同期要件を満たすために設計されており、ドメイン時刻階層と認証付き NTP によって次の要件を満たします[[2]](#ch07-ref-2)[[10]](#ch07-ref-10)。

- 大規模な AD DS ドメインのすべてのコンピューターで、1台ずつ複雑な設定を行わなくても時計の一貫性を維持できること
- ドメイン内の時刻同期パケットの改ざんやなりすましを防ぎ、信頼できる DC からの時刻だけを採用できること
- 多様なハードウェア参照時計や仮想化基盤の時刻プロバイダーを組み込めること

各コンピューターに外部 NTP サーバーを手動で個別指定する方式では、管理負担が大きくネットワークや設定の差でドメイン内の一貫性が崩れやすいうえ、既定ではドメインの認証基盤による署名も付きません。手動指定では、ドメイン階層に沿った上流の指定もできません。また、W32Time は、標準 NTP にあるブロードキャストやマルチキャストによる同期には対応していません[[2]](#ch07-ref-2)。

W32Time は、標準の NTP アルゴリズムとフォレストルート PDC エミュレーターを頂点とする自動のドメイン時刻階層（`NT5DS`）、Netlogon のセッション鍵を使う認証付き NTP（MS-SNTP）、および入出力を分離したプロバイダー構造を組み合わせて動作します[[2]](#ch07-ref-2)[[8]](#ch07-ref-8)[[10]](#ch07-ref-10)。ただし例外もあります。フォレストルート PDC エミュレーター自身やドメイン非参加のコンピューターは、`Type` を `NTP` にして外部の時刻源を手動指定します[[10]](#ch07-ref-10)。また、Windows Server 2016 以降で追加された 1ms・50ms の高精度同期は既定では有効ではなく、根の参照から対象機までの経路全体が公式のサポート境界を満たす場合に限られます[[4]](#ch07-ref-4)。

W32Time の方式では、次の5つの課題が生じます。表の右の列は、それぞれに対応する仕組みです。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 時刻の入出力と多様な時刻源の統合 | 1台の DC が上流からの取得と下流への提供を両立し、仮想化やハードウェア時計も扱えるようにする | 入力・出力プロバイダーの分離と NTP／SNTP 実装（[2.2節](#ch07-w32time-components)） |
| 遅延の除去と異常値からの時計保護 | ネットワークの往復遅延を見積もり、異常なずれやスパイクで時計を壊さないようにする | 4時刻による測定、フィルタリング、スパイク・位相補正上限、Stratum（[2.3節](#ch07-clock-discipline)） |
| 上流の自動選択と循環の防止 | 多数の DC がある環境で適切な上流を自動で選び、DC 同士が互いを参照する循環を防ぐ | ドメイン時刻階層（`NT5DS`）、DC 探索、点数規則と循環防止（[2.4節](#ch07-domain-hierarchy)） |
| 時刻通信の改ざん・なりすまし防止 | ドメイン内の時刻応答が正規の DC から返されたことを検証する | Netlogon セッション鍵による MS-SNTP 署名と UDP 123・MS-W32T の分離（[2.5節](#ch07-time-authentication)） |
| 外部基準の接続と設定の適用管理 | 最上位 PDC の外部時刻源、ローカル設定と[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）の優先関係、ポーリング間隔を適切に制御する | 手動時刻源、同期の種類（`Type`）と設定の由来、ポーリング・補正間隔（[2.6節](#ch07-source-configuration)） |

<a id="ch07-overview-57a40cc" name="ch07-overview-57a40cc"></a>

### 1.3 全体像

外部の時刻源からフォレストルート PDC エミュレーター、DC、ドメインメンバーへと時刻が配られるドメイン階層の全体像を[図7-2](#figure-07-windows-time-01)に示します。

<a id="figure-07-windows-time-01" name="figure-07-windows-time-01"></a>

![図7-2 ドメインの時刻の階層と外部の時刻源](../images/07-windows-time-01.png)

**図7-2**　ドメインの時刻の階層と外部の時刻源

[図7-2](#figure-07-windows-time-01)のとおり、外部の時刻源と直接同期するのは最上位のフォレストルート PDC エミュレーターであり、子ドメインの PDC エミュレーターは親ドメインの DC から、一般の DC は自ドメインの PDC や信頼できる時刻源から、ドメインメンバーは所属ドメインの DC から時刻を取得します。階層内の同期には Netlogon のセッション鍵による署名が付与され、各ノードは NTP の交換で遅延とずれを測って時計を補正します。

<a id="ch07-basics" name="ch07-basics"></a>

## 2. 基本：Windows Time サービスを成り立たせる仕組み

<a id="ch07-time-in-ad" name="ch07-time-in-ad"></a>

### 2.1 Windows Time サービスの目的と AD での役割

AD の多くの処理は、コンピューター同士の時刻がそろっていることを前提にしています。Windows Time サービスが合わせる対象は各コンピューターの UTC 基準のシステム時計であり、Kerberos 認証や複製競合解決など処理ごとに求められる性質が異なります。

<a id="ch07-time-in-ad-37ca58c" name="ch07-time-in-ad-37ca58c"></a>

#### 2.1.1 時刻の正確さと一貫性

W32Time は、コンピューターのシステム時刻を参照時刻へ近づけ、ネットワーク上のコンピューター間で許容できる時刻差を維持するサービスです。Kerberos（[第31章 2.11節](31-kerberos.md#ch31-time-and-clock-skew)）、証明書の有効期間、ログの時系列、分散アプリケーション、署名の検証など、多くの処理が時刻を利用します。このとき、時刻が UTC にどれだけ近いか（正確さ）と、コンピューター同士の時刻がどれだけそろっているか（一貫性）は、関連はしますが別の指標です[[2]](#ch07-ref-2)。

全コンピューターが同じ誤った時刻を使えば相対的な差は小さくできますが、UTC に対する正確さは低くなります。逆に各端末が独立した正確な外部時刻源を持っていても、ネットワークや設定の差によりドメイン内の相互差が大きくなる場合があります。Kerberos のように相手との時刻差を見る処理には一貫性が、ログを外部の記録と突き合わせる処理には正確さが求められます。正確さと一貫性の2つの指標による分類を[図7-1](#figure-07-windows-time-03)に示します。Active Directory Domain Services（AD DS）の時刻階層は、ドメイン全体に一貫した参照を配布するための構造です。

外部の時刻源からフォレストルート PDC エミュレーター、DC、メンバーへと時刻が配られるドメイン階層の全体像は、[1.3節](#ch07-overview-57a40cc)の[図7-2](#figure-07-windows-time-01)のとおりです。

外部の時刻源と直接同期するのは最上位の1台だけで、ほかのコンピューターは上流をたどるとその1台に行き着きます。ドメインの中の時刻が互いにそろうのは、この階層構造のためです。実際にどの DC が上流になるかは、サイトや信頼できる時刻源かどうかによる点数で決まります。メンバーは、PDC エミュレーターを含む所属ドメインの DC から時刻を取ります。上流の選択規則は複製トポロジーとは独立して定義されており（[2.4節](#ch07-domain-hierarchy)）、各ノードは上流との NTP 測定結果に基づいて時計を補正します（[2.3節](#ch07-clock-discipline)）。

時刻とタイムゾーンの表示も分けて考える必要があります。NTP は UTC を基準にしており、タイムゾーンや夏時間は、その UTC を現地の表示に変換する設定にすぎません[[2]](#ch07-ref-2)。そのため、海外の DC と日本の DC が異なる現地時刻を表示していても、UTC に換算して同じなら同期は正常です。表示上の時計が1時間ずれて見えるだけなら、タイムゾーンや夏時間の設定の違いである可能性があり、それを同期の失敗と判断すると原因を取り違えます。

<a id="ch07-time-in-ad-318f224" name="ch07-time-in-ad-318f224"></a>

#### 2.1.2 AD が時刻の一致を必要とする処理

AD の中で時刻のずれが最も直接に表れるのは、Kerberos 認証です。クライアントは、DC 上で動く[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）やサーバーへ送る認証子に自分の時刻を入れます。受け取った側はその時刻を自分の時刻と比べ、許容差を超えていれば拒否します。Kerberos の時刻許容差の既定値は5分で、ドメインのポリシーの `Maximum tolerance for computer clock synchronization`（設定値は `MaxClockSkew`）で変えられます。そのため、クライアントと DC の時計が許容差を超えてずれると、パスワードが正しくても、ログオンやファイル共有への接続が失敗します。認証子のタイムスタンプ検証は Kerberos プロトコル仕様の一部として実装されています（[第31章 2.11節](31-kerberos.md#ch31-time-and-clock-skew)）。

時刻は、DC 間の複製でも使われます。2台の DC が互いの変更を受け取る前に同じ属性を変更すると、複製の競合が発生します。このとき勝つ値は、属性ごとの発生元バージョン、発生元での更新時刻、発生元の [invocation ID](../GLOSSARY.md#term-invocation-id)（グローバル一意識別子：GUID）の順に比べて決まります。バージョンが同じなら発生元の時刻が後の更新が勝つので、時計が進みすぎた DC で行った変更は、実際には先に行われたものでも勝つことがあります（[第11章 2.5節](11-replication-model.md#ch11-conflict)）。

このほか、証明書の有効期間（[第57章 2.5節](57-certificate-services.md#ch57-chain-of-trust)）、イベントログの時系列、署名の検証も時刻を使います。Kerberos や複製の競合の解決のように相手と時刻を比べる処理には、まずドメインの中で時刻がそろっていること（前の[2.1.1節](#ch07-time-in-ad-37ca58c)でいう一貫性）が必要になります。ログを外部の記録と突き合わせる場面では、UTC に対する正確さも必要になります。これらの処理を、時刻に求められる性質ごとに[図7-3](#figure-07-windows-time-04)に示します。

<a id="figure-07-windows-time-04" name="figure-07-windows-time-04"></a>

![図7-3 AD で時刻に頼る処理](../images/07-windows-time-04.png)

**図7-3**　AD で時刻に頼る処理

[図7-3](#figure-07-windows-time-04)に整理したとおり、AD で時刻に依存する処理は求められる性質ごとに3つに分けられます。Kerberos 認証（認証子の許容差は既定で5分）と複製の競合解決（同じバージョンなら発生元時刻が後の更新が勝つ）のように相手と時刻を比べる処理には、ドメイン内の一貫性が欠かせません。イベントログを外部の記録と突き合わせる場面では UTC に対する正確さも必要になります。このほか、証明書の有効期間や署名の検証も時刻に依存します。

さらに詳しく：[3.1 高精度の時刻と仮想化](#ch07-precision-virtualization)、[第31章「Kerberos 認証プロトコルの仕組み」](31-kerberos.md#ch31-time-and-clock-skew)

<a id="ch07-w32time-components" name="ch07-w32time-components"></a>

### 2.2 W32Time の構成要素とプロトコル

時刻をそろえる処理は、W32Time の中で、時刻を取得する入力プロバイダー、時計を補正する Clock Discipline、時刻を提供する出力プロバイダーに分かれており、ネットワーク経由の時刻交換に NTP を使います。

<a id="ch07-w32time-components-e52af0f" name="ch07-w32time-components-e52af0f"></a>

#### 2.2.1 サービスの構成要素

W32Time の構成は Service Control Manager、Windows Time Service Manager、時刻プロバイダー、Clock Discipline を中心に理解できます。Service Control Manager がサービスの起動・停止を管理し、Windows Time Service Manager がプロバイダーを動かして、現在の時刻源などの状態の提供とイベントログへの記録も行います。入力プロバイダーが取得した時刻サンプルは Windows Time Service Manager に集められ、Clock Discipline へ渡されます。Clock Discipline は NTP のアルゴリズムで最適なサンプルを選び（clock-selection）、時計の進む速さを変えるか時刻を直接設定して、システム時計を補正します（clock-discipline、[2.3.3節](#ch07-clock-discipline-d06c77d)）。出力プロバイダーはほかのコンピューターへ時刻を提供します[[1]](#ch07-ref-1)[[2]](#ch07-ref-2)。

これらの構成要素のつながりと時刻サンプルの流れを[図7-4](#figure-07-windows-time-05)に示します。

<a id="figure-07-windows-time-05" name="figure-07-windows-time-05"></a>

![図7-4 W32Time の構成要素と時刻サンプルの流れ](../images/07-windows-time-05.png)

**図7-4**　W32Time の構成要素と時刻サンプルの流れ

[図7-4](#figure-07-windows-time-05)のように、NtpClient や VMICTimeProvider といった入力プロバイダーが取得した時刻サンプルは Windows Time Service Manager に集まり、Clock Discipline がその中から最適なサンプルを選んでシステム時計を補正します。ハードウェア時計などを扱う別のプロバイダーを追加・差し替えすることもできます。一方、NtpServer は Windows Time Service Manager に制御される出力プロバイダーであり、ほかのコンピューターからの要求に応えて時刻を返します。サービス全体の起動と停止は Service Control Manager が管理します。

標準の NTP プロバイダーは、時刻を取得する入力側の NtpClient と、ほかのコンピューターの要求に応えて時刻を返す出力側の NtpServer に分かれます[[2]](#ch07-ref-2)。そのため、DC は上流から時刻を取得しながら、下流のメンバーへ時刻を提供できます。1台が「NTP サーバー」と「NTP クライアント」を兼ねるのは正常です。ただし、A が B から、B が A から時刻を取るような循環ができると、2台は互いの時刻を渡し合うだけで、外部の正しい参照に戻れなくなります。DC 同士の時刻循環は、ドメイン階層に沿った点数規則と上流制約によって防止されます（[2.4.4節](#ch07-domain-hierarchy-6060e36)）。

時刻プロバイダーは追加や差し替えができる仕組みで、ネットワーク以外に、ハードウェアの時計や仮想化基盤からの時刻を扱うものもあります[[2]](#ch07-ref-2)。プロバイダーが構成上は有効でも、実際にサンプルを出しているとは限らず、出していてもそのサンプルが選ばれるとは限りません。たとえば Hyper-V のゲストでは、ホストから時刻を受け取るプロバイダー（VMICTimeProvider）が有効なままでも、Windows Server 2016 以降のドメイン参加ゲストは、ホストとドメインの時刻源のうち、より正確なほうを選びます[[7]](#ch07-ref-7)。構成の一覧にプロバイダーの名前があるだけでは、その機械が何に同期しているかはわかりません。実際に選ばれている時刻源は、`w32tm /query /status` の `Source` や `w32tm /query /source` で確認してください（[2.3.7節](#ch07-screen-verify-07-02-a-section)、[2.4.2節](#ch07-screen-verify-07-03-a-section)）。

<a id="ch07-observe-providers-counters" name="ch07-observe-providers-counters"></a>

#### 2.2.2 時刻プロバイダーとパフォーマンスカウンターの表示

DC とメンバーサーバーでは、有効になっている時刻プロバイダーが異なります。`w32tm /query /configuration` の `[TimeProviders]` 設定、UDP 123 の待ち受けプロセス ID（PID、[2.5.2節](#ch07-time-authentication-73998c0)）、`\Windows Time Service\*` パフォーマンスカウンター（[4.6.2節](#ch07-diagnosis-ec24add)）は、次のコマンドで並べて表示できます。

```powershell
w32tm /query /configuration |
    Select-String '^\[TimeProviders\]|^NtpClient|^NtpServer|^VMICTimeProvider|^Enabled:|^InputProvider:'
Get-NetUDPEndpoint -LocalPort 123 |
    Select-Object LocalAddress, LocalPort, OwningProcess |
    Format-Table -AutoSize
Get-CimInstance Win32_Service -Filter "Name='W32Time'" |
    Select-Object Name, State, ProcessId |
    Format-Table -AutoSize
(Get-Counter '\Windows Time Service\*').CounterSamples |
    Select-Object @{n='Counter';e={$_.Path.Split('\')[-1]}}, CookedValue |
    Format-Table -AutoSize
```

<a id="ch07-screen-verify-07-08-a" name="ch07-screen-verify-07-08-a"></a>

![画面7-1 DC における W32Time プロバイダー・UDP 123・パフォーマンスカウンター](../images/captures/VERIFY-07-08-a.png)

**画面7-1**　DC における W32Time プロバイダー・UDP 123・パフォーマンスカウンター

<a id="ch07-screen-verify-07-08-b-a" name="ch07-screen-verify-07-08-b-a"></a>

![画面7-2 メンバーにおける W32Time プロバイダー・UDP 123・パフォーマンスカウンター](../images/captures/VERIFY-07-08-b-a.png)

**画面7-2**　メンバーにおける W32Time プロバイダー・UDP 123・パフォーマンスカウンター

[画面7-1](#ch07-screen-verify-07-08-a)の DC では入力側の `NtpClient`（`Enabled: 1`）と出力側の `NtpServer`（`Enabled: 1`）の双方が有効なのに対し、[画面7-2](#ch07-screen-verify-07-08-b-a)のメンバーでは `NtpClient` が有効で `NtpServer` は `Enabled: 0` です。また両機とも `VMICTimeProvider` が `Enabled: 1` と表示されていますが、2.2.1節で述べたとおり、プロバイダーが構成上有効であることと時刻源に選ばれていることは別であり、実際に採用された時刻源は `w32tm /query /source` や `w32tm /query /status` の `Source` で別に確かめます。両機とも UDP 123 の `OwningProcess` が `W32Time` サービスの `ProcessId`（DC では `1224`、メンバーでは `5460`）と一致しています。さらに[画面7-2](#ch07-screen-verify-07-08-b-a)の末尾のカウンターでは、DC に同期しているメンバーで `ntp client time source count` が `1` となり、`ntp roundtrip delay` や `computed time offset` の値を継続監視できることがわかります。

**時刻プロバイダーのオン／オフで変わる動作**

| プロバイダーと状態 | 起きる動作 | 確認できる結果 |
|---|---|---|
| `NtpServer` オフ（`Enabled: 0`・メンバー既定） | 他端末からの UDP 123 の時刻問い合わせに応答しない | メンバーに対して `w32tm /stripchart` を実行しても応答が返らずエラーになる |
| `NtpServer` オン（`Enabled: 1`・DC 既定） | 下流からの NTP 問い合わせを受け、署名付きの時刻応答を返す | `w32tm /stripchart` や下流の同期要求が成功する |
| `VMICTimeProvider` オン（`Enabled: 1`） | 仮想化ホストからの時刻サンプルも候補に入り、Stratum 比較で選ばれることがある | `w32tm /query /source` が `VM IC Time Synchronization Provider` になる場合がある |
| `VMICTimeProvider` オフ（`Enabled: 0`） | ゲストはドメイン階層（`NtpClient`）のサンプルだけを使う | 仮想ゲストの `Source` が DC の完全修飾ドメイン名（FQDN）に固定され、ホストとの時刻循環を防げる |

検証用の環境で `VMICTimeProvider` のオン／オフを比べるときは、変更前に `Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\W32Time\TimeProviders\VMICTimeProvider'` で `Enabled` の現在値を控えてください。次に `Enabled` を `0` に変更し、`Restart-Service W32Time` を実行します。`w32tm /query /configuration` と `w32tm /query /source` の変化を確認した後は、控えた元の値へ戻してサービスを再起動してください。

<a id="ch07-w32time-components-5b96f7c" name="ch07-w32time-components-5b96f7c"></a>

#### 2.2.3 NTP と Simple Network Time Protocol（SNTP）の位置付け

標準の NTP 実装（Linux の chrony や ntpd など）と、Active Directory 環境の W32Time とでは、時刻源の決め方や認証の扱い、対応範囲に違いがあります。

| 観点 | 標準の NTP（RFC 1305 / NTPv3・NTPv4実装） | Windows Time / Active Directory 実装（W32Time） |
| --- | --- | --- |
| 時刻源の指定と探索 | 設定ファイルで時刻サーバーを手動指定する | ドメイン参加機は `NT5DS` で DC とフォレストルート PDC の階層を自動探索する（非参加機や最上位 PDC は `NTP` で手動指定） |
| 通信の認証 | 共有鍵認証や Network Time Security（NTS）など | ドメイン階層内の同期では Netlogon が管理するセッション鍵で NTP 認証拡張仕様（MS-SNTP）の署名を付ける[[8]](#ch07-ref-8)。手動指定の外部 NTP には既定で署名が付かない |
| 対応する同期モード | クライアント／サーバーに加え、ブロードキャストやマルチキャストに対応する場合がある | クライアント／サーバー方式のみ対応し、ブロードキャストやマルチキャストからの同期は非対応[[2]](#ch07-ref-2) |
| 入力・出力の構造と管理 | デーモン本体と専用制御プロトコル | 入力プロバイダー（`NtpClient`・`VMICTimeProvider` など）と出力プロバイダー（`NtpServer`）が分離し、遠隔管理はリモートプロシージャコール（RPC）ベースの管理仕様（MS-W32T）を使う[[2]](#ch07-ref-2)[[6]](#ch07-ref-6) |

NTP はネットワーク遅延と時刻サンプルを評価し、時刻源を選び、外れ値を処理し、時計を制御するプロトコル体系です。Windows Time は NTP の厳密な実装ではありませんが、NTP の仕様が定めるアルゴリズム群を使って時計を合わせます。標準の NTP プロバイダーは、クライアントとしてもサーバーとしても NTP バージョン3 の規格に従い、互換のために SNTP のクライアントやサーバーとも通信できます[[2]](#ch07-ref-2)。

SNTP は NTP を単純にしたプロトコルで、パケットの形式が NTP と同じなので相互に通信できますが、NTP が持つ誤差の管理と複雑なフィルタリングを持ちません[[1]](#ch07-ref-1)[[2]](#ch07-ref-2)。つまり、パケットの形が同じでも、複数の時刻源から選ぶ機能や時計を制御する機能まで同じとは限りません。

Windows Time の NTP 同期は、クライアントが時刻源へ問い合わせて応答を受け取るクライアント／サーバー方式だけで動作します。NTP の規格にあるすべての機能を備えるわけではなく、ブロードキャストやマルチキャストの相手からの同期はサポートしません[[2]](#ch07-ref-2)。なお、MS-W32T という名前のプロトコル仕様もありますが、これは時刻サービスを遠隔から制御・監視する RPC プロトコルであり、同期パケットそのものの仕様ではありません[[6]](#ch07-ref-6)。同期パケットの認証は、別の仕様である MS-SNTP が定めています（[2.5.1節](#ch07-time-authentication-1c553e5)）。

さらに詳しく：[3.1.3 仮想化の影響](#ch07-precision-virtualization-1dafb32)、[3.3 設定値・既定値・上限の一覧](#ch07-settings-limits)

<a id="ch07-clock-discipline" name="ch07-clock-discipline"></a>

### 2.3 時刻の測定と時計の補正

W32Time は、相手から受け取った時刻をそのまま時計に設定するわけではありません。通信の遅延を見積もり、複数のサンプルから使うものを選び、ずれの大きさに応じた方法で時計を補正し、時刻源の階層と品質を stratum などの指標で表します。

<a id="ch07-clock-discipline-99342a3" name="ch07-clock-discipline-99342a3"></a>

#### 2.3.1 1回の交換で測るもの

ネットワーク越しにサーバーの時刻を受け取っても、受け取った時点では、その時刻はパケットが運ばれる間の分だけ古くなっています。サーバーが書き込んだ送信時刻をそのままローカル時計へ設定すると、この通信の遅れの分だけ時計が遅れます。そこで NTP は、要求送信、サーバー受信、サーバー送信、クライアント受信の4つの時刻の関係を使って、通信の遅延と時計の偏差（オフセット）を推定します[[2]](#ch07-ref-2)。

概念的に、クライアント送信を t1、サーバー受信を t2、サーバー送信を t3、クライアント受信を t4 とすると、往復の通信部分は「t4−t1 から t3−t2 を除いた量」になります。時計の偏差は、往路と復路のそれぞれで見た時刻差を平均して推定します（式は[3.2節](#ch07-clock-discipline-8e513cb)で示します）。これは説明用の測定モデルであり、W32Time の全内部処理をこれだけで再現するという意味ではありません。

1回の NTP 交換で4つの時刻が記録される順序を[図7-5](#figure-07-windows-time-06)に示します。

<a id="figure-07-windows-time-06" name="figure-07-windows-time-06"></a>

![図7-5 NTP の1回の交換で測る4つの時刻](../images/07-windows-time-06.png)

**図7-5**　NTP の1回の交換で測る4つの時刻

[図7-5](#figure-07-windows-time-06)の流れでは、クライアントが要求を送る時刻 t1 を記録して送信し（1）、サーバーが受け取った時刻 t2 を記録します。サーバーは処理を終えて応答を送る時刻 t3 を記録し、クライアントは応答を受け取った時刻 t4 を記録します（2）。クライアント側の往復時間（t4−t1）からサーバー側の処理時間（t3−t2）を差し引いた残りが、ネットワーク上の通信遅延になります。

往復時間（t4−t1）からサーバーの処理時間を引いた往復遅延を測れても、往路と復路を完全に分離することはできません。往路と復路の遅延が非対称だと、その差の半分が偏差の推定に混ざります。往路と復路の遅延が負にならないとすれば、遅延が一方向だけに偏る場合に、対称と仮定したことによる誤差が最大（往復の通信遅延の半分）になります[[7]](#ch07-ref-7)。この非対称性が高精度化の限界になります。往路と復路の遅延差が偏差の推定値に与える影響は、3.2節の計算例で確認できます。

実機で確かめる：[4.2.1 stripchart による遅延とオフセットの確認](#ch07-screen-verify-07-01-section)

<a id="ch07-clock-discipline-ffa8da6" name="ch07-clock-discipline-ffa8da6"></a>

#### 2.3.2 サンプルのフィルタリング

ネットワーク遅延は、キュー、割り込み、CPU の混雑、仮想 CPU の待ちによって変動します。W32Time は1回の時刻回答だけを無条件採用するのではなく、時刻サンプルを扱う clock-filtering アルゴリズムで、各時刻源の適切なサンプルを選びます[[2]](#ch07-ref-2)。

全サンプルを単純に平均しても、誤差が消えないことがあります。誤差は偶然のばらつきだけとは限らず、片方向だけが毎回遅い経路や、時刻そのものが誤っているサーバーのサンプルは、何回平均しても同じ向きの誤差を残します。そのため、精度はアルゴリズムだけでは決まらず、遅延が小さく安定したサンプルを得られるネットワークと負荷の状態に左右されます。NTP のアルゴリズムが最も正確に働くのは、ネットワークとサーバーの負荷が軽度から中程度のときで、極端な輻輳の下では精度が落ちることがあります[[2]](#ch07-ref-2)。DC の CPU 負荷が40%を超えると、NTP の応答にほぼ確実にノイズが加わります[[7]](#ch07-ref-7)。

相手から応答が返ってきたことと、その応答の時刻が時計の補正に採用されたことは別です。ドメインの階層では、署名のない応答や署名の誤った応答は捨てられます（[2.5.1節](#ch07-time-authentication-1c553e5)）。上流が同期できておらず、信頼できる時刻源としても扱われていない場合、その応答は使われません。ただし、上流が `NoSync` の構成の場合は除きます（[2.6.7節](#ch07-source-configuration-610fff7)）[[2]](#ch07-ref-2)。ほかのサンプルと大きく食い違う値は、そのずれがしばらく続くまでスパイクとして無視されます（[2.3.4節](#ch07-clock-discipline-b8fc2c5)）[[3]](#ch07-ref-3)。したがって、パケットの記録に応答があっても、ローカル時計がその時刻へ合わせられたとは限りません。実際に同期できているかは、`w32tm /query /status` の `Source`、`Last Successful Sync Time`、`Last Sync Error` で確かめてください。

<a id="ch07-clock-discipline-d06c77d" name="ch07-clock-discipline-d06c77d"></a>

#### 2.3.3 時刻源の選択と時計の補正

時計を合わせる処理は、clock-selection と clock-discipline の2段階です。clock-selection は利用できる時刻源の中から適切なものを選び、clock-discipline は選ばれたサンプルに基づいてローカル時計を実際に補正します。参照を選ぶ段階と、その結果を時計へ反映させる段階は、別々の処理です[[2]](#ch07-ref-2)。

補正のしかたは偏差の大きさで変わります。偏差が小さければ、時計の進む速さを調整して徐々に基準へ近づけます。偏差が大きすぎて速さの調整では追いつかない場合は、時刻を直接設定します[[2]](#ch07-ref-2)。偏差が `MaxAllowedPhaseOffset`（秒）を超えると、時刻を直接設定します。この値以下でも、算出した位相補正量が `SystemClockRate` の半分を超える場合は、直接設定になります。既定値はドメインメンバーが300秒、ドメインに参加していないコンピューターが1秒です[[3]](#ch07-ref-3)。さらに、`MaxPosPhaseCorrection` と `MaxNegPhaseCorrection` を超える補正は行わず、イベントを記録するだけにとどめます（[2.3.4節](#ch07-clock-discipline-b8fc2c5)）[[3]](#ch07-ref-3)。そのため、「同期を要求すれば必ず即座に時計が正しい値へ反映される」とは限りません。

時刻を直接変えると、時計が後ろへ戻ったり前へ飛んだりします。システム時刻でタイムスタンプを付けるアプリケーションでは、ログの順序が前後したり、時刻で動くタイマーやジョブが予定外に動いたりすることがあります。UTC の時刻を表すシステム時刻と、処理にかかった時間を測る、単調に増えるカウンターは別のものなので、経過時間の計測にシステム時刻を使わないといった設計がアプリケーション側にも必要になります。UTC に対する正確さが必要なプログラムには、W32Time が調整したシステム時刻を返す `GetSystemTimePreciseAsFileTime` の使用が勧められています[[7]](#ch07-ref-7)。大幅な誤時刻を見つけても、こうした影響を考えずに手動で補正すると、補正そのものが業務の処理を乱すことがあります。

<a id="ch07-clock-discipline-b8fc2c5" name="ch07-clock-discipline-b8fc2c5"></a>

#### 2.3.4 大きな偏差とスパイク

時刻サンプルには、ネットワークの混雑などによる一時的な大偏差や異常な遅延が現れることがあります。W32Time は、既定では `LargePhaseOffset` の50,000,000（100ナノ秒単位なので5秒）以上ずれたサンプルをスパイクとみなし、そのずれが続かない限り無視します。疑わしいずれは、`SpikeWatchPeriod` の900秒続いて初めて正しいものとして受け入れられます[[3]](#ch07-ref-3)。ただし、時計を素早く同期させるため、`HoldPeriod`（既定5）で決まる期間はスパイクの検出が無効になります[[3]](#ch07-ref-3)。また、`w32tm /resync` は、蓄積した誤差の統計を捨てて、できるだけ早く再同期させます[[3]](#ch07-ref-3)。スパイクを無視する仕組みは、現実に時計が大幅に誤ったコンピューターを早く復帰させたいという要求とは逆向きに働きます。

大幅な誤時刻に対し、同期要求に応答が返ったのに時計が変わらない場合は、参照先への到達だけでなく、補正を受理する条件を確かめる必要があります。W32Time は MaxPosPhaseCorrection と MaxNegPhaseCorrection を超える補正は行わず、イベントを記録します。既定値は、DC が172,800秒（48時間）、ドメインに参加していないコンピューターが54,000秒（15時間）で、ドメインメンバーは常に補正する0xFFFFFFFF です[[3]](#ch07-ref-3)。この上限を無制限にすれば復帰はしやすくなりますが、その後に偽応答や誤参照を受け取ったときも、時計がそのまま大きく動きます。エラーを消すためだけに安全条件を広げると、この保護を失います。

応答が時計の補正に採用されるまでに通過する条件を[図7-6](#figure-07-windows-time-08)に示します。

<a id="figure-07-windows-time-08" name="figure-07-windows-time-08"></a>

![図7-6 応答が時計の補正に使われる条件](../images/07-windows-time-08.png)

**図7-6**　応答が時計の補正に使われる条件

[図7-6](#figure-07-windows-time-08)に示す3つの条件をすべて満たしたときだけ、NTP の応答は時計の補正に使われます。まず、ドメイン階層（`NT5DS`）の同期では、署名がない応答・署名が誤っている応答が退けられます。手動で指定した外部の NTP サーバー（`Type=NTP`）の応答には署名が付かないため、この条件は適用されません。上流が同期できていない場合も、その応答は退けられます。ただし、上流が `NoSync` の時刻階層の根である場合と、クライアントが信頼できる時刻源と認めている場合は除きます（[2.5.1節](#ch07-time-authentication-1c553e5)、[2.6.7節](#ch07-source-configuration-610fff7)）。次に、既定で5秒以上ずれたサンプルはそのずれが900秒続くまで無視されます（`HoldPeriod` の期間を除く）。さらに補正量が `MaxPosPhaseCorrection` と `MaxNegPhaseCorrection` の上限を超えると、時計を変えずにイベントを記録します。3つの条件を通った偏差は、小さければ時計の進み方の調整で、大きければ時刻の直接設定で補正されます。直接設定になる条件は `MaxAllowedPhaseOffset` と補正量の大きさで決まります（[2.3.3節](#ch07-clock-discipline-d06c77d)）。

時計を大きく戻す操作は、Kerberos のチケット、証明書、ログ、ジョブ、業務処理に影響します。状態を読むだけの調査中にその場で時刻を戻すのではなく、影響範囲を確認したうえで計画された停止・回復の手順として実施してください。根拠を確認できないレジストリ値を推測で設定すると、一時的にエラーが消えて見えても、安全性は保証されません。

<a id="ch07-observe-w32tm-phase-correction" name="ch07-observe-w32tm-phase-correction"></a>

#### 2.3.5 位相補正の上限値の表示

ドメインに参加したクライアント端末の同期状態と、`HKLM:\SYSTEM\CurrentControlSet\Services\W32Time\Config` の `MaxPosPhaseCorrection`・`MaxNegPhaseCorrection`（[3.3節](#ch07-settings-limits)）は次のコマンドで表示できます。

```powershell
w32tm /query /status | Select-Object -First 12
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\W32Time\Config' |
    Select-Object MaxPosPhaseCorrection, MaxNegPhaseCorrection |
    Format-List
```

<a id="ch07-screen-verify-07-09" name="ch07-screen-verify-07-09"></a>

![画面7-3 クライアント端末の w32tm 状態と W32Time\Config の PhaseCorrection しきい値](../images/captures/VERIFY-07-09.png)

**画面7-3**　クライアント端末の w32tm 状態と W32Time\Config の PhaseCorrection しきい値

[画面7-3](#ch07-screen-verify-07-09)の上段では、クライアントの `Source` が `DC02`（`Stratum: 2` の DC に同期しているためクライアント自身は `Stratum: 3`）、`Poll Interval` が `14 (16384s)`（メンバーの既定範囲 `10`〜`15` の範囲内）と表示されています。下段の `MaxPosPhaseCorrection` と `MaxNegPhaseCorrection` はともに `4294967295`（`0xFFFFFFFF`）です。これは2.3.4節で述べた「DC 以外のドメインメンバーでは位相補正の上限を設けない」という既定値に一致しており、DC の既定値である172,800秒（48時間）とは異なります。

**位相補正の上限設定（上限あり／なし）で変わる動作**

| 設定の状態 | 上限を超えるずれを受け取ったときの動作 | 確認できる結果・イベント |
|---|---|---|
| 上限あり（例：DC 既定 `172800` 秒、検証用に `60` 秒など） | ずれが上限を超えると時計を補正せず拒否する | `w32tm /resync` 後も時計は動かず、`System` ログ（ソース `Time-Service`）にイベント `34`（変更幅超過で拒否）が記録される |
| 上限なし（メンバー既定 `0xFFFFFFFF`） | ずれが大きくても認証済み時刻源の時刻へ直接合わせる | `w32tm /resync` 後に、時計が認証済み時刻源の時刻へ補正される |

検証用クライアントで動作の違いを試す場合は、スナップショットを取得して変更前に `Get-ItemProperty` で `MaxPosPhaseCorrection` と `MaxNegPhaseCorrection` の現在値を控えておきます。そのうえで両方を一時的に `60` に下げて `w32tm /config /update` を実行し、時計を2分進めた状態で `w32tm /resync` を走らせると補正が拒否されてイベント `34` が出ます。確認後は控えた元の値へ戻し、`w32tm /config /update` と `w32tm /resync` を実行して正しい時刻へ復帰させてください。

<a id="ch07-clock-discipline-7fb9f23" name="ch07-clock-discipline-7fb9f23"></a>

#### 2.3.6 stratum と品質の指標

Stratum は参照時計からの NTP 階層上の段を示す指標です。参照時計そのものと、それに直接従うサーバー、さらに下流サーバーを区別するために使います。小さい stratum は近い階層を示しますが、誤差の実測値を直接保証するものではありません[[2]](#ch07-ref-2)[[4]](#ch07-ref-4)。

階層が近いことは、時刻が正しいことを意味しません。Stratum 2 のサーバーでも、上流の参照が誤った時刻なら下流も誤りますし、Stratum 4 でも、良好なネットワークと正しい参照があれば必要な精度を満たす場合があります。Stratum は「1なら1ms、5なら5ms」のような誤差の単位ではないので、精度を判断するには、遅延、ばらつき、参照の品質、最後に同期に成功した時刻、周波数補正などを合わせて見る必要があります。[画面7-4a](#ch07-screen-verify-07-02-a)の PDC エミュレーターは、stratum が最小でも正確とはいえない例です。

NTP の階層の段数（stratum）と、IP ネットワークの hop 数も別のものです。2台の時刻サーバーの間に多くのルーターがあっても、一方が他方から時刻を取るなら NTP の階層では1段です。高精度のサポート境界は、stratum（5以内など）とネットワークの hop 数（6以下など）に別々の条件を置いているので（[3.1.2節](#ch07-precision-virtualization-c3ab4f6)）、片方を満たしても、もう片方を満たすとは限りません[[4]](#ch07-ref-4)。

さらに詳しく：[3.2 偏差と遅延の計算例](#ch07-clock-discipline-8e513cb)

<a id="ch07-screen-verify-07-02-a-section" name="ch07-screen-verify-07-02-a-section"></a>

#### 2.3.7 内蔵時計を時刻源にする PDC の状態（Stratum 1）の表示

PDC エミュレーターとクライアント端末の現在の時刻源、Stratum、最後の同期結果は、`w32tm /query /status /verbose` で表示できます。

```powershell
w32tm /query /status /verbose
```

<a id="ch07-screen-verify-07-02-a" name="ch07-screen-verify-07-02-a"></a>

![画面7-4a 内蔵時計を時刻源にする PDC の状態（Stratum 1）](../images/captures/VERIFY-07-02-a.png)

**画面7-4a**　内蔵時計を時刻源にする PDC の状態（Stratum 1）

<a id="ch07-screen-verify-07-02-b" name="ch07-screen-verify-07-02-b"></a>

![画面7-4b PDC に同期したクライアントの状態（Stratum 2）](../images/captures/VERIFY-07-02-b.png)

**画面7-4b**　PDC に同期したクライアントの状態（Stratum 2）

管理者の PowerShell で `w32tm /query /status /verbose` を実行すると、時刻サービスの状態が表示されます。[画面7-4a](#ch07-screen-verify-07-02-a)はフォレストルートの PDC エミュレーター（ドメインの時刻の階層の最上位に立つ DC。[2.4.1節](#ch07-domain-hierarchy-f2d1527)）での結果で、`Stratum` は `1 (primary reference - syncd by radio clock)` です。しかし `Source` は `Local CMOS Clock`、`ReferenceId` は `0x4C4F434C`（`"LOCL"`）で、実際には外部の参照ではなく自分の内蔵時計を時刻源にしています。括弧内の説明は Stratum 1 に付く決まった表示で、Microsoft の資料の例でも、時刻源が Hyper-V の時刻プロバイダーのときに同じ表示になっています[[3]](#ch07-ref-3)。`Root Dispersion` の `10.0000000s` は、内蔵時計だけが時刻源のときに仮定する誤差の設定 LocalClockDispersion の既定値10秒と同じであり[[3]](#ch07-ref-3)、`Last Sync Error` は `1 (The computer did not resync because no time data was available.)` です。`Server Role` の `576 (Reliable Time Service)` はこの PDC エミュレーターが信頼できる時刻源として広告されていることを示しますが（[2.4.4節](#ch07-domain-hierarchy-6060e36)）、ほかの値と合わせて確認すると、それが時計の正確さを保証するものではないことがわかります。

[画面7-4b](#ch07-screen-verify-07-02-b)は、ドメインに参加したクライアント端末で同じコマンドを実行した結果です。`Stratum` は `2 (secondary reference - syncd by (S)NTP)`、`Source` は PDC エミュレーター（`dc01`）の FQDN、`ReferenceId` は `0x0A0A0A0B`（PDC エミュレーターの IPv4アドレスを表す16進値）で、時刻源の DC より1段大きくなっています。`Last Sync Error` は `0`、`Phase Offset` は `-0.0010334s` で、同期は成功しています。`Time Source Flags` の `8 (SignatureAuthenticated )` は、この同期が[2.5.1節](#ch07-time-authentication-1c553e5)で説明する署名で認証されていることを示します。一方、`Root Dispersion` は `10.1315047s` で、根の PDC エミュレーターの10秒とほぼ同じ大きさです。クライアントが同期に成功していても、根が内蔵時計である限り、根が持つ大きな誤差の見積もりは下流にも残ることがわかります。

実機で確かめる：[4.2 往復遅延と時計のずれを確認する](#ch07-observe-clock-discipline)

<a id="ch07-domain-hierarchy" name="ch07-domain-hierarchy"></a>

### 2.4 ドメインの時刻の階層

測定と補正の仕組み自体はどの時刻源に対しても同じですが、ドメインでは同期先の相手を AD の構成に沿って自動的に決めます。メンバーは DC から、DC はドメインの階層に沿って上流の DC から時刻を取り、最上位にはフォレストルートドメインの PDC エミュレーター（ドメインに1台ずつある[操作マスター](../GLOSSARY.md#term-fsmo)の役割の1つ。[第14章 2.5節](14-operations-masters.md#ch14-pdc-emulator)）が置かれます。

<a id="ch07-domain-hierarchy-f2d1527" name="ch07-domain-hierarchy-f2d1527"></a>

#### 2.4.1 ドメイン階層による同期

ドメインに参加したメンバーサーバーとワークステーションは、既定では所属ドメインの DC を時刻源として利用します。DC はドメイン階層に従って参照を選びます。フォレストルートドメインの PDC エミュレーターは、ほかに信頼できる時刻源を構成していない限り、フォレストで最も良い時刻源になります。この最上位の DC は、ドメイン階層ではなく、適切な外部の NTP サーバーやハードウェアの参照から時刻を取るように構成するのが通常です[[2]](#ch07-ref-2)。

この時刻の階層は、[AD DS の複製](../GLOSSARY.md#term-ad-replication)のトポロジー（[第12章 2.3節](12-replication-topology.md#ch12-site-links)）と同じではありません。サイトの近さは時刻源の選択で点数に加わりますが（[2.4.4節](#ch07-domain-hierarchy-6060e36)）、複製で最小コストの相手になる DC が時刻の上流になるとは限りません。また、PDC エミュレーターはドメインごとに1台あり、子ドメインの PDC は、自分のドメインの信頼できる時刻源か、親ドメインの DC から時刻を取ります[[2]](#ch07-ref-2)。フォレスト全体の最上位になるのは、フォレストルートドメインの PDC です。

ドメインの階層を使う目的は、全端末が無秩序に外部 NTP へ依存するのを避け、[信頼関係](../GLOSSARY.md#term-ad-trust)に沿って一貫した基準を配布することにあります。すべての端末へ同じ外部時刻源を手動設定すると、2つの点が変わります。第一に、手動で指定した時刻源との通信は、専用の時刻プロバイダーがない限り認証されないので、偽の応答に弱くなります。第二に、端末が認証に使う DC とは別の時刻源に同期するので、両者の時刻がずれて Kerberos 認証が失敗し、印刷やファイル共有などネットワークの認証を使う操作も失敗し得ます。フォレストルートだけを外部に同期させれば、ほかのコンピューターはすべて互いにそろった時刻を保ちます[[2]](#ch07-ref-2)。全端末を外部の手動同期へ切り替えるのは、それが意図した設計である場合に限られます。

この節で述べた階層の形は、外部の時刻源、フォレストルートドメインの PDC エミュレーター、子ドメインの DC、メンバーの順に時刻が配られる形です（[2.1.1節](#ch07-time-in-ad-37ca58c)の[図7-2](#figure-07-windows-time-01)）。実際の時刻源は、サイトや信頼できる時刻源かどうかによる点数で選ばれるため（[2.4.3節](#ch07-domain-hierarchy-9c83b48)・2.4.4節）、特定の DC に全端末が必ず従うわけではありません。

<a id="ch07-screen-verify-07-03-a-section" name="ch07-screen-verify-07-03-a-section"></a>

#### 2.4.2 DC とメンバーの時刻源の表示

DC とドメインメンバーで現在選ばれている時刻源と、`/monitor` によるドメイン内の DC 一覧は次のコマンドで表示できます。遠隔のコンピューターに対して `w32tm /query /computer:` を実行するには Domain Admins のメンバーであることが必要です[[3]](#ch07-ref-3)。

```powershell
'dc01','dc02' | ForEach-Object { '{0}: {1}' -f $_, (w32tm /query /computer:$_ /source) }
w32tm /monitor /domain:ad.example.com
```

<a id="ch07-screen-verify-07-03-a" name="ch07-screen-verify-07-03-a"></a>

![画面7-5a DC の時刻源と/monitor によるドメインの一覧](../images/captures/VERIFY-07-03-a.png)

**画面7-5a**　DC の時刻源と/monitor によるドメインの一覧

メンバーサーバー（`srv01`）とクライアント（`client01`）では、ローカルの時刻源を照会します。

```powershell
w32tm /query /source
```

<a id="ch07-screen-verify-07-03-b" name="ch07-screen-verify-07-03-b"></a>

![画面7-5b メンバーサーバーの時刻源](../images/captures/VERIFY-07-03-b.png)

**画面7-5b**　メンバーサーバーの時刻源

<a id="ch07-screen-verify-07-03-c" name="ch07-screen-verify-07-03-c"></a>

![画面7-5c クライアントの時刻源](../images/captures/VERIFY-07-03-c.png)

**画面7-5c**　クライアントの時刻源

ドメイン内の各コンピューターの時刻源を並べると、時刻の階層を実際にたどれます。[画面7-5a](#ch07-screen-verify-07-03-a)は、`w32tm /query /computer:<DC名> /source` で1台目の DC（PDC エミュレーター、`dc01`）と2台目の DC（`dc02`）の時刻源を問い合わせ、続けて `w32tm /monitor /domain:ad.example.com` を実行した結果です。時刻源は1台目の DC が `Local CMOS Clock`、2台目の DC が1台目の DC の FQDN です。`/monitor` はドメインの DC を列挙し、1台目の DC には `*** PDC ***` を付けて、RefID を `'LOCL'`、Stratum を1 と表示します。2台目の DC は RefID が1台目の DC の IPv4アドレス、Stratum が2 です。2台目の DC の `-0.3801937s` は `offset from` と表示されるとおり PDC エミュレーターに対する相対値で、UTC に対する正確さではありません。末尾の Warning は、RefID の名前を逆引きで表示しているため正しくない場合がある、という注意です。[画面7-5b](#ch07-screen-verify-07-03-b)のメンバーサーバーと[画面7-5c](#ch07-screen-verify-07-03-c)のクライアント端末で `w32tm /query /source` を実行すると、どちらも PDC エミュレーターの FQDN が表示されます。

この結果から、ドメインの階層の形がわかります。2台目の DC も、メンバーサーバーとクライアント端末も、同じサイトにある PDC エミュレーターから時刻を取っており、PDC エミュレーターだけが自分の内蔵時計（RefID の `LOCL`）を時刻源にしています。2台目の DC にとって、同じサイトにある PDC エミュレーターは信頼できる時刻源であり PDC でもあるため、[2.4.4節](#ch07-domain-hierarchy-6060e36)の点数では最も高い候補になります（8＋4＋1＝13点）。最上位が内蔵時計であるため、ドメイン内の時刻は互いにそろっていても、UTC に対する正確さは PDC エミュレーターの内蔵時計で決まります。[2.6.2節](#ch07-source-configuration-d8add10)で述べたとおり、フォレストルートの PDC を外部の NTP サーバーやハードウェアの参照に同期させると、PDC エミュレーターの `Source` にはその時刻源が表示されるようになります。

<a id="ch07-domain-hierarchy-9c83b48" name="ch07-domain-hierarchy-9c83b48"></a>

#### 2.4.3 DC による時刻源の探索

DC が時刻源を探すときは、最大で6回問い合わせます。各問い合わせは、DC の種類（親ドメインの DC、同一ドメインの DC、同一ドメインの PDC）と場所（同一サイトか別サイトか）の組で対象を絞り、信頼できる時刻源かどうかの条件も付けます。次の表は、その順序と条件です[[2]](#ch07-ref-2)。

|順序|候補|条件の要点|
|---|---|---|
|1|親ドメインの同一サイト DC|信頼できる時刻源を優先するが、ほかになければ信頼できる時刻源でない DC とも同期できる。 |
|2|同一ドメインの同一サイト DC|信頼できる時刻源にだけ同期する。 |
|3|同一ドメインの同一サイト PDC|自身が PDC なら行わない（自身とは同期しない）。 |
|4|親ドメインの別サイト DC|1 と同じく、信頼できる時刻源を優先する。 |
|5|同一ドメインの別サイト DC|信頼できる時刻源にだけ同期する。 |
|6|同一ドメインの別サイト PDC|自身が PDC なら行わない。 |

時刻源の種類によっては、同期できる相手がさらに限られます。信頼できる時刻源として構成された DC は、親ドメインの DC にしか同期できません。PDC エミュレーターは、自分のドメインの信頼できる時刻源か、親ドメインのどの DC とも同期できます。DC は、時刻を取れる相手の種類が決まっているので、同期できない種類への問い合わせは行いません。たとえば PDC は、自分自身を対象にする問い合わせ3と6 を省きます[[2]](#ch07-ref-2)。

`CrossSiteSyncFlags` は、NtpClient が自サイトの外の同期相手をどこまで使うかを決めます。既定値は2で、`Type` が `NT5DS` のときだけ使われます。この値の説明は、レジストリでは「コンピューターのドメインの外」の同期相手を選ぶかどうか[[3]](#ch07-ref-3)、[グループポリシー](../GLOSSARY.md#term-group-policy)では「自サイトの外」の同期相手を選ぶ方法[[12]](#ch07-ref-12)と、表現が分かれています。次の表の動作は、グループポリシーの説明のとおりです。

| `CrossSiteSyncFlags` | 名前 | 自サイトの外で時刻源を選ぶときの動作 |
|---|---|---|
| `0` | None | 自サイトの外の相手とは同期しない |
| `1` | PdcOnly | ほかのドメインの PDC エミュレーターだけを相手にできる |
| `2` | All | どの相手とも同期できる（既定） |

自サイトに自分以外の DC がない DC では、`0` にすると時刻源がなくなります。Windows Server 2025 の DC（PDC エミュレーターではなく、サイトにほかの DC がない DC）で、`HKLM\SYSTEM\CurrentControlSet\Services\W32Time\TimeProviders\NtpClient` の `CrossSiteSyncFlags` を `2` から `0` に変え、`w32tm /config /update` と `w32tm /resync /rediscover` を実行した結果は次のとおりです。

| 項目 | `2`（既定） | `0` に変えて約15秒後 |
| --- | --- | --- |
| イベント（System ログ） | ― | `129`（`NtpClient was unable to set a domain peer ... The entry is not found. (0x800706E1)`）と `142`（時刻源としての広告を止めた） |
| `w32tm /query /status` | `Leap Indicator: 0`、`Stratum: 2`、`Source` は別サイトの DC | `Leap Indicator: 3(not synchronized)`、`Stratum: 0` |
| `w32tm /query /source` | 別サイトの DC | 前の時刻源の名前のまま表示される |

`w32tm /query /source` は前の時刻源の名前を表示し続けるので、同期できているかは `w32tm /query /status` の `Leap Indicator` と `Stratum`、イベント 129 で確かめます。値を `2` に戻して同じ2つのコマンドを実行すると、直後にイベント `37`（別サイトの DC から有効な時刻データを受信）が記録され、約15秒後に `139`（時刻源としての広告を再開）が記録されます。続けて `w32tm /resync` を実行した後の `w32tm /query /status` は `Leap Indicator: 0`、`Stratum: 2` に戻ります。

各問い合わせが返すのは、時刻源として使える DC の一覧です。そこから[2.4.4節](#ch07-domain-hierarchy-6060e36)の点数で候補を選びます[[2]](#ch07-ref-2)。全 DC へ6回ずつ時刻パケットを送るわけではありません。選んだ相手との NTP サンプルの交換と選択（[2.3.2節](#ch07-clock-discipline-ffa8da6)・[2.3.3節](#ch07-clock-discipline-d06c77d)）は、その後の別の段階です。

この探索と選択は時刻サービスの起動時に行われるので、時刻源の構成を変えた後は、`w32tm /resync /rediscover` で時刻源の探索をやり直させてください[[3]](#ch07-ref-3)[[7]](#ch07-ref-7)。起動時のほかにも、Windows Server 2016 version 1709 以降の W32Time は、`ClockHoldoverPeriod`（既定7,800秒）の間、どの入力プロバイダーからも新しいサンプルを得られなければ、時刻源の探索を自分でやり直します[[3]](#ch07-ref-3)。相手の探索に失敗したときは、`ResolvePeerBackoffMinutes`（既定15分）だけ待ってから探し直し、失敗が続くたびに待ち時間を倍にします。倍にする回数の上限は `ResolvePeerBackoffMaxTimes`（既定7回）です[[3]](#ch07-ref-3)。

<a id="ch07-domain-hierarchy-6060e36" name="ch07-domain-hierarchy-6060e36"></a>

#### 2.4.4 候補の点数と循環の防止

問い合わせで得た DC には、場所と性質に応じた点数が与えられます。同一サイトにあれば8、信頼できる時刻源として広告されていれば4、親ドメインにあれば2、PDC エミュレーターであれば1 で、点数は加算されます。たとえば、同一サイトにあり、信頼できる時刻源として広告されていない PDC は9点、信頼できる時刻源としても広告されていれば13点になります。この選び方は、場所、信頼性、ドメイン階層、役割で適格な候補を評価する考え方であり、往復遅延が最小の候補を選ぶ方式ではありません。取り得る最高の点数の候補を見つければ、以後の問い合わせを省きます[[2]](#ch07-ref-2)。

DC が上流の時刻源を選ぶ手順と点数の内訳を[図7-7](#figure-07-windows-time-09)に示します。

<a id="figure-07-windows-time-09" name="figure-07-windows-time-09"></a>

![図7-7 DC が上流の時刻源を選ぶ手順と点数](../images/07-windows-time-09.png)

**図7-7**　DC が上流の時刻源を選ぶ手順と点数

[図7-7](#figure-07-windows-time-09)から分かるとおり、DC は種類と場所ごとに最大6回問い合わせて候補を集め、点数が最も高い候補を上流に選びます。取り得る最高点の候補が見つかれば、それ以降の問い合わせは省きます。点数は同一サイトが8、信頼できる時刻源の広告が4、親ドメインが2、PDC エミュレーターが1 で加算されるため、同一サイトにある信頼できる時刻源の PDC は8＋4＋1の13点になります。[2.4.2節](#ch07-screen-verify-07-03-a-section)の[画面7-5a](#ch07-screen-verify-07-03-a)では、同じサイトにある2台目の DC から見た PDC エミュレーターがこれに当たります。選ばれる基準はこの点数であり、往復遅延の短さではありません。

[2.4.3節](#ch07-domain-hierarchy-9c83b48)の制約は、時刻の循環を防ぐためのものです。ここでいう循環とは、何台かの DC が、ほかの信頼できる時刻源と同期し直すことなく、同じ時刻を互いに渡し続ける状態をいいます[[2]](#ch07-ref-2)。信頼できる時刻源が同期するのは親ドメインだけで、PDC が同期するのは自分のドメインの信頼できる時刻源か親ドメインだけです。そのため、上流をたどると必ず親の方向、つまりフォレストルートへ向かいます。2台が互いを参照すると、同じ誤時刻を共有し続けて外部参照に戻れず、誤りを正せません。

時刻階層の根が外部の時刻源と同期するように構成されていなければ、根のコンピューターの内蔵時計がドメインの時刻を決めます[[2]](#ch07-ref-2)。[画面7-5a](#ch07-screen-verify-07-03-a)の PDC エミュレーターは、その状態です。上流をたどる正常な形と、この規則が防ぐ循環を[図7-8](#figure-07-windows-time-10)で比較します。

<a id="figure-07-windows-time-10" name="figure-07-windows-time-10"></a>

![図7-8 時刻の上流は親の方向へ向かう](../images/07-windows-time-10.png)

**図7-8**　時刻の上流は親の方向へ向かう

[図7-8](#figure-07-windows-time-10)のとおり、正常な構成では時刻が外部の時刻源からフォレストルートの PDC、さらに子ドメインの DC へと流れ、子ドメイン側から上流をたどると必ず親の方向のフォレストルートへ行き着きます。この構造を保つため、信頼できる時刻源は親ドメインの DC にしか同期せず、PDC エミュレーターは自ドメインの信頼できる時刻源か親ドメインにしか同期しない規則になっています。

信頼できる時刻源（Reliable）という設定は、時計の正確さを測った結果ではありません。DC を信頼できる時刻源として構成すると、Netlogon がその DC を信頼できる時刻源として広告し、ほかの DC は時刻源を探すときにそれを優先します[[2]](#ch07-ref-2)[[3]](#ch07-ref-3)。広告の内容は、`W32Time\Config` の `AnnounceFlags` のビットで決まります。`0x1` は常に時刻サーバー、`0x2` は自動で時刻サーバー、`0x4` は常に信頼できる時刻サーバー、`0x8` は自動で信頼できる時刻サーバーを表し、`0` は時刻サーバーとして広告しません。時刻サーバーとして広告していない機械は、信頼できる時刻サーバーとしても広告されません。既定値は `10`（`0x2`＋`0x8`）で、どちらも「自動」の値です。既定でも、信頼できる時刻サーバー（`GTIMESERV`）として広告するのは PDC エミュレーターだけで、一般の DC は時刻サーバー（`TIMESERV`）だけです（[4.3.1節](#ch07-observe-timeserv-rediscover)）。`w32tm /config /reliable:yes` で信頼できる時刻源にする設定は、DC でだけ意味を持ちます[[3]](#ch07-ref-3)。

この設定は「この DC を時刻の上流として選んでよい」という広告であり、その DC 自身が何に同期しているかとは関係しません。[画面7-4a](#ch07-screen-verify-07-02-a)の PDC エミュレーターは、`Server Role` が `576 (Reliable Time Service)` でありながら、時刻源は内蔵時計です。誤時刻の DC を信頼できるとして広告すれば下流へ誤りを広めるので、広告している役割と、実際に同期している参照の品質（`Source`）は、別々に確かめてください。

さらに詳しく：[3.1 高精度の時刻と仮想化](#ch07-precision-virtualization)、[第14章「操作マスターの仕組み」](14-operations-masters.md#ch14-overview)

実機で確かめる：[4.3 ドメインの時刻階層と再探索・親子 PDC 同期を確認する](#ch07-observe-domain-hierarchy)、[4.3.1 信頼できる時刻源の広告と再探索を確認する](#ch07-observe-timeserv-rediscover)、[4.3.2 子ドメイン PDC から親ドメイン DC への NTP 通信を確認する](#ch07-observe-child-pdc-time-sync-pktmon)

<a id="ch07-time-authentication" name="ch07-time-authentication"></a>

### 2.5 時刻の通信と認証

時刻の同期は UDP の NTP パケットで行われるため、応答が正規の時刻源から届いたものであることを検証する仕組みが時刻源の選択とは別に用意されています。ドメイン階層内の同期では認証付きの署名が付与され、同期本体と遠隔管理で使う通信ポートも分かれています。

<a id="ch07-time-authentication-1c553e5" name="ch07-time-authentication-1c553e5"></a>

#### 2.5.1 ドメインの時刻の認証

時刻の上流を正しく選んでも、途中で応答を偽られれば下流の時計は誤ります。そのため、ドメイン階層内の同期では、ドメインのセキュリティの仕組みを使って時刻パケットを認証します。メンバーが DC に時刻を要求すると、W32Time は認証済みの応答を求め、DC は Netlogon サービスが管理するコンピューターのセッション鍵で署名した応答を返します。応答に署名がない場合や署名が誤っている場合、その時刻は採用されず、失敗はイベントログに記録されます。NTP パケット自体は Netlogon の[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)の中をトンネルして運ばれるわけではなく、通常の NTP パケットに署名が付く形です。子ドメインの DC が親ドメインの DC から時刻を取るときは、ドメイン間の信頼アカウントのセッション鍵で署名されます[[2]](#ch07-ref-2)。この認証の拡張は MS-SNTP として仕様が公開されており、ドメインに参加していないコンピューターが既定で使う、署名のない NTP には含まれません[[7]](#ch07-ref-7)[[8]](#ch07-ref-8)。署名が付く同期と付かない同期の境目を[図7-9](#figure-07-windows-time-11)で比較します。

<a id="figure-07-windows-time-11" name="figure-07-windows-time-11"></a>

![図7-9 署名が付く同期と付かない同期](../images/07-windows-time-11.png)

**図7-9**　署名が付く同期と付かない同期

[図7-9](#figure-07-windows-time-11)のとおり、ドメイン階層内の同期では応答に署名が付きます。DC はメンバーへ返す応答に Netlogon サービスが管理するコンピューターのセッション鍵で署名し、子ドメインの DC が親ドメインの DC から時刻を取るときはドメイン間の信頼アカウントのセッション鍵で署名します。一方、手動で指定した外部の NTP サーバー（別フォレストを含む。[2.6.1節](#ch07-source-configuration-233b2cf)）や、`w32tm /stripchart` の測定用問い合わせ（[画面7-12a](#ch07-screen-verify-07-04-a)）には署名が付きません。署名はドメインの鍵を共有する相手どうしでしか使えず、認証が成功したからといって時刻そのものが正確とは限りません。

認証は、時刻回答が期待する相手に由来し、途中で改ざんされていないことを支えます。相手の参照時計が現実の UTC に対して正しいことまで保証するわけではありません。正規 DC が誤時刻なら、認証された誤時刻を配布できます。

時刻サービスの遠隔管理に使う MS-W32T と、同期パケットを認証する MS-SNTP は、役割の違う別のプロトコルです[[6]](#ch07-ref-6)[[8]](#ch07-ref-8)。`w32tm /query /computer:` で遠隔から状態を照会できたことは、管理用の RPC が届いたことを示すだけで、同期パケットの署名の検証に成功したことは示しません。同期が認証されているかは、同期する側で `w32tm /query /status /verbose` の `Time Source Flags`（[画面7-4b](#ch07-screen-verify-07-02-b)）や、イベントログに記録される認証の失敗で確認してください。

実機で確かめる：[4.4.1 測定用の問い合わせとサービス自身の同期の NTP パケット（送信元ポートの違い）](#ch07-screen-verify-07-04-a-section)

<a id="ch07-time-authentication-73998c0" name="ch07-time-authentication-73998c0"></a>

#### 2.5.2 プロトコルとポート

通常の NTP 同期は UDP 123 を使用します。組み込みの NTP クライアントは送信元ポートにも123だけを使い、`w32tm /stripchart` は組み込みの NTP クライアントの送信元ポート123と競合しないように一時的なポートを使います[[3]](#ch07-ref-3)。一方、Windows Time の遠隔制御・監視は RPC ベースの MS-W32T で行い[[6]](#ch07-ref-6)、同期パケットとは別の通信になります。そのため、UDP 123 の通信を許可していても、遠隔管理の通信が許可されているとは限りません。遠隔管理に使う RPC のポート要件は[第8章 2.7節](08-rpc.md#ch08-firewall-ports)を参照してください。

ファイアウォールでは、クライアントから時刻源への問い合わせと、その応答の両方が許可されている必要があります。ドメインの構成で同期する場合は、DC の探索と認証も必要になるので、DNS と Kerberos のポートも許可されている必要があります[[9]](#ch07-ref-9)。また、NTP を検査する装置が、Windows ドメインの認証拡張を含むパケット（[画面7-12a](#ch07-screen-verify-07-04-a)の162バイトのパケット）を正しく扱えるかも確かめる必要があります。NTP 用の外部通信を全機械から無制限に許可するより、根と中間階層の役割に応じて外部へ出られる機械を絞るほうが、偽の時刻源につながる経路を減らせます。

時刻源を名前で指定すると、DNS も依存先になり、DNS が誤った答えを返すと本来の時刻源へ到達できません。固定 IP で指定すれば DNS への依存は減りますが、時刻源を変えるたびに手作業で設定を直すことになります。名前で指定しても、固定 IP で指定しても、通信が認証されることや精度が確かめられることにはなりません。

さらに詳しく：[3.3 設定値・既定値・上限の一覧](#ch07-settings-limits)、[第8章「RPC の仕組み」](08-rpc.md#ch08-overview)

実機で確かめる：[4.4 時刻の通信と認証を確認する](#ch07-observe-time-authentication)、[4.3.2 子ドメイン PDC から親ドメイン DC への NTP 通信を確認する](#ch07-observe-child-pdc-time-sync-pktmon)

<a id="ch07-source-configuration" name="ch07-source-configuration"></a>

### 2.6 時刻源と同期の構成

ドメインの階層は、メンバーと大半の DC では追加設定なしで動作します。一方、階層の最上位であるフォレストルートの PDC や、ドメインに参加していないコンピューターでは、手動の時刻源、同期の種類（Type）、ポーリング間隔といった構成値で同期の振る舞いを明示的に決めます。

<a id="ch07-source-configuration-233b2cf" name="ch07-source-configuration-233b2cf"></a>

#### 2.6.1 手動で指定する時刻源

ドメインに参加していないコンピューターや、フォレストルート PDC のようにドメイン階層の上流を持たない機械では、時刻源を明示する構成が必要になります[[2]](#ch07-ref-2)[[3]](#ch07-ref-3)。手動 peer 一覧は、その機械がどの相手の時刻に依存するかを管理者が決めるものです。その相手が止まらないか、正確か、ネットワークで届くか、通信が保護されているか、誰が運用に責任を持つかによって、下流全体の時刻の品質が決まります。

手動で指定した時刻源は、専用の時刻プロバイダーを用意しない限り認証されないので、攻撃者に偽の応答を送られる余地があります[[2]](#ch07-ref-2)。別のフォレストの NTP サーバーを指定した場合も、署名に使う Kerberos のセッション鍵がないので、フォレストの信頼関係があっても通信は認証されません[[2]](#ch07-ref-2)。W32Time の NTP の通信は、HTTPS のように証明書で相手を検証する仕組みで守られているわけではありません。外部の時刻源を使う場合は、偽応答や参照源の改ざんが起こりうることを前提に、どの時刻源をどの経路で使うかを決める必要があります。

手動 peer 一覧の各相手には、`time.windows.com,0x9` のようにフラグを付けます。フラグの値は次のとおりで、足し合わせて使います[[3]](#ch07-ref-3)[[11]](#ch07-ref-11)。

| フラグ | 名前 | 意味 |
|---|---|---|
| `0x1` | SpecialInterval | `SpecialPollInterval` の間隔で問い合わせる（[2.6.5節](#ch07-source-configuration-50f0ca5)） |
| `0x2` | UseAsFallbackOnly | ほかの相手を使えないときだけ使う |
| `0x4` | SymmetricActive | symmetric active モードで要求を送る |
| `0x8` | Client | client モードで要求を送る |

NtpServer プロバイダーが有効なコンピューター（既定で時刻サーバーとして構成される DC を含む）は、symmetric active モードで同期の要求を送ります。Windows でない NTP サーバーの中には client モードの要求にしか応答しないものがあり、その相手とは同期できないこともあります。フォレストルートの PDC をそうした外部の NTP サーバーに同期させるときは、相手の名前に `0x8` を付けて client モードで要求させます[[11]](#ch07-ref-11)。

複数の peer を設定しても、一覧の件数を増やすだけで精度が上がるとは限りません。Windows Server 2016 以降の時刻同期のアルゴリズムは RFC の仕様に沿っており、複数の peer を使うなら3台以上を用意することが勧められています。2台しかない場合は、一方に `UseAsFallbackOnly`（0x2）のフラグを付けて優先度を下げます[[3]](#ch07-ref-3)。時刻源が安定していない場合や構成がよく設計されていない場合は、複数にしたことで精度がかえって悪くなることもあります。手動で参照できる時刻サーバーは10台までです[[7]](#ch07-ref-7)。各 peer の参照が互いに独立しているか、同じ障害の影響を受けないか、同じネットワークの非対称性を持たないかも考える必要があります。壊れた peer を多数置いても、単純な多数決で正しい時刻が選ばれるわけではありません。

<a id="ch07-source-configuration-d8add10" name="ch07-source-configuration-d8add10"></a>

#### 2.6.2 ハードウェアの参照と外部の基準

高精度で安定した根には、適切な外部 NTP サーバーやハードウェア参照が必要になります。Windows Time の NTP プロバイダーは、GPS などのハードウェアを直接つなぐことを既定ではサポートしません。ハードウェアの時計を使うには、それに対応したソフトウェアの時刻プロバイダーを用意するか、ネットワーク上で NTP サーバーとして動く GPS 機器などにフォレストルートの PDC を同期させます[[2]](#ch07-ref-2)。1ms の精度には、ネットワーク内の GPS 機器や時刻アプライアンスが必要で、既定の `time.windows.com` は安定した近くの時刻源にならないことがあります[[7]](#ch07-ref-7)。GPS などを利用した機器でも、機器の実精度、アンテナや信号品質、ホールドオーバー、ネットワーク出力、Windows との互換性によって結果が変わるので、機器の名前や種類だけで1ms を達成できるとはいえません[[4]](#ch07-ref-4)。

根が外部源を失うと、その内蔵時計に従って下流へ時刻を提供し続ける場合があります。短時間なら内蔵時計のずれは小さいものの、参照を失った状態が長く続けば、ずれは積み重なります。下流全体が互いに近い時刻でも、UTC からは徐々に離れることがあるため、根の参照状態を監視する必要があります。

同じ物理参照や同じ障害領域に依存する複数の時刻源は、1つが失われると全体が同じ影響を受けるので、冗長性になりません。冗長性が成り立つのは、参照系統が互いに独立しているときです。

<a id="ch07-source-configuration-ff1963d" name="ch07-source-configuration-ff1963d"></a>

#### 2.6.3 同期の種類（Type）と設定の由来

`Type` の値は、W32Time が同期先を選ぶ方式を決めます。`NT5DS` はドメイン階層に従い、`NTP` は `NtpServer` に列挙した相手に同期し、`AllSync` は利用できるすべての仕組みを使い、`NoSync` はほかの時刻源と同期しません。既定値は、ドメインメンバーが `NT5DS`、ドメインに参加していないコンピューターが `NTP` です[[3]](#ch07-ref-3)。ただし、実際の動作は `Type` の値だけでは決まりません。その機械がドメインに参加しているか、DC か PDC か、どの入力プロバイダーが有効か、peer 一覧に何があるか、ポリシーで値が上書きされていないかによって変わるので、これらを合わせて読む必要があります。`Type` の4つの値と、実際の動作を左右する要素を[図7-10](#figure-07-windows-time-12)に示します。

<a id="figure-07-windows-time-12" name="figure-07-windows-time-12"></a>

![図7-10 Type の値と同期先](../images/07-windows-time-12.png)

**図7-10**　Type の値と同期先

[図7-10](#figure-07-windows-time-12)のとおり、`NT5DS` はドメイン階層に従う設定でドメインメンバーの既定値、`NTP` は `NtpServer` に列挙した相手へ同期する設定で非ドメイン参加機の既定値です。`AllSync` はドメイン階層に同期しつつ、構成によっては階層と同期できなくなった際に `NtpServer` の時刻源へ切り替えます。`NoSync` は外部の時刻源と同期しません。

ドメインに参加していないコンピューターは、ドメイン階層に同期しようとはせず、既定で `time.windows.com` から時刻を取ります。ネットワークへの接続が断続的か、まったくないコンピューターでは、時刻の正確さを保証できません[[2]](#ch07-ref-2)。

`AllSync` は、すべての時刻源の時刻を平均する機能ではなく、ドメイン階層を使えなくなったときに `NtpServer` の時刻源へ切り替える設定です[[2]](#ch07-ref-2)。切り替え先の手動の時刻源が誤っていれば、ドメイン階層を失ったときに、その誤った時刻がドメインとの新しい不整合を作ります。

設定の由来も結果を左右します。グループポリシーで定義した値は、W32Time のレジストリにある既存の値より優先されます[[3]](#ch07-ref-3)。そのため、ポリシーで配っている値をローカルで変更しても、ポリシーが再び適用されると戻ることがあります。過去にドメインに参加していないコンピューターとして手動同期していた設定が、ドメイン参加後も残っている場合もあります[[3]](#ch07-ref-3)。`w32tm /query /configuration` は、実行時の構成の値と、その値の由来（ローカルかポリシーか）を表示するため[[3]](#ch07-ref-3)、現在値と由来を一度に確認できます。

実機で確かめる：[4.5.1 ポリシー適用前後の構成と由来](#ch07-screen-verify-07-05-a-section)

<a id="ch07-observe-w32time-policy-vs-local" name="ch07-observe-w32time-policy-vs-local"></a>

#### 2.6.4 ローカル構成とポリシー構成のレジストリの表示

ローカル設定の保存先（`HKLM:\SYSTEM\CurrentControlSet\Services\W32Time\Parameters`）と、GPO が書き込むポリシー設定の保存先（`HKLM:\SOFTWARE\Policies\Microsoft\W32time\Parameters`）は、次のコマンドで並べて表示できます（ポリシー適用前後の変化は[4.5.1節](#ch07-screen-verify-07-05-a-section)）。

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\W32Time\Parameters' |
    Select-Object Type, NtpServer |
    Format-List
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\W32time\Parameters' -ErrorAction SilentlyContinue |
    Select-Object Type, NtpServer |
    Format-List
```

<a id="ch07-screen-verify-07-10" name="ch07-screen-verify-07-10"></a>

![画面7-6 Services\W32Time\Parameters と Policies\Microsoft\W32time\Parameters の Type・NtpServer 比較](../images/captures/VERIFY-07-10.png)

**画面7-6**　Services\W32Time\Parameters と Policies\Microsoft\W32time\Parameters の Type・NtpServer 比較

[画面7-6](#ch07-screen-verify-07-10)では、`Services\W32Time\Parameters` に `Type : NT5DS` と `NtpServer : time.windows.com,0x9` が存在する一方、`Policies\Microsoft\W32time\Parameters` キーは存在せず何も返りません。ポリシーのキーがない状態では `w32tm /query /configuration` の由来表示がすべて `(Local)` になり、さらに `Type` が `NT5DS` であるためローカルの `NtpServer` に残っている `time.windows.com,0x9` は同期先の選択には使われず、ドメイン階層から DC が選ばれます。

ポリシー「Configure Windows NTP Client」の `NtpServer` の既定値は `time.windows.com,0x9` です[[3]](#ch07-ref-3)。ローカルの `NtpServer` の値は、OS の種類で違い、Windows Server 2025 のメンバーサーバーと DC は `0x8` です。W32Time のポリシーを適用していないドメインに参加したコンピューターで `reg query HKLM\SYSTEM\CurrentControlSet\Services\W32Time\Parameters /v NtpServer` を実行した結果は次のとおりです。どれも `Type` は `NT5DS` なので、この値は同期先の選択には使われません。

| コンピューター | `NtpServer` のローカルの値 |
| --- | --- |
| Windows 11 のドメインクライアント | `time.windows.com,0x9`（`0x1` SpecialInterval と `0x8` Client） |
| Windows Server 2025 のメンバーサーバー | `time.windows.com,0x8`（`0x8` Client） |
| Windows Server 2025 の DC | `time.windows.com,0x8`（`0x8` Client） |

**ポリシー キーの有無で変わる優先順と実効動作**

| レジストリ状態 | `w32tm /query /configuration` の由来 | 同期先の選ばれ方 |
|---|---|---|
| `Policies\...\W32time` キーなし（GPO オフ） | `(Local)` | `Services\W32Time\Parameters` の `Type` に従う（`NT5DS` ならドメイン階層、`NTP` なら `NtpServer`） |
| `Policies\...\W32time` キーあり（GPO オン） | `(Policy)` | ローカル設定よりポリシー側の `Type`・`NtpServer` が優先され、`w32tm /config` で変えてもポリシー適用で戻る |

<a id="ch07-source-configuration-50f0ca5" name="ch07-source-configuration-50f0ca5"></a>

#### 2.6.5 ポーリング間隔と補正間隔

W32Time では、時刻源へ問い合わせるポーリング間隔と、ローカル時計の位相補正を調整する間隔を別々の設定値で制御します。MinPollInterval と MaxPollInterval は log2秒で表すポーリング間隔の上下限であり、SpecialPollInterval は特定の peer フラグ（0x1）を使うときの秒単位の特別間隔です。既定値は、DC が MinPollInterval 6・MaxPollInterval 10、ドメインメンバーが10・15 で、W32Time はこの範囲の中で実際の間隔を増減させます。ビルド1703 以降では、SpecialPollInterval も MinPollInterval と MaxPollInterval の範囲に収められます[[3]](#ch07-ref-3)。UpdateInterval は時計の位相補正を調整する間隔で、DC の既定値100は1秒に当たります。これはネットワーク問い合わせを何秒ごとに送るかとは違います[[3]](#ch07-ref-3)[[5]](#ch07-ref-5)。

たとえば poll 間隔の値6 は log2 の指数として64秒を意味しており、設定値の6 をそのまま6秒と読み違えないよう注意が要ります。また64秒ごとに問い合わせる構成であっても、その間ローカル時計が無補正のまま止まっているわけではなく、直前までに取得した情報に基づく clock discipline が働き続けています。

高精度の同期を構成する際は、MinPollInterval と MaxPollInterval を6、SpecialPollInterval を64、UpdateInterval を100 などに設定する構成が用いられます[[5]](#ch07-ref-5)。ただしこれは高精度目標に対応した構成であり、全ドメインの既定保証値ではありません。ポーリングを頻繁にすると NTP の通信が増え、バッテリーで動く機器では時計が不安定になって電力の消費も増えるので、クライアントの既定の設定は変更しないのが原則です[[7]](#ch07-ref-7)。対象 OS、プロバイダー、ポリシーを確かめ、高精度が必要な機械とその上流の時刻サーバーに絞って適用する必要があります。

<a id="ch07-screen-verify-07-06-section" name="ch07-screen-verify-07-06-section"></a>

#### 2.6.6 ポーリング間隔の値と時間の単位の表示

DC（`dc02`）の同期先 peer の状態・実行時ポーリング間隔と、レジストリの `MinPollInterval` の設定値は次のコマンドで表示できます。

```powershell
w32tm /query /computer:dc02.ad.example.com /peers
reg query \\dc02.ad.example.com\HKLM\SYSTEM\CurrentControlSet\Services\W32Time\Config /v MinPollInterval
```

<a id="ch07-screen-verify-07-06" name="ch07-screen-verify-07-06"></a>

![画面7-7 ポーリング間隔の 6 が64秒であることを読む](../images/captures/VERIFY-07-06.png)

**画面7-7**　ポーリング間隔の 6 が64秒であることを読む

[画面7-7](#ch07-screen-verify-07-06)では、2台目の DC の peer は PDC エミュレーターの1台で、`State` は `Active`、`Stratum` は1 です。`PeerPoll Interval` と `HostPoll Interval` は `10 (1024s)`、レジストリの `MinPollInterval` は `0x6` で、どちらも log2 の指数で表されており、括弧内の秒数は2 のべき乗になっています。`MinPollInterval` の6（64秒）は下限の設定であり、実際の間隔は、DC の MaxPollInterval の既定値と同じ10（1,024秒）まで延びています。[画面7-4a](#ch07-screen-verify-07-02-a)の PDC エミュレーターでは `Poll Interval` が `6 (64s)`、[画面7-4b](#ch07-screen-verify-07-02-b)のクライアントでは `11 (2048s)` と表示されていたように、実際の間隔は機械の役割と状態によって異なります。

**ポーリング設定の切り替えで変わる間隔**

| 設定の状態 | ポーリング間隔の動き | 確認できる結果 |
|---|---|---|
| 既定（動的調整：DC は `6`〜`10`、メンバーは `10`〜`15`） | 同期が安定するにつれて下限から上限まで段階的に広がる | `w32tm /query /peers` の `HostPoll Interval` が `10 (1024s)` や `14 (16384s)` になる |
| 高精度向け（`MinPollInterval`=`6`・`MaxPollInterval`=`6`、または `SpecialPollInterval`=`64`＋フラグ `0x1` オン） | 64秒ごとの短い間隔で問い合わせ続ける | `HostPoll Interval` が `6 (64s)` に固定され、NTP パケット数が増える |

検証用の環境で間隔の変化を確かめるときは、変更前に `Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\W32Time\Config'` の `MaxPollInterval` の現在値を控えてください。次に `MaxPollInterval` を一時的に `6` へ変更し、`w32tm /config /update` を実行します。`w32tm /query /peers` で `HostPoll Interval` が `6 (64s)` に縮まることを確認した後は、控えた元の値へ戻して再度 `w32tm /config /update` を実行してください。

<a id="ch07-source-configuration-610fff7" name="ch07-source-configuration-610fff7"></a>

#### 2.6.7 同期の停止と NoSync

同期を停止することと W32Time サービスを停止することは異なります。`Type` を `NoSync` にすると、ほかの時刻源から時計を補正しなくなりますが、サービスは動き続けるため、NtpServer による時刻の提供や管理機能は、その構成に従って残る場合があります。サービスを停止すれば、取得と提供の双方が止まります[[1]](#ch07-ref-1)[[2]](#ch07-ref-2)[[3]](#ch07-ref-3)。他社の NTP 製品を使う場合は、W32Time が動いている間は UDP 123 を W32Time が確保し続けるので、W32Time を無効にする必要があります[[2]](#ch07-ref-2)。

停止した機械の時計は自身のハードウェアや仮想時計に従って進み、基準からの偏差が増える可能性があります。短時間の停止を許せるかは、時計の漂流とアプリケーションの要件によります。下流がその機械を時刻源にしている場合、下流は別の時刻源を選ぶか、同期を失うことになります。

時刻階層の根を `NoSync` にすることは、その根が自分の内蔵時計を信頼するという意味になります。根が `NoSync` でなく、ほかの時刻源とも同期できない場合、クライアントはその根の時刻を信頼できないとして受け付けません。ただし、クライアントが信頼できる時刻源と認めている時刻サーバーは、同期していなくても信頼されます[[2]](#ch07-ref-2)。

かつてはダイヤルアップの通話料を避けるため、あるいは保守で時刻源が止まる間のイベントログのエラーを避けるために同期を止める運用例がありました[[2]](#ch07-ref-2)。前者は当時の回線事情によるものです。現在のネットワーク制約でも無断外部通信を抑える必要はありますが、時刻障害の警告を消す目的で同期を永久停止すると、下流の時刻が UTC から離れていく問題を隠すことになります。正しい時刻源の用意、通信の許可、管理責任の明確化のほうが、問題の解決になります。

さらに詳しく：[3.1 高精度の時刻と仮想化](#ch07-precision-virtualization)、[3.3 設定値・既定値・上限の一覧](#ch07-settings-limits)

実機で確かめる：[4.5 時刻源とポリシーによる構成の変化を確認する](#ch07-observe-source-configuration)

<a id="ch07-observations" name="ch07-observations"></a>

### 2.7 状態の確認に使う値とコマンド

時刻同期の障害を切り分けるときは、現在採用中の時刻源、署名の有無、実効構成の同期種別と設定の由来、および測定値（遅延・オフセット）を分けて確認します。`Source` と最後に同期した時刻は現在の時刻源と同期の時点を、`Time Source Flags` は同期の応答が署名で認証されたかを、`Type` と `Local`・`Policy` の表示は同期の種類と設定の由来を示します。`stripchart` の偏差と往復遅延は測定値であり、サービスが採用した値とは限りません。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| `Source` と最後に同期に成功した時刻 | 現在の時刻源と、そのサービスが最後に同期できた時点 | `w32tm /query /status /verbose`（[画面7-4a](#ch07-screen-verify-07-02-a)） | [2.3.7節](#ch07-screen-verify-07-02-a-section)、[4.6.1節](#ch07-diagnosis-339b9fb) |
| `Time Source Flags` の `SignatureAuthenticated` | 同期に使った応答が署名で認証されたこと | `w32tm /query /status /verbose`（[画面7-4b](#ch07-screen-verify-07-02-b)） | [2.3.6節](#ch07-clock-discipline-7fb9f23)、[2.3.7節](#ch07-screen-verify-07-02-a-section) |
| `Type` と `Local`・`Policy` の表示 | 実効構成の同期の種類と、設定値の由来 | `w32tm /query /configuration`（[画面7-14a](#ch07-screen-verify-07-05-a)〜[画面7-14c](#ch07-screen-verify-07-05-c)） | [2.6.3節](#ch07-source-configuration-ff1963d)、[4.5.1節](#ch07-screen-verify-07-05-a-section) |
| 測定時の偏差と往復遅延 | 問い合わせ相手との測定値。サービスによる採用や認証の成否とは別 | `w32tm /stripchart`（[画面7-8](#ch07-screen-verify-07-01)） | [2.3.1節](#ch07-clock-discipline-99342a3)、[4.2.1節](#ch07-screen-verify-07-01-section) |
| 位相補正の上限値 | 1回の同期で時計を補正できる最大のずれ幅 | `W32Time\Config` の `MaxPosPhaseCorrection`・`MaxNegPhaseCorrection`（[画面7-3](#ch07-screen-verify-07-09)） | [2.3.4節](#ch07-clock-discipline-b8fc2c5)、[2.3.5節](#ch07-observe-w32tm-phase-correction) |

<a id="ch07-details" name="ch07-details"></a>

## 3. 詳細：高精度時刻同期の条件とパラメータ

<a id="ch07-precision-virtualization" name="ch07-precision-virtualization"></a>

### 3.1 高精度の時刻と仮想化

前提：[2.3 時刻の測定と時計の補正](#ch07-clock-discipline)、[2.4 ドメインの時刻の階層](#ch07-domain-hierarchy)、[2.6 時刻源と同期の構成](#ch07-source-configuration)

既定の W32Time が目指すのは、Kerberos などドメインの用途に足りる時刻の一致です。ミリ秒単位の高精度な時刻同期を求める場合は、OS のサポート境界を満たす経路設計に加え、仮想マシンにおけるホスト側からの時刻入力の扱いも制御する必要があります（仮想化された DC を復元から守る仕組みは[第26章 2.3節](26-virtualized-domain-controllers.md#ch26-vm-generation-id)で扱います）。

<a id="ch07-precision-virtualization-fd85156" name="ch07-precision-virtualization-fd85156"></a>

#### 3.1.1 高精度対応の経緯と現在

Windows Server 2012 R2 以前の W32Time は、Kerberos に必要な整合と一般的なドメイン内時刻を満たす設計であり、ミリ秒単位の高精度アプリケーション要件を保証するものではありませんでした。Windows 10 1607、Windows Server 2016 1607 以降では、高精度時刻を達成する構成とサポート境界が大きく改善されました[[4]](#ch07-ref-4)[[5]](#ch07-ref-5)。

正しい条件の下では1秒、50ms、1ms の目標がサポートされます。これは2016 以降の全 PC が既定設定で UTC に対して常時1ms 以内という保証ではありません。標準設定の目的は引き続き一般の Kerberos・ドメイン用途であり、高精度にはエンドツーエンドの構成が必要になります[[5]](#ch07-ref-5)。

Windows Server 2019、2022、2025 でも、新しい OS を入れただけで下流まで自動的に1ms になるわけではありません。高精度の条件は経路の全体にかかるので、根の参照、途中の全 Windows 時刻サーバー、対象機、仮想化ホスト、ネットワークと負荷が、それぞれ条件を満たす必要があります[[4]](#ch07-ref-4)[[5]](#ch07-ref-5)。

<a id="ch07-precision-virtualization-c3ab4f6" name="ch07-precision-virtualization-c3ab4f6"></a>

#### 3.1.2 公式のサポート境界

1秒目標では、対象機が2016/Windows 10 以降で、互換性のある高精度参照へ至る NTP 階層を使い、階層内の Windows 機械を高精度資料どおりに構成します。累積の片方向遅延は100ms を超えないという条件があります。累積の遅延は、対象から根の時刻源まで、NTP のクライアントとサーバーの組ごとの片方向の遅延を足したものです[[4]](#ch07-ref-4)[[5]](#ch07-ref-5)。

50ms 目標ではさらに、対象機と時刻源の間のネットワーク遅延が5ms より良好、対象が stratum 5以内、高精度参照まで6以下のネットワーク hop、各 stratum の一日平均 CPU 使用率90%以下などの条件があります。仮想化ではホストの一日平均 CPU も90%以下という条件が加わります。

1ms 目標ではさらに厳しく、対象と時刻源の間のネットワーク遅延が0.1ms より良好、stratum 5以内、高精度参照まで4以下のネットワーク hop、各 stratum と仮想化ホストの一日平均 CPU 80%以下などの条件があります。前段の条件も継承し、該当節の厳しい条件が優先されます。条件はすべて満たす必要があるので、どれか1つを満たしただけでは、その精度のサポート境界に入っているとはいえません[[4]](#ch07-ref-4)。

根の参照から対象機までの経路と、3つの高精度目標が課す遅延・負荷の条件を[図7-11](#figure-07-windows-time-13)に示します。

<a id="figure-07-windows-time-13" name="figure-07-windows-time-13"></a>

![図7-11 高精度の条件がかかる経路](../images/07-windows-time-13.png)

**図7-11**　高精度の条件がかかる経路

[図7-11](#figure-07-windows-time-13)のとおり、高精度の参照から対象機までの区間ごとの遅延を d1・d2・d3 とすると、1秒目標では根までの全経路（d1〜d3 の合計）の片方向遅延が100ms 以下であることを求めます。一方、50ms 目標と1ms 目標では対象機と直近の時刻サーバーの間の d3 に当たるネットワーク遅延だけを見て、それぞれ5ms より良好、0.1ms より良好であることを条件とします。資料は、この遅延が片方向か往復かを明記していません[[4]](#ch07-ref-4)。あわせて stratum や hop 数の上限、CPU 使用率の条件もかかり、仮想マシンでは仮想化ホストの一日平均 CPU 使用率も条件に含まれます（50ms 目標は90%以下、1ms 目標は80%以下）。

ここで、ネットワーク hop と時刻 stratum は別の数です。また、50ms と1ms の目標にある「時刻源との間のネットワーク遅延」は対象と直近の時刻源の間の値であり、1秒の目標にある累積遅延は根までの全経路の値です。両者を取り違えると、条件を満たしているかを誤って判断します。引用した数値は公式のサポート境界であり、個別の環境での実測結果を保証するものではありません。

Secure Time Seeding は、SSL ハンドシェイクのデータから大まかな時刻を推定する機能で、`HKLM\SYSTEM\CurrentControlSet\Services\W32Time\Config\UtilizeSslTimeData` で制御します。既定値は、Windows Server 2016〜2022 と Windows クライアントが `1`（有効）で、Windows Server 2025 では `0`（無効）に変更されています[[3]](#ch07-ref-3)。高精度の構成では、 `UtilizeSslTimeData` を `0` にして外部 TLS 通信からの時刻推定を止めることが要件に含まれます[[5]](#ch07-ref-5)。

<a id="ch07-precision-virtualization-1dafb32" name="ch07-precision-virtualization-1dafb32"></a>

#### 3.1.3 仮想化の影響

仮想マシンでは、ゲストの NTP 入力とホストからの時刻入力が関係します。仮想 CPU のスケジューリング、停止・再開、ホスト負荷、移動、仮想時計の扱いがサンプル品質へ影響します。ゲスト OS だけ新しくても、古いホストや過負荷の基盤を含む高精度階層が同じ条件を満たすとはいえません[[5]](#ch07-ref-5)。

ゲスト OS の W32Time に時刻が入る2つの経路を[図7-12](#figure-07-windows-time-02)に示します。

<a id="figure-07-windows-time-02" name="figure-07-windows-time-02"></a>

![図7-12 仮想マシンの2つの時刻入力](../images/07-windows-time-02.png)

**図7-12**　仮想マシンの2つの時刻入力

[図7-12](#figure-07-windows-time-02)が示すように、仮想マシンのゲスト OS では、上流の時刻源からの NTP 入力（NtpClient）と、仮想化ホストからの入力（VMICTimeProvider）という2つの入力プロバイダーが W32Time へ時刻サンプルを渡します。集まったサンプルは Windows Time Service Manager から Clock Discipline へ渡され、選ばれたサンプルに基づいてシステム時計が補正されます。ホストからの入力は NTP パケットとは別経路で届くため、実際の動作は仮想化基盤の構成によって決まります。

仮想 DC では、ホストとゲストの間で循環が起きやすくなります。ホストが自分の上で動くゲスト DC を上流時刻源にし、そのゲストがホストから時刻を受け取ると、両者は互いの時刻を渡し合うだけになります。そのため、ホストと DC の両方で、実際に選ばれている時刻源を確かめる必要があります。

Hyper-V の時刻の同期（ゲストの `VMICTimeProvider`）や他社仮想化基盤のホスト時刻同期の扱いは、ゲストのバージョン・役割・基盤によって異なります。統合サービスを一律に無効化することが、すべての現行 OS と基盤で正しいわけではありません[[7]](#ch07-ref-7)。

| 対象 | `VMICTimeProvider`／ホスト時刻同期の扱い |
| --- | --- |
| Hyper-V 上の Windows Server 2012 R2 以前のドメイン参加ゲスト（PDC 以外） | `VMICTimeProvider` を無効にするのが基本 |
| Hyper-V 上の Windows Server 2012 R2 以前の仮想化した PDC | ホストが最も安定した時刻源になるため、`VMICTimeProvider` を有効のまま残す |
| Hyper-V 上の Windows Server 2016 以降のドメイン参加ゲスト | ホストが報告する stratum を見て、ホストとドメインの時刻源のうちより正確なほうを選ぶ |
| オンプレミスのフォレストに属する Azure の DC、他社の仮想化基盤 | ホストとゲストの間の時刻の同期を無効にすることが推奨される[[7]](#ch07-ref-7) |

[VM-Generation ID](../GLOSSARY.md#term-vm-generation-id)（[第26章 2.3節](26-virtualized-domain-controllers.md#ch26-vm-generation-id)）による AD DS の復元保護と、時刻補正は別の仕組みです。Generation ID が正しく処理されたから時刻が正しいとは限りませんし、NTP 同期できたから更新シーケンス番号（USN）ロールバックの危険が解消されたともいえません。

<a id="ch07-precision-virtualization-3181878" name="ch07-precision-virtualization-3181878"></a>

#### 3.1.4 高精度の測定結果の報告

高精度を達成したと報告するときは、目標が UTC に対する精度なのか、特定の社内参照との相対差なのかを明示する必要があります。参照源自身の UTC 誤差が未確認なら、端末と参照の差が小さいことだけでは、UTC に対する1ms 達成を報告できません。報告には、根の品質、対象 OS、全中間時刻サーバー、仮想化ホスト、ネットワーク段数、stratum、負荷条件を対応付けて載せます[[4]](#ch07-ref-4)[[5]](#ch07-ref-5)。

測定期間中の平均や最良値に加えて、最大偏差、外れ値、参照切替、同期喪失、復帰時の挙動も調べる必要があります。たとえば平常時に0.5ms でも、毎晩のバックアップ負荷で大きく外れるなら「常時1ms」とは報告できません。一日平均 CPU が条件内でも、個別の負荷ピークがサンプルをどの程度乱すかは実測して解釈する必要があります。

往復遅延から片方向遅延を推定する場合は、対称性の仮定を報告へ併記します。平均の往復遅延が低いことだけでは、往路と復路の非対称誤差がゼロとはいえません。NTP 階層に複数の中間サーバーがあるなら、対象と直近源の1組だけでなく、根までの各段を確認する必要があります。公式のサポート境界は全経路に条件が付いています。

仮想化環境ではゲストの状態照会に加えて、ホスト側で有効になっている参照と負荷も記録する必要があります。ホストの停止や移動、スナップショット、再開を含む試験は業務への影響が大きいため、測定計画の段階と実際に変更を加える段階を分け、達成報告には実際に確かめた条件の範囲だけを含めます。

最後に、現在の時刻源（`Source`）が意図した設定と一致しているかを確かめます。設定一覧に外部 peer があっても、その peer が今選ばれているとは限りません。たとえば `AllSync` の構成では、ドメイン階層と同期できている間は `NtpServer` の peer へ切り替わりません（[2.6.3節](#ch07-source-configuration-ff1963d)）。報告には、参照切替を含めて、構成の意図とサービスが実際に採用した状態を分けて載せます。

<a id="ch07-clock-discipline-8e513cb" name="ch07-clock-discipline-8e513cb"></a>

### 3.2 偏差と遅延の計算例

前提：[2.3 時刻の測定と時計の補正](#ch07-clock-discipline)

[2.3.1節](#ch07-clock-discipline-99342a3)の測定モデルは、次の式で表せます。これは理解のために単純化したモデルであり、W32Time の実装そのものを再現するものではありません。記号は前の節と同じく、t1 をクライアント送信、t2 をサーバー受信、t3 をサーバー送信、t4 をクライアント受信とします。サーバーとクライアントの真の時計差をθ、往路の遅延を d1、復路を d2 とすると、t2−t1 はθ+d1、t3−t4 はθ−d2 として考えられます[[2]](#ch07-ref-2)。

t2−t1 と t3−t4 を平均した偏差推定はθ+(d1−d2)/2 となります。往復遅延の推定は(t4−t1)−(t3−t2)、すなわち d1+d2 となります。サーバーの処理時間を引く理由と、非対称遅延が時計差に混ざる理由をこの2式で説明できます。

具体的に、d1=2ms、d2=18ms という非対称な遅延があったとすると、往復遅延は20ms になり、対称と仮定して出した偏差には−8ms の誤差が含まれてしまいます。往復遅延が20ms だと分かっても、往路が2ms で復路が18ms なのか、その逆なのかを、1回の交換だけで区別することはできません。往路と復路の遅延が対称な場合と非対称な場合の違いを[図7-13](#figure-07-windows-time-07)で比較します。

<a id="figure-07-windows-time-07" name="figure-07-windows-time-07"></a>

![図7-13 往路と復路の遅延が違うと偏差に誤差が出る](../images/07-windows-time-07.png)

**図7-13**　往路と復路の遅延が違うと偏差に誤差が出る

[図7-13](#figure-07-windows-time-07)のとおり、サーバーの時計が 20ms 進んでいる同じ条件でも、往復遅延の偏りによって推定偏差が変わります。往路・復路ともに2ms の対称な遅延であれば、推定偏差は実際の差20ms に一致します。一方、往路2ms・復路18ms のように非対称な場合、対称と仮定して計算した偏差は12ms となり、実際の20ms より8ms 小さく見積もられます。1回の交換で観測できるのは合計の往復遅延20ms だけであり、片道ごとの内訳は判別できません。なお、対称仮定による誤差は最大でも往復遅延の半分に収まります。

多数サンプルのフィルターと clock selection は変動する遅延や異常参照を扱いますが、毎回一定の片方向非対称がある場合、それをサンプル平均だけでゼロにできる保証はありません。1ms 目標には、非常に低い遅延、少ない hop、負荷の条件が要求されます[[4]](#ch07-ref-4)。

この計算では、偏差と遅延をミリ秒で扱います。NTP の stratum（[2.3.6節](#ch07-clock-discipline-7fb9f23)）は参照階層の段数、W32Time の poll 設定（[2.6.5節](#ch07-source-configuration-50f0ca5)）は log2秒で表す取得の間隔、時計補正の更新間隔（`UpdateInterval`）は別の周期で、偏差や遅延とは別の量です。測定結果を報告するときは、これらを単位とともに別々に載せてください。

対称と仮定した誤差の上限は、サーバーの参照時計そのものの誤差、タイムスタンプ処理の誤差、サンプル間の時計漂流を含みません[[7]](#ch07-ref-7)。往復遅延だけからアプリケーションの UTC 精度の全上限を証明することはできません。

直近の時刻源との測定を繰り返して小さい偏差を確認できても、その時刻源がさらに上流に対して持つ偏差は別に加わることがあります。高精度を評価するときは、根までの参照経路と各段の品質を対応付け、終端の1組の測定だけで全階層の精度を保証しないようにします。

実機で確かめる：[4.2.1 stripchart による遅延とオフセットの確認](#ch07-screen-verify-07-01-section)

<a id="ch07-settings-limits" name="ch07-settings-limits"></a>

### 3.3 設定値・既定値・上限の一覧

前提：[2.3 時刻の測定と時計の補正](#ch07-clock-discipline)、[2.4 ドメインの時刻の階層](#ch07-domain-hierarchy)、[2.6 時刻源と同期の構成](#ch07-source-configuration)

時刻源を選ぶ設定、受け取った時刻で時計を補正する設定、および通信条件は別々の項目です。次の表は、グループポリシーや手動設定で上書きしていない場合の既定値と上限です[[2]](#ch07-ref-2)[[3]](#ch07-ref-3)[[7]](#ch07-ref-7)[[9]](#ch07-ref-9)。ポリシー「Global Configuration Settings」を有効にすると、ポリシーの既定値（`MaxPosPhaseCorrection` と `MaxNegPhaseCorrection` が172,800秒、`MinPollInterval` が6、`MaxPollInterval` が10、`UpdateInterval` が100 など、表の DC の値と同じもの）が書き込まれます。DC 以外のメンバーにこのポリシーを当てると、表のメンバーの既定値とは違う値で動きます[[3]](#ch07-ref-3)[[12]](#ch07-ref-12)。

| 項目・設定 | 既定値・上限と適用条件 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| NTP 通信ポート | UDP 123。W32Time 自身の同期は送信元・宛先とも123、`w32tm /stripchart` は送信元に一時ポートを使用[[3]](#ch07-ref-3)[[9]](#ch07-ref-9) | [2.5.2 プロトコルとポート](#ch07-time-authentication-73998c0) | [4.4.1](#ch07-screen-verify-07-04-a-section)、[4.3.2](#ch07-observe-child-pdc-time-sync-pktmon) |
| Kerberos の時刻許容差 | 既定5分（ドメインポリシー `Maximum tolerance for computer clock synchronization` で変更可） | [2.1.2 AD が時刻の一致を必要とする処理](#ch07-time-in-ad-318f224) | [第31章 4.9](31-kerberos.md#ch31-observe-clock-skew) |
| `Type` | ドメインメンバーは `NT5DS`、ドメインに参加していないコンピューターは `NTP`[[3]](#ch07-ref-3) | [2.6.3 同期の種類（Type）と設定の由来](#ch07-source-configuration-ff1963d) | [4.5.1](#ch07-screen-verify-07-05-a-section)、[2.6.4](#ch07-observe-w32time-policy-vs-local) |
| 手動指定の時刻サーバー数（`NtpServer`） | 最大10台。複数指定する場合は3台以上を推奨（2台のみの場合は片方に `0x2` `UseAsFallbackOnly` を付ける）[[3]](#ch07-ref-3)[[7]](#ch07-ref-7) | [2.6.1 手動で指定する時刻源](#ch07-source-configuration-233b2cf) | [4.5.1](#ch07-screen-verify-07-05-a-section)、[2.6.4](#ch07-observe-w32time-policy-vs-local) |
| `NtpServer` の相手ごとのフラグ | `0x1` SpecialInterval、`0x2` UseAsFallbackOnly、`0x4` SymmetricActive、`0x8` Client。client モードにしか応答しない NTP サーバーには `0x8` を付ける[[3]](#ch07-ref-3)[[11]](#ch07-ref-11) | [2.6.1 手動で指定する時刻源](#ch07-source-configuration-233b2cf) | ― |
| DC の上流探索と点数 | 最大6段階の問い合わせ。同一サイト `+8`、信頼できる時刻源 `+4`、親ドメイン `+2`、PDC エミュレーター `+1` を加算[[2]](#ch07-ref-2) | [2.4.3 DC による時刻源の探索](#ch07-domain-hierarchy-9c83b48)、[2.4.4 候補の点数と循環の防止](#ch07-domain-hierarchy-6060e36) | [2.4.2](#ch07-screen-verify-07-03-a-section)、[4.3.1](#ch07-observe-timeserv-rediscover) |
| `CrossSiteSyncFlags` | 自サイトの外の時刻源の使い方。`0` None、`1` PdcOnly、`2` All（既定）。`Type` が `NT5DS` のときだけ使われる[[3]](#ch07-ref-3)[[12]](#ch07-ref-12) | [2.4.3 DC による時刻源の探索](#ch07-domain-hierarchy-9c83b48) | ― |
| `AnnounceFlags` | 時刻サーバー・信頼できる時刻サーバーとしての広告。`0x1` 常に時刻サーバー、`0x2` 自動で時刻サーバー、`0x4` 常に信頼できる、`0x8` 自動で信頼できる。既定 `10`（`0x2`＋`0x8`）[[3]](#ch07-ref-3) | [2.4.4 候補の点数と循環の防止](#ch07-domain-hierarchy-6060e36) | [4.3.1](#ch07-observe-timeserv-rediscover) |
| `ClockHoldoverPeriod` | Windows Server 2016 version 1709 以降。既定7,800秒。この間どの入力プロバイダーからも新しいサンプルを得られないと、時刻源を探し直す[[3]](#ch07-ref-3) | [2.4.3 DC による時刻源の探索](#ch07-domain-hierarchy-9c83b48) | ― |
| `ResolvePeerBackoffMinutes`、`ResolvePeerBackoffMaxTimes` | 相手の探索に失敗したときの最初の待ち時間（既定15分）と、待ち時間を倍にする回数の上限（既定7回）[[3]](#ch07-ref-3) | [2.4.3 DC による時刻源の探索](#ch07-domain-hierarchy-9c83b48) | ― |
| `MaxAllowedPhaseOffset` | ドメインメンバーは300秒、ドメインに参加していないコンピューターは1秒。偏差がこの値を超えると時刻を直接設定する。この値以下でも、位相補正量が SystemClockRate の半分を超えると直接設定になる[[3]](#ch07-ref-3) | [2.3.3 時刻源の選択と時計の補正](#ch07-clock-discipline-d06c77d) | [2.3.5](#ch07-observe-w32tm-phase-correction) |
| `MaxPosPhaseCorrection`、`MaxNegPhaseCorrection` | DC は172,800秒（48時間）、ドメインに参加していないコンピューターは54,000秒（15時間）、DC 以外のドメインメンバーは `0xFFFFFFFF`（上限なし）[[3]](#ch07-ref-3) | [2.3.4 大きな偏差とスパイク](#ch07-clock-discipline-b8fc2c5) | [2.3.5](#ch07-observe-w32tm-phase-correction) |
| `LargePhaseOffset` | 既定 `50,000,000`（100ナノ秒単位で5秒）。これ以上の急なずれをスパイクとみなす閾値[[3]](#ch07-ref-3) | [2.3.4 大きな偏差とスパイク](#ch07-clock-discipline-b8fc2c5) | [2.3.5](#ch07-observe-w32tm-phase-correction) |
| `SpikeWatchPeriod` | 既定900秒（15分）。スパイクとみなしたずれを正しい変化として受け入れるまでの継続時間[[3]](#ch07-ref-3) | [2.3.4 大きな偏差とスパイク](#ch07-clock-discipline-b8fc2c5) | [2.3.5](#ch07-observe-w32tm-phase-correction) |
| `MinPollInterval`、`MaxPollInterval` | log2秒の指数。DC は既定 `6`〜`10`（64〜1,024秒）、ドメインメンバーは既定 `10`〜`15`（1,024〜32,768秒）[[3]](#ch07-ref-3) | [2.6.5 ポーリング間隔と補正間隔](#ch07-source-configuration-50f0ca5) | [2.6.6](#ch07-screen-verify-07-06-section) |
| `UpdateInterval` | 時計の位相補正を調整する間隔（1/100秒単位）。DC 既定 `100`（1秒）、ドメインメンバー既定 `30,000`（300秒）、非ドメイン参加機既定 `360,000`（3,600秒）[[3]](#ch07-ref-3)[[5]](#ch07-ref-5) | [2.6.5 ポーリング間隔と補正間隔](#ch07-source-configuration-50f0ca5)、[3.1 高精度の時刻と仮想化](#ch07-precision-virtualization) | ― |
| `UtilizeSslTimeData` | SSL 通信の時刻情報を使う Secure Time Seeding の有効／無効。Windows Server 2016〜2022 と Windows クライアントは既定 `1`（有効）、Windows Server 2025 は既定 `0`（無効）[[3]](#ch07-ref-3)[[5]](#ch07-ref-5) | [3.1 高精度の時刻と仮想化](#ch07-precision-virtualization) | ― |
| `LocalClockDispersion` | 内蔵時計のみを時刻源とするときに仮定する誤差。既定10秒[[3]](#ch07-ref-3) | [2.3.6 stratum と品質の指標](#ch07-clock-discipline-7fb9f23) | [2.3.7](#ch07-screen-verify-07-02-a-section) |

Windows Server 2016〜2025 における W32Time の主な既定値と仕様差は次のとおりです。

| 項目 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
| --- | --- | --- | --- | --- |
| 高精度時刻同期のサポート境界（1秒／50ms／1ms） | 1607 以降で対応[[4]](#ch07-ref-4)[[5]](#ch07-ref-5) | 対応 | 対応 | 対応 |
| Hyper-V ドメイン参加ゲストの `VMICTimeProvider` | Stratum 比較でホストとドメインの正確なほうを選択[[7]](#ch07-ref-7) | 同左 | 同左 | 同左 |
| Secure Time Seeding（`UtilizeSslTimeData`）既定値 | `1`（有効）[[3]](#ch07-ref-3) | `1`（有効）[[3]](#ch07-ref-3) | `1`（有効）[[3]](#ch07-ref-3) | `0`（無効）[[3]](#ch07-ref-3) |

<a id="ch07-hands-on" name="ch07-hands-on"></a>

## 4. 実機で確かめる：時刻同期の動作と設定による違い

<a id="ch07-ho-tools" name="ch07-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章のコマンド例では、`dc01.ad.example.com` をフォレストルートドメインの PDC エミュレーター、`eu-dc01` を子ドメインの PDC エミュレーターとして扱います。パケット解析を行う[4.4.1節](#ch07-screen-verify-07-04-a-section)では、`pktmon` に加えて `tshark` を使います。複数の機能にまたがる症状は、[第70章](70-troubleshooting-diagnostics.md#ch70-overview)から確認できます。

イベントビューアー（`eventvwr.msc`）の **Windows ログ → System** で、ソースが `Microsoft-Windows-Time-Service` のイベントを見ると、時刻源の切り替え（`35`）と有効な時刻データの受信（`37`）が時系列で並びます（[画面7-10c](#ch07-screen-verify-07-07-b-ev)、絞り込みの手順は[4.3.1節](#ch07-observe-timeserv-rediscover)）。

変更の影響と戻し方は、操作によって異なります。次の表に、本章の確認で扱う操作と試験用オブジェクトをまとめます。

| 操作・試験用オブジェクト | 作成・使用する節 | 変わること | 戻し方と片付ける節 |
|---|---|---|---|
| `w32tm /resync`（および `/rediscover`）と `pktmon` によるキャプチャ | [4.3.1](#ch07-observe-timeserv-rediscover)、[4.3.2](#ch07-observe-child-pdc-time-sync-pktmon)、[4.4.1](#ch07-screen-verify-07-04-a-section) | 即時の時刻同期や時刻源の再探索を実行し、`pktmon` が一時的なパケットフィルターとキャプチャファイルを作成します。 | 各節の末尾（`finally` ブロック含む）で `pktmon stop` と `pktmon filter remove` を実行し、作成した一時ファイルを削除します。 |
| `w32time` の一時停止、`Set-Date` による時計変更、`klist purge`、`pktmon` 採取 | [4.2.2](#ch07-observe-clock-skew-kerberos) | 試験用クライアント端末のシステム時計を一時的に+3分・+6分・+120分進め、セッション内の Kerberos チケットを消去します。 | 同じ[4.2.2](#ch07-observe-clock-skew-kerberos) の `finally` ブロックで `Start-Service w32time` と `w32tm /resync /force` を実行し、`w32tm /stripchart` でずれが元に戻ったことを確認して `pktmon` の一時ファイルを削除します。 |
| 試験用[組織単位](../GLOSSARY.md#term-ou)（OU）`OU=Tests,DC=ad,DC=example,DC=com`、試験用グループポリシーオブジェクト（GPO）`Test-W32Time-Client`、`client01` の移動 | [4.5.1](#ch07-screen-verify-07-05-a-section) | 試験用 OU を作成して `client01` を移動し、GPO のリンクによって時刻同期設定をポリシーで上書きします（由来が `(Policy)` に変わります）。 | 同じ[4.5.1](#ch07-screen-verify-07-05-a-section) の末尾で GPO リンクと GPO を削除し、`client01` を控えておいた元の親コンテナーへ戻してから `OU=Tests` を削除します。最後にクライアントで `gpupdate /force` と `w32tm /config /update` を実行して `(Local)` に戻ったことを確認します。 |
| `W32Time` レジストリ値の一時変更（`AnnounceFlags`） | [4.3.1](#ch07-observe-timeserv-rediscover) | 信頼できる時刻源の広告が一時的に変わります。 | 変更前に `Get-ItemProperty` で現在の値を控えておき、確認後に控えた元の値へ戻して `w32tm /config /update` または `Restart-Service W32Time` を実行します。 |

<a id="ch07-observe-clock-discipline" name="ch07-observe-clock-discipline"></a>

### 4.2 往復遅延と時計のずれを確認する

[2.3節](#ch07-clock-discipline)で見た NTP の往復遅延と時刻のずれを、実機の `w32tm /stripchart` コマンド出力で確かめます。

<a id="ch07-screen-verify-07-01-section" name="ch07-screen-verify-07-01-section"></a>

#### 4.2.1 stripchart による遅延とオフセットの確認

クライアント端末から2台のドメインコントローラーへ問い合わせ、[2.3.1節](#ch07-clock-discipline-99342a3)で説明した往復遅延と時刻のずれを別々に確かめます。

```powershell
w32tm /stripchart /computer:dc01.ad.example.com /samples:5
w32tm /stripchart /computer:dc02.ad.example.com /samples:5
```

<a id="ch07-screen-verify-07-01" name="ch07-screen-verify-07-01"></a>

![画面7-8 stripchart で遅延とオフセットを読む](../images/captures/VERIFY-07-01.png)

**画面7-8**　stripchart で遅延とオフセットを読む

クライアントから DC に対して `w32tm /stripchart /computer:<DC名> /samples:5` を実行すると、[画面7-8](#ch07-screen-verify-07-01)のように、既定では2秒ごとのサンプルが1行ずつ表示されます。各行の `d:` は往復遅延、`o:` はこのコンピューターと相手の時計のずれ（オフセット）で、右の括弧内の `*` はオフセットの位置を示す簡易グラフです[[3]](#ch07-ref-3)。この画面では、クライアントの時刻源である1台目の DC（`dc01`）と、2台目の DC（`dc02`）に続けて実行しています。`d:` はどちらも1ミリ秒前後（1台目の DC が0.00064〜0.00166秒、2台目の DC が0.00062〜0.00072秒）なので、上で述べた上限を当てはめると、遅延の非対称による `o:` の誤差は1ミリ秒未満に収まります。ただし、この上限は相手の時計そのものの誤差を含みません。`o:` は1台目の DC に対して-0.00932〜-0.00954秒、2台目の DC に対して-0.35754〜-0.35803秒で、約0.35秒違います。このクライアントは1台目の DC に同期しているため（[画面7-4b](#ch07-screen-verify-07-02-b)）、この差は2台目の DC の時計が1台目の DC から約0.35秒ずれていることを表し、[画面7-5a](#ch07-screen-verify-07-03-a)の `/monitor` が示す2台目の DC のずれ（-0.38秒）とも合います。

<a id="ch07-observe-clock-skew-kerberos" name="ch07-observe-clock-skew-kerberos"></a>

#### 4.2.2 クライアントの時計を大きく進めたときの Kerberos 自動補正と5分許容差の境界を確認する

> [!WARNING]
> 試験用クライアント端末で `w32time` サービスを停止してシステム時計を一時変更し、`klist purge` でチケットを消去します。管理者権限の PowerShell を使い、検証環境だけで実行してください。確認後は `finally` ブロックで `Start-Service w32time` と `w32tm /resync /force` を実行し、`w32tm /stripchart` でずれが元に戻ったことを確かめます。

Kerberos の時刻許容差（既定5分、`MaxClockSkew`、[2.1.2節](#ch07-time-in-ad-318f224)）は、認証の相手との時刻差がこの値以内かを調べるための値です。ただし、Windows 11 のクライアントで時計を5分以上進めて `klist purge` 後にチケットを再取得しても、直ちにはエラーになりません。クライアントで `w32time` を停止して時計を+6分、+3分、+120分と変え、`klist purge`、`klist get cifs/srv01.ad.example.com`、`net use \\srv01.ad.example.com\IPC$`、およびポート88 の `pktmon` 採取を順に実行して、実際の挙動を確かめます。

```powershell
# 変更前の時刻とオフセットを控える
Get-Date -Format o
w32tm /query /status | Select-String 'Last Successful Sync Time|Source'
w32tm /stripchart /computer:dc01.ad.example.com /samples:1 /dataonly

# +6分、+3分、+120分のずれで klist purge 後のチケット取得とポート88通信を順に確認する
Stop-Service w32time
try {
    foreach ($offsetMin in 6, 3, 120) {
        w32tm /resync /force 2>$null | Out-Null
        Set-Date (Get-Date).AddMinutes($offsetMin)
        w32tm /stripchart /computer:dc01.ad.example.com /samples:1 /dataonly
        pktmon filter remove | Out-Null
        pktmon filter add -p 88 | Out-Null
        pktmon start --capture --pkt-size 0 --file-name "skew-$offsetMin.etl" | Out-Null
        try {
            klist purge
            klist get cifs/srv01.ad.example.com
            net use \\srv01.ad.example.com\IPC$
            net use \\srv01.ad.example.com\IPC$ /delete /y | Out-Null
        } finally {
            pktmon stop | Out-Null
            pktmon filter remove | Out-Null
        }
        pktmon etl2pcap "skew-$offsetMin.etl" --out "skew-$offsetMin.pcapng" | Out-Null
        tshark -r "skew-$offsetMin.pcapng" -Y kerberos -T fields -e kerberos.msg_type -e kerberos.error_code
        Remove-Item "skew-$offsetMin.etl", "skew-$offsetMin.pcapng" -Force -ErrorAction SilentlyContinue
    }
} finally {
    Start-Service w32time
    w32tm /resync /force
}
w32tm /stripchart /computer:dc01.ad.example.com /samples:1 /dataonly
Get-Date -Format o
```

<a id="ch07-screen-verify-07-13" name="ch07-screen-verify-07-13"></a>

![画面7-9 クライアントの時計を+6分・+3分・+120分進めた後の klist get と pktmon 採取結果](../images/captures/VERIFY-07-13.png)

**画面7-9**　クライアントの時計を+6分・+3分・+120分進めた後の klist get と pktmon 採取結果

[画面7-9](#ch07-screen-verify-07-13)のとおり、クライアントの時計を+6分（`-359.6150694s`）、+3分（`-179.6442155s`）、さらに+120分（`-7199.4870210s`）進めても、`klist purge` の直後に実行した `klist get` と `net use \\srv01\IPC$` はいずれも成功し、ポート88 のキャプチャに `KRB_AP_ERR_SKEW (0x25)` は1件も現れません（`0`）。最後に `Start-Service w32time` と `w32tm /resync /force` を実行すると、オフセットは `+00.2172314s` へ戻ります。

| 段階 | クライアント時計と `stripchart` のずれ | `klist get` の `Start Time` と結果 | ポート88 の Kerberos 交換と `0x25` 件数 |
| --- | --- | --- | --- |
| 変更前 | `12:13:55`、`+00.1927646s` | ― | ― |
| `+6 min` | `12:19:59`、`-359.6150694s` | `12/2/2026 12:13:59 (local)`、取得・SMB 接続とも成功 | `KRB-ERROR(0x19) -> AS-REP -> TGS-REP`、`0x25` は `0` 件 |
| `+3 min` | `12:17:01`、`-179.6442155s` | `12/2/2026 12:14:01 (local)`、取得・SMB 接続とも成功 | `KRB-ERROR(0x19) -> AS-REP -> TGS-REP`、`0x25` は `0` 件 |
| `+120 min` | `14:14:02`、`-7199.4870210s` | `12/2/2026 12:14:03 (local)`、取得・SMB 接続とも成功 | `KRB-ERROR(0x19) -> AS-REP -> TGS-REP`、`0x25` は `0` 件 |
| 復旧後 | `12:14:07`、`+00.2172314s` | 時刻同期が正常値へ復帰 | ― |

+120分のずれでも認証が成功する理由は、取得されたチケットの `Start Time` に表れています。クライアントのローカル時計が `14:14:02` を指しているにもかかわらず、`Start Time` は KDC の時計に一致する `12:14:03` です。`klist purge` 後の初回 `AS-REQ` は事前認証なしで送られ、KDC が返す `KRB-ERROR(0x19)`（`KDC_ERR_PREAUTH_REQUIRED`）に KDC 側の現在時刻（`stime`）が含まれます。Windows の `kerberos.dll` はこの `stime` から KDC との時刻差を記憶して事前認証タイムスタンプと後続の要求を補正するため、クライアント側の時計だけがずれていても新しいチケット取得では `KRB_AP_ERR_SKEW`（`0x25`）が表に出ません。

ただし、この自動補正は Kerberos の5分許容差（`MaxClockSkew`）を不要にするものではありません。次の条件では、現行の Windows 環境でも時刻ずれが実害や `KRB_AP_ERR_SKEW`（`0x25`）を引き起こします。

- **接続先のメンバーサーバーの時計が KDC から5分以上ずれている場合**：クライアントは KDC の時刻に合わせて `AP-REQ` を作るため、独自にずれた時計で検証するメンバーサーバー側で許容差外と判定されます。
- **すでにキャッシュ済みの Ticket Granting Ticket（TGT）を使い続けた状態で時計が急変した場合**：新しい `0x19` 交換を通らずに `TGS-REQ` を送るため、KDC から `KRB_AP_ERR_SKEW`（エラー37）が返ります（[第31章 4.9.1節](31-kerberos.md#ch31-screen-verify-26-17-a-section)）。
- **事前認証が不要なアカウントや自動補正を持たない Kerberos 実装の場合**：`DoesNotRequirePreAuth` 設定や、Linux・Java・アプライアンスなど `stime` からの自動補正を行わないクライアントでは、5分超のずれで認証が失敗します。
- **TLS・X.509証明書の有効期限検証やログの時刻突き合わせ**：証明書検証やイベントログの記録時刻は Kerberos の補正ではなく OS のローカル時計を直接使うため、時計のずれはそのまま接続失敗や調査の誤認につながります。

<a id="ch07-observe-domain-hierarchy" name="ch07-observe-domain-hierarchy"></a>

### 4.3 ドメインの時刻階層と再探索・親子 PDC 同期を確認する

[2.4節](#ch07-domain-hierarchy)で説明したドメインの時刻階層、信頼できる時刻源の広告と再探索、および子ドメイン PDC から親ドメイン DC への同期通信を実機で確認します。

<a id="ch07-observe-timeserv-rediscover" name="ch07-observe-timeserv-rediscover"></a>

#### 4.3.1 信頼できる時刻源の広告と再探索を確認する

別サイトに配置されたドメインコントローラーでも、点数規則（[2.4.1節](#ch07-domain-hierarchy-f2d1527)・[2.4.4節](#ch07-domain-hierarchy-6060e36)）に従って PDC エミュレーターを上流の時刻源に選びます。メンバー端末から `nltest /timeserv`・`/gtimeserv` で広告フラグを照会し、`w32tm /resync /rediscover` を実行した前後のイベントログを読み取ります。`w32tm /resync /rediscover` は管理者権限で時刻源の再探索と即時同期を実行しますが、レジストリに保存された構成値は書き換えません。

```powershell
# 別サイトのDC（dc03）でDCのサイト・役割一覧と自機の上流時刻源を確認
Get-ADDomainController -Filter * |
    Sort-Object Name |
    Format-Table Name, Site, @{n='Roles';e={$_.OperationMasterRoles -join ','}} -AutoSize
w32tm /query /status | Select-String 'Stratum:|Source:|Server Role:'

# メンバーで信頼できる時刻源の広告確認と再探索・イベント確認を実行
nltest /dsgetdc:ad.example.com /timeserv
nltest /dsgetdc:ad.example.com /gtimeserv
w32tm /resync /rediscover
Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Time-Service' } -MaxEvents 4 |
    ForEach-Object {
        $xml = [xml]$_.ToXml()
        $pairs = ($xml.Event.EventData.Data | ForEach-Object { "$($_.Name)=$($_.'#text')" }) -join '; '
        [pscustomobject]@{ TimeCreated = $_.TimeCreated; Id = $_.Id; Level = $_.LevelDisplayName; Data = $pairs }
    } | Format-Table -AutoSize
```

<a id="ch07-screen-verify-07-07-a" name="ch07-screen-verify-07-07-a"></a>

![画面7-10a 別サイト DC の上流時刻源と DC のサイト・役割一覧](../images/captures/VERIFY-07-07-a.png)

**画面7-10a**　別サイト DC の上流時刻源と DC のサイト・役割一覧

<a id="ch07-screen-verify-07-07-b" name="ch07-screen-verify-07-07-b"></a>

![画面7-10b 信頼できる時刻源の広告フラグと System ログの Time-Service イベント](../images/captures/VERIFY-07-07-b.png)

**画面7-10b**　信頼できる時刻源の広告フラグと System ログの Time-Service イベント

<a id="ch07-screen-verify-07-07-b-ev" name="ch07-screen-verify-07-07-b-ev"></a>

![画面7-10c イベントビューアーの System ログで Time-Service イベント 35・37 を絞り込んだ一覧](../images/captures/VERIFY-07-07-b-ev.png)

**画面7-10c**　イベントビューアーの System ログで Time-Service イベント 35・37 を絞り込んだ一覧

<a id="ch07-screen-verify-07-07-b-ev-prop" name="ch07-screen-verify-07-07-b-ev-prop"></a>

![画面7-10d イベントビューアーのイベントのプロパティ（全般タブ）で確認した Time-Service イベント 37](../images/captures/VERIFY-07-07-b-ev-prop.png)

**画面7-10d**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した Time-Service イベント 37

[画面7-10a](#ch07-screen-verify-07-07-a)では、別サイト（`Osaka`）に属する `DC03` が、同一サイトの別の DC ではなく PDC エミュレーターである `DC01` を上流時刻源（`Source: DC01...`、`Stratum: 2`）に選んでいます。時刻同期の階層が複製トポロジーとは別に PDC へ向かうことがわかります。[画面7-10b](#ch07-screen-verify-07-07-b)では、`/timeserv`・`/gtimeserv` のいずれの照会でも `Flags` に `TIMESERV GTIMESERV` を持つ `DC01` が返ります。続けて `w32tm /resync /rediscover` を実行し、`Get-WinEvent` で `System` ログの `Microsoft-Windows-Time-Service` のイベントを新しい順に4件読むと、イベント `35`（新しい時刻源との同期開始）と `37`（その時刻源から有効な時刻データを受信）が並びます。イベント `35` は時刻源が切り替わったときに記録されます[[3]](#ch07-ref-3)。この画面の4件には、DC02 との同期（2026/11/25）と、それ以前の DC01 との同期（2026/11/14）が含まれています。イベントビューアー（`eventvwr.msc`）の `Windows Logs` → `System`（Windows ログ → システム）で**［現在のログをフィルター］**（`Filter Current Log...`）→**［XML］**タブ→**［手動でクエリを編集する］**を開き、次の XPath 1.0式を指定すると、[画面7-10c](#ch07-screen-verify-07-07-b-ev)のようにイベント `35`・`37` の時系列一覧を絞り込めます。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。また[画面7-10d](#ch07-screen-verify-07-07-b-ev-prop)の**［イベントのプロパティ］**（**［全般］**タブ）では、イベント `37` で有効な時刻データを受信している上流時刻源のアドレスとポートを確認できます。同じ XPath 式は `Get-WinEvent -LogName 'System' -FilterXPath "..."` にもそのまま渡せます。

```xml
*[System[Provider[@Name='Microsoft-Windows-Time-Service'] and (EventID=35 or EventID=37)]]
```

**`System` ログを `Time-Service` で絞り込んだときに注目するイベント**

| イベント ID | ソース | レベル | 起きるタイミングと読み方 |
|---|---|---|---|
| `35` | `Microsoft-Windows-Time-Service` | `Information` | 時刻源が切り替わり、新しい上流 DC（例：PDC エミュレーター）との同期を開始した |
| `37` | `Microsoft-Windows-Time-Service` | `Information` | 現在の上流時刻源から正常な時刻サンプルを受け取り、同期を維持している |
| `47` | `Microsoft-Windows-Time-Service` | `Warning` | 手動構成した時刻源へ8回試行しても有効な応答を得られなかった（UDP 123遮断や到達不能など） |
| `129` | `Microsoft-Windows-Time-Service` | `Warning` | ドメイン階層上の同期先ピアの探索に失敗した |
| `134` | `Microsoft-Windows-Time-Service` | `Warning` | `NtpServer` に指定した手動ピア名の DNS 名前解決に失敗し、時刻源として設定できなかった |
| `142` | `Microsoft-Windows-Time-Service` | `Warning` | ローカル時計の未同期などにより、時刻源（または信頼できる時刻源）としての広告を停止した |

**信頼できる時刻源の広告（`AnnounceFlags`）と再探索のオン／オフ比較**

| 設定・操作の状態 | `nltest /timeserv`・`/gtimeserv` の結果 | 上流時刻源の選択とイベント |
|---|---|---|
| 既定（PDC のみ `TIMESERV`＋`GTIMESERV` 広告、一般 DC は `TIMESERV`） | `/gtimeserv` は信頼できる時刻源として広告中の PDC（`Flags: TIMESERV GTIMESERV`）を返す | 別サイトの DC でも点数規則により PDC を上流に選ぶ。時刻源が切り替わったときは、`System` ログにイベント `35`・`37` が記録される |
| 非 PDC の DC で `AnnounceFlags=5`（信頼できる時刻源の広告をオン） | `/gtimeserv` の候補にその DC が加わる | PDC が別サイトにある場合、同一サイトの DC が「同一サイト(+8)＋信頼できる(+4)＝12点」でその DC を上流に選ぶようになる。PDC が同一サイトにあれば、13点の PDC が選ばれる |
| 広告を元の値へ戻す（既定は `AnnounceFlags=10`＝`0xa`、自動） | 再び PDC だけが `GTIMESERV` として返る | `w32tm /config /update` と `w32tm /resync /rediscover` 実行後、上流は PDC へ戻る |

検証用の環境で広告のオン／オフを比べるときは、対象のドメインコントローラーで変更前に `Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\W32Time\Config'` の `AnnounceFlags` の現在値を控えてください。次に `AnnounceFlags` を `5` に変え、`w32tm /config /update` を実行します。`nltest /dsgetdc:ad.example.com /gtimeserv` の応答変化を確認した後は、控えた元の値へ戻し、`w32tm /config /update` と `w32tm /resync /rediscover` で元の階層へ復帰させてください。

<a id="ch07-observe-child-pdc-time-sync-pktmon" name="ch07-observe-child-pdc-time-sync-pktmon"></a>

#### 4.3.2 子ドメイン PDC から親ドメイン DC への NTP 通信を確認する

子ドメインの PDC エミュレーター（`eu-dc01`）で、[4.4.1節](#ch07-screen-verify-07-04-a-section)と同様に `pktmon` で UDP 123 を監視しながら `w32tm /resync /nowait`、`w32tm /query /source`、`w32tm /query /status | Select-Object -First 8` を実行すると、親ドメインの DC へ向かうドメイン階層の時刻同期通信（[2.4.1節](#ch07-domain-hierarchy-f2d1527)・[2.4.3節](#ch07-domain-hierarchy-9c83b48)・[2.5.1節](#ch07-time-authentication-1c553e5)）を確かめられます。確認コマンドの例は次のとおりです。実行には管理者権限が必要です。コード末尾のとおり、終了時はキャプチャとフィルターを解除して一時ファイルを削除してください。

```powershell
$etl = "$env:TEMP\ntp-child-pdc.etl"
$txt = "$env:TEMP\ntp-child-pdc.txt"
pktmon filter remove | Out-Null
pktmon filter add -p 123 | Out-Null
pktmon start --capture --pkt-size 128 --file-name $etl | Out-Null
try {
    w32tm /resync /nowait
    Start-Sleep -Seconds 2
    w32tm /query /source
    w32tm /query /status | Select-Object -First 8
} finally {
    pktmon stop | Out-Null
    pktmon filter remove | Out-Null
}
pktmon etl2txt $etl --out $txt | Out-Null
Select-String -Path $txt -Pattern '123' | Select-Object -First 5 | ForEach-Object { $_.Line.Trim() }
Remove-Item $etl, $txt -Force -ErrorAction SilentlyContinue
```

<a id="ch07-screen-verify-07-12" name="ch07-screen-verify-07-12"></a>

![画面7-11 子ドメイン PDC の w32tm /resync・/source と UDP 123パケット](../images/captures/VERIFY-07-12.png)

**画面7-11**　子ドメイン PDC の w32tm /resync・/source と UDP 123パケット

[画面7-11](#ch07-screen-verify-07-12)では、子ドメインの PDC エミュレーターの `w32tm /query /source` と `Source` がともに親ドメインの PDC である `DC01` を指しています。下段のパケット一覧には、子ドメイン PDC のポート123 から親ドメイン PDC のポート123 への送信と逆向きの応答が、いずれもフレーム長 `162` バイト（`UDP, length 120`）で記録されています。この長さから、子ドメインの PDC が2.5.1節で述べた信頼アカウントのセッション鍵による認証付きの NTP で親ドメインの DC と同期していることがわかります。`w32tm /resync /nowait` は同期完了を待たずに制御を返すため、直後の `w32tm /query /status` では再同期処理の途中の状態（`Leap Indicator: 3`・`Stratum: 0`）が一時的に見えることがあります。同期結果の確定値を確かめるときは、少し置いてから再度 `w32tm /query /status` を実行してください。

<a id="ch07-observe-time-authentication" name="ch07-observe-time-authentication"></a>

### 4.4 時刻の通信と認証を確認する

[2.5節](#ch07-time-authentication)の通信と署名の違いを、パケットキャプチャで比較します。

<a id="ch07-screen-verify-07-04-a-section" name="ch07-screen-verify-07-04-a-section"></a>

#### 4.4.1 測定用の問い合わせとサービス自身の同期の NTP パケット（送信元ポートの違い）

クライアント端末で UDP 123 をキャプチャしながら、測定用の `w32tm /stripchart` とサービス自身の再同期 `w32tm /resync` を続けて実行し、送信元ポート・パケット長・認証フィールドの有無（[2.5.1節](#ch07-time-authentication-1c553e5)）を比較します。実行には管理者権限が必要であり、`w32tm /resync` はその場で時刻同期を開始します。確認後は `pktmon stop` と `pktmon filter remove` でキャプチャとフィルターを解除し、一時ファイルを削除してください。

```powershell
New-Item -ItemType Directory -Path 'C:\cap' -Force | Out-Null
pktmon filter remove | Out-Null
pktmon filter add NTP -p 123
pktmon start --capture --comp nics --pkt-size 0 -f C:\cap\ntp-compare.etl
w32tm /stripchart /computer:dc01.ad.example.com /samples:2 /dataonly
w32tm /resync
pktmon stop
pktmon filter remove
pktmon etl2pcap C:\cap\ntp-compare.etl -o C:\cap\ntp-compare.pcapng

& 'C:\Program Files\Wireshark\tshark.exe' -r C:\cap\ntp-compare.pcapng -Y ntp
& 'C:\Program Files\Wireshark\tshark.exe' -r C:\cap\ntp-compare.pcapng -Y ntp -T fields -e frame.number -e ip.src -e udp.srcport -e ip.dst -e udp.dstport -e frame.len -e ntp.flags.vn -e ntp.flags.mode
```

<a id="ch07-screen-verify-07-04-a" name="ch07-screen-verify-07-04-a"></a>

![画面7-12a 測定用の問い合わせとサービス自身の同期の NTP パケット（送信元ポートの違い）](../images/captures/VERIFY-07-04-a.png)

**画面7-12a**　測定用の問い合わせとサービス自身の同期の NTP パケット（送信元ポートの違い）

続いて、測定用の応答（フレーム2）とサービス自身の同期の応答（フレーム6）の詳細を展開し、タイムスタンプと認証拡張フィールドを比較します。確認が終わったら一時ファイルを削除してください。

```powershell
& 'C:\Program Files\Wireshark\tshark.exe' -r C:\cap\ntp-compare.pcapng -Y 'frame.number==2' -V -O ntp |
    Select-String 'Frame 2:|Origin|Receive|Transmit|Key ID|Message Authentication'
& 'C:\Program Files\Wireshark\tshark.exe' -r C:\cap\ntp-compare.pcapng -Y 'frame.number==6' -V -O ntp |
    Select-String 'Frame 6:|Origin|Receive|Transmit|Key ID|Message Authentication'
Remove-Item 'C:\cap\ntp-compare.etl', 'C:\cap\ntp-compare.pcapng' -Force -ErrorAction SilentlyContinue
Remove-Item 'C:\cap' -Force -ErrorAction SilentlyContinue
```

<a id="ch07-screen-verify-07-04-b" name="ch07-screen-verify-07-04-b"></a>

![画面7-12b 応答の詳細で署名（Key ID と Message Authentication Code）の有無を比べる](../images/captures/VERIFY-07-04-b.png)

**画面7-12b**　応答の詳細で署名（Key ID と Message Authentication Code）の有無を比べる

[画面7-12a](#ch07-screen-verify-07-04-a)のフレーム一覧では、フレーム1〜4 が `stripchart` の2回の測定（宛先は PDC エミュレーター）で、どれも長さが90バイト、要求は `NTP Version 1, client`、応答は `NTP Version 3, server` と表示されます。フレーム5と6 は `w32tm /resync` によるサービス自身の同期（宛先は同じサイトの別の DC）で、要求と応答はどちらも NTP バージョン3、長さは162バイトと、測定用の問い合わせより72バイト長くなっています。メンバーがどの DC を時刻源に選ぶかは探索のたびに変わり得ます。続くポートの一覧（送信元と宛先）は、同じ記録からポート番号を取り出した結果です。`stripchart` の要求は送信元が一時ポート（54574と54575）で、宛先が123、応答は送信元が123 です。`stripchart` は、組み込みの NTP クライアントとぶつからないように一時的な送信元ポートを使う測定用の問い合わせだからです[[3]](#ch07-ref-3)。これに対して、サービス自身の同期は、要求も応答も送信元と宛先がともに123 です。

[画面7-12b](#ch07-screen-verify-07-04-b)では、`stripchart` の応答（フレーム2）には `Origin Timestamp`、`Receive Timestamp`、`Transmit Timestamp` しかありませんが、サービス自身の同期の応答（フレーム6）には、その後に `Key ID` と `Message Authentication Code` が続きます。増えた72バイトにはこの2つの項目が入っており、ドメイン階層の同期の応答には署名が付く一方、測定用の問い合わせには署名が付きません。[画面7-4b](#ch07-screen-verify-07-02-b)でクライアントの `Time Source Flags` が `SignatureAuthenticated` と表示されていたのも、サービス自身の同期がこの種の署名付き応答を使っているためです。3つのタイムスタンプは[2.3.1節](#ch07-clock-discipline-99342a3)の t1、t2、t3 に当たり、t4 はクライアントに応答が届いた時刻です。NTP は UTC を基準にするため[[2]](#ch07-ref-2)、タイムスタンプは UTC で表示されます。

<a id="ch07-observe-ntp-123-pktmon-resync" name="ch07-observe-ntp-123-pktmon-resync"></a>

Wireshark を導入できない環境でも、OS 標準の `pktmon etl2txt` だけでサービス自身の UDP 123 の通信と同期元 DC を対応付けて確認できます。確認コマンドの例は次のとおりです。

```powershell
$etl = "$env:TEMP\ntp-resync.etl"
$txt = "$env:TEMP\ntp-resync.txt"
pktmon filter remove | Out-Null
pktmon filter add -p 123 | Out-Null
pktmon start --capture --pkt-size 128 --file-name $etl | Out-Null
try {
    w32tm /resync /nowait
    Start-Sleep -Seconds 2
    w32tm /query /source
} finally {
    pktmon stop | Out-Null
    pktmon filter remove | Out-Null
}
pktmon etl2txt $etl --out $txt | Out-Null
Select-String -Path $txt -Pattern '123' | Select-Object -First 6 | ForEach-Object { $_.Line.Trim() }
Remove-Item $etl, $txt -Force -ErrorAction SilentlyContinue
```

たとえば `w32tm /resync /nowait` の直後に `w32tm /query /source` を続けて実行した記録が[画面7-13](#ch07-screen-verify-07-11)です。

<a id="ch07-screen-verify-07-11" name="ch07-screen-verify-07-11"></a>

![画面7-13 w32tm /resync 時の UDP 123パケット（pktmon）と w32tm /query /source](../images/captures/VERIFY-07-11.png)

**画面7-13**　w32tm /resync 時の UDP 123パケット（pktmon）と w32tm /query /source

[画面7-13](#ch07-screen-verify-07-11)では、`w32tm /query /source` が同期先の `DC02` を返し、続く `pktmon` の出力にクライアントのポート123 から `DC02` のポート123 への送信と、`DC02` からクライアントへの応答が記録されています。いずれも送信元・宛先ポートがともに `123` であり、フレーム長 `162` バイト（`UDP, length 120`）となっていて、[画面7-12a](#ch07-screen-verify-07-04-a)で確認した MS-SNTP の署名拡張を含むドメイン階層同期のパケット長と一致します。

<a id="ch07-observe-source-configuration" name="ch07-observe-source-configuration"></a>

### 4.5 時刻源とポリシーによる構成の変化を確認する

[2.6節](#ch07-source-configuration)で扱った `Type`・設定の由来・ポーリング間隔を、グループポリシー適用前後、DC の実行値、およびレジストリキーの比較で確認します。

<a id="ch07-screen-verify-07-05-a-section" name="ch07-screen-verify-07-05-a-section"></a>

#### 4.5.1 ポリシー適用前後の構成と由来

クライアント端末で `w32tm /query /configuration` を表示し、GPO のリンク前後とリンク解除後で設定値の由来（`Local` と `Policy`、[2.6.3節](#ch07-source-configuration-ff1963d)）がどう変わるかを比べます。

> [!WARNING]
> GPO のリンクと `gpupdate /force` は、対象 OU 内のクライアントの時刻同期設定を上書きします。必ず検証用の OU に限定して実施してください。確認後は GPO リンクと GPO を削除し、`client01` を元の親コンテナーへ戻したうえで `OU=Tests` を削除し、クライアントで `gpupdate /force` と `w32tm /config /update` を実行してすべての項目が `(Local)` に戻ったことを確かめてください。

```powershell
# 1. クライアント端末（client01）で変更前の構成と由来を確認（画面7-14a）
w32tm /query /configuration |
    Select-String -Pattern 'NtpClient|^\s*Enabled|^\s*Type|^\s*NtpServer|CrossSiteSyncFlags|ResolvePeer|SpecialPollInterval|EventLogFlags'
```

```powershell
# 2. ドメインコントローラー（dc01）で試験用OUとGPOを作成し、client01の元の親を控えて移動・リンクする
$testOu = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion:$false
$comp = Get-ADComputer 'client01'
$origParent = $comp.DistinguishedName -replace '^CN=[^,]+,', ''
Move-ADObject -Identity $comp.DistinguishedName -TargetPath $testOu
New-GPO -Name 'Test-W32Time-Client' | Out-Null
Set-GPRegistryValue -Name 'Test-W32Time-Client' -Key 'HKLM\Software\Policies\Microsoft\W32Time\Parameters' -ValueName 'Type' -Type String -Value 'NT5DS' | Out-Null
Set-GPRegistryValue -Name 'Test-W32Time-Client' -Key 'HKLM\Software\Policies\Microsoft\W32Time\Parameters' -ValueName 'NtpServer' -Type String -Value 'time.windows.com,0x9' | Out-Null
Set-GPRegistryValue -Name 'Test-W32Time-Client' -Key 'HKLM\Software\Policies\Microsoft\W32Time\TimeProviders\NtpClient' -ValueName 'CrossSiteSyncFlags' -Type DWord -Value 2 | Out-Null
Set-GPRegistryValue -Name 'Test-W32Time-Client' -Key 'HKLM\Software\Policies\Microsoft\W32Time\TimeProviders\NtpClient' -ValueName 'ResolvePeerBackoffMinutes' -Type DWord -Value 15 | Out-Null
Set-GPRegistryValue -Name 'Test-W32Time-Client' -Key 'HKLM\Software\Policies\Microsoft\W32Time\TimeProviders\NtpClient' -ValueName 'ResolvePeerBackoffMaxTimes' -Type DWord -Value 7 | Out-Null
Set-GPRegistryValue -Name 'Test-W32Time-Client' -Key 'HKLM\Software\Policies\Microsoft\W32Time\TimeProviders\NtpClient' -ValueName 'SpecialPollInterval' -Type DWord -Value 3600 | Out-Null
Set-GPRegistryValue -Name 'Test-W32Time-Client' -Key 'HKLM\Software\Policies\Microsoft\W32Time\TimeProviders\NtpClient' -ValueName 'EventLogFlags' -Type DWord -Value 0 | Out-Null
New-GPLink -Name 'Test-W32Time-Client' -Target $testOu | Out-Null
```

```powershell
# 3. クライアント端末（client01）でポリシーを反映して由来が (Policy) に変わったことを確認（画面7-14b）
gpupdate /force
w32tm /query /configuration |
    Select-String -Pattern 'NtpClient|^\s*Enabled|^\s*Type|^\s*NtpServer|CrossSiteSyncFlags|ResolvePeer|SpecialPollInterval|EventLogFlags'
```

```powershell
# 4. ドメインコントローラー（dc01）でGPOリンクとGPOを削除し、client01を元の配置先へ戻してから試験用OUを削除する
Remove-GPLink -Name 'Test-W32Time-Client' -Target $testOu -Confirm:$false
Remove-GPO -Name 'Test-W32Time-Client' -Confirm:$false
Move-ADObject -Identity (Get-ADComputer 'client01').DistinguishedName -TargetPath $origParent
Remove-ADOrganizationalUnit -Identity $testOu -Confirm:$false
```

```powershell
# 5. クライアント端末（client01）でポリシー解除を反映し、(Local) に戻ったことを確認（画面7-14c）
gpupdate /force
w32tm /config /update
w32tm /query /configuration |
    Select-String -Pattern 'NtpClient|^\s*Enabled|^\s*Type|^\s*NtpServer|CrossSiteSyncFlags|ResolvePeer|SpecialPollInterval|EventLogFlags'
```

<a id="ch07-screen-verify-07-05-a" name="ch07-screen-verify-07-05-a"></a>

![画面7-14a ポリシー適用前の構成（すべて Local）](../images/captures/VERIFY-07-05-a.png)

**画面7-14a**　ポリシー適用前の構成（すべて Local）

<a id="ch07-screen-verify-07-05-b" name="ch07-screen-verify-07-05-b"></a>

![画面7-14b gpupdate 後の構成（設定した値の由来が Policy に変わる）](../images/captures/VERIFY-07-05-b.png)

**画面7-14b**　gpupdate 後の構成（設定した値の由来が Policy に変わる）

<a id="ch07-screen-verify-07-05-c" name="ch07-screen-verify-07-05-c"></a>

![画面7-14c リンク解除後の構成（Local に戻る）](../images/captures/VERIFY-07-05-c.png)

**画面7-14c**　リンク解除後の構成（Local に戻る）

[画面7-14a](#ch07-screen-verify-07-05-a)から[画面7-14c](#ch07-screen-verify-07-05-c)は、Windows 11 のドメインクライアントで `w32tm /query /configuration` を実行した結果です。ここでは `NtpClient` や `Type`、`SpecialPollInterval`、`EventLogFlags` などの項目に絞って表示しています。試験用の GPO には、「Configure Windows NTP Client」に対応するレジストリ値を設定しています。このポリシーの場所は `Computer Configuration\Administrative Templates\System\Windows Time Service\Time Providers\` です。この GPO をクライアントのいる OU にリンクして適用前後の変化を比べます。設定した値は、`Type` が `NT5DS`、`NtpServer` が `time.windows.com,0x9`、`CrossSiteSyncFlags` が2、`SpecialPollInterval` が3600、`EventLogFlags` が0 です。`ResolvePeerBackoffMinutes` と `ResolvePeerBackoffMaxTimes` には、既定と同じ15と7を設定しています。

リンクする前の[画面7-14a](#ch07-screen-verify-07-05-a)と、`gpupdate /force` で適用した後の[画面7-14b](#ch07-screen-verify-07-05-b)を比べます。適用前はすべての行の末尾が `(Local)` で、ドメインメンバーなので `Type` は既定のとおり `NT5DS (Local)` です。適用後は、`Type: NT5DS (Policy)` や `CrossSiteSyncFlags: 2 (Policy)`、`SpecialPollInterval: 3600 (Policy)`、`ResolvePeerBackoffMinutes: 15 (Policy)` のように値が変わらない行でも由来が `(Policy)` に切り替わります。さらに、`NtpClient` の節の `EventLogFlags` は `1 (Local)` から `0 (Policy)` に変わります。

一方、NtpClient と NtpServer の各プロバイダーの `Enabled` は `(Local)` のままです。プロバイダーを有効にするかどうかは、「Configure Windows NTP Client」ではなく、「Enable Windows NTP Client」「Enable Windows NTP Server」という別のポリシーで決まる値であり、このポリシーを設定しても書き換わりません[[3]](#ch07-ref-3)。

`Type` が `NT5DS` のドメインメンバーでは同期先をドメイン階層から探すので、ポリシーで入れた `NtpServer` の値は使われず[[3]](#ch07-ref-3)、この出力にも現れません。先頭の `EventLogFlags: 2 (Local)` は、時刻サービス全体の構成の値で、ポリシーでは変わりません。

[画面7-14c](#ch07-screen-verify-07-05-c)は、GPO のリンクを解除してから `gpupdate /force` と `w32tm /config /update` を実行した後です。ポリシーの設定を外すと、対応する値はレジストリのポリシーの領域から消えるので[[3]](#ch07-ref-3)、すべての行が `(Local)` に戻り、`EventLogFlags` も1 に戻っています。同じ `NT5DS` でも、由来が `(Policy)` の値はローカルで変更してもポリシーの適用で上書きされうるので、値と由来は合わせて読む必要があります。

**ポリシー適用のオン／オフで変わる構成と由来**

| ポリシーの状態 | `Type`・`CrossSiteSyncFlags` など | `NtpClient` の `EventLogFlags` | ローカル変更したときの扱い |
|---|---|---|---|
| オフ（GPO 未適用：[画面7-14a](#ch07-screen-verify-07-05-a)） | すべて `(Local)` | `1 (Local)` | `w32tm /config` などで変更した値がそのまま残る |
| オン（GPO 適用後：[画面7-14b](#ch07-screen-verify-07-05-b)） | 値が同じでも `(Policy)` に切り替わる | `0 (Policy)` に上書きされる | ローカルで書き換えても次回のポリシー適用で上書きされる |
| オフへ戻す（リンク解除後：[画面7-14c](#ch07-screen-verify-07-05-c)） | ポリシー キーが消え `(Local)` に戻る | `1 (Local)` に戻る | 再びローカルのレジストリ値が有効になる |

**調査例：設定値は同じなのにポリシーが上書きしているか確かめる**

| 調べる順序 | 画面で確認できること |
|---|---|
| 1. 変更前の値と由来を確認する | [画面7-14a](#ch07-screen-verify-07-05-a)では `Type` が `NT5DS (Local)` です。 |
| 2. 適用後は由来も比べる | [画面7-14b](#ch07-screen-verify-07-05-b)では `NT5DS` の値は同じでも、由来が `Policy` に変わっています。値が同じであることは、ポリシーが適用されなかった証拠にはなりません。 |
| 3. 適用範囲を戻した後に比較する | リンクを外して更新した[画面7-14c](#ch07-screen-verify-07-05-c)では、`Local` に戻っています。実際に選ばれた時刻源を調べる場合は、構成の出力とは別に `w32tm /query /source` で確認します。 |

<a id="ch07-diagnosis" name="ch07-diagnosis"></a>

### 4.6 時刻同期が失敗する段階を確認する

時刻の問題では、時計がずれているという結果だけが見え、原因が構成、時刻源の選択、通信、補正の条件のどこにあるかはすぐにはわかりません。

<a id="ch07-diagnosis-339b9fb" name="ch07-diagnosis-339b9fb"></a>

#### 4.6.1 診断の順序

時刻の問題は、構成、状態、原因の順に確かめてください。最初に OS、ドメイン参加、DC/PDC の役割、同期種別、入力プロバイダー、peer 設定、その由来を確認してください。期待する時刻源が構成の段階で違っていれば、その先を調べても意味がないからです。次に現在選ばれている時刻源、stratum、最後の成功同期、偏差、遅延、品質を確認してください。最後にネットワーク到達、署名検証、補正条件、CPU と仮想化負荷を調べてください[[3]](#ch07-ref-3)。階層全体では、`w32tm /query /status` で時刻源をたどり、`w32tm /monitor /domain:` で各 DC のずれを並べ、ずれが急に大きくなる段を見つけると、誤った時刻の出どころを絞り込めます[[7]](#ch07-ref-7)。

調査を進める3つの段階と、各段階で使う確認コマンドを[図7-14](#figure-07-windows-time-14)に示します。

<a id="figure-07-windows-time-14" name="figure-07-windows-time-14"></a>

![図7-14 時刻の問題を調べる順序](../images/07-windows-time-14.png)

**図7-14**　時刻の問題を調べる順序

[図7-14](#figure-07-windows-time-14)に整理したとおり、構成の段階で期待する時刻源と食い違っていなければ、状態の段階で現在の時刻源と同期の結果を読み、最後に原因の段階でネットワーク、署名、補正条件、負荷を調べます。構成の段階で誤っていれば先の調査に意味がないため、確認コマンドも構成の段階から順に使います。

本章で使った `w32tm` のコマンドを、それぞれで何がわかるかと合わせて次の表に並べます。最後の行の `/resync /rediscover` だけは状態を変える操作で、ほかは状態を読むだけです。

|コマンド|わかること|本章の画面|
|---|---|---|
|`w32tm /query /status /verbose`|選ばれている時刻源（`Source`）、stratum、最後に同期に成功した時刻、最後の同期のエラー、署名で認証されたか（`Time Source Flags`） |[画面7-4a](#ch07-screen-verify-07-02-a)、[画面7-4b](#ch07-screen-verify-07-02-b)|
|`w32tm /query /source`|いま選ばれている時刻源の名前|[画面7-5a](#ch07-screen-verify-07-03-a)〜[画面7-5c](#ch07-screen-verify-07-03-c)|
|`w32tm /monitor /domain:<ドメイン名>`|ドメインの DC ごとの時刻源と stratum、上流の DC に対するずれ|[画面7-5a](#ch07-screen-verify-07-03-a)|
|`w32tm /query /configuration`|構成の値と、その由来（ローカルかポリシーか） |[画面7-14a](#ch07-screen-verify-07-05-a)〜[画面7-14c](#ch07-screen-verify-07-05-c)|
|`w32tm /query /peers`|peer の状態とポーリング間隔|[画面7-7](#ch07-screen-verify-07-06)|
|`w32tm /stripchart /computer:<名前>`|相手との往復遅延とずれ（署名のない測定用の問い合わせ） |[画面7-8](#ch07-screen-verify-07-01)、[画面7-12a](#ch07-screen-verify-07-04-a)|
|`w32tm /resync /rediscover`|時刻源の探索をやり直させる|―|

構成・状態・peer を一括して読み取り、障害箇所を絞り込む確認コマンドの例は次のとおりです。

```powershell
# 対象コンピューターの管理者PowerShellで構成・状態・時刻源・peerを順に確認
w32tm /query /configuration
w32tm /query /status /verbose
w32tm /query /source
w32tm /query /peers
w32tm /monitor /domain:ad.example.com
```

`w32tm` による状態・構成・peer の確認と、時刻源への測定は、設定を変えずに状況を把握する診断手段として役立ちます。ただし、[画面7-12a](#ch07-screen-verify-07-04-a)で見たとおり、`/stripchart` による測定用の問い合わせは署名を持たず、サービス自身の認証・ソース選択とは別の動作です。測定では応答が返るのにサービスがその時刻源を採用しないなら、署名の検証、相手が同期できているか、スパイクの扱いなど、[2.3.2節](#ch07-clock-discipline-ffa8da6)で挙げた違いのどこで分かれているかを調べます。

PDC エミュレーターの役割を別の DC へ移しても、手動 peer（`Type`、`NtpServer`）や、`w32tm /config /reliable:yes` で固定した信頼できる時刻源の広告（`AnnounceFlags` の `5`）は移りません。これらの設定は、役割ではなく各機械のレジストリに保存されているので[[3]](#ch07-ref-3)、新しい PDC に外部の時刻源が設定されることも、古い PDC の設定が消えることもありません。一方、既定の `AnnounceFlags`（`10`）は「自動」の値なので、信頼できる時刻サーバーとしての広告は役割に従います（[2.4.4節](#ch07-domain-hierarchy-6060e36)）。新しい PDC の有効な上流と、古い PDC に残った設定の両方を確かめてください。ポリシーでこれらの値を維持している場合は、その対象も見直してください。構成を変えた後は、`w32tm /resync /rediscover` で時刻源の探索をやり直させてください[[3]](#ch07-ref-3)[[7]](#ch07-ref-7)。

<a id="ch07-diagnosis-ec24add" name="ch07-diagnosis-ec24add"></a>

#### 4.6.2 誤診を避ける確認のポイント

複数の機械の時刻やログを比べるときは、共通の UTC 基準にそろえて比べてください。ログにタイムゾーンがない場合は、その生成元の表示条件（タイムゾーンや夏時間）も記録しておかないと、後で正しく換算できません。また、大きく誤った時計を持つ DC のログを記録された時刻の順に機械的に並べると、実際の順序とは違う因果関係を読み取ってしまいます。

現在の偏差が小さいことは、一日中安定していた証拠ではありません。高精度要件では時間帯別負荷、参照源切替、ネットワーク混雑、VM 移動、停止復帰を含めた継続測定が必要になります。正確な基準を作るには、時刻のパフォーマンスカウンターを少なくとも1週間集めることが勧められています[[7]](#ch07-ref-7)。単発の最良サンプルだけでは、サービスレベル合意（SLA）を達成した証拠になりません。

高精度設定の値を変更すると、通信量と CPU 負荷が増え、アプリケーション側の時計補正にも影響します。変更の前に、問題が出たときに設定を取りやめる判断の条件と戻し方を決めておいてください。`w32tm` での確認・測定は設定を変えませんが、設定変更、サービスの再起動、手動の時刻合わせは、影響を見積もってから実施してください。

対象サーバーまたは DC 上の管理者 PowerShell で、UTC 基準の現在時刻・W32Time の詳細状態・時刻オフセットのパフォーマンスカウンターを採取する確認コマンドの例は次のとおりです。

```powershell
(Get-Date).ToUniversalTime().ToString('o')
w32tm /query /status /verbose
Get-Counter '\Windows Time Service\Computed Time Offset' -SampleInterval 2 -MaxSamples 3
```

<a id="ch07-summary" name="ch07-summary"></a>

## まとめ

Windows Time サービスは、NTP の測定と時計補正を使い、フォレストルート PDC エミュレーターを頂点とするドメイン階層と MS-SNTP 署名によって、AD DS 環境全体で一貫した時刻を維持します。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 1台の DC が上流からの時刻取得と下流への提供をどう両立しているか | 入力側の `NtpClient`（や仮想化の `VMICTimeProvider`）と出力側の `NtpServer` をプロバイダーとして分離しており、プロバイダーの有効・無効と実際に採用された時刻源は別に確認します | [2.2 W32Time の構成要素とプロトコル](#ch07-w32time-components) |
| NTP の1回の交換から遅延と偏差をどう見積もり、なぜ応答が返っても補正されないことがあるか | 4つの時刻から往復遅延と偏差を推定し、ドメイン階層の同期での未署名の応答、同期できていない上流（`NoSync` の根と信頼できる時刻源を除く）の応答、既定5秒以上のスパイク（HoldPeriod の期間を除き、900秒継続まで無視）、`MaxPosPhaseCorrection`・`MaxNegPhaseCorrection` 超過のずれは時計に適用しません | [2.3 時刻の測定と時計の補正](#ch07-clock-discipline) |
| ドメインメンバーと DC はどこから時刻を取り、DC 同士の循環をどう防いでいるか | メンバーは自ドメインの DC から、DC は点数と制約に従って上流の DC から取得し、最終的にフォレストルート PDC エミュレーターへ集約されるため循環が起きません | [2.4 ドメインの時刻の階層](#ch07-domain-hierarchy) |
| ドメイン階層の同期と手動指定の外部 NTP では、応答の署名はどう違うか | ドメイン階層内の同期では Netlogon が管理するセッション鍵で MS-SNTP 署名が付きますが、手動指定の外部 NTP には既定で署名が付きません | [2.5 時刻の通信と認証](#ch07-time-authentication) |
| 設定した時刻源が実際に使われているとは限らないのはなぜか | 同期先の選ばれ方は実効の `Type`（`NT5DS` か `NTP`）で決まり、ローカルと GPO の優先関係は `w32tm /query /configuration` の設定由来（`Local`・`Policy`）で確認する必要があるためです | [2.6 時刻源と同期の構成](#ch07-source-configuration) |
| ミリ秒単位の精度は既定の構成で得られるか | 得られるとは限りません。根の参照から対象機までの経路全体と仮想化ホストが、目標ごとの遅延・Stratum・hop 数・CPU 使用率のサポート境界を満たす必要があります | [3.1 高精度の時刻と仮想化](#ch07-precision-virtualization) |

<a id="ch07-related" name="ch07-related"></a>

関係する章は次のとおりです。

- DNS の名前解決、ゾーン、DNSSEC 検証：[第6章](06-dns.md#ch06-overview)
- 遠隔管理（MS-W32T）が使う RPC とポート要件：[第8章](08-rpc.md#ch08-overview)
- 複製の競合解決で発生元更新時刻を比較する仕組み：[第11章](11-replication-model.md#ch11-overview)
- フォレストルート PDC エミュレーターの役割と移動時の扱い：[第14章](14-operations-masters.md#ch14-overview)
- 仮想 DC の復元保護と世代識別：[第26章](26-virtualized-domain-controllers.md#ch26-overview)
- Kerberos 認証子の時刻検証と既定5分の許容差：[第31章](31-kerberos.md#ch31-overview)
- GPO の適用対象を PDC に絞る Windows Management Instrumentation（WMI）フィルターとセキュリティフィルター：[第42章](42-core-group-policy.md#ch42-security-wmi-filtering)
- 症状から名前解決、認証、複製などを切り分ける順序：[第70章](70-troubleshooting-diagnostics.md#ch70-overview)

<a id="ch07-references" name="ch07-references"></a>

## 参考資料

- [1] <a id="ch07-ref-1" name="ch07-ref-1"></a>How the Windows Time Service Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc773013(v=ws.10)
- [2] <a id="ch07-ref-2" name="ch07-ref-2"></a>How the Windows Time Service works。https://learn.microsoft.com/en-us/windows-server/networking/windows-time-service/how-the-windows-time-service-works
- [3] <a id="ch07-ref-3" name="ch07-ref-3"></a>Windows Time service tools and settings。https://learn.microsoft.com/en-us/windows-server/networking/windows-time-service/windows-time-service-tools-and-settings
- [4] <a id="ch07-ref-4" name="ch07-ref-4"></a>Support boundary for high accuracy time。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/support-boundary-high-accuracy-time
- [5] <a id="ch07-ref-5" name="ch07-ref-5"></a>Configuring systems for high accuracy。https://learn.microsoft.com/en-us/windows-server/networking/windows-time-service/configuring-systems-for-high-accuracy
- [6] <a id="ch07-ref-6" name="ch07-ref-6"></a>MS-W32T: Overview。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-w32t/da701c3b-1e54-4645-bca3-bd58e901d1b6
- [7] <a id="ch07-ref-7" name="ch07-ref-7"></a>Time accuracy improvements for Windows Server 2016。https://learn.microsoft.com/en-us/windows-server/networking/windows-time-service/windows-server-2016-improvements
- [8] <a id="ch07-ref-8" name="ch07-ref-8"></a>MS-SNTP: Network Time Protocol (NTP) Authentication Extensions。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-sntp/8106cb73-ab3a-4542-8bc8-784dd32031cc
- [9] <a id="ch07-ref-9" name="ch07-ref-9"></a>Service overview and network port requirements for Windows。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [10] <a id="ch07-ref-10" name="ch07-ref-10"></a>Windows Time Service Technical Reference。https://learn.microsoft.com/en-us/windows-server/networking/windows-time-service/windows-time-service-tech-ref
- [11] <a id="ch07-ref-11" name="ch07-ref-11"></a>Time synchronization may not succeed when you try to synchronize with a non-Windows NTP server。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/time-synchronization-not-succeed-non-ntp
- [12] <a id="ch07-ref-12" name="ch07-ref-12"></a>Policy CSP - ADMX_W32Time。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-w32time

[前の章：第6章](06-dns.md)｜[目次](../README.md#章一覧)｜[次の章：第8章](08-rpc.md)
