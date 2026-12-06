// 第28章 ドメイン名の変更の図（svgfig の型による定義）。中身は diagrams/src/28-domain-rename.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '28-domain-rename-05', title: 'UPN の変更とドメイン名の変更の違い', message: 'UPN の変更で変わるのはユーザーの属性とサフィックスの一覧だけで、ドメインの名前と SID は変わらない',
    blocks: [{ type: 'matrix', labelWidth: 170, columns: [{ title: 'UPN サフィックスの変更', icon: 'at-sign' }, { title: 'ドメイン名の変更', icon: 'building-2', tone: 'acc' }],
      rows: [
        { title: '変わるもの', cells: [{ title: 'UPN の値', detail: 'ユーザーの属性1つ\nフォレストのサフィックス一覧' }, { title: 'ドメインの名前', detail: 'DNS 名と NetBIOS 名\ncrossRef・DN・DNS・SPN', tone: 'acc' }] },
        { title: '変わらないもの', cells: [{ title: 'ドメインの識別', detail: 'DNS 名・NetBIOS 名・SID\nユーザーの DN' }, { title: 'ドメインの GUID と SID', detail: '旧来の仕組みが保つ', tone: 'acc' }] },
        { title: '影響が出る先', cells: [{ title: 'UPN をキーにする先', detail: 'クラウド連携・メール\nアプリケーション' }, { title: '名前を文字列で持つ設定', detail: 'ディレクトリは値を知らず\n自動では書き換わらない', tone: 'acc' }] }
      ] }] },

  { id: '28-domain-rename-06', title: '名前を変えたい目的と選べる手段', message: '目的ごとに、名前を変えずに済む手段、新フォレストへの移行、旧来の名前変更を対応付ける',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gp', title: '名前を変えたい目的', icon: 'target', nodes: [
        { id: 'p0', title: '利用者のサインイン名', detail: '新しいブランドに合わせる' },
        { id: 'p1', title: '公開サービスの URL', detail: 'サービスの DNS 名を変える' },
        { id: 'p2', title: '単一ラベルの AD 名', detail: 'サフィックスのない1語の DNS 名' },
        { id: 'p3', title: 'フォレスト内のドメイン階層', detail: '親子の関係を変える' },
        { id: 'p4', title: '別会社のフォレストへの統合', detail: 'ユーザーとコンピューターを移す' }] },
      { id: 'gm', title: '選べる手段', icon: 'route', nodes: [
        { id: 'm0', title: 'UPN サフィックスの変更', detail: 'ドメインの名前には触れない' },
        { id: 'm1', title: 'DNS・TLS・SPN の変更', detail: 'サービス側の名前を変える' },
        { id: 'm2', title: '新フォレストへの移行を評価', detail: '副作用はないが、\n主体を移す複雑さがある' },
        { id: 'm3', title: '旧来のドメイン名変更', detail: '現行の Microsoft アプリケーションは非対応', tone: 'warn' },
        { id: 'm4', title: '名前変更ではなく移行', detail: '新しい SID のアカウントになる' }] }
    ], links: [{ from: 'p0', to: 'm0' }, { from: 'p1', to: 'm1' }, { from: 'p2', to: 'm2' }, { from: 'p3', to: 'm3' }, { from: 'p4', to: 'm4' }] }] },

  { id: '28-domain-rename-07', title: '名前変更のサポートについて資料から言えること', message: '資料で確かめられていることと、資料からは言えないことを分ける',
    blocks: [{ type: 'grid', groups: [
      { title: '資料で確かめられていること', tone: 'ok', cols: 3, rowHeight: 130, items: [
        { name: '現行の Microsoft アプリケーション', detail: 'ドメイン名変更をサポートしないと\n単一ラベルの資料が明記している', icon: 'circle-check' },
        { name: 'Windows Server 2003 から\nWindows Server 2012 R2\nまでを対象とする手順', detail: 'それより新しい版には\n何も述べていない', icon: 'file-text' },
        { name: 'GPfixup の現行資料', detail: '名前変更の後に GPO とリンクの\n名前の依存を直すコマンドと説明', icon: 'terminal' }] },
      { title: '資料からは言えないこと', tone: 'weak', cols: 3, rowHeight: 130, items: [
        { name: 'AD DS 単体の Windows Server 2025', detail: '「サポートされる」とも\n「廃止された」とも結論できない', icon: 'circle-help' },
        { name: 'Rendom の実行ファイル', detail: 'Windows Server 2025 にも残るが\nそれだけではサポート根拠にならない', icon: 'terminal' },
        { name: '文書や機構が公開されていること', detail: 'その機構を使った構成を現在\nサポートする根拠にはならない', icon: 'book-open' }] }
    ] }],
    footer: '実施可否は対象 OS と全依存製品の現行サポート条件で決まる\nコマンドや仕様の存在自体はサポートの根拠にならない', footerStrong: true },

  { id: '28-domain-rename-08', title: '名前変更で変わるものと保たれるもの', message: 'GUID と SID は保たれ、ACL は残るが、名前を文字列で持つアプリケーションの設定は古い名前のまま失敗する',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'dom', title: 'ドメイン（名前変更の前後）', icon: 'building-2', nodes: [
        { id: 'keep', title: '保たれる識別', detail: 'ドメインの GUID と SID\n主体の SID と GUID\nどれも変えられない', icon: 'fingerprint-pattern' },
        { id: 'chg', title: '変わる名前', detail: 'DNS 名は old.ad.example.com から\nnew.ad.example.com に変わる\nNetBIOS 名と DN も新しい名前になる', icon: 'tag' }] },
      { id: 'res', title: '名前変更の後の動き', icon: 'route', nodes: [
        { id: 'acl', title: 'アクセス許可（ACL）', detail: 'アカウントを SID で指す\n名前変更の後も働く', icon: 'shield-check', tone: 'ok' },
        { id: 'app', title: 'アプリケーションの設定', detail: 'DN・ドメイン名・UPN・URL\nUNC を文字列で保存している\n古い名前のまま失敗する', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'keep', to: 'acl', label: 'SID で指す' }, { from: 'chg', to: 'app', label: '文字列で指す' }] }] },

  { id: '28-domain-rename-09', title: '制御端末と DC の間で流れる指示と要求', message: '更新指示は構成 NC の複製で全 DC に届き、続けて制御端末から各 DC へ要求を送る',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'ctl', title: '制御端末\n（DC ではないメンバーコンピューター）', icon: 'monitor', nodes: [{ id: 'rendom', title: 'Rendom（rendom.exe）', detail: '目標を Domainlist.xml から読み\n各 DC の状態を DClist.xml に書く', icon: 'terminal' }] },
      { id: 'forest', title: 'フォレスト\n構成 NC の複製で、更新指示と別名が\n通常の複製で全 DC へ届く', icon: 'network', nodes: [
        { id: 'dnm', title: 'ドメイン名前付けマスター', detail: '更新指示の書き込み先', icon: S },
        { id: 'dc1', title: 'DC1', icon: S }, { id: 'dc2', title: 'DC2', icon: S }, { id: 'dc3', title: 'DC3', icon: S }] }
    ], links: [
      { from: 'rendom', to: 'dnm', label: '書き込み' }, { from: 'rendom', to: 'dc1', label: 'RPC' }, { from: 'rendom', to: 'dc2', label: 'RPC' }, { from: 'rendom', to: 'dc3', label: 'RPC' }] }] },

  { id: '28-domain-rename-10', title: 'Rendom が扱う2つのファイルと更新スクリプト', message: 'Domainlist.xml を読んで更新スクリプトを生成し、DC は Signature を検証してから Test と Action を実行する',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'g1', title: '入力と生成', icon: 'file-text', nodes: [
        { id: 'dl', title: 'Domainlist.xml', detail: '管理者が編集する目標\n（入力）', icon: 'file-text' },
        { id: 'rd', title: 'Rendom', detail: '目標を読み\n更新指示を生成する', icon: 'terminal' }] },
      { id: 'g2', title: '出力', icon: 'file-output', nodes: [
        { id: 'dc', title: 'DClist.xml', detail: '各 DC の進行状態と\n最後のエラー（出力）', icon: 'file-text' },
        { id: 'sc', title: '更新スクリプト', detail: '実装固有の XML 形式\n手で作った指示は DC に\n受け付けられない', icon: 'file-code' }] },
      { id: 'g3', title: 'スクリプトの中身と実行', icon: 'list', nodes: [
        { id: 'dcd', title: '各 DC', detail: 'Signature を検証し\nTest と Action を実行する', icon: S },
        { id: 't1', title: 'Test', detail: '読み取りのトランザクションで\nDC の状態を確かめる' },
        { id: 't2', title: 'Action', detail: '更新トランザクション\nDB を書き換える' },
        { id: 't3', title: 'Signature', detail: 'Rendom が作ったと\n示すハッシュ' }] }
    ], links: [
      { from: 'dl', to: 'rd', label: '読む' }, { from: 'rd', to: 'dc', label: '書く' }, { from: 'rd', to: 'sc', label: '生成' },
      { from: 'sc', to: 'dcd', label: 'DC が使う', dash: true }, { from: 'sc', to: 't1', dash: true }, { from: 'sc', to: 't2', dash: true }, { from: 'sc', to: 't3', dash: true }] }] },

  { id: '28-domain-rename-01', title: '各 DC の状態と遷移', message: '状態が進むのは成功の応答を受け取ったときだけで、失敗した DC は元の状態に残って再実行できる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ga', title: '指示と事前公開の後', icon: 'flag', nodes: [
        { id: 'n1', title: '/prepare の失敗', detail: '到達できない・\n検査に失敗\nエラーを記録して\nInitial に残る', tone: 'ng' },
        { id: 's1', title: 'Initial', detail: '途中の状態\n指示と事前公開の後' }] },
      { id: 'gb', title: '各 DC で検査済み', icon: 'flag', weight: 1.3, nodes: [
        { id: 'n2', title: '/execute の失敗', detail: '到達できない・\n再検証に失敗\nエラーを記録して\nPrepared に残る', tone: 'ng' },
        { id: 's2', title: 'Prepared', detail: '途中の状態\n各 DC で検査済み' },
        { id: 's4', title: 'Error', detail: '最終状態\n回復できないと判断した\n失敗。段階と DC の\n状態を調べる', tone: 'ng' }] },
      { id: 'gc', title: '更新と再起動の完了、\nその後の後処理', icon: 'flag', nodes: [
        { id: 's3', title: 'Done', detail: '最終状態\n更新と再起動が完了', tone: 'ok' },
        { id: 's5', title: '後処理', detail: 'GPO・旧名・凍結解除' }] }
    ], links: [
      { from: 's1', to: 's2', label: '/prepare' }, { from: 's2', to: 's3', label: '/execute' }, { from: 's2', to: 's4', label: '回復できない失敗' }, { from: 's3', to: 's5', label: '全 DC の完了後' },
      { from: 'n1', to: 's1', label: '失敗したとき', dash: true }, { from: 'n2', to: 's2', label: '失敗したとき', dash: true }] }],
    footer: '状態が進むのは、Rendom が DC から成功の応答を受け取ったときである\nInitial と Prepared は途中の状態、Done と Error は最終状態である', footerStrong: true },

  { id: '28-domain-rename-11', title: '旧手順の全体像', message: '旧手順は、準備、構成の凍結中の実行、後処理の12段階で進む',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'b1', title: '準備：\nディレクトリはまだ変わらない', icon: 'clipboard-list', nodes: [
        { id: 's1', title: '1 条件を整える', detail: '機能レベル・信頼\nDNS ゾーン' },
        { id: 's2', title: '2 /list', detail: '現在の構造を\nファイルに出力' },
        { id: 's3', title: '3 目標を編集', detail: 'Domainlist.xml\nDNS 名・NetBIOS 名' },
        { id: 's4', title: '4 /showforest', detail: '編集後の構造を\n表示するだけ' }] },
      { id: 'b2', title: '構成の凍結中\n（/upload から /end まで）', icon: 'lock', nodes: [
        { id: 's5', title: '5 /upload', detail: '目標を検証して\n指示と別名を書く' },
        { id: 's6', title: '6 事前公開', detail: 'DNS と SPN を\n新旧の名前で登録' },
        { id: 's7', title: '7 /prepare', detail: '各 DC が検査して\nPrepared になる' },
        { id: 's8', title: '8 /execute', detail: '各 DC が更新して\n再起動する' }] },
      { id: 'b3', title: '後処理', icon: 'wrench', nodes: [
        { id: 's9', title: '9 /end', detail: '構成の凍結を\n解除する' },
        { id: 's10', title: '10 後処理', detail: '外部信頼の再作成\nGPO・メンバー端末' },
        { id: 's11', title: '11 /clean', detail: '古い名前を\n後始末する' },
        { id: 's12', title: '12 DC の名前変更', detail: '必要なら完了後に\n別に行う' }] }
    ], links: [
      { from: 's1', to: 's2' }, { from: 's2', to: 's3' }, { from: 's3', to: 's4' }, { from: 's4', to: 's5' },
      { from: 's5', to: 's6' }, { from: 's6', to: 's7' }, { from: 's7', to: 's8' }, { from: 's8', to: 's9' },
      { from: 's9', to: 's10' }, { from: 's10', to: 's11' }, { from: 's11', to: 's12' }] }] },

  { id: '28-domain-rename-22', title: '名前依存の6つの種類', message: '同じ旧名でも、保存場所、直す担当、直したことの確かめ方が種類ごとに違う',
    blocks: [{ type: 'grid', groups: [{ title: '旧ドメイン名が入る場所の6つの種類', cols: 3, rowHeight: 120, items: [
      { name: '認証名', detail: 'SPN・UPN\nNetBIOS 名', icon: 'key-round' },
      { name: '所在名', detail: 'SRV・A/AAAA・GUID CNAME\nアプリが固定する LDAP ホスト', icon: 'map-pin' },
      { name: 'ディレクトリ位置', detail: '保存済みの DN\n起点コンテナー・検索のベース DN', icon: 'folder-tree' },
      { name: 'ファイルパス', detail: 'SYSVOL・ホームディレクトリ\nプロファイル・配布共有', icon: 'folder' },
      { name: '証明書に署名された名前', detail: '主体名・SAN\nAIA・CDP', icon: 'badge-check' },
      { name: '外部製品が保存した識別', detail: '監視・バックアップ・ID 同期\nアプリ内のユーザー表', icon: 'package' }] }] }],
    footer: '同じ旧ドメイン名が入っていても\n保存場所、直す担当、直したことの確かめ方が種類ごとに違う', footerStrong: true },

  { id: '28-domain-rename-03', title: '子ドメインを別の親へ移す前後の信頼', relabel: { 'ショートカット信頼（先に作る）': 'ショートカット信頼' }, message: '先に作ったショートカット信頼が、名前変更の後は親子信頼の役を果たす',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'bg', title: '変更前：\nunit は east の子', icon: 'building-2', nodes: [
        { id: 'br', title: 'ad.example.com', detail: 'フォレストルート', icon: 'crown' },
        { id: 'be', title: 'east.ad.example.com', icon: 'building-2' },
        { id: 'bu', title: 'unit.east.ad.example.com', icon: 'building-2' }] },
      { id: 'sc', title: '先に作る信頼', icon: 'link', nodes: [{ id: 'scn', title: 'ショートカット信頼\n（先に作る）', detail: 'unit と\nad.example.com の間' }] },
      { id: 'ag', title: '変更後：\nunit は ad.example.com の子', icon: 'building-2', nodes: [
        { id: 'ae', title: 'east.ad.example.com', icon: 'building-2' },
        { id: 'ar', title: 'ad.example.com', detail: 'フォレストルート', icon: 'crown' },
        { id: 'au', title: 'unit.ad.example.com', icon: 'building-2' }] }
    ], links: [
      { from: 'br', to: 'be', label: '親子信頼' }, { from: 'be', to: 'bu', label: '親子信頼' },
      { from: 'br', to: 'scn', dash: true }, { from: 'scn', to: 'bu', dash: true },
      { from: 'ar', to: 'ae', label: '親子信頼' }, { from: 'ar', to: 'au', label: '親子信頼の役' }] }] },

  { id: '28-domain-rename-04', title: 'ドメイン再配置の前に用意する信頼の三例', message: 'どの例でも、先に作った信頼が名前変更の後の親子信頼かツリールート信頼の役を果たす',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'm0', title: '子ドメインを別の親へ移す', icon: 'folder-tree', nodes: [
        { id: 't0', title: 'unit', detail: 'unit.east.ad.example.com', icon: 'building-2' },
        { id: 'a0', title: 'ショートカット信頼', detail: 'unit と\nad.example.com の間' },
        { id: 'b0', title: '親子信頼の役', detail: 'unit と\nad.example.com の間', tone: 'ok' }] },
      { id: 'm1', title: '中間と子を別々に移す', icon: 'folder-tree', nodes: [
        { id: 't1', title: '移すドメイン', detail: 'hr.sales と payroll.hr.sales', icon: 'building-2' },
        { id: 'a1', title: 'ショートカット信頼', detail: 'eu と hr.sales の間\nsales と payroll.hr.sales の間' },
        { id: 'b1', title: '親子の関係', detail: 'eu の子が hr.sales\nsales の子が payroll.hr.sales', tone: 'ok' }] },
      { id: 'm2', title: '新しいツリーのルートにする', icon: 'folder-tree', nodes: [
        { id: 't2', title: '移すドメイン', detail: '別の DNS ツリーのルートになる', icon: 'building-2' },
        { id: 'a2', title: 'ショートカット信頼', detail: '移すドメインと\nフォレストルートの間' },
        { id: 'b2', title: 'ツリールート信頼', detail: '新しいツリールートと\nフォレストルートの間', tone: 'ok' }] }
    ], links: [
      { from: 't0', to: 'a0', label: '先に' }, { from: 'a0', to: 'b0', label: '名前変更' },
      { from: 't1', to: 'a1', label: '先に' }, { from: 'a1', to: 'b1', label: '名前変更' },
      { from: 't2', to: 'a2', label: '先に' }, { from: 'a2', to: 'b2', label: '名前変更' }] }] },

  { id: '28-domain-rename-12', title: 'メンバーのプライマリ DNS サフィックスは変わるか', message: 'ドメイン参加に追随し、GPO の固定値がなければ自動で変わる',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'g0', title: 'メンバーコンピューターの\nプライマリ DNS サフィックス', icon: 'monitor', nodes: [
        { id: 'hd', title: '判断の対象', detail: 'メンバーコンピューターの\nプライマリ DNS サフィックス', icon: 'monitor' },
        { id: 'q1', title: 'ドメイン参加の\n状態に追随する設定か', icon: 'circle-help' },
        { id: 'q2', title: 'GPO で固定の\nサフィックスを配っているか', icon: 'circle-help' }] },
      { id: 'g1', title: '結果', icon: 'route', nodes: [
        { id: 'ind', title: '個別に扱う', detail: '独立サフィックス\nマルチホーム・切断端末' },
        { id: 'gpo', title: '固定のまま', detail: '配る前に\nmsDS-AllowedDNSSuffixes へ\n新しいサフィックスを加える' },
        { id: 'ok', title: '自動で変わる', detail: 'FQDN が変わる\n短いホスト名は同じ', tone: 'ok' }] }
    ], links: [
      { from: 'hd', to: 'q1' }, { from: 'q1', to: 'q2', label: 'はい' }, { from: 'q1', to: 'ind', label: 'いいえ' },
      { from: 'q2', to: 'gpo', label: 'はい' }, { from: 'q2', to: 'ok', label: 'いいえ' }] }] },

  { id: '28-domain-rename-13', title: 'Domainlist.xml の1項目の構成', message: '編集するのは DNSname と NetBiosName で、GUID は変えられない',
    blocks: [{ type: 'matrix', labelWidth: 200, columns: [{ title: '1項目（1つのパーティション）の要素', icon: 'file-code' }, { title: '扱い', icon: 'info' }],
      rows: [
        { title: '<GUID>', cells: ['既存パーティションの安定した識別', { title: '変えられない', tone: 'ng' }] },
        { title: '<DNSname>', cells: ['新しい DNS 名を書く', { title: '編集する', tone: 'ok' }] },
        { title: '<NetBiosName>', cells: ['新しい NetBIOS 名を書く\n（アプリケーション NC には NetBIOS 名がない）', { title: '編集する', tone: 'ok' }] },
        { title: '<DcName>', cells: ['DC の DNS ホスト名を書く\n書かなければ任意の DC', { title: '読み取り元の DC' }] }
      ] }],
    footer: '項目はドメインのほかにも並ぶ\nDomainDnsZones と ForestDnsZones のアプリケーションパーティションも1項目ずつ', footerStrong: true },

  { id: '28-domain-rename-14', title: 'コマンドごとに変わる crossRef と Partitions の値', message: '/upload で更新指示と別名が入り、/execute で入れ替わり、/end と/clean で消える',
    blocks: [{ type: 'timeline', phases: ['名前変更の前', '/upload の後', { title: '/execute の後', sub: 'DC ごとに入れ替わる' }, '/end の後', '/clean の後'], labelWidth: 280, rowHeight: 100,
      rows: [
        { title: 'Partitions コンテナーの\nmsDS-UpdateScript', icon: 'database', spans: [
          { cols: 1, title: '空' },
          { cols: 2, title: '更新指示', detail: '値が入っている間は構成が凍結される', tone: 'warn' },
          { cols: 2, title: '空' }] },
        { title: '名前を変えるドメインの\ncrossRef：dnsRoot', icon: 'file-text', spans: [
          { cols: 2, title: '旧名', detail: '現在の正式名' },
          { cols: 3, title: '新名', detail: '新しい正式名', tone: 'ok' }] },
        { title: '同じ crossRef：\nmsDS-DnsRootAlias', icon: 'file-text', spans: [
          { cols: 1, title: '空' },
          { cols: 1, title: '新名' },
          { cols: 2, title: '旧名', detail: '別名として残り、探索を支える' },
          { cols: 1, title: '空' }] }
      ] }] },

  { id: '28-domain-rename-15', title: '新名の SRV が指すホスト名', message: '対象のホスト名まで新名にすると、対応する A レコードがなく DC に届かない',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'ug', title: '準備段階：\n所有者は新名、対象は旧名のまま', icon: 'circle-check', nodes: [
        { id: 'us', title: 'SRV レコード', detail: '所有者 new.ad.example.com\n対象 dc1.old.ad.example.com', icon: 'list' },
        { id: 'ua', title: 'A レコード', detail: 'dc1.old.ad.example.com\nのアドレスを持つ', icon: 'map-pin' },
        { id: 'ud', title: 'dc1', detail: 'ホスト名は\n旧名のまま', icon: S, tone: 'ok' }] },
      { id: 'vg', title: '対象まで新名に書き換えた場合', icon: 'circle-x', nodes: [
        { id: 'vs', title: 'SRV レコード', detail: '所有者 new.ad.example.com\n対象 dc1.new.ad.example.com', icon: 'list' },
        { id: 'va', title: 'A レコードがない', detail: 'dc1.new.ad.example.com\nは登録されていない', icon: 'map-pin' },
        { id: 'vd', title: 'dc1', detail: '届かない', icon: S, tone: 'ng' }] }
    ], links: [
      { from: 'us', to: 'ua', label: '対象を引く' }, { from: 'ua', to: 'ud', label: 'アドレス' },
      { from: 'vs', to: 'va', label: '対象を引く' }, { from: 'va', to: 'vd', label: 'アドレス' }] }] },

  { id: '28-domain-rename-16', title: '事前公開がないと起きる循環', message: '事前公開を省くと、複製できないために必要な DNS 情報が届かないという循環に入る',
    blocks: [{ type: 'topology', gap: 160, groups: [
      { id: 'ga', title: '事前公開を省いた場合に生じる\n複製と名前解決の循環依存', icon: 'refresh-cw', nodes: [
        { id: 'l1', title: '新名で相手を探す', detail: '更新後の DC が\n新フォレスト名の\nCNAME を引く' },
        { id: 'l4', title: 'DNS 情報が届かない', detail: '必要な DNS 情報は\n複製で届くはずだった', tone: 'ng' }] },
      { id: 'gb', title: '循環の続き', icon: 'refresh-cw', nodes: [
        { id: 'l2', title: '新名の情報がない', detail: '新フォレスト名側の\nGUID CNAME が\nまだ登録されていない' },
        { id: 'l3', title: '複製できない', detail: '複製相手の DC を\n見つけられない', tone: 'ng' }] },
      { id: 'gf', title: '断つ方法', icon: 'shield-check', nodes: [{ id: 'fix', title: '事前公開', detail: '更新前の正常な経路で\n新名の CNAME を\n全権威 DNS サーバーへ\n届けておく', tone: 'ok' }] }
    ], links: [
      { from: 'l1', to: 'l2', label: '1' }, { from: 'l2', to: 'l3', label: '2' }, { from: 'l3', to: 'l4', label: '3' }, { from: 'l4', to: 'l1', label: '4' },
      { from: 'fix', to: 'l2', label: '先に登録' }] }] },

  { id: '28-domain-rename-17', title: 'フォレスト名を含む2つの名前と事前公開', message: 'フォレスト名の部分が変わるため、新しい名前の CNAME と SPN を先に公開する',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'cg', title: '複製相手を探す DNS の名前（CNAME）', icon: 'globe', nodes: [
        { id: 'c0', title: '<DSA-GUID>', detail: 'NTDS Settings の\nobjectGUID' },
        { id: 'c1', title: '._msdcs.' },
        { id: 'c2', title: '<フォレスト名>', detail: 'フォレストルートの\n名前が変わると変わる' },
        { id: 'cr', title: '新名を事前公開', detail: '新名の CNAME を\n権威を持つ全 DNS\nサーバーへ届ける', tone: 'ok' }] },
      { id: 'sg', title: '複製の相互認証に使う SPN', icon: 'key-round', nodes: [
        { id: 's0', title: 'RPC の GUID', detail: 'E3514235-4B06-11D1-\nAB04-00C04FC2DCD2' },
        { id: 's1', title: '<DSA GUID>', detail: '上の名前と\n同じ値' },
        { id: 's2', title: '<フォレスト DNS 名>', detail: '名前が変わると\n文字列が変わる' },
        { id: 'sr', title: '新名を事前公開', detail: '新名の SPN を\nドメインの全 DC と\n全 GC へ届ける', tone: 'ok' }] }
    ], links: [{ from: 'c2', to: 'cr' }, { from: 's2', to: 'sr' }] }] },

  { id: '28-domain-rename-02', title: '新名の事前公開と複製継続', message: 'Netlogon が新旧の SRV と GUID CNAME を、DSA が新旧の SPN を登録し、切り替えの後も複製が続く',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g1', title: '別名', icon: 'tag', nodes: [{ id: 'al', title: 'msDS-DnsRootAlias', detail: 'crossRef の属性。\n新しい DNS 名を持ち\n構成 NC の複製で\n全 DC へ届く' }] },
      { id: 'g2', title: '登録する側', icon: S, nodes: [
        { id: 'nl', title: 'Netlogon', detail: '新旧の SRV と\nGUID CNAME を登録' },
        { id: 'ds', title: 'DSA', detail: 'DC の SPN を\n新旧の名前で登録' }] },
      { id: 'g3', title: '届く先と結果', icon: 'globe', nodes: [
        { id: 'dn', title: '権威を持つ\n全 DNS サーバー', detail: '新旧のレコードが\n届く' },
        { id: 'rs', title: '切り替えの後も\n複製が続く', detail: '新しい名前で相手を見つけ\n正しい鍵で相互認証できる', tone: 'ok' },
        { id: 'gc', title: 'ドメインの全 DC と\n全 GC', detail: '新旧の SPN が\n複製で届く' }] }
    ], links: [
      { from: 'al', to: 'nl', label: '別名を受け取る' }, { from: 'al', to: 'ds', label: '別名を受け取る' },
      { from: 'nl', to: 'dn', label: '登録' }, { from: 'ds', to: 'gc', label: '登録' },
      { from: 'dn', to: 'rs', label: '所在の解決' }, { from: 'gc', to: 'rs', label: '鍵の対応' }] }] },

  { id: '28-domain-rename-18', title: '/prepare と /execute で DC の中で起こること', message: '/prepare で検査して Prepared になり、/execute で更新と再起動をして Done になる',
    blocks: [{ type: 'lanes', lanes: [{ id: 't', title: '制御端末（Rendom）', icon: 'monitor' }, { id: 'd', title: '各 DC', icon: S }],
      steps: [
        { id: 'a0', lane: 't', row: 0, title: '/prepare を送る', detail: '署名と暗号化をした RPC を\n全 DC へ並列に送る' },
        { id: 'b0', lane: 'd', row: 0, title: '検査する', detail: '認可・署名・Test\n失敗した DC は Initial に残る' },
        { id: 'a1', lane: 't', row: 1, title: '/execute を送る', detail: '全 DC が Prepared かを\n状態ファイルで確かめる' },
        { id: 'b1', lane: 'd', row: 1, title: '更新する', detail: 'Test を再確認して\nsingle-user mode で Action' },
        { id: 'b2', lane: 'd', row: 2, title: '再起動する', detail: '内部のデータ構造を\n作り直す' },
        { id: 'a2', lane: 't', row: 2, title: '状態を Done にする', detail: '成功の応答を\n受け取ったとき', tone: 'ok' }],
      links: [
        { from: 'a0', to: 'b0', label: '検査の要求', n: '1', dy: -14 }, { from: 'b0', to: 'a0', label: '成功の応答', n: '2', dy: 14 },
        { from: 'a1', to: 'b1', label: '実行の要求', n: '3' }, { from: 'b1', to: 'b2' },
        { from: 'b2', to: 'a2', label: '成功の応答', n: '4' }] }] },

  { id: '28-domain-rename-19', title: 'Replication Epoch が違う DC 同士は複製できない', message: '更新済みの DC と未更新の DC は、Epoch が違うので複製 RPC が許されない',
    blocks: [
      { type: 'topology', gap: 220, groups: [
        { id: 'up', title: '更新済みの DC', icon: 'circle-check', nodes: [
          { id: 'd2', title: 'dc02', detail: '更新済み\nEpoch が1増えた', icon: S },
          { id: 'd1', title: 'dc01', detail: '更新済み\nEpoch が1増えた', icon: S }] },
        { id: 'od', title: '更新されていない DC', icon: 'circle-x', nodes: [
          { id: 'd3', title: 'dc03', detail: '更新できなかった\n古い名前・古い Epoch', icon: S, tone: 'ng' },
          { id: 'd4', title: 'dc04', detail: 'バックアップから戻した\n古い名前・古い Epoch', icon: S, tone: 'ng' }] }
      ], links: [{ from: 'd2', to: 'd3', label: '複製 RPC を許さない', dash: true }] },
      { type: 'grid', groups: [{ title: 'Replication Epoch の扱い', cols: 2, items: [
        { name: 'Replication Epoch は複製されない値', detail: '各 DC が自分のトランザクションの中で1増やす\n値だけを手で合わせても名前変更は終わらない', icon: 'hash' },
        { name: '完了とするなら', detail: '旧手順では、Done にならない DC は降格するか\nサービスから切り離すことが求められた', icon: 'circle-check' }] }] }
    ], footer: 'Epoch は複製されず、各 DC が自分で増やす' },

  { id: '28-domain-rename-20', title: 'Gpfixup が直すものと直さないもの', message: 'Gpfixup が直すのは gpLink、gPCFileSysPath、ソフトウェアのインストールの情報で、ほかは古い名前のまま残りうる',
    blocks: [
      { type: 'topology', gap: 190, groups: [
        { id: 'gou', title: 'Gpfixup が直す参照\n（GPO は AD のオブジェクトと\nSYSVOL のファイルの組）', icon: 'wrench', nodes: [{ id: 'ou', title: 'リンクの置き場所', detail: 'サイト・ドメイン・OU', icon: 'folder' }] },
        { id: 'ggo', title: 'GPO のオブジェクト', icon: 'database', nodes: [{ id: 'go', title: 'GPO のオブジェクト', detail: 'AD 内にある', icon: 'database' }] },
        { id: 'gsv', title: 'GPO のファイルなど', icon: 'folder', nodes: [
          { id: 'sv', title: 'GPO のファイル', detail: 'SYSVOL にある', icon: 'folder' },
          { id: 'sw', title: 'ソフトウェアの\nインストールの情報', icon: 'package' }] }
      ], links: [{ from: 'ou', to: 'go', label: 'gpLink' }, { from: 'go', to: 'sv', label: 'gPCFileSysPath' }, { from: 'go', to: 'sw', dash: true }] },
      { type: 'grid', groups: [{ title: 'Gpfixup の対象外（古い名前のまま残りうる）', tone: 'weak', cols: 4, rowHeight: 100, items: [
        { name: 'スクリプト', detail: '中の文字列', icon: 'file-code' },
        { name: '管理用テンプレート', detail: '設定した値', icon: 'file-text' },
        { name: 'アプリケーション', detail: '独自の設定・UNC', icon: 'package' },
        { name: '別ドメインのリンク', detail: '削除して作り直す', icon: 'link' }] }] }
    ] },

  { id: '28-domain-rename-21', title: 'NC Rename が検証する条件と書き換える対象', message: '4つの条件を検証して、通ってから4つの対象を書き換える。変更の多くは複製メタデータを更新しない',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gv', title: '検証する条件', icon: 'list-checks', nodes: [
        { id: 'v0', title: '構成 NC と現在の世代', detail: '構成 NC の GUID が指す先\n現在の Epoch' },
        { id: 'v1', title: 'NC の数と crossRef', detail: 'NC の数・DN・GUID が\n記述と合うか' },
        { id: 'v2', title: 'サーバーと SPN', detail: 'サーバーの GUID と\n必要な SPN が合うか' },
        { id: 'v3', title: 'TDO と信頼アカウント', detail: 'GUID・SID・名前と\ntrustedDomain の数' }] },
      { id: 'gh', title: 'NC Rename', icon: 'settings', nodes: [{ id: 'hub', title: 'NC Rename', detail: 'MS-ADTS が公開する抽象操作\n\n検証が通ってから\n変更を適用する\n\n変更の多くは\n複製メタデータを更新しない\n\n失敗したときの結果は\n仕様が制約しない', icon: 'settings' }] },
      { id: 'gw', title: '書き換える対象', icon: 'pencil', nodes: [
        { id: 'w0', title: 'ルートとアプリ NC', detail: 'GUID で識別して\n新しい DN を適用する' },
        { id: 'w1', title: 'crossRef', detail: 'RDN・dnsRoot・NetBIOS 名\ntrustParent・rootTrust' },
        { id: 'w2', title: 'TDO と信頼アカウント', detail: 'RDN と名前を\n新しい相手名へ合わせる' },
        { id: 'w3', title: '新しい Epoch', detail: 'NTDS Settings の\nReplication Epoch' }] }
    ], links: [
      { from: 'v0', to: 'hub' }, { from: 'v1', to: 'hub' }, { from: 'v2', to: 'hub' }, { from: 'v3', to: 'hub' },
      { from: 'hub', to: 'w0' }, { from: 'hub', to: 'w1' }, { from: 'hub', to: 'w2' }, { from: 'hub', to: 'w3' }] }] }
];
