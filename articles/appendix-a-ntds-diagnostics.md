# 付録A NTDS 診断ログの実測

<!-- chapter-format: appendix -->

[前の章：第76章](76-cloud-identity-migration.md)｜[目次](../README.md#章一覧)｜[次の付録：付録B](appendix-b-performance-benchmarks.md)

> [!NOTE]
> 本文と表の数値は、この付録の測定条件での実測値であり、製品仕様の保証値ではありません。

適用日: **2026-12-01**。主対象は Windows Server 2025 Datacenter（OS ビルド `26100.33650`）の Active Directory Domain Services（AD DS）です。

<a id="appA-key-points" name="appA-key-points"></a>

**この付録のキーポイント**

- `NTDS\Diagnostics` の全27項目を個別にレベル 5 として標準11操作を実行すると、ベースライン（全項目 `0` のときにガベージコレクションの実行（`OP10`）で出力される4件）を除いて482件のイベントが追加されました。そのうち 90.7%（437件）は `16 LDAP Interface Events`（220件）、`5 Replication Events`（112件）、`9 Internal Processing`（105件）の3項目に集中しています。
- 追加出力が確認できた全12項目についてレベル `1`〜`5` の全段階を実測し、ベースライン常時出力を含む全52個のイベント ID について最小の診断レベル（`min_diag_level`）と記録内容を特定しました（全一覧は[4.4節](#appA-results-catalog)および `data/appendix-a/ntds-diag-observed-catalog.csv`）。
- `15 Field Engineering` のイベント `1644` は既定のしきい値では小規模環境で出力されず、`NTDS\Parameters` のしきい値を下げて初めて記録されました。イベント `1644` の XML は `<EventData>` 配下に `Name` 属性を持たない位置依存の `<Data>` 要素として格納されます。
- Windows Server 2025 の[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）は、新規の展開では既定で [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）署名を要求します。サーバー側のポリシーを設定済みの環境をアップグレードした場合は、そのポリシーが維持されます[[5]](#appA-ref-5)。この測定環境でも署名が要求されるため、標準操作ではイベント `2889` は0件でした。平文の簡易バインドを送信するクライアントが接続した時点で初めて `16 LDAP Interface Events`（最小の診断レベル `1`、運用推奨 `2`）により `2889`（`Binding Type: 1`）と `1535` が記録されました。
- 全27項目を同時にレベル 5 とすると、単一ワークロード（実測 38.146秒）でも422件（422件 ÷ 38.146秒で毎分約663.8件、書き出し `.evtx` 換算で毎分 1.68 MiB）のイベントが生成されます。運用では対象項目を1〜2個に絞り、必要最小限のレベルで短時間だけ有効にし、使い終えたら必ず `0` へ戻してください。

**目次**

- [1. 要約](#appA-executive-summary)
- [2. 目的と測定条件](#appA-conditions)
  - [2.1 検証する問いと対象外の範囲](#appA-conditions-scope)
  - [2.2 測定環境と前提条件](#appA-conditions-env)
- [3. 方法](#appA-methodology)
  - [3.1 標準ワークロード（11操作）と補足操作](#appA-method-workload)
  - [3.2 計測フェーズと誤設定を防ぐ仕組み](#appA-method-phases)
- [4. 結果](#appA-results)
  - [4.1 フェーズ A-1：全27項目個別レベル 5 の出力イベント](#appA-results-a1)
  - [4.2 フェーズ A-2・A-3：レベル 1・3・5 の段階差と全項目同時レベル 5 の負荷](#appA-results-level)
  - [4.3 代表イベントの画面と XML・XPath フィルター](#appA-results-screens)
  - [4.4 実測で確認できた全52イベント ID の網羅一覧](#appA-results-catalog)
- [5. 考察と逆引き指針](#appA-discussion)
  - [5.1 現象から選ぶ診断カテゴリと推奨レベルの逆引き表](#appA-discussion-lookup)
  - [5.2 レベル 5 同時設定を避ける理由としきい値・署名の注意点](#appA-discussion-cautions)
- [6. 再現手順とデータ](#appA-reproduction)
- [まとめ](#appA-summary)
- [参考資料](#appA-references)

<a id="appA-executive-summary" name="appA-executive-summary"></a>

## 1. 要約

Windows Server 2025 の DC 2台で構成した隔離[フォレスト](../GLOSSARY.md#term-forest)で、`HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` の全27項目を1つずつレベル 5 へ引き上げました。各項目について、認証・検索・作成変更削除・複製・[Knowledge Consistency Checker](../GLOSSARY.md#term-kcc)（KCC）・[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）・スキーマ更新・ガベージコレクション・バックアップ確認の標準11操作を実行した結果の抜粋は次の表のとおりです。

| 計測フェーズ | 条件 | 出力イベント数 | 主な所見 |
|---|---|---:|---|
| ベースライン | 全27項目 `0` | 4件 | `OP10`（ガベージコレクション）の `700`・`701`・`3027`・`3033` のみ出力 |
| フェーズ A-1（個別レベル 5） | 27項目を1項目ずつ `5`（既定しきい値） | 総計590件（ベースライン4件×27回＝108件を除く追加 +482件） | 27項目中12項目で追加出力。上位3項目（`16` 追加 +220件［総数224件］、`5` 追加 +112件［総数116件］、`9` 追加 +105件［総数109件］）が追加分の 90.7% を占有 |
| フェーズ A-1 補足（項目 15） | `15 Field Engineering = 5`（しきい値引き下げ） | 総数8件（追加 +4件） | `1644` が3件（`OP03` で1件、`OP09` で2件）、`1643` が1件出力 |
| フェーズ A-2（段階比較） | 項目 `1`・`5`・`15`・`16` をレベル `1`・`3`・`5` | レベル 1：総計18件 → レベル 3：総計43件 → レベル 5：総計365件（ベースライン含む4項目合計） | `5 Replication Events` は総数 5 → 28 → 137件（追加 +1 → +24 → +133件）、`16 LDAP Interface Events` はレベル 5 で `1138`/`1139` が急増し総数212件（追加 +208件）。A-1 とは別の試行で、背景処理の違いにより同じレベル 5 でも 12〜21件ほど件数が異なる |
| フェーズ A-3（全項目同時 5） | 全27項目を同時に `5`（実測 38.146秒） | 総数422件（422件 ÷ 38.146秒で毎分663.8件） | 書き出し `.evtx` 換算で毎分 1.68 MiB、`lsass` 平均 CPU 0.16%（試験負荷のみの単発値） |
| 補足：レベル `1`〜`5` 全段階の網羅 | イベントが出た12項目（`1, 5, 6, 8, 9, 10, 15, 16, 21, 23, 24, 27`）＋ `NTDS` 再起動（`11`・`12`） | 全52イベント ID（＋`12` 再起動時の `1551`） | 各イベント ID の最小の診断レベル（`0`〜`5`）と `<Data>` 構成を確定し、`data/appendix-a/ntds-diag-observed-catalog.csv` へ収録 |

これらの数値は、オブジェクト数556件・定常トラフィックほぼゼロの2台構成における相対比較です。本番 DC では、LDAP 検索や複製トランザクションの頻度、DC 台数、クライアント要求数に応じて、イベントの生成量と CPU 消費がさらに増えます。レベルは段階的に上げ、そのつど負荷を確かめてください。

<a id="appA-conditions" name="appA-conditions"></a>

## 2. 目的と測定条件

<a id="appA-conditions-scope" name="appA-conditions-scope"></a>

### 2.1 検証する問いと対象外の範囲

この実測は、[第71章 3.2節](71-ad-operational-event-logs.md#ch71-diag-items)で説明した `NTDS\Diagnostics` の全27項目について、次の3つの問いに実測データで答えることを目的とします。

1. 各項目をレベル 5 へ引き上げたとき、どの運用操作でどのイベント ID が何件 `Directory Service` ログへ出力されるか。
2. 頻出する4項目（`1`・`5`・`15`・`16`）でレベル 1・3・5 の間にどのような段階差があるか。
3. 全27項目を同時にレベル 5 としたときのイベント生成率とログ消費量はどの程度か。

対象外とする範囲は次のとおりです。

- [Netlogon](../GLOSSARY.md#term-netlogon) デバッグログ（`netlogon.log`）、[Kerberos](../GLOSSARY.md#term-kerberos)、[グループポリシー](../GLOSSARY.md#term-group-policy) サービス（GPSvc）、分散ファイルシステムレプリケーション（[DFSR](../GLOSSARY.md#term-dfsr)）、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）分析ログ、Schannel など `Directory Service` 以外のログ系統。
- [DC の昇格](../GLOSSARY.md#term-dc-promotion)・降格（`17 Setup`）、サイト間 SMTP メッセージング（`19 Inter-site Messaging`）、フォレスト間クレーム変換（`25 Transformation Engine`）、クレームベース アクセス制御（`26 Claims-Based Access Control`）など、単一サイト・単一ドメインの定常操作では出力されないイベント群。ただし `11 Initialization/Termination` と `12 Service Control` は、補足として `NTDS` サービスの再起動時にレベル別の出力を確かめました。

<a id="appA-conditions-env" name="appA-conditions-env"></a>

### 2.2 測定環境と前提条件

実測は、運用環境や別フォレストから隔離した使い捨てフォレストの2台の DC（主測定 DC とパートナー DC）で実施しました。`data/appendix-a/env-metadata.json` に記録された環境条件は次の表のとおりです。

| 項目 | 測定値・設定値 |
|---|---|
| 記録時刻（UTC） | `2026-12-01T20:02:27.0905020Z` |
| 主測定 DC / パートナー DC | 主測定 DC（4 vCPU / 8,192 MiB、ゲスト認識 7.93 GiB）/ パートナー DC（2 vCPU / 4,096 MiB） |
| フォレスト / ドメイン | 単一ドメイン・単一サイトのフォレスト |
| OS / ビルド | `Microsoft Windows Server 2025 Datacenter`（OS ビルド `26100.33650`） |
| [フォレスト機能レベル](../GLOSSARY.md#term-ffl)（FFL）/ [ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL） | `Windows2016Forest` / `Windows2016Domain` |
| ホスト CPU / 仮想ディスク | `AMD Ryzen 7 PRO 6850H with Radeon Graphics` / `QEMU QEMU HARDDISK`（SSD、60 GiB） |
| データベースパス | `C:\WINDOWS\NTDS\ntds.dit` |
| `tombstoneLifetime` / [AD ごみ箱](../GLOSSARY.md#term-ad-recycle-bin) | `2` 日 / 無効（`false`） |
| 測定時の総オブジェクト数 | `556` 件（試験用の[組織単位](../GLOSSARY.md#term-ou)（OU）`OU=DiagWorkload` のフィラーユーザー300件を含む） |
| PowerShell バージョン | `5.1.26100.33648` |
| `Directory Service` ログ最大サイズ | 循環上書きを防ぐため 1 GiB（`wevtutil sl "Directory Service" /ms:1073741824`）へ事前拡張 |

<a id="appA-methodology" name="appA-methodology"></a>

## 3. 方法

<a id="appA-method-workload" name="appA-method-workload"></a>

### 3.1 標準ワークロード（11操作）と補足操作

各試行では、次の11操作を固定順序で実行し、各操作の開始 UTC 時刻と終了 UTC 時刻の間に出力された `Directory Service` ログのイベントを `Get-WinEvent` で集計しました。操作間には既定2秒（`OP06`・`OP07` は4秒、`OP10` は10秒）の待機を入れ、イベントの帰属区間を分離しています。

| 操作 ID | 操作内容 | 実行コマンド・処理 |
|---|---|---|
| `OP01` | 認証とルート検索 | `LdapConnection`（TCP 389、`Negotiate`、`Sealing = $true`）で試験用ユーザー `diag-auth` としてバインドし、RootDSE を検索 |
| `OP02` | インデックスあり LDAP 検索 | `Get-ADUser -LDAPFilter '(sAMAccountName=diag-u01)' -Server <主測定 DC>` |
| `OP03` | インデックスなし中間一致検索 | `Get-ADUser -LDAPFilter '(description=*diag-marker*)' -Server <主測定 DC>`（`OU=DiagWorkload` 配下のフィラーユーザー300件を走査） |
| `OP04` | 作成・変更・グループ追加・削除 | `New-ADUser` → `Set-ADUser -Description` → `Add-ADGroupMember`（`diag-g`）→ `Remove-ADUser` |
| `OP05` | 別 DC でのパスワード変更 | パートナー DC に対して `Set-ADAccountPassword` を実行し、プライマリドメインコントローラー（PDC）エミュレーターである主測定 DC への緊急パスワード更新通知を発生 |
| `OP06` | 複製の強制同期 | `repadmin /syncall <主測定 DC> <ドメインの DN> /AdeP` |
| `OP07` | KCC トポロジー計算 | `repadmin /kcc <主測定 DC>` |
| `OP08` | グローバルカタログ検索 | `Get-ADObject -LDAPFilter '(sAMAccountName=diag-u01)' -Server <主測定 DC>:3268` |
| `OP09` | スキーマキャッシュ更新 | RootDSE の `schemaUpdateNow = 1` を書き込み |
| `OP10` | ガベージコレクション実行 | RootDSE の `doGarbageCollection = 1` を書き込み |
| `OP11` | バックアップ状態の確認 | `vssadmin list writers` および `wbadmin get versions`（事前に `Windows-Server-Backup` 機能を導入） |

これら11操作に加え、イベント `1644` と `2889` の詳細確認および画面採取のため、次の2つの補足操作（`phase = supplement`）を実行しました。

- `OPX01`（インデックスなし中間一致検索）：`15 Field Engineering = 5`、`Expensive Search Results Threshold = 10`、`Inefficient Search Results Threshold = 5`（`Search Time Threshold (msecs)` は未設定）の条件で、`OU=DiagWorkload` を起点に `(description=*diag-marker*)` を検索。
- `OPX02`（平文の簡易バインド）：`16 LDAP Interface Events = 2` の条件で、平文の簡易バインド（TCP 389、TLS なし、試験用アカウント `diag-bind`）を送信。

<a id="appA-method-phases" name="appA-method-phases"></a>

### 3.2 計測フェーズと誤設定を防ぐ仕組み

実験は次の4段階と補足計測で実施しました。どのフェーズでも `try ... finally` ブロック内で全27項目を `0` へ戻し、`0` 以外の値が残っていないことをスクリプトが自動検証しています。

1. **ベースライン（`baseline`）**：全27項目が `0` のまま11操作を実行し、診断レベルに依存せず出力されるイベントを確認しました。
2. **フェーズ A-1（`single_lv5`）**：項目 `1`〜`27` を1つずつレベル `5` にして11操作を実行し、直後に `0` へ戻しました。`15 Field Engineering` のみ、既定しきい値（`default`）に加えてしきい値を引き下げた条件（`lowered`：`Expensive = 10`、`Inefficient = 5`、`Search Time = 0`）でも測定しました。
3. **フェーズ A-2（`level_compare`）**：代表4項目（`1`・`5`・`15`・`16`）についてレベル `1`・`3`・`5` で11操作を実行し、段階ごとの差分を比較しました。
4. **フェーズ A-3（`all_lv5`）**：全27項目を同時にレベル `5` にして11操作を1回だけ実行し、総イベント数・書き出し `.evtx` 容量・`lsass` の平均 CPU 使用率を記録しました。
5. **補足：レベル `1`〜`5` の全段階計測と `NTDS` サービス再起動検証**：フェーズ A-1 でイベントの出力が確認できた全12項目（`1, 5, 6, 8, 9, 10, 15, 16, 21, 23, 24, 27`）についてレベル `1`〜`5` のすべてを個別に実行しました。ベースライン常時出力を含む全52イベント ID の正確な最小の診断レベル（`min_diag_level`）と記録内容は、`data/appendix-a/ntds-diag-observed-catalog.csv` に確定しています。さらに `11 Initialization/Termination` と `12 Service Control` については、主測定 DC 上で `NTDS` サービスの再起動をレベル `0`〜`5` で実施し、レベル依存で増えるイベントの有無を確認しました。

クラシック形式の `Directory Service` イベントを PowerShell の `Get-WinEvent` で一括取得すると、`EventRecord.TaskDisplayName` がまれに別カテゴリの表示名を返す挙動を実測で確認しました。たとえばイベント `2041` は、XML 上の数値が `<Task>9</Task>`（`Internal Processing`）であるにもかかわらず、`TaskDisplayName` が `Garbage Collection` と表示される場合がありました。自動集計スクリプトでは表示名文字列ではなく、イベント XML 内の数値 `<Task>` ID を正として分類しています。

<a id="appA-results" name="appA-results"></a>

## 4. 結果

<a id="appA-results-a1" name="appA-results-a1"></a>

### 4.1 フェーズ A-1：全27項目個別レベル 5 の出力イベント

ベースライン（全項目 `0`）では、`OP10`（ガベージコレクション）の実行時に4件のイベント（`700`・`701`［タスク `Performance`］、`3027`・`3033`［タスク `Garbage Collection`］）が出力され、他の10操作では0件でした。この4件は全27項目の個別レベル 5 実行でも毎回同じように記録されるため、以下の集計では「総件数」と「ベースライン4件を除いた追加件数」を併記します。

項目ごとの追加イベント件数とイベントを出した操作の内訳を[図A-1](#figure-appendix-a-ntds-diagnostics-01)に示します。

<a id="figure-appendix-a-ntds-diagnostics-01" name="figure-appendix-a-ntds-diagnostics-01"></a>

![図A-1 NTDS\Diagnostics 項目別のレベル5出力イベント件数とイベントを出した操作の内訳](../images/appendix-a-ntds-diagnostics-01.png)

**図A-1**　NTDS\\Diagnostics 項目別のレベル5出力イベント件数とイベントを出した操作の内訳

[図A-1](#figure-appendix-a-ntds-diagnostics-01)のとおり、標準11操作の実行時にベースライン4件を超えて追加出力されたのは12項目（残る15項目は0件）です。`16 LDAP Interface Events`（追加220件）、`5 Replication Events`（追加112件）、`9 Internal Processing`（追加105件）の3項目だけで既定しきい値における追加イベント 482件の 90.7% を占め、特に `OP06`（強制複製）と `OP04`（オブジェクト作成・変更・削除）で件数が集中しています。

全27項目の個別レベル 5 実測結果（`data/appendix-a/ntds-diag-events.csv`、`phase = single_lv5`）は次の表のとおりです。

| 番号 | レジストリ値名 | 総件数 | 追加件数 | イベントを出した操作（追加分） | 追加出力された主なイベント ID（件数） |
|---:|---|---:|---:|---|---|
| 1 | `1 Knowledge Consistency Checker` | 10 | 6 | `OP07`(6) | `1009`(1), `1013`(1), `1133`(1), `1485`(1), `1486`(1), `1902`(1) |
| 2 | `2 Security Events` | 4 | 0 | なし | — |
| 3 | `3 ExDS Interface Events` | 4 | 0 | なし | — |
| 4 | `4 MAPI Interface Events` | 4 | 0 | なし | — |
| 5 | `5 Replication Events` | 116 | 112 | `OP06`(72), `OP05`(31), `OP09`(6), `OP07`(3) | `1239`(32), `1240`(24), `1412`(12), `1413`(9), `1172`(7), `1072`(6), `1073`(6), `1060`/`1070`/`1360`/`1363`/`1364`/`1366`/`2986`(各2), `1955`/`3008`(各1) |
| 6 | `6 Garbage Collection` | 9 | 5 | `OP10`(4), `OP01`(1) | `1005`(1), `1006`(1), `1646`(1), `2041`(1), `1172`(1) |
| 7 | `7 Internal Configuration` | 4 | 0 | なし | — |
| 8 | `8 Directory Access` | 12 | 8 | `OP04`(6), `OP01`(1), `OP10`(1) | `1174`(5), `2041`(3) |
| 9 | `9 Internal Processing` | 109 | 105 | `OP06`(60), `OP07`(19), `OP02`(5), `OP04`(5), `OP09`(5), `OP03`(4), `OP11`(4), `OP08`(2), `OP05`(1) | `1166`(69), `1167`(28), `1481`(7), `2041`(1) |
| 10 | `10 Performance Counters` | 5 | 1 | `OP10`(1) | `2041`(1) |
| 11 | `11 Initialization/Termination` | 4 | 0 | なし | — |
| 12 | `12 Service Control` | 4 | 0 | なし | — |
| 13 | `13 Name Resolution` | 4 | 0 | なし | — |
| 14 | `14 Backup` | 4 | 0 | なし | —（状態確認のみ。[システム状態バックアップ](../GLOSSARY.md#term-system-state)実行は対象外） |
| 15 | `15 Field Engineering`（既定しきい値） | 5 | 1 | `OP10`(1) | `1643`(1) |
| 15 | `15 Field Engineering`（しきい値引き下げ） | 8 | 4 | `OP09`(2), `OP03`(1), `OP10`(1) | `1644`(3), `1643`(1) |
| 16 | `16 LDAP Interface Events` | 224 | 220 | `OP06`(122), `OP04`(50), `OP07`(12), `OP09`(7), `OP02`(6), `OP03`(6), `OP08`(6), `OP01`(5), `OP10`(4), `OP11`(2) | `1138`(103), `1139`(103), `3092`(12), `1535`(2) |
| 17 | `17 Setup` | 4 | 0 | なし | — |
| 18 | `18 Global Catalog` | 4 | 0 | なし | — |
| 19 | `19 Inter-site Messaging` | 4 | 0 | なし | — |
| 20 | `20 Group Caching` | 4 | 0 | なし | — |
| 21 | `21 Linked-Value Replication` | 7 | 3 | `OP04`(2), `OP05`(1) | `1674`(1), `1679`(1), `1955`(1) |
| 22 | `22 DS RPC Client` | 4 | 0 | なし | — |
| 23 | `23 DS RPC Server` | 22 | 18 | `OP06`(10), `OP07`(4), `OP05`(2), `OP10`(2) | `1489`(6), `1490`(6), `1487`(2), `1488`(2), `1505`(1), `1506`(1) |
| 24 | `24 DS Schema` | 6 | 2 | `OP09`(2) | `1582`(1), `1846`(1) |
| 25 | `25 Transformation Engine` | 4 | 0 | なし | — |
| 26 | `26 Claims-Based Access Control` | 4 | 0 | なし | — |
| 27 | `27 PDC Password Update Notifications` | 5 | 1 | `OP05`(1) | `3035`(1) |

`27 PDC Password Update Notifications` では、パートナー DC で `Set-ADAccountPassword`（`OP05`）を実行したときに主測定 DC（[PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)）側でイベント `3035` が1件出力されました。また、`21 Linked-Value Replication` では `Add-ADGroupMember`（`OP04`）により[リンク値複製](../GLOSSARY.md#term-linked-value-replication)（LVR）の `1674`・`1679` が記録されました。`14 Backup` は、`vssadmin list writers` と `wbadmin get versions` による状態確認だけでは出力されませんでした。システム状態バックアップの実行時の出力は、この測定の対象外です。

<a id="appA-results-level" name="appA-results-level"></a>

### 4.2 フェーズ A-2・A-3：レベル 1・3・5 の段階差と全項目同時レベル 5 の負荷

代表4項目（`1`・`5`・`15`・`16`）についてレベル 1・3・5 の出力件数を比較した結果と、全27項目を同時にレベル 5 としたフェーズ A-3 の結果を[図A-2](#figure-appendix-a-ntds-diagnostics-02)に示します。

<a id="figure-appendix-a-ntds-diagnostics-02" name="figure-appendix-a-ntds-diagnostics-02"></a>

![図A-2 診断レベル1・3・5の段階差と全27項目同時レベル5の負荷比較](../images/appendix-a-ntds-diagnostics-02.png)

**図A-2**　診断レベル1・3・5の段階差と全27項目同時レベル5の負荷比較

[図A-2](#figure-appendix-a-ntds-diagnostics-02)のとおり、`5 Replication Events` はベースライン4件を除いた追加件数がレベル 1（+1件、総数5件）→ レベル 3（+24件、総数28件）→ レベル 5（+133件、総数137件）と段階的に増える一方、`16 LDAP Interface Events` はレベル 1（+1件、総数5件）・レベル 3（+0件、総数4件）からレベル 5（+208件、総数212件）で急激に増えます。同じレベル 5 でも、[4.1節](#appA-results-a1)のフェーズ A-1 と本節のフェーズ A-2 では件数が 12〜21件ほど異なります。`5 Replication Events` は A-1 で追加 +112件（総数116件）、A-2 で追加 +133件（総数137件）、`16 LDAP Interface Events` は A-1 で追加 +220件（総数224件）、A-2 で追加 +208件（総数212件）です。両フェーズは別の計測試行であり（`data/appendix-a/ntds-diag-events.csv`）、実行時点のバックグラウンド複製、KCC、LDAP セッションのタイミングが異なるためと考えられます。全27項目を同時にレベル 5 とした場合は、合計422件が出力されました。ベースライン4件を含めた総件数と各レベルで新たに増えるイベント ID の詳細は次の2つの表のとおりです。

| 項目（しきい値条件） | レベル 1（総件数 / 追加イベント ID） | レベル 3（総件数 / 追加イベント ID） | レベル 5（総件数 / 追加イベント ID） |
|---|---|---|---|
| `1 Knowledge Consistency Checker` | 4件 / なし | 7件 / `1009`(1), `1013`(1), `1133`(1) | 10件 / レベル 3 の3件に加え `1485`(1), `1486`(1), `1902`(1) |
| `5 Replication Events` | 5件 / `3008`(1) | 28件 / `1072`(5), `1073`(5), `1060`/`1070`/`1360`/`1363`/`1364`/`2986`(各2), `1366`(1), `3008`(1) | 137件 / レベル 3 群に加え `1239`(32), `1240`(24), `1413`(8), `1172`(7), `1412`(6) などが大量追加 |
| `15 Field Engineering`（既定） | 4件 / なし | 4件 / なし | 6件 / `1643`(1), `1955`(1) |
| `15 Field Engineering`（引き下げ） | 4件 / なし | 4件 / なし | 8件 / `1644`(3), `1643`(1) |
| `16 LDAP Interface Events` | 5件 / `1535`(1) | 4件 / なし | 212件 / `1138`(98), `1139`(98), `3092`(10), `1535`(2) |

全27項目を同時にレベル 5 としたフェーズ A-3（`data/appendix-a/ntds-diag-allv5-summary.csv`）の計測値は次の表のとおりです。

| 計測指標 | 実測値 | 補足 |
|---|---:|---|
| 計測区間（UTC） | `20:00:47.849Z`〜`20:01:25.995Z`（実測 `38.146` 秒、CSV の丸め値 `38.1` 秒） | 標準11操作を1回実行 |
| 出力イベント総数 | `422` 件 | 未丸め経過秒数（`38.146` 秒）による毎分換算 `663.8` 件/分 |
| 書き出し `.evtx` 容量 | `1,118,208` バイト（約 `1.07` MiB） | 毎分換算 `1.68` MiB/分（`1,118,208` バイトを `38.146` 秒で換算。実 `.evtx` の増分は事前確保のため `0` バイト） |
| `lsass` 平均 CPU 使用率 | `0.16%` | 4 vCPU 全体に対する割合（他のクライアント負荷がない状態） |
| タスク別の主な内訳 | `LDAP Interface` 170件、`Internal Processing` 103件、`Replication` 103件、`DS RPC Server` 18件、`Garbage Collection` 8件 | 上位3タスクで376件（89.1%）を占有 |

追加出力が確認できた12項目について、レベル `1`〜`5` の全段階を実測しました。`5 Replication Events` では、`1070`・`1072`・`1073`・`1360`・`1363`・`1364`・`2986` がレベル `2` から、属性単位の `1239`・`1412`・`1413` がレベル `4` から、`1240` がレベル `5` から出力されます。同様に、`15 Field Engineering` の集計サマリー `1643`、`9 Internal Processing` の `1166`・`1167`・`1481`・`2041`、`21 Linked-Value Replication` の `1674`・`1679`、`27 PDC Password Update Notifications` の `3035` はいずれもレベル `4` から出力されます。一方、`11 Initialization/Termination` と `12 Service Control` について `NTDS` サービスの再起動をレベル `0`〜`5` で検証したところ、通常の起動・停止イベントはレベル `0` でも出力され、診断レベル引き上げで新たに追加されたのは `12 Service Control` のレベル `2` 以上で出るイベント `1551` のみでした。

<a id="appA-results-screens" name="appA-results-screens"></a>

### 4.3 代表イベントの画面と XML・XPath フィルター

[5.1節](#appA-discussion-lookup)の逆引き表の8つの調査シナリオには、代表イベントが1〜2件ずつ対応します。[画面A-1](#appA-screen-verify-a-01)〜[画面A-10](#appA-screen-verify-a-10)は、そのイベントのプロパティ画面です。

#### 4.3.1 イベント 1009（KCC トポロジー更新開始）

<a id="appA-screen-verify-a-01" name="appA-screen-verify-a-01"></a>

![画面A-1 イベント 1009（Knowledge Consistency Checker、General タブ）](../images/captures/VERIFY-A-01.png)

**画面A-1**　イベント 1009（Knowledge Consistency Checker、General タブ）

[画面A-1](#appA-screen-verify-a-01)は、`1 Knowledge Consistency Checker` をレベル 3 以上にして `repadmin /kcc`（`OP07`）を実行したときに記録されたイベント `1009` です。

| 欄 | 表示値 | 読み方 |
|---|---|---|
| `Event ID` / `Task Category` | `1009` / `Knowledge Consistency Checker` | KCC によるトポロジー更新処理の開始記録（対になる完了イベントは `1013`） |
| `General` 本文 | `The Knowledge Consistency Checker (KCC) has started updating the replication topology for the directory service.` | KCC サイクルが実際に起動した時刻の基準点として使える |
| `Level` / `Source` | `Information` / `ActiveDirectory_DomainService` | 正常処理の診断ログであり、レベル 1 では出力されない |

#### 4.3.2 イベント 1412（複製された属性変更の適用）

<a id="appA-screen-verify-a-02" name="appA-screen-verify-a-02"></a>

![画面A-2 イベント 1412（Replication、General タブ）](../images/captures/VERIFY-A-02.png)

**画面A-2**　イベント 1412（Replication、General タブ）

[画面A-2](#appA-screen-verify-a-02)は、`5 Replication Events` をレベル 5 にした状態でパートナー DC のパスワード変更（`OP05`）が主測定 DC へ複製されたときに記録されたイベント `1412` です。

| 欄 | 表示値 | 読み方 |
|---|---|---|
| `Event ID` / `Task Category` | `1412` / `Replication` | ローカルデータベースへ適用された属性変更1件ごとの詳細記録（レベル 4 以上で出力） |
| `Property` / `Object` | `900a0 (lmPwdHistory)` / `CN=diag-pw,OU=DiagWorkload,DC=bench,DC=example,DC=test` | どのオブジェクトのどの属性が受信適用されたかを属性単位で特定できる |
| `Remote version` / `Remote Originating USN` | `54` / `14272` | 変更元 DC での属性バージョンと発信元更新シーケンス番号（USN） |

#### 4.3.3 イベント 1646（データベース内部の空き領域）

<a id="appA-screen-verify-a-03" name="appA-screen-verify-a-03"></a>

![画面A-3 イベント 1646（Garbage Collection、General タブ）](../images/captures/VERIFY-A-03.png)

**画面A-3**　イベント 1646（Garbage Collection、General タブ）

[画面A-3](#appA-screen-verify-a-03)は、`6 Garbage Collection` を有効にして `doGarbageCollection`（`OP10`）を実行したときに記録されたイベント `1646` です。

| 欄 | 表示値 | 読み方 |
|---|---|---|
| `Event ID` / `Task Category` | `1646` / `Garbage Collection` | オンラインデフラグ完了後の [`ntds.dit`](../GLOSSARY.md#term-ntds-dit) 内部の空き領域（ホワイトスペース）報告 |
| `Free hard disk space (megabytes)` | `20` | データベース内部で再利用可能な空き領域が 20 MiB あることを示す |
| `Total allocated hard disk space (megabytes)` | `39` | データベース全体の割り当て容量（付録 B の[実験 B-4](appendix-b-performance-benchmarks.md#appB-results-b4)の表で、0件時の値として同じ数値を使います） |

イベントのメッセージは単位を `megabytes` と表示します。付録 B の実験 B-4 では、この値と `ntds.dit` の物理サイズ（MiB）との差が、物理サイズを測った全段階で 9 MiB と一定でした。そのため、本書ではこの値を MiB として扱います。

#### 4.3.4 イベント 1644（非効率 LDAP 検索：General タブと Details XML 表示）

<a id="appA-screen-verify-a-04" name="appA-screen-verify-a-04"></a>

![画面A-4 イベント 1644（Field Engineering、General タブ）](../images/captures/VERIFY-A-04.png)

**画面A-4**　イベント 1644（Field Engineering、General タブ）

[画面A-4](#appA-screen-verify-a-04)は、`15 Field Engineering = 5` およびしきい値引き下げ条件（`OPX01`）で `(description=*diag-marker*)` を検索したときに記録されたイベント `1644` の `General` タブです。

| 欄 | 表示値 | 読み方 |
|---|---|---|
| `Starting node` / `Filter` | `OU=DiagWorkload,DC=bench,DC=example,DC=test` / `(description=*diag-marker*)` | SearchBase と、インデックスを使えない中間一致フィルター |
| `Visited entries` / `Returned entries` | `305` / `2` | 2件を返すために305件を走査した非効率検索であることを示す |
| `Used indexes` / `Pages referenced` | `Ancestors_index:606:N;` / `3994` | `description` にインデックスがないため、祖先インデックスによる OU 配下の走査になり、3,994ページを参照した |

<a id="appA-screen-verify-a-05" name="appA-screen-verify-a-05"></a>

![画面A-5 イベント 1644（Details タブ XML View）](../images/captures/VERIFY-A-05.png)

**画面A-5**　イベント 1644（Details タブ XML View）

[画面A-5](#appA-screen-verify-a-05)は、同じイベント `1644` を `Details` タブの `XML View` で開いた表示です。`Directory Service` ログのクラシック形式のイベントは、`<EventData>` 配下の `<Data>` 要素に `Name="..."` 属性を持たず、出現順（位置）で項目が格納されます。XPath の `Data[n]` は 1 から数え、PowerShell の `Properties[n]` は 0 から数えるため、`Data[5]` は `Properties[4]` に当たります。

| XML 要素・位置 | 表示値 | 読み方 |
|---|---|---|
| `System/EventID`・`Task` | `<EventID Qualifiers="16384">1644</EventID>` / `<Task>15</Task>` | イベント ID とタスク番号（`15` = `Field Engineering`） |
| `EventData/Data[1]`〜`Data[4]` | `OU=DiagWorkload,...` / `(description=*diag-marker*)` / `305` / `2` | 順に SearchBase、フィルター、走査件数（`Visited`）、返却件数（`Returned`） |
| `EventData/Data[5]`〜`Data[8]` | `[fe80::...]:49778` / `subtree` / `sAMAccountName` /（空） | 順にクライアント、検索範囲、取得する属性、サーバー コントロール（この例では空） |
| `EventData/Data[9]`・`Data[10]` | `Ancestors_index:606:N;` / `3994` | 使用インデックスと参照ページ数（`Data[@Name='...']` 形式の XPath は一致しないため、`Properties[n]` で取得する） |

#### 4.3.5 イベント 2889（未署名・平文 LDAP バインド）

<a id="appA-screen-verify-a-06" name="appA-screen-verify-a-06"></a>

![画面A-6 イベント 2889（LDAP Interface、General タブ）](../images/captures/VERIFY-A-06.png)

**画面A-6**　イベント 2889（LDAP Interface、General タブ）

[画面A-6](#appA-screen-verify-a-06)は、`16 LDAP Interface Events = 2` の状態で平文の簡易バインド（`OPX02`）を送信したときに記録されたイベント `2889` です。同じ操作で `1535` も記録されました。

| 欄 | 表示値 | 読み方 |
|---|---|---|
| `Event ID` / `Task Category` | `2889` / `LDAP Interface` | 未署名 [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）バインドまたは平文簡易バインドを行ったクライアントの個別記録 |
| `Identity the client attempted to authenticate as` | `BENCH\diag-bind` | バインドを試行したアカウント名と発信元 IP・ポート（`[fe80::...]:49782`） |
| `Binding Type` | `1` | `1` は TLS なしの平文簡易バインドを表す（`0` は未署名 SASL バインド） |

#### 4.3.6 イベント 1073（送信側複製 GetNCChanges の応答サマリー）

<a id="appA-screen-verify-a-07" name="appA-screen-verify-a-07"></a>

![画面A-7 イベント 1073（Replication、General タブ）](../images/captures/VERIFY-A-07.png)

**画面A-7**　イベント 1073（Replication、General タブ）

[画面A-7](#appA-screen-verify-a-07)は、`5 Replication Events` をレベル 2 以上にした状態で、パートナー DC からの変更取得要求（`GetNCChanges`）に対して主測定 DC が応答を返したときに記録されたイベント `1073` です。`1072` の要求に対する送信側の応答サマリーです。受信側の DC が属性単位で記録するレベル 4〜5 の `1412`（[画面A-2](#appA-screen-verify-a-02)）に対して、送信側ではレベル 2〜3 の低い負荷で複製応答のサイズと所要時間を把握できます。

| 欄 | 表示値 | 読み方 |
|---|---|---|
| `Event ID` / `Task Category` | `1073` / `Replication` | `GetNCChanges` 要求に対する送信側 DC の応答サマリー（最小の診断レベル `2`） |
| `Logged` / `User` | `2026/12/02 4:34:10` / `BENCH\BENCHDC02$` | 応答を返した時刻と、変更を要求してきたパートナー DC のコンピューターアカウント |
| `Total number of objects` / `Total bytes` | `0` / `1384` | 応答パケットに含めたオブジェクト数と送信バイト数（差分 0件でも 1,384バイトを送信） |
| `Update sequence number` / `Time Taken (msec)` | `14162` / `0` | 応答時点のローカル USN 水位と応答生成に要した時間（ms） |
| `Extended return` / `Remaining GetNC sessions` | `0` / `0` | 拡張エラーコード（`0`＝正常）と残りの同時 `GetNCChanges` セッション数 |

#### 4.3.7 イベント 1674（LVR リンク値の状態遷移：absent → present）

<a id="appA-screen-verify-a-08" name="appA-screen-verify-a-08"></a>

![画面A-8 イベント 1674（Linked-Value Replication、General タブ）](../images/captures/VERIFY-A-08.png)

**画面A-8**　イベント 1674（Linked-Value Replication、General タブ）

[画面A-8](#appA-screen-verify-a-08)は、`21 Linked-Value Replication` をレベル 4 以上にしてグループ `diag-g` へメンバーを追加（`OP04`）したときに記録されたイベント `1674` です。

| 欄 | 表示値 | 読み方 |
|---|---|---|
| `Event ID` / `Task Category` | `1674` / `Linked-Value Replication` | リンク値複製（LVR）の個別値に対する状態遷移の記録（最小の診断レベル `4`、対になるメタデータ記録は `1679`） |
| `Logged` / `User` | `2026/12/02 4:46:19` / `SYSTEM` | 記録時刻と処理コンテキスト（`SYSTEM`） |
| `Object` / `Attribute` | `CN=diag-g,OU=DiagWorkload,DC=bench,DC=example,DC=test` / `member` | 更新対象のグループ オブジェクトとリンク属性名 |
| `Value` / `Deletion Time` | `CN=diag-tmp-1e1c4364,OU=DiagWorkload,DC=bench,DC=example,DC=test` / `Not deleted` | 対象メンバーの識別名と削除時刻（未削除）。イベントのメッセージには `The absent value will be changed to a present value.`（`absent` の値が `present` の値に変わる）と表示される |

#### 4.3.8 イベント 1582（スキーマ キャッシュ更新完了）

<a id="appA-screen-verify-a-09" name="appA-screen-verify-a-09"></a>

![画面A-9 イベント 1582（DS Schema、General タブ）](../images/captures/VERIFY-A-09.png)

**画面A-9**　イベント 1582（DS Schema、General タブ）

[画面A-9](#appA-screen-verify-a-09)は、`24 DS Schema` をレベル 1 以上にして RootDSE の `schemaUpdateNow = 1`（`OP09`）を実行したときに記録されたイベント `1582` です。

| 欄 | 表示値 | 読み方 |
|---|---|---|
| `Event ID` / `Task Category` | `1582` / `DS Schema` | スキーマキャッシュ再構築の正常完了記録（最小の診断レベル `1`） |
| `Logged` / `User` | `2026/12/02 4:48:25` / `SYSTEM` | スキーマキャッシュ更新完了の時刻と実行コンテキスト |
| `General` 本文 | `Internal event: Active Directory Domain Services schema cache has been updated successfully.` | スキーマ拡張や強制再読み込みの反映完了をレベル `1` の最小負荷で確認できる |

#### 4.3.9 イベント 3035（PDC での緊急パスワード更新通知の処理完了）

<a id="appA-screen-verify-a-10" name="appA-screen-verify-a-10"></a>

![画面A-10 イベント 3035（PDC Password Updates、General タブ）](../images/captures/VERIFY-A-10.png)

**画面A-10**　イベント 3035（PDC Password Updates、General タブ）

[画面A-10](#appA-screen-verify-a-10)は、`27 PDC Password Update Notifications` をレベル 4 以上にした PDC エミュレーター（主測定 DC）で、別 DC（パートナー DC）でのパスワード変更（`OP05`）に伴う緊急通知を受信・処理したときに記録されたイベント `3035` です。

| 欄 | 表示値 | 読み方 |
|---|---|---|
| `Event ID` / `Task Category` | `3035` / `PDC Password Updates` | 非 PDC（メッセージ上の表記は `BDC`）から PDC エミュレーターへの緊急パスワード更新通知の処理完了（最小の診断レベル `4`） |
| `Logged` / `User` | `2026/12/02 4:50:04` / `ANONYMOUS LOGON` | 処理完了時刻とイベント記録時のユーザー欄（この例では `ANONYMOUS LOGON` が記録された） |
| `BDC` | `BENCHDC02` | パスワード変更を受け付けて通知を送信してきた元の DC 名 |
| `User` / `User RID` | `CN=diag-pw,OU=DiagWorkload,DC=bench,DC=example,DC=test` / `1107` | パスワードが更新された対象ユーザーの識別名と[相対識別子](../GLOSSARY.md#term-rid)（RID） |

<a id="appA-results-xpath-filter" name="appA-results-xpath-filter"></a>

#### 4.3.10 イベントビューアーと PowerShell で共通に使える XPath フィルター

PowerShell の `Get-WinEvent -FilterXPath` には、このあとの XPath 式をそのまま渡せます[[2]](#appA-ref-2)。

イベントビューアーの「現在のログをフィルター」→「XML」タブでは、「クエリを手動で編集する」を選び、同じ式を次の形の `<Select>` の中に入れます（`Path` の値はログ名です）。

```xml
<QueryList><Query Id="0" Path="Directory Service"><Select Path="Directory Service">…</Select></Query></QueryList>
```

`<EventData>` の `<Data>` 要素に `Name` 属性がないため、イベント ID と時刻で XPath 絞り込みを行い、詳細フィールドは PowerShell の `$_.Properties[n].Value` で抽出するのが確実です。`TaskDisplayName` は誤った表示名を返すことがあるため（[3.2節](#appA-method-phases)）、タスクの分類には数値の `$_.Task`（XML の `<Task>` 要素）を使います。

```xml
<!-- 直近 1 時間の 1644・2889・1646 を一括抽出する XPath -->
*[System[(EventID=1644 or EventID=2889 or EventID=1646) and TimeCreated[timediff(@SystemTime) <= 3600000]]]
```

```powershell
# 同じ形式の XPath で 1644 だけを抽出し、位置依存の Properties から主要フィールドを表にする
$xpath = '*[System[EventID=1644 and TimeCreated[timediff(@SystemTime) <= 3600000]]]'
Get-WinEvent -LogName 'Directory Service' -FilterXPath $xpath |
  Select-Object TimeCreated,
    @{ n = 'BaseDN';   e = { $_.Properties[0].Value } },
    @{ n = 'Filter';   e = { $_.Properties[1].Value } },
    @{ n = 'Visited';  e = { $_.Properties[2].Value } },
    @{ n = 'Returned'; e = { $_.Properties[3].Value } },
    @{ n = 'Client';   e = { $_.Properties[4].Value } },
    @{ n = 'Index';    e = { $_.Properties[8].Value } } |
  Format-Table -AutoSize
```

<a id="appA-results-catalog" name="appA-results-catalog"></a>

### 4.4 実測で確認できた全52イベント ID の網羅一覧

ベースライン（全項目 `0`）およびイベントが出た12カテゴリの全レベル（`1`〜`5`）実測で確認できた **全52イベント ID** を、`NTDS\Diagnostics` のカテゴリ番号・イベント ID 順にまとめた網羅表を以下に示します。完全な生データ（実際のサンプルメッセージ全文・`<Data>` 個数・重要度を含む）は `data/appendix-a/ntds-diag-observed-catalog.csv` に収録しています。表中の「最小の診断レベル」は当該カテゴリを `0`〜`5` で段階的に検証して初めて出現したレベル（`0` は診断レベルを上げなくても常時出力）であり、括弧内は実測で出力を確認したレベル範囲です。イベントを出した操作の `OPX02` は補足操作の平文簡易バインド（TCP 389・TLS なし）を指します。

| イベント ID | 診断カテゴリ（Task Category / 数値 Task） | 最小の診断レベル（実測範囲） | イベントを出した操作 | 記録される内容と示唆される内部動作・調査上の意味 |
|---:|---|---|---|---|
| `1009` | `1 Knowledge Consistency Checker`（`Knowledge Consistency Checker` / `1`） | `3`（`3,4,5`） | `OP07` | 固定文（`<Data>` 1個）。KCC が複製トポロジーの更新を開始したことを示す。KCC サイクル起動時刻の基準点（[画面A-1](#appA-screen-verify-a-01)）。 |
| `1013` | `1 Knowledge Consistency Checker`（`Knowledge Consistency Checker` / `1`） | `3`（`3,4,5`） | `OP07` | 固定文（`<Data>` 1個）。KCC の複製トポロジー更新タスクが正常終了したことを示す。`1009` との差分時刻で KCC 処理時間を計測できる。 |
| `1133` | `1 Knowledge Consistency Checker`（`Knowledge Consistency Checker` / `1`） | `3`（`3,4,5`） | `OP07` | `Site` [DN](../GLOSSARY.md#term-dn) を記録（`<Data>` 1個）。この DC が該当サイトのサイト間トポロジー ジェネレーター（[ISTG](../GLOSSARY.md#term-istg)）として動作していることを示す。 |
| `1485` | `1 Knowledge Consistency Checker`（`Knowledge Consistency Checker` / `1`） | `5`（`5`） | `OP07` | 固定文（`<Data>` 1個）。KCC 内部タスクの実行開始を示す詳細トレース。 |
| `1486` | `1 Knowledge Consistency Checker`（`Knowledge Consistency Checker` / `1`） | `5`（`5`） | `OP07` | `NTDS`（`<Data>` 1個）。KCC 内部タスクの実行終了を示す詳細トレース（`1485` と対になる）。 |
| `1902` | `1 Knowledge Consistency Checker`（`Knowledge Consistency Checker` / `1`） | `5`（`5`） | `OP07` | 固定文（`<Data>` 1個）。KCC が ISTG 選出に Windows Server 2003 選出アルゴリズムを使用していることを示す。 |
| `1060` | `5 Replication Events`（`Replication` / `5`） | `3`（`3,4,5`） | `OP05`, `OP06`, `OP09`, `OP10`, `OP11` | 固定文（`<Data>` 1個）。ディレクトリ複製エージェント（DRA）要求が正常完了したことを示す。 |
| `1070` | `5 Replication Events`（`Replication` / `5`） | `2`（`2,3,4,5`） | `OP05`, `OP06`, `OP09`, `OP10`, `OP11` | `Directory partition`・`Network address`（相手 DC の GUID/FQDN）・`Options`・`Active ReplicaSync sessions`（`<Data>` 4個）。指定パーティションの受信同期（`ReplicaSync`）起動要求を受け付けたことを示す。 |
| `1072` | `5 Replication Events`（`Replication` / `5`） | `2`（`2,3,4,5`） | `OP05`, `OP06`, `OP07`, `OP09` | `Directory partition`・`Network address`・`Update sequence number`・`Flags`・`Sensitivity`・`Operation`・`DirSync Control Flags`・`Active GetNC sessions`（`<Data>` 8個）。相手 DC から送信側変更取得要求（`GetNCChanges`）を受信したことを示す。 |
| `1073` | `5 Replication Events`（`Replication` / `5`） | `2`（`2,3,4,5`） | `OP05`, `OP06`, `OP07`, `OP09` | `Total number of objects`・`Total bytes`・`Update sequence number`・`Extended return`・`Time Taken (msec)`・`Remaining GetNC sessions`（`<Data>` 6個）。`1072` に対する送信側応答サマリー（[画面A-7](#appA-screen-verify-a-07)）。 |
| `1172` | `5 Replication Events`（`Replication` / `5`） | `4`（`4,5`） | `OP06`, `OP07` | `RPC binding`（例：`ncacn_ip_tcp:...`、`<Data>` 1個）。クライアントまたは相手 DC が [Remote Procedure Call](../GLOSSARY.md#term-rpc)（RPC）バインディングで [AD DS](../GLOSSARY.md#term-ad-ds) へ接続したことを示す。 |
| `1239` | `5 Replication Events`（`Replication` / `5`） | `4`（`4,5`） | `OP05`, `OP06` | `Attribute`・`Object`・`Object GUID`・`directory service GUID`（`<Data>` 4個）。相手 DC の [up-to-dateness vector](../GLOSSARY.md#term-utd-vector)（UTD ベクトル、UTDV）により変更が冗長と判定され、該当属性を送信省略したことを示す。 |
| `1240` | `5 Replication Events`（`Replication` / `5`） | `5`（`5`） | `OP05`, `OP06` | `Attribute`・`Object`・`Object GUID`・`directory service GUID`（`<Data>` 4個）。指定オブジェクトの個別属性を相手 DC へ送信したことを示す（レベル 5 で大量出力）。 |
| `1360` | `5 Replication Events`（`Replication` / `5`） | `2`（`2,3,4,5`） | `OP05`, `OP06`, `OP09`, `OP10`, `OP11` | `Status`・`Time Taken (msec)`・`Remaining ReplicaSync sessions`（`<Data>` 3個）。`1070` で開始した `ReplicaSync` 操作の完了ステータスと所要時間を示す。 |
| `1363` | `5 Replication Events`（`Replication` / `5`） | `2`（`2,3,4,5`） | `OP05`, `OP06`, `OP09`, `OP10`, `OP11` | `DSA GUID`・`Directory partition`・`Old USN`・`New USN`（`<Data>` 4個）。指定パーティションにおける相手の [Directory System Agent](../GLOSSARY.md#term-dsa)（DSA）の UTDV が更新されたことを示す。 |
| `1364` | `5 Replication Events`（`Replication` / `5`） | `2`（`2,3,4,5`） | `OP05`, `OP06`, `OP09`, `OP10`, `OP11` | `DSA GUID`・`Directory partition`・`Old/New object USN`・`Old/New property USN`（`<Data>` 6個）。複製パートナーの高水位線（USN ベクター）が更新されたことを示す。 |
| `1366` | `5 Replication Events`（`Replication` / `5`） | `3`（`3,4,5`） | `OP05` | `Object`・`Object GUID`（`<Data>` 2個）。受信した複製データにより該当オブジェクトがローカル DB 上で更新されたことを示す。 |
| `1412` | `5 Replication Events`（`Replication` / `5`） | `4`（`4,5`） | `OP05` | `Property`・`Object`・`Object GUID`・`Remote version`・`Remote timestamp`・`Remote Originating USN`（`<Data>` 6個）。受信した個別属性変更をローカル DB へ適用した詳細記録（[画面A-2](#appA-screen-verify-a-02)）。 |
| `1413` | `5 Replication Events`（`Replication` / `5`） | `4`（`4,5`） | `OP05` | `Property`・`Object`・`Object GUID`・`Local version number`（`<Data>` 4個）。ローカルメタデータ上すでに同等以上のバージョンがあるため、受信属性の適用を省略したことを示す。 |
| `1955` | `5 Replication Events`（`Replication` / `5`） | `5`（`5`） | `OP05` | `Object`・`Time in seconds` など（`<Data>` 2個）。複製変更の適用中に同一オブジェクトへの書き込み競合（write conflict）が発生しリトライが行われたことを示す。項目 5・15・21 のレベル 5 の実行で出力されたが、項目 5 のレベル 5 の別の試行では出力されておらず、出力はレベルだけでは決まらない。 |
| `2986` | `5 Replication Events`（`Replication` / `5`） | `2`（`2,3,4,5`） | `OP05`, `OP06`, `OP09`, `OP10`, `OP11` | `Naming Context`・`Total number of objects`・`Total number of links`・`return`・`Extended return`・`Time Taken (msec)`（`<Data>` 6個）。受信した複製パケット1件の適用サマリー（オブジェクト数・リンク数・所要時間）。 |
| `3008` | `5 Replication Events`（`Replication` / `5`） | `1`（`1,2,3,4,5`） | `OP05` | `Directory partition`・`Source directory service`・`Error Code`・`Total bytes received`・`Network packets`・`Objects/Values received & applied`・`Replication cycle/apply time(ms)`・`Replication Flags`・`Correlation ID`（`<Data>` 13個）。パーティション単位の複製サイクル完了サマリー。レベル 1 から最も少ない負荷で複製量と所要時間を把握できる。 |
| `1005` | `6 Garbage Collection`（`Garbage Collection` / `6`） | `3`（`3,4,5`） | `OP10` | 固定文（`<Data>` 1個）。期限切れ削除済みオブジェクト（tombstone）のガベージコレクション削除処理を開始したことを示す。 |
| `1006` | `6 Garbage Collection`（`Garbage Collection` / `6`） | `3`（`3,4,5`） | `OP10` | 削除完了件数など（`<Data>` 2個）。ガベージコレクションの終了と、実際に物理削除された期限切れオブジェクト数を示す。 |
| `1646` | `6 Garbage Collection`（`Garbage Collection` / `6`） | `1`（`1,2,3,4,5`） | `OP10` | `Free hard disk space (megabytes)`・`Total allocated hard disk space (megabytes)`（`<Data>` 2個）。オンラインデフラグ後の `ntds.dit` 内部ホワイトスペースと総割り当て容量を示す（[画面A-3](#appA-screen-verify-a-03)）。 |
| `3027` | `6 Garbage Collection`（`Garbage Collection` / `6`） | `0`（`0,1,2,3,4,5`） | `OP10` | `Duration in seconds`（`<Data>` 1個、既定 `3600`）。オンラインデフラグの開始要求が成功したことを示す（常時出力）。 |
| `3033` | `6 Garbage Collection`（`Garbage Collection` / `6`） | `0`（`0,1,2,3,4,5`） | `OP10` | 固定文（`<Data>` 1個）。オンラインデフラグ停止処理が呼ばれたが、その時点でデフラグは実行中でなかったことを示す（常時出力）。 |
| `1174` | `8 Directory Access`（`Directory Access` / `8`） | `5`（`5`） | `OP01`, `OP04` | 必要権限と対象オブジェクト [SID](../GLOSSARY.md#term-sid)（`<Data>` 2個）。ディレクトリオブジェクトに対する特権操作が成功したことを示す。 |
| `1166` | `9 Internal Processing`（`Internal Processing` / `9`） | `4`（`4,5`） | `OP02`〜`OP09`, `OP11` | `Index`（例：`idx_objectClass:325:N;`）・`Record count`・`NTDS`（`<Data>` 3個）。クエリ最適化時に [Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）が候補として評価したインデックスと推定レコード件数を示す。 |
| `1167` | `9 Internal Processing`（`Internal Processing` / `9`） | `4`（`4,5`） | `OP02`〜`OP09`, `OP11` | `Index`（例：`idx_sAMAccountName:1:N;`）・`NTDS`（`<Data>` 2個）。`1166` の候補評価の結果、クエリに最適と判断して実際に選択したインデックスを示す。 |
| `1481` | `9 Internal Processing`（`Internal Processing` / `9`） | `4`（`4,5`） | `OP02`, `OP04`, `OP05`, `OP11` | `Error value`（例：`000020EF: NameErr: DSID-..., problem 2001 (NO_OBJECT)`、`<Data>` 2個、重要度 `Error`）。オブジェクトに対する内部操作が失敗した詳細（存在しないオブジェクト参照など正常動作内の探索失敗も含む）。 |
| `2041` | `9 Internal Processing`（`Internal Processing` / `9`） | `4`（`4,5`） | `OP02`, `OP11` | `Event Code`（16進）・`Number of duplicate entries`（`<Data>` 2個）。同一イベント コード・同一引数の連続出力を重複抑止した件数を示す（`Get-WinEvent` の `TaskDisplayName` が誤表示される場合があるため数値 `<Task>9</Task>` で判定する）。 |
| `700` | `10 Performance Counters`（`Performance` / `10`） | `0`（`0,1,2,3,4,5`） | `OP10` | プロセス・インスタンス・DB パス（`C:\WINDOWS\NTDS\ntds.dit`、`<Data>` 4個）。ESE データベースのオンラインデフラグが、データベース全体を1巡する処理（full pass）を開始したことを示す（常時出力）。 |
| `701` | `10 Performance Counters`（`Performance` / `10`） | `0`（`0,1,2,3,4,5`） | `OP10` | DB パス・解放ページ数・開始日・実行秒数・呼び出し回数・累計完了回数（`<Data>` 10個）。ESE オンラインデフラグがデータベース全体を1巡する処理（full pass）を完了し、解放したページ数を示す（常時出力）。 |
| `1643` | `15 Field Engineering`（`Field Engineering` / `15`） | `4`（`4,5`） | `OP10` | `Time interval (hours)`・`Number of search operations`・`Expensive search operations`・`Inefficient search operations`（`<Data>` 4個）。一定期間内の総検索回数と、高コスト・非効率と判定された検索件数の集計サマリー。 |
| `1644` | `15 Field Engineering`（`Field Engineering` / `15`） | `5`（`5`） | `OP03`, `OP09` | 位置の順に、`Starting node`・`Filter`・`Visited entries`・`Returned entries`・`Client`・`Search scope`・`Attribute selection`・`Server controls`・`Used indexes`・`Pages referenced` と並び、以降に `Pages read from disk`・`Search time (ms)`・`Attributes Preventing Optimization`・`User` などが続く（`<Data>` 17個。位置は[画面A-5](#appA-screen-verify-a-05)の表）。しきい値を超えた高負荷・非効率・遅延 LDAP 検索の完全診断（[画面A-4](#appA-screen-verify-a-04)・[画面A-5](#appA-screen-verify-a-05)）。 |
| `1138` | `16 LDAP Interface Events`（`LDAP Interface` / `16`） | `5`（`5`） | `OP01`〜`OP04`, `OP06`〜`OP11`, `OPX02` | 関数名（`ldap_search`・`ldap_bind` など）・`SID`・`Source IP`・`Operation identifier`・`Data1`〜`Data4`（`<Data>` 8個）。LDAP インターフェイス関数の呼び出し開始トレース（レベル 5 で大量出力）。 |
| `1139` | `16 LDAP Interface Events`（`LDAP Interface` / `16`） | `5`（`5`） | `OP01`〜`OP04`, `OP06`〜`OP11`, `OPX02` | 関数名・`Elapsed time (ms)`・`SID`・`Source IP`・`Operation identifier`・`Data1`〜`Data3`（`<Data>` 8個）。`1138` に対応する LDAP 関数の終了と処理時間トレース（レベル 5 で大量出力）。 |
| `1535` | `16 LDAP Interface Events`（`LDAP Interface` / `16`） | `1`（`1,2,3,4,5`） | `OP02`, `OP06`, `OP09`, `OP11`, `OPX02` | `Error value`（例：`0000208D: NameErr: ... problem 2001 (NO_OBJECT)` や署名要求による拒否エラー、`<Data>` 1個）。LDAP サーバーがクライアントへエラー応答を返した詳細を示す。 |
| `2889` | `16 LDAP Interface Events`（`LDAP Interface` / `16`） | `1`（`1,2,3,4,5`） | `OPX02` | `Client IP address`・`Identity the client attempted to authenticate as`・`Binding Type`（`0`＝未署名 SASL、`1`＝平文簡易バインド、`<Data>` 3個）。未署名または暗号化なしの [LDAP バインド](../GLOSSARY.md#term-ldap-bind)元を特定する（[画面A-6](#appA-screen-verify-a-06)）。 |
| `3092` | `16 LDAP Interface Events`（`LDAP Interface` / `16`） | `5`（`5`） | `OP01`, `OP04`, `OP06`, `OP07`, `OP09`, `OPX02` | `SID`・`Source IP`・`Operation identifier`・`Protocol`（例：`sasl:GSS-SPNEGO`、`<Data>` 4個）。LDAP バインド要求の完了と使用プロトコルを記録する。 |
| `1674` | `21 Linked-Value Replication`（`Linked-Value Replication` / `21`） | `4`（`4,5`） | `OP04` | `Object`・`Attribute`（`member`）・`Value`・`Deletion Time`（`<Data>` 4個）。LVR において `absent` 状態のリンク値が `present` 状態へ遷移することを示す（[画面A-8](#appA-screen-verify-a-08)）。 |
| `1679` | `21 Linked-Value Replication`（`Linked-Value Replication` / `21`） | `4`（`4,5`） | `OP04` | `Time created`・`Version`・`Source directory service GUID`・`Source USN`・`Time changed`・`USN changed`（`<Data>` 6個）。LVR リンク属性値に付与されたメタデータ（バージョン・発信元 DC・USN）を記録する。 |
| `1487` | `23 DS RPC Server`（`DS RPC Server` / `23`） | `3`（`3,4,5`） | `OP05`, `OP10` | `Directory partition`・`Source DSA address`・`Source DSA GUID`・`Flags`（`<Data>` 4個）。受信複製を開始する RPC 要求（`IDL_DRSReplicaSync` など）を受け付けたことを示す。 |
| `1488` | `23 DS RPC Server`（`DS RPC Server` / `23`） | `3`（`3,4,5`） | `OP05`, `OP10` | `Error value`（`0` など）・説明・`NTDS`（`<Data>` 3個）。`1487` の受信複製開始 RPC 要求の処理完了と終了コードを示す。 |
| `1489` | `23 DS RPC Server`（`DS RPC Server` / `23`） | `3`（`3,4,5`） | `OP06`, `OP07`, `OP10` | `Destination DSA`・`Directory partition`・`Object USN`・`Attribute filter USN`・`Flags`・`Object/Byte limit`・`Extended operation`・`Correlation ID`（`<Data>` 9個）。送信側変更取得 RPC 要求（`IDL_DRSGetNCChanges`）の受信パラメーターを記録する。 |
| `1490` | `23 DS RPC Server`（`DS RPC Server` / `23`） | `3`（`3,4,5`） | `OP06`, `OP07`, `OP10` | `Object/Attribute USN`・`Object/Byte/Compressed count`・`Status`・`Destination DSA`・`Directory partition`・`Total execution/wait/prepare time(msec)`（`<Data>` 13個）。`1489` の送信側 RPC 応答完了とスレッド待機・パッケージ準備時間の内訳を示す。 |
| `1505` | `23 DS RPC Server`（`DS RPC Server` / `23`） | `3`（`3,4,5`） | `OP07` | `Task`・`Flags`（`<Data>` 2個）。KCC タスク実行を指示する RPC 要求（`IDL_DRSExecuteKCC`）を受信したことを示す。 |
| `1506` | `23 DS RPC Server`（`DS RPC Server` / `23`） | `3`（`3,4,5`） | `OP07` | `Error value`・説明・`NTDS`（`<Data>` 3個）。`1505` の KCC 実行 RPC 要求が完了したことを示す。 |
| `1582` | `24 DS Schema`（`DS Schema` / `24`） | `1`（`1,2,3,4,5`） | `OP09` | 固定文（`<Data>` 1個）。AD DS のスキーマキャッシュが正常に更新・再読み込みされたことを示す（[画面A-9](#appA-screen-verify-a-09)）。 |
| `1846` | `24 DS Schema`（`DS Schema` / `24`） | `1`（`1,2,3,4,5`） | `OP09` | `deactivated schema object`（例：`msDS-DrsFarmID (908d9, 908d9)`、`<Data>` 3個）。スキーマキャッシュ再構築時に無効化済みスキーマ オブジェクトを無視したことを示す。 |
| `3035` | `27 PDC Password Update Notifications`（`PDC Password Updates` / `27`） | `4`（`4,5`） | `OP05` | `BDC`（通知元 DC 名）・`User`（対象ユーザー DN）・`User RID`（`<Data>` 3個）。PDC エミュレーターが他 DC からの緊急パスワード更新通知を正常処理したことを示す（[画面A-10](#appA-screen-verify-a-10)）。 |

上記の定常11操作＋補足2操作とは別に、`11 Initialization/Termination` と `12 Service Control` について `NTDS` サービス再起動時の出力をレベル `0`〜`5` で検証しました。その結果、通常の起動・停止に関するイベントはレベル `0` の段階から記録されており、診断レベルの引き上げによって新たに追加されたのは `12 Service Control` のレベル `2` 以上で出力されるイベント `1551` のみでした。

<a id="appA-discussion" name="appA-discussion"></a>

## 5. 考察と逆引き指針

<a id="appA-discussion-lookup" name="appA-discussion-lookup"></a>

### 5.1 現象から選ぶ診断カテゴリと推奨レベルの逆引き表

調査したい現象から、引き上げる項目、推奨レベル、確認するイベント ID、代表画面を引ける表を次に示します。実測結果（[4.1節](#appA-results-a1)・[4.2節](#appA-results-level)・[4.4節](#appA-results-catalog)）と一次資料[[1]](#appA-ref-1)[[3]](#appA-ref-3)[[4]](#appA-ref-4)に基づきます。

| 調べたい現象 | 引き上げる項目 | 推奨レベル | 確認する主なイベント ID（最小の診断レベル） | 代表画面・補足 |
|---|---|---:|---|---|
| KCC の接続オブジェクト計算が動くか・失敗理由を追いたい | `1 Knowledge Consistency Checker` | 3（詳細時 5） | `1009`, `1013`, `1133`（レベル 3〜）、`1485`, `1486`, `1902`（レベル 5） | [画面A-1](#appA-screen-verify-a-01)。レベル 1〜2 では標準 KCC 完了が出ないため 3 から始める |
| 複製の開始・完了や遅延を追いたい | `5 Replication Events` | 2〜3（詳細時 4〜5） | `3008`（レベル 1〜）、`1070`, `1072`, `1073`, `1360`, `1363`, `1364`, `2986`（レベル 2〜）、`1060`, `1366`（レベル 3〜）、`1412`, `1413`（レベル 4〜） | [画面A-7](#appA-screen-verify-a-07)（`1073`）・[画面A-2](#appA-screen-verify-a-02)（`1412`）。属性単位（`1239`/`1412`/`1413`・レベル 5 の `1240`）は短時間のみ使う |
| `ntds.dit` 内部の空き領域（ホワイトスペース）を知りたい | `6 Garbage Collection` | 1（削除件数は 3） | `1646`（レベル 1〜）、`1005`, `1006`（レベル 3〜）、常時 `3027`, `3033` | [画面A-3](#appA-screen-verify-a-03)。空き領域確認だけならレベル 1 で十分であり 5 に上げる必要はない |
| 非効率・高負荷・遅延 LDAP 検索を特定したい | `15 Field Engineering` | 5（集計のみは 4） | `1644`（レベル 5）、`1643`（レベル 4〜） | [画面A-4](#appA-screen-verify-a-04)・[画面A-5](#appA-screen-verify-a-05)。既定しきい値（`Expensive=10000`、`Inefficient=1000`）で拾えない場合は `NTDS\Parameters` のしきい値を一時調整する[[3]](#appA-ref-3) |
| 未署名 SASL や平文簡易 LDAP バインドの送信元を特定したい | `16 LDAP Interface Events` | 2 | `2889`, `1535`（実測はレベル 1〜）、`2898`, `2899`, `3039`, `3074`, `3075`（レベル 2〜。`3039`・`3074`・`3075` は、チャネル バインディングのポリシーが `When supported` または `Always` のときだけ出力） | [画面A-6](#appA-screen-verify-a-06)。Microsoft の資料は `2889` の記録にレベル 2 を挙げていますが[[4]](#appA-ref-4)、実測ではレベル 1 から出力されました。[LDAP チャネルバインディング](../GLOSSARY.md#term-ldap-channel-binding)（CBT）系と併せて監査するため 2 を推奨。レベル 5 は `1138`/`1139` が大量出力されるため使わない[[4]](#appA-ref-4) |
| グループメンバー追加・削除のリンク値複製を追いたい | `21 Linked-Value Replication` | 4（4〜5） | `1674`, `1679`（レベル 4〜） | [画面A-8](#appA-screen-verify-a-08)。LVR 関連の個別値遷移とメタデータだけを追う用途に限定する |
| スキーマキャッシュの再読み込み成否を確認したい | `24 DS Schema` | 1 | `1582`, `1846`（レベル 1〜） | [画面A-9](#appA-screen-verify-a-09)。`schemaUpdateNow` 実行時の反映確認はレベル 1 で出力される |
| 非 PDC から PDC への緊急パスワード更新通知を追いたい | `27 PDC Password Update Notifications` | 4（4〜5） | `3035`（レベル 4〜；失敗系を含め `3035`〜`3038`） | [画面A-10](#appA-screen-verify-a-10)。パスワード変更を受け付けた DC ではなく PDC 側（または両方）で確認する |

<a id="appA-discussion-cautions" name="appA-discussion-cautions"></a>

### 5.2 レベル 5 同時設定を避ける理由としきい値・署名の注意点

Microsoft の資料は、レベル 3 以上は資源を消費し性能を落とし得るため推奨しないとしています[[1]](#appA-ref-1)。レベル 3 以上は、調べる現象を決めたうえで短時間だけ使います。

実務で誤りやすい点が3つあります。

第一に、**全項目を同時にレベル 5 にすると、ログが短時間で上書きされ、必要なイベントを見つけにくくなります**。試験環境でも38.1秒間に422件（毎分663.8件、書き出し換算 1.68 MiB/分）が出力され、その 89.1% を `LDAP Interface`（`1138`/`1139`）、`Internal Processing`（`1166`/`1167`）、`Replication`（`1239`/`1240`）の3系統が占めました。毎秒数百〜数千件の LDAP 要求を受ける本番 DC では、既定 15 MB 程度の `Directory Service` ログが数分で循環上書きされ、本来追いたい警告やエラーが消える危険があります。

第二に、**`15 Field Engineering = 5` はしきい値設定とセットで判断します**。既定のしきい値では305件走査の非効率検索は `1644` に記録されず、`Expensive Search Results Threshold` と `Inefficient Search Results Threshold` を下げた時点で初めて記録されました[[3]](#appA-ref-3)。しきい値を下げたまま放置すると、通常の検索まで `1644` として大量に記録されます。調査が終わったら、`15 Field Engineering` を `0` に戻し、追加したしきい値のレジストリ値も削除してください。

第三に、**新規展開の Windows Server 2025 では既定の LDAP 署名要求により `2889` の出方が変わります**[[5]](#appA-ref-5)。署名が有効な標準クライアント（PowerShell ActiveDirectory モジュールや `Signing = $true` の `LdapConnection`）だけでは `2889` は0件でした。レガシー機器やスクリプトからの平文簡易バインドや未署名 SASL バインドを監査する場合は、`16 LDAP Interface Events` を `2` に設定し（レベル `5` は不要な `1138`/`1139` を大量に出すため避ける）、`2889` と拒否時の `1535` を組み合わせて追跡します[[4]](#appA-ref-4)。

<a id="appA-reproduction" name="appA-reproduction"></a>

## 6. 再現手順とデータ

この付録の全実測データと計測スクリプトは、本リポジトリの次のパスに保存しています。本番の DC では実行せず、必ず隔離された使い捨てのテストフォレストで実行してください。

| 種別 | リポジトリ内パス | 内容 |
|---|---|---|
| 環境メタデータ | `data/appendix-a/env-metadata.json` | 測定 DC の OS ビルド、vCPU、メモリー、機能レベル、オブジェクト数 |
| 全イベント集計 CSV | `data/appendix-a/ntds-diag-events.csv` | `baseline`・`single_lv5`・`level_compare`・`all_lv5`・`supplement` の全469行 |
| 全52イベント網羅カタログ CSV | `data/appendix-a/ntds-diag-observed-catalog.csv` | 実測確認した全52イベント ID のカテゴリ・最小の診断レベル（`min_diag_level`）・実測レベル範囲・`<Data>` 構成・サンプルメッセージ |
| 全項目同時 5 負荷 CSV | `data/appendix-a/ntds-diag-allv5-summary.csv` | フェーズ A-3 の経過時間、イベント数、`.evtx` 書き出し容量、`lsass` CPU |
| 計測スクリプト | `tools/benchmarks/appendix-a/Invoke-NtdsDiagScan.ps1` | 全27項目スキャン・段階比較・全項目同時 5 と自動リセット検証 |
| 環境記録スクリプト | `tools/benchmarks/Get-BenchEnvMetadata.ps1` | `env-metadata.json` の生成スクリプト |

隔離環境（主測定 DC とパートナー DC の2台）で再現する手順は次のとおりです。

1. 主測定 DC で `Windows-Server-Backup` 機能を導入し、`Directory Service` ログの最大サイズを 1 GiB に拡張します（`wevtutil sl "Directory Service" /ms:1073741824`）。
2. `tools/benchmarks/Get-BenchEnvMetadata.ps1` を実行して環境情報を記録します。
3. 管理者権限の PowerShell で `.\tools\benchmarks\appendix-a\Invoke-NtdsDiagScan.ps1 -Phase All -OutDir C:\bench\appendix-a` を実行します。
4. 完了後に `Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics'` で全27項目が `0` へ戻っていることを確かめます。

<a id="appA-summary" name="appA-summary"></a>

## まとめ

| 問い | 実測から分かった答え |
|---|---|
| 全27項目のうち、定常操作で特に大量のログを出す項目はどれか | `16 LDAP Interface Events`（追加220件）、`5 Replication Events`（112件）、`9 Internal Processing`（105件）の3項目で追加イベントの 90.7% を占めます。 |
| レベル 1〜5 はどのように使い分けるべきか | `6 Garbage Collection` と `24 DS Schema` はレベル 1、`16 LDAP Interface Events` の未署名・CBT 監査はレベル 2、`5 Replication Events` はレベル 2〜3、`1 Knowledge Consistency Checker` はレベル 3、`21 LVR` と `27 PDC Password Update Notifications` はレベル 4 を選び、レベル 5 は `15 Field Engineering` の `1644` 取得や短時間の属性単位追跡に限定します。 |
| イベント `1644` や `Directory Service` ログを自動集計するときの注意点は何か | `<EventData>` の `<Data>` 要素に `Name` 属性がないため、XPath でイベント ID と時刻を絞り込み PowerShell の `$_.Properties[n]` の位置指定で値を取り出します。また `TaskDisplayName` は誤表示される場合があるため、タスク分類には数値の `$_.Task`（XML の `<Task>`）を使います。 |
| 全27項目を同時にレベル 5 にしてはいけない理由は何か | 試験負荷だけでも毎分663.8件（1.68 MiB/分）が出力され、本番 DC ではログが短時間で上書きされて必要なイベントを見つけにくくなるためです。 |

関係する章：

- [第17章](17-directory-search.md#ch17-overview)：イベント `1644` を使った LDAP 検索のチューニング
- [第18章](18-ldap-security.md#ch18-overview)：[LDAP 署名](../GLOSSARY.md#term-ldap-signing)とチャネルバインディングの強制
- [第69章](69-performance-resource-consumption.md#ch69-overview)：検索負荷とリソース消費の関係
- [第71章](71-ad-operational-event-logs.md#ch71-overview)：運用イベントログの全体像と `NTDS\Diagnostics` の基本

次の[付録B](appendix-b-performance-benchmarks.md#appB-executive-summary)は、同じ隔離環境で計測した10万オブジェクト規模までの検索・並列実行・認証の接続再利用・データベース容量・キャッシュの実測結果を扱います。

<a id="appA-references" name="appA-references"></a>

## 参考資料

- [1] <a id="appA-ref-1" name="appA-ref-1"></a>Microsoft Learn, "How to configure Active Directory and LDS diagnostic event logging": https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/configure-ad-and-lds-event-logging
- [2] <a id="appA-ref-2" name="appA-ref-2"></a>Microsoft Learn, "Get-WinEvent (Microsoft.PowerShell.Diagnostics)": https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.diagnostics/get-winevent
- [3] <a id="appA-ref-3" name="appA-ref-3"></a>Microsoft Learn, "Use Event1644Reader.ps1 to analyze LDAP query performance in Windows Server": https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/event1644reader-analyze-ldap-query-performance
- [4] <a id="appA-ref-4" name="appA-ref-4"></a>Microsoft Support, "2020, 2023, and 2024 LDAP channel binding and LDAP signing requirements for Windows (KB4520412)": https://support.microsoft.com/en-us/topic/2020-2023-and-2024-ldap-channel-binding-and-ldap-signing-requirements-for-windows-kb4520412-ef185fb8-00f7-167d-744c-f299a66fc00a
- [5] <a id="appA-ref-5" name="appA-ref-5"></a>Microsoft Learn, "LDAP signing overview for Active Directory Domain Services"（Windows Server 2025 新規構成の既定 LDAP 署名要求）: https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing
