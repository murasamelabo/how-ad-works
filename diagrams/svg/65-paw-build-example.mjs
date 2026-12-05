// 第65章 PAW の構築例の図（svgfig の型による定義）。図案は work/hardening-2026-12/paw-draft/paw-draft-v2.md の【図案：図75-N】。
const DEV = 'https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-devices';
const INT = 'https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-intermediaries';
const BAS = 'https://learn.microsoft.com/en-us/azure/bastion/bastion-overview';
const SOURCES = {
  '65-paw-build-example-01': [DEV, INT],
  '65-paw-build-example-05': [BAS, DEV],
  '65-paw-build-example-23': [DEV, BAS]
};
const defs = [
  { id: '65-paw-build-example-01', title: '管理の起点と途中の部品は、接続先と同じ層になる', message: '接続先の層を決めるのは置き場所ではなく、資格情報を入力する端末と、途中で触れる部品である',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'out', title: 'Tier 2（枠の外側）', icon: 'layers', weight: 0.8, nodes: [
        { id: 'gen', title: 'Tier 2 の一般の端末', detail: '経路に入れない', icon: 'laptop', tone: 'ng' }] },
      { id: 't0', title: 'Tier 0（枠の内側）', icon: 'shield-check', weight: 1.2, nodes: [
        { id: 'paw', title: 'Tier 0 の PAW', detail: '資格情報を入力する端末', icon: 'monitor-check', tone: 'acc' },
        { id: 'jump', title: '途中の踏み台サーバー', detail: 'Tier 0 の枠の内側に置く', icon: 'server', tone: 'acc' },
        { id: 'dc', title: 'DC', detail: '接続先', icon: 'server', tone: 'acc' },
        { id: 'upd', title: 'Tier 0 の更新サーバー', detail: '途中で触れる部品', icon: 'refresh-cw', tone: 'acc' }] }],
      links: [
        { from: 'paw', to: 'jump', label: '接続', tone: 'acc' },
        { from: 'jump', to: 'dc', label: '接続', tone: 'acc' },
        { from: 'upd', to: 'dc', label: '更新を配る', tone: 'acc' },
        { from: 'gen', to: 'jump', label: '× 経路に入れない', tone: 'ng', dash: true }] }],
    footer: '資格情報を入力する端末と、途中で触れる部品は、接続先の DC と同じ Tier 0 として、枠の内側に置く', footerStrong: true },

  { id: '65-paw-build-example-07', title: 'PAW が満たす6つの防御要件', message: '14の要件を、端末の信頼と、資格情報が通る道に分けて、6つの防御にまとめた見方である',
    blocks: [{ type: 'grid', groups: [
      { title: '端末そのものを信頼できる状態に保つ', cols: 3, rowHeight: 120, items: [
        { name: 'クリーンな起点', detail: 'メールと Web 閲覧は置かない。\n信頼できる媒体と、起動と鍵の保護\n要件表の 1・8・11行', icon: 'package-check' },
        { name: 'ローカルの管理者の剥奪', detail: '標準の利用者で使う。\n特権グループは構成員を固定\n要件表の 2・3行', icon: 'user-x' },
        { name: 'アプリ実行の制御', detail: '許可していないコードを動かさない。\n導入は管理経路だけ\n要件表の 6・7行', icon: 'app-window' }] },
      { title: '特権の資格情報が通る道を狭める', cols: 3, rowHeight: 120, items: [
        { name: '相互のログオン制限', detail: 'PAW と PAW 以外へのログオンを制限。\nローカルの管理者と管理用のアカウントを分け、専用にする\n要件表の 4・12・13行', icon: 'log-in' },
        { name: '通信経路の制限', detail: '受信を遮断し、インターネット\nへの送信も遮断する\n要件表の 5行', icon: 'network' },
        { name: '資格情報の保護', detail: 'Credential Guard、Protected Users、\n接続先に渡さない RDP、強い認証\n要件表の 9・10行', icon: 'key-round' }] },
      { title: '6つを保ち続ける運用', cols: 1, rowHeight: 70, items: [
        { name: '端末を管理し、状態を確かめ続ける', detail: '要件表の 14行。6つの防御のどれにも共通し、状態が崩れた端末を特権の管理から外す', icon: 'activity' }] }] }],
    footer: '6つは、要件表の14行を防ぐ対象ごとにまとめた見方である。構成ごとに満たす範囲は異なるため、3.1節の突き合わせで確かめる' },

  { id: '65-paw-build-example-08', title: 'PAW の2つの例と、Intune で構成する PAW をオンプレミス管理に統合する経路', message: 'PAW を作る例は2つで、どちらも物理的な端末である。例2の PAW をオンプレミスの AD の管理にも使う経路が、Azure Bastion である',
    caption: 'PAW を作る例は2つで、どちらも物理的な端末である。例2の PAW をオンプレミスの AD の管理にも使う経路が、Azure Bastion である',
    blocks: [
      { type: 'matrix', labelWidth: 170, rowHeight: 56,
        columns: [
          { title: 'PAW の例1（GPO で構成する PAW）', icon: 'building-2' },
          { title: 'PAW の例2（Intune で構成する PAW）', icon: 'cloud' }],
        rows: [
          { title: '守る特権', cells: ['オンプレミスの AD の管理者（Tier 0）', 'Entra ID と Azure、Microsoft のクラウド サービスの管理者'] },
          { title: '端末の所属', cells: ['AD に参加。GPO で管理', 'Entra 参加。Intune で管理'] },
          { title: '接続を限定する仕組み', cells: ['ログオン制限と通信の遮断', '準拠した PAW と条件付きアクセス'] },
          { title: '経由する先', cells: ['DC へ直接', '管理ポータル'] },
          { title: '物理端末', cells: [
            { title: '物理的な端末', detail: 'クリーン キーボードの原則', tone: 'ok' },
            { title: '物理的な端末', detail: '仮想マシンやリモートのデスクトップにしない', tone: 'ok' }] },
          { title: '前提と代償', cells: ['クラウドに依存しない', '例1の PAW とは別の端末にする'] }] },
      { type: 'matrix', labelWidth: 170, rowHeight: 56, gapAfter: 20,
        columns: [{ title: '統合の経路（Azure Bastion と管理用サーバー）', icon: 'server' }],
        rows: [
          { title: '守る特権', cells: ['オンプレミスの AD（PAW の例ではない。例2の Intune で構成する PAW を管理にも使う）'] },
          { title: '物理端末', cells: [{ title: '例2の物理的な PAW を使う', detail: '仮想マシンやリモートのデスクトップにしない', tone: 'ok' }] },
          { title: '接続を限定する仕組み', cells: ['PIM と条件付きアクセス'] },
          { title: '経由する先', cells: ['Bastion と管理用サーバー'] },
          { title: '前提と代償', cells: [
            { title: 'Intune で構成する PAW とクラウド側の管理ロール（CA・Intune・PIM・Azure）も AD の Tier 0 になる', detail: '管理用サーバーも Tier 0 になる', tone: 'warn' }] }] }],
    footer: '例1と例2は別の物理的な端末にする。統合の経路は、例1の PAW から DC へ入る経路を残したうえで足す' },

  { id: '65-paw-build-example-09', title: 'Intune で構成する PAW から Tier 0 を管理するときのアカウント分離', message: 'クラウド専用のアカウントと Tier 0 のアカウントは分ける。AD の TGT を求めるのは、PAW ではなく管理用サーバーである',
    caption: 'クラウド専用のアカウントと、同期しない Tier 0 のアカウントは、別のアカウントとして保護する。AD の TGT を求めるのは、PAW ではなく管理用サーバーである',
    blocks: [
      { type: 'topology', gap: 140, groups: [
        { id: 'cl', title: 'Entra ID', icon: 'cloud', weight: 1.2, nodes: [
          { id: 'cadm', title: 'クラウド専用の\n管理用アカウント', detail: 'PIM の適格な\n割り当て', icon: 'user-round' },
          { id: 'sync', title: '同期しない', detail: 'AD の特権アカウント\nは同期しない', icon: 'unlink', tone: 'ng' }] },
        { id: 'pawg', title: 'Intune で構成する PAW（物理端末）', icon: 'monitor-check',         weight: 1.6, nodes: [
          { id: 'paw', title: 'PAW', detail: 'Entra 参加\nAD のコンピューター\nアカウントはない\nTier 0 のパスワードを\n入力する端末', icon: 'monitor-check', tone: 'acc' }] },
        { id: 'op', title: 'AD の Tier 0（認証と管理の先）',         icon: 'building-2', weight: 1.5, nodes: [
          { id: 'mgmt', title: '管理用サーバー', detail: 'Bastion の接続先\nAD に参加し、コンピューター\nアカウントがある', icon: 'server', tone: 'acc' },
          { id: 'dc', title: 'DC（KDC）', detail: 'TGT を発行する', icon: 'server', tone: 'acc' }] }],
        links: [
          { from: 'cadm', to: 'paw', label: 'サインイン' },
          { from: 'paw', to: 'mgmt', label: 'Bastion 経由', tone: 'acc' },
          { from: 'paw', to: 'dc', label: '× TGT なし', tone: 'ng', dash: true },
          { from: 'mgmt', to: 'dc', label: 'TGT を求める', tone: 'acc' }] },
      { type: 'grid', groups: [
        { title: '最初に入れる保護', cols: 2, rowHeight: 76, items: [
          { name: 'ログオンを拒否する GPO', detail: '下位の層の端末で、Tier 0 の管理者の\nログオンを拒否する', icon: 'ban' },
          { name: 'Protected Users', detail: 'NTLM を使えず、Kerberos に限る。\n接続元の制限には使わない', icon: 'shield-check' }] },
        { title: '接続元の端末の制限：最初の保護の上に重ねる', cols: 2, rowHeight: 96, items: [
          { name: '認証ポリシーとサイロ（今から入れる場合）', detail: 'TGT を求める管理用サーバーを許可に入れる。\nPAW には AD のコンピューター アカウントがないので、\nPAW 自体を許可の対象にしない', icon: 'file-lock', tone: 'warn' },
          { name: 'ファイアウォールと IPsec（以前からの環境）', detail: '管理通信の接続元を限定する。\n管理用サーバーを、許可の対象に含める', icon: 'network' }] }] }],
    footer: '保護を緩めず、成立を試験環境で確かめる。成立しない組み合わせは採らず、例1の PAW から管理する', footerStrong: true },

  { id: '65-paw-build-example-02', title: 'PAW の OU と、リンクする GPO', message: 'リンクの順序は、数字が小さいほど優先される。ベースラインは最後にリンクし、最も低い優先度に置く',
    blocks: [{ type: 'nest', boxes: [
      { title: 'ドメイン', icon: 'globe', items: [
        [{ title: 'Tier Model Administration', icon: 'folder-tree', items: [
          { title: 'Tier 0', icon: 'shield-check', items: [
            [{ title: 'Tier 0 PAW Devices', detail: 'PAW の端末。リンクの順序は、公開リポジトリの GPO がなければ 1 から 9。あれば 2 から 10', icon: 'monitor-check', items: [
              { title: 'Account Restrictions', detail: '公開リポジトリの GPO（ある場合）。先にリンク済みで、順序 1。以降の GPO は 1つずつ後ろにずれる', icon: 'file-lock', tone: 'warn' },
              [{ title: 'T0-PAW-LAPS', detail: '順序 1（公開リポジトリあり：2）\n段階2' }, { title: 'T0-PAW-BitLocker', detail: '順序 2（公開リポジトリあり：3）\n段階2' }, { title: 'T0-PAW-Update', detail: '順序 3（公開リポジトリあり：4）\n段階2' }],
              [{ title: 'T0-PAW-LocalGroups', detail: '順序 4（公開リポジトリあり：5）\n段階3' }, { title: 'T0-PAW-Logon', detail: '順序 5（公開リポジトリあり：6）\n段階4' }, { title: 'T0-PAW-Network', detail: '順序 6（公開リポジトリあり：7）\n段階5' }],
              [{ title: 'T0-PAW-AppControl', detail: '順序 7（公開リポジトリあり：8）\n段階6' }, { title: 'T0-PAW-Credentials', detail: '順序 8（公開リポジトリあり：9）\n段階7' }, { title: 'T0-PAW-Baseline', detail: '順序 9（公開リポジトリあり：10）\n段階8。最も低い優先度', tone: 'acc' }]] }],
            [{ title: 'Tier 0 Accounts', icon: 'users' }, { title: 'Tier 0 Groups', icon: 'users' },
              { title: 'Tier 0 Servers', detail: '接続先用の GPO を DC の OU とともにリンクする', icon: 'server', items: [
                { title: 'T0-Target-RestrictedAdmin', detail: '段階7', tone: 'acc' }] }]] }] }],
        [{ title: 'Domain Controllers', detail: '接続先用の GPO を Tier 0 Servers とともにリンクする', icon: 'server', items: [
          { title: 'T0-Target-RestrictedAdmin', detail: '段階7', tone: 'acc' }] }]] }] }],
    footer: 'リンクの順序は、数字が小さいほど優先度が高い。重なる設定では、段階2から段階7の GPO の値が、ベースラインに勝つ。\nT0-Target-RestrictedAdmin は、PAW の OU ではなく接続先の DC の OU と Tier 0 Servers にリンクする' },

  { id: '65-paw-build-example-20', title: '段階1で作る置き場所と役割分担', message: '4つの OU に、アカウント、2つのグループ、PAW の端末、サーバーを置く',
    blocks: [{ type: 'topology', gap: 50, groups: [
      { id: 'acc', title: 'Tier 0 Accounts', icon: 'folder', nodes: [
        { id: 'adm', title: '管理用のアカウント', detail: 'adm-t0-…\nAD を管理する', icon: 'user' }] },
      { id: 'grp', title: 'Tier 0 Groups', icon: 'folder', weight: 1.1, nodes: [
        { id: 'pu', title: 'PAW Users', detail: 'PAW にサインインして\nAD を管理する管理者', icon: 'users', tone: 'ok' },
        { id: 'pd', title: 'PAW Devices', detail: 'PAW の端末を見分ける\nコンピューター用のグループ', icon: 'users' }] },
      { id: 'dev', title: 'Tier 0 PAW Devices', icon: 'folder', nodes: [
        { id: 'paw', title: 'PAW の端末', detail: 'GPO のリンクと\nOU の変更は\nTier 0 の管理者だけ\nオブジェクトの作成は\n管理者と参加用の\nアカウントだけ', icon: 'laptop', tone: 'warn' }] },
      { id: 'srv', title: 'Tier 0 Servers', icon: 'folder', nodes: [
        { id: 'sv', title: 'Tier 0 のサーバー', detail: '管理用サーバーなど\nTier 0 の接続先を置く', icon: 'server' }] }],
      links: [
        { from: 'adm', to: 'pu', label: '入れる' }] }],
    footer: 'Tier 0 の管理者のアカウントは PAW Users に入れる。PAW のコンピューター アカウントは、段階2で PAW Devices に入れる' },

  { id: '65-paw-build-example-10', title: '段階2・段階3：端末の土台と、ローカルの管理者の固定', message: '端末の保護で端末を信頼でき、ローカルの管理者を固定して制御できる者を限定する',
    caption: '端末の保護で端末を信頼でき、ローカルの管理者を固定して制御できる者を限定する',
    blocks: [{ type: 'compare', panels: [
      { title: '段階2：端末を守る', sub: '信頼できる媒体から入れた Windows 11 Enterprise', flow: [
        { title: 'Secure Boot と TPM 2.0 に対応', detail: '仮想化ベースのセキュリティも使える端末', icon: 'cpu', label: '起動を守る' },
        { title: 'BitLocker で暗号化', detail: '回復情報は AD DS に保存する', icon: 'hard-drive', label: 'ディスクを守る' },
        { title: 'Windows LAPS でパスワードを管理', detail: '復号できる主体は Domain Admins（Tier 0 の管理者）', icon: 'key-round' }],
        result: { title: '持ち出しと改ざんに備える', detail: '保守と、DC に届かないときの入口に使う\nローカルの管理者も用意' } },
      { title: '段階3：ローカルの管理者を固定する', sub: 'GPO の Local Group で構成員を決める', flow: [
        { title: '有効なメンバーは WLapsAdmin だけ', detail: 'Administrators には、無効な組み込みの\nAdministrator も残る', icon: 'users', label: '固定する' },
        { title: '7つの特権グループを空にする', detail: 'Backup Operators、Power Users など', icon: 'user-x', label: '昇格を断つ' },
        { title: 'PAW Users は標準の利用者', detail: 'トークンに Administrators が入らず、自分の権限では\n管理者にならない。昇格の自動拒否は段階7', icon: 'user-round', tone: 'ok' }],
        result: { title: 'PAW を制御できる者が見える', detail: '構成員が増えて見えなくなるのを防ぐ' } }] }],
    footer: '構成員を固定する前に、ローカルの管理者でサインインできることを確かめる。この経路が戻し方になる。\nこの時点の UAC は既定のままで、昇格の画面に WLapsAdmin の資格情報を入れれば昇格できる' },

  { id: '65-paw-build-example-11', title: '段階4：ログオンできる利用者と端末を双方向に限定する', message: '特権グループの許可を PAW に限り、一般端末では特権グループを拒否する',
    blocks: [{ type: 'compare', panels: [
      { title: 'PAW では、特権グループだけを許可する', sub: '許可の側：Allow log on locally と TGT の要求元', flow: [
        { title: 'Allow log on locally', detail: 'PAW Users と Administrators だけにする', icon: 'log-in', label: '重ねる' },
        { title: '認証ポリシーとサイロ', detail: 'TGT を得られる端末を、PAW の資産グループに限る', icon: 'file-lock', label: '監査から強制へ' },
        { title: 'Tier 0 の管理者のアカウント', detail: 'PAW と Tier 0 の機器だけで使える', icon: 'shield-check', tone: 'ok' }],
        result: { ok: true, title: 'PAW の利用者はログオンできる', detail: '一般の利用者はできない' } },
      { title: '一般端末と下位サーバーでは、特権グループを拒否する', sub: '拒否の側：下位の層の端末とサーバー', flow: [
        { title: '拒否の GPO（Account Restrictions）', detail: '下位の層で、Tier 0 の管理グループのログオンを拒否する', icon: 'ban', label: '適用する' },
        { title: '一般の端末と下位のサーバー', detail: 'Tier 0 の資格情報を置かない', icon: 'laptop', tone: 'ng', label: '例外' },
        { title: 'DC を管理する PAW の OU', detail: '拒否の GPO をリンクしない', icon: 'monitor-check', tone: 'ok' }],
        result: { ok: false, title: 'Tier 0 の管理者は拒否される', detail: 'イベントが残る' } }] }],
    footer: 'DC を管理する PAW は、拒否の GPO がリンクされていない OU に置く。PAW 自体では、自分の層以外の管理グループを拒否する' },

  { id: '65-paw-build-example-03', title: 'PAW が接続できる先と、遮断するもの', message: 'PAW は DC と Tier 0 の管理の対象などにだけ送信でき、インターネットへの送信と、すべての端末からの受信は遮断される',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ext', title: '遮断する相手', icon: 'ban', nodes: [
        { id: 'net', title: 'インターネット', detail: '× 送信を遮断', icon: 'globe', tone: 'ng' },
        { id: 'seg', title: 'すべての端末', detail: 'からの受信を遮断', icon: 'network', tone: 'ng' }] },
      { id: 'pawg', title: 'PAW', icon: 'monitor-check', nodes: [
        { id: 'paw', title: 'PAW', detail: '遮断の本体は、\nファイアウォール\nプロキシの設定は補助', icon: 'monitor-check', tone: 'acc' }] },
      { id: 'al', title: '送信できる先', icon: 'shield-check', nodes: [
        { id: 'dc', title: 'DC', icon: 'server' },
        { id: 'tgt', title: 'Tier 0 の管理の対象', icon: 'server-cog' },
        { id: 'upd', title: '更新サーバー', icon: 'refresh-cw' },
        { id: 'crl', title: '失効情報の配布元', icon: 'file-badge' },
        { id: 'dns', title: 'DNS（53）／DHCP', detail: '名前解決とアドレスの取得', icon: 'network' }] }],
      links: [
        { from: 'paw', to: 'dc', label: '送信を許可', tone: 'ok' },
        { from: 'paw', to: 'tgt', label: '送信を許可', tone: 'ok' },
        { from: 'paw', to: 'upd', label: '送信を許可', tone: 'ok' },
        { from: 'paw', to: 'crl', label: '送信を許可', tone: 'ok' },
        { from: 'paw', to: 'dns', label: '送信を許可', tone: 'ok' },
        { from: 'paw', to: 'net', label: '× 送信しない', tone: 'ng', dash: true },
        { from: 'seg', to: 'paw', label: '× 受信しない', tone: 'ng', dash: true }] }],
    footer: '遮断の本体はファイアウォールである。プロキシの設定は、利用者が誤って外部を開いたときに失敗させる補助', footerStrong: true },

  { id: '65-paw-build-example-12', title: '段階6：アプリ制御の許可対象と、強制への移行', message: '既定の規則を PAW に合わせて狭め、監査で確かめてから強制に切り替える',
    blocks: [
      { type: 'grid', groups: [{ title: '既定の規則を、PAW に合わせて直す', cols: 3, rowHeight: 92, items: [
        { name: 'Program Files の実行ファイル', detail: '許可の規則はそのまま。\nEdge を拒否する規則を足す', icon: 'folder-check' },
        { name: '署名されたパッケージ アプリ', detail: '規則を削り、管理に要る\nアプリだけを許可する', icon: 'package' },
        { name: 'Administrators', detail: 'すべてのファイルを許可する\n規則を残す。WLapsAdmin が使う', icon: 'users' }] }] },
      { type: 'steps', numbered: true, steps: [
        { title: '規則を作る', detail: 'Application Identity を\n自動起動にし、4種類の\n既定の規則を作る' },
        { title: '監査のみで配る', detail: 'Enforcement を\nAudit only にして\nリンクする' },
        { title: '3つのログを見る', detail: '8003 と 8006 と 8021。\n要るツールが出なく\nなるまで直す' },
        { title: '強制に切り替える', detail: 'Enforce rules にする。\n更新と復旧は試験で\n確かめる', tone: 'ok' }] }],
    footer: '強制で管理のツールが動かなくなったら、Audit only に戻して配り直す。この例は DLL の規則を使わない（より強い制御は App Control for Business）' },

  { id: '65-paw-build-example-13', title: '段階7：資格情報を端末と接続先で多重に守る', message: '入力、端末、接続先のどこで盗まれても使えないように、保護を重ねる',
    blocks: [{ type: 'topology', gap: 125, groups: [
      { id: 'in', title: '入力と認証', icon: 'key-round', weight: 1.1, nodes: [
        { id: 'card', title: 'スマート カードを必須にする', detail: 'ドメインのアカウントの\nPAW へのサインインに要る', icon: 'credit-card' },
        { id: 'pu', title: 'Protected Users', detail: 'NTLM を使えない\n1人ずつ入れて確かめる', icon: 'shield-check' }] },
      { id: 'dev', title: 'PAW の端末', icon: 'monitor-check', weight: 1.1, nodes: [
        { id: 'cg', title: 'Credential Guard', detail: '仮想化ベースのセキュリティで\n資格情報を隔離する', icon: 'lock', tone: 'acc' },
        { id: 'rdp', title: 'RDP の方式を指定', detail: 'mstsc /restrictedAdmin\n併用するときは\n/remoteGuard', icon: 'terminal' },
        { id: 'uac', title: '標準の利用者の\n昇格を自動拒否', detail: 'UAC の設定を 0 にする。\n保守は WLapsAdmin で\n入り直す', icon: 'ban' }] },
      { id: 'dst', title: '接続先（DC）', icon: 'server', weight: 1.1, nodes: [
        { id: 'ra', title: 'Restricted Admin', detail: '基本の方式。接続先の\n管理者のグループで入る', icon: 'user-round', tone: 'ok' },
        { id: 'rcg', title: 'Remote Credential Guard', detail: 'Kerberos だけ。接続先に\n資格情報を渡さない', icon: 'shield-check' }] }],
      links: [
        { from: 'card', to: 'cg', label: 'サインイン' },
        { from: 'rdp', to: 'ra', label: '方式を選ぶ', tone: 'ok' },
        { from: 'rdp', to: 'rcg', label: '併用する場合', dash: true }] }],
    footer: 'ローカルの管理者（WLapsAdmin）は、カードの必須の対象から除かれる。DC に届かないときに、コンソールでのサインインに使える' },

  { id: '65-paw-build-example-14', title: '段階8：ベースラインの優先順位と、保守経路の分離', message: 'ベースラインは最も低い優先度に置き、PAW の保守はローカルの管理者（WLapsAdmin）、AD の管理は管理用のアカウントで行う',
    blocks: [{ type: 'compare', panels: [
      { title: 'GPO のリンクの優先順位', sub: '数字が小さいほど優先度が高い', flow: [
        { title: 'Account Restrictions（公開リポジトリを使った場合）', detail: '先にリンク済みで、リンクの順序 1\n段階の GPO は、1つずつ後ろにずれる', icon: 'file-lock', tone: 'warn', label: '続けてリンクする' },
        { title: '段階2から段階7の GPO', detail: 'LAPS、BitLocker、ログオン、通信など\nリンクの順序 1 から 8（公開リポジトリあり：2 から 9）', icon: 'file-lock', label: '値が勝つ' },
        { title: 'T0-PAW-Baseline', detail: 'リンクの順序 9（公開リポジトリあり：10）。最も低い優先度\nコンピューターの設定だけを取り込む', icon: 'file-check', tone: 'acc', label: '確かめる' },
        { title: 'gpresult で適用を確認', detail: '段階ごとの値が変わっていないこと', icon: 'search-check' }],
        result: { title: '重なる設定は段階の GPO が勝つ', detail: 'BitLocker と Credential Guard は\nベースラインから取り込まない' } },
      { title: '更新と保守の経路', sub: 'PAW と同じ層の仕組みで続ける', flow: [
        { title: '通常の保守', detail: 'パスワードを復号し、コンソールの\nWLapsAdmin で入り直す。使った後に更新', icon: 'wrench', label: '届かないとき' },
        { title: 'DC に届かないとき', detail: '2台目の PAW でパスワードを復号し、\n届かない PAW のコンソールからサインインする', icon: 'key-round', label: '回復が要るとき' },
        { title: 'BitLocker の回復', detail: 'Tier 0 の管理者が回復パスワードを読み、\nPAW の回復画面に入力する', icon: 'hard-drive', label: '管理するとき' },
        { title: 'AD の管理', detail: '管理用のアカウントで行う。\nPAW の上では標準の利用者', icon: 'shield-check' }],
        result: { title: '更新は Tier 0 用の更新サーバー', detail: '一般の端末用とは分ける' } }] }],
    footer: '侵害の疑いがある PAW は修理せず、クリーンな媒体から作り直す' },

  { id: '65-paw-build-example-04', title: '例2の入口：準拠した PAW だけが管理ポータルに入れる', message: '特権ロールの利用者が管理ポータルに入れるのは、準拠した PAW から、強い認証を満たしたときだけである',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'who', title: 'サインインする側', icon: 'user-round', weight: 1.1, nodes: [
        { id: 'adm', title: 'クラウド専用の\n管理者のアカウント', detail: '特権ロールの利用者', icon: 'user-round' },
        { id: 'paw', title: 'PAW', detail: 'Entra 参加、Intune 準拠\nPAW の目印', icon: 'monitor-check', tone: 'ok' },
        { id: 'gen', title: '一般の端末', detail: '準拠した端末を含む', icon: 'laptop', tone: 'ng' },
        { id: 'bg', title: '緊急用アカウント', detail: 'ポリシーから除外する', icon: 'life-buoy', tone: 'warn' }] },
      { id: 'gate', title: '接続の確認', icon: 'shield-check', weight: 1.1, nodes: [
        { id: 'ca', title: '条件付きアクセス', detail: '準拠\nデバイスのフィルター\n認証強度', icon: 'shield-check' },
        { id: 'pim', title: 'PIM', detail: '特権ロールを有効化する', icon: 'timer' }] },
      { id: 'pt', title: '管理ポータル', icon: 'layout-dashboard', weight: 0.8, nodes: [
        { id: 'portal', title: '管理ポータル', icon: 'layout-dashboard' }] }],
      links: [
        { from: 'adm', to: 'paw', label: '使う' },
        { from: 'paw', to: 'ca', label: '準拠した PAW', tone: 'ok' },
        { from: 'gen', to: 'ca', label: '× 入れない', tone: 'ng', dash: true, dy: 0 },
        { from: 'ca', to: 'pim', label: '条件を満たす' },
        { from: 'pim', to: 'portal', label: '有効化済み' },
        { from: 'bg', to: 'portal', label: '別の経路', tone: 'warn', dash: true, dy: 0 }] }],
    footer: '準拠した PAW 以外の端末からは、同じ利用者でも管理ポータルに入れない。緊急用アカウントだけは、別の経路でサインインできる' },

  { id: '65-paw-build-example-15', title: '段階9・段階10：クラウド専用の特権アカウントと PAW の登録', message: '特権ロールはクラウド専用のアカウントに集め、PAW は目印を付けて登録する',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'acc', title: 'アカウント（段階9）', icon: 'users', weight: 1.1, nodes: [
        { id: 'adm', title: 'クラウド専用の\n管理用アカウント', detail: 'PIM の適格な割り当て\n常に有効な役割は持たない', icon: 'user-round', tone: 'ok' },
        { id: 'bg', title: '緊急用アカウント', detail: '2つ以上。通常と\n別の方式', icon: 'life-buoy' },
        { id: 'onp', title: '同期した AD のアカウント', detail: '特権ロールを与えない', icon: 'user-x', tone: 'ng' }] },
      { id: 'dev', title: '端末の登録（段階10）', icon: 'monitor-check', weight: 1.1, nodes: [
        { id: 'ap', title: 'Autopilot', detail: '利用者の種類は Standard', icon: 'rocket' },
        { id: 'join', title: 'Entra 参加と Intune 登録', detail: '参加は PAW の利用者だけ\nローカルの管理者は None', icon: 'monitor-check', tone: 'acc' },
        { id: 'tag', title: 'PAW の目印', detail: 'extensionAttribute1 などの\nデバイス属性', icon: 'tag' }] },
      { id: 'ca', title: '端末の判定', icon: 'shield-check', weight: 1.0, nodes: [
        { id: 'grp', title: '端末の動的グループ', detail: '構成プロファイルの割り当て先', icon: 'layers' },
        { id: 'flt', title: 'デバイスのフィルター', detail: '目印で PAW を見分ける', icon: 'filter' }] }],
      links: [
        { from: 'ap', to: 'join', label: '初期構成' },
        { from: 'join', to: 'tag', label: '目印を設定' },
        { from: 'tag', to: 'flt', label: '評価される', tone: 'acc' },
        { from: 'join', to: 'grp', label: '割り当て' }] }],
    footer: 'デバイスのフィルターが属性を評価できるのは、Intune が管理している端末、準拠している端末、ハイブリッド参加の端末だけ' },

  { id: '65-paw-build-example-16', title: '段階11・段階12：準拠判定と条件付きアクセスの多段の制御', message: '端末の準拠、PAW の目印、認証強度の3段を通った特権ロールだけが入れる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '特権ロールでサインイン', detail: '対象は、特権の\nディレクトリの役割と\n4つの管理ポータル' },
      { title: '端末が準拠している', detail: 'Intune の準拠性ポリシー\nDefender の端末のリスクが\n低いこと' },
      { title: 'PAW の目印がある', detail: 'デバイスのフィルターで\n目印を持たない端末を\nブロックする' },
      { title: '認証強度を満たす', detail: 'FIDO2 など、フィッシングに\n強い方式を求める' },
      { title: '管理ポータルに入る', detail: '準拠した PAW だけが\n到達できる', tone: 'ok' }],
      responsesTitle: '満たさないとき',
      responses: [null,
        { title: '入れない', detail: '準拠でない端末は\nブロックされる', tone: 'ng' },
        { title: '入れない', detail: '準拠した一般端末も\nブロックされる', tone: 'ng' },
        { title: '入れない', detail: 'パスワードと MFA だけでは\n足りない', tone: 'ng' },
        { title: 'レポート専用で確認', detail: 'サインインのログで影響を\n確かめてから有効にする', tone: 'warn' }] }],
    footer: '緊急用アカウントは、ブロックと制限のポリシーから除外する。レガシ認証は、管理者に対してブロックする' },

  { id: '65-paw-build-example-05', title: 'Bastion の形の経路と、各所で効く制御',   message: 'Intune で構成する PAW から DC までの経路のどこで、どの制御が効くかを示す',
    caption: 'Intune で構成する PAW から DC までの経路のどこで、どの制御が効くかを示す',
    blocks: [            { type: 'topology', gap: 125, groups: [
        { id: 'g1', title: 'Intune で構成する PAW',         icon: 'monitor-check', weight: 1.6, nodes: [
          { id: 'paw', title: 'PAW', detail: '物理端末\nIntune 準拠\nEntra 参加', tone: 'acc' }] },
      { id: 'g2', title: 'Entra ID の確認', icon: 'shield-check', weight: 1.4, nodes: [
        { id: 'ca', title: '管理ポータルの\n条件付きアクセス', detail: '準拠した PAW と\nMFA を求める' },
        { id: 'pim', title: 'PIM', detail: 'Bastion の役割を\n有効化する' }] },
      { id: 'g3', title: 'Azure', icon: 'cloud', weight: 1.3, nodes: [
        { id: 'bast', title: 'Azure Bastion', detail: 'portal から開き、\nRDP を中継する' },
        { id: 'mgmt', title: '管理用サーバー', detail: 'NSG で通信を\n制限する\nDC の操作は\nRSAT と RDP', tone: 'acc' }] },
      { id: 'g4', title: 'オンプレミス', icon: 'building-2', weight: 1.3, nodes: [
        { id: 'dc', title: 'DC', detail: 'AD の認証で、\nTier 0 の\nアカウントを確かめる', tone: 'acc' }] }],
      links: [
        { from: 'paw', to: 'ca', label: 'サインイン', n: 1 },
        { from: 'ca', to: 'pim', label: '有効化', n: 2 },
        { from: 'pim', to: 'bast', label: '開く', n: 3 },
        { from: 'bast', to: 'mgmt', label: 'RDP', n: 4 },
        { from: 'mgmt', to: 'dc', label: 'VPN など', n: 5 }] }],
    footer: '藍色の枠は、Tier 0 として守る範囲：Intune で構成する PAW、管理用サーバー、DC。条件付きアクセス、PIM、Intune、Azure の所有者などを変えられる役割も Tier 0 に入る' },

  { id: '65-paw-build-example-23', title: 'PAW 用 OU と Tier 0 管理用サーバー OU の GPO・LAPS 分離', message: '受信 RDP と Remote Desktop Users の要件が異なるため、専用 GPO と個別の LAPS 権限へ分ける',
    caption: '受信 RDP と Remote Desktop Users の要件が異なるため、専用 GPO と個別の LAPS 権限へ分ける',
    blocks: [{ type: 'matrix', labelWidth: 260, rowHeight: 84,
      columns: [
        { title: 'OU=Tier 0 PAW Devices（PAW 端末）', icon: 'monitor-check', tone: 'acc' },
        { title: 'OU=Tier 0 Servers（Tier 0 管理用サーバー）', icon: 'server', tone: 'acc' }],
      rows: [
        { title: '対象 OU と\n配置する機器', cells: [
          { title: 'オンプレミス管理用の物理 PAW', detail: 'OU=Tier 0 PAW Devices に配置し、\n認証ポリシーの許可範囲（PAW Devices）へ入れる' },
          { title: 'Azure Bastion 経由の Tier 0 管理用サーバー', detail: 'OU=Tier 0 Servers（公開リポジトリでは OU=Tier 0 Member Servers）に\n配置し、認証ポリシーの許可範囲へ入れる' }] },
        { title: 'リンクする GPO', cells: [
          { title: 'T0-PAW-* の GPO 群をリンク', detail: 'T0-PAW-LAPS から T0-PAW-Baseline まで\nPAW 専用の 9 つの GPO を順に適用する', tone: 'acc' },
          { title: '管理用サーバー専用 GPO ＋ T0-Target-RestrictedAdmin', detail: 'T0-PAW-* はリンクせず、LAPS の設定を入れた専用 GPO と\nDisableRestrictedAdmin = 0 の接続先 GPO を適用する', tone: 'warn' }] },
        { title: '受信 RDP と\n通信制御', cells: [
          { title: '受信 RDP を全面遮断', detail: 'すべての端末からの受信をファイアウォールで遮断し、\n送信も DC と管理対象に限定する', tone: 'ng' },
          { title: 'Bastion サブネットからの受信 RDP のみ許可', detail: 'AzureBastionSubnet からの TCP 3389 のみを NSG と FW で許可し、\n送信は DC と管理対象に限定する', tone: 'ok' }] },
        { title: 'Remote Desktop\nUsers とログオン', cells: [
          { title: 'Remote Desktop Users は空にする', detail: 'Allow log on locally を PAW Users と Administrators のみとし、\nRDP でのログオンは許可しない', tone: 'ng' },
          { title: 'Tier 0 管理者グループのみを登録する', detail: 'Remote Desktop Users と RDP ログオン許可に\nTier 0 管理者のみを登録し、Tier 0 以外のログオンは拒否する', tone: 'ok' }] },
        { title: 'Windows LAPS の\n権限委任', cells: [
          { title: 'PAW 用 OU へ LAPS の権限を設定', detail: 'OU=Tier 0 PAW Devices に対し、端末の自己更新と\nDomain Admins の読み取り・リセットの権限を委任する', tone: 'acc' },
          { title: '同じ権限を Tier 0 Servers にも設定', detail: '自己更新・読み取り・リセットの 3 つの権限を\nOU=Tier 0 Servers へも個別に設定し、権限漏れを防ぐ', tone: 'acc' }] }] }],
    footer: '両 OU とも RSAT のみのアプリ制限、Credential Guard、Protected Users は共通。\n復号できるのは、指定した復号できる主体（未設定なら Domain Admins）だけ' },

  { id: '65-paw-build-example-17', title: '段階15・段階16：PIM の有効化から DC の操作まで', message: '有効化済みの間だけ Bastion を通れ、管理用サーバーから DC を操作する',
    blocks: [{ type: 'lanes', rowHeight: 120, lanes: [
      { id: 'paw', title: 'PAW', icon: 'monitor-check' },
      { id: 'entra', title: 'Entra ID', icon: 'shield-check' },
      { id: 'az', title: 'Azure', icon: 'cloud' },
      { id: 'dc', title: 'オンプレミス', icon: 'building-2' }],
      steps: [
        { id: 's1', lane: 'paw', row: 0, title: 'サインイン', detail: '管理用アカウント' },
        { id: 's2', lane: 'entra', row: 0, title: '条件付きアクセス', detail: '準拠した PAW と MFA' },
        { id: 's3', lane: 'entra', row: 1, title: 'PIM で有効化', detail: '認証コンテキスト', tone: 'acc' },
        { id: 's4', lane: 'az', row: 1, title: 'Bastion が中継', detail: '閲覧者の役割' },
        { id: 's5', lane: 'az', row: 2, title: '管理用サーバー', detail: 'Tier 0 のアカウント' },
        { id: 's6', lane: 'dc', row: 2, title: 'DC を操作', detail: 'RSAT と RDP' }],
      links: [
        { from: 's1', to: 's2', n: 1, label: '' },
        { from: 's2', to: 's3', n: 2 },
        { from: 's3', to: 's4', n: 3, label: '有効化済み' },
        { from: 's4', to: 's5', n: 4 },
        { from: 's5', to: 's6', n: 5, label: 'VPN など' }] }],
    footer: 'Entra ID の確認が及ぶのは手順3まで。管理用サーバーの中と DC の認証は、AD の資格情報で確かめる' },

  { id: '65-paw-build-example-21', title: 'Azure Bastion の接続方式と SKU 境界', message: '接続の方式ごとに要る SKU が違う。ネイティブ クライアントは Standard 以上、録画は Premium だけ',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'src', title: '接続の起点', icon: 'monitor-check', weight: 0.8, nodes: [
        { id: 'paw', title: 'PAW', detail: 'ブラウザーと\nAzure CLI', icon: 'monitor-check', tone: 'acc' }] },
      { id: 'bas', title: 'Azure Bastion（SKU が機能の境界）', icon: 'cloud', weight: 1.6, nodes: [
        { id: 'nat', title: 'ネイティブ クライアント接続\n（Standard 以上）', detail: 'az network bastion rdp\n録画は使えない', icon: 'terminal' },
        { id: 'por', title: 'ポータル接続（Basic 以上）', detail: 'Azure portal から RDP\nKerberos はこの接続だけ', icon: 'monitor' },
        { id: 'rec', title: 'セッション録画（Premium）', detail: 'ポータル接続のセッションを記録\nプライベート専用も Premium だけ', icon: 'video', tone: 'warn' }] },
      { id: 'dst', title: '接続先', icon: 'server', weight: 0.8, nodes: [
        { id: 'srv', title: '管理用サーバー', detail: 'RDP でサインイン', icon: 'server', tone: 'acc' }] }],
      links: [
        { from: 'paw', to: 'nat', label: 'CLI から' },
        { from: 'paw', to: 'por', label: 'portal から' },
        { from: 'nat', to: 'srv', label: 'RDP を中継' },
        { from: 'por', to: 'srv', label: 'RDP を中継' },
        { from: 'por', to: 'rec', label: '録画する', tone: 'warn' }] }],
    footer: 'Standard 以上の共有リンクは、Tier 0 の経路では作らない。Web クライアントのコピー＆ペーストは無効にする\nネイティブ クライアントで接続するかは、段階14の結果で決める。Developer は検証向けの SKU なので、この用途では使わない' },

  { id: '65-paw-build-example-19', title: 'Azure Bastion 経由でオンプレミス AD を管理するときの責務と境界', message: 'Tier 0 の資格情報を入力するのは物理 PAW、AD の TGT を求めるのは管理用サーバーである。4つの領域がどれも Tier 0 になる',
    caption: 'Tier 0 の資格情報を入力するのは物理 PAW、AD の TGT を求めるのは管理用サーバーである。4つの領域がどれも Tier 0 になる',
    blocks: [{ type: 'grid', groups: [
      { title: '① Intune で構成する物理 PAW', cols: 3, rowHeight: 92, items: [
        { name: 'Tier 0 の資格情報を入力する', detail: 'PAW のブラウザーで入力する', icon: 'keyboard', tone: 'warn' },
        { name: 'Tier 0 になる', detail: 'PAW と、それを構成する Intune', icon: 'shield-check' },
        { name: 'Intune 準拠と PAW の目印', detail: '物理的な端末（クリーン キーボード）\n準拠した一般端末は入れない', icon: 'monitor-check' }] },
      { title: '② Entra ID・条件付きアクセス・PIM', cols: 3, rowHeight: 92, items: [
        { name: 'AD の資格情報は載らない', detail: 'クラウド専用のアカウントで\nサインインする', icon: 'user-round' },
        { name: 'Tier 0 になる', detail: '条件付きアクセス、Intune、PIM を\n変えられる管理者の役割', icon: 'shield-check' },
        { name: '準拠した PAW と認証強度を求める', detail: 'PIM で Bastion の役割を有効化\n緊急用アカウントだけが別の経路', icon: 'timer' }] },
      { title: '③ Azure サブスクリプション・Bastion・NSG', cols: 3, rowHeight: 92, items: [
        { name: 'Bastion が RDP を中継する', detail: 'Azure portal から開く', icon: 'cloud' },
        { name: 'Tier 0 になる', detail: 'Azure の所有者と共同作成者\nBastion と NSG の管理者', icon: 'shield-check' },
        { name: 'NSG で RDP の接続元を限定する', detail: 'Bastion のサブネットだけを許可\n共有リンクは Tier 0 の経路で作らない', icon: 'network' }] },
      { title: '④ 管理用サーバーとオンプレミス DC', cols: 3, rowHeight: 92, items: [
        { name: 'AD の TGT を求める', detail: '資格情報が最後に載る場所は\n管理用サーバー', icon: 'key-round', tone: 'warn' },
        { name: 'Tier 0 になる', detail: '管理用サーバーと DC', icon: 'shield-check' },
        { name: 'DC は管理用サーバーから操作する', detail: 'RSAT と RDP\nAD の認証で Tier 0 のアカウントを確かめる', icon: 'server' }] }] }],
    footer: 'Bastion の形は、4つの領域をすべて Tier 0 として守りきれる組織が選ぶ。Global Secure Access などを使った制御も、今後使われる可能性がある' },

  { id: '65-paw-build-example-22', title: '2台以上の PAW による相互復旧と、緊急用アカウントの分離・監視',   message: 'PAW は2台以上にして互いに復旧し、緊急用アカウントは、締め出すおそれのあるポリシーの対象から外し、保管と監視で守る',
      caption: '本番では、届く先と操作を制限し、権限、監視、緊急用アカウントを足す。失敗は、層を分ける、順序を守る、DC へ直接入る経路を残すで避ける',
    blocks: [{ type: 'compare', panels: [
      { title: '① 1台目の PAW が DC に届かなくなったとき', sub: 'LAPS のパスワードを復号できる端末が PAW だけなので、2台目が要る', flow: [
        { title: '1台目の PAW が DC との疎通を失う', detail: '送信の許可先の誤りなどで、新しいポリシーを取得できない', icon: 'unplug', tone: 'ng', label: '2台目の PAW で' },
        { title: 'Tier 0 の管理者がパスワードを復号する', detail: '2台目の PAW から、\n1台目のローカルの管理者のパスワードを復号する', icon: 'key-round', label: 'コンソールで' },
        { title: '1台目のコンソールにサインインする', detail: 'ローカルの管理者（WLapsAdmin）でサインインする', icon: 'log-in', label: 'ポリシーを外す' },
        { title: 'FW のポリシーを削除して再起動する', detail: '修正済みの規則を、再起動後に DC から取得する', icon: 'rotate-ccw' }],
        result: { ok: true, title: '1台目が DC に届くようになる', detail: '使った LAPS のパスワードは更新する' } },
      { title: '② 緊急用アカウント（break-glass）',       sub: '通常のアカウントと分けて、締め出すおそれのあるポリシーの対象から外し、常に監視する', flow: [
              { title: '専用の緊急用アカウントを2つ以上用意する', detail: 'Protected Users に入れない。\nDC のコンソールで使う', icon: 'life-buoy', label: '対象から外す' },
              { title: '締め出すおそれのあるポリシーの対象から外す', detail: '認証ポリシーとサイロ、スマート カード必須。\n下位の層へのログオン拒否 GPO からは外さない', icon: 'shield-off', label: '保管する' },
        { title: '金庫で分割、またはスマート カードで保管', detail: '長いパスワードは2つに分けて金庫に置く。\nパスワードを使わないなら、スマート カードを厳重に保管する', icon: 'vault', label: '監視する' },
              { title: '利用を常に監視する', detail: 'サインインの記録を常に監視する', icon: 'eye' }],
              result: { title: '想定外の利用は、侵害とみなして対処する', detail: '使う予定のない段階で使われたときは、\n侵害とみなして対処する' } }] }],
          footer: '1台目が止まったら2台目の PAW、全員が入れなくなったら緊急用アカウントを DC のコンソールで使う。どちらも、使った記録を確かめる' },
];

export const figures = defs.map(f => ({ ...f, sources: SOURCES[f.id] ?? [DEV] }));
