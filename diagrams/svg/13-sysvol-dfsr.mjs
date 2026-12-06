// 第13章 SYSVOLとDFSRの図（svgfig の型による定義）。中身は diagrams/src/13-sysvol-dfsr.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '13-sysvol-dfsr-11', title: 'SYSVOL のフォルダー構成と共有名', message: 'SYSVOL のツリーは、GPO のファイルを置く Policies と scripts の2つに分かれる',
    blocks: [{ type: 'nest', boxes: [{ title: 'SYSVOL のツリー（SYSVOL 共有で公開）', icon: 'folder-tree', cols: 2, items: [
      { title: 'Policies', icon: 'folder', items: [
        { title: 'GPO の GUID の名前のフォルダー', icon: 'folder', items: [
          { title: 'GPT.INI', detail: 'バージョンを記録', icon: 'file-text' },
          { title: 'MACHINE', detail: 'コンピューターの設定', icon: 'monitor' },
          { title: 'USER', detail: 'ユーザーの設定', icon: 'user' }] },
        { title: 'PolicyDefinitions', detail: '管理用テンプレートの\nCentral Store', icon: 'folder-cog' }] },
      { title: 'scripts', icon: 'folder', items: [
        { title: 'ログオンスクリプトなど', icon: 'file-code' },
        { title: 'NETLOGON 共有', detail: 'scripts を公開', icon: 'share-2' }] }
    ] }] }],
    footer: 'scripts は、SYSVOL 共有の中にあるだけでなく、NETLOGON の名前でも共有される' },

  { id: '13-sysvol-dfsr-12', title: '1つの GPO が2つの経路で届く', message: 'GPO の GPC と GPT は別々の経路で別の DC へ届き、DC ごとに片側だけ新しくなる時間がある',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'ea', title: '編集先の DC', icon: S, nodes: [
        { id: 'gpca', title: 'GPC', detail: 'バージョンが\n上がる', icon: 'database' },
        { id: 'gptca', title: 'GPT', detail: 'バージョンが\n上がる', icon: 'file-text' }] },
      { id: 'eb', title: '別の DC', icon: S, nodes: [
        { id: 'gpcb', title: 'GPC', detail: '新しい版が\n届いた', icon: 'database' },
        { id: 'gptcb', title: 'GPT', detail: 'まだ古い版', icon: 'file-text', tone: 'warn' }] },
      { id: 'cl', title: 'クライアント', icon: 'monitor', nodes: [
        { id: 'proc', title: 'GPO を処理', detail: '取得先の DC で\nGPC と GPT を\n組み合わせる', icon: 'monitor' }] }
    ], links: [{ from: 'gpca', to: 'gpcb', label: 'AD DS の複製' }, { from: 'gptca', to: 'gptcb', label: 'DFSR の複製' }, { from: 'proc', to: 'gpcb', label: 'LDAP' }, { from: 'proc', to: 'gptcb', label: 'SMB' }] }],
    footer: '2つの複製は別々に進むので、DC ごとに片側だけ新しい時間が生じる', footerStrong: true },

  { id: '13-sysvol-dfsr-13', title: 'DFSR・AD DS の複製・DFSN の違い', message: 'DFSR と AD DS の複製は別の RPC で DC 間にデータを運び、DFSN はファイルを転送しない',
    blocks: [{ type: 'matrix', labelWidth: 270, columns: [{ title: 'DFSR', icon: 'refresh-cw' }, { title: 'AD DS の複製（DRS）', icon: 'database' }, { title: 'DFS Namespaces（DFSN）', icon: 'folder-tree' }],
      rows: [
        { title: '複製するもの・提供するもの', cells: [
          { title: 'SYSVOL のファイル', detail: 'GPT とスクリプト' },
          { title: 'オブジェクトと属性', detail: 'GPC など' },
          { title: '論理パスと実際の参照先の対応', detail: '提供するもの' }] },
        { title: '通信・ファイルの転送', cells: [
          { title: 'DC 同士の DFSR の RPC', detail: '通信' },
          { title: 'DC 同士の DRS の RPC', detail: '通信' },
          { title: '転送する仕組みではない', detail: 'ファイルの転送', tone: 'ng' }] }
      ] }],
    footer: 'クライアントが SYSVOL を読む通信は SMB（TCP 445）で、DC 同士の複製の通信とは別の経路である' },

  { id: '13-sysvol-dfsr-14', title: 'DFSR の複製グループを構成する要素', message: '複製グループがメンバーと接続と設定をまとめ、複製フォルダーが同期するデータを表す',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'grp', title: '複製グループ', icon: 'users', nodes: [
        { id: 'ma', title: 'メンバー A', icon: S },
        { id: 'mb', title: 'メンバー B', icon: S },
        { id: 'gset', title: 'グループ単位の設定', detail: 'トポロジー\nスケジュール・帯域の制限', icon: 'settings' }] },
      { id: 'fld', title: '複製フォルダー', icon: 'folder', nodes: [
        { id: 'lfa', title: 'ローカルフォルダー', detail: '実データ', icon: 'folder' },
        { id: 'lfb', title: 'ローカルフォルダー', detail: '実データ', icon: 'folder' },
        { id: 'fset', title: 'フォルダー単位の設定', detail: 'フィルター・ローカルパス\nステージング・複製の状態', icon: 'settings' }] }
    ], links: [{ from: 'ma', to: 'mb', label: 'A→B の接続', dx: -70 }, { from: 'mb', to: 'ma', label: 'B→A の接続', dx: 70 }, { from: 'ma', to: 'lfa', label: '実データ', dash: true }, { from: 'mb', to: 'lfb', label: '実データ', dash: true }] }],
    footer: 'SYSVOL の場合：グループは Domain System Volume、フォルダーは SYSVOL Share、メンバーは各 DC' },

  { id: '13-sysvol-dfsr-01', title: 'AD DS 複製と DFSR の責任分担', message: 'GPC と構成は AD DS が DRS で、GPT とスクリプトは DFSR が RPC で、別々に複製する',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'dca', title: 'DC A', icon: S, nodes: [
        { id: 'addca', title: 'AD DS', detail: 'GPC・DFSR 構成', icon: 'database' },
        { id: 'dfdca', title: 'DFSR', detail: 'ファイルを同期', icon: 'refresh-cw' },
        { id: 'sydca', title: 'SYSVOL 共有', detail: 'GPT・スクリプト', icon: 'folder' }] },
      { id: 'dcb', title: 'DC B', icon: S, nodes: [
        { id: 'addcb', title: 'AD DS', detail: 'GPC・DFSR 構成', icon: 'database' },
        { id: 'dfdcb', title: 'DFSR', detail: 'ファイルを同期', icon: 'refresh-cw' },
        { id: 'sydcb', title: 'SYSVOL 共有', detail: 'GPT・スクリプト', icon: 'folder' }] },
      { id: 'clg', title: 'クライアント', icon: 'monitor', nodes: [
        { id: 'cli', title: '適用する端末', detail: 'GPT・スクリプト', icon: 'monitor' }] }
    ], links: [
      { from: 'addca', to: 'dfdca', label: '構成を読む' }, { from: 'dfdca', to: 'sydca', label: 'ファイルを反映' },
      { from: 'addcb', to: 'dfdcb', label: '構成を読む' }, { from: 'dfdcb', to: 'sydcb', label: 'ファイルを反映' },
      { from: 'addca', to: 'addcb', label: 'DRS：構成を複製', bi: true }, { from: 'dfdca', to: 'dfdcb', label: 'RPC：ファイルを複製', bi: true },
      { from: 'sydcb', to: 'cli', label: 'SMB で取得' }] }] },

  { id: '13-sysvol-dfsr-15', title: 'AD DS の中にある DFSR の構成', message: 'DFSR の構成はドメイン NC の二か所にあり、各 DC の DFSR サービスが両方を読む',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'gl', title: 'グローバル側：ドメインで共通の定義', icon: 'globe', nodes: [
        { id: 'g1', title: 'CN=DFSR-GlobalSettings,\nCN=System' },
        { id: 'g2', title: 'CN=Domain System Volume', detail: '複製グループ' }] },
      { id: 'gl2', title: 'グローバル側：複製グループの下', icon: 'globe', nodes: [
        { id: 'g3', title: 'CN=Content', detail: '複製フォルダー\nCN=SYSVOL Share' },
        { id: 'g4', title: 'CN=Topology', detail: 'メンバー\nCN=DC01 など' }] },
      { id: 'lc', title: 'ローカル側：DC ごとの購読', icon: S, nodes: [
        { id: 'l1', title: 'DC のコンピューター\nオブジェクト' },
        { id: 'l2', title: 'CN=DFSR-LocalSettings' },
        { id: 'l3', title: 'CN=Domain System Volume' },
        { id: 'l4', title: 'CN=SYSVOL Subscription', detail: 'msDFSR-Enabled・\nmsDFSR-RootPath など' }] }
    ], links: [{ from: 'g1', to: 'g2', dash: true }, { from: 'g2', to: 'g3', dash: true }, { from: 'g2', to: 'g4', dash: true }, { from: 'l1', to: 'l2', dash: true }, { from: 'l2', to: 'l3', dash: true }, { from: 'l3', to: 'l4', dash: true }] }],
    footer: '各 DC の DFSR サービスは両方を読み、ローカルパスと複製の相手を決める' },

  { id: '13-sysvol-dfsr-16', title: 'SYSVOL の接続の置き場所', message: 'SYSVOL の複製の相手は、KCC が作る接続オブジェクトが決める。RODC には専用の接続がある',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gen', title: '一般の複製グループ', icon: 'users', nodes: [
        { id: 'a1', title: '管理者', detail: 'DFS Management などで\nトポロジーを定義する', icon: 'user-cog' },
        { id: 'a2', title: 'DFSR の構成にある接続', detail: 'fromServer（送信元）\nmsDFSR-Enabled（有効・無効）', icon: 'cable' },
        { id: 'a3', title: 'SYSVOL には使えない', detail: 'DFS Management や Dfsradmin.exe では\nSYSVOL のトポロジーを編集できない', icon: 'ban', tone: 'ng' }] },
      { id: 'sv', title: 'SYSVOL の複製グループ', icon: 'folder-sync', nodes: [
        { id: 'b1', title: 'KCC', detail: 'サイトトポロジーから\n接続オブジェクトを作る', icon: 'workflow' },
        { id: 'b2', title: '接続オブジェクト', detail: '各 DC の NTDS Settings の下にある\n複製の相手とスケジュールを決める', icon: 'cable' },
        { id: 'b3', title: 'RODC 用の接続', detail: 'RODC Connection (SYSVOL)\noptions は0x41', icon: 'shield-check' }] }
    ], links: [{ from: 'a1', to: 'a2', label: '定義する' }, { from: 'b1', to: 'b2', label: '作る' }, { from: 'b2', to: 'b3', label: 'RODC の場合', dash: true }] }] },

  { id: '13-sysvol-dfsr-41', title: '一般の複製グループと SYSVOL の違い', message: '一般の複製グループと SYSVOL の複製グループは、範囲・接続・共有・読み取り専用が違う',
    blocks: [{ type: 'matrix', labelWidth: 190, columns: [{ title: '一般の複製グループ', icon: 'users' }, { title: 'SYSVOL の複製グループ', icon: 'folder-sync', tone: 'acc' }],
      rows: [
        { title: '組める範囲', cells: [{ title: '同じフォレストの複数のドメイン', detail: '別のフォレストとは組めない' }, { title: '同じドメインの DC だけ', tone: 'acc' }] },
        { title: '接続の決め方', cells: [{ title: '管理者がトポロジーを定義する', detail: 'サイトリンクのコストは使わない' }, { title: 'AD DS の接続オブジェクトに従う', detail: '設計したスケジュールで変更を運ぶ', tone: 'acc' }] },
        { title: '共有との関係', cells: [{ title: '共有と複製は独立している', detail: '共有されていなくてもよい' }, { title: '共有の公開は初期同期に結び付く', detail: 'GPO を配るのに必要な共有', tone: 'acc' }] },
        { title: '読み取り専用', cells: [{ title: '読み取り専用の複製フォルダー', detail: 'Windows Server 2008 R2以降' }, { title: 'メンバーにあたるのは RODC', detail: 'RODC Connection (SYSVOL)など', tone: 'acc' }] }
      ] }] },

  { id: '13-sysvol-dfsr-17', title: 'DFSR がボリューム上に持つデータ', message: '複製フォルダーの下に実データと作業領域があり、DFSR の DB はボリュームに1つある',
    blocks: [{ type: 'nest', boxes: [{ title: 'NTFS ボリューム（DFSR の DB はボリュームごとに1つ）', icon: 'hard-drive', items: [
      { title: '複製フォルダーのローカルパス', icon: 'folder', items: [
        { title: '実データのツリー', detail: '利用者やシステムが読み書きする', icon: 'folder-tree' },
        { title: 'DfsrPrivate（隠しフォルダー）：DFSR の作業領域', icon: 'folder-lock', cols: 3, items: [
          { title: 'ステージング', detail: '送る前のファイルを準備\n圧縮と RDC の計算に使う\nSYSVOL は staging areas', icon: 'package' },
          { title: 'ConflictAndDeleted', detail: '競合に負けた版と\n削除したファイルを退避\n容量超過で一部が消える', icon: 'archive' },
          { title: 'PreExisting', detail: '初期同期の前から\nあった内容を保管', icon: 'history' }] }] },
      { title: 'DFSR のデータベース（ESE）', detail: 'ファイルごとのメタデータ：識別子・バージョン・変更の処理状況・相手の状態', icon: 'database' }
    ] }] }] },

  { id: '13-sysvol-dfsr-08', title: 'SYSVOL 共有と複製のルート', message: 'SYSVOL 共有のドメイン名のフォルダーはジャンクションで、DFSR が複製するツリーを指す',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'sh', title: '共有', icon: 'share-2', nodes: [
        { id: 'c1', title: 'SYSVOL 共有', detail: 'Path：\nC:\\WINDOWS\\SYSVOL\\sysvol', icon: 'folder' },
        { id: 'r1', title: 'NETLOGON 共有', detail: 'SCRIPTS フォルダーを公開\nジャンクションの先にある', icon: 'folder' }] },
      { id: 'jn', title: 'ジャンクション', icon: 'link', nodes: [
        { id: 'c2', title: 'ドメイン名のフォルダー', detail: 'ジャンクション\n（LinkType：Junction）\nTarget：\nC:\\WINDOWS\\SYSVOL\\domain', icon: 'link' }] },
      { id: 'rt', title: '複製のルート', icon: 'folder-tree', nodes: [
        { id: 'c3', title: '複製ルート', detail: 'C:\\WINDOWS\\SYSVOL\\domain\nGPO とスクリプトのツリー', icon: 'folder-tree' },
        { id: 'dfsr', title: 'DFSR', detail: 'msDFSR-RootPath の値が\n複製ルートを示す', icon: 'refresh-cw' }] }
    ], links: [{ from: 'c1', to: 'c2', label: '共有の配下', dash: true }, { from: 'r1', to: 'c2', label: '経由' }, { from: 'c2', to: 'c3', label: '参照先', dash: true }, { from: 'dfsr', to: 'c3', label: '複製する' }] }],
    footer: '移行したドメインでは、共有のパスが SYSVOL_DFSR の下に変わる' },

  { id: '13-sysvol-dfsr-19', title: 'USN ジャーナルが押し出される様子', message: '変更が続いて未処理の記録が押し出されると、DFSR は見比べで回復し、複製を止める',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'la', title: 'NTFS の USN ジャーナル\n（ボリュームごとの連番）：通常', icon: 'scroll-text', nodes: [
        { id: 'a0', title: '古い記録', detail: '切り詰め済み' },
        { id: 'a1', title: '処理済み', detail: 'First Usn 以降' },
        { id: 'a2', title: '未処理', detail: 'DFSR の読み位置から\nNext Usn まで' }] },
      { id: 'lb', title: 'NTFS の USN ジャーナル\n（ボリュームごとの連番）：変更が続いた後', icon: 'scroll-text', nodes: [
        { id: 'b0', title: '古い記録', detail: '処理済みの分も含めて\n切り詰められた' },
        { id: 'b1', title: '押し出された', detail: '未処理のまま\n消えた記録', tone: 'ng' },
        { id: 'b2', title: '未処理', detail: 'First Usn から\nNext Usn まで' }] }
    ], links: [{ from: 'a2', to: 'b2', label: '変更が続く' }] },
    { type: 'steps', numbered: true, steps: [
      { title: 'journal wrap', detail: '未処理の記録が押し出され\nDFSR が変更を追えない', tone: 'ng' },
      { title: 'DFSR の回復', detail: '既存のファイルとフォルダーに\njournalWrap の印を付け\nファイルシステムと見比べる' },
      { title: '複製を止める', detail: '見比べが終わるまで\nそのボリュームの複製を\n両方向とも止める', tone: 'warn' }] }] },

  { id: '13-sysvol-dfsr-02', title: '変更検出から受信確定まで', message: '変更を検出して登録し、知識を比べ、RPC と RDC で送って、受信側で確定する',
    blocks: [{ type: 'topology', gap: 450, groups: [
      { id: 'sn', title: '送信側のメンバー', icon: S, nodes: [
        { id: 's1', title: 'USN ジャーナルを読む', detail: '複製対象とフィルターを検査', icon: 'scroll-text' },
        { id: 's2', title: '管理 DB に登録', detail: '識別子と新しいバージョン', icon: 'database' },
        { id: 's3', title: 'ステージングに準備', detail: '要求された内容を用意する', icon: 'package' }] },
      { id: 'rc', title: '受信側のメンバー', icon: S, nodes: [
        { id: 'r2', title: '管理 DB', detail: 'バージョンの知識', icon: 'database' },
        { id: 'r3', title: 'RDC で取得', detail: '手元のデータと組み合わせる', icon: 'puzzle' },
        { id: 'r4', title: '受信側で確定', detail: '競合・ロック・内容・DB 更新', icon: 'check-circle' }] }
    ], links: [{ from: 's1', to: 's2' }, { from: 's2', to: 's3' }, { from: 'r2', to: 'r3' }, { from: 'r3', to: 'r4' },
      { from: 's2', to: 'r2', label: '知識を比べる', n: 1, bi: true }, { from: 's3', to: 'r3', label: 'RPC・RDC（暗号化通信）', n: 2 }] }],
    footer: '公開資料に基づく論理的な順序で、内部のスレッド構成を表すものではない' },

  { id: '13-sysvol-dfsr-20', title: 'RDC は違うブロックだけを送る', message: '署名を比べ、違うブロックだけを送り、受信側が手元のブロックと組み合わせる',
    blocks: [{ type: 'topology', gap: 240, groups: [
      { id: 'snd', title: '送信側（新しいファイル）', icon: S, nodes: [
        { id: 's1', title: 'ブロック1' }, { id: 's2', title: 'ブロック2' },
        { id: 's3', title: 'ブロック3', detail: '内容が変わった', tone: 'warn' }, { id: 's4', title: 'ブロック4' }] },
      { id: 'rcv', title: '受信側（手元のファイル）', icon: S, nodes: [
        { id: 'r1', title: 'ブロック1' }, { id: 'r2', title: 'ブロック2' },
        { id: 'r3', title: 'ブロック3', detail: '古い内容', tone: 'warn' }, { id: 'r4', title: 'ブロック4' }] }
    ], links: [{ from: 's1', to: 'r1', label: '署名が同じ', dash: true }, { from: 's2', to: 'r2', label: '署名が同じ', dash: true }, { from: 's3', to: 'r3', label: '署名が違う：送る', tone: 'warn' }, { from: 's4', to: 'r4', label: '署名が同じ', dash: true }] }],
    footer: '受信側が、手元のブロック1・2・4と届いたブロック3から、新しいファイルを組み立てる', footerStrong: true },

  { id: '13-sysvol-dfsr-21', title: '競合・削除・長い切断の扱い', message: '競合は最後の保存が勝ち、削除は標識で伝わり、長い切断は鮮度保護が止める',
    blocks: [{ type: 'topology', gap: 40, groups: [
      { id: 'cf', title: '競合：同じファイルを別々に更新', icon: 'git-compare', nodes: [
        { id: 'cf1', title: '最後に保存された版を採用', detail: 'どちらが後かは\nタイムスタンプで判断', icon: 'clock' },
        { id: 'cf2', title: '負けた版を退避する', detail: '競合を解決したメンバーの\nConflictAndDeleted へ移す', icon: 'archive' },
        { id: 'cf3', title: '時刻がずれていると', detail: '意図しない版が勝つことがある', icon: 'triangle-alert', tone: 'warn' }] },
      { id: 'tb', title: '削除：ファイルを消す', icon: 'trash', nodes: [
        { id: 'tb1', title: 'tombstone', detail: 'なくなったことを\n記録して他へ伝える', icon: 'flag' },
        { id: 'tb2', title: '削除が戻らない', detail: '古い版のメンバーが\n戻っても復活しない', icon: 'ban' },
        { id: 'tb3', title: 'AD DS の仕組みとは別', detail: '削除済みオブジェクトとは\n別の管理状態', icon: 'database' }] },
      { id: 'fr', title: '長く切断していたメンバー', icon: 'unplug', nodes: [
        { id: 'fr1', title: 'コンテンツ鮮度保護', detail: '長く切断していたメンバーの\n複製を止める', icon: 'shield-check' },
        { id: 'fr2', title: 'イベント 4012など', detail: 'DFS Replication の\nイベントログに記録', icon: 'scroll-text' },
        { id: 'fr3', title: '再起動だけで戻さない', detail: '戻す前に基準の DC と\nバックアップを確かめる', icon: 'triangle-alert', tone: 'warn' }] }
    ], links: [{ from: 'cf1', to: 'cf2' }, { from: 'tb1', to: 'tb2' }, { from: 'fr1', to: 'fr2' }] }] },

  { id: '13-sysvol-dfsr-40', title: '変更が複製される条件', message: '変更は、接続が有効でスケジュールが開く間に複製され、切断中の変更には4つの条件がある',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'now', title: 'ふだんの複製：\n接続が有効で、スケジュールが開いている間', icon: 'refresh-cw', nodes: [
        { id: 'k1', title: '接続が有効', detail: '無効なら\n変更は未反映のまま', icon: 'cable' },
        { id: 'k2', title: 'スケジュールが開く', detail: '閉じていれば\n変更は未反映のまま', icon: 'calendar-clock' },
        { id: 'k3', title: '複製が始まる', detail: '検出してから\n通常は数秒以内', icon: 'play', tone: 'ok' }] },
      { id: 'off', title: '切断中に発生した変更が、\n回線の復旧後に送られる条件', icon: 'unplug', nodes: [
        { id: 'g0', title: 'USN ジャーナル', detail: '一巡していない', icon: 'scroll-text' },
        { id: 'g1', title: 'DB', detail: '正常である', icon: 'database' },
        { id: 'g2', title: 'ステージング', detail: '容量が足りている', icon: 'package' },
        { id: 'g3', title: 'コンテンツ鮮度保護', detail: '期限を超えていない', icon: 'shield-check' }] }
    ], links: [{ from: 'k1', to: 'k2' }, { from: 'k2', to: 'k3' }] }],
    footer: '条件が欠けた場合は、回線が戻っても、回復や判断が必要になる' },

  { id: '13-sysvol-dfsr-35', title: 'DFSR が複製するものと複製しないもの', message: 'NTFS のアクセス許可は複製されるが、SMB の共有のアクセス許可は複製されない',
    blocks: [{ type: 'grid', groups: [
      { title: '複製される', tone: 'ok', cols: 2, rowHeight: 120, items: [
        { name: 'NTFS のアクセス許可', detail: '内容が変わらなくても、変更は\n複製の対象になる', icon: 'shield-check' },
        { name: '代替データストリーム', detail: 'NTFS のアクセス許可と同じく\n複製される', icon: 'layers' },
        { name: 'シンボリックリンク', detail: 'リンク先の内容の複製は\n保証されない', icon: 'link' },
        { name: 'Data Deduplication・SIS・HSM', detail: '再解析点を持つファイルは\n普通のファイルとして複製される', icon: 'copy' }] },
      { title: '複製されない', tone: 'weak', cols: 2, rowHeight: 120, items: [
        { name: 'SMB の共有のアクセス許可', detail: '共有の設定は\n他のサーバーへ写されない', icon: 'share-2' },
        { name: 'EFS で暗号化したファイル', detail: '複製されない。複製済みのものを\n暗号化すると他のメンバーから削除', icon: 'lock' },
        { name: 'ハードリンクとジャンクション', detail: 'どちらも複製されない\nジャンクションはイベント 4406を記録', icon: 'link-2' },
        { name: 'フィルターで除外したもの', detail: 'そのメンバーの共有には見えても\n他のメンバーへは届かない', icon: 'filter' }] }
    ] }] },

  { id: '13-sysvol-dfsr-47', title: 'DFSR の複製とバックアップの違い', message: '複製は誤った変更も他の DC へ広げる。戻すための内容はバックアップが別に持つ',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'rep', title: 'DFSR の複製：現在の内容の写しが増えるだけ', icon: 'refresh-cw', nodes: [
        { id: 'd1', title: 'DC1', detail: '誤って削除、または\n壊れた内容で更新', icon: S, tone: 'ng' },
        { id: 'd2', title: 'DC2', detail: '正常な変更として\n同じ内容になる', icon: S },
        { id: 'd3', title: 'DC3', detail: '正常な変更として\n同じ内容になる', icon: S }] },
      { id: 'bk', title: 'バックアップ：過去の正しい内容を、別に保持する', icon: 'archive', nodes: [
        { id: 'b1', title: 'DC の system state', detail: 'AD DS と SYSVOL を\nそろえて保存する', icon: 'hard-drive' },
        { id: 'b2', title: 'GPO のバックアップ', detail: 'GPO を1つずつ保存する\n個々の GPO を戻すのに役立つ', icon: 'file-text' }] }
    ], links: [{ from: 'd1', to: 'd2', label: '複製' }, { from: 'd2', to: 'd3', label: '複製' }] }],
    footer: '複数の DC に同じ SYSVOL があるだけでは、バックアップにならない。\nGPO のバックアップは、フォレスト全体の回復や複製全体の復旧の代わりにはならない' },
  { id: '13-sysvol-dfsr-27', title: '新しい DC で SYSVOL が使えるまで', message: '新しい DC は初期同期が終わるまで SYSVOL と NETLOGON を公開しない',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'wt', title: '共有は未公開（DC として広告されない）', icon: 'lock', nodes: [
        { id: 'i1', title: '昇格', detail: 'AD DS の DB を\n受け取る', icon: 'server-cog' },
        { id: 'i2', title: '初期同期待ち', detail: 'イベント 4614\n上流の DC を待つ', icon: 'hourglass', tone: 'warn' }] },
      { id: 'rd', title: '共有を公開', icon: 'share-2', nodes: [
        { id: 'i3', title: '同期が完了', detail: 'イベント 4604', icon: 'check-circle' },
        { id: 'i4', title: '共有を公開', detail: 'SYSVOL と\nNETLOGON', icon: 'share-2', tone: 'ok' }] }
    ], links: [{ from: 'i1', to: 'i2', n: 1 }, { from: 'i2', to: 'i3', n: 2 }, { from: 'i3', to: 'i4', n: 3 }] }],
    footer: 'DNS に DC のレコードが登録されただけでは、DC の準備ができたことにならない。\n空や不完全な SYSVOL を手動で共有すると、別の障害を生む' },

  { id: '13-sysvol-dfsr-28', title: '権限のない同期と権限のある同期の違い', message: '権限のない同期は1台が取り直し、権限のある同期は基準の1台を全 DC へ広げる',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'na', title: '権限のない同期：壊れた1台が取り直す', icon: 'download', nodes: [
        { id: 'h1', title: '正常な DC', icon: S },
        { id: 'bx', title: '壊れた DC', detail: 'SYSVOL を取り直す', icon: 'server-off', tone: 'ng' },
        { id: 'h2', title: '正常な DC', icon: S },
        { id: 'nn', title: '正常な DC の内容で初期化し直す', detail: 'イベントは4114、4614、4604の順', icon: 'refresh-cw' }] },
      { id: 'au', title: '権限のある同期：基準の1台を全 DC へ広げる', icon: 'upload', nodes: [
        { id: 't1', title: '他の DC', detail: '権限のない同期の\n手順に含める', icon: S },
        { id: 'sx', title: '基準の DC', detail: 'PDC エミュレーター\nが望ましい', icon: 'key-round', tone: 'acc' },
        { id: 't2', title: '他の DC', detail: '権限のない同期の\n手順に含める', icon: S },
        { id: 'an', title: '基準の DC の内容を全 DC へ広げる', detail: '基準の DC はイベント 4602を記録', icon: 'refresh-cw' }] }
    ], links: [{ from: 'h1', to: 'bx', label: '取得' }, { from: 'h2', to: 'bx', label: '取得' }, { from: 'sx', to: 't1', label: '広げる' }, { from: 'sx', to: 't2', label: '広げる' }] }] },

  { id: '13-sysvol-dfsr-46', title: '回復の種類と影響の範囲', message: 'DFSR の回復は種類ごとにすることが違い、DB がボリュームに1つなので同じボリューム全体に及ぶ',
    blocks: [{ type: 'topology', gap: 36, groups: [
      { id: 'db', title: 'DB の回復', icon: 'database', nodes: [
        { id: 'db1', title: 'することは', detail: 'ローカルの複製の\nメタデータを\n整合した状態に戻す' },
        { id: 'db2', title: 'ちがい', detail: 'ファイルの内容を\n丸ごと受け取り直す\n初期同期とは違う' }] },
      { id: 'jr', title: 'ジャーナルの回復\n（2.4.1節）', icon: 'scroll-text', nodes: [
        { id: 'jr1', title: 'することは', detail: '変更の記録が失われた\nときに、ファイルシステムと\nメタデータを見比べ直す' },
        { id: 'jr2', title: 'ちがい', detail: 'DB の物理的な破損を\n直す処理ではない' }] },
      { id: 'dl', title: 'DB の削除と作り直し', icon: 'trash', nodes: [
        { id: 'dl1', title: 'することは', detail: 'ローカルのファイルの\n履歴を失い、初期同期で\n相手と見比べ直す' },
        { id: 'dl2', title: '注意', detail: 'ローカルのファイルが\n競合に負けて退避されたり\n置き換えられたりする', tone: 'warn' }] },
      { id: 'vol', title: 'ボリューム：DB は1つなので、\n回復は同じボリュームの\n複製フォルダーすべてに及ぶ', icon: 'hard-drive', nodes: [
        { id: 'v1', title: 'SYSVOL の\n複製フォルダー', icon: 'folder' },
        { id: 'v2', title: 'DB', detail: 'ボリュームに1つ', icon: 'database' },
        { id: 'v3', title: '一般データの\n複製フォルダー', icon: 'folder' }] }
    ], links: [{ from: 'v2', to: 'v1', label: '回復' }, { from: 'v2', to: 'v3', label: '回復' }] }] },

  { id: '13-sysvol-dfsr-29', title: 'FRS と DFSR が使える範囲', message: 'FRS は Server 2016まで SYSVOL を複製でき、DFSR の SYSVOL 複製は Server 2008以降である',
    blocks: [{ type: 'matrix', labelWidth: 0, columns: [{ title: 'Windows 2000・Server 2003' }, { title: 'Server 2003 R2' }, { title: 'Server 2008以降' }, { title: 'Server 2016' }, { title: 'Server 2019以降' }],
      rows: [
        { title: ' ', cells: [{ title: 'FRS', detail: 'SYSVOL と旧 DFS の\nリンクターゲットの\nファイルを複製' }, { title: 'FRS', detail: 'SYSVOL を複製できる' }, { title: 'FRS', detail: 'SYSVOL を複製できる' }, { title: 'FRS', detail: 'SYSVOL を複製できる' }, { title: 'FRS では昇格できない', detail: 'SYSVOL 複製には\n使えない', tone: 'ng' }] },
        { title: ' ', cells: ['―', { title: 'DFSR（一般のフォルダー）', detail: 'Server 2003 R2で導入。\nこの時点では SYSVOL を\n複製できない' }, '―', '―', '―'] },
        { title: ' ', cells: ['―', '―', { title: 'DFSR（SYSVOL）', detail: 'ドメイン機能レベルが\nServer 2008以上で、\nそれに対応した DC が必要', tone: 'ok' }, { title: 'DFSR（SYSVOL）', detail: 'SYSVOL を複製できる', tone: 'ok' }, { title: 'DFSR（SYSVOL）', detail: 'SYSVOL を複製できる', tone: 'ok' }] }
      ], rowHeight: 130 }],
    footer: 'FRS で SYSVOL を複製しているドメインは、Server 2019以降の DC を追加する前に、DFSR への移行を済ませる', footerStrong: true },

  { id: '13-sysvol-dfsr-03', title: 'SYSVOL 移行の安定状態', message: '移行には4つの安定状態があり、状態3に進むと戻れない',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'g0', title: '0：Start', nodes: [{ id: 'a0', title: 'FRS が複製', detail: 'SYSVOL', icon: 'refresh-cw' }, { id: 'b0', title: '共有の参照先', detail: 'SYSVOL', icon: 'share-2' }] },
      { id: 'g1', title: '1：Prepared', nodes: [{ id: 'a1', title: 'FRS と DFSR', detail: 'DFSR は\nSYSVOL_DFSR に\n写しを作る', icon: 'refresh-cw' }, { id: 'b1', title: '共有の参照先', detail: 'SYSVOL\n（FRS 側）', icon: 'share-2' }] },
      { id: 'g2', title: '2：Redirected', nodes: [{ id: 'a2', title: 'FRS と DFSR', detail: 'FRS は元の\nSYSVOL を\n複製し続ける', icon: 'refresh-cw' }, { id: 'b2', title: '共有の参照先', detail: 'SYSVOL_DFSR', icon: 'share-2' }] },
      { id: 'g3', title: '3：Eliminated', nodes: [{ id: 'a3', title: 'DFSR だけ', detail: '元の SYSVOL は削除\nFRS は複製しなくなる', icon: 'refresh-cw', tone: 'ok' }, { id: 'b3', title: '共有の参照先', detail: 'SYSVOL_DFSR', icon: 'share-2', tone: 'ok' }] }
    ], links: [{ from: 'a0', to: 'a1', label: '進む' }, { from: 'a1', to: 'a2', label: '進む' }, { from: 'a2', to: 'a3', label: '進む' }, { from: 'b1', to: 'b0', label: '戻す', dash: true }, { from: 'b2', to: 'b1', label: '戻す', dash: true }] }],
    footer: '実線は次の状態へ進める。点線は正式な手順に従うロールバック。状態3からは戻れない', footerStrong: true },

  { id: '13-sysvol-dfsr-30', title: '移行の目標と各 DC の到達状態', message: '目標は PDC エミュレーターが AD DS に書き、各 DC が読んで移行し、ローカル状態を返す',
    blocks: [{ type: 'topology', gap: 300, groups: [
      { id: 'pd', title: 'PDC エミュレーター', icon: 'key-round', nodes: [
        { id: 'p1', title: '目標を設定', detail: 'dfsrmig /setglobalstate', icon: 'target' },
        { id: 'p2', title: 'AD DS（移行状態）', detail: 'グローバル目標と\n各 DC のローカル状態\n（msDFSR-Flags）', icon: 'database' },
        { id: 'p3', title: '到達を確かめる', detail: 'dfsrmig /getmigrationstate\nAD DS 上の目標と各 DC を比較', icon: 'list-checks' }] },
      { id: 'dc', title: '各 DC', icon: S, nodes: [
        { id: 'd1', title: 'AD DS', detail: 'AD 複製で目標が届き\nローカル状態も\n保持する', icon: 'database' },
        { id: 'd2', title: 'DFSR サービス', detail: '目標に合わせて移行を進め\nローカル状態を更新する', icon: 'refresh-cw' }] }
    ], spread: false, links: [{ from: 'p1', to: 'p2', label: '目標を書く', dx: -60 }, { from: 'p3', to: 'p2', label: 'AD DS から読む', dx: -60 },
      { from: 'p2', to: 'd1', label: 'AD 複製：目標', dy: -14 }, { from: 'd1', to: 'p2', label: 'AD 複製：ローカル状態', dy: 14 }, { from: 'd2', to: 'd1', label: '読取・状態更新', bi: true, dx: -70 }] }] },

  { id: '13-sysvol-dfsr-50', title: '移行の段階ごとに確かめること', message: '移行は段階ごとに確かめることが違い、状態3は戻れないので進む前に準備する',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'p', title: 'Prepared（状態1）', icon: 'folder-sync', nodes: [
        { id: 'p1', title: 'SYSVOL_DFSR のツリー', detail: 'できている', icon: 'folder-tree' },
        { id: 'p2', title: 'DFSR の初期同期', detail: '終わり、内容がそろっている', icon: 'refresh-cw' }] },
      { id: 'r', title: 'Redirected（状態2）', icon: 'folder-sync', nodes: [
        { id: 'r1', title: '共有の参照先', detail: 'SYSVOL_DFSR の下を\n指している', icon: 'share-2' },
        { id: 'r2', title: 'GPO のバージョン', detail: 'AD 側とファイル側が\n一致している', icon: 'file-text' }] },
      { id: 'e', title: 'Eliminated（状態3）', icon: 'folder-sync', nodes: [
        { id: 'e1', title: '戻れない', detail: '状態3へ進むと\n元に戻せない', icon: 'ban', tone: 'ng' },
        { id: 'e2', title: '進む前の準備', detail: '復旧用のバックアップと\nDFSR での運用の\n準備を整える', icon: 'archive', tone: 'warn' }] }
    ], links: [{ from: 'p1', to: 'r1' }, { from: 'r1', to: 'e1' }, { from: 'p2', to: 'r2' }, { from: 'r2', to: 'e2' }] },
    { type: 'grid', groups: [{ cols: 2, rowHeight: 100, items: [
      { name: '次の状態へ進む前に、3つを確かめる', detail: 'すべての DC が到達・\nAD と SYSVOL が収束・\nクライアントが正しい内容を取得できる', icon: 'list-checks' },
      { name: '移行の前に洗い出す', detail: 'すべての DC・長くオフラインの DC・\nメタデータだけ残る DC・RODC・\n拠点間の回線', icon: 'search' }] }] }] },

  { id: '13-sysvol-dfsr-49', title: '権限の不足で移行が止まる流れ', message: '権利が欠けると DFSR が更新に失敗して移行が止まり、権利を戻して操作をやり直す',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'why', title: '止まる流れ', icon: 'octagon-x', nodes: [
        { id: 'w1', title: '権利を取り除く', detail: 'Administrators から\nManage Auditing and\nSecurity Log', icon: 'user-minus' },
        { id: 'w2', title: 'DFSR が更新に失敗する', detail: 'DFSR-LocalSettings の\nセキュリティ記述子を\n書き換えられない', icon: 'ban', tone: 'ng' },
        { id: 'w3', title: '移行が進まない', detail: 'イベント 8028・6016に\nAccess is denied が出る\nPrepared へ進めない', icon: 'octagon-x', tone: 'ng' }] },
      { id: 'fix', title: '直す手順', icon: 'wrench', nodes: [
        { id: 's0', title: 'gpresult /h', detail: 'どの GPO が権利を\n設定しているか確認', icon: 'search' },
        { id: 's1', title: 'GPO で権利を戻す', detail: 'Administrators に\n権利を戻す', icon: 'user-plus' },
        { id: 's2', title: 'サインインし直す', detail: 'ポリシーが届いた後\nトークンを更新する', icon: 'log-in' },
        { id: 's3', title: '移行をやり直す', detail: 'PDC エミュレーターで\n操作する', icon: 'rotate-cw', tone: 'ok' }] }
    ], links: [{ from: 'w1', to: 'w2' }, { from: 'w2', to: 'w3' }, { from: 's0', to: 's1' }, { from: 's1', to: 's2' }, { from: 's2', to: 's3' }] }],
    footer: '共有や NTFS の許可を直しても解決しない。SYSVOL を手で共有して回避しない', footerStrong: true },

  { id: '13-sysvol-dfsr-22', title: 'DFSR のメンバー間の通信', message: 'DFSR は RPC エンドポイントマッパーで動的ポートを知ってから、暗号化して接続する',
    blocks: [{ type: 'topology', gap: 320, groups: [
      { id: 'da', title: 'DC A', icon: S, nodes: [
        { id: 'dfa', title: 'DFSR サービス', detail: 'LocalSystem で動作\nコンピューターとして\n認証して通信する', icon: 'refresh-cw' },
        { id: 'ada', title: 'AD DS', detail: '構成を持つ', icon: 'database' }] },
      { id: 'db', title: 'DC B', icon: S, nodes: [
        { id: 'epm', title: 'エンドポイントマッパー', detail: 'TCP 135', icon: 'map-pin' },
        { id: 'dfb', title: 'DFSR サービス', detail: '動的ポートで待ち受ける\n49152〜65535の範囲', icon: 'refresh-cw' },
        { id: 'adb', title: 'AD DS', detail: '構成を持つ', icon: 'database' }] }
    ], links: [{ from: 'dfa', to: 'epm', label: 'ポートを問い合わせる', n: 1 }, { from: 'dfa', to: 'dfb', label: '動的ポートへ接続（暗号化）', n: 2 }, { from: 'dfa', to: 'ada', label: 'LDAP で構成を読む', dx: -60 }, { from: 'dfb', to: 'adb', label: 'LDAP で構成を読む', dx: -60 }] }],
    footer: '相手の認証は Kerberos。名前解決と時刻の一致が前提になる' },

  { id: '13-sysvol-dfsr-42', title: 'MS-FRS2の抽象データモデル', message: 'ファイルとメタデータを分けて持ち、接続は要求側と送信側で表し、セッションが文脈を持つ',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'mb', title: 'ファイルとメタデータを分けて持つ', icon: 'split', nodes: [
        { id: 'sto', title: 'File Replication\nStore', detail: '実際のファイルと\nその構造', icon: 'folder' },
        { id: 'dbm', title: 'Database', detail: '変更の記録と\nversion chain vector\nなどのメタデータ', icon: 'database' }] },
      { id: 'cl', title: '要求側（クライアント）', icon: 'monitor', nodes: [
        { id: 'inc', title: 'InConnection', detail: '受信側から供給側への\n構成上の接続の状態', icon: 'cable' }] },
      { id: 'sv', title: '送信側（サーバー）', icon: S, nodes: [
        { id: 'out', title: 'Outbound\nConnection', detail: '特定の複製グループに\nついて要求側と送信側を\nつなぐ', icon: 'cable' },
        { id: 'ses', title: 'Replicated Folder\nSession', detail: '接続の上で、特定の\n複製フォルダーを扱う\nための文脈', icon: 'folder-sync' }] }
    ], links: [{ from: 'sto', to: 'dbm', label: '別々に持つ', dash: true, dx: 70 }, { from: 'inc', to: 'out' }, { from: 'out', to: 'ses', label: 'セッション', dx: 70 }] }],
    footer: '役割は方向ごとに決まる：ある方向の複製では提供する側になり、逆方向では要求する側になる\n外部から見た動作を説明するモデルで、ESE のテーブルの定義ではない' },

  { id: '13-sysvol-dfsr-23', title: '接続とセッションを確立する手順', message: '要求側が接続とセッションを順に要求し、送信側がそれぞれ検査して成否を返す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'rq', title: '要求側（クライアント）', icon: 'monitor' }, { id: 'sd', title: '送信側（サーバー）', icon: S }],
      steps: [
        { id: 'rq1', lane: 'rq', row: 0, title: '接続を要求する', detail: '複製グループの ID と\n接続の ID を渡す' },
        { id: 'sd1', lane: 'sd', row: 0, title: '接続を検査する', detail: 'メンバーか・接続が有効か\n向き・バージョン' },
        { id: 'rq2', lane: 'rq', row: 1, title: 'セッションを要求する', detail: '接続の ID と\n複製フォルダーの ID を渡す' },
        { id: 'sd2', lane: 'sd', row: 1, title: 'セッションを検査する', detail: 'フォルダーに参加し有効か\n読み取り専用なら失敗' }],
      links: [{ from: 'rq1', to: 'sd1', label: 'EstablishConnection', n: '1', dy: -14 }, { from: 'sd1', to: 'rq1', label: '成功または失敗', n: '2', dy: 14 },
        { from: 'rq2', to: 'sd2', label: 'EstablishSession', n: '3', dy: -14 }, { from: 'sd2', to: 'rq2', label: '成功または失敗', n: '4', dy: 14 }] }],
    footer: 'SYSVOL では、要求側が同じドメインの DC でない場合も、送信側が DC でない場合も失敗する' },

  { id: '13-sysvol-dfsr-43', title: 'FRS_UPDATE が持つ項目', message: 'FRS_UPDATE は1つのファイルの状態を伝え、更新すると UID は変わらず GVSN だけが進む',
    blocks: [{ type: 'grid', groups: [{ title: 'FRS_UPDATE：1つのファイルの状態を相手に伝える複製メタデータ', cols: 3, rowHeight: 120, items: [
      { name: 'UID', detail: 'どのファイルか\nDB の GUID＋作成時の VSN', icon: 'fingerprint-pattern' },
      { name: 'GVSN', detail: '最後の更新\nDB の GUID＋更新時の VSN', icon: 'git-commit' },
      { name: '親の UID と name', detail: 'どこにあるか\nparentDbGuid＋parentVersion', icon: 'folder' },
      { name: '状態の項目', detail: 'present、nameConflict\nattributes、contentSetId', icon: 'list' },
      { name: '3つの時刻', detail: 'createTime：ファイルの作成時刻\nclock・fence：論理的な時計', icon: 'clock' },
      { name: '内容の比較', detail: 'hash：内容の SHA-1ハッシュ\nrdcSimilarity：似た内容を探す値', icon: 'hash' }] }] }],
    footer: 'UID は同じまま、GVSN だけが進む\n同じファイルを別のメンバーが更新したとき。パスが同じでも、UID が違えば別のファイルである', footerStrong: true },

  { id: '13-sysvol-dfsr-24', title: 'version chain vector と知識の交換', message: 'version vector は DB の GUID と区間で変更の知識を表し、メンバーどうしが交換する',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'rec', title: 'FRS_VERSION_VECTOR：変更の知識を表す区間', icon: 'list-tree', nodes: [
        { id: 'v1', title: 'dbGuid', detail: '変更の番号を\n振った DB' },
        { id: 'v2', title: 'low = 7', detail: '区間に含まない' },
        { id: 'v3', title: 'high = 10', detail: '区間に含む' },
        { id: 'v4', title: '表す区間', detail: 'その DB の8、9、10の変更', tone: 'acc' }] },
      { id: 'ex', title: '例：メンバー A と B が知識を交換する', icon: 'arrow-left-right', nodes: [
        { id: 'ma', title: 'メンバー A', detail: '自分の変更\nA8〜A10', icon: S },
        { id: 'mb', title: 'メンバー B', detail: 'A の変更は A8まで\n自分の変更\nB4〜B5', icon: S }] }
    ], links: [{ from: 'v3', to: 'v4' }, { from: 'ma', to: 'mb', label: 'A9〜A10に関係する変更', dx: -90 }, { from: 'mb', to: 'ma', label: 'B4〜B5に関係する変更', dx: 90 }] }],
    footer: 'A と B の番号は、それぞれの DB が独立に振る。A10と B5は大小を比べられない' },

  { id: '13-sysvol-dfsr-25', title: 'RequestUpdates の credit とページング', message: '受信側が credit の件数を渡して更新を求め、DONE か MORE で続きの要求を決める',
    blocks: [{ type: 'topology', gap: 260, groups: [
      { id: 'rq', title: '要求側（受信側）', icon: 'monitor', nodes: [
        { id: 'r1', title: '必要な範囲を渡す', detail: 'versionVectorDiff\ncreditsAvailable\nupdateRequestType' },
        { id: 'r2', title: '更新を受け取る', detail: 'FRS_UPDATE の一覧\nDONE または MORE' }] },
      { id: 'sd', title: '送信側', icon: S, nodes: [
        { id: 's1', title: '検査して更新を選ぶ', detail: '接続がなければ失敗\nセッションがなければエラー' },
        { id: 's2', title: '更新を返す', detail: 'credit の件数まで返す\nMORE：まだ残っている可能性' }] }
    ], links: [{ from: 'r1', to: 's1', label: 'RequestUpdates', n: 1 }, { from: 's2', to: 'r2', label: '更新のメタデータ', n: 2 }, { from: 'r2', to: 'r1', label: 'MORE なら続きを要求', dash: true, dx: -90 }] }],
    footer: 'credit は1回で受け取る更新のメタデータの件数（0〜256）で、ファイルの大きさのバイト数でも、回線の速さでもない' },

  { id: '13-sysvol-dfsr-26', title: 'RDC による転送の呼び出しの順', message: '文脈の作成、署名の取得、範囲の通知、内容の取得、クローズの順に呼び出す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'rq', title: '要求側', icon: 'monitor' }, { id: 'sd', title: '送信側', icon: S }],
      steps: [
        { id: 'q0', lane: 'rq', row: 0, title: '転送の文脈を作る' }, { id: 'p0', lane: 'sd', row: 0, title: '文脈を用意する' },
        { id: 'q1', lane: 'rq', row: 1, title: '署名を受け取る' }, { id: 'p1', lane: 'sd', row: 1, title: '署名を返す' },
        { id: 'q2', lane: 'rq', row: 2, title: '必要な範囲を伝える' }, { id: 'p2', lane: 'sd', row: 2, title: '範囲を受け取る' },
        { id: 'q3', lane: 'rq', row: 3, title: '内容を受け取る' }, { id: 'p3', lane: 'sd', row: 3, title: '範囲の内容を返す' },
        { id: 'q4', lane: 'rq', row: 4, title: '文脈を閉じる' }, { id: 'p4', lane: 'sd', row: 4, title: '文脈を閉じる' }],
      links: [{ from: 'q0', to: 'p0', label: 'InitializeFileTransferAsync', n: '1' }, { from: 'p1', to: 'q1', label: 'RdcGetSignatures', n: '2' }, { from: 'q2', to: 'p2', label: 'RdcPushSourceNeeds', n: '3' }, { from: 'p3', to: 'q3', label: 'RdcGetFileData / Async', n: '4' }, { from: 'q4', to: 'p4', label: 'RdcClose', n: '5' }] }],
    footer: '送信側が署名のレベル0を返したときは、RDC を使わずファイルをそのまま転送する' },

  { id: '13-sysvol-dfsr-44', title: '同時の更新と削除が収束する例', message: '回線が戻ると知識を交換し、X と Y の変更が伝わって両方が同じ状態に収束する',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ga', title: 'メンバー A', icon: S, nodes: [
        { id: 'a1', title: 'X を更新する', detail: '切断中の A の変更' },
        { id: 'a2', title: 'バージョンの知識を出す', detail: 'A は X を更新済み' },
        { id: 'a3', title: 'X は更新済み\nY は削除済み', tone: 'ok' }] },
      { id: 'gb', title: 'メンバー B', icon: S, nodes: [
        { id: 'b1', title: 'Y を削除する', detail: '切断中の B の変更' },
        { id: 'b2', title: 'バージョンの知識を出す', detail: 'B は Y を削除済み' },
        { id: 'b3', title: 'X は更新済み\nY は削除済み', tone: 'ok' }] }
    ], links: [{ from: 'a1', to: 'a2' }, { from: 'a2', to: 'a3' }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' },
      { from: 'a2', to: 'b2', label: 'バージョンの知識を交換', bi: true }, { from: 'a3', to: 'b3', label: 'X の新しい内容', dy: -14 }, { from: 'b3', to: 'a3', label: 'Y の tombstone', dy: 14 }] }],
    footer: '回線が切れている間の例。B に Y がないのを「未受信」と読んで Y を送り返すと、B の削除が取り消される。\n削除の履歴が必要なのはこのためで、削除したファイルを取り出して戻しても「修復」にはならない' },

  { id: '13-sysvol-dfsr-45', title: '競合と名前の競合の違い', message: '競合は UID が同じで GVSN が別々、名前の競合はパスが同じで UID が違う別のファイルである',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'uc', title: '同じファイルを両方で更新する競合', icon: 'git-compare', nodes: [
        { id: 'u1', title: 'A と B が X を更新する', detail: 'UID は同じまま\nGVSN が別々の更新を表す' },
        { id: 'u2', title: '1つの勝者にそろえる', detail: '前半と後半を別々に編集しても\n両方の変更を残すことはできない' },
        { id: 'u3', title: '負けた版を退避する', detail: 'ConflictAndDeleted へ移す', icon: 'archive' }] },
      { id: 'nc', title: '同じ名前のファイルを別々に作る名前の競合', icon: 'files', nodes: [
        { id: 'n1', title: 'A と B が同じ名前の X を作る', detail: '切断中に別々に作る\nパスは同じ、UID は違う' },
        { id: 'n2', title: 'DFSR には別のファイル', detail: '同じファイルのバージョン違いとして\n扱うと、識別の仕組みを読み違える' },
        { id: 'n3', title: '負けたほうに tombstone', detail: 'nameConflict が1の tombstone を作る\n最終的に1つの履歴に収束する', icon: 'flag' }] }
    ], links: [{ from: 'u1', to: 'u2' }, { from: 'u2', to: 'u3' }, { from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3' }] }] },

  { id: '13-sysvol-dfsr-33', title: '旧 FRS の DB にある表と待ち行列', message: '旧 FRS の DB の中には表と変更の待ち行列があり、待ち行列はテキストのログではない',
    blocks: [{ type: 'nest', weights: [3, 1], boxes: [
      { title: 'Ntfrs.jdb（Esent.dll を使う Jet の DB）', icon: 'database', items: [
        [{ title: '接続', detail: '相手ごとの状態', icon: 'cable' },
         { title: 'バージョンベクトル', detail: '発生元ごとに、どこまでの\n変更を知っているか', icon: 'list-tree' },
         { title: 'ファイル ID（IDTable）', detail: '名前・File GUID・\nNTFS File ID\nParent GUID・バージョン\nイベント時刻・発生元など', icon: 'fingerprint-pattern' }],
        { title: '変更の待ち行列（テキストのログファイルではない）', icon: 'list-ordered', cols: 2, items: [
          { title: 'inbound log', detail: '処理待ちの受信の変更' }, { title: 'outbound log', detail: '送信待ちの変更' }] }] },
      { title: 'デバッグログ', detail: '状況を観察するテキストファイル\n待ち行列の状態を戻すのには\n使えない', icon: 'file-text' }
    ] }],
    footer: '現在の DFSR は旧 FRS のフォルダーや DB をそのまま使わない' },

  { id: '13-sysvol-dfsr-04', title: '旧 FRS のサービスと保存先', message: 'Ntfrs.exe は構成と USN ジャーナルを読み、待ち行列を Jet の DB に記録して作業領域を使う',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gin', title: '読むもの', icon: 'book-open', nodes: [
        { id: 'in1', title: 'AD の構成', detail: '複製の構成', icon: 'database' },
        { id: 'in2', title: 'レジストリ', detail: 'ログの設定など', icon: 'settings' },
        { id: 'in3', title: 'USN ジャーナル', detail: 'NTFS の変更記録', icon: 'scroll-text' }] },
      { id: 'gx', title: '旧 FRS のサービス', icon: S, nodes: [
        { id: 'exe', title: 'Ntfrs.exe', detail: '複製サービス本体\n変更の待ち行列を\nローカルの DB に記録\n\n補助の DLL\nNtfrsapi.dll：\n昇格・バックアップ・管理ツール\nNtfrsprf.dll：性能情報\nNtfrsres.dll：\nイベントのメッセージ', icon: 'cog' }] },
      { id: 'go', title: '使うもの', icon: 'hard-drive', nodes: [
        { id: 'o1', title: 'Ntfrs.jdb', detail: 'Jet の DB', icon: 'database' },
        { id: 'o2', title: 'staging', detail: '転送の作業領域', icon: 'package' },
        { id: 'o3', title: 'preinstall', detail: '組み立て中の領域', icon: 'puzzle' },
        { id: 'o4', title: 'ログ', detail: 'イベントとデバッグ', icon: 'scroll-text' }] }
    ], links: [{ from: 'in1', to: 'exe' }, { from: 'in2', to: 'exe' }, { from: 'in3', to: 'exe' }, { from: 'exe', to: 'o1' }, { from: 'exe', to: 'o2' }, { from: 'exe', to: 'o3' }, { from: 'exe', to: 'o4' }] }],
    footer: '旧 FRS の図であり、Windows Server 2025の DFSR の内部配置ではない', footerStrong: true },
  { id: '13-sysvol-dfsr-05', title: '旧 FRS で接続オブジェクトを置く2つの場所', message: '旧 FRS の接続は、一般の DFS ではメンバーの下、SYSVOL では DC の NTDS Settings の下に置かれた',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'l0', title: '歴史：一般の DFS ファイルを FRS で複製', icon: 'history', nodes: [
        { id: 'a1', title: 'NTFRS Replica Set', detail: '複製セット\n（グループ全体）' },
        { id: 'a2', title: 'NTFRS Member', detail: 'メンバー\n（サーバーに対応）' },
        { id: 'a3', title: 'NTDS Connection', detail: '接続の向きを表す\nfromServer が上流を指す', icon: 'cable' }] },
      { id: 'l1', title: '歴史：SYSVOL を FRS で複製', icon: 'history', nodes: [
        { id: 'b1', title: 'NTFRS Member', detail: 'serverReference で\nDC を指す' },
        { id: 'b2', title: 'NTDS Settings', detail: '構成 NC でサイトの下に\nある DC のオブジェクト' },
        { id: 'b3', title: '接続オブジェクト', detail: 'KCC が作る接続など\nNTDS Settings の下', icon: 'cable' }] }
    ], links: [{ from: 'a1', to: 'a2', label: '配下', dash: true }, { from: 'a2', to: 'a3', label: '配下', dash: true }, { from: 'b1', to: 'b2', label: '参照', dash: true }, { from: 'b2', to: 'b3', label: '配下', dash: true }] }],
    footer: '旧 FRS の構成：同じ名称の接続でも、どこに置かれているかで役割が分かる' },

  { id: '13-sysvol-dfsr-06', title: '旧 FRS の差分確認と参加時の履歴比較', message: '旧 FRS は参加時に上流の履歴から追いつかせ、履歴がなければ広く比べた',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'g1', title: '参加時の比較', icon: 'git-compare', nodes: [
        { id: 'why', title: 'vvjoin が必要な場面', detail: '接続が新しくできた\n無効な接続が有効になった\nメンバーの追加や復元\n長い切断からの復帰', icon: 'log-in' }] },
      { id: 'g2', title: '判断', icon: 'help-circle', nodes: [
        { id: 'dec', title: '上流に必要な\n履歴があるか', icon: 'help-circle' }] },
      { id: 'g3', title: '追いつかせ方', icon: 'refresh-cw', nodes: [
        { id: 'opt', title: 'optimized vvjoin', detail: '必要な変更が上流の\noutbound log に残っている\nその履歴から追いつかせる\nDB 全体は調べない', tone: 'ok' },
        { id: 'full', title: 'full vvjoin', detail: '必要な履歴が残っていない\nファイル ID の表を広く比べる\n全ファイルの送り直しではない', tone: 'warn' }] }
    ], links: [{ from: 'why', to: 'dec' }, { from: 'dec', to: 'opt', label: 'ある' }, { from: 'dec', to: 'full', label: 'ない' }] }],
    footer: '比較範囲と転送量は別。現行の DFSR の初期同期手順ではない' },

  { id: '13-sysvol-dfsr-10', title: '旧 FRS のバージョンベクトルを発生元ごとに比べる', message: '旧 FRS は変更の発生元ごとに受け取った範囲を比べ、足りない範囲だけを確認した',
    blocks: [{ type: 'matrix', labelWidth: 200, columns: [{ title: '発生元 A の変更を比較', icon: S }, { title: '発生元 B の変更を比較', icon: S }],
      rows: [
        { title: '提供側', cells: ['A の変更を7まで保持', 'B の変更を4まで保持'] },
        { title: '取得側', cells: ['A の変更を5まで受信', 'B の変更を4まで受信'] },
        { title: '比べた結果', cells: [{ title: '6〜7を確認', tone: 'acc' }, { title: '差分なし', tone: 'ok' }] }
      ] }],
    footer: '歴史：旧 FRS の version vector。番号は仕組みを説明するための例で、実測値ではない' },

  { id: '13-sysvol-dfsr-07', title: '旧 FRS で変更の伝達とファイル転送を分ける', message: '旧 FRS は変更の通知とファイルの転送を分け、下流が staging から組み立てて確定した',
    blocks: [{ type: 'lanes', lanes: [{ id: 'up', title: '上流のメンバー', icon: S }, { id: 'dn', title: '下流のメンバー', icon: S }],
      steps: [
        { id: 'u1', lane: 'up', row: 0, title: '変更を検出', detail: 'change order を作る' },
        { id: 'u2', lane: 'up', row: 1, title: 'staging を作る', detail: 'outbound log に登録して通知' },
        { id: 'u3', lane: 'up', row: 2, title: 'staging のファイル', detail: '圧縮して転送を待つ' },
        { id: 'd2', lane: 'dn', row: 1, title: '通知を受ける', detail: '受け入れを判断し、ACK を返す' },
        { id: 'd3', lane: 'dn', row: 2, title: '内容を取得する', detail: 'staging のファイルを受け取る' },
        { id: 'd4', lane: 'dn', row: 3, title: '組み立てて確定', detail: 'preinstall で組み立てる' }],
      links: [{ from: 'u1', to: 'u2' }, { from: 'u2', to: 'u3' }, { from: 'd2', to: 'd3' }, { from: 'd3', to: 'd4' },
        { from: 'u2', to: 'd2', label: 'change order', n: '1', dy: -14 }, { from: 'd2', to: 'u2', label: 'ACK', dy: 14 }, { from: 'u3', to: 'd3', label: 'ファイルの転送', n: '2' }] }],
    footer: '現在の DFSR の処理名やログ名としては読まない' },

  { id: '13-sysvol-dfsr-39', title: '旧 FRS の staging が小さすぎるときの繰り返し', message: '旧 FRS の staging が小さすぎると、削除と作り直しを繰り返して上流のディスクが手一杯になる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'g1', title: '上限に達したとき', icon: 'package', nodes: [
        { id: 't1', title: '上限に近づく', detail: 'staging の容量が小さすぎる', icon: 'gauge' },
        { id: 't2', title: '古い staging を削除', detail: 'しばらく使われていない\nファイルから消す', icon: 'trash' }] },
      { id: 'g2', title: '必要になったとき', icon: 'package', nodes: [
        { id: 't4', title: '読み取りと圧縮をやり直す', detail: '上流のディスクが\n作り直しで手一杯になる', icon: 'hard-drive', tone: 'ng' },
        { id: 't3', title: '別の下流のために作り直す', detail: '別の下流から要求が来れば、また作る', icon: 'refresh-cw' }] }
    ], links: [{ from: 't1', to: 't2', label: '削除', dx: -60 }, { from: 't2', to: 't3', label: '必要になる' }, { from: 't3', to: 't4', label: '何度も', dx: -60 }, { from: 't4', to: 't1', label: '繰り返す' }] }],
    footer: 'ディスクが手一杯なら、回線を太くしても性能は上がらない。\nこの容量とディスクの負荷の関係は、現在の DFSR でも問題になる（4.9.3節）' },

  { id: '13-sysvol-dfsr-09', title: '旧 FRS で複製するファイルと作業領域', message: '旧 FRS には複製ルートの隣に、staging・preinstall・pre-existing の作業領域があった',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g1', title: '歴史：一般の DFS を旧 FRS で複製', icon: 'history', nodes: [
        { id: 'w0', title: '複製ルート', detail: '配布する\n実ファイル', icon: 'folder-tree' },
        { id: 'w1', title: 'staging', detail: '転送の\n待ち場所', icon: 'package' },
        { id: 'w2', title: 'preinstall', detail: '組み立て中の\n内容を置く', icon: 'puzzle' },
        { id: 'w3', title: 'pre-existing', detail: '参加時までの\n内容を退避', icon: 'archive' }] },
      { id: 'g2', title: '歴史：旧 FRS の SYSVOL 共有', icon: 'history', nodes: [
        { id: 's1', title: 'SYSVOL 共有', detail: '公開する sysvol の下', icon: 'share-2' },
        { id: 's2', title: 'ドメイン名', detail: '共有のジャンクション', icon: 'link' },
        { id: 's3', title: '複製ルート', detail: 'ポリシーとスクリプト', icon: 'folder-tree' }] }
    ], links: [{ from: 's1', to: 's2', label: '配下', dash: true }, { from: 's2', to: 's3', label: '参照', dash: true }] }],
    footer: '新規構築の DFSR とは区別する。旧環境の記録や構成を調べるための図である' },

  { id: '13-sysvol-dfsr-18', title: 'ファイルを識別子で追う', message: '更新と名前の変更・移動では識別子が変わらず、削除して作り直すと別のファイルになる',
    blocks: [{ type: 'topology', gap: 40, groups: [
      { id: 'upd', title: '内容を更新する', icon: 'pencil', nodes: [
        { id: 'upd1', title: '識別子は同じ', tone: 'ok' },
        { id: 'upd2', title: 'バージョンが上がる', detail: '同じファイルの\n新しい版として追う', tone: 'ok' }] },
      { id: 'ren', title: '名前の変更・移動', icon: 'folder-input', nodes: [
        { id: 'ren1', title: '識別子は同じ', tone: 'ok' },
        { id: 'ren2', title: '名前だけが変わる', detail: '他のメンバーでも次の複製で\n同じように名前を変える', tone: 'ok' }] },
      { id: 'del', title: '削除して同じ名前で作り直す', icon: 'trash', nodes: [
        { id: 'del1', title: '新しい識別子', tone: 'ng' },
        { id: 'del2', title: '別のファイルとして扱う', detail: '復元や手動のコピーでも\n新しい変更になることがある', tone: 'ng' }] }
    ], links: [{ from: 'upd1', to: 'upd2' }, { from: 'ren1', to: 'ren2' }, { from: 'del1', to: 'del2' }] }],
    footer: 'ファイル名・サイズ・更新日時を比べるだけでは、この違いは分からない' },

  { id: '13-sysvol-dfsr-31', title: 'backlog の3つの結果の読み方', message: 'Get-DfsrBacklog の結果は、未処理あり・なし・比較できていないの3つに分かれる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gc', title: 'コマンド', icon: 'terminal', nodes: [
        { id: 'cmd', title: 'Get-DfsrBacklog', detail: '送信側 A から受信側 B への\n未処理の更新を数える\n\n更新は1件ずつ出力し\n件数は-Verbose で表示' }] },
      { id: 'gr', title: '出力', icon: 'file-output', nodes: [
        { id: 'r1', title: '更新が出力される', detail: '-Verbose：Count: n\nファイル名が並ぶ' },
        { id: 'r2', title: '出力が空', detail: '-Verbose：No backlog' },
        { id: 'r3', title: 'エラーになる', detail: 'ReplicatedFolderNotFound\n直後の$?は False' }] },
      { id: 'gm', title: '読み方', icon: 'eye', nodes: [
        { id: 'm1', title: '未処理の更新がある', detail: 'ある程度は\n通常の遅れ', tone: 'warn' },
        { id: 'm2', title: '未処理はない', detail: 'その時点・その方向の\n複製フォルダーについて', tone: 'ok' },
        { id: 'm3', title: '比較できていない', detail: 'ゼロと読まない\n受信側の停止など', tone: 'ng' }] }
    ], links: [{ from: 'cmd', to: 'r1' }, { from: 'cmd', to: 'r2' }, { from: 'cmd', to: 'r3' }, { from: 'r1', to: 'm1' }, { from: 'r2', to: 'm2' }, { from: 'r3', to: 'm3' }] }] },

  { id: '13-sysvol-dfsr-32', title: 'GPO のバージョンが DC ごとにずれる', message: 'DFSR を止めて GPO を変えると、DC02の SYSVOL 側だけ古いバージョンのまま残る',
    blocks: [{ type: 'matrix', labelWidth: 290, columns: [{ title: '通常' }, { title: 'DFSR 停止中に GPO を変更' }, { title: 'DFSR を再開した後' }],
      rows: [
        { title: 'AD 側 GPC の versionNumber：DC01', cells: ['65536', '131072', '131072'] },
        { title: 'AD 側 GPC の versionNumber：DC02', cells: ['65536', '131072', '131072'] },
        { title: 'SYSVOL 側 GPT.INI の\nVersion：DC01', cells: ['65536', '131072', '131072'] },
        { title: 'SYSVOL 側 GPT.INI の\nVersion：DC02', cells: ['65536', { title: '65536', tone: 'ng' }, '131072'] },
        { title: '状態', cells: [{ title: '両方そろっている', tone: 'ok' }, { title: 'DC02の GPT だけ古い', tone: 'ng' }, { title: 'GPT が追いついた', tone: 'ok' }] }
      ] }],
    footer: '値は1ずつではなく65536ずつ増える。変更したのがユーザー設定で、ユーザー側のバージョンが上位16ビットに入るため' },

  { id: '13-sysvol-dfsr-37', title: '読むだけの操作と状態を変える操作', message: '調査のコマンドには、読むだけのものと状態を変えるものがあり、まず読むだけで確かめる',
    blocks: [{ type: 'grid', groups: [
      { title: '読むだけの操作', tone: 'ok', cols: 2, rowHeight: 120, items: [
        { name: 'dfsrmig /getglobalstate', detail: 'PDC エミュレーターで\nドメインの目標の状態を読む', icon: 'eye' },
        { name: 'dfsrmig /getmigrationstate', detail: '全 DC のローカル移行状態を\n目標と比べる', icon: 'eye' },
        { name: 'Get-DfsrBacklog', detail: '未処理の更新を数える', icon: 'eye' },
        { name: 'まず何も変えずに証拠を保全する', detail: 'そのあとで、原因に対応する\n変更だけを選ぶ', icon: 'shield-check' }] },
      { title: '状態を変える操作', tone: 'weak', cols: 2, rowHeight: 120, items: [
        { name: 'dfsrmig /setglobalstate', detail: 'ドメインの目標の状態を変える\n状態3への変更は元に戻せない', icon: 'pencil' },
        { name: 'dfsrmig /createglobalobjects', detail: 'AD にオブジェクトを作る', icon: 'pencil' },
        { name: '伝播テスト', detail: '複製フォルダーの中に\nテスト用のファイルを作る', icon: 'file-plus' },
        { name: 'ほかの操作', detail: '即時の同期、構成の再読み込み\n購読の無効化、権限のある同期', icon: 'wrench' }] }
    ] }] },

  { id: '13-sysvol-dfsr-34', title: '複製が止まったときの5つの切り分け', message: '複製が止まったときは、DB・データの古さ・RPC・初期同期・移行の5つに分けて考える',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gt', title: '症状', icon: 'octagon-x', nodes: [{ id: 'top', title: '複製が止まっている', icon: 'octagon-x', tone: 'ng' }] },
      { id: 'gk', title: '切り分ける5つの原因', icon: 'search', nodes: [
        { id: 'k0', title: 'DB の整合性', detail: 'dirty shutdown\nイベント 2213', icon: 'database' },
        { id: 'k1', title: 'データが古すぎる', detail: 'コンテンツ鮮度保護\nイベント 4012など', icon: 'clock' },
        { id: 'k2', title: 'RPC の接続', detail: '複製の相手に\n届かない通信障害', icon: 'cable' },
        { id: 'k3', title: '初期同期の途中', detail: 'イベント 4614\n完了すると4604', icon: 'hourglass' },
        { id: 'k4', title: '移行の途中', detail: 'dfsrmig で\n移行の状態を読む', icon: 'folder-sync' }] }
    ], links: ['k0', 'k1', 'k2', 'k3', 'k4'].map(k => ({ from: 'top', to: k })) }],
    footer: 'イベントは ID だけでなく、本文・対象のボリューム・OS まで見て判断する。原因が違えば、復旧の方法も違う' },

  { id: '13-sysvol-dfsr-48', title: '共有が公開されないときに調べる順序', message: '共有が公開されないときは、初期同期から完了の確認まで上流を先に調べる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '初期同期と供給元', detail: '初期同期の状態\n供給元はどこか' },
      { title: 'AD の構成', detail: '購読・メンバー・\n接続オブジェクトが\n両方の DC へ届いたか' },
      { title: '供給元の DC', detail: '2213で停止\n鮮度保護で停止\nディスク不足\n自分も初期同期中' },
      { title: '通信', detail: 'RPC・DNS\nKerberos・時刻\nサービスの実行主体' },
      { title: '完了の確認', detail: '4614から4604へ\nSYSVOL の内容\n共有と GPO の取得', tone: 'ok' }] }],
    footer: 'Netlogon の SysvolReady を手で1にして共有を作らない。\nDC が自分自身に GPO を問い合わせるようになり、直すための設定の変更も適用されなくなる', footerStrong: true },

  { id: '13-sysvol-dfsr-36', title: '同じ GPO で結果が違うときの切り分け', message: '同じ GPO で結果が違うときは、まず受け取る条件、次に DC ごとの内容を比べる',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'g1', weight: 0.8, title: '症状', icon: 'monitor', nodes: [{ id: 'st', title: 'P と Q', detail: '同じ GPO なのに\n結果が違う', icon: 'monitor' }] },
      { id: 'g2', title: '受け取る条件', icon: 'help-circle', nodes: [
        { id: 'q1', title: 'P と Q は\n同じ条件か', icon: 'help-circle' },
        { id: 'a1', title: '受け取る条件の違い', detail: 'OU・セキュリティフィルター\n処理した時刻\nバックグラウンドか\nフォアグラウンドか', tone: 'warn' }] },
      { id: 'g3', title: 'DC ごとの内容', icon: 'help-circle', nodes: [
        { id: 'q2', title: 'DC ごとに\n同じ内容か', icon: 'help-circle' },
        { id: 'a3', title: '遅れた DC の\nDFSR を調べる', detail: 'その DC への方向と状態、\n接続、スケジュール\nサービスが Running でも\n止まる場合がある', tone: 'ng' }] },
      { id: 'g4', title: '原因', icon: 'search', nodes: [
        { id: 'a2', title: 'DFSR ではない', detail: 'コンピューター側の\nポリシーの処理\nキャッシュ\n対象の条件\nアプリの読み取り', tone: 'ok' }] }
    ], links: [{ from: 'st', to: 'q1' }, { from: 'q1', to: 'q2', label: 'はい' }, { from: 'q2', to: 'a2', label: 'はい' }, { from: 'q1', to: 'a1', label: 'いいえ', dx: 60 }, { from: 'q2', to: 'a3', label: 'いいえ', dx: 60 }] }] },

  { id: '13-sysvol-dfsr-51', title: 'ハードクォータで複製が拒否され続ける例', message: '各サーバーが上限内でも、互いの変更を複製すると合計が上限を超えて拒否され続ける',
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'ga', title: 'サーバー A', icon: S, nodes: [
        { id: 'a1', title: '10MB のファイルが置かれる', detail: '上限内に収まっている' },
        { id: 'a2', title: 'A は上限を5MB 超える', detail: '受信したファイルが拒否される', tone: 'ng' }] },
      { id: 'gb', title: 'サーバー B', icon: S, nodes: [
        { id: 'b1', title: '5MB のファイルが置かれる', detail: '上限内に収まっている' },
        { id: 'b2', title: 'B は上限を5MB 超える', detail: '受信したファイルが拒否される', tone: 'ng' }] }
    ], links: [{ from: 'a1', to: 'a2' }, { from: 'b1', to: 'b2' }, { from: 'a1', to: 'b1', label: '10MB を複製', dy: -14 }, { from: 'b1', to: 'a1', label: '5MB を複製', dy: 14 }] }],
    footer: 'DFSR は複製を再試行し続ける。バージョンベクトルに穴が残り、性能の問題を起こすことがある', footerStrong: true },

  { id: '13-sysvol-dfsr-38', title: '被害の範囲に合わせて戻し方を選ぶ', message: '被害の範囲に合わせて、GPO の復元・権限のない同期・権限のある同期・別の復旧を選ぶ',
    blocks: [{ type: 'topology', gap: 160, groups: [
      { id: 'gl', title: '被害の範囲', icon: 'triangle-alert', nodes: [
        { id: 'l0', title: '1つの GPO を誤って削除', detail: 'GPC も GPT も失われる' },
        { id: 'l1', title: '1台の DC の SYSVOL が不完全', detail: '正常な他の DC がある' },
        { id: 'l2', title: 'すべての DC で内容が失われた', detail: 'ログオンスクリプトを\nすべて誤って消した例' },
        { id: 'l3', title: 'AD DS の長い断絶、DC の侵害', detail: 'SYSVOL だけでは済まない', tone: 'ng' }] },
      { id: 'gr', title: '戻し方', icon: 'rotate-ccw', nodes: [
        { id: 'r0', title: 'GPO のバックアップから復元', detail: 'GPC と GPT の両方を戻す\n片方だけでは整合しない場合がある' },
        { id: 'r1', title: '権限のない同期', detail: '正常な他の DC から取り直す' },
        { id: 'r2', title: '権限のある同期', detail: '基準の DC を選び、他のすべての DC は\n権限のない同期の手順に含める' },
        { id: 'r3', title: '別の復旧を判断する', detail: 'DC の作り直しか、フォレストの回復か\nSYSVOL の同期だけでは解決しない', tone: 'ng' }] }
    ], links: [{ from: 'l0', to: 'r0' }, { from: 'l1', to: 'r1' }, { from: 'l2', to: 'r2' }, { from: 'l3', to: 'r3' }] }],
    footer: '復旧を決める前に確かめること：バックアップ・基準の DC・実施する権限・対象の DC の全数・元に戻せるか・クライアントへの影響' },
];

