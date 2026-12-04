// 第38章 セキュリティ記述子と ACL の図（svgfig の型による定義）。中身は diagrams/src/38-security-descriptors-acls.mjs と同じ。
export const figures = [
  { id: '38-security-descriptors-acls-07', title: 'アクセス チェックの3つの入力', message: 'アクセス チェックは、トークンと要求マスク、対象の記述子を突き合わせて許可か拒否を決める',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'req', title: '要求する側（スレッド）', icon: 'user', nodes: [
        { id: 'token', title: 'アクセストークン', detail: 'ユーザーとグループの SID\n特権・整合性レベル\n偽装中は偽装トークン', icon: 'id-card' },
        { id: 'mask', title: '要求マスク', detail: '欲しい権利をビットで指定\n例：読み取り、DACL の変更', icon: 'list-checks' }] },
      { id: 'chk', title: 'アクセス チェックの判定', icon: 'shield-check', nodes: [
        { id: 'ok', title: '許可', detail: '要求した権利が\nすべて満たされる', icon: 'circle-check', tone: 'ok' },
        { id: 'check', title: 'アクセス チェック', detail: 'SID が一致する ACE を\n格納順に調べ、要求した\n権利を満たしていく', icon: 'scan-search' },
        { id: 'ng', title: '拒否', detail: 'Deny に当たる、または\n許可されない権利が残る', icon: 'circle-x', tone: 'ng' }] },
      { id: 'obj', title: '対象のオブジェクト', icon: 'file-lock', nodes: [
        { id: 'sd', title: 'セキュリティ記述子', detail: 'Owner\nDACL・SACL', icon: 'file-lock' }] }
    ], links: [{ from: 'token', to: 'check', label: '誰が' }, { from: 'mask', to: 'check', label: '何を' }, { from: 'sd', to: 'check', label: '何に' }, { from: 'check', to: 'ok' }, { from: 'check', to: 'ng' }] }] },

  { id: '38-security-descriptors-acls-01', title: 'セキュリティ記述子の構成部分', message: '記述子は制御情報、Owner、Primary Group、DACL、SACL からなり、トークンと要求マスクは外にある',
    blocks: [{ type: 'topology', gap: 280, groups: [
      { id: 'sd', title: 'セキュリティ記述子（対象に付く）', icon: 'file-lock', nodes: [
        { id: 'ctl', title: '制御情報（Control）', detail: '形式、各部分の有無、継承などのフラグ', icon: 'flag' },
        { id: 'own', title: 'Owner（O:）', detail: '現在の所有者の SID', icon: 'user' },
        { id: 'grp', title: 'Primary Group（G:）', detail: '主グループの SID。AD DS では使われない', icon: 'users' },
        { id: 'dacl', title: 'DACL（D:）', detail: '許可と拒否の ACE を順序付きで持つ', icon: 'list-ordered' },
        { id: 'sacl', title: 'SACL（S:）', detail: '監査 ACE、整合性ラベルなど', icon: 'eye' }] },
      { id: 'out', title: '記述子の外', icon: 'shield-check', nodes: [
        { id: 'tok', title: 'トークンと要求マスク', detail: '記述子の外にある\n主体と要求', icon: 'id-card' },
        { id: 'chk', title: 'アクセス チェック', detail: 'DACL で許可と拒否を判断する\nSACL のラベルで\nMIC の制限を加える', icon: 'scan-search' }] }
    ], links: [{ from: 'tok', to: 'chk', label: '入力' }, { from: 'dacl', to: 'chk', label: '許可・拒否' }, { from: 'sacl', to: 'chk', label: 'MIC・監査条件' }] }] },

  { id: '38-security-descriptors-acls-08', title: 'SDDL の ACE 文字列の6つの欄', message: 'ACE は種類、フラグ、権利、ObjectType、InheritedObjectType、SID の順にセミコロンで区切る',
    blocks: [{ type: 'matrix', labelWidth: 300, rowHeight: 84, columns: [
      { title: '例の値（左から順に並ぶ）' }, { title: '意味' }],
      rows: [
        { title: '1　種類', cells: ['OA', 'オブジェクト固有の許可'] },
        { title: '2　フラグ', cells: ['CIIOID', 'CI コンテナーの子へ継承　IO 継承専用　ID 継承された ACE'] },
        { title: '3　権利', cells: ['CR', 'Control Access（拡張権利）'] },
        { title: '4　ObjectType', cells: ['00299570-…', '操作の対象　Reset Password の rightsGuid'] },
        { title: '5　InheritedObjectType', cells: ['bf967aba-…', '継承先の子クラス　user の schemaIDGUID'] },
        { title: '6　SID', cells: ['SID', 'トラスティ（主体）'] }
      ] }],
    footer: '例：(OA;CIIOID;CR;00299570-…;bf967aba-…;SID)　user だけに効くパスワード リセットを、OU の子孫へ継承専用で渡す ACE' },

  { id: '38-security-descriptors-acls-10', title: '所有者の暗黙の権利が使われる条件', message: '所有者の暗黙の権利は、Owner Rights の ACE があるか、3 条件がそろうと使われない',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '所有者が DACL を操作する', detail: 'DACL の読み取りと変更\n（暗黙の権利）' },
      { title: 'Owner Rights の ACE があるか', detail: '対象の DACL に\nOwner Rights の ACE があるかを調べる' },
      { title: '3 条件がすべて成立するか', detail: '1. dSHeuristics の該当文字が 1（強制）\n2. 要求者が Domain Admins にも\nEnterprise Admins にも属さない\n3. 対象が computer またはその派生クラス' }] },
      { type: 'verdicts', head: ['判断の結果', '暗黙の権利'], rowHeight: 104, rows: [
        { cause: 'Owner Rights の ACE がある', detail: '暗黙の権利は付かない', icon: 'file-lock', ok: false, verdict: 'ACE が決める', vdetail: 'ACE に書いた権利だけが付く' },
        { cause: 'ACE がなく、3 条件が成立する', detail: 'BlockOwnerImplicitRights が効く', icon: 'ban', ok: false, verdict: '暗黙の権利を使わない', vdetail: '暗黙の権利を除き、ACE だけで評価する' },
        { cause: 'ACE がなく、3 条件が成立しない', detail: '通常の所有者', icon: 'user-check', ok: true, verdict: '暗黙の権利が使える', vdetail: 'READ_CONTROL と WRITE_DAC で\nDACL を読み、変更できる' }
      ] }] },

  { id: '38-security-descriptors-acls-02', title: '祖先階層ごとの DACL 正規順序', message: '正規順序は、明示の ACE が先、継承は親、祖父母の順。各階層の中で Deny が Allow より前に並ぶ',
    blocks: [
      { type: 'topology', gap: 80, groups: [
        { id: 'bad', title: 'よくある誤解：Deny をすべて先に、Allow をすべて後に並べる', icon: 'circle-help', nodes: [
          { id: 'bd', title: 'すべての Deny', detail: '明示・親・祖父母の拒否を先頭へ集める', icon: 'ban' },
          { id: 'ba', title: 'すべての Allow', detail: 'その後ろへまとめて並べる', icon: 'check' },
          { id: 'wrong', title: '正しくない', icon: 'circle-x', tone: 'ng' }] }
      ], links: [{ from: 'bd', to: 'ba' }, { from: 'ba', to: 'wrong' }] },
      { type: 'topology', gap: 70, groups: [
        { id: 'lv0', title: '明示の ACE（対象自身）', icon: 'file-lock', nodes: [
          { id: 'dd0', title: 'Deny', detail: '拒否', icon: 'ban' }, { id: 'aa0', title: 'Allow', detail: '許可', icon: 'check' }] },
        { id: 'lv1', title: '親から継承した ACE', icon: 'folder', nodes: [
          { id: 'dd1', title: 'Deny', detail: '拒否', icon: 'ban' }, { id: 'aa1', title: 'Allow', detail: '許可', icon: 'check' }] },
        { id: 'lv2', title: '祖父母から継承した ACE', icon: 'folder-tree', nodes: [
          { id: 'dd2', title: 'Deny', detail: '拒否', icon: 'ban' }, { id: 'aa2', title: 'Allow', detail: '許可', icon: 'check' }] },
        { id: 'lv3', title: 'さらに上の祖先', icon: 'folder-tree', nodes: [
          { id: 'more', title: '同じ並びが続く', detail: '各階層で Deny が先', icon: 'ellipsis' }] }
      ], links: [{ from: 'dd0', to: 'aa0' }, { from: 'dd1', to: 'aa1' }, { from: 'dd2', to: 'aa2' }, { from: 'aa0', to: 'dd1' }, { from: 'aa1', to: 'dd2' }, { from: 'aa2', to: 'more' }] }
    ],
    footer: '明示の Allow が要求を満たせば、後ろの継承 Deny は読まれない。Deny が Allow より先に評価されるのは、同じ階層の中だけに限られる' },

  { id: '38-security-descriptors-acls-12', title: '同じ DACL に当てる2つの要求', message: '同じ DACL でも、読み取りと書き込みを一度に要求すると失敗し、読み取りだけなら成功する',
    blocks: [{ type: 'compare', panels: [
      { title: '読み取りと書き込みを一度に要求する', sub: 'ACE 1 の Deny で WRITE_DATA が拒否される',
        flow: [
          { title: '要求', detail: 'READ_DATA\nWRITE_DATA', icon: 'list-checks', label: '1' },
          { title: 'ACE 1（明示）', detail: 'Ops への Deny　WRITE_DATA\nU は Ops のメンバー', icon: 'ban', label: '2' },
          { title: 'ACE 2 は読まれない', icon: 'eye-off' }],
        result: { ok: false, title: '拒否', detail: 'WRITE_DATA が拒否され、全体が失敗する' } },
      { title: '読み取りだけを要求する', sub: 'ACE 2 の Allow で満たされる',
        flow: [
          { title: '要求', detail: 'READ_DATA', icon: 'list-checks', label: '1' },
          { title: 'ACE 1（明示）', detail: 'Ops への Deny　WRITE_DATA\n要求と重ならない', icon: 'ban', label: '2' },
          { title: 'ACE 2（明示）', detail: 'Readers への Allow　READ_DATA\nU は Readers のメンバー', icon: 'check', label: '3' }],
        result: { ok: true, title: '許可', detail: 'READ_DATA が満たされ、残りがなくなる' } }
    ] }],
    footer: '同じ DACL：利用者 U は Ops と Readers の両方に所属する。ACE 1 は Ops の WRITE_DATA を拒否する明示の ACE、ACE 2 は Readers の READ_DATA を許可する明示の ACE' },

  { id: '38-security-descriptors-acls-13', title: 'MIC が DACL より先に書き込みを止める', message: 'ラベルの NO_WRITE_UP は DACL より先に評価され、DACL で Modify を許されていても書き込めない',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '書き込む側', detail: 'Medium の PowerShell が\nラベルを付けたファイルへ書き込む' },
      { title: 'MIC のラベルが書き込みを止めるか', detail: 'SACL のラベル：High（NO_WRITE_UP）' },
      { title: 'DACL が書き込みを許すか', detail: 'DACL：Users に Modify を許可' }] },
      { type: 'verdicts', head: ['判断の結果', '書き込み'], rowHeight: 104, rows: [
        { cause: 'MIC のラベルが書き込みを止める', detail: 'NO_WRITE_UP に当たる', icon: 'shield-alert', ok: false, verdict: '拒否', vdetail: 'DACL を評価する前に止まる' },
        { cause: 'ラベルは止めず、DACL が許さない', detail: '許可する ACE がない', icon: 'ban', ok: false, verdict: '拒否', vdetail: '許可する ACE がないので拒否される' },
        { cause: 'ラベルは止めず、DACL が許す', detail: 'DACL が許可', icon: 'user-check', ok: true, verdict: '書き込める', vdetail: 'DACL の許可で書き込める' }
      ] }],
    relabel: { '止めない': 'ラベルは止めず', '許す': 'DACL が許す', '許さない': 'DACL が許さない', '止める': 'MIC のラベルが書き込みを止める' } },

  { id: '38-security-descriptors-acls-14', title: '新しい AD オブジェクトの記述子の材料', message: '新しい記述子は、指定した SD またはクラスの既定値、親の継承可能な ACE、Owner と Group の規則から DC が作る',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'src', title: '記述子の材料', icon: 'layers', nodes: [
        { id: 's1', title: '指定した SD', detail: 'Add で渡した DACL・SACL\n継承分は DC が再計算する', icon: 'file-text' },
        { id: 's2', title: 'クラスの既定値', detail: 'defaultSecurityDescriptor\n（SD を省略したとき）', icon: 'database' },
        { id: 's3', title: '親の継承可能な ACE', detail: '対象のクラスに合う\nものだけが子に入る', icon: 'folder-tree' },
        { id: 's4', title: 'Owner と Group', detail: 'Owner を指定しないとき\nDAG、TokenOwner、\nユーザー SID の順に使う', icon: 'user' }] },
      { id: 'dc', title: 'DC が組み合わせる', icon: 'server', nodes: [
        { id: 'hub', title: 'DC が記述子を作る', detail: '既定の設定では、ACE を\n正規の順序に並べて保存する\nNULL DACL は作らない\nDACL のない明示 SD を\n付けた Add は失敗する', icon: 'cog' }] },
      { id: 'res', title: '結果', icon: 'file-lock', nodes: [
        { id: 'r1', title: '新しい記述子', detail: 'nTSecurityDescriptor\n明示の ACE\n（指定・既定値）\n継承の ACE、Owner、Group', icon: 'file-lock', tone: 'ok' }] }
    ], links: [{ from: 's1', to: 'hub', label: '指定したとき' }, { from: 's2', to: 'hub', label: '省略したとき' }, { from: 's3', to: 'hub', label: '継承' }, { from: 's4', to: 'hub', label: '既定の処理' }, { from: 'hub', to: 'r1' }] }] },

  { id: '38-security-descriptors-acls-15', title: 'OI の ACE がフォルダー階層を下る様子', message: '(OI)(R) は子と孫のフォルダーでは継承専用として残り、ファイルでだけ有効になる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'fld', title: 'フォルダー Inh に付けた利用者の (OI)(R) が下位へ伝わる', icon: 'folder-tree', nodes: [
        { id: 'inh', title: 'Inh', detail: '(OI)(R)\nこのフォルダーにも有効', icon: 'folder-open', tone: 'ok' },
        { id: 'chd', title: 'Child', detail: '(I)(OI)(IO)(R)\n継承専用。自身には効かない', icon: 'folder' },
        { id: 'gch', title: 'GrandChild', detail: '(I)(OI)(IO)(R)\n継承専用。自身には効かない', icon: 'folder' }] },
      { id: 'fil', title: 'ファイル', icon: 'files', nodes: [
        { id: 'f1', title: 'f1.txt', detail: '(I)(R)\nファイルに有効', icon: 'file', tone: 'ok' },
        { id: 'f2', title: 'f2.txt', detail: '(I)(R)\nファイルに有効', icon: 'file', tone: 'ok' }] }
    ], links: [{ from: 'inh', to: 'chd', label: '継承' }, { from: 'chd', to: 'gch', label: '継承' }, { from: 'chd', to: 'f1', label: '継承' }, { from: 'gch', to: 'f2', label: '継承' }] }],
    footer: '緑の枠：その場所で有効　白い枠：継承専用（IO）で、フォルダー自身には効かない' },

  { id: '38-security-descriptors-acls-06', title: '親の ACE を変更したときに差し替わる行', message: '親の ACE を変えると、子の親由来の行だけが差し替わり、子の明示の ACE は残る',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'b', title: '変更前', icon: 'folder', nodes: [
        { id: 'bp', title: '親フォルダー', detail: '継承可能な ACE：グループ A の読み取り', icon: 'folder' },
        { id: 'bi', title: '子フォルダーの ACL：継承', detail: 'グループ A の読み取り', icon: 'folder-down' },
        { id: 'be', title: '子フォルダーの ACL：明示', detail: 'グループ B の読み取り', icon: 'file-lock' }] },
      { id: 'a', title: '変更後', icon: 'folder-check', nodes: [
        { id: 'ap', title: '親フォルダー', detail: '継承可能な ACE：グループ A の変更', icon: 'folder', tone: 'acc' },
        { id: 'ai', title: '子フォルダーの ACL：継承', detail: 'グループ A の変更', icon: 'folder-down', tone: 'acc' },
        { id: 'ae', title: '子フォルダーの ACL：明示', detail: 'グループ B の読み取り', icon: 'file-lock' }] }
    ], links: [{ from: 'bp', to: 'bi', label: '継承' }, { from: 'ap', to: 'ai', label: '継承' }, { from: 'bp', to: 'ap', label: 'ACE を変更' }, { from: 'bi', to: 'ai', label: '差し替わる' }, { from: 'be', to: 'ae', label: 'そのまま' }] }],
    footer: '子の ACL 全体を置換する操作ではない。途中で継承を保護している場合は、親の変更がそのまま反映されない' },

  { id: '38-security-descriptors-acls-03', title: '通常 OU 継承と AdminSDHolder の別経路', message: '通常のユーザーは OU の ACE を継承し、保護アカウントは SDProp が AdminSDHolder に合わせて置き換える',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'l1', title: '通常のユーザー：OU の継承', icon: 'users', nodes: [
        { id: 'ou', title: '業務 OU', detail: '継承可能な ACE を置く\n（通常の委任）', icon: 'folder' },
        { id: 'nu', title: '通常ユーザー', detail: 'OU の ACE を継承する', icon: 'user' }] },
      { id: 'l2', title: '保護アカウント：AdminSDHolder と SDProp', icon: 'shield-alert', nodes: [
        { id: 'ash', title: 'AdminSDHolder', detail: 'ドメインの System 配下\n基準の ACL', icon: 'file-lock' },
        { id: 'sdp', title: 'SDProp', detail: 'PDC エミュレーターで\n既定 60分ごとに動く', icon: 'refresh-cw' },
        { id: 'pa', title: '保護アカウント', detail: 'AdminSDHolder と同じ ACL になる\nDACL の継承は無効', icon: 'user-lock' }] }
    ], links: [{ from: 'ou', to: 'nu', label: '継承' }, { from: 'ash', to: 'sdp', label: '基準' }, { from: 'sdp', to: 'pa', label: '置き換え' }] }],
    footer: 'SDProp の再設定は、通常の継承や GPO の更新とは別の処理で、保護されたアカウントとグループだけが対象になる' },

  { id: '38-security-descriptors-acls-05', title: 'ACL の構造とオブジェクト固有の ACE', message: 'ACL はヘッダーに可変長の ACE が続き、オブジェクト固有の ACE には GUID の欄が加わる',
    blocks: [{ type: 'nest', boxes: [
      { title: 'ACL（ヘッダーに可変長の ACE が続く）', icon: 'list-ordered', items: [
        [{ title: 'ヘッダー', detail: 'Revision・全体のサイズ\nACE の件数', icon: 'file-text' },
         { title: 'ACE 1', icon: 'key-round' },
         { title: 'ACE 2', icon: 'key-round' },
         { title: 'ACE 3', icon: 'key-round' },
         { title: '…', detail: '続く' }],
        { title: 'ACE 3 の中身（下の行の 3つはオブジェクト固有の ACE だけに加わる）', icon: 'key-round', items: [
          [{ title: '種類', detail: '許可・拒否・監査' },
           { title: 'フラグ', detail: '継承などの指定' },
           { title: 'サイズ', detail: 'ACE 全体の長さ' },
           { title: 'アクセスマスク', detail: '権利のビット' },
           { title: 'SID', detail: '対象にする主体' }],
          [{ title: 'GUID の有無', detail: 'GUID を持つかを示すフラグ', tone: 'acc' },
           { title: 'ObjectType', detail: '操作の対象を限る GUID', tone: 'acc' },
           { title: 'InheritedObjectType', detail: '継承先の子クラスを限る GUID', tone: 'acc' }]] }] }
    ] }] },

  { id: '38-security-descriptors-acls-04', title: 'セキュリティ記述子の相対形式と絶対形式', message: 'self-relative 形式は 1つの連続したバイト列、absolute 形式は別々の領域をポインターで参照する',
    blocks: [{ type: 'nest', boxes: [
      { title: 'self-relative 形式（連続したバイト列）', icon: 'rows-3', items: [
        { title: '記述子の先頭', detail: 'Control と各部分の位置\n（先頭からのオフセット）', icon: 'file-text' },
        { title: 'Owner', detail: 'オフセットで指される' }, { title: 'Group', detail: 'オフセットで指される' }, { title: 'SACL', detail: 'オフセットで指される' }, { title: 'DACL', detail: 'オフセットで指される' }] },
      { title: 'absolute 形式（ポインターで参照）', icon: 'link', items: [
        { title: '記述子の先頭', detail: '各部分へのポインター', icon: 'file-text' },
        { title: 'Owner', detail: 'ポインターで参照される' }, { title: 'Group', detail: 'ポインターで参照される' }, { title: 'SACL', detail: 'ポインターで参照される' }, { title: 'DACL', detail: 'ポインターで参照される' }] }
    ] }],
    footer: '形式の違いは Control の SE_SELF_RELATIVE で分かる。SDDL の文字列は、どちらの形式とも別の表記' }
];
