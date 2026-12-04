// 第43章 GPMC の図（svgfig の型による定義）。中身は diagrams/src/43-gpmc.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '43-gpmc-01', title: 'GPMC が読み書きするデータと通信の経路', message: 'GPMC は LDAP と SMB で DC を読み書きし、設定を端末へ直接は送らない',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'dc', title: 'DC', icon: S, nodes: [
        { id: 'ad', title: 'AD DS', detail: 'GPC、リンク\nWMI フィルター、ACL', icon: 'database' },
        { id: 'sv', title: 'SYSVOL', detail: 'GPT（設定ファイル）', icon: 'folder' },
        { id: 'md', title: 'Modeling', detail: 'DC のサービスが\n条件から結果を計算', icon: 'flask-conical' }] },
      { id: 'adm', title: '管理端末', icon: 'monitor', nodes: [{ id: 'gpmc', title: 'GPMC', detail: 'MMC の画面\n管理 API（COM）\nGPO の管理・バックアップ\nResults・Modeling', icon: 'monitor' }] },
      { id: 'gr', title: '対象端末とバックアップ領域', icon: 'hard-drive', nodes: [
        { id: 'rs', title: 'RSoP のデータ', detail: '（対象端末）Results が\n端末から取得する', icon: 'monitor' },
        { id: 'bk', title: 'GPO のバックアップ\n（バックアップ領域）', detail: '設定、ACL、Backup ID', icon: 'archive' }] }
    ], links: [{ from: 'gpmc', to: 'ad', label: 'LDAP' }, { from: 'gpmc', to: 'sv', label: 'SMB' }, { from: 'gpmc', to: 'md', label: 'WMI/RPC' }, { from: 'gpmc', to: 'rs', label: 'WMI/RPC' }, { from: 'gpmc', to: 'bk', label: 'ファイル' }] }],
    footer: 'GPMC は設定を端末へ直接送らない。端末のグループポリシー基盤が GPO を取得し、CSE が反映する', footerStrong: true },

  { id: '43-gpmc-10', title: 'Delegation の1行が AD と SYSVOL に別の形で書かれる', message: 'Delegation の 1行は、GPC の ACE と GPT の NTFS の ACE に別の形で書かれる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ad', title: 'AD DS：GPC の ACE', icon: 'database', nodes: [
        { id: 'l1', title: '例のユーザー', detail: 'ReadProperty、\nGenericExecute\n＋ Apply-Group-Policy', icon: 'user' },
        { id: 'l2', title: 'Domain Computers', detail: 'ReadProperty、\nGenericExecute\n（Apply はない）', icon: 'monitor' }] },
      { id: 'dg', title: 'Delegation タブ', icon: 'list', nodes: [
        { id: 'm1', title: '例のユーザー', detail: 'Read (from\nSecurity Filtering)', icon: 'user' },
        { id: 'm2', title: 'Domain Computers', detail: 'Read', icon: 'monitor' }] },
      { id: 'sv', title: 'SYSVOL：GPT の ACE', icon: 'folder', nodes: [
        { id: 'r1', title: '例のユーザー', detail: 'ReadAndExecute、\nSynchronize', icon: 'user' },
        { id: 'r2', title: 'Domain Computers', detail: 'ReadAndExecute、\nSynchronize', icon: 'monitor' }] }
    ], links: [{ from: 'm1', to: 'l1', label: 'LDAP', dy: -15 }, { from: 'm2', to: 'l2', label: 'LDAP', dy: -15 }, { from: 'm1', to: 'r1', label: 'SMB', dy: -15 }, { from: 'm2', to: 'r2', label: 'SMB', dy: -15 }] }],
    footer: '両側が食い違うと、GPMC が警告を表示する：The permissions for this GPO in the SYSVOL folder are inconsistent with those in Active Directory.\nセキュリティを変更する許可があれば、OK で SYSVOL 側を AD 側に合わせられる', footerStrong: true },

  { id: '43-gpmc-03', title: 'GPMC のツリーに現れる GPO の実体とリンク', message: 'GPO の実体は Group Policy Objects の下にあり、OU の下の同名の項目はリンクである',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gl', title: 'このドメイン：\nOU=Branch の下の OU=Servers', icon: 'folder', nodes: [
        { id: 'l1', title: 'Branch Server Settings', detail: 'GPO へのリンク（矢印付き）\nEnforced、Link Enabled', icon: 'link' },
        { id: 'f2', title: 'リンクを削除する', detail: 'その OU への適用だけが外れる\nGPO の実体は残る', icon: 'unlink' }] },
      { id: 'gp', title: 'このドメイン：\nGroup Policy Objects', icon: 'file-text', nodes: [
        { id: 'gpo', title: 'Branch Server Settings', detail: 'GPO の実体\n実体にだけあるメニュー：\nGPO Status、Back Up、\nRestore、Import Settings、\nCopy', icon: 'file-text' },
        { id: 'f1', title: 'GPO の実体を削除する', detail: 'このドメインのリンクも\nすべて消える\nほかのドメインのリンクは\n残る（Not Found）', icon: 'trash-2', tone: 'ng' }] },
      { id: 'od', title: 'ほかのドメイン', icon: 'globe', nodes: [{ id: 'l2', title: 'リンクの項目', detail: 'GPO を削除した後は\nNot Found と表示', icon: 'link' }] }
    ], links: [{ from: 'l1', to: 'gpo', label: '参照', dash: true }, { from: 'l2', to: 'gpo', label: 'リンクだけ残る', dash: true }] }] },

  { id: '43-gpmc-13', title: 'リンクの Order と継承タブの Precedence', message: 'Order は SOM ごとの順序、Precedence は届くリンク全体の通し番号である',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gs', title: '各 SOM のリンクと Order', icon: 'link', nodes: [
        { id: 'o1', title: 'GP-Servers-1', detail: 'Servers OU のリンク\nOrder 1', icon: 'link' },
        { id: 'o2', title: 'GP-Servers-2', detail: 'Servers OU のリンク\nOrder 2', icon: 'link' },
        { id: 'o3', title: 'GP-Domain', detail: 'Branch OU のリンク\nOrder 1', icon: 'link' },
        { id: 'o4', title: 'Default Domain Policy', detail: 'ドメインのリンク\nOrder 1', icon: 'link' }] },
      { id: 'gi', title: 'Servers OU の Group Policy Inheritance タブ', icon: 'list-ordered', nodes: [
        { id: 'q1', title: 'Precedence 1', detail: 'GP-Servers-1', icon: 'hash' },
        { id: 'q2', title: 'Precedence 2', detail: 'GP-Servers-2', icon: 'hash' },
        { id: 'q3', title: 'Precedence 3', detail: 'GP-Domain（Branch）', icon: 'hash' },
        { id: 'q4', title: 'Precedence 4', detail: 'Default Domain Policy', icon: 'hash' }] }
    ], links: [{ from: 'o1', to: 'q1' }, { from: 'o2', to: 'q2' }, { from: 'o3', to: 'q3' }, { from: 'o4', to: 'q4' }] }],
    footer: '親 OU のリンクは Order が 1 でも、Precedence は 3 になる（継承のブロックと Enforced がない場合）' },

  { id: '43-gpmc-04', title: '選んだ DC によって見える版が違う', message: '複製の途中では、DC によって AD 側と SYSVOL 側の版が食い違って見える',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'ga', title: '操作する側', icon: 'users', nodes: [
        { id: 'aa', title: '管理者 A', detail: 'GPMC で編集', icon: 'user' },
        { id: 'ab', title: '管理者 B', detail: 'GPMC で表示', icon: 'user' },
        { id: 'at', title: '端末', detail: 'GPSvc が取得', icon: 'monitor' }] },
      { id: 'gd', title: 'DC（複製の途中）', icon: S, nodes: [
        { id: 'd1', title: 'dc01', detail: 'GPC：新しい版\nGPT：新しい版', icon: S },
        { id: 'd2', title: 'dc02', detail: 'GPC：新しい版\nGPT：古い版', icon: S },
        { id: 'd3', title: 'dc03', detail: 'GPC：古い版\nGPT：古い版', icon: S }] },
      { id: 'gn', title: '見え方', icon: 'eye', nodes: [
        { id: 'n1', title: '管理者 A の編集先', detail: '新しい版がそろっている', icon: 'circle-check' },
        { id: 'n2', title: '管理者 B の表示', detail: 'AD 側と SYSVOL 側の版が\n食い違って見える', icon: 'circle-alert', tone: 'warn' },
        { id: 'n3', title: '端末の取得元', detail: 'サイトや DC 探索で決まる\nまだ古い版', icon: 'circle-alert', tone: 'warn' }] }
    ], links: [
      { from: 'aa', to: 'd1', label: 'LDAP・SMB', n: 1 }, { from: 'd1', to: 'd2', label: '複製', n: 2 }, { from: 'ab', to: 'd2', label: 'LDAP・SMB', n: 3 }, { from: 'd2', to: 'd3', label: '複製', n: 2 }, { from: 'at', to: 'd3', label: 'DC 探索', n: 4 },
      { from: 'd1', to: 'n1', dash: true }, { from: 'd2', to: 'n2', dash: true }, { from: 'd3', to: 'n3', dash: true }] }] },

  { id: '43-gpmc-05', title: '操作ごとに必要な許可の置き場所', message: '操作ごとに必要な許可は別々の場所に置かれ、ある場所の許可は別の場所の許可の代わりにならない',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'dm', title: 'ドメイン', icon: 'building', nodes: [
        { id: 'dp', title: 'ドメインへの許可', detail: 'GPO の作成：GPO を作成できる許可\n削除済み GPO の Restore：同じ許可', icon: 'key-round' },
        { id: 'gpo', title: 'GPO とそのアクセス許可', detail: '設定の編集：Edit settings などの許可\n削除、許可の変更：modify security\nImport の宛先：宛先 GPO の編集の許可\n既存 GPO の Restore：許可も戻るので強い権限\nRead と Apply：適用する対象を決める', icon: 'file-lock-2' }] },
      { id: 'gx', title: 'リンク先・保存先・対象', icon: 'map-pin', nodes: [
        { id: 'bk', title: 'バックアップ領域', detail: 'Backup：書き込みの許可\nRestore、Import：読み取りの許可', icon: 'archive' },
        { id: 'som', title: 'リンク先の SOM', detail: 'リンク、順序、継承のブロック：\nSOM の変更の許可\nModeling、リモート Results：\nSOM に対する許可', icon: 'folder' },
        { id: 'pc', title: '対象のコンピューター', detail: 'リモート Results：ローカルの Administrators、\nまたは SOM の許可\nWMI/RPC で接続できること', icon: 'monitor' }] }
    ], links: [{ from: 'som', to: 'gpo', label: 'gPLink', dash: true }] }] },

  { id: '43-gpmc-06', title: '同じ GPO の2回のバックアップと ID', message: '同じ GPO を 2回バックアップすると、GPO ID は同じで Backup ID だけが回ごとに変わる',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'g1', title: 'GPO', icon: 'file-text', nodes: [{ id: 'gpo', title: 'Branch Server\nSettings', detail: 'GPO ID（GpoId）\n0f81b8a4-…\n何回バックアップしても\nGPO ID は同じ', icon: 'file-text' }] },
      { id: 'g2', title: 'バックアップ', icon: 'archive', nodes: [
        { id: 'b1', title: '1回目のバックアップ', detail: 'Backup ID：c7b6e75d-…\n（フォルダー名になる）\nComment：before change 1', icon: 'archive' },
        { id: 'b2', title: '2回目のバックアップ', detail: 'Backup ID：8cb6a8b7-…\n（フォルダー名になる）\nComment：before change 2', icon: 'archive' }] },
      { id: 'g3', title: '中身と指定のしかた', icon: 'info', weight: 1.3, nodes: [
        { id: 'm1', title: 'フォルダーの中身', detail: 'DomainSysvol、Backup.xml\ngpreport.xml\nbkupInfo.xml（隠し属性）', icon: 'folder' },
        { id: 'm2', title: 'Manage Backups', detail: '既定では最新の回だけを表示\n前の回はチェックを外して選ぶ', icon: 'list' },
        { id: 'm3', title: 'GPO 名で指定すると', detail: '最新の回が使われる\n前の回は Backup ID で指定する', icon: 'tag' }] }
    ], links: [{ from: 'gpo', to: 'b1', label: 'Backup-GPO', n: 1 }, { from: 'gpo', to: 'b2', label: 'Backup-GPO', n: 2 }] }],
    footer: 'バックアップのフォルダー名は Backup ID で、GPO 名ではない' },

  { id: '43-gpmc-07', title: 'GPO バックアップに入るものと、GPO の外にあるもの', message: 'GPO バックアップに入るのは GPO の中身で、リンク、WMI フィルター本体、外部の資産は入らない',
    blocks: [{ type: 'topology', gap: 210, groups: [
      { id: 'gb', title: 'GPO バックアップに入るもの', icon: 'archive', nodes: [
        { id: 'L0', title: 'GPO の設定', detail: 'Registry.pol などの値', icon: 'file-text' },
        { id: 'L1', title: 'GPO ID と DACL', detail: '原本ドメインも記録される', icon: 'file-lock-2' },
        { id: 'L2', title: 'WMI フィルターの関連付け', detail: '参照情報だけが入る', icon: 'filter' },
        { id: 'L3', title: 'スクリプトの参照', detail: 'GPT 内の本体は入る', icon: 'terminal' },
        { id: 'L4', title: '拡張の設定', detail: '外部への参照を持つことがある', icon: 'puzzle' }] },
      { id: 'go', title: 'GPO の外にあって入らないもの', icon: 'archive-x', nodes: [
        { id: 'R0', title: 'ADMX/ADML（Central Store）', detail: '設定名の表示・編集の定義', icon: 'languages' },
        { id: 'R1', title: 'OU などのリンク', detail: 'SOM 側の gPLink', icon: 'link' },
        { id: 'R2', title: 'WMI フィルターの本体', detail: '別のオブジェクト', icon: 'filter' },
        { id: 'R3', title: '外部 UNC 上の本体', detail: '参照があっても入らない', icon: 'share-2' },
        { id: 'R4', title: '拡張固有の外部オブジェクト', detail: '旧 IPsec ポリシーなど', icon: 'puzzle' }] }
    ], links: [{ from: 'R0', to: 'L0', label: '表示用', dash: true }, { from: 'R1', to: 'L1', label: 'リンク', dash: true }, { from: 'L2', to: 'R2', label: '参照', dash: true }, { from: 'L3', to: 'R3', label: '参照', dash: true }, { from: 'L4', to: 'R4', label: '参照', dash: true }] }],
    footer: '端末の既存のレジストリ、LSA 設定、アプリのデータも入らない' },

  { id: '43-gpmc-02', title: 'Backup、Restore、Import、Copy の流れと結果', relabel: { 'Copy：バックアップを使わない': 'Copy' }, message: 'Backup は原本から、Restore は原本へ、Import は宛先の設定へ、Copy は新しい GPO へ',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'g1', title: '稼働中', icon: 'file-text', nodes: [{ id: 'src', title: '稼働中の原本 GPO', detail: '元のドメイン、元の GPO ID\n設定と DACL\n（リンクは OU 側にある）', icon: 'file-text' }] },
      { id: 'g2', title: 'バックアップと Copy の結果', icon: 'archive', nodes: [
        { id: 'arc', title: 'GPO バックアップ', detail: 'Backup ID は回ごとに別\n設定、DACL\nWMI フィルターの関連付け\nリンクは入らない', icon: 'archive' },
        { id: 'cpy', title: '新しい GPO', detail: 'バックアップを使わない\n新しい GPO ID。リンクはない\nDACL は既定か原本から選ぶ\n信頼関係のあるドメインへ作る', icon: 'copy' }] },
      { id: 'g3', title: 'バックアップから戻す結果', icon: 'rotate-ccw', nodes: [
        { id: 'rst', title: '原本の GPO', detail: '同じドメイン、同じ GPO ID\n設定と DACL が過去に戻る', icon: 'file-text' },
        { id: 'imp', title: '既存の宛先 GPO', detail: '設定だけが置き換わる\nGPO ID、DACL、リンクは残る', icon: 'file-input' }] }
    ], links: [{ from: 'src', to: 'arc', label: 'Backup' }, { from: 'src', to: 'cpy', label: 'Copy' }, { from: 'arc', to: 'rst', label: 'Restore' }, { from: 'arc', to: 'imp', label: 'Import' }] }],
    footer: 'リンクと外部の資産はどの操作でも別に管理する。例：OU のリンク、WMI フィルターの本体、外部 UNC 上のスクリプト' },

  { id: '43-gpmc-11', title: 'GPO を削除して Restore してもリンクは戻らない', message: 'GPO を削除して Restore しても、設定と DACL は戻るがリンクは自動では戻らない',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'sa', title: '運用中', icon: 'play', nodes: [{ id: 'ga', title: 'GPO の実体', detail: 'ある', icon: 'file-text' }, { id: 'la', title: 'OU のリンク', detail: 'ある', icon: 'link' }] },
      { id: 'sb', title: '削除後', icon: 'trash-2', nodes: [{ id: 'gb', title: 'GPO の実体', detail: 'ない', icon: 'file-x' }, { id: 'lb', title: 'OU のリンク', detail: 'ない\n一緒に消える', icon: 'unlink' }] },
      { id: 'sc', title: 'Restore 後', icon: 'rotate-ccw', nodes: [{ id: 'gc', title: 'GPO の実体', detail: 'ある\n設定と DACL が戻る', icon: 'file-text' }, { id: 'lc', title: 'OU のリンク', detail: 'ない\n自動では戻らない', icon: 'unlink', tone: 'warn' }] },
      { id: 'sd', title: 'リンク作成後', icon: 'link', nodes: [{ id: 'gd', title: 'GPO の実体', detail: 'ある', icon: 'file-text' }, { id: 'ld', title: 'OU のリンク', detail: 'ある\n順序と Enforced は\n設定し直す', icon: 'link', tone: 'ok' }] }
    ], links: [{ from: 'ga', to: 'gb', label: '削除', n: 1 }, { from: 'gb', to: 'gc', label: 'Restore', n: 2 }, { from: 'gc', to: 'gd', label: 'リンク作成', n: 3 }] },
      { type: 'grid', groups: [{ title: '補足', cols: 2, rowHeight: 110, items: [
        { name: '既存の GPO を Restore した場合', detail: 'SOM のリンクがそのまま使われる\n設定と DACL が過去の状態に戻る', icon: 'rotate-ccw' },
        { name: 'GPO とは別に記録しておくもの', detail: 'どの OU に、どの順序でリンクしたか\nEnforced にしたリンク\nBlock Inheritance を設定した OU', icon: 'notebook-pen' }] }] }] },

  { id: '43-gpmc-08', title: 'Migration Table が参照を書き換える流れ', message: 'Import と Copy のとき、Migration Table に従って宛先へ書き込む時点で参照を書き換える',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'gs', title: '原本の GPO', icon: 'file-text', nodes: [
        { id: 's1', title: 'TEST\\ServerOperators', detail: 'グループの SID 参照', icon: 'users' },
        { id: 's2', title: 'テスト環境の共有名', detail: 'UNC パス', icon: 'share-2' }] },
      { id: 'gm', title: 'Migration Table', icon: 'table', nodes: [
        { id: 'm1', title: 'SID の対応', detail: '宛先のグループを指定', icon: 'arrow-right-left' },
        { id: 'm2', title: 'UNC の対応', detail: '宛先の共有を指定', icon: 'arrow-right-left' }] },
      { id: 'gd', title: '宛先の GPO', icon: 'file-text', nodes: [
        { id: 'd1', title: 'PROD\\ServerOperators', detail: '宛先で解決できるグループ', icon: 'users' },
        { id: 'd2', title: '本番の共有名', detail: 'UNC パス', icon: 'share-2' }] }
    ], links: [{ from: 's1', to: 'm1', label: '照合', n: 1 }, { from: 'm1', to: 'd1', label: '書き込み', n: 2 }, { from: 's2', to: 'm2', label: '照合', n: 1 }, { from: 'm2', to: 'd2', label: '書き込み', n: 2 }] },
      { type: 'grid', groups: [{ title: '補足', cols: 2, rowHeight: 110, items: [
        { name: '変換するのは宛先へ書き込むとき', detail: 'Import と Copy で、宛先の GPO へ書き込む時点だけ\n端末が実行中に表を読むのではない', icon: 'file-input' },
        { name: '変換されない場所', detail: 'コードの中の共有名\n管理用テンプレートの文字列値\nアプリ独自 XML の参照', icon: 'ban' }] }] }] },

  { id: '43-gpmc-12', title: 'Modeling と Results の処理場所と得られるもの', message: 'Modeling は仮定の条件から予測し、Results は端末の記録から実績を読む',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'rm', title: 'Modeling：仮定の条件から予測する', icon: 'flask-conical', nodes: [
        { id: 'm1', title: '仮定の条件', detail: 'ユーザーやコンピューターの移動\nグループ所属、サイト、低速リンク\nループバック、WMI 条件', icon: 'sliders-horizontal' },
        { id: 'm2', title: 'DC のサービス', detail: '条件から候補と競合を計算する', icon: S },
        { id: 'm3', title: '予測の結果', detail: 'Local GPO は評価しない\n通信障害や CSE の失敗は再現しない', icon: 'list-checks' }] },
      { id: 'rr', title: 'Results：端末の記録から実績を読む', icon: 'file-search', nodes: [
        { id: 'r1', title: '対象の選択', detail: '対象のコンピューター\nログオンしたことのあるユーザー', icon: 'mouse-pointer-click' },
        { id: 'r2', title: '対象の端末', detail: 'RSoP のデータを持つ', icon: 'monitor' },
        { id: 'r3', title: '実績の結果', detail: 'GPO の適用、拒否、競合の勝ち負け\n記録が古いと制約がある', icon: 'list-checks' }] }
    ], links: [{ from: 'm1', to: 'm2', label: 'WMI/RPC' }, { from: 'm2', to: 'm3', label: '結果' }, { from: 'r1', to: 'r2', label: 'WMI/RPC' }, { from: 'r2', to: 'r3', label: '記録を読む' }] }],
    footer: 'OU の Group Policy Update は更新の要求で、Results と Modeling とは別の操作である' },

  { id: '43-gpmc-09', title: 'GPO を本番へ導入する流れ', message: '原本の保護から Results と機能の状態の確認まで、7段階で本番へ導入する',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '原本を保護する', detail: 'バックアップを取る' },
      { title: '差分と参照先を\n調べる', detail: '設定の差分と\n外部の参照先' },
      { title: '未リンクで\n取り込む', detail: 'リンクのない GPO へ\nImport や Copy' },
      { title: '試験 OU で\n検証する', detail: '試験 OU にリンクして\n結果を確かめる' },
      { title: '本番リンクを\n承認', detail: 'リンク先と順序を\n承認する' },
      { title: '複製を確認する', detail: '全 DC へ届いたか' },
      { title: '機能の状態を\n確認', detail: 'Results と\nGPO の機能の状態', tone: 'ok' }] }],
    footer: '解除のときも、拡張ごとの永続性と逆操作を設計する' }
];

