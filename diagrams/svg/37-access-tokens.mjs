// 第37章 アクセス トークンの図（svgfig の型による定義）。中身は diagrams/src/37-access-tokens.mjs と同じ。
export const figures = [
  { id: '37-access-tokens-08', title: 'アクセスの判定に使う入力と順序', message: 'トークン、要求マスク、記述子を入力に、整合性の検査を DACL の評価より先に行う',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'gi', title: '判定の入力', icon: 'log-in', nodes: [
        { id: 'th', title: 'リソースを開くスレッド', detail: '偽装中とは限らない', icon: 'user' },
        { id: 'sd', title: '対象のセキュリティ記述子', detail: '整合性ラベルと DACL を持つ', icon: 'file-lock' },
        { id: 'mk', title: '要求したアクセス マスク', detail: 'どの権限で開くか', icon: 'list-checks' }] },
      { id: 'gs', title: '判定の順序', icon: 'list-ordered', nodes: [
        { id: 's1', title: '1 トークンの選択', detail: '十分なレベルで偽装していれば\n偽装トークン、そうでなければ\nプロセスのプライマリ トークン', icon: 'id-card' },
        { id: 's2', title: '2 整合性の検査', detail: 'トークンの整合性レベルと\n対象のラベルを比べる\nDACL の評価より前に行う', icon: 'gauge' },
        { id: 's3', title: '3 DACL の評価', detail: '許可・拒否 ACE を\nSID と属性で照合する\ndeny-only の SID は\n拒否の評価にだけ使い\n無効な SID は使わない', icon: 'scale' },
        { id: 's4', title: '4 ハンドルの作成', detail: '許可なら要求した権限をもつ\nハンドルが作られる', icon: 'key-round' }] },
      { id: 'gn', title: '補足', icon: 'info', nodes: [
        { id: 'n3', title: '別に関係するもの', detail: '制限 SID（3.1節）\n特権、条件付き認可', icon: 'circle-help' },
        { id: 'n4', title: '取得後の操作', detail: 'ハンドルの権限で動き、\nグループ変更後も残る', icon: 'circle-help' }] }
    ], links: [{ from: 'th', to: 's1', label: '要求' }, { from: 'sd', to: 's2', label: '整合性ラベル' }, { from: 'sd', to: 's3', label: 'DACL' }, { from: 'mk', to: 's4', label: '要求した権限' }, { from: 's1', to: 's2' }, { from: 's2', to: 's3' }, { from: 's3', to: 's4' }, { from: 's3', to: 'n3', dash: true }, { from: 's4', to: 'n4', dash: true }] }] },

  { id: '37-access-tokens-10', title: '4つの「トークン」の違い', message: '同じ「トークン」でも、Windows のアクセストークンは Kerberos や OAuth のものとは別物',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'own', title: 'この章で扱うトークン', icon: 'id-card', nodes: [
        { id: 'win', title: 'Windows アクセストークン', detail: 'Windows のカーネルが保護する\nセキュリティ オブジェクト\nプロセスやスレッドが\n誰として動くかを表す', icon: 'id-card' }] },
      { id: 'other', title: '名前が同じでも別のもの', icon: 'ticket', nodes: [
        { id: 'ker', title: 'Kerberos サービスチケット', detail: '認証・認可情報が入る\nサーバーが検証してクライアントの\nWindows コンテキストを作る', icon: 'ticket' },
        { id: 'sspi', title: 'SSPI の認証用トークン', detail: 'SSPI（Windows の認証の API）が\n相手へ渡す\n認証用のバイナリー トークン', icon: 'file-key' },
        { id: 'oauth', title: 'OAuth アクセストークン、JWT', detail: 'HTTP の Bearer ヘッダーへ載せる\nアプリ独自の認可と Windows の\nリソースアクセスを結び付ける設計が必要', icon: 'globe' }] }
    ], links: [{ from: 'ker', to: 'win', label: '検証して作る' }, { from: 'oauth', to: 'win', label: '別に結び付ける設計が必要', dash: true }] }] },

  { id: '37-access-tokens-01', title: 'プロセスのプライマリ トークンとスレッドの偽装トークン', message: 'スレッドは偽装トークンがあればそれを、なければプライマリ トークンを実効トークンにする',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gc', title: 'クライアント', icon: 'user', nodes: [
        { id: 'cl', title: 'クライアント', detail: '認証済みの利用者', icon: 'user' }] },
      { id: 'svc', title: 'サービスのプロセス', icon: 'cog', nodes: [
        { id: 'pri', title: 'プライマリ トークン', detail: 'サービスの SID と特権\nプロセスが常に持つ', icon: 'id-card' },
        { id: 'th', title: '処理スレッド', detail: '実効トークン：偽装トークンがあれば\nそれを、なければプライマリ トークンを使う\n偽装を終えるとプライマリ トークンに戻る', icon: 'waypoints' },
        { id: 'imp', title: '偽装トークン', detail: 'クライアントの SID と特権\nレベルで用途が変わる', icon: 'id-card' }] },
      { id: 'gr', title: '対象のリソース', icon: 'file-lock', nodes: [
        { id: 'res', title: '対象のリソース', detail: 'ACL で判定', icon: 'file-lock' }] }
    ], links: [{ from: 'pri', to: 'th', label: '通常' }, { from: 'imp', to: 'th', label: '偽装中' }, { from: 'cl', to: 'imp', label: '認証して接続' }, { from: 'th', to: 'res', label: 'アクセス' }] }] },

  { id: '37-access-tokens-04', title: 'リソース側のコンピューターがトークンを作る', message: 'リソース側の LSA が、認証で得た SID に自分のローカル グループと特権を加えてトークンを作る',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ga', title: '認証', icon: 'log-in', nodes: [
        { id: 'auth', title: '認証で得た情報', detail: 'ユーザーの SID\nグローバル・ユニバーサル\nグループの SID（入れ子を含む）', icon: 'id-card' }] },
      { id: 'gl', title: 'リソース側の LSA が加えるもの', icon: 'plus', nodes: [
        { id: 'la', title: 'A の LSA が加えるもの', detail: 'コンピューター A（リソース側）\nローカル Administrators\nローカル セキュリティ\nポリシーの特権', icon: 'monitor' },
        { id: 'lb', title: 'B の LSA が加えるもの', detail: 'コンピューター B（リソース側）\nローカル Users\nローカル セキュリティ\nポリシーの特権', icon: 'monitor' }] },
      { id: 'gt', title: '各コンピューターで作るトークン', icon: 'id-card', nodes: [
        { id: 'ta', title: 'A でのトークン', detail: 'ユーザーとグループの SID\n+ ローカル Administrators\n+ A の特権', icon: 'id-card' },
        { id: 'tb', title: 'B でのトークン', detail: 'ユーザーとグループの SID\n+ ローカル Users\n+ B の特権', icon: 'id-card' }] }
    ], links: [{ from: 'auth', to: 'la' }, { from: 'auth', to: 'lb' }, { from: 'la', to: 'ta', label: '組み立て' }, { from: 'lb', to: 'tb', label: '組み立て' }] }],
    footer: 'クライアントのプライマリ トークンは届かない：リソース側は、認証で得た情報から自分の環境で使うトークンを作る\nトークンは各コンピューターで作る：クライアント側の whoami の出力が、リソース側の評価と同じとは限らない' },

  { id: '37-access-tokens-07', title: 'SID、ログオン ID、Token ID、セッション番号', message: '2つのトークンは SID とセッション番号が同じで、ログオン ID と Token ID が違う',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'gs', title: '主体', icon: 'fingerprint-pattern', nodes: [
        { id: 'sid', title: 'SID', detail: '永続的な主体\n末尾の RID は 1118\n通常用と管理用のトークンで同じ値', icon: 'fingerprint-pattern' }] },
      { id: 'gt', title: 'トークン', icon: 'id-card', nodes: [
        { id: 'tA', title: 'トークン（通常用）', detail: 'SID：…-1118\nログオン ID：0x32aaf\nToken ID：このトークンだけの値', icon: 'id-card' },
        { id: 'tB', title: 'トークン（管理用）', detail: 'SID：…-1118\nログオン ID：0x26aea\nToken ID：このトークンだけの値', icon: 'id-card' }] },
      { id: 'gk', title: 'Kerberos チケット', icon: 'ticket', nodes: [
        { id: 'kA', title: 'Kerberos チケット\n（通常用）', detail: 'Cached Tickets：8件\nログオン セッションごとに保持される', icon: 'ticket' },
        { id: 'kB', title: 'Kerberos チケット\n（管理用）', detail: 'Cached Tickets：5件\nログオン セッションごとに保持される', icon: 'ticket' }] }
    ], links: [{ from: 'sid', to: 'tA', label: '同じ SID' }, { from: 'sid', to: 'tB', label: '同じ SID' }] }],
    footer: 'セッション番号 1：リモート デスクトップ サービスの画面のセッション\nログオン ID 0x32aaf：通常用のログオン セッション\nログオン ID 0x26aea：管理用のログオン セッション' },

  { id: '37-access-tokens-03', title: 'グループの所属、チケット、トークンが変わる時点', message: 'AD の所属は追加で変わるが、チケットとトークンはサインインし直すまで変わらない',
    blocks: [{ type: 'timeline', labelWidth: 280, phases: ['サインインの時点', '追加した後', 'purge の後', 'サインインし直した後'], phaseLinks: ['① 追加', '② purge', '③ サインイン'], rows: [
      { title: 'DC：AD でのグループの所属', icon: 'database', spans: [
        { cols: 1, title: 'Sales Team だけ' },
        { cols: 3, title: 'Sales Team と Project Alpha', tone: 'ok' }] },
      { title: '端末：Kerberos チケット', icon: 'ticket', spans: [
        { cols: 2, title: 'サインインで取得したチケット', detail: '①の追加では変わらない' },
        { cols: 1, title: 'チケットなし', detail: 'purge の後', tone: 'warn' },
        { cols: 1, title: '新しいチケット', detail: '新しいログオンの後', tone: 'ok' }] },
      { title: '端末：PowerShell の\nプロセスのトークン', icon: 'id-card', spans: [
        { cols: 3, title: 'サインインで作られたトークン', detail: 'Sales Team だけ。①と②の後も同じ（画面37-10a）', tone: 'warn' },
        { cols: 1, title: '新しいトークン', detail: 'Project Alpha を\n含む（画面37-10b）', tone: 'ok' }] }
    ] }] },

  { id: '37-access-tokens-09', title: '偽装レベルごとにできること', message: '偽装レベルが上がるほど、クライアントとしてできる操作の範囲が広がる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'Security\nAnonymous', detail: 'クライアントを\n識別も偽装も\nできない' },
      { title: 'Security\nIdentification', detail: '身元と特権を\n問い合わせられる\nその主体では\nリソースを操作しない' },
      { title: 'Security\nImpersonation', detail: 'サーバーの\nローカル環境で\nクライアントとして\n操作できる', tone: 'ok' },
      { title: 'Security\nDelegation', detail: '条件が整えば\nリモート環境でも\nクライアントとして\n操作できる', tone: 'ok' }] }],
    footer: '偽装できるのは Impersonation 以上：Identification のトークンは、SeImpersonatePrivilege があっても偽装には使えない\nネットワーク経由では結果が変わる：プロトコル、委任設定、サービスの能力で決まる' },

  { id: '37-access-tokens-15', title: '二段目のネットワークアクセスで調べるもの', message: 'ローカルリソースは偽装で開けるが、別のサーバーへ利用者として接続するには委任が要る',
    blocks: [
      { type: 'topology', gap: 140, groups: [
        { id: 'gu', title: '利用者', icon: 'user', nodes: [
          { id: 'us', title: '利用者', detail: '前段に接続する', icon: 'user' }] },
        { id: 'fe', title: '前段のサーバー', icon: 'server', nodes: [
          { id: 'imp', title: '偽装トークン', detail: '利用者の SID と特権\nSecurityImpersonation', icon: 'id-card' },
          { id: 'fa', title: 'ファイル A', detail: '利用者の ACL に従って開ける', icon: 'file' }] },
        { id: 'be', title: '後段のサーバー', icon: 'server', nodes: [
          { id: 'db', title: 'データベース B', detail: '利用者としては接続できない', icon: 'database', tone: 'ng' },
          { id: 'wn', title: '非制約委任を広く\n有効にするのは\n危険な代替', icon: 'triangle-alert', tone: 'warn' }] }
      ], links: [{ from: 'us', to: 'imp', label: '接続' }, { from: 'imp', to: 'fa', label: 'ローカルで開く' }, { from: 'imp', to: 'db', label: '委任が要る', dash: true }] },
      { type: 'grid', groups: [{ title: '二段目が失敗したときに調べるもの', cols: 6, rowHeight: 80, items: [
        { name: 'B の ACL', icon: 'file-lock' }, { name: '委任の方式', icon: 'git-branch' }, { name: 'SPN', icon: 'tag' },
        { name: 'サービス\nアカウント', icon: 'user-cog' }, { name: '利用者の\n委任できない設定', icon: 'ban' }, { name: '認証\nパッケージ', icon: 'package' }] }] }] },

  { id: '37-access-tokens-02', title: 'UAC のフィルター済みトークンと完全なトークン', message: '同じユーザー SID でも、通常用と管理用のトークンは権限の面で違う',
    blocks: [{ type: 'timeline', labelWidth: 250, phases: ['通常の操作：フィルター済みトークン（通常用）', '昇格したとき：完全なトークン（管理用）'], phaseLinks: [''], rows: [
      { title: 'Administrators', icon: 'users', spans: [
        { cols: 1, title: '拒否専用（deny-only）', tone: 'warn' },
        { cols: 1, title: '有効（Enabled group）', tone: 'ok' }] },
      { title: '特権', icon: 'key-round', spans: [
        { cols: 1, title: '5件（標準ユーザーと同じ）' },
        { cols: 1, title: '24件（多くは Disabled）' }] },
      { title: '整合性レベル', icon: 'gauge', spans: [
        { cols: 1, title: 'Medium（S-1-16-8192）' },
        { cols: 1, title: 'High（S-1-16-12288）' }] },
      { title: '使われるプロセス', icon: 'app-window', spans: [
        { cols: 1, title: 'エクスプローラーとその子プロセス' },
        { cols: 1, title: '昇格して起動した新しいプロセス' }] }
    ] }],
    footer: '管理者のサインイン（Admin Approval Mode）：2つのトークンと 2つのログオン セッションが作られ、Linked Logon ID で互いを指す' },
  { id: '37-access-tokens-14', title: '制限トークンの2つのアクセス チェック', message: '制限 SID があると 2回照合し、どちらでも許可されたときだけ操作を認める',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'gr', title: '制限トークン', icon: 'lock', nodes: [
        { id: 'rt', title: '制限トークン', detail: 'CreateRestrictedToken で\n元のトークンから作る\n特権の削除\nSID の deny-only 化\n制限 SID の追加：\n2回目の照合先を加える\n許可されるアクセスは\n元のトークンを超えない', icon: 'lock' }] },
      { id: 'gc', title: 'アクセス チェック', icon: 'scale', nodes: [
        { id: 'c1', title: '通常 SID の判定', detail: 'グループ SID などで\n通常どおり照合する', icon: 'scan-search' },
        { id: 'c2', title: '制限 SID の判定', detail: '制限 SID の一覧で\nもう一度照合する', icon: 'scan-search' }] },
      { id: 'go', title: '結果', icon: 'circle-check', nodes: [
        { id: 'ok', title: '両方で許可', detail: 'どちらの判定でも\n許可されたときだけ\n操作を認める', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'rt', to: 'c1', label: '通常 SID' }, { from: 'rt', to: 'c2', label: '制限 SID' }, { from: 'c1', to: 'ok', label: '許可' }, { from: 'c2', to: 'ok', label: '許可' }] }],
    footer: '制限 SID に広い許可を付けても、通常 SID の拒否は無視できない：制限トークンは、もともとある能力を狭めるものである' },

  { id: '37-access-tokens-12', title: 'クレームを使うための設定と結果', message: 'クレームの種類と、DC・クライアント両方のポリシーを設定すると、トークンにクレームが入る',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gs', title: 'ユーザー クレームを使うための 3つの設定', icon: 'settings', nodes: [
        { id: 'a1', title: '1 AD のクレームの種類：\nクレームの種類を作る', detail: 'New-ADClaimType で作る\nソース属性：department\n対象のクラス：ユーザー\nSet-ADUser で department を Sales にしておく', icon: 'tags' },
        { id: 'b1', title: '2 DC の KDC のポリシー：\nクレームのサポート', detail: 'GPO：Domain Controllers\nKerberos Claims\nEnabled・Supported\nEnableCbacAndArmor = 1\nCbacAndArmorLevel = 1', icon: 'server' },
        { id: 'c1', title: '3 クライアントのポリシー：\nクレームのサポート', detail: 'CLIENT01 のある OU に GPO をリンクする\nEnableCbacAndArmor = 1\n再起動してサインインし直す', icon: 'monitor' }] },
      { id: 'gr', title: '結果', icon: 'id-card', nodes: [
        { id: 'rs', title: 'サインインし直したユーザーのトークン', detail: 'ユーザー クレーム：department = Sales が入る\n（whoami /claims）\nグループの一覧に Claims Valid\n（S-1-5-21-0-0-0-497）が加わる\nクレームは AD の属性値から作られ、\nグループの SID とは別の情報として入る', icon: 'id-card', tone: 'ok' }] }
    ], links: [{ from: 'a1', to: 'rs', label: '定義する' }, { from: 'b1', to: 'rs', label: '有効にする' }, { from: 'c1', to: 'rs', label: '有効にする' }] }] },

  { id: '37-access-tokens-13', title: 'MIC が DACL より先に書き込みを止める例', message: 'Medium は DACL が許していても MIC で止まり、High は MIC と DACL の両方を通る',
    blocks: [{ type: 'compare', panels: [
      { title: '昇格していない PowerShell（Medium）', sub: 'echo normal >>　S-1-16-8192',
        flow: [
          { title: '追記を要求', detail: 'echo normal >>\nMedium　S-1-16-8192', icon: 'terminal', label: '1' },
          { title: '整合性の検査', detail: 'High のラベルに Medium は書けない\n（No-Write-Up）', icon: 'gauge', label: '2' }],
        result: { ok: false, title: 'Access is denied.', detail: '内容は init のまま\nDACL が Everyone:(F) でも MIC が先に評価されるので書けない' } },
      { title: '昇格した PowerShell（High）', sub: 'echo elevated >>　S-1-16-12288',
        flow: [
          { title: '追記を要求', detail: 'echo elevated >>\nHigh　S-1-16-12288', icon: 'terminal', label: '1' },
          { title: '整合性の検査', detail: 'High の主体は\nNo-Write-Up に当たらない', icon: 'gauge', label: '2' },
          { title: 'DACL の評価', detail: 'Everyone:(F)\nフル コントロールを許す', icon: 'scale', label: '3' }],
        result: { ok: true, title: '追記に成功', detail: '内容は init と elevated になる' } }
    ] }],
    footer: '対象のファイル（MicTest の test.txt）：DACL：Everyone にフル コントロール（Everyone:(F)）\n整合性ラベル：High と (NW)（No-Write-Up。低い整合性の書き込みを禁じる）' }
];
