// 第69章 性能とリソース消費の図（svgfig の型による定義）。中身は diagrams/src/69-performance-resource-consumption.mjs と同じ。
export const figures = [
  { id: '69-performance-resource-consumption-01', title: 'lsass.exe 内部の ATQ スレッドと ESE キャッシュの処理経路', message: 'LDAP の要求は ATQ、DSA を経て ESE のキャッシュかディスクへ届き、認証も同じ lsass.exe で動く',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gq', title: '要求', icon: 'monitor', nodes: [
        { id: 'ldap', title: 'LDAP・LDAPS', detail: '検索と更新の要求', icon: 'search' },
        { id: 'auth', title: 'Kerberos・NTLM', detail: '認証の要求', icon: 'key-round' }] },
      { id: 'gp', title: 'lsass.exe：CPU の時間・スレッド・\nESE のキャッシュを共有', icon: 'cpu', nodes: [
        { id: 'atq', title: 'ATQ スレッド', detail: 'MaxPoolThreads\n同時処理の上限', icon: 'layers' },
        { id: 'dsa', title: 'DSA', detail: '検索条件と\nアクセス権を評価', icon: 'filter' },
        { id: 'cache', title: 'ESE キャッシュ', detail: 'メモリー上のDBページ\nページがあればディスクから読まない', icon: 'memory-stick' },
        { id: 'kdc', title: 'KDC・Netlogon', detail: 'チケットの発行\nNTLMの検証', icon: 'shield-check' }] },
      { id: 'gd', title: 'ドメイン コントローラーのストレージ', icon: 'hard-drive', nodes: [
        { id: 'disk', title: 'ntds.dit とログ', detail: 'キャッシュにないページを読む\n変更はログに順次書き込む', icon: 'hard-drive' }] }
    ], links: [{ from: 'ldap', to: 'atq', label: '受付' }, { from: 'auth', to: 'kdc', label: '認証' }, { from: 'atq', to: 'dsa', label: '割当て' }, { from: 'dsa', to: 'cache', label: 'ページ参照' }, { from: 'kdc', to: 'cache', label: '参照' }, { from: 'cache', to: 'disk', label: '読み書き' }] }] },

  { id: '69-performance-resource-consumption-05', title: '重い検索が ATQ のスレッドを占める様子', message: '重い検索がスレッドを占める間、軽い検索は待ち行列で待ち、カウンターが上限へ張り付く',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gs', title: '届く検索', icon: 'search', nodes: [
        { id: 'h1', title: '重い検索', detail: '数百ミリ秒から数秒かかる' },
        { id: 'h2', title: '重い検索', detail: '数百ミリ秒から数秒かかる' },
        { id: 'h3', title: '重い検索', detail: '数百ミリ秒から数秒かかる' },
        { id: 'l1', title: '軽い検索', detail: '後から届く\n短い時間で終わる', tone: 'ok' }] },
      { id: 'pool', title: 'ATQ のスレッド\n（既定は1プロセッサに4）', icon: 'layers', nodes: [
        { id: 't1', title: 'スレッド', detail: '重い検索を処理中' },
        { id: 't2', title: 'スレッド', detail: '重い検索を処理中' },
        { id: 't3', title: 'スレッド', detail: '重い検索を処理中' },
        { id: 'q1', title: '待ち行列', detail: '軽い検索は、スレッドが\n空くまで順番を待つ', tone: 'warn' }] },
      { id: 'gc', title: '上限付近に張り付く、または\n伸びるカウンター', icon: 'activity', nodes: [
        { id: 'c1', title: 'ATQ Threads LDAP', detail: '上限付近に張り付き\n下がらない', tone: 'ng' },
        { id: 'c2', title: 'ATQ Estimated\nQueue Delay', detail: 'スレッドに割り当てられる\nまでの待ちが伸びる', tone: 'ng' }] }
    ], links: [{ from: 'h1', to: 't1' }, { from: 'h2', to: 't2' }, { from: 'h3', to: 't3' }, { from: 'l1', to: 'q1', label: '届く' }, { from: 'q1', to: 't3', label: '空きを待つ', dash: true }, { from: 't1', to: 'c1', label: '計測', dash: true }, { from: 'q1', to: 'c2', label: '計測', dash: true }] }] },

  { id: '69-performance-resource-consumption-06', title: 'LDAP の管理制限が効く場所', message: '制限は検索の各段階にかかるが、DC が調べる件数を減らすものはない',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gc', title: '送り元', icon: 'monitor', nodes: [{ id: 'cl', title: 'LDAP クライアント', detail: '検索を送る', icon: 'search' }] },
      { id: 'tm', title: 'MaxQueryDuration：\n1回の検索の時間の上限（既定120秒）', icon: 'timer', nodes: [
        { id: 's1', title: 'DC が調べる', detail: '条件に合うかを\nオブジェクトごとに評価' },
        { id: 's2', title: '一時表', detail: '検索の途中の\n結果を入れる' },
        { id: 's3', title: '結果を返す', detail: '条件に合った\nオブジェクトを返す' }] },
      { id: 'gm', title: '各段階の制限', icon: 'gauge', nodes: [
        { id: 'm1', title: '調べる件数', detail: 'どの制限も、走査を\n減らす仕組みではない', tone: 'warn' },
        { id: 'm2', title: 'MaxTempTableSize', detail: '既定10,000レコード\n超えると、全オブジェクトを\n調べる処理に切り替わる' },
        { id: 'm3', title: 'MaxPageSize', detail: '既定1,000\n1回の検索結果で返す\nオブジェクト数の上限' }] }
    ], links: [{ from: 'cl', to: 's1', label: '検索' }, { from: 's1', to: 's2' }, { from: 's2', to: 's3' }, { from: 's1', to: 'm1', dash: true }, { from: 's2', to: 'm2', dash: true }, { from: 's3', to: 'm3', dash: true }] }],
    footer: '調べる件数を減らす方法：検索フィルターとインデックスの設計で、DC が調べるオブジェクトを減らす', footerStrong: true },

  { id: '69-performance-resource-consumption-07', title: 'ESE のキャッシュに収まる場合と収まらない場合', message: 'ページがメモリーに収まればディスクを待たず、収まらなければ読み取りを待って全体が遅くなる',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'ok', title: 'データがメモリーに収まる', icon: 'circle-check', nodes: [
        { id: 'ok_c', title: 'ESE キャッシュ', detail: 'よく使うページを\n保持している', icon: 'memory-stick', tone: 'ok' },
        { id: 'ok_d', title: 'ntds.dit', detail: '読み取りは\nほとんどない', icon: 'hard-drive' },
        { id: 'ok_k', title: 'Database Cache % Hit', detail: '高い値を保つ（見るカウンター）', tone: 'ok' },
        { id: 'ok_r', title: 'ディスクを待たない', detail: '広い範囲を調べる検索が来ても\nメモリー上のページを調べるだけで済む\nCPU使用率は上がるが、ディスクを待たない', tone: 'ok' }] },
      { id: 'ng', title: 'データがメモリーに収まらない', icon: 'circle-alert', nodes: [
        { id: 'ng_c', title: 'ESE キャッシュ', detail: '古いページが\n追い出される', icon: 'memory-stick', tone: 'ng' },
        { id: 'ng_d', title: 'ntds.dit', detail: '読み取りが増える', icon: 'hard-drive' },
        { id: 'ng_k', title: 'I/O Database Reads/sec', detail: '急に増える（見るカウンター）', tone: 'ng' },
        { id: 'ng_r2', title: 'ディスクの読み取りを待つ', detail: 'スレッドは読み取りが終わるまで待つ\nCPU使用率は低く見えても、DC全体の応答が遅くなる\nAvg Disk sec/Readが10〜15ミリ秒を超えたら\nストレージの性能を疑う', tone: 'ng' }] }
    ], links: [{ from: 'ng_c', to: 'ng_d', label: '読み取り' }, { from: 'ok_k', to: 'ok_r' }, { from: 'ng_k', to: 'ng_r2' }] }] },

  { id: '69-performance-resource-consumption-02', title: '検索、認証、接続の確立で負荷が生じる場所と観測の方法', message: '負荷は検索、NTLM の認証、検索ごとの TLS 接続で別々に生じ、観測と対処の方法も違う',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'gh', title: '負荷の大きい形', icon: 'flame', nodes: [
        { id: 's_h', title: '検索：絞れない検索', detail: 'DCが調べるオブジェクトが多い\nインデックスが使えず1件ずつ調べる\n（2.3節、4.6節）', tone: 'ng' },
        { id: 'a_h', title: '認証：NTLM の認証', detail: '業務サーバーからDCへの問い合わせ\n接続ごとに業務サーバーがDCへ検証を依頼する\n（2.4節）', tone: 'ng' },
        { id: 'c_h', title: '接続の確立：毎回の LDAPS 接続', detail: 'DCが処理するTLSのハンドシェイク\n検索のたびにTLSのハンドシェイクが起きる\n（2.5節）', tone: 'ng' }] },
      { id: 'go', title: '観測する方法', icon: 'activity', nodes: [
        { id: 's_o', title: 'イベント 1644', detail: '調べた件数と返した件数\n使ったインデックス' },
        { id: 'a_o', title: 'Netlogon のカウンター', detail: 'Semaphore Waiters\nHolders、Timeouts' },
        { id: 'c_o', title: 'CPU と所要時間', detail: '検索が速くてもCPUを使う（2.5節）' }] },
      { id: 'gf', title: '負荷を減らす方法', icon: 'circle-check', nodes: [
        { id: 's_f', title: '見直し', detail: '条件を直す\nインデックスを加える', tone: 'ok' },
        { id: 'a_f', title: 'Kerberos で認証', detail: '業務サーバーが\nチケットを自分で検証', tone: 'ok' },
        { id: 'c_f', title: '接続を使い回す', detail: '1本の接続で\n複数の検索を送る', tone: 'ok' }] }
    ], links: [{ from: 's_h', to: 's_o', label: '観測' }, { from: 's_o', to: 's_f', label: '対処' }, { from: 'a_h', to: 'a_o', label: '観測' }, { from: 'a_o', to: 'a_f', label: '対処' }, { from: 'c_h', to: 'c_o', label: '観測' }, { from: 'c_o', to: 'c_f', label: '対処' }] }] },

  { id: '69-performance-resource-consumption-08', title: 'インデックスが効かない検索の 4つの型', message: 'インデックスが効かず多くのオブジェクトを調べる検索の型は 4つある',
    blocks: [{ type: 'grid', groups: [{ title: '検索フィルターの例と起きること', cols: 2, rowHeight: 130, items: [
      { name: 'インデックスのない属性', detail: '(employeeNumber=12345)\n既定ではインデックスがない\n10万件のドメインなら毎回10万件近いオブジェクトを調べる', icon: 'search-x' },
      { name: '中間一致と後方一致', detail: '(description=*VIP*)\n先頭が*だと、インデックスで範囲を絞れない\nタプル インデックスなら速くなる', icon: 'asterisk' },
      { name: '否定と広いOR', detail: '(!(attribute=*))\nインデックスのない条件を含むOR\n範囲内をすべて調べる。ANDで絞りの強い条件を足す', icon: 'split' },
      { name: '入れ子グループをたどる検索', detail: '(memberOf:1.2.840.113556.1.4.1941:=…)\nDCがリンクを順にたどる。CPUを多く使う\nアプリ側で結果をキャッシュする', icon: 'folder-tree' }] }] }],
    footer: '対処の順序：まず検索の書き方を見直し、解決しないときにインデックスを加える。\nインデックスは、データベースを大きくし、書き込みを遅くする', footerStrong: true },

  { id: '69-performance-resource-consumption-09', title: 'Kerberos と NTLM のパススルー認証の通信の違い', message: 'Kerberos は DC へ問い合わせず検証でき、NTLM は接続のたびに業務サーバーが DC へ依頼する',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'kb', title: 'Kerberos 認証', icon: 'ticket', nodes: [
        { id: 'k_s', title: '業務サーバー', icon: 'server' },
        { id: 'k_c', title: 'クライアント', icon: 'monitor' },
        { id: 'k_d', title: 'DC', detail: '初回にTGT（AS交換）とサービス\nチケット（TGS交換）を渡す\nチケットの有効期間（既定10時間）内は\n再接続でもDCへ問い合わせない', icon: 'server', tone: 'ok' }] },
      { id: 'nt', title: 'NTLM 認証（ドメインアカウント）', icon: 'key-round', nodes: [
        { id: 'n_c', title: 'クライアント', icon: 'monitor' },
        { id: 'n_s', title: '業務サーバー', icon: 'server' },
        { id: 'n_d', title: 'DC', detail: '新規認証のたびに、業務サーバーが\nNetlogonのセキュア チャネルで\nパススルー検証をDCへ依頼する\n同時に処理できる数は\nMaxConcurrentApiで制限される', icon: 'server', tone: 'ng' }] }
    ], links: [{ from: 'k_c', to: 'k_s', label: 'チケットを提示' }, { from: 'k_c', to: 'k_d', label: 'チケットを取得（初回）', bi: true }, { from: 'n_c', to: 'n_s', label: '認証要求' }, { from: 'n_s', to: 'n_d', label: '検証を依頼（接続のたび）', bi: true }] }] },

  { id: '69-performance-resource-consumption-10', title: 'Netlogon のセマフォの詰まりの見分け方', message: 'Holders も Waiters も高ければこのサーバー、Holders が上限より小さければ問い合わせ先の DC が詰まっている',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'ga', title: '認証の発生', icon: 'key-round', nodes: [{ id: 'au', title: 'NTLM の認証', detail: '接続のたびに発生', icon: 'key-round' }] },
      { id: 'srv', title: '業務サーバー：Netlogon のセマフォ', icon: 'server', nodes: [
        { id: 'wt', title: '待っている認証', detail: 'Semaphore Waiters\n空きを待つ数' },
        { id: 'ho', title: '問い合わせ中', detail: 'Semaphore Holders\n上限はMaxConcurrentApi（既定10）' }] },
      { id: 'gd', title: '問い合わせ先', icon: 'server', nodes: [{ id: 'dc', title: 'DC', detail: '信頼先のDCを含む', icon: 'server' }] }
    ], links: [{ from: 'au', to: 'wt' }, { from: 'wt', to: 'ho', label: '取得' }, { from: 'ho', to: 'dc', label: '依頼' }] },
    { type: 'verdicts', head: ['カウンターの状態', '詰まっている場所'], rows: [
      { cause: 'Holdersが上限のMaxConcurrentApiに達し、Waitersが0より大きい', detail: '状態が続いている', icon: 'gauge', ok: false, verdict: 'このサーバーのセマフォが詰まっている', vdetail: '新しい認証は、セマフォが空くまで待たされる' },
      { cause: 'Waitersが0より大きい状態が続くのにHoldersが上限より小さい', detail: 'このサーバーのセマフォには空きがある', icon: 'gauge', ok: false, verdict: '詰まりは問い合わせ先のDCにある', vdetail: 'DCのカウンターを続けて調べる' }] }],
    footer: '対処の方向：問い合わせの時間を短くして数を減らす、または上限を引き上げる（変更後は Netlogon の再起動が必要）', footerStrong: true },

  { id: '69-performance-resource-consumption-03', title: 'LDAPS の検索100回の所要時間：毎回接続する場合と使い回す場合（実測）', message: '同じ検索100回の合計は、毎回接続で1,780ミリ秒、使い回しで117ミリ秒。約15倍の差',
    blocks: [{ type: 'timeline', min: 0, max: 2000, ticks: [[0, '0'], [500, '500'], [1000, '1,000'], [1500, '1,500'], [2000, '2,000ミリ秒']], scaleNote: '横軸は100回の検索の合計の時間（ミリ秒）。画面69-7の1回の測定の値で、環境によって変わる',
      rows: [
        { title: 'A：毎回接続する', note: '検索のたびに接続を作り\n1回送ったら破棄する\n（100回繰り返す）', icon: 'repeat', points: [{ at: 1780, title: '合計 1,780ミリ秒', detail: '1回あたり約18ミリ秒\n毎回、接続、TLS、バインドを行い、\n検索を1回送ったら接続を破棄する\n（Bの約15倍の時間）', tone: 'ng' }] },
        { title: 'B：使い回す', note: '1本の接続を使い回す\n接続は1回、検索を100回', icon: 'plug', points: [{ at: 117, title: '合計 117ミリ秒', detail: '1回あたり約1ミリ秒\n接続、TLS、バインドは最初に1回だけ\n同じ接続で続けて送る', tone: 'ok' }] }] }],
    footer: '測定の条件（画面69-7）：DC の636番（LDAPS）へ接続し、Negotiate でバインドする。\nsAMAccountName の完全一致で1件を返す。参照は追わない。A と B を1回ずつ実行し、100回の合計の時間を測った' },

  { id: '69-performance-resource-consumption-11', title: 'グループ ポリシー、トークン、複製の負荷', message: 'グループ ポリシー、トークン、複製の3つの負荷が、原因から症状まで上から下へ進む',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gw', title: 'グループ ポリシー', icon: 'file-text', nodes: [
        { id: 'w0', title: 'WMI フィルター', detail: 'Win32_Productを\n参照するクエリ' },
        { id: 'w1', title: 'クライアントの処理', detail: '全製品を列挙し\n整合性まで確認する' },
        { id: 'w2', title: '起動とログオンの遅れ', detail: 'Applicationログに\n製品ごとのイベント1035', tone: 'ng' }] },
      { id: 'gt', title: 'トークン', icon: 'ticket', nodes: [
        { id: 't0', title: '所属するグループ', detail: '直接も入れ子も\n数百を超える' },
        { id: 't1', title: 'PAC とトークン', detail: '大きくなり、GCへの\n問い合わせも増える' },
        { id: 't2', title: 'MaxTokenSize に近づく', detail: 'アクセス チェックの\n負荷も増える', tone: 'ng' }] },
      { id: 'gr', title: '複製', icon: 'refresh-cw', nodes: [
        { id: 'r0', title: '非リンク属性の更新', detail: '大きなバイナリ属性や\n多値属性を頻繁に書く' },
        { id: 'r1', title: '複製', detail: '変更のたびに、\n属性の値全体を複製する' },
        { id: 'r2', title: '複製の負荷', detail: '通信量と、各DCでの\n適用の負荷が増える', tone: 'ng' }] }
    ], links: [{ from: 'w0', to: 'w1' }, { from: 'w1', to: 'w2' }, { from: 't0', to: 't1' }, { from: 't1', to: 't2' }, { from: 'r0', to: 'r1' }, { from: 'r1', to: 'r2' }] }],
    footer: '上から下へ：原因 → 起きる処理 → 見える症状' },

  { id: '69-performance-resource-consumption-14', title: 'NUMA とプロセッサ グループへの対応の違い', message: 'Windows Server 2025 より前はグループ0だけを使い、2025は全グループで64コアを超えて広げられる',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'old', title: 'Windows Server 2025 より前', icon: 'cpu', nodes: [
        { id: 'old_0', title: 'グループ0', detail: 'lsass.exeが使う', icon: 'cpu' },
        { id: 'old_l', title: 'lsass.exe', icon: 'shield' },
        { id: 'old_1', title: 'グループ1以降', detail: '64を超える分の\n論理プロセッサ', icon: 'cpu' },
        { id: 'old_r', title: 'CPU を足しても増えない場合がある', detail: 'lsass.exeが使えるのはグループ0のCPUだけ', tone: 'ng' }] },
      { id: 'new', title: 'Windows Server 2025', icon: 'cpu', nodes: [
        { id: 'new_0', title: 'グループ0', detail: 'lsass.exeが使う', icon: 'cpu' },
        { id: 'new_l', title: 'lsass.exe', icon: 'shield' },
        { id: 'new_1', title: 'グループ1以降', detail: '64を超える分の\n論理プロセッサ', icon: 'cpu' },
        { id: 'new_r', title: '64コアを超えて処理を広げられる', detail: 'NUMA対応のハードウェアで全グループを使う', tone: 'ok' }] }
    ], links: [{ from: 'old_l', to: 'old_0', label: '使う' }, { from: 'old_l', to: 'old_1', label: '使わない', dash: true }, { from: 'new_l', to: 'new_0', label: '使う' }, { from: 'new_l', to: 'new_1', label: '使う' }] }] },

  { id: '69-performance-resource-consumption-04', title: 'LDAP 検索が調べた数と返した数を比べる', message: '返した件数が同じでも、DC が調べた件数が違えば負荷は変わる',
    blocks: [{ type: 'chains', rowHeight: 120, left: { title: '絞れる場合', icon: 'search-check' }, right: { title: '調べた件数と返した件数', detail: '調べる件数を減らせる', tone: 'ok' }, rows: [
        { items: [{ title: 'LDAP 検索', detail: '起点、フィルター、範囲' }, { title: 'DC が候補を絞る', detail: '調べる件数を減らせる', icon: 'filter' }], links: ['インデックスを使用'] }] },
      { type: 'chains', rowHeight: 120, left: { title: '広く調べる場合', icon: 'search-x' }, right: { title: '調べた件数と返した件数', detail: '返す数より多く調べうる', tone: 'ng' }, rows: [
        { tone: 'ng', items: [{ title: 'LDAP 検索', detail: '属性条件で絞りにくい' }, { title: 'DC が広く調べる', detail: '返す数より多く調べうる', icon: 'scan-search' }], links: ['走査が必要'] }] }],
    footer: '返した件数だけでは DC の負荷は分からない。\nイベント 1644 の調べた件数・ページ参照・検索時間と、CPU／ディスク I/O カウンターを合わせて判断する', footerStrong: true },

  { id: '69-performance-resource-consumption-15', title: '検索 1件の費用と DC 全体の負荷', message: '利用者の待ち時間、検索 1件の記録、DC の区間の負荷は、別の量を測っている',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'ga', title: '左：利用者の側', icon: 'monitor', nodes: [
        { id: 'client', title: 'アプリケーション', icon: 'monitor' },
        { id: 'client_time', title: '利用者が待った時間', detail: '接続、TLS、バインド、\n結果の受信を含む時間' }] },
      { id: 'gr', title: '中央：検索 1件の記録', icon: 'server', nodes: [
        { id: 'request', title: '応答した DC', icon: 'server' },
        { id: 'search_cost', title: '検索 1件の作業', detail: '調べた件数と返した件数、\nインデックス、ページ参照、\n検索時間' }] },
      { id: 'gi', title: '右：同じ時間帯の負荷', icon: 'clock', nodes: [
        { id: 'interval', title: '同じ DC の観測区間', icon: 'clock' },
        { id: 'dc_load', title: '区間内の DC の負荷', detail: '検索と認証の件数／秒\nCPU、待ち行列、I/O' }] }
    ], links: [{ from: 'client', to: 'request', label: '時刻と要求', dash: true }, { from: 'request', to: 'interval', label: '時刻と DC', dash: true }] }],
    footer: '3つの記録は同じ量を測っていない。点線は記録を照合する鍵で、通信や因果を表さない。\n1件の検索が重いのか、要求の回数が増えたのか、接続で待ったのかを分ける', footerStrong: true },

  { id: '69-performance-resource-consumption-13', title: 'Active Directory Diagnostics のレポートで見る場所', message: 'レポートの4つの節ごとに、表に並ぶものと、そこからわかることを左から右へ並べた',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'h1', title: 'レポートの節', icon: 'file-text', nodes: [
        { id: 's0', title: 'Diagnostic Results' }, { id: 's1', title: 'Active Directory' }, { id: 's2', title: 'CPU' }, { id: 's3', title: 'Network' }] },
      { id: 'h2', title: '表に並ぶもの', icon: 'table', nodes: [
        { id: 'm0', title: '8つの大きな分類', detail: '警告と Resource Overview' },
        { id: 'm1', title: 'Search', detail: '検索ごとのClient、Filter、Index' },
        { id: 'm2', title: 'Process', detail: 'CPUを使った上位のプロセス\nLdapRequestなど処理ごとの件数' },
        { id: 'm3', title: 'TCP', detail: 'DCと通信したリモートのマシン\nポート、要求の数' }] },
      { id: 'h3', title: 'わかること', icon: 'lightbulb', nodes: [
        { id: 'r0', title: '調べる場所の手がかり', detail: '性能の問題の候補と所見' },
        { id: 'r1', title: '重い検索の特定', detail: 'どのLDAP検索が性能に影響するか', tone: 'ok' },
        { id: 'r2', title: 'lsass.exe の占める割合', detail: '上位に入るかを見る' },
        { id: 'r3', title: '重い検索の送り主', detail: 'IPアドレスでクライアントを特定', tone: 'ok' }] }
    ], links: [{ from: 's0', to: 'm0' }, { from: 'm0', to: 'r0' }, { from: 's1', to: 'm1' }, { from: 'm1', to: 'r1' }, { from: 's2', to: 'm2' }, { from: 'm2', to: 'r2' }, { from: 's3', to: 'm3' }, { from: 'm3', to: 'r3' }] }],
    footer: '重い検索の特定には、Active Directory と Network の節を使う', footerStrong: true }
];
