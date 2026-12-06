# グローバルカタログの仕組み

[前の章：第14章](14-operations-masters.md)｜[目次](../README.md#章一覧)｜[次の章：第16章](16-read-only-domain-controllers.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。Windows Server 2025 の Active Directory Domain Services（AD DS）を主対象とし、Windows Server 2016・2019・2022 と共通する動作およびバージョンによる違いを扱います。

<a id="ch15-key-points" name="ch15-key-points"></a>

**この章のキーポイント**

- 複数[ドメイン](../GLOSSARY.md#term-domain)の[フォレスト](../GLOSSARY.md#term-forest)では各[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）が自ドメインのオブジェクトしか持たないため、全ドメインの複製量を抑えつつフォレスト横断検索とユニバーサルグループ展開を成り立たせる仕組みが[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）です。
- GC は他ドメインのオブジェクトについて、[部分属性セット](../GLOSSARY.md#term-pas)（PAS）で選んだ属性だけを読み取り専用の部分[レプリカ](../GLOSSARY.md#term-replica)として持ちます。PAS にない属性が必要なら、対象ドメインの DC に問い合わせ直します。
- GC はフォレスト全体の検索だけでなく、ログオン時のユニバーサルグループ所属取得と[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）の所在解決にも使います。ユニバーサルグループのメンバーシップのキャッシュ（UGMC）を有効にしたサイトでは、変更の反映が遅れることがあります。
- DC を GC に指定しても、すぐに利用できるとは限りません。他ドメインの部分レプリカの同期、準備完了、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）へのサービス（[SRV](../GLOSSARY.md#term-srv)）レコード登録は別の段階です。

**目次**

- [1. 概要：グローバルカタログとは何か、部分レプリカによる横断検索のメリット](#ch15-overview)
  - [1.1 グローバルカタログとは何か](#ch15-overview-56135c1)
  - [1.2 部分レプリカを GC へ集めて横断検索するメリット](#ch15-overview-732215c)
  - [1.3 全体像](#ch15-overview-991533d)
- [2. 基本：グローバルカタログを成り立たせる仕組み](#ch15-basics)
  - [2.1 グローバルカタログの役割](#ch15-gc-purpose)
  - [2.2 GC が持つデータ：部分レプリカと部分属性セット](#ch15-replicas-and-pas)
  - [2.3 GC の検索](#ch15-gc-search)
  - [2.4 ログオンと GC](#ch15-logon-and-gc)
  - [2.5 ユニバーサルグループのメンバーシップのキャッシュ（UGMC）](#ch15-ugmc)
  - [2.6 GC の作成と解除](#ch15-gc-readiness)
  - [2.7 アクセス制御と通信の条件](#ch15-access-and-ports)
  - [2.8 GC の配置](#ch15-gc-placement)
  - [2.9 状態の確認に使う値とコマンド](#ch15-observations)
- [3. 詳細：グローバルカタログを支える内部構造と動作](#ch15-details)
  - [3.1 GC の検索を処理する DSA とデータベース](#ch15-gc-search-1516679)
  - [3.2 PAS の変更と部分レプリカへの反映](#ch15-pas-changes)
  - [3.3 フォレストの回復と GC](#ch15-forest-recovery)
  - [3.4 サイト アフィニティだけが複製される仕組み](#ch15-ugmc-2a11c0c)
  - [3.5 更新の間隔、鮮度の許容期間、親和性の維持期間](#ch15-ugmc-5af41c4)
  - [3.6 キャッシュの手動での更新と削除](#ch15-ugmc-a174694)
  - [3.7 同期が終わる前に広告させる旧来の設定](#ch15-gc-readiness-b4286df)
  - [3.8 バージョンによる違いと歴史的背景](#ch15-version-history)
  - [3.9 設定値・既定値・上限の一覧](#ch15-values)
- [4. 実機で確かめる：グローバルカタログの動作と設定による違い](#ch15-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch15-ho-tools)
  - [4.2 部分レプリカと完全レプリカの属性差を確認する](#ch15-observe-replicas-and-pas)
  - [4.3 接続ポートと PAS による検索結果の違いを確認する](#ch15-observe-gc-search)
  - [4.4 グループ所属の取得先と UPN の解決結果を確認する](#ch15-observe-logon-and-gc)
  - [4.5 UGMC のサイト設定とキャッシュを確認する](#ch15-observe-ugmc)
  - [4.6 各サイトの UGMC 設定と GC ポート3268への検索通信を確認する](#ch15-observe-site-ugmc-options)
  - [4.7 GC の準備と解除後の状態を確認する](#ch15-observe-gc-readiness)
  - [4.8 GC に関わる障害箇所を確認する](#ch15-diagnosis)
- [まとめ](#ch15-summary)
- [参考資料](#ch15-references)

<a id="ch15-overview" name="ch15-overview"></a>

## 1. 概要：グローバルカタログとは何か、部分レプリカによる横断検索のメリット

<a id="ch15-overview-56135c1" name="ch15-overview-56135c1"></a>

### 1.1 グローバルカタログとは何か

各 DC が持つ完全なデータは自ドメインの分だけであり、通常の DC はフォレスト全体を一度に見渡せません（他ドメイン参照の更新は[第14章 2.6節](14-operations-masters.md#ch14-infrastructure-master)を参照）。GC は、自ドメインの完全レプリカに加えて他ドメインのオブジェクトの選ばれた属性だけを部分レプリカとして保持し、フォレスト横断の検索とログオン時のユニバーサルグループ展開を支える DC の役割です[[1]](#ch15-ref-1)[[2]](#ch15-ref-2)。

GC の主な特徴を次の表にまとめます[[1]](#ch15-ref-1)[[2]](#ch15-ref-2)[[12]](#ch15-ref-12)。

| 特徴 | 内容 |
| --- | --- |
| 部分レプリカと PAS | 自ドメインは書き込み可能な完全レプリカとして持ち、他ドメインは[スキーマ](../GLOSSARY.md#term-schema)の PAS で選んだ属性だけを読み取り専用の部分レプリカとして同じ [`ntds.dit`](../GLOSSARY.md#term-ntds-dit) に収める |
| 専用の検索ポート | 通常の [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）ポート（TCP 389/636）とは別に、GC 検索専用の TCP 3268/3269 でフォレスト全体の検索に応答する |
| ログオンへの関与 | 認証を担当する DC からの問い合わせに応じ、ユニバーサルグループの[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）一覧の提供と、UPN の保存ドメイン解決を行う |
| 段階的な利用開始 | DC を GC に指定した後、他ドメインの部分[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）の初期同期、準備完了、DNS への SRV レコード登録を順に経てクライアントから使われる |

GC が処理する内容と、ほかのサーバーが処理する内容の違いを[図15-1](#figure-15-global-catalog-06)に示します。

<a id="figure-15-global-catalog-06" name="figure-15-global-catalog-06"></a>

![図15-1 GC が処理する内容と処理しない内容](../images/15-global-catalog-06.png)

**図15-1**　GC が処理する内容と処理しない内容

[図15-1](#figure-15-global-catalog-06)が示すように、GC の役割はフォレスト内の検索と、ユニバーサルグループ所属・UPN 所在の解決までに限られます。利用者の認証はアカウントの保存ドメインにある DC が行い、リソースへのアクセス判定はリソース側のサーバーが、オブジェクトの更新は保存ドメインの書き込み可能な DC がそれぞれ処理します。

GC はフォレスト横断の検索とユニバーサルグループの所属解決を提供しますが、PAS に含まれない属性の返却や他ドメインの認証・更新の代行は行いません[[1]](#ch15-ref-1)[[2]](#ch15-ref-2)[[19]](#ch15-ref-19)。

| 保証すること | 保証しないこと |
| --- | --- |
| 準備が完了した GC のポート 3268/3269 で、フォレスト内全ドメインのオブジェクトを PAS の属性で検索できること | PAS に含まれない属性や DC ごとの非複製属性を GC から返すこと（条件に指定すると 0件になる） |
| 複数ドメインにまたがるユニバーサルグループの所属と、UPN からアカウントの保存ドメインを解決できること | 他ドメインのユーザーのパスワード検証・認証の肩代わりや、他ドメインのオブジェクトの更新を受け付けること |
| 複製が追随した範囲で全 GC が同じ PAS 定義の部分レプリカを持つこと | GC に指定した直後に利用可能になることや、UGMC 有効サイトでグループ変更が即時反映されること |

GC の仕組みは、次の作業で必要になります。

- 運用：拠点サイトに GC を置くか UGMC で代用するかを決める、GC 検索で属性が返らない原因やログオン失敗の原因を切り分ける
- セキュリティ：ユニバーサルグループからの権限剥奪がキャッシュやトークンに反映されるまでの遅延を見積もり、PAS に機密属性を誤って含めない設計にする
- 移行と回復：複数ドメインの[フォレスト回復](../GLOSSARY.md#term-forest-recovery)で異なる時点のバックアップが混ざるのを防ぐため GC の解除と再構築を行う

<a id="ch15-overview-732215c" name="ch15-overview-732215c"></a>

### 1.2 部分レプリカを GC へ集めて横断検索するメリット

複数ドメインのフォレストでは、次の2つの要件を同時に満たすことが求められます[[1]](#ch15-ref-1)[[2]](#ch15-ref-2)。

- どのドメインにあるか分からないオブジェクトをフォレスト全体から高速に検索でき、ログオン時のユニバーサルグループ所属も確実に解決できること
- ドメイン数やオブジェクト数が増えても、各 DC のデータベース容量とサイト間の複製トラフィックを現実的な範囲に抑えること

全ドメインの全属性をすべての DC へ完全複製する方式では、ドメイン数に応じてデータベース容量と複製量が急増し、パスワードや秘密属性まで他ドメインの DC に広がってしまいます。反対に、検索やログオンのたびに全ドメインの DC へ順に問い合わせる方式では、WAN 遅延や一部ドメインの停止がそのまま検索とログオンの失敗につながります。

[AD DS](../GLOSSARY.md#term-ad-ds) の GC は、指定した DC に他ドメインのオブジェクトを PAS で絞った読み取り専用の部分レプリカとして複製します。GC はこのローカルのデータベースでフォレスト横断検索とユニバーサルグループ展開に応答できるので、両方の要件を満たします[[1]](#ch15-ref-1)[[2]](#ch15-ref-2)[[12]](#ch15-ref-12)。

ただし、例外もあります。単一ドメインのフォレストではすべての DC が全オブジェクトを持つため、ログオン時のユニバーサルグループ解決に GC への問い合わせが要りません[[1]](#ch15-ref-1)[[2]](#ch15-ref-2)。また、WAN 帯域が限られた拠点では GC を置かずに、UGMC を有効にします。キャッシュされたグループ情報で、WAN が切れてもログオンを続けられます[[1]](#ch15-ref-1)[[2]](#ch15-ref-2)。[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）も GC に指定できますが、サイト限定の SRV レコードだけを登録します[[2]](#ch15-ref-2)[[24]](#ch15-ref-24)。

この方式では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 複製量と検索対象の両立 | 全オブジェクトを持ちつつ属性を絞り、書き込みの向きとアプリケーション NC の境界を保つこと | 部分レプリカ、スキーマの PAS 定義、一方向の複製（[2.2節](#ch15-replicas-and-pas)） |
| ポート別の検索範囲と PAS 外属性の取得 | 通常のドメイン検索とフォレスト横断検索を分け、PAS にない属性も漏れなく取得できること | TCP 3268/3269 の GC エンドポイントと、保存ドメイン DC での二段階検索（[2.3節](#ch15-gc-search)） |
| ログオン時のグループ展開と UPN 解決 | 他ドメインのユニバーサルグループ所属と UPN の保存ドメインを確実に取得すること | `DsGetMemberships` による所属取得と `userPrincipalName` 検索（[2.4節](#ch15-logon-and-gc)） |
| GC を置けない拠点でのログオン継続 | WAN 断でもログオンを維持しつつ、キャッシュの鮮度と権限反映の遅れを制御すること | サイト単位の UGMC、鮮度の許容期間、サイト アフィニティの複製（[2.5節](#ch15-ugmc)） |
| 準備未完了の GC への接続回避と安全な解除 | 同期途中の不完全な GC を公開せず、解除時も広告停止とデータ除去を分離すること | 初期同期完了後の `isGlobalCatalogReady`・SRV 登録、解除時の段階的除去（[2.6節](#ch15-gc-readiness)） |
| アクセス制御・通信経路・拠点配置の設計 | GC 上の読み取り権限と必要なポートを満たし、負荷と[インフラストラクチャマスター](../GLOSSARY.md#term-infrastructure-master)同居条件を整えること | [アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）評価、LDAP・リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）のポート設計、GC 配置と UGMC との使い分け（[2.7節](#ch15-access-and-ports)、[2.8節](#ch15-gc-placement)） |

<a id="ch15-overview-991533d" name="ch15-overview-991533d"></a>

### 1.3 全体像

GC が処理する 3つの問い合わせ（フォレスト全体検索、UPN の所在解決、ユニバーサルグループ所属の取得）と、それぞれが参照するデータおよび返す情報の関係を[図15-2](#figure-15-global-catalog-07)に示します。

<a id="figure-15-global-catalog-07" name="figure-15-global-catalog-07"></a>

![図15-2 GC が使われる3つの場面](../images/15-global-catalog-07.png)

**図15-2**　GC が使われる3つの場面

[図15-2](#figure-15-global-catalog-07)のとおり、アプリケーションや利用者からのフォレスト全体検索と、UPN を受け取った DC の所在確認は PAS の属性を参照し、一致したオブジェクトの識別名（[DN](../GLOSSARY.md#term-dn)）・PAS 属性やユーザーの DN を返します。ユーザーを認証する DC からの問い合わせはユニバーサルグループの `member` を参照し、所属するユニバーサルグループの SID 一覧を返します。

<a id="ch15-basics" name="ch15-basics"></a>

## 2. 基本：グローバルカタログを成り立たせる仕組み

<a id="ch15-gc-purpose" name="ch15-gc-purpose"></a>

### 2.1 グローバルカタログの役割

複数ドメインのフォレストでは、GC がフォレスト横断の検索とユニバーサルグループの所属解決を提供しますが、他ドメインのオブジェクトの書き込みや、他ドメインの全属性の保持は行いません。

<a id="ch15-gc-purpose-5d59e3b" name="ch15-gc-purpose-5d59e3b"></a>

#### 2.1.1 GC が対処する問題

ドメインの DC は自分のドメインのオブジェクトしか持っていません。フォレストに複数のドメインがあると、目的のオブジェクトがどのドメインにあるかを知らない限り、どの DC に問い合わせればよいかが決まりません。グローバルカタログ（GC）は、この問題に対処する仕組みです。GC に指定した DC は、自ドメインのオブジェクトに加えて、フォレストのほかのすべてのドメインのオブジェクトについても、選ばれた一部の属性のコピーを持ち、フォレスト全体を対象にした検索と、ユニバーサルグループのメンバーシップの提供を行います。GC は特定の中央サーバーやフォレストルートのドメインだけの機能ではなく、どのドメインの DC でも GC に指定でき、指定した DC はどれも同じ範囲の情報を持ちます[[1]](#ch15-ref-1)[[2]](#ch15-ref-2)。

<a id="ch15-gc-purpose-91410cc" name="ch15-gc-purpose-91410cc"></a>

#### 2.1.2 GC がしないこと

一方で、GC が持つのは他ドメインのオブジェクトの一部の属性だけで、パスワードの情報は含まれません。そのため、GC が他ドメインのユーザーの認証を肩代わりすることはなく、認証はアカウントが所属するドメイン（保存ドメイン）の DC が行います。また、他ドメインの部分レプリカは読み取り専用なので、GC の検索で見つけた他ドメインのアカウントを変更するには、そのドメインの書き込み可能な DC に接続し直す必要があります。GC でオブジェクトを見つけること、保存ドメインで認証すること、リソース側でアクセスを判定すること、保存ドメインの書き込み可能な DC で更新することは別々の処理であり、それぞれに必要な DC も、失敗したときの症状も違います。

<a id="ch15-gc-purpose-27747cc" name="ch15-gc-purpose-27747cc"></a>

#### 2.1.3 GC が使われる場面と本章の前提

GC が使われる場面は大きく 3つあります。1つ目は、フォレスト全体を対象にした検索です。アプリケーションや利用者は、GC 用のポートに接続して、どのドメインにあるかわからないオブジェクトを探します（[2.3節](#ch15-gc-search)）。2つ目は、ユーザープリンシパル名（UPN）でのログオンです。UPN は、`user01@example.com` のようなメールアドレスの形のログオン名で、これを受け取った DC はアカウントがどのドメインにあるかを GC で調べます（[2.4.5節](#ch15-logon-and-gc-32528b7)）。3つ目は、ユニバーサルグループの所属の取得です。ユーザーを認証する DC は、ほかのドメインに作られたユニバーサルグループの所属を GC から得ます（[2.4.1節](#ch15-logon-and-gc-abd5db2)）。後の 2つはログオンの処理の一部なので、複数ドメインのフォレストでは、GC を利用できるかどうかがログオンの成否に関わります。

本章では、名前付けコンテキスト（NC。[第1章](01-domains-forests.md#ch01-partitions)）、LDAP 検索の SearchBase（base）・検索範囲（scope）・検索条件（filter）（[第17章](17-directory-search.md#ch17-search-messages)）、スキーマの属性定義（[第2章](02-schema.md#ch02-attribute-definitions)）、SID とグループスコープ（[第34章](34-security-principals.md#ch34-group-scopes)、[第36章](36-security-identifiers.md#ch36-sid-based-access)）を知っていることを前提にします。説明の例には、ドメイン A とドメイン B を持つフォレストと、ドメイン A の書き込み可能な DC を GC に指定したサーバーを使います。GC への検索要求は、DC 内部のディレクトリシステムエージェント（DSA）がローカルのデータベースから直接処理します。

さらに詳しく：[3.1 GC の検索を処理する DSA とデータベース](#ch15-gc-search-1516679)

<a id="ch15-replicas-and-pas" name="ch15-replicas-and-pas"></a>

### 2.2 GC が持つデータ：部分レプリカと部分属性セット

GC が全ドメインを対象に検索できるのは、他ドメインのオブジェクトも一部の属性に絞って持つためです。それらの属性は自ドメインと同じデータベースに部分レプリカとして保存され、通常の複製トポロジーを通って更新されます。

<a id="ch15-replicas-and-pas-1db01a4" name="ch15-replicas-and-pas-1db01a4"></a>

#### 2.2.1 1つのデータベースに複数のレプリカを持つ

GC に指定した書き込み可能な DC は、GC でない DC と同じく、自ドメインの完全で書き込み可能なレプリカ、構成 NC、スキーマ NC を持ち、その DC に配置されたアプリケーション NC（Domain Name System（DNS）用のものなど）も持ちます。GC に指定すると、これにフォレストのほかのドメインの NC が、部分的で読み取り専用のレプリカとして加わります。部分レプリカは GC 専用の別のデータベースファイルに置かれるのではなく、ほかのレプリカと同じ `ntds.dit` に収められます[[1]](#ch15-ref-1)。そのため、DC を GC にするとその DC の `ntds.dit` が大きくなり、GC をやめてもファイルの大きさはすぐには戻りません（[2.6.4節](#ch15-gc-readiness-5eb16db)）。

ドメイン A の GC が自ドメインと他ドメインのレプリカをどのように併せ持つかを[図15-3](#figure-15-global-catalog-01)に示します。

<a id="figure-15-global-catalog-01" name="figure-15-global-catalog-01"></a>

![図15-3 GC の完全レプリカと部分レプリカ](../images/15-global-catalog-01.png)

**図15-3**　GC の完全レプリカと部分レプリカ

[図15-3](#figure-15-global-catalog-01)が示すように、ドメイン A の GC では、A の完全レプリカ、構成 NC、スキーマ NC、アプリケーション NC に加え、他ドメイン B の部分レプリカがすべて同じ `ntds.dit` ファイル内に収まります。A の完全レプリカは A の書き込み可能な DC と双方向に複製し合う一方、B の部分レプリカは B の書き込み可能な DC から部分属性セット（PAS）に含まれる属性だけを受け取ります（[2.2.3節](#ch15-replicas-and-pas-91d827a)）。そのため、B の部分レプリカにはオブジェクトを識別して見つけるための属性は入りますが、B の全属性が入るわけではありません。A の DC にドメインの LDAP で接続すれば A のオブジェクトの全属性を読めますが、B のオブジェクトについては A の GC から PAS の属性しか得られません。後の節で扱う検索結果の違いの多くは、この差から生じます。

「部分」という表現が具体的に何を指すのか、同じユーザーを完全レプリカと GC の部分レプリカから読んだ場合で比較します（[図15-4](#figure-15-global-catalog-08)）。

<a id="figure-15-global-catalog-08" name="figure-15-global-catalog-08"></a>

![図15-4 完全レプリカと部分レプリカで読める属性の差](../images/15-global-catalog-08.png)

**図15-4**　完全レプリカと部分レプリカで読める属性の差

[図15-4](#figure-15-global-catalog-08)では、同じユーザーでも読める属性は完全レプリカと GC の部分レプリカで異なります。PAS に含まれる属性は両方から読めますが、PAS に含まれない属性は部分レプリカには複製されません。また、`lastLogon` のように DC ごとに個別記録される非複製属性は DC 間で複製されないため、GC にも届きません。この違いは、[4.2節](#ch15-screen-verify-14-01-a-section)の[画面15-1b](#ch15-screen-verify-14-01-b)で確認します。

「部分」という語は、そのドメインのオブジェクトをすべて持ったうえで、各オブジェクトの属性だけを PAS に絞って保持することを指します。ただし、GC を検索した利用者に返る結果はいくつかの条件で絞られます。読み取り権限のないオブジェクトや属性、および削除済みのオブジェクトは通常の検索結果から外れ（[2.7.1節](#ch15-access-and-ports-e7135c3)）、GC に指定した直後で同期途中の NC では、まだ届いていないオブジェクトが結果に現れません（[2.6.1節](#ch15-gc-readiness-10d5f9e)）。また、読み取り専用ドメインコントローラー（RODC）の GC では RODC フィルター属性セットの属性が複製対象から除外され、検索のベース DN と範囲に含まれるドメインのオブジェクトだけが返ります（[2.3.1節](#ch15-gc-search-dd12300)）。

RODC も GC にできます。RODC の GC は自ドメインのレプリカを読み取り専用で保持し、パスワード秘密はパスワードレプリケーションポリシー（PRP）で許可されたアカウント分だけを保存します。RODC フィルター属性セットに含まれる属性は複製対象外です。検索応答自体は書き込み可能な GC と同様に機能しますが、Exchange Server はすべてのバージョンで書き込み可能な DC を要求するため、RODC の GC しかないサイトでは Exchange 用の GC を確保できません[[2]](#ch15-ref-2)。

実機で確かめる：[4.2 部分レプリカと完全レプリカの属性差を確認する](#ch15-observe-replicas-and-pas)

<a id="ch15-replicas-and-pas-76cc641" name="ch15-replicas-and-pas-76cc641"></a>

#### 2.2.2 レプリカの種類と変更が流れる向き

他ドメインの部分レプリカは、管理者が LDAP で書き込むことはできませんが、複製によって更新されます。読み取り専用とは、その DC で変更を受け付けないという意味であり、内容が変わらないという意味ではありません。部分レプリカの内容の変更は、必ずそのドメインの書き込み可能なレプリカで起き、そこから複製で GC へ届きます。

部分レプリカの同期元になるのは、そのドメインの書き込み可能な DC か、同じドメインの部分レプリカを持つほかの GC です（[2.6.1節](#ch15-gc-readiness-10d5f9e)、[4.7.1節](#ch15-screen-verify-14-09-a-section)の[画面15-11d](#ch15-screen-verify-14-09-d)）。そのため、異なるドメインに属する 2台の GC の間では、NC ごとに流れが違います。ドメイン A の GC とドメイン B の GC の間では、A の NC は A の GC の完全レプリカから B の GC の部分レプリカへ流れ、B の NC はその逆に流れます。第3のドメイン C の部分レプリカは、どちらの GC にとっても受け取るだけのもので、どちらかが C の変更を生み出すことはありません。

どの NC がどちら向きに流れるかは、接続オブジェクトではなく、NC ごとのレプリカの種類（完全か部分か、書き込み可能か）で決まります。接続オブジェクトは DC の組を表すだけなので、GC 同士の接続が双方向でも、どちらの DC もすべての NC で変更を生み出せるわけではありません。変更が起きるのは、その NC の書き込み可能なレプリカだけで、部分レプリカが変更の起点になることはありません。

NC ごとに変更がどの向きへ複製されるかを、2台の GC と各ドメインの書き込み可能な DC の関係で[図15-5](#figure-15-global-catalog-05)に示します。

<a id="figure-15-global-catalog-05" name="figure-15-global-catalog-05"></a>

![図15-5 同じフォレストでもデータを供給できる向きは NC で違う](../images/15-global-catalog-05.png)

**図15-5**　同じフォレストでもデータを供給できる向きは NC で違う

[図15-5](#figure-15-global-catalog-05)のように、同じフォレスト内でも変更を供給できる向きは NC とレプリカの種類によって決まります。ドメイン A の NC は A の書き込み可能な DC と A の GC の間で双方向に複製され、ドメイン B の GC が持つ A の部分レプリカへは A の DC（場合によっては A の GC）から一方通行で届きます。ドメイン B の NC も同様に、B の DC と B の GC が双方向に複製し、A の GC が持つ B の部分レプリカへは B の DC から届きます。第3のドメイン C の部分レプリカも C の DC から届くだけで、A・B いずれの GC も C の変更の起点にはなりません。このように、部分レプリカは完全なデータの提供元にはなり得ません。

GC が持つレプリカの種類ごとに、変更を受け付ける場所、受け取る更新、ほかの DC へ提供できる内容を整理します。

| GC が持つレプリカ | 変更を受け付ける場所 | GC が受け取る更新 | ほかの DC へ提供できる内容 |
|---|---|---|---|
| 自ドメインの完全レプリカ | 自ドメインの書き込み可能な DC | 同じドメインからの通常の複製 | 自ドメインの完全レプリカと部分レプリカに必要な変更 |
| 他ドメインの部分レプリカ | 保存元ドメインの書き込み可能な DC | 部分属性セット（PAS）の範囲の複製 | ほかの GC が持つ同じドメインの部分レプリカへの更新 |
| 構成 NC | 書き込み可能な DC（一部は[ドメイン名前付けマスター](../GLOSSARY.md#term-domain-naming-master)） | フォレスト共通の構成の複製 | 構成 NC の変更 |
| スキーマ NC | [スキーママスター](../GLOSSARY.md#term-schema-master) | スキーマ定義の複製 | スキーマ NC の変更 |
| 指定されたアプリケーション NC | その NC を持つ書き込み可能な DC | 対象 NC の通常の複製 | 同じアプリケーション NC を持つ DC への更新 |

両方の GC が第3のドメイン C の部分レプリカを持つ場合は、一方の GC を同期元にして、もう一方へ C の部分レプリカの変更を渡せます[[1]](#ch15-ref-1)。ただし、どちらの GC も C のアカウントの秘密やすべての属性を持っているわけではありません。部分レプリカの間のやり取りは、C の変更を受け付ける C の書き込み可能な DC の代わりにはなりません。

RODC の GC では、変更を受け付ける範囲がさらに狭いです。書き込み可能な GC の表では自ドメインだけは書き込めますが、RODC の GC は自ドメインのレプリカも読み取り専用なので、この表には当てはまりません。そのため、RODC の GC では、LDAP の検索に答えられるか、アプリケーションが書き込めるか、認証に使う秘密を持っているか、パスワードのキャッシュの方針（PRP）がどうなっているかが、それぞれ別の条件になります。

スキーマ、構成、自ドメインの完全レプリカ、他ドメインの部分レプリカは、同じ接続を共有していても、NC ごとに別々の受信状態（最後に成功した時刻、同期元、初期化の状態など）を持ちます。そのため、ある DC の複製を調べるときは、NC ごとに、最後の成功、同期元、初期化と PAS の同期の状態を確認します。`repadmin /showrepl` の `INBOUND NEIGHBORS` が NC ごとに分かれて表示されるのは、このためです（2.6.1節、[4.7.1節](#ch15-screen-verify-14-09-a-section)の[画面15-11d](#ch15-screen-verify-14-09-d)）。

<a id="ch15-replicas-and-pas-91d827a" name="ch15-replicas-and-pas-91d827a"></a>

#### 2.2.3 部分属性セット（PAS）とスキーマの定義

部分属性セット（PAS）は、GC に複製される属性の集合です。ある属性が PAS に入るかどうかは、スキーマにあるその属性の定義（`attributeSchema` オブジェクト）の `isMemberOfPartialAttributeSet` が `TRUE` かどうかで決まります[[1]](#ch15-ref-1)[[3]](#ch15-ref-3)[[12]](#ch15-ref-12)。既定の PAS には、名前、識別子、連絡先のように、どのドメインにあるかわからないオブジェクトを探すのに使う属性が入っています。ただし、Exchange などの製品のスキーマ拡張や管理者の変更で属性が加えられていることがあるので、実際の PAS はフォレストごとに違います。

PAS と混同しやすいものに、属性のインデックス、あいまいな名前解決（ANR）、機密属性、RODC フィルター属性セットがあります。どれも属性の定義で指定しますが、働きはそれぞれ違います。PAS は属性を GC へ複製するかどうかを決め、インデックスはその属性を条件にした検索を速くするためにデータベースにインデックスを作るかどうかを決めます。ANR は、`(anr=…)` のような不完全な名前での検索の対象にするかを決め、機密属性の指定は、値を読める利用者の範囲を、通常の読み取り権限を持つ利用者より狭くします。RODC フィルター属性セットは、RODC へ複製しない属性を決めます。インデックス、ANR、機密属性、RODC フィルター属性セットの 4つは、いずれも属性の定義の `searchFlags` の別々のビットで指定します[[17]](#ch15-ref-17)[[28]](#ch15-ref-28)。PAS は、ほかの 4つの設定とは独立に決まります。ただし ANR のビット（`0x4`）は、インデックスのビット（`0x1`）も立てないと効きません[[17]](#ch15-ref-17)。PAS に入っていてもインデックスがない属性を条件にした GC の検索は遅くなることがあり、逆にインデックスがあっても PAS に入っていない属性は、GC の検索で他ドメインのオブジェクトの条件に使えません（[2.3.3節](#ch15-gc-search-61a016c)）。機密属性を PAS に入れると、値はフォレストのすべての GC に保存され、読めるかどうかは アクセス制御リスト（ACL）だけで守られることになります。

PAS を含む 5つの属性設定がスキーマ定義上で別々に管理される関係を[図15-6](#figure-15-global-catalog-09)に示します。

<a id="figure-15-global-catalog-09" name="figure-15-global-catalog-09"></a>

![図15-6 属性の定義が別々に決める5つの設定](../images/15-global-catalog-09.png)

**図15-6**　属性の定義が別々に決める5つの設定

[図15-6](#figure-15-global-catalog-09)のとおり、スキーマの属性定義では、PAS、インデックス、ANR、機密属性、RODC フィルター属性セットの 5つを別々の値で指定します。PAS は `isMemberOfPartialAttributeSet` で決まり、インデックス、ANR、機密属性、RODC フィルター属性セットの 4つは `searchFlags` の各ビットで指定します。PAS は、ほかの 4つの設定に連動しないため、PAS に追加してもインデックスは付かず、インデックスを付けても PAS には入りません。ANR だけは、インデックスのビットも立てないと効きません。

PAS に属性を加えるには、スキーマの属性定義を変更します。スキーマはフォレストで1つなので、この変更はフォレストのすべての GC に影響します。変更した定義が複製で各 GC に届いても、それだけで部分レプリカに新しい属性の値が入るわけではありません。各 GC は、各ドメインの既存のオブジェクトについて、加わった属性の値をそのドメインのレプリカから改めて受け取る必要があります（[3.2.1節](#ch15-pas-changes-411ac72)）。そのため、定義の変更から、すべての GC でその属性を検索できるようになるまでには時間差があります。

PAS に入れた属性は、フォレストのすべてのドメインのオブジェクトについてすべての GC に保存され、値が変わるたびにすべての GC へ複製されます。そのため、加える属性の値が大きいほど、値の数が多いほど、変更が多いほど、全 GC のディスク、メモリー、複製の帯域、バックアップの大きさへの影響が大きくなります。GC に入れるのに向くのは、フォレストのどこにあるかわからないオブジェクトを探すのに必要な属性か、完全なオブジェクトを読めなくても値を読めることに価値がある属性で、さらに変更が少なく値が小さいものです[[12]](#ch15-ref-12)。小さな真偽値を 1つ加えるのと、大きな多値やバイナリの属性を加えるのとでは、影響の大きさが違います。PAS に加えると、アプリケーションが保存ドメインの DC へ問い合わせ直す手間（[2.3.1節](#ch15-gc-search-dd12300)の最後の段落）が省けますが、その効果と、全 GC で増える保存と複製の負荷とを比べて決めます。

<a id="ch15-screen-verify-14-02-section" name="ch15-screen-verify-14-02-section"></a>
<a id="ch15-observe-pas-attribute-count" name="ch15-observe-pas-attribute-count"></a>

#### 2.2.4 スキーマに定義された PAS の属性の表示

`isMemberOfPartialAttributeSet=TRUE` が設定された属性定義の総件数と代表的な属性の所属は、`dc01` のスキーマ NC 直下を検索すると表示できます。

```powershell
$schema = (Get-ADRootDSE -Server 'dc01').schemaNamingContext
$p = Get-ADObject -Server 'dc01' -SearchBase $schema -SearchScope OneLevel `
    -LDAPFilter '(&(objectClass=attributeSchema)(isMemberOfPartialAttributeSet=TRUE))' `
    -Properties lDAPDisplayName |
    Select-Object -ExpandProperty lDAPDisplayName
"Total PAS attributes: $($p.Count)"
'userPrincipalName', 'objectSid', 'telephoneNumber', 'info', 'msDS-Cached-Membership' |
    ForEach-Object { [pscustomobject]@{ Attribute = $_; InPAS = ($p -contains $_) } } |
    Format-Table -AutoSize
($p | Sort-Object | Select-Object -First 12) -join ', '
```

<a id="ch15-screen-verify-14-02" name="ch15-screen-verify-14-02"></a>

![画面15-2 スキーマから PAS の属性数と所属を読む](../images/captures/VERIFY-15-02.png)

**画面15-2**　スキーマから PAS の属性数と所属を読む

<a id="ch15-screen-verify-14-23" name="ch15-screen-verify-14-23"></a>

![画面15-3 スキーマ上の GC 部分属性セット（PAS）登録属性の総数と代表属性一覧](../images/captures/VERIFY-15-23.png)

**画面15-3**　スキーマ上の GC 部分属性セット（PAS）登録属性の総数と代表属性一覧

スキーマ NC の直下から `isMemberOfPartialAttributeSet=TRUE` の `attributeSchema` を検索し、その件数と代表的な属性を調べると、[画面15-2](#ch15-screen-verify-14-02)と[画面15-3](#ch15-screen-verify-14-23)のようになります。総件数は `201` で、Windows Server 2025 の既定スキーマでは PAS に 201個の属性（`altSecurityIdentities`、`cn`、`description`、`displayName`、`distinguishedName`、`dNSHostName` など）が入っていることがわかります。[画面15-2](#ch15-screen-verify-14-02)の比較表では、`userPrincipalName`、`objectSid`、`telephoneNumber` が `True`、`info` と `msDS-Cached-Membership` が `False` です。名前、識別子、連絡先のように他ドメインから探す必要のある属性は PAS に入り、メモ欄の `info` や、DC がユニバーサルグループのキャッシュに使う `msDS-Cached-Membership`（[2.5.1節](#ch15-ugmc-b1891c1)）は入りません。件数と内容はスキーマの拡張や変更で変わるので、自分のフォレストの PAS を知るには同じ検索を実行します。

<a id="ch15-observe-five-attr-flags" name="ch15-observe-five-attr-flags"></a>

#### 2.2.5 属性定義における PAS・インデックス・ANR・機密・RODC フィルターの組み合わせの表示

`isMemberOfPartialAttributeSet`（PAS）と `searchFlags` の各ビット（インデックス・ANR・機密・RODC フィルター属性セット）が属性ごとにどう組み合わされているかは、代表的な 5属性と RODC フィルター属性セットの総件数を照会すると確認できます。

```powershell
$schema = (Get-ADRootDSE -Server dc01).schemaNamingContext
$filter = '(|(lDAPDisplayName=telephoneNumber)(lDAPDisplayName=info)(lDAPDisplayName=displayName)(lDAPDisplayName=userPrincipalName)(lDAPDisplayName=msFVE-RecoveryPassword))'
Get-ADObject -Server dc01 -SearchBase $schema -LDAPFilter $filter `
    -Properties lDAPDisplayName, isMemberOfPartialAttributeSet, searchFlags |
    Select-Object lDAPDisplayName,
                  @{n='PAS';e={[bool]$_.isMemberOfPartialAttributeSet}},
                  @{n='Index';e={[bool]($_.searchFlags -band 1)}},
                  @{n='ANR';e={[bool]($_.searchFlags -band 4)}},
                  @{n='Confidential';e={[bool]($_.searchFlags -band 128)}},
                  @{n='RODCFiltered';e={[bool]($_.searchFlags -band 512)}} |
    Format-Table -AutoSize
$cnt = (Get-ADObject -Server dc01 -SearchBase $schema -LDAPFilter '(searchFlags:1.2.840.113556.1.4.803:=512)').Count
"RODC Filtered Attribute Set count: $cnt"
```

<a id="ch15-screen-verify-14-14" name="ch15-screen-verify-14-14"></a>

![画面15-14 代表5属性の PAS・Index・ANR・Confidential・RODCFiltered ビットと総件数](../images/captures/VERIFY-15-14.png)

**画面15-14**　代表5属性の PAS・Index・ANR・Confidential・RODCFiltered ビットと総件数

[画面15-14](#ch15-screen-verify-14-14)では、`telephoneNumber` は PAS に含まれますがインデックスなし、`userPrincipalName` は PAS とインデックスありで ANR なし、`displayName` は PAS・インデックス・ANR がすべて有効です。`msFVE-RecoveryPassword` は PAS に含まれず、`Confidential`（ビット 128）と `RODCFiltered`（ビット 512）がともに有効です。PAS と `searchFlags` の各ビットが、属性ごとに別々に決まっていることがわかります。ANR が有効な `displayName` は、インデックスも有効です。既定スキーマで RODC フィルター属性セットに該当する属性は `24` 件です。

<a id="ch15-replicas-and-pas-19e2217" name="ch15-replicas-and-pas-19e2217"></a>

#### 2.2.6 アプリケーション NC が GC の部分レプリカにならない理由

アプリケーション NC のオブジェクトが PAS に入った属性を使っていても、アプリケーション NC が GC の部分レプリカとして配られることはありません。アプリケーション NC は、動的なデータを指定した DC の間だけで複製するためのものなので、フォレストのすべての GC に配る理由がないからです[[14]](#ch15-ref-14)。GC がアプリケーション NC の完全なレプリカを同時に持つことはできますが、それは GC の機能によるものではなく、そのアプリケーション NC のレプリカとして配置された結果です[[14]](#ch15-ref-14)。

たとえば、DNS のデータを `DomainDnsZones` に保存していても、フォレストのすべての GC が DNS のレコードを PAS の写しとして持つわけではありません。DNS のデータがどの DC にあるかは、DNS サーバーが持つ NC、その NC の `crossRef` のレプリカの一覧（`msDS-NC-Replica-Locations`。[第1章](01-domains-forests.md#ch01-partitions)）、通常の NC の複製で決まります。GC を検索しても DNS の NC の内容はわからないので、DNS のデータがそろっているかは、これらと、DNS サービスの応答から確かめる必要があります。

属性の定義とオブジェクトの保存先の組み合わせによって、GC への配布がどう変わるかをまとめると、次の表のようになります。

| 属性の定義 | オブジェクトの保存先 | GC への配布の扱い |
|---|---|---|
| `isMemberOfPartialAttributeSet = TRUE` | ドメイン NC | 他ドメインの GC が持つ部分レプリカへ複製される |
| `isMemberOfPartialAttributeSet = FALSE` | ドメイン NC | 自ドメインの完全レプリカには保存されるが、他ドメインの GC へは複製されない |
| `isMemberOfPartialAttributeSet = TRUE` | アプリケーション NC | PAS に入っていても全 GC へは配られず、その NC の指定レプリカだけに保存される |
| `isMemberOfPartialAttributeSet = FALSE` | アプリケーション NC | その NC の指定レプリカの間だけで複製される |
| PAS 設定の有無を問わず | 構成 NC・スキーマ NC | 全 DC が共有する NC として複製される（ドメインの部分レプリカとは別） |

この違いは、容量を見積もるときの判断材料にもなります。DC を GC にした後でデータベースが大きくなったとき、その理由には、他ドメインの部分レプリカの追加、DNS などのアプリケーション NC の追加、新しいインデックス、元のドメイン自体の成長があり得ます。GC の指定と DNS サーバーの構成の変更を同じ時期に行うと、どちらがどれだけ増やしたのかがわからなくなるので、変更の記録を残してください。

<a id="ch15-observe-full-vs-partial-nc" name="ch15-observe-full-vs-partial-nc"></a>

#### 2.2.7 完全レプリカ・部分レプリカとアプリケーション NC 配置の表示

GC を兼ねる親ドメイン DC の `msDS-hasMasterNCs` と `hasPartialReplicaNCs`、および `CN=Partitions` の `msDS-NC-Replica-Locations` を並べると、子ドメインのアプリケーション NC（`DomainDnsZones`）が GC の部分レプリカに入らないことが表示されます。

```powershell
$dsa = (Get-ADDomainController -Identity dc01 -Server dc01).NTDSSettingsObjectDN
Get-ADObject -Identity $dsa -Server dc01 `
    -Properties msDS-hasMasterNCs, hasPartialReplicaNCs |
    Format-List msDS-hasMasterNCs, hasPartialReplicaNCs
$cfg = (Get-ADRootDSE -Server dc01).configurationNamingContext
Get-ADObject -Server dc01 -SearchBase "CN=Partitions,$cfg" -LDAPFilter '(objectClass=crossRef)' `
    -Properties nCName, msDS-NC-Replica-Locations |
    Where-Object { $_.nCName -like 'DC=DomainDnsZones,*' } |
    Format-List nCName, msDS-NC-Replica-Locations
```

<a id="ch15-screen-verify-14-13" name="ch15-screen-verify-14-13"></a>

![画面15-13 GC の完全・部分レプリカと子ドメイン DomainDnsZones の配置先](../images/captures/VERIFY-15-13.png)

**画面15-13**　GC の完全・部分レプリカと子ドメイン DomainDnsZones の配置先

[画面15-13](#ch15-screen-verify-14-13)では、`DC01` の `hasPartialReplicaNCs` に含まれるのは子ドメインのドメイン NC だけであり、子ドメインの `DomainDnsZones` は `DC01` の完全レプリカにも部分レプリカにも入っていません。`CN=Partitions` の `crossRef` でも、子ドメイン `DomainDnsZones` の `msDS-NC-Replica-Locations` は子ドメイン DC（`EMEA-DC01`）のみとなっており、アプリケーション NC が GC の部分レプリカの対象外であることが確認できます。

さらに詳しく：[3.2 PAS の変更と部分レプリカへの反映](#ch15-pas-changes)

実機で確かめる：[4.2 部分レプリカと完全レプリカの属性差を確認する](#ch15-observe-replicas-and-pas)

<a id="ch15-gc-search" name="ch15-gc-search"></a>

### 2.3 GC の検索

GC の検索は通常の LDAP 検索と同じ操作ですが、接続するポートによって検索の対象になるレプリカが変わり、条件と結果に使える属性が PAS に限られます。フィルターの評価、コントロール、制限などの LDAP 検索の規則自体は通常の LDAP 検索と共通です（[第17章](17-directory-search.md#ch17-filter-evaluation)）。

<a id="ch15-gc-search-dd12300" name="ch15-gc-search-dd12300"></a>

#### 2.3.1 接続するポートによる検索の対象の違い

同じ DC に接続しても、どのポートに接続するかで、検索の対象になるデータが変わります。GC としての LDAP は TCP 3268 で、TLS を使う場合は TCP 3269 で受け付けます。通常のドメインの LDAP は TCP 389、TLS を使う [LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）は TCP 636 です[[1]](#ch15-ref-1)[[11]](#ch15-ref-11)。389 に接続すると、その DC が完全なレプリカとして持つ NC（自ドメイン、構成、スキーマ、アプリケーション NC）が全属性で検索の対象になり、他ドメインの部分レプリカは対象になりません。3268 に接続すると、すべてのドメイン NC に加えて構成 NC とスキーマ NC が検索の対象になりますが（アプリケーション NC は対象外）、検索の条件に使える属性も、結果として返る属性も、PAS の属性に限られます[[19]](#ch15-ref-19)[[29]](#ch15-ref-29)。そのため、同じサーバーでも、ポートと検索のベース DN・範囲（scope）の組み合わせによって、使われるレプリカ、リフェラル（参照応答）の返し方、返せる属性が変わります。

同じ DC であっても、389番と 3268番のどちらへ接続するかによって検索対象となるレプリカが変わります（[図15-7](#figure-15-global-catalog-10)）。

<a id="figure-15-global-catalog-10" name="figure-15-global-catalog-10"></a>

![図15-7 ポートで変わる検索の対象](../images/15-global-catalog-10.png)

**図15-7**　ポートで変わる検索の対象

[図15-7](#figure-15-global-catalog-10)で対比したとおり、389番ポートへ接続した場合は、DC が完全レプリカとして持つアプリケーション NC、構成 NC、スキーマ NC および自ドメインの NC が全属性で検索対象になり、他ドメインの部分レプリカには届きません。一方、3268番ポートへ接続すると、アプリケーション NC を除く構成 NC・スキーマ NC と全ドメイン NC を横断して検索できますが、検索条件にも取得結果にも PAS の属性しか使えません。なお、どちらのポートでも、検索のベース DN、範囲、条件と呼び出し元の ACL によって返る結果が絞られます。

接続の種類ごとに、検索の対象と注意点を比較します。

| 接続 | 主な意味 | 注意 |
|---|---|---|
| ドメイン LDAP | サーバーが持つ対象 NC の操作 | 他ドメインを要求するとリフェラル（参照応答）などが必要 |
| GC LDAP | GC のドメインレプリカを横断した発見 | 他ドメインの属性は部分属性セット（PAS）に制約される |
| GC LDAP での自ドメイン | GC は自ドメインの完全レプリカを持つ | 保存は完全だが、3268 での検索では他ドメインと同じく PAS の属性だけが対象になる[[19]](#ch15-ref-19) |
| GC でない DC の 3268 | GC として待ち受けていない | 389 では普通に検索できても、3268 には接続できない |

検索のベース DN に、フォレストのどの NC にも当たらない上位の DN を指定したときも、ポートで結果が変わります。Windows Server 2025 の GC（フォレストルートドメイン `ad.example.com` と子ドメイン `eu.ad.example.com` を持つフォレスト）に、`System.DirectoryServices.Protocols` で `(sAMAccountName=Administrator)` を subtree で検索すると、次のようになります。

| ポート | 起点 | 結果 |
|---|---|---|
| 3268 | `DC=com`、`DC=example,DC=com`、空、`DC=ad,DC=example,DC=com` | どれも成功し、親と子のドメインの `Administrator` の2件 |
| 389 | `DC=com` | 0件で、リフェラル `ldap://com/DC=com` |
| 389 | `DC=example,DC=com` | 0件で、リフェラル `ldap://example.com/DC=example,DC=com` |
| 389 | 空（subtree） | `noSuchObject`（`0000208D: NameErr`） |

GC の 3268 は、フォレストの上位の DN を起点にしても、その下にある NC をまとめて検索します。389 では、DC が持たない上位の名前に対して、DNS 名の形のリフェラル（検索を別のサーバーへ向け直す応答）を返します。Active Directory モジュールでは、フォレストのパーティションに属さない DN を起点にできません。`Get-ADObject -Server <GC>:3268 -SearchBase 'DC=com'` は、起点がフォレストのパーティションに属さないというエラー（`The supplied distinguishedName must belong to one of the following partition(s)`）になります。空の起点（`-SearchBase ''`）を指定した 3268 の検索は、モジュールでもエラーにならず、オブジェクトが返ります。

GC が返せる属性は、GC が持つ PAS の属性だけです。必要な属性が PAS にない場合、アプリケーションはまず GC の検索でオブジェクトの識別名（DN）やグローバル一意識別子（GUID）を得て、そこからオブジェクトのドメインを判断し、そのドメインの DC に改めて接続して完全なレプリカから属性を読む必要があります[[12]](#ch15-ref-12)。PAS にない属性を結果に求めてもエラーは返らず、その属性が結果に出ないだけなので[[19]](#ch15-ref-19)、この二段階の処理を組み込まないと、属性が欠けていることに気づきにくくなります。GC が下位参照（subordinate referral）を返して、PAS にない属性を補うこともありません。

実機で確かめる：[4.3.1 接続ポート389と3268の検索結果の違いを確認する](#ch15-screen-verify-14-03-section)

<a id="ch15-observe-gc-3268-pas-query" name="ch15-observe-gc-3268-pas-query"></a>
<a id="ch15-observe-gc-3268-read-users" name="ch15-observe-gc-3268-read-users"></a>
<a id="ch15-observe-upn-gc-lookup-and-suffixes" name="ch15-observe-upn-gc-lookup-and-suffixes"></a>

#### 2.3.2 親ドメイン GC 経由のフォレスト横断検索と UPN 照会の表示

子ドメイン DC から親ドメイン GC のポート `3268` に対してユーザー検索と UPN 照会を実行すると、単一の GC から複数ドメインのアカウントと `UPNSuffixes` 構成を取得できます（[2.4.5節](#ch15-logon-and-gc-32528b7)）。

```powershell
Get-ADUser -Server 'dc01.ad.example.com:3268' -Filter "SamAccountName -eq 'Administrator'" `
    -Properties userPrincipalName |
    Format-List DistinguishedName, SamAccountName, userPrincipalName
Get-ADObject -Server 'dc01.ad.example.com:3268' -Filter "ObjectClass -eq 'user'" `
    -Properties objectClass | Select-Object -First 8 Name, DistinguishedName | Format-Table -AutoSize
Get-ADUser -Server 'dc01.ad.example.com:3268' -Filter "UserPrincipalName -like '*'" `
    -Properties userPrincipalName |
    Select-Object -First 6 SamAccountName, userPrincipalName | Format-Table -AutoSize
Get-ADForest -Server dc01 | Select-Object Name, UPNSuffixes, Domains | Format-List
```

<a id="ch15-screen-verify-14-17" name="ch15-screen-verify-14-17"></a>

![画面15-19 GC ポート3268 への検索で返る DistinguishedName・SamAccountName・userPrincipalName](../images/captures/VERIFY-15-17.png)

**画面15-19**　GC ポート3268 への検索で返る DistinguishedName・SamAccountName・userPrincipalName

<a id="ch15-screen-verify-14-19" name="ch15-screen-verify-14-19"></a>

![画面15-20 GC ポート3268 への LDAP 検索で返るユーザーオブジェクト一覧](../images/captures/VERIFY-15-19.png)

**画面15-20**　GC ポート3268 への LDAP 検索で返るユーザーオブジェクト一覧

<a id="ch15-screen-verify-14-27" name="ch15-screen-verify-14-27"></a>

![画面15-21 GC 3268 での userPrincipalName 検索結果と Get-ADForest の UPNSuffixes・Domains](../images/captures/VERIFY-15-27.png)

**画面15-21**　GC 3268 での userPrincipalName 検索結果と Get-ADForest の UPNSuffixes・Domains

[画面15-19](#ch15-screen-verify-14-17)では、子ドメインから親ドメイン GC の `:3268` に `SamAccountName -eq 'Administrator'` を問い合わせた結果、親ドメインと子ドメインの両方の `Administrator` エントリが返っています（`sAMAccountName` はドメイン内でのみ一意であり、フォレスト横断では複数一致し得ます）。[画面15-20](#ch15-screen-verify-14-19)と[画面15-21](#ch15-screen-verify-14-27)では、同じ `:3268` からユーザー一覧および `userPrincipalName` を持つアカウントが取得でき、`Get-ADForest` の `UPNSuffixes`（平常時は空欄 `{}`）と `Domains` の 2ドメイン構成と照合できます。

<a id="ch15-gc-search-61a016c" name="ch15-gc-search-61a016c"></a>

#### 2.3.3 PAS にない属性を条件にした検索

PAS にない属性を結果に求めたときよりも誤りやすいのは、他ドメインのオブジェクトについて、PAS にない属性を検索条件（filter）そのものに使ったときです。部分レプリカにはその属性の値が最初からないので、GC はその属性を含む条件を偽として評価します[[19]](#ch15-ref-19)。そのため、結果の属性に値が出ないだけでなく、本来は条件に一致するはずのオブジェクト自体が結果から漏れます。GC の検索が 0件だったときに「該当する利用者はフォレストにいない」と結論する前に、条件に使った属性が PAS に入っているかと、接続したポートを見直す必要があります。

PAS にない属性を条件に含めたとき、GC とユーザーのドメインの DC で結果がどう分かれるかを[図15-8](#figure-15-global-catalog-11)で比べます。

<a id="figure-15-global-catalog-11" name="figure-15-global-catalog-11"></a>

![図15-8 PAS にない属性を条件にすると0件になる](../images/15-global-catalog-11.png)

**図15-8**　PAS にない属性を条件にすると0件になる

[図15-8](#figure-15-global-catalog-11)のとおり、`telephoneNumber` のように PAS に含まれる属性を条件にした場合は、GC でもユーザーのドメインの DC でも同じ 1件が返ります。これに対し、`info` のように PAS に含まれない属性を条件にすると、DC は 1件を返す一方、GC はその属性を持たないため条件を偽と評価して 0件を返します。GC から 0件が返っても、対象のオブジェクトや値が存在しないとは限らない点に注意が必要です。

GC の 3268 では、接続した GC が対象のドメインの完全レプリカを持っていても、条件に使える属性と返る属性は PAS の属性に限られます[[19]](#ch15-ref-19)。それでも、同じ LDAP フィルターを別の GC に送ると、結果が違うことがあります。呼び出し元の[アクセストークン](../GLOSSARY.md#term-access-token)と ACL によって見えるオブジェクトが違い、GC ごとに部分レプリカの複製の進み具合が違い、スキーマや PAS の変更がまだ届いていない GC もあるからです。そのため、1台の GC の検索結果を、フォレスト全体の確定した状態として扱うことはできません。

GC で等値の条件（`(sn=Smith)` のような完全一致）を使う場合は、条件の属性が部分レプリカにあり、比較の規則と ACL が合っていれば、一致するオブジェクトを選べます。中間一致や ANR の検索は、別のインデックスを使ったり複数の属性を対象にしたりすることがあるので、同じ名前を探しているように見えても、どの属性のどの値が比べられるかが変わります。また、部分レプリカにない属性を OR の条件に混ぜても、その部分は偽として評価されるだけで[[19]](#ch15-ref-19)、その属性の値が見つかるようになるわけではありません。

実機で確かめる：[4.3.2 PAS にない属性を条件にした検索結果を確認する](#ch15-screen-verify-14-04-section)

<a id="ch15-gc-search-da8dc84" name="ch15-gc-search-da8dc84"></a>

#### 2.3.4 GC で探して保存ドメインの DC で読む二段階の検索

GC が持つ他ドメインの情報は PAS の属性に限られます。そのため、他ドメインのオブジェクトについて詳しい属性が必要なときは、「まず GC で名前や所在を探し、次にオブジェクトのドメインの DC で詳しい属性を読む」という二段階の検索が基本になります。たとえば、フォレスト全体から `userPrincipalName` で利用者を見つけ、次にその利用者のドメインの DC に接続して、PAS にない業務用の属性を確認します。名前による検索では複数のオブジェクトが一致することがあるので、二段階目で読む相手は DN の文字列だけで決めず、[`objectGUID`](../GLOSSARY.md#term-object-guid) で同じオブジェクトかを確かめます。DN は名前の変更や移動で変わりますが、`objectGUID` は変わらないからです。

GC の検索に必要な入力は、使える GC の接続先、バインドする主体、検索のベース DN、範囲（scope）、条件（filter）、要求する属性、制限と制御です。出力は、一致したエントリと、その中で読める属性、結果の状態です。出力には、パスワードなどの秘密と、アプリケーション NC のオブジェクトは含まれません。`member` などのリンクの値が返るのは、ユニバーサルグループの分だけです。GC が持たない情報は、どんな条件で検索しても返りません。

二段階の検索では、一段階目で `objectGUID`、`distinguishedName`、必要な PAS の属性を取得し、二段階目で保存ドメインの完全なレプリカに接続して、残りの属性を確認します。2つの段階の間にもオブジェクトは移動されたり削除されたりしうるので、2つの結果がフォレスト全体の同じ時点の状態を表しているとは限りません。

二段階の検索でアプリケーションが GC と保存ドメインの DC とどのようにやり取りするかを[図15-9](#figure-15-global-catalog-12)に示します。

<a id="figure-15-global-catalog-12" name="figure-15-global-catalog-12"></a>

![図15-9 GC で探して保存ドメインの DC で読む二段階の検索](../images/15-global-catalog-12.png)

**図15-9**　GC で探して保存ドメインの DC で読む二段階の検索

[図15-9](#figure-15-global-catalog-12)の流れでは、アプリケーションはまず GC へ問い合わせて DN、`objectGUID`、PAS の属性を受け取り、DN から保存ドメインを特定します。続いて、特定したドメインの DC へ改めて接続し、`objectGUID` で同一オブジェクトであることを確かめながら PAS にない残りの属性を取得して、2つの結果を合わせます。

二段階の検索の各段階について、入力、出力、失敗時に確認する項目は次のとおりです。

| 段階 | 入力 | 出力 | 失敗時に確認すること |
|---|---|---|---|
| GC 候補の発見 | フォレスト名、サイト、接続要件 | 接続可能な GC | DNS の SRV レコード、広告状態、サイト構成を確認する |
| バインド | 資格情報と通信保護の指定 | 認証済みセッション | TLS、[Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）、[LDAP 署名](../GLOSSARY.md#term-ldap-signing)、資格情報を確認する |
| PAS 条件での検索 | SearchBase・範囲・条件 | 対象の GUID・DN と PAS の属性値 | 属性が PAS に入っているか、範囲、ACL、複製状態を確認する |
| 完全レプリカの選択 | 対象の保存ドメインと要件 | 保存ドメインの DC | DNS、RODC 利用の可否、書き込み要件を確認する |
| 詳細属性の読み取り | GUID または DN と要求属性 | 完全レプリカ上の属性値 | オブジェクトの移動・削除、ACL、複製の鮮度を確認する |
| アプリケーションでの突き合わせ | 二段階それぞれの取得結果 | 業務で使う対象と属性一式 | 不一致時は再試行するか未確定として扱う |

一段階目で得た DN がオブジェクトの移動で古くなっていても、`objectGUID` で突き合わせれば同じオブジェクトを見つけられます。ただし、GUID でオブジェクトを指定する書き方を受け付けるかどうかは、使う LDAP、Active Directory Service Interfaces（ADSI）、.NET の仕組みによって違うので、使う仕組みで確かめる必要があります。また、2つの段階の間に値が変わることもあるので、一段階目で見つけたからといって、二段階目の結果や、その後の更新まで確定したものとして扱うことはできません。

<a id="ch15-gc-search-bac4a89" name="ch15-gc-search-bac4a89"></a>

#### 2.3.5 大量の結果を受け取る仕組み：ページング、属性値の分割取得、仮想リストビュー（VLV）、ソート

GC に大量の結果を返させる検索では、2つの分割の仕組みを使い分けます。ページング（paged results）は、多数のオブジェクトの結果を一定の件数ずつ分けて受け取る仕組みで、一度に返せる件数の上限を超える結果を受け取るために使います。[属性値の分割取得](../GLOSSARY.md#term-range-retrieval)（range retrieval）は、1つのオブジェクトが持つ大きな多値属性（大きなグループの `member` など）の値を、範囲を指定して少しずつ受け取る仕組みです。どちらも 1回の応答を小さくするためのもので、検索そのものの重さは減らしません。検索の負荷を下げるには、必要な属性だけを要求し、検索のベース DN を絞り、インデックスのある選択性の高い属性を条件にします。この原則は GC でも同じです。GC の台数を増やせば負荷は分散しますが、非効率な検索がかける負荷の合計は減りません。どの GC に接続したかを記録しておくと、結果が GC によって違うときに原因を追いやすいです。

大量の結果を扱う LDAP の仕組みには似たものが多いものの、分けたり整理したりする対象はそれぞれ異なります。各機構が扱う対象と、GC で使うときの注意点を次に整理します。

| 機構 | 分割・整理するもの | GC での注意 |
|---|---|---|
| Paged results | 複数エントリの結果集合 | 接続・cookie・制限。フォレスト全体の固定スナップショットではない |
| Range retrieval | 1エントリの多値 | 返却された範囲名（range）と終端を読む |
| Server-side sort | エントリの並び | 返却属性とソートキー、インデックス、負荷 |
| VLV | 一覧の一部の閲覧位置 | 対応コントロールとインデックス、クライアントの扱い |
| ANR | 複数属性にまたがる名前解決 | PAS・属性インデックス・検索意味 |

ページング（paging）で多くのエントリを受け取っても、あるグループの `member` の値が 1回に返せる上限を超えていれば、その属性については別に分割取得（range retrieval）が必要になります。ページングはエントリの数を分け、分割取得は 1つのエントリの値の数を分けるからです。逆に、分割取得で `member` の値をすべて受け取っても、相手が GC であれば、そのグループのメンバーをすべて持っているとは限りません。他ドメインの部分レプリカには、ユニバーサルグループ以外の `member` は複製されないからです（[2.4.1節](#ch15-logon-and-gc-abd5db2)）。

ページングの cookie は次のページを受け取るための目印であり、すべてのページがフォレスト全体の同じ時点の状態であることを保証するものではありません。検索の途中でオブジェクトが追加、削除、移動されれば、結果に重複や抜けが出ることがあるので、アプリケーションはそれを扱えるように作ります。また、cookie はその検索の条件に結び付いたものなので、検索の条件を変えながら同じ cookie を使い続ける作りにはしません。

`searchFlags` の 0x40ビットは、ADAM と Windows Server 2008 以降では VLV の検索性能を上げるためのインデックスを指定します[[13]](#ch15-ref-13)[[17]](#ch15-ref-17)。以前の世代で予約済みとされたビットでも、現行のスキーマを設計するときは、使うバージョンでの意味を確かめます。

さらに詳しく：[3.1 GC の検索を処理する DSA とデータベース](#ch15-gc-search-1516679)

実機で確かめる：[4.3 接続ポートと PAS による検索結果の違いを確認する](#ch15-observe-gc-search)

<a id="ch15-logon-and-gc" name="ch15-logon-and-gc"></a>

### 2.4 ログオンと GC

複数ドメインのフォレストでは、GC は検索に加えて、ログオンにも使われます。ユーザーを認証する DC は、ログオンの途中で GC に 2つのことを問い合わせます。ユーザーが属するユニバーサルグループと、UPN で指定されたアカウントのあるドメインです。GC を利用できるかどうかがログオンの成否を左右し、問い合わせが必須になる条件、通信経路、GC が使えないときの挙動は、問い合わせごとに違います。チケットとアクセストークンに SID が組み込まれる過程そのものは、[第31章](31-kerberos.md#ch31-pac-and-authorization)から[第37章](37-access-tokens.md#ch37-logon-token)までで扱います。

<a id="ch15-logon-and-gc-abd5db2" name="ch15-logon-and-gc-abd5db2"></a>

#### 2.4.1 ユニバーサルグループの所属を GC から得る理由

ユーザーがログオンすると、DC はそのユーザーが属するグループの SID を集めて、アクセストークンの元になる情報を作ります。グローバルグループのメンバーは同じドメインのアカウントとグループに限られるため、ユーザーのドメインの DC が自分のレプリカだけで判断します。一方、ユニバーサルグループはフォレスト内のどのドメインのアカウントやグループもメンバーに含められ、グループ自体もどのドメインにでも置けます。そのため、ドメイン A のユーザーが、ドメイン B に作られたユニバーサルグループのメンバーであることがあります。B のグループの `member` は B の NC にあるので、A の DC は自分の完全レプリカだけでは、ユーザーが属するユニバーサルグループをすべて知ることはできません[[1]](#ch15-ref-1)。

そこで、ユーザーを認証する DC は GC に問い合わせて、ユーザーが属するユニバーサルグループの SID を得ます。GC は、フォレストのすべてのドメインのユニバーサルグループについて、メンバーシップの情報を持っているからです[[1]](#ch15-ref-1)。ただし、GC の他ドメインの部分レプリカに `member` の値が複製されるのはユニバーサルグループだけで、グローバルグループとドメインローカルグループのメンバーは入りません[[1]](#ch15-ref-1)。そのため、GC でユーザーの `memberOf` を読んでも、ユーザーのトークンに入るグループの SID がすべてわかるとは限りません（[画面15-7](#ch15-screen-verify-14-11)）。

グループの種類によって GC の部分レプリカに member が複製されるかどうかの違いを[図15-10](#figure-15-global-catalog-14)に示します。

<a id="figure-15-global-catalog-14" name="figure-15-global-catalog-14"></a>

![図15-10 ユニバーサルグループの member だけが GC に複製される](../images/15-global-catalog-14.png)

**図15-10**　ユニバーサルグループの member だけが GC に複製される

[図15-10](#figure-15-global-catalog-14)では、グローバルグループ、ドメインローカルグループ、ユニバーサルグループの 3種類のうち、他ドメインの GC 部分レプリカに `member` 属性まで複製されるのはユニバーサルグループだけです。グローバルグループやドメインローカルグループの所属は各ドメインの DC 側で判断できますが、フォレスト全体でメンバーを持ち得るユニバーサルグループだけは、ユーザーを認証する DC が GC に問い合わせて所属を展開します。

処理の流れを大まかに言うと、認証する DC は、ユーザーの SID、必要なら [SID 履歴](../GLOSSARY.md#term-sid-history)、ユーザーが属するグローバルグループの SID など、自ドメインのレプリカでわかる SID をそろえ、それをもとに GC から、入れ子も含めたユニバーサルグループの SID を得ます。ドメインローカルグループは、そのグループのあるドメインの中でしかアクセス許可に使えないので、そのドメインの DC が自分のレプリカで所属を判断できます[[1]](#ch15-ref-1)。GC がフォレストのすべてのドメインローカルグループの所属をまとめて返すわけではありません（[2.7.1節](#ch15-access-and-ports-e7135c3)）。

実機で確かめる：[4.4.1 ログオン時に DC が GC へグループ情報を問い合わせる通信を確認する](#ch15-screen-verify-14-05-a-section)

<a id="ch15-observe-member-attr-gc-pas" name="ch15-observe-member-attr-gc-pas"></a>

#### 2.4.2 スキーマ上の member 属性の PAS 定義の表示

スキーマ NC 上の `member` 属性の `isMemberOfPartialAttributeSet` 値とオブジェクト識別子（OID）は、次のコマンドで表示できます（[2.2.3節](#ch15-replicas-and-pas-91d827a)）。

```powershell
$sch = (Get-ADRootDSE -Server dc01).schemaNamingContext
@('member', 'isMemberOfPartialAttributeSet') | ForEach-Object {
    $a = Get-ADObject -Server dc01 -SearchBase $sch -LDAPFilter "(lDAPDisplayName=$_)" `
        -Properties isMemberOfPartialAttributeSet, attributeID
    [pscustomobject]@{
        Attr     = $_
        InGC_PAS = $a.isMemberOfPartialAttributeSet
        OID      = $a.attributeID
    }
} | Format-Table -AutoSize
```

<a id="ch15-screen-verify-14-18" name="ch15-screen-verify-14-18"></a>

![画面15-22 スキーマ NC における member 属性の isMemberOfPartialAttributeSet 値と OID](../images/captures/VERIFY-15-18.png)

**画面15-22**　スキーマ NC における member 属性の isMemberOfPartialAttributeSet 値と OID

[画面15-22](#ch15-screen-verify-14-18)では、スキーマ定義上 `member` 属性（OID `2.5.4.31`）の `isMemberOfPartialAttributeSet` が `True` になっています。ただし、`isMemberOfPartialAttributeSet` が `True` でも（画面の `InGC_PAS`）、他ドメインの部分レプリカへ `member` のリンク値が複製されるのはユニバーサルグループに限られます。グローバルグループとドメインローカルグループの `member` は、他ドメインの部分レプリカへ複製されません（[4.4.2節](#ch15-screen-verify-14-11-section)、[2.7.2節](#ch15-observe-domainlocal-groups-filter)）。

<a id="ch15-logon-and-gc-d088bd9" name="ch15-logon-and-gc-d088bd9"></a>

#### 2.4.3 入れ子のグループを例にした SID の展開

例として、A の利用者 U が A のグローバルグループ G に入り、G が B のユニバーサルグループ V に入り、V が C のリソース側のドメインローカルグループ L に入っているとします。この構成では、U のアカウントの情報、G の `member`、V の `member`、L の `member` は、それぞれ別のドメインに保存されています（U と G は同じ A）。

U がログオンすると、A の DC は U の SID と、A のレプリカでわかる G の SID をそろえ、GC からユニバーサルグループの関係を得て V の SID を加えます（[2.4.1節](#ch15-logon-and-gc-abd5db2)）。C のリソースにアクセスするときは、C の側で、C のドメインローカルグループである L の SID が加わります。GC が、フォレストのすべてのドメインローカルグループを U のログオンの一覧にまとめて加えるわけではありません[[1]](#ch15-ref-1)。

この入れ子構成で、どの SID がどのドメインのどの処理で追加されるのかを[図15-11](#figure-15-global-catalog-15)に示します。

<a id="figure-15-global-catalog-15" name="figure-15-global-catalog-15"></a>

![図15-11 入れ子のグループと SID が加わる場所](../images/15-global-catalog-15.png)

**図15-11**　入れ子のグループと SID が加わる場所

[図15-11](#figure-15-global-catalog-15)のとおり、U、G、V、L の所属の連なりに対応する SID は、段階ごとに別の場所で加わります。まずドメイン A の DC が自ドメインのレプリカから U と G の SID を集め、次に同じ A の DC が GC の情報を参照してドメイン B のユニバーサルグループ V の SID を加えます。最後に、ドメイン C のリソースへアクセスした時点で、C の側がドメインローカルグループ L の SID を追加します。

この例に出てくるオブジェクトの保存先と役割をまとめると、次の表のようになります。

| オブジェクト | 保存ドメイン | 主な意味 |
|---|---|---|
| U: ユーザー | A | 認証されるアカウント |
| G: グローバルグループ | A | A のアカウントをまとめる |
| V: ユニバーサルグループ | B | フォレストの複数ドメインをまたぐ集合 |
| L: ドメインローカルグループ | C | C のリソースで権限を割り当てる集合 |
| リソース ACL | C のリソースサーバーなど | L その他の SID と要求権限を照合 |

V から G を外したとき、その変更は別々の段階で伝わります。まず B の DC で変更が受け付けられ、複製で各 GC の V の情報が更新されます。UGMC を使う A の DC では、キャッシュが更新されるまで古い一覧が使われます。U のトークンは U が再びログオンするまで変わらず、C で開いているセッションもそのまま残ります（[2.5.7節](#ch15-ugmc-54bbba8)）。B と GC の V の情報が新しくなっていても、A の GC でない DC が使うキャッシュが古ければ、U のログオンで作られる一覧にはまだ V の SID が入ります。このように、グループの変更は、B の DC、GC、UGMC のキャッシュ、トークンの順に別々の時点で反映されます。ログオンのための GC の利用は、人名検索のような単純な検索とは、可用性と整合性の条件が違います。

<a id="ch15-logon-and-gc-a6d5518" name="ch15-logon-and-gc-a6d5518"></a>

#### 2.4.4 GC で読める memberOf の範囲

`memberOf` はバックリンクで、グループの `member`（フォワードリンク）から逆にたどって作られます。そのため、`memberOf` に何が現れるかは、問い合わせた DC がどのグループの `member` を持っているかで決まります。GC で `memberOf` を読むには、`memberOf` とそれに対応する `member` の両方が GC に含まれている必要があります[[21]](#ch15-ref-21)。他ドメインの部分レプリカにはユニバーサルグループの `member` しか複製されないので（[2.4.1節](#ch15-logon-and-gc-abd5db2)）、GC でユーザーの `memberOf` を読むと、そのユーザーとグループが GC の自ドメインにあるか他ドメインにあるかによって、現れるグループが違います。GC で、グローバル、ドメインローカル、ユニバーサルのすべての所属を同じように列挙できるわけではありません。

GC の検索だけで答えられると誤解しやすい問いと、GC だけでは判断できない理由を次に挙げます。

| 問い | GC だけでは判断できない理由 |
|---|---|
| このユーザーが直接入るすべてのグループは何か | グローバル・ドメインローカルグループの他ドメイン `member` は部分レプリカに複製されず、プライマリグループも `memberOf` に出ないため |
| このユーザーが入れ子で入るすべてのグループは何か | 入れ子の展開は直接の `memberOf` の列挙だけでは得られないため |
| このグループのすべてのメンバーは誰か | ユニバーサルグループ以外は他ドメイン GC に `member` が複製されず、大人数では分割取得（range retrieval）も要るため |
| このユーザーがリソース側で持つ権限は何か | リソース側ドメインのドメインローカルグループと ACL、現在のトークン状態で決まるため |
| ある属性に値が設定されていないか | 属性が部分属性セット（PAS）外の場合や、ACL・削除状態・初期同期未完了でも空に見えるため |
| この [サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）の所有者が唯一か | SearchBase の範囲外、複製遅延中の重複、アカウント移動の途中があり得るため |

GC の検索の結果が不完全でも、データが壊れているとは限りません。上の表のように、GC がもともと持たない情報や、検索の範囲の外にある情報は、結果に現れないからです。たとえば、検索のベース DN をユーザーのいる [組織単位](../GLOSSARY.md#term-ou)（OU）にすると、別の OU にあるグループは範囲の外になります。結果が足りないと思ったら、求める情報がどのクラスのどの属性にあり、それが計算で作られる属性かどうかを先に調べます。

実機で確かめる：[4.4.2 memberOf の一覧は問い合わせ先 DC で異なる](#ch15-screen-verify-14-11-section)

<a id="ch15-logon-and-gc-32528b7" name="ch15-logon-and-gc-32528b7"></a>

#### 2.4.5 UPN からアカウントのドメインを見つける処理

ログオン名に UPN が使われたとき、DC は資格情報を検証する前に、アカウントがどのドメインにあるかを知る必要があります。

UPN でログオンする際に、DC が GC へ何を問い合わせ、どこで認証が行われるかを[図15-12](#figure-15-global-catalog-02)に示します。

<a id="figure-15-global-catalog-02" name="figure-15-global-catalog-02"></a>

![図15-12 ログオンで GC を利用する2つの目的](../images/15-global-catalog-02.png)

**図15-12**　ログオンで GC を利用する2つの目的

[図15-12](#figure-15-global-catalog-02)が示すように、UPN ログオンでは「アカウントの所在を調べる処理」「保存ドメインで資格情報を検証する処理」「ユニバーサルグループの情報を得る処理」の 3つに分かれ、GC を使うのは最初と最後の 2つです。GC で UPN を見つけても、GC 自身がパスワードを検証するわけではありません。GC が答えるのはアカウントがどのドメインにあるかまでであり、実際のパスワード検証は保存ドメインの DC が行ったうえで、改めて GC からユニバーサルグループの SID を取得します。

UPN の `@` より後ろの部分（UPN サフィックス）は、アカウントが保存されているドメインの DNS 名と同じとは限りません。フォレストに代替の UPN サフィックスを登録すれば、どのドメインのユーザーにもそのサフィックスを付けられるからです。たとえば、`eu.ad.example.com` に保存されたユーザーに `user01@example.com` という UPN を付けると、サフィックスの `example.com` からはアカウントのドメインがわかりません。UPN でのログオンを受けた DC は、サフィックスが自ドメインの名前と一致しない場合や、一致しても自ドメインにアカウントが見つからない場合に、GC で `userPrincipalName` を検索してユーザーの DN を得て、そこからアカウントのドメインを判断します。認証はそのドメインの DC で行われます[[1]](#ch15-ref-1)。

UPN ログオンを受けた DC が GC へ問い合わせるかどうかを判断する流れを[図15-13](#figure-15-global-catalog-16)に示します。

<a id="figure-15-global-catalog-16" name="figure-15-global-catalog-16"></a>

![図15-13 UPN のログオンで GC に問い合わせる場合](../images/15-global-catalog-16.png)

**図15-13**　UPN のログオンで GC に問い合わせる場合

[図15-13](#figure-15-global-catalog-16)のとおり、UPN のログオンを受けた DC が GC を使わずに済ませられるのは、サフィックスが自ドメイン名と一致し、かつ自ドメイン内に該当アカウントが見つかった場合だけです。サフィックスが自ドメインと異なる場合や、一致しても自ドメインで見つからない場合は、GC で `userPrincipalName` を検索して DN からアカウントのドメインを特定し、そのドメインの DC で認証を進めます。なお、別フォレストの UPN は自フォレストの GC には存在しません。

ログオン名の形ごとに、DC が判断することと GC との関係をまとめると、次の表のようになります。

| ログオン名の例 | DC が判定すること | GC との関係 |
|---|---|---|
| `A\user01` | ドメイン A のアカウント名前空間 | ドメインは明示されているが、複数ドメイン環境ではユニバーサルグループの SID 取得に GC が要る |
| `user01@a.ad.example.com` | 暗黙または明示の UPN の解決 | 自ドメインで見つかれば所在解決に GC は不要、見つからなければ GC で検索する |
| `user01@example.com` | 代替 UPN サフィックスからの保存ドメイン特定 | GC で `userPrincipalName` を検索して DN から保存ドメインを決める |
| 別フォレストの UPN サフィックス | 信頼の名前サフィックスルーティングと相手フォレストの DC | 相手フォレストのアカウントは自フォレストの GC には存在しない |
| 単一ドメインフォレストでの UPN | 自ドメイン内のアカウント解決 | ログオンには GC 不要だが、TCP 3268 の検索応答には GC 指定が要る |

UPN でのログオンが失敗したときは、この流れのどの段階で止まったかによって原因が違います。GC を検索する段階では、同じ UPN が複数のアカウントに付いていないか、アカウントの最新の UPN が GC に複製されているかが問題になります。ドメインが決まった後の段階では、そのドメインの DC を DNS で見つけられるか、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）に到達できるかが問題になります。フォレストの外のアカウントなら、信頼の名前サフィックスルーティング（この節の最後の段落）も関わります。なお、メールのためにそのサフィックスの MX レコードが DNS にあっても、AD のログオンの経路とは関係がありません。

GC で所在がわかると、認証はそのドメインの DC で進みます。そのため、所在の解決には成功したのに認証が失敗する場合は、資格情報、アカウントの状態、KDC への到達、暗号やポリシー、時刻、RODC が秘密を持っているかといった、認証の側の条件を調べます。GC への TCP の接続の失敗と、KDC による認証の拒否は、起きている段階が違うので、同じ種類のエラーとして扱うことはできません。

UPN の変更とアカウントの移動を同時に行うと、DC ごとの複製の進み具合や、アプリケーションのキャッシュによって、古い名前と新しい名前、古い DN が混じって見えることがあります。古い UPN でまだ見つかるからといって、その場で同じアカウントを作り直して直そうとすると、重複したアカウントができてしまいます。元のオブジェクトの GUID、変更のメタデータ、問い合わせた GC、保存ドメインの状態を照らし合わせて、複製が追いつくのを待てばよいのか、本当に問題があるのかを見分けます。

GC が持つのは自分のフォレストの UPN です。フォレスト間に信頼があっても、相手のアカウントの UPN が自分のフォレストの GC に複製されることはありません。相手のフォレストの UPN でログオンするときは、信頼の名前サフィックスルーティングでサフィックスの所属を判断し、認証の要求を相手に送ります（[第29章](29-trusts.md#ch29-suffix-routing)）。Windows NT や Windows 2000 と NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）による信頼を結ぶ構成では、UPN を使ってフォレスト外のドメインにログオンできない制約がありました[[1]](#ch15-ref-1)。これは現行の[フォレスト信頼](../GLOSSARY.md#term-forest-trust)に一律に当てはまる制約ではありません。

実機で確かめる：[4.4.3 UPN サフィックスと保存ドメインの対応を確認する](#ch15-screen-verify-14-06-section)

<a id="ch15-logon-and-gc-8840c4e" name="ch15-logon-and-gc-8840c4e"></a>

#### 2.4.6 GC への問い合わせが要らない単一ドメインのフォレスト

フォレストにドメインが 1つしかなければ、すべてのアカウントとグループ（ユニバーサルグループも含む）がそのドメインの NC にあり、どの DC もそれを完全に持っています。そのため、ログオンのときに DC が GC に問い合わせる必要はなく、UPN でのログオンも GC なしで処理できます[[1]](#ch15-ref-1)[[2]](#ch15-ref-2)。単一ドメインのフォレストでは、すべての DC を GC にすることが勧められています。ほかのドメインがないので、GC にしても部分レプリカは増えず、ディスク、CPU、複製の量は増えないからです[[2]](#ch15-ref-2)。

ただし、GC でない DC がログオンを処理できても、TCP 3268 の GC の検索に応答できるわけではありません。単一ドメインではすべての DC が仮想的な GC として働きますが、3268 で応答するのは GC に指定した DC だけです[[2]](#ch15-ref-2)。人の検索やプリンターの検索、ユニバーサルグループの展開のように GC を使う機能やアプリケーションは、GC に指定した DC にしか問い合わせません[[2]](#ch15-ref-2)。すべての DC を GC にしておけば、どの DC が 3268 に応答するかを気にする必要がなくなります。

フォレストに 2つ目のドメインを加えると、この前提は崩れます。各 GC は新しいドメインの部分レプリカを持つようになり、DC はログオンのときにユニバーサルグループの情報を GC に問い合わせるようになります。インフラストラクチャマスターを GC に置いてよいかの条件も変わり（[2.8.2節](#ch15-gc-placement-40ba56e)）、GC の配置や、バックアップから回復するときの考え方も変わります（[3.3.1節](#ch15-forest-recovery-9b43ecd)）。単一ドメインのときに問題がなかったという理由だけで、GC の配置をそのまま使い続けることはできません。

<a id="ch15-logon-and-gc-bdd23d0" name="ch15-logon-and-gc-bdd23d0"></a>

#### 2.4.7 GC を利用できないときのログオンと 2種類のキャッシュ

複数ドメインのフォレストで GC に接続できないと、DC はユーザーのユニバーサルグループを確かめられないため、ログオンは原則として失敗します。例外は次のとおりです。

- 単一ドメインのフォレストでは、この目的で GC は不要です（[2.4.6節](#ch15-logon-and-gc-8840c4e)）。
- UGMC を有効にしたサイトでは、有効なキャッシュを持つアカウントが GC なしでログオンできます（[2.5.3節](#ch15-ugmc-9fe52a8)）。
- 端末が資格情報をキャッシュしていれば、その端末に以前ログオンしたユーザーは、キャッシュされた資格情報でログオンできます。
- ドメインの組み込み Administrator（[相対識別子](../GLOSSARY.md#term-rid)（RID）500）は、GC を使わずにログオンできます[[1]](#ch15-ref-1)[[25]](#ch15-ref-25)[[26]](#ch15-ref-26)。

フォレスト回復の初期段階などで GC でない DC を最初に復元し、一般の管理者アカウントでログオンする必要がある場合に備えて、DC のレジストリ `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` に `IgnoreGCFailures`（`REG_DWORD`）があります。既定値 `0` はログオンに GC を要求し、`1` は GC へ到達できなくてもユニバーサルグループの検証なしでログオンを許可します。`1` では、ユニバーサルグループに設定した拒否の [アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）も評価されなくなるため、通常の運用では `0` のままにします[[25]](#ch15-ref-25)[[26]](#ch15-ref-26)。いずれも特定の条件に限られ、通常時に GC なしで一般の利用者全員がログオンできるわけではありません。

GC に到達できない状況でログオンが成立するかどうかの分岐を[図15-14](#figure-15-global-catalog-17)に示します。

<a id="figure-15-global-catalog-17" name="figure-15-global-catalog-17"></a>

![図15-14 GC に届かないときログオンできるか](../images/15-global-catalog-17.png)

**図15-14**　GC に届かないときログオンできるか

[図15-14](#figure-15-global-catalog-17)から分かるとおり、GC に接続できなくても、単一ドメインのフォレストであれば DC が自分で所属を判断できるためログオンできます。複数ドメインのフォレストでは、UGMC の有効なキャッシュが残っている場合に限り、保存済みの一覧を使ってログオンを継続できますが、キャッシュがなければ原則としてログオンできません。これとは別に、以前にその端末へログオンした利用者であれば端末側のキャッシュ資格情報でサインイン自体はできますが、DC を経ていないためドメインで新しく認証されたことにはなりません。

**端末のキャッシュされたドメイン資格情報**は、以前のログオンの情報を端末に保存しておき、DC に接続できないときでもその端末を使えるようにする、端末側の仕組みです。DC での認証を経ないので、ドメインで新しく認証されたことにはならず、その後のグループの変更やパスワードの変更は反映されません。ネットワーク上のリソースへ新しく接続するときには、改めて DC での認証が必要になります。

**Universal Group Membership Caching（UGMC）** は、DC 側の仕組みです。DC が GC から得たユーザーのグループの SID の一覧（ユニバーサルグループだけでなく、グローバルグループの SID も含む）を保存しておき、次のログオンでは GC に問い合わせずにそれを使います[[1]](#ch15-ref-1)。保存するのはグループの一覧だけなので、パスワードの検証は毎回 DC で行われます。また、UGMC は GC のフォレスト全体の検索を代わりに行うものではありません。拠点で動く AD の検索アプリケーションが GC を必要とするなら、UGMC を有効にしても解決しません[[1]](#ch15-ref-1)[[2]](#ch15-ref-2)。

さらに詳しく：[3.4 サイト アフィニティだけが複製される仕組み](#ch15-ugmc-2a11c0c)、[3.5 更新の間隔、鮮度の許容期間、親和性の維持期間](#ch15-ugmc-5af41c4)

実機で確かめる：[4.4 グループ所属の取得先と UPN の解決結果を確認する](#ch15-observe-logon-and-gc)

<a id="ch15-ugmc" name="ch15-ugmc"></a>

### 2.5 ユニバーサルグループのメンバーシップのキャッシュ（UGMC）

拠点の DC を GC にしない場合、その DC はログオンのたびに WAN の向こうの GC へ問い合わせることになり、WAN が切れるとログオンを処理できなくなります。[2.4.7節](#ch15-logon-and-gc-bdd23d0)で触れた UGMC は、DC が GC から得たグループの一覧を保存しておき、次のログオンで使うことで、この依存を減らす仕組みです。キャッシュの保存場所、作成・更新の契機、有効期限がオフライン時の動作を決めます。

<a id="ch15-ugmc-b1891c1" name="ch15-ugmc-b1891c1"></a>

#### 2.5.1 サイト単位の有効化とキャッシュを保存する属性

UGMC はサイトごとに有効にする設定です。サイトの NTDS Site Settings オブジェクトで有効にすると、そのサイトの DC（Windows Server 2003 以降）がグループのメンバーシップをキャッシュするようになります。設定は NTDS Site Settings の `options` 属性のビットとして記録され、UGMC だけを有効にしたときの値は 32 です[[1]](#ch15-ref-1)。設定の単位がサイトなので、特定のユーザーだけを対象にすることはできません。また、DC を GC にする設定とは違い、他ドメインの部分レプリカは作られません。キャッシュを更新するときに GC を探すサイトを指定することもできます（[2.5.5節](#ch15-ugmc-ed36c69)）。

UGMC の情報は次の 4つの属性に保存されます。前の 3つはユーザーとコンピューターのオブジェクトの属性で、最後の 1つはサイトの NTDS Site Settings の属性です[[1]](#ch15-ref-1)。

| 属性 | 主な役割 | 複製の注意 |
|---|---|---|
| `msDS-Cached-Membership` | 取得したグローバル／ユニバーサル SID 一覧 | DC ローカルの非複製情報 |
| `msDS-Cached-Membership-Time-Stamp` | 最後のキャッシュ更新時刻 | DC ローカル。鮮度判定に使う |
| `msDS-Site-Affinity` | アカウントが利用したサイトと時刻の情報 | 他 DC が対象を知るために複製される |
| `msDS-Preferred-GC-Site` | 更新先として選んだサイト | 構成 NC の NTDS Site Settings にあり、構成 NC の複製で各 DC に届く |

キャッシュは属性として保存されるので、DC を再起動しても失われません。`msDS-Cached-Membership` は複製されないため、中身は DC ごとに別々です。複製されるのは、アカウントがログオンしたサイトを示す `msDS-Site-Affinity` です。同じサイトのほかの DC はこの値をもとに、自分で GC に問い合わせてキャッシュを作ります[[1]](#ch15-ref-1)。ユーザーがそのサイトで初めてログオンした直後は、認証した DC にしかキャッシュがありません。ほかの DC でキャッシュが作られる前にそちらで認証されると、GC が必要です。Windows Server 2003 の動作では、この時間差が最大 8時間になる場合がありました[[1]](#ch15-ref-1)。

複製されるかどうかは、スキーマの属性の定義にも表れています。`msDS-Cached-Membership` と `msDS-Cached-Membership-Time-Stamp` の `systemFlags` は `0x11` で、複製しない属性を示すビット `0x1` を含みます。`msDS-Site-Affinity` の `systemFlags` は `0x10` で、このビットを含みません[[31]](#ch15-ref-31)[[32]](#ch15-ref-32)[[33]](#ch15-ref-33)。3つの属性はどれも PAS に含まれません[[31]](#ch15-ref-31)[[32]](#ch15-ref-32)。

GC である DC は、ユニバーサルグループのメンバーシップを自分の部分レプリカから直接読めるので、同じ目的のキャッシュを作りません。そのため、UGMC を有効にしたサイトに GC を加えたり、サイトの DC を GC に変えたりすると、その DC ではキャッシュではなくレプリカの情報が使われるようになります。グループの変更がいつ反映されるかは、どちらの情報が使われるかで違うので（[2.5.7節](#ch15-ugmc-54bbba8)）、配置を変える前後では、どの DC がキャッシュを使い、どの DC がレプリカを使うかを把握しておく必要があります。

実機で確かめる：[4.5 UGMC のサイト設定とキャッシュを確認する](#ch15-screen-verify-14-08-a-section)、[4.6 各サイトの UGMC 設定と GC ポート3268への検索通信を確認する](#ch15-observe-site-ugmc-options)

<a id="ch15-ugmc-466c18a" name="ch15-ugmc-466c18a"></a>

#### 2.5.2 初回のログオンでのキャッシュの作成

UGMC を有効にしたサイトで、ある DC が、あるアカウントを初めて認証するときの流れは、大まかに次のとおりです。DC はアカウントを認証し、そのアカウントのキャッシュが自分にないことを確かめます。自ドメインのレプリカからグローバルグループの SID を集め、それを GC に送って、ユニバーサルグループの SID を含む一覧を受け取ります。受け取った一覧と時刻をキャッシュとして保存し、アカウントのサイト アフィニティを記録してから、その一覧をもとに認可の情報を作ります（段階ごとの順序は、次の表に示します）。初回に GC へ到達できなければ、キャッシュを作れないので、ドメインへのログオンはできません[[1]](#ch15-ref-1)。

キャッシュがない DC がアカウントを認証するときは、ユーザーとグローバルグループの SID を自分で用意し、GC からユニバーサルグループの SID を得ます。合わせた一覧は、認証した DC が自分のデータベースに保存します[[1]](#ch15-ref-1)。この一覧がドメイン NC の複製で全 DC に配られるわけではありません（[2.5.1節](#ch15-ugmc-b1891c1)）。処理の順序を次の表に示します。

| 順序 | 主体 | 読み書きする情報 | 失敗時や後続の扱い |
|---|---|---|---|
| 1 | 認証 DC | アカウントと資格情報 | 資格情報の検証に失敗すれば、キャッシュがあってもログオンを拒否する |
| 2 | 認証 DC | `msDS-Cached-Membership` と更新時刻 | キャッシュが空であれば GC への問い合わせに進む |
| 3 | 認証 DC | 自ドメインのユーザー SID とグローバルグループ | 自ドメインの完全レプリカから SID を集める |
| 4 | 認証 DC → GC | ユーザーおよびグローバルグループの SID | GC への到達と必要な リモートプロシージャコール（RPC）通信が成立する必要がある |
| 5 | GC | ユニバーサルグループの所属と入れ子関係 | GC に複製されている部分レプリカから所属を解決する |
| 6 | GC → 認証 DC | グローバル・ユニバーサルグループの SID 一覧 | 認証 DC が認可情報の元になる一覧を受け取る |
| 7 | 認証 DC | `msDS-Cached-Membership` と更新時刻 | 認証 DC 自身のローカルデータベースに保存する（複製されない） |
| 8 | 認証 DC | `msDS-Site-Affinity` | サイト アフィニティを記録する。この属性は、同じサイトに限らず他の DC にも複製される |
| 9 | 認証 DC・リソース側 | ドメインローカルグループの所属 | リソースのあるドメイン側で自分のレプリカから加える |
| 10 | OS | アクセストークンとセッション | 作成済みのトークンは、後からキャッシュが更新されても再ログオンまで変わらない |

最初のログオンで新しい一覧を作成するには、その認証 DC から GC へ到達できる必要があります。キャッシュは DC ごとに独立して保持されるため、同じサイトのほかの DC にキャッシュがあっても代替にはなりません。端末にキャッシュされた資格情報による対話型ログオンは端末側の別機構であるため（[2.4.7節](#ch15-logon-and-gc-bdd23d0)）、サインイン自体に成功しても DC でのドメイン認証や最新のグループ所属の取得は行われず、UGMC のキャッシュも作られません。

初回のログオン時に認証 DC と GC の間でキャッシュが作られる手順を[図15-15](#figure-15-global-catalog-04)に示します。

<a id="figure-15-global-catalog-04" name="figure-15-global-catalog-04"></a>

![図15-15 ユニバーサルグループ所属の初回キャッシュ](../images/15-global-catalog-04.png)

**図15-15**　ユニバーサルグループ所属の初回キャッシュ

[図15-15](#figure-15-global-catalog-04)では、認証 DC はまず手元のキャッシュが空であることを確認してから GC へ所属を問い合わせます。GC から返された SID の一覧は、認証 DC が取得時刻とあわせて自身に保存し、サイト アフィニティも記録します。同じサイト内の別 DC にキャッシュが存在していても共有はされないため、手元にキャッシュがない状態で GC に届かなければ、キャッシュを作成できずドメインへのログオンも失敗します。

<a id="ch15-ugmc-9fe52a8" name="ch15-ugmc-9fe52a8"></a>

#### 2.5.3 2回目以降のログオンとキャッシュの鮮度

2回目以降のログオンでは、DC はアカウントを認証した後、自分の `msDS-Cached-Membership-Time-Stamp` を現在の時刻と比べます。この時刻が許容される期間の内にあれば、GC に問い合わせずに、保存した一覧を使います[[1]](#ch15-ref-1)。ログオンのたびに GC に変更の有無を問い合わせるわけではないので、WAN の通信は減りますが、グループの変更が反映されるまでに時間がかかります。グループのオブジェクトの `member` が新しい値に複製されていても、キャッシュが有効な間は、ログオンではキャッシュの一覧が使われます[[1]](#ch15-ref-1)。キャッシュが新しくなるのは、定期的な更新のときです（[2.5.5節](#ch15-ugmc-ed36c69)）。

キャッシュには最後に更新した時刻が記録されていて、それが許容される期間（鮮度の許容期間）より古くなると、キャッシュは無効になり、ログオンには再び GC が必要になります[[1]](#ch15-ref-1)。GC と通信できない状態が続いても、キャッシュをいつまでも使い続けるわけではありません。そのため、WAN の障害の間、数日はログオンできていたのに、ある時点から失敗するようになった場合は、資格情報の問題だけでなく、キャッシュが許容期間を過ぎた可能性も考えます。

許容期間を過ぎていれば、GC から一覧を取得し直します。GC から取得できなければ、古い一覧を通常の有効な一覧としては使えません[[1]](#ch15-ref-1)。この判断は時刻の比較なので、DC の時刻が誤って進んでいるとキャッシュが早く古くなったように見え、遅れていると古い一覧がまだ新しいように見えます。そのため、キャッシュの動きがおかしいときは、[Windows Time サービス](../GLOSSARY.md#term-w32time)と DC の時刻も確かめます（[第7章](07-windows-time.md#ch07-time-in-ad)）。なお、鮮度の許容期間（staleness）は、[Kerberos](../GLOSSARY.md#term-kerberos) のチケットの有効期間やサイト アフィニティの維持期間とは別のものです。

2回目以降のログオンで DC がキャッシュを使うか GC から取得し直すかの判断を[図15-16](#figure-15-global-catalog-18)に示します。

<a id="figure-15-global-catalog-18" name="figure-15-global-catalog-18"></a>

![図15-16 2回目以降のログオンでキャッシュを使うか](../images/15-global-catalog-18.png)

**図15-16**　2回目以降のログオンでキャッシュを使うか

[図15-16](#figure-15-global-catalog-18)のように、認証を終えた DC はまず手元のキャッシュの取得時刻を確認します。許容期間内であれば GC に問い合わせず保存済みの一覧をそのまま使ってログオンを完了します。許容期間を過ぎている場合は GC から一覧を取得し直す必要があり、取得に成功すればログオンできますが、GC に届かなければ期限切れの一覧を通常の有効な一覧として使うことはできません。

ドメインローカルグループの SID は、保存したグローバルとユニバーサルの一覧とは別に、毎回ローカルのデータベースから得られます[[1]](#ch15-ref-1)。UGMC という名前には Universal とありますが、保存される一覧にはグローバルグループの SID も含まれます[[1]](#ch15-ref-1)。そのため、グローバルグループの変更もキャッシュによる遅れの対象になります。ローカルの `member` 属性が最新になっていても、キャッシュを使う 2回目以降のログオンでは、すぐには最新のグローバルグループの一覧にならないことがあります[[1]](#ch15-ref-1)。

キャッシュの状態ごとに、次の処理と GC の必要性をまとめると、次の表のようになります。

| 状態 | 次の処理 | GC の必要性 |
|---|---|---|
| キャッシュがない | DC が SID の一覧を初めて取得する | GC への問い合わせが必要 |
| 有効なキャッシュがある | DC が保存済みの一覧から認可情報を作る | 毎回 GC に接続する必要はない |
| キャッシュが古い | DC が最新の一覧を取得し直す | GC を利用できないと通常のログオンに失敗する |
| サイト アフィニティがない | 更新対象から外すか、キャッシュを削除する | 保存した一覧を無期限には更新しない |
| 認証を担当する DC 自身が GC | DC 自身のレプリカを参照する | 非 GC の DC と同じキャッシュ処理は行わない |

キャッシュの更新間隔と、ログオンに使ってよい鮮度の許容期間は別々の設定です。Windows Server 2003 の資料[[1]](#ch15-ref-1)にある既定値は、更新間隔が 8時間、鮮度の許容期間が 7日です。資料では、これらはレジストリで変更でき、更新の実行時刻は[サイトリンク](../GLOSSARY.md#term-site-link)のスケジュールにも左右されます。実際の更新や失効を調べるときは、認証を担当した DC の `msDS-Cached-Membership-Time-Stamp` を確認し、DC の設定、サイトリンクのスケジュール、更新イベントを照合します（[2.5.4節](#ch15-ugmc-b2fbe56)、[2.5.5節](#ch15-ugmc-ed36c69)）。

<a id="ch15-ugmc-b2fbe56" name="ch15-ugmc-b2fbe56"></a>

#### 2.5.4 キャッシュと親和性を DC ごとに読み比べる例

キャッシュの中身が複製されず、親和性だけが複製されることは、PowerShell で属性を読み比べると確かめられます。キャッシュの属性はグループの所属を表す情報なので、読めるのは許可された管理者に限ります。属性の値が返らないときは、キャッシュがないのか、読む権限がないのかを区別する必要があります。キャッシュの中身（`msDS-Cached-Membership`）は複製されず、`msDS-Site-Affinity` は複製されるので（[2.5.1節](#ch15-ugmc-b1891c1)）、同じアカウントを DC ごとに読み比べると、その違いが見えます[[1]](#ch15-ref-1)[[15]](#ch15-ref-15)。

```powershell
$AccountDN = 'CN=User01,OU=Engineering,DC=ad,DC=example,DC=com'
$CacheProperties = @(
    'msDS-Cached-Membership',
    'msDS-Cached-Membership-Time-Stamp',
    'msDS-Site-Affinity'
)

Get-ADObject -Server 'dc01.ad.example.com' `
    -Identity $AccountDN -Properties $CacheProperties |
    Select-Object DistinguishedName,
        msDS-Cached-Membership-Time-Stamp, msDS-Site-Affinity

Get-ADObject -Server 'dc02.ad.example.com' `
    -Identity $AccountDN -Properties $CacheProperties |
    Select-Object DistinguishedName,
        msDS-Cached-Membership-Time-Stamp, msDS-Site-Affinity

Get-ADReplicationAttributeMetadata `
    -Server 'dc01.ad.example.com' -Object $AccountDN |
    Where-Object AttributeName -eq 'msDS-Site-Affinity' |
    Select-Object AttributeName, Version,
        LastOriginatingChangeTime, LastOriginatingChangeDirectoryServerIdentity
```

グループの変更が反映されない原因を調べるときは、グループのドメインの DC と GC で、`member` のリンクの複製メタデータを確認します。キャッシュの時刻が新しくなっていても、キャッシュの取得元の GC にグループの変更がまだ届いていなければ、一覧は最新になりません。変更が反映される順序は、元の変更、GC への到達、キャッシュの更新、トークンの作成です（[2.5.7節](#ch15-ugmc-54bbba8)）[[1]](#ch15-ref-1)。

実機で確かめる：[4.5 UGMC のサイト設定とキャッシュを確認する](#ch15-screen-verify-14-12-a-section)

<a id="ch15-ugmc-ed36c69" name="ch15-ugmc-ed36c69"></a>

#### 2.5.5 キャッシュの定期的な更新：更新元のサイトとスケジュール

キャッシュを更新するとき、DC は GC を探すサイトを次のように決めます。NTDS Site Settings で更新元のサイト（`msDS-Preferred-GC-Site`）が指定されていればそのサイトの GC を使い、指定がなければ、サイトリンクのコストから GC のある最もコストの低いサイトを選びます[[1]](#ch15-ref-1)。更新の実行時刻はそのサイトへのサイトリンクの複製スケジュールにも左右されます。更新は複製ではありませんが、次の更新の予定時刻にスケジュールが閉じていれば、DC は開いている時刻まで更新を遅らせます[[1]](#ch15-ref-1)。

更新元のサイトが指定されていなければ、DC は GC のあるサイトをサイトリンクのコストから選び、そのサイトへのサイトリンクのスケジュールに沿って次の更新時刻を決めます。Windows Server 2003 では、現在時刻に更新間隔を足した時刻から、15分刻みで開いている枠を探しました。7日分のスケジュールに開いた枠がなければ、最初の候補時刻に実行する予定を立て、警告のイベント 1671 を記録しました[[1]](#ch15-ref-1)。複数の DC の問い合わせが GC に集中しないように、開始時刻をずらす仕組みもありました[[1]](#ch15-ref-1)。

更新元のサイトを指定しても、そのサイトに GC があって応答でき、DC から GC への RPC の通信が成立することは、別に満たされている必要があります。GUI は、サイトを選ぶときに、そのサイトに GC があるかを確かめません。指定したサイトで GC が見つからないか応答しない場合、DC はサイトリンクのコストから別のサイトの GC を探し、イベント 1668 を記録します[[1]](#ch15-ref-1)。GUI でサイトを選べたことは、その経路で更新が行われることを意味しません。

更新元のサイトを指定した場合も、実際に使った GC は、イベントと接続の情報で確かめます。Windows Server 2003 では、診断ログのレベルを上げると更新に使う GC がイベント 1779 に記録されました（[4.8.6節](#ch15-diagnosis-c257302)）[[1]](#ch15-ref-1)。

更新タスクには、一定数のアカウントごとの更新、古いサイト アフィニティや不要なキャッシュの清掃、更新の遅れの検出があります[[1]](#ch15-ref-1)。1回に処理できるアカウント数には上限があるため（[3.5節](#ch15-ugmc-5af41c4)）、対象が上限を超えると、更新されずに古くなるキャッシュが出ます。

更新のタスクが状態ごとにどう判断するかと、そのとき見るべきものをまとめると、次の表のようになります。

| 入力状態 | タスクの判断 | 確認対象 |
|---|---|---|
| 優先サイトなし | コストから候補サイトを選ぶ | サイトリンクのコスト、GC 広告、実際に選ばれた GC |
| 優先サイトあり・GC 応答 | 指定先を利用する | 指定サイトと実際に選ばれた GC の一致 |
| 優先サイトあり・GC 不在 | 代替サイトを探すか失敗する | イベント 1668 などの本文、実際の接続先 |
| 予定が閉じている | 次の実行可能時刻へ延期する | サイトリンクのスケジュール、現在時刻、次回開始時刻 |
| 更新対象が上限以上 | 1回では全件を更新できない | 1回の更新上限、未更新アカウントのタイムスタンプ |
| 最古の一覧が鮮度期限切れ | 遅れを警告する | イベント 1670 など、対象全体の最古の更新時刻 |

サイトリンクのスケジュールは、AD がいつ通信してよいかを決める論理的な予定であり、WAN の回線やルーターを開け閉めするものではありません。そのため、スケジュールが開いていてもネットワークで通信が遮られていれば更新は失敗し、逆にネットワークがつながっていても、スケジュールが閉じていればタスクは更新を延期します。

<a id="ch15-ugmc-36c0a14" name="ch15-ugmc-36c0a14"></a>

#### 2.5.6 UGMC の設定と Windows Server 2003 世代の既定値

次の表は、UGMC の各設定の役割と、Windows Server 2003 世代での値を示します[[1]](#ch15-ref-1)。この値は Windows Server 2025 の既定や推奨を示しません。稼働中の DC での値は、実際の設定とイベント、そのバージョンのサポート情報で確かめます。

| 名前 | 資料の既定・単位 | 作用 |
|---|---|---|
| `Cached Membership Refresh Interval (minutes)` | 480分（8時間） | 取得一覧を更新する間隔。スケジュールや通信失敗で実際の更新時刻は変わる |
| `Cached Membership Staleness (minutes)` | 10,080分（7日） | 一覧の鮮度を許容する期間。更新間隔とは別 |
| `Cached Membership Site Stickiness` | 180日（既定） | サイト アフィニティを維持する期間 |
| `Cached Membership Refresh Limit` | 500 アカウント | 1回の更新タスクで扱う上限。保存できる総アカウント数とは別 |
| `SamNoGcLogonEnforceKerberosIpCheck` | 0 | サイト外からの Kerberos ログオンにサイト アフィニティを付けるかの扱い |
| `SamNoGcLogonEnforceNTLMCheck` | 0 | 特定の NTLM ネットワークログオンにサイト アフィニティを付けるかの扱い |
| `20 Group Caching` | 診断レベル 0–5（既定 0） | UGMC のイベント記録の詳細度。ログ容量と機密性に注意する |
| `updateCachedMemberships` | [rootDSE](../GLOSSARY.md#term-rootdse) 操作属性 | その DC への即時更新要求。永続する設定値ではない |

サイト アフィニティの維持期間（`Cached Membership Site Stickiness`）の既定は 180日です[[1]](#ch15-ref-1)。親和性の時刻は維持期間の半分を過ぎた段階で書き換えられるので[[1]](#ch15-ref-1)、`msDS-Site-Affinity` の更新は約 3か月に 1回になり、スキーマの説明[[31]](#ch15-ref-31)と合います。実際の維持期間は、DC のレジストリ設定と `msDS-Site-Affinity` の時刻で確かめてください。

WAN の帯域を節約するため、更新間隔を 1日（1440分）にする考え方もありましたが[[1]](#ch15-ref-1)、すべての拠点に適した値ではありません。権限の変更を反映するまでに許容できる時間、利用者の数や移動、GC の可用性、回復の目標、実際の帯域から判断します。資料にレジストリ値の名前（名前の末尾に `(minutes)` が付くものなど）が載っていても、それだけで、その値を DC に追加してよいことにはなりません。実際の DC の設定と効果を確かめてから追加してください。

<a id="ch15-ugmc-54bbba8" name="ch15-ugmc-54bbba8"></a>

#### 2.5.7 グループの変更がアクセスに反映されるまでの段階

グループから削除した利用者の権限が止まるまでには、少なくとも次の別々の段階が関係します。

1. 保存ドメインの書き込み可能な DC がグループの変更を受け付けます。
2. [AD 複製](../GLOSSARY.md#term-ad-replication)が関連ドメインの DC と各 GC へ変更を伝えます。
3. UGMC を利用する DC が定期更新タスクでキャッシュを更新します。
4. 利用者の再ログオン時に新しいチケットとアクセストークンが作られます。
5. リソース側のアプリケーションで既存のセッションや独自キャッシュが終了・更新されます。

これらの段階はそれぞれ別の仕組みで進むので、1つが終わっても、ほかが終わっているとは限りません。たとえば、グループの変更が GC まで複製されても、UGMC のキャッシュが更新されるまでは古い一覧でログオンが処理されます。新しいトークンが作られても、アプリケーションが自分でセッションを保持していれば、古い権限のまま動き続けます。そのため、特権グループからの削除や緊急の失効では、複製とキャッシュに加えて、端末、リソース、サービスのセッションまで対処する必要があります。キャッシュに入った権限は、更新間隔（既定 8時間）ごとの更新で入れ替わるので、永久には残りません。ただし、すでに作られたトークンの内容は、ログオフして再びログオンするまで変わらないので、更新間隔が過ぎても、既存のセッションは失効しません[[1]](#ch15-ref-1)。

変更が反映されるまでの 5つの段階と、各段階が完了するまで古いまま残る情報を[図15-17](#figure-15-global-catalog-19)に示します。

<a id="figure-15-global-catalog-19" name="figure-15-global-catalog-19"></a>

![図15-17 グループから外した権限が止まるまでの5つの段階](../images/15-global-catalog-19.png)

**図15-17**　グループから外した権限が止まるまでの5つの段階

[図15-17](#figure-15-global-catalog-19)のとおり、グループから外した権限が実際に止まるまでには 5つの段階があり、それぞれが終わるまで古い情報が残ります。ディレクトリ複製が済んでもキャッシュが更新されるまでは古い一覧が使われ、キャッシュが更新されても既存のアクセストークンは再ログオンするまで変わりません。さらに、新しいトークンが発行された後でも、アプリケーションが独自のセッションを保持していれば、そのセッションが終わるまで古い権限のまま動き続けます。

さらに詳しく：[3.4 サイト アフィニティだけが複製される仕組み](#ch15-ugmc-2a11c0c)

実機で確かめる：[4.5 UGMC のサイト設定とキャッシュを確認する](#ch15-observe-ugmc)

<a id="ch15-gc-readiness" name="ch15-gc-readiness"></a>

### 2.6 GC の作成と解除

DC を GC に指定してから実際に使われるようになるまでと、指定を外してから部分レプリカがなくなるまでは、どちらも 1つの設定の変更で始まりますが、完了までにはいくつかの段階があり、段階ごとに確かめる場所が違います。

<a id="ch15-gc-readiness-10d5f9e" name="ch15-gc-readiness-10d5f9e"></a>

#### 2.6.1 GC の指定から準備の完了までの段階

DC を GC に指定するには、その DC の NTDS Settings の `options` 属性に GC のビット（1）を立てます。Active Directory サイトとサービスで NTDS Settings のプロパティの Global Catalog にチェックを入れるのも、同じ設定です。しかし、指定しただけでは、他ドメインの部分レプリカはまだありません。知識整合性チェッカー（[KCC](../GLOSSARY.md#term-kcc)）が新しい複製のトポロジーを計算して、どの DC からどのドメインの NC を受け取るかを決め、DC は各ドメインの NC の最初の同期を進めます[[20]](#ch15-ref-20)。

[DC の昇格](../GLOSSARY.md#term-dc-promotion)のときに GC にすることもできます。既存のドメインに DC を追加するとき、AD DS 構成ウィザードの「ドメインコントローラーオプション」のページでは Global Catalog が既定で選ばれていて、`Install-ADDSDomainController` で GC にしない場合は `-NoGlobalCatalog` を指定します[[35]](#ch15-ref-35)。

GC の準備が遅れる理由はいくつもあります[[20]](#ch15-ref-20)。

- 同期元の DC が遠いサイトにある
- サイトリンクのスケジュールが閉じている
- あるドメインの同期元の DC を利用できない
- RPC や DNS に問題がある
- 対象の NC が大きい
- ほかの複製と重なって処理が遅れる

そのため、DC の複製が成功していることを確かめても、それがどの NC の複製かを見なければ、すべての部分レプリカがそろったことにはなりません。

既定では、DC は必要なすべてのドメインの部分レプリカの同期を終えてから GC として広告します。不完全な GC がクライアントやほかの DC に使われると、検索の結果やグループの情報が欠けるからです。準備ができたかどうかは、rootDSE の `isGlobalCatalogReady`、レジストリ `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` の `Global Catalog Promotion Complete`（`1` で完了）、DNS の GC 用の SRV レコード（`_gc._tcp`）、Directory Service ログのイベント 1119 で確かめられます[[1]](#ch15-ref-1)[[7]](#ch15-ref-7)[[20]](#ch15-ref-20)。GC に指定したこと、準備が完了したこと、DNS で広告されたこと、クライアントがそれを見つけたこと、実際に検索が成功することは、この順に進む別々の段階です。

GC を指定してからクライアントに利用されるまでの 6つの段階と、それぞれの確認先を[図15-18](#figure-15-global-catalog-20)に示します。

<a id="figure-15-global-catalog-20" name="figure-15-global-catalog-20"></a>

![図15-18 GC の指定から使われるまでの6つの段階](../images/15-global-catalog-20.png)

**図15-18**　GC の指定から使われるまでの6つの段階

[図15-18](#figure-15-global-catalog-20)の流れでは、GC の有効化は「指定」から「広告」までの 5つの DC 側処理を経て、最後にクライアント側の「利用」へ至ります。それぞれの完了状態は別々の場所に現れ、準備の完了は `isGlobalCatalogReady` とイベント 1119 で、広告の開始は DNS の SRV レコードで確認できます。1つのフラグだけで全段階の完了を判断することはできません。

GC の作成を段階に分けると、次のようになります。GC に指定するのは設定、KCC がレプリカを加えるのはトポロジー、各 NC の最初の同期はデータ、準備の完了は能力の確認、[Netlogon](../GLOSSARY.md#term-netlogon) による登録は広告、クライアントの [DC ロケーター](../GLOSSARY.md#term-dc-locator)による発見は利用側の段階です[[1]](#ch15-ref-1)。各段階の入力条件、主な処理、次へ進めない原因は次のとおりです。表では、トポロジーの段階を「NC 集合の把握」と「同期元の発見」の 2 行に分けています。

| 段階 | 入力条件 | 主な処理 | 次へ進めない原因 |
|---|---|---|---|
| 指定 | NTDS Settings の GC 設定（`options` ビット 1） | 他ドメインの部分レプリカ保持要件を認識する | 設定の複製遅延、指定対象の誤り |
| NC 集合の把握 | 構成 NC のフォレスト構造 | 他ドメインの NC を列挙する | 古い `crossRef` や撤去済みドメインの残存 |
| 同期元の発見 | 対象 NC を持つ書き込み可能な DC または GC | 接続とレプリカリンクを作る | DNS、KCC、ネットワークの到達不可 |
| 初期同期 | 同期元とスケジュール | 対象ドメインの全オブジェクトの PAS 属性を取得する | 大量データ、閉じたスケジュール、RPC 遮断、同期元の停止 |
| 準備判定 | 必要なすべての部分 NC の初期同期完了 | `isGlobalCatalogReady` を `TRUE` にする | 1つでも未完了の部分 NC が残っている |
| 広告 | Netlogon サービスと DNS | GC 用の SRV・A レコードを登録する | DNS 動的更新の失敗、サービス停止 |
| クライアント利用 | DC ロケーターと接続 | TCP 3268/3269 で検索する | 古い DNS キャッシュ、固定接続先、TLS 証明書や ACL の不一致 |

最初の同期の途中でも、その DC は自ドメインの DC としての機能を提供できることがあります。そのため、自ドメインのユーザーがその DC でログオンできても、GC の準備が終わったことにはなりません。逆に、GC 用の SRV レコードがあっても、それが古い登録の残りであれば、そのサーバーが現在 GC として応答できるとは限りません。

実機で確かめる：[4.7.1 GC の指定から準備完了・SRV 登録までの変化を確認する](#ch15-screen-verify-14-09-a-section)

<a id="ch15-gc-readiness-55ba80c" name="ch15-gc-readiness-55ba80c"></a>

#### 2.6.2 クライアントが GC を見つける仕組み

準備が完了した GC は、Netlogon サービスが DNS に GC 用のレコードを動的に登録することで、ほかのコンピューターから見つけられるようになります。登録されるのは、`_ldap._tcp.gc._msdcs.<フォレスト名>` と `_gc._tcp.<フォレスト名>` の SRV レコード、`gc._msdcs.<フォレスト名>` の A レコードと、`_gc._tcp.<サイト名>._sites.<フォレスト名>` のようにサイトの名前を含むサイト別の SRV レコードです[[23]](#ch15-ref-23)。GC はどのドメインの DC でもよいので、レコードの名前はドメイン名ではなく、フォレストのルートの DNS 名を基準にしています。[画面15-11b](#ch15-screen-verify-14-09-b)で件数を数えた `_gc._tcp` の SRV レコードは、このうちの 1つです。

GC を探す側は、DC ロケーターを使います。DC ロケーターは、DNS で SRV レコードを引いて候補を得てから、候補に UDP の LDAP の問い合わせ（[LDAP ping](../GLOSSARY.md#term-ldap-ping)）を送って応答するかを確かめ、見つけた DC を Netlogon サービスがキャッシュします[[24]](#ch15-ref-24)。DC ロケーターは、探しているクライアントと同じサイトにある DC を優先するので、同じサイトに GC があればそれが選ばれます[[23]](#ch15-ref-23)。サイトに GC がない場合に備えて、GC は、GC のないサイトのうち自分のサイトが最も近いものについても、サイト別のレコードを登録できます[[23]](#ch15-ref-23)。サイトの GC がすべて利用できなくなると、クライアントは、構成されていれば次に近いサイトの GC を、そうでなければサイトを限らないレコードに登録された GC を試します[[23]](#ch15-ref-23)。RODC は既定で自分のサイトのサイト別のレコードしか登録しないので、サイトを限らないレコードには現れません[[23]](#ch15-ref-23)。

書き込み可能な DC は、既定でサイトを限らないレコードも登録します。そのため、拠点の GC がすべて止まったクライアントが、遅い回線の先にある別の拠点の GC を試すことがあります。ハブ・スポーク型の構成では、拠点の DC と GC にサイトを限らないレコードを登録させず、ハブの GC へ切り替わるようにする構成が勧められています。GC のレコードを登録させないときは、`Gc`（`_ldap._tcp.gc._msdcs.<フォレスト名>`）、`GcIpAddress`（`gc._msdcs.<フォレスト名>` の A レコード）、`GenericGc`（`_gc._tcp.<フォレスト名>`）を拠点の DC に指定します。GC 以外の DC 用のニーモニックは、第5章の表のとおりです。指定先は、`HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` の `DnsAvoidRegisterRecords`（`REG_MULTI_SZ`）か、Netlogon の[グループポリシー](../GLOSSARY.md#term-group-policy)「DC locator DNS records not registered by the DCs」です（[第5章 2.6.9節](05-dns-ad.md#ch05-observe-dns-avoid-register)）[[23]](#ch15-ref-23)。

クライアントが DC ロケーターを使って GC を見つけ出す手順は[図15-19](#figure-15-global-catalog-21)のとおりです。

<a id="figure-15-global-catalog-21" name="figure-15-global-catalog-21"></a>

![図15-19 クライアントが DC ロケーターで GC を見つける手順](../images/15-global-catalog-21.png)

**図15-19**　クライアントが DC ロケーターで GC を見つける手順

[図15-19](#figure-15-global-catalog-21)では、クライアントはまず DNS サーバーへ問い合わせて SRV レコードから GC の候補一覧を取得します。次に候補へ LDAP ping を送って実際に応答できるかを確かめ、応答のあった GC へ接続します。見つかった GC の情報は Netlogon がキャッシュし、同じサイト内に GC が配置されていれば優先的に選ばれます。

そのため、DNS の GC 用のレコードに現れることと、あるクライアントがその GC を使うことは、同じではありません。どの GC が選ばれるかは、クライアントのサイトと、各 GC がどのサイトのレコードを登録しているかで決まります。また、DC ロケーターを使わずに特定のサーバー名を設定して接続するアプリケーションは、これらのレコードを見ないので、GC が増えても減っても接続先を変えません（[2.7.4節](#ch15-access-and-ports-6c0f287)）。SRV レコードの種類と登録および DC ロケーターの探索手順は、DNS による AD サポートの仕組みに依拠します（[第5章](05-dns-ad.md#ch05-dc-locator)）。

<a id="ch15-observe-gc-dns-rodc" name="ch15-observe-gc-dns-rodc"></a>

#### 2.6.3 GC 用 DNS レコードと RODC のサイト限定登録の表示

`netlogon.dns` に含まれる GC 関連レコードの種類、汎用 `_gc._tcp` SRV とサイト限定 `_gc._tcp.Osaka._sites` SRV の差（RODC がサイト限定にのみ登録される点）、および `nltest /dsgetdc /gc /force` の選択結果は、次のコマンドで表示できます。

```powershell
Select-String -Path 'C:\Windows\System32\config\netlogon.dns' -Pattern 'gc' |
    ForEach-Object { ($_.Line -split '\s+')[0,3] -join ' ' } | Sort-Object -Unique
Resolve-DnsName '_gc._tcp.ad.example.com' -Type SRV -DnsOnly |
    Format-Table Name, NameTarget, Port -AutoSize
Resolve-DnsName '_gc._tcp.Osaka._sites.ad.example.com' -Type SRV -DnsOnly |
    Format-Table Name, NameTarget, Port -AutoSize
nltest /dsgetdc:ad.example.com /gc /force
```

<a id="ch15-screen-verify-14-15" name="ch15-screen-verify-14-15"></a>

![画面15-15 GC 用 DNS レコード種別、汎用 SRV とサイト限定 SRV における RODC の差、nltest /gc 結果](../images/captures/VERIFY-15-15.png)

**画面15-15**　GC 用 DNS レコード種別、汎用 SRV とサイト限定 SRV における RODC の差、nltest /gc 結果

[画面15-15](#ch15-screen-verify-14-15)では、サイトを限らない `_gc._tcp` には書き込み可能な 5台のみが返り `RODC01` は含まれない一方、`Osaka` のサイト限定 SRV（`_gc._tcp.Osaka._sites`）には `RODC01` と `DC03` が返っています。下段の `nltest /dsgetdc /gc /force` では同一サイトの GC（`DC01`）が `GC` フラグ付きで選ばれていることが確認できます。

<a id="ch15-gc-readiness-5eb16db" name="ch15-gc-readiness-5eb16db"></a>

#### 2.6.4 GC の指定の解除と部分レプリカの除去

DC の GC の指定を外すと、その DC の他ドメインの部分レプリカは取り除かれ、GC としての DNS の広告も止まります[[1]](#ch15-ref-1)。部分レプリカのオブジェクトは、通常の削除のように tombstone を作ってフォレストへ複製する処理を経ずに、その DC のデータベースからそのまま取り除かれます[[6]](#ch15-ref-6)。これはその DC の中だけの処理であり、他ドメインにある元のオブジェクトをフォレストから削除するものではありません。

GC の指定を外すと、2つの処理が別々に進みます。1つは、GC としての DNS の広告と、TCP 3268 での受け付けをやめる処理で、指定を外すとすぐに行われます。もう 1つは、他ドメインの部分レプリカをデータベースから取り除く処理で、後から続けて進みます[[1]](#ch15-ref-1)。そのため、指定を外した直後には、データベースにまだ部分レプリカのデータが残っていることがあります。データが残っていても、その DC はもう GC としては使えません。

このように、部分レプリカの除去はその DC の中だけで終わります。この動作が、フォレストの回復時に GC の指定を外して部分レプリカを作り直す手順の根拠になっています（[3.3.1節](#ch15-forest-recovery-9b43ecd)、[3.3.2節](#ch15-forest-recovery-8def3e1)）。外した部分レプリカは、次に GC にしたとき、回復したドメインのデータから新しく作られます。

実機で確かめる：[4.7.2 GC の指定を外したときの広告停止と部分レプリカ除去を確認する](#ch15-screen-verify-14-10-a-section)

さらに詳しく：[3.7 同期が終わる前に広告させる旧来の設定](#ch15-gc-readiness-b4286df)

実機で確かめる：[4.7 GC の準備と解除後の状態を確認する](#ch15-observe-gc-readiness)

<a id="ch15-access-and-ports" name="ch15-access-and-ports"></a>

### 2.7 アクセス制御と通信の条件

GC には、フォレストのすべてのドメインのオブジェクトの情報が集まります。そのため、だれがどの属性を読めるか、どの通信を通す必要があるか、検索の結果をどう扱うかは、1つのドメインだけを持つ DC の場合より広い範囲に影響します。LDAP 通信の保護には署名、チャネルバインディング、TLS を組み合わせます（[第18章](18-ldap-security.md#ch18-protection-layers)）。

<a id="ch15-access-and-ports-e7135c3" name="ch15-access-and-ports-e7135c3"></a>

#### 2.7.1 GC での読み取りの判定とドメインローカルグループ

GC での LDAP の読み取りも、接続した利用者のトークンと、対象のデータの ACL で判定されます。利用者のアカウントのドメインと GC のドメインが違うと、その GC で評価されるトークンに入るドメインローカルグループが変わることがあります。ドメインローカルグループの SID は、そのグループのあるドメインでしかトークンに加わらないからです（[2.4.1節](#ch15-logon-and-gc-abd5db2)）。そのため、属性が PAS に入っているかどうかだけでは、ある利用者がその値を読めるかどうかは決まりません。

ユーザー U がドメイン A のドメインローカルグループ L のメンバーで、L の SID を AD のオブジェクトの属性を読み取るときの ACL に使っている場合を考えます。U が A の GC にバインドしたときと、B の GC にバインドしたときでは、GC の側で作られる U のトークンに入るドメインローカルグループが同じとは限りません。ドメインローカルグループの SID は、そのグループのあるドメインの DC でしか加わらないからです（2.4.1節）[[1]](#ch15-ref-1)。

L の SID がトークンにないと、L に与えた許可の ACE は働かないので、期待した読み取りが許されません。逆に、L に拒否の ACE を与えていた場合は、その拒否も働かないので、拒否したはずの読み取りが、ほかの許可の ACE によって許されてしまうことがあります。そのため、ドメインローカルグループを使った ACL は、読めなくなる方向にだけずれるとは限らず、許可と拒否、ほかの ACE、機密属性の追加の条件を合わせて考える必要があります。

GC が自ドメインの完全なレプリカを持っていることと、バインドした主体のトークンに GC の側でどのドメインローカルグループの SID が入るかは、別のことです。GC での読み取り結果は、属性が PAS に含まれるか（保存の有無）、ACL とバインド主体のトークン内の SID が許すか（権限）、部分レプリカの複製が届いているか（鮮度）の組み合わせで決まります。この区別は、フォレスト全体で共通の読み取り権限を設計するときの前提になります。

フォレスト全体で共通の読み取り権限を、特定のドメインのドメインローカルグループだけで与えると、利用者がどのドメインの GC に接続したかによって、読める範囲が期待と違うことがあります。そのような権限には、適切なグローバルグループやユニバーサルグループを使い、リソースの側でどこまで許すかを決めます。確かめるときは、許可だけでなく、拒否の ACE や、機密属性に必要な追加の権限も含めて調べます[[1]](#ch15-ref-1)。

読み取りの判定には、プロパティセット（property set）単位の権限、個々の属性の `schemaIDGUID` 単位の権限、機密属性、RODC フィルター属性セットも関わります。GC に複製される値だからといって、誰に読まれてもよい情報とは限りません。検索の条件の評価と、返す属性のアクセスの検査は DSA が行う処理であり、通信が暗号化されているかどうかでは決まりません。

GC で属性の値が返らないとき、その原因は、属性が PAS に入っていなくて保存されていないのか、保存されているが読む権限がないのかのどちらかです。この 2つは結果だけを見ても区別できません。同じ主体、同じフィルター、同じ要求属性で、自ドメインの DC、同じドメインの GC、他ドメインの GC を比べると、違いが保存の範囲、権限、複製の進み具合のどれから来ているかを見分けやすいです。

LDAP の TLS や署名は通信を保護する仕組みであり、GC で検索できる範囲や、属性ごとの読み取りの判定を変えるものではありません。認証された一般のユーザーが大量の情報を検索できるかどうかと、通信の経路が暗号化されているかどうかは、別々に考える必要があります。

<a id="ch15-observe-domainlocal-groups-filter" name="ch15-observe-domainlocal-groups-filter"></a>

#### 2.7.2 ドメインローカルグループの抽出と GC 非複製範囲の表示

ビット演算 LDAP フィルター `(groupType:1.2.840.113556.1.4.803:=4)` でドメインローカルグループを抽出すると、GC の他ドメイン部分レプリカへ `member` が複製されない対象グループを一覧できます（[2.4.1節](#ch15-logon-and-gc-abd5db2)）。

```powershell
Get-ADGroup -Server dc01 -LDAPFilter '(groupType:1.2.840.113556.1.4.803:=4)' |
    Select-Object -First 10 Name, GroupScope, GroupCategory | Format-Table -AutoSize
```

<a id="ch15-screen-verify-14-24" name="ch15-screen-verify-14-24"></a>

![画面15-26 LDAP フィルター(groupType:1.2.840.113556.1.4.803:=4)によるドメインローカルグループ一覧](../images/captures/VERIFY-15-24.png)

**画面15-26**　LDAP フィルター(groupType:1.2.840.113556.1.4.803:=4)によるドメインローカルグループ一覧

[画面15-26](#ch15-screen-verify-14-24)では、`groupType` のビット `0x4`（`DOMAIN_LOCAL_GROUP`）に一致する `Administrators`、`DnsAdmins`、`Allowed RODC Password Replication Group` などの `DomainLocal` セキュリティグループが抽出されています。これらのドメインローカルグループは、メンバーが自ドメインの GC には存在していても他ドメインの GC の部分レプリカには `member` が複製されず、バインドしたユーザーのトークンにもそのグループが属するドメインの DC・GC 上でしか入りません。そのため、フォレスト横断でどのドメインの GC に接続しても同じ読み取り制御を適用したいディレクトリの ACL には、ドメインローカルグループではなくユニバーサルグループ（またはグローバルグループ）を使います。

<a id="ch15-access-and-ports-11ba6e6" name="ch15-access-and-ports-11ba6e6"></a>

#### 2.7.3 通信の相手ごとに必要なポート

GC を使う処理には、いくつもの主体の間の通信が関わります。次の表は、通信の主体ごとに、目的、関係する通信、開け方で間違えやすい点をまとめたものです[[11]](#ch15-ref-11)。

| 通信の主体 | 目的 | 使う通信とポート | 許可設定で間違えやすい点 |
|---|---|---|---|
| クライアント → DNS | GC 候補の発見 | DNS（TCP/UDP 53） | DNS だけを通しても GC 本体へは接続できない |
| 検索アプリ → GC | 部分属性セット（PAS）の検索 | GC LDAP（TCP 3268 / TLS 3269） | 通常の LDAP 389 だけでは GC ポートを使うアプリは動かない |
| 認証 DC → GC | ユニバーサルグループの所属取得 | RPC（Directory Replication Service Remote Protocol、DRSUAPI。[4.4.1節](#ch15-screen-verify-14-05-a-section)の[画面15-6c](#ch15-screen-verify-14-05-c)） | TCP 3268 だけを開けても DC 間の RPC は到達できない |
| GC → 同期元 DC・GC | 部分レプリカの同期 | RPC（TCP 135 と動的ポート 49152–65535 など） | TCP 135 だけでは動的エンドポイントへ接続できない |
| クライアント → 保存ドメイン KDC | 資格情報の検証とチケット取得 | Kerberos（TCP/UDP 88 など） | GC 検索が成功しても保存ドメインの KDC に届くとは限らない |
| 管理端末 → [Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS） | PowerShell コマンドレットの照会 | ADWS（TCP 9389） | ADWS 経由の成功は TCP 3268 の直接接続と同じ試験にならない |
| クライアント → リソースサーバー | 業務サービスの利用 | Server Message Block（SMB）の TCP 445 や HTTPS など | GC が健全でもリソースサーバーへの通信は別に必要になる |

TLS を使う場合は、ポートに到達できることに加えて、証明書の名前、信頼、有効期限、鍵と認証の条件を満たす必要があります。LDAPS と GC の TLS（3269）に使う証明書が適切か、バインドの方式と、署名とチャネルバインディングの現在の方針を確かめます（[第18章](18-ldap-security.md#ch18-protection-layers)）。GC を別のサーバーに移したときは、固定した完全修飾ドメイン名（FQDN）や古い証明書の名前を使うアプリケーションがないかも調べます。証明書の名前が接続先と合わなければ、TLS の接続が失敗するからです。

<a id="ch15-access-and-ports-6c0f287" name="ch15-access-and-ports-6c0f287"></a>

#### 2.7.4 接続先の切り替えと検索結果の機密性

GC を 1台に固定して指定しているアプリケーションは、DNS にほかの GC があっても、自動では切り替わらないことがあります。DC ロケーターで候補を探すアプリケーションでも、書き込み可能かどうかの条件、サイト、TLS の名前、資格情報のバインドの方式、タイムアウトと再試行を正しく扱わなければ、切り替えは成功しません。また、つながることを優先して、どこへ向かうかを確かめずに外部へのリフェラル（参照応答）に資格情報を送り直すと、資格情報を意図しない相手に渡すことになります。

フォレスト全体の検索の結果には、名前、連絡先、組織の構造、SID、役割、サービスの情報などが含まれ得ます。通信を暗号化しても、保護されるのは経路だけで、結果を保存したファイルの扱い、アクセス、保持期間は別に守る必要があります。診断の結果は、必要な属性だけに絞ってください。UGMC のキャッシュの内容（バイナリのデータ）、認証の情報、バックアップは、第三者に無条件に渡さないでください。

さらに詳しく：[3.9 設定値・既定値・上限の一覧](#ch15-values)

<a id="ch15-gc-placement" name="ch15-gc-placement"></a>

### 2.8 GC の配置

どの DC を GC にするかは、ここまでに見た仕組みの組み合わせで決まります。GC にすれば検索とログオンの問い合わせを近くで処理できますが、複数ドメインのフォレストでは、部分レプリカの分だけ保存と複製の量が増えます。配置を決めるときは、インフラストラクチャマスターとの関係、容量と負荷の見積もり、配置後の動作試験を合わせて検討します。サイト、サイトリンク、KCC が計算する複製トポロジーが部分レプリカの同期経路を決めます（[第12章](12-replication-topology.md#ch12-kcc-processing)）。

<a id="ch15-gc-placement-b85f2b5" name="ch15-gc-placement-b85f2b5"></a>

#### 2.8.1 GC にする DC の選び方

単一ドメインのフォレストではすべての DC を GC にし、複数ドメインのフォレストでも、多くの場合は新しい DC を GC にすることが勧められています。例外は、WAN の帯域が限られる拠点で UGMC を使う場合と、インフラストラクチャマスターとの組み合わせの条件（[2.8.2節](#ch15-gc-placement-40ba56e)）に当たる場合です[[2]](#ch15-ref-2)。

GC の代わりに UGMC を使うのは、利用者が 100人未満で、移動する利用者や GC を必要とするアプリケーションが多くない拠点です。この場合も、キャッシュを更新できるように、UGMC を有効にした DC から GC までを複製で 1ホップ以内にします[[2]](#ch15-ref-2)。

Exchange、メッセージキュー（MSMQ）、分散コンポーネントオブジェクトモデル（DCOM）を使うアプリケーションなどは、遅延の大きい WAN の向こうの GC では十分な応答が得られないので、そのようなアプリケーションが動く拠点には GC を置く必要があります[[2]](#ch15-ref-2)。また、書き込み可能な DC と GC を必要とし、RODC を使わないアプリケーション（Exchange など）には、拠点に RODC の GC を置いてもその要件を満たせません（[2.2.1節](#ch15-replicas-and-pas-1db01a4)）[[2]](#ch15-ref-2)。検索だけをするアプリケーションでも、PAS にない属性を求めていないか、特定の NC を前提にしていないか、TLS や認証の方式は何か、GC が止まったときにほかの GC へ切り替えられるかを調べておく必要があります。

利用者が 100人を超える拠点には GC を置くといった目安がありますが[[2]](#ch15-ref-2)、これは計画のときの目安であり、実際のアプリケーションの負荷や WAN の回線の可用性を測った結果の代わりにはなりません。拠点の利用者の数に加えて、次の点も合わせて考える必要があります。

- 移動する利用者の割合
- 端末の認証の頻度
- アプリケーションの検索の回数
- 全ドメインのオブジェクトの総数
- グループの変更の頻度
- GC のサーバーのメモリーとディスクの容量
- 障害のときに認証が集中すること

拠点に GC を 1台置いただけでは、冗長にはなりません。その GC が止まったときに、クライアントがほかのサイトの GC へ切り替えられるか、そのために必要な RPC、LDAP、DNS、TLS の通信が成立するか、WAN の帯域と遅延が許容できる範囲かを確かめておく必要があります。同じ物理ホストの上の仮想マシンとして 2台の GC を置いても、ホストが故障すれば両方が止まるので、物理的な冗長にはなりません。

<a id="ch15-gc-placement-40ba56e" name="ch15-gc-placement-40ba56e"></a>

#### 2.8.2 インフラストラクチャマスターと GC の関係

ドメイン A のグループに、ドメイン B のユーザーをメンバーとして加えたとします。GC でない A の DC は B のユーザーのオブジェクトを持っていないので、グループの `member` が指す相手として、DN、GUID、SID だけを持つ内部のオブジェクト（ファントム、phantom）を作ります。ファントムは LDAP では見えません[[6]](#ch15-ref-6)。その後 B でユーザーの名前が変わったり削除されたりしても、A の DC にはその変更が複製されないので、ファントムの情報は古くなります。インフラストラクチャマスター（Infrastructure Master）は、自分の持つファントムを GC の情報と比べて（比較の間隔の既定は 2 日です）古いものを見つけ、その更新を A のほかの DC へ複製で伝えます[[6]](#ch15-ref-6)。GC である DC は B のユーザーの部分レプリカを持っているのでファントムを作らず、この更新の仕組みを必要としません。

そのため、複数ドメインのフォレストで、GC である DC と GC でない DC が同じドメインにあるときは、インフラストラクチャマスターを GC に置くと問題になります。GC であるインフラストラクチャマスターは自分ではファントムを持たないので、古くなった参照を見つけることがなく、GC でない DC のファントムも更新されないままになります。このとき、GC を兼ねるインフラストラクチャマスターの DC の Directory Service ログに、イベント 1419 が繰り返し記録されます[[6]](#ch15-ref-6)。一方、ドメインのすべての DC が GC である場合や、単一ドメインのフォレストでは、更新の必要なファントムがそもそもないので、この理由で GC に置くことを避ける必要はありません[[2]](#ch15-ref-2)[[4]](#ch15-ref-4)。

これに対して、GC は参照先のオブジェクトの部分レプリカを持っているので、参照先の名前の変更などには、部分レプリカの複製で自然に追随します。インフラストラクチャマスターが比べるファントムは、LDAP では見えない内部の管理情報であり、通常のユーザーのオブジェクトの一覧ではありません[[6]](#ch15-ref-6)。DC の構成ごとに、他ドメインの参照先の持ち方とインフラストラクチャマスターによる更新の要否を整理します。

| DC の構成 | 他ドメインの参照先の持ち方 | インフラストラクチャマスターによる更新の要否 |
|---|---|---|
| 複数ドメインで GC でない DC | DN・GUID・SID を持つファントムで保持する | インフラストラクチャマスターを GC でない DC に置き、GC と比較して更新させる必要がある |
| 複数ドメインで GC である DC | 他ドメインの部分レプリカとして保持する | 部分レプリカの通常の複製で追随するためファントムを作らない |
| ドメイン内のすべての DC が GC | すべての DC が部分レプリカを保持する | ファントムが存在しないため、インフラストラクチャマスターを GC に置いても問題ない |
| 単一ドメインのフォレスト | 他ドメインのオブジェクト自体が存在しない | 他ドメインへの参照がないため、どの DC に置いても問題ない |
| [Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin) が有効なフォレスト | 削除済みオブジェクトとして参照状態を保持する | 各 DC が他ドメイン参照を自分で更新するため、インフラストラクチャマスターの更新処理は不要になる |

AD Recycle Bin を有効にしたフォレストでは、参照先のオブジェクトが移動、名前の変更、削除されたときに、各 DC が自分の持つドメインをまたぐ参照を自分で更新するので、インフラストラクチャマスターの処理は要らなくなります[[5]](#ch15-ref-5)。ただし、その場合でも監視ツールのエラーや警告を避けるため、インフラストラクチャマスターの所有者は適切な DC に定めておく必要があります[[5]](#ch15-ref-5)。

[AD 統合 DNS ゾーン](../GLOSSARY.md#term-ad-integrated-zone)などを格納するアプリケーション NC にも、ドメイン NC とは別にインフラストラクチャマスターがあります（[第14章 2.1.2節](14-operations-masters.md#ch14-fsmo-role-scope-47e1cfe)）。

アプリケーション NC のインフラストラクチャマスターの所有者（`fSMORoleOwner`）は、ドメイン NC の役割とは別に、正しい DC を指すように保つ必要があります。DC の削除、降格、準備でエラーが出たときは、エラーに出てくる対象の DN を読めば、フォレストとドメインの 5つの[操作マスター](../GLOSSARY.md#term-fsmo)の役割の話なのか、DNS のアプリケーション NC の役割の話なのかを見分けられます。

<a id="ch15-observe-child-infra-master-gc" name="ch15-observe-child-infra-master-gc"></a>
<a id="ch15-observe-ntdsdsa-gc-bit-options" name="ch15-observe-ntdsdsa-gc-bit-options"></a>
<a id="ch15-observe-child-dc-gc-role-list" name="ch15-observe-child-dc-gc-role-list"></a>

#### 2.8.3 子ドメイン DC の GC 設定とインフラストラクチャマスター同居条件の表示

子ドメイン DC における `nTDSDSA` の `options` ビット `1`（GC 指定）、`PartialCount`、DC 一覧（`IsGlobalCatalog`・`IsReadOnly`）、および `InfrastructureMaster` 所有者の同居状態は、次のコマンドで表示できます（[2.6.1節](#ch15-gc-readiness-10d5f9e)）。

```powershell
$childSrv = 'eu-dc01.eu.ad.example.com'
$d = Get-ADDomain -Server $childSrv
$dc = Get-ADDomainController -Identity $d.InfrastructureMaster -Server $childSrv
[pscustomobject]@{
    Domain      = $d.DNSRoot
    InfraMaster = $d.InfrastructureMaster
    IsGC        = $dc.IsGlobalCatalog
    Site        = $dc.Site
} | Format-List

Get-ADObject (Get-ADRootDSE -Server $childSrv).dsServiceName -Server $childSrv `
    -Properties options, hasPartialReplicaNCs |
    Select-Object Name, options,
                  @{N='IsGC';E={(($_.options -as [int]) -band 1) -eq 1}},
                  @{N='PartialCount';E={@($_.hasPartialReplicaNCs).Count}} |
    Format-List

Get-ADDomainController -Filter * -Server $childSrv |
    Select-Object HostName, Site, IsGlobalCatalog, IsReadOnly | Format-Table -AutoSize
```

<a id="ch15-screen-verify-14-20" name="ch15-screen-verify-14-20"></a>

![画面15-23 子ドメインの InfrastructureMaster と IsGlobalCatalog フラグの確認](../images/captures/VERIFY-15-20.png)

**画面15-23**　子ドメインの InfrastructureMaster と IsGlobalCatalog フラグの確認

<a id="ch15-screen-verify-14-21" name="ch15-screen-verify-14-21"></a>

![画面15-24 nTDSDSA オブジェクトの options 値・IsGC 判定・PartialCount](../images/captures/VERIFY-15-21.png)

**画面15-24**　nTDSDSA オブジェクトの options 値・IsGC 判定・PartialCount

<a id="ch15-screen-verify-14-28" name="ch15-screen-verify-14-28"></a>

![画面15-25 子ドメイン Get-ADDomainController の GC・RODC 構成一覧](../images/captures/VERIFY-15-28.png)

**画面15-25**　子ドメイン Get-ADDomainController の GC・RODC 構成一覧

[画面15-23](#ch15-screen-verify-14-20)・[画面15-24](#ch15-screen-verify-14-21)・[画面15-25](#ch15-screen-verify-14-28)を合わせて見ると、子ドメイン DC（`EMEA-DC01`）は `nTDSDSA` の `options` が `1`（`IsGC : True`）で親ドメインの部分レプリカ 1個（`PartialCount : 1`）を持ち、子ドメインのインフラストラクチャマスター（`InfrastructureMaster`）の役割も持っています。[画面15-25](#ch15-screen-verify-14-28)のとおりこの子ドメイン内の全 DC が GC であるため、ファントムを持つ非 GC の DC が存在せず、インフラストラクチャマスターと GC が同居しても問題になりません。同じドメインに `IsGlobalCatalog : False` の DC が混在し、かつ Recycle Bin が無効な構成に限って、インフラストラクチャマスターの役割を、GC でない DC へ移してください。

<a id="ch15-gc-placement-6e63130" name="ch15-gc-placement-6e63130"></a>

#### 2.8.4 容量と負荷の見積もり

GC のデータの量は、他ドメインの対象のオブジェクトの数、PAS の各属性の実際の値の大きさと値の数、インデックス、リンク、セキュリティ記述子（SD）などで決まります。すべての属性の最大長を全オブジェクトに掛ける計算も、PAS の属性の数だけを掛ける計算も、正確ではありません。値のない属性（疎な属性、sparse 属性）は領域をほとんど使わず、変更の頻度やメタデータの量も影響し、同じセキュリティ記述子は共有して保存されるからです（[第3章](03-data-store.md#ch03-store-layers)）。

WAN にかかる通信量は、GC の初期構築、PAS への属性追加、定常の増分複製、UGMC の初回・定期取得、およびクライアントからの検索で発生時期と大きさが異なります。最初の構築のときのピークをふだんの平均と比べて、GC は常に重いと結論することはできません。逆に、ふだんの小さい増分だけを見て、災害のときにすべての GC を一斉に作り直せると見積もることもできません。負荷の種類ごとに、主に増える要因と実測すべき時間帯を次に整理します。

| 負荷 | 主な増加要因 | 実測する時間帯 |
|---|---|---|
| 初期部分 NC 取得 | 全ドメイン数・オブジェクト数・PAS 量 | 新 GC 構築・復旧 |
| 増分複製 | 新規・更新・削除、グループ変更 | 通常日・大量プロビジョニング |
| PAS 追加同期 | 既存全対象の追加値 | スキーマ変更後 |
| LDAP 検索 | 頻度、フィルター、返却属性 | 朝のログオン・アプリのバッチ |
| SID 解決 | 認証数、ネスト、GC 集中 | 拠点ログオンピーク |
| UGMC 更新 | 対象数、間隔、失敗・再取得 | 定期タスク・WAN 復旧 |
| バックアップ | データベース形式・実データ量・製品 | 定期取得・復元試験 |

小さい拠点に GC を置くか UGMC を使うかは、これらの組み合わせで判断します。100人などの配置の目安（[2.8.1節](#ch15-gc-placement-b85f2b5)）は参考にとどまり、1台のサーバーがフォレスト全体を頻繁に検索する拠点では、利用者の数だけでは判断できません。また、RODC を使えるかどうかや、書き込み可能な GC が必須かどうかといった製品の要件を、先に満たす必要があります[[2]](#ch15-ref-2)。

UGMC は、拠点の WAN の通信量を減らし、WAN が切れてもログオンできるようにするための仕組みです。権限の変更を早く反映させたい場合や、移動する利用者が多い場合、拠点のアプリケーションが GC の検索を使う場合は、拠点に冗長な GC を置くほうが適することがあります[[2]](#ch15-ref-2)。ただし、GC も複製で情報を受け取るので、GC を置いても変更が即座に反映されるわけではありません。

<a id="ch15-gc-placement-a6c012e" name="ch15-gc-placement-a6c012e"></a>

#### 2.8.5 ログオンと検索に分けた可用性の試験

たとえば、拠点に GC でない DC があって UGMC を有効にしており、さらに GC を使う社内の人名検索のアプリケーションがある場合を考えます。WAN が切れている間も、キャッシュを持つ利用者のログオンは成功しますが、人名検索は遠くの GC に接続できないので失敗します。UGMC で補えるのはログオンのときのグループの情報だけで、フォレスト全体の検索の代わりにはならないからです（[2.4.7節](#ch15-logon-and-gc-bdd23d0)）。

この構成で WAN が切断されているあいだ、成功する処理と失敗する処理がどう分かれるかを[図15-20](#figure-15-global-catalog-22)に示します。

<a id="figure-15-global-catalog-22" name="figure-15-global-catalog-22"></a>

![図15-20 WAN が切れたときに成功する処理と失敗する処理](../images/15-global-catalog-22.png)

**図15-20**　WAN が切れたときに成功する処理と失敗する処理

[図15-20](#figure-15-global-catalog-22)のように、拠点の DC とハブの GC を結ぶ WAN が途絶えると、成功するのは有効な UGMC キャッシュを持つ利用者のログオンだけになります。ハブの GC へ問い合わせが届かなくなるため、GC を使う人名検索は失敗し、初回ログオンやキャッシュ切れなど GC への問い合わせが要るログオンもすべて失敗します。

ログオンについても、キャッシュで成功するのは、すでにその DC にキャッシュがある利用者だけです。初めてその拠点でログオンする利用者、ほかの DC に切り替わった直後の利用者、キャッシュの鮮度が切れた利用者、UPN の所在をまだ解決していない利用者は、GC への問い合わせを必要とします。パスワードを変えた直後の認証では、プライマリドメインコントローラー（PDC）エミュレーターへの問い合わせが起きることもあります（[第14章](14-operations-masters.md#ch14-pdc-emulator-971d702)）。そのため、試験では既存の利用者のログオン 1件だけでなく、初回、2回目以降、別の DC、別のドメイン、検索、グループの変更、WAN の長い停止、復旧の後に追いつくかを分けて確かめます。

拠点に RODC の GC を置いた場合も、検索に応答できることと、アプリケーションが RODC を使えることは別です。書き込み可能な GC を必要とする製品は、拠点の RODC の GC を使わないので、別のサイトの使える GC に到達できなければ動きません[[2]](#ch15-ref-2)。アプリケーションごとに、GC があるという一覧と、そのアプリケーションが実際にその GC を使えるという試験の結果を分けて持つ必要があります。

GC のフェイルオーバーの試験には、DNS の広告、候補の選び方、接続先の証明書、SASL の認証、必要な RPC、検索の条件、PAS、ACL、レプリカの鮮度を含めます。どれか1つが欠けても、ほかの GC への切り替えは成功しないからです。また、2台の GC があっても、同じ故障の範囲（同じホストや同じネットワーク）に依存していたり、クライアントが 1台を固定して指定していたりすれば、想定した冗長性は得られません。

GC が TCP 3268 で特定の検索に応答したからといって、必要なすべてのドメインの最新のユニバーサルグループの情報を持っているとは限りません。GC の準備の既定の条件を満たしたか、対象の NC と PAS の同期は終わったか、認証する DC からの RPC の経路があるか、UGMC のキャッシュの時刻はいつかを、別に確かめます。検索のアプリケーションが使う LDAP の経路と、認証する DC が使うグループの情報の取得の経路は、故障したときに現れる通信もログも違います（[2.4.1節](#ch15-logon-and-gc-abd5db2)、[4.4.1節](#ch15-screen-verify-14-05-a-section)の[画面15-6c](#ch15-screen-verify-14-05-c)）。

逆に、キャッシュでログオンできても、GC が動いていることや、新しい UPN の解決と人名検索を処理できることの証明にはなりません。可用性の試験の結果は、「既存のアカウントの有効なキャッシュによる 2回目以降のログオン」「初回の GC からの取得」「フォレスト全体の検索」「別のドメインの完全な属性の取得」のように、具体的な処理の名前で記録します。そうすれば、どの処理がどの条件で成功したのかを後から読み取れます。

さらに詳しく：[3.3 フォレストの回復と GC](#ch15-forest-recovery)、[3.8 バージョンによる違いと歴史的背景](#ch15-version-history)

<a id="ch15-observations" name="ch15-observations"></a>

### 2.9 状態の確認に使う値とコマンド

GC の調査では、`isGlobalCatalogReady` は準備状態、部分 NC の受信結果は同期の成否、`isMemberOfPartialAttributeSet` はスキーマの PAS 定義、`msDS-Cached-Membership-Time-Stamp` はキャッシュの更新時刻というように、値ごとに示す状態が異なります。主な確認対象とコマンドを次の表にまとめます。

| 値・状態 | 意味 | 確認方法・コマンド | 説明と実例の節 |
| --- | --- | --- | --- |
| `isGlobalCatalogReady` | その DC が GC として利用できる準備状態 | `Get-ADRootDSE` | [2.6.1節](#ch15-gc-readiness-10d5f9e)、[4.8.2節](#ch15-diagnosis-a850013) |
| 部分 NC の同期元と受信結果 | GC の準備を待たせている NC と、最後の受信の成否 | `repadmin /showrepl` | [2.6.1節](#ch15-gc-readiness-10d5f9e)、[4.7.1節](#ch15-screen-verify-14-09-a-section) |
| `isMemberOfPartialAttributeSet` | 属性が PAS に含まれることを示すスキーマの値 | `Get-ADObject`（スキーマ NC 検索） | [2.2.3節](#ch15-replicas-and-pas-91d827a)、[2.2.4節](#ch15-screen-verify-14-02-section) |
| `msDS-Cached-Membership-Time-Stamp` | その DC でグループ所属のキャッシュを最後に更新した時刻 | `Get-ADUser -Properties msDS-Cached-Membership-Time-Stamp` | [3.4節](#ch15-ugmc-2a11c0c)、[4.5節](#ch15-screen-verify-14-12-a-section) |

<a id="ch15-details" name="ch15-details"></a>

## 3. 詳細：グローバルカタログを支える内部構造と動作

<a id="ch15-gc-search-1516679" name="ch15-gc-search-1516679"></a>

### 3.1 GC の検索を処理する DSA とデータベース

前提：[2.3 GC の検索](#ch15-gc-search)

GC は、DC のディレクトリシステムエージェント（DSA。[第3章](03-data-store.md#ch03-store-layers)）に、追加の NC と、GC としての検索の扱いを持たせたものです。TCP 3268 に届いた要求について、DSA は、バインドした主体、検索のベース DN、範囲（scope）、条件（filter）、要求された属性を解釈します。データベースの層はローカルに持つレプリカを使い、[Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）がインデックスとレコードを確認します。GC への要求を、別の中央の検索用データベースに転送する仕組みではありません[[1]](#ch15-ref-1)。

DSA は、どの NC が完全なレプリカで、どれが部分レプリカかを知っていて、部分レプリカへの書き込みを受け付けません。また、DSA はデータベースにある値をすべて返すわけではありません。3268 での検索では、自ドメインのオブジェクトの完全な値がデータベースにあっても、条件に使えるのも結果として返すのも PAS の属性だけです[[19]](#ch15-ref-19)。データベースに何が保存されているかと、どの接続で何を返すかは、別の問題です。

3268番ポートへ届いた検索要求が DC の内部でどの層を通って処理されるかを[図15-21](#figure-15-global-catalog-13)に示します。

<a id="figure-15-global-catalog-13" name="figure-15-global-catalog-13"></a>

![図15-21 3268に届いた検索が通る層](../images/15-global-catalog-13.png)

**図15-21**　3268に届いた検索が通る層

[図15-21](#figure-15-global-catalog-13)のように、クライアントからの検索要求は DC 内部で DSA、データベース層、ESE、`ntds.dit` の順に処理されます。DSA はバインドした主体、起点、範囲、条件、要求属性を解釈し、対象の NC が完全レプリカか部分レプリカかを区別したうえで部分レプリカへの書き込みを防ぎ、PAS の属性だけを返します。データベース層から先はローカルの `ntds.dit` に収まるレプリカを読み出すだけであり、別の中央検索用データベースへ要求を転送するわけではありません。

インデックスは GC のデータの別のコピーではありません。スキーマで属性にインデックスを指定すると、ローカルのデータベースにあるその属性の値を、検索で速く見つけられるようになります。しかし、部分レプリカに値がない属性は、インデックスを指定しても検索できるようにはなりません。そのため、GC の検索で結果が欠けたり遅かったりするときは、原因が PAS（値がない）にあるのか、インデックス（値はあるが速く検索できない）にあるのかを分けて調べます[[3]](#ch15-ref-3)[[12]](#ch15-ref-12)[[13]](#ch15-ref-13)。

DC を GC にすると、他ドメインの部分レプリカのデータも ESE のキャッシュに載るようになり、自ドメインの処理と CPU、メモリー、ディスクの I/O を分け合います。書き込み可能な DC としての役割、認証、複製、フォレスト全体の検索が同じサーバーに重なるので、GC にしたときの性能は、検索の速さだけでなく、これらの処理全体への影響で考える必要があります。単一ドメインのように部分レプリカが増えない場合と、複数ドメインで大きな部分レプリカが増える場合とでは、影響の大きさが違います。

<a id="ch15-pas-changes" name="ch15-pas-changes"></a>

### 3.2 PAS の変更と部分レプリカへの反映

前提：[2.2 GC が持つデータ：部分レプリカと部分属性セット](#ch15-replicas-and-pas)

PAS はスキーマの定義で決まるので、定義を変えれば、すべての GC が持つ属性の範囲が変わります。ただし、定義が変わることと、各 GC の部分レプリカの中身が変わることの間には、値の同期という段階があります。属性を追加したときと外したときで、同期の順序と負荷のかかり方が異なります。

<a id="ch15-pas-changes-411ac72" name="ch15-pas-changes-411ac72"></a>

#### 3.2.1 属性の追加と既存の値の同期

PAS に属性を追加すると、まずスキーマの定義の変更がスキーマ NC の複製で各 DC に届き、その後に各 GC が、追加された属性の値を同期します。

これまで GC に配布していなかった業務コードの属性を、新たに PAS に加える場合を考えます。各 GC が新しいスキーマの定義を受け取って、その属性を部分レプリカに持ってよいと認識しただけでは、以前から各ドメインにある全ユーザーの業務コードの値は、まだ GC にありません。値を持つ各ドメインの同期元から、既存のオブジェクトのその属性の値を取得する段階が必要になります。

もし、スキーマの変更の後に書き換えられた値だけを複製する方式だったとすると、以前に設定されたまま変更されていない業務コードの値は、いつまでも GC に現れません。そのため、PAS に属性を加えたときは、既存のデータの同期が欠かせません。この同期が終わる前に、アプリケーションの GC の検索条件を業務コードに切り替えると、同期の途中の不完全な結果が返ります。スキーマの定義の伝播、各 NC での追加された属性の値の同期、アプリケーションの検索条件の変更は別々の段階なので、検索条件を変えるのは、すべての GC で値の同期が終わったことを確かめてからにします。

同期の範囲は DC のバージョンによって違いました。Windows 2000 の DC だけの環境では、PAS を変更すると、すべての GC が PAS のすべての属性を最初から同期し直しました。Windows 2000 の DC が混在していた時代にも、PAS 全体を最初から同期し直す場合がありました。Windows Server 2003 以降の DC の間では、追加された属性だけが複製されます[[1]](#ch15-ref-1)。そのため、いまの Windows Server 2025 の環境で、PAS を変更するたびに PAS 全体の同期が起きるわけではありません。ただし、追加された属性の値は、対象となるすべてのオブジェクトについて取得する必要があるので、通信とディスクの I/O の負荷がなくなるわけではありません。追加した属性だけだから複製の負荷を無視できるとは言えないので、対象のオブジェクトの数、属性の値の大きさ、サイト間の帯域から、事前に影響を見積もる必要があります（[3.2.2節](#ch15-pas-changes-6713586)）。

Windows Server 2003 では、PAS の同期の開始や完了をイベント 1704、1702 などで判別できました[[1]](#ch15-ref-1)。現行の DC では、イベントの番号だけでなく、本文、対象の NC、同期元、複製のメタデータを照合します。スキーマを変更した直後に一部の GC だけが新しい属性を返さない場合は、定義の変更がまだ届いていないのか、定義は届いたが値の同期が終わっていないのかを調べます。

複数の属性を続けて PAS に加えると、それぞれの定義の更新と値の同期が重なって進むので、どの属性の同期がどこまで進んだかがわかりにくくなります。スキーママスターでの変更、各 GC のイベントと同期の状態、検索結果の期待値を記録しておき、同期の途中の状態を、完全なデータとして本番のアプリケーションに使わせないようにします。

<a id="ch15-pas-changes-6713586" name="ch15-pas-changes-6713586"></a>

#### 3.2.2 追加のコスト：最初の配布と定常の負荷

属性 A を PAS に加えたときの最初の配布は、以前から値を持つすべてのオブジェクトの A を、必要な GC の部分レプリカに入れる処理です。定常の負荷は、その後の A の追加、変更、削除に伴う配布です。小さな属性でも頻繁に更新されれば定常の負荷は大きく、長い属性でもほとんど変わらなければ定常の負荷は小さいです[[12]](#ch15-ref-12)。

容量や帯域には、値を持つオブジェクト数、値の平均長と多値の数、GC の台数とサイト配置、インデックスやメタデータの有無がそれぞれ影響します。これらを単純に掛け合わせた値は概算には使えますが、正確なバイト数にはなりません。実際には、圧縮、接続の共有、実際の変更の配送、値のない属性、セキュリティ記述子の共有、最初の取得の方式が影響するからです。通信量、データベースの増加、メモリー、検索の時間を測って確かめます。

最初の同期だけを見て、ふだんも同じ帯域が要ると考えるのも、ふだんの増分だけを見て、作り直しも簡単だと考えるのも誤りです。複数の GC を同時に加える計画、災害のときに多くの GC を一斉に戻す計画、PAS への追加と大量のアカウントの投入が重なる計画では、ピークの負荷が大きく変わります。

<a id="ch15-pas-changes-fa83621" name="ch15-pas-changes-fa83621"></a>

#### 3.2.3 PAS からの属性の除外

PAS から属性を外しても、各ドメインの完全レプリカにある属性の値が消えるわけではありません。変わるのは、他ドメインの部分レプリカでその属性を保存し、同期するかどうかです。外す前には、その属性を GC から読むアプリケーションがないかを確かめる必要があります。外した後も、各 GC が属性の削除をどこまで処理したか、データベースの中の空き領域がいつ再利用されるか、過去のバックアップにはまだ値が残っていることを考える必要があります。

機密のデータが GC に複製されていたことに気づいて PAS から外しても、それで止まるのはこれからの配布であり、すでにほかの人やシステムが読み取った値が消えるわけではありません。PAS から外すことは、情報の漏えいを元に戻す手段にはなりません。

<a id="ch15-forest-recovery" name="ch15-forest-recovery"></a>

### 3.3 フォレストの回復と GC

前提：[2.2 GC が持つデータ：部分レプリカと部分属性セット](#ch15-replicas-and-pas)、[2.6節](#ch15-gc-readiness)

GC の部分レプリカはほかのドメインのデータの写しです。フォレスト全体をバックアップから回復するときは、この写しと元のドメインとで時点がずれることがあり、通常の運用にはない問題が起きます。

<a id="ch15-forest-recovery-9b43ecd" name="ch15-forest-recovery-9b43ecd"></a>

#### 3.3.1 異なる時点のバックアップが混ざると起きること

各ドメインの DC を異なる時点のバックアップから復元すると、復元した GC の部分レプリカが、そのドメイン自身より新しい、または古い状態を持つことがあります。たとえば、ドメイン A の DC を時点 T1 のバックアップから、ドメイン B の GC をそれより新しい時点 T2 のバックアップから復元すると、B の GC は、A に存在しないオブジェクト（T1 から T2 の間に作られたもの）を A の部分レプリカに持つことになります[[7]](#ch15-ref-7)。そのため、フォレスト回復の手順では、複数ドメインのフォレストで、復元した DC が障害の前に GC だった場合は、GC の指定を外して部分レプリカを取り除きます。単一ドメインのフォレストには他ドメインの部分レプリカがないので、この処置は必要ありません[[7]](#ch15-ref-7)。

この例で、T1 と T2 の間に A で作ったユーザー U があれば、A の回復したデータには U がないのに、B の GC にある A の部分レプリカには U が残ります[[7]](#ch15-ref-7)。これは、Extensible Storage Engine（ESE）のデータベースがそれぞれ正しく終了した状態（clean shutdown）であるかどうかとは別の問題です。どちらのデータベースも壊れてはいませんが、時点がずれています。

復元の時点がずれた結果、検索と認証のあいだにどのような食い違いが生じるかを[図15-22](#figure-15-global-catalog-23)に示します。

<a id="figure-15-global-catalog-23" name="figure-15-global-catalog-23"></a>

![図15-22 復元の時点がずれると GC の部分レプリカに差が出る](../images/15-global-catalog-23.png)

**図15-22**　復元の時点がずれると GC の部分レプリカに差が出る

[図15-22](#figure-15-global-catalog-23)が示すように、時点 T1 と T2 のあいだに作成されたユーザー U がある場合、ドメイン A の DC を T1 から復元し、ドメイン B の GC を T2 から復元すると、両者の状態に食い違いが生じます。A の DC にはユーザー U が存在しないのに、B の GC が持つ A の部分レプリカには U が残るため、B の GC の検索結果には U が現れる一方で、A の DC は U を認証できなくなります。

B の GC をそのままフォレスト全体の検索に使うと、A の DC では認証できない U が、人名検索では見つかってしまいます。ユニバーサルグループの情報にも同じ時点のずれがあれば、存在しないグループの関係が認可の情報に影響し得ます[[7]](#ch15-ref-7)。DC ごとに最新のバックアップを別々に選ぶだけでは、フォレスト全体で一貫した回復の時点は作れません。

回復のときに、古い GC がまだ検索に応答するからといって、そのまま使えるとは限りません。検索の結果、ユニバーサルグループの SID、削除の情報が、回復したドメインと同じ時点にそろっているかを確かめる必要があります。削除されたはずのオブジェクトが残る[残留オブジェクト](../GLOSSARY.md#term-lingering-object)（lingering object）があると、存在しないユーザーがアドレス帳に表示されたり、ドメインを移動したユーザーが二重に見えてメールが届かなくなったりします。さらに、存在しないユニバーサルグループがユーザーのアクセストークンに入るという認可上の問題も起こし得ます[[7]](#ch15-ref-7)[[8]](#ch15-ref-8)。

<a id="ch15-forest-recovery-8def3e1" name="ch15-forest-recovery-8def3e1"></a>

#### 3.3.2 GC の指定の解除と部分レプリカの作り直し

複数ドメインのフォレストを回復するときは、復元した GC の指定を外し、部分レプリカを作り直します[[7]](#ch15-ref-7)。各ドメインの信頼できる完全なデータから新しい GC を作り、必要な NC の同期の完了、rootDSE の準備の状態、広告、実際の検索を確かめます。GC はフォレスト内の全ディレクトリパーティションの同期を終えるまで広告されません。ルートドメインの DC を再び GC にする際は、他ドメインの復元済み DC との間に構成 NC の複製パートナー（`repsFrom`）、`_msdcs` の GUID CNAME、子ゾーンの DNS 委任が整っていることを確かめ、各 DC と強制的に複製させてください[[7]](#ch15-ref-7)[[27]](#ch15-ref-27)。単一ドメインのフォレストでは、他ドメインの部分レプリカの時点のずれがないので、この処置は必要ありません[[7]](#ch15-ref-7)。

フォレスト全体ではなく、複数ドメインのフォレスト内の **1つのドメインだけ**をバックアップから回復した場合も、ほかのドメインの稼働中の GC はすべて、回復したドメインより新しい時点の部分レプリカを持ったままになります[[26]](#ch15-ref-26)。この食い違いを解消する方法は 2つあります。

- 小規模環境：他ドメインのすべての GC から回復対象ドメインのパーティションを `repadmin /unhost` で外し、`repadmin /rehost` で再取得させます。残る GC へ負荷が集中しないよう、サイトごとに段階的に行います。
- GC の停止を許容しにくい大規模環境：回復したドメインの書き込み可能 DC（GC を外したもの）を基準にして、他ドメインの GC から `repadmin /removelingeringobjects` で残留オブジェクトを除去します[[26]](#ch15-ref-26)。

[32KB ページ](../GLOSSARY.md#term-32kb-pages)の任意機能を有効にしたフォレストでは、DC の通常の復元に使えるバックアップの形式も条件になります（[3.8.2節](#ch15-version-history-1fef2ee)）[[9]](#ch15-ref-9)。GC の部分レプリカはほかのドメインから取り直せますが、それは、古い 8KB 形式のバックアップを通常の復元に使えるという意味ではありません。フォレスト全体の回復という特殊な場合と、1台の DC の通常の復元とは、分けて考える必要があります。

<a id="ch15-ugmc-2a11c0c" name="ch15-ugmc-2a11c0c"></a>

### 3.4 サイト アフィニティだけが複製される仕組み

前提：[2.5 ユニバーサルグループのメンバーシップのキャッシュ（UGMC）](#ch15-ugmc)

キャッシュは DC ごとに別々なので、同じサイトのほかの DC がそのアカウントのキャッシュを作るには、どのアカウントが対象かを知る手掛かりが要ります。その手掛かりが、アカウントに記録されるサイト アフィニティです。

各 DC が独立して GC から更新を取得する仕組みと、DC 間で複製されるのがサイト アフィニティだけである点を[図15-23](#figure-15-global-catalog-03)に示します。

<a id="figure-15-global-catalog-03" name="figure-15-global-catalog-03"></a>

![図15-23 UGMC のキャッシュとサイト アフィニティ](../images/15-global-catalog-03.png)

**図15-23**　UGMC のキャッシュとサイト アフィニティ

[図15-23](#figure-15-global-catalog-03)から分かるとおり、UGMC のキャッシュ本体は DC 同士で配布し合うのではなく、各 DC がそれぞれ独立して GC へ更新を要求して保持します。DC 間で複製されるのはサイト アフィニティだけであるため、親和性が複製されても全 DC のキャッシュが一斉に同じ内容になるわけではありません。各 DC が持つキャッシュは、あくまでその DC 自身が最後に GC から取得した時点の内容です。

DC-A で、あるアカウントのサイト アフィニティが更新されると、同じドメインのほかの DC は複製でそれを知ります。複製されるのは、このアカウントはこのサイトで更新の対象になる、という情報であり、DC-A が取得した SID の一覧や、その更新の時刻ではありません[[1]](#ch15-ref-1)。

同じサイトの DC-B は、更新タスクで GC に問い合わせて、自分の一覧を作ります。そのため、DC-A で初めてログオンした直後に DC-B に切り替わると、DC-B ではまだ GC からの取得が必要なことがあります。Windows Server 2003 の資料[[1]](#ch15-ref-1)には、同じサイトの別の DC が最初のキャッシュを作るまでに最大 8時間かかる例があります。両方の DC にキャッシュがそろったかは、経過時間だけで決めず、DC ごとの更新時刻を照会します。

`msDS-Site-Affinity` は多値の属性で、アカウントがログオンした複数のサイトを、それぞれの時刻とともに記録できます[[1]](#ch15-ref-1)。移動する利用者や、ほかのサイトからのネットワーク認証が多いと、そのサイトの実際の人数より多くのアカウントが、更新の対象になり得ます。親和性の時刻は、経過した時間が維持期間の半分を超えたときにだけ書き換えられます[[1]](#ch15-ref-1)。ログオンのたびに書き換えると、そのたびにドメイン NC の複製が起きるからです。

Windows Server 2003 では、サイトの外からの Kerberos ログオンや NTLM のネットワークログオンに親和性を付けない設定（`SamNoGcLogonEnforceKerberosIpCheck`、`SamNoGcLogonEnforceNTLMCheck`）があり、有効にするとキャッシュの対象が減りました[[1]](#ch15-ref-1)。拠点外から拠点内のリソースにアクセスする古いクライアントを使う場合には、NTLM 側の設定を有効にしないことが推奨されていました[[1]](#ch15-ref-1)。設定の変更を検討する場合は、どのアカウントをキャッシュの対象とするかと、対象 DC がその設定をサポートするかを先に確かめます。

<a id="ch15-ugmc-5af41c4" name="ch15-ugmc-5af41c4"></a>

### 3.5 更新の間隔、鮮度の許容期間、親和性の維持期間

前提：[2.5 ユニバーサルグループのメンバーシップのキャッシュ（UGMC）](#ch15-ugmc)

UGMC には、混同しやすい 3つの期間があります。更新の間隔は、DC がいつ GC に問い合わせてキャッシュを新しくするかを決めます。鮮度の許容期間は、古くなったキャッシュをいつまでログオンに使えるかを決めます。サイト アフィニティの維持期間は、どのアカウントをそのサイトで更新し続けるかを決めます[[1]](#ch15-ref-1)。3つは別々に数えられるので、同じ時刻に満了するわけではありません。

Windows Server 2003 の資料[[1]](#ch15-ref-1)は、更新間隔を 8時間、鮮度の許容期間を 7日としています。サイト アフィニティの維持期間は 180日とされていますが、併記の分の値とは合わないため（[2.5.6節](#ch15-ugmc-36c0a14)）、対象の DC の設定と、[2.5.4節](#ch15-ugmc-b2fbe56)の方法で実際の状態を確認します。

キャッシュには、別の判断に使う 2種類の時刻があります。`msDS-Cached-Membership-Time-Stamp` はキャッシュを最後に更新した時刻で、許容期間内にありログオンに使えるかの判定に使います。`msDS-Site-Affinity` の時刻は、そのアカウントがそのサイトでログオンし始めた時刻で、長くログオンしていないアカウントを更新対象から外す判断に使います[[1]](#ch15-ref-1)。鮮度の許容期間、親和性の維持期間、更新間隔は別々の設定であるため、いまのキャッシュでログオンできるか（`msDS-Cached-Membership-Time-Stamp`）と、次回の定期更新の対象に残るか（`msDS-Site-Affinity`）は別々に判定されます。

この 2つの時刻は複製されるかどうかも違います。`msDS-Cached-Membership-Time-Stamp` は複製されないので、DC ごとに違います。`msDS-Site-Affinity` の時刻は、そのアカウントとサイトの関係を保つために使われ、ほかの DC へ複製されます[[1]](#ch15-ref-1)。そのため、DC-A が今日キャッシュを更新し、その親和性が DC-B に複製されても、DC-B が今日同じ一覧を GC から取得したことにはなりません。

更新元のサイトの GC を利用できない、サイトリンクのスケジュールが閉じている、1回の更新の上限に達した、といった理由で更新が遅れると、予定の更新間隔より古い一覧が残ります。その一覧が鮮度の許容期間を過ぎると、次のログオンでは GC からの取得が必要になります。そのため、拠点の WAN を切ってもすぐにはログオンが止まらなかったという試験の結果だけでは、長い障害のときにもログオンできることにはなりません。

Windows Server 2003 世代では、1回の更新で処理するアカウントは既定で 500 が上限でした[[1]](#ch15-ref-1)。これは処理件数の上限であって、保存できるアカウント数に上限を設ける値ではありません[[1]](#ch15-ref-1)。この設定で更新対象が 500 を超えると、1回では更新しきれません。対象数の見積もりには、そのサイトの親和性を持つアカウントを数えます。コンピューターのアカウントにもキャッシュは作られ、ほかのサイトから認証されたアカウントや、ネットワークリソースへの接続で認証されただけのアカウントにも親和性が付くことがあります[[1]](#ch15-ref-1)。拠点の利用者が 100人でも、親和性を持つアカウントは 500 を超える場合があります。

Windows Server 2003 では、更新間隔、鮮度の許容期間（staleness）、サイト アフィニティの維持期間（stickiness）、および 1回の更新上限（refresh limit）をレジストリで調整できました。サイト外からの Kerberos ログオンや NTLM ログオンに親和性を付けるかどうかの条件も、同じくレジストリで変更できました[[1]](#ch15-ref-1)。間隔を短くすると WAN の通信が増え、通信量を抑えるという UGMC の利点が小さくなります[[1]](#ch15-ref-1)。設定は、対象アカウント数と 1回の処理量、権限変更が反映されるまでの時間、WAN の負荷やサイト外からの認証の集中を合わせて判断します。

<a id="ch15-ugmc-a174694" name="ch15-ugmc-a174694"></a>

### 3.6 キャッシュの手動での更新と削除

前提：[2.5 ユニバーサルグループのメンバーシップのキャッシュ（UGMC）](#ch15-ugmc)

DC の rootDSE の操作属性 `updateCachedMemberships` に 1 を書き込む操作は、キャッシュの更新要求です。その DC の NTDS Settings に対する「Refresh Group Cache for Logons」の制御アクセス権が必要です。Windows Server 2003 では、既定で System、Domain Admins、Enterprise Admins にこの権限がありました[[1]](#ch15-ref-1)。サイトのすべてのキャッシュを消す方法もありますが、各アカウントの次のログオンでは再び GC が必要になり、キャッシュを作り直すための WAN 通信が増えます。サイト アフィニティの削除も複製で各 DC に伝わります[[1]](#ch15-ref-1)。すでに作られたトークンやチケットは残るので（[2.5.7節](#ch15-ugmc-54bbba8)）、キャッシュの削除だけで権限をすぐに取り上げることはできません。

要求の成功は、対象のすべての更新が終わったことを意味しません。Windows Server 2003 では、すぐに更新を実行するにはサイトリンクのスケジュールが開いている必要があり、結果は GC を利用できるか、対象が 1回の更新の上限に収まるかにも左右されました[[1]](#ch15-ref-1)。

キャッシュの中身（`msDS-Cached-Membership` と `msDS-Cached-Membership-Time-Stamp`）を消すと、その DC は、そのアカウントの次のログオンかキャッシュの更新のときに、GC から一覧を取得し直します[[1]](#ch15-ref-1)。一方、`msDS-Site-Affinity` を消すと、その削除はドメイン NC の複製でほかの DC にも伝わるので、ほかの DC の更新の対象からも外れます[[1]](#ch15-ref-1)。ある DC のキャッシュの中身だけを消すことと、親和性まで含めて消すことは、影響の範囲が違います。

大量のキャッシュを消しても、そのアカウントが再びログオンすれば、また対象になります。キャッシュが増えすぎた原因が、拠点の外からの認証の集中や、必要以上の親和性にあるなら、消すだけでは解決しません。消した後は、GC からの取得が増えて WAN とハブの GC の負荷が上がり、初回のログオンが再び GC に依存するようになります。また、すでに作られたトークンは変わりません。

緊急にグループの権限を取り消すときは、キャッシュを更新しても、すでにあるトークン、Kerberos のチケット、リソースのセッションはすぐには変わりません（2.5.7節）。最新の値の複製、DC のキャッシュ、新しい認証情報、アプリケーションのセッションの失効まで含めて対処します。変更の後にアクセスを試すときは、どの段階の古い情報が使われていないかを記録しておくと、まだ権限が残っている場合に原因の段階を追えます。

<a id="ch15-gc-readiness-b4286df" name="ch15-gc-readiness-b4286df"></a>

### 3.7 同期が終わる前に広告させる旧来の設定

前提：[2.6 GC の作成と解除](#ch15-gc-readiness)

Windows Server 2003 世代には、同期が終わる前の GC を広告するために、occupancy level や広告までの待ち時間を調整するレジストリ設定がありました。Windows Server 2025 の通常の運用で、ログオンを通すために準備の条件を緩めることは推奨しません。不完全な GC が返すグループ所属や検索結果には欠けがあり、ログオンの可否だけでなくアクセスの判定にも影響するためです。

待ち時間の設定の名前は、現行の DC が記録するイベント 1110 の本文にも現れます。1110 は、必要なディレクトリパーティションを準備するために GC としての広告を遅らせていることを示すイベントで、本文には遅らせる間隔（[4.7.1節](#ch15-screen-verify-14-09-a-section)の記録では `Interval (minutes): 5`）が書かれています。GC にするまで DSA が待つ秒数は、レジストリ値 `Global Catalog Delay Advertisement` で指定できます[[34]](#ch15-ref-34)。

Windows Server 2003 の資料では、`Global Catalog Partition Occupancy` は、読み取り専用のドメイン NC がどこまで追加・同期されたら GC として広告するかを決める値とされています[[1]](#ch15-ref-1)。値が大きいほど条件は厳しく、既定の 6 は、必要なすべての部分レプリカの同期が終わったことを意味します[[1]](#ch15-ref-1)。ドメイン数や、同時に同期する NC の数ではありません。次の表に、各値が表す条件と、その条件で広告した場合に欠ける可能性がある情報を示します。

| 値 | 資料の判定内容 | 情報の違い |
|---:|---|---|
| 0 | 占有要件なし | 必要データなしでも広告し得る危険 |
| 1 | サイト内の少なくとも1つが追加 | 同期元へ接続できたことと完全同期は別 |
| 2 | サイト内の少なくとも1つが完全同期 | 全フォレストはまだ保証しない |
| 3 | サイト内の全必要 NC が追加、1つは完全同期 | データ未完了の NC があり得る |
| 4 | サイト内の全必要 NC が完全同期 | 他サイトの全ドメインの同期完了までは保証しない |
| 5 | フォレストの全必要 NC が追加、1つは完全同期 | 全 NC が存在しても一部は未同期 |
| 6 | フォレストの全必要 NC が完全同期 | 既定値。必要な全部分レプリカの同期完了後に広告する |

この値を下げると、同期が終わる前の GC も広告されるようになります。しかし、同期が終わっていない GC は、グループの情報や検索の結果が欠けたまま応答するので、障害が表に出ない代わりに、不完全な情報での認可や業務の判断を招きます。そのため、可用性を上げる目的でこの値を 0 などに下げることは勧められません。GC の準備が遅れているときは、遅れている NC、同期元、スケジュール、DNS、役割とメタデータを先に特定します。

<a id="ch15-version-history" name="ch15-version-history"></a>

### 3.8 バージョンによる違いと歴史的背景

前提：[2.2 GC が持つデータ：部分レプリカと部分属性セット](#ch15-replicas-and-pas)、[2.8 GC の配置](#ch15-gc-placement)

GC の仕組みには、現行の各バージョンに共通する動作、Windows Server 2025 で加わった要素、Windows Server 2003 以前に由来する歴史的な背景が混在しています。旧世代に由来する値や設定は、現行の OS でも同じとは限らないので、稼働中の DC で確かめてから使ってください。

<a id="ch15-version-history-37fb59d" name="ch15-version-history-37fb59d"></a>

#### 3.8.1 現行の GC の共通動作と世代による違い

本章で説明した GC の基本の仕組み（部分レプリカ、PAS、3268 と 3269 のポート、ユニバーサルグループの所属の取得、UPN の解決、UGMC）は、Windows Server 2016、2019、2022、2025 に共通します。本章で扱った範囲で Windows Server 2025 に固有なのは、[3.8.2節](#ch15-version-history-1fef2ee)で述べる 32KB のデータベースページです。

Windows Server 2003 世代の資料[[1]](#ch15-ref-1)にある UGMC の既定値・レジストリ設定（[3.5節](#ch15-ugmc-5af41c4)）や初期同期前の広告条件（[3.7節](#ch15-gc-readiness-b4286df)）は、Windows Server 2025 でも同じ値とは限りません。UGMC の更新イベント（[4.8.6節](#ch15-diagnosis-c257302)）や GC 準備・PAS 同期のイベント（[4.8.5節](#ch15-diagnosis-db1e407)）も同様であるため、稼働中の DC の設定とイベント本文で確かめます。Windows 2000 の DC があるときの PAS 全体の再同期（[3.2.1節](#ch15-pas-changes-411ac72)）や、NTLM による信頼での UPN ログオンの制約（[2.4.5節](#ch15-logon-and-gc-32528b7)）も、当時の構成に固有の条件です。

<a id="ch15-version-history-1fef2ee" name="ch15-version-history-1fef2ee"></a>

#### 3.8.2 Windows Server 2025 の 32KB データベースページと GC

Windows Server 2025 で導入された 32KB のデータベースページは、GC の検索のプロトコルや PAS の選び方を変えるものではありません。変わるのは、[第3章](03-data-store.md#ch03-store-layers)で見た ESE データベースの保存形式と、多値属性に保存できる値の数の上限に関わる層です。ページが大きくなれば 1ページに収まるデータは増えますが、検索の速さはページの大きさだけでは決まらず、インデックスの有無や検索の条件にも左右されます。そのため、GC が持つ全ドメインの部分レプリカの容量やメモリーの消費を見積もるときに、「ページが 8KB から 32KB へ 4倍になったから検索も 4倍速くなる」とは考えられません。

新しく昇格した Windows Server 2025 の DC は 32KB に対応したデータベースを作りますが、任意機能を有効にするまでは 8KB のページを模擬して動きます。以前の OS からインプレースアップグレードした 2025 の DC は、8KB のデータベースのままです。フォレストの GC だけが 32KB に対応していても、この任意機能は有効にできません。有効化には、GC でない DC や RODC を含むフォレスト内の全 DC が 32KB に対応し、[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）・[フォレスト機能レベル](../GLOSSARY.md#term-ffl)（FFL）・バックアップ体制が条件を満たしている必要があります[[9]](#ch15-ref-9)[[10]](#ch15-ref-10)。有効化の前提条件と確認手順は、32KB データベースページの仕組みに従います（[第4章](04-database-32k-pages.md#ch04-enablement-prerequisites)）。

GC のデータベースには、フォレストのすべてのドメインのアカウントの情報（PAS の範囲）が入っているので、そのバックアップの媒体は厳重に保護する必要があります。また、32KB ページの任意機能を有効にした後は、通常の復元に 32KB 形式のバックアップが必要になります[[9]](#ch15-ref-9)。GC の部分レプリカはほかのドメインから同期し直せば作り直せます。しかし、それとは別に、その DC の自ドメインのデータを含めてフォレストの回復に使えるバックアップが、正しい形式で手元にあるかを考えておく必要があります。

<a id="ch15-values" name="ch15-values"></a>

### 3.9 設定値・既定値・上限の一覧

前提：[2.1 グローバルカタログの役割](#ch15-gc-purpose)〜[2.8 GC の配置](#ch15-gc-placement)

本章で扱ったグローバルカタログ（GC）、部分属性セット（PAS）、および UGMC の設定値・既定値・ポートを次の表にまとめます。

| 項目 | 値 | 条件と補足 | 説明している節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| GC の LDAP / LDAPS 待ち受けポート | TCP 3268（平文・SASL）／TCP 3269（TLS） | 通常のドメイン LDAP（389/636）とは別に、PAS 属性のみを対象に応答する。[[1]](#ch15-ref-1)[[11]](#ch15-ref-11)[[19]](#ch15-ref-19) | [2.3.1節](#ch15-gc-search-dd12300)、[2.7.3節](#ch15-access-and-ports-11ba6e6) | [4.3.1節](#ch15-screen-verify-14-03-section)、[4.6節](#ch15-observe-site-ugmc-options)、[2.3.2節](#ch15-observe-upn-gc-lookup-and-suffixes) |
| ログオン時のユニバーサルグループ取得（`DsGetMemberships`） | TCP 135 ＋ 動的 RPC ポート（49152–65535） | TCP 3268 ではなく、DC 間の複製と同じ RPC インターフェイス（DRSUAPI）で取得する。実機の通信の認証レベルは `Packet privacy` だった（[画面15-6d](#ch15-screen-verify-14-05-d)）。[[11]](#ch15-ref-11) | [2.7.3節](#ch15-access-and-ports-11ba6e6) | [4.4.1節](#ch15-screen-verify-14-05-a-section) |
| DC を GC に指定する `nTDSDSA` の `options` ビット | `0x1`（`IS_GC`） | 指定だけでは利用開始にならず、全部分 NC 同期後に `isGlobalCatalogReady = TRUE`・イベント 1119 となる。[[1]](#ch15-ref-1)[[20]](#ch15-ref-20) | [2.6.1節](#ch15-gc-readiness-10d5f9e) | [4.7.1節](#ch15-screen-verify-14-09-a-section)、[2.8.3節](#ch15-observe-child-dc-gc-role-list) |
| GC 昇格完了を示すレジストリ値（`Global Catalog Promotion Complete`） | `1` | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters`。[[7]](#ch15-ref-7) | [2.6.1節](#ch15-gc-readiness-10d5f9e) | [4.7.1節](#ch15-screen-verify-14-09-a-section) |
| `Global Catalog Partition Occupancy` | `0`〜`6`（既定 `6`：全必要 NC 完全同期） | 値を下げると未同期でも広告されるため通常運用では変更非推奨。[[1]](#ch15-ref-1) | [3.7節](#ch15-gc-readiness-b4286df) | — |
| GC 到達不能時のログオン許可（`IgnoreGCFailures`） | 既定 `0`（GC 必須）、`1`（GC なしで許可） | `HKLM\SYSTEM\CurrentControlSet\Control\Lsa`（`REG_DWORD`）。`1` ではユニバーサルグループの拒否 ACE も評価されないため回復時以外は `0`。[[25]](#ch15-ref-25)[[26]](#ch15-ref-26) | [2.4.7節](#ch15-logon-and-gc-bdd23d0) | — |
| 拠点サイトに GC を配置する利用者数の目安 | 100人超 | Exchange など、低遅延で書き込み可能な GC を要求する製品がある拠点は人数を問わず GC を置く。100人未満で UGMC を使う拠点では、UGMC の DC から GC までを複製で 1ホップ以内にする。[[2]](#ch15-ref-2) | [2.8.1節](#ch15-gc-placement-b85f2b5) | — |
| サイト単位で UGMC を有効にする `nTDSSiteSettings` の `options` ビット | `32`（`0x20`） | 更新元サイトは `msDS-Preferred-GC-Site` で指定可能。[[1]](#ch15-ref-1) | [2.5.1節](#ch15-ugmc-b1891c1) | [4.5節](#ch15-observe-ugmc)、[4.6節](#ch15-observe-site-ugmc-options) |
| UGMC の更新間隔・鮮度許容期間・1回あたりの更新上限 | 更新間隔 480分（8時間）、鮮度許容 10,080分（7日）、上限 500 アカウント | Windows Server 2003 資料の既定値。サイトリンクのスケジュールにも従う。[[1]](#ch15-ref-1) | [2.5.3節](#ch15-ugmc-9fe52a8)、[2.5.6節](#ch15-ugmc-36c0a14)、[3.5節](#ch15-ugmc-5af41c4) | [4.5節](#ch15-screen-verify-14-12-a-section) |
| UGMC 診断ログレベル（`20 Group Caching`）と即時更新属性 | 診断レベル `0`〜`5`（既定 `0`、`2` 以上で詳細記録）／rootDSE `updateCachedMemberships = 1` | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics`。即時更新には `Refresh Group Cache for Logons` 制御アクセス権が必要。[[1]](#ch15-ref-1) | [2.5.6節](#ch15-ugmc-36c0a14)、[3.6節](#ch15-ugmc-a174694) | [4.8.6節](#ch15-diagnosis-c257302) |
| GC 探索用 DNS レコード | `_gc._tcp.<フォレスト名>`、`_ldap._tcp.gc._msdcs.<フォレスト名>`、`_gc._tcp.<サイト名>._sites.<フォレスト名>` | RODC は既定で所属サイトの `_sites` レコードのみ登録する。[[23]](#ch15-ref-23) | [2.6.2節](#ch15-gc-readiness-55ba80c) | [2.6.3節](#ch15-observe-gc-dns-rodc) |
| スキーマにおける PAS 属性指定と代表件数 | `isMemberOfPartialAttributeSet = TRUE`（Windows Server 2025 の既定のスキーマでは 201属性） | Exchange などのスキーマ拡張によりフォレストごとに増える。[[3]](#ch15-ref-3)[[12]](#ch15-ref-12) | [2.2.3節](#ch15-replicas-and-pas-91d827a) | [2.2.4節](#ch15-screen-verify-14-02-section)、[2.4.2節](#ch15-observe-member-attr-gc-pas) |
| 属性定義の主な `searchFlags` ビット | `0x1`（インデックス）、`0x4`（ANR）、`0x40`（VLV インデックス）、`0x80`（機密属性）、`0x200`（RODC 除外） | PAS（`isMemberOfPartialAttributeSet`）とは独立に決まる。[[17]](#ch15-ref-17)[[28]](#ch15-ref-28) | [2.2.3節](#ch15-replicas-and-pas-91d827a)、[2.3.5節](#ch15-gc-search-bac4a89) | [2.2.5節](#ch15-observe-five-attr-flags) |

<a id="ch15-hands-on" name="ch15-hands-on"></a>

## 4. 実機で確かめる：グローバルカタログの動作と設定による違い

<a id="ch15-ho-tools" name="ch15-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

[4.4.1](#ch15-screen-verify-14-05-a-section)・[4.5](#ch15-screen-verify-14-12-a-section)・[4.7.1](#ch15-screen-verify-14-09-a-section)節を試す前に `dc02` が GC の場合は、`repadmin /options dc02 -IS_GC` を実行し、Directory Service ログにイベント 1660（部分レプリカの除去完了）が記録されるまで待って、非 GC にしておいてください（下の事前準備スクリプトに含まれています）。複数の機能にまたがる症状は、[第70章](70-troubleshooting-diagnostics.md#ch70-overview)から確認できます。

第4部の確認で扱う操作の影響と戻し方は、次の表のとおりです。

| 操作 | 対象となる節 | 変わること | 戻し方と確認 |
|---|---|---|---|
| GC の指定・解除 | [4.7.1](#ch15-screen-verify-14-09-a-section)、[4.7.2](#ch15-screen-verify-14-10-a-section) | GC 探索と他ドメインの検索が影響を受けます。GC に指定しても初期同期が済むまでは利用できません。 | 元の GC 指定を記録し、変更した DC だけを元の指定に戻します。準備状態、ポート、SRV レコードを確認します。 |
| UGMC と UPN サフィックスの変更 | [4.4.3](#ch15-screen-verify-14-06-section)、[4.5](#ch15-screen-verify-14-12-a-section) | サイト内のユニバーサルグループ取得方法や、利用できる UPN の候補が変わります。既存のキャッシュや UPN が即座に変わるわけではありません。 | サイトの設定とフォレストのサフィックス一覧を別々に控えます。変更した項目だけを戻し、サイト設定の複製と、既存アカウントへの影響を確認します。 |
| `pktmon` フィルターの登録とパケット採取 | [4.4.1](#ch15-screen-verify-14-05-a-section)、[4.6](#ch15-observe-site-ugmc-options) | 一時的にパケットフィルターと `.etl` ファイルが作成されます。 | `pktmon stop`・`pktmon filter remove` と一時 `.etl` ファイルの削除で片付けます。 |

第4部で参照・変更する主な試験用アカウントと所属ドメイン・OU の対応は次のとおりです（環境に存在しない場合は該当ドメインの `OU=Tests` 配下に事前作成し、確認完了後に削除します）。

| 試験用オブジェクト | 所属ドメイン・場所 | 使用する節 | 扱い |
| --- | --- | --- | --- |
| `euuser01`（画面表記 `emeauser01`） | 子ドメイン `eu.ad.example.com`（`OU=Tests,DC=eu,DC=ad,DC=example,DC=com`） | [4.2](#ch15-screen-verify-14-01-a-section)・[4.3.1](#ch15-screen-verify-14-03-section)・[4.3.2](#ch15-screen-verify-14-04-section)・[4.4.2](#ch15-screen-verify-14-11-section) | `telephoneNumber='03-5550-0101'`・`info='note-01'` を設定し、子ドメインのグローバルグループ `G-Emea` とルートドメインのユニバーサルグループ `U-Forest` の双方へ所属させた読み取り対象 |
| `user01`（子ドメイン側） | 子ドメイン `eu.ad.example.com` | [4.4.3](#ch15-screen-verify-14-06-section) | [4.4.3節](#ch15-screen-verify-14-06-section)で一時的に代替 UPN へ変更し、`finally` ブロックで元の UPN へ戻す |
| `user01`（ルートドメイン側） | ルートドメイン `ad.example.com`（`OU=Tests,DC=ad,DC=example,DC=com`） | [4.5](#ch15-screen-verify-14-12-a-section) | 非 GC の `dc02` で NTLM 認証させ、キャッシュ属性とサイト アフィニティを読み比べる対象 |

```powershell
# 事前準備：試験用アカウント（euuser01・user01）とグループ（G-Emea・U-Forest）を作成する（同名のものがすでにあるときは中止する）
$rootDom = 'DC=ad,DC=example,DC=com'
$childDom = 'DC=eu,DC=ad,DC=example,DC=com'
$childSrv = 'eu-dc01.eu.ad.example.com'
# 後片付けで使う元の状態（OU=Tests を新しく作ったか、dc02 が GC だったか）を記録する
$state = @{ CreatedRootTests = $false; CreatedChildTests = $false; Dc02WasGc = $false }
# 同名のユーザーやグループがすでにあると、後片付けで削除してしまうため、あれば中止する
if ((Get-ADUser -Filter "SamAccountName -eq 'euuser01' -or SamAccountName -eq 'user01'" -Server $childSrv) -or
    (Get-ADGroup -Filter "Name -eq 'G-Emea'" -Server $childSrv) -or
    (Get-ADUser -Filter "SamAccountName -eq 'user01'" -Server dc01) -or
    (Get-ADGroup -Filter "Name -eq 'U-Forest'" -Server dc01)) {
    throw 'euuser01・user01・G-Emea・U-Forest のいずれかがすでにあります。既存のオブジェクトを確かめてから、別の名前に変えて実行してください。'
}
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'Tests'" -SearchBase $rootDom -SearchScope OneLevel -Server dc01)) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $rootDom -ProtectedFromAccidentalDeletion:$false -Server dc01
    $state.CreatedRootTests = $true
}
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'Tests'" -SearchBase $childDom -SearchScope OneLevel -Server $childSrv)) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $childDom -ProtectedFromAccidentalDeletion:$false -Server $childSrv
    $state.CreatedChildTests = $true
}
$pw1 = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'euuser01' -SamAccountName 'euuser01' -Path "OU=Tests,$childDom" `
    -OfficePhone '03-5550-0101' -OtherAttributes @{info='note-01'} -AccountPassword $pw1 -Enabled $true -Server $childSrv
New-ADUser -Name 'user01' -SamAccountName 'user01' -UserPrincipalName 'user01@eu.ad.example.com' `
    -Path "OU=Tests,$childDom" -AccountPassword $pw1 -Enabled $true -Server $childSrv
New-ADUser -Name 'user01' -SamAccountName 'user01' -Path "OU=Tests,$rootDom" -AccountPassword $pw1 -Enabled $true -Server dc01
New-ADGroup -Name 'G-Emea' -GroupScope Global -Path "OU=Tests,$childDom" -Server $childSrv
New-ADGroup -Name 'U-Forest' -GroupScope Universal -Path "OU=Tests,$rootDom" -Server dc01
Add-ADGroupMember -Identity 'G-Emea' -Members 'euuser01' -Server $childSrv
Add-ADGroupMember -Identity "CN=U-Forest,OU=Tests,$rootDom" -Members "CN=euuser01,OU=Tests,$childDom" -Server dc01
repadmin /replicate dc01.ad.example.com $childSrv $childDom | Out-Null

# dc02 の元の GC 指定状態を記録し、4.4.1・4.5・4.7.1 節のために一時的に非 GC にする
$state.Dc02WasGc = (Get-ADDomainController -Identity dc02 -Server dc01).IsGlobalCatalog
# PowerShell を開き直しても戻せるように、記録した状態をファイルに残す
$state | Export-Clixml "$env:TEMP\gc-handson-state.xml"
if ($state.Dc02WasGc) {
    repadmin /options dc02 -IS_GC
    # Directory Service ログに部分レプリカ除去完了のイベント 1660 が記録されてから次へ進む
}
```

第4部のすべての確認を終えた後に、元の GC 状態への復元と試験用オブジェクトの削除を実行してください。`OU=Tests` はほかの章の試験用オブジェクトの親にもなるため、この事前準備で新しく作った場合だけ、空であることを確かめてから削除します。

```powershell
# 第4部のすべての確認を終えた後の復元と試験用オブジェクトの削除
$rootDom = 'DC=ad,DC=example,DC=com'
$childDom = 'DC=eu,DC=ad,DC=example,DC=com'
$childSrv = 'eu-dc01.eu.ad.example.com'
$state = Import-Clixml "$env:TEMP\gc-handson-state.xml"
if ($state.Dc02WasGc -and -not (Get-ADDomainController -Identity dc02 -Server dc01).IsGlobalCatalog) {
    repadmin /options dc02 +IS_GC
}
# 事前準備で作った試験用オブジェクトだけを削除する
Remove-ADUser  -Identity "CN=euuser01,OU=Tests,$childDom" -Confirm:$false -Server $childSrv
Remove-ADUser  -Identity "CN=user01,OU=Tests,$childDom" -Confirm:$false -Server $childSrv
Remove-ADGroup -Identity "CN=G-Emea,OU=Tests,$childDom" -Confirm:$false -Server $childSrv
Remove-ADUser  -Identity "CN=user01,OU=Tests,$rootDom" -Confirm:$false -Server dc01
Remove-ADGroup -Identity "CN=U-Forest,OU=Tests,$rootDom" -Confirm:$false -Server dc01
# OU=Tests は、事前準備で新しく作り、しかも空の場合だけ削除する
foreach ($t in @(
        @{ Created = $state.CreatedChildTests; Dn = "OU=Tests,$childDom"; Server = $childSrv },
        @{ Created = $state.CreatedRootTests;  Dn = "OU=Tests,$rootDom";  Server = 'dc01' })) {
    if ($t.Created -and -not (Get-ADObject -SearchBase $t.Dn -SearchScope OneLevel -Filter * -Server $t.Server)) {
        Remove-ADOrganizationalUnit -Identity $t.Dn -Confirm:$false -Server $t.Server
    }
}
Remove-Item "$env:TEMP\gc-handson-state.xml"
```

<a id="ch15-observe-replicas-and-pas" name="ch15-observe-replicas-and-pas"></a>
<a id="ch15-screen-verify-14-01-a-section" name="ch15-screen-verify-14-01-a-section"></a>

### 4.2 部分レプリカと完全レプリカの属性差を確認する

GC に指定された親ドメイン DC の `hasPartialReplicaNCs` を確認し、子ドメインの同じユーザーを保存ドメインの完全レプリカと GC（`:3268`）から取得して属性一覧の差を比較します（[2.2.1節](#ch15-replicas-and-pas-1db01a4)）。

```powershell
$dsa = (Get-ADDomainController -Identity dc01 -Server dc01).NTDSSettingsObjectDN
(Get-ADObject -Identity $dsa -Server dc01 -Properties hasPartialReplicaNCs).hasPartialReplicaNCs

repadmin /replicate dc01.ad.example.com eu-dc01.eu.ad.example.com 'DC=eu,DC=ad,DC=example,DC=com' | Out-Null
$a = Get-ADUser -Identity 'euuser01' -Server 'eu-dc01.eu.ad.example.com' -Properties *
$b = Get-ADUser -Identity $a.DistinguishedName -Server 'dc01.ad.example.com:3268' -Properties *
"Full: $($a.PropertyNames.Count), GC: $($b.PropertyNames.Count)"
Compare-Object ([string[]]$a.PropertyNames) ([string[]]$b.PropertyNames) |
    Where-Object SideIndicator -eq '<=' |
    Select-Object -ExpandProperty InputObject
```

<a id="ch15-screen-verify-14-01-a" name="ch15-screen-verify-14-01-a"></a>

![画面15-1a GC の NTDS Settings に記録された部分レプリカの NC](../images/captures/VERIFY-15-01-a.png)

**画面15-1a**　GC の NTDS Settings に記録された部分レプリカの NC

子ドメインのユーザー（画面の `emeauser01`）を、子ドメインの DC が持つ完全レプリカと、ルートドメインの `DC01` の GC から読み比べると、[画面15-1a](#ch15-screen-verify-14-01-a)と[画面15-1b](#ch15-screen-verify-14-01-b)のようになります。[画面15-1a](#ch15-screen-verify-14-01-a)は `DC01` の NTDS Settings の `hasPartialReplicaNCs` を確認したもので、子ドメイン NC の DN が 1行返ります。`DC01` は自ドメインのほかに、子ドメインの NC を部分レプリカとして持っていることがわかります。

<a id="ch15-screen-verify-14-01-b" name="ch15-screen-verify-14-01-b"></a>

![画面15-1b 同じユーザーを完全レプリカと GC から読んだときの属性の差](../images/captures/VERIFY-15-01-b.png)

**画面15-1b**　同じユーザーを完全レプリカと GC から読んだときの属性の差

[画面15-1b](#ch15-screen-verify-14-01-b)では、子ドメインの最新の変更を `DC01` へ複製してから、子ドメイン DC の完全レプリカ（`$a`）と `DC01` の GC ポート `:3268`（`$b`）から同じユーザーを `-Properties *` で取得し、`[string[]]` に変換して属性名の一覧を比べています。属性名の数は完全レプリカが `106`、GC が `96` で、完全レプリカにしかない属性（`<=`）が 10個並びます。`info`、`pwdLastSet`、`codePage`、`countryCode` などは PAS の対象外なので、GC から取得できません。`lastLogon`、`logonCount`、`badPwdCount`、`badPasswordTime` は DC ごとにローカルに記録される非複製属性なので、GC の部分レプリカにも届きません[[18]](#ch15-ref-18)。一方、PAS に含まれる `telephoneNumber` は両方にそろうため差分一覧には現れず、部分レプリカとはオブジェクトの属性を PAS の範囲に絞って持つ仕組みだとわかります。

<a id="ch15-observe-gc-search" name="ch15-observe-gc-search"></a>

### 4.3 接続ポートと PAS による検索結果の違いを確認する

同じ DC でも接続ポート（389 と 3268）および検索条件の属性が PAS に含まれるかどうかで、他ドメインのオブジェクトが返るか 0件になるかが分かれます（[2.3節](#ch15-gc-search)）。

<a id="ch15-screen-verify-14-03-section" name="ch15-screen-verify-14-03-section"></a>

#### 4.3.1 接続ポート389と3268の検索結果の違いを確認する

GC ポートに接続しても、検索のベース DN の下にあるオブジェクトしか返らない点はドメインの LDAP と同じです（[2.3.1節](#ch15-gc-search-dd12300)）。GC では、起点の DN の下にある他ドメインの NC も 1台のサーバーの中で続けて検索できるので、フォレストルートのドメインの DN を起点にした subtree 検索は、その下の子ドメインも含みます（[画面15-4](#ch15-screen-verify-14-03)）。しかし、名前空間が連続しない別のツリーのドメインは、フォレストルートの DN の下にはないので含まれません。フォレストのすべてのツリーを一度に検索するには、起点を空（空の base）にして subtree で検索します。空の base で base スコープの検索をすると、サーバー自身の情報を返す rootDSE の読み取りになります。どちらも起点は空ですが、検索スコープによってまったく別の操作になります。

ActiveDirectory モジュールのコマンドレットは ADWS（TCP 9389）に接続し、ADWS が接続先 DC の通常ディレクトリ（389 相当）を、`:3268` を指定したときは GC を照会します。TCP 3268 への直接のパケットは[4.6節](#ch15-observe-site-ugmc-options)で確認します。次のコマンドで、4通りの接続先と起点による検索結果の違いを比べます。

```powershell
$filter = '(sAMAccountName=euuser01)'
# 1. 親ドメイン DC の通常ディレクトリ（389 相当、親ドメイン DN 起点） -> 0 件
Get-ADUser -Server 'dc01.ad.example.com' -SearchBase 'DC=ad,DC=example,DC=com' `
    -SearchScope Subtree -LDAPFilter $filter
# 2. 親ドメイン GC の 3268（親ドメイン DN 起点） -> 子ドメインの部分レプリカから 1 件
Get-ADUser -Server 'dc01.ad.example.com:3268' -SearchBase 'DC=ad,DC=example,DC=com' `
    -SearchScope Subtree -LDAPFilter $filter
# 3. 親ドメイン GC の 3268（空の SearchBase） -> フォレスト全体から 1 件
Get-ADUser -Server 'dc01.ad.example.com:3268' -SearchBase '' `
    -SearchScope Subtree -LDAPFilter $filter
# 4. 子ドメイン DC の通常ディレクトリ（389 相当、子ドメイン DN 起点） -> 完全レプリカから 1 件
Get-ADUser -Server 'eu-dc01.eu.ad.example.com' -SearchBase 'DC=eu,DC=ad,DC=example,DC=com' `
    -SearchScope Subtree -LDAPFilter $filter
```

<a id="ch15-screen-verify-14-03" name="ch15-screen-verify-14-03"></a>

![画面15-4 389 と3268 で同じ検索の結果が変わる](../images/captures/VERIFY-15-03.png)

**画面15-4**　389 と3268 で同じ検索の結果が変わる

子ドメインのユーザー（画面の `emeauser01`）を、同じフィルターのまま接続先と検索のベース DN を変えて 4通りに検索すると、[画面15-4](#ch15-screen-verify-14-03)のようになります。1つ目は、ルートドメインの DC（`DC01`）の 389 に、ルートドメインの DN を起点にした検索で、出力もエラーもありません。ドメインの LDAP ではこの DC が完全レプリカとして持つルートドメインだけが検索され、子ドメインのオブジェクトは返らないからです。2つ目は、同じ起点の検索をルートドメインの DC（`DC01`）の GC の 3268 に送ったもので、子ドメインのユーザーの DN が 1件返ります。GC では、起点の下にある子ドメインの部分レプリカも検索されることがわかります。3つ目の、3268 に空の起点（`-SearchBase ''`）を指定した subtree 検索も、拒否されずに同じ 1件を返します。4つ目は比べるために、子ドメイン DC の 389 に子ドメインの DN を起点にして検索したもので、やはり同じ 1件が返ります。1つ目の結果からわかるように、0件という結果は、オブジェクトが存在しないことではなく、その接続と起点の組み合わせでは見えないことを意味します。

<a id="ch15-screen-verify-14-04-section" name="ch15-screen-verify-14-04-section"></a>

#### 4.3.2 PAS にない属性を条件にした検索結果を確認する

`telephoneNumber`（PAS 内）と `info`（PAS 外）のそれぞれを検索条件に指定し、GC（`:3268`）と保存ドメイン DC（`:389`）で返る件数の差を確認します（[2.3.3節](#ch15-gc-search-61a016c)）。

```powershell
$schema = (Get-ADRootDSE -Server dc01).schemaNamingContext
Get-ADObject -Server dc01 -SearchBase $schema `
    -LDAPFilter '(|(lDAPDisplayName=telephoneNumber)(lDAPDisplayName=info))' `
    -Properties lDAPDisplayName, isMemberOfPartialAttributeSet |
    Format-Table Name, lDAPDisplayName, isMemberOfPartialAttributeSet -AutoSize

# GC（3268）での検索：PAS 内の telephoneNumber は一致し、PAS 外の info は 0 件
@(Get-ADUser -Server 'dc01.ad.example.com:3268' -SearchBase '' `
    -LDAPFilter '(telephoneNumber=03-5550-0101)').Count
@(Get-ADUser -Server 'dc01.ad.example.com:3268' -SearchBase '' `
    -LDAPFilter '(info=note-01)').Count

# 保存ドメイン DC（通常ディレクトリ、389 相当）での検索：両方とも 1 件
@(Get-ADUser -Server 'eu-dc01.eu.ad.example.com' -SearchBase 'DC=eu,DC=ad,DC=example,DC=com' `
    -LDAPFilter '(telephoneNumber=03-5550-0101)').Count
@(Get-ADUser -Server 'eu-dc01.eu.ad.example.com' -SearchBase 'DC=eu,DC=ad,DC=example,DC=com' `
    -LDAPFilter '(info=note-01)').Count

Get-ADUser -Server 'dc01.ad.example.com:3268' -LDAPFilter '(sAMAccountName=euuser01)' `
    -Properties info | Select-Object SamAccountName, info
```

<a id="ch15-screen-verify-14-04" name="ch15-screen-verify-14-04"></a>

![画面15-5 PAS 外の属性を条件にすると0件になる](../images/captures/VERIFY-15-04.png)

**画面15-5**　PAS 外の属性を条件にすると0件になる

`telephoneNumber` と `info` が PAS に入るかをスキーマで確かめてから、それぞれを条件にした検索を GC と子ドメインの DC に送ると、[画面15-5](#ch15-screen-verify-14-04)のようになります。スキーマでは、`Telephone-Number` の `isMemberOfPartialAttributeSet` が `True` で、`Comment`（`info` の属性定義の CN）は空欄です。値が設定されていないので、`info` は PAS に入っていません。GC（`:3268`）に送ると、`telephoneNumber` の条件は `1` 件、`info` の条件は `0` 件になります。同じ 2つの条件を子ドメインの DC に子ドメインの DN を起点にして送ると、どちらも `1` 件です。最後に GC で同じユーザーを `-Properties info` 付きで確認すると、`SamAccountName` は返りますが、`info` の列は空です。オブジェクト自体は GC にあるのに `info` の値がないので、PAS にない属性を条件にすると、存在するオブジェクトも一致しないことがわかります。GC での 0件は、条件の属性が PAS に入っているとわかるまでは、オブジェクトがないことの根拠になりません。

接続ポート（`:389` と `:3268`）と、検索条件の属性が PAS に含まれるかどうかによる検索結果の違いは、次のとおりです。

| 条件の組み合わせ | 検索先（ADWS 経由の対象） | 条件の属性 | 検索結果（他ドメインのオブジェクト） |
| --- | --- | --- | --- |
| 親 DC へ親ドメイン DN 起点で検索 | 通常ディレクトリ（389 相当） | 問わない | 0件（自ドメインのみ対象） |
| 親 GC へ親ドメイン DN または空起点で検索 | `:3268`（GC） | PAS に含まれる（例：`telephoneNumber`） | 一致するオブジェクトが返る |
| 親 GC へ親ドメイン DN または空起点で検索 | `:3268`（GC） | PAS に含まれない（例：`info`） | 0件（属性値が部分レプリカに存在しない） |
| 保存ドメイン DC へ直接検索 | 通常ディレクトリ（389 相当） | PAS に含まれない（例：`info`） | 一致するオブジェクトと属性値が返る |

<a id="ch15-observe-logon-and-gc" name="ch15-observe-logon-and-gc"></a>

### 4.4 グループ所属の取得先と UPN の解決結果を確認する

ログオン時のグループ展開通信（DRSUAPI RPC）、問い合わせ先 DC ごとの `memberOf` の差、代替 UPN サフィックスからの保存ドメイン解決は、それぞれ独立して確認できます（[2.4節](#ch15-logon-and-gc)）。

<a id="ch15-screen-verify-14-05-a-section" name="ch15-screen-verify-14-05-a-section"></a>

#### 4.4.1 ログオン時に DC が GC へグループ情報を問い合わせる通信を確認する

DC が GC からグループの情報を得る通信は、クライアントが GC を検索するときの TCP 3268 の LDAP とは別です（[2.4.1節](#ch15-logon-and-gc-abd5db2)）。GC でない状態かつ UGMC 無効の DC（`dc02`）へクライアントから IP アドレス指定（NTLM）とホスト名指定（Kerberos）で共有接続したときのパケットを `pktmon` と `tshark` で観測し、DC 間の複製と同じ RPC インターフェイス（DRSUAPI。[第8章](08-rpc.md#ch08-ad-interfaces)）の `DsGetMemberships` が使われ、TCP 3268 は使われないことを確認します。

> [!WARNING]
> `pktmon` によるキャプチャは管理者権限を必要とし、既存の `pktmon` フィルターを上書きします。検証用 DC に限定して実行し、終了時はキャプチャの停止・フィルターの削除・一時ファイルの削除まで必ず実行してください。

```powershell
# 1. 非 GC の DC（dc02）上で DC の状態とサイトの UGMC 設定を確認し、パケットキャプチャを開始
if ((Get-ADDomainController -Identity dc02 -Server dc01).IsGlobalCatalog) {
    throw 'dc02 が GC のため 4.1 節の手順で非 GC にしてから実行してください。'
}
repadmin /options dc02
Get-ADDomainController -Filter * -Server dc01 |
    Sort-Object Name | Format-Table Name, Site, IsGlobalCatalog -AutoSize
$cfg = (Get-ADRootDSE -Server dc01).configurationNamingContext
Get-ADObject "CN=NTDS Site Settings,CN=Default-First-Site-Name,CN=Sites,$cfg" `
    -Server dc01 -Properties options | Select-Object DistinguishedName, options

pktmon filter remove | Out-Null
pktmon start --capture --pkt-size 0 --file-name .\gc-logon.etl | Out-Null
```

キャプチャ実行中に、クライアント端末（`client01`）で非 GC の DC（`dc02`、`192.0.2.12`）へ IP アドレス指定（NTLM）で 2回、続いて FQDN 指定（Kerberos）で 1回接続します。

```powershell
# 2. クライアント端末（client01）上で既存接続を切ってから IP 指定（NTLM）2 回と FQDN 指定（Kerberos）1 回を実行
net use \\192.0.2.12\IPC$ /delete 2>$null ; net use \\192.0.2.12\IPC$
Start-Sleep -Seconds 36
net use \\192.0.2.12\IPC$ /delete 2>$null ; net use \\192.0.2.12\IPC$
Start-Sleep -Seconds 36
net use \\dc02.ad.example.com\IPC$ /delete 2>$null ; net use \\dc02.ad.example.com\IPC$
```

接続後に非 GC の DC（`dc02`）へ戻り、キャプチャを停止して Wireshark 同梱の `tshark`（`dc02` または解析端末に導入）で解析したうえで一時ファイルを削除します。

```powershell
# 3. dc02 上でキャプチャを停止し、pcapng へ変換して tshark で解析・一時ファイルを削除
try {
    pktmon stop | Out-Null
    pktmon etl2pcap .\gc-logon.etl --out .\gc-logon.pcapng | Out-Null
    $env:Path += ';C:\Program Files\Wireshark'
    tshark -r .\gc-logon.pcapng -Y 'smb2.cmd == 1 || smb2.cmd == 3 || drsuapi.opnum == 9 || tcp.port == 3268'
    tshark -r .\gc-logon.pcapng -Y 'drsuapi.opnum == 9 && dcerpc.pkt_type == 0' -O dcerpc,drsuapi | Select-String 'Internet Protocol|Transmission Control|Opnum|Auth type|Auth level|Operation'
    tshark -r .\gc-logon.pcapng -Y 'drsuapi.opnum == 9 && dcerpc.pkt_type == 0' -T fields -e frame.number -e ip.src -e tcp.srcport -e ip.dst -e tcp.dstport
    tshark -r .\gc-logon.pcapng -Y 'kerberos.msg_type == 14' -T fields -e frame.number -e kerberos.SNameString
    (tshark -r .\gc-logon.pcapng -Y 'tcp.port == 3268' | Measure-Object).Count
} finally {
    pktmon filter remove | Out-Null
    Remove-Item .\gc-logon.etl, .\gc-logon.pcapng -Force -ErrorAction SilentlyContinue
}
```

<a id="ch15-screen-verify-14-05-a" name="ch15-screen-verify-14-05-a"></a>

![画面15-6a GC でない DC の状態（options、IsGlobalCatalog、サイトの options）](../images/captures/VERIFY-15-05-a.png)

**画面15-6a**　GC でない DC の状態（options、IsGlobalCatalog、サイトの options）

<a id="ch15-screen-verify-14-05-b" name="ch15-screen-verify-14-05-b"></a>

![画面15-6b クライアントの操作（IP アドレス指定の接続を 2回、名前指定の接続を 1回）](../images/captures/VERIFY-15-05-b.png)

**画面15-6b**　クライアントの操作（IP アドレス指定の接続を 2回、名前指定の接続を 1回）

<a id="ch15-screen-verify-14-05-c" name="ch15-screen-verify-14-05-c"></a>

![画面15-6c 接続の時系列に現れる DsGetMemberships](../images/captures/VERIFY-15-05-c.png)

**画面15-6c**　接続の時系列に現れる DsGetMemberships

<a id="ch15-screen-verify-14-05-d" name="ch15-screen-verify-14-05-d"></a>

![画面15-6d DsGetMemberships の要求の詳細と、3268 の通信がないこと](../images/captures/VERIFY-15-05-d.png)

**画面15-6d**　DsGetMemberships の要求の詳細と、3268 の通信がないこと

ルートドメインの非 GC サーバー（画面の `DC2022`）の共有（`IPC$`）へドメインのユーザーで接続し、そのときの通信を `pktmon` で取得して `tshark` で確認すると、[画面15-6a](#ch15-screen-verify-14-05-a)から[画面15-6d](#ch15-screen-verify-14-05-d)のようになります。[画面15-6a](#ch15-screen-verify-14-05-a)では、`repadmin /options` が `(none)` を示し、DC の一覧で対象 DC の `IsGlobalCatalog` が `False`、サイトの NTDS Site Settings の `options` は空です。サイトの `options` が空なので、ユニバーサルグループのメンバーシップのキャッシュ（UGMC。[2.5.1節](#ch15-ugmc-b1891c1)）は使われていません。

[画面15-6b](#ch15-screen-verify-14-05-b)はクライアントでの操作です。IP アドレスで指定した接続を 23:28:52 に行って切断し、36秒後の 23:29:28 にもう一度行い、さらに 23:30:05 に、同じ DC へ FQDN で接続しています。[画面15-6c](#ch15-screen-verify-14-05-c)は、この間の通信から、SMB の `Session Setup Request` と `Tree Connect Request`、`DsGetMemberships`、3268 宛ての通信だけを時刻順に並べたものです。IP アドレスで指定した 2回の接続では、どちらも `NTLMSSP_AUTH` を含む `Session Setup Request` の 3ミリ秒以内に、非 GC の DC から GC である `DC01` への `DsGetMemberships request` と `response` が現れ、そのあとで `Tree Connect Request` が続きます。認証を受けた DC は、`Session Setup` の応答を返す前に、GC へグループの情報を問い合わせています。36秒後の 2回目の接続でも問い合わせが出ているので、少なくともこの間隔では前の結果を使い回していません。

一方、FQDN で指定した接続（23:30:05）では、`Session Setup Request` に `NTLMSSP` の表示がなく、[画面15-6d](#ch15-screen-verify-14-05-d)の `kerberos.msg_type==14` で絞ったコマンドが示すように、`Kerberos` の `AP-REQ`（サービス `cifs`）を運んでいます。この接続の前後に `DsGetMemberships` は現れず、`Tree Connect Request` だけが続きます。同じユーザーでも、NTLM の接続では問い合わせが起き、Kerberos の接続では起きませんでした。Kerberos では、ユーザーのグループの SID が[サービスチケット](../GLOSSARY.md#term-service-ticket)の特権属性証明書（PAC）に入っているので（[第31章](31-kerberos.md#ch31-pac-and-authorization)）、接続を受ける DC がその場で GC に尋ねなくてもよいからです。

[画面15-6d](#ch15-screen-verify-14-05-d)は、1つ目の要求（フレーム 103）の詳細です。`Operation` は `DsGetMemberships (9)`、認証は `Kerberos SSP (16)`、認証レベル（`Auth level`）は `Packet privacy (6)` です。DC 間の DRSUAPI の通信では、呼び出し側にパケットの暗号化（Packet privacy）が求められます（[第8章](08-rpc.md#ch08-rpc-protection)）。2つの要求（フレーム 103 と 141）は、動的ポート `64174` 番への同じ TCP 接続で運ばれており、`tcp.port == 3268` に一致するフレームは 0件です。ログオンのときに DC が GC からグループの情報を得る通信は、3268 の LDAP 検索ではなく、GC の動的ポートへの RPC であることがわかります。

<a id="ch15-screen-verify-14-11-section" name="ch15-screen-verify-14-11-section"></a>

#### 4.4.2 memberOf の一覧は問い合わせ先 DC で異なる

子ドメインのグローバルグループとルートドメインのユニバーサルグループの両方に所属する子ドメインユーザーについて、子ドメイン DC（通常ディレクトリ）とルートドメイン GC（`:3268`）から `memberOf` を読み比べます（[2.4.4節](#ch15-logon-and-gc-a6d5518)）。ルートドメインの `dc01` が GC であることが前提です。

```powershell
(Get-ADUser -Identity 'euuser01' -Server 'eu-dc01.eu.ad.example.com' -Properties memberOf).memberOf
(Get-ADUser -Server 'dc01.ad.example.com:3268' -SearchBase 'DC=ad,DC=example,DC=com' `
    -LDAPFilter '(sAMAccountName=euuser01)' -Properties memberOf).memberOf
```

<a id="ch15-screen-verify-14-11" name="ch15-screen-verify-14-11"></a>

![画面15-7 memberOf の一覧は問い合わせ先 DC で異なる](../images/captures/VERIFY-15-11.png)

**画面15-7**　memberOf の一覧は問い合わせ先 DC で異なる

子ドメインのユーザー（画面の `emeauser01`）を、子ドメインのグローバルグループ `G-Emea` と、ルートドメインのユニバーサルグループ `U-Forest` のメンバーにしてから、その `memberOf` を子ドメインの DC（`EMEA-DC01`）と、ルートドメインの DC（`DC01`）の GC から確認すると、[画面15-7](#ch15-screen-verify-14-11)のようになります。子ドメインの DC からは、`G-Emea` と `U-Forest` の 2件が返りますが、ルートドメインの GC（`:3268`）からは `U-Forest` の 1件だけが返り、`G-Emea` は返りません。ルートドメインの DC（`DC01`）が持つ子ドメインの部分レプリカには、グローバルグループである `G-Emea` の `member` が複製されていないため、そこから逆にたどる `memberOf` にも現れないからです。一方、子ドメインの DC（`EMEA-DC01`）がルートドメインの `U-Forest` を返すのは、この DC も GC であり、ルートドメインのユニバーサルグループの `member` を部分レプリカとして持っているためです。同じユーザーの `memberOf` でも、問い合わせた DC が何を持っているかによって一覧が変わることがわかります。

<a id="ch15-screen-verify-14-06-section" name="ch15-screen-verify-14-06-section"></a>

#### 4.4.3 UPN サフィックスと保存ドメインの対応を確認する

フォレストに代替 UPN サフィックスを一時追加して子ドメインユーザーに設定し、GC（`:3268`）の検索で UPN から保存ドメインの DN が解決できることを確認します（[2.4.5節](#ch15-logon-and-gc-32528b7)）。

> [!WARNING]
> フォレストへの代替 UPN サフィックスの追加・削除と、ユーザーの UPN 変更はフォレスト・ドメイン全体に複製されます。Enterprise Admins 権限で検証用フォレストに限定して実行し、確認後はユーザーの UPN を元に戻してから追加したサフィックスだけを削除してください。

```powershell
# 子ドメイン（eu.ad.example.com）の既存の試験用ユーザー user01 を対象にする
$childSrv = 'eu-dc01.eu.ad.example.com'
$forest = Get-ADForest -Server dc01
$origUpn = (Get-ADUser -Identity 'user01' -Server $childSrv -Properties UserPrincipalName).UserPrincipalName
try {
    Set-ADForest -Identity $forest.Name -UPNSuffixes @{Add='example.com'} -Server dc01
    Set-ADUser -Identity 'user01' -UserPrincipalName 'user01@example.com' -Server $childSrv

    (Get-ADForest -Server dc01).UPNSuffixes
    (Get-ADForest -Server dc01).Domains
    Get-ADObject -Server 'dc01.ad.example.com:3268' -SearchBase '' `
        -LDAPFilter '(userPrincipalName=user01@example.com)' -Properties canonicalName |
        Format-List DistinguishedName, CanonicalName
} finally {
    # 変更前の UPN へ戻してから追加した代替サフィックスを削除する
    if ($origUpn) {
        Set-ADUser -Identity 'user01' -UserPrincipalName $origUpn -Server $childSrv
    } else {
        Set-ADUser -Identity 'user01' -Clear UserPrincipalName -Server $childSrv
    }
    Set-ADForest -Identity $forest.Name -UPNSuffixes @{Remove='example.com'} -Server dc01
}
```

<a id="ch15-screen-verify-14-06" name="ch15-screen-verify-14-06"></a>

![画面15-8 UPN サフィックスと保存ドメインの対応を読む](../images/captures/VERIFY-15-06.png)

**画面15-8**　UPN サフィックスと保存ドメインの対応を読む

フォレストの代替 UPN サフィックスとドメインの一覧を確認し、続けて GC で UPN からユーザーを検索すると、[画面15-8](#ch15-screen-verify-14-06)のようになります。ここでは、`Set-ADForest -UPNSuffixes @{Add='example.com'}` で代替サフィックス `example.com` を登録し、子ドメインのユーザーに `user01@example.com` という UPN を付けてあります。`(Get-ADForest).UPNSuffixes` は `example.com` で、フォレストの `Domains` には `example.com` という名前のドメインはありません。GC（`:3268`）で `(userPrincipalName=user01@example.com)` を検索すると、`DistinguishedName` と `CanonicalName` からアカウントが子ドメインに保存されていることが返ります。サフィックスが `example.com` でもアカウントの保存先は子ドメインであり、それは GC で UPN を検索して初めてわかります。

<a id="ch15-observe-ugmc" name="ch15-observe-ugmc"></a>

### 4.5 UGMC のサイト設定とキャッシュを確認する

UGMC はサイト単位の `NTDS Site Settings` で有効化し、キャッシュ更新時刻は認証した非 GC の DC にのみ残る一方、サイト アフィニティはドメイン内の他 DC へ複製されます（[2.5節](#ch15-ugmc)）。まず管理コンソールでサイト設定の場所を確認し、続けて `options` のビット `32` を有効化して非 GC の DC でのキャッシュ生成と複製範囲を比較します。

<a id="ch15-screen-verify-14-08-a-section" name="ch15-screen-verify-14-08-a-section"></a>

Active Directory サイトとサービス（`dssite.msc`）で各サイトの `NTDS Site Settings` のプロパティを開くと、`Universal Group Membership Caching` の有効・無効と更新元サイトの設定箇所を確認できます（[2.5.1節](#ch15-ugmc-b1891c1)）。確認だけなら、変更を保存せずにプロパティを閉じてください。

<a id="ch15-screen-verify-14-08-a" name="ch15-screen-verify-14-08-a"></a>

![画面15-9a サイトを選ぶと右のペインに NTDS Site Settings が表示される](../images/captures/VERIFY-15-08-a.png)

**画面15-9a**　サイトを選ぶと右のペインに NTDS Site Settings が表示される

<a id="ch15-screen-verify-14-08-b" name="ch15-screen-verify-14-08-b"></a>

![画面15-9b Default-First-Site-Name の NTDS Site Settings（UGMC は無効）](../images/captures/VERIFY-15-08-b.png)

**画面15-9b**　Default-First-Site-Name の NTDS Site Settings（UGMC は無効）

<a id="ch15-screen-verify-14-08-c" name="ch15-screen-verify-14-08-c"></a>

![画面15-9c UGMC を有効にすると更新元のサイトを選べる](../images/captures/VERIFY-15-08-c.png)

**画面15-9c**　UGMC を有効にすると更新元のサイトを選べる

<a id="ch15-screen-verify-14-08-d" name="ch15-screen-verify-14-08-d"></a>

![画面15-9d Osaka の NTDS Site Settings（UGMC は無効）](../images/captures/VERIFY-15-08-d.png)

**画面15-9d**　Osaka の NTDS Site Settings（UGMC は無効）

Active Directory サイトとサービス（`dssite.msc`）でサイトを選ぶと、[画面15-9a](#ch15-screen-verify-14-08-a)のように、右のペインに `Servers` と並んで `NTDS Site Settings` が表示されます。`NTDS Site Settings` は左のツリーには表示されないので、右のペインで選んでプロパティを開きます。`Site Settings` タブには、サイト間トポロジージェネレーター（[ISTG](../GLOSSARY.md#term-istg)）のサーバー（`Default-First-Site-Name` では DC01）と、`Universal Group Membership Caching` の欄があります。欄には `Enable Universal Group Membership Caching` のチェックボックスと `Refresh cache from:` の一覧があります（[画面15-9b](#ch15-screen-verify-14-08-b)）。チェックを入れると `Refresh cache from` を選べるようになり、一覧には `<Default>` と、フォレストのサイト（`CN=Default-First-Site-Name`、`CN=Osaka`）が並びます（[画面15-9c](#ch15-screen-verify-14-08-c)）。`Osaka` サイトの `NTDS Site Settings` を開くと、ISTG は DC03 で、UGMC は無効です（[画面15-9d](#ch15-screen-verify-14-08-d)）。UGMC の設定は DC ごとではなく、サイトごとのプロパティにあります。この一覧にはフォレストのサイトがそのまま並び、選んだサイトに GC があるかどうかは検査されません[[1]](#ch15-ref-1)。

<a id="ch15-screen-verify-14-12-a-section" name="ch15-screen-verify-14-12-a-section"></a>

続けて、サイトの `NTDS Site Settings` の `options` にビット `32` を立てて UGMC を有効化し、GC でない DC（`dc02`）でユーザーを認証させた後、キャッシュ更新時刻（`msDS-Cached-Membership-Time-Stamp`）とサイト アフィニティ（`msDS-Site-Affinity`）が DC 間で複製されるかどうかを比べます（[2.5.4節](#ch15-ugmc-b2fbe56)）。

> [!WARNING]
> サイトの `NTDS Site Settings` で UGMC を有効化・解除すると、そのサイト内の非 GC ドメインコントローラーにおけるログオン時のユニバーサルグループ取得動作が変わります。変更前の `options` 値を保存したうえで、確認後は元の値へ戻してください。

```powershell
if ((Get-ADDomainController -Identity dc02 -Server dc01).IsGlobalCatalog) {
    throw 'dc02 が GC のため 4.1 節の手順で非 GC にしてから実行してください。'
}
$cfg = (Get-ADRootDSE -Server dc01).configurationNamingContext
$siteSettings = "CN=NTDS Site Settings,CN=Default-First-Site-Name,CN=Sites,$cfg"
$prevOpts = (Get-ADObject $siteSettings -Server dc01 -Properties options).options
Set-ADObject $siteSettings -Server dc01 -Replace @{options = ([int]$prevOpts -bor 32)}
try {
    repadmin /syncall dc02 /AeP | Out-Null

    Get-ADDomainController -Filter * -Server dc01 |
        Sort-Object Name | Format-Table Name, Site, IsGlobalCatalog -AutoSize

    # dc02 以外の端末（このコードを実行している dc01 または管理端末）から、dc02 の IP アドレス宛てに user01 で NTLM 認証を行う
    # （同じ IP への既存接続があるとエラー 1219 になるため先に切断し、非表示の乱数パスワードを設定して認証する）
    $userDn = 'CN=user01,OU=Tests,DC=ad,DC=example,DC=com'
    $nb = (Get-ADDomain -Server dc01).NetBIOSName
    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    Set-ADAccountPassword -Identity $userDn -NewPassword $pw -Reset -Server dc02
    $cred = New-Object System.Management.Automation.PSCredential("$nb\user01", $pw)
    $dc02Ip = (Resolve-DnsName dc02.ad.example.com -Type A -DnsOnly).IPAddress | Select-Object -First 1
    net use "\\$dc02Ip\IPC$" /delete 2>$null
    New-PSDrive -Name ZTemp -PSProvider FileSystem -Root "\\$dc02Ip\SYSVOL" -Credential $cred | Out-Null
    Remove-PSDrive -Name ZTemp

    $props = @('msDS-Cached-Membership-Time-Stamp', 'msDS-Site-Affinity')
    Get-ADObject $userDn -Server dc02 -Properties $props |
        Format-List DistinguishedName, msDS-Cached-Membership-Time-Stamp, msDS-Site-Affinity
    Get-ADObject $userDn -Server dc01 -Properties $props |
        Format-List DistinguishedName, msDS-Cached-Membership-Time-Stamp, msDS-Site-Affinity
    Get-ADReplicationAttributeMetadata -Object $userDn -Server dc01 |
        Where-Object AttributeName -like 'msDS-*' |
        Format-Table AttributeName, Version, LastOriginatingChangeTime, LastOriginatingChangeDirectoryServerIdentity -AutoSize
} finally {
    # サイトの options を元に戻す
    if ($null -eq $prevOpts) {
        Set-ADObject $siteSettings -Server dc01 -Clear options
    } else {
        Set-ADObject $siteSettings -Server dc01 -Replace @{options = $prevOpts}
    }
}
```

<a id="ch15-screen-verify-14-12-a" name="ch15-screen-verify-14-12-a"></a>

![画面15-10a サイトの UGMC を有効にする（options に 32 を足す）と、各 DC の GC の状態](../images/captures/VERIFY-15-12-a.png)

**画面15-10a**　サイトの UGMC を有効にする（options に 32 を足す）と、各 DC の GC の状態

<a id="ch15-screen-verify-14-12-b" name="ch15-screen-verify-14-12-b"></a>

![画面15-10b キャッシュの時刻は非 GC の書き込み可能 DC にだけあり、親和性は両方の DC にある](../images/captures/VERIFY-15-12-b.png)

**画面15-10b**　キャッシュの時刻は非 GC の書き込み可能 DC にだけあり、親和性は両方の DC にある

<a id="ch15-screen-verify-14-12-c" name="ch15-screen-verify-14-12-c"></a>

![画面15-10c 複製のメタデータには親和性の行だけがある](../images/captures/VERIFY-15-12-c.png)

**画面15-10c**　複製のメタデータには親和性の行だけがある

サイト `Default-First-Site-Name` で UGMC を有効にし、非 GC の DC（画面の `DC2022`）でユーザーを一度認証させたあとの状態を、[画面15-10a](#ch15-screen-verify-14-12-a)から[画面15-10c](#ch15-screen-verify-14-12-c)に示します。キャッシュ関連属性は、非 GC の DC と GC である DC（`DC01`）の両方で確認し、複製のメタデータも調べています。[画面15-10a](#ch15-screen-verify-14-12-a)では、サイトの NTDS Site Settings の `options` が空だったところに `-bor 32` で UGMC のビット（32）を足し、`options` が `32` になっています。DC の一覧では、`DC01`、`DC02`、`DC03`、`RODC01` の `IsGlobalCatalog` が `True`、`DC2022` が `False` です。このあと 23:39:13 に IP アドレス指定の接続（NTLM）で非 GC の DC（`DC2022`）にユーザーを認証させています。

[画面15-10b](#ch15-screen-verify-14-12-b)はそのユーザーの属性を非 GC の DC（`DC2022`）と GC である DC（`DC01`）から確認したものです。非 GC の DC（画面の `DC2022`）の `msDS-Cached-Membership-Time-Stamp` に `134393135535428894`（`FromFileTime` で変換すると 2026年11月16日 23:39:13）があり、認証させた時刻と一致します。GC である DC（`DC01`）の同じ属性は空です。`msDS-Site-Affinity` は両方の DC に 1件ずつあり、先頭の 16バイトを GUID に変換するとサイト `Default-First-Site-Name` の `objectGUID` と一致します。サイト アフィニティが、サイトを GUID で指す値として記録されていることがわかります。

[画面15-10c](#ch15-screen-verify-14-12-c)では、GC である DC（`DC01`）の複製のメタデータに `msDS-` で始まる属性として `msDS-Site-Affinity` の行（Version 1）だけがあり、`msDS-Cached-Membership` と `msDS-Cached-Membership-Time-Stamp` の行はありません。非 GC の DC（`DC2022`）のメタデータにも同じ 1行だけがあります。親和性は今回の認証より前に書かれて複製されたもので、今回の認証では維持期間の半分を過ぎていないため書き換えられていません（Version は 1 のままです）。キャッシュの中身と時刻は非 GC の DC（`DC2022`）にしかなく、GC である DC（`DC01`）は同じサイトにあっても自分のキャッシュを作りません。

<a id="ch15-observe-site-ugmc-options" name="ch15-observe-site-ugmc-options"></a>
<a id="ch15-observe-site-ugmc-refresh-site" name="ch15-observe-site-ugmc-refresh-site"></a>
<a id="ch15-observe-ugmc-sites-and-gc-3268-pktmon" name="ch15-observe-ugmc-sites-and-gc-3268-pktmon"></a>

### 4.6 各サイトの UGMC 設定と GC ポート3268への検索通信を確認する

構成 NC 配下の全サイトについて `nTDSSiteSettings` の `options` 属性（ビット `32`）と `Get-ADReplicationSite` の `UniversalGroupCachingEnabled`・`UniversalGroupCachingRefreshSite` を確認し、あわせて GC ポート `3268` への LDAP 検索通信を `pktmon` で確認します（[2.3.1節](#ch15-gc-search-dd12300)、[2.5.1節](#ch15-ugmc-b1891c1)）。

> [!WARNING]
> `pktmon` の実行は管理者権限を必要とし、既存の `pktmon` フィルターを上書きします。接続先の `dc03` とは別の端末（`dc01` または `client01`。`dc03` 自身で実行するとループバックになり `pktmon` で採取できません）で実行し、`finally` ブロックでキャプチャ停止・フィルター削除・一時ファイル削除まで完了させてください。

```powershell
$cfg = (Get-ADRootDSE -Server dc01).configurationNamingContext
Get-ADObject -Server dc01 -SearchBase "CN=Sites,$cfg" -LDAPFilter '(objectClass=nTDSSiteSettings)' `
    -Properties options |
    ForEach-Object {
        [pscustomobject]@{
            Site    = ($_.DistinguishedName -split ',')[1]
            Options = $_.options
            UGMC    = ((($_.options -as [int]) -band 32) -eq 32)
        }
    } | Format-Table -AutoSize
Get-ADReplicationSite -Filter * -Server dc01 |
    Select-Object Name, UniversalGroupCachingEnabled, UniversalGroupCachingRefreshSite |
    Format-Table -AutoSize

# TCP 3268 の直接 LDAP 通信を pktmon で確認する（Get-ADUser は ADWS TCP 9389 経由のため LdapConnection を使用）
$etl = Join-Path $env:TEMP 'gc-3268.etl'
$txt = Join-Path $env:TEMP 'gc-3268.txt'
pktmon filter remove | Out-Null
pktmon filter add -p 3268 | Out-Null
pktmon start --capture --pkt-size 128 --file-name $etl | Out-Null
try {
    Add-Type -AssemblyName System.DirectoryServices.Protocols
    $c = New-Object System.DirectoryServices.Protocols.LdapConnection('dc03.ad.example.com:3268')
    try {
        $c.Bind()
        $req = New-Object System.DirectoryServices.Protocols.SearchRequest('DC=ad,DC=example,DC=com', '(objectClass=domainDNS)', 'Base', @('distinguishedName'))
        $res = $c.SendRequest($req)
        $res.Entries | ForEach-Object { $_.DistinguishedName }
    } finally {
        $c.Dispose()
    }
} finally {
    pktmon stop | Out-Null
    pktmon filter remove | Out-Null
}
pktmon etl2txt $etl --out $txt | Out-Null
Select-String -Path $txt -Pattern '\.3268[: ]|Flags \[' | Select-Object -First 8 | ForEach-Object { $_.Line.Trim() }
Remove-Item $etl, $txt -Force -ErrorAction SilentlyContinue
```

<a id="ch15-screen-verify-14-16" name="ch15-screen-verify-14-16"></a>

![画面15-16 全サイトの nTDSSiteSettings options 値と UGMC（ビット32）有効判定](../images/captures/VERIFY-15-16.png)

**画面15-16**　全サイトの nTDSSiteSettings options 値と UGMC（ビット32）有効判定

<a id="ch15-screen-verify-14-25" name="ch15-screen-verify-14-25"></a>

![画面15-17 Get-ADReplicationSite による UGMC 有効状態および UniversalGroupCachingRefreshSite 一覧](../images/captures/VERIFY-15-25.png)

**画面15-17**　Get-ADReplicationSite による UGMC 有効状態および UniversalGroupCachingRefreshSite 一覧

<a id="ch15-screen-verify-14-26" name="ch15-screen-verify-14-26"></a>

![画面15-18 Get-ADReplicationSite の UGMC 状態と GC 3268 検索時の pktmon パケット出力](../images/captures/VERIFY-15-26.png)

**画面15-18**　Get-ADReplicationSite の UGMC 状態と GC 3268 検索時の pktmon パケット出力

[画面15-16](#ch15-screen-verify-14-16)と[画面15-17](#ch15-screen-verify-14-25)では、`Default-First-Site-Name` と `Osaka` の両サイトとも `nTDSSiteSettings` の `options` が未設定（`UGMC : False`）であり、`UniversalGroupCachingRefreshSite` も空欄（既定値）であることが確認できます。両サイトに GC が配置されている構成では UGMC を有効にする必要はありません。

サイトの `NTDS Site Settings` における UGMC（`options` ビット `32`）のオン／オフで変わる動作は次のとおりです。

| UGMC 設定の状態 | `nTDSSiteSettings.options` ビット `32` | サイト内の非 GC DC のログオン動作 |
| --- | --- | --- |
| OFF（既定・`UniversalGroupCachingEnabled = False`） | `0` | ログオンのたびに、利用できる GC（サイトに GC がなければ、ほかのサイトの GC）へユニバーサルグループ所属を問い合わせる。サイトに GC がなく、WAN が切れて GC に届かないと、ログオンに失敗する |
| ON（`UniversalGroupCachingEnabled = True`） | `32`（`0x20`） | 初回ログオン時の所属を非 GC DC にローカルキャッシュし、鮮度期限（Windows Server 2003 の資料の既定は 7日）内は WAN 断でもログオンを継続できる（変更反映は更新間隔まで遅れ得る。同じ資料の既定は 8時間） |

[画面15-18](#ch15-screen-verify-14-26)では、`System.DirectoryServices.Protocols.LdapConnection` を使って別 DC の GC ポート（TCP `3268`）へ直接接続して検索したときに、`pktmon` で採取した TCP `3268` のパケット（`SYN`/`SYN-ACK`/`ACK`/`PSH-ACK` の各フレーム）を示しています。Active Directory モジュールの `Get-ADUser -Server <DC>:3268` は、クライアントと DC の間で ADWS（TCP 9389）を経由して、接続先 DC 側のローカル GC へ問い合わせます（[2.7.3節](#ch15-access-and-ports-11ba6e6)）。ネットワーク上の直接の TCP 3268 通信を確かめるには、このように `LdapConnection` を使います。

<a id="ch15-observe-gc-readiness" name="ch15-observe-gc-readiness"></a>

### 4.7 GC の準備と解除後の状態を確認する

DC を GC に指定してから利用可能になるまでと、指定を外してから部分レプリカが除去されるまでは、いずれも段階ごとに rootDSE・ポート応答・DNS・イベントログの状態が順に変わります（[2.6節](#ch15-gc-readiness)）。

<a id="ch15-screen-verify-14-09-a-section" name="ch15-screen-verify-14-09-a-section"></a>

#### 4.7.1 GC の指定から準備完了・SRV 登録までの変化を確認する

非 GC の DC（`dc02`）を `repadmin /options +IS_GC` で GC に指定し、`isGlobalCatalogReady`、TCP 3268・3269 の待ち受け、Directory Service イベント `1110`・`1119`、および DNS の `_gc._tcp` SRV レコード登録が段階的に進む様子を確認します（[2.6.1節](#ch15-gc-readiness-10d5f9e)）。

> [!WARNING]
> DC を GC に指定すると他ドメインの部分レプリカの初期同期が始まり、完了後に DNS へ GC の SRV レコードが登録されてクライアントの探索対象に加わります。Enterprise Admins 権限で検証用フォレストに限定し、元の `IsGlobalCatalog` 状態を記録したうえで試してください。

```powershell
# 1. 指定前の状態を確認
Get-ADRootDSE -Server dc02 | Select-Object isGlobalCatalogReady
Test-NetConnection -ComputerName dc02.ad.example.com -Port 3268 -WarningAction SilentlyContinue |
    Select-Object RemotePort, TcpTestSucceeded
Resolve-DnsName -Server dc01 -Name '_gc._tcp.ad.example.com' -Type SRV |
    Format-Table NameTarget, Port -AutoSize

# 2. GC のビット（IS_GC）を追加し、準備状態と SRV レコードの変化を確認
repadmin /options dc02 +IS_GC
for ($i = 0; $i -lt 120; $i++) {
    $ready = (Get-ADRootDSE -Server dc02).isGlobalCatalogReady
    $srvCnt = @(Resolve-DnsName -Server dc01 -Name '_gc._tcp.ad.example.com' -Type SRV -DnsOnly -ErrorAction SilentlyContinue |
        Where-Object NameTarget -eq 'dc02.ad.example.com').Count
    "$(Get-Date -Format 'HH:mm:ss') isGlobalCatalogReady=$ready SRV=$srvCnt"
    if ($ready -eq 'TRUE' -and $srvCnt -ge 1) { break }
    Start-Sleep -Seconds 2
}

# 3. イベント 1110・1119 と部分レプリカの受信元を確認
Get-WinEvent -ComputerName dc02 -FilterHashtable @{LogName='Directory Service'; Id=1110,1119} -MaxEvents 4 |
    Format-Table TimeCreated, Id, Message -Wrap
Get-ADDomainController -Filter * -Server dc01 |
    Sort-Object Name | Format-Table Name, Site, IsGlobalCatalog, IsReadOnly -AutoSize
repadmin /showrepl dc02
```

<a id="ch15-screen-verify-14-09-a" name="ch15-screen-verify-14-09-a"></a>

![画面15-11a GC に指定する前の準備状態、ポート、SRV レコード](../images/captures/VERIFY-15-09-a.png)

**画面15-11a**　GC に指定する前の準備状態、ポート、SRV レコード

<a id="ch15-screen-verify-14-09-b" name="ch15-screen-verify-14-09-b"></a>

![画面15-11b GC に指定してからの準備状態と SRV レコードの変化](../images/captures/VERIFY-15-09-b.png)

**画面15-11b**　GC に指定してからの準備状態と SRV レコードの変化

<a id="ch15-screen-verify-14-09-c" name="ch15-screen-verify-14-09-c"></a>

![画面15-11c イベントビューアーで見た Directory Service ログ（GC 準備完了のイベント 1119）](../images/captures/VERIFY-15-09-c.png)

**画面15-11c**　イベントビューアーで見た Directory Service ログ（GC 準備完了のイベント 1119）

イベントログは対象 DC の **イベントビューアー（`eventvwr.msc`）** で `Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service）を開き、右ペインの `Filter Current Log...`（現在のログをフィルター）でイベント ID に `1110,1119` を指定してください。[画面15-11c](#ch15-screen-verify-14-09-c)は、準備完了時に記録されたイベント `1119` のプロパティです。GC 昇格に関わる主なイベントは次のとおりです。

| イベント ID | ログ名 | ソース | レベル / タスク | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- | --- |
| `1110` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | `Information` / `Global Catalog` | `Promotion of this domain controller to a global catalog will be delayed for the following interval. Interval (minutes): 5` | 必要な部分レプリカの準備を待つため、GC 広告が遅延開始された |
| `1119` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | `Information` / `Global Catalog` | `This domain controller is now a global catalog.` | 全部分レプリカの初期同期が完了し、GC として応答できる状態になった |

<a id="ch15-screen-verify-14-09-d" name="ch15-screen-verify-14-09-d"></a>

![画面15-11d GC になった後の DC の一覧と部分レプリカの複製元](../images/captures/VERIFY-15-09-d.png)

**画面15-11d**　GC になった後の DC の一覧と部分レプリカの複製元

対象 DC（画面の `DC2022`）を GC に指定する前と後に、rootDSE の `isGlobalCatalogReady`、TCP 3268・3269 への接続、DNS の `_gc._tcp` の SRV レコード、Directory Service ログのイベントを確認すると、[画面15-11a](#ch15-screen-verify-14-09-a)から[画面15-11c](#ch15-screen-verify-14-09-c)のようになります。指定は `repadmin /options <DC> +IS_GC` で行い、ほかのビットを保ったまま GC のビット（`0x1`）だけを足します（[画面15-11b](#ch15-screen-verify-14-09-b)）。指定の前（[画面15-11a](#ch15-screen-verify-14-09-a)）は、`isGlobalCatalogReady` が `{FALSE}`、3268 と 3269 への接続は `False` で、SRV は既存の 4台だけで対象 DC はありません。指定した後（[画面15-11b](#ch15-screen-verify-14-09-b)）は、23:50:20 に `isGlobalCatalogReady=FALSE`・SRV 0件、23:50:43 に `isGlobalCatalogReady=TRUE`（SRV は 0件のまま）、23:54:01 に SRV が 1件に変わっています。Directory Service ログには、指定直後にイベント 1110（GC への昇格が一定の間隔だけ遅らされる通知）が記録され、初期同期が終わると[画面15-11c](#ch15-screen-verify-14-09-c)のようにイベント 1119（`This domain controller is now a global catalog.`）が記録されます。1119 の後は `isGlobalCatalogReady` が `{TRUE}`、3268 と 3269 にも接続でき、SRV には対象 DC を含む 5件が返ります。DC が GC として準備できたことと、DNS で GC として見つけられるようになることは別の段階で、DNS の登録は準備の完了より後に反映されることがわかります。

[画面15-11d](#ch15-screen-verify-14-09-d)はその後の DC と複製の状態です。`Get-ADDomainController` では 5台とも `IsGlobalCatalog` が `True` で、対象 DC の `hasPartialReplicaNCs` には子ドメイン NC が記録されています。`repadmin /showrepl` の `INBOUND NEIGHBORS` では、子ドメイン NC の複製元が `DC01` と `DC02` の 2台で、どちらも GC です。部分レプリカは、そのドメインの DC からだけでなく、ほかの GC からも受け取れることがわかります（[2.2.2節](#ch15-replicas-and-pas-76cc641)）。

**調査例：GC の指定後も検索先に出てこない**

| 調べる順序 | 画面で確認できること |
|---|---|
| 1. GC に指定されたかを確認する | [画面15-11b](#ch15-screen-verify-14-09-b)では `IS_GC` が付いた直後も `isGlobalCatalogReady=FALSE` です。指定と準備完了は別です。 |
| 2. 準備が完了したかを確認する | [画面15-11c](#ch15-screen-verify-14-09-c)のイベント 1119、rootDSE の `TRUE`、TCP 3268・3269 の応答を照合します。[画面15-11d](#ch15-screen-verify-14-09-d)では部分レプリカの受信も確認できます。 |
| 3. クライアントから見つけられるかを確認する | [画面15-11b](#ch15-screen-verify-14-09-b)では、準備が完了してもすぐには SRV に出ません。準備完了後も見つからない場合は、クライアントが使う DNS サーバーの応答を調べます。 |

<a id="ch15-screen-verify-14-10-a-section" name="ch15-screen-verify-14-10-a-section"></a>

#### 4.7.2 GC の指定を外したときの広告停止と部分レプリカ除去を確認する

`repadmin /options -IS_GC` で GC の指定を外し、`hasPartialReplicaNCs`、TCP 3268 の応答、`ntds.dit` のファイルサイズ、および Directory Service イベント `1659`・`1744`・`1660` の変化を確認します（[2.6.4節](#ch15-gc-readiness-5eb16db)）。

> [!WARNING]
> GC の指定を外すと、その DC は TCP 3268/3269 の応答と GC 用 SRV レコードの登録を停止し、他ドメインの部分レプリカをデータベースから削除します。同じサイト内に稼働中の別の GC があることを確かめたうえで、Enterprise Admins 権限で検証用フォレストに限定して実行してください。元の状態が GC だった場合は、イベント 1660 で除去が完了した後に[4.1節](#ch15-ho-tools)の復元コマンド（`+IS_GC`）で戻してください。

```powershell
$dsa = (Get-ADDomainController -Identity dc02 -Server dc02).NTDSSettingsObjectDN
# 1. 解除前の確認
(Get-ADObject $dsa -Server dc02 -Properties hasPartialReplicaNCs).hasPartialReplicaNCs
Invoke-Command -ComputerName dc02 -ScriptBlock { (Get-Item 'C:\Windows\NTDS\ntds.dit').Length }
Test-NetConnection dc02.ad.example.com -Port 3268 -WarningAction SilentlyContinue |
    Select-Object RemotePort, TcpTestSucceeded

# 2. GC の指定を外す
repadmin /options dc02 -IS_GC

# 3. 解除後の確認とイベント 1659・1744・1660 の照会
(Get-ADObject $dsa -Server dc02 -Properties hasPartialReplicaNCs).hasPartialReplicaNCs
Invoke-Command -ComputerName dc02 -ScriptBlock { (Get-Item 'C:\Windows\NTDS\ntds.dit').Length }
Test-NetConnection dc02.ad.example.com -Port 3268 -WarningAction SilentlyContinue |
    Select-Object RemotePort, TcpTestSucceeded
Get-WinEvent -ComputerName dc02 -FilterHashtable @{LogName='Directory Service'; Id=1659,1744,1660} -MaxEvents 6 |
    Format-Table TimeCreated, Id, Message -Wrap

# 元の状態が GC だった場合は、イベント 1660 の記録を確認してから戻す
# repadmin /options dc02 +IS_GC
```

<a id="ch15-screen-verify-14-10-a" name="ch15-screen-verify-14-10-a"></a>

![画面15-12a GC の指定を外す前の部分レプリカ、ファイルの大きさ、3268](../images/captures/VERIFY-15-10-a.png)

**画面15-12a**　GC の指定を外す前の部分レプリカ、ファイルの大きさ、3268

<a id="ch15-screen-verify-14-10-b" name="ch15-screen-verify-14-10-b"></a>

![画面15-12b NTDS Settings の options を 1 から 0 にする](../images/captures/VERIFY-15-10-b.png)

**画面15-12b**　NTDS Settings の options を 1 から 0 にする

<a id="ch15-screen-verify-14-10-c" name="ch15-screen-verify-14-10-c"></a>

![画面15-12c GC の指定を外した後の部分レプリカ、ファイルの大きさ、3268](../images/captures/VERIFY-15-10-c.png)

**画面15-12c**　GC の指定を外した後の部分レプリカ、ファイルの大きさ、3268

<a id="ch15-screen-verify-14-10-d" name="ch15-screen-verify-14-10-d"></a>

![画面15-12d イベントビューアーで見た Directory Service ログ（部分レプリカ除去イベント 1659 の詳細）](../images/captures/VERIFY-15-10-d.png)

**画面15-12d**　イベントビューアーで見た Directory Service ログ（部分レプリカ除去イベント 1659 の詳細）

GC 解除後の部分レプリカ除去は、対象 DC の **イベントビューアー（`eventvwr.msc`）** で `Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service）を開き、右ペインの `Filter Current Log...`（現在のログをフィルター）でイベント ID `1659`（解除通知や完了も含めて追う場合は `1659,1744,1660`）を指定してください。[画面15-12d](#ch15-screen-verify-14-10-d)は、部分レプリカ除去のイベント `1659` のプロパティです。解除完了までの関連イベントは次のとおりです。

| イベント ID | ログ名 | ソース | レベル / タスク | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- | --- |
| `1659` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | `Information` / `Replication` | `The removal of the following directory partition from the local Active Directory Domain Services database has resumed.`（対象の子ドメイン NC 例：`DC=eu,DC=ad,DC=example,DC=com`） | 他ドメインの部分レプリカをローカル DB から段階的に削除する処理が進んでいる |
| `1744` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | `Information` / `Global Catalog` | `The local domain controller is no longer a global catalog.` | GC としての広告・応答を終了した（除去完了まで再昇格は不可） |
| `1660` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | `Information` / `Replication` | 対象の部分ディレクトリパーティションの削除完了 | ローカル DB からの部分レプリカ除去が完全に終わった |

対象 DC（画面の `DC2022`）の GC 指定を `repadmin /options <DC> -IS_GC` で外し、その前後で `hasPartialReplicaNCs`、`ntds.dit` のファイルの大きさ（`Length`）、3268 への接続、Directory Service ログのイベントを確認すると、[画面15-12a](#ch15-screen-verify-14-10-a)から[画面15-12d](#ch15-screen-verify-14-10-d)のように変化します。外す前（[画面15-12a](#ch15-screen-verify-14-10-a)）は、`hasPartialReplicaNCs` に子ドメイン NC が入り、`ntds.dit` の `Length` が `27262976`、3268 への接続は `True` です。外した後（[画面15-12c](#ch15-screen-verify-14-10-c)）は `hasPartialReplicaNCs` が空になり、3268 への接続は `False` になりますが、`Length` は `27262976` のまま変わりません。イベントログには `1659`（除去の再開）、`1744`（GC 終了）、`1660`（除去完了）の順に記録されます。1744 の本文にあるとおり、内部データが除去されてもオフラインデフラグを行わない限り `ntds.dit` のファイルサイズは減りません（[第3章](03-data-store.md#ch03-tables-and-pages)）。

部分レプリカの除去は優先度が最も低く、通常の複製などが入ると中断して後で再開されます（資料では Windows Server 2003 以降の DC の動作として説明されています）[[1]](#ch15-ref-1)。[画面15-12d](#ch15-screen-verify-14-10-d)のイベント 1659 も除去の再開を示します。部分レプリカ除去の所要時間は、対象オブジェクト数と通常の複製負荷の両方に応じて変わるため、実測値を見積もる際は両方の条件を考慮してください。解除後は、イベント、残っている NC、DNS、アプリケーションの接続先を確かめます。`ntds.dit` のサイズがそのまま保たれるのは通常の動作であり（[画面15-12c](#ch15-screen-verify-14-10-c)）、除去の失敗を示すものではありません。

GC の指定を外すと、その DC は 3268 で応答しなくなり、DNS の GC の SRV レコードの登録も取り消されます。アプリケーションが特定の GC をホスト名で指定して使っていると、その検索やログオンに関わる処理がすぐに止まります。そのため、GC を外す前には、その DC の役割、接続しているアプリケーション、DNS、サイトの中のほかの GC を調べ、外した後は、SRV レコードから消えたことと、クライアントの接続先がほかの GC に切り替わったことを確かめてください。

GC の指定（`+IS_GC`）と指定の解除（`-IS_GC`）の前後で、動作は次のように変わります。

| 確認項目 | 指定なし（`-IS_GC`） | 指定直後（同期中） | 指定済み・準備完了（`+IS_GC`） | 指定の解除後（`-IS_GC` へ戻す） |
| --- | --- | --- | --- | --- |
| `nTDSDSA` の `options` ビット `0x1` | `0`（なし） | `1`（あり） | `1`（あり） | `0`（なし） |
| `isGlobalCatalogReady` | `FALSE` | `FALSE` | `TRUE` | `FALSE` |
| TCP 3268 / 3269 応答 | 接続不可（`False`） | 接続不可（`False`） | 接続可（`True`） | 接続不可（`False`） |
| DNS `_gc._tcp` SRV 登録 | なし | なし | 準備完了後に Netlogon が登録 | 登録を取り消し |
| `hasPartialReplicaNCs` | 空 | 同期対象を追加 | 他ドメイン NC を持つ | 空（除去完了後） |
| `ntds.dit` ファイルサイズ | 基準サイズ | 増加 | 増加後のサイズ | **自動では縮まない**（オフライン最適化が必要） |
| `Directory Service` イベント | — | `1110`（遅延開始） | `1119`（GC 準備完了） | `1659`（除去再開）→ `1744`（GC 終了）→ `1660`（除去完了） |

<a id="ch15-diagnosis" name="ch15-diagnosis"></a>

### 4.8 GC に関わる障害箇所を確認する

GC に関わる障害は、アプリケーションからは「接続できない」「見つからない」「ログオンできない」としか見えないことが多いです。症状から原因の候補を絞り、状態を読み取り、イベントで確かめる順で切り分けを進めます。

<a id="ch15-diagnosis-319be24" name="ch15-diagnosis-319be24"></a>

#### 4.8.1 症状から絞る原因の候補

実際の運用で起きる代表的な症状と、最初に見るべき点をまとめると、次の表のようになります。「分類」はその症状の主な原因の候補、「最初に確認する値・記録」は原因を絞り込むために最初に読む情報です。

| 現象 | 分類 | 最初に確認する値・記録 |
|---|---|---|
| GC に指定済みなのに検索先に見つからない | 初期同期の未完了／広告待ち／DNS | `isGlobalCatalogReady`、部分 NC ごとの受信状態、`_gc._tcp` SRV |
| UPN でログオンできない | 所在解決の失敗／認証経路の遮断 | ユーザーの `userPrincipalName`、保存ドメイン、GC 検索結果、DC ロケーター |
| 一部の属性が返らない | PAS 定義外／ACL 制限／複製の遅れ | スキーマの PAS 定義、接続ポート、同じ主体での完全レプリカとの比較 |
| 拠点だけグループ変更の反映が遅い | UGMC の有効期限／複製の遅れ／既存トークン | `msDS-Cached-Membership-Time-Stamp`、GC の複製状態、ログオンセッション |
| WAN 障害中にキャッシュのないアカウントで初回ログオンが失敗する、または 7日以上更新できずログオンが失敗する | UGMC キャッシュ未作成／有効期限切れ（更新間隔 `Cached Membership Refresh Interval (minutes)` は Windows Server 2003 の資料の既定で 480分＝8時間、鮮度許容期間 `Cached Membership Staleness (minutes)` は同じ資料の既定で 10,080分＝7日[[1]](#ch15-ref-1)） | GC への到達性、`msDS-Cached-Membership-Time-Stamp`、更新タスクのイベント |
| DC の Directory Service ログにイベント 1126（エラー 8240）が記録される | ユニバーサルグループの所属の検索などで、利用できる GC が見つからない[[20]](#ch15-ref-20) | `Get-ADDomainController -Discover -Service GlobalCatalog`、`nltest /dnsgetdc:<ドメイン名> /gc /force`、GC の `isGlobalCatalogReady`、TCP 3268 への接続 |
| 昇格後も GC の準備が完了しない | いずれかのドメイン NC の同期元へ到達不可 | 全ドメイン NC の `repadmin /showrepl`、KCC、RPC 到達性、サイトリンク予定 |
| 復元後に削除済みユーザーが再び現れる | 部分レプリカと保存ドメインの時点差 | バックアップ取得時刻、残留オブジェクト（lingering object）、部分 NC の再構成 |

GC に関わる障害を調べるときは、対象の DC の名前、それが書き込み可能な GC か RODC か、接続したポート、検索の条件、発生した時刻、認証した主体を組にして記録してください。アプリケーションからは同じ「接続エラー」や「該当なし」に見えても、内部の原因は、GC のサービスの停止、RPC の通信の遮断、PAS にない属性、ACL による拒否、古い UGMC のキャッシュなど、それぞれ違うことがあり、これらの情報がなければ区別できないからです。Windows Server 2003 世代の資料にある UGMC の値や広告の条件のレジストリ設定（[3.5節](#ch15-ugmc-5af41c4)、[3.7節](#ch15-gc-readiness-b4286df)）は、いまの設定と照合して状態を把握するための手がかりにすぎません。同期が終わっていない GC を強制的に広告させる、キャッシュをまとめて消す、通信の保護を無効にする、といった操作は、症状を一時的に隠す代わりに、欠けた情報での認可や通信の盗聴の危険を招くので、手早い回避策として使うべきではありません。

<a id="ch15-diagnosis-a850013" name="ch15-diagnosis-a850013"></a>

#### 4.8.2 GC と PAS の状態を読み取る例

次のコマンドレットの組み合わせで、GC と PAS の状態を読み取れます。実行には、リモートサーバー管理ツール（RSAT）の Active Directory モジュール、必要な読み取り権限、ADWS への到達、および GC として応答できる DC が必要です。ドメイン名とサーバー名には対象環境の値を指定してください。Active Directory モジュールのコマンドレットは通常 ADWS を経由して DC に接続しますが、`-Server` に `:3268` を付けると GC としての検索になります（[画面15-4](#ch15-screen-verify-14-03)）[[15]](#ch15-ref-15)。

```powershell
Import-Module ActiveDirectory
$DomainDC = 'dc01.ad.example.com'
$GC = 'dc01.ad.example.com'
$Root = Get-ADRootDSE -Server $DomainDC

Get-ADDomainController -Server $DomainDC -Filter * |
    Select-Object HostName, Domain, Site, IsReadOnly, IsGlobalCatalog

Get-ADRootDSE -Server $GC |
    Select-Object dnsHostName, isGlobalCatalogReady,
        isSynchronized, namingContexts, schemaNamingContext

Get-ADObject -Server $DomainDC `
    -SearchBase $Root.schemaNamingContext `
    -SearchScope OneLevel `
    -LDAPFilter '(&(objectClass=attributeSchema)(isMemberOfPartialAttributeSet=TRUE))' `
    -Properties lDAPDisplayName, attributeID, searchFlags,
        schemaIDGUID, attributeSecurityGUID, systemFlags |
    Select-Object lDAPDisplayName, attributeID, searchFlags,
        schemaIDGUID, attributeSecurityGUID, systemFlags

$GCConnection = $GC + ':3268'
$Results = Get-ADObject -Server $GCConnection `
    -SearchBase '' -SearchScope Subtree `
    -LDAPFilter '(&(objectCategory=person)(userPrincipalName=user01@eu.ad.example.com))' `
    -Properties objectGUID, objectSid, userPrincipalName,
        distinguishedName, displayName

$Results | Select-Object objectGUID, objectSid, userPrincipalName,
    distinguishedName, displayName
```

最後の検索で対象のユーザーが 1件見つかっても、それでわかるのは所在と PAS の属性だけで、詳しい属性、グループ、パスワード、書き込める DC がどこかは、別に調べる必要があります。空の SearchBase（空の base）での subtree 検索がフォレスト全体を検索する意味になるのは、GC に対してだけです（[2.3.1節](#ch15-gc-search-dd12300)）。この例のコマンドレットは通常 ADWS（TCP 9389）経由で DC に接続します。実行する前に、認証の方式と、必要な通信の保護が現在のポリシーに沿っているかを確かめてください（[第18章](18-ldap-security.md#ch18-protection-layers)）。

PAS の一覧はスキーマの定義を読んだものであり、各 GC で各ドメインの値の同期が終わったことを示すものではありません（[3.2.1節](#ch15-pas-changes-411ac72)）。同期の状態を確かめるには、対象のオブジェクトを、そのドメインの DC と各 GC から同じ PAS の属性で読んで比べます。書き込み可能な DC と GC で結果が食い違う原因は、複製の遅れ、ACL の評価差、バックアップ復元時点のずれ、および対象が GC の自ドメインか他ドメインかの違いの 4つに分かれます。属性が GC で返らない場合の切り分けは、[4.8.3節](#ch15-diagnosis-98f8a53)で扱います。

<a id="ch15-diagnosis-98f8a53" name="ch15-diagnosis-98f8a53"></a>

#### 4.8.3 属性が返らない 3つの原因の見分け方

GC の検索結果に属性が現れない症状は、保存有無・権限・時間差の 3つの原因に分かれます。1つ目は PAS に含まれていないため他ドメインの部分レプリカへ複製されていない状態、2つ目はデータベースに値があってもバインドした主体の ACL により読み取りが制限されている状態、3つ目は PAS に含まれるものの最新値の複製がその GC に届く前の時間差です。原因ごとに対処が異なるため、比較の組み合わせからどれに当たるかを先に見分けます。比較の組み合わせごとに得られる切り分けの手掛かりは次のとおりです。

| 比較する方法 | 保存有無（PAS）を切り分ける手掛かり | 権限（ACL）や複製遅延を切り分ける手掛かり |
|---|---|---|
| 保存ドメインの DC と他ドメインの GC を比べる | スキーマで属性が部分属性セット（PAS）に入っているかを確認する | 同じ主体・同じ時刻で値が返るかを比べる |
| 同じ GC に異なる 2つの主体でバインドする | 保持しているデータベース自体は同じである | ACL、機密属性、プロパティセットの権限差が現れる |
| 別の GC に同じ主体でバインドする | 自ドメインの完全レプリカと他ドメインの部分レプリカを区別する | 複製メタデータ、PAS 同期の進捗、バックアップ時点の差が現れる |
| 通常の検索と削除済みオブジェクト表示を比べる | 削除済みオブジェクトは通常の検索では返らない | 必要な LDAP コントロールと読み取り権限、保持期間を確認する |

原因を分けずに属性を PAS に加えると、実は権限の問題だった属性を、すべての GC に余計に配ることになります。逆に、ACL を緩めても、PAS にない属性の値が部分レプリカに現れることはありません。そのため、属性の定義、保存の範囲、主体、鮮度の順に照らし合わせてください。

<a id="ch15-diagnosis-c95122c" name="ch15-diagnosis-c95122c"></a>

#### 4.8.4 GC の準備が終わらない原因の NC ごとの調べ方

GC が必要とする他ドメインの部分レプリカは1つの集合のように見えますが、NC ごとに別々の同期元と受信の状態を持ちます（[2.2.2節](#ch15-replicas-and-pas-76cc641)）。たとえば、ドメイン A と B の部分レプリカの同期は終わり、C だけが同期元に届かない場合、GC の準備の完了を遅らせている原因は C だと絞り込めます。スキーマ NC や構成 NC の複製が成功していても、C の部分レプリカの取得まで成功したとは限りません。

記録には、GC の名前、対象の NC の DN、同期元の DSA、最後の成功と失敗、最初の同期か増分か、PAS の変更の最中か、サイトリンクのスケジュール、実際に RPC が届くか、元のドメインがまだ存在するかを入れます。「GC が準備できていない」という全体の状態だけでなく、これらの項目も記録しておくと、どの条件がそろっていないかを説明できます。

ドメインを廃止した後に、古い `crossRef` や DSA の情報が構成 NC に残っていると、GC がそのドメインの NC をまだ必要なものとして扱ったり、存在しない同期元を探したりして、GC の作成が完了しなくなることがあります[[22]](#ch15-ref-22)。DNS の古い SRV レコードを消しても、構成 NC が整ったことにはなりません。ドメインの廃止が正式な手順で完了しているか、メタデータの削除が済んでいるか、その結果が全 DC に伝わっているかを確かめてください[[22]](#ch15-ref-22)。

構成 NC が整っていても、優先ブリッジヘッドの選び方で同期元に届かないことがあります。管理者が優先ブリッジヘッドに GC でない DC だけを選んでいると、同期元になる他ドメインの GC がブリッジヘッドになれず、GC の作成が終わりません[[22]](#ch15-ref-22)。GC の作成が終わらない DC では、`repadmin /showrepl` に一部のドメインが現れないことがあり、KCC の診断ログをレベル 1 にすると、イベント 1559、1578、1801 が繰り返し記録されます。`dcdiag` では、GC を広告しているかのテスト（Advertising）に失敗することがあります[[22]](#ch15-ref-22)。

<a id="ch15-diagnosis-db1e407" name="ch15-diagnosis-db1e407"></a>

#### 4.8.5 GC の準備、PAS の変更、解除のイベント

次の表に、GC の準備、PAS の変更、GC の解除に関わるイベントと、調査で確かめる項目を示します。表には Windows Server 2003 世代のイベントも含まれるため、実際の DC ではイベント本文を確かめます[[1]](#ch15-ref-1)。このうち 1119 は[画面15-11c](#ch15-screen-verify-14-09-c)、1659 は[画面15-12d](#ch15-screen-verify-14-10-d)に実際の記録があります。

| イベント | 記録される状態 | 調査で確かめる項目 |
|---|---|---|
| 1578 | GC 広告に必要な初期同期段階（occupancy）の達成状態 | どの部分 NC の同期がまだ完了していないか |
| 1110 | 必要な NC が未同期のため GC の広告を遅延中 | `IS_GC` の指定と実際のデータ準備完了の違い |
| 1119 | GC として準備完了し広告を開始した | `isGlobalCatalogReady`、SRV レコード、実際の検索応答 |
| 1575 | 旧世代混在条件による PAS 完全同期の要求 | フォレスト内の DC 世代と同期元 |
| 1704 | PAS に追加された属性の同期開始 | 対象の NC、同期元、追加された属性定義 |
| 1703 | 特定の PAS 同期処理の開始 | イベント本文に示される対象の NC と同期方法 |
| 1702 | PAS 同期の完了 | 1つの NC の完了か、必要な全 NC の完了か |
| 1744 | この DC が GC ではなくなった | 広告停止とクライアント接続先の切り替わり |
| 1659 | 部分 NC のバックグラウンド除去を再開した | 残りのオブジェクト・リンク数と複製の負荷 |
| 1660 | 指定された部分 NC の除去が完了した | 1つの NC の完了か、全部分 NC の除去完了か |

GC の除去の途中で通常の複製が優先されると、除去の終了は遅れますが、それは失敗を意味しません（[2.6.4節](#ch15-gc-readiness-5eb16db)）。イベントの対象の NC を見て、どの部分レプリカの除去がどこまで進んだかを分けて読んでください。また、短い間に GC の指定と解除を繰り返すと、NC ごとに除去と再取得の状態が入り混じます。そのため、前回の変更がどこまで進んだかを確かめてから次の変更を計画してください。

<a id="ch15-diagnosis-c257302" name="ch15-diagnosis-c257302"></a>

#### 4.8.6 UGMC の更新のイベント

Windows Server 2003 では、指定したサイトに GC が見つからず別のサイトを使った場合は 1668、処理するアカウント数の上限に達した場合は 1669、更新が予定より遅れている場合は 1670 が記録されました[[1]](#ch15-ref-1)。番号だけでは原因が決まらないため、本文のサイト名、GC、終了状態、時刻を確認してください。診断ログのレベル（`20 Group Caching`）を上げると詳しいイベントが記録されますが[[1]](#ch15-ref-1)、情報量も増えるため、調査後は元のレベルに戻してください。

次の表に、Windows Server 2003 世代の更新タスクのイベントと、対応する処理の段階を示します[[1]](#ch15-ref-1)。1667〜1670 は既定の記録レベル（0）でも記録され、1776 などは `20 Group Caching` が 2 以上のときに記録されました[[1]](#ch15-ref-1)。Windows Server 2025 で同じ番号が記録された場合も、意味はイベントの本文で確かめます。診断レベルによって記録されないイベントがあるため、記録がないだけではタスクが動いていないと判断できません。

| イベント | 意味 | 次の確認 |
|---|---|---|
| 1667 | 使用した GC サイトが最低コスト候補と一致しない | コスト表、利用できる GC、実経路 |
| 1668 | 優先サイトで GC を見つけず別サイトを利用 | 優先サイトと実サイトの名前 |
| 1669 | タスクのアカウント更新上限に到達 | 対象数、未更新一覧、更新上限（refresh limit） |
| 1670 | キャッシュ更新が鮮度要件から遅れる | 最古の更新時刻、GC 障害、予定 |
| 1671 | 次の予定枠を決められないなどの予定問題 | サイトリンクのスケジュールと時刻 |
| 1776 | 更新タスク開始 | 開始時刻と対象 DC |
| 1777 | タスク終了、終了状態 | 成功/失敗、次の実行 |
| 1778 | 次回実行までの時間 | 実スケジュールと設定の一致 |
| 1779 | 使用する GC の選択 | GC 名、サイト、ドメイン |
| 1781 | 低コストの更新サイトと予定を選択 | サイトリンク・コスト |
| 1782 | 効率的な更新サイトが見つからず別経路など | 選択された候補と失敗条件 |
| 1784 | 指定・候補サイトに GC がない | GC 広告と準備 |
| 1842 | 更新予定に使うサイトリンク | リンク DN、スケジュール |

1回の更新が開始して終了しても、上限や清掃のために、一部のアカウントが更新されずに残ることがあります。そのため、開始のイベントと終了の状態だけでなく、対象の数、最も古い更新の時刻、実際の SID の一覧の変化も確かめます。これらのイベントにはアカウント、サイト、サーバーの情報が含まれるので、診断のデータを保存・共有できる人を限ってください。

<a id="ch15-diagnosis-fbbe1c6" name="ch15-diagnosis-fbbe1c6"></a>

#### 4.8.7 イベント 1644 による検索の負荷の分析

Directory Service ログの[イベント 1644](../GLOSSARY.md#term-ldap-event-1644) に記録される検索の開始点、検索条件（filter）、呼び出し元、処理時間、たどったオブジェクトの数、返した件数などを使うと、多すぎる検索、非効率な検索、時間のかかる検索を分析できます[[16]](#ch15-ref-16)。イベント 1644 を記録するには診断ログのレジストリを変更する必要があり、ログの量も増えるので、本番の環境で行うときは影響を考えて期間を限ってください。

GC の検索が遅いとき、フォレスト全体の検索だから遅いと一括りにすると、原因を見誤ります。次のような原因は、それぞれ対処が違います。

- 1回は速いが回数が多い
- 返す件数は少ないのに大量のオブジェクトをたどっている
- 大きな多値の属性を返している
- PAS にない属性を条件にしている
- 遠い GC までのネットワークの遅延がある
- CPU や LDAP の要求を処理するスレッドのキュー（[ATQ](../GLOSSARY.md#term-atq)）などのリソースが競合している

このほか、サーバー内部の処理時間は、クライアント側で測る所要時間（DNS 解決、TCP 接続、TLS ハンドシェイク、応答の転送を含む）と一致しません。

イベント 1644 などで確認できる項目と、その意味、次に見るべき点は次のとおりです。

| 1644 などで確認できる内容 | 意味 | 次に見るもの |
|---|---|---|
| Starting node | 実際の SearchBase（base） | ドメイン／PAS／別ツリーを含むか |
| Filter | サーバーへ送られた条件 | アプリが期待した条件と一致するか |
| Client | 呼出し元 | 過大頻度のアプリ・プロセス |
| Visited/Returned | 候補評価と結果の関係 | 低選択性・不十分なインデックス・範囲 |
| Search time | サーバーの処理時間 | CPU/I/O/リソース待ち |
| 総検索時間 | 頻度×1回の負荷 | 高頻度の小さい検索の累積 |
| 時間帯 | バッチ・ログオンとの関係 | GC/SID/複製負荷との重なり |

サポート資料の解析のスクリプト（Event1644Reader.ps1）は、取得したイベントログ（EVTX）を分析する例であり、スキーマやインデックスを自動で変更するものではありません[[16]](#ch15-ref-16)。結果から、最も多い検索条件、呼び出し元のクライアント、開始点、負荷の合計を特定し、アプリケーションの検索の頻度、キャッシュ、検索のベース DN、返す属性を見直してください。RAM を増やす、GC を増やす、すべての属性にインデックスを付ける、といった1つの対処に決めてしまうと、原因が別のところにあった場合には効果がありません。

[AD LDS](../GLOSSARY.md#term-ad-lds) と ADAM では、[ページング検索](../GLOSSARY.md#term-ldap-paging)が 1つのインデックスしか使わないため、条件の属性にインデックスがあっても検索が遅くなることがあります[[30]](#ch15-ref-30)。この資料は AD DS の GC の検索を対象にしていません。GC の検索について、「ページング検索なら必ず1つのインデックスしか使わない」「ページングをやめればどの検索も速くなる」と一般化することはできません。対象の OS、更新、検索の形、結果の量を確かめ、いまのイベント 1644 などで、実際にたどったオブジェクトの数と時間を測ってください[[16]](#ch15-ref-16)。

結果が大きい検索でページングをやめると、サイズの制限や、1回の応答のメモリーと転送の量が新たな問題になります。1つの最適化の記事だけでは、結果が欠けないことと、負荷が小さいことの両方を判断できません。PAS、検索のベース DN と範囲（scope）、返す属性、LDAP のコントロール、サーバーのリソースを合わせて考える必要があります。

<a id="ch15-diagnosis-5d70200" name="ch15-diagnosis-5d70200"></a>

#### 4.8.8 一貫性を確かめる試験の例

GC の一貫性を確かめる試験は、何を変え、どの仕組みが働くことを期待し、何を証拠に判断するかを決めて行います。次の表はその試験のケースの例です。

| 試験項目 | 初期状態 | 期待する仕組みの動作 | 判定に使う確認項目 |
|---|---|---|---|
| PAS 属性の保存ドメインでの更新 | 2台の GC が同じ値を持つ | 増分複製で部分レプリカへ届く | 対象の `objectGUID`、属性メタデータ、同じ主体での読み取り |
| PAS 外の属性の検索 | 保存ドメインには値がある | 他ドメインの部分レプリカには保存されない | スキーマの PAS 定義、GC ポートとドメインポートの結果差 |
| 属性の PAS への追加 | 既存のオブジェクトに値がある | スキーマ複製後に各 NC で追加属性の同期が走る | スキーマ属性定義、各部分 NC の PAS 同期イベントと値 |
| ユーザーの UPN 変更 | 旧 UPN で検索できる | 新しい UPN がすべての GC へ伝わる | 同じ `objectGUID`、新旧の UPN、送信元 DC と受信側 GC の更新時刻 |
| ユニバーサルグループからの削除 | ユーザーが既存のトークンを持つ | 複製→UGMC 更新→再認証の順で新しいトークンに反映される | グループのリンク値メタデータ、キャッシュ更新時刻、実際のアクセス判定 |
| GC の初期構築 | 1つのドメインの同期元が停止している | 未同期 NC があるため GC 広告が保留される | 未完了の部分 NC、KCC、rootDSE の `isGlobalCatalogReady` |
| GC 指定の解除 | アプリケーションが特定の FQDN を固定指定 | 広告と TCP 3268 は先に止まり、内部データの除去は後で進む | SRV レコード、TCP 3268 の接続失敗、除去完了イベント（1660） |
| WAN 回線の停止 | UGMC が有効で未キャッシュのユーザーがログオン | ローカルにキャッシュがないためグループ所属を取得できない | 対象 DC のキャッシュ時刻の有無と GC への到達状態 |
| バックアップからの復元時点の差 | 保存ドメインと他ドメイン GC のバックアップ時点が異なる | 部分レプリカに古いオブジェクトや残留オブジェクトが残るおそれ | 復元時点、`objectGUID`、`repadmin /unhost`・`/rehost` による部分 NC 再構成 |

これらの試験の期待は、決まった秒数の内にすべてが終わるといった一律のものではありません。複製やキャッシュの更新はスケジュールや負荷で時間が変わるので、DC、サイト、スケジュール、負荷、ポリシーの条件を記録し、各段階を確認して判断してください。GC の指定の変更や任意機能の有効化を含む試験は、フォレスト全体に影響し、任意機能のように元に戻せないものもあるので、本番の環境でそのまま行わず、正式な計画のもとで隔離した環境で行ってください。

<a id="ch15-summary" name="ch15-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| GC が他ドメインのデータをすべてではなく部分レプリカ（PAS）として持つのはなぜか | 全ドメインの全属性を複製すると容量と複製量が増え秘密情報も広がるため、検索や展開に必要な属性だけを PAS で選び、読み取り専用の部分レプリカとして複製します。 | [2.2節](#ch15-replicas-and-pas) |
| 自ドメインの完全レプリカを持つ GC に TCP 3268 で接続しても、PAS 外の属性が返らないのはなぜか | TCP 3268/3269 の GC エンドポイントは、データベース内のレプリカ種別にかかわらず検索条件と返却属性を PAS に制限するためです。PAS 外の属性は保存ドメインの DC へ接続し直して取得します。 | [2.3節](#ch15-gc-search)、[3.1節](#ch15-gc-search-1516679) |
| DC と GC の間で TCP 3268 だけを許可しても、ログオン時のユニバーサルグループ取得が成功しないのはなぜか | 認証を担当する DC が GC からユニバーサルグループ所属を取得する処理は TCP 3268 の LDAP ではなく、TCP 135 と動的ポートを使う DRSUAPI RPC（`DsGetMemberships`）で行われるためです。 | [2.4節](#ch15-logon-and-gc)、[2.7.3節](#ch15-access-and-ports-11ba6e6) |
| サイトで UGMC を有効にすると、WAN が切れていてもすべての検索とログオンを処理できるか | 処理できません。有効期限内のキャッシュを持つアカウントのログオンは処理できますが、初回ログオンや UPN 所在解決、アプリケーションによるフォレスト全体の GC 検索の代わりにはなりません。 | [2.5節](#ch15-ugmc)、[2.8.5節](#ch15-gc-placement-a6c012e) |
| DC を GC に指定した直後にクライアントから利用できないことがあるのはなぜか | GC の指定後に他ドメインの部分レプリカの初期同期が完了し、`isGlobalCatalogReady` が `TRUE` になってから Netlogon が DNS に SRV レコードを登録する段階を経るためです。 | [2.6節](#ch15-gc-readiness) |
| インフラストラクチャマスターを GC と同じ DC に置いても問題ないのはどのような構成か | 単一ドメインのフォレスト、ドメイン内の全 DC が GC である構成、または AD Recycle Bin が有効なフォレストです。複数ドメインで非 GC が混在し Recycle Bin が無効な場合だけ、GC でない DC へ移します。 | [2.7節](#ch15-access-and-ports)、[2.8.2節](#ch15-gc-placement-40ba56e) |

<a id="ch15-related" name="ch15-related"></a>

関係する章は次のとおりです。データストアの論理構造と物理構造は[第3章](03-data-store.md#ch03-store-layers)、GC の部分レプリカの同期と経路選択は[第11章](11-replication-model.md#ch11-model)と[第12章](12-replication-topology.md#ch12-topology-components)、GC を見つける DNS レコードと DC ロケーターは[第5章](05-dns-ad.md#ch05-dc-locator)で扱っています。インフラストラクチャマスターを含む操作マスターは[第14章](14-operations-masters.md#ch14-fsmo-role-scope-47e1cfe)、LDAP 検索の評価規則は[第17章](17-directory-search.md#ch17-overview)、ユニバーサルグループの SID がチケットとトークンへ入る過程は[第31章](31-kerberos.md#ch31-pac-and-authorization)〜[第37章](37-access-tokens.md#ch37-logon-token)、複数機能にまたがる障害の切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-layered-triage)で扱っています。

物理的な保護が不十分な拠点に書き込み可能な DC を置くリスクは、GC や UGMC では解決しません。[第16章](16-read-only-domain-controllers.md#ch16-overview)では、拠点に配置して GC や UGMC と組み合わせる読み取り専用ドメインコントローラー（RODC）の認証転送・資格情報キャッシュ・一方向複製を説明します。

<a id="ch15-references" name="ch15-references"></a>

## 参考資料

- [1] <a id="ch15-ref-1" name="ch15-ref-1"></a>How the Global Catalog Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc737410(v=ws.10)
- [2] <a id="ch15-ref-2" name="ch15-ref-2"></a>Planning Global Catalog Server Placement。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/planning-global-catalog-server-placement
- [3] <a id="ch15-ref-3" name="ch15-ref-3"></a>Characteristics of Attributes。https://learn.microsoft.com/en-us/windows/win32/ad/characteristics-of-attributes
- [4] <a id="ch15-ref-4" name="ch15-ref-4"></a>FSMO placement and optimization。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/fsmo-placement-and-optimization-on-ad-dcs
- [5] <a id="ch15-ref-5" name="ch15-ref-5"></a>Transfer or seize Operation Master roles in AD DS。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/transfer-or-seize-operation-master-roles-in-ad-ds
- [6] <a id="ch15-ref-6" name="ch15-ref-6"></a>Phantoms, tombstones, and the infrastructure master。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/phantoms-tombstones-infrastructure-master
- [7] <a id="ch15-ref-7" name="ch15-ref-7"></a>AD Forest Recovery - Perform the initial recovery。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-perform-initial-recovery
- [8] <a id="ch15-ref-8" name="ch15-ref-8"></a>How to detect and remove lingering objects。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/information-lingering-objects
- [9] <a id="ch15-ref-9" name="ch15-ref-9"></a>Database 32k pages for Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/32k-pages-optional-feature
- [10] <a id="ch15-ref-10" name="ch15-ref-10"></a>AD DS functional levels。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/active-directory-functional-levels
- [11] <a id="ch15-ref-11" name="ch15-ref-11"></a>Service overview and network port requirements。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [12] <a id="ch15-ref-12" name="ch15-ref-12"></a>Including Attributes in the Global Catalog。https://learn.microsoft.com/en-us/windows/win32/ad/attributes-included-in-the-global-catalog
- [13] <a id="ch15-ref-13" name="ch15-ref-13"></a>Indexed Attributes。https://learn.microsoft.com/en-us/windows/win32/ad/indexed-attributes
- [14] <a id="ch15-ref-14" name="ch15-ref-14"></a>Application Directory Partition Replication。https://learn.microsoft.com/en-us/windows/win32/ad/application-directory-partition-replication
- [15] <a id="ch15-ref-15" name="ch15-ref-15"></a>Get-ADRootDSE。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adrootdse?view=windowsserver2025-ps、Get-ADObject。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adobject?view=windowsserver2025-ps、Get-ADReplicationAttributeMetadata。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adreplicationattributemetadata?view=windowsserver2025-ps
- [16] <a id="ch15-ref-16" name="ch15-ref-16"></a>Use Event1644Reader.ps1 to analyze LDAP query performance。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/event1644reader-analyze-ldap-query-performance
- [17] <a id="ch15-ref-17" name="ch15-ref-17"></a>Search-Flags attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-searchflags
- [18] <a id="ch15-ref-18" name="ch15-ref-18"></a>User Security Attributes。https://learn.microsoft.com/en-us/windows/win32/ad/security-properties
- [19] <a id="ch15-ref-19" name="ch15-ref-19"></a>Searching the Global Catalog。https://learn.microsoft.com/en-us/windows/win32/ad/searching-global-catalog-contents
- [20] <a id="ch15-ref-20" name="ch15-ref-20"></a>Troubleshooting AD Replication error 8240: "no such object on the server"。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/active-directory-replication-error-8240
- [21] <a id="ch15-ref-21" name="ch15-ref-21"></a>Finding a List of Attributes To Query。https://learn.microsoft.com/en-us/windows/win32/ad/finding-a-list-of-attributes-to-query
- [22] <a id="ch15-ref-22" name="ch15-ref-22"></a>Can't promote a Windows Server domain controller to a global catalog server。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/cannot-promote-dc-to-global-catalog-server
- [23] <a id="ch15-ref-23" name="ch15-ref-23"></a>How to optimize the location of a domain controller or global catalog that resides outside of a client's site。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/optimize-dc-location-global-catalog
- [24] <a id="ch15-ref-24" name="ch15-ref-24"></a>Locating domain controllers in Windows and Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/dc-locator
- [25] <a id="ch15-ref-25" name="ch15-ref-25"></a>AD Forest Recovery - Determine how to recover（`IgnoreGCFailures` と回復時のログオン）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-determine-how-to-recover
- [26] <a id="ch15-ref-26" name="ch15-ref-26"></a>AD Forest Recovery - Recover a single domain within a multidomain forest（単一ドメイン回復時の `repadmin /unhost`・`/rehost` と残留オブジェクト）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-recover-single-domain-multidomain-forest
- [27] <a id="ch15-ref-27" name="ch15-ref-27"></a>AD Forest Recovery - Add the global catalog to a domain controller。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-add-gc
- [28] <a id="ch15-ref-28" name="ch15-ref-28"></a>Microsoft, "[MS-ADTS]: Search Flags"（`searchFlags` の全ビット定義と `fRODCFilteredAttribute = 0x200`）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/7c1cdf82-1ecc-4834-827e-d26ff95fb207
- [29] <a id="ch15-ref-29" name="ch15-ref-29"></a>Microsoft, "[MS-ADTS]: GC"（GC ビューに含まれる NC：全ドメイン NC、構成 NC、スキーマ NC）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/54fb1015-3590-44e2-b4a1-b6bf4abaf7ba
- [30] <a id="ch15-ref-30" name="ch15-ref-30"></a>Event ID 1644 when LDAP queries are run（KB 951581）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/ldap-queries-run-slowly
- [31] <a id="ch15-ref-31" name="ch15-ref-31"></a>ms-DS-Site-Affinity attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-msds-site-affinity
- [32] <a id="ch15-ref-32" name="ch15-ref-32"></a>ms-DS-Cached-Membership attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-msds-cached-membership、ms-DS-Cached-Membership-Time-Stamp attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-msds-cached-membership-time-stamp
- [33] <a id="ch15-ref-33" name="ch15-ref-33"></a>Determining an Attribute Type（`systemFlags` の `0x1` は複製しない属性）。https://learn.microsoft.com/en-us/windows/win32/ad/determining-an-attribute-type
- [34] <a id="ch15-ref-34" name="ch15-ref-34"></a>Virtualized Domain Controller Troubleshooting（イベント 1110 の本文）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/virtual-dc/virtualized-domain-controller-troubleshooting
- [35] <a id="ch15-ref-35" name="ch15-ref-35"></a>Install a Replica Windows Server 2012 Domain Controller in an Existing Domain (Level 200)（Global Catalog の既定の選択と `-NoGlobalCatalog`）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/install-a-replica-windows-server-2012-domain-controller-in-an-existing-domain--level-200-

[前の章：第14章](14-operations-masters.md)｜[目次](../README.md#章一覧)｜[次の章：第16章](16-read-only-domain-controllers.md)
