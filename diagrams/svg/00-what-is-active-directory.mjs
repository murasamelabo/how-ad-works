// 序章 Active Directoryとは の図（svgfig の型による定義）。
const S = 'server';
export const figures = [
  { id: '00-what-is-active-directory-01', title: 'Active Directory Domain Services が担う4つの役割と利用の流れ',
    message: 'ドメインコントローラーの AD DS が、アカウント管理・認証・認可・設定配布を 1か所で担う',
    blocks: [{ type: 'lanes', lanes: [
      { id: 'a', title: '管理者', icon: 'user-cog' },
      { id: 'd', title: 'ドメインコントローラー（AD DS・DNS・KDC）', icon: S },
      { id: 'c', title: 'クライアント端末・利用者', icon: 'monitor' },
      { id: 's', title: 'メンバー サーバー・業務アプリ', icon: 'app-window' }],
      steps: [
        { id: 'a0', lane: 'a', row: 0, title: 'アカウントを作る', detail: 'ユーザー・グループ・\nOU を登録する' },
        { id: 'd0', lane: 'd', row: 0, title: '① アカウントと\n組織階層の管理', detail: 'スキーマと\nディレクトリ DB' },
        { id: 'c1', lane: 'c', row: 1, title: 'サインイン要求', detail: 'ドメインのアカウントで\n資格情報を提示する' },
        { id: 'd1', lane: 'd', row: 1, title: '② 認証', detail: 'Kerberos・NTLM' },
        { id: 'd2', lane: 'd', row: 2, title: '③ 認可の情報', detail: 'SID を\nチケットに入れる' },
        { id: 'c2', lane: 'c', row: 2, title: 'チケットで接続', detail: 'SID を含む\nチケットを提示' },
        { id: 's2', lane: 's', row: 2, title: 'トークンを作り\nACL と照合', detail: 'SID からアクセス\nトークンを作り\n許可を判断する' },
        { id: 'd3', lane: 'd', row: 3, title: '④ 設定の配布', detail: 'GPO・SYSVOL' },
        { id: 'c3', lane: 'c', row: 3, title: 'ポリシーを適用', detail: '起動時・サインイン時に\n設定を取得する' }],
      links: [
        { from: 'a0', to: 'd0', label: '登録・管理', n: '1' },
        { from: 'c1', to: 'd1', label: '要求', n: '2', dy: -14 },
        { from: 'd1', to: 'c1', label: 'チケット', dy: 14 },
        { from: 'd2', to: 'c2', label: 'SID を含むチケット', n: '3' },
        { from: 'c2', to: 's2', label: '提示', n: '4' },
        { from: 'd3', to: 'c3', label: 'GPO を配布', n: '5' }] }],
    footer: '4つの役割は、同じディレクトリのデータを使って連動する。サーバーが SID を ACL と照合して認可を決める' },

  { id: '00-what-is-active-directory-02', title: '「Active Directory」の名を持つ役割群とクラウド ID の位置づけ',
    message: '「AD」の名を持つ 4つの役割はオンプレミス。クラウドの ID は別のサービスで、Entra Connect で同期する',
    blocks: [
      { type: 'matrix', labelWidth: 170, columns: [
        { title: 'AD DS', icon: S, tone: 'acc' }, { title: 'AD LDS', icon: 'database' }, { title: 'AD CS', icon: 'award' }, { title: 'AD FS', icon: 'link' }],
        rows: [
          { title: '主な役割', cells: [
            { title: 'ディレクトリと認証・認可', detail: 'アカウント管理・GPO・信頼', tone: 'acc' },
            { title: 'アプリ専用のディレクトリ', detail: 'ドメインやフォレストは不要' },
            { title: '証明書の発行と失効', detail: 'オンプレミスの PKI' },
            { title: 'フェデレーション SSO', detail: 'クレームを発行する' }] },
          { title: '主なプロトコル', cells: [
            { title: 'Kerberos・NTLM・LDAP', detail: 'DNS・RPC・SMB・GPO', tone: 'acc' },
            { title: 'LDAP・LDAPS', detail: '独自のスキーマを持てる' },
            { title: 'X.509・RPC・HTTP', detail: 'CRL・OCSP・SCEP' },
            { title: 'SAML 2.0・WS-Federation', detail: 'OpenID Connect・OAuth 2.0' }] },
          { title: '本書の章', cells: [
            { title: '第1〜75章', detail: '本書の主な対象', tone: 'acc' },
            { title: '第21章', detail: '' },
            { title: '第57〜59章', detail: '' },
            { title: '第72章・第75章', detail: '' }] }
        ] },
      { type: 'grid', groups: [{ title: 'オンプレミスとクラウドをつなぐ同期', cols: 2, rowHeight: 80, items: [
        { name: 'Microsoft Entra Connect', detail: 'AD DS のアカウントを Microsoft Entra ID へ同期する', icon: 'refresh-cw' },
        { name: '管理ドメインへの同期', detail: 'Microsoft Entra ID のアカウントを Microsoft Entra Domain Services へ同期する', icon: 'cloud-download' }] }] },
      { type: 'matrix', labelWidth: 170, columns: [
        { title: 'Microsoft Entra ID', icon: 'cloud', tone: 'acc' }, { title: 'Microsoft Entra Domain Services', icon: 'cloud-cog' }],
        rows: [
          { title: '主な役割', cells: [
            { title: 'クラウドの ID とアクセス管理', detail: 'Microsoft 365・Azure・SaaS の認証と条件付きアクセス', tone: 'acc' },
            { title: 'マネージド ドメイン', detail: '既存アプリ向けにドメイン参加・GPO・LDAP を提供する' }] },
          { title: '主なプロトコル', cells: [
            { title: 'OIDC・OAuth 2.0・SAML 2.0', detail: 'Kerberos・LDAP・GPO は直接提供しない', tone: 'acc' },
            { title: 'Kerberos・NTLM・LDAP', detail: 'GPO も使える（スキーマの拡張と管理者権限は使えない）' }] },
          { title: '本書の章', cells: [
            { title: '第72章・第75章', detail: '', tone: 'acc' },
            { title: '第75章', detail: '' }] }
        ] }
    ],
    footer: '日常の「AD」は AD DS を指す。クラウドの ID は Microsoft Entra ID で、AD DS とは別のサービスである' },

  { id: '00-what-is-active-directory-03', title: '本書の案内図：3つの経路と11の部',
    message: '利用者の要求、設定の配布、DC 間の複製の3つの経路と、それを詳しく説明する部を示す',
    caption: '本書が扱う処理を、DC を中心とする3つの経路として示す。藍は利用者の要求（DC の発見、認証、リソースへのアクセスの判定）、緑は設定の配布（管理端末での編集と、端末での取得と適用）、橙は DC 間の複製である。3つの経路は同時に動くが、編集した設定が端末に届くまでには DC 間の複製も関わる。線のそばに詳しく説明する部を、下の段に3つの経路を設計し、強め、守り、運用し、外とつなぐ部を示した。',
    blocks: [
      { type: 'topology', gap: 270, groups: [
        { id: 'gd', title: 'DC', icon: S, nodes: [
          { id: 'dc', title: 'DC', detail: '構造：第I部\n役割：第IV部', icon: S },
          { id: 'dc2', title: '別の DC', detail: '同じ内容を保つ\n複製：第III部', icon: S }] },
        { id: 'gp', title: '端末', icon: 'monitor', nodes: [
          { id: 'pc', title: '利用者の端末', detail: 'サインインして\n使う', icon: 'monitor' },
          { id: 'adm', title: '管理端末', detail: 'GPO を\n編集する', icon: 'settings' }] },
        { id: 'gs', title: 'リソース', icon: 'hard-drive', nodes: [
          { id: 'srv', title: 'サーバー', detail: '共有などの\nリソースを持つ', icon: 'hard-drive' }] }
      ], links: [
        { from: 'pc', to: 'dc', label: 'DC の発見：第II部、認証：第VI部', tone: 'acc', dy: -34 },
        { from: 'dc', to: 'pc', label: '設定の取得と適用：第VII部', tone: 'ok', dy: -6 },
        { from: 'adm', to: 'dc', label: '編集：第VII部', tone: 'ok' },
        { from: 'pc', to: 'srv', label: 'アクセスの判定：第VI部', tone: 'acc' },
        { from: 'dc', to: 'dc2', label: '複製', tone: 'warn' }
      ] },
      { type: 'grid', groups: [{ title: '3つの経路を設計し、強め、守り、運用し、外とつなぐ部', cols: 5, items: [
        { name: '設計と導入\n（第V部）', detail: '設計の判断、昇格、\n参加、回復、信頼', icon: 'drafting-compass' },
        { name: '証明書と公開鍵認証\n（第VIII部）', detail: 'AD CS、証明書の\nマッピング、パスワードレス', icon: 'award' },
        { name: '防御と回復\n（第IX部）', detail: '特権の保護、検知、\nハーデニング、監査', icon: 'shield-check' },
        { name: '運用と診断\n（第X部）', detail: '平時の点検、性能、\n障害の診断', icon: 'activity' },
        { name: '連携と移行\n（第XI部）', detail: 'Linux・macOS、Entra ID、\nOS・フォレスト・クラウドの移行', icon: 'arrow-right-left' }] }] }
    ],
    footer: '3つの経路は1本の時系列ではなく同時に動くが、設定が端末に届くまでには DC 間の複製も関わる' }
];

