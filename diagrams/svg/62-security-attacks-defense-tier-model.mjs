// 第62章 攻撃経路と検知の図（svgfig の型による定義）。-01〜-30 は diagrams/src/62-security-attacks-defense-tier-model.mjs と同じ中身。
// -31 は第2.2.3節の Kill Chain と ATT&CK の見取り図、-32〜-38 は第4部 4.9〜4.15 の「攻撃の流れと検知の余地」（brushup-plan 10.6・10.7）。
// -39〜-41 は 3.1.2節 Pass-the-Hash・Pass-the-Ticket と 3.2.3節 Golden Ticket の「攻撃の流れと検知の余地」（Silver Ticket は見送り）。
// -42〜-63 は手法ごとの2点の組（11手法）。偶数が「どういう攻撃か」（branch）、奇数が「見つける手掛かり」（clue）：
//   -42/-43 PtH、-44/-45 PtT、-46/-47 Kerberoasting、-48/-49 Golden Ticket、-50/-51 Silver Ticket、-52/-53 DCSync、
//   -54/-55 Shadow Credentials、-56/-57 RBCD、-58/-59 強制認証と NTLM リレー、-60/-61 探索、-62/-63 パスワード スプレー。
const S = 'server';

// ---- branch（どういう攻撃か）の定義の書き方 ----
const N = (icon, title, detail, tone) => ({ icon, title, ...(detail ? { detail } : {}), ...(tone ? { tone } : {}) });
const bcell = (group, icon, node, badge) => ({ group, icon, node, ...(badge ? { badge } : {}) });
const link = (from, to, label, num, tone = 'acc', weight = 'normal') => ({ from, to, ...(label ? { label } : {}), ...(num ? { num } : {}), tone, weight });
const OK = 'ok', WN = 'warn';
// 上の列＝正常な利用（3つの枠）、下の列＝攻撃（2つの枠。左の枠は空）。縦の矢印は同じ位置（col）の上下をつなぐ
function branchFig(id, title, message, caption, footer, top, topLinks, vertical, m1, m2, attackLabel) {
  return { id, title, message, caption, footer, footerStrong: true,
    blocks: [{ type: 'branch', rows: [{ label: '正常な利用', cells: top, links: topLinks }, { label: '攻撃', cells: [null, m1, m2], links: [link(1, 2, attackLabel, '3', 'acc', 'strong')] }], vertical }] };
}

