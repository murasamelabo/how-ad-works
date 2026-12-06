// 第42章 グループポリシーの基盤の図（svgfig の型による定義）。中身は diagrams/src/42-core-group-policy.mjs と同じ。
export const figures = [
  { id: '42-core-group-policy-08', title: 'GPO を管理、保存と複製、適用の3つの領域で見る', message: 'GPO は管理の領域で作られ、GPC と GPT に分かれて置かれ、適用の領域で端末に取り込まれる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ga', title: '管理の領域', icon: 'settings', nodes: [
        { id: 'a1', title: 'GPMC と編集ツール', detail: 'RSAT を備えた管理端末', icon: 'monitor' },
        { id: 'c1', title: '主な操作', detail: 'GPO の作成、リンク、委任\nフィルター、バックアップ\nレポート\n個々の設定の編集' }] },
      { id: 'gs', title: '保存と複製の領域', icon: 'database', nodes: [
        { id: 'a2', title: 'GPC と GPT', detail: 'AD DS と SYSVOL', icon: 'database' },
        { id: 'c2', title: '保存するもの', detail: 'GPC：GPO の識別、状態、\nバージョン、GPT への参照\nGPT：Registry.pol や\nスクリプトなどのファイル' }] },
      { id: 'gp', title: '適用の領域', icon: 'hard-drive', nodes: [
        { id: 'a3', title: 'GPSvc と CSE', detail: '適用する端末', icon: 'cog' },
        { id: 'c3', title: '端末での処理', detail: 'GPSvc が対象の GPO を選ぶ\nCSE を呼び出す\nCSE が設定を反映する\n履歴とイベントを記録する' }] }
    ], links: [{ from: 'a1', to: 'a2', label: '書き込む', n: 1 }, { from: 'a2', to: 'a3', label: '読み取る', n: 2 }] }],
    footer: '3つの設定の状態は、同じ時点で一致するとは限らない：DC 上にある設定、端末が選択した設定、端末上に実現した設定', footerStrong: true },

  { id: '42-core-group-policy-01', title: 'GPC と GPT の保存先と、編集から読み取りまでの経路', message: 'DC は GPC を AD DS に、GPT を SYSVOL に持ち、別々に複製して端末が読む',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'adm', title: '管理端末', icon: 'monitor', nodes: [
        { id: 'gpmc', title: 'GPMC と\n編集ツール', detail: 'GPO の作成\nリンクと委任\n設定の編集\nバックアップ', icon: 'settings' }] },
      { id: 'dca', title: 'DC-A（編集先）', icon: 'server', nodes: [
        { id: 'a_gpc', title: 'GPC', detail: 'AD DS\nGPO の属性と\nバージョン', icon: 'database' },
        { id: 'a_gpt', title: 'GPT', detail: 'SYSVOL\n設定のファイルと\nGPT.ini', icon: 'folder' }] },
      { id: 'dcb', title: 'DC-B（参照先）', icon: 'server', nodes: [
        { id: 'b_gpc', title: 'GPC', detail: 'AD DS\nGPO の属性と\nバージョン', icon: 'database' },
        { id: 'b_gpt', title: 'GPT', detail: 'SYSVOL\n設定のファイルと\nGPT.ini', icon: 'folder' }] },
      { id: 'pc', title: '適用する端末', icon: 'monitor', nodes: [
        { id: 'gpsvc', title: 'GPSvc', detail: 'GPO を選ぶ\n読み取る\nCSE を呼び出す\n履歴を記録', icon: 'cog' }] }
    ], links: [
      { from: 'gpmc', to: 'a_gpc', label: 'LDAP', n: 1 }, { from: 'gpmc', to: 'a_gpt', label: 'SMB', n: 1 },
      { from: 'a_gpc', to: 'b_gpc', label: 'AD DS 複製', n: 2 }, { from: 'a_gpt', to: 'b_gpt', label: 'DFSR', n: 2 },
      { from: 'b_gpc', to: 'gpsvc', label: 'LDAP', n: 3 }, { from: 'b_gpt', to: 'gpsvc', label: 'SMB', n: 3 },
      { from: 'a_gpc', to: 'a_gpt', label: 'パスを参照', dash: true }, { from: 'b_gpc', to: 'b_gpt', label: 'パスを参照', dash: true }] }],
    footer: '① 管理者が 1台の DC へ書く　② GPC と GPT が別々に届く　③ 端末が参照する DC から読む', footerStrong: true },

  { id: '42-core-group-policy-11', title: 'ユーザーの構成を選ぶ起点はユーザーの OU', message: 'ユーザーの構成は、ユーザーのいる OU などのリンクから選ばれる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'o1', title: 'ドメイン：OU=Servers\n（コンピューターを置く）', icon: 'building-2', nodes: [
        { id: 'gc', title: 'コンピューター設定\nだけの GPO', icon: 'file-text' },
        { id: 'pc', title: 'コンピューター', icon: 'monitor' },
        { id: 'nn', title: 'この OU に\nユーザーはいない', icon: 'user-x' },
        { id: 'gu', title: 'ユーザー設定\nだけの GPO', icon: 'file-text' }] },
      { id: 'o2', title: 'ドメイン：OU=Sales\n（ユーザーを置く）', icon: 'building-2', nodes: [
        { id: 'gu2', title: 'ユーザー設定\nだけの GPO', icon: 'file-text' },
        { id: 'us', title: 'ユーザー', icon: 'user' }] }
    ], links: [{ from: 'gc', to: 'pc', label: '適用' }, { from: 'gu2', to: 'us', label: '適用' }, { from: 'gu', to: 'us', label: '届かない', dash: true }] }],
    footer: 'ユーザーの構成は、ユーザーオブジェクトがいる OU などのリンクから選ばれる', footerStrong: true },

  { id: '42-core-group-policy-05', title: '設定の競合を LSDOU の順に解決する例', message: '後に処理した定義が競合で優先し、異なる設定は上書きされずどちらも残る',
    blocks: [
      { type: 'steps', numbered: true, responsesTitle: '競合では、後に処理した定義が優先する（先に処理 → 後に処理）',
        steps: [
          { title: 'ローカル', detail: '端末の GPO' }, { title: 'サイト', detail: 'サイトにリンク' }, { title: 'ドメイン', detail: 'ドメインにリンク' },
          { title: '親 OU', detail: '上位の OU にリンク' }, { title: '子 OU', detail: '下位の OU にリンク' }, { title: '実効の結果', detail: '端末で有効になる値', tone: 'ok' }] },
      { type: 'chains', rowHeight: 110, rows: [
        { items: [{ title: 'X：有効', detail: 'ドメインの GPO で有効' }, { title: 'X：無効', detail: '子 OU の GPO で無効' }, { title: 'X：無効', detail: '子 OU の値', tone: 'ok' }], links: ['子 OU が上書き', '採用'] },
        { items: [{ title: 'Y：有効', detail: '親 OU の GPO で有効\n子 OU の GPO には定義なし' }, { title: 'Y：有効', detail: '親 OU の値', tone: 'ok' }], links: ['残る'] }] }],
    footer: '子 OU が X を定義しなければ、ドメインの X は残る。「未構成」は上位の定義を打ち消さない。「無効」は打ち消す', footerStrong: true,
    relabel: { '競合では後のものが優先': '競合では、後に処理した定義が優先する' } },

  { id: '42-core-group-policy-02', title: '適用候補が絞り込まれる流れ', message: '候補は GPO の状態と権限、WMI 条件の順に評価され、満たさない GPO は外れる',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '満たさない GPO は対象外になる',
      steps: [
        { title: 'リンクと継承', detail: 'LSDOU の順序\nEnforced の扱い\nブロックの扱い\n→ 候補として渡す' },
        { title: '状態と権限', detail: 'GPO が有効\nRead と Apply\n→ 通過したものを渡す' },
        { title: 'WMI 条件', detail: '端末で\n条件を評価\n→ 成立したものを渡す' },
        { title: 'CSE 別の一覧', detail: '変更・範囲外\n処理の条件', tone: 'ok' }],
      responses: [null,
        { title: '不成立：対象外・取得不能', detail: '理由は結果レポートと\nイベントで確かめる', tone: 'ng' },
        { title: '偽：対象外', detail: 'クエリが結果を返さない\n理由は結果レポートと\nイベントで確かめる', tone: 'ng' }, null] },
      { type: 'verdicts', head: ['WMI フィルターの評価の失敗', '扱い'], rows: [
        { cause: 'LDAP の失敗', detail: 'フィルターの情報を LDAP で取得できない', icon: 'server-off', ok: true, verdict: '許可として扱う', vdetail: 'フィルターの評価を省略する' },
        { cause: 'ローカル エラー', detail: 'クライアント側のエラーで評価できない', icon: 'circle-x', ok: false, verdict: '処理を中断する', vdetail: 'イベントを記録する' }] }],
    relabel: { '偽・失敗': '偽：対象外' },
    footer: 'Enforced でも、状態と権限、WMI 条件の評価は省略されない', footerStrong: true },

  { id: '42-core-group-policy-13', title: 'ユーザー限定の GPO に必要な権限', message: 'ログオン先の端末に Read、適用を受けるユーザーに Read と Apply が要る',
    blocks: [
      { type: 'topology', gap: 170, groups: [
        { id: 'pc', title: 'コンピューター', icon: 'monitor', nodes: [{ id: 'pc', title: 'コンピューター', detail: 'ログオン先で GPO を取得', icon: 'monitor' }] },
        { id: 'acl', title: 'ユーザー限定 GPO の\nアクセス許可', icon: 'shield-check', nodes: [
          { id: 'dl', title: 'Delegation', detail: 'Read だけを付ける\n取得するコンピューター群に使う', icon: 'list-checks' },
          { id: 'sf', title: 'Security Filtering', detail: 'Read と Apply が付く\n適用を受けるユーザーに使う', icon: 'filter' }] },
        { id: 'us', title: 'ユーザー', icon: 'user', nodes: [{ id: 'us', title: 'ユーザー', detail: 'GPO の適用を受ける', icon: 'user' }] }
      ], links: [{ from: 'pc', to: 'dl', label: 'Read', n: 1 }, { from: 'us', to: 'sf', label: 'Read・Apply', n: 2 }] },
      { type: 'matrix', labelWidth: 400, rowHeight: 64, columns: [{ title: '結果' }],
        rows: [
          { title: '端末に Read がない場合', cells: ['GPC が検索結果に返らず、アクセス拒否と表示されないまま対象外になる'] },
          { title: 'Security Filtering に端末を入れる', cells: ['そのコンピューターまで適用対象になる'] }] }],
    footer: 'MS16-072 以降、ユーザーの GPO はコンピューターの資格情報で取得する\nユーザーに適用するには、ユーザー側の条件に加えて、ログオン先のコンピューターの Read が要る', footerStrong: true },

  { id: '42-core-group-policy-14', title: 'WMI フィルターの本体と、ログオン先での評価', message: 'GPC は WMI フィルターを参照し、WQL はログオン先のコンピューターで評価される',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g1', weight: 1.6, title: 'GPC と WMI フィルター', icon: 'filter', nodes: [
        { id: 'gc', title: 'GPC', detail: 'gPCWQLFilter\nWMI フィルターへの参照', icon: 'database' },
        { id: 'wf', title: 'WMI フィルター', detail: 'msWMI-Som オブジェクト\n名前：Workstation-Only\nWQL：SELECT * FROM\nWin32_OperatingSystem\nWHERE ProductType = 1', icon: 'filter' }] },
      { id: 'g3', title: 'ログオン先の\nコンピューター', icon: 'monitor', nodes: [
        { id: 'p1', title: 'CLIENT01', detail: 'Member Workstation', icon: 'monitor' },
        { id: 'p2', title: 'SRV01', detail: 'Member Server', icon: 'server' }] },
      { id: 'g4', title: '結果', icon: 'circle-check', nodes: [
        { id: 'r1', title: '適用される', detail: '一覧に入る', tone: 'ok' },
        { id: 'r2', title: '対象外になる', detail: 'WMI で除外', tone: 'ng' }] }
    ], links: [{ from: 'gc', to: 'wf', label: '参照', dash: true, n: 1 }, { from: 'wf', to: 'p1', label: '成立', n: 2 }, { from: 'wf', to: 'p2', label: '不成立', n: 2 }, { from: 'p1', to: 'r1' }, { from: 'p2', to: 'r2' }] }],
    footer: 'WQL はログオン先のコンピューターで評価される。ユーザー GPO に付けた場合も、ユーザー属性ではなくコンピューターの WMI データを使う\n複数のクエリがあるときは、すべてが結果を返したときだけ対象になる', footerStrong: true },

  { id: '42-core-group-policy-16', title: '処理の契機と、進行が処理を待つかどうか', message: '同期か非同期かは、起動・ログオンの進行が処理の完了を待つかで決まる',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'r1', title: 'フォアグラウンド・同期：\n起動・ログオンの進行が\n処理の完了を待つ', icon: 'hourglass', nodes: [
        { id: 'a1', title: '起動・ログオン', detail: '処理を始める', icon: 'log-in' },
        { id: 'a2', title: 'ポリシーの処理', detail: '完了まで次へ進まない', icon: 'cog' },
        { id: 'a3', title: '画面を使い始める', detail: '処理は終わっている', icon: 'monitor' }] },
      { id: 'r2', title: 'フォアグラウンド・非同期：\n進行は処理の完了を\n待たない', icon: 'zap', nodes: [
        { id: 'b1', title: '起動・ログオン', detail: '処理を始める', icon: 'log-in' },
        { id: 'b2', title: '画面を使い始める', detail: '処理の完了前に進む', icon: 'monitor' },
        { id: 'b3', title: '処理が終わる', detail: '使い始めた後に\n反映されることがある', icon: 'cog' }] },
      { id: 'r3', title: 'バックグラウンド：\n起動・ログオンの後の定期更新と\n要求された更新', icon: 'refresh-cw', nodes: [
        { id: 'c1', title: '更新の契機', detail: '定期更新：既定 90分に\n最大 30分のランダムな幅\n要求：gpupdate、GPMC からの更新', icon: 'clock' },
        { id: 'c2', title: 'ポリシーの処理', detail: '非同期で進む。多くの CSE は\n変更がなければ再適用を省略する', icon: 'cog' }] }
    ], links: [{ from: 'a1', to: 'a2' }, { from: 'a2', to: 'a3' }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }, { from: 'c1', to: 'c2' }] }],
    footer: '同期と非同期は、契機とは別の分類である', footerStrong: true },

  { id: '42-core-group-policy-06', title: 'GPO の拡張情報から端末の CSE を呼び出す', message: 'GPSvc は GPC の拡張の GUID を端末の CSE 登録と照合し、CSE を呼び出す',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'in', title: 'GUID の出どころ', icon: 'file-text', nodes: [
        { id: 'gpc', title: 'GPC の拡張名', detail: 'gPCMachineExtensionNames\ngPCUserExtensionNames', icon: 'database' },
        { id: 'reg', title: '端末の CSE 登録', detail: 'GPExtensions の下に\nGUID ごとに登録', icon: 'list-checks' }] },
      { id: 'sv', title: 'GPSvc', icon: 'cog', nodes: [{ id: 'gpsvc', title: 'GPSvc', detail: 'GUID を登録と照合し\n処理する CSE を決める\nCSE へ渡すもの\n変更された GPO の一覧\n範囲外になった GPO の一覧\n処理条件のフラグ', icon: 'cog' }] },
      { id: 'cs', title: '呼び出される CSE', icon: 'puzzle', nodes: [
        { id: 'c1', title: 'レジストリ', detail: '{35378EAC…}', icon: 'file-text' },
        { id: 'c2', title: 'スクリプト', detail: '{42B5FAAE…}', icon: 'terminal' },
        { id: 'c3', title: 'セキュリティ', detail: '{827D319E…}', icon: 'shield-check' },
        { id: 'c4', title: '対応する CSE なし', detail: 'GUID だけでは処理されない', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'gpc', to: 'gpsvc', label: '読む', dash: true, n: 1 }, { from: 'reg', to: 'gpsvc', label: '照合', dash: true, n: 2 },
      { from: 'gpsvc', to: 'c1', label: '一覧と条件', n: 3 }, { from: 'gpsvc', to: 'c2', n: 3 }, { from: 'gpsvc', to: 'c3', n: 3 }, { from: 'gpsvc', to: 'c4', dash: true }] }] },

  { id: '42-core-group-policy-04', title: 'GPC と GPT が別々に届く間に端末が読む組み合わせ', message: 'GPC と GPT の到達がずれている間に読むと、新しい GPC と古い GPT の組を受け取る',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'ga', title: 'DC-A（編集した DC）：\n編集で GPC と GPT が\nともに新しい版になる', icon: 'server', nodes: [
        { id: 'a1', title: '編集の前', detail: 'GPC も GPT も古い版' },
        { id: 'a2', title: '編集した後', detail: 'GPC も GPT も新しい版\n（同じ DC の中ではそろう）' }] },
      { id: 'gb', title: 'DC-B（端末が参照する DC）：\nGPC と GPT は別々に届き、\n順序は決まっていない', icon: 'server', nodes: [
        { id: 'g1', title: 'GPC：古い版', detail: 'AD DS の複製を待つ' },
        { id: 'g2', title: 'GPC：新しい版', detail: 'AD DS の複製で届いた' },
        { id: 'f1', title: 'GPT：古い版', detail: 'SYSVOL の複製（DFSR）を待つ' },
        { id: 'f2', title: 'GPT：新しい版', detail: 'DFSR で届いた' }] },
      { id: 'gc', title: '端末：\nDC-B から GPC と GPT を読む', icon: 'monitor', nodes: [
        { id: 'c1', title: '古い版どうしを読む', detail: 'GPC と GPT はそろっている' },
        { id: 'c2', title: '食い違う組を読む', detail: '新しい GPC と古い GPT', tone: 'ng' },
        { id: 'c3', title: '新しい版どうしを読む', detail: 'GPC と GPT はそろっている' }] }
    ], links: [{ from: 'a1', to: 'a2', n: 1 }, { from: 'g1', to: 'g2', n: 2 }, { from: 'f1', to: 'f2', n: 3 }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'c3' }] }],
    footer: '① DC-A で編集する　② GPC が AD DS の複製で DC-B に届く　③ GPT が DFSR で DC-B に届く', footerStrong: true },

  { id: '42-core-group-policy-18', title: '別の DC で同じ GPO を同時に編集した場合', message: '別の DC で同じ GPO を編集すると、複製しても二人の内容が統合されるとは限らない',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'd1', title: 'DC-A', icon: 'server', nodes: [
        { id: 'ad1', title: '管理者 A', icon: 'user' },
        { id: 'fa', title: 'Registry.pol', detail: '設定 X を書き込んだ版', icon: 'file-text' },
        { id: 'ra', title: 'Registry.pol', detail: 'X か Y の一方だけが\n残ることがある', icon: 'file-text', tone: 'warn' }] },
      { id: 'd2', title: 'DC-B', icon: 'server', nodes: [
        { id: 'ad2', title: '管理者 B', icon: 'user' },
        { id: 'fb', title: 'Registry.pol', detail: '設定 Y を書き込んだ版', icon: 'file-text' },
        { id: 'rb', title: 'Registry.pol', detail: 'X か Y の一方だけが\n残ることがある', icon: 'file-text', tone: 'warn' }] }
    ], links: [{ from: 'ad1', to: 'fa', label: '編集', n: 1 }, { from: 'ad2', to: 'fb', label: '編集', n: 1 }, { from: 'fa', to: 'fb', label: 'DFSR', n: 2 },
      { from: 'fa', to: 'ra', label: '複製後', n: 3 }, { from: 'fb', to: 'rb', label: '複製後', n: 3 }] }],
    footer: '複製が成功しても、二人の編集が統合されたとは限らない\nGPMC の接続先 DC をそろえ、GPO ごとの編集責任と時間帯を整理する', footerStrong: true },

  { id: '42-core-group-policy-09', title: 'GPO の名前と、GPC と GPT を結ぶ識別子', message: 'cn は GPO 識別子で GPT のフォルダー名と同じ値、gPCFileSysPath はそのフォルダーを指す',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'gc', title: 'GPC：AD DS のオブジェクト', icon: 'database', nodes: [
        { id: 'n_dn', title: 'displayName', detail: '管理者向けの説明名。変更できる' },
        { id: 'n_cn', title: 'cn', detail: 'GPO 識別子。GPO を作るときに決まる' },
        { id: 'n_og', title: 'objectGUID', detail: 'AD DS が付ける。cn とは別の値' },
        { id: 'n_fp', title: 'gPCFileSysPath', detail: 'GPT のフォルダーを指す UNC' }] },
      { id: 'gt', title: 'GPT：SYSVOL のフォルダー', icon: 'folder', nodes: [
        { id: 't_fd', title: 'GPT のフォルダー', detail: 'フォルダー名は {GPO識別子}\nGPT.ini\nMachine\\\nUser\\', icon: 'folder' }] }
    ], links: [{ from: 'n_cn', to: 't_fd', label: '同じ値', dash: true }, { from: 'n_fp', to: 't_fd', label: 'UNC で指す', dash: true }] }],
    footer: 'GPC の DN：CN={GPO 識別子},CN=Policies,CN=System,DC=ad,DC=example,DC=com\nGPT の UNC：\\\\ad.example.com\\SYSVOL\\ad.example.com\\Policies\\{GPO 識別子}' },

  { id: '42-core-group-policy-10', title: 'gPLink の読み方と GPO への参照', message: 'gPLink はリンクを並べ、末尾の数値でリンクの状態を表し、右端が最も優先される',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ou', title: 'OU（管理範囲）の属性', icon: 'building-2', nodes: [
        { id: 'e1', title: 'Server-Extra', detail: '[LDAP://cn={GUID},…;0]\n先頭：優先度が低い' },
        { id: 'e2', title: 'Server-Baseline', detail: '[LDAP://cn={GUID},…;2]\n右端：優先度が最も高い' },
        { id: 'opt', title: 'gPOptions', detail: '1 のときだけ継承をブロックする\n空と 0 はブロックなし' }] },
      { id: 'pol', title: 'GPO の置き場所', icon: 'database', nodes: [
        { id: 'p1', title: 'GPC', detail: 'Server-Extra', icon: 'database' },
        { id: 'p2', title: 'GPC', detail: 'Server-Baseline', icon: 'database' }] },
      { id: 'fg', title: 'リンクのオプション', icon: 'sliders-horizontal', nodes: [
        { id: 'fl', title: '末尾の数値', detail: '0：リンクが有効\n1：リンクが無効\n2：Enforced' }] }
    ], links: [{ from: 'e1', to: 'e2' }, { from: 'e1', to: 'p1', label: '参照', dash: true }, { from: 'e2', to: 'p2', label: '参照', dash: true }] }],
    footer: 'リンクの状態は、GPO ではなく OU 側の属性に持たれる', footerStrong: true },

  { id: '42-core-group-policy-19', title: 'GPO の取得で端末が使う通信', message: '端末は DNS、Kerberos、LDAP、SMB の順に DC と通信して GPO を取得する',
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'cg', title: 'ドメイン参加の端末', icon: 'monitor', nodes: [
        { id: 'cl', title: 'GPSvc', detail: 'GPO を取得するとき\nDNS、Kerberos、\nLDAP、SMB の順に\n通信する', icon: 'cog' }] },
      { id: 'dcg', title: 'DC（役割ごとに別の DC が応じることがある）', icon: 'server', nodes: [
        { id: 's1', title: 'DNS', detail: 'DC 探索で名前を引く\nTCP/UDP 53', icon: 'globe' },
        { id: 's2', title: 'Kerberos', detail: 'ドメイン認証のチケットを得る\nTCP/UDP 88', icon: 'key-round' },
        { id: 's3', title: 'LDAP', detail: 'GPC、リンク、属性を読む（Kerberos で暗号化）\nTCP 389', icon: 'database' },
        { id: 's4', title: 'SMB', detail: 'SYSVOL の GPT.ini、Registry.pol などを読む\nTCP 445', icon: 'folder' }] }
    ], links: [{ from: 'cl', to: 's1', n: 1 }, { from: 'cl', to: 's2', n: 2 }, { from: 'cl', to: 's3', n: 3 }, { from: 'cl', to: 's4', n: 4 }] }],
    footer: 'DNS、Kerberos、LDAP、SMB に応じる DC は、同じとは限らない', footerStrong: true },

  { id: '42-core-group-policy-20', title: 'GPO が効かないとき、落ちる段階と確かめる場所', message: '落ちる段階ごとに条件が違うので、確かめる場所も違う',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '落ちる条件と、確かめる場所',
      steps: [
        { title: '候補になる', detail: 'リンクで到達する' }, { title: '取得する', detail: 'GPC と GPT を読む' }, { title: '適用対象になる', detail: '権限と WMI で選ぶ' },
        { title: '処理する', detail: '前回と比べて処理' }, { title: '反映する', detail: '設定が実際に効く', tone: 'ok' }],
      responses: [
        { title: 'リンクがない', detail: '確認：OU 側の gPLink', tone: 'ng' },
        { title: '端末に Read がない', detail: '確認：委任タブと\ngpresult', tone: 'ng' },
        { title: 'Apply がないまたは\nWMI が偽', detail: '確認：結果レポートと\nイベントの理由', tone: 'ng' },
        { title: '変更がなく省略する CSE', detail: '確認：4016 と 5016', tone: 'ng' },
        { title: '必要な契機が\nまだ来ていない', detail: '確認：次の契機の\nイベントと値', tone: 'ng' }] }] },

  { id: '42-core-group-policy-07', title: 'GPO の保存内容、Results、Modeling で分かること', message: '保存内容は DC の GPO、Results は端末の記録、Modeling は DC の試算',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'q1', title: '保存内容：DC の GPO を読む', icon: 'database', nodes: [
        { id: 'q1a', title: 'DC', detail: 'GPC と GPT に\n設定と属性がある', icon: 'server' },
        { id: 'q1b', title: '管理端末', detail: 'レポートなどで\n内容を読む', icon: 'monitor' },
        { id: 'q1v', title: 'わかること', detail: 'GPO の内容とリンク。\n端末が選んだ証拠ではない' }] },
      { id: 'q2', title: 'Results：対象端末の記録を読む', icon: 'hard-drive', nodes: [
        { id: 'q2a', title: '対象端末', detail: '処理の結果を\n記録している', icon: 'monitor' },
        { id: 'q2b', title: '管理端末', detail: '記録をレポートに\n表示する', icon: 'monitor' },
        { id: 'q2v', title: 'わかること', detail: 'どの GPO が選ばれ、\n拒否され、競合に勝ったか', tone: 'ok' }] },
      { id: 'q3', title: 'Modeling：条件を指定して試算する', icon: 'flask-conical', nodes: [
        { id: 'q3a', title: '管理端末', detail: 'ユーザーや端末の\n条件を指定する', icon: 'monitor' },
        { id: 'q3b', title: 'DC', detail: 'DC のサービスが\n結果を計算する', icon: 'server' },
        { id: 'q3v', title: '試算であること', detail: '仮定した条件での予測で、\n実機の結果ではない', tone: 'warn' }] }
    ], links: [{ from: 'q1a', to: 'q1b', label: '読む' }, { from: 'q1b', to: 'q1v', dash: true },
      { from: 'q2a', to: 'q2b', label: '結果を取得' }, { from: 'q2b', to: 'q2v', dash: true },
      { from: 'q3a', to: 'q3b', label: '試算を要求' }, { from: 'q3b', to: 'q3v', dash: true }] }],
    footer: '端末が実際にどの GPO を選んだかは、Results で読む', footerStrong: true },

  { id: '42-core-group-policy-21', title: '失敗した段階と System ログのイベント ID', message: '取得の段階ごとに、失敗したときに記録されるイベント ID が決まっている',
    blocks: [
      { type: 'steps', numbered: true, responsesTitle: '失敗すると記録されるイベント（System ログ）',
        steps: [
          { title: 'DC 名の取得', detail: 'DC の名前を得る' }, { title: 'LDAP の接続', detail: 'LDAP に接続する' },
          { title: 'LDAP の Bind', detail: 'LDAP で認証する' }, { title: 'GPT 読み取り', detail: 'SMB で読む' }],
        responses: [
          { title: '1054', detail: 'DC の名前を\n得られない', tone: 'ng' }, { title: '1129', detail: 'LDAP に\n接続できない', tone: 'ng' },
          { title: '1006', detail: 'LDAP の Bind に\n失敗', tone: 'ng' }, { title: '1058', detail: 'GPT ファイルを\n読めない', tone: 'ng' }] },
      { type: 'matrix', labelWidth: 400, rowHeight: 56, columns: [{ title: '実験での記録' }],
        rows: [
          { title: '実験：TCP 389 を塞いだ場合', cells: ['1129 ではなく、1054 が記録された'] },
          { title: '実験：TCP 445 を塞いだ場合', cells: ['1058 が記録された'] }] }],
    footer: 'ID と文面だけで原因を決めず、DC 名とエラーコード、Operational ログの進み方も読む', footerStrong: true,
    relabel: { '失敗': '失敗すると記録されるイベント' } },

  { id: '42-core-group-policy-22', title: '書き込む DC と端末が読む DC', message: '書き込む DC と端末が読む DC は別で、実際に使った DC は gpresult で確かめる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'sl', title: 'Default-First-Site-Name', icon: 'building-2', nodes: [
        { id: 'adm', title: '管理端末', icon: 'monitor' },
        { id: 'dc1', title: 'DC01', detail: 'PDC エミュレーター\n管理側の基準\nここへ書き込む', icon: 'server' }] },
      { id: 'so', title: 'Osaka サイト', icon: 'building-2', nodes: [
        { id: 'dc3', title: 'DC03', detail: '書き込みできる DC', icon: 'server' },
        { id: 'cl1', title: 'CLIENT01', detail: 'Osaka サイトの端末\n（サブネットを関連付けた）', icon: 'monitor' },
        { id: 'rod', title: 'RODC01', detail: '読み取り専用の DC', icon: 'server' }] }
    ], links: [{ from: 'adm', to: 'dc1', label: '編集', n: 1 }, { from: 'dc1', to: 'dc3', label: '複製', n: 2 }, { from: 'dc1', to: 'rod', label: '複製', n: 2 },
      { from: 'cl1', to: 'dc3', label: 'nltest の答え', dash: true }, { from: 'rod', to: 'cl1', label: 'GPO を読む', n: 3 }] }],
    footer: 'DC は呼び出しごとに選ばれる。実際に使った DC は、gpresult の Group Policy was applied from で確かめる', footerStrong: true }
];

