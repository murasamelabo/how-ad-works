// 第34章 セキュリティ プリンシパルの図（svgfig の型による定義）。中身は diagrams/src/34-security-principals.mjs と同じ。
export const figures = [
  { id: '34-security-principals-04', title: 'セキュリティ プリンシパルの種類', message: '4種類の主体はどれも SID を持つが、グループ自身は通常パスワードでログオンしない',
    blocks: [{ type: 'matrix', labelWidth: 220, rowHeight: 110, columns: [
      { title: 'ユーザー', icon: 'user' }, { title: 'コンピューター', icon: 'monitor' }, { title: 'サービス用アカウント', icon: 'cog' }, { title: 'セキュリティ グループ', icon: 'users' }],
      rows: [
        { title: '役割', cells: ['人が使う主体', '人がいなくても認証する主体', 'サービスの実行主体', '所属する主体の認可をまとめる'] },
        { title: '資格情報', cells: ['資格情報を持ち得る', '資格情報を持ち得る', '資格情報を持ち得る', { title: '資格情報でログオンしない', detail: '', tone: 'acc' }] }
      ] }],
    footer: '何ができるかは認証とは別の仕組みで決まる：トークンの SID を ACL に照らすアクセス許可と、コンピューターごとのユーザー権利が決める' },

  { id: '34-security-principals-01', title: '主体の保存と評価', message: 'AD DS とローカルの SAM の情報がトークンに入り、そのトークンを ACL に照らして可否が決まる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'src', title: '主体の保存場所と設定', icon: 'database', nodes: [
        { id: 'ad', title: 'AD DS', detail: 'ユーザー・コンピューター\nドメイン グループ', icon: 'server' },
        { id: 'sam', title: 'SAM（対象のコンピューター）', detail: 'ローカル ユーザー\nローカル グループ', icon: 'database' },
        { id: 'rights', title: 'ユーザー権利（対象のコンピューター）', detail: 'ログオンの方式\n特権操作', icon: 'key-round' }] },
      { id: 'pc', title: '対象のコンピューター：トークンとリソース', icon: 'monitor', nodes: [
        { id: 'token', title: 'Windows トークン', detail: '主体 SID・所属・特権', icon: 'id-card' },
        { id: 'res', title: '対象リソース', detail: 'ACL で操作を評価', icon: 'file-lock' }] }
    ], links: [{ from: 'ad', to: 'token', label: '認可情報' }, { from: 'sam', to: 'token', label: 'ローカルの所属' }, { from: 'rights', to: 'token' }, { from: 'token', to: 'res', label: '実効主体' }] }] },

  { id: '34-security-principals-05', title: 'ユーザー オブジェクトの名前と識別子', message: 'DN は改名や移動で変わり、SID は別ドメインへ移すと変わるが、GUID は変わらない',
    blocks: [{ type: 'matrix', labelWidth: 280, rowHeight: 100, columns: [{ title: '種類と意味' }, { title: '変わる条件・一意の範囲' }],
      rows: [
        { title: 'DN', cells: ['名前：配置を表す', '改名や移動で変わる'] },
        { title: 'objectGUID', cells: ['識別子：オブジェクトを識別する', '別のドメインへ移しても変わらない'] },
        { title: 'objectSID', cells: ['識別子：セキュリティ主体を識別する', '別のドメインへ移すと変わる'] },
        { title: 'UPN（userPrincipalName）', cells: ['名前：ログオン名（インターネット形式）', 'フォレスト内で一意'] },
        { title: 'sAMAccountName', cells: ['名前：ログオン名（以前の Windows と互換）', 'ドメイン内で一意\n以前のクライアントでは 20文字以下'] }
      ] }],
    footer: 'UPN と sAMAccountName は ACL の恒久識別子にならない：ログオンや管理で使う名前であり、識別には objectGUID と SID を使う' },

  { id: '34-security-principals-06', title: '同じ名前の Administrator は3つある', message: '名前が同じでも、保存場所も SID も使える場面も違う',
    blocks: [{ type: 'matrix', labelWidth: 170, rowHeight: 104, columns: [
      { title: 'ドメインの Administrator', icon: 'server' }, { title: 'ローカルの Administrator', icon: 'monitor' }, { title: 'DSRM の管理者', icon: 'life-buoy' }],
      rows: [
        { title: '保存場所', cells: ['AD DS\n全 DC に複製される', 'そのコンピューターの SAM', 'ディレクトリの外にある\n別の資格情報'] },
        { title: 'SID', cells: ['ドメインの SID に\nRID 500 を付けたもの', 'コンピューターを表す部分に\nRID 500 を付けたもの', 'ほかの2つとは別'] },
        { title: '使える場面', cells: ['通常の起動中', 'そのコンピューターのログオン', 'DSRM で起動したときだけ'] }
      ] }],
    footer: '運用をまとめると、回復のときにどのパスワードを使えるのかわからなくなる', footerStrong: true },

  { id: '34-security-principals-07', title: '操作ごとに SID はどうなるか', message: '改名と同一ドメイン内の移動では SID が維持され、再作成と別ドメインへの移動では変わる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'op', title: '操作', icon: 'pencil', nodes: [
        { id: 'o1', title: '改名\n同一ドメイン内の移動', icon: 'pencil' },
        { id: 'o2', title: '削除して\n同名で再作成', icon: 'trash-2' },
        { id: 'o3', title: '別のドメインへ移す\n（移行）', icon: 'move-right' }] },
      { id: 'rs', title: 'SID の結果', icon: 'hash', nodes: [
        { id: 'r1', title: 'SID は維持', detail: '同じ主体のまま扱われる', icon: 'circle-check', tone: 'ok' },
        { id: 'r2', title: '新しい SID', detail: '旧 SID の ACL は引き継がれない', icon: 'circle-x', tone: 'ng' },
        { id: 'r3', title: 'SID が変わる', detail: '旧 SID の ACL は\nそのままでは当てはまらない', icon: 'circle-x', tone: 'ng' }] },
      { id: 'fx', title: '必要な手当て', icon: 'wrench', nodes: [
        { id: 'f3', title: '旧 SID を引き継ぐ', detail: 'SIDHistory に旧 SID を\n持たせる、または ACL を\n新しい SID に書き換える', icon: 'replace' }] }
    ], links: [{ from: 'o1', to: 'r1' }, { from: 'o2', to: 'r2' }, { from: 'o3', to: 'r3' }, { from: 'r3', to: 'f3' }] }] },

  { id: '34-security-principals-08', title: 'userAccountControl はビットの足し算', message: '512 にパスワード無期限と事前認証不要を足すと 4260352、無効化を足すと 4260354',
    blocks: [
      { type: 'matrix', labelWidth: 360, rowHeight: 62, columns: [{ title: '16 進' }, { title: '10 進' }],
        rows: [
          { title: 'NORMAL_ACCOUNT', cells: ['0x200', '512'] },
          { title: '+ DONT_EXPIRE_PASSWORD', cells: ['0x10000', '65536'] },
          { title: '+ DONT_REQ_PREAUTH', cells: ['0x400000', '4194304'] },
          { title: '+ ACCOUNT DISABLE', cells: ['0x2', '2'] },
          { title: '= 4つの和', cells: [{ title: '0x410202', tone: 'acc' }, { title: '4260354', tone: 'acc' }] }
        ] },
      { type: 'steps', steps: [
        { title: '作成直後', detail: '最初の値だけ\n512' },
        { title: 'オプション設定後', detail: '最初の3つの和\n4260352' },
        { title: '無効化後', detail: '4つの和\n4260354', tone: 'warn' }] }],
    footer: '無効化はビット 1つの変化として現れる：ロックアウトは別の属性（msDS-User-Account-Control-Computed）で表すので、記録のされ方が違う' },

  { id: '34-security-principals-09', title: '組み込みのサービス ID の権限と身元', message: 'ローカルの権限とネットワーク上の身元は、組み込みのサービス ID ごとに違う',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'pcg', title: 'このコンピューターの中', icon: 'monitor', nodes: [
        { id: 'lsv', title: 'LocalService', detail: 'S-1-5-19\n限定的なローカル権限', icon: 'user-cog' },
        { id: 'lsy', title: 'LocalSystem', detail: 'S-1-5-18\n強いローカル権限', icon: 'shield-alert' },
        { id: 'nsv', title: 'NetworkService', detail: 'S-1-5-20\n限定的なローカル権限', icon: 'network' }] },
      { id: 'net', title: 'ネットワーク上の身元', icon: 'globe', nodes: [
        { id: 'anon', title: '匿名の資格情報', detail: 'LocalService は通常\nこの身元で接続する', icon: 'user-round' },
        { id: 'comp', title: 'コンピューターのアカウント', detail: 'LocalSystem と NetworkService は\n通常ここで認証される\nリモートの ACL では\nサービス単位の区別ができないこともある', icon: 'monitor' }] }
    ], links: [{ from: 'lsv', to: 'anon' }, { from: 'lsy', to: 'comp' }, { from: 'nsv', to: 'comp' }] }] },

  { id: '34-security-principals-10', title: 'セキュリティ グループと配布グループ', message: '種類は相互に変換できるが、結果は次にトークンが作られるまで現れない',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'sg', title: 'セキュリティ グループ', icon: 'shield-check', nodes: [
        { id: 's1', title: 'ACL とユーザー権利に使う', icon: 'key-round' },
        { id: 's2', title: 'DACL に入れられる', icon: 'file-lock' },
        { id: 's3', title: 'トークンに SID が入る', icon: 'id-card' }] },
      { id: 'dg', title: '配布グループ', icon: 'mail', nodes: [
        { id: 'd1', title: 'メールを送るためだけに使う', icon: 'mail' },
        { id: 'd2', title: 'DACL に入れられない', icon: 'ban' },
        { id: 'd3', title: 'トークンに SID が入らない', icon: 'id-card' }] }
    ], links: [{ from: 's2', to: 'd2', label: '配布へ', dy: -15 }, { from: 'd2', to: 's2', label: 'セキュリティへ', dy: 15 }] }],
    footer: 'セキュリティから配布へ：SID は以後のトークンに入らず、ACL の ACE は無視される\n配布からセキュリティへ：メールのために集めた広いメンバーに、許可が及びうる' },

  { id: '34-security-principals-02', title: '業務ロールとリソースグループ', message: 'アカウントのグループをリソース側のグループに入れ、リソースの ACL で許可する',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'da', title: 'アカウント ドメイン', icon: 'building-2', nodes: [
        { id: 'user', title: 'ユーザー', detail: 'ドメインの利用者', icon: 'user' },
        { id: 'gg', title: 'グローバル グループ', detail: '業務ロール', icon: 'users' }] },
      { id: 'fo', title: 'フォレスト', icon: 'trees', nodes: [
        { id: 'ug', title: 'ユニバーサル グループ', detail: '必要なら集約に使う', icon: 'users' }] },
      { id: 'db', title: 'リソースドメイン', icon: 'building-2', nodes: [
        { id: 'dl', title: 'ドメイン ローカル グループ', detail: 'リソースへの許可を束ねる', icon: 'users' },
        { id: 'res', title: 'リソース', detail: 'ACL で許可', icon: 'folder-lock' }] }
    ], links: [{ from: 'user', to: 'gg', label: '所属', dash: true, n: 1 }, { from: 'gg', to: 'ug', label: '所属', dash: true, n: 2 }, { from: 'ug', to: 'dl', label: '所属', dash: true, n: 3 }, { from: 'dl', to: 'res', label: '許可', n: 4 }] }],
    footer: '破線の矢印は所属（メンバーの所属先）で、信頼関係そのものではない。実線の矢印は、リソースの ACL でドメイン ローカル グループに許可を付けること' },

  { id: '34-security-principals-11', title: 'グループ スコープの変換', message: '直接変えられるのは隣り合うスコープだけで、条件がある。グローバルとドメイン ローカルは直接変えられない',
    blocks: [
      { type: 'topology', gap: 200, groups: [
        { id: 'g', title: 'グローバル', icon: 'users', nodes: [{ id: 'gn', title: 'グローバル グループ', icon: 'users' }] },
        { id: 'u', title: 'ユニバーサル', icon: 'users', nodes: [{ id: 'un', title: 'ユニバーサル グループ', icon: 'users' }] },
        { id: 'l', title: 'ドメイン ローカル', icon: 'users', nodes: [{ id: 'ln', title: 'ドメイン ローカル\nグループ', icon: 'users' }] }
      ], links: [{ from: 'gn', to: 'un', label: '1 ユニバーサルへ', dy: -15 }, { from: 'un', to: 'gn', label: '2 グローバルへ', dy: 15 }, { from: 'un', to: 'ln', label: '3 ドメイン ローカルへ', dy: -15 }, { from: 'ln', to: 'un', label: '4 ユニバーサルへ', dy: 15 }] },
      { type: 'matrix', labelWidth: 380, rowHeight: 70, columns: [{ title: '変換できる条件' }],
        rows: [
          { title: '1　グローバル → ユニバーサル', cells: ['ほかのグローバル グループのメンバーでないこと'] },
          { title: '2　ユニバーサル → グローバル', cells: ['ほかのユニバーサル グループを含まず、ほかのドメインのユーザーとグローバル グループも含まない'] },
          { title: '3　ユニバーサル → ドメイン ローカル', cells: ['ほかのユニバーサル グループのメンバーでないこと'] },
          { title: '4　ドメイン ローカル → ユニバーサル', cells: ['ほかのドメイン ローカル グループを含まず、ほかのフォレストの主体（FSP）も含まない'] }
        ] }],
    footer: 'グローバルとドメイン ローカルの間は直接変えられない：ユニバーサルを経由する 2段階になり、それぞれの段階で上の条件がかかる' },

  { id: '34-security-principals-12', title: '所属の情報は4か所に分かれる', message: '所属の情報は 4か所にあり、トークンには入れ子の先も展開されて入る',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'obj', title: 'ユーザー オブジェクトの属性と、OS が付ける ID', icon: 'user', nodes: [
        { id: 'm1', title: 'member／memberOf', detail: '直接の所属だけで\n入れ子の先は含まない', icon: 'users' },
        { id: 'm2', title: 'primaryGroupID', detail: 'プライマリ グループを\nRID で保存する', icon: 'hash' },
        { id: 'm3', title: 'SIDHistory', detail: '移行前の旧 SID を持つ', icon: 'history' },
        { id: 'm4', title: '特殊 ID（OS が付ける）', detail: 'Everyone、INTERACTIVE など', icon: 'globe' }] },
      { id: 'tk', title: 'アクセス トークンに入る SID', icon: 'id-card', nodes: [
        { id: 't1', title: '所属するグループと入れ子の先の SID', detail: 'A が B、B が C のメンバーなら\nB と C の SID が入る', icon: 'users' },
        { id: 't2', title: 'プライマリ グループの SID', detail: 'memberOf には現れないが\nトークンには入る', icon: 'hash' },
        { id: 't3', title: '旧ドメインの SID', detail: 'SIDHistory の値も入る', icon: 'history' },
        { id: 't4', title: '特殊 ID の SID', detail: 'ログオンの方式で変わる', icon: 'globe' }] }
    ], links: [{ from: 'm1', to: 't1' }, { from: 'm2', to: 't2' }, { from: 'm3', to: 't3' }, { from: 'm4', to: 't4' }] }] },

  { id: '34-security-principals-13', title: '所属が増えたときの3つの限界', message: 'SID の数、PAC のサイズ、HTTP のヘッダーの 3つに上限があり、超えると失敗する',
    blocks: [{     type: 'topology', gap: 120, groups: [
      { id: 'c1', title: 'トークン', icon: 'id-card', nodes: [
        { id: 'a1', title: 'グループ SID の入れ物', icon: 'id-card' },
        { id: 'l1', title: '上限 1,024個', detail: '目安は約 1,010個\n入れ子の SID と\nSIDHistory の値も数える', icon: 'gauge' },
        { id: 'r1', title: '1,024個を超えると', detail: 'LSA は SID を削れず\nトークンを作れない\nログオンに失敗する', icon: 'circle-x', tone: 'ng' }] },
      { id: 'c2', title: 'Kerberos の PAC', icon: 'ticket', nodes: [
        { id: 'a2', title: 'TGT に入る所属', icon: 'ticket' },
        { id: 'l2', title: '既定 48,000バイト', detail: 'MaxTokenSize\n（Server 2012 と\nWindows 8 以降）', icon: 'gauge' },
        { id: 'r2', title: '既定より大きくすると', detail: 'MaxTokenSize を\n48,000バイトより大きくする', icon: 'triangle-alert', tone: 'warn' }] },
      { id: 'c3', title: 'HTTP のヘッダー', icon: 'globe', nodes: [
        { id: 'a3', title: 'チケットを運ぶ', icon: 'globe' },
        { id: 'l3', title: 'IIS は 64 KB', detail: 'HTTP の要求バッファーの\n上限', icon: 'gauge' },
        { id: 'r3', title: 'HTTP で失敗することがある', detail: 'チケットは Base64 で\n約 133% に膨らむ', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'a1', to: 'a2', label: '同じ所属', dash: true }, { from: 'a2', to: 'a3', label: 'チケットで運ぶ' }, { from: 'l1', to: 'a1', dash: true }, { from: 'l2', to: 'a2', dash: true }, { from: 'l3', to: 'a3', dash: true }, { from: 'l1', to: 'r1' }, { from: 'l2', to: 'r2' }, { from: 'r2', to: 'r3' }] }] },

  { id: '34-security-principals-14', title: 'グループの変更が効く時刻', message: 'トークンは作られたときの所属のまま。A がログオンし直して初めて G の SID が入る',
    blocks: [{ type: 'timeline', labelWidth: 220, phases: ['① A がログオンする', '② A を G に追加する', '③ A がログオンし直す'], phaseLinks: ['', ''], rows: [
      { title: 'AD の所属', icon: 'database', spans: [
        { cols: 1, title: 'A は G のメンバーでない' },
        { cols: 1, title: 'A は G のメンバーになる', detail: 'DC に複製される' },
        { cols: 1, title: 'A は G のメンバー' }] },
      { title: 'トークン', icon: 'id-card', spans: [
        { cols: 1, title: 'G の SID は入らない', detail: '展開：ログオンで作る' },
        { cols: 1, title: '変わらない', detail: '届かない：作成済みのものを使う', tone: 'warn' },
        { cols: 1, title: 'G の SID が入る', detail: '展開：新しく作る', tone: 'ok' }] }
    ] }],
    footer: 'トークンが次に作られるまで、グループの変更は効かない：klist purge で消えるのは Kerberos のチケットだけで、ログオン セッションのトークンは作り直されない' },

  { id: '34-security-principals-18', title: 'ユーザー権利とアクセス許可の分担', message: 'ユーザー権利とアクセス許可は別の仕組みで、一方が他方の代わりにならない',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'g0', title: 'トークン', icon: 'id-card', nodes: [
        { id: 'tk', title: 'トークン', detail: 'SID と所属', icon: 'id-card' }] },
      { id: 'g1', title: '判断する仕組み', icon: 'scale', nodes: [
        { id: 'rt', title: 'ユーザー権利', detail: 'コンピューターごと\nログオンの方式と特権操作', icon: 'key-round' },
        { id: 'ac', title: 'アクセス許可', detail: 'オブジェクトごと\nACL が許す操作', icon: 'file-lock' }] },
      { id: 'g2', title: 'どちらかが欠けると', icon: 'triangle-alert', nodes: [
        { id: 'x1', title: '権利がない場合', detail: '「サービスとしてログオン」がなければ\nフォルダーに Full Control があっても\nサービスの起動に失敗しうる', icon: 'circle-x', tone: 'ng' },
        { id: 'x2', title: '許可がない場合', detail: '「サービスとしてログオン」があっても\nフォルダーに書き込む許可がなければ\n書き込みに失敗しうる', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'tk', to: 'rt' }, { from: 'tk', to: 'ac' }, { from: 'rt', to: 'x1' }, { from: 'ac', to: 'x2' }] }],
    footer: 'サービスが動くには、ユーザー権利とアクセス許可の両方が要る\n拒否のログオン権利は同じ種類の許可の権利より優先する：拒否の対象グループに入っていれば、その方式ではログオンできない' },

  { id: '34-security-principals-15', title: '既定のグループの6つの分類', message: '既定のグループは 6つに分けて読めるが、できることは名前では決まらない',
    blocks: [{ type: 'matrix', labelWidth: 280, rowHeight: 92, columns: [{ title: '特徴' }, { title: '代表的なグループ' }],
      rows: [
        { title: '管理者', cells: ['DC やディレクトリを\nほぼ自由に制御できる', 'Administrators、Domain Admins\nEnterprise Admins'] },
        { title: 'オペレーターと GPO 作成者', cells: ['管理者より狭い役割だが\n同じ結果に届く経路がある', 'Account Operators、Server Operators\nBackup Operators'] },
        { title: '基本の所属', cells: ['自動で入り、メンバーが多い\n許可を付けると影響が広い', 'Domain Users、Domain Computers\nDomain Controllers'] },
        { title: 'リモート利用と監視', cells: ['管理者の権限を与えずに、\n一部の操作だけを許す', 'Remote Desktop Users\nRemote Management Users、Performance Monitor Users'] },
        { title: 'サービスと信頼', cells: ['特定のサービスや機能が\nディレクトリを読み書きする', 'Cert Publishers、RAS and IAS Servers\nほか'] },
        { title: '役割の導入で作られる', cells: ['機能を導入すると使われる\nドメインごとに同じとは限らない', 'DnsAdmins、DHCP Administrators\nDHCP Users'] }
      ] }],
    footer: '実際にできることは、所属、OS、GPO、ACL、サービスの構成の組み合わせで決まるので、名前だけで権限を判断しない' },

  { id: '34-security-principals-03', title: 'OU の委任と保護された主体', message: 'OU の委任は保護された主体に継承されず、SDProp が ACL を AdminSDHolder に戻す',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'go', title: 'OU に付けた委任', icon: 'folder-tree', nodes: [
        { id: 'ou', title: 'OU に付けた委任', detail: 'パスワードのリセットなどの ACE', icon: 'folder-tree' }] },
      { id: 'ga', title: 'アカウント', icon: 'users', nodes: [
        { id: 'u1', title: '一般のユーザー', detail: 'OU の ACE を継承する', icon: 'user' },
        { id: 'u2', title: '保護された主体', detail: '継承は無効\n別の OU に移しても継承しない', icon: 'shield-check' }] },
      { id: 'gs', title: 'ACL を戻す仕組み', icon: 'refresh-cw', nodes: [
        { id: 'adh', title: 'AdminSDHolder', detail: '保護対象の ACL の\nテンプレート', icon: 'file-lock' },
        { id: 'sd', title: 'SDProp', detail: 'PDC エミュレーターで\n既定 60分ごとに動く', icon: 'refresh-cw' }] }
    ], links: [{ from: 'ou', to: 'u1', label: '継承する' }, { from: 'ou', to: 'u2', label: '継承しない', dash: true }, { from: 'adh', to: 'sd', label: 'テンプレートを読む' }, { from: 'sd', to: 'u2', label: 'ACL が違えば戻す' }] }],
    footer: '一般の OU の委任先が、高権限の主体を変更する経路を抑える' },

  { id: '34-security-principals-16', title: '保護グループから外した後も残る印', message: '保護グループから外しても adminCount と継承の無効は残り、手で戻すまで委任が届かない',
    blocks: [{ type: 'lanes', lanes: [{ id: 'op', title: '操作', icon: 'pencil' }, { id: 'sd', title: 'SDProp', icon: 'refresh-cw' }, { id: 'st', title: 'アカウントの状態', icon: 'user-cog' }],
      steps: [
        { id: 'o1', lane: 'op', row: 0, title: '保護グループに加える', detail: 'たとえば\nAccount Operators' },
        { id: 's1', lane: 'sd', row: 0, title: 'SDProp が実行される', detail: 'ACL をテンプレートに\n合わせる' },
        { id: 'a1', lane: 'st', row: 0, title: '保護対象になる', detail: 'adminCount = 1\n継承は無効', tone: 'warn' },
        { id: 'o2', lane: 'op', row: 1, title: '保護グループから外す', detail: 'メンバーでなくなる' },
        { id: 's2', lane: 'sd', row: 1, title: 'SDProp が実行される', detail: 'adminCount も継承も\n元に戻さない' },
        { id: 'a2', lane: 'st', row: 1, title: '印だけが残る', detail: 'adminCount = 1 のまま\n継承は無効のまま', tone: 'ng' },
        { id: 'o3', lane: 'op', row: 2, title: '手で元に戻す', detail: 'adminCount を消し\n継承を有効にする' },
        { id: 's3', lane: 'sd', row: 2, title: 'SDProp は更新しない', detail: '対象外のアカウント' },
        { id: 'a3', lane: 'st', row: 2, title: '一般のアカウント', detail: 'OU の委任が\n継承される', tone: 'ok' }],
      links: [
        { from: 'o1', to: 's1' }, { from: 's1', to: 'a1' }, { from: 'o2', to: 's2' }, { from: 's2', to: 'a2' }, { from: 'o3', to: 's3' }, { from: 's3', to: 'a3' },
        { from: 'o1', to: 'o2' }, { from: 'o2', to: 'o3' }] }] },

  { id: '34-security-principals-17', title: 'ログオンの方式で変わる特殊 ID', message: 'サインインの方式によって、OS がトークンに付ける特殊 ID が変わる',
    blocks: [{ type: 'matrix', labelWidth: 380, rowHeight: 74, columns: [{ title: 'コンソール', icon: 'monitor' }, { title: 'リモート デスクトップ', icon: 'monitor-smartphone' }, { title: 'ネットワーク', icon: 'network' }],
      rows: [
        { title: 'INTERACTIVE（S-1-5-4）', cells: [{ title: '入る', tone: 'ok' }, { title: '入る', tone: 'ok' }, { title: '入らない', tone: 'ng' }] },
        { title: 'CONSOLE LOGON（S-1-2-1）', cells: [{ title: '入る', tone: 'ok' }, '―', { title: '入らない', tone: 'ng' }] },
        { title: 'LOCAL（S-1-2-0）', cells: [{ title: '入る', tone: 'ok' }, '―', { title: '入らない', tone: 'ng' }] },
        { title: 'REMOTE INTERACTIVE LOGON（S-1-5-14）', cells: ['―', { title: '入る', tone: 'ok' }, '―'] },
        { title: 'NETWORK（S-1-5-2）', cells: [{ title: '入らない', tone: 'ng' }, '―', { title: '入る', tone: 'ok' }] }
      ] }],
    footer: 'コンソールとネットワークの両方に共通して入る：Everyone、Users（Builtin）、Authenticated Users、This Organization\nAuthentication authority asserted identity、整合性ラベル（Medium Mandatory Level）' }
];
