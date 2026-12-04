// 第52章 IPsec ポリシーの図（svgfig の型による定義）。中身は diagrams/src/52-ipsec-policy.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '52-ipsec-policy-05', title: 'IPsec 通信が成立するまでの道筋と止まる場所', message: '送信側から受信側まで順に進み、認証・経路・許可のどこかで止まる',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'g0', title: '送信側', icon: 'send', nodes: [{ id: 'snd', title: '送信側の端末', detail: '実効方針で\n保護対象と判定', icon: 'monitor' }] },
      { id: 'g1', title: '認証', icon: 'key-round', nodes: [
        { id: 'auth', title: '認証と SA', detail: '相手を認証し\nSAを作る', icon: 'key-round' },
        { id: 'x1', title: '認証できない', detail: 'メインモードSAが\nできない', icon: 'ban', tone: 'ng' }] },
      { id: 'g2', title: '経路', icon: 'route', nodes: [
        { id: 'net', title: '経路', detail: 'NAT・MTU\nUDP 500/4500\n・ESP', icon: 'network' },
        { id: 'x2', title: 'NAT と MTU', detail: '経路上で\n失敗する', icon: 'ban', tone: 'ng' }] },
      { id: 'g3', title: '受信側', icon: 'inbox', nodes: [
        { id: 'rcv', title: '受信側の端末', detail: 'SAで検証・復号\nファイアウォール\nが許可', icon: 'monitor' },
        { id: 'x3', title: '許可規則がない', detail: 'SAがあっても\nアプリに届かない', icon: 'ban', tone: 'ng' }] }
    ], links: [
      { from: 'snd', to: 'auth', label: '保護対象', n: '1' }, { from: 'auth', to: 'net', label: 'IKE・ESP', n: '2' }, { from: 'net', to: 'rcv', label: '到達', n: '3' },
      { from: 'auth', to: 'x1', dash: true }, { from: 'net', to: 'x2', dash: true }, { from: 'rcv', to: 'x3', dash: true }] }] },

  { id: '52-ipsec-policy-06', title: '端末の規則を置く3つのストア', message: 'GPO ストアと PersistentStore の規則が、ActiveStore で実効方針になる',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'dc', title: 'DC（ドメイン）', icon: 'database', nodes: [{ id: 'gpost', title: 'GPO ストア', detail: 'ドメインから\n配る方針', icon: 'database' }] },
      { id: 'pc', title: 'クライアント（端末）', icon: 'monitor', nodes: [
        { id: 'persist', title: 'PersistentStore', detail: 'ローカルの\n永続的な方針', icon: 'hard-drive' },
        { id: 'active', title: 'ActiveStore', detail: 'いま効いている\n実効方針\n（観測に使う）', icon: 'database', tone: 'acc' }] },
      { id: 'gs', title: '出所の読み方', icon: 'search', nodes: [{ id: 'src', title: '規則の出所の見分け方', detail: 'PolicyStoreSourceType が\nGroupPolicy か Local か\n-TracePolicyStore を付けると\nPolicyStoreSource に\nGPO の名前か\nPersistentStore が出る', icon: 'search' }] }
    ], links: [
      { from: 'gpost', to: 'active', label: 'GPOの処理', n: '1' }, { from: 'persist', to: 'active', label: 'GPOが許す場合', n: '2' },
      { from: 'active', to: 'src', dash: true }] }],
    footer: 'ローカルの規則は GPO が許すときだけ加わる' },

  { id: '52-ipsec-policy-07', title: 'メインモードとクイックモード', message: '先にメインモードで相手を認証し、次にクイックモードでデータ用 SA を交渉する',
    blocks: [{ type: 'topology', gap: 260, groups: [
      { id: 'cl', title: 'クライアント（開始側）', icon: 'monitor', nodes: [
        { id: 'cl0', title: 'メインモード SA', detail: '認証方法・暗号\nハッシュ・DHグループ', icon: 'key-round' },
        { id: 'cl1', title: 'クイックモード SA', detail: '受信・送信の計2本\nESP・SPI・寿命', icon: 'key-round' },
        { id: 'cl2', title: '保護して送る', detail: 'SAに従って\nパケットを保護する', icon: 'send' }] },
      { id: 'sv', title: 'サーバー（応答側）', icon: S, nodes: [
        { id: 'sv0', title: 'メインモード SA', detail: '認証方法・暗号\nハッシュ・DHグループ', icon: 'key-round' },
        { id: 'sv1', title: 'クイックモード SA', detail: '受信・送信の計2本\nESP・SPI・寿命', icon: 'key-round' },
        { id: 'sv2', title: '検証して受ける', detail: 'SPIで使うSAを選び\n検証・復号する', icon: 'inbox' }] }
    ], links: [
      { from: 'cl0', to: 'sv0', label: '相手の認証と暗号の提案', n: '1', bi: true }, { from: 'cl1', to: 'sv1', label: 'データ用SAの条件を交渉', n: '2', bi: true },
      { from: 'cl2', to: 'sv2', label: 'ESPで保護したパケット', n: '3' },
      { from: 'cl0', to: 'cl1' }, { from: 'cl1', to: 'cl2' }, { from: 'sv0', to: 'sv1' }, { from: 'sv1', to: 'sv2' }] }],
    footer: '最後の ESP パケットは、受信側が SPI で選んだ SA で検証する' },

  { id: '52-ipsec-policy-08', title: 'DC との通信を必須にしたときの循環依存', message: 'DC との通信まで必須にすると、認証が成立せず、どちらも始められない',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ga', title: 'IPsec の認証', icon: 'key-round', nodes: [
        { id: 'c1', title: 'IPsec の認証', detail: 'コンピューターの\nKerberosを使う', icon: 'key-round' },
        { id: 'c4', title: '通信が通らない', detail: '認証の成立まで\n待たされる', icon: 'ban', tone: 'ng' }] },
      { id: 'gb', title: 'DC との通信', icon: S, nodes: [
        { id: 'c2', title: 'チケットを得る', detail: 'DCと通信する', icon: 'ticket' },
        { id: 'c3', title: 'DC との通信', detail: 'IPsecを\n必須にしている', icon: S }] },
      { id: 'gc', title: '対策と影響', icon: 'shield-check', nodes: [
        { id: 'gpo', title: 'GPO の取得も同じ', detail: 'GPOの取得にもDCとの\n通信が要る。\nそれもIPsec必須にすると\n規則が端末に届かない', icon: 'file-text' },
        { id: 'fix', title: '例外にする', detail: 'DNS・Kerberos・LDAP\nSYSVOLを読むSMB\nGPOの取得に要る通信\nブートストラップ通信', icon: 'shield-check', tone: 'ok' }] }
    ], links: [
      { from: 'c1', to: 'c2', label: 'チケットが要る', n: '1' }, { from: 'c2', to: 'c3', label: 'DCへ接続', n: '2' },
      { from: 'c3', to: 'c4', label: '認証が先に要る', n: '3' }, { from: 'c4', to: 'c1', label: '成立しない', n: '4' },
      { from: 'fix', to: 'c3', label: '例外', dash: true }] }],
    footer: 'どちらも始められない', footerStrong: true },

  { id: '52-ipsec-policy-09', title: '方向ごとの SA と SPI、ESP パケット', message: 'SA は方向ごとに計2つできて、受信側は ESP ヘッダーの SPI で使う SA を選ぶ',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gc', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント', detail: '送信：SPI A\n受信：SPI B', icon: 'monitor' }] },
      { id: 'gs', title: 'サーバー', icon: S, nodes: [{ id: 'sv', title: 'サーバー', detail: '受信：SPI A\n送信：SPI B', icon: S }] },
      { id: 'gp', title: 'ESP で保護したパケット', icon: 'package', nodes: [
        { id: 'ip', title: 'IP ヘッダー', detail: 'IPプロトコル50\n（ESP）' },
        { id: 'esp', title: 'ESP ヘッダー', detail: 'SPI・シーケンス番号' },
        { id: 'body', title: '保護された中身', detail: 'TCP 445などの内容\n暗号化は設定次第' }] }
    ], links: [
      { from: 'cl', to: 'sv', label: 'SA①（SPI A）', dy: -14 }, { from: 'sv', to: 'cl', label: 'SA②（SPI B）', dy: 14 },
      { from: 'esp', to: 'sv', label: 'SPIでSAを選ぶ', dash: true }] }],
    footer: 'SA の寿命：時間（例：3600秒）・転送量（例：100,000 KB）・アイドル（例：300秒）' },

  { id: '52-ipsec-policy-02', title: '通信保護とアプリケーション許可', message: '接続セキュリティ規則の後にファイアウォール規則が許可を判定し、両者は別の条件',
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'gc', title: '接続セキュリティ規則\n（どう保護するか）', icon: 'shield-check', nodes: [
        { id: 'flow', title: '対象通信', detail: '方向・アドレス・\nポート', icon: 'network' },
        { id: 'secure', title: '認証と SA', detail: '相手認証・SA\n保護要求', icon: 'key-round' },
        { id: 'fail1', title: '要求を満たさない', detail: 'Requireなら通信を\n阻止する', icon: 'ban', tone: 'ng' }] },
      { id: 'gf', title: 'ファイアウォール規則\n（通すか）', icon: 'flame', nodes: [
        { id: 'allow', title: '許可規則', detail: 'プログラム・ポート\n相手IDに一致', icon: 'list-checks' },
        { id: 'fail2', title: '許可が足りない', detail: 'プログラムか\nポートの許可が不足', icon: 'ban', tone: 'ng' }] },
      { id: 'gz', title: '許可の後', icon: 'app-window', nodes: [{ id: 'app', title: 'アプリケーション', detail: '許可後も\nアプリの認証は別', icon: 'app-window' }] }
    ], links: [
      { from: 'flow', to: 'secure', label: '方針一致', n: '1' }, { from: 'secure', to: 'allow', label: '保護・認証ID', n: '2' },
      { from: 'allow', to: 'app', n: '3' }, { from: 'secure', to: 'fail1', label: '認証などに失敗', tone: 'ng' }, { from: 'allow', to: 'fail2', label: '許可に不一致', tone: 'ng' }] }] },

  { id: '52-ipsec-policy-10', title: '保護を要求する場合と必須にする場合', message: '最初のパケットと交渉の成否の扱いが、要求と必須で違う',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'rq', title: '保護を要求する構成', icon: 'shield', nodes: [
        { id: 'rq1', title: '交渉に成功', detail: 'IPsecの保護へ切り替え\n以後は平文に戻らない', tone: 'ok' },
        { id: 'rq0', title: '最初のパケット', detail: '平文で送りながら、同時に交渉を始める', icon: 'send' },
        { id: 'rq2', title: '交渉に失敗', detail: '平文のまま\n通信が続く', tone: 'warn' },
        { id: 'ex1', title: '例：相手に規則がない', detail: 'SAはできず、平文のまま通る\nTcpTestSucceeded は True\n接続できても保護の証拠にならない', icon: 'info' }] },
      { id: 'rr', title: '保護を必須にする構成', icon: 'shield-check', nodes: [
        { id: 'rr1', title: '交渉に成功', detail: 'データ用SAで\n保護して通る', tone: 'ok' },
        { id: 'rr0', title: '最初のパケット', detail: '交渉が成功するまで平文を捨てる', icon: 'send' },
        { id: 'rr2', title: '交渉に失敗', detail: 'その相手とは\nつながらない', tone: 'ng' },
        { id: 'ex2', title: '例：相手に規則がない', detail: '平文が捨てられ、約34秒待って失敗する\nTcpTestSucceeded は False', icon: 'info' }] }
    ], links: [
      { from: 'rq0', to: 'rq1', label: '成功' }, { from: 'rq0', to: 'rq2', label: '失敗' },
      { from: 'rr0', to: 'rr1', label: '成功' }, { from: 'rr0', to: 'rr2', label: '失敗' },
      { from: 'rq2', to: 'ex1', dash: true }, { from: 'rr2', to: 'ex2', dash: true }] }] },

  { id: '52-ipsec-policy-11', title: 'ドメイン隔離とサーバー隔離の範囲', message: 'ドメイン隔離は認証できない機器を止め、サーバー隔離は許可グループ外を止める',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'ge', title: 'ドメイン外', icon: 'globe', nodes: [
        { id: 'ex', title: '認証なしで通る例外', detail: 'ブートストラップの通信\n要求としている相手\n規則の対象外のアドレス\nやプロファイル', icon: 'door-open' },
        { id: 'out', title: 'ドメイン外の機器', detail: '認証を求められる', icon: 'monitor-x' }] },
      { id: 'dom', title: 'ドメイン隔離：\n受信は認証必須、\n送信は認証要求', icon: 'shield', nodes: [{ id: 'oth', title: 'ドメインの端末', detail: '認証には成功する', icon: 'monitor' }] },
      { id: 'iso', title: 'サーバー隔離：\n相手 ID で承認する', icon: 'shield-check', nodes: [
        { id: 'ok', title: '許可グループの端末', detail: 'グループに属する', icon: 'monitor-check', tone: 'ok' },
        { id: 'srv', title: '機密サーバー', detail: '承認された相手だけ', icon: S },
        { id: 'sddl', title: '承認の条件', detail: '-RemoteUser\n-RemoteMachine\nSDDLで\nグループを指定', icon: 'list-checks' }] }
    ], links: [
      { from: 'ex', to: 'out', dash: true }, { from: 'out', to: 'oth', label: '認証が必要', dash: true },
      { from: 'oth', to: 'srv', label: 'グループ外', tone: 'ng' }, { from: 'ok', to: 'srv', label: '認証済みのID', tone: 'ok' }, { from: 'sddl', to: 'srv', dash: true }] }] },

  { id: '52-ipsec-policy-01', title: '方針の経路と、SA を作る経路', message: '方針は管理データから実効フィルターへ、SA は相手との鍵交換で作られる',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'pol', title: '方針（SPD に当たる論理モデル）', icon: 'file-text', nodes: [
        { id: 'store', title: '規則のストア', detail: 'GPOとローカルの規則\n認証セット・暗号セット', icon: 'database' },
        { id: 'act', title: 'ActiveStore', detail: '合成した実効規則', icon: 'layers' },
        { id: 'wfp', title: 'WFP のフィルター', detail: '保護対象・認証・暗号条件\n層ごとのフィルター', icon: 'filter' }] },
      { id: 'sta', title: '状態（SAD に当たる論理モデル）', icon: 'key-round', nodes: [
        { id: 'ike', title: 'IKE・AuthIP・IKEv2', detail: '相手認証と鍵交換', icon: 'handshake' },
        { id: 'sa', title: '活動中の SA', detail: '鍵・SPI・方向・寿命', icon: 'key-round' },
        { id: 'pk', title: 'パケット保護', detail: 'ESP/AH・完全性・暗号化', icon: 'lock' }] }
    ], links: [
      { from: 'store', to: 'act', label: '合成', n: '1' }, { from: 'act', to: 'wfp', label: '展開', n: '2' },
      { from: 'wfp', to: 'ike', label: '提案・対象', n: '3' }, { from: 'ike', to: 'sa', label: '交渉成功', n: '4' }, { from: 'sa', to: 'pk', label: 'SAを使用', n: '5' }] }],
    footer: '鍵は GPO で配らない：GPO が配るのは規則。鍵は認証と鍵交換の結果で、SA ごとに作られる', footerStrong: true },

  { id: '52-ipsec-policy-03', title: '旧 IPsec ポリシーの参照と端末での反映', message: 'GPO は旧ポリシーへの参照だけを持ち、端末の Policy Agent が本体を取得する',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ad', title: 'AD DS（ドメイン）', icon: 'database', nodes: [
        { id: 'gpo', title: 'GPO', detail: '旧ポリシーへの\nLDAP参照を持つ', icon: 'file-text' },
        { id: 'cn', title: 'CN=IP Security', detail: 'ポリシー本体の保存先\nipsecPolicy・ipsecFilter\nipsecNegotiationPolicyほか', icon: 'folder-tree' },
        { id: 'bk', title: 'GPO のバックアップ', detail: 'これだけでは、旧ポリシー本体は保存できない', icon: 'archive' }] },
      { id: 'cl', title: 'クライアント（端末）', icon: 'monitor', nodes: [
        { id: 'cache', title: '端末のキャッシュ', detail: '取得したポリシー', icon: 'hard-drive' },
        { id: 'pa', title: 'Policy Agent', detail: 'AD DSから\n旧ポリシーを読み\n端末にキャッシュして\nIKEとドライバーへ\n方針を渡す', icon: 'cog' },
        { id: 'ike', title: 'IKE とドライバー', detail: '方針に従い\n交渉・保護する', icon: 'key-round' }] }
    ], links: [
      { from: 'gpo', to: 'pa', label: '参照が届く', n: '1' }, { from: 'pa', to: 'cn', label: '本体を取得', n: '2' },
      { from: 'pa', to: 'cache', label: '保存', n: '3' }, { from: 'pa', to: 'ike', label: '方針を渡す', n: '4' }, { from: 'bk', to: 'cn', dash: true }] }],
    footer: 'Windows Server 2003 の IP Security Policies では、GPO が旧ポリシーへの参照だけを持つ' },

  { id: '52-ipsec-policy-12', title: '障害の切り分けの順序', message: '実効規則、メインモード SA、クイックモード SA、アプリの通信の順に調べる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gs', title: '調べる順', icon: 'list-ordered', nodes: [
        { id: 's1', title: '実効規則はあるか', detail: 'ActiveStoreの規則と取得元GPOを読む', icon: 'circle-help' },
        { id: 's2', title: 'メインモード SA はあるか', detail: 'Get-NetIPsecMainModeSA', icon: 'circle-help' },
        { id: 's3', title: 'クイックモード SA はあるか', detail: 'Get-NetIPsecQuickModeSA', icon: 'circle-help' },
        { id: 's4', title: 'アプリケーションの通信は成立するか', detail: 'ファイアウォールの許可とアプリ自身', icon: 'circle-help' }] },
      { id: 'gx', title: '調べる項目', icon: 'search', nodes: [
        { id: 'x1', title: '規則が実効でない', detail: 'プロファイル・対象・方向・取得元', tone: 'ng' },
        { id: 'x2', title: 'メインモード SA がない', detail: '相手到達性・認証・提案・証明書・時刻', tone: 'ng' },
        { id: 'x3', title: 'データ用 SA がない', detail: '保護対象・提案・方向・ポート', tone: 'ng' },
        { id: 'x4', title: '通信が成立しない', detail: '許可・相手グループ・アプリ・MTU', tone: 'ng' }] }
    ], links: [
      { from: 's1', to: 'x1', label: 'ない', tone: 'ng' }, { from: 's2', to: 'x2', label: 'ない', tone: 'ng' },
      { from: 's3', to: 'x3', label: 'ない', tone: 'ng' }, { from: 's4', to: 'x4', label: 'ない', tone: 'ng' },
      { from: 's1', to: 's2', label: 'ある', tone: 'ok' }, { from: 's2', to: 's3', label: 'ある', tone: 'ok' }, { from: 's3', to: 's4', label: 'ある', tone: 'ok' }] }] }
];
