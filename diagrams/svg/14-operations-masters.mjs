// 第14章 操作マスターの図（svgfig の型による定義。2026-12 の試作）。中身は diagrams/src/14-operations-masters.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '14-operations-masters-03', title: '後から解ける競合と解けない競合', message: '競合の結果を後から直せるかどうかで、マルチマスターに任せるか、1台の DC に限るかが決まる',
    blocks: [{ type: 'compare', panels: [
      { title: '通常の属性の更新', sub: '2台の DC が同じ属性を別々の値に書き換える', converge: [{ name: 'DC-1', action: '属性 = A' }, { name: 'DC-2', action: '属性 = B' }],
        result: { ok: true, title: '複製の競合解決で一方の値に決まる', detail: '捨てた値は失われるが、データは矛盾しない' }, verdict: ['後から解ける', '→ どの DC でも更新を受け付け、競合解決に任せる'] },
      { title: 'RID の割り当て', sub: '2台の DC が同じ RID を別々のアカウントに割り当てる', converge: [{ name: 'DC-1', action: 'RID を発行' }, { name: 'DC-2', action: '同じ RID を発行' }],
        result: { ok: false, title: 'SID が重複する', detail: 'ACL に記録済みの SID は、後から付け替えられない' }, verdict: ['後から解けない', '→ 処理する DC を 1台に限る（操作マスター）'] }
    ] }] },

  { id: '14-operations-masters-01', title: '操作マスターの範囲と所有者の保存場所', message: 'フォレストに 2 役、ドメインごとに 3 役、アプリケーション NC ごとにインフラストラクチャマスター',
    blocks: [{ type: 'bands', rows: [
      { title: 'フォレスト', note: 'フォレストに 1つずつ', items: [{ name: 'スキーママスター', detail: '記録先：スキーマ NC のルート', icon: 'database' }, { name: 'ドメイン名前付けマスター', detail: '記録先：構成 NC の Partitions', icon: 'tag' }] },
      { title: 'ドメインごと', note: 'ドメインごとに 1つずつ', items: [{ name: 'PDC エミュレーター', detail: '記録先：ドメイン NC のルート', icon: 'key-round' }, { name: 'RID マスター', detail: '記録先：ドメイン NC の RID Manager$', icon: 'hash' }, { name: 'インフラストラクチャマスター', detail: '記録先：ドメイン NC の Infrastructure', icon: 'link' }] },
      { title: 'アプリケーション NC ごと', note: '例：DNS の NC。5つの役割の一覧には出ない', items: [{ name: 'インフラストラクチャマスター', detail: '記録先：各 NC の Infrastructure', icon: 'link' }] }
    ] }], footer: '所有者は、それぞれの役割に対応する NC のオブジェクトに記録される（属性 fSMORoleOwner）' },

  { id: '14-operations-masters-04', title: '所有者の値が指す NTDS Settings', message: '値は所有者の DC の NTDS Settings の DN。構成 NC のサイトの Servers の下にある',
    blocks: [{ type: 'tree', levels: [['DC=ad,DC=example,DC=com', 'フォレスト ルート'], ['CN=Configuration', '構成 NC'], ['CN=Sites', ''], ['CN=Default-First-Site-Name', 'サイト'], ['CN=Servers', ''], ['CN=DC01', 'DC の名前'], ['CN=NTDS Settings', 'DC のディレクトリ サービス']],
      pointer: { title: '役割のオブジェクト', sub: '例：スキーマ NC のルート', attr: 'fSMORoleOwner', attrNote: '値は DN', label: '所有者の DC の\nNTDS Settings を指す' } }],
    footer: '値の DN は、CN=NTDS Settings から上の階層へたどった名前を左から書いたもの' },

  { id: '14-operations-masters-05', title: 'PDC エミュレーターの所有者を伝える2つの経路', message: '管理ツールが読む属性と、クライアントが引く SRV レコードは別々に伝わり、食い違うことがある',
    blocks: [{ type: 'chains', rowHeight: 150, left: { title: '新しい所有者の DC', icon: S }, rows: [
      { items: [{ title: '所有者の属性を書き換える', detail: 'fSMORoleOwner が\n新しい所有者を指す' }, { title: 'ほかの DC の属性', detail: '複製が届くまでは\n旧所有者を返す', icon: 'database' }, { title: '管理ツール', detail: 'netdom・Get-ADDomain\ndcdiag が表示する', icon: 'terminal' }], links: ['複製', '読む'] },
      { items: [{ title: 'Netlogon が登録する', detail: 'PDC の SRV レコードを\nDNS に登録する' }, { title: 'DNS の SRV レコード', detail: '古い PDC の記録が\n残ることがある', icon: 'globe' }, { title: 'クライアント', detail: 'SRV を引いて\nPDC を探す', icon: 'monitor' }], links: ['登録', '引く'] }
    ], cross: { from: [0, 1], to: [1, 1], label: '食い違うことがある' } }] },

  { id: '14-operations-masters-06', title: 'ドメインの追加と crossRef の登録', message: '登録はドメイン名前付けマスターが受け付け、crossRef が複製で届くまでほかの DC にはドメインが見えない',
    blocks: [{ type: 'lanes', lanes: [{ id: 'n', title: '新しい DC', icon: S }, { id: 'm', title: 'ドメイン名前付けマスター', icon: 'tag' }, { id: 'o', title: 'フォレストのほかの DC', icon: S }],
      steps: [{ id: 'n0', lane: 'n', row: 0, title: 'ドメインを追加', detail: '子ドメインや新しいツリーの最初の DC' }, { id: 'm0', lane: 'm', row: 0, title: '登録を受け付ける', detail: '同じ名前のドメインの\n二重作成を防ぐ' }, { id: 'm1', lane: 'm', row: 1, title: 'crossRef を作る', detail: '構成 NC の CN=Partitions の下' }, { id: 'o1', lane: 'o', row: 1, title: 'crossRef が届く', detail: '構成 NC の複製で受け取る' }, { id: 'o2', lane: 'o', row: 2, title: '新しいドメインが見える', detail: 'crossRef が届くまでは見えない', tone: 'ng' }],
      links: [{ from: 'n0', to: 'm0', label: '登録を要求', n: '1' }, { from: 'm0', to: 'm1' }, { from: 'm1', to: 'o1', label: '構成 NC の複製', n: '2' }, { from: 'o1', to: 'o2' }] }],
    footer: '並行して：信頼関係・DNS の登録・ドメイン SID の決定・最初の DC への 3 役の割り当て' },

  { id: '14-operations-masters-07', title: 'RID の範囲が DC に渡る流れ', message: 'DC は手元の範囲から RID を発行し、残りが少なくなると RID マスターに次の範囲を要求する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'a', title: 'アカウントを作る側', icon: 'user-plus' }, { id: 'd', title: '書き込み可能な DC', icon: S }, { id: 'r', title: 'RID マスターの DC', icon: 'hash' }],
      steps: [{ id: 'a0', lane: 'a', row: 0, title: 'アカウントを作る', detail: 'ユーザーやコンピューターなど' }, { id: 'd0', lane: 'd', row: 0, title: 'RID を発行する', detail: '使用中の範囲から取る\nRID マスターは不要' }, { id: 'd1', lane: 'd', row: 1, title: '残りが少なくなる', detail: 'しきい値を下回ると\n次の範囲を要求する' }, { id: 'r1', lane: 'r', row: 1, title: '範囲を割り当てる', detail: '未割り当ての範囲から\n通常 500個を渡す' }, { id: 'd2', lane: 'd', row: 2, title: '次の範囲を受け取る', detail: '割り当てられた範囲は\nAD の複製で届く' }],
      links: [{ from: 'a0', to: 'd0', label: '作成', n: '1' }, { from: 'd0', to: 'd1' }, { from: 'd1', to: 'r1', label: '範囲を要求', n: '2', dy: -14 }, { from: 'r1', to: 'd1', label: '複製で割り当て', n: '3', dy: 14 }, { from: 'd1', to: 'd2' }] }] },

  { id: '14-operations-masters-08', title: 'RID の範囲を表す 8バイトの値', message: '始まりと終わりを 8バイトの 1つの値に入れる。下位 4バイトが始まり、上位 4バイトが終わり',
    blocks: [{ type: 'split', groups: [
      { title: 'DC の RID Set：rIDAllocationPool', value: '6867652707404', valueNote: 'LDAP で読んだ値（8バイトの整数）', parts: [['1599', '上位 4バイト\n範囲の終わり'], ['1100', '下位 4バイト\n範囲の始まり']], shown: '1100 to 1599', shownNote: 'dcdiag の表示' },
      { title: 'RID Manager$：rIDAvailablePool', value: '4611686014132423208', valueNote: 'LDAP で読んだ値（8バイトの整数）', parts: [['1073741823', '上位 4バイト\n範囲の終わり'], ['2600', '下位 4バイト\n範囲の始まり']], shown: '2600 to 1073741823', shownNote: 'dcdiag の表示' }
    ] }], footer: '10 進数の大きな整数は、残りの RID の数でも、次に使う RID でもない' },

  { id: '14-operations-masters-10', title: 'PDC エミュレーターに集まる処理', message: 'ドメインごとに 1台の DC に集まる。クライアントは SRV レコードでこの DC を探す',
    caption: 'PDC エミュレーターを持つ DC に、パスワード変更の受け取り、認証の確認、ロックアウト、時刻の基準、GPO の編集先、SDProp、DFS 名前空間のポーリングが集まる。クライアントは SRV レコードでこの DC を探す。',
    blocks: [{ type: 'grid', groups: [{ title: 'PDC エミュレーターを持つ DC（ドメインごとに 1台）', cols: 4, items: [
      { name: 'パスワード変更', detail: '通常の複製とは別に\n優先して受け取る', icon: 'key-round' }, { name: 'パスワードの再確認', detail: '一致しなかった認証が転送され\n新しいパスワードで確かめる', icon: 'shield-check' }, { name: 'ロックアウト', detail: 'アカウントの\nロックアウトを処理する', icon: 'lock' }, { name: '時刻の基準', detail: 'ドメインの時刻の\n基準になる', icon: 'clock' },
      { name: 'GPO の編集先', detail: 'グループ ポリシーを編集する\nときの既定の接続先', icon: 'file-text' }, { name: 'SDProp（60分ごと）', detail: '保護対象のアクセス許可を\nAdminSDHolder に合わせる', icon: 'shield-alert' }, { name: 'DFS 名前空間', detail: '一貫性優先の設定で\nポーリングの対象になる', icon: 'folder-tree' }, { name: 'PDC の探し方', detail: 'クライアントは DNS の\nSRV レコードで探す', icon: 'search' }] }] }],
    footer: 'PDC エミュレーターが止まっても、パスワードが複製済みの DC は自分だけで認証できる' },

  { id: '14-operations-masters-11', title: 'パスワード変更の直後のサインイン', message: '変更は PDC エミュレーターへ優先して届く。古いパスワードの DC は認証を PDC エミュレーターへ中継して確かめる', relabel: { '認証を転送': '認証を中継' },
    blocks: [{ type: 'lanes', lanes: [{ id: 'b', title: '変更を受けた DC', icon: S }, { id: 'p', title: 'PDC エミュレーター', icon: 'key-round' }, { id: 'c', title: 'サインインを受けた DC', icon: S }],
      steps: [{ id: 'b0', lane: 'b', row: 0, title: '変更を受け付ける', detail: 'どの書き込み可能な DC\nでもよい' }, { id: 'p0', lane: 'p', row: 0, title: '変更を優先して受け取る', detail: '通常の複製とは別に\n変更が届く' }, { id: 'b2', lane: 'b', row: 1, title: 'ほかの DC へは通常の複製', detail: '順に伝わるので\n届くまで時間がかかる' }, { id: 'p1', lane: 'p', row: 1, title: '新しいパスワードで確かめる', detail: '優先的な複製で\n新しいパスワードを持っている' }, { id: 'c1', lane: 'c', row: 1, title: 'サインインを受ける', detail: '手元のパスワードは\n古く、一致しない' }, { id: 'c2', lane: 'c', row: 2, title: 'サインインできる', detail: '変更が届く前でも\n認証が成功する', tone: 'ok' }],
      links: [{ from: 'b0', to: 'p0', label: '優先的な複製', n: '1' }, { from: 'b0', to: 'b2' }, { from: 'c1', to: 'p1', label: '認証を中継', n: '2', dy: -14 }, { from: 'p1', to: 'c1', label: '成功', n: '3', dy: 14 }, { from: 'c1', to: 'c2' }] }],
    footer: 'PDC エミュレーターに届かないときは確認されず、DC は手元の古いパスワードで判定する' },

  { id: '14-operations-masters-12', title: 'ファントムが更新される流れ', message: 'インフラストラクチャマスターが GC と比べて変化を見つけ、その記録が複製で GC でない DC に届く',
    blocks: [{ type: 'lanes', lanes: [{ id: 'g', title: 'GC の DC', icon: 'database' }, { id: 'i', title: 'インフラストラクチャマスター', icon: 'link' }, { id: 'l', title: 'GC でない DC', icon: S }],
      steps: [{ id: 'g0', lane: 'g', row: 0, title: '最新の情報を持つ', detail: '他ドメインのオブジェクトの\n部分レプリカを持つ' }, { id: 'i0', lane: 'i', row: 0, title: 'GC と比べる', detail: '自分のファントムを\n既定で 2日ごとに' }, { id: 'l0', lane: 'l', row: 0, title: 'ファントムを持つ', detail: 'DN・GUID・SID だけを\n記録した小さなレコード' }, { id: 'i1', lane: 'i', row: 1, title: '変化を記録する', detail: 'infrastructureUpdate を作り、\nすぐに削除する' }, { id: 'l1', lane: 'l', row: 1, title: 'ファントムを更新', detail: '複製で届いた削除済みの\nオブジェクトの情報で' }, { id: 'l2', lane: 'l', row: 2, title: '新しい名前で表示', detail: 'グループのメンバーが\n古い名前のまま残らない', tone: 'ok' }],
      links: [{ from: 'i0', to: 'g0', label: '比べる', n: '1' }, { from: 'i0', to: 'i1' }, { from: 'i1', to: 'l1', label: '複製', n: '2' }, { from: 'l1', to: 'l2' }] }] },

  { id: '14-operations-masters-13', title: 'インフラストラクチャマスターの仕事の有無', message: '3つのどれかに当たれば、ファントムの更新は要らない。どれにも当たらなければ、役割を GC でない DC に置く',
    blocks: [{ type: 'questions', questions: [['ドメインは 1つだけか', 'network'], ['すべての DC が GC を兼ねるか', S], ['Recycle Bin が有効か', 'trash']],
      yes: { title: 'ファントムの更新は要らない', detail: 'インフラストラクチャマスターが処理することはない', note: '所有者は正しい DC に設定しておく\n（監視ツールの警告を避けるため）' },
      no: { title: 'ファントムの更新が要る', detail: 'インフラストラクチャマスターがファントムを更新する', key: '役割を置く DC', value: 'GC でない DC' } }] },

  { id: '14-operations-masters-14', title: '複製が届いても役割の DC に届かない例', message: '複製は隣のサイトへ順に伝わるが、役割の処理は役割の DC との直接の通信が要る',
    blocks: [{ type: 'path', linkLabel: '複製', nodes: [{ place: 'サイト A', name: '役割の DC', hot: true }, { place: 'サイト B', name: 'DC' }, { place: 'サイト C', name: 'DC' }, { place: 'サイト D', name: 'DC' }],
      direct: { between: [0, 1], label: '役割の DC への直接の通信' },
      results: [{ detail: '複製は全サイトに届く\n隣のサイトへ順に伝わる' }, { ok: true, title: '役割の DC に届く', detail: 'サイト A と直接つながる\n（隣のサイト）' }, { ok: false, title: '直接つながらない', detail: 'パスワードの更新・確認\nRID の範囲の取得\nスキーマの変更ができない' }, { ok: false, title: '直接つながらない', detail: 'サイト C と同じく\n役割の処理が失敗する' }] }],
    footer: '複製が届くことと、役割の DC に直接通信できることは別の条件である', footerStrong: true },

  { id: '14-operations-masters-02', title: '協調転送と強制取得の違い', relabel: { '転送不可': '転送できない' }, message: '旧所有者が応答できれば転送、できなければ強制取得。どちらも同期の後で役割の処理を検証する',
    blocks: [{ type: 'chains', rowHeight: 150, right: { title: '役割の処理を検証', icon: 'list-checks', detail: '所有者の表示\nNC の受信同期\n呼び出し側からの到達\n処理の成否' }, rows: [
      { items: [{ title: '旧所有者', detail: '動いている\n新 DC から到達できる\n必要な NC も同期できる', icon: S }, { title: '転送（Transfer）', detail: '旧所有者と協調して\n責任を移す\n計画移動の通常の方法' }, { title: '新しい所有者', detail: '所有者の情報を複製\n必要な NC を受信同期', icon: S }], links: ['協調', '移す'], toRightLabel: '同期後' },
      { tone: 'ng', items: [{ title: '旧所有者', detail: '利用できない\n転送できない\n復帰か隔離かを決める', icon: 'server-off', tone: 'ng' }, { title: '強制取得（Seize）', detail: '最後の手段\n未複製の変更に注意\nRID の消費にも注意', tone: 'ng' }, { title: '新しい所有者', detail: '所有者の情報を複製\n必要な NC を受信同期', icon: S }], links: ['転送できない', '取得'], toRightLabel: '同期後' }
    ] }], footer: '所有者が止まっていても、役割に依存する処理がない間は影響がない。\n役割が必要になる前に復旧できるなら、強制取得を待ってよい' },

  { id: '14-operations-masters-15', title: '役割を再開する前の初期同期', message: '役割の NC を受信複製し、所有者を確かめてから役割を再開する。必要な NC は役割ごとに違う',
    blocks: [{ type: 'steps', numbered: true, steps: [{ title: '役割の処理をまだ始めない', detail: '再起動の後、または\n属性が自分を指した直後' }, { title: '受信複製を 1回成功させる', detail: '役割を記録した NC を\n複製で受け取る' }, { title: '所有者を確かめる', detail: '複製で届いた情報で\n自分がまだ所有者か見る' }, { title: '役割を再開、または手放す', detail: 'ほかの DC が所有者なら、\n自分の役割を手放す', tone: 'ok' }] },
      { type: 'grid', groups: [{ title: '役割ごとに受信複製する NC', cols: 5, items: [{ name: 'スキーママスター', detail: 'スキーマ NC を\n受信複製する', icon: 'database' }, { name: 'ドメイン名前付け\nマスター', detail: '構成 NC を\n受信複製する', icon: 'tag' }, { name: 'RID マスター', detail: 'ドメイン NC を\n受信複製する', icon: 'hash' }, { name: 'インフラストラクチャ\nマスター', detail: 'ドメイン NC を\n受信複製する', icon: 'link' }, { name: 'PDC エミュレーター', detail: '受信複製の\n要件なし', icon: 'key-round' }], rowHeight: 120 }] }],
    footer: 'フォレストの回復で最初に復元した DC は複製の相手がなく、この要件を一時的に外す場合がある' },

  { id: '14-operations-masters-19', title: '2つの島に所有者が2台できたとき', message: '分断された島でそれぞれの所有者が役割の処理を続けると、つなぎ直した時点で重複と矛盾がすでにある',
    blocks: [{ type: 'compare', panels: [
      { title: '島 1', sub: '旧所有者がいる', flow: [{ title: '旧所有者', icon: S }, { title: 'それぞれ役割の処理を続ける', detail: 'スキーマの定義・ドメイン・RID の範囲を作る' }] },
      { title: '島 2', sub: '強制取得した新しい所有者がいる', flow: [{ title: '新しい所有者', icon: S }, { title: 'それぞれ役割の処理を続ける', detail: 'スキーマの定義・ドメイン・RID の範囲を作る' }] }
    ], shared: { ok: false, label: 'つなぎ直す', title: '重複して矛盾する結果', detail: 'つなぎ直した時点で、スキーマの定義、ドメイン、RID の範囲がすでに重なっている。\nRID の範囲が重なると、同じ SID の別々のアカウントができ、一方が他方の権限を得る。', height: 120 } }],
    footer: 'PDC エミュレーターとインフラストラクチャマスターは、結果として残すデータを持たない。\nつなぎ直した後に長く続く問題は起こさないが、その間の認証・時刻・参照の食い違いは起こりうる' },

  { id: '14-operations-masters-16', title: '強制取得で RID の開始位置が進む', message: 'Ntdsutil で強制取得すると、未割り当ての範囲の始まりが 6100 から 16100 へ進み、その間の RID は使えなくなる',
    blocks: [{ type: 'range', rows: [
      { label: '強制取得の前', segs: [{ name: '割り当て済み', range: '〜 6099', kind: 'done', w: 2.2 }, { name: 'まだ割り当てていない範囲', range: '6100 〜 1073741823', kind: 'free', w: 7.3 }] },
      { label: '強制取得の後', segs: [{ name: '割り当て済み', range: '〜 6099', kind: 'done', w: 2.2 }, { name: '使えない 10,000個', range: '6100 〜 16099', kind: 'lost', w: 2.4 }, { name: 'まだ割り当てていない範囲', range: '16100 〜 1073741823', kind: 'free', w: 4.9 }] }
    ], shift: { at: [[1, 1], [1, 2]], label: '始まりが 10,000 進む' }, scaleNote: '目盛りの間隔は数の大きさを表さない',
      notes: [{ title: 'なぜ進めるのか', detail: '旧所有者が最後に割り当てた範囲は、まだ複製されていないかもしれない。\nそのまま割り当てると SID が重複する。' }, { title: '進める量', detail: 'Ntdsutil の roles コマンド：10,000\nPowerShell のコマンドレット：30,000\nフォレストの回復の 100,000 とは別' }] }] },

  { id: '14-operations-masters-17', title: '旧所有者を戻す2つの方法', message: 'バックアップから戻すと役割の所有者として戻る。初期化して昇格し直すと、役割を持たない別の DC になる',
    blocks: [{ type: 'compare', panels: [
      { title: 'バックアップから復元', flow: [{ title: 'バックアップを復元する', detail: '強制取得した旧所有者の DC を\nバックアップから戻す' }, { title: '役割の所有者として戻る', detail: 'バックアップの時点の所有者の\n情報を持ったまま戻る' }], result: { ok: false, title: '役割が重なる', detail: '強制取得した新しい DC と\n同じ役割を持つ状態になる' } },
      { title: '初期化して再構築', flow: [{ title: '初期化または強制降格', detail: 'ディスクを初期化して OS を入れ直す\nまたは強制的に降格する' }, { title: 'メタデータを削除する', detail: 'ほかの DC で、その DC の\nメタデータを削除する' }], result: { ok: true, title: '改めて昇格する', detail: '新しい DSA とデータベース\n転送しない限り役割はない' } }
    ] }] },

  { id: '14-operations-masters-09', title: 'RID の上限の保護が働く段階', message: '残りが 10% に近づくと警告、上限の範囲を割り当てた後で割り当てが止まる。その間に調査と対処を進める',
    blocks: [{ type: 'steps', numbered: true, steps: [{ title: '上限に近づく', detail: '残りが全体の 10% に\n近づくと、警告の\nイベント 16656 が出る', tone: 'warn' }, { title: '割り当てが止まる', detail: 'RID マスターが\nmsDS-RIDPoolAllocationEnabled\nを FALSE にする\nイベント 16657（エラー）', tone: 'ng' }, { title: 'DC が範囲を使い切る', detail: '受け取り済みの範囲が\nある間は作成できる\n使い切ると作成できない', tone: 'ng' }],
      responsesTitle: '管理者の対処', responses: [{ title: '緊急：31ビット目を解放', detail: '全体を 2,147,483,648 に倍増\n元に戻すにはフォレストの回復\n互換性の問題がありうる\n（イベント 16655）', tone: 'warn' }, { title: '再開：属性を TRUE に戻す', detail: '割り当てが再開される\n次の上限はない\n使い切るとフォレストの回復か\nドメインの移行だけになる', tone: 'warn' }, { title: '強制取得は解決しない', detail: 'RID マスターは停止していない\n強制取得すると RID を\nさらに消費する', tone: 'ng' }] }] },

  { id: '14-operations-masters-20', title: 'アカウントを作れない原因と強制取得', message: 'RID が原因で作れない場合は 4 通り。強制取得で解決するのは RID マスターが停止している場合だけ',
    blocks: [{ type: 'verdicts', head: ['原因', 'RID マスターを強制取得すると'], rows: [
      { cause: 'RID マスターが停止', detail: 'DC は新しい範囲を得られない', icon: 'server-off', ok: true, verdict: '解決する', vdetail: 'RID マスターを移して割り当てを再開する' },
      { cause: '特定の DC が範囲切れ', detail: 'その DC だけが手元の範囲を使い切った', icon: S, ok: false, verdict: '解決しない', vdetail: '範囲を大きく進める分だけ RID をさらに消費する' },
      { cause: 'ドメイン全体が枯渇', detail: 'ドメインの RID を使い切った', icon: 'database', ok: false, verdict: '解決しない', vdetail: '範囲を大きく進める分だけ RID をさらに消費する' },
      { cause: '上限の保護が働く', detail: 'RID マスターが割り当てを止めている', icon: 'shield-alert', ok: false, verdict: '解決しない', vdetail: '範囲を大きく進める分だけ RID をさらに消費する' }
    ] }], footer: '最初に dcdiag /test:ridmanager とイベントで、どの状態かを見分ける', footerStrong: true },

  { id: '14-operations-masters-21', title: '役割が健全といえる4つの条件', message: '1つの手がかりだけでは判断できない。4つの条件がそろって健全といえる',
    blocks: [{ type: 'grid', groups: [
      { title: 'それだけでは判断できない手がかり', tone: 'weak', cols: 3, items: [{ name: '所有者の属性', detail: 'fSMORoleOwner に値がある', icon: 'tag' }, { name: 'ping の応答', detail: '所有者の DC が ping に応答する', icon: 'radio' }, { name: '管理ツールの表示', detail: '役割の名前が表示される', icon: 'terminal' }], rowHeight: 80 },
      { title: '健全といえる4つの条件', tone: 'ok', cols: 4, items: [{ name: '正しい DC を指す', detail: '所有者の属性が、正しい\n範囲の健全な書き込み可能な\nDC を指す', icon: 'crosshair' }, { name: '受信複製が済んでいる', detail: 'その DC が、役割の NC の\n受信複製を済ませている', icon: 'refresh-cw' }, { name: '到達できる', detail: '役割を使う DC や\n管理端末から届く', icon: 'network' }, { name: '処理が成功する', detail: '役割に依存する処理が\n実際に成功している', icon: 'circle-check' }], rowHeight: 110 }
    ] }] },

  { id: '14-operations-masters-18', title: 'RID マスター停止の影響を受ける DC', message: 'RID マスターが止まっても、手元の範囲がある間は作成が続く。使い切ると作成できず、昇格中の DC は最初の範囲を得られない',
    blocks: [{ type: 'chains', rowHeight: 140, right: { title: 'DC-A：RID マスター', icon: 'server-off', tone: 'ng', detail: '停止している\n範囲を割り当てられない' }, rows: [
      { items: [{ title: 'DC-B：既存の DC', detail: '書き込み可能な DC', icon: S }, { title: '手元の範囲で作成', detail: '使用中と次の範囲が\n残る間は作成が続く', tone: 'ok' }, { title: '範囲を使い切る', detail: '追加の範囲を得られず\n作成が失敗する', tone: 'ng' }], links: ['', ''], toRightLabel: '要求', rightDash: true },
      { items: [{ title: 'DC-C：昇格する DC', detail: 'これから昇格する DC', icon: S }, { title: '昇格の準備中', detail: 'DC として広告するために\n最初の範囲が必要' }, { title: '最初の範囲を得られない', detail: '昇格後の準備や広告が\n終わらない', tone: 'ng' }], links: ['', ''], toRightLabel: '要求', rightDash: true }
    ] }] }
];
