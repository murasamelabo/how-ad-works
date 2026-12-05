// 第61章 Windows LAPS の図（svgfig の型による定義）。
const S = 'server';
export const figures = [
  { id: '61-windows-laps-01', title: 'パスワードの使い回しとデバイスごとの管理', message: '使い回しは1台の侵害が全台に広がり、LAPS ならデバイスごとに分けられる',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'bad', title: '同じパスワードを使い回す', icon: 'ban', nodes: [
        { id: 'x1', title: 'デバイス1', detail: '同じパスワード', icon: 'monitor', tone: 'ng' },
        { id: 'x2', title: 'デバイス2', detail: '同じパスワード', icon: 'monitor' },
        { id: 'x3', title: 'デバイス3', detail: '同じパスワード', icon: 'monitor' },
        { id: 'nb', title: '1台の侵害が全台に広がる', detail: '同じローカル管理者の\nパスワードで他のデバイスへ入れる', icon: 'triangle-alert', tone: 'ng' }] },
      { id: 'good', title: 'Windows LAPS：デバイスごとに異なる', icon: 'shield-check', nodes: [
        { id: 'y1', title: 'デバイス1', detail: '固有のパスワード', icon: 'monitor' },
        { id: 'y2', title: 'デバイス2', detail: '固有のパスワード', icon: 'monitor' },
        { id: 'y3', title: 'デバイス3', detail: '固有のパスワード', icon: 'monitor' },
        { id: 'ng', title: '横展開を減らせる', detail: 'デバイスごとに異なるパスワードを\n生成して更新する', icon: 'shield-check', tone: 'ok' }] }
    ], links: [{ from: 'x1', to: 'x2', label: '横展開', tone: 'ng' }, { from: 'x2', to: 'x3', label: '横展開', tone: 'ng' }] }] },

  { id: '61-windows-laps-02', title: 'どの実装がパスワードを管理するか', message: 'ネイティブのポリシーが優先され、なければレガシ CSE の有無で決まる',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gq', title: '判定', icon: 'circle-help', nodes: [
        { id: 'q1', title: 'ネイティブのポリシーがあるか', detail: '', icon: 'circle-help' },
        { id: 'q2', title: 'レガシ CSE が入っているか', detail: '', icon: 'circle-help' }] },
      { id: 'gr', title: '管理する実装', icon: 'key-round', nodes: [
        { id: 'u1', title: 'ネイティブが優先', detail: 'CSP・GPO・レジストリの\nどの経路でも', icon: 'shield-check', tone: 'ok' },
        { id: 'u2', title: 'レガシに任せる', detail: 'エミュレーションは\n無効になる', icon: 'history' },
        { id: 'c3', title: 'エミュレーション', detail: 'レガシのポリシーに従う\nADへ平文で保存\n暗号化と履歴は使えない', icon: 'copy', tone: 'warn' }] }
    ], links: [{ from: 'q1', to: 'u1', label: 'ある', tone: 'ok' }, { from: 'q1', to: 'q2', label: 'ない' }, { from: 'q2', to: 'u2', label: 'ある' }, { from: 'q2', to: 'c3', label: 'ない' }] },
    { type: 'grid', groups: [{ title: '例外と非対応', tone: 'weak', cols: 2, rowHeight: 110, items: [
      { name: 'DCでは常にレガシを無視する', detail: 'Windows LAPSはDCでレガシのポリシーを使わない', icon: S },
      { name: '二重に管理させない', detail: 'レガシ CSEとWindows LAPSが同じ\nローカル アカウントを管理する構成は非対応', icon: 'ban' }] }] }] },

  { id: '61-windows-laps-03', title: 'LAPS の保存先の二者択一', message: 'デバイスの参加状態で保存先が決まり、二重保存はできない',
    blocks: [{ type: 'topology', gap: 260, groups: [
      { id: 'hd', title: '管理対象デバイス：秘密の生成・ポリシー処理・更新', icon: 'monitor', nodes: [
        { id: 'j1', title: 'AD に参加', detail: '保存先はAD', icon: 'building-2' },
        { id: 'j2', title: 'ハイブリッド参加', detail: 'ADかEntraを選ぶ', icon: 'git-merge' },
        { id: 'j3', title: 'Entra に参加', detail: '保存先はEntra', icon: 'cloud' }] },
      { id: 'st', title: '保存先', icon: 'database', nodes: [
        { id: 'sa', title: 'AD の\nコンピューター オブジェクト', detail: 'ACLと任意の暗号化\nDSRMは暗号化が必須', icon: S },
        { id: 'se', title: 'Entra の\nデバイス オブジェクト', detail: 'Entra RBAC\nDSRMは非対応', icon: 'cloud' }] }
    ], links: [{ from: 'j1', to: 'sa', label: 'ADへ保存' }, { from: 'j2', to: 'sa', label: '選べる' }, { from: 'j2', to: 'se', label: '選べる' }, { from: 'j3', to: 'se', label: 'Entraへ保存', dy: 14 }] }],
    footer: '同時に2つへ保存はできない', footerStrong: true },

  { id: '61-windows-laps-04', title: '期限管理、属性読取、復号の別能力', message: '期限管理者、属性の読取者、復号主体は別の能力である',
    caption: '期限管理者、属性の読取者、復号主体は別の能力である。期限を書けると次の更新を促せ、属性を読めると暗号文を得られるが、平文を取得するには読取と復号の両方が要る。',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'ga', title: '期限と属性に触れる主体', icon: 'users', nodes: [
        { id: 'r1', title: '期限管理者', detail: '有効期限を\n読み書きする', icon: 'clock' },
        { id: 'r2', title: '属性の読取者', detail: '暗号化された\nペイロードを読む', icon: 'eye' }] },
      { id: 'obj', title: 'コンピューター オブジェクト', icon: S, nodes: [
        { id: 'exp', title: 'msLAPS-Password\nExpirationTime', detail: '次の更新の判定に使う期限', icon: 'clock' },
        { id: 'enc', title: 'msLAPS-Encrypted\nPassword', detail: '暗号化したペイロード（機密属性）', icon: 'lock' }] },
      { id: 'gr', title: '利用する側と結果', icon: 'key-round', nodes: [
        { id: 'dv', title: 'デバイス', detail: 'ADの期限を問い合わせ\n次の処理で更新を判断', icon: 'monitor' },
        { id: 'pl', title: '平文のパスワード', detail: '読取と復号の\n両方が必要', icon: 'key-round', tone: 'ok' },
        { id: 'dc', title: '復号主体', detail: '暗号化時に指定した\n単一のSID主体', icon: 'user-check' }] }
    ], links: [{ from: 'r1', to: 'exp', label: '期限を書く' }, { from: 'exp', to: 'dv', label: '参照' }, { from: 'r2', to: 'enc', label: '読む' }, { from: 'enc', to: 'pl', label: '暗号文' }, { from: 'dc', to: 'pl', label: '復号' }] }] },

  { id: '61-windows-laps-05', title: '復号主体は暗号化した時点で決まる', message: '復号主体は、暗号文を作った時点の設定で決まる',
    blocks: [{ type: 'topology', gap: 40, groups: [
      { id: 'gc', title: '暗号文（作成した時点の復号主体）', icon: 'lock', nodes: [
        { id: 'c1', title: '古い暗号文', detail: '変更前に作成\n復号主体：Domain Admins', icon: 'lock' },
        { id: 'c2', title: '新しい暗号文', detail: '変更後に作成\n復号主体：LAPS-Decryptors', icon: 'lock' },
        { id: 'c3', title: '現在の暗号文', detail: '最新のパスワード\n復号主体：LAPS-Decryptors', icon: 'lock' }] },
      { id: 'gda', title: 'Domain Admins のメンバー\n読み取り権限を既定で持つ', icon: 'users', nodes: [
        { id: 'x11', title: '復号できる', detail: 'Success', icon: 'circle-check', tone: 'ok' },
        { id: 'x12', title: '復号できない', detail: 'Unauthorized', icon: 'circle-x', tone: 'ng' },
        { id: 'x13', title: '復号できない', detail: 'Unauthorized', icon: 'circle-x', tone: 'ng' }] },
      { id: 'gld', title: 'LAPS-Decryptors のメンバー\n読み取り権限も持つ', icon: 'users', nodes: [
        { id: 'x21', title: '復号できない', detail: 'Unauthorized', icon: 'circle-x', tone: 'ng' },
        { id: 'x22', title: '復号できる', detail: 'Success', icon: 'circle-check', tone: 'ok' },
        { id: 'x23', title: '復号できる', detail: 'Success', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'c1', to: 'c2' }, { from: 'c2', to: 'c3' }] }] },

  { id: '61-windows-laps-06', title: 'パスワード更新の処理の流れと確かめる記録', message: 'ポリシー確認、生成、保存、ローカル更新の順に処理し、別々に確かめる',
    blocks: [{ type: 'topology', gap: 250, groups: [
      { id: 'dv', title: '管理対象デバイスの処理', icon: 'monitor', nodes: [
        { id: 's1', title: '① ポリシーと条件を確認', detail: '保存先・アカウント・有効期限', icon: 'list-checks' },
        { id: 's2', title: '② 新しいパスワードを生成', detail: 'ポリシーに適合する値を検証', icon: 'key-round' },
        { id: 's3', title: '③ ディレクトリへ保存', detail: 'パスワードと有効期限', icon: 'database' },
        { id: 's4', title: '④ ローカルを更新', detail: '結果をログに記録', icon: 'refresh-cw' },
        { id: 'lc', title: 'ローカル側の記録', detail: 'ローカルの\nPasswordLastSet\nイベント10020', icon: 'monitor' }] },
      { id: 'rc', title: 'ディレクトリ側の記録', icon: 'file-text', nodes: [
        { id: 'ad', title: 'ディレクトリ（AD）', detail: 'PasswordUpdateTime\n（端末にイベント10018）', icon: S }] }
    ], links: [{ from: 's1', to: 's2' }, { from: 's2', to: 's3' }, { from: 's3', to: 's4' }, { from: 's3', to: 'ad', label: '保存', dy: -22 }, { from: 'ad', to: 's3', label: '成功', dy: 22 }, { from: 's4', to: 'lc', dash: true }] }] },

  { id: '61-windows-laps-07', title: 'DSRM のパスワードを取得する2つの経路', message: 'DC が1台でも使えれば AD から、全 DC が停止ならバックアップから取得する',
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'gq', title: '取得の経路', icon: 'route', nodes: [
        { id: 'ok', title: 'AD から取得', detail: 'どのDCの現在のDSRM\nパスワードも取得できる', icon: 'database', tone: 'ok' },
        { id: 'q', title: 'DC が1台でも使えるか', detail: '', icon: 'circle-help' }] },
      { id: 'dn', title: '全 DC が停止したとき', icon: 'server-off', nodes: [
        { id: 'm1', title: 'バックアップをマウント', detail: 'dsamain.exeを使う\n既定では入っていない', icon: 'hard-drive' },
        { id: 'm2', title: '問い合わせる', detail: 'Get-LapsADPassword に\n-Port を付ける\nInsider ビルド 27695 以降は\n-RecoveryMode も併用でき\nDC に接続せずに復号でき\nワークグループ端末でも実行できる', icon: 'terminal' },
        { id: 'm3', title: '復号主体が復号', detail: '事前に環境と\nアカウントを試験する', icon: 'key-round' }] }
    ], links: [{ from: 'q', to: 'ok', label: 'はい', tone: 'ok' }, { from: 'q', to: 'm1', label: 'いいえ' }, { from: 'm1', to: 'm2' }, { from: 'm2', to: 'm3' }] }],
    footer: '読取者と復号主体は、一般端末のヘルプデスクと分ける' },

  { id: '61-windows-laps-08', title: '通信路・ACL・暗号化の3つの層', message: '通信路の保護、取得者の制御、ペイロードの暗号化は別の層である',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gr', title: '取得する者', icon: 'user', nodes: [{ id: 'rq', title: '取得する者', detail: 'パスワードを\n取得しようとする', icon: 'user' }] },
      { id: 'l1', title: '外側から順に重なる3つの層', icon: 'layers', nodes: [
        { id: 'n1', title: '通信路の保護', detail: 'TLS・暗号化したLDAP', icon: 'lock-keyhole' },
        { id: 'n2', title: '取得者の制御', detail: 'ADのACLと機密属性', icon: 'lock' },
        { id: 'n3', title: 'ペイロードの暗号化', detail: '復号主体だけが復号', icon: 'key-round' },
        { id: 'pw', title: '保存されたパスワード', detail: '暗号化したペイロード\nmsLAPS-EncryptedPassword', icon: 'database', tone: 'ok' }] }
    ], links: [{ from: 'rq', to: 'n1', label: '取得' }, { from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3' }, { from: 'n3', to: 'pw' }] }],
    footer: 'どれか1つでは不十分：PAW・JIT／JEA、読取者と復号主体のグループ、バックアップの保護も別の層である', footerStrong: true },

  { id: '61-windows-laps-09', title: '事後認証のリセットの流れ', message: '認証に使われると、猶予のあとに設定した動作でパスワードを更新する',
    caption: '管理対象のローカル管理者アカウントが認証に使われると、猶予のあとに、設定した動作でパスワードを更新する。下の枠は動作の値ごとの内容で、既定は3である。',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'fl', title: '事後認証のリセットの流れ', icon: 'workflow', nodes: [
        { id: 'c1', title: '認証に使われる', detail: '管理対象のローカル\n管理者アカウント', icon: 'user-cog' },
        { id: 'c2', title: '猶予', detail: 'PostAuthenticationResetDelay\n既定は24時間、0〜24時間', icon: 'timer' },
        { id: 'c3', title: '動作', detail: 'PostAuthenticationActions\n既定は3', icon: 'settings' }] },
      { id: 'act', title: '動作の段階', icon: 'list-checks', nodes: [
        { id: 'a1', title: '1　リセット', detail: 'パスワードを変えるだけ\nセッションは終わらない', icon: 'refresh-cw' },
        { id: 'a3', title: '3　既定', detail: 'リセットし、対話型セッションを終了\nSMBセッションを削除\n（対話型に2分の警告）', icon: 'log-out', tone: 'ok' },
        { id: 'a5', title: '5　再起動', detail: 'リセットして\n1分後に再起動', icon: 'power' },
        { id: 'a11', title: '11　プロセスも終了', detail: '3に加えて残りのプロセスも終了\n（24H2／2025以降）', icon: 'x' }] }
    ], links: [{ from: 'c1', to: 'c2', label: '検出' }, { from: 'c2', to: 'c3', label: '経過' }] }] },

  { id: '61-windows-laps-10', title: 'OS の巻き戻しの検出', message: 'スナップショットから戻すと食い違いが出るので、バージョンを比べて検出する',
    caption: 'VM のスナップショットから戻すと、デバイスのパスワードが古く、AD には新しいパスワードがある食い違いが起きる。処理周期ごとにローカルと AD のバージョンを比べ、一致しなければすぐに更新する。',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'n1', title: '通常', icon: 'circle-check', nodes: [
        { id: 'l1', title: 'デバイス', detail: 'パスワード: 新しい\nバージョン: B', icon: 'monitor' },
        { id: 'a1', title: 'AD', detail: 'パスワード: 新しい\nバージョン: B', icon: S }] },
      { id: 'n2', title: 'スナップショットから復元', icon: 'history', nodes: [
        { id: 'l2', title: 'デバイス', detail: 'パスワード: 古い\nバージョン: A', icon: 'monitor', tone: 'ng' },
        { id: 'a2', title: 'AD', detail: 'パスワード: 新しい\nバージョン: B', icon: S }] },
      { id: 'n3', title: '処理周期の比較', icon: 'git-compare', nodes: [
        { id: 'cm', title: 'バージョンを比較', detail: '一致しなければすぐに更新する\n前提：ADへ保存している\nコンピューター アカウントが\nADへ認証できる', icon: 'refresh-cw', tone: 'ok' }] }
    ], links: [{ from: 'l1', to: 'a1', label: '同じ', dash: true }, { from: 'l2', to: 'a2', label: '食い違い', dash: true }, { from: 'l1', to: 'l2', label: '復元' }, { from: 'l2', to: 'cm' }, { from: 'a2', to: 'cm' }] }] }
];
