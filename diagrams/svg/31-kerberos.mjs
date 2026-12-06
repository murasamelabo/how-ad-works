// 第31章 Kerberos の図（svgfig の型による定義）。中身は diagrams/src/31-kerberos.mjs と同じ。
const S = 'server';
const M = 'monitor';
const K = 'key-round';
export const figures = [
  { id: '31-kerberos-35', title: 'NTLM と Kerberos が本人を確かめる経路の違い', message: 'NTLM はサービスが DC に検証を任せ、Kerberos はサービスがチケットを自分で確かめる',
    blocks: [{ type: 'topology', groups: [
      { id: 'gn', title: 'NTLM：サービスが\n検証を DC に任せる', icon: 'lock', nodes: [
        { id: 'n1', title: 'クライアント', detail: 'パスワード由来の秘密で\nチャレンジへの応答を作る', icon: M },
        { id: 'n2', title: 'サービス', detail: '応答を自分では検証せず\nDC に検証を任せる', icon: S },
        { id: 'n3', title: 'DC', detail: 'AD DS にある秘密を使って\n応答を検証する', icon: S }] },
      { id: 'gk', title: 'Kerberos：サービスが\nチケットを自分で確かめる', icon: K, nodes: [
        { id: 'k1', title: 'KDC（DC）', detail: 'サービス宛てのチケットと\nセッション鍵を発行する', icon: S },
        { id: 'k2', title: 'クライアント', detail: 'チケットを取得して\n保持し、再利用する', icon: M },
        { id: 'k3', title: 'サービス', detail: '自分の鍵でチケットを\n復号して確かめる', icon: S }] }
    ], links: [
      { from: 'n1', to: 'n2', label: 'チャレンジと応答', bi: true }, { from: 'n2', to: 'n3', label: '認証のたびに検証を依頼', bi: true },
      { from: 'k2', to: 'k1', label: 'チケットの要求と発行', bi: true }, { from: 'k2', to: 'k3', label: 'チケットと認証子を提示' }] }],
    footer: 'Kerberos は接続のたびに DC へ確認しないが、追加の PAC 検証が要る受信では、サービスが DC に照会する' },

  { id: '31-kerberos-04', title: 'クライアント、KDC、対象のサービスとチケットの順序', message: 'AS 交換、TGS 交換、AP 交換の順に進み、AP 交換の相手は KDC ではなくサービス',
    blocks: [{ type: 'topology', groups: [
      { id: 'dc', title: 'ドメイン コントローラー（DC）', icon: S, nodes: [
        { id: 'kdc', title: 'KDC', detail: 'AS：TGT を発行\nTGS：サービスチケットを発行', icon: K },
        { id: 'adds', title: 'AD DS', detail: 'アカウントと鍵', icon: 'database' }] },
      { id: 'pc', title: 'クライアント', icon: M, nodes: [
        { id: 'kc', title: 'Kerberos クライアント', detail: 'TGT とサービスチケットを\n取得して保持する', icon: 'ticket' },
        { id: 'app', title: 'アプリケーション', detail: 'サービスチケットを\n相手に提示する', icon: 'terminal' }] },
      { id: 'sv', title: 'サービスを動かすサーバー', icon: S, nodes: [
        { id: 'svc', title: '対象のサービス', detail: 'チケットを復号して\n利用者を確認する', icon: 'settings' },
        { id: 'res', title: 'リソース', detail: 'アクセス許可は\nACL で別に評価する', icon: 'folder' }] }
    ], links: [
      { from: 'kc', to: 'kdc', label: 'AS 交換', n: '1', bi: true, dy: -14 }, { from: 'kc', to: 'kdc', label: 'TGS 交換', n: '2', bi: true, dy: 14 },
      { from: 'app', to: 'svc', label: 'AP 交換', n: '3' }, { from: 'kc', to: 'app', label: 'SSPI' }, { from: 'kdc', to: 'adds', label: '参照' }, { from: 'svc', to: 'res', label: '認可' }] }],
    footer: 'リソースへのアクセスは、サービスが ACL で別に評価する' },

  { id: '31-kerberos-38', title: 'KDC に長期鍵を集める仕組み', message: 'クライアントとサービスは KDC とだけ長期鍵を共有し、互いに事前の共有鍵は持たない',
    blocks: [{ type: 'topology', gap: 250, groups: [
      { id: 'gk', title: 'KDC', icon: S, nodes: [{ id: 'kdc', title: 'KDC（鍵配布センター）', detail: '利用者とサービスの長期鍵を、\nどちらも持つ\n短期のセッション鍵を作り、\nチケットと応答で双方へ渡す', icon: K }] },
      { id: 'gm', title: '鍵を共有する相手', icon: 'users', nodes: [
        { id: 'cl', title: 'クライアント', detail: '利用者の長期鍵を持つ\n（パスワードから作る）', icon: M },
        { id: 'sv', title: 'サービス', detail: 'サービスの長期鍵を持つ', icon: S }] }
    ], links: [{ from: 'kdc', to: 'cl', label: '利用者の長期鍵を共有' }, { from: 'kdc', to: 'sv', label: 'サービスの長期鍵を共有' }, { from: 'cl', to: 'sv', label: '事前に共有する鍵はない', dash: true }] }],
    footer: '全員が互いに鍵を共有すると、n 人で n(n−1)/2組になる。KDC に集めると、n 本で済む', footerStrong: true },

  { id: '31-kerberos-39', title: 'KDC の2つの役割と、参照する AD DS の情報', message: 'KDC は AS と TGS の2つの役割を持ち、どちらも AD DS の情報を参照する',
    blocks: [{ type: 'topology', groups: [
      { id: 'gc', title: 'クライアント', icon: M, nodes: [{ id: 'cl', title: 'クライアント', detail: 'TGT を得て、\nサービスチケットを求める', icon: M }] },
      { id: 'gk', title: 'KDC（DC で動く）', icon: K, nodes: [
        { id: 'as', title: 'AS（認証サービス）', detail: '初期認証に基づいて\nTGT を発行する', icon: K },
        { id: 'tgs', title: 'TGS（チケット発行）', detail: 'TGT と認証子を検証し\nサービスチケットを発行する', icon: 'ticket' }] },
      { id: 'ga', title: 'ドメイン コントローラー（DC）', icon: S, nodes: [{ id: 'adds', title: 'AD DS', detail: 'アカウントの状態と鍵\nSPN の所有者\nグループの所属\n信頼とポリシー', icon: 'database' }] }
    ], links: [{ from: 'cl', to: 'as', label: 'AS 交換', n: '1', bi: true }, { from: 'cl', to: 'tgs', label: 'TGS 交換', n: '2', bi: true }, { from: 'as', to: 'adds', dash: true }, { from: 'tgs', to: 'adds', dash: true }] }],
    footer: 'KDC はすべての DC で動き、ドメインの AD DS をアカウントのデータベースとして使う' },

  { id: '31-kerberos-13', title: 'アクセスできないときに処理が止まる5つの場所', message: '成功までの 5つの段階のどこで止まっても、利用者には同じ「アクセス拒否」に見える',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '処理が止まる場合', steps: [
      { title: 'AS 交換', detail: 'TGT を受け取る' }, { title: 'TGS 交換', detail: 'サービスチケットを\n受け取る' }, { title: 'AP 交換', detail: 'サービスが\nチケットを復号する' },
      { title: 'PAC の検証', detail: 'サービスが\nPAC の署名を確かめる' }, { title: 'ACL の評価', detail: 'サービスがリソースの\nACL を評価する' }],
      responses: [
        { title: '① 認証の失敗', detail: 'TGT が\n得られない', tone: 'ng' }, { title: '② 発行の失敗', detail: '対象の SPN が\n見つからない', tone: 'ng' }, { title: '③ 復号の失敗', detail: 'サービスが\nチケットを\n復号できない', tone: 'ng' },
        { title: '④ 検証の失敗', detail: 'PAC の検証が\n失敗する', tone: 'ng' }, { title: '⑤ 認可の拒否', detail: 'Kerberos は成功\nACL が拒否する', tone: 'ng' }] }],
    footer: 'KDC が返したエラーか、サービスが返したエラーかを手がかりに絞り込む', footerStrong: true },

  { id: '31-kerberos-01', title: 'AS・TGS・AP 交換と鍵', message: 'AS で TGT と Kct、TGS でサービスチケットと Kcs を得て、AP でサービスに提示する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: M }, { id: 'k', title: 'KDC（DC）', icon: S }, { id: 's', title: '対象のサービス', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'ログオン', detail: 'アカウントの長期鍵で\n事前認証を付ける' },
        { id: 'k0', lane: 'k', row: 0, title: 'TGT を発行', detail: 'krbtgt の鍵で保護する\nKct を作って渡す' },
        { id: 'c1', lane: 'c', row: 1, title: 'チケットを要求', detail: 'TGT と、Kct で保護した\n認証子を送る' },
        { id: 'k1', lane: 'k', row: 1, title: 'チケットを発行', detail: 'サービスの鍵で保護する\nKcs を作って渡す' },
        { id: 'c2', lane: 'c', row: 2, title: 'チケットを提示', detail: 'サービスチケットと、\nKcs で保護した認証子' },
        { id: 's2', lane: 's', row: 2, title: 'チケットを復号', detail: 'サービスの鍵で復号し\nKcs で認証子を検証する', tone: 'ok' }],
      links: [{ from: 'c0', to: 'k0', label: 'AS_REQ', n: '1', dy: -14 }, { from: 'k0', to: 'c0', label: 'TGT・Kct', n: '2', dy: 14 }, { from: 'c1', to: 'k1', label: 'TGS_REQ', n: '3', dy: -14 }, { from: 'k1', to: 'c1', label: 'チケット・Kcs', n: '4', dy: 14 }, { from: 'c2', to: 's2', label: 'AP_REQ', n: '5' }, { from: 'c0', to: 'c1', label: 'TGT' }, { from: 'c1', to: 'c2', label: 'チケット' }] }] },

  { id: '31-kerberos-37', title: '標準の Kerberos と、Windows・AD が加えたもの', message: '標準の Kerberos v5 に Windows が拡張を加え、AD と Windows が基盤を提供する',
    blocks: [{ type: 'grid', groups: [
      { title: '標準の Kerberos v5', cols: 4, rowHeight: 100, items: [
        { name: 'AS・TGS・AP', detail: 'RFC 4120の3つの交換', icon: 'repeat' }, { name: 'チケットと鍵', detail: '長期鍵とセッション鍵', icon: K },
        { name: '認証子', detail: '時刻と再送を検査する', icon: 'clock' }, { name: '標準の委任', detail: 'proxy と転送 TGT', icon: 'arrow-right' }] },
      { title: 'Windows が加えた拡張', tone: 'ok', cols: 3, rowHeight: 100, items: [
        { name: 'PAC', detail: 'SID とグループを運ぶ', icon: 'users' }, { name: 'S4U と RBCD', detail: '制約付きの委任', icon: 'arrow-right' }, { name: 'クレーム', detail: 'PAC に載る追加の情報', icon: 'file-text' }] },
      { title: 'AD と Windows の基盤', cols: 4, rowHeight: 100, items: [
        { name: 'DC の KDC', detail: 'AD DS を参照して発行', icon: S }, { name: 'DNS の SRV', detail: 'KDC を自動で探す', icon: 'globe' },
        { name: 'SPN', detail: 'サービスの宛先を登録', icon: 'tag' }, { name: 'SSPI と Negotiate', detail: '認証方式を選ぶ', icon: 'layers' }] }
    ] }],
    footer: '標準への対応だけでは、Windows の PAC や S4U などの拡張に対応しているとは限らない', footerStrong: true },

  { id: '31-kerberos-06', title: 'アプリケーションと認証パッケージの境界', message: 'アプリケーションは SSPI で認証し、得た認証データは自分のプロトコルで相手へ運ぶ',
    blocks: [{ type: 'topology', groups: [
      { id: 'gk', title: 'KDC', icon: K, nodes: [{ id: 'kdc', title: 'KDC', detail: 'DC で動く', icon: K }] },
      { id: 'cl', title: 'クライアント', icon: M, nodes: [
        { id: 'capp', title: 'アプリケーション', detail: 'SMB・HTTP などで\n認証データを運ぶ', icon: 'terminal' },
        { id: 'cssp', title: 'SSPI', detail: '認証を呼び出す\n共通の入口', icon: 'layers' },
        { id: 'cpkg', title: '認証パッケージ', detail: 'Kerberos や NTLM を\nNegotiate が選ぶ', icon: 'shield-check' }] },
      { id: 'sv', title: '対象のサービス', icon: S, nodes: [
        { id: 'sapp', title: 'アプリケーション', detail: 'SMB・HTTP などで\n認証データを運ぶ', icon: 'terminal' },
        { id: 'sssp', title: 'SSPI', detail: '認証データを\n認証パッケージへ渡す', icon: 'layers' },
        { id: 'spkg', title: '認証パッケージ', detail: 'チケットと認証子を\nKerberos で検証する', icon: 'shield-check' }] }
    ], links: [
      { from: 'capp', to: 'sapp', label: '認証データを運ぶ', bi: true }, { from: 'capp', to: 'cssp', label: '呼び出し', bi: true }, { from: 'cssp', to: 'cpkg', bi: true },
      { from: 'sapp', to: 'sssp', label: '呼び出し', bi: true }, { from: 'sssp', to: 'spkg', bi: true }, { from: 'cpkg', to: 'kdc', label: 'AS・TGS', bi: true }] }],
    footer: 'ネットワークへ運ぶのは、アプリケーションのプロトコルである' },

  { id: '31-kerberos-14', title: 'Negotiate が Kerberos と NTLM を選ぶ流れ', message: 'Negotiate は Kerberos を優先し、使えないときは NTLM へ切り替えるため、問題が隠れる',
    blocks: [{ type: 'topology', groups: [
      { id: 'g1', title: 'クライアント', icon: M, weight: 1.4, nodes: [{ id: 'app', title: 'アプリケーション', detail: 'Negotiate で認証する', icon: 'terminal' }] },
      { id: 'g2', title: 'Negotiate', icon: 'layers', weight: 1.4, nodes: [
        { id: 'neg', title: 'Negotiate', detail: 'Kerberos を\n優先して試す', icon: 'layers' },
        { id: 'dec', title: 'Kerberos を使えるか', icon: 'circle-help' }] },
      { id: 'g3', title: '認証の結果と、見分け方', icon: 'shield-check', weight: 2, nodes: [
        { id: 'kc', title: 'Kerberos で認証', detail: 'SPN のチケットで\n認証する', tone: 'ok' },
        { id: 'nt', title: 'NTLM に切り替える', detail: 'SPN が見つからない、\nIP アドレスで接続など\nポリシーや相手の対応で\n選ばれる場合もある', tone: 'warn' },
        { id: 'hid', title: 'クライアントには成功しか見えない', detail: 'SPN の不足や名前の問題が隠れる' },
        { id: 'kl', title: 'klist', detail: '対象の SPN のチケットが\nあるかを見る', icon: 'terminal' }] }
    ], links: [{ from: 'app', to: 'neg', label: 'SSPI' }, { from: 'neg', to: 'dec' }, { from: 'dec', to: 'kc', label: 'はい' }, { from: 'dec', to: 'nt', label: 'いいえ' }, { from: 'nt', to: 'hid' }, { from: 'kl', to: 'hid', label: '見分ける', dash: true }] }] },

  { id: '31-kerberos-15', title: 'ログオンセッションごとのチケットのキャッシュ', message: 'ログオンセッションごとに別のチケットのキャッシュを持ち、klist は実行したセッションを表示する',
    blocks: [{ type: 'topology', groups: [
      { id: 'g0', title: 'LogonId 0:0x32aaf', icon: M, nodes: [{ id: 'w0', title: '通常の PowerShell', detail: 'ドメインユーザーとして実行', icon: 'terminal' }, { id: 'c0', title: 'チケット4件', detail: 'ドメインユーザーの\nキャッシュ', icon: 'ticket' }] },
      { id: 'g1', title: 'LogonId 0:0x26aea', icon: M, nodes: [{ id: 'w1', title: '管理者の PowerShell', detail: 'ドメインユーザーとして\n昇格して実行', icon: 'terminal' }, { id: 'c1', title: 'チケット5件', detail: 'ドメインユーザーの\nキャッシュ', icon: 'ticket' }] },
      { id: 'g2', title: 'LogonId 0:0x3e7', icon: S, nodes: [{ id: 'w2', title: 'SYSTEM のサービス', detail: 'LocalSystem で動く', icon: S }, { id: 'c2', title: 'チケット13件', detail: 'client01$の\nキャッシュ', icon: 'ticket' }] }
    ], links: [{ from: 'w0', to: 'c0', label: 'チケットを保持' }, { from: 'w1', to: 'c1', label: 'チケットを保持' }, { from: 'w2', to: 'c2', label: 'チケットを保持' }] }],
    footer: 'klist は実行したセッションのキャッシュを表示する。klist -li で LogonId を指定すると、別のセッションのキャッシュを読める（管理者権限が必要）' },

  { id: '31-kerberos-40', title: 'ログオンの種類と、TGT を得られるか', message: 'TGT を得るのはドメインのオンライン ログオンだけで、キャッシュ ログオンとローカルでは得られない',
    blocks: [{ type: 'topology', groups: [
      { id: 'ga', title: 'ドメインのオンライン ログオン', icon: S, nodes: [
        { id: 'a1', title: 'DC に AS 要求を送る', detail: '今回の認証を DC で行う', icon: S }, { id: 'a2', title: '新しい TGT を得る', detail: 'サービスチケットを\n要求できる', icon: 'ticket', tone: 'ok' }] },
      { id: 'gb', title: 'キャッシュ ログオン', icon: M, nodes: [
        { id: 'b1', title: 'DC と通信しない', detail: '端末に保存した検証情報で\nローカルの利用環境を作る', icon: M }, { id: 'b2', title: 'TGT はまだない', detail: 'ネットワークが戻ってから\nチケットを取得する', icon: 'ticket', tone: 'warn' }] },
      { id: 'gc', title: 'ローカル アカウントのログオン', icon: 'user', nodes: [
        { id: 'c1', title: 'ドメインの AS を使わない', detail: 'MSV1_0などの\nローカルの認証処理', icon: 'user' }, { id: 'c2', title: 'ドメインの TGT なし', detail: 'KDC から発行されない', icon: 'ticket', tone: 'warn' }] }
    ], links: [{ from: 'a1', to: 'a2' }, { from: 'b1', to: 'b2' }, { from: 'c1', to: 'c2' }] }],
    footer: '画面にサインインできても、Kerberos のオンライン認証が今回成功したとは限らない', footerStrong: true },

  { id: '31-kerberos-08', title: 'AS 交換で最初の TGT を受け取る', message: '事前認証がなければ KDC が PREAUTH_REQUIRED を返し、付け直して送ると TGT を受け取る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: M }, { id: 'k', title: 'KDC（アカウントの realm）', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'AS_REQ を送る', detail: '最初の要求に\n事前認証がないことがある' },
        { id: 'k0', lane: 'k', row: 0, title: 'PREAUTH_REQUIRED を返す', detail: '使える方式と salt を知らせる\n（失敗ではなく正常な手順）' },
        { id: 'c1', lane: 'c', row: 1, title: 'AS_REQ を送り直す', detail: '暗号化したタイムスタンプや\nPKINIT のデータを付ける' },
        { id: 'k1', lane: 'k', row: 1, title: 'TGT を発行する', detail: '検証に成功したら、TGT と\nクライアント向けの部分を返す' },
        { id: 'c2', lane: 'c', row: 2, title: 'TGT を保持する', detail: '自分向けの部分を復号して\nKct を取り出す', tone: 'ok' },
        { id: 'nx', lane: 'k', row: 2, title: '次の TGS 交換', detail: 'TGT を KDC に提示して\nサービスチケットを得る' }],
      links: [{ from: 'c0', to: 'k0', label: 'AS_REQ', n: '1', dy: -14 }, { from: 'k0', to: 'c0', label: 'KRB_ERROR', n: '2', dy: 14 }, { from: 'c1', to: 'k1', label: 'AS_REQ', n: '3', dy: -14 }, { from: 'k1', to: 'c1', label: 'AS_REP', n: '4', dy: 14 }, { from: 'c1', to: 'c2', label: '応答を復号' }, { from: 'c2', to: 'nx', label: '次の交換で使う', dash: true }] }] },

  { id: '31-kerberos-18', title: 'サービスチケットがキャッシュにあるかの分岐', message: 'SPN のチケットがキャッシュにあれば TGS 交換を省き、なければ TGS 交換で取得してから AP 交換へ進む',
    blocks: [{ type: 'questions', questions: [['SPN のチケットがキャッシュにあるか', 'ticket']],
      yes: { title: 'キャッシュを使う', detail: 'TGS 交換を省き、新しい認証子を作る' },
      no: { title: 'TGS 交換でチケットを取得する', detail: 'TGT で KDC に要求し\nチケットを保存する', key: 'その後', value: 'AP 交換へ進む' } }],
    footer: 'キャッシュを使うときは、新しい認証子を作って AP 交換へ進む。使い回せる条件：サービス名、realm、資格情報のコンテキスト、フラグが合うこと' },

  { id: '31-kerberos-36', title: '利用者に見える操作と、裏で動く Kerberos', message: '利用者はパスワードを 1回入力するだけで、裏では TGT を使い回してチケットを取得する',
    blocks: [{ type: 'topology', groups: [
      { id: 'gu', title: '利用者に見える操作', icon: 'user', nodes: [
        { id: 'u0', title: '① サインイン', detail: 'パスワードの入力は1回だけ' }, { id: 'u1', title: '② ファイル共有を開く', detail: '追加の入力はない' },
        { id: 'u2', title: '③ 業務 Web アプリを開く', detail: '追加の入力はない' }, { id: 'u3', title: '④ データベースに接続する', detail: '追加の入力はない' }] },
      { id: 'gk', title: '裏で動く Kerberos（TGT を使い回す）', icon: K, nodes: [
        { id: 'k0', title: '① AS 交換', detail: 'KDC から TGT を取得する' }, { id: 'k1', title: '② TGS・AP 交換', detail: 'ファイル共有宛てのチケット' },
        { id: 'k2', title: '③ TGS・AP 交換', detail: 'Web アプリ宛てのチケット' }, { id: 'k3', title: '④ TGS・AP 交換', detail: 'データベース宛てのチケット' }] }
    ], links: [{ from: 'u0', to: 'k0', label: '自動で実行' }, { from: 'u1', to: 'k1', label: '自動で実行' }, { from: 'u2', to: 'k2', label: '自動で実行' }, { from: 'u3', to: 'k3', label: '自動で実行' }] }] },

  { id: '31-kerberos-09', title: 'TGS 交換でサービス宛てのチケットを取得する', message: 'KDC は検証の結果に応じて、サービスチケット、紹介 TGT、エラーのどれかを返す',
    blocks: [{ type: 'topology', groups: [
      { id: 'gc', title: 'クライアント', icon: M, nodes: [{ id: 'cl', title: 'クライアント', detail: 'TGT と Kct を持つ', icon: M }] },
      { id: 'gk', title: 'KDC（TGS）', icon: S, nodes: [{ id: 'kdc', title: 'KDC（TGS）', detail: '1. TGT を復号し\n期限とフラグを読む\n2. Kct で認証子を検証\n3. 対象の SPN を解決\n結果は右の3つの\nどれかになる', icon: S }] },
      { id: 'go', title: 'KDC の返すもの', icon: 'ticket', nodes: [
        { id: 'o1', title: 'サービスチケット', detail: '自分の realm の SPN なら\nKcs と一緒に返す', tone: 'ok' },
        { id: 'o2', title: '紹介 TGT', detail: '別の realm の SPN なら\n次の realm 宛てを返す' },
        { id: 'o3', title: 'KRB-ERROR', detail: 'SPN が見つからない・重複している\n暗号が合わない\n委任が許可されない\nTGT が失効・不正', tone: 'ng' }] }
    ], links: [{ from: 'cl', to: 'kdc', label: 'TGS_REQ', n: '1' }, { from: 'kdc', to: 'o1', label: 'TGS_REP' }, { from: 'kdc', to: 'o2', label: 'TGS_REP' }, { from: 'kdc', to: 'o3', label: 'KRB_ERROR' }] }] },

  { id: '31-kerberos-10', title: 'AP 交換の相手は KDC ではなく対象サービス', message: 'AP 交換に KDC は加わらず、サービスのプロトコルに載ってクライアントとサービスの間だけで運ばれる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: M }, { id: 's', title: '対象のサービス', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'AP_REQ を送る', detail: 'サービスチケットと、\nKcs で保護した認証子' },
        { id: 's0', lane: 's', row: 0, title: 'チケットを検証する', detail: '自分の鍵で復号して Kcs を得る\n認証子を検証する' },
        { id: 's1', lane: 's', row: 1, title: 'AP_REP を返す', detail: '相互認証を要求されたとき\n認証子の時刻などを返す' },
        { id: 'c1', lane: 'c', row: 1, title: 'サービスを確かめる', detail: 'Kcs で応答を復号し\n元の要求の値と照合する', tone: 'ok' }],
      links: [{ from: 'c0', to: 's0', label: 'AP_REQ', n: '1' }, { from: 's1', to: 'c1', label: 'AP_REP', n: '2' }, { from: 's0', to: 's1', label: '相互認証の場合' }] }],
    footer: 'KDC は加わらない。SMB・HTTP・LDAP などのサービスのプロトコルが認証データを運ぶ', footerStrong: true },

  { id: '31-kerberos-17', title: 'チケットだけでは本人を確認できない理由', message: 'チケットのコピーだけでは本人か分からず、Kcs で保護した認証子を添えると確かめられる',
    blocks: [{ type: 'compare', panels: [
      { title: 'チケットのコピーだけを送る', sub: '本人かどうかを判断できない',
        flow: [{ title: '第三者', detail: 'チケットのコピーを\n拾って送る', icon: 'user', label: 'チケットだけ' }, { title: 'サービス', detail: 'チケットは復号できる', icon: S }, { title: '本人か分からない', detail: 'チケットのコピーでも\n復号できてしまう', tone: 'ng' }] },
      { title: 'チケットと認証子を送る', sub: '認証子で本人を確かめる',
        flow: [{ title: 'クライアント', detail: '認証子を作る\n（Kcs で保護）', icon: M, label: 'チケットと認証子' }, { title: 'サービス', detail: 'チケットを復号して\nKcs を得る', icon: S, label: '検証' }, { title: '本人と確認できる', detail: '認証子を Kcs で復号する\n時刻の差が許容差内（既定は5分）\n使用済みでない（再送検出）', tone: 'ok' }] }
    ] }] },

  { id: '31-kerberos-16', title: 'TGT の有効期間と更新', message: 'TGT は既定で最大 10時間有効で、更新できるのは renew-till（最初の 7日）まで',
    blocks: [{ type: 'topology', groups: [
      { id: 'ren', title: 'renew-till：最初のサインインから\n7日（既定）', icon: 'clock', weight: 1.4, nodes: [
        { id: 't1', title: 'TGT を取得', detail: '最大10時間有効（既定）', icon: 'ticket' },
        { id: 't2', title: '更新する', detail: 'StartTime と\nEndTime が新しくなる', icon: 'refresh-cw' },
        { id: 't3', title: '更新を繰り返す', detail: 'renew-till まで続けられる', icon: 'refresh-cw' }] },
      { id: 'gz', title: 'renew-till の後', icon: 'circle-x', nodes: [{ id: 'c2', title: 'renew-till の後', detail: '更新できず\n新しい初期認証\n（AS 交換）が必要', tone: 'ng' }] },
      { id: 'gn', title: '補足', icon: 'file-text', nodes: [
        { id: 'c1', title: 'renew-till は延びない', detail: '最初のサインインの7日後で固定\n更新では StartTime が新しくなる' },
        { id: 'c3', title: 'ポリシーで変わる値', detail: 'サービスチケット：最大600分\nProtected Users：240分に固定' }] }
    ], links: [{ from: 't1', to: 't2', label: '更新' }, { from: 't2', to: 't3', label: '更新' }, { from: 't3', to: 'c2', label: 'renew-till を過ぎる' }] }] },

  { id: '31-kerberos-32', title: 'アカウントを無効にした後に残るもの', message: 'KDC が拒否するのは新しい要求だけで、発行済みのチケットと成立済みの接続は残る',
    blocks: [{ type: 'chains', left: { title: 'アカウントを無効にした後', icon: 'user-x' }, right: { title: '権限をすぐに失効させたいとき', detail: '次を組み合わせる\nサーバーのセッションの切断\nアプリケーションでの再認可\n端末のログオフ\n資格情報の保護\n鍵の更新', icon: 'shield-check', tone: 'ok' }, rows: [
      { items: [{ title: 'KDC', detail: '新しい要求', icon: S }, { title: '拒否される', detail: '新しい TGT やサービスチケットを\n取得できない', tone: 'ng' }], links: [''], toRightLabel: '', rightDash: true },
      { items: [{ title: '発行済みのチケット', detail: 'endtime まで有効', icon: 'ticket' }, { title: '使われる場合がある', detail: '受信側の検証に基づいて\n新しい接続でも使える', tone: 'warn' }], links: [''], toRightLabel: '', rightDash: true },
      { items: [{ title: '成立済みの接続', detail: 'ハンドル・セッション', icon: 'cable' }, { title: '別の寿命で続く', detail: 'チケットの期限とは別に管理され\nただちに止まるとは限らない', tone: 'warn' }], links: [''], toRightLabel: '', rightDash: true }
    ] }] },

  { id: '31-kerberos-05', title: 'サービスチケットの中の PAC と、受信側が確かめる3つのこと', message: 'PAC はチケットの暗号化部分の中にあり、受信側は復号、署名、DACL を別々に確かめる',
    blocks: [{ type: 'topology', gap: 260, groups: [
      { id: 'gc', title: '受信したサービスが確かめる3つのこと', icon: 'shield-check', nodes: [
        { id: 's1', title: '① 復号できる', detail: 'このサービスの鍵で\n保護されたチケット' },
        { id: 's2', title: '② 署名が正しい', detail: 'PAC の内容が\n変えられていない' },
        { id: 's3', title: '③ リソースが許可する', detail: 'PAC の SID で作る\nトークンを DACL と照合' }] },
      { id: 'gt', title: 'サービスチケット', icon: 'ticket', nodes: [
        { id: 'plain', title: '外側（暗号化されない）', detail: 'realm\nサービス名' },
        { id: 'fields', title: '暗号化部分（サービスの鍵で保護）：条件と鍵', detail: 'クライアント名・セッション鍵\nフラグ・有効期間' },
        { id: 'sig', title: 'PAC（authorization-data の中）：4つの署名', detail: 'サーバー署名・KDC 署名\nチケット署名・完全 PAC 署名' },
        { id: 'logon', title: 'PAC：ログオン情報', detail: 'ユーザーの RID\nグループの RID' }] }
    ], links: [{ from: 's1', to: 'fields', label: 'サービスの鍵で復号' }, { from: 's2', to: 'sig', label: '署名を検証' }, { from: 's3', to: 'logon', label: 'SID を使う' }, { from: 's1', to: 's2' }, { from: 's2', to: 's3' }] }] },

  { id: '31-kerberos-41', title: 'グループの所属が、アクセス判定に届くまで', message: 'PAC は発行時点の所属を反映するため、グループ変更後は TGT を取り直すまで古い所属が入り得る',
    blocks: [{ type: 'topology', groups: [
      { id: 'gp', title: '所属の情報が運ばれる経路', icon: 'users', nodes: [
        { id: 's1', title: 'AD DS', detail: '所属グループと SID を持つ', icon: 'database' }, { id: 's2', title: 'KDC', detail: 'PAC を作って署名する', icon: K },
        { id: 's3', title: 'クライアント', detail: 'PAC 入りのチケットを保持', icon: M }, { id: 's4', title: 'サービス', detail: 'PAC を検証しトークンを作る', icon: S },
        { id: 's5', title: 'リソース', detail: 'トークンを DACL と照合', icon: 'folder' }] },
      { id: 'gc', title: 'グループを変更したとき', icon: 'user-cog', nodes: [
        { id: 'b1', title: '① グループを変更する', detail: '管理者が所属を変えても\nTGT の PAC はそのまま' },
        { id: 'b2', title: '② TGT を取り直す', detail: '新しい所属が入る\n（複製の状況にも依存）' },
        { id: 'b3', title: '③ 観測して確かめる', detail: 'チケットと、サービス側の\nトークンを見る' }] }
    ], links: [{ from: 's1', to: 's2', label: '参照', n: '1' }, { from: 's2', to: 's3', label: '発行', n: '2' }, { from: 's3', to: 's4', label: '提示', n: '3' }, { from: 's4', to: 's5', label: '判定', n: '4' }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }] }] },

  { id: '31-kerberos-20', title: 'PAC 検証の経路と、DC への照会を省く場合', message: 'ホストは追加の PAC 検証を Netlogon で DC に依頼し、必要なら信頼をたどって別ドメインの DC が答える',
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'gh', title: 'ドメイン A：ホスト側', icon: S, nodes: [{ id: 'host', title: 'サービスのホスト', detail: '受信側\nサーバー署名は\n自分の鍵で検証する', icon: S }] },
      { id: 'ga', title: 'ドメイン A：DC', icon: S, nodes: [{ id: 'dca', title: 'DC', detail: 'コンピューターの\nドメインの DC', icon: S }] },
      { id: 'gb', title: 'ドメイン B：\nサービスアカウント側', icon: S, nodes: [{ id: 'dcb', title: 'DC（KDC）', detail: '署名の検証を\n依頼され、結果を返す', icon: K }] }
    ], links: [
      { from: 'host', to: 'dca', label: 'Network Ticket Logon', n: '1', dy: -14 }, { from: 'dca', to: 'host', label: 'ユーザーとデバイスの情報', n: '4', dy: 14 },
      { from: 'dca', to: 'dcb', label: '信頼経由', n: '2', dy: -14 }, { from: 'dcb', to: 'dca', n: '3', dy: 14 }] },
      { type: 'grid', groups: [{ title: '下段の注記', cols: 2, rowHeight: 120, items: [
        { name: 'DC への照会を省く受信', detail: 'TCB 特権を持つサービス（SYSTEM で動く SMB 共有や LDAP サーバーなど）\nタスクスケジューラーから実行\nそれ以外の受信は照会する', icon: 'shield-check' },
        { name: 'フィルタリングの影響', detail: '信頼をまたぐとき、DC がユーザー SID、デバイス SID、\n複合 ID をフィルタリングする\nSystem ログにイベント 21が記録される', icon: 'filter' }] }] }] },

  { id: '31-kerberos-21', title: '2つの realm の間の紹介', message: 'クライアントが A の KDC と B の KDC へ順に要求し、紹介 TGT を経てサービスチケットを得る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'a', title: 'realm A の KDC', icon: S }, { id: 'c', title: 'クライアント', icon: M }, { id: 'b', title: 'realm B の KDC', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'TGS_REQ を送る', detail: 'A の TGT を提示して\nB のサービスを要求する' },
        { id: 'a0', lane: 'a', row: 0, title: '紹介 TGT を発行', detail: '信頼の鍵で保護した\nB 用の TGT を返す' },
        { id: 'c1', lane: 'c', row: 1, title: 'TGS_REQ を送る', detail: '紹介 TGT を提示して\nB の KDC に要求する' },
        { id: 'b1', lane: 'b', row: 1, title: 'チケットを発行', detail: '信頼の鍵で紹介 TGT を検証し\nサービスの鍵で保護する' },
        { id: 'c2', lane: 'c', row: 2, title: 'サービスに提示', detail: 'サービスチケットで\nAP 交換に進む', tone: 'ok' }],
      links: [{ from: 'c0', to: 'a0', label: 'TGS_REQ', n: '1', dy: -14 }, { from: 'a0', to: 'c0', label: '紹介 TGT', n: '2', dy: 14 }, { from: 'c1', to: 'b1', label: 'TGS_REQ', n: '3', dy: -14 }, { from: 'b1', to: 'c1', label: 'チケット', n: '4', dy: 14 }, { from: 'c0', to: 'c1', label: '紹介 TGT' }, { from: 'c1', to: 'c2', label: 'チケット' }] }] },

  { id: '31-kerberos-02', title: 'ドメイン間紹介', message: 'クライアントが各 realm の KDC に自分で要求を送り、紹介 TGT を順にたどる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'cl', title: 'クライアント', icon: M }, { id: 'a', title: 'realm A（利用者のドメイン）', icon: S }, { id: 'b', title: 'realm B（途中のドメイン）', icon: S }, { id: 'c', title: 'realm C（サービスのドメイン）', icon: S }],
      steps: [
        { id: 'ta', lane: 'cl', row: 0, title: 'A の TGT', detail: '最初のチケット' }, { id: 'ka', lane: 'a', row: 0, title: 'KDC', detail: 'B への紹介 TGT を返す' },
        { id: 'tb', lane: 'cl', row: 1, title: 'B への紹介 TGT', detail: 'A から受け取った' }, { id: 'kb', lane: 'b', row: 1, title: 'KDC', detail: 'C への紹介 TGT を返す' },
        { id: 'tc', lane: 'cl', row: 2, title: 'C への紹介 TGT', detail: 'B から受け取った' }, { id: 'kc', lane: 'c', row: 2, title: 'KDC', detail: 'サービスチケットを返す', tone: 'ok' }],
      links: [{ from: 'ta', to: 'ka', label: '提示して要求', n: '1' }, { from: 'tb', to: 'kb', label: '提示して要求', n: '2' }, { from: 'tc', to: 'kc', label: '提示して要求', n: '3' }] }],
    footer: 'KDC どうしが要求を中継するのではなく、サービスの通信が DC を順に通る経路でもない' },

  { id: '31-kerberos-22', title: '認証の境界と認可の境界', message: '信頼と名前ルーティングで認証が通り、グループと ACL で認可される。どちらか一方では足りない',
    blocks: [{ type: 'topology', groups: [
      { id: 'r1', title: '認証の境界：信頼と名前ルーティング', icon: K, nodes: [
        { id: 'k1', title: 'accounts.example', detail: 'KDC：TGT を発行し、\nresources.example への紹介 TGT を返す', icon: S },
        { id: 'k2', title: 'resources.example', detail: 'KDC：サービスチケットを\n発行する', icon: S }] },
      { id: 'r2', title: '認可の境界：グループと ACL', icon: 'shield-check', nodes: [
        { id: 'g1', title: 'accounts.example', detail: 'グローバルグループに\nユーザーが所属する', icon: 'users' },
        { id: 'g2', title: 'resources.example', detail: 'ドメインローカルグループに\nグローバルグループが所属し、\nACL が許可している', icon: 'users' }] }
    ], links: [{ from: 'k1', to: 'k2', label: '信頼', dash: true, bi: true }, { from: 'g1', to: 'g2', label: '所属' }] }],
    footer: 'どちらか一方だけでは足りない。信頼だけでは共有は許可されず、リソースグループへの追加だけでは信頼や SPN の問題は解決しない', footerStrong: true },

  { id: '31-kerberos-42', title: 'SPN を登録したアカウントの数で決まること', message: 'SPN の登録先が 1つならチケットを発行し、未登録か複数なら Kerberos で解決できない',
    blocks: [{ type: 'topology', groups: [
      { id: 'g1', title: 'クライアント', icon: M, weight: 2, nodes: [{ id: 'cl', title: 'クライアント', detail: 'SPN を組み立てる\nMSSQLSvc/sql01.ad.example.com', icon: M }] },
      { id: 'g2', title: 'KDC', icon: S, weight: 1.5, nodes: [{ id: 'dec', title: 'SPN を登録した\nアカウントが\n1つだけか', icon: 'circle-help' }] },
      { id: 'g3', title: '結果', icon: 'ticket', weight: 1.7, nodes: [
        { id: 'ok', title: 'チケットを発行する', detail: '登録先のアカウントの鍵で\nチケットを保護する', tone: 'ok' },
        { id: 'ng', title: 'SPN を解決できない', detail: '未登録（HOST/代用先もなし）：\nKDC がエラーを返し、\nNegotiate が NTLM へ切り替える\n重複：一意に決まらず、\nKerberos が失敗する', tone: 'ng' }] }
    ], links: [{ from: 'cl', to: 'dec', label: '要求' }, { from: 'dec', to: 'ok', label: 'はい' }, { from: 'dec', to: 'ng', label: 'いいえ' }] }],
    footer: 'KDC は、その SPN（または sPNMappings で代用される HOST/の SPN）を登録したアカウントを探す' },

  { id: '31-kerberos-28', title: 'SPN の登録先と実際のサービスの鍵が違う例', message: '登録先の鍵で保護されたチケットを、別の鍵だけを使うサービスは復号できない',
    blocks: [{ type: 'topology', groups: [
      { id: 'gk', title: 'KDC と AD DS', icon: S, nodes: [
        { id: 'kd', title: 'KDC', detail: '登録先の webhost$の鍵で\nチケットを保護する', icon: K },
        { id: 'ad', title: 'AD DS', detail: 'HTTP/portal.corp.example\nの登録先は webhost$', icon: 'database' }] },
      { id: 'gc', title: 'クライアント', icon: M, nodes: [{ id: 'cl', title: 'クライアント', detail: 'HTTP/portal.corp.example\nを要求する', icon: M }] },
      { id: 'gs', title: 'サービス', icon: S, nodes: [
        { id: 'sv', title: 'サービス', detail: 'svc-web として認証し\nsvc-web の鍵だけを使う', icon: S },
        { id: 'fail', title: '復号できない', detail: 'webhost$の鍵で保護\nsvc-web の鍵では開けない', tone: 'ng' }] }
    ], links: [{ from: 'cl', to: 'kd', label: 'TGS_REQ', n: '1', dy: -14 }, { from: 'kd', to: 'cl', label: 'チケット', n: '2', dy: 14 }, { from: 'kd', to: 'ad', label: 'SPN の登録先を引く', dash: true }, { from: 'cl', to: 'sv', label: 'AP_REQ', n: '3' }, { from: 'sv', to: 'fail', label: '復号に失敗' }] }],
    footer: 'DNS が正しいホストを指していても、この不一致は残る' },

  { id: '31-kerberos-43', title: 'クライアントが KDC を見つける流れ', message: 'クライアントは DNS の SRV レコードで KDC の一覧を得て、使う DC を選び、AS・TGS の要求を送る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'd', title: 'DNS（AD 用）', icon: 'globe' }, { id: 'c', title: 'クライアント', icon: M }, { id: 'k', title: 'KDC（DC）', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'KDC を探す', detail: 'サイト別・dc._msdcs の\nSRV レコードを引く' },
        { id: 'd0', lane: 'd', row: 0, title: 'SRV レコードを返す', detail: 'KDC を動かす DC の\n名前とポート' },
        { id: 'c1', lane: 'c', row: 1, title: 'DC を選ぶ', detail: 'サイト、到達性、\nキャッシュで決める' },
        { id: 'c2', lane: 'c', row: 2, title: 'KDC に要求する', detail: '選んだ DC に\nAS・TGS の要求を送る' },
        { id: 'k2', lane: 'k', row: 2, title: 'チケットを発行', detail: '要求を検証して\n応答する', tone: 'ok' }],
      links: [{ from: 'c0', to: 'd0', label: 'SRV を検索', n: '1', dy: -14 }, { from: 'd0', to: 'c0', label: 'DC の一覧', n: '2', dy: 14 }, { from: 'c0', to: 'c1' }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'k2', label: 'AS・TGS 要求', n: '3' }] }],
    footer: 'DC の選択はキャッシュされ、障害時には別の DC を探すことがある' },

  { id: '31-kerberos-44', title: 'RODC が認証を処理する場所の分かれ方', message: '秘密を保存した RODC は自分で処理し、保存していなければ書き込み可能な DC へ転送する',
    blocks: [{ type: 'topology', groups: [
      { id: 'g1', title: 'クライアント', icon: M, nodes: [{ id: 'cl', title: 'クライアント', detail: '支店の端末', icon: M }] },
      { id: 'g2', title: 'RODC', icon: 'shield-check', nodes: [
        { id: 'rodc', title: 'RODC', detail: 'RODC 専用の krbtgt で\nTGT を保護する', icon: 'shield-check' },
        { id: 'dec', title: 'RODC に秘密が\n保存されているか', icon: 'circle-help' }] },
      { id: 'g3', title: '処理する場所', icon: S, nodes: [
        { id: 'yes', title: 'RODC が自分で処理する', detail: 'パスワード複製ポリシー（PRP）で\n秘密の保存を許したアカウント', tone: 'ok' },
        { id: 'no', title: '書き込み可能な DC', detail: 'RODC が要求を\n転送する' },
        { id: 'far', title: '転送先に届かない', detail: 'そのアカウントは\n認証できない', tone: 'ng' }] }
    ], links: [{ from: 'cl', to: 'rodc', label: '要求' }, { from: 'rodc', to: 'dec' }, { from: 'dec', to: 'yes', label: 'はい' }, { from: 'dec', to: 'no', label: 'いいえ' }, { from: 'no', to: 'far', label: '届かないと' }] }] },

  { id: '31-kerberos-45', title: '時計がずれた機器と、エラー37が現れる交換', message: 'クライアントの時計がずれると KDC がエラー 37 を返し、サービスの時計がずれると AP 交換で返る',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ga', title: 'クライアントの時計だけが\nずれた場合：KDC', icon: 'clock', nodes: [{ id: 'ak', title: 'KDC', detail: '時刻の検証でエラー37と\nKDC の時刻\n（stime）を返す', icon: S }] },
      { id: 'gb', title: 'クライアント', icon: M, nodes: [{ id: 'ac', title: 'クライアント', detail: '時計が許容差を超えてずれ\nWindows は stime で再試行', icon: M }] },
      { id: 'gc', title: 'サービス', icon: S, nodes: [{ id: 'as', title: 'サービス', detail: '再試行が通れば成功\n非対応の実装では届かない', icon: S }] }
    ], links: [{ from: 'ac', to: 'ak', label: 'TGS 要求', n: '1', dy: -16 }, { from: 'ak', to: 'ac', label: 'エラー37→再試行', n: '2', dy: 16 }, { from: 'ac', to: 'as', label: '再試行後', dash: true }] },
      { type: 'topology', gap: 200, groups: [
      { id: 'ha', title: 'サービスの時計だけが\nずれた場合：KDC', icon: 'clock', nodes: [{ id: 'bk', title: 'KDC', detail: '発行は成功し\nログにも成功が残る', icon: S }] },
      { id: 'hb', title: 'クライアント', icon: M, nodes: [{ id: 'bc', title: 'クライアント', detail: 'AS・TGS を通り\nチケットを持つ', icon: M }] },
      { id: 'hc', title: 'サービス', icon: S, nodes: [{ id: 'bs', title: 'サービス', detail: 'AP でエラー37を返す\n（非対応の実装は失敗）', icon: S, tone: 'ng' }] }
    ], links: [{ from: 'bc', to: 'bk', label: 'AS・TGS 要求', n: '1', dy: -16 }, { from: 'bk', to: 'bc', label: 'チケット', n: '2', dy: 16 }, { from: 'bc', to: 'bs', label: 'AP 要求／37', n: '3' }] }],
    footer: 'Windows はエラー37の時刻で再試行して成功することがある（非対応なら該当交換で停止）' },

  { id: '31-kerberos-03', title: '委任と許可の配置', message: '従来の制約付き委任は許可を前段に、リソースベースは後段のアカウントに置く',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'g1', title: '利用者と KDC', icon: K, weight: 1.2, nodes: [
        { id: 'kdc', title: 'KDC', detail: 'S4U と委任の\n条件を検証する', icon: K },
        { id: 'user', title: '利用者', detail: '前段に認証する', icon: 'user' }] },
      { id: 'g2', title: '前段', icon: S, weight: 1.9, nodes: [
        { id: 'front', title: '前段サービス', detail: '自分の主体と\n利用者の情報で動く', icon: S },
        { id: 'a1', title: '従来の制約付き委任', detail: 'msDS-AllowedToDelegateTo\n許可する後段の SPN' }] },
      { id: 'g3', title: '後段', icon: S, weight: 1.9, nodes: [
        { id: 'back', title: '後段サービス', detail: '利用者の ACL を\n評価する', icon: S },
        { id: 'a2', title: 'リソースベースの\n制約付き委任', detail: 'msDS-AllowedToActOnBehalf\nOfOtherIdentity\n許可する前段の主体' }] }
    ], links: [
      { from: 'user', to: 'front', label: '認証', n: '1' }, { from: 'front', to: 'kdc', label: '代理チケットを要求', n: '2', bi: true },
      { from: 'front', to: 'back', label: '利用者として AP', n: '3' }, { from: 'front', to: 'a1', label: '前段の属性', dash: true }, { from: 'back', to: 'a2', label: '後段の属性', dash: true }] }],
    footer: '後段での利用者の ACL は別に評価される' },

  { id: '31-kerberos-24', title: '3つの委任方式の違い', message: '非制約委任は許可リストを持たず、制約付き委任は前段側に、RBCD は後段側に許可を置く',
    blocks: [{ type: 'matrix', labelWidth: 190, rowHeight: 120, columns: [{ title: '非制約委任', icon: 'unlock' }, { title: '従来の制約付き委任', icon: 'lock' }, { title: 'リソースベースの制約付き委任', icon: 'lock-keyhole' }],
      rows: [
        { title: '方式の特徴', cells: ['旧来の方式', '前段に許可リスト', '後段に許可リスト（RBCD）'] },
        { title: '前段に渡るもの', cells: ['利用者の TGT を受け取り\n広い範囲のサービスの\nチケットを取得できる', '許可した後段の SPN だけ\nS4U2Proxy で取得できる', '許可した前段がその後段だけ\nS4U2Proxy で取得できる'] },
        { title: '許可を置く場所', cells: ['前段のアカウントの\nuserAccountControl\nTRUSTED_FOR_DELEGATION', '前段のアカウントの\nmsDS-AllowedToDelegateTo\n許可する後段の SPN', '後段のアカウントの\nセキュリティ記述子\n許可する前段の主体'] }
      ] }] },

  { id: '31-kerberos-33', title: '暗号化の種類を決める3つの条件と、イベントの項目', message: 'チケット本体の暗号化の種類は KDC の許可と対象の能力、セッション鍵の暗号化の種類は 3つの条件で決まる',
    blocks: [{ type: 'topology', groups: [
      { id: 'gi', title: '暗号化の種類を決める条件', icon: 'settings', nodes: [
        { id: 'a1', title: 'クライアントの要求', detail: 'Advertized Etypes\nクライアントが申告する暗号化の種類', icon: M },
        { id: 'a2', title: 'KDC が許す暗号化の種類', detail: 'DC の Kerberos 暗号ポリシー\n（許可する暗号化の種類）', icon: S },
        { id: 'a3', title: '対象のアカウントとサービス', detail: 'MSDS-SupportedEncryptionTypes\n（未設定・0なら DefaultDomain\nSupportedEncTypes）／Available Keys', icon: 'user' }] },
      { id: 'go', title: 'KDC が選んだ暗号化の種類（イベント 4769）', icon: 'ticket', nodes: [
        { id: 't', title: 'Ticket Encryption Type', detail: 'サービス チケット本体の暗号：\n既定ではクライアントの申告は使わない' },
        { id: 's', title: 'Session Encryption Type', detail: 'セッション鍵の暗号：\n3つの共通部分から選ぶ\n（対象の能力には0x20の AES-SK を含む）' }] }
    ], links: [
      { from: 'a2', to: 't' }, { from: 'a3', to: 't' },
      { from: 'a1', to: 's' }, { from: 'a2', to: 's' }, { from: 'a3', to: 's' }] }],
    footer: '同じ「AES に対応」でも、確かめることは別々：属性に AES があること、アカウントに AES の鍵があること、サービスが復号できることは別々に確かめる' },

  { id: '31-kerberos-27', title: 'KB5073381による既定の変更の段階', message: 'KB5073381 は監査、既定の強制、一時的なサブキーの撤去の順に進み、適用日にはすべて済んでいる',
    blocks: [{ type: 'timeline', phases: [{ title: '2026年1月13日', sub: '監査' }, { title: '2026年4月14日', sub: '強制' }, { title: '2026年7月', sub: '撤去' }],
      rows: [{ title: '段階の中身', icon: 'calendar', spans: [
        { cols: 1, title: '監査の段階', detail: 'Kdcsvc のイベント 201〜209を記録する\n一時的な設定で、4月を待たずに\n強制へ進めることもできた' },
        { cols: 1, title: '既定の強制', detail: '属性が未設定のサービスの既定が\nAES-SHA1のみの0x18になる\nKDC の既定値を明示していれば\nその値の影響が残る' },
        { cols: 1, title: '一時的なサブキーの撤去', detail: 'RC4DefaultDisablementPhase の\nサポートを撤去する\n値が残っていても読まれず\n元の動作に戻せない' }] }] }],
    footer: '適用日（2026-11-16）には、3つの段階がすべて済んでいる。明示した属性や KDC の既定の値は引き続き効く。RC4が OS から削除されたわけではない' },

  { id: '31-kerberos-30', title: '認証を記録する4つの地点', message: 'クライアント、KDC、サービス、リソースがそれぞれ別の記録を残し、1つの地点だけでは全体を復元できない',
    blocks: [{ type: 'topology', gap: 80, groups: [
      { id: 'gk', title: 'KDC（DC）', icon: S, nodes: [{ id: 'kd', title: 'KDC（DC）', detail: '発行とエラー', icon: S }, { id: 'kdc', title: 'DC のログ', detail: 'Security：4768（TGT）\n4769（サービスチケット）\n4771（事前認証の失敗）\nSystem：201〜209' }] },
      { id: 'gc', title: 'クライアント', icon: M, nodes: [{ id: 'cl', title: 'クライアント', detail: '要求する SPN と\nキャッシュ', icon: M }, { id: 'clc', title: 'klist', detail: '対象の SPN\nキャッシュのチケット\n取得した時刻' }] },
      { id: 'gs', title: 'サービス', icon: S, nodes: [{ id: 'sv', title: 'サービス', detail: '受信・PAC・トークン', icon: S }, { id: 'svc', title: 'サービス側のログ', detail: '4624などのログオン\n（対象のコンピューターに\n記録される）' }] },
      { id: 'gr', title: 'リソース', icon: 'folder', nodes: [{ id: 'rs', title: 'リソース', detail: '許可または\n拒否された操作', icon: 'folder' }, { id: 'rsc', title: 'リソースの監査', detail: 'リソースの監査設定と\n操作のイベント\n（ファイル操作など）' }] }
    ], links: [
      { from: 'kd', to: 'kdc', label: '記録', dash: true }, { from: 'cl', to: 'clc', label: '記録', dash: true }, { from: 'sv', to: 'svc', label: '記録', dash: true }, { from: 'rs', to: 'rsc', label: '記録', dash: true },
      { from: 'cl', to: 'kd', label: 'AS・TGS', bi: true }, { from: 'cl', to: 'sv', label: 'AP' }, { from: 'sv', to: 'rs', label: '操作' }] }],
    footer: 'KDC は発行、サービスは受信、リソースは操作を示す。複数の地点の記録を突き合わせる', footerStrong: true },

  { id: '31-kerberos-31', title: 'チケットの種類と、チケットを暗号化する鍵', message: '3種類のチケットは、暗号化部分を守る鍵がそれぞれ別で、更新で見ておく点も違う',
    blocks: [{ type: 'matrix', labelWidth: 190, rowHeight: 130, columns: [{ title: 'TGT', icon: 'ticket' }, { title: 'サービスチケット', icon: 'ticket' }, { title: 'ドメイン間の紹介 TGT', icon: 'ticket' }],
      rows: [
        { title: '使い道', cells: ['KDC に提示して、サービスチケットを得る', 'サービスに提示する', '別の realm の KDC に提示する'] },
        { title: '暗号化部分を守る鍵', cells: ['ドメインの krbtgt に\n対応する鍵', 'SPN を持つアカウントの鍵\n（サービスアカウントまたは\nコンピューターアカウント）', '信頼のアカウントの\nパスワードから作る\nドメイン間の鍵'] },
        { title: '更新するとき', cells: ['専用の計画で更新する\n複製とチケットの有効期間を\n考える', '利用ホスト、SPN、keytab、\n既存のチケットなどを\n確認して更新する', '両側の更新、方向、\n紹介チケット、DC の複製が\n関係する'] }
      ] }] },

  { id: '31-kerberos-07', title: 'Kerberos チケットの外側と暗号化部分', message: 'チケットは暗号化されない外側と、宛先の鍵で保護した暗号化部分に分かれる',
    blocks: [{ type: 'nest', boxes: [{ title: 'チケット（Ticket）', cols: 2, items: [
      { title: '外側（暗号化されない）', items: [{ title: 'サービス名', detail: '宛先の SPN を表す' }, { title: 'realm', detail: 'サービスの realm' }, { title: 'バージョン', detail: 'チケットの形式' }] },
      { title: '暗号化部分（宛先の鍵で保護）', cols: 2, items: [
        { title: 'クライアント', detail: 'realm と名前\n（crealm・cname）' }, { title: 'セッション鍵', detail: 'クライアントと宛先が\n使う鍵' },
        { title: 'フラグ', detail: 'forwardable\nrenewable など' }, { title: '時刻', detail: 'authtime\nstarttime・endtime\nrenew-till' },
        { title: '認可情報', detail: 'authorization-data\n（PAC など）' }, { title: 'その他', detail: 'transited\ncaddr（省略可）' }] }] }] }],
    footer: 'クライアントが読めるのは、外側と、応答の自分向けの部分。チケットの暗号化部分は通常読めず、応答の自分向けの部分を復号すると、セッション鍵と有効期間を得る' },

  { id: '31-kerberos-19', title: 'KDC 応答の2つの暗号化部分', message: 'KDC の応答は、宛先の鍵で保護したチケットと、クライアント向けの部分を別々に持つ',
    blocks: [{ type: 'matrix', labelWidth: 200, rowHeight: 150, columns: [{ title: 'AS_REP（AS 交換の応答）' }, { title: 'TGS_REP（TGS 交換の応答）' }],
      rows: [
        { title: '宛先の鍵で保護したチケット', cells: [{ title: 'TGT', detail: 'E(Kkrbtgt,\nクライアント情報・Kct・時刻・PAC 等)\nクライアントは通常読めない' }, { title: 'サービスチケット', detail: 'E(Kservice,\nクライアント情報・Kcs・時刻・PAC 等)\nサービスの鍵で保護する' }] },
        { title: 'クライアント向けの部分', cells: [{ title: 'クライアント向けの部分', detail: 'E(Kreply, Kct・nonce・有効期間等)\nクライアントが復号して Kct を得る' }, { title: 'クライアント向けの部分', detail: 'E(Kct または TGS 認証子のサブキー,\nKcs・nonce・時刻・フラグ・対象名)\nクライアントが復号して Kcs を得る' }] }
      ] }],
    footer: 'チケットを守る鍵と、クライアント向けの部分を守る鍵は別である。Kreply は、パスワード型ではクライアントのアカウントの鍵、公開鍵方式では PKINIT で得た鍵などが関係する' },

  { id: '31-kerberos-29', title: 'Kerberos に関係する通信の経路とポート', message: 'OS の機能は 88・464・53・123 を使い、アプリケーションは SMB・LDAP・HTTP で AP を運ぶ',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'gos', title: 'OS の機能が\n使う通信先', icon: S, weight: 1, nodes: [
        { id: 'r1', title: 'KDC：AS と TGS' }, { id: 'r2', title: 'KDC：パスワード変更' }, { id: 'r3', title: 'DNS：KDC と\nサービスの発見' }, { id: 'r4', title: '時刻同期：認証子の\n時刻の前提' }] },
      { id: 'gc', title: 'クライアント', icon: M, weight: 1.3, nodes: [
        { id: 'ka', title: 'OS の機能', detail: 'Kerberos クライアント\nDNS クライアント\n時刻同期', icon: M },
        { id: 'kb', title: 'アプリケーション', detail: 'SMB・LDAP・HTTP などで\nAP_REQ を運ぶ', icon: 'terminal' }] },
      { id: 'gap', title: 'アプリケーションが\n使う通信先', icon: S, weight: 1, nodes: [
        { id: 'r5', title: 'SMB：AP とリソースへの\nアクセス' }, { id: 'r6', title: 'LDAP：SASL 認証と\n検索' }, { id: 'r7', title: 'HTTP：認証データ\nとして AP' }] }
    ], links: [
      { from: 'ka', to: 'r1', label: 'UDP／TCP 88' }, { from: 'ka', to: 'r2', label: 'UDP／TCP 464' }, { from: 'ka', to: 'r3', label: 'UDP／TCP 53' }, { from: 'ka', to: 'r4', label: 'UDP 123など' },
      { from: 'kb', to: 'r5', label: 'TCP 445など' }, { from: 'kb', to: 'r6', label: 'TCP 389／636など' }, { from: 'kb', to: 'r7', label: 'TCP 80／443など' }] }],
    footer: 'アプリケーションが AP を運ぶ通信には、KDC の 88番は通らない' },

  { id: '31-kerberos-26', title: '暗号の組み合わせで決まる4つの結果', message: 'A は成功、B は発行で止まり、C は復号で失敗し、D は成功するがチケットが RC4 のまま',
    blocks: [{ type: 'matrix', labelWidth: 130, rowHeight: 120, columns: [{ title: '条件' }, { title: 'KDC の発行' }, { title: 'サービスでの結果' }],
      rows: [
        { title: 'ケース A', cells: [{ title: 'すべて AES 対応', detail: 'アカウントにもサービスにも\nAES の鍵がある' }, { title: 'AES で発行する', detail: 'AES のチケットと\nAES のセッション鍵' }, { title: 'AP で復号できる', detail: '成功したあとも\nACL の認可は別に必要', tone: 'ok' }] },
        { title: 'ケース B', cells: [{ title: '属性だけ AES', detail: 'アカウントに AES の\n鍵がない' }, { title: '発行で止まる', detail: 'KDC の暗号選択と\n鍵の取得で止まりうる', tone: 'ng' }, { title: 'サービスに届かない', detail: 'サービス側に復号失敗が\n出ない場合がある', tone: 'ng' }] },
        { title: 'ケース C', cells: [{ title: 'keytab が古い', detail: 'AD には AES の鍵がある\nkeytab は旧世代か RC4だけ' }, { title: 'AES で発行する', detail: '4769は成功になりうる' }, { title: 'AP の復号で失敗', detail: 'Available Keys が\nAES でも起こる', tone: 'ng' }] },
        { title: 'ケース D', cells: [{ title: 'RC4を明示', detail: 'レガシーな設定などで\nチケットの RC4を許す' }, { title: 'チケットは RC4で発行', detail: 'セッション鍵は AES\n（例：0x24）', tone: 'warn' }, { title: '成功するが注意', detail: 'RC4のチケットは\nオフライン解析の対象', tone: 'warn' }] }
      ] }] },

  { id: '31-kerberos-12', title: 'Kerberos の proxy チケットと転送された TGT', message: 'バックエンド宛てのチケットを渡す場合と TGT を渡す場合では、預ける資格情報の範囲が違う',
    blocks: [{ type: 'topology', groups: [
      { id: 'gp', title: 'proxy：対象サービス向けに発行された資格情報', icon: 'ticket', nodes: [
        { id: 'p1', title: 'クライアント', detail: 'バックエンド宛ての\nチケットを持つ', icon: M }, { id: 'p2', title: '前段サービス', detail: 'そのバックエンドにだけ\n認証できる', icon: S }, { id: 'p3', title: 'バックエンド', detail: '宛先のサービス', icon: S }] },
      { id: 'gf', title: 'forwarding：前段が KDC へ別の要求を出せる', icon: K, nodes: [
        { id: 'f1', title: 'クライアント', detail: 'TGT を持つ', icon: M }, { id: 'f2', title: '前段サービス', detail: 'TGT とセッション鍵で\nKDC に要求できる', icon: S }, { id: 'f3', title: 'KDC', detail: '別のサービスチケットを\n発行できる', icon: K }] }
    ], links: [{ from: 'p1', to: 'p2', label: 'チケットとセッション鍵' }, { from: 'p2', to: 'p3', label: 'その宛先だけ' }, { from: 'f1', to: 'f2', label: 'TGT とセッション鍵' }, { from: 'f2', to: 'f3', label: '別のチケットを要求' }] }] },

  { id: '31-kerberos-23', title: 'S4U2Self と S4U2Proxy の流れ', message: '前段は S4U2Self で証拠のチケットを得て、S4U2Proxy で後段宛てのチケットを要求する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'f', title: '前段のサービス', icon: S }, { id: 'k', title: 'KDC', icon: K }, { id: 'b', title: '後段のサービス', icon: S }],
      steps: [
        { id: 'f0', lane: 'f', row: 0, title: 'S4U2Self を要求', detail: '自分宛ての、利用者の\nサービスチケットを求める' },
        { id: 'k0', lane: 'k', row: 0, title: 'チケットを発行', detail: '前段宛ての、利用者の\nサービスチケット（証拠）' },
        { id: 'f1', lane: 'f', row: 1, title: 'S4U2Proxy を要求', detail: '証拠のチケットを添えて\n後段宛てを求める' },
        { id: 'k1', lane: 'k', row: 1, title: 'チケットを発行', detail: '委任の許可を確かめ\n後段宛てを発行する' },
        { id: 'f2', lane: 'f', row: 2, title: '後段に提示', detail: '利用者として\nAP_REQ を送る' },
        { id: 'b2', lane: 'b', row: 2, title: 'チケットを検証', detail: '利用者の ACL で\nアクセスを判定する', tone: 'ok' }],
      links: [{ from: 'f0', to: 'k0', label: 'S4U2Self', n: '1', dy: -14 }, { from: 'k0', to: 'f0', label: 'チケット', n: '2', dy: 14 }, { from: 'f1', to: 'k1', label: 'S4U2Proxy', n: '3', dy: -14 }, { from: 'k1', to: 'f1', label: 'チケット', n: '4', dy: 14 }, { from: 'f2', to: 'b2', label: 'AP_REQ', n: '5' }, { from: 'f0', to: 'f1' }, { from: 'f1', to: 'f2' }] }] },

  { id: '31-kerberos-25', title: '証明書信頼と鍵信頼で KDC が確かめるもの', message: '証明書信頼は CA が発行した証明書を、鍵信頼は AD に登録された公開鍵との一致を KDC が確かめる',
    blocks: [{ type: 'matrix', labelWidth: 190, rowHeight: 130, columns: [{ title: '証明書信頼（スマートカードなど）', icon: 'id-card' }, { title: '鍵信頼（Windows Hello for Business）', icon: 'key-round' }],
      rows: [
        { title: '示すもの', cells: ['CA が発行したユーザー証明書と\n秘密鍵を持つことの署名', '公開鍵を自己署名証明書の形で載せ\n秘密鍵で事前認証データに署名する'] },
        { title: 'KDC が確かめるもの', cells: ['証明書のチェーン・用途・期限・失効\n証明書とアカウントの対応付け', 'msDS-KeyCredentialLink が\n同じ公開鍵を含むこと'] },
        { title: '信頼の根拠', cells: ['CA が発行したユーザー証明書', 'AD のアカウントに登録された公開鍵\n（CA の承認ではない）'] }
      ] }],
    footer: 'どちらの方式でも、クライアントが KDC 証明書を検証する：チェーン、期限、失効、KDC Authentication の用途、ドメインに対応する名前を確かめる' },

  { id: '31-kerberos-11', title: '通常のサービス認証と User-to-user 認証', message: '通常は KDC がサービスの長期鍵でチケットを保護し、User-to-user では受信側の TGT のセッション鍵で保護する',
    blocks: [{ type: 'compare', panels: [
      { title: '通常：サービスが長期鍵を使える', sub: 'サービスの長期鍵で保護する',
        flow: [{ title: 'KDC', detail: 'サービスの長期鍵で\nチケットを保護する', icon: K, label: '発行' }, { title: 'サービスチケット', detail: '内部はサービスの\n長期鍵で保護される', icon: 'ticket', label: '提示' }, { title: '対象のサービス', detail: '自分の鍵でチケットを\n復号して処理する', icon: S, tone: 'ok' }] },
      { title: 'User-to-user：受信側が長期鍵を使えない', sub: '受信側の TGT のセッション鍵で保護する',
        flow: [{ title: 'KDC', detail: '受信側の TGT を開き\nそのセッション鍵で保護する', icon: K, label: '発行' }, { title: 'サービスチケット', detail: '内部は受信側の TGT の\nセッション鍵で保護される', icon: 'ticket', label: '提示' }, { title: '受信側', detail: '自分の TGT に対応する鍵で\nチケットを処理する', icon: M, tone: 'ok' }] }
    ] }] },

  { id: '31-kerberos-46', title: '実機確認で使う環境の構成と、各コンピューターで見る情報', message: '確認はクライアント端末、メンバー サーバー、ドメイン コントローラーの 3つの役割に分けて行う',
    blocks: [{ type: 'grid', groups: [
      { title: 'クライアント端末', cols: 3, rowHeight: 110, items: [
        { name: 'チケットとキャッシュ', detail: 'klist／klist sessions\nログオンごとの TGT と ST', icon: 'ticket' }, { name: 'KDC 探索と SPN 確認', detail: 'nltest／setspn\nサイト別の DC 選択と SPN 解決', icon: 'search' }, { name: 'パケットとアクセス結果', detail: 'pktmon・tshark／net use\nポート88・445と共有への接続', icon: 'network' }] },
      { title: 'メンバー サーバー', cols: 3, rowHeight: 110, items: [
        { name: '受け入れ側のログオン記録', detail: 'Security イベント 4624\nKerberos か NTLM かを見分ける', icon: 'file-text' }, { name: 'KDC は動かない', detail: 'kdc サービスは停止・無効\n4769は記録されない', icon: 'circle-x' }, { name: 'ファイル共有と ACL', detail: '共有フォルダーのアクセス可否\nPAC から作ったトークンで判定', icon: 'folder' }] },
      { title: 'ドメイン コントローラー', cols: 3, rowHeight: 110, items: [
        { name: 'KDC サービスと発行記録', detail: 'lsass.exe 内の Kdc・NTDS\nSecurity 4768・4769・4771', icon: 'key-round' }, { name: 'AD 属性・ポリシー・証明書', detail: 'SPN・kvno・暗号化の種類・委任\nポリシー・System 29と32', icon: 'database' }, { name: '複数 DC・別サイト・RODC', detail: '別 DC（dc02）・別サイト dc03\n子ドメイン（eu-dc01）', icon: S }] }
    ] }],
    footer: 'コマンド例はドメインを ad.example.com、役割を dc01・srv01・client01 で表す' },

  { id: '31-kerberos-47', title: '接続先の指定（名前か IP アドレスか）で分かれる認証と記録', message: '名前で接続すると Kerberos、IP アドレスで接続すると NTLM になり、klist とイベント 4624 で見分ける',
    blocks: [{ type: 'topology', groups: [
      { id: 'gn', title: '名前（FQDN）で共有に接続した場合', icon: 'globe', nodes: [
        { id: 'nc', title: 'クライアント', detail: '\\\\srv01.ad.example.com\\share', icon: M },
        { id: 'nk', title: 'KDC がチケットを発行', detail: 'SPN cifs/srv01... を解決\nklist にチケットが増える', icon: K },
        { id: 'ns', title: 'Kerberos で認証', detail: 'イベント 4624の Package は\nKerberos になる', tone: 'ok' }] },
      { id: 'gi', title: 'IP アドレスで共有に接続した場合', icon: 'network', nodes: [
        { id: 'ic', title: 'クライアント', detail: '\\\\<IP アドレス>\\share', icon: M },
        { id: 'ik', title: 'NTLM を選ぶ', detail: 'IP 宛ては Kerberos を試さない\nklist のチケットは増えない' },
        { id: 'is', title: 'サーバーが NTLM で認証', detail: 'イベント 4624は NTLM になり\nDC へ検証を依頼する（4776）', tone: 'warn' }] }
    ], links: [{ from: 'nc', to: 'nk', label: 'TGS 要求', n: '1' }, { from: 'nk', to: 'ns', label: 'チケット', n: '2' }, { from: 'ic', to: 'ik', label: 'Negotiate', n: '1' }, { from: 'ik', to: 'is', label: 'NTLM 接続', n: '2' }] }],
    footer: 'どちらも共有への接続は成功する。認証方式は klist とサーバーのイベント 4624で見分ける', footerStrong: true },

  { id: '31-kerberos-48', title: 'グループに追加しても、サインインし直すまで共有を開けない理由', message: '手元の TGT の PAC が古い所属のままなので、TGT を取り直すまで共有は拒否される',
    blocks: [{ type: 'topology', groups: [
      { id: 'gb', title: 'グループに追加した直後\n（サインインし直す前）', icon: 'user-x', nodes: [
        { id: 'b1', title: '① AD でグループを追加', detail: 'AD 上では利用者が\n新しいグループに所属する' },
        { id: 'b2', title: '② 手元の TGT は古いまま', detail: 'サインイン時に得た TGT の\nPAC には新グループがない' },
        { id: 'b3', title: '③ 共有アクセスが拒否', detail: '旧 PAC でトークンが作られ\nAccess is denied になる', tone: 'ng' }] },
      { id: 'ga', title: 'サインインし直した後\n（TGT を取り直した後）', icon: 'user-check', nodes: [
        { id: 'a1', title: '④ サインインし直す', detail: '新しい AS 交換で KDC が\n最新の所属から PAC を作る' },
        { id: 'a2', title: '⑤ 新 TGT に所属を反映', detail: 'Start Time が新しくなり\n新グループが PAC に入る' },
        { id: 'a3', title: '⑥ 共有を開ける', detail: '新 PAC でトークンが作られ\n共有の一覧が表示される', tone: 'ok' }] }
    ], links: [{ from: 'b1', to: 'b2', label: '未反映' }, { from: 'b2', to: 'b3', label: '旧 PAC' }, { from: 'a1', to: 'a2', label: '新 TGT' }, { from: 'a2', to: 'a3', label: '新 PAC' }] }],
    footer: 'AD の所属変更がアクセス判定へ届くには、TGT を取り直して新しい PAC を発行してもらう必要がある', footerStrong: true },

  { id: '31-kerberos-49', title: 'MaxPacketSize の設定値と要求サイズで分かれる通信経路', message: '既定の 0 は常に TCP 88 で成功し、2000 では UDP 88 でエラー 52 になり TGS 交換が失敗する',
    blocks: [{ type: 'topology', groups: [
      { id: 'g0', title: '既定（未設定または0）', icon: 'settings', nodes: [
        { id: 'p0a', title: '最初から TCP 88を使う', detail: 'UDP を試さず\nKDC へ TCP で送る' }, { id: 'p0b', title: 'チケット取得に成功', detail: 'PAC が大きくても\n応答切れが起きない', tone: 'ok' }] },
      { id: 'g1', title: '1465を設定した場合', icon: 'settings', nodes: [
        { id: 'p1a', title: '要求が上限を超える', detail: '約1.6KB の TGS 要求は\n1465より大きいため TCP 88' }, { id: 'p1b', title: 'チケット取得に成功', detail: 'TCP 88でやり取りされ\nエラーは起きない', tone: 'ok' }] },
      { id: 'g2', title: '2000を設定した場合', icon: 'settings', nodes: [
        { id: 'p2a', title: 'UDP 88で送信→エラー52', detail: '要求が上限内のため UDP 送信\nKDC が応答過大（52）を返す', tone: 'warn' }, { id: 'p2b', title: 'TGS 交換が失敗する', detail: 'AS は TCP へ切替成功するが\nTGS は切替せず0xc0000206', tone: 'ng' }] }
    ], links: [{ from: 'p0a', to: 'p0b' }, { from: 'p1a', to: 'p1b' }, { from: 'p2a', to: 'p2b' }] }],
    footer: 'Windows Vista 以降は既定値0（常に TCP 88）が安定。UDP 設定へ変えると TGS 取得に失敗し得る' }
];
