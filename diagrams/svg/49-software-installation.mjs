// 第49章 ソフトウェアのインストールの図（svgfig の型による定義）。中身は diagrams/src/49-software-installation.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '49-software-installation-01', title: 'GPO の登録情報と MSI の配布元の分離', message: 'GPO の登録情報は DC から、MSI 本体は配布元のファイルサーバーから届く',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ga', title: '管理者', icon: 'user-cog', nodes: [{ id: 'adm', title: '管理者', detail: 'GPOに登録する', icon: 'user-cog' }] },
      { id: 'gm', title: 'DC：AD DS と SYSVOL と配布元', icon: 'database', nodes: [
        { id: 'reg', title: 'GPO の登録情報', detail: 'DC：AD DSとSYSVOL\nGPCとGPT\nMSI本体は含まない', icon: 'file-text' },
        { id: 'fs', title: '配布元の共有', detail: 'MSI・CAB・MST\n読み取りACL', icon: 'folder-open' }] },
      { id: 'gcl', title: '対象の端末', icon: 'monitor', nodes: [
        { id: 'cse', title: 'Software\nInstallation CSE', detail: '登録を読み\n導入を要求する', icon: S },
        { id: 'wi', title: 'Windows Installer', detail: '製品を導入・修復する', icon: 'package' }] }
    ], links: [
      { from: 'adm', to: 'reg', label: '登録' }, { from: 'adm', to: 'fs', label: 'MSIを置く' },
      { from: 'reg', to: 'cse', label: 'GPOを取得' }, { from: 'cse', to: 'wi', label: '導入を要求' },
      { from: 'fs', to: 'wi', label: 'SMBで取得' }] }],
    footer: '読む主体が違う：管理者の端末で MSI を開けても、起動時はコンピューターアカウントで読む', footerStrong: true },

  { id: '49-software-installation-04', title: 'Deploy Software で選べる項目', message: 'コンピューターの構成では Assigned だけを選べる。全体の導入はユーザーへの割り当てだけ',
    blocks: [{ type: 'matrix', labelWidth: 300, rowHeight: 120, columns: [
      { title: 'コンピューターの構成', icon: 'monitor' }, { title: 'ユーザーの構成：Published', icon: 'user' }, { title: 'ユーザーの構成：Assigned', icon: 'user-check' }],
      rows: [
        { title: '登録する構成\nDeploy Software のダイアログ', cells: ['Publishedは灰色で選べない', 'Published（既定の選択）', 'Assignedに切り替えた状態'] },
        { title: '拡張子による自動導入\nAuto-install this\napplication by file\nextension activation', cells: [
          { title: '常に有効' }, { title: '選べる', detail: 'チェック済みで操作できる' }, { title: '常に有効', detail: '灰色のチェック済み' }] },
        { title: 'サインイン時に全体を導入\nInstall this\napplication at logon', cells: [
          { title: '選べない', detail: 'ユーザー割り当てだけで選べる' }, { title: '選べない', detail: '灰色で操作できない' }, { title: '選べる', detail: '既定はオフ' }] }
      ] }] },

  { id: '49-software-installation-03', title: 'ソフトウェアの割り当てと公開で導入が始まる時点', message: '割り当ては起動時か初回起動で導入し、公開は利用者の操作で導入が始まる',
    blocks: [{ type: 'topology', gap: 40, groups: [
      { id: 'la', title: 'コンピューターに割り当てる', icon: 'monitor', nodes: [
        { id: 'a1', title: '起動時に導入', detail: '端末の起動時\nサインインの前に', icon: 'power' },
        { id: 'a3', title: '利用者の初回実行', detail: '利用者の操作時\n利用者ごとの部分を完成', icon: 'user' }] },
      { id: 'lb', title: 'ユーザーに割り当てる（アドバタイズ）', icon: 'user-check', nodes: [
        { id: 'b2', title: 'サインイン時にアドバタイズ', detail: 'サインイン時\nショートカットを登録', icon: 'log-in' },
        { id: 'b3', title: '利用者の初回起動', detail: '利用者の操作時\n配布元から導入する', icon: 'play' }] },
      { id: 'lc', title: 'ユーザーに公開する', icon: 'user', nodes: [
        { id: 'c2', title: '候補として提示', detail: 'サインイン時\n導入はしない', icon: 'list' },
        { id: 'c3', title: '利用者の操作', detail: '利用者の操作時\n選択か関連付けで導入', icon: 'mouse-pointer-click' }] }
    ], links: [
      { from: 'a1', to: 'a3', label: '利用者が実行' }, { from: 'b2', to: 'b3', label: '初回の起動' }, { from: 'c2', to: 'c3', label: '操作' }] }] },

  { id: '49-software-installation-05', title: '登録情報の保存場所', message: '登録情報は GPC と SYSVOL の.aas に分かれ、MSI 本体はどちらにも置かれない',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'ga', title: 'AD DS（GPC）', icon: 'database', nodes: [
        { id: 'pth', title: 'Class Store の下', detail: 'CN=Policies,CN=System\n> CN={GPOのID}\n> CN=Machine または CN=User\n> CN=Class Store\n> CN=Packages', icon: 'folder-tree' },
        { id: 'pr', title: 'packageRegistration', detail: '登録ごとに1件\nmsiScriptPathが.aasを指す', icon: 'file-text' },
        { id: 'va', title: 'AD の複製で届く', icon: 'refresh-cw' }] },
      { id: 'gs', title: 'SYSVOL（GPT）', icon: 'folder-tree', nodes: [
        { id: 'loc', title: 'Policies\\{GPO の ID}', detail: 'Machine\\Applications\nまたはUser\\Applications', icon: 'folder' },
        { id: 'aas', title: '{GUID}.aas', detail: 'Application Advertisement\nScript（例では820バイト）', icon: 'file-text' },
        { id: 'vb', title: 'DFSR で届く', icon: 'refresh-cw' }] },
      { id: 'gf', title: '配布元のファイルサーバー', icon: S, nodes: [
        { id: 'ng', title: 'AD にも SYSVOL にもない', detail: 'MSI本体は登録情報に\n含まれない', tone: 'ng' },
        { id: 'msi', title: 'DemoApp.msi', detail: 'MSI本体と外部のCAB・MST', icon: 'package' },
        { id: 'vc', title: '別の手段で置く', icon: 'upload' }] }
    ], links: [
      { from: 'pth', to: 'pr', label: '下に作られる' }, { from: 'pr', to: 'va', dash: true }, { from: 'pr', to: 'aas' },
      { from: 'loc', to: 'aas', label: '保存される' }, { from: 'aas', to: 'vb', dash: true },
      { from: 'ng', to: 'msi', dash: true }, { from: 'msi', to: 'vc', dash: true }] }] },

  { id: '49-software-installation-09', title: '共有の Read を外した起動と戻した起動', message: 'Read を外すと2203と7016で導入されず、戻すと Return value 1 と5016で導入される',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gr', title: 'Domain Computers の Read を外した起動（失敗）', icon: 'circle-x', nodes: [
        { id: 'b0', title: '共有の権限', detail: 'Domain Computersの\nReadを外した', icon: 'lock' },
        { id: 'b1', title: 'Installer の\n詳細ログ', detail: '2203・0x80030005\n（アクセス拒否）', icon: 'file-text', tone: 'ng' },
        { id: 'b2', title: 'CSE の完了', detail: '7016\n（1688ミリ秒）', icon: 'list-checks', tone: 'ng' },
        { id: 'b3', title: '製品', detail: 'DemoAppは未導入', icon: 'package', tone: 'ng' }] },
      { id: 'gg', title: 'Read を戻した起動（成功）', icon: 'circle-check', nodes: [
        { id: 'g0', title: '共有の権限', detail: 'Domain Computersに\nReadを戻した', icon: 'lock' },
        { id: 'g1', title: 'Installer の\n詳細ログ', detail: 'INSTALL.\nReturn value 1', icon: 'file-text', tone: 'ok' },
        { id: 'g2', title: 'CSE の完了', detail: '5016\n（3547ミリ秒）', icon: 'list-checks', tone: 'ok' },
        { id: 'g3', title: '製品', detail: 'DemoApp 1.0.0が\n導入済み', icon: 'package', tone: 'ok' }] }
    ], links: [
      { from: 'b0', to: 'b1' }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' },
      { from: 'g0', to: 'g1' }, { from: 'g1', to: 'g2' }, { from: 'g2', to: 'g3' }] }],
    footer: '1040と1042は、どちらの起動にも出る。開始と終了を示すだけで、成否は示さない', footerStrong: true },

  { id: '49-software-installation-10', title: '導入のあとに残る配布元の情報', message: '導入のあとも製品の登録に SourceList が残り、修復や保守のときに配布元を探す',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gc', title: '対象の端末', icon: 'monitor', nodes: [
        { id: 'reg', title: '製品の登録', detail: 'Installer\\Productsの下\nキー名はProductCodeを\n別の形にしたもの', icon: 'key-round' },
        { id: 'sl', title: 'SourceList', detail: 'PackageName：DemoApp.msi\nLastUsedSource：\nn;1;\\\\srv01\\Software\\\nNet 1：\\\\srv01\\Software\\\nMedia 1：;', icon: 'list' },
        { id: 'cc', title: 'ローカルのキャッシュ', detail: 'C:\\Windows\\Installer\\\n7949.msi', icon: 'hard-drive' }] },
      { id: 'gf', title: '配布元の共有', icon: 'folder-open', nodes: [
        { id: 'fs', title: '配布元の共有', detail: '\\\\srv01\\Software\\\nDemoApp.msi', icon: 'folder-open' }] },
      { id: 'go', title: 'ソースの探索順', icon: 'search', nodes: [
        { id: 'o0', title: '最後に使った\nソース' }, { id: 'o1', title: 'ネットワーク\n（n）' }, { id: 'o2', title: 'メディア\n（m）' }, { id: 'o3', title: 'URL\n（u）' }] }
    ], links: [
      { from: 'reg', to: 'sl', dash: true }, { from: 'sl', to: 'fs', label: '修復・保守で探す' },
      { from: 'o0', to: 'o1' }, { from: 'o1', to: 'o2' }, { from: 'o2', to: 'o3' }] }],
    footer: 'ソースの探索順は、SearchOrder が未設定のときの既定\nUI レベル None の無人処理では Browse ダイアログを出せないので、手動の修復と同じ救済はできない' },

  { id: '49-software-installation-02', title: 'バックグラウンド更新とフォアグラウンドでの導入', message: 'バックグラウンド更新は導入を先送りするだけで、導入は次のフォアグラウンドで行う',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g1', title: 'バックグラウンド更新', icon: 'refresh-cw', nodes: [
        { id: 'a1', title: '変更を検出して先送りする', detail: '4016：Changes were detected\n6035：処理を延期\n（次の同期のフォアグラウンドまで）\n8016：同期モードの処理を要求', icon: 'search' },
        { id: 'a2', title: '本体は導入されない', detail: 'DemoAppは未導入\nTest-PathはFalse', icon: 'ban', tone: 'ng' }] },
      { id: 'g2', title: '次の起動・サインイン（フォアグラウンド）', icon: 'play', nodes: [
        { id: 'b1', title: '処理を開始する', detail: '4016：Changes were detected\nコンピューターは起動時、ユーザーはサインイン時', icon: 'play' },
        { id: 'b2', title: 'Installer が導入する', detail: '1040・1042：トランザクションの開始と終了', icon: 'package' },
        { id: 'b3', title: 'CSE が完了する', detail: '5016（3468ミリ秒）\nDemoApp 1.0.0が導入済み（Test-PathがTrue）', icon: 'circle-check', tone: 'ok' }] }
    ], links: [
      { from: 'a1', to: 'a2' }, { from: 'a1', to: 'b1', label: '次の起動' }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }] }] },

  { id: '49-software-installation-11', title: '変更の適用に必要なログオンの回数', message: '既定のクライアントは2回のログオンが必要。サーバーなどは1回で適用される',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'gq', title: '判断', icon: 'circle-help', nodes: [
        { id: 'q1', title: 'Windows Server 2008\n以降のサーバーか', icon: 'circle-help' },
        { id: 'q2', title: '（ユーザーのログオン時）\n例外の利用者か', detail: '移動プロファイル、ホームディレクトリ、\nログオンスクリプトのある利用者、\n一度もサインインしていない利用者', icon: 'circle-help' },
        { id: 'q3', title: 'Always wait for the network\nを有効にしたか', icon: 'circle-help' }] },
      { id: 'gr', title: '適用の結果', icon: 'route', nodes: [
        { id: 'r1', title: '起動時に同期で処理される', detail: '1回の起動で適用される', tone: 'ok' },
        { id: 'r2', title: '常にネットワークを待つ', detail: '1回のログオンで適用される', tone: 'ok' },
        { id: 'r3', title: '同期で処理される', detail: '1回のログオンで適用される', tone: 'ok' },
        { id: 'r4', title: '既定の非同期処理', detail: '変更の適用に2回のログオンが必要', tone: 'warn' }] }
    ], links: [
      { from: 'q1', to: 'r1', label: 'はい' }, { from: 'q1', to: 'q2', label: 'いいえ' },
      { from: 'q2', to: 'r2', label: 'はい' }, { from: 'q2', to: 'q3', label: 'いいえ' },
      { from: 'q3', to: 'r3', label: 'はい' }, { from: 'q3', to: 'r4', label: 'いいえ' }] }] },

  { id: '49-software-installation-06', title: 'MSI の階層と識別子', message: '製品は機能を、機能はコンポーネントを持ち、それぞれ識別子で識別される',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gh', title: '階層', icon: 'layers', nodes: [
        { id: 'A', title: 'パッケージ（MSI ファイル）', detail: 'インストール命令を格納するデータベース', icon: 'package' },
        { id: 'B', title: '製品（Product）', detail: 'ユーザーに見える導入単位', icon: 'box' },
        { id: 'C', title: '機能（Feature）', detail: '選択できる構成単位', icon: 'toggle-left' },
        { id: 'D', title: 'コンポーネント（Component）', detail: 'ファイルやレジストリなどの基本単位', icon: 'puzzle' }] },
      { id: 'gi', title: '識別子', icon: 'hash', nodes: [
        { id: 'A2', title: 'PackageCode', detail: 'パッケージを識別（概要情報のRevision Number）' },
        { id: 'B2', title: 'ProductCode と UpgradeCode', detail: 'ProductCode：製品を識別する（Uninstallキー名）\nUpgradeCode：製品系列と更新対象の判定' },
        { id: 'C2', title: 'Feature テーブルの行', detail: '例：DemoAppFeature' },
        { id: 'D2', title: 'ComponentId と KeyPath', detail: 'ComponentId：コンポーネントを識別するGUID\nKeyPath：存在を判定する基準のリソース' }] }
    ], links: [
      { from: 'A', to: 'B' }, { from: 'B', to: 'C' }, { from: 'C', to: 'D' },
      { from: 'A', to: 'A2', dash: true }, { from: 'B', to: 'B2', dash: true }, { from: 'C', to: 'C2', dash: true }, { from: 'D', to: 'D2', dash: true }] }] },

  { id: '49-software-installation-07', title: 'アドバタイズされたショートカットから修復まで', message: 'リソースが欠けていれば修復してから起動し、Application ログに1001と1004が残る',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'g0', title: 'アドバタイズされたショートカットの起動', icon: 'play', nodes: [
        { id: 's1', title: 'アドバタイズされたショートカット', detail: 'DemoApp.lnk', icon: 'link' },
        { id: 's2', title: 'リソースを検出する', detail: 'InstallerがKeyPathの\nリソースを調べる', icon: 'search' },
        { id: 'dc', title: 'KeyPath の\nリソースはあるか', icon: 'circle-help' }] },
      { id: 'g1', title: '起動までの処理', icon: 'route', nodes: [
        { id: 'ok', title: 'そのまま\n起動する', tone: 'ok' },
        { id: 'rp', title: '修復を要求', detail: '欠けたリソースを\n戻す', icon: 'wrench' },
        { id: 'st', title: '戻ったあと\n起動する', tone: 'ok' }] },
      { id: 'g2', title: '記録', icon: 'file-text', nodes: [
        { id: 'ev', title: 'Application ログの\n2つのイベント', detail: 'Id 1001：要求したコンポーネント\n（空欄）\nId 1004：失敗した\nコンポーネントと欠けたリソース', icon: 'clipboard-list' }] }
    ], links: [
      { from: 's1', to: 's2', label: '起動' }, { from: 's2', to: 'dc' },
      { from: 'dc', to: 'ok', label: 'はい' }, { from: 'dc', to: 'rp', label: '欠けている' },
      { from: 'rp', to: 'st' }, { from: 'rp', to: 'ev', dash: true }] }],
    footer: 'MSI の自己修復は KeyPath のリソースを検出する\nフォルダー内の全ファイルは照合しない。ファイルの変更は監視しない', footerStrong: true },

  { id: '49-software-installation-08', title: 'トランザクションとロールバック', message: '失敗すると生成したロールバックスクリプトで戻すが、外部の操作は戻らない',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'g0', title: '導入の処理', icon: 'package', nodes: [
        { id: 'e1', title: 'パッケージと\n既存状態を評価', icon: 'search' },
        { id: 'e2', title: '実行用スクリプトを処理', detail: 'ロールバックスクリプトも生成\n削除するファイルを保存', icon: 'file-cog' },
        { id: 'dc', title: '成功したか', icon: 'circle-help' }] },
      { id: 'g1', title: '結果', icon: 'route', nodes: [
        { id: 'ok', title: '導入状態を確定', detail: '一時内容を片付ける', tone: 'ok' },
        { id: 'rb', title: 'ロールバックを実行', detail: '元の状態へ戻す', icon: 'undo-2' },
        { id: 'ng', title: 'ロールバックで戻らないもの', detail: 'カスタムアクションの外部操作\n（ネットワーク上のデータの変更・\n別のインストーラーの実行・独自サービス）', tone: 'ng' }] }
    ], links: [
      { from: 'e1', to: 'e2' }, { from: 'e2', to: 'dc' },
      { from: 'dc', to: 'ok', label: 'はい' }, { from: 'dc', to: 'rb', label: 'いいえ' }, { from: 'rb', to: 'ng', dash: true }] }],
    footer: '既定は自動ロールバック：失敗すると自動でロールバックされる。スクリプトは Installer の内部の処理列を指す\nDisableRollback を1にすると、ロールバックそのものを無効にできる（既定は有効）' },

  { id: '49-software-installation-12', title: '障害を調べる順序と各段の記録', message: 'GPO の適用、CSE の処理、Installer への引き渡し、導入の成否の順に確かめる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'GPO は適用\nされたか' }, { title: 'CSE が処理\nしたか' }, { title: 'Installer へ\n渡ったか' }, { title: '導入は\n成功したか' }],
      responsesTitle: '見る記録',
      responses: [
        { title: 'gpresult', detail: 'Applied GPO\nOU・リンク・フィルター\n端末の読み取り' },
        { title: 'GroupPolicy\nOperational', detail: '4016：処理の開始\n5016：成功の完了\n7016：失敗の完了' },
        { title: 'Application ログ', detail: 'MsiInstaller\n1040：開始\n1042：終了\n成否は示さない' },
        { title: 'Installer の\n詳細ログ', detail: 'Loggingで有効にする\n失敗した処理\nソースの取得\n製品の有無' }] }],
    footer: '1040と1042は成否を示さない。成功は5016と製品の有無で判断する\n旧 AppMgmtDebugLevel（Appmgmt.log）は Windows 8／Server 2012 以降では動作しない', footerStrong: true }
];
