# ドメイン名変更の仕組みと適用限界

[前の章：第27章](27-recovery-recycle-bin.md)｜[目次](../README.md#章一覧)｜[次の章：第29章](29-trusts.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。サポートの判断は Windows Server 2025 を対象とします。Microsoft のサポート技術情報 KB300684 は、現行の Microsoft アプリケーションがドメイン名変更に非対応であることを明示しています[[1]](#ch28-ref-1)。Windows Server 2025 の Active Directory Domain Services（AD DS）単体でドメイン名変更がサポートされるかどうかは、公開資料からは判断できません。

<a id="ch28-key-points" name="ch28-key-points"></a>

**この章のキーポイント**

- 現行の Microsoft アプリケーションは[ドメイン名変更](../GLOSSARY.md#term-domain-rename)をサポートしていません。Active Directory（AD）ドメインの名前はディレクトリの[識別名](../GLOSSARY.md#term-dn)（DN）だけでなく [Domain Name System](../GLOSSARY.md#term-dns)（DNS）・[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）・証明書・外部アプリケーション設定へ文字列として広がります。サインイン名だけを変えるなら、[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）サフィックスの変更で足りる場合があります。
- 旧来のドメイン名変更はドメインのグローバル一意識別子（GUID）と[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）を保ったまま名前を変える操作です。SID で決まるアクセス許可は残りますが、古い名前を文字列として持つ設定は別に直す必要があります。
- 名前の切り替えは各[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）のローカル処理として確定します。切り替え前後の DC は複製の世代（Replication Epoch）が異なるため、一部の DC だけを元に戻しても[フォレスト](../GLOSSARY.md#term-forest)全体は元に戻りません。

**目次**

- [1. 概要：ドメイン名変更とは何か、多段階の個別更新の仕組みと適用限界](#ch28-overview)
  - [1.1 ドメイン名変更とは何か](#ch28-overview-f96a8b5)
  - [1.2 多段階の個別更新の仕組みと適用限界](#ch28-overview-8155bd3)
  - [1.3 全体像](#ch28-overview-b5928ff)
- [2. 基本：代替手段・サポート境界・名前依存を成り立たせる仕組み](#ch28-basics)
  - [2.1 名前変更の目的と代わりの手段](#ch28-rename-alternatives)
  - [2.2 現行サポートの境界](#ch28-support-boundary)
  - [2.3 変わる識別と変わらない識別](#ch28-names-and-identities)
  - [2.4 Rendom による名前変更の流れ](#ch28-rendom-phases)
  - [2.5 名前に依存する周辺の構成](#ch28-name-dependencies)
  - [2.6 検討の成果物と未確認事項の記録](#ch28-assessment-records)
  - [2.7 状態の確認に使う値とコマンド](#ch28-observations)
- [3. 詳細：rendom による名前変更の前提・手順・MS-ADTS 仕様](#ch28-details)
  - [3.1 名前変更の前に整える条件](#ch28-rename-prerequisites)
  - [3.2 目標の記述と更新指示の配布](#ch28-rename-instructions)
  - [3.3 DNS と SPN の事前公開](#ch28-dns-and-spn-publication)
  - [3.4 各 DC での準備確認と実行](#ch28-per-dc-cutover)
  - [3.5 実行後の後処理](#ch28-post-rename-fixup)
  - [3.6 MS-ADTS の NC Rename との対応](#ch28-nc-rename-specification)
  - [3.7 失敗したときの状態と回復](#ch28-partial-failure-recovery)
  - [3.8 設定値・既定値・上限の一覧](#ch28-reference-values)
- [4. 実機で確かめる：UPN 代替と名前依存・フォレスト構造の確認](#ch28-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch28-ho-tools)
  - [4.2 UPN の変更前後で変わる属性を確認する](#ch28-observe-rename-alternatives)
  - [4.3 rendom /list と rendom /showforest でフォレスト構造を表示する](#ch28-observe-rendom-list-showforest)
  - [4.4 DNS 名に依存する属性と DFS 名前空間を確認する](#ch28-observe-name-dependencies)
- [まとめ](#ch28-summary)
- [参考資料](#ch28-references)

<a id="ch28-overview" name="ch28-overview"></a>

## 1. 概要：ドメイン名変更とは何か、多段階の個別更新の仕組みと適用限界

<a id="ch28-overview-f96a8b5" name="ch28-overview-f96a8b5"></a>

### 1.1 ドメイン名変更とは何か

既存ドメインの保護と[フォレスト回復](../GLOSSARY.md#term-forest-recovery)の仕組みは[第27章](27-recovery-recycle-bin.md#ch27-forest-recovery)で説明しました。ドメイン名変更は Rendom（`rendom.exe`）による歴史的な仕組みで、現行の Microsoft アプリケーションではサポートされません。サインイン名だけを変えたい場合は、UPN サフィックスの変更で足りることがあります。

「ドメインの名前を変えたい」という要望には、利用者のサインイン名を変えること、公開サービスの URL を変えること、既存ドメインの DNS 名・NetBIOS 名や親子構造を変えること、別フォレストへ統合することが混在します[[1]](#ch28-ref-1)[[2]](#ch28-ref-2)。主な選択肢の違いは次のとおりです。

| 手段 | 変わる対象 | 変わらない対象と特徴 |
| --- | --- | --- |
| UPN サフィックスの変更 | フォレストの UPN サフィックス一覧と各ユーザーの `userPrincipalName` 属性 | ドメインの DNS 名・NetBIOS 名・SID・DN は変わらない。影響は UPN をキーにする連携先に限られる[[2]](#ch28-ref-2) |
| 新しいフォレストへの移行 | 新しいドメイン・SID・アカウント・信頼・ポリシーを構築して主体を移す | 既存ドメインの名前変更に伴う副作用がなく、段階的に切り替えられる。単一ラベル名の解消にも推奨される[[1]](#ch28-ref-1) |
| 歴史的なドメイン名変更（Rendom） | 既存ドメインの DNS 名・NetBIOS 名・DN・親子階層（`crossRef`） | ドメインの GUID と SID は保たれるが、現行の Microsoft アプリケーションは非対応[[1]](#ch28-ref-1)[[2]](#ch28-ref-2) |

歴史的なドメイン名変更の機構は GUID と SID を保ったまま名前を書き換えますが、現行製品のサポートや外部設定・既発行証明書の自動修復までは保証しません[[1]](#ch28-ref-1)[[2]](#ch28-ref-2)[[10]](#ch28-ref-10)。

| 保証すること | 保証しないこと |
| --- | --- |
| ドメインの GUID と SID、および各主体の SID を維持したまま DNS 名・NetBIOS 名・DN を書き換えること | 現行の Microsoft アプリケーションや Windows Server 2025 での製品サポート |
| SID で設定された[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）のアクセス許可が名前変更後も機能すること | 外部アプリケーション・スクリプト・[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）内部設定・既発行証明書に文字列として残る旧名の自動修復 |
| 事前公開した新旧 DNS・SPN によって切り替え前後の DC 探索と複製認証をつなぐこと | 複数 DC を単一のトランザクションで一斉に確定させることや、失敗した1台だけのバックアップ復元による切り戻し |

ドメイン名変更の仕組みと適用限界は、次の作業で必要になります。

- 運用と設計：社名変更やブランド統合で「サインイン名を変えたい」と求められたときに、UPN サフィックス変更で済むかを切り分ける
- 移行と再編：単一ラベルの [AD ドメイン](../GLOSSARY.md#term-domain)解消や企業分割・統合で、ドメイン名変更ではなく新フォレストへの移行を計画する根拠を整理する
- セキュリティと監査：証明機関（[CA](../GLOSSARY.md#term-ca)）の URL を含む証明書や DFS 名前空間、GPO、外部製品に残るドメイン名依存を棚卸しする

<a id="ch28-overview-8155bd3" name="ch28-overview-8155bd3"></a>

### 1.2 多段階の個別更新の仕組みと適用限界

歴史的なドメイン名変更は、構成の凍結、新旧の DNS と SPN の事前公開、各 DC での個別更新と世代の分離、実行後の個別修復という多段階の手順で進みます。この手順は、分散ディレクトリ上で次の要件を満たします[[1]](#ch28-ref-1)[[2]](#ch28-ref-2)[[6]](#ch28-ref-6)[[8]](#ch28-ref-8)。

- 既存ドメインの GUID と SID を保ったまま、フォレスト内のドメイン名や階層構造を書き換えること
- 切り替えの途中でも DC 探索と複製認証を途切れさせないこと
- 更新済みの DC と未更新の DC が混在して、不整合な複製を起こさないこと

全 DC の名前空間を単一の分散トランザクションで一斉に書き換える方式は、疎結合のマルチマスター複製モデルと両立しません[[2]](#ch28-ref-2)。`rendom` は更新指示を全 DC へ複製したうえで各 DC が個別に切り替える二段階の手順をとります[[2]](#ch28-ref-2)[[6]](#ch28-ref-6)[[8]](#ch28-ref-8)。通常の [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）の ModifyDN だけで名前を書き換える方式では、構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）の `crossRef`、信頼、DNS、SPN、複製の整合を保てません[[8]](#ch28-ref-8)。さらに、外部アプリケーションの設定ファイルはディレクトリ側が所在と構造を把握できず、CA が署名した既発行証明書は改変できないため、名前変更ツールだけでこれらを自動で書き換えることもできません[[2]](#ch28-ref-2)[[10]](#ch28-ref-10)。

rendom による名前変更では、構成 NC の `Partitions` コンテナーへ更新指示（`msDS-UpdateScript`）と移行用別名（`msDS-DnsRootAlias`）を配布して構成を凍結し、新旧の DNS レコードと SPN を事前公開します。そのうえで、制御端末から各 DC へ `/prepare` と `/execute` を送り、各 DC が単一ユーザーモードのローカル処理で書き換えと非複製属性 `msDS-ReplicationEpoch` の加算を行います[[2]](#ch28-ref-2)[[6]](#ch28-ref-6)[[8]](#ch28-ref-8)。しかし、Microsoft サポート技術情報（KB300684）は、現行の Microsoft アプリケーションはドメイン名変更をサポートしていないと明示しています[[1]](#ch28-ref-1)。ディレクトリ外の構成情報や証明書などにドメイン名が文字列として広く保存される点も、移行の障壁になります。Windows Server 2025 の [AD DS](../GLOSSARY.md#term-ad-ds) 単体構成についても、公開資料からはサポート可否を判断できません[[2]](#ch28-ref-2)。

この構成と適用限界があるため、設計と検討では次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 目的に合う代替手段の選定 | サインイン名やサービス URL の変更にドメイン名変更を使わず、影響最小の手段を選ぶ | UPN サフィックス変更、サービス別名、新フォレスト移行の整理 |
| 現行サポート境界の見極め | 実行ファイルや旧手順書の存在を製品サポートと取り違えない | サポート境界の根拠と確認条件の整理 |
| 保たれる識別と変わる名前の分離 | SID・GUID が残る範囲と、旧名文字列が残る範囲・整形式制約を把握する | 変わる識別と変わらない識別、整形式フォレストと旧名再割当禁止 |
| 段階的な配信・凍結・各 DC での切り替え | 構成凍結、事前公開、各 DC の状態遷移と Replication Epoch による隔離を理解する | Rendom による段階制御、`Domainlist.xml`/`DClist.xml`、4状態の遷移 |
| ディレクトリ外に広がる名前依存の棚卸し | DNS・DFS・CA 証明書・GPO・外部製品に残る文字列依存を所有単位で洗い出す | 名前依存の6分類、データ持ち主ごとの完了確認 |
| 判断材料と回復要件の文書化 | 代替案・依存棚卸し・サポート条件・フォレスト回復前提を成果物として残す | 検討成果物の整理と未確認事項の記録 |

<a id="ch28-overview-b5928ff" name="ch28-overview-b5928ff"></a>

### 1.3 全体像

サインイン名だけを変える UPN サフィックスの変更と、ドメインそのものの名前を変える操作で影響範囲がどう分かれるかを、[図28-1](#figure-28-domain-rename-05)に示します。

<a id="figure-28-domain-rename-05" name="figure-28-domain-rename-05"></a>

![図28-1 UPN の変更とドメイン名の変更の違い](../images/28-domain-rename-05.png)

**図28-1**　UPN の変更とドメイン名の変更の違い

[図28-1](#figure-28-domain-rename-05)のとおり、UPN の変更で書き換わるのはユーザーの属性とサフィックス一覧だけで、ドメインの DNS 名・NetBIOS 名・SID・DN は変わらず、影響は UPN をキーにする連携先に限られます。一方、ドメイン名の変更では DNS 名・NetBIOS 名・`crossRef`・DN・SPN が書き換わるため、GUID と SID が保たれても、ドメイン名を文字列として保持する外部設定やアプリケーションに広く影響が及びます。

<a id="ch28-basics" name="ch28-basics"></a>

## 2. 基本：代替手段・サポート境界・名前依存を成り立たせる仕組み

<a id="ch28-rename-alternatives" name="ch28-rename-alternatives"></a>

### 2.1 名前変更の目的と代わりの手段

名前を変えたい目的を切り分けることで、ドメイン名自体を変えずに要件を満たせるか、新しいフォレストへの移行が必要かを判断できます。

<a id="ch28-rename-alternatives-6f626a3" name="ch28-rename-alternatives-6f626a3"></a>

#### 2.1.1 名前を変えたい理由の内訳

「ドメイン名を変えたい」という要望には、次の別々の目的が含まれます。

- 利用者のサインイン名を新ブランドへ合わせる
- 公開サービスの URL を変える
- 単一ラベル（`.com` のようなサフィックスを持たない、1語だけの DNS 名）の AD 名を解消する
- フォレスト内のドメイン階層を変える
- 別会社のフォレストへ統合する

<a id="ch28-rename-alternatives-e20cc84" name="ch28-rename-alternatives-e20cc84"></a>

#### 2.1.2 UPN サフィックスの変更とドメイン名の変更の違い

UPN サフィックス、メールドメイン、サービス DNS 別名を変えることと、AD ドメインの DNS 名・NetBIOS 名を変えることは異なります。UPN サフィックスは、フォレストが受け付けるサフィックスの一覧と、各ユーザーの属性に保存された値です。これに対して、ドメインの DNS 名・NetBIOS 名は、ドメインそのものの名前で、crossRef、DN、DNS、SPN などに埋め込まれています。crossRef は、構成 NC の Partitions コンテナーにあり、ドメインやパーティションの名前を記録するオブジェクトです（NC はディレクトリパーティションと同じ意味です。[第1章 2.2.3節](01-domains-forests.md#ch01-partitions-4852b85)、本章 [3.2.2節](#ch28-rename-instructions-794cfd4)）。SPN は、[Kerberos](../GLOSSARY.md#term-kerberos) でサービスを識別する名前です（[第20章 2.3節](20-service-publication-spn.md#ch20-spn-and-tickets)）。UPN サフィックスの変更とドメイン名の変更は別物なので、サインイン名を変えるのが目的なら、ドメインの名前まで変える必要がない場合があります。別フォレストへの統合は、ユーザーやコンピューターを新しいドメインのアカウントへ移すことになり、新しい SID になります（[2.1.4節](#ch28-rename-alternatives-73edda7)）。そのため、名前変更ではなく移行として扱います。

実機で確かめる：[4.2.1 UPN サフィックス追加とユーザー UPN 変更の前後の比較](#ch28-screen-verify-23-01-a-section)

<a id="ch28-rename-alternatives-c93e91d" name="ch28-rename-alternatives-c93e91d"></a>

#### 2.1.3 ドメインの名前が埋め込まれている場所

ドメイン名変更は文字列を1つ書き換える作業ではありません。ドメインの名前は、ディレクトリの DN だけでなく、DNS のレコード、Kerberos の SPN、[SYSVOL](../GLOSSARY.md#term-sysvol) のパス、メンバー端末の DNS サフィックスにも、文字列として埋め込まれています。そのため、名前変更の影響は、ドメインの DN、構成 NC の crossRef、[信頼関係](../GLOSSARY.md#term-ad-trust)、DC の探索情報、複製で使う DNS と SPN、SYSVOL/GPO、メンバー端末、サービスとアプリケーションの依存にまで及びます。rendom による名前変更はドメインのグローバル一意識別子（GUID）と SID を保つので、SID で付けたアクセス許可は名前変更の後も働きます。しかし、アプリケーションが名前を文字列として保存していれば、ディレクトリはその値を知らないので、自動的には修復されません[[2]](#ch28-ref-2)。

<a id="ch28-rename-alternatives-73edda7" name="ch28-rename-alternatives-73edda7"></a>

#### 2.1.4 新しいフォレストへの移行という選択肢

新しいフォレストへの移行は、新しいディレクトリ基盤へ主体・端末・サービス・アクセスを移す計画です。単一ラベルの AD 名を解消する選択肢としても、新しいフォレストへの移行が挙げられています[[1]](#ch28-ref-1)。移行では、新しい SID とアカウントの割り当て、新しいドメイン参加、ACL の対応、グループ、サービスアカウント、プロファイル、GPO、DNS、証明書、クラウド同期などを移します。名前変更の副作用がない代わりに、主体を移す複雑さがあります。

rendom による名前変更は既存ドメインの GUID と SID を維持するのに対し、新しいフォレストへの移行は、別の主体、NC、信頼、ポリシーを用意します。アカウントを同じ名前で作り直しても同じ SID にはならないので、ACL、プロファイル、サービス資格情報、外部 ID を移行する必要があります。

一方、新しいフォレストでは、目的の名前設計と現行のセキュリティ設定を、段階的に検証できます。並存期間の DNS・信頼・サービス・クラウド同期も設計するので、既存の名前を一度に全体変更する操作とは違い、利用者・端末・アプリケーションごとに切り替えられます。旧基盤の廃止は、その受け入れの結果を見て決めます。

どちらも「ツールを1つ実行する」だけでは完了しません。移行に使うツールも、対象の OS とすべての製品でサポートされているかを確かめてから選びます。新しいフォレストへ移したアカウントは新しい SID を持ちます。移行前の SID を引き継ぐ仕組みが [SID 履歴](../GLOSSARY.md#term-sid-history)です（[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)）。新しいフォレストへの移行と名前変更のどちらを選ぶかは、ツールが存在するかではなく、対象 OS・製品の現在のサポート、データと権限を維持できる条件、部分失敗からの復旧、停止時間で判断します。目的が利用者の名前なら UPN などの変更、サービスの URL なら DNS・TLS・SPN の変更、単一ラベル AD 基盤の解消なら新しいフォレストへの移行の評価、というように、目的から選択肢を絞ります。

名前を変えたい目的に応じて、ドメイン名自体を変更せずに済む方法から新しいフォレストへの移行まで選択肢が分かれます（[図28-2](#figure-28-domain-rename-06)）。

<a id="figure-28-domain-rename-06" name="figure-28-domain-rename-06"></a>

![図28-2 名前を変えたい目的と選べる手段](../images/28-domain-rename-06.png)

**図28-2**　名前を変えたい目的と選べる手段

[図28-2](#figure-28-domain-rename-06)のとおり、目的によって採るべき手段は大きく異なります。サインイン名を変えたいだけなら UPN サフィックスの追加と変更で足り、サービスの URL を変えたいなら DNS・TLS 証明書・SPN の切り替えで対応できるため、ドメイン名自体を変える必要はありません。どうしてもドメインやフォレストの名前そのものを刷新したい場合は、新しいフォレストへの移行が現実的な選択肢になります。旧来のドメイン名変更は現行の Microsoft アプリケーションが対応しておらず、実運用で選べる場面は限られます。

実機で確かめる：[4.2 UPN の変更前後で変わる属性を確認する](#ch28-observe-rename-alternatives)

さらに詳しく：[3.8 設定値・既定値・上限の一覧](#ch28-reference-values)、[第29章 2.1節](29-trusts.md#ch29-trust-purpose)

<a id="ch28-support-boundary" name="ch28-support-boundary"></a>

### 2.2 現行サポートの境界

ドメイン名変更は、現行の Microsoft アプリケーションではサポートされません[[1]](#ch28-ref-1)。

新しい AD ドメインには完全修飾ドメイン名（FQDN）を使います。単一ラベルのドメインから離れるには、新しいフォレストへの移行と名前変更という技術的な選択肢がありました。ただし、Microsoft Support は**現行の Microsoft アプリケーションがドメイン名変更をサポートしないため、単一ラベルを FQDN へ名前変更しないこと**を明記しています[[1]](#ch28-ref-1)。以前の構成でもアプリケーションによる制約があり、Exchange Server 2007・2010 を使用する環境では名前変更が非対応でした。NetBIOS 名の変更は、当時のどの Exchange のバージョンでもサポートされませんでした[[2]](#ch28-ref-2)。

Microsoft Support の記述[[1]](#ch28-ref-1)は、単一ラベルのドメインを使う構成と Microsoft アプリケーションの互換性を対象としています。`rendom.exe` は Windows Server 2025 の DC にも含まれており、Microsoft の削除・非推奨機能一覧には挙がっていませんが、ドメイン名変更を説明する Rendom の手順書[[2]](#ch28-ref-2)は Windows Server 2012 R2 までを対象としています。Windows Server 2025 の AD DS だけで構成する場合も、その手順書はサポートの根拠になりません。実施するなら、採用する OS と全依存製品を対象としたサポート条件を、前提として満たす必要があります。

Gpfixup の現行コマンド資料も存在し、名前変更の後に GPO と GPO リンクのドメイン名の依存を直すコマンドとして説明しています[[3]](#ch28-ref-3)。しかし、それは GPO についての説明であって、ほかの Microsoft アプリケーションが名前変更に対応することを示すものではありません。

現行製品のサポート制約と、個別の確認が必要な領域を[図28-3](#figure-28-domain-rename-07)に示します。

<a id="figure-28-domain-rename-07" name="figure-28-domain-rename-07"></a>

![図28-3 名前変更のサポートについて資料から言えること](../images/28-domain-rename-07.png)

**図28-3**　名前変更のサポートについて資料から言えること

[図28-3](#figure-28-domain-rename-07)のとおり、現行の Microsoft アプリケーションはドメイン名変更に対応していません[[1]](#ch28-ref-1)。一方、AD DS 単体や周辺製品を含む構成ではサポートの可否を一律に判断できないため、製品サポートへ個別に確認する必要があります。とくに Windows Server 2025 の AD DS 単体構成は、Windows Server 2012 R2 までを対象とする手順書の対象外にあたるため、サポート有無を事前に確認せずに前提にしないでください[[2]](#ch28-ref-2)。

したがって、[2.3節](#ch28-names-and-identities)〜[2.5節](#ch28-name-dependencies)および[3.1節](#ch28-rename-prerequisites)〜[3.7節](#ch28-partial-failure-recovery)で説明する名前変更の仕組みは、rendom による名前変更の技術解説です。名前変更はフォレストのすべての DC と、ドメインの名前を使うすべての製品に及びます。現行のアプリケーションが対応しない以上、現行の環境で実施を考えるなら、対象 OS のサポート、依存するすべての製品の明示的なサポート、失敗したときに戻す方法を、保守契約や製品の窓口で確かめる必要があります。全 DC に及ぶ変更なので、戻すにはフォレスト全体の回復が必要です（[第27章 2.7節](27-recovery-recycle-bin.md#ch27-forest-recovery)）。コマンドが動くことは、この確認の代わりになりません。

さらに詳しく：[3.6 MS-ADTS の NC Rename との対応](#ch28-nc-rename-specification)、[3.7 失敗したときの状態と回復](#ch28-partial-failure-recovery)

<a id="ch28-names-and-identities" name="ch28-names-and-identities"></a>

### 2.3 変わる識別と変わらない識別

旧来の名前変更の仕組みは、ドメインを作り直さずに DNS 名や NetBIOS 名だけを書き換える一方、ドメイン SID やオブジェクト GUID などの識別子はそのまま保ちます（手順で使う `rendom /upload` などのコマンドは[2.4節](#ch28-rendom-phases)を参照）。

<a id="ch28-names-and-identities-022316c" name="ch28-names-and-identities-022316c"></a>

#### 2.3.1 名前変更の前後で変わるものと残るもの

旧来の名前変更でどの識別子が新しい名前に変わり、どれが保たれるかと、ディレクトリの外への影響を次に整理します。

|情報|rendom による名前変更での扱い|外部依存への影響|
|---|---|---|
|ドメイン DNS 名|新名へ更新し、移行期間は別名を併用|LDAP URL、UPN、サービス設定、DNS|
|NetBIOS ドメイン名|必要に応じて変更|旧式の資格情報名、スクリプト、製品設定|
|ドメイン DN|名前空間構造に従って更新|DN を固定保存するアプリケーション|
|ドメイン SID とオブジェクト GUID|既存識別を保つことが設計の中心|SID で付けたアクセス許可は保たれる。名前で参照する設定は別に直す|
|DC の DNS ホスト名|名前変更では変わらない。合わせるなら完了後に DC の名前変更を別に行う|新しいドメイン名の [SRV レコード](../GLOSSARY.md#term-srv)が古いホスト名を指す期間がある|
|DC の複製用 DNS・SPN|新旧名に対応する値を事前公開|複製の探索と相互認証|
|メンバー端末の DNS 名|サフィックスなどの条件に依存|TLS 証明書、DNS 登録、監視、SPN|
|GPO・SYSVOL 参照|関連する名前依存の修復が必要|Gpfixup 対象外の設定が残り得る|

アクセス許可が名前変更の後も働くのは、ACL がアカウントを名前ではなく SID で指しているからです。一方、アプリケーションが DN、ドメイン名、UPN、URL、Universal Naming Convention（UNC）パスを文字列として保存している場合、アプリケーションはディレクトリの中の名前が変わったことを知らないので、古い名前のまま動こうとして失敗します。そのため、SID が同じことは、アプリケーションが動き続けることの根拠にならず、別の修正が必要になります。

変わるものと保たれるものの違いが、アクセス許可とアプリケーションの設定にどう表れるかを[図28-4](#figure-28-domain-rename-08)で比較します。

<a id="figure-28-domain-rename-08" name="figure-28-domain-rename-08"></a>

![図28-4 名前変更で変わるものと保たれるもの](../images/28-domain-rename-08.png)

**図28-4**　名前変更で変わるものと保たれるもの

[図28-4](#figure-28-domain-rename-08)が示すように、ドメイン名を変更してもドメインの GUID と SID はそのまま保たれる一方、DNS 名・NetBIOS 名・DN は新しい値へ切り替わります。この違いが参照元の挙動を分けます。ACL のようにアカウントを SID で指している仕組みではアクセス許可がそのまま維持されますが、アプリケーションの設定のようにドメイン名を文字列で保持している箇所は古い名前のまま取り残され、接続や検証に失敗します。

<a id="ch28-names-and-identities-7a536b8" name="ch28-names-and-identities-7a536b8"></a>

#### 2.3.2 整形式のフォレストと変えられる範囲

歴史的な名前変更機構は、既存ドメインの識別を保ちながら DNS 名・NetBIOS 名やフォレスト内の親子関係を変えるものでした。ドメインの識別はドメインの GUID です。`Domainlist.xml` の `<GUID>` は変更できません[[2]](#ch28-ref-2)。そのため、既存ドメインを分割してユーザーを別々の新ドメインに配る、ドメインを合併する、別フォレストへ移すといった操作は表せません。DC の仮想マシンやバックアップのコピーで別環境を作る場合は、本番とは別のネットワークに隔離して使います。同じネットワークで動かすと、検出されない [USN ロールバック](../GLOSSARY.md#term-usn-rollback)によってフォレストが分岐することがあるためです[[19]](#ch28-ref-19)。一方のドメイン名を書き換えて「1つのドメインを 2つの連携可能な別環境へ分割する」ような運用もできない設計です[[2]](#ch28-ref-2)。会社分割などでディレクトリを分ける場合は、新しいフォレストを別途構築して必要な主体を移行します。すべての既存ドメインが名前変更後のフォレストにも存在することが名前変更の条件であり、`rendom /upload`（[3.2.2節](#ch28-rename-instructions-794cfd4)）がこれを検証します[[2]](#ch28-ref-2)。

ドメイン名は一意である必要があり、親子関係は循環できません。整形式のフォレストとは、ドメインの DNS 名が1つ以上のツリーを作ること、フォレストルートドメインがそのいずれかのツリーのルートであること、アプリケーションパーティションの子にドメインパーティションを置かないことの3つを満たすフォレストです[[2]](#ch28-ref-2)。フォレストルートドメインは名前を変えられますが、別のドメインを新しいフォレストルートにするような位置の変更はできません[[2]](#ch28-ref-2)。ルートの役割はドメインの GUID に結び付いているので、名前を入れ替えてもルートは別のドメインに移りません。

rendom による名前変更はルートの役割と識別を保ったまま、表示と探索に使う名前を変えます。これは同一フォレスト内の名前変更・再配置であり、フォレストを合併する操作ではありません。

整形式のフォレストでは、ドメインの親子を DNS 名のサフィックスの関係で表します[[2]](#ch28-ref-2)。フォレストの構造は、AD の crossRef に記録されたドメイン名の集合で決まり、DNS のゾーンはそれとは別に管理されるので、ゾーンを動かしてもドメインの親子は変わりません。単にゾーンを移動してその構造が完成するわけではありません。

ドメイン GUID は固定された識別で、変えられません[[2]](#ch28-ref-2)。各 GUID に対応する DNS 名・NetBIOS 名を変えるため、「どのドメインをどの名前へ置くか」が目標定義の中心となります。既存ドメインを削除して同名で再作成する方法とは違います。主体の SID・GUID は保たれ、変わるのは名前空間の中の位置だけです。

<a id="ch28-names-and-identities-235d8bb" name="ch28-names-and-identities-235d8bb"></a>

#### 2.3.3 手放す名前を同じ操作で割り当て直せない理由

変更で手放す旧名を、同じ変更操作の中で別のドメインに割り当て直すことはできません。`rendom /upload` が、手放す名前を別のドメインに割り当てていないかを検証し、そうなっていれば失敗します[[2]](#ch28-ref-2)。古い名前は、実行の後も別名として後の段階（`/clean`）まで残り、新旧の名前を併存させて、移行の間の [DC Locator](../GLOSSARY.md#term-dc-locator) と SPN を利用可能にします[[2]](#ch28-ref-2)。旧名の寿命は、切り替えの瞬間では終わりません。その間に別のドメインが同じ名前を正式名として持つと、正式名と移行用の別名が衝突するからです。目標構造の検証は単なる文字列の重複チェックより広いです。`/upload` は、既存のドメインがすべて名前変更後のフォレストに残ること、整形式であること、手放す名前を別のドメインに割り当て直していないことの3つを確かめます[[2]](#ch28-ref-2)。

「2つのドメイン名を交換すれば組織図を整えられる」という要求は、この移行用の名前の意味と衝突します。そのため、2つのドメインの名前を入れ替えたいなら、1回の操作ではできません。目標定義の検証は、現在の名前と新しい名前が別々に一意であることに加えて、移行期間に両方の集合が同時に使われることも含みます。

<a id="ch28-names-and-identities-c890fd6" name="ch28-names-and-identities-c890fd6"></a>

#### 2.3.4 ドメインの名前と DC のホスト名の違い

歴史的なドメイン名変更では、ドメインの DNS 名を切り替えても DC の DNS ホスト名は自動では変わりません。新しいドメイン名の SRV レコードが古いホスト名を指す期間があります。ホスト名とドメイン名が一致しないこと自体はフォレストのサービスに影響せず、DC の名前を合わせる場合は、ドメイン名変更の完了後に別の手順で行う設計でした[[2]](#ch28-ref-2)。

この分離により、ドメインの名前を変えた直後も旧ホスト名で DC へ到達できる必要があります。旧ホスト A/AAAA を先に消したり、旧ゾーンを全削除したりすると、新しい SRV があっても対象へ到達できません。

さらに詳しく：[3.2 目標の記述と更新指示の配布](#ch28-rename-instructions)、[3.4 各 DC での準備確認と実行](#ch28-per-dc-cutover)

<a id="ch28-rendom-phases" name="ch28-rendom-phases"></a>

### 2.4 Rendom による名前変更の流れ

旧来のドメイン名変更は、制御端末上の `rendom.exe` と各 DC が受け取る更新指示を組み合わせて、段階ごとに状態を進めながらフォレスト全体の名前を切り替える機構でした。

<a id="ch28-rendom-phases-b43b987" name="ch28-rendom-phases-b43b987"></a>

#### 2.4.1 制御端末と Rendom のコマンド

歴史的な Rendom は、フォレストの現在構造を取得し、管理者が編集した目標構造から更新指示を生成し、各 DC の状態を追跡する制御ツールです。更新指示は Rendom が[ドメイン名前付けマスター](../GLOSSARY.md#term-domain-naming-master)に書き込み、構成 NC の通常の複製で全 DC へ届きます。Rendom が各 DC に直接求めるのは、準備の確認と実行です[[2]](#ch28-ref-2)。Rendom を動かす制御端末は、旧手順書では、DC ではないメンバーコンピューターで、各手順に Enterprise Admins の資格情報が必要とされました[[11]](#ch28-ref-11)。制御端末にフォレスト全 DC への到達性が要るのは、`/prepare` と `/execute` が各 DC に個別にリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）を送るからです[[2]](#ch28-ref-2)。制御端末は管理用の状態ファイルも維持します。

制御端末で動かす Rendom とフォレスト内の各 DC が、書き込み・RPC・複製という3つの経路で連携する様子を[図28-5](#figure-28-domain-rename-09)に示します。

<a id="figure-28-domain-rename-09" name="figure-28-domain-rename-09"></a>

![図28-5 制御端末と DC の間で流れる指示と要求](../images/28-domain-rename-09.png)

**図28-5**　制御端末と DC の間で流れる指示と要求

[図28-5](#figure-28-domain-rename-09)の構成では、まず Rendom がドメイン名前付けマスターへ更新指示を書き込むと、その更新指示とドメインの別名は、通常の構成 NC の複製を通じてフォレスト内の全 DC へ届きます。そのうえで、制御端末から `/prepare` と `/execute` の要求を RPC で各 DC へ直接送り、各 DC に検証と適用を行わせます。

Rendom のコマンドは、次の順に使います[[2]](#ch28-ref-2)[[11]](#ch28-ref-11)[[13]](#ch28-ref-13)。

|順|コマンド|動作|
|---|---|---|
|1|`rendom /list`|現在の構造を `Domainlist.xml` に出力します。管理者がこのファイルを編集します|
|2|`rendom /showforest`|編集後の構造を表示します。ディレクトリは変更しません|
|3|`rendom /upload`|更新指示を作って書き込みます|
|4|`rendom /prepare`|各 DC で検証します|
|5|`rendom /execute`|各 DC で実行します|
|6|`rendom /end`|Partitions コンテナーの `msDS-UpdateScript` を削除し、フォレスト構成の凍結を解きます|
|7|`rendom /clean`|`msDS-DnsRootAlias` など、名前変更に使った属性を AD から削除します|

以降の節では、これらのコマンドを `/upload` のように書きます。

<a id="ch28-rendom-phases-1fe10e0" name="ch28-rendom-phases-1fe10e0"></a>

#### 2.4.2 Domainlist.xml、DClist.xml、更新スクリプト

`Domainlist.xml` は、フォレストの記述を表すファイルで、管理者が編集する目標（入力）です。`DClist.xml` は、各 DC の進行状態と最後のエラーなどを記録するファイルで、Rendom が各 DC と通信した結果（出力）です[[2]](#ch28-ref-2)。そのため `DClist.xml` を書き換えても、DC のデータベースは何も変わりません。次の `/execute` は状態ファイルを見て処理を進めますが、各 DC は実行の前に Test をもう一度行うので、準備のできていない DC は結局失敗します（[3.4.1節](#ch28-per-dc-cutover-a649d2a)）。`Domainlist.xml` は、ドメインごとに GUID、DNS 名、NetBIOS 名、読み取り元の DC を持つ項目の並びです（[3.2.1節](#ch28-rename-instructions-c9270c8)）。

再試行は、rendom による名前変更では、必要な状態へ到達していない DC へ対象を絞るためにこの記録を利用しました[[2]](#ch28-ref-2)。Done の DC へ毎回無条件に同じ全更新を実行する単純ループではありません。`DClist.xml` の状態を Done に書き換えても DC は更新されないので、状態記録と実際の DC の状態がずれたときは、エラーの内容から原因を調べます。

生成される更新指示は、一般の管理者が自由に作る LDAP 変更スクリプトではなく、Test、Action、Signature の3つの要素を持つ実装固有の XML 形式です。Test は、その DC のディレクトリが操作に適した状態かを確かめる読み取りトランザクションです。Action は、DC のデータベースに対する更新トランザクションです。Signature は、スクリプトが Rendom によって作られたことを証明する暗号学的ハッシュで、DC は `/prepare` と `/execute` のたびにこれを検証します[[2]](#ch28-ref-2)。このため、手動で作成・改変したスクリプトは DC 側で拒否されます。Test を通す目的でスクリプトを書き換えても、DC の状態が前提を満たすことにはなりません。

Rendom が読み書きする2つの XML ファイルと、各 DC へ配られる更新スクリプトの関係を[図28-6](#figure-28-domain-rename-10)に示します。

<a id="figure-28-domain-rename-10" name="figure-28-domain-rename-10"></a>

![図28-6 Rendom が扱う2つのファイルと更新スクリプト](../images/28-domain-rename-10.png)

**図28-6**　Rendom が扱う2つのファイルと更新スクリプト

[図28-6](#figure-28-domain-rename-10)から分かるとおり、Rendom は管理者が編集した `Domainlist.xml` を入力として受け取り、更新スクリプトを生成すると同時に、各 DC の進行状態を記録する `DClist.xml` を出力します。更新スクリプトは Test、Action、Signature の3つから成り、各 DC はまず Signature を検証して改ざんがないことを確認したうえで、Test による前提チェックと Action による書き換えを実行します。

<a id="ch28-rendom-phases-4942f4f" name="ch28-rendom-phases-4942f4f"></a>

#### 2.4.3 各 DC の状態と手順の順序

名前変更の進行に合わせて各 DC の制御状態がどう遷移するかを[図28-7](#figure-28-domain-rename-01)に示します。

<a id="figure-28-domain-rename-01" name="figure-28-domain-rename-01"></a>

![図28-7 各 DC の状態と遷移](../images/28-domain-rename-01.png)

**図28-7**　各 DC の状態と遷移

[図28-7](#figure-28-domain-rename-01)は、旧手順で各 DC が `Initial`（初期状態）、`Prepared`（事前検査通過）、`Done`（ローカル更新と再起動が完了）、`Error`（`/execute` 中の回復不能な失敗）の4状態を取る様子を表しています。通信断や事前検査の失敗では `Error` に進まず元の状態にとどまるため原因解消後に再実行できますが、更新を終えた DC は複製の世代（`msDS-ReplicationEpoch`）が1 増えるため、失敗した1台だけを古いバックアップへ戻しても更新済み DC とは複製できず、切り戻す場合はフォレスト全体の回復になります（詳細は[3.4.7節](#ch28-per-dc-cutover-fdd6ea3)）。Done の後には、凍結解除、GPO の修復、旧名の削除という後処理が続きます。

旧手順書での順序は次のとおりです[[2]](#ch28-ref-2)[[11]](#ch28-ref-11)[[13]](#ch28-ref-13)。実行に先立って全 DC をバックアップし、構成の変更を止めたうえで（[3.2.5節](#ch28-rename-instructions-8408ccb)）、現在の構造を取得して目標を記述し、`/upload` で目標を検証して更新指示を書き込みます（この時点から `msDS-UpdateScript` による構成の凍結が始まります）。DNS と SPN の事前公開と複製の収束を確かめたら、`/prepare` で各 DC の準備を検証し、`/execute` を送ると各 DC がデータベースを更新して再起動します。完了後は `/end` で凍結を解除し、外部信頼の作り直し、GPO とリンクの修復、メンバーコンピューターの再起動を経て、`/clean` で古い名前を整理し、必要なら最後に DC のホスト名を変更します。

準備から構成の凍結、後処理に至る旧手順の全体像を12 の段階に分けて[図28-8](#figure-28-domain-rename-11)に示します。

<a id="figure-28-domain-rename-11" name="figure-28-domain-rename-11"></a>

![図28-8 旧手順の全体像](../images/28-domain-rename-11.png)

**図28-8**　旧手順の全体像

[図28-8](#figure-28-domain-rename-11)のように、旧手順は大きく準備・構成の凍結・後処理の3つの区切りで1 から12 の順に実行されます。1 から4 は事前準備の段階であり、この間はディレクトリ本体をまだ変更しません。5 の `/upload` から8 の `/execute` までの間はフォレストの構成が凍結され、全 DC への配信、事前検証、各 DC での適用が行われます。9 から12 は後処理であり、`/end` で凍結を解除してから外部信頼・GPO・メンバー端末の参照を修復し、`/clean` で古い名前を後始末したうえで、必要なら DC 自身の名前変更を別途実施します。

歴史的な手順では、各段階がフォレスト内の対象 DC で終わってから次の段階へ移ります[[2]](#ch28-ref-2)。一部の DC を更新できなくても名前変更自体は有効になりますが、未更新の DC には古い名前と古い Replication Epoch（名前変更の世代を表す値。[3.4.5節](#ch28-per-dc-cutover-909ee6f)）が残り、更新済みの DC とは複製できません（未更新 DC の扱いは3.4.7節）。

実機で確かめる：[4.3 rendom /list と rendom /showforest でフォレスト構造を表示する](#ch28-observe-rendom-list-showforest)

さらに詳しく：[3.2 目標の記述と更新指示の配布](#ch28-rename-instructions)、[3.4 各 DC での準備確認と実行](#ch28-per-dc-cutover)

<a id="ch28-name-dependencies" name="ch28-name-dependencies"></a>

### 2.5 名前に依存する周辺の構成

ここまでの手順が書き換えるのは、ドメインの名前そのものと、それに結び付いたディレクトリの中の一部の値、GPO の一部の参照だけです。ユーザーの属性、ファイルのパス、CA の URL、アプリケーションが保存した名前は、別に直さなければ古いまま残ります。

<a id="ch28-name-dependencies-73ead93" name="ch28-name-dependencies-73ead93"></a>

#### 2.5.1 名前依存の6つの種類

名前依存は、認証名、所在名、ディレクトリ位置、ファイルパス、証明書に署名された名前、外部製品が保存した識別の6つに大別できます。同じ旧ドメイン名が含まれていても、保存される場所、直す担当、直したことの確かめ方が種類ごとに違います。

旧ドメイン名が文字列として埋め込まれやすい箇所を6つの種類に分けて[図28-9](#figure-28-domain-rename-22)に示します。

<a id="figure-28-domain-rename-22" name="figure-28-domain-rename-22"></a>

![図28-9 名前依存の6つの種類](../images/28-domain-rename-22.png)

**図28-9**　名前依存の6つの種類

[図28-9](#figure-28-domain-rename-22)のとおり、旧ドメイン名に依存する設定は6つの種類に大別できます。同じ旧名を参照していても、保存されている場所、修正を担当する範囲、正しく直せたことを確かめる方法は種類ごとに異なります。このうち認証名（SPN・UPN）、所在名（`dNSHostName`）、ファイルパス（`gPCFileSysPath` など）の例は、属性ごとの件数として確かめられます（[4.4.1節](#ch28-screen-verify-23-03-section)）。

所在名には DNS の SRV、A/AAAA、GUID CNAME、アプリが固定する LDAP ホストがあります。SRV の所有者名、指す先のホスト名、そのアドレスは別のレコードなので、どれか1つが新しくても、ほかが古ければ届きません。LDAP URL はホスト名だけでなくベース DN とポートを含む場合があり、DNS だけ新しい名前を用意しても、検索先の DN が旧構造を指すことがあります。

ディレクトリ位置には保存済み DN があります。アプリが GUID をキーに使っていても、起点コンテナーや検索のベース DN を文字列で保存している場合は別の修正が必要となります。[LDAP リフェラル](../GLOSSARY.md#term-ldap-referral)は crossRef の情報から作られ、アプリが自動追跡する設定なら、リフェラルが指すサーバーへ自動で接続します[[21]](#ch28-ref-21)。名前変更の前後で crossRef の DNS 名と DN が変わるため、リフェラルを自動追跡するアプリの接続先も変わります。[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）を使っていても、GC が返す DN も名前変更後の DN に変わるので、名前変更の影響を受けないとは限りません。

ファイルパスには SYSVOL、ホームディレクトリ、プロファイル、配布共有、バックアップ先、ログオンスクリプトがあります。アクセス許可の SID が維持されても、UNC のホスト名や共有参照が解決できなければ到達しません。そのため、権限の維持とパスへの到達は別に確認します。

証明書には主体名やサブジェクト代替名（SAN）だけでなく、発行元 CA 証明書の取得先を示す機関情報アクセス（AIA）や[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）の配布ポイント（[CDP](../GLOSSARY.md#term-cdp)）などの署名済み拡張があります。長期証明書の失効確認に旧名が使われる場合、新しい名前へ単純に置換するだけでは過去の証明書を修正できません。公開エンドポイントの維持、証明書の再発行、CRL の有効期間、利用クライアントでの検証を設計してください。

外部製品には監視、バックアップ、資産管理、ID 同期、メール、データベース、アプリ内ユーザー表などがあります。これらは AD DS の内部更新の対象ではないので、SID が同じであることは、データが整合している根拠になりません。

実機で確かめる：[4.4.1 ドメインの DNS 名を含む値を持つオブジェクトの数（属性ごと）](#ch28-screen-verify-23-03-section)

<a id="ch28-name-dependencies-025dc62" name="ch28-name-dependencies-025dc62"></a>

#### 2.5.2 フォルダーリダイレクト、プロファイル、DFS のパス

[フォルダーリダイレクト](../GLOSSARY.md#term-folder-redirection)、移動ユーザープロファイル、ソフトウェア配布、ログオンスクリプト、UNC、ホームディレクトリなどに旧名が入っていると、SID が維持されても名前解決とパス参照が失敗します。具体的には、ドメインベースの DFS 名前空間のパスにフォルダーリダイレクトや移動ユーザープロファイルを置いていると、名前変更でそのパスが無効になり、移動ユーザープロファイルではパスを直すまでユーザーがログオンできません。旧手順は、事前にサーバーベースのパス（プロファイルはスタンドアロン DFS も可）へ移すことを前提条件にしていました。NetBIOS 名で接続していて NetBIOS 名を変えないなら、パスは有効なままです[[2]](#ch28-ref-2)。アプリケーションデータの中に埋め込まれた旧 DN・URL は、ドメイン内部の更新指示の対象外である場合があります。[画面28-14b](#ch28-screen-verify-23-04-b)の例では、ドメインの DNS 名でも NetBIOS 名でも同じ名前空間に到達できます（名前空間の種類と状態は[画面28-14a](#ch28-screen-verify-23-04-a)）。

<a id="ch28-name-dependencies-0f548d0" name="ch28-name-dependencies-0f548d0"></a>

#### 2.5.3 ドメインベースのパスとサーバーベースのパス

`\\<domain>\namespace\...` のドメインベースの DFS 参照は、そのドメイン文字列と認証・名前解決に依存します。ドメインベースの名前空間には `\\NetBIOSドメイン名\ルート名` と `\\DNSドメイン名\ルート名` の2とおりのパスがあり、名前空間の情報は AD DS に保存されます[[9]](#ch28-ref-9)。名前変更で変える名前を使ったパスは無効になり、変えない名前を使ったパスは有効なままです[[2]](#ch28-ref-2)。変えない名前のパスが有効なままなのは旧手順書の条件であり、現在の製品でも同じかどうかは、製品のサポート情報で別に確かめます。

`\\<server>\share\...` のサーバーベース参照はドメイン名そのものを含まない場合がありますが、サーバーが FQDN で旧ドメインサフィックスを持つなら別の名前依存があります。サーバーベースへ変えれば DNS・SPN・証明書・ACL のすべての依存が消えるわけではありません。DFS を使わず、サーバー名を FQDN で書いていないパスは、名前変更の後も有効なままです[[2]](#ch28-ref-2)。

実機で確かめる：[4.4.2 ドメインベースの DFS 名前空間の種類と状態](#ch28-screen-verify-23-04-a-section)

<a id="ch28-name-dependencies-336b337" name="ch28-name-dependencies-336b337"></a>

#### 2.5.4 プロファイルとログオン

移動ユーザープロファイル、ホームディレクトリ、リダイレクトされたフォルダーのパスが無効になると、ユーザーログオンやデータアクセスが影響を受けます。移動ユーザープロファイルでは、パスを直すまでユーザーがログオンできません[[2]](#ch28-ref-2)。SID が維持されればファイル権限を保持できる場合でも、パスへ到達できない問題は残ります。

パス移設の前後ではデータの所在、オフライン同期、クライアントキャッシュ、アクセス許可、ネットワーク上の名前を確認します。GPO のリンクを直しても、ファイルそのものが新しいパスへ移ったわけではありません。

<a id="ch28-name-dependencies-42c5a42" name="ch28-name-dependencies-42c5a42"></a>

#### 2.5.5 スクリプトと配布

ログオン・スタートアップスクリプト、ソフトウェア配布元、ショートカット、アプリ内 UNC に旧名がある場合、Gpfixup の既定の対象（リンク、SYSVOL パス、ソフトウェアのインストールの情報）に入るか、独自の更新が必要かを確認します[[3]](#ch28-ref-3)。文字列検索で見つかったすべての旧名を機械的に置換すると、証明書やログ、歴史的記録まで破壊し得ます。

旧名が出てくる値は、DN として保存された参照か、ただの文字列か、またポリシー定義か実データかによって、直す方法と直す担当が変わります。DN は AD の中にあり、文字列はそのアプリケーションが持つからです。参照する値の種類と所有アプリを特定してから、直し方を決めます。Rendom が更新するのはディレクトリの NC の中だけで、外部設定はその対象ではありません。

<a id="ch28-name-dependencies-1a51c63" name="ch28-name-dependencies-1a51c63"></a>

#### 2.5.6 CA と発行済み証明書・失効確認への影響

AD ドメイン名を変更しても、すでに発行された X.509 証明書の署名済み内容（Subject・SAN、AIA／CDP の取得先 URL、RFC 822 電子メール名、名前制約など）は書き換えられません[[10]](#ch28-ref-10)。DNS に別名を用意しただけでは、証明書が埋め込んでいるホスト名や旧フォレスト DN を含む `ldap:///` URL の整合は自動的に保たれません。

<a id="ch28-name-dependencies-0901a47" name="ch28-name-dependencies-0901a47"></a>
<a id="ch28-name-dependencies-d8cc4a0" name="ch28-name-dependencies-d8cc4a0"></a>
<a id="ch28-name-dependencies-0691f6c" name="ch28-name-dependencies-0691f6c"></a>

歴史的な手順書においても、CA が DC とは別のホストに置かれていること、および AIA と CRL 配布ポイントに LDAP と HTTP の両方の URL が構成されていることが前提とされていました[[2]](#ch28-ref-2)。AIA・CDP が旧 LDAP DN の URL しか持たない場合は、CRL の取得と発行元証明書の取得（チェーン構築）に旧 DN の URL しか使えず、その CA が発行した証明書がすべて無効になるため、CA 階層の再構成や証明書の再発行が必要になりました[[2]](#ch28-ref-2)。名前制約（Name Constraints）付きの相互証明書や RFC 822 メール名を含む証明書も、名前空間の変更で不整合を生じました[[2]](#ch28-ref-2)。現行の [Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）環境でこれらがサポートされる保証はなく、旧名の公開期間も DNS の TTL ではなく発行済み証明書と CRL の有効期間に縛られるため、公開鍵基盤（PKI）は独立した設計・移行対象として棚卸しします。

<a id="ch28-observe-ca-aia-cdp" name="ch28-observe-ca-aia-cdp"></a>

#### 2.5.7 エンタープライズ CA の AIA・CDP 設定と発行済み証明書拡張の表示

エンタープライズ CA 上の AIA・CDP 構成（`ldap:///...<ConfigurationContainer>` など）と、その CA が発行した DC 証明書の CDP・AIA・SAN 拡張は、それぞれのサーバーで次のように表示できます。

```powershell
# エンタープライズ CA サーバー（ca01）上で AIA・CDP の公開 URI を表示する
Get-CAAuthorityInformationAccess | Format-Table Uri, AddToCertificateAia, AddToCertificateOcsp -AutoSize
Get-CACrlDistributionPoint | Format-Table Uri, AddToCertificateCdp, PublishToServer -AutoSize
```

```powershell
# ドメイン コントローラー（dc01）上で発行済み証明書の拡張に埋め込まれたフォレスト DN とドメイン DNS 名を表示する
$c = Get-ChildItem Cert:\LocalMachine\My | Where-Object { $_.Issuer -like '*CA*' } | Select-Object -First 1
$c | Format-List Subject, Issuer, NotAfter
$c.Extensions | Where-Object { $_.Oid.Value -in '2.5.29.17', '2.5.29.31', '1.3.6.1.5.5.7.1.1' } |
    ForEach-Object { "--- $($_.Oid.FriendlyName) ---"; $_.Format($true) }
```

<a id="ch28-screen-verify-23-09-a" name="ch28-screen-verify-23-09-a"></a>

![画面28-1a エンタープライズ CA の AIA・CDP URI 設定](../images/captures/VERIFY-28-09-a.png)

**画面28-1a**　エンタープライズ CA の AIA・CDP URI 設定

<a id="ch28-screen-verify-23-09-b" name="ch28-screen-verify-23-09-b"></a>

![画面28-1b 発行済み DC 証明書の CDP・AIA・SAN に署名されたフォレスト DN と DNS 名](../images/captures/VERIFY-28-09-b.png)

**画面28-1b**　発行済み DC 証明書の CDP・AIA・SAN に署名されたフォレスト DN と DNS 名

[画面28-1b](#ch28-screen-verify-23-09-b)の発行済み証明書では、`Issuer`・CDP・AIA の LDAP URL にフォレストの構成 NC DN が、`Subject` と SAN の DNS Name にドメイン FQDN が CA の署名付きで埋め込まれています。[画面28-1a](#ch28-screen-verify-23-09-a)の CA 設定の URL は `<ConfigurationContainer>` などのプレースホルダーで、証明書の発行時に DN へ置き換わります。[画面28-1b](#ch28-screen-verify-23-09-b)の証明書は、CDP と AIA の拡張がそれぞれ `ldap:///` の URL を 1 件だけ持ちます。[画面28-1a](#ch28-screen-verify-23-09-a)の CA 設定では、AIA の一覧で `AddToCertificateAia` が `True` の行は `ldap:///` の行だけです。CDP の一覧には `ldap:///` の行と `http://` の行があります。証明書に入る CDP は、[画面28-1b](#ch28-screen-verify-23-09-b)の証明書の拡張で確かめます。証明書の URL が `ldap:///` だけの場合は、フォレスト DN が変わると、既発行証明書の失効確認の経路がそのままでは成立しなくなります。

| AIA / CDP への HTTP URL 併用 | 発行済み証明書に含まれる取得先 | 構成 NC の DN が変わった場合の影響 |
| --- | --- | --- |
| なし（`ldap:///` のみ。画面28-1b の証明書） | 旧フォレスト DN を含む `ldap:///` URI のみ | 失効確認（CRL 取得）とチェーン構築が失敗しやすい |
| あり（`http://` を事前に公開・併用） | `http://` と `ldap:///` の両方 | 既発行証明書の有効期間が終わるまで `http://` 側で失効確認を維持できる |

<a id="ch28-name-dependencies-d2baec3" name="ch28-name-dependencies-d2baec3"></a>

#### 2.5.8 データの持ち主ごとの完了の確認

名前変更の完了を確かめる対象を、データを持つ仕組みごとに次に整理します。ある仕組みの確認で問題がなくても、別の仕組みの整合までは確かめられません。

|所有者・機構|確認するデータ|同じ成功で代替できない項目|
|---|---|---|
|Rendom/各 DC|指示、状態、ローカル更新、Replication Epoch|端末やアプリの更新|
|AD 構成|crossRef、NC 名、信頼の関係|DNS 権威応答とキャッシュ|
|DNS|SRV・GUID CNAME・対象アドレス|SPN 所有者と鍵|
|[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）/サービス|新旧 SPN、チケット、鍵対応|業務アクセス許可|
|GPO/SYSVOL|gpLink、ファイルパス、適用|独自スクリプト・製品設定|
|メンバー端末|ドメイン情報、サフィックス、アカウント属性|長期切断端末・復旧イメージ|
|PKI|証明書、チェーン、失効公開|DNS TTL 経過のみ|
|業務アプリ|現在対応、保存名、認証・認可|AD DS 基盤だけの成功|

rendom による名前変更は、`/end` で凍結を解く前に、稼働中のすべての DC が `/execute` を終えて `Done` になっていることを必要としました[[2]](#ch28-ref-2)[[13]](#ch28-ref-13)。`DClist.xml` 上で DC が `Done` になったことが示すのは、その DC のローカル更新が終わったことだけです。周辺の DNS・PKI・メンバー端末・業務アプリの整合や製品サポートは `Done` からは分からず、現行の Microsoft アプリケーションは名前変更に対応していません。

実機で確かめる：[4.4 DNS 名に依存する属性と DFS 名前空間を確認する](#ch28-observe-name-dependencies)

さらに詳しく：[3.5 実行後の後処理](#ch28-post-rename-fixup)、[3.8 設定値・既定値・上限の一覧](#ch28-reference-values)

<a id="ch28-assessment-records" name="ch28-assessment-records"></a>

### 2.6 検討の成果物と未確認事項の記録

ドメイン名変更の検討では、実行を判断する前に、現行の名前空間・代替案・製品サポートの制約・回復要件を成果物として明文化します。

<a id="ch28-assessment-records-9840027" name="ch28-assessment-records-9840027"></a>

#### 2.6.1 比較検討と棚卸しでまとめる成果物

実行の可否を決める前段階でも、判断材料と現状の棚卸しを次の表の項目で文書化します。棚卸しの報告書は関係者に配られやすいため、資格情報や秘密を平文で書き込まないでください。

| 区分 | 記録する項目 | 確認する内容と関連節 |
| --- | --- | --- |
| 目的と代替案 | 現行の名前空間、変更したい目的、代替案（UPN 変更・サービス別名・新フォレスト移行）、切り替え単位と許容停止時間 | 基盤の名前を変えずに済むか、新 SID への移行を伴うかを比較する（[2.1節](#ch28-rename-alternatives)、[4.2節](#ch28-observe-rename-alternatives)） |
| ディレクトリと信頼 | ドメイン一覧、SID・GUID、DN、サイトと DC、信頼先、クラウド連携（[`sourceAnchor`](../GLOSSARY.md#term-source-anchor) など） | 何が維持され、どこで再作成や同期確認が要るかを特定する（[2.3節](#ch28-names-and-identities)、[3.1.6節](#ch28-observe-tdo-trust-acct)） |
| 名前依存の構成 | DNS ゾーン、SPN 所有先、GPO、CA と証明書の AIA／CDP URL、サービスアカウント、固定 LDAP URL・UNC | 自動更新されない文字列依存と担当範囲を洗い出す（[2.5節](#ch28-name-dependencies)、[2.5.7節](#ch28-observe-ca-aia-cdp)、[4.4節](#ch28-observe-name-dependencies)） |
| サポートと回復要件 | 対象 OS、依存製品の明示的サポート有無、未確認事項、フォレスト全体の回復手順 | 旧手順書の存在ではなく現行構成でのサポート条件と切り戻し手段を確認する（[2.2節](#ch28-support-boundary)、[3.7.3節](#ch28-partial-failure-recovery-fd5e143)） |

<a id="ch28-assessment-records-3c9d45b" name="ch28-assessment-records-3c9d45b"></a>

#### 2.6.2 仕組みの説明とサポートの判断の区別

新旧 DNS・SPN の事前公開、構成凍結、各 DC での Test と Action、状態追跡、`gpfixup` による GPO 参照の修復は、ディレクトリの識別を保ったまま到達名を変えるために必要な技術要素です。ただし、実行ファイルが残っていることや検証環境で動作したこと、停止時間を業務上許容できることは、製品サポートの根拠にはなりません（[2.2節](#ch28-support-boundary)）。また、現在の OS・製品でサポートが確認できない旧移行ツールは標準手順に含められません。

<a id="ch28-assessment-records-22fc39f" name="ch28-assessment-records-22fc39f"></a>

#### 2.6.3 配備と回復で確認するサポート条件

採用の可否は、対象 OS、依存アプリケーション、バックアップ製品の復元要件のそれぞれについて最新のサポート情報と窓口で確かめます。現行アプリケーションが名前変更に非対応である場合は、旧手順の自動化ではなく、UPN の変更やサービス別名、新しいフォレストへの移行、または現行名を維持して名前変更を実施しない判断のいずれかを選び、結論を記録してください。

さらに詳しく：[3.7 失敗したときの状態と回復](#ch28-partial-failure-recovery)、[3.8 設定値・既定値・上限の一覧](#ch28-reference-values)

<a id="ch28-observations" name="ch28-observations"></a>

### 2.7 状態の確認に使う値とコマンド

代替手段の検討や名前依存の棚卸しでは、サインイン名とドメイン名の違い、ディレクトリ属性に含まれる旧名の件数、DFS 名前空間、CA 証明書、Partitions・crossRef・Replication Epoch をそれぞれ別の値で確認します。主な確認項目とコマンドは次のとおりです。

| 値・状態 | 何を示すか | 確認に使うコマンド | 説明と実例の節 |
| --- | --- | --- | --- |
| `UserPrincipalName` と `UPNSuffixes`・`DNSRoot` | サインイン名とドメインの DNS 名が別に管理されること | `Get-ADForest`、`Get-ADDomain`、`Get-ADUser -Properties UserPrincipalName` | [2.1.2節](#ch28-rename-alternatives-e20cc84)、[4.2節](#ch28-observe-rename-alternatives) |
| フォレストのパーティション一覧 | ドメイン NC と DNS アプリケーション NC の構造（ディレクトリ未変更） | `rendom /list`、`rendom /showforest` | [2.4.1節](#ch28-rendom-phases-b43b987)、[4.3節](#ch28-observe-rendom-list-showforest) |
| ドメインの DNS 名を含む属性値の件数 | SPN・UPN・`dNSHostName`・`gPCFileSysPath` などに残る名前依存の候補 | `Get-ADObject -LDAPFilter`（属性ごとの集計） | [2.5.1節](#ch28-name-dependencies-73ead93)、[4.4.1節](#ch28-screen-verify-23-03-section) |
| ドメインベース DFS 名前空間の種類と到達性 | 共有パスが DNS 名・NetBIOS 名に依存しているか | `Get-DfsnRoot`、`Test-Path` | [2.5.3節](#ch28-name-dependencies-0f548d0)、[4.4.2節](#ch28-screen-verify-23-04-a-section) |
| CA の AIA・CDP 設定と発行済み証明書拡張 | 署名済み証明書に含まれる旧フォレスト DN や DNS 名 | `Get-CAAuthorityInformationAccess`、`Get-CACrlDistributionPoint` | [2.5.6節](#ch28-name-dependencies-1a51c63)、[2.5.7節](#ch28-observe-ca-aia-cdp) |
| `msDS-UpdateScript`・`msDS-DnsRootAlias`・`crossRef` | 構成凍結の有無と移行用別名、ドメイン階層（`trustParent`/`rootTrust`） | `Get-ADObject -Identity 'CN=Partitions,...'` | [3.2.2節](#ch28-rename-instructions-794cfd4)、[3.2.3節](#ch28-observe-rename-instructions) |
| `msDS-ReplicationEpoch` と複製用 CNAME・SPN | DC ごとの名前変更世代と、事前公開の対象となる CNAME・SPN | `Get-ADObject (Get-ADRootDSE).dsServiceName`、`Resolve-DnsName` | [3.3.6節](#ch28-observe-cname-spn-ncs)、[3.4.6節](#ch28-observe-ntdsdsa-repl-epoch-ids) |
| `gPLink` と `gPCFileSysPath` | GPO リンク（DN 形式）と SYSVOL パス（UNC 形式）、`gpfixup` の修復対象 | `Get-ADObject -Properties gPLink,gPCFileSysPath`、`gpfixup /?` | [3.5.2節](#ch28-post-rename-fixup-a257538)、[3.5.3節](#ch28-observe-gplink-gpfixup) |

<a id="ch28-details" name="ch28-details"></a>

## 3. 詳細：rendom による名前変更の前提・手順・MS-ADTS 仕様

<a id="ch28-rename-prerequisites" name="ch28-rename-prerequisites"></a>

### 3.1 名前変更の前に整える条件

前提：[2.3 変わる識別と変わらない識別](#ch28-names-and-identities)、[2.4 Rendom による名前変更の流れ](#ch28-rendom-phases)

旧手順は、`/upload` を実行する前に、フォレストの機能レベル、信頼、DNS、メンバーコンピューターの名前の扱いを整えることを求めました。信頼と DNS の条件は、切り替えの途中で認証と名前解決の経路を失わないためのものです（フォルダーリダイレクトなどのパスと CA の前提条件は[2.5節](#ch28-name-dependencies)）。

<a id="ch28-rename-prerequisites-ee0b6da" name="ch28-rename-prerequisites-ee0b6da"></a>

#### 3.1.1 機能レベル

Windows Server 2003 から Windows Server 2012 R2 までを対象とする名前変更の条件は、フォレストに Windows 2000 Server の DC が存在せず、[フォレスト機能レベル](../GLOSSARY.md#term-ffl)が Windows Server 2003 以上であることでした。フォレスト機能レベルを Windows Server 2003 へ引き上げるには、全ドメインの[ドメイン機能レベル](../GLOSSARY.md#term-dfl)が Windows 2000 ネイティブ以上である必要がありました[[2]](#ch28-ref-2)。これは対象バージョンでの最低条件であり、Windows Server 2025 のサポートを示す条件ではありません。

<a id="ch28-rename-prerequisites-1b4514e" name="ch28-rename-prerequisites-1b4514e"></a>

#### 3.1.2 信頼関係

親子信頼は既存のツリーに新しいドメインを作るときに、ツリールート信頼は新しいツリーを加えるときに、AD のインストールで自動的に作られる2方向の推移的な信頼です。ショートカット信頼は、信頼の経路を短くするために手動で作る一方向または二方向の推移的な信頼で、既存フォレスト内のドメイン間に別の経路を作ります[[2]](#ch28-ref-2)。

フォレストの親子・ツリールート関係を変える場合、ドメインの位置を変えても、新しい構造に必要な親子信頼やツリールート信頼は自動では作られません[[2]](#ch28-ref-2)。そのため、移すドメインと新しい親（新しいツリールートにするならフォレストルート）の間に、2方向で推移的なショートカット信頼を先に作ります。このショートカット信頼が、名前変更の後に親子信頼やツリールート信頼として機能します。

事前構成が必要なのは、更新途中に認証の経路を失うと、変更を継続する管理操作や複製の相互認証ができなくなるためです。フォレストの中のショートカット信頼は名前変更の中で自動的に調整されますが、ほかのフォレストとの外部信頼とフォレスト間の信頼は無効になります[[12]](#ch28-ref-12)。旧手順書では、これらを `/end` の後に削除して作り直します[[11]](#ch28-ref-11)[[12]](#ch28-ref-12)。

<a id="ch28-rename-prerequisites-680430f" name="ch28-rename-prerequisites-680430f"></a>

#### 3.1.3 子ドメインを別の親へ移す例

架空のフォレスト `ad.example.com` に `east.ad.example.com` と `unit.east.ad.example.com` があるとします。unit のドメイン GUID を保持して `unit.ad.example.com` へ再配置する歴史的な目標なら、`unit.east.ad.example.com` と `ad.example.com` の間に、2方向で推移的なショートカット信頼を先に作ります。名前変更の後は、それが `unit.ad.example.com` と `ad.example.com` の親子信頼の役を果たします[[2]](#ch28-ref-2)。

子ドメインを別の親ドメインの下へ移す前後で信頼関係がどう切り替わるかを[図28-10](#figure-28-domain-rename-03)に示します。

<a id="figure-28-domain-rename-03" name="figure-28-domain-rename-03"></a>

![図28-10 子ドメインを別の親へ移す前後の信頼](../images/28-domain-rename-03.png)

**図28-10**　子ドメインを別の親へ移す前後の信頼

[図28-10](#figure-28-domain-rename-03)では、変更前の unit が east の子ドメインなので、新しい親となる ad.example.com との間に、あらかじめショートカット信頼を作成しておきます。名前変更を実行すると、そのショートカット信頼がそのまま unit.ad.example.com と ad.example.com を結ぶ親子信頼の役目を果たします。ドメイン名の文字列を書き換えるだけでは新しい親との信頼関係は自動で作られないため、変更前後の階層を照合し、必要な信頼を事前に用意しておく必要があります。

この例で変えるのは既存 unit ドメインの名前と親の関係であり、unit の全ユーザーを新しい別ドメインへ移す操作ではありません。名前変更ではドメインの GUID と主体の SID が保たれるので、unit のユーザーはそのまま同じアカウントで残ります。別のフォレストへの移行では新しい SID のアカウントになるので、アクセス許可を付け直す必要があります。

<a id="ch28-rename-prerequisites-8c70ed3" name="ch28-rename-prerequisites-8c70ed3"></a>

#### 3.1.4 中間のドメインとその子を別々に移す例

中間ドメインを移し、さらにその子を旧上位に直接付け替える場合、新しい親子関係は複数になります。たとえば、hr.sales を eu の子にし、その子 payroll.hr.sales を sales の直接の子にする構成では、ショートカット信頼は eu と hr.sales の間、sales と payroll.hr.sales の間の2か所に必要でした[[2]](#ch28-ref-2)。一方だけでは、変更後のフォレストで必要な認証経路がそろいません。

目標の親子関係を、ドメインの GUID の組として一覧にし、旧信頼、残す信頼、事前に必要な信頼を比較します。GUID で列挙するのは、名前変更の前後で同じドメインを指すのは GUID だけで、DNS 名は変わるからです。名前の文字列で比べると、親の名前が変わっただけなのか、親のドメインそのものが変わったのかを見分けられず、必要な信頼を見落とします。

<a id="ch28-rename-prerequisites-e1d9a47" name="ch28-rename-prerequisites-e1d9a47"></a>

#### 3.1.5 子ドメインを新しいツリーのルートにする例

子ドメインを別 DNS ツリーのルートとして再配置するなら、目標はフォレストルートとのツリールート関係となります。新しいツリールートは、フォレストルートと2方向の推移的な信頼を持つ必要があるので、そのドメインとフォレストルートの間に2方向のショートカット信頼を先に作ります[[2]](#ch28-ref-2)。フォレストルート自体の GUID を別ドメインへ移す操作ではありません。

ドメインを再配置する3つの代表例について、事前に用意すべきショートカット信頼と変更後の関係を[図28-11](#figure-28-domain-rename-04)で比較します。

<a id="figure-28-domain-rename-04" name="figure-28-domain-rename-04"></a>

![図28-11 ドメイン再配置の前に用意する信頼の三例](../images/28-domain-rename-04.png)

**図28-11**　ドメイン再配置の前に用意する信頼の三例

[図28-11](#figure-28-domain-rename-04)に並べた再配置パターンでは、いずれも「移すドメイン」「事前に作るショートカット信頼」「変更後の信頼関係」が対応しており、先に作成した信頼がそのまま名前変更後の親子信頼やツリールート信頼の役割を果たします。中間ドメインとその子ドメインが別々の親へ移る構成では、それぞれの新しい親に向けて信頼を2組用意する必要があります。事前に作るショートカット信頼は、新しい親子・ツリールート関係のために追加しておく信頼で、ほかの既存ドメイン間の信頼はそのまま残ります。

認証経路の準備と DNS の相互解決は独立に必要です。新しいツリー名への SRV とホストアドレスを解決できても、信頼に必要な秘密や信頼ドメインオブジェクト（TDO）の状態が整っていなければ、管理やサービス認証が失敗します。TDO はドメインの `CN=System` コンテナーにある `trustedDomain` オブジェクトで、信頼の相手と種類を記録します（[第29章 2.3.2節](29-trusts.md#ch29-tdo-and-trust-keys-f1cc007)）。信頼が正しくても DNS が古いままなら相手へ到達しません。

<a id="ch28-observe-tdo-trust-acct" name="ch28-observe-tdo-trust-acct"></a>

#### 3.1.6 TDO と信頼アカウントの名前・SID の表示

信頼には、`CN=System` 配下の TDO（`trustedDomain` オブジェクト）と、信頼の認証に使うキーを保持するドメイン間信頼アカウント（`userAccountControl` に `INTERDOMAIN_TRUST_ACCOUNT` `0x800`＝`2048` を持つオブジェクト）の 2種類が関わります。ドメインコントローラーまたはリモートサーバー管理ツール（RSAT）導入済み管理端末の PowerShell から、両者の名前と SID を次のように表示できます。

```powershell
$domDN = (Get-ADRootDSE).defaultNamingContext
Get-ADObject -SearchBase "CN=System,$domDN" -LDAPFilter '(objectClass=trustedDomain)' `
    -Properties name, flatName, trustDirection, trustType, securityIdentifier |
    Select-Object name, flatName, trustDirection, trustType, securityIdentifier |
    Format-Table -AutoSize
Get-ADObject -LDAPFilter '(&(objectClass=user)(userAccountControl:1.2.840.113556.1.4.803:=2048))' `
    -Properties sAMAccountName, objectSid, userAccountControl |
    Format-Table sAMAccountName, objectSid, userAccountControl -AutoSize
```

<a id="ch28-screen-verify-23-10" name="ch28-screen-verify-23-10"></a>

![画面28-2 CN=System 配下の trustedDomain と INTERDOMAIN_TRUST_ACCOUNT（2048）一覧](../images/captures/VERIFY-28-10.png)

**画面28-2**　CN=System 配下の trustedDomain と INTERDOMAIN_TRUST_ACCOUNT（2048）一覧

[画面28-2](#ch28-screen-verify-23-10)の `trustedDomain` の出力には、`CN=System` 配下のオブジェクトが2件あります。1件は子ドメイン（双方向、`trustDirection : 3`）、もう1件は別フォレスト `contoso.net`（発信、`trustDirection : 2`）です。DNS 名は `name`、NetBIOS 名は `flatName`、相手ドメインの SID は `securityIdentifier` に入ります。`securityIdentifier` は `SecurityIdentifier` オブジェクトとして返るので、そのまま `Select-Object` で表示できます。

続く信頼アカウントの一覧には、それぞれの相手ドメインに対応する信頼アカウント（`<FlatName>$`、`userAccountControl : 2080`＝`0x800`＋`0x20`）があり、発信（`trustDirection : 2`）の `contoso.net` にも `CONTOSO$` があります。信頼アカウントは、自ドメイン SID 配下の固有の[相対識別子](../GLOSSARY.md#term-rid)（RID）を持つ、TDO とは別のオブジェクトです。NC Rename は、この 2種類のオブジェクトの両方を、検証と名前変更の対象に含めます[[7]](#ch28-ref-7)[[8]](#ch28-ref-8)。

<a id="ch28-rename-prerequisites-07b7be0" name="ch28-rename-prerequisites-07b7be0"></a>

#### 3.1.7 DNS ゾーン

歴史的な名前変更では、新しい名前のゾーン、`_msdcs`、委任、フォワーダー、アドレス解決を先に用意しました。DC Locator（[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)）は SRV レコードで DC を探すため、新しい名前のゾーンがなければ、クライアントは新しい名前で DC を見つけられませんでした[[2]](#ch28-ref-2)。新しいゾーンの事前作成と安全な動的更新が推奨され、通常は既存の DNS 基盤を新しい名前にも使いました[[2]](#ch28-ref-2)。準備段階では、新しい名前の SRV レコードは DC の古いホスト名を指します（[3.3.1節](#ch28-dns-and-spn-publication-82b2be4)）。

新しいゾーンを作成するだけでは準備として不十分です。次の段階へ進む前に、事前公開した複製用の CNAME が、そのレコードに権威を持つすべての DNS サーバーへ複製されている必要があります[[2]](#ch28-ref-2)。[AD 統合ゾーン](../GLOSSARY.md#term-ad-integrated-zone)ではその複製が [AD の複製](../GLOSSARY.md#term-ad-replication)に依存するため、AD 複製が停止している環境では名前変更も先へ進めません。利用者が問い合わせる DNS サーバーがゾーンを認識しているか、全サイトから名前解決できるかも、ゾーン作成とは別に確認します。

<a id="ch28-rename-prerequisites-847995d" name="ch28-rename-prerequisites-847995d"></a>

#### 3.1.8 メンバーコンピューターの DNS サフィックス

当時の名前変更では、条件を満たすメンバーのプライマリ DNS サフィックスは、既定でドメインの名前に合わせて変わりました。ただし、この設定で DC のホスト名は変わりません。全 DC の更新後、メンバーは2回再起動し、Windows NT 4.0 では参加し直す手順でした[[2]](#ch28-ref-2)。現行のクライアントや Microsoft Entra 参加の構成が、同じ操作で切り替わるかどうかは確かめられていません。独立サフィックス、マルチホーム、GPO で固定されたサフィックス、切断端末などは、自動変更の条件から外れるため個別に扱います。

メンバー端末のプライマリ DNS サフィックスは、ドメイン参加状態の変更に追随する設定であり、GPO に固定値がなければ、ドメイン名変更に伴って変わりました[[2]](#ch28-ref-2)。変わるのは、ホスト名とサフィックスを組み合わせた FQDN で、端末の短いホスト名は変わりません。

GPO でプライマリサフィックスを固定する場合、ドメイン DNS 名と異なるサフィックスが一時的または継続的に成立します。[グループポリシー](../GLOSSARY.md#term-group-policy)の Primary DNS Suffix は、ポリシーに入力した固定値を端末に配り、再起動後にローカルの設定より優先します[[18]](#ch28-ref-18)。ドメインオブジェクトの `msDS-AllowedDNSSuffixes` は、その値の配布元ではなく、コンピューターオブジェクトの `dNSHostName` に使用できるサフィックスの許可リストです[[17]](#ch28-ref-17)。ドメイン DNS 名と異なるサフィックスで AD 側の名前を更新する条件と、端末に GPO の固定値が適用されることを分けて確かめます。任意の値を許可リストに追加すれば全アプリの SPN・証明書互換が成立するというものではありません。

メンバーコンピューターのプライマリ DNS サフィックスが自動で切り替わるかどうかの分岐条件を[図28-12](#figure-28-domain-rename-12)に示します。

<a id="figure-28-domain-rename-12" name="figure-28-domain-rename-12"></a>

![図28-12 メンバーのプライマリ DNS サフィックスは変わるか](../images/28-domain-rename-12.png)

**図28-12**　メンバーのプライマリ DNS サフィックスは変わるか

[図28-12](#figure-28-domain-rename-12)から読み取れるように、メンバーコンピューターのプライマリ DNS サフィックスが自動で変わるかどうかは2つの条件で決まります。まずドメイン参加の状態に追随しない設定であれば個別の変更が必要になり、追随する設定であっても GPO で固定のサフィックスを配布していれば固定のまま残ります。どちらにも当てはまらない場合にだけ、FQDN が自動で新しいドメイン名へ切り替わります。

数万端末の FQDN 変更は、AD の dNSHostName、servicePrincipalName などの属性更新（通常は再起動のとき）と、DNS の A/AAAA や PTR 更新を伴います。AD アカウントの属性複製と、DNS レコードの複製・転送が同時に増えます。端末1台の再起動処理が軽くても、全台で近い時刻に行うとネットワークに広く負荷がかかり、複製がネットワークを飽和させ得ます[[2]](#ch28-ref-2)。

先に GPO で新サフィックスを段階配布する、rendom による名前変更の方法は、名前変更そのものの瞬間へ更新を集中させないための方法です。しかし GPO によるサフィックス変更も DNS と AD 属性を更新するので、変更量を時間に分散するだけです。そのため、[組織単位](../GLOSSARY.md#term-ou)（OU）やサイトに分けて段階的に適用します[[2]](#ch28-ref-2)。GPO で配れば複製負荷ゼロという説明ではありません。

<a id="ch28-observe-dns-suffix-sync" name="ch28-observe-dns-suffix-sync"></a>

#### 3.1.9 メンバー端末のプライマリ DNS サフィックス追随設定の表示

メンバー端末のローカルレジストリ（`Tcpip\Parameters` と `DNSClient` ポリシー）および AD 側のコンピューター・ドメイン属性は、次のコマンドで表示できます。

```powershell
# メンバー端末（client02）上でローカルの Tcpip\Parameters と DNS クライアント ポリシーの有無を表示する
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters' |
    Select-Object Hostname, Domain, 'NV Domain', SyncDomainWithMembership | Format-List
$pol = Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\System\DNSClient' -ErrorAction SilentlyContinue
"DNSClient policy: $(if ($pol) { $pol } else { '(not configured)' })"
```

```powershell
# ドメイン コントローラー（dc01）または RSAT 導入済み管理端末上で AD 側の dNSHostName と AllowedDNSSuffixes を表示する
Get-ADComputer CLIENT02 -Properties dNSHostName | Format-List Name, dNSHostName
Get-ADDomain | Format-List DNSRoot, AllowedDNSSuffixes
```

<a id="ch28-screen-verify-23-07" name="ch28-screen-verify-23-07"></a>

![画面28-3 メンバー端末の SyncDomainWithMembership・dNSHostName・AllowedDNSSuffixes](../images/captures/VERIFY-28-07.png)

**画面28-3**　メンバー端末の SyncDomainWithMembership・dNSHostName・AllowedDNSSuffixes

[画面28-3](#ch28-screen-verify-23-07)では、`SyncDomainWithMembership : 1` かつ GPO 側の固定設定（`DNSClient policy`）が未構成であるため、`Hostname`（画面では `CLIENT02`）と `Domain`／`NV Domain` の組み合わせが AD 側の `dNSHostName` と一致しています。また、`AllowedDNSSuffixes`（`msDS-AllowedDNSSuffixes`）が空（`{}`）であることは、ドメイン自身の `DNSRoot` 以外の追加 DNS サフィックスをコンピューターの `dNSHostName` 登録に許可していない既定状態を示しています[[17]](#ch28-ref-17)。

追随設定と GPO 固定の組み合わせによって、ドメイン名変更後のメンバー端末の FQDN は次のように挙動が変わります。

| `SyncDomainWithMembership` | GPO でのプライマリ DNS サフィックス固定 | 名前変更後のメンバー端末の動作 |
| --- | --- | --- |
| `1`（ON・既定） | 未構成（OFF） | 再起動時に新しいドメイン DNS 名へ自動追随し、`dNSHostName`・DNS 登録を更新 |
| `1`（ON・既定） | 固定あり（ON） | GPO の固定値が優先され、自動追随しない（段階移行時は GPO 側を切り替える） |
| `0`（OFF） | 未構成（OFF） | 参加ドメイン名に追随せず旧サフィックスのまま残る（個別対応が必要） |

<a id="ch28-observe-allowed-dns-suffixes" name="ch28-observe-allowed-dns-suffixes"></a>

#### 3.1.10 msDS-AllowedDNSSuffixes 属性と DNS クライアントのサフィックス検索一覧の表示

ディレクトリ側の `msDS-AllowedDNSSuffixes` 属性と、メンバーサーバー側の `Get-DnsClientGlobalSetting`（`SuffixSearchList`・`UseDevolution`）は、次のコマンドで並べて表示できます。

```powershell
# ドメインコントローラー（または RSAT 導入済み管理端末）側
Import-Module ActiveDirectory; Get-ADObject 'DC=ad,DC=example,DC=com' -Properties msDS-AllowedDNSSuffixes | Format-List Name, msDS-AllowedDNSSuffixes
```

```powershell
# メンバーサーバー側
Get-DnsClientGlobalSetting | Select-Object SuffixSearchList, UseDevolution | Format-List
```

<a id="ch28-screen-verify-23-13" name="ch28-screen-verify-23-13"></a>

![画面28-4 ドメインオブジェクトの msDS-AllowedDNSSuffixes と Get-DnsClientGlobalSetting](../images/captures/VERIFY-28-13.png)

**画面28-4**　ドメインオブジェクトの msDS-AllowedDNSSuffixes と Get-DnsClientGlobalSetting

[画面28-4](#ch28-screen-verify-23-13)では、ディレクトリ側の `msDS-AllowedDNSSuffixes`（`dNSHostName` 登録に使える追加サフィックスの許可リスト）は空（`{}`）である一方、端末ローカルの `SuffixSearchList` には参加ドメインの DNS 名が入っています。短名解決に使われるクライアントの `SuffixSearchList` と、AD コンピューター属性の更新許可リストである `msDS-AllowedDNSSuffixes` は役割も配布経路も異なる設定です。

<a id="ch28-rename-instructions" name="ch28-rename-instructions"></a>

### 3.2 目標の記述と更新指示の配布

前提：[2.3 変わる識別と変わらない識別](#ch28-names-and-identities)、[2.4 Rendom による名前変更の流れ](#ch28-rendom-phases)

準備が整うと、管理者が目標の構造を記述し、`/upload` がそれを検証して、更新指示をフォレストに配ります。ディレクトリが変わり始めるのはここからで、同時に構成の凍結も始まります。

<a id="ch28-rename-instructions-c9270c8" name="ch28-rename-instructions-c9270c8"></a>

#### 3.2.1 Domainlist.xml への目標の記述

`rendom /list` は、現在のフォレストの記述を既定の名前 `Domainlist.xml` に出力します。このファイルは、ドメインとアプリケーション NC を列挙し、DomainDnsZones・ForestDnsZones のパーティションも含みます。各項目は、GUID、DNSname、NetBiosName、情報取得に使う DcName などを持ちます。アプリケーション NC には NetBIOS 名がありません。編集するのは `<DNSname>` と `<NetBiosName>` の欄で、`<GUID>` は既存パーティションの安定した識別であり、変えられません。`<DcName>` に DC の DNS ホスト名を書くと、そのドメインの情報をその DC から読みます（書かなければ任意の DC が使われます）[[2]](#ch28-ref-2)。

`Domainlist.xml` の1項目に含まれる4つの要素とそれぞれの扱いを[図28-13](#figure-28-domain-rename-13)に示します。

<a id="figure-28-domain-rename-13" name="figure-28-domain-rename-13"></a>

![図28-13 Domainlist.xml の1項目の構成](../images/28-domain-rename-13.png)

**図28-13**　Domainlist.xml の1項目の構成

[図28-13](#figure-28-domain-rename-13)のとおり、1項目は `<GUID>`、`<DNSname>`、`<NetBiosName>`、`<DcName>` の4つの要素で構成されます。管理者が新しい名前へ書き換えるのは `<DNSname>` と `<NetBiosName>` であり、`<GUID>` は不変の識別子のため変更できません。`<DcName>` にはそのドメインの情報を読み取る対象 DC が入ります。なお、DomainDnsZones や ForestDnsZones といったアプリケーションパーティションの項目も同じ構造で記述されます。

既存の複数ツリーを再構成する場合は、各ツリーのルートとフォレストルートの関係を検証します。`Domainlist.xml` には、ドメインだけでなく、DomainDnsZones・ForestDnsZones のようなアプリケーションパーティションも、それぞれの DNS 名とともに並びます[[2]](#ch28-ref-2)。ユーザーが所属するドメインだけを数えると、これらのパーティションの名前（ドメインの名前を含む）を変え忘れます。後の[画面28-5b](#ch28-screen-verify-23-02-b)で、GUID 形式の名前で表示される2件が、これにあたります。

この記述で名前を変えることは、フォレスト構造の目標を表す編集であり、即座にディレクトリの名前が変わる LDAP 更新ではありません。`rendom /showforest` は編集後の構造を表示するだけで、ディレクトリには何もしません[[2]](#ch28-ref-2)。これは目標のレビューにあたり、ディレクトリが変わり始めるのは `/upload` からです。

Rendom は目標記述に基づき、構成と[スキーマ](../GLOSSARY.md#term-schema)の更新に必要な情報をドメイン名前付けマスターから、各ドメインの情報をそのドメインの任意の DC（または `<DcName>` で指定した DC）から読み、スキーマ・構成・ドメインへの更新指示を生成します[[2]](#ch28-ref-2)。読み取り元の複製の健全さは、指示の正確さに関わります。古い情報から指示を作ると、`/prepare` の Test が各 DC の実際の状態と合わずに失敗するからです。

一部の DC が古い構成を持つ状態なら、制御端末から対象名に接続できたことだけで最新情報を取得した保証はありません。新旧構造を比較する指示は、同じフォレストの一貫した現状を前提として生成されます。構成を凍結し、事前に複製を確かめるのは、この前提を保つためです。

<a id="ch28-rename-instructions-794cfd4" name="ch28-rename-instructions-794cfd4"></a>

#### 3.2.2 /upload の検証と書き込み

歴史的な `/upload` は、ドメイン名前付けマスター（[第14章 2.3節](14-operations-masters.md#ch14-forest-roles)）に接続して書き込みます。構成パーティションの Partitions コンテナーは、ドメイン名前付けマスターでしか更新できないので、ドメイン名前付けマスターに到達できなければ `/upload` は進めません[[2]](#ch28-ref-2)。書き込む先は、Partitions コンテナーの `msDS-UpdateScript` と、名前を変える各ドメインの crossRef の `msDS-DnsRootAlias` です。前者は単一値の属性で、更新指示を持ちます。後者は単一値の Unicode 文字列の属性で、新しい DNS 名を別名として持ちます。これらは構成パーティションの通常の複製で全 DC へ届きます[[2]](#ch28-ref-2)[[4]](#ch28-ref-4)。

名前変更そのものは、AD の複製では広がらず、Rendom が各 DC に個別に連絡して適用します[[2]](#ch28-ref-2)。配布される指示と別名は、後で各 DC が自分のデータベースを更新するための前提です。

書き込む前の検証では、すべての既存ドメインが目標に残ること、フォレストが整形式であること、手放す名前を同じ操作内で割り当て直さないことなどを確認します（[2.3.2節](#ch28-names-and-identities-7a536b8)・[2.3.3節](#ch28-names-and-identities-235d8bb)）[[2]](#ch28-ref-2)。GUID を維持する設計では、目標に載っていない既存ドメインを削除の指示とは扱わず、検証で失敗とします。

名前変更を進めると、Partitions コンテナーの `msDS-UpdateScript` と crossRef の `dnsRoot`・`msDS-DnsRootAlias` は段階ごとに変化します[[2]](#ch28-ref-2)[[13]](#ch28-ref-13)。`/upload` の直後は、`msDS-UpdateScript` に更新指示が入り、対象ドメインの crossRef の `msDS-DnsRootAlias` に新しい名前が書き込まれる状態です。`/execute` を終えた DC では、その crossRef の `dnsRoot` と `msDS-DnsRootAlias` の値が入れ替わります。続いて `/end` で `msDS-UpdateScript` が、`/clean` で `msDS-DnsRootAlias` が削除されるため、これらの属性値を見れば現在の進行段階を読み分けられます。値の変化を[図28-14](#figure-28-domain-rename-14)に示します。

<a id="figure-28-domain-rename-14" name="figure-28-domain-rename-14"></a>

![図28-14 コマンドごとに変わる crossRef と Partitions の値](../images/28-domain-rename-14.png)

**図28-14**　コマンドごとに変わる crossRef と Partitions の値

[図28-14](#figure-28-domain-rename-14)では、`msDS-UpdateScript`、`dnsRoot`、`msDS-DnsRootAlias` の3つの属性値を合わせて見ることで、名前変更の進行段階を判別できる仕組みを示しています。とくに `/execute` の段階では、`dnsRoot` と `msDS-DnsRootAlias` の入れ替わりがフォレスト全体で一斉に起こるのではなく、実行を終えた DC ごとに順次切り替わる点が重要です。

フォレストルート名を変更すると、構成・スキーマ NC の DN、フォレストを表す DNS 名、GC（[第15章 2.1節](15-global-catalog.md#ch15-gc-purpose)）・GUID CNAME・SPN などへ影響が広がります。構成とスキーマの crossRef の `dnsRoot` はフォレストルートの DNS 名を持つため（[画面28-5b](#ch28-screen-verify-23-02-b)）、これらも書き換えの対象です[[8]](#ch28-ref-8)。単一の子ドメインの DNS 名変更とは作用範囲が大きく異なり、目標定義にはドメインだけでなく DNS 用 NC なども含まれます。

<a id="ch28-observe-rename-instructions" name="ch28-observe-rename-instructions"></a>
<a id="ch28-screen-verify-23-02-a-section" name="ch28-screen-verify-23-02-a-section"></a>

#### 3.2.3 Partitions コンテナーと crossRef の属性の表示

名前変更を行っていないフォレストでは、構成パーティションの `CN=Partitions` にある `msDS-UpdateScript` と、配下の各 `crossRef` の `msDS-DnsRootAlias` は空の状態です。ドメインコントローラー（または RSAT 導入済み管理端末）の PowerShell から、次のように表示できます。

<a id="ch28-screen-verify-23-02-a" name="ch28-screen-verify-23-02-a"></a>

```powershell
$partitions = 'CN=Partitions,CN=Configuration,DC=ad,DC=example,DC=com'
Get-ADObject -Identity $partitions -Server 'dc01.ad.example.com' -Properties msDS-UpdateScript |
    Select-Object DistinguishedName,msDS-UpdateScript
Get-ADObject -SearchBase $partitions -SearchScope OneLevel -LDAPFilter '(objectClass=crossRef)' `
    -Server 'dc01.ad.example.com' -Properties dnsRoot,nETBIOSName,msDS-DnsRootAlias,trustParent,rootTrust |
    Select-Object Name,dnsRoot,nETBIOSName,msDS-DnsRootAlias,trustParent,rootTrust
```

![画面28-5a Partitions コンテナーの msDS-UpdateScript](../images/captures/VERIFY-28-02-a.png)

**画面28-5a**　Partitions コンテナーの msDS-UpdateScript

<a id="ch28-screen-verify-23-02-b" name="ch28-screen-verify-23-02-b"></a>

![画面28-5b crossRef ごとの dnsRoot、NetBIOS 名、msDS-DnsRootAlias、trustParent、rootTrust](../images/captures/VERIFY-28-02-b.png)

**画面28-5b**　crossRef ごとの dnsRoot、NetBIOS 名、msDS-DnsRootAlias、trustParent、rootTrust

[画面28-5a](#ch28-screen-verify-23-02-a)では、Partitions コンテナーの `msDS-UpdateScript` が空です。[画面28-5b](#ch28-screen-verify-23-02-b)では、`dnsRoot` を持つ crossRef が7件並びます。`Enterprise Configuration`、ルートドメイン、`Enterprise Schema` の3件の `dnsRoot` がフォレストルートの DNS 名を持ち、GUID 形式の名前の2件がルート側の `DomainDnsZones` と `ForestDnsZones` です。子ドメインの `dnsRoot` は子ドメインの DNS 名を持ち、そのドメイン用の `DomainDnsZones` の crossRef（GUID 形式の名前）が続きます。7件とも `msDS-DnsRootAlias` は空で、`rootTrust` は `{}` です。`trustParent` に値が入っているのは子ドメインだけで、親ドメインの crossRef を指しており、フォレストルートと構成・スキーマ・アプリケーション NC の crossRef では空です。

ドメインの crossRef の名前（CN）は DNS 名ではなく NetBIOS 名であり、NetBIOS 名を変える名前変更では、この CN も新しいフラット名に変わります[[8]](#ch28-ref-8)。構成とスキーマの crossRef の `dnsRoot` がフォレストルートの DNS 名を持つので、フォレストルートの名前を変えると、これらの `dnsRoot` も変わります（[3.6.3節](#ch28-nc-rename-specification-a19c252)）[[8]](#ch28-ref-8)。DomainDnsZones・ForestDnsZones のアプリケーションパーティションも、ドメインの名前を含む DNS 名を持つので、名前変更の記述（`Domainlist.xml`）に含まれます[[2]](#ch28-ref-2)。`trustParent` は、Kerberos の信頼階層での親を表し、子ドメインを作ったときにシステムが設定する単一値の属性です。`rootTrust` は、別の crossRef の DN を持つ複数値の属性です[[15]](#ch28-ref-15)[[16]](#ch28-ref-16)。フォレストルートドメインには親がないので `trustParent` は空欄になり、子ドメインの crossRef には `trustParent` に親ドメインの crossRef が入ります[[15]](#ch28-ref-15)。

<a id="ch28-observe-partitions-guids" name="ch28-observe-partitions-guids"></a>

#### 3.2.4 Partitions の fSMORoleOwner と crossRef・ドメイン GUID・スキーマ定義の表示

`CN=Partitions` の `fSMORoleOwner` はドメイン名前付けマスターを指し、`crossRef` の GUID とドメイン NC 先頭の GUID は別の値として管理されます。4 属性のスキーマ定義とあわせて次のコマンドで表示できます。

```powershell
$p = "CN=Partitions,$((Get-ADRootDSE).configurationNamingContext)"
Get-ADObject -Identity $p -Properties fSMORoleOwner | Format-List fSMORoleOwner
Get-ADObject -SearchBase $p -SearchScope OneLevel -LDAPFilter '(nETBIOSName=*)' -Properties nCName, objectGUID |
    ForEach-Object {
        [pscustomobject]@{
            CrossRef     = $_.Name
            CrossRefGuid = $_.ObjectGUID
            NCHeadGuid   = (Get-ADObject -Identity $_.nCName -Server 'dc01.ad.example.com:3268').ObjectGUID
        }
    } | Format-Table -AutoSize
Get-ADObject -SearchBase (Get-ADRootDSE).schemaNamingContext `
    -LDAPFilter '(|(lDAPDisplayName=msDS-UpdateScript)(lDAPDisplayName=msDS-DnsRootAlias)(lDAPDisplayName=trustParent)(lDAPDisplayName=rootTrust))' `
    -Properties lDAPDisplayName, isSingleValued, attributeSyntax |
    Format-Table lDAPDisplayName, isSingleValued, attributeSyntax -AutoSize
```

<a id="ch28-screen-verify-23-06" name="ch28-screen-verify-23-06"></a>

![画面28-6 Partitions の fSMORoleOwner・crossRef と NC 先頭 GUID の差・4属性のスキーマ定義](../images/captures/VERIFY-28-06.png)

**画面28-6**　Partitions の fSMORoleOwner・crossRef と NC 先頭 GUID の差・4属性のスキーマ定義

[画面28-6](#ch28-screen-verify-23-06)では、`CN=Partitions` の `fSMORoleOwner` がドメイン名前付けマスターの DC の NTDS Settings（画面では `DC01`）を指し、親・子いずれのドメインでも `CrossRefGuid` と `NCHeadGuid`（`Domainlist.xml` の `<GUID>` に入るドメイン NC 先頭オブジェクトの GUID）が別の値になっています。スキーマ定義でも `rootTrust` が多値 DN（`2.5.5.1`）、`trustParent` が単一値 DN、`msDS-DnsRootAlias` と `msDS-UpdateScript` が単一値文字列（`2.5.5.12`）であることが分かります。

<a id="ch28-rename-instructions-8408ccb" name="ch28-rename-instructions-8408ccb"></a>

#### 3.2.5 構成の凍結

この段階（`/upload`）では、ドメイン名はまだ変わりません。新しい名前で DC を見つけ、認証できるようにする準備だけをします[[2]](#ch28-ref-2)。`/upload` の後に構成が凍結されるのは、ドメインやパーティション、DC、信頼を追加・削除すると、一部の DC が名前変更を永久に完了できなくなりうるからです。凍結の対象は、ドメインとアプリケーションパーティションの追加と削除、既存のドメインへの DC の追加と削除、フォレスト間の信頼を含む信頼の追加と削除です。既存の信頼の属性は変えられます（例：一方向を二方向に変更）。凍結は `msDS-UpdateScript` に値がある間続き、`rendom /end` で解けます[[2]](#ch28-ref-2)[[13]](#ch28-ref-13)。

指示生成後にドメイン、アプリ NC、DC、信頼を追加削除すると対象構造が変わり、Action が想定する前提を失います。

一方、利用者アカウントやアプリ内の外部設定が勝手に変更されることまで、Rendom の構成凍結が管理するわけではありません。フォレスト構造の不変条件と、作業期間中の業務設定の変更管理を別に行う必要があります。作業中にアプリチームが旧名・新名を混在変更すると、AD 側の状態だけでは説明できない問題が発生します。

したがって「試しに `/upload` して、後で考える」という使い方は危険です。`/upload` が成功した時点で凍結が始まり、旧手順書では、凍結を解く `/end` は全 DC で `/execute` を終えた後に行います[[11]](#ch28-ref-11)[[13]](#ch28-ref-13)。そのため、`/upload` から実行の完了までの間は、障害を起こした DC を新しい DC に置き換えることも、信頼を追加することもできません。名前の変更そのものの前から、フォレストの管理が制約されます。この期間に緊急の変更が要ったときにどうするかを、作業計画に含めておく必要があります。

旧手順書は、`/upload` による凍結とは別に、作業の開始前から、次の操作を止めておくよう求めます[[20]](#ch28-ref-20)。ドメインの追加と削除、アプリケーションパーティションの追加と削除、DC の追加と削除、フォレスト内のショートカット信頼の作成と削除、グローバルカタログへ複製する属性（[部分属性セット](../GLOSSARY.md#term-pas)）の追加と削除です。これらは名前変更を終えるまで再開しません。部分属性セットの変更は `/upload` による凍結の対象に含まれないので、運用の取り決めで止めます。

<a id="ch28-dns-and-spn-publication" name="ch28-dns-and-spn-publication"></a>

### 3.3 DNS と SPN の事前公開

前提：[2.3 変わる識別と変わらない識別](#ch28-names-and-identities)、[2.4 Rendom による名前変更の流れ](#ch28-rendom-phases)

`/upload` が配った別名（`msDS-DnsRootAlias`）を受け取ると、各 DC は、新しい名前でも見つけられ、認証できるように、DNS レコードと SPN を新旧の両方の名前で登録します。この事前公開が全体に行き渡ることが、次の `/prepare` へ進む条件になります。

<a id="ch28-dns-and-spn-publication-82b2be4" name="ch28-dns-and-spn-publication-82b2be4"></a>

#### 3.3.1 別名での DC Locator のレコード

`msDS-DnsRootAlias` を受け取った DC の [Netlogon](../GLOSSARY.md#term-netlogon) は、別名についても、DC Locator の DNS レコードを並行して登録します。別名での DC Locator の ping にも応答し、メンバーとの[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)も別名で確立できるようにします[[2]](#ch28-ref-2)。DC Locator は、DNS の SRV レコードで DC を探す仕組みです[[5]](#ch28-ref-5)。別名の SRV レコードでは、所有者名は新しいドメイン名でも、ホスト名の欄は DC の実際の（古い）DNS 名になります（例はこの後に示します）。所有者名が新しいことは、DC のホスト名が変わったことを意味しません。

crossRef の `dnsRoot` が現在の正式名、`msDS-DnsRootAlias` が目標の別名を持つ準備段階では、DC は両方のドメイン名に対応する DC Locator の DNS レコードを広告します。このため、切り替えの前から、新しい名前で DC を探して接続できます。

例えば説明上、旧ドメインが `old.ad.example.com`、目標が `new.ad.example.com`、DC の実 FQDN が `dc1.old.ad.example.com` なら、新名の SRV の所有者は new でも対象は旧実 FQDN になり得ます。所有者と対象が異なるのは準備段階として意味があり、DNS の自動誤修正で対象まで新しい名前へ変えてはなりません。DC のホスト名はまだ変わっていないので、対象を新しい名前にすると、その名前の A レコードがなく、どこにも届かないからです。

準備段階で登録する SRV レコードの所有者名とターゲットホスト名の関係を[図28-15](#figure-28-domain-rename-15)で比較します。

<a id="figure-28-domain-rename-15" name="figure-28-domain-rename-15"></a>

![図28-15 新名の SRV が指すホスト名](../images/28-domain-rename-15.png)

**図28-15**　新名の SRV が指すホスト名

[図28-15](#figure-28-domain-rename-15)が示すように、準備段階では SRV レコードの所有者名だけを新しいドメイン名にし、ターゲットとなるホスト名は旧名のまま保ちます。こうしておけば旧名の A レコードを解決して DC の IP アドレスへ到達できます。もしターゲットのホスト名まで先に新しい名前へ書き換えてしまうと、対応する A レコードがまだ存在しないため名前解決が途切れ、DC に到達できなくなります。

<a id="ch28-observe-dclocator-srv-records" name="ch28-observe-dclocator-srv-records"></a>

#### 3.3.2 DC Locator の_ldap および_kerberos SRV レコードの表示

DC Locator が参照する `_ldap._tcp.dc._msdcs` と `_kerberos._tcp.dc._msdcs` の SRV レコードでは、所有者名（ドメイン DNS 名を含む）と `NameTarget`（各 DC の実ホスト FQDN）が別々の欄に入ります。次のコマンドで表示できます。

```powershell
$dns = (Get-ADDomain).DNSRoot
Resolve-DnsName -Name "_ldap._tcp.dc._msdcs.$dns" -Type SRV |
    Where-Object Type -eq 'SRV' | Select-Object Name, NameTarget, Port, Priority, Weight | Format-Table -AutoSize
Resolve-DnsName -Name "_kerberos._tcp.dc._msdcs.$dns" -Type SRV |
    Where-Object Type -eq 'SRV' | Select-Object Name, NameTarget, Port | Format-Table -AutoSize
```

<a id="ch28-screen-verify-23-12" name="ch28-screen-verify-23-12"></a>

![画面28-7 _ldap._tcp.dc._msdcs および_kerberos._tcp.dc._msdcs の SRV レコード一覧](../images/captures/VERIFY-28-12.png)

**画面28-7**　_ldap._tcp.dc._msdcs および_kerberos._tcp.dc._msdcs の SRV レコード一覧

[画面28-7](#ch28-screen-verify-23-12)では、SRV レコードの所有者名（`Name`）にドメインの DNS 名が入り、`NameTarget` に各書き込み可能 DC のホスト FQDN（ポート `389` と `88`）が並んでいます。[図28-15](#figure-28-domain-rename-15)のとおり、歴史的な名前変更の移行期間には新しいドメイン名の SRV レコードが旧ホスト FQDN の `NameTarget` を指すため、旧ゾーン側のホスト A／AAAA レコードを残しておく必要がありました。

<a id="ch28-dns-and-spn-publication-3352d95" name="ch28-dns-and-spn-publication-3352d95"></a>

#### 3.3.3 フォレストルートを変えるときの GUID CNAME

フォレストルートの名前が変わる場合、複製相手を探す `<DSA-GUID>._msdcs.<forest>` の CNAME を、新しいフォレスト名側にも事前公開します（`_msdcs` の GUID CNAME は[第5章 2.3節](05-dns-ad.md#ch05-dc-records)を参照）。`<DSA-GUID>` は、ディレクトリシステムエージェント（DSA）の GUID で、構成 NC にあるその DC の NTDS Settings オブジェクトの [`objectGUID`](../GLOSSARY.md#term-object-guid) です[[2]](#ch28-ref-2)。これがないと、変更後の DC が新しい名前で複製相手を探せず、DNS 情報がないため複製できず、複製できないため必要な DNS 情報が届かない循環依存に陥ります[[2]](#ch28-ref-2)。次の段階へ進む前に、事前公開した CNAME が、そのレコードに権威を持つすべての DNS サーバーへ複製されている必要があります[[2]](#ch28-ref-2)。

新しい名前の事前公開を省いたときに陥る行き詰まりの循環を[図28-16](#figure-28-domain-rename-16)に示します。

<a id="figure-28-domain-rename-16" name="figure-28-domain-rename-16"></a>

![図28-16 事前公開がないと起きる循環](../images/28-domain-rename-16.png)

**図28-16**　事前公開がないと起きる循環

[図28-16](#figure-28-domain-rename-16)のように、事前公開を行わずに名前を切り替えると、更新後の DC は新しい名前で複製相手を探せず、複製が止まるために必要な DNS レコードも届かないという循環に陥ります。この循環を断ち切るのが事前公開であり、更新前の正常な複製経路を使って新しい GUID CNAME を全権威 DNS サーバーへあらかじめ行き渡らせておきます。

フォレスト名は複製相手 DSA の GUID CNAME の名前にも含まれます。新しいフォレスト名の `<DSA-GUID>._msdcs.<new-forest>` を事前に用意して各権威 DNS へ伝播させないと、更新後 DC が新名で相手を発見できず、DNS 用 NC を複製する通信も成立しなくなります。

この循環は、複製するための DNS 情報が複製で届くことに由来します。事前公開は更新前の正常経路を使って、更新後に必要な名前を先に配布するための設計です。GUID だけ知っていても最終的なホストアドレス解決が不要になるわけではありません。

<a id="ch28-dns-and-spn-publication-7187017" name="ch28-dns-and-spn-publication-7187017"></a>

#### 3.3.4 複製の相互認証に使う SPN

同じ問題は SPN にもあります。複製の相互認証に必要な SPN にはフォレスト名などが含まれます。`msDS-DnsRootAlias` を受け取った DC の DSA は、ドメイン名（フォレストルート名）を含む自分の SPN を、正式名と別名の2とおりに書き直します。次の段階へ進む前に、別名の SPN がそのドメインのすべての DC と、フォレストのすべての GC へ複製されている必要があります[[2]](#ch28-ref-2)。DC を見つけられても新しい名前の SPN でチケットを得られなければ、認証付きの複製経路を維持できません。

複製用 SPN には、RPC インターフェイスの識別子、DSA GUID、フォレスト DNS 名の3つを含む形式があります。ここで使う RPC インターフェイスの GUID は `E3514235-4B06-11D1-AB04-00C04FC2DCD2` です[[2]](#ch28-ref-2)。これは一般の HTTP/host SPN とは異なり、DC 間の複製で使う認証名です。

フォレストルートの名前変更に伴って事前公開が必要になる2つの名前の構造を[図28-17](#figure-28-domain-rename-17)に示します。

<a id="figure-28-domain-rename-17" name="figure-28-domain-rename-17"></a>

![図28-17 フォレスト名を含む2つの名前と事前公開](../images/28-domain-rename-17.png)

**図28-17**　フォレスト名を含む2つの名前と事前公開

[図28-17](#figure-28-domain-rename-17)から分かるとおり、複製相手を探す DNS の CNAME と、複製の相互認証に使う SPN のどちらも、DSA の GUID とフォレスト名を含んで組み立てられます。フォレストルートの名前を変えると `<フォレスト名>` と `<フォレストDNS名>` の部分が書き換わるため、切り替え前に新しいフォレスト名を含む CNAME と SPN をあらかじめ公開しておきます。

フォレスト名を変えると同じ DSA GUID でもこの認証名の文字列が変わります。新名の SPN を DC アカウントへ事前公開し、対象ドメインの[レプリカ](../GLOSSARY.md#term-replica)と GC へ届けることが必要となります[[2]](#ch28-ref-2)。DNS で相手へ到達できても、KDC（Kerberos のチケットを発行するサービス。[第31章 2.1節](31-kerberos.md#ch31-kerberos-roles)）が新 SPN の所有アカウントを見つけられなければ、認証付き複製が止まります。

<a id="ch28-dns-and-spn-publication-9ea576c" name="ch28-dns-and-spn-publication-9ea576c"></a>

#### 3.3.5 事前公開の完了の条件

事前公開で登録される DNS レコードと SPN がどこへ行き渡り、切り替え後の複製を支えるのかを[図28-18](#figure-28-domain-rename-02)に示します。

<a id="figure-28-domain-rename-02" name="figure-28-domain-rename-02"></a>

![図28-18 新名の事前公開と複製継続](../images/28-domain-rename-02.png)

**図28-18**　新名の事前公開と複製継続

[図28-18](#figure-28-domain-rename-02)の事前公開では、`msDS-DnsRootAlias` が設定されると、Netlogon が新旧の DNS レコード（SRV と GUID の CNAME）を登録し、DSA が新旧の SPN を登録します。前者は権威を持つ全 DNS サーバーへ、後者はドメイン内の全 DC と全 GC へ複製されます。こうして正式な切り替えの前に新しい名前での所在解決と鍵の対応を整えておくことで、切り替え後も相手を見つけて相互認証できます。DNS の CNAME だけ、あるいは SPN だけを用意しても、もう一方が欠ければ複製は止まります。

新しい名前の DNS、SPN、クロス参照が一部の DC だけに存在する状態は準備完了ではありません。事前公開した CNAME がそのレコードに権威を持つすべての DNS サーバーへ、別名の SPN がそのドメインの全 DC とフォレストの全 GC へ、`msDS-DnsRootAlias` が構成 NC の複製で全 DC へ届いてはじめて、各 DC の Test が成功します[[2]](#ch28-ref-2)。

DNS のレコード、SPN、別名は、格納先と届く範囲が別です。DNS のレコードは DNS ゾーンに、SPN はドメイン NC（と GC）に、別名は構成 NC にあり、それぞれ別の複製で届きます。DNS キャッシュの TTL は、そのどの複製にも関係しないので、TTL が過ぎただけでは AD の属性の複製が収束したとは判断できません。切り替えの前に、それぞれの経路に沿って確かめます。

複製が壊れていれば、名前変更は準備の段階で止まります。正常な複製は準備段階の前提です。新しい名前の DNS と SPN を事前に届けるのは、更新後の複製に必要な情報を、更新前の正常な経路で利用可能にする設計であり、別名を二重に登録しても、複製の故障を隠すことにはなりません。

<a id="ch28-observe-cname-spn-ncs" name="ch28-observe-cname-spn-ncs"></a>

#### 3.3.6 DSA GUID の CNAME と複製用 SPN の格納先の表示

同じ DSA の GUID は、`ForestDnsZones` 内の CNAME（`dnsNode`）とドメイン NC 内のコンピューターオブジェクトの複製用 SPN（`E3514235-...`）の双方にフォレストの DNS 名付きで格納され、別の NC に分かれて存在します。次のコマンドで両者の格納先を表示できます。

```powershell
$d = Get-ADDomainController -Identity DC01
$g = (Get-ADObject -Identity $d.NTDSSettingsObjectDN).ObjectGUID
Resolve-DnsName "$g._msdcs.ad.example.com" -Type CNAME -Server 'dc01.ad.example.com' -DnsOnly |
    Format-Table Name, Type, NameHost -AutoSize
Get-ADObject -SearchBase 'DC=_msdcs.ad.example.com,CN=MicrosoftDNS,DC=ForestDnsZones,DC=ad,DC=example,DC=com' `
    -LDAPFilter "(name=$g)" | Format-List DistinguishedName
Get-ADComputer DC01 -Properties servicePrincipalName |
    Select-Object -ExpandProperty servicePrincipalName | Where-Object { $_ -like 'E3514235-*' }
(Get-ADComputer DC01).DistinguishedName
```

<a id="ch28-screen-verify-23-05" name="ch28-screen-verify-23-05"></a>

![画面28-8 同一 DSA GUID を持つ ForestDnsZones の CNAME とドメイン NC の複製用 SPN](../images/captures/VERIFY-28-05.png)

**画面28-8**　同一 DSA GUID を持つ ForestDnsZones の CNAME とドメイン NC の複製用 SPN

[画面28-8](#ch28-screen-verify-23-05)では、同じ DSA GUID（`983345a2-...`）が `ForestDnsZones` の `dnsNode` と `OU=Domain Controllers` 配下のコンピューターオブジェクトの `E3514235-.../<GUID>/<forest>` SPN の双方に現れています。CNAME・SPN・構成 NC の `crossRef` はそれぞれ別の NC に属するため、事前公開の確認も各 NC で個別に進めます。

<a id="ch28-per-dc-cutover" name="ch28-per-dc-cutover"></a>

### 3.4 各 DC での準備確認と実行

前提：[2.4 Rendom による名前変更の流れ](#ch28-rendom-phases)

事前公開が行き渡ると、Rendom は各 DC に個別に連絡し、まず準備を確かめさせ（`/prepare`）、次にデータベースを更新させます（`/execute`）。名前が実際に変わるのは、`/execute` で各 DC が自分のデータベースを書き換えたときです。

<a id="ch28-per-dc-cutover-a649d2a" name="ch28-per-dc-cutover-a649d2a"></a>

#### 3.4.1 /prepare の検査と Prepared への遷移

歴史的な準備段階（`/prepare`）では、各 DC が、正しい更新指示を受け取ったこと、必要な信頼、事前公開した SPN、名前の衝突、実行者の権限（Partitions コンテナーの `msDS-UpdateScript` 属性への書き込み権限）などを確認します。これは各 DC のローカルディレクトリが更新に適した状態かを確かめる読み取りトランザクションです[[2]](#ch28-ref-2)。

`/prepare` は、内部用の特別な RPC を、制御端末のリソースの範囲で高い並列度で各 DC へ送って検証を要求します。要求・応答には署名と暗号化（sealing）による完全性・機密性の保護を用います。DC は認可を検査し、署名を検証して、Test をローカル DB で実行します[[2]](#ch28-ref-2)。

認可の検査は、実行者が Partitions コンテナーの `msDS-UpdateScript` 属性への書き込み権限を持つかを確かめます。旧手順書は Enterprise Admins の資格情報を求めました[[11]](#ch28-ref-11)[[13]](#ch28-ref-13)。そのため、DC に ping できることや、制御端末へローカル管理者でログオンしていることは、この検査に合格する条件になりません。認可の可否は、制御端末への到達性ではなく、実行者の権限で決まります。

Test が確かめるのは、正しい `msDS-UpdateScript` が届いていること、新しい構造に必要な信頼、全 DC の事前公開した SPN、スクリプト作成後の管理ミスによる名前の衝突です[[2]](#ch28-ref-2)。たとえば、新しい構造に必要な信頼を誤って削除した場合や、ある信頼先ドメインの新しい名前と同じ sAMAccountName のコンピューターアカウントを作り、ドメイン間信頼アカウントと名前が衝突した場合に、Test が失敗します。

Test 自体はディレクトリを変更しませんが、その前の `/upload` で、構成の凍結と別名の公開がすでに行われています。

到達・認可・署名・Test が成功した DC は Initial から Prepared へ移行します。到達できない、または検証に失敗した DC は、エラーの内容を記録したまま Initial に残ります（回復不能な Error の条件は[3.4.7節](#ch28-per-dc-cutover-fdd6ea3)）。

再試行は該当 DC に対して前提を直した後に行います。状態ファイルだけを書き換えて Prepared にしても、DC ローカルの指示や必要 SPN が届いたことにはなりません。このような書き換えは、次の段階の再検証で再び失敗するだけでなく、部分的な更新の状態も複雑にします。

<a id="ch28-per-dc-cutover-0f33f2d" name="ch28-per-dc-cutover-0f33f2d"></a>

#### 3.4.2 /execute と単一ユーザーモード

実行段階（`/execute`）では、各 DC がローカルのディレクトリを更新するため、single-user mode と呼ばれる特別なモードと更新トランザクションを用います。正式名と別名を切り替え、名前に依存する値を更新して、再起動を含む段階へ移ります[[2]](#ch28-ref-2)。各 DC がデータベースを更新して再起動する間、フォレストのサービスは短時間止まります。その時間は DC の数に比例します。それより前の段階では、フォレストのサービスは止まりません[[2]](#ch28-ref-2)。

`/execute` は、状態ファイルで全 DC が Prepared であることを確認し（そうでなければエラーで止まります）、各 DC へ Action 実行を RPC で求めます。高い並列性で RPC を送っていても、全 DC が完全に同時の一瞬で更新するという保証ではありません。

DC は実行前に Test を再度確認します。`/prepare` 成功後に状態が変わっていれば Action を進められない場合があります。このため、事前確認から本処理までの間も、DC の状態が前提を満たし続けている必要があります。

single-user mode（単一ユーザーモード）に入ると、Action を実行する各 DC のディレクトリサービスは外部要求をすべて遮断します。具体的には、LDAP、Messaging Application Programming Interface（MAPI）、複製、セキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）、Kerberos、その他のディレクトリサービスの RPC を拒否します。この間はディレクトリサービス自身だけが、単一のスレッドでローカルのデータベースを読み書きします。名前変更の更新は内部のデータ構造を無効にするため、更新後に DC は再起動し、内部のデータ構造を整った状態へ作り直します[[2]](#ch28-ref-2)。

single-user mode は、名前変更の Action のための、ディレクトリサービスの内部モードです。Windows のセーフモードや[ディレクトリサービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）とは別のもので、管理者が操作して入るものでも、[Local Security Authority Subsystem Service](../GLOSSARY.md#term-lsass)（LSASS）の内部状態を手動で作る手順でもありません。

`/prepare` と `/execute` のそれぞれの段階で、制御端末と各 DC がどのような検証と処理を行うかを[図28-19](#figure-28-domain-rename-18)に示します。

<a id="figure-28-domain-rename-18" name="figure-28-domain-rename-18"></a>

![図28-19 /prepare と /execute で DC の中で起こること](../images/28-domain-rename-18.png)

**図28-19**　/prepare と /execute で DC の中で起こること

[図28-19](#figure-28-domain-rename-18)のとおり、処理は `/prepare` と `/execute` の2段階で進みます。`/prepare` の要求を受けた DC は、認可・署名・Test を検証し、成功を応答して Prepared になります。続く `/execute` では、DC が Test をもう一度確認してから single-user mode に入り、Action を実行して再起動します。制御端末は、その成功の応答を受け取って初めて、対象 DC の状態を Done に更新します。

<a id="ch28-per-dc-cutover-ae73e15" name="ch28-per-dc-cutover-ae73e15"></a>

#### 3.4.3 DC ごとのトランザクションとフォレスト全体の関係

Action のローカル変更は、1つの [Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）（AD のデータベースエンジン。[第3章 2.6節](03-data-store.md#ch03-transactions)）のトランザクションで実行し、失敗すればその DC の当該トランザクションを巻き戻します。成功ならコミットし、再起動で内部データ構造を新名前空間に合わせて再構築します。

この原子性は各 DC ローカルの範囲にとどまり、DNS、GPO、アプリケーション、全 DC を含むフォレスト全体の一括トランザクションではありません。ある DC がコミットした後に別の DC が失敗しても、成功した DC を旧名へ自動で巻き戻す仕組みは用意されていません。

Rendom のローカル更新トランザクションは、各 DC のディレクトリ変更を適切な単位で行うものであり、全 DC と DNS、GPO、アプリ、メンバー端末を同時にコミットする保証ではありません[[2]](#ch28-ref-2)。このため、各段階での複製と事前公開、制御状態の追跡が必要になります。

名前変更は、各 DC の準備と実行を制御・追跡し、完了を確認する分散処理です。同じ手順をもう一度実行すると、Rendom は必要な状態に達していない DC にだけ連絡します[[2]](#ch28-ref-2)。そのため、1台が失敗したときは、その DC がどの状態か（Prepared のままエラーが記録されたのか、Error になったのか）と、エラーの内容を確認し、原因を直してから再試行してください。全 DC へ同じ指示を送り直す仕組みではありません。

<a id="ch28-per-dc-cutover-a084a02" name="ch28-per-dc-cutover-a084a02"></a>

#### 3.4.4 正式名と別名の入れ替え

ローカル更新では、`crossRef` の `dnsRoot` と `msDS-DnsRootAlias` の値が入れ替わります。新しい名前が正式名の `dnsRoot` になり、旧名が移行用の別名になります。旧名は後処理まで残ります。

データベースの名前更新と、DC のホスト名の変更は別の処理です。そのため、新しい正式なドメイン名の下で、旧ホストの FQDN に到達する期間が生じます。この期間は不整合ではなく、設計の一部で、古い DNS 名を残す必要があるのはこのためです。

<a id="ch28-per-dc-cutover-909ee6f" name="ch28-per-dc-cutover-909ee6f"></a>

#### 3.4.5 Replication Epoch

`msDS-ReplicationEpoch` は、名前変更の更新前後を混在させないための世代として使われます。DC の NTDS Settings オブジェクトにある、複製されない単一値の整数属性で、Action のトランザクションの一部として1 増えます。通常のオブジェクト更新の更新シーケンス番号（USN）や、[Invocation ID](../GLOSSARY.md#term-invocation-id)（[第11章 2.3節](11-replication-model.md#ch11-identifiers)）とは違う役割です[[2]](#ch28-ref-2)[[6]](#ch28-ref-6)。

Replication Epoch が異なる DC 同士では複製 RPC が拒否され、入れ子グループの評価や GC の参照などの相互作用も制限されます。これにより、更新済みの DC と未更新の DC が、名前の違う構造のまま複雑なディレクトリ処理を実行することを防ぎます。

値だけを手動でそろえても、その DC の crossRef、DN、信頼の更新（Action の本体）は行われないので、名前変更は完了しません。

更新済みの DC と未更新の DC の間で Replication Epoch の不一致が複製を遮断する仕組みを[図28-20](#figure-28-domain-rename-19)に示します。

<a id="figure-28-domain-rename-19" name="figure-28-domain-rename-19"></a>

![図28-20 Replication Epoch が違う DC 同士は複製できない](../images/28-domain-rename-19.png)

**図28-20**　Replication Epoch が違う DC 同士は複製できない

[図28-20](#figure-28-domain-rename-19)のとおり、名前変更を完了した DC は自身の Replication Epoch を1 増やします。一方、更新できなかった DC や旧バックアップから復元された DC には古い名前と古い Epoch が残ります。Epoch が異なる DC 同士では複製 RPC が拒否されるため、古い構成が名前変更後のフォレストへ混入するのを防げます。

Invocation ID は DC のデータベースを識別する値で、バックアップから復元すると変わります[[19]](#ch28-ref-19)。Replication Epoch は、名前変更の前後で DC 同士の複製を許すかどうかを決める値です。DSA GUID（NTDS Settings オブジェクトの `objectGUID`）は、複製の主体としての DC を恒久的に識別します[[2]](#ch28-ref-2)。3つとも GUID や世代に関係して見えますが、役割は別々です。

<a id="ch28-observe-ntdsdsa-repl-epoch-ids" name="ch28-observe-ntdsdsa-repl-epoch-ids"></a>

#### 3.4.6 nTDSDSA の objectGUID・invocationId・msDS-ReplicationEpoch の表示

各 DC の `nTDSDSA` オブジェクトにある `objectGUID`（DSA GUID）、`invocationId`、名前変更の世代を表す `msDS-ReplicationEpoch` は、次のコマンドで並べて表示できます。`invocationId` を GUID 文字列で読みたい場合は、`@{ n = 'invocationId'; e = { [guid]$_.invocationId } }` を指定します。

```powershell
Get-ADObject (Get-ADRootDSE).dsServiceName -Properties objectGUID, invocationId, msDS-ReplicationEpoch |
    Format-List Name, objectGUID, invocationId, msDS-ReplicationEpoch
```

<a id="ch28-screen-verify-23-11" name="ch28-screen-verify-23-11"></a>

![画面28-9 子ドメイン DC の nTDSDSA オブジェクト属性（objectGUID・invocationId・msDS-ReplicationEpoch）](../images/captures/VERIFY-28-11.png)

**画面28-9**　子ドメイン DC の nTDSDSA オブジェクト属性（objectGUID・invocationId・msDS-ReplicationEpoch）

[画面28-9](#ch28-screen-verify-23-11)では、名前変更を一度も実行していない DC のため `msDS-ReplicationEpoch` が空（未設定＝エポック `0` 相当）である一方、`objectGUID`（DSA の恒久識別子）と `invocationId`（画面では 16バイト配列として表示）にはそれぞれ値が入っています。バックアップ復元で変わる `invocationId` と、NC Rename のローカル Action で `+1` される非複製属性 `msDS-ReplicationEpoch` は別々の属性です[[6]](#ch28-ref-6)。

| `msDS-ReplicationEpoch` の状態 | DC 間の複製と相互作用 | 該当する場面 |
| --- | --- | --- |
| 全 DC で同じ値（通常時は未設定／`0`） | 通常どおり複製 RPC・GC 検索が成立する | 通常の運用時、または全 DC が名前変更を完了した後 |
| DC ごとに値が食い違う（例：`0` と `1`） | 複製 RPC や入れ子グループ評価が拒否される | `/execute` で一部 DC だけ更新済み、または旧バックアップから 1台だけ戻した場合 |

<a id="ch28-per-dc-cutover-fdd6ea3" name="ch28-per-dc-cutover-fdd6ea3"></a>

#### 3.4.7 Done の意味と更新できなかった DC

旧手順の各 DC の状態は、途中の状態である Initial・Prepared と、最終状態である Done・Error の4つに分かれます。`/prepare` で到達できない、または事前検査に通らなかった DC はエラーを記録したまま Initial に、`/execute` で到達できない、または再検証に失敗した DC はエラーを記録したまま Prepared にとどまり、原因を除いたあとに再実行できます[[2]](#ch28-ref-2)。Error へ進むのは `/execute` で回復できないと判断された失敗に限られます。Action のコミットと再起動を完了した DC は Done になりますが、Rendom は DC から成功の応答を受け取ったときだけ状態を進めるため、要求を送っただけでは Done になりません[[2]](#ch28-ref-2)。

更新を終えられなかった DC には古い名前と Replication Epoch が残り、起動しても更新済みの DC と複製できません（[3.4.5節](#ch28-per-dc-cutover-909ee6f)）。フォレストの名前変更を完了とするには Done の DC だけが稼働している必要があり、当時の手順で未完了 DC や Error の DC の降格またはサービスからの切り離しが求められたのは、この不整合が残るからです[[2]](#ch28-ref-2)。停止中の DC や災害対策サイト、旧バックアップからの復元も含め、再試行・回復・廃止の判断には、その DC の名前、複製関係、資格情報、バックアップの世代を確認し、対象バージョンでサポートされる手順に従う必要があります。

状態ファイルの Done が示すのは、その DC が更新をコミットして再起動したことだけです[[2]](#ch28-ref-2)。次の作業は Done に含まれず、別に行います。

- GPO のリンク：後で Gpfixup で直す[[2]](#ch28-ref-2)
- 外部信頼：作り直す[[12]](#ch28-ref-12)
- メンバーコンピューター：2回再起動する[[2]](#ch28-ref-2)
- 古い名前：`/clean` まで残る[[2]](#ch28-ref-2)

業務が戻ったと言えるのは、これらと、全 DC の実際の名前情報、複製、DC Locator、新旧の SPN、SYSVOL、利用者・サービスの接続を確かめた後です。`Done` が示すのは制御状態です。業務の回復は、上の確認を終えて初めて言えます。

<a id="ch28-post-rename-fixup" name="ch28-post-rename-fixup"></a>

### 3.5 実行後の後処理

前提：[2.4 Rendom による名前変更の流れ](#ch28-rendom-phases)、[2.5 名前に依存する周辺の構成](#ch28-name-dependencies)

全 DC が `/execute` を終えても、名前変更は終わっていません。凍結の解除、外部信頼の作り直し、GPO の参照の修復、メンバーコンピューターの再起動、古い名前の整理が残っており、それぞれが別の完了条件を持ちます。

<a id="ch28-post-rename-fixup-e0f9675" name="ch28-post-rename-fixup-e0f9675"></a>

#### 3.5.1 凍結の解除と後処理の順序

旧手順書では、凍結を解く `rendom /end`（`msDS-UpdateScript` を削除する）を、全 DC で実行を終えた直後に行います。その後に外部信頼の作り直し、GPO の修復、メンバーの再起動が続きます。古い名前を消す `rendom /clean`（`msDS-DnsRootAlias` を消し、Netlogon が古い名前の DNS レコードの登録を解く）は、これらを終えた後に行います[[2]](#ch28-ref-2)[[11]](#ch28-ref-11)[[13]](#ch28-ref-13)。つまり凍結の解除と古い名前の削除のあいだには、いくつもの段階があります。凍結が解けたことは、古い名前に依存するものがなくなったことを意味しません。内部状態の終了、DNS や SPN の整理、製品設定の切り替え、証明書の長期参照は、それぞれ別の完了条件となります。

<a id="ch28-post-rename-fixup-a257538" name="ch28-post-rename-fixup-a257538"></a>

#### 3.5.2 Gpfixup による GPO の参照の修復

ドメイン DNS 名が変わると、サイト・ドメイン・OU の `gpLink` に含まれる GPO の DN 参照と、GPO の `gPCFileSysPath` に含まれる SYSVOL UNC の名前が古くなります（[第42章 3.1節](42-core-group-policy.md#ch42-gpc-links)）[[2]](#ch28-ref-2)。GPO の GUID が保持されても、名前を含む参照が有効なままとは限りません。

サイト、ドメイン、OU にある gpLink は GPO オブジェクトを DN で参照します。GPO の GUID が保持されても、参照先 DN のドメイン部分が旧名なら現在のオブジェクト位置を指せません。これが名前空間更新と GPO リンク修復を別段階にする理由です。

gPCFileSysPath は SYSVOL 上のファイル側へ至る UNC で、LDAP の GPO DN とは別の名前表現です。AD 内のリンクが新名でも、UNC が旧名で到達できないとファイルを読めません。AD 複製と SYSVOL ファイル複製の両方の収束を確かめます。

Gpfixup は、ドメイン名変更後の GPO と GPO リンクに含まれる名前の参照を修復するコマンドです。利用には Group Policy Management の機能が必要です。既定では GPO のリンク、SYSVOL パス、ソフトウェアのインストール情報が対象で、`/sionly` を指定するとソフトウェアのインストール情報だけを直します。DNS 名の旧新ペア（`/olddns`・`/newdns`）、NetBIOS 名の旧新ペア（`/oldnb`・`/newnb`）、新しい名前のドメインの書き込み可能なレプリカを持つ DC（`/dc`）を指定します[[3]](#ch28-ref-3)。歴史的な手順では、名前を変えたドメインごとに、次の名前変更より前に1回実行しました[[2]](#ch28-ref-2)。

ただし Gpfixup は、すべての GPO 設定値を意味に従って書き換える汎用ツールではなく、対象は `gpLink`、`gPCFileSysPath`、およびソフトウェアのインストール情報に限られます[[2]](#ch28-ref-2)[[3]](#ch28-ref-3)。スクリプトの中の文字列や UNC パス、[管理用テンプレート](../GLOSSARY.md#term-admx-adml)の値、アプリケーション独自の設定は対象外であり、古い名前のまま残り得ます。さらに Gpfixup が自動修復するのはリンクと GPO が同じドメインにある参照だけであり、別のドメインのリンクから名前を変えたドメインの GPO を指す参照は古いリンクを削除して作り直す必要があります[[2]](#ch28-ref-2)[[3]](#ch28-ref-3)。したがって Gpfixup が成功しても、それだけで全アプリケーションの整合が取れたとは判断できません。

GPO は AD 内のオブジェクトと SYSVOL 内のファイルの組です。どちらか一方だけの名前が正しくても、リンク、アクセス許可、ファイルパス、ソフトウェア配布の情報が食い違えば適用が失敗します。更新後に複製が収束し、クライアントで実際にポリシーが適用されたかを見て判断します。

Gpfixup が自動修復する参照の範囲と、対象外のまま残る設定を[図28-21](#figure-28-domain-rename-20)に示します。

<a id="figure-28-domain-rename-20" name="figure-28-domain-rename-20"></a>

![図28-21 Gpfixup が直すものと直さないもの](../images/28-domain-rename-20.png)

**図28-21**　Gpfixup が直すものと直さないもの

[図28-21](#figure-28-domain-rename-20)が表すのは、GPO を構成する AD オブジェクトと SYSVOL ファイルのうち Gpfixup が修復する範囲です。Gpfixup が修復するのはリンク元から GPO オブジェクトを指す `gpLink`、そこから SYSVOL を指す `gPCFileSysPath`、およびソフトウェアのインストール情報です。一方、Gpfixup の修復対象に含まれないポリシー内部の設定や参照は古い名前のまま残り得ます。また、別のドメインのリンクから指している参照については、古いリンクを削除して作り直す必要があります。

ポリシー適用試験はリンク順序、継承、セキュリティフィルター、対象ユーザー・端末、SYSVOL 到達と実設定を確認します。Gpfixup の終了結果だけで、利用者に必要なポリシーがすべて現在状態として適用されたことにはなりません。

<a id="ch28-observe-gplink-gpfixup" name="ch28-observe-gplink-gpfixup"></a>

#### 3.5.3 gPLink・gPCFileSysPath の参照形式と gpfixup オプションの表示

次のコマンドで、ドメインオブジェクトの `gPLink` が DN 形式（`LDAP://CN=...`）で書かれていること、`groupPolicyContainer` の `gPCFileSysPath` が DNS 名を含む UNC 形式（`\\<domain>\SysVol\...`）で書かれていること、`gpfixup /?` のオプションを表示できます。

```powershell
$domDN = (Get-ADRootDSE).defaultNamingContext
Get-ADObject $domDN -Properties gPLink | Select-Object -ExpandProperty gPLink
Get-ADObject -SearchBase "CN=Policies,CN=System,$domDN" -SearchScope OneLevel `
    -LDAPFilter '(objectClass=groupPolicyContainer)' -Properties displayName, gPCFileSysPath |
    Select-Object -First 6 displayName, gPCFileSysPath | Format-Table -AutoSize
gpfixup /? | Select-Object -First 22
```

<a id="ch28-screen-verify-23-08" name="ch28-screen-verify-23-08"></a>

![画面28-10 gPLink の DN 形式・gPCFileSysPath の UNC 形式と gpfixup /?のオプション](../images/captures/VERIFY-28-08.png)

**画面28-10**　gPLink の DN 形式・gPCFileSysPath の UNC 形式と gpfixup /?のオプション

[画面28-10](#ch28-screen-verify-23-08)では、`gPLink` がドメイン DN を含む `LDAP://CN={GUID},CN=Policies,...` 形式で書かれているのに対し、`gPCFileSysPath` にはドメインの DNS 名を含む UNC パスが入っています。末尾の `gpfixup /?` では `/olddns`・`/newdns`・`/oldnb`・`/newnb`・`/dc`・`/sionly` の各オプションが確認できます。

<a id="ch28-post-rename-fixup-b42b036" name="ch28-post-rename-fixup-b42b036"></a>

#### 3.5.4 メンバーコンピューターの再起動と切断されていた端末

長期間切断されたノート PC や待機環境には、DC 側の更新後も古い名前が残ることがあります。当時の手順では、全 DC の更新後にメンバーを2回再起動し、Windows NT 4.0 では参加し直しました[[2]](#ch28-ref-2)。現行の Windows や、クラウド参加・ハイブリッドの構成で、同じ回数の再起動で情報が更新されるとは限りません。

名前依存を持つ端末証明書、SPN を使うローカルサービス、管理エージェント、VPN、DNS の配布設定などを端末の更新完了条件に含めます。DC 状態ファイルに Done が並んだことは、端末全台の更新を確認した記録ではありません。

<a id="ch28-post-rename-fixup-0737ef6" name="ch28-post-rename-fixup-0737ef6"></a>

#### 3.5.5 古い名前を残す期間と整理

移行期間の旧名は、残る端末、チケット、DNS キャッシュ、サービス設定、証明書・CRL、外部信頼の参照などを支える場合があります。全 DC の名前変更完了直後に旧 DNS ゾーンや SPN をすべて削除すると、内部更新に含まれない依存が突然失われます。

`rendom /clean` は、名前付けマスター側の `msDS-DnsRootAlias` の旧名を除去します。その除去が構成 NC で伝播すると、各 DC の Netlogon が旧名の DC Locator の広告と、複製用の旧 GUID CNAME の登録を解除します[[2]](#ch28-ref-2)。単に管理者が DNS ゾーンを先に消す操作とは違います。

`/end` と `/clean` が終えるのは AD の中の状態だけで、古い DNS 名やアプリケーションの名前が使われなくなる時期とは一致しません。旧手順書では、`/end` は実行の直後に、`/clean` はメンバーの再起動の後に行います[[11]](#ch28-ref-11)[[13]](#ch28-ref-13)。どちらも AD の中の状態を終えるだけで、外部の依存がその時点で消える保証はありません。

DNS キャッシュの TTL、ドメインの旧名の別名、SPN の旧名、Kerberos チケット、メンバーの保存ドメイン情報、発行済み証明書の URL は、異なる寿命を持ちます。DNS キャッシュは TTL、別名は `/clean` まで、チケットは有効期間、証明書の URL は証明書の有効期間で、それぞれ決まります[[2]](#ch28-ref-2)。名前変更の後処理を「最大 TTL だけ待って全削除」で決めると、長期切断端末・サービス・証明書の依存を失います。

新名 SRV の所有者が新名でも、対象は旧 DC ホスト名である期間があります。旧ゾーン削除は旧ドメイン SRV だけでなくその対象の A/AAAA や NS の到達性を失う可能性があります。別名の広告を解除するのは、旧ホスト名を使う必要がなくなってからです。

SPN を旧名から新名へ整理するときは、サービスの実行アカウント、必要な複製用 SPN、クライアントによるチケットの再取得への影響も確かめてください。DNS が新名を返しても、その新名の SPN の所有アカウントを KDC が見つけられるとは限りません。

フォレストルートを変更すると、子ドメインだけを変更するときと違い、GC を探す名前、DSA GUID CNAME、複製の認証名にまで影響が及ぶので、同じ1つのゾーンの修正では済みません。確かめる箇所も、各ドメイン、構成、スキーマ、アプリ NC、各権威 DNS、GC、サービス資格情報に分かれます。

長期切断端末、退避バックアップ、災害対策サイト、停止中サービス、海外拠点などは普段の接続試験で見えにくいです。復旧時に旧名で戻ってくる構成をどう扱うかも設計します。旧名を残す期間は単なる TTL の倍数では決められず、業務と復旧のライフサイクルから判断します。

<a id="ch28-nc-rename-specification" name="ch28-nc-rename-specification"></a>

### 3.6 MS-ADTS の NC Rename との対応

前提：[2.3 変わる識別と変わらない識別](#ch28-names-and-identities)、[2.4 Rendom による名前変更の流れ](#ch28-rendom-phases)

ディレクトリサービスのプロトコル仕様（MS-ADTS）には、NC Rename の抽象的な検証と書き換え手順が定義されています[[7]](#ch28-ref-7)[[8]](#ch28-ref-8)。ただし、プロトコル仕様が存在すること自体は、Windows Server 2025 での製品サポートを意味しません。

<a id="ch28-nc-rename-specification-5606efd" name="ch28-nc-rename-specification-5606efd"></a>

#### 3.6.1 公開仕様と旧実装の違い

NC Rename の変更処理（Process Changes）では、列挙された書き換えの実行順序は固定されておらず、一部の変更は複製メタデータを更新せずに各 DC のローカルへ適用されます[[8]](#ch28-ref-8)（処理が途中で失敗した際の状態と旧実装の ESE 原子トランザクションとの違いは[3.7.2節](#ch28-partial-failure-recovery-bbd3fbb)）。

NC Rename は、NC の識別、crossRef、信頼、Replication Epoch を同時に扱い、変更の多くは複製のメタデータを更新しない特別な扱いをします[[8]](#ch28-ref-8)。一方、LDAP の ModifyDN は、通常の複製のメタデータを伴う1 オブジェクトの名前変更です。何回連続して実行しても、NC Rename や Rendom と同じ処理にはならず、OU 名の変更や DN 文字列の置換とも別のものです。

NC Rename が検証する条件（[3.6.2節](#ch28-nc-rename-specification-19a0984)）と書き換える対象（[3.6.3節](#ch28-nc-rename-specification-a19c252)）の対応を[図28-22](#figure-28-domain-rename-21)に示します。

<a id="figure-28-domain-rename-21" name="figure-28-domain-rename-21"></a>

![図28-22 NC Rename が検証する条件と書き換える対象](../images/28-domain-rename-21.png)

**図28-22**　NC Rename が検証する条件と書き換える対象

[図28-22](#figure-28-domain-rename-21)のように、NC Rename はまず4つの前提条件を検証し、すべてを満たしたときに4つの対象を書き換えます。この書き換えの多くは複製のメタデータを更新せず、各 DC がローカルで適用する点が通常のディレクトリ変更と異なります。

<a id="ch28-nc-rename-specification-19a0984" name="ch28-nc-rename-specification-19a0984"></a>
<a id="ch28-nc-rename-specification-382a46a" name="ch28-nc-rename-specification-382a46a"></a>
<a id="ch28-nc-rename-specification-afd1d63" name="ch28-nc-rename-specification-afd1d63"></a>
<a id="ch28-nc-rename-specification-ba547fe" name="ch28-nc-rename-specification-ba547fe"></a>
<a id="ch28-nc-rename-specification-d6c8c42" name="ch28-nc-rename-specification-d6c8c42"></a>

#### 3.6.2 NC Rename が検証する条件

MS-ADTS の NC Rename Verify Conditions[[7]](#ch28-ref-7) は、各 DC がローカル更新（Action）を始める前に満たしているべき前提を次の 4項目で定義しています。

| 項目 | 検証する内容 | 本章の対応する節 |
| --- | --- | --- |
| 構成 NC と現在の世代 | 構成 NC の GUID がその DC で書き込み可能なオブジェクトを指すこと、現在の Replication Epoch が目標の新世代と異なること[[7]](#ch28-ref-7)。ドメイン名・NC GUID・`crossRef` GUID は別々の識別として照合する | [3.2.4節](#ch28-observe-partitions-guids)、[3.4.5節](#ch28-per-dc-cutover-909ee6f) |
| NC の数と `crossRef` | 記述したドメイン `crossRef` の数と現在の Partitions 内の数、アプリ NC の `crossRef` GUID と現在 DN、各ドメインの `nCName` と既存 DN、および新しいフラット名（NetBIOS 名）を CN とする `crossRef` が未存在であること[[7]](#ch28-ref-7)（[画面28-5b](#ch28-screen-verify-23-02-b)のとおりドメイン `crossRef` の CN は NetBIOS 名） | [3.2.2節](#ch28-rename-instructions-794cfd4)、[3.2.5節](#ch28-rename-instructions-8408ccb) |
| サーバーと SPN | サーバー記述の GUID が対象オブジェクトを指し、事前公開した必要 SPN が対象の `servicePrincipalName` に存在すること[[7]](#ch28-ref-7)。DNS に別名を加えるだけでは KDC が新 SPN の所有先を見つけられない | [3.3.4節](#ch28-dns-and-spn-publication-7187017)、[3.3.5節](#ch28-dns-and-spn-publication-9ea576c) |
| TDO と信頼アカウント | TDO の GUID・`securityIdentifier`（SID）・新相手 DNS 名の未衝突および `CN=System` 配下の `trustedDomain` の数、信頼アカウントの GUID・`sAMAccountName` が現在の信頼アカウント名（`<フラット名>$`）と一致すること・新名前の未衝突[[7]](#ch28-ref-7) | [3.1.6節](#ch28-observe-tdo-trust-acct)、[3.4.1節](#ch28-per-dc-cutover-a649d2a) |

公開仕様は検証失敗時に状態を変更しないことを示していますが、エラー番号そのものが全実装で一貫して同じ意味を持つ保証はしていません[[7]](#ch28-ref-7)。未知の番号だけを推測して自動継続を決めるのではなく、対象状態と実装のログ・サポート手順を確認します。

<a id="ch28-nc-rename-specification-a19c252" name="ch28-nc-rename-specification-a19c252"></a>
<a id="ch28-nc-rename-specification-cc5be75" name="ch28-nc-rename-specification-cc5be75"></a>
<a id="ch28-nc-rename-specification-0f1ee16" name="ch28-nc-rename-specification-0f1ee16"></a>
<a id="ch28-nc-rename-specification-f0d80bc" name="ch28-nc-rename-specification-f0d80bc"></a>
<a id="ch28-nc-rename-specification-98d5f62" name="ch28-nc-rename-specification-98d5f62"></a>
<a id="ch28-nc-rename-specification-0a7dae4" name="ch28-nc-rename-specification-0a7dae4"></a>

#### 3.6.3 NC Rename が書き換える対象

検証に通った後、MS-ADTS の NC Rename Process Changes[[8]](#ch28-ref-8) が各 DC のローカルトランザクションで書き換える対象と複製メタデータの扱いは、次のとおりです。

| 対象 | 書き換える主な内容 | 複製メタデータを更新するか | 本章の対応する節 |
| --- | --- | --- | --- |
| ルートとアプリケーション NC | GUID で識別したルートドメイン・アプリ NC へ新しい DN を適用し、`CN=Enterprise Configuration`・`CN=Enterprise Schema` の `dnsRoot` を新ルート DNS 名へ更新（[画面28-5b](#ch28-screen-verify-23-02-b)で両者の `dnsRoot` がフォレストルートの DNS 名を持っていたことを確認できる）[[8]](#ch28-ref-8) | 構成・スキーマの `crossRef` の `dnsRoot` は更新する（複製される）。ローカルの DN 書き換えの多くは更新しない[[8]](#ch28-ref-8) | [3.2.2節](#ch28-rename-instructions-794cfd4)、[3.2.3節](#ch28-screen-verify-23-02-a-section) |
| ドメインの `crossRef` | ルート・別ツリールート・非ルートドメインの別に応じ、[相対識別名](../GLOSSARY.md#term-rdn)（RDN）、`dnsRoot`、NetBIOS 名、旧 DNS 別名、`trustParent`、`rootTrust` を更新[[8]](#ch28-ref-8) | 多くは更新せず各 DC がローカル適用[[8]](#ch28-ref-8) | [3.1.2節](#ch28-rename-prerequisites-1b4514e)、[3.4.4節](#ch28-per-dc-cutover-a084a02) |
| TDO と信頼アカウント | 書き込み可能な対象ドメイン NC を保持する DC で、TDO の RDN・`flatName`・`trustPartner` と信頼アカウントの RDN・`sAMAccountName` を新相手名へ更新[[8]](#ch28-ref-8) | 更新する（通常の複製で伝播）[[8]](#ch28-ref-8) | [3.1.6節](#ch28-observe-tdo-trust-acct) |
| 新しい Replication Epoch | 対象 DC の NTDS Settings（`nTDSDSA`）の `msDS-ReplicationEpoch` を新世代へ更新[[8]](#ch28-ref-8) | 非複製属性（各 DC がローカルで進める）[[6]](#ch28-ref-6) | [3.4.5節](#ch28-per-dc-cutover-909ee6f)、[3.4.6節](#ch28-observe-ntdsdsa-repl-epoch-ids) |

GUID を維持して DN だけを変えるのは、元の NC の恒久的な識別を保ったまま、名前空間の中の位置を変えるためです。したがって、「`dnsRoot` と NetBIOS だけを文字列置換する」方法では、親子・ツリールートの関係を表す属性がそろいません。ドメインの GUID ごとに、`trustParent` や `rootTrust` などの関係を読み、名前の一覧と信頼の関係が同じ目標を指していることを確かめる必要があります。

名前変更は、ある DC の名前変更を、通常の複製ですべての DC へ伝えて済ませる方式ではありません。事前に配った指示を各 DC がローカルで適用する部分と、その後の通常の複製で収束する部分は、別のデータです[[8]](#ch28-ref-8)。また、全 DC が同じ名前変更を終えても、全 DC が全ドメインの全属性を持つわけではありません。DC ごとに保持する NC（自ドメインの書き込み可能 NC、GC の他ドメイン部分 NC、アプリ NC）が異なるため、構成の `crossRef` を更新する処理、自ドメインのセキュリティプリンシパルと信頼の更新、フォレスト全体の SPN 探索と DNS レコードの到達は、別々に確かめます。GC が持つ部分データと、ドメインの完全データも別のものです。停止した DC がアプリ NC の最後の保持先だった場合の扱いや、未完了 DC・失敗時の回復は[3.4.5節](#ch28-per-dc-cutover-909ee6f)・[3.7.2節](#ch28-partial-failure-recovery-bbd3fbb)で整理しています。

<a id="ch28-partial-failure-recovery" name="ch28-partial-failure-recovery"></a>

### 3.7 失敗したときの状態と回復

前提：[2.2 現行サポートの境界](#ch28-support-boundary)、[2.4 Rendom による名前変更の流れ](#ch28-rendom-phases)

名前変更は多くの段階を経るので、どの段階で失敗したかによって、残る状態も、取ってはいけない行動も変わります。

<a id="ch28-partial-failure-recovery-5d3c15f" name="ch28-partial-failure-recovery-5d3c15f"></a>

#### 3.7.1 段階ごとの失敗と危険な判断

旧手順の段階ごとに、失敗したときに典型的に見える状態と、そこで取りがちな危険な判断を次に整理します。ディレクトリの状態を確かめずに表面の結果だけで先へ進む点が共通する落とし穴です。

|失敗段階|典型的な状態|危険な判断|
|---|---|---|
|目標定義|名前・親子関係・信頼条件が不整合|検証を飛ばして LDAP で直接変更|
|`/upload`|名前付けマスターへ到達不能、権限不足|別 DC へ属性を強制書き込み|
|事前複製|新 DNS/SPN が一部サイトへ未到達|少数成功で全体の準備完了|
|`/prepare`|指示・信頼・SPN・名前衝突の問題|状態ファイルだけ編集して Prepared 扱い|
|`/execute`|一部 DC が旧状態または Error|全体が原子的に元へ戻ると期待|
|後処理|GPO・アプリ・端末・証明書の旧参照|Gpfixup 成功で業務完了と宣言|
|旧名削除|切断端末や長期 URL が失敗|TTL 経過だけで全依存消滅と判断|

<a id="ch28-partial-failure-recovery-bbd3fbb" name="ch28-partial-failure-recovery-bbd3fbb"></a>

#### 3.7.2 失敗した状態から推測できないこと

公開の NC Rename Process Changes は、抽象操作の失敗時の変更結果を一律に制約しないことを示します[[8]](#ch28-ref-8)。「失敗時は何も変更せずエラーを返す」という動作は、仕様では実装への推奨にとどまります[[8]](#ch28-ref-8)。旧 Windows の実装は ESE のトランザクションで DC ごとのローカル更新を原子的に行いますが（[3.4.3節](#ch28-per-dc-cutover-ae73e15)）、すべての現在の実装・サポート構成が同じ保証を持つとは限りません。

Error は回復不能と判定された最終状態で、一時的な接続失敗を記録した Initial や Prepared は再試行できる別の状態です（[3.4.7節](#ch28-per-dc-cutover-fdd6ea3)）。Error の文字だけを消して再実行できるようにしても、その DC がどの名前・世代・構造を持つかを確かめたことにはなりません。

新旧の DC が混在する期間の Replication Epoch は、複製や GC などの相互作用を止めるための値で、名前変更の結果そのものではありません。Epoch をそろえても、内部の構造はそろいません。DSA GUID、Invocation ID、NC 名、TDO、crossRef、SPN、ホスト名は別の状態として確認する必要があります。

<a id="ch28-partial-failure-recovery-fd5e143" name="ch28-partial-failure-recovery-fd5e143"></a>

#### 3.7.3 回復の計画

復旧計画は、変更前のフォレストの回復、部分更新の継続、障害 DC の扱い、外部アプリケーションの状態を含む必要があります。名前変更は全 DC のデータベースを個別に更新し、成功した DC の `msDS-ReplicationEpoch` は新しい値になります[[2]](#ch28-ref-2)。1台だけを変更前のバックアップに戻すと、その DC は古い名前と古い世代を持つので、更新済みの DC とは複製できません（[3.4.5節](#ch28-per-dc-cutover-909ee6f)）。そのため戻すなら、フォレスト全体を同じ時点へ戻すことになります（[第27章 2.7節](27-recovery-recycle-bin.md#ch27-forest-recovery)）。フォレスト全体を戻す手順が、対象の OS の版で確かめられないときは、名前変更の後の復旧に必要な現在のサポートが得られず、実施の前提を満たしません。なお、表の「別 DC へ属性を強制書き込み」は、Partitions コンテナーがドメイン名前付けマスターでしか更新できないので、そもそも別の DC では書けません[[2]](#ch28-ref-2)。

変更前のフォレストを回復するか、新しい世代への更新を完了するか、未完了の DC を除いてレプリカを再構築するかは、対象バージョンのサポート条件に従って決めます。1台だけを古いバックアップへ戻して新しい世代に再接続する方法は使えません。古い名前と古い世代のままの DC は、更新済みの DC と複製できないからです（3.4.5節）。Rendom の手順書が対象とする OS は Windows Server 2012 R2 までで、現行の Microsoft アプリケーションは名前変更に対応していません（[2.2節](#ch28-support-boundary)）。

<a id="ch28-reference-values" name="ch28-reference-values"></a>

### 3.8 設定値・既定値・上限の一覧

前提：[2.1 名前変更の目的と代わりの手段](#ch28-rename-alternatives)、[2.2 現行サポートの境界](#ch28-support-boundary)、[2.4 Rendom による名前変更の流れ](#ch28-rendom-phases)、[2.5 名前に依存する周辺の構成](#ch28-name-dependencies)

ドメイン名変更の仕組み・周辺依存・代替手段の確認に関わる主な属性、ファイル、レジストリ値、サポート境界をまとめます。

| 項目 | 格納場所・種別 | 既定値・仕様 | 意味と注意点 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| 現行サポート境界 | Microsoft アプリケーション互換性 | **非サポート**（KB300684） | 単一ラベル名からの改名を含め、現行 Microsoft アプリケーション環境では新しいフォレストへの移行や UPN 変更を検討する[[1]](#ch28-ref-1) | [4.2節](#ch28-observe-rename-alternatives) |
| `UPNSuffixes` | `CN=Partitions,CN=Configuration,...`（多値文字列） | 既定は空（`{}`） | ドメイン名や SID を変えずに追加サインインサフィックスを公開する代替手段[[4]](#ch28-ref-4) | [4.2.1節](#ch28-screen-verify-23-01-a-section) |
| `msDS-UpdateScript` | `CN=Partitions,CN=Configuration,...`（単一値文字列） | 通常時は未設定 | `rendom /upload` で書き込まれ構成凍結を開始。`rendom /end` で削除されて凍結解除[[2]](#ch28-ref-2)[[13]](#ch28-ref-13) | [3.2.3節](#ch28-screen-verify-23-02-a-section)、[3.2.4節](#ch28-observe-partitions-guids) |
| `msDS-DnsRootAlias` | 各ドメイン `crossRef`（単一値文字列） | 通常時は未設定 | `/upload` で新 DNS 名が入り、`/execute` で `dnsRoot` と入れ替わり、`/clean` で削除される移行用別名[[2]](#ch28-ref-2) | [3.2.3節](#ch28-screen-verify-23-02-a-section)、[3.2.4節](#ch28-observe-partitions-guids) |
| `msDS-ReplicationEpoch` | 各 DC `nTDSDSA`（非複製・単一値整数） | 通常時は未設定（`0` 相当） | `/execute` のローカルトランザクションで `+1` され、未更新 DC や旧バックアップ復元 DC との複製を遮断[[2]](#ch28-ref-2)[[6]](#ch28-ref-6) | [3.4.6節](#ch28-observe-ntdsdsa-repl-epoch-ids) |
| `trustParent` / `rootTrust` | 各ドメイン `crossRef`（DN 参照） | 子ドメインは `trustParent`、別ツリールートは `rootTrust` | ドメイン階層再配置時は事前に双方向ショートカット信頼が必要[[2]](#ch28-ref-2)[[15]](#ch28-ref-15)[[16]](#ch28-ref-16) | [3.2.3節](#ch28-screen-verify-23-02-a-section) |
| `SyncDomainWithMembership` | メンバー端末 `HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters`（`REG_DWORD`） | 既定 `1`（追随有効） | GPO（`SOFTWARE\Policies\Microsoft\System\DNSClient`）で固定されていない場合にプライマリ DNS サフィックスを追随[[2]](#ch28-ref-2)[[18]](#ch28-ref-18) | [3.1.9節](#ch28-observe-dns-suffix-sync) |
| `msDS-AllowedDNSSuffixes` | ドメイン NC 先頭オブジェクト（多値文字列） | 既定は空（`{}`＝ドメイン自身の `DNSRoot` のみ許可） | メンバーコンピューターが `dNSHostName` などに自己登録できる追加 DNS サフィックスの許可リスト[[17]](#ch28-ref-17) | [3.1.10節](#ch28-observe-allowed-dns-suffixes) |
| `gpfixup` の修復範囲 | [グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）付属のコマンドラインツール | 同一ドメイン内の `gPLink`・`gPCFileSysPath`・ソフトウェア配布情報 | スクリプト内の UNC、ADMX 設定値、他ドメインからの GPO リンク、証明書 URL、外部アプリ設定は対象外[[2]](#ch28-ref-2)[[3]](#ch28-ref-3) | [3.5.3節](#ch28-observe-gplink-gpfixup) |
| `Domainlist.xml` / `DClist.xml` | 制御端末の作業フォルダー（XML） | `DClist.xml` の状態は `Initial` / `Prepared` / `Done` / `Error` | `/list` で出力、`/showforest` で表示確認（ディレクトリ未変更）[[2]](#ch28-ref-2) | [4.3節](#ch28-observe-rendom-list-showforest) |
| 複製用 CNAME と複製用 SPN | `ForestDnsZones`（`<DSA-GUID>._msdcs.<Forest>`）と DC の `servicePrincipalName` | RPC GUID `E3514235-4B06-11D1-AB04-00C04FC2DCD2/<DSA-GUID>/<Forest>` | フォレストルート改名時は全権威 DNS・全 GC への事前公開が必須[[2]](#ch28-ref-2) | [3.3.6節](#ch28-observe-cname-spn-ncs) |
| TDO とドメイン間信頼アカウント | `CN=System` の `trustedDomain` と `userAccountControl` `0x800`（`2048`） | 信頼アカウント名は `<相手フラット名>$` | NC Rename の検証・改名対象。外部信頼・[フォレスト信頼](../GLOSSARY.md#term-forest-trust)は `/end` 後に再作成[[7]](#ch28-ref-7)[[8]](#ch28-ref-8)[[12]](#ch28-ref-12) | [3.1.6節](#ch28-observe-tdo-trust-acct) |
| 既発行証明書の AIA / CDP URI | CA 設定および発行済み X.509 拡張 | 画面28-1b の証明書は、CDP・AIA とも構成 NC の DN を含む `ldap:///` URI だけを持つ | 署名済み拡張は自動更新されないため HTTP URI 併用や再発行設計が必要[[2]](#ch28-ref-2)[[10]](#ch28-ref-10) | [2.5.7節](#ch28-observe-ca-aia-cdp) |

<a id="ch28-hands-on" name="ch28-hands-on"></a>

## 4. 実機で確かめる：UPN 代替と名前依存・フォレスト構造の確認

<a id="ch28-ho-tools" name="ch28-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

`rendom /list` と `/showforest` の確認は、運用中のフォレストではなく、別の試験用フォレストで実行してください。

本章の確認で扱う状態変更操作と試験用オブジェクト・前提構成は次のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| UPN のサフィックスと既存ユーザーの UPN | 新しいサフィックスの追加だけでは既存の UPN は変わりません。ユーザーの UPN を変えると、サインインや同期の識別に影響します。 | 変更前のサフィックス一覧と対象ユーザーの UPN を別に控えてください。先にユーザーの UPN を元に戻してから追加したサフィックスを外し、サインイン先や同期先でも同じ識別子になることを確認してください。 |

| 名前 | 種類 | 使用する節 | 用意と片付け |
| --- | --- | --- | --- |
| `alt.example.com` | 代替 UPN サフィックス | [4.2節](#ch28-observe-rename-alternatives) | 手順内で追加し、手順の最後で削除 |
| `sales01` | UPN 変更確認用の試験ユーザー | [4.2節](#ch28-observe-rename-alternatives) | 事前作成（既存ユーザー使用時は手順の最後で元の UPN へ復元、一時作成時は確認後に削除） |
| `\\ad.example.com\Public` | ドメインベース DFS 名前空間（メンバーサーバー上の共有 `Public`） | [4.4.2節](#ch28-screen-verify-23-04-a-section) | DFS Namespaces 役割を導入済みのメンバーサーバーがある環境で確認 |

<a id="ch28-observe-rename-alternatives" name="ch28-observe-rename-alternatives"></a>

### 4.2 UPN の変更前後で変わる属性を確認する

UPN だけを変更したとき、ユーザーの属性とドメイン・フォレストの情報のどれが変わるかを比較します（代替案の適用範囲は[2.1節](#ch28-rename-alternatives)）。

<a id="ch28-screen-verify-23-01-a-section" name="ch28-screen-verify-23-01-a-section"></a>

#### 4.2.1 UPN サフィックス追加とユーザー UPN 変更の前後の比較

<a id="ch28-screen-verify-23-01-a" name="ch28-screen-verify-23-01-a"></a>

[2.1.2節](#ch28-rename-alternatives-e20cc84)で見た違いを確かめます。ドメインコントローラーまたは RSAT を導入した管理端末の管理者 PowerShell から、試験用ユーザー `sales01` を対象に、UPN サフィックスの追加、ユーザー UPN の変更、復元を実行してください。`sales01` が未作成の環境では、先に `New-ADUser -Name 'sales01' -SamAccountName 'sales01' -UserPrincipalName 'sales01@ad.example.com'` で作成し、確認後に `Remove-ADUser -Identity 'sales01' -Confirm:$false` で削除してください。

> [!WARNING]
> フォレストの `UPNSuffixes` と試験用ユーザー `sales01` の UPN を一時変更します。構成 NC（`CN=Partitions`）の更新を伴うため Enterprise Admins 権限で、影響を分離できる環境でのみ実行し、手順 4 で元の UPN とサフィックス一覧へ戻してください。途中で失敗したときも、手順 4 の 2 行を実行して戻してください。

```powershell
# 1) 変更前の確認（画面28-11a）
$origUpn = (Get-ADUser sales01).UserPrincipalName
Get-ADDomain | Format-List DNSRoot, NetBIOSName, DomainSID
Get-ADForest | Format-List Name, UPNSuffixes
Get-ADUser sales01 | Format-List UserPrincipalName, DistinguishedName

# 2) UPN サフィックスの追加とユーザー UPN の変更
Set-ADForest -Identity ad.example.com -UPNSuffixes @{Add='alt.example.com'}
Set-ADUser sales01 -UserPrincipalName sales01@alt.example.com

# 3) 変更後の確認（画面28-11b）
Get-ADDomain | Format-List DNSRoot, NetBIOSName, DomainSID
Get-ADForest | Format-List Name, UPNSuffixes
Get-ADUser sales01 | Format-List UserPrincipalName, DistinguishedName

# 4) 元の状態への復元
Set-ADUser sales01 -UserPrincipalName $origUpn
Set-ADForest -Identity ad.example.com -UPNSuffixes @{Remove='alt.example.com'}
```

![画面28-11a UPN サフィックスを追加する前のドメイン・フォレスト・ユーザー](../images/captures/VERIFY-28-01-a.png)

**画面28-11a**　UPN サフィックスを追加する前のドメイン・フォレスト・ユーザー

<a id="ch28-screen-verify-23-01-b" name="ch28-screen-verify-23-01-b"></a>

![画面28-11b UPN を変えた後のドメイン・フォレスト・ユーザー](../images/captures/VERIFY-28-01-b.png)

**画面28-11b**　UPN を変えた後のドメイン・フォレスト・ユーザー

フォレストに UPN サフィックス `alt.example.com` を追加し、ユーザー `sales01`（`OU=Sales` 配下）の UPN をそのサフィックスに変えて、その前後で `Get-ADDomain`、`Get-ADForest`、`Get-ADUser` を実行すると、[画面28-11a](#ch28-screen-verify-23-01-a)（変更前）と[画面28-11b](#ch28-screen-verify-23-01-b)（変更後）のようになります。サフィックスの追加には `Set-ADForest -UPNSuffixes @{Add='alt.example.com'}`、UPN の変更には `Set-ADUser -UserPrincipalName` を使います。変更前後の違いは次のとおりです。

| 確認項目 | 変更前（追加 UPN サフィックスなし） | 変更後（`alt.example.com` 追加・ユーザー UPN 変更後） |
| --- | --- | --- |
| `Get-ADForest` の `UPNSuffixes` | `{}`（空） | `{alt.example.com}` |
| `sales01` の `UserPrincipalName` | `sales01@ad.example.com` | `sales01@alt.example.com` |
| `DNSRoot` / `NetBIOSName` / `DomainSID` | 元の値 | **変化なし** |
| `sales01` の `DistinguishedName` | 元の DN | **変化なし** |

変わったのはユーザーの属性 1つとフォレストのサフィックス一覧だけで、ドメインの識別子やディレクトリ上の位置には触れません。そのため、UPN の変更はドメイン名変更より影響範囲の狭い手段です。検証後に元へ戻すときは、先に `Set-ADUser` でユーザーの UPN を元へ戻してから、`Set-ADForest -UPNSuffixes @{Remove='alt.example.com'}` でサフィックスを外します。ただし、UPN を一意キーに使うクラウド連携・メール・アプリケーションへの影響は個別に確認します。

サインイン名をそろえることが目的なら、対象ユーザーの変更前後で、オンプレミスとクラウドのユーザーが同じオブジェクトとして対応しているかも確かめます。クラウド同期がオブジェクトを結び付けるのは UPN ではなく `sourceAnchor` です（[第73章 2.3節](73-hybrid-identity-entra-connect.md#ch73-source-anchor)）。UPN を変えても AD 内の SID はそのままですが、メールアドレスやアプリケーション側の識別子まで同じ結果になるとは限りません。

<a id="ch28-observe-rendom-list-showforest" name="ch28-observe-rendom-list-showforest"></a>

### 4.3 rendom /list と rendom /showforest でフォレスト構造を表示する

[2.4.1節](#ch28-rendom-phases-b43b987)と[3.2.1節](#ch28-rename-instructions-c9270c8)で説明した `Domainlist.xml` を確かめます。別の試験用フォレストのドメインコントローラー（または RSAT の AD DS ツールを導入した管理端末）で管理者として PowerShell を開き、一時フォルダーで `rendom /list` と `rendom /showforest` を実行してください。`rendom /list` は現在の構造を `Domainlist.xml` に書き出し、`rendom /showforest` は `Domainlist.xml` の構造をツリー表示します。確認の後、一時フォルダーを削除してください。`/upload` 以降は構成の凍結が始まるので、確認目的では実行しないでください。旧手順書では、名前変更を制御する端末に、DC ではないメンバーコンピューターを使います[[11]](#ch28-ref-11)。

```powershell
$d = "$env:TEMP\rendom-inspect"
New-Item -ItemType Directory -Force -Path $d | Out-Null
Push-Location $d
try {
    rendom /list
    rendom /showforest
} finally {
    Pop-Location
    Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue
}
```

<a id="ch28-screen-verify-23-14" name="ch28-screen-verify-23-14"></a>

![画面28-12 ドメインコントローラーでの rendom /list および rendom /showforest 出力](../images/captures/VERIFY-28-14.png)

**画面28-12**　ドメインコントローラーでの rendom /list および rendom /showforest 出力

[画面28-12](#ch28-screen-verify-23-14)では、`rendom /showforest` がルートドメイン `contoso.net [ForestRoot Domain, FlatName:CONTOSO]` の下に、`DomainDnsZones.contoso.net [PartitionType:Application]` と `ForestDnsZones.contoso.net [PartitionType:Application]` の 2つの DNS 用アプリケーションパーティションをインデント付きで表示しています。3.2.1節（[図28-13](#figure-28-domain-rename-13)）のとおり、`Domainlist.xml` にはドメイン NC だけでなく DNS アプリケーション NC も同じ形式で列挙されることが確認できます。

<a id="ch28-observe-name-dependencies" name="ch28-observe-name-dependencies"></a>

### 4.4 DNS 名に依存する属性と DFS 名前空間を確認する

ディレクトリ属性と DFS のパスにはドメインの DNS 名が文字列として残り（[2.5節](#ch28-name-dependencies)）、属性の検索で見つからなくてもアプリケーションなどに同じ名前が保存されていることがあります。

<a id="ch28-screen-verify-23-03-section" name="ch28-screen-verify-23-03-section"></a>

#### 4.4.1 ドメインの DNS 名を含む値を持つオブジェクトの数（属性ごと）

[2.5.1節](#ch28-name-dependencies-73ead93)で分類した名前依存の候補を把握するため、ドメインコントローラー（または RSAT 導入済み管理端末）の PowerShell から、ドメインの DNS 名を部分文字列として含むオブジェクト数を主要な 7つの属性ごとに集計します。

```powershell
$dns = (Get-ADDomain).DNSRoot
'servicePrincipalName', 'userPrincipalName', 'dNSHostName',
'gPCFileSysPath', 'homeDirectory', 'profilePath', 'scriptPath' | ForEach-Object {
    $hits = @(Get-ADObject -LDAPFilter "($_=*$dns*)")
    [pscustomobject]@{
        Attribute = $_
        Count     = $hits.Count
        Classes   = (($hits.ObjectClass | Sort-Object -Unique) -join ',')
    }
} | Format-Table -AutoSize
```

<a id="ch28-screen-verify-23-03" name="ch28-screen-verify-23-03"></a>

![画面28-13 ドメインの DNS 名を含む値を持つオブジェクトの数（属性ごと）](../images/captures/VERIFY-28-03.png)

**画面28-13**　ドメインの DNS 名を含む値を持つオブジェクトの数（属性ごと）

ドメインの DNS 名を含む値を持つオブジェクトの数を属性ごとに `Get-ADObject -LDAPFilter` の部分一致で数えた結果が[画面28-13](#ch28-screen-verify-23-03)です。`servicePrincipalName` が 11件、`userPrincipalName` が 6件、`dNSHostName` が 11件、`gPCFileSysPath` が 6件で、`homeDirectory`・`profilePath`・`scriptPath` は 0件です。SPN と UPN は認証名、`dNSHostName` は所在名、`gPCFileSysPath` などはファイルパスの例であり、同じ「ドメインの DNS 名」が種類の異なる属性にまたがって格納されていることが分かります。

この検索は DNS 名文字列だけを探すため、`\\AD\...` のように NetBIOS 名で書かれた値や `\\srv01\...` のような短いサーバー名、AD 外の証明書・外部アプリ設定は別途棚卸ししてください。

一般ユーザーの `userPrincipalName` は MS-ADTS の NC Rename が書き換える対象（[3.6.3節](#ch28-nc-rename-specification-a19c252)）に含まれないため、ドメイン DNS 名を含む UPN も名前変更処理では自動更新されません[[8]](#ch28-ref-8)。

<a id="ch28-screen-verify-23-04-a-section" name="ch28-screen-verify-23-04-a-section"></a>

#### 4.4.2 ドメインベースの DFS 名前空間の種類と状態

<a id="ch28-screen-verify-23-04-a" name="ch28-screen-verify-23-04-a"></a>

[2.5.3節](#ch28-name-dependencies-0f548d0)で見たドメインベースとサーバーベースのパスの違いを確かめます。あらかじめメンバーサーバーに `FS-DFS-Namespace` 役割を導入してドメインベース名前空間 `\\ad.example.com\Public` を構成した環境で、ドメインコントローラーまたは管理端末から種類と状態を照会します。

```powershell
Get-DfsnRoot -Path '\\ad.example.com\Public'
```

![画面28-14a ドメインベースの DFS 名前空間の種類と状態](../images/captures/VERIFY-28-04-a.png)

**画面28-14a**　ドメインベースの DFS 名前空間の種類と状態

クライアントから各パスに到達できるかを確認するコマンドの例です。`True` は到達できたことを示し、DFS の参照を経由したかまでは分かりません。

```powershell
'\\ad.example.com\Public', '\\AD\Public', '\\srv01\Public', '\\srv01.ad.example.com\Public' |
    ForEach-Object { [pscustomobject]@{ Path = $_; Reachable = (Test-Path -LiteralPath $_) } }
```

<a id="ch28-screen-verify-23-04-b" name="ch28-screen-verify-23-04-b"></a>

![画面28-14b 4 とおりの UNC で名前空間とルートの共有に届くか](../images/captures/VERIFY-28-04-b.png)

**画面28-14b**　4 とおりの UNC で名前空間とルートの共有に届くか

ドメインベースの DFS 名前空間（名前空間サーバーはメンバーサーバー）について、`Get-DfsnRoot` で状態を読み、ドメイン参加クライアントから 4とおりの UNC を `Test-Path` で調べた結果が[画面28-14a](#ch28-screen-verify-23-04-a)と[画面28-14b](#ch28-screen-verify-23-04-b)です。[画面28-14a](#ch28-screen-verify-23-04-a)では `Type` が `Domain V2`（Windows Server 2008 モードのドメインベース名前空間[[14]](#ch28-ref-14)）、`State` が `Online` です。[画面28-14b](#ch28-screen-verify-23-04-b)では、`\\<DNSドメイン名>\Public`、`\\<NetBIOS名>\Public`、`\\srv01\Public`、`\\srv01.<DNSドメイン名>\Public` の 4とおりすべてが `True` を返しています。ドメインの DNS 名と NetBIOS 名のどちらでも同じ名前空間へ到達できるため[[9]](#ch28-ref-9)、DNS 名を変えれば `\\<DNSドメイン名>\...` の参照が、NetBIOS 名を変えれば `\\<NetBIOS名>\...` の参照が無効になります[[2]](#ch28-ref-2)。サーバー短名の `\\srv01\Public` にはドメイン名が入りませんが、FQDN の `\\srv01.<DNSドメイン名>\Public` はメンバーサーバーのプライマリ DNS サフィックス変更の影響を受けます[[2]](#ch28-ref-2)。

| UNC パスの形式 | ドメイン DNS 名を変更した場合 | NetBIOS 名を変更した場合 |
| --- | --- | --- |
| `\\<DNSドメイン名>\Public`（ドメインベース DFS） | **無効になる**（フォルダーリダイレクトや移動プロファイルは事前移設が必須） | 影響なし |
| `\\<NetBIOS名>\Public`（ドメインベース DFS） | 影響なし | **無効になる** |
| `\\srv01\Public`（サーバー短名） | 影響なし（短名解決できる場合） | 影響なし |
| `\\srv01.<DNSドメイン名>\Public`（サーバー FQDN） | サーバーのサフィックス追随・DNS ゾーン変更の影響を受ける | 影響なし |

<a id="ch28-summary" name="ch28-summary"></a>

## まとめ

ドメイン名変更は、ドメインの GUID と SID を保ったまま到達名（DNS 名・NetBIOS 名・DN）を変える、rendom による古い仕組みですが、現行の Microsoft アプリケーションではサポートされていません。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| サインイン名やサービス URL を変えたいとき、ドメイン名変更は必要か | 多くの場合は不要です。サインイン名には代替 UPN サフィックスと `userPrincipalName` の変更、公開 URL には DNS・TLS・SPN の変更、単一ラベル AD 名の解消や組織統合には新しいフォレストへの移行を選びます | [2.1 名前変更の目的と代わりの手段](#ch28-rename-alternatives)、[4.2 UPN の変更前後で変わる属性を確認する](#ch28-observe-rename-alternatives) |
| ツールの実行ファイルや旧手順書が残っていれば現行環境でもサポートされるか | いいえ。Microsoft Support（KB300684）は現行の Microsoft アプリケーションがドメイン名変更に非対応であることを明示しており、Windows Server 2025 の AD DS 単体構成についても公開資料からはサポート可否を判断できません | [2.2 現行サポートの境界](#ch28-support-boundary) |
| 旧来のドメイン名変更で保たれる識別と変わる名前は何が違うか | ドメインの GUID・SID と主体の SID は保たれるため SID ベースの ACL は維持されますが、DNS 名・NetBIOS 名・DN は変わるため文字列で名前を保持する設定は自動では直りません。また整形式フォレストの制約から、手放す旧名を同一操作内で別ドメインへ割り当て直せません | [2.3 変わる識別と変わらない識別](#ch28-names-and-identities) |
| Rendom はどのような手順で各 DC の名前を切り替え、失敗時はどうなるか | `/upload` で `msDS-UpdateScript` と `msDS-DnsRootAlias` を配って構成を凍結し、新旧 DNS・SPN を事前公開したうえで、`/prepare` と `/execute` を各 DC へ送ります。更新済みの DC は `msDS-ReplicationEpoch` が `+1` されて旧世代と複製できないため、切り戻すにはフォレスト全体の回復が必要です | [2.4 Rendom による名前変更の流れ](#ch28-rendom-phases)、[3.4 各 DC での準備確認と実行](#ch28-per-dc-cutover)、[3.7 失敗したときの状態と回復](#ch28-partial-failure-recovery) |
| ディレクトリ外に残る名前依存はどこに表れ、`gpfixup` でどこまで直るか | 認証名、所在名、ディレクトリ位置、ファイルパス（ドメインベース DFS など）、CA 署名済み証明書の AIA/CDP URL、外部製品設定の6分類に広がります。`gpfixup` が修復するのは同一ドメイン内の `gPLink`・`gPCFileSysPath`・ソフトウェア配布情報に限られます | [2.5 名前に依存する周辺の構成](#ch28-name-dependencies)、[3.5 実行後の後処理](#ch28-post-rename-fixup) |
| ドメイン名変更の検討では何を成果物として残すべきか | 目的と代替案、ディレクトリ・信頼の棚卸し、名前依存の構成、対象 OS と全依存製品のサポート条件およびフォレスト回復要件を文書化し、未確認事項と切り離して判断します | [2.6 検討の成果物と未確認事項の記録](#ch28-assessment-records) |
| フォレストルート改名時に DSA GUID CNAME と複製用 SPN の事前公開が必須なのはなぜか | 両方ともフォレスト DNS 名を含むため、先に新名を全権威 DNS と全 GC へ届けておかないと、切り替え後の DC が複製相手を探索・相互認証できず互いの探索完了を待って先へ進めなくなるためです | [3.3 DNS と SPN の事前公開](#ch28-dns-and-spn-publication) |

<a id="ch28-related" name="ch28-related"></a>

関係する章は次のとおりです。

- フォレスト全体の回復手順とバックアップ有効期間：[第27章 2.7節](27-recovery-recycle-bin.md#ch27-forest-recovery)
- DNS レコードと DC Locator による DC 探索：[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)
- [操作マスター](../GLOSSARY.md#term-fsmo)（ドメイン名前付けマスター）の役割：[第14章 2.3節](14-operations-masters.md#ch14-forest-roles)
- SPN と Kerberos チケットの関係：[第20章 2.3節](20-service-publication-spn.md#ch20-spn-and-tickets)
- 信頼関係・TDO・SID 履歴の扱い：[第29章 2.1節](29-trusts.md#ch29-trust-purpose)、[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)
- GPO の `gPLink` と `gPCFileSysPath` の構造：[第42章 3.1節](42-core-group-policy.md#ch42-gpc-links)
- 症状から名前解決・認証・複製を切り分ける診断手順：[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)
- クラウド同期における UPN と `sourceAnchor` の区別：[第73章 2.3節](73-hybrid-identity-entra-connect.md#ch73-source-anchor)

[第29章](29-trusts.md#ch29-overview)では、ドメインやフォレストの構造を変えずに、異なるドメイン間で認証とリソースの共有を成り立たせる信頼関係の仕組みを説明します。

<a id="ch28-references" name="ch28-references"></a>

## 参考資料

- [1] <a id="ch28-ref-1" name="ch28-ref-1"></a>Best practices for Active Directory domains that use single-label DNS names。現在の Microsoft アプリケーションの名前変更非対応を明記。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/deployment-operation-ad-domains
- [2] <a id="ch28-ref-2" name="ch28-ref-2"></a>ドメイン名変更の技術参照（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc738208(v=ws.10)
- [3] <a id="ch28-ref-3" name="ch28-ref-3"></a>gpfixup。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/gpfixup
- [4] <a id="ch28-ref-4" name="ch28-ref-4"></a>MS-ADTS。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/d2435927-0999-4c62-8c6d-13ba31a52e1a
- [5] <a id="ch28-ref-5" name="ch28-ref-5"></a>Locating domain controllers in Windows and Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/dc-locator
- [6] <a id="ch28-ref-6" name="ch28-ref-6"></a>MS-ADTS ReplicationEpoch / TestReplicationEpoch。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/91b22924-af25-43f3-a36a-6f11720a2c3d、https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/72da98c3-3c11-40be-9934-d4e82a4b5427
- [7] <a id="ch28-ref-7" name="ch28-ref-7"></a>MS-ADTS NC Rename Verify Conditions。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/7e7b87ba-b50d-4bdd-8f44-529883f25655
- [8] <a id="ch28-ref-8" name="ch28-ref-8"></a>MS-ADTS NC Rename Process Changes。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/b1e7a4f8-a522-4b93-91ec-839dfbbb206d
- [9] <a id="ch28-ref-9" name="ch28-ref-9"></a>Choose a namespace type (DFS Namespaces)。ドメインベース UNC 参照がドメイン名文字列に依存することの確認。https://learn.microsoft.com/en-us/windows-server/storage/dfs-namespaces/choose-a-namespace-type
- [10] <a id="ch28-ref-10" name="ch28-ref-10"></a>RFC 5280: Internet X.509 Public Key Infrastructure Certificate and CRL Profile。証明書内容が CA 署名で拘束されることの確認。https://www.rfc-editor.org/rfc/rfc5280
- [11] <a id="ch28-ref-11" name="ch28-ref-11"></a>Appendix C: Checklists for the Domain Rename Operation。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-r2-and-2008/cc816631(v=ws.10)
- [12] <a id="ch28-ref-12" name="ch28-ref-12"></a>Re-establish External Trusts。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-r2-and-2008/cc816756(v=ws.10)
- [13] <a id="ch28-ref-13" name="ch28-ref-13"></a>Unfreeze the Forest Configuration。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-r2-and-2008/cc816691(v=ws.10)
- [14] <a id="ch28-ref-14" name="ch28-ref-14"></a>New-DfsnRoot。https://learn.microsoft.com/en-us/powershell/module/dfsn/new-dfsnroot
- [15] <a id="ch28-ref-15" name="ch28-ref-15"></a>Trust-Parent attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-trustparent
- [16] <a id="ch28-ref-16" name="ch28-ref-16"></a>Root-Trust attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-roottrust
- [17] <a id="ch28-ref-17" name="ch28-ref-17"></a>ms-DS-Allowed-DNS-Suffixes attribute（コンピューターの dNSHostName に使用できるサフィックス）。https://learn.microsoft.com/en-us/windows/win32/adschema/a-msds-alloweddnssuffixes
- [18] <a id="ch28-ref-18" name="ch28-ref-18"></a>Policy CSP - ADMX_DnsClient（DNS_PrimaryDnsSuffix）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-dnsclient
- [19] <a id="ch28-ref-19" name="ch28-ref-19"></a>Virtualizing domain controllers with Hyper-V（DC のコピーで作るテスト環境は本番と別のネットワークに構築する。同じネットワークで動かすと USN ロールバックが検出されないことがある）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/virtual-dc/virtualized-domain-controllers-hyper-v
- [20] <a id="ch28-ref-20" name="ch28-ref-20"></a>Freeze the Forest Configuration。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-r2-and-2008/cc816725(v=ws.10)
- [21] <a id="ch28-ref-21" name="ch28-ref-21"></a>Referrals (AD DS)。https://learn.microsoft.com/windows/win32/ad/referrals

[前の章：第27章](27-recovery-recycle-bin.md)｜[目次](../README.md#章一覧)｜[次の章：第29章](29-trusts.md)
