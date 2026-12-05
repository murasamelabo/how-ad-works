// 第12章 複製トポロジーの図（svgfig の型による定義）。中身は diagrams/src/12-replication-topology.mjs と同じ。
const S = 'server';
const n = (id, title, detail, icon, tone) => ({ id, title, detail, icon, tone });
// topology で、同じ枠の中の離れた 2 つの箱を結ぶ線を、箱の外側の余白に通すための x のずれ（枠の数 k、間隔 gap、枠の重み ws、枠の番号 i）
const side = (k, gap, ws, i) => { const free = 1200 - gap * (k - 1), tot = ws.reduce((a, b) => a + b, 0); return (free * ws[i] / tot - 40) / 2 + 10; };
const win = (a, b, label, tone) => [{ at: a, title: '', label, tone }, { at: b, title: '', tone }];
export const figures = [
  { id: '12-replication-topology-50', title: 'サイト内とサイト間の受信接続ができるまで', message: 'サイト内は各 DC の KCC が、サイト間は各サイトの ISTG が受信の経路を計算する',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'inside', title: 'サイト内', icon: 'building-2', nodes: [n('local', '各 DC の KCC', '同じサイトの DC と\nNC の配置を参照', S), n('ring', 'リングと短絡', '受信する経路を計算'), n('dc', '受信側 DC', '自分の NTDS Settings に\n接続を作る')] },
      { id: 'between', title: 'サイト間', icon: 'network', nodes: [n('istg', '各サイトの ISTG', 'サイトリンクと\nNC の配置を参照', S), n('path', 'サイト間の経路', '経路を計算\nブリッジヘッドを選ぶ'), n('bridge', '受信側ブリッジヘッド', 'NTDS Settings に\n接続を置く')] }
    ], links: [{ from: 'local', to: 'ring' }, { from: 'ring', to: 'dc' }, { from: 'istg', to: 'path' }, { from: 'path', to: 'bridge' }] }],
    footer: 'サイトリンクは KCC の入力であり、接続は受信側の NTDS Settings に置かれる' },

  { id: '12-replication-topology-51', title: '複製が届かないときの確認箇所', message: '経路の計算、複製相手、データの受信は、それぞれ別の記録で確認する',
    blocks: [{ type: 'grid', groups: [{ title: '「複製が届かない」ときに照合する3つの記録', cols: 3, rowHeight: 150, items: [
      { name: '経路の計算', detail: 'KCC のイベント\nリンクに含まれるサイト\n対象 NC の保有者', icon: 'route' },
      { name: '受信接続と複製相手', detail: '接続オブジェクトの向き\n対象 NC の複製相手\n（受信 DC の記録）', icon: 'cable' },
      { name: 'データの受信', detail: 'NC ごとの最終受信時刻\n直近のエラー\nリンクの許可時間帯', icon: 'download' }] }] }],
    footer: '接続の存在と NC ごとの受信成功は別。接続名だけで復旧を判断しない', footerStrong: true },

  { id: '12-replication-topology-03', title: 'サイトリンク、接続オブジェクト、複製の通信の関係', message: 'サイトリンクは KCC の入力で、複製の処理は受信側の接続オブジェクトに従う',
    blocks: [{ type: 'topology', gap: 190, spread: false, groups: [
      { id: 'adm', title: '管理者の設定', icon: 'user-cog', nodes: [n('admin', '管理者', '', 'user-cog'), n('sitelink', 'サイトリンク', 'コスト・間隔\n時間帯')] },
      { id: 'dcb1', title: 'DC-B1（サイト B）', icon: S, nodes: [n('kcc', 'KCC', '受信の接続を\n計算する'), n('conn', '接続オブジェクト', '複製元：DC-A1'), n('repl', '複製の処理', '変更を要求し\n受け取る')] },
      { id: 'siteA', title: 'サイト A', icon: 'building-2', nodes: [n('dca2', 'DC-A2', '', S), n('dca1', 'DC-A1', '複製元', S)] }
    ], links: [{ from: 'admin', to: 'sitelink', label: '設定' }, { from: 'sitelink', to: 'kcc', label: '入力', dash: true }, { from: 'kcc', to: 'conn', label: '作る' }, { from: 'conn', to: 'repl', label: '従う', dash: true }, { from: 'dca1', to: 'repl', label: '複製' }, { from: 'dca2', to: 'dca1', label: 'サイト内', bi: true }] }] },

  { id: '12-replication-topology-20', title: 'KCC と ISTG が作る複製トポロジーの全体像', message: 'サイト内は DC どうしが双方向のリングで、サイト間はブリッジヘッドどうしが接続される',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'se', title: 'サイト東', icon: 'building-2', nodes: [n('e1', 'DC-E1', '', S), n('e2', 'DC-E2', 'ブリッジヘッド', S), n('e3', 'DC-E3')] },
      { id: 'sc', title: 'サイト中央', icon: 'building-2', nodes: [n('c1', 'DC-C1', 'ブリッジヘッド', S), n('c2', 'DC-C2', '', S)] },
      { id: 'sw', title: 'サイト西', icon: 'building-2', nodes: [n('w1', 'DC-W1', 'ブリッジヘッド', S), n('w2', 'DC-W2', '', S)] }
    ], links: [{ from: 'e1', to: 'e2', bi: true }, { from: 'e2', to: 'e3', bi: true }, { from: 'e1', to: 'e3', bi: true, dx: -side(3, 150, [1, 1, 1], 0) }, { from: 'c1', to: 'c2', bi: true }, { from: 'w1', to: 'w2', bi: true },
      { from: 'e2', to: 'c1', bi: true, label: 'サイト間' }, { from: 'c1', to: 'w1', bi: true, label: 'サイト間' }] }],
    footer: '枠の中の線はサイト内、枠をまたぐ線はサイト間。両端に矢印のある線は、向きの違う二本の受信接続をまとめて描いている。' },

  { id: '12-replication-topology-04', title: 'KCC が読む情報と書き込む情報', message: 'KCC は構成 NC と失敗の記録から接続を決め、変更の転送は複製サブシステムが行う',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'in', title: 'DC1台の中：読む情報', icon: S, nodes: [n('cfg', '構成 NC', 'サイト・リンク\nNC の配置'), n('fail', '失敗の記録', 'DC ごとの状態')] },
      { id: 'mid', title: 'DC1台の中：計算', icon: S, nodes: [n('kcc', 'KCC', '構成 NC を読む\n失敗の記録を\n反映する\n経路を計算する\n接続を作る・消す')] },
      { id: 'out', title: 'DC1台の中：書く情報', icon: S, nodes: [n('conn', '接続オブジェクト', '受信側に置く設定'), n('rel', 'NC ごとの複製パートナー', 'repsFrom / repsTo'), n('drs', '複製サブシステム', '対象 NC の変更を\n取得する')] }
    ], links: [{ from: 'cfg', to: 'kcc', label: '読む' }, { from: 'fail', to: 'kcc', label: '更新', bi: true }, { from: 'kcc', to: 'conn', label: '書く' }, { from: 'conn', to: 'rel', label: 'NC ごとに対応付け' }, { from: 'drs', to: 'rel', label: '参照', dash: true }] }],
    footer: '構成と実通信は別。KCC は経路を決める。転送は複製の処理が行う。\n図の全体が、ドメインコントローラー（DC）1台の中の構成である。', footerStrong: true },

  { id: '12-replication-topology-05', title: 'サイト内の KCC とサイト間の ISTG', message: '各 DC の KCC は自分の受信接続を、ISTG は自サイトが受け取るサイト間の接続を計算する',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'l0', title: 'サイト内：各 DC の KCC が自分の受信接続を計算する', icon: 'building-2', nodes: [n('l0a', '同じサイトの DC', '複製元の候補', S), n('l0b', 'ローカル DC の KCC', '受信側は自分'), n('l0c', '自分の NTDS Settings', 'サイト内の受信接続')] },
      { id: 'l1', title: 'サイト間：サイトごとの ISTG が自サイトの受信接続を計算する', icon: 'network', nodes: [n('l1a', 'フォレストの構成', 'サイト・NC・リンク'), n('l1b', '自サイトの ISTG', '送信元と受信側を選ぶ'), n('l1c', '選ばれた自サイトの DC', 'サイト間の受信接続', S)] }
    ], links: [{ from: 'l0a', to: 'l0b', label: '候補', dash: true }, { from: 'l0b', to: 'l0c', label: '作成' }, { from: 'l1a', to: 'l1b', label: '入力', dash: true }, { from: 'l1b', to: 'l1c', label: '作成' }] }],
    footer: '接続の計算と実際の複製は別。相手サイトの受信接続は、その相手サイトで計算する。', footerStrong: true },

  { id: '12-replication-topology-21', title: 'サイト内とサイト間の複製の違い', message: 'サイト内は速さを、サイト間は通信量とコストを優先して複製する',
    blocks: [{ type: 'matrix', labelWidth: 200, columns: [{ title: 'サイト内', icon: 'building-2' }, { title: 'サイト間', icon: 'network', tone: 'acc' }], rows: [
      { title: '変更の届け方', cells: [{ title: '通知で呼ぶ', detail: '変更のたびに相手を呼ぶ' }, { title: '間隔を待つ', detail: 'リンクの間隔は既定で180分', tone: 'acc' }] },
      { title: 'データ', cells: [{ title: '圧縮しない' }, { title: '圧縮する', detail: '帯域を節約する', tone: 'acc' }] },
      { title: '重んじること', cells: [{ title: '収束の速さ', detail: '通信量より優先する' }, { title: '通信量とコスト', detail: 'コストと利用時間を尊重する', tone: 'acc' }] },
      { title: '経路の形', cells: [{ title: 'リング＋短絡', detail: '双方向の輪に近道を足す' }, { title: 'NC ごとの木', detail: 'スパニングツリー', tone: 'acc' }] },
      { title: '計算する DC', cells: [{ title: '各 DC の KCC', detail: '自分の受信接続を計算する' }, { title: 'サイトごとに ISTG', detail: '自サイトの受信接続を計算する', tone: 'acc' }] }
    ] }] },

  { id: '12-replication-topology-06', title: '複数ドメインの DC が同じサイトにある場合', message: 'サイトの境界とドメインの境界は一致せず、同じ NC を持つ DC の間に受信接続を作れる',
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'east', title: 'サイト東', icon: 'building-2', nodes: [n('ea', 'ドメイン A の DC', 'ドメイン A の完全複製', S), n('eb', 'ドメイン B の DC', 'ドメイン B の完全複製', S)] },
      { id: 'west', title: 'サイト西', icon: 'building-2', nodes: [n('wa', 'ドメイン A の DC', 'ドメイン A の完全複製', S), n('wb', 'ドメイン B の DC', 'ドメイン B の完全複製', S)] }
    ], links: [{ from: 'ea', to: 'eb', label: '構成・スキーマ', bi: true }, { from: 'wa', to: 'wb', label: '構成・スキーマ', bi: true }, { from: 'ea', to: 'wa', label: 'ドメイン A の NC', bi: true }, { from: 'eb', to: 'wb', label: 'ドメイン B の NC', bi: true }] }],
    footer: 'サイトの境界とドメインの境界は別。構成 NC・スキーマ NC は別ドメインの DC とも共有し、ドメイン NC は同じドメインの DC どうしで双方向に複製する。' },

  { id: '12-replication-topology-22', title: 'クライアントの IP アドレスからサイトを決める流れ', message: '端末の IP アドレスを、最も具体的に一致するサブネットに照らしてサイトを決める',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'gc', title: '端末の IP アドレス', icon: 'laptop', nodes: [n('c0', '10.44.3.20'), n('c1', '10.44.8.20'), n('c2', '10.50.1.20', '', undefined, 'ng'), n('c3', '2001:db8:44::20')] },
      { id: 'gs', title: 'サブネットオブジェクト', icon: 'network', nodes: [n('s0', '10.44.0.0/20', '広い範囲'), n('s1', '10.44.8.0/24', '狭い範囲が優先される'), n('s2', '一致するサブネットなし', '', undefined, 'ng'), n('s3', '2001:db8:44::/48', 'IPv6の範囲')] },
      { id: 'gt', title: '対応先のサイト', icon: 'building-2', nodes: [n('t0', 'Osaka'), n('t1', 'Tokyo'), n('t2', 'サイトを決められない', '遠い DC を使うことがある', undefined, 'ng'), n('t3', 'Osaka')] }
    ], links: [{ from: 'c0', to: 's0', label: '一致' }, { from: 's0', to: 't0', label: '対応' }, { from: 'c1', to: 's1', label: '一致' }, { from: 's1', to: 't1', label: '対応' }, { from: 'c3', to: 's3', label: '一致' }, { from: 's3', to: 't3', label: '対応' }, { from: 'c2', to: 's2', dash: true }, { from: 's2', to: 't2', dash: true }] }],
    footer: 'DC のサイトは、サーバーオブジェクトを置いたサイトで決まる。サブネットが足りなくても、DC 間の複製は動く。', footerStrong: true },

  { id: '12-replication-topology-43', title: 'DC を指す2つの識別子', message: 'DSA GUID は DC そのものを、invocation ID はデータベースの世代を指す',
    blocks: [{ type: 'matrix', labelWidth: 200, columns: [{ title: 'DSA GUID', icon: 'fingerprint-pattern' }, { title: 'invocation ID', icon: 'history', tone: 'acc' }], rows: [
      { title: '指すもの', cells: [{ title: 'DC そのもの', detail: 'NTDS Settings の objectGUID' }, { title: 'データベースの世代', tone: 'acc' }] },
      { title: '変わるとき', cells: [{ title: '降格して再昇格するまで変わらない' }, { title: 'バックアップから復元すると新しい値になる', tone: 'acc' }] },
      { title: '使われる場所', cells: [{ title: 'fromServer と KCC', detail: '接続オブジェクトとトポロジー' }, { title: 'up-to-dateness vector', detail: '更新の発生元の記録', tone: 'acc' }] }
    ] }],
    footer: '復元した DC は、2つの姿で現れる。トポロジーの上では同じサーバーのまま、変更履歴の上では新しい発生元になる。', footerStrong: true },

  { id: '12-replication-topology-07', title: 'Sites 配下の階層と fromServer の参照先', message: '接続オブジェクトは取得側の NTDS Settings に置き、fromServer で提供側を参照する',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'dest', title: 'サイト西／Servers\n（構成 NC：Sites コンテナー）', icon: 'folder-tree', nodes: [n('dests', 'DC-B', 'サーバーオブジェクト', S), n('destt', 'NTDS Settings', 'DSA を表す\nオブジェクト'), n('cn', '受信接続', 'fromServer を持つ')] },
      { id: 'source', title: 'サイト東／Servers\n（構成 NC：Sites コンテナー）', icon: 'folder-tree', nodes: [n('sources', 'DC-A', 'サーバーオブジェクト', S), n('sourcet', 'NTDS Settings', 'DSA を表す\nオブジェクト')] }
    ], links: [{ from: 'dests', to: 'destt', label: '配下', dash: true }, { from: 'destt', to: 'cn', label: '配下', dash: true }, { from: 'sources', to: 'sourcet', label: '配下', dash: true }, { from: 'cn', to: 'sourcet', label: 'fromServer', dash: true }] }] },

  { id: '12-replication-topology-08', title: '双方向の複製を支える2つの受信接続', message: '別サイトの書き込み可能 DC が互いに受け取るとき、受信接続は各 DC に1つずつある',
    relabel: {},
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'a', title: 'サイト東の DC-A', icon: 'building-2', nodes: [n('as', 'DC-A', '', S), n('at', 'DC-A の受信接続', 'fromServer：DC-B')] },
      { id: 'b', title: 'サイト西の DC-B', icon: 'building-2', nodes: [n('bs', 'DC-B', '', S), n('bt', 'DC-B の受信接続', 'fromServer：DC-A')] }
    ], links: [{ from: 'as', to: 'bs', label: 'A から B へ', n: 1, dy: -26 }, { from: 'bs', to: 'as', label: 'B から A へ', n: 2, dy: 26 }, { from: 'bs', to: 'bt', label: '配下', n: 1, dash: true }, { from: 'as', to: 'at', label: '配下', n: 2, dash: true }] }],
    footer: '矢印は変更データの向き。RPC の接続を開始するのは、どちらの場合も取得側の DC である。同じ番号が、データの向きとその受信接続を結ぶ。', footerStrong: true },

  { id: '12-replication-topology-23', title: '接続オブジェクトの3つの区分と KCC の扱い', message: '自動接続は KCC が管理し、管理者が変更した接続と手動接続は書き換えも削除もしない',
    blocks: [{ type: 'matrix', labelWidth: 220, columns: [{ title: '自動接続', icon: 'cable' }, { title: '管理者が変更した接続', icon: 'user-cog' }, { title: '手動接続', icon: 'user-cog' }], rows: [
      { title: '管理画面での表示', cells: [{ title: '<automatically\ngenerated>' }, { title: 'GUID の形の名前' }, { title: '管理者が付けた名前' }] },
      { title: 'KCC が書き換える', cells: [{ title: '書き換える', tone: 'ok' }, { title: '書き換えない' }, { title: '書き換えない' }] },
      { title: 'KCC が削除する', cells: [{ title: '削除する', detail: '条件を満たすとき', tone: 'ok' }, { title: '削除しない' }, { title: '削除しない' }] },
      { title: '不要になったとき', cells: [{ title: 'KCC が整理する', tone: 'ok' }, { title: '管理者が削除する' }, { title: '管理者が削除する' }] }
    ] }],
    footer: '色付きの項目が、KCC がする操作を表す' },

  { id: '12-replication-topology-24', title: 'KCC が NC の保有関係を読む場所', message: 'KCC は構成 NC の cross-reference と、各 DC の NTDS Settings の属性を読む',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'cfg', title: '構成 NC：Partitions コンテナー', icon: 'folder-tree', nodes: [n('xref', 'cross-reference', 'NC の名前と DNS 名\nアプリケーション NC では\nレプリカを持つ DC')] },
      { id: 'kccg', title: 'KCC', icon: S, nodes: [n('kcc', 'KCC', 'DC ごとの NC の\n保有関係を読み\nNC ごとの\nグラフを作る')] },
      { id: 'nt', title: '各 DC の NTDS Settings', icon: 'database', nodes: [n('a0', 'msDS-hasMasterNCs', '書き込み可能な複製\n（アプリケーション NC を含む）'), n('a1', 'msDS-hasFullReplicaNCs', 'RODC が持つ読み取り専用の\n完全複製'), n('a2', 'hasPartialReplicaNCs', 'GC が持つ他ドメインの\n部分複製')] }
    ], links: [{ from: 'xref', to: 'kcc', label: '読む', dash: true }, { from: 'a0', to: 'kcc', label: '読む', dash: true }, { from: 'a1', to: 'kcc', label: '読む', dash: true }, { from: 'a2', to: 'kcc', label: '読む', dash: true }] }],
    footer: '3つの属性は、書き込み可能な複製、RODC の完全複製、GC の部分複製に当たる' },

  { id: '12-replication-topology-25', title: '複製の種類ごとの供給の向き', message: '書き込み可能な複製は供給でき、RODC は供給せず、GC の部分複製は完全複製には供給できないが、別の GC には供給できる',
    blocks: [{ type: 'topology', gap: 240, groups: [
      { id: 'sup', title: '供給する側', icon: 'upload', nodes: [n('s0', '書き込み可能な複製', '完全なデータを持つ', S), n('s1', 'RODC', '読み取り専用の完全複製', 'shield-check'), n('s2', 'GC', '他ドメインの部分複製', 'globe')] },
      { id: 'rec', title: '受け取る側', icon: 'download', nodes: [n('r0', '同じ NC の別の複製', '書き込み可能、RODC、GC'), n('r1', '書き込み可能な複製', 'RODC を途中の提供者にしない'), n('r2', '完全複製を持つ DC', '部分複製は属性の一部だけを持つ'), n('r3', '同じ NC の別の GC', '部分複製どうし')] }
    ], links: [{ from: 's0', to: 'r0', label: '供給できる' }, { from: 's1', to: 'r1', label: '提供しない', dash: true }, { from: 's2', to: 'r2', label: '完全複製には供給できない', dash: true }, { from: 's2', to: 'r3', label: '供給できる' }] }],
    footer: '実線の矢印が供給できる向き、破線の矢印が供給できない向きを表す' },

  { id: '12-replication-topology-26', title: 'サイトリンクの設定項目', message: 'サイトリンクは6つの項目を持ち、KCC はこれらを入力にする',
    blocks: [{ type: 'matrix', labelWidth: 220, columns: [{ title: '既定値の例' }, { title: '各項目の意味' }], rows: [
      { title: 'サイトの集合', cells: ['A・B・C', '互いに直接通信できるサイトの組'] },
      { title: 'コスト', cells: ['100', '経路を比べる相対値。実測値ではない'] },
      { title: '複製間隔', cells: ['180分', '開いている間に何分ごとに複製するか（最小15分）'] },
      { title: 'スケジュール', cells: ['未設定', 'いつ開くか。未設定ならいつでも'] },
      { title: 'トランスポート', cells: ['IP', '通常は IP。RPC over IP で複製する'] },
      { title: 'options', cells: ['空', '1にすると変更通知を有効にする'] }
    ] }],
    footer: 'KCC はこれらの項目を入力にする。リンクの名前を変えても、入力は変わらない。', footerStrong: true },

  { id: '12-replication-topology-27', title: 'Bridge all site links の設定とサイト間のコスト', message: '東西のコストは、組み合わせが有効なら100、無効のままなら160になる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'q0', title: 'Bridge all site links：有効', icon: 'git-merge', nodes: [n('q0e', 'サイト東'), n('q0c', 'サイト中央'), n('q0w', 'サイト西'), n('q0s', '自動ブリッジ', '全リンクを推移的に組み合わせる'), n('q0r', '東西のコストは100', '40＋60は160より低い', undefined, 'ok')] },
      { id: 'q1', title: 'Bridge all site links：無効', icon: 'git-merge', nodes: [n('q1e', 'サイト東'), n('q1c', 'サイト中央'), n('q1w', 'サイト西'), n('q1s', '組合せなし', '二サイトを直接含むリンクだけ使う'), n('q1r', '東西のコストは160', '直結のリンクが残る')] },
      { id: 'q2', title: 'ブリッジを明示（全体は無効）', icon: 'git-merge', nodes: [n('q2e', 'サイト東'), n('q2c', 'サイト中央'), n('q2w', 'サイト西'), n('q2s', 'サイトリンクブリッジ', '40と60のリンクだけ組み合わせる'), n('q2r', '東西のコストは100', '再び100に戻る', undefined, 'ok')] }
    ], links: [
      { from: 'q0e', to: 'q0c', label: 'コスト40' }, { from: 'q0c', to: 'q0w', label: 'コスト60' }, { from: 'q0e', to: 'q0w', label: 'コスト160', dash: true, dx: side(3, 150, [1, 1, 1], 0) },
      { from: 'q1e', to: 'q1c', label: 'コスト40' }, { from: 'q1c', to: 'q1w', label: 'コスト60' }, { from: 'q1e', to: 'q1w', label: 'コスト160', dx: -side(3, 150, [1, 1, 1], 1) },
      { from: 'q2e', to: 'q2c', label: 'コスト40' }, { from: 'q2c', to: 'q2w', label: 'コスト60' }, { from: 'q2e', to: 'q2w', label: 'コスト160', dash: true, dx: -side(3, 150, [1, 1, 1], 2) }] }],
    footer: '東と西の間には、直結のリンク（160）と、中央を経由する2つのリンク（40と60）がある。' },

      { id: '12-replication-topology-01', title: 'サイトリンク推移性と NC 保有者', message: '中間サイトに対象 NC がなければ、両端の DC の間で直接通信できる必要がある',
        blocks: [{ type: 'path', linkLabel: 'サイトリンク', resultsTitle: '対象 NC の保有', nodes: [{ place: '', name: 'サイト東：東の DC', icon: S }, { place: '', name: 'サイト中間：中間の DC', icon: S }, { place: '', name: 'サイト西：西の DC', icon: S }],
          direct: { between: [0, 2], label: '直接の複製接続' },
          results: [{ ok: true, title: '対象 NC の完全複製', detail: '' }, { ok: false, title: '対象 NC なし', detail: '' }, { ok: true, title: '対象 NC の完全複製', detail: '' }] }],
        footer: '必要条件：両端の DC の間で RPC が届くこと。サイトリンクとブリッジは、物理的な到達性を作らない。', footerStrong: true },

      { id: '12-replication-topology-09', title: '中間サイトで保存して渡す場合と両端の直接複製', message: '中間の DC が同じ NC を持てば2つの接続で中継し、持たなければ両端が直接通信する',
        blocks: [{ type: 'compare', panels: [
          { title: '中央の DC が対象 NC を持つ：隣り合う2つの接続で中継する', flow: [{ title: '東の DC', detail: '完全複製', icon: S, label: 'コスト40' }, { title: '中央の DC', detail: '受信して保存', icon: S, label: 'コスト60' }, { title: '西の DC', detail: '完全複製', icon: S }] },
          { title: '中央に保有者がいない：両端の DC が直接通信する', flow: [{ title: '東の DC', detail: '完全複製', icon: S, label: '両端の接続：合計100' }, { title: '西の DC', detail: '中央で保存せず取得', icon: S }], result: { title: '中央のサイトはルーターを通るだけ' } }
        ] }],
        footer: '説明用の数値。コストの合計は経路を比べる値で、実測した遅延ではない。' },

      { id: '12-replication-topology-10', title: 'サイトを共有する2つのブリッジの境界', message: '同じブリッジの中ではリンクを組み合わせられ、サイトを共有するだけでは2つを1つにしない',
        blocks: [{ type: 'topology', gap: 200, groups: [
          { id: 'bx', title: '明示ブリッジ X：A–B と B–C', icon: 'git-merge', nodes: [n('sa', 'サイト A', '', 'building-2'), n('sb', 'サイト B', '', 'building-2'), n('sc1', 'サイト C', '', 'building-2')] },
          { id: 'by', title: '明示ブリッジ Y：C–D と D–E', icon: 'git-merge', nodes: [n('se', 'サイト E', '', 'building-2'), n('sd', 'サイト D', '', 'building-2'), n('sc2', 'サイト C', '', 'building-2')] }
        ], links: [{ from: 'sa', to: 'sb', label: 'A–B', dash: true }, { from: 'sb', to: 'sc1', label: 'B–C', dash: true }, { from: 'sc2', to: 'sd', label: 'C–D', dash: true }, { from: 'sd', to: 'se', label: 'D–E', dash: true }, { from: 'sc2', to: 'sc1', label: '同じサイト' }] }],
        footer: 'Bridge all site links 無効：サイト C を共有してもブリッジ X–Y 間は推移しない\nリンクとブリッジは通信を許可しない。物理的な通信は、ネットワークの側で決まる。', footerStrong: true },

      { id: '12-replication-topology-44', title: 'ハブ・スポークが働く4つの条件', message: '各支店はハブの DC とつながり、支店どうしは直接複製しない。4つの条件がそろう必要がある',
        blocks: [{ type: 'topology', gap: 220, groups: [
          { id: 'br', title: '支店', icon: 'building-2', nodes: [n('sc', 'サイト C', '', 'building-2'), n('sa', 'サイト A', '', 'building-2'), n('sb', 'サイト B', '', 'building-2'), n('sd', 'サイト D', '', 'building-2')] },
          { id: 'hub', title: 'ハブ', icon: 'network', nodes: [n('h1', 'ハブの DC', '対象 NC を保持', S), n('h2', 'ハブの DC', '対象 NC を保持', S)] }
        ], links: [{ from: 'sa', to: 'h1', label: 'リンク' }, { from: 'sb', to: 'h2', label: 'リンク' }, { from: 'sc', to: 'h1', label: 'リンク' }, { from: 'sd', to: 'h2', label: 'リンク' }, { from: 'sa', to: 'sb', label: '直接つながない', dash: true }] },
          { type: 'grid', groups: [{ title: 'そろう必要がある4つの条件', cols: 4, rowHeight: 120, items: [
            { name: 'サイトリンク', detail: 'ハブと各支店の\n間にある', icon: 'link' }, { name: 'ブリッジヘッド', detail: 'ハブに適格な DC が\nある', icon: S },
            { name: '対象 NC の保有', detail: 'ハブの DC が\nNC を持つ', icon: 'database' }, { name: '推移性の設定', detail: 'ネットワークの\n実態と合っている', icon: 'git-merge' }] }] }],
        footer: 'どれかが欠けると、KCC は支店どうしを直接結んだり、支店への経路を作れなかったりする' },

      { id: '12-replication-topology-28', title: 'スケジュールと複製間隔の違い', message: 'スケジュールは複製してよい時間帯を、複製間隔は開いている間の複製の機会を決める',
        blocks: [{ type: 'timeline', rowHeight: 80, ticks: [[1, '01:00'], [2, '02:00'], [3, '03:00'], [4, '04:00'], [5, '05:00']], min: 1, max: 5, scaleNote: '例：02:00～04:00だけ開き、複製間隔を30分にしたリンク', rows: [
          { title: 'スケジュール', note: 'いつ開くか', icon: 'calendar-clock', points: [{ at: 1, title: '閉じている' }, { at: 2, title: '開いている', tone: 'ok' }, { at: 4, title: '閉じている' }] },
          { title: '交換の機会', note: '間隔ごとに生じる', icon: 'refresh-cw', points: [{ at: 1, title: '通常の機会なし' }, { at: 2, title: '02:00', tone: 'ok' }, { at: 2.5, title: '02:30', tone: 'ok' }, { at: 3, title: '03:00', tone: 'ok' }, { at: 3.5, title: '03:30', tone: 'ok' }, { at: 4, title: '通常の機会なし' }] }
        ] }],
        footer: 'スケジュールが閉じている間は、間隔が過ぎただけでは、通常の交換の機会が保証されない。', footerStrong: true },

      { id: '12-replication-topology-29', title: 'UTC で保存したスケジュールの表示', message: '保存は UTC で、管理端末の時刻に換算して表示される',
        blocks: [{ type: 'topology', gap: 150, groups: [
          { id: 'jp', title: '日本の管理端末（JST）', icon: 'laptop', nodes: [n('j', '20:00～22:00', '管理者が設定する時刻')] },
          { id: 'dir', title: 'ディレクトリ（構成 NC）', icon: 'database', nodes: [n('d', '11:00～13:00', 'UTC で保存される')] },
          { id: 'us', title: 'UTC−5の管理端末', icon: 'laptop', nodes: [n('u', '06:00～08:00', '端末の時刻で表示される')] }
        ], links: [{ from: 'j', to: 'd', label: '設定' }, { from: 'd', to: 'u', label: '表示' }] }],
        footer: '拠点名の付いたリンクでも、設定する時刻は管理端末の時刻になる。\n現地の夜間に複製したいときは、現地の時刻を UTC に直してから、管理端末の時刻に換算する。', footerStrong: true },

      { id: '12-replication-topology-11', title: '直接接続の共通窓と中間 DC を使う複製', message: '両端の直接複製は2つの窓が重なる時間だけ。中間の保有者がいれば別々の窓を使える',
        blocks: [{ type: 'timeline', rowHeight: 80, ticks: [[60, '01:00'], [90, '01:30'], [120, '02:00'], [180, '03:00']], min: 60, max: 180, scaleNote: '両端が直接複製：2つの利用窓に共通する時間だけを使う', rows: [
          { title: 'A–B の窓', icon: 'calendar-clock', points: win(60, 120, '01:00～02:00') },
          { title: 'B–C の窓', icon: 'calendar-clock', points: win(90, 180, '01:30～03:00') },
          { title: '直接 A–C で使える', icon: 'check', points: win(90, 120, '01:30～02:00', 'ok') }] },
          { type: 'timeline', rowHeight: 80, ticks: [[60, '01:00'], [90, '01:30'], [120, '02:00'], [180, '03:00']], min: 60, max: 180, scaleNote: '中間の B も完全保有者：2つの交換はそれぞれの窓を使う', rows: [
          { title: 'A から B へ', icon: 'arrow-right', points: win(60, 120, '01:00～02:00の窓の中') },
          { title: 'B から C へ', icon: 'arrow-right', points: win(90, 180, '01:30～03:00の窓の中') }] }],
        footer: '利用窓は開始時刻の指定ではない。間隔を30分にしても、変更が必ず30分以内に届くことを意味しない。', footerStrong: true },

      { id: '12-replication-topology-45', title: '未設定のスケジュールと、すべて閉じたスケジュール', message: '未設定は制限なしとして扱われ、すべて不許可だと共通に使える時間がない',
        blocks: [{ type: 'timeline', rowHeight: 80, ticks: [[1, '01:00'], [2, '02:00'], [3, '03:00'], [4, '04:00']], min: 1, max: 4, scaleNote: 'A–B は未設定（制限なし）、B–C は02:00～03:00', rows: [
          { title: 'A–B の窓', points: win(1, 4, '制限なし（スケジュールの値がない）') },
          { title: 'B–C の窓', points: win(2, 3, '02:00～03:00') },
          { title: '集約した窓', points: win(2, 3, '02:00～03:00', 'ok') }] },
          { type: 'timeline', rowHeight: 80, ticks: [[1, '01:00'], [2, '02:00'], [3, '03:00'], [4, '04:00']], min: 1, max: 4, scaleNote: 'A–B はすべて不許可、B–C は02:00～03:00', rows: [
          { title: 'A–B の窓', points: win(1, 4, 'すべての時間が不許可', 'ng') },
          { title: 'B–C の窓', points: win(2, 3, '02:00～03:00') },
          { title: '集約した窓', points: [{ at: 2, title: '共通に使える時間がない', tone: 'ng' }] }] }] },

      { id: '12-replication-topology-30', title: '多段の経路で待ちが積み上がる様子', message: '保存して渡す経路では各段の間隔の待ちが足し合わさり、直接なら集約した間隔を使う',
        blocks: [{ type: 'timeline', rowHeight: 112, ticks: [[0, '0分'], [30, '30分'], [60, '60分'], [90, '90分'], [135, '135分']], min: 0, max: 135, rows: [
          { title: '保存して渡す経路', note: '各段の間隔の待ちが積み上がる', icon: 'route', points: [{ at: 0, title: 'P の DC', label: '間隔30分' }, { at: 30, title: 'H の DC', label: '間隔60分' }, { at: 90, title: 'J の DC', label: '間隔45分' }, { at: 135, title: 'Q の DC', detail: '合計135分\nさらに処理時間が加わる', tone: 'warn' }] },
          { title: '両端を直接つなぐ\n接続を導く場合', note: '中間に保存する段がなく、\n両端が通信できる場合', icon: 'route', points: [{ at: 0, title: 'P の DC', label: '集約した間隔：最大の60分' }, { at: 60, title: 'Q の DC' }] }
        ] }] },

      { id: '12-replication-topology-31', title: '複製に出てくる時間の値と、その違い', message: '5つの時間の値は、起動のきっかけも長さも違い、取り違えやすい',
        blocks: [{ type: 'matrix', labelWidth: 220, columns: [{ title: '値' }, { title: '取り違えやすい点' }], rows: [
          { title: 'KCC の再計算', cells: ['前回の実行の終了から15分後', { title: '同期周期ではない', detail: 'データの交換は通知と間隔で動く' }] },
          { title: 'サイト内の通知', cells: ['変更から秒単位で通知', { title: 'KCC の周期と別', detail: '変更のたびに相手を呼ぶ' }] },
          { title: 'サイト間の間隔', cells: ['既定180分（最小15分）', { title: '計算周期ではない', detail: 'KCC が3時間ごとに計算するのではない' }] },
          { title: 'ISTG の引継ぎ', cells: ['既定2時間', { title: '間隔や周期と別', detail: '複製の間隔でも KCC の周期でもない' }] },
          { title: '故障 DC の除外', cells: ['連続失敗が2時間を超えると候補から外す', { title: '引継ぎと別の処理', detail: '同じ2時間でも使う状態が違う' }] }
        ] }] },

      { id: '12-replication-topology-32', title: 'KCC の1回の実行の6つの処理', message: 'KCC の1回の実行は、MS-ADTS が定める6つの処理を番号の順に進める',
        blocks: [{ type: 'steps', steps: [
          { title: '１．失敗記録の更新', detail: '失敗変数を最新にする\n2.5.5節' }, { title: '２．サイト内の接続', detail: 'リングと短絡を作る\n2.6節' }, { title: '３．サイト間の接続', detail: 'ISTG の DC と RODC だけ\n3.1節・2.7節' },
          { title: '４．不要な接続の削除', detail: '条件を満たす接続だけ\n2.5.6節' }, { title: '５．複製パートナーへの翻訳', detail: '接続を NC ごとの\n関係に合わせる\n2.5.7節' }, { title: '６．失敗記録の削除', detail: '使われなくなった\n記録を消す' }] }],
        footer: 'KCC の1回の実行（この順に処理する）。サイト間の接続を作る処理は、ISTG の DC と自分のための RODC だけが進める。' },

      { id: '12-replication-topology-48', title: 'KCC が接続を削除する条件', message: 'どれかの条件を欠けば、その接続は残る',
        blocks: [{ type: 'topology', gap: 60, groups: [
          { id: 'in', title: 'サイト内：4つの条件がすべて成り立つときだけ削除する', icon: 'building-2', nodes: [n('i0', 'KCC が作った', '自動生成の接続'), n('i1', '自動整理が有効', 'サイトの設定で\n無効にしていない'), n('i2', '重複で古いほう', '同じ複製元を指す\n別の接続がある'), n('i3', 'RODC 用ではない', 'RODC のための接続\nではない'), n('idel', '削除する', 'KCC が消す', 'trash-2', 'ng')] },
          { id: 'out', title: 'サイト間：2つの条件がどちらも成り立つときだけ削除する', icon: 'network', nodes: [n('o0', 'ISTG の計算が成功', '接続の計算が\n最後まで成立した'), n('o1', '残す集合に入らない', '計算が残すとした\n接続ではない'), n('odel', '削除する', 'ISTG が消す', 'trash-2', 'ng')] }
        ], links: [{ from: 'i0', to: 'i1', label: 'かつ' }, { from: 'i1', to: 'i2', label: 'かつ' }, { from: 'i2', to: 'i3', label: 'かつ' }, { from: 'i3', to: 'idel' }, { from: 'o0', to: 'o1', label: 'かつ' }, { from: 'o1', to: 'odel' }] }],
        footer: '計算が成立しなかったとき：正常だった既存の経路まで消すことはない。', footerStrong: true },

  { id: '12-replication-topology-12', title: '1つの受信接続を NC ごとの複製パートナーに対応付ける', message: '同じ二台の DC でも、1つの接続を使う NC ごとに進捗と結果を記録する',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'cg', title: '受信接続', icon: 'cable', nodes: [n('conn', 'DC-B の受信接続', 'fromServer：DC-A')] },
      { id: 'hg', title: '対応付け', icon: 'git-merge', nodes: [n('hub', 'DC-B で対応付け', '両端の DC が保有する\nNC を確認して\nNC ごとに複製パートナーを\n作る')] },
      { id: 'local', title: 'DC-B が持つ NC ごとの複製パートナー', icon: S, nodes: [n('nc0', '構成 NC', 'DC-A との進捗と結果'), n('nc1', 'ドメイン NC', 'DC-A との進捗と結果'), n('nc2', 'DNS アプリケーション NC', 'DC-A との進捗と結果')] }
    ], links: [{ from: 'conn', to: 'hub', label: '入力', dash: true }, { from: 'hub', to: 'nc0' }, { from: 'hub', to: 'nc1' }, { from: 'hub', to: 'nc2' }] }],
    footer: '説明用の構成例：両方の DC が3つの NC を持つ場合。' },

  { id: '12-replication-topology-02', title: '受信接続の方向と RODC', message: '書き込み可能 DC は双方向に受信し、RODC は通常の変更を取得する側になる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'site', title: '同じサイト', icon: 'building-2', weight: 1.5, nodes: [n('a', 'DC-A', '書き込み可能', S), n('c', 'DC-C', '書き込み可能', S), n('b', 'DC-B', '書き込み可能\nブリッジヘッドにもなる', S), n('ro', 'RODC', '通常の変更は受信のみ', 'shield-check')] },
      { id: 'far', title: '別のサイト', icon: 'building-2', nodes: [n('other', '別サイトの DC', '対象 NC の適格な保有者', S)] }
    ], links: [{ from: 'a', to: 'c', dx: -30 }, { from: 'c', to: 'a', dx: 30 }, { from: 'c', to: 'b', dx: -30 }, { from: 'b', to: 'c', dx: 30 },
      { from: 'a', to: 'b', dx: -side(2, 200, [1.5, 1], 0) }, { from: 'b', to: 'a', dx: side(2, 200, [1.5, 1], 0) },
      { from: 'b', to: 'ro', label: '一方向' }, { from: 'b', to: 'other', dy: -22 }, { from: 'other', to: 'b', dy: 22 }] }],
    footer: '矢印の向き：先端の DC が取得側。枠の中の線はサイト内、枠をまたぐ線はサイト間。' },

  { id: '12-replication-topology-13', title: '同じサイトに重なる複数の NC のリング', message: '構成 NC とドメイン NC では保有者が異なり、GC が受け取る別ドメインのレプリカは部分複製',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'nogc', title: 'GC なし：ドメイン NC ごとに\n完全レプリカの保有者を\nつなぐ', icon: 'refresh-cw', nodes: [n('a1', 'DC A1', 'A のドメイン NC', S), n('a2', 'DC A2', 'A のドメイン NC', S), n('b1', 'DC B1', 'B のドメイン NC', S), n('b2', 'DC B2', 'B のドメイン NC', S)] },
      { id: 'dcs', title: 'A の DC が GC：他ドメインの\n部分レプリカを受け取る\n経路が加わる', icon: 'globe', nodes: [n('dc0', 'ドメイン B の DC', 'B の完全レプリカ', S), n('dc1', 'ドメイン C の DC', 'C の完全レプリカ', S), n('dc2', 'ドメイン D の DC', 'D の完全レプリカ', S)] },
      { id: 'gcg', title: 'A の DC（GC）', icon: 'globe', nodes: [n('gc', 'ドメイン A の GC', 'A の完全レプリカ／\nB・C・D の部分レプリカ', S)] }
    ], links: [{ from: 'a1', to: 'a2', bi: true }, { from: 'b1', to: 'b2', bi: true }, { from: 'dc0', to: 'gc', label: 'B の部分レプリカへ' }, { from: 'dc1', to: 'gc', label: 'C の部分レプリカへ' }, { from: 'dc2', to: 'gc', label: 'D の部分レプリカへ' }] }] },

  { id: '12-replication-topology-46', title: '故障した DC をはさんだリング', message: 'DC2が故障すると、KCC は DC1と DC3をつなぐ接続を足し、DC2への接続も残す',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'l', title: 'ふだん：全 DC がリングに入る', icon: 'refresh-cw', nodes: [n('l1', 'DC1', '', S), n('l2', 'DC2', '', S), n('l3', 'DC3', '', S), n('l4', 'DC4', '', S), n('l5', 'DC5', '', S), n('l6', 'DC6', '', S)] },
      { id: 'r', title: 'DC2が故障：迂回の接続を足す', icon: 'refresh-cw', nodes: [n('r1', 'DC1', '', S), n('r3', 'DC3', '', S), n('r4', 'DC4', '', S), n('r5', 'DC5', '', S), n('r6', 'DC6', '', S)] },
      { id: 'x', title: '故障した DC', icon: 'triangle-alert', nodes: [n('r2', 'DC2', '', S, 'ng')] }
    ], links: [{ from: 'l1', to: 'l2', bi: true }, { from: 'l2', to: 'l3', bi: true }, { from: 'l3', to: 'l4', bi: true }, { from: 'l4', to: 'l5', bi: true }, { from: 'l5', to: 'l6', bi: true }, { from: 'l6', to: 'l1', bi: true, dx: -side(3, 120, [1, 1, 1], 0) },
      { from: 'r1', to: 'r2', dash: true }, { from: 'r2', to: 'r3', dash: true }, { from: 'r1', to: 'r3', label: 'かわりの接続' }, { from: 'r3', to: 'r4', bi: true }, { from: 'r4', to: 'r5', bi: true }, { from: 'r5', to: 'r6', bi: true }, { from: 'r6', to: 'r1', bi: true, dx: -side(3, 120, [1, 1, 1], 1) }] }],
    footer: '故障した DC への通常の接続も残る。通常の関係と代わりの関係の両方を保つので、復帰後も基礎の接続が役割を担える。', footerStrong: true },

  { id: '12-replication-topology-35', title: 'ブリッジヘッドの候補を絞る順序', message: 'サイトの DC から条件に合わない DC を順に除き、残った候補を並べて選ぶ',
    blocks: [{ type: 'compare', panels: [{ title: 'ブリッジヘッドの候補を絞る順序', sub: '線の文は、その段で除く条件を表す', flow: [
      { title: 'サイトの DC すべて', icon: S, label: 'preferred の指定外を除く' },
      { title: '指定した DC（指定がなければすべて）', icon: 'filter', label: '対象 NC を持たない DC を除く' },
      { title: '対象 NC を持つ DC', icon: 'database', label: '失敗が続く DC を除く' },
      { title: '故障が続かない DC（検知が有効なら）', icon: 'shield-check', label: '既定ではランダム順に並べる' },
      { title: '選ばれたブリッジヘッド', icon: 'check', tone: 'ok' }] }] }] },

  { id: '12-replication-topology-36', title: '優先ブリッジヘッド（Preferred Bridgehead）の指定と候補', message: '優先ブリッジヘッドを指定すると、指定した DC の中からだけ選ばれる',
    blocks: [{ type: 'matrix', labelWidth: 140, columns: [{ title: '指定なし', icon: 'server' }, { title: 'DC-C だけを指定', icon: 'server' }, { title: '指定した DC-C が停止', icon: 'server' }], rows: [
      { title: 'DC-A', cells: [{ title: '候補' }, { title: '候補から外れる' }, { title: '健全だが候補外' }] },
      { title: 'DC-B', cells: [{ title: '候補' }, { title: '候補から外れる' }, { title: '健全だが候補外' }] },
      { title: 'DC-C', cells: [{ title: '候補' }, { title: '指定した DC', tone: 'ok' }, { title: '停止', tone: 'ng' }] },
      { title: '結果', cells: [{ title: '三台とも候補', detail: 'ISTG が三台から選ぶ' }, { title: 'bridgeheadTransportList', detail: 'IP トランスポートの DN を入れる' }, { title: '候補がない', detail: 'サイト間の複製が止まる', tone: 'ng' }] }
    ] }],
    footer: '指定した DC が停止すると、ほかの DC が健全でも、そのトランスポートのサイト間の複製は止まる', footerStrong: true },

  { id: '12-replication-topology-37', title: 'サイト間の木の一辺が2つの受信接続になる', message: '木の一辺に当たるブリッジヘッドの組には、向きの違う二本の受信接続ができる',
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'sa', title: 'サイト A', icon: 'building-2', nodes: [n('a1', 'DC-A1', 'ブリッジヘッド', S), n('ca', 'DC-A1の受信接続', 'fromServer：DC-B1\nサイト A の ISTG が作る')] },
      { id: 'sb', title: 'サイト B', icon: 'building-2', nodes: [n('b1', 'DC-B1', 'ブリッジヘッド', S), n('cb', 'DC-B1の受信接続', 'fromServer：DC-A1\nサイト B の ISTG が作る')] }
    ], links: [{ from: 'a1', to: 'b1', label: 'A から B へ', n: 1, dy: -26 }, { from: 'b1', to: 'a1', label: 'B から A へ', n: 2, dy: 26 }, { from: 'b1', to: 'cb', label: '配下', n: 1, dash: true }, { from: 'a1', to: 'ca', label: '配下', n: 2, dash: true }] }],
    footer: '木の一辺が、受信側ごとの二本の接続になる。各接続は、受信側のサイトの ISTG が、受信側の DC の NTDS Settings 配下に作る。同じ番号が、データの向きとその受信接続を結ぶ。', footerStrong: true },

  { id: '12-replication-topology-16', title: 'ハブに DC を追加した後の既存接続と新しい候補', message: 'ハブに DC を足しても既存の健全な接続は配り直されず、新しい DC は候補になる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'br1', title: '西の支店', icon: 'building-2', nodes: [n('b1', '西の支店の DC', '変更を提供', S)] },
      { id: 'hub', title: 'ハブ', icon: 'network', nodes: [n('h1', '既存のハブ DC', '受信接続を再利用', S), n('h2', '追加したハブ DC', '対象 NC を持てば候補', S)] },
      { id: 'br2', title: '追加した支店', icon: 'building-2', nodes: [n('b2', '追加した支店の DC', '新しい接続が必要', S)] }
    ], links: [{ from: 'b1', to: 'h1', label: '既存の接続は残る' }, { from: 'b2', to: 'h2', label: '選ばれた場合の接続', dash: true }] }],
    footer: '書き込み可能 DC の説明用の例。RODC が使う受信接続の再分散は別の条件で行われる（2.7.7節）。' },

  { id: '12-replication-topology-38', title: 'RODC との通信：複製は一方向、要求は逆向き', message: '複製は書き込み可能 DC から RODC への一方向で、要求は別の仕組みで逆向きに向かう',
    blocks: [{ type: 'topology', gap: 270, groups: [
      { id: 'hub', title: 'ハブ', icon: 'network', nodes: [n('w', '書き込み可能 DC', '', S)] },
      { id: 'br', title: '支店', icon: 'building-2', nodes: [n('r', 'RODC', '', 'shield-check')] }
    ], links: [{ from: 'w', to: 'r', label: '複製（一方向）', dy: -26 }, { from: 'r', to: 'w', label: '要求：複製とは別の仕組み', dash: true, dy: 26 }] },
      { type: 'grid', groups: [{ title: '複製以外の要求', cols: 3, rowHeight: 80, items: [{ name: '秘密情報のキャッシュを求める', icon: 'key-round' }, { name: '認証を転送する', icon: 'shield-check' }, { name: 'DNS への書き込みを転送する', icon: 'globe' }] }] }],
    footer: 'トポロジー図の一方向の矢印は、複製の向きだけを表す。二台の間のすべての通信が一方向だという意味ではない。', footerStrong: true },

  { id: '12-replication-topology-39', title: '新しい支店を加えたときの流れ', message: '構成の作成から通常の差分の交換まで、7つの段階が順に進む',
    blocks: [{ type: 'steps', steps: [
      { title: '１．構成の作成', detail: 'サイト、サーバー\nサイトリンクなど' }, { title: '２．構成 NC の複製', detail: '各 DC へ届く\n（通常の複製）' }, { title: '３．ISTG の計算', detail: '辺とブリッジヘッドを\n選んで接続を作る' }, { title: '４．接続の翻訳', detail: '両端の DC で\nNC ごとの複製パートナーへ' },
      { title: '５．窓が開く', detail: '接続の機会が来る\n（スケジュール）' }, { title: '６．初期の取得', detail: 'NC の全体を取り込む\n（初期同期）' }, { title: '７．通常の差分', detail: '小さな変更だけを\n交換する' }] }],
    footer: '見積もりは分ける：KCC の実行時間と初期の取得の時間は別。KCC の実行が終わっても、初期の取得は続く。' },

  { id: '12-replication-topology-19', title: '接続を開始する向きと変更が届く向き', message: '複製の RPC は取得側が開始し、変更データは提供側から取得側へ戻る',
    blocks: [{ type: 'topology', gap: 270, groups: [
      { id: 'rb', title: '取得側 DC-B', icon: S, nodes: [n('b0', '接続して要求する', '対象 NC の変更を要求'), n('b1', '変更を適用する', '受け取った変更を\n書き込む')] },
      { id: 'ra', title: '提供側 DC-A', icon: S, nodes: [n('a0', '変更を選ぶ', '要求された変更を\n洗い出す'), n('a1', '変更を返す', '変更データを応答')] }
    ], links: [{ from: 'b0', to: 'a0', label: 'RPC の要求：接続を始める', n: 1 }, { from: 'a1', to: 'b1', label: 'RPC の応答：変更データ', n: 2 }, { from: 'b0', to: 'b1' }, { from: 'a0', to: 'a1' }] }],
    footer: '受信接続オブジェクトは DC-B 側。データの向きだけでは、どちらの DC が TCP 接続を始めるかを判断できない。', footerStrong: true },

  { id: '12-replication-topology-49', title: 'サイトリンクの options が接続の options になる', message: 'サイトリンクの options を1にすると、接続の options が0x5から0xD に変わる',
    blocks: [{ type: 'topology', gap: 80, groups: [
      { id: 'b', title: '変更前：サイトリンクの options は空', icon: 'history', nodes: [n('lb', 'サイトリンク', 'options：空'), n('cb', 'サイト間の接続の options：0x5', '0x1 IS_GENERATED\n0x4 OVERRIDE_NOTIFY_DEFAULT')] },
      { id: 'a', title: '変更後：サイトリンクの options を1にする\n（変更通知を有効にする）', icon: 'refresh-cw', nodes: [n('la', 'サイトリンク', 'options：1'), n('ca', 'サイト間の接続の options：0xD', '0x1 IS_GENERATED\n0x4 OVERRIDE_NOTIFY_DEFAULT\n0x8 USE_NOTIFY（通知を使う）が加わる', undefined, 'acc')] }
    ], links: [{ from: 'lb', to: 'cb', label: 'KCC が翻訳' }, { from: 'la', to: 'ca', label: 'KCC が翻訳' }] }],
    footer: '両サイトの KCC が計算し直した後に変わる。リンクと接続の options は別の属性で、ビットの意味も違う。' },

  { id: '12-replication-topology-40', title: '複製の相手に届くまでの4つの段階', message: '手前の段階が失敗すると後ろの段階には進めず、止まる主な原因も段階ごとに違う',
    blocks: [{ type: 'topology', gap: 50, groups: [
      { id: 'h0', title: '１．名前からアドレス', icon: 'globe', nodes: [n('h0t', '名前を引く', 'DSA GUID の名前の\nCNAME をたどり\nA/AAAA を引く'), n('h0b', '止まる原因', 'DNS の登録、キャッシュ\nDNS 用 NC の複製の遅れ', undefined, 'ng')] },
      { id: 'h1', title: '２．エンドポイント', icon: 'plug', nodes: [n('h1t', '接続先を決める', 'TCP 135で\nエンドポイントを調べ\n動的ポートへ接続'), n('h1b', '止まる原因', 'ルーティング\nファイアウォール\n135と動的ポート', undefined, 'ng')] },
      { id: 'h2', title: '３．RPC のバインド', icon: 'key-round', nodes: [n('h2t', '相手を認証する', 'Kerberos で認証し\n暗号化して通信する'), n('h2b', '止まる原因', 'SPN と認証\n時刻のずれ', undefined, 'ng')] },
      { id: 'h3', title: '４．NC の要求', icon: 'download', nodes: [n('h3t', '変更を求める', '対象 NC の変更を\n取得側が要求する'), n('h3b', '止まる原因', '相手が NC を\nまだ持たない', undefined, 'ng')] }
    ], links: [{ from: 'h0t', to: 'h0b', dash: true }, { from: 'h1t', to: 'h1b', dash: true }, { from: 'h2t', to: 'h2b', dash: true }, { from: 'h3t', to: 'h3b', dash: true }, { from: 'h0t', to: 'h1t' }, { from: 'h1t', to: 'h2t' }, { from: 'h2t', to: 'h3t' }] }],
    footer: '手前の段階が失敗すると、後ろの段階には進めない。後ろの段階の結果だけを見ても、どこで止まったかは分からない。', footerStrong: true },

  { id: '12-replication-topology-41', title: '複製が届かない障害の3つの種類', message: '障害は、グラフを作れない、接続できない、適用できないの3つに分かれる',
    blocks: [{ type: 'matrix', labelWidth: 150, columns: [{ title: '候補のグラフを作れない', icon: 'route' }, { title: 'グラフはあるが接続できない', icon: 'unplug' }, { title: '交換後に適用できない', icon: 'database' }], rows: [
      { title: '原因', cells: [{ title: 'サイトリンクの未構成' }, { title: 'DNS と名前解決' }, { title: '長期の断絶' }] },
      { title: '', cells: [{ title: 'NC 保有者の孤立' }, { title: 'IP 経路とファイアウォール' }, { title: '残留オブジェクト' }] },
      { title: '', cells: [{ title: '共通の利用窓がない' }, { title: 'RPC エンドポイントと認証' }, { title: '世代の不整合' }] },
      { title: '', cells: [{ title: '候補の制限' }, { title: '時刻のずれ' }, '―'] },
      { title: 'KCC の迂回', cells: [{ title: '迂回できない', detail: '管理者がサイトリンク・\n候補・配置を直す', tone: 'ng' }, { title: '一部は迂回できる', detail: '代替の DC や経路に\n届けば接続を作り直す', tone: 'warn' }, { title: '迂回できない', detail: '保護が働いた結果。\n別の経路でも同じ', tone: 'ng' }] }
    ] }],
    footer: 'KCC が代わりの接続で和らげられるのは、中央の種類のうち、代替の DC や経路に届く場合だけ' },

  { id: '12-replication-topology-17', title: '中間サイトの停止と代替接続の成立条件', message: '中間サイトを使えなくても、4つの条件がそろわなければ迂回できない',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'p0', title: '正常時：B も対象 NC を持つ（説明用の数値）', icon: 'building-2', nodes: [n('n0', 'サイト A', '対象 NC を保持', 'building-2'), n('n1', 'サイト B', '受信し、保存して提供', 'building-2'), n('n2', 'サイト C', '対象 NC を保持', 'building-2')] },
      { id: 'p1', title: 'B の適格な DC がすべて停止：代替の接続が成り立つ条件', icon: 'building-2', nodes: [n('x0', 'サイト A', '代替の提供元候補', 'building-2'), n('x1', 'サイト C', '代替の取得側候補', 'building-2')] }
    ], links: [{ from: 'n0', to: 'n1', label: 'コスト50' }, { from: 'n1', to: 'n2', label: 'コスト50' }, { from: 'x0', to: 'x1', label: 'コスト200：代替の候補', dash: true }] },
      { type: 'grid', groups: [{ title: '代替の接続が成り立つ4つの条件', cols: 4, rowHeight: 120, items: [
        { name: '通信できる', detail: 'A と C の間で\nRPC が届く', icon: 'plug' }, { name: '対象 NC の保有者', detail: '両側のサイトに\nいる', icon: 'database' },
        { name: '利用できる時間帯', detail: '2つの窓が\n重なる', icon: 'calendar-clock' }, { name: '候補の制限', detail: 'preferred などで\n除かれない', icon: 'filter' }] }] }] },

  { id: '12-replication-topology-42', title: '5つのサイトの設計例', message: '中央 H に支店 N と S、予備集約 J、独立部門 R がつながる。線の注記はコストと開く時間帯',
    blocks: [{ type: 'topology', gap: 280, groups: [
      { id: 'br', title: '支店', icon: 'building-2', nodes: [n('sn', '支店 N', '同じドメインの\nDC', S), n('ss', '支店 S', '同じドメインの\nDC', S)] },
      { id: 'hq', title: '中央', icon: 'building-2', nodes: [n('sh', '中央 H', '両ドメインの\n完全複製', S)] },
      { id: 'ot', title: '予備集約と独立部門', icon: 'building-2', weight: 1.4, nodes: [n('sj', '予備集約 J', 'GC のみ\n（部分複製）', S), n('sr', '独立部門 R', '別ドメインの\nDC', S)] }
    ], links: [{ from: 'sn', to: 'sh', label: 'コスト50 常時' }, { from: 'sh', to: 'ss', label: 'コスト80 夜間だけ' }, { from: 'sh', to: 'sj', label: 'コスト20 常時' }, { from: 'sj', to: 'sr', label: 'コスト40 常時' }] }],
    footer: 'J は R の完全なデータの提供元にならない。J は GC の部分複製だけを持つ。R と H の間で RPC が届く必要がある。', footerStrong: true },

  { id: '12-replication-topology-33', title: 'ISTG の引継ぎの順序', message: '現在の ISTG からの証拠が引継ぎ時間より古くなると、GUID 順で次の DC が担当になる',
    blocks: [{ type: 'topology', gap: 290, groups: [
      { id: 'at', title: 'サイトの設定', icon: 'settings', nodes: [n('attr', 'NTDS Site Settings', 'interSiteTopologyGenerator が\nISTG の DC を指す')] },
      { id: 'dcs', title: 'サイトの DC', icon: 'building-2', nodes: [n('da', 'DC-A', '現在の ISTG', S), n('db', 'DC-B', 'GUID 順で次の DC', S), n('dc', 'DC-C', 'その次の DC', S)] }
    ], links: [{ from: 'attr', to: 'da', label: '今の指し先', dash: true }, { from: 'db', to: 'attr', label: '自分に書き換える' }, { from: 'da', to: 'db', label: '2時間超', dash: true }, { from: 'db', to: 'dc', label: 'さらに2時間', dash: true }] },
      { type: 'grid', groups: [{ title: '引継ぎの判断と例外', cols: 2, rowHeight: 140, items: [
        { name: '引継ぎの判断に使う証拠', detail: '構成 NC の UTD ベクトルから、現在の ISTG の\n項目を読む。最後の同期成功の時刻と\n現在の時刻の差を、引継ぎ時間と比べる。', icon: 'history' },
        { name: '例外：RODC', detail: 'RODC の KCC は、\n自分自身のために\nISTG として働く', icon: 'shield-check' }] }] }] },

  { id: '12-replication-topology-34', title: 'ISTG がサイト間の接続を計算する流れ', message: 'ISTG は NC ごとにグラフと木を作り、ブリッジヘッドの接続を作る',
    blocks: [{ type: 'steps', steps: [
      { title: '１．NC を選ぶ', detail: 'crossRef を列挙し\n有効な NC だけ使う\n3.1.3節' }, { title: '２．サイトグラフ', detail: 'サイトが頂点\nsiteLink が辺\n3.1.4節' }, { title: '３．最短経路', detail: 'Dijkstra 法で\n保有者間の内部辺を作る\n3.1.5節' },
      { title: '４．最小全域木', detail: 'Kruskal 法で内部辺から\n木を選ぶ\n3.1.7節' }, { title: '５．接続を作る', detail: 'ブリッジヘッドを選び\n受信側に置く\n2.7節' }, { title: '６．残す接続', detail: 'keepConnections を\n削除の処理へ渡す\n2.5.6節' }] }],
    footer: 'NC ごとに繰り返す処理は２～５。残す接続の集合は、不要な接続を削除する処理へ渡される。' },

  { id: '12-replication-topology-47', title: '2つのリンクを1つの内部辺に集約する', message: 'コストは足し、間隔は大きい側にし、スケジュールは共通部分にする',
    blocks: [{ type: 'matrix', labelWidth: 220, columns: [{ title: 'リンク L1' }, { title: 'リンク L2' }, { title: '集約した経路', tone: 'acc' }], rows: [
      { title: 'コスト\n足し算する', cells: ['30', '70', { title: '100', tone: 'acc' }] },
      { title: '間隔\n大きい側を使う', cells: ['30分', '60分', { title: '60分', tone: 'acc' }] },
      { title: 'スケジュール\n共通部分を使う', cells: ['00:00～03:00', '02:00～05:00', { title: '02:00～03:00', tone: 'acc' }] }
    ] }],
    footer: 'オプションの集約：ビットごとの AND で集約する。一方のリンクだけが持つ条件は、経路全体には付かない。\n共通の時間帯がないとき：両端を直接結ぶ集約の辺は使えない。中間に保存する DC がある構成は、別のグラフの話である。' },

  { id: '12-replication-topology-15', title: 'サイトリンクの候補と NC をつなぐ全域木', message: '四サイトを総コスト40の三辺でつなぐ。設定したリンクがすべて複製接続になるわけではない',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'cand', title: '候補：コストの低い順に検討する', icon: 'list-checks', nodes: [n('k0', 'A–B：コスト10', '採用する', undefined, 'ok'), n('k1', 'C–D：コスト10', '採用する', undefined, 'ok'), n('k2', 'B–C：コスト20', '採用する', undefined, 'ok'), n('k3', 'B–D：コスト50', '輪ができるので採用しない'), n('k4', 'A–D：コスト90', '輪ができるので採用しない')] },
      { id: 'tree', title: '選んだ三辺：全サイトを総コスト40でつなぐ', icon: 'network', nodes: [n('sA', 'サイト A', '完全保有者', 'building-2'), n('sB', 'サイト B', '完全保有者', 'building-2'), n('sC', 'サイト C', '完全保有者', 'building-2'), n('sD', 'サイト D', '完全保有者', 'building-2')] }
    ], links: [{ from: 'sA', to: 'sB', label: '10' }, { from: 'sB', to: 'sC', label: '20' }, { from: 'sC', to: 'sD', label: '10' }] }],
    footer: '線はサイト間の選択結果。実際の接続を作るときは、両端の DC と NC の条件を評価する。' },

  { id: '12-replication-topology-18', title: '旧 OS におけるハブのブリッジヘッド選択', message: 'Windows 2000 相当ではハブの 1 台に接続が集まり、Windows Server 2003 では新規接続が分散される',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'old', title: 'Windows 2000 相当の動作', icon: 'building-2', nodes: [n('ob0', '支店1の DC', '', S), n('ob1', '支店2の DC', '', S), n('ob2', '支店3の DC', '', S)] },
      { id: 'oh', title: 'ハブ', icon: 'network', nodes: [n('oh', 'ハブの\n選ばれた1台', 'NC とトランスポート\nごとに選ぶ', S)] }
    ], links: [{ from: 'ob0', to: 'oh' }, { from: 'ob1', to: 'oh', label: '1台に集まる' }, { from: 'ob2', to: 'oh' }] },
      { type: 'topology', gap: 200, groups: [
      { id: 'new', title: 'Windows Server 2003 の新規接続の分散', icon: 'building-2', nodes: [n('nb0', '支店1の DC', '', S), n('nb1', '支店2の DC', '', S), n('nb2', '支店3の DC', '', S)] },
      { id: 'nh', title: 'ハブ', icon: 'network', nodes: [n('nh0', 'ハブの DC1', '', S), n('nh1', 'ハブの DC2', '', S), n('nh2', 'ハブの DC3', '', S)] }
    ], links: [{ from: 'nb0', to: 'nh0' }, { from: 'nb1', to: 'nh1', label: '新規接続を分散' }, { from: 'nb2', to: 'nh2' }] }],
    footer: 'Windows Server 2025の構成指針ではない。現行の候補選択と RODC の扱いは2.7節で説明する。', footerStrong: true },

  { id: '12-replication-topology-14', title: 'リングに短絡接続を加える理由', message: 'リングの両方向をたどる距離が長いとき、短絡接続を使えば変更が通る中継点を減らせる',
    blocks: [{ type: 'topology', gap: 80, groups: [
      { id: 'l', title: 'リングだけ：DC1 の変更が DC5 へ届くまで', icon: 'refresh-cw', nodes: [1,2,3,4,5,6,7,8].map(i => n('l' + i, 'DC' + i, '', S)) },
      { id: 'r', title: '短絡接続を加えた場合', icon: 'zap', nodes: [1,2,3,4,5,6,7,8].map(i => n('r' + i, 'DC' + i, i === 1 ? '短絡の接続先：DC5' : i === 5 ? '短絡の接続元：DC1' : '', S)) }
    ], links: [{ from: 'l1', to: 'l2', n: 1 }, { from: 'l2', to: 'l3', n: 2 }, { from: 'l3', to: 'l4', n: 3 }, { from: 'l4', to: 'l5', n: 4 }, { from: 'l5', to: 'l6', bi: true }, { from: 'l6', to: 'l7', bi: true }, { from: 'l7', to: 'l8', bi: true }, { from: 'l8', to: 'l1', bi: true, dx: -side(2, 80, [1, 1], 0) },
      { from: 'r1', to: 'r2', bi: true }, { from: 'r2', to: 'r3', bi: true }, { from: 'r3', to: 'r4', bi: true }, { from: 'r4', to: 'r5', bi: true }, { from: 'r5', to: 'r6', bi: true }, { from: 'r6', to: 'r7', bi: true }, { from: 'r7', to: 'r8', bi: true }, { from: 'r8', to: 'r1', bi: true, dx: -side(2, 80, [1, 1], 1) }, { from: 'r1', to: 'r5', dx: side(2, 80, [1, 1], 1) }] }],
    footer: '矢印は変更の向きを表す。短絡の相手は、NC の保有関係と既存の接続で変わる。' + '\n説明用の簡略図で、短絡は DC1 と DC5 の1本だけを描いている。' },
];