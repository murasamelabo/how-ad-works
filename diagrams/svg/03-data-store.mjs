// 第3章 データストアの図（svgfig の型による定義）。中身は diagrams/src/03-data-store.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '03-data-store-07', title: '整合が及ぶ範囲：DC の中と DC の間', message: 'コミットは受けた DC のログへの記録で、別の DC へは複製が後から変更を届ける',
    blocks: [
      { type: 'topology', groups: [
        { id: 'c', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント', detail: '書き込みを要求', icon: 'monitor' }] },
        { id: 'da', title: 'DC-A（要求を受けた DC）', icon: S, nodes: [{ id: 'dsaA', title: 'DSA', detail: '要求を検査して\nESE へ渡す' }, { id: 'eseA', title: 'ESE', detail: 'ログに記録して\nコミットする' }] },
        { id: 'db', title: 'DC-B（複製を受け取る DC）', icon: S, nodes: [{ id: 'dsaB', title: 'DSA', detail: '受け取った変更を\n検査する' }, { id: 'eseB', title: 'ESE', detail: 'ログに記録して\nコミットする' }] }
      ], links: [{ from: 'cl', to: 'dsaA', label: 'LDAP' }, { from: 'dsaA', to: 'eseA' }, { from: 'eseA', to: 'dsaB', label: '複製' }, { from: 'dsaB', to: 'eseB' }] },
      { type: 'grid', groups: [{ title: 'DC の間の整合：複製が別の時点に変更を届ける', cols: 2, rowHeight: 110, items: [
        { name: '一台の DC の中の整合', detail: '変更がその DC のログに記録されて確定する\n崩れたとき：ログによる回復、バックアップからの復元を考える', icon: S },
        { name: 'DC の間の整合', detail: '変更は別の時点に別の DC へ複製で届く\n崩れたとき：複製の状態とメタデータを調べる', icon: 'refresh-cw' }] }] }
    ], footer: 'どちらの故障も「DC によって見えるデータが違う」という同じ症状になりやすい' },

  { id: '03-data-store-01', title: 'DC の境界と DSA・データベース層・ESE の分担', message: 'LDAP も複製も DSA が受け付け、ESE が先にログ、後から ntds.dit へ書く',
    blocks: [{ type: 'topology', groups: [
      { id: 'o', title: 'DC の外', icon: 'network', nodes: [{ id: 'cl', title: 'クライアント', detail: '検索・更新', icon: 'monitor' }, { id: 'peer', title: '別の DC', detail: '複製の相手', icon: S }] },
      { id: 'ls', title: 'Lsass.exe（1つのプロセス）', icon: S, nodes: [
        { id: 'dsa', title: 'DSA', detail: '識別\nスキーマの検証\nアクセス制御\n複製\nリフェラル\n能力の公開' },
        { id: 'dbl', title: 'データベース層', detail: 'オブジェクトを\nレコードに\n対応づける' },
        { id: 'ese', title: 'ESE', detail: '表・列・インデックス\nB+ツリー\nトランザクション\nキャッシュ\nクラッシュ回復' }] },
      { id: 'fl', title: 'ディスク上のファイル', icon: 'hard-drive', nodes: [{ id: 'log', title: 'ログ', detail: '変更を先に記録', icon: 'scroll-text' }, { id: 'dit', title: 'ntds.dit', detail: 'ページは\n後から書き出す', icon: 'database' }] }
    ], links: [{ from: 'cl', to: 'dsa', label: 'LDAP' }, { from: 'peer', to: 'dsa', label: 'RPC' }, { from: 'dsa', to: 'dbl' }, { from: 'dbl', to: 'ese' }, { from: 'ese', to: 'log', label: '先に記録', n: '1' }, { from: 'ese', to: 'dit', label: '後から書く', n: '2' }] }],
    footer: 'ESE は同じプロセスに読み込まれる DLL で、外部からの接続は受けない' },

  { id: '03-data-store-08', title: 'DSA の6つの処理', message: 'DSA は識別から公開まで6つの処理を行い、要求を渡すだけの中継ではない',
    caption: 'DSA は各 DC の Lsass.exe の中で、識別、スキーマの検証、アクセス制御、リフェラル、複製、能力と状態の公開を行う。要求をそのままデータベース層へ渡す中継ではない。',
    blocks: [{ type: 'grid', groups: [{ title: 'DSA（Lsass.exe の中で動く）', cols: 3, rowHeight: 110, items: [
      { name: 'オブジェクトの識別', detail: '現在の名前と永続の実体を\n対応づける', icon: 'fingerprint-pattern' },
      { name: 'スキーマの検証', detail: 'クラス・属性・型・必須の\n条件を確かめる', icon: 'file-check' },
      { name: 'アクセス制御', detail: '要求者の権限を\nオブジェクトと属性で照合する', icon: 'shield-check' },
      { name: 'リフェラル', detail: '自分が持たない対象の\n場所を案内する', icon: 'signpost' },
      { name: '複製', detail: '受信済みの変更と\n必要な変更を整理する', icon: 'refresh-cw' },
      { name: '能力と状態の公開', detail: 'rootDSE で対応する機能と\nNC・準備の状態を公開する', icon: 'info' }] }] }],
    footer: 'DSA は要求をそのままデータベース層へ渡す中継ではない\n例：Modify 要求は、権限とスキーマを確かめ、複製用のメタデータを付けてからデータベース層へ渡される' },

  { id: '03-data-store-06', title: 'データストアに届く3つの入口', message: 'どの入口の要求も DSA を通り、データベース層と ESE でデータを読み書きする',
    blocks: [{ type: 'topology', groups: [
      { id: 'in', title: '3つの入口', icon: 'log-in', nodes: [{ id: 'in0', title: 'LDAP クライアント', detail: '検索・追加・変更など', icon: 'monitor' }, { id: 'in1', title: '別の DC', detail: '複製の要求', icon: S }, { id: 'in2', title: 'アカウントの管理', detail: 'SAM のインターフェイス', icon: 'user-cog' }] },
      { id: 'dc', title: 'DC の内側', icon: S, nodes: [
        { id: 'dsa', title: 'DSA', detail: 'どの入口から来た\n要求もここを通る\n\n識別\nスキーマの検証\nアクセス制御\n複製の処理' },
        { id: 'store', title: 'データベース層と ESE', detail: 'DC の中で\nデータを読み書き' },
        { id: 'dit', title: 'ntds.dit', detail: 'ディスク上の\nデータベース', icon: 'database' }] }
    ], links: [{ from: 'in0', to: 'dsa', label: 'LDAP' }, { from: 'in1', to: 'dsa', label: 'RPC' }, { from: 'in2', to: 'dsa', label: 'SAM' }, { from: 'dsa', to: 'store' }, { from: 'store', to: 'dit' }] }],
    footer: 'ESE は DC の中の部品で、外から直接問い合わせる接続先ではない' },

  { id: '03-data-store-09', title: '複製の RPC が接続するまで', message: 'TCP 135で使うポートを聞き、教わった動的ポートへ接続する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'a', title: 'DC（接続する側）', icon: S }, { id: 'b', title: 'DC（接続される側）', icon: S }],
      steps: [
        { id: 'a0', lane: 'a', row: 0, title: '問い合わせる', detail: '複製の RPC が使う\nポートを尋ねる' },
        { id: 'b0', lane: 'b', row: 0, title: 'エンドポイントマッパー', detail: 'TCP 135で待ち受ける' },
        { id: 'a1', lane: 'a', row: 1, title: '接続する', detail: '教わったポートへ\n複製の RPC を呼ぶ' },
        { id: 'b1', lane: 'b', row: 1, title: 'DSA', detail: '複製の RPC を\n受け付ける' }],
      links: [{ from: 'a0', to: 'b0', label: 'TCP 135', n: '1', dy: -14 }, { from: 'b0', to: 'a0', label: 'ポート番号', n: '2', dy: 14 }, { from: 'a0', to: 'a1' }, { from: 'a1', to: 'b1', label: '動的ポート', n: '3' }] }],
    footer: 'TCP 135だけを開けても複製は成り立たない\n動的ポートの既定の範囲は TCP 49152–65535（Windows Server 2008以降）。範囲を変更している環境もある' },

  { id: '03-data-store-10', title: 'OU 間の移動で変わる値と変わらない値', message: 'OU 間の移動で変わるのは DN だけで、objectGUID と SID は変わらない',
    blocks: [{ type: 'matrix', columns: [{ title: '値が表すもの' }, { title: '移動前（OU=Engineering）' }, { title: '移動後（OU=Sales）' }], labelWidth: 150, rowHeight: 120, rows: [
      { title: 'DN', cells: ['名前空間の中の現在の位置\n改名や移動で変わる', 'CN=User01,\nOU=Engineering,…', { title: 'CN=User01,\nOU=Sales,…', detail: '変わる', tone: 'warn' }] },
      { title: 'objectGUID', cells: ['オブジェクトそのものの同一性\n作成時に決まる', 'fe187881-…', { title: 'fe187881-…', detail: '同じ', tone: 'ok' }] },
      { title: 'SID', cells: ['セキュリティ主体の識別\nアクセス制御で使う', 'RID は1123', { title: 'RID は1123', detail: '同じ', tone: 'ok' }] }
    ] }] },

  { id: '03-data-store-11', title: 'DC の識別子と、値が変わる出来事', message: '4つの識別子は表すものも、値が変わる出来事も違う',
    blocks: [{ type: 'matrix', columns: [{ title: '何を表すか' }, { title: '変わる出来事' }], labelWidth: 170, rowHeight: 110, rows: [
      { title: 'サーバー名', cells: ['DC につけた名前', '名前を変更したとき'] },
      { title: 'DSA GUID', cells: ['NTDS Settings の\nobjectGUID\n名前解決にも使う', '再昇格したとき\n昇格で作られ\nその後は変わらない'] },
      { title: 'invocation ID', cells: ['その DC で動く\nデータベースの世代', '復元したとき\nVM 世代 ID の変化を\nDSA が検出したとき'] },
      { title: 'USN', cells: ['その DC の\n書き込みに付ける\n通し番号', '書き込みのたび\n複製で受け取った\n変更でも進む'] }
    ] }], footer: '4つを1つの「DC の ID」とみなすと、起きた出来事を読み違える' },

  { id: '03-data-store-12', title: 'USN ロールバックと、それを防ぐ復元', message: '古い状態へ戻しただけでは USN が巻き戻り、invocation ID を新しくすれば防げる',
    blocks: [{ type: 'compare', panels: [
      { title: 'ファイルを古い状態に戻しただけ', flow: [
        { title: 'invocation ID は変わらない', detail: 'ファイルだけを古い状態に戻すと\nUSN だけが過去の値に戻る' },
        { title: '同じ USN が再び付く', detail: 'その後の変更に、すでにほかの DC へ\n送ったことのある USN が付く' },
        { title: '変更が複製されない', detail: '相手の DC は「この invocation ID の\nこの USN までは受信済み」と判断する', tone: 'ng' }] },
      { title: 'AD に対応した復元・仮想 DC の復元保護', flow: [
        { title: '復元を検出する', detail: 'AD に対応した復元、または VM 世代 ID の\n変化を DSA が検出する' },
        { title: 'invocation ID を新しくする', detail: 'RID プールを無効にするなどの処理も\n同時に入る' },
        { title: 'USN ロールバックを防ぐ', detail: '複製の相手は、変更の発生元を\n新しい世代のデータベースとして扱う', tone: 'ok' }] }
    ] }], footer: 'DB が正常に閉じている（clean shutdown）ことと、複製に支障なく復元できることは別の条件' },

  { id: '03-data-store-13', title: 'rootDSE が公開する3種類の情報', message: 'rootDSE は、NC の場所、対応する機能、DC の状態と識別を公開する',
    blocks: [{ type: 'topology', groups: [
      { id: 'c', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント', detail: '最初に読む', icon: 'monitor' }] },
      { id: 'r', title: '接続先の DC', icon: S, nodes: [{ id: 'root', title: 'rootDSE', detail: 'DN が空の\n特別なエントリ\n\nスコープ base の\n検索で読む\n\nDC ごとに値が違う', icon: 'book-open' }] },
      { id: 'k', title: '公開する3種類の情報', icon: 'info', nodes: [
        { id: 'k1', title: 'NC の場所', detail: 'defaultNamingContext\nconfigurationNamingContext\nschemaNamingContext,\nnamingContexts' },
        { id: 'k2', title: '対応している機能', detail: 'supportedControl\nsupportedExtension\nsupportedSASLMechanisms' },
        { id: 'k3', title: 'この DC の状態と識別', detail: 'isSynchronized,\nisGlobalCatalogReady\nhighestCommittedUSN\ndsServiceName, dnsHostName' }] }
    ], links: [{ from: 'cl', to: 'root', label: '検索' }, { from: 'root', to: 'k1', dash: true }, { from: 'root', to: 'k2', dash: true }, { from: 'root', to: 'k3', dash: true }] }] },

  { id: '03-data-store-40', title: 'rootDSE の読む属性と書く属性', message: '読む属性は接続先の状態を返し、書く属性は処理の要求になる',
    blocks: [{ type: 'grid', groups: [
      { title: 'Search で読む：接続先の状態が返る', cols: 4, rowHeight: 100, items: [
        { name: '情報', detail: 'namingContexts\ndnsHostName\n接続先ごとに違う', icon: 'info' },
        { name: '準備状態', detail: 'isSynchronized\nisGlobalCatalogReady\n準備の1つの観測', icon: 'circle-check' },
        { name: '能力', detail: 'supportedControl\nsupportedExtension\n対応と権限は別', icon: 'plug' },
        { name: 'ローカル順序', detail: 'highestCommittedUSN\n全体共通の順序ではない', icon: 'hash' }] },
      { title: 'Modify で書く：処理の要求になり、書いた値は保存されない', cols: 4, rowHeight: 100, items: [
        { name: 'スキーマ', detail: 'schemaUpdateNow\nスキーマキャッシュの更新', icon: 'database' },
        { name: 'グループ', detail: 'updateCachedMemberships\n所属情報のキャッシュ更新', icon: 'users' },
        { name: '役割', detail: 'becomeSchemaMaster など\n（become…）\n役割を移す', icon: 'key-round' },
        { name: '保守', detail: 'doGarbageCollection /\ndoOnlineDefrag\n通常は自動実行に任せる', icon: 'wrench' }] }
    ] }], footer: '書いた値が保存されるわけではなく、スキーマキャッシュの更新、役割の移動、保守などが始まる' },

  { id: '03-data-store-41', title: 'LDAP の基本操作と DSA の確認', message: 'LDAP の基本操作は9つで、どれも DSA が権限・スキーマ・NC を確かめてから処理する',
    blocks: [{ type: 'topology', groups: [
      { id: 'gm', title: 'LDAP の基本操作：9つのメッセージ', icon: 'message-square', nodes: [
        { id: 'c1', title: '接続', detail: 'Bind：認証して主体を確立する\nUnbind：接続を終える\nAbandon：進行中の要求を取り消す' },
        { id: 'c2', title: '読み取り', detail: 'Search：エントリ・リフェラル・結果の状態を返す\nCompare：属性の値が一致するかを返す' },
        { id: 'c3', title: '変更', detail: 'Add：オブジェクトを作る\nDelete：オブジェクトを削除する\nModify：属性の値を変える\nModifyDN：名前や親を変える' }] },
      { id: 'd', title: 'DSA の確認', icon: 'shield-check', nodes: [{ id: 'ds', title: 'DSA', detail: '権限・スキーマ・NC を\n確かめてから処理する\n\nSQL の命令のように\nそのまま表には作用しない', icon: S }] }
    ], links: [{ from: 'c1', to: 'ds' }, { from: 'c2', to: 'ds' }, { from: 'c3', to: 'ds' }] }] },

  { id: '03-data-store-05', title: '1台の DC が持つディレクトリパーティション', message: '4つの NC は同じ ntds.dit に入り、NC ごとに複製される範囲が違う',
    blocks: [{ type: 'topology', groups: [
      { id: 'db', title: 'ntds.dit：1台の DC のひとつのデータベース', icon: 'database', nodes: [
        { id: 'sch', title: 'スキーマ NC', detail: 'クラスと属性の定義' }, { id: 'cfg', title: '構成 NC', detail: 'サイトとサービスの構成' },
        { id: 'dom', title: 'ドメイン NC', detail: 'アカウントなどのドメインのデータ' }, { id: 'app', title: 'アプリケーション NC', detail: 'DNS ゾーンなどのアプリケーションのデータ' }] },
      { id: 'sc', title: '複製される範囲', icon: 'refresh-cw', nodes: [
        { id: 'sc1', title: 'フォレストのすべての DC', detail: 'スキーマ NC と構成 NC は\nすべての DC が持つ', icon: S },
        { id: 'sc2', title: 'そのドメインの DC', detail: 'ドメイン NC のレプリカ', icon: S },
        { id: 'sc3', title: 'レプリカに指定した DC', detail: '通常は DNS サーバーを動かす DC', icon: S }] }
    ], links: [{ from: 'sch', to: 'sc1', label: '複製' }, { from: 'cfg', to: 'sc1', label: '複製' }, { from: 'dom', to: 'sc2', label: '複製' }, { from: 'app', to: 'sc3', label: '複製' }] }],
    footer: 'GC は他のドメインの部分レプリカも持つが、アプリケーション NC は部分レプリカとして加わらない' },

  { id: '03-data-store-14', title: '親への参照で DN を組み立てる', message: 'OU 間の移動で書き換わるのは親への参照だけで、DN はその結果として変わる',
    blocks: [{ type: 'topology', groups: [
      { id: 'gb', title: '移動前：親への参照をたどって DN を組み立てる', icon: 'folder-tree', nodes: [
        { id: 'br', title: 'DC=ad,DC=example,DC=com' }, { id: 'bo', title: 'OU=Engineering' }, { id: 'bu', title: 'CN=User01' },
        { id: 'bd', title: '組み立てた DN', detail: 'CN=User01,OU=Engineering,\nDC=ad,DC=example,DC=com' }] },
      { id: 'ga', title: '移動後：書き換わるのは親への参照だけ', icon: 'folder-tree', nodes: [
        { id: 'ar', title: 'DC=ad,DC=example,DC=com' }, { id: 'ao', title: 'OU=Sales' }, { id: 'au', title: 'CN=User01' },
        { id: 'ad', title: '組み立てた DN', detail: 'CN=User01,OU=Sales,\nDC=ad,DC=example,DC=com', tone: 'warn' }] }
    ], links: [{ from: 'bo', to: 'br', label: '親' }, { from: 'bu', to: 'bo', label: '親' }, { from: 'bu', to: 'bd', label: '組み立て', dash: true }, { from: 'ao', to: 'ar', label: '親' }, { from: 'au', to: 'ao', label: '親' }, { from: 'au', to: 'ad', label: '組み立て', dash: true }, { from: 'bu', to: 'au', label: '移動' }] }] },

  { id: '03-data-store-15', title: '構成 NC の直下にあるコンテナー', message: '構成 NC の直下に、フォレスト全体で共有する設定がコンテナーごとに置かれる',
    blocks: [{ type: 'grid', groups: [{ title: 'CN=Configuration（構成 NC）：フォレストのすべての DC に複製される', cols: 5, rowHeight: 110, items: [
      { name: 'Sites', detail: 'サイト・サブネット・\nサーバー・接続', icon: 'map-pin' },
      { name: 'Partitions', detail: 'NC の crossRef・\nフォレスト構造の情報', icon: 'layers' },
      { name: 'Services', detail: 'PKI などの\nサービス構成', icon: 'settings' },
      { name: 'Extended-Rights', detail: '拡張権限・\nproperty set の定義', icon: 'key-round' },
      { name: 'DisplaySpecifiers', detail: '管理 UI の\n表示名・メニュー', icon: 'monitor' },
      { name: 'WellKnown Security\nPrincipals', detail: '既知のセキュリティ主体の情報', icon: 'users' },
      { name: 'ForestUpdates', detail: 'フォレスト準備・\n更新の記録', icon: 'history' },
      { name: 'NTDS Quotas', detail: 'オブジェクト所有に\n基づくクォータ情報', icon: 'gauge' },
      { name: 'LostAndFoundConfig', detail: '行き場を失った\nオブジェクトの扱い', icon: 'search' },
      { name: 'Physical Locations', detail: '物理的な場所\n（位置追跡など）の情報', icon: 'map' }] }] }],
    footer: 'ACL の変更はフォレスト全体に及ぶ\nDisplaySpecifiers は管理ツールの見た目、Extended-Rights はアクセス制御の判断に関わる' },

  { id: '03-data-store-16', title: 'ドメイン NC の直下にある領域', message: 'Users と Computers はコンテナーで、OU なのは Domain Controllers だけ',
    blocks: [{ type: 'grid', groups: [{ title: 'ドメイン NC の直下：既定で作られる主な領域', cols: 4, rowHeight: 100, items: [
      { name: 'Users', detail: 'コンテナー：\n既定のユーザーとグループ', icon: 'users' },
      { name: 'Computers', detail: 'コンテナー：\n既定のコンピューター置き場', icon: 'monitor' },
      { name: 'Domain Controllers', detail: 'OU：DC の\nコンピューターオブジェクト', icon: S },
      { name: 'Builtin', detail: 'builtinDomain：\n組み込みグループ', icon: 'shield' },
      { name: 'ForeignSecurity\nPrincipals', detail: '外部のセキュリティ主体を\n表すオブジェクト', icon: 'user-round' },
      { name: 'System', detail: '信頼・RID Manager・\nGPO・AdminSDHolder', icon: 'settings' },
      { name: 'Infrastructure', detail: 'インフラストラクチャ\nマスター情報', icon: 'link' },
      { name: 'Program Data', detail: 'アプリケーション関連の\n保存領域', icon: 'folder' },
      { name: 'Deleted Objects', detail: '論理削除済み。\n通常の検索では返らない', icon: 'trash-2' },
      { name: 'LostAndFound', detail: '複製の競合で親を失った\nオブジェクト', icon: 'search' },
      { name: 'NTDS Quotas', detail: '所有者に対する\nクォータ設定', icon: 'gauge' }] }] }],
    footer: 'OU ではないコンテナー：Users と Computers は GPO をリンクできない' },

  { id: '03-data-store-17', title: 'GPO の2つの保存先', message: 'GPO はオブジェクトと SYSVOL のファイルに分かれ、別々の複製で届く',
    blocks: [{ type: 'compare', panels: [
      { title: 'ディレクトリ側（NTDS）', flow: [
        { title: 'GPO のオブジェクト', detail: 'CN=Policies,CN=System の下\nGUID・バージョン・有効か無効かの状態' },
        { title: 'AD の複製', detail: 'ほかの DC へ届ける', label: '' },
        { title: 'ほかの DC の NTDS', detail: 'ディレクトリ側の GPO' }] },
      { title: 'ファイル側（SYSVOL）', flow: [
        { title: 'SYSVOL のファイル', detail: 'テンプレート・スクリプトなど' },
        { title: 'DFSR', detail: 'AD の複製とは別に複製する' },
        { title: 'ほかの DC の SYSVOL', detail: 'ファイル側の GPO' }] }
    ] }], footer: 'AD の複製と DFSR は独立に進む。NTDS だけを復元しても、GPO の両側がそろうとは限らない' },

  { id: '03-data-store-18', title: '参照ドメインの既定の決まり方', message: '明示しない参照ドメインは、親の種類で決まる',
    blocks: [{ type: 'verdicts', head: ['アプリケーション NC の親（上から順に判定）', '既定の参照ドメイン'], rows: [
      { cause: '親は別のアプリケーション NC', detail: 'はい：親の参照ドメインをそのまま使う', icon: 'layers', ok: true, verdict: '親の参照ドメイン', vdetail: '親と同じ参照ドメイン' },
      { cause: '親はドメイン NC', detail: 'いいえ（親は別のアプリケーション NC ではない）→ はい', icon: 'folder-tree', ok: true, verdict: 'そのドメイン', vdetail: '親のドメイン NC のドメイン' },
      { cause: '親がない', detail: 'いいえ（どちらでもない）', icon: 'circle-off', ok: true, verdict: 'フォレストのルートドメイン', vdetail: '親がなければルートドメインになる' }
    ] },
    { type: 'grid', groups: [{ title: '参照ドメインの役割', cols: 2, rowHeight: 90, items: [
      { name: '参照ドメインとは', detail: 'ドメイン相対の SID を\nどのドメインの SID と解釈するかを決める', icon: 'fingerprint-pattern' },
      { name: '記録する場所', detail: 'crossRef の\nmsDS-SDReferenceDomain', icon: 'database' }] }] }],
    footer: '参照ドメインを明示せずにアプリケーション NC を作ったときの説明で、歴史的な公開設計に基づく' },

  { id: '03-data-store-22', title: '検索が結果になるまでの段階', message: '検索は構文解析から結果の組み立てまで六段階で、インデックスが効かないと負荷が大きい',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '構文解析', detail: 'フィルター・起点・\nスコープの属性名と\n条件を解決する' },
      { title: '候補の選択', detail: '属性インデックスなどで\n実体の候補を絞る' },
      { title: 'レコードの読み出し', detail: '候補の主レコードから\n実際の値を取得する' },
      { title: '条件の評価', detail: 'AND・OR・部分一致などが\n検索条件に合うか確かめる' },
      { title: '権限の確認', detail: '要求者の権限で\n一致と返却を確かめる' },
      { title: '結果の組み立て', detail: '要求属性・制限・\n制御に従って\nエントリと状態を返す' }] }],
    footer: 'インデックスが効かないと、返る件数が少なくても、多数の候補を読んで評価するので DC の負荷が大きい', footerStrong: true },

  { id: '03-data-store-23', title: '1回の書き込みが処理される順序', message: '成功の応答はこの DC での確定の後に返り、ほかの DC へは複製で後から届く',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: 'monitor' }, { id: 'd', title: 'DSA', icon: S }, { id: 'e', title: 'データベース層と ESE', icon: 'database' }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: '更新を要求する', detail: 'LDAP の Modify など' },
        { id: 'd0', lane: 'd', row: 0, title: '確認と評価', detail: '権限とスキーマを評価' },
        { id: 'e0', lane: 'e', row: 0, title: 'データベース層', detail: '変更を組み立てる' },
        { id: 'e1', lane: 'e', row: 1, title: 'ESE', detail: 'ログに記録してコミット' },
        { id: 'd1', lane: 'd', row: 1, title: '結果を返す', detail: 'この DC では確定済み' },
        { id: 'c1', lane: 'c', row: 1, title: '成功の応答', detail: 'この DC での確定を示す', tone: 'ok' },
        { id: 'd2', lane: 'd', row: 2, title: '複製で他の DC へ', detail: 'コミットより後に届く' }],
      links: [{ from: 'c0', to: 'd0', label: 'LDAP', n: '1' }, { from: 'd0', to: 'e0', label: '渡す', n: '2' }, { from: 'e0', to: 'e1', label: '確定へ', n: '3' }, { from: 'e1', to: 'd1', label: '確定', n: '4' }, { from: 'd1', to: 'c1', label: '応答', n: '5' }, { from: 'd1', to: 'd2', label: '複製', n: '6' }] }],
    footer: '評価では、権限とスキーマのほかに、RID と所有者ごとのクォータも確かめる' },

  { id: '03-data-store-24', title: 'replace が別のクライアントの値を消す流れ', message: 'replace は値の集合全体を置き換え、古い一覧からだと間に加わった値を消す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'x', title: 'クライアント X', icon: 'monitor' }, { id: 'd', title: 'DC（多値属性）', icon: S }, { id: 'y', title: 'クライアント Y', icon: 'monitor' }],
      steps: [
        { id: 'x0', lane: 'x', row: 0, title: '一覧を読む', detail: '値 A と B を取得する' },
        { id: 'd0', lane: 'd', row: 0, title: '値の集合', detail: '{A,B}' },
        { id: 'x1', lane: 'x', row: 1, title: '手元の一覧', detail: '{A,B}のまま' },
        { id: 'd1', lane: 'd', row: 1, title: '値の集合', detail: '{A,B,C}' },
        { id: 'y1', lane: 'y', row: 1, title: '値 C を加える', detail: 'add で1つだけ加える' },
        { id: 'x2', lane: 'x', row: 2, title: '古い一覧で書く', detail: '{A,B,D}を replace' },
        { id: 'd2', lane: 'd', row: 2, title: 'C が消える', detail: '{A,B,D}', tone: 'ng' }],
      links: [{ from: 'd0', to: 'x0', label: '値を返す', n: '1' }, { from: 'y1', to: 'd1', label: 'add C', n: '2' }, { from: 'x2', to: 'd2', label: 'replace', n: '3' }, { from: 'x0', to: 'x1' }, { from: 'x1', to: 'x2' }, { from: 'd0', to: 'd1' }, { from: 'd1', to: 'd2' }] }],
    footer: 'replace は値の集合全体を置き換える。古い一覧から組み立てると、間に加わった値を消しうる' },

  { id: '03-data-store-25', title: 'スナップショットとバージョンストア', message: '更新前の状態はバージョンストアに残り、長いトランザクション T1はそこから読む',
    blocks: [
      { type: 'topology', groups: [
        { id: 'tx', title: 'トランザクション', icon: 'git-commit', nodes: [
          { id: 't2', title: 'T2：更新して確定', detail: 'レコード R を更新して\nコミットする' },
          { id: 't1', title: 'T1：長く続く', detail: 'T2の更新より前に開始し\n開始時点のデータを読む' }] },
        { id: 'ese', title: 'ESE の中のデータ', icon: 'database', nodes: [
          { id: 'rec', title: 'レコード R（現在の値）', detail: 'T2の更新で新しい値になる' },
          { id: 'vs', title: 'バージョンストア', detail: '更新前の R の状態を\n一時的に保持する' }] }
      ], links: [{ from: 't2', to: 'rec', label: '更新', n: '1' }, { from: 'rec', to: 'vs', label: '旧状態を保持', n: '2' }, { from: 't1', to: 'vs', label: '読む', n: '3' }] },
      { type: 'grid', groups: [{ title: '長いトランザクションが続くと', tone: 'weak', cols: 3, rowHeight: 110, items: [
        { name: '長いトランザクション', detail: '開始より後の更新の古い状態を\n保持し続け、リソースを使い続ける', icon: 'clock' },
        { name: 'バージョンストアの不足', detail: '新しい変更が失敗することがある\nディスクに空きがあっても起こる', icon: 'circle-alert' },
        { name: '同じレコードの更新', detail: '先に更新した側が優先される\n後の側には書き込みの競合が\nすぐ返る', icon: 'git-merge' }] }] }
    ] },

  { id: '03-data-store-26', title: '途中で失敗したアプリケーションの処理', message: '失敗しても先の操作は確定したまま残り、後始末はアプリケーションが設計する',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '結果', steps: [
      { title: 'ユーザーを作る', detail: 'LDAP の操作\nコミット済み', tone: 'ok' },
      { title: 'パスワード設定', detail: 'LDAP の操作\nコミット済み', tone: 'ok' },
      { title: 'グループに追加', detail: 'LDAP の操作\n失敗した', tone: 'ng' },
      { title: '人事 DB に登録', detail: '外部の DB\n実行されない' }],
      responses: [null, { title: 'ここまでの操作は確定したまま残る', detail: 'ユーザーの作成とパスワードの設定は\nそれぞれ別に確定している', tone: 'ok' }, { title: '中間の状態が残る', detail: 'ユーザーは作られたが\nグループには入っていない', tone: 'ng' }, null] }],
    footer: 'まとめて確定する仕組みはない。途中で失敗したときの状態の管理と後始末・再実行は、アプリケーションが設計する' },

  { id: '03-data-store-02', title: 'コミット、フラッシュ、クラッシュ回復', message: 'コミットはログへの記録で確定し、ntds.dit のページは後から書き出される',
    blocks: [{ type: 'topology', groups: [
      { id: 'mem',       title: 'メモリー', icon: 'cpu', nodes: [{ id: 'pg', title: '変更したページ', detail: 'メモリー上の値を\n更新する\n通常の運転中は\nここで変更が進む' }] },
            { id: 'dk', title: 'ディスク', icon: 'hard-drive', nodes: [{ id: 'log', title: 'ログ', detail: '先に書く', icon: 'scroll-text' }, { id: 'dit', title: 'ntds.dit', detail: '後から書く\n順序はログと\n異なりうる', icon: 'database' }] },
      { id: 'pt', title: '確定の位置', icon: 'map-pin', nodes: [{ id: 'cm', title: 'コミットの確定', detail: 'ログがメディアに\n書かれた時点\n全 DC の同期とは別' }, { id: 'ck', title: 'チェックポイント', detail: '前は DB に反映済み\n後は混在し得る' }] },
      { id: 'rc', title: '障害後', icon: 'rotate-ccw', nodes: [{ id: 'rc1', title: '障害後の回復', detail: '必要なログを\n再生し\n未完了の更新を\n取り消す' }] }
    ], links: [{ from: 'pg', to: 'log', label: '先に書く', n: '1' }, { from: 'pg', to: 'dit', label: '後から書く', n: '2' }, { from: 'log', to: 'cm', label: '確定' }, { from: 'dit', to: 'ck', label: '前進' }, { from: 'cm', to: 'rc1', label: '再生' }, { from: 'ck', to: 'rc1', label: '範囲' }] }],
    footer: '物理的な破損は、ログの再生では修復されないことがある' },

  { id: '03-data-store-27', title: 'チェックポイントが分けるログの列', message: 'チェックポイントより前は回復に要らず、後は反映済みと未反映が混ざる',
    blocks: [
      { type: 'topology', groups: [
        { id: 'gl', title: '反映済み：回復に不要', icon: 'circle-check', nodes: [{ id: 'l1', title: '古いログ' }, { id: 'l2', title: '古いログ' }] },
        { id: 'gk', title: '境界', icon: 'flag', nodes: [{ id: 'ck', title: 'チェックポイント', detail: 'この位置より前は\nDB に反映済み', icon: 'flag' }] },
        { id: 'gr', title: '反映済みと未反映が混在\n（回復で再生）', icon: 'rotate-ccw', nodes: [{ id: 'r1', title: 'ログ' }, { id: 'r2', title: 'ログ' }, { id: 'r3', title: 'ログ', detail: '現在の edb.log' }] }
      ], links: [{ from: 'l1', to: 'l2' }, { from: 'l2', to: 'ck' }, { from: 'ck', to: 'r1' }, { from: 'r1', to: 'r2' }, { from: 'r2', to: 'r3' }] },
      { type: 'grid', groups: [{ title: '読み違えやすい点', tone: 'weak', cols: 2, rowHeight: 110, items: [
        { name: 'チェックポイントは最後のコミットの番号ではない', detail: 'コミットはログへの記録で決まる\nチェックポイントはページの書き出しで進む', icon: 'flag' },
        { name: 'ファイルの新旧だけで削除しない', detail: 'どのログが要らないかはチェックポイントとの関係で決まる\n回復に必要なログを失うことがある', icon: 'trash-2' }] }] }
    ] },

  { id: '03-data-store-28', title: 'コミット済みと未コミットの変更の回復', message: '回復はコミット済みの R をログから再現し、未コミットの S を取り消す',
    blocks: [{ type: 'topology', groups: [
      { id: 'g1', title: 'T1：R を変更してコミットした', icon: 'circle-check', nodes: [{ id: 'a1', title: 'メモリーで変更', detail: 'R を new-R にする' }, { id: 'a2', title: 'ログに確定', detail: '操作と commit が\n永続化される', tone: 'ok' }] },
      { id: 'rg', title: 'プロセス停止\n（一部のページはフラッシュ済み）', icon: 'rotate-ccw', nodes: [{ id: 'o1', title: 'R を再現する', detail: 'R のページが未反映でも\nログから new-R を戻す', tone: 'ok' }, { id: 'o2', title: 'S を取り消す', detail: 'S のページが書かれていても\nコミット前なので戻す', tone: 'ng' }] },
      { id: 'g2', title: 'T2：S を変更したがコミットしない', icon: 'circle-x', nodes: [{ id: 'b1', title: 'メモリーで変更', detail: 'S を new-S にする' }, { id: 'b2', title: 'コミット前', detail: 'commit のログが\nない', tone: 'ng' }] }
    ], links: [{ from: 'a1', to: 'a2' }, { from: 'b1', to: 'b2' }, { from: 'a2', to: 'o1', label: '回復' }, { from: 'b2', to: 'o2', label: '回復' }] }],
    footer: 'どのページが反映済みかは、ログの連続性とチェックポイントで判断する' },

  { id: '03-data-store-29', title: 'データベースのフォルダーにあるファイル', message: 'ntds.dit 以外にもログと管理用のファイルが並び、ログも機密として扱う',
    blocks: [{ type: 'grid', groups: [{ title: 'データベースのフォルダー（配置は昇格のときに変えられる）', cols: 4, rowHeight: 105, items: [
      { name: 'ntds.dit', detail: 'オブジェクト・属性・\nインデックスなどを保存', icon: 'database' },
      { name: 'edb.log', detail: '現在のログ\n新しい操作を先に記録', icon: 'scroll-text' },
      { name: 'edb00003.log', detail: '世代番号つきのログ\n満杯になったログ', icon: 'scroll-text' },
      { name: 'edb.chk', detail: 'チェックポイント\nログの再生位置に関係', icon: 'flag' },
      { name: 'edbres00001.jrs', detail: '予約ログ\n空き不足に備える', icon: 'file' },
      { name: 'edbtmp.log', detail: '一時ログ\n次のログの準備', icon: 'file-clock' },
      { name: 'temp.edb', detail: '一時 DB\n一時表・インデックスの構築', icon: 'file' },
      { name: 'ntds.jfm', detail: 'flush map\nlost flush の検出', icon: 'file' }] }] }],
    footer: 'ログにはアカウントの変更などの機密の情報が含まれうる\n読み取り権限と、診断のために写したファイルの保存先を、DB と同じように限る', footerStrong: true },

  { id: '03-data-store-30', title: 'Dirty Shutdown と物理的な破損の違い', message: 'Dirty Shutdown はログの再生が要る状態で、物理的な破損とは別の故障',
    blocks: [{ type: 'verdicts', head: ['ヘッダーの State・DB とログの状態', '開いたときの結果'], rows: [
      { cause: 'Clean Shutdown', detail: 'State は Dirty Shutdown ではない（いいえ）', icon: 'circle-check', ok: true, verdict: '開くときに再生するログはない', vdetail: '' },
      { cause: 'Dirty Shutdown：DB とログが同じ系列でそろう', detail: 'State は Dirty Shutdown（はい）。DB とログは同じ系列でそろう（はい）', icon: 'rotate-ccw', ok: true, verdict: 'soft 回復で整合する', vdetail: 'コミット済みは再現し\n未コミットは取り消す' },
      { cause: 'Dirty Shutdown：DB とログが同じ系列でない', detail: 'DB とログは同じ系列でそろわない（いいえ）', icon: 'file-x', ok: false, verdict: '回復できない', vdetail: 'ログが欠けている、または別の DB のログが混ざっている' },
      { cause: '別の種類の故障：物理的な破損', detail: 'ページのチェックサム不一致・lost flush・DB の論理的な破損', icon: 'hard-drive', ok: false, verdict: '通常のログの再生では修復されないことがある', vdetail: '' }
    ] }], footer: 'Dirty Shutdown は破損の印ではなく、開く前にログの再生が要る状態を示す', footerStrong: true },

  { id: '03-data-store-04', title: 'ディレクトリの階層とデータ表・リンク表・SD 表の対応（概念図）', message: '親子はデータ表の親への参照、所属はリンク表、記述子は SD 表が表す',
    blocks: [{ type: 'topology', groups: [
      { id: 'ldap', title: 'LDAP で見える階層', icon: 'folder-tree', nodes: [{ id: 'lou', title: 'OU', icon: 'folder' }] },
      { id: 'ld2', title: 'OU の下', icon: 'folder-tree', nodes: [{ id: 'lgr', title: 'グループ', icon: 'users' }, { id: 'lus', title: 'ユーザー', icon: 'user' }] }
    ], links: [{ from: 'lou', to: 'lgr', label: '親子' }, { from: 'lou', to: 'lus', label: '親子' }, { from: 'lgr', to: 'lus', label: 'member' }] },
    { type: 'topology', groups: [
      { id: 'link', title: 'DB の表：リンク表', icon: 'link', nodes: [{ id: 'rlk', title: 'member の値の行', detail: 'グループとユーザーの\n組が1行' }] },
      { id: 'data', title: 'データ表（1オブジェクトが1行）', icon: 'table', nodes: [{ id: 'rgr', title: 'グループの行' }, { id: 'rou', title: 'OU の行' }, { id: 'rus', title: 'ユーザーの行' }] },
      { id: 'sdg', title: 'SD 表', icon: 'shield', nodes: [{ id: 'rsd', title: 'SD の行', detail: '同じ内容なら\n複数行で共用' }] }
    ], links: [{ from: 'rgr', to: 'rou', label: '親' }, { from: 'rus', to: 'rou', label: '親' }, { from: 'rlk', to: 'rgr', label: 'リンク元' }, { from: 'rlk', to: 'rus', label: 'リンク先' }, { from: 'rou', to: 'rsd', label: '参照', dash: true }, { from: 'rus', to: 'rsd', label: '参照', dash: true }] }],
    footer: 'DC のデータベースは概念上の3つの表（データ表・リンク表・SD 表）。公開資料に基づく概念図であり、現行のデータベースの物理的な配置を示すものではない' },

  { id: '03-data-store-19', title: 'ページ・レコード・Long Value ツリー', message: '長い値は別の B+ツリーに置かれ、主レコードには LID などの参照が残る',
    blocks: [
      { type: 'topology', groups: [
        { id: 'rec', title: 'オブジェクトの主レコード：1つのページ（固定長）に収まる', icon: 'file', cols: 2, nodes: [
          { id: 'fx', title: 'fixed', detail: '決まった長さの\n領域を持つ列' }, { id: 'vr', title: 'variable', detail: '値の長さと\nNULL の有無を\n管理する列' },
          { id: 'tg', title: 'tagged', detail: '値があるときだけ\n現れる列（疎な列）' }, { id: 'lid', title: 'LID', detail: '長い値の\n識別子で参照する' }] },
        { id: 'lvg', title: 'Long Value ツリー', icon: 'git-branch', nodes: [{ id: 'lv', title: 'Long Value の値', detail: 'B+ツリーに置かれ、\nLID とオフセットで\nストリームとして読み書き' }] }
      ], links: [{ from: 'lid', to: 'lv', label: '参照' }] },
      { type: 'grid', groups: [{ title: '長い値を分離しても残るもの', cols: 3, rowHeight: 115, items: [
        { name: '長い値は分離できる', detail: 'Long Text と Long Binary は\n別のツリーに置かれ\n主レコードには LID が残る', icon: 'split' },
        { name: '多値属性は主レコードに残る', detail: 'リンクでない多値は値ごとに\n管理情報を持つので\n数が多いと主レコードを圧迫する', icon: 'list' },
        { name: 'レコードの上限は残る', detail: '参照やメタデータが残るので\n長い値を分離しても\n上限はなくならない', icon: 'ruler' }] }] }
    ] },

  { id: '03-data-store-20', title: '多値属性を同時に更新したときの違い', message: 'リンクでない多値属性は属性全体が競合し、リンク値は値ごとに状態を持つ',
    blocks: [{ type: 'compare', panels: [
      { title: 'リンクでない多値属性', sub: '競合の単位は属性全体', converge: [{ name: 'DC-A', action: '値 A の一覧を replace' }, { name: 'DC-B', action: '値 B の一覧を replace' }],
        flow: [{ title: '複製で競合する', detail: '属性全体で解決する' }], result: { ok: false, title: '一方の一覧だけが残る', detail: 'もう一方が加えた値は消える' } },
      { title: 'リンク値（LVR）', sub: '競合の単位は値1つ1つ', converge: [{ name: 'DC-A', action: 'メンバー A を add' }, { name: 'DC-B', action: 'メンバー B を add' }],
        flow: [{ title: '複製で届く', detail: '値ごとに状態とメタデータを持つ' }], result: { ok: true, title: 'メンバー A と B が両方残る', detail: '別々の DC で加えた値が消えない' } }
    ] }], footer: 'リンク値でも一覧全体を replace すると、変わらない値まで書き換え、複製が増えることがある' },

  { id: '03-data-store-21', title: 'セキュリティ記述子の共用', message: '記述子全体が同じなら SD 表の1行を共用し、ACE が1つ違えば別の行になる',
    blocks: [{ type: 'topology', groups: [
      { id: 'us', title: 'ユーザー（同じ OU の下に作成）', icon: 'users', nodes: [{ id: 'u1', title: 'acct01', icon: 'user' }, { id: 'u2', title: 'acct02', icon: 'user' }, { id: 'u3', title: 'acct03', detail: 'dsacls で明示的な\nACE を1つ加えた', icon: 'user' }] },
      { id: 'sd', title: 'SD 表：記述子全体が同じなら1行を共用する', icon: 'shield', nodes: [
        { id: 's1', title: '記述子①', detail: '継承した ACE と既定の ACE\n所有者は Domain Admins\nacct01と acct02が共用する\n例：Sddl は4120文字で一致する', tone: 'ok' },
        { id: 's2', title: '記述子②', detail: '記述子①に加えて、acct01に読み取りを許す\n明示的な ACE が1つある\nacct03だけが参照する\n例：Sddl は4181文字' }] }
    ], links: [{ from: 'u1', to: 's1', label: '参照' }, { from: 'u2', to: 's1', label: '参照' }, { from: 'u3', to: 's2', label: '参照' }, { from: 's2', to: 's1', label: 'ACE が1つ違う', dash: true }] }] },

  { id: '03-data-store-03', title: '削除状態と空間回収', message: '削除したオブジェクトは段階を経てガベージコレクションで取り除かれる',
    blocks: [{ type: 'topology', groups: [
      { id: 'gn', title: 'Recycle Bin が無効：従来の削除', icon: 'trash-2', nodes: [
        { id: 'a1', title: '有効オブジェクト', detail: '属性・リンク・GUID', icon: 'user' },
        { id: 'tb', title: 'Tombstone', detail: '多くの属性を除去\n最小限の情報が残る', icon: 'trash-2' },
        { id: 'gc1', title: 'ガベージコレクション', detail: '期限・参照状態を確認\n内部空間を再利用', icon: 'recycle' }] },
      { id: 'gy', title: 'Recycle Bin が有効', icon: 'trash-2', nodes: [
        { id: 'a2', title: '有効オブジェクト', detail: '属性・リンク・GUID', icon: 'user' },
        { id: 'dl', title: 'Deleted object', detail: '復元に必要な\n属性とリンクを保持', icon: 'trash-2' },
        { id: 'rc', title: 'Recycled object', detail: '復元できる期間の後\n属性が取り除かれる', icon: 'archive' },
        { id: 'gc2', title: 'ガベージコレクション', detail: '期限・参照状態を確認\n内部空間を再利用', icon: 'recycle' }] }
    ], links: [{ from: 'a1', to: 'tb', label: '削除' }, { from: 'tb', to: 'gc1', label: '保持期間後' }, { from: 'a2', to: 'dl', label: '削除' }, { from: 'dl', to: 'rc', label: '復元期間後' }, { from: 'rc', to: 'gc2', label: '保持期間後' }] }],
    footer: '回収されるのは DB の内部の空間で、ファイルは小さくならない' },

  { id: '03-data-store-31', title: '残留オブジェクトが生まれる経過', message: 'DC-B が離れている間に DC-A で削除と回収が進み、DC-B だけが U を有効なまま持つ',
    blocks: [{ type: 'lanes', lanes: [{ id: 'a', title: 'DC-A：U を削除する', icon: S }, { id: 'b', title: 'DC-B：複製から離れる', icon: S }],
      steps: [
        { id: 'a0', lane: 'a', row: 0, title: 'T0', detail: 'U が有効\n正常に共有' }, { id: 'b0', lane: 'b', row: 0, title: 'T0', detail: 'U が有効\n正常に共有' },
        { id: 'a1', lane: 'a', row: 1, title: 'T1', detail: '通常運転' }, { id: 'b1', lane: 'b', row: 1, title: 'T1', detail: '分離\n後続の変更を\n受信しない' },
        { id: 'a2', lane: 'a', row: 2, title: 'T2', detail: 'U が削除状態に\nなる' }, { id: 'b2', lane: 'b', row: 2, title: 'T2', detail: 'U が有効\nB は削除を\n知らない' },
        { id: 'a3', lane: 'a', row: 3, title: 'T3', detail: '削除の情報を\n回収する' }, { id: 'b3', lane: 'b', row: 3, title: 'T3', detail: 'U が有効\n追いつくための\n情報が失われる' },
        { id: 'a4', lane: 'a', row: 4, title: 'T4', detail: 'U も削除の\n情報もない' }, { id: 'b4', lane: 'b', row: 4, title: 'T4', detail: 'U の更新を\n送ろうとする', tone: 'ng' }],
      links: [{ from: 'a0', to: 'a1' }, { from: 'a1', to: 'a2' }, { from: 'a2', to: 'a3' }, { from: 'a3', to: 'a4' }, { from: 'b0', to: 'b1' }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }, { from: 'b3', to: 'b4' }, { from: 'b4', to: 'a4', label: '更新を送る' }] }],
    footer: 'DC-B が持ち続ける U が残留オブジェクトで、通常の複製では削除が伝わらない' },

  { id: '03-data-store-32', title: '厳密な複製整合性が決める DC-A の動作', message: '有効なら受信を止めてイベント 1988を記録し、無効なら U を作り直してフォレストに戻す',
    blocks: [
      { type: 'grid', groups: [{ title: 'DC-B が更新を送ったとき', cols: 2, rowHeight: 120, items: [
        { name: 'DC-A は U を持たない', detail: 'DC-B が更新を送る\n削除の情報も残っていない', icon: S },
        { name: '追加した DC の既定値', detail: 'Windows Server 2003以降で作ったフォレスト：有効\nWindows 2000 Server で作ったフォレスト：無効\n機能レベルを上げても変わらない', icon: 'settings' }] }] },
      { type: 'compare', panels: [
        { title: '厳密な複製整合性が有効（はい）', flow: [{ title: 'U を作り直さない', detail: 'その送信元からのその NC の受信を止める\nイベント 1988を記録する' }], result: { ok: true, title: 'U が残るのは送信元の DC-B', detail: 'イベントに示された送信元・NC・\nオブジェクトの GUID で判断する' } },
        { title: '厳密な複製整合性が無効（いいえ）', flow: [{ title: 'U を作り直す', detail: '送信元にオブジェクト全体を要求する' }], result: { ok: false, title: '削除したはずの U がフォレストに戻る', detail: '送信元の DC-B の U が再び広がる' } }
      ] }] },

  { id: '03-data-store-33', title: 'ファントムとインフラストラクチャマスター', message: '参照先の変化を見つけると更新を作ってすぐ削除し、複製でほかの DC へ届ける',
    blocks: [{ type: 'lanes', lanes: [{ id: 'g', title: 'GC', icon: 'database' }, { id: 'i', title: 'インフラストラクチャマスター', icon: 'link' }, { id: 'o', title: '同じドメインのほかの DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'g', row: 0, title: '参照先の最新の情報', detail: '他のドメインの\nオブジェクトを持つ' },
        { id: 'i0', lane: 'i', row: 0, title: '情報を比べる', detail: '自分のファントムと\nGC の情報を比べる' },
        { id: 'i1', lane: 'i', row: 1, title: '更新を作る', detail: '参照先が変わっていれば\ninfrastructureUpdate を\n作ってすぐに削除する' },
        { id: 'o1', lane: 'o', row: 1, title: 'ファントムを更新する', detail: 'tombstone を複製で\n受け取り、その内容で\n自分のファントムを更新' }],
      links: [{ from: 'c0', to: 'i0', label: '最新の情報', n: '1' }, { from: 'i0', to: 'i1', n: '2' }, { from: 'i1', to: 'o1', label: '複製', n: '3' }] }],
    footer: 'インフラストラクチャマスターが GC でもあると、ファントムが古いまま残る\nファントムを作らず更新の要否にも気づかないので、GC でない DC のファントムが更新されない' },

  { id: '03-data-store-34', title: '回収した空間はファイルの中に残る', message: 'ガベージコレクションでもファイルは縮まず、縮むのはオフラインのデフラグの後',
    blocks: [
      { type: 'topology', groups: [
        { id: 'k1', title: 'ガベージコレクションの前', icon: 'database', nodes: [{ id: 's1a', title: '使用中のデータ' }, { id: 's1b', title: '寿命が過ぎた tombstone' }] },
        { id: 'k2', title: 'ガベージコレクションと\nオンラインのデフラグの後', icon: 'database', nodes: [{ id: 's2a', title: '使用中のデータ' }, { id: 's2b', title: '内部の空き' }] },
        { id: 'k3', title: 'オフラインのデフラグの後', icon: 'database', nodes: [{ id: 's3a', title: '使用中のデータ' }] }
      ], links: [{ from: 's1b', to: 's2b', label: 'ガベージコレクション' }, { from: 's2a', to: 's3a', label: 'オフラインのデフラグ' }] },
      { type: 'grid', groups: [{ title: 'ファイルの大きさが変わるとき', cols: 3, rowHeight: 100, items: [
        { name: '削除の情報が残る', detail: '保持期間が過ぎるまで\n複製のために保持する', icon: 'clock' },
        { name: 'ファイルは縮まない', detail: '空きは後から追加する\nデータに使われる', icon: 'file' },
        { name: 'ファイルを作り直す', detail: 'AD DS を止めて実行する\n縮む量は断片化による', icon: 'hammer' }] }] }
    ] },

  { id: '03-data-store-35', title: 'クォータを判定する DC', message: 'クォータを判定するのは元の更新を受け付ける DC-A だけで、DC-B は同じ上限では拒否しない',
    blocks: [{ type: 'topology', groups: [
      { id: 'c', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl', title: '作成を要求', detail: '新しいオブジェクト' }] },
      { id: 'ga', title: 'DC-A：元の更新を\n受け付ける', icon: S, nodes: [
        { id: 'q', title: '実効の\nクォータを\n超えるか' }] },
      { id: 'gr', title: 'DC-A の判定結果', icon: S, nodes: [
        { id: 'rj', title: '拒否する', detail: '超えた更新は\n受け付けない', tone: 'ng' },
        { id: 'ac', title: '受け付ける', detail: '上限の範囲内なら\nコミットする', tone: 'ok' }] },
      { id: 'gb', title: 'DC-B：複製で\n受け取る', icon: S, nodes: [{ id: 'rv', title: '拒否しない', detail: '同じ上限では\n判定しない\n使用量の記録は進む', tone: 'ok' }] }
    ], links: [{ from: 'cl', to: 'q', label: '要求' }, { from: 'q', to: 'rj', label: 'はい' }, { from: 'q', to: 'ac', label: 'いいえ' }, { from: 'ac', to: 'rv', label: '複製' }] }],
    footer: 'クォータを判定するのは元の更新を受け付ける DC だけで、複製で届いた更新は同じ上限で拒否されない' },

  { id: '03-data-store-36', title: 'lastLogon と lastLogonTimestamp の違い', message: 'lastLogon は認証を処理した DC にだけ残り、lastLogonTimestamp は複製で他の DC に届く',
    blocks: [{ type: 'lanes', lanes: [{ id: 'a', title: 'dc01：認証を処理した DC', icon: S }, { id: 'b', title: 'dc02', icon: S }],
      steps: [
        { id: 'a0', lane: 'a', row: 0, title: '認証の前', detail: 'lastLogon：1601/01/01 9:00:00\nlastLogonTimestamp：空' },
        { id: 'b0', lane: 'b', row: 0, title: '認証の前', detail: 'lastLogon：1601/01/01 9:00:00\nlastLogonTimestamp：空' },
        { id: 'a1', lane: 'a', row: 1, title: '接続の後', detail: 'lastLogon：14:27:29\nlastLogonTimestamp：14:27:29' },
        { id: 'b1', lane: 'b', row: 1, title: '接続の後', detail: 'lastLogon：1601/01/01 9:00:00\nlastLogonTimestamp：空' },
        { id: 'a2', lane: 'a', row: 2, title: '複製の後', detail: 'lastLogon：14:27:29\nlastLogonTimestamp：14:27:29' },
        { id: 'b2', lane: 'b', row: 2, title: '複製の後', detail: 'lastLogon：1601/01/01 9:00:00\nlastLogonTimestamp：14:27:29', tone: 'ok' }],
      links: [{ from: 'a0', to: 'a1', label: 'net use で接続', n: '1' }, { from: 'a1', to: 'a2' }, { from: 'b0', to: 'b1' }, { from: 'b1', to: 'b2' }, { from: 'a2', to: 'b2', label: 'lastLogonTimestamp を複製', n: '2' }] }],
    footer: '値はユーザー helpdesk01で読み取った例である' },

  { id: '03-data-store-37', title: 'ファイルのコピーと AD に対応したバックアップ', message: '動作中の ntds.dit はふつうのコピーでは使えず、AD に対応したバックアップが復元に使える',
    blocks: [
      { type: 'grid', groups: [{ title: '動作中の DB', cols: 1, rowHeight: 80, items: [{ name: 'ntds.dit（動作中）', detail: 'ESE が開いて使い、バックアップの間も変更が続く', icon: 'database' }] }] },
      { type: 'compare', panels: [
        { title: 'ふつうのファイルコピー', sub: 'コピー', flow: [{ title: 'Copy-Item でコピーする', detail: '使用中のエラーで失敗する\nesentutl /mh でもヘッダーを読めない', tone: 'ng' }], result: { ok: false, title: '写し取れたとしても', detail: 'DB のイメージがログ・メタデータと\n組にならず、復元に使えない' } },
        { title: 'AD に対応したバックアップ', sub: 'バックアップ', flow: [{ title: '整合した状態を取り出す', detail: 'システム状態のバックアップなど\n動作中の DB から取る' }], result: { ok: true, title: 'イメージとログが組になる', detail: '復元に使える\n復元で invocation ID を更新する処理が動く' } }
      ] }] },

  { id: '03-data-store-38', title: '回復の用語：ESE の層と AD の層', message: '回復の用語は ESE の層と AD の層に分かれ、対象・目的・誤解しやすい点が違う',
    blocks: [{ type: 'grid', groups: [
      { title: 'ESE の層：DB とログ', cols: 3, rowHeight: 110, items: [
        { name: 'Soft 回復', detail: '対象：DB と必要なログの組\n目的：異常終了後の整合\n誤解：物理破損の万能修復', icon: 'rotate-ccw' },
        { name: 'Hard 回復', detail: '対象：戻した DB とログ\n目的：復元セットの整合\n誤解：壊れた DB の強制修復', icon: 'history' },
        { name: 'DB repair', detail: '対象：破損したデータ\n目的：損失を承知で開く\n誤解：通常のログの再生', icon: 'wrench' }] },
      { title: 'AD の層：複製とデータ', cols: 3, rowHeight: 110, items: [
        { name: '非 authoritative 復元', detail: '対象：DC のバックアップ\n目的：ほかのレプリカに追いつく\n誤解：古い値を全体へ優先', icon: 'download' },
        { name: 'authoritative 復元', detail: '対象：選んだ復元データ\n目的：複製で優先させる\n誤解：ESE の hard 回復と同じ', icon: 'shield-check' },
        { name: 'フォレスト回復', detail: '対象：信頼できる全体の計画\n目的：ドメインと役割を再建\n誤解：DB ファイルの交換', icon: 'trees' }] }
    ] }], footer: 'AD に対応した回復には、ESE の回復に加えて、DSA と複製の側の処理が要る' },

  { id: '03-data-store-39', title: 'DC が起動してサービスを広告するまで', message: 'DC は8つの段階を順に進み、段階ごとに確かめることと典型的な失敗が違う',
    blocks: [{ type: 'steps', steps: [
      { title: '1. OS とストレージ', detail: '確認：DB とログに届くか\n失敗：空き不足・権限・I/O' },
      { title: '2. ESE の初期化', detail: '確認：必要なログとヘッダー\n失敗：Dirty Shutdown・\nログ不足' },
      { title: '3. DSA の初期化', detail: '確認：スキーマ・NC・設定\n失敗：不整合な定義・\nデータ不足' },
      { title: '4. 複製', detail: '確認：初期受信とパートナー\n失敗：DNS・RPC・長期の分断' }] },
    { type: 'steps', steps: [
      { title: '5. FSMO', detail: '確認：所有者と必要な NC の同期\n失敗：役割を開始できない' },
      { title: '6. GC', detail: '確認：部分 NC と準備\n失敗：一部ドメインの同期不足' },
      { title: '7. DNS と Netlogon', detail: '確認：サービス SRV の広告\n失敗：登録失敗・古いレコード' },
      { title: '8. クライアント', detail: '確認：Locator・バインド・認証\n失敗：サイト・キャッシュ・\nTLS・ACL' }] }],
    footer: 'ntds.dit を開けただけでは、DC のすべての機能の準備は整わない', footerStrong: true }
];
