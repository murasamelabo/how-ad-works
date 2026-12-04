// 第71章 AD の運用イベントログの図（svgfig の型による定義）。中身は diagrams/src/71-ad-operational-event-logs.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '71-ad-operational-event-logs-01', title: 'Active Directory に関係する運用イベントログの地図', message: 'AD の運用イベントは、機構ごとに別のイベント ログへ分かれて記録される',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gl', title: 'AD の運用機構', icon: 'layers', nodes: [
        { id: 'l1', title: 'ディレクトリ・複製・LDAP', detail: 'NTDS 各コンポーネント', icon: 'database' },
        { id: 'l2', title: 'SYSVOL ファイル複製', detail: 'DFSR サービス', icon: 'folder-tree' },
        { id: 'l3', title: 'AD 統合 DNS ゾーン', detail: 'DNS サーバー サービス', icon: 'globe' },
        { id: 'l4', title: 'Netlogon・KDC・RID・時刻', detail: 'OS 基盤と認証サービス', icon: 'key-round' },
        { id: 'l5', title: 'NTLM 拡張・GPO 処理', detail: 'Operational ログ', icon: 'file-text' }] },
      { id: 'gr', title: '対応するイベント ログと記録先', icon: 'file-text', nodes: [
        { id: 'r1', title: 'Directory Service（DC）', detail: '1925・2888 など', icon: 'file-text' },
        { id: 'r2', title: 'DFS Replication（DC）', detail: '2212〜2214・4602 など', icon: 'file-text' },
        { id: 'r3', title: 'DNS Server（DNS 兼 DC）', detail: '4000・4013 など', icon: 'file-text' },
        { id: 'r4', title: 'System（DC・端末）', detail: '5719・19・16648 など', icon: 'file-text' },
        { id: 'r5', title: 'NTLM／GP Operational', detail: '4022・8004・5312 など', icon: 'file-text' }] }
    ], links: [{ from: 'l1', to: 'r1' }, { from: 'l2', to: 'r2' }, { from: 'l3', to: 'r3' }, { from: 'l4', to: 'r4' }, { from: 'l5', to: 'r5' }] }] },

  { id: '71-ad-operational-event-logs-03', title: '症状の切り分け層から運用イベントログを選ぶ順序', message: '第70章の切り分け層に沿って、下位の DNS・時刻から順に見るログを選ぶ',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gl', title: '第70章の切り分け層\n（下位から上位へ）', icon: 'layers', nodes: [
        { id: 'a1', title: '1. 名前解決・時刻と RPC', detail: 'DNS・時計ずれ・DC 検出', icon: 'globe' },
        { id: 'a2', title: '2. 複製・SYSVOL', detail: 'AD 複製と DFSR', icon: 'refresh-cw' },
        { id: 'a3', title: '3. 認証・LDAP 保護', detail: 'セキュア チャネル・KDC・NTLM', icon: 'shield-check' },
        { id: 'a4', title: '4. LDAP 検索・GPO', detail: '検索負荷とポリシー適用', icon: 'file-text' }] },
      { id: 'gr', title: '最初に見る運用ログとコマンド', icon: 'terminal', nodes: [
        { id: 'b1', title: 'DNS Server・Time-Service・NETLOGON', detail: 'w32tm /query /status・dcdiag・nltest', icon: 'terminal' },
        { id: 'b2', title: 'Directory Service・DFSR', detail: 'repadmin /showrepl・Get-DfsrState', icon: 'terminal' },
        { id: 'b3', title: 'System（KDCSVC）・DS・NTLM', detail: '19・2888・4022 など', icon: 'terminal' },
        { id: 'b4', title: 'Directory Service・GP Operational', detail: '1644・5312・5313・8004', icon: 'terminal' }] }
    ], links: [{ from: 'a1', to: 'b1' }, { from: 'a2', to: 'b2' }, { from: 'a3', to: 'b3' }, { from: 'a4', to: 'b4' }] }] },

  { id: '71-ad-operational-event-logs-04', title: 'Directory Service ログ内の主要ソースと担当領域', message: '同じ Directory Service ログに、5つのソースが領域ごとに書き込む',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'dg', title: 'イベント ログ', icon: 'file-text', nodes: [
        { id: 'ds', title: 'Directory Service\nログ', detail: '既定約 1 MB\n複数ソースが混在', icon: 'file-text' }] },
      { id: 'gs', title: '書き込む主なソースと代表イベント', icon: 'layers', nodes: [
        { id: 's1', title: 'NTDS ISAM', detail: '700・701 オンライン デフラグ、データベース整合性', icon: 'database' },
        { id: 's2', title: 'NTDS KCC', detail: '1311・1865 トポロジー欠落、1925 複製リンク失敗', icon: 'route' },
        { id: 's3', title: 'NTDS Replication', detail: '1113 受信停止、1388・1988 残留、2042 墓石超過', icon: 'refresh-cw' },
        { id: 's4', title: 'LDAP Interface', detail: '1220・1221 LDAPS、2886〜2889 署名、\n3039〜3041 CBT、3076〜3081', icon: 'lock-keyhole' },
        { id: 's5', title: 'NTDS General', detail: '1162 アドレス帳、1644 検索負荷、3035〜3038 PDC 通知', icon: 'settings' }] }
    ], links: [{ from: 'ds', to: 's3', label: 'ID 絞り込み' }] }] },

  { id: '71-ad-operational-event-logs-02', title: 'NTDS 診断ログのレベルと出力されるイベントの増え方', message: '値を 0 から 5 へ上げると詳細イベントが増える。調査後は必ず 0 へ戻す',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'レベル 0\n（既定）', detail: '重大エラーと\n起動・停止のみ\n負荷は最小' },
      { title: 'レベル 1', detail: '主要な処理ごとに\n1 件程度の\n高レベルの記録' },
      { title: 'レベル 2', detail: '2889（署名なし・\n簡易バインド）や\n3039 の個別記録' },
      { title: 'レベル 3〜4', detail: '処理段階の詳細\nPDC 通知 3035・\n3037（レベル 4）' },
      { title: 'レベル 5\n（最大）', detail: '1644 検索など\n全詳細を出力\nログ溢れ注意', tone: 'warn' }] }],
    footer: 'NTDS\\Diagnostics のレベルと出力（項目ごとに出るレベルが違う。再起動不要・終了後は 0 へ戻す）', footerStrong: true },

  { id: '71-ad-operational-event-logs-05', title: 'AD DS 起動・LDAPS 有効化・ESE オンラインデフラグのイベントの流れ', message: 'LDAPS 有効化の 1221 と、12時間ごとのオンライン デフラグ 700・701・3027 が定常記録として残る',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'AD DS 起動', detail: 'ntds.dit 読込\nESE 開始' },
      { title: 'LDAPS 有効', detail: 'イベント 1221\nDC 証明書認識' },
      { title: 'デフラグ開始', detail: '700・3027\n12時間ごと' },
      { title: 'デフラグ完了', detail: 'イベント 701\n空き領域利用', tone: 'ok' }] }],
    footer: 'DC 起動から定常保守までの Directory Service イベント', footerStrong: true },

  { id: '71-ad-operational-event-logs-06', title: '複製障害の発生からトポロジー警告・墓石期限超過までの時間軸', message: '複製異常は 1113・1925 から始まり、放置すると KCC の警告を経て 1988・2042 の停止へ進む',
    blocks: [{ type: 'timeline', phases: ['① 直後', '② 継続', '③ 長期'], phaseLinks: ['経過', '超過'], rows: [
      { title: '複製障害の経過と\nDirectory Service\nイベント', icon: 'file-text', spans: [
        { title: '異常発生', detail: '1113 受信無効化\n1925 複製失敗', tone: 'warn', icon: 'circle-alert' },
        { title: 'KCC 警告', detail: '1311 経路欠落\n1865 ツリー失敗', tone: 'warn', icon: 'route' },
        { title: '整合停止', detail: '1988 残留拒否\n2042 墓石超過', tone: 'ng', icon: 'ban' }] }
    ] }] },

  { id: '71-ad-operational-event-logs-07', title: 'SYSVOL の DFSR 状態遷移と主なイベント ID', message: '4614 の初期待機から 4602・4604 で共有開始し、電源断は設定値で分かれて正常稼働へ戻る',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ga', title: '初期同期', icon: 'refresh-cw', nodes: [
        { id: 's1', title: '初期同期待機', detail: 'イベント 4614\nSYSVOL 未共有', icon: 'clock' }] },
      { id: 'gb', title: '共有中と鮮度保護', icon: 'circle-check', nodes: [
        { id: 's2', title: '正常稼働', detail: '4602 プライマリ\n4604 追加 DC', icon: 'circle-check', tone: 'ok' },
        { id: 's5', title: '鮮度保護・再初期化', detail: '4012 鮮度保護停止\n4114 複製無効化', icon: 'shield-alert', tone: 'warn' }] },
      { id: 'gc', title: 'ダーティ停止と回復', icon: 'database', nodes: [
        { id: 's3', title: 'ダーティ停止', detail: 'イベント 2213\n= 1 のとき（仕様上）\n再開コマンドまで停止', icon: 'ban', tone: 'ng' },
        { id: 's4', title: 'DB 回復・再開', detail: '2212 回復開始\n2218（2025 の実機）\n2214 回復完了', icon: 'refresh-cw' }] }
    ], links: [
      { from: 's1', to: 's2', label: '初期同期完了' }, { from: 's2', to: 's4', label: '電源断（= 0）／復帰', bi: true }, { from: 's2', to: 's3', label: '電源断（= 1）／再開', bi: true }, { from: 's2', to: 's5', label: '長期停止' }, { from: 's5', to: 's1', label: '再初期化' }] }],
    footer: 'SYSVOL の DFSR 状態遷移（2213 は仕様上の動作。2025 の実機では = 1 でも記録されなかった）' },

  { id: '71-ad-operational-event-logs-08', title: 'LDAP 検索負荷1644と LDAP 保護イベントの観測点', message: 'バインド保護・CBT・機密属性・検索負荷のイベントが、DC の処理段階ごとに Directory Service ログへ出る',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'cg', title: 'LDAP クライアント', icon: 'monitor', nodes: [{ id: 'cli', title: 'LDAP\nクライアント', detail: 'バインドと\n検索要求', icon: 'monitor' }] },
      { id: 'gdc', title: 'DC の処理段階と Directory Service ログ', icon: S, nodes: [
        { id: 'st1', title: '1. バインド・CBT 検査', detail: '2886〜2889（署名・平文）\n3039〜3041・3074・3075', icon: 'lock-keyhole' },
        { id: 'st2', title: '2. 機密属性の暗号化検査', detail: '3076〜3081（Server 2025）\n非暗号化接続をブロック', icon: 'shield-check' },
        { id: 'st3', title: '3. 検索計画と実行', detail: '1644（Field Engineering = 5）\n調べた件数・インデックス・時間', icon: 'search' }] }
    ], links: [{ from: 'cli', to: 'st1', label: '要求' }, { from: 'st1', to: 'st2' }, { from: 'st2', to: 'st3' }] }] },

  { id: '71-ad-operational-event-logs-09', title: 'System ログに記録される Netlogon・KDC・SAM イベントの分担', message: 'System ログには NETLOGON・KDCSVC・Directory-Services-SAM の 3 プロバイダーがそれぞれ書く',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gp', title: 'System ログへ書き込む\n3つの AD 関連プロバイダー', icon: 'layers', nodes: [
        { id: 'p1', title: 'NETLOGON', detail: '5719 セキュア セッションを確立できない\n（2025 メンバー×旧版 DC では、フォールバック前に\n1 回出る無害な記録を含む）\n5722／5723／5805 セッション設定失敗\n5807 未定義サブネット・5823 正常更新', icon: 'key-round' },
        { id: 'p2', title: 'Kerberos-Key-Distribution-Center', detail: '19 不備・29 見つからない・32 EKU 不足\n（KDC 証明書）\n39〜41 証明書マッピング・201〜209 RC4 関連イベント', icon: 'shield-check' },
        { id: 'p3', title: 'Directory-Services-SAM', detail: '16647・16648 RID プール要求と完了\n16653〜16658 上限保護と 31ビット解放', icon: 'hash' }] },
      { id: 'sg', title: 'イベント ログ', icon: 'file-text', nodes: [
        { id: 'sys', title: 'System.evtx', detail: 'OS 共通チャネル\nプロバイダー名で\n絞って照会', icon: 'file-text' }] }
    ], links: [{ from: 'p1', to: 'sys', label: '記録' }, { from: 'p2', to: 'sys', label: '記録' }, { from: 'p3', to: 'sys', label: '記録' }] }] },

  { id: '71-ad-operational-event-logs-10', title: 'NTLM Operational ログのクライアント・サーバー・DC の記録分担', message: '拡張監査と Restrict NTLM のイベントが、クライアント・サーバー・DC の 3 者に分かれて残る',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g1', title: 'クライアント', icon: 'monitor', nodes: [
        { id: 'c1', title: '拡張監査 4020／4021', detail: 'Reason ID（IP 指定等）\n交渉フラグ・署名有無', icon: 'file-text' },
        { id: 'c2', title: 'Restrict NTLM 8001', detail: '発信先 SPN と\nプロセス PID', icon: 'file-text' }] },
      { id: 'g2', title: 'メンバー サーバー', icon: S, nodes: [
        { id: 's1', title: '拡張監査 4022／4023', detail: '受信 NTLM の版\nSession Key Status', icon: 'file-text' },
        { id: 's2', title: 'Restrict NTLM 8003', detail: '受信元端末名と\nログオンの種類', icon: 'file-text' }] },
      { id: 'g3', title: 'DC', icon: 'shield', nodes: [
        { id: 'd1', title: '拡張監査 4030〜4033', detail: '4030〜4033 転送検証記録\n（DC 直接着信は 4022／4023）', icon: 'file-text' },
        { id: 'd2', title: 'Restrict NTLM 8004', detail: 'セキュア チャネル名で\n接続先サーバーを特定', icon: 'file-text' }] }
    ], links: [{ from: 'c1', to: 's1' }, { from: 's1', to: 'd1' }, { from: 'c2', to: 's2' }, { from: 's2', to: 'd2' }] }],
    footer: '矢印は NTLM 認証が渡る向き（クライアント → メンバー サーバー → DC）' },

  { id: '71-ad-operational-event-logs-11', title: 'GroupPolicy ログで GPO 処理を ActivityId でたどる流れ', message: '同じ ActivityId で、開始から完了までを 1回の適用としてたどる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '開始', detail: '4000 初回\n4004 更新' },
      { title: 'DC 検出', detail: '5308 詳細\n5326 ms' },
      { title: 'GPO 確定', detail: '5312 適用\n5313 除外' },
      { title: '拡張実行', detail: '4016 開始\n5016 完了' },
      { title: '完了', detail: '8000 初回\n8004 更新', tone: 'ok' }] }],
    footer: 'Microsoft-Windows-GroupPolicy/Operational（同一 ActivityId で追跡）', footerStrong: true },

  { id: '71-ad-operational-event-logs-12', title: 'イベント 1644 の 3つのしきい値判定と絞り込みの手順', message: '3つのしきい値のどれかを超えた LDAP 検索が、イベント 1644 として出力される',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'gq', title: 'LDAP 検索', icon: 'search', nodes: [{ id: 'q', title: 'LDAP 検索完了', detail: 'Field Engineering=5\nの DC で判定', icon: 'search' }] },
      { id: 'gt', title: 'NTDS\\Parameters の 3 しきい値\n（OR 条件）', icon: 'sliders-horizontal', nodes: [
        { id: 't1', title: 'Expensive Search\nResults Threshold', detail: '既定 10,000（調べたエントリ数）', icon: 'gauge' },
        { id: 't2', title: 'Inefficient Search\nResults Threshold', detail: '既定 1,000\n返した件数に比べて\n調べた件数が多すぎる検索', icon: 'gauge' },
        { id: 't3', title: 'Search Time Threshold\n(msecs)', detail: '既定 30,000 ms\n（段階的に下げて絞る）', icon: 'timer' }] },
      { id: 'ge', title: '出力', icon: 'file-text', nodes: [{ id: 'ev', title: 'イベント 1644', detail: 'Client・Filter\nIndex・Pages\nTime・User', icon: 'file-text', tone: 'warn' }] }
    ], links: [
      { from: 'q', to: 't1' }, { from: 'q', to: 't2' }, { from: 'q', to: 't3' },
      { from: 't1', to: 'ev' }, { from: 't2', to: 'ev' }, { from: 't3', to: 'ev' }] }] }
];
