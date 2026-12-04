// 第6章 DNSの図（svgfig の型による定義）。中身は diagrams/src/06-dns.mjs と同じ。
const S = 'server';
const M = 'monitor';
export const figures = [
  { id: '06-dns-03', title: '端末、再帰 DNS サーバー、権威 DNS サーバーの関係', relabel: { '再帰問い合わせ': '再帰要求' }, message: '端末は再帰 DNS に任せ、再帰 DNS は権威 DNS へ反復問い合わせをして回答を返す',
    blocks: [{ type: 'topology', groups: [
      { id: 'pc', title: '端末', icon: M, nodes: [{ id: 'resolver', title: 'リゾルバー', detail: 'DNS Client\nキャッシュを持つ' }, { id: 'app', title: 'アプリケーション', detail: '接続先の名前を\n決める', icon: 'app-window' }] },
      { id: 'rec', title: '再帰 DNS サーバー', icon: S, nodes: [{ id: 'recurse', title: '再帰の処理', detail: '権威を探して\n回答を作る' }, { id: 'cache', title: 'キャッシュ', detail: 'TTL の間だけ\n保持する' }] },
      { id: 'auth', title: '権威 DNS サーバー', icon: S, nodes: [{ id: 'answer', title: '権威の応答', detail: 'ゾーンの回答か\nリフェラルを返す' }, { id: 'zone', title: 'ゾーン', detail: 'AD 統合ゾーンは\nAD DS に保存' }] }
    ], links: [{ from: 'app', to: 'resolver', label: '名前を渡す', n: '1' }, { from: 'resolver', to: 'recurse', label: '再帰要求', n: '2', bi: true }, { from: 'recurse', to: 'answer', label: '反復問い合わせ', n: '3', bi: true }, { from: 'recurse', to: 'cache', label: '保存・参照', bi: true }, { from: 'answer', to: 'zone', label: '読む' }] }],
    footer: '権威 DNS サーバーは自分のゾーンのデータから答える' },

  { id: '06-dns-11', title: 'DNS の名前階層とゾーンの境界', message: '子の NS を置いて委任すると、その名前から下位までが別のゾーンになる',
    blocks: [{ type: 'topology', groups: [
      { id: 'up', title: '上位の名前', icon: 'globe', nodes: [{ id: 'root', title: 'ルート', detail: '末尾の点' }, { id: 'tld', title: 'test', detail: '上位のラベル' }] },
      { id: 'z1', title: 'ゾーン example.test（親）', icon: 'folder-tree', nodes: [{ id: 'ex', title: 'example.test', detail: '親ゾーンの頂点の名前' }, { id: 'www', title: 'www', detail: 'www.example.test\n同じゾーンの名前' }] },
      { id: 'z2', title: 'ゾーン research.example.test\n（子）', icon: 'folder-tree', nodes: [{ id: 'res', title: 'research', detail: '子ゾーンの頂点の名前' }, { id: 'app', title: 'app01', detail: 'research.example.test\nの下の名前' }] }
    ], links: [{ from: 'root', to: 'tld', dash: true }, { from: 'tld', to: 'ex', dash: true }, { from: 'ex', to: 'www', dash: true }, { from: 'ex', to: 'res', label: 'NS で委任' }, { from: 'res', to: 'app', dash: true }] }],
    footer: '別ゾーンにする条件：親ゾーンに子の NS を置いて委任すると別ゾーンになる。子の権威 DNS が管理する' },

  { id: '06-dns-04', title: '親ゾーンの委任と子ゾーンの権威', message: '再帰 DNS は親から子の NS と glue を受け取り、そのアドレスで子へ問い合わせる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'p', title: '親ゾーンの権威 DNS', icon: S }, { id: 'r', title: '再帰 DNS', icon: S }, { id: 'c', title: '子ゾーンの権威 DNS', icon: S }],
      steps: [
        { id: 'p0', lane: 'p', row: 0, title: 'リフェラルを返す', detail: '子の NS と\nglue のアドレス' },
        { id: 'r0', lane: 'r', row: 0, title: '親へ問い合わせる', detail: '子ゾーンの名前の\nアドレスを求める' },
        { id: 'r1', lane: 'r', row: 1, title: '子へ問い合わせる', detail: 'glue のアドレスを\n宛先にする' },
        { id: 'c1', lane: 'c', row: 1, title: '権威として答える', detail: '子ゾーンの\n正式なレコード' },
        { id: 'p2', lane: 'p', row: 2, title: '親の glue', detail: '子の NS 名の\nA/AAAA の写し' },
        { id: 'r2', lane: 'r', row: 2, title: '食い違うことがある', detail: 'glue が古いと最初の\n到達だけが失敗する', tone: 'warn' },
        { id: 'c2', lane: 'c', row: 2, title: '子の A/AAAA', detail: '同じ名前の\n正式な値' }],
      links: [{ from: 'r0', to: 'p0', label: '問い合わせ', n: '1', dy: -14 }, { from: 'p0', to: 'r0', label: 'NS と glue', n: '2', dy: 14 }, { from: 'r0', to: 'r1' }, { from: 'r1', to: 'c1', label: '問い合わせ', n: '3', dy: -14 }, { from: 'c1', to: 'r1', label: '最終回答', n: '4', dy: 14 }, { from: 'p2', to: 'r2', label: '写し', dash: true }, { from: 'c2', to: 'r2', label: '正式', dash: true }] }],
    footer: '親の glue と子の A/AAAA は別々に管理され、食い違うことがある' },

  { id: '06-dns-14', title: 'リソースレコードの構成と RRset', message: 'レコードは5つの項目を持ち、所有者名・型・クラスが同じ集合が RRset になる',
    blocks: [{ type: 'matrix', labelWidth: 150, rowHeight: 90, columns: [{ title: '所有者名' }, { title: 'TTL' }, { title: 'クラス' }, { title: '型' }, { title: 'RDATA' }], rows: [
      { title: '項目の意味', cells: ['レコードが属する名前', 'キャッシュに\n残せる秒数', 'ふつうは IN', 'RDATA の形を\n決める', '型ごとに構造が違う\nA は IPv4アドレス'] },
      { title: 'RRset の1件目', cells: ['app01.example.test.', '3600', 'IN', 'A', '192.0.2.12'] },
      { title: 'RRset の2件目', cells: ['app01.example.test.', '3600', 'IN', 'A', '192.0.2.13'] }
    ] }],
    footer: '同じ RRset のレコードには同じ TTL を付ける。複数の A は、1つの名前が複数のアドレスを持つ集合であり、\n異なる名前を順番に返すものではない。', footerStrong: true },

  { id: '06-dns-15', title: '名前と型の有無で決まる応答', message: '名前がなければ NXDOMAIN、名前があって型がなければ NODATA、両方あれば回答',
    blocks: [
      { type: 'steps', numbered: true, responsesTitle: '応答', steps: [
        { title: '名前はあるか', detail: 'ある：次へ\nない：NXDOMAIN' },
        { title: '型はあるか', detail: 'ある：回答\nない：NODATA' },
        { title: '回答', detail: '名前も型もある', tone: 'ok' }],
        responses: [{ title: 'NXDOMAIN', detail: '名前がない\nどの型も引けない', tone: 'warn' }, { title: 'NODATA', detail: '名前はあるが型がない\nrcode: NOERROR\nAnswer: 空', tone: 'warn' }, { title: 'Answer にレコード', detail: '回答が返る', tone: 'ok' }] },
      { type: 'grid', groups: [{ title: '名前の有無とは別のもの', cols: 2, rowHeight: 110, items: [
        { name: 'SERVFAIL', detail: '処理の失敗\n応答がない場合も\n名前の不在とは別（失敗したとき）', icon: 'circle-alert' },
        { name: 'SOA を添える', detail: '否定応答には権威が SOA を添える\nSOA はキャッシュ時間の根拠（2.4.5節）', icon: 'file-text' }] }] }
    ] },

  { id: '06-dns-16', title: 'SOA の値と使い道', message: 'SOA の値は3つの使い道に分かれ、どれもレコードの TTL とは別の値',
    blocks: [{ type: 'grid', groups: [
      { title: 'ゾーンの情報', cols: 2, rowHeight: 120, items: [
        { name: '主サーバー名', detail: '標準のゾーンで\n更新を受け付ける元', icon: S },
        { name: '連絡先', detail: '管理者のメールを\nDNS の名前で表す\n認証には使わない', icon: 'mail' }] },
      { title: 'セカンダリが写しを保つ値', cols: 2, rowHeight: 120, items: [
        { name: 'シリアル', detail: 'データの版の番号\n写しと比べて\n更新を判断する', icon: 'hash' },
        { name: 'Refresh', detail: '転送元を確認する間隔\n例：3600秒（1時間）', icon: 'refresh-cw' },
        { name: 'Retry', detail: '確認に失敗したあと\nやり直す間隔\n例：600秒（10分）', icon: 'rotate-ccw' },
        { name: 'Expire', detail: '連絡がとれないまま\n古い写しで答える期限\n例：86400秒（1日）', icon: 'timer' }] },
      { title: '否定応答の寿命', cols: 1, weight: 1.5, rowHeight: 150, items: [
        { name: '最小値', detail: '否定応答を\nキャッシュする\n時間の根拠\n個々のレコードの\nTTL とは別', icon: 'clock' }] }
    ] }],
    footer: 'SOA の値は利用者側のキャッシュの寿命を決めない。キャッシュの寿命はレコードの TTL で決まる。\nRefresh、Retry、Expire は、セカンダリが転送元と連絡をとる時間である。' },

  { id: '06-dns-17', title: 'CNAME の連鎖と段ごとの TTL', message: '別名を1段ずつたどって最後の A でアドレスを得る。TTL は段ごとに別',
    blocks: [{ type: 'topology', groups: [
      { id: 'rs', title: '別名を1段ずつ解決する', icon: 'link', nodes: [
        { id: 'c1', title: 'portal.example.test', detail: '別名（CNAME）' },
        { id: 'c2', title: 'frontend.service\n.example.test', detail: '別名（CNAME）' },
        { id: 'c3', title: 'pool.example.test', detail: '正規名\nA が接続先のアドレス' }] },
      { id: 'tt', title: '段ごとの TTL', icon: 'clock', nodes: [
        { id: 't1', title: 'portal の TTL', detail: '切れると別名の\n付け替えが見える' },
        { id: 't2', title: 'frontend の TTL', detail: '段ごとに別の値' },
        { id: 't3', title: 'A の TTL', detail: '切れるまで正規名の\nアドレスの変更は見えない' }] }
    ], links: [{ from: 'c1', to: 'c2', label: 'CNAME' }, { from: 'c2', to: 'c3', label: 'CNAME' }, { from: 'c1', to: 't1', dash: true }, { from: 'c2', to: 't2', dash: true }, { from: 'c3', to: 't3', dash: true }] }],
    footer: '別名の連鎖が失敗する場合：途中の名前がない、別名が循環している。\n最初の CNAME が引けても、最後の接続先が使えるとは限らない。' },

  { id: '06-dns-05', title: '逆引きの名前と PTR の答え', message: 'アドレスを逆順に並べた名前で PTR を検索する。PTR は正引きとは別に管理される',
    blocks: [{ type: 'topology', groups: [
      { id: 'v4', title: 'IPv4：in-addr.arpa', icon: 'network', nodes: [
        { id: 'a4', title: '10.44.8.21', detail: 'IPv4アドレス' },
        { id: 'n4', title: '逆引きの名前', detail: '21.8.44.10\n.in-addr.arpa.' },
        { id: 'p4', title: 'PTR の答え', detail: '逆引きゾーンに\n登録した名前' }] },
      { id: 'v6', title: 'IPv6：ip6.arpa', icon: 'network', nodes: [
        { id: 'a6', title: '2001:db8::1', detail: 'IPv6アドレス' },
        { id: 'n6', title: '逆引きの名前', detail: '1.0.0.0 …\n.ip6.arpa.' },
        { id: 'p6', title: 'PTR の答え', detail: '逆引きゾーンに\n登録した名前' }] },
      { id: 'fw', title: '正引きのゾーン', icon: 'globe', nodes: [{ id: 'fa', title: 'A・AAAA', detail: '名前からアドレスを\n引くレコード\n\nPTR とは別に登録される\nA を登録しても\nPTR は自動で作られない' }] }
    ], links: [{ from: 'a4', to: 'n4', label: '逆順に並べる' }, { from: 'n4', to: 'p4', label: 'PTR を検索' }, { from: 'a6', to: 'n6', label: 'ニブルを逆順' }, { from: 'n6', to: 'p6', label: 'PTR を検索' }] }],
    footer: '逆引きの結果は認証の根拠にならない。正引きで同じアドレスに戻ることは、設定の整合性の確認に使える。' },

  { id: '06-dns-18', title: 'SRV の項目と接続までの二段の解決', message: 'SRV で候補を選び、対象の A/AAAA を別に引いてから接続する',
    blocks: [
      { type: 'matrix', labelWidth: 110, rowHeight: 100, columns: [{ title: '所有者名' }, { title: 'priority' }, { title: 'weight' }, { title: 'ポート' }, { title: '対象のホスト名' }], rows: [
        { title: 'SRV の値', cells: ['_ldap._tcp\n.branch.example.test', '10', '20', '389', 'dc01.example.test'] },
        { title: '意味', cells: ['サービス名、プロトコル名、\nドメイン名をつなぐ', '小さい候補から\n試す順位', '同じ優先度の\n中で選ぶ比率', 'サービスが\n待ち受ける番号', 'アドレスは別に\n解決する'] }] },
      { type: 'steps', numbered: true, steps: [
        { title: 'SRV を引く', detail: 'サービス名を含む\n名前で問い合わせる' },
        { title: '候補を選ぶ', detail: 'priority と weight で\nクライアントが選ぶ' },
        { title: '対象を引く', detail: '対象のホスト名の\nA/AAAA を解決する' },
        { title: '接続する', detail: 'port のサービスへ\n接続する', tone: 'ok' }] }
    ], footer: 'SRV が正しくても、対象のアドレスが古ければ接続は失敗する' },

  { id: '06-dns-06', title: '端末内の名前解決と DNS への問い合わせ', message: '端末内のキャッシュや hosts で答えが出れば DNS サーバーへは送らない',
    blocks: [{ type: 'topology', groups: [
      { id: 'pc', title: '端末', icon: M, nodes: [
        { id: 'own', title: '独自の名前解決', detail: 'アプリ独自のキャッシュや\nDNS 実装は別の経路' },
        { id: 'app', title: 'アプリケーション', detail: '接続先の名前を\n決める', icon: 'app-window' },
        { id: 'dnsc', title: 'DNS Client', detail: '名前を組み立てる\nキャッシュと hosts を\n確認する' },
        { id: 'local', title: '端末内の答え', detail: 'キャッシュ・hosts ファイル' }] },
      { id: 'sv', title: 'DNS サーバー', icon: S, nodes: [{ id: 'srv', title: 'DNS サーバー', detail: '端末に設定された\nサーバー', icon: S }] }
    ], links: [{ from: 'app', to: 'own', label: '別の経路', dash: true }, { from: 'app', to: 'dnsc', label: '名前を渡す', n: '1' }, { from: 'dnsc', to: 'local', label: '先に確認', n: '2' }, { from: 'dnsc', to: 'srv', label: 'なければ問い合わせる', n: '3' }] }],
    footer: '要求が見えないとき：端末内のキャッシュと独自の経路も調べる' },

  { id: '06-dns-22', title: '問い合わせる名前の作り方', message: '末尾に点があれば絶対名、点を含めば完全な名前、単一ラベルなら候補を作る',
    blocks: [{ type: 'matrix', labelWidth: 170, rowHeight: 110, columns: [{ title: '末尾に点がある名前' }, { title: '点を含む名前' }, { title: '単一ラベルの名前' }], rows: [
      { title: '例', cells: ['db.lab.example.test.\n末尾に点がある', 'db.example.test\n複数ラベル', 'db\n単一ラベル'] },
      { title: 'DNS Client の扱い', cells: ['絶対名として扱う\n候補を作らない', '完全な名前とみなす\n複数ラベルの名前', '候補を作る\nDNS サフィックスの\n構成に従う'] },
      { title: '問い合わせる名前', cells: ['そのまま問い合わせる\n1つの名前だけ', '完全な名前の問い合わせ\ndb.example.test として', '―'] },
      { title: '候補の作り方', cells: ['―', '―', { title: '検索リストを明示：その順にサフィックスを付ける', detail: '検索リストがない：一次サフィックスなどから作る' }] }
    ] }] },

  { id: '06-dns-12', title: '問い合わせる名前と登録する名前', message: '検索の候補と登録は別の設定で、候補のサフィックスに登録されるとは限らない',
    blocks: [{ type: 'topology', groups: [
      { id: 's', title: '検索：明示したサフィックスを\n順に付けて問い合わせる', icon: 'search', nodes: [
        { id: 's0', title: '短い名前', detail: 'db\nアプリケーションが渡す' },
        { id: 's1', title: '最初の候補', detail: 'db.storage\n.example.test.' },
        { id: 's2', title: '次の候補', detail: 'db.ops\n.example.test.' }] },
      { id: 'r', title: '登録：接続ごとの設定で\n名前とアドレスを書く', icon: 'pen-line', nodes: [
        { id: 'r0', title: 'NIC ごとの設定', detail: '登録する名前と\nアドレスを選ぶ' },
        { id: 'r1', title: 'DNS のレコード', detail: '検索の候補とは別に\n管理される' },
        { id: 'rn', title: '登録しない接続', detail: 'バックアップ用や管理用の\nアドレスは登録しない\n設定にできる' }] }
    ], links: [{ from: 's0', to: 's1', label: '候補を作る' }, { from: 's1', to: 's2', label: '次の候補へ' }, { from: 'r0', to: 'r1', label: '動的登録' }, { from: 's1', to: 'r1', label: '検索の候補と登録は別', dash: true }] }] },

  { id: '06-dns-23', title: '応答がないときの再試行の時点', message: 'DNS サーバーの台数ごとに、開始から何秒の時点でどのサーバーへ送るかが決まる',
    blocks: [{ type: 'timeline', proportional: false, ticks: [[0, '0秒'], [1, '1'], [2, '2'], [4, '4'], [8, '8'], [10, '10秒：打ち切り']], min: 0, max: 10, rows: [
      { title: 'DNS サーバー1台', points: [{ at: 0, title: '第一' }, { at: 1, title: '第一' }, { at: 2, title: '第一' }, { at: 4, title: '第一' }, { at: 8, title: '第一' }] },
      { title: 'DNS サーバー2台', points: [{ at: 0, title: '第一' }, { at: 1, title: '第二' }, { at: 2, title: '第二' }, { at: 4, title: '全サーバー' }, { at: 8, title: '全サーバー' }] },
      { title: 'DNS サーバー3台以上', points: [{ at: 0, title: '第一' }, { at: 1, title: '第二' }, { at: 2, title: '第三' }, { at: 4, title: '全サーバー' }, { at: 8, title: '全サーバー' }] }
    ], scaleNote: '各点の位置が送信の時点。10秒で打ち切る（NIC が1つの場合）' }],
    footer: 'KB が挙げる例：NIC が1つの場合の動作で、複数の NIC や nslookup などのツールでは動作が違う。\n名前がないという応答を受けたときは、再試行せずに処理を止める。' },

  { id: '06-dns-13', title: '複数のインターフェイスを持つ端末の DNS 設定', message: '問い合わせ先は接続ごとに異なり、別のサーバーへ試す動作とは別の仕組み',
    blocks: [
      { type: 'topology', groups: [
        { id: 'pc', title: '端末（2つのインターフェイス）', icon: M, nodes: [{ id: 'ia', title: '接続 A', detail: 'DNS サーバー A と\nサフィックスを設定' }, { id: 'ib', title: '接続 B', detail: 'DNS サーバー B と\nサフィックスを設定' }] },
        { id: 'sv', title: 'DNS サーバー', icon: S, nodes: [{ id: 'sa', title: 'DNS サーバー A', icon: S }, { id: 'sb', title: 'DNS サーバー B', icon: S }] }
      ], links: [{ from: 'ia', to: 'sa', label: '接続 A の問い合わせ' }, { from: 'ib', to: 'sb', label: '接続 B の問い合わせ' }] },
      { type: 'grid', groups: [{ title: '別の仕組み', cols: 2, rowHeight: 100, items: [
        { name: '応答がないとき', detail: '一覧の次のサーバーへ\n問い合わせを試す動作', icon: 'rotate-ccw' },
        { name: '名前に応じた経路の選択', detail: '名前ごとに問い合わせ先を\n決める設定', icon: 'route' }] }] }
    ] },

  { id: '06-dns-01', title: '再帰問い合わせと反復問い合わせ', message: '端末へ返るのは最終回答だけで、再帰 DNS が権威を反復してたどる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'DNS クライアント', icon: M }, { id: 'r', title: '再帰 DNS サーバー', icon: S }, { id: 'u', title: '上位の権威', icon: S }, { id: 'a', title: '対象ゾーンの権威', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: '問い合わせる', detail: '名前と型を指定して\n再帰要求を送る' },
        { id: 'r0', lane: 'r', row: 0, title: '再帰の処理', detail: '上位の権威から順に\nリフェラルをたどる' },
        { id: 'r1', lane: 'r', row: 1, title: '上位の権威へ', detail: '反復問い合わせを送る' },
        { id: 'u1', lane: 'u', row: 1, title: 'リフェラルを返す', detail: '子の NS などを返す' },
        { id: 'r2', lane: 'r', row: 2, title: '対象の権威へ', detail: '反復問い合わせを送る' },
        { id: 'a2', lane: 'a', row: 2, title: '最終回答を返す', detail: '対象の RRset を返す' },
        { id: 'r3', lane: 'r', row: 3, title: 'キャッシュに保存', detail: 'TTL の間保持する' },
        { id: 'c3', lane: 'c', row: 3, title: '回答を受け取る', detail: '最終回答だけが返る', tone: 'ok' }],
      links: [{ from: 'c0', to: 'r0', label: '再帰要求', n: '1' }, { from: 'r0', to: 'r1' }, { from: 'r1', to: 'u1', label: '反復問い合わせ', n: '2', dy: -14 }, { from: 'u1', to: 'r1', label: 'リフェラル', n: '3', dy: 14 }, { from: 'r1', to: 'r2' }, { from: 'r2', to: 'a2', label: '反復問い合わせ', n: '4', dy: -14 }, { from: 'a2', to: 'r2', label: '最終回答', n: '5', dy: 14 }, { from: 'r2', to: 'r3', label: 'TTL の間保持', n: '6' }, { from: 'r3', to: 'c3', label: '回答', n: '7' }] }] },

  { id: '06-dns-24', title: '再帰 DNS が名前を最後まで解決する手順', message: '再帰 DNS がルートヒントから上位の権威、子の権威の順にたどって AAAA を得る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: '端末', icon: M }, { id: 'r', title: '再帰 DNS', icon: S }, { id: 'a', title: '権威 DNS', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: '名前を問い合わせる', detail: 'api.team.example\n.test. の AAAA' },
        { id: 'r0', lane: 'r', row: 0, title: '解決を受け持つ', detail: '権威を持たず\nキャッシュも空' },
        { id: 'r1', lane: 'r', row: 1, title: '上位に問い合わせる', detail: 'ルートヒントから\nexample.test の権威へ' },
        { id: 'a1', lane: 'a', row: 1, title: 'リフェラルを返す', detail: 'team.example.test\nの NS を示す' },
        { id: 'r2', lane: 'r', row: 2, title: '子に問い合わせる', detail: 'team.example.test の\n権威へ AAAA を求める' },
        { id: 'a2', lane: 'a', row: 2, title: 'AAAA を返す', detail: '権威として答える\nTTL を添える', tone: 'ok' }],
      links: [{ from: 'c0', to: 'r0', label: '問い合わせ', n: '1', dy: -14 }, { from: 'r0', to: 'c0', label: '回答', n: '6', dy: 14 }, { from: 'r0', to: 'r1' }, { from: 'r1', to: 'a1', label: '問い合わせ', n: '2', dy: -14 }, { from: 'a1', to: 'r1', label: 'リフェラル', n: '3', dy: 14 }, { from: 'r1', to: 'r2' }, { from: 'r2', to: 'a2', label: '問い合わせ', n: '4', dy: -14 }, { from: 'a2', to: 'r2', label: '回答', n: '5', dy: 14 }] }],
    footer: '得た回答は再帰 DNS のキャッシュに TTL の間残る' },

  { id: '06-dns-26', title: '条件付き転送、スタブゾーン、セカンダリゾーンの違い', message: '相手が止まったとき、手元の写しで答え続けられるのはセカンダリゾーンだけ',
    blocks: [{ type: 'matrix', labelWidth: 150, rowHeight: 100, columns: [{ title: '条件付き転送' }, { title: 'スタブゾーン' }, { title: 'セカンダリゾーン' }], rows: [
      { title: '手元に持つもの', cells: [{ title: '経路の設定だけ', detail: '相手のレコードは\n持たない' }, { title: 'SOA、NS、glue', detail: '権威サーバーへの\n道筋だけ' }, { title: 'ゾーンの全レコード', detail: '読み取り専用の写し' }] },
      { title: '回答の作り方', cells: [{ title: '相手へ尋ねる', detail: '問い合わせのたびに\n転送先へ送る' }, { title: 'NS の権威へ尋ねる', detail: '実際のホスト名は\n権威に問い合わせる' }, { title: '手元の写しで答える', detail: '権威の回答として\n返す' }] },
      { title: '宛先・写しの取り方', cells: [{ title: '設定した宛先', detail: '管理者が書き換える\nまで変わらない' }, { title: '相手から取り直す', detail: '定期的に更新。失敗すると\n古い NS のまま' }, { title: 'ゾーン転送', detail: 'AXFR／IXFR で\n受け取る' }] },
      { title: '相手が止まったとき', cells: [{ title: '答えられない', detail: '手元に写しがない', tone: 'ng' }, { title: '答えられない', detail: '手元のデータだけでは\nホスト名を返せない', tone: 'ng' }, { title: '写しで答え続ける', detail: 'expire まで', tone: 'ok' }] }
    ] }] },

  { id: '06-dns-07', title: '転送先とルートヒントの違い', message: '転送は転送先に解決を任せ、反復問い合わせは再帰 DNS が自分で委任をたどる',
    blocks: [{ type: 'topology', groups: [
      { id: 'fwd', title: '転送：指定した相手に解決を任せる', icon: 'forward', nodes: [{ id: 're1', title: '再帰 DNS', detail: '転送設定に合う名前を\n受け取る', icon: S }, { id: 'fw', title: '転送先 DNS', detail: '再帰処理を引き受けて\n回答を返す', icon: S }] },
      { id: 'ite', title: '反復問い合わせ：ルートヒントから委任をたどる', icon: 'route', nodes: [
        { id: 'rt', title: 'ルートの権威 DNS', detail: '次の委任を示す\nリフェラルを返す', icon: S },
        { id: 're2', title: '再帰 DNS', detail: 'ルートヒントを出発点にする', icon: S },
        { id: 'nx', title: '委任先の権威 DNS', detail: '委任か答えを返す', icon: S }] }
    ], links: [{ from: 're1', to: 'fw', label: '指定した相手へ' }, { from: 're2', to: 'rt', label: 'ルートへ', n: '1' }, { from: 're2', to: 'nx', label: '委任先へ', n: '2' }] }],
    footer: '矢印は問い合わせの向きを表す。委任を返した権威 DNS が、次の問い合わせを送るわけではない。' },

  { id: '06-dns-27', title: '解決の経路を選ぶ順序', message: '当てはまる経路を上から順に探し、当てはまった段で経路が決まる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'ローカルのデータ', detail: '権威データと\nキャッシュで\n結果が出るか' },
      { title: '条件付き転送', detail: '名前に当てはまる\n条件付き転送が\nあるか' },
      { title: '委任', detail: '名前に当てはまる\n委任があるか' },
      { title: '一般の転送先', detail: 'サーバー全体の\n転送先へ送る' },
      { title: 'ルートヒント', detail: '許可されていれば\nルートから\nたどる' }] }],
    footer: '当てはまった段の経路で解決し、クライアントへ回答、否定応答、または失敗を返す。\nForwardDelegations が無効（既定）の条件の順序。DNS Policies などで経路が変わることもある。' },

  { id: '06-dns-29', title: '再帰の有無による応答の違い', message: '再帰を無効にすると外部の名前にはリフェラルを返し、自分のゾーンには権威として答える',
    blocks: [{ type: 'compare', panels: [
      { title: '再帰が有効：外部の名前', flow: [{ title: '問い合わせ', detail: 'www.ietf.org. の A' }, { title: '再帰して解決する', detail: '権威をたどる' }, { title: '回答を返す', detail: 'NOERROR・RA あり\nAnswer は2件', tone: 'ok' }] },
      { title: '再帰を無効：外部の名前', flow: [{ title: '問い合わせ', detail: 'www.w3.org. の A' }, { title: '自分では解決しない', detail: 'ルートの NS を示す' }, { title: '応答を返す', detail: 'NOERROR・RA なし\nAnswer なし・リフェラル', tone: 'warn' }] },
      { title: '再帰を無効：自分のゾーンの名前', flow: [{ title: '問い合わせ', detail: '権威を持つ名前の A' }, { title: '権威として答える', detail: '再帰の有無とは別' }, { title: '回答を返す', detail: 'NOERROR・AA あり\nAnswer は1件', tone: 'ok' }] }
    ] }],
    footer: '権威を持たないゾーンへの問い合わせに、再帰せずルートヒント（NS）だけを返す場合がある。\n断られたかどうかは、応答コードに加えて、RA と、回答の代わりのリフェラルの有無も見て判断する。' },

  { id: '06-dns-41', title: 'ゾーンの種類を決める3つの軸', message: '3つの軸は互いに独立していて、軸ごとに1つずつ選んで組み合わせる',
    blocks: [
      { type: 'grid', groups: [
        { title: '更新と持つ情報', cols: 1, rowHeight: 90, items: [{ name: 'プライマリ', detail: '更新を受け付ける', icon: 'pen-line' }, { name: 'セカンダリ', detail: 'ゾーン転送で受けた写し', icon: 'copy' }, { name: 'スタブ', detail: '相手の権威サーバーの情報', icon: 'file-text' }] },
        { title: '名前空間', cols: 1, rowHeight: 90, items: [{ name: '前方参照（正引き）', detail: 'A・AAAA などで\n名前からアドレスを引く', icon: 'arrow-right' }, { name: '逆引き', detail: 'PTR で\nアドレスから名前を引く', icon: 'arrow-left' }] },
        { title: '保存場所', cols: 1, rowHeight: 90, items: [{ name: 'AD 統合', detail: 'AD DS に保存する\nDNS を兼ねる DC で使う', icon: 'database' }, { name: 'ファイル', detail: 'ゾーンファイルに保存する\n標準のゾーン', icon: 'file' }] }
      ] },
      { type: 'matrix', labelWidth: 170, rowHeight: 60, columns: [{ title: '更新と持つ情報' }, { title: '名前空間' }, { title: '保存場所' }], rows: [
        { title: '組み合わせの例1', cells: ['プライマリ', '逆引き', 'AD 統合'] },
        { title: '組み合わせの例2', cells: ['セカンダリ', '逆引き', 'ファイル'] }] }
    ] },

  { id: '06-dns-30', title: 'セカンダリがゾーンを取得して保つ流れ', message: 'Notify で知らせ、セカンダリが SOA のシリアルを確かめて、新しければ転送を要求する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'p', title: '転送元', icon: S }, { id: 's', title: 'セカンダリ', icon: S }],
      steps: [
        { id: 'p0', lane: 'p', row: 0, title: '更新を受け付ける', detail: 'シリアルが増える' },
        { id: 's0', lane: 's', row: 0, title: 'Notify を受ける', detail: 'レコードは届かない' },
        { id: 's1', lane: 's', row: 1, title: 'SOA を確認する', detail: 'シリアルを比べる' },
        { id: 'p1', lane: 'p', row: 1, title: 'SOA を返す', detail: '転送元のシリアル' },
        { id: 's2', lane: 's', row: 2, title: '転送を要求する', detail: '転送元のほうが新しい' },
        { id: 'p2', lane: 'p', row: 2, title: '差分か全体を送る', detail: 'IXFR か AXFR', tone: 'ok' }],
      links: [{ from: 'p0', to: 's0', label: 'Notify', n: '1' }, { from: 's0', to: 's1' }, { from: 's1', to: 'p1', label: 'SOA の確認', n: '2', bi: true }, { from: 's1', to: 's2' }, { from: 's2', to: 'p2', label: '転送', n: '3', bi: true }] }],
    footer: 'Notify が届かないとき：セカンダリは refresh の間隔で転送元の SOA を確認する。転送に失敗すると retry の間隔でやり直し、\nexpire まで連絡がとれなければ、古い写しで権威として答えるのをやめる。' },

  { id: '06-dns-08', title: 'DNS ゾーン転送と AD 統合ゾーンの複製', message: '標準ゾーンはゾーン転送、AD 統合ゾーンは AD DS の複製で写しを届ける',
    blocks: [{ type: 'topology', groups: [
      { id: 'std', title: '標準ゾーン：更新を受け付けるのは\nプライマリの1台', icon: 'file', nodes: [
        { id: 'pri', title: 'プライマリ DNS', detail: '更新を受け付ける', icon: S },
        { id: 'sec', title: 'セカンダリ DNS', detail: '読み取り専用の写し', icon: S },
        { id: 'sn', title: 'シリアルで更新を判断', detail: 'セカンダリが転送元の\nSOA のシリアルと\n自分の写しを比べる' }] },
      { id: 'ad', title: 'AD 統合ゾーン：書き込み可能な DC の\nどれもが更新を受け付ける', icon: 'database', nodes: [
        { id: 'dca', title: 'DNS を兼ねる DC', detail: '更新を受け付ける', icon: S },
        { id: 'dcb', title: '同じ NC を持つ DC', detail: 'こちらも更新を受け付ける', icon: S },
        { id: 'sc2', title: '標準のセカンダリ', detail: 'AD 統合でないゾーン', icon: S }] }
    ], links: [{ from: 'pri', to: 'sec', label: 'AXFR／IXFR' }, { from: 'dca', to: 'dcb', label: 'AD DS の複製', bi: true }, { from: 'dcb', to: 'sc2', label: 'ゾーン転送' }] }],
    footer: 'DC から標準のセカンダリへ転送する構成もあり、この場合は2つの仕組みがつながる' },

  { id: '06-dns-31', title: 'AD 統合ゾーンの保存場所と複製の届く範囲', message: '保存場所で、データが届く DC が決まる',
    blocks: [{ type: 'matrix', labelWidth: 280, rowHeight: 100, columns: [{ title: 'DNS を兼ねる DC（同じドメイン）' }, { title: 'DNS を兼ねない DC（同じドメイン）' }, { title: 'DNS を兼ねる DC（別のドメイン）' }], rows: [
      { title: 'DomainDnsZones\nドメインの範囲のゾーン\n（アプリケーション NC）', cells: [{ title: '届く', tone: 'ok' }, '届かない', '届かない'] },
      { title: 'ForestDnsZones\nフォレストの範囲のゾーン\n（アプリケーション NC）', cells: [{ title: '届く', tone: 'ok' }, '届かない', { title: '届く', tone: 'ok' }] },
      { title: 'ドメイン NC\n旧方式の保存先\nMicrosoftDNS コンテナー', cells: [{ title: '届く', tone: 'ok' }, { title: '届く', tone: 'ok' }, '届かない'] }
    ] }] },

  { id: '06-dns-33', title: '支店の RODC が受け持つ範囲', relabel: { 'AD DSの複製': '複製' }, message: 'RODC はゾーンを変更できず、更新は書き込み可能な DC で成功し一方向の複製で届く',
    blocks: [{ type: 'topology', groups: [
      { id: 'hub', title: '本社（ハブ）', icon: 'building', nodes: [{ id: 'wdc', title: '書き込み可能な DC', detail: 'DNS サーバーを兼ねる', icon: S }] },
      { id: 'br', title: '支店', icon: 'building-2', nodes: [{ id: 'cl', title: '支店の端末', detail: '新しい名前を登録する', icon: M }, { id: 'rodc', title: 'RODC の DNS サーバー', detail: '既存のレコードに答える', icon: S }] }
    ], links: [{ from: 'cl', to: 'rodc', label: '問い合わせ', n: '1' }, { from: 'cl', to: 'wdc', label: '更新', n: '2' }, { from: 'wdc', to: 'rodc', label: '複製', n: '3' }] }],
    footer: '更新の結果は、一方向の AD DS の複製で RODC に届く。\nWAN が切れたとき：既存の名前には答えられる。新しいレコードを書き込んで保持することはできない。' },

  { id: '06-dns-43', title: 'UPDATE の結果と応答コード', message: '応答コードは前提条件の評価の結果と、それ以外の拒否や失敗に分かれる',
    blocks: [
      { type: 'verdicts', head: ['前提条件の評価の結果', '応答コード'], rows: [
        { cause: 'すべて成り立つ', detail: '1つの要求が適用される', icon: 'circle-check', ok: true, verdict: 'NOERROR', vdetail: '' },
        { cause: 'あるはずの名前がない', detail: '前提：名前がレコードを持つ', icon: 'search-x', ok: false, verdict: 'NXDOMAIN', vdetail: '' },
        { cause: 'ないはずの名前がある', detail: '前提：名前がレコードを持たない', icon: 'copy', ok: false, verdict: 'YXDOMAIN', vdetail: '' },
        { cause: 'ないはずの RRset がある', detail: '前提：RRset が存在しない', icon: 'copy', ok: false, verdict: 'YXRRSET', vdetail: '' },
        { cause: 'あるはずの RRset がない', detail: '前提：RRset が存在する', icon: 'search-x', ok: false, verdict: 'NXRRSET', vdetail: '' }] },
      { type: 'verdicts', head: ['それ以外の拒否と失敗', '応答コード'], rows: [
        { cause: 'ゾーンの外のレコード', detail: '変更するレコードがゾーンの外', icon: 'map-pin-off', ok: false, verdict: 'NOTZONE', vdetail: '' },
        { cause: '更新を受け付けられない', detail: 'そのゾーンの更新先ではない', icon: 'ban', ok: false, verdict: 'NOTAUTH', vdetail: '' },
        { cause: '要求の形式の誤り', detail: '', icon: 'file-x', ok: false, verdict: 'FORMERR', vdetail: '' },
        { cause: 'ポリシーや権限による拒否', detail: '署名のない更新など', icon: 'shield-x', ok: false, verdict: 'REFUSED', vdetail: '' },
        { cause: 'サーバーの処理の失敗', detail: '', icon: 'circle-alert', ok: false, verdict: 'SERVFAIL', vdetail: '' }] }
    ], footer: 'FORMERR、REFUSED、SERVFAIL は、名前が重複しているという意味ではない' },

  { id: '06-dns-34', title: '端末が更新先を見つける手順', message: '自分の FQDN の SOA で更新先を知り、失敗するとゾーンの NS で試し直す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: M }, { id: 's', title: 'DNS サーバー', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'SOA を問い合わせる', detail: '自分の FQDN を名前にする' },
        { id: 's0', lane: 's', row: 0, title: 'SOA を返す', detail: 'ゾーン名と主サーバー名' },
        { id: 'c1', lane: 'c', row: 1, title: '主サーバーへ更新', detail: '主サーバー名の\nアドレスを解決して送る' },
        { id: 's1', lane: 's', row: 1, title: '更新を受け付ける', detail: 'AD 統合ゾーンでは応答した\nDC 自身が主サーバー' },
        { id: 'c2', lane: 'c', row: 2, title: 'NS で試し直す', detail: '一覧の各サーバーへ\n順に SOA を問い合わせる' },
        { id: 's2', lane: 's', row: 2, title: 'NS の一覧を返す', detail: 'ゾーンの権威サーバー' }],
      links: [{ from: 'c0', to: 's0', label: 'SOA', n: '1', dy: -14 }, { from: 's0', to: 'c0', label: 'ゾーンと主サーバー', n: '2', dy: 14 }, { from: 'c0', to: 'c1' }, { from: 'c1', to: 's1', label: 'UPDATE', n: '3', dy: -14 }, { from: 's1', to: 'c1', label: '成功か失敗', n: '4', dy: 14 }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 's2', label: 'NS の問い合わせ', n: '5', dy: -14 }, { from: 's2', to: 'c2', label: 'NS の一覧', n: '6', dy: 14 }] }],
    footer: 'AD 統合ゾーンでは、応答した DC が自分の名前を主サーバー名として返せるので、更新先は固定の1台に限られない' },

  { id: '06-dns-02', title: 'セキュア動的更新とディレクトリ保存', message: 'TKEY と TSIG で署名した更新が評価を通ると AD DS に保存され、複製で届く',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: '更新する端末', icon: M }, { id: 'd', title: 'DNS サーバー（DC）', icon: S }, { id: 'p', title: 'ほかの DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: '更新を送る', detail: '署名なし' },
        { id: 'd0', lane: 'd', row: 0, title: '拒否する', detail: 'Refused を返す', tone: 'ng' },
        { id: 'c1', lane: 'c', row: 1, title: 'TKEY を送る', detail: 'コンテキストの交渉' },
        { id: 'd1', lane: 'd', row: 1, title: '認証する', detail: 'Kerberos を使う' },
        { id: 'c2', lane: 'c', row: 2, title: '署名付きで更新', detail: 'TSIG を付ける' },
        { id: 'd2', lane: 'd', row: 2, title: '評価する', detail: '署名・ACL・前提条件' },
        { id: 'd3', lane: 'd', row: 3, title: 'ディレクトリに保存', detail: 'dnsNode の dnsRecord' },
        { id: 'p3', lane: 'p', row: 3, title: '複製で受け取る', detail: '同じ NC を持つ DC', tone: 'ok' }],
      links: [{ from: 'c0', to: 'd0', label: 'UPDATE', n: '1', bi: true }, { from: 'c0', to: 'c1' }, { from: 'c1', to: 'd1', label: 'TKEY', n: '2', bi: true }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'd2', label: 'UPDATE', n: '3' }, { from: 'd2', to: 'd3', label: '通ると確定' }, { from: 'd3', to: 'p3', label: 'AD DS の複製', n: '4' }] }],
    footer: 'DNSSEC とは別の機構である' },

  { id: '06-dns-35', title: 'DHCP サーバーの代行登録と名前の所有者', message: '最初に登録したアカウントが所有者になり、DHCP には更新専用のアカウントを設定する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: '端末', icon: M }, { id: 'd', title: 'DNS サーバー', icon: S }, { id: 'h', title: 'DHCP サーバー', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'A を登録する', detail: 'client01の名前' },
        { id: 'd0', lane: 'd', row: 0, title: '所有者を決める', detail: '最初の登録者が所有者' },
        { id: 'd1', lane: 'd', row: 1, title: '拒否する', detail: 'ACL にない主体はできない', tone: 'ng' },
        { id: 'h1', lane: 'h', row: 1, title: '同じ名前を更新', detail: 'DHCP サーバーが代行' },
        { id: 'd2', lane: 'd', row: 2, title: '同じ主体の所有', detail: 'どの DHCP でも同じ', tone: 'ok' },
        { id: 'h2', lane: 'h', row: 2, title: '専用アカウント', detail: '更新専用の資格情報' }],
      links: [{ from: 'c0', to: 'd0', label: 'UPDATE', n: '1' }, { from: 'd0', to: 'd1' }, { from: 'h1', to: 'd1', label: 'UPDATE', n: '2' }, { from: 'd1', to: 'd2' }, { from: 'h2', to: 'd2', label: 'UPDATE', n: '3' }] }],
    footer: 'DnsUpdateProxy は名前の保護を外す：メンバーが作った名前は保護されず、別の主体に先に更新されると所有者を取られる。\nDHCP サーバーには DNS 更新専用のユーザーアカウントを設定して所有者を統一する。' },

  { id: '06-dns-36', title: 'タイムスタンプが古くなるまでの時間', message: 'No-refresh 間隔の後の Refresh 間隔に何も届かないと、古いと判定される',
    blocks: [{ type: 'timeline', min: 0, max: 7, ticks: [[0, '10月1日 0時'], [3, '10月4日 0時'], [7, '10月8日 0時']], rows: [
      { title: 'No-refresh 間隔', note: '3日（例）', points: [{ at: 0.2, title: '同じ値の refresh', detail: 'タイムスタンプは\n進まない' }, { at: 1.8, title: '値を変える update', detail: 'タイムスタンプが\n新しくなる' }] },
      { title: 'Refresh 間隔', note: '4日（例）', points: [{ at: 4, title: 'この間に届く refresh', detail: 'タイムスタンプが新しくなり\nno-refresh が再び始まる' }, { at: 7, title: '何も届かない', detail: '古いと判定され\n削除の候補になる', tone: 'ng' }] }
    ], scaleNote: '時間軸は例（No-refresh 3日、Refresh 4日）' }],
    footer: '実際に削除されるのは、サーバーの scavenging とゾーンの Aging が有効で、\n清掃の処理が実行され、ゾーンがその条件を満たしたときである。' },

  { id: '06-dns-46', title: 'レコードが削除されるための条件', message: '5つの条件がすべてそろったときだけ、scavenging が値を削除する',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'サーバー側で\nscavenging が有効' },
      { title: 'ゾーンで\nAging が有効' },
      { title: 'タイムスタンプが0でない', detail: '動的レコード' },
      { title: 'no-refresh 間隔と\nrefresh 間隔を足した\n時刻を過ぎている', detail: 'タイムスタンプから数える' },
      { title: 'ゾーンの AvailForScavenge\nTime を過ぎている' }] }],
    footer: '次の5つがすべてそろったとき、清掃の処理がその値を取り除く。どれか1つでも欠けると、その値は削除されない。\nAD 統合ゾーンの複製は、古いレコードをそのまま複製するだけで、自分では削除しない。', footerStrong: true },

  { id: '06-dns-19', title: 'DNS メッセージの構成', message: '12バイトのヘッダーと4つの区画からなり、区画のレコード数はヘッダーに書かれている',
    blocks: [
      { type: 'grid', groups: [{ title: 'ヘッダー（12バイトの固定長）', cols: 6, rowHeight: 100, items: [
        { name: 'ID', detail: '要求と応答を\n結び付ける', icon: 'hash' },
        { name: 'フラグ', detail: 'QR・AA・TC・RD\nRA・応答コード', icon: 'flag' },
        { name: 'Question 数', detail: '各区画の\nレコード数', icon: 'list-ordered' },
        { name: 'Answer 数', detail: '各区画の\nレコード数', icon: 'list-ordered' },
        { name: 'Authority 数', detail: '各区画の\nレコード数', icon: 'list-ordered' },
        { name: 'Additional 数', detail: '各区画の\nレコード数', icon: 'list-ordered' }] }] },
      { type: 'matrix', labelWidth: 150, rowHeight: 75, columns: [{ title: '区画の役割' }, { title: '入るもの' }], rows: [
        { title: 'Question', cells: ['問い合わせ', '問い合わせる名前、型、クラス'] },
        { title: 'Answer', cells: ['回答', '問い合わせへの回答そのもののレコード'] },
        { title: 'Authority', cells: ['権威・委任', '権威や委任に関する情報（リフェラルの NS、否定応答の SOA など）'] },
        { title: 'Additional', cells: ['補助の情報', '回答の処理に必要な補助の情報（NS 名のアドレスである glue など）'] }] }
    ] },

  { id: '06-dns-20', title: '応答の種類と区画の中身', message: '応答の種類は、Answer・Authority・応答コード・AA フラグを合わせて見分ける',
    blocks: [{ type: 'matrix', labelWidth: 140, rowHeight: 85, columns: [{ title: '権威の最終回答' }, { title: 'リフェラル' }, { title: '否定応答' }], rows: [
      { title: 'Answer', cells: ['レコードが入る', '空', '空'] },
      { title: 'Authority', cells: ['空', { title: '子ゾーンの NS', detail: 'Additional に glue' }, 'ゾーンの SOA'] },
      { title: '応答コード', cells: ['NOERROR', 'NOERROR', { title: 'NXDOMAIN', detail: 'NODATA は NOERROR' }] },
      { title: 'AA フラグ', cells: [{ title: '1', detail: '権威の回答' }, { title: '0', detail: '権威の回答ではない' }, { title: '1', detail: '権威の回答' }] }
    ] }],
    footer: '最終回答は子ゾーンの権威、リフェラルは親ゾーンの権威が返し、否定応答は権威が「ない」と返す。\nキャッシュから返す回答は、AA が0、RA が1で、TTL は残り時間になる。' },

  { id: '06-dns-21', title: 'UDP で収まらない応答の TCP 取り直しと EDNS', message: '収まらない応答は TC で切り詰められ TCP で取り直し、EDNS なら UDP のまま届く',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: M }, { id: 's', title: 'DNS サーバー', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'UDP で問い合わせる', detail: 'EDNS なし\n応答は512バイトまで' },
        { id: 's0', lane: 's', row: 0, title: '切り詰めて返す', detail: 'Answer は一部だけ\nTC フラグを立てる' },
        { id: 'c1', lane: 'c', row: 1, title: 'TCP で取り直す', detail: '同じ問い合わせを\nTCP 53番で送る' },
        { id: 's1', lane: 's', row: 1, title: '全件を返す', detail: 'Answer にすべての\nレコードが入る' },
        { id: 'c2', lane: 'c', row: 2, title: 'EDNS で問い合わせる', detail: 'OPT で受信できる\nサイズを伝える' },
        { id: 's2', lane: 's', row: 2, title: 'UDP のまま返す', detail: '伝えたサイズに\n収まれば届く', tone: 'ok' }],
      links: [{ from: 'c0', to: 's0', label: 'UDP 53番', n: '1', dy: -14 }, { from: 's0', to: 'c0', label: 'TC 付きの応答', n: '2', dy: 14 }, { from: 'c0', to: 'c1', label: 'TC を見て' }, { from: 'c1', to: 's1', label: 'TCP 53番', n: '3', dy: -14 }, { from: 's1', to: 'c1', label: '全件の応答', n: '4', dy: 14 }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 's2', label: 'OPT 付き', n: '5', dy: -14 }, { from: 's2', to: 'c2', label: '全件の応答', n: '6', dy: 14 }] }] },

  { id: '06-dns-47', title: '接続先を選ぶ主体の違い', message: '接続先を選ぶ主体は、DNS サーバー、クライアント、接続を受けた装置で違う',
    blocks: [{ type: 'topology', groups: [
      { id: 'd', title: 'DNS サーバーが決める', icon: S, nodes: [
        { id: 'rr', title: 'round robin', detail: '回答の順を回転させる' },
        { id: 'zs', title: 'ゾーンスコープの重み', detail: 'どのスコープから\n答えるかを選ぶ' },
        { id: 'sp', title: 'subnet prioritization', detail: '送信元と同じサブネットの\nアドレスを先頭に置く' }] },
      { id: 'c', title: 'クライアントが決める', icon: M, nodes: [
        { id: 'sw', title: 'SRV の weight', detail: '同じ優先度の候補から\n比率で選ぶ' },
        { id: 'ar', title: 'アドレスの並べ替え', detail: '返された順に\n接続するとは限らない' }] },
      { id: 'l', title: '接続を受けた装置が決める', icon: 'network', nodes: [{ id: 'lb', title: 'ロードバランサー', detail: '接続を振り分ける' }] }
    ], links: [{ from: 'rr', to: 'sw', n: '1' }, { from: 'sw', to: 'lb', n: '2' }] }],
    footer: '「DNS 負荷分散」と一語で呼ばない。どの機構も、選ぶ主体、ヘルスチェックの有無、設定の更新の単位、キャッシュの影響が違う。\nround robin は、止まったサーバーのアドレスも順番が来れば先頭に返す。' },

  { id: '06-dns-37', title: 'ポリシーのある DC だけが答えを分ける', message: 'ポリシーを設定した DC だけが、サブネットで既定と internal のスコープを分ける',
    blocks: [{ type: 'topology', groups: [
      { id: 'b1', title: 'ポリシーを設定した DC：\nサブネットで答えを分ける', icon: S, nodes: [
        { id: 'c0', title: 'クライアント端末', detail: '10.10.10.190', icon: M },
        { id: 's0', title: 'サブネットに一致', detail: 'internal スコープから答える' },
        { id: 'a0', title: '192.0.2.81', detail: 'www の A', tone: 'ok' }] },
      { id: 'b2', title: 'ポリシーを設定した DC：\n同じポリシー', icon: S, nodes: [
        { id: 'c1', title: 'メンバーサーバー', detail: '10.10.10.163', icon: S },
        { id: 's1', title: 'サブネットに一致しない', detail: '既定のスコープから答える' },
        { id: 'a1', title: '192.0.2.80', detail: 'www の A', tone: 'ok' }] },
      { id: 'b3',       title: '2台目の DC（dc02）\nポリシーなし', icon: S, nodes: [
        { id: 'c2', title: 'クライアント端末', detail: '10.10.10.190', icon: M },
              { id: 's2', title: 'ポリシーがない', detail: '既定のスコープから答える\nゾーンとスコープは複製で届く' },
        { id: 'a2', title: '192.0.2.80', detail: 'www の A', tone: 'ok' }] }
    ], links: [{ from: 'c0', to: 's0', label: '問い合わせ', n: '1' }, { from: 's0', to: 'a0', label: '答え' }, { from: 'c1', to: 's1', label: '問い合わせ', n: '2' }, { from: 's1', to: 'a1', label: '答え' }, { from: 'c2', to: 's2', label: '問い合わせ', n: '3' }, { from: 's2', to: 'a2', label: '答え' }] }],
    footer: 'どの列も www.sb.example.test の A を問い合わせる。ポリシーは AD DS の複製の対象ではない。' },

  { id: '06-dns-38', title: 'DNSSEC の信頼の連鎖', message: '信頼アンカーから DS、DNSKEY、RRSIG の順にたどり、データの改ざんを判断する',
    blocks: [
      { type: 'topology', groups: [
        { id: 'gv', title: '検証する側', icon: 'shield-check', nodes: [{ id: 'ta', title: '信頼アンカー', detail: '検証する側が\n信頼する鍵', icon: 'key-round' }] },
        { id: 'gp', title: '親ゾーン', icon: 'globe', nodes: [{ id: 'ds', title: 'DS', detail: '子の鍵の\nダイジェスト', icon: 'fingerprint-pattern' }] },
        { id: 'gc', title: '子ゾーン', icon: 'globe', nodes: [{ id: 'dk', title: 'DNSKEY', detail: '公開鍵\nDS が指す', icon: 'key-round' }, { id: 'rs', title: 'RRSIG', detail: '署名の値と\n有効期間', icon: 'pen-line' }, { id: 'rr', title: 'A（RRset）', detail: '署名の対象', icon: 'file-text' }] }
      ], links: [{ from: 'ta', to: 'ds', label: '信頼', n: '1' }, { from: 'ds', to: 'dk', label: '指す', n: '2' }, { from: 'dk', to: 'rs', label: '署名', n: '3' }, { from: 'rs', to: 'rr', label: '対象', n: '4' }] },
      { type: 'grid', groups: [{ title: '連鎖が崩れたときと、検証を行う場所', tone: 'weak', cols: 2, rowHeight: 180, items: [
        { name: '連鎖が崩れたとき', detail: '検証に失敗するのは、次のとき。\n・上位の DS と子の DNSKEY が合わない\n・署名の期限が切れている\n・検証する側の時計が大きくずれている\n検証する再帰 DNS サーバーは SERVFAIL を返し、\nデータが正しくても名前が引けなくなる。', icon: 'circle-alert' },
        { name: 'Windows の DNS クライアントは検証しない', detail: '検証は、信頼アンカーを持つ\n再帰 DNS サーバーが行う。\nクライアントが検証済みの回答を求めるかどうかは、\n名前解決ポリシー（NRPT）の設定で決まる。', icon: M }] }] }
    ] },

  { id: '06-dns-44', title: 'NSEC と NSEC3 の連鎖', message: 'NSEC は名前を順に連ね、存在しない名前や型を証明するが、連鎖から名前がわかる',
    blocks: [{ type: 'topology', groups: [
      { id: 'pr', title: 'NSEC で分かること', icon: 'info', nodes: [
        { id: 'p1', title: '型がない', detail: '型の一覧に A があり AAAA がない\n→ 名前はあるが AAAA はない' },
        { id: 'p2', title: '名前がない', detail: 'host01と www の間に入る名前は\n存在しない（例：mail）' },
        { id: 'p3', title: '名前がわかる', detail: '連鎖をたどると\n名前が次々にわかる' }] },
      { id: 'ns', title: 'NSEC：名前を順に並べ、\nそれぞれが次の名前を指す', icon: 'link', nodes: [
        { id: 'n0', title: '@', detail: 'ゾーンの頂点' }, { id: 'n1', title: 'host01', detail: '型の一覧：A' }, { id: 'n2', title: 'www', detail: '型の一覧：A' }, { id: 'n3', title: '@', detail: 'ここで先頭に戻る' }] },
      { id: 'g3', title: 'NSEC3：名前のハッシュ値を\n順に並べる', icon: 'hash', nodes: [
        { id: 'h0', title: 'ハッシュ値 A', detail: '名前から計算した値' }, { id: 'h1', title: 'ハッシュ値 B', detail: '名前から計算した値' }, { id: 'h2', title: 'ハッシュ値 C', detail: '名前から計算した値' }, { id: 'h3', title: 'ハッシュ値 A', detail: 'ここで先頭に戻る' }] }
    ], links: [{ from: 'p1', to: 'n1', dash: true }, { from: 'p2', to: 'n1', dash: true }, { from: 'p2', to: 'n2', dash: true }, { from: 'p3', to: 'n3', dash: true }, { from: 'n0', to: 'n1', label: '次の名前' }, { from: 'n1', to: 'n2', label: '次の名前' }, { from: 'n2', to: 'n3', label: '次の名前' }, { from: 'h0', to: 'h1', label: '次の値' }, { from: 'h1', to: 'h2', label: '次の値' }, { from: 'h2', to: 'h3', label: '次の値' }] }],
    footer: 'ハッシュ値にしても、推測しやすい名前は候補を試せば突き止められる。図の名前は例である。' },

  { id: '06-dns-45', title: 'セキュア動的更新、DNSSEC、DNS ポリシーの役割', message: '3つは別の脅威に対する別の機構で、1つの「セキュアな DNS」としてまとめない',
    blocks: [{ type: 'matrix', labelWidth: 150, rowHeight: 105, columns: [{ title: 'セキュア動的更新' }, { title: 'DNSSEC' }, { title: 'DNS ポリシー' }], rows: [
      { title: '扱うこと', cells: ['だれがレコードを\n書き換えられるか', '返したデータが途中で\n改ざんされていないか', 'どの問い合わせに\nどう答えるか'] },
      { title: '働く場所', cells: ['更新の受け付け\n（認証と ACL の評価）', '応答のデータ\n（署名と検証）', 'サーバーが返す答え\n（条件とスコープ）'] },
      { title: '本章の節', cells: ['2.8.6節〜2.8.8節', '3.3節', '3.2.2節〜3.2.4節'] }] }],
    footer: '1つの「セキュアな DNS」にまとめると、DNSSEC を導入したので不正な更新も防げる、といった誤った判断につながる。\n何を守りたいのかを決めてから、それに合う機構を選ぶ。', footerStrong: true },

  { id: '06-dns-10', title: '旧 DNS の WINS 参照', message: '旧 DNS サーバーは WINS 参照で、DNS にない名前を WINS に問い合わせた（歴史的な機構）',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: '端末', icon: M }, { id: 'd', title: '旧 DNS サーバー', icon: S }, { id: 'w', title: 'WINS サーバー', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: '名前を問い合わせる', detail: 'DNS 名の A' },
        { id: 'd0', lane: 'd', row: 0, title: 'ゾーンを調べる', detail: 'ローカルにない名前は\nWINS 参照の設定へ' },
        { id: 'd1', lane: 'd', row: 1, title: 'WINS を参照する', detail: 'ホスト部分を\nNetBIOS 名として送る' },
        { id: 'w1', lane: 'w', row: 1, title: '名前を検索する', detail: '対応する\nアドレスを返す' },
        { id: 'c2', lane: 'c', row: 2, title: '回答を受け取る', detail: 'DNS の応答', tone: 'ok' },
        { id: 'd2', lane: 'd', row: 2, title: '回答を返す', detail: 'WINS の結果を\nDNS の応答にする' }],
      links: [{ from: 'c0', to: 'd0', label: '問い合わせ', n: '1' }, { from: 'd0', to: 'd1' }, { from: 'd1', to: 'w1', label: 'WINS 参照', n: '2', dy: -14 }, { from: 'w1', to: 'd1', label: 'アドレス', n: '3', dy: 14 }, { from: 'd1', to: 'd2' }, { from: 'd2', to: 'c2', label: 'DNS の応答', n: '4' }] }],
    footer: '現在の AD の DC 探索は DNS の SRV を使い、この仕組みでは代わりにならない' },

  { id: '06-dns-28', title: '再帰全体の時間枠と転送先ごとの待ち時間', message: '再帰全体8秒・転送先ごと3秒だと、3台目の途中で枠が尽きて SERVFAIL を返す',
    blocks: [{ type: 'timeline', min: 0, max: 12, ticks: [[0, '0秒'], [3.5, '3.5'], [7.5, '7.5'], [8, '8秒'], [11.5, '11.5秒']], rows: [
      { title: 'サーバー全体', points: [{ at: 0, title: 'RecursionTimeout', detail: '再帰全体で8秒' }, { at: 8, title: '8秒', detail: '全体の枠が尽きる', tone: 'warn' }] },
      { title: '転送先ごと', points: [{ at: 0, title: '転送先1', detail: '3秒待ち、3.5秒で\n次の転送先へ' }, { at: 3.5, title: '転送先2', detail: '3秒待ち、4秒で\n次の転送先へ' }, { at: 7.5, title: '転送先3', detail: '待つ途中の8秒で\n全体の枠が尽きる', tone: 'warn' }, { at: 11.5, title: 'SERVFAIL', detail: '4台目以降にも\nルートヒントにも\n進まない', tone: 'ng' }] }
    ], scaleNote: '転送先5台の例（KB 2834250 の既定値の例）。SERVFAIL は次の転送先を試す時点' }],
    footer: '時間枠は別々の設定：RecursionTimeout は再帰全体、ForwardingTimeout は一般の転送先1台ごとの待ち時間である。\nForwarderTimeout は条件付き転送ゾーンの転送先を試す時間の枠で、名前は似ていても別の設定である。' },

  { id: '06-dns-09', title: 'AD 統合ゾーンでレコードが保存される場所', message: 'dnsZone の下に名前ごとの dnsNode があり、dnsRecord 属性がレコードの値を1件ずつ持つ',
    blocks: [{ type: 'topology', groups: [
      { id: 'zn', title: 'dnsNode（名前ごと）', icon: 'folder-tree', nodes: [
        { id: 'n1', title: 'DC=@', detail: 'dnsNode（ゾーンの頂点）' },
        { id: 'n2', title: 'DC=_ldap._tcp', detail: 'dnsNode（SRV の名前）' },
        { id: 'n3', title: 'DC=web01', detail: 'dnsNode（ホスト名）' }] },
      { id: 'at', title: 'dnsRecord 属性', icon: 'list', nodes: [
        { id: 'a1', title: 'dnsRecord', detail: 'レコードの値を持つ属性' },
        { id: 'a2', title: 'dnsRecord', detail: 'レコードの値を持つ属性' },
        { id: 'a3', title: 'dnsRecord', detail: '多値の属性（値が2件）' }] },
      { id: 'vl', title: 'レコードの値', icon: 'file-text', nodes: [{ id: 'v1', title: 'A 192.0.2.41' }, { id: 'v2', title: 'A 192.0.2.42' }] }
    ], links: [{ from: 'n1', to: 'a1', label: '属性', dash: true }, { from: 'n2', to: 'a2', label: '属性', dash: true }, { from: 'n3', to: 'a3', label: '属性', dash: true }, { from: 'a3', to: 'v1', dash: true }, { from: 'a3', to: 'v2', dash: true }] }],
    footer: '対象の NC（DNS の複製範囲）にゾーンを表す dnsZone があり、その下に名前ごとの dnsNode がある。線はディレクトリ内の包含関係と属性の保持を表す。' },

  { id: '06-dns-32', title: 'dnsRecord 属性の保存形式', message: 'Serial はリトルエンディアンだが TtlSeconds だけがビッグエンディアンで保存される',
    blocks: [
      { type: 'matrix', labelWidth: 110, rowHeight: 85, columns: [{ title: 'DataLength' }, { title: 'Type' }, { title: 'Version' }, { title: 'Rank' }, { title: 'Flags' }], rows: [
        { title: '値', cells: ['04 00', '01 00', '05', 'F0', '00 00'] },
        { title: '意味', cells: ['Data の長さ\n例：4バイト', 'レコードの型\n例：A', '保存形式の版\n仕様では0x05', 'データの出所\n権威ゾーンのデータ', 'フラグ'] }] },
      { type: 'matrix', labelWidth: 110, rowHeight: 85, columns: [{ title: 'Serial' }, { title: 'TtlSeconds' }, { title: 'Reserved' }, { title: 'TimeStamp' }, { title: 'Data' }], rows: [
        { title: '値', cells: ['53 00 00 00', { title: '00 00 0E 10', tone: 'warn' }, '00 00 00 00', '00 00 00 00', 'C0 00 02 2A'] },
        { title: '意味', cells: ['リトルエンディアン\n0x53（83）', 'ビッグエンディアン\n3600秒', '予約', '0は静的に\n登録したレコード', '型ごとの RDATA\nA は192.0.2.42'] }] }
    ], footer: '例：web01の A レコードの値（28バイト）。DataLength、Type、Version、Rank、Flags、Serial、TtlSeconds、Reserved、TimeStamp、Data の順に並ぶ' },

  { id: '06-dns-42', title: 'UPDATE メッセージの区画と適用の規則', message: '前提条件をすべて満たしたときだけ変更を適用し、満たさなければ何も変更しない',
    blocks: [
      { type: 'matrix', labelWidth: 90, rowHeight: 62, columns: [{ title: '通常の問い合わせ' }, { title: 'UPDATE' }], rows: [
        { title: '1', cells: ['Question', 'Zone：更新するゾーン'] },
        { title: '2', cells: ['Answer', 'Prerequisite：前提条件'] },
        { title: '3', cells: ['Authority', 'Update：追加や削除をするレコード'] },
        { title: '4', cells: ['Additional', 'Additional：署名などの補助の情報'] }] },
      { type: 'topology', groups: [
        { id: 'b', title: '適用の規則：前提条件を満たしたときだけ変更する', icon: 'list-checks', nodes: [{ id: 'ev', title: '前提条件を評価する', detail: '1つの UPDATE の中で\n条件と変更を一度に扱う' }] },
        { id: 'r', title: '結果', icon: 'circle-check', nodes: [{ id: 'ok', title: '変更をすべて適用する', tone: 'ok' }, { id: 'ng', title: '何も変更しない', detail: '一部だけが適用されることはない', tone: 'ng' }] }
      ], links: [{ from: 'ev', to: 'ok', label: 'すべて成立' }, { from: 'ev', to: 'ng', label: 'どれかが不成立' }] }
    ], footer: '左の番号は区画の位置を表す' },

  { id: '06-dns-39', title: '動的更新の6つの段階', message: 'UPDATE の成功の応答が示すのは段階5までで、利用者に見えるのは段階6',
    blocks: [
      { type: 'steps', steps: [
        { title: '1　登録内容を決める', detail: '端末か DHCP サーバーが\nFQDN とアドレスを決める' },
        { title: '2　更新先を見つける', detail: 'SOA で権威ゾーンと\n更新先が分かる' },
        { title: '3　更新先へ届く', detail: '更新先のアドレスを解決し\nネットワークで届く' }] },
      { type: 'steps', steps: [
        { title: '4　署名を確立する', detail: 'セキュリティコンテキストと\n署名を確立する' },
        { title: '5　評価して確定する', detail: '前提条件と ACL を評価し\n変更を確定する' },
        { title: '6　利用者に見える', detail: 'AD 統合ゾーンの複製と\nキャッシュを経て届く', tone: 'ok' }] }
    ], footer: '段階1〜3は更新先を決めて届くまで、段階4〜6は確定して見えるまで。\nA と PTR はそれぞれ別にこの段階をたどる。UPDATE の成功の応答は段階5までを示し、段階6で新しい値が届くことまでは示さない。' },

  { id: '06-dns-40', title: '1つの変更が4つの層に届く時刻', message: '4つの層に届く時刻は別々で、1つの「DNS 複製完了」ではない',
    blocks: [{ type: 'timeline', phases: ['10:00', '10:03', '10:10', '10:20'], rows: [
      { title: '第1の層', note: '更新を受けた DC', spans: [{ cols: 4, title: '新しい値', tone: 'ok' }] },
      { title: '第2の層', note: '複製先の DC', spans: [{ cols: 1, title: '古い値' }, { cols: 3, title: '新しい値', tone: 'ok' }] },
      { title: '第3の層', note: 'resolver のキャッシュ', spans: [{ cols: 2, title: '古い値' }, { cols: 2, title: '新しい値', tone: 'ok' }] },
      { title: '第4の層', note: 'アプリの既存の接続', spans: [{ cols: 3, title: '古い値' }, { cols: 1, title: '新しい値', tone: 'ok' }] }
    ], scaleNote: 'host01のアドレスの変更（例）' }],
    footer: 'アプリの既存の接続は10:20まで古い値に残る。4つの時刻は1つの「DNS 複製完了」ではない。' }
];
