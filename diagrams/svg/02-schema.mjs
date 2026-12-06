// 第2章 スキーマの図（svgfig の型による定義）。中身は diagrams/src/02-schema.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '02-schema-05', title: '定義と実体は別の NC にある', message: 'user クラスの定義はスキーマ NC に、Administrator の実体はドメイン NC にある',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'sn', title: 'スキーマ NC（定義）', icon: 'database', nodes: [
        { id: 'dUser', title: 'user クラスの定義', detail: 'classSchema のオブジェクト\n持てる属性と置ける親を定める', icon: 'file-text' },
        { id: 'dPerson', title: 'person クラスの定義', detail: 'user の既定の分類が\n指す定義', icon: 'file-text' }] },
      { id: 'dn', title: 'ドメイン NC（実体）', icon: 'database', nodes: [
        { id: 'inst', title: 'Administrator', detail: 'DN：CN=Administrator,CN=Users,…\nsAMAccountName：Administrator\nprimaryGroupID：513\nobjectClass：top・person・\n　organizationalPerson・user\nobjectCategory：CN=Person,…', icon: 'user' }] }
    ], links: [{ from: 'inst', to: 'dUser', label: 'objectClass', dash: true }, { from: 'inst', to: 'dPerson', label: 'objectCategory', dash: true }] }],
    footer: '定義には、個々のユーザーの値がない。名前・SID・ログオン名などの値は、ドメイン NC の各実体に保存される。破線は参照を表す', footerStrong: true },

  { id: '02-schema-01', title: 'スキーマ定義と実体操作の分離', message: 'DSA がスキーマ NC の定義をキャッシュに読み込み、Add や Modify を検証する',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'cg', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cli', title: 'LDAP クライアント', detail: 'Add / Modify\n操作主体と入力値', icon: 'monitor' }] },
      { id: 'dsa', title: 'ドメインコントローラー（DC）\nDSA（メモリー上）', icon: S, nodes: [
        { id: 'val', title: '操作の検証', detail: 'スキーマ・ACL・制約\n受理または拒否', icon: 'shield-check' },
        { id: 'cache', title: 'スキーマキャッシュ', detail: '型・必須／任意属性\n配置・リンクの規則', icon: 'layers' }] },
      { id: 'disk', title: 'ドメインコントローラー（DC）\nntds.dit（ディスク上）', icon: 'database', nodes: [
        { id: 'inst', title: '実体の属性値', detail: 'ユーザーなど（ドメイン NC）\nDB 層と ESE が保存', icon: 'user' },
        { id: 'sn', title: 'スキーマ NC', detail: 'classSchema\nattributeSchema', icon: 'file-text' },
        { id: 'abs', title: '抽象スキーマ', detail: 'subSchema の Aggregate\n定義の集約ビュー', icon: 'list-checks' }] }
    ], links: [{ from: 'cli', to: 'val', label: '要求' }, { from: 'val', to: 'inst', label: '受理時' }, { from: 'sn', to: 'cache', label: '解釈' }, { from: 'cache', to: 'val', label: '規則' }, { from: 'sn', to: 'abs', label: '集約表示' }] }],
    footer: '保存と更新は別の段階：ディスクへの保存と、キャッシュの更新', footerStrong: true },

  { id: '02-schema-04', title: 'rootDSE からスキーマの定義を見つける', message: 'rootDSE は schemaNamingContext でスキーマ NC を、subschemaSubentry で抽象スキーマを指す',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'rd', title: 'rootDSE（接続先の DC が公開）', icon: S, nodes: [
        { id: 'a', title: 'schemaNamingContext', detail: 'スキーマ NC の場所', icon: 'search' },
        { id: 'b', title: 'subschemaSubentry', detail: '抽象スキーマの場所', icon: 'search' },
        { id: 'rn', title: '恒久的なオブジェクトではない', detail: '接続先の DSA が公開する特殊なエントリ', icon: 'circle-alert' }] },
      { id: 'sc', title: 'スキーマ NC\n（ディスク上の正式な定義）', icon: 'database', nodes: [
        { id: 'c', title: '定義オブジェクト', detail: 'classSchema\nattributeSchema', icon: 'file-text' },
        { id: 'd', title: '抽象スキーマ', detail: 'Aggregate から主要な定義を読む\nインデックスなどの詳細は個別の定義へ', icon: 'list-checks' }] }
    ], links: [{ from: 'a', to: 'c', label: '参照先', dash: true }, { from: 'b', to: 'd', label: '参照先', dash: true }, { from: 'c', to: 'd', label: '一部を集約', dash: true }] }],
    footer: '定義とキャッシュは別：DSA が処理に使うメモリー上のスキーマキャッシュは、この2つの読み取り先とは別である', footerStrong: true },

  { id: '02-schema-06', title: '属性定義の識別子と使う場面', message: '属性定義の5つの識別子を、使う場面と取り違えやすい点とともに並べる',
    blocks: [{ type: 'matrix', labelWidth: 290, rowHeight: 100, columns: [{ title: '識別子（属性定義の項目）' }, { title: '使う場面' }, { title: '取り違えやすい点' }],
      rows: [
        { title: 'cn', cells: ['スキーマオブジェクトの名前', 'スキーマ NC のオブジェクト名（RDN）', 'LDAP の属性名と違う場合がある'] },
        { title: 'lDAPDisplayName', cells: ['LDAP クライアントの指定名', 'LDAP クライアントが指定する名前', 'クラスや属性の名前と重ならない'] },
        { title: 'attributeID', cells: ['属性を識別する OID', 'OID の番号空間で属性を識別する', '値の保存先の GUID ではない'] },
        { title: 'schemaIDGUID', cells: ['属性定義の GUID', 'ACE が属性を指す GUID', 'インスタンスの objectGUID とは別'] },
        { title: 'attributeSecurityGUID', cells: ['property set の GUID', 'ACE が集合の全属性を指す GUID', 'その属性専用の GUID とは限らない'] }
      ] }] },

  { id: '02-schema-07', title: 'forward リンクと back リンク', message: 'member に保存した値から、ユーザー側の memberOf が計算で現れる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g1', title: 'グループ Sales Staff', icon: 'user', nodes: [{ id: 'mem', title: 'member（forward）', detail: 'linkID 2\nCN=sales01,OU=Sales,…', icon: 'link', tone: 'ok' }] },
      { id: 'g2', title: 'ユーザー sales01', icon: 'user', nodes: [
        { id: 'mof', title: 'memberOf（back）', detail: 'linkID 3\nCN=Sales Staff,OU=Sales,…', icon: 'link' },
        { id: 'pgid', title: 'primaryGroupID', detail: '513：Domain Users を指す\nmemberOf には現れない', icon: 'hash' }] },
      { id: 'g3', title: 'プライマリグループ', icon: 'user', nodes: [{ id: 'dom', title: 'Domain Users', detail: 'プライマリグループ', icon: 'user' }] }
    ], links: [{ from: 'mem', to: 'mof', label: '計算で現れる' }, { from: 'pgid', to: 'dom', label: '513 を指す', dash: true }] }],
    footer: 'back リンクは保存されず、forward リンクの値から計算される。linkID は forward が偶数、back は 1 を加えた奇数\nmember 2 と memberOf 3、manager 42 と directReports 43。緑は保存された値、灰色は計算された値', footerStrong: true },

  { id: '02-schema-08', title: '検索・複製・保護の設定は別々', relabel: { '索引も必要': 'インデックスも必要' }, message: 'インデックス・ANR・機密は searchFlags の別々のビットで、GC への複製は別の属性で決まる',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'sf', title: '設定（searchFlags のビットを重ねる／\nGC への複製）', icon: 'settings', nodes: [
        { id: 'idx', title: 'インデックス', detail: 'searchFlags の 0x1', icon: 'search' },
        { id: 'anr', title: 'ANR', detail: 'searchFlags の 0x4', icon: 'search' },
        { id: 'cnf', title: '機密', detail: 'searchFlags の 0x80', icon: 'lock-keyhole' },
        { id: 'pas', title: 'GC への複製', detail: 'isMemberOfPartialAttributeSet', icon: 'refresh-cw' }] },
      { id: 'ef', title: '作用する場所', icon: 'layers', nodes: [
        { id: 'e1', title: '候補を絞る', detail: '各 DC が自分のインデックスを作る', icon: 'list-checks' },
        { id: 'e2', title: '名前をまとめて検索', detail: '複数の名前属性を1つの条件で', icon: 'search' },
        { id: 'e3', title: '読み取りの条件を加える', detail: 'CONTROL_ACCESS の権限も求める', icon: 'key-round' },
        { id: 'e4', title: '他ドメインの GC に値を配る', detail: 'GC の部分レプリカ', icon: 'database' }] }
    ], links: [{ from: 'idx', to: 'e1' }, { from: 'anr', to: 'e2' }, { from: 'cnf', to: 'e3' }, { from: 'pas', to: 'e4' }, { from: 'anr', to: 'idx', label: 'インデックスも必要', dash: true }] }] },

  { id: '02-schema-09', title: 'searchFlags の各ビットと値 13 の内訳', message: '値 13 は 0x1（属性インデックス）、0x4（ANR）、0x8（tombstone への保持）の和',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'hi', title: '下位 8ビットのうち\n0x10〜0x80', icon: 'layers', nodes: [
        { id: 'b0', title: '0x80', detail: '機密\n追加の読み取り権限' },
        { id: 'b1', title: '0x40', detail: 'VLV 向けのインデックス\n（2008 以降）' },
        { id: 'b2', title: '0x20', detail: 'タプルインデックス\n中間一致などに' },
        { id: 'b3', title: '0x10', detail: 'コピー時の値保持\nツールへのヒント' }] },
      { id: 'lo', title: '下位 8ビットのうち 0x01〜0x08\n（緑が値 13 で立つビット）', icon: 'layers', nodes: [
        { id: 'b4', title: '0x08', detail: 'tombstone への保持\n削除後も残す属性', tone: 'ok' },
        { id: 'b5', title: '0x04', detail: 'ANR に参加\n0x1 のインデックスも必要', tone: 'ok' },
        { id: 'b6', title: '0x02', detail: 'コンテナーと\n属性のインデックス' },
        { id: 'b7', title: '0x01', detail: '属性インデックス\n値から候補を探す', tone: 'ok' }] },
      { id: 'sm', title: '値 13（0xD）', icon: 'hash', nodes: [{ id: 'sum', title: 'sAMAccountName の\nsearchFlags は 13（0xD）', detail: '0x8（tombstone への保持）\n＋ 0x4（ANR）\n＋ 0x1（属性インデックス）の和', tone: 'ok' }] }
    ], links: [{ from: 'b4', to: 'sum' }, { from: 'b5', to: 'sum' }, { from: 'b7', to: 'sum' }] }],
    footer: 'searchFlags は複数のビットを重ねた整数で、図は下位 0x01〜0x80。上位には 0x100・0x200 などもある' },

  { id: '02-schema-10', title: '値が見えない・書けない・残る理由', message: '値が見えない理由と、読み書き・保存に条件がある属性を分けて並べる',
    blocks: [{ type: 'grid', groups: [
      { title: 'その場所に値がない', cols: 4, rowHeight: 130, items: [
        { name: '非複製', detail: 'DC ごとに自分の値を持つ\n例：lastLogon', icon: 'server' },
        { name: '計算属性', detail: '要求のたびに計算して返す\n例：canonicalName', icon: 'gauge' },
        { name: 'PAS に含まれない', detail: '他ドメインの GC 部分\nレプリカに配らない', icon: 'database' },
        { name: 'RODC のフィルター', detail: '読み取り専用の拠点への\n配布を制限する', icon: 'shield' }] },
      { title: '値はあるが、読み書きや保存に条件がある', tone: 'weak', cols: 3, rowHeight: 130, items: [
        { name: 'system-only', detail: 'クライアントの通常の\n更新を制限する', icon: 'lock-keyhole' },
        { name: 'confidential', detail: '読み取りに追加の\n権限を求める', icon: 'key-round' },
        { name: 'tombstone への保持', detail: '削除後も限られた情報\nとして残る', icon: 'trash' }] }
    ] }],
    footer: '値が見えないときは、問い合わせたサーバーのレプリカの種類と、読んだ主体や操作も調べる', footerStrong: true },

  { id: '02-schema-11', title: '属性定義の項目が働く段階', message: 'DSA は名前の解決、値の検証、認可の順に属性定義の項目を使い、最後に保存する',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '名前の解決', detail: 'LDAP 名から\n属性を特定する' },
      { title: '値の検証', detail: '型・個数・範囲を\n調べる' },
      { title: '認可', detail: '操作を許すか\n判断する' },
      { title: '保存', detail: 'データベース層が\n値を書き込む' }],
      responsesTitle: '各段階で使う属性定義の項目',
      responses: [
        { title: '使う項目', detail: 'lDAPDisplayName\nattributeID' },
        { title: '使う項目', detail: 'attributeSyntax\noMSyntax\noMObjectClass\nisSingleValued\nrangeLower\nrangeUpper\nisDefunct' },
        { title: '使う項目', detail: 'schemaIDGUID\nattributeSecurityGUID\nsystemOnly\nnTSecurityDescriptor' },
        { title: '保存での制約', detail: 'ESE の列として保存\nレコードや通信の\n上限に当たる場合がある' }] }],
    footer: '検索と複製の項目は、この順序とは別に働く：インデックス・ANR は searchFlags、複製は isMemberOfPartialAttributeSet・systemFlags・linkID', footerStrong: true },

  { id: '02-schema-12', title: 'クラス定義が決める4つのこと', message: 'classSchema は識別の項目に加え、継承元・属性・置ける親・既定値を決める',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'hg', title: 'クラスの定義', icon: 'file-text', nodes: [{ id: 'hub', title: 'classSchema', detail: 'governsID\nクラスの OID\nlDAPDisplayName\nLDAP で使うクラス名\nschemaIDGUID\nACE で使う GUID\nobjectClassCategory\n構造・抽象・補助などの種類\nisDefunct\n無効化の状態', icon: 'file-text' }] },
      { id: 'kg', title: '定める内容', icon: 'list-checks', nodes: [
        { id: 'k1', title: '継承元', detail: 'subClassOf：直接の親\nauxiliaryClass：補助クラス', icon: 'folder-tree' },
        { id: 'k2', title: '持てる属性', detail: 'mustContain：必須の属性\nmayContain：任意の属性', icon: 'list-checks' },
        { id: 'k3', title: '置ける場所', detail: 'possSuperiors：置ける親\nrDNAttID：命名に使う属性', icon: 'map-pin' },
        { id: 'k4', title: '新規作成時の既定', detail: 'defaultSecurityDescriptor\ndefaultObjectCategory', icon: 'settings' }] }
    ], links: [{ from: 'hub', to: 'k1', dash: true }, { from: 'hub', to: 'k2', dash: true }, { from: 'hub', to: 'k3', dash: true }, { from: 'hub', to: 'k4', dash: true }] }],
    footer: 'mustContain などには、system 側の対の項目（systemMustContain など）がある。実効的な定義では、system 側の値も合わせて使う', footerStrong: true },

  { id: '02-schema-13', title: 'クラスの4つの種類', message: 'objectClassCategory は 0 が 88 クラス、1 が構造、2 が抽象、3 が補助を表す',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ga', title: '継承される側', icon: 'folder-tree', nodes: [{ id: 'kab', title: '抽象クラス', detail: 'objectClassCategory：2\n共通の定義を提供する\n例：top', icon: 'layers' }] },
      { id: 'gm', title: '実体の種類を定める', icon: 'user', nodes: [{ id: 'kst', title: '構造クラス', detail: 'objectClassCategory：1\n実体オブジェクトの\n種類を定める\n例：user、computer', icon: 'user' }] },
      { id: 'gx', title: '属性を足す側・古い分類', icon: 'plug', nodes: [
        { id: 'kau', title: '補助クラス', detail: 'objectClassCategory：3\n追加の属性群を提供する\n例：ipHost', icon: 'plug' },
        { id: 'k88', title: '88 クラス', detail: 'objectClassCategory：0\n古い X.500 の\nカテゴリ', icon: 'file-text' }] }
    ], links: [{ from: 'kst', to: 'kab', label: '継承', dash: true }, { from: 'kst', to: 'kau', label: '関連づけ', dash: true }] }],
    footer: 'Category 1 と Category 2 は、objectClassCategory とは別の分類。ベーススキーマの定義か、後から加えた拡張の定義かを分ける（systemFlags の 0x10）', footerStrong: true },

  { id: '02-schema-03', title: 'クラスの継承とディレクトリ上の配置', message: 'computer は user の定義を継承するが、実体は user の下ではなく OU などの下に置く',
    blocks: [{ type: 'topology', gap: 180, groups: [
      { id: 'cl', title: 'クラスの継承（subClassOf）', icon: 'folder-tree', nodes: [
        { id: 'computer', title: 'computer', icon: 'monitor' }, { id: 'user', title: 'user', icon: 'user' },
        { id: 'orgp', title: 'organizationalPerson', icon: 'user' }, { id: 'person', title: 'person', icon: 'user' }] },
      { id: 'tr', title: 'ディレクトリの木\n（実体の配置の例）', icon: 'folder-tree', nodes: [
        { id: 'ou', title: 'OU=Sales', detail: 'organizationalUnit の実体', icon: 'folder-tree' }] },
      { id: 'ch', title: '配下の実体', icon: 'folder-tree', nodes: [
        { id: 'u1', title: 'sales01', detail: 'user の実体', icon: 'user' },
        { id: 'c1', title: 'SRV01', detail: 'computer の実体', icon: 'monitor' }] }
    ], links: [
      { from: 'computer', to: 'user', label: 'subClassOf', dash: true }, { from: 'user', to: 'orgp', label: 'subClassOf', dash: true }, { from: 'orgp', to: 'person', label: 'subClassOf', dash: true },
      { from: 'ou', to: 'u1', label: '配下', dash: true }, { from: 'ou', to: 'c1', label: '配下', dash: true }] },
      { type: 'grid', groups: [{ title: 'computer を置ける親（user は含まれない）', tone: 'weak', cols: 1, rowHeight: 90, items: [{ name: 'container・domainDNS・organizationalUnit', detail: 'possSuperiors に並ぶクラス', icon: 'list-checks' }] }] }],
    footer: '継承元のクラスと、実体を置く親は別：computer は user を継承するが、実体は user の下に置かない', footerStrong: true },

  { id: '02-schema-14', title: '補助クラスの2つの関連づけ', message: '静的な関連づけは全実体が、動的な関連づけは補助クラスを付けた実体だけが補助属性を使える',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'gs', title: '静的な関連づけ\n（クラスの\n定義に付ける）', icon: 'link', nodes: [{ id: 'cs', title: '構造クラス\n（例：computer）', detail: 'auxiliaryClass に\n補助クラス\n（例：ipHost）を\n関連づける', icon: 'layers' }] },
      { id: 'gso', title: '静的：実体のすべてが\n補助属性を使える', icon: 'user', nodes: [
        { id: 'sA', title: 'オブジェクト A', detail: '補助属性を使える', icon: 'monitor', tone: 'ok' },
        { id: 'sB', title: 'オブジェクト B', detail: '補助属性を使える', icon: 'monitor', tone: 'ok' },
        { id: 'sC', title: 'オブジェクト C', detail: '補助属性を使える', icon: 'monitor', tone: 'ok' }] },
      { id: 'gdo', title: '動的：補助クラスを\n付けた実体だけが\n使える', icon: 'user', nodes: [
        { id: 'dA', title: 'オブジェクト A', detail: '補助クラスを\n付けていない', icon: 'monitor' },
        { id: 'dB', title: 'オブジェクト B', detail: '補助クラスを付けた\n補助属性を使える', icon: 'monitor', tone: 'ok' },
        { id: 'dC', title: 'オブジェクト C', detail: '補助クラスを\n付けていない', icon: 'monitor' }] },
      { id: 'gd', title: '動的な関連づけ\n（オブジェクト\nごとに付ける）', icon: 'link', nodes: [{ id: 'cd', title: '構造クラス', detail: '定義には補助クラスを\n関連づけない', icon: 'layers' }] }
    ], links: [{ from: 'cs', to: 'sA', dash: true }, { from: 'cs', to: 'sB', dash: true }, { from: 'cs', to: 'sC', dash: true }, { from: 'cd', to: 'dA', dash: true }, { from: 'cd', to: 'dB', dash: true }, { from: 'cd', to: 'dC', dash: true }] }],
    footer: '動的補助クラスを使える条件：フォレストのすべての DC が Windows Server 2003 以降で、\nフォレスト機能レベルが Windows Server 2003 以上', footerStrong: true },

  { id: '02-schema-15', title: '実効的な必須・任意属性の求め方', message: 'クラス自身・継承元・補助クラスの定義を合成して、実効の必須属性と任意属性を求める',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gi', title: '合成する定義', icon: 'layers', nodes: [
        { id: 's1', title: 'クラス自身', detail: '必須・任意の属性\n（system 側を含む）', icon: 'file-text' },
        { id: 's2', title: '継承元のクラス', detail: 'subClassOf を top まで\nたどった各クラス', icon: 'folder-tree' },
        { id: 's3', title: '補助クラス', detail: 'auxiliaryClass と\nsystemAuxiliaryClass', icon: 'plug' }] },
      { id: 'gm', title: '合成', icon: 'workflow', nodes: [{ id: 'mg', title: '合成する', detail: '和集合をとる\n\n同じ属性は\n1つにまとめる\n\n名前の文字列でなく\n属性の正式な定義で\n重複を除く', icon: 'workflow' }] },
      { id: 'gr', title: '求める結果', icon: 'list-checks', nodes: [
        { id: 'r1', title: '実効の必須属性', detail: '各クラスの mustContain と\nsystemMustContain の和集合', icon: 'list-checks' },
        { id: 'r2', title: '実効の任意属性', detail: '各クラスの mayContain と\nsystemMayContain の和集合', icon: 'list-checks' }] }
    ], links: [{ from: 's1', to: 'mg' }, { from: 's2', to: 'mg' }, { from: 's3', to: 'mg' }, { from: 'mg', to: 'r1' }, { from: 'mg', to: 'r2' }] }],
    footer: '配置できる親（possSuperiors）は別の規則：上位の構造クラスと抽象クラスからは継承されるが、補助クラスからは継承されない', footerStrong: true },

  { id: '02-schema-16', title: 'objectClass と objectCategory の違い', message: 'objectClass=user はコンピューターも返し、objectCategory を組み合わせるとユーザーだけを返す',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'ob', title: 'コンピューター SRV01 の属性', icon: 'monitor', nodes: [
        { id: 'oc', title: 'objectClass（多値）', detail: 'top, person,\norganizationalPerson,\nuser, computer', icon: 'list-checks' },
        { id: 'ot', title: 'objectCategory\n（単一値）', detail: 'CN=Computer,CN=Schema,…', icon: 'tag' }] },
      { id: 'qg', title: '検索条件', icon: 'search', weight: 1.4, nodes: [
        { id: 'q1', title: '(objectClass=user)', detail: '分類を問わず、objectClass に\nuser を含む', icon: 'search' },
        { id: 'q2', title: '(&(objectCategory=person)\n(objectClass=user))', detail: '分類が person で、objectClass に\nuser を含む', icon: 'search' },
        { id: 'q3', title: '(objectCategory=computer)', detail: '分類が computer', icon: 'search' }] },
      { id: 'rg', title: '結果', icon: 'list-checks', nodes: [
        { id: 'r1', title: '両方を返す', detail: 'ユーザーとコンピューター', icon: 'user', tone: 'warn' },
        { id: 'r2', title: 'ユーザーだけ', detail: 'person 分類の実体', icon: 'user', tone: 'ok' },
        { id: 'r3', title: 'コンピューターだけ', detail: 'computer 分類の実体', icon: 'monitor', tone: 'ok' }] }
    ], links: [{ from: 'q1', to: 'r1', label: '結果' }, { from: 'q2', to: 'r2', label: '結果' }, { from: 'q3', to: 'r3', label: '結果' }] }] },

  { id: '02-schema-17', title: 'Add が受理される条件', message: 'Add は構造規則・内容規則・アクセス制御の3つをすべて満たすと受理される',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'ga', title: '要求', icon: 'send', nodes: [{ id: 'add', title: 'LDAP の Add', detail: '親の下に新しい\nオブジェクトを作る要求', icon: 'send' }] },
      { id: 'gc', title: '3つの規則（すべて満たす）', icon: 'list-checks', weight: 1.4, nodes: [
        { id: 'c1', title: '構造規則：何の下に作れるか', detail: '親が possSuperiors に合う\nRDN が構文と長さに合う\n同じ親の中で名前が重ならない', icon: 'folder-tree' },
        { id: 'c2', title: '内容規則：どの属性を持てるか', detail: 'クラスの定義が接続先にある\n必須属性がそろっている\n許されない属性を含まない\nsystem 限定の属性は書かない', icon: 'file-text' },
        { id: 'c3', title: 'アクセス制御：作る権限があるか', detail: '親に子オブジェクトを作る権限\n（Create Child）がある\nスキーマの規則とは別に判定する', icon: 'key-round' }] },
      { id: 'gr', title: '結果', icon: 'circle-check', nodes: [{ id: 'res', title: '受理または拒否', detail: '3つをすべて満たすと\n受理し、データベース層へ\n進む。1つでも欠けると\n拒否する', icon: 'circle-check' }] }
    ], links: [{ from: 'add', to: 'c1' }, { from: 'add', to: 'c2' }, { from: 'add', to: 'c3' }, { from: 'c1', to: 'res' }, { from: 'c2', to: 'res' }, { from: 'c3', to: 'res' }] }],
    footer: '1つでも欠けると拒否され、原因は規則ごとに分かれる' },

  { id: '02-schema-18', title: '同じ形の GUID が指すもの', message: 'objectGUID・schemaIDGUID・property set の GUID・rightsGuid は、同じ形でも指すものが違う',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g', title: '指す対象', icon: 'key-round', nodes: [
        { id: 'g1', title: 'objectGUID', detail: '個々のオブジェクト', icon: 'key-round' },
        { id: 'g2', title: 'schemaIDGUID', detail: '属性やクラスの定義', icon: 'key-round' },
        { id: 'g3', title: 'property set の GUID', detail: '属性の集合\n（attributeSecurityGUID）', icon: 'key-round' },
        { id: 'g4', title: 'rightsGuid', detail: '拡張権限の操作', icon: 'key-round' }] },
      { id: 'u', title: 'ACE での使い方と取り違えの結果', icon: 'shield-check', weight: 1.3, nodes: [
        { id: 'u0', title: '取り違えたとき', detail: 'schemaIDGUID と取り違えると、\nACE が意図した対象を指さない', icon: 'circle-alert' },
        { id: 'u1', title: 'ACE での使い方', detail: '属性の GUID を指定するとその属性だけ、\nクラスの GUID は子の作成・削除を許す対象', icon: 'shield-check' },
        { id: 'u2', title: 'ACE での使い方', detail: 'property set の GUID を指定すると、\n集合のすべての属性に効く', icon: 'shield-check' },
        { id: 'u3', title: 'ACE での使い方', detail: '拡張権限（操作）を指す GUID', icon: 'shield-check' }] }
    ], links: [{ from: 'g1', to: 'u0', dash: true }, { from: 'g2', to: 'u1', dash: true }, { from: 'g3', to: 'u2', dash: true }, { from: 'g4', to: 'u3', dash: true }] }],
    footer: 'どれも同じ形の GUID として表示されるが、指すものが違う。取り違えると、ACE は意図した対象に効かない', footerStrong: true },

  { id: '02-schema-19', title: '新しいオブジェクトの SD の決まり方', message: '作成時の SD の指定とクラスの既定の SD で DACL が決まり、どちらもなければ作成者のトークンが関係する',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gq', title: '判定', icon: 'list-checks', nodes: [
        { id: 'q1', title: '作成時に SD を指定したか', icon: 'search' },
        { id: 'q2', title: 'クラスに既定の SD があるか', detail: 'defaultSecurityDescriptor', icon: 'search' }] },
      { id: 'gr', title: '新しいオブジェクトの DACL', icon: 'shield-check', nodes: [
        { id: 'r1', title: '指定した SD と親の継承を合成する', detail: 'SE_DACL_PROTECTED などの条件に従う', icon: 'circle-check' },
        { id: 'r2', title: 'クラスの既定 DACL と親の継承を合成する', icon: 'circle-check' },
        { id: 'r3', title: '作成者のトークンの\n既定 DACL が関係する', icon: 'key-round' },
        { id: 'r4', title: 'DACL のないオブジェクト', detail: 'SDK の資料にある NULL DACL\n現行の MS-ADTS は AD DS で禁止', icon: 'ban', tone: 'warn' }] }
    ], links: [{ from: 'q1', to: 'r1', label: 'はい' }, { from: 'q1', to: 'q2', label: 'いいえ' }, { from: 'q2', to: 'r2', label: 'はい' }, { from: 'q2', to: 'r3', label: 'いいえ' }, { from: 'r3', to: 'r4', label: '指定・継承・既定のどれもない' }] },
      { type: 'grid', groups: [{ title: '空の DACL と NULL DACL の違い', tone: 'weak', cols: 2, rowHeight: 110, items: [
        { name: '空の DACL', detail: '許可の ACE が1つもなく\nどのアクセスも許可しない', icon: 'ban' },
        { name: 'NULL DACL', detail: 'DACL そのものがなく\nすべてのアクセスを許す', icon: 'circle-alert' }] }] }] },

  { id: '02-schema-22', title: 'データの整合を守る層', message: '整合はスキーマ、ESE、複製の3つの層が分担して守り、業務の規則はスキーマだけでは保証できない',
    blocks: [{ type: 'bands', rows: [
      { title: 'スキーマ', note: '', items: [{ name: '定義に反するものを防ぐ', detail: '未知のクラスや属性、構文や値域に反する値、\n許されない配置、定義どうしの依存の破壊を防ぐ', icon: 'file-text' }] },
      { title: 'ESE', note: '', items: [{ name: '保存の整合を支える', detail: 'トランザクションと、一台の DC の中での保存の整合を支える', icon: 'database' }] },
      { title: '複製', note: '', items: [{ name: 'レプリカどうしを追随させる', detail: '変更の情報と競合の解決で、レプリカどうしを追随させる', icon: 'refresh-cw' }] },
      { title: '業務の規則（スキーマの外）', note: '', items: [{ name: 'スキーマだけでは保証できない', detail: '社員番号が実在の本人に対応すること、状態の移り変わりが正当なこと、二重登録がないこと', icon: 'circle-alert' }] }
    ] }] },

  { id: '02-schema-02', title: 'スキーマ更新の配布とローカル反映', message: 'スキーママスターが定義を受理し、各 DC へ複製され、DC ごとにキャッシュとインデックスが更新される',
    blocks: [{ type: 'lanes', lanes: [{ id: 'adm', title: '管理者', icon: 'user' }, { id: 'mg', title: 'スキーママスターの DC', icon: S }, { id: 'rp', title: '各 DC（GC・RODC を含む）', icon: S }],
      steps: [
        { id: 'a0', lane: 'adm', row: 0, title: '管理者', detail: '権限・依存順を確認' },
        { id: 'acc', lane: 'mg', row: 0, title: '定義を受理', detail: '検証：名前・OID・GUID\n保存先：スキーマ NC' },
        { id: 'rcv', lane: 'rp', row: 0, title: '定義を受け取る', detail: 'フォレスト全体に複製' },
        { id: 'loc', lane: 'rp', row: 1, title: 'メモリーとインデックスに反映', detail: 'キャッシュ・インデックスを更新\n完了する時点は\nDC ごとに異なる' },
        { id: 'test', lane: 'adm', row: 1, title: '実際の操作で検証', detail: '新しい定義を使えるか\n対象サイトの DC で確認' },
        { id: 'only', lane: 'mg', row: 2, title: '配布するのは定義', detail: 'インデックスファイルや全ユーザーの\n新しい属性値は作らない' }],
      links: [{ from: 'a0', to: 'acc', label: '変更要求', n: '1' }, { from: 'acc', to: 'rcv', label: '定義を複製', n: '2' }, { from: 'rcv', to: 'loc', label: 'ローカル処理', n: '3' }, { from: 'test', to: 'loc', label: '動作を確認', n: '4' }] }] },

  { id: '02-schema-20', title: '定義を追加する順序', message: '属性、クラス、クラスへの属性の追加、キャッシュの再読み込みの順に進める',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '属性を追加', detail: 'attributeSchema の\nオブジェクトを作る' },
      { title: 'クラスを追加', detail: 'classSchema の\nオブジェクトを作る' },
      { title: 'クラスに属性を加える', detail: '属性は OID で指定する\n（名前はキャッシュに\nまだない）' },
      { title: 'キャッシュの再読み込み', detail: 'schemaUpdateNow を\n要求する', tone: 'ok' }] }],
    footer: '先に作るのは、参照される側の定義：クラスが参照する属性、上位クラス、補助クラス、forward リンクの属性は、参照するクラスより先に作る', footerStrong: true },

  { id: '02-schema-21', title: 'スキーマキャッシュが更新される契機', message: '自動の更新・複製の受信後・schemaUpdateNow のいずれかで、定義がキャッシュに読み込まれる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gt', title: 'キャッシュを更新する\n3つの契機', icon: 'refresh-cw', nodes: [
        { id: 't1', title: '自動の更新', detail: '最後の変更の 5分後ごろ', icon: 'clock' },
        { id: 't2', title: '複製の受信後', detail: '受け取った変更を読み込む', icon: 'refresh-cw' },
        { id: 't3', title: 'schemaUpdateNow', detail: 'rootDSE に値 1 を書き込む', icon: 'terminal' }] },
      { id: 'dc', title: 'ドメインコントローラー（DC）', icon: S, nodes: [
        { id: 'dk', title: 'スキーマ NC の定義', detail: 'ディスク上（ntds.dit）', icon: 'database' },
        { id: 'ca', title: 'スキーマキャッシュ', detail: 'DSA がメモリーに持つ定義\n\n更新するまで、新しい\n定義を使わない\n\n更新すると、ディスクの\n定義が反映される', icon: 'layers' },
        { id: 'op', title: '操作の検証', detail: 'Add・Modify を\nキャッシュの定義に\n照らす', icon: 'shield-check' }] }
    ], links: [{ from: 't1', to: 'ca' }, { from: 't2', to: 'ca' }, { from: 't3', to: 'ca' }, { from: 'dk', to: 'ca', label: '読み込む' }, { from: 'ca', to: 'op', label: '使う' }] }],
    footer: 'キャッシュが更新されるまで、新しい定義は Add や Modify の検証に使われない' },

  { id: '02-schema-23', title: '無効化（defunct）した定義の状態と操作', message: '無効化した定義は残り、削除はできない。使う作成・変更・読み取りは拒否され、参照と実体の削除は行える',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ls', title: '定義の状態', icon: 'file-text', nodes: [
        { id: 'act', title: '有効な定義', detail: '新しい作成や変更で使える', icon: 'circle-check', tone: 'ok' },
        { id: 'def', title: '無効な定義（defunct）', detail: 'isDefunct が TRUE\n再有効化の前に識別子と依存先を調べる', icon: 'ban', tone: 'warn' },
        { id: 'del', title: '定義そのものの削除', detail: 'Schema Admins でも拒否される\n（Access is denied）', icon: 'trash', tone: 'ng' }] },
      { id: 'rs', title: '無効にした定義を使う\nオブジェクトへの操作', icon: 'list-checks', nodes: [
        { id: 'op0', title: '新しいオブジェクトの作成：拒否される', tone: 'ng' },
        { id: 'op1', title: '既存オブジェクトの変更：失敗する', tone: 'ng' },
        { id: 'op2', title: '無効属性の読取：拒否（FFL 2003以降）', tone: 'ng' },
        { id: 'op3', title: '無効属性の値削除：拒否（FFL 2003以降）', tone: 'ng' },
        { id: 'op4', title: '(objectClass=*) での参照：使える', tone: 'ok' },
        { id: 'op5', title: '既存オブジェクト自体の削除：使える', tone: 'ok' }] }
    ], links: [{ from: 'act', to: 'def', label: 'TRUE にする', dx: -70 }, { from: 'def', to: 'act', label: 'FALSE に戻す', dx: 70 }, { from: 'def', to: 'del', label: '削除を要求' }] }],
    footer: 'FFL Windows Server 2003 以降の現行環境での動作。赤は拒否される操作、緑は使える操作を表す' },

  { id: '02-schema-24', title: 'objectVersion と Windows Server 2025 の更新', message: 'objectVersion は 2016 が 87、2019・2022 が 88、2025 が 91',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'gv', title: 'スキーマ NC の objectVersion', icon: 'tag', nodes: [
        { id: 'v1', title: 'Windows Server 2016', detail: 'objectVersion：87', icon: S },
        { id: 'v2', title: 'Windows Server 2019・2022', detail: 'objectVersion：88', icon: S },
        { id: 'v3', title: 'Windows Server 2025', detail: 'objectVersion：91', icon: S }] },
      { id: 'gf', title: 'Windows Server 2025 の更新ファイル', icon: 'file-text', nodes: [
        { id: 's89', title: 'Sch89.ldf', detail: 'dMSA のクラス\n状態の属性\nサービスアカウントとのリンク', icon: 'file-text' },
        { id: 's90', title: 'Sch90.ldf', detail: 'msDS-JetDBPageSize\nmsDS-JetGetRecordSize3\n32k ページの任意機能', icon: 'file-text' },
        { id: 's91', title: 'Sch91.ldf', detail: 'extended rights の\n適用先の追加\nobjectVersion を 91 にする', icon: 'file-text' }] }
    ], links: [{ from: 'v1', to: 'v2', label: '更新' }, { from: 'v2', to: 'v3', label: '更新' }, { from: 's89', to: 's90' }, { from: 's90', to: 's91' }] }],
    footer: 'objectVersion は、Microsoft の更新が適用された範囲を示し、製品が加えた拡張の有無は表さない', footerStrong: true }
];
