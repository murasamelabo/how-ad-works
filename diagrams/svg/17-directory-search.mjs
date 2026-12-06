// 第17章 ディレクトリ検索の図（svgfig の型による定義）。中身は diagrams/src/17-directory-search.mjs と同じ。
const S = 'server';
const n = (id, title, detail, icon, tone) => ({ id, title, detail, icon, tone });
export const figures = [
  { id: '17-directory-search-07', title: '検索の段階と、止まったときの現れ方', message: '検索は3つの段階を順に進み、止まる段階によって症状が違う',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '止まると', steps: [
      { title: 'DC の探索', detail: '接続先の DC を決める' },
      { title: '接続と認証', detail: 'TCP 接続\n必要なら TLS の確立\nバインド（接続の認証）' },
      { title: '検索の実行', detail: 'ベース DN とスコープの決定\nフィルターの評価\n属性ごとのアクセス判定\n結果の分割\n参照先の追跡\n終了処理' }],
      responses: [{ title: 'DC が\n見つからない', tone: 'ng' }, { title: '接続や認証で失敗', tone: 'ng' }, { title: '検索は動くが\n属性が見えない', tone: 'ng' }] }],
    footer: '同じ「検索できない」でも、止まる段階で原因が違う', footerStrong: true },

  { id: '17-directory-search-03', title: '通常の LDAP 検索と GC への検索の接続先と範囲', message: '389番は自ドメインの完全レプリカを、GC の3268番はフォレスト全体の部分属性を検索する',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'dc', title: 'ドメインの DC', icon: S, nodes: [n('sd', '検索の処理', 'フィルターと\nACL を評価する'), n('nc', 'ドメインの NC', '完全レプリカ\nすべての属性', 'database')] },
      { id: 'ap', title: 'クライアント', icon: 'monitor', nodes: [n('app', 'アプリケーション', '検索先の DC と\nポートを選び\n結果を受け取る', 'monitor')] },
      { id: 'gc', title: 'GC である DC', icon: 'globe', nodes: [n('sg', '検索の処理', 'フィルターと\nACL を評価する'), n('ng', '全ドメインの NC', '一部の属性\n（PAS）だけ', 'database')] }
    ], links: [{ from: 'app', to: 'sd', label: 'LDAP：389／636', bi: true }, { from: 'app', to: 'sg', label: 'GC：3268／3269', bi: true }, { from: 'sd', to: 'nc', label: '読む' }, { from: 'sg', to: 'ng', label: '読む' }] }],
    footer: '最初から TLS なら、通常は636番、GC は3269番を使う。GC の検索で使える属性は部分属性セット（PAS）に限られる。' },

  { id: '17-directory-search-08', title: 'アプリケーションから DC までの経路', message: 'LDAP API と ADSI・.NET は LDAP のポートへ直接、AD モジュールは ADWS へ接続する',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'cl', title: 'クライアント', icon: 'monitor', nodes: [n('c1', 'LDAP API', 'Wldap32など\nプロトコルの操作を直接扱う'), n('c2', 'ADSI と.NET', 'IDirectorySearch\nDirectorySearcher'), n('c3', 'AD モジュール', 'PowerShell のコマンドレット')] },
      { id: 'dc', title: 'DC', icon: S, nodes: [n('ldap', 'LDAP のポート', '389番\n（TLS は636番）'), n('proc', 'LDAP の処理', '検索を実行する\nコマンドレットの\n要求も DC の中で\n実行する'), n('adws', 'ADWS', 'AD Web Services\nTCP 9389')] }
    ], links: [{ from: 'c1', to: 'ldap', label: 'LDAP' }, { from: 'c2', to: 'ldap', label: 'LDAP' }, { from: 'c3', to: 'adws', label: '9389番' }, { from: 'ldap', to: 'proc' }, { from: 'adws', to: 'proc' }] }] },

  { id: '17-directory-search-09', title: 'TCP、BER、TLS、SASL の役割', message: 'TCP と BER に暗号化や認証の働きはなく、保護と認証を担うのは TLS と SASL',
    blocks: [{ type: 'matrix', labelWidth: 120, columns: [{ title: '役割', icon: 'layers' }, { title: '取り違えやすい点', icon: 'triangle-alert', tone: 'warn' }], rows: [
      { title: 'TCP', cells: ['バイト列を順序どおりに届ける', { title: 'LDAP の成功とは別', detail: '接続できても、バインドの拒否や\n検索の上限、失敗の最終結果がありうる' }] },
      { title: 'BER', cells: ['LDAP のメッセージを符号化する', { title: '暗号化ではない', detail: '解析ツールにかければ\nフィルターも属性値もそのまま読める' }] },
      { title: 'TLS', cells: ['メッセージを暗号化し\n証明書でサーバーの名前を確かめる', { title: '保護の有無の判断', detail: 'パケットが読めないことでは判断しない\nTLS の確立や交渉された認証方式を見る' }] },
      { title: 'SASL', cells: ['認証し、必要なら署名や暗号化を\nLDAP の接続に組み込む', { title: '使うだけでは決まらない', detail: 'Kerberos で認証されたとも\n暗号化されたとも限らない' }] }
    ] }] },

  { id: '17-directory-search-47', title: 'クラスの継承と objectClass、objectCategory の値', message: 'objectClass は上位のクラスをすべて持つ多値、objectCategory は分類を表す単一値',
    blocks: [{ type: 'topology', gap: 360, groups: [
      { id: 'cl', title: 'クラスの継承（スキーマ）', icon: 'folder-tree', nodes: [n('ku', 'user'), n('ko', 'organizationalPerson'), n('kp', 'person'), n('kt', 'top')] },
      { id: 'va', title: 'ユーザーの属性の値', icon: 'tag', nodes: [n('oc', 'ユーザーの objectClass（多値）', 'top、person、organizationalPerson、user'), n('ocat', 'objectCategory（単一値）', 'オブジェクトの分類を表す1つの DN')] }
    ], links: [{ from: 'ku', to: 'ko', label: '継承元' }, { from: 'ko', to: 'kp', label: '継承元' }, { from: 'kp', to: 'kt', label: '継承元' }, { from: 'ku', to: 'oc', label: '上位のクラスもすべて入る' }] },
      { type: 'grid', groups: [{ title: 'ユーザーだけを選ぶには、2つの条件を組み合わせる', cols: 1, rowHeight: 90, items: [
        { name: '(&(objectCategory=person)(objectClass=user))', detail: 'objectCategory=person だけでは連絡先も、objectClass=user だけではコンピューターも一致する', icon: 'filter' }] }] }] },

  { id: '17-directory-search-11', title: '属性が結果に出ない4つの理由', message: '要求していない、スキーマにない、値がない、権限がない、のどれでもありうる',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'tp', title: '結果にその属性がない', icon: 'search', nodes: [n('top', '結果にその属性がない', '理由によって対処が違う')] },
      { id: 'rs', title: '4つの理由', icon: 'list-checks', nodes: [n('r1', '要求していない', '返す属性の一覧に\n入れていない'), n('r2', 'スキーマにない', 'クラスに許された\n属性ではない'), n('r3', '値がない', 'オブジェクトに\n値が設定されて\nいない'), n('r4', '権限がない', '読む許可が\nACL にない')] }
    ], links: [{ from: 'top', to: 'r1' }, { from: 'top', to: 'r2' }, { from: 'top', to: 'r3' }, { from: 'top', to: 'r4' }] }],
    footer: '理由によって、調べる場所も対処も違う' },

  { id: '17-directory-search-06', title: 'DN をオブジェクトから親へ読む', message: 'DN は、オブジェクト自身の RDN に、親の RDN を順にたどって並べた名前',
    blocks: [{ type: 'grid', groups: [{ cols: 1, rowHeight: 56, items: [{ name: 'CN=Aoi,OU=People,DC=ad,DC=example,DC=com', icon: 'tag' }] }] },
      { type: 'topology', gap: 130, groups: [
      { id: 'ga', title: 'ユーザーのオブジェクト', icon: 'user', nodes: [n('ao', 'Aoi', 'ユーザーのオブジェクト', 'user'), n('a1', 'CN=Aoi', 'オブジェクトの RDN'), n('b1', 'OU=People', '親の OU'), n('c1', 'DC=ad,DC=example,DC=com', '親のドメイン')] },
      { id: 'gb', title: '親の OU', icon: 'folder', nodes: [n('ou', 'People', '親の OU', 'folder'), n('b2', 'OU=People', 'この OU の RDN'), n('c2', 'DC=ad,DC=example,DC=com', '親のドメイン')] },
      { id: 'gc', title: 'ドメイン', icon: 'globe', nodes: [n('dm', 'ad.example.com', 'ドメイン', 'globe'), n('c3', 'DC=ad,DC=example,DC=com', 'DNS 名から決まる')] }
    ], links: [{ from: 'ao', to: 'ou', label: '親', dash: true }, { from: 'ou', to: 'dm', label: '親', dash: true }] }],
    footer: 'DN は配置を含む。objectGUID は別の識別子で、移動しても変わらない。', footerStrong: true },

  { id: '17-directory-search-12', title: 'OU の移動で変わるものと変わらないもの', message: 'OU を移動すると、その下のオブジェクトの DN は変わるが、objectGUID は変わらない',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'b', title: '移動の前', icon: 'history', nodes: [n('dn1', 'DN', 'CN=Ren,OU=Tokyo,\nOU=People,\nDC=ad,DC=example,DC=com'), n('gd1', 'objectGUID', 'オブジェクトを識別する値')] },
      { id: 'a', title: '移動の後（OU=Tokyo を移動）', icon: 'folder-tree', nodes: [n('dn2', 'DN', 'CN=Ren,OU=Tokyo,\nOU=Osaka,OU=People,\nDC=ad,DC=example,DC=com'), n('gd2', 'objectGUID', '移動の前と同じ値', undefined, 'ok')] }
    ], links: [{ from: 'dn1', to: 'dn2', label: '移動で変わる' }, { from: 'gd1', to: 'gd2', label: '変わらない' }] }],
    footer: 'DN の文字列を主キーにすると、OU を1つ移動しただけで、その下のオブジェクトへの参照がすべて切れる', footerStrong: true },

  { id: '17-directory-search-13', title: 'rootDSE が答える内容', message: 'rootDSE は、接続した DC 自身が保持する NC や対応する機能、DC ごとの値を答える',
    blocks: [{ type: 'grid', groups: [{ title: 'rootDSE：接続した DC 自身の情報', cols: 3, rowHeight: 130, items: [
      { name: '保持する NC', detail: 'namingContexts\ndefaultNamingContext', icon: 'database' },
      { name: '構成 NC とスキーマ NC', detail: 'configurationNamingContext\nschemaNamingContext', icon: 'folder-tree' },
      { name: '対応する制御', detail: 'supportedControl\nページングやソートなど', icon: 'sliders-horizontal' },
      { name: '対応する拡張操作', detail: 'supportedExtension\nStartTLS や高速バインド（Fast Bind）など', icon: 'plug' },
      { name: '対応する SASL 方式', detail: 'supportedSASLMechanisms\nGSSAPI や GSS-SPNEGO など', icon: 'key-round' },
      { name: 'DC ごとに違う値', detail: 'dnsHostName\nhighestCommittedUSN', icon: S }] }] }],
    footer: 'namingContexts と crossRef は別。namingContexts は接続した DC が持つ NC、crossRef はフォレストにある NC。', footerStrong: true },

  { id: '17-directory-search-05', title: 'LDAP 検索のベース DN と3つのスコープ', message: 'base は起点自身、one level は直下の子、subtree は配下全体を対象にする',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'base', title: 'base：起点だけ（1件）', icon: 'folder', nodes: [n('root', 'OU=People', 'ベース DN')] },
      { id: 'one', title: 'one level：直下の子（3件）', icon: 'folder-tree', nodes: [n('k1', 'CN=Aoi', 'ユーザー'), n('k2', 'OU=Osaka', 'OU'), n('k3', 'OU=Tokyo', 'OU')] },
      { id: 'deep', title: 'さらに下の子', icon: 'folder-tree', nodes: [n('gk', 'CN=Ren', 'Tokyo の下')] }
    ], links: [{ from: 'root', to: 'k1', label: '親子', dash: true }, { from: 'root', to: 'k2', label: '親子', dash: true }, { from: 'root', to: 'k3', label: '親子', dash: true }, { from: 'k3', to: 'gk', label: '親子', dash: true }] }],
    footer: 'subtree：起点と配下のすべて（5件）。スコープは深さを決める。何を選ぶかはフィルターで指定する。' },

  { id: '17-directory-search-14', title: '範囲、行、列を決める3つの指定', message: 'ベース DN とスコープは範囲を、フィルターは行を、要求する属性は列を決める',
    blocks: [{ type: 'matrix', labelWidth: 150, columns: [{ title: 'department', icon: 'filter' }, { title: 'telephoneNumber', icon: 'phone' }], rows: [
      { title: '', cells: [{ title: 'Engineering', tone: 'ok' }, { title: '番号', tone: 'ok' }] },
      { title: '', cells: ['Sales', '番号'] },
      { title: '', cells: [{ title: 'Engineering', tone: 'ok' }, { title: '番号', tone: 'ok' }] }
    ] },
      { type: 'grid', groups: [{ cols: 3, rowHeight: 110, items: [
        { name: 'ベース DN とスコープ', detail: '表に入る範囲を決める', icon: 'folder-tree' }, { name: 'フィルター', detail: '(department=Engineering)\nで行を選ぶ', icon: 'list-filter' }, { name: '要求する属性', detail: 'telephoneNumber だけを返す\n列を選ぶ', icon: 'table' }] }] }],
    footer: 'ベース DN とスコープが決める範囲が表全体。department 列は条件に使う列、telephoneNumber 列は要求する属性（返す列）。\n結果は、選ばれた行と要求した列が重なる、色付きの値。部門は条件に使っても、要求しなければ結果には出ない。' },

  { id: '17-directory-search-15', title: '検索の応答の3種類のメッセージ', message: 'DC は同じ MessageID で、エントリー、参照、最終結果の順に応答する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'cl', title: 'クライアント', icon: 'monitor' }, { id: 'dc', title: 'DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'cl', row: 0, title: 'SearchRequest', detail: '要求ごとに MessageID を付ける' }, { id: 'd0', lane: 'dc', row: 0, title: '要求を受ける', detail: '同じ MessageID で応答する' },
        { id: 'd1', lane: 'dc', row: 1, title: 'SearchResultEntry', detail: '一致した1件の DN と属性' }, { id: 'c1', lane: 'cl', row: 1, title: 'エントリーを受け取る', detail: '一致した件数ぶん届く' },
        { id: 'd2', lane: 'dc', row: 2, title: 'SearchResultReference', detail: '続きを探す別のサーバー' }, { id: 'c2', lane: 'cl', row: 2, title: '参照を受け取る', detail: '追跡するかは設定しだい' },
        { id: 'd3', lane: 'dc', row: 3, title: 'SearchResultDone', detail: '最終結果の結果コード' }, { id: 'c3', lane: 'cl', row: 3, title: '最終結果を確かめる', detail: 'エントリーが届いても成功とは限らない', tone: 'ok' }],
      links: [{ from: 'c0', to: 'd0', label: '検索要求', n: 1 }, { from: 'd1', to: 'c1', label: '1件ずつ', n: 2 }, { from: 'd2', to: 'c2', label: '参照があれば', n: 3 }, { from: 'd3', to: 'c3', label: '最後に1回', n: 4 }] }],
    footer: 'クライアントは要求ごとに MessageID を付け、DC は同じ番号で応答する。番号は通信の順を表す。' },

  { id: '17-directory-search-16', title: '処理できない制御の扱い', message: '処理できない制御は、critical なら操作全体がエラーになり、そうでなければ無視される',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '制御を付けた検索', detail: 'ページングや\nソートなど' },
      { title: 'サーバーは処理できるか', detail: 'はい：制御どおりに処理する\nいいえ：critical かを調べる' },
      { title: 'critical か', detail: 'はい：操作全体をエラーにする\nいいえ：制御を無視して続ける' }] },
      { type: 'verdicts', head: ['条件', '結果'], rowHeight: 96, rows: [
        { cause: 'サーバーが処理できる', detail: '「処理できるか」に はい', icon: 'check', ok: true, verdict: '制御どおりに処理する' },
        { cause: '処理できず、critical である', detail: '「critical か」に はい', icon: 'octagon-alert', ok: false, verdict: '操作全体を\nエラーにする' },
        { cause: '処理できず、critical でない', detail: '「critical か」に いいえ', icon: 'eye-off', ok: false, verdict: '制御を無視して操作を続ける', vdetail: '応答の制御を見ないと、無視されたことに\n気付かない（ソート済みと思い込むなど）' }] }] },

  { id: '17-directory-search-46', title: 'フィルターは演算子と条件の木になる', message: 'フィルターは演算子を先頭にした括弧の論理式で、条件を木の形に組み合わせる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'fa', title: '1つ目のフィルター：すべての条件を満たす', icon: 'filter', nodes: [n('a0', '&（AND）：括弧の中のすべてが成り立つとき一致')] },
      { id: 'ac', title: '3つの条件', icon: 'list-checks', nodes: [n('a1', 'objectCategory=person'), n('a2', 'objectClass=user'), n('a3', 'sAMAccountName=aoi')] }
    ], links: [{ from: 'a0', to: 'a1' }, { from: 'a0', to: 'a2' }, { from: 'a0', to: 'a3' }] },
      { type: 'topology', gap: 100, groups: [
      { id: 'fo', title: '2つ目のフィルター：どれか1つを満たす', icon: 'filter', nodes: [n('o0', '|（OR）：括弧の中のどれか1つが成り立てば一致')] },
      { id: 'oc', title: '2つの条件', icon: 'list-checks', nodes: [n('o1', 'department=Engineering'), n('o2', 'department=Research')] }
    ], links: [{ from: 'o0', to: 'o1' }, { from: 'o0', to: 'o2' }] }] },

  { id: '17-directory-search-17', title: '属性のないオブジェクトは NOT の条件に一致する', message: '部門を持たないオブジェクトは、(!(department=Sales))が TRUE になり結果に入る',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'go', title: 'オブジェクト', icon: 'box', nodes: [n('obj', '属性のない\nオブジェクト', 'department を\n持たない')] },
      { id: 'gc', title: '条件の評価', icon: 'filter', nodes: [n('c1', '(department=Sales)', '属性がないので\nFALSE'), n('d1', '(department=*)', '属性がないので\nFALSE')] },
      { id: 'gr', title: '結果への影響', icon: 'list-checks', nodes: [n('c2', '(!(department=Sales))', 'FALSE の否定なので TRUE\n結果に入ってしまう', undefined, 'ng'), n('d2', '存在の条件を AND で加える', '(&(department=*)\n(!(department=Sales)))\nFALSE なので結果に入らない', undefined, 'ok')] }
    ], links: [{ from: 'obj', to: 'c1' }, { from: 'obj', to: 'd1' }, { from: 'c1', to: 'c2', label: 'NOT' }, { from: 'd1', to: 'd2', label: 'AND' }] }],
    footer: '意図しないときは、存在の条件(department=*)を AND で加え、結果から外す' },

  { id: '17-directory-search-18', title: '(objectCategory=contact)の置き換え', message: 'objectCategory=contact は Person の DN に置き換わり、ユーザーも一致する',
    blocks: [{ type: 'compare', panels: [
      { title: '(objectCategory=contact)で検索する', flow: [
        { title: '(objectCategory=\ncontact)', icon: 'filter', label: '置き換え' },
        { title: '置き換えた後の条件', detail: '(objectCategory=\nCN=Person,CN=Schema,…)', icon: 'replace', label: '検索' },
        { title: 'user 2件\ncontact 1件', detail: 'ユーザーも一致する', icon: 'users', tone: 'warn' }] },
      { title: '(objectClass=contact)で検索する', flow: [
        { title: '(objectClass=\ncontact)', icon: 'filter', label: '置き換えなし' },
        { title: 'contact 1件', detail: 'contact だけが\n一致する', icon: 'user', tone: 'ok' }] }
    ] }],
    footer: '画面17-12の例：OU=People にユーザー2人（Aoi と Ren）と連絡先1件がある', footerStrong: true },

  { id: '17-directory-search-19', title: 'ANR が条件を書き換える仕組み', message: 'ANR の条件は、DC が前方一致の条件の OR に書き換えてから検索される',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gp', title: 'クライアントが送る条件', icon: 'monitor', nodes: [n('p', '(anr=ao ki)', 'クライアントが送る条件\nDC は最初の空白で値を2つに分け、\n次の3つの条件の OR に書き換える')] },
      { id: 'gk', title: '書き換えた3つの条件', icon: 'filter', nodes: [n('k1', '値の全体で前方一致', 'ANR の各属性が\n「ao ki」で始まる'), n('k2', '名が ao、姓が ki', 'givenName=ao*\nかつ sn=ki*'), n('k3', '名が ki、姓が ao', 'givenName=ki*\nかつ sn=ao*')] }
    ], links: [{ from: 'p', to: 'k1', label: 'OR' }, { from: 'p', to: 'k2', label: 'OR' }, { from: 'p', to: 'k3', label: 'OR' }] }],
    footer: 'ANR の対象はスキーマで決まる。searchFlags の ANR のビット（fANR）を持つ属性が対象になる。\nlegacyExchangeDN だけは常に完全一致で比べられる。', footerStrong: true },

  { id: '17-directory-search-01', title: 'LDAP 検索の段階', message: '接続と TLS、バインド、検索要求、応答の順に進み、続きがあれば要求を送り直す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'cl', title: 'クライアント', icon: 'monitor' }, { id: 'dc', title: 'DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'cl', row: 0, title: '接続と TLS', detail: '名前・ポート・証明書を検証する' }, { id: 'd0', lane: 'dc', row: 0, title: '接続を受ける', detail: 'TCP 接続と TLS の確立' },
        { id: 'c1', lane: 'cl', row: 1, title: 'バインド', detail: '認証と保護を確立する' }, { id: 'd1', lane: 'dc', row: 1, title: '主体を決める', detail: '誰として処理するか' },
        { id: 'c2', lane: 'cl', row: 2, title: 'SearchRequest', detail: 'base・scope・filter' }, { id: 'd2', lane: 'dc', row: 2, title: '候補と ACL の評価', detail: 'インデックスで候補を選び権限を評価' },
        { id: 'd3', lane: 'dc', row: 3, title: '結果と最終応答', detail: 'entry・reference・結果コード' }, { id: 'c3', lane: 'cl', row: 3, title: '続きと終了', detail: 'cookie・range を調べる' },
        { id: 'c4', lane: 'cl', row: 4, title: '検索要求を送り直す', detail: '続きがあるとき' }],
      links: [{ from: 'c0', to: 'd0', label: 'TCP・TLS', n: 1 }, { from: 'c1', to: 'd1', label: 'バインド', n: 2 }, { from: 'c2', to: 'd2', label: '検索要求', n: 3 }, { from: 'd3', to: 'c3', label: '応答', n: 4 },
        { from: 'c0', to: 'c1', label: '保護成立' }, { from: 'c1', to: 'c2', label: '要求' }, { from: 'd2', to: 'd3', label: '返却' }, { from: 'c3', to: 'c4', label: '続きの要求' }] }],
    footer: '番号は通信の順、細い矢印は同じ側の中での順序を表す' },

  { id: '17-directory-search-45', title: '接続を使い回すときのバインドの状態', message: '接続には最後に成功したバインドの主体が残り、以後の操作はその権限で実行される',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'sh', title: '1本の接続を使い回す', icon: 'cable', nodes: [n('s2', '利用者 B の要求', 'バインドし直さなければ\nA の権限で実行される', undefined, 'ng'), n('s1', '利用者 A がバインド', '接続の認証状態が A になる'), n('s3', '利用者 B がバインド', '進行中の A の検索は\n中止される')] },
      { id: 'sp', title: '利用者ごとに接続を分ける', icon: 'users', nodes: [n('ra', '接続1', 'A としてバインド\nA の検索は A の権限', undefined, 'ok'), n('rb', '接続2', 'B としてバインド\nB の検索は B の権限', undefined, 'ok')] }
    ], links: [{ from: 's1', to: 's2', label: 'そのまま使う' }, { from: 's1', to: 's3', label: 'バインドする' }] }],
    footer: '高速バインド（Fast Bind）は使い回しに使えない：バインドに成功しても接続は匿名として扱われ、利用者ごとの検索には使えない', footerStrong: true },

  { id: '17-directory-search-20', title: '通常のバインドと高速バインド（Fast Bind）の違い', message: '通常のバインドは主体の権限で操作でき、高速バインドは資格情報の確認だけが目的',
    blocks: [{ type: 'matrix', labelWidth: 180, columns: [{ title: '通常のバインド', icon: 'key-round' }, { title: '高速バインド（Fast Bind）', icon: 'zap', tone: 'acc' }], rows: [
      { title: '認可の情報', cells: [{ title: '認可の情報を作る', detail: '認証した主体の\n認可の情報を組み立てる' }, { title: '作らない', detail: '接続は匿名として扱われる', tone: 'acc' }] },
      { title: '検索', cells: [{ title: '主体の権限で検索できる', detail: 'バインドした主体の\n権限で検索できる' }, { title: '利用者ごとの検索には使えない', tone: 'acc' }] },
      { title: '新しいバインド', cells: [{ title: '進行中の操作が中止される' }, { title: '同時に進められる', detail: '別々の資格情報の simple bind を\n同時に進められる', tone: 'acc' }] },
      { title: '接続の使い方', cells: [{ title: '最後に成功したバインドの\n主体で操作する' }, { title: '拡張操作で有効にし、戻せない', detail: 'simple bind だけを受け付ける', tone: 'acc' }] }
    ] }] },

  { id: '17-directory-search-21', title: 'LDAP に関わるポートと用途', message: '検索の前に DC の探索と認証のポートが要り、途中で閉じていればその段階で失敗する',
    blocks: [{ type: 'grid', groups: [
      { title: 'DC を見つける', cols: 2, rowHeight: 100, items: [{ name: '53番', detail: 'DC の名前を引く\n（DNS）', icon: 'search' }, { name: 'UDP 389番', detail: 'LDAP ping\n（DC の探索）', icon: 'radio-tower' }] },
      { title: '認証', cols: 2, rowHeight: 100, items: [{ name: '88番', detail: 'Kerberos の\nチケットを取る', icon: 'key-round' }] },
      { title: '管理ツール', cols: 2, rowHeight: 100, items: [{ name: '9389番', detail: 'ADWS\n（RSAT の管理ツール）', icon: 'wrench' }] },
      { title: 'LDAP の検索', cols: 4, rowHeight: 100, items: [{ name: '389番', detail: 'SASL の署名・暗号化\nまたは StartTLS', icon: 'plug' }, { name: '636番', detail: 'LDAPS\n最初から TLS', icon: 'lock' }, { name: '3268番', detail: 'GC\nドメインをまたぐ検索', icon: 'globe' }, { name: '3269番', detail: 'GC\n最初から TLS', icon: 'lock' }] }] }],
    footer: 'どれか1つのポートが途中で閉じていれば、その段階で失敗する', footerStrong: true },

  { id: '17-directory-search-23', title: 'リフェラルが返る2つの形', message: '持たない NC が起点なら referral（10）で0件、途中に別の NC があれば継続参照が返る',
    blocks: [{ type: 'compare', panels: [
      { title: 'ベース DN が持たない NC にある', flow: [
        { title: '検索のベース DN', detail: 'ベース DN が子ドメインの NC にある', icon: 'folder' }, { title: 'DC の判断', detail: '起点の NC のレプリカを持たない', icon: S },
        { title: 'DC の応答', detail: '最終結果 referral（10）、0件', icon: 'arrow-right' }, { title: '追跡しない場合', detail: '検索は参照のエラーで終わる', icon: 'circle-x', tone: 'ng' }] },
      { title: 'ベース DN は持つ NC の中、途中に別の NC', flow: [
        { title: '検索のベース DN', detail: 'ベース DN は親ドメインの NC（subtree）', icon: 'folder' }, { title: 'DC の判断', detail: '範囲の途中に別の NC がある', icon: S },
        { title: 'DC の応答', detail: '持つ部分の結果と継続参照', icon: 'arrow-right' }, { title: '追跡しない場合', detail: 'DC が持つ部分だけの結果で終わる', icon: 'circle-alert', tone: 'warn' }] }
    ] }] },

  { id: '17-directory-search-24', title: 'ベース DN に応じて DC が返す応答', message: 'DC はベース DN を調べて、検索するか、referral（10）か、上位の参照かを決める',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'DC に届いた検索', detail: 'ベース DN を調べる' },
      { title: 'ベース DN は持つ NC の中か', detail: 'はい：この DC で検索する\nいいえ：crossRef を調べる' },
      { title: 'crossRef がある NC か', detail: 'はい：referral（10）を返す\nいいえ：上位の参照を返す' }] },
      { type: 'verdicts', head: ['条件', '応答'], rowHeight: 104, rows: [
        { cause: '持つ NC の中', detail: '「持つ NC の中か」に はい', icon: 'database', ok: true, verdict: 'この DC で検索する', vdetail: '範囲の途中に別の NC があれば\n継続参照を返す' },
        { cause: '持たないが、crossRef のある NC', detail: '「crossRef がある NC か」に はい', icon: 'link', ok: true, verdict: 'referral（10）を返す', vdetail: 'オブジェクトは0件\n参照先は NC を持つサーバー' },
        { cause: 'どちらにも当てはまらない', detail: '「crossRef がある NC か」に いいえ', icon: 'circle-help', ok: false, verdict: '上位の参照を返す', vdetail: '管理者が指定した上位のサーバー、または DC=の並びから作る DNS 名\n（CN=a,CN=b,DC=c,DC=d,DC=e なら c.d.e）' }] }] },

  { id: '17-directory-search-25', title: '参照を追跡する手順', message: '参照を追跡すると、参照先の DC へ新しく接続して改めてバインドし、同じ検索をやり直す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'o', title: '最初の DC', icon: S }, { id: 'c', title: 'クライアント', icon: 'monitor' }, { id: 't', title: '参照先の DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: '検索を送る', detail: '起点は持たない NC' }, { id: 'o0', lane: 'o', row: 0, title: '参照を返す', detail: 'referral（10）' },
        { id: 'c1', lane: 'c', row: 1, title: '参照を追跡する', detail: '参照先へ新しく接続' }, { id: 't1', lane: 't', row: 1, title: '接続を受ける', detail: 'TLS と認証をやり直す' },
        { id: 'c2', lane: 'c', row: 2, title: '検索をやり直す', detail: '同じ検索を送る' }, { id: 't2', lane: 't', row: 2, title: '検索を処理する', detail: '参照先の ACL で判定', tone: 'ok' }],
      links: [{ from: 'c0', to: 'o0', label: '検索', n: 1, dy: -14 }, { from: 'o0', to: 'c0', label: '参照', n: 2, dy: 14 }, { from: 'c1', to: 't1', label: '接続と認証', n: 3 }, { from: 'c2', to: 't2', label: '検索', n: 4, dy: -14 }, { from: 't2', to: 'c2', label: '結果', n: 5, dy: 14 }, { from: 'c0', to: 'c1' }, { from: 'c1', to: 'c2' }] }],
    footer: '元の DC との認証は引き継がれない：TLS や Kerberos の認証は、参照先との間で改めて成り立つ必要がある', footerStrong: true },

  { id: '17-directory-search-26', title: 'GC の部分レプリカ', message: 'GC の部分レプリカには、部分属性セット（PAS）に入る属性だけが複製される',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'fu', title: 'ドメインの DC：CN=Ren の完全レプリカ', icon: S, nodes: [n('a1', '名前', '値がある'), n('a2', 'objectGUID', '値がある'), n('a3', '独自の属性', '値がある')] },
      { id: 'pa', title: 'GC：CN=Ren の部分レプリカ', icon: 'globe', nodes: [n('b1', '名前', '値がある'), n('b2', 'objectGUID', '値がある'), n('b3', '独自の属性', 'GC にはない', undefined, 'ng')] }
    ], links: [{ from: 'a1', to: 'b1', label: '複製' }, { from: 'a2', to: 'b2', label: '複製' }, { from: 'a3', to: 'b3', label: '複製されない', dash: true }] }],
    footer: 'GC で独自の属性を条件にすると、その条件は FALSE と評価され、実際には値を持つオブジェクトも結果から漏れる', footerStrong: true },

  { id: '17-directory-search-02', title: 'GC とドメイン完全レプリカ', message: 'GC で候補を探し、必要な属性が GC にないときは候補の DN で完全レプリカから読む',
    blocks: [{ type: 'lanes', lanes: [{ id: 'gc', title: 'GC', icon: 'globe' }, { id: 'cl', title: 'クライアント', icon: 'monitor' }, { id: 'dc', title: '対象ドメインの DC', icon: S }],
      steps: [
        { id: 'g0', lane: 'gc', row: 0, title: 'GC で検索', detail: 'フォレストの部分属性' }, { id: 'k0', lane: 'cl', row: 0, title: '候補を探す', detail: '目的と必要属性を決める' },
        { id: 'k1', lane: 'cl', row: 1, title: '詳細を求める', detail: 'GC にない属性が要るとき\n候補の DN で求める' }, { id: 'd1', lane: 'dc', row: 1, title: '対象の DC', detail: '完全レプリカと ACL' }],
      links: [{ from: 'k0', to: 'g0', label: '候補検索', n: 1, dy: -14 }, { from: 'g0', to: 'k0', label: '候補の DN', n: 2, dy: 14 }, { from: 'k1', to: 'd1', label: '詳細要求', n: 3, dy: -14 }, { from: 'd1', to: 'k1', label: '許可属性', n: 4, dy: 14 }, { from: 'k0', to: 'k1' }] }],
    footer: '詳細の取得は GC とは別の接続：対象の DC でも、通信の保護と ACL の判定が改めて働く', footerStrong: true },

  { id: '17-directory-search-27', title: '空のベース DN の意味は組み合わせで変わる', message: 'ベース DN を空にしても、ポート、スコープ、制御の組み合わせで意味が変わる',
    blocks: [{ type: 'verdicts', head: ['ポートとスコープ', 'ベース DN を空にすると'], rowHeight: 104, rows: [
      { cause: '389番・base', detail: 'ベース DN を空にする', icon: 'plug', ok: true, verdict: 'rootDSE を読む', vdetail: '接続した DC 自身の情報' },
      { cause: '389番・one-level／subtree', detail: 'ベース DN を空にする', icon: 'plug', ok: false, verdict: 'フォレスト全体は対象外', vdetail: '通常の LDAP のポートの検索' },
      { cause: '3268番（GC）・subtree', detail: 'ベース DN を空にする', icon: 'globe', ok: true, verdict: '全ドメイン NC＋構成・スキーマ NC', vdetail: 'フォレスト横断検索\n（PAS の属性、アプリ NC 除く）' },
      { cause: '389番＋PHANTOM_ROOT 制御', detail: 'ベース DN を空にする', icon: 'layers', ok: true, verdict: 'DC が持つすべての NC', vdetail: 'AD DS はアプリケーション\nパーティションを除く（AD LDS は含む）' }] }] },

  { id: '17-directory-search-40', title: 'forward リンクと back リンクの関係', message: 'member に DN を入れると、DC が逆向きに memberOf を組み立てる。memberOf には直接書けない',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'fw', title: 'forward リンク：\n値を書く側', icon: 'pencil', nodes: [n('g', 'グループ', 'member に\nユーザー A の DN を入れる')] },
      { id: 'bk', title: 'back リンク：\n読むだけの側', icon: 'eye', nodes: [n('u', 'ユーザー A', 'memberOf に\nグループが現れる')] },
      { id: 'no', title: 'memberOf に現れない関係', icon: 'ban', weight: 1.3, nodes: [n('n1', 'プライマリグループ', 'member に記録されない'), n('n2', '入れ子のグループ', '間接の所属は現れない'), n('n3', '接続先が member を\n持たない', 'そのグループは現れない')] }
    ], links: [{ from: 'g', to: 'u', label: 'DC が逆向きに組み立てる' }] }],
    footer: 'linkID で対になる：forward リンクの linkID は偶数、back リンクはそれに1を加えた奇数\nmember と memberOf、manager と directReports が例である', footerStrong: true },

  { id: '17-directory-search-28', title: '接続先で変わる memberOf', message: 'memberOf は接続した DC が持つ member から組み立てるので、接続先で現れるグループが変わる',
    blocks: [{ type: 'matrix', labelWidth: 220, columns: [{ title: 'GC でない A の DC に389番で接続', icon: S }, { title: 'B のドメインの GC に3268番で接続', icon: 'globe' }], rows: [
      { title: 'A のグローバルグループ', cells: [{ title: '現れる', tone: 'ok' }, { title: '現れない', detail: 'member を持たない' }] },
      { title: 'B のユニバーサルグループ', cells: [{ title: '現れない', detail: 'メンバーは複製されない' }, { title: '現れる', tone: 'ok' }] },
      { title: 'C のドメインローカルグループ', cells: [{ title: '現れない', detail: 'メンバーは複製されない' }, { title: '現れない', detail: 'member を持たない' }] }
    ] }],
    footer: 'A のユーザーが属するグループを、接続先ごとに示す。\nmemberOf は接続した DC が持つ member から組み立てられる。ほかのドメインの GC に複製される member は、ユニバーサルグループだけである。' },

  { id: '17-directory-search-31', title: '候補が結果になるまでの ACL の判定', message: '候補は、見えるか、読めるか、許可が足りるかを ACL で順に判定される',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ck', title: 'ACL による判定（候補ごと）', icon: 'shield-check', nodes: [n('s0', '候補', '選ばれた\nオブジェクト'), n('s1', '見えるか', '親に\nList Contents\nの許可'), n('s2', '読めるか', 'Read Property\nの許可'), n('s3', '許可が足りるか', '機密属性だけに\nCONTROL_ACCESS\nの許可が要る'), n('s4', '結果', '要求した属性の\n値が返る', undefined, 'ok')] },
      { id: 'xx', title: '判定を通らないとき', icon: 'ban', nodes: [n('x1', '一覧に出ない', 'オブジェクトが\n結果に入らない', undefined, 'ng'), n('x2', '値が返らない', '名前は見えても\n値は読めない', undefined, 'ng'), n('x3', '値が外れる', '許可がなければ外れる\n2025の DC は暗号化なしの\n接続でも外す', undefined, 'ng')] }
    ], links: [{ from: 's0', to: 's1', label: 'はい' }, { from: 's1', to: 's2', label: 'はい' }, { from: 's2', to: 's3', label: 'はい' }, { from: 's3', to: 's4', label: 'はい' }, { from: 's1', to: 'x1', label: 'いいえ', dash: true }, { from: 's2', to: 'x2', label: 'いいえ', dash: true }, { from: 's3', to: 'x3', label: 'いいえ', dash: true }] }],
    footer: '親のコンテナーの許可でオブジェクトが見え、属性を読む許可で値が返り、機密属性にはさらに追加の許可が要る' },

  { id: '17-directory-search-41', title: '利用者とサービスアカウントで変わる見える範囲', message: 'バインドした主体の権限で ACL が判定され、結果はその主体が読める範囲になる',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'us', title: '利用者自身の資格情報でバインド', icon: 'user', nodes: [n('ua', 'アプリケーション', '利用者の資格情報で\n接続する', 'monitor'), n('ud', 'DC', 'ACL を利用者の権限で\n判定する', S), n('ur', '結果', '利用者が読める範囲\nだけが返る', 'list-checks', 'ok')] },
      { id: 'sv', title: 'サービスアカウントでバインド', icon: 'key-round', nodes: [n('sa', 'アプリケーション', 'サービスアカウントで\n接続する', 'monitor'), n('sd', 'DC', 'サービスアカウントの\n権限で ACL を判定', S), n('sr', '結果', 'サービスアカウントが\n読める範囲が返る', 'list-checks', 'warn')] }
    ], links: [{ from: 'ua', to: 'ud', label: '検索' }, { from: 'ud', to: 'ur', label: '結果' }, { from: 'sa', to: 'sd', label: '検索' }, { from: 'sd', to: 'sr', label: '結果' }] }],
    footer: 'サービスアカウントでバインドしただけでは、利用者ごとの制限はかからない。\n利用者ごとに見せる属性とオブジェクトは、アプリケーションが認可で決める。', footerStrong: true },

  { id: '17-directory-search-33', title: 'ページングのやり取り', message: 'DC は1ページ分の結果と続きの cookie を返し、cookie が空で返ってきたら終わり',
    blocks: [{ type: 'lanes', lanes: [{ id: 'cl', title: 'クライアント', icon: 'monitor' }, { id: 'dc', title: 'DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'cl', row: 0, title: '最初の要求', detail: 'ページサイズと空の cookie' }, { id: 'd0', lane: 'dc', row: 0, title: '1ページ目を返す', detail: '結果の一部と続きの cookie' },
        { id: 'c1', lane: 'cl', row: 1, title: '続きの要求', detail: '受け取った cookie を付ける' }, { id: 'd1', lane: 'dc', row: 1, title: '次のページを返す', detail: '結果の一部と新しい cookie' },
        { id: 'c2', lane: 'cl', row: 2, title: '最後の要求', detail: '最後の cookie を付ける' }, { id: 'd2', lane: 'dc', row: 2, title: '最後のページを返す', detail: '残りの結果。cookie は空', tone: 'ok' }],
      links: [{ from: 'c0', to: 'd0', label: '検索要求', n: 1, dy: -14 }, { from: 'd0', to: 'c0', label: '結果と cookie', n: 2, dy: 14 }, { from: 'c1', to: 'd1', label: '同じ検索＋cookie', n: 3, dy: -14 }, { from: 'd1', to: 'c1', label: '結果と cookie', n: 4, dy: 14 }, { from: 'c2', to: 'd2', label: '同じ検索＋cookie', n: 5, dy: -14 }, { from: 'd2', to: 'c2', label: '結果と空の cookie', n: 6, dy: 14 }, { from: 'c0', to: 'c1' }, { from: 'c1', to: 'c2' }] }],
    footer: '最初の要求はページサイズと空の cookie で送る。番号は通信の順を表す。' },

  { id: '17-directory-search-04', title: 'ページングと範囲取得（range retrieval）が分けるもの', message: 'ページングは検索結果の多数のユーザーを、範囲取得は1つの属性の値を複数の応答に分ける',
    blocks: [{ type: 'topology', gap: 80, groups: [
      { id: 'pg', title: 'ページング：一致した多数のユーザーを分ける', icon: 'list', nodes: [n('p1', '1ページ目', 'ユーザーの一部と\n続きの cookie'), n('p2', '2ページ目', '次の一部と\n新しい cookie'), n('p3', '最後のページ', '残りのユーザー\ncookie は空')] },
      { id: 'rr', title: '範囲取得（range retrieval）：1つの属性の値を分ける\n（member の値が1,600個あるグループ）', icon: 'layers', nodes: [n('v1', '1回目の応答', 'member;range=0-1499\n1500個（0〜1499番）'), n('v2', '2回目の応答', 'member;range=1500-*\n残りの100個')] }
    ], links: [{ from: 'p1', to: 'p2', label: 'cookie' }, { from: 'p2', to: 'p3', label: 'cookie' }, { from: 'v1', to: 'v2', label: '終端の次から' }] }],
    footer: 'ページサイズを小さくしても、member の値は1件の結果の中に残る', footerStrong: true },

  { id: '17-directory-search-34', title: 'range 付きの応答の読み方', message: 'range 付きの名前も読み、終端が*になるまで続けないと、値が0個に見える',
    blocks: [{ type: 'lanes', lanes: [{ id: 'cl', title: 'クライアント', icon: 'monitor' }, { id: 'dc', title: 'DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'cl', row: 0, title: 'member を要求', detail: '範囲は付けない' }, { id: 'd0', lane: 'dc', row: 0, title: '分けて返す', detail: 'member は0個\nmember;range=0-1499が1500個' },
        { id: 'c1', lane: 'cl', row: 1, title: '続きを要求', detail: '終端の次から\nmember;range=1500-*' }, { id: 'd1', lane: 'dc', row: 1, title: '残りを返す', detail: 'member;range=1500-*が100個\n*は最後を示す', tone: 'ok' }],
      links: [{ from: 'c0', to: 'd0', label: 'member', n: 1, dy: -14 }, { from: 'd0', to: 'c0', label: '値は range 付きの名前に入る', n: 2, dy: 14 }, { from: 'c1', to: 'd1', label: 'member;range=1500-*', n: 3, dy: -14 }, { from: 'd1', to: 'c1', label: '残りの100個', n: 4, dy: 14 }, { from: 'c0', to: 'c1' }] }],
    footer: 'member という名前だけを読まない：値が0個に見えて、メンバーのいないグループと誤る。\nrange 付きの名前も読み、終端が*になるまで続ける。数は画面17-22の例である。', footerStrong: true },

  { id: '17-directory-search-43', title: 'メンバーを取得するときの往復の回数', message: 'メンバーを1人ずつ検索すると往復が N+1回になり、往復を減らす方法は3つある',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'bad', title: 'メンバーを1人ずつ検索する（N+1問題）', icon: 'repeat', nodes: [n('b1', 'member の取得', 'range retrieval で\nDN の一覧だけが返る'), n('b2', 'DN ごとに検索', '氏名などを読むために\nN 回の追加の要求'), n('b3', '往復は N+1回', '属性が少なくても\n往復で時間がかかる', undefined, 'ng')] },
      { id: 'good', title: '往復を減らす3つの方法', icon: 'zap', nodes: [n('g1', 'メンバーの側を検索', 'memberOf を条件にする\nまたは ASQ で指す先を検索', undefined, 'ok'), n('g2', 'DN をまとめて OR', 'DN を一定の数ずつ\nOR の条件にまとめる', undefined, 'ok'), n('g3', '結果をキャッシュ', '取得した結果を\n保存して使い回す', undefined, 'ok')] }
    ], links: [{ from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }] }],
    footer: 'すべての DN を1つの大きな OR にまとめない：フィルターが大きくなり、サーバーの解析と候補の評価に別の負荷がかかる', footerStrong: true },

  { id: '17-directory-search-44', title: '差分同期で使う値と cookie の違い', message: 'whenChanged と uSNChanged は DC ごとに違う値で、cookie は検索用と差分同期用の2種類',
    blocks: [{ type: 'grid', groups: [
      { title: 'DC ごとに違う値（複製されない）', cols: 2, rowHeight: 120, items: [{ name: 'whenChanged', detail: '接続した DC が記録した最終変更の時刻\nDC の時計に左右される', icon: 'clock' }, { name: 'uSNChanged', detail: 'DC ごとの通し番号\nほかの DC の番号とは比べられない', icon: 'hash' }] },
      { title: '2種類の cookie', cols: 2, rowHeight: 120, items: [{ name: 'ページングの cookie', detail: '1回の検索の続きを指す\n翌日の差分の取得には使えない', icon: 'list' }, { name: 'DirSync の cookie', detail: '前回の同期の状態を表す\n次回の同期まで保存しておく', icon: 'refresh-cw' }] }] }],
    footer: 'uSNChanged で変更を追うときは、毎回同じ DC に接続する。\nその DC がバックアップから復元されていないかを、invocationID の変化で見分ける。', footerStrong: true },

  { id: '17-directory-search-38', title: '「見つからない」に含まれる7つの状態', message: '0件に見えても、オブジェクトがないとは限らず、原因が6つ考えられる',
    blocks: [{ type: 'grid', groups: [{ title: '結果が0件や「見つからない」に見えるときの7つの状態', cols: 4, rowHeight: 140, items: [
      { name: '本当にない', detail: '検索は正常に終わり\n一致するものがない', icon: 'circle-check' }, { name: 'ベース DN がない', detail: '起点の DN そのものが\n存在しない', icon: 'map-pin-off' },
      { name: '上限で打ち切り', detail: '件数、時間、\n管理上の上限に\n達した', icon: 'gauge' }, { name: '権限がない', detail: '権限がなくて\n見えない', icon: 'lock' },
      { name: '参照を追わない', detail: '参照を追跡\nしなかった', icon: 'external-link' }, { name: '接続が切れた', detail: '途中で切れて\n最終結果が返らない', icon: 'unplug' },
      { name: '認証の失敗', detail: 'TLS やバインドで\n失敗した', icon: 'key-round' }] }] }],
    footer: '0件をそのまま削除や停止に結び付けない：権限の問題や一時的な障害でも0件になり、実在するアカウントを誤って処理するおそれがある', footerStrong: true },

  { id: '17-directory-search-29', title: '候補の選択で変わるアクセスしたエントリ数', message: '1件だけを返す検索でも、インデックスの有無で、DC が調べる候補の数が変わる',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'r1', title: '(sAMAccountName=aoi)：インデックスで直接たどる', icon: 'zap', nodes: [n('a1', 'アクセス 1件', 'idx_sAMAccountName で\n候補を選ぶ', undefined, 'ok'), n('a2', 'フィルターと ACL', '1件を評価する'), n('a3', '返却 1件', '参照したページ 32')] },
      { id: 'r2', title: '(department=Engineering)：インデックスがなく範囲内を順にたどる', icon: 'list', nodes: [n('b1', 'アクセス 5,655件', 'DNT_index で\n範囲内を順にたどる', undefined, 'warn'), n('b2', 'フィルターと ACL', '5,655件を評価する'), n('b3', '返却 1件', '参照したページ 50,054')] }
    ], links: [{ from: 'a1', to: 'a2', label: '候補' }, { from: 'a2', to: 'a3', label: '一致' }, { from: 'b1', to: 'b2', label: '候補' }, { from: 'b2', to: 'b3', label: '一致' }] }],
    footer: '数は画面17-17の例である' },

  { id: '17-directory-search-10', title: 'DC の内側で検索が通る層', message: 'LDAP の要求は、プロトコルヘッド、DSA、データベース層、ESE を通って ntds.dit に届く',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'cg', title: 'クライアント', icon: 'monitor', nodes: [n('cl', 'LDAP クライアント', '', 'monitor')] },
      { id: 'ls', title: 'DC：LSASS のプロセス\n（Ntdsa.dll）', icon: S, nodes: [n('hd', 'プロトコルヘッド', 'メッセージを解釈する\n認証状態を確かめる\n対象の NC を判断する'), n('dsa', 'DSA', '名前と GUID\nスキーマ\nACL\nリンク\n削除の状態\n参照のための知識')] },
      { id: 'dc', title: 'DC：データの保存', icon: 'database', nodes: [n('db', 'データベース層', 'オブジェクトを\n表の行に対応付ける'), n('ese', 'ESE', 'トランザクション\nページ・インデックス'), n('dit', 'ntds.dit', 'ディスク上の\nデータベース')] }
    ], links: [{ from: 'cl', to: 'hd', label: 'LDAP' }, { from: 'hd', to: 'dsa' }, { from: 'dsa', to: 'db' }, { from: 'db', to: 'ese' }, { from: 'ese', to: 'dit' }] }],
    footer: 'lsass.exe（ntdsa.dll）内のプロトコルヘッドが解釈し、DSA がスキーマや ACL などの意味を扱う' },

  { id: '17-directory-search-30', title: 'searchFlags のビット', message: 'searchFlags は意味の違う複数のビットをまとめた整数で、目的のビットだけを加えるか外す',
    blocks: [{ type: 'matrix', labelWidth: 120, columns: [{ title: '意味', icon: 'tag' }, { title: '説明', icon: 'file-text' }], rows: [
      { title: '1', cells: ['インデックス', '属性のインデックス'] }, { title: '2', cells: ['コンテナー別', 'コンテナーごとのインデックス'] }, { title: '4', cells: ['ANR', 'ANR の対象にする'] },
      { title: '8', cells: ['削除時の保持', '削除しても値を残す'] }, { title: '16', cells: ['コピー時', 'コピーで値も写すヒント'] }, { title: '32', cells: ['tuple', '中間一致のためのインデックス'] }, { title: '128', cells: ['機密属性', '読むには追加の許可が要る'] }
    ] }],
    footer: '値の全体を書き換えない：現在の値を読み、目的のビットだけを加えるか外す。\nほかのビットの設定（削除時の保持、機密など）が消えるのを防ぐ。', footerStrong: true },

  { id: '17-directory-search-32', title: 'DC が使うクエリポリシーの決まり方', message: '自分、サイト、構成 NC の順に調べ、最初に見つかったポリシーを使う',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'kk', title: '調べる順序（上から）', icon: 'list-checks', nodes: [n('k1', 'DC の NTDS Settings', 'nTDSDSA オブジェクトの\nqueryPolicyObject'), n('k2', 'NTDS Site\nSettings', '所属するサイトの\nqueryPolicyObject'), n('k3', 'Default Query\nPolicy', '構成 NC にある\n既定のポリシー')] },
      { id: 'uu', title: '使うポリシー', icon: 'check', nodes: [n('u1', '指すポリシーを使う'), n('u2', '指すポリシーを使う'), n('u3', 'このポリシーを使う', '', undefined, 'ok')] }
    ], links: [{ from: 'k1', to: 'k2', label: '空なら' }, { from: 'k2', to: 'k3', label: '空なら' }, { from: 'k1', to: 'u1', label: '値があれば', dash: true }, { from: 'k2', to: 'u2', label: '値があれば', dash: true }, { from: 'k3', to: 'u3', label: 'どちらも空なら', dash: true }] }],
    footer: 'Default Query Policy だけでは決まらない：特定の DC やサイトに別のポリシーを指定できるので、上限は DC ごとに違いうる', footerStrong: true },

  { id: '17-directory-search-42', title: '検索が時間切れになる4つのタイマー', message: '待つ時間、TCP の切断、MaxQueryDuration、MaxConnIdleTime は別々のタイマー',
    blocks: [{ type: 'bands', rows: [
      { title: 'クライアント', items: [{ name: '応答を待つ時間', detail: '待つのをやめても\nDC は処理を続けていることがある', icon: 'timer' }] },
      { title: 'ネットワーク', items: [{ name: 'TCP の切断', detail: 'ネットワークで\nTCP の接続が切れる', icon: 'unplug' }] },
      { title: 'DC のクエリポリシー', items: [{ name: 'MaxQueryDuration', detail: '1回の検索にかけられる時間\n既定120秒', icon: 'clock' }, { name: 'MaxConnIdleTime', detail: 'アイドルの接続を切るまでの時間\n既定900秒', icon: 'clock' }] }] }],
    footer: '4つは別々のタイマーである：クライアントが待つのをやめても、DC は処理を続けていることがある。\nすぐ再試行すると、前の検索と新しい検索が重なる。', footerStrong: true },

  { id: '17-directory-search-35', title: 'VLV が取り出す窓', message: 'VLV は、ソートした結果の中のターゲットの前後だけを取り出す',
    blocks: [{ type: 'nest', weights: [1, 3.6, 1], boxes: [
      { title: '先頭側', detail: 'bulk1600\n〜bulk0801\n800件' },
      { title: '窓：前に0件、後に4件（5件）', cols: 5, items: [
        { title: 'bulk0800', detail: '801番目\nターゲット', tone: 'acc' }, { title: 'bulk0799', detail: '後 1件目' }, { title: 'bulk0798', detail: '後 2件目' }, { title: 'bulk0797', detail: '後 3件目' }, { title: 'bulk0796', detail: '後 4件目' }] },
      { title: '末尾側', detail: 'bulk0795\n〜bulk0001\n795件' }] },
      { type: 'grid', groups: [{ cols: 2, rowHeight: 120, items: [
        { name: '要求に入れるもの', detail: 'beforeCount 0、afterCount 4\nターゲット：801番目（byoffset）\nソートの制御と一緒に送る', icon: 'arrow-right' },
        { name: '応答に入るもの', detail: 'targetPosition、contentCount（見積もり）\nvirtualListViewResult、contextID', icon: 'arrow-left' }] }] }],
    footer: 'cn の降順に並べた1,600件のうち801番目をターゲットにした例（画面17-24）' },

  { id: '17-directory-search-36', title: 'ASQ の検索範囲', message: 'ASQ は、ベース DN のグループの member が指す先を検索の範囲にし、フィルターを当てる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gp', title: '検索のベース DN', icon: 'users', nodes: [n('g', 'G-Parent', '検索のベース DN\nスコープ：base\nsourceAttribute：member\n\nmember の値は\nAoi と G-Child')] },
      { id: 'sc', title: 'member が指す1段が検索の範囲', icon: 'list-checks', nodes: [n('a', 'CN=Aoi', 'ユーザー', 'user'), n('c', 'CN=G-Child', 'グループ', 'users')] },
      { id: 'gr', title: '1段しかたどらない', icon: 'ban', nodes: [n('r', 'CN=Ren', 'G-Child の\nメンバー')] }
    ], links: [{ from: 'g', to: 'a', label: 'member' }, { from: 'g', to: 'c', label: 'member' }, { from: 'c', to: 'r', label: 'たどらない', dash: true }] },
      { type: 'grid', groups: [{ title: 'フィルターを当てた結果', cols: 2, rowHeight: 90, items: [{ name: '(objectClass=*)', detail: 'Aoi と G-Child の2件が返る', icon: 'list' }, { name: '(objectClass=user)', detail: 'Aoi の1件だけが返る', icon: 'user' }] }] }],
    footer: '画面17-25の例：G-Child のメンバーは1段しかたどらないため対象にならない' },

  { id: '17-directory-search-37', title: '削除の状態と、検索で見える範囲', message: '削除したオブジェクトは通常の検索に現れず、制御・範囲・権限がそろうと見える',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'sd', title: 'Show Deleted の制御：2つ', icon: 'trash-2', nodes: [n('tomb', 'tombstone', 'Recycle Bin が無効\n限られた属性が残る'), n('del', 'deleted-object', 'Recycle Bin が有効\n属性が残る')] },
      { id: 'sr', title: 'Show Recycled の制御だけが対象にする', icon: 'history', nodes: [n('rec', 'recycled-object', '保持期間が過ぎた後\n属性の大半を失う')] }
    ], links: [{ from: 'del', to: 'rec', label: '期間後' }] },
      { type: 'grid', groups: [{ title: '制御のほかに、2つの条件が要る', cols: 2, rowHeight: 80, items: [{ name: 'CN=Deleted Objects を検索の範囲に含める', icon: 'folder' }, { name: 'それを読む権限を持つ主体で検索する', icon: 'key-round' }] }] }],
    footer: '通常の検索には、どの状態も現れない。\nShow Recycled の制御（LDAP_SERVER_SHOW_RECYCLED_OID）：3つすべて', footerStrong: true },

  { id: '17-directory-search-22', title: '署名・暗号化・TLS・チャネルバインディング', message: '署名、暗号化、TLS、チャネルバインディングは別の機能',
    blocks: [{ type: 'grid', groups: [{ cols: 4, rowHeight: 170, items: [
      { name: '署名', detail: '改ざんを検出する\n認証した相手から\n送られたことを保証', icon: 'file-check' },
      { name: '暗号化（sealing）', detail: '署名の働きに加えて\n内容を秘密にする', icon: 'lock' },
      { name: 'TLS', detail: '内容を暗号化する\n証明書で相手の\n名前を確かめる', icon: 'shield-check' },
      { name: 'チャネルバインディング', detail: 'TLS の通信路と\n認証を結び付けて\n認証の中継を防ぐ', icon: 'link' }] }] }],
    footer: '署名が必須でも、すべての LDAP を636番に移す必要はない：389番でも、SASL の署名・暗号化か StartTLS で要件を満たせる', footerStrong: true },
];
