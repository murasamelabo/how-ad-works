// 第5章 DNSとADの図（svgfig の型による定義）。中身は diagrams/src/05-dns-ad.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '05-dns-ad-03', title: 'DNS が返すものと DC が決めるもの', message: 'DNS は候補 DC の場所を返すだけで、参加やパスワードの判定は DC 側が行う',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ln', title: 'DNS サーバー', icon: 'globe' }, { id: 'lc', title: 'クライアント', icon: 'monitor' }, { id: 'ld', title: 'DC', icon: S }],
      steps: [
        { id: 'n0', lane: 'ln', row: 0, title: 'DNS のゾーン', detail: 'ad.example.com\nA・AAAA・SRV などの\nレコードを持つ\n返すのは候補の場所だけ' },
        { id: 'c0', lane: 'lc', row: 0, title: 'DC を探す', detail: 'SRV とアドレスを\n問い合わせる' },
        { id: 'd0', lane: 'ld', row: 0, title: 'ゾーンとパーティション', detail: '同じ文字列から名前を作るが\n別の名前空間である' },
        { id: 'n1', lane: 'ln', row: 1, title: 'DNS の応答が正しくても', detail: '認証や認可が成功する\nとは限らない' },
        { id: 'c1', lane: 'lc', row: 1, title: 'DC を使う', detail: 'ドメイン参加\nログオン\nLDAP の検索' },
        { id: 'd1', lane: 'ld', row: 1, title: 'AD のパーティション', detail: 'DC=ad,DC=example,DC=com\nユーザー・グループ・\nコンピューターなどを持つ\n参加の許可・パスワードの\n検査・属性の読み取りを判定' }],
      links: [
        { from: 'c0', to: 'n0', label: '問い合わせ', n: '1', dy: -14 }, { from: 'n0', to: 'c0', label: '候補の場所', n: '2', dy: 14 },
        { from: 'c1', to: 'd1', label: '要求', n: '3', dy: -14 }, { from: 'd1', to: 'c1', label: '判定結果', n: '4', dy: 14 }] }] },

  { id: '05-dns-ad-01', title: 'DC 登録と DNS 経由の候補発見', message: 'DC が登録し、複製が DNS サーバー B へ届き、クライアントが SRV で候補を探す',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'reg', title: 'DC の登録と DNS サーバー間の複製', icon: 'database', nodes: [
        { id: 'dc', title: '登録する DC', detail: 'Netlogon が機能を広告', icon: S },
        { id: 'dnsa', title: 'DNS サーバー A', detail: 'AD 統合ゾーンに格納', icon: 'globe' },
        { id: 'dnsb', title: 'DNS サーバー B', detail: '同じ NC のレプリカ', icon: 'globe' }] },
      { id: 'look', title: 'クライアントによる探索', icon: 'search', nodes: [
        { id: 'late', title: '複製が届く前は', detail: 'DNS サーバー B に\n新しい登録は見えない', icon: 'clock', tone: 'warn' },
        { id: 'cand', title: '候補 DC', detail: 'LDAP ping に応答', icon: S },
        { id: 'client', title: 'クライアント', detail: 'DNS 応答から候補を得る', icon: 'monitor' }] }
    ], links: [
      { from: 'dc', to: 'dnsa', label: '1：動的更新' }, { from: 'dnsa', to: 'dnsb', label: '2：AD DS の複製' },
      { from: 'dnsb', to: 'client', label: '3：SRV・アドレス' }, { from: 'client', to: 'cand', label: '4：LDAP ping' }] }] },

  { id: '05-dns-ad-04', title: '優先と代替の DNS サーバーの使われ方', message: '無応答でも誤った内容の応答でも、DC の SRV が引けない状態になる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'ga', title: '優先 DNS サーバーが応答しないとき', icon: 'server-off', nodes: [
        { id: 'a1', title: '優先 DNS が無応答', detail: '一時的に応答しない', icon: 'server-off' },
        { id: 'a2', title: '代替へ切り替え', detail: 'その後もしばらく\n代替を使い続ける', icon: 'repeat' },
        { id: 'a3', title: 'ゾーンを知らない', detail: '公開 DNS などが\n「存在しない」と答える', icon: 'globe' },
        { id: 'a4', title: 'SRV が引けない', detail: '状態がしばらく続く', icon: 'circle-x', tone: 'ng' }] },
      { id: 'gb', title: '応答はあるが内容が誤っているとき', icon: 'triangle-alert', nodes: [
        { id: 'b1', title: '誤った内容の応答', detail: 'AD のゾーンを持たない\nサーバーが答える', icon: 'globe' },
        { id: 'b2', title: '問い直さない', detail: 'ほかのサーバーには\n問い合わせない', icon: 'ban' },
        { id: 'b3', title: 'その答えを使う', detail: '「名前は存在しない」を\nそのまま受け取る', icon: 'check' },
        { id: 'b4', title: 'SRV が引けない', detail: '問い直さないので\nDC を見つけられない', icon: 'circle-x', tone: 'ng' }] }
    ], links: [
      { from: 'a1', to: 'a2' }, { from: 'a2', to: 'a3' }, { from: 'a3', to: 'a4' },
      { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }, { from: 'b3', to: 'b4' }] }],
    footer: 'クライアントには内部の名前を解決できる DNS サーバーだけを設定する\n外部の名前はその DNS サーバーのフォワーダーなどで解決する', footerStrong: true },

  { id: '05-dns-ad-06', title: 'ゾーンの複製範囲の4つの選択', message: 'DNS サーバーを兼ねない DC にも届くのは、旧来のドメイン NC だけ',
    blocks: [{ type: 'matrix', labelWidth: 380, columns: [{ title: 'ドメイン NC', icon: 'database' }, { title: 'DomainDnsZones', icon: 'database' }, { title: 'ForestDnsZones', icon: 'database' }, { title: 'カスタムの NC', icon: 'database' }],
      rows: [
        { title: 'ドメイン A：DC-A1（DNS サーバーを兼ねる）', cells: [{ title: '複製される', tone: 'ok' }, { title: '複製される', tone: 'ok' }, { title: '複製される', tone: 'ok' }, '管理者が選んだ\nDNS サーバーだけ'] },
        { title: 'ドメイン A：DC-A2（DNS サーバーを兼ねる）', cells: [{ title: '複製される', tone: 'ok' }, { title: '複製される', tone: 'ok' }, { title: '複製される', tone: 'ok' }, '管理者が選んだ\nDNS サーバーだけ'] },
        { title: 'ドメイン A：DC-A3（DNS サーバーではない）', cells: [{ title: '複製される', tone: 'ok' }, '―', '―', '―'] },
        { title: 'ドメイン B：DC-B1（DNS サーバーを兼ねる）', cells: ['―', '―', { title: '複製される', tone: 'ok' }, '管理者が選んだ\nDNS サーバーだけ'] },
        { title: 'ドメイン B：DC-B2（DNS サーバーではない）', cells: ['―', '―', '―', '―'] }
      ] }],
    footer: 'ゾーンをドメイン A に作った例。旧来の方式はドメイン A のすべての DC、DomainDnsZones はドメイン A の DNS サーバーを兼ねる DC だけ、\nForestDnsZones はフォレスト全体の DNS サーバーを兼ねる DC だけ' },

  { id: '05-dns-ad-07', title: 'AD DS の複製とゾーン転送の違い', message: 'AD 統合ゾーンはどの DNS サーバーも更新を受け付け、標準のゾーンはプライマリだけが受け付ける',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ad', title: 'AD 統合ゾーン', icon: 'database', nodes: [
        { id: 'm1', title: '属性ごとの複製メタデータ', detail: '変更を属性ごとに追う\nシリアル番号の差だけでは\n全体の到達を判断できない', icon: 'list' },
        { id: 'd1', title: 'DNS サーバー1', detail: '更新を受け付ける', icon: 'globe' },
        { id: 'd2', title: 'DNS サーバー2', detail: '更新を受け付ける', icon: 'globe' }] },
      { id: 'std', title: '標準のゾーン（ファイル）', icon: 'file', nodes: [
        { id: 'm2', title: 'SOA のシリアル番号', detail: 'AXFR・IXFR で受け取る\nどこまで受け取ったかを\nシリアル番号で判断する', icon: 'hash' },
        { id: 'p1', title: 'プライマリ', detail: '更新を受け付ける', icon: 'globe' },
        { id: 's1', title: 'セカンダリ', detail: 'コピーを受け取る', icon: 'globe' }] }
    ], links: [
      { from: 'd1', to: 'd2', label: 'AD DS の複製' }, { from: 'p1', to: 's1', label: 'ゾーン転送' },
      { from: 'd1', to: 'm1', dash: true }, { from: 'p1', to: 'm2', dash: true }] }],
    footer: '1台が止まっても、AD 統合ゾーンでは別の DNS サーバーに更新を送れる\n標準のゾーンで更新を受け付けるのはプライマリの1台だけである', footerStrong: true },

  { id: '05-dns-ad-08', title: 'DSA の GUID から DC のアドレスまで', message: 'NTDS Settings の GUID から CNAME、ホスト名、A・AAAA の順に、通信先のアドレスが決まる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'g1', title: 'アドレスが決まるまで', icon: 'route', nodes: [
        { id: 'ntds', title: 'NTDS Settings', detail: 'DC の DSA を表す\nGUID を持つ',         icon: 'fingerprint-pattern' },
        { id: 'cname', title: 'CNAME', detail: 'GUID を所有名に\nした名前', icon: 'link-2' },
        { id: 'host', title: 'ホスト名', detail: 'dc02.ad.example.com', icon: 'tag' },
        { id: 'addr', title: 'アドレス', detail: 'A または AAAA で決まる', icon: 'map-pin' }] },
      { id: 'g2', title: 'GUID とは別の値との関係', icon: 'info', nodes: [
        { id: 'stable', title: 'DSA の GUID', detail: '復元しても変わらない\n削除して昇格し直すと\n新しくなる', icon: 'fingerprint-pattern' },
        { id: 'inv', title: 'Invocation ID', detail: 'DB の世代を表す\n復元で変わる', icon: 'database' }] }
    ], links: [
      { from: 'ntds', to: 'cname', label: 'GUID を使う' }, { from: 'cname', to: 'host', label: 'CNAME の先' }, { from: 'host', to: 'addr', label: 'A・AAAA' },
      { from: 'ntds', to: 'stable', dash: true }, { from: 'cname', to: 'inv', label: '使われない', dash: true }] }],
    footer: 'Invocation ID は DB の世代を表す別の値で、この CNAME には使われない' },

  { id: '05-dns-ad-09', title: 'SRV レコードの読み方', message: 'SRV レコードは所有名・priority・weight・ポート・対象の5つでできている',
    blocks: [{ type: 'matrix', labelWidth: 150, columns: [{ title: '値の例', icon: 'list' }, { title: '意味', icon: 'info' }],
      rows: [
        { title: '所有名', cells: ['_ldap._tcp.dc._msdcs.ad.example.com', { title: 'どのサービスをどの範囲で探すかを表す', detail: '_ldap・_tcp：LDAP を TCP で\ndc._msdcs：AD の DC としての役割' }] },
        { title: 'priority', cells: ['0', '小さいほど優先される'] },
        { title: 'weight', cells: ['100', 'priority が同じ候補の間で、大きいほど選ばれやすい'] },
        { title: 'ポート', cells: ['389', 'サービスが待ち受けるポート番号'] },
        { title: '対象', cells: ['dc01.ad.example.com', 'サービスを提供するホストの DNS 名'] }
      ] }] },

  { id: '05-dns-ad-10', title: 'DC が動的更新でレコードを登録する手順', message: '署名なしの更新は拒否され、Kerberos で認証して署名した更新を送り直す',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ldc', title: 'DC（Netlogon）', icon: S }, { id: 'ldn', title: 'DNS サーバー', icon: 'globe' }, { id: 'lad', title: 'AD DS', icon: 'database' }],
      steps: [
        { id: 'd0', lane: 'ldc', row: 0, title: 'SOA を問い合わせる', detail: '更新先を調べる' },
        { id: 'n0', lane: 'ldn', row: 0, title: 'SOA を返す', detail: '書込可 DC なら自身' },
        { id: 'd1', lane: 'ldc', row: 1, title: '署名なしで更新', detail: 'まず送る' },
        { id: 'n1', lane: 'ldn', row: 1, title: '更新を拒否', detail: 'Secure only の既定', tone: 'ng' },
        { id: 'd2', lane: 'ldc', row: 2, title: 'Kerberos で認証', detail: 'TKEY でコンテキスト作成' },
        { id: 'n2', lane: 'ldn', row: 2, title: 'コンテキストを確立', detail: 'Kerberos で認証' },
        { id: 'd3', lane: 'ldc', row: 3, title: '署名した更新', detail: 'TSIG を付けて再送' },
        { id: 'n3', lane: 'ldn', row: 3, title: '更新を受け付ける', detail: '登録側の資格情報を使う' },
        { id: 'a3', lane: 'lad', row: 3, title: 'dnsNode を書く', detail: 'ACL が許す場合だけ' }],
      links: [
        { from: 'd0', to: 'n0', label: 'SOA を照会', n: '1', dy: -14 }, { from: 'n0', to: 'd0', label: '更新先', dy: 14 },
        { from: 'd1', to: 'n1', label: '更新', n: '2', dy: -14 }, { from: 'n1', to: 'd1', label: '拒否', dy: 14 },
        { from: 'd2', to: 'n2', label: 'TKEY', n: '3', dy: -14 }, { from: 'n2', to: 'd2', dy: 14 },
        { from: 'd3', to: 'n3', label: '署名付き更新', n: '4' },
        { from: 'n3', to: 'a3', label: '書き込み', n: '5' },
        { from: 'd0', to: 'd1' }, { from: 'd1', to: 'd2' }, { from: 'd2', to: 'd3' },
        { from: 'n0', to: 'n1' }, { from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3' }] }],
    footer: 'DNS サーバーは登録した側の資格情報で dnsNode を書き換えるので、書き込まれるのは ACL が許す場合だけである' },

  { id: '05-dns-ad-11', title: '同じ名前を作り直すと更新が拒否される', message: '同じ名前でも新しい機器は古い SID のアカウントとは別の主体なので、ACL の検査で拒否される',
    blocks: [
      { type: 'topology', gap: 170, groups: [
        { id: 'gm', title: '機器', icon: 'monitor', nodes: [
          { id: 'pc', title: '同じ名前の新しい機器', detail: '新しいアカウントの SID', icon: 'monitor' },
          { id: 'old', title: '作り直す前の機器', detail: '古い SID のアカウント', icon: 'monitor' }] },
        { id: 'gs', title: 'DNS サーバーと古いレコード', icon: 'globe', nodes: [
          { id: 'dns', title: 'DNS サーバー', detail: 'ゾーンは Secure only', icon: 'globe' },
          { id: 'node', title: 'pc01の dnsNode', detail: '所有者：\n古いアカウントの SID', icon: 'file-text' }] }
      ], links: [
        { from: 'pc', to: 'dns', label: '1：更新', dy: -14 }, { from: 'dns', to: 'pc', label: '3：拒否', dy: 14, tone: 'ng' },
        { from: 'dns', to: 'node', label: '2：ACL の検査' }, { from: 'old', to: 'node', label: '以前に登録', dash: true }] },
      { type: 'grid', groups: [{ title: '同じ名前を使い直す前に先に調べる', cols: 3, items: [
        { name: '所有者と ACL', detail: 'dnsNode の所有者が\n古い SID のままか', icon: 'shield-check' },
        { name: '静的か動的か', detail: '静的は手で作ったもの\n動的は登録で作られる', icon: 'hand' },
        { name: 'タイムスタンプ', detail: '動的レコードに付く\n更新で新しくなる', icon: 'clock' }] }] }
    ] },

  { id: '05-dns-ad-12', title: '登録を確かめる3つの場所', message: 'DC 側の記録、更新を受けた DNS の応答、別の DNS の応答を別々に確かめる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g1', title: 'レコードの登録と複製', icon: 'globe', nodes: [
        { id: 'dc', title: 'DC', detail: 'レコードを登録する', icon: S },
        { id: 'd1', title: 'DNS サーバー', detail: '更新を受け付ける', icon: 'globe' },
        { id: 'd2', title: '別の DNS サーバー', detail: 'AD DS の複製が届くまで\n古いまま', icon: 'globe' }] },
      { id: 'g2', title: '確かめる場所', icon: 'search', nodes: [
        { id: 'o1', title: 'DC 側の記録', detail: 'Netlogon.dns：\n登録しようとしたレコード\nnltest /dsquerydns：\n最後の更新の状態', icon: 'file-text' },
        { id: 'o2', title: '更新を受けた DNS の応答', detail: 'そのサーバーに\n書き込まれたことだけを示す', icon: 'file-text' },
        { id: 'o3', title: '別の DNS の応答', detail: '複製が届いてから変わる\n複製の状態と合わせて見る', icon: 'file-text' }] }
    ], links: [
      { from: 'dc', to: 'd1', label: '1：動的更新' }, { from: 'd1', to: 'd2', label: '2：AD DS の複製' },
      { from: 'dc', to: 'o1', dash: true }, { from: 'd1', to: 'o2', dash: true }, { from: 'd2', to: 'o3', dash: true }] }] },

  { id: '05-dns-ad-13', title: 'DC Locator の処理の順序', message: '呼び出しから結果のキャッシュまでの7つの段階を、順に進む',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '呼び出し', detail: 'DsGetDcName などで\nドメインと機能を渡す' },
      { title: 'キャッシュ確認', detail: 'キャッシュと\n名前対応を調べる' },
      { title: 'DNS へ問い合わせ', detail: 'SRV を引いて\nアドレスを得る' },
      { title: 'LDAP ping', detail: '候補の DC へ\nUDP 389で送る' },
      { title: 'DC を選ぶ', detail: '応答から要求を\n満たす DC を選ぶ' },
      { title: 'サイトで絞る', detail: '必要なら自サイトの\nDC に絞って再探索' },
      { title: '結果を返す', detail: '呼び出し元へ返し\nキャッシュする' }],
      responsesTitle: '返した結果のキャッシュ',
      responses: [null, null, null, null, null, null, { title: 'キャッシュした DC', detail: '次の要求でも\n同じ DC を使う' }] }] },

  { id: '05-dns-ad-14', title: 'DNS の問い合わせから LDAP ping まで', message: 'SRV、A、LDAP ping の順に、1回の DC 探索は4ミリ秒足らずで終わった',
    blocks: [{ type: 'lanes', lanes: [{ id: 'pn', title: 'DNS サーバー', icon: 'globe' }, { id: 'pc', title: 'クライアント', icon: 'monitor' }, { id: 'pd', title: '候補 DC', icon: S }],
      steps: [
        { id: 'n0', lane: 'pn', row: 0, title: 'SRV を返す', detail: 'dc01・dc02・dc04\n3件とも優先度が同じ' },
        { id: 'c0', lane: 'pc', row: 0, title: 'SRV を問い合わせる', detail: 'サイト限定の名前で\n引く' },
        { id: 'tm', lane: 'pd', row: 0, title: '所要時間', detail: '1回の探索は\n4ミリ秒足らず', tone: 'ok' },
        { id: 'n1', lane: 'pn', row: 1, title: 'A を返す', detail: 'dc04のアドレス' },
        { id: 'c1', lane: 'pc', row: 1, title: 'A を問い合わせる', detail: '応答にあった\nホストの1つ' },
        { id: 'c2', lane: 'pc', row: 2, title: 'LDAP ping を送る', detail: 'CLDAP（UDP 389）\nで問い合わせる' },
        { id: 'd2', lane: 'pd', row: 2, title: '応答する', detail: 'Server Site\nClient Site を返す' }],
      links: [
        { from: 'c0', to: 'n0', label: 'SRV 要求', n: '1', dy: -14 }, { from: 'n0', to: 'c0', label: 'SRV 応答', n: '2', dy: 14 },
        { from: 'c1', to: 'n1', label: 'A 要求', n: '3', dy: -14 }, { from: 'n1', to: 'c1', label: 'A 応答', n: '4', dy: 14 },
        { from: 'c2', to: 'd2', label: 'CLDAP 要求', n: '5', dy: -14 }, { from: 'd2', to: 'c2', label: 'CLDAP 応答', n: '6', dy: 14 },
        { from: 'c0', to: 'c1' }, { from: 'c1', to: 'c2' }] }] },

  { id: '05-dns-ad-15', title: '古い答えが残る場所', message: 'DNS クライアント、Netlogon の DC キャッシュ、アプリケーションの接続が別々に古い答えを持つ',
    blocks: [{ type: 'chains', rowHeight: 140, rows: [{ items: [
      { title: '権威 DNS サーバー', detail: 'レコードを直した場所', icon: 'globe' },
      { title: 'DNS クライアントの\nキャッシュ', detail: 'TTL が切れるまで\n古い応答を返す', icon: 'clock' },
      { title: 'Netlogon の\nDC キャッシュ', detail: '選んだ DC を\n次の要求でも使う', icon: 'archive' },
      { title: 'アプリケーション\nの接続', detail: '張ったままの接続は\n別の DC へ移らない', icon: 'link-2' }], links: ['新しい応答', '探索のやり直し', '接続先'] }] }],
    footer: 'DNS を直した直後でも、キャッシュや張ったままの接続が残っていれば、以前の DC が使われる', footerStrong: true },

  { id: '05-dns-ad-16', title: 'サイトとサブネットのデータ', message: 'サブネットの siteObject がサイトを指し、DC はサイトの Servers 配下に置かれる',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'subs', title: '構成 NC：\nSubnets コンテナー', icon: 'network', nodes: [
        { id: 'sn1', title: '10.20.0.0/16', detail: 'siteObject：HQ', icon: 'network' },
        { id: 'sn2', title: '10.20.40.0/24', detail: 'siteObject：Branch', icon: 'network' }] },
      { id: 'sites', title: '構成 NC：\nSites コンテナー', icon: 'map-pin', nodes: [
        { id: 'sithq', title: 'サイト HQ', icon: 'map-pin' },
        { id: 'sitbr', title: 'サイト Branch', icon: 'map-pin' }] },
      { id: 'dcs', title: 'サイトの下の\nDC', icon: S, nodes: [
        { id: 'dchq', title: 'DC', detail: 'Servers 配下', icon: S },
        { id: 'dcbr', title: 'DC', detail: 'Servers 配下', icon: S }] }
    ], links: [
      { from: 'sn1', to: 'sithq', dash: true }, { from: 'sn2', to: 'sitbr', dash: true },
      { from: 'sithq', to: 'dchq', dash: true }, { from: 'sitbr', to: 'dcbr', dash: true }] }],
    footer: '10.20.40.5はどちらのサブネットにも含まれる\nクライアントのサイトは、IP アドレスと最も長いプレフィックスの一致で決まる。表示順や OU の名前では決まらない', footerStrong: true },

  { id: '05-dns-ad-02', title: 'サイト判定と再探索', message: 'DC が返したサイト名で、サイト限定の SRV を引き直し、自サイトの DC を確かめる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'sd', title: 'DC', icon: S }, { id: 'sc', title: 'クライアント', icon: 'monitor' }, { id: 'sn', title: 'DNS サーバー', icon: 'globe' }],
      steps: [
        { id: 'a0', lane: 'sc', row: 0, title: 'LDAP ping を送る', detail: 'サイトは未確定' },
        { id: 'b0', lane: 'sd', row: 0, title: 'サブネットで判定', detail: 'IP からサイトを決める' },
        { id: 'b1', lane: 'sd', row: 1, title: 'サイト名を返す', detail: 'カバーの有無も返す' },
        { id: 'a1', lane: 'sc', row: 1, title: 'サイト名を受け取る', detail: '応答のサイト名' },
        { id: 'a2', lane: 'sc', row: 2, title: 'SRV を引き直す', detail: 'サイト限定の名前' },
        { id: 'e2', lane: 'sn', row: 2, title: 'SRV を返す', detail: '自サイトの DC' },
        { id: 'a3', lane: 'sc', row: 3, title: '候補を確かめる', detail: '機能と応答を調べる' },
        { id: 'b3', lane: 'sd', row: 3, title: '自サイトの DC', detail: 'LDAP ping に応答' }],
      links: [
        { from: 'a0', to: 'b0', label: 'LDAP ping', n: '1' }, { from: 'b1', to: 'a1', label: 'サイト名', n: '2' },
        { from: 'a2', to: 'e2', label: 'SRV 要求', n: '3', dy: -14 }, { from: 'e2', to: 'a2', label: 'SRV 応答', n: '4', dy: 14 },
        { from: 'a3', to: 'b3', label: 'LDAP ping', n: '5' },
        { from: 'b0', to: 'b1' }, { from: 'a0', to: 'a1' }, { from: 'a1', to: 'a2' }, { from: 'a2', to: 'a3' }] }],
    footer: 'DC はクライアントの IP アドレスに合うサブネットからサイトを決める' },

  { id: '05-dns-ad-18', title: '自分のサイトに DC がないときの探索', message: '既定ではドメイン内の任意の DC を探し、Try Next Closest Site を有効にすると近いサイトを先に探す',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'g0', title: '探索の起点', icon: 'search', nodes: [{ id: 'own', title: '自サイトの DC を探す', detail: 'サイト限定の SRV で候補を引き、\nLDAP ping で確かめる', icon: 'search' }] },
      { id: 'g1', title: '探索の結果', icon: 'route', nodes: [
        { id: 'ok', title: 'その DC を使う', detail: '候補があり、応答し、\n必要な機能を持つ', icon: 'circle-check', tone: 'ok' },
        { id: 'next', title: '次に近いサイトの DC', detail: 'サイトリンクのコストで決まる\nTry Next Closest Site を\n有効にした場合', icon: 'route' },
        { id: 'any', title: 'ドメイン内の任意の DC', detail: '既定の動作', icon: 'network' }] }
    ], links: [{ from: 'own', to: 'ok', label: '見つかる' }, { from: 'own', to: 'next', label: 'なし・ポリシー有効' }, { from: 'own', to: 'any', label: 'なし・既定' }] }],
    footer: '「最寄り」の意味\nAD のサイトの設定とサイトリンクのコストで決まる近さで、地理的な距離や DNS の応答の速さではない', footerStrong: true },

  { id: '05-dns-ad-19', title: '自動サイトカバレッジの例', message: 'コストが最小の HQ の DC が、DC のない Remote の名前で SRV を広告する',
    blocks: [
      { type: 'topology', gap: 170, groups: [
        { id: 'hq', title: 'HQ（DC あり）', icon: 'building-2', nodes: [{ id: 'dchq', title: 'HQ の DC', detail: 'Remote の名前でも\nSRV を登録する', icon: S }] },
        { id: 'rm', title: 'Remote（DC なし）', icon: 'building-2', nodes: [{ id: 'cl', title: 'Remote の利用者', detail: 'HQ の DC を\n候補にできる', icon: 'monitor' }] },
        { id: 'rg', title: 'Regional（DC あり）', icon: 'building-2', nodes: [{ id: 'dcrg', title: 'Regional の DC', detail: 'コストが大きく\n選ばれない', icon: S }] }
      ], links: [{ from: 'dchq', to: 'cl', label: 'コスト40' }, { from: 'dcrg', to: 'cl', label: 'コスト90', dash: true }] },
      { type: 'grid', groups: [{ title: 'カバーの決まり方', cols: 2, items: [
        { name: '選ばれるのはコストが最小のサイト', detail: 'HQ（40）が Regional（90）より小さいので、\nHQ の DC が Remote を受け持つ', icon: 'scale' },
        { name: '広告するだけで、DC は移らない', detail: 'WAN が切れれば Remote の利用者は DC に届かない\n拠点の中で使うには DC を置く必要がある', icon: 'triangle-alert' }] }] }
    ] },

  { id: '05-dns-ad-20', title: '一致するとは限らない3つの境界', message: 'DNS ゾーン、AD ドメイン、DNS 用 NC の境界は別で、委任してもドメインは自動では作られない',
    blocks: [{ type: 'topology', gap: 160, groups: [
      { id: 'gz', title: 'DNS ゾーン\n（名前解決を委任する境界）', icon: 'globe', nodes: [
        { id: 'z1', title: 'ad.example.com', detail: 'ゾーン', icon: 'globe' },
        { id: 'z2', title: 'sales.ad.example.com', detail: '別ゾーンとして委任', icon: 'globe' }] },
      { id: 'gd', title: 'AD ドメイン\n（アカウントとポリシーの境界）', icon: 'building-2', nodes: [
        { id: 'd1', title: 'ad.example.com', detail: 'ドメイン', icon: 'building-2' },
        { id: 'd2', title: 'sales', detail: 'DC を昇格するまで\nドメインはない', icon: 'building-2' }] },
      { id: 'gn', title: 'DNS 用 NC\n（ゾーンのオブジェクトを\n複製する境界）', icon: 'database', nodes: [
        { id: 'p1', title: 'DomainDnsZones', detail: 'ドメインの DNS サーバー\nに複製', icon: 'database' },
        { id: 'p2', title: 'ForestDnsZones', detail: 'フォレストの DNS サーバー\nに複製', icon: 'database' }] }
    ], links: [{ from: 'z1', to: 'd1', dash: true }, { from: 'z2', to: 'd2', label: 'ドメインは作られない', dash: true }] }] },

  { id: '05-dns-ad-22', title: '探索と利用で使うポート', message: 'DNS の53番だけでは足りず、DC の各ポートと、DC 間の RPC の範囲も要る',
    blocks: [{ type: 'topology', gap: 180, groups: [
      { id: 'gc', title: '探すクライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント', detail: 'DC を探して使う', icon: 'monitor' }] },
      { id: 'gm', title: '探索と接続の相手', icon: 'layers', nodes: [
        { id: 'dns', title: 'DNS サーバー', detail: 'UDP・TCP 53', icon: 'globe' },
        { id: 'dc', title: 'DC', detail: 'LDAP ping：UDP 389\nLDAP：TCP 389\nLDAPS：TCP 636\nGC：TCP 3268・3269\nKerberos：TCP・UDP 88', icon: S }] },
      { id: 'gp', title: 'DC 間', icon: 'share-2', nodes: [{ id: 'peer', title: 'ほかの DC', detail: '複製：TCP 135と\n動的 RPC の範囲', icon: S }] }
    ], links: [{ from: 'cl', to: 'dns', label: '1：名前解決' }, { from: 'cl', to: 'dc', label: '2：探索と接続' }, { from: 'dc', to: 'peer', label: '複製' }] }],
    footer: '53番だけでは足りない\nほかの通信が遮断されると、探索や利用が失敗する', footerStrong: true },

  { id: '05-dns-ad-05', title: 'AD 統合ゾーンのデータの入れ物', message: 'ゾーンは dnsZone、名前は dnsNode、レコードは dnsRecord 属性の値として AD DS に格納される',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'g1', title: 'dnsZone', icon: 'folder', nodes: [{ id: 'zone', title: 'dnsZone', detail: 'ゾーンを表す\nad.example.com' }] },
      { id: 'g2', title: 'dnsNode', icon: 'tag', nodes: [{ id: 'na', title: 'dnsNode', detail: 'dc01' }, { id: 'nb', title: 'dnsNode', detail: '_ldap._tcp.dc._msdcs' }] },
      { id: 'g3', title: 'dnsRecord の値', icon: 'list', nodes: [{ id: 'va', title: 'dnsRecord の値', detail: 'A\nAAAA' }, { id: 'vb', title: 'dnsRecord の値', detail: 'DC ごとの SRV\n（dc01・dc02・…）' }] },
      { id: 'g4', title: '値の数の上限', icon: 'gauge', nodes: [{ id: 'limit', title: '値の数の上限', detail: '非リンクの多値属性\n2022以前は約1,200\n2025で32KB ページを\n有効にすると約3,200', tone: 'warn' }] }
    ], links: [{ from: 'zone', to: 'na' }, { from: 'zone', to: 'nb' }, { from: 'na', to: 'va', dash: true }, { from: 'nb', to: 'vb', dash: true }, { from: 'vb', to: 'limit', dash: true }] }],
    footer: 'AD 統合ゾーンのデータは、アプリケーションパーティション（DomainDnsZones など）に格納される\nSRV の対象はホスト名：アドレスが変わってもホスト名が同じなら SRV は書き換えない。アドレスは dc01の A・AAAA で変える' },

  { id: '05-dns-ad-21', title: '短い名前を DNS 名に対応付ける順序', message: '5つの情報源を番号の順に調べ、どれでも成功しなかったときだけ NetBIOS 方式に進みうる',
    blocks: [
      { type: 'steps', numbered: true, steps: [
        { title: '以前の探索の\nキャッシュ' },
        { title: '現在のフォレストの\nすべてのドメイン' },
        { title: '信頼する側のフォレスト信頼・\n外部信頼の TLN' },
        { title: '管理者の定義と\n信頼先の対応（2025）' },
        { title: 'クライアントの\nサインインセッション' }] },
      { type: 'grid', groups: [{ title: 'どれかで成功したときと、どれでも成功しなかったとき', cols: 2, items: [
        { name: 'DNS 名に対応付けできた', detail: 'そのドメイン名で DNS 方式の探索へ進む\nWINS や mailslot は使わない\n短い名前を指定しても\nWINS が使われたとは限らない', icon: 'circle-check' },
        { name: 'どれでも対応付けられなかったときだけ、\nNetBIOS 方式に進みうる', detail: 'WINS や mailslot を使う旧来の方式で、\nWindows Server 2025では BlockNetBIOSDiscovery\n（既定は TRUE）などで止められる', icon: 'triangle-alert' }] }] }
    ] },

  { id: '05-dns-ad-17', title: 'サブネットを削除したときの変化', message: '削除すると約1分後にサイト名と CLOSE_SITE が消え、作り直すと十数秒で戻る',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g1', title: 'クライアントの変化', icon: 'monitor', nodes: [
        { id: 't1', title: '削除前', detail: '返る DC：DC01\nサイト名：あり\nCLOSE_SITE：あり', icon: 'circle-check', tone: 'ok' },
        { id: 't2', title: '約1分後', detail: '返る DC：DC01\nサイト名：なし\nCLOSE_SITE：なし', icon: 'clock' },
        { id: 't3', title: '数分後（例）', detail: '別サイト Osaka の\nDC03 が返った例', icon: 'clock' },
        { id: 't4', title: '作り直した後', detail: '十数秒で\nサイト名と\nCLOSE_SITE が戻る', icon: 'circle-check', tone: 'ok' }] },
      { id: 'g2', title: 'DC 側の記録', icon: S, nodes: [{ id: 'dcl', title: 'DC 側の記録', detail: 'サブネットがない間だけ\nnetlogon.log に NO_CLIENT_SITE の行\nSystem ログにイベント 5807', icon: 'file-text' }] }
    ], links: [
      { from: 't1', to: 't2', label: '削除' }, { from: 't2', to: 't3', label: '待つ' }, { from: 't3', to: 't4', label: '作り直す' },
      { from: 't2', to: 'dcl', dash: true }, { from: 't3', to: 'dcl', dash: true }] }],
    footer: '確かめた条件：自サイトのクライアントで nltest /dsgetdc と/dsgetsite を実行' },

  { id: '05-dns-ad-23', title: 'UDP 389だけを遮断したときの探索', message: 'ICMP も TCP 389も通るのに、LDAP ping が UDP なので、DC の探索だけが失敗する',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gc', title: 'クライアント\n（UDP 389の送信を遮断した状態）', icon: 'monitor', nodes: [
        { id: 'p1', title: 'Test-Connection', detail: 'ICMP を送る', icon: 'terminal' },
        { id: 'p2', title: 'Test-NetConnection', detail: '-Port 389で接続する', icon: 'terminal' },
        { id: 'p3', title: 'nltest /dsgetdc', detail: 'DC の探索（LDAP ping）', icon: 'terminal' },
        { id: 'rule', title: '送信規則', detail: 'UDP 389を遮断', icon: 'shield-ban', tone: 'ng' }] },
      { id: 'gd', title: '接続先の DC（dc01）', icon: S, nodes: [
        { id: 'r1', title: 'ICMP', detail: '応答あり', icon: 'circle-check', tone: 'ok' },
        { id: 'r2', title: 'TCP 389', detail: '接続できる', icon: 'circle-check', tone: 'ok' },
        { id: 'r3', title: 'UDP 389', detail: 'LDAP ping が届かない', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'p1', to: 'r1', label: 'ICMP' }, { from: 'p2', to: 'r2', label: 'TCP 389' }, { from: 'p3', to: 'rule' }, { from: 'rule', to: 'r3', label: '届かない', dash: true }] }],
    footer: 'nltest /dsgetdc は ERROR_NO_SUCH_DOMAIN（1355）で失敗する\nDNS の SRV は変えていない。ICMP も TCP 389も通るのに、DC の探索だけが失敗する', footerStrong: true },

  { id: '05-dns-ad-24', title: '障害の切り分けの8つの段階', message: '段階ごとに別に確かめる。名前、登録と複製、探索と利用、撤去と復元の4つに分かれる',
    blocks: [{ type: 'grid', groups: [
      { title: '名前と権威ゾーン（1・2）', cols: 2, rowHeight: 80, items: [
        { name: '1 ドメイン名', detail: '所有と衝突の防止', icon: 'tag' },
        { name: '2 権威ゾーン', detail: '委任と転送', icon: 'route' }] },
      { title: 'DC の登録とゾーンの複製（3・4）', cols: 2, rowHeight: 90, items: [
        { name: '3 レコードの登録', detail: 'DC が必要なレコードを\n登録できる', icon: 'server' },
        { name: '4 DNS 用 NC の収束', detail: 'ゾーンの複製が\nそろう', icon: 'refresh-cw' }] },
      { title: 'クライアントの探索と利用（5〜7）', cols: 3, rowHeight: 90, items: [
        { name: '5 クライアントの解決', detail: 'SRV とアドレスを\n引ける', icon: 'search' },
        { name: '6 LDAP ping', detail: '機能とサイトの\n応答が返る', icon: 'radar' },
        { name: '7 実際の利用', detail: 'LDAP・Kerberos・\nGPO が通る', icon: 'key-round' }] },
      { title: '撤去と復元（8）', cols: 1, rowHeight: 90, items: [
        { name: '8 撤去と復元', detail: '登録の寿命を\n管理する', icon: 'trash-2' }] }
    ] }],
    footer: 'どの段階で成功しても、ほかの段階が成功したことにはならない\n各段階に独立した証跡を残すと、DC の交換や名前空間の追加でも使い回せる', footerStrong: true }
];
