// 第21章 AD LDS の図（svgfig の型による定義）。中身は diagrams/src/21-ad-lds.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '21-ad-lds-05', title: '接続からデータの読み書きまでの道筋', message: '要求は発見、認証、認可、処理と保存の順に進み、AD DS や別のインスタンスともつながる',
    blocks: [{ type: 'topology', groups: [
      { id: 'ga', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'app', title: 'アプリケーション', detail: 'LDAP クライアント', icon: 'monitor' }] },
      { id: 'gi', title: 'AD LDS のインスタンス', icon: 'database', nodes: [
        { id: 's1', title: '接続先を見つける', detail: 'rootDSE・リフェラル・SCP' },
        { id: 's2', title: '認証する', detail: 'AD LDS・Windows・bind proxy' },
        { id: 's3', title: '認可する', detail: 'セキュリティ コンテキストと ACL' },
        { id: 's4', title: '処理して保存する', detail: 'DSA・データベース層・ESE' }] },
      { id: 'gx', title: 'つながる相手', icon: 'network', nodes: [
        { id: 'ads', title: 'AD DS の DC', detail: 'SCP の置き場所\nWindows の認証', icon: S },
        { id: 'peer', title: '別のインスタンス', icon: 'database' }] }
    ], links: [
      { from: 'app', to: 's1', label: 'LDAP', n: '1' }, { from: 's1', to: 's2', label: '接続先が決まる', n: '2' },
      { from: 's2', to: 's3', label: '認証済みの主体', n: '3' }, { from: 's3', to: 's4', label: '許可された操作', n: '4' },
      { from: 's1', to: 'ads', label: 'SCP を公開' }, { from: 's2', to: 'ads', label: '認証の依頼', bi: true }, { from: 's4', to: 'peer', label: '複製', bi: true }] }] },

  { id: '21-ad-lds-06', title: 'AD DS の DC と AD LDS の違い', message: 'AD LDS はドメインを動かす仕組みを持たない、アプリケーション専用の LDAP ディレクトリ',
    blocks: [{ type: 'grid', groups: [
      { title: 'AD DS の DC にだけある', tone: 'weak', cols: 3, rowHeight: 92, items: [
        { name: 'ドメインのパーティション', icon: 'folder-tree' }, { name: 'グローバル カタログ', icon: 'globe' }, { name: 'Kerberos の KDC', icon: 'key-round' },
        { name: 'SYSVOL', icon: 'folder' }, { name: 'グループ ポリシーの配布', icon: 'file-text' }, { name: 'コンピューターのドメイン参加', icon: 'monitor' }] },
      { title: 'AD DS と AD LDS で共通', cols: 5, rowHeight: 104, items: [
        { name: 'DSA', detail: '要求を処理する', icon: 'cpu' }, { name: 'ESE', detail: 'データを保存する', icon: 'database' }, { name: 'スキーマ', detail: 'クラスと属性を定義', icon: 'file-text' },
        { name: '複製', detail: '変更を伝える', icon: 'refresh-cw' }, { name: 'ACL', detail: 'アクセスを制御する', icon: 'shield-check' }] },
      { title: 'AD LDS の特徴', tone: 'ok', cols: 4, rowHeight: 104, items: [
        { name: '独自のスキーマ', detail: 'AD DS とは別に作れる', icon: 'file-text' }, { name: '独自の DN', detail: 'DNS 名と関係なく付ける', icon: 'folder-tree' },
        { name: '構成セット', detail: 'スキーマと構成を共有する', icon: 'layers' }, { name: '複数のインスタンス', detail: '1台のサーバーに置ける', icon: S }] }
    ] }] },

  { id: '21-ad-lds-01', title: 'AD LDS の構成セットとレプリカ', message: '同じ構成セットのインスタンスは構成とスキーマを複製し、パーティションはレプリカの間だけで複製する',
    blocks: [{ type: 'topology', groups: [
      { id: 'sa', title: 'サーバー A', icon: S, nodes: [
        { id: 'a1c', title: '構成とスキーマ', detail: '構成セット X のインスタンス' }, { id: 'a1d', title: 'アプリケーション パーティション', detail: '構成セット X のインスタンス' },
        { id: 'a2c', title: '構成とスキーマ', detail: '構成セット Y のインスタンス' }, { id: 'a2d', title: 'アプリケーション パーティション', detail: '構成セット Y のインスタンス' }] },
      { id: 'sb', title: 'サーバー B', icon: S, nodes: [
        { id: 'b1c', title: '構成とスキーマ', detail: '構成セット X のインスタンス' }, { id: 'b1d', title: 'アプリケーション パーティション', detail: '構成セット X のインスタンス' },
        { id: 'b2c', title: '構成とスキーマ', detail: '構成セット Y のインスタンス' }, { id: 'b2d', title: 'アプリケーション パーティションなし', detail: '構成セット Y のインスタンス', tone: 'warn' }] }
    ], links: [{ from: 'a1c', to: 'b1c', label: '複製', bi: true }, { from: 'a1d', to: 'b1d', label: '複製', bi: true }, { from: 'a2c', to: 'b2c', label: '複製', bi: true }] }],
    footer: '同じサーバーにあっても、構成セットが違うインスタンスは自動では統合されない', footerStrong: true },

  { id: '21-ad-lds-07', title: '分ける単位と、それでも共有するもの', message: '分けたいものに合わせて単位を選ぶ。下の行ほど分かれるものが増え、共有するものが減る',
    blocks: [{ type: 'matrix', labelWidth: 300, rowHeight: 110, columns: [{ title: '分かれるもの' }, { title: 'それでも共有するもの' }],
      rows: [
        { title: 'OU と ACL', cells: ['管理の権限が分かれる', 'パーティション・スキーマ・ホスト'] },
        { title: 'アプリケーション パーティション', cells: ['データと ACL が分かれる', 'スキーマ・ホスト'] },
        { title: '構成セット', cells: ['スキーマが分かれる', { title: 'ホスト', detail: 'OS・ディスク・CPU・メモリー\nホストの管理者' }] },
        { title: 'ホスト（OS）', cells: ['ホストの管理者・サービス・秘密鍵まで分かれる', { title: 'ホストのリソースは共有しない', tone: 'ok' }] }
      ] }] },

  { id: '21-ad-lds-08', title: '1台のサーバーに置く複数のインスタンス', message: '2つのインスタンスはポート、サービス、データを別々に持ち、ホスト名とポートで選ぶ',
    blocks: [{ type: 'topology', groups: [
      { id: 'g1', title: '1台のサーバーの\nインスタンス Instance1', icon: S, nodes: [
        { id: 'i1p', title: 'ポート', detail: 'LDAP 389\nLDAPS 636' }, { id: 'i1s', title: 'サービス', detail: 'ADAM_Instance1\nプロセスも別' }, { id: 'i1d', title: 'データとログ', detail: '専用のフォルダー' }] },
      { id: 'gc', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント', detail: 'ホスト名と\nポートで指定', icon: 'monitor' }] },
      { id: 'g2', title: '1台のサーバーの\nインスタンス Instance2', icon: S, nodes: [
        { id: 'i2p', title: 'ポート', detail: 'LDAP 50000\nLDAPS 50001' }, { id: 'i2s', title: 'サービス', detail: 'ADAM_Instance2\nプロセスも別' }, { id: 'i2d', title: 'データとログ', detail: '専用のフォルダー' }] }
    ], links: [{ from: 'cl', to: 'i1p', label: '389' }, { from: 'cl', to: 'i2p', label: '50000' }] },
      { type: 'grid', groups: [{ title: 'すべてのインスタンスが共有するもの', cols: 4, rowHeight: 92, items: [{ name: 'プログラム', detail: 'dsamain.exe', icon: 'cpu' }, { name: 'OS・ディスク', detail: 'CPU・メモリー', icon: S }, { name: 'OS の更新', icon: 'refresh-cw' }, { name: 'ホストの管理者', icon: 'user-cog' }] }] }] },

  { id: '21-ad-lds-03', title: 'AD LDS インスタンス内の処理と保存', message: 'LDAP の要求は dsamain.exe の中で DSA、データベース層、ESE の順に進み、保存される',
    blocks: [{ type: 'topology', groups: [
      { id: 'gc', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント', detail: 'ポートを選んで接続', icon: 'monitor' }] },
      { id: 'proc', title: 'インスタンスごとの dsamain.exe', icon: 'cpu', nodes: [
        { id: 'dsa', title: 'DSA', detail: 'LDAP の要求を受け付け、\nスキーマと権限を検査する' },
        { id: 'dbl', title: 'データベース層', detail: 'オブジェクトと属性を\n行と列に対応付ける' },
        { id: 'ese', title: 'ESE', detail: 'トランザクションとログ\nページとインデックスを扱う' }] },
      { id: 'gs', title: '保存先', icon: 'database', nodes: [{ id: 'store', title: 'データベースとログ', detail: 'adamntds.dit・edb.log', icon: 'database' }] }
    ], links: [{ from: 'cl', to: 'dsa', label: 'LDAP', n: '1' }, { from: 'dsa', to: 'dbl', label: '検査済みの操作', n: '2' }, { from: 'dbl', to: 'ese', label: '行と列の操作', n: '3' }, { from: 'ese', to: 'store', label: '保存', n: '4' }] }],
    footer: 'AD DS の DC では、DSA は lsass.exe の中で動く' },

  { id: '21-ad-lds-09', title: 'インスタンスを指す名前と使う場面', message: 'サービス名、ホスト名とポート、DN、DSA GUID は役割が違い、目的に合う名前を使う',
    blocks: [{ type: 'matrix', labelWidth: 280, rowHeight: 104, columns: [{ title: '名前（例）' }, { title: '何を指し、何に使うか' }],
      rows: [
        { title: 'サービス名', cells: ['ADAM_Instance1', 'OS が起動と停止に使う名前'] },
        { title: 'ホスト名とポート', cells: ['（サーバーのホスト名）:50000', 'ネットワークで接続する宛先'] },
        { title: '構成パーティションの DN', cells: ['CN=Configuration,CN={BF964F64-…}', 'インスタンスが属する\n構成セットを表す'] },
        { title: 'アプリケーション パーティション', cells: ['DC=app,DC=example,DC=com', '検索のベース DN になる'] },
        { title: 'DSA GUID', cells: ['NTDS Settings の objectGUID\nホストのコンピューター GUID とは別', { title: '複製の相手が識別する名前', detail: 'SCP の名前にも使う\n作り直すと新しくなる' }] }
      ] }] },

  { id: '21-ad-lds-10', title: '復元後の USN の重なりと Invocation ID', message: '復元後の USN は重なるが、Invocation ID が新しければ相手は取り違えない',
    blocks: [{ type: 'lanes', lanes: [{ id: 'a', title: 'このインスタンス', icon: 'database' }, { id: 'b', title: '複製の相手', icon: 'database' }],
      steps: [
        { id: 'a0', lane: 'a', row: 0, title: '変更を重ねる', detail: 'USN が進み、変更を相手へ渡す' },
        { id: 'b0', lane: 'b', row: 0, title: '受け取った所を記録', detail: 'DSA GUID・Invocation ID・USN' },
        { id: 'a1', lane: 'a', row: 1, title: '復元', detail: 'データベースと USN が\nバックアップの時点に戻る' },
        { id: 'a2', lane: 'a', row: 2, title: '復元後の変更', detail: '戻った番号から USN が進み、\n以前に使った番号と重なる', tone: 'warn' },
        { id: 'b2', lane: 'b', row: 2, title: '世代を見分ける', detail: 'Invocation ID が新しければ、\n番号が重なっても取り違えない', tone: 'ok' }],
      links: [{ from: 'a0', to: 'b0', label: '複製', n: '1' }, { from: 'a0', to: 'a1' }, { from: 'a1', to: 'a2' }, { from: 'b0', to: 'b2' }, { from: 'a2', to: 'b2', label: '複製', n: '2' }] }] },

  { id: '21-ad-lds-11', title: '3種類のパーティションの役割', message: '構成とスキーマの変更は構成セット全体に及び、アプリケーション パーティションは一部の間だけ',
    blocks: [{ type: 'matrix', labelWidth: 170, rowHeight: 120, columns: [{ title: '構成パーティション' }, { title: 'スキーマパーティション' }, { title: 'アプリケーション パーティション' }],
      rows: [
        { title: '入るもの', cells: ['複製に参加するインスタンス\nサイト・サイト リンク・所在', 'クラスと属性の定義', '業務のデータ\nOU・ユーザー・グループなど'] },
        { title: '代表的な DN', cells: ['CN=Configuration,\nCN={構成セットの GUID}', 'CN=Schema,\nCN=Configuration,\nCN={構成セットの GUID}', 'DC=app,DC=example,DC=com\nO=Application,C=JP'] },
        { title: '変更の範囲', cells: ['構成セットの\nすべてのインスタンスに及ぶ', '構成セットの\nすべてのインスタンスに及ぶ', 'レプリカを置いた\nインスタンスの間だけ'] }
      ] }],
    footer: 'パーティションの所在は構成パーティションの crossRef が持つ。保持していないパーティションを検索すると、データの代わりにリフェラルが返る', footerStrong: true },

  { id: '21-ad-lds-12', title: '構成パーティションのコンテナー', message: 'ルートの下の主なコンテナーが、所在、サービス、パーティション、ロールを持つ',
    blocks: [{ type: 'topology', groups: [
      { id: 'gr', title: '構成パーティションのルート', icon: 'folder-tree', nodes: [{ id: 'cr', title: 'CN=Configuration,\nCN={GUID}', detail: 'GUID は構成セットの GUID\n（ドメイン名ではない）\n構成セットのすべての\nインスタンスが持つ' }] },
      { id: 'gc', title: '主なコンテナー', icon: 'folder', nodes: [{ id: 'c0', title: 'CN=Sites' }, { id: 'c1', title: 'CN=Services' }, { id: 'c2', title: 'CN=Partitions' }, { id: 'c3', title: 'CN=Roles' }] },
      { id: 'gd', title: 'それぞれが持つ情報', icon: 'database', nodes: [
        { id: 'd0', title: 'インスタンスの所在', detail: 'サーバー > NTDS Settings（DSA）' }, { id: 'd1', title: 'ディレクトリ サービスの設定', detail: 'LDAP の設定・SCP の公開の設定' },
        { id: 'd2', title: 'crossRef オブジェクト', detail: 'パーティションの名前とレプリカの所在' }, { id: 'd3', title: 'ロールのグループ', detail: 'Administrators・Readers\nUsers・Instances' }] }
    ], links: [{ from: 'cr', to: 'c0' }, { from: 'cr', to: 'c1' }, { from: 'cr', to: 'c2' }, { from: 'cr', to: 'c3' }, { from: 'c0', to: 'd0' }, { from: 'c1', to: 'd1' }, { from: 'c2', to: 'd2' }, { from: 'c3', to: 'd3' }] }],
    footer: 'そのほかのコンテナー：DirectoryUpdates・Extended-Rights・ForeignSecurityPrincipals・LostAndFoundConfig・NTDS Quotas' },

  { id: '21-ad-lds-13', title: 'unique インスタンスと replica の作成', message: 'unique は新しい構成セットを始め、replica は既存の構成セットに加わる',
    blocks: [{ type: 'matrix', labelWidth: 190, rowHeight: 112, columns: [{ title: 'unique インスタンス（新しい構成セット）', tone: 'acc' }, { title: 'replica（既存のインスタンスのレプリカ）' }],
      rows: [
        { title: '接続先', cells: [{ title: '接続しない', detail: '既存のインスタンスとは\n複製しない', tone: 'acc' }, { title: '既存のインスタンスに接続', detail: 'ホスト名・LDAP ポート\n構成セットの管理者の資格情報' }] },
        { title: '構成とスキーマ', cells: [{ title: '新しく作る', detail: '最初の構成とスキーマ', tone: 'acc' }, { title: '受け取る', detail: '既存の構成セットの\n構成とスキーマ' }] },
        { title: 'パーティション', cells: [{ title: '最初のパーティション', detail: '作るかどうかを選ぶ', tone: 'acc' }, { title: '複製するパーティション', detail: '選んだものだけ複製する\nチェックなしは複製しない' }] },
        { title: 'できるもの', cells: [{ title: '新しい構成セット', detail: 'このインスタンスが最初のメンバー', tone: 'acc' }, { title: '既存の構成セットに加わる', detail: '加わる操作によってだけ\n構成セットは広がる' }] }
      ] }] },

  { id: '21-ad-lds-14', title: 'rootDSE から読めること', message: 'ベース DN を空にした base 検索で rootDSE を読むと、インスタンスの情報がわかる',
    blocks: [{ type: 'topology', groups: [
      { id: 'gc', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント', icon: 'monitor' }] },
      { id: 'gr', title: 'rootDSE', icon: 'database', nodes: [{ id: 'rd', title: 'rootDSE', detail: 'ベース DN が空で範囲が base の\n検索で読む\n接続先のインスタンスが\nその場で返す情報\n複製されないので\nインスタンスごとに違う\n認証の前でも読める' }] },
      { id: 'gt', title: '読み取れること', icon: 'file-text', nodes: [
        { id: 'rc0', title: 'namingContexts', detail: '持っているパーティション\n（構成セット全体とは限らない）' },
        { id: 'rc1', title: 'supportedSASLMechanisms', detail: '使える SASL の方式と、\nsupportedControl の制御' },
        { id: 'rc2', title: 'supportedCapabilities', detail: '1.2.840.113556.1.4.1851 が\nAD LDS であることを示す' },
        { id: 'rc3', title: 'configurationNamingContext', detail: 'どの構成セットに属するか\nスキーマは schemaNamingContext' }] }
    ], links: [{ from: 'cl', to: 'rd', label: 'base 検索', n: '1' }, { from: 'rd', to: 'rc0' }, { from: 'rd', to: 'rc1' }, { from: 'rd', to: 'rc2' }, { from: 'rd', to: 'rc3' }] }] },

  { id: '21-ad-lds-15', title: 'リフェラルで別のインスタンスへ向かう流れ', message: 'レプリカを持たない2台目のサーバーはリフェラルで1台目のサーバーを案内し、クライアントが新しく接続する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'l', title: '2台目のサーバーのインスタンス', icon: 'database' }, { id: 'c', title: 'クライアント', icon: 'monitor' }, { id: 's', title: '1台目のサーバーのインスタンス', icon: 'database' }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: '検索する', detail: 'DC=app,DC=example,\nDC=com を Base で' },
        { id: 'l0', lane: 'l', row: 0, title: 'リフェラルを返す', detail: 'レプリカを持たない\nパーティションの案内' },
        { id: 'c1', lane: 'c', row: 1, title: 'リフェラル先へ接続する', detail: '1台目のサーバーの\n50100 へ\n新しく接続する' },
        { id: 'r1', lane: 's', row: 1, title: '検索に答える', detail: 'ルートのエントリー\n1件を返す', tone: 'ok' }],
      links: [{ from: 'c0', to: 'l0', label: '検索', n: '1', dy: -14 }, { from: 'l0', to: 'c0', label: 'リフェラル', n: '2', dy: 14 }, { from: 'c0', to: 'c1' },
        { from: 'c1', to: 'r1', label: '認証と検索', n: '3', dy: -14 }, { from: 'r1', to: 'c1', label: '結果', n: '4', dy: 14 }] }],
    footer: 'リフェラルは案内であり、リフェラル先の結果までは保証しない。リフェラル先でも認証の失敗や別のリフェラルが起こる。たどらない設定なら、データを返さずに終わる' },

  { id: '21-ad-lds-16', title: 'SCP でインスタンスの所在を探す流れ', message: 'クライアントは AD DS の SCP から接続先を知り、インスタンスへ直接接続する',
    blocks: [{ type: 'lanes', rowHeight: 150, lanes: [{ id: 'i', title: 'インスタンス', icon: 'database' }, { id: 's', title: 'AD DS（ドメインに参加したホストの\nコンピューター オブジェクトの下）', icon: S }, { id: 'c', title: 'クライアント', icon: 'monitor' }],
      steps: [
        { id: 'i0', lane: 'i', row: 0, title: 'インスタンス', detail: 'AD LDS サーバーのインスタンス\nLDAP 389・LDAPS 636' },
        { id: 's0', lane: 's', row: 0, title: 'SCP', detail: 'serviceConnectionPoint\nインスタンスごとに 1つ\n名前は CN={DSA GUID}' },
        { id: 'c1', lane: 'c', row: 1, title: 'SCP を探す', detail: 'AD DS を LDAP で検索する' },
        { id: 's1', lane: 's', row: 1, title: 'SCP の内容', detail: 'serviceBindingInformation：\nldap://ホスト名:ポート\nldaps://ホスト名:ポート\nkeywords：partition:DN・\ninstance:名前・site:サイト名・\nfsmo:schema など' },
        { id: 'c2', lane: 'c', row: 2, title: '接続先を使う', detail: 'SCP が案内した接続先へ\n直接つなぐ' },
        { id: 'i2', lane: 'i', row: 2, title: 'インスタンス', detail: 'LDAP 389・LDAPS 636', tone: 'ok' }],
      links: [{ from: 'i0', to: 's0', label: 'SCP を作成・更新', n: '1' }, { from: 'c1', to: 's1', label: 'LDAP で検索', n: '2', dy: -14 }, { from: 's1', to: 'c1', label: 'SCP の内容', n: '3', dy: 14 }, { from: 'c2', to: 'i2', label: 'LDAP・LDAPS で接続', n: '4' }] }],
    footer: 'SCP は所在の案内だけを持つ。データと認証は AD LDS か、選んだ認証源にある', footerStrong: true },

  { id: '21-ad-lds-02', title: 'AD LDS の認証源と認可', message: '資格情報を確かめる側は主体の種類で違うが、読めるかどうかは必ず AD LDS の ACL が判定する',
    blocks: [{ type: 'topology', groups: [
      { id: 'g1', title: '認証を受ける主体', icon: 'users', nodes: [
        { id: 'r0', title: 'AD LDS のユーザー', detail: 'パーティション内の\nオブジェクト' },
        { id: 'r1', title: 'Windows のユーザー', detail: 'ローカルまたは\nドメインのアカウント' },
        { id: 'r2', title: 'bind proxy', detail: 'SID を持つオブジェクト\nbind redirection で検証' }] },
      { id: 'g2', title: '資格情報を検証する側', icon: 'key-round', nodes: [
        { id: 'm0', title: 'AD LDS のインスタンス', detail: '保存されたパスワードで\n検証する' },
        { id: 'm1', title: 'Windows', detail: 'ドメインのユーザーは DC が\nローカルのユーザーは SAM が\n資格情報を検証する\nDC に届かないと認証できない' }] },
      { id: 'g3', title: '認可', icon: 'shield-check', nodes: [{ id: 'ac', title: 'AD LDS の認可', detail: 'セキュリティ コンテキストを\n組み立てて ACL と突き合わせ\n判定する' }] }
    ], links: [{ from: 'r0', to: 'm0', label: 'simple bind' }, { from: 'r1', to: 'm1', label: 'SASL' }, { from: 'r2', to: 'm1', label: '転送' }, { from: 'm0', to: 'ac', label: '認証済み' }, { from: 'm1', to: 'ac', label: '認証済み' }] }],
    footer: '認証に成功しても、読めるかどうかは別。AD LDS の ACL で判定する', footerStrong: true },

  { id: '21-ad-lds-17', title: 'bind proxy を通した bind の流れ', message: 'インスタンスは bind proxy のパスワードを確かめず、bind redirection で Windows に渡す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: 'monitor' }, { id: 'd', title: 'AD LDS のインスタンス', icon: 'database' }, { id: 'w', title: 'Windows（DC）', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'bind を送る', detail: 'bind proxy の DN と\nパスワード（TLS 上）' },
        { id: 'd0', lane: 'd', row: 0, title: 'bind proxy を探す', detail: 'SID を持ち、パスワード\nは持たない' },
        { id: 'd1', lane: 'd', row: 1, title: 'Windows に渡す', detail: 'bind redirection で\n検証を転送する' },
        { id: 'w1', lane: 'w', row: 1, title: '認証する', detail: '対応する Windows の\nユーザーとして検証' },
        { id: 'd2', lane: 'd', row: 2, title: '結果を返す', detail: 'コンテキストは Windows\nのログオンから始まる' },
        { id: 'c2', lane: 'c', row: 2, title: 'bind の結果', detail: '読めるかどうかは\nACL で決まる', tone: 'ok' }],
      links: [{ from: 'c0', to: 'd0', label: 'simple bind', n: '1' }, { from: 'd0', to: 'd1' }, { from: 'd1', to: 'w1', label: '転送', n: '2', dy: -14 }, { from: 'w1', to: 'd1', label: '結果', n: '3', dy: 14 }, { from: 'd1', to: 'd2' }, { from: 'd2', to: 'c2', label: 'bind の結果', n: '4' }, { from: 'c0', to: 'c2' }] }] },

  { id: '21-ad-lds-18', title: '構成セットの設定と、ホスト・インスタンスの設定', message: '複製でそろうのは構成セットの設定だけで、ほかはホストとインスタンスごとに決まる',
    blocks: [{ type: 'topology', groups: [
      { id: 'ha', title: 'ホスト A\nAD LDS のインスタンス', icon: S, nodes: [
        { id: 'hap', title: 'OS のポリシー', detail: 'パスワード ポリシー\n監査ポリシー' },
        { id: 'har', title: 'インスタンスの設定', detail: 'LDAPServerIntegrity\nTLS の証明書の秘密鍵' },
        { id: 'hac', title: '構成セットの設定', detail: 'msDS-Other-Settings\n（構成パーティションに保存）', tone: 'ok' }] },
      { id: 'hb', title: 'ホスト B\nAD LDS のインスタンス', icon: S, nodes: [
        { id: 'hbp', title: 'OS のポリシー', detail: 'パスワード ポリシー\n監査ポリシー' },
        { id: 'hbr', title: 'インスタンスの設定', detail: 'LDAPServerIntegrity\nTLS の証明書の秘密鍵' },
        { id: 'hbc', title: '構成セットの設定', detail: 'msDS-Other-Settings\n（構成パーティションに保存）', tone: 'ok' }] }
    ], links: [{ from: 'hap', to: 'hbp', label: '別々', dash: true }, { from: 'har', to: 'hbr', label: '別々', dash: true }, { from: 'hac', to: 'hbc', label: '複製', bi: true }] }],
    footer: '複製でそろうのは構成セットの設定だけ。ほかはホストとインスタンスごとに決まる', footerStrong: true },

  { id: '21-ad-lds-19', title: 'セキュリティ コンテキストの組み立て', message: 'SID の集まりを 3つの段階で作り、完成したコンテキストをオブジェクトの ACL と照合する',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '出発点の SID を決める', detail: 'AD LDS のユーザー：\nその objectSid だけから始める\nbind proxy・Windows のアカウント：\nWindows のログオンが返した\nコンテキストから始める' },
      { title: '決まった SID を加える', detail: 'AD LDS のユーザーか bind proxy で\nバインドした場合に\nAuthenticated Users・Everyone\nそのオブジェクトがあるパーティションと\n構成パーティションの Users' },
      { title: 'グループのメンバーシップを展開する', detail: 'AD LDS のグループのメンバーである SID には、\nそのグループの SID を加える\n加えた SID にも同じことを、\n加えるものがなくなるまで繰り返す' }] }],
    footer: '完成したセキュリティ コンテキスト（SID の集まり）を、オブジェクトの ACL と照合してアクセスを判定する', footerStrong: true },

  { id: '21-ad-lds-04', title: 'AD LDS のロールが置かれる範囲', message: '構成とアプリケーションの各パーティションに別の Roles があり、ACL の許可は別に確かめる',
    blocks: [{ type: 'topology', groups: [
      { id: 'gc', title: '構成パーティション', icon: 'folder-tree', nodes: [
        { id: 'c1', title: 'Administrators', detail: 'RID 519\n構成セット全体を管理' }, { id: 'c2', title: 'Readers', detail: 'RID 514' },
        { id: 'c3', title: 'Users', detail: 'RID 513' }, { id: 'c4', title: 'Instances', detail: 'RID 518\n複製に使う管理用' }] },
      { id: 'ga', title: 'アプリケーション パーティション', icon: 'folder-tree', nodes: [
        { id: 'a1', title: 'Administrators', detail: 'RID 512\nこのパーティションだけを管理' }, { id: 'a2', title: 'Readers', detail: 'RID 514\nルートの ACL で読み取りを許可' },
        { id: 'a3', title: 'Users', detail: 'RID 513\n認証すると自動でコンテキストに入る' }] },
      { id: 'gl', title: 'パーティションのルートの ACL', icon: 'shield-check', nodes: [{ id: 'acl', title: 'ルートの ACL', detail: 'Administrators に GenericAll\nReaders に GenericRead\n子のオブジェクトへ継承される' }] }
    ], links: [{ from: 'c1', to: 'a1', label: 'member' }, { from: 'a1', to: 'acl', label: '許可' }, { from: 'a2', to: 'acl', label: '許可' }] }],
    footer: '同じ名前のロールでも範囲が違う。メンバーであることと、ACL で許可されることは別に確かめる', footerStrong: true },

  { id: '21-ad-lds-20', title: 'AD LDS のユーザーの SID を書ける範囲', message: 'AD LDS のユーザーの SID は同じパーティションにだけ書け、別のパーティションには書けない',
    blocks: [{ type: 'matrix', labelWidth: 280, rowHeight: 100, columns: [{ title: '主体の内容' }, { title: 'パーティション A のセキュリティ記述子' }, { title: 'パーティション B のセキュリティ記述子' }],
      rows: [
        { title: 'AD LDS のユーザー', cells: ['パーティション A に作った\nバインドできるオブジェクト', { title: '書ける', tone: 'ok' }, { title: '書けない', tone: 'ng' }] },
        { title: 'Windows のユーザー', cells: ['foreignSecurityPrincipal が\nSID を表す', { title: '書ける', tone: 'ok' }, { title: '書ける', tone: 'ok' }] },
        { title: '構成パーティションの主体', cells: ['構成パーティションの\nセキュリティ プリンシパル', { title: '書ける', tone: 'ok' }, { title: '書ける', tone: 'ok' }] }
      ] }],
    footer: '複数のパーティションで同じ人に権限を与えるには、Windows のドメイン ユーザーを共通の認証源にするか、構成パーティションの主体を使う', footerStrong: true },

  { id: '21-ad-lds-21', title: '同じ属性の更新が競合したときの判定', message: '属性ごとの更新スタンプを順に比べ、バージョン、時刻、発生元の識別子の順に勝ちが決まる',
    blocks: [{ type: 'questions', questions: [['バージョンが違うか', 'hash'], ['発生元の時刻が違うか', 'clock']],
      yes: { title: '違った値の比較で勝ちが決まる', detail: 'バージョンが違えば、大きいほうが勝つ\n時刻が違えば、新しいほうが勝つ', note: '' },
      no: { title: '発生元の識別子の大きいほうが勝つ', detail: 'バージョンも時刻も同じとき', key: '比べる値', value: '発生元の識別子' } }],
    footer: '判定は属性ごと。同じオブジェクトでも違う属性が同時に更新されたら、両方が残る。どのインスタンスでも同じ規則で比べるので、同じ結果になる' },

  { id: '21-ad-lds-22', title: '接続オブジェクトと複製されるパーティション', message: '接続があっても、複製されるのは両方のインスタンスが持つパーティションだけ',
    blocks: [{ type: 'topology', groups: [
      { id: 'gs', title: '1台目のサーバーのインスタンス', icon: 'database', nodes: [
        { id: 'gs0', title: '接続オブジェクト', detail: 'fromServer：2台目のサーバー' }, { id: 'gs1', title: '構成パーティション' }, { id: 'gs2', title: 'スキーマパーティション' }, { id: 'gs3', title: 'アプリケーション パーティション' }] },
      { id: 'gl', title: '2台目のサーバーのインスタンス', icon: 'database', nodes: [
        { id: 'gl0', title: '接続オブジェクト', detail: 'fromServer：1台目のサーバー' }, { id: 'gl1', title: '構成パーティション' }, { id: 'gl2', title: 'スキーマパーティション' }, { id: 'gl3', title: 'アプリケーション パーティションなし', tone: 'warn' }] }
    ], links: [{ from: 'gs1', to: 'gl1', label: '複製', bi: true }, { from: 'gs2', to: 'gl2', label: '複製', bi: true }, { from: 'gs3', to: 'gl3', label: '対象外', dash: true }] }],
    footer: '接続オブジェクトがあっても、複製されるのは両方が持つパーティションだけ', footerStrong: true },

  { id: '21-ad-lds-23', title: '更新の直後に別のインスタンスから読む', message: 'A に書いた直後に B から読むと、複製が届くまでは古い値が返る',
    blocks: [{ type: 'timeline', phases: [{ title: '① A に書き込む', sub: 'クライアントが値を更新' }, { title: '② B から読む', sub: '古い値が返る' }, { title: '③ 複製が B に届く', sub: 'A の変更が B に反映' }, { title: '④ B から読む', sub: '新しい値が返る' }],
      rows: [
        { title: 'インスタンス A の値', icon: 'database', spans: [{ cols: 1, title: '新しい値', tone: 'ok' }, { cols: 1, title: '新しい値', tone: 'ok' }, { cols: 1, title: '新しい値', tone: 'ok' }, { cols: 1, title: '新しい値', tone: 'ok' }] },
        { title: 'インスタンス B の値', icon: 'database', spans: [{ cols: 1, title: '古い値', tone: 'warn' }, { cols: 1, title: '古い値', tone: 'warn' }, { cols: 1, title: '新しい値', tone: 'ok' }, { cols: 1, title: '新しい値', tone: 'ok' }] }
      ] }],
    footer: '直後の値が必要なら、読む先をアプリケーションの側で決めておく', footerStrong: true },

  { id: '21-ad-lds-24', title: '複数の LDAP 要求は 1つの処理にならない', message: '1回の LDAP 更新は 1つのトランザクションで、別々の要求は別々に反映される',
    blocks: [{ type: 'chains', rows: [
      { items: [{ title: '人物を作成する', detail: 'アプリケーションの要求' }, { title: '全部反映される', detail: 'ESE のトランザクション', tone: 'ok' }, { title: '人物ができる', detail: 'ディレクトリに残るもの', tone: 'ok' }], links: ['更新', '反映'] },
      { items: [{ title: 'グループに追加する', detail: 'アプリケーションの要求' }, { title: 'まったく反映されない', detail: 'ESE のトランザクション', tone: 'ng' }, { title: 'グループは変わらない', detail: 'ディレクトリに残るもの', tone: 'ng' }], links: ['更新', '反映'] },
      { items: [{ title: 'ロールを付与する', detail: 'アプリケーションの要求' }, { title: '実行されない', detail: 'ESE のトランザクション', tone: 'ng' }, { title: '付与されない', detail: 'ディレクトリに残るもの', tone: 'ng' }], links: ['更新', '反映'] }
    ] }],
    footer: '元に戻す処理（補償処理）はアプリケーションが用意する。2つ目で失敗すると、1つ目の結果だけが残る', footerStrong: true },

  { id: '21-ad-lds-25', title: 'Authoritative Restore の有無で変わる複製の扱い', message: '非 Authoritative は追いつき、Authoritative は戻した値をほかのレプリカへ広げる',
    blocks: [{ type: 'compare', panels: [
      { title: 'Non-Authoritative Restore', sub: '戻したレプリカが追いつく',
        flow: [{ title: '古い状態へ戻す', detail: 'バックアップのデータベースを\nレプリカに戻す', icon: 'database' }, { title: '変更を受け取る', detail: 'ほかの正常なレプリカから\nそれ以降の変更を受け取る', icon: 'refresh-cw' }, { title: '追いつく', detail: 'ほかのレプリカの新しい値で\n戻した値が上書きされる', icon: 'check', tone: 'ok' }] },
      { title: 'Authoritative Restore', sub: '戻した値を広げる',
        flow: [{ title: '古い状態へ戻す', detail: 'バックアップのデータベースを\nレプリカに戻す', icon: 'database' }, { title: 'メタデータを書き換える', detail: '戻したオブジェクトのバージョンなど\n複製のメタデータを書き換える', icon: 'file-text' }, { title: 'ほかのレプリカへ広がる', detail: 'ほかのレプリカの値より新しいとみなされ、\n戻した値が広がる', icon: 'check', tone: 'ok' }] }
    ] }],
    footer: '古いデータベースを戻しただけでは、戻した値は全体に行き渡らない', footerStrong: true },

  { id: '21-ad-lds-26', title: '削除されたはずのオブジェクトが残る流れ', message: '長く止まっていたレプリカが戻ると、削除されたはずのオブジェクトが残留する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'a', title: 'レプリカ A（動き続ける）', icon: 'database' }, { id: 'b', title: 'レプリカ B（長く止まる）', icon: 'database' }],
      steps: [
        { id: 'a0', lane: 'a', row: 0, title: 'オブジェクトを削除', detail: '削除の情報が\nほかのレプリカへ伝わる' },
        { id: 'b0', lane: 'b', row: 0, title: '止まっている', detail: '削除の情報を受け取らない' },
        { id: 'a1', lane: 'a', row: 1, title: '期間が過ぎる', detail: '削除の情報が\nガベージ コレクションで消える' },
        { id: 'b1', lane: 'b', row: 1, title: '止まったまま期間が過ぎる', detail: 'オブジェクトを持ったまま' },
        { id: 'a2', lane: 'a', row: 2, title: '削除の記録がない', detail: '削除したことを示す情報が\n残っていない' },
        { id: 'b2', lane: 'b', row: 2, title: '複製に戻る', detail: '削除されたはずの\nオブジェクトが残る', tone: 'ng' }],
      links: [{ from: 'a0', to: 'b0', label: '届かない', dash: true }, { from: 'a0', to: 'a1' }, { from: 'a1', to: 'a2' }, { from: 'b0', to: 'b1' }, { from: 'b1', to: 'b2' }] }] },

  { id: '21-ad-lds-27', title: 'アプリケーションが依存する 3つのもの', message: 'データ、接続先、認証のどれか 1つが欠けると、ほかの 2つがそろっていても止まる',
    blocks: [{ type: 'chains', right: { title: 'アプリケーションが\n動き続ける条件', detail: '3つのすべてが\nそろって使えること\nどれか 1つが欠けると、\n残りの 2つが\nそろっても止まる', icon: 'shield-check', tone: 'ok' }, rows: [
      { items: [{ title: 'データ：レプリカ', detail: '必要なパーティションを\n複数のインスタンスが持つ', icon: 'database' }, { title: 'データ：複製', detail: '正常にそろっている' }], links: [''], toRightLabel: '必要' },
      { items: [{ title: '接続先：見つける仕組み', detail: 'SCP・DNS・アプリの設定', icon: 'network' }, { title: '接続先：接続の条件', detail: 'TLS の証明書の名前・ポート' }], links: [''], toRightLabel: '必要' },
      { items: [{ title: '認証：AD LDS のユーザー', detail: '認証源はインスタンス', icon: 'user' }, { title: '認証：Windows・bind proxy', detail: '認証源は DC。届くこと' }], links: [''], toRightLabel: '必要' }
    ] }] },

  { id: '21-ad-lds-28', title: '通信の経路とポート', message: 'クライアントは選んだポートで接続し、インスタンスは AD DS やほかのインスタンスとも通信する',
    blocks: [{ type: 'topology', groups: [
      { id: 'gc', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント', icon: 'monitor' }] },
      { id: 'gi', title: 'AD LDS', icon: 'database', weight: 1.4, nodes: [
        { id: 'in', title: 'AD LDS のインスタンス', detail: 'LDAP：選んだ TCP ポート\nLDAPS：TLS 用の別ポート\n389・636 に決め打ちしない', icon: 'database' },
        { id: 'pr', title: 'ほかのインスタンス', icon: 'database' }] },
      { id: 'gx', title: 'AD DS', icon: S, nodes: [{ id: 'dc', title: 'AD DS の DC', detail: 'SCP の公開先と\nWindows の認証', icon: S }] }
    ], links: [{ from: 'cl', to: 'in', label: 'LDAP・LDAPS' }, { from: 'in', to: 'dc', label: 'LDAP（SCP の公開）', dy: -20 }, { from: 'in', to: 'dc', label: 'DNS・Kerberos など', dy: 20, bi: true }, { from: 'in', to: 'pr', label: 'RPC：135 と動的ポート', bi: true }] }],
    footer: 'LDAP のポートだけでは足りない。複製には RPC の経路が要る', footerStrong: true }
];
