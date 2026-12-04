// 第47章 セキュリティ設定の図（svgfig の型による定義）。中身は diagrams/src/47-security-settings.mjs と同じ。
export const figures = [
  { id: '47-security-settings-01', title: 'テンプレートの取得から実効状態の構成まで', message: 'GPSvc が GPO を選び、Security CSE がテンプレートを取得し、SCE が実効状態を作る',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'dc', title: 'DC', icon: 'server', nodes: [{ id: 'gpo', title: 'GPC と GPT', detail: '世代・拡張情報\nINF', icon: 'database' }] },
      { id: 'cl', title: '対象の端末', icon: 'monitor', nodes: [
        { id: 'gps', title: 'GPSvc', detail: '対象の GPO を選ぶ\n範囲・権限・WMI', icon: 'cog' },
        { id: 'cse', title: 'Security CSE', detail: 'テンプレートを取得して統合する', icon: 'puzzle' },
        { id: 'sce', title: 'SCE（セキュリティ\nエンジン）', detail: '取り込み・構成・分析を\n受け持ち、\nシステム API を呼ぶ', icon: 'shield-check' }] },
      { id: 'ef', title: '統合と構成の先', icon: 'layers', nodes: [
        { id: 'db', title: 'セキュリティ DB', detail: '設定と履歴・以前の値', icon: 'database' },
        { id: 'api', title: 'LSA・SAM・SCM', detail: '権利・アカウント・サービス', icon: 'key-round' },
        { id: 'acl', title: 'ファイル・キー', detail: '継承・明示 ACE・永続性', icon: 'folder-lock' }] }
    ], links: [{ from: 'gpo', to: 'gps', label: '取得', n: 1 }, { from: 'gps', to: 'cse', n: 2 }, { from: 'cse', to: 'sce', n: 3 },
      { from: 'sce', to: 'db', label: '統合' }, { from: 'sce', to: 'api', label: 'システム API' }, { from: 'sce', to: 'acl', label: 'オブジェクト構成' }] }],
    footer: '別の CSE が処理する設定は、この経路を通らない', footerStrong: true },

  { id: '47-security-settings-04', title: '編集拡張と CSE の分担', message: '編集拡張がテンプレートを GPO に保存し、端末の CSE とセキュリティ エンジンが実効状態を構成する',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'adm', title: '管理側', icon: 'monitor', nodes: [
        { id: 'ed', title: '編集拡張', detail: '設定を入力して\nテンプレートを保存する', icon: 'puzzle' },
        { id: 'val', title: 'エディターの値', detail: 'テンプレートの内容', icon: 'file-text' }] },
      { id: 'gpo', title: 'GPO（テンプレートの保存先）', icon: 'database', nodes: [{ id: 'org', title: 'GPC と GPT', detail: 'GPC は AD DS\nGPT は SYSVOL', icon: 'database' }] },
      { id: 'cl', title: '対象の端末', icon: 'hard-drive', nodes: [
        { id: 'cse', title: 'Security CSE', detail: 'テンプレートを取得して統合する', icon: 'puzzle' },
        { id: 'sce', title: 'SCE', detail: 'セキュリティ エンジン\nシステム API で構成する', icon: 'shield-check' },
        { id: 'eff', title: '実効状態', detail: 'LSA・SAM・SCM\nファイルとキーの ACL', icon: 'activity' }] }
    ], links: [{ from: 'ed', to: 'org', label: '保存', n: 1 }, { from: 'org', to: 'cse', label: '取得', n: 2 }, { from: 'cse', to: 'sce', n: 3 }, { from: 'sce', to: 'eff', n: 4 },
      { from: 'ed', to: 'val', label: '表示', dash: true }, { from: 'val', to: 'eff', label: '一致するとは限らない', dash: true }] }],
    footer: 'エディターに見える値はテンプレートの内容で、端末の実効状態とは別の場所、別の時点で決まる', footerStrong: true },

  { id: '47-security-settings-05', title: 'セキュリティエンジンの4つのモード', message: '端末の設定を変えるのは configure モードだけである',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g1', title: 'テンプレート', icon: 'file-text', nodes: [{ id: 'inf', title: 'INF ファイル', detail: 'テンプレート', icon: 'file-text' }] },
      { id: 'db', title: 'セキュリティ DB', icon: 'database', nodes: [
        { id: 'base', title: '取り込んだ設定', detail: 'configure の設定元\nanalyze の基準', icon: 'database' },
        { id: 'res', title: '分析の結果', detail: '別の領域に保存する', icon: 'clipboard-list' }] },
      { id: 'g3', title: '端末', icon: 'hard-drive', nodes: [{ id: 'sys', title: '端末の設定', detail: 'LSA：ログオンの権利\nSAM：アカウント\nSCM：サービス\nACL：ファイルとキー\n監査の設定', icon: 'hard-drive' }] }
    ], links: [{ from: 'inf', to: 'base', label: 'import', dy: -14 }, { from: 'base', to: 'inf', label: 'export', dy: 14 }, { from: 'base', to: 'sys', label: 'configure', tone: 'ok' },
      { from: 'sys', to: 'res', label: 'analyze' }, { from: 'base', to: 'res', label: '比べる', dash: true }] }],
    footer: 'configure モードだけが端末の設定を変える', footerStrong: true },

  { id: '47-security-settings-03', title: 'GPO の競合で一覧が置き換わる例', message: '子 OU の「サービスとしてログオン」の一覧が親の一覧を置き換え、結果は B だけになる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'op', title: '親 OU', icon: 'building-2', nodes: [{ id: 'pg', title: '親 OU の GPO', detail: 'サービスとしてログオン\nグループ A を指定', icon: 'file-text' }] },
      { id: 'oc', title: '子 OU', icon: 'building-2', nodes: [{ id: 'cg', title: '子 OU の GPO', detail: 'サービスとしてログオン\nグループ B を指定', icon: 'file-text' }] },
      { id: 'pc', title: '子 OU にあるコンピューター', icon: 'monitor', nodes: [
        { id: 'eff', title: '実効の設定', detail: 'サービスとしてログオン\nグループ B だけ', icon: 'list-checks' },
        { id: 'lost', title: 'A で動くサービス', detail: '次の起動の\nログオンで失敗する', icon: 'circle-x', tone: 'ng' },
        { id: 'fix', title: '対処', detail: '必要な主体はすべて、勝つ側\n（子 OU）の GPO の一覧に入れる', icon: 'wrench', tone: 'ok' }] }
    ], links: [{ from: 'pg', to: 'cg', label: '先に適用', n: 1 }, { from: 'cg', to: 'eff', label: '置き換え', n: 2 }, { from: 'eff', to: 'lost', label: 'A は権利を失う' }, { from: 'lost', to: 'fix' }] }],
    footer: 'ほかの設定は別に確かめる：すべてのリストや ACL が、この例のように置き換わるわけではない', footerStrong: true },

  { id: '47-security-settings-07', title: 'アカウントポリシーが効く範囲', message: 'ドメインのルートの GPO は DC がドメインのアカウントに使い、OU の GPO はローカルアカウントにだけ効く',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'dom', title: 'ドメイン', icon: 'building-2', nodes: [
        { id: 'rg', title: 'ドメインのルートに\nリンクした GPO', detail: '通常は\nDefault Domain Policy', icon: 'file-text' },
        { id: 'dc', title: 'DC', detail: 'ドメインの\nポリシーを使う', icon: 'server' },
        { id: 'da', title: 'ドメインのアカウント', detail: 'パスワード・ロックアウト・Kerberos\n例：最小長は 7 のまま', icon: 'users' }] },
      { id: 'ou', title: 'OU（コンピューターを含む）', icon: 'building-2', nodes: [
        { id: 'og', title: 'OU にリンクした GPO', detail: '同じ種類の設定', icon: 'file-text' },
        { id: 'pcm', title: 'メンバー端末', icon: 'monitor' },
        { id: 'la', title: 'ローカルのアカウント', detail: '端末の SAM にある\nパスワード・ロックアウトだけ\n例：最小長が 14 になる', icon: 'user' }] }
    ], links: [{ from: 'rg', to: 'dc', label: '取得' }, { from: 'dc', to: 'da', label: '適用' }, { from: 'og', to: 'pcm', label: '適用' }, { from: 'pcm', to: 'la', dash: true }] }] },

  { id: '47-security-settings-08', title: 'ユーザーに効く PSO の決まり方', message: 'ユーザーに効く PSO は1つで、直接適用、グループ経由、ドメインのポリシーの順に決まる',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: 'はい：効くもの',
      steps: [
        { title: 'ユーザーに直接適用した PSO があるか', detail: 'いいえ：次の判断へ' }, { title: '属するグループに適用した PSO があるか', detail: 'いいえ：ドメインのポリシーへ' },
        { title: 'ドメインのポリシー', detail: 'ドメインのルートの\nGPO の値が効く', tone: 'ok' }],
      responses: [
        { title: '直接適用した PSO が効く', detail: '複数あるときは\nmsDS-PasswordSettingsPrecedence\nが最小のもの\nAD のイベント ログに警告が出る', tone: 'ok' },
        { title: 'グループ経由の PSO が効く', detail: 'ユーザーが属するグローバル\nセキュリティ グループに適用された\nPSO のうち msDS-PasswordSettingsPrecedence\nが最小のもの', tone: 'ok' }, null] }],
    footer: '効く PSO の確かめ方：msDS-ResultantPSO、Get-ADUserResultantPasswordPolicy、ADAC の View Resultant Password Settings', footerStrong: true },

  { id: '47-security-settings-09', title: 'Restricted Groups の Members と Member Of', message: 'Members は一覧が結果になり、Member Of は所属を確保するだけで他のメンバーは残る',
    blocks: [{ type: 'matrix', labelWidth: 260, rowHeight: 100, columns: [{ title: 'Members：宣言した一覧が結果になる' }, { title: 'Member Of：所属を確保するだけ' }],
      rows: [
        { title: '宣言', cells: [{ title: 'Administrators の項目', detail: 'Members にグループ A を書く' }, { title: 'グループ A の項目', detail: 'Member Of に Administrators を書く' }] },
        { title: '適用前', cells: ['Administrator（組込み）\nグループ B', 'Administrator（組込み）\nグループ B'] },
        { title: '適用後', cells: [{ title: 'Administrator（組込み）、グループ A', detail: '一覧にないグループ B は除かれる\n組込みの Administrator は除かれない', tone: 'ng' }, { title: 'Administrator（組込み）、グループ B、グループ A', detail: 'A の所属を確保する\nほかのメンバーは残る', tone: 'ok' }] }] }] },

  { id: '47-security-settings-10', title: '基本監査と高度な監査の処理の違い', message: '基本監査は Security CSE が、高度な監査は Audit CSE が処理し、実効は auditpol で確かめる',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'lb', title: '基本監査', icon: 'scroll-text', nodes: [
        { id: 'i1', title: 'GptTmpl.inf', detail: '[Event Audit]\nカテゴリ単位', icon: 'file-text' },
        { id: 'c1', title: 'Security CSE', detail: 'INF の節を読んで\n構成する', icon: 'puzzle' },
        { id: 'gt', title: '上書きの設定', detail: '有効（1・実効既定）なら\n基本監査は適用されない', icon: 'toggle-right', tone: 'warn' }] },
      { id: 'hub', title: '実効', icon: 'activity', nodes: [{ id: 'hub', title: '実効の監査設定', detail: 'auditpol で確かめる\nGPO のレポートの値と\n合わないことがある', icon: 'activity' }] },
      { id: 'la', title: '高度な監査', icon: 'scroll-text', nodes: [
        { id: 'i2', title: 'audit.csv', detail: '高度な監査\nサブカテゴリ単位', icon: 'file-text' },
        { id: 'c2', title: 'Audit CSE', detail: 'Auditcse.dll が\n読んで適用する', icon: 'puzzle' }] }
    ], links: [{ from: 'i1', to: 'c1' }, { from: 'c1', to: 'gt' }, { from: 'gt', to: 'hub' }, { from: 'i2', to: 'c2' }, { from: 'c2', to: 'hub' }] }] },

  { id: '47-security-settings-11', title: 'GPO が外れたあとに残る設定', message: 'GPO が外れると、以前の値の記録があれば戻り、なければ構成された値が残る',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'g1', title: 'GPO が外れた', icon: 'unlink', nodes: [
        { id: 'tr', title: 'GPO が外れた', detail: '対象外になった\nまたは設定が未定義', icon: 'unlink' },
        { id: 'ex2', title: '別 CSE の例：高度な監査\n（Audit CSE）', detail: 'secedit.sdb を使わない\nこの例では、リンクを外すと\nNo Auditing になり\n適用前の値には戻らなかった', tone: 'warn' }] },
      { id: 'g2', title: '判断', icon: 'git-branch', nodes: [{ id: 'q', title: 'DB に以前の値の\n記録があるか', icon: 'database' }] },
      { id: 'g3', title: '結果', icon: 'circle-check', nodes: [
        { id: 'yes', title: '以前の値へ戻る', detail: 'GPO が設定を定義しなくなると\nDB に記録した値に戻る', tone: 'ok' },
        { id: 'no', title: '構成された値が残る', detail: '記録がなければそのまま残る\nこの状態を tattooing と呼ぶ', tone: 'warn' },
        { id: 'ex1', title: '戻らない可能性がある設定', detail: 'ファイル・レジストリのセキュリティ\n以前の値が存在しない設定' }] }
    ], links: [{ from: 'tr', to: 'q' }, { from: 'q', to: 'yes', label: 'はい' }, { from: 'q', to: 'no', label: 'いいえ' }, { from: 'no', to: 'ex1', dash: true }, { from: 'tr', to: 'ex2', label: '別経路', dash: true }] }],
    footer: 'データベースを削除すると以前の値の記録が消え、GPO を外しても値が戻らなくなる', footerStrong: true },

  { id: '47-security-settings-06', title: 'Security Settings の分野と処理する拡張', message: '分野ごとに、設定の入れ物と処理する拡張が決まっている',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'f', title: 'エディターの分野', icon: 'list', nodes: [
        { id: 'c1', title: 'アカウントポリシー', detail: 'パスワード・ロックアウト・\nKerberos' },
        { id: 'c2', title: 'ローカルポリシー', detail: '基本監査・ユーザー権利・\nSecurity Options' },
        { id: 'c3', title: 'Restricted Groups', detail: 'ローカルグループのメンバー' },
        { id: 'c4', title: 'サービス・レジストリ・ファイル', detail: '対象の起動とセキュリティ' },
        { id: 'c5', title: '高度な監査ポリシー', detail: 'サブカテゴリごとの監査' },
        { id: 'c6', title: 'Windows Firewall\n公開キー ポリシー' }] },
      { id: 'd', title: '設定の入れ物', icon: 'file-text', nodes: [
        { id: 'inf', title: 'GptTmpl.inf', detail: 'INF 形式のテンプレート\n[System Access]\n[Kerberos Policy]\n[Event Audit]\n[Privilege Rights]\n[Group Membership]\n[Registry Values]', icon: 'file-text' },
        { id: 'csv', title: 'audit.csv', detail: '高度な監査の設定', icon: 'file-text' },
        { id: 'own', title: '独自のデータ形式', icon: 'file-text' }] },
      { id: 'e', title: '処理する拡張', icon: 'puzzle', nodes: [
        { id: 'sce', title: 'Security CSE', detail: '共通の経路\n取得・統合・構成を\nSCE が受け持つ\n16時間ごとの再適用は\nこの拡張の動作', icon: 'puzzle' },
        { id: 'acse', title: 'Audit CSE', detail: 'Auditcse.dll', icon: 'puzzle' },
        { id: 'ext', title: '独自の拡張', icon: 'puzzle' }] }
    ], links: [{ from: 'c1', to: 'inf' }, { from: 'c2', to: 'inf' }, { from: 'c3', to: 'inf' }, { from: 'c4', to: 'inf' }, { from: 'inf', to: 'sce' },
      { from: 'c5', to: 'csv' }, { from: 'csv', to: 'acse' }, { from: 'c6', to: 'own' }, { from: 'own', to: 'ext' }] }] },

  { id: '47-security-settings-02', title: 'GPO と OSConfig が同じ設定を管理する場合', message: 'GPO の LSDOU が決めるのは GPO どうしの順序だけで、別の管理ソースの書き込みは止められない',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'src', title: '管理ソース', icon: 'layers', nodes: [
        { id: 'gpo', title: 'GPO', detail: 'SCT のベースライン\nDC 用とメンバー用に分ける', icon: 'file-text' },
        { id: 'osc', title: 'OSConfig（2025）', detail: 'シナリオ別ベースライン\nドリフト制御', icon: 'settings' },
        { id: 'oth', title: 'そのほかの管理ソース', detail: 'MDM・セキュリティ製品\nスクリプト・手動操作', icon: 'smartphone' }] },
      { id: 'ef', title: '実効状態', icon: 'activity', nodes: [{ id: 'eff', title: '対象の実効状態', detail: '複数の管理ソースが\n同じ設定に値を書くと\n戻し合うことがある\nLSDOU と Enforced は\nGPO どうしの順序を\n決めるだけなので\n別の管理ソースの\n書き込みは止められない\n設定ごとに管理ソースを\n1つに整理する', icon: 'activity', tone: 'warn' }] },
      { id: 'ck', title: '確認と回復', icon: 'search', nodes: [
        { id: 'aud', title: '実効監査の確認', detail: 'Audit CSE のログ\nauditpol', icon: 'scroll-text' },
        { id: 'rol', title: '解除と回復', detail: 'ACL などが残る\n場合を試験する', icon: 'undo-2' }] }
    ], links: [{ from: 'gpo', to: 'osc', label: '戻し合う', dash: true }, { from: 'gpo', to: 'eff' }, { from: 'osc', to: 'eff' }, { from: 'oth', to: 'eff' }, { from: 'eff', to: 'aud' }, { from: 'eff', to: 'rol' }] }] },

  { id: '47-security-settings-12', title: '設定が効かないときの切り分けの順序', message: '適用の対象、テンプレートの取得、拡張の処理、実効状態の順に前から確かめる',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '各段の見る場所',
      steps: [
        { title: '適用の対象に入っているか', detail: '' }, { title: 'テンプレートを取得できるか', detail: '' }, { title: '拡張は成功したか', detail: '' }, { title: '実効状態は一致するか', detail: '' },
        { title: '解除と回復を確かめたか', detail: '試験 OU で、適用だけでなく\nリンク解除・未構成・復元の後も確かめる\n永続する ACL、別の管理ソース、\n以前の値の有無を調べる', tone: 'ok' }],
      responses: [
        { title: '見る場所', detail: 'リンク・フィルター\nGPO の有効状態\nGPO ID とテンプレートの内容' },
        { title: '見る場所', detail: 'LDAP・SMB・DNS\nと認証を確かめる\nGPC と GPT の世代' },
        { title: '見る場所', detail: 'イベント ログを\nActivityID で突き合わせ\nSID 解決・対象の有無' },
        { title: '見る場所', detail: '権利・サービス・ACL\nローカル グループ\nauditpol の実効監査' }, null] }] }
];
