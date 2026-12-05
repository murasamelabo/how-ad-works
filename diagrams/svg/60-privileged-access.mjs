// 第60章 特権アクセスと LAPS の図（svgfig の型による定義）。中身は diagrams/src/60-privileged-access.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '60-privileged-access-04', title: 'Tier 境界と特権アクセス保護コンポーネントの対応', message: 'Tier 0・1・2 の境界に、4つの保護コンポーネントを重ねる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'old', title: 'AD の Tier 境界', icon: 'layers', nodes: [
        { id: 't0', title: 'Tier 0', detail: 'コントロール プレーン（DC・AD CS・\nID同期・仮想化・\nバックアップ・\nTier 0 PAW）', icon: 'crown' },
        { id: 't1', title: 'Tier 1', detail: '業務サーバー・データ基盤', icon: S },
        { id: 't2', title: 'Tier 2', detail: '一般業務端末・ユーザー環境', icon: 'monitor' }] },
      { id: 'new', title: '特権アクセス保護コンポーネント', icon: 'shield-check', nodes: [
        { id: 'cp', title: 'PAW（クリーンソース）', detail: '接続元端末の信頼水準を分離', icon: 'monitor' },
        { id: 'mp', title: 'JIT（期限付き所属）', detail: '特権を持つ時間を限定', icon: 'clock' },
        { id: 'ua', title: 'Protected Users', detail: 'NTLM拒否・キャッシュ防止・TGT短縮', icon: 'users' },
        { id: 'dw', title: 'JEA', detail: '実行できる操作範囲を限定', icon: 'terminal' }] }
    ], links: [{ from: 't0', to: 'cp' }, { from: 't0', to: 'mp' }, { from: 't0', to: 'ua' }, { from: 't1', to: 'dw' }] }] },

  { id: '60-privileged-access-18', title: '管理者グループの外にあるコントロール プレーンへの能力', message: '管理者グループの所属に現れない能力も、コントロール プレーンへ届く',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'cap', title: '管理者グループの外にある能力', icon: 'key-round', nodes: [
        { id: 'c1', title: 'DC の OS/NTDS/LSASS', detail: 'IDと認証結果を制御できる', icon: S },
        { id: 'c2', title: 'DC のハイパーバイザー\nVM コンソール／エクスポート', detail: 'ゲストのOS・メモリー・ディスクを制御できる', icon: 'cpu' },
        { id: 'c3', title: 'DC のバックアップ／復元／暗号鍵', detail: '認証データベースと過去の秘密を扱える', icon: 'database' },
        { id: 'c4', title: 'GPO／SYSVOL／OU へのリンク', detail: '特権エンドポイントへスクリプトや\nセキュリティ ポリシーを適用できる', icon: 'file-text' },
        { id: 'c5', title: 'PKI の発行・マッピングテンプレート', detail: '認証可能なIDを生成・\n対応付けできる場合がある', icon: 'file-badge' },
        { id: 'c6', title: '特権グループのメンバー／\nACL／所有者', detail: '権利の取得者と再委任を変更できる', icon: 'users' },
        { id: 'c7', title: 'LAPS のパスワードの読取／復号', detail: '該当デバイスのローカル管理者や\nDSRMへ入れる', icon: 'key-round' },
        { id: 'c8', title: '同期／ID 管理／\nサービスの自動化', detail: '別のIDの基盤（プレーン）へ\n権限を伝える場合がある', icon: 'refresh-cw' }] },
      { id: 'tgt', title: '能力が届く先', icon: 'crown', nodes: [
        { id: 'cp', title: 'コントロール プレーン', detail: 'コントロール プレーン\nアクセス制御のすべて', icon: 'crown', tone: 'ng' }] }
    ], links: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'].map(c => ({ from: c, to: 'cp' })) }] },

  { id: '60-privileged-access-01', title: 'クリーンソースとコントロール プレーンへの管理経路', message: 'PAW からコントロール プレーンへは JIT・JEA で制限し、一般端末からは変更させない',
    caption: '上段は PAW からコントロール プレーンへの承認された接続で、必要な権限だけを JIT と JEA で制限する。下段の一般端末やワークロードは、下位の管理権限でコントロール プレーンを変更できてはならない。緑は信頼済みの経路、赤は越えてはならない境界を表す。',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'ok', title: '上位の管理に使う信頼済みの経路', icon: 'shield-check', nodes: [
        { id: 'paw', title: '特権管理端末（PAW）', detail: '専用のIDと端末', icon: 'monitor', tone: 'ok' },
        { id: 'adm', title: 'コントロール プレーン：AD・鍵・DC の管理', detail: '必要な権限だけを使う\nJIT・JEAで制限する', icon: 'crown' }] },
      { id: 'ng', title: '一般の運用：上位の資格情報を持ち込まない', icon: 'ban', nodes: [
        { id: 'wl', title: '一般端末・ワークロード', detail: '日常の業務や運用', icon: 'monitor' },
        { id: 'no', title: '下位の管理権限でコントロール プレーンを\n変更させない', detail: 'GPO・バックアップ・仮想化の管理も確認する\nネットワークを分けるだけでは足りない', icon: 'shield-alert', tone: 'ng' }] }
    ], links: [{ from: 'paw', to: 'adm', label: '承認された接続：最小権限', tone: 'ok' }, { from: 'no', to: 'adm', label: '変更させない', dash: true }] }] },

  { id: '60-privileged-access-05', title: 'クリーンソースの原則と依存先', message: '接続元の信頼の水準は、接続先と同じかそれ以上にする',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'ga', title: '水準がそろった経路', icon: 'shield-check', nodes: [
        { id: 'd1', title: '特権管理端末', detail: '管理対象と同じ水準', icon: 'monitor', tone: 'ok' },
        { id: 'r1', title: '踏み台・中継', detail: '同じ水準で保護', icon: S, tone: 'ok' }] },
      { id: 'gt', title: '依存先', icon: 'crown', nodes: [
        { id: 'tg', title: 'コントロール プレーン', detail: '対象を制御できる主体は\nすべて依存先になる\n依存先を1つ制御されると\n対象も制御される', icon: 'crown' }] },
      { id: 'gb', title: '侵害された一般端末からの経路', icon: 'triangle-alert', nodes: [
        { id: 'd2', title: '侵害された一般端末', detail: '攻撃者が制御している', icon: 'monitor', tone: 'ng' },
        { id: 'r2', title: '踏み台サーバー', detail: '経由して接続する', icon: S },
        { id: 'bad', title: '踏み台を挟んでも危険が残る', detail: '入力・トークン・資格情報の窃取や\nセッション操作', icon: 'shield-alert', tone: 'ng' }] }
    ], links: [{ from: 'd1', to: 'r1', label: '管理セッション' }, { from: 'r1', to: 'tg', label: '接続' }, { from: 'd2', to: 'r2', label: '管理セッション' }, { from: 'r2', to: 'tg', label: '接続' }] }] },

  { id: '60-privileged-access-06', title: 'PAW で使うもの・混ぜないもの', message: 'PAW は特権セッションを張るためだけの端末で、一般用途と混ぜない',
    blocks: [{ type: 'grid', groups: [
      { title: 'PAW で使い、守るもの', tone: 'ok', cols: 3, rowHeight: 130, items: [
        { name: '管理インターフェイス', detail: '許可されたものだけを使う', icon: 'terminal' },
        { name: '端末自体の保護', detail: 'ローカル管理者・ソフトウェア配布・EDR\nファームウェア・Secure Boot・TPM\nディスク暗号化・更新・アプリケーション制御', icon: 'shield-check' },
        { name: 'PAWを管理する主体', detail: 'PAW自体と同等の境界へ置く', icon: 'user-cog' }] },
      { title: '同じ端末で混ぜないもの', tone: 'weak', cols: 4, rowHeight: 120, items: [
        { name: '一般のメール', detail: '攻撃コードが入る\n主な経路', icon: 'mail' },
        { name: '任意のWeb閲覧', detail: '攻撃コードが入る\n主な経路', icon: 'globe' },
        { name: '未承認のアプリケーション', detail: '許可していない\nソフトウェア', icon: 'package' },
        { name: '混ぜると', detail: '特権セッションが\n攻撃の届く範囲に入る', icon: 'triangle-alert' }] }
    ] }] },

  { id: '60-privileged-access-07', title: '期限付きの所属と TGT・トークンの寿命', message: 'TTL 付きの所属は期限で消えるが、期限前に作られたトークンにはグループが残る',
    blocks: [{ type: 'timeline', labelWidth: 260, phases: ['追加', '期限切れ'], phaseLinks: ['TTL'], rows: [
      { title: 'グループの所属', note: 'TTL付きで追加', icon: 'users', spans: [{ title: '所属あり' }, { title: '期限が来ると所属は消える', detail: '削除はどのDCでも即座に効く', tone: 'ng' }] },
      { title: 'TGT', note: 'KDCが発行', icon: 'ticket', spans: [{ title: 'TGT が有効', detail: 'TGTの有効期間は\n残りの所属時間に制限される' }] },
      { title: 'トークン', note: 'サインイン時に作成', icon: 'key-round', spans: [{ title: 'グループあり' }, { title: '所属が消えた後も\nグループが残る', tone: 'warn' }] }
    ] }] },

  { id: '60-privileged-access-08', title: 'JEA エンドポイントの仕組み', message: '公開したコマンドだけが仮想アカウントの権限で動き、実行内容が記録される',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gu', title: '利用者', icon: 'user', nodes: [{ id: 'u', title: '利用者', detail: '管理者ではない\nJEAの利用者グループ', icon: 'user' }] },
      { id: 'ge', title: 'JEA の設定', icon: 'terminal', nodes: [
        { id: 'wn', title: '権限を左右できる者', detail: 'ロール機能・\nセッション構成・\nモジュール・\n実行アカウントを\n変更できる者', icon: 'user-cog', tone: 'ng' },
        { id: 'ep', title: 'JEA エンドポイント', detail: '接続できる主体を限定する\n公開するコマンドと\n引数を制限する\n例：特定のサービスだけ', icon: 'terminal' }] },
      { id: 'gv', title: '実行する権限と記録', icon: 'shield-check', nodes: [
        { id: 'va', title: '仮想アカウント', detail: 'メンバー サーバー：\nAdministrators\nDC：Domain Admins', icon: 'user-cog' },
        { id: 'tr', title: 'トランスクリプト', detail: '接続者と実行した\nコマンドが残る', icon: 'file-text', tone: 'ok' }] }
    ], links: [{ from: 'u', to: 'ep', label: '接続' }, { from: 'ep', to: 'va', label: '実行' }, { from: 'va', to: 'tr', label: '記録' }, { from: 'wn', to: 'ep', dash: true }] }] },

  { id: '60-privileged-access-09', title: '管理操作を制限する4つの仕組み', message: 'PAW は接続元、JIT は時間、JEA は操作、ACL による委任は対象を制限する',
    caption: 'PAW は接続元、JIT は時間、JEA は操作、ACL による委任は対象を制限する。4つは互いに代替ではなく、1つの管理操作に重ねて使う。',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'g4', title: '制限する4つの仕組み', icon: 'filter', nodes: [
        { id: 'pw', title: 'PAW', detail: 'どの安全な接続元から\n管理するか', icon: 'monitor' },
        { id: 'jit', title: 'JIT', detail: 'いつ権限を持つか', icon: 'clock' },
        { id: 'jea', title: 'JEA', detail: 'どのコマンドを\n呼べるか', icon: 'terminal' },
        { id: 'acl', title: 'ACL による委任', detail: 'どのオブジェクトに\n何ができるか', icon: 'lock' }] },
      { id: 'gop', title: '管理者の操作', icon: 'user-cog', nodes: [
        { id: 'op', title: '管理者の操作', detail: '1つの管理操作に\n4つの仕組みを重ねる\n場所・時間・操作・\n対象を別々の軸で制限する\n互いに代替ではない', icon: 'user-cog', tone: 'ok' }] }
    ], links: [{ from: 'pw', to: 'op', label: '接続元' }, { from: 'jit', to: 'op', label: '時間' }, { from: 'jea', to: 'op', label: '操作' }, { from: 'acl', to: 'op', label: '対象' }] }] },

  { id: '60-privileged-access-19', title: 'Protected Users の制限が効く場所', message: 'Protected Users の制限は、端末側と DC 側で分かれて効く',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'ca', title: '端末側（対応する OS のホスト）', icon: 'monitor', nodes: [
        { id: 'a1', title: '資格情報のキャッシュ', detail: '平文やNTOWFなどを\nキャッシュしない', icon: 'key-round' },
        { id: 'a2', title: 'オフライン サインイン', detail: 'キャッシュされたログオン\n検証子を作らない', icon: 'lock' },
        { id: 'an', title: '古い OS のホスト', detail: 'Windows 8.1／\nServer 2012 R2より前では\n同じ保護にならない', icon: 'triangle-alert', tone: 'warn' }] },
      { id: 'gp', title: 'メンバー', icon: 'users', nodes: [{ id: 'pu', title: 'Protected Users\nのメンバー', detail: 'サインイン時に\n制限が働く', icon: 'users' }] },
      { id: 'cb', title: 'DC 側（DFL 2012 R2 以上）', icon: S, nodes: [
        { id: 'b1', title: 'NTLM の制限', detail: 'NTLM認証を拒否する', icon: 'ban' },
        { id: 'b2', title: 'Kerberos の暗号', detail: 'DES／RC4を使えない\nAESの鍵が必要', icon: 'lock-keyhole' },
        { id: 'b3', title: '委任の制限', detail: '制約付き・制約なしの\n委任の対象にならない', icon: 'link' },
        { id: 'b4', title: 'TGT の有効期間', detail: '有効期間と更新の期間が\n240分に固定', icon: 'clock' }] }
    ], links: [{ from: 'pu', to: 'a1', dash: true }, { from: 'pu', to: 'a2', dash: true }, { from: 'pu', to: 'b1', dash: true }, { from: 'pu', to: 'b2', dash: true }, { from: 'pu', to: 'b3', dash: true }, { from: 'pu', to: 'b4', dash: true }] }] }
];
