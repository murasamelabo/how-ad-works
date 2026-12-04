// 第35章 マネージド サービス アカウントの図（svgfig の型による定義）。中身は diagrams/src/35-managed-service-accounts.mjs と同じ。
export const figures = [
  { id: '35-managed-service-accounts-07', title: '従来のアカウントと管理されたアカウントの分担', message: '管理されたアカウントは、パスワードの生成と更新を Windows が受け持つ',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'old', title: '従来のドメイン ユーザー', icon: 'user', nodes: [
        { id: 'o1', title: 'パスワードを決める', detail: '管理者が設定する', icon: 'key-round' },
        { id: 'o2', title: '全ホストへ配る', detail: '設定した全ホストに入れる', icon: 'send' },
        { id: 'o3', title: '変更時に同期する', detail: '全ホストの値をそろえる', icon: 'refresh-cw' },
        { id: 'r1', title: '変えないとき', detail: '漏えいしたときの\n危険が増える', icon: 'triangle-alert', tone: 'warn' },
        { id: 'r2', title: '変えるとき', detail: '起動設定や keytab の\n不一致で障害が出る', icon: 'triangle-alert', tone: 'warn' }] },
      { id: 'win', title: 'Windows が受け持つ作業', icon: 'monitor', nodes: [
        { id: 'w1', title: 'パスワードの生成と更新', detail: 'Windows が引き受ける', icon: 'refresh-cw', tone: 'ok' },
        { id: 'w2', title: '使えるホストの認可', detail: '許可したホストだけが使える', icon: 'shield-check', tone: 'ok' }] },
      { id: 'adm', title: '管理者が引き続き決める作業', icon: 'user-cog', nodes: [
        { id: 'a1', title: 'リソースへの権限', detail: '対象リソースの ACL とログオン権利', icon: 'file-lock' },
        { id: 'a2', title: 'サービスの設定', detail: 'SPN とアプリケーションの対応', icon: 'settings' },
        { id: 'a3', title: 'ホストと利用者', detail: 'ホストの保護と、使える者の決定', icon: 'users' }] }
    ], links: [{ from: 'o1', to: 'o2' }, { from: 'o2', to: 'o3' }, { from: 'o1', to: 'w1', label: '任せる' }] }] },

  { id: '35-managed-service-accounts-01', title: 'gMSA のパスワードを DC が計算してホストへ渡す仕組み', message: 'KDS が管理パスワードを計算し、取得を許可されたホストにだけ返す',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'in', title: 'DC に保存された入力', icon: 'database', nodes: [
        { id: 'root', title: 'KDS ルート キー', detail: '構成パーティションに\n保存する\n全 DC へ複製される', icon: 'key-round' },
        { id: 'obj', title: 'gMSA オブジェクト', detail: 'SID と SPN\n取得を許可するホストの一覧', icon: 'user-cog' }] },
      { id: 'dc', title: 'ドメインコントローラー（DC）', icon: 'server', nodes: [
        { id: 'kds', title: 'KDS', detail: '管理パスワードを計算する\n1. ルート キーを使う\n2. gMSA の属性を読む\n3. 取得の許可を調べる\nKerberos の KDC とは\n別のサービス', icon: 'calculator' }] },
      { id: 'hosts', title: 'ホスト', icon: 'monitor', nodes: [
        { id: 'ok', title: '許可されたホスト', detail: 'ホストの ID で取得し\ngMSA でサービスを動かす', icon: 'monitor-check', tone: 'ok' },
        { id: 'ng', title: '許可されていないホスト', detail: '取得を要求しても\nパスワードは返らない', icon: 'monitor-x', tone: 'ng' }] }
    ], links: [{ from: 'root', to: 'kds', label: '鍵の材料' }, { from: 'obj', to: 'kds', label: '属性と許可' }, { from: 'ok', to: 'kds', label: '1 要求', dy: -24 }, { from: 'kds', to: 'ok', label: '2 パスワード', dy: 24 }, { from: 'ng', to: 'kds', label: '要求', dash: true }] }] },

  { id: '35-managed-service-accounts-15', title: '取得の許可が Install と Test の結果を分ける', message: '取得許可の一覧にないホストでは Install が失敗し、Test が False を返す',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'hs', title: 'ホスト', icon: 'monitor', nodes: [
        { id: 'h1', title: 'SRV01', detail: '許可の一覧にない', icon: 'monitor-x' },
        { id: 'h2', title: 'SRV01', detail: '許可の一覧にある', icon: 'monitor-check' }] },
      { id: 'dc', title: 'DC', icon: 'server', nodes: [
        { id: 'ev', title: '取得許可の評価', detail: 'ホストはコンピューター アカウントで\nDC に認証する\nDC は gMSA の取得許可に\nそのホストが入っているかを調べる\n許可がなければ、名前や SID を\n知っていても秘密は使えない', icon: 'scale' }] },
      { id: 'rs', title: '結果', icon: 'terminal', nodes: [
        { id: 'r1', title: '取得できない（画面35-8a）', detail: 'Install-ADServiceAccount：\nエラーで失敗する\nTest-ADServiceAccount：\nFalse を返して警告を出す', icon: 'circle-x', tone: 'ng' },
        { id: 'r2', title: '取得できる（画面35-8b）', detail: 'Install-ADServiceAccount：\n何も出力しない\nTest-ADServiceAccount：\nTrue を返す', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'h1', to: 'ev', label: '要求', dash: true, dy: -16 }, { from: 'h2', to: 'ev', label: '要求' }, { from: 'ev', to: 'r1', label: '一覧にない' }, { from: 'ev', to: 'r2', label: '一覧にある' }] }],
    footer: '許可先をグループにする場合：そのグループにメンバーを追加できる管理者が、gMSA の秘密を取得できるホストを増やせる\n許可ホストのグループの管理権限も、高感度として保護する' },

  { id: '35-managed-service-accounts-05', title: 'ルート キーを作ってから管理パスワードを計算できるまで', message: '問い合わせる DC によって、管理パスワードを計算できる時期が変わる',
    blocks: [
      { type: 'timeline', labelWidth: 220, phases: ['① 計算できるようになる前', '② 計算できるようになった後'], phaseLinks: ['時間の経過'], rows: [
        { title: '作成した DC', icon: 'server', spans: [
          { cols: 1, title: '有効時刻の前', detail: '取得に失敗しうる', tone: 'ng' },
          { cols: 1, title: '有効時刻の後', detail: '管理パスワードを計算できる', tone: 'ok' }] },
        { title: '別の DC', icon: 'server', spans: [
          { cols: 1, title: '有効時刻の前、または複製が届く前', detail: '取得に失敗しうる', tone: 'ng' },
          { cols: 1, title: '有効時刻と複製の後', detail: '計算できる', tone: 'ok' }] }
      ] },
      { type: 'grid', groups: [{ title: '待ち時間の考え方', cols: 2, rowHeight: 130, items: [
        { name: '-EffectiveImmediately で作ったとき', detail: '作成した DC ではすぐに使える\nほかの DC は複製が届くまで失敗しうる', icon: 'zap' },
        { name: '公式手順は作成後に最大 10時間待つ', detail: '固定で待てば全 DC の準備が済むとは言えない\n複製の状態と問い合わせ先の DC も調べる', icon: 'clock' }] }] }] },

  { id: '35-managed-service-accounts-16', title: 'gMSA を作ってサービスで使うまでの手順', message: 'gMSA を作り、ホストにインストールし、確かめてから、サービスに設定する',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '管理者が gMSA を作る', detail: 'New-ADServiceAccount\n指定するもの：DNS ホスト名、\n取得を許可するホストか\nグループ、必要なら SPN と\n更新間隔\n（更新間隔は作成時にしか\n決められない）' },
      { title: 'ホストにインストールする', detail: 'Install-ADServiceAccount\nホストが gMSA を使う資格を\n持つかを確かめ、gMSA を\nコンピューターにキャッシュする\n取得の許可を先に設定して\nいないと失敗する' },
      { title: '使えるか確かめる', detail: 'Test-ADServiceAccount\nそのホストから gMSA を\n使えるかを確かめる\n失敗の例は画面35-8a、\n成功の例は画面35-8b' },
      { title: 'サービスに設定する', detail: 'サービスやタスクの実行\nアカウントにドメイン名付きの\ngMSA 名$ を指定する\nパスワードは空のままにする\n起動の流れは2.4.3節' }] }] },

  { id: '35-managed-service-accounts-06', title: 'ホストがサービスを起動するまでの流れ', message: 'ホストが許可を得て管理パスワードを受け取り、gMSA の SID でサービスを動かしてリソースを使う',
    blocks: [{ type: 'lanes', lanes: [{ id: 'dc', title: 'DC', icon: 'server' }, { id: 'host', title: 'ホスト（サービスを動かす）', icon: 'monitor' }, { id: 'res', title: 'リソース', icon: 'folder-lock' }],
      rowHeight: 180,
      steps: [
        { id: 'd0', lane: 'dc', row: 0, title: '許可を調べて計算する', detail: '許可の一覧にあるときだけ\nKDS の鍵と gMSA の属性から\n計算して返す' },
        { id: 'h0', lane: 'host', row: 0, title: '管理パスワードを取得する', detail: 'コンピューター アカウントで認証\nLDAP で次の属性を読む\nmsDS-ManagedPassword' },
        { id: 'h1', lane: 'host', row: 1, title: 'ログオンの文脈を作る', detail: 'サービスログオンの権利と\n拒否権利、サービスの設定を評価' },
        { id: 'h2', lane: 'host', row: 2, title: 'gMSA の SID で起動する', detail: 'サービスがその主体の\n実行コンテキストで動く' },
        { id: 'r2', lane: 'res', row: 2, title: 'ACL で判定する', detail: 'トークンの SID と\nリソースの ACL を照らす' }],
      links: [
        { from: 'h0', to: 'd0', label: '認証', n: '1', dy: -46 }, { from: 'h0', to: 'd0', label: '要求', n: '2' }, { from: 'd0', to: 'h0', label: 'パスワード', n: '3', dy: 46 },
        { from: 'h0', to: 'h1', n: '4' }, { from: 'h1', to: 'h2', n: '5' }, { from: 'h2', to: 'r2', label: 'アクセス', n: '6' }] }] },

  { id: '35-managed-service-accounts-09', title: 'SPN の所有者で変わるチケットの復号', message: 'KDC は SPN の所有者の鍵でチケットを暗号化し、所有者が gMSA でないと復号に失敗しうる',
    blocks: [{ type: 'topology', gap: 45, groups: [
      { id: 'cl', title: 'クライアント', icon: 'monitor', nodes: [
        { id: 'cl', title: 'クライアント', detail: 'SPN を指定して\nチケットを要求する', icon: 'monitor' }] },
      { id: 'own', title: 'SPN の所有者', icon: 'user-cog', nodes: [
        { id: 'c10', title: 'gMSA', detail: 'SPN が gMSA に\n登録されている', icon: 'user-cog' },
        { id: 'c20', title: '旧アカウント', detail: 'SPN が旧アカウントに\n残っている', icon: 'user' },
        { id: 'c30', title: '複数のアカウント', detail: 'SPN が複数の\nアカウントに重複している', icon: 'users' }] },
      { id: 'key', title: 'チケットの鍵', icon: 'key-round', nodes: [
        { id: 'c11', title: 'gMSA の鍵で暗号化', icon: 'key-round' },
        { id: 'c21', title: '旧アカウントの鍵で\n暗号化', icon: 'key-round' },
        { id: 'c31', title: 'どの鍵を使うか\n定まらない', icon: 'help-circle' }] },
      { id: 'svc', title: 'サービス', icon: 'cog', nodes: [
        { id: 'c12', title: 'gMSA の鍵で\n復号できる', icon: 'circle-check', tone: 'ok' },
        { id: 'c22', title: 'gMSA の鍵しかなく\n復号できない\n場合がある', icon: 'circle-x', tone: 'ng' },
        { id: 'c32', title: '別の失敗になる', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'cl', to: 'c10' }, { from: 'cl', to: 'c20' }, { from: 'cl', to: 'c30' }, { from: 'c10', to: 'c11' }, { from: 'c11', to: 'c12' }, { from: 'c20', to: 'c21' }, { from: 'c21', to: 'c22' }, { from: 'c30', to: 'c31' }, { from: 'c31', to: 'c32' }] }] },

  { id: '35-managed-service-accounts-02', title: '旧サービス アカウントから dMSA への移行の段階', message: '移行は状態 0・1・2 と進み、SPN の移動と旧アカウントの無効化は完了のときに起きる',
    blocks: [{ type: 'timeline', labelWidth: 200, phases: ['① 開始前（状態 0）', '② 開始後（状態 1）', '③ 完了後（状態 2）'], phaseLinks: ['開始', '完了'], rows: [
      { title: '旧アカウント', icon: 'user', spans: [
        { cols: 1, title: '有効', detail: 'SPN あり' },
        { cols: 1, title: '有効のまま', detail: 'SPN も残る\ndMSA へリンク' },
        { cols: 1, title: '無効になる', detail: 'SPN は dMSA へ\nリンクは残る', tone: 'warn' }] },
      { title: 'dMSA', icon: 'user-cog', spans: [
        { cols: 1, title: '作成しただけ', detail: 'SPN なし\nリンクなし' },
        { cols: 1, title: '旧アカウントへリンクする', detail: 'SPN なし' },
        { cols: 1, title: '権限を引き継ぐ', detail: 'SPN・委任・\n認証ポリシーを引き継ぐ', tone: 'ok' }] },
      { title: 'ホスト', icon: 'monitor', spans: [
        { cols: 1, title: '旧アカウントで動く', detail: '使う全ホストを棚卸しする' },
        { cols: 1, title: '旧アカウントで動く', detail: '使ったホストが\n許可の一覧に入る' },
        { cols: 1, title: 'dMSA で認証する', detail: '設定は旧名のまま', tone: 'ok' }] }
    ] }],
    footer: '開始の間：許可の一覧への追加と複製を確かめる\n完了の前：全利用ホストの dMSA 対応を確かめる' },

  { id: '35-managed-service-accounts-14', title: '分断されたサイトで dMSA が使える条件', message: '書き込み可能 DC に届かなくても、条件 1 と 2 がそろえば運用時の認証はサポートされる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gl', title: '書き込み可能 DC のあるサイト', icon: 'server', nodes: [
        { id: 'wdc', title: '書き込み可能 DC', detail: 'セキュリティ記述子の\n問い合わせと変更を受ける\n移行の開始と完了の相手', icon: 'server' },
        { id: 'ng', title: 'アカウント移行の管理操作', detail: '開始と完了には、セキュリティ記述子の\n問い合わせと変更のために\n書き込み可能 DC へのアクセスが要る\n許可ホストの自動追加も同じなので\n届かないホストでは手動で加える', icon: 'shield-alert', tone: 'warn' }] },
      { id: 'gr', title: '書き込み可能 DC に届かないサイト', icon: 'server-off', nodes: [
        { id: 'app', title: 'アプリケーション サーバー', detail: 'コンピューター アカウントを\n手動で取得の許可に加えてある\n（条件 2）', icon: 'monitor' },
        { id: 'rodc', title: 'RODC', detail: 'dMSA をキャッシュしている\n（条件 1）', icon: 'server' },
        { id: 'ok', title: '運用時の認証（準備済みのアカウント）', detail: '次の2つを満たすとサポートされる\n1 dMSA が RODC にキャッシュされている\n2 そのサーバーのコンピューター アカウントを\nPrincipalsAllowedToRetrieveManagedPassword\nに手動で加えてある', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'wdc', to: 'rodc', label: '届かない', dash: true }, { from: 'app', to: 'rodc', label: '認証' }, { from: 'wdc', to: 'ng', dash: true }, { from: 'rodc', to: 'ok', dash: true }] }] },

  { id: '35-managed-service-accounts-12', title: '移行リンクを KDC が確かめる範囲と CVE-2025-53779', message: '修正前の KDC は dMSA 側だけを見たので、一方向のリンクでも権限を引き継いだ',
    blocks: [
      { type: 'topology', gap: 110, groups: [
        { id: 'ga', title: '正規の移行：両方向のリンク', icon: 'arrow-left-right', nodes: [
          { id: 'ad', title: 'dMSA', detail: 'msDS-ManagedAccountPrecededByLink が\n旧アカウントを指す', icon: 'user-cog' },
          { id: 'ao', title: '旧アカウント', detail: 'msDS-SupersededManagedAccountLink が\ndMSA を指す', icon: 'user' }] },
        { id: 'gb', title: '偽のリンク：一方向だけ', icon: 'arrow-right', nodes: [
          { id: 'bd', title: '作成した dMSA', detail: 'msDS-ManagedAccountPrecededByLink と\nmsDS-DelegatedMSAState（2）を書き込む', icon: 'user-cog' },
          { id: 'bo', title: '任意のアカウント', detail: 'Domain Admins を含む\ndMSA を指すリンクはない', icon: 'user' }] }
      ], links: [{ from: 'ad', to: 'ao', label: 'リンク', dx: -48 }, { from: 'ao', to: 'ad', label: 'リンク', dx: 48 }, { from: 'bd', to: 'bo', label: 'リンク' }] }],
    footer: '修正前の KDC：発見者の分析では、dMSA 側のリンクと状態 2 だけを見る\n修正後の KDC：移行元も dMSA を指しているかを発行時に確かめる' },

  { id: '35-managed-service-accounts-10', title: 'パスワードの更新前後でチケットを復号できる理由', message: '更新後は更新前の「現在」が「前」になるので、古いチケットも復号できる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'b', title: '更新の前', icon: 'clock', nodes: [
        { id: 'b1', title: 'DC が返すパスワード', detail: '現在：世代 1\n前：世代 0', icon: 'server' },
        { id: 'b2', title: '発行済みのチケット', detail: '世代 1 の鍵で\n暗号化されている', icon: 'ticket' }] },
      { id: 'a', title: '更新の後', icon: 'refresh-cw', nodes: [
        { id: 'a1', title: 'DC が返すパスワード', detail: '現在：世代 2\n前：世代 1', icon: 'server' },
        { id: 'a2', title: 'サービスの復号', detail: '世代 1 の鍵は「前」の\nパスワードなので復号できる', icon: 'lock-open', tone: 'ok' }] }
    ], links: [{ from: 'b1', to: 'a1', label: '更新' }, { from: 'b2', to: 'a2', label: '有効期間内' }, { from: 'a1', to: 'a2', label: '復号に使う', dash: true }] }],
    footer: '更新の間隔とチケットの寿命は別のタイマー：管理パスワードは数十日単位（既定は 30日）、    チケットは通常は時間単位', relabel: { '管理パスワードの更新': '更新' } },

  { id: '35-managed-service-accounts-08', title: '移行の進み具合を記録するイベントの場所', message: '移行の開始は DC に 3085、旧アカウントを使うホストには 307・308・309 が残る',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'dc', title: 'DC：Directory Service ログ', icon: 'server', nodes: [
        { id: 'dc0', title: '3085', detail: 'START-MIGRATION\n移行元と移行先、成否を記録', icon: 'file-text' },
        { id: 'dc1', title: '許可の一覧', detail: '取得を許可されたホストの\n一覧に加わる', icon: 'list-checks' },
        { id: 'dc2', title: 'KDC', detail: 'ホストが dMSA の鍵を\n取得する相手', icon: 'key-round' }] },
      { id: 'host', title: 'ホスト：Kerberos ログ', icon: 'monitor', nodes: [
        { id: 'h0', title: '307', detail: '旧アカウントの移行が\n始まっていると見つけた\nMigration Complete：false', icon: 'file-text' },
        { id: 'h1', title: '308', detail: '許可の一覧に\n自分を加えようとした', icon: 'file-text' },
        { id: 'h2', title: '307 と 309', detail: 'Migration Complete：true\nマシン アカウントで\ndMSA の鍵を取得', icon: 'file-text' }] }
    ], links: [{ from: 'dc0', to: 'h0', label: '開始の後', dash: true }, { from: 'h1', to: 'dc1', label: '追加' }, { from: 'h2', to: 'dc2', label: '鍵の取得' }, { from: 'h0', to: 'h1' }, { from: 'h1', to: 'h2' }] }] },

  { id: '35-managed-service-accounts-03', title: 'gMSA を使うサービスで分けて調べる3つの判断', message: '取得・起動・リソースへのアクセスは別々に判断され、1つが成功しても残りは決まらない',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'gd', title: 'DC', icon: 'server', nodes: [
        { id: 'ad', title: 'KDS', detail: '管理パスワードを計算する', icon: 'calculator' },
        { id: 'qd', title: '取得を許可しているか', detail: 'コンピューター アカウントが\n許可の一覧にあるか', icon: 'circle-help' },
        { id: 'wd', title: 'うまくいかないとき', detail: '許可の一覧、KDS ルート キー\n複製、問い合わせ先の DC', icon: 'search', tone: 'warn' }] },
      { id: 'gh', title: 'サービスを動かすホスト', icon: 'monitor', nodes: [
        { id: 'ah', title: 'サービス', detail: 'gMSA で動く', icon: 'cog' },
        { id: 'qh', title: '起動できるか', detail: 'サービスログオンの権利と\nサービスの設定は満たすか', icon: 'circle-help' },
        { id: 'wh', title: 'うまくいかないとき', detail: 'ログオン権利、拒否権利\n製品の設定', icon: 'search', tone: 'warn' }] },
      { id: 'gr', title: '接続先のリソースサーバー', icon: 'folder-lock', nodes: [
        { id: 'ar', title: 'リソース', detail: 'ファイル共有など', icon: 'folder-lock' },
        { id: 'qr', title: 'アクセスを許すか', detail: 'リソースの ACL が gMSA の\nSID を許可しているか', icon: 'circle-help' },
        { id: 'wr', title: 'うまくいかないとき', detail: 'リソースの ACL\ngMSA の SID の許可', icon: 'search', tone: 'warn' }] }
    ], links: [{ from: 'ah', to: 'ad', label: '取得' }, { from: 'ah', to: 'ar', label: '接続' }] }],
    footer: '1つの成功で残り2つは決まらない：DC、ホスト、リソースサーバーのどこを調べるかを分ける', footerStrong: true }
];
