// 第19章 管理インターフェイスとADWSの図（svgfig の型による定義）。中身は diagrams/src/19-management-interfaces-adws.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '19-management-interfaces-adws-02', title: 'ADWS 停止・TCP 9389遮断時に失敗するツールと成功するツール', relabel: { '9389 不可': '9389 遮断' }, message: 'LDAP や RPC を使う管理ツールは動くので、症状の差から ADWS 層を切り分けられる',
    blocks: [{ type: 'topology', groups: [
      { id: 'gng', title: '失敗する管理ツール\n（ADWS 依存）', icon: 'circle-x', nodes: [
        { id: 'ng1', title: 'PowerShell AD モジュール', detail: 'Get-ADUser・Get-ADDomain\nADServerDownException', icon: 'terminal', tone: 'ng' },
        { id: 'ng2', title: 'AD 管理センター\n（ADAC）', detail: 'dsac.exe の起動・参照が\nADWS 接続不能で失敗', icon: 'layout-dashboard', tone: 'ng' }] },
      { id: 'gev', title: '状態', icon: S, nodes: [{ id: 'ev', title: 'ADWS 停止 または\nTCP 9389 遮断', detail: 'DC の LDAP（389/636）と\nRPC は稼働中', icon: 'server-off' }] },
      { id: 'gok', title: '成功する管理ツール\n（LDAP / RPC 直接接続）', icon: 'circle-check', nodes: [
        { id: 'ok1', title: 'LDAP / ADSI ツール', detail: 'ADUC（dsa.msc）・ldp.exe\n[ADSI]・LdapConnection', icon: 'folder-tree', tone: 'ok' },
        { id: 'ok2', title: 'RPC 管理ツール', detail: 'repadmin・dcdiag\nnltest・net user は成功', icon: 'wrench', tone: 'ok' }] }
    ], links: [{ from: 'ev', to: 'ng1', label: '9389 遮断', tone: 'ng' }, { from: 'ev', to: 'ok1', label: '389／RPC 可', tone: 'ok' }] }] },

  { id: '19-management-interfaces-adws-01', title: '管理ツールからディレクトリへ届くまでの通信スタックの全体像', message: 'PowerShell と ADAC は ADWS、ADUC や ADSI は LDAP、repadmin や nltest は RPC で DC へ接続する',
    blocks: [{ type: 'topology', groups: [
      { id: 'gc', title: '管理端末・メンバー サーバー', icon: 'monitor', nodes: [
        { id: 'c1', title: 'PowerShell / ADAC', detail: 'AD モジュール\n管理センター（dsac.exe）', icon: 'terminal' },
        { id: 'c2', title: 'LDAP / ADSI ツール', detail: 'ADUC・ADSI Edit・ldp.exe\n[ADSI]・LdapConnection', icon: 'folder-tree' },
        { id: 'c3', title: 'RPC 管理ツール', detail: 'net user・repadmin\ndcdiag・nltest', icon: 'wrench' }] },
      { id: 'gd', title: 'ドメイン コントローラー\n（DC）の受付', icon: S, nodes: [
        { id: 'd1', title: 'ADWS サービス', detail: 'TCP 9389 で受信し\nローカルへ変換', icon: 'server-cog' },
        { id: 'd2', title: 'LDAP / GC 受付', detail: 'TCP 389・636\n3268・3269', icon: 'server-cog' },
        { id: 'd3', title: 'RPC 受付', detail: 'SAMR・LSARPC\nDRSUAPI', icon: 'server-cog' }] },
      { id: 'gdb', title: 'ドメイン コントローラー（DC）', icon: 'database', nodes: [{ id: 'db', title: 'ディレクトリ本体', detail: 'LSASS / NTDS\nntds.dit（ESE）', icon: 'database' }] }
    ], links: [{ from: 'c1', to: 'd1', label: 'TCP 9389（net.tcp）' }, { from: 'c2', to: 'd2', label: 'TCP 389／636／3268' }, { from: 'c3', to: 'd3', label: 'TCP 135＋動的／445' }, { from: 'd1', to: 'd2', label: '変換' }, { from: 'd2', to: 'db' }, { from: 'd3', to: 'db' }] }] },

  { id: '19-management-interfaces-adws-03', title: 'ADWS の内部構成とローカル変換の流れ', message: 'ADWS は9389で受けた要求を呼び出し元で偽装し、ローカル接続プール経由で AD DS または AD LDS へ仲介する',
    blocks: [{ type: 'topology', groups: [
      { id: 'gc', title: '管理端末', icon: 'monitor', nodes: [{ id: 'cl', title: 'PowerShell /\nADAC', detail: 'WCF net.tcp 接続\nNegotiate 暗号化', icon: 'terminal' }] },
      { id: 'gw', title: 'ADWS プロセス（DC 上で稼働）', icon: 'server-cog', nodes: [
        { id: 'w1', title: 'WCF 受信エンドポイント', detail: 'TCP 9389 で待ち受け\nSOAP 要求を解析', icon: 'inbox' },
        { id: 'w2', title: '呼び出し元の偽装と\n権限継承', detail: 'Negotiate 認証済みトークンを\nスレッドへ偽装', icon: 'user-check' },
        { id: 'w3', title: 'ローカル LDAP 接続プール', detail: 'MaxPoolConnections 既定 10\nローカル変換し結果を SOAP 化', icon: 'database-zap' }] },
      { id: 'gd', title: 'DC ローカル処理', icon: S, nodes: [
        { id: 'd1', title: 'AD DS（NTDS）', detail: 'ループバック LDAP\nSAMR・Netlogon・DRS', icon: 'database' },
        { id: 'd2', title: 'AD LDS', detail: '同一ホスト上の構成済み\nAD LDS へも仲介可能', icon: 'database' }] }
    ], links: [{ from: 'cl', to: 'w1', label: '9389' }, { from: 'w1', to: 'w2' }, { from: 'w2', to: 'w3' }, { from: 'w3', to: 'd1', label: 'ローカル' }, { from: 'w3', to: 'd2', label: 'AD LDS', dash: true }] }] },

  { id: '19-management-interfaces-adws-04', title: 'ActiveDirectory モジュールの DC 検出と AD:ドライブ初期化', message: 'モジュール読み込み時に DS_WEB_SERVICE_REQUIRED フラグ付きで DC を検索し、TCP 9389で AD:ドライブを初期化する',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'モジュール読込', detail: 'Import-Module\nActiveDirectory\nまたは初回実行' },
      { title: 'DC Locator 検索', detail: 'DS_WEB_SERVICE\n_REQUIRED\n(0x00100000) を付与' },
      { title: 'AD: ドライブ作成', detail: '検出した DC の\nTCP 9389 へ接続し\nAD: ドライブを作成' },
      { title: 'コマンド実行', detail: '-Server の既定値は\nパイプライン、AD: ドライブ、\nコンピューターのドメインの順' }] }],
    footer: 'ActiveDirectory モジュール読み込みから実行までの順序' },

  { id: '19-management-interfaces-adws-05', title: '-Filter・-LDAPFilter・Where-Object の評価位置と通信量の違い', message: '-Filter と-LDAPFilter は DC 側で絞り込み、-Filter *と Where-Object は全件転送後にクライアント側で破棄する',
    blocks: [{ type: 'compare', panels: [
      { title: '推奨：-Filter / -LDAPFilter', sub: '（サーバー側で絞り込み）', flow: [
        { title: 'PowerShell', detail: '-Filter / -LDAPFilter\nLDAP フィルターへ変換', icon: 'terminal', label: '条件送信' },
        { title: 'DC（ADWS → NTDS）', detail: 'インデックスで候補を絞り\n一致件数だけを抽出', icon: S, label: '該当分のみ' },
        { title: '返却結果', detail: '該当オブジェクトのみ\n小容量・高速に受信', icon: 'circle-check', tone: 'ok' }] },
      { title: '避けるべき例：-Filter * | Where-Object', sub: '（クライアント側で絞り込み）', flow: [
        { title: 'PowerShell', detail: '-Filter * で全件要求\n絞り込み条件を送らない', icon: 'terminal', label: '全件要求' },
        { title: 'DC（ADWS → NTDS）', detail: '全ユーザーをページングで\n順次読み出し SOAP 化', icon: S, label: '全件転送' },
        { title: 'クライアント側破棄', detail: '全件を転送した後に\nWhere-Object で破棄', icon: 'circle-x', tone: 'ng' }] }] }] },

  { id: '19-management-interfaces-adws-06', title: '管理インターフェイスと API の選定基準', message: '日常運用は PowerShell、軽量参照は ADSI、高度な LDAP 制御は Protocols、一括投入は ldifde/csvde を使い分ける',
    blocks: [{ type: 'matrix', labelWidth: 330, rowHeight: 110, columns: [{ title: '用途', icon: 'target' }, { title: '経路', icon: 'route' }, { title: '利点', icon: 'thumbs-up' }], rows: [
      { title: 'PowerShell\nActiveDirectory モジュール', cells: ['日常管理・自動化スクリプトの標準', 'ADWS（TCP 9389）', '型付きオブジェクト・ADCAP 専用操作'] },
      { title: 'ADSI\n（DirectorySearcher など）', cells: ['ADWS 非依存の読取・軽量スクリプト', 'LDAP / LDAPS（TCP 389 / 636）', 'RSAT 不要・ADWS 停止時も動作'] },
      { title: 'System.DirectoryServices.\nProtocols', cells: ['高スループット検索・拡張制御・非同期', 'LDAP / LDAPS（LdapConnection）', '明示バインド・VLV／DirSync 制御'] },
      { title: 'ldifde / csvde\n（一括入出力 CLI）', cells: ['RFC 2849 LDIF 一括変更・スキーマ投入', 'LDAP / LDAPS（TCP 389 / 636）', 'csvde は追加専用、ldifde は変更削除対応'] }] }],
    footer: '用途に応じた管理インターフェイスと API の使い分け' },

  { id: '19-management-interfaces-adws-07', title: '書き込み直後の読み取りで-Server を固定すべき理由', message: '複数 DC 環境で-Server を固定しないと、複製前に別 DC へ読み取りが飛んで失敗する',
    blocks: [{ type: 'compare', panels: [
      { title: '-Server 未指定\n（書き込みと読み取りが別 DC に分散）', flow: [
        { title: '自動化スクリプト', detail: 'New-ADUser 実行後に\n直ちに対象を参照・更新', icon: 'terminal', label: '作成' },
        { title: '書き込み先 DC01', detail: 'オブジェクトを作成\n（複製前は DC02 に未反映）', icon: S, label: '複製遅延' },
        { title: '読み取り先 DC02', detail: '複製未到達のため\n未検出エラーで失敗', icon: 'circle-x', tone: 'ng' }] },
      { title: '-Server dc01 固定\n（同一 DC で書き込みと読み取りを実行）', flow: [
        { title: '自動化スクリプト', detail: '$dc = "dc01"\n全コマンドへ -Server $dc', icon: 'terminal', label: '書込・読取' },
        { title: '固定した DC01', detail: '作成・属性変更・参照を\n同じ DC で連続実行', icon: S, label: '即時整合' },
        { title: '一貫した結果', detail: '複製待ちなしで直後の\n読み取り・後続変更が成功', icon: 'circle-check', tone: 'ok' }] }] }] },

  { id: '19-management-interfaces-adws-08', title: 'TCP 9389上の ADWS プロトコルスタック', message: '9389の上で MC-NMF と MS-NNS がフレーミングと暗号化を行い、SOAP 1.2で MS-WSDS などを運ぶ',
    blocks: [{ type: 'bands', rows: [
      { title: 'アプリケーション層', note: 'ディレクトリ操作・管理操作', items: [{ name: '[MS-WSDS] WS-Transfer／WS-Enumeration', detail: '＋ [MS-ADDM] 拡張データモデル', icon: 'file-cog' }, { name: '[MS-ADCAP] Custom Action', detail: 'FSMO 移動・パスワード・グループ展開', icon: 'wrench' }] },
      { title: 'メッセージ層', note: 'SOAP エンベロープとアドレッシング', items: [{ name: 'SOAP 1.2 ＋ WS-Addressing', detail: '.NET Binary Format：XML Dictionary による\nバイナリ XML 符号化', icon: 'mail' }] },
      { title: 'セキュリティ・フレーミング層', note: '認証・暗号化・ストリーム分割', items: [{ name: '[MS-NNS] .NET NegotiateStream', detail: 'Kerberos／NTLM 暗号化', icon: 'lock' }, { name: '[MC-NMF] .NET Message Framing', detail: 'フレーミング・ストリーム分割', icon: 'layers' }] },
      { title: 'トランスポート層', note: '', items: [{ name: 'TCP ポート 9389', detail: 'net.tcp://dc01.ad.example.com:9389/\nActiveDirectoryWebServices/...', icon: 'plug' }] }] }],
    footer: 'ADWS（TCP 9389）のプロトコル スタック（Open Specifications）' },

  { id: '19-management-interfaces-adws-09', title: 'ADWS 構成上限と Default Query Policy の二層制限', message: 'ADWS の exe.config の上限と、DC の lDAPAdminLimits による上限の二層で制限される',
    blocks: [{ type: 'topology', groups: [
      { id: 'greq', title: '要求', icon: 'send', nodes: [{ id: 'req', title: '管理要求', detail: '検索・列挙・\nグループ取得', icon: 'send' }] },
      { id: 'gl1', title: '第1層：ADWS 構成上限', icon: 'gauge', nodes: [
        { id: 'a1', title: '同時実行・接続数', detail: 'MaxConcurrentCalls: 32\nMaxConcurrentSessions: 500\nMaxConnectionsPerUser: 5', icon: 'users' },
        { id: 'a2', title: 'タイムアウト・列挙枠', detail: 'OperationTimeout: 2分\nMaxPullTimeout: 2分\nMaxEnumCtxsTotal: 100', icon: 'clock' },
        { id: 'a3', title: 'グループ展開上限', detail: 'MaxGroupOrMemberEntries\n既定値: 5000\n（明示追加で変更）', icon: 'users-round' }] },
      { id: 'gl2', title: '第2層：DC の\nDefault Query Policy', icon: S, nodes: [
        { id: 'b1', title: 'ページ・範囲取得上限', detail: 'MaxPageSize: 1000\nMaxValRange: 1500\nページング／範囲取得で分割', icon: 'list' },
        { id: 'b2', title: '実行時間・接続数', detail: 'MaxQueryDuration: 120秒\nMaxConnections: 5000', icon: 'timer' },
        { id: 'b3', title: '一時テーブル上限', detail: 'MaxTempTableSize: 10000\n超えると全体を順に走査', icon: 'table' }] }
    ], links: [{ from: 'req', to: 'a2' }, { from: 'a2', to: 'b2', label: 'LDAP' }] }] },

  { id: '19-management-interfaces-adws-10', title: 'ADWS の偽装とセキュリティ監査ログへの記録', message: 'ADWS は LocalSystem で動きつつ呼び出し元を偽装するので、4662・5136には管理者名が記録される',
    blocks: [{ type: 'topology', groups: [
      { id: 'g1', title: '呼び出し元', icon: 'user', nodes: [{ id: 'ad', title: '管理者（srv01）', detail: 'Kerberos 認証で\nTCP 9389 へ接続', icon: 'user' }] },
      { id: 'g2', title: 'ADWS と DC', icon: 'server-cog', nodes: [{ id: 'ws', title: 'ADWS サービス', detail: 'LocalSystem で稼働\n呼び出し元を偽装', icon: 'server-cog' }, { id: 'ds', title: 'DC（NTDS / SAM）', detail: '偽装した権限で\nDACL・SACL 判定', icon: 'database' }] },
      { id: 'gl', title: '記録されるログ', icon: 'scroll-text', nodes: [{ id: 'l1', title: 'Security ログ', detail: '4662・5136 の\nSubject は管理者', icon: 'scroll-text', tone: 'ok' }, { id: 'l2', title: 'ADWS ログ', detail: '1000・1100・1200\n1202（再試行）\n1400（証明書なし）', icon: 'scroll-text' }] }
    ], links: [{ from: 'ad', to: 'ws' }, { from: 'ws', to: 'ds', label: '偽装' }, { from: 'ds', to: 'l1' }, { from: 'ds', to: 'l2', dash: true }] }] },

  { id: '19-management-interfaces-adws-11', title: '第4部の手順で使う構成', message: 'メンバーサーバー srv01から2台の DC へ TCP 9389と TCP 389で接続し、ADWS と LDAP の動作を比べる',
    blocks: [{ type: 'topology', groups: [
      { id: 'gsrv', title: 'ad.example.com：発信元', icon: 'monitor', nodes: [{ id: 'srv', title: 'メンバー サーバー（srv01）', detail: 'RSAT・ActiveDirectory\n[ADSI]・Get-NetTCPConnection\n管理要求の発信元', icon: S }] },
      { id: 'gdc', title: 'ad.example.com：ドメイン コントローラー', icon: S, nodes: [
        { id: 'dc1', title: 'ドメイン コントローラー（dc01）', detail: 'ADWS（9389）・exe.config\nLDAP（389／636）\nDefault Query Policy 参照先', icon: S },
        { id: 'dc2', title: '第2 DC（dc02）', detail: 'ADWS（TCP 9389）\n接続プール・別 DC セッション\n比較対象', icon: S }] }
    ], links: [{ from: 'srv', to: 'dc1', label: '9389 / 389' }, { from: 'srv', to: 'dc2', label: 'TCP 9389', dash: true }] }],
    footer: 'ドメイン ad.example.com の構成' },

  { id: '19-management-interfaces-adws-12', title: 'TCP 9389遮断時の管理ツール別挙動比較（ON／OFF）', message: '9389を遮断すると、PowerShell の AD コマンドレットだけが失敗し、[ADSI]と nltest は成功し続ける',
    blocks: [{ type: 'matrix', labelWidth: 330, rowHeight: 100, columns: [{ title: '状態 A：TCP 9389 許可（通常時）', icon: 'circle-check' }, { title: '状態 B：TCP 9389 遮断 または ADWS 停止', icon: 'ban' }], rows: [
      { title: 'Get-ADDomain -Server dc01', cells: [{ title: 'TCP 9389 で Established', detail: 'ドメイン情報を正常取得' }, { title: 'ADWS へ到達できず失敗', detail: '（ADServerDownException）', tone: 'ng' }] },
      { title: '[ADSI]"LDAP://dc01/RootDSE"', cells: [{ title: 'TCP 389 で直接応答', detail: 'NamingContext 等を正常取得' }, { title: 'TCP 389 経由のため成功', detail: '（ディレクトリ本体は正常）', tone: 'ok' }] },
      { title: 'nltest /dsgetdc', cells: [{ title: 'ad.example.com の DC を検出', detail: 'DNS と LDAP ping で応答' }, { title: 'DNS／UDP 389 経路のため成功', detail: '（DC Locator は 9389 を使わない）', tone: 'ok' }] }] }] },

  { id: '19-management-interfaces-adws-13', title: 'AD 管理インターフェイスと ADWS 切り分けの全体マップ', message: '経路確認、サービスと接続先、上限と検索、権限と監査ログの4段階で障害を切り分ける',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '経路の切り分け', detail: '9389（ADWS）と\n389（LDAP）と\nRPC を疎通確認' },
      { title: 'サービスと DC', detail: 'ADWS サービス状態\nADWS イベントログ\n-Server の固定' },
      { title: '上限と検索', detail: 'exe.config 上限と\nlDAPAdminLimits\n-Filter 最適化' },
      { title: '権限と監査', detail: '偽装された権限\nDACL・SACL 判定\n4662・5136 の確認' }] }],
    footer: '管理ツール障害・遅延の 4段階切り分けマップ' }
];
