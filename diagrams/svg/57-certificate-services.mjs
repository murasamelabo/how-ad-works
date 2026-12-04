// 第57章 証明書サービスの図（svgfig の型による定義）。中身は diagrams/src/57-certificate-services.mjs と同じ。
export const figures = [
  { id: '57-certificate-services-09', title: '証明書による認証が成り立つ5つの判断', message: '5つの判断は主体がそれぞれ別で、1つでも欠けると目的の認証は成立しない',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ga', title: '5つの判断', icon: 'list-checks', nodes: [
        { id: 'p', title: '発行ポリシー', detail: '発行してよいか判断するのはCA', icon: 'file-check' },
        { id: 't', title: '信頼ストア', detail: 'Rootを信頼するか判断するのは検証する側', icon: 'shield-check' },
        { id: 'r', title: '失効情報', detail: '失効していないか\n公開はCA、取得は検証する側', icon: 'ban' },
        { id: 'k', title: 'アカウント対応付け', detail: 'どのアカウントか判断するのはKDC', icon: 'user-check' },
        { id: 'a', title: 'アクセス制御', detail: '操作を許すか判断するのはアプリ', icon: 'lock' }] },
      { id: 'gr', title: '結果', icon: 'flag', nodes: [
        { id: 'ok', title: '目的の認証が成立する', detail: '5つの判断がすべてそろったときだけ\n成立する。1つでも欠けると、\nその段階で止まる', tone: 'ok' }] }
    ], links: [{ from: 'p', to: 'ok' }, { from: 't', to: 'ok' }, { from: 'r', to: 'ok' }, { from: 'k', to: 'ok' }, { from: 'a', to: 'ok' }] }],
    footer: 'CA が発行したという事実と、利用側が受け入れるという判断は別', footerStrong: true },

  { id: '57-certificate-services-04', title: 'CA、申請者、検証する側、失効情報の公開先の関係', message: '検証する側は CA に問い合わせず、証明書の URL の公開先か OCSP の応答者から取得する',
    blocks: [{ type: 'topology', gap: 270, groups: [
      { id: 'gv', title: '申請者と検証する側', icon: 'users', nodes: [
        { id: 'req', title: '申請者', detail: '秘密鍵を持つ', icon: 'user' },
        { id: 'ver', title: '検証する側', detail: '署名と失効を確かめる', icon: 'search' }] },
      { id: 'gc', title: 'CA（認証局）と公開先\n（証明書に書かれた URL から取得される）', icon: 'badge-check', nodes: [
        { id: 'issue', title: '証明書の発行と失効', detail: '申請に署名して発行し\n失効をCRLに載せる' },
        { id: 'files', title: 'CA 証明書と CRL', detail: 'CAが置き、AIAとCDPのURLで公開される' },
        { id: 'ocsp', title: 'OCSP の応答者', detail: '証明書ごとの状態を\n署名して答える' }] }
    ], links: [{ from: 'req', to: 'issue', label: '申請して受け取る', n: 1, bi: true }, { from: 'req', to: 'ver', label: '証明書を提示', n: 2 },
      { from: 'ver', to: 'files', label: 'CA証明書とCRLを取得', n: 3 }, { from: 'ver', to: 'ocsp', label: 'OCSP', n: 3, bi: true },
      { from: 'ocsp', to: 'files', label: 'CRLを取り込む' }, { from: 'issue', to: 'files' }] }],
    footer: '検証する側は CA 本体へ直接問い合わせない', footerStrong: true },

  { id: '57-certificate-services-11', title: '発行に必要な3つの独立した ACL 条件', message: '3つの ACL 条件が別々に必要で、1つの許可で他の条件を代替できない',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'g1', title: 'CA', icon: 'badge-check', nodes: [
        { id: 'cacl', title: 'CA 自身のセキュリティ ACL', detail: '呼び出し元：Request Certificates' },
        { id: 'acct', title: 'CA のコンピューターアカウント', detail: 'テンプレートを読む主体' }] },
      { id: 'g2', title: '申請者と、AD DS のテンプレート', icon: 'user', nodes: [
        { id: 'req', title: '申請者', detail: '呼び出し元でもある' },
        { id: 'tpl', title: '証明書テンプレート', detail: 'AD DSのオブジェクトで、ACLに次の許可を持つ\n申請者：ReadとEnroll（自動登録はAutoenrollも）\nCAのコンピューターアカウント：Read' }] }
    ], links: [{ from: 'req', to: 'tpl', label: 'Read・Enroll', n: 1 }, { from: 'acct', to: 'tpl', label: 'Read', n: 2 }, { from: 'req', to: 'cacl', label: 'Request Certificates', n: 3 }] }] },

  { id: '57-certificate-services-10', title: '本人申請の流れ：クライアントと CA の分担', message: 'クライアントが申請を送り、CA が権限とテンプレートを検査して署名する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'lad', title: 'AD DS', icon: 'database' }, { id: 'lc', title: 'クライアント', icon: 'monitor' }, { id: 'lca', title: 'CA', icon: 'badge-check' }],
      steps: [
        { id: 'a0', lane: 'lad', row: 0, title: 'CA とテンプレート', detail: 'Public Key Services' },
        { id: 'c0', lane: 'lc', row: 0, title: '申請の用意', detail: '鍵対を作って署名する' },
        { id: 'c1', lane: 'lc', row: 1, title: '申請を送る', detail: '認証された経路で' },
        { id: 'k1', lane: 'lca', row: 1, title: '呼び出し元の評価', detail: 'CA登録権を確かめる' },
        { id: 'a2', lane: 'lad', row: 2, title: 'テンプレート', detail: 'CAが読み取る' },
        { id: 'k2', lane: 'lca', row: 2, title: '申請の検査', detail: 'テンプレートと権限' },
        { id: 'k3', lane: 'lca', row: 3, title: '記録と署名', detail: '発行・保留・拒否' },
        { id: 'c3', lane: 'lc', row: 3, title: '証明書の導入', detail: '申請時の鍵と結ぶ' }],
      links: [{ from: 'c0', to: 'a0', label: '取得', n: 1 }, { from: 'c1', to: 'k1', label: '申請', n: 2 }, { from: 'k2', to: 'a2', label: '読む', n: 3 }, { from: 'k3', to: 'c3', label: '結果', n: 4 },
        { from: 'c0', to: 'c1' }, { from: 'k1', to: 'k2' }, { from: 'k2', to: 'k3' }] }] },

  { id: '57-certificate-services-08', title: 'Web 登録で CA の種類によって変わる処理', message: 'スタンドアロン CA はテンプレートを使わず、エンタープライズ CA は AD のテンプレートを参照する',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'std', title: 'スタンドアロン CA の Web 登録', icon: 'globe', nodes: [
        { id: 'sb', title: 'ブラウザー', detail: '登録ページで申請', icon: 'app-window' },
        { id: 'si', title: 'IIS の登録サイト', detail: '申請をCAへ渡す', icon: 'server' },
        { id: 'sc', title: 'スタンドアロン CA', detail: 'テンプレートを使わない', icon: 'badge-check' }] },
      { id: 'ent', title: 'エンタープライズ CA の Web 登録', icon: 'globe', nodes: [
        { id: 'eb', title: 'ブラウザー', detail: '登録ページで申請', icon: 'app-window' },
        { id: 'ei', title: 'IIS の登録サイト', detail: '申請をCAへ渡す', icon: 'server' },
        { id: 'ec', title: 'エンタープライズ CA', detail: 'ADのテンプレートを参照', icon: 'badge-check' },
        { id: 'ead', title: 'AD DS', detail: 'テンプレート', icon: 'database' }] }
    ], links: [{ from: 'sb', to: 'si', label: '申請' }, { from: 'si', to: 'sc', label: 'CAへ' }, { from: 'eb', to: 'ei', label: '申請' }, { from: 'ei', to: 'ec', label: 'CAへ' }, { from: 'ec', to: 'ead', label: '参照', dash: true }] }],
    footer: '登録サイトの置き場所：登録サイトと CA を同じサーバーへ置くかどうかは、CA の種類とは別の選択である', footerStrong: true },

  { id: '57-certificate-services-06', title: '直接登録と HTTPS 経由の登録で異なる接続先', message: '直接登録は CA へ DCOM で接続し、HTTPS 登録はポリシーの取得と申請を別の接続先へ送る',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'dir', title: '直接登録：\nクライアントが CA へ接続する', icon: 'plug', nodes: [
        { id: 'dc', title: 'クライアント', detail: '本人の申請', icon: 'monitor' },
        { id: 'dca', title: 'CA', detail: '認可とポリシーを評価する', icon: 'badge-check' }] },
      { id: 'web', title: 'HTTPS 登録：\n申請を CES へ送る', icon: 'globe', nodes: [
        { id: 'cep', title: 'CEP', detail: '登録ポリシーを取得する' },
        { id: 'wc', title: 'クライアント', detail: '必要に応じてCEPも使う', icon: 'monitor' },
        { id: 'ces', title: 'CES', detail: '申請をDCOMでCAへ渡す' },
        { id: 'wca', title: 'CA', detail: '発行の条件を評価する', icon: 'badge-check' }] }
    ], links: [{ from: 'dc', to: 'dca', label: '直接登録（DCOM）', n: 1 }, { from: 'wc', to: 'cep', label: 'HTTPS', n: 1 }, { from: 'wc', to: 'ces', label: 'HTTPS', n: 2 }, { from: 'ces', to: 'wca', label: 'DCOM', n: 3 }] }],
    footer: 'ポリシーの取得（CEP）と申請（CES）は別の通信で、接続先も別である', footerStrong: true },

  { id: '57-certificate-services-07', title: '本人が申請する場合と登録エージェントが署名する場合', message: '代理登録では、対象者、登録エージェント、CA の三者が別になる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'own', title: '本人申請', icon: 'user', nodes: [
        { id: 'o1', title: '証明書の対象者', detail: '自分の証明書を申請', icon: 'user' },
        { id: 'o2', title: 'CA', detail: '申請者と発行の条件を評価する', icon: 'badge-check' }] },
      { id: 'agt', title: '登録エージェントによる代理登録', icon: 'users', nodes: [
        { id: 'a1', title: '証明書の対象者', detail: '発行される証明書の主体', icon: 'user' },
        { id: 'a2', title: '登録エージェント', detail: 'Enrollment Agent証明書で\n認可署名を付ける', icon: 'user-check' },
        { id: 'a3', title: 'CA', detail: '署名と対象者の範囲を\n評価する', icon: 'badge-check' }] }
    ], links: [{ from: 'o1', to: 'o2', label: '本人の申請', n: 1 }, { from: 'a1', to: 'a2', label: '申請の対象', dash: true }, { from: 'a2', to: 'a3', label: '署名付き申請', n: 1 }] }],
    footer: '代理登録の権限と、保存した秘密鍵を回復する権限（KRA）は別', footerStrong: true },

  { id: '57-certificate-services-16', title: 'オフライン Root の署名済みファイルの公開', message: 'オフラインの Root は署名済みファイルを媒体で運び、公開サーバーが配信する',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'off', title: 'オフライン', icon: 'power-off', nodes: [
        { id: 'root', title: 'オフライン Root', detail: '署名して\nファイルを書き出す', icon: 'badge-check' },
        { id: 'rkey', title: 'Root の秘密鍵', detail: 'ここだけにある', icon: 'key-round' }] },
      { id: 'gm', title: '運搬', icon: 'truck', nodes: [
        { id: 'media', title: '管理された媒体', detail: '署名済みの\nCA証明書とRoot CRL', icon: 'usb' }] },
      { id: 'on', title: 'オンライン', icon: 'globe', nodes: [
        { id: 'nokey', title: 'Root の秘密鍵を\n置かない', tone: 'ok' },
        { id: 'pub', title: '公開サーバー', detail: 'ファイルを配信', icon: 'server' },
        { id: 'ver', title: '検証する側', detail: 'CA証明書とCRLを取得', icon: 'search' }] }
    ], links: [{ from: 'root', to: 'media', label: '書き出す', n: 1 }, { from: 'media', to: 'pub', label: '配置', n: 2 }, { from: 'ver', to: 'pub', label: '取得', n: 3 }] }],
    footer: 'Root を止めても、署名済みの CA 証明書と Root CRL を、検証する側が取得できる状態にしておく', footerStrong: true },

  { id: '57-certificate-services-03', title: '署名階層と失効情報の取得', message: '検証者は失効情報を取得しても、Root を信頼するかは自分の信頼ポリシーで決める',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'h1', title: '署名の階層', icon: 'network', nodes: [
        { id: 'root', title: 'オフライン Root', detail: '上位の署名鍵を保持' },
        { id: 'iss', title: '発行 CA', detail: '利用者証明書を発行' },
        { id: 'leaf', title: '利用者証明書', detail: '発行者・AIA・CDP' }] },
      { id: 'h2', title: '失効情報の公開先', icon: 'ban', nodes: [
        { id: 'rpub', title: 'Root の公開情報', detail: 'CA証明書・Root CRL' },
        { id: 'icrl', title: '発行 CA の CRL', detail: '利用者証明書の失効' },
        { id: 'ocsp', title: 'Online Responder', detail: '署名した状態を返す' }] },
      { id: 'vg', title: '検証者の端末', icon: 'monitor', nodes: [
        { id: 'val', title: 'チェーンの検証', detail: 'チェーンを組み\n署名・期間・用途・\n失効を調べる\n結果はキャッシュに残る' },
        { id: 'trust', title: '信頼アンカー\n（信頼ポリシー）' }] }
    ], links: [{ from: 'root', to: 'iss', label: '署名' }, { from: 'iss', to: 'leaf', label: '署名' }, { from: 'root', to: 'rpub', label: '管理して公開' }, { from: 'iss', to: 'icrl', label: 'CRL公開' },
      { from: 'ocsp', to: 'icrl', label: '取得' }, { from: 'val', to: 'rpub', label: '取得' }, { from: 'val', to: 'icrl', label: '取得' }, { from: 'val', to: 'ocsp', label: 'OCSP' }, { from: 'val', to: 'trust', label: '信頼を参照', dash: true }] }],
    footer: '取得と信頼は別：Root の公開情報を取得しても、Root を信頼したことにはならない\n信頼の根拠は、検証者の信頼ポリシーにある', footerStrong: true },

  { id: '57-certificate-services-13', title: '失効が検証する側に伝わるまでの5つの段階', message: '失効は5つの段階を順に伝わり、段階ごとに時間差がある',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gs', title: '失効が伝わる順', icon: 'list-ordered', nodes: [
        { id: 's1', title: '失効を登録', detail: 'CA' }, { id: 's2', title: 'CRL を公開', detail: 'CA' }, { id: 's3', title: '公開先に到着', detail: '公開先' },
        { id: 's4', title: 'OCSP へ反映', detail: 'Online Responder' }, { id: 's5', title: '情報を取得', detail: '検証する側' }] },
      { id: 'ga', title: 'ここで起きる', icon: 'circle-check', nodes: [
        { id: 's1a', title: 'CA のデータベースに記録する' }, { id: 's2a', title: 'CRL Number が増える' }, { id: 's3a', title: 'URL から CRL を取得できる' },
        { id: 's4a', title: 'OCSP の答えが変わる' }, { id: 's5a', title: '期限が切れると取得し直す' }] },
      { id: 'gb', title: 'まだ起きない', icon: 'clock', nodes: [
        { id: 's1b', title: 'CRL にも OCSP にも\n反映されない' }, { id: 's2b', title: '公開先に届くとは\n限らない' }, { id: 's3b', title: '応答者は\n取り込んでいない' },
        { id: 's4b', title: '検証する側の\nキャッシュは古い' }, { id: 's5b', title: '期限内は\n古い情報を使う' }] }
    ], links: [{ from: 's1', to: 's2' }, { from: 's2', to: 's3' }, { from: 's3', to: 's4' }, { from: 's4', to: 's5' },
      { from: 's1', to: 's1a', dash: true }, { from: 's2', to: 's2a', dash: true }, { from: 's3', to: 's3a', dash: true }, { from: 's4', to: 's4a', dash: true }, { from: 's5', to: 's5a', dash: true }] }],
    footer: '失効を登録しても、検証する側がすぐに知るとは限らない\n段階ごとに時間差があり、検証する側のキャッシュが切れるまで古い情報が使われる', footerStrong: true },

  { id: '57-certificate-services-14', title: 'ベース CRL とデルタ CRL の組み合わせ', message: 'デルタ CRL は指定したベース CRL 以後の変更だけを持ち、検証する側が両方を組み合わせる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ga', title: 'CRL の二種類', icon: 'file-text', nodes: [
        { id: 'base', title: 'ベース CRL', detail: '失効状態の基準を持つ\nFreshest CRLでデルタの場所を示す' },
        { id: 'delta', title: 'デルタ CRL', detail: 'ベース以後の変更だけを持つ\nDelta CRL Indicatorでベースの番号を示す\n保留の解除はRemove from CRL' }] },
      { id: 'gv', title: '検証する側', icon: 'search', nodes: [
        { id: 'ver', title: '検証する側', detail: 'ベースCRLとデルタCRLの両方を\n取得して組み合わせる\nデルタCRLだけでは、\n失効状態がそろわない' }] }
    ], links: [{ from: 'base', to: 'delta', label: 'Freshest CRL', dash: true, dx: -60 }, { from: 'delta', to: 'base', label: 'Delta CRL Indicator', dash: true, dx: 60 }, { from: 'base', to: 'ver', label: '取得' }, { from: 'delta', to: 'ver', label: '取得' }] }] },

  { id: '57-certificate-services-15', title: 'Online Responder が失効状態を答える流れ', message: '応答者は CA の CRL を取り込み、署名した状態を OCSP 要求に返す',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gc', title: 'CA', icon: 'badge-check', nodes: [
        { id: 'ca', title: 'CA', detail: 'CRLを公開する' }] },
      { id: 'or', title: 'Online Responder', icon: 'server', nodes: [
        { id: 'prov', title: '失効プロバイダー', detail: 'CAが公開したCRLを\n取り込む' },
        { id: 'cfg', title: '失効構成', detail: 'CAと鍵世代ごとに\n署名者と取得元を決める' },
        { id: 'sign', title: '応答署名証明書', detail: '応答者自身の証明書で\nCAの発行鍵とは別' }] },
      { id: 'gv', title: '検証する側', icon: 'search', nodes: [
        { id: 'cl', title: '検証する側', detail: 'OCSPで\n状態を尋ねる' }] }
    ], links: [{ from: 'ca', to: 'prov', label: 'CRL', n: 1 }, { from: 'prov', to: 'cfg' }, { from: 'cfg', to: 'sign' }, { from: 'cl', to: 'cfg', label: '要求', n: 2 }, { from: 'sign', to: 'cl', label: '回答', n: 3 }] }],
    footer: '新しい CRL を公開しても、応答者が次に取り込むまで OCSP の答えは変わらない', footerStrong: true },

  { id: '57-certificate-services-18', title: '証明書に書かれた取得先は発行時の設定のまま残る', message: 'CDP の設定を変えても、変更前に発行した証明書の取得先は変わらない',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ga', title: 'CA の設定の前後', icon: 'history', nodes: [
        { id: 'c1', title: '変更前に発行した証明書', detail: 'CDP：LDAPのURLだけ' },
        { id: 'chg', title: 'CA の設定を変更', detail: 'CDPにHTTPのURLを加える' },
        { id: 'c2', title: '変更後に発行した証明書', detail: 'CDP：LDAPのURLとHTTPのURL' }] },
      { id: 'gu', title: '取得先', icon: 'link', nodes: [
        { id: 'ld', title: 'LDAP の取得先', detail: 'ldap:///CN=<CA名>,\nCN=<サーバー名>,CN=CDP,…\n変更前から使われている\n変更前の証明書が参照するので\n残しておく' },
        { id: 'ht', title: 'HTTP の取得先', detail: 'http://…/CertEnroll/<CA名>.crl' }] }
    ], links: [{ from: 'c1', to: 'chg' }, { from: 'chg', to: 'c2' }, { from: 'c1', to: 'ld', label: 'LDAP' }, { from: 'c2', to: 'ld', label: 'LDAP' }, { from: 'c2', to: 'ht', label: 'HTTP' }] }],
    footer: 'CA の設定の変更は、変更後に発行した証明書にだけ反映される\n変更前の証明書を検証する側は古い取得先を使い続けるので、古い取得先を残す', footerStrong: true },

  { id: '57-certificate-services-19', title: '鍵のアーカイブと回復の流れ', message: '鍵 BLOB は KRA 向けに保護して保存し、取り出す担当と復号する KRA を分ける',
    blocks: [{ type: 'lanes', lanes: [{ id: 'la', title: '申請者', icon: 'user' }, { id: 'lc', title: 'CA', icon: 'badge-check' }, { id: 'lr', title: '回復を担当する側', icon: 'key-round' }],
      steps: [
        { id: 'a0', lane: 'la', row: 0, title: '取得して検証', detail: 'CA Exchange証明書' },
        { id: 'k0', lane: 'lc', row: 0, title: 'CA Exchange 証明書', detail: '転送時の保護に使う' },
        { id: 'a1', lane: 'la', row: 1, title: '鍵を保護して申請', detail: 'CMCで申請と鍵を送る' },
        { id: 'k1', lane: 'lc', row: 1, title: '内容の検査', detail: 'ハッシュ・鍵の一致' },
        { id: 'k2', lane: 'lc', row: 2, title: '鍵 BLOB の保存', detail: 'KRA向けに保護する' },
        { id: 'r1', lane: 'lr', row: 2, title: 'BLOB の取り出し', detail: 'Certificate Manager' },
        { id: 'k3', lane: 'lc', row: 3, title: '通常の発行', detail: '証明書を申請者へ返す' },
        { id: 'a3', lane: 'la', row: 3, title: '証明書の導入', detail: '申請時の鍵と結ぶ' },
        { id: 'r2', lane: 'lr', row: 3, title: 'BLOB の復号', detail: 'KRAの秘密鍵を使う' }],
      links: [{ from: 'a0', to: 'k0', label: '取得', n: 1 }, { from: 'a1', to: 'k1', label: '申請', n: 2 }, { from: 'k3', to: 'a3', label: '発行', n: 3 }, { from: 'r1', to: 'k2', label: '取り出す', n: 4 },
        { from: 'a0', to: 'a1' }, { from: 'k1', to: 'k2' }, { from: 'k2', to: 'k3' }, { from: 'r1', to: 'r2' }] }] },

  { id: '57-certificate-services-01', title: '発行経路と秘密鍵の所有境界', message: '秘密鍵は申請者の側にあり、CA へ届くのは公開鍵と署名済みの申請だけ',
    blocks: [{ type: 'topology',     gap: 215, groups: [
      { id: 'ap', title: '申請者のコンピューター', icon: 'monitor', nodes: [
        { id: 'cl', title: '申請クライアント', detail: '公開鍵と署名済みの\n申請をCAへ送る\n\n秘密鍵は下の\nプロバイダーが持つ' },
        { id: 'key', title: '暗号プロバイダー', detail: '秘密鍵を生成・保持', tone: 'ok' }] },
      { id: 'gm', title: '接続先', icon: 'network', nodes: [
        { id: 'cep', title: 'CEP', detail: '登録ポリシーを渡す' },
        { id: 'ca', title: 'CA エンジン', detail: '認可・状態管理・署名' },
        { id: 'ces', title: 'CES', detail: 'HTTPSの申請を中継' }] },
      { id: 'gd', title: 'AD DS', icon: 'database', nodes: [
        { id: 'ad', title: 'AD DS', detail: 'テンプレート・対象情報' }] }
    ], links: [{ from: 'cl', to: 'key', label: '鍵の使用' }, { from: 'cl', to: 'cep', label: 'HTTPS', n: 1 }, { from: 'cl', to: 'ca', label: '直接登録（DCOM）' }, { from: 'cl', to: 'ces', label: 'HTTPS登録の申請', n: 2 },
      { from: 'cep', to: 'ad', label: 'LDAP' }, { from: 'ca', to: 'ad', label: '対象と認可を照会' }, { from: 'ces', to: 'ca', label: 'DCOM' }] }] },

  { id: '57-certificate-services-17', title: 'PKI の共通設定を置く AD DS のコンテナー', message: 'Public Key Services の下の 8つのオブジェクトは、用途で 3つに分かれる',
    blocks: [{ type: 'nest', boxes: [{ title: 'Public Key Services', detail: 'フォレスト共通のPKIの設定を置く。AD DSの複製で各DCに届く（CN=Services の下）', icon: 'folder-tree', cols: 3, items: [
      { title: '申請と発行に使う', items: [
        { title: 'Enrollment Services', detail: 'テンプレート名の一覧（例：15件）' }, { title: 'Certificate Templates', detail: '定義とACLの全件（例：37件）' },
        { title: 'OID', detail: 'テンプレートと発行ポリシーの識別' }, { title: 'KRA', detail: '鍵回復エージェント証明書' }] },
      { title: '信頼として取り込む', items: [
        { title: 'Certification Authorities', detail: '信頼を配るルートCA証明書' }, { title: 'NTAuthCertificates', detail: '認証用の証明書を発行してよいCA' }] },
      { title: '検証でたどる', items: [
        { title: 'AIA', detail: 'CA証明書の取得先' }, { title: 'CDP', detail: 'CRLの公開情報' }] }] }] }] },

  { id: '57-certificate-services-05', title: 'CA エンジンとポリシーモジュール、終了モジュール', message: 'CA エンジンはポリシーモジュールに判断させて署名し、終了モジュールに公開や通知を任せる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ga', weight: 0.6, title: '申請者', icon: 'user', nodes: [{ id: 'req', title: '申請者' }] },
      { id: 'ca', weight: 1.4, title: 'CA（認証局）', icon: 'badge-check', nodes: [
        { id: 'input', title: '判断の入力', detail: 'Enterprise：テンプレートとAD DS\nStandalone：管理者の確認' },
        { id: 'policy', title: 'ポリシーモジュール', detail: 'この申請者に、この名前・用途・鍵の\n証明書を発行してよいかを判断する\n発行する場合は各フィールドを決める' },
        { id: 'engine', title: 'CA エンジン', detail: '申請の解析\n状態の管理\nポリシーの呼び出し\n符号化と署名\n結果の返却' },
        { id: 'exit', title: '終了モジュール', detail: '公開・通知・監査連携を実行する\n任意の処理で、失敗しても\n発行は済んでいる場合がある' }] }
    ], links: [{ from: 'req', to: 'engine', label: '申請と結果', n: 1, bi: true }, { from: 'input', to: 'policy', dash: true }, { from: 'engine', to: 'policy', n: 2, bi: true }, { from: 'engine', to: 'exit', n: 3 }] }] },

  { id: '57-certificate-services-02', title: '申請の状態と失効情報の公開までの流れ', message: '申請は発行、保留、拒否のどれかになり、失効の登録と公開は別の段階',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'g1', title: '申請', icon: 'file-input', nodes: [
        { id: 'sub', title: '申請の提出', detail: '公開鍵・名前・用途' },
        { id: 'rev', title: 'CA の審査', detail: '形式・認可・\nテンプレート', icon: 'circle-help' }] },
      { id: 'g2', title: '審査の結果', icon: 'list-checks', nodes: [
        { id: 'deny', title: '拒否', detail: '発行されない', tone: 'ng' },
        { id: 'pend', title: '保留', detail: '承認・後日の\n結果取得', tone: 'warn' },
        { id: 'appr', title: '承認', detail: 'CA管理者が\nIssueを実行' },
        { id: 'iss', title: '発行済み', detail: 'CA署名・\nシリアル番号確定', tone: 'ok' }] },
      { id: 'g3', title: '記録と失効', icon: 'database', nodes: [
        { id: 'db', title: 'CA データベース', detail: '要求と\n発行履歴を保持' },
        { id: 'revoke', title: '失効を登録', detail: '理由と\n効力時刻' },
        { id: 'pub', title: '失効情報を公開', detail: 'CRL／OCSP・\n取得待ち' }] }
    ], links: [{ from: 'sub', to: 'rev', label: '提出', n: 1 }, { from: 'rev', to: 'deny', label: '不適合' }, { from: 'rev', to: 'pend', label: '要承認' }, { from: 'rev', to: 'iss', label: '認可' },
      { from: 'pend', to: 'appr', label: '承認待ち' }, { from: 'appr', to: 'iss', label: '発行' }, { from: 'iss', to: 'db', label: '永続記録' }, { from: 'iss', to: 'revoke', label: '管理判断' }, { from: 'revoke', to: 'pub', label: '公開' }] }],
    footer: '保留は通信エラーではない。失効を登録できるのは発行済みの証明書である', footerStrong: true },

  { id: '57-certificate-services-20', title: '証明書が使えないときに調べる段階と記録', message: '症状から止まった段階を決め、その段階の記録を最初に保全する',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gs', weight: 0.7, title: '止まる段階と症状', icon: 'octagon-alert', nodes: [
        { id: 's0', title: '① テンプレート取得', detail: 'テンプレートが見えない' }, { id: 's1', title: '② CA の審査', detail: '申請が拒否される' },
        { id: 's2', title: '③ 保留と結果の取得', detail: '保留が解消しない' }, { id: 's3', title: '④ 導入と鍵の使用', detail: '証明書はあるが使えない' },
        { id: 's4', title: '⑤ チェーンと失効', detail: '一部のネットワークで失敗' }, { id: 's5', title: '⑥ アカウント対応付け', detail: 'ログオンだけ失敗' }] },
      { id: 'gc', weight: 1.3, title: 'その段階で調べる記録', icon: 'search', nodes: [
        { id: 'c0', title: 'クライアントの文脈、ポリシーの取得先、\nテンプレートの Read・Enroll、AD 複製' },
        { id: 'c1', title: 'Request ID、Disposition、実際の呼び出し元、CA の ACL、\nCA のテンプレート Read（0x80094800の原因にもなる）' },
        { id: 'c2', title: 'CA と Request ID、承認の状態。\n承認の未実施と、結果の再取得の失敗を分ける' },
        { id: 'c3', title: 'ストアの範囲、Thumbprint、HasPrivateKey、\n実行主体、鍵へのアクセス、EKU' },
        { id: 'c4', title: '証明書内の URL、DNS、取得ログ、時間、\nAIA・CDP・OCSP、プロキシ、期限、キャッシュ' },
        { id: 'c5', title: '実際の DC、KDC イベント、証明書の SID、\n強いマッピング、アカウントの状態' }] }
    ], links: [{ from: 's0', to: 'c0', dash: true }, { from: 's1', to: 'c1', dash: true }, { from: 's2', to: 'c2', dash: true }, { from: 's3', to: 'c3', dash: true }, { from: 's4', to: 'c4', dash: true }, { from: 's5', to: 'c5', dash: true }] }] }
];
