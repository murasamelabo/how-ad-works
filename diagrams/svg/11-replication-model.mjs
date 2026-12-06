// 第11章 複製モデルの図（svgfig の型による定義）。中身は diagrams/src/11-replication-model.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '11-replication-model-41', title: '変更が DC から DC へ伝わる流れ', message: 'DC-A の変更は DC-B が要求して取得し、DC-B が保存して DC-C へ渡す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'a', title: 'DC-A：変更の発生元', icon: S }, { id: 'b', title: 'DC-B：中継する DC', icon: S }, { id: 'c', title: 'DC-C：取得する DC', icon: S }],
      steps: [
        { id: 'a0', lane: 'a', row: 0, title: '変更を確定する' },
        { id: 'a1', lane: 'a', row: 1, title: '相手に通知する' }, { id: 'b1', lane: 'b', row: 1, title: '通知を受ける' },
        { id: 'a2', lane: 'a', row: 2, title: '差分を返す' }, { id: 'b2', lane: 'b', row: 2, title: '変更を要求する' },
        { id: 'b3', lane: 'b', row: 3, title: '保存して通知する' }, { id: 'c3', lane: 'c', row: 3, title: '通知を受ける' },
        { id: 'b4', lane: 'b', row: 4, title: '差分を返す' }, { id: 'c4', lane: 'c', row: 4, title: '変更を要求する' }],
      links: [
        { from: 'a0', to: 'a1' }, { from: 'a1', to: 'a2' }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }, { from: 'b3', to: 'b4' }, { from: 'c3', to: 'c4' },
        { from: 'a1', to: 'b1', label: '通知', n: '1' },
        { from: 'b2', to: 'a2', label: '要求', n: '2', dy: -14 }, { from: 'a2', to: 'b2', label: '値とメタデータ', n: '3', dy: 14 },
        { from: 'b3', to: 'c3', label: '通知', n: '4' },
        { from: 'c4', to: 'b4', label: '要求', n: '5', dy: -14 }, { from: 'b4', to: 'c4', label: '値とメタデータ', n: '6', dy: 14 }] }],
    footer: 'やり取りするのは属性の現在の値と、差分の判定に使うメタデータである' },

  { id: '11-replication-model-38', title: '複製モデルの全体像', message: '取得側が記録を渡して要求し、提供元は未知の変更だけを返し、取得側がスタンプを比べて適用する',
    blocks: [{ type: 'topology', gap: 300, groups: [
      { id: 'pv', title: '提供元の DC', icon: S, nodes: [
        { id: 'chg', title: '属性ごとのスタンプ', detail: '発生元の invocation ID と USN\nバージョン、発生元時刻', icon: 'tag' },
        { id: 'sel', title: '送る変更を選ぶ', detail: 'High-watermark より後の変更から\nUTD ベクトルで既知の分を除く', icon: 'list-checks' },
        { id: 'ret', title: '変更を返す', detail: '属性とリンク値を返す\n多いときは分割する', icon: 'send' }] },
      { id: 'rq', title: '取得側の DC', icon: S, nodes: [
        { id: 'trg', title: '複製を始める', detail: 'サイト内：通知とスケジュール\nサイト間：スケジュール', icon: 'clock' },
        { id: 'rec', title: '受け取った範囲の記録', detail: 'High-watermark：提供元ごと\nUTD ベクトル：発生元ごと', icon: 'database' },
        { id: 'cmp', title: 'スタンプを比べて適用する', detail: 'どの DC でも同じ値を残す\n適用した分を記録に残す', icon: 'circle-check' }] }
    ], links: [
      { from: 'chg', to: 'trg', label: '1 通知' }, { from: 'rec', to: 'sel', label: '2 要求' }, { from: 'ret', to: 'cmp', label: '3 応答' },
      { from: 'chg', to: 'sel' }, { from: 'sel', to: 'ret' }, { from: 'trg', to: 'rec' }, { from: 'cmp', to: 'rec' }] }],
    footer: '番号は処理の順である' },

  { id: '11-replication-model-11', title: 'ディレクトリの複製と SYSVOL の複製の境界', message: 'GPO のオブジェクトは AD DS の複製に、ファイルは DFSR の複製に従う',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gd', title: 'ディレクトリ\n（AD DS の複製）', icon: 'database', nodes: [
        { id: 'gpc', title: 'グループポリシー\nコンテナー', detail: 'NC に格納されたオブジェクト', icon: 'database' },
        { id: 'adm', title: 'AD DS の複製モデル', detail: 'USN・UTD ベクトル・\ninvocation ID で追う', icon: 'refresh-cw' }] },
      { id: 'go', title: 'GPO', icon: 'file-text', nodes: [
        { id: 'gpo', title: 'GPO', detail: 'ディレクトリのオブジェクトと、\nSYSVOL のファイルの\n2つでできている', icon: 'file-text' }] },
      { id: 'gs', title: 'SYSVOL\n（DFSR の複製）', icon: 'folder-tree', nodes: [
        { id: 'gpt', title: 'グループポリシー\nテンプレート', detail: 'SYSVOL にあるポリシーファイル\nとスクリプト', icon: 'file-text' },
        { id: 'dfs', title: 'DFSR のファイル複製', detail: '独自のデータベースで\n変更を追う', icon: 'refresh-cw' }] }
    ], links: [{ from: 'gpo', to: 'gpc', label: 'ディレクトリ部分', dash: true }, { from: 'gpo', to: 'gpt', label: 'ファイル部分', dash: true }, { from: 'gpc', to: 'adm' }, { from: 'gpt', to: 'dfs' }] }] },

  { id: '11-replication-model-07', title: '書き込み直後の読み取りとアクセストークン', message: '複製が届いても既存のアクセストークンは作り直されず、再ログオンで初めて権限に反映される',
    blocks: [{ type: 'timeline', labelWidth: 290, phases: ['① 書き込んだ直後', '② 複製が届いた後', '③ 再ログオンした後'], phaseLinks: ['', ''], rows: [
      { title: 'DC-A：\n書き込みを受けた DC', icon: S, spans: [
        { cols: 3, title: '所属あり', detail: 'DC-A で追加が確定した。複製が届いた後も、再ログオンした後も、DC-A の状態は変わらない', tone: 'ok' }] },
      { title: 'DC-B：\n直後に検索を受ける DC', icon: S, spans: [
        { cols: 1, title: '旧状態を返す', detail: '変更がまだ届いていない', tone: 'warn', label: '複製' },
        { cols: 2, title: '新状態を返す', detail: '複製で変更が届いた\nディレクトリは収束済み', tone: 'ok' }] },
      { title: '利用者の\nアクセストークン', icon: 'key-round', spans: [
        { cols: 2, title: '旧所属のまま', detail: '以前のログオンで作られ、複製後も作り直されない', tone: 'ng', label: '再ログオン' },
        { cols: 1, title: '新所属を含む', detail: '再ログオンで作り直された', tone: 'ok' }] }
    ] }],
    footer: 'DC-A で確定した所属の追加は、直後に DC-B を検索しても見えない' },

  { id: '11-replication-model-24', title: '1つの複製関係が現れる3か所', message: '複製関係は接続オブジェクト、取得側の repsFrom、提供元の repsTo の 3か所に現れる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'cfg', title: '構成 NC\n（全 DC に複製される）', icon: 'settings', nodes: [
        { id: 'nts', title: '提供元の\nNTDS Settings', detail: '提供元の DC を表すオブジェクト', icon: S },
        { id: 'conn', title: '接続オブジェクト', detail: '取得側の DC の\nNTDS Settings の下に置く\nfromServer が提供元を指す', icon: 'link' }] },
      { id: 'gq', title: '取得側の DC', icon: S, nodes: [
        { id: 'rf', title: 'repsFrom', detail: 'NC ごとに持つ\n提供元と、どこまで取得したか', icon: 'database' }] },
      { id: 'gp', title: '提供元の DC', icon: S, nodes: [
        { id: 'rt', title: 'repsTo', detail: 'NC ごとに持つ\n通知の宛先と結果', icon: 'database' }] }
    ], links: [{ from: 'conn', to: 'nts', label: 'fromServer', dash: true }, { from: 'conn', to: 'rf', label: 'KCC が作る' }, { from: 'rt', to: 'rf', label: '変更データ', dy: -14 }, { from: 'rf', to: 'rt', label: '要求', dy: 14 }] }],
    footer: '3つは同じ関係を別の側から表す。接続オブジェクトは構成 NC、repsFrom は取得側、repsTo は提供元にある。互いに重複した入力ではない', footerStrong: true },

  { id: '11-replication-model-04', title: '通知・変更の要求・取得後の適用', message: '通知はデータを運ばず、取得側が逆向きに要求し、提供元が差分を返して適用する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'pv', title: '提供元の DC', icon: S }, { id: 'rq', title: '取得側の DC', icon: S }],
      steps: [
        { id: 'p0', lane: 'pv', row: 0, title: '変更を通知する', detail: 'repsTo の宛先へ知らせる\nデータはまだ送らない' },
        { id: 'q0', lane: 'rq', row: 0, title: '通知を受ける', detail: '提供元へ戻って\n差分を要求する' },
        { id: 'q1', lane: 'rq', row: 1, title: '変更を要求する', detail: '対象の NC と進捗を渡す\n（High-watermark・UTD ベクトル）' },
        { id: 'p1', lane: 'pv', row: 1, title: '差分を選ぶ', detail: '取得側がまだ知らない\n変更だけを残す' },
        { id: 'p2', lane: 'pv', row: 2, title: '変更を返す', detail: '選んだ差分を応答に載せる\n大きいときは分けて返す' },
        { id: 'q2', lane: 'rq', row: 2, title: '適用して保存する', detail: 'スタンプを比べて採用し\n進捗を保存する' }],
      links: [
        { from: 'p0', to: 'q0', label: '通知', n: '1' }, { from: 'q1', to: 'p1', label: '要求', n: '2' }, { from: 'p2', to: 'q2', label: '応答', n: '3' },
        { from: 'p0', to: 'p1' }, { from: 'p1', to: 'p2' }, { from: 'q0', to: 'q1' }, { from: 'q1', to: 'q2' }] }] },

  { id: '11-replication-model-34', title: '通知を送るまでの待ち時間', message: '通常は最初の相手に 15秒待ち、次からは 3秒ずつ待つ。緊急複製は待たずに通知する',
    blocks: [{ type: 'timeline', labelWidth: 250, ticks: [[0, '0秒'], [15, '15秒'], [18, '18秒'], [21, '21秒']], min: 0, max: 24, rows: [
      { title: '通常の変更：\n通知の前に待つ', icon: 'clock', points: [
        { at: 0, title: '通常の変更', detail: 'NC で起きた更新', label: '15秒待つ' },
        { at: 15, title: '相手1へ通知', detail: '最初の相手', label: '3秒待つ' },
        { at: 18, title: '相手2へ通知', detail: '次の相手', label: '3秒待つ' },
        { at: 21, title: '相手3へ通知', detail: '次の相手' }] },
      { title: '緊急複製の対象：\n待たずに通知する', icon: 'send', points: [
        { at: 0, title: '緊急の変更', detail: 'lockoutTime など\n相手1・2・3へすぐ通知する', tone: 'ok' }] }
    ] }],
    footer: '緊急複製が省くのは待ち時間だけ。届かない相手には届かない。\nサイト間の複製では、緊急の変更もサイトリンクのスケジュールに従って取得する', footerStrong: true },

  { id: '11-replication-model-25', title: 'パスワードの変更と PDC エミュレーター', message: '変更を受け付けた DC は Netlogon ですぐ PDC エミュレーターへ送り、他の DC は失敗の前に問い合わせる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ac', title: '受け付けた DC', icon: S }, { id: 'pd', title: 'PDC エミュレーター', icon: 'key-round' }, { id: 'ot', title: '別の DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'ac', row: 0, title: '変更を受け付ける', detail: 'パスワードの変更を\n確定する' },
        { id: 'p0', lane: 'pd', row: 0, title: '変更を受け取る', detail: '通常の複製を待たずに\n受け取る' },
        { id: 'o1', lane: 'ot', row: 1, title: '認証を受ける', detail: '変更が未着のとき\n失敗の前に問い合わせる' },
        { id: 'p1', lane: 'pd', row: 1, title: '問い合わせに答える', detail: 'PDC で正しいと\n確認できたら返す' }],
      links: [{ from: 'c0', to: 'p0', label: 'Netlogon', n: '1' }, { from: 'o1', to: 'p1', label: '問い合わせ', n: '2', dy: -14 }, { from: 'p1', to: 'o1', label: '確認できた', n: '3', dy: 14 }] }],
    footer: '通常の複製は別に続く。パスワードの値そのものは、受け付けた DC と PDC エミュレーターの両方から通常の複製で広がる' },

  { id: '11-replication-model-03', title: '発生元更新と複製更新', message: '複製更新でも発生元のスタンプは変わらず、ローカル USN だけが新しく付く',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'org', title: '発生元更新：\nその DC で変更を作る', icon: 'user', nodes: [
        { id: 'cl', title: 'LDAP クライアント', detail: 'オブジェクトを更新する', icon: 'monitor' },
        { id: 'wdc', title: '書き込み可能 DC', detail: '発生元として保存する', icon: S },
        { id: 'st1', title: 'スタンプを新しく作る', detail: 'バージョン・発生元時刻\n発生元 invocation ID・発生元 USN', icon: 'tag' },
        { id: 'lu1', title: 'ローカル USN を付ける', detail: 'この DC の更新の通し番号', icon: 'hash' }] },
      { id: 'rep', title: '複製更新：\nほかの DC の変更を取り込む', icon: 'refresh-cw', nodes: [
        { id: 'src', title: '提供元の DC', detail: '要求に対して変更を返す', icon: S },
        { id: 'dst', title: '取得側の DC', detail: 'DB に変更を適用する', icon: S },
        { id: 'st2', title: '発生元のスタンプを保つ', detail: '提供元から届いたままの値', icon: 'tag' },
        { id: 'lu2', title: 'ローカル USN を新しく付ける', detail: '取得側の DC の更新の通し番号', icon: 'hash' }] }
    ], links: [
      { from: 'cl', to: 'wdc', label: '1 更新要求' }, { from: 'wdc', to: 'st1' }, { from: 'st1', to: 'lu1' },
      { from: 'src', to: 'dst', label: '1 変更データ' }, { from: 'dst', to: 'st2' }, { from: 'st2', to: 'lu2' }] }] },

  { id: '11-replication-model-06', title: '2台の DC で追う発生元とローカル USN', message: '発生元の組とバージョンは受信しても変わらず、ローカル USN は DC ごとに別に付く',
    blocks: [{ type: 'lanes', lanes: [{ id: 'la', title: 'DC-A', icon: S }, { id: 'lb', title: 'DC-B', icon: S }],
      steps: [
        { id: 'a0', lane: 'la', row: 0, title: 'A で作成', detail: '発生元 A:101・バージョン1\nローカル USN 101' },
        { id: 'b0', lane: 'lb', row: 0, title: 'B で受信', detail: '発生元 A:101・バージョン1\nローカル USN 47' },
        { id: 'b1', lane: 'lb', row: 1, title: 'B で更新', detail: '発生元 B:48・バージョン2\nローカル USN 48' },
        { id: 'a1', lane: 'la', row: 1, title: 'A で受信', detail: '発生元 B:48・バージョン2\nローカル USN 102' }],
      links: [{ from: 'a0', to: 'b0', label: '複製', n: '1' }, { from: 'b1', to: 'a1', label: '複製', n: '2' }, { from: 'a0', to: 'a1' }, { from: 'b0', to: 'b1' }] }],
    footer: '発生元の記録（DC と発生元 USN）とバージョンは複製先でも保たれ、ローカル USN だけが DC ごとに進む。数値は説明用の例', footerStrong: true },

  { id: '11-replication-model-14', title: '送る変更を絞り込む3段階', message: '提供元は High-watermark、UTD ベクトル、部分属性セットの順に候補を絞る',
    blocks: [{ type: 'steps', numbered: false, steps: [
      { title: '① High-watermark', detail: '前回取得した位置より後の\n更新だけ残す' },
      { title: '② UTD ベクトル', detail: '取得側が既に知る\n発生元の変更を除く' },
      { title: '③ 部分属性セット', detail: 'GC の部分レプリカにない\n属性を除く' },
      { title: '送る変更', detail: '取得側が受け取る\n応答に入る', tone: 'ok' }],
      responsesTitle: '各段階で除かれるもの',
      responses: [
        { title: '除く：取得済みの範囲', detail: 'B のローカル列の古い範囲', tone: 'ng' },
        { title: '除く：既に知っている変更', detail: 'A 由来で C が別経路で\n受け取った分', tone: 'ng' },
        { title: '除く：範囲外の属性', detail: 'GC の部分属性セットにない属性', tone: 'ng' },
        null] }],
    footer: '取得側 C が B から取得するとき。片方だけでは重複を防げない：①で調べる範囲を絞り、②で送らずに済む変更を決める', footerStrong: true },

  { id: '11-replication-model-15', title: '輪になった経路でも同じ変更を送り直さない', message: 'C の UTD ベクトルが既知を示すので、B からの同じ変更は送られず、経路が輪でも循環しない',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ga', title: '変更の発生元', icon: S, nodes: [{ id: 'A', title: 'DC-A', detail: 'α / 220 の変更を作り\nB と D へ複製する', icon: S }] },
      { id: 'gm', title: 'A から複製を受けた DC', icon: S, nodes: [
        { id: 'B', title: 'DC-B', detail: 'A から取得済み\nα / 220 を持つ', icon: S },
        { id: 'D', title: 'DC-D', detail: 'A から取得済み\nα / 220 を持つ', icon: S }] },
      { id: 'gc', title: '取得する DC', icon: S, nodes: [{ id: 'C', title: 'DC-C', detail: 'D から先に受け取り\nUTD ベクトルに\nα / 220 を記録する', icon: S }] }
    ], links: [{ from: 'A', to: 'B', label: '複製' }, { from: 'A', to: 'D', label: '複製' }, { from: 'D', to: 'C', label: '1 α / 220' }, { from: 'B', to: 'C', label: '2 既知なので除外', dash: true }] }] },

  { id: '11-replication-model-39', title: '同時の更新が1つの値に収束する仕組み', message: '同じ規則でスタンプを比べるので、届く順序や経路によらず同じ値が残る',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gi', title: '相手の変更を知らない2台', icon: S, nodes: [
        { id: 'a', title: 'DC-A での変更', detail: '同じ属性を\n書き換える', icon: S },
        { id: 'b', title: 'DC-B での変更', detail: '相手の変更を\n知らずに書き換える', icon: S }] },
      { id: 'gc', title: 'どの DC でも同じ規則', icon: 'list-checks', nodes: [
        { id: 'cmp', title: '同じ規則で\nスタンプを比べる', detail: '① バージョンが大きいほう\n② 発生元時刻が後のほう\n③ invocation ID で1つに決める', icon: 'list-checks' }] },
      { id: 'gr', title: '結果', icon: 'circle-check', nodes: [{ id: 'res', title: '同じ値に収束する', detail: '届く順序や\n経路によらない', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'a', to: 'cmp' }, { from: 'b', to: 'cmp' }, { from: 'cmp', to: 'res' }] },
      { type: 'grid', groups: [{ title: '比べる単位と、別の規則で解決する競合', cols: 2, rowHeight: 100, items: [
        { name: '比べる単位', detail: '属性ごと（リンク属性は値ごと）', icon: 'tag' },
        { name: '木構造の競合', detail: '名前の衝突、削除されたコンテナーへの追加\nどちらのオブジェクトも残す', icon: 'folder-tree' }] }] }] },

  { id: '11-replication-model-16', title: 'スタンプの項目と比較の順序', message: '勝敗は バージョン、発生元時刻、invocation ID の順に決め、発生元 USN は決めに使わない',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'gs', title: '属性ごとに付くスタンプ\n（AttributeStamp）', icon: 'tag', nodes: [
        { id: 'c1', title: '① バージョン', detail: 'dwVersion', icon: 'hash' },
        { id: 'c2', title: '② 発生元時刻', detail: 'timeChanged', icon: 'clock' },
        { id: 'c3', title: '③ invocation ID', detail: 'uuidOriginating', icon: 'key-round' },
        { id: 'c4', title: '発生元 USN', detail: 'usnOriginating', icon: 'hash' }] },
      { id: 'gd', title: '比べ方', icon: 'scale', nodes: [
        { id: 'd1', title: '高いほうが勝つ', detail: 'その属性を更新した\n回数を表す', icon: 'circle-check' },
        { id: 'd2', title: '後の時刻が勝つ', detail: 'バージョンが同じ\nときだけ比べる', icon: 'circle-check' },
        { id: 'd3', title: 'GUID で決める', detail: '時刻も同じときだけ比べ、\n勝者が1つに決まる', icon: 'circle-check' },
        { id: 'd4', title: '勝敗には使わない', detail: '履歴を追うために使う\nDC をまたいで大小を比べない', icon: 'ban' }] }
    ], links: [{ from: 'c1', to: 'd1', dash: true }, { from: 'c2', to: 'd2', dash: true }, { from: 'c3', to: 'd3', dash: true }, { from: 'c4', to: 'd4', dash: true }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'c3' }] }],
    footer: '①から③の順に比べ、前の項目が同じときだけ次の項目に進む', footerStrong: true },

  { id: '11-replication-model-17', title: '同じ属性への変更の勝敗：3つのケース', message: 'バージョン、発生元時刻、GUID の順に比べ、時計が進んでいてもバージョンの低い変更は勝てない',
    blocks: [{ type: 'topology', gap: 50, groups: [
      { id: 'k1', title: 'ケース1：\nバージョンが同じで、時刻が違う', icon: 'clock', nodes: [
        { id: 'a1', title: 'A の変更：Blue', detail: 'バージョン5\n時刻 10:00:03' },
        { id: 'r1', title: '採用：Green', detail: 'バージョンが同じなので\n時刻が後の B が勝つ', tone: 'ok' },
        { id: 'b1', title: 'B の変更：Green', detail: 'バージョン5\n時刻 10:00:04' }] },
      { id: 'k2', title: 'ケース2：\nバージョンも時刻も同じ', icon: 'equal', nodes: [
        { id: 'a2', title: 'A の変更：Blue', detail: 'バージョン5\n時刻は同じ' },
        { id: 'r2', title: 'GUID の比較で決まる', detail: 'invocation ID を比べる\nDC 名の順は関係しない', tone: 'ok' },
        { id: 'b2', title: 'B の変更：Green', detail: 'バージョン5\n時刻は同じ' }] },
      { id: 'k3', title: 'ケース3：\nA が相手の変更を受け取ってから更新した', icon: 'refresh-cw', nodes: [
        { id: 'a3', title: 'A の変更', detail: 'バージョン6\nB のバージョン5を知っている' },
        { id: 'r3', title: '採用：A の変更', detail: 'バージョン6が高いので\n時刻が前でも勝つ', tone: 'ok' },
        { id: 'b3', title: 'B の変更', detail: 'バージョン5\n時刻は時計のずれで後' }] }
    ], links: [{ from: 'a1', to: 'r1' }, { from: 'b1', to: 'r1' }, { from: 'a2', to: 'r2' }, { from: 'b2', to: 'r2' }, { from: 'a3', to: 'r3' }, { from: 'b3', to: 'r3' }] }] },

  { id: '11-replication-model-02', title: '属性とリンク値の競合単位', message: '通常の属性は属性単位、リンク属性の member は値ごとのスタンプで競合を追う',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gl', title: 'リンクでない属性：\n属性が競合の単位', icon: 'tag', nodes: [
        { id: 'l1', title: '同じ属性への2つの変更', detail: '例：2台の DC が部署を変更する', icon: 'refresh-cw' },
        { id: 'l2', title: '属性ごとにスタンプを比べる', detail: 'バージョン、時刻、\n発生元 invocation ID の順に比べる', icon: 'list-checks' },
        { id: 'l3', title: '採用する値が決まる', detail: '到着順だけでは決まらない', icon: 'circle-check', tone: 'ok' }] },
      { id: 'gr', title: 'リンク属性：\n値が競合の単位', icon: 'link', nodes: [
        { id: 'r1', title: 'member の追加・削除', detail: '変更はユーザーとの関係ごとに起きる', icon: 'user' },
        { id: 'r2', title: '値ごとにスタンプを比べる', detail: '異なる値は別々に追跡する', icon: 'list-checks' },
        { id: 'r3', title: 'memberOf が表示される', detail: '前方リンクから構築される', icon: 'link' }] }
    ], links: [{ from: 'l1', to: 'l2', label: '属性単位' }, { from: 'l2', to: 'l3', label: '比べて決まる' }, { from: 'r1', to: 'r2', label: '値単位' }, { from: 'r2', to: 'r3', label: '関係を反映する' }] }],
    footer: 'memberOf は前方リンクから構築されて表示されるだけで、独立した競合の単位にはならない' },

  { id: '11-replication-model-40', title: '削除の伝わり方と履歴が途切れる2つの状態', relabel: { '期間内に届かない': '届かない' }, message: '削除は痕跡を保持期間のあいだ複製して消える。期間内に受け取れない DC と巻き戻しは別の問題になる',
    blocks: [{ type: 'topology', gap: 210, groups: [
      { id: 'g1', title: '削除の伝わり方', icon: 'trash', nodes: [
        { id: 'del', title: '削除する', detail: 'tombstone などの\n痕跡を残す', icon: 'trash' },
        { id: 'rep', title: '痕跡を複製する', detail: '保持期間のあいだに\nほかの DC へ伝わる', icon: 'refresh-cw' },
        { id: 'gc', title: '期間を過ぎると消える', detail: '痕跡も完全に消える', icon: 'circle-check' }] },
      { id: 'g2', title: '履歴が途切れる2つの状態', icon: 'ban', nodes: [
        { id: 'lin', title: '残留オブジェクト', detail: '保持期間を超えて\n切り離された DC に\n削除されたはずの\nオブジェクトが残る', icon: S, tone: 'ng' },
        { id: 'rol', title: 'USN ロールバック', detail: '世代を変えずに\nデータベースを巻き戻し\n相手の記録と実際の\n履歴が食い違う', icon: 'database', tone: 'ng' }] },
      { id: 'g3', title: '対処', icon: 'shield', nodes: [
        { id: 'fix', title: '広がりを止めて\n原因を直す', detail: 'strict replication\nconsistency と隔離で\n広がりを止める\n原因になった DC を直す', icon: 'shield', tone: 'ok' }] }
    ], links: [{ from: 'del', to: 'rep' }, { from: 'rep', to: 'gc' }, { from: 'rep', to: 'lin', label: '届かない' }, { from: 'lin', to: 'fix' }, { from: 'rol', to: 'fix' }] }],
    footer: '複製を繰り返しても解決しないので、保護で広がりを止めてから原因の DC を直す' },

  { id: '11-replication-model-21', title: '削除されたオブジェクトが消えるまで', relabel: { '保持期間を過ぎる': '期間経過', '期間を過ぎる': '期間経過' }, message: 'Recycle Bin が無効なら tombstone を経て消去、有効なら 2段階を経て消去される',
    blocks: [{ type: 'timeline', labelWidth: 270, phases: ['① 生存', '② 削除した後', '③ 保持期間の経過後', '④ 消去'], phaseLinks: ['', '', ''], rows: [
      { title: 'Recycle Bin が無効\n（従来のモデル）', icon: 'trash', spans: [
        { title: '生存', detail: '通常の\nオブジェクト', label: '削除' },
        { cols: 2, title: 'tombstone', detail: '削除の情報だけ残る', tone: 'warn', label: '期間経過' },
        { title: '消去', detail: 'ガベージ\nコレクション' }] },
      { title: 'Recycle Bin が有効', icon: 'trash', spans: [
        { title: '生存', detail: '通常の\nオブジェクト', label: '削除' },
        { title: '削除済み\nオブジェクト', detail: '元に戻せる', tone: 'warn', label: '期間経過' },
        { title: 'リサイクル済み\nオブジェクト', detail: '削除の事実だけを\n伝える', tone: 'warn', label: '期間経過' },
        { title: '消去', detail: 'ガベージ\nコレクション' }] }
    ] }],
    footer: '削除済みの期間は msDS-DeletedObjectLifetime で決まり、未設定なら tombstone の保持期間と同じになる。\ntombstone とリサイクル済みオブジェクトは、tombstone の保持期間（tombstoneLifetime）を過ぎると消去される' },

  { id: '11-replication-model-22', title: '切断された DC に残留オブジェクトができるまで', message: '切断中の削除を受け取れなかった DC には、保持期間の後に元のオブジェクトだけが残る',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ot', title: 'ほかの DC（A を含む）', icon: S, nodes: [
        { id: 'o0', title: 'A で削除する', detail: 'ほかの DC が tombstone を\n取り込む', icon: 'trash' },
        { id: 'o1', title: '保持期間が過ぎる', detail: 'tombstone が消えて\n痕跡がなくなる', icon: 'clock' },
        { id: 'o2', title: '複製を止める', detail: 'エラー8614・イベント 2042\n最後の成功から保持期間を超えた', icon: 'ban', tone: 'ng' }] },
      { id: 'db', title: 'DC-B（切断中）', icon: S, nodes: [
        { id: 'b0', title: '削除を受け取れない', detail: '切断されていて\n削除の情報が届かない', icon: 'ban' },
        { id: 'b1', title: '元のオブジェクトが残る', detail: '健全な複製に\n対応するものがない', icon: S },
        { id: 'b2', title: '残留オブジェクトになる', detail: '削除を受け取る機会を失った\n時間が経っても解消しない', icon: 'circle-alert', tone: 'ng' }] }
    ], links: [{ from: 'o0', to: 'b0', label: '切断中', dash: true }, { from: 'b2', to: 'o2', label: '再接続' }, { from: 'o0', to: 'o1' }, { from: 'o1', to: 'o2' }, { from: 'b0', to: 'b1' }, { from: 'b1', to: 'b2' }] }] },

  { id: '11-replication-model-23', title: 'strict replication consistency の有無による違い', message: '有効ならイベント 1988 で複製を止め、無効ならイベント 1388 で作り直して広げてしまう',
    blocks: [{ type: 'steps', numbered: false, steps: [
      { title: '更新を受け取る', detail: 'B の残留オブジェクトへの\n更新が届く\n実体はこの DC にない' },
      { title: 'strict が有効\n（はい）', detail: '厳密な複製整合性が\n有効な DC' },
      { title: 'strict が無効\n（いいえ）', detail: '厳密な複製整合性が\n無効な DC' }],
      responsesTitle: '更新を受け取った後の動作',
      responses: [null,
        { title: '複製を止める', detail: 'オブジェクトを作り直さず\n提供元からの複製を止める\nイベント 1988を記録する\n残留オブジェクトを広げない', tone: 'ok' },
        { title: '作り直す', detail: '提供元からオブジェクト全体を\n取り寄せて作り直す\nイベント 1388を記録する\n残留オブジェクトが広がり得る', tone: 'ng' }] }],
    footer: '厳密な複製整合性（Strict Replication Consistency）の有効・無効で動作が分かれる' },

  { id: '11-replication-model-31', title: 'Non-Authoritative Restore で世代が変わり追い付く', message: '復元で新しい invocation ID に変わり、ほかの DC から差分を取得して追い付く',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'バックアップを取る', detail: '' }, { title: '障害で停止する', detail: '' }, { title: 'バックアップで復元する', detail: '' }, { title: 'ほかの DC に追い付く', detail: '', tone: 'ok' }],
      responsesTitle: '各時点の世代と USN',
      responses: [
        { title: '世代α', detail: 'バックアップには\nその時点の USN が残る' },
        { title: '世代α', detail: 'USN は停止直前まで進む\nほかの DC もそこまで知る' },
        { title: '新しい世代α′', detail: 'データはバックアップの時点に戻り、\n番号をそこから振り直す' },
        { title: '世代α′', detail: 'ほかの DC から差分を取得する\n旧αの変更も含まれる', tone: 'ok' }] }],
    footer: '追い付く条件：復元後の世代が正しく、健全な相手と必要な NC があれば、バックアップ後の変更を再取得して追い付く。\nバックアップに戻したデータが「最新」として勝つわけではない', footerStrong: true },

  { id: '11-replication-model-32', title: '世代を変えた復元と世代を変えない巻き戻し', message: '世代を変えれば 4001番以降が届き、世代を変えずに巻き戻すと届かず、エラーも出ない',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'ok', title: '世代を変えて復元する', icon: 'circle-check', nodes: [
        { id: 'o1', title: 'この DC の状態', detail: 'invocation ID はα′に変わる\n新しい変更は4001番から付く', icon: S },
        { id: 'o2', title: '相手の記録', detail: 'αは5000番まで取得済み\nα′はまだ取得していない', icon: 'database' },
        { id: 'o3', title: '変更が届く', detail: '相手はα′の変更を取得する', icon: 'circle-check', tone: 'ok' }] },
      { id: 'ng', title: '世代を変えずに巻き戻す', icon: 'ban', nodes: [
        { id: 'n1', title: 'この DC の状態', detail: 'invocation ID はαのまま\n新しい変更に4001〜5000番が付く', icon: S },
        { id: 'n2', title: '相手の記録', detail: 'αは5000番まで取得済み\n4001〜5000番も取得済みと判断する', icon: 'database' },
        { id: 'n3', title: '変更が届かない', detail: '相手は取得しない\nエラーも表示されない', icon: 'ban', tone: 'ng' }] }
    ], links: [{ from: 'o1', to: 'o2' }, { from: 'o2', to: 'o3' }, { from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3' }] }],
    footer: '巻き戻った DC 自身が矛盾を検出するとイベント 2095を記録し、自身を隔離する' },

  { id: '11-replication-model-35', title: 'Authoritative Restore を行うかで変わる競合の結果', message: '通常の復元は競合に負けて追い付き、Authoritative Restore は属性のバージョンを上げて勝たせる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'au1', title: 'Non-Authoritative Restore：\n復元した値は競合に負ける', icon: 'refresh-cw', nodes: [
        { id: 'a1', title: '復元した DC', detail: 'バックアップの値を戻す\nバージョンは上げない', icon: S },
        { id: 'r1', title: 'ほかの DC の値が勝つ', detail: '復元した DC は差分を\n取り込んで追い付く', icon: 'circle-check', tone: 'ok' },
        { id: 'b1', title: 'ほかの DC', detail: 'バックアップより後の\n正当な変更を持つ', icon: S }] },
      { id: 'au2', title: 'Authoritative Restore：\n復元した値を勝たせる', icon: 'shield-check', nodes: [
        { id: 'a2', title: '復元した DC', detail: '指定したオブジェクトの\nバージョンを大きく上げる', icon: S },
        { id: 'r2', title: '復元した値が勝つ', detail: 'ほかの DC の新しい変更も\n上書きして広がる', icon: 'circle-alert', tone: 'warn' },
        { id: 'b2', title: 'ほかの DC', detail: 'バックアップより後の\n正当な変更を持つ', icon: S }] }
    ], links: [{ from: 'a1', to: 'r1' }, { from: 'b1', to: 'r1' }, { from: 'a2', to: 'r2' }, { from: 'b2', to: 'r2' }] }],
    footer: 'ntdsutil の Authoritative Restore：指定したオブジェクトの属性のバージョンを大きく上げる（既定では100000）。\n範囲を誤ると、バックアップ後の正当な変更を過去の状態へ戻してしまう', footerStrong: true },

  { id: '11-replication-model-28', title: '提供元に接続するまでの4つの段階', message: 'DNS で名前を引き、EPM で動的ポートを教わり、認証してから複製を呼び出す',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'dn', title: 'DNS サーバー', icon: 'globe', nodes: [
        { id: 'd0', title: 'CNAME を返す', detail: '相手のホスト名を\n答える', icon: 'globe' },
        { id: 'd1', title: 'A/AAAA を返す', detail: 'アドレスを答える\n引けないとエラー8524', icon: 'globe' }] },
      { id: 'rq', title: '取得側の DC', icon: S, nodes: [
        { id: 'r0', title: '名前を引く', detail: '<DSA GUID>._msdcs.\n<ルートドメイン>', icon: 'search' },
        { id: 'r1', title: 'アドレスを引く', detail: 'ホスト名の\nA/AAAA レコード', icon: 'search' },
        { id: 'r2', title: 'TCP 135に接続', detail: 'RPC の\nエンドポイントマッパー', icon: 'network' },
        { id: 'r3', title: '動的ポートへ接続', detail: '認証して\n複製を呼び出す', icon: 'network' }] },
      { id: 'pv', title: '提供元の DC', icon: S, nodes: [
        { id: 'v2', title: 'ポートを教える', detail: '複製に使う\n動的ポートを教える', icon: 'signpost' },
        { id: 'v3', title: 'drsuapi', detail: 'Kerberos 認証\nPacket privacy', icon: 'lock-keyhole' }] }
    ], links: [
      { from: 'r0', to: 'd0', label: '1 CNAME' }, { from: 'r1', to: 'd1', label: '2 A/AAAA' },
      { from: 'r2', to: 'v2', label: '3 TCP 135' }, { from: 'r3', to: 'v3', label: '4 動的ポート' }] }],
    footer: 'どの段階で失敗したかによって、エラーも調べる場所も変わる' },

  { id: '11-replication-model-29', title: 'RODC への一方向の複製', message: '変更データは書き込み可能 DC から RODC へ流れ、RODC は提供元にならない',
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'wg', title: '書き込み可能 DC', icon: S, nodes: [{ id: 'wr', title: '書き込み可能 DC', detail: '変更の発生元になる', icon: S }] },
      { id: 'rg', title: 'RODC\n（読み取り専用 DC）', icon: 'shield', nodes: [
        { id: 'ro', title: 'RODC', detail: '発生元の更新が起きない', icon: 'shield' },
        { id: 'fa', title: 'フィルター属性セット', detail: 'セットに入る属性を\nRODC に複製しない', icon: 'ban' },
        { id: 'pr', title: 'パスワード\nレプリケーション\nポリシー', detail: '許したアカウントの分だけ\nパスワードを保存する', icon: 'key-round' }] },
      { id: 'og', title: '別の DC', icon: S, nodes: [{ id: 'xo', title: '別の DC', icon: S }] }
    ], links: [{ from: 'wr', to: 'ro', label: '変更データ', dy: -14 }, { from: 'ro', to: 'wr', label: '取得の要求', dy: 14 }, { from: 'ro', to: 'xo', label: '提供元にならない', dash: true }] }],
    footer: 'データと通信の向きは別：RODC から書き込み可能 DC への接続と応答の通信が必要で、ファイアウォールで許可する' },

  { id: '11-replication-model-09', title: '1回の複製で区別する4つの段階', message: '接続と応答の受信だけでは取り込んだといえず、確定した分は進捗に残る',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '接続できた', detail: '' }, { title: '応答を受け取った', detail: '' }, { title: '応答を確定した', detail: '' }, { title: 'NC の変更を\nすべて取り終えた', detail: '', tone: 'ok' }],
      responsesTitle: '各段階で言えること',
      responses: [
        { title: '変更を取り込んだとはいえない', detail: '接続しただけでは\n変更はまだ確定していない', tone: 'warn' },
        { title: '変更を取り込んだとはいえない', detail: '応答を受け取っただけでは\n変更はまだ確定していない', tone: 'warn' },
        { title: '確定した分は進捗に残る', detail: '途中で通信が切れても\n次回はその続きから取得する', tone: 'ok' },
        { title: '確定した分は進捗に残る', detail: '次回はその続きから取得する', tone: 'ok' }] }] },

  { id: '11-replication-model-08', title: 'DC の内側で複製を担う部品', message: '複製サブシステムが変更を選び、RPC が運び、格納層が確定し、KCC が相手を決める',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'ex', title: 'DC の外', icon: 'network', nodes: [
        { id: 'oth', title: 'ほかの DC', detail: '複製の相手', icon: S },
        { id: 'cli', title: 'LDAP クライアント', detail: '要求元の例', icon: 'monitor' }] },
      { id: 'dc', title: 'ドメインコントローラー（DC）', icon: S, nodes: [
        { id: 'kcc', title: 'KCC', detail: '複製の相手を決める\n接続オブジェクトを作る', icon: 'route' },
        { id: 'rep', title: '複製サブシステム', detail: '送る変更を選び\n受け取った変更を渡す', icon: 'refresh-cw' },
        { id: 'svc', title: 'サービス層', detail: 'LDAP などを受け付け\nスキーマとアクセス権を評価する', icon: 'layers' },
        { id: 'store', title: 'ローカル格納層', detail: '属性値と\n複製用メタデータを確定する', icon: 'database' }] }
    ], links: [{ from: 'cli', to: 'svc', label: 'LDAP' }, { from: 'oth', to: 'rep', label: 'RPC' }, { from: 'kcc', to: 'rep' }, { from: 'rep', to: 'svc', label: '変更を渡す' }, { from: 'svc', to: 'store', label: '書き込み' }] }],
    footer: '障害を調べるときは、複製の4つの役割（変更を選ぶ・運ぶ・確定する・到達経路を維持する）のどこで止まっているかを分けて考える' },

  { id: '11-replication-model-01', title: '発生元の識別と2種類の進捗', message: '発生元の印は変わらず、ローカル USN は DC ごとに違う。C は 2種類の進捗を別々に記録する',
    blocks: [{ type: 'topology', gap: 160, groups: [
      { id: 'ga', title: 'DC-A：変更を作る', icon: S, nodes: [
        { id: 'oa', title: 'α / 220', detail: '発生元の世代と\nUSN が付く', icon: 'tag' },
        { id: 'la', title: '220', detail: 'DC-A のローカル USN', icon: 'hash' }] },
      { id: 'gb', title: 'DC-B：変更を中継する', icon: S, nodes: [
        { id: 'ob', title: 'α / 220', detail: '発生元の印は\n変わらない', icon: 'tag' },
        { id: 'lb', title: '870', detail: 'DC-B のローカル USN', icon: 'hash' }] },
      { id: 'gc', title: 'DC-C：受信範囲を記録する', icon: S, nodes: [
        { id: 'oc', title: 'α / 220', detail: '発生元の印は\n変わらない', icon: 'tag' },
        { id: 'lc', title: '510', detail: 'DC-C のローカル USN', icon: 'hash' },
        { id: 'hwm', title: 'High-watermark', detail: '提供元 B から\n870まで取得した', icon: 'gauge' },
        { id: 'utd', title: 'UTD ベクトル', detail: '発生元αを\n220まで知っている', icon: 'list-checks' }] }
    ], links: [{ from: 'oa', to: 'ob', label: 'α / 220' }, { from: 'ob', to: 'oc', label: 'α / 220' }] }],
    footer: 'USN は DC ごとの番号：発生元の印（世代α・発生元 USN 220）はどの DC を経ても変わらず、ローカル USN は DC ごとの通し番号になる', footerStrong: true },

  { id: '11-replication-model-18', title: '同じ名前のオブジェクトが2つ作られたとき', message: '両方を残し、name スタンプの時刻が古い側にだけ CNF を付ける。時刻が同じなら objectGUID で決める',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gs', title: '互いの追加を知らない2台', icon: S, nodes: [
        { id: 'na', title: 'DC-A で作成', detail: 'CN=BranchPrinter\nGUID-P', icon: 'file-text' },
        { id: 'nb', title: 'DC-B で作成', detail: 'CN=BranchPrinter\nGUID-Q', icon: 'file-text' }] },
      { id: 'gc', title: 'DC-C', icon: S, nodes: [
        { id: 'nc', title: 'DC-C が両方を受信', detail: '同じ親・同じ RDN で\nGUID が違うので、別の\nオブジェクトとして両方を残す\nname のスタンプの時刻を比べ、\n同じなら objectGUID で比べる', icon: 'list-checks' }] },
      { id: 'gr', title: '結果', icon: 'tag', nodes: [
        { id: 'np', title: 'GUID-P：CNF が付く', detail: 'name の時刻が古い側\n別の名前に変わる', icon: 'tag', tone: 'warn' },
        { id: 'nq', title: 'GUID-Q：\n元の名前を保つ', detail: 'name の時刻が新しい側\nCN=BranchPrinter のまま', icon: 'tag', tone: 'ok' }] }
    ], links: [{ from: 'na', to: 'nc', label: '追加を複製' }, { from: 'nb', to: 'nc', label: '追加を複製' }, { from: 'nc', to: 'np' }, { from: 'nc', to: 'nq' }] }] },

  { id: '11-replication-model-19', title: 'リンク値の追加・削除・再追加の履歴', message: '削除しても行は残ってバージョンが進み、再追加でさらに進む。作成時刻は保たれる',
    blocks: [{ type: 'timeline', labelWidth: 270, phases: ['① 追加', '② 削除', '③ 再追加'], phaseLinks: ['', ''], rows: [
      { title: 'グループ G の member に\nあるユーザー U の値に\n起きたこと', icon: 'link', spans: [
        { title: '追加（10:00）', detail: 'バージョン 1\n作成時刻 10:00\n削除時刻 0（存在する）', label: '削除' },
        { title: '削除（10:05）', detail: 'バージョン 2\n作成時刻 10:00（保持）\n削除時刻 10:05', label: '再追加' },
        { title: '再追加（10:07）', detail: 'バージョン 3\n作成時刻 10:00（保持）\n削除時刻 0（存在する）' }] },
      { title: '検索での見え方', icon: 'search', spans: [
        { title: '検索に見える', detail: '所属が1件ある', tone: 'ok' },
        { title: '検索に見えない', detail: 'メタデータには残る', tone: 'warn' },
        { title: '検索に見える', detail: '履歴はバージョン3に進む', tone: 'ok' }] }
    ] }],
    footer: '検索に見えるかどうかは履歴とは別である' },

  { id: '11-replication-model-20', title: '非リンク多値属性とメンバーの並行追加', message: '非リンク多値属性は属性全体が競合して一方だけが残り、member は値ごとに両方が残る',
    blocks: [{ type: 'compare', panels: [
      { title: '非リンク多値属性（url）：属性全体が競合する', converge: [{ name: 'DC-A の追加', action: '{Red, Blue}' }, { name: 'DC-B の追加', action: '{Red, Green}' }],
        flow: [{ title: '一方の集合が勝つ', detail: '勝った側の集合だけが残り\n負けた側の追加は失われる', icon: 'ban' }, { title: 'メタデータ', detail: 'url のスタンプは\n属性全体で1行', icon: 'database' }] },
      { title: 'リンク属性（member）：値ごとに追跡する', converge: [{ name: 'DC-A の追加', action: 'Administrator' }, { name: 'DC-B の追加', action: 'Guest' }],
        flow: [{ title: '値ごとに残る', detail: '追加した値が\nどちらも残る', icon: 'circle-check', tone: 'ok' }, { title: 'メタデータ', detail: 'member のスタンプは\n値ごとに1行、2つの値で2行', icon: 'database' }] }
    ] }] },

  { id: '11-replication-model-05', title: '複製は変更の応答を分けて取得できる', message: '続きがあるとき取得側は前の応答の状態を引き継いで要求し、続きがなくなるまで繰り返す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'rq', title: '取得側の DC', icon: S }, { id: 'pv', title: '提供元の DC', icon: S }],
      steps: [
        { id: 'q0', lane: 'rq', row: 0, title: '要求を送る', detail: '手元の進捗を\nusnvecFrom に入れる' },
        { id: 'p0', lane: 'pv', row: 0, title: '一部を返す', detail: 'usnvecTo を添え\nfMoreData を真にする' },
        { id: 'q1', lane: 'rq', row: 1, title: '続きを要求する', detail: '前の usnvecTo を\nusnvecFrom に入れる' },
        { id: 'p1', lane: 'pv', row: 1, title: '最後の一部を返す', detail: 'fMoreData を偽にして\n続きがないと伝える' },
        { id: 'q2', lane: 'rq', row: 2, title: 'NC の取得が終わる', detail: '最後の応答を適用して\n進捗を保存する' }],
      links: [
        { from: 'q0', to: 'p0', label: '要求', n: '1', dy: -14 }, { from: 'p0', to: 'q0', label: '応答', n: '2', dy: 14 },
        { from: 'q1', to: 'p1', label: '要求', n: '3', dy: -14 }, { from: 'p1', to: 'q1', label: '応答', n: '4', dy: 14 },
        { from: 'q0', to: 'q1' }, { from: 'q1', to: 'q2' }] }],
    footer: '最初の応答に成功しただけでは、すべての差分を受け取ったことにならない' },

  { id: '11-replication-model-27', title: '受信した属性を採用するかの判断', message: '受信スタンプが新しければ採用し、同じか古ければ採用しない。どちらでも High-watermark は進む',
    blocks: [{ type: 'steps', numbered: false, steps: [
      { title: '応答の\nオブジェクト更新', detail: '属性ごとに\nスタンプが付いている' },
      { title: '受信スタンプが\n新しい（はい）', detail: 'ローカルより新しい' },
      { title: '受信スタンプが\n同じか古い（いいえ）', detail: 'ローカルと同じか古い' },
      { title: '進捗を保存する', detail: 'どちらの場合も\nHigh-watermark は進む' }],
      responsesTitle: '受信スタンプの比べた結果',
      responses: [null,
        { title: '採用する', detail: '発生元のスタンプを保つ\nローカル USN は新しく付ける\n削除済みの対象は、決まりに従って\n処理し直す場合がある', tone: 'ok' },
        { title: '採用しない', detail: 'ローカルの値を残す\n受信値は同じか古い', tone: 'warn' },
        null] }],
    footer: '進捗が進んだことは、採用を意味しない', footerStrong: true },

  { id: '11-replication-model-30', title: '同じオブジェクトの変更が別の応答で届くとき', message: '説明は応答 1、メンバーは応答 2 で届くことがあり、間に検索すると説明だけが新しい',
    blocks: [{ type: 'steps', numbered: false, steps: [
      { title: '応答を受ける前', detail: 'description：旧\nmember：旧' },
      { title: '応答1を適用した後', detail: 'description：新\nmember：旧のまま', tone: 'warn' },
      { title: '応答2を適用した後', detail: 'description：新\nmember：U と V が加わる', tone: 'ok' }],
      responsesTitle: '各応答の中身',
      responses: [null,
        { title: '応答1：pObjects', detail: 'オブジェクトの本体\n非リンク属性の変更' },
        { title: '応答2：rgValues', detail: 'リンク値の列\nU と V の追加' }] }],
    footer: '途中で検索すると、説明は新しく、メンバーは旧い（応答1の適用後で応答2の適用前）', footerStrong: true },

  { id: '11-replication-model-36', title: 'ユーザーを復元したときの所属の戻り方', message: 'Recycle Bin が有効なら所属も戻り、無効なら LDIF でグループ側の member に加え直す',
    blocks: [{ type: 'steps', numbered: false, steps: [
      { title: 'ユーザーを復元', detail: 'グループの所属も\n戻したい' },
      { title: 'Recycle Bin が\n有効だった（はい）', detail: '削除済みの段階で\n属性とリンクが保持されている' },
      { title: 'Recycle Bin が\n無効だった（いいえ）', detail: 'バックアップから戻す' }],
      responsesTitle: '所属の戻り方',
      responses: [null,
        { title: 'Recycle Bin で元に戻す', detail: 'グループの所属も戻る', tone: 'ok' },
        { title: 'グループ側の member は戻らない', detail: '次の3段階で\n所属を戻す', tone: 'warn' }] },
      { type: 'steps', numbered: true, steps: [
        { title: 'Authoritative\nRestore', detail: 'バックアップから\nユーザーを戻す' },
        { title: 'LDIF を作る', detail: 'ntdsutil が\n所属を戻すための\nLDIF を作る' },
        { title: '所属が戻る', detail: 'グループ側の member に\nユーザーを加え直す\nmemberOf も元に戻る', tone: 'ok' }] }] },

  { id: '11-replication-model-33', title: '複製の問題を調べる順序', message: 'NC と不足 DC の特定、止まっている場所の切り分け、メタデータと進捗の照合の順に調べる', caption: "複製の問題は、NC と保有 DC の特定、不足している DC の絞り込み、その DC の記録から止まっている場所を見ること、属性メタデータと進捗の照合の順に調べる。最後の照合で、まだ届いていないのか、既知として除外されたのか、競合で別の値が採用されたのかを見分ける。",
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'NC と保有 DC の特定', detail: '対象のデータが属する NC と、\n持つべき DC を特定する' },
      { title: '不足している DC の絞り込み', detail: 'どの DC にデータが\n不足しているかを絞る' },
      { title: 'その DC の記録から\n止まっている場所を見る', detail: '/showrepl で最終成功と\n失敗の開始・回数を読む' },
      { title: '属性メタデータと\n進捗を照合する', detail: '/showobjmeta と/showutdvec で\n読み、次の3つのどれかを見分ける' }] },
      { type: 'grid', groups: [{ title: '照合で見分ける3つの状態', cols: 3, rowHeight: 100, items: [
        { name: 'まだ届いていない', detail: '確認した DC のバージョンが\n発生元より低い', icon: 'clock' },
        { name: '既知として除外された', detail: 'UTD ベクトルが示す範囲に\n入っている', icon: 'list-checks' },
        { name: '競合で別の値が採用された', detail: '複製後にスタンプが一致し、\n発生元が別', icon: 'scale' }] }] }] }
];
