// 第68章 日常運用の図（svgfig の型による定義）。中身は diagrams/src/68-routine-operations.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '68-routine-operations-01', title: '平時の運用・障害対応・侵害回復の関係と予防サイクル', message: '平時の運用が異常を捉えて障害対応・侵害回復へ引き継ぎ、教訓が平時へ還流する',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gx', title: '平時の運用を中心にした関係', icon: 'refresh-cw', nodes: [
        { id: 'incident', title: '障害対応（横断診断）', detail: '症状起点の切り分け\n複製・DNS・SYSVOL復旧', icon: 'wrench' },
        { id: 'routine', title: '平時の運用（本章）', detail: '異常の早期検知・ドリフト抑止\n秘密の定期更新・回復力維持', icon: 'calendar-check', tone: 'ok' },
        { id: 'recovery', title: '侵害回復（フォレスト回復）', detail: '封じ込め・隔離環境での復元\n永続化除去と鍵の更新', icon: 'shield-check' }] }
    ], links: [
      { from: 'routine', to: 'incident', label: '基盤異常を検知', dx: -200 }, { from: 'incident', to: 'routine', label: '監視しきい値へ反映', dx: 200 },
      { from: 'routine', to: 'recovery', label: '侵害兆候を検知／バックアップ提供', dx: -200 }, { from: 'recovery', to: 'routine', label: '強化策を定常点検へ定着', dx: 200 }] }] },

  { id: '68-routine-operations-02', title: '日次・週次・月次・四半期／年次の4周期運用カレンダーと対応フロー', message: '点検項目を 4 周期へ配分し、検知した異常を是正・障害対応・回復へ接続する',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gl', title: '4 周期の点検', icon: 'calendar-check', nodes: [
        { id: 'd', title: '日次（自動監視・24h 以内）', detail: '複製サマリー・DC7サービス・dcdiag\n重大イベント・バックアップ成否', icon: 'calendar' },
        { id: 'w', title: '週次（差分監査）', detail: 'Tier 0特権グループ変更\n休眠90日・無期限パスワード・adminCount', icon: 'calendar' },
        { id: 'm', title: '月次（更新・ドリフト・評価）', detail: 'CUリング展開・強制フェーズ確認\nGPO/ACLドリフト・BloodHound/PingCastle', icon: 'calendar' },
        { id: 'q', title: '四半期・年次（回復力・長期秘密）', detail: '隔離回復訓練・krbtgt定期リセット\nDC/CA証明書期限・OS刷新計画', icon: 'calendar' }] },
      { id: 'ga', title: '対応', icon: 'wrench', nodes: [
        { id: 'act', title: '是正・\n障害対応・回復', detail: '障害：横断診断\n防御：Tierモデル\n回復：フォレスト回復', icon: 'wrench', tone: 'ok' }] }
    ], links: [{ from: 'd', to: 'act', label: '異常時即時' }, { from: 'w', to: 'act', label: '未承認差分' }, { from: 'm', to: 'act', label: 'P1〜P3是正' }, { from: 'q', to: 'act', label: '計画改善' }] }] },

  { id: '68-routine-operations-03', title: '日次点検の4領域と異常検知時の一次切り分けフロー', message: '4 領域を毎日確認し、異常があった領域に応じて各章の診断へ切り分ける',
    blocks: [{ type: 'topology', gap: 160, groups: [
      { id: 'gc', title: '日次点検の 4領域', icon: 'list-checks', nodes: [
        { id: 'c1', title: '1. ディレクトリ複製', detail: 'repadmin /replsummary\n稼働DC fails=0・停止DCの台帳照合', icon: 'refresh-cw' },
        { id: 'c2', title: '2. DC 主要7サービス・dcdiag', detail: 'NTDS/DNS/Kdc/Netlogon/W32Time/DFSR/ADWS\nAdvertising・NetLogons・FsmoCheck', icon: S },
        { id: 'c3', title: '3. 重大イベントログ', detail: '2095(USNロールバック)・1311・\n2213(DFSR)・4013(DNS)・\nTime-Service 36・142(時刻同期)', icon: 'file-warning' },
        { id: 'c4', title: '4. バックアップ成否・鮮度', detail: '各ドメイン書込可能DC×2台以上\nrepadmin /showbackup（24h以内目標）', icon: 'hard-drive' }] },
      { id: 'gt', title: '一次切り分け', icon: 'route', nodes: [
        { id: 't1', title: '複製異常', detail: '複製モデルと\n複製トポロジーで診断', icon: 'triangle-alert', tone: 'ng' },
        { id: 't2', title: 'サービス・SYSVOL\n異常', detail: 'DFSR・SYSVOLの診断', icon: 'triangle-alert', tone: 'ng' },
        { id: 't3', title: '重大イベント検知', detail: '運用イベントログで\n原因を読み解く', icon: 'triangle-alert', tone: 'ng' },
        { id: 't4', title: 'バックアップ欠損・\n鮮度超過', detail: '復元・回復の手順へ', icon: 'triangle-alert', tone: 'ng' }] }
    ], links: [{ from: 'c1', to: 't1', label: '異常時' }, { from: 'c2', to: 't2', label: '異常時' }, { from: 'c3', to: 't3', label: '異常時' }, { from: 'c4', to: 't4', label: '異常時' }] }] },

  { id: '68-routine-operations-04', title: '週次の特権グループ監査とアカウントの棚卸しのライフサイクル', message: '特権グループの実メンバーをベースラインと照合し、休眠アカウントは段階的に処理する',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'priv', title: '特権グループ監査', icon: 'shield-check', nodes: [
        { id: 'p1', title: 'Tier 0 グループ抽出', detail: 'Domain/Enterprise/Schema Admins,\nAdministrators 等の実メンバー取得', icon: 'users' },
        { id: 'p2', title: '承認チケット・前週差分照合', detail: '未承認追加の即時削除・イベント4728調査\n孤立adminCount=1の正規化', icon: 'file-search', tone: 'ok' }] },
      { id: 'hyg', title: 'アカウントの棚卸しのライフサイクル', icon: 'user-cog', nodes: [
        { id: 'h1', title: '休眠・無期限の抽出', detail: 'LastLogonDate > 90日\nPasswordNeverExpires=True', icon: 'search' },
        { id: 'h2', title: '無効化・隔離 OU 移動', detail: 'サービス用途は\ngMSA/dMSA移行台帳へ', icon: 'folder-input' },
        { id: 'h3', title: '猶予期間後の削除', detail: 'AD Recycle Bin保護下で\n安全に整理', icon: 'trash' }] }
    ], links: [{ from: 'p1', to: 'p2', label: '差分検査' }, { from: 'h1', to: 'h2', label: '所有者確認' }, { from: 'h2', to: 'h3', label: '例：30日経過後' }] }] },

  { id: '68-routine-operations-05', title: '月次の更新適用・構成ドリフト検出・定期ポスチャ評価サイクル', message: '更新適用、ドリフト検出、ポスチャ評価、是正を毎月セットで回す',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ga', title: '月次サイクル（前半）', icon: 'calendar', nodes: [
        { id: 'm1', title: '1. CU 段階適用と KB 確認', detail: 'リング0→3の順でパッチ適用\n強制フェーズのスケジュール確認', icon: 'download' },
        { id: 'm2', title: '2. 構成ドリフト検出', detail: 'Tier制限GPO・Default Policy差分\nAdminSDHolder・ドメインルートACL点検', icon: 'git-compare' }] },
      { id: 'gb', title: '月次サイクル（後半）', icon: 'calendar', nodes: [
        { id: 'm4', title: '4. 優先度別是正・\nベースライン更新', detail: 'P1→P2→P3の順で修正し\n承認済みベースラインを更新', icon: 'wrench', tone: 'ok' },
        { id: 'm3', title: '3. 定期ポスチャ評価', detail: 'PingCastle / BloodHound / MDI\n前月比の新規攻撃経路を抽出', icon: 'search' }] }
    ], links: [{ from: 'm1', to: 'm2' }, { from: 'm2', to: 'm3' }, { from: 'm3', to: 'm4' }, { from: 'm4', to: 'm1', label: '翌月サイクルへ', dash: true }] }] },

  { id: '68-routine-operations-06', title: '平時と侵害時の krbtgt リセット（どちらも2回）の鍵世代の推移', message: '平時も侵害時も、両チケットの最長有効期間（既定 10時間）を超える間隔をあけて 2回リセットする',
    caption: 'krbtgt は2世代のパスワード履歴を保持する。平時も侵害時も、ユーザー チケットとサービス チケットの最長有効期間のうち長いほう（既定はどちらも10時間）を超える間隔をあけて2回リセットし、履歴から古い鍵を入れ替える。起点は、平時が組織で決めた周期（例：180日ごと）、侵害時が侵害の発覚である。',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'rout', title: '平時の定期更新（周期の起点から2回）', icon: 'refresh-cw', nodes: [
        { id: 'r0', title: '周期の起点（例：180日ごと）', detail: '現在: K2 / 履歴: K1', icon: 'key-round' },
        { id: 'r1', title: '1回目リセット＋\n最長有効期間を超える待機', detail: '現在: K3 / 履歴: K2\n全DC複製・既存TGT更新待ち', icon: 'key-round', tone: 'warn' },
        { id: 'r2', title: '2回目リセット', detail: '現在: K4 / 履歴: K3\nK2を履歴から排除', icon: 'key-round', tone: 'ok' }] },
      { id: 'comp', title: '侵害時の緊急リセット（Golden Ticket 無効化）', icon: 'shield-alert', nodes: [
        { id: 'c0', title: '侵害発覚（K2 漏洩）', detail: '現在: K2（侵害）\n履歴: K1', icon: 'key-round', tone: 'ng' },
        { id: 'c1', title: '1回目リセット＋\n最長有効期間を超える待機', detail: '現在: K3 / 履歴: K2\n（K2が残存）\n全DC複製・TGT更新待ち', icon: 'key-round', tone: 'warn' },
        { id: 'c2', title: '2回目リセット', detail: '現在: K4 / 履歴: K3\nK2を履歴から完全排除', icon: 'key-round', tone: 'ok' }] }
    ], links: [{ from: 'r0', to: 'r1', label: '1回目' }, { from: 'r1', to: 'r2', label: '有効期間を超える間隔＋複製後' }, { from: 'c0', to: 'c1', label: '1回目' }, { from: 'c1', to: 'c2', label: '有効期間を超える間隔＋複製後' }] }],
    relabel: { '1回変更': '1回目', '180日後': '有効期間を超える間隔＋複製後', '10h+待機＆複製後': '有効期間を超える間隔＋複製後' },
    footer: 'krbtgt は 2世代のパスワード履歴を保持する。2回目までの間隔は、ユーザー チケットとサービス チケットの最長有効期間のうち長いほう（既定はどちらも10時間）を超える長さ' },
  { id: '68-routine-operations-07', title: '複数 DC への累積更新プログラムのリング展開順序と再起動分散', message: 'リング 0 から FSMO DC のリング 3 の順に適用し、再起動を分散させる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gr', title: '累積更新プログラムのリング展開', icon: 'layers', nodes: [
        { id: 'r0', title: 'リング0：検証環境', detail: '隔離された検証DCで先行適用\n起動・複製・認証を確認', icon: 'flask-conical' },
        { id: 'r1', title: 'リング1：非 FSMO DC（1台）', detail: '主要サイトの FSMO を持たない書き込み可能DC 1台\n24〜48時間のログ監視', icon: S },
        { id: 'r2', title: 'リング2：残りの非 FSMO・拠点 DC', detail: 'サイト・仮想化ホスト単位で\n同時再起動を避けて順次適用', icon: S },
        { id: 'r3', title: 'リング3：FSMO DC（最後 PDC）', detail: '同一サイトの他DC稼働を確認し\n最後にPDCエミュレーターへ適用', icon: 'crown', tone: 'ok' }] },
      { id: 'gb', title: '再起動の分散', icon: 'power', nodes: [
        { id: 'rb', title: '再起動の分散', detail: '同一サイト・同一仮想化ホスト上の\nDCが同時に停止しないよう\n再起動を分散させる', icon: 'power', tone: 'warn' }] }
    ], links: [{ from: 'r0', to: 'r1', label: '検証合格' }, { from: 'r1', to: 'r2', label: '監視異常なし' }, { from: 'r2', to: 'r3', label: '全非FSMO正常' }] }] },

  { id: '68-routine-operations-08', title: 'AD セキュリティ更新の3段階ライフサイクル（Deployment→Audit→Enforcement）', message: '導入後に監査モードで非対応を 0件にしてから、強制モードへ切り替える',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gs', title: '3段階のライフサイクル', icon: 'workflow', nodes: [
        { id: 'st1', title: '1. Deployment（導入）', detail: '全DCへ更新プログラムを適用\n既定は互換性・監査モードで動作', icon: 'download' },
        { id: 'st2', title: '2. Audit（監査・依存解消）', detail: '監査イベント（2889/3039/3074/39〜41/42/43〜44/27/201〜209等）を収集\n該当IP・アカウント・証明書を修正し0件へ', icon: 'eye' },
        { id: 'st3', title: '3. Enforcement（強制切替）', detail: 'テストDCから明示的に強制モードへ切替\n正常確認後に全DCへ展開・既定強制日を迎える', icon: 'shield-check', tone: 'ok' }] },
      { id: 'gt', title: '主な対象', icon: 'list', weight: 0.6, nodes: [
        { id: 'tg1', title: '署名・マッピング・PAC\nの更新', detail: 'LDAP署名・CBT\nKB5008380・KB5014754\nKB5020805', icon: 'list' },
        { id: 'tg2', title: 'KB5021131\nセッション鍵のAES既定化', detail: 'Kdcsvc 42\nKDC 27', icon: 'key-round' },
        { id: 'tg3', title: 'KB5073381\nRC4既定の無効化', detail: '強制完了済み\nKdcsvc 201〜209', icon: 'key-round', tone: 'ok' }] }
    ], links: [{ from: 'st1', to: 'st2', label: '監査ログ収集開始' }, { from: 'st2', to: 'st3', label: '監査イベント0件確認' }] }] },
  { id: '68-routine-operations-09', title: '最小権限（gMSA）による定常点検の自動化アーキテクチャ', message: '点検は専用の gMSA で実行し、異常時だけアラートを出し、ログは SIEM へ保全する',
    blocks: [{ type: 'topology', gap: 150, align: false, groups: [
      { id: 'gs', title: '点検の実行側', icon: 'monitor', nodes: [
        { id: 'sched', title: '監視・点検サーバー', detail: '実行主体はgMSA\nEvent Log Readers等を付与\nDomain Adminsは使わない', icon: 'monitor' },
        { id: 'dcs', title: 'ドメインコントローラー群', detail: 'ADWS / WinRM\nLDAPで読める点検\n（グループ・属性・複製情報）', icon: S },
        { id: 'tier0', title: 'Tier 0 の点検', detail: 'dcdiag・repadmin /showbackup\nDC の管理者権限を要する点検\n（DC上・専用サーバー）', icon: 'shield-check', tone: 'warn' }] },
      { id: 'gf', title: '評価', icon: 'scale', nodes: [
        { id: 'diff', title: 'ベースライン比較・\nしきい値判定', detail: '複製失敗>=1\n特権未承認追加\nバックアップ>24h\n証明書<60日', icon: 'git-compare' }] },
      { id: 'go', title: '通知と保全', icon: 'bell', nodes: [
        { id: 'alert', title: '異常時のみアラート通知', detail: 'アラート疲れを防止し\n即時対応へ', icon: 'bell', tone: 'warn' },
        { id: 'siem', title: 'SIEM・WEC\n（改ざん耐性保全）', detail: '全点検サマリーを長期保存', icon: 'database', tone: 'ok' }] }
    ], links: [{ from: 'sched', to: 'dcs', label: '最小権限で読取' }, { from: 'sched', to: 'diff', label: '結果評価' }, { from: 'diff', to: 'siem', label: '定常ログ転送' }, { from: 'diff', to: 'alert', label: 'しきい値超過時' }] }],
    relabel: { '取得結果評価': '結果評価' },
    footer: '専用の gMSA で実行する：Domain Admins は使わず、LDAP で読める点検の最小権限だけを与える\n差分としきい値超過だけを通知：定常の結果はログとして残し、アラート疲れを防ぐ\nDC の管理者権限を要する点検は Tier 0 として分ける：DC 上のローカル実行か、Tier 0 専用の管理サーバーで行う' },
  { id: '68-routine-operations-10', title: '評価ツール結果の3段階トリアージ（Tier 0 到達経路→横展開→棚卸しの項目）', message: '指摘は P1・P2・P3 の順に、対処計画へ落とす',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gp', title: 'PingCastle・BloodHound・MDI の指摘（スコア下げ目的で処理しない）', icon: 'list-checks', nodes: [
        { id: 'p1', title: 'P1 最優先：Tier 0 到達経路を直接生む項目', detail: '非特権DCSync・AdminSDHolder書込・DC GPO編集・\nAD CS ESC1/ESC8・非DC制約なし委任', icon: 'triangle-alert', tone: 'ng' },
        { id: 'p2', title: 'P2 高優先：横展開・権限昇格を許す項目', detail: '通常ユーザーSPN・AS-REP Roasting・LAPS未導入・\nLDAP/SMB署名なし・広すぎる委任グループ', icon: 'triangle-alert', tone: 'warn' },
        { id: 'p3', title: 'P3 通常優先：棚卸し・ライフサイクルの項目', detail: '休眠アカウント・無期限パスワード・古いOS残存・\n機能レベル未引上げ・krbtgt長期未更新', icon: 'list' }] }
    ], links: [{ from: 'p1', to: 'p2', label: '致命経路を遮断後' }, { from: 'p2', to: 'p3', label: '足場を縮小後' }] }] }
];
