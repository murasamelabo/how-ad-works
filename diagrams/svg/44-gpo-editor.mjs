// 第44章 グループポリシー エディターの図（svgfig の型による定義）。中身は diagrams/src/44-gpo-editor.mjs と同じ。
export const figures = [
  { id: '44-gpo-editor-01', title: '編集側の拡張と適用側の CSE', message: '編集拡張が設定をドメイン GPO に保存し、対象端末の CSE が取得して反映する',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'adm', title: '管理端末', icon: 'monitor', nodes: [
        { id: 'ed', title: 'エディター', detail: 'GPMC の Edit で開く', icon: 'file-pen' },
        { id: 'ext', title: '編集拡張', detail: '管理用テンプレート\nScripts\nSecurity Settings', icon: 'puzzle' }] },
      { id: 'dc', title: 'DC（ドメイン GPO）', icon: 'server', nodes: [
        { id: 'gpo', title: 'ドメイン GPO', detail: 'GPC（AD DS の属性）と\nGPT（SYSVOL のファイル）\nGPC と GPT は別々に複製される', icon: 'database' }] },
      { id: 'tgt', title: '対象端末', icon: 'monitor', nodes: [
        { id: 'local', title: 'ローカル GPO', detail: 'gpedit.msc で編集（AD なし）', icon: 'file-text' },
        { id: 'cse', title: 'CSE', detail: 'GPC の拡張の一覧と\n条件に従って\n設定を構成する', icon: 'puzzle' },
        { id: 'fn', title: '機能の実効状態', detail: 'OS やアプリが値を読む\n再読み込み・ログオン・\n再起動の後になる場合も', icon: 'app-window' }] }
    ], links: [{ from: 'ed', to: 'ext', label: '入力', n: 1 }, { from: 'ext', to: 'gpo', label: '保存', n: 2 }, { from: 'gpo', to: 'cse', label: '取得', n: 3 },
      { from: 'cse', to: 'fn', label: '反映', n: 4 }, { from: 'local', to: 'cse', label: 'ローカル設定も処理' }] }],
    footer: 'エディターが読むのは GPO に保存した内容で、端末の現在の値は読まない', footerStrong: true },

  { id: '44-gpo-editor-02', title: 'ドメイン GPO とローカル GPO の違い', message: '保存先、複製、編集の入口、扱える範囲の 4点が違う',
    blocks: [{ type: 'matrix', labelWidth: 200, rowHeight: 90, columns: [{ title: 'ドメイン GPO', icon: 'database' }, { title: 'ローカル GPO', icon: 'monitor' }],
      rows: [
        { title: '保存先', cells: ['GPC：AD DS の System\\Policies\nGPT：SYSVOL の Policies\\{GPO識別子}', '%SystemRoot%\\System32\\GroupPolicy\nAD DS 上の GPC はない'] },
        { title: '複製', cells: ['GPC は AD DS の複製で届く\nGPT は DFSR で複製される', 'DC 間では複製されない\n端末ごとに別々のローカル GPO'] },
        { title: '編集の入口', cells: ['GPMC で対象 GPO を選び［Edit］\nルート：GPO 名 [DC 名] Policy', 'gpedit.msc\nルート：Local Computer Policy'] },
        { title: '扱える範囲', cells: ['Policies と Preferences\nSoftware Installation なども使える', 'AD の GPO の機能の一部だけ\nPreferences のノードはない'] }] }] },

  { id: '44-gpo-editor-03', title: '1回の保存で更新される場所', message: '1回の保存で、設定の中身は SYSVOL の GPT に、拡張の一覧は AD DS の GPC に書かれる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gt', title: 'SYSVOL（GPT）', icon: 'folder', nodes: [
        { id: 't1', title: 'Registry.pol', detail: 'Machine と User の\nフォルダーに入る', icon: 'file-text' },
        { id: 't2', title: 'GPT.INI', detail: 'Version が上がる', icon: 'file-text' }] },
      { id: 'hub', title: '保存', icon: 'save', nodes: [{ id: 'hub', title: 'エディターと\n編集拡張', detail: 'OK を押すと\n1回の保存で\n次の 4項目を\n更新する', icon: 'puzzle' }] },
      { id: 'gc', title: 'AD DS（GPC）', icon: 'database', nodes: [
        { id: 'c1', title: '拡張の一覧', detail: 'gPCUserExtensionNames\ngPCMachineExtensionNames', icon: 'list' },
        { id: 'c2', title: 'バージョン', detail: 'GPT.INI と同じ値になる', icon: 'hash' }] }
    ], links: [{ from: 'hub', to: 't1', label: '書く' }, { from: 'hub', to: 't2', label: '書く' }, { from: 'hub', to: 'c1', label: '書く' }, { from: 'hub', to: 'c2', label: '書く' }] }],
    footer: 'ローカル GPO では、同じ内容が gpt.ini と Machine・User フォルダーに入る', footerStrong: true },

  { id: '44-gpo-editor-04', title: '保存から機能への反映までの五段階', message: '編集、複製、対象の選択、CSE、機能の反映は別の段階で、止まる原因も違う',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '各段階で止まる主な原因',
      steps: [
        { title: '編集の成功', detail: 'GPC と GPT に\n保存した' }, { title: '複製の成功', detail: 'GPC は AD DS\nGPT は DFSR' }, { title: '対象の選択', detail: '端末が適用する\nGPO に入る' },
        { title: 'CSE の成功', detail: 'CSE が設定を\n処理した' }, { title: '機能の反映', detail: 'OS やアプリが\n値を使った', tone: 'ok' }],
      responses: [
        { title: '保存の失敗', detail: '権限が足りない\nDC に届かない\nSYSVOL に届かない', tone: 'ng' },
        { title: '複製の遅れ', detail: '参照する DC に\nまだ届いていない\n古い内容が届く', tone: 'ng' },
        { title: '対象外', detail: 'リンクがない\nフィルターで除外\n対象側が無効', tone: 'ng' },
        { title: 'CSE で止まる', detail: 'CSE が未対応\n変更なしと判断\nフォアグラウンド待ち', tone: 'ng' },
        { title: '反映の遅れ', detail: '再読み込みや\n再起動を待つ', tone: 'ng' }] }],
    footer: '前の段階が成功しても、次の段階の成功は保証されない', footerStrong: true },

  { id: '44-gpo-editor-05', title: '定義と保存された値の対応', message: 'ADMX に定義がある値は設定名で表示され、ない値はレポートの Extra Registry Settings にだけ出る',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'pol', title: 'Registry.pol（User フォルダー）', icon: 'file-text', nodes: [
        { id: 'pa', title: '定義がある値', detail: '…\\Policies\\NonEnum\n{645FF040-…}', icon: 'file-text' },
        { id: 'pb', title: '定義がない値', detail: '…\\Policies\\Contoso\\Editor\nSampleSetting = 1', icon: 'file-text' }] },
      { id: 'mm', title: 'ADMX との対応', icon: 'book-open', nodes: [
        { id: 'ma', title: 'ADMX に定義あり', detail: 'キーと値を設定名に\n対応付けられる', icon: 'circle-check', tone: 'ok' },
        { id: 'mb', title: 'ADMX に定義なし', detail: 'どの ADMX にも\nキーと値がない', icon: 'circle-x', tone: 'warn' }] },
      { id: 'ss', title: '表示', icon: 'monitor', nodes: [
        { id: 'sa', title: '名前と状態で表示', detail: 'Remove Recycle Bin\nicon from desktop\nEnabled', icon: 'list' },
        { id: 'sb', title: 'レポートだけ', detail: 'Extra Registry\nSettings に出る\nエディターには出ない', icon: 'file-warning' }] }
    ], links: [{ from: 'pa', to: 'ma', label: '照合' }, { from: 'ma', to: 'sa', label: '表示' }, { from: 'pb', to: 'mb', label: '照合' }, { from: 'mb', to: 'sb', label: '表示' }] }],
    footer: 'ADMX を消すと、定義がある値も下段と同じ表示になる\nRegistry.pol の値は残り、CSE は両方の値を適用し続ける', footerStrong: true },

  { id: '44-gpo-editor-07', title: '編集の権限とリンクの権限', message: 'GPO の編集には GPC と GPT への書き込み権限が、リンクの管理には SOM 側の権限が要る',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'who', title: '担当', icon: 'users', nodes: [
        { id: 'a1', title: '編集担当', detail: '未リンクの GPO を準備する', icon: 'user' },
        { id: 'a2', title: '展開担当', detail: '本番のリンクを管理する', icon: 'user' }] },
      { id: 'pm', title: '権限', icon: 'shield-check', nodes: [
        { id: 'pe', title: '編集の権限', detail: 'GPC と GPT の両方に必要\n［委任］タブでそろえる', icon: 'key-round' },
        { id: 'pl', title: 'リンクの権限', detail: 'SOM 側の権限\nGPO の編集権限とは別', icon: 'key-round' }] },
      { id: 'tg', title: '対象', icon: 'database', nodes: [
        { id: 'og', title: 'GPO', detail: 'GPC（AD DS）\nGPT（SYSVOL）', icon: 'file-text' },
        { id: 'som', title: 'SOM', detail: 'サイト・ドメイン・OU\nリンクの追加と順序の変更\n継承のブロック', icon: 'building-2' }] }
    ], links: [{ from: 'a1', to: 'pe', label: '持つ' }, { from: 'a2', to: 'pl', label: '持つ' }, { from: 'pe', to: 'og', label: '書き込む' }, { from: 'pl', to: 'som', label: '操作する' }, { from: 'og', to: 'som', label: 'リンク', dash: true }] }],
    footer: '別々に把握する書き込み者：GPO 編集者　GPT 書き込み者　外部スクリプトの書き込み者　Central Store 管理者', footerStrong: true },

  { id: '44-gpo-editor-08', title: '二人が同じ GPO を編集した場合', message: '同じ GPO を編集しても項目の単位ではマージされず、後から保存した内容で置き換わりうる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'la', title: '管理者 A', icon: 'user', nodes: [
        { id: 'a0', title: 'GPO を開く', detail: '開いただけでは\n排他されるとは限らない' },
        { id: 'a1', title: 'X を変えて保存' }] },
      { id: 'lf', title: 'GPO の Registry.pol', icon: 'file-text', nodes: [
        { id: 'f0', title: '元の内容', detail: 'X も Y も変更前' },
        { id: 'f1', title: 'A の内容', detail: 'X を変えた内容に\n置き換わる' },
        { id: 'f2', title: 'B の内容', detail: '置き換わりうる\nX の変更が残るとは限らない', tone: 'warn' }] },
      { id: 'lb', title: '管理者 B', icon: 'user', nodes: [
        { id: 'b0', title: 'GPO を開く', detail: '開いただけでは\n排他されるとは限らない' },
        { id: 'b2', title: 'Y を変えて保存' }] }
    ], links: [{ from: 'a0', to: 'f0', label: '読む', n: 1 }, { from: 'b0', to: 'f0', label: '読む', n: 1 }, { from: 'a1', to: 'f1', label: '書く', n: 2 }, { from: 'b2', to: 'f2', label: '書く', n: 3 }, { from: 'f0', to: 'f1' }, { from: 'f1', to: 'f2' }] }] },

  { id: '44-gpo-editor-06', title: '編集拡張ごとの保存と解除', message: '編集拡張によって、設定の保存先と、解除したあとに残るものが違う',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'x', title: '編集拡張', icon: 'puzzle', nodes: [
        { id: 'x0', title: '管理用テンプレート', icon: 'file-cog' }, { id: 'x1', title: 'Preferences', icon: 'sliders-horizontal' },
        { id: 'x2', title: 'Security Settings', icon: 'shield-check' }, { id: 'x3', title: 'Scripts', icon: 'terminal' }] },
      { id: 'p', title: '保存先', icon: 'folder', nodes: [
        { id: 'p0', title: 'Registry.pol', detail: '（Machine と User）' }, { id: 'p1', title: 'Registry.xml など', detail: '拡張ごとの XML' },
        { id: 'p2', title: 'セキュリティ\nテンプレートなど' }, { id: 'p3', title: '実行情報と\nスクリプトファイル' }] },
      { id: 'q', title: '設定を解除したあと', icon: 'undo-2', nodes: [
        { id: 'q0', title: 'GPO の Registry.pol から\n項目が消える' }, { id: 'q1', title: '既定では端末の値が残る', detail: 'Remove を選ぶと消える' },
        { id: 'q2', title: 'ファイル ACL などは\n戻るとは限らない' }, { id: 'q3', title: 'スクリプトの任意の変更が\n残る場合がある' }] }
    ], links: [{ from: 'x0', to: 'p0', dash: true }, { from: 'x1', to: 'p1', dash: true }, { from: 'x2', to: 'p2', dash: true }, { from: 'x3', to: 'p3', dash: true },
      { from: 'p0', to: 'q0' }, { from: 'p1', to: 'q1' }, { from: 'p2', to: 'q2' }, { from: 'p3', to: 'q3' }] }],
    footer: 'Software Installation と Folder Redirection は、インストール元・移行先共有・既存データ・解除時の動作を、別に検証する', footerStrong: true },

  { id: '44-gpo-editor-09', title: '編集した設定が動かないときの調べ方', message: '編集先を確かめたあと、設定の表示、保存、対象 GPO の選択の順に調べる',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: 'いいえなら、調べる場所へ',
      steps: [
        { title: '設定がエディターに出るか', detail: 'はい：保存の判断へ' }, { title: '保存に成功するか', detail: 'はい：対象 GPO の判断へ' }, { title: '対象 GPO は選ばれたか', detail: 'はい：CSE と機能側へ' },
        { title: 'CSE と機能側', detail: 'CSE の対応と成功\nフォアグラウンド条件\n機能の再読み込み', tone: 'ok' }],
      responses: [
        { title: '定義の不足', detail: 'Extra Registry Settings\nADMX・ADML の不一致', tone: 'warn' },
        { title: '保存の失敗', detail: 'GPC・GPT の Write 権限\n使用 DC と SYSVOL の到達性', tone: 'warn' },
        { title: '対象の選択条件', detail: 'リンク\nSecurity Filtering\nWMI・ループバック', tone: 'warn' }, null] }],
    footer: 'まず編集先を確かめる：エディターのルートに、ドメイン GPO なら GPO 名と接続 DC、ローカルなら Local Computer Policy が出る\nはいなら次の判断へ進み、いいえなら調べる場所へ進む', footerStrong: true }
];
