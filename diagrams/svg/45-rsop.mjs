// 第45章 RSoP の図（svgfig の型による定義）。中身は diagrams/src/45-rsop.mjs と同じ。
export const figures = [
  { id: '45-rsop-01', title: 'Logging の実績と Planning の予測', message: 'Logging は端末の処理記録を読み、Planning は DC が仮定の条件から計算する',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'lg', title: 'Logging（実績）：\n対象端末が処理した記録を読む', icon: 'hard-drive', nodes: [
        { id: 'a1', title: '対象端末の処理', detail: 'Group Policy\nサービスと対応 CSE', icon: 'cog' },
        { id: 'a2', title: '端末の RSoP 情報', detail: 'ユーザー別と\nコンピューター別', icon: 'database' },
        { id: 'a3', title: 'Results・gpresult', detail: '実績と由来を表示', icon: 'file-text' }] },
      { id: 'pl', title: 'Planning（予測）：\nDC が仮定の条件から計算する', icon: 'flask-conical', nodes: [
        { id: 'b1', title: '仮定した条件', detail: 'OU・グループ所属\nWMI フィルター\nループバック', icon: 'sliders-horizontal' },
        { id: 'b2', title: 'DC の Modeling', detail: '実機へは設定しない', icon: 'server' },
        { id: 'b3', title: '予測レポート', detail: 'モデル範囲内の\n競合結果', icon: 'file-text' }] }
    ], links: [{ from: 'a1', to: 'a2', label: '記録', n: 1 }, { from: 'a2', to: 'a3', label: '読み取り', n: 2 }, { from: 'b1', to: 'b2', label: '入力', n: 1 }, { from: 'b2', to: 'b3', label: '計算', n: 2 }] }],
    footer: 'Planning は対象端末へ設定を書き込まず、ローカル GPO や通信の障害も再現しない', footerStrong: true },

  { id: '45-rsop-02', title: '4つの観測の見比べ', message: 'GPO 原本、RSoP の結果、処理イベント、機能の状態は、それぞれ別の証拠である',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g0', title: '保存', icon: 'database', nodes: [
        { id: 'o0', title: 'GPO 原本', detail: '保存された内容', icon: 'file-text' },
        { id: 't0', title: '見る場所', detail: 'Get-GPOReport\nGPMC の Settings' }] },
      { id: 'g1', title: '選択と由来', icon: 'list-checks', nodes: [
        { id: 'o1', title: 'RSoP の結果', detail: '選択と由来\n（拒否・\nWinning GPO）', icon: 'list-checks' },
        { id: 't1', title: '見る場所', detail: 'gpresult\nGPMC の Results' }] },
      { id: 'g2', title: '実行経路', icon: 'route', nodes: [
        { id: 'o2', title: '処理イベント', detail: '実行経路\n（ActivityID・\nCSE）', icon: 'scroll-text' },
        { id: 't2', title: '見る場所', detail: 'Operational ログ\ngpsvc.log' }] },
      { id: 'g3', title: '現在の挙動', icon: 'activity', nodes: [
        { id: 'o3', title: '実際の機能状態', detail: '現在の挙動\n（値・監査・\nサービス）', icon: 'activity' },
        { id: 't3', title: '見る場所', detail: 'reg query\nauditpol・サービス' }] }
    ], links: [{ from: 'o0', to: 'o1', label: '選択' }, { from: 'o1', to: 'o2', label: '実行' }, { from: 'o2', to: 'o3', label: '消費' },
      { from: 'o0', to: 't0', dash: true }, { from: 'o1', to: 't1', dash: true }, { from: 'o2', to: 't2', dash: true }, { from: 'o3', to: 't3', dash: true }] }],
    footer: '比べるときは、対象・時刻・使用 DC・ActivityID をそろえる\n1つの観測だけでは、保存から消費までの四段階を証明できない', footerStrong: true },

  { id: '45-rsop-03', title: 'Logging の情報の書き込みと読み取り', message: '処理の情報は端末の WMI リポジトリに書かれ、端末上でも遠隔の WMI 接続でも読める',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'adm', title: '管理端末（遠隔で読む）', icon: 'monitor', nodes: [
        { id: 'rm1', title: 'GPMC Results', detail: '対象端末の WMI から読む', icon: 'monitor' },
        { id: 'rm2', title: 'gpresult /s', detail: '遠隔の端末を指定', icon: 'terminal' }] },
      { id: 'tgt', title: '対象端末（記録）', icon: 'hard-drive', nodes: [
        { id: 'gp', title: 'ポリシーの処理', detail: 'Group Policy サービスが\nCSE を呼び、CSE が\n結果の情報を渡す', icon: 'cog' },
        { id: 'wmi', title: 'WMI リポジトリ', detail: 'CIMOM データベース\nroot\\RSOP\\Computer\nroot\\RSOP\\User\nユーザーの記録は SID で区別する', icon: 'database' }] },
      { id: 'loc', title: '対象端末（端末上で読む）', icon: 'hard-drive', nodes: [
        { id: 'rs', title: 'rsop.msc', detail: '一部の設定だけ表示する', icon: 'monitor' },
        { id: 'gl', title: 'gpresult（端末上）', detail: '遠隔の WMI 接続は不要', icon: 'terminal' }] }
    ], links: [{ from: 'gp', to: 'wmi', label: '記録' }, { from: 'wmi', to: 'rs', label: '読み取り' }, { from: 'wmi', to: 'gl', label: '読み取り' },
      { from: 'wmi', to: 'rm1', label: 'リモート WMI' }, { from: 'wmi', to: 'rm2', label: 'リモート WMI' }] }],
    footer: '管理端末の GPMC Results と gpresult /s は、DCOM と RPC を使う遠隔の WMI 接続で読む', footerStrong: true },

  { id: '45-rsop-04', title: '端末の値を書く仕組みと RSoP が示す範囲', message: 'RSoP に出るのはグループポリシーの結果だけで、他の仕組みが同じ値を書くと食い違う',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gp', title: 'グループポリシー\n（RSoP が示す範囲）', icon: 'file-cog', nodes: [
        { id: 'd1', title: 'ドメイン GPO', detail: 'リンクされた GPO を\nCSE が処理する', icon: 'database' },
        { id: 'd2', title: 'ローカル GPO', detail: 'ドメイン GPO より\n先に処理される', icon: 'monitor' }] },
      { id: 'vl', title: '端末', icon: 'hard-drive', nodes: [
        { id: 'val', title: '端末の値', detail: 'レジストリ・ファイル ACL・\nサービス設定など\nグループポリシー以外の仕組みが\n同じ値を変えると、\nRSoP と端末の状態は食い違う', icon: 'hard-drive', tone: 'warn' }] },
      { id: 'ot', title: 'グループポリシー以外\n（RSoP には出ない）', icon: 'circle-help', nodes: [
        { id: 'o1', title: 'MDM', icon: 'smartphone' }, { id: 'o2', title: 'OSConfig', icon: 'settings' },
        { id: 'o3', title: 'アプリ独自\nの構成', icon: 'app-window' }, { id: 'o4', title: 'スクリプトや\n手動変更', icon: 'terminal' }] }
    ], links: [{ from: 'd1', to: 'val' }, { from: 'd2', to: 'val' }, { from: 'o1', to: 'val' }, { from: 'o2', to: 'val' }, { from: 'o3', to: 'val' }, { from: 'o4', to: 'val' }] }],
    footer: 'ドメイン GPO とローカル GPO の処理結果は RSoP に出る。MDM、OSConfig、アプリ独自の構成、スクリプトや手動変更は出ない', footerStrong: true },

  { id: '45-rsop-05', title: 'Modeling の計算に使うものと使わないもの', message: 'Modeling は仮定の条件と、選んだ DC の情報から結果を計算する',
    blocks: [
      { type: 'topology', gap: 150, groups: [
        { id: 'g1', title: '入力', icon: 'sliders-horizontal', nodes: [{ id: 'in', title: '仮定する条件', detail: 'ユーザーとコンピューターの所在\nサイト・低速リンク\nループバック\nグループ所属の追加・削除\nWMI フィルターの結果', icon: 'sliders-horizontal' }] },
        { id: 'dc', title: '選んだ DC', icon: 'server', nodes: [
          { id: 'dir', title: 'ディレクトリと GPO', detail: '選んだ DC が持つ写し', icon: 'database' },
          { id: 'calc', title: 'Modeling の計算', detail: 'GPO の結果を計算する\n実機には適用しない', icon: 'flask-conical' }] },
        { id: 'g3', title: '出力', icon: 'file-text', nodes: [{ id: 'out', title: '予測レポート', detail: '適用と拒否の予測\nWinning GPO', icon: 'file-text' }] }
      ], links: [{ from: 'in', to: 'calc', label: '入力' }, { from: 'dir', to: 'calc', label: '参照' }, { from: 'calc', to: 'out', label: '出力' }] },
      { type: 'grid', groups: [{ title: 'Modeling の計算に入らないもの', tone: 'weak', cols: 5, rowHeight: 90, items: [
        { name: 'ローカル GPO', icon: 'monitor' }, { name: 'GPT の読み取り\n（SMB）', icon: 'folder' }, { name: '端末の CSE', icon: 'puzzle' },
        { name: 'スクリプトの\n実行結果', icon: 'terminal' }, { name: '実機の\n過去の状態', icon: 'history' }] }] }] },

  { id: '45-rsop-06', title: 'RSoP の取得に使う通信の経路', message: 'Results の遠隔取得と Modeling には WMI、RPC、DCOM が関わる',
    blocks: [{ type: 'topology', gap: 240, groups: [
      { id: 'a', title: '管理端末', icon: 'monitor', nodes: [{ id: 'adm', title: '管理端末', detail: 'GPMC・gpresult', icon: 'monitor' }] },
      { id: 'b', title: '対象端末と DC', icon: 'server', nodes: [
        { id: 'tgt', title: '対象端末', detail: 'GPO を適用する端末\nWMI の例外と権限が必要', icon: 'monitor' },
        { id: 'dc', title: 'DC', detail: 'GPC（AD DS）と GPT（SYSVOL）を持つ\nModeling の計算も DC 上で実行する', icon: 'server' }] }
    ], links: [{ from: 'adm', to: 'tgt', label: 'Results：WMI' }, { from: 'adm', to: 'dc', label: 'Modeling：WMI・RPC' }, { from: 'tgt', to: 'dc', label: '適用：LDAP・SMB' }] }],
    footer: 'WMI が使う DCOM と RPC：TCP 135（RPC のエンドポイント マッパー）、通信本体は動的ポート\nLDAP と SMB の通信が通っても、Results を取得できるとは限らない', footerStrong: true },

  { id: '45-rsop-08', title: 'Enforced の有無で Winning GPO が入れ替わる', message: '通常は下位 OU の GPO が勝ち、上位のリンクを Enforced にすると上位の GPO が勝つ',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gl', title: 'Enforced なし', icon: 'layers', nodes: [
        { id: 'lu', title: 'Tokyo Event Log', detail: '上位 OU=Tokyo\nMaxSize 20480', icon: 'file-text' },
        { id: 'lr', title: 'Winning GPO', detail: 'Workstation Event Log\nMaxSize 30720', icon: 'trophy', tone: 'ok' },
        { id: 'll', title: 'Workstation Event Log', detail: '下位 OU=Workstations\nMaxSize 30720', icon: 'file-text' }] },
      { id: 'gr', title: '上位のリンクを Enforced にした後', icon: 'shield', nodes: [
        { id: 'ru', title: 'Tokyo Event Log', detail: '上位 OU=Tokyo\nEnforced\nMaxSize 20480', icon: 'file-text' },
        { id: 'rr', title: 'Winning GPO', detail: 'Tokyo Event Log\nMaxSize 20480', icon: 'trophy', tone: 'ok' },
        { id: 'rl', title: 'Workstation Event Log', detail: '下位 OU=Workstations\nMaxSize 30720', icon: 'file-text' }] }
    ], links: [{ from: 'lu', to: 'lr', label: '負け', dash: true }, { from: 'll', to: 'lr', label: '勝つ' }, { from: 'ru', to: 'rr', label: '勝つ' }, { from: 'rl', to: 'rr', label: '負け', dash: true }] }],
    footer: 'Applied GPOs の並びは同じで、勝者は Winning GPO の欄で決まる：Default Domain Policy、Tokyo Event Log、Workstation Event Log の順', footerStrong: true },

  { id: '45-rsop-09', title: 'ActivityID で追う1回のポリシー処理', message: '1回のポリシー処理のイベントは同じ ActivityID を持ち、前処理、拡張ごと、後処理の順に並ぶ',
    blocks: [{ type: 'steps', numbered: true,
      steps: [
        { title: '処理の開始', detail: '4004 手動ポリシー処理\nを開始した' }, { title: 'DC の発見', detail: '5326 DC を発見した' }, { title: 'ループバックの判定', detail: '5311 ループバックなし' },
        { title: 'GPO の一覧', detail: '5312 適用する GPO\n5313 外された GPO' }, { title: '拡張ごとの処理', detail: '4016 開始\n5016 正常に終了\n7016 エラーで終了', tone: 'warn' }, { title: '処理の終了', detail: '8004 手動の全体処理を\n終えた', tone: 'ok' }] }],
    footer: 'すべてのイベントに同じ ActivityID が付く\n前処理：「処理の開始」〜「GPO の一覧」　拡張ごとの処理：4016・5016・7016　後処理：「処理の終了」', footerStrong: true }
];
