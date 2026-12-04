// 第9章 ネットワークとファイアウォールの設計の図（svgfig の型による定義）。中身は diagrams/src/09-network-firewall-architecture.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '09-network-firewall-architecture-01', title: 'Active Directory 通信の全体像とプロトコル層', message: '通信元は 3種類のプロトコル群を通り、DC 上の 3つの待ち受けプロセスへ届く',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g1', title: '通信元', icon: 'users', nodes: [
        { id: 'c1', title: 'クライアント端末', detail: 'ログオン・GPO 取得\n名前解決・時刻同期', icon: 'monitor' },
        { id: 'c2', title: 'メンバー サーバー', detail: '認証検証・LDAP 検索\nPowerShell 管理', icon: S },
        { id: 'c3', title: '他の DC・RODC', detail: 'AD DS 複製・DFSR\n信頼越しの認証転送', icon: 'shield-check' }] },
      { id: 'g2', title: '通過する主なプロトコルとポート', icon: 'network', nodes: [
        { id: 'p1', title: '名前解決・時刻・経路', detail: 'DNS 53（TCP/UDP）\nW32Time 123・ICMP', icon: 'globe' },
        { id: 'p2', title: '認証とディレクトリ検索', detail: 'Kerberos 88 / 464\nLDAP 389・636・GC 3268', icon: 'key-round' },
        { id: 'p3', title: 'RPC・ファイル・管理', detail: 'RPC 135＋動的 49152〜\nSMB 445・ADWS 9389', icon: 'cable' }] },
      { id: 'g3', title: 'DC の待ち受けプロセス', icon: S, nodes: [
        { id: 'd1', title: 'dns.exe / W32Time', detail: 'DNS 53・NTP 123 を応答', icon: 'cog' },
        { id: 'd2', title: 'lsass.exe（AD DS 本体）', detail: 'Kerberos・LDAP・GC・NTDS\nNetlogon の動的 RPC を収容', icon: 'database' },
        { id: 'd3', title: 'svchost・System・ADWS', detail: 'EPM 135・SMB 445（SYSVOL）\nADWS 9389（管理 API）', icon: 'folder-tree' }] }
    ], links: [{ from: 'c1', to: 'p1' }, { from: 'c2', to: 'p2' }, { from: 'c3', to: 'p3' }, { from: 'p1', to: 'd1' }, { from: 'p2', to: 'd2' }, { from: 'p3', to: 'd3' }] }] },

  { id: '09-network-firewall-architecture-02', title: '通信ペアごとの必須プロトコルと方向', message: '5つの通信ペアで、必要なポートと通信の方向が違う',
    blocks: [{ type: 'matrix', labelWidth: 330, rowHeight: 96, columns: [{ title: '必須のプロトコルとポート' }, { title: '方向と条件' }],
      rows: [
        { title: '1. クライアント → DC', cells: ['DNS 53・NTP 123・Kerberos\nLDAP 389/636・SMB 445\nRPC 135＋動的・88/464', 'クライアントから DC へ'] },
        { title: '2. メンバー サーバー', cells: ['GC 3268/3269・パススルー\n管理時は ADWS 9389', 'クライアント通信に加えて必要'] },
        { title: '3. 書き込み可能 DC 間', cells: ['DNS・Kerberos・LDAP/GC\nRPC 135＋動的・SMB 445\nW32Time 123', '双方向'] },
        { title: '4. RODC → 書き込み可能 DC', cells: ['RPC 135＋動的・Kerberos 88\nLDAP 389/636・SMB 445 を許可', 'RODC 起点の片方向\n複製と認証転送'] },
        { title: '5. フォレスト間信頼（DC・端末）', cells: ['DNS 53・Kerberos 88・LDAP 389/636\nGC 3268/3269・RPC 135＋動的・SMB 445', '信頼の方向と選択的認証に応じて\n経路を限定'] }
      ] }] },

  { id: '09-network-firewall-architecture-03', title: 'ファイアウォール遮断と経路変更が引き起こす主な障害', message: '4つの遮断・経路変更の原因が、それぞれ別の AD DS の症状につながる',
    blocks: [{ type: 'chains', rowHeight: 100, rows: [
      { items: [{ title: '1. RPC 動的ポート遮断', detail: 'TCP 135 のみ許可し\n49152–65535 を遮断', icon: 'ban' }, { title: 'AD DS で起きる症状', detail: '複製・ドメイン参加・\n管理ツールがタイムアウト', icon: 'circle-x', tone: 'ng' }], links: ['結果'], tone: 'ng' },
      { items: [{ title: '2. ADWS の単独遮断', detail: 'TCP 389 は通るが\nTCP 9389 を遮断', icon: 'ban' }, { title: 'AD DS で起きる症状', detail: 'LDAP は成功するのに\nAD モジュールだけ失敗', icon: 'circle-x', tone: 'ng' }], links: ['結果'], tone: 'ng' },
      { items: [{ title: '3. NAT・LB の介在', detail: 'IP 変換や VIP 集約で\n実 DC 名と経路が変化', icon: 'shuffle' }, { title: 'AD DS で起きる症状', detail: 'Kerberos SPN・CBT・\nDC 探索と複製が破綻', icon: 'circle-x', tone: 'ng' }], links: ['結果'], tone: 'ng' },
      { items: [{ title: '4. ICMP 全面遮断', detail: 'Type 3 Code 4 を\n経路上でサイレント破棄', icon: 'ban' }, { title: 'AD DS で起きる症状', detail: '大きい Kerberos・LDAP\n応答が途絶しハング', icon: 'circle-x', tone: 'ng' }], links: ['結果'], tone: 'ng' }
    ] }] },

  { id: '09-network-firewall-architecture-04', title: '処理フェーズごとに使われるポートの順序', message: '5つの処理は、それぞれ決まった順にポートを通る',
    blocks: [{ type: 'chains', rowHeight: 76, rows: [
      { items: [{ title: 'ドメイン参加', icon: 'user-plus' }, { title: 'DNS 53 → CLDAP 389' }, { title: 'Kerberos 88\n→ LDAP 389' }, { title: 'RPC 135＋動的・SMB 445' }], links: ['', '', ''] },
      { items: [{ title: 'ログオン', icon: 'log-in' }, { title: 'DNS 53 → CLDAP 389' }, { title: 'W32Time 123\n→ Kerberos 88' }, { title: 'GC 3268/3269\n（所属確認）' }], links: ['', '', ''] },
      { items: [{ title: 'GPO 適用', icon: 'file-text' }, { title: 'LDAP 389/636（GPC）' }, { title: 'SMB 445（SYSVOL/GPT）' }, { title: 'ローカル CSE で反映' }], links: ['', '', ''] },
      { items: [{ title: 'DC 間複製', icon: 'refresh-cw' }, { title: 'DNS 53 → Kerberos 88' }, { title: 'RPC EPM 135（照会）' }, { title: '動的 RPC\n（MS-DRSR・DFSR）' }], links: ['', '', ''] },
      { items: [{ title: 'AD 管理', icon: 'terminal' }, { title: 'DNS 53（DC 解決）' }, { title: 'Kerberos 88（認証）' }, { title: 'ADWS TCP 9389（操作）' }], links: ['', '', ''] }
    ] }] },

  { id: '09-network-firewall-architecture-05', title: 'RPC 動的ポート方式と静的ポート固定方式の比較', message: '動的方式は EPM が動的ポートを返し、静的方式は固定した 3 ポートを返す',
    blocks: [{ type: 'compare', panels: [
      { title: '既定：動的ポート範囲（TCP 49152–65535）', flow: [
        { title: 'クライアント／他 DC', detail: 'RPC 呼び出しを開始', icon: 'monitor', label: '1 TCP 135' },
        { title: 'RPC EPM（TCP 135）', detail: 'UUID に対応する動的ポート\n番号を応答', icon: S, label: '2 動的ポート' },
        { title: '動的ポートへ接続', detail: '49152–65535 の範囲で\nNTDS・Netlogon・DFSR へ', icon: 'network' }] },
      { title: '静的ポート固定（境界通過時のポート絞り込み）', flow: [
        { title: 'クライアント／他 DC', detail: 'EPM 照会は引き続き必須', icon: 'monitor', label: '1 TCP 135' },
        { title: 'RPC EPM（TCP 135）', detail: '固定済みのポート番号を\nそのまま応答', icon: S, label: '2 固定ポート' },
        { title: '固定した 3 ポートへ接続', detail: 'NTDS: TCP/IP Port\nNetlogon: DCTcpipPort\nDFSR: StaticRPC（重複できない）', icon: 'pin', tone: 'ok' }] }
    ] }],
    relabel: { 'TCP 135': '1 TCP 135', '動的ポート': '2 動的ポート', '固定ポート': '2 固定ポート' } },

  { id: '09-network-firewall-architecture-06', title: '境界配置の 4 パターンと適用先', message: '4つの境界配置は、構成の特徴と適した用途が違う',
    blocks: [{ type: 'matrix', labelWidth: 220, rowHeight: 100, columns: [{ title: '構成の特徴', icon: 'settings' }, { title: '適した用途', icon: 'target' }],
      rows: [
        { title: '内部セグメント分割', cells: ['社内 VLAN 間の FW 制御\n必須ポート＋動的範囲\nまたは静的 3 ポート固定', '業務サーバー群と\nDC セグメントの分離'] },
        { title: '拠点 WAN 配置', cells: ['サイト・サブネット定義で\n最寄り DC へ誘導\nWAN 越しの複製を集約', '支社・ブランチ拠点の\n認証遅延と帯域制御'] },
        { title: 'DMZ の RODC／AD LDS', cells: ['RODC は秘密を限定複製\nAD LDS は独立構成\n書込可能 DC は置かない', 'DMZ 内アプリサーバーの\n認証・属性参照'] },
        { title: 'Entra App Proxy', cells: ['コネクタの送信 443・80 のみ\n外部からの受信穴あけ不要\n認証後に社内アプリへ中継', 'インターネット公開\nWeb アプリの認証連携'] }
      ] }] },

  { id: '09-network-firewall-architecture-07', title: '書き込み可能 DC を DMZ や NAT 内に置くと破綻する仕組み', message: '境界の IP 変換と多数のポート開放で、DC 探索・認証・境界防御が破綻する',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gl', title: '社内ネットワーク', icon: 'building-2', weight: 1, nodes: [
        { id: 'l1', title: 'クライアント端末', detail: 'DNS・CLDAP・Kerberos\nで DC を探索し接続', icon: 'monitor' },
        { id: 'l2', title: '内部の書込可能 DC', detail: '双方向複製と SYSVOL\n同期を維持', icon: S }] },
      { id: 'gm', title: '境界／NAT', icon: 'shield-alert', weight: 0.9, nodes: [
        { id: 'm1', title: 'IP 変換と制限', detail: 'IP アドレス変換\n多数ポート開放', icon: 'shuffle' }] },
      { id: 'gr', title: 'DMZ／NAT 内の書き込み可能 DC', icon: 'circle-x', weight: 1.7, nodes: [
        { id: 'r1', title: '1. DC 探索・サイト判定の破綻', detail: 'DNS A レコードと NAT 後の IP が\n食い違い、サブネット判定も誤動作', icon: 'search', tone: 'ng' },
        { id: 'r2', title: '2. Kerberos・LDAP リフェラル失敗', detail: '変換後 IP や別名での接続により\nSPN 照合とリフェラル追跡が失敗', icon: 'key-round', tone: 'ng' },
        { id: 'r3', title: '3. 境界防御の形骸化', detail: '双方向複製のため多数の高ポートを\n内部 DC へ開放し侵害波及リスク増', icon: 'shield-off', tone: 'ng' }] }
    ], links: [{ from: 'l1', to: 'm1', label: '探索' }, { from: 'l2', to: 'm1', label: '複製' }, { from: 'm1', to: 'r2', label: '変換' }] }] },

  { id: '09-network-firewall-architecture-08', title: 'DC 前面のロードバランサーが認証とディレクトリ通信を壊す仕組み', message: 'VIP 経由の前提が崩れ、SPN・CBT・リフェラル・状態を持つ検索が破綻する',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gv', title: 'VIP 経由の通信', icon: 'network', nodes: [
        { id: 'cl', title: 'クライアント・アプリ', detail: 'VIP 名\nldap.ad.example.com\nへ LDAP / Kerberos', icon: 'monitor' },
        { id: 'lb', title: 'ロードバランサー', detail: 'VIP で TLS 終端\n接続先 DC を隠蔽', icon: 'split' }] },
      { id: 'gr', title: '個別 DC（dc01・dc02）で起きる破綻', icon: 'circle-x', nodes: [
        { id: 'b1', title: '1. Kerberos SPN の一意性破綻', detail: 'VIP 名の SPN を複数 DC に登録できず\nKerberos 認証が失敗', icon: 'key-round', tone: 'ng' },
        { id: 'b2', title: '2. チャネルバインディング不一致', detail: 'LB で TLS を終端すると外側の証明書と\nDC の検証値が一致せず拒否', icon: 'lock', tone: 'ng' },
        { id: 'b3', title: '3. リフェラル・動的 RPC の迂回', detail: '応答に含まれる個別 DC 名へ再接続し\nVIP 経由の前提が崩れる', icon: 'route', tone: 'ng' },
        { id: 'b4', title: '4. 状態を持つ検索の喪失', detail: '同一検索の続行要求が別 DC へ渡り\n状態を引き継げず失敗', icon: 'file-text', tone: 'ng' }] }
    ], links: [{ from: 'cl', to: 'lb', label: 'VIP' }, { from: 'lb', to: 'b1', label: '振分' }, { from: 'lb', to: 'b2' }, { from: 'lb', to: 'b3' }, { from: 'lb', to: 'b4' }] }] },

  { id: '09-network-firewall-architecture-09', title: 'UDP と TCP の使い分け・Kerberos と MTU の制御', message: 'DNS・CLDAP は UDP、Kerberos は既定で TCP を使い、PMTUD には ICMP の許可が要る',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'g1', title: '1. DNS 53・CLDAP 389/UDP\n（軽量応答と TCP フォールバック）', icon: 'globe', nodes: [
        { id: 'a1', title: 'DNS 53（EDNS0）', detail: '通常照会は UDP、応答超過や\nゾーン転送は TCP へ切替', icon: 'globe' },
        { id: 'a2', title: 'CLDAP 389/UDP\n（Netlogon ping）', detail: 'RootDSE の netlogon 属性を UDP で\n照会し DC の役割・サイトを確認', icon: 'search' }] },
      { id: 'g2', title: '2. Kerberos 88\n（MaxPacketSize 既定 0 で TCP 優先）', icon: 'key-round', nodes: [
        { id: 'b1', title: '旧 OS（WS2003 以前）', detail: '1,465バイト以下は UDP 送信\nPAC 肥大で断片化・欠落が発生', icon: 'history' },
        { id: 'b2', title: 'WS2008 以降（既定値 0）', detail: 'UDP を使わず最初から TCP 88 を使用\nVPN・FW 越しの安定性を確保', icon: 'shield-check', tone: 'ok' }] },
      { id: 'g3', title: '3. Path MTU Discovery\n（ICMP Type 3 Code 4 の許可が必須）', icon: 'ruler', nodes: [
        { id: 'c1', title: 'DF ビット付き大パケット', detail: 'VPN・GRE 等で MTU が小さい\n区間へ送信', icon: 'package' },
        { id: 'c2', title: 'ICMP Type 3 Code 4', detail: 'ルーターが MTU 超過を\n送信元へ通知', icon: 'mail-warning' },
        { id: 'c3', title: 'MTU 再計算して再送', detail: '遮断すると再計算できず\n接続がハング（ブラックホール）', icon: 'refresh-cw' }] }
    ], links: [{ from: 'a1', to: 'a2', label: '探索連携' }, { from: 'b1', to: 'b2', label: '既定変更' }, { from: 'c1', to: 'c2', label: '超過' }, { from: 'c2', to: 'c3', label: '返送' }    ] }] },

  { id: '09-network-firewall-architecture-10', title: 'ステートフル ファイアウォールのアイドル切断と KeepAlive の関係', message: 'FW のアイドル切断が先に起き、通知なしの破棄で接続が止まる。3つの対処がある',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gt', title: 'アイドル時間軸の食い違い（FW が先にセッションを破棄する構成）', icon: 'clock', nodes: [
        { id: 't1', title: 'FW アイドル切断', detail: '例：5〜15分で状態表を削除\n（RST なしのサイレント破棄）', icon: 'shield-alert' },
        { id: 't2', title: 'LDAP MaxConnIdleTime', detail: '既定 900秒（15分）\nDC 側から切断通知を返送', icon: 'timer' },
        { id: 't3', title: 'Windows KeepAliveTime', detail: '既定 7,200,000 ms（2時間）\nSO_KEEPALIVE を有効にした接続だけ\n死活確認が遅い', icon: 'activity' }] },
      { id: 'gf', title: '破棄後に起きる障害と設計上の対処', icon: 'wrench', nodes: [
        { id: 'f1', title: 'サイレント破棄の影響', detail: '送信元は既存接続を再利用しようとし\n応答なし・RPC 1722 等の遅延エラー', icon: 'circle-x', tone: 'ng' },
        { id: 'f2', title: '設計上の 3つの対処', detail: '1. FW の TCP タイムアウトを 30分以上へ延長\n2. 破棄時に TCP RST を送出し即座に再接続を促す\n3. SO_KEEPALIVE を有効にした接続は\n    KeepAliveTime を FW より短く調整', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 't1', to: 't2', label: '短い' }, { from: 't2', to: 't3', label: '長い' }, { from: 'f1', to: 'f2', label: '対処' }] }] },

  { id: '09-network-firewall-architecture-11', title: 'Windows Defender ファイアウォールと IPsec 接続セキュリティ規則の役割の違い', message: 'FW 規則が通信の許可を判定し、IPsec 規則が認証と暗号化を行う',
    caption: 'ホスト側のファイアウォール規則による通信許可と、IPsec 接続セキュリティ規則による認証・暗号化の役割の違いを示す。',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gi', title: '通信の入口', icon: 'arrow-right-to-line', weight: 0.9, nodes: [
        { id: 'in', title: '送受信パケット', detail: 'クライアント・\n他 DC との\nAD DS 通信', icon: 'network' }] },
      { id: 'gw', title: 'Windows Defender ファイアウォール', icon: 'shield-check', weight: 2, nodes: [
        { id: 'w1', title: '1. ファイアウォール規則（許可／遮断）', detail: 'AD DS 昇格時に既定規則グループを自動有効化\nLDAP・LDAPS・GC・RPC・W32Time・ICMP 等\nポートと実行ファイル単位で通過を制御', icon: 'list-checks' },
        { id: 'w2', title: '2. 接続セキュリティ規則（IPsec 保護）', detail: 'IKEv2／AuthIP で Kerberos・証明書認証\nSA 確立でパケットの改ざん検知と暗号化\n通信許可自体はファイアウォール規則が判定', icon: 'lock-keyhole' }] },
      { id: 'gd', title: 'DC', icon: S, weight: 0.9, nodes: [
        { id: 'dc', title: 'DC のサービス', detail: 'lsass・dns\nW32Time・ADWS', icon: S }] }
    ], links: [{ from: 'in', to: 'w1', label: '検査' }, { from: 'in', to: 'w2', label: '交渉' }, { from: 'w1', to: 'w2', label: '併用', bi: true }, { from: 'w1', to: 'dc', label: '許可' }, { from: 'w2', to: 'dc', label: '保護' }] }] },

  { id: '09-network-firewall-architecture-12', title: '実機確認の構成と一時遮断による動作差の検証', message: 'メンバー サーバーから DC へ、到達性と ADWS の一時遮断による動作差を検証する',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'gs', title: 'メンバー サーバー（srv01）', icon: 'monitor', nodes: [
        { id: 's1', title: '到達性の確認（4.2節）', detail: 'Test-NetConnection で 10 ポートの\nTCP 到達性を一括検証', icon: 'radar' },
        { id: 's2', title: '一時遮断規則（4.3節）', detail: 'Temp-Block-ADWS-Out（TCP 9389 遮断）\n作成 → 失敗確認 → 即時削除で復元', icon: 'ban' },
        { id: 's3', title: 'LDAP と ADWS の切り分け', detail: '遮断中も TCP 389 は True を維持し\nGet-ADDomain だけが失敗することを確認', icon: 'split' }] },
      { id: 'gd', title: 'ドメインコントローラー（dc01）', icon: S, nodes: [
        { id: 'd1', title: '待ち受けポート（2.1.2節）', detail: '53・88・135・389・445・464・636\n3268・3269・9389 と担当プロセスを確認', icon: 'list-checks' },
        { id: 'd2', title: '動的範囲と静的設定（2.3.1・2.3.2節）', detail: 'TCP/UDP 49152–65535（16,384個）\nNTDS・Netlogon・DFSR は既定の動的', icon: 'network' },
        { id: 'd3', title: 'ホスト FW 規則（3.3.1節）', detail: 'Active Directory Domain Services\n既定グループの有効規則を確認', icon: 'shield-check' }] }
    ], links: [{ from: 's1', to: 'd1', label: '10 ポート確認' }, { from: 's2', to: 'd2', label: '9389 遮断／復元' }, { from: 's3', to: 'd3', label: '389 許可継続' }] }] }
];
