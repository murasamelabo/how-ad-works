// 第36章 セキュリティ識別子の図（svgfig の型による定義）。中身は diagrams/src/36-security-identifiers.mjs と同じ。
export const figures = [
  { id: '36-security-identifiers-03', title: '改名・削除・作り直しで変わる SID と ACE', message: 'ACE は SID で主体を持つ。改名しても適用され続け、同名で作り直しても一致しない',
    caption: 'ACL の ACE は主体を SID で持ち、名前は表示するときに SID から照会する。改名しても SID は同じなので、同じ ACE が新しい名前で表示される。削除すると ACE は SID の文字列で残り、同じ名前で作り直したアカウントは別の SID なので、古い ACE は一致しない。',
    blocks: [{ type: 'timeline', labelWidth: 200, phases: ['① 作成', '② 改名', '③ 削除', '④ 作り直し'], phaseLinks: ['改名', '削除', '再作成'], rows: [
      { title: 'アカウント', icon: 'user', spans: [
        { cols: 1, title: '名前：pjones', detail: 'SID：…-1284' },
        { cols: 1, title: '名前：paul.jones', detail: 'SID：…-1284' },
        { cols: 1, title: 'アカウントなし', detail: 'SID …-1284 は\n再び使われない' },
        { cols: 1, title: '名前：paul.jones', detail: 'SID：…-1285' }] },
      { title: '読み取りの ACE', icon: 'file-lock', spans: [
        { cols: 1, title: '一致', detail: 'SID：…-1284\n表示：pjones' },
        { cols: 1, title: '一致', detail: 'SID：…-1284\n表示：paul.jones' },
        { cols: 1, title: '対応なし', detail: 'SID：…-1284\n表示：SID の文字列' },
        { cols: 1, title: '別の SID', detail: 'SID：…-1284\n表示：SID の文字列' }] },
      { title: '結果', icon: 'scale', spans: [
        { cols: 1, title: '許可が適用される', detail: 'pjones が読める', tone: 'ok' },
        { cols: 1, title: '許可が適用される', detail: '表示だけが\n新しい名前になる', tone: 'ok' },
        { cols: 1, title: 'SID のまま表示', detail: 'ACE は残る', tone: 'warn' },
        { cols: 1, title: '許可は適用されない', detail: '旧 SID の ACE は\n別の主体には\n適用されない', tone: 'ng' }] }
    ] }] },

  { id: '36-security-identifiers-04', title: 'RID マスターが RID のブロックを配る仕組み', message: 'RID マスターが各 DC に重ならない RID のブロックを配り、DC は 1つずつ使って SID を作る',
    blocks: [
      { type: 'topology', gap: 140, groups: [
        { id: 'g0', title: 'RID マスター', icon: 'server', nodes: [
          { id: 'rm', title: 'RID マスター', detail: 'ドメインごとに 1つ\n重ならない RID の\nブロックを各 DC に配る\n通常は 500個ずつ', icon: 'server' }] },
        { id: 'g1', title: 'RID のブロック', icon: 'layers', nodes: [
          { id: 'p0', title: 'DC 1（書き込み可能）\nの RID のブロック', detail: 'この DC の分\n減ると追加を要求', icon: 'layers' },
          { id: 'p1', title: 'DC 2（書き込み可能）\nの RID のブロック', detail: 'この DC の分\n減ると追加を要求', icon: 'layers' }] },
        { id: 'g2', title: '作られる SID', icon: 'fingerprint-pattern', nodes: [
          { id: 's0', title: 'DC 1 の新しい\nアカウントの SID', detail: 'ドメイン SID ＋ 使った RID\nアカウント名とは別の識別子', icon: 'id-card' },
          { id: 's1', title: 'DC 2 の新しい\nアカウントの SID', detail: 'ドメイン SID ＋ 使った RID\nアカウント名とは別の識別子', icon: 'id-card' }] }
      ], links: [{ from: 'rm', to: 'p0', label: '配る' }, { from: 'rm', to: 'p1', label: '配る' }, { from: 'p0', to: 's0', label: '1つ使う' }, { from: 'p1', to: 's1', label: '1つ使う' }] },
      { type: 'grid', groups: [{ title: '起きること', cols: 3, rowHeight: 140, items: [
        { name: 'RID マスターが一時停止したとき', detail: 'プールが残る DC は\nアカウントの作成を続けられる', icon: 'pause' },
        { name: 'プールが尽きたとき', detail: '新しいブロックを取れないと\n新しい SID が要る作成が失敗する\n既存の認証は影響を受けない', icon: 'circle-x' },
        { name: 'スナップショットから戻したとき', detail: 'VM-Generation ID の変化を\n検出した DC は残りのプールを捨て\n新しいブロックを受け取る', icon: 'history' }] }] }] },

  { id: '36-security-identifiers-02', title: 'ドメイン間の移動と SIDHistory', message: '移動すると objectGUID は維持され、objectSID は新しくなり、旧 SID が sIDHistory に残る',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'ga', title: 'ドメイン A（移動前）', icon: 'building-2', nodes: [
        { id: 'ua', title: 'ユーザー', icon: 'user' },
        { id: 'gua', title: 'objectGUID', detail: 'G', icon: 'hash' },
        { id: 'sida', title: 'objectSID', detail: 'A-RID', icon: 'id-card' },
        { id: 'hisa', title: 'sIDHistory', detail: 'なし', icon: 'history' }] },
      { id: 'gb', title: 'ドメイン B（移動後）', icon: 'building-2', nodes: [
        { id: 'ub', title: 'ユーザー', icon: 'user' },
        { id: 'gub', title: 'objectGUID', detail: 'G', icon: 'hash' },
        { id: 'sidb', title: 'objectSID', detail: 'B-RID', icon: 'id-card' },
        { id: 'hisb', title: 'sIDHistory', detail: 'A-RID', icon: 'history' }] }
    ], links: [{ from: 'ua', to: 'ub', label: '移動' }, { from: 'gua', to: 'gub', label: '同じ値', dash: true }, { from: 'sida', to: 'sidb', label: '新しい SID' }, { from: 'hisa', to: 'hisb', label: '旧 SID が入る' }] }],
    footer: '旧 SID がリソース側のトークンに入るかは、信頼と SID フィルタリングで決まる' },

  { id: '36-security-identifiers-05', title: '旧 SID を指す ACL が適用される条件', message: 'SID フィルタリングが旧 SID を除かなければ、旧 SID の ACE が適用されて許可される',
    caption: '移行したユーザーがリソースにアクセスすると、信頼の境界で SID フィルタリングが働く。旧 SID が除かれなければ、トークンに入った旧 SID が ACL の ACE と一致して許可される。除かれると ACE は一致しない。',
    blocks: [{ type: 'topology', gap: 80, groups: [
      { id: 'gu', title: '接続する側', icon: 'user', nodes: [
        { id: 'u', title: '移行した\nユーザー', detail: 'objectSID：\n新しい SID\nsIDHistory：\n旧 SID', icon: 'user' }] },
      { id: 'gf', title: '信頼の境界', icon: 'shield', nodes: [
        { id: 'fl', title: 'SID\nフィルタリング', detail: '信頼の境界で\nsIDHistory の\nSID が除かれる\n場合がある', icon: 'filter' }] },
      { id: 'gt', title: 'リソース側のトークン', icon: 'id-card', nodes: [
        { id: 'ta', title: 'トークン', detail: '新しい SID と\nグループの SID\n旧 SID も入る', icon: 'id-card' },
        { id: 'tb', title: 'トークン', detail: '新しい SID と\nグループの SID\n旧 SID は入らない', icon: 'id-card' }] },
      { id: 'gr', title: 'ACL の判定', icon: 'scale', nodes: [
        { id: 'ra', title: '許可される', detail: '旧 SID の ACE が\nトークンの旧 SID と\n一致する', icon: 'circle-check', tone: 'ok' },
        { id: 'rb', title: '許可されない', detail: '旧 SID が\nトークンにないので\nACE が一致しない', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'u', to: 'fl', label: '接続' }, { from: 'fl', to: 'ta', label: '通す' }, { from: 'fl', to: 'tb', label: '除く' }, { from: 'ta', to: 'ra', label: '照合' }, { from: 'tb', to: 'rb', label: '照合' }] }],
    footer: 'リソースの ACL：旧 SID に読み取りを許可\n旧 ACL を新しい SID に書き換えていなければ、新しい SID の ACE はない' },

  { id: '36-security-identifiers-06', title: 'SID の系統と値を定めるもの', message: 'SID は頭の部分と、値を定めるものによって系統に分かれる',
    blocks: [{ type: 'grid', groups: [
      { title: 'ドメインやローカルの SAM が発行する SID', cols: 1, rowHeight: 120, items: [
        { name: 'アカウント SID', detail: 'S-1-5-21-ドメイン-RID\n管理者が作る主体に\nRID を付けて発行する', icon: 'id-card' }] },
      { title: 'OS が値を定めた SID', cols: 3, rowHeight: 120, items: [
        { name: '既知の SID', detail: 'S-1-1-0 Everyone\nS-1-5-18 SYSTEM\nOS が値と意味を定める', icon: 'globe' },
        { name: 'Builtin', detail: 'S-1-5-32-544 など\n各コンピューターにある\nグループの SID', icon: 'boxes' },
        { name: 'ログオン方式', detail: 'S-1-5-2 Network\nS-1-5-4 Interactive\nOS がトークンへ加える', icon: 'network' }] },
      { title: '実行時に作られる SID', cols: 2, rowHeight: 120, items: [
        { name: 'ログオン SID', detail: 'S-1-5-5-X-Y\nログオン セッションごと\nAD に対応する\nオブジェクトはない', icon: 'fingerprint-pattern' },
        { name: 'サービス SID', detail: 'S-1-5-80-…\nサービス名から決まる\nNT SERVICE の名前に解決', icon: 'cog' }] },
      { title: '整合性レベルとアプリ パッケージの SID', cols: 2, rowHeight: 120, items: [
        { name: '整合性レベル', detail: 'S-1-16-4096 から 16384\n低・中・高・システムの\n強制ラベル', icon: 'gauge' },
        { name: 'アプリ パッケージ', detail: 'S-1-15-…\nAppContainer の\nパッケージと capability', icon: 'package' }] },
      { title: 'ACL のプレースホルダー', cols: 1, rowHeight: 120, items: [
        { name: 'プレースホルダー', detail: 'S-1-3-0 Creator Owner\nS-1-5-10 Principal Self\nACL の中で置き換わる', icon: 'replace' }] }
    ] }] },

  { id: '36-security-identifiers-11', title: 'サービスの実行コンテキスト3つの身元', message: 'ローカルの権限とネットワークで使う身元は、サービスの実行コンテキストごとに違う',
    blocks: [{ type: 'topology', gap: 80, groups: [
      { id: 'sy', title: 'LocalSystem（S-1-5-18）', icon: 'shield-alert', nodes: [
        { id: 'syl', title: 'ローカルの権限', detail: '強いローカル権限を持つ', icon: 'monitor' },
        { id: 'syn', title: 'ネットワークでの身元', detail: 'ドメイン参加端末では\nコンピューター アカウントの身元', icon: 'network' }] },
      { id: 'ls', title: 'LocalService（S-1-5-19）', icon: 'user-cog', nodes: [
        { id: 'lsl', title: 'ローカルの権限', detail: '比較的限られた\nローカル権限を持つ', icon: 'monitor' },
        { id: 'lsn', title: 'ネットワークでの身元', detail: '一般にネットワークへ\n匿名の資格情報でアクセスする', icon: 'network' }] },
      { id: 'ns', title: 'NetworkService（S-1-5-20）', icon: 'network', nodes: [
        { id: 'nsl', title: 'ローカルの権限', detail: '比較的限られた\nローカル権限を持つ', icon: 'monitor' },
        { id: 'nsn', title: 'ネットワークでの身元', detail: 'ネットワークでは\nコンピューターの資格情報を使う', icon: 'network' }] }
    ], links: [{ from: 'syl', to: 'syn', label: '外へ出るとき' }, { from: 'lsl', to: 'lsn', label: '外へ出るとき' }, { from: 'nsl', to: 'nsn', label: '外へ出るとき' }] }],
    footer: 'リモートのサーバーでは認証した身元で判定される\nS-1-5-18 の権限をそのまま認めるのではなく、認証したコンピューター アカウントなどの SID でサーバー側のトークンが作られ、そのトークンでアクセスを判定する' },

  { id: '36-security-identifiers-10', title: '名前から SID へ解決するときに探す順序', message: '既知の SID、ローカル、プライマリ ドメイン、信頼先の順に探し、先に見つかったものになる',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gi', title: '解決する名前', icon: 'text-cursor-input', nodes: [
        { id: 'in1', title: 'user1', detail: '修飾のない名前', icon: 'user' },
        { id: 'in2', title: 'AD の user1', detail: 'ドメイン付き', icon: 'user' }] },
      { id: 'gc', title: '探す順序', icon: 'search', nodes: [
        { id: 'c1', title: '1 既知の SID', detail: 'Everyone など\nOS が定めた SID', icon: 'globe' },
        { id: 'c2', title: '2 ローカル', detail: '組み込みとローカルの\nアカウント', icon: 'monitor' },
        { id: 'c3', title: '3 ドメイン', detail: 'プライマリ ドメインの\nアカウント', icon: 'building-2' },
        { id: 'c4', title: '4 信頼先', detail: '信頼されたドメインの\nアカウント。GC にも\n問い合わせる', icon: 'network' }] },
      { id: 'go', title: '解決された SID', icon: 'id-card', nodes: [
        { id: 'out1', title: 'SRV01 の user1', detail: 'RID 1000\nローカルのアカウント', icon: 'id-card' },
        { id: 'out2', title: 'AD の user1', detail: 'RID 1168\nドメインのアカウント', icon: 'id-card' }] }
    ], links: [{ from: 'in1', to: 'c1', label: '探し始める' }, { from: 'in2', to: 'c3', label: 'ドメインを指定' }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'c3' }, { from: 'c3', to: 'c4' }, { from: 'c2', to: 'out1', label: '先に見つかる' }, { from: 'c3', to: 'out2', label: '見つかる' }] }],
    footer: '修飾のない名前はローカルのアカウントが先に見つかるので、ドメイン付きの完全修飾名で指定する' },

  { id: '36-security-identifiers-01', title: 'SID の文字列の読み方', message: 'SID の文字列は、印、版、識別子機関、サブオーソリティ、ドメインの識別値、RID の順に並ぶ',
    blocks: [{ type: 'matrix', labelWidth: 330, rowHeight: 80, columns: [{ title: '名前' }, { title: '意味' }],
      rows: [
        { title: 'S', cells: ['SID の印', '文字列の先頭に付く目印'] },
        { title: '1', cells: ['版', 'Revision　常に 1'] },
        { title: '5', cells: ['識別子機関', 'NT Authority'] },
        { title: '21', cells: ['サブオーソリティ', 'アカウント SID の型を示す'] },
        { title: '120000001-220000002-320000003', cells: ['ドメインの識別値', '3つの数値の組でドメインを識別する'] },
        { title: '1107', cells: ['RID', 'ドメイン内で主体を区別する通し番号'] }
      ] }],
    footer: '文字列で書いたドメイン アカウントの SID：S-1-5-21-120000001-220000002-320000003-1107\nすべての SID がこの形ではない：S-1-5-18 のようにサブオーソリティが1つだけの SID は、ドメインと RID に分けられない' },

  { id: '36-security-identifiers-08', title: 'SID のバイナリー構造', message: 'SID は Revision などの固定部分の後に 4バイトずつのサブオーソリティが続き、最後が RID',
    blocks: [{ type: 'matrix', labelWidth: 420, rowHeight: 74, columns: [{ title: 'フィールド' }, { title: '意味' }],
      rows: [
        { title: '01', cells: ['Revision（1バイト）', '版。文字列の「S-1」の 1'] },
        { title: '05', cells: ['SubAuthorityCount（1バイト）', '続くサブオーソリティの数。最大 15。文字列には現れない'] },
        { title: '00-00-00-00-00-05', cells: ['IdentifierAuthority（6バイト）', '最上位の識別子機関。5 は NT Authority。文字列の「5」'] },
        { title: '15-00-00-00', cells: ['SubAuthority[0]（4バイト）', '下位のバイトから並べた 21。文字列の「21」'] },
        { title: 'xx-xx-xx-xx-xx-xx-xx-xx-xx-xx-xx-xx', cells: ['SubAuthority[1] から [3]（各 4バイト）', 'ドメインを識別する3つの値。文字列の「…-…-…」'] },
        { title: '53-04-00-00', cells: ['SubAuthority[4]（4バイト）', 'RID。1107（0x453）を下位から並べた値。文字列の末尾'] }
      ] }],
    footer: 'ドメイン ユーザーの SID：8 + 4 × 5 = 28バイト（先頭から順に）' },

  { id: '36-security-identifiers-07', title: '同じ SID でも評価するコンピューターで指す対象が変わる', message: 'S-1-5-32-544 は同じ値でも、評価するコンピューターの Administrators を指す',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gs', title: '同じ値の SID', icon: 'id-card', nodes: [
        { id: 'sid', title: 'S-1-5-32-544', detail: 'Builtin の\nAdministrators を\n表す SID\nどのコンピューターでも\n同じ値', icon: 'id-card' }] },
      { id: 'gm', title: '評価するコンピューター', icon: 'monitor', nodes: [
        { id: 'm1', title: 'DC', detail: 'Builtin グループは\nAD の CN=Builtin,\nDC=<ドメイン> にある', icon: 'server' },
        { id: 'm2', title: 'メンバー サーバー', detail: 'ローカルのグループを持つ', icon: 'server' },
        { id: 'm3', title: 'クライアント', detail: 'ローカルのグループを持つ', icon: 'monitor' }] },
      { id: 'gt', title: '指す対象', icon: 'users', nodes: [
        { id: 'm1t', title: 'ドメインの Administrators', detail: 'ドメインのすべての DC への\nアクセスを制御する', icon: 'users' },
        { id: 'm2t', title: 'ローカルの Administrators', detail: 'そのサーバーのグループ\nメンバーはサーバーごとに違う', icon: 'users' },
        { id: 'm3t', title: 'ローカルの Administrators', detail: 'そのクライアントのグループ\nメンバーはクライアントごとに違う', icon: 'users' }] }
    ], links: [{ from: 'sid', to: 'm1', label: '評価する', dash: true }, { from: 'sid', to: 'm2', label: '評価する', dash: true }, { from: 'sid', to: 'm3', label: '評価する', dash: true }, { from: 'm1', to: 'm1t', label: '指す' }, { from: 'm2', to: 'm2t', label: '指す' }, { from: 'm3', to: 'm3t', label: '指す' }] }],
    footer: 'SID が同じでも、指す対象は評価するコンピューターで決まる：A のローカル管理者を B がそのまま認めることにはならない', footerStrong: true },

  { id: '36-security-identifiers-09', title: 'アクセス制御の4つの層', message: 'SID は誰か、資格情報は認証、トークンは実行の身元、ACL は許す操作を表す',
    blocks: [{ type: 'chains', rows: [{ items: [
      { title: 'SID', detail: '誰か：アカウント、\nグループ、特殊な主体を\n区別する識別子', icon: 'fingerprint-pattern' },
      { title: '資格情報', detail: 'その主体として\n認証できるか：\nパスワード、鍵、\nチケットなど', icon: 'key-round' },
      { title: 'トークン', detail: 'この実行でどの SID と\n特権を使うか：\nログオンのときに\n作られる', icon: 'id-card' },
      { title: 'ACL', detail: 'どの操作を許すか：\nリソースに付いた、SID ごとの\n許可と拒否', icon: 'file-lock' }],
      links: ['認証', 'ログオンで作る', 'アクセス判定'] }] }] }
];
