# Active Directory 平時の運用

[前の章：第67章](67-security-audit-logs.md)｜[目次](../README.md#章一覧)｜[次の章：第69章](69-performance-resource-consumption.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。Windows Server 2016、2019、2022にも共通する定常運用の基準を扱います。

<a id="ch68-key-points" name="ch68-key-points"></a>

**この章のキーポイント**

- Active Directory の平時の運用は、障害対応や侵害からの回復と対になる活動であり、異常が業務影響へ拡大する前に検知し、構成のずれ（ドリフト）と、パスワード・暗号鍵・証明書の陳腐化を防ぎ、いつでも回復できる状態を維持します。
- 点検項目は「異常を放置できる許容時間」と「作業の負荷・影響範囲」に応じて、日次・週次・月次・四半期／年次の4周期に分けて回します。
- 複数台の[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）への累積更新プログラム（CU）はリング単位で段階的に適用し、Active Directory（AD）のセキュリティ更新は「導入（Deployment）→ 監査（Audit）→ 強制（Enforcement）」の3段階で依存を解消してから切り替えます。
- 定常点検の自動化では、ディレクトリの読み取りで足りる点検を、`Domain Admins` を持たないグループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）で実行します。DC の管理者権限を要する点検は、権限を [Tier 0](../GLOSSARY.md#term-tier-model) として扱って分けます。
- BloodHound や PingCastle などの評価ツールの結果は、スコアの数値だけで判断せず「Tier 0 到達経路を直接生む項目 → 横展開を許す項目 → 棚卸しの項目」の順に対処します。

**目次**

- [1. 概要：Active Directory の平時の運用とは何か](#ch68-overview)
  - [1.1 Active Directory の平時の運用とは何か](#ch68-ov-purpose)
  - [1.2 点検の周期を分けるメリット](#ch68-ov-why)
  - [1.3 全体像](#ch68-ov-flow)
- [2. 基本：周期ごとの点検項目と判断基準](#ch68-basics)
  - [2.1 日次の運用：複製・DC 状態・重大イベント・バックアップ](#ch68-daily-ops)
  - [2.2 週次の運用：特権グループ変更とアカウントの棚卸し](#ch68-weekly-ops)
  - [2.3 月次の運用：更新適用・構成ドリフト・定期ポスチャ評価](#ch68-monthly-ops)
  - [2.4 四半期・年次の運用：回復訓練・krbtgt 更新・証明書・DC 入れ替え](#ch68-quarterly-yearly-ops)
  - [2.5 状態の確認に使う値とコマンド](#ch68-ov-reading)
- [3. 詳細：更新の段階的適用・強制フェーズ追跡・自動点検と評価結果の読み方](#ch68-details)
  - [3.1 更新プログラムを当てる順序と段階的な強制の追い方](#ch68-patching-and-enforcement)
  - [3.2 定常点検の自動化設計](#ch68-automation-design)
  - [3.3 評価ツールの結果の読み方と優先順位付け](#ch68-assessment-triage)
  - [3.4 設定値・既定値・上限および運用しきい値の一覧](#ch68-values)
- [4. 実機で確かめる：段階的強制の監査状態と長期サイクル項目の実機点検](#ch68-hands-on)
  - [4.1 道具、権限、確認環境](#ch68-ho-tools)
  - [4.2 LDAP 署名・チャネルバインディング・証明書強マッピングの強制状態と監査イベントを点検する](#ch68-ho-enforcement-audit)
  - [4.3 krbtgt 経過日数・バックアップ鮮度・DC 証明書残日数を横断点検する](#ch68-ho-long-cycle)
- [まとめ](#ch68-summary)
- [参考資料](#ch68-references)

<a id="ch68-overview" name="ch68-overview"></a>

## 1. 概要：Active Directory の平時の運用とは何か

<a id="ch68-ov-purpose" name="ch68-ov-purpose"></a>

### 1.1 Active Directory の平時の運用とは何か

Active Directory（AD）は一度構築すると長期間にわたって動き続ける基盤であり、認証障害や侵害が発生していない平時の備えが、障害時の影響範囲と回復までの時間を左右します[[1]](#ch68-ref-1)。平時の運用とは、異常が業務停止として現れる前に兆候を検知し、権限や設定が少しずつずれること（ドリフト）や、暗号鍵・証明書が古くなることを防ぎ、バックアップから確実に復元できる状態を保つための定期的な作業です。

平時の運用は、障害や侵害を防ぐことを保証するものではありません。異常を早く見つけ、回復できる状態を保つ作業です。点検を続けていても、侵害の発見が遅れることはあります。侵害の疑いが出たときは、[第66章](66-post-compromise-forest-recovery.md#ch66-overview)の手順に移ります。点検の根拠になる監査ログの記録は、[第67章](67-security-audit-logs.md#ch67-overview)で扱っています。

本書では、AD の運用活動を「平時の運用」「障害対応」「侵害からの回復」の3つに区分しています。

| 活動 | 主な目的 | 起点となる事象 | 主な対象章 |
|---|---|---|---|
| 平時の運用 | 異常の早期検知、構成ドリフトと、パスワード・暗号鍵・証明書の陳腐化の抑止、回復可能性の維持 | 定常のスケジュール（日次・週次・月次・四半期／年次） | 本章、パフォーマンス基準（[第69章](69-performance-resource-consumption.md#ch69-overview)） |
| 障害対応 | 認証遅延・複製停止・[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）不達などの原因層を特定し、正常状態へ戻す | 監視アラート、利用者からの問い合わせ、イベントログのエラー | 横断診断ハブ（[第70章](70-troubleshooting-diagnostics.md#ch70-overview)）、運用ログ（[第71章](71-ad-operational-event-logs.md#ch71-overview)） |
| 侵害からの回復 | 攻撃者の封じ込め、永続化経路の除去、信頼できる[フォレスト](../GLOSSARY.md#term-forest)の再確立 | セキュリティアラート、特権乗っ取りやランサムウェア被害の検知 | 侵害回復（[第66章](66-post-compromise-forest-recovery.md#ch66-overview)）、監査ログ（[第67章](67-security-audit-logs.md#ch67-overview)） |

これら3つの活動の関係と、平時の運用が障害・侵害への備えとして機能する流れを[図68-1](#figure-68-routine-operations-01)に示します。

<a id="figure-68-routine-operations-01" name="figure-68-routine-operations-01"></a>

![図68-1 平時の運用・障害対応・侵害回復の関係と予防サイクル](../images/68-routine-operations-01.png)

**図68-1**　平時の運用・障害対応・侵害回復の関係と予防サイクル

[図68-1](#figure-68-routine-operations-01)のサイクルで、平時の点検によって複製の失敗やバックアップの欠損を早期に見つければ、tombstone の保持期間（Tombstone Lifetime：TSL）を超える前に通常の障害対応で収束させられます。また、特権グループの棚卸しや構成ドリフトの監視を続けていれば、攻撃経路になる設定や権限を、侵害の前に見つけて取り除けます。万一侵害された際も、有効なバックアップと訓練済みの手順で回復へ移れます[[1]](#ch68-ref-1)[[2]](#ch68-ref-2)。

平時の運用は、次の3つの領域で必要になります。

| 領域 | 防ぐこと |
|---|---|
| 運用 | 複製エラーや [SYSVOL](../GLOSSARY.md#term-sysvol) 不整合、DC 証明書の期限切れによる突然の認証・[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）over TLS（[LDAPS](../GLOSSARY.md#term-ldaps)）停止を未然に防ぐ |
| セキュリティ | Tier 0 特権グループへの意図しない追加、休眠アカウントの放置、セキュリティ更新の強制フェーズ見落としを防ぐ |
| 回復と移行 | バックアップが実際に復元可能であることを定期的に確かめ、OS のサポート期限前に計画的に DC を入れ替える |

<a id="ch68-ov-why" name="ch68-ov-why"></a>

### 1.2 点検の周期を分けるメリット

毎日手作業で全項目を確認すると続かず、年1回の棚卸しだけでは重大な異常に気づくのが遅れます。本書では、各項目の点検周期を**「異常を放置できる許容時間」**と**「実施に伴う作業負荷・変更リスク」**の2軸で整理します[[1]](#ch68-ref-1)[[2]](#ch68-ref-2)。

- **日次に置く項目**：複製停止、DC 主要サービスの停止、重大エラーイベント、バックアップの失敗は、数日放置するとサービス停止や回復不能（TSL 超過やバックアップ世代欠損）へ直結します。一方、確認自体は読み取り専用で自動化できるため、日次（または継続監視）に置きます。
- **週次に置く項目**：特権グループのメンバー変更やアカウントの棚卸し（休眠アカウント、無期限パスワード）は、即時アラートと組み合わせつつ、週単位で一覧の差分を人の目で確認することで承認漏れや例外の定着を防ぎます[[1]](#ch68-ref-1)。
- **月次に置く項目**：OS の累積更新プログラム（CU）の適用は月例リリース周期に合わせます。また、GPO や[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）の構成ドリフト確認や、BloodHound・PingCastle などの評価ツールによる全体評価は、環境の変化を月ごとに全体で比べる作業に適しています。
- **四半期・年次に置く項目**：隔離環境での[フォレスト回復](../GLOSSARY.md#term-forest-recovery)訓練、`krbtgt` パスワードの計画的更新、証明書の棚卸し、OS ライフサイクルに沿った DC 入れ替え計画は、事前調整や検証環境を伴うため四半期〜年次の計画作業として組み込みます[[2]](#ch68-ref-2)[[3]](#ch68-ref-3)。

平時の運用では、周期別の4つと、周期をまたぐ運用設計の1つに分けて、次の5つの課題を管理します。

| 課題 | 運用で維持すること | 主な周期と仕組み |
|---|---|---|
| 日次の基盤健全性 | 複製・サービス・重大イベント・バックアップの異常を当日中に捉える | 日次：`repadmin`、`dcdiag`、イベント監視、システム状態／Bare Metal Recovery（BMR）バックアップ確認 |
| 週次の特権とアカウントの棚卸し | Tier 0 特権の肥大化と休眠・無期限アカウントの放置を防ぐ | 週次：特権グループ差分監査、90日未ログオン・無期限パスワード・`adminCount=1` 点検 |
| 月次の更新・ドリフト・定期評価 | セキュリティ更新プログラムの適用漏れ、GPO／ACL のずれ、新たな攻撃経路の出現を抑える | 月次：CU リング展開、ベースライン比較、BloodHound／PingCastle／Microsoft Defender for Identity（MDI）ポスチャ評価 |
| 四半期・年次の回復力と長期秘密 | 回復手順の実効性、`krbtgt` 鍵の鮮度、証明書期限、DC の OS 世代を保つ | 四半期・年次：隔離回復訓練、`krbtgt` 定期リセット、証明書期限棚卸し、DC 入れ替え計画 |
| 段階的強制・自動化・評価の運用設計 | 更新による業務停止を避け、自動点検を安全に回し、評価結果を優先順位通りに直す | 共通運用：リング適用と Audit→Enforcement 追跡、gMSA 最小権限自動化、3段階トリアージ |

<a id="ch68-ov-flow" name="ch68-ov-flow"></a>

### 1.3 全体像

日次・週次・月次・四半期／年次の4つの周期がそれぞれ何を点検し、異常時にどの対応フローへ引き継ぐかの全体像を[図68-2](#figure-68-routine-operations-02)に示します。

<a id="figure-68-routine-operations-02" name="figure-68-routine-operations-02"></a>

![図68-2 日次・週次・月次・四半期／年次の4周期運用カレンダーと対応フロー](../images/68-routine-operations-02.png)

**図68-2**　日次・週次・月次・四半期／年次の4周期運用カレンダーと対応フロー

[図68-2](#figure-68-routine-operations-02)のとおり、日次・週次・月次・四半期／年次のどの周期でも、異常を検知した時点で原因の層に応じて、障害対応（[第70章](70-troubleshooting-diagnostics.md#ch70-overview)）または侵害からの回復（[第66章](66-post-compromise-forest-recovery.md#ch66-overview)。攻撃経路と防御は[第62章](62-security-attacks-defense-tier-model.md#ch62-overview)）へ引き継ぎます。

<a id="ch68-basics" name="ch68-basics"></a>

## 2. 基本：周期ごとの点検項目と判断基準

<a id="ch68-daily-ops" name="ch68-daily-ops"></a>

### 2.1 日次の運用：複製・DC 状態・重大イベント・バックアップ

日次運用の目的は、複製・認証サービス・バックアップの異常を発生から24時間以内に検知し、TSL 超過やデータ欠損に至る前に対処することです[[1]](#ch68-ref-1)。

日次で必ず確認するのは、次の4つの点検領域です。

| 点検領域 | 確認する項目 | 正常の基準 | 異常時の最初の確認先（参照する章） |
|---|---|---|---|
| [ディレクトリ複製](../GLOSSARY.md#term-ad-replication) | 全 DC の複製サマリー（失敗数・最大遅延）、パートナー別メタデータ | 稼働中の全 DC で `fails=0`、最大遅延が[サイトリンク](../GLOSSARY.md#term-site-link)間隔内 | [第11章](11-replication-model.md#ch11-ov-reading)、[第12章](12-replication-topology.md#ch12-overview) |
| DC 主要サービスと広告 | `NTDS`、`DNS`、`Kdc`、`Netlogon`、`W32Time`、`DFSR`、`ADWS` の稼働、`Advertising`・`NetLogons`・`Services`・`FsmoCheck` | 7サービスすべて `Running`、全テストが `passed`、SYSVOL／[Netlogon](../GLOSSARY.md#term-netlogon) 共有が応答 | [第13章](13-sysvol-dfsr.md#ch13-overview)、[第70章](70-troubleshooting-diagnostics.md#ch70-overview) |
| 重大イベント監視 | Directory Service、[DFS Replication](../GLOSSARY.md#term-dfsr)、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）Server、System ログの重大エラー（例：Directory Service の複製・USN に関する `2095`、`1311`、DFSR の `2213`、DNS サーバーが AD の初期同期を待つ `4013`、時刻同期の `Microsoft-Windows-Time-Service` の `36`、`142`など） | 複製停止・更新シーケンス番号（USN）ロールバック・分散ファイルシステム複製（DFSR）ダーティシャットダウン・時刻同期の失敗が0件 | [第71章](71-ad-operational-event-logs.md#ch71-overview) |
| バックアップの成否と鮮度 | 各ドメイン最低2台の書き込み可能 DC のシステム状態または BMR バックアップ | 直近24時間以内の成功記録があり、全[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）の `dSASignature` が TSL 内（実運用では、バックアップの周期に応じて数日以内が目安） | [第27章](27-recovery-recycle-bin.md#ch27-overview) |

日次点検の4領域と、異常を検知したときの最初の確認の流れを[図68-3](#figure-68-routine-operations-03)に示します。

<a id="figure-68-routine-operations-03" name="figure-68-routine-operations-03"></a>

![図68-3 日次点検の4領域と異常検知時の一次切り分けフロー](../images/68-routine-operations-03.png)

**図68-3**　日次点検の4領域と異常検知時の一次切り分けフロー

[図68-3](#figure-68-routine-operations-03)のとおり、日次点検は複製、DC 主要サービスと `dcdiag`、重大イベント、バックアップの4領域で行い、いずれかに異常を検知した場合は、原因の層に応じた切り分けと復旧手順へすぐ移ります。

<a id="ch68-screen-verify-73-01-section" name="ch68-screen-verify-73-01-section"></a>

#### 2.1.1 複製サマリーとパートナー別メタデータの表示

日次の複製確認では、`repadmin /replsummary` でフォレスト全体の傾向を確認し、`Get-ADReplicationPartnerMetadata` で各 DC と複製パートナー間の最終成功時刻と連続失敗数を確認します。両コマンドの実行例を[画面68-1](#ch68-screen-verify-73-01)に示します。

<a id="ch68-screen-verify-73-01" name="ch68-screen-verify-73-01"></a>

![画面68-1 repadmin /replsummary と Get-ADReplicationPartnerMetadata による日次複製点検の表示](../images/captures/VERIFY-65-01.png)

**画面68-1**　repadmin /replsummary と Get-ADReplicationPartnerMetadata による日次複製点検の表示

| 項目 | 画面の値 | 読み方 |
|---|---|---|
| 稼働中 DC（`DC01`、`DC02`、`DC03`、`DC2022`） | `fails/total` は `0`、`largest delta` は `08m:54s`〜`25m:39s` | ルートドメイン内の稼働中 DC は複製エラーなしで正常に収束している |
| パートナー別メタデータ | `ConsecutiveReplicationFailures=0`、`LastReplicationResult=0` | [Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）応答 DC 間の複製はすべて成功 |
| 到達不能 DC（`EMEA-DC01`、`RODC01`） | `EMEA-DC01` が `8 / 8`（`100%`）、エラー `1722`／操作エラー `58` | 停止中か残骸メタデータかを構成一覧と照合し、意図しない障害を早期に切り分ける |

稼働中の4台の書き込み可能 DC は、いずれも `fails/total` が `0`、最大遅延（`largest delta`）が `08m:54s`〜`25m:39s` に収まっています。これら4台間のパートナー別メタデータも、すべて `ConsecutiveReplicationFailures=0`、`LastReplicationResult=0` であり、ルートドメイン内の複製は健全です。

一方、子ドメインの DC は `8 / 8`（`100%`、遅延 `05d.04h:50m:26s`、エラー `(1722) The RPC server is unavailable.`）と表示されています。さらに、[読み取り専用 DC](../GLOSSARY.md#term-rodc) と子ドメインの DC に対する操作エラー `58` が記録され、`Get-ADReplicationPartnerMetadata` には ADWS が応答した4台だけが並んでいます。停止中またはネットワーク到達不能の DC や読み取り専用ドメインコントローラー（RODC）が残っている場合、`repadmin /replsummary` には [Remote Procedure Call](../GLOSSARY.md#term-rpc)（RPC）エラー（`1722`）や操作エラー（`58`）として表示されます。PowerShell の ADWS 照会では、その DC の結果自体が欠落します。日次運用では「見えている DC が0失敗であること」だけでなく、「計画停止中の DC か、意図しない障害・残骸メタデータか」を DC の構成一覧と照合して判断することが重要です。ディレクトリ複製だけが停止しても SYSVOL の DFSR 複製は独立して動き続けるため（[第10章](10-replication-overview.md#ch10-screen-verify-10-10)）、複製異常時は AD 側と DFSR 側を別々に点検します。

<a id="ch68-screen-verify-73-02-section" name="ch68-screen-verify-73-02-section"></a>

#### 2.1.2 DC 主要サービスと dcdiag 基本テストの表示

DC の基盤サービスの稼働と AD としての広告・共有状態は、`Get-Service` と `dcdiag` で確認します。主要7サービスの状態と4つの基本診断テストの結果を[画面68-2](#ch68-screen-verify-73-02)に示します。

<a id="ch68-screen-verify-73-02" name="ch68-screen-verify-73-02"></a>

![画面68-2 DC 主要7サービスの稼働状態と dcdiag 基本テストの結果表示](../images/captures/VERIFY-65-02.png)

**画面68-2**　DC 主要7サービスの稼働状態と dcdiag 基本テストの結果表示

| 項目 | 画面の値 | 読み方 |
|---|---|---|
| 主要7サービス（`ADWS`・`DFSR`・`DNS`・`Kdc`・`Netlogon`・`NTDS`・`W32Time`） | すべて `Status=Running`、`StartType=Automatic` | 認証・複製・時刻同期・管理 API の基盤サービスが正常稼働している |
| `dcdiag` テスト結果 | `Connectivity`・`Advertising`・`NetLogons`・`Services`・`FsmoCheck` がすべて `passed test` | DC 広告、SYSVOL／Netlogon 共有、[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）応答に異常がない |

`ADWS`、`DFSR`、`DNS`、`Kdc`、`Netlogon`、`NTDS`、`W32Time` の7サービスは、すべて `Status=Running`、`StartType=Automatic` です。`dcdiag` では、必須テストの `Connectivity` と基本4テスト（`Advertising`、`NetLogons`、`Services`、`FsmoCheck`）がすべて `passed test` となっています。これら4テストはそれぞれ DC 広告、SYSVOL／Netlogon 共有、必要サービス稼働、操作マスターの応答を検証します。日次の自動点検では、全 DC に対してこの基本テストを実行し、`failed test` が1件でも出た DC を即座に調査対象にしますDSA GUID の CNAME が DNS から欠落していると、A レコードや LDAP が応答していても `dcdiag /test:Connectivity` と `repadmin` は `1722` で失敗します（[第5章](05-dns-ad.md#ch05-screen-verify-05-28)）。

さらに詳しく：[第11章 2.10節](11-replication-model.md#ch11-ov-reading)、[第71章 2.1節](71-ad-operational-event-logs.md#ch71-ds-log)

<a id="ch68-weekly-ops" name="ch68-weekly-ops"></a>

### 2.2 週次の運用：特権グループ変更とアカウントの棚卸し

週次運用の目的は、特権グループのメンバーが気づかないうちに増えることや、退職者・休眠アカウント・無期限パスワードの放置によって攻撃面が広がるのを防ぐことです[[1]](#ch68-ref-1)。

週次で確認する主な項目は、次の2領域です。

1. **Tier 0 特権グループの所属変更確認**：`Domain Admins`、`Enterprise Admins`、`Schema Admins`、`Administrators`、`Account Operators`、`Backup Operators`、`DnsAdmins` などのメンバー一覧を取得し、前週のメンバー一覧および変更承認チケットと照合します。セキュリティ監査ログのイベント `4728`・`4732`・`4756`（[第67章 2.4節](67-security-audit-logs.md#ch67-account-group-events)）による即時監視に加えて、週次で実メンバー一覧を棚卸しします。これにより、監視漏れや一時的な作業権限の戻し忘れを防げます。
2. **アカウントの棚卸し（account hygiene）**：
   - **休眠ユーザー・休眠コンピューター**：`LastLogonDate` が90日以上前の有効アカウントを抽出し、無効化・隔離[組織単位](../GLOSSARY.md#term-ou)（OU）への移動・一定期間後の削除へつなげます。`LastLogonDate` は `lastLogonTimestamp` 属性の変換値で、属性の更新間隔が既定9〜14日のため、値は最大約14日前の時点を指します。なお、90日は一般アカウントを含むアカウントの棚卸し基準であり、MDI の評価による特権グループの休眠アカウント基準（180日）とは目的が異なります（[第63章 2.2.1節](63-ad-hardening.md#ch63-reduce-privilege-members)）。
   - **パスワード無期限設定（`PasswordNeverExpires`）**：一般ユーザーや管理者アカウントに無期限設定が紛れ込んでいないかを確認します。サービス用途で無期限になっている通常アカウントは、グループ管理サービスアカウント（gMSA）や委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）への移行候補として一覧に載せます。
   - **孤立した `adminCount=1` アカウント**：過去に特権グループへ所属して外されたアカウントは、`adminCount=1` と継承無効化が残ったままになります。特権グループに属していないのに `adminCount=1` となっているアカウントを洗い出し、正規の委任と保護状態へ戻します（[第41章 2.6節](41-administrative-delegation.md#ch41-protected-inheritance)）。

週次の特権監査とアカウントの棚卸しのライフサイクルを[図68-4](#figure-68-routine-operations-04)に示します。

<a id="figure-68-routine-operations-04" name="figure-68-routine-operations-04"></a>

![図68-4 週次の特権グループ監査とアカウントの棚卸しのライフサイクル](../images/68-routine-operations-04.png)

**図68-4**　週次の特権グループ監査とアカウントの棚卸しのライフサイクル

[図68-4](#figure-68-routine-operations-04)のとおり、特権グループ監査は承認チケットとの差分照合までを行い、アカウントの棚卸しは休眠・無期限の抽出から、無効化と隔離 OU への移動、猶予期間後の削除へ進みます。

<a id="ch68-screen-verify-73-03-section" name="ch68-screen-verify-73-03-section"></a>

#### 2.2.1 Tier 0 特権グループとアカウントの棚卸しのサマリーの表示

Tier 0 の主要4グループの所属メンバー一覧と、ドメイン全体のアカウントの棚卸しのサマリーを一度に集計した出力例を[画面68-3](#ch68-screen-verify-73-03)に示します。

<a id="ch68-screen-verify-73-03" name="ch68-screen-verify-73-03"></a>

![画面68-3 Tier 0 特権グループ4種のメンバー一覧とアカウントの棚卸しのサマリーの表示](../images/captures/VERIFY-65-03.png)

**画面68-3**　Tier 0 特権グループ4種のメンバー一覧とアカウントの棚卸しのサマリーの表示

| 項目 | 画面の値 | 読み方 |
|---|---|---|
| Tier 0 特権グループ | `Domain Admins` 1名（`Administrator`）、`Enterprise Admins` 1名、`Schema Admins` 1名、`Administrators` 3件 | 運用では `Enterprise Admins`／`Schema Admins` は平時0名、`Domain Admins` は最小限に限定する |
| ユーザー数・休眠（90日） | `TotalUsers=30`、`EnabledUsers=19`、`Inactive90d=0` | 90日超の未ログオンアカウントは0件 |
| 無期限パスワード・`adminCount` | `PwdNeverExpires=14`、`AdminCount1=6` | 無期限設定の妥当性を1件ずつ精査し、`adminCount=1` に一般ユーザーが混在していないか突き合わせる |

`Domain Admins`、`Enterprise Admins`、`Schema Admins` はいずれも1名（組み込みの `Administrator` のみ）、`Administrators` は3件です。`Administrators` の3件は `Domain Admins`、`Enterprise Admins`、`Administrator` です。運用では、`Enterprise Admins` と `Schema Admins` は平時は0名（作業時のみ一時付与）に保つのが望ましく、`Domain Admins` も最小限の Tier 0 専用管理アカウントだけに限定します。

アカウントの棚卸しのサマリーは、`TotalUsers=30`、`EnabledUsers=19`、`Inactive90d=0`、`PwdNeverExpires=14`、`AdminCount1=6` と集計されています。有効ユーザー19名のうち14名が `PwdNeverExpires=True` になっており、無期限設定の妥当性を1件ずつ精査する必要がある状態です。また、`AdminCount1=6` は、`Domain Admins`、`Enterprise Admins`、`Schema Admins` に所属する `Administrator`（1名）より多くなっています。`krbtgt` やほかの保護対象グループのメンバーに加え、過去に特権グループから外された後も `adminCount=1` が残ったままのアカウントが含まれている可能性があるため、意図しない一般ユーザーが混在していないかを個別に突き合わせて確認します。

さらに詳しく：[第60章 2.1節](60-privileged-access.md#ch60-privileged-control-plane)、[第67章 2.4節](67-security-audit-logs.md#ch67-account-group-events)

<a id="ch68-monthly-ops" name="ch68-monthly-ops"></a>

### 2.3 月次の運用：更新適用・構成ドリフト・定期ポスチャ評価

月次運用の目的は、脆弱性の解消（更新プログラムの適用）と、日々の細かな運用変更が積み重なって生じる構成ドリフトや新たな攻撃経路を定期的に是正することです[[1]](#ch68-ref-1)[[4]](#ch68-ref-4)。

月次で実施する3つの点検領域は次のとおりです。

1. **累積更新プログラム（CU）の段階的適用**：Windows Server の月例更新を、検証環境 → FSMO を保持しない DC → 監視期間 → FSMO を保持する DC の順（リング展開）で適用します。同時に、更新に伴うセキュリティ強化設定（監査モードから強制モードへの移行予定など）のリリースノートを確認します（具体的な順序と強制フェーズの追い方は[3.1節](#ch68-patching-and-enforcement)）。
2. **GPO・ACL・Tier 境界の構成ドリフト確認**：主要なセキュリティ GPO（Default Domain Policy、Default Domain Controllers Policy、Tier 制限 GPO）のバージョン番号・変更日時・設定差分を、承認済みベースライン（[Active Directory のハーデニング](63-ad-hardening.md)）と比較します。あわせて、Tier 0 の OU やドメインルート、[`AdminSDHolder`](../GLOSSARY.md#term-adminsdholder) の ACL に未承認の変更が加えられていないかを点検します（[第64章 3.4節](64-tier-model.md#ch64-tier-drift-audit)）。
3. **評価ツールによる定期ポスチャ評価**：PingCastle、BloodHound、Microsoft Defender for Identity（MDI）のセキュリティポスチャ評価などを月次で実行し、前月からの差分（新規に出現した攻撃経路、委任の誤設定、古い暗号方式の残存）を抽出します（結果の読み方と優先順位付けは[3.3節](#ch68-assessment-triage)）。

月次の更新適用・ドリフト検出・ポスチャ評価が連携して回るサイクルを[図68-5](#figure-68-routine-operations-05)に示します。

<a id="figure-68-routine-operations-05" name="figure-68-routine-operations-05"></a>

![図68-5 月次の更新適用・構成ドリフト検出・定期ポスチャ評価サイクル](../images/68-routine-operations-05.png)

**図68-5**　月次の更新適用・構成ドリフト検出・定期ポスチャ評価サイクル

[図68-5](#figure-68-routine-operations-05)のとおり、月次は更新適用と構成ドリフト検出、定期ポスチャ評価、優先度別の是正の順に進み、是正の結果を受けて翌月の更新適用へ戻る循環になります。

さらに詳しく：[3.1 更新プログラムを当てる順序と段階的な強制の追い方](#ch68-patching-and-enforcement)、[3.3 評価ツールの結果の読み方と優先順位付け](#ch68-assessment-triage)

<a id="ch68-quarterly-yearly-ops" name="ch68-quarterly-yearly-ops"></a>

### 2.4 四半期・年次の運用：回復訓練・krbtgt 更新・証明書・DC 入れ替え

四半期・年次運用の目的は、日常の監視では気づきにくい「いざというときに回復できない」「長期間変わらないパスワードや鍵、期限切れ証明書が、気づかないまま認証障害や侵害の原因になる」といった構造的リスクを解消することです[[2]](#ch68-ref-2)[[3]](#ch68-ref-3)。

#### 2.4.1 隔離環境でのフォレスト回復訓練とバックアップ復元テスト

バックアップジョブが毎日「成功」と記録されていても、実際の復元手順や [Directory Services Restore Mode](../GLOSSARY.md#term-dsrm)（DSRM）パスワード、メディアの整合性に問題があれば侵害時・災害時に復旧できません。四半期から年次の周期で、本番ネットワークから完全に隔離された環境へ、本番 DC のバックアップから1台の DC を復元し、起動・`ntdsutil` でのメタデータ整理・サインイン確認までを実地で検証します[[2]](#ch68-ref-2)（回復手順の詳細は[第27章](27-recovery-recycle-bin.md#ch27-overview)および[第66章](66-post-compromise-forest-recovery.md#ch66-overview)）。

<a id="ch68-krbtgt-cadence" name="ch68-krbtgt-cadence"></a>

#### 2.4.2 krbtgt パスワードの計画的定期リセット（平時と侵害時の違い）

`krbtgt` アカウントの鍵は、ドメイン内のすべての [Kerberos](../GLOSSARY.md#term-kerberos) チケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）の署名と暗号化に使われます。AD は `krbtgt` のパスワード履歴を**2世代（現在と1つ前）**保持するため、平時の定期更新と侵害時の緊急リセットでは、実施の起点と日程の決め方が異なります[[3]](#ch68-ref-3)。リセットの対象には、各ドメインの書き込み可能な DC が共有する `krbtgt` に加え、RODC を導入している環境では RODC ごとに割り当てられた `krbtgt_<番号>` も含めます（[第16章 3.1節](16-read-only-domain-controllers.md#ch16-secondary-krbtgt)）。

| 実施場面 | 実施回数と間隔 | 理由と影響 |
|---|---|---|
| 平時の定期更新（例：180日ごと。180日は Defender for Identity の評価が指摘するしきい値で、周期は組織で決める。[第63章 2.4.6節](63-ad-hardening.md#ch63-krbtgt)） | **2回**リセットする。2回目は、1回目から、ユーザー チケットと[サービス チケット](../GLOSSARY.md#term-service-ticket)の最長有効期間のうち長いほう（既定はどちらも10時間）を超える間隔をあけ、全 DC への複製完了を確認してから行う | `krbtgt` のパスワード履歴は2世代のため、1回のリセットでは直前の鍵が履歴に残り、2回目のリセットで履歴の古い鍵が入れ替わる。間隔を空けることで、既存の有効な TGT が即座に無効化されることを避けられる。侵害時と同じ2回の手順で、平時は周期に沿って日程を計画できる |
| 侵害時の緊急リセット（Golden Ticket 対策） | 全 DC への複製と、ユーザー チケットとサービス チケットの最長有効期間のうち長いほう（既定はどちらも10時間）を超える間隔を挟んで**2回**リセットする（詳細な判断基準と手順は[第66章 2.7.1節](66-post-compromise-forest-recovery.md#ch66-credential-rotation-37eabb1)） | 盗まれた鍵を履歴の2世代から完全に追い出す必要がある。稼働中の環境で十分な間隔を空けずに2回連続リセットすると、全クライアントの既存 TGT が即座に無効化され広範な認証障害が起きる |

平時の定期更新と、侵害時のリセットにおける鍵バージョン番号（kvno）の推移を[図68-6](#figure-68-routine-operations-06)に示します。

<a id="figure-68-routine-operations-06" name="figure-68-routine-operations-06"></a>

![図68-6 平時と侵害時の krbtgt リセット（どちらも2回）の鍵世代の推移](../images/68-routine-operations-06.png)

**図68-6**　平時と侵害時の krbtgt リセット（どちらも2回）の鍵世代の推移

[図68-6](#figure-68-routine-operations-06)のとおり、平時も侵害時も、2回目のリセットで K2 が履歴から外れ、2回の間にチケットの最長有効期間を超える間隔が入ります。侵害後は、RODC の `krbtgt_<番号>` も含めてユーザー チケットとサービス チケットの最長有効期間のうち長いほう（既定はどちらも10時間）を超える間隔を空け、2回リセットします（[第66章 2.7.1節](66-post-compromise-forest-recovery.md#ch66-credential-rotation-37eabb1)）。

#### 2.4.3 証明書の有効期限棚卸しと OS ライフサイクルに沿った DC 入れ替え計画

DC の LDAPS や Kerberos 公開鍵認証（[PKINIT](../GLOSSARY.md#term-pkinit)）、スマートカードログオンには、Kerberos Authentication などの DC 証明書が使われます。これらの DC 証明書やエンタープライズ認証局（[CA](../GLOSSARY.md#term-ca)）自身のルート・中間 CA 証明書が期限切れになると、LDAPS 接続や証明書認証が一斉に失敗します。四半期ごとに、全 DC の `Cert:\LocalMachine\My` と CA 証明書の有効期限を棚卸しし、自動登録（Autoenrollment）が正常に動いているかを確かめてください（[第57章 2.4節](57-certificate-services.md#ch57-enrollment-renewal)）。

あわせて、年次で DC の OS サポート期限（メインストリーム・延長サポート終了日）とハードウェア保守期限を確認し、古い OS の DC を新 OS の DC へ計画的に入れ替えて機能レベルを引き上げるロードマップを維持します。

実機で確かめる：[4.3 krbtgt 経過日数・バックアップ鮮度・DC 証明書残日数を横断点検する](#ch68-ho-long-cycle)

<a id="ch68-ov-reading" name="ch68-ov-reading"></a>

### 2.5 状態の確認に使う値とコマンド

平時の4周期点検で使う主な値とコマンドを、連携する章とともに次の表に示します。

| 周期 | 確認する項目 | 確認コマンド・参照先の例 | 連携する章 |
|---|---|---|---|
| 日次 | 複製サマリーとパートナー別メタデータ | `repadmin /replsummary`、`Get-ADReplicationPartnerMetadata -Target * -Scope Server` | [第11章 2.10節](11-replication-model.md#ch11-ov-reading) |
| 日次 | DC 主要サービスと基本診断 | `Get-Service NTDS,DNS,Kdc,Netlogon,W32Time,DFSR,ADWS`、`dcdiag /test:Advertising /test:Services /test:NetLogons /test:FsmoCheck` | [第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)、[第71章 2.1節](71-ad-operational-event-logs.md#ch71-ds-log) |
| 日次 | 性能ベースライン（CPU・[Asynchronous Thread Queue](../GLOSSARY.md#term-atq)（ATQ）・Lightweight Directory Access Protocol（LDAP）応答） | パフォーマンスカウンター（`NTDS`、`LSASS`）およびイベント `1644` | [第69章 2.7節](69-performance-resource-consumption.md#ch69-capacity-baseline) |
| 週次 | Tier 0 特権グループとアカウントの棚卸し | `Get-ADGroupMember`、`Get-ADUser -Filter * -Properties LastLogonDate,PasswordNeverExpires,adminCount` | [第67章 2.4節](67-security-audit-logs.md#ch67-account-group-events) |
| 月次 | 段階的強制設定と監査イベント | レジストリ（`LDAPServerIntegrity`、`LdapEnforceChannelBinding`、`StrongCertificateBindingEnforcement`）と Directory Service ログ（`2886`〜`2889`、`3039`〜`3041`、`3074`・`3075`） | [第18章 2.4節](18-ldap-security.md#ch18-channel-binding)、[第58章 2.2節](58-certificate-account-mapping.md#ch58-candidate-binding) |
| 四半期・年次 | `krbtgt` 経過日数・バックアップ鮮度・証明書期限 | `Get-ADUser krbtgt -Properties PasswordLastSet`、`repadmin /showbackup`、`Get-ChildItem Cert:\LocalMachine\My` | [第27章 2.1節](27-recovery-recycle-bin.md#ch27-recovery-selection)、[第57章 2.4節](57-certificate-services.md#ch57-enrollment-renewal) |

<a id="ch68-details" name="ch68-details"></a>

## 3. 詳細：更新の段階的適用・強制フェーズ追跡・自動点検と評価結果の読み方

<a id="ch68-patching-and-enforcement" name="ch68-patching-and-enforcement"></a>

### 3.1 更新プログラムを当てる順序と段階的な強制の追い方

前提：[2.3 月次の運用：更新適用・構成ドリフト・定期ポスチャ評価](#ch68-monthly-ops)

DC への月例累積更新プログラム（CU）は、一般サーバーの一括再起動スケジュールとは別に、リング順に分けて適用します。同時に全 DC が再起動するとドメイン認証と DNS 名前解決が全面停止し、さらに AD 特有のセキュリティ更新による仕様変更が全 DC へ一斉に波及すると切り分けが困難になります[[4]](#ch68-ref-4)[[5]](#ch68-ref-5)。

#### 3.1.1 DC のリング展開順序と再起動の分散

複数台の DC を運用する環境では、役割と配置に基づいて次のリング順で更新を適用します。

1. **リング0（隔離された検証環境）**：本番と同じ OS・機能レベルの検証 DC へ先行適用し、起動・複製・認証・主要業務アプリへの影響を確認します。
2. **リング1（主要サイトの非 FSMO DC を1台）**：FSMO を持たない書き込み可能 DC のうち1台（および必要に応じて拠点の RODC 1台）へ適用して再起動し、24〜48時間ほどイベントログ（Directory Service、System、Security）と認証エラーを監視します。
3. **リング2（残りの非 FSMO DC と拠点 DC）**：同一サイト内の DC が同時に再起動しないよう、サイトごと・仮想化ホストごとにずらして適用します。
4. **リング3（FSMO を保持する DC。PDC エミュレーターを最後に適用）**：問題がないことを確認したうえで、最後に [PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)を含む FSMO DC へ適用します。再起動前に別の正常な DC が同じサイトで稼働していることを確認します。

DC のリング展開と再起動分散の流れを[図68-7](#figure-68-routine-operations-07)に示します。

<a id="figure-68-routine-operations-07" name="figure-68-routine-operations-07"></a>

![図68-7 複数 DC への累積更新プログラムのリング展開順序と再起動分散](../images/68-routine-operations-07.png)

**図68-7**　複数 DC への累積更新プログラムのリング展開順序と再起動分散

[図68-7](#figure-68-routine-operations-07)のとおり、更新はリング0から FSMO を保持するリング3の順に適用し、同一サイトや同一仮想化ホスト上の DC は再起動を分散させます。

#### 3.1.2 AD セキュリティ更新の3段階ライフサイクル（Deployment → Audit → Enforcement）

Microsoft が提供する AD の重大なセキュリティ強化更新の多くは、既存アプリや古い機器との互換性を壊さずに移行できるよう、**「Deployment（導入）→ Audit（監査）→ Enforcement（強制）」**の3段階で展開されます[[5]](#ch68-ref-5)[[6]](#ch68-ref-6)[[7]](#ch68-ref-7)。代表的な構成強化を次の表に示します。強制が完了した項目と、互換設定が撤去された項目を含みます（Kerberos 関連の強制履歴は[第31章 3.4節](31-kerberos.md#ch31-encryption-selection)・[3.5節](31-kerberos.md#ch31-pac-enforcement-and-filtering)を参照）。

| セキュリティ強化項目 | 関連 KB・仕様 | 監査イベント（例） | 強制切替前に解消すべき依存 |
|---|---|---|---|
| [LDAP 署名](../GLOSSARY.md#term-ldap-signing)・チャネルバインディングトークン（[CBT](../GLOSSARY.md#term-ldap-channel-binding)） | ADV190023[[8]](#ch68-ref-8)[[9]](#ch68-ref-9)（[第18章](18-ldap-security.md#ch18-channel-binding)） | Directory Service `2886`〜`2889`、`3039`〜`3041`、`3074`・`3075`（個別接続元の `2889`・`3039`・`3074`・`3075` は `16 LDAP Interface Events` を `2` 以上へ設定が必要） | 署名なし LDAP シンプルバインド、CBT 非対応の LDAPS クライアント・プロキシ |
| Kerberos 特権属性証明書（PAC）Requestor 検証（強制完了済み） | KB5008380（CVE-2021-42287、`PacRequestorEnforcement` は2022年10月に撤去済み）[[5]](#ch68-ref-5) | System（Kerberos-Key-Distribution-Center）`35`〜`38` | 更新未適用の DC、古い非 Windows [鍵配布センター](../GLOSSARY.md#term-kdc)（KDC）連携 |
| 証明書ベース認証の強いマッピング（強制完了済み） | KB5014754（`StrongCertificateBindingEnforcement` は2025年2月11日に完全強制既定化、2025年9月9日以降の更新で互換モード `1` も撤去済み）[[6]](#ch68-ref-6) | System（Kdcsvc）`39`、`40`、`41` | [セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）拡張（`1.3.6.1.4.1.311.25.2`）を含まない弱いマッピング証明書・旧サードパーティ CA 発行証明書 |
| Kerberos 完全 PAC 署名検証（強制完了済み） | KB5020805（CVE-2022-37967、`KrbtgtFullPacSignature` は2023年10月に撤去済み）[[7]](#ch68-ref-7) | System（Microsoft-Windows-Kerberos-Key-Distribution-Center）`43`、`44` | 更新未適用の DC、完全 PAC 署名非対応の第三者 KDC 連携 |
| Kerberos セッション鍵の AES 既定化 | KB5021131（CVE-2022-37966）[[11]](#ch68-ref-11) | System（Kdcsvc）`42`、System（Microsoft-Windows-Kerberos-Key-Distribution-Center）`27` | RC4 のみに依存する古いサービスアカウント、非 Windows 機器の [keytab](../GLOSSARY.md#term-keytab) |
| Kerberos RC4 既定の無効化（強制完了済み） | KB5073381（CVE-2026-20833、`RC4DefaultDisablementPhase` は2026年7月に撤去済み）[[12]](#ch68-ref-12) | System（Kdcsvc）`201`〜`209` | RC4 のみに依存する古いサービスアカウント、非 Windows 機器の keytab |

この3段階を運用で追うときの流れを[図68-8](#figure-68-routine-operations-08)に示します。

<a id="figure-68-routine-operations-08" name="figure-68-routine-operations-08"></a>

![図68-8 AD セキュリティ更新の3段階ライフサイクル（Deployment→Audit→Enforcement）](../images/68-routine-operations-08.png)

**図68-8**　AD セキュリティ更新の3段階ライフサイクル（Deployment→Audit→Enforcement）

[図68-8](#figure-68-routine-operations-08)の3段階では、導入フェーズで更新を適用すると既定で監査モードとして動作し、将来の強制時に拒否される通信や証明書をイベントログへ記録します。運用担当者は、強制フェーズ（Microsoft の既定強制リリース日、または自社の強制切替予定日）を迎える前に、監査イベントを集計して該当するクライアント IP・アカウント・証明書を特定し、設定修正や証明書再発行で件数をゼロへ収束させます。件数がゼロになったことを確認したうえで、テスト DC から順にレジストリで明示的に強制モードへ切り替え、問題がないことを確かめて全 DC へ展開します。

実機で確かめる：[4.2 LDAP 署名・チャネルバインディング・証明書強マッピングの強制状態と監査イベントを点検する](#ch68-ho-enforcement-audit)

<a id="ch68-automation-design" name="ch68-automation-design"></a>

### 3.2 定常点検の自動化設計

前提：[2.1 日次の運用：複製・DC 状態・重大イベント・バックアップ](#ch68-daily-ops)、[2.2 週次の運用：特権グループ変更とアカウントの棚卸し](#ch68-weekly-ops)

日次・週次の点検を手作業に頼ると、担当者の不在や繁忙期に抜け漏れが起きます。しかし、自動化スクリプトの設計を誤ると、点検用サーバー自身が Tier 0 の新たな攻撃経路になってしまいます[[1]](#ch68-ref-1)。

安全な自動化を設計するための原則は、次の3点です。

1. **点検スクリプトに `Domain Admins` を持たせない**：点検は、ディレクトリの読み取りで足りるものと、DC の管理者権限を要するものに分けます。グループメンバー、ユーザー属性、複製メタデータのように LDAP で読める点検は、`Domain Admins` を持たない専用の**gMSA**[[10]](#ch68-ref-10)で実行できます。この gMSA には、イベントログ読み取り（`Event Log Readers`）など必要最小限の権限だけを付与し、管理サーバー上のスケジュールタスクから実行します。一方、`dcdiag` は管理者権限で実行する必要があり、`Services` テストはサービス コントロール マネージャーのリモート プロトコルを使います。`repadmin /showbackup` のように DC の管理者権限が要る可能性のある点検も含め、これらを実行する資格情報は Tier 0 として扱います。DC 上でローカルに実行するか、Tier 0 専用の管理サーバーに分けて、一般の点検用サーバーに載せないようにします。
2. **「現在値の羅列」ではなく「ベースラインとの差分・しきい値判定」で通知する**：毎日すべての正常結果がメールで届くと、運用者が通知を読み飛ばすアラート疲れが起きます。正常時はサマリーを Security Information and Event Management（SIEM）やログ基盤へ記録するだけに留め、「複製失敗が1件以上」「特権グループに未承認の追加」「バックアップが24時間超未取得」「DC 証明書の残日数が60日未満」のように、しきい値を超えた異常や前日との差分だけをアラートとして発報します。
3. **点検結果の改ざん耐性を保つ**：ログや点検レポートは DC ローカルだけに置かず、Windows Event Collector（WEC）や SIEM へ転送して保全します。

最小権限による定常点検の自動化アーキテクチャを[図68-9](#figure-68-routine-operations-09)に示します。

<a id="figure-68-routine-operations-09" name="figure-68-routine-operations-09"></a>

![図68-9 最小権限（gMSA）による定常点検の自動化アーキテクチャ](../images/68-routine-operations-09.png)

**図68-9**　最小権限（gMSA）による定常点検の自動化アーキテクチャ

[図68-9](#figure-68-routine-operations-09)のとおり、gMSA が LDAP で読める点検と、DC の管理者権限を要するため Tier 0 として分ける点検を区別し、評価の結果は異常時の通知と SIEM への保全へ流れます。

<a id="ch68-assessment-triage" name="ch68-assessment-triage"></a>

### 3.3 評価ツールの結果の読み方と優先順位付け

前提：[2.3 月次の運用：更新適用・構成ドリフト・定期ポスチャ評価](#ch68-monthly-ops)

PingCastle、BloodHound、Microsoft Defender for Identity（MDI）のセキュリティポスチャ評価を実行すると、環境によっては、初回に多数の指摘が出ます。このとき、ツールのスコアや件数を減らすこと自体を目的にすると、業務影響の大きい設定を急いで変えたり、Tier 0 を乗っ取られる経路への対処が遅れたりします。

評価ツールの結果は、攻撃者がドメイン全体を掌握するまでの近道を断つために、次の3段階でトリアージします（攻撃経路の仕組みは[第62章 2.5節](62-security-attacks-defense-tier-model.md#ch62-assessment-tools)）。

| 優先度 | 対象となる指摘の分類 | 具体例 | 対処の基本方針 |
|---|---|---|---|
| 最優先（P1） | **Tier 0 到達経路を直接生む項目** | 非特権の主体に付与された DCSync 権、`AdminSDHolder` への書き込み権、DC 用 GPO の編集権、[Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）の ESC1／ESC8（強制認証と NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）リレー。強制認証は coerced authentication のこと）、非制約委任（Unconstrained Delegation）を持つ非 DC サーバー、保護されない Tier 0 アカウントのセッション露出 | 攻撃者が1回の操作でフォレスト全体を奪える経路。即座に ACL・テンプレート・委任設定を修正し、再計測で経路消滅を確認する |
| 高優先（P2） | **横展開・権限昇格を許す項目** | 業務用の通常ユーザーに付与された [SPN](../GLOSSARY.md#term-spn)（Kerberoasting 対象）、事前認証不要（AS-REP Roasting 対象）、全端末共通のローカル管理者パスワード（[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（LAPS）未導入）、LDAP・Server Message Block（SMB）の署名を要求しない設定と、NTLM リレーを許す設定、広すぎる委任グループ | 端末侵害から管理権限へ広がる足場。Windows LAPS 導入、gMSA／dMSA 移行、LDAP／SMB 署名と CBT 強制など、計画的に解消する |
| 通常優先（P3） | **棚卸し・ライフサイクルの項目** | 休眠アカウント・休眠コンピューター、古い OS バージョンの残存、パスワード無期限設定の一般ユーザー、機能レベルの未引き上げ、`krbtgt` の長期未更新 | 運用ルール（週次・四半期サイクル）へ組み込み、継続的に減少させる |

評価ツール結果の3段階トリアージの流れを[図68-10](#figure-68-routine-operations-10)に示します。

<a id="figure-68-routine-operations-10" name="figure-68-routine-operations-10"></a>

![図68-10 評価ツール結果の3段階トリアージ（Tier 0 到達経路→横展開→棚卸しの項目）](../images/68-routine-operations-10.png)

**図68-10**　評価ツール結果の3段階トリアージ（Tier 0 到達経路→横展開→棚卸しの項目）

[図68-10](#figure-68-routine-operations-10)のトリアージでは、まず Tier 0 へ直接到達できる最優先項目（P1）を即座に断ち、次に横展開を許す高優先項目（P2）を計画的に是正したうえで、棚卸し・ライフサイクルの項目（P3）を定常運用へ組み込みます。個々の設定をどの順番で強化し、例外をどう管理するかは [Active Directory のハーデニング](63-ad-hardening.md#ch63-bl-waves)の基準に合わせ、本章の月次サイクルでは前月との差分と例外の期限を継続的に追います。

<a id="ch68-values" name="ch68-values"></a>

### 3.4 設定値・既定値・上限および運用しきい値の一覧

前提：[2.1 日次の運用：複製・DC 状態・重大イベント・バックアップ](#ch68-daily-ops)〜[3.3 評価ツールの結果の読み方と優先順位付け](#ch68-assessment-triage)

平時の運用で参照する主な既定値・レジストリ値・運用しきい値の目安を次の表にまとめます[[1]](#ch68-ref-1)[[3]](#ch68-ref-3)[[5]](#ch68-ref-5)[[6]](#ch68-ref-6)。セキュリティベースライン自体の推奨値やハーデニング項目の設定基準は [Active Directory のハーデニング](63-ad-hardening.md#ch63-bl-values)に置き、次の表は、定常点検で監視する鮮度・経過日数・段階的強制の運用しきい値を整理したものです。

| 項目 | 既定値・仕様値 | 運用しきい値・判断の目安 |
|---|---|---|
| tombstone の保持期間（Tombstone Lifetime：TSL） | 新規フォレスト（Windows Server 2003 SP1以降）は既定 `180` 日 | バックアップの有効期限の上限。日次バックアップの鮮度は `24` 時間以内、複製停止アラートも `24` 時間以内を目標にする |
| `lastLogonTimestamp` の更新間隔 | 既定 `14` 日（ランダム幅を含め9〜14日） | 休眠判定（例：90日超未ログオン）に使う。14日未満の厳密な最終ログオン判定には使えない |
| `krbtgt` パスワード履歴世代数 | `2` 世代（現在＋直前1世代） | 平時は組織で決めた周期（例：180日ごと）で、両チケットの最長有効期間を超える間隔（既定10時間）をあけて2回リセットする（RODC の `krbtgt_<番号>` を含む） |
| `LDAPServerIntegrity`（`NTDS\Parameters`） | Windows Server 2022 以前は `1`（要求時のみ署名・任意）が既定、`2` が署名必須。Windows Server 2025 新規展開では署名必須が既定。サーバー側の署名ポリシーを設定していない DC を Windows Server 2025 へアップグレードした場合も署名必須が既定[[8]](#ch68-ref-8) | `NTDS\Diagnostics` の `16 LDAP Interface Events` を `2` 以上にして個別イベント `2889`（既定 `0` では、起動時の警告 `2886` と、24時間集計の `2887`・`2888` のみ）が0件であることを確認し、`2`（強制）へ切り替える |
| `LdapEnforceChannelBinding`（`NTDS\Parameters`） | Windows Server 2022 以前は未設定時 `0`（無効）相当。Windows Server 2025 新規展開では未設定時 `1`（When supported）が既定、`2` が常時必須（Always）[[9]](#ch68-ref-9) | `16 LDAP Interface Events` を `2` 以上にして個別イベント `3039` および `When supported` 下で `Always` 時に拒否される接続元を示す `3074`・`3075` を収集し（既定 `0` では、CBT のポリシーが Never の DC でだけ `3040`・`3041` が出る）、非対応クライアントを解消して `2` を目指す |
| `StrongCertificateBindingEnforcement`（`Kdc`） | 2025年2月11日以降の更新で未設定時の既定が完全強制（`2` 相当）。値 `0`（無効）は2023年4月11日以降無視され、互換モード（`1`）も2025年9月9日以降の更新で撤去済み[[6]](#ch68-ref-6) | 更新済み DC では常時完全強制で動作する。イベント `39`・`40`・`41` が出た場合は互換設定で戻さず、証明書の SID 拡張付与や強い明示マッピングで解消する |
| DC 証明書の有効期限（`Cert:\LocalMachine\My`） | 既定テンプレートは通常1年（自動登録は有効期間の80%経過かつテンプレートの更新期間内（既定6週間など）に入った時点で更新開始） | 残日数 `60` 日で警告、`30` 日で重大アラートを発報し、自動登録失敗を期限切れ前に検知する |

<a id="ch68-hands-on" name="ch68-hands-on"></a>

## 4. 実機で確かめる：段階的強制の監査状態と長期サイクル項目の実機点検

<a id="ch68-ho-tools" name="ch68-ho-tools"></a>

### 4.1 道具、権限、確認環境

月次および四半期・年次サイクルで確認する「段階的強制の監査状態」と「長期サイクル項目（`krbtgt`・バックアップ鮮度・DC 証明書）」を、実機で読み取ります。この部の操作はすべて読み取りだけで、状態を変更しないため、戻す作業はありません。

- **実行環境**：DC 上の PowerShell（管理用コンソール）、または対象 DC へリモート読み取りできる管理端末
- **必要な権限**：レジストリ、Directory Service イベントログ、`Cert:\LocalMachine\My` の読み取り権限を持つ管理アカウント。`repadmin /showbackup` など DC の管理者権限を要する可能性のある点検は、Tier 0 の権限として扱います
- **確認する項目**：[4.2節](#ch68-ho-enforcement-audit)で LDAP 署名・CBT・証明書強マッピングのレジストリ設定と監査イベント件数を、[4.3節](#ch68-ho-long-cycle)で `krbtgt` 経過日数・バックアップ鮮度・DC 証明書残日数を確認します

<a id="ch68-ho-enforcement-audit" name="ch68-ho-enforcement-audit"></a>

### 4.2 LDAP 署名・チャネルバインディング・証明書強マッピングの強制状態と監査イベントを点検する

個別の接続元を記録するイベント `2889`・`3039`、および `When supported` 下で `Always` 切替時に拒否されるクライアントを洗い出す `3074`・`3075` を記録するには、事前の診断設定が必要です。`HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` の `16 LDAP Interface Events` を、既定の `0` から `2` 以上へ設定してください。既定 `0` のままでは、起動時の警告 `2886`、署名の24時間集計（`2887`・`2888`）と、CBT のポリシーが Never の DC での `3040`・`3041` だけが記録され、`2889` や `3039` が0件に見えてしまいます。CBT のポリシーが When supported の DC（新しく展開した Windows Server 2025 の既定）では、既定 `0` のままだと CBT のイベントは何も記録されません（詳細な手順は[第18章 4.6節](18-ldap-security.md#ch18-signing-cbt-events)を参照）。

AD セキュリティ強化の強制モード切替に向けて、次のコマンドで DC 上の関連レジストリ値と、直近7日間の Directory Service 監査イベント（`2886`〜`2889`、`3039`〜`3041`）の発生件数を確認してください。CBT の `Always` 移行に向けた監査では、以下の `Id` 配列に `3074,3075` も加えて集計します。

```powershell
# LDAP署名・CBT・KDC証明書強マッピングのレジストリ値を確認する
[PSCustomObject]@{
    LDAPServerIntegrity                 = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' -Name LDAPServerIntegrity -ErrorAction SilentlyContinue).LDAPServerIntegrity
    LdapEnforceChannelBinding           = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' -Name LdapEnforceChannelBinding -ErrorAction SilentlyContinue).LdapEnforceChannelBinding
    StrongCertificateBindingEnforcement = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Kdc' -Name StrongCertificateBindingEnforcement -ErrorAction SilentlyContinue).StrongCertificateBindingEnforcement
    CertificateBackdatingCompensation   = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Kdc' -Name CertificateBackdatingCompensation -ErrorAction SilentlyContinue).CertificateBackdatingCompensation
} | Format-List

# 直近7日間のDirectory Service監査イベント（2886〜2889, 3039〜3041）を集計する
# CBT の Always への移行を監査するときは、Id に 3074,3075 を加える
Get-WinEvent -FilterHashtable @{
    LogName   = 'Directory Service'
    Id        = 2886,2887,2888,2889,3039,3040,3041
    StartTime = (Get-Date).AddDays(-7)
} -ErrorAction SilentlyContinue |
    Group-Object Id |
    Select-Object Count,Name |
    Format-Table -AutoSize
```

実行結果を[画面68-4](#ch68-screen-verify-73-04)に示します。

<a id="ch68-screen-verify-73-04" name="ch68-screen-verify-73-04"></a>

![画面68-4 LDAP 署名・CBT・証明書強マッピングのレジストリ値と直近7日間の Directory Service 監査イベント件数](../images/captures/VERIFY-65-04.png)

**画面68-4**　LDAP 署名・CBT・証明書強マッピングのレジストリ値と直近7日間の Directory Service 監査イベント件数

| 項目 | 画面の値 | 読み方 |
|---|---|---|
| `LDAPServerIntegrity` | `1` | 署名レベルは任意（Windows Server 2025 新規展開では強制ポリシー既定有効により実効は署名必須） |
| `LdapEnforceChannelBinding` | 空欄（未設定） | OS 既定が適用（Windows Server 2025 新規展開は `1`＝When supported、Windows Server 2022 以前は `0` 相当） |
| `StrongCertificateBindingEnforcement` | 空欄（未設定） | 2025年2月11日以降の更新済み DC では未設定で完全強制（`2` 相当）。2025年9月9日以降は互換モード（`1`）も撤去済み |
| `CertificateBackdatingCompensation` | 空欄（未設定） | 証明書の発行時刻がアカウント作成時刻より古いとき、KDC が許容する差（秒）を決める値で、弱いマッピングにだけ関わる。未設定の既定は10分で、`StrongCertificateBindingEnforcement` が `2`（完全強制）のときは効かない |
| Directory Service 監査イベント | `2888` が `1` 件、`2889` が `1` 件 | `2888` は署名の強制によって拒否した署名なし [LDAP バインド](../GLOSSARY.md#term-ldap-bind)の集計、`2889`（診断レベル `2`）はその送り元。この DC はすでに署名を強制しており、送り元は接続に失敗している |

`LDAPServerIntegrity` は `1` である一方、`LdapEnforceChannelBinding`、`StrongCertificateBindingEnforcement`、`CertificateBackdatingCompensation` の3項目が空欄になっています。レジストリ値が未設定（値が存在しない）であることは「機能がオフ」という意味ではなく、**「その DC の OS バージョンと累積更新プログラムの既定値が適用されている状態」**を示します。たとえば Windows Server 2025 の新規展開 DC では `LdapEnforceChannelBinding` が空欄でも実効は `1`（When supported）で動作し、2025年2月11日以降の更新済み DC では `StrongCertificateBindingEnforcement` が空欄でも完全強制（`2` 相当）で動作します。OS の既定に任せず動作を固定したい場合（たとえば `LDAPServerIntegrity=2` や `LdapEnforceChannelBinding=2`）は、監査イベントを確認したうえで GPO またはレジストリで明示設定します。

直近7日間の Directory Service ログには、イベント `2888` が `1` 件、イベント `2889` が `1` 件記録されています。イベント `2889` は、`16 LDAP Interface Events` が `2` 以上の環境で署名なし LDAP バインドを行ったクライアントの IP アドレスとアカウントを記録するイベントです（Windows Server 2025 で `LDAPServerEnforceIntegrity` と `LDAPServerIntegrity` を切り替えて平文シンプルバインドの拒否と `2889` 記録を比べた実測は[第18章 4.7.2節](18-ldap-security.md#ch18-screen-verify-18-19)）。一方の `2888` は、署名の強制によって DC が拒否した署名なし LDAP バインドの24時間の集計です。この DC は、`LDAPServerIntegrity` が `1` のままでも、強制ポリシー（`LDAPServerEnforceIntegrity`）によって署名をすでに必須にしており、`2889` の送り元は LDAP の操作に現に失敗しています。`2889` の詳細メッセージから送り元のホストとアカウントを特定し、LDAP 署名または LDAPS を使うように直してください。強制ポリシーを無効にした DC や Windows Server 2022 以前の DC では拒否が起きず、`2888` の代わりに、許可した署名なし LDAP バインドの集計 `2887` が出ます。この場合は、`2887` と `2889` が0件になってから `LDAPServerIntegrity=2`（強制）へ切り替えます。

<a id="ch68-ho-long-cycle" name="ch68-ho-long-cycle"></a>

### 4.3 krbtgt 経過日数・バックアップ鮮度・DC 証明書残日数を横断点検する

四半期・年次の長期サイクル項目である `krbtgt` のパスワード経過日数、各名前付けコンテキスト（NC）の最終バックアップ時刻（`dSASignature`）、および DC 自身のローカル証明書の有効期限残日数を次の3つのコマンドでまとめて点検してください。

```powershell
# krbtgt の最終パスワード変更日時と経過日数を確認する
$krbtgt = Get-ADUser -Identity krbtgt -Properties PasswordLastSet
[PSCustomObject]@{
    Account         = 'krbtgt'
    PasswordLastSet = $krbtgt.PasswordLastSet
    AgeDays         = [int]((Get-Date) - $krbtgt.PasswordLastSet).TotalDays
} | Format-Table -AutoSize

# 各パーティションの最終バックアップ記録（dSASignature）を確認する
repadmin /showbackup

# DC ローカルコンピューターストアの証明書有効期限と残日数を確認する
Get-ChildItem Cert:\LocalMachine\My |
    Select-Object Thumbprint,NotAfter,@{N='DaysLeft';E={[int]($_.NotAfter - (Get-Date)).TotalDays}},Subject |
    Sort-Object DaysLeft |
    Format-Table -AutoSize
```

実行結果を[画面68-5](#ch68-screen-verify-73-05)に示します。

<a id="ch68-screen-verify-73-05" name="ch68-screen-verify-73-05"></a>

![画面68-5 krbtgt 経過日数・repadmin /showbackup によるバックアップ鮮度・DC 証明書残日数の横断点検出力](../images/captures/VERIFY-65-05.png)

**画面68-5**　krbtgt 経過日数・repadmin /showbackup によるバックアップ鮮度・DC 証明書残日数の横断点検出力

| 項目 | 画面の値 | 読み方 |
|---|---|---|
| `krbtgt` 経過日数 | `PasswordLastSet=2026/11/08 11:13:36`、`AgeDays=23` | 平時の180日更新基準に対して十分新しく、直近のリセットは不要 |
| バックアップ鮮度（`repadmin /showbackup`） | ルートドメイン側の5つの NC が `2026-11-13 18:26:20`（18日経過）、子ドメイン NC は記録なし | TSL（180日）内だが、日次バックアップ運用ではジョブ停止を即座に調査する。子ドメインの記録がない理由は、子ドメインの DC でも同じコマンドを実行して確かめる |
| DC 証明書残日数（`Cert:\LocalMachine\My`） | `NotAfter=2027/11/11 10:38:48`、`DaysLeft=345` | 十分な余裕あり。残日数60日未満で警告アラートを上げる運用にする |

画面の3項目から、長期サイクル項目の状態を次のように読み取れます。

1. **`krbtgt` 経過日数**：`PasswordLastSet` が `2026/11/08 11:13:36`、`AgeDays` が `23` 日です。平時の180日更新基準に対して十分新しく、直近のリセットは不要と判断できます。
2. **バックアップ鮮度**：`repadmin /showbackup` の出力では、5つの NC（`ForestDnsZones`、`DomainDnsZones`、`Schema`、`Configuration`、ルートドメイン NC）にバックアップ記録が確認できます。日時とバージョンはいずれも `2026-11-13 18:26:20`（バージョン `10`、`dSASignature`）です。一方、末尾に並んだ子ドメインの NC の下には記録がありません。この出力だけでは、子ドメインの DC でバックアップが取られていないのか、この DC が記録を持たないだけなのかは判断できないため、子ドメインの書き込み可能 DC でも同じコマンドを実行して確かめます。また、この出力の時点（2026-12-01）で最終バックアップから18日が経過しています。TSL（既定180日）の範囲内ではあるものの、日次バックアップを前提とする運用では、スケジュールジョブの停止として即座に原因調査・復旧が必要な状態です。
3. **DC 証明書残日数**：この DC の証明書は `NotAfter` が `2027/11/11 10:38:48`、`DaysLeft` が `345` 日であり、十分な余裕があります。自動登録（Autoenrollment）が構成されている環境でも、残日数60日を下回った時点でアラートが上がるようにしておけば、CA 障害やテンプレート権限不備による更新失敗を期限切れ前に検知して対処できます。

<a id="ch68-summary" name="ch68-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
|---|---|---|
| 日次の運用では何を点検し、どのような状態を正常と判断するか | 複製サマリー（稼働中 DC の失敗0・遅延がサイトリンク間隔内）、DC 主要7サービスと `dcdiag` 基本テスト、重大エラーイベント、およびバックアップの成否と鮮度を毎日点検し、停止中 DC やメタデータ残骸の有無も DC の構成一覧と照合します。 | [2.1節](#ch68-daily-ops) |
| 週次の特権監査とアカウントの棚卸しでは、どの項目に注意するか | Tier 0 特権グループの実メンバー一覧を前週のメンバー一覧と照合し、90日超の休眠アカウント、正当な理由のないパスワード無期限設定、および特権解除後も残った `adminCount=1` アカウントを棚卸しします。 | [2.2節](#ch68-weekly-ops) |
| 月次の更新・構成ドリフト・定期ポスチャ評価はどう進めるか | 累積更新プログラムを検証環境・非 FSMO DC・FSMO DC のリング順で適用しつつ、主要 GPO と ACL のベースライン差分を確認し、BloodHound や PingCastle などの評価ツールで新たな攻撃経路の出現を点検します。 | [2.3節](#ch68-monthly-ops)、[3.1節](#ch68-patching-and-enforcement) |
| 四半期・年次の運用で、平時の `krbtgt` 更新と侵害時のリセットはどう違うか | 平時も侵害時も、履歴の2世代から古い鍵を入れ替えるため、ユーザー チケットとサービス チケットの最長有効期間のうち長いほう（既定はどちらも10時間）を超える間隔をあけて2回リセットします（RODC の `krbtgt_<番号>` を含む）。違いは起点で、平時は周期（例：180日ごと）に沿って日程を計画し、侵害時は発覚後に直ちに実施します。あわせて隔離回復訓練、証明書期限棚卸し、DC 入れ替え計画を進めます。 | [2.4節](#ch68-quarterly-yearly-ops)、[4.3節](#ch68-ho-long-cycle) |
| 段階的強制の追跡、自動点検の権限設計、評価結果の優先順位付けはどう設計するか | セキュリティ更新は「導入 → 監査イベント収集と依存解消 → 強制切替」の3段階で進め、自動点検は、ディレクトリの読み取りで足りるものを `Domain Admins` を持たない gMSA で実行し、DC の管理者権限を要するものは Tier 0 として分けて扱い、評価結果は「Tier 0 到達経路 → 横展開 → 棚卸しの項目」の順にトリアージします。 | [3.1節](#ch68-patching-and-enforcement)〜[3.3節](#ch68-assessment-triage)、[4.2節](#ch68-ho-enforcement-audit) |

関係する章を、話題ごとに次の表に示します。

| 話題 | 章 |
|---|---|
| 複製の状態確認 | [第11章 2.10節](11-replication-model.md#ch11-ov-reading) |
| SYSVOL 複製 | [第13章](13-sysvol-dfsr.md#ch13-overview) |
| LDAP 署名とチャネルバインディング | [第18章 2.4節](18-ldap-security.md#ch18-channel-binding) |
| バックアップとオブジェクト・フォレスト回復 | [第27章](27-recovery-recycle-bin.md#ch27-overview) |
| gMSA と dMSA | [第35章](35-managed-service-accounts.md#ch35-overview) |
| `AdminSDHolder` | [第41章 2.6節](41-administrative-delegation.md#ch41-protected-inheritance) |
| AD CS と証明書の自動登録 | [第57章 2.4節](57-certificate-services.md#ch57-enrollment-renewal) |
| [強い証明書マッピング](../GLOSSARY.md#term-strong-certificate-mapping) | [第58章 2.2節](58-certificate-account-mapping.md#ch58-candidate-binding) |
| 特権アクセスの保護 | [第60章](60-privileged-access.md#ch60-overview) |
| LAPS | [第61章](61-windows-laps.md#ch61-overview) |
| 攻撃経路の評価ツール | [第62章 2.5節](62-security-attacks-defense-tier-model.md#ch62-assessment-tools) |
| セキュリティベースラインの基準値とハーデニングの導入順 | [Active Directory のハーデニング](63-ad-hardening.md#ch63-overview) |
| Tier 境界のドリフト検出 | [第64章 3.4節](64-tier-model.md#ch64-tier-drift-audit) |
| 侵害からの回復 | [第66章](66-post-compromise-forest-recovery.md#ch66-overview) |
| セキュリティ監査ログ | [第67章](67-security-audit-logs.md#ch67-overview) |
| 症状起点の切り分け | [第70章](70-troubleshooting-diagnostics.md#ch70-overview) |
| AD 運用イベントログ | [第71章](71-ad-operational-event-logs.md#ch71-overview) |

次の[第69章](69-performance-resource-consumption.md#ch69-overview)は、DC の負荷や応答遅延を数値で調べる手がかりとして、[`lsass.exe`](../GLOSSARY.md#term-lsass) 内部のスレッドやキャッシュの動作と、平常時の基準値の計測を扱います。

<a id="ch68-references" name="ch68-references"></a>

## 参考資料

- [1] <a id="ch68-ref-1" name="ch68-ref-1"></a>Microsoft Learn、Best practices for securing Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/best-practices-for-securing-active-directory
- [2] <a id="ch68-ref-2" name="ch68-ref-2"></a>Microsoft Learn、AD Forest Recovery Guide。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-guide
- [3] <a id="ch68-ref-3" name="ch68-ref-3"></a>Microsoft Learn、AD Forest Recovery - Reset the krbtgt password。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-reset-the-krbtgt-password
- [4] <a id="ch68-ref-4" name="ch68-ref-4"></a>Microsoft Learn、AD DS Tier Model for Privileged Access Security in Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/tier-model
- [5] <a id="ch68-ref-5" name="ch68-ref-5"></a>Microsoft Support、KB5008380—Authentication updates (CVE-2021-42287)。https://support.microsoft.com/en-us/topic/kb5008380-authentication-updates-cve-2021-42287-9dafac11-e0d0-4cb8-959a-143bd0201041
- [6] <a id="ch68-ref-6" name="ch68-ref-6"></a>Microsoft Support、KB5014754: Certificate-based authentication changes on Windows domain controllers。https://support.microsoft.com/en-us/topic/kb5014754-certificate-based-authentication-changes-on-windows-domain-controllers-ad2c23b0-15d8-4340-a468-4d4f3b188f16
- [7] <a id="ch68-ref-7" name="ch68-ref-7"></a>Microsoft Support、KB5020805: How to manage Kerberos protocol changes related to CVE-2022-37967。https://support.microsoft.com/en-us/topic/kb5020805-how-to-manage-kerberos-protocol-changes-related-to-cve-2022-37967-997e9acc-67c5-48e1-8d0d-190269bf4efb
- [8] <a id="ch68-ref-8" name="ch68-ref-8"></a>Microsoft Learn、LDAP signing for Active Directory Domain Services on Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing
- [9] <a id="ch68-ref-9" name="ch68-ref-9"></a>Microsoft Learn、LDAP Channel Binding in Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-channel-binding
- [10] <a id="ch68-ref-10" name="ch68-ref-10"></a>Microsoft Learn、Group Managed Service Accounts Overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-managed-service-accounts/group-managed-service-accounts/group-managed-service-accounts-overview
- [11] <a id="ch68-ref-11" name="ch68-ref-11"></a>Microsoft Support、KB5021131: How to manage the Kerberos protocol changes related to CVE-2022-37966。https://support.microsoft.com/topic/kb5021131-how-to-manage-the-kerberos-protocol-changes-related-to-cve-2022-37966-fd837ac3-cdec-4e76-a6ec-86e67501407d
- [12] <a id="ch68-ref-12" name="ch68-ref-12"></a>Microsoft Support、KB5073381: Kerberos Key Distribution Center RC4 default disablement。https://support.microsoft.com/help/5073381
