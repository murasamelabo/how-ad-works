// 第48章 スクリプトの図（svgfig の型による定義）。中身は diagrams/src/48-scripts.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '48-scripts-01', title: '登録を届ける処理とコードを動かすイベント', message: 'Scripts CSE が登録を端末に持ち、本体はイベントのときに動く',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'g1', title: 'ポリシーの処理（登録を届ける）', icon: 'file-cog', nodes: [
        { id: 'reg', title: 'GPO の Scripts 設定', detail: 'イベント・スクリプト\n引数・順序', icon: 'file-text' },
        { id: 'cse', title: 'Scripts CSE', detail: '登録を読んで\n端末に保持する', icon: S },
        { id: 'bg', title: 'バックグラウンド更新', detail: '登録の情報を更新する', icon: 'refresh-cw' }] },
      { id: 'g2', title: 'イベントのとき（コードを動かす）', icon: 'play', nodes: [
        { id: 'ev', title: 'イベント', detail: '起動・シャットダウン\nログオン・ログオフ', icon: 'bell' },
        { id: 'run', title: '本体を実行', detail: 'ランタイム・ACL・待機', icon: 'terminal' },
        { id: 'res', title: 'コード内部の結果', detail: '部分失敗・再試行・永続性はコード自身が扱う\nGPのイベントに残るのは開始・完了・所要時間だけ', icon: 'clipboard-list' },
        { id: 'nrun', title: '実行されない', detail: '更新では\nスクリプトが動かない', tone: 'ng' }] }
    ], links: [
      { from: 'reg', to: 'cse', label: '取得' }, { from: 'bg', to: 'cse' },
      { from: 'cse', to: 'run', label: '登録を使う' }, { from: 'ev', to: 'run', label: '契機' },
      { from: 'bg', to: 'nrun', label: '実行しない', dash: true }, { from: 'run', to: 'res' }] }] },

  { id: '48-scripts-03', title: '4つのイベントと実行主体', message: '起動とシャットダウンは SYSTEM、ログオンとログオフはそのユーザーが実行する',
    blocks: [{ type: 'topology', gap: 40, groups: [
      { id: 'g0', title: '起きる順 1', icon: 'power', nodes: [
        { id: 'e0', title: '起動', detail: 'Startup\nコンピューターの構成', icon: 'power' },
        { id: 'a0', title: 'SYSTEM', detail: 'ローカルSYSTEMの\n権限で動く', icon: 'shield' },
        { id: 'k0', title: '主な注意', detail: 'ネットワークの準備\n利用者プロファイルなし', icon: 'triangle-alert', tone: 'warn' }] },
      { id: 'g1', title: '起きる順 2', icon: 'log-in', nodes: [
        { id: 'e1', title: 'ログオン', detail: 'Logon\nユーザーの構成', icon: 'log-in' },
        { id: 'a1', title: 'ログオンしたユーザー', detail: 'そのユーザーのトークンで動く', icon: 'user' },
        { id: 'k1', title: '主な注意', detail: '開始の遅延・同期\n権限・ループバック', icon: 'triangle-alert', tone: 'warn' }] },
      { id: 'g2', title: '起きる順 3', icon: 'log-out', nodes: [
        { id: 'e2', title: 'ログオフ', detail: 'Logoff\nユーザーの構成', icon: 'log-out' },
        { id: 'a2', title: 'ログオフするユーザー', detail: 'そのユーザーのトークンで動く', icon: 'user' },
        { id: 'k2', title: '主な注意', detail: 'セッションの切断と\n区別・時間制限', icon: 'triangle-alert', tone: 'warn' }] },
      { id: 'g3', title: '起きる順 4', icon: 'power-off', nodes: [
        { id: 'e3', title: 'シャットダウン', detail: 'Shutdown\nコンピューターの構成', icon: 'power-off' },
        { id: 'a3', title: 'SYSTEM', detail: 'ローカルSYSTEMの\n権限で動く', icon: 'shield' },
        { id: 'k3', title: '主な注意', detail: '終了時の時間制限\n接続・サービスの状態', icon: 'triangle-alert', tone: 'warn' }] }
    ], links: [
      { from: 'e0', to: 'a0', dash: true }, { from: 'a0', to: 'k0', dash: true },
      { from: 'e1', to: 'a1', dash: true }, { from: 'a1', to: 'k1', dash: true },
      { from: 'e2', to: 'a2', dash: true }, { from: 'a2', to: 'k2', dash: true },
      { from: 'e3', to: 'a3', dash: true }, { from: 'a3', to: 'k3', dash: true },
      { from: 'e0', to: 'e1', label: '1' }, { from: 'e1', to: 'e2', label: '2' }, { from: 'e2', to: 'e3', label: '3' }] }] },

  { id: '48-scripts-04', title: 'スクリプト本体の置き場所', message: 'GPT の中の本体は複製とバックアップの対象になり得て、外部の共有の本体は対象外',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gl', title: 'GPO の中（GPT は SYSVOL にある）', icon: 'folder-tree', nodes: [
        { id: 'ini', title: 'scripts.ini・psscripts.ini', detail: 'イベントごとに本体の名前かパスと\n引数を記録する', icon: 'file-text' },
        { id: 'in', title: '本体は GPT の中', detail: 'Startup・Shutdown・Logon・Logoffの\nフォルダーに置き、名前だけで登録する', icon: 'folder' },
        { id: 'ok', title: '複製・バックアップの対象', detail: 'SYSVOLの複製とGPO Backupの\n対象となり得る', tone: 'ok' }] },
      { id: 'gr', title: 'GPO の外（外部の共有）', icon: 'hard-drive', nodes: [
        { id: 'ext', title: '本体は外部の共有', detail: '完全なUNCで登録する\n例：\\\\srv01\\Scripts\\ext.cmd', icon: 'folder-output' },
        { id: 'ng', title: '複製・バックアップされない', detail: 'GPOに参照が保存されていても\nGPOの一部としては扱われない', tone: 'ng' },
        { id: 'mig', title: '移行では別に扱う', detail: 'GPOをバックアップ・コピーしても\n本体は付いてこない', icon: 'package' }] }
    ], links: [
      { from: 'ini', to: 'ext', dash: true }, { from: 'ini', to: 'in', dash: true },
      { from: 'in', to: 'ok' }, { from: 'ext', to: 'ng' }, { from: 'ng', to: 'mig' }] }] },

  { id: '48-scripts-05', title: 'PowerShell を先に実行する設定と順序', message: 'A を有効にした端末では PowerShell が先、A がない端末では従来の形式が先',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'ao', title: '「PowerShell を先に」を有効にした GPO A も適用される端末', icon: 'terminal', nodes: [
        { id: 'a0', title: 'B.ps1', detail: 'GPO B：PowerShell', icon: 'file-code' },
        { id: 'a1', title: 'B.cmd', detail: 'GPO B：従来の形式', icon: 'file-text' },
        { id: 'a2', title: 'C.ps1', detail: 'GPO C：PowerShell', icon: 'file-code' },
        { id: 'a3', title: 'C.cmd', detail: 'GPO C：従来の形式', icon: 'file-text' }] },
      { id: 'bo', title: 'GPO A が適用されない端末', icon: 'terminal', nodes: [
        { id: 'b0', title: 'B.cmd', detail: 'GPO B：従来の形式', icon: 'file-text' },
        { id: 'b1', title: 'B.ps1', detail: 'GPO B：PowerShell', icon: 'file-code' },
        { id: 'b2', title: 'C.cmd', detail: 'GPO C：従来の形式', icon: 'file-text' },
        { id: 'b3', title: 'C.ps1', detail: 'GPO C：PowerShell', icon: 'file-code' }] }
    ], links: [
      { from: 'a0', to: 'a1', label: '1' }, { from: 'a1', to: 'a2', label: '2' }, { from: 'a2', to: 'a3', label: '3' },
      { from: 'b0', to: 'b1', label: '1' }, { from: 'b1', to: 'b2', label: '2' }, { from: 'b2', to: 'b3', label: '3' }] }],
    footer: '順序は GPO ごとに決まる' },

  { id: '48-scripts-02', title: 'ログオンスクリプトの開始遅延と実行時間', message: '最大待ちは全スクリプトの合計の上限で、開始遅延とは別の設定',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gs', title: 'ログオンスクリプトの流れ', icon: 'log-in', nodes: [
        { id: 'si', title: 'サインイン', detail: 'ユーザーの\nログオン', icon: 'log-in' },
        { id: 'dl', title: '開始遅延', detail: 'ポリシーの説明では既定5分\n0分／無効で即時開始', icon: 'timer' },
        { id: 'ex', title: 'スクリプトの実行', detail: 'ユーザーのトークンで動く', icon: 'terminal' }] },
      { id: 'gd', title: 'デスクトップと待ちの設定', icon: 'monitor', nodes: [
        { id: 'dk', title: 'デスクトップ（File Explorer）', detail: '既定の非同期ではスクリプトを待たずに開始する', icon: 'monitor' },
        { id: 'sy', title: 'Run logon scripts synchronously', detail: '有効にするとスクリプトが終わるまで\nデスクトップを開始しない', icon: 'settings' },
        { id: 'mx', title: '実行の最大待ち', detail: '全スクリプトの合計で既定600秒\n開始遅延とは別の設定', icon: 'hourglass' }] }
    ], links: [
      { from: 'si', to: 'dl' }, { from: 'dl', to: 'ex' },
      { from: 'si', to: 'dk', label: '並行して開始' }, { from: 'sy', to: 'dk', label: '有効にすると', dash: true },
      { from: 'ex', to: 'mx', label: '上限', dash: true }] }],
    footer: 'デスクトップが表示されても、スクリプトが完了した証拠にはならない' },

  { id: '48-scripts-06', title: 'ログオンが遅いときの5つの待ち', message: '5つの待ちはどれも同じ症状に見えるので、区間ごとの時刻で分ける',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'gw', title: '5つの待ち', icon: 'hourglass', nodes: [
        { id: 'w1', title: '起動時のネットワーク接続待ち', icon: 'network' },
        { id: 'w2', title: '別 CSE の同期待ち', icon: 'refresh-cw' },
        { id: 'w3', title: '開始遅延', detail: 'ログオンから開始までの待ち', icon: 'timer' },
        { id: 'w4', title: 'コード内の外部呼び出し待ち', detail: '有限のタイムアウトを設ける', icon: 'terminal' },
        { id: 'w5', title: '実行の最大待ち', detail: '全スクリプトの合計の上限', icon: 'hourglass' }] },
      { id: 'gs', title: '見える症状', icon: 'triangle-alert', nodes: [
        { id: 'sym', title: 'ログオンが遅い', detail: 'どの待ちでも症状は同じ\n区間ごとの時刻を記録して\n分けて計測する\n「5分遅い」という観測だけで\n1つのタイマーのせいにしない', tone: 'warn' }] }
    ], links: [
      { from: 'w1', to: 'sym', dash: true }, { from: 'w2', to: 'sym', dash: true }, { from: 'w3', to: 'sym', dash: true },
      { from: 'w4', to: 'sym', dash: true }, { from: 'w5', to: 'sym', dash: true }] }] },

  { id: '48-scripts-08', title: '実行ポリシーのスコープと優先順位', message: 'MachinePolicy と UserPolicy が、ほかのスコープより優先する',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gl', title: 'スコープ（上が優先）', icon: 'layers', nodes: [
        { id: 'l1', title: 'MachinePolicy・UserPolicy', detail: 'グループポリシーの設定。ほかのスコープより優先する', icon: 'shield-check', tone: 'acc' },
        { id: 'l2', title: 'Process', detail: 'コマンドラインの-ExecutionPolicyで指定する', icon: 'terminal' },
        { id: 'l3', title: 'CurrentUser', icon: 'user' },
        { id: 'l4', title: 'LocalMachine', icon: S }] },
      { id: 'gr', title: '例と既定', icon: 'info', nodes: [
        { id: 'ex', title: '競合時の優先例', detail: 'MachinePolicyがAllSignedのとき\nProcessにBypassを指定しても\nMachinePolicyが優先され\n未署名スクリプトは拒否される\nGPO解除後はUndefinedに戻る', icon: 'scale' },
        { id: 'df', title: 'すべて Undefined のとき', detail: 'クライアントはRestricted\nサーバーはRemoteSigned\nUNC上のスクリプトは\nRemoteSignedで動かないことがある', icon: 'circle-help' }] }
    ], links: [
      { from: 'l4', to: 'l3', label: '上が優先' }, { from: 'l3', to: 'l2' }, { from: 'l2', to: 'l1' },
      { from: 'ex', to: 'l1', dash: true }, { from: 'ex', to: 'l2', dash: true },
      { from: 'df', to: 'l3', dash: true }, { from: 'df', to: 'l4', dash: true }] }] },

  { id: '48-scripts-09', title: 'GPO を解除したときに戻るものと残るもの', message: '解除すると将来の実行の割り当てと GPO 設定は戻り、スクリプトが変えた状態は戻らない',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gok', title: '戻るもの', icon: 'rotate-ccw', nodes: [
        { id: 'ok1', title: '将来のイベントでの実行', detail: '実行の割り当てが除かれる', tone: 'ok' },
        { id: 'ok2', title: '実行ポリシーなどの GPO 設定', detail: 'GPOを解除すると元の状態に戻る', tone: 'ok' }] },
      { id: 'g0', title: '操作', icon: 'file-minus', nodes: [{ id: 'tr', title: 'GPO を解除する', icon: 'file-minus' }] },
      { id: 'gng', title: '戻らないもの', icon: 'ban', nodes: [
        { id: 'ng1', title: 'スクリプトが変えた状態', detail: 'ファイル・レジストリ・サービス・タスク・\nグループは自動では戻らない', tone: 'ng' },
        { id: 'ng2', title: '基盤は変更の内容を知らない', detail: '戻す情報がない\n永続化したタスクは\n動き続けることがある' }] }
    ], links: [
      { from: 'tr', to: 'ok1', label: '戻る' }, { from: 'tr', to: 'ng1', label: '戻らない' },
      { from: 'ng1', to: 'ng2', label: '理由', dash: true }] }] },

  { id: '48-scripts-07', title: 'ランタイムの状態と Server 2025 の変更', message: 'ランタイムは変わっても、Scripts の拡張そのものは残る',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gh', title: '拡張', icon: 'puzzle', nodes: [
        { id: 'hub', title: 'グループポリシーの\nScripts の拡張', detail: 'GPOの登録を読んで\nスクリプトを起動する\nランタイムが変わっても\n拡張そのものは残る', icon: 'puzzle' }] },
      { id: 'gr', title: 'ランタイムの状態', icon: 'terminal', nodes: [
        { id: 'r1', title: 'Windows PowerShell 5.1', detail: '標準搭載を維持。GPOのPowerShellスクリプトはこれで動く', icon: 'terminal', tone: 'ok' },
        { id: 'r2', title: 'PowerShell 7.x', detail: '利用できる。GPOに登録しただけでは導入も選択もされない', icon: 'terminal' },
        { id: 'r3', title: 'CMD などの従来スクリプト', detail: '終了コード・引用符・UNCの扱いを検証する', icon: 'file-text' },
        { id: 'r4', title: 'PowerShell 2.0', detail: '2025年9月の更新以降Windows Server 2025に含まれない', icon: 'ban', tone: 'ng' },
        { id: 'r5', title: 'VBScript', detail: '廃止予定。Server 2025ではFODとして入っている', icon: 'triangle-alert', tone: 'warn' }] }
    ], links: [
      { from: 'hub', to: 'r1', dash: true }, { from: 'hub', to: 'r2', dash: true }, { from: 'hub', to: 'r3', dash: true },
      { from: 'hub', to: 'r4', dash: true }, { from: 'hub', to: 'r5', dash: true }] }] },

  { id: '48-scripts-10', title: 'スクリプトが動かないときの切り分けの順序', message: '原本、対象、実行、コードの結果の順に、前から確かめる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '原本は\n正しいか' }, { title: '対象に\n選ばれたか' }, { title: '実行まで\n届いたか' }, { title: 'コードは\n成功したか' }],
      responsesTitle: '確かめること',
      responses: [
        { title: '設定の中身', detail: 'GPOのイベント別設定\n対象側の有効\nパス・引数・順序' },
        { title: '選択の条件', detail: 'リンク・フィルター\nWMI・ループバック\ngpresultで選択を見る' },
        { title: '実行の条件', detail: 'イベントの発生\n遅延・同期・最大待ち\n読み取り権・実行制御' },
        { title: 'コードの結果', detail: 'コード内部のログ\n対象リソースの状態\n（run.logなど）' }] }],
    footer: '手前で外れていれば、後ろの段を見ても意味がない\nCSE が成功しても、コード内部が成功したとは限らない', footerStrong: true }
];
