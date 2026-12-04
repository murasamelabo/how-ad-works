# 付録B パフォーマンスの実測

<!-- chapter-format: appendix -->

[前の付録：付録A](appendix-a-ntds-diagnostics.md)｜[目次](../README.md#章一覧)

> [!NOTE]
> 本文と表の数値は、この付録の測定条件での実測値であり、製品仕様の保証値ではありません。

適用日: **2026-12-01**。主対象は Windows Server 2025 Datacenter（OS ビルド `26100.33650`）の Active Directory Domain Services（AD DS）です。

<a id="appB-key-points" name="appB-key-points"></a>

**この付録のキーポイント**

- 10万オブジェクト環境での [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）検索は、インデックスあり完全一致が中央値 0.87 ms であるのに対し、インデックスなし完全一致は 706.20 ms（811.7倍）、中間一致ワイルドカードは 623.55 ms（716.7倍）まで悪化します。
- 5万オブジェクト環境でインデックスなし検索を並列実行すると、4スレッドの時点でスループットが最大の 14.6 ops/s（1秒あたりの処理数）に達し、`lsass` の CPU 使用率は 98.03% に飽和します。16〜64スレッドでは 14.4 ops/s で頭打ちになる一方、p95（95 パーセンタイル）応答時間は 4,572.79 ms（約4.6秒）まで伸びます。
- 認証方式の比較では、接続を再利用する場合の [Kerberos](../GLOSSARY.md#term-kerberos)（503.3 ops/s）・NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)、539.8 ops/s）・[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）Simple（516.1 ops/s）の差は約 7% にとどまりますが、毎回新規接続すると LDAPS Simple は 131.6 ops/s（再利用時の約 1/3.9）、Kerberos は 86.7 ops/s（再利用時の約 1/5.8）まで落ち込みます。
- 10万件のユーザーを一括削除すると、[`ntds.dit`](../GLOSSARY.md#term-ntds-dit) の物理ファイルサイズは 408 MiB から 496 MiB へ増えます。削除に伴うトランザクション記録によるページ割り当てが一因と考えられます。`tombstoneLifetime` の経過後にガベージコレクションが走ると、内部の空き領域（ホワイトスペース、イベント `1646`）は 465 MiB（総割り当て 487 MiB）に増えますが、OS 上のファイルサイズは 496 MiB のまま縮小しません。ファイルを縮小するにはオフラインデフラグが必要です。内部の空き領域は、のちの増加に再利用されます。

**目次**

- [1. 要約](#appB-executive-summary)
- [2. 目的と測定条件](#appB-conditions)
  - [2.1 検証する問いと対象外の範囲](#appB-conditions-scope)
  - [2.2 測定環境とパフォーマンスカウンターの前提](#appB-conditions-env)
- [3. 方法](#appB-methodology)
  - [3.1 試行回数・統計量と単一 DC 隔離の設計](#appB-method-design)
  - [3.2 5つの実験（B-1〜B-5）の計測手順](#appB-method-experiments)
- [4. 結果](#appB-results)
  - [4.1 実験 B-1：インデックス有無・オブジェクト数・検索条件](#appB-results-b1)
  - [4.2 実験 B-2：同時検索スレッド数と CPU 飽和](#appB-results-b2)
  - [4.3 実験 B-3：認証方式と接続再利用の有無](#appB-results-b3)
  - [4.4 実験 B-4：10万件増減・tombstoneLifetime 経過後 GC とデータベース容量](#appB-results-b4)
  - [4.5 実験 B-5：DC 再起動直後（コールド）とウォームの ESE キャッシュ比較](#appB-results-b5)
- [5. 考察と設計・運用の目安](#appB-discussion)
  - [5.1 インデックス設計と接続プーリングの優先順位](#appB-discussion-query-pool)
  - [5.2 削除後のデータベース容量とコールドキャッシュへの備え](#appB-discussion-db-cache)
- [6. 再現手順とデータ](#appB-reproduction)
- [まとめ](#appB-summary)
- [参考資料](#appB-references)

<a id="appB-executive-summary" name="appB-executive-summary"></a>

## 1. 要約

Windows Server 2025 の[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）1台（4 vCPU / 8,192 MiB、SSD）上で、最大10万件の試験用ユーザーと10グループのメンバーシップを作成し、5つの性能実験（B-1〜B-5）を実施しました。主要な実測値の抜粋は次の表のとおりです。

| 実験 | 比較条件 | 主要な実測値 | 読み取れる比率・傾向 |
|---|---|---|---|
| B-1（検索とインデックス） | 10万件・3条件（各15回） | インデックスあり `0.87` ms / インデックスなし `706.20` ms / 中間一致 `623.55` ms（中央値） | インデックスなしは811.7倍、中間一致は716.7倍。インデックスありは件数が10倍でも 1 ms 未満で一定 |
| B-2（並列検索） | 5万件・1〜64スレッド | インデックスあり最大 `8,060.0` ops/s / インデックスなし最大 `14.6` ops/s（4スレッド時。16〜64スレッド時は `14.4` ops/s で頭打ち、64スレッド時 p95 `4,572.79` ms） | インデックスなしは4スレッドで `lsass` CPU 98.03% に飽和し、スレッド数を増やすほど待ち時間だけが延びる |
| B-3（認証と再利用） | 5条件（各3試行、1試行あたり300〜500回） | 再利用 `503.3`〜`539.8` ops/s / 毎回新規接続 `86.7`〜`131.6` ops/s（中央値） | 認証方式の差（約 7%）より接続再利用の有無（3.9〜5.8倍の差）が圧倒的に支配的 |
| B-4（DB 容量と削除） | 0 → 10万件 → 全削除 → ガベージコレクション | 10万件時 `408` MiB → 全削除直後 `496` MiB → 物理削除後 `496` MiB（内部空き `465` MiB） | 削除直後は逆に 88 MiB 膨張し、物理削除後も物理ファイルは縮小せず、解放された領域は内部の空き領域になる |
| B-5（[Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）キャッシュ） | 10万件・再起動3回 | コールド（試行 2・3）`1,587.9`・`1,621.5` ms（2,710読取） / ウォーム `752.1`〜`831.0` ms（0〜1読取） | コールド時はウォーム時の約2.0倍（1.95〜2.11倍）を要し、初回走査で2,710回のデータベース読み取り I/O が発生 |

実験 B-5 の再起動 1回目（試行 1）では、読み取りが1回だけで、コールド状態になりませんでした。コールド状態となった試行 2・3 を比較対象としています（[4.5節](#appB-results-b5)）。

これらの数値は、4 vCPU / 8 GiB RAM の仮想化 DC 単体での相対比較です。絶対値は、ハードウェア、ストレージ、同時稼働する他のサービスによって変わります。設計やチューニングでは、絶対値ではなく、比率と、負荷を上げたときの頭打ちの様子を目安にしてください。

<a id="appB-conditions" name="appB-conditions"></a>

## 2. 目的と測定条件

<a id="appB-conditions-scope" name="appB-conditions-scope"></a>

### 2.1 検証する問いと対象外の範囲

[第69章](69-performance-resource-consumption.md#ch69-overview)で解説した [`lsass.exe`](../GLOSSARY.md#term-lsass) の [Asynchronous Thread Queue](../GLOSSARY.md#term-atq)（ATQ）スレッド、ESE キャッシュ、インデックス走査、認証方式ごとの負荷を対象とします。オブジェクト数や並列数を段階的に変えたときの応答時間・スループット・容量変化を定量化することが本付録の目的です。

対象外とする範囲は次のとおりです。

- マルチサイト間の複製帯域や広域ネットワーク遅延を含む分散負荷。
- 100万オブジェクト超の超大規模環境における ESE キャッシュ溢れ（今回の10万件時の `ntds.dit` は 408 MiB であり、8 GiB メモリー上に全量が収まる規模です）。
- [Active Directory 証明書サービス](../GLOSSARY.md#term-ad-cs)（AD CS）や[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）の大量配布に伴う [SYSVOL](../GLOSSARY.md#term-sysvol) 負荷。

<a id="appB-conditions-env" name="appB-conditions-env"></a>

### 2.2 測定環境とパフォーマンスカウンターの前提

`data/appendix-b/env-metadata.json` に記録された測定環境の仕様は次の表のとおりです。

| 項目 | 測定値・設定値 |
|---|---|
| 記録時刻（UTC） | `2026-12-01T21:17:10.4712769Z` |
| 測定対象 DC | 4 vCPU / 8,192 MiB、ゲスト認識 7.93 GiB |
| パートナー DC の扱い | パートナー DC（2 vCPU / 4,096 MiB）は全計測中シャットダウンし、複製バックグラウンド負荷を排除 |
| [フォレスト](../GLOSSARY.md#term-forest) / ドメイン | 単一ドメイン（[フォレスト機能レベル](../GLOSSARY.md#term-ffl) `Windows2016Forest` / [ドメイン機能レベル](../GLOSSARY.md#term-dfl) `Windows2016Domain`） |
| OS / ビルド | `Microsoft Windows Server 2025 Datacenter`（OS ビルド `26100.33650`） |
| ホスト CPU / 仮想ディスク | `AMD Ryzen 7 PRO 6850H with Radeon Graphics` / `QEMU QEMU HARDDISK`（SSD、60 GiB） |
| `tombstoneLifetime` / [AD ごみ箱](../GLOSSARY.md#term-ad-recycle-bin) | `2` 日 / 無効（`false`） |
| PowerShell バージョン | `5.1.26100.33648` |
| 全試験削除後の総オブジェクト数 | `573` 件 |

この測定環境の DC では、ESE のデータベースカウンターが `\Database(lsass)` ではなく、`\Database ==> Instances(lsass/NTDSA)\...` として公開されていました[[5]](#appB-ref-5)。.NET の `PerformanceCounter` クラスでは、カテゴリは `Database ==> Instances`、インスタンスは `NTDSA` です。本計測では `I/O Database Reads/sec`、`Database Cache % Hit`、`Log Bytes Write/sec` をこのパスから取得し、ATQ カウンターは `\NTDS\ATQ Threads LDAP` と `\NTDS\ATQ Estimated Queue Delay` を使用しました。ATQ スレッドの枯渇を待ち行列遅延（`NTDS\Estimated Queue Delay`）で見る考え方は、Microsoft の資料にあります[[1]](#appB-ref-1)。

マルチ DC フォレストでは、[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）の[相対識別子](../GLOSSARY.md#term-rid)（RID）マスターが起動後の初期複製を完了していないと、イベント `2092` が記録され、RID プールの割り当てが抑止されます。そのため、大量のオブジェクトを作成する前にパートナー DC を一度だけ起動して初期同期と RID プールの割り当てを完了させ、再度パートナー DC を停止した状態で全計測を実施しました。

<a id="appB-methodology" name="appB-methodology"></a>

## 3. 方法

<a id="appB-method-design" name="appB-method-design"></a>

### 3.1 試行回数・統計量と単一 DC 隔離の設計

すべての計測は Windows 標準機能のみ（PowerShell 5.1、`RunspacePool`、.NET `System.DirectoryServices.Protocols.LdapConnection`、`System.Diagnostics.PerformanceCounter`）で実装しました。応答時間はクライアント側の `Diagnostics.Stopwatch` で `SendRequest` の前後を計測し、`lsass` の CPU 使用率は計測区間内の `TotalProcessorTime` 増分を経過時間と論理プロセッサ数（4）で割って算出しています。

外れ値の影響を避けるため、B-1 では各条件でウォームアップ3回（集計除外）＋本計測15回を行い、中央値（p50）・四分位範囲（IQR：p25〜p75）・p95 を算出しました。B-3 でも各条件で30回のウォームアップ後に3回の本計測（再利用は各500回、新規接続は各300回）を実施しています。Windows Server 2025 の新規展開の DC は既定で [LDAP 署名](../GLOSSARY.md#term-ldap-signing)を要求するため、TCP 389 の `LdapConnection` は署名（`Signing = $true`）を有効にしています。B-3 の Kerberos と NTLM では、署名ではなく暗号化（`Sealing = $true`、整合性の保護を含みます）を有効にしています。

<a id="appB-method-experiments" name="appB-method-experiments"></a>

### 3.2 5つの実験（B-1〜B-5）の計測手順

| 実験 | 試験データ・対象 | 変化させる条件 | 採取する指標 |
|---|---|---|---|
| B-1 | `OU=PerfUsers` 配下に1万 / 5万 / 10万ユーザー＋10グループ（各ユーザーを `member` へ分散登録） | 検索フィルター3種：①インデックスあり完全一致 `(sAMAccountName=perf-u-005000)`、②インデックスなし完全一致 `(description=perf-desc-005000)`、③中間一致 `(sAMAccountName=*05000*)` | 応答時間（15回の中央値・IQR・p95）、`lsass` CPU、別実行のイベント `1644`（`Visited`・`Returned`・`Used indexes`） |
| B-2 | 5万ユーザー | 同時検索スレッド数 `1`・`4`・`16`・`64` × 2条件（インデックスあり完全一致 / インデックスなし完全一致）、各15秒間ランダム対象を検索 | スループット（ops/s）、p50・p95 応答時間、ATQ LDAP スレッド数、ATQ キュー遅延、`lsass` CPU |
| B-3 | 試験用ユーザー `perf-auth`（LDAPS 用自己署名証明書を DC へ導入） | 認証方式と接続再利用5条件：Kerberos・再利用、NTLM・再利用、LDAPS Simple・再利用、LDAPS Simple・毎回新規接続、Kerberos・毎回新規接続 | スループット（ops/s）、p50・p95 応答時間、`lsass` CPU（3回計測の中央値） |
| B-4 | 0件 → 1万件刻みで10万件 → 5万件削除 → 10万件全削除 → 時計を3日進めて物理削除後に時計を復元 | 各段階で `6 Garbage Collection = 1` として `doGarbageCollection` を実行（削除・物理削除段階は空き領域が安定するまで最大8回反復） | `ntds.dit` 物理サイズ、`Log Bytes Write/sec` 累積ログ量、イベント `1646` の総割り当て・空き容量、残存 tombstone 数 |
| B-5 | 10万ユーザー | DC を独立して3回再起動し、起動直後の初回検索（`cold`）と直後の2・3回目（`warm_2`・`warm_3`）で `(description=*perf-cold-nonexistent*)` を実行 | 応答時間（ms）、ESE データベース読み取り総回数、キャッシュヒット率、`lsass` ワーキングセット（MiB）、起動後経過秒数 |

<a id="appB-results" name="appB-results"></a>

## 4. 結果

<a id="appB-results-b1" name="appB-results-b1"></a>

### 4.1 実験 B-1：インデックス有無・オブジェクト数・検索条件

オブジェクト数を1万・5万・10万件と増やしたときの3種類の検索フィルターの応答時間（中央値）の推移を[図B-1](#figure-appendix-b-performance-benchmarks-01)に示します。

<a id="figure-appendix-b-performance-benchmarks-01" name="figure-appendix-b-performance-benchmarks-01"></a>

![図B-1 オブジェクト数と検索条件による LDAP 応答時間の推移（対数軸）](../images/appendix-b-performance-benchmarks-01.png)

**図B-1**　オブジェクト数と検索条件による LDAP 応答時間の推移（対数軸）

[図B-1](#figure-appendix-b-performance-benchmarks-01)のとおり、インデックスあり完全一致（`sAMAccountName`）はオブジェクト数が10倍になっても 0.84〜0.95 ms の範囲でほぼ横ばいを保ちます。一方、インデックスなし完全一致（`description`）と中間一致ワイルドカード（`*05000*`）は、オブジェクト数の増加とともに 50 ms 前後から 620〜710 ms へ悪化します。イベント `1644` の走査件数や四分位範囲を含む計測値は次の表のとおりです。

| オブジェクト数 | 検索条件 | 中央値（ms） | IQR（p25〜p75、ms） | p95（ms） | `lsass` CPU 中央値 | 1644 走査 / 返却件数 | 1644 使用インデックス |
|---:|---|---:|---|---:|---:|---|---|
| 10,000 | インデックスあり完全一致 | `0.84` | `0.15`（`0.77`〜`0.92`） | `1.19` | `0.00%` | `1` / `1` | `idx_sAMAccountName:1:N;` |
| 10,000 | インデックスなし完全一致 | `49.76` | `3.11`（`47.99`〜`51.10`） | `52.06` | `23.75%` | `10,012` / `1` | `Ancestors_index:0:N;` |
| 10,000 | 中間一致ワイルドカード | `51.19` | `2.31`（`49.26`〜`51.58`） | `52.94` | `23.78%` | `14,128` / `1` | `DNT_index:1383:N;` |
| 50,000 | インデックスあり完全一致 | `0.95` | `0.13`（`0.90`〜`1.03`） | `1.40` | `0.00%` | `1` / `1` | `idx_sAMAccountName:1:N;` |
| 50,000 | インデックスなし完全一致 | `341.00` | `4.39`（`340.25`〜`344.64`） | `357.58` | `25.25%` | `50,012` / `1` | `Ancestors_index:0:N;` |
| 50,000 | 中間一致ワイルドカード | `313.56` | `5.62`（`310.87`〜`316.49`） | `320.94` | `24.72%` | `54,128` / `2` | `DNT_index:1383:N;` |
| 100,000 | インデックスあり完全一致 | `0.87` | `0.08`（`0.83`〜`0.92`） | `1.38` | `0.00%` | `1` / `1` | `idx_sAMAccountName:1:N;` |
| 100,000 | インデックスなし完全一致 | `706.20` | `16.80`（`699.25`〜`716.05`） | `736.18` | `25.15%` | `100,012` / `1` | `Ancestors_index:0:N;` |
| 100,000 | 中間一致ワイルドカード | `623.55` | `13.15`（`618.35`〜`631.50`） | `650.44` | `25.04%` | `104,128` / `11` | `DNT_index:1383:N;` |

`sAMAccountName` は既定でインデックスが張られている属性ですが、前後に `*` を付けた中間一致（`*05000*`）では、実測のイベント `1644` で `idx_sAMAccountName` ではなく `DNT_index` が使われ、10万件時に104,128件を走査しました。文字列の途中や末尾の一致検索を避けるよう、Microsoft の資料も示しています[[2]](#appB-ref-2)。単一スレッドの非効率検索だけで 4 vCPU 全体の約 25%（1論理プロセッサ分）を消費しています。

<a id="appB-results-b2" name="appB-results-b2"></a>

### 4.2 実験 B-2：同時検索スレッド数と CPU 飽和

5万オブジェクト環境で同時検索スレッド数を 1 → 4 → 16 → 64 へ増やしたときのスループット、p95 応答時間、および `lsass` CPU 使用率の変化を[図B-2](#figure-appendix-b-performance-benchmarks-02)に示します。

<a id="figure-appendix-b-performance-benchmarks-02" name="figure-appendix-b-performance-benchmarks-02"></a>

![図B-2 同時検索スレッド数によるスループットと p95 応答時間・lsass CPU の変化](../images/appendix-b-performance-benchmarks-02.png)

**図B-2**　同時検索スレッド数によるスループットと p95 応答時間・lsass CPU の変化

[図B-2](#figure-appendix-b-performance-benchmarks-02)のとおり、インデックスあり検索は4スレッドで 8,060.0 ops/s に達したあとも CPU 使用率は 32.44% 以下にとどまります。一方、インデックスなし検索は4スレッドで CPU が 98.03% に達し、16〜64スレッドではスループットが 14.4 ops/s のまま p95 応答時間だけが 1,601.74 ms → 4,572.79 ms へと急騰します。実測の総実行回数や ATQ カウンター値は次の表のとおりです。

| 検索条件 | スレッド数 | 計測時間（秒） | 総完了件数 | スループット（ops/s） | p50（ms） | p95（ms） | ATQ LDAP スレッド | ATQ キュー遅延（ms） | `lsass` CPU |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| インデックスあり完全一致 | 1 | `15.0` | `39,980` | `2,663.0` | `0.22` | `0.29` | `0.2` | `0.0` | `9.76%` |
| インデックスあり完全一致 | 4 | `15.0` | `120,936` | `8,060.0` | `0.27` | `0.36` | `0.9` | `0.0` | `32.44%` |
| インデックスあり完全一致 | 16 | `15.1` | `115,956` | `7,687.8` | `0.26` | `1.11` | `0.3` | `0.0` | `28.70%` |
| インデックスあり完全一致 | 64 | `15.1` | `100,368` | `6,635.9` | `0.30` | `9.90` | `0.8` | `0.0` | `24.12%` |
| インデックスなし完全一致 | 1 | `15.2` | `59` | `3.9` | `256.15` | `266.36` | `0.9` | `0.0` | `24.87%` |
| インデックスなし完全一致 | 4 | `15.3` | `223` | `14.6` | `269.20` | `286.32` | `2.0` | `5.2` | `98.03%` |
| インデックスなし完全一致 | 16 | `16.4` | `236` | `14.4` | `520.17` | `1,601.74` | `4.0` | `1.4` | `98.10%` |
| インデックスなし完全一致 | 64 | `19.2` | `277` | `14.4` | `3,939.28` | `4,572.79` | `2.0` | `0.0` | `98.04%` |

同一の 4 vCPU 環境でも、インデックスあり検索とインデックスなし検索では処理能力に約550倍（8,060.0 ops/s 対 14.6 ops/s）の開きが生じます。また、64スレッドのインデックスなし検索では15秒の設定時間に対し終了まで19.2秒を要しており、飽和時に進行中の検索が完了するまでクライアント側が大きく待たされる現象も表れています。

<a id="appB-results-b3" name="appB-results-b3"></a>

### 4.3 実験 B-3：認証方式と接続再利用の有無

Kerberos・NTLM・LDAP over TLS（LDAPS）Simple の各認証方式について、接続を再利用する場合と毎回新規接続する場合の処理性能を[図B-3](#figure-appendix-b-performance-benchmarks-03)に示します。

<a id="figure-appendix-b-performance-benchmarks-03" name="figure-appendix-b-performance-benchmarks-03"></a>

![図B-3 認証方式（Kerberos・NTLM・LDAPS Simple）と接続再利用の有無による処理性能比較](../images/appendix-b-performance-benchmarks-03.png)

**図B-3**　認証方式（Kerberos・NTLM・LDAPS Simple）と接続再利用の有無による処理性能比較

[図B-3](#figure-appendix-b-performance-benchmarks-03)のとおり、接続を再利用する3方式はすべて 500〜540 ops/s・p50 約 1.8 ms の狭い帯域に収まります。一方、毎回新規接続を行う2条件は 86.7〜131.6 ops/s・p50 7.4〜11.4 ms へ大きく低下しています。各試行のばらつき範囲と `lsass` CPU 使用率を含めた3回計測の中央値は次の表のとおりです。

| 条件名 | 接続再利用 | 1試行あたり件数 | スループット中央値（範囲、ops/s） | p50 中央値（ms） | p95 中央値（ms） | `lsass` CPU 中央値 |
|---|---|---:|---|---:|---:|---:|
| NTLM・再利用 | あり | 500 | `539.8`（`532.0`〜`544.8`） | `1.781` | `2.286` | `18.30%` |
| LDAPS Simple・再利用 | あり | 500 | `516.1`（`506.6`〜`516.4`） | `1.833` | `2.522` | `18.55%` |
| Kerberos・再利用 | あり | 500 | `503.3`（`471.0`〜`512.7`） | `1.842` | `2.508` | `16.56%` |
| LDAPS Simple・毎回新規接続 | なし | 300 | `131.6`（`130.1`〜`133.6`） | `7.422` | `8.569` | `18.12%` |
| Kerberos・毎回新規接続 | なし | 300 | `86.7`（`86.6`〜`87.2`） | `11.417` | `12.657` | `19.75%` |

毎回新規接続では TCP ハンドシェイクに加え、LDAPS では TLS ハンドシェイク、Kerberos では [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）交渉と暗号コンテキスト確立が毎操作ごとに発生します。同一方式で比較すると、毎回新規接続のスループットは再利用時の LDAPS Simple で 1/3.92、Kerberos で 1/5.81 になります。差の原因は、このハンドシェイクが毎操作ごとに発生するためと考えられます（ハンドシェイクごとの所要時間は測定していません）。

<a id="appB-results-b4" name="appB-results-b4"></a>

### 4.4 実験 B-4：10万件増減・tombstoneLifetime 経過後 GC とデータベース容量

0件から10万件までの追加、5万件・10万件の一括削除、さらに `tombstoneLifetime`（2日）経過後のガベージコレクションによる物理削除までの `ntds.dit` 物理サイズとイベント `1646` の推移を[図B-4](#figure-appendix-b-performance-benchmarks-04)に示します。

<a id="figure-appendix-b-performance-benchmarks-04" name="figure-appendix-b-performance-benchmarks-04"></a>

![図B-4 10万件追加・一括削除・tombstoneLifetime 経過後 GC における ntds.dit 物理容量と内部空き領域（1646）の推移](../images/appendix-b-performance-benchmarks-04.png)

**図B-4**　10万件追加・一括削除・tombstoneLifetime 経過後 GC における ntds.dit 物理容量と内部空き領域（1646）の推移

[図B-4](#figure-appendix-b-performance-benchmarks-04)のとおり、10万件追加で 408 MiB まで増えた `ntds.dit` は、5万件削除で 464 MiB、10万件全削除で 496 MiB へと逆に膨張します。`tombstoneLifetime` 経過後の物理削除を終えても物理ファイルは 496 MiB のまま縮小せず、内部空き領域だけが 51 MiB から 465 MiB へ拡大しています。累積トランザクションログ書き込み量や残存 tombstone 数の詳細は次の表のとおりです。

| 段階 | 生存ユーザー | 削除済み | `ntds.dit` 物理（MiB） | 累積 EDB ログ書込（MiB） | 1646 総割当（MiB） | 1646 内部空き（MiB） | 残存 tombstone | ガベージコレクション実行回数 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 0件（付録 A と同じ基準） | 0 | 0 | — | — | `39` | `20` | `0` | 1 |
| 1万件追加後 | 10,000 | 0 | `88` | `0.0` | `79` | `22` | `0` | 1 |
| 2万件追加後 | 20,000 | 0 | `120` | `100.6` | `111` | `16` | `0` | 1 |
| 3万件追加後 | 30,000 | 0 | `160` | `203.0` | `151` | `18` | `0` | 1 |
| 4万件追加後 | 40,000 | 0 | `192` | `307.2` | `183` | `14` | `0` | 1 |
| 5万件追加後 | 50,000 | 0 | `232` | `413.3` | `223` | `18` | `0` | 1 |
| 6万件追加後 | 60,000 | 0 | `272` | `521.3` | `263` | `21` | `0` | 1 |
| 7万件追加後 | 70,000 | 0 | `304` | `631.3` | `295` | `17` | `0` | 1 |
| 8万件追加後 | 80,000 | 0 | `336` | `742.3` | `327` | `12` | `0` | 1 |
| 9万件追加後 | 90,000 | 0 | `376` | `853.7` | `367` | `18` | `0` | 1 |
| 10万件追加後 | 100,000 | 0 | `408` | `967.4` | `399` | `14` | `0` | 1 |
| 5万件削除直後 | 50,000 | 50,000 | `464` | `1,464.7` | `455` | `45` | `50,000` | 2 |
| 10万件削除直後 | 0 | 100,000 | `496` | `1,961.4` | `487` | `51` | `100,000` | 2 |
| `tombstoneLifetime` 経過後のガベージコレクション | 0 | 100,000 | `496` | `2,288.3` | `487` | `465` | `0` | 3 |

表の `1646` の列は、イベントが `megabytes` と表示する値です。`ntds.dit` の物理サイズ（MiB）との差が、物理サイズを測った全段階で 9 MiB と一定のため、本書ではこの値を MiB として扱います（[付録A 4.3.3節](appendix-a-ntds-diagnostics.md#appA-screen-verify-a-03)）。

1万件から10万件までの 9 万ユーザー分の増加は 320 MiB で、件数に比例していました。1ユーザーとグループメンバー 1 リンクの組み合わせで、約 3.64 KiB に当たります。また、循環ログの有効化によりディスク上の `edb*.log` ファイル合計は常に 70〜80 MiB に抑えられていた一方、10万件の作成・削除・物理削除までに ESE が書き出した累積ログ量は 2,288.3 MiB に達しています。

<a id="appB-results-b5" name="appB-results-b5"></a>

### 4.5 実験 B-5：DC 再起動直後（コールド）とウォームの ESE キャッシュ比較

10万オブジェクト環境で DC を3回独立して再起動し、直後の初回検索（`cold`）と2・3回目の検索（`warm_2`・`warm_3`）の所要時間および ESE ディスク読み取り回数を比較した結果を[図B-5](#figure-appendix-b-performance-benchmarks-05)に示します。

<a id="figure-appendix-b-performance-benchmarks-05" name="figure-appendix-b-performance-benchmarks-05"></a>

![図B-5 10万件環境での DC 再起動直後（コールドキャッシュ）と2回目以降（ウォームキャッシュ）の検索時間・ディスク読み取り比較](../images/appendix-b-performance-benchmarks-05.png)

**図B-5**　10万件環境での DC 再起動直後（コールドキャッシュ）と2回目以降（ウォームキャッシュ）の検索時間・ディスク読み取り比較

[図B-5](#figure-appendix-b-performance-benchmarks-05)のとおり、コールド状態が確認できた試行 2・3 では初回に2,710回のデータベース読み取りが発生し検索時間が 1,587.9〜1,621.5 ms かかったのに対し、2回目以降は読み取りが0〜1回へ減少し 752.1〜831.0 ms まで半減しています。起動後経過秒数と `lsass` ワーキングセットを含む計測値は次の表のとおりです。

| 再起動試行 | 状態 | 所要時間（ms） | DB 読み取り総回数 | キャッシュヒット率 | `lsass` ワーキングセット（MiB） | 起動後経過秒数 |
|---:|---|---:|---:|---:|---:|---:|
| 1 | `cold` | `800.2` | `1` | `100.00%` | `228.5` | `52` |
| 1 | `warm_2` | `757.9` | `0` | `100.00%` | `228.5` | `53` |
| 1 | `warm_3` | `743.8` | `0` | `100.00%` | `228.5` | `54` |
| 2 | `cold` | `1,587.9` | `2,710` | `99.82%` | `145.9` | `49` |
| 2 | `warm_2` | `752.1` | `0` | `100.00%` | `145.8` | `50` |
| 2 | `warm_3` | `776.6` | `0` | `100.00%` | `145.9` | `51` |
| 3 | `cold` | `1,621.5` | `2,710` | `99.82%` | `145.4` | `48` |
| 3 | `warm_2` | `831.0` | `1` | `100.00%` | `145.2` | `49` |
| 3 | `warm_3` | `772.8` | `0` | `100.00%` | `145.1` | `50` |

試行 1 では起動後52秒の時点で `lsass` ワーキングセットがすでに `228.5` MiB に達しており、読み取りは1回だけでした。計測前に該当ページがすでに読み込まれていたため、コールド状態にならなかったと考えられます。試行 2・3 では `lsass` ワーキングセットが `145.4`〜`145.9` MiB の状態で初回走査に入り、2,710回のディスク読み取りを伴って約2.0倍（1.95〜2.11倍）の時間を要したあと、2回目以降は完全にメモリー上のキャッシュから応答しています。

<a id="appB-discussion" name="appB-discussion"></a>

## 5. 考察と設計・運用の目安

<a id="appB-discussion-query-pool" name="appB-discussion-query-pool"></a>

### 5.1 インデックス設計と接続プーリングの優先順位

B-1・B-2・B-3 の結果から、LDAP の性能改善は次の順で取り組むと効果が大きくなります。

1. **最優先は非効率クエリ（インデックスなし・中間一致）の排除です。** 10万件で811.7倍（0.87 ms 対 706.20 ms）の差は、ハードウェア増強だけでは解消しにくい開きです。4 vCPU の DC では、わずか4スレッドのインデックスなし検索が同時に走るだけで `lsass` CPU が 98% に達し、16〜64スレッドでは p95 が 1.6〜4.6秒まで劣化しました。他の操作への影響は、本実験では直接測定していません。ATQ スレッドや CPU を占有すると、同じ `lsass.exe` 内の他の認証や管理操作にも影響し得ます。スキーマの `searchFlags` へインデックスを追加するか（[第2章 2.2.4節](02-schema.md#ch02-attribute-definitions-9b0072c)）、中間一致 `*value*` を前方一致 `value*` や完全一致へ書き換える対策が最も効果的です[[2]](#appB-ref-2)。
2. **次に効果が大きいのは、アプリケーション側での接続の再利用です。** 接続を再利用すれば Kerberos・NTLM・LDAPS Simple の差は 7% 程度にとどまる一方、毎回新規接続すると処理能力が再利用時の 1/3.9〜1/5.8 に下がります。セキュリティ上の理由から NTLM を Kerberos や LDAPS へ移行するときも、認証方式そのものより「1要求ごとにバインド・切断を繰り返していないか」を点検する方が性能劣化の防止に直結します。

<a id="appB-discussion-db-cache" name="appB-discussion-db-cache"></a>

### 5.2 削除後のデータベース容量とコールドキャッシュへの備え

B-4 と B-5 の実測から、DC のストレージ計画とパッチ適用後の再起動運用では次の2点に注意が必要です。

第一に、**大量削除はディスク容量を増やし、削除後も物理ファイルサイズは自動では縮小しません**。10万ユーザーを削除した直後は、`ntds.dit` が 408 MiB から 496 MiB へ 21.6% 膨張し、さらに約 1 GiB のトランザクションログ書き込みが発生しました。tombstone 化と `CN=Deleted Objects` への移動・属性書き換えのトランザクションが走ることが一因と考えられます。また、`tombstoneLifetime` 経過後のガベージコレクションで tombstone が物理削除され、続くオンラインデフラグが 465 MiB（95.5%）を内部の空き領域として再利用可能にしますが、OS 上のファイルサイズ（496 MiB）は縮小しません[[3]](#appB-ref-3)。物理ファイルを縮小するには、オフラインデフラグ（`ntdsutil` の `files` で `compact to <フォルダー>`）が必要です。ただし、内部の空き領域（ホワイトスペース）はのちの増加に再利用されるため、通常運用ではオフラインデフラグを行わない判断が妥当です。大量削除を行う前に、ボリュームの空き容量へ余裕を持たせておいてください。

第二に、**再起動直後のコールドキャッシュでは、SSD 環境でも応答時間が約2倍になります**。10万件（408 MiB）のデータベースが 8 GiB RAM に収まる構成でも、再起動直後の初回走査では2,710回のデータベース読み取り I/O が発生しました。HDD や共有ストレージ、`ntds.dit` が数 GB 以上の環境は本実験の範囲外ですが、読み取りが遅いほど再起動直後の遅延は大きくなると見込まれます（測定していません）[[4]](#appB-ref-4)。計画再起動は1台ずつ順次実施し、起動直後のトラフィック集中を避ける設計が重要です。

<a id="appB-reproduction" name="appB-reproduction"></a>

## 6. 再現手順とデータ

この付録の全実測データと計測スクリプトは、本リポジトリの次のパスに保存しています。大量オブジェクト生成・再起動・ゲスト時刻変更を行うため、本番や共有の DC では実行せず、必ず隔離された使い捨てのテストフォレストで実行してください。

| 種別 | リポジトリ内パス | 内容 |
|---|---|---|
| 環境メタデータ | `data/appendix-b/env-metadata.json` | 測定 DC の OS ビルド、vCPU、メモリー、機能レベル、特記事項 |
| 実験 B-1 生データ | `data/appendix-b/exp-b1-index-search.csv` | 3規模 × 3条件 × 15試行（計135行）と `1644` 走査統計 |
| 実験 B-2 生データ | `data/appendix-b/exp-b2-concurrency.csv` | 2条件 × 4スレッド数（計8行）のスループット・ATQ・CPU |
| 実験 B-3 生データ | `data/appendix-b/exp-b3-auth-methods.csv` | 5認証・接続条件（Kerberos・NTLM・LDAPS Simple の再利用と毎回新規接続。条件名は `Kerberos_Reuse`・`NTLM_Reuse`・`LDAPS_Simple_Reuse`・`LDAPS_Simple_NewConn`・`Kerberos_NewConn`）× 3試行（計15行） |
| 実験 B-4 生データ | `data/appendix-b/exp-b4-db-growth.csv` | 0件〜10万件〜全削除〜物理削除の全14段階（段階名は `stage_label` 列） |
| 実験 B-5 生データ | `data/appendix-b/exp-b5-ese-cache.csv` | 3再起動 × 3状態（計9行）の応答時間・DB 読み取り・WS |
| 計測スクリプト | `tools/benchmarks/appendix-b/Invoke-AdPerfBenchmarks.ps1` | `Setup`/`Populate`/`B1`〜`B5` の各 `-Action` を実装 |

隔離 DC（測定対象 DC）で再現する主な実行順序は次のとおりです。

1. `.\tools\benchmarks\appendix-b\Invoke-AdPerfBenchmarks.ps1 -Action Setup` で `OU=PerfUsers` と10グループを作成します。
2. `-Action Populate -Count 10000`（以後 `50000`・`100000`）でユーザーとグループメンバーを段階的に生成し、各段階で `-Action B1 -ObjectCount <件数>` および `-Action B4Snapshot` を実行します（5万件時点で `-Action B2` と `-Action B3` も実行）。
3. 10万件時点でホスト側から DC を3回再起動し、各起動後に `-Action B5 -Trial <1..3>` を実行します。
4. `-Action B4Delete` で5万件・10万件を削除して `-Action B4Snapshot` を記録したあと、`-Action B4TimeShift` で時計を3日進めて物理削除後の `1646` を採取し、時計を復元します。

<a id="appB-summary" name="appB-summary"></a>

## まとめ

| 問い | 実測から分かった答え |
|---|---|
| インデックスの有無と中間一致ワイルドカードは応答時間にどれだけ影響するか | 10万オブジェクトでインデックスあり完全一致は 0.87 ms で一定なのに対し、インデックスなしは 706.20 ms（811.7倍）、中間一致は 623.55 ms（716.7倍）まで悪化します。 |
| インデックスなし検索が並列化すると DC で何が起きるか | 4 vCPU 環境では4スレッドで `lsass` CPU が 98.03% に達し、16〜64スレッドではスループットが 14.4 ops/s のまま p95 が4.6秒まで劣化します。 |
| Kerberos・NTLM・LDAPS Simple の間で最も影響が大きい性能要因は何か | 接続再利用の有無です。再利用時は3方式とも 503〜540 ops/s ですが、毎回新規接続すると、LDAPS Simple は再利用時の 1/3.92、Kerberos は 1/5.81 に低下します。 |
| 大量オブジェクトを削除すると `ntds.dit` の物理サイズは減るか | 減りません。10万件削除直後は 408 MiB から 496 MiB へ増加します。削除に伴うトランザクション記録が一因と考えられます。`tombstoneLifetime` 経過後の物理削除でも 496 MiB のままで、解放された領域は内部の空き領域（465 MiB）になります。 |
| DC 再起動直後のコールドキャッシュは検索時間にどう影響するか | 10万件の初回走査では2,710回の ESE データベース読み取りが発生して1.59〜1.62秒かかり、キャッシュが温まった2回目以降（0.75〜0.83秒、0〜1回読取）の約2倍を要します。 |

関係する章：

- [第3章](03-data-store.md#ch03-overview)：`ntds.dit` のデータベース構造とオンライン／オフラインデフラグ
- [第17章](17-directory-search.md#ch17-overview)：LDAP インデックスとイベント `1644` の仕組み
- [第69章](69-performance-resource-consumption.md#ch69-overview)：ATQ スレッドと ESE キャッシュの内部構造
- [付録A](appendix-a-ntds-diagnostics.md#appA-executive-summary)：`NTDS\Diagnostics` の全27項目の実測結果

<a id="appB-references" name="appB-references"></a>

## 参考資料

- [1] <a id="appB-ref-1" name="appB-ref-1"></a>Microsoft Learn, "LDAP considerations in ADDS performance tuning": https://learn.microsoft.com/en-us/windows-server/administration/performance-tuning/role/active-directory-server/ldap-considerations
- [2] <a id="appB-ref-2" name="appB-ref-2"></a>Microsoft Learn, "Creating Efficient Queries": https://learn.microsoft.com/windows/win32/ad/creating-efficient-queries
- [3] <a id="appB-ref-3" name="appB-ref-3"></a>Microsoft Learn, "Perform offline defragmentation of the Active Directory database": https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/ad-database-offline-defragmentation
- [4] <a id="appB-ref-4" name="appB-ref-4"></a>Microsoft Learn, "Capacity planning for Active Directory Domain Services": https://learn.microsoft.com/en-us/windows-server/administration/performance-tuning/role/active-directory-server/capacity-planning-for-active-directory-domain-services
- [5] <a id="appB-ref-5" name="appB-ref-5"></a>Microsoft Learn, "Hardware considerations in ADDS performance tuning": https://learn.microsoft.com/en-us/windows-server/administration/performance-tuning/role/active-directory-server/hardware-considerations
