// 付録A NTDS\Diagnostics の実測図。値は data/appendix-a/ntds-diag-events.csv と ntds-diag-allv5-summary.csv の集計。
// 集計から OP10（ガベージコレクション実行）のレベル0基底4件（イベントID 700・701・3027・3033）だけを除く。
const COND = '測定条件：Windows Server 2025 DC 2台（4 vCPU・8 GiB RAM）、11標準操作（OP01〜OP11）での実測値';
export const figures = [
  { id: 'appendix-a-ntds-diagnostics-01', title: 'NTDS\\Diagnostics 項目別のレベル5出力イベント件数とイベントを出した操作の内訳',
    message: '27項目のうち12項目だけがイベントを出し、15項目は11標準操作では0件のままだった',
    blocks: [{ type: 'chart', mode: 'bar', horizontal: true, noteW: 330, rowHeight: 34,
      xLabel: 'イベント件数（件、OP10 のレベル0基底4件（700・701・3027・3033）を除く）',
      categories: ['16 LDAP Interface Events', '5 Replication Events', '9 Internal Processing', '23 DS RPC Server', '8 Directory Access', '1 Knowledge Consistency Checker', '6 Garbage Collection', '21 Linked-Value Replication', '24 DS Schema', '10 Performance Counters', '27 PDC Password Update Notifications', '15 Field Engineering'],
      series: [{ name: 'レベル5のイベント件数', values: [220, 112, 105, 18, 8, 6, 5, 3, 2, 1, 1, 1], tone: 'acc' }],
      notes: ['OP06 122・OP04 50・OP07 12', 'OP06 72・OP05 31・OP09 6', 'OP06 60・OP07 19・OP02 5', 'OP06 10・OP07 4・OP05 2・OP10 2', 'OP04 6・OP01 1・OP10 1', 'OP07 6', 'OP10 4・OP01 1', 'OP04 2・OP05 1', 'OP09 2', 'OP10 1', 'OP05 1', 'OP10 1'] }],
    footer: [COND, '残る15項目（2・3・4・7・11・12・13・14・17・18・19・20・22・25・26）は0件。右の注は件数の多い順（同数は併記）。棒の合計は482件',
      '15 Field Engineering はしきい値を既定にした実行（追加1件）だけを棒にした。しきい値を下げた実行（追加4件：OP09 2・OP03 1・OP10 1）は棒の合計に含めない',
      'OP01 認証　OP02 インデックスあり検索　OP03 インデックスなし検索　OP04 ユーザー作成・変更・削除　OP05 パスワード変更　OP06 複製の強制',
      'OP07 KCC 実行　OP08 GC 検索　OP09 スキーマキャッシュ更新　OP10 GC 実行　OP11 バックアップ状態の確認'] },

  { id: 'appendix-a-ntds-diagnostics-02', title: '診断レベル1・3・5の段階差と全27項目同時レベル5の負荷比較',
    message: 'レベル3までは数件だが、レベル5で LDAP とレプリケーションが増え、全27項目の同時レベル5は38秒で422件を出した',
    blocks: [{ type: 'chart', panels: [
      { title: '項目ごとのレベル別イベント件数', mode: 'bar', horizontal: false, weight: 1.1, height: 380, yLabel: 'イベント件数（件、OP10 のレベル0基底4件（700・701・3027・3033）を除く）',
        categories: ['1\nKCC', '5\nReplication', '15\nField Engineering', '16\nLDAP Interface'],
        series: [{ name: 'レベル1', values: [0, 1, 0, 1], tone: 'mute' }, { name: 'レベル3', values: [3, 24, 0, 0], tone: 'warn' }, { name: 'レベル5（既定のしきい値）', values: [6, 133, 2, 208], tone: 'acc' }, { name: 'レベル5（しきい値を下げた追加）', values: [0, 0, 4, 0], tone: 'ink' }] },
      { title: '全27項目を同時にレベル5にした実行', mode: 'bar', horizontal: true, weight: 0.9, xLabel: '操作ごとのイベント件数（件、合計422件）',
        categories: ['OP06 複製の強制', 'OP04 ユーザー作成ほか', 'OP07 KCC 実行', 'OP10 GC 実行', 'OP05 パスワード変更', 'OP09 スキーマ更新', 'OP02 インデックスあり検索', 'OP03 インデックスなし検索', 'OP08 GC 検索', 'OP01 認証', 'OP11 バックアップ確認'],
        series: [{ name: '件数', values: [220, 53, 44, 27, 26, 16, 11, 10, 8, 6, 1], tone: 'ink' }] }
    ] }],
    footer: [COND + '、レベル別は項目ごとに1項目だけを設定', '左の図は OP10 GC 実行のレベル0基底4件（700・701・3027・3033）を除く。右の図の OP10 GC 実行は除かない',
      '全27項目同時レベル5：422件・イベント ID 49種・EVTX 書き出し約1.07 MiB（1,118,208バイト）・38.1秒（約664件/分）、lsass CPU 平均0.16%'] }
];
