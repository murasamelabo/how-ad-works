// 第4章 データベースと 32KB ページの図（svgfig の型による定義）。中身は diagrams/src/04-database-32k-pages.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '04-database-32k-pages-01', title: 'DB 作成経路と32KB ページの不可逆な状態遷移', message: 'OS 更新では DB が 8k 形式のまま残り、新しい DC の昇格で 32k 対応の DB が作られる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'old', title: '既存の DC（OS をその場で更新）', icon: S, nodes: [
        { id: 'olddb', title: '従来の8k 形式 DB', detail: '旧 DC の既存 DB', icon: 'database' },
        { id: 'upd', title: 'OS を2025へ更新', detail: 'インプレース更新\nDB 形式は変換しない', icon: 'refresh-cw' },
        { id: 'still', title: '2025でも8k 形式', detail: '32k 適格とは限らない\n32k 対応 DB が必要', icon: 'database', tone: 'warn' }] },
      { id: 'new', title: '新しい DC（昇格して DB を作る）', icon: S, nodes: [
        { id: 'newdc', title: '新規2025 DC 昇格', detail: '新しい DB を作成\nレプリカを取得', icon: S },
        { id: 'cap', title: '32k 対応 DB', detail: '当初は8k\nシミュレーション\n従来8k 形式とは別', icon: 'database' },
        { id: 'on', title: '32k 任意機能：有効', detail: '全 DC・DFL/FFL などが適格\n8k シミュレーションへ\n戻せない', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'olddb', to: 'upd', label: 'OS 更新' }, { from: 'upd', to: 'still', label: '形式を維持' }, { from: 'newdc', to: 'cap', label: '新規 DB' }, { from: 'cap', to: 'on', label: '全体条件後' }, { from: 'upd', to: 'cap', label: '作り直されない', dash: true }] }] },

  { id: '04-database-32k-pages-04', title: 'ESE のページと LDAP の検索制御の違い', message: 'ESE のページは DB の保存単位で、LDAP の検索制御とは別。32k を有効にしても検索制御は変わらない',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'gp', title: 'ESE のページ\n（DB の保存単位）', icon: 'database', nodes: [{ id: 'pg', title: 'ページ\n（8KB／32KB）', detail: 'DB がレコードと\nインデックスを\nディスク上で\n管理する単位', icon: 'database' }] },
      { id: 'go', title: 'ページを使う処理', icon: 'refresh-cw', nodes: [
        { id: 'rd', title: '読み込み', detail: 'キャッシュへ', icon: 'download' },
        { id: 'wr', title: '書き出し', detail: 'ディスクへ', icon: 'upload' },
        { id: 'rc', title: '回復', detail: '障害から', icon: 'refresh-cw' }] },
      { id: 'gl', title: 'LDAP の検索制御\n（ページサイズとは別）', icon: 'search', nodes: [{ id: 'pl', title: 'ページング検索', detail: '検索の結果を\n分けて返す', icon: 'search' }] },
      { id: 'gk', title: '検索制御の例', icon: 'list-checks', nodes: [
        { id: 'k1', title: '件数の上限', detail: 'MaxPageSize など', icon: 'gauge' },
        { id: 'k2', title: '分割取得', detail: 'range retrieval', icon: 'layers' },
        { id: 'k3', title: 'GC の属性', detail: 'PAS で決まる', icon: 'database' }] }
    ], links: [{ from: 'pg', to: 'rd' }, { from: 'pg', to: 'wr' }, { from: 'pg', to: 'rc' }, { from: 'pl', to: 'k1' }, { from: 'pl', to: 'k2' }, { from: 'pl', to: 'k3' }] }],
    footer: 'ESE のページと LDAP の検索制御は別（≠）。TCP のパケット、NTFS のクラスター、DNS の TTL とも別のもので、ESE のページはこれらの単位と関係がない', footerStrong: true },

  { id: '04-database-32k-pages-05', title: '32KB ページの条件になる5つの別々の事実', message: 'OS・スキーマ・機能レベル・DB の形式・任意機能の状態は、それぞれ別の場所で確かめる',
    blocks: [{ type: 'grid', groups: [{ title: '別々に確かめる5つの事実', cols: 5, rowHeight: 150, items: [
      { name: 'DC の OS', detail: '2025か\nOS の列で見る', icon: S },
      { name: 'スキーマ', detail: 'objectVersion が91か\nSch91まで適用', icon: 'file-text' },
      { name: '機能レベル', detail: 'DFL と FFL が2025か\n全ドメインで見る', icon: 'layers' },
      { name: 'DB の形式', detail: '32k 対応形式か\nmsDS-JetDBPageSize', icon: 'database' },
      { name: '任意機能', detail: '有効になっているか\nEnabledScopes', icon: 'settings' }] }] }],
    footer: 'どれか1つが満たされても、ほかの項目が満たされたことにはならない。移行の計画では5つを別々の項目として記録する', footerStrong: true },

  { id: '04-database-32k-pages-08', title: '同じ2025の DC でも DB の形式が混ざる', message: '新しく昇格した DC の DB は 32768、上書きアップグレードした DC は 8192 である',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'd1', title: '親ドメイン', icon: 'folder-tree', cols: 2, nodes: [
        { id: 'dc01', title: 'DC01', detail: 'OS 2025\nDB 32768', icon: S },
        { id: 'dc02', title: 'DC02', detail: 'OS 2025\nDB 32768', icon: S },
        { id: 'dc03', title: 'DC03', detail: 'OS 2025\nDB 32768', icon: S },
        { id: 'rodc', title: 'RODC01', detail: 'OS 2025\nDB 32768', icon: 'shield' },
        { id: 'dcold', title: '上書き更新 DC', detail: 'OS 2025\nDB 8192', icon: S, tone: 'warn' }] },
      { id: 'd2', title: '子ドメイン', icon: 'folder-tree', nodes: [{ id: 'eu', title: 'EMEA-DC01', detail: 'OS 2025\nDB 32768', icon: S }] }
    ], links: [] },
      { type: 'grid', groups: [{ title: 'msDS-JetDBPageSize の値の意味', cols: 3, rowHeight: 100, items: [
        { name: '32768', detail: '32k 対応の DB', icon: 'database' },
        { name: '8192', detail: '8k の DB', icon: 'database' },
        { name: '値なし', detail: 'Windows Server 2022\n以前の DC', icon: 'ban' }] }] }],
    footer: 'フォレスト：全 DC が構成 NC の nTDSDSA に載る。OS の列だけを見た棚卸しでは、この違いは見えない' },

  { id: '04-database-32k-pages-09', title: '任意機能の対象はフォレストの全 DC', message: '8k 形式の DB を持つ DC が 1台でもあれば、任意機能は有効にできない',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'da', title: 'フォレストルートドメイン', icon: 'folder-tree', nodes: [
        { id: 'a1', title: 'ルートの DC', detail: '32k 対応の DB', icon: S },
        { id: 'a2', title: 'GC', detail: '32k 対応の DB', icon: S },
        { id: 'a3', title: 'FSMO の所有 DC', detail: '32k 対応の DB', icon: S }] },
      { id: 'db', title: '子ドメイン', icon: 'folder-tree', nodes: [
        { id: 'b1', title: '拠点の RODC', detail: '32k 対応の DB', icon: 'shield' },
        { id: 'b2', title: '災害対策用 DC', detail: '32k 対応の DB', icon: S },
        { id: 'b3', title: '一覧にない DC', detail: '8k 形式の DB', icon: S, tone: 'ng' }] },
      { id: 'gb', title: '有効化の判定', icon: 'ban', nodes: [{ id: 'band', title: '8k 形式の DB を持つ\nDC が1台でもあれば、\n有効にできない', detail: 'Enable-ADOptionalFeature は、\n有効にするときに全 DC が\n32k 対応の DB を持つかを\n確かめる', icon: 'ban', tone: 'ng' }] }
    ], links: [{ from: 'b3', to: 'band', dash: true }] }],
    footer: 'フォレスト：任意機能はフォレスト全体に適用される。GC か RODC か、稼働中か停止中かは関係がない' },

  { id: '04-database-32k-pages-03', title: 'データベースのページ形式と複製する変更の違い', message: '複製で渡るのはオブジェクトと属性の変更で、DB の物理ページは渡らない',
    blocks: [{ type: 'topology', gap: 330, groups: [
      { id: 'a', title: '従来の DB を持つ DC', icon: S, nodes: [
        { id: 'ra', title: '複製の処理', detail: '受け取った変更を\n自分の DB へ書く', icon: 'refresh-cw' },
        { id: 'da', title: 'ローカルの DB', detail: '従来の8k 形式', icon: 'database' }] },
      { id: 'b', title: '新規に昇格した DC', icon: S, nodes: [
        { id: 'rb', title: '複製の処理', detail: '受け取った変更を\n自分の DB へ書く', icon: 'refresh-cw' },
        { id: 'db', title: 'ローカルの DB', detail: '32k 対応の DB を\n8k シミュレーションで使う', icon: 'database' }] }
    ], links: [{ from: 'ra', to: 'da', label: '書く' }, { from: 'rb', to: 'db', label: '書く' }, { from: 'ra', to: 'rb', label: 'オブジェクトと属性の変更', dy: -14 }, { from: 'rb', to: 'ra', label: '変更を返す', dy: 14 }, { from: 'da', to: 'db', label: 'ページは渡らない', dash: true }] }],
    footer: '物理ページ自体は転送しない。任意機能を有効にする条件は、ディレクトリの変更の転送とは別に確かめる', footerStrong: true },

  { id: '04-database-32k-pages-10', title: 'エンジンは同じでも DB の形式は違う', message: 'ESE エンジンのバージョンは同じで、違うのは DB ファイルのページサイズと形式である',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'a', title: '上書きアップグレードした DC', icon: S, nodes: [
        { id: 'ea', title: 'ESE エンジン', detail: 'Engine ulVersion 0x620,300,620\n(efvCurrent = 9620)', icon: 'settings' },
        { id: 'da', title: 'DB ファイル', detail: 'cbDbPage 8192\nFormat ulVersion 0x620,20,0', icon: 'database' },
        { id: 'sa', title: 'DB の状態', detail: 'State: Dirty Shutdown\n正常に閉じずに写した状態', icon: 'circle-alert' }] },
      { id: 'b', title: '新しく昇格した DC', icon: S, nodes: [
        { id: 'eb', title: 'ESE エンジン', detail: 'Engine ulVersion 0x620,300,620\n(efvCurrent = 9620)', icon: 'settings' },
        { id: 'db', title: 'DB ファイル', detail: 'cbDbPage 32768\nFormat ulVersion 0x620,290,600', icon: 'database' },
        { id: 'sb', title: 'DB の状態', detail: 'State: Dirty Shutdown\n正常に閉じずに写した状態', icon: 'circle-alert' }] }
    ], links: [{ from: 'ea', to: 'eb', label: '＝', bi: true, dash: true }, { from: 'da', to: 'db', label: '≠', bi: true, dash: true }, { from: 'sa', to: 'sb', label: '＝', bi: true, dash: true }] }],
    footer: 'ページサイズと DB の形式は DB を作るときに決まる。OS の更新で新しくなるのはエンジンで、DB ファイルは作り直されない', footerStrong: true },

  { id: '04-database-32k-pages-11', title: 'ESE の更新はログが先、DB ファイルは後', message: 'ESE は更新を先にログへ書き、突然止まった後はログを再生してコミット済みの変更を反映する',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'run', title: 'ふだんの更新：\nログが先、DB ファイルは後', icon: 'refresh-cw', nodes: [
        { id: 'upd', title: '更新の操作', detail: 'LDAP などの変更', icon: 'send' },
        { id: 'log', title: 'トランザクションログ', detail: '.log ファイル\n回復に使うバイナリー\nチェックポイント：\nDB への反映済みの境界', icon: 'file-text' },
        { id: 'dit', title: 'DB ファイル', detail: 'ntds.dit\n後からログの内容を\n書き込む', icon: 'database' }] },
      { id: 'crash', title: '突然停止したあと：\nログを再生する', icon: 'ban', nodes: [
        { id: 'stop', title: '突然の停止', detail: 'コミット済みの\n変更はログに\n残っている', icon: 'ban', tone: 'ng' },
        { id: 'replay', title: 'ログを再生', detail: '次に起動するとき\nsoft recovery', icon: 'refresh-cw' },
        { id: 'ok', title: '回復した DB', detail: 'コミット済みの変更が\nDB に反映される', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'upd', to: 'log', label: '1 先に書く' }, { from: 'log', to: 'dit', label: '2 後で書く' }, { from: 'stop', to: 'replay', label: '3 起動' }, { from: 'replay', to: 'ok', label: '4 反映' }] }],
    footer: '番号は処理の順を表す' },

  { id: '04-database-32k-pages-12', title: '有効化の前後で復元に使えるメディア', message: '有効化の後に通常の復元で使えるのは 32k 形式だけで、8k 形式はフォレスト回復に限られる',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'before', title: '有効化の前', icon: 'circle-check', nodes: [
        { id: 'b32', title: '32k 対応形式の\nメディア', detail: '2025の DC の復元に使える', icon: 'database' },
        { id: 'b8', title: '8k 形式のメディア', detail: '2025の DC の復元に使える', icon: 'database' }] },
      { id: 'after', title: '有効化の後（取り消せない）', icon: 'ban', nodes: [
        { id: 'a32', title: '32k 形式のメディア', detail: '通常の復元に使える', icon: 'database', tone: 'ok' },
        { id: 'a8', title: '8k 形式のメディア', detail: '通常の復元には使えない', icon: 'database', tone: 'ng' }] },
      { id: 'ex', title: '例外と注意', icon: 'circle-alert', nodes: [
        { id: 'exc', title: '例外：フォレスト回復', detail: 'フォレスト全体を以前の\n時点へ戻す場合は\n8k 形式も使える', icon: 'refresh-cw' },
        { id: 'warn', title: '有効化前の\n32k 対応メディア', detail: '有効化後の状態を\n回復できるかは隔離環境\nでの復元で確かめる', icon: 'circle-alert', tone: 'warn' }] }
    ], links: [{ from: 'b32', to: 'a32', label: '有効化' }, { from: 'b8', to: 'a8', label: '有効化' }, { from: 'a8', to: 'exc', dash: true }] }] },

  { id: '04-database-32k-pages-02', title: '有効化前に証拠をそろえる6つの確認項目', message: '1〜5 のどれかで結果が不明か不適合なら、6 の有効化の承認へは進まない',
    blocks: [{ type: 'steps', numbered: false, steps: [
      { title: '1 全 DC の適格性', detail: '2025以降で\n32k 対応の DB\n非 GC・RODC も' },
      { title: '2 DFL / FFL', detail: '全ドメインと\nフォレストが\n2025以降' },
      { title: '3 複製の正常性', detail: '各 NC の複製が正常\n未知・未到達の\nDC なし' },
      { title: '4 バックアップ', detail: 'GC・FSMO・\n各ドメインを調べ\nページ形式を記録' },
      { title: '5 32k 復元試験', detail: '製品の互換と\n隔離環境の検証\n性能・回復計画' },
      { title: '6 有効化の承認', detail: '取り消せないことを理解\n旧8k の通常復元は\nできない', tone: 'warn' }] }],
    footer: '結果が不明か不適合なら、有効化へは進まない。不明な項目を残したまま、6の承認へ進まない', footerStrong: true },

  { id: '04-database-32k-pages-13', title: 'DB の形式の影響を受けるソフトと受けないソフト', message: '通常の LDAP アプリは DB の形式の影響を受けず、DB に直接触れる製品は 32k への対応を確かめる',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'ga', title: 'LDAP アプリケーション', icon: 'monitor', nodes: [{ id: 'app', title: 'アプリケーション', detail: 'LDAP で検索・更新', icon: 'monitor' }] },
      { id: 'dc', title: 'ドメインコントローラー（DC）', icon: S, nodes: [
        { id: 'dsa', title: 'ディレクトリ\nサービス', detail: 'LDAP の要求を\n受け付ける', icon: 'layers' },
        { id: 'dit', title: 'ntds.dit', detail: 'ESE の\nDB ファイル\nページ形式は\n8k か32k', icon: 'database' }] },
      { id: 'prod', title: 'DB に直接触れる製品', icon: 'terminal', nodes: [
        { id: 'p0', title: 'バックアップ製品', icon: 'database' }, { id: 'p1', title: 'セキュリティ製品', icon: 'shield' },
        { id: 'p2', title: '診断ツール', icon: 'terminal' }, { id: 'p3', title: 'データ抽出ツール', icon: 'download' }, { id: 'p4', title: '監視製品', icon: 'gauge' }] }
    ], links: [{ from: 'app', to: 'dsa', label: 'LDAP' }, { from: 'dsa', to: 'dit' }, { from: 'p0', to: 'dit' }, { from: 'p1', to: 'dit' }, { from: 'p2', to: 'dit' }, { from: 'p3', to: 'dit' }, { from: 'p4', to: 'dit' }] }],
    footer: 'LDAP アプリケーションは DB のページを直接解釈せず、保存形式に左右されない。\nDB ファイルやその形式に直接触れる製品は、32k 形式に対応しているか、製品ごとに確かめる', footerStrong: true },

  { id: '04-database-32k-pages-14', title: '移行の5つの段階', message: '準備、対応 DB の配置、機能レベル、任意機能、安定化の順に進め、有効化の前に結果を確かめる',
    blocks: [{ type: 'steps', numbered: false, steps: [
      { title: '1 準備', detail: '記録をそろえ\n複製エラーを解消' },
      { title: '2 対応 DB の配置', detail: '新しい2025 DC で\n置き換える' },
      { title: '3 機能レベル', detail: 'DFL と FFL を\n2025に上げる' },
      { title: '4 任意機能', detail: '条件を見直して\n有効にする', tone: 'warn' },
      { title: '5 安定化', detail: '動作・複製・復元を\n調べる' }],
      responsesTitle: '終わりの目安',
      responses: [
        { title: '記録がそろい\n複製エラーなし', tone: 'ok' },
        { title: '全 DC の値が\n32768になる', tone: 'ok' },
        { title: '全ドメインの\nDFL・FFL が\n2025以上', tone: 'ok' },
        { title: '有効化は\n取り消せない', tone: 'warn' },
        { title: '動作と回復の\n能力が保たれる', tone: 'ok' }] }],
    footer: '任意機能の有効化は取り消せないので、前の段階の結果を判断の基準にする' },

  { id: '04-database-32k-pages-06', title: 'オブジェクトの値が置かれる3つの場所', message: '値は主レコード・別の B+ ツリーの長い値・別管理のリンク値に分かれ、ページサイズが決めるのは主レコード',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'go', title: 'オブジェクト', icon: 'user', nodes: [{ id: 'obj', title: 'AD のオブジェクト', detail: 'ユーザーやグループなど\n属性の値は種類と大きさで\n置き場所が分かれる', icon: 'user' }] },
      { id: 'gp', title: '値の3つの置き場所\n（主レコードは1ページに収まる）', icon: 'database', nodes: [
        { id: 'main', title: '主レコード', detail: '非リンクの属性値\nページサイズが上限を決める', icon: 'database' },
        { id: 'long', title: '長い値', detail: '大きな値\n別の B+ツリーに置く\n主レコードには LID が残る', icon: 'layers' },
        { id: 'link', title: 'リンク値', detail: 'member など\n別に管理される\nページの制約を受けない', icon: 'link' }] }
    ], links: [{ from: 'obj', to: 'main' }, { from: 'obj', to: 'long' }, { from: 'obj', to: 'link' }, { from: 'main', to: 'long', label: 'LID', dash: true }] }],
    footer: '1回の変更で書ける属性値は合計5MB まで（トランザクションの大きさの制約）。\nオブジェクトの大きさの上限は、3つの置き場所のほか、列や値のメタデータ、スキーマとプロトコルの制限が重なって決まる' },

  { id: '04-database-32k-pages-07', title: '32KB ページで広がるものと変わらないもの', message: '非リンクの多値属性の値の数などは広がり、リンク値や 1回の変更の量は 32k でも変わらない',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'up', title: '32KB で広がるもの', icon: 'circle-check', nodes: [
        { id: 'u1', title: '非リンクの多値属性', detail: '値の数が約1,200から約3,200へ', icon: 'list-checks', tone: 'ok' },
        { id: 'u2', title: '1つのレコードの大きさ', detail: '収まる量の上限が上がる', icon: 'database', tone: 'ok' },
        { id: 'u3', title: '長い値の参照（LID）', detail: '64ビットの LID で扱える規模が広がる', icon: 'layers', tone: 'ok' }] },
      { id: 'same', title: '32KB でも変わらないもの', icon: 'ban', nodes: [
        { id: 's1', title: 'リンク値（member など）', detail: '1ページに収める制約を受けない\n5億メンバーまで試験されている', icon: 'link' },
        { id: 's2', title: '1回の変更で書ける量', detail: '属性値の合計5MB まで\nトランザクションの制約', icon: 'gauge' },
        { id: 's3', title: 'LDAP の検索結果の件数', detail: 'MaxPageSize などで決まる\n多数の値は分割取得で読む', icon: 'search' }] }
    ], links: [] }],
    footer: '約3,200はグループのメンバー数の上限ではない。LDAP で1回に返る件数でもない。非リンクの多値属性に入れられる値の数の概数である', footerStrong: true },

  { id: '04-database-32k-pages-15', title: '本章の観測点と読み取れること', message: '6つの観測点を、読み取れることと対にして並べる',
    blocks: [{ type: 'grid', groups: [{ title: '観測点と読み取れること', cols: 3, rowHeight: 150, items: [
      { name: 'DC ごとの DB の形式', detail: 'msDS-JetDBPageSize\n32768・8192・値なし', icon: 'database' },
      { name: '任意機能の状態', detail: 'EnabledScopes（空なら未有効）\nRequiredForestMode・ForestMode', icon: 'settings' },
      { name: 'DB ファイルのページサイズ', detail: 'esentutl /mh の cbDbPage\nシャドウコピーの中の ntds.dit', icon: 'file-text' },
      { name: '形式が違う DC 間の複製', detail: 'repadmin /showrepl\n受信複製の成否', icon: 'refresh-cw' },
      { name: '非リンク多値属性の上限', detail: 'LDAP_ADMIN_LIMIT_EXCEEDED\n上限に近づくと返る', icon: 'list-checks' },
      { name: '有効化の前後の負荷', detail: 'Active Directory Diagnostics のレポート\n同じ条件で採取して並べる', icon: 'gauge' }] }] }] }
];
