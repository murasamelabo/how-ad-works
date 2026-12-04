// 第10章 複製の概要の図（svgfig の型による定義）。中身は diagrams/src/10-replication-overview.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '10-replication-overview-02', title: '保存の成功と、ほかの DC から読めるまでの時間差', message: '提供元 DC は保存直後に新しい値を読め、宛先 DC は複製が届くまで古い値のまま',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'dc1', title: '変更を受け付けた DC（提供元）', icon: S, nodes: [
        { id: 'a', title: '保存に成功した時点から、\n新しい値を読める', detail: 'グループへの利用者の追加を、\n提供元 DC で確定した', icon: 'circle-check', tone: 'ok' }] },
      { id: 'dc2', title: '変更を受け取る DC（宛先）', icon: S, nodes: [
        { id: 'old', title: '古い値のまま（時間差）', detail: '変更をまだ受け取っていないので、\n変更前のメンバーが見える', icon: 'clock', tone: 'warn' },
        { id: 'new', title: '新しい値を読める', detail: '複製で変更を取得した後', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'a', to: 'new', label: '複製で届く' }, { from: 'old', to: 'new', label: '複製が届く' }] }],
    footer: '複製がそろった後も、アクセストークンは別のタイミングで更新される。\nログオン済みの利用者が持つアクセストークンは、すぐに作り直されるとは限らない', footerStrong: true },

  { id: '10-replication-overview-01', title: '複製の3つの役割と、別系統の SYSVOL 複製', message: 'AD DS の複製は KCC が経路を作り、複製の仕組みが変更を選び、RPC が運ぶ。SYSVOL は DFSR が別に複製する',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'ad', title: 'AD DS の複製（NTDS、lsass.exe 内）', icon: 'database', nodes: [
        { id: 'kcc', title: 'KCC / ISTG', detail: '複製の経路を作る\n宛先となる DC の受信接続を計算する', icon: 'route' },
        { id: 'rep', title: 'AD DS の複製', detail: 'どの変更を送るかを判断する\n属性・リンク値・進捗・競合', icon: 'refresh-cw' },
        { id: 'rpc', title: 'RPC over IP', detail: '要求と応答を運ぶ（MS-DRSR）', icon: 'cable' }] },
      { id: 'sv', title: 'SYSVOL の複製（DFSRs.exe）', icon: 'folder-tree', nodes: [
        { id: 'sys', title: 'SYSVOL のファイル', detail: 'ポリシーのファイル\nテンプレート・スクリプト', icon: 'file-text' },
        { id: 'dfs', title: 'DFSR', detail: 'ファイルの変更を複製する', icon: 'refresh-cw' },
        { id: 'sep', title: 'AD DS の複製とは別のサービス', detail: '成否も別々に確かめる', icon: 'split' }] }
    ], links: [{ from: 'kcc', to: 'rep', label: '複製の相手' }, { from: 'rep', to: 'rpc', label: '呼び出し（DRSR）' }, { from: 'sys', to: 'dfs', label: 'ファイルの変更' }] }] },

  { id: '10-replication-overview-03', title: 'NC ごとに決まる複製の範囲', message: 'スキーマ NC と構成 NC は全 DC、ドメイン NC はそのドメインの DC が持ち、GC は他ドメインの部分レプリカを持つ',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'fo', title: 'フォレスト', icon: 'folder-tree', nodes: [
        { id: 'sc', title: 'スキーマ NC・構成 NC', detail: 'フォレストのすべての DC が持つ', icon: 'database' },
        { id: 'ap', title: 'アプリケーション NC\n（DNS など）', detail: 'その NC を持つよう構成された\nDC だけが持つ', icon: 'globe' }] },
      { id: 'da', title: 'ドメイン A（フォレストの中）', icon: 'folder-tree', nodes: [
        { id: 'dn', title: 'ドメイン NC', detail: 'そのドメインの DC が持つ', icon: 'database' },
        { id: 'gc', title: 'GC：他ドメインの NC も持つ', detail: '部分属性セットの属性だけ\n読み取り専用の部分レプリカ', icon: 'layers' }] },
      { id: 'db', title: 'ドメイン B（フォレストの中）', icon: 'folder-tree', nodes: [
        { id: 'dn2', title: 'ドメイン NC', detail: 'そのドメインの DC が持つ\n他ドメインの GC が持つのは\n部分レプリカだけ', icon: 'database' }] }
    ], links: [{ from: 'dn2', to: 'gc', dash: true }] }] },

  { id: '10-replication-overview-04', title: 'KCC が作る受信接続', message: 'サイト内はリングと短絡の接続、サイト間はサイトごとの ISTG が計算する。サイトリンクは入力である',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'in1', title: 'サイト内：リングと、\nそれを短絡する接続\n（DC1・DC6・DC5）', icon: 'refresh-cw', nodes: [
        { id: 'p1', title: 'DC1', icon: S }, { id: 'p6', title: 'DC6', icon: S }, { id: 'p5', title: 'DC5', icon: S }] },
      { id: 'in2', title: 'サイト内：リングと、\nそれを短絡する接続\n（DC2・DC3・DC4）', icon: 'refresh-cw', nodes: [
        { id: 'p2', title: 'DC2', icon: S }, { id: 'p3', title: 'DC3', icon: S }, { id: 'p4', title: 'DC4', icon: S }] },
      { id: 'out', title: 'サイト間：サイトごとの\nISTG が計算する', icon: 'network', nodes: [
        { id: 'sl', title: 'サイトリンク', detail: 'コストと到達条件を与える入力\n物理的な回線を作る機能ではない', icon: 'link' },
        { id: 'is', title: 'ISTG（サイトごと）', detail: 'サイト間の接続を計算する', icon: 'route' },
        { id: 'ic', title: 'サイト間の接続', detail: 'NC ごとの\nスパニングツリー系の構成', icon: 'git-branch' }] }
    ], links: [
      { from: 'p1', to: 'p2' }, { from: 'p2', to: 'p3' }, { from: 'p3', to: 'p4' },
      { from: 'p4', to: 'p5' }, { from: 'p5', to: 'p6' }, { from: 'p6', to: 'p1' }, { from: 'p6', to: 'p3', label: '短絡' },
      { from: 'sl', to: 'is', label: '入力' }, { from: 'is', to: 'ic', label: '接続を作る' }] }],
    footer: 'KCC が各 DC で接続を作る：その DC を宛先とする受信接続を計算する' },

  { id: '10-replication-overview-05', title: 'RODC への複製は一方向', message: '書き込み可能な DC から RODC へ一方向に複製し、RODC は変更を受け付けず提供元にもならない',
    blocks: [{ type: 'topology', gap: 330, groups: [
      { id: 'wg', title: '書き込み可能な DC', icon: S, nodes: [{ id: 'w', title: '書き込み可能な DC', detail: '変更を受け付ける', icon: S }] },
      { id: 'rg', title: 'RODC', icon: 'shield', nodes: [
        { id: 'r', title: 'RODC', detail: '読み取り専用のレプリカ', icon: 'shield' },
        { id: 'c1', title: '変更を受け付けない', detail: '書き込み可能な DC が、RODC から\n変更を取りに行く必要はない', icon: 'ban' },
        { id: 'c2', title: '提供元にならない', detail: 'RODC が、ほかのサイトへ\n変更を中継することもない', icon: 'ban' },
        { id: 'c3', title: '秘密は許されたアカウントだけ', detail: 'パスワードレプリケーションポリシーで\n許されたアカウントについてだけ保存する\nそれ以外の認証は書き込み可能な\nDC へ転送する', icon: 'key-round' }] }
    ], links: [{ from: 'w', to: 'r', label: 'ディレクトリの複製（一方向）', dy: -14 }, { from: 'r', to: 'w', label: '×　RODC からは送らない', dash: true, dy: 14 }] }] },

  { id: '10-replication-overview-06', title: '宛先が提供元から変更を取得する流れ', message: '通知は短く、データは宛先の要求への応答で運ばれる（370・626・2994バイト）',
    blocks: [{ type: 'lanes', lanes: [{ id: 'src', title: '提供元 DC', icon: S }, { id: 'dst', title: '宛先 DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'src', row: 0, title: '変更を受け付ける', detail: 'ユーザーの Description を\n変更する' },
        { id: 'd0', lane: 'dst', row: 0, title: '通知を受ける', detail: '変更があったことが分かる' },
        { id: 'd1', lane: 'dst', row: 1, title: '変更を要求する', detail: 'まだ受け取っていない\n変更を求める' },
        { id: 'c1', lane: 'src', row: 1, title: '要求を受ける', detail: '要求に応じて\n返す変更を選ぶ' },
        { id: 'c2', lane: 'src', row: 2, title: '変更を返す', detail: '属性・リンク値・メタデータと\n進捗を応答にする' },
        { id: 'd2', lane: 'dst', row: 2, title: '変更を受け取る', detail: '受け取った変更を処理する' }],
      links: [
        { from: 'c0', to: 'd0', label: '変更通知（370バイト）', n: '1' },
        { from: 'd1', to: 'c1', label: '変更の要求（626バイト）', n: '2' },
        { from: 'c2', to: 'd2', label: '応答（2994バイト）', n: '3' }] }],
    footer: '通知は短く、データの本体は宛先の要求への応答で運ばれる。\nRPC over IP で通信し、呼び出しの本体は暗号化される（Packet privacy）', footerStrong: true },

  { id: '10-replication-overview-07', title: '同じサイトと別のサイトで違う取得の時刻', message: '同じサイトは変更通知の直後に取得し、別サイトは複製間隔（既定 180分）ごとに取得する',
    blocks: [{ type: 'timeline', phases: ['① 変更発生', '② 通知', '③ 取得'], rows: [
      { title: '同じサイトの宛先 DC', note: 'サイト内は変更通知\n通知を受けて取りに来る', icon: S, spans: [
        { title: '変更発生', detail: '提供元 DC で\n属性を変更' },
        { title: '15秒後に通知', detail: '既定15秒後に最初の相手へ通知し、\n以降は3秒おきに次の相手へ通知する' },
        { title: '直後に取得', detail: '通知を受けて\n差分を取得', tone: 'ok' }] },
      { title: '別サイトの宛先 DC', note: 'サイト間は定期取得\n複製間隔ごとに取りに来る', icon: S, spans: [
        { title: '変更発生', detail: '提供元 DC で\n属性を変更' },
        { title: '通知なし', detail: '既定では変更通知を使わず、\n前回の取得状態のまま変わらない' },
        { title: '複製間隔で取得', detail: 'サイトリンクの複製間隔とスケジュール\n（既定180分・最小15分）に従い、\n15〜180分ごとの到来時に取得', tone: 'warn' }] }
    ] }] },

  { id: '10-replication-overview-09', title: '同じ属性への競合を決める順序', message: 'バージョン、発生元時刻、invocation ID の順に比べ、最後に届いた値や USN の大小では決まらない',
    blocks: [{ type: 'steps', numbered: false, steps: [
      { title: '同じ属性への\n変更が競合', detail: '2つの変更を比べる' },
      { title: 'バージョンが違う？', detail: '同じなら\n次の条件へ' },
      { title: '発生元時刻が違う？', detail: '同じなら\n次の条件へ' },
      { title: 'invocation ID の\n大小で決める', detail: '同じ値の\n最後の決め手' }],
      responsesTitle: '勝つ側',
      responses: [null,
        { title: '違う：高い側が勝つ', detail: 'バージョンが\n大きいほう', tone: 'ok' },
        { title: '違う：後の側が勝つ', detail: '発生元時刻が\n新しいほう', tone: 'ok' },
        { title: '同じ結果になる', detail: 'どの DC で処理しても\nGUID の大小で決まる', tone: 'ok' }] }],
    footer: '勝つのは「最後に届いた値」ではない。\nPDC エミュレーターの値が無条件に勝つわけでも、USN の大きい側が勝つわけでもない。\n勝つのは、より多く更新された側で、同じ回数なら後の時刻に変更した側である', footerStrong: true },

  { id: '10-replication-overview-10', title: '属性全体の複製とリンク値複製の違い', message: '属性全体を単位にすると一方の集合だけが残りうる。リンク値複製は値ごとに扱い、両方を取り込む',
    blocks: [{ type: 'compare', panels: [
      { title: '属性全体で複製する（非リンクの多値属性）', converge: [{ name: 'DC1', action: '利用者 X を追加' }, { name: 'DC2', action: '利用者 Y を追加' }],
        flow: [{ title: '複製の単位：値の集合全体', detail: '1つの属性として送る', icon: 'layers' }],
        result: { ok: false, title: '一方の集合だけが残りうる', detail: '競合の規則で、どちらかの集合が勝つ' } },
      { title: 'LVR：値ごとに複製する（リンク属性）', converge: [{ name: 'DC1', action: '利用者 X を追加' }, { name: 'DC2', action: '利用者 Y を追加' }],
        flow: [{ title: '複製の単位：値ごと', detail: '追加と削除を値ごとに記録する', icon: 'list-checks' }],
        result: { ok: true, title: '両方の追加を取り込める', detail: '変わった値だけを送ればよい' } }
    ] }],
    footer: 'LVR の対象は、グループの member のようなリンク属性だけである' },

  { id: '10-replication-overview-11', title: '削除の複製と、保持期間を超えた切断', message: '削除は保持期間の間、削除された状態で複製に乗る。期間を超えて切り離された DC は残留オブジェクトを持ち込みうる',
    blocks: [{ type: 'compare', panels: [
      { title: '保持期間の中に複製が届く DC', flow: [
        { title: '削除する', detail: 'オブジェクトを削除する', icon: 'trash' },
        { title: '削除された状態で残す', detail: '削除したという事実を\n複製で届ける', icon: 'refresh-cw' },
        { title: '保持期間の後は消える', detail: 'ほかの DC には\nもう存在しない', icon: 'circle-check', tone: 'ok' }] },
      { title: '保持期間を超えて切り離された DC', flow: [
        { title: '切り離される', detail: '保持期間を超える間\n複製が届かない', icon: 'unlink' },
        { title: 'オブジェクトが残る', detail: 'ほかの DC では\nすでに消えている', icon: S },
        { title: '残留オブジェクト', detail: 'そのまま複製を再開すると\n残る危険がある', icon: 'circle-alert', tone: 'ng' }] }
    ] }],
    footer: '強制的な同期を繰り返しても、安全に解決するとは限らない', footerStrong: true },

  { id: '10-replication-overview-08', title: 'high-watermark と UTD が覚えること', message: 'high-watermark は直接の提供元ごと、UTD は発生元ごとの進捗で、UTD があれば重複した転送を省ける',
    blocks: [{ type: 'matrix', labelWidth: 190, rowHeight: 120, columns: [{ title: 'high-watermark', icon: 'gauge' }, { title: 'up-to-dateness vector（UTD）', icon: 'list-checks' }],
      rows: [
        { title: '覚える単位', cells: [
          { title: '直接の提供元ごとに覚える', detail: 'その提供元の USN で、\nどこまでの変更を処理したか' },
          { title: 'NC ごと、発生元ごとに覚える', detail: '発生元の invocation ID ごとに、\n発生元の USN でどこまで知っているか' }] },
        { title: '使い方', cells: [
          { title: '次の複製で使う', detail: 'それより後の変更だけを調べればよい' },
          { title: 'ほかの経路の変更も記録する', detail: '同じ変更を、もう一度受け取らずに済む' }] }
      ] },
      { type: 'topology', gap: 200, groups: [
        { id: 'ga', title: '変更の発生元', icon: S, nodes: [{ id: 'a', title: 'A', detail: '変更を\n発生させた DC', icon: S }] },
        { id: 'gm', title: 'C へ提供する DC', icon: S, nodes: [{ id: 'b', title: 'B', detail: 'C の直接の\n提供元', icon: S }, { id: 'd', title: 'D', detail: '別の提供元', icon: S }] },
        { id: 'gc', title: '変更を受け取る DC', icon: S, nodes: [{ id: 'c', title: 'C', detail: '変更を\n受け取る DC', icon: S }] }
      ], links: [{ from: 'a', to: 'b', label: '複製' }, { from: 'b', to: 'c', label: '複製' }, { from: 'd', to: 'c', label: '同じ変更を提供' }] }],
    footer: 'D が同じ変更を提供しても、C は UTD で既知と分かり、属性の転送を省ける。\n「B からどこまで取得したか」（high-watermark）と「A の変更をどこまで知っているか」（UTD）は別の値', footerStrong: true },

  { id: '10-replication-overview-12', title: '複製の問題を調べる順序', message: 'NC と保有 DC を特定し、不足している DC の記録を読み、止まっている場所とその中身を見分ける',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'NC と保有 DC の特定', detail: '対象のデータが属する NC と、\n持つべき DC を特定する' },
      { title: '不足している DC の絞り込み', detail: 'どの DC にデータが\n不足しているかを絞る' },
      { title: 'その DC の記録から\n止まっている場所を見る', detail: '相手の DC、最後の成功・失敗の\n時刻、エラーの種別を読む' },
      { title: 'メタデータと進捗で\n未到達か競合かを見分ける', detail: '変更がまだ届いていないのか、\n競合の結果かを判断する' }],
      responsesTitle: '見るもの',
      responses: [
        { title: 'NC ごとに決める', detail: '複製の成否は\nNC と相手の組ごとに記録される' },
        { title: '1 つの NC だけで判断しない', detail: '複数ある NC のうち 1 つだけで\nフォレスト全体の正常は言えない' },
        { title: 'repadmin /showrepl などで読む', detail: '確かめるのは宛先から提供元への\n通信で、管理端末からではない\nDNS、RPC、認証、時刻、スケジュール' },
        { title: '未到達と競合を分ける', detail: '未到達：複製の進捗の記録\n競合：属性・リンク値ごとの規則' }] }] }
];
