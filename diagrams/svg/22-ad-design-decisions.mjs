// 第22章 ADの設計判断の図（svgfig の型による定義）。中身は diagrams/src/22-ad-design-decisions.mjs と同じ。
export const figures = [
  { id: '22-ad-design-decisions-01', title: '変更コストで分ける Active Directory 設計判断の2つの分類', message: '境界の項目は導入後の変更コストが極めて高く、構成の項目は運用しながら見直せる',
    blocks: [{ type: 'topology', groups: [
      { id: 'fixed', title: '変更コストが高い境界の項目', icon: 'lock', nodes: [
        { id: 'forest', title: 'フォレスト数\n（セキュリティ境界）', detail: 'スキーマ・構成 NC・\n管理自律性の境界', icon: 'trees', tone: 'ng' },
        { id: 'domain', title: 'ドメイン数\n（管理・複製境界）', detail: 'ドメイン SID と NC 分割の前提', icon: 'network', tone: 'ng' },
        { id: 'dns', title: 'ルート DNS 名・\nNetBIOS 名', detail: 'Kerberos レルム・証明書・\nUPN・Entra 連携の基盤', icon: 'globe', tone: 'ng' }] },
      { id: 'flex', title: '運用しながら見直せる構成の項目\n（柔軟に変更可能）', icon: 'settings', nodes: [
        { id: 'ou', title: 'OU 階層・\nGPO リンク・委任', detail: '管理単位と Tier 境界に沿って\n再編可能', icon: 'folder-tree', tone: 'ok' },
        { id: 'grp', title: 'グループ（AGDLP）・\ngMSA/dMSA', detail: '権限分離とサービス ID の\n段階移行', icon: 'users', tone: 'ok' },
        { id: 'site', title: 'サイト・サブネット・\nDC/RODC 配置', detail: '拠点の増減や回線変更に\n合わせて調整', icon: 'map-pin', tone: 'ok' }] }
    ], links: [{ from: 'forest', to: 'ou', label: '土台として制約' }, { from: 'domain', to: 'grp', label: 'SID・NC を提供' }, { from: 'dns', to: 'site', label: 'DC Locator 基盤' }] }] },

  { id: '22-ad-design-decisions-02', title: 'Active Directory 設計の判断順序と要素間の依存関係', message: '変更コストが高い外側の境界から、命名規則と委任の型まで順に確定する',
    blocks: [{ type: 'chains', gap: 96, rowHeight: 200, rows: [{ items: [
      { title: '1. フォレスト・\nドメイン数', detail: 'セキュリティ境界\nの判定\n原則：単一\nフォレスト・\n単一ドメイン', icon: 'trees' },
      { title: '2. DNS\n名前空間', detail: '公開ドメインの\nサブドメイン\n（例：\nad.example.com）\n＋NetBIOS 名', icon: 'globe' },
      { title: '3. サイト・\nDC 配置', detail: 'サブネット・\nサイトリンク\n書込可能 DC\n／RODC\nGC・FSMO', icon: 'map-pin' },
      { title: '4. OU・\nグループ・\nサービス ID', detail: 'Tier 分離 OU\n・AGDLP\ngMSA／dMSA\nの選定', icon: 'folder-tree' },
            { title: '5. 命名規則・\n委任の型', detail: 'Tier・用途\nプレフィックス\n役割グループ\n単位の最小権限\n委任', icon: 'user-cog' }],
            links: ['境界確定', '名前解決基盤', '物理配置確定', '運用統制へ定着'] }] }],
          footer: '外側から内側へ。変更コストが高い境界から順に確定する', footerStrong: true },
  { id: '22-ad-design-decisions-03', title: 'フォレスト数とドメイン数を決める判断フロー', relabel: { 'いいえ（単一フォレスト）': 'いいえ（単一フォレスト）' }, message: '隔離や別スキーマが必要なら複数フォレスト。特段の理由がなければ単一ドメインを選ぶ',
    blocks: [{ type: 'topology', groups: [
      { id: 'q', title: '判断', icon: 'git-fork', nodes: [
        { id: 'q1', title: 'サービス管理者の完全な隔離\nまたは別スキーマが必要か？', icon: 'circle-help' },
        { id: 'q2', title: 'ドメイン NC の複製帯域や\n独立したドメイン名の\n維持が必要か？', icon: 'circle-help' }] },
      { id: 'r', title: '選ぶ構成', icon: 'trees', nodes: [
        { id: 'mf', title: '複数フォレスト構成', detail: '法規制・M&A 直後・検証用の分離\nフォレスト信頼＋SID フィルタリング\n管理基盤・PKI は独立運用', icon: 'trees' },
        { id: 'md', title: '単一フォレスト・複数ドメイン', detail: 'ドメインごとに DC×2台以上が必要\n※セキュリティ境界にはならない', icon: 'network' },
        { id: 'sd', title: '単一フォレスト・単一ドメイン（基本）', detail: 'パスワード差は PSO\n管理分離は OU と委任で実現', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'q1', to: 'q2', label: 'いいえ（単一フォレスト）' }, { from: 'q1', to: 'mf', label: 'はい' }, { from: 'q2', to: 'md', label: 'はい' }, { from: 'q2', to: 'sd', label: 'いいえ（推奨）', tone: 'ok' }] }] },

  { id: '22-ad-design-decisions-04', title: 'DNS 名前空間の設計方式と公開 Web・ハイブリッド連携への影響', message: '公開ドメインのサブドメインは公開 Web と分離でき、証明書と Entra 連携も円滑になる',
    blocks: [{ type: 'topology', groups: [
      { id: 'rec', title: '推奨：公開ドメインの\nサブドメイン', icon: 'circle-check', nodes: [
        { id: 'r1', title: 'AD: ad.example.com', icon: 'globe', tone: 'ok' },
        { id: 'r2', title: 'ゾーンの分離', detail: '公開 Web（example.com）と\nゾーンを分ける', icon: 'split', tone: 'ok' },
        { id: 'r3', title: 'サインイン名', detail: '代替 UPN で\nuser@example.com を付与', icon: 'at-sign', tone: 'ok' },
        { id: 'r4', title: '証明書・Entra 連携', detail: '公開 CA 証明書・Entra 連携が\n円滑', icon: 'badge-check', tone: 'ok' }] },
      { id: 'caut', title: '注意：公開ドメインと\n同一名', icon: 'triangle-alert', nodes: [
        { id: 'c1', title: 'AD: example.com', icon: 'globe', tone: 'warn' },
        { id: 'c2', title: '内部 DNS の負担', detail: '内部 DNS がルートゾーンを保持', icon: 'database', tone: 'warn' },
        { id: 'c3', title: '二重管理', detail: '公開 Web の A レコード等を\n内部 DNS へ手動で登録', icon: 'copy', tone: 'warn' },
        { id: 'c4', title: '運用の手間', detail: '変更のたびに両方の\nゾーンを更新', icon: 'refresh-cw', tone: 'warn' }] },
      { id: 'avoid', title: '非推奨：未登録 TLD・\n単一ラベル名', icon: 'ban', nodes: [
        { id: 'a1', title: 'AD: corp.local', icon: 'globe', tone: 'ng' },
        { id: 'a2', title: 'mDNS との衝突', detail: '.local は mDNS と衝突', icon: 'radio', tone: 'ng' },
        { id: 'a3', title: '公開 CA 証明書', detail: '公開 CA 証明書は\n発行できない', icon: 'badge-x', tone: 'ng' },
        { id: 'a4', title: 'Entra 同期', detail: '代替 UPN サフィックスの\n追加が必須', icon: 'cloud', tone: 'ng' }] }
    ], links: [] }] },

  { id: '22-ad-design-decisions-05', title: '拠点の条件に応じた DC・RODC・WAN 越し認証の選定と役割配置', message: '物理防御があれば書き込み可能 DC、弱くローカル認証が必要なら RODC、それ以外は WAN 越し',
    blocks: [{ type: 'topology', groups: [
      { id: 'q', title: '拠点の条件', icon: 'git-fork', nodes: [
        { id: 'q2', title: 'WAN 障害時もローカル認証が\n必要、または利用者が多いか？', icon: 'circle-help' },
        { id: 'q1', title: '物理セキュリティ\n（施錠・入退室）が\n十分確保されているか？', icon: 'circle-help' },
        { id: 'q3', title: 'WAN が不安定でローカル認証が\nどうしても必要か？', icon: 'circle-help' }] },
      { id: 'r', title: '選ぶ構成', icon: 'server', nodes: [
        { id: 'rwdc', title: '書き込み可能 DC（2台以上）', detail: 'GC・AD 統合 DNS を兼務\n主要サイトに FSMO を配置', icon: 'server', tone: 'ok' },
        { id: 'wan', title: 'DC を置かず WAN 越し認証', detail: 'サブネットを最寄り主要サイトへ紐付け\n運用・物理防御コストを削減', icon: 'network', tone: 'ok' },
        { id: 'rodc', title: 'RODC＋最小限の PRP', detail: '許可グループは拠点利用者のみに限定\n特権は既定で拒否', icon: 'shield-check', tone: 'ok' }] }
    ], links: [{ from: 'q1', to: 'q2', label: 'はい' }, { from: 'q1', to: 'q3', label: 'いいえ' }, { from: 'q2', to: 'rwdc', label: 'はい', tone: 'ok' }, { from: 'q2', to: 'wan', label: 'いいえ', dy: 0 }, { from: 'q3', to: 'rodc', label: 'はい', tone: 'ok' },     { from: 'q3', to: 'wan', label: 'いいえ', dy: 0 }] }],
    footer: '物理防御が弱い拠点には書き込み可能 DC を置かない', footerStrong: true },

  { id: '22-ad-design-decisions-06', title: 'Tier モデルと委任・GPO 適用を両立させる OU 階層の設計例', message: '最上位に Tier 0/1/2の管理境界を置き、その下を種別と GPO・委任の単位で設計する',
    blocks: [{ type: 'topology', groups: [
      { id: 'rt', title: 'ドメインのルート', icon: 'folder-tree', nodes: [{ id: 'root', title: 'DC=ad,DC=example,DC=com', detail: '既定コンテナー\nCN=Users / CN=Computers は\nGPO リンクできない。\nredirusr / redircmp で受け皿 OU へ向ける', icon: 'folder-tree' }] },
      { id: 'tr', title: '最上位の OU（Tier の管理境界）', icon: 'layers', nodes: [
        { id: 'dc', title: 'OU=Domain Controllers', detail: 'Tier 0：DC 専用 GPO', icon: 'server' },
        { id: 't0', title: 'OU=Admin（Tier 0）', detail: 'Tier 0 管理アカウント・PAW・\nAD CS・同期サーバー', icon: 'shield' },
        { id: 't1', title: 'OU=Tier 1（Servers）', detail: 'メンバーサーバー・サービス ID\nサーバー管理者へ委任', icon: 'hard-drive' },
        { id: 't2', title: 'OU=Tier 2（Users / Workstations）', detail: '一般ユーザー・一般端末・\nStaging 受け皿 OU（ヘルプデスク委任）', icon: 'users' }] }
    ], links: [{ from: 'root', to: 'dc' }, { from: 'root', to: 't0' }, { from: 'root', to: 't1' }, { from: 'root', to: 't2' }] }] },

  { id: '22-ad-design-decisions-07', title: 'AGDLP および AGUDLP による役割グループとリソース権限グループの分離', message: 'アカウントを役割のグループに入れ、リソースごとのドメインローカルグループ経由で権限を付与する',
    blocks: [{ type: 'topology', groups: [
      { id: 'one', title: '単一ドメイン：\nA→G→DL→P（AGDLP）', icon: 'network', nodes: [
        { id: 'a1', title: 'A：アカウント', detail: 'ユーザー／コンピューター\n個別 ACL 登録は行わない', icon: 'user' },
        { id: 'g1', title: 'G：グローバルグループ', detail: '役割・職種ごとの集約\n例：GG-Role-Sales', icon: 'users' },
        { id: 'dl1', title: 'DL：ドメインローカル', detail: 'リソース・委任ごとの権限単位\n例：DL-Res-Share-RW', icon: 'folder-lock' },
        { id: 'p1', title: 'P：リソースの ACL 権限', detail: '共有フォルダー・OU 委任\n変更・読み取り許可', icon: 'key-round', tone: 'ok' }] },
      { id: 'multi', title: '複数ドメイン：\nA→G→U→DL→P（AGUDLP）', icon: 'trees', nodes: [
        { id: 'a2', title: 'A：アカウント', detail: 'ユーザー／コンピューター\n個別 ACL 登録は行わない', icon: 'user' },
        { id: 'g2', title: 'G：グローバルグループ', detail: '役割・職種ごとの集約\n例：GG-Role-Sales', icon: 'users' },
        { id: 'u2', title: 'U：ユニバーサルグループ', detail: '複数ドメイン統合時のみ\n（GC へメンバー複製）', icon: 'globe' },
        { id: 'dl2', title: 'DL：ドメインローカル', detail: 'リソース・委任ごとの権限単位\n例：DL-Res-Share-RW', icon: 'folder-lock' },
        { id: 'p2', title: 'P：リソースの ACL 権限', detail: '共有フォルダー・OU 委任\n変更・読み取り許可', icon: 'key-round', tone: 'ok' }] }
    ], links: [{ from: 'a1', to: 'g1', label: '所属' }, { from: 'g1', to: 'dl1', label: '単一ドメイン（AGDLP）' }, { from: 'dl1', to: 'p1', label: 'ACL へ付与' }, { from: 'a2', to: 'g2', label: '所属' }, { from: 'g2', to: 'u2', label: '複数ドメイン時' }, { from: 'u2', to: 'dl2', label: '複数ドメイン（AGUDLP）' }, { from: 'dl2', to: 'p2', label: 'ACL へ付与' }] }] },

  { id: '22-ad-design-decisions-08', title: 'サービスアカウントの選定フロー（コンピューターアカウント・gMSA・dMSA）', message: '独立した ID が不要ならコンピューターアカウント、必要なら gMSA か dMSA を選ぶ',
    blocks: [{ type: 'topology', groups: [
      { id: 'q', title: '判断', icon: 'git-fork', nodes: [
        { id: 'q1', title: '独立したサービス\nID が必要か？', icon: 'circle-help' },
        { id: 'q2', title: 'Server 2025環境で既存ユーザーから\n移行・結合するか？', icon: 'circle-help' },
        { id: 'q3', title: 'アプリが gMSA に\n対応しているか？', icon: 'circle-help' },
        { id: 'led', title: '通常ユーザーは例外のみ', detail: 'Kerberoasting 対策として台帳で管理し\n定期的に棚卸しする', icon: 'clipboard-list', tone: 'warn' }] },
      { id: 'r', title: '選ぶアカウント', icon: 'user-cog', nodes: [
        { id: 'comp', title: 'コンピューターアカウント', detail: 'NetworkService 等\nOS が30日ごとに更新', icon: 'monitor', tone: 'ok' },
        { id: 'dmsa', title: 'dMSA（委任管理\nサービスアカウント）', detail: 'Server 2025で移行・ホスト結合\n新規作成も可', icon: 'user-cog', tone: 'ok' },
        { id: 'gmsa', title: 'gMSA（グループ管理\nサービスアカウント）', detail: 'KDS ルート鍵で30日ごとに自動更新\n複数ホストで共有', icon: 'users', tone: 'ok' },
        { id: 'usr', title: '通常ユーザー（例外のみ）', detail: '長大ランダム鍵・AES 専用\nログオン制限・台帳管理', icon: 'user', tone: 'warn' }] }
    ], links: [{ from: 'q1', to: 'comp', label: 'いいえ' }, { from: 'q1', to: 'q2', label: 'はい' }, { from: 'q2', to: 'dmsa', label: 'はい' }, { from: 'q2', to: 'q3', label: 'いいえ' }, { from: 'q3', to: 'gmsa', label: 'はい（標準）', tone: 'ok' },     { from: 'q3', to: 'usr', label: 'いいえ（例外）' }] }] },

  { id: '22-ad-design-decisions-09', title: '役割グループ単位の最小権限委任の型と AdminSDHolder の保護境界', relabel: { '操作不可（保護）': '操作できない（保護）' }, message: '役割グループから委任専用グループ経由で最小限の権限だけを渡し、特権アカウントは AdminSDHolder で保護する',
    blocks: [{ type: 'topology', groups: [
      { id: 'ok', title: '標準化された最小権限委任（Tier 2の例）', icon: 'shield-check', nodes: [
        { id: 'op', title: '運用担当者（adm-t2-*）', detail: '個別ユーザーへ直接委任しない', icon: 'user' },
        { id: 'gg', title: 'GG-Role-Helpdesk', detail: '役割グループ', icon: 'users' },
        { id: 'dl', title: 'DL-Deleg-T2-Users-PwdReset', detail: '委任専用ドメインローカル', icon: 'folder-lock' },
        { id: 'ou', title: 'OU=Users（Tier 2）', detail: 'Reset Password /\npwdLastSet のみ許可', icon: 'folder', tone: 'ok' },
        { id: 'no', title: '許可しないもの', detail: 'GenericAll・組み込み Operators\nTier をまたぐ委任', icon: 'ban', tone: 'ng' }] },
      { id: 'prot', title: '保護境界（下位委任から遮断）', icon: 'shield-alert', nodes: [{ id: 'sdh', title: 'AdminSDHolder（adminCount=1）', detail: 'SDProp が60分ごとに ACL を上書き\n継承無効化により下位委任を遮断', icon: 'shield-alert', tone: 'warn' }] }
    ], links: [{ from: 'op', to: 'gg', label: '所属' }, { from: 'gg', to: 'dl', label: '所属' }, { from: 'dl', to: 'ou', label: '最小限 ACE を付与', tone: 'ok' }, { from: 'dl', to: 'sdh', label: '操作できない（保護）', dash: true, tone: 'ng' }] }] },

  { id: '22-ad-design-decisions-10', title: 'フォレスト内の共有パーティションとドメイン境界を越える制御経路', message: '全ドメインがスキーマ NC と構成 NC を共有し、子ドメインの侵害はフォレストルートへ波及し得る',
    blocks: [{ type: 'topology', groups: [
      { id: 'dm', title: '単一フォレスト（＝セキュリティ境界）\nのドメイン', icon: 'trees', nodes: [
        { id: 'rootd', title: 'ルートドメイン\n（ad.example.com）', detail: 'Enterprise Admins /\nSchema Admins', icon: 'network' },
        { id: 'childd', title: '子ドメイン\n（eu.ad.example.com）', detail: 'ドメイン NC は分離されるが\nフォレスト内推移信頼で結合', icon: 'network', tone: 'warn' }] },
      { id: 'sh', title: 'フォレスト全体で共有される基盤', icon: 'database', nodes: [
        { id: 'schema', title: 'スキーマ NC（Schema）', detail: '全ドメイン共通のクラス・属性定義', icon: 'book-open' },
        { id: 'config', title: '構成 NC（Configuration）', detail: 'サイト・PKI テンプレート・認証ポリシー', icon: 'settings' }] }
    ], links: [{ from: 'childd', to: 'rootd', label: '暗黙の推移信頼（SID フィルタなし）', tone: 'ng' }, { from: 'rootd', to: 'schema', label: '共有複製' }, { from: 'childd', to: 'config', label: '共有複製' }] }],
    footer: '子ドメインの侵害は ExtraSids 等でフォレストルートへ波及し得る', footerStrong: true }
];