// ---- clue（見つける手掛かり）の定義の書き方：「行の名前｜正常の欄｜攻撃の欄」 ----
// 欄：「あり」「あり：値」「なし」「なし：値」「食い違う：値」「（対象外）…」
function clueCellOf(s) {
  s = s.trim();
  if (s.startsWith('（対象外）')) return { kind: 'na' };
  let m;
  if ((m = s.match(/^食い違う：(.*)$/))) return { kind: 'diff', detail: m[1] };
  if ((m = s.match(/^あり(?:：(.*))?$/))) return m[1] ? { kind: 'ok', detail: m[1] } : { kind: 'ok' };
  if ((m = s.match(/^なし(?:：(.*)|（(.*)）)?$/))) { const d = m[1] ?? m[2]; return d ? { kind: 'none', detail: d } : { kind: 'none' }; }
  throw new Error('clue cell: ' + s);
}
const clueRow = ([icon, str]) => { const [label, a, b] = str.split('｜'); return { icon, label, cells: [clueCellOf(a), clueCellOf(b)] }; };
function clueFig(id, title, message, caption, footer, attack, rows, extra = {}) {
  const headers = Array.isArray(attack) ? attack : [{ title: '正常なとき' }, { title: attack }];
  return { id, title, message, caption, footer, footerStrong: true, blocks: [{ type: 'clue', headers, labelWidth: 380, ...extra, rows: rows.map(clueRow) }] };
}
export const figures = [
  { id: '62-security-attacks-defense-tier-model-05', title: '端末の侵害がコントロール プレーンの侵害になる経路', message: '侵害された端末の資格情報・セッション・変更権限から、別の主体の権利を経て DC などのコントロール プレーンに及ぶ',
    blocks: [{ type: 'topology', groups: [
      { id: 'ep', title: '管理者がログオンした\n業務端末（侵害済み）', icon: 'monitor', nodes: [{ id: 'cred', title: '資格情報とチケット', detail: '端末に露出している', icon: 'key-round' }, { id: 'sess', title: '管理セッション', detail: '操作できる状態', icon: 'terminal' }, { id: 'perm', title: '変更権限', detail: 'その端末から使える', icon: 'user-cog' }] },
      { id: 'hub', title: '権利の取得', icon: 'swords', nodes: [{ id: 'hub', title: '別の主体の権利を得る', detail: '', icon: 'user-round-check' }] },
      { id: 'cp', title: 'コントロール プレーン', icon: 'shield-alert', nodes: [{ id: 'dc', title: 'DC', detail: '', icon: S }, { id: 'ca', title: '認証用 CA', detail: '', icon: 'badge-check' }, { id: 'gpo', title: 'GPO', detail: '', icon: 'file-text' }, { id: 'sync', title: '同期基盤', detail: '', icon: 'refresh-cw' }] }
    ], links: [{ from: 'cred', to: 'hub', tone: 'ng' }, { from: 'sess', to: 'hub', tone: 'ng' }, { from: 'perm', to: 'hub', tone: 'ng' }, { from: 'hub', to: 'dc', tone: 'ng' }, { from: 'hub', to: 'ca', tone: 'ng' }, { from: 'hub', to: 'gpo', tone: 'ng' }, { from: 'hub', to: 'sync', tone: 'ng' }] }],
    footer: '赤い矢印は制御を奪う向きを表す' },

  { id: '62-security-attacks-defense-tier-model-06', title: 'DC を制御できる DC 以外の対象', message: 'DC の外にも、DC の動作や秘密に影響し得る対象がある。制御できる範囲によって必要な管理境界が違う',
    blocks: [{ type: 'topology', groups: [
      { id: 'out', title: 'DC の外にある対象', icon: 'layers', cols: 2, nodes: [
        { id: 'vm', title: '仮想化ホスト・ストレージ', detail: '管理コンソールを含む\nゲストOSの管理権がなくても\nディスク・起動・復元に影響し得る', icon: 'hard-drive' },
        { id: 'bk', title: 'バックアップと復元', detail: '過去の秘密を含むDBを\n取得でき、復元する\n状態を選べる', icon: 'archive-restore' },
        { id: 'ca', title: '認証に使う CA', detail: 'テンプレート・登録経路\n他の主体として使える\n証明書や信頼経路を制御し得る', icon: 'badge-check' },
        { id: 'gp', title: 'GPO と SYSVOL', detail: 'DC・管理端末に適用\n起動・ログオン・管理設定を\n上位の端末へ配布', icon: 'file-text' },
        { id: 'ac', title: '特権グループと ACL', detail: 'Owner・ACLを含む\n秘密や権限を得る主体を\n追加・変更できる', icon: 'users' },
        { id: 'sy', title: '同期・ID 管理', detail: '同期・フェデレーション\nオンプレミスとクラウドの間で\n権限や認証結果を伝え得る', icon: 'refresh-cw' },
        { id: 'mg', title: 'PAW・EDR・管理基盤', detail: '構成管理・監視基盤の管理権\n上位の端末・サーバーへ\nコード・設定を配布し得る', icon: 'monitor-cog' }] },
      { id: 'dcg', title: '影響を受ける側', icon: S, nodes: [{ id: 'dc', title: 'DC', detail: 'DCのOS・ディレクトリDB・\n認証処理を制御できると、\nアカウント・秘密・\n認証結果・複製される設定を\n制御し得る', icon: S, tone: 'ng' }] }
    ], links: [{ from: 'out', to: 'dc', tone: 'ng' }] }],
    footer: '赤い矢印は、その対象を制御できる主体が DC に及ぼす影響の向き。同じ種類の機器でも、制御できる範囲が違えば必要な管理境界も違う' },

  { id: '62-security-attacks-defense-tier-model-01', title: '資格情報と変更権限からコントロール プレーンへ到達する経路', message: '端末の侵害から、資格情報の悪用、権限の連鎖、コントロール プレーンへの到達、永続化・業務影響へ進む説明用の経路',
    blocks: [{     type: 'chains', rowHeight: 150, gap: 50, rows: [
      { items: [{ title: '端末の侵害', detail: '初期侵入・秘密の露出', icon: 'monitor' }, { title: '資格情報の悪用', detail: 'ハッシュ・チケット・\n証明書', icon: 'key-round' }, { title: '権限の連鎖', detail: 'ACL・GPO・委任・複製', icon: 'link' }, { title: 'コントロール プレーン', detail: 'DC・認証用CA・管理基盤\nへの到達', icon: S }, { title: '永続化・業務影響', detail: '偽装・破壊・再侵入', icon: 'skull' }], links: ['露出', '利用', '変更・支配', '影響'] }] }],
    footer: 'すべての攻撃がこの順に進むのではない。途中から始まる場合もある：\n公開サービスの脆弱性から上位サーバーへ入る場合や、広い権限のサービスアカウントが起点になる場合' },

  { id: '62-security-attacks-defense-tier-model-31', title: '攻撃の流れと本章が扱う範囲', message: 'Cyber Kill Chain の「目的の実行」の中を ATT&CK の戦術で分け、本章の技法の群を戦術ごとに置く',
    blocks: [
      { type: 'steps', numbered: true, steps: [
        { title: '偵察', detail: '標的と入口を\n調べる' },
        { title: '武器化', detail: '攻撃の道具を\n用意する' },
        { title: '配送', detail: 'メールや Web で\n届ける' },
        { title: '攻撃', detail: '脆弱性や利用者\nの操作で実行' },
        { title: 'インストール', detail: '端末に足場を\n置く' },
        { title: 'C2', detail: '外から足場を\n操作する' },
        { title: '目的の実行', detail: '本章の攻撃の多く\n下段の戦術で分ける', tone: 'acc' }
      ] },
      { type: 'steps', numbered: true, steps: [
        { title: '探索\nTA0007', detail: 'ディレクトリを読み\n経路を探す' },
        { title: '資格情報へのアクセス\nTA0006', detail: '秘密やチケットを\n得る' },
        { title: '横展開\nTA0008', detail: '得た材料で\nほかの端末へ入る' },
        { title: '権限昇格\nTA0004', detail: '変更権限で\n上位の権利を得る' },
        { title: '永続化\nTA0003', detail: '鍵・チケット・証明書\nで戻れる状態にする' }
      ],
      responsesTitle: '本章の技法の群（第3部の節）',
      responses: [
        { title: '列挙', detail: 'LDAP・SAMR・ADWS\n（3.1.1）' },
        { title: 'スプレー・roasting\nDCSync・強制認証', detail: 'NTLM リレー・AD CS\nチケットの偽造\n（3.1.1・3.2・3.3・3.5）' },
        { title: 'Pass-the-Hash\nPass-the-Ticket', detail: '盗んだ資格情報の再利用\n（3.1.2）' },
        { title: 'ACL・GPO・グループ\n委任の濫用', detail: 'RBCD を含む\n（3.4）' },
        { title: 'Shadow Credentials\nハイブリッドへの越境', detail: '代替の鍵・同期の権限（3.6）\nDCShadow（TA0112、3.5.2）' }
      ] }
    ],
    footer: '上段は「どこまで進まれたか」、下段は「攻撃者がいま何をしているか」を表す。下段の戦術は一方向に進むとは限らず、\n得た権利で探索に戻ることを繰り返す。各技法は主に使われる戦術の箱に置き、2つ以上の戦術にまたがる技法は 2.2.3節の表に示す' },

  { id: '62-security-attacks-defense-tier-model-02', title: '複数の観測点を相関して調査と回復へつなぐ流れ', message: 'DC・端末・PKI の記録を資産台帳と突き合わせ、調査・封じ込めから回復へつなぐ',
    blocks: [{ type: 'topology', groups: [
      { id: 'src', title: '記録の出どころ', icon: 'scroll-text', nodes: [{ id: 'dc', title: 'DC の記録', detail: '認証・権利・構成変更', icon: S }, { id: 'host', title: '端末・サーバー', detail: 'ログオン・プロセス・\n接続', icon: 'monitor' }, { id: 'pki', title: 'PKI・同期基盤', detail: '発行・管理・\n信頼の変更', icon: 'badge-check' }] },
      { id: 'hubg', title: '相関', icon: 'git-compare', nodes: [{ id: 'hub', title: '相関と資産台帳', detail: '主体・対象・\n開始端末・承認を\n資産台帳と照らし合わせ、\nシステムを越えた\n活動を追う', icon: 'git-compare' }] },
      { id: 'act', title: '対応', icon: 'siren', nodes: [{ id: 'resp', title: '調査・封じ込め', detail: '証拠保全と\n影響の把握', icon: 'search' }, { id: 'recv', title: '回復と再発防止', detail: '秘密・信頼・経路を\n回復', icon: 'rotate-ccw' }] }
    ], links: [{ from: 'dc', to: 'hub', label: '監査・SACL' }, { from: 'host', to: 'hub', label: '収集' }, { from: 'pki', to: 'hub', label: '連携' }, { from: 'hub', to: 'resp', label: '分析' }, { from: 'resp', to: 'recv', label: '対応' }] }],
    footer: '検知の前提：必要な経路が収集範囲に含まれ、記録が継続して届くこと。収集範囲に入っていない記録は、この流れに現れない' },

  { id: '62-security-attacks-defense-tier-model-04', title: 'ディレクトリのアクセス記録と変更記録', message: 'アクセスはイベント 4662、属性の変更はイベント 5136。どちらも監査ポリシーと対象の SACL がそろったときだけ記録される',
    blocks: [{ type: 'compare', panels: [
      { title: 'イベント 4662：アクセスの監査', flow: [
        { title: 'ディレクトリのアクセス', icon: 'folder-open' },
        { title: '監査の条件', detail: 'Directory Service Accessの監査（成功）\nと対象のSACL', icon: 'shield-check' },
        { title: 'イベント 4662', detail: '対象とアクセス権を読む\nPropertiesとAccessMaskを含む', icon: 'scroll-text' },
        { title: '調べる側', detail: '主体、時刻、対象を確認\n正規のDC・同期アカウントの一覧と主体を比べる', icon: 'search' }] },
      { title: 'イベント 5136：変更の監査', flow: [
        { title: 'ディレクトリの属性変更', icon: 'pencil' },
        { title: '監査の条件', detail: 'Directory Service Changesの監査\nと対象のSACL', icon: 'shield-check' },
        { title: 'イベント 5136', detail: 'オブジェクトと属性を読む\n旧値の削除と新値の追加が2件に分かれる場合がある', icon: 'scroll-text' },
        { title: '調べる側', detail: '前後の変更と他の記録を見比べ\nOpCorrelationIDで対にして差分を見る', icon: 'search' }] }] }],
    footer: '操作の観測には監査と収集が必要。イベント番号だけで、悪意の有無や変更の影響を判断しない' },

  { id: '62-security-attacks-defense-tier-model-17', title: '検知から封じ込めまでの段階と、それぞれの条件', message: 'ログの発生から封じ込めまでの 6段階は、各段階の条件がそろって初めて対応につながる',
    caption: 'ログの発生から封じ込めまでの6つの段階と、各段階が働くための条件を示す。途中の段階が1つ欠けても、対応にはつながらない。条件は監査ポリシーと SACL から始まり、収集、抽出、調査の材料へ続く。',
    blocks: [{ type: 'steps', numbered: true, steps: [{ title: 'ログの発生', detail: '' }, { title: '収集', detail: '' }, { title: 'ルールの\n実行', detail: '' }, { title: '担当者への\n通知', detail: '' }, { title: '調査', detail: '' }, { title: '封じ込め', detail: '' }] },
      { type: 'grid', groups: [{ title: '段階が働くための条件（1・2 は届くため、3・4 は対象の限定と通知、5・6 は調べる材料）', cols: 3, rowHeight: 150, items: [
        { name: '届くための条件', detail: '監査ポリシー・対象のSACL\nイベントチャネル\n権限・保存容量・購読\n収集状態の管理', icon: 'inbox' },
        { name: '対象の限定と通知の条件', detail: '通常の管理経路の範囲\n例外は主体だけでなく\n対象・開始端末・時刻・\n所有者・期限まで限定', icon: 'filter' },
        { name: '調べる材料', detail: '開始端末・主体・到達先\n使われた権利・変更された設定\n露出した秘密・活動期間\n証拠の保存と収集基盤の保護', icon: 'search' }] }] }],
    footer: '1つの段階が欠けても、対応につながらない。段階ごとに確かめ、最後に一連の流れで検証する', footerStrong: true },

  { id: '62-security-attacks-defense-tier-model-27', title: '侵害の広がりに応じた封じ込めとフォレスト回復の境界', message: 'コントロール プレーンが未侵害なら局所の封じ込めと復旧、コントロール プレーンに及んだらフォレスト全体の信頼再構築が必要になる',
    blocks: [{ type: 'grid', groups: [{ title: '対策の三本柱（どちらの場合にも備える）', cols: 3, rowHeight: 70, items: [{ name: '攻撃経路の削減', detail: '', icon: 'route' }, { name: '多層の監査と独立保存', detail: '', icon: 'layers' }, { name: '信頼できる回復点と訓練', detail: '', icon: 'rotate-ccw' }] }] },
      { type: 'compare', panels: [
        { title: '一般端末・個別サーバーの侵害', flow: [{ title: 'コントロール プレーンは未侵害', detail: 'DC・CA・同期基盤への\n到達が確認できない', icon: 'shield-check', tone: 'ok' }, { title: '局所封じ込めと個別復旧', detail: '端末隔離・露出した資格情報の更新\n横展開先の調査', icon: 'wrench' }] },
        { title: '複製権限・DC・CA・同期基盤への到達', flow: [{ title: '個別の対処では不十分', detail: 'パスワード変更や\nAD Recycle Binだけでは信頼を取り戻せない', icon: 'shield-alert', tone: 'ng' }, { title: 'フォレスト全体の信頼再構築（第66章）', detail: 'OS・ntds.dit・krbtgt（2回）\n証明書・永続ACLを含む', icon: 'rotate-ccw' }] }] }] },

  { id: '62-security-attacks-defense-tier-model-28', title: 'BloodHound の攻撃経路グラフと PingCastle のリスク評価の役割分担',
    caption: 'BloodHound と SharpHound は、所属・ACL・GPO リンク・信頼・ローカル管理者・セッションから攻撃経路グラフを作り、Tier 0 への最短経路と合流点を示す。PingCastle は、ドメインの設定を評価し、スコアと成熟度で優先順位付けと推移の追跡を支える。2つの結果から、経路の切断と Tier モデルの導入（第64章）へ進む。',
    message: 'BloodHound は攻撃経路、PingCastle は設定のリスクを見て、2つの結果から経路の切断と Tier モデルへ進む',
    blocks: [{ type: 'compare', panels: [
      { title: 'BloodHound + SharpHound：攻撃経路を見る', flow: [
        { title: '収集する情報', detail: 'グループ所属・ACL・GPOリンク・信頼\nローカル管理者・アクティブセッション', icon: 'database' },
        { title: '攻撃経路グラフ', detail: '主体と権利のつながりを描く', icon: 'workflow' },
        { title: 'Tier 0 への最短経路', detail: '合流点（チョークポイント）を特定', icon: 'route' }] },
      { title: 'PingCastle：設定とリスクを見る', flow: [
        { title: '評価する対象', detail: 'ドメイン設定・信頼境界\n古いオブジェクト・特権設定・異常', icon: 'clipboard-check' },
        { title: '出力', detail: 'リスクスコア・成熟度レベル（1〜5）\nドメイン地図', icon: 'gauge' },
        { title: '優先順位付け', detail: '定期的な推移の追跡', icon: 'list-ordered' }] }
    ], shared: { ok: true, label: '2つの結果から', title: '経路の切断と Tier モデルの導入', detail: '第64章へ接続', height: 100 } }] },

  { id: '62-security-attacks-defense-tier-model-20', title: 'パスワードスプレーが単一アカウントの検知を避ける仕組み', message: '少数の候補を多数のアカウントへ分散させるので、単一アカウントの連続失敗だけを見る検知では全体像を捉えにくい',
    blocks: [{ type: 'compare', panels: [
      { title: '単一アカウントの連続失敗', flow: [{ title: '攻撃者', icon: 'user-round-x', label: '連続した失敗' }, { title: '1つのアカウント', detail: '失敗が連続する', icon: 'user' }] },
      { title: 'パスワードスプレー', flow: [{ title: '攻撃者', icon: 'user-round-x', label: '少数の候補' }, { title: '多数のアカウント', detail: '失敗が分散する', icon: 'users' }] }] },
      { type: 'grid', groups: [{ title: '記録の場所が分かれる4つの経路', cols: 4, rowHeight: 70, items: [{ name: 'VPN', detail: '', icon: 'network' }, { name: '公開された管理経路', detail: '', icon: 'globe' }, { name: 'クラウドのサインイン', detail: '', icon: 'cloud' }, { name: '内部のKerberos／NTLM', detail: '', icon: S }] }] }],
    footer: '結び付けて見る材料：対象アカウントの広がり・接続元・認証経路・時間帯\n成功へ転じた試行・利用者の普段の活動' },

  { id: '62-security-attacks-defense-tier-model-12', title: 'Protected Users に加えたときの変化', message: '加入すると TGT は 4時間に固定され更新もできず、IP アドレス指定の net use は NTLM のため失敗する',
    blocks: [{ type: 'matrix', labelWidth: 230, rowHeight: 100, columns: [{ title: '加入前（一般ユーザー）' }, { title: 'Protected Users に加入後（同じユーザー）', tone: 'ok' }], rows: [
      { title: 'TGT の有効期間', cells: [{ title: '10時間（更新は7日後まで）', detail: 'ドメインのポリシーの既定' }, { title: '4時間（240分）に固定', detail: '更新もできない', tone: 'ok' }] },
      { title: 'IP アドレス指定の\nnet use', cells: [{ title: 'NTLM で接続が成功する', detail: '一覧に OK と出る' }, { title: 'System error 1327 で失敗する', detail: '続く一覧は空になる', tone: 'ng' }] },
      { title: 'NTLM になる理由と\nDC の記録', cells: [{ title: 'IP アドレスで指定した接続', detail: '既定でKerberosが試されず\nNTLMになる' }, { title: 'DC のログ', detail: 'ID 100：NTLMの認証が失敗\nError Code 0xC000006E\nログは既定で無効', tone: 'ng' }] }] }],
    footer: '緑は加入後の状態、赤は失敗を表す' },

  { id: '62-security-attacks-defense-tier-model-07', title: 'Kerberoasting と AS-REP roasting の流れ', message: 'どちらも暗号化された部分を持ち帰り、オフラインで秘密を推測する。違いは使う応答だけ',
    blocks: [{ type: 'lanes', lanes: [{ id: 'k', title: 'KDC（DC）', icon: S }, { id: 'q', title: 'チケットを要求する側', icon: 'user' }, { id: 'o', title: 'オフラインの推測', icon: 'lock-open' }],
      steps: [
        { id: 'kdca', lane: 'k', row: 0, title: 'Kerberoasting：\nサービスチケットを返す', detail: '暗号化された部分を含む' }, { id: 'reqa', lane: 'q', row: 0, title: 'SPN を指定して要求する', detail: '（正規の認証処理）' }, { id: 'offa', lane: 'o', row: 0, title: 'サービスアカウントの秘密', detail: '暗号化された部分から推測する' },
        { id: 'kdcb', lane: 'k', row: 1, title: 'AS-REP roasting：\n応答を返す', detail: '暗号化された部分を含む' }, { id: 'reqb', lane: 'q', row: 1, title: '応答を要求する', detail: '事前認証を要求しない\nアカウントの応答' }, { id: 'offb', lane: 'o', row: 1, title: 'アカウントの秘密', detail: '応答の暗号化された部分から推測する' }],
      links: [{ from: 'reqa', to: 'kdca', label: 'TGS-REQ', n: '1', dy: -14 }, { from: 'kdca', to: 'reqa', label: 'TGS-REP', n: '2', dy: 14 }, { from: 'reqa', to: 'offa', label: '暗号化部分', n: '3', dash: true },
        { from: 'reqb', to: 'kdcb', label: 'AS-REQ', n: '1', dy: -14 }, { from: 'kdcb', to: 'reqb', label: 'AS-REP', n: '2', dy: 14 }, { from: 'reqb', to: 'offb', label: '暗号化部分', n: '3', dash: true }] }],
    footer: 'AES への移行でも、オフラインの推測という性質は消えない', footerStrong: true },

  { id: '62-security-attacks-defense-tier-model-19', title: 'KDC の RC4 関連の変更の段階', message: 'KB5073381 は監査、既定の強制、戻し設定の廃止の順に進み、中心は未設定アカウントの既定を AES-SHA1 にすること',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '更新プログラムが定める段階（KB5073381）', steps: [{ title: '2026年1月13日から', detail: '監査' }, { title: '2026年4月14日から', detail: '既定の強制段階' }, { title: '2026年7月以降', detail: '更新で戻し設定を廃止' }] },
      { type: 'grid', groups: [{ cols: 3, rowHeight: 140, items: [
        { name: '変更の中心', detail: 'msDS-SupportedEncryptionTypes が\n設定されていないアカウントについて、\nKDCが既定でAES-SHA1（0x18）を想定する', icon: 'settings' },
        { name: '更新の適用で有効になる', detail: '日付が過ぎても、\n未更新のDCの動作は変わらない', icon: 'download' },
        { name: 'RC4の利用がすべて止まるのではない', detail: '明示的なRC4の設定があるサービスは、\n別に評価する', icon: 'triangle-alert' }] }] }] },

  { id: '62-security-attacks-defense-tier-model-21', title: '4769の暗号の欄を決める申告・設定・鍵', message: 'チケット本体の暗号はサービスの設定と鍵で決まり、クライアントの申告が効くのはセッション鍵の暗号だけ',
    blocks: [
      { type: 'topology', gap: 110, groups: [
        { id: 'in', title: 'KDC が参照する入力', icon: 'list-checks', nodes: [
          { id: 'sv', title: 'サービスの設定と鍵', detail: '暗号属性（未設定なら既定）\nと Available Keys', icon: 'server-cog' },
          { id: 'cl', title: 'クライアントの申告', detail: 'Advertized Etypes\nAES256・AES128・RC4', icon: 'send' }] },
        { id: 'sel', title: 'KDC が別々に選ぶ 2つの欄', icon: 'git-branch', nodes: [
          { id: 'tk', title: 'Ticket Encryption\nType', detail: 'チケット本体の暗号\nサービスの設定・鍵で選ぶ\n（申告は使わない）', icon: 'ticket' },
          { id: 'sk', title: 'Session Encryption\nType', detail: 'セッション鍵の暗号\n申告とサービス設定の\n共通部分から選ぶ', icon: 'key-round' }] }
      ], links: [{ from: 'sv', to: 'tk', label: '決定' }, { from: 'sv', to: 'sk' }, { from: 'cl', to: 'sk', label: '共通部分', dy: 16 }] },
      { type: 'matrix', labelWidth: 190, columns: [
        { title: 'srv01$ 宛て（設定 0x1C：RC4・AES）', icon: 'circle-check', tone: 'ok' },
        { title: 'svc-rc4 宛て（設定 0x4：RC4 だけ）', icon: 'triangle-alert', tone: 'ng' }
      ], rows: [
        { title: 'Available Keys', cells: ['RC4 も並ぶが鍵を持つだけ', 'RC4 と AES128〜AES256 を保持'] },
        { title: 'Ticket の暗号', cells: [{ title: '0x12（AES256）', detail: '設定の最上位の AES を選ぶ', tone: 'ok' }, { title: '0x17（RC4）', detail: '設定が 0x4 のため RC4 になる', tone: 'ng' }] },
        { title: 'Session の暗号', cells: ['0x12（AES256）', '0x17（0x24 なら AES-SK で 0x12）'] }
      ] }
    ],
    footer: 'Available Keys に RC4 が並ぶのは鍵を持つことを示すだけで、その要求で使われた暗号ではない' },

  { id: '62-security-attacks-defense-tier-model-13', title: 'Golden Ticket と Silver Ticket が狙う鍵', message: 'TGT は krbtgt の鍵、サービスチケットはサービスの鍵で検証され、握った鍵のチケットを偽装できる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'kd', title: 'KDC（DC）', icon: S }, { id: 'cl', title: 'クライアント', icon: 'monitor' }, { id: 'sv', title: 'サービス', icon: 'server-cog' }],
      steps: [{ id: 'c0', lane: 'cl', row: 0, title: 'TGT を提示', detail: 'サービスチケットを\n得るために提示する' }, { id: 'k0', lane: 'kd', row: 0, title: 'TGT を検証', detail: 'krbtgtの鍵を使う\nこの鍵を握ると\nTGTを偽装できる' }, { id: 'c1', lane: 'cl', row: 1, title: 'チケットを提示', detail: 'サービスへ接続する' }, { id: 's1', lane: 'sv', row: 1, title: 'チケットを検証', detail: 'サービスの鍵を使う\nこの鍵を握ると\nチケットを偽装できる' }, { id: 'k1', lane: 'kd', row: 1, title: 'DC のログ', detail: 'サービスの鍵で作られた\nチケットの利用は\n現れないことがある', tone: 'ng' }],
      links: [{ from: 'c0', to: 'k0', label: 'TGTを提示', n: '1' }, { from: 'c1', to: 's1', label: 'チケットを提示', n: '2' }, { from: 'c0', to: 'c1' }] }],
    footer: 'サービスは PAC のサービス署名を自分で検証する。DC での PAC の検証は条件付きで、サービスアクセスのたびに問い合わせるとは限らない' },

  { id: '62-security-attacks-defense-tier-model-14', title: 'krbtgt のパスワードを2回リセットする手順', message: '1回目のリセットの後に 10時間待ち、2回目で古いパスワードが履歴から消えて旧鍵の TGT が無効になる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '1回目のリセット', detail: 'krbtgtのパスワードが新しくなる\n履歴には古いパスワードが残る' }, { title: '10時間待つ', detail: 'ユーザー チケット・サービス チケットの\n最長有効期間の既定値' }, { title: '2回目のリセット', detail: '古いパスワードが\n履歴から消える' }] },
      { type: 'grid', groups: [{ title: 'リセットで起きること', cols: 3, rowHeight: 120, items: [
        { name: '旧鍵（2世代前）のTGT', detail: '2回目のリセット後は無効\n（連続2回なら既存も即失効）', icon: 'ticket-x' },
        { name: '確立済みのセッション', detail: 'サービス チケットで確立した\nセッションは再認証まで続く', icon: 'plug' },
        { name: 'NTLMの接続', detail: '影響しない', icon: 'network' }] }] }],
    footer: 'RODC の専用 krbtgt（krbtgt_番号）はこの手順の対象外。書き込み可能 DC の krbtgt とは別に計画し、削除しない' },

  { id: '62-security-attacks-defense-tier-model-08', title: 'NTLM リレーで認証交換が中継される流れ', message: 'クライアントの認証交換が攻撃者を経由して別の受信サービスへ渡り、結び付きを確かめなければ成立する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'cl', title: 'クライアント', icon: 'monitor' }, { id: 'rl', title: '中継する側（攻撃者）', icon: 'user-round-x' }, { id: 'sv', title: '受信サービス', icon: 'server-cog' }],
      steps: [{ id: 'c0', lane: 'cl', row: 0, title: '認証が発生する', detail: '誘発された接続や\n正規の機能の呼出し' }, { id: 'r0', lane: 'rl', row: 0, title: '交換を受け取る', detail: 'クライアントの\n認証交換を受ける' }, { id: 'r1', lane: 'rl', row: 1, title: '別の受信先へ渡す', detail: '受け取った交換を\n中継する' }, { id: 's1', lane: 'sv', row: 1, title: '交換を受け取る', detail: '結び付きを確かめないと\n認証が成立する', tone: 'ng' }, { id: 's2', lane: 'sv', row: 2, title: '結び付きを確かめる', detail: '署名・CBT・EPAなど\n受信サービスごと', tone: 'ok' }],
      links: [{ from: 'c0', to: 'r0', label: '認証交換', n: '1' }, { from: 'r0', to: 'r1' }, { from: 'r1', to: 's1', label: '中継', n: '2' }, { from: 's1', to: 's2' }] }] },

  { id: '62-security-attacks-defense-tier-model-29', title: '強制認証から AD CS Web 登録（ESC8）を経由してコントロール プレーンに至る経路と遮断点', message: '強制認証で DC が発信した NTLM 認証が Web 登録へ中継されると、DC 名義の証明書から DCSync に至る',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: 'ESC8の攻撃経路', steps: [
      { title: '強制認証の呼び出し', detail: 'EFSRPC・Print Spooler' }, { title: 'DC が NTLM 認証を発信', detail: 'SYSTEM名義' }, { title: 'HTTP の Web 登録へ中継', detail: '/certsrv・CES（保護なし）' }, { title: '証明書の発行', detail: 'DCコンピューター名義' }, { title: 'PKINIT で TGT を取得', detail: 'DCSyncへ到達' }] },
      { type: 'grid', groups: [{ title: '遮断点', cols: 3, rowHeight: 110, tone: 'ok', items: [
        { name: '発信側（手順1〜2）', detail: 'Print Spoolerの無効化', icon: 'printer' },
        { name: '受信側（手順3）', detail: 'Require SSL＋\nEPA Required（必須）', icon: 'shield-check' },
        { name: 'プロトコル（手順2〜3）', detail: 'NTLM認証の制限・無効化', icon: 'ban' }] }] }] },

  { id: '62-security-attacks-defense-tier-model-30', title: '特権グループ外の変更権限の連鎖と AdminSDHolder による ACL 上書き', message: '特権グループ外でも変更権限が連鎖すればコントロール プレーンに届き、AdminSDHolder の過剰な ACE は SDProp が再付与する',
    blocks: [{ type: 'compare', panels: [
      { title: '特権グループ外からの昇格連鎖', flow: [
        { title: '一般アカウント', detail: '特権グループのメンバーではない', icon: 'user' },
        { title: '変更権限', detail: 'WriteDacl・WriteOwner・パスワードリセット\nGPO編集 / OU移動', icon: 'user-cog' },
        { title: '対象の制御', detail: '対象オブジェクト・適用先ホストを制御', icon: 'crosshair' },
        { title: 'コントロール プレーン（Tier 0）へ到達', icon: S, tone: 'ng' }] },
      { title: '保護対象アカウントと SDProp', flow: [
        { title: 'AdminSDHolder', detail: 'テンプレートのACL', icon: 'file-lock' },
        { title: 'PDC エミュレーターの SDProp', detail: '既定60分ごとに実行', icon: 'clock' },
        { title: '個別 ACL を上書き', detail: 'テンプレート側に過剰なACEがあると再付与される', icon: 'shield-alert', tone: 'ng' }] }] }] },

  { id: '62-security-attacks-defense-tier-model-15', title: 'Kerberos 委任の3つの方式と設定の場所', message: '無制約委任は TGT が渡り、制約付き委任は委任元に委任先を列挙し、RBCD は委任先の属性に代理を許す主体を書く',
    blocks: [{ type: 'compare', panels: [
      { title: '無制約委任', flow: [{ title: '利用者', detail: 'サービスへアクセスする', icon: 'user', label: 'TGTが渡る' }, { title: 'サービス', detail: '利用者のTGTを受け取る', icon: 'server-cog' }] },
      { title: '制約付き委任', flow: [{ title: '委任元のアカウント', detail: '委任先のサービスを列挙する', icon: 'user-cog', label: '列挙する' }, { title: '委任先のサービス', detail: '列挙されたサービス', icon: 'server-cog' }] },
      { title: 'RBCD', flow: [{ title: '委任先（リソース）', detail: 'msDS-AllowedToAct\nOnBehalfOfOtherIdentity', icon: 'server-cog', label: '代理を許す' }, { title: '代理を許される主体', detail: '委任先の属性に書かれる', icon: 'user-cog' }] }] }],
    footer: '安全性は、委任先の範囲、資格情報の扱い、設定を変更できる主体に依存する' },

  { id: '62-security-attacks-defense-tier-model-09', title: 'DCSync が複製の API で秘密を取得する流れ', message: '複製の権限を持つ主体が複製の API で DC に要求し、秘密を含み得る情報を受け取る。DC は条件がそろえば 4662 を記録する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'rq', title: '複製を要求する側', icon: 'user-round-x' }, { id: 'dc', title: 'DC', icon: S }, { id: 'iv', title: '調べる側', icon: 'search' }],
      steps: [{ id: 'q0', lane: 'rq', row: 0, title: '複製を要求する', detail: '複製のAPIと\n必要な権限を使う' }, { id: 'd0', lane: 'dc', row: 0, title: '権限を確かめる', detail: '複製の拡張権限が\nあるかを見る' }, { id: 'd1', lane: 'dc', row: 1, title: '複製データを返す', detail: 'アカウントの秘密を\n含み得る' }, { id: 'q1', lane: 'rq', row: 1, title: '秘密を取得する', detail: 'DCのファイルのコピーも\n対話型ログオンも不要', tone: 'ng' }, { id: 'd2', lane: 'dc', row: 2, title: '4662を記録する', detail: '監査（成功）と一致する\nSACLがあるときだけ' }, { id: 'v2', lane: 'iv', row: 2, title: '主体を比べる', detail: 'Subjectと正規のDC・\n同期アカウントの一覧' }],
      links: [{ from: 'q0', to: 'd0', label: '複製の要求', n: '1' }, { from: 'd0', to: 'd1' }, { from: 'd1', to: 'q1', label: '複製データ', n: '2' }, { from: 'd1', to: 'd2' }, { from: 'd2', to: 'v2', label: '記録を読む', n: '3' }] }] },

  { id: '62-security-attacks-defense-tier-model-16', title: '証明書の発行と認証は別の条件で決まる', message: '証明書は CA が発行し DC が認証に使う。発行の条件と認証の条件は別で、条件を変更できる主体も経路に入る',
    blocks: [{ type: 'topology', groups: [
      { id: 'iss', title: '発行の条件', icon: 'badge-check', nodes: [
        { id: 'rq', title: '要求者', detail: '', icon: 'user' },
        { id: 'ca', title: 'CA', detail: '', icon: 'badge-check' },
        { id: 'ci', title: '発行の条件', detail: '信頼されるCA・認証に使える用途\n要求者が指定できる情報・必要な承認・署名\nRead・Enroll などの権利\n変更できる主体も経路になる\n（テンプレートのOwner・ACLの変更者\nCAの管理権を持つ者）', icon: 'list-checks' }] },
      { id: 'aut', title: '認証の条件', icon: 'shield-check', nodes: [
        { id: 'cert', title: '証明書', detail: '', icon: 'file-badge' },
        { id: 'dc', title: 'DC', detail: '', icon: S },
        { id: 'ai', title: '認証の条件（強いマッピング）', detail: 'SID拡張などの強い方法でアカウントに\n対応付けられるか。付けられなければ拒否\n別の保護が必要になる場合：\n証明書と秘密鍵が盗まれたとき\nCAを制御されて有効な証明書を発行されたとき', icon: 'list-checks' }] }
    ], links: [{ from: 'rq', to: 'ca', label: '要求' }, { from: 'ca', to: 'cert' }, { from: 'cert', to: 'dc', label: '提示' }, { from: 'ca', to: 'ci', dash: true }, { from: 'dc', to: 'ai', dash: true }] }] },

  { id: '62-security-attacks-defense-tier-model-22', title: '強いマッピングが保護する処理と保護の外', message: '強いマッピングは DC が証明書をアカウントへ対応付ける処理を守り、CA の制御と秘密鍵の窃取はその外にある',
    blocks: [{ type: 'topology', groups: [
      { id: 'out', title: '対応付けの外にある2つの場合', icon: 'triangle-alert', nodes: [{ id: 'w1', title: 'CA の制御', detail: '有効な資格情報を\n発行される', icon: 'badge-alert', tone: 'ng' }, { id: 'w2', title: '秘密鍵の窃取', detail: '正しく対応付く\n証明書が使われる', icon: 'key-round', tone: 'ng' }] },
      { id: 'iss', title: '証明書の発行と保持', icon: 'badge-check', nodes: [{ id: 'ca', title: '認証用 CA', detail: '証明書を発行する', icon: 'badge-check' }, { id: 'ep', title: '証明書と秘密鍵', detail: '利用者の端末が持つ', icon: 'monitor' }] },
      { id: 'prot', title: '強いマッピングが保護する処理', icon: 'shield-check', nodes: [{ id: 'dc', title: 'DC が対応付ける', detail: '提示された証明書を\nアカウントへ結び付ける', icon: S }, { id: 'res', title: 'Full Enforcement で拒否', detail: 'SID拡張などの強い方法で\n対応付けられない証明書', icon: 'ban', tone: 'ok' }, { id: 'cond', title: '使えるかを決める組合せ', detail: 'DCの更新・証明書の情報・\nマッピング', icon: 'layers' }] }
    ], links: [{ from: 'ca', to: 'ep', label: '発行' }, { from: 'ep', to: 'dc', label: '提示' }, { from: 'dc', to: 'res' }, { from: 'res', to: 'cond', dash: true }, { from: 'ca', to: 'w1', dash: true }, { from: 'ep', to: 'w2', dash: true }] }],
    footer: '対応付けの外にある2つの場合は、どちらも別の保護が必要になる', footerStrong: true },

  { id: '62-security-attacks-defense-tier-model-23', title: 'dMSA の移行元リンクの修正前と修正後', message: '修正前は任意のアカウントを移行元に指定して権限を引き継げたが、修正後は KDC が逆向きのリンクも確かめる',
    blocks: [{ type: 'compare', panels: [
      { title: '修正前', flow: [{ title: '攻撃者の権限', detail: 'どこかのOUにdMSAを作る権限だけ', icon: 'user-round-x' }, { title: '移行元を指定', detail: '作ったdMSAの移行元に任意のアカウント', icon: 'link' }, { title: '移行元の権限を引き継ぐ', detail: 'ドメイン管理者の権限を得うる', icon: 'shield-alert', tone: 'ng' }] },
      { title: '修正後（2025年8月の更新）', flow: [{ title: '攻撃者の権限', detail: 'どこかのOUにdMSAを作る権限だけ', icon: 'user-round-x' }, { title: '移行元を指定', detail: '作ったdMSAの移行元に任意のアカウント', icon: 'link' }, { title: 'KDC が逆向きのリンクを確かめる', detail: '移行元の側からdMSAへのリンク', icon: 'shield-check', tone: 'ok' }] }] }],
    footer: '防御：DC の更新、dMSA を作れる OU の委任の限定、5137と5136の記録を組み合わせる' },

  { id: '62-security-attacks-defense-tier-model-24', title: 'オンプレミスとクラウドをつなぐ経路と、回復の2つの半分', message: '同期・フェデレーションなどが両者をつなぐと侵害が拡張し得て、オンプレミスのパスワード変更ではクラウドの材料を撤回できない',
    blocks: [{ type: 'topology', groups: [
      { id: 'onp', title: 'オンプレミス', icon: 'building-2', nodes: [{ id: 'da', title: 'Domain Admin', detail: 'ADのコントロール プレーン', icon: 'crown' }, { id: 'rl', title: 'オンプレミスの\nパスワード変更', detail: '', icon: 'key-round' }] },
      { id: 'mid', title: 'つなぐ経路', icon: 'link', nodes: [{ id: 'link', title: 'つなぐ経路', detail: '同期・フェデレーション\n管理製品\n共用された資格情報\n広いクラウドロール', icon: 'link' }] },
      { id: 'cld', title: 'クラウド', icon: 'cloud', nodes: [{ id: 'ga', title: 'Global Administrator', detail: 'クラウドのコントロール プレーン', icon: 'crown' }, { id: 'rr', title: '撤回の対象', detail: 'クラウドのセッション\n追加された資格情報\nアプリケーションの権利\n変更されたフェデレーション', icon: 'undo-2' }] }
    ], links: [{ from: 'da', to: 'link' }, { from: 'link', to: 'ga' }, { from: 'rl', to: 'rr', label: '撤回できるとは限らない', dash: true }] }],
    footer: 'Domain Admin であることは Global Administrator であることを意味しない', footerStrong: true },

  // 第4部 4.9〜4.15：試作（pilot61/figs/61-attackflow.mjs）の 6 点を STAGES.md の段番号と文言で配置
  { id: '62-security-attacks-defense-tier-model-32', title: '列挙とパスワード スプレーの流れと検知の余地',
    message: '列挙と失敗した認証は DC と MDI に記録が残り、当たった後のサインインは失敗の直後の成功として突き合わせる',
    blocks: [{ type: 'attackflow', labelWidth: 170, flowLabel: '段ごとの、記録が残る場所と防ぐ設定',
      stages: [
        { tag: 'TA0007 探索・T1087.002', title: 'アカウントと属性を\n列挙する', detail: 'LDAP・ADWS・SAMR で\nユーザー、グループ、SPN を照会' },
        { tag: 'TA0006・T1110.003', title: '少数のパスワードを\n多数のアカウントに試す', detail: 'ロックアウトのしきい値に\n届かない回数と間隔で試す' },
        { title: '当たったアカウントで\nサインインする', detail: 'そのアカウントとして\n次の探索や横展開へ進む' }],
      rows: [
        { title: '行われる場所', icon: 'map-pin', cells: ['メンバー端末 → DC', 'メンバー端末 → DC\n（NTLM は接続先のサーバーにも）', 'メンバー端末 → DC・サーバー'] },
        { title: 'DC のイベント', icon: 'scroll-text', cells: [
          { tone: 'ok', title: '4662（SACL を設定した対象）', detail: 'LDAP の検索の 1644 は\n診断ログを一時的に上げたときだけ' },
          { tone: 'ok', title: '4771・4776・4625', detail: '事前認証の失敗・NTLM の検証\n4625 は接続先のサーバー' },
          { tone: 'ok', title: '4768・4769・4624', detail: '失敗の直後に同じ接続元から\n成功した認証（4624 は接続先）' }] },
        { title: 'MDI のアラート', icon: 'shield-alert', cells: [
          { tone: 'ok', title: 'Possible SPN enumeration\nvia LDAP・via ADWS', detail: 'Suspected account enumeration\n(Kerberos, NTLM, AD FS)' },
          { tone: 'ok', title: 'Suspected password spray\nattack (Kerberos, NTLM)', detail: 'Suspected password spray attack on\nLightweight Directory Access Protocol\n(LDAP) authentication' },
          { title: '調査で突き合わせる', detail: 'IdentityLogonEvents で\n失敗から成功への変化を見る' }] },
        { title: '端末の記録\n（MDE）', icon: 'monitor-cog', cells: [
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: 'LDAP を照会したプロセスと\nDC への接続' },
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: '認証を試したプロセスと\n接続先の広がり' },
          { tone: 'ok', title: 'DeviceLogonEvents', detail: '接続先の端末のログオン成功\n（LogonType・RemoteIP）' }] },
        { title: '防ぐ設定', icon: 'shield-check', cells: [
          '不要な SPN と失効した\nアカウントを整理する',
          '弱いパスワードの抑止\n不要な外部認証経路の除去\n対応する経路の MFA',
          '端末とネットワークの保護\nサインインできる端末の制限'] }] }],
    footer: '前提：攻撃者はドメインの一般ユーザーの権限を持っている。1 の照会と 2 の失敗は正規の動作と同じ形をとるため、\n接続元、対象アカウントの広がり、成功への変化を重ねて判断する。端末の側（MDE）の記録は、展開した端末だけに残る' },

  { id: '62-security-attacks-defense-tier-model-34', title: 'Kerberoasting の流れと検知の余地',
    message: 'SPN の列挙とチケットの要求は DC に記録が残り、チケットの解読は攻撃者の端末の中なので記録が残らない',
    blocks: [{ type: 'attackflow', labelWidth: 170, flowLabel: '段ごとの、記録が残る場所と防ぐ設定',
      stages: [
        { tag: 'TA0007 探索・T1087.002', title: 'SPN を持つ\nアカウントを探す', detail: 'LDAP や ADWS で\nservicePrincipalName を検索' },
        { tag: 'TA0006・T1558.003', title: 'サービス チケットを\n要求する', detail: 'RC4 のチケットが出る\nアカウントを選んで要求する' },
        { title: 'チケットを\nオフラインで解読する', detail: '攻撃者の端末の中で\nパスワードを総当たりする' },
        { tag: 'TA0008 横展開', title: '解読したパスワードで\nサインインする', detail: 'サービス アカウントとして\nほかのサーバーへ入る' }],
      rows: [
        { title: '行われる場所', icon: 'map-pin', cells: ['メンバー端末 → DC', 'メンバー端末 → DC', '攻撃者の端末の中だけ', 'メンバー端末 → サーバー'] },
        { title: 'DC のイベント', icon: 'scroll-text', cells: [
          { title: '1644（LDAP の検索）', detail: '診断ログを一時的に\n上げたとき' },
          { tone: 'ok', title: '4769', detail: '短時間に多数のサービスを要求\nRC4（0x17）でも AES でも\n接続先の 4624 が続かない' },
          null,
          { tone: 'ok', title: '4768・4769・4624', detail: 'サービス アカウントの\n普段と違う端末からの要求\n（4624 は接続先）' }] },
        { title: 'MDI のアラート', icon: 'shield-alert', cells: [
          { tone: 'ok', title: 'Possible SPN enumeration\nvia LDAP・via ADWS' },
          { tone: 'ok', title: 'Possible Kerberoasting\nattack', detail: '… following a suspicious\nLDAP query\n… using a stealthy LDAP search' },
          null,
          { title: '調査で突き合わせる', detail: 'IdentityLogonEvents で\n端末とアカウントを見る' }] },
        { title: '端末の記録\n（MDE）', icon: 'monitor-cog', cells: [
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: 'LDAP を照会したプロセスと\nDC への接続' },
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: 'DC の Kerberos（88）へ\n接続したプロセス' },
          '攻撃者の端末は\nMDE の対象外のことが多い',
          { tone: 'ok', title: 'DeviceLogonEvents', detail: '接続先の端末のログオン成功\n（LogonType・RemoteIP）' }] },
        { title: '防ぐ設定', icon: 'shield-check', cells: [
          '不要な SPN を外す\n（SPN の棚卸し）',
          'AES だけにする（0x18）\nKB5073381 を DC に適用',
          'gMSA にする\n長いランダムなパスワード',
          '権限を最小にする\nサインインできる端末を\n認証ポリシーとサイロで限定'] }] }],
    footer: '前提：攻撃者はドメインの一般ユーザーの権限を持っている。3 は DC の外で行われるので、検知できるのは 1・2・4 の段。\nMDE の記録は、展開した端末だけに残る' },

  { id: '62-security-attacks-defense-tier-model-35', title: 'RBCD の書き換えの流れと検知の余地',
    message: '主体の作成、委任の属性の書き換え、代理の要求、接続の4つの段すべてに記録が残る',
    blocks: [{ type: 'attackflow', labelWidth: 170, flowLabel: '段ごとの、記録が残る場所と防ぐ設定',
      stages: [
        { title: '代理を許す主体を\n用意する', detail: 'コンピューター アカウントを\n作るか、SPN を持つ主体を使う' },
        { tag: 'TA0004・T1098', title: '対象の委任の属性を\n書き換える', detail: '用意した主体を\n対象の属性に書く' },
        { tag: 'TA0004・T1558', title: '管理者の名義で\nサービス チケットを得る', detail: '用意した主体で\n代理の要求を出す' },
        { tag: 'TA0008・T1550.003', title: '対象へ管理者として\n接続する', detail: '得たチケットで\n対象のコンピューターへ入る' }],
      rows: [
        { title: '行われる場所', icon: 'map-pin', cells: ['メンバー端末 → DC', 'メンバー端末 → DC', 'メンバー端末 → DC', 'メンバー端末 → 対象'] },
        { title: 'DC のイベント', icon: 'scroll-text', cells: [
          { tone: 'ok', title: '4741', detail: 'コンピューター\nアカウントの作成' },
          { tone: 'ok', title: '5136', detail: 'msDS-AllowedToActOn\nBehalfOfOtherIdentity\n対象の SACL が必要' },
          { tone: 'ok', title: '4769', detail: 'Transited Services に\n値が入る' },
          { tone: 'ok', title: '4624（対象の\nコンピューター）', detail: 'Kerberos・LogonType 3\n管理者がふだん使わない IP' }] },
        { title: 'MDI のアラート', icon: 'shield-alert', cells: [
          { tone: 'ok', title: 'Suspicious addition of\ndevice on-premises' },
          { tone: 'ok', title: 'Suspicious resource-\nbased constrained\ndelegation (RBCD)\nattribute change', detail: 'classic 形式の 2423' },
          { tone: 'ok', title: 'Suspicious resource-\nbased constrained\ndelegation (RBCD)\nauthentication' },
          null] },
        { title: '端末の記録\n（MDE）', icon: 'monitor-cog', cells: [
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: 'DC へ LDAP で接続した\nプロセス' },
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: 'DC へ属性を書き込んだ\nプロセス' },
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: 'DC の Kerberos（88）へ\n接続したプロセス' },
          { tone: 'ok', title: 'DeviceLogonEvents', detail: '対象の端末のログオン成功\n（LogonType・RemoteIP）' }] },
        { title: '防ぐ設定', icon: 'shield-check', cells: [
          'ms-DS-MachineAccountQuota\nを 0 にする\n作成を委任した担当に限る',
          '書き込み権と ACL の\n変更権を持つ主体を\n棚卸しする',
          '管理者を\nProtected Users に入れ\n代理の対象から外す',
          '管理者が使う端末と\n接続先を階層で分ける'] }] }],
    footer: '前提：対象に書き込める主体を得ている（3.4.1節の段2・3 のグループや ACL の変更、または NTLM リレーで LDAP へ書き込む）。\n前提を得た記録（3.4.1節の段2 の 4728・4732・4756、段3 の 5136）も、同じ経路の前の段として突き合わせる' },

  { id: '62-security-attacks-defense-tier-model-36', title: '強制認証から NTLM リレーへの流れと検知の余地',
    message: '強制認証に使える RPC の探索と認証の受け取りは記録が残りにくく、リレーで中継した認証と被害側の名義の操作は受信側に記録が残る',
    blocks: [{ type: 'attackflow', labelWidth: 170, flowLabel: '3.3.1節 強制認証：段ごとの、記録が残る場所と防ぐ設定',
      stages: [
        { tag: 'TA0006・T1187', title: '呼び出せる RPC を\n探す', detail: 'Print Spooler や\nEFSRPC が動くか調べる' },
        { tag: 'TA0006・T1187', title: '発信認証を\n起こさせる', detail: '攻撃者のホストを指す\nUNC パスや IP アドレスを渡す' },
        { tag: 'TA0006・T1187', title: 'DC の認証を\n受け取って次へ渡す', detail: '中継（下の段）か\n制約なし委任のホストへ回す' }],
      rows: [
        { title: '行われる場所', icon: 'map-pin', cells: ['メンバー端末 → DC', 'メンバー端末 → DC', 'DC → 攻撃者のホスト'] },
        { title: 'DC のイベント', icon: 'scroll-text', cells: [
          null,
          '呼び出しを直接示す\nイベントは乏しい',
          { tone: 'ok', title: 'NTLM の Operational ログ（8001）', detail: '発信する NTLM を監査したとき\nDC から想定外の宛先' }] },
        { title: 'MDI のアラート', icon: 'shield-alert', cells: [
          null,
          { tone: 'ok', title: 'Suspected PetitPotam\ncoercion attack', detail: '強制認証のアラート\nClassic の 2426 は\nSuspected DFSCoerce attack' },
          null] },
        { title: '端末の記録\n（MDE）', icon: 'monitor-cog', cells: [
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: 'DC の RPC へ接続した\nプロセス' },
          { tone: 'ok', title: 'DeviceProcessEvents', detail: '呼び出しを行ったプロセスと\nDC への RPC の接続' },
          { tone: 'ok', title: 'DeviceNetworkEvents（DC）', detail: 'DC に MDE があるとき\n攻撃者のホストへの発信' }] },
        { title: '防ぐ設定', icon: 'shield-check', cells: [
          'DC の Print Spooler\nを GPO で無効にする',
          '到達できる RPC を\n減らす',
          '送信 NTLM を監査し許す相手を限る\n制約なし委任をなくす'] }],
      gapAfter: 44 },
    { type: 'attackflow', labelWidth: 170, flowLabel: '3.3.2節 NTLM リレー：段ごとの、記録が残る場所と防ぐ設定',
      stages: [
        { tag: 'TA0006・T1557.001', title: '被害側の NTLM\n認証を引き出す', detail: '強制認証（上の段の 1〜3）や\n名前解決への偽の応答で' },
        { tag: 'TA0006・T1557.001', title: '受信サービスへ\n中継して認証を通す', detail: 'SMB・LDAP・HTTP へ\nそのまま転送する' },
        { title: '被害側の名義で\n操作する', detail: '属性の書き換え\n証明書の要求' }],
      rows: [
        { title: '行われる場所', icon: 'map-pin', cells: ['被害側 → 攻撃者のホスト\n（LAN の中）', '攻撃者のホスト →\n受信サーバー', '攻撃者のホスト → DC・CA'] },
        { title: 'DC のイベント', icon: 'scroll-text', cells: [
          null,
          { tone: 'ok', title: '4624・4776・8004', detail: '受信サーバーの 4624（NTLM・LogonType 3）\nDC の 4776・8004（DC が検証した NTLM）' },
          { tone: 'ok', title: '5136・4886・4887', detail: '属性の変更は 5136\n証明書は CA の 4886・4887' }] },
        { title: 'MDI のアラート', icon: 'shield-alert', cells: [
          '強制認証を使ったときは\n上の段 2 のアラート',
          { tone: 'ok', title: 'Suspicious NTLM\nauthentication' },
          { tone: 'ok', title: 'RBCD・Shadow\nCredentials・ESC8', detail: '書き込みや発行の\nそれぞれのアラート' }] },
        { title: '端末の記録\n（MDE）', icon: 'monitor-cog', cells: [
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: '被害側から攻撃者のホストへの\n発信' },
          { tone: 'ok', title: 'DeviceLogonEvents', detail: '受信サーバーの NTLM の\nログオン成功（RemoteIP）' },
          '攻撃者のホストは\nMDE の対象外のことが多い'] },
        { title: '防ぐ設定', icon: 'shield-check', cells: [
          '強制認証に使える RPC を減らす\nLLMNR・NetBIOS 名前解決を止める',
          'SMB 署名、LDAP 署名と CBT\nEPA の Required、NTLM の制限',
          'コンピューター アカウントが\n変更できる範囲を限る'] }] }],
    footer: '段の番号は、上の段が 3.3.1節、下の段が 3.3.2節の表と同じ。強制認証を使う場合、リレーの段1 は強制認証の段1〜3 に当たる。\n強制認証の段3 の受け取りは攻撃者のホストで行われ、そこには記録が残らない' },

  { id: '62-security-attacks-defense-tier-model-37', title: 'Shadow Credentials の流れと検知の余地',
    message: '鍵の書き込みは 5136 と MDI に記録が残り、足した鍵での認証は正規の鍵の認証と同じ 4768 になる',
    blocks: [{ type: 'attackflow', labelWidth: 170, flowLabel: '段ごとの、記録が残る場所と防ぐ設定',
      stages: [
        { title: '鍵を書き込める\n対象を探す', detail: 'msDS-KeyCredentialLink\nに書き込める権利を探す' },
        { tag: 'T1098', title: '対象に鍵を足す', detail: '自分で作った鍵を\n対象の属性に書く' },
        { title: '足した鍵で\n認証する', detail: 'PKINIT で\n対象の TGT を得る' },
        { tag: 'TA0003 永続化', title: '鍵を残して\n再び入る', detail: '鍵を消さずに置き\n後から同じ鍵で認証する' }],
      rows: [
        { title: '行われる場所', icon: 'map-pin', cells: ['メンバー端末 → DC', 'メンバー端末 → DC', 'メンバー端末 → DC', 'メンバー端末 → DC'] },
        { title: 'DC のイベント', icon: 'scroll-text', cells: [
          null,
          { tone: 'ok', title: '5136', detail: 'msDS-KeyCredentialLink\n対象の SACL が必要' },
          { tone: 'ok', title: '4768', detail: '公開鍵による事前認証\n（PreAuthType 15・16）' },
          { tone: 'ok', title: '4768', detail: '段3 と同じ形で残る' }] },
        { title: 'MDI のアラート', icon: 'shield-alert', cells: [
          null,
          { tone: 'ok', title: 'Shadow credentials\nadded to account', detail: 'classic 形式の 2431' },
          { tone: 'ok', title: 'Shadow Credentials\nAdded to Account and\nUsed for Authentication' },
          { title: '調査で突き合わせる', detail: '鍵の登録（5136）と\nその後の 4768 を\n対象で結ぶ' }] },
        { title: '端末の記録\n（MDE）', icon: 'monitor-cog', cells: [
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: 'DC へ LDAP で接続した\nプロセス' },
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: 'DC へ鍵を書き込んだ\nプロセス' },
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: 'DC の Kerberos（88）へ\n接続したプロセス' },
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: '同じ端末からの\n再度の DC への接続' }] },
        { title: '防ぐ設定', icon: 'shield-check', cells: [
          '書き込み権を棚卸しする\nKey Admins の所属を限る',
          '書き込みを許す ACE を\n鍵を登録する正規の\n仕組みに限る',
          '鍵を使わないはずの\nアカウントの認証を\n確かめる',
          '鍵の件数と登録者を\n定期的に確かめる\n回復では鍵を消す'] }] }],
    footer: '前提：対象の msDS-KeyCredentialLink に書き込める主体を得ている（3.4.1節、または NTLM リレーで LDAP へ書き込む）。\n3 以降は正規の鍵による認証と同じ形になるため、2 の書き込みと 3 の認証を結び付けて判断する' },

  { id: '62-security-attacks-defense-tier-model-38', title: 'DCSync の流れと検知の余地',
    message: '権利の付与と複製の要求は DC と MDI に記録が残り、取り出した秘密の保管と加工は DC の外で行われる',
    blocks: [{ type: 'attackflow', labelWidth: 170, flowLabel: '段ごとの、記録が残る場所と防ぐ設定',
      stages: [
        { title: '複製の権利を\n持つ主体を得る', detail: '権利を持つ主体を奪うか\nドメインのルートに権利を足す' },
        { tag: 'TA0006・T1003.006', title: 'DC 以外の端末から\n複製を要求する', detail: '複製の API で\n対象のアカウントの秘密を要求する' },
        { title: '取り出した秘密を\n使う', detail: 'krbtgt の鍵でチケットを偽装する\nNT ハッシュで認証する' }],
      rows: [
        { title: '行われる場所', icon: 'map-pin', cells: ['メンバー端末 → DC', 'DC 以外の端末 → DC', '攻撃者の端末の中\n（使うときは各サーバーへ）'] },
        { title: 'DC のイベント', icon: 'scroll-text', cells: [
          { tone: 'ok', title: '5136', detail: 'ルートの ACL の変更\nルートの SACL が必要' },
          { tone: 'ok', title: '4662', detail: 'Properties に複製の拡張権限の GUID\nDirectory Service Access の監査と\nルートの SACL が必要' },
          null] },
        { title: 'MDI のアラート', icon: 'shield-alert', cells: [
          { tone: 'ok', title: 'Suspicious addition of\nACL on-premises' },
          { tone: 'ok', title: 'DCSync attack (replication\nof directory services)', detail: 'classic 形式の 2006' },
          null] },
        { title: '端末の記録\n（MDE）', icon: 'monitor-cog', cells: [
          { tone: 'ok', title: 'DeviceLogonEvents', detail: '権利を持つ主体の\nログオン成功（端末側）' },
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: 'DC 以外の端末から DC への\n複製の API の接続' },
          '攻撃者の端末は\nMDE の対象外のことが多い'] },
        { title: '防ぐ設定', icon: 'shield-check', cells: [
          '複製の拡張権限を持つ主体を\nDC と承認された同期の\nアカウントに限る',
          '権利を持つ主体が\n使う端末を限る',
          'krbtgt と取り出された\nアカウントの鍵を更新する'] }] }],
    footer: '3 の秘密の保管と加工は DC の外で行われ、記録は残らない。秘密を使ったときの記録は、\nGolden Ticket（3.2.3節）と Pass-the-Hash（3.1.2節）の段に残る' },

  { id: '62-security-attacks-defense-tier-model-39', title: 'Pass-the-Hash の流れと検知の余地',
    message: '権限の取得とハッシュの取り出しは DC に記録が残らず端末の MDE に残り、別のサーバーへの認証は接続先と DC にも残る',
    blocks: [{ type: 'attackflow', labelWidth: 170, flowLabel: '段ごとの、記録が残る場所と防ぐ設定',
      stages: [
        { tag: 'TA0004 権限昇格', title: '端末の管理者権限を\n得る', detail: '脆弱性や設定の不備で\n管理者の権限を得る' },
        { tag: 'TA0006・T1003.001', title: 'メモリーから\nNT ハッシュを\n取り出す', detail: 'LSASS のメモリーから\nサインイン済みの資格情報を読む' },
        { tag: 'TA0008・T1550.002', title: 'NT ハッシュで\n別のサーバーへ\n認証する', detail: 'パスワードを知らずに\nハッシュだけで認証する' }],
      rows: [
        { title: '行われる場所', icon: 'map-pin', cells: ['端末の中', '端末の中', '端末 → 接続先のサーバー\n（NTLM は DC も関与）'] },
        { title: 'DC のイベント', icon: 'scroll-text', cells: [
          null,
          null,
          { tone: 'ok', title: '接続先 4624（NTLM）\nDC 4776', detail: '4624（LogonType 9・seclogo）\nは攻撃者の端末に残る場合がある' }] },
        { title: 'MDI のアラート', icon: 'shield-alert', cells: [
          null,
          null,
          { tone: 'ok', title: 'Suspicious NTLM\nauthentication' }] },
        { title: '端末の記録\n（MDE）', icon: 'monitor-cog', cells: [
          { tone: 'ok', title: '端末の 4672', detail: 'DeviceProcessEvents\n昇格に使ったプロセス' },
          { tone: 'ok', title: 'LSASS へのアクセスの\nMDE アラート', detail: 'DeviceEvents。Classic の 2017 は\n廃止され、MDE へ移行' },
          { tone: 'ok', title: 'DeviceLogonEvents', detail: '接続先の端末の NTLM の\nログオン成功（RemoteIP）' }] },
        { title: '防ぐ設定', icon: 'shield-check', cells: [
          'Windows LAPS\n管理者権限の分離',
          '上位管理者の\n下位サインイン禁止\nProtected Users',
          'NTLM 制限（BlockNTLM）\nProtected Users'] }] }],
    footer: '前提：攻撃者は何らかの端末の管理者権限を得ている。1・2 は端末の中で完結するため DC には記録が残らない。\n端末の側（MDE）の記録と、接続先と DC の記録を同じ時刻で重ねて判断する' },

  { id: '62-security-attacks-defense-tier-model-40', title: 'Pass-the-Ticket の流れと検知の余地',
    message: '権限の取得とチケットの取り出しは DC に記録が残らず端末の MDE に残り、別の端末での提示は発行元と異なる IP として DC に残る',
    blocks: [{ type: 'attackflow', labelWidth: 170, flowLabel: '段ごとの、記録が残る場所と防ぐ設定',
      stages: [
        { tag: 'TA0004 権限昇格', title: '端末の管理者権限を\n得る', detail: '脆弱性や設定の不備で\n管理者の権限を得る' },
        { tag: 'TA0006 資格情報アクセス', title: 'メモリーから\nチケットを取り出す', detail: 'サインイン済みの\nKerberos チケットを読む' },
        { tag: 'TA0008・T1550.003', title: '別の端末で\nチケットを提示する', detail: '取り出したチケットを\n別の端末へ持ち込んで使う' }],
      rows: [
        { title: '行われる場所', icon: 'map-pin', cells: ['端末の中', '端末の中', '別の端末 → DC'] },
        { title: 'DC のイベント', icon: 'scroll-text', cells: [
          null,
          null,
          { tone: 'ok', title: '4768 の発行元 IP と\n異なる IP からの 4769', detail: '同じチケットが\n別の端末から提示される' }] },
        { title: 'MDI のアラート', icon: 'shield-alert', cells: [
          null,
          null,
          { tone: 'ok', title: 'Suspected pass-the-ticket\nattack', detail: 'Classic 形式は Suspected\nidentity theft\n(pass-the-ticket)（2018）' }] },
        { title: '端末の記録\n（MDE）', icon: 'monitor-cog', cells: [
          { tone: 'ok', title: 'DeviceProcessEvents', detail: '昇格に使ったプロセスと\n端末の MDE アラート' },
          { tone: 'ok', title: 'LSASS へのアクセスの\nMDE アラート', detail: 'DeviceEvents\n資格情報の窃取の疑い' },
          { tone: 'ok', title: 'DeviceNetworkEvents', detail: '別の端末から DC の\nKerberos（88）へ接続したプロセス' }] },
        { title: '防ぐ設定', icon: 'shield-check', cells: [
          'Windows LAPS\n管理者権限の分離',
          '上位管理者の\n下位サインイン禁止\nProtected Users（4時間TGT）',
          '認証ポリシーとサイロ\nによる端末制限'] }] }],
    footer: '前提：攻撃者は何らかの端末の管理者権限を得ている。1・2 は端末の中で完結するため DC には記録が残らない。\n端末の側（MDE）の記録と、3 の発行元 IP との不一致を同じ時刻で重ねて、持ち出されたチケットの再利用を見つける' },

  { id: '62-security-attacks-defense-tier-model-41', title: 'Golden Ticket の流れと検知の余地',
    message: 'krbtgt の鍵の入手は先行する侵害の記録、オフラインでの偽造は記録が残らず、偽造 TGT の使用は DC と MDI に記録が残る',
    blocks: [{ type: 'attackflow', labelWidth: 170, flowLabel: '段ごとの、記録が残る場所と防ぐ設定',
      stages: [
        { tag: 'TA0006・T1003.006 等', title: 'krbtgt の鍵を\n手に入れる', detail: 'DCSync や DC の侵害で\nkrbtgt の鍵を取り出す' },
        { title: 'TGT を手元で\n偽造する', detail: 'オフライン作成\n攻撃者の端末の中で完結する' },
        { tag: 'TA0006・T1558.001', title: '偽造した TGT で\nサービス チケットを\n要求する', detail: '偽造した TGT を使って\nTGS-REQ を送る' },
        { tag: 'TA0008 横展開', title: '得た権限で\nサーバーへ\nアクセスする', detail: '得たサービス チケットで\n対象のサーバーへ入る' }],
      rows: [
        { title: '行われる場所', icon: 'map-pin', cells: ['DC・攻撃者の端末', '攻撃者の端末の中だけ', '攻撃者の端末 → DC', '攻撃者の端末 → サーバー'] },
        { title: 'DC のイベント', icon: 'scroll-text', cells: [
          { tone: 'ok', title: '先行する DCSync（4662）や\nDC 侵害の記録' },
          null,
          { tone: 'ok', title: '先行 4768 のない 4769', detail: '暗号化の種類や有効期間の異常\nPAC 検証失敗' },
          { tone: 'ok', title: '接続先サーバーの 4624', detail: 'Kerberos・LogonType 3' }] },
        { title: 'MDI のアラート', icon: 'shield-alert', cells: [
          null,
          null,
          { tone: 'ok', title: 'Possible golden ticket\nattack', detail: 'Classic 形式は Suspected\nGolden Ticket usage\n（2022・2027・2032）' },
          null] },
        { title: '端末の記録\n（MDE）', icon: 'monitor-cog', cells: [
          { tone: 'ok', title: 'LSASS へのアクセスの\nMDE アラート', detail: 'DeviceEvents（DC に MDE が\nあるとき）資格情報の窃取の疑い' },
          '攻撃者の端末の中\nMDE の対象外のことが多い',
          '攻撃者の端末は\nMDE の対象外のことが多い',
          { tone: 'ok', title: 'DeviceLogonEvents', detail: '接続先の端末のログオン成功\n（LogonType・RemoteIP）' }] },
        { title: '防ぐ設定', icon: 'shield-check', cells: [
          'Tier 0 分離\nkrbtgt 定期更新',
          'krbtgt の 2回パスワード\n変更で鍵世代を無効化',
          'KB5008380 以降の\nPAC 検証・AES 強制',
          'フォレスト回復手順\n（第66章）による\n信頼再構築'] }] }],
    footer: '段2 はオフラインで完結し、DC にも MDI にも記録が残らない。krbtgt のパスワードを 2回変更して初めて\n旧世代の鍵が無効になり、偽造した TGT が使えなくなる（第66章）' },

  { id: '62-security-attacks-defense-tier-model-26', title: 'MDI・MDE のアラートから、端末と DC の記録を同じ時刻でたどる調査手順', message: 'アラートで対象と時刻を決め、端末（MDE）と DC（イベント ログ・MDI）の記録を同じ時刻範囲で突き合わせる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'MDI・MDE のアラート画面\n（クラウド）', detail: '深刻度・MITRE ATT&CK\n対象アカウント・対象端末\n検知時刻を特定' },
      { title: 'インシデントと\nタイムライン（クラウド）', detail: '探索→認証試行→\n属性変更→複製の前後関係を\n端末と ID のタイムラインで\n同じ時刻の軸に並べる' },
      { title: 'Advanced Hunting\n（KQL）（クラウド）', detail: 'AlertEvidence を起点に\nIdentity*Events と\nDevice*Events を\n同じアカウント・送信元 IP・\n時刻範囲で確定' },
      { title: 'DC イベントビューアー\n（XPath 1.0）\n（オンプレミスの DC）', detail: '確定した時刻範囲と\n対象DNで照合\nGeneralタブ\nDetails (XML View)の\n      GUID・暗号種別・AccessMask' }], gapAfter: 28 },
          { type: 'timeline', labelWidth: 250, phases: [{ title: '① 端末で盗む・発信する', sub: '攻撃の起点' }, { title: '② DC に要求・変更が届く', sub: '再利用・変更' }, { title: '③ 接続先で使う', sub: '横展開' }], phaseLinks: ['続く', '続く'], rows: [
      { title: '端末の側（MDE）', note: '盗む・発信する', icon: 'monitor-cog', spans: [
        { title: 'LSASS へのアクセスなどの\nMDE アラート', detail: 'DeviceEvents\nDeviceProcessEvents', tone: 'ok' },
        { title: 'DC へ接続を\n開始したプロセス', detail: 'DeviceNetworkEvents', tone: 'ok' },
        { title: '接続先の端末の\nログオン成功', detail: 'DeviceLogonEvents', tone: 'ok' }] },
      { title: 'DC の側\n（イベント ログ・MDI）', note: '再利用・変更が届く', icon: S, spans: [
        { title: '記録は届かない', detail: '盗む操作は端末の中で完結する' },
        { title: '4768・4769・4662・5136', detail: 'IdentityLogonEvents などと\nMDI のアラート', tone: 'ok' },
        { title: '4624・4776', detail: '接続先サーバーと DC の\nイベント ログ', tone: 'ok' }] },
      { title: '突き合わせる鍵', icon: 'link', spans: [
        { cols: 3, title: '同じアカウント・送信元 IP・時刻範囲で、端末の記録と DC の記録を結ぶ', detail: '時刻の基準（UTC かローカルか）をそろえてから比べる', tone: 'acc' }] }] }],
    footer: '次の段階へ：突き合わせた時刻範囲・対象・送信元 IP を引き継ぎ、最後に DC の生のイベントで確かめて封じ込めへつなぐ' },

  // ---- -42〜-63：手法ごとの「どういう攻撃か」と「見つける手掛かり」 ----
  branchFig('62-security-attacks-defense-tier-model-42', 'Pass-the-Hash とはどういう攻撃か',
    'サインインで端末のメモリーに残る NT ハッシュを盗み、パスワードを知らないまま、別の端末から再利用する',
    '利用者がサインインすると、端末のメモリーに NT ハッシュが残る。攻撃者は管理者権限でそれを盗み、別の端末から NTLM の認証に使って、サーバーに本人として受け入れさせる。',
    'サーバーは、盗まれた NT ハッシュによる認証を、本人の認証として受け入れる',
    [bcell('利用者', 'user', N('user', 'サインインする', 'パスワードを入力する')),
     bcell('利用者の端末', 'monitor', N('key-round', 'NT ハッシュ', 'サインインで、端末のメモリーに残る')),
     bcell('サーバー', 'server-cog', N('circle-check', '本人として認証', '同じ端末から', OK))],
    [link(0, 1, 'サインイン', '1'), link(1, 2, 'その端末から認証', null, OK)],
    { col: 1, dir: 'down', num: '2', label: '盗む', note: '攻撃者はこの端末の管理者権限を得ている' },
    bcell('攻撃者が操作する別の端末', 'user-round-x', N('key-round', '盗んだ NT ハッシュ', ['ここにはサインインしていない', 'パスワードも知らない'])),
    bcell('サーバー', 'server-cog', N('triangle-alert', '本人として受け入れる', 'DC が NTLM の応答を検証', WN), '4'), '別の端末から再利用'),

  clueFig('62-security-attacks-defense-tier-model-43', 'Pass-the-Hash を見つける手掛かり：あるはずの記録がない',
    'そのアカウントがサインインしたことのない端末から、NTLM のネットワーク ログオンだけが届く',
    '正常な認証では、端末の対話型ログオン、DC の TGT とサービス チケットの要求、接続先の Kerberos のログオンが並んで残る。Pass-the-Hash では、NTLM のログオンと検証だけが残る。',
    'IP アドレスでの接続や、ドメインに入っていない機器でも、NTLM だけが届く。上の3つがないことと合わせて見る',
    'Pass-the-Hash',
    [['monitor', '認証を送ってきた端末の 4624\n（対話型ログオン）｜あり：本人がサインイン｜なし'],
     ['server', 'DC の 4768\n（TGT の要求。送信元はその端末）｜あり｜なし'],
     ['ticket', 'DC の 4769\n（サービス チケットの要求）｜あり｜なし'],
     ['server-cog', '接続先のサーバーの 4624\n（ネットワーク ログオン）｜あり：認証パッケージは Kerberos｜あり：認証パッケージは NTLM'],
     ['shield-check', 'DC の 4776\n（NTLM の検証）｜なし（Kerberos を使うため）｜あり']],
    { note: '同じアカウントと、認証を送ってきた端末について' }),

  branchFig('62-security-attacks-defense-tier-model-44', 'Pass-the-Ticket とはどういう攻撃か',
    'サインインで端末に保管された TGT を盗み、パスワードもハッシュも知らないまま、別の端末から提示する',
    '利用者がサインインすると、端末のメモリーに TGT が保管される。攻撃者は管理者権限でそれを盗み、別の端末から DC に提示して、本人としてサービス チケットを得る。',
    'DC は、盗まれた TGT を、本人の TGT として受け入れる',
    [bcell('利用者', 'user', N('user', 'サインインする', 'パスワードを入力する')),
     bcell('利用者の端末', 'monitor', N('ticket', 'TGT', 'サインインで DC から受け取り、メモリーに保管する')),
     bcell('DC', 'server-cog', N('circle-check', '本人の TGT として受け入れる', 'サービス チケットを発行する', OK))],
    [link(0, 1, 'サインイン', '1'), link(1, 2, 'その端末から提示', null, OK)],
    { col: 1, dir: 'down', num: '2', label: '盗む', note: '攻撃者はこの端末の管理者権限を得ている' },
    bcell('攻撃者が操作する別の端末', 'user-round-x', N('ticket', '盗んだ TGT', ['有効期間の内だけ使える（既定は10時間）', '利用者はここにサインインしていない'])),
    bcell('DC', 'server-cog', N('triangle-alert', '本人の TGT として受け入れる', '盗まれたものと見分けられず、サービス チケットを発行する', WN), '4'), '別の端末から提示'),

  clueFig('62-security-attacks-defense-tier-model-45', 'Pass-the-Ticket を見つける手掛かり：チケットを受け取った端末と、使った端末が違う',
    'TGT を要求していない端末から、その TGT でサービス チケットが要求される',
    '正常な利用では、TGT を要求した端末が、そのままサービス チケットを要求する。Pass-the-Ticket では、サービス チケットの要求の送信元が、TGT を要求した端末と食い違う。',
    'アドレスが変わる端末や、NAT の後ろの端末でも、送信元が食い違って見える',
    'Pass-the-Ticket',
    [['server', 'DC の 4768（TGT の要求）の送信元｜あり：利用者の端末｜あり：利用者の端末（盗まれる前の、本人の要求）'],
     ['ticket', 'DC の 4769（サービス チケットの要求）の送信元｜あり：4768 と同じ端末｜食い違う：4768 と違う端末'],
     ['server', '4769 を出した端末からの、同じアカウントの 4768｜あり｜なし'],
     ['monitor', 'その端末での、本人の対話型ログオン（4624）｜あり｜なし']]),

  branchFig('62-security-attacks-defense-tier-model-46', 'Kerberoasting とはどういう攻撃か',
    'だれでも要求できるサービス チケットを持ち出し、手元で、サービス アカウントのパスワードを解読する',
    'サービス チケットは、サービス アカウントの鍵で暗号化されている。攻撃者は、ドメインのアカウントで要求したチケットを持ち出し、手元でパスワードを推測して、サービス アカウントとしてサインインする。',
    '弱いパスワードのサービス アカウントは、チケット1枚から、パスワードを知られる',
    [bcell('利用者', 'user', N('user', 'サービスを使う', 'ドメインのアカウントなら、だれでも要求できる')),
     bcell('利用者の端末', 'monitor', N('ticket', 'サービス チケット', 'DC が、サービス アカウントの鍵（パスワードから作る）で暗号化して発行する')),
     bcell('サーバー', 'server', N('circle-check', '自分の鍵で復号して受け入れる', null, OK))],
    [link(0, 1, 'サービス チケットを要求', '1'), link(1, 2, 'サービスへ提示', null, OK)],
    { col: 1, dir: 'down', num: '2', label: '持ち出す', note: 'サービスには提示しない' },
    bcell('攻撃者の手元（オフライン）', 'laptop', N('ticket', '持ち出したサービス チケット', ['候補から鍵を作り、復号できるかを試す', 'DC にもサーバーにも記録が残らない'])),
    bcell('サーバーと DC', 'server', N('triangle-alert', 'サービス アカウントとして受け入れる', '正しいパスワードなので、見分けられない', WN), '4'), '解読したパスワードでサインイン'),

  clueFig('62-security-attacks-defense-tier-model-47', 'Kerberoasting を見つける手掛かり：使わないサービスのチケットを、まとめて求める',
    '1つのアカウントが、短い時間に、多数のサービス アカウントのチケットを要求し、どのサービスにも接続しない',
    '正常な利用では、使うサービスのチケットだけを要求し、続けてそのサービスに接続する。Kerberoasting では、使わないサービスのチケットが多数要求され、接続が続かない。',
    '時間をかけて少しずつ要求されると、数では見えない',
    'Kerberoasting',
    [['users', '1つのアカウントが要求したサービスの数（4769）｜あり：少数。使うサービスだけ｜食い違う：短い時間に多数'],
     ['lock-keyhole', '4769 の暗号の種類｜あり：AES｜食い違う：RC4 を求めることがある'],
     ['server-cog', '要求の後の、そのサービスへの接続\n（接続先の 4624）｜あり｜なし'],
     ['search', '直前の、SPN を持つアカウントの検索（1644）｜なし｜あり：診断を上げているときだけ残る'],
     ['key-round', '手元でのパスワードの解読｜（対象外）なし｜なし：どこにも記録されない']]),

  branchFig('62-security-attacks-defense-tier-model-48', 'Golden Ticket とはどういう攻撃か',
    'TGT を作るための krbtgt の鍵を盗み、DC に頼まずに、任意の利用者の TGT を自分で作る',
    'TGT は、DC だけが持つ krbtgt の鍵で作られる。攻撃者は、その鍵を盗んで手元で TGT を偽造し、DC に発行の記録を残さないまま、任意の利用者として提示する。',
    'krbtgt の鍵を2回更新するまで、攻撃者は何度でも TGT を作れる',
    [bcell('利用者', 'user', N('user', 'サインインする')),
     bcell('DC', 'server-cog', N('key-round', 'krbtgt の鍵', 'DC だけが持つ。TGT は、この鍵で作る')),
     bcell('利用者の端末', 'monitor', N('circle-check', 'DC が作った TGT', '発行の記録が DC に残る', OK))],
    [link(0, 1, 'TGT を要求', '1'), link(1, 2, 'TGT を発行', null, OK)],
    { col: 1, dir: 'down', num: '2', label: '盗む', note: 'DC の侵害や、複製の権利の悪用で' },
    bcell('攻撃者の手元', 'laptop', N('key-round', '盗んだ krbtgt の鍵', ['任意の利用者とグループを名乗る TGT を、自分で作る', 'DC に発行の記録は残らない'])),
    bcell('DC', 'server-cog', N('triangle-alert', '正しい TGT として受け入れる', 'サービス チケットを発行する', WN), '4'), '偽造した TGT を提示'),

  clueFig('62-security-attacks-defense-tier-model-49', 'Golden Ticket を見つける手掛かり：発行の記録がない TGT が使われる',
    'TGT の発行の記録がないのに、その TGT でサービス チケットが要求される',
    '正常な利用では、サービス チケットの要求（4769）の前に、TGT の発行（4768）が DC に残る。Golden Ticket では、発行の記録がないまま、サービス チケットが要求される。',
    '4768 は、すべての DC のログを調べる。ログが上書きされていると、ないように見える',
    'Golden Ticket',
    [['server', 'DC の 4768（TGT の発行）｜あり｜なし'],
     ['ticket', 'DC の 4769（サービス チケットの要求）｜あり｜あり'],
     ['clock', 'チケットの有効期間｜あり：ポリシーの範囲内｜食い違う：ポリシーより長いことがある'],
     ['users', 'チケットの中のアカウントとグループ｜あり：ディレクトリと合う｜食い違う：合わないことがある']]),

  branchFig('62-security-attacks-defense-tier-model-50', 'Silver Ticket とはどういう攻撃か',
    'サービス アカウントの鍵を盗み、DC に要求せずに、そのサービスあてのチケットを自分で作る',
    'サービス チケットは、サービス アカウントの鍵で暗号化され、サーバーが復号して受け入れる。攻撃者は、その鍵を盗んで手元でチケットを偽造し、DC に要求しないまま、サーバーへ直接提示する。',
    'DC に要求しないので、DC の記録だけを見ても分からない',
    [bcell('利用者', 'user', N('user', 'サービスを使う')),
     bcell('DC とサーバーが持つ鍵', 'key-round', N('key-round', 'サービス アカウントの鍵', 'DC がチケットの暗号化に、サーバーが復号に使う')),
     bcell('サーバー', 'server', N('circle-check', '復号して受け入れる', 'DC に要求の記録が残る', OK))],
    [link(0, 1, 'サービス チケットを要求', '1'), link(1, 2, 'DC が発行したチケットを提示', null, OK)],
    { col: 1, dir: 'down', num: '2', label: '盗む', note: 'サーバーの侵害や、パスワードの解読で' },
    bcell('攻撃者の手元', 'laptop', N('key-round', '盗んだサービス アカウントの鍵', ['任意の利用者を名乗るサービス チケットを、自分で作る', 'DC には要求しない'])),
    bcell('サーバー', 'server', N('triangle-alert', '復号できるので受け入れる', 'DC には記録が残らない', WN), '4'), 'サーバーへ直接提示'),

  clueFig('62-security-attacks-defense-tier-model-51', 'Silver Ticket を見つける手掛かり：DC に要求のないチケットで、サーバーにログオンがある',
    'DC にサービス チケットの要求がないのに、サーバーに Kerberos のログオンが残る',
    '正常な利用では、サーバーの Kerberos のログオンの前に、DC に TGT とサービス チケットの要求が残る。Silver Ticket では、サーバーのログオンだけが残る。',
    'DC の記録だけを見ていると、何も見えない。サーバーの記録から DC の記録を探す',
    'Silver Ticket',
    [['server', 'DC の 4768（TGT の要求）｜あり｜なし'],
     ['ticket', 'DC の 4769（そのサービスのチケットの要求）｜あり｜なし'],
     ['server-cog', 'サーバーの 4624\n（ネットワーク ログオン、Kerberos）｜あり｜あり']]),

  branchFig('62-security-attacks-defense-tier-model-52', 'DCSync とはどういう攻撃か',
    '複製の権利を持つアカウントを手に入れ、DC でない端末から、DC のふりをして資格情報の複製を求める',
    'DC どうしの複製では、複製の権利を確かめて、パスワードのハッシュと鍵を含む変更が返される。攻撃者は、その権利を持つアカウントを手に入れ、DC でない端末から複製を要求する。',
    'DC は、権利があれば、相手が DC でなくても秘密を返す',
    [bcell('別の DC', 'server-cog', N('server', '複製を要求する', 'DC のコンピューター アカウントで')),
     bcell('要求に使う権利', 'key-round', N('key-round', '複製の権利', 'DC と、決まった管理の主体だけが持つ')),
     bcell('複製元の DC', 'server-cog', N('circle-check', '変更を複製として返す', 'パスワードのハッシュと鍵を含む', OK))],
    [link(0, 1, '複製を要求', '1'), link(1, 2, '権利を確かめて返す', null, OK)],
    { col: 1, dir: 'down', num: '2', label: '手に入れる', note: '権利を持つアカウントを乗っ取る、または権利を書き足す' },
    bcell('攻撃者が操作する端末（DC ではない）', 'user-round-x', N('key-round', '複製の権利を持つアカウント', 'DC ではない端末から使う')),
    bcell('複製元の DC', 'server-cog', N('triangle-alert', '秘密を返す', 'krbtgt を含む、アカウントの鍵', WN), '4'), 'DC のふりをして複製を要求'),

  clueFig('62-security-attacks-defense-tier-model-53', 'DCSync を見つける手掛かり：DC でない相手が、複製を求める',
    '複製の権利を使った要求が、DC でないアカウントや端末から届く',
    '複製の要求は、通常は DC のコンピューター アカウントが、DC のアドレスから行う。DCSync では、DC でないアカウントや端末から、同じ権利を使った要求が届く。',
    '同期やバックアップの製品も、複製を求める。決まった例外の一覧と比べる',
    'DCSync',
    [['server', 'DC の 4662（複製の権利を使った要求）｜あり｜あり'],
     ['user', '4662 の主体｜あり：DC のコンピューター アカウント｜食い違う：DC でないアカウント'],
     ['network', '要求の送信元｜あり：DC の IP アドレス｜食い違う：DC でない端末'],
     ['scroll-text', 'ドメインのルートに\n監査の設定（SACL）がないとき｜なし｜なし：どちらも記録されない']]),

  branchFig('62-security-attacks-defense-tier-model-54', 'Shadow Credentials とはどういう攻撃か',
    'パスワードを盗む代わりに、他人のアカウントに自分の鍵を書き足し、その鍵で本人として認証する',
    '鍵の属性に登録された公開鍵は、パスワードとは別のサインインの手段になる。攻撃者は、書き込む権利を得たアカウントに自分の鍵を書き足し、その鍵で認証して本人の TGT を得る。',
    'パスワードを変えても、鍵の属性を消すまで、攻撃者は入り直せる',
    [bcell('利用者の端末', 'monitor', N('key-round', '鍵を登録する', '本人の端末で作った鍵の組')),
     bcell('利用者のアカウント', 'user', N('key-round', '鍵の属性', '登録された公開鍵。パスワードとは別の、サインインの手段')),
     bcell('DC', 'server-cog', N('circle-check', '本人として TGT を発行する', null, OK))],
    [link(0, 1, '自分の鍵を登録', '1'), link(1, 2, '登録した鍵で認証', null, OK)],
    { col: 1, dir: 'up', num: '2', label: '書き足す', note: '攻撃者は、この属性へ書き込む権利を得ている' },
    bcell('攻撃者が操作する端末', 'user-round-x', N('key-round', '攻撃者が作った鍵の組', '公開鍵を、他人のアカウントに書き足す')),
    bcell('DC', 'server-cog', N('triangle-alert', '本人として TGT を発行する', 'パスワードを変えても、書き足した鍵は残る', WN), '4'), '自分の鍵で認証'),

  clueFig('62-security-attacks-defense-tier-model-55', 'Shadow Credentials を見つける手掛かり：鍵を登録するはずのない主体が、鍵を書く',
    '鍵の属性を、本人や登録の仕組み以外の主体が書き、その後、ふだんと違う端末から鍵で認証する',
    '鍵の属性を書くのは、本人の端末の登録や同期の製品など、決まった主体である。Shadow Credentials では、それ以外の主体が書き、続く認証もふだんと違う端末から届く。',
    'Windows Hello for Business を展開している時期は、正規の書き込みが多い',
    'Shadow Credentials',
    [['file-pen', '5136（鍵の属性の変更）を書いた主体｜あり：本人の端末の登録、同期の製品｜食い違う：それ以外の主体'],
     ['monitor', '続く 4768（鍵での TGT の要求）の送信元｜あり：ふだんの端末｜食い違う：ふだんと違う端末'],
     ['key-round', 'パスワードの変更の記録（4723・4724）｜なし｜なし：パスワードは変わらない'],
     ['scroll-text', '対象に監査の設定（SACL）がないとき｜なし｜なし：5136 は記録されない']]),

  branchFig('62-security-attacks-defense-tier-model-56', 'RBCD の書き換えとはどういう攻撃か',
    '対象のサーバーの「代理を許す相手」の属性に、自分が操作するアカウントを書き足し、管理者の名義でアクセスする',
    '「代理を許す相手」の属性に登録されたアカウントは、利用者の代わりに、そのサーバーへアクセスできる。攻撃者は、この属性に自分のアカウントを書き足し、管理者の名義でサービス チケットを得る。',
    '属性へ書き込める権利と、SPN を持つアカウントがあれば、そのサーバーに管理者の名義でアクセスできる',
    [bcell('サーバーの管理者', 'user', N('user', '代理を許す相手を登録する', '前段のサービス（Web サーバーなど）')),
     bcell('対象のサーバーのコンピューター アカウント', 'server', N('key-round', '代理を許す相手の属性', 'ここに登録されたアカウントは、利用者の代わりにこのサーバーへアクセスできる')),
     bcell('対象のサーバー', 'server', N('circle-check', '前段のサービスからの代理を受け入れる', null, OK))],
    [link(0, 1, '登録する', '1'), link(1, 2, '利用者の代わりにアクセス', null, OK)],
    { col: 1, dir: 'up', num: '2', label: '書き足す', note: '攻撃者は、この属性へ書き込む権利を得ている' },
    bcell('攻撃者が操作するアカウント', 'user-round-x', N('user-cog', '自分で作ったコンピューター アカウントなど', 'SPN を持つアカウント')),
    bcell('対象のサーバー', 'server', N('triangle-alert', '管理者として受け入れる', '属性に登録された相手からの代理なので', WN), '4'), '管理者の名義でサービス チケットを得る'),

  clueFig('62-security-attacks-defense-tier-model-57', 'RBCD の書き換えを見つける手掛かり：作られたばかりのアカウントが、代理を許される',
    'コンピューター アカウントが作られた直後に、別のサーバーの「代理を許す相手」の属性が書き換わる',
    '正規の登録では、決まった管理者が、アカウントの作成と属性の設定を行う。RBCD の書き換えでは、一般の利用者がアカウントを作り、その直後に別のサーバーの属性が書き換わる。',
    '正規の展開でも、作成と属性の設定が続くことがある。変更の記録と照らす',
    'RBCD の書き換え',
    [['monitor', '4741 を行った主体\n（コンピューター アカウントの作成）｜あり：参加を担当する管理者｜食い違う：一般の利用者'],
     ['file-pen', '5136 を書いた主体\n（代理を許す相手の属性の変更）｜あり：そのサーバーの管理者｜食い違う：ふだん書かない主体'],
     ['timer', '4741 と 5136 の間隔｜なし：関係がない｜あり：作成の直後に書き換え'],
     ['scroll-text', '対象に監査の設定（SACL）がないとき｜なし｜なし：5136 は記録されない']]),

  branchFig('62-security-attacks-defense-tier-model-58', '強制認証と NTLM リレーとはどういう攻撃か',
    'DC に、攻撃者の端末へ認証させ、受け取った認証を、そのまま別のサーバーへ中継する',
    '攻撃者は、DC のコンピューター アカウントに、自分の端末へ NTLM で認証させる。受け取った認証のやり取りを別のサーバーへ中継し、署名やチャネル バインディングがなければ、DC として受け入れさせる。',
    '秘密を盗まなくても、認証そのものを横取りして、DC になりすませる',
    [bcell('DC', 'server-cog', N('server', '相手を自分で決めて接続する')),
     bcell('DC のコンピューター アカウントの認証', 'key-round', N('key-round', 'NTLM の認証のやり取り', '相手ごとに、その場で作られる')),
     bcell('本来の相手のサーバー', 'server', N('circle-check', 'DC として受け入れる', null, OK))],
    [link(0, 1, '認証する', '1'), link(1, 2, '本来の相手へ', null, OK)],
    { col: 1, dir: 'down', num: '2', label: '認証させる', note: '攻撃者が DC に働きかけ、攻撃者の端末へ認証させる' },
    bcell('攻撃者が操作する端末', 'user-round-x', N('key-round', '受け取った DC の認証', '自分では使えないが、そのまま別の相手へ渡せる')),
    bcell('別のサーバー（証明書の Web 登録など）', 'server', N('triangle-alert', 'DC として受け入れる', '署名やチャネル バインディングがなければ、中継を見分けられない', WN), '4'), '別のサーバーへ中継'),

  clueFig('62-security-attacks-defense-tier-model-59', '強制認証と NTLM リレーを見つける手掛かり：DC の認証が、DC でない所から届く',
    'DC のコンピューター アカウントのネットワーク ログオンが、その DC でない IP アドレスから、NTLM で届く',
    'DC のコンピューター アカウントの認証は、通常は、その DC のアドレスから Kerberos で届く。リレーされた認証は、DC でない端末のアドレスから、NTLM で届く。',
    '負荷分散や NAT の後ろでは、正規の接続でも送信元が変わって見える',
    '強制認証と NTLM リレー',
    [['server-cog', '接続先の 4624（アカウントは DC のコンピューター アカウント）｜あり｜あり'],
     ['network', '4624 の送信元の IP アドレス｜あり：その DC のアドレス｜食い違う：DC でない端末のアドレス'],
     ['shield-check', '4624 の認証パッケージ｜あり：Kerberos｜食い違う：NTLM'],
     ['lock-keyhole', '受ける側が署名やチャネル バインディングを求めているとき｜（対象外）なし｜なし：認証が成立せず、ログオンは残らない']]),

  branchFig('62-security-attacks-defense-tier-model-60', '探索とはどういう攻撃か',
    '一般の利用者のアカウント1つで、ディレクトリを広く読み、次に狙う相手の一覧を作る',
    '認証された利用者は、ディレクトリのほとんどの情報を読める。攻撃者は、同じ権利で検索の条件を広げ、次の攻撃の相手になるアカウントや設定の一覧を作る。',
    '特別な権利は要らない。読めること自体は正常なので、広さで見分ける',
    [bcell('利用者の端末', 'monitor', N('search', '必要な相手を探す', '名前を指定して検索する')),
     bcell('DC', 'server-cog', N('database', 'ディレクトリ', '認証された利用者は、ほとんどの情報を読める')),
     bcell('利用者の端末', 'monitor', N('circle-check', '接続先が分かる', null, OK))],
    [link(0, 1, '名前で検索', '1'), link(1, 2, '該当の1件を返す', null, OK)],
    { col: 1, dir: 'down', num: '2', label: '広く読む', note: '同じ権利で、条件を広くするだけ' },
    bcell('攻撃者の手元', 'laptop', N('list', '読み出した一覧', 'SPN を持つアカウント、事前認証が不要なアカウント、特権グループのメンバー、委任と ACL の設定')),
    bcell('次の段', 'crosshair', N('triangle-alert', 'Kerberoasting、権利の悪用など', '狙う相手と経路が決まる', WN), '4'), '次の攻撃の相手を選ぶ'),

  clueFig('62-security-attacks-defense-tier-model-61', '探索を見つける手掛かり：ふつうの端末が出さない、広い検索',
    '一般の端末から、「SPN を持つ全アカウント」のような広い条件の検索が出る。だれも使わないアカウントが読まれる',
    '名前を指定した検索は、利用者の端末から日常的に出る。広い条件の検索は、管理用の端末や同期の製品から出るもので、一般の端末から出るのは通常ではない。',
    '棚卸しの道具や監視の製品も、広い検索を出す。既知の送信元の一覧と比べる',
    '探索',
    [['search', '検索の条件（1644。診断を上げているとき）｜あり：名前を指定した検索｜食い違う：広い条件の検索'],
     ['monitor', '検索の送信元｜あり：管理用の端末、同期や監視の製品｜食い違う：一般の利用者の端末'],
     ['eye', 'おとりのアカウントの読み取り｜なし｜あり：1件でも手掛かり'],
     ['scroll-text', '診断を上げていないとき｜なし｜なし：検索は記録されない']]),

  branchFig('62-security-attacks-defense-tier-model-62', 'パスワード スプレーとはどういう攻撃か',
    'よくあるパスワードを、多数のアカウントに1〜2回ずつ試し、ロックアウトにかからずに当たりを探す',
    '通常のサインインでは、入力の誤りは少数回で、直後に成功する。パスワード スプレーは、1つの候補を多数のアカウントへ1〜2回ずつ試し、しきい値に届かないまま、当たりを探す。',
    'アカウントごとに見ると数回の失敗でしかない。送信元ごとに数えると見える',
    [bcell('利用者', 'user', N('user', 'サインインする', '自分のアカウントのパスワードを入力する')),
     bcell('通常のサインイン', 'monitor', N('key-round', '入力の誤りは少数回', '直後に成功する')),
     bcell('DC', 'server-cog', N('circle-check', '本人として認証', null, OK))],
    [link(0, 1, 'パスワードを入力', '1'), link(1, 2, '認証を要求', null, OK)],
    { col: 1, dir: 'down', num: '2', label: '候補を試す', note: 'ロックアウトのしきい値に届かない回数で' },
    bcell('パスワード スプレー（攻撃者が操作する端末）', 'user-round-x', { icon: 'users', title: '1つの候補を多数のアカウントへ1〜2回ずつ試す', accounts: { count: 5, hit: 3, hitLabel: '当たり' } }),
    bcell('DC', 'server-cog', N('triangle-alert', 'しきい値に届かない', '1つでも当たれば、そのアカウントでサインインできる', WN), '4'), '認証を要求'),

  clueFig('62-security-attacks-defense-tier-model-63', 'パスワード スプレーを見つける手掛かり：1つの送信元から、多数のアカウントに少しずつ',
    'アカウントごとに数えると数回の失敗。送信元ごとに数えると、多数のアカウントが並ぶ',
    '入力の誤りは、本人のアカウント1つに数回起きる。パスワード スプレーでは、1つの送信元から多数のアカウントに失敗が並び、1つのアカウントあたりはしきい値より少ない。',
    '共有の端末やプロキシの後ろでは、正規の失敗も1つの送信元にまとまる',
    [{ title: '入力の誤り（正常）' }, { title: 'パスワード スプレー' }],
    [['list-checks', '失敗の記録（4771・4625・4776）｜あり｜あり'],
     ['users', '1つの送信元から失敗したアカウントの数｜あり：1つ（本人）｜食い違う：多数'],
     ['hash', '1つのアカウントあたりの失敗の数｜あり：数回｜あり：1〜2回。しきい値より少ない'],
     ['lock', 'ロックアウト（4740）｜なし（1〜数回の誤入力では起きない）｜なし：起きない']])
];
