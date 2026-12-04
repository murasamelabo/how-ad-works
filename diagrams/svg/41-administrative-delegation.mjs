// 第41章 管理権限の委任の図（svgfig の型による定義）。中身は diagrams/src/41-administrative-delegation.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '41-administrative-delegation-03', title: '管理権限委任と Kerberos 委任の違い', message: '管理権限委任は誰が管理できるかを、Kerberos 委任はサービスの認証を決める',
    blocks: [{ type: 'matrix', labelWidth: 230, rowHeight: 110, columns: [{ title: '管理権限委任', icon: 'folder-tree' }, { title: 'Kerberos 委任', icon: 'ticket' }],
      rows: [
        { title: '決めること', cells: ['誰が AD オブジェクトを\n管理できるか', 'サービスが利用者の代わりに\n後続サービスへ認証できるか'] },
        { title: '設定する場所', cells: ['OU などの ACE\n（制御の委任ウィザードが書く）', 'Kerberos の認証フロー\n（利用者の TGT をサービスへ渡す設定）'] },
        { title: '設定しても得られないもの', cells: ['アプリケーションが利用者の資格情報で\n後続サービスへ認証できること', 'AD オブジェクトを\n管理する権限'] }] }],
    footer: '≠：一方を設定しても、他方の効果は生まれない', footerStrong: true },

  { id: '41-administrative-delegation-01', title: 'ロールグループ、OU、ACE、実行時評価', message: 'ロールグループの SID がトークンと OU の ACE に入り、DC が突き合わせて判断する',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'who', title: '主体の側', icon: 'users', nodes: [
        { id: 'rg', title: 'ロールグループ', detail: 'ACE に書く SID\n所属は別途管理', icon: 'users' },
        { id: 'tk', title: '管理者のトークン', detail: 'ロールの SID を持つ', icon: 'ticket' }] },
      { id: 'gd', title: '判断', icon: S, nodes: [{ id: 'dc', title: 'DC のアクセス判断', detail: '対象の DACL と\n要求マスク・GUID を\nトークンの SID と突き合わせる', icon: S }] },
      { id: 'what', title: '対象の側', icon: 'folder-tree', nodes: [
        { id: 'ou', title: '対象 OU の ACE', detail: 'ロールグループの SID\nタスク・子クラス・\n継承スコープ', icon: 'file-lock-2' },
        { id: 'ud', title: 'ユーザーの DACL', detail: '一般ユーザーが受ける\n限定した権利を継承', icon: 'user' }] }
    ], links: [{ from: 'rg', to: 'tk', label: '所属' }, { from: 'ou', to: 'ud', label: '継承' }, { from: 'tk', to: 'dc', label: '実行主体' }, { from: 'ud', to: 'dc' }] }],
    footer: 'ロールグループが得るのは ACE に書いた権利だけで、OU の所有者や DC のローカル管理者にはならない' },

  { id: '41-administrative-delegation-04', title: 'OU の管理スコープとフォレストのセキュリティ境界', message: 'OU は管理スコープを分けるが、互いに信頼できない管理機関はフォレストを分ける',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'fa', title: 'フォレスト A（セキュリティ境界）', icon: 'shield', nodes: [
        { id: 'aa', title: 'OU 部署 A（管理スコープ）\nOU の ACL', detail: '部署Aの管理者へ\n通常の委任', icon: 'folder' },
        { id: 'fadm', title: 'フォレストの管理者・\nDC を制御できる者', detail: 'どの OU の ACL も書き換えられ\nDC のデータベースも読める', icon: 'shield-alert', tone: 'warn' },
        { id: 'ab', title: 'OU 部署 B（管理スコープ）\nOU の ACL', detail: '部署Bの管理者へ\n通常の委任', icon: 'folder' }] },
      { id: 'fb', title: 'フォレスト B（別の組織）', icon: 'building', nodes: [
        { id: 'bo', title: 'フォレスト B の\nOU と DC', detail: '別の組織が自分の\n管理者を置く', icon: S },
        { id: 'bn', title: '互いに信頼できない\n管理機関は', detail: '組織ごとに\nフォレストを分ける', icon: 'split', tone: 'ok' }] }
    ], links: [{ from: 'fadm', to: 'aa', label: '書き換え', dx: -60 }, { from: 'fadm', to: 'ab', label: '書き換え', dx: -60 }] }] },

  { id: '41-administrative-delegation-05', title: '入れ子のグループ経由で届く委任', message: 'alice は HD-Contractors 経由で HelpDesk の SID を得るので、委任が届く',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'g1', title: '主体とトークン', icon: 'users', nodes: [
        { id: 'rk', title: '実質的に委任を与える者', detail: 'HD-Contractors のメンバーを変更できる者は\nHelpDesk の委任を誰に与えるかを決められる', icon: 'shield-alert', tone: 'warn' },
        { id: 'mgr', title: 'HD-Contractors の\nメンバーを変更できる者', icon: 'user-cog' },
        { id: 'al', title: 'alice', detail: 'HelpDesk の直接\nメンバーではない', icon: 'user' },
        { id: 'tk', title: '新しい認証での\nalice のトークン', detail: 'HD-Contractors と HelpDesk の\nSID が入る', icon: 'ticket' },
        { id: 'rm', title: '所属の経路を外した後', detail: '既存トークンの SID は直ちに消えない\n所属を反映した新しい認証が必要', icon: 'clock' }] },
      { id: 'g2', title: 'グループと OU の ACE', icon: 'folder-tree', nodes: [
        { id: 'hdc', title: 'HD-Contractors', detail: 'HelpDesk のメンバーである\nグループ', icon: 'users' },
        { id: 'hd', title: 'HelpDesk', detail: 'OU の ACE に書いたグループ', icon: 'users' },
        { id: 'ac', title: 'OU の ACE', detail: 'HelpDesk の SID で効く\n委任の ACE', icon: 'file-lock-2' }] }
    ], links: [
      { from: 'mgr', to: 'rk', dash: true }, { from: 'mgr', to: 'hdc', label: '変更' }, { from: 'al', to: 'hdc', label: '所属' },
      { from: 'hdc', to: 'hd', label: '所属' }, { from: 'hd', to: 'ac', label: '委任' }, { from: 'al', to: 'tk', label: '展開' }, { from: 'tk', to: 'rm', dash: true }] }] },

  { id: '41-administrative-delegation-06', title: 'コンピューター参加の判断', message: '新規作成と既存の再利用では、参加に必要な条件が違う',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gq', title: '判断', icon: 'list-ordered', nodes: [{ id: 'dq', title: '既存のアカウントを\n再利用する？', icon: 'circle-help' }] },
      { id: 'gm', title: '参加の方法', icon: 'monitor', nodes: [
        { id: 'reuse', title: '既存のアカウントを\n再利用して参加する', detail: '2022年10月11日以降の更新では\n次のどれかに当たらないと失敗する', icon: 'refresh-cw' },
        { id: 'nw', title: '新しいアカウントを\n作って参加する', detail: 'OU の Create Child\n（computer）を委任する\nAdd workstations to\ndomain は推奨されない', icon: 'monitor' }] },
      { id: 'gc', title: '再利用が成功する条件（どれか）', icon: 'list-checks', nodes: [
        { id: 'c1', title: '操作する者が\n作成者である', detail: 'そのアカウントを作った本人', icon: 'user-check' },
        { id: 'c2', title: '管理者グループの\nメンバーが作成', detail: 'Domain Admins\nEnterprise Admins\nAdministrators', icon: 'users' },
        { id: 'c3', title: '所有者が設定に\n載っている', detail: '「Allow computer account\nre-use during domain join」', icon: 'settings' }] }
    ], links: [{ from: 'dq', to: 'reuse', label: 'はい' }, { from: 'dq', to: 'nw', label: 'いいえ' }, { from: 'reuse', to: 'c1' }, { from: 'reuse', to: 'c2' }, { from: 'reuse', to: 'c3' }] }],
    footer: '再利用では、参加する者に Reset password、Write account restrictions、DNS ホスト名と SPN の Validated write などがさらに要る' },

  { id: '41-administrative-delegation-07', title: '1つのタスクが OU に残る2つの ACE', message: 'ウィザードの 1つのタスクが、OU に 2つの ACE を残し、子孫の user へ継承される',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gt', title: 'タスク', icon: 'wand-sparkles', nodes: [{ id: 'task', title: 'ウィザードのタスク', detail: 'Reset user passwords and\nforce password change\nat next logon', icon: 'wand-sparkles' }] },
      { id: 'og', title: 'OU に残る 2つの ACE', icon: 'folder', nodes: [
        { id: 'a1', title: 'ACE 1：Reset Password', detail: '種類：ExtendedRight（拡張権利）\nObjectType：00299570-…\nInheritedObjectType：bf967aba-…\n継承：Descendents（子孫だけ）', icon: 'key-round' },
        { id: 'a2', title: 'ACE 2：pwdLastSet\nの読み書き', detail: '種類：ReadProperty、\nWriteProperty\nObjectType：bf967a0a-…\nInheritedObjectType：bf967aba-…\n継承：Descendents（子孫だけ）', icon: 'key-round' }] },
      { id: 'gu', title: '継承先', icon: 'user', nodes: [{ id: 'usr', title: 'OU の下の user', detail: 'OU 自身には効かず\n中のユーザーが継承する', icon: 'user' }] }
    ], links: [{ from: 'task', to: 'a1', label: '作る' }, { from: 'task', to: 'a2', label: '作る' }, { from: 'a1', to: 'usr', label: '継承' }, { from: 'a2', to: 'usr', label: '継承' }] }],
    footer: '両方の ACE とも、user クラスに限る' },

  { id: '41-administrative-delegation-08', title: 'GPO のリンクの権限と編集の権限', message: 'リンクの権限は OU に、編集の権限は GPO の ACL に記録され、別々に委任できる',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'ou', title: 'OU（リンクの権限）', icon: 'folder', nodes: [
        { id: 'la', title: 'LinkAdmins', detail: 'alice が所属', icon: 'users' },
        { id: 'gl', title: 'gPLink と gPOptions', detail: 'OU の属性\nLinkAdmins が書ける', icon: 'file-pen' },
        { id: 'can', title: 'リンクの権限でできること', detail: 'GPO のリンク\nリンク順序の変更\n継承のブロック', icon: 'list-checks' }] },
      { id: 'gpo', title: 'GPO（編集の権限）', icon: 'file-text', nodes: [
        { id: 'ba', title: 'GpoEditors', detail: 'bob が所属', icon: 'users' },
        { id: 'ge', title: 'リンクされた GPO', detail: 'GPO 自身の ACL に\nGpoEditors の Edit settings', icon: 'file-text' }] },
      { id: 'gs', title: '編集の権限が要る保存先', icon: 'database', nodes: [
        { id: 'gpc', title: 'GPC（AD 側）', detail: 'ここにも編集の権限が要る', icon: 'database' },
        { id: 'gpt', title: 'GPT（SYSVOL 側）', detail: 'ここにも編集の権限が要る', icon: 'folder' }] }
    ], links: [{ from: 'la', to: 'gl', label: '委任' }, { from: 'gl', to: 'can', label: '許す' }, { from: 'gl', to: 'ge', label: 'リンク' }, { from: 'ba', to: 'ge', label: '編集' }, { from: 'ge', to: 'gpc' }, { from: 'ge', to: 'gpt' }] }] },

  { id: '41-administrative-delegation-02', title: '通常委任と保護アカウントの境界', message: 'HelpDesk への委任は通常のユーザーへ届くが、SDProp が保護対象の ACL を置き換える',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'ou', title: 'OU（HelpDesk に Reset Password を委任）', icon: 'folder', nodes: [
        { id: 'n1', title: '通常のユーザー norm01', detail: 'adminCount は空\nOU から継承した HelpDesk の ACE が付く\nReset Password が届く', icon: 'user' },
        { id: 'ace', title: 'OU の ACE', detail: 'user クラスに限定した HelpDesk の\nReset Password を OU の子孫へ継承する', icon: 'file-lock-2' },
        { id: 'p1', title: '保護されたユーザー prot01', detail: 'Print Operators のメンバー\nadminCount は 1\nHelpDesk の ACE なし', icon: 'user-lock', tone: 'warn' }] },
      { id: 'ad', title: 'AdminSDHolder と SDProp', icon: 'shield', nodes: [
        { id: 'adm', title: 'AdminSDHolder の ACL', detail: '保護対象の基準になる', icon: 'file-lock-2' },
        { id: 'sdp', title: 'SDProp', detail: 'PDC エミュレーターで既定 60分ごとに動き\n保護対象の ACL を AdminSDHolder に合わせ\n継承を無効にする', icon: 'refresh-cw' }] }
    ], links: [{ from: 'ace', to: 'n1', label: '継承' }, { from: 'ace', to: 'p1', label: '届かない', dash: true }, { from: 'adm', to: 'sdp', label: '基準' }, { from: 'sdp', to: 'p1', label: '上書き' }] }] },

  { id: '41-administrative-delegation-09', title: 'TTL 付きメンバーシップとスクリプトによる除去', message: 'TTL を付けると KDC が TGT の有効期間を短縮するが、スクリプトで外すだけでは短縮されない',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gl', title: 'TTL を使う方法', icon: 'timer', nodes: [
        { id: 'l1', title: 'メンバーシップに TTL を付ける', detail: 'AD DS の PAM 機能（Windows Server 2016）\nTTL は -MemberTimeToLive で指定\n申請・承認のワークフローは MIM で構成', icon: 'timer' },
        { id: 'l2', title: 'KDC が TGT の有効期間を短縮する', detail: 'メンバーシップに残っている時間\n（複数あれば最短のもの）に合わせる\nTGT は期限を超えて有効にならない', icon: 'clock', tone: 'ok' }] },
      { id: 'gr', title: 'スクリプトを使う方法', icon: 'terminal', nodes: [
        { id: 'r1', title: 'スクリプトが期限後に外す', detail: 'TTL は使わず、グループから\n外すだけの方法', icon: 'terminal' },
        { id: 'r2', title: 'TGT の短縮は起きない', detail: 'トークン、TGT、サービス チケット、\nセッション、ハンドルは、有効期間が\n切れるまで残ることがある', icon: 'clock', tone: 'warn' }] }
    ], links: [{ from: 'l1', to: 'l2' }, { from: 'r1', to: 'r2' }] }],
    footer: 'Microsoft Entra PIM を有効にしても、オンプレミス AD のグループは自動では JIT にならない' },

  { id: '41-administrative-delegation-11', title: '管理操作が通る接続・認証・ACL 判断', message: '管理操作は接続、認証、DC での ACL 判断の順に通り、失敗した段階で原因が違う',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '接続', detail: 'LDAP：TCP 389\nLDAPS：TCP 636\nADWS：TCP 9389\nDNS で DC を探す' },
      { title: '認証', detail: 'Kerberos で認証する\nLDAP 署名、チャネル バインディング\nTLS の強化もこの段階' },
      { title: 'DC の ACL 判断', detail: 'Write Property\nControl Access\nを確かめる' }],
      responsesTitle: '各段階で拒否されたとき',
      responses: [
        { title: '接続の失敗', detail: '権限があっても、接続が拒否されれば\nタスクは実行できない', tone: 'ng' },
        { title: '認証の失敗', detail: '署名やチャネル バインディング、TLS の\n強化による失敗は、bind の段階で拒否される', tone: 'ng' },
        { title: 'ACL の拒否', detail: 'ポートへ届いても、Write Property や\nControl Access が不足すると拒否', tone: 'ng' }] }],
    footer: '管理ツール（Ldp、Active Directory 管理センター、ActiveDirectory モジュール）から操作する。\nACL を広げても、接続や認証の失敗は解決しない。原因が違うので、失敗した段階を先に特定する' },

  { id: '41-administrative-delegation-10', title: '撤回後に残る操作の経路', message: '個人を 1つのグループから外しても、ほかの経路が残れば対象タスクを操作できる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gp', title: '操作の経路', icon: 'route', nodes: [
        { id: 'p0', title: '外したグループ', detail: 'HelpDesk から外したこの経路は閉じる', icon: 'user-minus' },
        { id: 'p1', title: '別のグループ', detail: '別のグループ経由で同じ権利が残る', icon: 'users' },
        { id: 'p2', title: '直接の ACE', detail: '個人の SID を ACE に直接書いた', icon: 'file-lock-2' },
        { id: 'p3', title: '所有者', detail: '対象の所有者としての暗黙の権利', icon: 'user-check' },
        { id: 'p4', title: '入れ子のメンバーシップ', detail: 'ほかのグループ経由でメンバーになっている', icon: 'users' },
        { id: 'p5', title: 'JEA エンドポイント', detail: '実行アカウントが操作を仲介する', icon: 'terminal' },
        { id: 'p6', title: 'サービス アカウント', detail: 'サービスの権限で操作する', icon: 'cog' },
        { id: 'p7', title: 'アプリケーション内部のロール', detail: 'アプリケーション側で権限を持つ', icon: 'app-window' }] },
      { id: 'gt', title: '結果', icon: 'flag', nodes: [{ id: 'tt', title: '対象タスクを実行できる', detail: '1つでも経路が残っていれば操作できる\n既存のセッションは、すぐには\n失効しない場合がある', icon: 'circle-alert', tone: 'warn' }] }
    ], links: [{ from: 'p0', to: 'tt', dash: true }, ...['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].map(p => ({ from: p, to: 'tt' }))] }] }
];





