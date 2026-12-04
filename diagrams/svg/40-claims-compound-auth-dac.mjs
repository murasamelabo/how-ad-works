// 第40章 クレーム・複合認証・動的アクセス制御の図（svgfig の型による定義）。中身は diagrams/src/40-claims-compound-auth-dac.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '40-claims-compound-auth-dac-01', title: '静的グループのみの制御とクレーム・条件付き ACE による制御の比較', message: 'クレームと複合認証なら、属性とデバイス条件で動的に判定できる',
    blocks: [{ type: 'matrix', labelWidth: 200, rowHeight: 120, columns: [{ title: '静的グループのみのアクセス制御', icon: 'users', tone: 'ng' }, { title: 'クレームと条件付き ACE による制御', icon: 'shield-check', tone: 'ok' }],
      rows: [
        { title: '条件の増え方', cells: [
          { title: '部門×拠点×機密度の組合わせ爆発', detail: '条件が増えるたびに専用グループを\n作り続ける必要が生じる', tone: 'ng' },
          { title: 'AD 属性をクレームとして動的発行', detail: 'department などの属性値を KDC が\nチケット内へ組み込む', tone: 'ok' }] },
        { title: 'トークンの大きさ', cells: [
          { title: 'トークンと PAC の肥大化', detail: '所属 SID 数が増え Kerberos の\nチケット上限へ近づく', tone: 'ng' },
          { title: '条件式とリソース分類で中央管理', detail: '条件付き ACE と中央アクセス\nポリシーで一元的に判定する', tone: 'ok' }] },
        { title: '端末の信頼状態', cells: [
          { title: '端末の信頼状態を反映できない', detail: '管理端末か一般端末かを\nユーザー SID だけでは区別できない', tone: 'ng' },
          { title: '複合認証で端末 ID を同時に提示', detail: 'ユーザーとコンピューターの情報を\n1つのサービス チケットへ結合する', tone: 'ok' }] }] }] },

  { id: '40-claims-compound-auth-dac-02', title: 'クレーム・複合認証・動的アクセス制御・認証サイロの全体像', message: 'AD の定義、KDC、ファイル サーバーの判定、監査ログが1つの基盤で連携する',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gad', title: 'AD（構成 NC・KDC）', icon: S, nodes: [
        { id: 'a3', title: 'KDC（FAST・PAC）', detail: 'クレームと複合 ID を\nPAC へ格納', icon: 'key-round' },
        { id: 'a1', title: 'クレーム型と変換', detail: 'Claims Configuration\n属性と変換ポリシー', icon: 'tags' },
        { id: 'a2', title: '認証ポリシーとサイロ', detail: 'AuthN Policy Config\nTGT 期間・発行条件', icon: 'shield' },
        { id: 'u1', title: 'サイロの監査（DC）', detail: '監査結果を\n305／306 として記録', icon: 'file-search' }] },
      { id: 'gcl', title: 'クライアント端末', icon: 'monitor', nodes: [
        { id: 'c1', title: 'Kerberos クライアント', detail: 'FAST 装甲トンネルで\nユーザー＋端末 TGT', icon: 'monitor' }] },
      { id: 'gsrv', title: 'ファイル サーバー', icon: S, nodes: [
        { id: 's1', title: 'GPO 配布の CAP', detail: '中央アクセス ポリシー\nと規則を保持', icon: 'file-text' },
        { id: 's2', title: 'FCI とリソース属性', detail: 'RA（分類属性）と\nSP（CAP ID）を付与', icon: 'tag' },
        { id: 's3', title: 'LSA アクセス判定', detail: 'ローカル DACL と CAP の\n条件付き ACE を評価', icon: 'shield-check' },
        { id: 'u2', title: 'ステージングの記録', detail: 'CAP の差分を\n4818 として記録', icon: 'file-search' }] }
    ], links: [{ from: 'c1', to: 'a3', label: 'AS／TGS', bi: true }, { from: 'c1', to: 's3', label: 'AP-REQ' }, { from: 's3', to: 'u2', label: '4818', dash: true }, { from: 'a2', to: 'u1', label: '305／306', dash: true }] }] },

  { id: '40-claims-compound-auth-dac-04', title: 'クレーム型定義から PAC とアクセス トークンへの伝達', message: 'KDC が定義と属性値を読み、PAC を経て接続先のトークンへ展開する',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'g1', title: '構成 NC の定義', icon: 'database', nodes: [
        { id: 'd1', title: 'CN=Claim Types', detail: 'DisplayName・ID\nSourceAttribute\nAppliesToClasses' },
        { id: 'd2', title: 'User の属性の実値', detail: 'department など' },
        { id: 'd3', title: 'Computer の属性の実値', detail: 'Computer の属性と\n所属サイロ名\n（AuthenticationSilo）' }] },
      { id: 'g2', title: 'KDC の PAC 生成', icon: 'key-round', nodes: [
        { id: 'k1', title: 'PAC_CLIENT_CLAIMS_INFO', detail: 'Buffer Type 0x0D\nユーザー クレーム配列' },
        { id: 'k2', title: 'PAC_DEVICE_CLAIMS_INFO', detail: 'Buffer Type 0x0F\nデバイス クレーム配列' }] },
      { id: 'g3', title: '接続先のトークン', icon: 'ticket', nodes: [
        { id: 't1', title: 'User Claims', detail: '@User.ad://ext/...\nとして条件式から参照' },
        { id: 't2', title: 'Device Claims', detail: '@Device.ad://ext/...\nとして条件式から参照' }] }
    ], links: [{ from: 'd1', to: 'k1', label: '定義参照' }, { from: 'd2', to: 'k1', label: '属性読取' }, { from: 'd3', to: 'k2', label: '属性読取' }, { from: 'k1', to: 't1', label: 'LSA 展開' }, { from: 'k2', to: 't2', label: 'LSA 展開' }] }] },

  { id: '40-claims-compound-auth-dac-05', title: 'Kerberos Armoring（FAST）と複合認証の仕組み', message: 'FAST 装甲トンネルでユーザー認証を保護し、TGS 要求で端末の情報を結合する',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gc', title: 'クライアント端末', icon: 'monitor', nodes: [
        { id: 'c1', title: 'コンピューター TGT', detail: '端末起動時に取得\nFAST 装甲鍵の土台' },
        { id: 'c2', title: 'ユーザー TGT 要求', detail: 'FAST トンネル内で\nAS-REQ を保護送信' },
        { id: 'c3', title: 'TGS 要求（複合認証）', detail: 'ユーザー TGT と\n端末 TGT を併せて提示' }] },
      { id: 'gk', title: 'DC（KDC）', icon: S, nodes: [
        { id: 'k1', title: 'FAST 装甲の検証', detail: '事前認証を保護し\nオフライン攻撃を抑止' },
        { id: 'k2', title: '複合 ID の生成', detail: 'ユーザーと端末の情報を結合\nRequest compound authentication\nが有効なら 0x20000 が条件' }] },
      { id: 'gp', title: '複合チケット（PAC）', icon: 'ticket', nodes: [
        { id: 'p1', title: 'ユーザー SID とクレーム', detail: 'LOGON_INFO +\nCLIENT_CLAIMS_INFO' },
        { id: 'p2', title: 'デバイス SID とクレーム', detail: 'PAC_DEVICE_INFO +\nDEVICE_CLAIMS_INFO' }] }
    ], links: [{ from: 'c1', to: 'k1', label: '装甲鍵', n: 1 }, { from: 'c2', to: 'k1', label: 'AS-REQ', n: 2 }, { from: 'c3', to: 'k2', label: 'TGS-REQ', n: 3 }, { from: 'k2', to: 'p1', label: '格納' }, { from: 'k2', to: 'p2', label: '格納' }] }] },

  { id: '40-claims-compound-auth-dac-03', title: 'クレーム発行から条件付きアクセス判定までの処理フロー', message: '端末とユーザーの TGT 取得から、DACL と CAP の条件式評価まで 4段階で進む',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '端末とユーザーの\nTGT 取得', detail: '端末 TGT と\nFAST 保護下の\nユーザー TGT を取得' },
      { title: 'TGS 要求と\n複合認証', detail: 'KDC がユーザーと\n端末のクレーム・\nSID を PAC へ結合' },
      { title: 'サーバーでの\nトークン構築', detail: 'サービス チケットの\nPAC からクレームを\nトークンへ展開' },
      { title: 'DACL と CAP の\n条件式評価', detail: '条件付き ACE と\nリソース属性（RA）を\n照合し許可・拒否', tone: 'ok' }] }] },

  { id: '40-claims-compound-auth-dac-06', title: 'リソースプロパティ・中央アクセス規則・中央アクセス ポリシーの階層と配布', message: 'AD で定義し GPO で配布した規則を、ファイル サーバーの RA・SP で照合する',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'gad', title: 'AD 構成 NC（Claims Configuration）', icon: 'database', nodes: [
        { id: 'a1', title: 'リソースプロパティ\n（Resource Property）', detail: 'CN=Resource Properties\n例：Department・Impact の定義', icon: 'tags' },
        { id: 'a2', title: '中央アクセス規則（CAR）', detail: '対象リソース条件＋CurrentAcl／ProposedAcl\n例：@Resource.Dept == @User.Dept', icon: 'list-checks' },
        { id: 'a3', title: '中央アクセス ポリシー（CAP）', detail: 'CAR を束ね PolicyID（S-1-17）付与\nGPO でメンバー サーバーへ配布', icon: 'shield-check' }] },
      { id: 'gsrv', title: 'ファイル サーバー上の適用', icon: S, nodes: [
        { id: 's1', title: 'FCI（FSRM）による分類', detail: 'フォルダーやファイルへリソース属性を\n手動または自動で付与', icon: 'tag' },
        { id: 's2', title: 'SACL の RA と SP エントリ', detail: 'RA：リソース属性の実値\nSP：適用する CAP の PolicyID', icon: 'file-lock-2' },
        { id: 's3', title: 'アクセス時の動的照合', detail: 'SP から CAP を引き当て、一致する CAR\nの条件式をトークンと照合', icon: 'shield-check' }] }
    ], links: [{ from: 'a1', to: 's1', label: '定義同期' }, { from: 'a3', to: 's3', label: 'GPO 配布' }, { from: 's1', to: 's2' }, { from: 's2', to: 's3' }] }] },

  { id: '40-claims-compound-auth-dac-07', title: '中央アクセス ポリシーのステージング評価とイベント 4818', message: '実アクセスは CurrentAcl で決め、ProposedAcl との差分だけを 4818 に記録する',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'greq', title: 'アクセス要求', icon: 'mouse-pointer-click', nodes: [{ id: 'r1', title: 'ファイル操作要求', detail: 'ユーザー＋端末の\nトークンを提示', icon: 'file' }] },
      { id: 'geval', title: 'ファイル サーバーの二重評価', icon: S, nodes: [
        { id: 'ev1', title: '現行ポリシー\n（CurrentAcl）', detail: 'ローカル DACL と現行 CAP で\n実際の許可・拒否を決定', icon: 'shield-check' },
        { id: 'ev2', title: '提案ポリシー\n（ProposedAcl）', detail: 'ステージング中の新条件を\n同じトークンで並列試算', icon: 'flask-conical' }] },
      { id: 'gout', title: '結果と監査記録', icon: 'flag', nodes: [
        { id: 'o1', title: '実アクセスの決定', detail: 'CurrentAcl の結果だけを\n呼び出し元へ返す', icon: 'circle-check', tone: 'ok' },
        { id: 'o2', title: 'イベント 4818 を記録', detail: '現行と提案の結果が異なる\n場合のみ Security ログへ出力', icon: 'file-search' }] }
    ], links: [{ from: 'r1', to: 'ev1', label: '評価' }, { from: 'r1', to: 'ev2', label: '試算' }, { from: 'ev1', to: 'o1', label: '適用' }, { from: 'ev2', to: 'o2', label: '差分検出' }] }] },

  { id: '40-claims-compound-auth-dac-08', title: '認証ポリシーと認証ポリシー サイロによる KDC 発行時判定', message: 'KDC が認証ポリシーの条件を評価し、監査モードでは記録し、強制モードでは拒否する',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gsilo', title: '認証ポリシー サイロ', icon: 'users', nodes: [
        { id: 's1', title: '許可メンバー', detail: 'Tier 0 管理者・PAW・\n専用サービスを登録', icon: 'users' },
        { id: 's2', title: 'サイロ クレーム付与', detail: 'ad://ext/AuthenticationSilo\nを PAC へ自動付与', icon: 'tag' }] },
      { id: 'gpol', title: '認証ポリシー', icon: 'shield', nodes: [
        { id: 'p1', title: 'TGT 期間と NTLM の\nネットワーク認証の可否', detail: 'UserTGTLifetimeMins\nUserAllowedNTLMNetwork\nAuthentication など', icon: 'clock' },
        { id: 'p2', title: 'アクセス制御条件', detail: 'AllowedToAuthenticate\nFrom／To でサイロ一致を\n条件式で要求', icon: 'list-checks' },
        { id: 'p3', title: 'Enforce 属性', detail: 'ポリシーとサイロの\nEnforce で監査か\n強制かが決まる', icon: 'toggle-left' }] },
      { id: 'gkdc', title: 'KDC の発行時判定', icon: 'key-round', nodes: [
        { id: 'k1', title: '監査モード', detail: 'チケットは発行し\n305／306 を記録', icon: 'eye' },
        { id: 'k2', title: '強制モード', detail: '不一致を拒否し\n105／106・101 を記録', icon: 'ban' }] }
    ], links: [{ from: 's1', to: 'p1', label: '割当' }, { from: 's2', to: 'p2', label: '照合' }, { from: 'p3', to: 'k1', label: 'Enforce: False' }, { from: 'p3', to: 'k2', label: 'Enforce: True' }] }] },

  { id: '40-claims-compound-auth-dac-09', title: '条件付き ACE（XA・XD）とローカル DACL・CAP の二重評価', message: 'CAP が適用されたリソースでは、DACL と CAP の両方が許可したときだけアクセスが成立する',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g1', title: '2つの関門', icon: 'door-open', nodes: [
        { id: 'd1', title: '第1関門：ローカル DACL', detail: '通常 ACE ＋ 条件付き ACE\nA／D と XA（0x09）・XD の条件式を\nクレームと照合', icon: 'file-lock-2' },
        { id: 'c1', title: '第2関門：中央アクセス ポリシー', detail: 'SACL の SP から引く CAR\n対象リソース条件に一致した CurrentAcl を\nクレームと照合', icon: 'shield-check' }] },
      { id: 'g3', title: '最終的な実効アクセス', icon: 'flag', nodes: [
        { id: 'res1', title: '両方が許可（AND）', detail: 'DACL が許可、かつ CAP も許可の\n場合だけ操作を許可', icon: 'circle-check', tone: 'ok' },
        { id: 'res2', title: '片方でも拒否・未許可', detail: 'DACL または CAP で条件不一致なら\nアクセス拒否', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'd1', to: 'res1', label: '許可' }, { from: 'c1', to: 'res1', label: '許可' }] }] },

  { id: '40-claims-compound-auth-dac-10', title: 'KDC のポリシー・0x20000・認証方式で変わるデバイス クレームの有無', message: 'デバイス クレームが入るかは、KDC のポリシー、対象の 0x20000、Kerberos か NTLM かで決まる',
    caption: 'KDC の Request compound authentication が未構成なら、要求に応じて複合 PAC が入る。有効なら対象の 0x20000 が条件になり、NTLM ではデバイス クレームと複合認証が使えない。',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gin', title: '認証方式と KDC のポリシー', icon: 'route', nodes: [
        { id: 'e1', title: 'Kerberos：\nポリシー未構成・無効', detail: '既定。クライアントが\n複合認証を要求すれば\nアカウントの構成によらない', icon: 'key-round' },
        { id: 'e2', title: 'Kerberos：ポリシー有効\n0x20000 あり', detail: '対象の\nmsDS-SupportedEncryptionTypes\nに 0x20000 がある', icon: 'search' },
        { id: 'e3', title: 'Kerberos：ポリシー有効\n0x20000 なし', detail: '対象の属性に\n0x20000 がない', icon: 'search-x' },
        { id: 'e4', title: 'NTLM へ後退', detail: 'IP 指定、SPN の未登録\nNTLM 固定の呼び出し など', icon: 'search-x' }] },
      { id: 'gpac', title: 'トークンに入るもの', icon: 'ticket', nodes: [
        { id: 'p1', title: '複合 PAC', detail: 'PAC_DEVICE_INFO と\nデバイス クレームを格納', icon: 'key-round' },
        { id: 'p2', title: 'デバイス ID と\nデバイス クレームが入らない', detail: '複合 PAC は発行されない', icon: 'file-x' },
        { id: 'p3', title: 'デバイス クレームがない', detail: 'PAC に当たる格納領域がない\nユーザー クレームは\nファイル サーバーが取得する\n場合がある', icon: 'file-x' }] },
      { id: 'gres', title: '@Device を参照する条件', icon: 'list-checks', nodes: [
        { id: 'r1', title: '条件式を評価できる', detail: '@User と @Device の\n条件付き ACE が成立', icon: 'circle-check', tone: 'ok' },
        { id: 'r2', title: '偽または未知になる', detail: '意図しない\nアクセス拒否が起きる', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'e1', to: 'p1' }, { from: 'e2', to: 'p1' }, { from: 'e3', to: 'p2' }, { from: 'e4', to: 'p3' }, { from: 'p1', to: 'r1' }, { from: 'p2', to: 'r2' }, { from: 'p3', to: 'r2' }] }] },

  { id: '40-claims-compound-auth-dac-11', title: 'フォレスト信頼を越えるクレーム変換ポリシーの適用順序', message: '送出と受信の変換ルールを重ね、許可したクレームだけを信頼境界越しに受け入れる',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gsrc', title: 'アカウント側フォレスト', icon: S, nodes: [{ id: 's1', title: '元クレームを発行', detail: 'ユーザー属性から\nDepartment を\nPAC へ格納', icon: 'tag' }] },
      { id: 'gtr', title: 'フォレスト信頼の変換層', icon: 'arrow-right-left', nodes: [
        { id: 't1', title: '送出変換（Outgoing）', detail: '外部フォレストへ出してよい\nクレームと値だけを許可', icon: 'log-out' },
        { id: 't2', title: '受信変換（Incoming）', detail: '信頼先からのクレームを検査\n未許可クレームを破棄', icon: 'log-in' }] },
      { id: 'gdst', title: 'リソース側フォレスト', icon: S, nodes: [{ id: 'd1', title: '受信後のアクセス判定', detail: '検証済みのクレームだけを\n条件付き ACE・CAP で使用', icon: 'shield-check', tone: 'ok' }] }
    ], links: [{ from: 's1', to: 't1', label: '送出', n: 1 }, { from: 't1', to: 't2', label: '信頼越え', n: 2 }, { from: 't2', to: 'd1', label: '受信', n: 3 }] }] },

  { id: '40-claims-compound-auth-dac-12', title: '第4部の実機確認環境の構成', message: '4台で構成し、クレーム型・CAP・認証サイロ・条件付き ACE・クライアント状態を順に確認する',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'g1', title: 'DC（dc01・dc02）', icon: S, nodes: [
        { id: 'dc', title: 'dc01：AD DS・KDC', detail: '構成 NC に\nクレーム型・CAR／CAP\n認証サイロを作成確認', icon: S },
        { id: 'dc2', title: 'dc02：2台目の DC', detail: '4.6節で認証ポリシー\nAP-Tier0-120 の許可端末\nとして使う', icon: S }] },
      { id: 'g2', title: 'メンバー サーバー（srv01）', icon: S, nodes: [{ id: 'srv', title: 'NTFS の条件付き ACE', detail: '（XA）設定と\nSDDL・icacls 比較', icon: 'file-lock-2' }] },
      { id: 'g3', title: 'クライアント端末（client01）', icon: 'monitor', nodes: [{ id: 'cli', title: 'クライアントの状態', detail: 'whoami /claims と\nKerberos ポリシー\nレジストリの確認', icon: 'monitor' }] }
    ], links: [{ from: 'dc', to: 'srv', label: 'GPO・AD', bi: true }, { from: 'srv', to: 'cli', label: 'Kerberos', bi: true }] }],
    footer: 'ドメイン ad.example.com の確認環境' }
];

