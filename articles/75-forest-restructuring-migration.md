# フォレスト間・ドメイン間の再編とオブジェクト移行の仕組み

[前の章：第74章](74-windows-server-2025-migration.md)｜[目次](../README.md#章一覧)｜[次の章：第76章](76-cloud-identity-migration.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。ドメインコントローラー（DC）の更新プログラムと信頼の Kerberos 暗号方式の前提、ADMT の対応 OS も扱います[[13]](#ch75-ref-13)[[18]](#ch75-ref-18)[[19]](#ch75-ref-19)。

<a id="ch75-key-points" name="ch75-key-points"></a>

**この章のキーポイント**

- 組織再編の手段には、インプレースの[ドメイン名変更](../GLOSSARY.md#term-domain-rename)、AD 間でのオブジェクト再編・統合、クラウド ID への直接移行の3つがあり、現行アプリケーションの対応範囲と将来の運用基盤に応じて選び分けます。
- [フォレスト](../GLOSSARY.md#term-forest)内移動（`Move-ADObject`）は [`objectGUID`](../GLOSSARY.md#term-object-guid) を保ったまま単一の実体を別ドメインへ移しますが、フォレスト間移行は別オブジェクトを複製するため、移行元と移行先の両方に実体が並行存在します[[1]](#ch75-ref-1)[[2]](#ch75-ref-2)。
- 移行期間中に旧リソースへのアクセスを継続する [`sIDHistory`](../GLOSSARY.md#term-sid-history) は、通常のライトウェイトディレクトリアクセスプロトコル（[LDAP](../GLOSSARY.md#term-ldap)）変更では書き込めず、`IDL_DRSAddSidHistory` の厳格な前提条件（`<SourceDomain>$$$` グループ、`TcpipClientSupport`、双方の監査設定）を満たす必要があります[[2]](#ch75-ref-2)[[3]](#ch75-ref-3)。
- 信頼境界での[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）の除外（[SID フィルタリング](../GLOSSARY.md#term-sid-filtering)）を緩和すると、移行元フォレストの [DC](../GLOSSARY.md#term-dc) が移行先フォレストと同等の [Tier 0](../GLOSSARY.md#term-tier-model) コントロール プレーンに近づくため、緩和は移行期間に限定し、[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）のセキュリティ変換（`Replace`／`Remove`）の完了後に既定へ戻して `sIDHistory` を消去します[[6]](#ch75-ref-6)[[7]](#ch75-ref-7)。
- [Microsoft Entra Connect Sync](../GLOSSARY.md#term-entra-connect-sync) を使うハイブリッド環境では、移行先ユーザーへ移行元の `mS-DS-ConsistencyGuid` を転写してから同期対象を切り替えないと、クラウドユーザーの重複や孤立が発生します[[8]](#ch75-ref-8)。

**目次**

- [1. 概要：フォレスト間・ドメイン間の再編とオブジェクト移行とは何か](#ch75-overview)
  - [1.1 フォレスト間・ドメイン間の再編とオブジェクト移行とは何か](#ch75-overview-approaches)
  - [1.2 sIDHistory による段階移行が解決する課題](#ch75-overview-risks)
  - [1.3 全体像](#ch75-overview-phased)
- [2. 基本：フォレスト間・ドメイン間の再編を成り立たせる仕組み](#ch75-basics)
  - [2.1 段階移行の4段階とオブジェクト移行の依存順序](#ch75-migration-order)
  - [2.2 フォレスト内移動とフォレスト間移行の違い](#ch75-intra-vs-inter)
  - [2.3 sIDHistory・セキュリティ変換と SID フィルタリングの境界](#ch75-sidhistory-and-filtering)
  - [2.4 移行ツールの変遷と現行アーキテクチャ](#ch75-tooling-and-hybrid)
  - [2.5 状態の確認に使う値とコマンド](#ch75-observations)
- [3. 詳細：DsAddSidHistory のプロトコル要件・トークン肥大化・ハイブリッド整合](#ch75-details)
  - [3.1 IDL_DRSAddSidHistory のプロトコル要件とスキーマ保護](#ch75-drs-add-sid-history)
  - [3.2 信頼属性フラグと MS-PAC 境界種別の評価規則](#ch75-trust-attributes-pac)
  - [3.3 トークン肥大化・プロファイル変換・端末移行の内部影響](#ch75-token-bloat-profiles)
  - [3.4 ハイブリッド環境での mS-DS-ConsistencyGuid 整合](#ch75-hybrid-consistencyguid)
  - [3.5 ADMT の対応 OS・更新プログラム・信頼の暗号方式](#ch75-version-differences)
  - [3.6 設定値・既定値・上限の一覧](#ch75-values)
- [4. 実機で確かめる：フォレスト信頼の SID フィルタリング比較と障害切り分け](#ch75-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch75-ho-tools)
  - [4.2 フォレスト信頼とフォレスト内信頼の属性を Get-ADTrust で確認する](#ch75-observe-adtrust)
  - [4.3 netdom trust で SID 履歴の受け入れを切り替え、トークンとイベント 4675 の違いを確認する](#ch75-observe-netdom)
  - [4.4 移行時のアクセス拒否と sIDHistory 追加失敗を切り分ける](#ch75-diagnosis)
- [まとめ](#ch75-summary)
- [参考資料](#ch75-references)

<a id="ch75-overview" name="ch75-overview"></a>

## 1. 概要：フォレスト間・ドメイン間の再編とオブジェクト移行とは何か

<a id="ch75-overview-approaches" name="ch75-overview-approaches"></a>

### 1.1 フォレスト間・ドメイン間の再編とオブジェクト移行とは何か

フォレスト間・ドメイン間の再編とオブジェクト移行は、企業の合併・買収・事業分割や旧基盤の刷新に伴い、ユーザー・グループ・端末・サーバーを別の [AD ドメイン](../GLOSSARY.md#term-domain)や別フォレストへ段階的に移す仕組みです[[1]](#ch75-ref-1)[[2]](#ch75-ref-2)。[信頼関係](../GLOSSARY.md#term-ad-trust)と SID フィルタリング（[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)）、SID の構造（[第36章 2.4節](36-security-identifiers.md#ch36-sid-history)）、ACL の評価（[第38章 2.3節](38-security-descriptors-acls.md#ch38-dacl-sacl)）が前提になります。

組織再編で [AD DS](../GLOSSARY.md#term-ad-ds) の構成を見直す経路は、単一フォレストのドメインネームシステム（[DNS](../GLOSSARY.md#term-dns)）名を変えるドメイン名変更、AD 間でのオブジェクト再編・統合、AD DS 自体を退役させるクラウド ID 直接移行の3つに分かれます（[図75-1](#figure-75-forest-restructuring-migration-01)）。

<a id="figure-75-forest-restructuring-migration-01" name="figure-75-forest-restructuring-migration-01"></a>

![図75-1 組織再編における 3つの AD 移行方式の比較](../images/75-forest-restructuring-migration-01.png)

**図75-1**　組織再編における 3つの AD 移行方式の比較

[図75-1](#figure-75-forest-restructuring-migration-01)の3方式は、対象範囲と識別子の扱いが異なります。サインイン名だけを変えたい場合はドメイン名変更ではなく[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）サフィックスの追加が標準です（[第28章 2.2節](28-domain-rename.md#ch28-support-boundary)）。オンプレミスに [Kerberos](../GLOSSARY.md#term-kerberos) や LDAP 依存の業務システムが残る一方で複数ドメインを統合したりセキュリティ境界を刷新したりする場面では、AD 間再編・統合を選びます。

| 観点 | 1. ドメイン名変更（第28章） | 2. AD 間再編・統合（本章） | 3. クラウド ID 直接移行（第76章） |
| --- | --- | --- | --- |
| 主な動機 | 単一フォレスト内の名称変更 | M&A 統合、事業分割、旧フォレスト刷新、セキュリティ境界の再設計 | オンプレミス DC と AD 依存の段階的廃止 |
| `objectSID` の変化 | 変わらない | 移行先ドメインで新しい `objectSID` を発行 | オンプレミスの SID 依存自体を解消 |
| `objectGUID` の変化 | 変わらない | フォレスト内移動は維持、フォレスト間移行は新規発行 | クラウド側のオブジェクト ID へ収束 |
| 移行中の共存手段 | `rendom /execute` の実行後、全 DC の自動再起動とメンバー端末・サーバーの2回の再起動によってフォレスト全体で切り替わる | 信頼、`sIDHistory`、セキュリティ変換（`Add` モード） | ハイブリッド同期による段階的な切り替え |
| 主な制約・リスク | Exchange Server 等の主要 Microsoft アプリは非対応（[第28章 1.2節](28-domain-rename.md#ch28-overview-8155bd3)） | 信頼緩和による Tier 0 境界の拡大、トークン肥大化 | オンプレミス専用アプリが残る間は退役不可 |

AD 間再編の段階移行では、`sIDHistory`・信頼・`mS-DS-ConsistencyGuid` によって共存と再結合が成り立ちますが、安全性の維持や上限の回避までは自動で保たれません[[1]](#ch75-ref-1)[[6]](#ch75-ref-6)[[8]](#ch75-ref-8)[[9]](#ch75-ref-9)。

| 保証すること | 保証しないこと |
| --- | --- |
| `sIDHistory` と信頼、`Add` モードのセキュリティ変換により、移行期間中も旧リソースへのアクセスを継続できること | 移行元フォレストが侵害されている場合に、信頼を緩めたまま移行先フォレストの安全を保つこと |
| `IDL_DRSAddSidHistory` の前提条件と監査（4765・4766）により、通常の LDAP 変更による不正な SID 履歴追加を防ぐこと | 移行後に `sIDHistory` を放置した場合の、Kerberos 特権属性証明書（PAC）やトークン上限（`MaxTokenSize`・SID 1,024個）の超過の回避 |
| `mS-DS-ConsistencyGuid` の引き継ぎにより、ハイブリッド環境のクラウドユーザーを同一の `immutableId` へ再結合できること | フォレスト間移行で `objectGUID` やパスワードが自動的に同じ値で引き継がれること |

フォレスト間・ドメイン間再編の仕組みは、次の作業で必要になります。

- 設計・移行：M&A や事業分割で、グループ・ユーザー・端末・メンバーサーバーの依存順序と共存期間を計画する
- セキュリティ：SID フィルタリング緩和に伴う Tier 0 境界の拡大を期限付きで統制し、完了後に `sIDHistory` を撤去する
- 障害切り分け：`DsAddSidHistory` の失敗（イベント 4766）、信頼境界での SID 除外（イベント 4675）、トークン肥大化を切り分ける

<a id="ch75-overview-risks" name="ch75-overview-risks"></a>

### 1.2 sIDHistory による段階移行が解決する課題

AD DS のオブジェクト移行では、ドメインが変わるたびに新しい `objectSID` が発行される構造の上で、次の3点が求められます[[1]](#ch75-ref-1)[[2]](#ch75-ref-2)[[6]](#ch75-ref-6)[[8]](#ch75-ref-8)。

- 業務を止めずに段階的にアカウントとリソースを切り替えること
- 不正な `sIDHistory` 注入や信頼越しの権限昇格を防ぐこと
- ハイブリッド環境のクラウド ID が分断されないこと

すべてのユーザー・端末・ファイルサーバーを1晩で一括切り替えする方式では、中規模以上の組織では業務停止リスクが大きすぎます。また、移行先へ既存のドメイン SID プレフィックスをそのまま持ち込むことは AD DS のドメイン識別構造上できず、通常の LDAP 変更で `sIDHistory` を自由に書けるようにすると権限昇格に使われます[[1]](#ch75-ref-1)[[2]](#ch75-ref-2)。

AD DS では、新ドメインで新しい `objectSID` を発行し、旧 SID は `sIDHistory` へ記録します。記録には `IDL_DRSAddSidHistory` を使い、厳格な前提条件（`<SourceDomain>$$$`、`TcpipClientSupport`、双方の監査）を課します。さらに、信頼とセキュリティ変換（`Add` → `Replace`／`Remove`）を組み合わせて、段階移行を実現します[[1]](#ch75-ref-1)[[2]](#ch75-ref-2)[[3]](#ch75-ref-3)。また、ハイブリッド環境では `objectGUID` の変化に影響されない `mS-DS-ConsistencyGuid` を Source Anchor として引き継ぎます[[8]](#ch75-ref-8)。

ただし、移行元フォレストに侵害の懸念がある場合や旧来の過剰権限を持ち込みたくない場合は、信頼緩和と `sIDHistory` を使わないクリーン移行を選びます[[6]](#ch75-ref-6)。また、同一フォレスト内のドメイン間移動（`Move-ADObject`）では、単一実体のまま `objectGUID` を保って移動できる例外があります[[1]](#ch75-ref-1)。

段階移行の設計では、次の4つの課題に対処する必要があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 段階移行の順序と依存関係 | グループ所属、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）、ACL、端末、サーバーの参照切れを起こさず段階的に切り替える | 4段階（基盤と信頼 → アカウント → リソースと端末 → 収束と撤去）と依存順序 |
| フォレスト内移動とフォレスト間移行の識別子差 | `objectGUID`・実体数・`sIDHistory` 付与・切り戻し可否の違いを設計で考慮する | フォレスト内移動（`Move-ADObject`）とフォレスト間複製移行の使い分け |
| `sIDHistory` と信頼境界（SID フィルタリング）の両立 | 共存期のアクセス継続と、信頼緩和に伴う Tier 0 境界拡大・トークン肥大化の抑制を両立する | `sIDHistory`、セキュリティ変換（`Add`／`Replace`／`Remove`）、[フォレスト信頼](../GLOSSARY.md#term-forest-trust)の SID フィルタリング制御と撤去 |
| 現行の移行ツール構成とハイブリッド整合 | 旧式ツール（Active Directory 移行ツール（ADMT）／Password Export Server（PES））依存を避け、クラウド ID の重複や孤立を防いで移行する | `IDL_DRSAddSidHistory`＋現行ツール／パスワード再発行、`mS-DS-ConsistencyGuid` の転写と同期切替 |

<a id="ch75-overview-phased" name="ch75-overview-phased"></a>

### 1.3 全体像

新 `objectSID` の発行、`sIDHistory` の記録、信頼越しの認証、セキュリティ変換、そして最終的な撤去までの全体像を[図75-2](#figure-75-forest-restructuring-migration-02)に示します。

<a id="figure-75-forest-restructuring-migration-02" name="figure-75-forest-restructuring-migration-02"></a>

![図75-2 段階移行で新 SID 発行と旧リソースアクセスを両立する全体像](../images/75-forest-restructuring-migration-02.png)

**図75-2**　段階移行で新 SID 発行と旧リソースアクセスを両立する全体像

[図75-2](#figure-75-forest-restructuring-migration-02)では、移行元フォレスト（`contoso.net`）のアカウントを移行先フォレスト（`ad.example.com`）へ移して新しい `objectSID`（ドメインプレフィックス＋[相対識別子](../GLOSSARY.md#term-rid)（RID））を発行し、旧 SID を `sIDHistory` に記録します[[1]](#ch75-ref-1)。移行期間中は、移行先アカウントが `sIDHistory` により旧 SID の任意アクセス制御リスト（[DACL](../GLOSSARY.md#term-dacl)）に一致して旧リソースへアクセスできます。この間に管理者が、リソース側の DACL へ新 SID の[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）を `Add` モードで併記します。全利用者の切り替えが終わったら、`Replace`／`Remove` を実行し、信頼設定を既定へ戻して、`sIDHistory` を消去します。

<a id="ch75-basics" name="ch75-basics"></a>

## 2. 基本：フォレスト間・ドメイン間の再編を成り立たせる仕組み

<a id="ch75-migration-order" name="ch75-migration-order"></a>

### 2.1 段階移行の4段階とオブジェクト移行の依存順序

フォレスト間またはドメイン間の段階移行では、オブジェクトを順序を考えずに移すと、グループのメンバー参照が欠落したり、サービスアカウントが起動できなくなったりします。すべての作業は「基盤と信頼」「アカウント移行」「リソースと端末の切り替え」「収束と撤去」の4段階に分け、依存関係の根元から順に動かすのが原則です。[図75-3](#figure-75-forest-restructuring-migration-03)に、4つの段階と各段階の中で守るオブジェクト移行の順序を示します。

<a id="figure-75-forest-restructuring-migration-03" name="figure-75-forest-restructuring-migration-03"></a>

![図75-3 段階移行の 4段階とオブジェクト移行の依存順序](../images/75-forest-restructuring-migration-03.png)

**図75-3**　段階移行の 4段階とオブジェクト移行の依存順序

[図75-3](#figure-75-forest-restructuring-migration-03)の「段階1：基盤と信頼」では、まず双方の DNS サーバーに条件付きフォワーダーまたはスタブゾーンを設け、相手ドメインの `_ldap._tcp` や `_kerberos._tcp` などの [SRV レコード](../GLOSSARY.md#term-srv)を双方向で名前解決できる状態にします。あわせて、フォレスト信頼の名前サフィックスルーティング（Name Suffix Routing）に衝突がないかを確認し、同一の UPN サフィックスや DNS サフィックスを両フォレストが重複保持していないかを点検します。そのうえでフォレスト信頼（または外部信頼）を作成し、`sIDHistory` を書き込むための前提グループ（`<SourceDomain>$$$`）やアカウント管理監査、必要な場合の時限的な信頼緩和を整えます。

続く「段階2：アカウント」では、ユーザーより先にサービスアカウントとセキュリティグループを移行します。グループを先に作るのは、ユーザーを移行した時点で移行先のグループ所属を即座に復元し、さらに移行先グループの `sIDHistory` を通じて旧リソースへのアクセス権を維持するためです。グループのスコープ（ユニバーサル、グローバル、ドメインローカル）ごとにメンバーにできる対象が異なるため、入れ子の関係を整理したうえで、メンバーになるグループが先に移るように順序を決めます。サービスアカウントを移行する際は、SPN が移行元と移行先で重複して Kerberos 認証が失敗しないよう、SPN の切り替えタイミングをサービス停止枠と合わせて設計します。ユーザー移行では、新しい `objectSID` の発行とともに `sIDHistory` を付与し、パスワードの同期または初期パスワードの再発行を行います。さらに、`sAMAccountName` や `userPrincipalName`、メールアドレス（`mail`・`proxyAddresses`）が移行先ドメインの既存オブジェクトと衝突しないか事前に棚卸しし、衝突時の命名規則を決めておく必要があります。

「段階3：リソースと端末」では、ファイルサーバーの共有と NTFS の ACL、ローカルグループ、ユーザープロファイルに対して、まず `Add` モードでセキュリティ変換を実行します。この段階で旧 SID の ACE を残したまま新 SID の ACE を併記しておくため、移行済みのユーザーと未移行のユーザーが同じ共有フォルダーを同時に利用できます。ADMT ガイドではクライアント端末とメンバーサーバーを同じリソース移行段階に置いており[[17]](#ch75-ref-17)、どちらを先に移すかは業務影響と切り戻し範囲の兼ね合いで決めます。メンバーサーバーを先に移すと、移行元ドメインに残る多数の端末から新ドメイン上の共有やアプリへ信頼越しにアクセスする経路や SPN・DNS 解決の切り替えが先行します。このため、クライアント端末を先に移行先ドメインへ参加し直し、影響範囲の大きいメンバーサーバーを終盤に切り替える計画もあります。移行先ドメインの[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）も事前に設計しておき、端末の再参加直後に意図しないセキュリティ設定やスクリプトが適用されないよう、段階移行用の[組織単位](../GLOSSARY.md#term-ou)（OU）構成を用意します。

最後の「段階4：収束と撤去」では、全ユーザーと端末が移行先アカウントで業務できることを確認したうえで、リソースの ACL に対して `Replace` または `Remove` モードのセキュリティ変換を実行し、旧 SID の ACE を取り除きます。旧 SID への依存がゼロになった段階で、信頼の SID フィルタリング設定を既定の厳格な状態へ戻し、移行先オブジェクトの `sIDHistory` 属性を消去します。移行元フォレストが不要であれば、最後に信頼を削除して旧 DC を降格します。

さらに詳しく：[3.3 トークン肥大化・プロファイル変換・端末移行の内部影響](#ch75-token-bloat-profiles)

実機で確かめる：[4.2 フォレスト信頼とフォレスト内信頼の属性を Get-ADTrust で確認する](#ch75-observe-adtrust)

<a id="ch75-intra-vs-inter" name="ch75-intra-vs-inter"></a>

### 2.2 フォレスト内移動とフォレスト間移行の違い

同じ「ドメインをまたぐ移行」であっても、同一フォレスト内のドメイン間移動（Intra-Forest Migration）と、異なるフォレスト間の移行（Inter-Forest Migration）では、ディレクトリ内部の動作が根本的に異なります。[図75-4](#figure-75-forest-restructuring-migration-04)は、両者の識別子の変化とオブジェクト実体数の違いを対比したものです。

<a id="figure-75-forest-restructuring-migration-04" name="figure-75-forest-restructuring-migration-04"></a>

![図75-4 フォレスト内移動とフォレスト間移行の識別子と実体数の違い](../images/75-forest-restructuring-migration-04.png)

**図75-4**　フォレスト内移動とフォレスト間移行の識別子と実体数の違い

[図75-4](#figure-75-forest-restructuring-migration-04)に示したフォレスト内移動では、`Move-ADObject` コマンドレット（または旧来の `movetree`）を使い、移動元と移動先の各ドメインの [RID マスター](../GLOSSARY.md#term-rid-master)どうしでオブジェクト実体そのものを移動先ドメインへ移します[[14]](#ch75-ref-14)[[15]](#ch75-ref-15)。移動が完了すると移動元ドメインからオブジェクトは消え、フォレスト全体を通じて常に1つの実体しか存在しません。このとき `objectGUID` とパスワードハッシュはそのまま維持され、移動先ドメインで新しい `objectSID` が割り当てられると同時に、元の `objectSID` が自動で `sIDHistory` へ書き込まれます。フォレスト内移動では[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）の一貫性を保つ必要があるため、グローバルグループとそのメンバーを別々に移すときは、入れ子や所属関係が壊れないようクローズドセット（閉じた集合）としてまとめて移動するか、一時的にユニバーサルグループへ変換して移す設計が求められます。切り戻しが必要になった場合は、単に旧アカウントへ戻すのではなく、逆方向の再移動を実行します。

これに対してフォレスト間移行では、スキーマと構成パーティションが異なる別フォレストへ移るため、オブジェクトを「移動」することはできず、移行先フォレストに新しいオブジェクトを複製（Clone）して作成します[[1]](#ch75-ref-1)[[2]](#ch75-ref-2)。そのため、移行後も移行元フォレストに旧オブジェクトがそのまま残り、移行元と移行先の両方に実体が並行存在します。移行先オブジェクトには新しい `objectGUID` と新しい `objectSID` が発行され、パスワードや一般属性は移行ツールやスクリプトで別途同期します。旧 SID を移行先の `sIDHistory` へ追加するには、`DsAddSidHistory` API（`IDL_DRSAddSidHistory`、[3.1節](#ch75-drs-add-sid-history)）を明示的に呼び出します[[2]](#ch75-ref-2)[[3]](#ch75-ref-3)。実体が2つに分かれるため、移行期間中の属性変更（部署異動やパスワード変更など）をどちらが正として同期するかを決める必要があります。反面、切り替え直後に業務アプリケーションで障害が起きた場合でも、利用者のサインイン先を移行元アカウントへ戻して迅速に切り戻せるという運用の利点があります。

| 比較項目 | フォレスト内移動（Intra-Forest） | フォレスト間移行（Inter-Forest） |
| --- | --- | --- |
| 基本動作 | オブジェクト実体の移動（`Move-ADObject`） | 別オブジェクトの複製（Clone）と属性同期 |
| 移行後のオブジェクト数 | フォレスト内に1実体のみ（移動元は消滅） | 移行元と移行先に2実体が並行存在 |
| `objectGUID` | 移動前の値をそのまま維持 | 移行先で新しいグローバル一意識別子（GUID）を発行 |
| `objectSID` | 移動先ドメインで新規発行 | 移行先ドメインで新規発行 |
| `sIDHistory` の付与 | 移動時に RID マスター処理で自動追加 | `DsAddSidHistory` 呼び出しで明示的に追加 |
| パスワード | そのまま引き継がれる | 別途転送または移行先で再設定が必要 |
| 切り戻しの方法 | 逆方向への再移動が必要 | 移行元の既存アカウントへサインイン先を戻す |

さらに詳しく：[3.1 IDL_DRSAddSidHistory のプロトコル要件とスキーマ保護](#ch75-drs-add-sid-history)、[3.4 ハイブリッド環境での mS-DS-ConsistencyGuid 整合](#ch75-hybrid-consistencyguid)

<a id="ch75-sidhistory-and-filtering" name="ch75-sidhistory-and-filtering"></a>

### 2.3 sIDHistory・セキュリティ変換と SID フィルタリングの境界

移行先のアカウントに `sIDHistory` を書き込んだだけでは、移行元のリソースへアクセスできるとは限りません。認証の処理では、アカウント側の[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）が PAC の `ExtraSids` 配列へ `sIDHistory` を組み込み、そのチケットが信頼境界を越える際にリソース側 DC が SID フィルタリングで通過可否を判定します[[5]](#ch75-ref-5)[[6]](#ch75-ref-6)。[図75-5](#figure-75-forest-restructuring-migration-05)に、`sIDHistory` がアクセス判定に届くまでの流れを示します。

<a id="figure-75-forest-restructuring-migration-05" name="figure-75-forest-restructuring-migration-05"></a>

![図75-5 sIDHistory によるアクセス継続と信頼境界の SID フィルタリング評価](../images/75-forest-restructuring-migration-05.png)

**図75-5**　sIDHistory によるアクセス継続と信頼境界の SID フィルタリング評価

[図75-5](#figure-75-forest-restructuring-migration-05)で追えるように、移行元フォレスト A の旧アカウント（旧 SID `OLD-5109`）を移行先フォレスト B へ移して新アカウント（新 SID `NEW-2605`）を作成し、移行先アカウントの `sIDHistory` に `OLD-5109` を記録した場合を考えます。この利用者が移行先フォレスト B でサインインすると、B の KDC は `NEW-2605` と所属グループに加えて、ユーザー自身と所属グループの `sIDHistory`（`OLD-5109`）を PAC へ格納します。この利用者がフォレスト信頼（リソース側フォレストからアカウント側の移行先フォレスト B へ向かう発信信頼）を越えて別フォレストのリソースサーバーへ接続するとき、リソース側 DC が信頼設定に従って PAC 内の SID を検査します。既定の厳格な SID フィルタリング（`/enablesidhistory:no`、`CrossForest` 境界）では、信頼先フォレスト B の信頼情報（`FtInfo`、[3.2節](#ch75-trust-attributes-pac)）に登録されていないドメインの SID（リソース側フォレスト自身に由来する `OLD-5109`）が PAC から除外され、リソース側 DC の Security ログにイベント `4675`（`SIDs were filtered.`）が記録されます[[5]](#ch75-ref-5)[[10]](#ch75-ref-10)。その結果、リソースサーバーで生成される[アクセストークン](../GLOSSARY.md#term-access-token)に旧 SID が含まれず、旧 ACL に一致しないためアクセスは拒否されます。

一方、リソース側フォレストの発信信頼で `/enablesidhistory:yes`（`TRUST_ATTRIBUTE_TREAT_AS_EXTERNAL`）を設定した移行期間中は、信頼境界の評価が `External` 境界へ切り替わります[[5]](#ch75-ref-5)[[7]](#ch75-ref-7)[[16]](#ch75-ref-16)。`[MS-PAC]` 4.1.2.2 の規則上、RID `1000` 未満の特権・予約 SID（`ForestSpecific`／`DomainSpecific`）や、PAC の `LogonDomainId` がリソース側フォレスト自身を指すなりすましは引き続き遮断されます。これに対し、他ドメインに由来する一般 SID（RID `1000` 以上、リソース側フォレスト内の別ドメインである子ドメインの一般 SID を含む）は `External` 境界では除外されず `sIDHistory` として通過します（[3.2節](#ch75-trust-attributes-pac)、[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)）[[5]](#ch75-ref-5)。

したがって、移行元フォレスト A に残っているリソースサーバーへ移行先フォレスト B のアカウントから安全にアクセスさせるには、信頼緩和に頼り続けず、リソース側 DACL へ B の新 SID（`NEW-2605`）を `Add` モードで併記するセキュリティ変換が不可欠です。リソースサーバー自体を B へ移した後は同一フォレスト内のため、`sIDHistory` の `OLD-5109` が境界を越えずに旧 ACL と一致します。

この仕組み上、旧リソースへのアクセスを確実に切り替え、なおかつ `sIDHistory` への依存を断つには、セキュリティ変換の3つのモードを段階的に使い分ける必要があります。

| モード | 使う時期 | 動作と注意 |
| --- | --- | --- |
| `Add` | 共存期 | ファイルシステム、共有権限、レジストリ、ローカルグループ、ユーザープロファイルの DACL にある旧 SID の ACE をそのまま残し、対応する新 SID の ACE を追加します。移行前の旧アカウントと移行後の新アカウントの双方が同時にアクセスできるため、部門ごとの段階移行に不可欠です。 |
| `Replace` | 切替完了後 | 旧 SID の ACE を新 SID の ACE へ置き換えます。すでに `Add` モードで新 SID を追加済みの環境では、`Remove` モードを使って旧 SID の ACE だけを削除する運用も採られます。 |
| `Remove` | 最終撤去 | マッピング表に含まれる旧 SID の ACE をすべて削除します。実行前に全ユーザーとサービスが新アカウントへ切り替わっていることを監査ログで確認しないと、残存する旧アカウントのアクセスが一斉に止まります。 |

SID フィルタリングを緩和すると、セキュリティ境界が緩みます。[図75-6](#figure-75-forest-restructuring-migration-06)は、信頼境界を緩めた状態で移行元フォレストが侵害されたときに成立する権限昇格の経路を示しています。

<a id="figure-75-forest-restructuring-migration-06" name="figure-75-forest-restructuring-migration-06"></a>

![図75-6 SID フィルタリング緩和による Tier 0 信頼境界の拡大リスク](../images/75-forest-restructuring-migration-06.png)

**図75-6**　SID フィルタリング緩和による Tier 0 信頼境界の拡大リスク

[図75-6](#figure-75-forest-restructuring-migration-06)が示すように、外部信頼で検疫を無効化（`netdom trust /quarantine:no`）したり、フォレスト信頼で `sIDHistory` の受け入れを有効化（`netdom trust /enablesidhistory:yes`）したりすると、信頼する側のフォレストが、信頼される側（アカウント側）の管理者が主張する任意ドメインの一般 SID（RID 1000 以上）を境界で止められなくなります[[5]](#ch75-ref-5)[[6]](#ch75-ref-6)[[7]](#ch75-ref-7)。たとえば段階移行の共存期に、移行先フォレスト（リソース側）から移行元フォレスト（アカウント側）へ向かう信頼（双方向信頼を含む）でフィルタリングを緩めている構成（[図75-6](#figure-75-forest-restructuring-migration-06)の経路）では、移行元フォレストの DC が侵害されて `krbtgt` や信頼鍵が奪われると、攻撃者は移行元側で偽造した紹介チケットの `ExtraSids` へ、RID `1000` 以上の高権限カスタムグループやサービスアカウント（第3ドメインや移行先フォレスト内ドメインのカスタム管理グループなど）の SID を埋め込めます。本節の例のように、移行元フォレスト（リソース側）から移行先フォレスト（アカウント側）へ向かう発信信頼で `/enablesidhistory:yes` を設定している構成では向きが逆になり、信頼先である移行先フォレストの DC 侵害が、移行元フォレストのリソース側への権限昇格につながります。RID `1000` 未満の組み込み特権 SID はなお除外されますが、RID `1000` 以上の高権限グループやアカウントの SID が通過するため、信頼する側フォレストでの権限昇格につながります。言い換えれば、SID フィルタリングを緩めている間は、信頼される側の DC や管理者が信頼する側フォレストの **Tier 0 コントロール プレーンと同等の信頼水準** を持つことになります（Tier 0 の定義と分離原則は[第64章 1.3節](64-tier-model.md#ch64-administrative-boundaries)）。そのため、次の3点を運用ルールとして固定する必要があります。

1. 通常のアクセス障害の回避策として `/quarantine:no` や `/enablesidhistory:yes` を使わず、移行計画書に開始日・終了日・対象 SID の範囲を明記する。
2. 移行元フォレストにすでに侵害の疑いがある環境（クリーン ソースへの避難移行など）では、信頼の緩和と `sIDHistory` の利用自体を避け、ACL の事前再設計と新規権限付与で移行する。
3. セキュリティ変換の `Replace`／`Remove` を完了した直後に `/enablesidhistory:no`（または `/quarantine:yes`）へ戻し、移行先オブジェクトの `sIDHistory` 属性をすべて消去する。

さらに詳しく：[3.2 信頼属性フラグと MS-PAC 境界種別の評価規則](#ch75-trust-attributes-pac)、[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)、[第64章 1.3節](64-tier-model.md#ch64-administrative-boundaries)

実機で確かめる：[4.2 フォレスト信頼とフォレスト内信頼の属性を Get-ADTrust で確認する](#ch75-observe-adtrust)、[4.3 netdom trust で SID 履歴の受け入れを切り替え、トークンとイベント 4675 の違いを確認する](#ch75-observe-netdom)

<a id="ch75-tooling-and-hybrid" name="ch75-tooling-and-hybrid"></a>

### 2.4 移行ツールの変遷と現行アーキテクチャ

AD 間移行の実務では、旧来の無償ツールである ADMT 3.2 と PES 3.1 に代わり、現行の Windows Server 2022／2025 とハイブリッド環境では、標準プロトコルと商用ツール、クラウドとの整合を組み合わせた構成が一般的です。[図75-7](#figure-75-forest-restructuring-migration-07)に、旧来の ADMT 3.2 と PES 3.1 の構成と、現行の運用構成を対比します。

<a id="figure-75-forest-restructuring-migration-07" name="figure-75-forest-restructuring-migration-07"></a>

![図75-7 ADMT 3.2／PES 3.1 の歴史的構成と現行の移行アーキテクチャ](../images/75-forest-restructuring-migration-07.png)

**図75-7**　ADMT 3.2／PES 3.1 の歴史的構成と現行の移行アーキテクチャ

[図75-7](#figure-75-forest-restructuring-migration-07)のとおり、ADMT 3.2 と PES 3.1 は、Microsoft が無償で提供してきた移行ツールです[[18]](#ch75-ref-18)。ADMT 3.2 は移行先側にインストールしたコンソールと SQL Server データベースで対象オブジェクトの対応表を管理し、アカウント複製、`DsAddSidHistory` の呼び出し、端末やメンバーサーバーへのエージェント配布によるセキュリティ変換（`Add`／`Replace`／`Remove`）とドメイン再参加を一括で実行します。PES 3.1 は移行元の DC に常駐し、事前に生成した暗号鍵ファイル（`.pes`）を用いて移行元アカウントのパスワードハッシュを暗号化して転送していました。

しかし、ADMT 3.2 は現行の OS 向けには更新されていません。Learn は、Windows Server 2012 R2、2016、2019、2022 と Windows 8.1、10、11 を、ADMT が対応する更新を受けていない OS として挙げています。ADMT 3.2 のコードベースは非推奨で、セキュリティ修正も不具合修正も提供されず、サポートは best effort です。現行 OS の既定のセキュリティ設定とも互換性がありません[[18]](#ch75-ref-18)。さらに、現代の企業環境では [Microsoft Entra ID](../GLOSSARY.md#term-entra-id) と Microsoft 365 が業務の中心にあり、オンプレミスのアカウント移行だけでなくクラウド側の ID・メールボックス・端末管理（Intune）との整合が同時に求められます。

そのため、現行の Windows Server 2022／2025 環境における大規模な再編では、次の3つの要素を組み合わせる構成が一般的です。第1に、Windows OS の標準プロトコルである `IDL_DRSAddSidHistory`（`DsAddSidHistory`）と PowerShell を基盤にします。大規模環境では商用移行ツール（Quest Migration Manager for Active Directory など）を併用し、差分同期、ロールバック、セキュリティ変換を一元制御します。第2に、PES のように移行元 DC へ旧式エージェントを導入してパスワードハッシュを取り出す代わりに、移行時の初期パスワード再発行と初回サインイン時変更を採ります。あわせて、Microsoft Entra ID のパスワードレス認証（[Windows Hello for Business](../GLOSSARY.md#term-whfb) や FIDO2）へ切り替えることで、パスワード同期の依存自体を減らせます。第3に、Microsoft Entra Connect Sync が使う `mS-DS-ConsistencyGuid` を移行元から移行先へ正確に引き継ぎ、クラウドユーザーが重複作成されたりソフト削除（孤立）されたりする事故を防ぎます[[8]](#ch75-ref-8)。

さらに詳しく：[3.1 IDL_DRSAddSidHistory のプロトコル要件とスキーマ保護](#ch75-drs-add-sid-history)、[3.4 ハイブリッド環境での mS-DS-ConsistencyGuid 整合](#ch75-hybrid-consistencyguid)、[3.5 ADMT の対応 OS・更新プログラム・信頼の暗号方式](#ch75-version-differences)

<a id="ch75-observations" name="ch75-observations"></a>

### 2.5 状態の確認に使う値とコマンド

再編の事前点検や障害切り分けでは、信頼オブジェクトのフラグ、スキーマ属性、移行元 DC のレジストリと監査設定、セキュリティイベントログを組み合わせて確認します。

| 確認対象の値・記録 | 何を示すか | 確認コマンド・ログ | 関連する節 |
| --- | --- | --- | --- |
| `ForestTransitive`・`SIDFilteringQuarantined` | 信頼がフォレスト推移的か、外部検疫が有効か | `Get-ADTrust -Filter *` | [2.3節](#ch75-sidhistory-and-filtering)、[3.2節](#ch75-trust-attributes-pac)、[4.2節](#ch75-observe-adtrust) |
| `/quarantine`・`/enablesidhistory` の応答 | 信頼境界での検疫状態と `sIDHistory` 受け入れ有無 | `netdom trust <自ドメイン> /domain:<相手> /enablesidhistory` | [2.3節](#ch75-sidhistory-and-filtering)、[4.3節](#ch75-observe-netdom) |
| `sIDHistory` のスキーマ定義 | 多値属性であること（`isSingleValued = False`）とインデックス設定（`searchFlags = 1`） | `Get-ADObject -SearchBase (Get-ADRootDSE).schemaNamingContext` | [3.1.1節](#ch75-observe-sidhistory-schema) |
| `TcpipClientSupport` とアカウント管理監査 | `DsAddSidHistory` が要求するリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）over TCP と監査前提の充足 | `Get-ItemProperty 'HKLM:\...\Control\Lsa'`、`auditpol /get` | [3.1.2節](#ch75-observe-prereq-audit) |
| Security ログのイベント `4675`・`4765`・`4766` | 信頼境界での SID 除外と、`sIDHistory` 追加の成功・失敗 | `Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = ... }` | [3.1節](#ch75-drs-add-sid-history)、[4.4節](#ch75-diagnosis) |
| `mS-DS-ConsistencyGuid` の値 | Microsoft Entra Connect Sync が使う不変の Source Anchor | `Get-ADUser -Properties mS-DS-ConsistencyGuid` | [3.4節](#ch75-hybrid-consistencyguid) |

<a id="ch75-details" name="ch75-details"></a>

## 3. 詳細：DsAddSidHistory のプロトコル要件・トークン肥大化・ハイブリッド整合

<a id="ch75-drs-add-sid-history" name="ch75-drs-add-sid-history"></a>

### 3.1 IDL_DRSAddSidHistory のプロトコル要件とスキーマ保護

前提：[2.2 フォレスト内移動とフォレスト間移行の違い](#ch75-intra-vs-inter)、[2.3 sIDHistory・セキュリティ変換と SID フィルタリングの境界](#ch75-sidhistory-and-filtering)

`sIDHistory` は高権限アカウントの SID を別アカウントへ付加できてしまう危険な属性であるため、AD DS のディレクトリサービス層とセキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）層は、通常の LDAP `Modify` 要求による `sIDHistory` への直接書き込みを拒否します[[2]](#ch75-ref-2)[[3]](#ch75-ref-3)。スキーマ上の `sIDHistory` 属性（`lDAPDisplayName = sIDHistory`）を照会すると、`isSingleValued = FALSE`（多値属性）、`systemOnly = FALSE`、`searchFlags = 1`（`fATTINDEX`：インデックス有効）と定義されています。`systemOnly` が `FALSE` であるにもかかわらず通常の LDAP 追加が通らないのは、ディレクトリサービスの内部検証ロジックが `sIDHistory` を特別に保護しているためです。追加は正規のディレクトリ複製サービス（DRS）RPC である `[MS-DRSR]` の `IDL_DRSAddSidHistory`（Win32 API の `DsAddSidHistory`）か、フォレスト内移動の内部処理経由でしか許可されません[[2]](#ch75-ref-2)[[3]](#ch75-ref-3)。一方で、移行完了後に不要となった `sIDHistory` の**削除**（値のクリア）は、適切な権限を持つ管理者が通常の LDAP 変更（`Set-ADUser -Identity <ユーザー> -Remove @{sIDHistory='<旧SID>'}` など）で実行できます。

`IDL_DRSAddSidHistory` を成功させるには、移行元と移行先の双方で次の厳格な前提条件をすべて満たす必要があります[[2]](#ch75-ref-2)[[3]](#ch75-ref-3)。[図75-8](#figure-75-forest-restructuring-migration-08)に、RPC 検証と監査記録の流れを示します。

<a id="figure-75-forest-restructuring-migration-08" name="figure-75-forest-restructuring-migration-08"></a>

![図75-8 IDL_DRSAddSidHistory の前提条件と RPC 検証・監査イベントの流れ](../images/75-forest-restructuring-migration-08.png)

**図75-8**　IDL\_DRSAddSidHistory の前提条件と RPC 検証・監査イベントの流れ

[図75-8](#figure-75-forest-restructuring-migration-08)が示すとおり、`IDL_DRSAddSidHistory` の実行には移行元・移行先の双方で次の前提条件と監査設定が必要です。

1. **移行元ドメインの `<SourceDomain>$$$` ローカルグループ**：移行元ドメインの NetBIOS 名の末尾に `$$$` を付けた空のドメインローカルグループ（例：`CONTOSO$$$`）を移行元ドメインに作成します[[2]](#ch75-ref-2)[[3]](#ch75-ref-3)。`IDL_DRSAddSidHistory` は移行元のプライマリドメインコントローラー（PDC）エミュレーター上で、移行対象のユーザーとグローバルグループをこのグループへ追加してから削除します。この操作で移行元ドメインに追加と削除の監査イベントが記録されるため、グループは呼び出しの前に作成しておく必要があります。
2. **移行元 PDC エミュレーターの `TcpipClientSupport = 1`**：移行元 [PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)で、レジストリキー `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` の DWORD 値 `TcpipClientSupport` を `1` に設定し、再起動します[[2]](#ch75-ref-2)。既定ではこの値が存在しないため、移行先 DC が RPC over TCP で移行元 PDC エミュレーターの SAM へ問い合わせる通信が成立しません。
3. **移行元・移行先の双方でのアカウント管理監査**：移行元 PDC エミュレーターと移行先 DC の両方で、[高度な監査ポリシー](../GLOSSARY.md#term-advanced-audit-policy)の `Account Management`（アカウント管理）にある 2 つのサブカテゴリ、`User Account Management`（ユーザーアカウント管理）と `Security Group Management`（セキュリティグループ管理）について、**成功と失敗**の監査を有効にします[[2]](#ch75-ref-2)[[11]](#ch75-ref-11)[[12]](#ch75-ref-12)。監査が無効のままだと `IDL_DRSAddSidHistory` は書き込みを拒否し、移行先 DC の Security ログにイベント `4766`（SID 履歴追加の失敗）を記録します。
4. **呼び出し元の権限と重複 SID の禁止**：呼び出し元は移行先ドメインの `Domain Admins` 相当の権限と、移行元ドメインの管理資格情報の双方を持つ必要があります[[2]](#ch75-ref-2)。さらに、追加しようとしている SID が移行先フォレスト内の既存オブジェクトの `objectSID` または `sIDHistory` にすでに存在する場合、衝突を防ぐため API は失敗します[[2]](#ch75-ref-2)[[3]](#ch75-ref-3)。
5. **ドメイン機能レベル（DFL）と監査イベントの記録**：移行先ドメインは Windows 2000 ネイティブ以上の機能レベル（現行の Windows Server 2016〜2025 では自動的に充足）である必要があります。追加が成功すると移行先 DC の Security ログにイベント `4765`（`SID History was added to an account.`）が、失敗するとイベント `4766`（`An attempt to add SID History to an account failed.`）が記録されます[[11]](#ch75-ref-11)[[12]](#ch75-ref-12)。

さらに詳しく：[3.6 設定値・既定値・上限の一覧](#ch75-values)

実機で確かめる：[4.4 移行時のアクセス拒否と sIDHistory 追加失敗を切り分ける](#ch75-diagnosis)

<a id="ch75-observe-sidhistory-schema" name="ch75-observe-sidhistory-schema"></a>

#### 3.1.1 sIDHistory 属性のスキーマ定義の表示

スキーマ パーティションの `sIDHistory` 属性定義（`attributeSchema`）は、`systemOnly = False` かつ多値・インデックス付きとして格納されています。

```powershell
$s = (Get-ADRootDSE).schemaNamingContext
Get-ADObject -SearchBase $s -LDAPFilter '(lDAPDisplayName=sIDHistory)' `
    -Properties lDAPDisplayName,isSingleValued,systemOnly,searchFlags |
    Format-Table lDAPDisplayName,isSingleValued,systemOnly,searchFlags -AutoSize
```

<a id="ch75-screen-verify-69-03" name="ch75-screen-verify-69-03"></a>

![画面75-1 スキーマ パーティション上の sIDHistory 属性定義](../images/captures/VERIFY-72-03.png)

**画面75-1**　スキーマ パーティション上の sIDHistory 属性定義

[画面75-1](#ch75-screen-verify-69-03)に表示される `sIDHistory` の1行の各属性値は、次の性質を示しています。

| 項目（属性） | 画面上の値 | 読み方 |
| --- | --- | --- |
| `lDAPDisplayName` | `sIDHistory` | LDAP フィルターや PowerShell から参照するときの属性名 |
| `isSingleValued` | `False` | 多値属性であり、複数回の移行を経たアカウントは複数の旧 SID を同時に保持できる |
| `systemOnly` | `False` | スキーマ上のシステム専用フラグは偽。ただし追加は DS 層の保護により `IDL_DRSAddSidHistory` などに限定され、通常の LDAP 変更は削除のみ可能 |
| `searchFlags` | `1` | ビット `0x1`（`fATTINDEX`）が立っており、`(sIDHistory=*)` や特定 SID による検索にインデックスを使える |

<a id="ch75-observe-prereq-audit" name="ch75-observe-prereq-audit"></a>

#### 3.1.2 TcpipClientSupport とアカウント管理監査の前提設定の表示

`IDL_DRSAddSidHistory`（`DsAddSidHistory`）の前提となる `TcpipClientSupport` レジストリ値とアカウント管理監査ポリシーの現在の状態は、DC 上で次のコマンドから取得できます。本番移行の事前点検では、移行元フォレストの PDC エミュレーターと移行先フォレストの DC の双方で照会してください。

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -Name TcpipClientSupport -ErrorAction SilentlyContinue |
    Select-Object TcpipClientSupport
auditpol /get /subcategory:"User Account Management","Security Group Management"
```

<a id="ch75-screen-verify-69-04" name="ch75-screen-verify-69-04"></a>

![画面75-2 TcpipClientSupport の未設定状態とアカウント管理監査の設定確認](../images/captures/VERIFY-72-04.png)

**画面75-2**　TcpipClientSupport の未設定状態とアカウント管理監査の設定確認

[画面75-2](#ch75-screen-verify-69-04)の上段（`Get-ItemProperty` の空出力）と下段（`auditpol /get` の出力）から読み取れる状態は次のとおりです。

| 確認項目 | 画面上の出力 | 読み方 |
| --- | --- | --- |
| `TcpipClientSupport`（`Control\Lsa`） | 出力なし（値が存在しない） | 既定では未設定。移行元 PDC エミュレーターとして `DsAddSidHistory` を受ける前に DWORD `1` を作成して再起動する必要がある |
| `Security Group Management` | `Success and Failure` | グループに対する変更の成功・失敗監査が有効であり、`IDL_DRSAddSidHistory` の監査前提を満たす |
| `User Account Management` | `Success and Failure` | ユーザーに対する変更の成功・失敗監査が有効であり、追加成功（`4765`）・追加失敗（`4766`）の記録前提を満たす |

<a id="ch75-trust-attributes-pac" name="ch75-trust-attributes-pac"></a>

### 3.2 信頼属性フラグと MS-PAC 境界種別の評価規則

前提：[2.3 sIDHistory・セキュリティ変換と SID フィルタリングの境界](#ch75-sidhistory-and-filtering)

信頼境界でどの SID を通過させ、どの SID を除外するかは、信頼ドメイン オブジェクト（TDO）の `trustAttributes` ビットマスク（`[MS-LSAD]`）と、それに対応する `[MS-PAC]` の境界種別の組み合わせで一意に決まります[[4]](#ch75-ref-4)[[5]](#ch75-ref-5)。[図75-9](#figure-75-forest-restructuring-migration-09)に、3つの主要フラグと MS-PAC 境界種別の対応を示します。

<a id="figure-75-forest-restructuring-migration-09" name="figure-75-forest-restructuring-migration-09"></a>

![図75-9 信頼属性フラグと MS-PAC 境界種別による通過 SID の違い](../images/75-forest-restructuring-migration-09.png)

**図75-9**　信頼属性フラグと MS-PAC 境界種別による通過 SID の違い

[図75-9](#figure-75-forest-restructuring-migration-09)に示した `trustAttributes` の3つの主要ビットは、それぞれ異なる運用操作で設定されます[[4]](#ch75-ref-4)[[7]](#ch75-ref-7)。

- **`TRUST_ATTRIBUTE_QUARANTINED_DOMAIN`（`0x00000004`）**：新規に作成した外部信頼（External Trust）へ既定で付与されます（`netdom trust /quarantine:yes` に相当）。`[MS-PAC]` では `QuarantinedExternal` 境界として評価され、直接信頼している相手ドメインの SID だけを通過させます[[5]](#ch75-ref-5)。第3ドメイン由来の `sIDHistory` はすべて除外され、リソース側 DC の Security ログにイベント `4675` が記録されます[[10]](#ch75-ref-10)。
- **`TRUST_ATTRIBUTE_FOREST_TRANSITIVE`（`0x00000008`）**：フォレスト信頼（Forest Trust）を示します。既定状態（`/enablesidhistory:no`）では `[MS-PAC]` の `CrossForest` 境界として評価され、相手フォレストの信頼情報（`msDS-TrustForestTrustInfo` / `FtInfo`）に登録された信頼対象ドメインの SID だけを通過させます[[5]](#ch75-ref-5)[[6]](#ch75-ref-6)。自フォレストの SID や第3フォレスト由来の `sIDHistory` は除外されます。
- **`TRUST_ATTRIBUTE_TREAT_AS_EXTERNAL`（`0x00000040`）**：フォレスト信頼に対して `netdom trust /enablesidhistory:yes` を実行すると付与され、SID フィルタリングの境界種別が `[MS-PAC]` 4.1.2.2 の `External` 境界として評価される状態へ切り替わります[[4]](#ch75-ref-4)[[5]](#ch75-ref-5)[[7]](#ch75-ref-7)[[16]](#ch75-ref-16)（外部信頼で `/quarantine:no` により `0x4` ビットを外した場合も、ビット構成は異なりますが同じく `External` 境界として評価されます）。`[MS-PAC]` 4.1.2.2 では、RID `1000` 未満の組み込み・予約 SID（`ForestSpecific`／`DomainSpecific` の `Administrator` RID `500` や `Domain Admins` RID `512`、`Enterprise Admins` RID `519` など）、`EDC`（`S-1-5-9`）、`AlwaysFilter`、および `LogonDomainId` が自フォレストのドメインを指す PAC は引き続き遮断される一方、SID の表で `S-1-5-21-<Domain>-R`（`R >= 1000`）の行に当たるエンドユーザー作成の一般 SID は、ドメインと External の境界では除外されません[[5]](#ch75-ref-5)。このため、`CrossForest` の `FtInfo` 検査で止まっていた他ドメイン由来の一般 SID（リソース側フォレスト内の別ドメインである子ドメインの一般 SID を含む）が `sIDHistory` として通過するようになります。

| `trustAttributes` ビット | `Get-ADTrust` での表示傾向 | `[MS-PAC]` 境界種別 | 通過する SID の範囲 | 除外される SID（イベント `4675`） |
| --- | --- | --- | --- | --- |
| `0x4`（`QUARANTINED_DOMAIN`） | `SIDFilteringQuarantined = True` | `QuarantinedExternal` | 直接信頼先ドメインの SID のみ | 相手以外の全ドメイン SID（`sIDHistory` 含む） |
| `0x8`（`FOREST_TRANSITIVE`、既定） | `ForestTransitive = True`、`SIDFilteringForestAware = False` | `CrossForest` | 相手フォレスト内（`FtInfo` 登録済み）のドメイン SID | `FtInfo` 外の全ドメイン SID（自フォレストのドメイン SID、第3フォレスト由来の `sIDHistory`） |
| `0x8` ＋ `0x40`（`TREAT_AS_EXTERNAL`） | `ForestTransitive = True`、`SIDFilteringForestAware = True` | `External` | 相手フォレスト内および他ドメインの一般 SID（RID `1000` 以上、リソース側フォレスト内の別ドメイン一般 SID を含む） | RID `1000` 未満の特権・予約 SID（`ForestSpecific`／`DomainSpecific`）、`AlwaysFilter`、`EDC`（また `LogonDomainId` が自フォレストを指す PAC は認証失敗） |

ここで実務上の誤解が起きやすいのが、`Get-ADTrust` の `SIDFilteringQuarantined` 列の読み方です。フォレスト信頼では既定で `SIDFilteringQuarantined = False` と表示されますが、これは「SID フィルタリングが無効」という意味ではなく、「外部信頼用の検疫ビット `0x4` が立っていない（代わりにフォレスト境界の `CrossForest` フィルタリングが働いている）」ことを表します。フォレスト信頼で `sIDHistory` の受け入れが有効かどうかは、`netdom trust <自ドメイン> /domain:<相手> /enablesidhistory` または `SIDFilteringForestAware` プロパティで確かめる必要があります（[4.2節](#ch75-observe-adtrust)、[4.3節](#ch75-observe-netdom)）。

さらに詳しく：[3.6 設定値・既定値・上限の一覧](#ch75-values)、[第29章 3.1.5節](29-trusts.md#ch29-pac-and-sid-filtering-54835a6)

実機で確かめる：[4.2 フォレスト信頼とフォレスト内信頼の属性を Get-ADTrust で確認する](#ch75-observe-adtrust)、[4.3 netdom trust で SID 履歴の受け入れを切り替え、トークンとイベント 4675 の違いを確認する](#ch75-observe-netdom)

<a id="ch75-token-bloat-profiles" name="ch75-token-bloat-profiles"></a>

### 3.3 トークン肥大化・プロファイル変換・端末移行の内部影響

前提：[2.1 段階移行の4段階とオブジェクト移行の依存順序](#ch75-migration-order)、[2.3 sIDHistory・セキュリティ変換と SID フィルタリングの境界](#ch75-sidhistory-and-filtering)

`sIDHistory` は共存期間にアクセスを維持するために使えますが、移行後も消去せずに放置したり、複数回の企業統合で履歴を重ねたりすると、認証と端末運用の複数の層で上限や整合性の問題が現れます。[図75-10](#figure-75-forest-restructuring-migration-10)に、トークン肥大化の要因と影響、対策の関係を示します。

<a id="figure-75-forest-restructuring-migration-10" name="figure-75-forest-restructuring-migration-10"></a>

![図75-10 sIDHistory 蓄積による Kerberos PAC・トークン肥大化と対策](../images/75-forest-restructuring-migration-10.png)

**図75-10**　sIDHistory 蓄積による Kerberos PAC・トークン肥大化と対策

[図75-10](#figure-75-forest-restructuring-migration-10)にあるとおり、`sIDHistory` の蓄積は PAC のサイズと SID 総数の上限へ直接影響します。

#### 3.3.1 Kerberos PAC と `MaxTokenSize` の肥大化

ユーザーがサインインすると、KDC はユーザー自身の `sIDHistory` に加えて、そのユーザーが所属するすべてのセキュリティグループ（ユニバーサル、グローバル、ドメインローカル）の `sIDHistory` も展開して PAC の `ExtraSids` 配列へ格納します[[9]](#ch75-ref-9)。`sIDHistory` の SID は同一ドメイン内のグループ SID のように8バイトの RID 圧縮形式にはならず、完全なドメイン SID を含むため **1件あたり約40バイト** を消費します[[9]](#ch75-ref-9)。たとえば、あるユーザーが200個のグループに所属しており、各グループが過去の2回の再編で2件ずつの `sIDHistory` を抱えていると、履歴だけで400個の SID（約 16 KB）がトークンへ上乗せされます。

肥大化すると、次の3つの上限に順に達します。第1に、Kerberos の UDP パケット上限（`MaxPacketSize`、既定 `1,465` バイト）を超えると、クライアントは UDP 88番から TCP 88番へフォールバックして再送します（[第31章 3.3節](31-kerberos.md#ch31-messages-and-transport)）。第2に、セキュリティサポートプロバイダーインターフェイス（SSPI）のトークンバッファー上限（`MaxTokenSize`）は、Windows Server 2012／Windows 8 以降で既定 **`48,000` バイト**です。`48,000` バイトを超える値では IIS でエラーが起きることがあり、`65,535` バイトを超える値にも既知の問題があります[[9]](#ch75-ref-9)。トークンがこの上限を超えると、グループポリシーオブジェクト（GPO）の適用失敗、サーバーメッセージブロック（SMB）接続エラー、Internet Information Services（IIS）での `HTTP 400 Bad Request`（`MaxFieldLength` や `MaxRequestBytes` 超過）が起きます[[9]](#ch75-ref-9)。第3に、ローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）がアクセストークンへ格納できる SID の総数上限（**`1,024` 個**）を超えると、ログオン自体が失敗します。約 `1,010` グループ以上で失敗するおそれがあり、正確な数はログオンの種類と OS で変わります[[9]](#ch75-ref-9)（[第34章](34-security-principals.md#ch34-membership-expansion)）。`MaxTokenSize` の引き上げは全端末・全サーバー・Web サーバーへの設定波及を伴う暫定処置に過ぎないため、セキュリティ変換（`Replace`／`Remove`）の完了後に `sIDHistory` を消去し、不要なグループを整理することが根本対策になります。

#### 3.3.2 ユーザープロファイル変換と端末移行時のローカル影響

クライアント端末やメンバーサーバーを移行先ドメインへ参加し直す際、単にドメイン参加先を変えるだけでは、移行先ユーザーでサインインしたときに新しい空のユーザープロファイルが作られてしまいます。既存のローカル プロファイルを引き継ぐには、プロファイルレジストリ（`HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList`）の SID キー、`NTUSER.DAT` のレジストリ ACL、`C:\Users\<ユーザー>` 配下のファイル ACL を移行先の新 SID へ変換する処理が必要です。自動化ツールや Windows Management Instrumentation（WMI）の `Win32_UserProfile` クラスにある `ChangeOwner` メソッドを用いると、プロファイルの所有者と関連 ACL を新 SID へまとめて切り替えられます。

同時に、端末移行では、旧 SID や旧ドメインの名前に結びついた次の3つの設定とデータへの影響を確認します。第1に、端末のローカル `Administrators` や `Remote Desktop Users` グループに旧ドメインのユーザーやグループが登録されている場合、セキュリティ変換で新 SID へ更新しておかないと移行後に管理権限を失います。第2に、データ保護 API（DPAPI）で保護された資格情報（資格情報マネージャー、ブラウザー保存パスワード、暗号化ファイルシステムの鍵など）は、ユーザーのマスター鍵に紐づいています。ユーザーが別のドメインへ移って SID が変わったとき、`CryptUpdateProtectedState` 関数は、旧 SID または移行前のパスワードを使って古いマスター鍵を現在のユーザーの鍵へ移行できます[[21]](#ch75-ref-21)。移行できなかった鍵で保護されたデータは開けなくなるおそれがあるため、重要データは事前にエクスポートまたはクラウド同期へ逃がしておくと安全です。第3に、[Active Directory 証明書サービス](../GLOSSARY.md#term-ad-cs)（AD CS）が発行したユーザー証明書やコンピューター証明書には旧ドメインの UPN や DNS 名が含まれます。さらに[強い証明書マッピング](../GLOSSARY.md#term-strong-certificate-mapping)（`altSecurityIdentities` や SID 拡張 `1.3.6.1.4.1.311.25.2`）が有効な環境では旧 SID の証明書が拒否されるため、移行先フォレストの証明機関（[CA](../GLOSSARY.md#term-ca)）から再登録（自動登録の再実行）を行う設計にします。

さらに詳しく：[3.6 設定値・既定値・上限の一覧](#ch75-values)、[第34章](34-security-principals.md#ch34-membership-expansion)

<a id="ch75-hybrid-consistencyguid" name="ch75-hybrid-consistencyguid"></a>

### 3.4 ハイブリッド環境での mS-DS-ConsistencyGuid 整合

前提：[2.2 フォレスト内移動とフォレスト間移行の違い](#ch75-intra-vs-inter)、[2.4 移行ツールの変遷と現行アーキテクチャ](#ch75-tooling-and-hybrid)

オンプレミスの AD DS を Microsoft Entra Connect Sync（以降は Entra Connect と呼びます）で Microsoft Entra ID へ同期している環境では、フォレスト間移行のときにクラウド側ユーザーとの結合に使う Source Anchor をどう維持するかが成否を分けます。以下の手順は、同期スケジューラーの操作とメタバースでの再結合を含むため、Entra Connect Sync を前提とします。[図75-11](#figure-75-forest-restructuring-migration-11)に、`mS-DS-ConsistencyGuid` を使って無停止で同期元を切り替える流れを示します。

<a id="figure-75-forest-restructuring-migration-11" name="figure-75-forest-restructuring-migration-11"></a>

![図75-11 ハイブリッド環境での mS-DS-ConsistencyGuid 引き継ぎと同期整合](../images/75-forest-restructuring-migration-11.png)

**図75-11**　ハイブリッド環境での mS-DS-ConsistencyGuid 引き継ぎと同期整合

[図75-11](#figure-75-forest-restructuring-migration-11)のとおり、現行の Microsoft Entra Connect Sync は既定の Source Anchor として `mS-DS-ConsistencyGuid`（16バイトのオクテット文字列）を採用しています[[8]](#ch75-ref-8)（[第73章 2.3節](73-hybrid-identity-entra-connect.md#ch73-source-anchor)）。初回同期時にこの属性が空であれば、Entra Connect がオンプレミスの `objectGUID` の値を `mS-DS-ConsistencyGuid` へ書き戻し、それを Base64 エンコードした値をクラウド側の `immutableId` として結合します[[8]](#ch75-ref-8)。フォレスト間移行では移行先に別の `objectGUID` が発行されるため、`objectGUID` を Source Anchor にしていたり、`mS-DS-ConsistencyGuid` を転写せずに新ユーザーを同期対象へ入れたりすると結合が切れます。その結果、Entra Connect が移行先ユーザーを別の新規ユーザーとして重複作成するか、旧ユーザーを同期スコープ外にした瞬間に既存クラウドユーザー（とメールボックス・ライセンス）をソフト削除してしまいます。本番切り替えの前には、Entra Connect のステージングモード サーバーでプレビューを実行し、エクスポート予定が「削除＋追加」ではなく既存オブジェクトへの「更新（再結合）」になっていることを確認します。

無停止で同期元を移行元フォレストから移行先フォレストへ切り替えるには、次の手順を厳密な順序で実行します[[8]](#ch75-ref-8)。

1. 移行前に、移行元フォレストの同期対象ユーザーすべてに `mS-DS-ConsistencyGuid` が入っていることと、Entra Connect の Source Anchor が `mS-DS-ConsistencyGuid` であることを確認する。あわせて、手順 2 の転写の前に、移行先フォレストを Entra Connect の接続先ディレクトリへ追加し、Source Anchor を同じ `mS-DS-ConsistencyGuid` にしておく。追加時に `mS-DS-ConsistencyGuid` が入ったオブジェクトが接続先にあるとウィザードがエラーを返すため、ほかのアプリケーションが使っていないと確かめたうえで、`/SkipLdapSearch` を付けてウィザードを起動する。
2. 移行先フォレストに作成した新ユーザーに対し、移行元ユーザーの `mS-DS-ConsistencyGuid` のバイナリー値（16バイト）をそのまま転写する。この時点では、新ユーザーをまだ Entra Connect の同期スコープ外の OU に置いておく。
3. Entra Connect の同期スケジューラーを一時停止（`Set-ADSyncScheduler -SyncCycleEnabled $false`）し、移行元ユーザーを同期スコープ外の OU へ移動すると同時に、転写済みの移行先ユーザーを同期スコープ内の OU へ移動する。
4. 同期を実行すると、Entra Connect はメタバース内で同一の `mS-DS-ConsistencyGuid`（同じ Base64 `immutableId`）を持つ移行先ユーザーへ既存のクラウド オブジェクトを再結合し、Exchange Online メールボックスやライセンスを途切れさせずに所有元を移行先フォレストへ切り替える。

さらに詳しく：[第73章 2.3節](73-hybrid-identity-entra-connect.md#ch73-source-anchor)

<a id="ch75-version-differences" name="ch75-version-differences"></a>

### 3.5 ADMT の対応 OS・更新プログラム・信頼の暗号方式

前提：[2.4 移行ツールの変遷と現行アーキテクチャ](#ch75-tooling-and-hybrid)、[3.1 IDL_DRSAddSidHistory のプロトコル要件とスキーマ保護](#ch75-drs-add-sid-history)、[3.2 信頼属性フラグと MS-PAC 境界種別の評価規則](#ch75-trust-attributes-pac)

フォレスト間・ドメイン間の移行を支える `IDL_DRSAddSidHistory` と信頼の SID フィルタリングは Windows Server 2000 以来の基盤仕様です。OS の版にかかわる事項として、次の 2 項目を押さえます。

| 項目 | 内容 |
| --- | --- |
| `MaxTokenSize` 既定値 | Windows Server 2012／Windows 8 以降で `48,000` バイト[[9]](#ch75-ref-9) |
| ADMT 3.2／PES 3.1 の位置づけ | Windows Server 2012 R2、2016、2019、2022 と Windows 8.1、10、11 に対応する更新がなく、コードベースは非推奨で、修正も提供されません。サポートは best effort です。現行の環境では、標準 API、商用ツール、クラウド移行を採用します[[18]](#ch75-ref-18) |

PAC の署名検証の強化は、Windows Server の版ではなく、更新プログラムの適用段階で決まります。KB5020805（CVE-2022-37967）では、2022年11月8日以降の更新で PAC バッファーへ署名が追加され、2022年12月13日以降の更新で監査モードが既定になり、2023年7月11日以降の更新で強制モードが既定になり、2023年10月10日以降の更新で監査モードがなくなります。新しい PAC 署名のない[サービス チケット](../GLOSSARY.md#term-service-ticket)は、完全な強制の後は認証が拒否されます。KB5020805 は、強制モードへ移す前にすべての DC を更新するよう求めているため、移行元フォレストに更新を適用していない DC があるときは、段階移行の前に更新を済ませます[[13]](#ch75-ref-13)（[第31章 3.5節](31-kerberos.md#ch31-pac-enforcement-and-filtering)）。

信頼をまたぐ紹介チケットでは、DC はクライアントと信頼の Kerberos 暗号方式を比べます。子ドメインと親ドメインの既定の信頼は RC4 に対応し、AES128／AES256 には対応しません。クライアントが RC4 を使えない構成では紹介チケットを作れず、認証が失敗します。`ksetup /setenctypeattr` で信頼へ AES128／AES256 を加えるか、信頼のプロパティの［The other domain supports Kerberos AES Encryption］を選んで対処します。Windows フォレスト信頼では双方が AES に対応するため、信頼上のチケット要求は AES を使います[[19]](#ch75-ref-19)。Windows Server 2025 以降の DC は RC4 の [TGT](../GLOSSARY.md#term-tgt) を発行しないため、RC4 にしか対応しない旧来の機器は Kerberos で認証できません。そうした機器が残る環境では、前の世代の Windows Server を DC に使う必要があります[[20]](#ch75-ref-20)。

さらに詳しく：[第31章 3.5節](31-kerberos.md#ch31-pac-enforcement-and-filtering)、[第74章 2.1節](74-windows-server-2025-migration.md#ch74-migration-prerequisites)

<a id="ch75-values" name="ch75-values"></a>

### 3.6 設定値・既定値・上限の一覧

前提：[2.1 段階移行の4段階とオブジェクト移行の依存順序](#ch75-migration-order)、[2.3 sIDHistory・セキュリティ変換と SID フィルタリングの境界](#ch75-sidhistory-and-filtering)

| 項目 | 値・既定値・上限 | 意味と運用の判断 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| 移行元前提グループ名 | `<SourceDomainNetBIOS>$$$`（空のドメインローカルグループ） | `IDL_DRSAddSidHistory` の実行前提（未作成だと失敗） | [3.1節](#ch75-drs-add-sid-history) | — |
| `TcpipClientSupport` | `HKLM\SYSTEM\CurrentControlSet\Control\Lsa`、DWORD `1`（既定は未設定） | 移行元 PDC エミュレーターで RPC over TCP の SAM 接続を許可（要再起動） | [3.1節](#ch75-drs-add-sid-history) | [3.1.2節](#ch75-observe-prereq-audit) |
| 監査前提サブカテゴリ | `User Account Management`、`Security Group Management`（成功・失敗） | 移行元 PDC エミュレーターと移行先 DC の双方で必須 | [3.1節](#ch75-drs-add-sid-history) | [3.1.2節](#ch75-observe-prereq-audit) |
| `sIDHistory` スキーマ属性 | `isSingleValued = False`、`systemOnly = False`、`searchFlags = 1` | 多値・インデックス付き。通常 LDAP 追加は DS 層で拒否 | [3.1節](#ch75-drs-add-sid-history) | [3.1.1節](#ch75-observe-sidhistory-schema) |
| `trustAttributes` 主要ビット | `0x4`（検疫）、`0x8`（フォレスト推移）、`0x40`（外部扱い） | MS-PAC の境界種別と通過 SID の範囲を決定 | [3.2節](#ch75-trust-attributes-pac) | [4.2節](#ch75-observe-adtrust)、[4.3節](#ch75-observe-netdom) |
| `netdom trust /enablesidhistory` | 既定 `no`（`SID history is disabled for this trust.`） | フォレスト信頼での `sIDHistory` 受け入れ切替。移行後は必ず `no` へ戻す | [2.3節](#ch75-sidhistory-and-filtering)、[3.2節](#ch75-trust-attributes-pac) | [4.3節](#ch75-observe-netdom) |
| `MaxTokenSize` 既定値 | `48,000` バイト（Windows Server 2012／Windows 8 以降）。`48,000` バイト超の値は IIS でエラーの原因になりうる。`65,535` バイト超の値にも既知の問題あり[[9]](#ch75-ref-9) | SSPI のトークンバッファー上限。`sIDHistory` の蓄積で超過すると、GPO の適用失敗、SMB 接続エラー、IIS の `HTTP 400` などが起きる | [3.3節](#ch75-token-bloat-profiles) | — |
| `MaxPacketSize` 既定値 | `1,465` バイト | Kerberos が UDP から TCP へ切り替わる目安サイズ | [3.3節](#ch75-token-bloat-profiles) | — |
| アクセストークン SID 上限 | `1,024` 個（約 `1,010` グループ以上で失敗するおそれ） | 超過するとログオン自体が失敗するハード上限 | [3.3節](#ch75-token-bloat-profiles) | — |
| `sIDHistory` 1件あたりの消費目安 | 約 `40` バイト／件 | ユーザー自身と所属グループの履歴がすべて PAC へ展開 | [3.3節](#ch75-token-bloat-profiles) | — |
| 関連セキュリティイベント | `4675`（SID 除外）、`4765`（SID 履歴追加成功）、`4766`（追加失敗） | 移行時のアクセス拒否と API 失敗の一次切り分けに使う | [3.1節](#ch75-drs-add-sid-history)、[3.2節](#ch75-trust-attributes-pac) | [4.4節](#ch75-diagnosis) |
| Entra Connect の Source Anchor | `mS-DS-ConsistencyGuid`（16バイト、Base64 化して `immutableId`） | 移行先へ同一値を転写してから同期スコープを切り替える | [3.4節](#ch75-hybrid-consistencyguid) | — |

<a id="ch75-hands-on" name="ch75-hands-on"></a>

## 4. 実機で確かめる：フォレスト信頼の SID フィルタリング比較と障害切り分け

<a id="ch75-ho-tools" name="ch75-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認環境は、フォレスト A（`ad.example.com`）のルート DC（`dc01`）、その子ドメイン（`eu.ad.example.com`、NetBIOS 名 `EMEA`）とのフォレスト内の双方向信頼、別フォレスト B（`contoso.net`、DC は `fdc01`）への発信フォレスト信頼で構成します（[図75-12](#figure-75-forest-restructuring-migration-12)）。この構成で、SID フィルタリングの既定状態、`/enablesidhistory` を切り替えたときのトークンとイベント `4675` の違い、障害切り分けの手順を比較します。

<a id="figure-75-forest-restructuring-migration-12" name="figure-75-forest-restructuring-migration-12"></a>

![図75-12 第4部の実機確認環境と信頼関係の構成](../images/75-forest-restructuring-migration-12.png)

**図75-12**　第4部の実機確認環境と信頼関係の構成

[図75-12](#figure-75-forest-restructuring-migration-12)に示す各ホストの役割と、使用する道具・権限は次の表のとおりです。

| ホスト名（例示） | 所属ドメイン | 役割 | 使用する道具と必要な権限 |
| --- | --- | --- | --- |
| `dc01` | `ad.example.com` | ルート DC（Windows Server 2025） | PowerShell（ActiveDirectory モジュール）、`netdom`、`Get-WinEvent`（Domain Admins または同等の読み取り権限、Security ログ照会は管理者権限の PowerShell） |
| `eu-dc01` | `eu.ad.example.com`（NetBIOS 名 `EMEA`） | 子ドメイン DC | フォレスト内双方向信頼の相手先（比較対象） |
| `fdc01` | `contoso.net` | 別フォレスト DC | フォレスト信頼（`Outbound`、`ForestTransitive = True`）の相手先 |

第4部のうち、[4.2節](#ch75-observe-adtrust)と[4.4節](#ch75-diagnosis)は現在の状態とログを読み取るだけの参照操作です。一方、[4.3節](#ch75-observe-netdom)では既定状態の参照に加えて、発信フォレスト信頼の `/enablesidhistory:yes` を一時的に有効化してトークンの SID 数とイベント `4675` の変化を確認し、直後に `/enablesidhistory:no` へ戻します。4.3節で使う試験用オブジェクトと状態変更の一覧は次のとおりです。

| 試験用のオブジェクト・設定 | 種類 | 準備・使用する節 | 片付け・戻し方 |
| --- | --- | --- | --- |
| `CONTOSO\mig-sidtest01`（`sIDHistory` に `EMEA\mig-src01` の SID を付与） | 移行先（アカウント側）フォレストの試験用ユーザー | [3.1節](#ch75-drs-add-sid-history)の `DsAddSidHistory` 前提（`EMEA$$$` グループ、`TcpipClientSupport = 1`、双方の監査）を満たして `EMEA\mig-src01` の SID を付与し、[4.3節](#ch75-observe-netdom)で認証テストに使用 | 確認後に `sIDHistory` を消去し、`CONTOSO\mig-sidtest01` と `EMEA\mig-src01` を削除（`EMEA$$$` と `TcpipClientSupport` も元へ戻す） |
| `EMEA\mig-src01` | リソース側フォレストの子ドメイン（移行元）の試験用ユーザー | [3.1節](#ch75-drs-add-sid-history)の前提を満たしたうえで作成し、その SID を `CONTOSO\mig-sidtest01` の `sIDHistory` に付与 | `CONTOSO\mig-sidtest01` の `sIDHistory` を消去した後に削除 |
| `CONTOSO\mig-adm01` | 相手フォレスト側の管理用資格情報 | [4.3節](#ch75-observe-netdom)の `netdom trust`（`/userD`）で使用 | 確認後に削除 |
| 移行元・移行先 DC の `User Account Management`・`Security Group Management` の監査 | 監査ポリシー | [3.1節](#ch75-drs-add-sid-history)の前提として有効化 | 変更前の設定に戻す |
| 発信フォレスト信頼の `/enablesidhistory:yes` | 信頼属性（`TRUST_ATTRIBUTE_TREAT_AS_EXTERNAL`） | [4.3節](#ch75-observe-netdom)の `[3]` で一時的に設定 | [4.3節](#ch75-observe-netdom)の `[4]` で `/enablesidhistory:no` に戻す |

信頼の SID フィルタリングを緩和する操作や `TcpipClientSupport = 1` の設定はセキュリティ境界に影響するため、期限を区切った移行作業にとどめ、次の注意と戻し方を必ず計画に含めてください。

| 状態を変える操作（移行実務時の注意） | 影響と危険性 | 完了後の戻し方 |
| --- | --- | --- |
| `netdom trust <自ドメイン> /domain:<相手> /enablesidhistory:yes` | 相手フォレスト由来の `sIDHistory` を受け入れるため、Tier 0 の信頼境界が拡大する | 移行・セキュリティ変換（`Replace`／`Remove`）の完了直後に `/enablesidhistory:no` を実行して `SID history is disabled` へ戻す |
| `netdom trust <自ドメイン> /domain:<相手> /quarantine:no` | 外部信頼の検疫ビット `0x4` を外し、第3ドメイン SID（RID 1000 以上）が通過する | 恒久運用は避け、完了直後に `/quarantine:yes` へ戻す |
| `TcpipClientSupport = 1`（移行元 PDC エミュレーター） | SAM の RPC over TCP 待ち受けを有効化する（反映に再起動が必要） | 移行完了後に値を削除（または `0` へ戻し）再起動する |

<a id="ch75-observe-adtrust" name="ch75-observe-adtrust"></a>

### 4.2 フォレスト信頼とフォレスト内信頼の属性を Get-ADTrust で確認する

[2.3節](#ch75-sidhistory-and-filtering)および[3.2節](#ch75-trust-attributes-pac)で扱ったとおり、同じドメインが持つ信頼であっても、フォレスト内の子ドメイン信頼と別フォレストとのフォレスト信頼では `ForestTransitive` や `Direction` の値が異なります。ルート DC（`dc01`）の管理者 PowerShell で次のコマンドを実行し、登録済みの信頼一覧を確認してください。

```powershell
Get-ADTrust -Filter * |
    Format-Table Name,Direction,TrustType,ForestTransitive,SIDFilteringQuarantined,SelectiveAuthentication -AutoSize
```

<a id="ch75-screen-verify-69-01" name="ch75-screen-verify-69-01"></a>

![画面75-3 Get-ADTrust によるフォレスト内信頼とフォレスト信頼の属性比較](../images/captures/VERIFY-72-01.png)

**画面75-3**　Get-ADTrust によるフォレスト内信頼とフォレスト信頼の属性比較

[画面75-3](#ch75-screen-verify-69-01)には、子ドメインとのフォレスト内信頼と、別フォレスト `contoso.net` とのフォレスト信頼の2行が並んでいます。各列の読み方は次の表のとおりです。

| 項目（列） | 子ドメイン信頼の値 | `contoso.net` の値 | 読み方 |
| --- | --- | --- | --- |
| `Direction` | `BiDirectional` | `Outbound` | 子ドメインとは双方向、`contoso.net` へは発信（自側が `contoso.net` を信頼する向き） |
| `TrustType` | `Uplevel` | `Uplevel` | いずれも Windows Server 系の Active Directory ドメインとの信頼 |
| `ForestTransitive` | `False` | `True` | `contoso.net` がフォレスト信頼（`0x8`）であることを示す |
| `SIDFilteringQuarantined` | `False` | `False` | 外部信頼用の検疫ビット `0x4` は立っていない。フォレスト信頼の `sIDHistory` 受け入れ有無は次節の `netdom` で確かめる |
| `SelectiveAuthentication` | `False` | `False` | 選択認証ではなくフォレスト全体の認証（Forest-wide authentication） |

<a id="ch75-observe-netdom" name="ch75-observe-netdom"></a>

### 4.3 netdom trust で SID 履歴の受け入れを切り替え、トークンとイベント 4675 の違いを確認する

[3.2節](#ch75-trust-attributes-pac)のとおり、フォレスト信頼で `SIDFilteringQuarantined = False` と表示されていても、既定では `sIDHistory` の受け入れは無効です。ルート DC（`dc01`）の `netdom trust` は、発信フォレスト信頼に対する `/quarantine` と `/enablesidhistory` の状態を応答として返します[[7]](#ch75-ref-7)。信頼境界で PAC から SID が除外されたかどうかは、リソース側 DC のイベント `4675` とトークンのグループ SID で確かめます。

```powershell
netdom trust ad.example.com /domain:contoso.net /quarantine
netdom trust ad.example.com /domain:contoso.net /enablesidhistory
```

<a id="ch75-screen-verify-69-02" name="ch75-screen-verify-69-02"></a>

![画面75-4 netdom trust による /quarantine と /enablesidhistory の状態確認](../images/captures/VERIFY-72-02.png)

**画面75-4**　netdom trust による /quarantine と /enablesidhistory の状態確認

[4.2節](#ch75-observe-adtrust)の `Get-ADTrust` が自ドメインの TDO からローカルに読み取るのに対し、`netdom trust /quarantine` は相手側ドメインの検証を伴うため `/userD:` と `/passwordD:*` の指定が必要です。[画面75-4](#ch75-screen-verify-69-02)の上段（`/quarantine`）と下段（`/enablesidhistory`）の応答の意味は次のとおりです。

| コマンド | 画面上の出力 | 読み方 |
| --- | --- | --- |
| `netdom trust ... /quarantine` | `The user name or password is incorrect.` | 相手ドメイン側の資格情報（`/userD`・`/passwordD`）を省略した状態で発信信頼の相手側へ問い合わせたため認証エラーになった。相手側ドメインの検証を伴う `/quarantine` 照会では、信頼の向きと資格情報の指定が必要 |
| `netdom trust ... /enablesidhistory` | `SID history is disabled for this trust.` | ローカルの TDO 属性から、発信フォレスト信頼における `sIDHistory` 受け入れが既定どおり無効（`TRUST_ATTRIBUTE_TREAT_AS_EXTERNAL` が未設定）であり、厳格な `CrossForest` フィルタリングが有効な状態であることを確認できる |

続いて、相手フォレスト（`contoso.net`）側の資格情報（`/userD`・`/passwordD`）を指定した `/quarantine` の結果と、`/enablesidhistory` を `no`（既定）から `yes`（一時緩和）へ切り替えたときの認証動作を比較します（[図75-2](#figure-75-forest-restructuring-migration-02)の例とは逆に、ここでは発信フォレスト信頼の向き［`ad.example.com` → `contoso.net`］に合わせて `eu.ad.example.com` を移行元、`contoso.net` を移行先として試します）。試験用ユーザー `CONTOSO\mig-sidtest01` には、[3.1節](#ch75-drs-add-sid-history)の前提（`EMEA$$$` グループ、`TcpipClientSupport = 1`、アカウント管理監査）を整えたうえで、リソース側フォレストの子ドメイン `eu.ad.example.com`（NetBIOS 名 `EMEA`）のユーザー `EMEA\mig-src01`（RID `1000` 以上）を `DsAddSidHistory` で `sIDHistory` に付与しておきます。

次のスクリプトは、ルート DC（`dc01`）上で `netdom trust` の切り替えと、`LogonUser`（ネットワークログオン）によるトークンのグループ SID 数・`EMEA\mig-src01` の通過有無・Security ログのイベント `4675` を一括で比較する手順です（`CONTOSO\mig-sidtest01` への `DsAddSidHistory` 付与と `CONTOSO\mig-adm01` の作成は事前準備済みとします）。スクリプトの `Show-Filter` 関数は、[画面75-5a](#ch75-screen-verify-72-20)の各行（トークンのグループ SID 数、`EMEA\mig-src01` の通過有無、イベント `4675` の件数）を出力します。

```powershell
# 準備: ネットワークログオンを実行し、トークンのグループ SID と Security イベント 4675 を確認する補助関数
Add-Type -Namespace Win32 -Name Logon -MemberDefinition @"
[DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
public static extern bool LogonUser(string u, string d, string p, int logonType, int provider, out IntPtr h);
[DllImport("kernel32.dll", SetLastError = true)]
public static extern bool CloseHandle(IntPtr h);
"@

function Resolve-SidName {
    param([string]$SidValue)
    try { (New-Object Security.Principal.SecurityIdentifier $SidValue).Translate([Security.Principal.NTAccount]).Value }
    catch { $SidValue }
}

function Show-Filter {
    param([pscredential]$UserCred = $userCred, [string]$ExpectedSidHistoryAccount = 'EMEA\mig-src01')
    $t0 = Get-Date
    $h  = [IntPtr]::Zero
    $pw = $UserCred.GetNetworkCredential().Password
    $ok = [Win32.Logon]::LogonUser('mig-sidtest01', 'CONTOSO.NET', $pw, 3, 0, [ref]$h)
    $pw = $null
    if (-not $ok) {
        'network logon of CONTOSO\mig-sidtest01: FAILED (Win32 {0})' -f [Runtime.InteropServices.Marshal]::GetLastWin32Error()
        return
    }
    $id = New-Object Security.Principal.WindowsIdentity($h)
    [void][Win32.Logon]::CloseHandle($h)
    $names = @($id.Groups | ForEach-Object { Resolve-SidName $_.Value })
    "network logon of CONTOSO\mig-sidtest01: OK, token has $($names.Count) group SIDs"
    "$ExpectedSidHistoryAccount (the sIDHistory SID) in the token: $([bool]($names -contains $ExpectedSidHistoryAccount))"
    Start-Sleep -Seconds 3
    $ev = @(Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4675; StartTime = $t0 } -ErrorAction SilentlyContinue)
    "Security 4675 (SIDs were filtered) on this DC: $($ev.Count)"
    foreach ($e in $ev | Select-Object -First 1) {
        $sidList = (([xml]$e.ToXml()).Event.EventData.Data | Where-Object Name -eq 'SidList').'#text'
        $filtered = if ($sidList) { [regex]::Matches($sidList, 'S-1-[0-9-]+') | ForEach-Object { Resolve-SidName $_.Value } } else { @() }
        '    Filtered SIDs: ' + ($filtered -join ', ')
    }
}

$t        = 'ad.example.com'
$userCred = Get-Credential 'CONTOSO\mig-sidtest01'

# [1] 相手フォレストの資格情報を付けて /quarantine の状態を確認する（フォレスト信頼では 0x4 検疫は未設定）
Write-Host '### [1] netdom trust /quarantine: without, then with credentials of the other forest (contoso.net)' -ForegroundColor Cyan
netdom trust $t /domain:contoso.net /quarantine
netdom trust $t /domain:contoso.net /quarantine /userD:CONTOSO\mig-adm01 /passwordD:*

# [2] 既定（/enablesidhistory:no）の状態でネットワークログオンを実行し、トークンとイベント 4675 を確認する
Write-Host '### [2] SID history DISABLED (default): contoso user mig-sidtest01 carries EMEA\mig-src01 in sIDHistory' -ForegroundColor Cyan
netdom trust $t /domain:contoso.net /enablesidhistory
Show-Filter

# [3] 一時的に /enablesidhistory:yes へ切り替え、設定反映後に再認証してトークンとイベント 4675 を確認する
Write-Host '### [3] /enablesidhistory:yes' -ForegroundColor Cyan
netdom trust $t /domain:contoso.net /enablesidhistory:yes /userD:CONTOSO\mig-adm01 /passwordD:*
Start-Sleep -Seconds 20
Show-Filter

# [4] 確認直後に必ず /enablesidhistory:no へ戻し、無効化を確認する
Write-Host '### [4] restore /enablesidhistory:no' -ForegroundColor Cyan
netdom trust $t /domain:contoso.net /enablesidhistory:no /userD:CONTOSO\mig-adm01 /passwordD:*
netdom trust $t /domain:contoso.net /enablesidhistory
```

<a id="ch75-screen-verify-72-20" name="ch75-screen-verify-72-20"></a>

![画面75-5a /quarantine の応答と /enablesidhistory の no／yes 切替によるトークン SID 数およびイベント 4675 の比較](../images/captures/VERIFY-72-20.png)

**画面75-5a**　/quarantine の応答と /enablesidhistory の no／yes 切替によるトークン SID 数およびイベント 4675 の比較

<a id="ch75-screen-verify-72-20-b" name="ch75-screen-verify-72-20-b"></a>

![画面75-5b 既定（/enablesidhistory:no）で sIDHistory の SID が除外された際に DC の Security ログへ記録されたイベント 4675](../images/captures/VERIFY-72-20-b.png)

**画面75-5b**　既定（/enablesidhistory:no）で sIDHistory の SID が除外された際に DC の Security ログへ記録されたイベント 4675

[画面75-5b](#ch75-screen-verify-72-20-b)に記録された Security ログのイベント `4675` の主要項目は次のとおりです[[10]](#ch75-ref-10)。

| 項目 | 値 | 読み方 |
| --- | --- | --- |
| `Target Account` → `Security ID` | `CONTOSO\-5159` | 認証した移行先（アカウント側）フォレストのユーザー（`CONTOSO\mig-sidtest01`） |
| `Trust Direction` | `2` | 発信（`Outbound`：自ドメインが相手ドメインを信頼する向き） |
| `Trust Attributes` | `8` | `TRUST_ATTRIBUTE_FOREST_TRANSITIVE`（フォレスト信頼） |
| `Trust Type` | `2` | Active Directory ドメインとの信頼（`Uplevel`） |
| `Filtered SIDs` | `EMEA\mig-src01` | PAC から除外された `sIDHistory` の SID |

[画面75-5a](#ch75-screen-verify-72-20)の `[1]`〜`[4]` は、`/quarantine` の照会と、`/enablesidhistory` を `no`・`yes`・`no` に切り替えたときの認証の結果です。

- **`[1]` `/quarantine` の結果**：資格情報なしでは認証エラーになりますが、相手フォレストの資格情報（`/userD`・`/passwordD`）を指定すると **`SID filtering is not enabled for this trust. All SIDs presented in an authentication request from this domain will be honored.`** が返ります。これは外部信頼向けの検疫ビット（`0x4`）が立っていないことを示す表示であり、フォレスト信頼では別途 `CrossForest` の SID フィルタリングが働いています。
- **`[2]` 既定（`/enablesidhistory:no`、`SID history is disabled for this trust.`）での認証**：リソース側フォレストの子ドメイン `eu.ad.example.com` の `EMEA\mig-src01` を `sIDHistory` に持つ `CONTOSO\mig-sidtest01` がリソース側の DC へネットワークログオンすると、`CrossForest` 境界の `FtInfo` 検査により `contoso.net` 以外のドメイン SID である `EMEA\mig-src01` が除外されます[[5]](#ch75-ref-5)。生成されたアクセストークン内のグループ SID 数は **`9` 件**（`EMEA\mig-src01` は **`False`**＝含まれない）となり、DC の Security ログに **イベント `4675`**（`SIDs were filtered.`、`2` 件、`Filtered SIDs: EMEA\mig-src01`）が記録されます[[10]](#ch75-ref-10)。
- **`[3]` `/enablesidhistory:yes` へ一時切替後の認証**：`TRUST_ATTRIBUTE_TREAT_AS_EXTERNAL`（`0x40`）が立つと、フォレスト信頼の SID フィルタリングは `[MS-PAC]` 4.1.2.2 の `External` 境界として評価されます[[5]](#ch75-ref-5)[[16]](#ch75-ref-16)。`LogonDomainId` は `contoso.net`（自フォレスト外）であり、`EMEA\mig-src01` は `RID >= 1000` の一般 SID であり、`[MS-PAC]` 4.1.2.2 の SID の表で、External 境界では除外しない行（`S-1-5-21-<Domain>-R`、`R >= 1000`）に当たるため、除外されません。トークン内のグループ SID 数は **`10` 件**へ増え、`EMEA\mig-src01` がトークンに含まれ（**`True`**）、DC のイベント **`4675` は `0` 件**になります。
- **`[4]` 復旧（`/enablesidhistory:no`）**：確認直後に `/enablesidhistory:no` を実行すると `Disabling SID history for this trust.` が返ります。続けて `/enablesidhistory` で問い合わせ、`SID history is disabled for this trust.` へ戻ったことを確かめます。

| 実行条件 | `netdom trust` の応答 | トークンのグループ SID 数（`whoami /groups` 相当） | `sIDHistory`（`EMEA\mig-src01`）の通過 | リソース側 DC のイベント `4675` |
| --- | --- | --- | --- | --- |
| **`[2]` 既定（`/enablesidhistory:no`）** | `SID history is disabled for this trust.` | `9` 件 | **除外（`False`）** | **記録あり（`2` 件、`Filtered SIDs: EMEA\mig-src01`）** |
| **`[3]` 一時緩和（`/enablesidhistory:yes`）** | `Enabling SID history for this trust.` | `10` 件（+1） | **通過（`True`）** | **`0` 件** |
| **`[4]` 復旧（`/enablesidhistory:no`）** | `Disabling SID history for this trust.`（続く問い合わせは `SID history is disabled for this trust.`） | — | 既定（除外）に戻る | — |

信頼境界の SID フィルタリング設定と、リソース側で実行するセキュリティ変換モードの切り替えによる動作差をまとめると次のとおりです。

| 設定・操作 | 既定／共存前の状態 | 変更・緩和後の状態 | 運用上の意味と確認点 |
| --- | --- | --- | --- |
| フォレスト信頼の `/enablesidhistory` | `no`（`disabled`）：`CrossForest` 境界で `FtInfo` 外の `sIDHistory`（自フォレストのドメイン SID を含む）を PAC から除外 | `yes`（`TREAT_AS_EXTERNAL`）：`External` 境界として評価され、他ドメイン由来の一般 SID（RID `1000` 以上、リソース側フォレスト内の別ドメイン一般 SID を含む）が通過（RID `1000` 未満の特権・予約 SID と `LogonDomainId` のなりすましはなお遮断）[[5]](#ch75-ref-5)[[16]](#ch75-ref-16) | 除外時はリソース側 DC の Security ログにイベント `4675` を記録。緩和は移行期間に限定し完了後に `no` へ戻す |
| 外部信頼の `/quarantine` | `yes`（`0x4` 有効）：直接信頼した相手ドメインの SID のみ通過 | `no`（`0x4` 解除）：他ドメインの一般 SID（RID 1000 以上）が通過 | 緩和すると信頼される側の DC の侵害が信頼する側での権限昇格へ直結しやすくなるため、恒久設定は避ける |
| セキュリティ変換のモード | `Add`：旧 SID の ACE を残したまま新 SID の ACE を併記 | `Replace`／`Remove`：旧 SID の ACE を新 SID へ置換、または旧 SID を削除 | 共存期は `Add`、全利用者・端末の切替完了後に `Replace`／`Remove` を実行して `sIDHistory` 依存を断つ |

<a id="ch75-diagnosis" name="ch75-diagnosis"></a>

### 4.4 移行時のアクセス拒否と sIDHistory 追加失敗を切り分ける

イベントは、イベント ビューアー（`eventvwr.msc`）で `Windows Logs` → `Security` を開き、操作ウィンドウの［Filter Current Log］で絞り込みます。［Event IDs］欄に `4765,4766` を入力して［OK］を選ぶと、移行先 DC で `sIDHistory` 追加の成功と失敗だけが並びます。リソース側 DC では、同じ欄に `4675` を入力します。この 2 つの条件を XPath で書くと、次のとおりです。

| 対象 | ［Event IDs］欄 | XPath |
| --- | --- | --- |
| `sIDHistory` 追加の成功・失敗（移行先 DC） | `4765,4766` | `*[System[(EventID=4765 or EventID=4766)]]` |
| 信頼境界で除外された SID（リソース側 DC） | `4675` | `*[System[(EventID=4675)]]` |

この XPath は、PowerShell の `Get-WinEvent -FilterXPath` にもそのまま渡せます。

段階移行で起きるトラブルは、大きく「`sIDHistory` の追加自体が失敗する」ケースと、「`sIDHistory` は入っているのに旧リソースへアクセスできない」ケースの2つに分かれます。原因を最短で特定するには、移行先 DC とリソース側 DC の Security ログを次の順で突き合わせます。

1. **`sIDHistory` 追加が失敗するとき（イベント `4765`／`4766`）**：移行先 DC の Security ログでイベント `4765`（成功）と `4766`（失敗）を検索します[[11]](#ch75-ref-11)[[12]](#ch75-ref-12)。`4766` が記録されている場合は、次の 4 点を順に確認します。

   - 移行元ドメインに `<SourceDomain>$$$` ローカルグループがあるか
   - 移行元 PDC エミュレーターで `TcpipClientSupport = 1` と再起動が済んでいるか
   - 移行元 PDC エミュレーターと移行先 DC の双方で `User Account Management` と `Security Group Management` の成功・失敗監査が有効か
   - 追加対象の SID が移行先フォレスト内にすでに存在していないか
2. **`sIDHistory` があるのに旧リソースへアクセスできないとき（イベント `4675`）**：まず対象ユーザーの端末で `whoami /groups` を実行し、現在のログオントークンに旧 SID が含まれているかを確認します。端末側のトークンに旧 SID があるのにリソースサーバーで拒否される場合は、リソース側 DC の Security ログでイベント `4675`（`SIDs were filtered.`）を検索します[[10]](#ch75-ref-10)。`4675` に旧 SID が記録されていれば、信頼境界の SID フィルタリング（`/enablesidhistory:no` や `/quarantine:yes`、あるいは RID `1000` 未満の特権・予約 SID 除外）によって PAC から除かれています[[5]](#ch75-ref-5)。この場合は信頼設定とセキュリティ変換（`Add` モード）の適用状況を見直します。
3. **特定のユーザーだけ認証や Web アクセスが失敗するとき**：対象ユーザーの `sIDHistory` 件数と所属グループの `sIDHistory` 件数を合計し、`MaxTokenSize`（既定 `48,000` バイト）や SID 総数上限（`1,024` 個）に近づいていないかを確認します[[9]](#ch75-ref-9)。

同じ条件で Security ログから抽出する PowerShell の例を次に示します。

```powershell
# 確認コマンドの例（移行先 DC）：sIDHistory 追加の成功（4765）・失敗（4766）を確認
Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4765, 4766 } -MaxEvents 20 |
    Format-Table TimeCreated, Id, Message -Wrap

# 確認コマンドの例（リソース側 DC）：信頼境界で除外された SID（4675）を確認
Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4675 } -MaxEvents 20 |
    Format-Table TimeCreated, Id, Message -Wrap
```

<a id="ch75-summary" name="ch75-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 段階移行でオブジェクトとリソースを移す正しい順序は何か | DNS・信頼の準備 → サービス・グループ（入れ子の関係を整理して順序を決める）→ ユーザー → セキュリティ変換（`Add`）→ 端末とメンバーサーバー（順序は業務影響と切り戻し範囲で決める）→ `Replace`／`Remove` → 信頼復旧と `sIDHistory` 消去の順です。 | [2.1 段階移行の4段階とオブジェクト移行の依存順序](#ch75-migration-order) |
| フォレスト内移動とフォレスト間移行では識別子と実体数がどう違うか | フォレスト内移動は `objectGUID` を保った単一実体の移動で `sIDHistory` が自動付与されますが、フォレスト間移行は別 GUID の複製であり移行元・移行先の2実体が並行存在します。 | [2.2 フォレスト内移動とフォレスト間移行の違い](#ch75-intra-vs-inter) |
| SID フィルタリングを緩和すると、なぜセキュリティ境界が広がるのか | `/quarantine:no` や `/enablesidhistory:yes` により他ドメインの一般 SID（RID 1000 以上）が通過するため、信頼される側 DC の侵害が信頼する側での権限昇格経路になり得ます。完了後は必ず既定へ戻し `sIDHistory` を消去します。 | [2.3 sIDHistory・セキュリティ変換と SID フィルタリングの境界](#ch75-sidhistory-and-filtering)、[3.2 信頼属性フラグと MS-PAC 境界種別の評価規則](#ch75-trust-attributes-pac) |
| 現行の移行ツール構成とハイブリッド環境で何を揃える必要があるか | 旧式 ADMT／PES 依存を避け `IDL_DRSAddSidHistory` と現行ツール・パスワード再発行やパスワードレスを組み合わせ、ハイブリッド環境では移行先ユーザーへ移行元の `mS-DS-ConsistencyGuid` を転写してから同期スコープを切り替えます。 | [2.4 移行ツールの変遷と現行アーキテクチャ](#ch75-tooling-and-hybrid)、[3.4 ハイブリッド環境での mS-DS-ConsistencyGuid 整合](#ch75-hybrid-consistencyguid) |
| `sIDHistory` を追加するのに必要なプロトコル前提条件は何か | 通常の LDAP 変更では追加できず、移行元の `<SourceDomain>$$$` グループ、移行元 PDC エミュレーターの `TcpipClientSupport = 1`、双方のアカウント管理監査（成功・失敗）を満たしたうえで `IDL_DRSAddSidHistory` を呼び出します。 | [3.1 IDL_DRSAddSidHistory のプロトコル要件とスキーマ保護](#ch75-drs-add-sid-history) |

<a id="ch75-related" name="ch75-related"></a>

関係する章は次のとおりです。

- インプレースのドメイン名変更と UPN 変更の適用限界：[第28章](28-domain-rename.md#ch28-overview)
- 信頼の種類、信頼ドメイン オブジェクト（TDO）の属性、MS-PAC による SID フィルタリング：[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)
- Kerberos PAC の構造と署名検証の強化：[第31章 2.7節](31-kerberos.md#ch31-pac-and-authorization)
- グループ展開と `MaxTokenSize` によるトークン上限：[第34章](34-security-principals.md#ch34-membership-expansion)
- `objectSID`・`objectGUID`・`sIDHistory` の基本構造：[第36章 2.4節](36-security-identifiers.md#ch36-sid-history)
- DACL・ACE の評価順とセキュリティ変換の対象構造：[第38章 2.3節](38-security-descriptors-acls.md#ch38-dacl-sacl)
- 信頼緩和が Tier 0 境界を広げる理由と封じ込め：[第64章 1.3節](64-tier-model.md#ch64-administrative-boundaries)
- `mS-DS-ConsistencyGuid` と `immutableId` の対応関係：[第73章 2.3節](73-hybrid-identity-entra-connect.md#ch73-source-anchor)

<a id="ch75-references" name="ch75-references"></a>

## 参考資料

- [1] <a id="ch75-ref-1" name="ch75-ref-1"></a>Microsoft Learn, ADMT Guide: Migrating and Restructuring Active Directory Domains, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-R2-and-2008/cc974332(v=ws.10)
- [2] <a id="ch75-ref-2" name="ch75-ref-2"></a>Microsoft Learn, DsAddSidHistoryW function (ntdsapi.h), https://learn.microsoft.com/en-us/windows/win32/api/ntdsapi/nf-ntdsapi-dsaddsidhistoryw
- [3] <a id="ch75-ref-3" name="ch75-ref-3"></a>Microsoft Learn, [MS-DRSR] 4.1.1 IDL_DRSAddSidHistory (Opnum 20), https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-drsr/f977faaa-673e-4f66-b9bf-48c640241d47
- [4] <a id="ch75-ref-4" name="ch75-ref-4"></a>Microsoft Learn, [MS-LSAD] 2.2.7.9 TRUSTED_DOMAIN_INFORMATION_EX (trustAttributes), https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-lsad/e729e8a8-b592-454a-9480-d74c772e39a0
- [5] <a id="ch75-ref-5" name="ch75-ref-5"></a>Microsoft Learn, [MS-PAC] 4.1.2.2 SID Filtering and Claims Transformation, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pac/55fc19f2-55ba-4251-8a6a-103dd7c66280
- [6] <a id="ch75-ref-6" name="ch75-ref-6"></a>Microsoft Learn, AD Forest Recovery - Configure SID Filtering on trusts, https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-sid-filtering
- [7] <a id="ch75-ref-7" name="ch75-ref-7"></a>Microsoft Learn, netdom trust, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netdom-trust
- [8] <a id="ch75-ref-8" name="ch75-ref-8"></a>Microsoft Learn, Microsoft Entra Connect: Design concepts (Using ms-DS-ConsistencyGuid as sourceAnchor), https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/plan-connect-design-concepts
- [9] <a id="ch75-ref-9" name="ch75-ref-9"></a>Microsoft Learn, Problems with Kerberos authentication when a user belongs to many groups (MaxTokenSize), https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/kerberos-authentication-problems-if-user-belongs-to-groups
- [10] <a id="ch75-ref-10" name="ch75-ref-10"></a>Microsoft Learn, 4675(S): SIDs were filtered, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4675
- [11] <a id="ch75-ref-11" name="ch75-ref-11"></a>Microsoft Learn, 4765(S): SID History was added to an account, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4765
- [12] <a id="ch75-ref-12" name="ch75-ref-12"></a>Microsoft Learn, 4766(F): An attempt to add SID History to an account failed, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4766
- [13] <a id="ch75-ref-13" name="ch75-ref-13"></a>Microsoft Support, KB5020805: How to manage Kerberos protocol changes related to CVE-2022-37967, https://support.microsoft.com/en-us/topic/kb5020805-how-to-manage-kerberos-protocol-changes-related-to-cve-2022-37967-997e9acc-67c5-48e1-8d0d-190269bf4efb
- [14] <a id="ch75-ref-14" name="ch75-ref-14"></a>Microsoft Learn, Move-ADObject（フォレスト内のドメイン間移動と RID マスター要件）, https://learn.microsoft.com/en-us/powershell/module/activedirectory/move-adobject?view=windowsserver2025-ps
- [15] <a id="ch75-ref-15" name="ch75-ref-15"></a>Microsoft Learn, Active Directory FSMO roles in Windows（RID マスターによるドメイン間移動の制御）, https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/fsmo-roles
- [16] <a id="ch75-ref-16" name="ch75-ref-16"></a>Microsoft Learn, [MS-ADTS] 6.1.6.7.9 trustAttributes（TRUST_ATTRIBUTE_TREAT_AS_EXTERNAL）, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/e9a2d23c-c31e-4a6f-88a0-6646fdb51a3c
- [17] <a id="ch75-ref-17" name="ch75-ref-17"></a>Microsoft Learn, ADMT Guide: Migrating Resources, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-R2-and-2008/cc974354(v=ws.10)
- [18] <a id="ch75-ref-18" name="ch75-ref-18"></a>Microsoft Learn, Support policy and known issues for Active Directory Migration Tool, https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/support-policy-and-known-issues-for-admt
- [19] <a id="ch75-ref-19" name="ch75-ref-19"></a>Microsoft Learn, "Unsupported etype" error when accessing a resource in a trusted domain, https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/unsupported-etype-error-accessing-trusted-domain
- [20] <a id="ch75-ref-20" name="ch75-ref-20"></a>Microsoft Learn, Detect and remediate RC4 usage in Kerberos, https://learn.microsoft.com/en-us/windows-server/security/kerberos/detect-remediate-rc4-kerberos
- [21] <a id="ch75-ref-21" name="ch75-ref-21"></a>Microsoft Learn, CryptUpdateProtectedState function (dpapi.h), https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptupdateprotectedstate

[前の章：第74章](74-windows-server-2025-migration.md)｜[目次](../README.md#章一覧)｜[次の章：第76章](76-cloud-identity-migration.md)
