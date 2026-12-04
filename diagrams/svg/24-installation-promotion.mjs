// 第24章 インストールと昇格の図（svgfig の型による定義）。中身は diagrams/src/24-installation-promotion.mjs と同じ。
export const figures = [
  { id: '24-installation-promotion-01', title: '役割の導入から DC として提供するまでの段階', message: '役割のインストールに続く昇格は、検査・構成・複製・SYSVOL・提供の段階ごとに別の時点で終わる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '役割の導入', detail: 'プログラムと\n管理ツールを入れる', icon: 'package' },
      { title: '前提の検査', detail: 'DNS・権限\n機能レベル', icon: 'list-checks' },
      { title: 'ディレクトリの構成', detail: 'NC・DC 識別\nAdprep', icon: 'database' },
      { title: '初期レプリカの取得', detail: 'スキーマ・構成\nドメイン', icon: 'download' },
      { title: 'SYSVOL の準備', detail: 'DFSR の初期同期', icon: 'folder-sync' },
      { title: 'DC として提供', detail: 'DNS・認証・GC の\n提供を確かめる', icon: 'server', tone: 'ok' }],
      responsesTitle: '役割のインストール（1）の時点', responses: [{ title: 'この時点では', detail: 'サーバーはまだ\nDC ではない', tone: 'warn' }, null, null, null, null, null] }],
    footer: '2〜6は昇格で、フォレストのディレクトリに書き加える。完了の表示だけで判断せず、段階ごとに確かめる', footerStrong: true },

  { id: '24-installation-promotion-04', title: '1台の DC を表す3つのオブジェクト', message: 'コンピューターアカウント・Server オブジェクト・NTDS Settings の3つで1台の DC を表す',
    blocks: [{ type: 'topology', groups: [
      { id: 'cn', title: '構成 NC（フォレストの全 DC に複製）', icon: 'settings', nodes: [
        { id: 'sv', title: 'Server オブジェクト', detail: 'サイトの下にある\nDC の物理的な配置', icon: 'server' },
        { id: 'nt', title: 'NTDS Settings', detail: '複製に参加する DSA\nGUID と Invocation ID は\nDC ごとに固有', icon: 'refresh-cw' }] },
      { id: 'dn', title: 'ドメイン NC（そのドメインの DC に複製）', icon: 'network', nodes: [
        { id: 'ca', title: 'コンピューターアカウント', detail: 'DC のアカウント\nDomain Controllers OU', icon: 'monitor' }] }
    ], links: [{ from: 'sv', to: 'ca', label: 'serverReference', dash: true }, { from: 'sv', to: 'nt', dash: true }] }],
    footer: '3つが組になって1台の DC を表す：アカウント、サイトの配置、複製に参加する DSA' },

  { id: '24-installation-promotion-03', title: '昇格の形態ごとに作るものと受け取るもの', message: '新しいフォレストは NC を作り、既存ドメインへの追加は既存の NC を複製で受け取る',
    blocks: [{ type: 'matrix', labelWidth: 200, rowHeight: 84, columns: [{ title: '新しいフォレスト', icon: 'trees' }, { title: '新しいドメイン', icon: 'network' }, { title: '既存ドメインへの追加', icon: 'server' }, { title: 'RODC', icon: 'shield' }], rows: [
      { title: 'スキーマ・構成 NC', cells: [{ title: '新しく作る', tone: 'ok' }, { title: '既存を複製で受け取る' }, { title: '既存を複製で受け取る' }, '―'] },
      { title: 'ドメイン NC', cells: [{ title: 'ルートドメインを\n新しく作る', tone: 'ok' }, { title: '新しく作る', detail: '親の NC は受け取らない', tone: 'ok' }, { title: '完全なレプリカを\n複製で受け取る' }, { title: '読み取り専用の\nレプリカを持つ' }] },
      { title: '操作マスター', cells: ['最初の DC が5つ\nすべて持つ', 'ドメインの3つを持つ', '既存の保持者のまま', '―'] },
      { title: '秘密', cells: ['―', '―', '―', 'PRP で許可した\nものだけ保持'] },
      { title: '書き込み', cells: ['―', '―', '―', '書き込み可能な\nDC に頼る'] }] }],
    footer: '新しいフォレストは NC を新規作成し、既存環境への追加は既存 NC を複製で受け取る。\nDC 自身のコンピューターアカウントと NTDS Settings は、どの形態でも新しく作る' },

  { id: '24-installation-promotion-16', title: 'DNS の参照先で変わる前提の検査の結果', message: 'AD のゾーンを持つ DNS なら DC に接続できる。持たない DNS では名前を解決できず、検査が Error で止まる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'dn', title: 'DNS サーバー', icon: 'globe' }, { id: 'sv', title: '昇格するサーバー', icon: 'server' }, { id: 'dc', title: '既存の DC', icon: 'database' }],
      steps: [
        { id: 'd0', lane: 'dn', row: 0, title: 'AD のゾーンを持つ', detail: 'SRV レコードと\nDC のホスト名を返す', tone: 'ok' }, { id: 's0', lane: 'sv', row: 0, title: 'DC を見つける', detail: 'SRV と A を解決して\n複製元の DC を選ぶ' }, { id: 'c0', lane: 'dc', row: 0, title: '接続できる', detail: '前提の検査が進む', tone: 'ok' },
        { id: 'd1', lane: 'dn', row: 1, title: 'AD のゾーンなし', detail: '公開 DNS サーバーなど' }, { id: 's1', lane: 'sv', row: 1, title: 'DC が見つからない', detail: '名前を解決できない', tone: 'ng' }, { id: 'c1', lane: 'dc', row: 1, title: 'たどり着けない', detail: '前提の検査が\nError で止まる', tone: 'ng' }],
      links: [{ from: 's0', to: 'd0', label: '問合せ', n: '1', dy: -14 }, { from: 'd0', to: 's0', label: '答え', n: '2', dy: 14, tone: 'ok' }, { from: 's0', to: 'c0', label: '接続', n: '3', tone: 'ok' }, { from: 's1', to: 'd1', label: '問合せ', n: '1', dy: -14 }, { from: 'd1', to: 's1', label: 'なし', n: '2', dy: 14, dash: true }, { from: 's1', to: 'c1', label: '不通', n: '3', dash: true, tone: 'ng' }] }] },

  { id: '24-installation-promotion-06', title: 'Adprep の3つの準備と接続する操作マスター', message: 'forestprep・domainprep・rodcprep ごとに、必要な権限と接続が必要な操作マスターが違う',
    blocks: [{ type: 'chains', rowHeight: 120, rows: [
      { items: [{ title: '必要な権限', detail: 'Schema Admins\nEnterprise Admins\nDomain Admins', icon: 'user-cog' }, { title: 'adprep /forestprep', detail: 'フォレストで1回\nスキーマを拡張する', icon: 'terminal' }, { title: 'スキーママスター', detail: '接続が必要', icon: 'database' }], links: ['実行', '接続'] },
      { items: [{ title: '必要な権限', detail: 'Domain Admins', icon: 'user-cog' }, { title: 'adprep /domainprep', detail: 'ドメインごとに1回\n権限などを更新する', icon: 'terminal' }, { title: 'インフラストラクチャ\nマスター', detail: 'ドメインごとに\n接続が必要', icon: 'link' }], links: ['実行', '接続'] },
      { items: [{ title: '必要な権限', detail: 'Enterprise Admins', icon: 'user-cog' }, { title: 'adprep /rodcprep', detail: 'フォレストで1回\nRODC のために更新する', icon: 'terminal' }, { title: 'インフラストラクチャ\nマスター', detail: 'パーティションごとに\n接続が必要', icon: 'link' }], links: ['実行', '接続'] }] }],
    footer: '新しいサーバーの昇格では自動、インプレース アップグレードの前は手動で実行する' },

  { id: '24-installation-promotion-08', title: '子ドメインを作る昇格の流れ', message: '子ドメインの最初の DC は親の DC で認証し、スキーマと構成を受け取って新しいドメイン NC を作る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'pa', title: '親ドメインの DC', icon: 'server' }, { id: 'ch', title: '子ドメインの最初の DC', icon: 'server' }],
      steps: [
        { id: 'p1', lane: 'pa', row: 0, title: '認証する', detail: 'Enterprise Admins の\n権限を確かめる' }, { id: 'c1', lane: 'ch', row: 0, title: '親ドメインを探す', detail: 'DC ロケーターで\n親の DC を見つける' },
        { id: 'p2', lane: 'pa', row: 1, title: 'スキーマと構成', detail: '既存のものを渡す' }, { id: 'c2', lane: 'ch', row: 1, title: '複製で受け取る', detail: '親のドメイン NC は\n受け取らない' },
        { id: 'p3', lane: 'pa', row: 2, title: '親のドメイン NC', detail: '子ドメインには渡さない', tone: 'ng' }, { id: 'c3', lane: 'ch', row: 2, title: 'ドメイン NC を作る', detail: '独自のドメイン SID\nドメインの3つの操作マスター' },
        { id: 'p4', lane: 'pa', row: 3, title: '信頼の相手', detail: 'crossRef はフォレストの\n全 DC に複製される' }, { id: 'c4', lane: 'ch', row: 3, title: '信頼と crossRef', detail: '双方向の推移的な信頼\ncrossRef を構成 NC に記録' }],
      links: [{ from: 'c1', to: 'p1', label: '探索と認証', n: '1' }, { from: 'p2', to: 'c2', label: '複製', n: '2' }, { from: 'c4', to: 'p4', label: '信頼', n: '3' }] }] },

  { id: '24-installation-promotion-09', title: '追加の DC が既存の DC から受け取るもの', message: '追加する DC は既存の DC からスキーマ・構成・ドメインの各 NC と RID の範囲を複製で受け取る',
    blocks: [{ type: 'topology', groups: [
      { id: 'sr', title: '既存の DC', icon: 'server', nodes: [{ id: 'src', title: '既存の DC', detail: 'rootDSE で各 NC の\n名前を知らせ、\nその NC を複製で渡す', icon: 'server' }] },
      { id: 'nd', title: '追加する DC', icon: 'server-cog', nodes: [
        { id: 'r0', title: 'スキーマ NC', detail: '最初に受け取る。属性の定義が要る', icon: 'book-open' },
        { id: 'r1', title: '構成 NC', detail: 'サイト・Server・Partitions など', icon: 'settings' },
        { id: 'r2', title: 'ドメイン NC', detail: 'ユーザー・グループ・コンピューター', icon: 'users' },
        { id: 'r3', title: 'GC と DNS の追加分', detail: 'GC：部分レプリカ　DNS：アプリケーション NC', icon: 'globe' },
        { id: 'r4', title: 'RID の範囲', detail: 'RID マスターから受け取る', icon: 'hash' }] }
    ], links: [{ from: 'src', to: 'r0' }, { from: 'src', to: 'r1' }, { from: 'src', to: 'r2' }, { from: 'src', to: 'r3' }, { from: 'src', to: 'r4' }] }],
    footer: 'SYSVOL の初期同期は DFSR で、別に進む' },

  { id: '24-installation-promotion-02', title: 'IFM を使っても残るネットワークへの依存', message: 'IFM のメディアが減らすのは初期データの転送量だけで、差分・認証・構成の確認はネットワークが要る',
    blocks: [{ type: 'topology', groups: [
      { id: 'ex', title: '既存の DC', icon: 'server', nodes: [{ id: 'l1', title: 'メディアを作る', detail: 'データベースの写し', icon: 'archive' }, { id: 'l2', title: '現在の DC の情報', detail: '現在の構成・データ', icon: 'database' }] },
      { id: 'mg', title: 'IFM メディア', icon: 'hard-drive', nodes: [{ id: 'md', title: 'IFM メディア', detail: 'ある時点の初期データ', icon: 'hard-drive' }] },
      { id: 'nw', title: '昇格する新しい DC', icon: 'server-cog', nodes: [{ id: 'r1', title: '初期データを読む', detail: '初期複製の\n転送量を削減', icon: 'download' }, { id: 'r2', title: '既存の DC に接続', detail: '差分・認証・\n構成の確認', icon: 'network' }] }
    ], links: [{ from: 'l1', to: 'md', label: '作成', dy: 0 }, { from: 'md', to: 'r1', label: '読み込み', dy: 0 }, { from: 'l2', to: 'r2', label: 'ネットワーク接続は必要', tone: 'warn' }] }],
    footer: 'メディアで減るのは初期データの転送量だけ', footerStrong: true },

  { id: '24-installation-promotion-10', title: 'IFM のメディアと新しい DC でそろえる条件', message: 'メディアは新しい DC と同じドメイン・OS・GC と DNS の条件・DC の種類で作る',
    blocks: [{ type: 'topology', groups: [
      { id: 'hl', title: '新しい DC', icon: 'server-cog', nodes: [{ id: 'l0', title: '既存のドメインに追加する', icon: 'network' }, { id: 'l1', title: 'Windows Server 2025', icon: 'monitor' }, { id: 'l2', title: 'GC にする', icon: 'globe' }, { id: 'l3', title: 'DNS サーバーにする', icon: 'globe' }, { id: 'l4', title: '書き込み可能な DC にする', icon: 'pencil' }] },
      { id: 'hr', title: 'メディアを作る DC', icon: 'server', nodes: [{ id: 'r0', title: '同じドメインの DC で作る', icon: 'network' }, { id: 'r1', title: '同じ OS のバージョンで作る', icon: 'monitor' }, { id: 'r2', title: 'GC で作る', icon: 'globe' }, { id: 'r3', title: 'DNS サーバーを兼ねる DC で作る', icon: 'globe' }, { id: 'r4', title: '書き込み可能な DC 用で作る', icon: 'pencil' }] }
    ], links: [{ from: 'l0', to: 'r0', label: 'そろえる', dash: true }, { from: 'l1', to: 'r1', label: 'そろえる', dash: true }, { from: 'l2', to: 'r2', label: 'そろえる', dash: true }, { from: 'l3', to: 'r3', label: 'そろえる', dash: true }, { from: 'l4', to: 'r4', label: 'そろえる', dash: true }] }],
    footer: '種類を取り違えても、ウィザードのメディアの検証では見つからず、昇格の途中で失敗する。\nRODC 用は秘密を取り除いた別の種類', footerStrong: true },

  { id: '24-installation-promotion-11', title: 'GPO のオブジェクトとファイルの複製', message: 'GPO は AD のオブジェクトと SYSVOL のファイルでできていて、別々に複製される',
    blocks: [{ type: 'topology', groups: [
      { id: 'ex', title: '既存の DC', icon: 'server', nodes: [{ id: 'o1', title: 'GPO のオブジェクト', detail: 'groupPolicyContainer\nAD に保存される', icon: 'database' }, { id: 'o2', title: 'GPO のファイル', detail: 'セキュリティ設定とスクリプト\nSYSVOL に保存される', icon: 'file-text' }] },
      { id: 'nw', title: '新しい DC', icon: 'server-cog', nodes: [{ id: 'n1', title: 'GPO のオブジェクト', detail: 'groupPolicyContainer\n初期複製で届く', icon: 'database' }, { id: 'n2', title: 'GPO のファイル', detail: '初期同期が終わるまで\nそろわない', icon: 'file-text', tone: 'warn' }] },
      { id: 'cg', title: 'クライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント', detail: 'GPO の一覧とファイルを\n新しい DC から読む', icon: 'monitor' }] }
    ], links: [{ from: 'o1', to: 'n1', label: 'AD の複製' }, { from: 'o2', to: 'n2', label: 'DFSR の複製' }, { from: 'cl', to: 'n1', label: '一覧' }, { from: 'cl', to: 'n2', label: 'ファイル' }] }],
    footer: 'GPO の一覧が読めても、ファイルがそろっているとは限らない' },

  { id: '24-installation-promotion-17', title: 'DC として働く主なサービス', message: 'NTDS・Netlogon・KDC・W32Time・DFSR・ADWS が、DC の別々の機能を受け持つ',
    blocks: [{ type: 'grid', groups: [{ title: 'DC のサービス', cols: 3, rowHeight: 130, items: [
      { name: 'NTDS', detail: 'AD DS のサービス', icon: 'database' }, { name: 'Netlogon', detail: 'DC ロケーターへの応答\nDNS への登録\nセキュア チャネル', icon: 'radio' }, { name: 'KDC', detail: 'Kerberos のチケットの発行', icon: 'key-round' },
      { name: 'W32Time', detail: '認証と複製に必要な\n時刻の同期', icon: 'clock' }, { name: 'DFSR', detail: 'SYSVOL のファイルの複製', icon: 'folder-sync' }, { name: 'ADWS', detail: '管理に使う\nActive Directory Web Services', icon: 'server-cog' }] }] }],
    footer: 'どれか1つが止まれば、DC としての機能の一部が失われる。\nW32Time だけが停止しても、dcdiag の Services テストは失敗する\nDNS サーバーを兼ねる DC では、DNS がサービスの所在の通知を加える', footerStrong: true },

  { id: '24-installation-promotion-14', title: '通常の降格と強制降格の使い分け', message: '通信できれば通常の降格。通信できず解決できないときだけ強制降格を使う',
    blocks: [{ type: 'topology', groups: [
      { id: 'q', title: '判断', icon: 'git-fork', nodes: [{ id: 'q1', title: 'ほかの DC と通信できるか', icon: 'circle-help' }, { id: 'q2', title: '通信の問題を解決できるか', icon: 'circle-help' }] },
      { id: 'r', title: '降格の方法', icon: 'server-off', nodes: [
        { id: 'ok', title: '通常の降格', detail: 'NTDS Settings と複製の関係を整理\nDNS の広告と SYSVOL の提供を外す\n操作マスターは降格の処理が移す', icon: 'circle-check', tone: 'ok' },
        { id: 'fx', title: '通信を直してから', detail: '通常の降格を使う', icon: 'wrench', tone: 'ok' },
        { id: 'fo', title: '強制降格', detail: 'ほかの DC にメタデータが残る\n未複製の変更を失う\nすぐにメタデータのクリーンアップが要る', icon: 'triangle-alert', tone: 'ng' }] }
    ], links: [{ from: 'q1', to: 'ok', label: 'はい', tone: 'ok' }, { from: 'q1', to: 'q2', label: 'いいえ' }, { from: 'q2', to: 'fx', label: 'はい', tone: 'ok' }, { from: 'q2', to: 'fo', label: 'いいえ', tone: 'ng' }] }],
    footer: '最後の DC の降格は、ドメインそのものを消す。Enterprise Admins のメンバーシップが必要。\n降格の前に、アプリケーション NC・信頼・DNS ゾーンを調べる', footerStrong: true },

  { id: '24-installation-promotion-07', title: 'ふだんのサインインと DSRM のサインイン', message: '通常の起動ではドメインの Administrator、DSRM での起動では DC ごとのローカルの Administrator でサインインする',
    blocks: [{ type: 'topology', groups: [
      { id: 'ug', title: 'サインインする資格情報', icon: 'user', nodes: [{ id: 'u1', title: 'ドメインの\nAdministrator', icon: 'user' }, { id: 'u2', title: 'DSRM の\nAdministrator', icon: 'user-lock' }] },
      { id: 'dc', title: 'DC：起動の種類', icon: 'server', nodes: [
        { id: 'm1', title: '通常の起動', detail: 'ディレクトリの\nサービスが動く\nドメインのアカウントで\nサインインする', icon: 'play' },
        { id: 'm2', title: 'DSRM での起動', detail: 'ディレクトリを止めて\n回復作業をする\nサインインに使うのは\nDC にローカルな\nDSRM の Administrator', icon: 'wrench' }] },
      { id: 'rg', title: '資格情報の意味', icon: 'key-round', nodes: [
        { id: 'r1', title: 'ドメインの管理に\n使う資格情報', detail: 'DSRM のパスワードを\n設定・変更しても\n何も変わらない', icon: 'shield' },
        { id: 'r2', title: 'DSRM のパスワード', detail: '知る者は DSRM で起動した\nDC にサインインでき、\n最終的には DC になりすまして\nフォレストで最も高い\n権限を得られる', icon: 'triangle-alert', tone: 'ng' }] }
    ], links: [{ from: 'u1', to: 'm1', label: 'ドメインの認証' }, { from: 'u2', to: 'm2', label: 'DSRM の認証' }, { from: 'm1', to: 'r1' }, { from: 'm2', to: 'r2', tone: 'ng' }] }] },

  { id: '24-installation-promotion-12', title: 'RODC の2段階の展開', message: '第1段階で未使用の RODC アカウントを作り、第2段階でサーバーを接続して初期複製を経て稼働する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'la', title: '第1段階　Domain Admins', icon: 'user-cog' }, { id: 'lm', title: '書き込み可能な DC', icon: 'server' }, { id: 'lb', title: '第2段階　委任された管理者', icon: 'user-check' }],
      steps: [
        { id: 'a0', lane: 'la', row: 0, title: 'アカウントを作る', detail: '名前・サイト・PRP\n委任された管理者' }, { id: 'm0', lane: 'lm', row: 0, title: 'DC アカウント', detail: '未使用のまま無効\nkrbtgt も作られる' },
        { id: 'b1', lane: 'lb', row: 1, title: 'サーバーを接続する', detail: 'ドメインに未参加\n同じ名前のサーバー' }, { id: 'm1', lane: 'lm', row: 1, title: '接続を受ける', detail: '事前に作った\nアカウントへ接続' },
        { id: 'm2', lane: 'lm', row: 2, title: '初期複製の相手', detail: 'ドメイン NC などを渡す' }, { id: 'b2', lane: 'lb', row: 2, title: 'RODC として稼働', detail: '秘密は PRP で許可した\nものだけ保持', tone: 'ok' }],
      links: [{ from: 'a0', to: 'm0', label: '作成', n: '1' }, { from: 'b1', to: 'm1', label: '接続', n: '2' }, { from: 'm2', to: 'b2', label: '複製', n: '3' }] }] },

  { id: '24-installation-promotion-13', title: 'RODC だけで続くことと書き込み可能な DC に頼ること', message: '検索・参照と PRP 許可でキャッシュ済みの認証は RODC で続き、書き込みなどは WAN 越しに頼る',
    blocks: [{ type: 'topology', groups: [
      { id: 'br', title: '支店：RODC', icon: 'shield', nodes: [{ id: 'rodc', title: 'RODC', detail: '読み取り専用のレプリカを持つ\nPRP で許可した秘密だけを\nキャッシュする', icon: 'shield' }] },
      { id: 'kb', title: '支店：RODC が受け持つ処理', icon: 'list-checks', nodes: [
        { id: 'k1', title: '検索・参照', detail: 'RODC のレプリカで答える', icon: 'search', tone: 'ok' },
        { id: 'k2', title: '認証（秘密あり）', detail: 'PRP 許可かつキャッシュ済み', icon: 'key-round', tone: 'ok' },
        { id: 'k3', title: '認証（秘密なし）', detail: '書き込み可能な DC が必要', icon: 'key-round', tone: 'warn' },
        { id: 'k4', title: '書き込み・DNS 更新', detail: '書き込み可能な DC に頼る', icon: 'pencil', tone: 'warn' }] },
      { id: 'hq', title: '本社', icon: 'building-2', nodes: [{ id: 'wdc', title: '書き込み可能な DC', detail: '書き込みの受付\nキャッシュにない\n秘密の認証', icon: 'server' }] }
    ], links: [{ from: 'rodc', to: 'k1' }, { from: 'rodc', to: 'k2' }, { from: 'rodc', to: 'k3' }, { from: 'rodc', to: 'k4' }, { from: 'k3', to: 'wdc', label: 'WAN', dash: true, dy: 0 }, { from: 'k4', to: 'wdc', label: 'WAN', dash: true, dy: 0 }] }] },

  { id: '24-installation-promotion-05', title: '昇格するサーバーが既存の DC と使う通信', message: '昇格するサーバーは DNS で DC を探し、LDAP・Kerberos・RPC・SMB と DFSR で既存の DC に接続する',
    blocks: [{ type: 'topology', gap: 250, groups: [
      { id: 'dg', title: 'DNS サーバー', icon: 'globe', nodes: [{ id: 'dns', title: 'DNS サーバー', detail: 'SRV と A を返す', icon: 'globe' }] },
      { id: 'hg', title: '昇格するサーバー', icon: 'server-cog', nodes: [{ id: 'hub', title: '昇格する\nサーバー', detail: '既存のドメインの\nDC を見つけて\n接続し、\n初期データを\n受け取る', icon: 'server-cog' }] },
      { id: 'cg', title: '既存の DC\nここへ接続して\n昇格の処理を進める', icon: 'server', nodes: [
        { id: 'c1', title: 'DC 探索', icon: 'search' }, { id: 'c2', title: 'LDAP', icon: 'folder-tree' }, { id: 'c3', title: 'Kerberos', icon: 'key-round' }, { id: 'c4', title: '複製', icon: 'refresh-cw' }, { id: 'c5', title: 'SYSVOL', icon: 'folder-sync' }] }
    ], links: [{ from: 'hub', to: 'dns', label: 'DNS 53番で SRV と A を解決' }, { from: 'hub', to: 'c1', label: 'DC 探索（UDP LDAP ping）' }, { from: 'hub', to: 'c2', label: 'LDAP 389番' }, { from: 'hub', to: 'c3', label: 'Kerberos 88番' }, { from: 'hub', to: 'c4', label: '複製 RPC 135番と動的ポート' }, { from: 'hub', to: 'c5', label: 'SYSVOL SMB と DFSR' }] }],
    footer: 'ping が応答しても、これらの通信が通るとは限らない', footerStrong: true },

  { id: '24-installation-promotion-15', title: '失敗した段階と読むログ', message: '段階ごとに読むログが違う。展開の処理の全体は DirectoryServices-Deployment の Operational ログに残る',
    blocks: [{ type: 'topology', groups: [
      { id: 'sg', title: '失敗した段階', icon: 'list-ordered', nodes: [
        { id: 's0', title: '役割の追加', detail: 'Windows のサービシング', icon: 'package' },
        { id: 's1', title: '構成の操作', detail: 'ウィザード・cmdlet', icon: 'terminal' },
        { id: 's2', title: 'フォレスト・ドメインの準備', detail: 'Adprep', icon: 'database' },
        { id: 's3', title: '昇格・降格の本処理', detail: '初期複製・サービスの構成', icon: 'server-cog' },
        { id: 's4', title: '再起動後の提供', detail: 'SYSVOL・広告・サービス', icon: 'server' }] },
      { id: 'lg', title: '読むログ', icon: 'file-text', nodes: [
        { id: 'l0', title: 'サービシングのログ', detail: 'CBS など', icon: 'file-text' },
        { id: 'l1', title: 'dcpromoui.log', detail: '%SystemRoot%\\debug', icon: 'file-text' },
        { id: 'l2', title: 'Adprep のログ', detail: '%SystemRoot%\\debug\\adprep\\<日時>', icon: 'file-text' },
        { id: 'l3', title: 'dcpromo.log とイベント ログ', detail: '%SystemRoot%\\debug\\dcpromo.log', icon: 'file-text' },
        { id: 'l4', title: 'イベント ログ', detail: 'Directory Service・System・DFS Replication', icon: 'file-text' }] }
    ], links: [{ from: 's0', to: 'l0', dash: true }, { from: 's1', to: 'l1', dash: true }, { from: 's2', to: 'l2', dash: true }, { from: 's3', to: 'l3', dash: true }, { from: 's4', to: 'l4', dash: true }] }],
    footer: '展開の処理の全体は DirectoryServices-Deployment の Operational ログに記録される' }
];
