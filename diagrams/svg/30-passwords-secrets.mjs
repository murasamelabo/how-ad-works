// 第30章 パスワードと秘密の図（svgfig の型による定義）。中身は diagrams/src/30-passwords-secrets.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '30-passwords-secrets-01', title: 'パスワードから作られる値と使われる場所', message: 'パスワードから 4種類の値が作られ、LM ハッシュは既定では作られない',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gp', title: '元になる値', icon: 'key-round', nodes: [{ id: 'pw', title: 'パスワード', detail: '利用者が入力する\n文字列', icon: 'key-round' }] },
      { id: 'gv', title: 'パスワードから作られる値', icon: 'hash', nodes: [
        { id: 'nt', title: 'NT ハッシュ', detail: 'MD4・ソルトなし', icon: 'hash' },
        { id: 'kb', title: 'Kerberos の鍵', detail: '暗号化の種類ごと・ソルトあり', icon: 'key-round' },
        { id: 'cv', title: 'キャッシュされた検証値', detail: 'NT ハッシュとユーザー名', icon: 'archive' },
        { id: 'lm', title: 'LM ハッシュ', detail: '既定では作らない', icon: 'ban' }] },
      { id: 'gu', title: '使われる場所', icon: 'log-in', nodes: [
        { id: 'u1', title: 'NTLM と RC4', detail: '応答・ローカル検証・RC4', icon: 'shield' },
        { id: 'u2', title: 'Kerberos 認証', detail: '事前認証とチケットの保護', icon: 'ticket' },
        { id: 'u3', title: 'オフラインのログオン', detail: 'DC に届かないときの照合', icon: 'wifi-off' }] }
    ], links: [
      { from: 'pw', to: 'nt' }, { from: 'pw', to: 'kb' }, { from: 'pw', to: 'cv' }, { from: 'pw', to: 'lm', dash: true },
      { from: 'nt', to: 'u1' }, { from: 'kb', to: 'u2' }, { from: 'cv', to: 'u3' }] }],
    footer: 'パスワード ハッシュ同期は、NT ハッシュをさらにハッシュしてクラウドへ送る' },

  { id: '30-passwords-secrets-02', title: 'パスワードの保存と変更に関わる構成要素', message: '書き込み可能な DC が変更を受け、PDC へ通知し、ほかの DC と同期先へ複製する',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'ga', title: '要求する側', icon: 'monitor', nodes: [
        { id: 'cl', title: '利用者の端末', detail: '変更と認証を要求する', icon: 'monitor' },
        { id: 'ro', title: 'RODC', detail: '受けた変更と\n認証を回す', icon: S }] },
      { id: 'gb', title: '書き込み可能な DC', icon: S, nodes: [
        { id: 'dc', title: '書き込み可能な DC', detail: '変更を受け付ける\nポリシーとフィルターで\n検査する\nntds.dit に保存する\n手元で一致しない認証を\nPDC で確かめる', icon: S }] },
      { id: 'gc', title: '通知・複製・同期の先', icon: 'share-2', nodes: [
        { id: 'pdc', title: 'PDC エミュレーター', detail: '通知と確認を受ける', icon: 'key-round' },
        { id: 'od', title: 'ほかの DC', detail: '通常の複製で\n受け取る', icon: S },
        { id: 'cs', title: 'Microsoft Entra\nConnect Sync', icon: 'refresh-cw' },
        { id: 'ei', title: 'Microsoft Entra ID', icon: 'cloud' }] }
    ], links: [
      { from: 'cl', to: 'dc', label: '変更・認証' }, { from: 'ro', to: 'dc', label: '転送' },
      { from: 'dc', to: 'pdc', label: '通知・転送' }, { from: 'dc', to: 'od', label: '複製' }, { from: 'dc', to: 'cs', label: '複製' },
      { from: 'cs', to: 'ei', label: '送信', dx: -40 }] }] },

  { id: '30-passwords-secrets-03', title: 'ユーザー オブジェクトのパスワードの属性', message: 'NT ハッシュ、LM ハッシュ、Kerberos の鍵は別の属性に入り、pwdLastSet は時刻だけ',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'ga', title: '属性（ユーザー オブジェクト、ntds.dit に保存）', icon: 'database', nodes: [
        { id: 'a0', title: 'unicodePwd', icon: 'key-round' }, { id: 'a1', title: 'ntPwdHistory', icon: 'history' },
        { id: 'a2', title: 'supplementalCredentials', icon: 'package' }, { id: 'a3', title: 'dBCSPwd', icon: 'key-round' },
        { id: 'a4', title: 'lmPwdHistory', icon: 'history' }, { id: 'a5', title: 'pwdLastSet', icon: 'clock' }] },
      { id: 'gd', title: '属性が持つ値', icon: 'list', nodes: [
        { id: 'd0', title: '現在の NT ハッシュ', detail: '暗号化して保存する' }, { id: 'd1', title: '過去の NT ハッシュ', detail: '履歴の設定の数だけ' },
        { id: 'd2', title: 'Kerberos の鍵など', detail: 'パッケージの集まり' }, { id: 'd3', title: '現在の LM ハッシュ', detail: '既定では保存しない' },
        { id: 'd4', title: '過去の LM ハッシュ', detail: '既定では保存しない' }, { id: 'd5', title: '最後に設定した時刻', detail: '秘密ではない' }] }
    ], links: [0, 1, 2, 3, 4, 5].map(i => ({ from: 'a' + i, to: 'd' + i, dash: true })) }] },

  { id: '30-passwords-secrets-04', title: 'supplementalCredentials に入るパッケージ', message: 'Kerberos の鍵は 3世代を持ち、CLEARTEXT は可逆暗号化のときだけ作られる',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gk', title: 'Primary:Kerberos-Newer-Keys\n（三世代の鍵）', icon: 'key-round', nodes: [
        { id: 'c0', title: 'Credentials', detail: '現在の鍵', icon: 'key-round' },
        { id: 'c1', title: 'OldCredentials', detail: '1つ前の鍵', icon: 'key-round' },
        { id: 'c2', title: 'OlderCredentials', detail: '2つ前の鍵\n次の設定で捨てる', icon: 'key-round' }] },
      { id: 'gp', title: 'supplementalCredentials（USER_PROPERTIES）の\nそのほかのパッケージ', icon: 'package', cols: 2, nodes: [
        { id: 'p0', title: 'Packages', detail: 'パッケージの一覧', icon: 'list' },
        { id: 'p1', title: 'Primary:Kerberos', detail: '鍵のもう1つの形式', icon: 'key-round' },
        { id: 'p2', title: 'Primary:WDigest', detail: 'Digest 認証のハッシュ', icon: 'hash' },
        { id: 'p3', title: 'Primary:NTLM-Strong-NTOWF', detail: 'パスワードと関係のない乱数', icon: 'dices' },
        { id: 'p4', title: 'Primary:CLEARTEXT', detail: '平文のパスワード\n可逆暗号化のとき', icon: 'file-warning' }] }
    ], links: [{ from: 'c0', to: 'c1', label: '移す', dx: -60 }, { from: 'c1', to: 'c2', label: '移す', dx: -60 }] }],
    footer: 'パスワードを設定するたびに、DC が各パッケージの値を作り直す' },

  { id: '30-passwords-secrets-05', title: '秘密の属性に届く経路と届かない経路', message: 'LDAP の検索では値を読めず、複製の権利を持つ側だけが DRS で受け取る',
    blocks: [{ type: 'topology', gap: 300, groups: [
      { id: 'gs', title: '値を取りにいく側', icon: 'users', nodes: [
        { id: 'ld', title: 'LDAP のクライアント', detail: '管理者の権限で検索', icon: 'search' },
        { id: 'pd', title: '書き込み可能な DC', detail: '複製パートナーの DC', icon: S },
        { id: 'cs', title: 'Microsoft Entra\nConnect Sync', icon: 'refresh-cw' }] },
      { id: 'gd', title: '対象ドメインの DC', icon: S, nodes: [
        { id: 'sec', title: 'パスワードの属性', detail: 'unicodePwd\nsupplementalCredentials など\n\n秘密まで受け取るには\nReplicating Directory Changes All の\n権利が要る', icon: 'lock-keyhole' }] }
    ], links: [{ from: 'ld', to: 'sec', label: '読めない', dash: true }, { from: 'pd', to: 'sec', label: 'DRS の複製' }, { from: 'cs', to: 'sec', label: 'DRS の複製' }] }] },

  { id: '30-passwords-secrets-06', title: 'パスワードの変更とリセットの違い', message: '変更は現在のパスワードを示して行い、リセットは権利だけで行う',
    blocks: [{ type: 'matrix', labelWidth: 230, rowHeight: 84, columns: [{ title: '変更（本人）', icon: 'user' }, { title: 'リセット（管理者など）', icon: 'user-cog' }],
      rows: [
        { title: '前提', cells: ['現在のパスワードを示す', '現在のパスワードは要らない'] },
        { title: '拡張権利', cells: ['Change Password（User-Change-Password）', 'Reset Password（User-Force-Change-Password）'] },
        { title: 'LDAP', cells: ['unicodePwd の削除と追加', 'unicodePwd の置換'] },
        { title: 'Kerberos（ポート 464）', cells: ['変更プロトコル', '設定プロトコル'] },
        { title: '監査イベント', cells: ['4723', '4724'] }] }] },

  { id: '30-passwords-secrets-07', title: 'パスワードの変更の要求が DC に届く経路', message: '要求は 3つのプロトコルのどれかで届き、受けた DC が検査してから書き込む',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gc', title: '呼び出し元', icon: 'users', nodes: [
        { id: 'c1', title: 'Ctrl+Alt+Del', detail: 'Vista 以降', icon: 'keyboard' },
        { id: 'c2', title: 'Windows 以外', detail: 'Kerberos クライアント', icon: 'monitor' },
        { id: 'c3', title: 'ADSI と ADUC', detail: 'ChangePassword\nSetPassword', icon: 'wrench' },
        { id: 'c4', title: '古いツール', detail: 'NetUser API など', icon: 'terminal' }] },
      { id: 'gp', title: '届く経路', icon: 'route', nodes: [
        { id: 'kb', title: 'Kerberos の変更', detail: 'ポート 464\n変更と設定のプロトコル', icon: 'ticket' },
        { id: 'ld', title: 'LDAP', detail: 'unicodePwd\n128ビット以上の暗号化', icon: 'lock-keyhole' },
        { id: 'sm', title: 'SAM RPC', detail: 'NetUserChangePassword\nNetUserSetInfo', icon: 'network' }] },
      { id: 'gd', title: '受け付ける DC', icon: S, nodes: [
        { id: 'dc', title: '書き込み可能な DC', detail: '受け付けた DC で\nポリシーとフィルターで検査し\n書き込んで PDC エミュレーターへ\n通知する', icon: S }] }
    ], links: [
      { from: 'c1', to: 'kb' }, { from: 'c2', to: 'kb' }, { from: 'c3', to: 'ld' }, { from: 'c3', to: 'kb', dash: true }, { from: 'c3', to: 'sm', dash: true }, { from: 'c4', to: 'sm' },
      { from: 'kb', to: 'dc' }, { from: 'ld', to: 'dc' }, { from: 'sm', to: 'dc' }] }] },

  { id: '30-passwords-secrets-08', title: 'パスワード ポリシーの値が置かれる場所', message: '結果の PSO の有無で、読む属性がドメイン オブジェクトか PSO かに分かれる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'g1', title: '設定の取り込み元', icon: 'settings', nodes: [
        { id: 'gpo', title: 'ルートにリンクした GPO', detail: 'Default Domain Policy', icon: 'file-text' },
        { id: 'psc', title: 'Password Settings\nContainer', icon: 'folder' }] },
      { id: 'g2', title: '値を持つ属性', icon: 'database', nodes: [
        { id: 'dom', title: 'ドメイン オブジェクト', detail: 'minPwdLength\npwdProperties\nlockoutThreshold など', icon: 'database' },
        { id: 'pso', title: 'PSO の属性', detail: 'msDS-MinimumPasswordLength\nmsDS-LockoutThreshold など', icon: 'database' }] },
      { id: 'g3', title: '結果の PSO があるかで\n選んだ有効な値', icon: 'circle-help', nodes: [
        { id: 'res', title: '有効な値', detail: 'Effective-*\n新しいパスワードの検査と\nロックアウトの判定に使う', icon: 'shield-check', tone: 'ok' }] }
    ], links: [
      { from: 'gpo', to: 'dom', label: '取り込む', dash: true }, { from: 'psc', to: 'pso', label: '保存', dash: true },
      { from: 'dom', to: 'res', label: 'いいえ' }, { from: 'pso', to: 'res', label: 'はい' }] }] },

  { id: '30-passwords-secrets-09', title: 'ユーザーに効く PSO を選ぶ手順', message: '通常のユーザーなら直接の PSO、グループの PSO、ドメインのポリシーの順に調べる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gq', title: '調べる順', icon: 'list-ordered', nodes: [
        { id: 'd1', title: '通常のユーザーか', icon: 'user' },
        { id: 'd2', title: '直接の PSO があるか', icon: 'user-check' },
        { id: 'd3', title: 'グループの PSO があるか', icon: 'users' }] },
      { id: 'gr', title: '効くポリシー', icon: 'shield-check', nodes: [
        { id: 'r1', title: 'ドメインのポリシー', detail: 'コンピューター・krbtgt など', icon: 'building' },
        { id: 'r2', title: '直接の PSO から選ぶ', icon: 'shield-check', tone: 'ok' },
        { id: 'r3', title: 'グループの PSO から選ぶ', icon: 'shield-check', tone: 'ok' },
        { id: 'dp', title: 'ドメインのポリシー', detail: 'どの PSO もないとき', icon: 'building' }] }
    ], links: [
      { from: 'd1', to: 'd2', label: 'はい' }, { from: 'd2', to: 'd3', label: 'いいえ' },
      { from: 'd1', to: 'r1', label: 'いいえ' }, { from: 'd2', to: 'r2', label: 'はい' }, { from: 'd3', to: 'r3', label: 'はい' }, { from: 'd3', to: 'dp', label: 'いいえ' }] }],
    footer: '候補が複数あるときは、msDS-PasswordSettingsPrecedence が小さいもの、同じなら objectGUID が小さいものを選ぶ' },

  { id: '30-passwords-secrets-10', title: '失敗の回数とロックアウトの状態の移り変わり', message: 'しきい値 3回で lockoutTime に時刻が入り、期間が過ぎても lockoutTime は残る',
    blocks: [{ type: 'timeline', phases: ['開始', '① 失敗', '② 失敗', '③ 失敗', '期間が過ぎた後'], phaseLinks: ['', '', '', ''], rows: [
      { title: '失敗の回数', note: 'badPwdCount', icon: 'hash', spans: [
        { cols: 1, title: '0回' }, { cols: 1, title: '① 1回' }, { cols: 1, title: '② 2回' },
        { cols: 1, title: '③ 3回', detail: 'しきい値に達する', tone: 'ng' }, { cols: 1, title: '数え直す', detail: '次の失敗は 1回目' }] },
      { title: 'アカウントの状態', note: 'lockoutTime', icon: 'lock', spans: [
        { cols: 3, title: '使える', detail: 'lockoutTime は 0', tone: 'ok' },
        { cols: 1, title: '③ ロックアウト',         detail: 'lockoutTime に\n時刻が入る\nロックアウト期間', tone: 'ng' },
                { cols: 1, title: '④ 使える', detail: '期間が過ぎた\nlockoutTime は\n残る', tone: 'ok' }] }] }],
    footer: '例：しきい値 3回。③より前に観測期間が過ぎると、回数は 0 に戻る。lockoutTime は、ログオンに成功するか 0 にされるまで残る' },

  { id: '30-passwords-secrets-11', title: 'DC ごとの失敗の回数と複製されるロックアウトの状態', relabel: { '緊急複製（発生時）': '緊急複製（更新時）' }, message: '失敗の回数と時刻は DC ごとに持ち、lockoutTime は緊急複製で伝わる', caption: "badPwdCount と badPasswordTime は DC ごとに保持され、複製されない。lockoutTime はロックアウトが発生して時刻が書き込まれると、緊急複製で同じサイトの複製パートナーへ待ち時間なしで通知される（サイト間はサイトリンクの通知設定と複製スケジュールに従う）。ドメイン全体の回数は全 DC の合計、最後の時刻は最大値で求める。",
    blocks: [{ type: 'topology', gap: 300, groups: [
      { id: 'ga', title: 'DC：dc02', icon: S, nodes: [
        { id: 'ca', title: 'badPwdCount\nbadPasswordTime', detail: 'この DC が受けた失敗\n複製しない', icon: 'hash' },
        { id: 'la', title: 'lockoutTime', detail: 'ロックアウトした時刻\n複製する', icon: 'lock' }] },
      { id: 'gb', title: 'DC：dc01（PDC エミュレーター）', icon: 'key-round', nodes: [
        { id: 'cb', title: 'badPwdCount\nbadPasswordTime', detail: 'この DC が受けた失敗\n複製しない', icon: 'hash' },
        { id: 'lb', title: 'lockoutTime', detail: 'ロックアウトした時刻\n複製する', icon: 'lock' }] }
    ], links: [{ from: 'la', to: 'lb', label: '緊急複製（更新時）', bi: true }] }],
    footer: 'ドメイン全体の値：回数は全 DC の badPwdCount の合計、最後の時刻は全 DC の badPasswordTime の最大値' },

  { id: '30-passwords-secrets-12', title: '誤ったパスワードを PDC エミュレーターで確かめる流れ', message: '手元で一致しない認証は、既定で PDC エミュレーターに確かめる',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'gq', title: '判定', icon: 'list-ordered', nodes: [
        { id: 'd1', title: '手元の値と一致するか', icon: 'circle-help' },
        { id: 'd2', title: 'PDC に確かめるか', icon: 'circle-help' },
        { id: 'd3', title: 'PDC の値と一致するか', icon: 'circle-help' }] },
      { id: 'gr', title: '結果', icon: 'flag', nodes: [
        { id: 'r1', title: '成功', detail: '手元の値で\n確かめた', icon: 'circle-check', tone: 'ok' },
        { id: 'r2', title: '失敗を返す', detail: '別サイトで\nAvoidPdcOnWan = 1\nか、PDC に届かない', icon: 'circle-x', tone: 'ng' },
        { id: 'ok', title: '成功', detail: '新しいパスワード', icon: 'circle-check', tone: 'ok' },
        { id: 'r3', title: '失敗', detail: 'PDC でも一致しない', icon: 'circle-x', tone: 'ng' }] }
    ], links: [
      { from: 'd1', to: 'd2', label: 'いいえ' }, { from: 'd2', to: 'd3', label: 'はい' },
      { from: 'd1', to: 'r1', label: 'はい' }, { from: 'd2', to: 'r2', label: 'いいえ' }, { from: 'd3', to: 'ok', label: 'はい' }, { from: 'd3', to: 'r3', label: 'いいえ' }] }],
    footer: 'コンピューター アカウントは PDC に問い合わせず、1つ前のパスワードでやり直す' },

  { id: '30-passwords-secrets-13', title: 'パスワードの変更の通知と複製', message: '受け付けた DC は PDC へすぐ通知し、通常の複製でほかの DC へも送る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'lp', title: 'PDC エミュレーター', icon: 'key-round' }, { id: 'lc', title: '受け付けた DC（dc02）', icon: S }, { id: 'lo', title: 'ほかの DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'lc', row: 0, title: '変更を受け付ける', detail: '自分のデータベースに\n書き込む' },
        { id: 'p0', lane: 'lp', row: 0, title: 'PDC でも書き込む', detail: 'イベント 3035' },
        { id: 'c1', lane: 'lc', row: 1, title: '通知を記録する', detail: 'Netlogon で送った\nイベント 3037' },
        { id: 'c2', lane: 'lc', row: 2, title: '複製で送る', detail: '通常のディレクトリの\n複製' },
        { id: 'o2', lane: 'lo', row: 2, title: '新しい値を受け取る', detail: 'PDC からも同じ値が届き\n競合の解決で1つになる', tone: 'ok' }],
      links: [{ from: 'c0', to: 'p0', label: '通知', n: '1' }, { from: 'c0', to: 'c1' }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'o2', label: '複製', n: '2' }] }] },

  { id: '30-passwords-secrets-14', title: 'リセットの直後にパスワードの変更が失敗する順序', message: 'ログオンは PDC への転送で成功するが、続く変更は古い値の DC が拒否する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'lu', title: '利用者（client01）', icon: 'user' }, { id: 'ls', title: '利用者のサイトの DC', icon: S }, { id: 'lp', title: 'PDC エミュレーター', icon: 'key-round' }],
      steps: [
        { id: 's0', lane: 'ls', row: 0, title: 'まだ古い値', detail: 'パスワード 1' },
        { id: 'p0', lane: 'lp', row: 0, title: 'リセット済み', detail: 'パスワード 2' },
        { id: 'u1', lane: 'lu', row: 1, title: 'ログオンする', detail: 'パスワード 2' },
        { id: 's1', lane: 'ls', row: 1, title: '一致しない', detail: 'PDC へ回す' },
        { id: 'p1', lane: 'lp', row: 1, title: '一致する', detail: '変更が必要' },
        { id: 'u2', lane: 'lu', row: 2, title: '変更を求められる' },
        { id: 's2', lane: 'ls', row: 2, title: '結果を返す' },
        { id: 'u3', lane: 'lu', row: 3, title: '変更する', detail: '古い値：パスワード 2' },
        { id: 's3', lane: 'ls', row: 3, title: '変更を拒否する', detail: '手元はパスワード 1', tone: 'ng' }],
      links: [
        { from: 'u1', to: 's1', label: 'ログオン', n: '1' },
        { from: 's1', to: 'p1', label: '転送', n: '2', dy: -14 }, { from: 'p1', to: 's1', label: '成功', n: '3', dy: 14 },
        { from: 's2', to: 'u2', label: '変更を求める', n: '4' }, { from: 'u3', to: 's3', label: '変更', n: '5' }] }] },

  { id: '30-passwords-secrets-15', title: 'RODC が受けた認証とパスワードのキャッシュ', message: 'RODC で一致しない認証はハブの DC 経由で PDC に回り、複製が届くまで転送が続く',
    blocks: [{ type: 'lanes', lanes: [{ id: 'lr', title: 'RODC', icon: S }, { id: 'lh', title: 'ハブの DC', icon: S }, { id: 'lp', title: 'PDC エミュレーター', icon: 'key-round' }],
      steps: [
        { id: 'r0', lane: 'lr', row: 0, title: '一致しない', detail: 'キャッシュがないか\n古い値' },
        { id: 'h0', lane: 'lh', row: 0, title: '一致しない', detail: 'まだ古い値' },
        { id: 'p0', lane: 'lp', row: 0, title: '一致する', detail: '新しい値' },
        { id: 'r1', lane: 'lr', row: 1, title: 'パスワードを求める', detail: 'PRP で許可された\nユーザーだけ' },
        { id: 'h1', lane: 'lh', row: 1, title: '古い値しかない' },
        { id: 'r2', lane: 'lr', row: 2, title: '転送を続ける', detail: '新しい値が届くまで' },
        { id: 'h2', lane: 'lh', row: 2, title: '新しい値が届く', detail: '通常の複製で', tone: 'ok' }],
      links: [
        { from: 'r0', to: 'h0', label: '転送', n: '1', dy: -14 }, { from: 'h0', to: 'r0', label: '成功', n: '4', dy: 14 },
        { from: 'h0', to: 'p0', label: '転送', n: '2', dy: -14 }, { from: 'p0', to: 'h0', label: '成功', n: '3', dy: 14 },
        { from: 'r1', to: 'h1', label: '複製の要求', n: '5' }, { from: 'h2', to: 'r2', label: '通常の複製' }] }] },

  { id: '30-passwords-secrets-16', title: 'パスワード フィルターの二段階の呼び出し', message: 'LSA は登録されたフィルターを 2回呼ぶ。1回目は検査、2回目は変更の通知',
    blocks: [{ type: 'lanes', lanes: [{ id: 'll', title: 'DC の LSA', icon: 'cog' }, { id: 'lf', title: '登録されたフィルター', icon: 'filter' }],
      steps: [
        { id: 'l0', lane: 'll', row: 0, title: '新しいパスワードを渡す' },
        { id: 'f0', lane: 'lf', row: 0, title: '検査する', detail: '独自のフィルター\nPassword Protection など' },
        { id: 'l1', lane: 'll', row: 1, title: '全員の合格を確かめる', detail: '1つでも不合格なら\n変更しない', tone: 'warn' },
        { id: 'l2', lane: 'll', row: 2, title: '値を保存する' },
        { id: 'f2', lane: 'lf', row: 2, title: '変更を受け取る', detail: '外部への同期などに使う' }],
      links: [
        { from: 'l0', to: 'f0', label: '検査の依頼', n: '1', dy: -14 }, { from: 'f0', to: 'l0', label: '合否', n: '2', dy: 14 },
        { from: 'l0', to: 'l1' }, { from: 'l1', to: 'l2' }, { from: 'l2', to: 'f2', label: '変更の通知', n: '3' }] }] },

  { id: '30-passwords-secrets-17', title: 'Microsoft Entra Password Protection の構成', message: 'DC のエージェントが手元のポリシーで検査し、ポリシーはプロキシ経由で取得する',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gd', title: 'DC（すべての DC に入れる）', icon: S, nodes: [
        { id: 'lsa', title: 'LSA', detail: '変更を受ける', icon: 'cog' },
        { id: 'flt', title: 'フィルター DLL', detail: '検査の入口', icon: 'filter' },
        { id: 'agt', title: 'DC エージェント サービス', detail: '手元のポリシーで検査する', icon: 'shield-check' },
        { id: 'sv', title: 'SYSVOL', detail: 'ポリシーを保存\nほかの DC へ複製', icon: 'folder' }] },
      { id: 'gp', title: 'ドメイン参加のサーバー', icon: 'monitor', nodes: [{ id: 'px', title: 'プロキシ', detail: 'DC に代わって\nインターネットへ中継する', icon: 'network' }] },
      { id: 'ge', title: 'クラウド', icon: 'cloud', nodes: [
        { id: 'ei', title: 'Microsoft Entra ID', detail: 'ポリシーを持つ', icon: 'cloud' },
        { id: 'list', title: 'ポリシーの中身', detail: 'Microsoft の全体の\n禁止の一覧と\n組織が加えた一覧', icon: 'list' }] }
    ], links: [
      { from: 'lsa', to: 'flt' }, { from: 'flt', to: 'agt' }, { from: 'agt', to: 'sv', label: '保存', n: 3 },
      { from: 'agt', to: 'px', label: '要求', n: 1 }, { from: 'px', to: 'ei', label: '中継', n: 2 }] }],
    footer: 'パスワードは DC の外へ出ない。検査は DC の中で終わり、DC はインターネットへ直接つながない', footerStrong: true },

  { id: '30-passwords-secrets-18', title: 'パスワード由来の秘密が漏れる経路と守り方', message: '5つの経路ごとに守り方があり、1つの守り方はほかの経路を防がない',
    blocks: [{ type: 'verdicts', head: ['漏れる経路', '対策（守り方）'], rows: [
      { cause: 'DC のディスクとバックアップ', detail: 'ntds.dit、IFM のメディア', icon: 'hard-drive', ok: true, verdict: 'DC を分けて守る', vdetail: 'TPM と BitLocker\nバックアップの管理者を限る' },
      { cause: '複製の権利', detail: 'Replicating Directory Changes All', icon: 'copy', ok: true, verdict: '権利を持つ主体を確かめる', vdetail: 'DC と同期のアカウントだけにする' },
      { cause: '端末のメモリー', detail: 'LSASS が持つ値', icon: 'memory-stick', ok: true, verdict: 'Credential Guard', vdetail: 'LSA を VBS で隔離する' },
      { cause: '端末のキャッシュ', detail: 'キャッシュされた検証値', icon: 'archive', ok: true, verdict: 'Protected Users', vdetail: 'キャッシュを作らせない' },
      { cause: '可逆暗号化', detail: 'Primary:CLEARTEXT', icon: 'file-warning', ok: true, verdict: '設定を無効にする', vdetail: 'ドメイン、PSO、アカウントを確かめ\nパスワードを変えてもらう' }] }] },

  { id: '30-passwords-secrets-19', title: 'パスワード ハッシュ同期で送られる値', message: 'MD4 のハッシュを PBKDF2 でもう一度ハッシュしてから TLS で送り、元の値は送らない',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gd', title: 'DC', icon: S, weight: 0.8, nodes: [{ id: 'up', title: 'unicodePwd', detail: 'MD4 の\nNT ハッシュ', icon: 'key-round' }] },
      { id: 'gs', title: 'Microsoft Entra\nConnect Sync', icon: 'refresh-cw', weight: 1.4, nodes: [
        { id: 'ag', title: '同期のエージェント', detail: '1. 受け取った値を MD4 に戻す\n2. 64バイトに広げる\n3. ユーザーごとのソルトを加える\n4. PBKDF2 にかける\n（HMAC-SHA256、1,000回）', icon: 'refresh-cw' }] },
      { id: 'gc', title: 'クラウド', icon: 'cloud', weight: 1.4, nodes: [
        { id: 'ei', title: 'Microsoft Entra ID', icon: 'cloud' },
        { id: 'ds', title: 'Microsoft Entra\nDomain Services\nを使う場合だけ', detail: 'Kerberos と NTLM のハッシュ\n（同期を無効にしたときは乱数）を\nDomain Services の公開鍵で\n守った鍵で暗号化して送る', icon: 'cloud-cog' }] }
    ], links: [
      { from: 'ag', to: 'up', label: '要求', n: 1, dy: -15 }, { from: 'up', to: 'ag', label: 'ハッシュ', n: 2, dy: 15 },
      { from: 'ag', to: 'ei', label: 'TLS', n: 3 }, { from: 'ag', to: 'ds', dash: true }] }] },

  { id: '30-passwords-secrets-20', title: '人以外のアカウントの秘密と更新する主体', message: 'krbtgt 以外の秘密は Windows が自動更新し、krbtgt は管理者がリセットの時期を決める',
    blocks: [
      { type: 'grid', groups: [{ title: 'Windows が自動更新する', tone: 'ok', cols: 5, rowHeight: 170, items: [
        { name: 'コンピューター', detail: 'メンバー自身が変える\n既定で 30日ごと', icon: 'monitor' },
        { name: 'gMSA', detail: 'DC が計算する\n既定で 30日\n作成時にだけ指定する', icon: 'user-cog' },
        { name: 'dMSA', detail: 'DC がマシン アカウントの\n資格情報から導き出す', icon: 'shield-check' },
        { name: '信頼', detail: '信頼する側の PDC が\n30日ごとに変える', icon: 'handshake' },
        { name: 'スマートカード必須の\nユーザー', detail: '期限が来たら DC が変える\n2016 の機能レベルと設定', icon: 'id-card' }] }] },
      { type: 'grid', groups: [{ title: '管理者がリセットの時期を決める',       cols: 5, rowHeight: 110, items: [
        { name: 'krbtgt', detail: '管理者がリセットする\n回復では 10時間あけて 2回', icon: 'ticket' }] }] }],
    footer: 'PSO が効くのは通常のユーザー アカウントだけで、コンピューターには効かない' }
];



