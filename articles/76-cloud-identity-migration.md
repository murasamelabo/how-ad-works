# Active Directory からクラウド ID への移行の仕組み

<!-- chapter-format: playbook -->

[前の章：第75章](75-forest-restructuring-migration.md)｜[目次](../README.md#章一覧)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）で、Windows Server 2016／2019／2022 のドメインコントローラー（DC）と Windows 11 のクライアントとの違いも扱います。

<a id="ch76-key-points" name="ch76-key-points"></a>

**この章のキーポイント**

- [AD DS](../GLOSSARY.md#term-ad-ds) への依存は、認証、ディレクトリのデータ、名前解決、端末、サーバーの管理、ほかの基盤との連携の6種類に分けて数えます。種類ごとに記録の残る場所が違い、1つの道具ですべては見えません。
- [DC](../GLOSSARY.md#term-dc) を外すには、AD DS がどこからどのように使われているかの把握が欠かせません。本章では、主に Microsoft Defender for Identity（MDI）のセンサーが集める記録と高度な検索で利用状況を確かめ、センサーで見えない通信を Windows のイベントで補います。
- 本章の移行手順は、記録を集める仕組みを整える（段階1）、依存の一覧を作る（段階2）、新しい依存を増やさない（段階3）、依存を種類ごとに解消する（段階4）、確認段階でゼロを判定する（段階5）、DC とドメインを外す（段階6）の6段階で進めます。
- 変更内容・ゼロを示す指標・戻し方の3つを定めた確認段階を1つずつ完了させ、観測期間にわたってゼロであることを確かめてから次の確認段階に移ります。記録を取っていない通信はゼロに見えるだけです。
- Microsoft の5つの段階（State 1〜5、[[1]](#ch76-ref-1)[[2]](#ch76-ref-2)）は組織の到達状態を示す枠組みであり、ドメインや[フォレスト](../GLOSSARY.md#term-forest)全体を外す一貫した手順や数値の基準は含まれていません。本章の段階1〜6と Microsoft の5つの段階の対応は[1.3節](#ch76-overview-gates)に示します。一部の機能を AD DS に残すハイブリッド維持（State 4）か完全退役（State 5）かは、観測データと技術条件を組み合わせて判断します。

**目次**

- [1. 判断の枠組み](#ch76-overview)
  - [1.1 この章で分かること：依存をゼロにしてから外す](#ch76-overview-approach)
  - [1.2 AD DS への依存の種類と置き換え先](#ch76-overview-categories)
  - [1.3 Microsoft の5つの段階・3つの流れと本章の段階1〜6の対応](#ch76-overview-gates)
  - [1.4 移行を止める・ハイブリッド維持を選ぶ判断基準](#ch76-stop-or-hybrid-decision)
- [2. 段階ごとの進め方](#ch76-basics)
  - [2.1 段階1 記録を集める仕組みを整える](#ch76-visibility)
  - [2.2 段階2 依存の一覧を作る](#ch76-ledger)
  - [2.3 段階3 新しい依存を増やさない](#ch76-no-new-dependencies)
  - [2.4 段階4 依存を種類ごとに解消する](#ch76-routing-devices)
  - [2.5 段階5 確認段階でゼロを判定する](#ch76-gates)
  - [2.6 段階6 DC とドメインを外す](#ch76-retire-dc)
- [3. 詳細と備え](#ch76-details)
  - [3.1 高度な検索のテーブルと列](#ch76-hunting-tables)
  - [3.2 NTLM の拡張監査のイベントと理由のコード](#ch76-ntlm-audit-events)
  - [3.3 LDAP 署名とチャネルバインディングの監査](#ch76-ldap-audit-events)
  - [3.4 RC4 の利用の見つけ方](#ch76-rc4-detection)
  - [3.5 イベント 1644 による検索の記録](#ch76-event-1644)
  - [3.6 移行の手段の要点](#ch76-migration-tools)
  - [3.7 よくある失敗](#ch76-common-failures)
  - [3.8 設定値・既定値・上限の一覧](#ch76-values)
- [4. 段階ごとの確認手順](#ch76-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch76-ho-tools)
  - [4.2 段階1の確認：センサーと監査の設定を確認する](#ch76-observe-sensors)
  - [4.3 段階1の確認：監視していないサーバーと平文の資格情報の評価を確認する](#ch76-observe-assessments)
  - [4.4 段階2・4の確認：Kerberos の暗号と RC4 のイベントを確認する](#ch76-observe-rc4)
  - [4.5 段階2・4の確認：NTLM の利用を理由とともに確認する](#ch76-observe-ntlm)
  - [4.6 段階2・4・5の確認：LDAP 署名とチャネルバインディングの記録を確認する](#ch76-observe-ldap-events)
  - [4.7 段階2の確認：LDAP の平文の bind と検索を高度な検索で確認する](#ch76-observe-ldap-hunting)
  - [4.8 段階2・6の確認：DNS の動的更新の送り元を確認する](#ch76-observe-dns)
  - [4.9 段階2・4の確認：GPO の設定を Intune へ移せるかを確認する](#ch76-observe-gpo)
  - [4.10 段階2・3・4の確認：コンピューターアカウントと端末・サーバーの参加状態を確認する](#ch76-observe-devices)
  - [4.11 段階2・5の確認：サービスアカウントと接続先を確認する](#ch76-observe-service-accounts)
  - [4.12 段階2・4の確認：AD FS のアプリの利用状況を確認する](#ch76-observe-adfs)
  - [4.13 段階5の確認：設定を切り替えた後に失敗したときの調べ方](#ch76-diagnosis)
  - [4.14 段階6の確認：外す DC に残る利用と降格の前提を確認する](#ch76-observe-dc-retirement)
- [まとめ](#ch76-summary)
- [参考資料](#ch76-references)

<a id="ch76-overview" name="ch76-overview"></a>

## 1. 判断の枠組み

<a id="ch76-overview-approach" name="ch76-overview-approach"></a>
<a id="ch76-related" name="ch76-related"></a>

### 1.1 この章で分かること：依存をゼロにしてから外す

AD DS からクラウド ID への移行では、AD DS に頼っている処理を記録から数え、[Microsoft Entra ID](../GLOSSARY.md#term-entra-id) などへ移して残存件数をゼロにしたうえで、DC やドメインを外します。AD DS を使い続ける場合の[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）と Intune の併用は[第56章](56-group-policy-preferences.md#ch56-overview)、Windows Server 2025 への移行は[第74章](74-windows-server-2025-migration.md#ch74-overview)が扱います。ここで判断が要るのは、どの記録で依存を見つけ、どの順序で減らし、ゼロになったことをどの指標で確かめるかの3点です。本章で扱う製品は、Microsoft Entra ID、Microsoft Defender for Identity（MDI）のセンサー v3.x、[Microsoft Entra Connect Sync](../GLOSSARY.md#term-entra-connect-sync) と Cloud Sync です[[1]](#ch76-ref-1)[[8]](#ch76-ref-8)。

AD DS を減らす作業は、DC の台数ではなく、AD DS への依存から始めます。DC を外せるのは、その DC に認証を求め、検索を送り、名前を問い合わせる相手がいなくなったときです。そのため、まず AD DS に頼っている処理を記録から拾って1行ずつ一覧にします。次に、一覧の項目をクラウドの仕組みなどへ移し、確認段階ごとに残件をゼロへ減らします。最後に、ゼロが観測期間にわたって続いたことを確かめてから、DC やドメインを外します。

DC を外すには、AD DS がどこから、どのように使われているかの把握が欠かせません。把握の方法には、DC のイベントログを集めて分析する、ネットワークの通信を取得する、サーバーやアプリケーションの設定を棚卸しするなど、いくつかの方法があります。本章では、主に MDI のセンサーが DC から集める記録と、Microsoft Defender ポータルの高度な検索で確かめます。センサーで見えない通信は、Windows のイベントなどで補います（[2.1節](#ch76-visibility)）。

本章の手順が示すのは、記録から依存を見つけ、確認段階ごとにゼロを確かめて、DC を外す判断の根拠をそろえるところまでです。記録がゼロでも、観測期間より長い周期の処理や、センサーに見えない通信が残っていれば、依存がなくなったとは言えません（[2.1.4節](#ch76-visibility-retention)）。ドメイン全体を外す一貫した手順書や数値の基準は Microsoft の資料に含まれておらず、個々の条件を組み合わせて判断します（[2.6節](#ch76-retire-dc)）。

コンピューターアカウントの認証、[信頼関係](../GLOSSARY.md#term-ad-trust)、スキーマ拡張など、置き換え先のない機能が残る組織では、この章の手順を最後まで進めても DC を外せません。その場合は AD DS を最小限にして維持する判断になります（[1.4節](#ch76-stop-or-hybrid-decision)）。前の[第75章](75-forest-restructuring-migration.md)はフォレストの再構成による移行を扱いました。本章はその先として、AD DS への依存を減らして外す移行を扱い、同期と Hybrid join の仕組みは[第73章](73-hybrid-identity-entra-connect.md#ch73-overview)を前提にします。

この取り組みは「AD minimization journey」と呼ばれ、Microsoft の資料では AD DS が既定の依存先から例外へと縮んでいく「Microsoft の5つの段階（State 1〜5）」として整理されています[[1]](#ch76-ref-1)。組織によっては AD DS を完全に廃止せず、一部の機能を残す判断もあります[[2]](#ch76-ref-2)[[6]](#ch76-ref-6)。本章の段階1〜6の進め方は、どちらの終わり方にも使えます。全体の流れを[図76-1](#figure-76-cloud-identity-migration-01)に示します。

<a id="figure-76-cloud-identity-migration-01" name="figure-76-cloud-identity-migration-01"></a>

![図76-1 依存を一覧にし、収束させ、退役させる流れ](../images/76-cloud-identity-migration-01.png)

**図76-1**　依存を一覧にし、収束させ、退役させる流れ

[図76-1](#figure-76-cloud-identity-migration-01)のとおり、移行作業は依存の一覧化、種類ごとの解消、DC とドメインの退役という順に運びます。まず DC やサーバーの記録を集めて依存を1行ずつ記録し、次に各行へ移行手段を割り当てて確認段階を1つずつ完了するごとに残件を減らします。切り替え後に新たな依存が見つかった場合は、記録の収集から一覧へ戻して追加します。退役へ移れるのは、残件がゼロになってからです。

さらに詳しく：[2.2 段階2 依存の一覧を作る](#ch76-ledger)、[2.5 段階5 確認段階でゼロを判定する](#ch76-gates)、[2.6 段階6 DC とドメインを外す](#ch76-retire-dc)

<a id="ch76-overview-categories" name="ch76-overview-categories"></a>
<a id="ch76-replacement-map" name="ch76-replacement-map"></a>

### 1.2 AD DS への依存の種類と置き換え先

AD DS への依存には、性質の違うものが混ざっています。従来のアプリケーションの依存は、利用者の認証と認可、ディレクトリデータの利用、サーバー管理の3つに大別できます[[5]](#ch76-ref-5)。このうち認証と認可には [Kerberos](../GLOSSARY.md#term-kerberos)、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）の bind、[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）が含まれます。ディレクトリデータの利用には、LDAP 検索、スキーマ拡張、オブジェクトの読み書きが含まれます。DC 自体を外すには、これら3つに名前解決、端末、他基盤との連携（フェデレーション、証明書、パスワード変更・プロビジョニング）を加えた6種類すべてを一覧で追跡する必要があります。6つの種類と主な中身を[図76-2](#figure-76-cloud-identity-migration-02)に示します。

<a id="figure-76-cloud-identity-migration-02" name="figure-76-cloud-identity-migration-02"></a>

![図76-2 AD DS への依存の6つの種類](../images/76-cloud-identity-migration-02.png)

**図76-2**　AD DS への依存の6つの種類

[図76-2](#figure-76-cloud-identity-migration-02)のとおり、AD DS の DC に対する依存は6つの種類に分けて捉えます。「認証」と「ディレクトリのデータ」はアプリケーションと利用者が DC へ送る要求、「名前解決」と「端末」は端末が DC の [Domain Name System](../GLOSSARY.md#term-dns)（DNS）とドメイン参加に頼る部分、「サーバーの管理」と「連携」は運用の基盤が AD DS を前提にしている部分です。同じアプリケーションが複数の種類にまたがることはよくあり、たとえば Kerberos で認証し LDAP でグループを検索するアプリケーションは、「認証」と「ディレクトリのデータ」の両方に一覧の行を持ちます。

AD DS と Entra ID は、データの構造も認証のプロトコルも違う別の基盤です（[第73章 2.1節](73-hybrid-identity-entra-connect.md#ch73-directory-boundary)）。そのため、AD DS の機能を1つずつ Entra ID の同じ名前の機能に対応させることはできません。置き換える先が見つからない機能は、依存の一覧に最後まで残ります。

移行によって切り替わる技術基盤を、標準プロトコルと AD DS／Microsoft Entra ID それぞれの実装・拡張で対比すると次のとおりです。

| 技術の役割 | AD DS 側の標準プロトコルと実装・拡張 | クラウド移行先の標準プロトコルと Entra ID 実装・拡張 |
| --- | --- | --- |
| 利用者認証とシングルサインオン（SSO）・パスワード管理 | Kerberos v5（RFC 4120）＋AD の特権属性証明書（PAC）・[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）／パスワード複製ポリシー（PRP）、NTLM、AD DS への直接パスワード変更 | OpenID Connect（OIDC）／OAuth 2.0、Security Assertion Markup Language（SAML）2.0、FIDO2＋Entra ID の条件付きアクセス・Primary Refresh Token（PRT）、セルフサービスパスワードリセット（SSPR）・Microsoft Entra Password Protection |
| ディレクトリ参照とプロビジョニング | LDAP／[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）＋AD スキーマ・ACL・DirSync、オンプレミスの ID 管理システム | HTTPS／System for Cross-domain Identity Management（SCIM）・Microsoft Graph API＋Entra アプリプロビジョニング・クラウド HR プロビジョニング・正本（Source of Authority、SOA）変換 |
| 端末・サーバーの構成管理 | ドメイン参加・GPO・AD コンピューターアカウント | Entra join・Intune によるモバイルデバイス管理（MDM）・構成サービスプロバイダー（CSP）の [Policy CSP](../GLOSSARY.md#term-policy-csp)・Windows Autopilot・Azure Arc |
| 名前解決 | DNS（RFC 1034／1035）＋[AD 統合ゾーン](../GLOSSARY.md#term-ad-integrated-zone)・動的更新 | 独立した DNS 基盤（Azure DNS や専用 DNS サーバー） |

AD DS の機能のうち、Entra ID に置き換え先がない代表的なものが3つあります。1つ目は信頼です。Entra ID にはドメインやフォレストの信頼という概念がありません[[2]](#ch76-ref-2)。2つ目は[組織単位](../GLOSSARY.md#term-ou)（OU）と GPO です。クラウドだけで管理する端末（cloud-native endpoint）では、[グループポリシー](../GLOSSARY.md#term-group-policy)による従来の設定の強制はできず、既存の GPO をそのまま Intune へ移すのではなく要件に合わせて設定を作り直すのが基本です[[64]](#ch76-ref-64)。3つ目はコンピューターの認証です。Entra join の端末は AD DS にコンピューターオブジェクトを持たないので、AD のコンピューターアカウントの認証に頼るアプリケーションやリソースは動きません[[60]](#ch76-ref-60)。

Kerberos の扱いは、資料によって書き方が違います。cloud-native endpoint の計画の資料は、Microsoft Entra は Kerberos 認証のプロトコルをサポートしないと書いています。さらに、Microsoft Entra Kerberos は cloud-native の構成では使われず、ドメインで認証する要件を回避する手段にもならないとしています[[64]](#ch76-ref-64)。一方、Entra Kerberos の資料群は、Entra ID が AD のドメイン向けの部分チケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を発行する仕組み（[第73章 2.6節](73-hybrid-identity-entra-connect.md#ch73-cloud-kerberos-trust)）や、Entra Kerberos を使う Hybrid join（プレビュー）を説明しています[[62]](#ch76-ref-62)。2つの記述は、前者が「クラウドだけの端末の認証基盤」としての Entra ID を、後者が「AD DS のレルムへ接続する仕組み」を指していると読むと矛盾しません。AD DS のレルムのリソースでは、どちらの場合も Kerberos の[サービスチケット](../GLOSSARY.md#term-service-ticket)を最後に発行するのは AD DS の DC です。例外は `KERBEROS.MICROSOFTONLINE.COM` のレルムに属するリソースで、Azure Files などでは、クライアントがクラウド TGT を Entra ID に示してサービスチケットを受け取り、DC を使いません[[73]](#ch76-ref-73)。一覧の Kerberos の行は、AD DS のレルムのリソースに対するものであれば、DC がなくなれば成り立たない行として数えます。

AD DS の機能ごとの置き換え先と、置き換え先のない機能を[図76-3](#figure-76-cloud-identity-migration-03)に示します。

<a id="figure-76-cloud-identity-migration-03" name="figure-76-cloud-identity-migration-03"></a>

![図76-3 AD DS の機能と Entra ID の置き換え先](../images/76-cloud-identity-migration-03.png)

**図76-3**　AD DS の機能と Entra ID の置き換え先

[図76-3](#figure-76-cloud-identity-migration-03)では、AD DS の機能のうち利用者の認証、グループ、端末の設定にはクラウド側に置き換え先がありますが、端末の設定は既存の GPO をそのまま移すのではなく MDM の構成として作り直します。一方、コンピューターの認証とドメイン間の信頼には Entra ID に直接の置き換え先がありません。LDAP と Kerberos に頼る従来のアプリケーションは、Microsoft Entra Domain Services などの互換環境へ移すか、アプリケーション自体を置き換えるかで対処します（[2.2.13節](#ch76-routing-legacy-apps)）。

さらに詳しく：[2.2.12 アプリケーションの認証方式による振り分け](#ch76-routing-apps)、[2.4 段階4 依存を種類ごとに解消する](#ch76-routing-devices)

<a id="ch76-overview-gates" name="ch76-overview-gates"></a>
<a id="ch76-journey-streams" name="ch76-journey-streams"></a>

### 1.3 Microsoft の5つの段階・3つの流れと本章の段階1〜6の対応

AD DS を減らす取り組みは、Microsoft の資料では到達状態を示す「Microsoft の5つの段階（State 1〜5）」で整理されていますが、Microsoft Learn の導入ガイド（introduction）と現状評価ガイド（posture）で段階の呼び名が異なります[[1]](#ch76-ref-1)[[2]](#ch76-ref-2)。両方の名称を次に並べます。

| 番号 | 導入ガイドの段階 | 現状評価ガイドの状態 | 主な特徴 |
| --- | --- | --- | --- |
| 1 | Cloud Attached（Identification、識別） | Cloud attached | AD DS が正本で、クラウドの ID は付け足した状態。ID、アプリ、端末の全体を洗い出す |
| 2 | Hybrid（Modernization、モダン化） | Hybrid | クラウドの ID で保護を強める。依存するアプリとサービスを特定する |
| 3 | Cloud-First（Adoption、導入） | Cloud first | 新しい利用者、グループ、アプリ、端末を既定でクラウドに作る |
| 4 | On-premises AD minimized（Reduction、削減） | Active Directory minimized | AD DS を既定の依存先から例外へ縮める |
| 5 | Cloud Only（Optimization、最適化） | 100% cloud | 利用者、グループ、端末をすべて Entra ID で管理し、AD DS を外せる |

利用者とグループ、アプリケーション、端末の3つの流れは互いに独立して進められます[[1]](#ch76-ref-1)。この3つは「3つの柱」とも呼ばれ、アプリケーションの移行のように5つの状態すべてにまたがる作業もあります。多くの組織は3番目の状態にもっとも長くとどまり、全体は数年にわたる取り組みになります[[2]](#ch76-ref-2)。導入ガイドと現状評価ガイドの呼び名は表現が違うだけで、段階の中身は同じ順序で並んでいるため、以降は導入ガイドの名称を使います。

3つの流れが別々の段階にある状態の例を[図76-4](#figure-76-cloud-identity-migration-04)に示します。

<a id="figure-76-cloud-identity-migration-04" name="figure-76-cloud-identity-migration-04"></a>

![図76-4 5つの段階と3つの流れ](../images/76-cloud-identity-migration-04.png)

**図76-4**　5つの段階と3つの流れ

[図76-4](#figure-76-cloud-identity-migration-04)のように、5つの段階に対する進み具合は3つの流れごとに異なります。この例では端末の流れが Cloud-First まで進んでいる一方、利用者とグループの流れは Hybrid にとどまり、アプリケーションの流れはその間にあります。どの流れがどこまで進むかは組織ごとに違いますが、DC を外せるのは3つの流れがすべて最終段階へ届いたときだけであり、1つの流れが先に進んでも DC は外せません。

段階の名前は進み具合を共有するための目印です。各段階に「出口の条件」の説明はありますが、段階を進める条件は数値で示されていません[[2]](#ch76-ref-2)。そのため実際の進み具合は、段階の呼び名ではなく[2.5節](#ch76-gates)の各確認段階の完了指標で測ります。

一覧の行は、ばらばらに減らすとどこまで進んだかが分からなくなります。そこで、行を減らす変更は1件ずつ、確認段階（変更内容・ゼロを示す指標・戻し方）を決めてから実施します。たとえば [LDAP 署名](../GLOSSARY.md#term-ldap-signing)の確認段階では、署名を求めない bind を DC が受け付けた件数（イベント 2887）がゼロになったことを確かめてから、署名を必須にします[[24]](#ch76-ref-24)。順序は、取り返しのつかない変更を後ろに置き、ほかの確認の前提になる記録の収集を先頭に置いて決めます。

第2部の段階1〜6は、Microsoft の5つの段階（State 1〜5）を作業の順序に対応させたものです。

| 本章の段階 | 主な目的 | 対応する Microsoft の段階 | 関係する流れ | 対応する節 |
| --- | --- | --- | --- | --- |
| 段階1 記録を集める仕組みを整える | 全 DC・連携サーバーのセンサーと監査設定、観測期間をそろえる | State 1（Cloud Attached） | 全体基盤 | [2.1節](#ch76-visibility) |
| 段階2 依存の一覧を作る | 6種類の依存を1行ずつ記録し、所有者と移行手段を振り分ける | State 1〜2（Cloud Attached〜Hybrid） | 3つの流れすべて | [2.2節](#ch76-ledger) |
| 段階3 新しい依存を増やさない | 変更審査と展開方針で新規ドメイン参加・新規従来プロトコルを止める | State 3（Cloud-First） | 3つの流れすべて | [2.3節](#ch76-no-new-dependencies) |
| 段階4 依存を種類ごとに解消する | クラウド側保護・AD FS・端末と GPO・プロトコル・SOA・ファイルなどを移す | State 2〜4（Hybrid〜AD minimized） | 利用者・アプリ・端末 | [2.4節](#ch76-routing-devices) |
| 段階5 確認段階でゼロを判定する | 8つの確認段階のゼロ確認とサービスアカウントの無効化観測を行う | State 4〜5（AD minimized〜Cloud Only） | 3つの流れすべて | [2.5節](#ch76-gates) |
| 段階6 DC とドメインを外す | 残存トラフィックのゼロ確認、役割と DNS の移行、段階的降格と最終降格を行う | State 5（Cloud Only） | 全体基盤 | [2.6節](#ch76-retire-dc) |

<a id="ch76-stop-or-hybrid-decision" name="ch76-stop-or-hybrid-decision"></a>

### 1.4 移行を止める・ハイブリッド維持を選ぶ判断基準

AD DS からクラウド ID への移行は、すべての組織が完全な Cloud Only（State 5）へ到達することを必須とするものではありません。Microsoft の移行モデルでも、業務目標と技術条件に応じて一部の機能を AD DS に残す「Active Directory minimized（State 4）」を到達点として選ぶ判断が明示されています[[1]](#ch76-ref-1)[[2]](#ch76-ref-2)[[6]](#ch76-ref-6)。すべての依存を無理に外そうとして業務を止める前に、ハイブリッド維持か移行停止を選ぶ条件を決めてください。

筆者の経験では、AD DS の廃止はとても大変なプロジェクトです。廃止の方針を社内に周知すると、さまざまな部門から廃止の延期や中止を求める声が上がる企業も少なくありません。部門で導入してまだ減価償却が終わっていないシステムや、AD DS に依存する事業の中核のシステムを持つ部門には、移行の期間が要るためです。こうした声の一つ一つに答え、部門ごとの移行を手伝い、それらの移行が終わらないうちは、AD DS を完全に止めることは難しいでしょう。

そのため筆者は、AD DS の廃止だけを目標にする必要はないと考えています。最初に検討するのは、何のために AD DS からの移行を進めるのか、つまり目的がセキュリティの強化なのか、運用コストの削減なのかです。目的によって、自社にとって最もよい到達点は変わります。たとえば、ハイブリッド ID をやめてクラウド ID との同期を外し、AD DS をレガシーアプリケーションの互換のための独立した ID 基盤として残す、という結論もあります。この場合、利用者のアカウントはクラウド側を正本にします（[2.4.5節](#ch76-routing-identities)）。AD DS が侵害されてもクラウド ID へ影響が波及するリスクを下げつつ、移行できないアプリケーションを使い続けられます。完全な廃止、一部の機能を残すハイブリッド維持、独立した ID 基盤としての維持のどれが自社に最も合うかを、目的に照らして検討してください。ハイブリッド維持や移行停止を選ぶ条件の例は次のとおりです。

| 判断の観点 | ハイブリッド維持・移行停止を選ぶ条件 | 維持する場合の扱い |
| --- | --- | --- |
| コンピューターアカウントの認証 | Entra join の端末では使えないコンピューターアカウントの認証に依存する業務システムやネットワーク機器が代替不能である[[60]](#ch76-ref-60)[[64]](#ch76-ref-64) | 該当端末・システムだけを例外として AD DS に残し、新規の一般端末は Entra join とする[[4]](#ch76-ref-4) |
| ドメイン・[フォレスト信頼](../GLOSSARY.md#term-forest-trust) | Entra ID に同等の機能がない AD DS のドメイン信頼・フォレスト信頼を外部連携や業務基盤が前提としている[[2]](#ch76-ref-2) | 信頼を必要とするワークロードだけを隔離し、クラウド側の特権を同期アカウントから切り離す[[7]](#ch76-ref-7) |
| スキーマ拡張・直接書き込み | 既存の AD スキーマ拡張や同期済みオブジェクトへの直接 LDAP 書き込みが必須であり、Microsoft Entra Domain Services の制約（スキーマ拡張不可・同期リソースへの書き込み不可）を満たせない[[5]](#ch76-ref-5)[[58]](#ch76-ref-58)[[59]](#ch76-ref-59) | アプリの改修・置き換え計画が立つまで最小構成の AD DS を維持し、依存の一覧へ期限と所有者を記録する |
| ユーザー SOA 変換の非対応条件 | オンプレミスの Exchange やパスワードによる LDAP／Kerberos 認証など、ユーザー正本（SOA）変換の前提を外れるワークロードが残っている[[41]](#ch76-ref-41) | 該当ユーザーの AD DS アカウントと同期を維持しつつ、非該当ユーザーとクラウド専用グループから順に SOA を移す |
| 事業価値と移行コスト | アプリのアップグレード経路がなく、改修または置き換えの費用・期間が事業価値に見合わない[[5]](#ch76-ref-5) | 廃止時期が決まるまで AD DS に残すか、Infrastructure as a Service（IaaS）上の隔離環境へ移す判断を経営層・アプリ所有者と合意する[[5]](#ch76-ref-5) |

AD DS を残す判断をした場合でも、段階1〜3（記録の収集・依存の一覧化・新しい依存を増やさない運用）と段階4のプロトコル強化（NTLMv1・LDAP 署名・チャネルバインディング・RC4・NTLM 削減）はそのまま有効です。AD DS を「既定の依存先」から「管理された最小の例外」へ縮めた状態で運用し、対象アプリケーションの更改や廃止に合わせて段階5・段階6を再開します[[1]](#ch76-ref-1)[[2]](#ch76-ref-2)。

<a id="ch76-basics" name="ch76-basics"></a>

## 2. 段階ごとの進め方

<a id="ch76-visibility" name="ch76-visibility"></a>

### 2.1 段階1 記録を集める仕組みを整える

**目的**

すべての DC と連携サーバー（Active Directory フェデレーションサービス（AD FS）、[Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）、Microsoft Entra Connect）から、認証・検索・監査の記録を収集します。記録に漏れがないようにして、後続の確認段階でゼロと判定できる根拠にします。

**始める条件**

- 対象フォレスト内のすべての DC と連携サーバーの一覧が把握できていること。
- Microsoft Defender ポータルの構成権限（Security Administrator または該当のロールベースアクセス制御（RBAC）権限）と、DC の監査ポリシーを構成する権限があること[[8]](#ch76-ref-8)。

**作業**

依存の一覧は記録からしか作れません。記録を取っていない DC、記録の設定が足りない DC、保持期間を過ぎた記録は、どれも「依存がない」ように見えます。そこで、MDI のセンサーと Windows のイベントを組み合わせ、それぞれで見える通信と見えない通信の範囲を確認してください。

<a id="ch76-visibility-sensors" name="ch76-visibility-sensors"></a>

#### 2.1.1 Defender for Identity のセンサー（v3.x と v2.x の違い）

MDI のセンサーは、DC などのサーバーにインストールされ、認証や検索の通信とイベントを Microsoft Defender ポータルへ送ります。sensor v3.x は、DC と、DC 以外で AD FS、AD CS、Microsoft Entra Connect を動かすサーバーを対象にしています[[8]](#ch76-ref-8)。v3.x 自体は2025年10月に一般提供となり、その後の更新を経て、2026年12月時点の導入要件はセンサー 3.0.10 以降（2026年9月以降の累積更新適用済みサーバー）となっています[[8]](#ch76-ref-8)[[9]](#ch76-ref-9)。

v3.x を入れるサーバーには、次の条件があります[[8]](#ch76-ref-8)。

- Windows Server 2019 以降で、2026年9月以降の累積更新を適用していること（センサー 3.0.10 以降。Windows Server 2019 は KB5122876、2022 は KB5122882、2025 は KB5122871）
- Microsoft Defender for Endpoint にオンボードしていること。または、Defender for Endpoint を使わない単体のオンボードを使うこと
- v2.x のセンサーが入っていないこと

単体のオンボードは、2026年10月に、DC、AD FS、AD CS、Entra Connect のサーバーで一般提供になりました。新しい展開が対象で、v2.x からの移行はまだ提供されていません[[9]](#ch76-ref-9)。DC 以外のサーバー（AD FS、AD CS、Entra Connect）で v3.x を手動で有効にする方法はプレビューです。これらのサーバーにだけ v3.x を入れる場合も、少なくとも1台の DC に v3.x が必要です[[8]](#ch76-ref-8)。v3.x は、Windows の `Sense` 基盤上で機能を有効にし、`LocalSystem` で動作します。Defender ポータルでは `Settings` → `Identities` → `On-premises` → `Sensor Management` タブで管理します[[9]](#ch76-ref-9)。旧 v2.x のように独立したセンサーパッケージ（`AATPSensor`）を追加でインストールする必要はなく、ディレクトリサービスアカウント（DSA）やグループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）も使いません[[8]](#ch76-ref-8)[[74]](#ch76-ref-74)。v2.x から v3.x へ移行する前には、ポータルの `Manage action accounts` で `Automatically use the sensor's local system account` を選びます。v2.x のセンサーが1台でも残り、ワークスペースに DSA／gMSA の設定が残っている間は、v3.x を含む全センサーで資格情報の検証が行われます。認証に失敗すると健全性アラートが出ます。そのため、全センサーを v3.x に移行したあとで、ワークスペース側の DSA／gMSA の設定を手動で削除します[[8]](#ch76-ref-8)。

センサーを入れた DC が受けた認証と検索は、Microsoft Defender ポータルへ届き、依存調査の記録になります（[図76-5](#figure-76-cloud-identity-migration-05)）。

<a id="figure-76-cloud-identity-migration-05" name="figure-76-cloud-identity-migration-05"></a>

![図76-5 Defender for Identity のセンサーを置くサーバー](../images/76-cloud-identity-migration-05.png)

**図76-5**　Defender for Identity のセンサーを置くサーバー

[図76-5](#figure-76-cloud-identity-migration-05)の構成では、オンプレミスの各 DC にセンサーを配置すると、認証や検索の記録が Microsoft Defender ポータルへ集まります。AD FS、AD CS、Entra Connect の各サーバーも監視対象になりますが、v3.x センサーを手動で有効にする方法はプレビューです。センサーを入れていない DC があると、その DC が受けた認証と検索はポータルに届かず、依存の一覧から抜け落ちます。センサーが送る記録の中身は[2.1.2節](#ch76-visibility-audit)と[3.1節](#ch76-hunting-tables)にあります。

MDI には、監視していない DC と連携サーバーを検出する4つの評価があります。対象は `Unmonitored domain controllers`、`Unmonitored ADFS servers`、`Unmonitored ADCS servers`、`Unmonitored Microsoft Entra Connect servers` です。連携サーバーの3つの評価は、Defender for Endpoint がそのサーバーを見つけている場合にだけ表示されます[[13]](#ch76-ref-13)。評価の状態とスコアは24時間ごとに更新されるので、センサーを入れた直後は前の結果が残ります[[12]](#ch76-ref-12)。

実機で確かめる：[4.2 段階1の確認：センサーと監査の設定を確認する](#ch76-observe-sensors)、[4.3 段階1の確認：監視していないサーバーと平文の資格情報の評価を確認する](#ch76-observe-assessments)

<a id="ch76-visibility-audit" name="ch76-visibility-audit"></a>

#### 2.1.2 監査の設定と必要なイベント

センサーは、サーバーの Windows のイベントも使います。DC で必要なイベントには、4776（NTLM の資格情報の検証）、8004（NTLM の認証の記録）、5136（ディレクトリの変更）などがあります[[10]](#ch76-ref-10)。8004 は、DC の Default Domain Controllers Policy で次の3つのポリシーを設定したときに記録されます。8004 を使うと、MDI の NTLM の認証の記録に、接続先のサーバーの情報が加わります[[10]](#ch76-ref-10)。

- Network security: Restrict NTLM: Outgoing NTLM traffic to remote servers ＝ Audit all
- Network security: Restrict NTLM: Audit NTLM authentication in this domain ＝ Enable all
- Network security: Restrict NTLM: Audit Incoming NTLM Traffic ＝ Enable auditing for all accounts

v3.x には、監査の設定を自動で整える「Automatic Windows auditing configuration」があります。有効にすると、センサーは24時間ごとに現在の監査設定を調べ、足りない設定をサーバーのローカルポリシーに書き込みます。ただし、GPO の設定とローカルポリシーは競合し得るため、既存の監査 GPO と重ならないか事前に確認してください[[10]](#ch76-ref-10)。この機能は、2026年9月から10月の更新で、既定で有効になる展開が始まっています。既存の組織では、`Sensor management` タブのバナーで30日間通知された後に、段階的に有効になります（現在 Off の設定も対象です）。現在の設定を保つには、通知期間にバナーの `Opt out` を選びます[[9]](#ch76-ref-9)。この機能は2026年4月に一般提供になり、2026年8月に AD CS、AD FS、Entra Connect のサーバーへ広がりました[[9]](#ch76-ref-9)。自動の設定を使わない場合は、DefenderForIdentity の PowerShell モジュールの `New-MDIConfigurationReport` で設定の状態を報告させ、`Set-MDIConfiguration` で GPO を作って設定できます[[10]](#ch76-ref-10)。

さらに詳しく：[3.2 NTLM の拡張監査のイベントと理由のコード](#ch76-ntlm-audit-events)

実機で確かめる：[4.2 段階1の確認：センサーと監査の設定を確認する](#ch76-observe-sensors)

<a id="ch76-visibility-windows" name="ch76-visibility-windows"></a>

#### 2.1.3 Windows が残す記録と MDI に記録されない通信

MDI のほかにも、依存の調査に使える記録が Windows 自身にあります。どれも記録される条件が OS の既定状態と異なる場合があるため、一覧を作り始める前に各サーバーの設定を確かめてください。

| 記録 | 既定の状態と条件 | 一覧での用途 |
| --- | --- | --- |
| `Microsoft-Windows-NTLM/Operational` の拡張監査（4020〜4033） | Windows Server 2025 と Windows 11 バージョン 24H2 以降で既定で有効。Windows Server 2019／2022 は2026年10月13日以降の更新で使え、更新後の DC でチャネルとポリシーの有効状態を確認[[26]](#ch76-ref-26) | NTLM の送り元、宛先、理由 |
| Directory Service の 2887・2889 | 2887 は24時間ごとの集計で既定で記録。送り元ごとの 2889 は診断レベル2が必要[[24]](#ch76-ref-24) | 署名のない bind と平文の bind |
| Directory Service の 3040・3075 | 3040 はチャネルバインディングトークン（[CBT](../GLOSSARY.md#term-ldap-channel-binding)）のポリシーが Never のときの集計。送り元ごとの 3075 はポリシー1以上と診断レベル2が必要[[25]](#ch76-ref-25) | TLS 上の [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL） の bind のうち CBT のないもの（LDAPS 上の単純 bind は対象外） |
| DNS サーバーの Audit ログ（519・520 など） | 既定で有効。問い合わせの記録（分析ログ）は既定で無効[[35]](#ch76-ref-35) | 動的更新の送り元 |
| [イベント 1644](../GLOSSARY.md#term-ldap-event-1644) | 既定では記録しない。`15 Field Engineering` を 5 にする[[34]](#ch76-ref-34) | 負荷の高い LDAP の検索 |

Windows Server 2019／2022 では、各 DC やサーバーで `Microsoft-Windows-NTLM/Operational` チャネルと関連ポリシーが有効になりイベントが記録されるかを実機で確かめます[[26]](#ch76-ref-26)（[第32章 3.6節](32-ntlm-authentication.md#ch32-reduction-plan)）。

MDI に記録されない通信もあります。MDI が記録するのは LDAP の bind であり、LDAPS の bind は記録されません[[5]](#ch76-ref-5)。そのため、LDAPS で bind するアプリケーションは、MDI の記録だけでは一覧に現れません。LDAPS の bind は、DC の 3040（CBT のポリシーが Never のときの集計）か 3075（ポリシーが1以上で診断レベル2のとき、CBT を送らなかった送り元）で補います。ただし、新しく展開した Windows Server 2025 の既定（When supported）では 3040 は出ません。LDAPS 上の単純 bind は CBT の対象外なので、どちらのイベントにも現れません。そのため、DC の 636 番ポートへの接続元（ファイアウォールやネットワークの通信の記録）とアプリケーションの管理表でも確かめます（[2.2.4節](#ch76-ledger-ldap-bind)）。

さらに詳しく：[3.3 LDAP 署名とチャネルバインディングの監査](#ch76-ldap-audit-events)

実機で確かめる：[4.6 段階2・4・5の確認：LDAP 署名とチャネルバインディングの記録を確認する](#ch76-observe-ldap-events)

<a id="ch76-visibility-retention" name="ch76-visibility-retention"></a>

#### 2.1.4 保持期間と観測期間

記録は、決まった期間が過ぎると消えます。Defender ポータルの高度な検索（advanced hunting）で問い合わせられる期間は、既定で30日です[[20]](#ch76-ref-20)。2026年11月15日からは、Microsoft Defender Suite、Microsoft 365 E5、または Microsoft 365 E7 のライセンスを持つ組織で保持期間が拡張されました。対象の組織では、`IdentityLogonEvents`、`IdentityQueryEvents`、`IdentityDirectoryEvents` などの対応テーブルを90日まで問い合わせられます。IdentityAccountInfo はこの対象外で、30日のままです[[21]](#ch76-ref-21)。それより長く残すには、Microsoft Sentinel などへ送ります[[20]](#ch76-ref-20)[[21]](#ch76-ref-21)。Sentinel の Windows のセキュリティイベントの収集（Azure Monitor エージェント）では、「Common」の集合に 4768 と 8004 が含まれ、4769 と 4776 は含まれません[[23]](#ch76-ref-23)。RC4 と NTLM の一覧に 4769 や 4776 を使うなら、「All」か独自の XPath で集めます。

依存調査の観測期間は、保持期間とは別に決めます。月末の処理、四半期ごとの監査、年に一度の更新の作業など、まれにしか動かない処理があるからです。観測期間がこうした処理の周期より短ければ、その処理の依存は記録に現れません。保持期間と観測期間の関係を[図76-6](#figure-76-cloud-identity-migration-06)に示します。

<a id="figure-76-cloud-identity-migration-06" name="figure-76-cloud-identity-migration-06"></a>

![図76-6 保持期間と観測期間](../images/76-cloud-identity-migration-06.png)

**図76-6**　保持期間と観測期間

[図76-6](#figure-76-cloud-identity-migration-06)が示すように、高度な検索で直接さかのぼれる保持期間には限りがあるため、年に一度しか動かない処理のような長周期の依存は保持期間の外になり、Microsoft Sentinel などへ外部転送して長期保存した記録にしか残りません。観測期間の日数に一律の基準はないため、自組織のバッチ処理や監査の周期に合わせて決めます。

さらに詳しく：[3.8 設定値・既定値・上限の一覧](#ch76-values)

実機で確かめる：[4.14 段階6の確認：外す DC に残る利用と降格の前提を確認する](#ch76-observe-dc-retirement)

**終わる条件**

- [ ] Defender ポータルの `Sensor Management` で全 DC が `Onboarded` かつ `Running` になっており、`Unmonitored domain controllers` の対象が0件である。
- [ ] 全 DC で `Test-MDIConfiguration -Mode LocalMachine` または `New-MDIConfigurationReport` を実行し、NTLM（8004）・ディレクトリ変更（5136）・Kerberos（4769）の監査設定が準拠していることを確認した。
- [ ] 組織で最も周期の長い業務処理を覆う観測期間を定め、高度な検索の保持期間（30日または90日）を超える場合は Microsoft Sentinel などへの転送を構成した。

DC 上で MDI v3.x の基盤サービス（`Sense`）の稼働と旧 v2.x センサー（`AATPSensor`）の非競合を確かめる確認コマンドの例は次のとおりです（詳細は[4.2節](#ch76-observe-sensors)と[4.3節](#ch76-observe-assessments)）。

```powershell
Get-Service Sense,AATPSensor,AATPSensorUpdater -ErrorAction SilentlyContinue | Format-Table Name,Status,StartType,DisplayName -AutoSize
```

<a id="ch76-ledger" name="ch76-ledger"></a>
<a id="ch76-observations" name="ch76-observations"></a>

### 2.2 段階2 依存の一覧を作る

**目的**

6種類の AD DS 依存を共通の欄を持つ1行ずつの一覧へ集約し、各行の所有者（担当者）と移行手段（Entra ID 登録・互換環境・Intune 再作成・SOA 変換・廃止）を割り当てます。

**始める条件**

- 段階1が完了し、全 DC から MDI と Windows イベントの記録が安定して届いていること。
- アプリケーション所有者・ネットワーク担当・端末管理担当と、送り元サーバーの持ち主を突き合わせる体制ができていること[[2]](#ch76-ref-2)。

**作業**

依存の一覧は、AD DS への依存を1行ずつ記録した表です。どの行も同じ欄で記録することで、確認段階ごとにゼロかどうかを同じ基準で判定できます。一覧を作るための問いと記録の対応は次のとおりです（記録を取得する設定は[2.1節](#ch76-visibility)で整えます）。

| 問い | 答える記録 | 読む方法 | 説明の節 | 実機の節 |
| --- | --- | --- | --- | --- |
| すべての DC と連携サーバーを監視しているか | Defender for Identity のセンサーの一覧、評価「Unmonitored domain controllers」 | Defender ポータル | [2.1](#ch76-visibility) | [4.2](#ch76-observe-sensors)、[4.3](#ch76-observe-assessments) |
| RC4 のチケットを使うサービスはどれか | DC の 4769 の暗号の欄、System ログの Kdcsvc 201〜209 | `Get-WinEvent` | [2.2.2](#ch76-ledger-kerberos)、[3.4](#ch76-rc4-detection) | [4.4](#ch76-observe-rc4) |
| どこからどこへ、なぜ NTLM を使うか | `Microsoft-Windows-NTLM/Operational` の 4020〜4033、IdentityLogonEvents | `Get-WinEvent`、高度な検索 | [2.2.3](#ch76-ledger-ntlm)、[3.2](#ch76-ntlm-audit-events) | [4.5](#ch76-observe-ntlm) |
| 署名のない bind や平文の bind を送るのは誰か | Directory Service の 2887・2889、IdentityLogonEvents の LDAP Cleartext | `Get-WinEvent`、高度な検索 | [2.2.4](#ch76-ledger-ldap-bind)、[3.3](#ch76-ldap-audit-events) | [4.6](#ch76-observe-ldap-events)、[4.7](#ch76-observe-ldap-hunting) |
| LDAP でディレクトリを検索するのは誰か | IdentityQueryEvents、イベント 1644 | 高度な検索、`Get-WinEvent` | [2.2.5](#ch76-ledger-ldap-search)、[3.5](#ch76-event-1644) | [4.7](#ch76-observe-ldap-hunting) |
| DC の DNS に登録や問い合わせをするのは誰か | DNS サーバーの Audit ログの 519・520、分析ログ | `Get-WinEvent` | [2.2.6](#ch76-ledger-dns) | [4.8](#ch76-observe-dns) |
| GPO の設定は Intune へ移せるか | Group Policy analytics の `MDM support` | Intune 管理センター | [2.2.7](#ch76-ledger-gpo) | [4.9](#ch76-observe-gpo) |
| ドメインに参加して使われている端末はどれか | コンピューターアカウントの最終ログオン、`dsregcmd /status` | `Search-ADAccount`、`dsregcmd` | [2.2.8](#ch76-ledger-computers) | [4.10](#ch76-observe-devices) |
| サービスアカウントはどこからどこへ使われているか | Defender for Identity のサービスアカウントの一覧と接続 | Defender ポータル、`Get-ADUser` | [2.2.9](#ch76-ledger-service-accounts) | [4.11](#ch76-observe-service-accounts) |
| AD FS で認証しているアプリは残っているか | AD FS のアプリの利用状況 | Entra 管理センター | [2.2.10](#ch76-ledger-federation) | [4.12](#ch76-observe-adfs) |
| パスワード変更やオンプレミスのプロビジョニングは AD DS に直接つながっているか | ヘルプデスク手順・ID 管理システムの連携設定・DC 変更イベント（5136 など） | 運用手順・ID 管理システム | [2.2.11](#ch76-ledger-provisioning) | — |
| 外そうとする DC を使う相手は残っているか | IdentityLogonEvents の宛先、DC のイベント | 高度な検索、`Get-WinEvent` | [2.6](#ch76-retire-dc) | [4.14](#ch76-observe-dc-retirement) |

<a id="ch76-ledger-row" name="ch76-ledger-row"></a>

#### 2.2.1 依存一覧の1行

依存一覧の1行は[図76-7](#figure-76-cloud-identity-migration-07)に示す8つの欄で構成します。組織の運用に合わせて項目を増減して使えます。

<a id="figure-76-cloud-identity-migration-07" name="figure-76-cloud-identity-migration-07"></a>

![図76-7 依存一覧の1行](../images/76-cloud-identity-migration-07.png)

**図76-7**　依存一覧の1行

[図76-7](#figure-76-cloud-identity-migration-07)のとおり、1行は「送り元」「宛先」「アカウント」「プロトコルと理由」「件数と最後に見た時刻」「所有者」「移行の手段」「確認段階」の8つの欄で構成します。前半の5つの欄はログや記録から機械的に埋められますが、後半の3つの欄は人が判断して決める必要があります。とくに「所有者」は記録だけでは分からないため、送り元のサーバーで動くアプリケーションとその担当者を突き合わせる作業が必要です。

件数と最後に見た時刻は、確認段階の完了判断に使います。件数がゼロになり、最後に見た時刻が観測期間の始まりより古くなれば、その行は「観測期間にわたってゼロ」です。MDI のサービスアカウントの画面の Count のように、記録によって数える期間が違うので（[2.2.9節](#ch76-ledger-service-accounts)）、欄には数えた期間も書きます。

<a id="ch76-ledger-kerberos" name="ch76-ledger-kerberos"></a>

#### 2.2.2 Kerberos と RC4

Kerberos の行は、どのサービスのチケットが発行されたかと、その暗号から作ります。DC の 4769（サービスチケットの発行）には、`Ticket Encryption Type` と `Session Encryption Type`、サービスの `MSDS-SupportedEncryptionTypes` と `Available Keys`、クライアントが提示した `Advertized Etypes` が記録されます。チケットの暗号が 0x17 なら RC4-HMAC、0x11 と 0x12 なら AES です[[32]](#ch76-ref-32)。RC4 の利用集計には [GitHub](https://github.com/microsoft/Kerberos-Crypto) で公開されている `Get-KerbEncryptionUsage.ps1` を、アカウントの鍵の種類の確認には `List-AccountKeys.ps1` を使えます[[32]](#ch76-ref-32)。

KB5073381 の更新を適用した DC は、Kerberos の暗号に関わる要求を System ログの Kdcsvc のイベント（201〜209）として記録します[[33]](#ch76-ref-33)。一覧には、サービスごとにこのイベントの有無と 4769 の `Ticket Encryption Type` を書きます。各イベントの条件は[3.4節](#ch76-rc4-detection)の表にあります。ただし KB は、観測の期間にイベントがなくても、Windows 以外の機器が新しいチケットを受け入れることは保証されないと明記しています[[33]](#ch76-ref-33)。Kerberos の暗号化の種類の選択と2026年の RC4 の既定は[第31章 2.13節](31-kerberos.md#ch31-encryption-basics)、暗号化の種類の番号と KB5073381 の段階は[第31章 3.4節](31-kerberos.md#ch31-encryption-selection)で説明しました。RC4 をなくしても、Kerberos の行は DC を必要とする行として残ります。RC4 の切り替えで変えるのはチケットの暗号であり、Kerberos の利用そのものは変わりません。

さらに詳しく：[3.4 RC4 の利用の見つけ方](#ch76-rc4-detection)

実機で確かめる：[4.4 段階2・4の確認：Kerberos の暗号と RC4 のイベントを確認する](#ch76-observe-rc4)

<a id="ch76-ledger-ntlm" name="ch76-ledger-ntlm"></a>

#### 2.2.3 NTLM

NTLM の行には、送り元、宛先に加えて、NTLM が選ばれた理由を入れます。理由によって、直し方が変わるからです。NTLM の拡張監査のクライアント側のイベント（4020・4021）には、NTLM を呼んだプロセス、宛先の名前と[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）、理由の番号（Reason ID）が入ります[[26]](#ch76-ref-26)。理由の番号と直し方の対応を[図76-8](#figure-76-cloud-identity-migration-08)に示します。

<a id="figure-76-cloud-identity-migration-08" name="figure-76-cloud-identity-migration-08"></a>

![図76-8 NTLM の理由のコードから対処を決める](../images/76-cloud-identity-migration-08.png)

**図76-8**　NTLM の理由のコードから対処を決める

[図76-8](#figure-76-cloud-identity-migration-08)では、Reason ID が 7 なら宛先を DNS の名前にし、6 または 8 なら SPN を直し、5 や 1 ならアプリケーションを改修します。理由の番号の全一覧は[3.2節](#ch76-ntlm-audit-events)にあります。

| Reason ID | 意味 | 直し方 |
| --- | --- | --- |
| 7 | 宛先が IP アドレス | DNS の名前で接続するよう直す。変えられない接続先だけ、クライアントの `TryIPSPN` と IP アドレスの SPN で Kerberos に移す |
| 6、8 | 宛先の名前を解決できない（6）、重複している（8） | SPN の登録を `setspn` で直す[[30]](#ch76-ref-30) |
| 5 | 宛先の名前がないか空 | アプリケーションが宛先の名前を渡すよう改修する（SPN を登録しても直らない） |
| 1 | アプリケーションが NTLM を直接呼んでいる | アプリケーションを改修する |
| 2、9 | ローカルアカウント（2）、DC に届かない（9） | ローカルの[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）を使うプレビュー機能 `Local KDC` と `IAKerb` で、Kerberos に置き換えられる場面がある[[29]](#ch76-ref-29)[[30]](#ch76-ref-30)（[第32章 3.6節](32-ntlm-authentication.md#ch32-reduction-plan)） |

MDI の高度な検索では、IdentityLogonEvents の `Protocol` の列で NTLM の認証を絞り、`DeviceName`（送り元）と `DestinationDeviceName`（宛先）で集計できます[[15]](#ch76-ref-15)。`Protocol` に入る値の綴りは環境で確認する必要があるため、まず `Protocol` ごとの件数を集計して値の種類を確かめてから絞り込みます（[4.5節](#ch76-observe-ntlm)）。NTLM の監査と削減の全体は[第32章 2.7節](32-ntlm-authentication.md#ch32-overview-reduction)で説明しました。

実機で確かめる：[4.5 段階2・4の確認：NTLM の利用を理由とともに確認する](#ch76-observe-ntlm)

<a id="ch76-ledger-ldap-bind" name="ch76-ledger-ldap-bind"></a>

#### 2.2.4 LDAP の bind

LDAP の bind の行は、記録を取る場所で3つに分けます（各イベントの記録条件は[3.3節](#ch76-ldap-audit-events)の表にあります）。

1. **署名のない SASL の bind と平文のシンプル bind**：DC のイベント 2887（24時間の集計）と 2889（送り元ごとの IP アドレスとアカウント）で数えます[[24]](#ch76-ref-24)。
2. **平文のシンプル bind（MDI の記録）**：IdentityLogonEvents の `LogonType` が「LDAP Cleartext」の行[[15]](#ch76-ref-15)と、MDI の評価「Entities exposing credentials in clear text」（直近30日）[[14]](#ch76-ref-14)で把握します。
3. **LDAPS の bind**：MDI には現れないため（[2.1.3節](#ch76-visibility-windows)）、TLS 上の SASL の bind は DC のイベント 3040（CBT のポリシーが Never のときの集計）と 3075（ポリシーが1以上で診断レベル2のとき、CBT を送らなかった送り元）で数えます[[25]](#ch76-ref-25)。LDAPS 上の単純 bind は CBT の対象外でどちらのイベントにも現れないため、DC の 636 番ポートへの接続元の記録とアプリケーションの管理表で補います。

平文の bind をしたプロセスまで知りたいときは、IdentityLogonEvents と Defender for Endpoint の DeviceNetworkEvents（389番ポートへの接続）を時刻で結合します[[22]](#ch76-ref-22)。この方法は、送り元の端末に Defender for Endpoint が入っている場合に使えます。LDAP の署名とチャネルバインディングの仕組みは[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)と[2.4節](18-ldap-security.md#ch18-channel-binding)で説明しました。

さらに詳しく：[3.3 LDAP 署名とチャネルバインディングの監査](#ch76-ldap-audit-events)

実機で確かめる：[4.6 段階2・4・5の確認：LDAP 署名とチャネルバインディングの記録を確認する](#ch76-observe-ldap-events)、[4.7 段階2の確認：LDAP の平文の bind と検索を高度な検索で確認する](#ch76-observe-ldap-hunting)

<a id="ch76-ledger-ldap-search" name="ch76-ledger-ldap-search"></a>

#### 2.2.5 LDAP の検索とディレクトリのデータ

アプリケーションがディレクトリのデータに頼っていると、認証をクラウドへ移しても、LDAP の検索のために DC が残ります。IdentityQueryEvents には、検索の種類（`QueryType`。QueryGroup、QueryUser、EnumerateUsers など）、検索の対象（`QueryTarget`）、プロトコル、送り元が記録されます[[16]](#ch76-ref-16)。LDAP の検索を調べるツールには、イベント 1644 を解析する Event1644Reader、MDI、GitHub で公開されている PSLDAPQueryLogging などがあります[[5]](#ch76-ref-5)。イベント 1644 の設定と戻し方は[3.5節](#ch76-event-1644)と[第69章 3.2節](69-performance-resource-consumption.md#ch69-ldap-event-1644)にあります。

ディレクトリのデータへの依存には、検索のほかに、スキーマの拡張と、オブジェクトへの書き込みがあります[[5]](#ch76-ref-5)。これらは移す先の選択を狭めます。たとえば Microsoft Entra Domain Services はスキーマの拡張を許しません（[2.2.13節](#ch76-routing-legacy-apps)）。一覧では、検索だけの行と、スキーマや書き込みに頼る行を分けます。

さらに詳しく：[3.5 イベント 1644 による検索の記録](#ch76-event-1644)

実機で確かめる：[4.7 段階2の確認：LDAP の平文の bind と検索を高度な検索で確認する](#ch76-observe-ldap-hunting)

<a id="ch76-ledger-dns" name="ch76-ledger-dns"></a>

#### 2.2.6 DNS とクライアントが使う DC

DC が DNS サーバーを兼ねている環境では、端末やサーバーが DC に名前を登録し、問い合わせます。DNS サーバーの Audit ログは既定で有効で、動的更新でレコードを作るとイベント 519、消すと 520 が、送り元の IP アドレスとともに記録されます[[35]](#ch76-ref-35)。問い合わせは Audit ログには残らず、分析ログ（既定で無効）のイベント 257（応答の成功）などで記録されます。分析ログを有効にしたときの性能低下は、毎秒10万件の問い合わせで約5%、毎秒5万件以下ではほとんど目立ちません[[35]](#ch76-ref-35)。AD 統合ゾーンのデータは DC の上にあるので、DNS の行は DC を外すときに移す先が必要です（[2.6節](#ch76-retire-dc)）。DNS と AD の関係は[第5章 2.2節](05-dns-ad.md#ch05-ad-zone-storage)で説明しました。

どのクライアントがどの DC を使っているかを一覧にする単一のレポートはありません。そのため、`IdentityLogonEvents` の `DestinationDeviceName`（認証を処理した DC）、各 DC の Security ログ、DNS の Audit ログ、および DHCP や静的設定で配布している DNS サーバーの値を組み合わせて DC ごとの利用者を数えます。この集計は、2.6節で DC を外す判断に使います。

実機で確かめる：[4.8 段階2・6の確認：DNS の動的更新の送り元を確認する](#ch76-observe-dns)

<a id="ch76-ledger-gpo" name="ch76-ledger-gpo"></a>

#### 2.2.7 GPO

GPO の行は、利用者とグループ、アプリケーション、端末の3つの流れのうち、端末の流れに入ります。Intune の Group Policy analytics は、[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）で XML として保存した GPO のレポート（4MB を超えない Unicode のもの）を取り込み、設定ごとに Intune に同じ設定があるか（`MDM support`）を示します。移行の準備の状態は「Ready for migration」「Not supported」「Deprecated」に分かれます[[65]](#ch76-ref-65)。英語以外の言語の設定を含む GPO では、`MDM support` の割合が正確にならないという既知の問題があります[[65]](#ch76-ref-65)。既存の GPO をそのまま移すより、要件に合った設定を Intune で新しく作り直す方針が勧められています[[64]](#ch76-ref-64)。そのため、一覧の GPO の行は「設定をそのまま移す」行ではなく、「その設定が何を守っているか」を書いて、Intune で作り直す行にします。GPO と Intune を併用する時期の競合は[第56章 2.4節](56-group-policy-preferences.md#ch56-gpo-mdm-conflicts)で扱いました。

実機で確かめる：[4.9 段階2・4の確認：GPO の設定を Intune へ移せるかを確認する](#ch76-observe-gpo)

<a id="ch76-ledger-computers" name="ch76-ledger-computers"></a>

#### 2.2.8 コンピューターアカウントとその認証

ドメインに参加した端末とサーバーは、それぞれが AD DS のコンピューターアカウントを持ち、DC との間でパスワードを更新し、GPO を受け取ります。一覧には、実際に使われているコンピューターアカウントだけを行にします。使われていないアカウントは、`lastLogonTimestamp` から作る最終ログオンの日時で見つけられますが、この属性はログオンのたびには更新されないので、日時はおおよその値です（[第3章 3.4.4節](03-data-store.md#ch03-quotas-and-operational-attributes-893016c)）。

Hybrid join の端末も AD DS のコンピューターオブジェクトを持ち、デバイスのパスワードの変更などのために、定期的に DC に届く必要があります[[61]](#ch76-ref-61)。端末が Hybrid join か Entra join かは、`dsregcmd /status` の `DomainJoined` と `AzureAdJoined` で分かります（[第73章 4.3節](73-hybrid-identity-entra-connect.md#ch73-observe-dsregcmd-join-and-tgt-state)）。`DomainJoined` が YES の端末は、コンピューターアカウントと GPO の依存を持つ行として一覧に残ります。

実機で確かめる：[4.10 段階2・3・4の確認：コンピューターアカウントと端末・サーバーの参加状態を確認する](#ch76-observe-devices)

<a id="ch76-ledger-service-accounts" name="ch76-ledger-service-accounts"></a>

#### 2.2.9 サービスアカウントと SPN

サービスアカウントは、所有者が分からなくなりやすく、止めたときの影響が読みにくい行です。MDI のサービスアカウントの画面は、gMSA、スタンドアロン管理サービスアカウント（[sMSA](../GLOSSARY.md#term-smsa)）、ユーザーアカウントの3種類を一覧にします。ユーザーアカウントは、SPN を持ち、パスワードが無期限のものをサービスアカウントと見なします[[11]](#ch76-ref-11)。1つのアカウントの「Connections」には、送り元、宛先、認証のプロトコル（Kerberos と NTLM）、サービスの種類（LDAP、CIFS、HTTP など）、直近180日の件数（Count）、最後に見た時刻（Last seen）が並びます[[11]](#ch76-ref-11)。この表は、依存一覧の欄とほぼ同じ形をしています。

MDI がない環境でも、SPN を持つユーザーアカウントと期限のないパスワードから候補を挙げられます。ただし、それは候補の一覧で、実際に使われているかは 4769 などで確かめます。Microsoft は、NTLM、LDAP、Kerberos が必要なアカウントやサービスアカウントを、クラウドの特権のロールやグループに所属させないよう求めています[[7]](#ch76-ref-7)。gMSA と委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）の仕組みは[第35章](35-managed-service-accounts.md#ch35-managed-account-types)で説明しました。

実機で確かめる：[4.11 段階2・5の確認：サービスアカウントと接続先を確認する](#ch76-observe-service-accounts)

<a id="ch76-ledger-federation" name="ch76-ledger-federation"></a>

#### 2.2.10 AD FS と AD CS の連携

AD FS は、AD DS の資格情報で利用者を認証し、アプリケーションへトークンを発行します。AD FS を外すには、AD FS で認証しているアプリケーションを先に Entra ID へ移します。Entra 管理センターの `Usage & Insights` → `AD FS application migration`（利用状況と分析情報 → AD FS アプリケーションの移行）では、直近30日にサインインがあった証明書利用者信頼を一覧にできます。この表示には Connect Health for AD FS エージェントと Entra ID P1 または P2 ライセンスが必要です。各アプリは「Ready to migrate」「Needs review」「Additional steps required」のどれかに判定され、移行のウィザードが扱えるのは SAML のアプリだけです[[50]](#ch76-ref-50)。サインインがなかったアプリは一覧に出ないので、30日より長い周期で使うアプリは別に洗い出します。

AD CS は、証明書を AD DS のアカウントに結び付けて発行し、証明書による認証も AD DS のアカウントへの対応付けで成り立ちます（[第57章 2.2節](57-certificate-services.md#ch57-certificate-templates)、[第58章 2.1節](58-certificate-account-mapping.md#ch58-trust-and-mapping)）。一覧では、証明書のテンプレートごとに、発行先と、その証明書を受け付けるシステムを行にします。MDI の証明書の評価のうち、[証明書テンプレート](../GLOSSARY.md#term-certificate-template)の評価は AD CS のある環境ならどの組織でも使えます。証明機関（[CA](../GLOSSARY.md#term-ca)）の評価は、AD CS のサーバーにセンサーを入れた場合だけ使えます[[12]](#ch76-ref-12)。

実機で確かめる：[4.12 段階2・4の確認：AD FS のアプリの利用状況を確認する](#ch76-observe-adfs)

<a id="ch76-ledger-provisioning" name="ch76-ledger-provisioning"></a>

#### 2.2.11 パスワードの変更・リセットと利用者のプロビジョニング

パスワードの変更・リセット手段（ヘルプデスクの操作や AD DS へ直接つなぐ自社ツール）も、AD DS に頼る行になります。同様に、人事システムやオンプレミスの ID 管理基盤（Microsoft Identity Manager など）から AD DS や各アプリへ利用者とグループを作る処理も一覧へ加えます[[5]](#ch76-ref-5)。一覧には、送り元のツール、宛先（読み書きする AD DS のオブジェクト）、移行の手段（[2.4.5節](#ch76-routing-identities)）を書きます。

一覧の行がそろったら、アプリケーションを「変更せずに移せるもの」「更新の道があるもの」「置き換えか大きな改修が要るもの」の3つに分け、認証方式とプロトコルに応じて移行手段を一覧へ書き込みます[[5]](#ch76-ref-5)。

<a id="ch76-routing" name="ch76-routing"></a>
<a id="ch76-routing-apps" name="ch76-routing-apps"></a>

#### 2.2.12 アプリケーションの認証方式による振り分け

アプリケーションは、認証の方式で3つに分かれます[[5]](#ch76-ref-5)。

- **最新の認証のアプリケーション**：OpenID Connect、OAuth 2.0、SAML、WS-Federation を使うもの、または AD FS などのフェデレーションのサービスで認証しているもの
- **Web アクセス管理（WAM）の製品を使うアプリケーション**：ヘッダーや Cookie で利用者を伝える製品（Symantec SiteMinder など）の背後にあるもの
- **従来のアプリケーション**：Kerberos、LDAP、RADIUS、リモートデスクトップ、NTLM を使うもの

最新の認証のアプリケーションは、認証の相手を AD FS などから Entra ID へ替えることで、AD DS への認証の依存がなくなります。WAM の製品の背後にあるアプリケーションは、製品ごとの対応を調べます。従来のアプリケーションは、[2.2.13節](#ch76-routing-legacy-apps)の方法で AD DS の互換の環境へ移すか、アプリケーションを替えます。認証方式ごとの振り分けを[図76-9](#figure-76-cloud-identity-migration-09)に示します。

<a id="figure-76-cloud-identity-migration-09" name="figure-76-cloud-identity-migration-09"></a>

![図76-9 アプリの認証方式による振り分け](../images/76-cloud-identity-migration-09.png)

**図76-9**　アプリの認証方式による振り分け

[図76-9](#figure-76-cloud-identity-migration-09)の振り分けでは、アプリケーションの移行先を認証方式ごとに決めます。最新の認証方式に対応しているアプリケーションはそのまま Entra ID に登録します。対応していない場合、Kerberos、LDAP、NTLM、RADIUS、リモートデスクトップなどの従来方式を使うアプリケーションなら互換環境へ移すか到達経路を保護する方法を選び（2.2.13節）、それ以外の WAM 製品配下のアプリケーションは製品ごとの対応や置き換えを検討します。いずれの分類であっても、アプリケーション自体を更新して最新の認証へ移せれば AD DS への依存を最も大きく減らせます。

AD FS で認証しているアプリケーションを移すときは、利用者のサインインの方式もフェデレーションからクラウドの認証へ替えます。Microsoft は[パスワードハッシュ同期](../GLOSSARY.md#term-phs)（[第73章 2.4節](73-hybrid-identity-entra-connect.md#ch73-cloud-sign-in)）を勧め、ドメインを切り替える前に、段階的ロールアウト（staged rollout）で一部の利用者だけをクラウドの認証にして試すよう勧めています[[48]](#ch76-ref-48)。段階的ロールアウトは試験のための仕組みで、恒久的な構成にするものではありません。機能ごとに10個までのグループを指定でき、入れ子のグループと動的なグループは使えません[[49]](#ch76-ref-49)。ドメインの切り替えは `Update-MgDomain -DomainId <ドメイン名> -AuthenticationType "Managed"` で行い、完了まで最大60分かかることがあります。戻すときは `New-MgDomainFederationConfiguration` でフェデレーションのドメインに戻します[[48]](#ch76-ref-48)。

さらに詳しく：[2.4.2 フェデレーション（AD FS）とアプリの移行](#ch76-gates-federation)

実機で確かめる：[4.12 段階2・4の確認：AD FS のアプリの利用状況を確認する](#ch76-observe-adfs)

<a id="ch76-routing-legacy-apps" name="ch76-routing-legacy-apps"></a>

#### 2.2.13 LDAP と Kerberos に頼るアプリケーションの移行先

LDAP や Kerberos をやめられないアプリケーションには、次の3つの移行先があります[[5]](#ch76-ref-5)。

1. **方法1：Microsoft Entra Domain Services**：もっとも推奨される方法です。管理されたドメインを作り、アプリケーションのサーバーをそのドメインに参加させた仮想マシンへ移し、Application Proxy などで公開します。アプリケーションを廃止するときに Domain Services も外します。
2. **方法2：AD DS を IaaS へ広げる**：AD DS への依存が強い場合の方法です。VPN か ExpressRoute で Azure の仮想ネットワークをつなぎ、既存の AD DS の DC を仮想ネットワークに置きます。最終的にはオンプレミスの AD DS を外し、仮想ネットワークの AD DS だけで動かします。
3. **方法3：IaaS に独立した AD DS を作る**：既存の AD DS から切り離した新しい AD DS を Azure に作ります。これは他の方法で対応できない場合の最後の手段として検討します。

3つの方法の比較を[図76-10](#figure-76-cloud-identity-migration-10)に示します。

<a id="figure-76-cloud-identity-migration-10" name="figure-76-cloud-identity-migration-10"></a>

![図76-10 LDAP と Kerberos のアプリを置く3つの方法](../images/76-cloud-identity-migration-10.png)

**図76-10**　LDAP と Kerberos のアプリを置く3つの方法

[図76-10](#figure-76-cloud-identity-migration-10)で比較すると、方法1〜3は「既存の AD DS から切り離せるか」「スキーマを拡張できるか」「管理者の権限をすべて持てるか」「アプリの再構成が要る場合があるか」の4点で性質が分かれます。方法2だけは既存の AD DS から切り離せず、AD DS への依存がそのまま残ります。方法1はスキーマ拡張やフルの管理者権限がない代わりに、DC の運用負荷を持たずに済みます。実際の選定では、これらの技術条件に加えて費用やネットワーク構成もあわせて検討します。

Microsoft Entra Domain Services は管理されたドメインのため、オンプレミス AD DS の任意のスキーマ拡張やディレクトリ全体への自由な LDAP 書き込みを前提とするアプリケーションはそのままでは動作しない場合があります[[5]](#ch76-ref-5)[[58]](#ch76-ref-58)[[59]](#ch76-ref-59)。カスタム属性の同期や LDAP 書き込みを使う場合は、採用前に試験用の管理されたドメインで対象属性と書き込み操作が受け付けられるかを実機で確かめます。

Domain Services には、ほかにも制約があります。管理されたドメインは、Entra ID から一方向に同期される独立したドメインで、オンプレミスのドメインの延長ではありません。Domain Admins や Enterprise Admins の権限はなく、フォレストの信頼は Enterprise 以上の SKU で作れます[[58]](#ch76-ref-58)[[59]](#ch76-ref-59)。AD FS でフェデレーションしている利用者は、Entra ID にパスワードのハッシュがないので、Domain Services で資格情報を確かめられません[[59]](#ch76-ref-59)。Microsoft は Domain Services を、オンプレミスの AD DS の一般的な代わりではなく、移行の途中で使う機能として位置付けています[[58]](#ch76-ref-58)。

アプリケーションを動かす場所を変えずに、利用者からアプリへの経路だけをクラウドで守る方法もあります。

- **Application Proxy の Kerberos の制約付き委任**：利用者が Entra ID で事前認証した後、コネクタが利用者に代わって AD DS に Kerberos のチケットを求め、アプリケーションへ渡します。コネクタのサーバーとアプリケーションのサーバーはドメインに参加している必要があります[[54]](#ch76-ref-54)。2026年6月30日以降に新しく作った Application Proxy のアプリでは、User.Read の委任のアクセス許可に管理者の同意が自動では付かないので、作成後に明示して与えます[[55]](#ch76-ref-55)。
- **DC のための Microsoft Entra Private Access**：DC に Private Access Sensor を入れ、Kerberos で認証するオンプレミスのアプリに、条件付きアクセスと多要素認証（MFA）を求めます。Private Access Sensor は既定で監査（Audit）のモードで動作し、強制（enforce）のモードへ切り替えます。DC では受信の TCP 1337番ポートを開けます[[56]](#ch76-ref-56)。2026年1月に一般提供になりました[[46]](#ch76-ref-46)。Private Access には、DC を公開して、Entra join の端末からオンプレミスのリソースへ Kerberos でシングルサインオンさせる構成もあります[[57]](#ch76-ref-57)。

この2つは、AD DS への依存を減らす方法ではありません。チケットを発行するのは変わらず DC です。一覧では、行の「移行の手段」に書いても、行は消さずに残します。

さらに詳しく：[3.6 移行の手段の要点](#ch76-migration-tools)

**終わる条件**

- [ ] 6種類すべての依存（Kerberos／RC4・NTLM・LDAP bind／検索・DNS・GPO・端末・サービスアカウント・AD FS／AD CS・プロビジョニング）が一覧の行として記録されている。
- [ ] 一覧のすべての行に所有者（担当者）と移行の手段が割り当てられており、変更不要・更新可能・置き換え要の区分が確定している。
- [ ] LDAPS の bind（イベント 3040・3075 と、636 番ポートへの接続元の記録）や30日超の周期で使う AD FS アプリなど、単一のレポートに現れない依存も補完済みである。

SPN を持つユーザーアカウントと管理されたサービスアカウントの候補を抽出する確認コマンドの例は次のとおりです（各依存の確認手順は[4.4節](#ch76-observe-rc4)〜[4.12節](#ch76-observe-adfs)、サービスアカウントは[4.11節](#ch76-observe-service-accounts)）。

```powershell
Get-ADUser -Filter 'ServicePrincipalName -like "*"' -Properties ServicePrincipalName,PasswordNeverExpires,LastLogonDate -Server dc01 | Where-Object SamAccountName -ne 'krbtgt' | Select-Object Name,PasswordNeverExpires,LastLogonDate | Format-Table -AutoSize
```

<a id="ch76-no-new-dependencies" name="ch76-no-new-dependencies"></a>

### 2.3 段階3 新しい依存を増やさない

**目的**

既存の依存を減らしている間に、新規のドメイン参加や新規の NTLM・レガシー LDAP 接続が増えないよう、変更審査と調達・展開の方針を定めます。

**始める条件**

- 段階2で既存依存の一覧ができ、例外を登録する運用窓口が定まっていること。
- 新規 Windows 端末を Entra join（Intune 管理）で展開するための Windows Autopilot と構成ポリシーが準備できていること。

**作業**

一覧の行を減らしている間に、新しい行が増えては依存が減りきりません。この時期には、AD DS へ新しい依存を加えない（加えるとしても最小限にとどめる）ための手続きと運用方針を整えます[[4]](#ch76-ref-4)。具体的な対策は次のとおりです[[2]](#ch76-ref-2)[[4]](#ch76-ref-4)。

- 変更の承認の手続きに、その変更が AD DS への新しい依存を加えるかを評価する段階を入れ、可能なら Entra ID の代わりを検討します。
- 調達と開発の方針で、最新のプロトコル（OIDC／OAuth 2.0 と SAML）と Entra ID での認証を求めます。新しいアプリは Entra ID のアプリのプロビジョニングに対応させ、LDAP の検索に頼らないようにします。例外は、明示の審査と承認を求めます。
- ドメインへの新しいアプリケーションサーバーの展開を方針で制限します。
- 新しい Windows の端末には Entra join を義務付けます。
- NTLM、Kerberos、LDAP を使う新しいアプリとサービスは、例外としてだけ認めます。

変更の審査の流れを[図76-11](#figure-76-cloud-identity-migration-17)に示します。

<a id="figure-76-cloud-identity-migration-17" name="figure-76-cloud-identity-migration-17"></a>

![図76-11 新しい依存を増やさない変更の審査](../images/76-cloud-identity-migration-17.png)

**図76-11**　新しい依存を増やさない変更の審査

[図76-11](#figure-76-cloud-identity-migration-17)の審査フローでは、変更の申請を受けたらまず AD DS への依存を新たに加えるものかを確認します。加えなければそのまま承認し、加える場合は Entra ID に代替手段があるかを確かめます。代替があれば Entra ID を使う設計へ改め、代替がない場合だけ例外審査に回します。例外を認めたときは期限と所有者を付けた行を依存の一覧へ追加することで、その依存もほかの行と同じ確認段階で後から減らせる対象に組み込みます。

さらに詳しく：[2.2.1 依存一覧の1行](#ch76-ledger-row)

**終わる条件**

- [ ] 変更申請の手続きに「AD DS への新規依存の有無」と「Entra ID 代替の確認」の審査項目が組み込まれ、例外には期限と所有者を付けて一覧へ追加する運用が稼働している。
- [ ] 新規の Windows 端末展開が Entra join（Intune 管理）を既定とし、新規アプリの調達・開発方針で OIDC／SAML 認証と Entra プロビジョニングが求められている。
- [ ] 直近の観測期間において、一覧に未承認の新規コンピューターアカウントや新規 SPN が増えていない。

直近30日間にドメインへ新規作成されたコンピューターアカウントを確認するコマンドの例は次のとおりです（参加状態の確認手順は[4.10節](#ch76-observe-devices)）。

```powershell
Get-ADComputer -Filter "WhenCreated -ge '$((Get-Date).AddDays(-30).ToString('yyyy-MM-dd'))'" -Properties WhenCreated,OperatingSystem -Server dc01 | Select-Object Name,OperatingSystem,WhenCreated | Format-Table -AutoSize
```

<a id="ch76-routing-devices" name="ch76-routing-devices"></a>

### 2.4 段階4 依存を種類ごとに解消する

**目的**

クラウド側の管理者保護を先に固めたうえで、フェデレーション（AD FS）、端末と GPO、古いプロトコルと弱い暗号、利用者とグループ（SOA 変換とプロビジョニング）、ファイル・印刷・仮想デスクトップの依存を種類ごとにクラウドへ移行して解消します。

**始める条件**

- 段階3の新規依存抑止の方針が運用されていること。
- 依存一覧の各行について移行手段・所有者・戻し方が決まっていること。

**作業**

<a id="ch76-gates-foundation" name="ch76-gates-foundation"></a>

#### 2.4.1 クラウド側の保護（同期アカウントからの特権排除）

AD DS を減らすほど、Entra ID が組織の制御の中心になります。段階1で記録の収集（MDI の評価「Unmonitored domain controllers」が空であることと監査設定の充足、[2.1節](#ch76-visibility)）を整えたうえで、最初にクラウド側の保護を固めます。オンプレミスからの攻撃で Microsoft 365 を失わないための4つの原則が示されています[[7]](#ch76-ref-7)。

1. Microsoft 365 の管理者のアカウントを完全に分けます。クラウドだけのアカウントにし、フィッシングに強い資格情報と条件付きアクセスで守り、クラウドで管理する特権アクセス用の端末からだけ使います。
2. 端末を Microsoft 365 の側から管理します。
3. オンプレミスのアカウントに Microsoft 365 の高い権限を持たせません。
4. Entra ID のクラウドの認証を使い、オンプレミスの資格情報への依存をなくします。

この確認段階のゼロの指標は、同期したアカウントのうち、クラウドの特権のロールやグループに入っているものがゼロであることです。同期したオブジェクトには、Microsoft 365 の一般利用者を超える権限を持たせないのが原則です[[7]](#ch76-ref-7)。管理の境界は、資産を、奪われたときに制御できる範囲で [Tier 0](../GLOSSARY.md#term-tier-model)・Tier 1・Tier 2 に分ける考え方です（[第64章 1.3節](64-tier-model.md#ch64-administrative-boundaries)）。

実機で確かめる：[4.2 段階1の確認：センサーと監査の設定を確認する](#ch76-observe-sensors)、[4.3 段階1の確認：監視していないサーバーと平文の資格情報の評価を確認する](#ch76-observe-assessments)

<a id="ch76-gates-federation" name="ch76-gates-federation"></a>

#### 2.4.2 フェデレーション（AD FS）とアプリの移行

確認段階のうち「AD FS の利用ゼロ」では、AD FS を使う認証をゼロにします。変えることは、アプリの認証の相手を Entra ID へ移すことと、ドメインのサインインの方式をフェデレーションからクラウドの認証へ替えることです（[2.2.12節](#ch76-routing-apps)）。ゼロの指標は2つあります。AD FS のアプリの利用状況の一覧に残るアプリがないこと[[50]](#ch76-ref-50)と、Microsoft 365 の証明書利用者信頼への新しい認証の要求がないことです。後者は Connect Health で確認でき、要求がなくなれば Microsoft 365 の証明書利用者信頼を削除できます[[48]](#ch76-ref-48)。AD FS がほかのサービスも認証しているなら、そのサービスの移転を確かめてから AD FS を外します[[5]](#ch76-ref-5)。この確認段階の戻し方は、切り替えたドメインをフェデレーションに戻すことです（[2.2.12節](#ch76-routing-apps)）。

この時期には、Azure Multi-Factor Authentication Server（MFA Server）の扱いも確認します。MFA Server は2024年9月30日に提供を終了し、同日以降は MFA の要求を処理しなくなっています[[52]](#ch76-ref-52)[[72]](#ch76-ref-72)。AD FS に MFA Server を組み合わせていた構成は、すでに Entra ID の MFA へ移っている必要があります。

実機で確かめる：[4.12 段階2・4の確認：AD FS のアプリの利用状況を確認する](#ch76-observe-adfs)

<a id="ch76-gates-devices" name="ch76-gates-devices"></a>

#### 2.4.3 端末・GPO とサーバー管理の移行

Windows の端末の流れは、ドメイン参加から Entra join へ移行します。Microsoft は、AD DS に参加せず Entra join だけで使い、Autopilot で展開して Intune などの MDM に自動で登録する端末を cloud-native endpoint と呼び、この形を採ることを勧めています[[63]](#ch76-ref-63)。新しい Windows の端末には Entra join を義務付けて、「ドメイン参加をやめる」ことが推奨されています[[3]](#ch76-ref-3)[[4]](#ch76-ref-4)。Hybrid join は cloud-native へ向かう途中の段階であり、最終的な目標ではありません。既存の端末をその場で Entra join へ変換する公式ツールはないため、ハードウェア更新などの機会に初期化して展開し直します[[64]](#ch76-ref-64)。端末の移行の道筋を[図76-12](#figure-76-cloud-identity-migration-11)に示します。

<a id="figure-76-cloud-identity-migration-11" name="figure-76-cloud-identity-migration-11"></a>

![図76-12 端末をドメイン参加から Microsoft Entra 参加へ移す道筋](../images/76-cloud-identity-migration-11.png)

**図76-12**　端末をドメイン参加から Microsoft Entra 参加へ移す道筋

[図76-12](#figure-76-cloud-identity-migration-11)から分かるとおり、「ドメイン参加」と「Hybrid join」の段階では、いずれも AD DS のコンピューターアカウントと GPO への依存が残ります。Hybrid join から Entra join へは、その場での変換ではなく初期化と再展開で移行します。移行後は、展開を Autopilot、設定管理を Intune、ローカル管理者のパスワード管理を [Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（Windows LAPS）で行います。

Entra join の端末も、AD DS のリソースにはシングルサインオンでアクセスできます。そのためには、同期で `sAMAccountName` などの属性が Entra ID にあり、端末から DC に届く必要があります。AD のコンピューターアカウントの認証に頼るアプリケーションとリソースは動きません[[60]](#ch76-ref-60)。Entra join の端末の展開には Windows Autopilot device preparation を使えます。この方式は Entra join だけを対象にし、Hybrid join には対応しません[[67]](#ch76-ref-67)。新しい端末を Autopilot で Hybrid join にする構成は推奨されていません[[64]](#ch76-ref-64)。Entra ID に保存する Windows LAPS は、Entra join と Hybrid join の端末が対象です[[66]](#ch76-ref-66)。

Hybrid join を計画する資料では、サポートする OS として Windows Server 2016、2019、2022 が挙がり、Windows Server 2025 は挙がっていません[[61]](#ch76-ref-61)。Entra ID の Windows LAPS の資料の一覧も、Windows Server 2019 と 2022 までです[[66]](#ch76-ref-66)。挙がっていないことが非対応を意味するのかは、資料から判断できません。Windows Server 2025 のサーバーをこれらの方式で管理するときは、最新の資料と試験で確かめます。

Entra Kerberos を使う Hybrid join はプレビューで、Entra Connect Sync や AD FS を使わずに Hybrid join を完了します。使うドメインのそれぞれに、ビルド 26100.6905 以降の Windows Server 2025 の DC が少なくとも1台要り、クライアントはビルド 26100.6584 以降の Windows 11 です。[サービス接続ポイント](../GLOSSARY.md#term-scp)（SCP）は引き続き必要です[[62]](#ch76-ref-62)。この方式は、Hybrid join を速く完了させる仕組みであり、AD DS への依存は残ります。

サーバーの管理の依存は、グループポリシーや Configuration Manager で行っていた管理を、Azure の管理の機能へ移して減らします。具体的には、セキュリティ設定を Microsoft Defender for Cloud へ、更新管理を Azure Update Manager へ、構成管理を Azure Machine Configuration へ、監視を Azure Monitor へ移します。オンプレミスに残るサーバーは Azure Arc で接続して同じ基盤から統合管理します[[5]](#ch76-ref-5)。

確認段階のうち「端末と GPO」は、端末の流れです。変えることは、新しい端末を Entra join で展開することと、GPO の設定を Intune で作り直すことです。ゼロの指標は、観測期間に DC へログオンしたクライアントのコンピューターアカウントがゼロであること、クライアントに適用される GPO がなくなることです。Hybrid join の端末は途中の状態なので、この段階ではまだ数に入ります。端末は初期化して展開し直すので、戻し方は「その端末を Hybrid join のまま残す」ことになります。GPO と Intune を併用する期間の競合は[第56章 2.4節](56-group-policy-preferences.md#ch56-gpo-mdm-conflicts)のとおりです。

実機で確かめる：[4.9 段階2・4の確認：GPO の設定を Intune へ移せるかを確認する](#ch76-observe-gpo)、[4.10 段階2・3・4の確認：コンピューターアカウントと端末・サーバーの参加状態を確認する](#ch76-observe-devices)

<a id="ch76-gates-protocols" name="ch76-gates-protocols"></a>

#### 2.4.4 プロトコル強化による古い認証・暗号の解消

プロトコル強化の段階では、AD DS 内に残る古いプロトコルと弱い設定の6項目を、監査・是正・強制・観測の順に解消します。たとえば LDAP 署名の切り替えでは、DC の署名を必須にする前に、記録の設定とクライアントの設定を先に変えます（[図76-13](#figure-76-cloud-identity-migration-14)）。

<a id="figure-76-cloud-identity-migration-14" name="figure-76-cloud-identity-migration-14"></a>

![図76-13 LDAP 署名の移行の確認段階の進め方](../images/76-cloud-identity-migration-14.png)

**図76-13**　LDAP 署名の移行の確認段階の進め方

[図76-13](#figure-76-cloud-identity-migration-14)のとおり、LDAP 署名の切り替えでは DC の署名要求を変えないまま準備を進め、最後に強制へ切り替えます。まず①で診断レベルを 2 に上げてイベント 2889 で署名なしの送り元を集め、②でクライアントとアプリケーションを署名する設定へ直すことで、イベント 2887 の件数をゼロにします。③で DC の署名を必須へ切り替えた後は、拒否した bind を数えるイベント 2888 を監視します[[24]](#ch76-ref-24)。もし 2888 が増えた場合は、DC の署名要求を元に戻して切り戻します。

6項目全体の進め方とゼロの指標を[図76-14](#figure-76-cloud-identity-migration-15)に示します。

<a id="figure-76-cloud-identity-migration-15" name="figure-76-cloud-identity-migration-15"></a>

![図76-14 プロトコルの移行の確認段階とゼロを確かめる記録](../images/76-cloud-identity-migration-15.png)

**図76-14**　プロトコルの移行の確認段階とゼロを確かめる記録

[図76-14](#figure-76-cloud-identity-migration-15)のとおり、プロトコル強化の6項目は、NTLMv1、LDAP 署名、チャネルバインディング、RC4、NTLM 署名、NTLM のブロックの順に進め、それぞれ対応するゼロの指標で完了を確かめます。既定変更が進んでいる項目から着手し、影響範囲の広い項目を後ろに回す進め方です。NTLMv1 と RC4 は既定の変更がすでに進んでいて確認が中心になり、NTLM 署名には2027年5月の予定期限があり、NTLM のブロックは影響範囲が最も広いため最後に置いています。

各項目の内容は次のとおりです（各既定変更の日付は[3.8節](#ch76-values)にあります）。

| 項目 | 変えること | ゼロの指標 | 戻し方 |
| --- | --- | --- | --- |
| NTLMv1 | NTLMv1 由来の資格情報による SSO の拒否（`BlockNtlmv1SSO`。既定の変更時期は3.8節）[[27]](#ch76-ref-27) | NTLM/Operational の 4024（監査で許可）と 4025（拒否）がゼロ | 対象を限って一時的に `BlockNtlmv1SSO` を 0 にする |
| LDAP 署名 | DC で署名を必須にする[[24]](#ch76-ref-24) | 2887 と 2889 がゼロ | 署名の要求を戻す |
| チャネルバインディング | CBT のポリシーを Always（2）にする[[25]](#ch76-ref-25) | 3039・3074・3075 がゼロ | ポリシーを When supported（1）に戻す |
| RC4 | 明示した RC4 の例外を外す[[32]](#ch76-ref-32)[[33]](#ch76-ref-33) | 4769 の 0x17 と Kdcsvc 201〜209 がゼロ | アカウントの `msDS-SupportedEncryptionTypes` で例外を明示する |
| NTLM 署名 | サーバーで署名を必須にする（`ServerRequireNtlmSign` を 1。第2段階の予定は3.8節）[[28]](#ch76-ref-28) | 4022・4023 のうち、署名（SIGN）を使わない接続（匿名の接続を除く）がゼロ | `ServerRequireNtlmSign` を 0 に戻す |
| NTLM のブロック | Server Message Block（SMB）クライアントなどで NTLM を止める[[31]](#ch76-ref-31) | 4020〜4023 と 8004 の残りがゼロ | ブロックを外すか、例外の一覧に加える |

Credential Guard が有効な端末では、Credential Guard 自体が NTLMv1 由来の資格情報の利用を防ぎます。そのため、`BlockNtlmv1SSO` の設定と既定変更（イベント 4024・4025 および `0` への一時切り戻し）は、Credential Guard が無効な端末にだけ適用されます[[27]](#ch76-ref-27)。

RC4 の項目では、Kdcsvc のイベントがなくても Windows 以外の機器の問題がないとは言えないので、[keytab](../GLOSSARY.md#term-keytab) を使う機器は個別に試験します[[33]](#ch76-ref-33)。

NTLM 署名は第2段階（3.8節）でサーバーが既定で署名を必須にする予定で、KB は監査で署名しない接続がなくなったらそれより前に `ServerRequireNtlmSign` を 1 にするよう勧めています[[28]](#ch76-ref-28)。

SMB の NTLM のブロックは、Windows Server 2025 と Windows 11 24H2 以降の SMB クライアントの機能で、例外は「Block NTLM Server Exception List」に登録します[[31]](#ch76-ref-31)。

署名とチャネルバインディングを強める順序は[第18章 2.8節](18-ldap-security.md#ch18-policy-rollout)、RC4 は[第31章 2.13.5節](31-kerberos.md#ch31-encryption-selection-b3fea57)、NTLM は[第32章 3.2節](32-ntlm-authentication.md#ch32-session-security)と[3.6節](32-ntlm-authentication.md#ch32-reduction-plan)でそれぞれ説明しました。

プロトコル強化の6項目をすべて完了しても、Kerberos と NTLMv2 と署名付きの LDAP は残ります。これらは AD DS を安全な状態で使い続けるための強化であり、AD DS そのものへの依存をなくす確認段階は次の[2.5.2節](#ch76-gates-retirement)です。

さらに詳しく：[3.2 NTLM の拡張監査のイベントと理由のコード](#ch76-ntlm-audit-events)、[3.3 LDAP 署名とチャネルバインディングの監査](#ch76-ldap-audit-events)、[3.4 RC4 の利用の見つけ方](#ch76-rc4-detection)

実機で確かめる：[4.4 段階2・4の確認：Kerberos の暗号と RC4 のイベントを確認する](#ch76-observe-rc4)、[4.5 段階2・4の確認：NTLM の利用を理由とともに確認する](#ch76-observe-ntlm)、[4.6 段階2・4・5の確認：LDAP 署名とチャネルバインディングの記録を確認する](#ch76-observe-ldap-events)

<a id="ch76-routing-identities" name="ch76-routing-identities"></a>

#### 2.4.5 利用者とグループの SOA 変換とプロビジョニング

利用者とグループの流れでは、正本（SOA）を AD DS から Entra ID へ移します。SOA を変換したオブジェクトは、AD DS からの同期の対象から外れ、クラウドで編集できるようになります[[39]](#ch76-ref-39)[[41]](#ch76-ref-41)。グループの SOA の変換は2025年10月に、利用者の SOA の変換は2026年1月に一般提供になりました[[46]](#ch76-ref-46)[[47]](#ch76-ref-47)。

グループは、AD DS に残す必要があるかで扱いが分かれます。クラウドのリソースだけに使うグループは、SOA を変換してクラウドだけのグループにし、AD DS のグループを削除します。AD DS のアプリケーションが使い続けるグループは、範囲をユニバーサルにしてから SOA を変換し、Cloud Sync で AD DS へプロビジョニングして書き戻します[[5]](#ch76-ref-5)。新しいグループは、最初からクラウドに作ります[[4]](#ch76-ref-4)。この流れを[図76-15](#figure-76-cloud-identity-migration-12)に示します。

<a id="figure-76-cloud-identity-migration-12" name="figure-76-cloud-identity-migration-12"></a>

![図76-15 グループの SOA の変換と AD へのプロビジョニング](../images/76-cloud-identity-migration-12.png)

**図76-15**　グループの SOA の変換と AD へのプロビジョニング

[図76-15](#figure-76-cloud-identity-migration-12)の手順では、AD DS のグループ、同期処理、Entra ID のグループの状態が①から④の順で切り替わります。まず①で AD DS のグループの範囲をユニバーサルに変更し、②で Entra ID のグループの `onPremisesSyncBehavior` の `isCloudManaged` を true にしてクラウド側で編集できるようにします。すると③で Entra Connect Sync がそのグループの同期を止めるため、AD DS からの変更は Entra ID へ流れなくなります。最後に④で、グループメンバーシップの書き戻しを有効にした Cloud Sync がクラウド側のメンバー所属を AD DS のユニバーサルセキュリティグループ（メール無効）へ書き戻し、以降の AD DS アプリケーションはその所属を読み取ります[[43]](#ch76-ref-43)。変換に要る権限と戻し方は[3.6節](#ch76-migration-tools)にあります。

Cloud Sync で Entra ID から AD DS へプロビジョニングする構成は、グループだけの構成が一般提供で、利用者だけの構成と、利用者とグループの構成はプレビューです[[43]](#ch76-ref-43)。一方、Connect Sync から Cloud Sync への移行の判断の資料の比較表は、クラウドから AD DS への利用者のプロビジョニングを「現在サポートされていない」としています[[45]](#ch76-ref-45)。どちらも現行の資料なので、利用者を AD DS へプロビジョニングする構成は、プレビューの機能として扱います。

利用者は、AD DS に頼るアプリケーションがなければ、最初から Entra ID に作れます。AD DS のアカウントを持つが AD DS を使わない利用者は、SOA を変換して AD DS のアカウントを整理できます[[4]](#ch76-ref-4)。利用者の SOA の変換には条件があります。オンプレミスの Exchange を使っていないこと、LDAP の bind やパスワードによる Kerberos などパスワードで認証するアプリケーションに結び付いていないこと、AD FS でフェデレーションしていないことです[[41]](#ch76-ref-41)。人事システムから利用者を作る仕組み（Workday などから Entra ID や AD DS へのプロビジョニング）と、入社・異動・退職の作業を自動にするライフサイクルワークフローを使うと、利用者の作成と削除の正本も AD DS から外せます[[5]](#ch76-ref-5)[[68]](#ch76-ref-68)[[69]](#ch76-ref-69)。

パスワードのセルフサービスは、Microsoft Entra のセルフサービスパスワードリセット（SSPR）へ移せます。利用者は、管理者やヘルプデスクの手を借りずに、パスワードを変更・リセットできます[[5]](#ch76-ref-5)。DC に Microsoft Entra Password Protection を監査モードで入れて新しい基準の影響を調べ、パスワードの変更を一巡させたあと、強制へ切り替える進め方が示されています[[5]](#ch76-ref-5)。オンプレミスの ID 管理の仕組みがアプリケーションへ利用者を作っているときは、ギャラリーにあるアプリケーション、SCIM 2.0 に対応するアプリケーション、Extensible Connectivity（ECMA）のコネクタがあるオンプレミスのアプリケーションを、Microsoft Entra のプロビジョニングに置き換えられます[[5]](#ch76-ref-5)。人事システムからの作成は、クラウド専用のアカウントとハイブリッドのアカウントのどちらも、Microsoft Entra のクラウド HR プロビジョニングで置き換えられます[[5]](#ch76-ref-5)。

さらに詳しく：[3.6 移行の手段の要点](#ch76-migration-tools)

<a id="ch76-routing-workloads" name="ch76-routing-workloads"></a>

#### 2.4.6 ファイル、印刷、仮想デスクトップの移行

AD DS のアカウントで ACL を付けたファイルサーバー、印刷サーバー、仮想デスクトップも、依存一覧の行です。主な置き換え先は、次のとおりです。

| 対象 | 置き換え先 | 根拠 |
| --- | --- | --- |
| ファイルサーバー | SharePoint と OneDrive。Azure Files（Entra ID の認証で、DC に届かなくてもインターネット越しに使える） | [[4]](#ch76-ref-4) |
| 印刷サーバー | Universal Print。対応しないプリンターは Universal Print のコネクタ | [[4]](#ch76-ref-4) |
| 仮想デスクトップ | AD DS を必要としない Windows 365 または Azure Virtual Desktop | [[5]](#ch76-ref-5) |
| SQL Server | Azure SQL Managed Instance | [[2]](#ch76-ref-2) |

置き換えた後も、古いサーバーが残っていれば依存も残ります。一覧の行を消すのは、古いサーバーへのアクセスが観測期間にわたってゼロになってからです。

さらに詳しく：[2.5.2 アプリ、サービスアカウント、利用者とグループの確認段階](#ch76-gates-retirement)

**終わる条件**

- [ ] 同期されたオンプレミスアカウントにクラウドの特権ロール・グループが1件も付与されていない。
- [ ] AD FS 経由のアプリと Microsoft 365 証明書利用者信頼への新規認証が0件になり、対象端末の Entra join／Intune 移行と GPO 再構成が完了している。
- [ ] プロトコル強化6項目（NTLMv1・LDAP 署名・CBT・RC4・NTLM 署名・NTLM ブロック）および対象ユーザー・グループの SOA 変換とファイル・印刷・仮想デスクトップの移行が完了している。

端末の参加状態と PRT を確認するコマンドの例は次のとおりです（詳細は[4.9節](#ch76-observe-gpo)、[4.10節](#ch76-observe-devices)、[4.12節](#ch76-observe-adfs)）。

```powershell
dsregcmd /status | Select-String -Pattern 'Device State|AzureAdJoined|DomainJoined|AzureAdPrt|OnPremTgt|CloudTgt'
```

<a id="ch76-gates" name="ch76-gates"></a>

### 2.5 段階5 確認段階でゼロを判定する

**目的**

すべての確認段階（変更内容・ゼロの指標・戻し方）について観測期間にわたるゼロ件を裏付け、サービスアカウントの無効化と観測（スクリームテスト）を経て、DC の退役へ移れる状態かを最終判定します。

**始める条件**

- 段階4の移行作業が完了し、組織で定めた観測期間分のログが欠損なく蓄積されていること。
- 誤削除時に復元できるよう、AD のごみ箱が有効であることを確認済みであること。

**作業**

行ごとに手段が決まっても、すべての行を同時に動かすと失敗したときに原因を絞れません。そこで、変更を1件ずつ確認段階に分け、1つ完了させてから次の項目に移ります。

<a id="ch76-gates-model" name="ch76-gates-model"></a>

#### 2.5.1 確認段階の順序とゼロ判定の基準

依存を減らす変更は、変更内容・ゼロの指標・戻し方の3要素を持つ確認段階の単位で進めます。

- **変えること**：その段階で強制に移す設定、または外す仕組み
- **ゼロの指標**：その段階の依存が残っていないことを示す記録と、その値がゼロであること
- **戻し方**：強制の後に失敗が見つかったときに、影響を限って元へ戻す方法

確認段階の順序は、次の3つの原則で決めます。

- 記録の収集をすべての前に置くこと
- クラウド側の保護を AD DS の縮小より前に置くこと
- 影響の範囲が広く戻しにくい変更を後ろに置くこと

全体の順序を[図76-16](#figure-76-cloud-identity-migration-13)に示します。

<a id="figure-76-cloud-identity-migration-13" name="figure-76-cloud-identity-migration-13"></a>

![図76-16 依存を収束させる移行の確認段階の順序](../images/76-cloud-identity-migration-13.png)

**図76-16**　依存を収束させる移行の確認段階の順序

[図76-16](#figure-76-cloud-identity-migration-13)のとおり、前半は「記録の収集」「クラウド側の保護」「AD FS の利用ゼロ」「端末と GPO」の4つの確認段階を順に完了します。続いて後半で「プロトコル」（古いプロトコルと弱い設定の解消）、「LDAP と Kerberos のアプリ」、「サービスアカウント」、「利用者とグループ」の4つを順に解消します。すべての段階を完了した後に初めて、[2.6節](#ch76-retire-dc)の DC を外す判断に移ります。プロトコル強化の6項目の内訳は[図76-14](#figure-76-cloud-identity-migration-15)に示します。なお、3つの流れは独立に進められるため（[1.3節](#ch76-journey-streams)）、端末と GPO の段階と利用者とグループの段階は実際には並行して進めることもあります。

さらに詳しく：[3.8 設定値・既定値・上限の一覧](#ch76-values)

実機で確かめる：[4.6 段階2・4・5の確認：LDAP 署名とチャネルバインディングの記録を確認する](#ch76-observe-ldap-events)、[4.13 段階5の確認：設定を切り替えた後に失敗したときの調べ方](#ch76-diagnosis)

<a id="ch76-gates-retirement" name="ch76-gates-retirement"></a>

#### 2.5.2 アプリ、サービスアカウント、利用者とグループの確認段階

残りの3つの確認段階で、AD DS そのものへの依存をなくします。LDAP と Kerberos のアプリの段階では、[2.2.13節](#ch76-routing-legacy-apps)の方法で移すか置き換え、移した先が既存の AD DS に頼らないことを確かめます。方法2を選んだアプリは、AD DS を Azure へ移しただけなので、この段階のゼロには数えません。

サービスアカウントの段階では、使われなくなったアカウントを、すぐには削除しません。無効にして観測し、問題がなければ削除する順に進めます。その順序を[図76-17](#figure-76-cloud-identity-migration-16)に示します。MDI には、古いサービスアカウントを外すよう勧める評価（Remove Stale Service Accounts）もあります[[14]](#ch76-ref-14)。

<a id="figure-76-cloud-identity-migration-16" name="figure-76-cloud-identity-migration-16"></a>

![図76-17 サービス アカウントを外す順序](../images/76-cloud-identity-migration-16.png)

**図76-17**　サービス アカウントを外す順序

[図76-17](#figure-76-cloud-identity-migration-16)のように、対象アカウントは①でまず無効化し、観測期間のあいだ無効のまま置き、失敗のイベントが出ないかを確認してから②で削除します。無効化の前は Last seen が更新され続け、無効化後に認証失敗のイベントが出た場合はアカウントを有効へ戻し、依存一覧の所有者を探し直します。削除した後に復元するには AD のごみ箱が有効である必要があります（[第27章 2.2節](27-recovery-recycle-bin.md#ch27-recycle-bin-enablement)）。観測期間の長さは、自組織のバッチ処理や業務の周期に合わせて決めます。

利用者とグループの段階では、SOA の変換を進め、AD DS から同期されるオブジェクトをゼロにします。グループの SOA の変換は、Graph の `isCloudManaged` を false に戻せば元に戻り、次の同期で AD DS が管理を取り戻します[[40]](#ch76-ref-40)。削除した AD DS のグループを同じ[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）でプロビジョニングし直すには、AD のごみ箱から先に復元する必要があります[[70]](#ch76-ref-70)。

さらに詳しく：[3.6 移行の手段の要点](#ch76-migration-tools)

実機で確かめる：[4.11 段階2・5の確認：サービスアカウントと接続先を確認する](#ch76-observe-service-accounts)、[4.13 段階5の確認：設定を切り替えた後に失敗したときの調べ方](#ch76-diagnosis)

**終わる条件**

- [ ] 8つの確認段階すべてについて、観測期間にわたってゼロの指標（未監視 DC 0、同期特権 0、AD FS 利用 0、クライアントのドメイン参加 0、プロトコル監査 0、従来アプリ依存 0、サービスアカウント利用 0、同期対象オブジェクト 0）を満たしている。
- [ ] 使われなくなったサービスアカウントを無効化した状態で観測期間を置き、認証失敗イベントが出ないことを確認したうえで削除を完了した。
- [ ] 設定の切り替え後に失敗が発生した場合の切り戻し手順と調査手順を確認済みである。

DC 上で LDAP 署名・チャネルバインディング関連の残存イベント（2887・2888・3040・3075）が0件であることを確かめるコマンドの例は次のとおりです（詳細は[4.6節](#ch76-observe-ldap-events)、[4.11節](#ch76-observe-service-accounts)、[4.13節](#ch76-diagnosis)）。

```powershell
Get-WinEvent -ComputerName dc01 -FilterHashtable @{LogName='Directory Service'; Id=2887,2888,3040,3075} -MaxEvents 20 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,LevelDisplayName -AutoSize
```

<a id="ch76-retire-dc" name="ch76-retire-dc"></a>

### 2.6 段階6 DC とドメインを外す

**目的**

外す DC に残る認証・検索・DNS の利用がゼロであることを確かめ、[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）・[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）・DNS・Entra Connect の参照を整理したうえで、段階的な降格から最後の DC の降格までを安全に完了します。

**始める条件**

- 段階5の全確認段階を完了し、依存一覧の残存行がゼロ（または段階的に外す DC 宛ての通信がゼロ）であること。
- 通常の DC 降格には Domain Admins 権限、最後の DC の降格には Enterprise Admins 権限があること[[36]](#ch76-ref-36)。

**作業**

Microsoft が示す移行の5つの段階には、ドメインやフォレスト全体を外す一貫した手順や一律の数値基準は含まれていません[[1]](#ch76-ref-1)[[2]](#ch76-ref-2)。そのため、観測結果と役割移行に関する個別の条件を組み合わせて降格の可否を判断します。

<a id="ch76-retire-dc-one" name="ch76-retire-dc-one"></a>

#### 2.6.1 1台の DC を外す前の確認と段階的降格

1台の DC を外す前には、その DC を使う相手が残っていないことと、その DC が持つ役割を移したことを確かめます。判断の順序を[図76-18](#figure-76-cloud-identity-migration-18)に示します。

<a id="figure-76-cloud-identity-migration-18" name="figure-76-cloud-identity-migration-18"></a>

![図76-18 DC を外す前の判断](../images/76-cloud-identity-migration-18.png)

**図76-18**　DC を外す前の判断

[図76-18](#figure-76-cloud-identity-migration-18)が表すように、DC を降格させる前には3つの条件を順に確かめます。1つ目は観測期間にわたってその DC 宛ての認証・LDAP 検索・DNS 問い合わせがゼロであること、2つ目は操作マスターとグローバルカタログの役割を別の DC へ移したこと、3つ目は DHCP や静的設定でその DC を DNS サーバーとして配っていないことです。すべて満たしたときに初めて降格を実行し、いずれか1つでも残っていれば依存一覧に戻って残りの相手を移行します。

1つ目の確認には、IdentityLogonEvents と IdentityQueryEvents の `DestinationDeviceName` でその DC を絞った集計と、DC 自身のイベントを組み合わせます。LDAPS の bind は MDI に記録されないので（[2.1.3節](#ch76-visibility-windows)）、DC のイベント（3040・3075）と、636 番ポートへの接続元の記録で別に確かめます。保持期間より前の利用は、高度な検索の結果には現れません。

DNS サーバーを兼ねる DC を外すときは、その DC の IP アドレスを DNS サーバーとして参照しているすべてのコンピューターの設定を、別の DNS サーバーへ直す必要があります[[37]](#ch76-ref-37)。降格の前提だけを検査するには、`Test-ADDSDomainControllerUninstallation` を使います。この cmdlet は、`Uninstall-ADDSDomainController` と同じ前提を検査し、降格はしません[[38]](#ch76-ref-38)。通常の降格では AD DS のメタデータが自動で整理されます。強制降格（`-ForceRemoval`）は他の DC へ通信できない場合を除き使わず、やむを得ず実行した場合は残存 DC 側で直ちにメタデータクリーンアップを行ってください[[36]](#ch76-ref-36)。降格の処理と操作マスターを移す動作は[第24章 2.9節](24-installation-promotion.md#ch24-dc-demotion)で説明しました。

さらに詳しく：[3.1 高度な検索のテーブルと列](#ch76-hunting-tables)

実機で確かめる：[4.14 段階6の確認：外す DC に残る利用と降格の前提を確認する](#ch76-observe-dc-retirement)

<a id="ch76-retire-dc-last" name="ch76-retire-dc-last"></a>

#### 2.6.2 最後の DC とドメインを外す

ドメインの最後の DC の降格は、ドメインそのものを取り除く操作です。そのドメインがフォレストの最後のドメインなら、フォレストも取り除かれます。このため実行には Enterprise Admins の権限が必要です[[36]](#ch76-ref-36)。`Uninstall-ADDSDomainController` を実行するときは、少なくとも `-LastDomainControllerInDomain` と `-RemoveApplicationPartitions` を指定してください。AD DS の既定で作られるアプリケーションパーティションには、ドメイン DNS ゾーンとフォレスト DNS ゾーンのパーティションがあります[[36]](#ch76-ref-36)。DC がアプリケーションパーティションの最後の[レプリカ](../GLOSSARY.md#term-replica)を持っていれば、そのパーティションは降格とともになくなります[[37]](#ch76-ref-37)。DNS サーバーを兼ねる DC を外すと、AD 統合ゾーンに保存されていた DNS のデータは失われ、その DNS サーバーは AD 統合だったゾーンの名前を解決できなくなります[[37]](#ch76-ref-37)。最後の DC の降格とともに失われる領域を[図76-19](#figure-76-cloud-identity-migration-19)に示します。

<a id="figure-76-cloud-identity-migration-19" name="figure-76-cloud-identity-migration-19"></a>

![図76-19 最後の DC を降格すると消えるもの](../images/76-cloud-identity-migration-19.png)

**図76-19**　最後の DC を降格すると消えるもの

[図76-19](#figure-76-cloud-identity-migration-19)のとおり、最後の DC を降格するとドメイン全体が取り除かれ、4つの領域が戻せない形で失われます。失われるのは、ドメインの[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）にあるユーザー・グループ・コンピューターのアカウントと、ドメインの DNS アプリケーションパーティションに保存された AD 統合ゾーンです（フォレスト DNS パーティションは他ドメインの DC が保持していれば残ります）。加えて、[SYSVOL](../GLOSSARY.md#term-sysvol) の GPO ファイルと、第73章のハイブリッド機能が作成したオブジェクト（`AzureADKerberos`、`krbtgt_AzureAD`、`AZUREADSSOACC`）も消えます。Entra ID 側には、このドメインを参照する設定が残ります。その扱いは、次の判断の条件に含めます。

ドメインを外す判断は、本章の各節で扱った次の条件を組み合わせて決めます。

- 利用者とグループ、アプリケーション、端末の3つの流れが、すべて最後の段階にある（[1.3節](#ch76-journey-streams)）
- 依存一覧のすべての行が、観測期間にわたってゼロである（[2.2節](#ch76-ledger)）
- AD DS から同期されるオブジェクトが残っていない。ただし、SOA を変換した利用者がオンプレミスのリソースに頼る場合は、その利用者の AD DS のアカウントが必要になる[[41]](#ch76-ref-41)
- AD 統合ゾーンの名前解決を、別の DNS へ移した（[2.6.1節](#ch76-retire-dc-one)）
- Entra ID の側の、このドメインを参照する設定（Microsoft Entra Kerberos のサーバーのオブジェクト、Seamless SSO など）の扱いを決めた（[第73章 2.5節](73-hybrid-identity-entra-connect.md#ch73-seamless-sso-prt)、[2.6節](73-hybrid-identity-entra-connect.md#ch73-cloud-kerberos-trust)）

最後の条件のうち、Entra ID 側の設定を削除する具体的な手順は機能ごとに異なるため、利用している各機能の手順に沿って確認します。

実機で確かめる：[4.14 段階6の確認：外す DC に残る利用と降格の前提を確認する](#ch76-observe-dc-retirement)

**終わる条件**

- [ ] 対象 DC 宛ての `IdentityLogonEvents`・`IdentityQueryEvents`・LDAPS（3040・3075・636 番ポートへの接続元）・DNS（519・520・分析ログ）が観測期間にわたって0件である。
- [ ] `Test-ADDSDomainControllerUninstallation` が `Status : Success` を返し、FSMO・GC・DNS 配布設定の移行と保留中再起動の解消が完了している。
- [ ] 最後の DC を降格する前に、AD 統合 DNS ゾーンの別基盤への移行、同期対象オブジェクトのゼロ確認、Entra Connect およびハイブリッドオブジェクト参照の整理が完了している。

DC 降格の前提検査を実行するコマンドの例は次のとおりです（降格自体は行いません。詳細は[4.14節](#ch76-observe-dc-retirement)）。

```powershell
Test-ADDSDomainControllerUninstallation -LocalAdministratorPassword (Read-Host -AsSecureString 'Local Administrator password')
```

<a id="ch76-details" name="ch76-details"></a>

## 3. 詳細と備え

<a id="ch76-hunting-tables" name="ch76-hunting-tables"></a>

### 3.1 高度な検索のテーブルと列

前提：[2.1 段階1 記録を集める仕組みを整える](#ch76-visibility)、[2.2 段階2 依存の一覧を作る](#ch76-ledger)

MDI の記録は、Defender ポータルの高度な検索で、Kusto Query Language（KQL）を使って問い合わせます。依存の調査に使う主なテーブルと列を次の表に並べます[[15]](#ch76-ref-15)[[16]](#ch76-ref-16)[[17]](#ch76-ref-17)[[18]](#ch76-ref-18)[[19]](#ch76-ref-19)。

| テーブル | 記録する内容 | 調査に使う主な列 |
| --- | --- | --- |
| IdentityLogonEvents | オンプレミスの AD DS などでの認証 | `ActionType`、`LogonType`、`Protocol`、`AccountName`、送り元の完全修飾ドメイン名（FQDN）が入る `DeviceName`、`DestinationDeviceName`（要求を処理したサーバー）、`TargetDeviceName`、`IPAddress`、`DestinationPort` |
| IdentityQueryEvents | ユーザー、グループ、端末などへの問い合わせ | `QueryType`、`QueryTarget`、`Query`、`Protocol`、`DeviceName`、`DestinationDeviceName` |
| IdentityDirectoryEvents | ディレクトリの変更などの出来事 | `ActionType`、`TargetAccountUpn`、`TargetDeviceName`、`Protocol` |
| IdentityInfo | アカウントの属性 | `Type`（User、ServiceAccount）、`OnPremSid`、`AssignedRoles`、`SourceProvider` |
| IdentityAccountInfo | ID の提供元ごとのアカウントと、そのつながり | `SourceProvider`、`Sid`、`AccountStatus`、`AssignedRoles` |

`LogonType` の値には、資格情報の検証や対話型のログオン（種類2）、リソースへのアクセス（種類3）、平文のパスワードによる LDAP の認証「LDAP Cleartext」（種類8）、リモートデスクトップ（種類10）などがあります[[15]](#ch76-ref-15)。一方、`Protocol` の列に入る具体的な値の綴りは一覧化されていないため[[15]](#ch76-ref-15)[[22]](#ch76-ref-22)、テナントごとに `summarize count() by Protocol` で実際の値を確認してから絞り込み条件に使います。各テーブルと依存調査の問いの対応を[図76-20](#figure-76-cloud-identity-migration-20)に示します。

<a id="figure-76-cloud-identity-migration-20" name="figure-76-cloud-identity-migration-20"></a>

![図76-20 高度な検索のテーブルと依存一覧の問い](../images/76-cloud-identity-migration-20.png)

**図76-20**　高度な検索のテーブルと依存一覧の問い

[図76-20](#figure-76-cloud-identity-migration-20)のとおり、依存の一覧を作るための問いは高度な検索の3つの主要テーブルへ割り当てます。NTLM、平文の bind、DC ごとの認証は `IdentityLogonEvents` で、LDAP の検索は `IdentityQueryEvents` で、サービスアカウントと特権ロールの把握は `IdentityInfo` で調べます。一方、LDAPS の bind はいずれのテーブルにも記録されないため、DC 側のイベントと 636 番ポートへの接続元の記録で補います。`IdentityDirectoryEvents` と `IdentityAccountInfo` は補助情報として併用します。

Microsoft が公開している検索例のうち、平文の LDAP 認証を送ったプロセスを特定するクエリでは、`IdentityLogonEvents` を `Protocol == "LDAP"` で絞ります。その結果を Defender for Endpoint の `DeviceNetworkEvents`（389番ポートへの接続）と、端末名および前後2分の時刻幅で結合します[[22]](#ch76-ref-22)。認証の記録は端末までしか分かりませんが、ネットワークの記録を結合すると、プロセスとコマンドラインまでたどれます。IdentityAccountInfo は、90日の保持の対象外で、30日のままです[[21]](#ch76-ref-21)。

<a id="ch76-ntlm-audit-events" name="ch76-ntlm-audit-events"></a>

### 3.2 NTLM の拡張監査のイベントと理由のコード

前提：[2.2.3 NTLM](#ch76-ledger-ntlm)

どのログのどの ID かは、[第71章 3.1節](71-ad-operational-event-logs.md#ch71-event-dictionary)の辞書にあります。NTLM の拡張監査は、`Microsoft-Windows-NTLM/Operational` のログに、クライアント、サーバー、DC のそれぞれで記録されます。KB5064479 のイベントの一覧を次の表に並べます[[26]](#ch76-ref-26)。

| イベント | レベル | 記録する役割 | 内容 |
| --- | --- | --- | --- |
| 4020 | 情報 | クライアント | 外向きの NTLM（NTLMv2 など、通常の保護） |
| 4021 | 警告 | クライアント | 外向きの NTLM で、保護が下がったもの（NTLMv1 など） |
| 4022 | 情報 | サーバー | 内向きの NTLM（通常の保護） |
| 4023 | 警告 | サーバー | 内向きの NTLM で、保護が下がったもの |
| 4030 | 情報 | DC | 別のドメインから転送された要求で、クライアントのアカウントが DC のドメインにあるもの |
| 4031 | 警告 | DC | 4030 で、保護が下がったもの |
| 4032 | 情報 | DC | 同じドメインの中で転送された要求 |
| 4033 | 警告 | DC | 4032 で、保護が下がったもの |

警告のレベルになるのは、NTLMv1 を使ったとき、認証の拡張保護（Extended Protection for Authentication、EPA）がサポートされないか安全でないとされたとき、Message Integrity Code（MIC）を使わなかったときです[[26]](#ch76-ref-26)。DC の 4030〜4033 は、プロバイダーが Security-Netlogon です。クライアントとサーバーのイベントは「NTLM Enhanced Logging」（[管理用テンプレート](../GLOSSARY.md#term-admx-adml)の `System` → `NTLM`）、DC のイベントは「Log Enhanced Domain-wide NTLM Logs」（`System` → `Netlogon`）のポリシーで制御します[[26]](#ch76-ref-26)。NTLM の拡張監査のイベントは、クライアント、サーバー、DC のそれぞれに残ります（[図76-21](#figure-76-cloud-identity-migration-21)）。

<a id="figure-76-cloud-identity-migration-21" name="figure-76-cloud-identity-migration-21"></a>

![図76-21 NTLM の拡張監査のイベントが残る場所](../images/76-cloud-identity-migration-21.png)

**図76-21**　NTLM の拡張監査のイベントが残る場所

[図76-21](#figure-76-cloud-identity-migration-21)のように、NTLM 認証の要求がクライアント、サーバー、DC の順に伝わるにつれて、それぞれ別のイベントが記録されます。クライアントには 4020・4021 と理由の番号が、サーバーには 4022・4023 と送り元の情報が残ります。DC には転送された検証要求の記録として、同一ドメイン内なら 4032・4033、信頼関係を経由する別ドメインからの転送なら 4030・4031 が残ります。理由の番号が入るのはクライアントのイベントだけなので、「なぜ NTLM が選ばれたか」を突き止めるにはクライアント側の記録が欠かせません。

理由の番号（Reason ID）は、クライアントのイベントにだけ記録されます。KB5064479 の一覧を次の表に並べます[[26]](#ch76-ref-26)。

| Reason ID | 意味 |
| --- | --- |
| 0 | 不明な理由 |
| 1 | 呼び出したアプリケーションが NTLM を直接呼んだ |
| 2 | ローカルアカウントを認証している |
| 3 | 予約 |
| 4 | クラウドのアカウントを認証している |
| 5 | 宛先の名前がないか空である |
| 6 | 宛先の名前を Kerberos などで解決できなかった |
| 7 | 宛先の名前が IP アドレスである |
| 8 | 宛先の名前が AD で重複している |
| 9 | DC に届かない |
| 10 | ループバックのインターフェイスで呼ばれた |
| 11 | ヌルセッションで呼ばれた |

クライアントのイベントには、このほか、交渉したフラグ、NTLM のバージョン、セッション鍵の状態（Present／Missing）、チャネルバインディングの対応、MIC の状態も入ります[[26]](#ch76-ref-26)。[第32章 3.2節](32-ntlm-authentication.md#ch32-session-security)では、Windows 11 と Windows Server 2025 の実機でクライアント側が 4020／4021、サーバー側が 4022／4023 として記録されたことを示しました。依存を一覧にするときは、4020〜4023 をまとめて集め、イベントのコンピューターで役割を判断します。

同じ `Microsoft-Windows-NTLM/Operational` ログには、NTLMv1 由来の資格情報による SSO を制限する KB5066470 のイベントも記録されます（Windows 11 24H2 以降と Windows Server 2025 で Credential Guard が無効な端末が対象）[[27]](#ch76-ref-27)。`BlockNtlmv1SSO = 0`（監査モード）では許可時の警告として `4024` が、`BlockNtlmv1SSO = 1` または2026年10月13日の更新以降の未設定既定（強制モード）では拒否時の記録として `4025` が出力されます[[27]](#ch76-ref-27)。

<a id="ch76-ldap-audit-events" name="ch76-ldap-audit-events"></a>

### 3.3 LDAP 署名とチャネルバインディングの監査

前提：[2.2.4 LDAP の bind](#ch76-ledger-ldap-bind)

LDAP の署名とチャネルバインディングのイベントは、DC の Directory Service ログに記録されます。記録の条件を次の表に並べます[[24]](#ch76-ref-24)[[25]](#ch76-ref-25)。

| イベント | 内容 | 記録の条件 |
| --- | --- | --- |
| 2886 | DC が署名のない SASL の bind と平文のシンプル bind を拒否していない警告 | Directory Service の開始時 |
| 2887 | 受け付けた署名のない bind と平文の bind の24時間の集計 | 既定 |
| 2888 | 署名の必須のために拒否した bind の24時間の集計 | 既定 |
| 2889 | 署名のない bind や平文の bind をした送り元ごとの IP アドレスとアカウント | 診断レベル2（`16 LDAP Interface Events`） |
| 3039 | CBT の検証に失敗した LDAPS の bind（送り元ごと） | CBT のポリシーが1以上、診断レベル2 |
| 3040 | 保護されない LDAPS の bind の24時間の集計 | ポリシーが Never（0）、診断レベル0 |
| 3041 | CBT を強制するよう促す通知 | ポリシーが Never、24時間ごとか開始時 |
| 3074 | 強制したら CBT の検証に失敗する bind（送り元ごと） | ポリシーが1以上、診断レベル2、更新 |
| 3075 | CBT の情報を送らなかった送り元 | ポリシーが1以上、診断レベル2、更新 |

3074 と 3075 は、Windows Server 2022 では2023年8月の更新、Windows Server 2019 では2023年10月の更新から記録できますが、この 2 つの更新では手動の有効化が別に要ります。手動の有効化なしに記録されるのは、Windows Server 2022 では2023年11月14日以降、Windows Server 2019 では2024年1月9日以降の更新です（[第18章 3.1節](18-ldap-security.md#ch18-server-defaults)）[[25]](#ch76-ref-25)。CBT のポリシー `LdapEnforceChannelBinding` は、0（Never）、1（When supported）、2（Always）の3つの値を取り、CBT は TLS の上の SASL の bind にだけ適用されます[[25]](#ch76-ref-25)。

既定の状態は、OS と展開の仕方で変わります[[24]](#ch76-ref-24)[[25]](#ch76-ref-25)。

| DC の状態 | LDAP 署名 | CBT |
| --- | --- | --- |
| 新しく展開した Windows Server 2025 | 既定で必須（署名の要件の強制のポリシーが既定で有効） | When supported で、監査が記録される |
| Windows Server 2025 へアップグレードした DC | 既存のポリシーを保つ。署名のポリシーがなければ必須 | — |
| Windows Server 2022 以前 | 既定では必須にしない | Never |

アップグレードした DC で CBT のポリシーが未設定の場合の既定は[[25]](#ch76-ref-25)に明記されていないため、`LdapEnforceChannelBinding` の設定値とイベント（3040・3074・3075）で実効動作を確かめてください。また、新しい Windows Server 2025 の DC を加えたフォレストでは DC によって署名の既定が異なる時期があるため、2887 は DC ごとに集計してください。既定の違いの詳細は[第18章 3.1節](18-ldap-security.md#ch18-server-defaults)にあります。

<a id="ch76-rc4-detection" name="ch76-rc4-detection"></a>

### 3.4 RC4 の利用の見つけ方

前提：[2.2.2 Kerberos と RC4](#ch76-ledger-kerberos)

DC の 4768（TGT）と 4769（サービスチケット）には、暗号を調べるための欄があります。Windows Server 2019 以降の KDC で記録され、Windows Server 2016 では2025年1月の累積更新で加わりました[[32]](#ch76-ref-32)。

- アカウントとサービスの情報：`MSDS-SupportedEncryptionTypes`、`Available Keys`
- DC の情報：`MSDS-SupportedEncryptionTypes`、`Account Keys`
- ネットワークの情報：`Advertized Etypes`（クライアントが提示した暗号）
- 追加の情報：`Ticket Encryption Type`、`Session Encryption Type`

`MSDS-SupportedEncryptionTypes` と `Available Keys` は、KDC がアカウントを検索した欄にだけ出力される処理済みの値です。4768 では要求者とサービス、4769 では `Service Information`（対象サービス）に値が入ります（4769 の要求者欄と DC 欄は `0x0 (N/A)` になります）[[32]](#ch76-ref-32)。また、`krbtgt` など下位互換の内部条件が働く一部のプリンシパルでは、AD 属性値と表示が一致しません。この場合、Windows Server 2022 以前の DC では常に DES と RC4 を含めて表示され、Windows Server 2025 の DC では AES-SHA1 以上だけが表示されます（[第67章 3.6節](67-security-audit-logs.md#ch67-ws2025-diff)）[[32]](#ch76-ref-32)。アカウントに AES の鍵がない場合は、パスワードをリセットすると鍵が作られます[[32]](#ch76-ref-32)。

KB5073381 の Kdcsvc のイベントは、要求ごとに記録されます（205 だけは KDC の開始のたび）[[33]](#ch76-ref-33)。

| イベント | レベル | 条件 |
| --- | --- | --- |
| 201 | 警告 | クライアントが RC4 しか提示せず、サービスに暗号の属性がない（監査の段階） |
| 202 | 警告 | サービスに AES の鍵がなく、暗号の属性もない（監査の段階） |
| 203 | エラー | 201 と同じ条件（強制の段階） |
| 204 | エラー | 202 と同じ条件（強制の段階） |
| 205 | 警告 | `DefaultDomainSupportedEncTypes` が AES-SHA1 以外を明示している |
| 206 | 警告 | サービスか DC が AES だけなのに、クライアントが RC4 しか提示しない |
| 207 | 警告 | サービスか DC が AES だけなのに、サービスに AES の鍵がない |
| 208 | エラー | 206 の条件で、KDC が要求を拒否した |
| 209 | エラー | 207 の条件で、KDC が要求を拒否した |

既定の変更の段階（2026年1月13日の監査、4月14日の既定の強制、7月の一時的なレジストリの値の撤去）は、[第31章 2.13.3節](31-kerberos.md#ch31-encryption-selection-90262f2)で説明しました。Windows 以外の機器のために RC4 を残す場合、KB はアカウントの `msDS-SupportedEncryptionTypes` に 0x24 を明示することを勧め、すべての KDC の `DefaultDomainSupportedEncTypes` を 0x24 にするのはドメイン全体を弱める最後の手段としています[[33]](#ch76-ref-33)。

<a id="ch76-event-1644" name="ch76-event-1644"></a>

### 3.5 イベント 1644 による検索の記録

前提：[2.2.5 LDAP の検索とディレクトリのデータ](#ch76-ledger-ldap-search)

イベント 1644 の記録条件としきい値の既定値は、[第71章 3.3節](71-ad-operational-event-logs.md#ch71-1644-thresholds)にあります。検索時間のしきい値は100ミリ秒程度から始めるのが目安です[[34]](#ch76-ref-34)。ここでの目的は送り元の洗い出しであるため、しきい値を下げて検索を記録します。しきい値を下げると記録量が増えるので、取得は一時的にとどめ（[第69章 3.2.2節](69-performance-resource-consumption.md#ch69-ldap-event-1644-38fe818)）、調べ終えたら `15 Field Engineering` を必ず既定の `0` に戻してください（DC の再起動は不要です）[[34]](#ch76-ref-34)。イベント 1644 は、依存調査のために一時的に取得する記録です。MDI の動作要件ではありません[[10]](#ch76-ref-10)。

<a id="ch76-migration-tools" name="ch76-migration-tools"></a>

### 3.6 移行の手段の要点

前提：[2.2.12 アプリケーションの認証方式による振り分け](#ch76-routing-apps)、[2.4 段階4 依存を種類ごとに解消する](#ch76-routing-devices)

同期とハイブリッドの仕組みそのもの（[sourceAnchor](../GLOSSARY.md#term-source-anchor)、パスワードハッシュ同期、Seamless SSO と PRT、[Cloud Kerberos Trust](../GLOSSARY.md#term-cloud-kerberos-trust)）は[第73章](73-hybrid-identity-entra-connect.md#ch73-overview)で説明しました。クラウド移行で使う SOA 変換、Cloud Sync の AD DS へのプロビジョニング、Private Access には、それぞれ固有の権限・最小バージョン・制約があります。

**グループの SOA の変換**：Microsoft Graph の `onPremisesSyncBehavior` の `isCloudManaged` を true にします。Graph のアクセス許可は `Group-OnPremisesSyncBehavior.ReadWrite.All` で、操作には Hybrid Administrator のロールが必要です。必要な最小バージョンは、Connect Sync が 2.5.76.0、Cloud Sync のエージェントが 1.1.1370.0 です[[40]](#ch76-ref-40)。ただし、Connect Sync 2.5.76.0 は2026年9月1日にサポートが終わっているので、サポートされているバージョン（2.6.84.0 以降など）を使います[[51]](#ch76-ref-51)。変換の後、Connect Sync のコネクタ空間の Entra ID 側のオブジェクトは `blockOnPremisesSync` が true になり、AD DS の変更は Entra ID へ流れません。Application ログのイベント 6956 は、SOA がクラウドにあるためにオブジェクトを同期しなかったことを示します[[40]](#ch76-ref-40)。属性の状態は次のように変わります[[40]](#ch76-ref-40)。

| 状態 | `isCloudManaged` | `onPremisesSyncEnabled` |
| --- | --- | --- |
| 同期されている | false | true |
| 変換した | true | null |
| 元に戻した | false | null（同期の処理が管理を取り戻すまで） |
| 最初からクラウドのグループ | false | null |

入れ子のグループは、親のグループだけが変換されます。階層の下位グループから順に1つずつ変換します[[40]](#ch76-ref-40)。拡張属性 1〜15 は対象外です[[40]](#ch76-ref-40)。元に戻すときは、先にクラウドの利用者をグループから外し、`isCloudManaged` を false にします。戻しは、その API の呼び出しと次の Connect Sync の実行の両方が終わって完了します[[40]](#ch76-ref-40)。

**利用者の SOA の変換**：同じ `onPremisesSyncBehavior` を利用者に使い、アクセス許可は `User-OnPremisesSyncBehavior.ReadWrite.All` です。必要な同期のバージョンはグループと同じです。変換した利用者がオンプレミスのリソースを使い続けるなら、`onPremisesSamAccountName`、`onPremisesSecurityIdentifier` などの属性を削除せずに Graph で保つ必要があります[[42]](#ch76-ref-42)。元に戻すには、先に `blockCloudObjectTakeoverThroughHardMatchEnabled` を無効にし、利用者の `isCloudManaged` を false にします。Connect Sync が管理を取り戻した後で、フラグを有効に戻します[[42]](#ch76-ref-42)。

**Cloud Sync による AD DS へのプロビジョニング**：要件は3つです。エージェントは 1.1.2334.0 以降にします。スキーマには `msDS-ExternalDirectoryObjectId`（Windows Server 2016 以降）が必要です。エージェントから DC の TCP 389 と 3268 に届く必要があります[[44]](#ch76-ref-44)。対象は、既定のセキュリティの句（`securityEnabled IS TRUE AND dirSyncEnabled IS FALSE AND mailEnabled IS FALSE`）を満たす、メールが有効でないセキュリティグループに限られ、ユニバーサルグループとして書かれます[[43]](#ch76-ref-43)。既定の作成先は `CN=Users` のため、元の OU パスを保つ場合は SOA 変換前に識別名（[DN](../GLOSSARY.md#term-dn)）をディレクトリ拡張属性へコピーし、`parentDistinguishedName` のマッピングを構成します[[40]](#ch76-ref-40)[[43]](#ch76-ref-43)。また、オンプレミスユーザーへのメンバー所属の書き戻し（`Configure group membership`）は既定でオフのため、明示的に有効にしてください[[43]](#ch76-ref-43)。ほかのグループを含むグループを範囲に選ぶと、含まれるグループは書き込まれますが、そのメンバーは書き込まれません。メンバーも書き込むには、含まれるグループも範囲に加えます[[43]](#ch76-ref-43)。メンバーが5万を超えるグループには対応していません[[71]](#ch76-ref-71)。Connect Sync の Group Writeback v2 は、プレビューの提供が終了し、サポートされていません[[53]](#ch76-ref-53)。クラウドのグループを AD DS へ書き戻すには、Cloud Sync のこのプロビジョニングを使います[[45]](#ch76-ref-45)。

**Entra Connect Sync の更新の期限**：2027年4月7日までに 2.6.84.0 以降へ更新し、アプリケーションによる認証を構成しておく必要があります。条件を満たさないと同期サービスが動作しなくなります[[51]](#ch76-ref-51)。SOA の変換や Cloud Sync への移行を進めている間も、Connect Sync はこの期限までに更新しておきます。

**AD DS に残るハイブリッドのオブジェクト**：Cloud Kerberos Trust の `AzureADKerberos` と `krbtgt_AzureAD`、Seamless SSO の `AZUREADSSOACC` は、AD DS のドメインにあります（[第73章 2.5節](73-hybrid-identity-entra-connect.md#ch73-seamless-sso-prt)、[2.6.2節](73-hybrid-identity-entra-connect.md#ch73-cloud-kerberos-trust-e1ac44a)）。これらは AD DS を使い続ける間の連携用オブジェクトで、ドメインを外すときに一緒に消えます（[2.6.2節](#ch76-retire-dc-last)）。

**DC のための Private Access**：Quick Access に DC への TCP 88 のセグメントを作り、守るアプリの SPN（`cifs/*` のような指定もできる）を加えます。Private Access Sensor は DC ごとに1つだけ入れ、コネクタの IP アドレスを許可の一覧に加えます。許可の一覧にない送り元からの Kerberos の要求は拒否されます[[56]](#ch76-ref-56)。DC 自身の SPN に MFA を求める設定は、管理者が締め出されないよう他のアプリで検証した後に試します[[56]](#ch76-ref-56)。

<a id="ch76-common-failures" name="ch76-common-failures"></a>

### 3.7 よくある失敗

前提：[2.1 段階1 記録を集める仕組みを整える](#ch76-visibility)〜[2.6 段階6 DC とドメインを外す](#ch76-retire-dc)

クラウド ID への移行では、記録の欠損や機能の境界の見落としが原因で、設定の切り替え後や DC 降格後に業務に障害が出ます。代表的な失敗を次の表に示します。

| 失敗のパターン | 起きる原因 | 防ぐ手立て |
| --- | --- | --- |
| センサー未導入 DC や LDAPS を見落としたままゼロ判定する | センサーがない DC の通信はポータルに届かず、LDAPS の bind は MDI の高度な検索に記録されない[[5]](#ch76-ref-5)[[8]](#ch76-ref-8)[[13]](#ch76-ref-13) | 段階1で `Unmonitored domain controllers` が0件であることを確かめ、LDAPS は DC のイベント 3040・3075 と、636 番ポートへの接続元の記録で別に集計する[[25]](#ch76-ref-25) |
| 保持期間より周期の長い処理を見落とす | 高度な検索の保持期間（既定30日、対象ライセンスで90日）や AD FS 利用状況（直近30日）より長い周期の決算・年次処理が検索結果に出ない[[20]](#ch76-ref-20)[[21]](#ch76-ref-21)[[50]](#ch76-ref-50) | 観測期間を組織の最長周期に合わせて決め、保持期間を超える場合は Sentinel などへ転送して集計する[[20]](#ch76-ref-20)[[21]](#ch76-ref-21) |
| Application Proxy や Private Access の導入で AD 依存が減ったと誤認する | どちらも利用者からアプリへの経路を守る仕組みであり、Kerberos チケット発行は引き続きオンプレミスの DC が行う[[54]](#ch76-ref-54)[[56]](#ch76-ref-56)[[57]](#ch76-ref-57) | 経路保護を導入しても依存一覧の行は消さず、アプリの認証方式刷新や互換環境への移行を別に計画する |
| GPO をそのまま Intune に移そうとする | 英語以外の設定を含む GPO では Group Policy analytics の `MDM support` 割合が正確にならず、AD 固有設定も移行できない[[64]](#ch76-ref-64)[[65]](#ch76-ref-65) | 古い GPO を機械的に移さず、現行のセキュリティ・運用要件から Intune の構成ポリシーを作り直す[[64]](#ch76-ref-64) |
| AD のごみ箱や DNS 参照元を確認せずに削除・降格を実行する | 削除したサービスアカウントや AD 統合 DNS ゾーンを元に戻せず、強制降格（`-ForceRemoval`）では孤立メタデータが残る[[36]](#ch76-ref-36)[[37]](#ch76-ref-37)[[70]](#ch76-ref-70) | サービスアカウントは無効化と観測期間を置いてから削除し、DC 降格前に DNS 配布先変更と `Test-ADDSDomainControllerUninstallation` を完了させる[[37]](#ch76-ref-37)[[38]](#ch76-ref-38) |
| MDI v2.x と v3.x の混在で健全性アラートや動作不整合を起こす | v3.x 移行前に `Manage action accounts` のローカルシステム設定を切り替えず、移行後もワークスペースに旧 DSA／gMSA 設定を残す[[8]](#ch76-ref-8) | 移行前にローカルシステムアカウント設定を有効化し、全センサーの v3.x 移行後にワークスペースの DSA／gMSA 設定を手動削除する[[8]](#ch76-ref-8) |

<a id="ch76-values" name="ch76-values"></a>

### 3.8 設定値・既定値・上限の一覧

前提：[2.1 段階1 記録を集める仕組みを整える](#ch76-visibility)〜[2.5 段階5 確認段階でゼロを判定する](#ch76-gates)

本章で扱った主な設定値、既定値、上限、期限、および提供状態を次に示します。各日付は更新の適用を前提とした節目であり、更新を適用していない環境が日付だけで自動的に変わるわけではありません。

| 項目 | 値・日付 | 状態・種別 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| `LdapEnforceChannelBinding` と `16 LDAP Interface Events` | `0`（Never・2022 以前既定）、`1`（When supported・新規 2025 既定）、`2`（Always）。送り元別の `2889`・`3039`・`3074`・`3075` には診断レベル `2` が必要 | 設定値・既定値[[24]](#ch76-ref-24)[[25]](#ch76-ref-25) | [3.3](#ch76-ldap-audit-events) | [4.6](#ch76-observe-ldap-events) |
| イベント `1644`（LDAP 検索記録） | `15 Field Engineering = 5`（既定 `0`、調査後に `0` へ戻す）。検索時間しきい値の開始目安は `100` ミリ秒 | 設定値・目安[[34]](#ch76-ref-34) | [3.5](#ch76-event-1644) | — |
| Group Policy analytics の XML レポート上限 | 1つの GPO レポートあたり 4MB 以下（Unicode XML） | 上限[[65]](#ch76-ref-65) | [2.2.7](#ch76-ledger-gpo) | [4.9](#ch76-observe-gpo) |
| グループ・利用者の SOA 変換の最小同期版 | Connect Sync `2.5.76.0` 以降（現行サポートは `2.6.84.0` 以降）、Cloud Sync エージェント `1.1.1370.0` 以降 | 最小バージョン[[40]](#ch76-ref-40)[[51]](#ch76-ref-51) | [3.6](#ch76-migration-tools) | [4.13](#ch76-diagnosis) |
| Cloud Sync の AD DS グループプロビジョニング | エージェント `1.1.2334.0` 以降、DC の `TCP 389`／`3268`、グループメンバー上限 `50,000`、既定作成先 `CN=Users` | 上限・既定値[[43]](#ch76-ref-43)[[44]](#ch76-ref-44)[[71]](#ch76-ref-71) | [3.6](#ch76-migration-tools) | [4.13](#ch76-diagnosis) |
| DC のための Microsoft Entra Private Access | Quick Access セグメント `TCP 88`、DC 受信ファイアウォール `TCP 1337`、DC ごとに Private Access Sensor 1つ（既定 `Audit` モード） | ポート・既定値[[56]](#ch76-ref-56) | [2.2.13](#ch76-routing-legacy-apps)、[3.6](#ch76-migration-tools) | [4.13](#ch76-diagnosis) |
| Group Writeback v2（Connect Sync） | プレビューの提供を終了 | サポートなし[[53]](#ch76-ref-53) | [3.6](#ch76-migration-tools) | — |
| MFA Server | 2024年9月30日に提供を終了。同日以降は MFA の要求を処理しない | 提供終了[[52]](#ch76-ref-52)[[72]](#ch76-ref-72) | [2.4.2](#ch76-gates-federation) | — |
| MDI sensor v3.x | 2025年10月に一般提供。単体のオンボードは2026年10月に一般提供（新しい展開） | 一般提供[[8]](#ch76-ref-8)[[9]](#ch76-ref-9) | [2.1.1](#ch76-visibility-sensors) | [4.2](#ch76-observe-sensors) |
| v3.x の手動の有効化（AD FS、AD CS、Entra Connect） | DC 以外のサーバー | プレビュー[[8]](#ch76-ref-8) | [2.1.1](#ch76-visibility-sensors) | [4.2](#ch76-observe-sensors) |
| グループの SOA の変換 | 2025年10月 | 一般提供[[47]](#ch76-ref-47) | [2.4.5](#ch76-routing-identities) | [4.13](#ch76-diagnosis) |
| 利用者の SOA の変換 | 2026年1月 | 一般提供[[46]](#ch76-ref-46) | [2.4.5](#ch76-routing-identities) | [4.13](#ch76-diagnosis) |
| DC のための Private Access | 2026年1月 | 一般提供[[46]](#ch76-ref-46) | [2.2.13](#ch76-routing-legacy-apps) | [4.13](#ch76-diagnosis) |
| Entra Kerberos を使う Hybrid join | 2026年3月に公開 | プレビュー[[62]](#ch76-ref-62) | [2.4.3](#ch76-gates-devices) | [4.10](#ch76-observe-devices) |
| Cloud Sync の AD DS へのプロビジョニング | グループだけ | 一般提供[[43]](#ch76-ref-43) | [2.4.5](#ch76-routing-identities) | [4.13](#ch76-diagnosis) |
| Cloud Sync の AD DS へのプロビジョニング | 利用者だけ、利用者とグループ | プレビュー[[43]](#ch76-ref-43) | [2.4.5](#ch76-routing-identities) | [4.13](#ch76-diagnosis) |
| RC4 の既定（KB5073381） | 2026年4月14日に未設定のアカウントの既定を 0x18 に。2026年7月に一時的な値を撤去 | 強制[[33]](#ch76-ref-33) | [3.4](#ch76-rc4-detection) | [4.4](#ch76-observe-rc4) |
| Application Proxy の User.Read | 2026年6月30日以降に作るアプリは管理者の同意を明示する | 変更済み[[55]](#ch76-ref-55) | [2.2.13](#ch76-routing-legacy-apps) | — |
| NTLMv1 の SSO（`BlockNtlmv1SSO`） | 2026年10月13日の更新から、値がないときの既定が拒否 | 強制[[27]](#ch76-ref-27) | [2.4.4](#ch76-gates-protocols) | [4.5](#ch76-observe-ntlm) |
| NTLM の拡張監査（`Microsoft-Windows-NTLM/Operational`） | Windows Server 2025 と Windows 11 バージョン 24H2 以降で既定有効。Windows Server 2019／2022 は実機の DC でチャネルとポリシーの有効状態を確認 | 既定有効（2025・24H2 以降）[[26]](#ch76-ref-26) | [2.1.3](#ch76-visibility-windows) | [4.5](#ch76-observe-ntlm) |
| NTLM 署名（KB5135557） | 第1段階2026年11月10日、第2段階2027年5月 | 第1段階[[28]](#ch76-ref-28) | [2.4.4](#ch76-gates-protocols) | [4.5](#ch76-observe-ntlm) |
| 高度な検索の保持期間 | 既定30日。対象のライセンスでは2026年11月15日から90日（IdentityAccountInfo は30日） | 提供中[[20]](#ch76-ref-20)[[21]](#ch76-ref-21) | [2.1.4](#ch76-visibility-retention) | [4.7](#ch76-observe-ldap-hunting)、[4.14](#ch76-observe-dc-retirement) |
| Entra Connect Sync | 2027年4月7日までに 2.6.84.0 以降へ更新し、アプリケーションによる認証を構成 | 必須の更新[[51]](#ch76-ref-51) | [3.6](#ch76-migration-tools) | [第73章 4.2.6節](73-hybrid-identity-entra-connect.md#ch73-observe-adsync-scheduler-and-runs) |
| MDI のサービスアカウントの Count | 直近180日 | 提供中[[11]](#ch76-ref-11) | [2.2.9](#ch76-ledger-service-accounts) | [4.11](#ch76-observe-service-accounts) |
| AD FS のアプリの利用状況 | 直近30日にサインインがあったアプリ | 提供中[[50]](#ch76-ref-50) | [2.2.10](#ch76-ledger-federation) | [4.12](#ch76-observe-adfs) |
| 段階的ロールアウト | 機能ごとに10グループまで | 提供中[[49]](#ch76-ref-49) | [2.2.12](#ch76-routing-apps) | — |
| MDI の評価の更新 | 状態とスコアは24時間ごと | 提供中[[12]](#ch76-ref-12) | [2.1.1](#ch76-visibility-sensors) | [4.3](#ch76-observe-assessments) |

Connect Sync の更新の条件は[3.6節](#ch76-migration-tools)にあります。1.x はすでにすべてサポート外で、2.x も新しいバージョンの公開から12か月で退役します[[51]](#ch76-ref-51)。

グループの SOA は、Connect Sync 2.5.76.0 の公開時の記録ではパブリックプレビューと書かれていますが[[51]](#ch76-ref-51)、その後の発表で一般提供になりました[[47]](#ch76-ref-47)。主な期限を時系列に並べると、[図76-22](#figure-76-cloud-identity-migration-22)のようになります。

<a id="figure-76-cloud-identity-migration-22" name="figure-76-cloud-identity-migration-22"></a>

![図76-22 移行に関わる期限と状態の変わる日](../images/76-cloud-identity-migration-22.png)

**図76-22**　移行に関わる期限と状態の変わる日

[図76-22](#figure-76-cloud-identity-migration-22)のとおり、移行計画に影響する日付は、「認証プロトコルの既定変更」「同期・連携基盤の期限」「記録基盤の変化」の3つの分野で並行して現れます。このうち NTLM 署名の第2段階（2027年5月）と Connect Sync の更新期限（2027年4月7日）は、2026年12月時点でまだ先の日付です。プレビュー機能の一般提供時期は流動的なため、移行計画を立てる前に最新の公開情報を確認してください。

実機で確かめる：[4.13 段階5の確認：設定を切り替えた後に失敗したときの調べ方](#ch76-diagnosis)

<a id="ch76-hands-on" name="ch76-hands-on"></a>

## 4. 段階ごとの確認手順

<a id="ch76-ho-tools" name="ch76-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

この部の確認には、Microsoft Defender ポータル（`https://security.microsoft.com`）、Intune 管理センター、Microsoft Entra 管理センター、DC と管理端末の PowerShell（ActiveDirectory モジュール、DefenderForIdentity モジュール、`Get-WinEvent`）を使います。ポータルの画面の読み取りには、それぞれの製品の閲覧のロールが必要です。DC のイベントを別のコンピューターから読むには、そのログを読む権限と、リモートのイベントログの管理を許すファイアウォールの設定が必要です。また、`msDS-SupportedEncryptionTypes` の切替と RC4 専用クライアントの失敗（[4.4節](#ch76-observe-rc4)）、およびパートナー DC 停止・稼働時の `Test-ADDSDomainControllerUninstallation`（[4.14節](#ch76-observe-dc-retirement)）の比較には、本番とは別に用意した試験用のフォレストを使います。

記録を取り始めるための設定変更や一時レポートの出力など、DC や端末の状態を変える操作と戻し方は、次の表のとおりです。

| 操作 | 変わること | 戻し方と確認 |
| --- | --- | --- |
| MDI のセンサーの導入 | DC にサービスが加わり、監査の設定が変わる | Defender for Endpoint なしでオンボードした v3.x は先にサーバーでオフボードパッケージを実行してからポータルで削除し、v2.x はアンインストールしてから削除する[[75]](#ch76-ref-75)。監査の設定は元の値に戻す |
| 自動の監査の設定、`Set-MDIConfiguration` | ローカルの監査のポリシー、または GPO が変わる。GPO とローカルの設定が競合しうる | 作られた GPO のリンクを外す。元の監査の設定を `auditpol` などで控えておき、戻す |
| `16 LDAP Interface Events` を 2 にする（[4.6節](#ch76-observe-ldap-events)） | 送り元ごとのイベントが bind のたびに記録され、ログの量が増える | 調べ終えたら変更前の値（既定 `0`）に戻す |
| `LdapEnforceChannelBinding` を変える | CBT の検証の動作が変わり、対応しないクライアントが失敗しうる | 元の値に戻す。値がなかった場合は値を削除する |
| `15 Field Engineering` を 5 にする | イベント 1644 などの記録が増える | 0 に戻す。再起動は要らない |
| DNS の分析ログを有効にする | 問い合わせの量によって性能が下がる | 分析ログを無効に戻す |
| 一時レポートの出力（[4.2節](#ch76-observe-sensors)・[4.9節](#ch76-observe-gpo)） | `$env:TEMP` 配下に一時レポートフォルダーが作られる | 確認・取り込みの完了後に `Remove-Item -Recurse -Force` でフォルダーごと削除する |
| `msDS-SupportedEncryptionTypes` のクリア・変更と、要求する側のコンピューター（例では DC 自身）の `SupportedEncryptionTypes = 4` 設定（4.4節） | サービスアカウントの Kerberos の暗号化の種類が切り替わり、RC4 のみを広告するコンピューターは TGT 要求で `0xe` に失敗する。DC 自身に設定すると、その DC のコンピューターアカウントの Kerberos 認証が失敗する | 試験用のフォレストで実施する。確認後に `SupportedEncryptionTypes` を元の値へ戻して（値がなかった場合は削除して）再起動し、試験用のアカウント（`svc-rc4only`・`u-fin01`）を削除する |
| パートナー DC の停止・起動と `Test-ADDSDomainControllerUninstallation` 実行（4.14節） | パートナー DC 停止中は複製・FSMO 転送先が不在となり降格前提チェックがエラーになる（コマンド自体は降格を実行しない） | 試験用のフォレストで実施し、確認後にパートナー DC を起動して複製と `Status : Success` を確かめる |

この部で作る試験用のオブジェクトと一時ファイルは、次のとおりです。

| 名前 | 種類 | 作る節 | 削除する節 |
| --- | --- | --- | --- |
| `svc-rc4only` | SPN を持つサービスアカウント | [4.4節](#ch76-observe-rc4)のコードの冒頭 | 4.4節のコードの「後片付け」 |
| `u-fin01` | チケットを要求する一般の利用者 | 4.4節のコードの冒頭 | 4.4節のコードの「後片付け」 |
| `$env:TEMP\prevEt.txt` | `SupportedEncryptionTypes` の元の値の控え | 4.4節の Part A-4 | 4.4節の Part A-4 の戻す手順 |
| `$env:TEMP\MDI` | MDI の設定レポートのフォルダー | [4.2節](#ch76-observe-sensors) | 4.2節の末尾 |
| `$env:TEMP\GpoAnalytics` | GPO レポートのフォルダー | [4.9節](#ch76-observe-gpo) | 4.9節の末尾 |

テナント側の設定変更（SOA の変換、段階的ロールアウト、ドメインのサインイン方式の切り替え、Private Access の強制）は、[2.4節](#ch76-routing-devices)と[3.6節](#ch76-migration-tools)で示した手順と戻し方に沿って進めます。

<a id="ch76-observe-mdi-config-report" name="ch76-observe-mdi-config-report"></a>
<a id="ch76-screen-verify-62-27" name="ch76-screen-verify-62-27"></a>
<a id="ch76-observe-mdi-portal-sensors" name="ch76-observe-mdi-portal-sensors"></a>
<a id="ch76-screen-verify-62-28" name="ch76-screen-verify-62-28"></a>
<a id="ch76-observe-mdi-portal-dsa" name="ch76-observe-mdi-portal-dsa"></a>
<a id="ch76-screen-verify-62-29" name="ch76-screen-verify-62-29"></a>
<a id="ch76-observe-mdi-portal-v3-health" name="ch76-observe-mdi-portal-v3-health"></a>
<a id="ch76-screen-verify-62-33" name="ch76-screen-verify-62-33"></a>
<a id="ch76-observe-mdi-v3-sense-sensor" name="ch76-observe-mdi-v3-sense-sensor"></a>
<a id="ch76-observe-sensors" name="ch76-observe-sensors"></a>

### 4.2 段階1の確認：センサーと監査の設定を確認する

Defender ポータルの `Settings` → `Identities` → `On-premises` → `Sensor Management` で、DC ごとのセンサーの一覧と稼働状態（[2.1.1節](#ch76-visibility-sensors)）を開きます。2026年9月に、以前の `Onboarding` と `Sensors` のタブがこのタブにまとめられました[[9]](#ch76-ref-9)。v3.x センサーは `LocalSystem` で動くため、同じ `Identities` 配下の `Directory services accounts` へのアカウント登録は v2.x センサーを残す環境でのみ使います[[8]](#ch76-ref-8)。一覧に載らない DC は、受けた認証と検索が依存の記録に入らない DC です。

<a id="ch76-screen-verify-62-01" name="ch76-screen-verify-62-01"></a>

![画面76-1 Defender ポータルの Sensor Management に表示された DC ごとのセンサー一覧と稼働状態](../images/captures/VERIFY-73-01.png)

**画面76-1**　Defender ポータルの Sensor Management に表示された DC ごとのセンサー一覧と稼働状態

[画面76-1](#ch76-screen-verify-62-01)のように、`Action items` 領域に `Coverage score`（この例では `83%`）と未導入 DC の案内（`1 Domain Controller ready for manual onboarding`）が並びます。さらに、`All sensors up to date (v3.x)`、`All AD CS, AD FS, and Entra Connect servers are activated / onboarded`、`All sensors healthy` の各カードでバージョンと健全性を一括把握できます。センサー一覧の表には、DC ごとの `Onboarding status`（`Onboarded`）、`Service status`（`Running`）、`Sensor status`（`Up to date`）が表示されます。1台でも未導入の DC が残っていると、その DC が処理した認証や検索は依存の記録から抜けるため、収集を始める前に全 DC が `Onboarded` かつ `Running` であることを確かめます。

監査の設定（[2.1.2節](#ch76-visibility-audit)）は、`DefenderForIdentity` モジュールの `New-MDIConfigurationReport` で HTML レポートにするか、`Test-MDIConfiguration` で項目ごとの準拠状態を確認します。`-Mode Domain` はドメイン GPO の設定を検査するため Entra Connect などのサービスアカウント名を `-Identity` に指定する必要があり、`-Mode LocalMachine` は実行した DC 自身のローカル設定を検査します[[10]](#ch76-ref-10)。レポートは一時フォルダー（`$env:TEMP\MDI`）へ書き出します。

```powershell
# 管理端末で実行：ドメイン GPO 側の MDI 監査構成レポートを出力する（-Mode Domain では -Identity が必須）
Install-Module DefenderForIdentity -Scope CurrentUser
New-MDIConfigurationReport -Path "$env:TEMP\MDI" -Mode Domain -Identity 'AD\MSOL_xxxxxxxxxxxx' -OpenHtmlReport
```

HTML レポートを確認し終えたら、一時フォルダーを削除してください。

```powershell
Remove-Item -Path "$env:TEMP\MDI" -Recurse -Force
```

DC 上でローカル設定を項目ごとに確認するには、その DC に `DefenderForIdentity` モジュールを入れて `Test-MDIConfiguration` を実行します。外部に接続しない DC には、管理端末で `Save-Module DefenderForIdentity -Path ...` したフォルダーを DC の `$env:ProgramFiles\WindowsPowerShell\Modules` へ置きます。

```powershell
Import-Module DefenderForIdentity
'AdvancedAuditPolicyDCs','NTLMAuditing','DomainObjectAuditing','ConfigurationContainerAuditing',
'AdRecycleBin','KdsAuditing','ProcessorPerformance','CAAuditing','AdvancedAuditPolicyCAs' |
  ForEach-Object { [pscustomobject]@{ Configuration = $_; Mode = 'LocalMachine'; Compliant = (Test-MDIConfiguration -Mode LocalMachine -Configuration $_) } } |
  Format-Table -AutoSize
```

レポートで合格していない項目は、依存調査のどの問いが欠けるかに直結します。たとえば NTLM の監査の項目が不合格なら、DC に 8004 が記録されず、NTLM の行の宛先が埋まりません（2.1.2節）。

<a id="ch76-screen-verify-62-02" name="ch76-screen-verify-62-02"></a>

![画面76-2 DefenderForIdentity モジュールで DC の監査設定の準拠状態を確認した結果](../images/captures/VERIFY-73-02.png)

**画面76-2**　DefenderForIdentity モジュールで DC の監査設定の準拠状態を確認した結果

ドメインコントローラーで `Test-MDIConfiguration -Mode LocalMachine` を実行すると、[画面76-2](#ch76-screen-verify-62-02)のように項目ごとの `Compliant` が `True` と `False` で表示されます。`AdvancedAuditPolicyDCs`、`NTLMAuditing`、`ConfigurationContainerAuditing`、`AdRecycleBin` は `True` ですが、`DomainObjectAuditing`、`KdsAuditing`、`ProcessorPerformance` は `False` です。このように未達項目を一覧にすることで、依存を調べ始める前に不足している[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）やパフォーマンスカウンターを補えます。

あわせて DC 側では、v3.x が基盤とする Windows の `Sense` サービス[[74]](#ch76-ref-74)が稼働し、旧 v2.x の `AATPSensor` サービスと競合していないことを PowerShell で確かめます。稼働ログはイベントビューアー（`eventvwr.msc`）を開き、`Applications and Services Logs` → `Microsoft` → `Windows` → `SENSE` → `Operational`（アプリケーションとサービス ログ → Microsoft → Windows → SENSE → Operational）で確認します[[8]](#ch76-ref-8)[[74]](#ch76-ref-74)。

```powershell
Get-Service Sense,AATPSensor,AATPSensorUpdater -ErrorAction SilentlyContinue | Format-Table Name,Status,StartType,DisplayName -AutoSize
Get-Process | Where-Object { $_.Name -match 'Sense' } | Select-Object Name,Id,Path | Format-Table -AutoSize
```

<a id="ch76-screen-verify-62-32" name="ch76-screen-verify-62-32"></a>

![画面76-3 イベントビューアーで見た Microsoft-Windows-SENSE/Operational ログのイベント 4 のプロパティ](../images/captures/VERIFY-73-32.png)

**画面76-3**　イベントビューアーで見た Microsoft-Windows-SENSE/Operational ログのイベント 4 のプロパティ

[画面76-3](#ch76-screen-verify-62-32)は、DC の `Microsoft-Windows-SENSE/Operational` ログに記録されたイベント `4`（クラウドエンドポイントへの疎通成功）のプロパティ画面です。同じチャネルで併せて確認するイベント `419` と、MDI 統合センサー（v3.x）稼働前後の違いを次の表に示します。

| イベント ID | ログ名 / ソース | レベル | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `4` | `Microsoft-Windows-SENSE/Operational` / `Microsoft-Windows-SENSE` | `Information` | クラウドエンドポイント（`https://edr-cus3.us.endpoint.security.microsoft.com/edr/`）へ6回連絡しすべて成功 | DC 上の `Sense` 基盤から Microsoft Defender クラウドへの通信が正常に維持されている |
| `419` | `Microsoft-Windows-SENSE/Operational` / `Microsoft-Windows-SENSE` | `Information` | Windows Defender ATP サービスの認証要求署名が正常完了 | センサーの認証・署名処理が健全に動作している |

| MDI 統合センサー（`Sense`）の状態 | DC 側のサービス・ログ | Defender ポータルでの見え方 |
|---|---|---|
| **未導入・停止（OFF）** | `Sense` 停止または `SENSE/Operational` に通信失敗 | 未監視 DC 評価（`Unmonitored domain controllers`）に残り、その DC の認証・検索は依存の記録から抜ける |
| **オンボード済み・稼働中（ON）** | `Sense` が `Running`（`SenseIdentity` などが稼働）、イベント `4`・`419` が継続 | Sensor Management が `Onboarded`／`Running` になり、`IdentityLogonEvents` などへ記録が届く |

<a id="ch76-observe-mdi-portal-recommendations" name="ch76-observe-mdi-portal-recommendations"></a>
<a id="ch76-screen-verify-62-30" name="ch76-screen-verify-62-30"></a>
<a id="ch76-observe-assessments" name="ch76-observe-assessments"></a>

### 4.3 段階1の確認：監視していないサーバーと平文の資格情報の評価を確認する

MDI の評価は、Defender ポータルの Microsoft Secure Score の `Recommended actions` タブ、または Exposure management の `Recommendations` → `Identities` タブに表示されます[[12]](#ch76-ref-12)。記録収集の確認段階（[2.1.1節](#ch76-visibility-sensors)・[2.4.1節](#ch76-gates-foundation)）では、未監視 DC の評価（資料上の名称は「Unmonitored domain controllers」、ポータル画面上は `Install Defender for Identity Sensor on all Domain Controllers`）の対象が空であることを確認します。LDAP の bind の調査（[2.2.4節](#ch76-ledger-ldap-bind)）では、平文資格情報の評価（「Entities exposing credentials in clear text」、ポータル画面上は `Stop clear text credentials exposure`）の対象を確かめます。評価の状態とスコアは24時間ごとに更新されるため、センサー導入や設定変更の直後は前の状態や `No data` が表示されます[[12]](#ch76-ref-12)。

<a id="ch76-screen-verify-62-03" name="ch76-screen-verify-62-03"></a>

![画面76-4 Defender ポータルの Recommendations で未監視 DC の評価を開いた画面](../images/captures/VERIFY-73-03.png)

**画面76-4**　Defender ポータルの Recommendations で未監視 DC の評価を開いた画面

[画面76-4](#ch76-screen-verify-62-03)は、`Install Defender for Identity Sensor on all Domain Controllers` の詳細ペインです。`Overview`、`Remediation steps`、`Exposed entities` のタブがあり、右側に `Last synced` と `Product`（`Defender for Identity`）が表示されます。未監視の DC がある環境では、`Exposed entities` タブに対象サーバーの一覧が並び、全 DC のオンボードが完了して次の評価サイクル（24時間周期）が回ると対象が空になります[[12]](#ch76-ref-12)[[13]](#ch76-ref-13)。

平文の資格情報を送ったアカウントと送り元は、`Stop clear text credentials exposure`（直近30日を対象とする評価）[[14]](#ch76-ref-14)と、後述する高度な検索（[画面76-15](#ch76-screen-verify-62-11)）で突き合わせます。

<a id="ch76-screen-verify-62-04" name="ch76-screen-verify-62-04"></a>

![画面76-5 Defender ポータルの Recommendations で平文の資格情報に関する評価を絞り込んだ画面](../images/captures/VERIFY-73-04.png)

**画面76-5**　Defender ポータルの Recommendations で平文の資格情報に関する評価を絞り込んだ画面

[画面76-5](#ch76-screen-verify-62-04)は、`Recommendations` の `Identities` タブで `Stop clear text credentials exposure` を絞り込んだ一覧です。この画面では該当データの集計前で `Status` が `No data`、`Last synced` が `None in 90 days` となっていますが、直近30日に平文の LDAP 単純バインドなどが観測された環境では、`Exposed entities` に資格情報を平文で送信した端末・アカウントと件数が表示されます[[14]](#ch76-ref-14)。評価は24時間周期の集計であるため、直近の送信有無を即時確認するときは高度な検索（[画面76-15](#ch76-screen-verify-62-11)）を併用します。

<a id="ch76-observe-enctype-account-distribution" name="ch76-observe-enctype-account-distribution"></a>
<a id="ch76-observe-rc4" name="ch76-observe-rc4"></a>

### 4.4 段階2・4の確認：Kerberos の暗号と RC4 のイベントを確認する

RC4 の利用と暗号移行の状況（[2.2.2節](#ch76-ledger-kerberos)・[3.4節](#ch76-rc4-detection)）は、DC のイベント `4769` で確かめます。DC のイベントビューアー（`eventvwr.msc`）で `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、右ペインの `Filter Current Log...`（現在のログをフィルター）でイベント ID **`4769`** を指定します。前提として、DC で「Audit Kerberos Service Ticket Operations」の成功監査が有効である必要があります。詳細ペインで `Ticket Encryption Type`、`MSDS-SupportedEncryptionTypes`、`Available Keys` を確認します。

<a id="ch76-screen-verify-62-05" name="ch76-screen-verify-62-05"></a>

![画面76-6 イベントビューアーで見た DC の Security ログ（イベント 4769：Kerberos Service Ticket Operations）](../images/captures/VERIFY-73-05.png)

**画面76-6**　イベントビューアーで見た DC の Security ログ（イベント 4769：Kerberos Service Ticket Operations）

[画面76-6](#ch76-screen-verify-62-05)は、DC の Security ログに記録されたイベント `4769` のプロパティ画面です。`4769` ではアカウント検索の対象となる `Service Information`（対象サービス）に `MSDS-SupportedEncryptionTypes` と `Available Keys` が記録され、`Account Information` と `Domain Controller Information` は `0x0 (N/A)` と表示されます[[32]](#ch76-ref-32)。発行された暗号化の種類（`Ticket Encryption Type`・`Session Encryption Type`）は、同じダイアログを下へスクロールした `Additional Information` 欄で確認します。主な項目と RC4 切り替えの前後比較を次の表に示します。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Security` / `Microsoft-Windows-Security-Auditing` | DC の Kerberos サービスチケット監査ログ |
| イベント ID / タスク | `4769` / `Kerberos Service Ticket Operations` | サービスチケット要求の記録 |
| レベル / アカウント | `Information` / 同期アカウント（`MSOL_...@AD.EXAMPLE.COM`）やドメインユーザー | どのアカウントがサービスチケットを要求したか |
| 暗号確認欄 | `Ticket Encryption Type`（`0x12`＝AES-256、`0x17`＝RC4）、`Session Encryption Type`、`MSDS-SupportedEncryptionTypes`、`Available Keys` | `0x17` が出ていれば RC4 の依存一覧へ追加し、AES 鍵の有無を確かめる |

RC4 チケット（`0x17`）だけを抜き出すには、次の PowerShell を実行します。

```powershell
Get-WinEvent -ComputerName dc01 -FilterHashtable @{LogName='Security'; Id=4769} -MaxEvents 500 -ErrorAction SilentlyContinue |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{ Time = $_.TimeCreated; Service = $d.ServiceName; Client = $d.IpAddress; TicketEtype = $d.TicketEncryptionType }
  } | Where-Object TicketEtype -eq '0x17' | Format-Table -AutoSize
```

続いて、KB5073381 の Kdcsvc イベント（`201`〜`209`）をイベントビューアーの `Windows Logs` → `System`（Windows ログ → システム、ソース `Kerberos-Key-Distribution-Center`）または、DC 上の PowerShell で確認します[[33]](#ch76-ref-33)。

```powershell
Get-WinEvent -FilterHashtable @{LogName='System'; Id=201,202,203,204,205,206,207,208,209} -MaxEvents 50 -ErrorAction SilentlyContinue |
  Where-Object ProviderName -match 'Kdc' |
  Format-Table TimeCreated, Id, LevelDisplayName, ProviderName -AutoSize
Write-Output "KDC 201-209 count: $((Get-WinEvent -FilterHashtable @{LogName='System'; Id=201..209} -ErrorAction SilentlyContinue | Where-Object ProviderName -match 'Kdc' | Measure-Object).Count)"
```

<a id="ch76-screen-verify-62-06" name="ch76-screen-verify-62-06"></a>

![画面76-7 DC の System ログで KDC イベント 201 から 209 の有無を確認した結果](../images/captures/VERIFY-73-06.png)

**画面76-7**　DC の System ログで KDC イベント 201 から 209 の有無を確認した結果

[画面76-7](#ch76-screen-verify-62-06)では、DC の `System` ログで Kdcsvc イベント `201`〜`209` を検索すると、一覧は空で件数も `0` であり、RC4 依存の警告・拒否イベントが発生していないことを確認できます。監査段階と強制段階での現れ方は次のとおりです。

| RC4 切り替えの段階（前後比較） | `4769` と Kdcsvc イベント（`201`〜`209`）の現れ方 | 戻し方・次の手 |
|---|---|---|
| **監査段階（AES 既定強制前）** | RC4 依存があると `4769` に `0x17`、System に警告 `201`・`202` が出る | 該当サービスのパスワード再設定や keytab 更新で AES 鍵を作成 |
| **強制段階（AES のみへ移行後）** | 未対応クライアント・サービスは拒否されエラー `203`・`204`・`208`・`209`（`0xE`）が出る | 必要なアカウントだけ `msDS-SupportedEncryptionTypes` に一時例外（`0x24`）を明示して切り戻す[[33]](#ch76-ref-33) |

さらに、ドメイン内の全ユーザー・コンピューターについて `msDS-SupportedEncryptionTypes` の設定値別の件数を集計すると、既定（未設定）のまま KDC 側の既定変更（`0x18`＝AES のみ）を受けるアカウントと、RC4 を含む値などが明示されているアカウントを棚卸しできます。

```powershell
$all=Get-ADObject -Server dc01 -LDAPFilter '(|(objectClass=user)(objectClass=computer))' -Properties msDS-SupportedEncryptionTypes; $all | Group-Object { if($_.'msDS-SupportedEncryptionTypes'){$_.'msDS-SupportedEncryptionTypes'}else{'(unset/default)'} } | Select-Object Name,Count | Sort-Object Name | Format-Table -AutoSize
```

<a id="ch76-screen-verify-62-22" name="ch76-screen-verify-62-22"></a>

![画面76-8 ドメイン内全 user/computer オブジェクトの msDS-SupportedEncryptionTypes 別件数集計](../images/captures/VERIFY-73-22.png)

**画面76-8**　ドメイン内全 user/computer オブジェクトの msDS-SupportedEncryptionTypes 別件数集計

[画面76-8](#ch76-screen-verify-62-22)では、未設定（`(unset/default)`）が `30` 件、`28`（`0x1C`＝RC4＋AES128＋AES256）が `17` 件です。未設定の30件には KDC の新しい既定（`0x18`＝AES-SHA1 のみ）が適用されますが、`28`（`0x1C`）が明示された17件（主に暗号ポリシー未制限のコンピューターアカウント）には RC4 ビット（`0x04`）が残っているため、KB5073381 の後も RC4 チケットの発行対象になり得ます[[32]](#ch76-ref-32)[[33]](#ch76-ref-33)。この `28`（`0x1C`）のアカウント（GPO で AES-SHA1 のみの `24`＝`0x18` へ移行する対象）に加え、`4`（`0x4`＝RC4 のみ）や `36`（`0x24`＝RC4 例外明示）の行も、RC4 の確認段階で見直すべき対象アカウントとして一覧へ抽出します[[32]](#ch76-ref-32)[[33]](#ch76-ref-33)。

以降の確認は、試験用の別のフォレストで行います。`msDS-SupportedEncryptionTypes` を「未設定（クリア）→ RC4 固定（`4`）→ AES128/AES256 へ修正（`24`）」の順に切り替え、そのつど `klist get` とイベント `4769` の変化を比べます。次に、要求する側のコンピューター（ここでは DC 自身のコンピューターアカウント）を `SupportedEncryptionTypes = 4` で RC4 のみの広告にして、`4768` が失敗する（`Status : 0xe`）ことを確かめます。あわせて、5つの FSMO 役割すべてを持つ DC で、パートナー DC の停止中と稼働後の `Test-ADDSDomainControllerUninstallation` の結果の差（[4.14節](#ch76-observe-dc-retirement)）も確かめます。

> [!WARNING]
> 次のコードの Part A-4 では、DC 自身が RC4 のみを広告するため、その DC のコンピューターアカウントの Kerberos 認証が失敗します。試験用のフォレストに限って行い、確認が終わったらすぐに元の値へ戻して再起動してください。

次のコードは確認コマンドの例です。冒頭で試験用のアカウントを作り、末尾で削除します。`klist get` は、チケットを要求する一般の利用者 `u-fin01` として実行します。一般の利用者は既定では DC にローカルでサインインできないため、全 FSMO を持つ DC で `runas /netonly /user:BENCH\u-fin01 powershell.exe` を実行して PowerShell を開きます。`u-fin01` のパスワードを求められます。以降、この PowerShell を「u-fin01 のセッション」と呼びます。このセッションでは `whoami` は起動した管理者のままですが、ネットワーク越しの認証には `u-fin01` の資格情報が使われ、`klist` の `Client` は `u-fin01` になります。Part A-4 の再起動でこのセッションは閉じるため、再起動の後は管理者の PowerShell で確認と後片付けを行います。

```powershell
# BENCHDC01（全 FSMO を持つ DC）上の管理者 PowerShell で実行する
# 準備：SPN HTTP/rc4app.bench.example.test を持つサービスアカウント svc-rc4only と、チケットを要求する利用者 u-fin01 を作る
$pwSvc = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'svc-rc4only' -SamAccountName 'svc-rc4only' -ServicePrincipalNames 'HTTP/rc4app.bench.example.test' -AccountPassword $pwSvc -Enabled $true
Remove-Variable pwSvc
#   u-fin01 のパスワードはその場で入力する（画面に表示しない）。作ったら u-fin01 のセッションを開く（runas /netonly /user:BENCH\u-fin01 powershell.exe）
New-ADUser -Name 'u-fin01' -SamAccountName 'u-fin01' -AccountPassword (Read-Host -AsSecureString 'u-fin01 のパスワード') -Enabled $true

# Part A-1: msDS-SupportedEncryptionTypes 未設定（KB5073381 以降の KDC の既定＝AES のみ）
Set-ADUser svc-rc4only -Clear 'msDS-SupportedEncryptionTypes'
klist get HTTP/rc4app.bench.example.test   # BENCHDC01 の u-fin01 のセッションで実行（A-2・A-3 も同じ）
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4769} -MaxEvents 20   # チケットを発行した DC（BENCHDC01）で実行（A-2・A-3 も同じ）

# Part A-2: RC4 を明示（msDS-SupportedEncryptionTypes = 4）
Set-ADUser svc-rc4only -Replace @{'msDS-SupportedEncryptionTypes'=4}
klist get HTTP/rc4app.bench.example.test
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4769} -MaxEvents 20

# Part A-3: AES128/AES256 へ修正（msDS-SupportedEncryptionTypes = 24）
Set-ADUser svc-rc4only -Replace @{'msDS-SupportedEncryptionTypes'=24}
klist get HTTP/rc4app.bench.example.test
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4769} -MaxEvents 20

# Part A-4: 要求する側のコンピューター（ここでは BENCHDC01 自身のコンピューターアカウント）が RC4 のみを広告する
#   元の値をファイルに控えてから SupportedEncryptionTypes = 4 にし、再起動する
$kp = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters'
$hadKey = Test-Path $kp
if (-not $hadKey) { New-Item $kp -Force | Out-Null }
Set-Content "$env:TEMP\prevEt.txt" -Value "$hadKey|$((Get-ItemProperty $kp -Name SupportedEncryptionTypes -ErrorAction SilentlyContinue).SupportedEncryptionTypes)"
Set-ItemProperty $kp -Name SupportedEncryptionTypes -Type DWord -Value 4
Restart-Computer
#   再起動後に実行する
$kp = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters'
Get-ItemProperty $kp -Name SupportedEncryptionTypes
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4768} -MaxEvents 20
#   戻す：元の値へ戻し（値がなかった場合は削除し、キーも作った場合はキーごと削除し）、再起動する
$hadKey, $prevEt = (Get-Content "$env:TEMP\prevEt.txt") -split '\|', 2
if ($hadKey -ne 'True') { Remove-Item $kp }
elseif ([string]::IsNullOrEmpty($prevEt)) { Remove-ItemProperty $kp -Name SupportedEncryptionTypes }
else { Set-ItemProperty $kp -Name SupportedEncryptionTypes -Type DWord -Value ([int]$prevEt) }
Remove-Item "$env:TEMP\prevEt.txt"
Restart-Computer

# Part B: 全 FSMO を持つ DC で、パートナー DC（BENCHDC02）の停止中と稼働後に降格の前提を確認する（降格はしない）
#   -LocalAdministratorPassword は降格後のローカル管理者のパスワード。前提の確認だけなので、乱数で作って表示しない
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
netdom query fsmo | Select-Object -First 5
Test-ADDSDomainControllerUninstallation -LocalAdministratorPassword $pw -DemoteOperationMasterRole -Force   # BENCHDC02 の停止中と起動後に1回ずつ
Remove-Variable pw

# 後片付け：u-fin01 のセッションを閉じてから、試験用のアカウントを削除する
Remove-ADUser -Identity svc-rc4only -Confirm:$false
Remove-ADUser -Identity u-fin01 -Confirm:$false
```

<a id="ch76-screen-verify-73-34" name="ch76-screen-verify-73-34"></a>

![画面76-9 msDS-SupportedEncryptionTypes 切替時の 4769・4768 遷移とパートナー DC 停止・稼働時の降格前提確認](../images/captures/VERIFY-73-34.png)

**画面76-9**　msDS-SupportedEncryptionTypes 切替時の 4769・4768 遷移とパートナー DC 停止・稼働時の降格前提確認

[画面76-9](#ch76-screen-verify-73-34)では、Part A-1〜A-4 で Windows Server 2025 の KDC による RC4／AES 選択と拒否の挙動、Part B でパートナー DC の到達性による降格前提チェックの成否を並べて確認できます。画面76-9 の主要項目と読み方を次の表に示します。

| 区分 | 設定・前提 | 画面の観測値（赤枠・主要項目） | 読み方 |
| --- | --- | --- | --- |
| Part A-1（未設定） | `svc-rc4only` の `msDS-SupportedEncryptionTypes` をクリア | `KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96`、`4769` で `MSDS-SupportedEncryptionTypes: 0x0 (N/A)`、`Available Keys: RC4, AES128-SHA96, AES256-SHA96, AES128-SHA256, AES256-SHA384`、`Ticket Encryption Type: 0x12`、`Session Encryption Type: 0x12` | KB5073381 以降の更新を適用した KDC では、属性が未設定（`0x0 (N/A)`）であっても KDC の既定により AES-256（`0x12`）が選ばれる |
| Part A-2（RC4 固定） | `msDS-SupportedEncryptionTypes = 4` を明示 | `KerbTicket Encryption Type: RSADSI RC4-HMAC(NT)`、`4769` で `MSDS-SupportedEncryptionTypes: 0x4 (RC4)`、`Available Keys` は A-1 と同じく AES 鍵を含むが、`Ticket Encryption Type: 0x17`、`Session Encryption Type: 0x17` | AES 鍵を保持していても属性に `4` が明示されていると RC4（`0x17`）へ固定され、既定変更だけでは移行されない |
| Part A-3（AES 修正） | `msDS-SupportedEncryptionTypes = 24` へ変更 | `KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96`、`4769` で `MSDS-SupportedEncryptionTypes: 0x18 (AES128-SHA96, AES256-SHA96)`、`Ticket Encryption Type: 0x12`、`Session Encryption Type: 0x12` | 属性を `24`（`0x18`）へ直すと、直後の要求から即座に AES-256（`0x12`）へ切り替わる |
| Part A-4（要求側 RC4 専用） | 全 FSMO を持つ DC の `SupportedEncryptionTypes = 4`（再起動後） | `EventID 4768 (TGT request)`（`TargetUserName : benchdc01$`、`ServiceName : krbtgt/BENCH.EXAMPLE.TEST`）で `Status : 0xe`、`TicketEncryptionType : 0xffffffff`、`PreAuthEncryptionType : 0x2d` | RC4 のみを広告する要求元（ここでは DC 自身のコンピューターアカウント）は KDC と暗号化の種類が合致せず、`KDC_ERR_ETYPE_NOTSUPP`（`0xe`）で TGT 取得自体に失敗する |
| Part B（降格前提確認） | 全5つの FSMO 役割を持つ DC で `-DemoteOperationMasterRole` を実行 | パートナー DC の停止時は `Status : Error`（`Context : Test.VerifyDcPromoCore.DCPromo.General.50`）、パートナー DC の稼働後は `Status : Success`（`Context : Test.VerifyDcPromoCore.DCPromo.General.1`） | 最後の DC ではない降格では、複製と FSMO 転送を受けられるパートナー DC への到達性が前提条件として検証される |

<a id="ch76-observe-ntlm-operational-4030-4033" name="ch76-observe-ntlm-operational-4030-4033"></a>
<a id="ch76-observe-ntlm" name="ch76-observe-ntlm"></a>

### 4.5 段階2・4の確認：NTLM の利用を理由とともに確認する

名前ではなく IP アドレスで共有に接続すると、Windows クライアントは既定ではその接続先に Kerberos 認証を試みず、NTLM を選びます（[2.2.3節](#ch76-ledger-ntlm)・[3.2節](#ch76-ntlm-audit-events)、[第32章 4.4節](32-ntlm-authentication.md#ch32-observe-ip-ntlm)）。クライアント端末（`client01`）からメンバーサーバー（`srv01`）へ IP アドレスで接続して切断します。

```powershell
net use \\<srv01のIPアドレス>\IPC$
net use \\<srv01のIPアドレス>\IPC$ /delete
```

接続したあと、それぞれの端末でイベントビューアー（`eventvwr.msc`）を開き、`Applications and Services Logs` → `Microsoft` → `Windows` → `NTLM` → `Operational`（アプリケーションとサービス ログ → Microsoft → Windows → NTLM → Operational）を表示します。右ペインの `Filter Current Log...`（現在のログをフィルター）で、クライアントではイベント ID **`4020`**、サーバーではイベント ID **`4022`** を指定して絞り込みます。

<a id="ch76-screen-verify-62-07-a" name="ch76-screen-verify-62-07-a"></a>

![画面76-10a イベントビューアーで見たクライアントの Microsoft-Windows-NTLM/Operational ログ（イベント 4020）](../images/captures/VERIFY-73-07-a.png)

**画面76-10a**　イベントビューアーで見たクライアントの Microsoft-Windows-NTLM/Operational ログ（イベント 4020）

<a id="ch76-screen-verify-62-07-b" name="ch76-screen-verify-62-07-b"></a>

![画面76-10b イベントビューアーで見たサーバーの Microsoft-Windows-NTLM/Operational ログ（イベント 4022）](../images/captures/VERIFY-73-07-b.png)

**画面76-10b**　イベントビューアーで見たサーバーの Microsoft-Windows-NTLM/Operational ログ（イベント 4022）

[画面76-10a](#ch76-screen-verify-62-07-a)はクライアント側のイベント `4020` の表示例であり、同じダイアログを下へスクロールすると `Usage Id/Reason`（`Reason ID`）や `MIC Status` が続きます。IP アドレス接続の手順は第32章 4.4節、クライアント側イベント `4020` に `Reason ID: 7` が表示された出力例は[第32章 4.7節](32-ntlm-authentication.md#ch32-observe-signing)の画面32-7a にあります。[画面76-10b](#ch76-screen-verify-62-07-b)（サーバー側のイベント `4022`）とあわせ、主な項目と NTLM ブロック切り替えの前後変化を次の表に示します。

| イベント ID | 記録先 / ソース | タスク | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `4020` | クライアント / `Microsoft-Windows-NTLM` | `Auditing NTLM` | リモートリソースへ NTLM 認証を試行した記録（`Process Name: SYSTEM`、`Process PID: 0x4`、スクロール下の `Usage Id/Reason`（`Reason ID`）） | `Reason ID = 7` なら、宛先が IP アドレスだったため NTLM が選ばれた |
| `4022` | サーバー / `Microsoft-Windows-NTLM` | `Auditing NTLM` | リモートクライアントから NTLM 認証を受信した記録（`Process Name: SYSTEM`、`Process PID: 0x4`、クライアント IP・フラグ） | どの端末からどの保護レベル（NTLMv2・署名有無）で NTLM を受けたか |

| 接続方式・NTLM ブロック設定（前後比較） | クライアント（`4020`）とサーバー（`4022`）の動作 |
|---|---|
| **IP アドレス接続（対策前・ブロック OFF）** | NTLM で認証が成功し、`4020`（`Reason ID = 7`）と `4022` が記録される |
| **DNS 名（FQDN）接続へ修正後** | Kerberos に切り替わり、同じ共有アクセスで `4020`・`4022` は0件になる |
| **SMB クライアント NTLM ブロック ON** | IP アドレスなどの NTLM 接続をクライアント側で拒否する（例外サーバーのみ `Block NTLM Server Exception List` で一時許可） |

Windows Server 2025 で `Set-SmbClientConfiguration -BlockNTLM $true` を有効化した際の IP 接続拒否（`System error 1937`）、FQDN 接続の成功、および `BlockNTLMServerExceptionList` による例外サーバー許可の実機確認は、[第32章 4.8節](32-ntlm-authentication.md#ch32-observe-smb-block)にあります。

あわせて DC 側でも、`Microsoft-Windows-NTLM/Operational` チャネルが有効であることと、[Netlogon セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)経由で検証した NTLM 拡張監査イベント（`4030`〜`4033`）をイベントビューアーまたは PowerShell で確かめます[[26]](#ch76-ref-26)。イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` で共通して使える XPath 1.0 式は次のとおりです。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[(EventID>=4030 and EventID<=4033)]]
```

```powershell
Get-WinEvent -ListLog 'Microsoft-Windows-NTLM/Operational' | Select-Object LogName,IsEnabled,RecordCount | Format-List
Get-WinEvent -LogName 'Microsoft-Windows-NTLM/Operational' -FilterXPath "*[System[(EventID>=4030 and EventID<=4033)]]" -MaxEvents 6 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,ProviderName -AutoSize
```

<a id="ch76-screen-verify-62-24" name="ch76-screen-verify-62-24"></a>

![画面76-11a イベントビューアーで見た DC の Microsoft-Windows-NTLM/Operational（4031・4032）一覧](../images/captures/VERIFY-73-24.png)

**画面76-11a**　イベントビューアーで見た DC の `Microsoft-Windows-NTLM/Operational`（4031・4032）一覧

<a id="ch76-screen-verify-62-24-prop" name="ch76-screen-verify-62-24-prop"></a>

![画面76-11b イベントビューアーで見た NTLM 拡張監査イベント 4032 のプロパティ（全般タブ）](../images/captures/VERIFY-73-24-prop.png)

**画面76-11b**　イベントビューアーで見た NTLM 拡張監査イベント 4032 のプロパティ（全般タブ）

[画面76-11a](#ch76-screen-verify-62-24)では、DC の `Microsoft-Windows-NTLM/Operational` にメンバーサーバーからの NTLM 検証に対応する `4032` や `4031` が `Microsoft-Windows-Security-Netlogon` プロバイダーから記録されており、[画面76-11b](#ch76-screen-verify-62-24-prop)ではイベント `4032` の［全般］タブで詳細な検証情報を確認できます。メンバーサーバー側のログを直接集められない環境でも、DC 側の `4030`〜`4033` からドメイン内の NTLM 利用を把握できます[[26]](#ch76-ref-26)。

MDI を使う環境では、高度な検索で NTLM の利用を送り元と宛先で集計します。`Protocol` に入る具体的な値の綴りは環境で確認する必要があるため（[3.1節](#ch76-hunting-tables)）、先に値の種類を一覧表示し、得られた綴りで2つ目の問い合わせを絞ります。

```kusto
IdentityLogonEvents
| where Timestamp > ago(30d)
| summarize Count = count() by Protocol

IdentityLogonEvents
| where Timestamp > ago(30d)
| where Protocol =~ "Ntlm"
| summarize Count = count(), LastSeen = max(Timestamp) by DeviceName, DestinationDeviceName, AccountName
| order by Count desc
```

2つ目の結果の各行が、一覧に載せる NTLM の行の候補です。このクエリは先に直近30日に限定しているため、`LastSeen` がその期間より古い行は返りません。期間内の0件を確認段階の判定に使うには、収集が正常であること、必要な端末と利用周期をその期間が覆うことを別に確かめます（[2.2.1節](#ch76-ledger-row)）。

<a id="ch76-screen-verify-62-08" name="ch76-screen-verify-62-08"></a>

![画面76-12 高度な検索で IdentityLogonEvents の NTLM 認証を送り元・宛先・アカウント別に集計した結果](../images/captures/VERIFY-73-08.png)

**画面76-12**　高度な検索で IdentityLogonEvents の NTLM 認証を送り元・宛先・アカウント別に集計した結果

1つ目のクエリを実行すると、`Protocol` には `Ldap`、`Ntlm`、`Kerberos` の綴りが入ることが分かります。これを使って `Protocol =~ "Ntlm"` で集計した[画面76-12](#ch76-screen-verify-62-08)では、52件の組が `DeviceName`（送り元）、`DestinationDeviceName`（宛先 DC）、`AccountName`、`Count`、`LastSeen` の順に表示されています。依存一覧の各行へそのまま転記でき、是正後に `LastSeen` が更新されなくなったことを確認して NTLM 関連の確認段階を完了します。

<a id="ch76-observe-ldap-events" name="ch76-observe-ldap-events"></a>

### 4.6 段階2・4・5の確認：LDAP 署名とチャネルバインディングの記録を確認する

DC のイベントビューアー（`eventvwr.msc`）で `Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service）を開きます。右ペインの `Filter Current Log...`（現在のログをフィルター）でイベント ID **`2888`** を指定し、署名が必須でないときは **`2887`**、送り元ごとに追うときは **`2889`** を加えます（[2.2.4節](#ch76-ledger-ldap-bind)・[3.3節](#ch76-ldap-audit-events)）。送り元ごとの `2889` を記録するには、変更前の値を控えたうえで `16 LDAP Interface Events` を一時的に `2` に上げ、調べ終えたら必ず元の値へ戻してください。

```powershell
$diagPath = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics'
$prev = (Get-ItemProperty -Path $diagPath -Name '16 LDAP Interface Events').'16 LDAP Interface Events'
Set-ItemProperty -Path $diagPath -Name '16 LDAP Interface Events' -Value 2
```

元の値へ戻すコードは次のとおりです。

```powershell
Set-ItemProperty -Path $diagPath -Name '16 LDAP Interface Events' -Value $prev
```

<a id="ch76-screen-verify-62-09" name="ch76-screen-verify-62-09"></a>

![画面76-13 イベントビューアーで見た Directory Service ログ（イベント 2888：平文・未署名 LDAP バインド拒否集計）](../images/captures/VERIFY-73-09.png)

**画面76-13**　イベントビューアーで見た Directory Service ログ（イベント 2888：平文・未署名 LDAP バインド拒否集計）

[画面76-13](#ch76-screen-verify-62-09)は、DC のイベントビューアーでイベント `2888` を絞り込んだ画面です。実イベントの内容と、LDAP 署名・CBT 切り替えの前後変化を次の表に示します。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Directory Service` / `Microsoft-Windows-ActiveDirectory_DomainService` | AD DS の運用・LDAP 保護ログ |
| イベント ID / レベル / タスク | `2888` / `Information` / `LDAP Interface` | 過去24時間に拒否した未署名 SASL バインドや平文単純バインドの件数集計 |
| 診断レベル `2` 時の追加記録 | イベント `2889`（送信元 IP・アカウント） | `2887`・`2888` が1件以上あるときは `16 LDAP Interface Events = 2` にして `2889` で送り元を特定し、終了後に `0` へ戻す |

| 切り替えの設定（OFF vs ON） | 未署名・CBT 未対応バインドに対する動作 | 確認するイベント |
|---|---|---|
| LDAP 署名任意（OFF）→ 必須（ON） | 受け入れていた未署名・平文バインドを拒否する | OFF 時は `2887`（受入集計）、ON 時は `2888`（拒否集計）へ切り替わる |
| `LdapEnforceChannelBinding`：`0`（Never）→ `1`（When supported）→ `2`（Always） | TLS 上の SASL バインドで CBT 検証を段階的に強制する | `0` では `3040`、`1` 以上＋診断レベル `2` では `3039`・`3074`・`3075` で未対応元を特定する |

Windows Server 2025 DC で `LDAPServerEnforceIntegrity` と `LDAPServerIntegrity`（`1` と `2`）を切り替えたときの平文シンプルバインドの拒否・許可と、受け入れ後に記録されるイベント `2889`（`binding type 1`）の実機比較は[第18章 4.7.2節](18-ldap-security.md#ch18-screen-verify-18-19)で確認できます。

LDAPS の bind は MDI に記録されないので、対象の DC 上で CBT のポリシー値と Directory Service ログのイベントを確認します。

```powershell
# dc01 上の管理者 PowerShell で実行する
Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' -Name LdapEnforceChannelBinding -ErrorAction SilentlyContinue
$cbtAll = @(Get-WinEvent -FilterHashtable @{LogName='Directory Service'; Id=3039,3040,3074,3075} -ErrorAction SilentlyContinue)
$cbtAll | Select-Object -First 10 | Format-List TimeCreated, Id, Message
"CBT events (3039/3040/3074/3075) count: $($cbtAll.Count)"
```

値がないときは、OS の既定が使われます。3040 は保護されない LDAPS の bind が「何件あったか」を、3075 は CBT を送らなかったのが「どこからか」を示します[[25]](#ch76-ref-25)。

<a id="ch76-screen-verify-62-10" name="ch76-screen-verify-62-10"></a>

![画面76-14 LdapEnforceChannelBinding の設定値と CBT 関連イベント 3039・3040・3074・3075 の照会結果](../images/captures/VERIFY-73-10.png)

**画面76-14**　LdapEnforceChannelBinding の設定値と CBT 関連イベント 3039・3040・3074・3075 の照会結果

ドメインコントローラーで確認すると、[画面76-14](#ch76-screen-verify-62-10)のように `LdapEnforceChannelBinding` は未設定（OS 既定）、`3039`・`3040`・`3074`・`3075` の件数は0です。ただし、この0件だけで未対応クライアントがいないとは判断できません。`3040` は `Never` 時の集計であり、ポリシーを `1`（When supported）以上・`16 LDAP Interface Events` を `2` にして `3074`・`3075` を観測してから強制（`2`＝Always）へ切り替えます[[25]](#ch76-ref-25)（[第18章 2.8節](18-ldap-security.md#ch18-policy-rollout)）。

<a id="ch76-observe-ldap-hunting" name="ch76-observe-ldap-hunting"></a>

### 4.7 段階2の確認：LDAP の平文の bind と検索を高度な検索で確認する

高度な検索（[2.2.4節](#ch76-ledger-ldap-bind)・[2.2.5節](#ch76-ledger-ldap-search)・[3.1節](#ch76-hunting-tables)）では、平文の bind は `LogonType` が「LDAP Cleartext」の行で[[15]](#ch76-ref-15)、検索は IdentityQueryEvents の行で取得できます[[16]](#ch76-ref-16)。次の2つの問い合わせで、送り元ごとに集計します。

```kusto
IdentityLogonEvents
| where Timestamp > ago(30d)
| where LogonType =~ "LDAP Cleartext"
| summarize Count = count(), LastSeen = max(Timestamp) by DeviceName, AccountName, DestinationDeviceName
| order by Count desc

IdentityQueryEvents
| where Timestamp > ago(7d)
| summarize Count = count(), LastSeen = max(Timestamp) by DeviceName, QueryType, Protocol
| order by Count desc
```

1つ目の結果は、2889 と同じ事実を MDI の側から見たものです。2つ目の結果の `DeviceName` は検索の送り元のサーバーで、そこで動くアプリケーションを依存一覧の所有者の欄と結び付けます。

<a id="ch76-screen-verify-62-11" name="ch76-screen-verify-62-11"></a>

![画面76-15 高度な検索で IdentityLogonEvents から LDAP Cleartext の平文バインドを照会した結果](../images/captures/VERIFY-73-11.png)

**画面76-15**　高度な検索で IdentityLogonEvents から LDAP Cleartext の平文バインドを照会した結果

[画面76-15](#ch76-screen-verify-62-11)は、`LogonType =~ "LDAP Cleartext"` で直近30日を集計した結果で、`0 items`（該当なし）となっています。平文の単純バインドが存在する環境では、DC のイベント 2889 と同じ送り元・アカウントがここにも現れます。一方で、暗号化された LDAPS のバインドは MDI のセンサーが中身を記録できないため、LDAPS 上の CBT 未対応は[画面76-14](#ch76-screen-verify-62-10)の DC イベント（3040・3075）で補います。

検索の集計では、`QueryType` の値（`AllUsers`、`AllComputers`、`Ns`、`Srv` など）から、どの端末やサーバーがどの種類の問い合わせを出しているかが分かります[[16]](#ch76-ref-16)。

<a id="ch76-screen-verify-62-12" name="ch76-screen-verify-62-12"></a>

![画面76-16 高度な検索で IdentityQueryEvents を送り元・検索種別・プロトコル別に集計した結果](../images/captures/VERIFY-73-12.png)

**画面76-16**　高度な検索で IdentityQueryEvents を送り元・検索種別・プロトコル別に集計した結果

[画面76-16](#ch76-screen-verify-62-12)では、`IdentityQueryEvents` を7日間で集計した14件が表示されており、`Protocol` が `Dns` の `Ns`・`Srv` 問い合わせに加えて、`Protocol` が `Ldap` の `AllComputers` や `AllUsers` の列挙が記録されています。`DeviceName` が判明したサーバー上で実際にどのプロセスが LDAP 接続を発行しているかは、同じ Defender ポータルの `DeviceNetworkEvents`（宛先ポート 389／636）や、DC 側のイベント 1644（[第69章 3.2節](69-performance-resource-consumption.md#ch69-ldap-event-1644)）と突き合わせて特定します。

<a id="ch76-observe-dns" name="ch76-observe-dns"></a>

### 4.8 段階2・6の確認：DNS の動的更新の送り元を確認する

DNS サーバーを兼ねる DC でイベントビューアー（`eventvwr.msc`）を開き、`Applications and Services Logs` → `Microsoft` → `Windows` → `DNSServer` → `Audit`（アプリケーションとサービス ログ → Microsoft → Windows → DNSServer → Audit）を表示します。右ペインのフィルターでイベント ID **`519, 520`**（[2.2.6節](#ch76-ledger-dns)）を指定します。イベントビューアーの XML フィルターと PowerShell の `Get-WinEvent -FilterXPath` で共通して使える XPath 1.0 式は次のとおりです。

```xml
*[System[(EventID=519 or EventID=520)]]
```

```powershell
# DNS サーバーを兼ねる DC（dc01）上で実行する
Get-WinEvent -LogName 'Microsoft-Windows-DNSServer/Audit' -FilterXPath "*[System[(EventID=519 or EventID=520)]]" -MaxEvents 4 -ErrorAction SilentlyContinue |
  Select-Object TimeCreated, Id, @{n='Message';e={($_.Message -split "`r?`n")[0]}} | Format-List
```

519 と 520 の送り元の IP アドレスは、DC の DNS に名前を登録している機器です。これらの機器は、DC を外す前に、別の DNS へ登録先を移す必要があります。問い合わせの送り元は Audit ログには残らないので、分析ログ（`Microsoft-Windows-DNSServer/Analytical`）を一時的に有効にして調べ、終わったら無効へ戻します[[35]](#ch76-ref-35)。

<a id="ch76-screen-verify-62-13" name="ch76-screen-verify-62-13"></a>

![画面76-17a イベントビューアーで見た DNS サーバー Audit ログの動的更新イベント 519・520 一覧](../images/captures/VERIFY-73-13.png)

**画面76-17a**　イベントビューアーで見た DNS サーバー Audit ログの動的更新イベント 519・520 一覧

<a id="ch76-screen-verify-62-13-prop" name="ch76-screen-verify-62-13-prop"></a>

![画面76-17b イベントビューアーで見た DNS 動的更新イベント 519 のプロパティ（全般タブ）](../images/captures/VERIFY-73-13-prop.png)

**画面76-17b**　イベントビューアーで見た DNS 動的更新イベント 519 のプロパティ（全般タブ）

[画面76-17a](#ch76-screen-verify-62-13)はイベントビューアーで `Microsoft-Windows-DNSServer/Audit` ログの動的更新の作成イベント `519` と削除イベント `520` を絞り込んだ一覧、[画面76-17b](#ch76-screen-verify-62-13-prop)はイベント `519` の［イベントのプロパティ］（［全般］タブ）です。メッセージに、対象レコード名、ゾーン名、更新元 IP アドレス（`via dynamic update from IP Address ...`）が含まれます。`DNSServer/Audit` と `DNSServer/Analytical` の役割の違いは次のとおりです。

| ログ / イベント ID | 既定の状態 | 記録される内容 | DC を外す前の使い方 |
|---|---|---|---|
| `DNSServer/Audit`（`519` 作成・`520` 削除） | 既定で有効（ON） | 対象ゾーン、レコード名、更新元 IP（`dynamic update from IP Address ...`） | 動的更新を送っている端末・サーバーを一覧へ洗い出す |
| `DNSServer/Analytical`（`257` など） | 既定で無効（OFF） | 名前解決の問い合わせ元 IP とクエリ名 | 調査時だけ ON にして DNS 参照元を特定し、調査後に OFF へ戻す |


<a id="ch76-observe-gpo" name="ch76-observe-gpo"></a>

### 4.9 段階2・4の確認：GPO の設定を Intune へ移せるかを確認する

GPO のレポートを XML で一時フォルダー（`$env:TEMP\GpoAnalytics`）へ保存し、Intune 管理センターの `Devices` → `Manage devices` → `Group Policy analytics`（[2.2.7節](#ch76-ledger-gpo)）に取り込みます[[65]](#ch76-ref-65)。

```powershell
New-Item -ItemType Directory -Path "$env:TEMP\GpoAnalytics" -Force | Out-Null
Get-GPOReport -Name 'Default Domain Policy' -ReportType Xml -Path "$env:TEMP\GpoAnalytics\DefaultDomainPolicy.xml" -Server dc01
```

Intune 管理センターへの取り込みを終えたら、一時フォルダーを削除してください。

```powershell
Remove-Item -Path "$env:TEMP\GpoAnalytics" -Recurse -Force
```

取り込んだ GPO の `MDM support` の割合と、設定ごとの判定を見ます。「Not supported」の設定は、Intune で同じ目的を別の方法で満たすか、要件を見直す行として一覧に残します。

<a id="ch76-screen-verify-62-14-a" name="ch76-screen-verify-62-14-a"></a>

![画面76-18a Intune の Group Policy analytics へ Default Domain Policy を取り込んだ一覧画面](../images/captures/VERIFY-73-14-a.png)

**画面76-18a**　Intune の Group Policy analytics へ Default Domain Policy を取り込んだ一覧画面

<a id="ch76-screen-verify-62-14-b" name="ch76-screen-verify-62-14-b"></a>

![画面76-18b Default Domain Policy に含まれる14設定の MDM 対応可否と CSP マッピング一覧](../images/captures/VERIFY-73-14-b.png)

**画面76-18b**　Default Domain Policy に含まれる14設定の MDM 対応可否と CSP マッピング一覧

ドメインコントローラーからエクスポートした `DefaultDomainPolicy.xml` を取り込むと、[画面76-18a](#ch76-screen-verify-62-14-a)のように `Group policy name` に `Default Domain Policy`、`Active directory target` に `Default Domain Policy`、`MDM support` に `28%` と表示されます（右側の列へスクロールすると `Targeted in AD` の有無や最終取り込み日時も確認できます）。

割合の `28%` を開いた[画面76-18b](#ch76-screen-verify-62-14-b)には全14設定の内訳が並びます。`MaximumPasswordAge`・`MinimumPasswordAge`・`MinimumPasswordLength`・`PasswordHistorySize` の4設定が `MDM support: Yes`（`CSP name` 列は `Policy` で、`Policy` CSP の `DeviceLock` 領域 `./Device/Vendor/MSFT/Policy/Config/DeviceLock/...` へ対応）です。ただし、同領域の `DevicePasswordExpiration` など一部の項目には、`MDMWinsOverGP` に対応しないという個別の制限があります。一方、`MaxTicketAge` や `MaxClockSkew` など AD の Kerberos チケットやドメイン固有の10設定は `MDM support: No` と判定されています。

英語以外の設定を含む GPO では `MDM support` の割合が正確にならない既知の問題があり、古い GPO をそのまま機械的に移すのではなく、現行の要件から Intune の構成ポリシーを作り直す方針が勧められています[[65]](#ch76-ref-65)。分析後に不要な取り込み行を残さない場合は、行の右端メニューから `Delete` で削除できます。

<a id="ch76-observe-ws2025-member-join-state" name="ch76-observe-ws2025-member-join-state"></a>
<a id="ch76-observe-azure-arc-agent-state" name="ch76-observe-azure-arc-agent-state"></a>
<a id="ch76-observe-devices" name="ch76-observe-devices"></a>

### 4.10 段階2・3・4の確認：コンピューターアカウントと端末・サーバーの参加状態を確認する

ドメインコントローラー（または管理端末）の PowerShell で、使われていないコンピューターアカウントと使われているアカウント（[2.2.8節](#ch76-ledger-computers)・[2.4.3節](#ch76-gates-devices)）を分けます。

```powershell
Search-ADAccount -AccountInactive -ComputersOnly -TimeSpan 90.00:00:00 -Server dc01 |
  Select-Object Name, LastLogonDate, DistinguishedName | Format-Table -AutoSize

Get-ADComputer -Filter 'Enabled -eq $true' -Properties LastLogonDate, OperatingSystem -Server dc01 |
  Select-Object Name, OperatingSystem, LastLogonDate | Sort-Object LastLogonDate | Format-Table -AutoSize
```

1つ目の結果は、90日のあいだログオンの記録がないアカウントです。`LastLogonDate` はおおよその値なので、外す前に MDI の記録などでも確かめます。2つ目の結果のうち、最近ログオンしている端末が、端末の確認段階で数える行です。

<a id="ch76-screen-verify-62-15" name="ch76-screen-verify-62-15"></a>

![画面76-19 90日間非アクティブなコンピューターの照会と有効なコンピューターの LastLogonDate 一覧](../images/captures/VERIFY-73-15.png)

**画面76-19**　90日間非アクティブなコンピューターの照会と有効なコンピューターの LastLogonDate 一覧

ドメインコントローラーで2つのコマンドを実行すると、[画面76-19](#ch76-screen-verify-62-15)のように表示されます。90日間非アクティブなコンピューターの照会は0件で、`Get-ADComputer` の結果には有効なコンピューター17台（DC・メンバーサーバーの Windows Server が12台、Windows 10／11 のクライアント端末が5台）が `LastLogonDate` の古い順に並んでいます。端末の確認段階（2.4.3節）では `OperatingSystem` 列からクライアント端末を抽出し、メンバーサーバーはサーバー管理・アプリの依存一覧として別に扱います。`LastLogonDate` は複製される `lastLogonTimestamp` から計算されるため、最大約14日のずれがあり、削除や棚卸しの確定前には MDI や各 DC の最新ログオンと突き合わせます（[第3章 3.4.4節](03-data-store.md#ch03-quotas-and-operational-attributes-893016c)）。

クライアント端末で `dsregcmd /status` を実行し、参加の種類と PRT を確かめます。

```powershell
dsregcmd /status | Select-String -Pattern 'Device State|AzureAdJoined|EnterpriseJoined|DomainJoined|DomainName|SSO State|AzureAdPrt|OnPremTgt|CloudTgt'
```

「Device State」の `DomainJoined` が YES の端末は、AD DS のコンピューターアカウントを持ち、GPO とコンピューターアカウントの認証への依存が残ります。`AzureAdJoined` だけが YES の端末は Entra join で、「SSO State」の `AzureAdPrt` と `OnPremTgt` で、クラウドとオンプレミスへのシングルサインオンの状態が分かります（[第73章 3.2節](73-hybrid-identity-entra-connect.md#ch73-hybrid-diagnostics)）。

<a id="ch76-screen-verify-62-16" name="ch76-screen-verify-62-16"></a>

![画面76-20 クライアント端末の dsregcmd /status による参加状態と SSO 状態の確認](../images/captures/VERIFY-73-16.png)

**画面76-20**　クライアント端末の dsregcmd /status による参加状態と SSO 状態の確認

クライアント端末で `dsregcmd /status` の `Device State` と `SSO State` を抜き出した[画面76-20](#ch76-screen-verify-62-16)では、`AzureAdJoined : NO`、`DomainJoined : YES`、`AzureAdPrt : NO` となっています。オンプレミス AD のみに参加しており、Entra join へ移行する前の段階（GPO とコンピューターアカウントの認証への依存が残る状態）であることが一目で分かります。

Windows Server 2025 のメンバーサーバーでも同様に、OS ビルド、`dsregcmd /status` の参加状態、`Microsoft-Windows-User Device Registration/Admin` ログを確認します[[62]](#ch76-ref-62)。あわせて、GPO 管理の移行先となる Azure Arc Connected Machine エージェント（`himds` サービスと `azcmagent`）の導入状態も確かめます[[5]](#ch76-ref-5)。

```powershell
(Get-CimInstance Win32_OperatingSystem) | Select-Object Caption,Version,BuildNumber | Format-List
dsregcmd /status | Select-String -Pattern 'AzureAdJoined|EnterpriseJoined|DomainJoined|DomainName|TenantName' | Select-Object -First 10
Get-WinEvent -ListLog 'Microsoft-Windows-User Device Registration/Admin' | Select-Object LogName,IsEnabled,RecordCount | Format-Table -AutoSize

$svc=Get-Service himds -ErrorAction SilentlyContinue; $cmd=Get-Command azcmagent -ErrorAction SilentlyContinue; [pscustomobject]@{ HimdsService=if($svc){$svc.Status}else{'Not installed'}; AzcmagentInstalled=($null -ne $cmd) } | Format-List
if ($cmd) { azcmagent show | Select-String -Pattern 'Agent Status|Agent Version|Cloud|Status' | Select-Object -First 8 } else { 'Azure Arc Connected Machine agent is not configured on this server.' }
```

<a id="ch76-screen-verify-62-25" name="ch76-screen-verify-62-25"></a>

![画面76-21 メンバーサーバーの OS 版数・dsregcmd 参加状態・User Device Registration/Admin ログ状態](../images/captures/VERIFY-73-25.png)

**画面76-21**　メンバーサーバーの OS 版数・dsregcmd 参加状態・User Device Registration/Admin ログ状態

<a id="ch76-screen-verify-62-26" name="ch76-screen-verify-62-26"></a>

![画面76-22 メンバーサーバーにおける himds サービスおよび azcmagent コマンド導入有無の確認](../images/captures/VERIFY-73-26.png)

**画面76-22**　メンバーサーバーにおける himds サービスおよび azcmagent コマンド導入有無の確認

[画面76-21](#ch76-screen-verify-62-25)では、`Windows Server 2025 Datacenter`（ビルド `26100`）のサーバーが `DomainJoined : YES`・`AzureAdJoined : NO` であり、`User Device Registration/Admin` ログも有効（`316` 件）であることが確認できます。続く[画面76-22](#ch76-screen-verify-62-26)では `HimdsService : Not installed`・`AzcmagentInstalled : False` となっており、サーバー管理を GPO から Azure Update Manager や Azure Machine Configuration へ移す前の段階であることが判別できます[[5]](#ch76-ref-5)。

<a id="ch76-observe-service-accounts" name="ch76-observe-service-accounts"></a>

### 4.11 段階2・5の確認：サービスアカウントと接続先を確認する

Defender ポータルの `Identities` → `Service Accounts` で、サービスアカウントの一覧と、1つのアカウントの `Connections`（[2.2.9節](#ch76-ledger-service-accounts)・[2.5.2節](#ch76-gates-retirement)）を開きます[[11]](#ch76-ref-11)。Connections の行は、依存一覧の欄（送り元、宛先、プロトコル、件数、最後に見た時刻）へそのまま転記できます。

<a id="ch76-screen-verify-62-17" name="ch76-screen-verify-62-17"></a>

![画面76-23 Defender ポータルの Active Directory service accounts 一覧画面と分類・フィルタ構成](../images/captures/VERIFY-73-17.png)

**画面76-23**　Defender ポータルの Active Directory service accounts 一覧画面と分類・フィルタ構成

「Active Directory service accounts」を開いた[画面76-23](#ch76-screen-verify-62-17)では、`Total`、`Service account type`（`Managed`／`User`）、`Critical`、`Risky identities` の集計カードが表示され、一覧の表には `Display name`、`Domain`、`SID`、`Type`、`Auth protocol` などの列と絞り込み条件が用意されています。この画面では該当するアカウントがないため `Total 0` ですが、分類されたアカウントがある環境では一覧から対象を開くと「Connections」タブに直近180日の接続件数（`Count`）と最終確認時刻（`Last seen`）が表示されます[[11]](#ch76-ref-11)。`Last seen` が観測期間より古いアカウントは、先に無効化して影響がないことを確かめてから削除します。

MDI がない環境では、ドメインコントローラー（または管理端末）の PowerShell で、SPN を持つユーザーアカウントと管理されたサービスアカウントを AD DS から一覧にして候補を作ります。

```powershell
Get-ADUser -Filter 'ServicePrincipalName -like "*"' -Properties ServicePrincipalName, PasswordNeverExpires, LastLogonDate -Server dc01 |
  Where-Object SamAccountName -ne 'krbtgt' |
  Select-Object Name, @{n='SPN';e={$_.ServicePrincipalName -join '; '}}, PasswordNeverExpires, LastLogonDate |
  Format-Table -AutoSize -Wrap

Get-ADServiceAccount -Filter * -Properties LastLogonDate -Server dc01 |
  Select-Object Name, ObjectClass, LastLogonDate | Format-Table -AutoSize
```

この一覧は候補で、実際の接続先は 4769 や MDI で確かめます。`PasswordNeverExpires` が True のユーザーアカウントは、MDI がサービスアカウントと見なす条件にも合います[[11]](#ch76-ref-11)。

<a id="ch76-screen-verify-62-18" name="ch76-screen-verify-62-18"></a>

![画面76-24 SPN を持つユーザー アカウントと管理されたサービス アカウントの照会結果](../images/captures/VERIFY-73-18.png)

**画面76-24**　SPN を持つユーザー アカウントと管理されたサービス アカウントの照会結果

ドメインコントローラーで実行した[画面76-24](#ch76-screen-verify-62-18)では、SPN（`HTTP/app01...`）と `PasswordNeverExpires : True` を持つユーザーアカウント `svc-app01` が一覧され、`Get-ADServiceAccount` の結果は0件です。ここで挙がったアカウントは依存一覧の候補であり、実際にどのクライアントから接続されているかは 4769 や MDI のサービスアカウント一覧と突き合わせて確認します。

<a id="ch76-observe-adfs" name="ch76-observe-adfs"></a>

### 4.12 段階2・4の確認：AD FS のアプリの利用状況を確認する

AD FS と Microsoft Entra Connect Health for AD FS を導入している環境では、Entra 管理センターの `Usage & Insights` → `AD FS application migration` で、AD FS のアプリの一覧（[2.2.10節](#ch76-ledger-federation)・[2.4.2節](#ch76-gates-federation)）を開きます。一覧は直近30日にサインインがあったアプリだけを示し、Microsoft の証明書利用者信頼は表示されません[[50]](#ch76-ref-50)。30日より長い周期で使うアプリが残っていないかを突き合わせるため、AD FS サーバー上で PowerShell により証明書利用者信頼の一覧を取得して照合します。移行ウィザードの対象は SAML アプリケーションに限られます[[50]](#ch76-ref-50)。

```powershell
# AD FS サーバー上で有効な証明書利用者信頼の一覧を取得する
Get-AdfsRelyingPartyTrust |
  Select-Object Name, Identifier, Enabled, ProtocolProfile |
  Format-Table -AutoSize
```

<a id="ch76-diagnosis" name="ch76-diagnosis"></a>

### 4.13 段階5の確認：設定を切り替えた後に失敗したときの調べ方

設定を切り替えた後に認証やアクセスが失敗したら、直前に完了させた確認段階から疑います。次の順に調べると、原因を変更項目に結び付けやすくなります。

1. [3.8節](#ch76-values)の表と変更の記録で、失敗が始まった時刻の前に完了させた確認段階と、期限で既定が変わった項目を挙げます。
2. その項目の拒否の記録を探します[[24]](#ch76-ref-24)[[25]](#ch76-ref-25)[[27]](#ch76-ref-27)[[28]](#ch76-ref-28)[[32]](#ch76-ref-32)[[33]](#ch76-ref-33)。
   - LDAP 署名：`2888`
   - CBT：`3039`
   - RC4：Kdcsvc の `203`・`204`・`208`・`209` と、4769 の失敗の `0xE`（`KDC_ERR_ETYPE_NOTSUPP`）
   - NTLMv1：`4025`
   - NTLM 署名：`4023`（第2段階の拒否は `SEC_E_UNSUPPORTED_FUNCTION`、`0x80090302`）
3. Private Access の強制が関わる場合は、DC のイベントビューアーを開きます。`Applications and Services Logs` → `Microsoft` → `Windows` → `Private Access Sensor`（アプリケーションとサービス ログ → Microsoft → Windows → Private Access Sensor）のログで拒否の有無を確認します[[56]](#ch76-ref-56)。
4. 同期が関わるなら、Connect Sync の Application ログの `6956` と、Cloud Sync のプロビジョニングのログの「Skipped」を見て、SOA を変換したオブジェクトかを確かめます[[40]](#ch76-ref-40)[[43]](#ch76-ref-43)。
5. 原因の確認段階が分かったら、[2.4.4節](#ch76-gates-protocols)の表の戻し方で、影響を受けた対象に限って戻し、依存の一覧に行を足します。

移行の設定変更と関係のない失敗は、[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)の手順で、名前解決、DC の探索、認証の順に層を下から調べます。

<a id="ch76-observe-mdi-portal-hunting" name="ch76-observe-mdi-portal-hunting"></a>
<a id="ch76-screen-verify-62-31" name="ch76-screen-verify-62-31"></a>
<a id="ch76-observe-appnc-replica-locations" name="ch76-observe-appnc-replica-locations"></a>
<a id="ch76-observe-dc-retirement" name="ch76-observe-dc-retirement"></a>

### 4.14 段階6の確認：外す DC に残る利用と降格の前提を確認する

外そうとする2台目の DC を宛先とする認証と検索（[2.6.1節](#ch76-retire-dc-one)・[2.6.2節](#ch76-retire-dc-last)）を、高度な検索でまとめて数えます。`DestinationDeviceName` に入る名前の形は、結果で確かめてから絞り込みます。

```kusto
let target = dynamic(["dc02", "dc02.ad.example.com"]);
union
  (IdentityLogonEvents | where Timestamp > ago(30d) | where tolower(DestinationDeviceName) in (target) | extend Kind = "Logon"),
  (IdentityQueryEvents | where Timestamp > ago(30d) | where tolower(DestinationDeviceName) in (target) | extend Kind = "Query")
| summarize Count = count(), LastSeen = max(Timestamp) by Kind, Protocol, DeviceName
| order by Count desc
```

この問い合わせが0件でも、利用がないとは限りません。保持期間より前の利用、MDI に記録されない LDAPS の bind、DNS の問い合わせは、結果に含まれないからです（2.6.1節）。

<a id="ch76-screen-verify-62-20" name="ch76-screen-verify-62-20"></a>

![画面76-25 高度な検索で2台目の DC 宛ての認証と検索を種類・プロトコル・送り元別に集計した結果](../images/captures/VERIFY-73-20.png)

**画面76-25**　高度な検索で2台目の DC 宛ての認証と検索を種類・プロトコル・送り元別に集計した結果

2台目の DC を対象に `IdentityLogonEvents` と `IdentityQueryEvents` を統合して集計した[画面76-25](#ch76-screen-verify-62-20)では、10件の組が返っています。メンバーサーバーやクライアントからの `Logon / Ldap`（上位は139件、134件、37件）、`Query / Dns`（18件）、`Logon / Ntlm`（6件）、`Logon / Kerberos`（2件）が `LastSeen` 付きで一覧されています。`DestinationDeviceName` には小文字の FQDN が入るため、`tolower()` で揃えて抽出する形です。降格の前にはこの集計が観測期間を通じて0件になっていることに加え、保持期間より長い周期の処理や MDI に記録されない LDAPS・DNS 問い合わせが残っていないことも別に確かめます。

DC の役割と、降格の前提の検査は、次のコマンドで確かめます。`Test-ADDSDomainControllerUninstallation` は降格をせず、前提だけを検査します[[38]](#ch76-ref-38)。

```powershell
Get-ADDomainController -Identity dc02 -Server dc01 |
  Select-Object Name, IsGlobalCatalog, OperationMasterRoles, Site | Format-Table -AutoSize

# dc02 で実行する。降格はしない。-LocalAdministratorPassword は前提の確認だけに使うので、乱数で作り、表示しない
Invoke-Command -ComputerName dc02 -ScriptBlock { $b=New-Object byte[] 18; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $pw=ConvertTo-SecureString ("Dm9!"+([Convert]::ToBase64String($b) -replace "[+/=]","Z").Substring(0,16)) -AsPlainText -Force; Test-ADDSDomainControllerUninstallation -LocalAdministratorPassword $pw -Force | Select-Object Status, Message } | Select-Object Status, Message | Format-List
```

`OperationMasterRoles` が空でなければ、降格の前に操作マスター（FSMO）の役割を置く DC を決めて転送します。`IsGlobalCatalog` が True なら、ほかのグローバルカタログ（GC）の数と配置を確かめます（[第24章 2.9節](24-installation-promotion.md#ch24-dc-demotion)）。

<a id="ch76-screen-verify-62-21" name="ch76-screen-verify-62-21"></a>

![画面76-26 2台目の DC の役割確認と Test-ADDSDomainControllerUninstallation による降格の事前確認](../images/captures/VERIFY-73-21.png)

**画面76-26**　2台目の DC の役割確認と Test-ADDSDomainControllerUninstallation による降格の事前確認

2台目の DC の役割と降格の事前確認を実行した[画面76-26](#ch76-screen-verify-62-21)では、`Get-ADDomainController` の結果から `IsGlobalCatalog : True`、`OperationMasterRoles : {}`（FSMO 役割なし）と確認できます。続く `Test-ADDSDomainControllerUninstallation` は降格を実行せずに前提だけを検査するため、この例のように保留中の再起動があると `Status : Error`（`Role change is in progress or this computer needs to be restarted.`）として事前に検出して止めます。役割の転送・GC の確認・再起動の解消を済ませて `Status : Success` を確認してから本番の降格を実行します。

FSMO 役割を保持する DC で `-DemoteOperationMasterRole` を付けて降格前提を検査する場合も、到達可能なパートナー DC が不在のままだと前提検査で止まります。[画面76-9](#ch76-screen-verify-73-34)（Part B）では、5つの FSMO 役割すべてを持つ DC で、パートナー DC を停止した状態と起動した後で、同じコマンドの結果が変わります。停止中は `Status : Error`（`Context : Test.VerifyDcPromoCore.DCPromo.General.50`）で、他の DC へ連絡できず変更が失われる旨のメッセージが出ます。起動して到達できるようにした直後は `Status : Success`（`Context : Test.VerifyDcPromoCore.DCPromo.General.1`）になります。メッセージ中の `IgnoreLastDCInDomainMismatch` は未複製変更の喪失を伴う強制指定であるため、通常の降格ではパートナー DC の稼働と複製を復旧させて `Status : Success` を確認します。

ドメインの最後の DC を外す段階では、DNS などのアプリケーションパーティションを持つ DC の台数を事前に確かめます[[36]](#ch76-ref-36)。ドメインコントローラー（または管理端末）の PowerShell で、構成 NC の `CN=Partitions` 配下にある各 `crossRef` オブジェクトの `msDS-NC-Replica-Locations` を読み取ります。確認コマンドの例は次のとおりです。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
Get-ADObject -SearchBase "CN=Partitions,$cfg" -LDAPFilter '(objectClass=crossRef)' -Properties nCName,msDS-NC-Replica-Locations |
  ForEach-Object { [pscustomobject]@{ Name = $_.Name; Replicas = @($_.'msDS-NC-Replica-Locations').Count } } |
  Format-Table -AutoSize
```

<a id="ch76-screen-verify-62-23" name="ch76-screen-verify-62-23"></a>

![画面76-27 CN=Partitions 配下 crossRef ごとの msDS-NC-Replica-Locations 保持 DC 数](../images/captures/VERIFY-73-23.png)

**画面76-27**　CN=Partitions 配下 crossRef ごとの msDS-NC-Replica-Locations 保持 DC 数

[画面76-27](#ch76-screen-verify-62-23)では `Name` と `Replicas` を抜き出しており、グローバル一意識別子（GUID）名の2つの crossRef（`DomainDnsZones` と `ForestDnsZones` のアプリケーションパーティションに当たるもの。画面では GUID の一部を伏せています）の `Replicas` が `2` で、2台の DC がレプリカを持っています。一方、`Enterprise Configuration`・ドメイン NC（画面の `CONTOSO`）・`Enterprise Schema` は `msDS-NC-Replica-Locations` 属性を使わないため `0` と表示されます。特定の DC だけが持つアプリケーションパーティションがある場合は、降格の前に別の DNS 基盤へゾーンを移すかレプリカ構成を整理します（2.6.2節）。

| DC 降格前の確認項目 | 未解消（降格不可） | 解消済み（降格可能） |
|---|---|---|
| 対象 DC 宛ての認証・検索集計 | 観測期間内に1件以上の残存利用あり | 観測期間を通じて0件（LDAPS・DNS 問い合わせ含む） |
| `Test-ADDSDomainControllerUninstallation` | `Status : Error`（保留中再起動や前提不足） | `Status : Success`（FSMO 転送・他 GC 配置・再起動完了済み） |
| `msDS-NC-Replica-Locations` | 最後のレプリカが対象 DC に残ったまま | 別 DNS 基盤への移行またはレプリカ整理が完了済み |

<a id="ch76-summary" name="ch76-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| AD DS への依存は何で見つけるか | MDI の高度な検索と評価、DC と端末の Windows のイベントを組み合わせます。1つの記録ではすべての種類は見えません。 | [2.1節](#ch76-visibility)、[3.1節](#ch76-hunting-tables) |
| MDI の記録に現れない依存はあるか | LDAPS の bind は MDI に記録されません。3040・3075 は CBT のポリシーと診断レベルによって出る範囲が限られ、LDAPS 上の単純 bind は数えられないため、636 番ポートへの接続元の記録と依存の一覧で補います。 | [2.1.3節](#ch76-visibility-windows) |
| 記録がゼロなら依存はないと言えるか | 観測期間が処理の周期を覆い、すべての DC で記録を取っているときだけ言えます。 | [2.1.4節](#ch76-visibility-retention) |
| NTLM の行はどう直すか | クライアントのイベントの Reason ID で、DNS 名や SPN の修正、アプリの改修などに分けます。 | [2.2.3節](#ch76-ledger-ntlm)、[3.2節](#ch76-ntlm-audit-events) |
| LDAP や Kerberos をやめられないアプリはどこへ置くか | Microsoft は Entra Domain Services、IaaS の AD DS、独立した AD DS の3つを示し、最初の方法を推奨しています。 | [2.2.13節](#ch76-routing-legacy-apps) |
| 既存の端末を Entra join に変換できるか | Microsoft が提供する変換ツールはなく、ハードウェアの更新のときに初期化して展開し直すよう勧められています。 | [2.4.3節](#ch76-gates-devices) |
| 移行の確認段階とは何か | 変更内容、ゼロの指標、戻し方の3要素で決める切り替えの単位です。 | [2.5.1節](#ch76-gates-model) |
| 移行を止めてハイブリッド維持を選ぶ基準はあるか | コンピューターアカウントの認証・信頼関係・スキーマ拡張など置き換え先のない要件が残る場合や、改修費用が事業価値に見合わない場合は AD minimized で維持します。 | [1.4節](#ch76-stop-or-hybrid-decision) |
| ドメイン全体を外す基準はあるか | Microsoft が示す5つの段階には、ドメイン全体を外す一貫した手順書や数値の基準は含まれていません。個々の条件を組み合わせて判断します。 | [2.6節](#ch76-retire-dc) |

**関連する章**

- 同期・sourceAnchor・パスワードハッシュ同期・Seamless SSO・PRT・Cloud Kerberos Trust：[第73章](73-hybrid-identity-entra-connect.md#ch73-overview)
- GPO（[GPP](../GLOSSARY.md#term-gpp)）と Intune の競合：[第56章](56-group-policy-preferences.md#ch56-overview)
- Windows Server 2025 移行前の依存調査：[第74章](74-windows-server-2025-migration.md#ch74-overview)
- Kerberos の暗号化の種類の選択と KB5073381：[第31章](31-kerberos.md#ch31-overview)
- NTLM の監査・署名既定変更・削減段階：[第32章](32-ntlm-authentication.md#ch32-overview)
- LDAP 署名とチャネルバインディング：[第18章](18-ldap-security.md#ch18-overview)
- イベント 1644 の検索分析：[第69章](69-performance-resource-consumption.md#ch69-ldap-event-1644)
- セキュリティ監査ログ：[第67章](67-security-audit-logs.md#ch67-overview)
- 運用イベントログの辞書：[第71章](71-ad-operational-event-logs.md#ch71-overview)
- DC 降格の前提検査と最後の DC 降格：[第24章](24-installation-promotion.md#ch24-dc-demotion)
- 管理の境界と段階的強制：[第64章](64-tier-model.md#ch64-overview)

本章で数えた依存の1行1行は、認証、ディレクトリ、DNS、グループポリシー、証明書、同期など、AD DS の各仕組みのいずれかに当たります。ある DC が受けた1件の認証や検索の記録から、どの構成要素がどの順序で処理したかをたどれれば、その依存をどこへ移せるか、移した後に何が残るかも判断できます。AD DS を使い続ける場合も、段階的に減らしていく場合も、判断の根拠になるのは同じ仕組みの理解と観測データです。

<a id="ch76-references" name="ch76-references"></a>

## 参考資料

- [1] <a id="ch76-ref-1" name="ch76-ref-1"></a>Microsoft Learn、Road to the cloud: Introduction（The AD minimization journey）。https://learn.microsoft.com/en-us/entra/architecture/road-to-the-cloud-introduction
- [2] <a id="ch76-ref-2" name="ch76-ref-2"></a>Microsoft Learn、Road to the cloud: Cloud transformation posture（Five states of transformation）。https://learn.microsoft.com/en-us/entra/architecture/road-to-the-cloud-posture
- [3] <a id="ch76-ref-3" name="ch76-ref-3"></a>Microsoft Learn、Road to the cloud: Establish a Microsoft Entra footprint。https://learn.microsoft.com/en-us/entra/architecture/road-to-the-cloud-establish
- [4] <a id="ch76-ref-4" name="ch76-ref-4"></a>Microsoft Learn、Road to the cloud: Implement a cloud-first approach。https://learn.microsoft.com/en-us/entra/architecture/road-to-the-cloud-implement
- [5] <a id="ch76-ref-5" name="ch76-ref-5"></a>Microsoft Learn、Road to the cloud: Transition to the cloud。https://learn.microsoft.com/en-us/entra/architecture/road-to-the-cloud-migrate
- [6] <a id="ch76-ref-6" name="ch76-ref-6"></a>Microsoft Learn、Active Directory minimization case studies。https://learn.microsoft.com/en-us/entra/architecture/road-to-the-cloud-ad-minimization
- [7] <a id="ch76-ref-7" name="ch76-ref-7"></a>Microsoft Learn、Protecting Microsoft 365 from on-premises attacks。https://learn.microsoft.com/en-us/entra/architecture/protect-m365-from-on-premises-attacks
- [8] <a id="ch76-ref-8" name="ch76-ref-8"></a>Microsoft Learn、Deploy Microsoft Defender for Identity sensor v3.x。https://learn.microsoft.com/en-us/defender-for-identity/deploy/deploy-sensor-v3
- [9] <a id="ch76-ref-9" name="ch76-ref-9"></a>Microsoft Learn、What's new in Microsoft Defender for Identity。https://learn.microsoft.com/en-us/defender-for-identity/whats-new
- [10] <a id="ch76-ref-10" name="ch76-ref-10"></a>Microsoft Learn、Configure Windows event collection for Microsoft Defender for Identity。https://learn.microsoft.com/en-us/defender-for-identity/deploy/configure-windows-event-collection
- [11] <a id="ch76-ref-11" name="ch76-ref-11"></a>Microsoft Learn、Investigate and protect service accounts（service account discovery）。https://learn.microsoft.com/en-us/defender-for-identity/service-account-discovery
- [12] <a id="ch76-ref-12" name="ch76-ref-12"></a>Microsoft Learn、Identity security posture assessments（Microsoft Defender for Identity）。https://learn.microsoft.com/en-us/defender-for-identity/security-assessment
- [13] <a id="ch76-ref-13" name="ch76-ref-13"></a>Microsoft Learn、Identity infrastructure security assessments。https://learn.microsoft.com/en-us/defender-for-identity/security-posture-assessments/identity-infrastructure
- [14] <a id="ch76-ref-14" name="ch76-ref-14"></a>Microsoft Learn、Accounts security posture assessments。https://learn.microsoft.com/en-us/defender-for-identity/security-posture-assessments/accounts
- [15] <a id="ch76-ref-15" name="ch76-ref-15"></a>Microsoft Learn、IdentityLogonEvents table in the advanced hunting schema。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-identitylogonevents-table
- [16] <a id="ch76-ref-16" name="ch76-ref-16"></a>Microsoft Learn、IdentityQueryEvents table in the advanced hunting schema。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-identityqueryevents-table
- [17] <a id="ch76-ref-17" name="ch76-ref-17"></a>Microsoft Learn、IdentityDirectoryEvents table in the advanced hunting schema。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-identitydirectoryevents-table
- [18] <a id="ch76-ref-18" name="ch76-ref-18"></a>Microsoft Learn、IdentityInfo table in the advanced hunting schema。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-identityinfo-table
- [19] <a id="ch76-ref-19" name="ch76-ref-19"></a>Microsoft Learn、IdentityAccountInfo table in the advanced hunting schema。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-identityaccountinfo-table
- [20] <a id="ch76-ref-20" name="ch76-ref-20"></a>Microsoft Learn、Proactively hunt for threats with advanced hunting in Microsoft Defender。https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-overview
- [21] <a id="ch76-ref-21" name="ch76-ref-21"></a>Microsoft Learn、Data ingestion, retention, and billing for ISOC in Microsoft Defender。https://learn.microsoft.com/en-us/defender-xdr/integrated-security-operations-data-billing-retention
- [22] <a id="ch76-ref-22" name="ch76-ref-22"></a>Microsoft Learn、Queries for the IdentityLogonEvents table（LDAP authentication processes with cleartext passwords）。https://learn.microsoft.com/en-us/azure/azure-monitor/reference/queries/identitylogonevents
- [23] <a id="ch76-ref-23" name="ch76-ref-23"></a>Microsoft Learn、Windows security event sets that can be sent to Microsoft Sentinel。https://learn.microsoft.com/en-us/azure/sentinel/windows-security-event-id-reference
- [24] <a id="ch76-ref-24" name="ch76-ref-24"></a>Microsoft Learn、LDAP signing overview for Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing
- [25] <a id="ch76-ref-25" name="ch76-ref-25"></a>Microsoft Learn、LDAP channel binding for Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-channel-binding
- [26] <a id="ch76-ref-26" name="ch76-ref-26"></a>Microsoft Support、Overview of NTLM auditing enhancements in Windows（KB5064479）。https://support.microsoft.com/topic/overview-of-ntlm-auditing-enhancements-in-windows-11-version-24h2-and-windows-server-2025-b7ead732-6fc5-46a3-a943-27a4571d9e7b
- [27] <a id="ch76-ref-27" name="ch76-ref-27"></a>Microsoft Support、Manage NTLMv1 changes and prevent network authentication issues in Windows（KB5066470）。https://support.microsoft.com/help/5066470
- [28] <a id="ch76-ref-28" name="ch76-ref-28"></a>Microsoft Support、NTLM signing security improvements in Windows（KB5135557）。https://support.microsoft.com/help/5135557
- [29] <a id="ch76-ref-29" name="ch76-ref-29"></a>Microsoft Tech Community、Advancing Windows security: Disabling NTLM by default。https://techcommunity.microsoft.com/blog/windows-itpro-blog/advancing-windows-security-disabling-ntlm-by-default/4489526
- [30] <a id="ch76-ref-30" name="ch76-ref-30"></a>Microsoft Tech Community、Retiring NTLM: Frequently asked questions。https://techcommunity.microsoft.com/blog/windows-itpro-blog/retiring-ntlm-frequently-asked-questions/4550522
- [31] <a id="ch76-ref-31" name="ch76-ref-31"></a>Microsoft Learn、Block NTLM connections on SMB。https://learn.microsoft.com/en-us/windows-server/storage/file-server/smb-ntlm-blocking
- [32] <a id="ch76-ref-32" name="ch76-ref-32"></a>Microsoft Learn、Detect and remediate RC4 usage in Kerberos。https://learn.microsoft.com/en-us/windows-server/security/kerberos/detect-remediate-rc4-kerberos
- [33] <a id="ch76-ref-33" name="ch76-ref-33"></a>Microsoft Support、How to manage Kerberos KDC usage of RC4 for service account ticket issuance changes related to CVE-2026-20833（KB5073381）。https://support.microsoft.com/help/5073381
- [34] <a id="ch76-ref-34" name="ch76-ref-34"></a>Microsoft Learn、Use Event1644Reader.ps1 to analyze LDAP query performance。https://learn.microsoft.com/en-us/troubleshoot/windows-server/identity/event1644reader-analyze-ldap-query-performance
- [35] <a id="ch76-ref-35" name="ch76-ref-35"></a>Microsoft Learn、DNS logging and diagnostics。https://learn.microsoft.com/en-us/windows-server/networking/dns/dns-logging-and-diagnostics
- [36] <a id="ch76-ref-36" name="ch76-ref-36"></a>Microsoft Learn、Demote domain controllers and domains。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/demoting-domain-controllers-and-domains--level-200-
- [37] <a id="ch76-ref-37" name="ch76-ref-37"></a>Microsoft Learn、Active Directory Domain Services (AD DS) configuration wizard page descriptions（Pages when demoting a domain controller）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/ad-ds-installation-and-removal-wizard-page-descriptions
- [38] <a id="ch76-ref-38" name="ch76-ref-38"></a>Microsoft Learn、Test-ADDSDomainControllerUninstallation。https://learn.microsoft.com/en-us/powershell/module/addsdeployment/test-addsdomaincontrolleruninstallation
- [39] <a id="ch76-ref-39" name="ch76-ref-39"></a>Microsoft Learn、Embrace cloud-first posture: Convert Group Source of Authority to the cloud。https://learn.microsoft.com/en-us/entra/identity/hybrid/concept-source-of-authority-overview
- [40] <a id="ch76-ref-40" name="ch76-ref-40"></a>Microsoft Learn、Configure Group Source of Authority (SOA)。https://learn.microsoft.com/en-us/entra/identity/hybrid/how-to-group-source-of-authority-configure
- [41] <a id="ch76-ref-41" name="ch76-ref-41"></a>Microsoft Learn、Embrace cloud-first posture: Transfer user Source of Authority (SOA) to the cloud。https://learn.microsoft.com/en-us/entra/identity/hybrid/user-source-of-authority-overview
- [42] <a id="ch76-ref-42" name="ch76-ref-42"></a>Microsoft Learn、Configure User Source of Authority (SOA)。https://learn.microsoft.com/en-us/entra/identity/hybrid/how-to-user-source-of-authority-configure
- [43] <a id="ch76-ref-43" name="ch76-ref-43"></a>Microsoft Learn、Configure Microsoft Entra ID to Active Directory provisioning。https://learn.microsoft.com/en-us/entra/identity/hybrid/cloud-sync/how-to-configure-entra-to-active-directory
- [44] <a id="ch76-ref-44" name="ch76-ref-44"></a>Microsoft Learn、Prerequisites for Microsoft Entra ID to Active Directory provisioning。https://learn.microsoft.com/en-us/entra/identity/hybrid/cloud-sync/how-to-prerequisites-provision-entra-to-active-directory
- [45] <a id="ch76-ref-45" name="ch76-ref-45"></a>Microsoft Learn、Migrate from Microsoft Entra Connect Sync to Cloud Sync: decision guide。https://learn.microsoft.com/en-us/entra/identity/hybrid/cloud-sync/connect-to-cloud-sync-decision-guide
- [46] <a id="ch76-ref-46" name="ch76-ref-46"></a>Microsoft Learn、Microsoft Entra releases and announcements（2026年1月、3月）。https://learn.microsoft.com/en-us/entra/fundamentals/whats-new
- [47] <a id="ch76-ref-47" name="ch76-ref-47"></a>Microsoft Learn、Archive for Microsoft Entra releases and announcements（2025年10月）。https://learn.microsoft.com/en-us/entra/fundamentals/whats-new-archive
- [48] <a id="ch76-ref-48" name="ch76-ref-48"></a>Microsoft Learn、Migrate from federation to cloud authentication。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/migrate-from-federation-to-cloud-authentication
- [49] <a id="ch76-ref-49" name="ch76-ref-49"></a>Microsoft Learn、Migrate to cloud authentication using Staged Rollout。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-staged-rollout
- [50] <a id="ch76-ref-50" name="ch76-ref-50"></a>Microsoft Learn、Use the AD FS application migration to move AD FS apps to Microsoft Entra ID。https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/migrate-ad-fs-application-howto
- [51] <a id="ch76-ref-51" name="ch76-ref-51"></a>Microsoft Learn、Microsoft Entra Connect: Version release history。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/reference-connect-version-history
- [52] <a id="ch76-ref-52" name="ch76-ref-52"></a>Microsoft Learn、Microsoft Entra recommendation: Migrate from MFA server to Microsoft Entra multifactor authentication。https://learn.microsoft.com/en-us/entra/identity/monitoring-health/recommendation-migrate-to-microsoft-entra-mfa
- [53] <a id="ch76-ref-53" name="ch76-ref-53"></a>Microsoft Learn、Group Writeback for Microsoft 365 Groups。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-group-writeback-enable
- [54] <a id="ch76-ref-54" name="ch76-ref-54"></a>Microsoft Learn、Kerberos Constrained Delegation for single sign-on (SSO) to your apps with Application Proxy。https://learn.microsoft.com/en-us/entra/identity/app-proxy/how-to-configure-sso-with-kcd
- [55] <a id="ch76-ref-55" name="ch76-ref-55"></a>Microsoft Learn、Add an on-premises application for remote access through application proxy in Microsoft Entra ID。https://learn.microsoft.com/en-us/entra/identity/app-proxy/application-proxy-add-on-premises-application
- [56] <a id="ch76-ref-56" name="ch76-ref-56"></a>Microsoft Learn、Configure Microsoft Entra Private Access for Active Directory domain controllers。https://learn.microsoft.com/en-us/entra/global-secure-access/how-to-configure-domain-controllers
- [57] <a id="ch76-ref-57" name="ch76-ref-57"></a>Microsoft Learn、Use Kerberos for single sign-on (SSO) to your resources with Microsoft Entra Private Access。https://learn.microsoft.com/en-us/entra/global-secure-access/how-to-configure-kerberos-sso
- [58] <a id="ch76-ref-58" name="ch76-ref-58"></a>Microsoft Learn、What is Microsoft Entra Domain Services?。https://learn.microsoft.com/en-us/entra/identity/domain-services/overview
- [59] <a id="ch76-ref-59" name="ch76-ref-59"></a>Microsoft Learn、Compare self-managed Active Directory Domain Services, Microsoft Entra ID, and managed Microsoft Entra Domain Services。https://learn.microsoft.com/en-us/entra/identity/domain-services/compare-identity-solutions
- [60] <a id="ch76-ref-60" name="ch76-ref-60"></a>Microsoft Learn、How SSO to on-premises resources works on Microsoft Entra joined devices。https://learn.microsoft.com/en-us/entra/identity/devices/device-sso-to-on-premises-resources
- [61] <a id="ch76-ref-61" name="ch76-ref-61"></a>Microsoft Learn、Plan your Microsoft Entra hybrid join implementation。https://learn.microsoft.com/en-us/entra/identity/devices/hybrid-join-plan
- [62] <a id="ch76-ref-62" name="ch76-ref-62"></a>Microsoft Learn、Microsoft Entra hybrid join using Microsoft Entra Kerberos (preview)。https://learn.microsoft.com/en-us/entra/identity/devices/how-to-hybrid-join-using-microsoft-entra-kerberos
- [63] <a id="ch76-ref-63" name="ch76-ref-63"></a>Microsoft Learn、What are cloud-native endpoints?。https://learn.microsoft.com/en-us/mem/solutions/cloud-native-endpoints/cloud-native-endpoints-overview
- [64] <a id="ch76-ref-64" name="ch76-ref-64"></a>Microsoft Learn、Learn more about cloud-native endpoints（planning guide）。https://learn.microsoft.com/en-us/mem/solutions/cloud-native-endpoints/cloud-native-endpoints-planning-guide
- [65] <a id="ch76-ref-65" name="ch76-ref-65"></a>Microsoft Learn、Import and analyze your on-premises GPOs using Group Policy analytics in Microsoft Intune。https://learn.microsoft.com/en-us/intune/device-configuration/import-group-policy-analytics
- [66] <a id="ch76-ref-66" name="ch76-ref-66"></a>Microsoft Learn、Windows Local Administrator Password Solution in Microsoft Entra ID。https://learn.microsoft.com/en-us/entra/identity/devices/howto-manage-local-admin-passwords
- [67] <a id="ch76-ref-67" name="ch76-ref-67"></a>Microsoft Learn、Overview of Windows Autopilot device preparation。https://learn.microsoft.com/en-us/autopilot/device-preparation/overview
- [68] <a id="ch76-ref-68" name="ch76-ref-68"></a>Microsoft Learn、What are lifecycle workflows?。https://learn.microsoft.com/en-us/entra/id-governance/understanding-lifecycle-workflows
- [69] <a id="ch76-ref-69" name="ch76-ref-69"></a>Microsoft Learn、Tutorial: Configure Workday to Microsoft Entra user provisioning（Workday to on-premises Active Directory）。https://learn.microsoft.com/en-us/entra/identity/saas-apps/workday-inbound-tutorial
- [70] <a id="ch76-ref-70" name="ch76-ref-70"></a>Microsoft Learn、How group Source of Authority (SOA) works。https://learn.microsoft.com/en-us/entra/identity/hybrid/concept-group-source-of-authority-how-it-works
- [71] <a id="ch76-ref-71" name="ch76-ref-71"></a>Microsoft Learn、Choose a deployment option for provisioning to Active Directory（Performance and scale limits）。https://learn.microsoft.com/en-us/entra/identity/hybrid/cloud-sync/concept-deployment-options-provision-to-active-directory
- [72] <a id="ch76-ref-72" name="ch76-ref-72"></a>Microsoft Learn、Plan a Windows Hello for Business deployment（Multifactor authentication）。https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/deploy/
- [73] <a id="ch76-ref-73" name="ch76-ref-73"></a>Microsoft Learn、Introduction to Microsoft Entra Kerberos（Authentication flow）。https://learn.microsoft.com/en-us/entra/identity/authentication/kerberos
- [74] <a id="ch76-ref-74" name="ch76-ref-74"></a>Microsoft Learn、Activate the Microsoft Defender for Identity sensor v3.x。https://learn.microsoft.com/en-us/defender-for-identity/deploy/activate-sensor
- [75] <a id="ch76-ref-75" name="ch76-ref-75"></a>Microsoft Learn、Remove the Microsoft Defender for Identity sensor。https://learn.microsoft.com/en-us/defender-for-identity/uninstall-sensor

[前の章：第75章](75-forest-restructuring-migration.md)｜[目次](../README.md#章一覧)
