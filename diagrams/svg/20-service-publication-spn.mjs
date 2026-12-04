// 第20章 サービスの公開とSPNの図（svgfig の型による定義）。中身は diagrams/src/20-service-publication-spn.mjs と同じ。
export const figures = [
  { id: '20-service-publication-spn-05', title: 'クライアントの4つの別々の通信', message: 'SCP の検索・名前解決・チケット要求・接続は、それぞれ別の相手と別のプロトコルで行う',
    blocks: [{ type: 'lanes', lanes: [{ id: 'xc', title: 'クライアント', icon: 'monitor' }, { id: 'xs', title: '接続先の相手', icon: 'network' }],
      steps: [
        { id: 'xc0', lane: 'xc', row: 0, title: 'SCP を検索', detail: 'keywords で公開情報を探す' }, { id: 'xs0', lane: 'xs', row: 0, title: 'AD DS', detail: 'LDAP：389／636\nGC：3268／3269', icon: 'database' },
        { id: 'xc1', lane: 'xc', row: 1, title: 'ホスト名を解決', detail: 'SCP の接続先をアドレスにする' }, { id: 'xs1', lane: 'xs', row: 1, title: 'DNS サーバー', detail: 'DNS：53', icon: 'globe' },
        { id: 'xc2', lane: 'xc', row: 2, title: 'チケットを要求', detail: 'SPN を組み立てて渡す' }, { id: 'xs2', lane: 'xs', row: 2, title: 'KDC（DC）', detail: 'Kerberos：88', icon: 'key-round' },
        { id: 'xc3', lane: 'xc', row: 3, title: 'サービスに接続', detail: 'チケットを提示する' }, { id: 'xs3', lane: 'xs', row: 3, title: 'サービス', detail: 'サービス独自のポート', icon: 'server' }],
      links: [{ from: 'xc0', to: 'xs0', label: 'LDAP', n: '1' }, { from: 'xc1', to: 'xs1', label: 'DNS', n: '2' }, { from: 'xc2', to: 'xs2', label: 'Kerberos', n: '3' }, { from: 'xc3', to: 'xs3', label: 'サービスのプロトコル', n: '4' }] }] },

  { id: '20-service-publication-spn-01', title: 'SCP と SPN が同じサービスにたどり着く経路', message: 'SCP で場所を知り、SPN で鍵を決める。アカウントとサービスの鍵が同じでなければならない',
    blocks: [{ type: 'topology', groups: [
      { id: 'ad', title: 'AD DS（DC）', icon: 'database', nodes: [{ id: 'scp', title: '公開オブジェクト', detail: 'SCP のホスト・ポート', icon: 'map-pin' }, { id: 'kdc', title: 'KDC', detail: 'SPN の所有者を検索', icon: 'key-round' }, { id: 'acc', title: 'サービスアカウント', detail: 'SPN と認証鍵を所有', icon: 'user-cog' }] },
      { id: 'cl', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント', detail: '公開情報から場所を取得する\nSPN を組み立てて\nチケットを要求し\nサービスへ提示する', icon: 'monitor' }] },
      { id: 'sv', title: 'サービス', icon: 'server', nodes: [{ id: 'svc', title: '実際のサービス', detail: '対応する鍵で処理', icon: 'server' }] }
    ], links: [{ from: 'scp', to: 'cl', label: '発見情報', dy: -14 }, { from: 'cl', to: 'kdc', label: 'チケット要求', dy: 14 }, { from: 'cl', to: 'svc', label: 'チケット提示' }, { from: 'acc', to: 'kdc', label: '鍵対応', dash: true }, { from: 'acc', to: 'svc', label: 'サービス資格情報', dash: true }] }] },

  { id: '20-service-publication-spn-06', title: 'SCP の属性と役割', message: 'AD DS は属性の使い方を決めず、値の意味はサービスとそのクライアントの仕様が決める',
    blocks: [{ type: 'matrix', labelWidth: 230, rowHeight: 96, columns: [{ title: '役割', icon: 'tag' }, { title: '値の内容', icon: 'file-text' }], rows: [
      { title: 'keywords', cells: [{ title: '検索の手掛かり', detail: 'GC に含まれる' }, '多値の文字列\nインデックスが付く'] },
      { title: 'serviceDNSName', cells: [{ title: '接続先の名前', detail: 'ホスト名、または SRV レコードの名前' }, 'DNS で解決する名前'] },
      { title: 'serviceDNSNameType', cells: [{ title: '名前の種類', detail: '' }, 'A：ホスト名\nSRV：SRV レコードの名前'] },
      { title: 'serviceClassName', cells: [{ title: 'クラス名', detail: 'サービスのクラス名' }, 'SPN の組み立てに使う方式もある'] },
      { title: 'serviceBindingInformation', cells: [{ title: '接続の情報', detail: '' }, 'ポート・URL・UNC・RPC バインディングなど\n値の意味はサービスが決める'] }] }],
    footer: 'serviceConnectionPoint オブジェクトは、AD にサービスの所在を公開する。属性の値の意味は、サービスとそのクライアントの仕様が決める' },

  { id: '20-service-publication-spn-07', title: 'SCP を置く場所と複製の範囲', message: 'SCP はホストの下か System のコンテナーの下に置く。構成パーティションには作らない',
    blocks: [{ type: 'topology', groups: [
      { id: 'g1', title: 'ホストの下（既定の場所）\nドメインパーティション：\n複製はそのドメインの DC', icon: 'folder-tree', nodes: [{ id: 'a1', title: 'OU', icon: 'folder' }, { id: 'a2', title: 'コンピューター', icon: 'monitor' }, { id: 'a3', title: 'SCP', detail: 'OU を移すと DN が変わる\nobjectGUID は変わらない', icon: 'map-pin' }] },
      { id: 'g2', title: 'System の下のコンテナー\nドメインパーティション：\n複製はそのドメインの DC', icon: 'folder-tree', nodes: [{ id: 'b1', title: 'System', icon: 'folder' }, { id: 'b2', title: 'サービス用コンテナー', icon: 'folder' }, { id: 'b3', title: 'SCP', detail: 'ホストに結び付かない\nサービスの公開情報', icon: 'map-pin' }] },
      { id: 'cp', title: '構成パーティション\nフォレスト', icon: 'globe', nodes: [{ id: 'x1', title: '作らない', detail: 'フォレストの全 DC に複製される\nだけで見つけやすさは変わらない', icon: 'ban', tone: 'ng' }, { id: 'x2', title: 'GC で見つかる', detail: 'どのドメインでも\nGC の検索で見つかる', icon: 'search', tone: 'ok' }] }
    ], links: [{ from: 'a1', to: 'a2', dash: true }, { from: 'a2', to: 'a3', dash: true }, { from: 'b1', to: 'b2', dash: true }, { from: 'b2', to: 'b3', dash: true }] }] },

  { id: '20-service-publication-spn-08', title: 'SCP の2段階の検索', message: 'GC で keywords から SCP の DN を見つけ、その DN で DC に接続し直して残りの属性を読む',
    blocks: [{ type: 'chains', rowHeight: 150, rows: [
      { items: [{ title: '1段階目：GC を検索', detail: 'keywords の一意の値で\nSCP を絞り込む', icon: 'search' }, { title: 'GC が返す情報', detail: 'SCP の DN と\nkeywords などの属性', icon: 'database' }, { title: '2段階目：DN で接続し直す', detail: 'GC で得た DN を使い\nSCP を直接読む', icon: 'link' }, { title: 'DC が返す情報', detail: 'serviceDNSName\nserviceDNSNameType\nserviceClassName など', icon: 'database' }], links: ['検索', 'DN を引き継ぐ', '読む'] }] }],
    footer: 'GC には SCP の属性の一部しかないので、DN で読み直す2段階になる' },

  { id: '20-service-publication-spn-03', title: '公開先を探す SCP とサービスを認証する SPN', message: '所在の検索とサービスの身元の確認は、別の相手との別のやり取りである',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ad', title: 'AD DS（DC）', icon: 'database' }, { id: 'cl', title: 'クライアント', icon: 'monitor' }, { id: 'kd', title: 'KDC（DC）', icon: 'key-round' }],
      steps: [
        { id: 'c0', lane: 'cl', row: 0, title: 'SCP を検索', detail: 'アプリケーションが\nLDAP で探す' }, { id: 'a0', lane: 'ad', row: 0, title: '公開情報を返す', detail: 'クラスと属性から\n接続情報を返す' },
        { id: 'c1', lane: 'cl', row: 1, title: 'SPN を指定', detail: '対象サービスの\nSPN でチケットを要求' }, { id: 'k1', lane: 'kd', row: 1, title: 'チケットを発行', detail: '登録先を確かめて\n発行する' }],
      links: [{ from: 'c0', to: 'a0', label: 'LDAP で検索', n: '1', dy: -14 }, { from: 'a0', to: 'c0', label: '公開情報', n: '2', dy: 14 }, { from: 'c1', to: 'k1', label: 'チケット要求', n: '3', dy: -14 }, { from: 'k1', to: 'c1', label: 'チケット', n: '4', dy: 14 }] }],
    footer: '所在とサービスの身元は別。どちらの情報も正しくても、接続先への通信やリソースへの許可は別に確認する' },

  { id: '20-service-publication-spn-09', title: 'SCP が書き換えられても認証で止まる', message: 'SCP の接続先が偽のサービスに書き換えられても、期待した SPN との認証に失敗すれば止まる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'atk', title: '書き込める者', icon: 'user-round-x' }, { id: 'scp', title: 'SCP', icon: 'map-pin' }, { id: 'cli', title: 'クライアント', icon: 'monitor' }, { id: 'fk', title: '偽のサービス', icon: 'server-off' }],
      steps: [
        { id: 'atk', lane: 'atk', row: 0, title: '書き込める者', detail: 'SCP への書き込み権限\nを持つ' }, { id: 'scp', lane: 'scp', row: 0, title: '書き換える', detail: '接続先の属性を\n偽のサービスにする' },
        { id: 'cr', lane: 'cli', row: 1, title: 'SCP を読む', detail: 'SCP の接続先に\n接続しようとする' }, { id: 'sr', lane: 'scp', row: 1, title: 'SCP の接続先', detail: '偽のサービスを\n指している' },
        { id: 'cc', lane: 'cli', row: 2, title: '接続する', detail: 'SCP の接続先へ' }, { id: 'fs', lane: 'fk', row: 2, title: '偽のサービス', detail: '期待した SPN の鍵を\n持たない' },
        { id: 'ck', lane: 'cli', row: 3, title: 'クライアントの確認', detail: '期待した SPN との\n相互認証\nTLS 証明書の名前' }, { id: 'fr', lane: 'fk', row: 3, title: '応答を返す', detail: 'サービスの応答' },
        { id: 'st', lane: 'cli', row: 4, title: '接続は止まる', detail: '偽の接続先とは\n認証が成立しない', icon: 'shield-check', tone: 'ok' }],
      links: [{ from: 'atk', to: 'scp', label: '書き換える', n: '1' }, { from: 'cr', to: 'sr', label: '読む', n: '2' }, { from: 'cc', to: 'fs', label: '接続する', n: '3' }, { from: 'fr', to: 'ck', label: 'サービスの応答', n: '4' }, { from: 'ck', to: 'st', label: '失敗', n: '5' }] }] },

  { id: '20-service-publication-spn-04', title: '接続情報を公開するオブジェクトのクラス', message: '5つのクラスは connectionPoint から派生し、公開対象と属性、配置先が異なる',
    blocks: [{ type: 'topology', groups: [
      { id: 'cur', title: '公開情報を表すクラス', icon: 'map-pin', nodes: [{ id: 'c0', title: 'serviceConnectionPoint', detail: 'サービスの接続情報', icon: 'server' }, { id: 'c1', title: 'printQueue', detail: 'プリンターの公開情報', icon: 'printer' }, { id: 'c2', title: 'volume', detail: '共有フォルダーの公開情報', icon: 'folder-open' }] },
      { id: 'bs', title: '基底クラス', icon: 'boxes', nodes: [{ id: 'base', title: 'connectionPoint', detail: '接続できるリソースを表す\nクラスの基底', icon: 'plug' }] },
      { id: 'old', title: '旧来の API 専用のクラス', icon: 'archive', nodes: [{ id: 'rpc', title: 'rpcEntry', detail: '旧来の API（RPC）\nSystem 配下の RpcServices', icon: 'network' }, { id: 'wsk', title: 'serviceInstance', detail: '旧来の API（Winsock）\nSystem 配下の WinsockServices', icon: 'network' }] }
    ], links: [{ from: 'base', to: 'c0', label: '派生', dash: true }, { from: 'base', to: 'c1', dash: true }, { from: 'base', to: 'c2', dash: true }, { from: 'base', to: 'rpc', label: '派生', dash: true }, { from: 'base', to: 'wsk', dash: true }] }],
    footer: 'スキーマでの派生と、公開場所は別。どのサービスが現在そのクラスを使うかは製品の資料で確かめる' },

  { id: '20-service-publication-spn-10', title: 'SPN の形式', message: 'SPN は serviceclass/host の形が基本で、:port と/servicename は省略できる',
    blocks: [{ type: 'grid', groups: [
      { title: '形式', cols: 1, rowHeight: 80, items: [{ name: 'serviceclass/host[:port][/servicename]', detail: '角かっこの部分は省略できる', icon: 'tag' }] },
      { title: '各部分の役割', cols: 4, rowHeight: 130, items: [{ name: 'serviceclass', detail: 'サービスの種類\n例：HTTP、MSSQLSvc', icon: 'layers' }, { name: 'host', detail: '認証の相手の名前\nクライアントが認証の\n相手として指定する名前', icon: 'server' }, { name: ':port（省略できる）', detail: 'ポート番号\n含めないサービスもある', icon: 'hash' }, { name: '/servicename（省略できる）', detail: '追加の要素\nインスタンスなどを\n区別するのに使う', icon: 'tags' }] },
      { title: '例', cols: 2, rowHeight: 90, items: [{ name: 'HTTP/app.ad.example.com', detail: 'serviceclass と host だけの例', icon: 'globe' }, { name: 'MSSQLSvc/db.ad.example.com:1433', detail: 'ポートを含む例', icon: 'database' }] }] }] },

  { id: '20-service-publication-spn-11', title: 'SPN・アカウント・鍵の対応と失敗', message: 'KDC は SPN を持つアカウントの鍵でチケットを作る。サービスが同じ鍵を持てば認証が成立する',
    blocks: [{ type: 'topology', groups: [
      { id: 'ok', title: '成立する対応', icon: 'circle-check', nodes: [{ id: 'spn', title: 'SPN', detail: 'HTTP/app.ad.example.com', icon: 'tag' }, { id: 'acct', title: 'サービスアカウント', detail: 'servicePrincipalName\n属性に SPN を持つ', icon: 'user-cog' }, { id: 'run', title: '実行中のサービス', detail: '資格情報の鍵で\nチケットを復号する', icon: 'server' }] },
      { id: 'ng', title: '失敗する場合', icon: 'triangle-alert', nodes: [{ id: 'x1', title: 'どこにもない', detail: 'SPN を持つアカウントがなく\nチケットを得られない', icon: 'circle-x', tone: 'ng' }, { id: 'x2', title: '複数のアカウントにある', detail: 'KDC は要求を拒否する\nKDC_ERR_PRINCIPAL_NOT_UNIQUE', icon: 'copy', tone: 'ng' }, { id: 'x3', title: '鍵が違う', detail: 'アカウントの鍵と違うと\nチケットを復号できず\n認証に失敗する', icon: 'key-round', tone: 'ng' }] }
    ], links: [{ from: 'spn', to: 'acct', label: 'KDC が検索' }, { from: 'acct', to: 'run', label: '同じ鍵', dash: true }, { from: 'spn', to: 'x1', tone: 'ng' }, { from: 'acct', to: 'x2', tone: 'ng' }, { from: 'run', to: 'x3', tone: 'ng' }] }],
    footer: 'KDC は SPN を持つアカウントを探し、そのアカウントの鍵でチケットを作る。\n1つのアカウントは複数の SPN を持てる。同じ SPN を複数のアカウントに登録してはならない' },

  { id: '20-service-publication-spn-12', title: 'HOST による代用と明示的な SPN', message: 'cifs・http・www は HOST で代用される。HTTP を別のアカウントに登録すると代用は働かない',
    blocks: [{ type: 'topology', groups: [
      { id: 'hl', title: 'HOST で代用される', icon: 'circle-check', nodes: [{ id: 'l1', title: 'クライアントの要求', detail: 'cifs/srv01・http/srv01\nwww/srv01', icon: 'monitor' }, { id: 'l2', title: 'sPNMappings', detail: 'cifs・http・www は HOST で代用される\nldap は代用されない', icon: 'shuffle' }, { id: 'l3', title: 'SRV01のコンピューターアカウント', detail: 'HOST/SRV01を持つ\nこの鍵でチケットを作る', icon: 'server', tone: 'ok' }] },
      { id: 'hr', title: 'HTTP の SPN を別のアカウントに\n登録した場合', icon: 'triangle-alert', nodes: [{ id: 'r1', title: 'クライアントの要求', detail: 'http/srv01', icon: 'monitor' }, { id: 'r2', title: 'svc-web アカウント', detail: 'HTTP/srv01を明示的に登録\nHOST の代用は働かない', icon: 'user-cog' }, { id: 'r3', title: 'SRV01で動くサービス', detail: 'コンピューターの鍵で動き\nチケットを復号できない', icon: 'server-off', tone: 'ng' }] }
    ], links: [{ from: 'l1', to: 'l2', label: 'チケットを要求' }, { from: 'l2', to: 'l3', label: 'HOST に読み替える' }, { from: 'r1', to: 'r2', label: 'チケットを要求' }, { from: 'r2', to: 'r3', label: 'svc-web の鍵で暗号化', tone: 'ng' }] }] },

  { id: '20-service-publication-spn-02', title: '複数の SPN と1つの所有者', message: '別名ごとの SPN を1つのサービスアカウントに登録し、複数のノードがその鍵で処理する',
    blocks: [{ type: 'topology', groups: [
      { id: 'nm', title: '複数の SPN', icon: 'tags', nodes: [{ id: 'nameA', title: 'SPN A', detail: 'HTTP/app.example.com', icon: 'tag' }, { id: 'nameB', title: 'SPN B', detail: 'HTTP/alias.example.com', icon: 'tag' }] },
      { id: 'ow', title: 'SPN の所有者', icon: 'user-cog', nodes: [{ id: 'owner', title: 'サービスアカウント', detail: 'SPN の所有者\n複数の SPN を持てる\n対応する鍵を持つ\nノードはこの鍵で\nチケットを処理する', icon: 'user-cog' }] },
      { id: 'nd', title: 'サービスのノード', icon: 'server', nodes: [{ id: 'n1', title: 'サービスノード1', detail: '製品の資格情報設計', icon: 'server' }, { id: 'n2', title: 'サービスノード2', detail: '製品の資格情報設計', icon: 'server' }] }
    ], links: [{ from: 'nameA', to: 'owner', label: '登録' }, { from: 'nameB', to: 'owner', label: '登録' }, { from: 'owner', to: 'n1', label: '対応する鍵' }, { from: 'owner', to: 'n2', label: '対応する鍵' }] }] },

  { id: '20-service-publication-spn-13', title: '複製可能サービスの SPN の付け方', message: 'ノードごとに別の SPN か、共通のアカウントに1つの SPN。同じ SPN を各ノードに登録すると重複になる',
    blocks: [{ type: 'topology', groups: [
      { id: 'z1', title: 'ホストごとに別の SPN', icon: 'git-branch', nodes: [{ id: 'z1s', title: 'ノードごとの SPN', detail: 'AppDirectory/node1…\nAppDirectory/node2…', icon: 'tags' }, { id: 'z1a', title: 'ノードのアカウント', detail: 'SPN を各ノードの\n実行アカウントに登録', icon: 'user-cog' }, { id: 'z1r', title: '成立する', detail: 'SPN の文字列が\nノードごとに異なる', icon: 'circle-check', tone: 'ok' }] },
      { id: 'z2', title: '共通のアカウントに1つの SPN', icon: 'users', nodes: [{ id: 'z2s', title: '1つの SPN', detail: 'HTTP/app.example.com', icon: 'tag' }, { id: 'z2a', title: '共通のアカウント', detail: 'この SPN を持つ\n全ノードが同じ鍵を使う', icon: 'user-cog' }, { id: 'z2r', title: '条件つきで成立', detail: '製品が共通の資格情報を\nサポートする場合', icon: 'circle-alert', tone: 'warn' }] },
      { id: 'z3', title: '同じ SPN を各ノードに登録', icon: 'copy', nodes: [{ id: 'z3s', title: '同じ SPN', detail: 'HTTP/app.example.com', icon: 'tag' }, { id: 'z3a', title: 'ノードのアカウント', detail: '各ノードのアカウントに\n同じ SPN を登録する', icon: 'user-cog' }, { id: 'z3r', title: '重複になる', detail: 'KDC がチケットを\n発行できない', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'z1s', to: 'z1a', label: '登録' }, { from: 'z1a', to: 'z1r', label: '結果' }, { from: 'z2s', to: 'z2a', label: '登録' }, { from: 'z2a', to: 'z2r', label: '結果' }, { from: 'z3s', to: 'z3a', label: '登録' }, { from: 'z3a', to: 'z3r', label: '結果' }] }] },

  { id: '20-service-publication-spn-14', title: 'アカウントの切替で同時には変わらないもの', message: 'A から B へ切り替えても、クライアントのチケットは有効期間が残る間 A の鍵のままである',
    blocks: [{ type: 'topology', groups: [
      { id: 'u1', title: '1 切替前', icon: 'flag', nodes: [{ id: 'u10', title: 'SPN の所有者', detail: 'アカウント A', icon: 'user-cog' }, { id: 'u11', title: 'サービスが持つ鍵', detail: 'A の鍵', icon: 'key-round' }, { id: 'u12', title: 'チケット', detail: 'クライアントが保持\nA の鍵で作られた', icon: 'ticket' }] },
      { id: 'u2', title: '2 A から B へ切り替えた直後', icon: 'triangle-alert', nodes: [{ id: 'u20', title: 'SPN の所有者', detail: 'アカウント B', icon: 'user-cog' }, { id: 'u21', title: 'サービスが持つ鍵', detail: 'B の鍵', icon: 'key-round' }, { id: 'u22', title: 'チケット', detail: 'クライアントが保持\nA の鍵で作られた', icon: 'ticket', tone: 'ng' }] },
      { id: 'u3', title: '3 チケットを取り直した後', icon: 'circle-check', nodes: [{ id: 'u30', title: 'SPN の所有者', detail: 'アカウント B', icon: 'user-cog' }, { id: 'u31', title: 'サービスが持つ鍵', detail: 'B の鍵', icon: 'key-round' }, { id: 'u32', title: 'チケット', detail: 'クライアントが取り直し\nB の鍵で作られた', icon: 'ticket', tone: 'ok' }] }
    ], links: [{ from: 'u10', to: 'u20' }, { from: 'u20', to: 'u30' }, { from: 'u11', to: 'u21' }, { from: 'u21', to: 'u31' }, { from: 'u12', to: 'u22' }, { from: 'u22', to: 'u32' }] }],
    footer: 'DC 間の属性の複製が終わるまでは、DC によって SPN の所有者が違うことがある' }
];

