// 付録B 性能ベンチマークの実測図。値は data/appendix-b/exp-b1〜b5 の CSV の集計（B-1・B-3・B-5 は試行の中央値）。
const ENV = 'Windows Server 2025 単独DC（4 vCPU・8 GiB RAM）';
export const figures = [
  { id: 'appendix-b-performance-benchmarks-01', title: 'オブジェクト数と検索条件による LDAP 応答時間の推移（対数軸）',
    message: 'インデックスのある検索は件数が増えても1 ms 前後、インデックスのない検索は件数にほぼ比例して遅くなる',
    blocks: [{ type: 'chart', mode: 'line', logY: true, height: 400, yTicks: [0.5, 1, 10, 100, 1000], yLabel: '応答時間（ms、対数軸）',
      xLabel: 'ユーザーオブジェクト数', categories: ['10,000件', '50,000件', '100,000件'],
      series: [
        { name: 'sAMAccountName 完全一致（インデックスあり）', values: [0.84, 0.95, 0.87], labels: ['0.84', '0.95', '0.87'], tone: 'ok', marker: 'circle' },
        { name: 'description 完全一致（インデックスなし）', values: [49.76, 341.0, 706.2], labels: ['50', '341', '706'], tone: 'ng', marker: 'square' },
        { name: '*05000* 中間一致（インデックスなし）', values: [51.19, 313.56, 623.55], labels: ['51', '314', '624'], tone: 'acc', marker: 'diamond', labelPos: 'below' }] }],
    footer: [`測定条件：${ENV}、ウォームアップ3回＋本計測15回の中央値`, 'インデックスあり検索は idx_sAMAccountName を使用。インデックスなし検索はいずれも全件を走査する'] },

  { id: 'appendix-b-performance-benchmarks-02', title: '同時検索スレッド数によるスループットと p95 応答時間・lsass CPU の変化',
    message: 'インデックスのある検索は4スレッド以降もほぼ横ばいだが、インデックスのない検索は lsass.exe の CPU が98%に張り付き、64スレッドで p95 が4.6秒に達する',
    blocks: [{ type: 'chart', mode: 'line', height: 400, xLabel: '同時検索スレッド数', categories: ['1', '4', '16', '64'], panels: [
      { title: 'スループット（対数軸）', logY: true, yTicks: [1, 10, 100, 1000, 10000], yLabel: 'ops/s（1秒あたりの検索数）',
        series: [{ name: 'インデックスあり', values: [2663, 8060, 7687.8, 6635.9], labels: ['2,663', '8,060', '7,688', '6,636'], tone: 'ok', marker: 'circle' },
          { name: 'インデックスなし', values: [3.9, 14.6, 14.4, 14.4], labels: ['3.9', '14.6', '14.4', '14.4'], tone: 'ng', marker: 'square' }] },
      { title: 'p95 応答時間（対数軸）', logY: true, yTicks: [0.1, 1, 10, 100, 1000, 10000], yLabel: 'ms',
        series: [{ name: 'インデックスあり', values: [0.29, 0.36, 1.11, 9.9], labels: ['0.29', '0.36', '1.11', '9.9'], tone: 'ok', marker: 'circle' },
          { name: 'インデックスなし', values: [266.36, 286.32, 1601.74, 4572.79], labels: ['266', '286', '1,602', '4,573'], tone: 'ng', marker: 'square' }] },
      { title: 'lsass.exe の CPU 使用率', yMax: 100, yTicks: [0, 25, 50, 75, 100], yLabel: '%',
        series: [{ name: 'インデックスあり', values: [9.76, 32.44, 28.7, 24.12], labels: ['9.8', '32', '29', '24'], tone: 'ok', marker: 'circle' },
          { name: 'インデックスなし', values: [24.87, 98.03, 98.1, 98.04], labels: ['25', '98', '98', '98'], tone: 'ng', marker: 'square', labelPos: ['right', 'above', 'above', 'above'] }] }
    ] }],
    footer: [`測定条件：${ENV}、5万件のオブジェクト、各スレッド数で約15秒間の連続検索`, 'インデックスあり：sAMAccountName の完全一致　インデックスなし：description の完全一致'] },

  { id: 'appendix-b-performance-benchmarks-03', title: '認証方式（Kerberos・NTLM・LDAPS Simple）と接続再利用の有無による処理性能比較',
    message: '接続を使い回せば方式による差は1割未満だが、検索のたびに接続し直すと毎秒の処理数が4分の1から6分の1に落ちる',
    blocks: [{ type: 'chart', mode: 'bar', horizontal: true, rowHeight: 56,
      categories: ['Kerberos 再利用', 'NTLM 再利用', 'LDAPS Simple 再利用', 'LDAPS Simple 毎回接続', 'Kerberos 毎回接続'], panels: [
        { title: '処理性能（大きいほど速い）', xLabel: 'ops/sec（1秒あたりの検索数）', xMax: 600,
          series: [{ name: 'ops/sec', values: [503.3, 539.8, 516.1, 131.6, 86.7], labels: ['503', '540', '516', '132', '87'], tone: 'acc', tones: ['acc', 'acc', 'acc', 'ng', 'ng'] }] },
        { title: '応答時間の中央値（小さいほど速い）', xLabel: 'p50（ms）', hideCats: true, xMax: 14,
          series: [{ name: 'p50 ms', values: [1.842, 1.781, 1.833, 7.422, 11.417], labels: ['1.84', '1.78', '1.83', '7.42', '11.42'], tone: 'acc', tones: ['acc', 'acc', 'acc', 'ng', 'ng'] }] }
      ] }],
    footer: [`測定条件：${ENV}、各条件3試行（再利用は各500回、毎回接続は各300回）の中央値`, '青：接続を再利用　赤：検索のたびに新しい接続（認証と TLS の確立を含む）'] },

  { id: 'appendix-b-performance-benchmarks-04', title: '10万件追加・一括削除・tombstoneLifetime 経過後 GC における ntds.dit 物理容量と内部空き領域（1646）の推移',
    message: 'ファイルは削除しても縮まず、空き領域は tombstoneLifetime 経過後の GC で初めて465 MiB に増える',
    blocks: [{ type: 'chart', mode: 'line', height: 400, yMax: 500, yTicks: [0, 100, 200, 300, 400, 500], yLabel: 'MiB',
      categories: ['1万件追加後', '10万件追加後', '5万件削除直後', '10万件削除直後', 'tombstoneLifetime\n経過後のGC'],
      series: [
        { name: 'ntds.dit のファイルサイズ', values: [88, 408, 464, 496, 496], tone: 'acc', marker: 'circle' },
        { name: 'イベント1646の内部空き領域', values: [22, 14, 45, 51, 465], tone: 'ok',         marker: 'square', labelPos: ['above', 'above', 'above', 'above', 'right'] }] }],
            footer: [`測定条件：${ENV}`, 'ユーザーを1万件ずつ追加して計測。tombstoneLifetime 2日、ゴミ箱は無効、経過後はゲスト時計を3日進めて GC を実行', '内部空き領域はイベント 1646 が報告するデータベース内の空き領域。途中の1万件刻みの測定値は省略'] },

  { id: 'appendix-b-performance-benchmarks-05', title: '10万件環境での DC 再起動直後（コールドキャッシュ）と2回目以降（ウォームキャッシュ）の検索時間・ディスク読み取り比較',
    message: '再起動直後の最初の検索はデータベース読み取りが2,710回発生して約2倍遅く、2回目以降はほぼメモリーだけで終わる',
    blocks: [{ type: 'chart', mode: 'bar', horizontal: false, height: 380, categories: ['再起動直後\n（コールド）', '2回目以降\n（ウォーム）'], panels: [
      { title: '検索の所要時間', yLabel: '秒', yMax: 2, yTicks: [0, 0.5, 1, 1.5, 2],
        series: [{ name: '所要時間', values: [1.605, 0.775], labels: ['1.60秒', '0.77秒'], tone: 'acc', tones: ['ng', 'ok'] }] },
      { title: 'I/O Database Reads（検索1回あたり）', yLabel: '回', yMax: 3000, yTicks: [0, 1000, 2000, 3000],
        series: [{ name: '読み取り回数', values: [2710, 1], labels: ['2,710', '0〜1'], tone: 'acc', tones: ['ng', 'ok'] }] }
    ] }],
    footer: [`測定条件：${ENV}、10万件`, '再起動ごとに最初の検索（コールド）と続く2回の検索（ウォーム）を計測。キャッシュヒット率はコールドで99.82%', '再起動3回のうち試行1はコールドにならなかった（読み取り1回）ため除き、試行2・3の中央値を示す'] }
];
