// 第39章 アクセス許可の図（svgfig の型による定義）。中身は diagrams/src/39-permissions.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '39-permissions-04', title: '許可・特権・ログオン権の置き場所', message: 'アクセス許可は対象の DACL に、特権とログオン権は各コンピューターに置かれる',
    blocks: [{ type: 'matrix', labelWidth: 150, rowHeight: 120, columns: [{ title: 'アクセス許可', icon: 'file-lock-2' }, { title: '特権', icon: 'key-round' }, { title: 'ログオン権', icon: 'log-in' }],
      rows: [
        { title: '置き場所', cells: ['対象の DACL\n（セキュリティ記述子の ACE）', '各コンピューターの\nローカル セキュリティ ポリシー', '各コンピューターの\nローカル セキュリティ ポリシー'] },
        { title: '効く場面', cells: ['対象を開き、操作するときの\nアクセス チェック', 'ログオン時にトークンへ入り、\nAPI が使うときに働く', 'そのコンピューターへの\nログオン'] },
        { title: '例', cells: ['ファイルの Read Data\nサービスの Start\nユーザーの Reset Password', 'SeBackupPrivilege\nSeRestorePrivilege\nSeTakeOwnershipPrivilege', 'ネットワーク、対話型、\nバッチ、サービスなどの\nログオンを許可・拒否'] }] }],
    footer: '3つは互いに独立しており、どれか1つを与えてもほかの2つは得られない。AD の OU への Write Property の委任は、AD オブジェクトの DACL に書かれる' },

  { id: '39-permissions-03', title: 'アクセスマスクの汎用・標準・型固有の権利', message: 'GENERIC_READ は、対象の型ごとに標準の権利と型固有の権利へ対応付けられる',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'gg', title: '汎用の権利', icon: 'layers', weight: 0.9, nodes: [{ id: 'gen', title: 'GENERIC_READ\n（汎用の読み取り）', detail: '全オブジェクト共通の名前\n具体的な権利への対応付けは\n対象の型ごとに決まる', icon: 'book-open' }] },
      { id: 'gt', title: '型ごとの対応先（同じ名前でも中身が違う）', icon: 'list-tree', weight: 2.2, nodes: [
        { id: 'fl', title: 'ファイル', detail: '標準の権利：READ_CONTROL、SYNCHRONIZE\n型固有の権利：FILE_READ_DATA、FILE_READ_EA、\nFILE_READ_ATTRIBUTES', icon: 'file' },
        { id: 'sv', title: 'サービス', detail: '標準の権利：READ_CONTROL\n型固有の権利：SERVICE_QUERY_CONFIG、SERVICE_QUERY_STATUS\nSERVICE_INTERROGATE、SERVICE_ENUMERATE_DEPENDENTS', icon: 'cog' },
        { id: 'ad', title: 'AD オブジェクト', detail: '標準の権利：READ_CONTROL\n型固有の権利：List Contents、Read Property、List Object', icon: 'database' }] }
    ], links: [{ from: 'gen', to: 'fl', label: '対応付け' }, { from: 'gen', to: 'sv', label: '対応付け' }, { from: 'gen', to: 'ad', label: '対応付け' }] }] },

  { id: '39-permissions-05', title: '実効アクセスを決める5つの入力', message: '実効アクセスは、5つの入力をそろえたときの結果である',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gi', title: '5つの入力', icon: 'list', nodes: [
        { id: 'tk', title: '主体の現在のトークン', detail: 'そのセッションが今使っているトークン', icon: 'ticket' },
        { id: 'ob', title: '対象', detail: 'DACL を持つファイル、サービス、\nAD オブジェクト', icon: 'file-lock-2' },
        { id: 'rq', title: '要求操作', detail: '要求マスクと、操作を呼ぶ API', icon: 'mouse-pointer-click' },
        { id: 'au', title: '認証とログオンの条件', detail: 'Kerberos・NTLM、ログオン権、\n信頼境界', icon: 'log-in' },
        { id: 'po', title: '追加のポリシー', detail: 'MIC、条件付き ACE、\n中央アクセス ポリシー', icon: 'shield-check' }] },
      { id: 'ge', title: '結果', icon: 'flag', nodes: [{ id: 'ea', title: '実効アクセス', detail: '固定したユーザー属性ではなく\n5つをそろえたときの結果', icon: 'shield-check', tone: 'ok' }] },
      { id: 'gn', title: '変えても自動では変わらないもの', icon: 'info', nodes: [
        { id: 'n1', title: 'グループに追加しても', detail: '既存のセッションのトークンは\nすぐには変わらない', icon: 'user-plus' },
        { id: 'n2', title: 'グループから除いても', detail: '開いているハンドルは\n使い続けられる', icon: 'user-minus' }] }
    ], links: [{ from: 'tk', to: 'ea' }, { from: 'ob', to: 'ea' }, { from: 'rq', to: 'ea' }, { from: 'au', to: 'ea' }, { from: 'po', to: 'ea' }, { from: 'ea', to: 'n1', dash: true }, { from: 'ea', to: 'n2', dash: true }] }] },

  { id: '39-permissions-06', title: 'ファイルを削除できる2つの権利', message: '子の DELETE か親の Delete Child のどちらかがあれば、ファイルを削除できる',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'gu', title: '要求する側', icon: 'user', nodes: [{ id: 'u', title: '利用者', detail: '子ファイルの削除を\n要求する主体', icon: 'user' }] },
      { id: 'gd', title: '削除を許す2つの権利', icon: 'key-round', nodes: [
        { id: 'pd', title: '親フォルダーの DACL', detail: 'Delete Subfolders and Files\n（Delete Child）\n子の Deny の DELETE が\nあっても効く', icon: 'folder' },
        { id: 'cd', title: '子ファイルの DACL', detail: 'DELETE\n子自身の削除を許す権利', icon: 'file' }] },
      { id: 'gr', title: '結果', icon: 'flag', nodes: [{ id: 'ok', title: '削除できる', detail: 'どちらか一方があれば成功\nどちらもなければ拒否される', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'u', to: 'pd', label: '削除' }, { from: 'u', to: 'cd', label: '削除' }, { from: 'pd', to: 'ok' }, { from: 'cd', to: 'ok' }] }],
    footer: '子の明示 Deny だけでは、親経由の削除を防げない。防ぐには、子自身の DELETE と親の Delete Child の双方を制限する', footerStrong: true },

  { id: '39-permissions-13', title: '提出フォルダーで作られるファイルの所有者と権利', message: '作成者は所有者になり、暗黙の WRITE_DAC で自分のファイルの DACL を変えられる',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'g1', title: '作成する側', icon: 'folder-input', nodes: [
        { id: 'pf', title: '提出フォルダー', detail: 'ユーザーの権利は Add File だけ\nCREATOR OWNER の\n継承 ACE を付ける', icon: 'folder' },
        { id: 'pr', title: '利用者のプロセス', detail: 'ファイルを作成する', icon: 'user' }] },
      { id: 'gc', title: '作られた子ファイルの記述子', icon: 'file', nodes: [
        { id: 'ace', title: 'ACE：作成者の SID', detail: 'CREATOR OWNER の継承 ACE が\n作成者の具体的な\nSID に置き換わる', icon: 'key-round' },
        { id: 'own', title: 'Owner：作成者', detail: '作成したプロセスの\nトークンの既定の所有者が\n所有者になる', icon: 'user-check' }] },
      { id: 'g3', title: '所有者の権利', icon: 'shield', nodes: [
        { id: 'or', title: 'Owner Rights の ACE', detail: '所有者の暗黙の権利を\n無視させ、ACE に書いた\n権利だけを与える', icon: 'shield-check', tone: 'ok' },
        { id: 'ow', title: '所有者の暗黙の\nWRITE_DAC', detail: '作成者は自分のファイルの\nDACL を変えて、他人に\n読ませることもできる', icon: 'shield-alert', tone: 'warn' }] }
    ], links: [{ from: 'pf', to: 'ace', label: '継承' }, { from: 'pr', to: 'own', label: '作成' }, { from: 'own', to: 'ow', label: '持つ' }, { from: 'or', to: 'ow', label: '制限' }] }] },

  { id: '39-permissions-01', title: 'アクセス経路と MIC の先行評価', message: 'MIC は経路を問わず NTFS の DACL より前に評価され、共有 DACL を通るのは SMB だけ',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gc', title: 'アクセスする側', icon: 'users', nodes: [
        { id: 'smb', title: 'SMB クライアント', detail: 'ネットワーク経由', icon: 'network' },
        { id: 'loc', title: 'ローカルの利用者', detail: '共有 DACL は非適用', icon: 'monitor' }] },
      { id: 'srv', title: 'ファイル サーバー', icon: S, nodes: [
        { id: 'share', title: '共有 DACL', detail: 'SMB では共有の条件も必要', icon: 'share-2' },
        { id: 'mic', title: 'MIC', detail: 'DACL より前に評価', icon: 'shield' },
        { id: 'ntfs', title: 'NTFS の DACL', detail: 'ファイルの操作許可', icon: 'file-lock-2' },
        { id: 'extra', title: '追加の条件', detail: 'EFS・固有の規則', icon: 'plus' }] }
    ], links: [{ from: 'smb', to: 'share' }, { from: 'loc', to: 'mic' }, { from: 'share', to: 'mic', label: '双方必要' }, { from: 'mic', to: 'ntfs' }, { from: 'ntfs', to: 'extra' }] }],
    footer: '許可名の見比べでは分からない：共有の Change と NTFS の Modify は、異なる型の権利である' },

  { id: '39-permissions-07', title: '同じフォルダーへ書き込む3つの経路', message: '共有が Read の経路は共有の層で止まり、Change とローカルの経路は書き込める',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'g1', title: '同じフォルダー Combo への\n3つの経路', icon: 'route', nodes: [
        { id: 'r1', title: '共有 ComboR', detail: 'SMB で接続する\n共有の許可：Read\n（書き込みを許さない）', icon: 'share-2' },
        { id: 'r2', title: '共有 ComboC', detail: 'SMB で接続する\n共有の許可：Change\n（書き込みを許す）', icon: 'share-2' },
        { id: 'r3', title: 'ローカルのパス', detail: 'サーバー上で開く\n共有の層なし（共有が関与しない）', icon: 'hard-drive' }] },
      { id: 'g2', title: '共通の NTFS', icon: 'file-lock-2', nodes: [{ id: 'ntfs', title: 'NTFS の DACL', detail: '利用者に Modify を与えてある\nどの経路でも同じ\nSMB 経由では共有と NTFS の\n両方が必要', icon: 'file-lock-2' }] },
      { id: 'g3', title: '書き込みの結果', icon: 'flag', nodes: [
        { id: 'o1', title: '書き込みは拒否', detail: '共有が Read なので\n共有の層で止まる', icon: 'circle-x', tone: 'ng' },
        { id: 'o2', title: '書き込みは成功', detail: '共有も NTFS も\n書き込みを許す', icon: 'circle-check', tone: 'ok' },
        { id: 'o3', title: '書き込みは成功', detail: 'NTFS の許可だけで決まる', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'r1', to: 'ntfs' }, { from: 'r2', to: 'ntfs' }, { from: 'r3', to: 'ntfs' }, { from: 'ntfs', to: 'o1' }, { from: 'ntfs', to: 'o2' }, { from: 'ntfs', to: 'o3' }] }] },

  { id: '39-permissions-02', title: 'AD の管理タスクから権利への分解', message: '1つの管理ロールのタスクを、別々の ACE に分けて OU に与える',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gr', title: '業務ロール', icon: 'users', nodes: [{ id: 'role', title: '業務ロール', detail: 'グループの SID を ACE に書く\nタスクごとに別の ACE を与える\nスコープは OU で限定', icon: 'users' }] },
      { id: 'gt', title: '委任の対象の OU と、\nOU の下のユーザー（継承で届く）', icon: 'folder-tree', nodes: [
        { id: 'c1', title: 'ユーザーの作成', detail: '親 OU の Create Child\n対象クラスは user', icon: 'user-plus' },
        { id: 'c2', title: '電話番号の更新', detail: 'telephoneNumber の Write Property\n属性の GUID で限定する', icon: 'phone' },
        { id: 'c3', title: 'パスワードのリセット', detail: 'Reset Password の Control Access\nChange Password とは別の権利', icon: 'key-round' }] }
    ], links: [{ from: 'role', to: 'c1' }, { from: 'role', to: 'c2' }, { from: 'role', to: 'c3' }] }],
    footer: '例は架空のロール設計である' },

  { id: '39-permissions-08', title: '属性の権利とプロパティ セットの権利', message: '属性の GUID なら、その属性だけ、プロパティ セットの GUID ならセット全体に書ける',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'r1', title: '属性を1つだけ許す', icon: 'tag', nodes: [
        { id: 'a1', title: 'ACE A', detail: 'Write Property\nObjectType：telephoneNumber の\nschemaIDGUID', icon: 'key-round' },
        { id: 't1', title: 'telephoneNumber', detail: 'この属性だけに書ける\n（Personal-Information の\nメンバーでもある）', icon: 'phone' }] },
      { id: 'r2', title: 'プロパティ セットを許す', icon: 'tags', nodes: [
        { id: 'a2', title: 'ACE B', detail: 'Write Property\nObjectType：Personal-Information の\nrightsGuid', icon: 'key-round' },
        { id: 't2', title: 'Personal-Information', detail: 'telephoneNumber、住所（streetAddress など）\n自宅の電話、携帯電話\nセットのすべての属性に書ける', icon: 'tags' }] }
    ], links: [{ from: 'a1', to: 't1', label: '書ける' }, { from: 'a2', to: 't2', label: '書ける' }] }] },

  { id: '39-permissions-11', title: '特権が ACL を越える3つの条件', message: '特権が DACL を越えるのは、トークンにあり、有効で、API が使うときだけ',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'gc', title: '3つの条件', icon: 'list-checks', nodes: [
        { id: 'c1', title: 'トークンにある', detail: '昇格したトークンには\nSeBackupPrivilege が入っている', icon: 'ticket' },
        { id: 'c2', title: '有効になっている', detail: '入っているだけでは使われず\n有効にして初めて働く', icon: 'toggle-right' },
        { id: 'c3', title: 'API が使う', detail: 'バックアップ用の開き方など\n特権を使う API の呼び方', icon: 'plug' }] },
      { id: 'gr', title: '結果', icon: 'flag', nodes: [{ id: 'res', title: 'ACL を越えて読める', detail: '3つの条件がすべてそろうと\nDeny のあるファイルでも\n読み取りが許される', icon: 'circle-check', tone: 'ok' }] },
      { id: 'ge', title: '例', icon: 'terminal', nodes: [
        { id: 'ex2', title: '昇格していない\nPowerShell', detail: 'トークンに特権がない\nrobocopy /B は実行されない', icon: 'terminal' },
        { id: 'ex1', title: '昇格した PowerShell', detail: 'Get-Content は拒否される\nrobocopy /B は複製できる', icon: 'terminal' }] }
    ], links: [{ from: 'c1', to: 'res' }, { from: 'c2', to: 'res' }, { from: 'c3', to: 'res' }, { from: 'ex2', to: 'res', label: '条件がそろわない', dash: true }, { from: 'ex1', to: 'res', label: '条件がそろう', dash: true }] }] },

  { id: '39-permissions-09', title: 'レジストリではキーだけが記述子を持つ', message: 'レジストリで記述子を持つのはキーで、値は個別の DACL を持たない',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gk', title: 'キーと値', icon: 'folder-tree', nodes: [
        { id: 'p', title: '親のキー', detail: 'SOFTWARE\nDACL を持つ', icon: 'folder' },
        { id: 'k', title: 'キー DemoAppKey', detail: 'DACL を持つ\n親の ACE を継承している', icon: 'folder' },
        { id: 'v', title: '値 Setting1', detail: 'DACL を持たない\nキーの DACL に従う', icon: 'file' }] },
      { id: 'gr', title: 'Users に許可した権利', icon: 'key-round', nodes: [
        { id: 'r', title: 'Users に許可：ReadKey', detail: 'KEY_QUERY_VALUE\nKEY_ENUMERATE_SUB_KEYS\nKEY_NOTIFY\nSTANDARD_RIGHTS_READ', icon: 'circle-check', tone: 'ok' },
        { id: 'w', title: 'ReadKey に含まれない', detail: 'KEY_SET_VALUE（値の設定）\nKEY_CREATE_SUB_KEY\n（サブキーの作成）', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'p', to: 'k', label: '継承' }, { from: 'k', to: 'v', label: '配下', dash: true }, { from: 'k', to: 'r', label: '許可', dash: true }, { from: 'k', to: 'w', label: 'なし', dash: true }] }] },

  { id: '39-permissions-10', title: 'SCM とサービスの二段階の確認', message: 'SCM と各サービスは別の記述子を持ち、接続と開く操作のときにそれぞれ確かめられる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'sc', title: 'SCM', icon: 'cog' }, { id: 'cl', title: '呼び出し側', icon: 'terminal' }, { id: 'sv', title: 'サービス DemoSvc', icon: S }],
      steps: [
        { id: 'c0', lane: 'cl', row: 0, title: 'SCM へ接続', detail: 'OpenSCManager\n（sc.exe など）' },
        { id: 's0', lane: 'sc', row: 0, title: 'SCM の記述子', detail: '接続の権利を\n確かめる' },
        { id: 'c1', lane: 'cl', row: 1, title: 'サービスを開く', detail: 'OpenService\n欲しい権利を指定' },
        { id: 'v1', lane: 'sv', row: 1, title: 'サービスの記述子', detail: '指定した権利を\nDACL で確かめる' }],
      links: [{ from: 'c0', to: 's0', label: '接続', n: '1' }, { from: 'c0', to: 'c1' }, { from: 'c1', to: 'v1', label: '開く', n: '2' }] }],
    footer: 'SCM へ接続する権利と、個別サービスを開始する権利は別である。sc.exe sdshow scmanager と sc.exe sdshow DemoSvc は、別の記述子を表示する' },

  { id: '39-permissions-12', title: '開いたハンドルは権利を保つ', message: '許可された権利はハンドルに付き、ACE を外した後も開いたハンドルは書き込める',
    blocks: [{ type: 'lanes', lanes: [{ id: 'p', title: '利用者のプロセス', icon: 'user' }, { id: 'f', title: 'ファイル', icon: 'file' }, { id: 'a', title: 'DACL の変更', icon: 'shield' }],
      steps: [
        { id: 'p0', lane: 'p', row: 0, title: '開く', detail: 'ReadWrite で開く' },
        { id: 'f0', lane: 'f', row: 0, title: 'DACL を評価', detail: '許可し、その権利を\nハンドルに付ける' },
        { id: 'a1', lane: 'a', row: 1, title: 'ACE を外す', detail: '利用者の ACE を\n削除する' },
        { id: 'f1', lane: 'f', row: 1, title: 'DACL が変わる', detail: '開いたハンドルの権利は\nその時点では消えない' },
        { id: 'p2', lane: 'p', row: 2, title: '開いたハンドルで書く' },
        { id: 'f2', lane: 'f', row: 2, title: '成功', detail: 'ハンドルの権利で\n書き込める', tone: 'ok' },
        { id: 'p3', lane: 'p', row: 3, title: '新しく開く' },
        { id: 'f3', lane: 'f', row: 3, title: '拒否', detail: 'DACL を\n再び評価する', tone: 'ng' }],
      links: [
        { from: 'p0', to: 'f0', label: '開く', n: '1' }, { from: 'a1', to: 'f1', label: '変更', n: '2' },
        { from: 'p2', to: 'f2', label: '書く', n: '3' }, { from: 'p3', to: 'f3', label: '開く', n: '4' }] }] },

  { id: '39-permissions-14', title: '失敗を切り分ける4つの段階', message: '接続、認証、要求マスク、アプリケーション ロールは、別々の段階で失敗する',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '接続', detail: 'TCP 445、LDAP、ADWS に\n届くか' },
      { title: '認証', detail: '認証が通るか' },
      { title: '要求マスク', detail: '要求したアクセスが\n許可されるか' },
      { title: 'アプリケーション\nロール', detail: 'アプリケーション側の\nロールが許すか' }] }],
    footer: '接続や署名を強化しても、DACL のスコープは自動では縮まらない。失敗を4つに分けて記録すると、どのスコープを直すかが分かる' }
];


