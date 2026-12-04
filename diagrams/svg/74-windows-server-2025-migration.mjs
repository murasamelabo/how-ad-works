// 第74章 Windows Server 2025 への移行の図（svgfig の型による定義）。中身は diagrams/src/74-windows-server-2025-migration.mjs と同じ。
export const figures = [
  { id: '74-windows-server-2025-migration-01', title: 'Windows Server 2025 への移行の6段階', message: '6段階を順に進める。段階5で旧 DC を追加できなくなり、段階6は機能レベルも含めて元に戻せない',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '事前の調査', detail: '機能レベル2016以上\nSYSVOLはDFSR\n複製と古い依存を調査' },
      { title: '古い依存の解消', detail: 'RC4と証明書対応付け\nLDAP署名とCBT\nNTLM・NetBIOS' },
      { title: '新しい DC の昇格', detail: '新規インストールで昇格\n32KB対応のDBを作成\n有効化までは8KB動作' },
      { title: '古い DC の降格', detail: 'FSMOを移管して降格\nGC・DNSの参照先を\n2025へ切替' },
      { title: '機能レベルを\n2025に上げる', detail: '旧DCを追加できない\n32KB前なら\n2016へ戻せる', tone: 'warn' },
      { title: '32KB ページを\n有効にする', detail: '［任意・元に戻せない］\n全DCが32768か確認\n有効化後は戻せない', tone: 'ng' }] }],
    footer: '⑤で旧 DC を追加できなくなり、⑥は元に戻せない。前の段階が終わってから次へ進む。\nOS の更新、DB の形式、機能レベル、32KB ページの有効化は、それぞれ別の変更である', footerStrong: true },

  { id: '74-windows-server-2025-migration-03', title: '上書きアップグレードした DC と新しく昇格させた DC の比較', message: '8KB 形式の DB を使い続けるか32KB 対応の DB を作るかが違い、任意機能はフォレストで有効にするまで無効',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'up', title: '上書きアップグレードした DC：\n既存の DB を使い続ける', icon: 'server', nodes: [
        { id: 'uo', title: 'OS：Windows Server 2025', detail: 'OSの名前では区別できない', icon: 'server' },
        { id: 'ud', title: '8KB の形式のまま', detail: 'msDS-JetDBPageSizeは\n8192（画面74-3）', icon: 'database', tone: 'warn' }] },
      { id: 'fo', title: 'フォレスト：任意機能の状態は\nフォレスト全体で1つ', icon: 'trees', nodes: [
        { id: 'feat', title: '32KB のページの任意機能', detail: '有効にするまで無効（画面74-3）', icon: 'toggle-left' }] },
      { id: 'nw', title: '新しく昇格させた DC：\nDB を新しく作る', icon: 'server', nodes: [
        { id: 'no', title: 'OS：Windows Server 2025', detail: 'OSの名前では区別できない', icon: 'server' },
        { id: 'nd', title: '32KB 対応の形式', detail: 'msDS-JetDBPageSizeは\n32768\n有効化までは8KBで動く', icon: 'database', tone: 'ok' }] }
    ], links: [{ from: 'feat', to: 'ud', label: '有効化を止める', dash: true }, { from: 'feat', to: 'nd', label: '条件を満たす', dash: true }] }],
    footer: 'フォレスト：32KB のページの任意機能は、フォレスト全体で1つの状態。\n32768は対応形式の DB を持つことを示すだけで、32KB ページの任意機能はフォレストで有効にするまで無効のまま' },

  { id: '74-windows-server-2025-migration-02', title: '古い依存を見つける5つの観測点', message: '既定が強くなる5つの領域を、変更の内容と確認するイベントで並べ、DC を入れ替える前に調べる',
    blocks: [{ type: 'matrix', labelWidth: 230, rowHeight: 104, columns: [{ title: '変更の内容' }, { title: '確認するもの' }], rows: [
      { title: 'Kerberos RC4 依存の解消', cells: ['未設定のアカウントはKDCの既定が\nAESのみ（0x18）になる（KB5073381）', 'イベント4769の\nTicket Encryption Type 0x17'] },
      { title: '強い証明書マッピング', cells: ['SID拡張も強い対応付け（altSecurityIdentities）も\nない証明書は拒否される（KB5014754）', 'KDCのイベント39・41'] },
      { title: 'LDAP 署名と CBT', cells: ['新規の2025は署名必須、CBTはWhen supported\nアップグレードは既存の設定を保つ', 'Directory Serviceログの\n2887・2889、3039・3074・3075'] },
      { title: 'NetBIOS 探索と SAM RPC', cells: ['NetBIOSによるDC探索は既定で許可されず、\n旧式のパスワード変更メソッドも拒否', 'DNSの_msdcs SRV解決を正常にし、\n古い変更ツールを移す'] },
      { title: 'NTLM 依存の縮小', cells: ['NTLMv1は削除、LANMANとNTLMv2は非推奨\nSMBは外向きのNTLMを止められる', 'イベント8001〜8004と\n4624（NTLM）を集計する'] }] }],
    footer: 'DC を入れ替える前に：どの機器やアプリケーションが影響を受けるかを、いまの DC の監査とログで調べ、直す計画を立てる', footerStrong: true },

  { id: '74-windows-server-2025-migration-04', title: '最初の 2025 DC を入れるときの Adprep', message: '新しいサーバーは昇格の中で自動、既存の DC は事前に手動で Adprep を実行し、どちらも objectVersion が91',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'pa', title: '新しいサーバーを昇格させる：\nAdprep は昇格の中で\n自動的に実行される', icon: 'server-cog', nodes: [
        { id: 'a1', title: '2025のサーバー', detail: '新しくインストール', icon: 'server' },
        { id: 'a2', title: 'forestprep', detail: '自動で実行', icon: 'play' },
        { id: 'a3', title: 'domainprep', detail: '自動で実行', icon: 'play' }] },
      { id: 'gv', title: '結果', icon: 'circle-check', nodes: [
        { id: 'v91', title: 'スキーマが更新される', detail: 'objectVersionが91\nSch89〜Sch91\nフォレストの全DCへ複製', icon: 'database', tone: 'ok' }] },
      { id: 'pb', title: '既存の DC を上書き\nアップグレードする：\n事前に手動で\nAdprep を実行する', icon: 'server', nodes: [
        { id: 'b1', title: '既存の DC', detail: '2019／2022を\nその場で更新', icon: 'server' },
        { id: 'b2', title: 'forestprep', detail: 'Schema Admins\nEnterprise Admins\nDomain Admins\nスキーマ マスターへ接続', icon: 'play' },
        { id: 'b3', title: 'domainprep', detail: 'インフラストラクチャ\nマスターへ接続', icon: 'play' }] }
    ], links: [{ from: 'a1', to: 'a2' }, { from: 'a2', to: 'a3' }, { from: 'a3', to: 'v91' }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }, { from: 'b3', to: 'v91' }] }],
    footer: 'スキーマの変更は、フォレストのすべての DC に複製される。\n変更の管理の手順に組み込んで行い、debug\\adprep のログとスキーマの objectVersion で確かめる', footerStrong: true },

  { id: '74-windows-server-2025-migration-05', title: '機能レベル 2016 のまま使える dMSA と Windows LAPS の新機能', message: 'dMSA への移行と Windows LAPS の一部は、機能レベルが2016のままでも使える',
    blocks: [{ type: 'grid', groups: [
      { title: '委任された管理サービス アカウント（dMSA）への移行', tone: 'ok', cols: 2, rowHeight: 120, items: [
        { name: '2025のDC', detail: '機能レベルは2016のままでよく、\nすべてのDCを2025にする必要もない\nホストがDCロケーターで2025のDCに到達できる', icon: 'server' },
        { name: '注意', detail: 'CVE-2025-53779の対象になった2025のDCに\n2025年8月以降の更新を適用し\ndMSAを作れる権限を限る', icon: 'triangle-alert' }] },
      { title: 'Windows LAPS：イメージのロールバックの検出（Update-LapsADSchema では属性が入らない）', tone: 'ok', cols: 2, rowHeight: 120, items: [
        { name: '2025のDC', detail: '最初の2025のDCの昇格で\nスキーマに属性が入る\nmsLAPS-CurrentPasswordVersion', icon: 'server' },
        { name: 'デバイス', detail: '2025のDCが1台あれば\nWindows 11 24H2／Windows Server 2025で\nロールバックの検出が働く', icon: 'monitor' }] },
      { title: 'Windows LAPS：自動のアカウント管理とパスフレーズ', tone: 'ok', cols: 2, rowHeight: 120, items: [
        { name: '2025のDC', detail: 'パスフレーズでは\n2025のDCを置く必要はないと\n明記されている', icon: 'server' },
        { name: 'デバイス', detail: '自動のアカウント管理とパスフレーズは、\nWindows 11 24H2／\nWindows Server 2025で使える', icon: 'monitor' }] }] }] },

  { id: '74-windows-server-2025-migration-08', title: 'FSMO 移管・DNS/GC 切替・旧 DC 降格の順序と確認点', message: '参照先と GC を切り替えてから FSMO を移管し、旧 DC を正常降格して、旧 DC が残らないことを確かめる',
    blocks: [{ type: 'chains', rowHeight: 230, rows: [{ items: [
      { title: '1. 参照先と GC の切替', detail: '2025 DCでGC・DNS冗長を\n確保\nDHCP/DNS・NTP・\nLDAP/RADIUSの固定宛先を\n2025 DCへ切替' },
      { title: '2. FSMO 役割の移管', detail: 'Move-ADDirectory\nServerOperation\nMasterRole（0〜4）\nGet-ADDomain/Forest\nで確認' },
      { title: '3. 旧 DC の正常降格', detail: 'Uninstall-ADDS\nDomainController\nローカルAdmin\nパスワードを設定\n恒久撤去なら\nAD-Domain-Services\nを削除' },
      { title: '4. 降格後の事後確認', detail: 'Get-ADDomain\nControllerの一覧\nrepadmin /replsummary\nの失敗0件\nDNSのNS・SRVに\n旧DCが残らない' }],
      links: ['切替完了', '移管確認', '降格完了'] }] }],
    footer: '避ける操作：他 DC と通信できる状態での -ForceRemoval（孤立メタデータが残る）。\n降格前の DISM による AD DS 役割の削除（起動不能になる）', footerStrong: true },

  { id: '74-windows-server-2025-migration-06', title: 'ドメインとフォレストの機能レベルを上げる条件', message: 'ドメインの機能レベルはそのドメインの全 DC が2025なら上げられ、フォレストは全ドメインの全 DC が2025になってから',
    blocks: [{ type: 'bands', rows: [
      { title: 'ドメイン A：すべての DC が2025', note: 'Windows2025Domainに上げられる', items: [{ name: 'DC', detail: '2025', icon: 'server' }, { name: 'DC', detail: '2025', icon: 'server' }, { name: 'DC', detail: '2025', icon: 'server' }] },
      { title: 'ドメイン B：2022の DC が残る', note: '2022のDCが残る間は上げられない', items: [{ name: 'DC', detail: '2025', icon: 'server' }, { name: 'DC', detail: '2025', icon: 'server' }, { name: 'DC', detail: '2022', icon: 'server' }] }] }],
    footer: 'フォレスト：機能レベルは Windows2016Forest。全 DC が2025になってから Windows2025Forest に上げる。\nドメインの機能レベルはフォレストより高くてよい。2022の DC が残るドメインがあっても、ほかのドメインだけを先に上げられる' },

  { id: '74-windows-server-2025-migration-07', title: '32KB ページを有効にする前の確認', message: '機能レベルと DC ごとのページ形式を読み、OS、複製、バックアップも確かめる。8KB 形式の DC が残れば有効にできない',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gi', weight: 1.5, title: '有効にする前の確認', icon: 'list-checks', nodes: [
        { id: 'ca', title: 'コマンドで読む値', detail: 'フォレストと各ドメインの機能レベル：\n2025以降\n全DCのmsDS-JetDBPageSize：\n32768\n機能の有効範囲：\n有効にしていなければ空', icon: 'terminal' },
        { id: 'cb', title: '調査と試験で確かめる条件', detail: '全DCのOSと複製の健全性\nGCとFSMOのDCのバックアップ\n32KB対応形式の復元試験', icon: 'clipboard-check' }] },
      { id: 'gg', title: '判定', icon: 'circle-help', nodes: [{ id: 'gate', title: 'すべて満たしているか', icon: 'circle-help' }] },
      { id: 'gr', title: '結果', icon: 'git-branch', nodes: [
        { id: 'ok', title: '有効化できる', detail: 'Enterprise Adminsのメンバーか\nそれと同等の権限で行う\nフォレスト全体に及び、\n8KBのシミュレーションへは戻せない', tone: 'ok' },
        { id: 'ng', title: '32KB を有効にしない', detail: '例：画面74-3では\n1台のDCだけが8192\nこのDCが8KB形式のままでは\n32KBの任意機能を\n有効にできない', tone: 'ng' }] }
    ], links: [{ from: 'ca', to: 'gate' }, { from: 'cb', to: 'gate' }, { from: 'gate', to: 'ok', label: 'はい' }, { from: 'gate', to: 'ng', label: 'いいえ' }] }] },

  { id: '74-windows-server-2025-migration-09', relabel: { '不可逆の境界': '元に戻せない境界' }, title: '段階別の可逆・不可逆境界と切り戻し手段の対応', message: '段階1〜5は条件つきで戻せ、段階6で32KB ページを有効化するとフォレスト回復以外では戻せない',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'z1', title: '通常は戻せる（段階1〜4）', icon: 'undo-2', nodes: [
        { id: 'r1', title: '段階1〜2：設定変更', detail: '個別のポリシー・例外を\n元の値へ戻す', tone: 'ok' },
        { id: 'r2', title: '段階3〜4：DC 置換', detail: '2025 DCの降格\n旧OS DCの再昇格\nスキーマ91自体は維持\n（互換あり）', tone: 'ok' }] },
      { id: 'z2', title: '条件付き（段階5）', icon: 'rotate-ccw', nodes: [
        { id: 'r3', title: '段階5：\n機能レベル2025', detail: '32KB有効化前なら\nSet-ADForestMode /\nSet-ADDomainModeで\nWindows2016へ引き下げ可', tone: 'warn' }] },
      { id: 'z3', title: '元に戻せない境界（段階6）', icon: 'octagon-x', nodes: [
        { id: 'r4', title: '段階6：32KB 有効化', detail: 'Enable-ADOptionalFeature\n8KBシミュレーションへ戻せない\n機能レベルを下げられない\n8KBのバックアップは\n通常の復元ができない', tone: 'ng' },
        { id: 'r5', title: '唯一の回復手段', detail: '有効化前の時点への\n承認されたフォレスト回復\n（第66章）', tone: 'ng' }] }
    ], links: [{ from: 'r1', to: 'r2', label: '進行' }, { from: 'r2', to: 'r3', label: '全DC置換後' }, { from: 'r3', to: 'r4', label: '元に戻せない境界' }, { from: 'r4', to: 'r5', label: '重大障害時' }] }] }
];
