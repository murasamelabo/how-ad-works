// 第51章 フォルダー リダイレクトの図（svgfig の型による定義）。中身は diagrams/src/51-folder-redirection.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '51-folder-redirection-03', title: 'アプリが共有のファイルを開くまでの経路', message: 'アプリはシェルから共有の UNC パスを受け取り、そのパスでファイルを開く',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'sh', title: 'シェル', icon: 'layout-panel-left', nodes: [
        { id: 's0', title: '共有のパスを返す', detail: '観測点A\nGetFolderPath\nLocationタブ', icon: 'folder-symlink' }] },
      { id: 'ap', title: 'アプリケーション', icon: 'app-window', nodes: [
        { id: 'a0', title: '場所を問い合わせる', detail: '既知フォルダー\nDocumentsの場所', icon: 'search' },
        { id: 'a1', title: 'そのパスで開く', detail: '読み書きを要求する', icon: 'file-pen' }] },
      { id: 'sv', title: 'ファイル サーバー', icon: S, nodes: [
        { id: 'v1', title: 'セッションを受ける', detail: '観測点B\nGet-SmbSession\n観測点C\nGet-SmbOpenFile', icon: S }] }
    ], links: [
      { from: 'a0', to: 's0', label: '問い合わせ', n: '1', dy: -14 }, { from: 's0', to: 'a0', label: 'UNCパス', n: '2', dy: 14 },
      { from: 'a1', to: 'v1', label: 'SMB', n: '3' }, { from: 'a0', to: 'a1' }] }],
    footer: 'パスの表示だけでは、読み書きがその瞬間にサーバーへ届いたかはわからない', footerStrong: true },

  { id: '51-folder-redirection-01', title: 'パス方針とファイル・キャッシュの分離', relabel: { 'アクセス確認・移動': '確認と移動', 'ファイルを同期': '同期' }, message: 'DC は方針を持ち、ファイルは共有に、オフライン用のコピーは端末のキャッシュにある',
    blocks: [{ type: 'topology', gap: 215, groups: [
      { id: 'dc', title: 'DC', icon: 'database', nodes: [
        { id: 'pol', title: 'ユーザーの GPO', detail: '保存先・移動・解除時の\n方針', icon: 'file-text' },
        { id: 'nt', title: 'DC に本体は置かない', detail: 'SYSVOLにユーザーの\nDocuments本体を保存する\n構成ではない', icon: 'info' }] },
      { id: 'pc', title: 'ユーザーの Windows 端末', icon: 'monitor', nodes: [
        { id: 'cse', title: 'Folder\nRedirection', detail: '現在と新しい\n保存先を比べる', icon: 'folder-sync' },
        { id: 'known', title: '既知フォルダーのパス', detail: '共有のUNCパスを\nアプリに返す', icon: 'folder-symlink' },
        { id: 'cache', title: 'Offline Files', detail: '端末のキャッシュと\nまだ同期していない変更', icon: 'hard-drive' }] },
      { id: 'sg', title: 'ファイル サーバー', icon: S, nodes: [{ id: 'share', title: 'ファイル サーバー', detail: '共有上のデータ・ACL', icon: S }] }
    ], links: [
      { from: 'pol', to: 'cse', label: '方針を取得', n: '1' }, { from: 'cse', to: 'known', label: 'パス更新', n: '2' },
      { from: 'known', to: 'cache', label: 'キャッシュ利用時', dash: true },
      { from: 'cse', to: 'share', label: '確認と移動', n: '3' }, { from: 'share', to: 'cache', label: '同期' }] }] },

  { id: '51-folder-redirection-04', title: '保存先の決め方の3つの選択', message: 'Basic、Advanced、Not configured のどれかを選ぶ',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g0', title: '設定', icon: 'settings', nodes: [{ id: 'set', title: 'Documents のリダイレクト設定', detail: 'プロパティの「Setting」で\n保存先の決め方を選ぶ', icon: 'settings' }] },
      { id: 'g1', title: '保存先の決め方', icon: 'route', nodes: [
        { id: 'bs', title: 'Basic', detail: '全員を同じ場所へ向ける\nルート パスの下に利用者ごとの\nフォルダーを作る方式が既定', icon: 'users' },
        { id: 'ad', title: 'Advanced', detail: 'セキュリティ グループごとに保存先を選ぶ\n部署別にサーバーを分ける場合に使う\n複数のグループに所属すると\n複数の行に当たることがある', icon: 'users-round' },
        { id: 'nc', title: 'Not configured', detail: 'その GPO の方針の削除として扱う\n選んだ削除時の動作に従う', icon: 'file-minus' }] }
    ], links: [
      { from: 'set', to: 'bs', label: '全員が同じ' }, { from: 'set', to: 'ad', label: 'グループごと' }, { from: 'set', to: 'nc', label: '方針を外す' }] }] },

  { id: '51-folder-redirection-05', title: 'CSE が方針を処理する5つの段階', message: 'CSE は2つの一覧を、サインインで対象の決定から順に5段階で処理する',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ge', title: 'グループ ポリシー エンジン', icon: 'file-cog', nodes: [
        { id: 'gpe', title: 'グループ ポリシー\nエンジン', icon: 'file-cog' },
        { id: 'lst', title: '渡す2つの一覧', detail: 'まだ当てはまる方針\n削除された方針', icon: 'list' },
        { id: 'cmp', title: 'CSE が比べるもの', detail: '現在のフォルダー位置\n以前の適用状態\n新しい対象位置', icon: 'scale' }] },
      { id: 'cse', title: 'Folder Redirection CSE の処理\n（サインインのフォアグラウンド）', icon: 'folder-sync', nodes: [
        { id: 's1', title: '1 対象を決める', detail: '方針と以前の状態の\n変化から', icon: 'target' },
        { id: 's2', title: '2 場所を確かめる', detail: 'UNCの解決\n共有へのアクセス\nフォルダーの有無', icon: 'search' },
        { id: 's3', title: '3 フォルダー用意', detail: '作成とACLの設定\nまたは権限と所有者の確認', icon: 'folder-plus' },
        { id: 's4', title: '4 内容を移す', detail: '設定があればコピーして元を消す\n（例外あり）', icon: 'folder-output' },
        { id: 's5', title: '5 シェルへ通知', detail: '新しい位置を\n知らせる', icon: 'bell' }] }
    ], links: [
      { from: 'gpe', to: 'lst', label: '渡す' }, { from: 'lst', to: 'cmp', label: '比べる' },
      { from: 's1', to: 's2', n: '1' }, { from: 's2', to: 's3', n: '2' }, { from: 's3', to: 's4', n: '3' }, { from: 's4', to: 's5', n: '4' }] }],
    footer: 'フォルダー作成、ACL、データ転送、パス切り替えは、それぞれ失敗し得る' },

  { id: '51-folder-redirection-06', title: '切り替わるまでの3回のサインイン', message: '詳細リダイレクトでは、3回目のサインインで Documents が共有へ切り替わる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gr', title: '見る項目', icon: 'rows-3', nodes: [
        { id: 'rl0', title: '処理' }, { id: 'rl1', title: 'Documents\nの場所' }, { id: 'rl2', title: '記録された\nイベント' }] },
      { id: 'i1', title: '1回目（19:39）', icon: 'log-in', nodes: [
        { id: 'p1', title: 'GPO が届くだけ', detail: 'Applied GPOの\n一覧に出る' },
        { id: 'l1', title: 'ローカルのまま', detail: 'プロファイル内の\nDocuments' },
        { id: 'e1', title: '4016・5016', detail: 'CSEの処理が\n開始して成功終了' }] },
      { id: 'i2', title: '2回目（19:43）', icon: 'log-in', nodes: [
        { id: 'p2', title: '同期の要求と延期', detail: '同期モードを要求し\n次のサインインまで延期' },
        { id: 'l2', title: 'ローカルのまま', detail: 'まだ切り替わらない' },
        { id: 'e2', title: '6035・8016・510', detail: '延期と同期処理の\n要求を示す記録' }] },
      { id: 'i3', title: '3回目（19:48）', icon: 'log-in', nodes: [
        { id: 'p3', title: '共有へ切り替える', detail: 'フォルダーを作り\n新しい位置を知らせる', tone: 'ok' },
        { id: 'l3', title: '共有に切り替わる', detail: '共有上の利用者の\nフォルダー', tone: 'ok' },
        { id: 'e3', title: '4016・5016・501', detail: '501はフォルダーの\nリダイレクトの成功', tone: 'ok' }] }
    ], links: [{ from: 'p1', to: 'p2', label: '次回' }, { from: 'p2', to: 'p3', label: '次回' }] }],
    footer: '非同期サインイン最適化下でグループ所属追加を伴う詳細リダイレクトでは、完了まで3回かかることがある' },

  { id: '51-folder-redirection-07', title: '共有ルートの権限と継承', message: '作成の権限をルートだけに付ければ、他の利用者はフォルダーに入れない',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'ok', title: '正しい構成：作成の権限はルートだけ', icon: 'circle-check', nodes: [
        { id: 'r1', title: 'ルート', detail: 'FR-Usersに付くのは作成と一覧だけ\nこのフォルダーのみ（継承しない）', icon: 'folder' },
        { id: 'r2', title: '利用者 A のフォルダー', detail: '利用者Aが作る\nCREATOR OWNERの継承がAのACEになる', icon: 'folder-lock' },
        { id: 'r3', title: '他の利用者は入れない', detail: 'Access is denied', tone: 'ok' }] },
      { id: 'ng', title: '誤った構成：権限を子へ継承する', icon: 'circle-x', nodes: [
        { id: 'w1', title: 'ルート', detail: 'FR-Usersに変更の権限を\nサブフォルダーにも継承する　(OI)(CI)(M)', icon: 'folder' },
        { id: 'w2', title: '利用者のフォルダー', detail: 'FR-Usersの権限が継承で付く\n(I)(OI)(CI)(M)', icon: 'folder-lock' },
        { id: 'w3', title: '他人のファイルが読める', detail: 'secret.txtの内容が返る', tone: 'ng' }] }
    ], links: [
      { from: 'r1', to: 'r2', label: '利用者Aが作る' }, { from: 'r2', to: 'r3', label: '利用者Bが開く' },
      { from: 'w1', to: 'w2', label: '継承される' }, { from: 'w2', to: 'w3', label: '利用者が読む' }] }] },

  { id: '51-folder-redirection-02', title: '移動と方針削除のデータの動き', message: '保存先を変える動きと、方針が対象外になる動きは別である',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g0', title: '保存先の変更と方針の削除', icon: 'folder-sync', nodes: [
        { id: 'old', title: '現在のデータ位置', detail: '正本と未同期変更を確認', icon: 'folder' },
        { id: 'new', title: '新しいリダイレクト先', detail: 'アクセス・容量・\n移動を検証', icon: 'folder-input' },
        { id: 'rem', title: '方針が対象外へ', detail: '以前の削除方針を評価', icon: 'file-minus' }] },
      { id: 'g1', title: '削除時の設定', icon: 'route', nodes: [
        { id: 'leave', title: '共有に残す', detail: '自動でOneDriveへは\n移らない', icon: 'folder' },
        { id: 'local', title: 'ローカルへ戻す', detail: '容量・コピー・\n残存を確認', icon: 'hard-drive' }] }
    ], links: [
      { from: 'old', to: 'new', label: '保存先変更', n: '1' }, { from: 'new', to: 'rem', label: '後の対象変更', n: '2' },
      { from: 'rem', to: 'leave', label: '残す設定' }, { from: 'rem', to: 'local', label: '戻す設定' }] }],
    footer: 'どちらの設定でも共有のデータは消えない。違うのはその後に使う場所', footerStrong: true },

  { id: '51-folder-redirection-08', title: 'オフライン編集から競合の解決まで', message: '同期すると競合になり、Keep both versions を選ぶと両方の内容が残る',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'gr', title: '時間の順', icon: 'clock', nodes: [{ id: 'rl0', title: '切断中' }, { id: 'rl1', title: '再接続後' }, { id: 'rl2', title: '同期と解決' }] },
      { id: 'cl', title: '端末のキャッシュ', icon: 'hard-drive', nodes: [
        { id: 'c0', title: 'v2 に編集', detail: '切断して、キャッシュの\nファイルを編集' },
        { id: 'c1', title: 'v2 のまま', detail: 'キャッシュの内容が返る' },
        { id: 'c2', title: '別名で残る', detail: 'v2が別名のファイル\nになる', tone: 'ok' }] },
      { id: 'st', title: 'Offline Files の状態', icon: 'refresh-cw', nodes: [
        { id: 'm0', title: 'Offline', detail: '(not connected)' },
        { id: 'm1', title: 'Offline', detail: '(need to sync)\n疎通は戻っている' },
        { id: 'm2', title: '競合を解決', detail: 'Keep both versions\nを選ぶ' }] },
      { id: 'sv', title: 'サーバーの共有', icon: S, nodes: [
        { id: 's0', title: 'v3-server に編集', detail: 'サーバー側で、同じ\nファイルを編集' },
        { id: 's1', title: 'v3-server のまま', detail: 'クライアントの変更は\nまだ届いていない' },
        { id: 's2', title: '両方が残る', detail: '元の名前はv3-server\n別名のファイルはv2', tone: 'ok' }] }
    ], links: [
      { from: 'c0', to: 'c1' }, { from: 'c1', to: 'c2' }, { from: 'm0', to: 'm1', label: '再接続' }, { from: 'm1', to: 'm2', label: 'Sync All' },
      { from: 's0', to: 's1' }, { from: 's1', to: 's2' }, { from: 'm2', to: 'c2', label: '解決' }, { from: 'm2', to: 's2', label: '解決' }] }] },

  { id: '51-folder-redirection-14', title: 'アプリがパスを得る2つの方法', message: '問い合わせるアプリはリダイレクト先を使い、固定の文字列のアプリは使わない',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'ga', title: '既知フォルダーの API で問い合わせる', icon: 'search', nodes: [
        { id: 'a1', title: 'アプリケーション', icon: 'app-window' },
        { id: 'k1', title: 'SHGetKnownFolderPath', detail: 'Known Folder IDで問い合わせる', icon: 'code' },
        { id: 'k2', title: 'リダイレクト先', detail: 'シェルが現在の位置として返す共有のパス', icon: 'folder-symlink', tone: 'ok' }] },
      { id: 'gb', title: '固定の文字列でパスを組み立てる', icon: 'type', nodes: [
        { id: 'a2', title: 'アプリケーション', icon: 'app-window' },
        { id: 'f1', title: '固定の文字列', detail: 'Documentsのパスを自分で組み立てる', icon: 'code' },
        { id: 'f2', title: 'ローカルの Documents', detail: 'リダイレクト先に移らない', tone: 'ng' }] }
    ], links: [
      { from: 'a1', to: 'k1', label: '呼び出す' }, { from: 'k1', to: 'k2', label: '現在の位置を返す' },
      { from: 'a2', to: 'f1', label: '文字列で指定' }, { from: 'f1', to: 'f2', label: 'そのまま開く' }] }],
    footer: 'SHGetFolderPath と CSIDL は非推奨で、新しいコードは SHGetKnownFolderPath を使う' },

  { id: '51-folder-redirection-09', title: 'DFS のターゲットが1つの場合と複数の場合', message: 'ターゲットは1つにして、複数のターゲットへ書き込める構成はサポートされない',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'gl', title: 'ターゲットは1つ（サポートされる）', icon: 'circle-check', nodes: [
        { id: 'ul', title: '利用者', icon: 'user' },
        { id: 'nl', title: 'DFS 名前空間', detail: '安定した論理パス', icon: 'folder-tree' },
        { id: 'tl', title: 'ファイル サーバー', icon: S },
        { id: 'rp', title: '複製先', detail: '利用者は使わない', icon: S }] },
      { id: 'gr', title: 'ターゲットが複数（サポートされない）', icon: 'circle-x', nodes: [
        { id: 'oc', title: '端末のキャッシュ', detail: 'Offline Files\nもう1つのコピー', icon: 'hard-drive' },
        { id: 'ur', title: '利用者', icon: 'user' },
        { id: 'nr', title: 'DFS 名前空間', icon: 'folder-tree' }] },
      { id: 'gt', title: 'ターゲット', icon: S, nodes: [
        { id: 't1', title: 'サーバー A', icon: S }, { id: 't2', title: 'サーバー B', icon: S }] }
    ], links: [
      { from: 'ul', to: 'nl' }, { from: 'nl', to: 'tl' }, { from: 'tl', to: 'rp', label: 'DFSR', dash: true },
      { from: 'ur', to: 'oc', label: '同期' }, { from: 'ur', to: 'nr' }, { from: 'nr', to: 't1' }, { from: 'nr', to: 't2' }, { from: 't1', to: 't2', label: 'DFSRで複製' }] }],
    footer: '競合は最後に書いたほうが勝ち、負けたコピーは ConflictAndDeleted へ退避される', footerStrong: true },

  { id: '51-folder-redirection-10', title: '主コンピューターの判定', message: 'サインイン先が主コンピューターのときだけ、リダイレクトを使う',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ad', title: 'AD DS', icon: 'database', nodes: [
        { id: 'usr', title: '利用者 sales01', detail: 'msDS-PrimaryComputerに\nコンピューターのDNを入れる', icon: 'user' },
        { id: 'cmp', title: 'コンピューター\nWS-SALES01', detail: 'msDS-IsPrimaryComputerFor\n（バックリンク）', icon: 'monitor' }] },
      { id: 'gq', title: '判断', icon: 'circle-help', nodes: [
        { id: 'dA', title: 'ポリシーを\n有効にしたか', icon: 'circle-help' },
        { id: 'dB', title: 'サインイン先は\n主コンピューターか', icon: 'circle-help' }] },
      { id: 'gr', title: '結果', icon: 'route', nodes: [
        { id: 'oa', title: 'どのコンピューターでも\nリダイレクトされる', tone: 'ok' },
        { id: 'oy', title: 'リダイレクトと\n移動プロファイルを使う', tone: 'ok' },
        { id: 'ob', title: 'ローカル プロファイルを使う', detail: '以前のリダイレクトは\n削除時の動作に従って外す', tone: 'warn' }] }
    ], links: [
      { from: 'usr', to: 'cmp', label: 'DNで指す', dash: true }, { from: 'cmp', to: 'dB', label: '参照', dash: true },
      { from: 'dA', to: 'dB', label: 'はい' }, { from: 'dA', to: 'oa', label: 'いいえ' },
      { from: 'dB', to: 'oy', label: 'はい' }, { from: 'dB', to: 'ob', label: 'いいえ' }] }],
    footer: '主コンピューターのポリシーは、Folder Redirection の GPO を有効にする前に設定する', footerStrong: true },

  { id: '51-folder-redirection-11', title: '共有から OneDrive の KFM へ移す順序', message: '先に内容をコピーし、次に GPO を無効にして、最後に KFM を有効にする',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'g1', title: '先に', icon: 'copy', nodes: [{ id: 'k1', title: '1 共有の内容を\nコピー', detail: 'Migration Managerなどで\nOneDriveの既存の\nDocuments・Pictures・Desktopへ', icon: 'copy' }] },
      { id: 'g2', title: '次に', icon: 'file-minus', nodes: [{ id: 'k2', title: '2 Folder Redirection\nの GPO を無効にする', detail: '内容は共有に残る', icon: 'file-minus' }] },
      { id: 'g3', title: '最後に', icon: 'cloud', nodes: [{ id: 'k3', title: '3 KFM を有効にする', detail: 'コピー済みのフォルダーと\nまとめられる', icon: 'cloud', tone: 'ok' }] }
    ], links: [{ from: 'k1', to: 'k2', label: 'コピー後' }, { from: 'k2', to: 'k3', label: '無効後' }] }],
    footer: '「共有に残す」設定は、OneDrive へのコピーではない。コピーは先に行う別の工程である\n別の組織の OneDrive へ向いているフォルダーがあるときは、先にそのリダイレクトを外す', footerStrong: true },

  { id: '51-folder-redirection-12', title: 'リダイレクトの各段階と観測点', message: '5つの段階ごとに、別々の観測点で確かめる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'GPO が届く', detail: '適用されたか' }, { title: 'CSE の処理', detail: '開始・成功・延期' }, { title: '処理の結果', detail: '成功・失敗・延期' },
      { title: '現在の位置', detail: 'どこを指すか' }, { title: 'サーバー側', detail: '開かれたファイル' }],
      responsesTitle: '観測点',
      responses: [
        { title: 'gpresult', detail: '適用された\nGPOを一覧する' }, { title: 'GroupPolicy ログ', detail: '4016・5016\n6035・8016' },
        { title: 'Application ログ', detail: '501・502・510\n512・514' }, { title: 'GetFolderPath', detail: 'Personalの値\nLocationタブ' },
        { title: 'Get-SmbOpenFile', detail: 'サーバーで開かれて\nいるファイル' }] }],
    footer: '同じ時刻で比べると、GPO が届いた時点、処理が延期された時点、切り替わった時点を分けて読める', footerStrong: true },

  { id: '51-folder-redirection-13', title: '管理者が作ったフォルダーと CSE が作ったフォルダー', message: '管理者が先に作ったフォルダーでは CSE が失敗し、CSE が作ったフォルダーでは成功する',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'al', title: '管理者が先に作ったフォルダー', icon: 'user-cog', nodes: [
        { id: 'la', title: 'ファイル サーバーの管理者', detail: 'フォルダーを先に作る', icon: 'user-cog' },
        { id: 'lb', title: '所有者は Administrators', detail: '利用者のACEがない', icon: 'folder-lock' },
        { id: 'lc', title: '502　Documents を作れない', detail: 'Access is denied\nDocumentsはローカルのまま', tone: 'ng' }] },
      { id: 'ar', title: 'CSE が作ったフォルダー', icon: 'folder-sync', nodes: [
        { id: 'ra', title: 'CSE', detail: '利用者の権限で作る', icon: 'folder-sync' },
        { id: 'rb', title: '所有者は利用者', detail: '利用者に(F)のACEがある', icon: 'folder-lock' },
        { id: 'rc', title: '501　共有に切り替わる', detail: 'Documentsが共有を指す', tone: 'ok' }] }
    ], links: [
      { from: 'la', to: 'lb', label: '作成' }, { from: 'lb', to: 'lc', label: 'サインイン' },
      { from: 'ra', to: 'rb', label: '作成' }, { from: 'rb', to: 'rc', label: 'サインイン' }] }] }
];