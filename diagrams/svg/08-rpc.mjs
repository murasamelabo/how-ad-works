// 第8章 RPC の図（svgfig の型による定義）。中身は diagrams/src/08-rpc.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '08-rpc-03', title: 'RPC は複数のサービスが使う共通の土台', message: '複数のサービスが別々のインターフェイスで RPC を使い、RPC が 4種類のトランスポートで運ぶ',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'svc', title: 'RPC を使うサービス', icon: 'layers', nodes: [
        { id: 'drs', title: 'AD DS 複製', detail: 'MS-DRSR', icon: 'refresh-cw' },
        { id: 'nrp', title: 'Netlogon', detail: 'MS-NRPC', icon: 'lock-keyhole' },
        { id: 'dns', title: 'DNS 管理', detail: 'MS-DNSP', icon: 'globe' },
        { id: 'w32', title: '時刻サービス管理', detail: 'MS-W32T', icon: 'clock' }] },
      { id: 'rpcg', title: 'RPC', icon: 'cable', nodes: [
        { id: 'rpc', title: 'RPC', detail: 'IDL で定義する\nインターフェイス\n\nスタブ\n引数と結果の変換\n\nランタイム\nバインディング\n認証・送受信', icon: 'cable' }] },
      { id: 'trn', title: 'RPC が使うトランスポート', icon: 'network', nodes: [
        { id: 'tcp', title: 'TCP/IP', detail: 'EPM は135番\nサービスは別のポート', icon: 'network' },
        { id: 'np', title: '名前付きパイプ', detail: 'SMB の445番', icon: 'workflow' },
        { id: 'lrpc', title: 'ローカル RPC', detail: '同じコンピューター内', icon: 'monitor' },
        { id: 'http', title: 'HTTP', detail: '対応するサービスと\nプロキシが必要', icon: 'globe' }] }
    ], links: [{ from: 'drs', to: 'rpc' }, { from: 'nrp', to: 'rpc' }, { from: 'dns', to: 'rpc' }, { from: 'w32', to: 'rpc' }, { from: 'rpc', to: 'tcp' }, { from: 'rpc', to: 'np' }, { from: 'rpc', to: 'lrpc' }, { from: 'rpc', to: 'http' }] }] },

  { id: '08-rpc-01', title: 'RPC の探索と本体通信', message: 'EPM に動的ポートを問い合わせ、返されたポートへ改めて接続して呼び出す',
    blocks: [{ type: 'topology', gap: 480, groups: [
      { id: 'cl', title: 'RPC クライアント', icon: 'monitor', nodes: [
        { id: 'res', title: '接続先を探す', detail: 'インターフェイスの\nUUID とバージョンを指定', icon: 'search' },
        { id: 'cal', title: 'サービスを呼び出す', detail: '返されたポートへ別に接続', icon: 'phone-call' }] },
      { id: 'sv', title: 'RPC サーバー', icon: S, nodes: [
        { id: 'epm', title: 'エンドポイントマッパー', detail: '待ち受け先を案内する\nアプリケーションのデータは\n中継しない', icon: 'signpost' },
        { id: 'svc', title: 'RPC サービス', detail: '既定の動的 TCP ポート範囲\n49152–65535', icon: S }] }
    ], links: [{ from: 'res', to: 'epm', label: '1 照会（TCP 135）', dy: -14 }, { from: 'epm', to: 'res', label: '2 ポート番号を返す', dy: 14 }, { from: 'cal', to: 'svc', label: '3 呼び出し（動的ポート）', dy: -14 }, { from: 'svc', to: 'cal', label: '4 結果', dy: 14 }, { from: 'res', to: 'cal', label: 'ポートが判明' }, { from: 'svc', to: 'epm', label: 'ローカルで登録' }] }],
    footer: '番号は処理の順を表す。EPM はアプリケーションのデータを中継しない' },

  { id: '08-rpc-02', title: 'スタブとランタイムを通る RPC 呼び出し', message: 'スタブが引数と結果を NDR に変換し、ランタイムが呼び出しを運ぶ',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'cl', title: 'RPC クライアント', icon: 'monitor', nodes: [
        { id: 'app', title: 'アプリケーション', detail: '手続きとして呼ぶ', icon: 'monitor' },
        { id: 'cst', title: 'クライアントスタブ', detail: '引数を NDR へ変換', icon: 'file-code' },
        { id: 'crt', title: 'RPC ランタイム', detail: '呼び出しを送る', icon: 'cable' }] },
      { id: 'df', title: 'インターフェイス定義', icon: 'file-text', nodes: [
        { id: 'idl', title: 'IDL', detail: 'UUID・バージョン\nメソッド・引数の型', icon: 'file-text' }] },
      { id: 'sv', title: 'RPC サーバー', icon: S, nodes: [
        { id: 'prc', title: 'サービスの手続き', detail: '業務処理を実行', icon: S },
        { id: 'sst', title: 'サーバースタブ', detail: '受信した引数を復元', icon: 'file-code' },
        { id: 'srt', title: 'RPC ランタイム', detail: '呼び出しを受け取る', icon: 'cable' }] }
    ], links: [
      { from: 'idl', to: 'cst', dash: true }, { from: 'idl', to: 'sst', dash: true },
      { from: 'app', to: 'cst', label: '1', dx: -48 }, { from: 'cst', to: 'crt', label: '2', dx: -48 },
      { from: 'crt', to: 'srt', label: '3 引数を NDR で運ぶ', dy: -14 },
      { from: 'srt', to: 'sst', label: '4', dx: -48 }, { from: 'sst', to: 'prc', label: '5', dx: -48 },
      { from: 'prc', to: 'sst', label: '6', dx: 48 }, { from: 'sst', to: 'srt', label: '7', dx: 48 },
      { from: 'srt', to: 'crt', label: '8 結果を NDR で運ぶ', dy: 14 },
      { from: 'crt', to: 'cst', label: '9', dx: 48 }, { from: 'cst', to: 'app', label: '10', dx: 48 }] }],
    footer: '番号は処理の順（1〜5 が要求、6〜10 が応答）。業務上の処理を実行するのはサーバー側の手続きで、IDL は両方のスタブが従う契約である' },

  { id: '08-rpc-04', title: 'バインディングの文字列の読み方', message: 'バインディング文字列は、プロトコルシーケンス・ネットワークアドレス・エンドポイントの 3 要素',
    blocks: [{ type: 'matrix', labelWidth: 300, rowHeight: 130, columns: [{ title: '文字列の部分（TCP 上の DRS の例）' }, { title: '意味' }],
      rows: [
        { title: 'プロトコルシーケンス', cells: ['ncacn_ip_tcp', { title: 'トランスポートの種類', detail: 'ncacn_ip_tcp：TCP\nncacn_np：名前付きパイプ' }] },
        { title: 'ネットワークアドレス', cells: ['dc01.ad.example.com', { title: '呼び出す相手のコンピューター' }] },
        { title: 'エンドポイント', cells: ['[64174]', { title: '相手の中の具体的な接続先', detail: 'TCP ならポート番号\n名前付きパイプならパイプ名' }] }
      ] }],
    footer: 'バインディングを作れても、相手が応答するとは限らない。このほか、オブジェクト識別などがバインディングに関わる', footerStrong: true },

  { id: '08-rpc-05', title: '1つのインターフェイスと複数のエンドポイント', message: 'DRS インターフェイスの UUID は 1つで、EPM に 4つのエンドポイントが登録されている',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'ifc', title: 'インターフェイス', icon: 'cable', nodes: [
        { id: 'drs', title: 'DRS インターフェイス', detail: 'MS NT Directory\nDRS Interface\ne3514235-4b06-11d1-\nab04-00c04fc2dcd2\n\nUUID は1つ\nエンドポイントは4つ', icon: 'refresh-cw' }] },
      { id: 'epm', title: 'EPM に登録されたエントリ', icon: 'list-checks', nodes: [
        { id: 'n1', title: 'ncacn_np', detail: '名前付きパイプ lsass', icon: 'workflow' },
        { id: 'n2', title: 'ncacn_ip_tcp', detail: 'TCP のポート 64174', icon: 'network' },
        { id: 'n3', title: 'ncacn_http', detail: 'HTTP のポート 64175', icon: 'globe' },
        { id: 'n4', title: 'ncacn_np', detail: '名前付きパイプ 2f798022dfed7ace', icon: 'workflow' }] }
    ], links: [{ from: 'drs', to: 'n1' }, { from: 'drs', to: 'n2' }, { from: 'drs', to: 'n3' }, { from: 'drs', to: 'n4' }] }],
    footer: 'プロトコルシーケンスごとに到達先が並び、エンドポイントはポート番号またはパイプ名で表す' },

  { id: '08-rpc-06', title: 'RPC を運ぶトランスポートの種類', message: 'RPC のトランスポートは 4種類。AD DS 複製で重要なのは TCP/IP',
    blocks: [{ type: 'grid', groups: [
      { title: 'トランスポートとプロトコルシーケンス', cols: 4, rowHeight: 170, items: [
        { name: 'ローカル RPC', detail: 'ncalrpc\n同じコンピューター上の\n別プロセスへ届ける\n遠隔 RPC 用のポートは\n必須ではない', icon: 'monitor' },
        { name: 'TCP/IP', detail: 'ncacn_ip_tcp\nAD DS 複製で重要\nEPM の135番と\nサービスのポート', icon: 'network' },
        { name: '名前付きパイプ', detail: 'ncacn_np\nSMB の TCP 445が関係する\n条件は「ファイルとプリンター\nの共有」と同じ', icon: 'workflow' },
        { name: 'HTTP', detail: 'ncacn_http\n対応するサービスと\nプロキシ構成が必要', icon: 'globe' }] },
      { title: '確かめるときの注意', tone: 'weak', cols: 2, rowHeight: 110, items: [
        { name: '実際に使われる方式は\nEPM に登録された内容で確かめる', detail: 'EPM の一覧には\nインターフェイスごとに protocol sequence が並ぶ', icon: 'list-checks' },
        { name: 'ポート一覧にあっても\nすべての現行サービスが使うとは限らない', detail: 'HTTP、HTTPS、593番などの\n歴史的なポートも同じである', icon: 'circle-alert' }] }
    ] }] },

  { id: '08-rpc-07', title: 'RPC の認証レベル', message: '保護レベルは 6段階。完全性は改ざんを検出し、機密性は引数も暗号化する',
    blocks: [{ type: 'steps', numbered: false, steps: [
      { title: '認証なし', detail: '呼び出しを認証しない' },
      { title: '接続時の認証', detail: '接続を作るときに認証する' },
      { title: '呼び出しの認証', detail: 'CALL：\n呼び出しの始めに認証する' },
      { title: 'パケットに対する認証', detail: 'PKT：\n受け取ったデータが相手から\n来たことを確かめる' },
      { title: '完全性', detail: 'PKT_INTEGRITY：\n改ざんを検出する' },
      { title: '機密性', detail: 'PKT_PRIVACY：\n引数も暗号化する' }],
      responsesTitle: '指定より上のレベルが使われる例と必須のレベル',
      responses: [null, null,
        { title: '上のレベルになる', detail: 'ncacn の\n接続指向では\nCALL を指定しても\nPKT が使われる', tone: 'warn' },
        null, null,
        { title: 'DC 複製の必須レベル', detail: 'MS-DRSR が\nDC クライアントに\nPKT_PRIVACY を\n要求する', tone: 'ok' }] }],
    relabel: { '指定より上のレベルになる': '上のレベルになる' },
    footer: '右へ進むほど保護が増える' },

  { id: '08-rpc-08', title: 'RPC で動く処理と、RPC を使わない通信', message: '管理操作に RPC を使っても、通常の通信がすべて RPC になるわけではない',
    blocks: [{ type: 'grid', groups: [
      { title: 'RPC で動く処理（インターフェイスはそれぞれ別）', tone: 'ok', cols: 3, rowHeight: 100, items: [
        { name: 'AD DS 複製', detail: 'MS-DRSR\nNC の差分取得など', icon: 'refresh-cw' },
        { name: 'Netlogon', detail: 'MS-NRPC\nパススルー認証など', icon: 'lock-keyhole' },
        { name: '名前と SID の変換', detail: 'MS-LSAT', icon: 'arrow-left-right' },
        { name: 'アカウント管理', detail: 'SAM の RPC', icon: 'user-cog' },
        { name: 'DNS 管理', detail: 'MS-DNSP', icon: 'globe' },
        { name: '時刻サービス管理', detail: 'MS-W32T', icon: 'clock' }] },
      { title: 'RPC を使わない通信', tone: 'weak', cols: 3, rowHeight: 100, items: [
        { name: 'DNS の通常 QUERY', detail: 'DNS プロトコル', icon: 'search' },
        { name: '時刻同期', detail: 'NTP', icon: 'clock' },
        { name: 'AD の一般検索', detail: 'LDAP', icon: 'folder-search' }] }
    ],
    }],
    footer: '「AD が必要」とひとまとめにしない：Kerberos の認証、DNS による相手探索、\nDRSR の複製、管理権限の照会は別の接点で、失敗のしかたも違う', footerStrong: true },

  { id: '08-rpc-09', title: 'ファイアウォールで許可するポートの選び方', message: '許可の選び方は 4 通りで、固定ポートは AD DS と Netlogon で別々に設定する',
    blocks: [{ type: 'grid', groups: [
      { title: '許可するポートの選び方', cols: 4, rowHeight: 170, items: [
        { name: '135番だけ', detail: '呼び出しは失敗する\nEPM には届くが\nサービスのポートへ\n接続できない', icon: 'circle-x' },
        { name: '135番と動的範囲すべて', detail: '呼び出しは成立する\n通信の必要がない相手にも\nサービスを公開する', icon: 'door-open' },
        { name: '135番と固定ポート', detail: '範囲を絞れる\nAD DS と Netlogon は\n別々に設定する\n番号の競合に注意', icon: 'pin' },
        { name: '135番と狭めた動的範囲', detail: '範囲を絞れる\n小さすぎると枯渇する\n少なくとも100個は開ける', icon: 'sliders-horizontal' }] },
      { title: '固定ポートを設定するレジストリ値', cols: 3, rowHeight: 150, items: [
        { name: 'AD DS', detail: 'TCP/IP Port\n（NTDS\\Parameters）\nコンピューターの\n再起動で有効', icon: 'database' },
        { name: 'Netlogon', detail: 'DCTcpipPort\n（Netlogon\\Parameters）\nNetlogon サービスの\n再起動で有効', icon: 'lock-keyhole' },
        { name: 'DFSR', detail: 'AD DS や Netlogon とは\n別の設定', icon: 'folder-tree' }] }
    ] }] },

  { id: '08-rpc-10', title: 'RPC の呼び出しが止まる段階と症状', message: '呼び出しは 6段階を順に通り、止まった段階ごとに症状が違う',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '相手名と IP', detail: '名前解決は正しいか' },
      { title: 'EPM への到達', detail: 'TCP 135に届くか' },
      { title: 'エンドポイント解決', detail: '目的の UUID が\n登録されているか' },
      { title: 'サービスへの接続', detail: '返されたポートへ\n接続できるか' },
      { title: 'バインド', detail: 'UUID・バージョン\n転送構文' },
      { title: '認証・認可と処理', detail: '権限とメソッドの結果' }],
      responsesTitle: '止まると、次の症状になる',
      responses: [
        { title: '別のコンピューターに\n接続する', detail: '例：EPM で1753\nKerberos で-2146893022' },
        { title: '135番に届かない', detail: 'TCP の接続そのものが\n成立しない' },
        { title: '135番には届くが、\n目的の UUID がない', detail: 'エラー1753（サービスの\n停止や登録の失敗など）' },
        { title: 'ポートへ接続できない', detail: '例：クライアント自身の\nFW が送信を止めると\nstatus 5' },
        { title: 'バインドが成立しない', detail: 'インターフェイスの契約が\n相手と合わない' },
        { title: '拒否される、または\n業務上の失敗', detail: '例：権限の不足で\nstatus 8453' }] }],
    footer: 'エラー番号だけでは段階を決められず、どの呼び出しまで進んだかを合わせて読む' },

  { id: '08-rpc-11', title: '動的ポートの遮断と権限の不足の違い', message: '遮断では DsBindWithCred が status 5、権限不足では DsReplicaGetInfo が 8453 で止まる',
    blocks: [{ type: 'matrix', labelWidth: 200, rowHeight: 130, columns: [
      { title: '基準：遮断も権限不足もない', icon: 'circle-check', tone: 'ok' }, { title: '動的ポートを遮断', icon: 'ban', tone: 'ng' }, { title: '標準ユーザーで実行', icon: 'user', tone: 'warn' }],
      rows: [
        { title: '進んだ範囲', cells: [
          { title: 'INBOUND NEIGHBORS まで', detail: 'エラーなしで表示' },
          { title: '135番には届く', detail: '動的ポート（64174）\nには届かない' },
          { title: 'INBOUND NEIGHBORS まで', detail: 'RPC の接続と認証は通る' }] },
        { title: '止まった呼び出し', cells: [
          { title: 'なし', detail: 'DsBindWithCred も\nDsReplicaGetInfo も成功' },
          { title: 'DsBindWithCred', tone: 'ng' },
          { title: 'DsReplicaGetInfo', tone: 'warn' }] },
        { title: 'エラー', cells: [
          { title: 'なし' },
          { title: 'status 5（Access is denied）', detail: '原因はクライアント自身の遮断', tone: 'ng' },
          { title: 'status 8453', detail: 'AD DS の権限の確認で拒否', tone: 'warn' }] }
      ] }],
    footer: '同じ repadmin /showrepl を 3つの状態で実行した結果の比較' }
];
