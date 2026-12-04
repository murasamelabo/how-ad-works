// 第33章 対話型ログオンの図（svgfig の型による定義）。中身は diagrams/src/33-interactive-logon.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '33-interactive-logon-05', title: '認証、ログオンの許可、認可の3つの判断', message: '認証は DC、ログオンの許可は端末、認可はリソースが判断する',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'g1', title: '認証', icon: 'key-round', nodes: [
        { id: 'dc', title: 'DC', detail: 'ドメイン アカウントの\n資格情報を確かめる', icon: S },
        { id: 'x1', title: '失敗の例', detail: 'パスワードの誤り', icon: 'circle-x', tone: 'ng' }] },
      { id: 'g2', title: 'ログオンの許可', icon: 'log-in', nodes: [
        { id: 'pc', title: '端末', detail: 'ユーザー権利を評価し\nトークンを作る', icon: 'monitor' },
        { id: 'x2', title: '失敗の例', detail: '「ローカルログオンを拒否」が\n適用される', icon: 'circle-x', tone: 'ng' }] },
      { id: 'g3', title: '認可', icon: 'shield-check', nodes: [
        { id: 'res', title: 'リソース（ファイル）', detail: 'DACL と見比べて\n操作を許す', icon: 'file-text' },
        { id: 'x3', title: '失敗の例', detail: 'DACL が読み取りを\n許可しない', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'dc', to: 'pc', label: '認証成功', n: 1 }, { from: 'pc', to: 'res', label: 'トークン', n: 2 }] }],
    footer: 'DC の認証が成功しても、端末が拒否すればログオンは成立しない。DC のログには成功の 4768 が残り、拒否の 4625 は端末のログに残る', footerStrong: true },

  { id: '33-interactive-logon-01', title: '入力からシェル起動まで', message: 'Winlogon が集めた資格情報を LSA が検証し、LSA が作ったトークンでシェルが動く',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gu', title: '入力の経路', icon: 'log-in', nodes: [
        { id: 'user', title: '利用者', detail: '資格情報を入力', icon: 'user' },
        { id: 'logonui', title: 'LogonUI', detail: 'Credential Provider が\n資格情報を集める', icon: 'layout-panel-top' },
        { id: 'winlogon', title: 'Winlogon', detail: '安全なログオン経路で\nセッションを調整', icon: 'shield' }] },
      { id: 'lsa', title: 'LSA（資格情報の検証と、\nログオン セッションの管理）', icon: 'cog', nodes: [
        { id: 'pkg', title: '認証パッケージ', detail: '主体とユーザー権利を\n検証する', icon: 'key-round' },
        { id: 'tok', title: 'トークン', detail: 'セッションと\nトークンを作る', icon: 'ticket' }] },
      { id: 'gs', title: '実行', icon: 'play', nodes: [{ id: 'shell', title: 'ユーザー シェル', detail: 'Windows トークンで\n実行される', icon: 'terminal' }] }
    ], links: [
      { from: 'user', to: 'logonui', label: '入力', n: 1 }, { from: 'logonui', to: 'winlogon', label: '資格情報', n: 2 },
      { from: 'winlogon', to: 'pkg', label: '渡す', n: 3 }, { from: 'pkg', to: 'tok', label: '成功', n: 4 }, { from: 'tok', to: 'shell', n: 5 }] }],
    footer: 'Credential Provider はトークンを発行しない。セキュリティを強制するのは LSA と認証パッケージである', footerStrong: true },

  { id: '33-interactive-logon-06', title: 'SAS が作る信頼された経路', message: 'SAS は Winlogon が受け取り、アプリケーションが描いた画面の入力は LSA を通らない',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'trust', title: 'SAS を使う：\n信頼されたログオン経路', icon: 'shield-check', nodes: [
        { id: 'u1', title: '利用者', detail: 'Ctrl+Alt+Delete を押す', icon: 'user' },
        { id: 'wl', title: 'Winlogon', detail: 'SAS を受けて\nLogonUI を起動する', icon: 'shield' },
        { id: 'ls', title: 'LSA', detail: '認証パッケージで\n検証する', icon: 'cog' }] },
      { id: 'fake', title: 'SAS を使わない：\nアプリケーションが描いたサインイン画面', icon: 'shield-alert', nodes: [
        { id: 'u2', title: '利用者', detail: 'パスワードを入力', icon: 'user' },
        { id: 'app', title: 'アプリケーション', detail: '通常のユーザー デスクトップに\n画面を描く', icon: 'app-window' },
        { id: 'none', title: 'Winlogon と LSA', icon: 'cog', tone: 'ng' }] }
    ], links: [
      { from: 'u1', to: 'wl', label: 'SAS', n: 1 }, { from: 'wl', to: 'ls', label: '資格情報を渡す', n: 2 },
      { from: 'u2', to: 'app', label: '入力', n: 1 }, { from: 'app', to: 'none', label: '入力は通らない', dash: true }] }],
    footer: 'デスクトップの分離では防げないもの：信頼された経路の内側で動く悪意ある Credential Provider、侵害された信頼コンポーネント\n偽の画面への利用者自身の入力、端末への物理的な侵害' },

  { id: '33-interactive-logon-07', title: 'アプリケーションと LSA の分担', message: 'アプリケーションは SSPI を呼ぶだけで、認証データは LSA が作る',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'ga', title: '呼び出し側', icon: 'monitor', nodes: [{ id: 'app', title: 'アプリケーション', detail: 'SSPI を呼ぶだけ', icon: 'app-window' }] },
      { id: 'lsa', title: 'LSA（lsass.exe）', icon: 'cog', nodes: [
        { id: 'store', title: 'ログオン セッションの\n資格情報', detail: 'TGT など\nLSASS がメモリーに持つ', icon: 'database' },
        { id: 'pkg', title: 'Kerberos・NTLM の\nパッケージ', detail: '認証データを作る\nNegotiate が使えるほうを選ぶ', icon: 'key-round' }] },
      { id: 'gs', title: '送り先', icon: S, nodes: [{ id: 'srv', title: 'サーバー', detail: 'LDAP・SMB・HTTP など', icon: S }] }
    ], links: [{ from: 'app', to: 'pkg', label: 'SSPI', n: 1 }, { from: 'store', to: 'pkg', label: '元にする', n: 2, dx: -40 }, { from: 'pkg', to: 'srv', label: '認証データ', n: 3 }] }],
    footer: '画面から集めたパスワードを、アプリケーションが各サーバーへ送り直すのではない。認証データは LSA が、ログオン セッションに保持された資格情報から作る', footerStrong: true },

  { id: '33-interactive-logon-08', title: 'ユーザー SID、ログオン ID、セッション番号', message: '同じユーザー SID でもログオン セッションは複数でき、それぞれにログオン ID がある',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'gs', title: 'アカウント', icon: 'user', nodes: [{ id: 'sid', title: 'ユーザー SID', detail: 'アカウントを区別する', icon: 'id-card' }] },
      { id: 'gl', title: 'ログオン セッション', icon: 'log-in', nodes: [
        { id: 'c1', title: '対話型ログオン', detail: '例：0x580c7', icon: 'monitor' },
        { id: 'c2', title: '昇格したプロセス', detail: '昇格していないものとは別', icon: 'shield-alert' },
        { id: 'c3', title: 'サービスの起動', detail: '別の認証コンテキストを持ち得る', icon: 'cog' },
        { id: 'c4', title: '別資格情報での接続', detail: '別の認証コンテキストを持ち得る', icon: 'network' }] }
    ], links: ['c1', 'c2', 'c3', 'c4'].map(c => ({ from: 'sid', to: c, label: 'ログオン ID' })) }],
    footer: 'セッション番号（RDP など）は、デスクトップの表示と接続を区別する。ログオン ID とも、ユーザー SID とも別の識別子である' },

  { id: '33-interactive-logon-09', title: 'トークンの中身と出どころ', message: 'グループ SID と特権は、ディレクトリ、リソース側、端末の出どころからトークンに加わる',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'ad', title: 'ディレクトリから得る', icon: 'database', nodes: [
        { id: 'gg', title: 'グローバル グループ', detail: '利用者のドメインの\nDC が知っている', icon: 'users' },
        { id: 'ug', title: 'ユニバーサル グループ', detail: 'ほかのドメインのものは\nGC が必要になる', icon: 'users' }] },
      { id: 'gt', title: 'トークン', icon: 'ticket', nodes: [{ id: 'tok', title: 'トークン', detail: 'ユーザー SID\nグループ SID\n特権\nログオン種別の特殊 SID\n所有者\n既定 DACL', icon: 'ticket' }] },
      { id: 'gr', title: 'リソース側と端末で加わる', icon: 'plus', nodes: [
        { id: 'dl', title: 'ドメイン ローカル グループ', detail: 'リソース側で加わる', icon: 'users' },
        { id: 'lg', title: 'ローカル グループ', detail: '端末で加わる\nAdministrators など', icon: 'users' },
        { id: 'pr', title: '特権', detail: '端末で加わる\nローカル ポリシーから得る', icon: 'key-round' }] }
    ], links: [{ from: 'gg', to: 'tok' }, { from: 'ug', to: 'tok' }, { from: 'dl', to: 'tok' }, { from: 'lg', to: 'tok' }, { from: 'pr', to: 'tok' }] }] },

  { id: '33-interactive-logon-03', title: 'ローカル ログオンとドメイン ログオンの検証先', message: 'ローカル アカウントは端末の SAM で、ドメイン アカウントは DC の KDC で確かめる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'loc', title: 'コンピューター名を付けると：\n端末の SAM で確かめる', icon: 'monitor', nodes: [
        { id: 'lu', title: '利用者', detail: 'client01\\ユーザー名', icon: 'user' },
        { id: 'msv', title: 'MSV1_0', detail: 'SAM の記録と\n見比べる', icon: 'key-round' },
        { id: 'sam', title: '端末の SAM', detail: 'DC は使わない', icon: 'database' }] },
      { id: 'dom', title: 'ドメイン名を付けると：\nDC に届けば DC で確かめる', icon: S, nodes: [
        { id: 'du', title: '利用者', detail: 'AD\\ユーザー名', icon: 'user' },
        { id: 'krb', title: 'Kerberos', detail: 'DC を探して\nAS 要求を送る', icon: 'ticket' },
        { id: 'dcs', title: 'DC', detail: 'KDC が検証して\nTGT を返す', icon: S }] }
    ], links: [
      { from: 'lu', to: 'msv', label: '資格情報', n: 1, dx: -50 }, { from: 'msv', to: 'sam', label: '検証', n: 2, dx: -50 },
      { from: 'du', to: 'krb', label: '資格情報', n: 1, dx: -50 }, { from: 'krb', to: 'dcs', label: 'AS 要求', n: 2, dx: -50 }] }],
    footer: 'どちらの場合も、ログオンの可否は端末が判断する。認証の成功、ログオン セッションの作成、リソースへのアクセスは別の段階である' },

  { id: '33-interactive-logon-10', title: 'コンピューターとユーザーの2つの認証', message: 'コンピューターは Netlogon、ユーザーは Kerberos の AS 交換で、別々に DC に認証される',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'cg', title: 'コンピューターの認証：\n利用者がサインインする前から使う', icon: 'monitor', nodes: [
        { id: 'pc', title: 'コンピューター', detail: '自分のアカウントの\n資格情報を使う', icon: 'monitor' },
        { id: 'dc1', title: 'DC', detail: 'ドメインの SID と\nユーザー権利を返す', icon: S },
        { id: 'x1', title: '壊れる例', detail: 'コンピューター アカウントの\n共有秘密', icon: 'circle-x', tone: 'ng' }] },
      { id: 'ug', title: 'ユーザーの認証：\nサインインする利用者の認証', icon: 'user', nodes: [
        { id: 'usr', title: 'ユーザー', detail: 'パスワードなどの\n資格情報を使う', icon: 'user' },
        { id: 'kdc', title: 'KDC', detail: 'ユーザーを検証して\nTGT を返す', icon: S },
        { id: 'x2', title: '壊れる例', detail: 'アカウント ロックアウト\nスマートカードの証明書マッピング', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'pc', to: 'dc1', label: 'セキュア チャネル', n: 1, dx: -50 }, { from: 'usr', to: 'kdc', label: 'AS 要求', n: 2, dx: -50 }] }],
    footer: '2つの認証は、資格情報が別々に保存され、別々に失敗する。片方を解決しても、もう片方は解決しない', footerStrong: true },

  { id: '33-interactive-logon-11', title: 'ドメイン ログオンで DC を探して検証する流れ', message: '端末は DNS で DC を探し、AS 要求で TGT を受け取ってトークンを作る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'dns', title: 'DNS サーバー', icon: 'globe' }, { id: 'pc', title: '端末', icon: 'monitor' }, { id: 'dc', title: 'DC', icon: S }],
      steps: [
        { id: 'dns0', lane: 'dns', row: 0, title: 'SRV レコードを返す', detail: 'AD が DNS に登録した\nDC の情報' },
        { id: 'pc0', lane: 'pc', row: 0, title: 'DC を探す', detail: '対象ドメインの DC を\nDNS で引く' },
        { id: 'pc1', lane: 'pc', row: 1, title: 'AS 要求を送る', detail: '秘密に基づく事前認証を\n含める' },
        { id: 'dc1', lane: 'dc', row: 1, title: 'KDC が検証する', detail: '成功すると TGT と\nセッション鍵を返す' },
        { id: 'pc2', lane: 'pc', row: 2, title: 'トークンを作る', detail: 'ローカルの権利と特権を\n適用する', tone: 'ok' }],
      links: [
        { from: 'pc0', to: 'dns0', label: '問い合わせ', n: '1', dy: -14 }, { from: 'dns0', to: 'pc0', label: '答え', n: '2', dy: 14 },
        { from: 'pc1', to: 'dc1', label: 'AS 要求', n: '3', dy: -14 }, { from: 'dc1', to: 'pc1', label: 'TGT', n: '4', dy: 14 },
        { from: 'pc0', to: 'pc1' }, { from: 'pc1', to: 'pc2' }] }] },

  { id: '33-interactive-logon-02', title: 'オンラインとオフライン', message: 'DC に届けば DC が認証し、届かなければ端末のキャッシュで見比べる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g1', title: '端末：入口', icon: 'monitor', nodes: [
        { id: 'who', title: '利用者', detail: '資格情報を提示', icon: 'user' },
        { id: 'reach', title: 'DC に届くか', icon: 'circle-help' },
        { id: 'count', title: '保持する件数', detail: 'ポリシーで決まる\n既定は 10件', icon: 'hash' }] },
      { id: 'g2', title: '端末：検証と結果', icon: 'route', nodes: [
        { id: 'ask', title: 'DC に照会', detail: 'ドメイン認証を\n要求する', icon: 'send' },
        { id: 'token', title: 'トークン作成', detail: '端末がローカルの\n権利を評価して作る', icon: 'ticket', tone: 'ok' },
        { id: 'cache', title: 'キャッシュ確認', detail: 'キャッシュがあれば見比べる\n新しい TGT は得ない', icon: 'archive' }] },
      { id: 'g3', title: 'ドメインの DC', icon: S, nodes: [
        { id: 'dcn', title: 'DC で認証', detail: 'Kerberos なら\nTGT を新規発行', icon: S },
        { id: 'deny', title: 'DC が拒否', detail: '誤りと判定するとキャッシュには\n回らない', icon: 'circle-x', tone: 'ng' }] }
    ], links: [
      { from: 'who', to: 'reach' }, { from: 'reach', to: 'ask', label: '届く' }, { from: 'reach', to: 'cache', label: '届かない' },
      { from: 'count', to: 'cache', dash: true }, { from: 'ask', to: 'dcn', label: '照会' }, { from: 'dcn', to: 'deny', label: '誤り' },
      { from: 'ask', to: 'token', label: '認証成功', dx: -50 }, { from: 'cache', to: 'token', label: '確認成功', dx: -50 }] }] },

  { id: '33-interactive-logon-12', title: 'オフラインで古いパスワードが通る理由', message: '切断中の端末のキャッシュは変わらず、DC に届くと同じパスワードが拒否される',
    blocks: [{ type: 'lanes', lanes: [{ id: 'dc', title: 'DC', icon: S }, { id: 'pc', title: '端末', icon: 'monitor' }],
      steps: [
        { id: 'dc0', lane: 'dc', row: 0, title: 'パスワードをリセット', detail: '管理者が DC で\nリセットする' },
        { id: 'pc0', lane: 'pc', row: 0, title: 'ネットワークから切断', detail: 'キャッシュは\nリセット前の情報のまま' },
        { id: 'dc1', lane: 'dc', row: 1, title: '関与しない', detail: 'DC には\n問い合わせない' },
        { id: 'pc1', lane: 'pc', row: 1, title: 'オフラインでサインイン', detail: '古いパスワードが\nキャッシュで通る', tone: 'warn' },
        { id: 'dc2', lane: 'dc', row: 2, title: 'DC が拒否', detail: '新しいパスワードで判定\n（0xC000006A）', tone: 'ng' },
        { id: 'pc2', lane: 'pc', row: 2, title: 'つなぎ直してサインイン', detail: '同じ古いパスワードを\n入力する' }],
      links: [
        { from: 'dc0', to: 'pc0', label: '変更は届かない', dash: true }, { from: 'dc0', to: 'dc1' }, { from: 'dc1', to: 'dc2' }, { from: 'pc0', to: 'pc1' }, { from: 'pc1', to: 'pc2' },
        { from: 'pc2', to: 'dc2', label: '古いパスワード', n: '1', dy: -14 }, { from: 'dc2', to: 'pc2', label: '拒否', n: '2', dy: 14 }] }],
    footer: 'キャッシュが更新されるのは、ネットワークに戻り、DC に届く状態でサインインに成功したとき' },

  { id: '33-interactive-logon-04', title: 'ロック・切断とログオフで残るもの', message: 'ロックと RDP の切断ではセッションが残ることがあり、ログオフでは破棄される',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'go', title: '操作', icon: 'mouse-pointer-click', nodes: [
        { id: 'lock', title: 'ロック', detail: '画面ロックと無操作ロック\n入力と表示を保護する', icon: 'lock' },
        { id: 'disc', title: 'RDP の切断', detail: '接続だけを終了する', icon: 'unplug' },
        { id: 'out', title: 'ログオフ', detail: '利用者のプロセスを\n終了する', icon: 'log-out' }] },
      { id: 'gr', title: 'ログオン セッション', icon: 'layers', nodes: [
        { id: 'kept', title: 'セッションが残る', detail: 'プロセス、開いたファイル\n既存のネットワーク セッション\n資格情報、チケット\nが残ることがある', icon: 'circle-check' },
        { id: 'ended', title: 'セッションを破棄', detail: '最後のトークンの参照が\nなくなると消える', icon: 'circle-x', tone: 'ng' }] },
      { id: 'gn', title: '補足', icon: 'info', nodes: [
        { id: 'unl', title: 'ロックの解除', detail: '動作中のプロセスのトークンが\n作り直される保証はない', icon: 'lock-open' },
        { id: 'rds', title: '切断したセッション', detail: 'RDS の既定では\n無期限に保たれる', icon: 'clock' },
        { id: 'other', title: '別の端末', detail: 'のセッションとチケットは\n別に残る', icon: 'monitor' }] }
    ], links: [
      { from: 'lock', to: 'kept' }, { from: 'disc', to: 'kept' }, { from: 'out', to: 'ended' },
      { from: 'kept', to: 'unl', dash: true }, { from: 'kept', to: 'rds', dash: true }, { from: 'ended', to: 'other', label: '影響なし', dash: true }] }] },

  { id: '33-interactive-logon-14', title: 'UAC が分ける2つのトークン', message: '通常のプロセスはフィルター済みトークン、昇格したプロセスは完全なトークンを使う',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gp', title: 'プロセス', icon: 'app-window', nodes: [
        { id: 'p1', title: '通常のプロセス', detail: '昇格していない\nPowerShell など', icon: 'terminal' },
        { id: 'pr', title: 'UAC の確認', detail: '安全なデスクトップに表示\n管理者：同意の確認\n標準ユーザー：資格情報の確認', icon: 'shield-alert' },
        { id: 'p2', title: '昇格したプロセス', detail: 'タスク マネージャーの\nElevated 列が Yes', icon: 'terminal' }] },
      { id: 'gt', title: 'トークン', icon: 'ticket', nodes: [
        { id: 't1', title: 'フィルター済みトークン', detail: 'Administrators の SID は拒否専用\n整合性レベルは Medium（S-1-16-8192）\nIsInRole(Administrator) は False', icon: 'ticket' },
        { id: 'same', title: '同じユーザー SID', detail: 'Administrators SID の扱い、特権、\n整合性レベルが異なる', icon: 'id-card' },
        { id: 't2', title: '完全なトークン', detail: 'Administrators の SID は有効\n整合性レベルは High（S-1-16-12288）\nIsInRole(Administrator) は True', icon: 'ticket' }] }
    ], links: [
      { from: 'p1', to: 'pr', label: '昇格を求める', n: 1, dx: -40 }, { from: 'pr', to: 'p2', label: '承認', n: 2, dx: -40 },
      { from: 't1', to: 'same', dash: true }, { from: 'same', to: 't2', dash: true },
      { from: 'p1', to: 't1', label: '使う' }, { from: 'p2', to: 't2', label: '使う' }] }] },

  { id: '33-interactive-logon-13', title: 'スマートカード ログオンで確かめる場所', message: 'PIN は端末、証明書の検証は DC、KDC 証明書はクライアントが確かめる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'pc', title: '利用者の端末', icon: 'monitor' }, { id: 'dc', title: 'DC（KDC）', icon: S }],
      steps: [
        { id: 'pc0', lane: 'pc', row: 0, title: 'PIN を確かめる', detail: 'カードまたは鍵プロバイダーが\n秘密鍵の使用を許可する', tone: 'warn' },
        { id: 'pc1', lane: 'pc', row: 1, title: 'AS 要求を送る', detail: 'PKINIT（公開鍵事前認証）\nのデータ' },
        { id: 'dc1', lane: 'dc', row: 1, title: '証明書を検証する', detail: '信頼・用途・失効の確認\nアカウントへの対応付け', tone: 'warn' },
        { id: 'pc2', lane: 'pc', row: 2, title: 'KDC 証明書を確かめる', detail: '信頼チェーン、有効期限\n失効、用途、ドメイン名', tone: 'warn' },
        { id: 'dc2', lane: 'dc', row: 2, title: 'AS 応答を返す' }],
      links: [{ from: 'pc0', to: 'pc1' }, { from: 'pc1', to: 'dc1', label: 'PKINIT', n: '1' }, { from: 'dc2', to: 'pc2', label: 'AS 応答', n: '2' }, { from: 'pc1', to: 'pc2' }] }] },

  { id: '33-interactive-logon-15', title: 'Credential Guard と LSA 保護が守るもの', message: 'Credential Guard は資格情報を VBS で隔離し、LSA 保護は LSASS を保護プロセスで起動する',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'cg', title: 'Credential Guard：VBS で、一部のドメイン資格情報を\n通常の OS 環境から分離する', icon: 'shield-check', nodes: [
        { id: 'a1', title: '攻撃', detail: 'LSASS のメモリーを読んで\n資格情報を直接得る', icon: 'bug', tone: 'ng' },
        { id: 'iso', title: '隔離された資格情報', detail: 'NTLM ハッシュ、Kerberos TGT など\n通常の OS 環境から分離する', icon: 'lock-keyhole' },
        { id: 'no', title: '守らないもの', detail: '認可された操作の代行\nDC の AD データベース\nSAM のローカル アカウント', icon: 'ban' }] },
      { id: 'ppl', title: 'LSA 保護（RunAsPPL）：\nLSASS を保護されたプロセスとして起動する', icon: 'shield', nodes: [
        { id: 'a2', title: '攻撃', detail: '信頼されないコードの注入\nプロセスのメモリーのダンプ', icon: 'bug', tone: 'ng' },
        { id: 'ls', title: 'LSASS', detail: '保護されたプロセスとして起動する\nLSA に読み込むプラグインには\nMicrosoft の署名が必要', icon: 'cog' }] }
    ], links: [{ from: 'a1', to: 'iso', label: '直接得るリスクを減らす', dash: true, dx: -40 }, { from: 'a2', to: 'ls', label: '防ぐ', dash: true, dx: -40 }] }],
    footer: '2つは別の機能で、補い合う。Windows Server 2025 の既定の有効化は、ドメイン参加の非 DC が対象（DC は対象外）' },

  { id: '33-interactive-logon-16', title: 'ログオンの種類とその意味', message: '4624 と 4625 の Logon Type は、2 が対話型、3 がネットワーク、7 がロック解除',
    blocks: [{ type: 'grid', groups: [{ title: '主な Logon Type', cols: 3, rowHeight: 130, items: [
      { name: '2 Interactive', detail: 'コンピューターでの\n対話型のログオン', icon: 'monitor' },
      { name: '3 Network', detail: 'ネットワークからのログオン\n（共有への接続など）', icon: 'network' },
      { name: '7 Unlock', detail: 'ワークステーションの\nロック解除', icon: 'lock-open' },
      { name: '10 RemoteInteractive', detail: 'リモート デスクトップでの\nログオン', icon: 'monitor-smartphone' },
      { name: '11 CachedInteractive', detail: '端末に保存した資格情報での\nログオン（DC には問い合わせない）', icon: 'archive' },
      { name: '画面の見た目と種類は\n一対一ではない', detail: '権利による拒否は経路で\n7 にも 2 にもなる。理由は\nFailure Reason と Status で読む', icon: 'info' }] }] }] }
];


