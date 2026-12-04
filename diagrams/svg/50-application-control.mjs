// 第50章 アプリケーション制御の図（svgfig の型による定義）。中身は diagrams/src/50-application-control.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '50-application-control-04', title: '配布されたコードが業務に使われるまで', message: '配布されたコードは、実行制御とアクセス制御などを通って初めて業務に使える',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g0', title: '配布と、別の機構', icon: 'package', nodes: [
        { id: 'dist', title: 'ソフトウェア配布', detail: '何を導入するか', icon: 'package' },
        { id: 'mw', title: 'マルウェア検出', detail: '上の3つとは\n別の機構', icon: 'bug' }] },
      { id: 'g1', title: '実行制御', icon: 'shield-check', nodes: [
        { id: 'exec', title: '実行制御', detail: '何を実行させるか', icon: 'shield-check' },
        { id: 'blk', title: '配布済みでも止まる', detail: 'ポリシーに一致しない\nコードは実行できない', tone: 'ng' }] },
      { id: 'g2', title: 'アクセス制御など', icon: 'lock', nodes: [
        { id: 'acc', title: 'アクセス制御など', detail: '何を使えるか', icon: 'lock' },
        { id: 'fail', title: '許可済みでも\n失敗する', detail: 'ファイル・ネットワーク\nライセンス・ユーザー権限\nのどれかが不足', tone: 'ng' }] },
      { id: 'g3', title: '業務', icon: 'briefcase', nodes: [{ id: 'ok', title: '業務が成立', detail: 'すべての関門を通る', icon: 'circle-check', tone: 'ok' }] }
    ], links: [
      { from: 'dist', to: 'exec', label: '届いたコード' }, { from: 'exec', to: 'acc', label: '実行を許可' }, { from: 'acc', to: 'ok', label: '条件を満たす' },
      { from: 'exec', to: 'blk', label: '不一致' }, { from: 'acc', to: 'fail', label: '不足' }] }] },

  { id: '50-application-control-05', title: 'SRP・AppLocker・App Control の比較', message: '旧 SRP、AppLocker、App Control を、識別・強制・適用・観測の4つで比べる',
    blocks: [{ type: 'matrix', labelWidth: 220, rowHeight: 100, columns: [
      { title: '旧 SRP', icon: 'history' }, { title: 'AppLocker', icon: 'users', tone: 'acc' }, { title: 'App Control', icon: 'shield-check' }],
      rows: [
        { title: '何を識別\nするか', cells: ['ハッシュ・証明書\nパス・ゾーン', '発行元・パス\nハッシュ', '署名・ファイルの属性\nハッシュ・パスなど'] },
        { title: 'どこで\n強制するか', cells: ['実行する側が\nSaferを呼んだとき', 'Application Identity\nサービスが評価', 'コード完全性の評価\n（OS側の強制）'] },
        { title: '誰に\n適用するか', cells: ['コンピューターと\nユーザーの設定', { title: 'ユーザーとグループ', detail: '規則ごとに指定' }, { title: 'デバイス全体', detail: 'カーネルとユーザーモード' }] },
        { title: '失敗を観測\nする場所', cells: [{ title: 'Application ログ', detail: 'SRPのイベント866' }, { title: 'AppLocker のログ', detail: '監査8003・強制8004' }, { title: 'CodeIntegrity -\nOperational ログ', detail: '監査3076・強制3077' }] }
      ] }] },

  { id: '50-application-control-01', title: 'デバイス全体の強制とユーザー別制御', message: 'App Control がデバイス全体を絞り、AppLocker がユーザー別の差を加える',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g0', title: '実行の判定', icon: 'route', nodes: [
        { id: 'code', title: 'ドライバー・アプリ', detail: '署名・属性・ハッシュ', icon: 'package' },
        { id: 'ci', title: 'App Control', detail: 'デバイス全体の\nコード完全性', icon: 'shield-check' },
        { id: 'app', title: 'AppLocker', detail: 'ユーザー別の\n追加制限', icon: 'users' },
        { id: 'run', title: 'アプリ実行', detail: '両方の実効条件を\n満たす', icon: 'circle-check', tone: 'ok' }] },
      { id: 'g1', title: '阻止', icon: 'ban', nodes: [
        { id: 'deny', title: 'コードの阻止', detail: '強制のときだけ阻止する\n監査では記録のみ', tone: 'ng' }] }
    ], links: [
      { from: 'code', to: 'ci', label: '評価' }, { from: 'ci', to: 'app', label: '許可アプリ' }, { from: 'app', to: 'run', label: '条件を評価' },
      { from: 'ci', to: 'deny', label: '強制の拒否' }, { from: 'app', to: 'deny', label: '条件に不一致' }] }],
    footer: 'App Control が許さないコードは、AppLocker で許可しても実行できない', footerStrong: true },

  { id: '50-application-control-08', title: 'AppLocker が規則を評価する仕組み', message: 'Application Identity サービスが規則コレクションごとに評価する',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'g0', title: '実行', icon: 'play', nodes: [{ id: 'run', title: 'プログラムの実行', icon: 'play' }] },
      { id: 'g1', title: '評価', icon: 'shield-check', nodes: [
        { id: 'svc', title: 'Application Identity\nサービス', detail: 'カーネルのappid.sysが\n方針を評価する\n動いていなければ\n規則があっても\n強制されない\n規則のない\nコレクションは\n制限されない', icon: 'cpu' }] },
      { id: 'col', title: '規則コレクション', icon: 'layers', nodes: [
        { id: 'exe', title: '実行ファイル', detail: 'PEのファイルが対象', icon: 'app-window' },
        { id: 'msi', title: 'Windows Installer', detail: 'インストールの可否', icon: 'package' },
        { id: 'scr', title: 'スクリプト', detail: '.ps1・.bat・.cmd・.vbs・.js', icon: 'file-code' },
        { id: 'dll', title: 'DLL', detail: '既定で無効（性能と互換性）', icon: 'puzzle' },
        { id: 'pkg', title: 'パッケージアプリ', detail: '.msixなど', icon: 'box' }] }
    ], links: [
      { from: 'run', to: 'svc', label: '評価を要求', n: '1' },
      { from: 'svc', to: 'exe' }, { from: 'svc', to: 'msi' }, { from: 'svc', to: 'scr' }, { from: 'svc', to: 'dll', dash: true }, { from: 'svc', to: 'pkg' }] }] },

  { id: '50-application-control-09', title: '2つの GPO から決まる実効ポリシー', message: '規則は2つの GPO から加算され、強制モードはリンク順1の GPO のものになる',
    blocks: [{ type: 'topology', gap: 40, groups: [
      { id: 'pl', title: '監査の GPO をリンク順1にした場合', icon: 'file-text', nodes: [
        { id: 'pl1', title: '監査の GPO', detail: 'リンク順 1\nAudit only\nパス規則1件', icon: 'file-text' },
        { id: 'ple', title: '実効ポリシー', detail: 'Exeのモード\nAuditOnly\n（リンク順1のGPO）\nExeの規則\n4件（加算）', icon: 'shield-check', tone: 'acc' },
        { id: 'pl2', title: '強制の GPO', detail: 'リンク順 2\nEnforce rules\nExe既定3件（＋Appx1件）', icon: 'file-text' }] },
      { id: 'pr', title: '強制の GPO をリンク順1にした場合', icon: 'file-text', nodes: [
        { id: 'pr1', title: '強制の GPO', detail: 'リンク順 1\nEnforce rules\nExe既定3件（＋Appx1件）', icon: 'file-text' },
        { id: 'pre', title: '実効ポリシー', detail: 'Exeのモード\nEnabled\n（Enforce rules）\n（リンク順1のGPO）\nExeの規則\n4件（加算）', icon: 'shield-check', tone: 'acc' },
        { id: 'pr2', title: '監査の GPO', detail: 'リンク順 2\nAudit only\nパス規則1件', icon: 'file-text' }] }
    ], links: [
      { from: 'pl1', to: 'ple', label: 'モードと規則' }, { from: 'pl2', to: 'ple', label: '規則だけ', dx: 60 },
      { from: 'pr1', to: 'pre', label: 'モードと規則' }, { from: 'pr2', to: 'pre', label: '規則だけ', dx: 60 }] }],
    footer: '規則は両方の GPO から加算され、強制モードはリンク順1の GPO のものになる\n同じコンテナーにリンクした GPO では、リンク順1が優先される', footerStrong: true },

  { id: '50-application-control-10', title: 'AppLocker が1つのファイルを判定する順序', message: 'コレクションに規則があるかを確かめ、拒否の規則、許可の規則の順に調べる',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'g0', title: '判定', icon: 'circle-help', nodes: [
        { id: 'st', title: '実行しようとする\nファイルと利用者', icon: 'file' },
        { id: 'dA', title: '規則が\nあるか', icon: 'circle-help' },
        { id: 'dB', title: '拒否の規則に\n一致するか', icon: 'circle-help' },
        { id: 'dC', title: '許可の規則に\n一致するか', icon: 'circle-help' }] },
      { id: 'g1', title: '結果', icon: 'route', nodes: [
        { id: 'o1', title: '許可される', detail: '規則のない\nコレクション', tone: 'ok' },
        { id: 'o2', title: 'Denied', detail: '拒否に一致\n別の許可でも覆らない', tone: 'ng' },
        { id: 'o4', title: 'Allowed', detail: '許可の規則に一致\n例外に当たらない', tone: 'ok' },
        { id: 'o3', title: 'DeniedByDefault', detail: 'どの許可にも一致せず\n許可を足せば解決', tone: 'ng' }] }
    ], links: [
      { from: 'st', to: 'dA' }, { from: 'dA', to: 'dB', label: 'はい' }, { from: 'dB', to: 'dC', label: 'いいえ' },
      { from: 'dA', to: 'o1', label: 'いいえ' }, { from: 'dB', to: 'o2', label: 'はい' },
      { from: 'dC', to: 'o4', label: 'はい' }, { from: 'dC', to: 'o3', label: 'いいえ' }] }],
    footer: '許可規則の例外はその許可規則の範囲から対象を除く。別の許可規則は同じ対象を許可できる' },

  { id: '50-application-control-11', title: 'Help Desk だけに許可する2つの設計', message: '設計 X は二人とも拒否され、設計 Y は Help Desk の利用者だけが実行できる',
    blocks: [
      { type: 'topology', gap: 110, groups: [
        { id: 'gx', title: '設計 X：Everyone への明示的な拒否', icon: 'ban', nodes: [
          { id: 'x1', title: 'Everyone に許可', detail: 'Windowsフォルダー全体' },
          { id: 'x2', title: 'Everyone に拒否', detail: 'whoami.exe', tone: 'ng' },
          { id: 'x3', title: 'HelpDesk に許可', detail: 'whoami.exe' }] },
        { id: 'gh', title: '判定', icon: 'scale', nodes: [{ id: 'hx', title: '判定', detail: 'Test-\nAppLockerPolicy', icon: 'scale' }] },
        { id: 'gr', title: '結果', icon: 'route', nodes: [
          { id: 'rx1', title: 'helpdesk01：Denied', detail: '一致：Deny whoami.exe (Everyone)', tone: 'ng' },
          { id: 'rx2', title: 'user01：Denied', detail: '一致：Deny whoami.exe (Everyone)', tone: 'ng' }] }
      ], links: [{ from: 'x1', to: 'hx' }, { from: 'x2', to: 'hx' }, { from: 'x3', to: 'hx' }, { from: 'hx', to: 'rx1' }, { from: 'hx', to: 'rx2' }] },
      { type: 'topology', gap: 110, groups: [
        { id: 'gy', title: '設計 Y：許可規則の例外', icon: 'shield-check', nodes: [
          { id: 'y1', title: 'Everyone に許可', detail: 'Windowsフォルダー全体\n例外：whoami.exe' },
          { id: 'y2', title: 'HelpDesk に許可', detail: 'whoami.exe' }] },
        { id: 'gh', title: '判定', icon: 'scale', nodes: [{ id: 'hy', title: '判定', detail: 'Test-\nAppLockerPolicy', icon: 'scale' }] },
        { id: 'gr', title: '結果', icon: 'route', nodes: [
          { id: 'ry1', title: 'helpdesk01：Allowed', detail: '一致：Allow whoami.exe (HelpDesk)', tone: 'ok' },
          { id: 'ry2', title: 'user01：DeniedByDefault', detail: '一致した規則なし', tone: 'ng' }] }
      ], links: [{ from: 'y1', to: 'hy' }, { from: 'y2', to: 'hy' }, { from: 'hy', to: 'ry1' }, { from: 'hy', to: 'ry2' }] }] },

  { id: '50-application-control-16', title: '発行元条件の4つの要素とハッシュ条件', message: '発行元条件は4つの要素で範囲を狭め、署名のないファイルはハッシュ規則で表す',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'sg', title: '署名のあるファイル：whoami.exe\n（発行元規則）', icon: 'file-check', nodes: [
        { id: 'pb', title: '発行元', detail: 'MICROSOFT\nCORPORATION', icon: 'building-2' },
        { id: 'pr', title: '製品名', detail: 'MICROSOFT® WINDOWS®\nOPERATING SYSTEM', icon: 'package' },
        { id: 'pf', title: 'ファイル名', detail: 'WHOAMI.EXE', icon: 'file' },
        { id: 'pv', title: 'バージョン', detail: '10.0.26100.1882', icon: 'tag' }] },
      { id: 'wg', title: '信頼する範囲', icon: 'scan-search', nodes: [
        { id: 'w1', title: '発行元全体を信頼', detail: '範囲は広い' },
        { id: 'w2', title: '製品とファイルの属性に限る', detail: '範囲を狭める' },
        { id: 'w3', title: 'バージョンを限る', detail: 'Exactlyは1点だけ' }] },
      { id: 'ug', title: '署名のないファイル：hello.exe\n（ハッシュ規則）', icon: 'file-x', nodes: [
        { id: 'u1', title: 'hello.exe', detail: '未署名・3584バイト', icon: 'file' },
        { id: 'u2', title: 'Publisher は空', detail: '発行元条件は\n作れない' },
        { id: 'u3', title: 'ハッシュ規則', detail: 'SHA256のハッシュで表す\n更新のたびに規則を直す', icon: 'hash' }] }
    ], links: [
      { from: 'pb', to: 'w1', dash: true }, { from: 'pr', to: 'w2', dash: true }, { from: 'pf', to: 'w2', dash: true }, { from: 'pv', to: 'w3', dash: true },
      { from: 'w1', to: 'w2', label: '狭める' }, { from: 'w2', to: 'w3', label: '狭める' },
      { from: 'u1', to: 'u2', label: '署名なし' }, { from: 'u2', to: 'u3', label: 'ハッシュ' }] }] },

  { id: '50-application-control-02', title: '監査から強制への切り替え条件', message: '監査に出たコードを無条件で許可せず、承認と試験を経て限定強制から広げる',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'g0', title: '棚卸し', icon: 'list-checks', nodes: [{ id: 'inv', title: '棚卸し', detail: 'OS・業務・\n保守コード' }] },
      { id: 'g1', title: '監査', icon: 'eye', nodes: [{ id: 'aud', title: '監査', detail: '未許可の経路を\n観測' }] },
      { id: 'g2', title: '承認', icon: 'user-check', nodes: [{ id: 'apv', title: '承認と狭い規則', detail: '署名・属性・版・\n例外期限' }] },
      { id: 'g3', title: '試験', icon: 'flask-conical', nodes: [{ id: 'rcv', title: '更新・復旧試験', detail: '管理経路と\n起動を確認' }] },
      { id: 'g4', title: '強制', icon: 'shield-check', nodes: [{ id: 'enf', title: '限定強制から\n拡大', detail: '実行結果と\n拒否を再評価', tone: 'ok' }] }
    ], links: [
      { from: 'inv', to: 'aud', label: '代表端末', n: '1' }, { from: 'aud', to: 'apv', label: '人が判断', n: '2' },
      { from: 'apv', to: 'rcv', label: '検証', n: '3' }, { from: 'rcv', to: 'enf', label: '合格後', n: '4' }] }],
    footer: '矢印は自動で進む意味ではない\n確認条件：監査の観測結果、業務の責任者、復旧試験', footerStrong: true },

  { id: '50-application-control-03', title: '旧 SRP の設定配布と実行時の評価', message: 'GPO の値はレジストリへ届き、実行時に Safer がその規則を読んでレベルを返す',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gpo', title: '管理側の GPO', icon: 'user-cog', nodes: [
        { id: 'pol', title: 'Registry.pol', detail: '管理者がSRPを編集し\nポリシーの値を保存', icon: 'file-text' },
        { id: 'nt', title: '現行の App Control の\n評価経路とは別', detail: '設定が届いたことと\n実行時に評価されたことは\n別に確かめる。', icon: 'info' }] },
      { id: 'pa', title: '設定の配布\n（通常のグループポリシー）', icon: 'monitor', nodes: [
        { id: 'gp', title: 'グループポリシー', detail: '専用のCSEはない', icon: 'file-cog' },
        { id: 'reg', title: '端末のレジストリ', detail: 'HKLM・HKCUの\nCodeIdentifiersキー', icon: 'database' }] },
      { id: 'pb', title: '実行時の評価\n（Safer を呼ぶ）', icon: 'play', nodes: [
        { id: 'call', title: '実行する側', detail: 'CreateProcessや\nShellExecuteなど', icon: 'terminal' },
        { id: 'saf', title: 'Safer', detail: '規則を評価する\nHKLMとHKCUを\n合わせて判断する', icon: 'shield-check' }] }
    ], links: [
      { from: 'pol', to: 'gp', label: '取得', n: '1' }, { from: 'gp', to: 'reg', label: 'コピー', n: '2' },
      { from: 'call', to: 'saf', label: '評価を要求', n: '3', dx: -26 }, { from: 'saf', to: 'call', label: 'レベルを返す', n: '5', dx: 26 },
      { from: 'saf', to: 'reg', label: '規則を読む', n: '4', dash: true }] }] },

  { id: '50-application-control-18', title: 'ショートカットを開くときの SRP の検査点', message: '指定ファイルの種類に.lnk があれば.lnk を、なければリンク先を検査する',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g0', title: 'ショートカット', icon: 'link', nodes: [
        { id: 's', title: 'ショートカット', detail: '.lnkを開く', icon: 'link' },
        { id: 'd', title: '.lnk が指定\nファイルの種類に\nあるか', icon: 'circle-help' }] },
      { id: 'g1', title: '検査点', icon: 'scan-search', nodes: [
        { id: 'r1', title: '検査点：.lnk そのもの', detail: 'ShellExecuteが\nSRPを適用する' },
        { id: 'r2', title: '検査点：\nリンク先の実行ファイル', detail: 'CreateProcessで検査する' },
        { id: 'r3', title: '検査点：WinWord', detail: '適用されるのは文書でなく\nWinWordである' }] }
    ], links: [
      { from: 's', to: 'd' }, { from: 'd', to: 'r1', label: 'ある' }, { from: 'd', to: 'r2', label: 'ない' }, { from: 'r2', to: 'r3', label: '.docなら' }] }],
    footer: '検査点はそれぞれ別である\nショートカットそのもの・リンク先の実行ファイル・リンク先が読み込む文書、スクリプト、DLL', footerStrong: true },

  { id: '50-application-control-07', title: '旧 SRP の規則の種類と優先順位', message: '旧 SRP は、ハッシュ、証明書、パス、ゾーン、既定レベルの順に優先する',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gt', title: '規則の種類と優先順位', icon: 'list-ordered', nodes: [
        { id: 't0', title: 'ハッシュ規則', icon: 'hash' }, { id: 't1', title: '証明書規則', icon: 'badge-check' }, { id: 't2', title: 'パス規則', icon: 'folder' },
        { id: 't3', title: 'ゾーン規則', icon: 'globe' }, { id: 't4', title: '既定レベル', icon: 'sliders-horizontal' }] },
      { id: 'gb', title: '何を基準にするか', icon: 'scan-search', nodes: [
        { id: 'b0', title: 'ファイルの内容が基準', detail: '名前や場所が変わっても一致' }, { id: 'b1', title: 'コード署名の発行元が基準', detail: '複数のバージョンを扱える' },
        { id: 'b2', title: 'ローカルまたは UNC の\n保存先が基準' }, { id: 'b3', title: '旧 Internet Explorer の\nゾーン分類に関連' },
        { id: 'b4', title: '既定のレベルが基準', detail: 'UnrestrictedかDisallowed' }] },
      { id: 'gc', title: '注意すること', icon: 'triangle-alert', nodes: [
        { id: 'c0', title: '更新で内容が変わると\n一致しなくなる' }, { id: 'c1', title: 'その発行元が署名した\n全コードが対象になり得る' },
        { id: 'c2', title: '許可の強さは\nそのパスに書ける人で決まる' }, { id: 'c3', title: 'Windows Installer の\nパッケージへの制約' },
        { id: 'c4', title: 'Unrestricted：拒否リスト\nDisallowed：許可リスト' }] }
    ], links: [
      { from: 't0', to: 'b0', n: '1' }, { from: 'b0', to: 'c0', dash: true }, { from: 't1', to: 'b1', n: '2' }, { from: 'b1', to: 'c1', dash: true },
      { from: 't2', to: 'b2', n: '3' }, { from: 'b2', to: 'c2', dash: true }, { from: 't3', to: 'b3', n: '4' }, { from: 'b3', to: 'c3', dash: true },
      { from: 't4', to: 'b4', n: '5' }, { from: 'b4', to: 'c4', dash: true }] }] },

  { id: '50-application-control-12', title: 'App Control のポリシー形式と配布の経路', message: 'グループポリシーで配れるのは単一ポリシー形式だけである',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'l1', title: '単一ポリシー形式\n（グループポリシーで配れる）', icon: 'file', nodes: [
        { id: 'a1', title: 'OS', detail: '1903より前のWindows 10\nServer 2016・2019は\nこの形式だけ', icon: 'monitor' },
        { id: 'a2', title: 'グループポリシー', detail: 'Deploy App Control\nfor Business', icon: 'file-cog' },
        { id: 'a3', title: 'SIPolicy.p7b', detail: '再起動で更新', icon: 'file-text' }] },
      { id: 'gx', title: 'ポリシーの XML', icon: 'file-code', nodes: [{ id: 'xml', title: 'ポリシーの XML', detail: '許可リストの規則と\n規則オプション', icon: 'file-code' }] },
      { id: 'l2', title: '複数ポリシー形式\n（グループポリシーでは配れない）', icon: 'files', nodes: [
        { id: 'b1', title: 'OS', detail: 'Windows 10 1903以降\nWindows 11\nServer 2022以降', icon: 'monitor' },
        { id: 'b2', title: 'Intune など', detail: 'Configuration Manager\nスクリプト・CiTool.exe', icon: 'cloud' },
        { id: 'b3', title: '{PolicyId}.cip', detail: 'CiPoliciesのActive\nフォルダーに置く', icon: 'file-text' }] }
    ], links: [
      { from: 'xml', to: 'a1', label: '単一' }, { from: 'xml', to: 'b1', label: '複数' },
      { from: 'a1', to: 'a2', label: '配布' }, { from: 'a2', to: 'a3', label: '配置' },
      { from: 'b1', to: 'b2', label: '配布' }, { from: 'b2', to: 'b3', label: '配置' }] }] },

  { id: '50-application-control-13', title: '基本ポリシーと補助ポリシーの合成', message: 'すべての強制中の基本ポリシーの判断を満たしたコードだけが実行できる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ga', title: '基本 A（強制）', icon: 'shield-check', nodes: [
        { id: 'a0', title: '基本 A の許可', detail: '強制中の基本ポリシー\nが許すコード', icon: 'shield-check' },
        { id: 'a1', title: '補助 A1 の許可', detail: '基本Aだけに関連付け\nAの許可範囲を広げる', icon: 'shield-plus' }] },
      { id: 'gj', title: '判断', icon: 'scale', nodes: [
        { id: 'ja', title: '基本 A の判断', detail: '基本Aと補助A1の\n許可を合わせる\n（和集合）', icon: 'scale' },
        { id: 'run', title: '実行の可否', detail: 'すべての強制基本ポリシーの\n判断を満たしたコードだけが\n実行できる（共通部分）\n例：補助A1が許可しても\n基本Bが許可しなければ\n実行できない', icon: 'play', tone: 'ok' },
        { id: 'jb', title: '基本 B の判断', detail: '基本Bの許可だけ', icon: 'scale' }] },
      { id: 'gb', title: '基本 B（強制）', icon: 'shield-check', nodes: [
        { id: 'b0', title: '基本 B の許可', detail: '強制中の基本ポリシー\nが許すコード\n補助ポリシーはない', icon: 'shield-check' }] }
    ], links: [
      { from: 'a0', to: 'ja' }, { from: 'a1', to: 'ja', label: '追加' }, { from: 'b0', to: 'jb' },
      { from: 'ja', to: 'run', label: '許可' }, { from: 'jb', to: 'run', label: '不許可', tone: 'ng' }] }] },

  { id: '50-application-control-14', title: 'スクリプトのホストごとの強制点', message: 'App Control はスクリプトのホストごとに扱いが違い、AppLocker は別に持つ',
    blocks: [{ type: 'grid', groups: [
      { title: 'App Control のスクリプトの強制', cols: 3, rowHeight: 150, items: [
        { name: 'PowerShell', detail: '許可されないスクリプトは\n制約された言語モード\n（CLM）で実行する', icon: 'terminal' },
        { name: 'wscript・cscript', detail: '許可がなければ阻止する', icon: 'ban' },
        { name: 'MSHTA・MSXML', detail: 'スクリプトの強制があれば\n（監査でも）すべて阻止する', icon: 'shield-off' },
        { name: 'cmd.exe', detail: '.bat・.cmdは直接は制御せず\nバッチが実行するものが対象', icon: 'square-terminal' },
        { name: '他社のスクリプトホスト', detail: 'JavaやPythonなど\n統合しないものが多い\nホストを許可すると\nスクリプトもすべて許可', icon: 'file-code' }] },
      { title: 'AppLocker', cols: 3, rowHeight: 130, items: [
        { name: 'スクリプトの\nコレクション', detail: '.ps1・.vbs・.js\n.bat・.cmdも入る\nEXEとは別', icon: 'file-code' }] }
    ] }] },

  { id: '50-application-control-15', title: '監査と強制で記録されるイベント', message: '同じコードを、監査では実行できてイベントだけが残り、強制では阻止される',
    blocks: [{ type: 'topology', gap: 75, groups: [
      { id: 'la', title: '監査\n（Audit only・\nAudit Mode）', icon: 'eye', nodes: [
        { id: 'ra', title: '実行できる', detail: '阻止はしない\n強制なら阻止される\nコードも記録だけ残る', icon: 'circle-check', tone: 'ok' }] },
      { id: 'la2', title: '残るイベント（監査）', icon: 'clipboard-list', nodes: [
        { id: 'ea1', title: '8003　AppLocker', detail: 'EXE and DLLログ' },
        { id: 'ea2', title: '3076　App Control', detail: 'CodeIntegrity -\nOperationalログ' }] },
      { id: 'lb', title: '強制\n（Enforce rules・\nAudit Mode を削除）', icon: 'shield-check', nodes: [
        { id: 'rb', title: '阻止される', detail: '実行が止まり\n阻止したことが\nイベントに残る', icon: 'ban', tone: 'ng' }] },
      { id: 'lb2', title: '残るイベント（強制）', icon: 'clipboard-list', nodes: [
        { id: 'eb1', title: '8004　AppLocker', detail: 'EXE and DLLログ' },
        { id: 'eb2', title: '3077　App Control', detail: 'CodeIntegrity -\nOperationalログ' }] }
    ], links: [
      { from: 'ra', to: 'ea1', label: '記録' }, { from: 'ra', to: 'ea2', label: '記録' },
      { from: 'rb', to: 'eb1', label: '記録' }, { from: 'rb', to: 'eb2', label: '記録' }] }] },

  { id: '50-application-control-06', title: 'SRP の確認の三段階と OS ごとの結果', message: '最初の二段階が同じでも、実行時の判断は OS で違うことがある',
    blocks: [{ type: 'topology', gap: 40, groups: [
      { id: 'gh', title: '確認の三段階', icon: 'list-checks', nodes: [
        { id: 'h1', title: '1　GPO が届いたか', detail: 'gpresult', icon: 'file-text' },
        { id: 'h2', title: '2　値がレジストリにあるか', detail: 'reg query', icon: 'database' },
        { id: 'h3', title: '3　実行時の判断', detail: '実際の起動とイベントログ', icon: 'play' }] },
      { id: 'w10', title: 'Windows 10', icon: 'monitor', nodes: [
        { id: 'w10a', title: 'GPO が届く', detail: 'gpresultの\nApplied GPOに並ぶ' },
        { id: 'w10b', title: '値がある', detail: '既定は許可（0x40000）\nhello.exeを拒否するパス規則' },
        { id: 'w10c', title: '阻止される', detail: 'hello.exeは起動しない\nイベント866を記録', tone: 'ok' }] },
      { id: 'w11', title: 'Windows 11 Enterprise（ビルド26300）', icon: 'monitor', nodes: [
        { id: 'w11a', title: 'GPO が届く', detail: 'gpresultの\nApplied GPOに並ぶ' },
        { id: 'w11b', title: '値がある', detail: '既定は許可（0x40000）\nhello.exeを拒否するパス規則' },
        { id: 'w11c', title: '実行される', detail: 'hello.exeが動く\nSRPのイベントなし', tone: 'ng' }] }
    ], links: [
      { from: 'w10a', to: 'w10b' }, { from: 'w10b', to: 'w10c' }, { from: 'w11a', to: 'w11b' }, { from: 'w11b', to: 'w11c' }] }],
    footer: '1と2が同じでも、3の判断が同じとは限らない', footerStrong: true },

  { id: '50-application-control-17', title: 'ログごとの主なイベント ID', message: 'イベントは3つのログに出て、App Control のイベントは AppLocker の MSI and Script にも出る',
    blocks: [{ type: 'topology', gap: 40, groups: [
      { id: 'gc', title: 'CodeIntegrity - Operational', icon: 'shield-check', nodes: [
        { id: 'gc0', title: '3076　監査', detail: '強制なら阻止された\nApp Controlのイベント', tone: 'ok' },
        { id: 'gc1', title: '3077　強制で阻止', detail: '実際に阻止した\nApp Controlのイベント', tone: 'ok' },
        { id: 'gc2', title: '3089　署名情報', detail: '同じActivityIDの\n3076・3077と対応', tone: 'ok' },
        { id: 'gc3', title: '3099　読み込み', detail: 'ポリシーが読み込まれた\nことを示す', tone: 'ok' }] },
      { id: 'ge', title: 'AppLocker - EXE and DLL', icon: 'users', nodes: [
        { id: 'ge0', title: '8003　監査', detail: '強制なら阻止された\nAppLockerのイベント', tone: 'acc' },
        { id: 'ge1', title: '8004　強制で阻止', detail: '実際に阻止した\nAppLockerのイベント', tone: 'acc' },
        { id: 'ge2', title: '8002　MI の許可', detail: 'PolicyName=\nMANAGEDINSTALLER', tone: 'acc' }] },
      { id: 'gs', title: 'AppLocker - MSI and Script', icon: 'users', nodes: [
        { id: 'gs0', title: '8028　監査', detail: 'スクリプト・MSIが\n強制なら不許可', tone: 'ok' },
        { id: 'gs1', title: '8029　強制の結果', detail: '「blocked」でも\n実行される場合がある', tone: 'ok' },
        { id: 'gs2', title: '8038　署名情報', detail: '同じActivityIDの\n8028・8029と対応', tone: 'ok' },
        { id: 'gs3', title: '8036・8037　COM／許可', detail: '8036はCOM阻止\n8037はスクリプト・MSI許可', tone: 'ok' }] }
    ], links: [] }],
    footer: '8028・8029・8036〜8038 と 3076〜3099 は App Control のイベント\n8003・8004 は AppLocker のイベント\n8002 は AppLocker の EXE/DLL の許可。ただし PolicyName=MANAGEDINSTALLER は App Control の Managed Installer による許可' }
];
