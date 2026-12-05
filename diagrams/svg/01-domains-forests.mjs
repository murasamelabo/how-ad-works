// 第1章 ドメインとフォレストの図（svgfig の型による定義）。中身は diagrams/src/01-domains-forests.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '01-domains-forests-03', title: 'フォレスト、ドメイン、サイトの関係', message: 'ドメインは自動の信頼でつながり、サイトはドメインをまたいでフォレストで共有する',
    caption: 'フォレストの中で、最初に作った ad.example.com がフォレストルートになる。eu.ad.example.com は ad.example.com の子ドメインで、2つで1つのツリーを作る。名前の続かない corp.example.net は別のツリーのルートである。親子信頼とツリールート信頼は自動で作られ、双方向で推移的なので、eu.ad.example.com のユーザーは、ad.example.com を経由する信頼の経路をたどって認証され、corp.example.net のファイルサーバーへ直接アクセスする。アクセスを許すかどうかはファイルサーバーの ACL が決める。サイトはフォレストに1組あり、どのドメインの DC もいずれかのサイトに属する。サイト A には ad.example.com の DC1 と eu.ad.example.com の DC3 が、サイト B には ad.example.com の DC2 と corp.example.net の DC4 が置かれている。',
    blocks: [
      { type: 'forest', title: 'フォレスト', note: '全 DC がスキーマ NC と構成 NC を持ち、GC はフォレスト全体の\n検索に答える。セキュリティ境界はフォレスト',
        domains: [
          { id: 'ad', name: 'ad.example.com', role: 'フォレストルートドメイン（ツリー1のルート）\nEnterprise Admins・Schema Admins を置く', row: 0, tone: 'acc', items: [
            { id: 'dc1', icon: S, label: 'DC1（GC）' },
            { id: 'dc2', icon: S, label: 'DC2' }] },
          { id: 'eu', name: 'eu.ad.example.com', role: 'ad.example.com の子ドメイン\n（ツリー1）', row: 1, items: [
            { id: 'dc', icon: S, label: 'DC3' },
            { id: 'user', icon: 'user', label: 'ユーザー' }] },
          { id: 'corp', name: 'corp.example.net', role: '別のツリー（ツリー2）の\nルートドメイン', row: 1, items: [
            { id: 'fs', icon: 'folder-open', label: 'ファイルサーバー' },
            { id: 'dc', icon: S, label: 'DC4' }] }
        ],
        trusts: [
          { from: 'ad', to: 'eu', label: '親子信頼\n双方向・推移的' },
          { from: 'ad', to: 'corp', label: 'ツリールート信頼\n双方向・推移的' }
        ],
        logons: [{ from: 'eu.user', to: 'eu.dc', label: 'ログオン' }],
        accesses: [{ from: 'eu.user', to: 'corp.fs', label: 'ファイル共有へのアクセス' }],
        sites: { title: 'サイト', note: 'ネットワーク上で近い範囲（サブネットの\nまとまり）。定義は構成 NC に置かれ、\nフォレストの全ドメインで共有する', items: [
          { name: 'サイト A', members: [{ label: 'DC1（GC）', sub: 'ad.example.com' }, { label: 'DC3', sub: 'eu.ad.example.com' }] },
          { name: 'サイト B', members: [{ label: 'DC2', sub: 'ad.example.com' }, { label: 'DC4', sub: 'corp.example.net' }] }] },
        legend: { trust: '信頼（ドメインの追加で自動作成。双方向・推移的）', logon: '利用者の通信（ログオン、ファイル共有へのアクセス）' } }
    ],
    footer: '破線は信頼という設定上の関係で、通信の経路ではない。別ドメインのリソースへの認証は信頼の経路をたどり、許可はリソースの ACL が決める。\nサイトはドメインの境界と関係なく、端末が優先する DC と、DC 間の複製の経路を決める' },

  { id: '01-domains-forests-01', title: 'フォレストの共有情報とレプリカの範囲', message: 'A の GC は B の PAS も保持するが、B の全属性を保持するわけではない',
    blocks: [
      { type: 'bands', rows: [{ title: 'フォレスト', note: '全 DC が共有する NC と、ドメインごとの NC', items: [{ name: 'スキーマ NC・構成 NC', detail: 'フォレスト内の全 DC が持つ', icon: 'database' }] }] },
      { type: 'topology', gap: 100, groups: [
        { id: 'dca', title: 'ドメイン A：A の DC\n（GC ではない）', icon: S, nodes: [
          { id: 'a_dca', title: 'A の完全レプリカ', icon: 'database' },
          { id: 'b_dca', title: 'B のレプリカなし', detail: '他ドメインの NC は\n原則として保持しない', icon: 'database' }] },
        { id: 'dcg', title: 'ドメイン A：A の GC', icon: S, nodes: [
          { id: 'a_dcg', title: 'A の完全レプリカ', icon: 'database' },
          { id: 'b_dcg', title: 'B の部分レプリカ', detail: '部分属性セット（PAS）', icon: 'database' }] },
        { id: 'dcb', title: 'ドメイン B：B の DC', icon: S, nodes: [
          { id: 'a_dcb', title: 'A のレプリカなし', detail: '他ドメインの NC は\n原則として保持しない', icon: 'database' },
          { id: 'b_dcb', title: 'B の完全レプリカ', detail: '独自のアカウントと\nRID の範囲', icon: 'database' }] }
      ], links: [{ from: 'b_dcb', to: 'b_dcg', label: 'PAS の複製' }] }
    ], footer: '共有スキーマ・構成は全 DC へ配布され、各 DC は自ドメインを保持する' },

  { id: '01-domains-forests-06', title: 'NC への問い合わせを支える3つの仕組み', message: 'crossRef、DNS、サイトの3つがそろって、NC への問い合わせが成り立つ',
    blocks: [{ type: 'topology', groups: [
      { id: 'gq', title: '問い合わせ', icon: 'search', nodes: [{ id: 'q', title: 'NC への問い合わせ', detail: '要求された DN がどの NC に属し、\nどのサーバーへ送るかを決める', icon: 'search' }] },
      { id: 'gx', title: '支える3つの仕組み', icon: 'layers', nodes: [
        { id: 'xref', title: 'crossRef', detail: '構成 NC の Partitions に置かれ、全 DC に複製される。\nnCName で NC の DN を、dnsRoot で DNS 名を示す', icon: 'file-text' },
        { id: 'dns', title: 'DNS', detail: 'SRV レコードで、サービスを提供するサーバーを示す。\ndnsRoot の名前から、NC を持つサーバーを探す', icon: 'globe' },
        { id: 'site', title: 'サイト', detail: 'IP サブネットをサイトに対応づけておくと、端末は\n自分の IP からサイトを知り、同じサイトの DC を優先する', icon: 'map-pin' }] }
    ], links: [{ from: 'q', to: 'xref', label: 'どの NC があるか' }, { from: 'q', to: 'dns', label: 'どこにあるか' }, { from: 'q', to: 'site', label: 'どれが近いか' }] }],
    footer: 'どれか1つが欠けると、問い合わせは失敗する\n例：DC の A レコードが DNS にあっても、SRV レコードで DC として広告され、ドメイン NC の複製を正常に受けているとは限らない', footerStrong: true },

  { id: '01-domains-forests-07', title: 'ツリーとフォレストルートの関係', message: '同じフォレストなら、DNS 名が連続しないツリーでもスキーマと構成を共有する',
    blocks: [{ type: 'topology', groups: [
      { id: 't1', title: 'ツリー：DNS 名が連続している', icon: 'folder-tree', nodes: [
        { id: 'root', title: 'ad.example.com', detail: 'フォレストルート（最初に作成）\nEnterprise Admins・Schema Admins\nフォレスト単位の操作マスター\n（最初は最初の DC）', icon: 'crown' },
        { id: 'child', title: 'eu.ad.example.com', detail: 'ad.example.com の子ドメイン\n親の名前を含む DNS 名', icon: 'building-2' }] },
      { id: 't2', title: '別のツリー：DNS 名が連続しない', icon: 'folder-tree', nodes: [
        { id: 'corp', title: 'corp.example.net', detail: '別ツリーのルートドメイン\nスキーマと構成は共有する', icon: 'building-2' }] }
    ], links: [{ from: 'root', to: 'child', label: '親子信頼（自動作成）', dash: true, bi: true }, { from: 'root', to: 'corp', label: 'ツリールート信頼', dash: true, bi: true }] }],
    footer: '名前空間が別でも変わらない：同じフォレストなので、スキーマと構成は共有する', footerStrong: true },

  { id: '01-domains-forests-08', title: '子ドメインの追加と、情報が広がる順序', message: '昇格の処理の後、情報がほかの DC と GC へ広がるまで、新しいドメインを検索できない GC がある',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ga', title: '昇格の処理（新しい子ドメインの最初の DC）', icon: S }, { id: 'gb', title: '広がる順序（フォレストのほかの DC と GC）', icon: 'share-2' }],
      steps: [
        { id: 'a1', lane: 'ga', row: 0, title: '親の DC を探す', detail: 'スキーマと構成を\n複製で受け取る' },
        { id: 'a2', lane: 'ga', row: 1, title: 'crossRef を作る', detail: 'ドメイン名前付け\nマスターを通じる' },
        { id: 'a3', lane: 'ga', row: 2, title: 'ドメインを用意', detail: 'ドメイン NC と SID を作り\n親子信頼を結ぶ' },
        { id: 'a4', lane: 'ga', row: 3, title: '登録と複製の開始', detail: 'DNS への登録、時刻の同期\nSYSVOL の作成' },
        { id: 'b1', lane: 'gb', row: 3, title: 'crossRef が届く', detail: '構成 NC の複製で\nほかの DC へ広がる' },
        { id: 'b2', lane: 'gb', row: 4, title: 'GC が同期する', detail: '複製元を見つけ、部分\nレプリカを最初に同期' },
        { id: 'b3', lane: 'gb', row: 5, title: '別のサイトの GC', detail: 'サイト間の複製の予定の\n分だけさらに遅れる' },
        { id: 'b4', lane: 'gb', row: 6, title: '検索できる', detail: 'すべての GC で新しい\nドメインを検索できる', tone: 'ok' }],
      links: [
        { from: 'a1', to: 'a2', n: '1' }, { from: 'a2', to: 'a3', n: '2' }, { from: 'a3', to: 'a4', n: '3' },
        { from: 'a4', to: 'b1', n: '4' }, { from: 'b1', to: 'b2', n: '5' }, { from: 'b2', to: 'b3', n: '6' }, { from: 'b3', to: 'b4', n: '7' }] }] },

  { id: '01-domains-forests-09', title: '名前、信頼、レプリカ集合の3つのグラフ', message: 'サイトが通信コストと予定を与えるのは、3つ目のレプリカ集合だけ',
    blocks: [{ type: 'topology', groups: [
      { id: 'r1', title: '名前：DNS 名の親子グラフ', icon: 'tag', nodes: [
        { id: 'n1', title: 'eu.ad.example.com', detail: 'ad の子ドメイン', icon: 'building-2' },
        { id: 'n2', title: 'ad.example.com', detail: 'フォレストルート', icon: 'crown' },
        { id: 'n3', title: 'corp.example.net', detail: '名前が連続しない', icon: 'building-2' }] },
      { id: 'r2', title: '信頼：認証の経路のグラフ', icon: 'shield-check', nodes: [
        { id: 't1', title: 'eu.ad.example.com', detail: 'ad の子ドメイン', icon: 'building-2' },
        { id: 't2', title: 'ad.example.com', detail: 'フォレストルート', icon: 'crown' },
        { id: 't3', title: 'corp.example.net', detail: '別ツリーのルート', icon: 'building-2' }] },
      { id: 'r3', title: 'データ：NC のレプリカ集合のグラフ', icon: 'database', nodes: [
        { id: 'd1', title: 'EU の DC', detail: 'EU の完全レプリカ', icon: S },
        { id: 'd2', title: 'corp の GC', detail: 'corp の完全レプリカと\nEU の PAS', icon: S }] }
    ], links: [
      { from: 'n1', to: 'n2', label: '名前の親子' },
      { from: 't1', to: 't2', label: '親子信頼', dash: true }, { from: 't2', to: 't3', label: 'ツリールート信頼', dash: true },
      { from: 'd1', to: 'd2', label: 'EU の PAS を複製' }] }],
    footer: 'サイトはデータのグラフに通信コストと予定を与える。名前の親子は決めない。', footerStrong: true },

  { id: '01-domains-forests-29', title: 'ログオン名の2つの形と、解決の経路', message: 'NetBIOS 形式は DC Locator で、UPN 形式は保存ドメインを求めて解決する',
    blocks: [{ type: 'chains', rowHeight: 150, rows: [
      { items: [{ title: 'NetBIOS 形式', detail: 'AD\\user01\nAD はフラットな\nNetBIOS ドメイン名', icon: 'user' }, { title: 'DC Locator', detail: '短い名前を DNS 名に対応づけ\nDNS で DC を探す', icon: 'search' }, { title: 'ドメインの DC', detail: 'ad.example.com の\nDC が見つかる', icon: S }], links: ['', ''] },
      { items: [{ title: 'UPN 形式', detail: 'user01@example.com\nサフィックスは\nDNS 名と別でもよい', icon: 'at-sign' }, { title: '保存ドメインを求める', detail: 'フォレスト内は GC を使う\nフォレストをまたぐときは\n名前サフィックスルーティング', icon: 'search' }, { title: '保存ドメイン', detail: 'アカウントがあるドメイン\neu.ad.example.com', icon: 'building-2' }], links: ['', ''] }
    ] }],
    footer: '@より後ろの部分は、保存ドメインとは限らない\nuser01@example.com のアカウントは、eu.ad.example.com にある。@より後ろの部分から保存ドメインを推測するアプリケーションは、誤ったドメインに問い合わせてしまう', footerStrong: true },

  { id: '01-domains-forests-10', title: 'DN、RDN、正規名の構成', message: 'DN は自身の RDN に親の名前をつないだもの。正規名は上位から並べ直した表示用',
    blocks: [{ type: 'matrix', labelWidth: 190, columns: [{ title: 'DN（識別名）の部分', icon: 'list' }, { title: '意味', icon: 'info' }, { title: '正規名（canonicalName）の部分', icon: 'folder-tree' }],
      rows: [
        { title: 'RDN', cells: ['CN=User01', { title: 'オブジェクト自身の名前', detail: 'CN=まで含む' }, 'User01'] },
        { title: '親の OU', cells: ['OU=Engineering', { title: '親が違えば、RDN が同じでも DN は別' }, 'Engineering'] },
        { title: 'ドメインの名前', cells: [{ title: 'DC=eu、DC=ad、\nDC=example、DC=com' }, { title: 'DNS 名を DC=の並びで表す', detail: 'eu.ad.example.com' }, 'eu.ad.example.com'] }
      ] }],
    footer: 'DN は、オブジェクト自身の RDN に、親から順に上位の名前をつなぐ。正規名は、DN を上位から順に並べ直した表示用の形式で、区切りもエスケープも違う' },

  { id: '01-domains-forests-11', title: 'ACL の許可は名前ではなく SID に結びつく', message: 'OU を移しても SID は同じで許可に一致し、作り直すと SID が変わって一致しない',
    blocks: [{ type: 'topology', groups: [
      { id: 'gu', title: 'アカウントの状態', icon: 'users', nodes: [
        { id: 'u1', title: 'User01', detail: 'OU を移した\nGUID と SID は通常変わらない', icon: 'user' },
        { id: 'u2', title: 'User01', detail: '削除して作り直した\n新しい GUID と SID', icon: 'user' }] },
      { id: 'ga', title: 'ACL との照合', icon: 'shield-check', nodes: [
        { id: 'acl', title: 'リソースの ACL', detail: '許可する SID：A（読み取り）\n\nACL に記録されるのは SID。\n画面に出る名前は\nSID を変換した表示である。', icon: 'list-checks' }] },
      { id: 'gr', title: '結果', icon: 'scale', nodes: [
        { id: 'r1', title: '許可に一致する', detail: 'SID が同じなので\nACL の許可が有効', icon: 'circle-check', tone: 'ok' },
        { id: 'r2', title: '許可に一致しない', detail: 'SID が違うので\n以前の権限は戻らない', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'u1', to: 'acl', label: 'SID A' }, { from: 'u2', to: 'acl', label: 'SID B' }, { from: 'acl', to: 'r1', label: '一致' }, { from: 'acl', to: 'r2', label: '不一致' }] }],
    footer: '名前と DN が同じでも、SID が違えば別のセキュリティプリンシパルとして扱われる', footerStrong: true },

  { id: '01-domains-forests-12', title: '名前の一意性が検査される範囲', message: 'RDN は同じ親の下、sAMAccountName はドメイン、UPN と SPN はフォレスト全体で一意',
    blocks: [{ type: 'nest', boxes: [
      { title: 'フォレスト：ドメインをまたぐ範囲', icon: 'network', items: [
        [{ title: 'UPN・SPN', detail: 'フォレスト全体で一意。現行の DC は書き込み時に拒否。\n重複が残ると KDC が鍵を決められず Kerberos が失敗', icon: 'at-sign' },
         { title: '拒否される場所が違う', detail: '同じ「名前の重複」でも、名前の種類ごとに、\n検査される範囲と規則が違う', icon: 'ban' }],
        { title: 'ドメイン', icon: 'building-2', items: [
          [{ title: 'sAMAccountName', detail: 'ドメインの中で一意。OU が違っても、同じ値は付けられない\n例：Tokyo の User01と Osaka の User01に同じ値は付けられない', icon: 'hash' },
           { title: 'RDN', detail: '同じ親の下にある兄弟の間で一意。親が違えば同じ RDN でも DN は別\n例：Tokyo と Osaka に User01を1人ずつ作れる', icon: 'tag' }],
          [{ title: 'OU=Tokyo', icon: 'folder', items: [{ title: 'User01', detail: 'CN=User01,OU=Tokyo,…', icon: 'user' }] },
           { title: 'OU=Osaka', icon: 'folder', items: [{ title: 'User01', detail: 'CN=User01,OU=Osaka,…', icon: 'user' }] }]] }] }
    ] }],
    footer: '外側の枠ほど広い範囲を表す。Tokyo と Osaka の User01は、親が違うので DN が異なる' },

  { id: '01-domains-forests-13', title: 'リフェラルで検索を別の DC へ引き継ぐ流れ', message: 'リフェラルは案内で、クライアントが指された先へ同じ検索を送り直す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'a', title: '問い合わせた DC', icon: S }, { id: 'c', title: 'クライアント', icon: 'monitor' }, { id: 'b', title: 'NC を持つ DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: '検索を送る', detail: '起点の DN はこの DC が\n持たない NC にある' },
        { id: 'a0', lane: 'a', row: 0, title: 'NC を持たない', detail: 'crossRef で所在を知り\nリフェラルを返す' },
        { id: 'c1', lane: 'c', row: 1, title: '接続し直す', detail: '名前解決・通信・認証・\n証明書の検証が必要' },
        { id: 'b1', lane: 'b', row: 1, title: '同じ検索を処理', detail: 'NC のレプリカを持つ' }],
      links: [
        { from: 'c0', to: 'a0', label: '検索', n: '1', dy: -14 }, { from: 'a0', to: 'c0', label: 'リフェラル', n: '2', dy: 14 },
        { from: 'c1', to: 'b1', label: '同じ検索', n: '3', dy: -14 }, { from: 'b1', to: 'c1', label: '検索結果', n: '4', dy: 14 }] }],
    footer: 'リフェラルは案内であり、データそのものは含まない\n自動で追跡しないアプリケーションでは、最初の DC が NC の存在を知っていても、検索は途中で終わる', footerStrong: true },

  { id: '01-domains-forests-14', title: 'フォレスト全体を調べるときの検索先', message: '必要な属性がすべて PAS にあれば GC を検索し、なければ NC ごとに問い合わせる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g0', title: '調べたいこと', icon: 'search', nodes: [
        { id: 'goal', title: '検索したい情報', detail: 'フォレスト全体が対象', icon: 'search' },
        { id: 'q', title: 'PAS の属性で足りるか', detail: '必要な属性がすべて PAS にあるか', icon: 'circle-help' }] },
      { id: 'g1', title: '検索先', icon: 'database', nodes: [
        { id: 'gc', title: 'GC を検索する', detail: 'TCP 3268（TLS は3269）\nSearchBase はフォレスト全体を\n含む範囲で指定する', icon: 'globe', tone: 'ok' },
        { id: 'nc', title: 'NC ごとに問い合わせる', detail: 'リフェラルを追跡する\nまたは、その NC を持つ DC に\n直接問い合わせる', icon: 'network' }] },
      { id: 'g2', title: 'GC の結果の補い方と、検索の前に', icon: 'info', nodes: [
        { id: 'rest', title: 'PAS にない属性', detail: 'フィルターに使うと\n条件は偽になり、値も返らない。\nそのオブジェクトのドメイン\nの DC から読む', icon: 'triangle-alert' },
        { id: 'plan', title: '先に対象を決める', detail: '対象の NC と保存場所を\n決めてから検索すると、\n結果の漏れを確かめやすい', icon: 'target' }] }
    ], links: [{ from: 'goal', to: 'q' }, { from: 'q', to: 'gc', label: 'はい' }, { from: 'q', to: 'nc', label: 'いいえ' }, { from: 'gc', to: 'rest' }, { from: 'nc', to: 'plan' }] }] },

  { id: '01-domains-forests-15', title: '信頼の方向とアクセスの方向', message: 'A が B を信頼するとき、信頼は A から B へ、認証を受ける向きは B から A へ向かう',
    blocks: [
      { type: 'topology', gap: 320, groups: [
        { id: 'ga', title: 'ドメイン A：信頼する側', icon: 'building-2', nodes: [
          { id: 'a_dc', title: 'A の DC', detail: 'B の認証結果を\n受け入れる', icon: S },
          { id: 'a_res', title: 'A のリソース', detail: '共有フォルダーなど\nACL で許可を決める', icon: 'hard-drive' }] },
        { id: 'gb', title: 'ドメイン B：信頼される側', icon: 'building-2', nodes: [
          { id: 'b_dc', title: 'B の DC', detail: 'アカウントの認証局', icon: S },
          { id: 'b_user', title: 'B のユーザー', detail: 'アカウントがある側', icon: 'user' }] }
      ], links: [{ from: 'a_dc', to: 'b_dc', label: 'A が B を信頼する', dash: true }, { from: 'b_user', to: 'a_res', label: 'B のユーザーが認証を受ける' }] },
      { type: 'grid', groups: [{ title: '信頼があっても成り立たないこと', cols: 2, items: [
        { name: '信頼で起きないこと', detail: 'B のユーザー情報は A に複製されない。\nB の管理者が A の Domain Admins になることもない。', icon: 'ban' },
        { name: '信頼が決めないこと', detail: 'A のリソースへのアクセスは、A のリソースが持つ ACL で許可して初めて成り立つ。\n双方向の信頼でも、ACL は対称にならない。', icon: 'shield-question' }] }] }
    ] },

  { id: '01-domains-forests-05', title: '複数のドメインにまたがる信頼とリソースの認可', message: '親子の信頼をたどって認証され、共有を許可するかは共有のサーバーが判断する',
    blocks: [{ type: 'topology', groups: [
      { id: 'da', title: '子ドメイン A', icon: 'building-2', nodes: [
        { id: 'a_dc', title: 'DC', icon: S },
        { id: 'user', title: '利用者', detail: '子ドメイン A に所属', icon: 'user' }] },
      { id: 'dp', title: '親ドメイン', icon: 'building-2', nodes: [{ id: 'p_dc', title: 'DC', detail: '信頼の経由点', icon: S }] },
      { id: 'db', title: '子ドメイン B', icon: 'building-2', nodes: [
        { id: 'b_dc', title: 'DC', icon: S },
        { id: 'srv', title: '共有のサーバー', detail: '共有と NTFS の権限で\n許可を判定する', icon: 'hard-drive' }] }
    ], links: [{ from: 'a_dc', to: 'p_dc', label: '親子の信頼', dash: true, bi: true }, { from: 'p_dc', to: 'b_dc', label: '親子の信頼', dash: true, bi: true }, { from: 'user', to: 'srv', label: '共有へアクセスする' }] }],
    footer: 'フォレストは説明用の例。破線は信頼という設定上の関係で、ファイルの通信経路ではない\n子ドメイン A の利用者は、親を経由する信頼の経路をたどって認証される。共有を許可するかどうかは、共有のサーバーが判断する', footerStrong: true },

  { id: '01-domains-forests-02', title: '発見・認証・認可の分離', message: '発見、認証、認可は別々の段階で、段階ごとに別の相手が判断する',
    blocks: [{ type: 'topology', groups: [
      { id: 'gcl', title: 'クライアントと DC', icon: 'monitor', nodes: [
        { id: 'c0', title: 'DC・KDC が所在を求める', detail: 'UPN：認証を受け付けた DC\nSPN：要求を受けた KDC', icon: 'server' },
        { id: 'c1', title: '認証を受ける', detail: '認可情報入りの\nチケットを受け取る', icon: 'monitor' },
        { id: 'c2', title: 'チケットを提示する', detail: 'リソースのサーバーへ', icon: 'monitor' }] },
      { id: 'gst', title: '3つの段階の相手', icon: 'layers', nodes: [
        { id: 'gc', title: '1. 発見：どこにあるか', detail: 'GC：UPN などから保存\nドメインを返す。資格情報の\n検証とは別の判断', icon: 'search' },
        { id: 'dc', title: '2. 認証：本人かどうか', detail: 'アカウント側の DC（KDC）：\n資格情報を検証し、認可情報\n入りチケットを返す', icon: 'key-round' },
        { id: 'tok', title: '3. 認可：\n許されるかどうか', detail: '認可情報（PAC→トークン）：\nユーザーとグループの SID。\nログオン・取得時の\n所属で作られる', icon: 'shield-check' }] },
      { id: 'gr', title: 'リソース', icon: 'hard-drive', nodes: [{ id: 'res', title: 'リソースのサーバー', detail: 'SID と ACL を見比べ\n許可・拒否を決める', icon: 'hard-drive' }] }
    ], links: [{ from: 'c0', to: 'gc', label: '所在の照会' }, { from: 'c1', to: 'dc', label: '認証とチケット' }, { from: 'c2', to: 'tok', label: 'チケット提示' }, { from: 'tok', to: 'res', label: 'ACL 評価' }] }] },

  { id: '01-domains-forests-28', title: '信頼の種類', message: 'フォレストの中は自動で作られる信頼とショートカット、外とは3種類の信頼を結べる',
    blocks: [{ type: 'grid', groups: [
      { title: 'フォレストの中', cols: 3, rowHeight: 120, items: [
        { name: '親子信頼', detail: '親ドメインと子ドメインの\n間に、自動で作られる。\n双方向で推移的', icon: 'git-branch' },
        { name: 'ツリールート信頼', detail: '別ツリーのルートと\nフォレストルートの間に、\n自動で作られる。\n双方向で推移的', icon: 'folder-tree' },
        { name: 'ショートカット信頼', detail: '経路が長い場合に、\n途中のドメインを\n省略するために作る', icon: 'route' }] },
      { title: 'フォレストの外', cols: 3, rowHeight: 120, items: [
        { name: '外部（external）信頼', detail: 'フォレストの外にある、\n特定のドメインとの信頼', icon: 'link' },
        { name: 'フォレスト信頼', detail: 'フォレストどうしの信頼。\n名前サフィックスルーティングで\n認証要求の送り先を決める', icon: 'network' },
        { name: 'Kerberos の領域との信頼', detail: 'Kerberos の領域\n（realm）との信頼', icon: 'key-round' }] }
    ] }] },

  { id: '01-domains-forests-16', title: '別のドメインのサービスに Kerberos で到達する流れ', message: 'アカウントのドメインの KDC からリフェラルチケットをたどり、サービスの KDC がチケットを出す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ka', title: 'アカウントのドメイン', icon: 'building-2' }, { id: 'cl', title: 'クライアント', icon: 'monitor' }, { id: 'kb', title: 'サービスのドメイン', icon: 'building-2' }],
      steps: [
        { id: 'c0', lane: 'cl', row: 0, title: 'ログオン', detail: 'AS 交換で TGT を得る' },
        { id: 'k0', lane: 'ka', row: 0, title: 'TGT を発行', detail: '本人を確認して発行' },
        { id: 'c1', lane: 'cl', row: 1, title: 'SPN を要求', detail: 'TGT を添える' },
        { id: 'k1', lane: 'ka', row: 1, title: 'リフェラルを返す', detail: '次の KDC 宛てのチケット' },
        { id: 'c2', lane: 'cl', row: 2, title: 'リフェラルを提示', detail: '信頼の経路をたどる' },
        { id: 'k2', lane: 'kb', row: 2, title: 'チケットを発行', detail: 'サービスの鍵で暗号化' },
        { id: 'c3', lane: 'cl', row: 3, title: 'チケットを提示', detail: 'サービスへ接続する' },
        { id: 's3', lane: 'kb', row: 3, title: 'チケットを検証', detail: 'PAC からトークンを作る' }],
      links: [
        { from: 'c0', to: 'k0', label: 'AS 交換', n: '1', dy: -14 }, { from: 'k0', to: 'c0', dy: 14 },
        { from: 'c1', to: 'k1', label: 'TGS 交換', n: '2', dy: -14 }, { from: 'k1', to: 'c1', dy: 14 },
        { from: 'c2', to: 'k2', label: 'TGS 交換', n: '3', dy: -14 }, { from: 'k2', to: 'c2', dy: 14 },
        { from: 'c3', to: 's3', label: 'チケットを提示', n: '4' }] }],
    footer: 'KDC は GC で SPN の所在を調べ、信頼の経路に沿って次の KDC を決める\n端末が参加しているドメインは、アカウントのドメインやサービスのドメインと一致するとは限らない' },

  { id: '01-domains-forests-17', title: 'NTLM で認証の経路が伸びる順序', message: 'NTLM では、経路がリソースのサーバーの側から伸びる。Kerberos はクライアントの側から伸びる',
    blocks: [
      { type: 'chains', rowHeight: 120, rows: [
        { items: [
          { title: 'クライアント', detail: '応答をリソースの\nサーバーへ直接送る', icon: 'monitor' },
          { title: 'リソースのサーバー', detail: '応答をセキュア\nチャネルで渡す', icon: 'hard-drive' },
          { title: 'リソース側の DC', detail: '信頼の経路で\n検証を依頼する', icon: S },
          { title: 'アカウント側の DC', detail: '資格情報を\n検証する', icon: S }], links: ['応答を送る', 'Netlogon', '信頼の経路'] }] },
      { type: 'grid', groups: [{ title: '認証の経路が伸びる側', cols: 2, items: [
        { name: 'Kerberos では', detail: 'クライアントが、各ドメインの KDC からサービスごとのチケットを得る。\n経路はクライアントの側から伸びる', icon: 'key-round' },
        { name: 'NTLM では', detail: 'リソースのサーバーが、受け取った応答を自分のドメインの DC へ渡す。\n経路はリソースのサーバーの側から伸びる', icon: 'hard-drive' }] }] }
    ],
    footer: 'NTLM の失敗を調べるとき：信頼の方向、リソースのサーバーのセキュアチャネルと Netlogon の経路、アカウントのドメイン、NTLM を制限するポリシーを見る' },

  { id: '01-domains-forests-18', title: 'DC Locator が候補を絞る順序', message: 'SRV で候補を得て、LDAP ping で確かめ、機能で絞ってから、サイトで近い DC を選ぶ',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'DNS で SRV を引く', detail: 'LDAP・Kerberos・GC・\nPDC など、役割ごとの\n候補を得る' },
      { title: 'LDAP ping を送る', detail: 'UDP で、DC が応答し\n要求した機能を今も\n提供できるか確かめる' },
      { title: '機能で絞る', detail: 'GC が必要なら GC だけ、\n書き込みなら書き込み\n可能な DC だけが残る' },
      { title: 'サイトで選ぶ', detail: '残った候補のうち\n近い DC を選ぶ' }],
      responsesTitle: '各段階で残る DC と外れる DC',
      responses: [
        { title: '候補', detail: 'DNS に SRV レコードが\n残っている DC' },
        { title: '外れる', detail: '止まっている DC\n機能を失った DC', tone: 'ng' },
        { title: '外れる', detail: '要求した機能を\n持たない DC', tone: 'ng' },
        { title: '選ばれる', detail: '近さで選ばれた DC', tone: 'ok' }] }],
    footer: '近さより先に、要求された機能で候補を絞る\n同じサイトに DC があっても、GC でなければ、GC を求めるクライアントは別のサイトの GC へ行く', footerStrong: true },

  { id: '01-domains-forests-19', title: 'DC を表す2つのオブジェクト', message: '1台の DC は、構成 NC とドメイン NC の二か所のオブジェクトで表される',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gc', title: '構成 NC：\nフォレスト内の全 DC が並ぶ', icon: 'database', nodes: [
        { id: 'sv', title: 'サーバーオブジェクト', detail: 'Sites の下にある。\nどのサイトに属するかを表す', icon: S },
        { id: 'nt', title: 'NTDS Settings', detail: 'DSA オブジェクト。どの DC と\n複製の接続を持ち、どの NC を\n保持するかを表す', icon: 'database' }] },
      { id: 'gx', title: '1台の DC', icon: S, nodes: [{ id: 'dc', title: '1台の DC', detail: 'AD の中では二か所の\nオブジェクトで表される', icon: S }] },
      { id: 'gd', title: 'ドメイン NC：\nそのドメインの DC だけ', icon: 'database', nodes: [
        { id: 'ou', title: 'DC の OU', detail: 'Domain Controllers OU', icon: 'folder' },
        { id: 'cp', title: 'コンピューターオブジェクト', detail: 'DC のコンピューターアカウントと、\nDC に適用するポリシーの\n配置を表す', icon: 'monitor' }] }
    ], links: [{ from: 'sv', to: 'nt' }, { from: 'ou', to: 'cp' }, { from: 'dc', to: 'nt', label: '同じ DC', dash: true }, { from: 'dc', to: 'cp', label: '同じ DC', dash: true }] }],
    footer: '片方だけを見ても、全 DC の構成はわからない\n構成 NC にはフォレスト内の全 DC が並ぶが、ドメイン NC にはそのドメインの DC しか現れない', footerStrong: true },

  { id: '01-domains-forests-20', title: 'ドメインログオンの段階と使う通信', message: '段階ごとに通信する相手とプロトコルが違い、一部だけが通ってもログオンは完結しない',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'gcl', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'hub', title: 'ログオンするクライアント', detail: '入力された名前、参加している\nドメイン、DNS とサイトの情報を\nもとに、段階ごとに相手と通信する', icon: 'monitor' }] },
      { id: 'gsv', title: '段階ごとの相手', icon: 'layers', nodes: [
        { id: 'g1', title: 'DNS サーバー', detail: 'SRV レコードで\nDC の候補を探す', icon: 'globe' },
        { id: 'g3', title: 'アカウント側の DC', detail: 'Kerberos で資格情報を検証し\n認可情報を集める', icon: S },
        { id: 'g5', title: 'DC の SYSVOL', detail: 'ポリシーを取得する', icon: 'folder' }] },
      { id: 'ggc', title: '認証 DC からの照会', icon: 'database', nodes: [{ id: 'g4', title: 'GC', detail: 'UPN の所在や\nユニバーサルグループ\n所属を応答する', icon: 'database' }] }
    ], links: [{ from: 'hub', to: 'g1', label: '1 DNS 53' }, { from: 'hub', to: 'g3', label: '2 Kerberos 88' }, { from: 'g3', to: 'g4', label: '3 DRSUAPI RPC' }, { from: 'hub', to: 'g5', label: '4 SMB 445' }] }],
    footer: '段階ごとに通信する主体とプロトコルが違う\nログオン時の GC 照会は認証 DC から DRSUAPI RPC（TCP 135＋動的ポート）で行う。\nDNS、Kerberos、DRSUAPI RPC、SMB は別々の通信であり、一部だけが通ってもログオンは完結しない', footerStrong: true },

  { id: '01-domains-forests-21', title: 'ドメイン参加で端末と DC に残るもの', message: '端末と DC に同じ秘密が残り、食い違うとセキュアチャネルは成り立たない',
    blocks: [{ type: 'topology', groups: [
      { id: 'gp', title: '端末（参加した側）', icon: 'monitor', nodes: [
        { id: 'l1', title: '所属ドメインの情報', detail: 'LSA に保存する。ドメイン名、\nドメイン SID、DNS ドメイン名', icon: 'database' },
        { id: 'l2', title: 'アカウントの秘密', detail: 'パスワードとして保存する\n参加のときに設定される', icon: 'key-round' },
        { id: 'l3', title: 'ローカルの設定', detail: 'ドメインのグループを\nローカルグループに加える', icon: 'settings' }] },
      { id: 'gd', title: 'AD（DC）', icon: S, nodes: [
        { id: 'r1', title: 'コンピューターアカウント', detail: 'SID を持つセキュリティ\nプリンシパル。DNS のレコードとは別', icon: 'monitor' },
        { id: 'r2', title: 'アカウントの秘密', detail: '端末の秘密と一致しないと\nセキュアチャネルを張れない', icon: 'key-round' },
        { id: 'r3', title: '置かれる場所', detail: '指定した OU。指定しなければ\nComputers コンテナー', icon: 'folder' }] }
    ], links: [{ from: 'l2', to: 'r2', label: 'セキュアチャネル' }] }],
    footer: '参加で必要になるもの\n参加に使う資格情報の検証、コンピューターアカウントの作成（条件を満たす既存アカウントの再利用）、共有する秘密の設定、端末側への所属ドメイン情報の保存' },

  { id: '01-domains-forests-22', title: 'マルチマスター複製で更新が届くまで', message: '成功の応答は全 DC に届いた意味ではなく、ほかの DC にはあとから複製で届く',
    blocks: [
      { type: 'lanes', lanes: [{ id: 'cl', title: 'クライアント', icon: 'monitor' }, { id: 'd1', title: '更新を受けた DC', icon: S }, { id: 'd2', title: 'ほかの DC', icon: S }],
        steps: [
          { id: 'c0', lane: 'cl', row: 0, title: '更新を要求', detail: '属性を変更する' },
          { id: 'a0', lane: 'd1', row: 0, title: '更新を受け付ける', detail: '自分のデータベースに\n書き込む' },
          { id: 'b0', lane: 'd2', row: 0, title: '以前の値のまま', detail: 'この DC を検索すると\n古い値が返る', tone: 'ng' },
          { id: 'a1', lane: 'd1', row: 1, title: '複製で届ける', detail: '複製メタデータをもとに\nあとから送る' },
          { id: 'b1', lane: 'd2', row: 1, title: '変更を受け取る', detail: '同じ内容になる', tone: 'ok' }],
        links: [{ from: 'c0', to: 'a0', label: '更新', n: '1', dy: -14 }, { from: 'a0', to: 'c0', label: '成功', n: '2', dy: 14 }, { from: 'a1', to: 'b1', label: 'あとから複製', n: '3' }] },
      { type: 'grid', groups: [{ title: '複製の遅れと競合', tone: 'weak', cols: 2, items: [
        { name: '成功の応答は全 DC に届いた意味ではない', detail: '書き込んだ直後に別の DC を検索すると、\n以前の値が返ることがある', icon: 'clock' },
        { name: '別々の DC で同時に変更すると衝突する', detail: '複製メタデータを比べて一方の値が残る。\nディレクトリとして矛盾のない状態にするだけで、\n業務上どちらが正しいかは判断しない', icon: 'git-merge' }] }] }
    ] },

  { id: '01-domains-forests-27', title: 'フォレストを回復する順序', message: 'ルートから先に復元し、各ドメインを復元して、最後に複製などを確かめる',
    blocks: [
      { type: 'steps', numbered: true, steps: [
        { title: '時点を選ぶ', detail: '侵害や破損より前の\n信頼できるバックアップ' },
        { title: 'ルートから復元', detail: 'フォレストルートの\n書き込み可能な DC から\n先に復元する' },
        { title: '各ドメインを復元', detail: 'DNS・SYSVOL・\n操作マスター・資格情報・\nGC を作り直す' },
        { title: '復元後に確かめる', detail: 'GC の再構成\n削除済みの情報\n操作マスターの所有者\nすべての NC の複製', tone: 'ok' }] },
      { type: 'grid', groups: [{ title: 'ルートから始める理由と、時点がずれたときの影響', cols: 2, rowHeight: 130, items: [
        { name: 'ルートから始める理由', detail: '信頼の階層の起点、フォレスト全体の\n操作マスター、共通のスキーマと構成を\n持つ DC がそこにある', icon: 'crown' },
        { name: '復元の時点がずれると', detail: 'GC に残る他ドメインの部分レプリカに、\n復元したドメインには存在しないはずの\nオブジェクトが残り、残留オブジェクトの\n原因になりうる', icon: 'triangle-alert' }] }] }
    ] },

  { id: '01-domains-forests-23', title: 'OU、ドメイン、フォレストが区切るもの', message: 'OU とドメインは侵害の波及を止める境界にならず、隔離にはフォレストを分ける',
    blocks: [{ type: 'nest', boxes: [
      { title: 'フォレスト', icon: 'network', items: [
        [{ title: '共有する範囲', detail: 'スキーマ・構成・GC\n自動で作られる信頼', icon: 'share-2' },
         { title: '隔離が必要なら', detail: 'フォレストと、それを管理する\n基盤を分ける', icon: 'shield-check', tone: 'ok' }],
        { title: 'ドメイン', icon: 'building-2', items: [
          [{ title: '区切るもの', detail: 'アカウントの発行と認証\nドメイン NC の複製の範囲\nドメイン SID\nドメイン単位の操作マスター\nGPO の継承の範囲', icon: 'layers' },
           { title: '境界にならない', detail: 'サービス管理者や DC の侵害は\nほかのドメインに及びうる', icon: 'ban', tone: 'ng' }],
          { title: 'OU', icon: 'folder', items: [[
            { title: '区切るもの', detail: '管理権限の委任\nGPO のリンク', icon: 'layers' },
            { title: '境界にならない', detail: 'GPO を編集できる者は、OU 内のコンピューターに\nスクリプトやソフトウェアを配布できる。\nドメインの管理者は、OU の ACL に関係なく\nオブジェクトを変更できる', icon: 'ban', tone: 'ng' }]] }] }] }
    ] }],
    footer: '外側の枠ほど広い単位で、枠の中に、その単位が区切るものと、セキュリティ境界になるかどうかを書いた' },

  { id: '01-domains-forests-24', title: 'OU、ドメイン、フォレストの選び方', message: '管理者を信頼できなければフォレストを分け、足りない要求があればドメインを足す',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'ほかの管理者を\n信頼できないか', detail: 'はい：下の左の結果へ\nいいえ：次の問いへ' },
      { title: 'OU では足りない\n要求があるか', detail: 'はい：下の中央の結果へ\nいいえ：下の右の結果へ' },
      { title: 'どちらも「いいえ」', detail: 'OU で足りる' }],
      responsesTitle: '結果',
      responses: [
        { title: '別のフォレストに分ける', detail: '管理端末、仮想化基盤、\nバックアップ、同期、\n信頼の経路も共有しない' },
        { title: 'ドメインを追加する', detail: 'アカウント管理、複製、\n名前空間の要求が、運用の\n負担に見合うとき' },
        { title: 'OU で委任する', detail: 'OU ごとに管理を委任し\nGPO を OU にリンクする\nドメインは増やさない', tone: 'ok' }] }],
    footer: '名前だけを分けたいとき：別ツリーや UPN サフィックスでも足りる。相手の管理者から守る要求はフォレストの分離でしか満たせない' },

  { id: '01-domains-forests-25', title: 'RPC の接続の手順', message: 'クライアントは135番で場所を尋ね、返された動的ポートへ接続し直す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: 'monitor' }, { id: 'd', title: 'DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: '135番に接続', detail: 'サービスの場所を尋ねる' },
        { id: 'd0', lane: 'd', row: 0, title: 'エンドポイントマッパー', detail: 'TCP 135で待ち受ける' },
        { id: 'c1', lane: 'c', row: 1, title: '動的ポートに接続し直す', detail: '目的のサービスへ接続する' },
        { id: 'd1', lane: 'd', row: 1, title: 'サービス', detail: '動的ポートで待ち受ける' }],
      links: [{ from: 'c0', to: 'd0', label: '問い合わせ', n: '1', dy: -14 }, { from: 'd0', to: 'c0', label: '動的ポートを返す', n: '2', dy: 14 }, { from: 'c1', to: 'd1', label: 'RPC の通信', n: '3' }] }],
    footer: '135番だけを開けても、RPC の通信は完結しない\nWindows Server 2008以降の動的ポートの既定の範囲は、TCP 49152–65535である', footerStrong: true },

  { id: '01-domains-forests-26', title: 'OS、スキーマ、機能レベル、任意機能の4つの状態', message: 'DC の OS とスキーマが新しくても、機能レベルと任意機能は自動では上がらない',
    blocks: [{ type: 'matrix', labelWidth: 180, columns: [{ title: 'DC の OS', icon: S }, { title: 'スキーマ', icon: 'database' }, { title: 'DFL／FFL', icon: 'layers' }, { title: '任意機能', icon: 'toggle-right' }],
      rows: [
        { title: '構成例の値', cells: [
          { title: 'Windows Server 2025', detail: '各 DC（RODC を含む）\nの OS を2025に更新' },
          { title: 'objectVersion 91', detail: 'Windows Server 2025\nのスキーマ（Sch91）' },
          { title: 'Windows Server 2016', detail: 'DFL も FFL も\n2016のまま' },
          { title: 'Recycle Bin だけ有効', detail: 'PAM と Database 32k\npages は未有効のまま' }] },
        { title: '記録される場所', cells: [
          '各 DC の実装コードと\ncomputer オブジェクト',
          'スキーマ NC ルート\n（CN=Schema）',
          '各ドメイン NC ルートと\n構成 NC の CN=Partitions',
          'CN=Partitions や各 DC の\nmsDS-EnabledFeature'] }
      ] }],
    footer: 'DC の OS とスキーマを新しくしても、機能レベルと任意機能は自動では上がらない\n機能レベルが条件を満たしても、任意機能は明示的に有効にするまで変わらない。Database 32k pages は2025の機能レベルが前提なので、この状態ではまだ有効にできない', footerStrong: true }
];
