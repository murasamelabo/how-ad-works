// 第54章 ブラウザー ポリシーの図（svgfig の型による定義）。中身は diagrams/src/54-browser-policy.mjs と同じ。
export const figures = [
  { id: '54-browser-policy-04', title: 'IEM と ADMX ポリシーの仕組みの違い', message: 'IEM は編集拡張とクライアント側の拡張の組で、ADMX の定義による設定ではなかった',
    blocks: [{ type: 'compare', panels: [
      { title: 'IEM（IE10 以降では動作しない）', flow: [
        { title: '編集拡張', detail: 'GPOエディターの\nIEMノードで編集', label: '保存' },
        { title: 'GPO の User 側', detail: 'install.insなどの\nファイルを保存', label: '取得' },
        { title: 'IEM CSE', detail: 'ファイルを取得して\nレジストリへ反映' }] },
      { title: 'ADMX ポリシー（現行）', flow: [
        { title: 'ADMX の項目', detail: 'Administrative\nTemplatesで値を編集', label: '保存' },
        { title: 'GPO の設定値', detail: 'Registry.polに\nレジストリ値として保存', label: '反映' },
        { title: '端末のレジストリ', detail: 'Policiesキーに\n値が入る' }] }
    ] }],
    footer: 'ADMX を足しても IEM のノードは戻らない\nIEM は編集拡張とクライアント側拡張の組で、ADMX で定義された設定ではなかった', footerStrong: true },

  { id: '54-browser-policy-01', title: 'Edge の編集定義と実効ポリシー', message: 'ADMX と ADML は編集時の定義。端末の Policies キーを Edge が読み、edge://policy に出る',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gd', title: 'ドメイン側（編集と保存）', icon: 'server', nodes: [
        { id: 'adm', title: 'ADMX と ADML', detail: '編集時の定義と表示名\nCentral Storeに置く', icon: 'file-text' },
        { id: 'gpo', title: 'GPO の設定値', detail: 'コンピューター側・ユーザー側の\nレジストリ設定として保存', icon: 'database' }] },
      { id: 'gc', title: 'Windows 端末（取得と解釈）', icon: 'monitor', nodes: [
        { id: 'key', title: '端末の Policies キー', detail: 'HKLM・HKCUの\nPolicies\\Microsoft\\Edge', icon: 'key-round' },
        { id: 'edg', title: 'Edge の解釈', detail: 'edge://policyに名前・値・Source\nLevel・Statusとして出る', icon: 'globe' }] }
    ], links: [{ from: 'adm', to: 'gpo', label: '編集に使う' }, { from: 'gpo', to: 'key', label: 'GPOの取得' }, { from: 'key', to: 'edg', label: '読み取り' }] }] },

  { id: '54-browser-policy-05', title: 'edge://policy の1行の読み方', message: '1行は、ポリシー名と値、Source、Applies To、Level、Status で読む',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'g1', title: 'edge://policy の列', icon: 'table', nodes: [
        { id: 'c1', title: 'ポリシー名と値' }, { id: 'c2', title: 'Source' }, { id: 'c3', title: 'Applies To' }, { id: 'c4', title: 'Level' }, { id: 'c5', title: 'Status' }] },
      { id: 'g2', title: '画面に出る値の例', icon: 'monitor', nodes: [
        { id: 'v1', title: 'HomepageIsNewTabPage', detail: '値 false' }, { id: 'v2', title: 'Platform' }, { id: 'v3', title: 'Current user' }, { id: 'v4', title: 'Mandatory' }, { id: 'v5', title: 'OK' }] },
      { id: 'g3', title: '値が決まる元', icon: 'key-round', nodes: [
        { id: 'o1', title: 'Policies キーの値', detail: 'REG_DWORD 0 が false になる' },
        { id: 'o2', title: 'OS の側から届くポリシー', detail: '「グループ ポリシー」とは\n表示されない' },
        { id: 'o3', title: 'HKCU の値', detail: 'HKLMの値は Device と表示される' },
        { id: 'o4', title: 'Edge キー直下の値', detail: 'Recommendedサブキーは推奨' },
        { id: 'o5', title: 'Edge が解釈した結果', detail: 'JSONの誤りや競合は\nここで分かる' }] }
    ], links: [{ from: 'c1', to: 'v1' }, { from: 'o1', to: 'v1' }, { from: 'c2', to: 'v2' }, { from: 'o2', to: 'v2' }, { from: 'c3', to: 'v3' }, { from: 'o3', to: 'v3' }, { from: 'c4', to: 'v4' }, { from: 'o4', to: 'v4' }, { from: 'c5', to: 'v5' }, { from: 'o5', to: 'v5' }] }] },

  { id: '54-browser-policy-07', title: 'コンピューター、Windows ユーザー、Edge プロファイルの関係', message: 'Device と Current user は Windows の単位で、Edge のプロファイルは別の単位',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'pf', weight: 1.3, title: 'コンピューター（HKLM・Applies To：Device）\n└ Windows ユーザー（HKCU・Applies To：Current user）\n　└ Edge のプロファイル（Windows のユーザーとは別の単位）', icon: 'monitor', nodes: [
        { id: 'p1', title: '組織アカウントでサインイン' }, { id: 'p2', title: '個人アカウントでサインイン' }, { id: 'p3', title: 'サインインしていない' }] },
      { id: 'nt', title: '読み方の注意', icon: 'info', nodes: [
        { id: 'c1', title: 'Applies To の単位', detail: 'DeviceとCurrent userは\nWindowsの単位で、Edgeの\nプロファイルとは別' },
        { id: 'c2', title: '適用されないポリシー', detail: 'Edge 116以降\n個人アカウントのプロファイルには\n適用されないポリシーがある\n拡張のブロックリストと許可リストも', tone: 'warn' },
        { id: 'c3', title: 'ポリシーのページで確かめる', detail: 'Per Profile（プロファイル単位）か\n個人アカウントに適用されるか' }] }
    ], links: [{ from: 'p2', to: 'c2', dash: true }] }] },

  { id: '54-browser-policy-02', title: '通常 Web と IE モードの限定的な分岐', message: '指定した旧サイトだけが IE モードで開き、ほかのサイトは通常の Edge で開く',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ge', title: 'Microsoft Edge（現行のポリシーで管理）', icon: 'globe', nodes: [
        { id: 'op', title: 'サイトを開く', detail: 'Edgeで\nURLを開く' },
        { id: 'jd', title: 'サイトリストで判定', detail: '指定した旧サイトの\nURLと起動モードを\n管理する' }] },
      { id: 'gm', title: '開き方', icon: 'split', nodes: [
        { id: 'ch', title: 'Chromium（通常の Edge）', detail: 'ADMXのポリシーで管理する\n通常の現行Webサイト' },
        { id: 'ie', title: 'IE モード', detail: 'IE11の描画エンジン\nTrident（MSHTML）で開く\nActiveX・BHO・文書モード' }] }
    ], links: [{ from: 'op', to: 'jd' }, { from: 'jd', to: 'ch', label: '通常サイト' }, { from: 'jd', to: 'ie', label: '旧サイトだけ' }] }],
    footer: 'IEM はこの経路に含まれない：IE モードを有効にしても、IEAK の旧 CSE や IEM の設定処理は復活しない\nIEM は IE10 以降で動作しない', footerStrong: true },

  { id: '54-browser-policy-11', title: '旧 IEM の項目を要件から現行の設定へ', message: '旧 IEM の項目は、要件を決めてから現行の Edge の設定へ移す',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'g1', title: '旧 IEM の項目', icon: 'archive', nodes: [
        { id: 'a1', title: 'ブランド設定', detail: 'ロゴ・タイトル\nユーザーエージェント' },
        { id: 'a2', title: '接続設定', detail: 'Connection Settings' },
        { id: 'a3', title: 'セキュリティゾーン', detail: 'SecZones・Trusted Sites' },
        { id: 'a4', title: 'Preference モード', detail: '利用者が変更できる設定' }] },
      { id: 'g2', title: '満たしたい要件', icon: 'list-checks', nodes: [
        { id: 'b1', title: '企業の外観を統一' }, { id: 'b2', title: 'ブラウザーの接続経路' }, { id: 'b3', title: '必要な機能だけを許す' }, { id: 'b4', title: '変更してよい初期値' }] },
      { id: 'g3', title: '現行の Edge での扱い', icon: 'globe', nodes: [
        { id: 'c1', title: '組織ページ・管理 Favorites', detail: '置き換え先のない項目もある' },
        { id: 'c2', title: 'ProxySettings・PAC', detail: '一対一の同値ではない' },
        { id: 'c3', title: '機能ごとに分解して設定', detail: '認証・ポップアップ\nダウンロード・ローカル連携' },
        { id: 'c4', title: 'recommended', detail: '同じ名前の値は移せない' }] }
    ], links: [{ from: 'a1', to: 'b1' }, { from: 'b1', to: 'c1' }, { from: 'a2', to: 'b2' }, { from: 'b2', to: 'c2' }, { from: 'a3', to: 'b3' }, { from: 'b3', to: 'c3' }, { from: 'a4', to: 'b4' }, { from: 'b4', to: 'c4' }] }] },

  { id: '54-browser-policy-03', title: '旧 IEM の編集データとクライアントでの反映', message: '編集内容を GPO の User 側へファイルで保存し、クライアントの CSE が反映した',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'ad', title: '管理端末', icon: 'monitor', nodes: [
        { id: 'a0', title: '編集拡張で取り込む', detail: '管理端末のIE設定を\nGPOの設定にする' },
        { id: 'pit', title: 'Modify Settings', detail: '管理端末の現在設定を\n取り込み、保存で\nGPOを上書きし得た', tone: 'warn' }] },
      { id: 'gp', title: 'GPO（User 側）', icon: 'folder', nodes: [
        { id: 'g0', title: 'install.ins', detail: '基本のファイル\nMicrosoft\\IEAK配下' },
        { id: 'g1', title: 'Branding 配下', detail: 'ロゴ・ツールバーボタン\n接続設定\nセキュリティゾーンなど' }] },
      { id: 'cl', title: '旧 IE のクライアント', icon: 'monitor', nodes: [
        { id: 'c0', title: 'CSE がコピー', detail: 'IEAKの設定ファイルを\nユーザープロファイルへ' },
        { id: 'c1', title: 'ブランド DLL が反映', detail: 'レジストリの\n適切な位置へ' }] }
    ], links: [{ from: 'a0', to: 'g0', label: '保存', n: 1 }, { from: 'g0', to: 'c0', label: '取得', n: 2 }, { from: 'c0', to: 'c1', n: 3 }, { from: 'a0', to: 'pit', dash: true }, { from: 'g0', to: 'g1', dash: true }] }],
    footer: 'Edge はこのファイルを読まない：install.ins などが旧 GPO に残っていても、現在のブラウザーには効かない', footerStrong: true },

  { id: '54-browser-policy-10', title: 'IE モードのサイトリストの優先順位', message: 'クラウド、Edge、IE の順に優先され、処理されるのは 1つだけ',
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'gl', title: 'サイトリスト（上ほど優先）', icon: 'list-ordered', nodes: [
        { id: 'd1', title: 'クラウドのリスト', detail: 'Microsoft 365 管理センターで設定\nEdge 93以降\n職場または学校のアカウントでEdgeに\nサインインしていないと取得されない' },
        { id: 'd2', title: 'Edge のリスト', detail: 'Configure the Enterprise Mode Site List\nEdge 78以降\nIEモードの統合が有効なとき' },
        { id: 'd3', title: 'IE のリスト', detail: 'Use the Enterprise Mode IE website list\nEdge側のポリシーは必須ではない' }] },
      { id: 'gr', title: '結果', icon: 'check', nodes: [
        { id: 'rs', title: '処理されるのは1つ', detail: '複数のリストが合わさることはない\nedge://compat/enterprise で\n読み込まれたリストの場所と\nバージョンを確認する' }] }
    ], links: [{ from: 'd1', to: 'rs', label: 'あれば' }, { from: 'd2', to: 'rs', label: 'あれば' }, { from: 'd3', to: 'rs', label: 'あれば' }, { from: 'd1', to: 'd2', label: 'なければ' }, { from: 'd2', to: 'd3', label: 'なければ' }] }] },

  { id: '54-browser-policy-12', title: '障害の切り分けの順序', message: 'GPO の取得、Policies キー、edge://policy、業務サイトの順に確かめる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gs', title: '確かめる順序', icon: 'list-ordered', nodes: [
        { id: 's1', title: 'GPO の取得', detail: 'gpupdate /force が\n成功するか', icon: 'download' },
        { id: 's2', title: 'Policies キーの値', detail: 'reg queryで値と\n保存先を確かめる', icon: 'key-round' },
        { id: 's3', title: 'edge://policy', detail: 'Source・Level・\nStatusを読む', icon: 'globe' },
        { id: 's4', title: '業務サイトの動作', detail: '実際のサイトで\n動くかを見る', icon: 'monitor' }] },
      { id: 'gt', title: '止まったときに調べるもの', icon: 'search', nodes: [
        { id: 't1', title: '届かないとき', detail: 'GPOの対象判定\n配布の状態\n端末への適用' },
        { id: 't2', title: 'Edge に出ないとき', detail: 'テンプレートとEdgeのバージョン\nHKLMかHKCUか\n強制かRecommended\nスコープ・ポリシー名' },
        { id: 't3', title: '期待と違うとき', detail: '強制と推奨の違い\nユーザーが変更済み\n再起動が必要な項目\nプロファイル単位\nJSON・URL条件' },
        { id: 't4', title: '業務サイトの不具合', detail: '通常のEdge\n拡張・サイト権限\nプロキシ・TLS\n認証・更新\nIEモード\nサイトリストのバージョン・URL一致\n実際のモード' }] }
    ], links: [{ from: 's1', to: 's2' }, { from: 's2', to: 's3' }, { from: 's3', to: 's4' }, { from: 's1', to: 't1', dash: true }, { from: 's2', to: 't2', dash: true }, { from: 's3', to: 't3', dash: true }, { from: 's4', to: 't4', dash: true }] }] }
];
