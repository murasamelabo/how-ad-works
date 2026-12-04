// 第29章 信頼の図（svgfig の型による定義）。中身は diagrams/src/29-trusts.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '29-trusts-08', title: '信頼を越えるアクセスが通る段階', message: '6つの段階を順に通り、ある段階の成功は次の段階の成功を保証しない',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '名前解決', detail: 'DNS が SRV や\nホスト名を解決する' },
      { title: 'DC の発見', detail: 'DC Locator が SRV で\nDC を探す' },
      { title: '認証', detail: 'Kerberos か NTLM で\n本人を確かめる' },
      { title: 'SID の受け入れ', detail: 'PAC の SID を調べ\n境界の規則で落とす' },
      { title: 'アクセスチェック', detail: 'リソース側のトークンと\nDACL で操作を判断' },
      { title: 'アプリ固有の規則', detail: 'アプリケーションが\n独自に判断する' }] }],
    footer: 'ある段階が成功しても、次の段階の成功は保証されない\n信頼の検証が成功しても、SPN が重複していれば Kerberos は失敗しうる。サービスチケットを取得できても、共有の DACL が拒否すれば SMB は失敗する', footerStrong: true },

  { id: '29-trusts-01', title: '信頼宣言とリソースアクセスは逆向き', message: 'R が A を信頼するとき、信頼宣言は R から A へ、利用者のアクセスは A から R へ向かう',
    blocks: [{ type: 'topology', gap: 300, groups: [
      { id: 'a', title: 'アカウント側 A', icon: 'building-2', nodes: [
        { id: 'adc', title: 'A の DC', detail: '利用者を認証する\n（incoming）', icon: S },
        { id: 'usr', title: 'A の利用者', detail: '認証された主体', icon: 'user' }] },
      { id: 'r', title: 'リソース側 R', icon: 'building-2', nodes: [
        { id: 'rdc', title: 'R の DC', detail: 'A の認証結果を受け入れる\n（outgoing）', icon: S },
        { id: 'res', title: 'R のリソース', detail: 'DACL で操作の可否を判定する', icon: 'hard-drive' }] }
    ], links: [
      { from: 'rdc', to: 'adc', label: 'R が A を信頼する', dash: true }, { from: 'adc', to: 'usr', label: '認証情報' },
      { from: 'rdc', to: 'res', label: '認証を支援' }, { from: 'usr', to: 'res', label: '利用者のアクセス' }] }],
    footer: '管理画面では、信頼する側の R が outgoing、信頼される側の A が incoming と表示される' },

  { id: '29-trusts-04', title: '信頼の記録と認証の担当', message: 'TDO が信頼の構成を記録し、認証は KDC、認証パッケージ、Netlogon が受け持つ',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'rec', title: '構成を記録する側\n（ドメインの CN=System）', icon: 'database', nodes: [
        { id: 'tdo', title: 'TDO', detail: '相手、方向、種類、条件', icon: 'file-text' },
        { id: 'rng', title: '信頼する範囲', detail: 'ドメインまたはフォレスト', icon: 'network' }] },
      { id: 'auth', title: '認証を処理する側\n（使う方式で役割が異なる）', icon: 'key-round', nodes: [
        { id: 'kdc', title: 'KDC', detail: 'Kerberos のチケットを発行する', icon: 'ticket' },
        { id: 'pkg', title: '認証パッケージ', detail: '認証の結果を処理する', icon: 'package' },
        { id: 'nl', title: 'Netlogon', detail: 'セキュアチャネルを扱う', icon: 'cable' }] }
    ], links: [{ from: 'tdo', to: 'rng', label: '構成を参照', dash: true }] }],
    footer: '信頼はリソースの許可ではない\nリソース側の ACL などが、最後に操作を判断する', footerStrong: true },

  { id: '29-trusts-09', title: '信頼の共有秘密と30日ごとの更新', message: 'PDC エミュレーターが30日ごとに新しいパスワードを作り、両側の TDO が対応する共有秘密を持つ',
    blocks: [
      { type: 'topology', gap: 250, groups: [
        { id: 'r', title: '信頼する側のドメイン', icon: 'building-2', nodes: [
          { id: 'pdc', title: 'PDC エミュレーター', detail: '30日ごとに新しい\nパスワードを作る', icon: S },
          { id: 't1', title: 'TDO', detail: '新旧2つのパスワードを持つ\n古い方は認証成功まで保持', icon: 'file-text' }] },
        { id: 'a', title: '信頼される側のドメイン', icon: 'building-2', nodes: [
          { id: 'dc', title: '書き込み可能な任意の DC', detail: '設定を処理する', icon: S },
          { id: 't2', title: 'TDO', detail: '信頼する側と対応する\n共有秘密を持つ', icon: 'file-text' }] }
      ], links: [{ from: 'pdc', to: 'dc', label: '1：設定を依頼' }, { from: 't1', to: 't2', label: '対応する共有秘密', dash: true }] },
      { type: 'grid', groups: [{ title: '共有秘密の使われ方', cols: 2, items: [
        { name: '共有秘密を使うもの', detail: 'Kerberos のドメイン間リフェラル TGT（信頼鍵）\nNetlogon の信頼セキュアチャネル', icon: 'key-round' },
        { name: '利用者のパスワードではない', detail: '両フォレストへ複製する仕組みではない\n双方向の信頼では、方向ごとに2回更新する', icon: 'ban' }] }] }
    ] },

  { id: '29-trusts-10', title: '六種類の信頼が結ぶ範囲', message: '親子信頼とツリールート信頼はドメインの追加で自動的に作られ、ほかは管理者が作る',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'ft', title: 'フォレスト A\nツリー2', icon: 'folder-tree', nodes: [{ id: 'a3', title: 'ツリー2のルート' }, { id: 'a4', title: 'ツリー2の子' }] },
      { id: 'fa', title: 'フォレスト A', icon: 'folder-tree', nodes: [{ id: 'a1', title: 'A のルート' }, { id: 'a2', title: 'A の子' }] },
      { id: 'fb', title: 'フォレスト B', icon: 'folder-tree', nodes: [{ id: 'b1', title: 'B のルート' }, { id: 'b2', title: 'B の子' }] },
      { id: 'fr', title: '非 Windows の\nレルム', icon: 'key-round', nodes: [{ id: 'rl', title: 'Kerberos レルム' }] }
    ], links: [
      { from: 'a1', to: 'a2', label: '親子信頼' }, { from: 'a3', to: 'a4', label: '親子信頼' },
      { from: 'a3', to: 'a1', label: 'ツリールート信頼' }, { from: 'a4', to: 'a2', label: 'ショートカット信頼' },
      { from: 'a1', to: 'b1', label: 'フォレスト信頼' }, { from: 'a2', to: 'b2', label: '外部信頼' }, { from: 'b2', to: 'rl', label: 'レルム信頼' }] }],
    footer: '自動で作られる信頼\n親子信頼とツリールート信頼は、ドメインの追加で自動的に作られる。ほかの信頼は、管理者が構成して作る', footerStrong: true },

  { id: '29-trusts-02', title: 'フォレスト内部の推移と第三フォレスト境界', message: 'F1と F2、F2と F3の間にフォレスト信頼があっても、F1と F3の間に信頼は生まれない',
    blocks: [{ type: 'topology', gap: 160, groups: [
      { id: 'g0', title: 'フォレスト F1', icon: 'folder-tree', nodes: [{ id: 'r0', title: 'F1のルート' }, { id: 'c0', title: 'F1内の\n子ドメイン' }] },
      { id: 'g1', title: 'フォレスト F2', icon: 'folder-tree', nodes: [{ id: 'r1', title: 'F2のルート' }, { id: 'c1', title: 'F2内の\n子ドメイン' }] },
      { id: 'g2', title: 'フォレスト F3', icon: 'folder-tree', nodes: [{ id: 'r2', title: 'F3のルート' }, { id: 'c2', title: 'F3内の\n子ドメイン' }] }
    ], links: [
      { from: 'r0', to: 'c0', label: '内部推移' }, { from: 'r1', to: 'c1', label: '内部推移' }, { from: 'r2', to: 'c2', label: '内部推移' },
      { from: 'r0', to: 'r1', label: 'フォレスト信頼' }, { from: 'r1', to: 'r2', label: 'フォレスト信頼' }] }],
    footer: 'F1と F3の間は成り立たない\nF2を介した自動の推移はない。F1の利用者が F3のリソースを使うには、別の明示的な関係とリソースの許可が必要。矢印は信頼の関係を表し、リソースの許可を表すものではない', footerStrong: true },

  { id: '29-trusts-06', title: '外部信頼とフォレスト信頼の範囲', message: '外部信頼は直接結んだドメインだけが対象で、フォレスト信頼は2つのフォレストのルートを結ぶ',
    blocks: [
      { type: 'topology', gap: 330, groups: [
        { id: 'xa', title: '外部信頼：フォレスト A\n（直接結んだ2つのドメインだけ）', icon: 'folder-tree', nodes: [
          { id: 'xa2', title: 'A2', detail: '対象外' }, { id: 'xa3', title: 'A3', detail: '対象外' }, { id: 'xa1', title: 'A1', detail: '結んだ\nドメイン', tone: 'ok' }] },
        { id: 'xz', title: '外部信頼：フォレスト B\n（直接結んだ2つのドメインだけ）', icon: 'folder-tree', nodes: [
          { id: 'xb2', title: 'B2', detail: '対象外' }, { id: 'xb3', title: 'B3', detail: '対象外' }, { id: 'xb1', title: 'B1', detail: '結んだ\nドメイン', tone: 'ok' }] }
      ], links: [{ from: 'xa1', to: 'xb1', label: '外部信頼', dash: true }] },
      { type: 'topology', gap: 330, groups: [
        { id: 'ya', title: 'フォレスト信頼：フォレスト A\n（2つのフォレストのルート間）', icon: 'folder-tree', nodes: [
          { id: 'ya2', title: 'A2', detail: '経路に\n含まれる' }, { id: 'ya3', title: 'A3', detail: '経路に\n含まれる' }, { id: 'ya1', title: 'A のルート', detail: '名前の経路を\n持つ', tone: 'ok' }] },
        { id: 'yz', title: 'フォレスト信頼：フォレスト B\n（2つのフォレストのルート間）', icon: 'folder-tree', nodes: [
          { id: 'yb2', title: 'B2', detail: '経路に\n含まれる' }, { id: 'yb3', title: 'B3', detail: '経路に\n含まれる' }, { id: 'yb1', title: 'B のルート', detail: '名前の経路を\n持つ', tone: 'ok' }] }
      ], links: [{ from: 'ya1', to: 'yb1', label: 'フォレスト信頼', dash: true }] }
    ] },

  { id: '29-trusts-07', title: 'レルム信頼で推移性を選ぶと変わる範囲', message: '非推移的な信頼は直接の相手のレルム A まで、推移を許すと経路があればレルム B も対象になりうる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'nb', title: '非推移的なレルム信頼：\n直接の相手に限る', icon: 'ban', nodes: [
        { id: 'nw', title: 'Windows ドメイン', detail: 'リソースを持つ側', icon: 'building-2' },
        { id: 'na', title: 'レルム A', detail: '直接信頼する相手', icon: 'key-round' },
        { id: 'nz', title: 'レルム B', detail: 'この信頼の範囲外', icon: 'key-round', tone: 'ng' }] },
      { id: 'tb', title: '推移を許す場合：\n続く紹介の構成も確認する', icon: 'route', nodes: [
        { id: 'tw', title: 'Windows ドメイン', detail: 'リソースを持つ側', icon: 'building-2' },
        { id: 'ta', title: 'レルム A', detail: '直接信頼する相手', icon: 'key-round' },
        { id: 'tz', title: 'レルム B', detail: '経路があれば対象になりうる', icon: 'key-round', tone: 'warn' }] }
    ], links: [{ from: 'nw', to: 'na', label: '非推移', dash: true }, { from: 'tw', to: 'ta', label: '推移を許す', dash: true }, { from: 'ta', to: 'tz', label: '別の信頼関係', dash: true }] }],
    footer: '線は信頼の方向を示す\n実際の紹介とリソースの認可は、相手側の構成も含めて確認する' },

  { id: '29-trusts-11', title: '信頼が扱うものと扱わないもの', message: '認証リフェラルが親ドメインを通ることと、複製が親ドメインを通ることは別',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'l', title: '信頼が扱うもの', icon: 'circle-check', nodes: [
        { id: 'l0', title: '認証リフェラルの経路', detail: 'クライアントが KDC を順にたどる' },
        { id: 'l1', title: 'GC のルーティング情報', detail: '名前サフィックスで紹介先を決める' },
        { id: 'l2', title: 'TDO の複製', detail: '同じドメインの DC へ構成が伝わる' },
        { id: 'l3', title: '信頼用の共有秘密', detail: '両側の TDO が対応して持つ' }] },
      { id: 'r', title: '信頼が扱わないもの', icon: 'ban', nodes: [
        { id: 'r0', title: '複製トポロジー', detail: 'KCC・サイト・connection で決まる' },
        { id: 'r1', title: '相手オブジェクトの完全レプリカ', detail: 'フォレスト間で複製されない' },
        { id: 'r2', title: 'NTFS ACL の管理', detail: 'ファイルサーバーの ACL は変わらない' },
        { id: 'r3', title: 'ユーザーのパスワード', detail: '両フォレストへ複製しない' }] }
    ], links: [{ from: 'l0', to: 'r0', label: '別のもの', dash: true }, { from: 'l1', to: 'r1', label: '別のもの', dash: true }, { from: 'l2', to: 'r2', label: '別のもの', dash: true }, { from: 'l3', to: 'r3', label: '別のもの', dash: true }] }],
    footer: 'フォレスト信頼でも、複製はフォレスト間へ広がらない\nR の KDC が A の認証情報を受け入れても、A のスキーマや Configuration を R へ複製する権利は生まれない', footerStrong: true },

  { id: '29-trusts-12', title: 'KDC が SPN の所在を探す順序', message: 'KDC は自ドメイン、GC、名前サフィックスの順に探し、一致したときだけルーティングヒントを返す',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'g0', title: 'KDC が順に確かめる', icon: 'search', nodes: [
        { id: 'cl', title: 'クライアント', detail: 'SPN でチケットを\n要求する', icon: 'monitor' },
        { id: 'q1', title: '自ドメインに SPN があるか', icon: 'circle-help' },
        { id: 'q2', title: 'GC に SPN があるか', icon: 'circle-help' },
        { id: 'q3', title: '名前サフィックスが\n一致するか', icon: 'circle-help' }] },
      { id: 'g1', title: '結果', icon: 'route', nodes: [
        { id: 'r1', title: '自ドメインで解決', tone: 'ok' },
        { id: 'r2', title: '自フォレストで解決', tone: 'ok' },
        { id: 'r3', title: 'ルーティングヒントを返す', detail: 'GC が、フォレスト信頼の TDO の名前サフィックスとの\n一致を KDC に伝える。KDC は次の KDC（まず自フォレスト内の親）\nへのリフェラルをクライアントに返す', tone: 'ok' },
        { id: 'r4', title: 'ルーティングできない', tone: 'ng' }] }
    ], links: [
      { from: 'cl', to: 'q1' }, { from: 'q1', to: 'r1', label: 'はい' }, { from: 'q1', to: 'q2', label: 'いいえ' },
      { from: 'q2', to: 'r2', label: 'はい' }, { from: 'q2', to: 'q3', label: 'いいえ' },
      { from: 'q3', to: 'r3', label: 'はい' }, { from: 'q3', to: 'r4', label: 'いいえ' }] }] },

  { id: '29-trusts-05', title: 'フォレストをまたぐ Kerberos のチケット取得', message: 'クライアントが A の KDC と R の KDC へ順にチケットを要求し、最後のサービスチケットを R のサービスへ提示する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'la', title: 'アカウント側 A', icon: 'building-2' }, { id: 'lc', title: 'クライアント', icon: 'monitor' }, { id: 'lr', title: 'リソース側 R', icon: 'building-2' }],
      steps: [
        { id: 'c0', lane: 'lc', row: 0, title: 'TGS を要求', detail: 'R のサービスの SPN' },
        { id: 'k0', lane: 'la', row: 0, title: 'A の子の KDC', detail: '親へのリフェラル TGT' },
        { id: 'c1', lane: 'lc', row: 1, title: 'リフェラルで要求', detail: 'A ルートへ' },
        { id: 'k1', lane: 'la', row: 1, title: 'A ルートの KDC', detail: 'R へのリフェラルを発行' },
        { id: 'c2', lane: 'lc', row: 2, title: 'リフェラルで要求', detail: 'R ルートへ' },
        { id: 'k2', lane: 'lr', row: 2, title: 'R ルートの KDC', detail: 'SID を絞って紹介' },
        { id: 'c3', lane: 'lc', row: 3, title: 'リフェラルで要求', detail: 'R の子へ' },
        { id: 'k3', lane: 'lr', row: 3, title: 'R の子の KDC', detail: 'サービスチケットを発行' },
        { id: 'c4', lane: 'lc', row: 4, title: 'チケットを提示', detail: 'ファイルサービスへ' },
        { id: 'k4', lane: 'lr', row: 4, title: 'ファイルサービス', detail: 'チケットを自分の鍵で扱う' }],
      links: [
        { from: 'c0', to: 'k0', label: '要求と応答', n: '1' }, { from: 'c1', to: 'k1', label: '要求と応答', n: '2' },
        { from: 'c2', to: 'k2', label: '要求と応答', n: '3' }, { from: 'c3', to: 'k3', label: '要求と応答', n: '4' }, { from: 'c4', to: 'k4', label: '提示', n: '5' }] }],
    footer: 'A の子ドメインの利用者が R の子ドメインのファイルサービスへ接続する概念例。KDC 同士がファイルの通信を中継するわけではない' },

  { id: '29-trusts-03', title: 'SID 境界、認証入口、リソース認可の別判断', message: '止まった層は、SID を落とす、エラー1935、エラー5のどれかで見分ける',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'g0', title: '外部主体が受ける判断', icon: 'route', nodes: [
        { id: 'ex', title: '外部主体', icon: 'user' },
        { id: 'g1', title: 'SID 境界', detail: 'PAC の受容規則' },
        { id: 'g2', title: '認証入口', detail: '選択的認証' },
        { id: 'g3', title: 'リソース側の\nコンテキスト', detail: 'トークンと\nローカルグループ' },
        { id: 'g4', title: 'リソース認可', detail: 'DACL と固有規則' }] },
      { id: 'gf', title: '止まる層', icon: 'circle-x', nodes: [
        { id: 'f1', title: 'SID を落とす', detail: '通せない SID だけ', tone: 'warn' },
        { id: 'f2', title: 'エラー 1935', detail: '認証の段階で拒否', tone: 'ng' },
        { id: 'f4', title: 'エラー 5', detail: 'DACL などが拒否', tone: 'ng' }] }
    ], links: [
      { from: 'ex', to: 'g1' }, { from: 'g1', to: 'g2' }, { from: 'g2', to: 'g3' }, { from: 'g3', to: 'g4' },
      { from: 'g1', to: 'f1', label: '通せない' }, { from: 'g2', to: 'f2', label: '満たさない' }, { from: 'g4', to: 'f4', label: '許可がない' }] }],
    footer: 'エラー番号で止まった層を見分ける\n1935は認証の段階で拒否され、エラー5は共有や NTFS の DACL などリソース側の判断で拒否される', footerStrong: true },

  { id: '29-trusts-17', title: '外部の利用者がリソースへ届くグループの連鎖', message: '所属は A で、リソースの許可は R で、別々に管理できる',
    blocks: [{ type: 'topology', gap: 240, groups: [
      { id: 'a', title: 'アカウント側 A', icon: 'building-2', nodes: [
        { id: 'usr', title: '利用者', detail: 'A の主体', icon: 'user' },
        { id: 'agp', title: 'A のグループ', detail: '所属は A で管理', icon: 'users' }] },
      { id: 'r', title: 'リソース側 R', icon: 'building-2', nodes: [
        { id: 'res', title: '共有フォルダー', detail: 'リソース', icon: 'hard-drive' },
        { id: 'acl', title: 'DACL', detail: '許可は R で管理', icon: 'shield-check' },
        { id: 'rgp', title: 'リソース側の\nグループ', detail: 'ドメインローカル', icon: 'users' },
        { id: 'fsp', title: 'FSP', detail: '外部 SID を表す\nオブジェクト', icon: 'user-round' }] }
    ], links: [
      { from: 'usr', to: 'agp', label: '所属' }, { from: 'agp', to: 'fsp', label: 'SID で参照', dash: true },
      { from: 'fsp', to: 'rgp', label: 'メンバー' }, { from: 'rgp', to: 'acl', label: '置く' }, { from: 'acl', to: 'res', label: '操作を判断' },
      { from: 'usr', to: 'res', label: 'アクセス' }] }] },

  { id: '29-trusts-20', title: '二フォレスト協業の設計と確かめる結果', message: '許可されるべき Read の一か所だけでなく、ほかの組み合わせが拒否されることまで確かめる',
    blocks: [
      { type: 'steps', numbered: true, steps: [
        { title: 'R が A を信頼', detail: '（一方向）' }, { title: '選択的認証で', detail: '対象サービスに限る' },
        { title: 'リソースグループへ追加', detail: 'ProjectReaders' }, { title: '共有と NTFS は', detail: 'Read だけを許す' }] },
      { type: 'matrix', labelWidth: 250, columns: [{ title: '対象サービスの Read', icon: 'eye' }, { title: 'Write・Delete・DACL 変更', icon: 'pencil' }, { title: 'R のほかのサーバー', icon: S }],
        rows: [
          { title: 'ProjectReaders\n（A のグループのメンバー）', cells: [{ title: '許可', tone: 'ok' }, { title: '拒否', detail: '同じサービスで\nRead のみ付与', tone: 'ng' }, { title: '拒否', detail: '選択的認証', tone: 'ng' }] },
          { title: 'A のほかの利用者\n（グループ外）', cells: [{ title: '拒否', detail: 'グループ外', tone: 'ng' }, { title: '拒否', detail: 'グループ外', tone: 'ng' }, { title: '拒否', detail: '選択的認証', tone: 'ng' }] },
          { title: 'F3の利用者\n（第三フォレスト）', cells: [{ title: '拒否', detail: 'F3は A との信頼だけでは\nR へ自動アクセスできない', tone: 'ng' }, '―', '―'] }
        ] }
    ], footer: '確認する組み合わせ：行は利用者、列は試す対象', footerStrong: true },

  { id: '29-trusts-13', title: 'PAC の構造：目録とバッファー', message: 'PAC は目録と、目録が指す複数のバッファーから成り、署名の後に並べ替えると検証に失敗する',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gi', title: '目録', icon: 'list', nodes: [{ id: 'idx', title: '目録', detail: 'PACTYPE の後に\nPAC_INFO_BUFFER が並ぶ\n\n各要素の項目\nulType：種類\ncbBufferSize：長さ\nOffset：位置（8-byte 境界）\n\n署名の後に並べ替えると\n署名の検証が失敗する', icon: 'list' }] },
      { id: 'gb', title: 'バッファー\n（PAC：Kerberos チケットの中で\nWindows の認可情報を運ぶ構造）', icon: 'package', nodes: [
        { id: 'b0', title: 'Logon information', detail: 'ユーザー・ドメイン・グループ・\n追加 SID などの認可データ' },
        { id: 'b1', title: 'Client name and\nticket information', detail: 'クライアントとチケットの対応情報' },
        { id: 'b2', title: 'UPN/DNS information', detail: '名前空間と主体に関する補足' },
        { id: 'b3', title: 'Server checksum', detail: 'サービス側の鍵に対応する完全性の検証' },
        { id: 'b4', title: 'KDC checksum', detail: 'KDC 側の鍵に対応する完全性の検証' }] }
    ], links: [{ from: 'idx', to: 'b0', label: 'Offset', dash: true }, { from: 'idx', to: 'b1', dash: true }, { from: 'idx', to: 'b2', dash: true }, { from: 'idx', to: 'b3', dash: true }, { from: 'idx', to: 'b4', dash: true }] }],
    footer: 'Server checksum と KDC checksum は完全性の検証に使う' },

  { id: '29-trusts-14', title: '暗号化、署名、SID フィルタリングの3つの問い', message: '暗号化、署名検証、SID フィルタリングは別の問いに答え、どれも他の代わりにならない',
    blocks: [{ type: 'matrix', labelWidth: 150, columns: [{ title: 'チケットの暗号化', icon: 'lock' }, { title: 'PAC の署名検証', icon: 'badge-check' }, { title: 'SID filtering', icon: 'filter' }],
      rows: [
        { title: '確かめること', cells: [
          { title: '対象サービスが自分宛ての\nチケットを扱えること' },
          { title: '認可データが想定した認証機関から\n出たことと改変されていないこと' },
          { title: '署名が正しくてもリソースフォレストの\n特権 SID を相手に主張させないこと' }] },
        { title: '使うもの・決め手', cells: [
          { title: 'サービスの鍵' },
          { title: 'サーバー署名はサービス側の鍵\nKDC 署名は KDC 側の鍵' },
          { title: '信頼の種類と境界の種類' }] }
      ] }],
    footer: '3つは別の問いで、どれも省けない\n署名を検証しても、任意の特権 SID まで受け入れてよいわけではない。SID filtering があっても、PAC の完全性の検証は省かない', footerStrong: true },

  { id: '29-trusts-15', title: 'SID フィルタリングが落とす SID', message: '署名が正しくても、R の特権 SID のように通せない SID は受け入れない',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'a', title: 'A フォレスト（PAC を作る側）', icon: 'building-2', nodes: [
        { id: 'l0', title: '利用者の SID', detail: 'アカウントドメインの SID' },
        { id: 'l1', title: 'グループの SID', detail: 'A のグループ' },
        { id: 'l2', title: 'R の特権 SID', detail: '相手の管理者が\n混入させうる', tone: 'warn' }] },
      { id: 'h', title: 'SID を選ぶ', icon: 'filter', nodes: [{ id: 'hub', title: 'SID filtering', detail: '信頼の境界の種類に\n応じて通す SID を\n決める', icon: 'filter' }] },
      { id: 'r', title: 'R フォレスト（PAC を受け取る側）', icon: 'building-2', nodes: [
        { id: 'r0', title: '利用者の SID', detail: '受け入れる', tone: 'ok' },
        { id: 'r1', title: 'グループの SID', detail: '受け入れる', tone: 'ok' },
        { id: 'r2', title: 'R の特権 SID', detail: '落とされる', tone: 'ng' }] }
    ], links: [
      { from: 'l0', to: 'hub' }, { from: 'l1', to: 'hub' }, { from: 'l2', to: 'hub' },
      { from: 'hub', to: 'r0' }, { from: 'hub', to: 'r1' }, { from: 'hub', to: 'r2' }] }] },

  { id: '29-trusts-16', title: '境界の種類ごとに通す SID', message: '検疫された外部信頼は直接信頼した相手の SID だけを通し、PIM だけは信頼する側の SID も受け入れる',
    caption: 'MS-PAC が区別する境界ごとの SID 受容規則を示す。検疫ビット 0x4 が付いた外部信頼（QuarantinedExternal）は直接信頼したドメインの SID だけを通す。PIM だけは信頼する側のフォレストの SID も相手から受け入れるため、通常の二組織間の業務共有には推奨されない。',
    blocks: [{ type: 'matrix', labelWidth: 250, columns: [{ title: '境界の種類の説明', icon: 'info' }, { title: '通す SID', icon: 'filter' }],
      rows: [
        { title: 'CrossForest', cells: ['フォレスト信頼', { title: '相手のドメインの SID を通す', detail: '信頼する側のフォレストの SID は通さない' }] },
        { title: 'External', cells: ['検疫を外した外部信頼など', { title: '自フォレストの SID は通さない', detail: '/quarantine:no や TREAT_AS_EXTERNAL（0x40）の状態' }] },
        { title: 'QuarantinedExternal', cells: ['検疫された外部信頼（検疫ビット付き）', { title: '直接信頼したドメインの SID だけ通す', detail: '検疫ビット 0x4（/quarantine:yes）が付いた状態', tone: 'ok' }] },
        { title: 'QuarantinedWithinForest', cells: ['フォレスト内の検疫された境界', { title: '通せるのは2種類の SID だけ', detail: 'Enterprise Domain Controllers と TDO 記載の SID' }] },
        { title: 'PIM', cells: ['特権の管理のための構成', { title: '信頼する側の SID も受け入れる', detail: 'フォレスト推移の信頼でだけ評価される', tone: 'warn' }] }
      ] }],
    footer: 'PIM は通常の二組織間の業務共有には推奨されない' },

  { id: '29-trusts-18', title: 'NTLM のパススルー認証の経路', message: 'リソースサーバーが自ドメインの DC へ検証を依頼し、DC が必要なら検証を渡して、検証情報が戻る',
    blocks: [
      { type: 'topology', gap: 130, groups: [
        { id: 'gc', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント' }] },
        { id: 'gs', title: 'リソースサーバー', icon: 'hard-drive', nodes: [{ id: 'sv', title: 'リソースサーバー', detail: 'トークンを\n構成する' }] },
        { id: 'gr', title: 'リソース側', icon: S, nodes: [{ id: 'rd', title: 'リソース側の DC' }] },
        { id: 'ga', title: 'アカウント側', icon: S, nodes: [{ id: 'ad', title: 'アカウント側の\nDC', detail: '利用者のドメイン' }] }
      ], links: [
        { from: 'cl', to: 'sv', label: '1：接続' },
        { from: 'sv', to: 'rd', label: '2：Netlogon', dy: -14 }, { from: 'rd', to: 'sv', label: '5：検証情報', dy: 14 },
        { from: 'rd', to: 'ad', label: '3：パススルー', dy: -14 }, { from: 'ad', to: 'rd', label: '4：検証情報', dy: 14 }] },
      { type: 'grid', groups: [{ title: '自ドメインにアカウントがないとき：DC が検証を渡す先', cols: 3, items: [
        { name: '直接の信頼がある', detail: '利用者のドメインの DC へ渡す', icon: 'circle-check' },
        { name: '直接の信頼がない', detail: '推移的な経路の\n次のドメインへ渡す', icon: 'route' },
        { name: 'どちらもない', detail: '認証を拒否する', icon: 'circle-x' }] }] }
    ],
    footer: 'Kerberos との違い\nチケットを事前に取得する Kerberos と違い、\nNTLM ではリソースサーバーから DC への通信が直接の依存になる。\nクライアントから相手 KDC への88番ポートの試験だけでは、この経路を検証できない', footerStrong: true },

  { id: '29-trusts-19', title: '信頼を通る通信の向き', message: '信頼のセキュアチャネルと DC の検索は、利用者のアクセスとは逆向きに R の DC から A の DC へ向かう',
    blocks: [{ type: 'topology', gap: 260, groups: [
      { id: 'a', title: 'アカウント側 A（信頼される側）', icon: 'building-2', nodes: [
        { id: 'cl', title: 'A の利用者の端末', icon: 'monitor' }, { id: 'ad', title: 'A の DC', icon: S }] },
      { id: 'r', title: 'リソース側 R（信頼する側）', icon: 'building-2', nodes: [
        { id: 'sv', title: 'R のリソースサーバー', icon: 'hard-drive' }, { id: 'rd', title: 'R の DC', icon: S }] }
    ], links: [
      { from: 'cl', to: 'sv', label: 'SMB 445' }, { from: 'cl', to: 'ad', label: 'Kerberos 88' }, { from: 'sv', to: 'rd', label: 'NTLM の検証' },
      { from: 'rd', to: 'ad', label: 'RPC の動的ポート', dy: -14 }, { from: 'rd', to: 'ad', label: 'DNS 53・CLDAP 389', dy: 14 }] }],
    footer: 'ファイアウォール規則はアクセスの向きだけで決めない\nセキュアチャネルと DC の検索は信頼する側の DC から始まり、NTLM ではリソース側から A の DC へ検証が向かう', footerStrong: true }
];
