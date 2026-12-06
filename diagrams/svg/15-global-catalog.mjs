// 第15章 グローバルカタログの図（svgfig の型による定義）。中身は diagrams/src/15-global-catalog.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '15-global-catalog-06', title: 'GC が処理する内容と処理しない内容', message: 'オブジェクトを見つける処理だけが GC の仕事で、ほかは別のサーバーが処理する',
    caption: 'オブジェクトを見つける処理だけが GC の仕事で、認証、アクセスの判定、更新はそれぞれ別のサーバーが処理する。',
    blocks: [{ type: 'matrix', labelWidth: 170, columns: [{ title: '見つける', icon: 'search' }, { title: '認証する', icon: 'key-round' }, { title: 'アクセスを判定する', icon: 'shield-check' }, { title: '更新する', icon: 'pencil' }],
      rows: [
        { title: '処理するサーバー', cells: ['GC', '保存ドメインの DC', 'リソース側の\nサーバー', '保存ドメインの\n書き込み可能な DC'] },
        { title: 'GC との関係', cells: [
          { title: 'GC が処理する', detail: 'PAS の属性で\nフォレスト全体を検索', tone: 'ok' },
                    { title: 'GC は処理しない', detail: 'GC はパスワードの\n情報を持たない' },
                    { title: 'GC は処理しない', detail: 'トークンの SID と\nACL を照合する' },
                    { title: 'GC は処理しない', detail: '他ドメインの部分\nレプリカは読み取り専用' }] }
      ] }],
    footer: '4つは別々の処理で、必要な DC も、失敗したときの症状も違う', footerStrong: true },

  { id: '15-global-catalog-07', title: 'GC が使われる3つの場面', message: 'GC は、フォレスト全体の検索、UPN の所在、ユニバーサルグループの所属に答える',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gq', title: '問い合わせる側', icon: 'search', nodes: [
        { id: 'app', title: 'アプリケーション・\n利用者', detail: 'どのドメインにあるか\n分からない相手を探す', icon: 'users' },
        { id: 'dc1', title: 'UPN を受け取った\nDC', detail: 'アカウントの\nドメインを調べる', icon: S },
        { id: 'dc2', title: 'ユーザーを\n認証する DC', detail: 'ユニバーサルグループの\n所属を調べる', icon: S }] },
      { id: 'gc', title: 'グローバルカタログ（GC）', icon: 'globe', nodes: [
        { id: 'pas', title: 'PAS の属性', detail: '全ドメインの\nオブジェクトの一部の属性\n検索の条件にも\n結果にも使える', icon: 'database' },
        { id: 'grp', title: 'グループのメンバー', detail: 'ユニバーサルグループの\nmember', icon: 'users' }] },
      { id: 'gr', title: '返るもの', icon: 'corner-down-left', nodes: [
        { id: 'r1', title: '一致した\nオブジェクト', detail: 'DN と PAS の属性' },
        { id: 'r2', title: 'ユーザーの DN', detail: 'DN からアカウントの\nドメインがわかる' },
        { id: 'r3', title: '所属するグループ', detail: 'ユニバーサルグループの\nSID の一覧' }] }
    ], links: [
      { from: 'app', to: 'pas', label: '1：フォレスト全体の検索' }, { from: 'dc1', to: 'pas', label: '2：UPN の所在を調べる' }, { from: 'dc2', to: 'grp', label: '3：グループの所属を得る' },
      { from: 'pas', to: 'r1' }, { from: 'pas', to: 'r2' }, { from: 'grp', to: 'r3' }] }] },

  { id: '15-global-catalog-01', title: 'GC の完全レプリカと部分レプリカ', message: 'ドメイン A の GC は、B の部分レプリカを含む複数の NC を同じ ntds.dit に収める',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ga', title: 'ドメイン A', icon: 'building-2', nodes: [{ id: 'adc', title: 'ドメイン A の\n書き込み可能な DC', detail: 'A の変更を\n受け付ける', icon: S }] },
      { id: 'gc', title: 'ドメイン A の GC（1台の DC）\nntds.dit：NC を 1つの\nファイルに収める', icon: 'database', nodes: [
        { id: 'nc1', title: 'ドメイン A の NC', detail: '完全レプリカ・書き込み可能' },
        { id: 'nc2', title: '構成 NC・スキーマ NC', detail: '完全レプリカ・フォレスト全体で共通' },
        { id: 'nc3', title: 'アプリケーション NC', detail: '配置された場合だけ（DNS 用など）' },
        { id: 'nc4', title: 'ドメイン B の NC', detail: '部分レプリカ・読み取り専用\nPAS の属性だけ' }] },
      { id: 'gb', title: 'ドメイン B', icon: 'building-2', nodes: [{ id: 'bdc', title: 'ドメイン B の\n書き込み可能な DC', detail: 'B の属性と\n秘密情報を持つ', icon: S }] }
    ], links: [{ from: 'adc', to: 'nc1', label: '複製' }, { from: 'bdc', to: 'nc4', label: 'PAS の複製' }] }],
    footer: 'B の部分レプリカは、B の書き込み可能な DC から PAS の属性だけが複製され、読み取り専用になる' },

  { id: '15-global-catalog-08', title: '完全レプリカと部分レプリカで読める属性の差', message: '同じユーザーでも、PAS にない属性と DC ごとの属性は、GC からは読めない',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'full', title: '完全レプリカ：\nユーザーのドメインの DC', icon: S, nodes: [
        { id: 'l0', title: 'PAS の属性', detail: 'telephoneNumber など' },
        { id: 'l1', title: 'PAS にない属性', detail: 'info・pwdLastSet・\ncodePage・countryCode' },
        { id: 'l2', title: 'DC ごとに記録する属性', detail: 'lastLogon・logonCount・\nbadPwdCount・badPasswordTime' }] },
      { id: 'part', title: 'GC の部分レプリカ：\n同じユーザー', icon: 'globe', nodes: [
        { id: 'r0', title: 'PAS の属性', detail: 'telephoneNumber など', tone: 'ok' },
        { id: 'r1', title: 'PAS にない属性', detail: 'GC にはない', tone: 'ng' },
        { id: 'r2', title: 'DC ごとに記録する属性', detail: 'GC にはない', tone: 'ng' }] }
    ], links: [{ from: 'l0', to: 'r0', label: '複製される' }, { from: 'l1', to: 'r1', label: '届かない', dash: true }, { from: 'l2', to: 'r2', label: '複製されない', dash: true }] }],
    footer: '部分レプリカは、ドメインのオブジェクトをすべて持ち、属性だけを PAS の範囲に絞る', footerStrong: true },

  { id: '15-global-catalog-05', title: '同じフォレストでもデータを供給できる向きは NC で違う', message: '完全レプリカは双方向に複製し、部分レプリカは PAS の範囲を受け取るだけ',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'lga', title: 'ドメイン A の GC', icon: 'globe', nodes: [
        { id: 'ga0', title: 'A の NC', detail: '完全レプリカ\n書き込み可能' }, { id: 'ga1', title: 'B の NC', detail: '部分レプリカ\n読み取り専用' }, { id: 'ga2', title: 'C の NC', detail: '部分レプリカ\n読み取り専用' }] },
      { id: 'ldc', title: '書き込み可能な DC', icon: S, nodes: [
        { id: 'dc0', title: 'A の DC', detail: '完全レプリカ\n書き込み可能' }, { id: 'dc1', title: 'B の DC', detail: '完全レプリカ\n書き込み可能' }, { id: 'dc2', title: 'C の DC', detail: '完全レプリカ\n書き込み可能' }] },
      { id: 'lgb', title: 'ドメイン B の GC', icon: 'globe', nodes: [
        { id: 'gb0', title: 'A の NC', detail: '部分レプリカ\n読み取り専用' }, { id: 'gb1', title: 'B の NC', detail: '完全レプリカ\n書き込み可能' }, { id: 'gb2', title: 'C の NC', detail: '部分レプリカ\n読み取り専用' }] }
    ], links: [
      { from: 'ga0', to: 'dc0', label: '両方向に複製', bi: true }, { from: 'dc0', to: 'gb0', label: 'PAS の複製' },
      { from: 'dc1', to: 'ga1', label: 'PAS の複製' }, { from: 'dc1', to: 'gb1', label: '両方向に複製', bi: true },
      { from: 'dc2', to: 'ga2', label: 'PAS の複製' }, { from: 'dc2', to: 'gb2', label: 'PAS の複製' }] }] },

  { id: '15-global-catalog-09', title: '属性の定義が別々に決める5つの設定', message: '5つの設定は別々の値で指定する。ANR だけはインデックスのビットも要る',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gp', title: 'PAS を指定する\nisMemberOfPartial\nAttributeSet', icon: 'database', nodes: [{ id: 'pas9', title: 'PAS', detail: 'GC へ複製するかを決める\nisMemberOfPartial\nAttributeSet が TRUE', icon: 'database' }] },
      { id: 'gh', title: '属性の定義', icon: 'file-text', nodes: [{ id: 'hub9', title: '属性の定義', detail: 'スキーマにある\nattributeSchema\nオブジェクト', icon: 'file-text' }] },
      { id: 'sf9', title: 'searchFlags のビットで指定する', icon: 'flag', nodes: [
        { id: 'idx9', title: 'インデックス', detail: '検索を速くするか決める（0x1）' },
        { id: 'anr9', title: 'ANR', detail: '(anr=…) の対象にするか決める（0x4）' },
        { id: 'sec9', title: '機密属性', detail: '読める利用者を狭める（0x80）' },
        { id: 'rod9', title: 'RODC フィルター属性セット', detail: 'RODC へ複製しない\n属性を決める（0x200）' }] }
    ], links: [{ from: 'hub9', to: 'pas9' }, { from: 'hub9', to: 'idx9' }, { from: 'hub9', to: 'anr9' }, { from: 'hub9', to: 'sec9' }, { from: 'hub9', to: 'rod9' }] }],
    footer: '5つは別々の値で指定する。ANR は、インデックスのビットも立てないと効かない\nPAS にあってもインデックスがなければ GC の検索は遅くなることがあり、インデックスがあっても PAS になければ他ドメインのオブジェクトの条件に使えない', footerStrong: true },

  { id: '15-global-catalog-10', title: 'ポートで変わる検索の対象', message: '389は完全レプリカの NC が全属性で、3268は全ドメインのレプリカが PAS の属性で対象になる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gc', title: '検索する端末', icon: 'monitor', nodes: [{ id: 'cl10', title: '検索する端末', detail: 'ポートを選んで\n接続する', icon: 'monitor' }] },
      { id: 'gp', title: '接続するポート', icon: 'plug', nodes: [
        { id: 'p389', title: 'TCP 389 / 636', detail: 'ドメインの LDAP\n（636 は LDAPS）\n完全レプリカとして\n持つ NC が対象' },
        { id: 'p3268', title: 'TCP 3268 / 3269', detail: 'GC の LDAP\n（3269 は TLS）\n全ドメインと構成・\nスキーマ NC が対象' }] },
      { id: 'dcg10', title: 'GC に指定した DC', icon: S, nodes: [
        { id: 'q1', title: 'アプリケーション NC', detail: '完全レプリカ・3268 では対象外' },
        { id: 'q2', title: '自ドメイン・構成・\nスキーマ NC', detail: '完全レプリカとして保持\n389 は全属性\n3268 は PAS だけ\n（ドメイン・構成・\nスキーマが対象）' },
        { id: 'q3', title: 'ドメイン B の NC', detail: '部分レプリカ・389 では対象外' }] }
    ], links: [
      { from: 'cl10', to: 'p389' }, { from: 'cl10', to: 'p3268' },
      { from: 'p389', to: 'q1', label: '全属性' }, { from: 'p389', to: 'q2', label: '全属性', dy: -14 },
      { from: 'p3268', to: 'q2', label: 'PAS の属性だけ', dy: 14 }, { from: 'p3268', to: 'q3', label: 'PAS の属性だけ' }] }],
    footer: '結果は、検索のベース DN・範囲・条件と、呼び出し元の ACL でも絞られる\nGC でない DC は 3268 / 3269 で待ち受けないので、そこには接続できない' },

  { id: '15-global-catalog-11', title: 'PAS にない属性を条件にすると0件になる', message: 'info のように PAS にない属性を条件にすると、GC だけが0件を返す',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gcg', title: 'GC：3268（部分レプリカ）', icon: 'globe', nodes: [
        { id: 'g1', title: '1件', detail: '条件に一致する\nオブジェクトを返す', tone: 'ok' },
        { id: 'g2', title: '0件', detail: 'info の値が\n部分レプリカにない', tone: 'ng' }] },
      { id: 'hd', title: '検索条件', icon: 'filter', nodes: [
        { id: 'k1', title: 'telephoneNumber', detail: 'を条件にした検索\nPAS に入る属性' },
        { id: 'k2', title: 'info', detail: 'を条件にした検索\nPAS に入らない属性' }] },
      { id: 'dcg', title: 'ユーザーのドメインの DC：389', icon: S, nodes: [
        { id: 'd1', title: '1件', detail: '条件に一致する\nオブジェクトを返す', tone: 'ok' },
        { id: 'd2', title: '1件', detail: 'info の値が\n完全レプリカにある', tone: 'ok' }] }
    ], links: [{ from: 'k1', to: 'g1' }, { from: 'k2', to: 'g2' }, { from: 'k1', to: 'd1' }, { from: 'k2', to: 'd2' }] }],
    footer: '0件は、オブジェクトがないことの根拠にならない\nGC のオブジェクトにも info の値がないので、条件に一致しない', footerStrong: true },

  { id: '15-global-catalog-12', title: 'GC で探して保存ドメインの DC で読む二段階の検索', message: 'GC で DN と GUID を得て、保存ドメインの DC へ接続して残りの属性を読む',
    blocks: [{ type: 'lanes', lanes: [{ id: 'lg', title: 'GC', icon: 'globe' }, { id: 'la', title: 'アプリケーション', icon: 'monitor' }, { id: 'ld', title: '保存ドメインの DC', icon: S }],
      steps: [
        { id: 'a0', lane: 'la', row: 0, title: 'GC に検索を送る', detail: 'PAS の属性を\n条件にする' },
        { id: 'g0', lane: 'lg', row: 0, title: '部分レプリカを検索', detail: 'DN・GUID・PAS の\n属性を返す' },
        { id: 'a1', lane: 'la', row: 1, title: '保存ドメインへ接続', detail: 'DN からドメインを決め\nobjectGUID で確かめる' },
        { id: 'd1', lane: 'ld', row: 1, title: '完全レプリカを読む', detail: 'PAS にない属性も\n読める' },
        { id: 'a2', lane: 'la', row: 2, title: '結果を合わせる', detail: '2つの段階の間に\n移動や削除がありうる' }],
      links: [
        { from: 'a0', to: 'g0', label: '検索', n: '1', dy: -14 }, { from: 'g0', to: 'a0', label: 'DN・GUID', n: '2', dy: 14 },
        { from: 'a0', to: 'a1' },
        { from: 'a1', to: 'd1', label: 'GUID で読む', n: '3', dy: -14 }, { from: 'd1', to: 'a1', label: '残りの属性', n: '4', dy: 14 },
        { from: 'a1', to: 'a2' }] }] },

  { id: '15-global-catalog-14', title: 'ユニバーサルグループの member だけが GC に複製される', message: '他ドメインの GC に member が入るのは、ユニバーサルグループだけ',
    blocks: [{ type: 'matrix', labelWidth: 180, columns: [{ title: 'グローバルグループ', icon: 'users' }, { title: 'ドメインローカルグループ', icon: 'users' }, { title: 'ユニバーサルグループ', icon: 'users', tone: 'acc' }],
      rows: [
        { title: 'メンバー・使える範囲', cells: [
          { title: 'メンバーの範囲', detail: 'メンバーは同じドメインの\nアカウントとグループだけ' },
          { title: '使える範囲', detail: 'アクセス許可に使えるのは\nそのドメインの中だけ' },
          { title: 'メンバーの範囲', detail: 'メンバーはフォレストの\nどのドメインからでもよい', tone: 'acc' }] },
        { title: 'GC の部分レプリカ', cells: [{ title: 'member は入らない' }, { title: 'member は入らない' }, { title: 'member が入る', tone: 'acc' }] },
        { title: '所属の判断', cells: [
          { title: '所属の判断', detail: 'ユーザーのドメインの\nDC が自分で判断する' },
          { title: '所属の判断', detail: 'そのグループの\nドメインの DC が判断する' },
          { title: '所属の判断', detail: '認証する DC が\nGC に問い合わせる', tone: 'acc' }] }
      ] }],
    footer: 'GC で memberOf を読んでも、トークンの SID がすべてわかるとは限らない', footerStrong: true },

  { id: '15-global-catalog-15', title: '入れ子のグループと SID が加わる場所', message: '各ドメインの DC や GC が順にグループの SID をトークンへ加える',
    blocks: [{     type: 'topology', gap: 150, align: false, groups: [
      { id: 'dA', title: 'ドメイン A', icon: 'building-2', nodes: [
        { id: 'uU', title: 'ユーザー U', detail: 'A のアカウント', icon: 'user' },
        { id: 'gG', title: 'グローバルグループ G', detail: 'A のグループ', icon: 'users' },
        { id: 't1', title: 'U と G の SID', detail: 'A の DC が自分の\nレプリカで集める' }] },
      { id: 'dB', title: 'ドメイン B', icon: 'building-2', nodes: [
        { id: 'vV', title: 'ユニバーサルグループ V', detail: 'B のグループ', icon: 'users' },
        { id: 't2', title: 'V の SID', detail: 'A の DC が GC の\n情報から加える' }] },
      { id: 'dC', title: 'ドメイン C', icon: 'building-2', nodes: [
        { id: 'rR', title: 'リソース', detail: 'C のサーバーなど', icon: 'hard-drive' },
        { id: 'lL', title: 'ドメインローカルグループ L', detail: 'C のグループ', icon: 'users' },
        { id: 't3', title: 'L の SID', detail: 'C のリソースへの\nアクセスで C 側が加える' }] }
    ], links: [
      { from: 'uU', to: 'gG', label: '所属' }, { from: 'gG', to: 'vV', label: '所属' }, { from: 'vV', to: 'lL', label: '所属' },
      { from: 'rR', to: 'lL', label: 'ACL に指定', dash: true },
      { from: 'gG', to: 't1', label: '1', dash: true }, { from: 'vV', to: 't2', label: '2', dash: true }, { from: 'lL', to: 't3', label: '3', dash: true }] }],
    footer: 'ドメイン A のユーザー U は、A のグローバルグループ G、B のユニバーサルグループ V、C のドメインローカルグループ L に入れ子で入っている' },

  { id: '15-global-catalog-02', title: 'ログオンで GC を利用する2つの目的', message: 'UPN の所在と、ユニバーサルグループの SID は別の処理で、資格情報の検証は GC では終わらない',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ldc', title: 'ログオンを処理する DC', icon: S }, { id: 'lgc', title: 'GC', icon: 'globe' }],
      steps: [
        { id: 'd0', lane: 'ldc', row: 0, title: 'UPN を受け取る', detail: 'サフィックスと保存ドメインが\n異なることがある' },
        { id: 'g0', lane: 'lgc', row: 0, title: '所在を解決', detail: 'userPrincipalName を検索\n保存ドメインを判別' },
        { id: 'd1', lane: 'ldc', row: 1, title: '保存ドメインの DC', detail: '資格情報を検証する\nローカルのグループを調べる' },
        { id: 'g1', lane: 'lgc', row: 1, title: 'ユニバーサルの SID', detail: 'ユニバーサルグループ\n入れ子も考慮する' },
        { id: 'd2', lane: 'ldc', row: 2, title: '認可情報を構成', detail: 'ユーザーとグループの SID\nリソース側で ACL と照合' }],
      links: [
        { from: 'd0', to: 'g0', label: '所在不明のとき', n: '1', dy: -14 }, { from: 'g0', to: 'd0', label: '保存ドメインの DN', n: '2', dy: 14 },
        { from: 'd0', to: 'd1', label: '認証先へ' },
        { from: 'd1', to: 'g1', label: '必要な SID', n: '3', dy: -14 }, { from: 'g1', to: 'd1', label: 'SID の一覧', n: '4', dy: 14 },
        { from: 'd1', to: 'd2' }] }] },

  { id: '15-global-catalog-16', title: 'UPN のログオンで GC に問い合わせる場合', message: '自ドメインで解決できれば GC に問い合わせず、それ以外は GC で UPN を検索する',
    blocks: [{ type: 'topology',     gap: 190, spread: false, groups: [
      { id: 'g0', title: 'UPN でログオンを受けた DC', icon: S, nodes: [
        { id: 'q16a', title: 'サフィックスが自ドメインの\n名前と一致するか', icon: 'circle-help' },
        { id: 'q16b', title: '自ドメインに\nアカウントが見つかるか', icon: 'circle-help' }] },
      { id: 'g1', title: '問い合わせ先', icon: 'route', nodes: [
        { id: 'gc16', title: 'GC で userPrincipalName を検索', detail: 'ユーザーの DN を得る\n保存ドメインを判断：DN からドメインを決め\n認証はそのドメインの DC', icon: 'globe' },
        { id: 'no16', title: 'GC は要らない', detail: 'GC に問い合わせず\n自ドメインで進める', tone: 'ok' }] }
    ], links: [
      { from: 'q16a', to: 'q16b', label: 'はい' }, { from: 'q16a', to: 'gc16', label: 'いいえ' },
      { from: 'q16b', to: 'no16', label: 'はい' }, { from: 'q16b', to: 'gc16', label: 'いいえ' }] }],
    footer: '別のフォレストの UPN は GC にない（信頼の名前サフィックスルーティングで送る）' },

  { id: '15-global-catalog-17', title: 'GC に届かないときログオンできるか', message: '複数ドメインで GC に届かないと原則失敗し、単一ドメインと UGMC のキャッシュは例外',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'g0', title: 'DC の判断', icon: S, nodes: [
        { id: 'st17', title: 'GC に接続できない', icon: 'server-off' },
        { id: 'q17a', title: '複数ドメインの\nフォレストか', icon: 'circle-help' },
        { id: 'q17b', title: '有効な UGMC の\nキャッシュがあるか', icon: 'circle-help' }] },
      { id: 'g1', title: 'ログオンの結果', icon: 'route', nodes: [
        { id: 'g17a', title: 'GC は要らない', detail: '単一ドメインでは\nDC が自分で判断する', tone: 'ok' },
        { id: 'g17b', title: 'ログオンできる', detail: 'キャッシュの一覧を使う', tone: 'ok' },
        { id: 'ng17', title: 'ログオンできない', detail: '原則として失敗する', tone: 'ng' }] }
    ], links: [
      { from: 'st17', to: 'q17a' }, { from: 'q17a', to: 'q17b', label: 'はい' }, { from: 'q17a', to: 'g17a', label: 'いいえ' },
      { from: 'q17b', to: 'g17b', label: 'はい' }, { from: 'q17b', to: 'ng17', label: 'いいえ' }] }],
    footer: 'ドメインの組み込み Administrator（RID 500）は GC なしでログオンできる\n端末側の仕組み：キャッシュされた資格情報で以前ログオンした利用者は端末を使える', footerStrong: true },

  { id: '15-global-catalog-04', title: 'ユニバーサルグループ所属の初回キャッシュ', message: '認証 DC にキャッシュがないと GC から取得して保存し、GC に届かなければ作れない',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ldc', title: '認証する DC', icon: S }, { id: 'lgc', title: 'GC', icon: 'globe' }],
      steps: [
        { id: 'c0', lane: 'ldc', row: 0, title: 'アカウントを認証', detail: 'キャッシュがないことを\n確かめる' },
        { id: 'c1', lane: 'ldc', row: 1, title: 'GC に問い合わせる', detail: 'ユーザーとグローバル\nグループの SID を送る' },
        { id: 'g1', lane: 'lgc', row: 1, title: 'ユニバーサル所属を解決', detail: '入れ子も含めて\nSID の一覧を作る' },
        { id: 'c2', lane: 'ldc', row: 2, title: '一覧と時刻を保存', detail: '一覧はこの DC にだけ保存\nサイト アフィニティも記録する' },
        { id: 'nx', lane: 'lgc', row: 2, title: 'GC に届かない場合', detail: 'キャッシュを作れず\nログオンできない', tone: 'ng' }],
      links: [
        { from: 'c0', to: 'c1' },
        { from: 'c1', to: 'g1', label: '所属を問い合わせ', n: '1', dy: -14 }, { from: 'g1', to: 'c1', label: 'SID の一覧を返す', n: '2', dy: 14 },
        { from: 'c1', to: 'c2' }, { from: 'g1', to: 'nx', label: '届かないと', dash: true }] }],
    footer: '一覧は全 DC へ複製されない' },

  { id: '15-global-catalog-18', title: '2回目以降のログオンでキャッシュを使うか', message: '許容期間の内なら GC に問い合わせず、過ぎていれば取得し直し、取得できなければ使えない',
    blocks: [{ type: 'topology', gap: 130, spread: false, groups: [
      { id: 'g0', title: '認証した後の DC', icon: S, nodes: [
        { id: 'q18', title: 'キャッシュの時刻が\n許容期間の内か', detail: 'キャッシュの時刻を\n現在の時刻と比べる', icon: 'circle-help' },
        { id: 'fe18', title: 'GC から取得し直す', icon: 'refresh-cw' }] },
      { id: 'g1', title: 'ログオンの結果', icon: 'route', nodes: [
        { id: 'ok18', title: 'GC に問い合わせない', detail: '保存した一覧を使う', tone: 'ok' },
        { id: 'ok18b', title: 'ログオンできる', detail: 'GC から取得した\n新しい一覧を使う', tone: 'ok' },
        { id: 'ng18', title: 'ログオンできない', detail: '古い一覧は通常の有効な\n一覧として使えない', tone: 'ng' }] }
    ], links: [
      { from: 'q18', to: 'ok18', label: 'はい' }, { from: 'q18', to: 'fe18', label: 'いいえ' },
      { from: 'fe18', to: 'ok18b', label: '取得できた' }, { from: 'fe18', to: 'ng18', label: '取得できない' }] }] },

  { id: '15-global-catalog-19', title: 'グループから外した権限が止まるまでの5つの段階', message: '各段階が終わるまでは、古い所属情報やトークンが残る',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '変更を受理', detail: '元の DC が\n受け付ける' },
      { title: '複製', detail: '関連ドメインの\nDC と GC へ届く' },
      { title: 'キャッシュの更新', detail: 'UGMC を使う DC が\n一覧を更新する' },
      { title: '新しい認証', detail: 'チケットとトークンが\n作り直される' },
      { title: 'セッションの終了', detail: 'アプリケーションの\nセッションを終える' }],
      responsesTitle: 'その段階が終わるまで古いまま残るもの',
      responses: [null,
        { title: 'DC・GC の情報', detail: '複製が届くまで\n変更前のまま', tone: 'warn' },
        { title: 'キャッシュ', detail: '更新されるまで\n古い一覧を使う', tone: 'warn' },
        { title: 'トークン', detail: '再ログオンまで\n内容が変わらない', tone: 'warn' },
        { title: 'セッション', detail: '終了か更新まで\n古い権限のまま', tone: 'warn' }] }] },

  { id: '15-global-catalog-20', title: 'GC の指定から使われるまでの6つの段階', message: '6つの段階を順に進み、各段階を別の観測点で確かめる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '指定', detail: 'options に GC の\nビット（1）を立てる' },
      { title: 'トポロジー', detail: 'KCC が複製の\nトポロジーを計算し\n同期元を決める' },
      { title: 'データ', detail: '各ドメインの NC を\n最初に同期する' },
      { title: '準備の完了', detail: 'すべての部分レプリカ\nの同期が終わる' },
      { title: '広告', detail: 'Netlogon が SRV\nレコードを DNS に\n登録する' },
      { title: '利用', detail: 'DC ロケーターが\nGC を見つけ、\n検索する' }],
      responsesTitle: '各段階を確かめる観測点',
      responses: [
        { title: 'options 属性', detail: '0 から 1 になる' }, null,
        { title: 'repadmin /showrepl', detail: 'NC ごとの受信の状態' },
        { title: 'isGlobalCatalog\nReady', detail: 'TRUE とイベント 1119' },
        { title: '_gc._tcp の\nSRV レコード', detail: 'DC が現れる' },
        { title: '3268 / 3269 の検索', detail: '実際に検索が成功する', tone: 'ok' }] }],
    footer: '1つのフラグが全段階の完了を表すわけではない' },

  { id: '15-global-catalog-21', title: 'クライアントが DC ロケーターで GC を見つける手順', message: 'SRV で候補を得て、LDAP ping で確かめ、見つけた GC へ3268または3269で接続する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'lns', title: 'DNS サーバー', icon: 'globe' }, { id: 'lcl', title: 'クライアント', icon: 'monitor' }, { id: 'lgc', title: 'GC の候補', icon: S }],
      steps: [
        { id: 'n0', lane: 'lns', row: 0, title: 'GC 用のレコード', detail: 'サイト別と、サイトを\n限らないものがある' },
        { id: 'c0', lane: 'lcl', row: 0, title: 'SRV レコードを引く', detail: '同じサイトの GC を\n優先して選ぶ' },
        { id: 'c1', lane: 'lcl', row: 1, title: 'LDAP ping を送る', detail: 'UDP で応答するかを\n確かめる' },
        { id: 'g1', lane: 'lgc', row: 1, title: '応答する', detail: 'LDAP ping に\n答える' },
        { id: 'c2', lane: 'lcl', row: 2, title: '見つけた GC に接続', detail: 'Netlogon が GC を\nキャッシュしている' },
        { id: 'g2', lane: 'lgc', row: 2, title: '検索に答える', detail: 'TCP 3268 / 3269' }],
      links: [
        { from: 'c0', to: 'n0', label: 'SRV の検索', n: '1', dy: -14 }, { from: 'n0', to: 'c0', label: '候補の GC', n: '2', dy: 14 },
        { from: 'c0', to: 'c1' },
        { from: 'c1', to: 'g1', label: 'LDAP ping', n: '3', dy: -14 }, { from: 'g1', to: 'c1', label: '応答', n: '4', dy: 14 },
        { from: 'c1', to: 'c2' }, { from: 'c2', to: 'g2', label: '3268 / 3269', n: '5' }] }] },

  { id: '15-global-catalog-22', title: 'WAN が切れたときに成功する処理と失敗する処理', message: '有効なキャッシュを持つ利用者のログオンだけが成功し、GC への問い合わせが要る処理は失敗する',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'okg', title: '成功する処理', icon: 'circle-check', nodes: [{ id: 'ok22', title: 'キャッシュを持つ\n利用者のログオン', detail: '有効な一覧を使って\n認証される', tone: 'ok' }] },
      { id: 'sg', title: '拠点とハブ', icon: 'network', nodes: [
        { id: 'dc22', title: '拠点の DC', detail: 'UGMC を有効にした\nGC でない DC', icon: S },
        { id: 'gc22', title: 'ハブの GC', detail: '拠点から遠い GC', icon: 'globe' }] },
      { id: 'ngg', title: '失敗する処理', icon: 'circle-x', nodes: [
        { id: 'ng1', title: '人名検索', detail: '遠くの GC に\n接続できない', tone: 'ng' },
        { id: 'ng2', title: 'GC が要るログオン', detail: '初めてその拠点でログオンする\nほかの DC に切り替わった直後\nキャッシュの鮮度が切れた\nUPN の所在を解決していない', tone: 'ng' }] }
    ], links: [
      { from: 'dc22', to: 'ok22', label: 'キャッシュで処理' }, { from: 'dc22', to: 'gc22', label: 'WAN が切れている', dash: true },
      { from: 'gc22', to: 'ng1', label: '検索が届かない', dash: true }, { from: 'gc22', to: 'ng2', label: '問い合わせが届かない', dash: true }] }] },

  { id: '15-global-catalog-13', title: '3268に届いた検索が通る層', message: 'DSA、データベース層、ESE を通り、ローカルのレプリカから読む',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gcl', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl13', title: 'クライアント', detail: 'TCP 3268 に接続する', icon: 'monitor' }] },
      { id: 'dc13', title: 'GC に指定した DC', icon: S, nodes: [
        { id: 'dsa', title: 'DSA', detail: '要求を解釈する：バインドした主体、起点・範囲・条件、\n要求された属性\nNC の種類を知っている。部分レプリカへは書かない\n返すのは PAS の属性だけ' },
        { id: 'dbl', title: 'データベース層', detail: 'ローカルのレプリカを使う' },
        { id: 'ese', title: 'ESE', detail: 'インデックスとレコードを読む' },
        { id: 'dit', title: 'ntds.dit', detail: '完全レプリカと部分レプリカ' },
        { id: 'nof', title: '転送しない', detail: '別の中央の検索用\nデータベースへ回さない', tone: 'ng' }] }
    ], links: [{ from: 'cl13', to: 'dsa', label: '1：TCP 3268' }, { from: 'dsa', to: 'dbl' }, { from: 'dbl', to: 'ese' }, { from: 'ese', to: 'dit' }] }] },

  { id: '15-global-catalog-23', title: '復元の時点がずれると GC の部分レプリカに差が出る', message: 'B の GC の検索には U が出るが、A の DC は U を認証できない',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gt', title: '時間の経過', icon: 'clock', nodes: [
        { id: 't1', title: '時点 T1', detail: 'ドメイン A の\nバックアップ', icon: 'history' },
        { id: 'tu', title: 'T1 と T2 の間', detail: 'A でユーザー U を\n作成する', icon: 'user-plus' },
        { id: 't2', title: '時点 T2', detail: 'ドメイン B の GC の\nバックアップ', icon: 'history' }] },
      { id: 'gr', title: '復元した後', icon: 'refresh-cw', nodes: [
        { id: 'adc', title: 'ドメイン A の DC', detail: 'T1 から復元\nユーザー U はいない', icon: S },
        { id: 'bgc', title: 'ドメイン B の GC', detail: 'T2 から復元\nA の部分レプリカに U が残る', icon: 'globe' }] },
      { id: 'gs', title: '結果', icon: 'triangle-alert', nodes: [{ id: 'cs23', title: 'B の GC の検索には\nU が出るが、A の DC は\nU を認証できない', detail: 'ユニバーサルグループにも\n同じずれがあれば、\n存在しないグループの\n関係が認可の情報に\n影響しうる', tone: 'ng' }] }
    ], links: [
      { from: 't1', to: 'tu' }, { from: 'tu', to: 't2' }, { from: 't1', to: 'adc', label: '復元' }, { from: 't2', to: 'bgc', label: '復元' },
      { from: 'adc', to: 'bgc', label: 'U の有無が食い違う', dash: true }, { from: 'adc', to: 'cs23', dash: true }, { from: 'bgc', to: 'cs23', dash: true }] }] },

  { id: '15-global-catalog-03', title: 'UGMC のキャッシュとサイト アフィニティ', message: 'キャッシュの一覧と更新時刻は DC ごとに持ち、複製されるのはサイト アフィニティだけ',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gh', title: '更新元', icon: 'globe', nodes: [{ id: 'hub3', title: '更新元の GC', detail: 'サイトのコストと予定で選ばれ\n最新の SID の一覧を返す', icon: 'globe' }] },
      { id: 'site3', title: '拠点のサイト', icon: 'map-pin', nodes: [
        { id: 'dca', title: '拠点の DC-A', detail: 'SID の一覧と更新時刻は\nこの DC だけが持つ', icon: S },
        { id: 'aff3', title: 'サイト アフィニティ', detail: 'アカウントがログオンしたサイト\nこれだけが複製される' },
        { id: 'dcb', title: '拠点の DC-B', detail: '自分で GC から\n一覧を取得する', icon: S }] }
    ], links: [
      { from: 'hub3', to: 'dca', label: '独立して更新' }, { from: 'hub3', to: 'dcb', label: '独立して更新' },
      { from: 'dca', to: 'aff3', label: '親和性を記録' }, { from: 'aff3', to: 'dcb', label: '複製で伝わる' }] }],
    footer: '各 DC は、自分で GC に問い合わせて一覧を更新する' }
];
