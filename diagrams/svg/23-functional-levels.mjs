// 第23章 機能レベルの図（svgfig の型による定義）。中身は diagrams/src/23-functional-levels.mjs と同じ。
export const figures = [
  { id: '23-functional-levels-03', title: '機能レベルは全 DC が満たす下限', message: '全 DC が満たす下限が機能レベル。2025にそろえて上げた後は、2022の DC は追加できない',
    blocks: [{ type: 'topology', groups: [
      { id: 'now', title: '機能レベル 2016 のフォレスト', icon: 'trees', nodes: [
        { id: 'a1', title: '2016の DC', icon: 'server' }, { id: 'a2', title: '2019の DC', icon: 'server' }, { id: 'a3', title: '2022の DC', icon: 'server' }, { id: 'a4', title: '2025の DC', detail: '加えた DC', icon: 'server' },
        { id: 'lv1', title: '機能レベル 2016', detail: 'すべての DC が満たす下限\n2025の DC を加えても変わらない', icon: 'gauge', tone: 'acc' }] },
      { id: 'new', title: '全 DC を2025にそろえた後のフォレスト', icon: 'trees', nodes: [
        { id: 'b1', title: '2025の DC', icon: 'server' }, { id: 'b2', title: '2025の DC', icon: 'server' }, { id: 'b3', title: '2025の DC', icon: 'server' }, { id: 'b4', title: '2022の DC', detail: '追加できない', icon: 'server-off', tone: 'ng' },
        { id: 'lv2', title: '機能レベル 2025', detail: '2025より古い DC は\n参加できない', icon: 'gauge', tone: 'acc' }] }
    ], links: [{ from: 'lv1', to: 'lv2', label: 'レベルを上げる' }] }] },

  { id: '23-functional-levels-04', title: '機能が機能レベルを要求するかの判定', message: '全 DC が同じように理解すべき表現や動作を変える機能だけが、機能レベルを要求する',
    blocks: [{ type: 'topology', groups: [
      { id: 'q', title: '判断', icon: 'git-fork', nodes: [
        { id: 'q1', title: '管理ツールやクライアント内で\n完結するか', icon: 'circle-help' },
        { id: 'q2', title: '全 DC が同じように理解すべき\n表現や動作を変えるか', icon: 'circle-help' }] },
      { id: 'r', title: '結果', icon: 'gauge', nodes: [
        { id: 'ya', title: '機能レベルは不要', detail: '保存済みクエリ\n管理ツールのドラッグ操作\nクライアント内で完結する検索', icon: 'circle-check', tone: 'ok' },
        { id: 'rq', title: '機能レベルを要求する', detail: '例：リンク値複製\n全 DC が対応するまで使えない', icon: 'gauge', tone: 'warn' },
        { id: 'nb', title: '機能レベルは不要', detail: '対応した DC だけが使うインデックス', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'q1', to: 'ya', label: 'はい', tone: 'ok' }, { from: 'q1', to: 'q2', label: 'いいえ' }, { from: 'q2', to: 'rq', label: 'はい' }, { from: 'q2', to: 'nb', label: 'いいえ' }] }] },

  { id: '23-functional-levels-01', title: '機能レベルごとに動かせる DC の OS', message: '機能レベルが上がるほど古い OS の DC が対象外になり、2025の DC は2012 R2機能レベルでは動かせない',
    blocks: [{ type: 'matrix', labelWidth: 220, rowHeight: 74, columns: [{ title: '2012 R2 機能レベル', icon: 'gauge' }, { title: '2016 機能レベル', icon: 'gauge' }, { title: '2025 機能レベル', icon: 'gauge' }], rows: [
      { title: '2012 R2の DC', cells: [{ title: '動かせる', tone: 'ok' }, { title: '動かせない', tone: 'ng' }, { title: '動かせない', tone: 'ng' }] },
      { title: '2016の DC', cells: [{ title: '動かせる', tone: 'ok' }, { title: '動かせる', tone: 'ok' }, { title: '動かせない', tone: 'ng' }] },
      { title: '2019の DC', cells: [{ title: '動かせる', tone: 'ok' }, { title: '動かせる', tone: 'ok' }, { title: '動かせない', tone: 'ng' }] },
      { title: '2022の DC', cells: [{ title: '動かせる', tone: 'ok' }, { title: '動かせる', tone: 'ok' }, { title: '動かせない', tone: 'ng' }] },
      { title: '2025の DC', cells: [{ title: '動かせない', tone: 'ng' }, { title: '動かせる', tone: 'ok' }, { title: '動かせる', tone: 'ok' }] }] }],
    footer: 'メンバーサーバーとクライアントの OS は、機能レベルで制限されない' },

  { id: '23-functional-levels-10', title: 'ドメインとフォレストの機能レベルの引き上げの違い', message: 'ドメインは1ドメインだけ、フォレストは全ドメインに及ぶ。条件になる DC も権限も違う',
    blocks: [{ type: 'matrix', labelWidth: 190, rowHeight: 92, columns: [{ title: 'ドメイン機能レベルを引き上げる', icon: 'network' }, { title: 'フォレスト機能レベルを引き上げる', icon: 'trees' }], rows: [
      { title: '条件になる DC', cells: [{ title: 'そのドメインの全 DC', detail: '停止中の DC や RODC も数える' }, { title: '全ドメインの全 DC', detail: '子ドメインの DC も数える' }] },
      { title: '必要な権限\nグループのメンバー', cells: [{ title: 'Domain Admins', detail: 'そのドメインのグループ\nまたは Enterprise Admins' }, { title: 'Enterprise Admins', detail: 'フォレストのグループ' }] },
      { title: '受け付ける DC', cells: [{ title: 'PDC エミュレーター', detail: '値の更新を受け付ける' }, { title: 'ドメイン名前付けマスター', detail: '値の更新を受け付ける' }] },
      { title: '値を書く場所', cells: [{ title: 'ドメイン NC のルート', detail: 'crossRef は同期される' }, { title: '構成 NC の CN=Partitions', detail: '全 DC へ複製される' }] },
      { title: 'ほかへの影響', cells: [{ title: 'このドメインだけ', detail: 'フォレストの値は変わらない' }, { title: '全ドメインに及ぶ', detail: '全 DC が2025なら全ドメインも2025' }] }] }] },

  { id: '23-functional-levels-11', title: '機能レベルの引き上げを受け付ける DC', message: 'PDC エミュレーター以外の DC は紹介を返して失敗し、PDC エミュレーターを指定すると受け付けられる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'l2', title: 'FDC02（PDC 以外の DC）', icon: 'server' }, { id: 'la', title: '管理端末', icon: 'terminal' }, { id: 'l1', title: 'FDC01（PDC エミュレーター）', icon: 'crown' }],
      steps: [
        { id: 'a0', lane: 'la', row: 0, title: 'FDC02を指定', detail: '引き上げを要求する', icon: 'send' }, { id: 'r0', lane: 'l2', row: 0, title: '受け付けない', detail: '別の DC への\n紹介を返す', icon: 'circle-x', tone: 'ng' },
        { id: 'a1', lane: 'la', row: 1, title: 'FDC01を指定', detail: '引き上げを要求する', icon: 'send' }, { id: 'r1', lane: 'l1', row: 1, title: '値を書き込む', detail: 'ドメイン NC のルート\n7から10にする', icon: 'square-pen' },
        { id: 'p2', lane: 'l1', row: 2, title: '複製する', detail: 'ほかの DC へ届ける', icon: 'refresh-cw' }, { id: 'r2', lane: 'l2', row: 2, title: '値を受け取る', detail: '複製で10になる', icon: 'download', tone: 'ok' }],
      links: [{ from: 'a0', to: 'r0', label: '要求', n: '1', dy: -14 }, { from: 'r0', to: 'a0', label: '紹介', n: '2', dy: 14, tone: 'ng' }, { from: 'a1', to: 'r1', label: '要求', n: '3', dy: -14 }, { from: 'r1', to: 'a1', label: '成功', n: '4', dy: 14, tone: 'ok' }, { from: 'p2', to: 'r2', label: '複製', n: '5', tone: 'ok' }] }] },

  { id: '23-functional-levels-12', title: '機能レベルを下げられるかの判定', message: 'DC の下限以上で、下げ先より高い機能レベルの機能を使っていなければ下げられる',
    blocks: [{ type: 'topology', groups: [
      { id: 'q', title: '判断', icon: 'git-fork', nodes: [
        { id: 'st', title: '機能レベルを下げたい', icon: 'arrow-down-to-line' },
        { id: 'q1', title: '下げ先が DC 下限以上かつ\n（ドメインは）FFL 以上か', icon: 'circle-help' },
        { id: 'q2', title: '下げ先より高い機能レベルの\n機能を使っているか', icon: 'circle-help' }] },
      { id: 'r', title: '結果', icon: 'gauge', nodes: [
        { id: 'fr', title: 'その値へは下げられない', detail: '2025 DC がある間は2012 R2以下へ下げられない\nドメインはフォレスト未満にできない', icon: 'circle-x', tone: 'ng' },
        { id: 'ok', title: '指定値へ下げられる', detail: '両方なら FFL→DFL の順', icon: 'circle-check', tone: 'ok' },
        { id: 'ng', title: '下げられない', detail: '32KB ページ有効化後の\n2016への引き下げなど', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'st', to: 'q1' }, { from: 'q1', to: 'q2', label: 'はい' }, { from: 'q1', to: 'fr', label: 'いいえ', tone: 'ng' }, { from: 'q2', to: 'ok', label: 'いいえ', tone: 'ok' }, { from: 'q2', to: 'ng', label: 'はい', tone: 'ng' }] }],
    footer: 'DC の下限は、2025の DC がある場合は2016、2022以前のみなら2008', footerStrong: true },

  { id: '23-functional-levels-13', title: 'HQ と Branch が混在する期間の例', message: 'HQ のドメインは2025に上げられるが、フォレストは Branch の2022の DC がなくなるまで2016のまま',
    blocks: [{ type: 'nest', boxes: [{ title: 'フォレスト（フォレスト機能レベル 2016）', icon: 'trees', items: [
      [{ title: 'HQ ドメイン', icon: 'building-2', items: [{ title: '2025の DC', icon: 'server' }, { title: '2025の DC', icon: 'server' }, { title: 'ドメイン機能レベル', detail: '2025に上げられる', icon: 'gauge', tone: 'ok' }] },
       { title: 'Branch ドメイン', icon: 'building', items: [{ title: '2022の DC', icon: 'server' }, { title: 'ドメイン機能レベル', detail: '2025には上げられない', icon: 'gauge', tone: 'ng' }] }],
      { title: 'フォレスト機能レベルは2016のまま', detail: 'Branch の2022の DC がなくなるまで、2025に上げられない', icon: 'gauge', tone: 'warn' }] }] }] },

  { id: '23-functional-levels-05', title: '機能レベルの値を持つ3つのオブジェクト', message: '同じ属性が3か所にあり、場所で意味が違う。下の値が上の値の上限になる',
    blocks: [{ type: 'topology', groups: [
      { id: 'og', title: 'オブジェクト（場所）', icon: 'folder-tree', nodes: [
        { id: 'o0', title: 'CN=Partitions', detail: '構成 NC のコンテナー', icon: 'folder' }, { id: 'o1', title: 'ドメインのルート', detail: 'ドメイン NC の最上位', icon: 'folder' }, { id: 'o2', title: 'NTDS Settings', detail: 'DC ごとのオブジェクト', icon: 'folder' }] },
      { id: 'vg', title: 'msDS-Behavior-Version\nの値', icon: 'hash', nodes: [
        { id: 'v0', title: '7 = WIN2016', icon: 'hash' }, { id: 'v1', title: '7 = WIN2016', icon: 'hash' }, { id: 'v2', title: '10 = WIN2025', icon: 'hash' }] },
      { id: 'mg', title: 'その値が表すもの', icon: 'gauge', nodes: [
        { id: 'm0', title: 'フォレスト機能レベル', detail: 'フォレスト全体の下限', icon: 'trees', tone: 'acc' }, { id: 'm1', title: 'ドメイン機能レベル', detail: 'そのドメインの下限', icon: 'network', tone: 'acc' }, { id: 'm2', title: 'DC の能力', detail: 'その DC 自身の能力', icon: 'server', tone: 'acc' }] }
    ], links: [{ from: 'o0', to: 'v0', dash: true }, { from: 'v0', to: 'm0' }, { from: 'o1', to: 'v1', dash: true }, { from: 'v1', to: 'm1' }, { from: 'o2', to: 'v2', dash: true }, { from: 'v2', to: 'm2' }, { from: 'm2', to: 'm1', label: '上限になる' }, { from: 'm1', to: 'm0', label: '上限になる' }] }],
    footer: '値は画面の例である' },

  { id: '23-functional-levels-06', title: 'OS と機能レベルと値の対応', message: '2019と2022には専用の機能レベルがなく2016が最新になる。値の8と9は定義されていない',
    blocks: [{ type: 'topology', groups: [
      { id: 'os', title: 'DC の OS', icon: 'server', nodes: [
        { id: 'os0', title: '2012 R2の DC', icon: 'server' }, { id: 'os1', title: '2016の DC', icon: 'server' }, { id: 'os2', title: '2019の DC', icon: 'server' }, { id: 'os3', title: '2022の DC', icon: 'server' }, { id: 'os4', title: '2025の DC', icon: 'server' }] },
      { id: 'lv', title: '機能レベル', icon: 'gauge', nodes: [
        { id: 'lv0', title: '2012 R2', icon: 'gauge' }, { id: 'lv1', title: '2016', detail: '2019と2022にも\n専用の機能レベルはない', icon: 'gauge' }, { id: 'lv4', title: '2025', icon: 'gauge' }] },
      { id: 'vl', title: '保存される値', icon: 'hash', nodes: [
        { id: 'vl0', title: '6', icon: 'hash' }, { id: 'vl1', title: '7', icon: 'hash' }, { id: 'vg', title: '8・9', detail: '未定義', icon: 'ban', tone: 'ng' }, { id: 'vl4', title: '10', icon: 'hash' }] }
    ], links: [{ from: 'os0', to: 'lv0' }, { from: 'os1', to: 'lv1' }, { from: 'os2', to: 'lv1' }, { from: 'os3', to: 'lv1' }, { from: 'os4', to: 'lv4' }, { from: 'lv0', to: 'vl0' }, { from: 'lv1', to: 'vl1' }, { from: 'lv4', to: 'vl4' }] }] },

  { id: '23-functional-levels-07', title: 'スキーマの準備と機能レベルの引き上げの違い', message: '2つは別の操作で、片方を実行しても他方の値は変わらない',
    blocks: [{ type: 'matrix', labelWidth: 190, rowHeight: 92, columns: [{ title: 'スキーマの準備（adprep /forestprep）', icon: 'database' }, { title: '機能レベルの引き上げ', icon: 'gauge' }], rows: [
      { title: '変更される値', cells: [{ title: 'スキーマ', detail: 'クラスと属性の定義を加える\n（objectVersion が新しくなる）' }, { title: 'msDS-Behavior-Version', detail: 'ドメインまたはフォレストの値' }] },
      { title: '受け付ける DC', cells: [{ title: 'スキーママスター', detail: 'ここへ接続できなければ\n実行できない' }, { title: 'PDC エミュレーター', detail: 'フォレストの値は\nドメイン名前付けマスター' }] },
      { title: '古い DC の参加', cells: [{ title: '拒まない', detail: '古い DC が残っていてよい', tone: 'ok' }, { title: '拒む', detail: '古い OS の DC は参加できなくなる', tone: 'ng' }] },
      { title: '変わらないもの', cells: [{ title: '機能レベル', detail: 'msDS-Behavior-Version は\n変わらない' }, { title: 'スキーマ', detail: 'objectVersion は変わらない' }] }] }] },

  { id: '23-functional-levels-08', title: '機能レベルごとに加わる機能', message: '2016には2012 R2の機能に加えてドメインとフォレストの機能が含まれ、2025で加わるのは32KB ページだけ',
    blocks: [{ type: 'bands', rows: [
      { title: '2012 R2機能レベル', note: '', items: [{ name: 'Protected Users', detail: 'DC 側の保護\nNTLM を使えないなど', icon: 'shield' }, { name: '認証ポリシー', detail: '', icon: 'file-check' }, { name: '認証ポリシーサイロ', detail: '', icon: 'boxes' }] },
      { title: '2016機能レベル', note: 'ドメインとフォレストの機能を含む', items: [{ name: 'NTLM シークレットの更新', detail: 'スマートカードを\n要求するアカウント', icon: 'refresh-cw' }, { name: 'NTLM の許可', detail: 'ドメイン参加デバイスに\n制限したユーザー', icon: 'monitor-check' }, { name: '公開鍵の識別 SID', detail: 'PKINIT Freshness で\n認証したクライアント', icon: 'badge-check' }, { name: 'MIM の PAM', detail: 'フォレスト機能レベル\n特権アクセス管理', icon: 'key-round' }] },
      { title: '2025機能レベル', note: '', items: [{ name: '32KB ページ', detail: '任意機能を\n有効にできる', icon: 'database' }, { name: '有効にするのは別の操作', detail: '', icon: 'info' }] }] }] },

  { id: '23-functional-levels-02', title: '2025導入から32KB 有効化までの段階', message: 'DC の統一、機能レベル、DB の形式、検証の順に確かめてから、取り消せない32KB の有効化を行う',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'DC を2025へ統一', detail: '旧 DC は正常に降格する' }, { title: '機能レベルを2025へ', detail: 'ドメインとフォレストの\n両方を上げる' }, { title: '全 DC の DB の形式', detail: 'OS の版だけでは\n判断できない' }, { title: '複製と復元の検証', detail: '32KB 対応の\nバックアップで確かめる' }, { title: '32KB を有効化', detail: '明示的に有効にする\n8KB シミュレーションへ\n戻せない', tone: 'warn' }],
      responsesTitle: '有効化の後', responses: [null, null, null, null, { title: '取り消せない', detail: '有効化の後は32KB 形式の\nバックアップだけが\n復元に使える', tone: 'ng' }] }],
    footer: '前の段階を終えても、次の段階の条件を満たしたことにはならない' },

  { id: '23-functional-levels-09', title: 'DB の形式とバックアップの条件', message: '新規昇格の DC だけが32KB 対応の DB になる。有効化の後は32KB 形式のバックアップだけが復元に使える',
    blocks: [{ type: 'topology', groups: [
      { id: 'dcs', title: '2025の DC（OS はどちらも2025）', icon: 'server', nodes: [
        { id: 'dn', title: 'ネットワーク越しに\n新規昇格した DC', icon: 'server' }, { id: 'di', title: '上書き更新または8KB\nメディア IFM の DC', icon: 'server' }] },
      { id: 'db', title: 'DB の形式', icon: 'database', nodes: [
        { id: 'cn', title: '32KB 対応の DB', detail: '有効化までは8KB を\n模した動作で動く', icon: 'database', tone: 'ok' },
        { id: 'ci', title: '8KB 形式の DB', detail: '元の DB を使い続ける\n条件を満たさない', icon: 'database', tone: 'warn' },
        { id: 'cj', title: '確かめる場所', detail: 'NTDS Settings の\nmsDS-JetDBPageSize', icon: 'search' }] },
      { id: 'bk', title: 'バックアップの形式', icon: 'archive', nodes: [
        { id: 'bb', title: '有効化の前', detail: '8KB 形式も32KB 形式も\n2025の DC の復元に使える', icon: 'archive' },
        { id: 'ba', title: '有効化の後', detail: '32KB 形式のバックアップだけが\n2025の DC の復元に使える', icon: 'archive-restore', tone: 'ng' }] }
    ], links: [{ from: 'dn', to: 'cn' }, { from: 'di', to: 'ci' }, { from: 'bb', to: 'ba', label: '任意機能を有効化' }] }] },

  { id: '23-functional-levels-14', title: '上げた直後に DC ごとに値が違う例', message: 'PDC エミュレーターが値を書き換え、ほかの DC へは複製で届く。複製に失敗した DC は古い値のまま',
    blocks: [{ type: 'topology', groups: [
      { id: 'g1', title: '上げた直後', icon: 'clock', nodes: [
        { id: 'a1', title: '別の DC', detail: 'rootDSE は7', icon: 'server' }, { id: 'p1', title: 'PDC エミュレーター', detail: 'rootDSE は10', icon: 'crown', tone: 'ok' }, { id: 'c1', title: '複製が失敗している DC', detail: 'rootDSE は7', icon: 'server-off' }] },
      { id: 'g2', title: 'しばらく後', icon: 'clock', nodes: [
        { id: 'a2', title: '別の DC', detail: 'rootDSE は10', icon: 'server', tone: 'ok' }, { id: 'p2', title: 'PDC エミュレーター', detail: 'rootDSE は10', icon: 'crown', tone: 'ok' }, { id: 'c2', title: '複製が失敗している DC', detail: 'rootDSE は7のまま', icon: 'server-off', tone: 'ng' }] }
    ], links: [{ from: 'p1', to: 'a1', label: '複製', dash: true }, { from: 'p1', to: 'c1', label: '複製', dash: true }, { from: 'p2', to: 'a2', label: '複製が届く', tone: 'ok' }, { from: 'p2', to: 'c2', label: '届かない', dash: true, tone: 'ng' }] }] }
];
