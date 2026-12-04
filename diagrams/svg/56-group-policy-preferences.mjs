// 第56章 グループ ポリシーの基本設定の図（svgfig の型による定義）。中身は diagrams/src/56-group-policy-preferences.mjs と同じ。
export const figures = [
  { id: '56-group-policy-preferences-01', relabel: { '優先設定の対象外': '基本設定の値' }, title: 'ポリシー・基本設定・MDM の書き込み先と解除後の差', message: 'GPO から外れたとき、ポリシーは値が消え、基本設定は既定で値が残る',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'gp', title: 'GPO の Policies', icon: 'file-text', nodes: [
        { id: 'pa', title: 'Policies のキーへ書く', detail: '利用者は変更できない' },
        { id: 'pb', title: '外れると値が消える', detail: 'OSの既定の動作へ戻る' }] },
      { id: 'gg', title: 'GPO の基本設定（GPP）と\n併用時の競合の整理', icon: 'sliders-horizontal', nodes: [
        { id: 'ga', title: '通常のレジストリへ', detail: '利用者も変更できる' },
        { id: 'gb', title: '外れても既定で残る', detail: 'タトゥーイングと呼ぶ' },
        { id: 'clash', title: '併用時の競合', detail: '同じ設定を両方で\n構成すると、勝つ側は\n保証されない', tone: 'warn' },
        { id: 'clean', title: '推奨される整理', detail: '領域ごとに管理する側を\n1つに決める\nIntuneへ移した設定は\nGPOから外す', tone: 'ok' }] },
      { id: 'gm', title: 'Intune（MDM）', icon: 'cloud', nodes: [
        { id: 'ma', title: 'Policy CSP などで構成', detail: 'GPOとは別の経路で届く' },
        { id: 'mb', title: 'MDMWinsOverGP', detail: '効くのは Policy CSP の\n項目だけ' }] }
    ], links: [{ from: 'pa', to: 'pb', label: 'GPOから外れる' }, { from: 'ga', to: 'gb', label: 'GPOから外れる' }, { from: 'ma', to: 'mb', label: '優先させる' },
      { from: 'pb', to: 'clash', label: 'GPOの設定' }, { from: 'gb', to: 'clash', label: '基本設定の値' }, { from: 'mb', to: 'clash', label: 'MDMの設定' }, { from: 'clash', to: 'clean', label: '重複を解消' }] }] },

  { id: '56-group-policy-preferences-07', title: 'GPP の SYSVOL 保存から CSE 処理・項目適用・ログ記録までの全体像', message: '設定は AD と SYSVOL に保存され、クライアントが取得して CSE で適用し、ログに記録する',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'dc', title: 'AD DS と SYSVOL（配布側）', icon: 'database', nodes: [
        { id: 'gpc', title: 'AD：groupPolicyContainer', detail: 'gPC*ExtensionNamesに\n[{CSE GUID}{Tool GUID}]\nを拡張ごとに記録' },
        { id: 'xml', title: 'SYSVOL：Preferences XML', detail: 'Preferences\\Registry\\\nRegistry.xml など\nFilters・removePolicy' }] },
      { id: 'cli', title: 'クライアント端末', icon: 'monitor', nodes: [
        { id: 'gpsvc', title: 'Group Policy\nサービス', detail: 'CSE GUIDを特定し、\nSMBでXMLを取得して\n各CSEを呼ぶ' },
        { id: 'cse', title: 'GPP クライアント側\n拡張（21種）', detail: 'ターゲット条件と\n共通オプションを評価\nCreate・Update・\nReplace・Delete' }] },
      { id: 'out', title: '適用先と診断ログ', icon: 'file-search', nodes: [
        { id: 'res', title: '端末の通常構成領域', detail: '任意のレジストリ・\nドライブ・ファイル・\n環境変数・サービスなど' },
        { id: 'log', title: 'イベントログ・トレース', detail: 'GroupPolicy/Operational\n（4016・5016）\nApplication（4098）\nTraceログ' }] }
    ], links: [{ from: 'gpc', to: 'gpsvc', label: 'GUID参照' }, { from: 'xml', to: 'gpsvc', label: 'SMB取得' }, { from: 'gpsvc', to: 'cse', label: '呼出し' }, { from: 'cse', to: 'res', label: '適用・削除' }, { from: 'cse', to: 'log', label: '記録' }] }],
    footer: '保存は2か所に分かれる：AD は使う拡張（CSE GUID）、SYSVOL は設定本体（XML）', footerStrong: true },

  { id: '56-group-policy-preferences-02', title: 'GPO のリンクを外した後に残る値と消える値', message: 'リンクを外すと、ポリシーのキーは消え、基本設定の SiteCode は OSA のまま残る',
    blocks: [{ type: 'compare', panels: [
      { title: 'ポリシー（管理用テンプレートと同じ形）', flow: [
        { title: 'Registry.pol', detail: '168バイトのバイナリ\nポリシーの設定を持つ', icon: 'file-text', label: '適用' },
        { title: '適用中のレジストリ', detail: 'HKLM\\SOFTWARE\\Policies\\\nMicrosoft\\Windows\\CloudContent\nDisableSoftLanding = 1', label: 'リンク解除' },
        { title: 'キーごと消える', detail: 'ポリシーのエンジンが\n自分の書いた設定として\n消すため', tone: 'ok' }] },
      { title: '基本設定（GPP）', flow: [
        { title: 'Registry.xml', detail: '496バイトのXML\naction="U"（Update）', icon: 'file-code', label: '適用' },
        { title: '適用中のレジストリ', detail: 'HKLM\\SOFTWARE\\Example\\Branch\nSiteCode = OSA（文字列）', label: 'リンク解除' },
        { title: '値が残る', detail: 'SiteCodeはOSAのまま\n削除の指定がないため', tone: 'warn' }] }
    ] }],
    footer: 'リンクを外しただけでは、基本設定で配った設定は端末から消えない\n消すには、リンク解除前に Delete か「適用されなくなったときに項目を削除する」を端末へ適用させる（2.2節）', footerStrong: true },

  { id: '56-group-policy-preferences-03', title: '基本設定の4つのアクションと撤去のオプション', message: 'Remove this item を選ぶと、アクションは Replace に変わる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'ga', title: '［General］タブのアクション', icon: 'list', nodes: [
        { id: 'act1', title: 'Create（作成）', detail: '対象がまだないときだけ作る\nすでにあれば変えない' },
        { id: 'act2', title: 'Update（更新）', detail: 'なければ作り、あれば指定した\nプロパティだけ書き換える\n対象を消して作り直すことはしない' },
        { id: 'act3', title: 'Replace（置換）', detail: '対象をいったん削除してから作り直す\n更新のたびに削除と作成を繰り返す\n止めるにはApply once and do not reapply' },
        { id: 'act4', title: 'Delete（削除）', detail: '一致する対象を削除する' }] },
      { id: 'gc', title: '［Common］タブのオプション', icon: 'settings', nodes: [
        { id: 'opt', title: 'Remove this item when\nit is no longer applied', detail: 'GPOが外れたり、ターゲット設定で\n対象外になったりしたとき\nその項目が適用した設定を削除する\n選ぶとアクションがReplaceに変わる\nDeleteのアクションでは選べない' }] }
    ], links: [{ from: 'opt', to: 'act3', label: 'Replaceに変わる' }] }] },

  { id: '56-group-policy-preferences-04', title: 'WMI フィルターとアイテム レベルのターゲット設定', message: 'WMI フィルターは GPO 全体を、ターゲット設定は項目ごとに適用の可否を決める',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gw', title: 'WMI フィルター：\nGPO 全体を適用するかどうか', icon: 'filter', nodes: [
        { id: 'wgpo', title: 'GPO', detail: 'ドライブの割り当て\nレジストリの項目' },
        { id: 'wq', title: 'WMI の条件を\n満たすか？', icon: 'circle-help' },
        { id: 'wok', title: 'GPO の項目を\nすべて適用', detail: '条件を満たさなければ\nGPO全体を適用しない', tone: 'ok' }] },
      { id: 'gi', title: 'アイテム レベルのターゲット設定：\n項目ごとに条件を付ける', icon: 'target', nodes: [
        { id: 'cond1', title: '条件（AND）', detail: '営業部のグループに属し\nIPアドレスが大阪の\n拠点の範囲にある' },
        { id: 'item1', title: 'ドライブの\n割り当て' },
        { id: 'cond2', title: '条件（AND）', detail: 'OSがWindows 11で\nノートPCである' },
        { id: 'item2', title: 'レジストリの\n項目' }] }
    ], links: [{ from: 'wgpo', to: 'wq', label: '評価' }, { from: 'wq', to: 'wok', label: 'はい' }, { from: 'cond1', to: 'item1', label: '適用' }, { from: 'cond2', to: 'item2', label: '適用' }] }],
    footer: '条件の評価はクライアントがポリシーを処理するときに行われる\nネットワークを使う条件を多数並べると、サインインが遅くなるおそれがある', footerStrong: true },

  { id: '56-group-policy-preferences-08', title: 'アイテム レベルのターゲット評価と共通オプションの処理分岐', message: 'CSE は項目ごとに条件を評価し、対象外なら削除、対象内ならアクションを実行する',
    blocks: [{ type: 'topology',     gap: 100, groups: [
      { id: 'c1', title: '対象の判定', icon: 'target', nodes: [
        { id: 'd1', title: 'ターゲット条件を\n満たすか？' },
        { id: 'd2', title: 'Remove\nオプションが\n有効か？' }] },
      { id: 'c2', title: '処理の分岐', icon: 'split', nodes: [
        { id: 'd3', title: 'Apply once\n初回適用\n済みか？' },
        { id: 'skip', title: '項目をスキップ', detail: '既存の設定は変えず\n次の項目へ進む\n（FilterRunOnceの\n適用済みも同じ）' },
        { id: 'rem', title: '適用済み設定を削除', detail: 'removePolicyで撤去\nActionはReplace固定', tone: 'warn' }] },
      { id: 'c3', title: '実行と結果', icon: 'play', nodes: [
        { id: 'exec', title: 'アクションを実行', detail: 'Create・Update・\nReplace・Delete\n（userContextは\nユーザー権限）' },
        { id: 'err', title: 'エラーで中断する\n設定が有効か？' }] },
      { id: 'c4', title: '後続の処理', icon: 'list-end', nodes: [
        { id: 'stop', title: '同一拡張の後続を\n中断', detail: 'イベント4098を記録\n他GPO・他拡張は継続', tone: 'ng' },
        { id: 'next', title: '次の項目へ', detail: '既定では\nエラーでも続行', tone: 'ok' }] }
    ], links: [{ from: 'd1', to: 'd3', label: 'はい' }, { from: 'd1', to: 'd2', label: 'いいえ' }, { from: 'd3', to: 'exec', label: 'いいえ' }, { from: 'd3', to: 'skip', label: 'はい' },
      { from: 'd2', to: 'skip', label: 'いいえ' }, { from: 'd2', to: 'rem', label: 'はい' }, { from: 'exec', to: 'err', label: '結果判定' }, { from: 'err', to: 'stop', label: 'はい' }, { from: 'err', to: 'next', label: 'いいえ' }] }] },

  { id: '56-group-policy-preferences-05', title: 'GPO と Intune で同じ設定を構成したときの優先', message: 'MDMWinsOverGP が 1 の Policy CSP のポリシーだけ、MDM の値が使われる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ga', title: 'GPO と Intune（MDM）の両方で\n同じ設定を構成した', icon: 'git-compare', nodes: [
        { id: 'd1', title: 'Policy CSP の\nポリシーか？', icon: 'circle-help' }] },
      { id: 'gb', title: '判定と競合', icon: 'scale', nodes: [
        { id: 'd2', title: 'MDMWinsOverGP が\n1か？', icon: 'circle-help' },
        { id: 'ng', title: '競合：どちらが勝つかは\n保証されない', detail: '対象外：Defender CSP など\nほかの CSP', tone: 'warn' }] },
      { id: 'gr', title: '結果', icon: 'flag', nodes: [
        { id: 'ok', title: 'MDM の値を使う', detail: 'グループ ポリシーの\nサービスがGPOの設定を\n止める。0にするか\nポリシーを削除すると戻る', tone: 'ok' }] }
    ], links: [{ from: 'd1', to: 'd2', label: 'はい' }, { from: 'd2', to: 'ok', label: 'はい' }, { from: 'd1', to: 'ng', label: 'いいえ' }, { from: 'd2', to: 'ng', label: 'いいえ' }] }],
    footer: 'Windows 10 1803以降が対象：既定は0\nMDM の診断レポートで止めた GPO の設定を確かめる' },
  { id: '56-group-policy-preferences-06', title: 'cpassword が SYSVOL の XML から読まれる経路', message: '公開された鍵で復号できるため、ドメインのアカウント 1つで XML のパスワードを得られた',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'ga', title: '管理者と攻撃者', icon: 'users', nodes: [
        { id: 'adm', title: '管理者', detail: 'GPPの項目に\nパスワードを入れた\n（MS14-025より前）' },
        { id: 'atk', title: '攻撃者', detail: 'ドメインのアカウントを\n1つ得る', tone: 'ng' },
        { id: 'dec', title: '公開された鍵で復号', detail: 'cpasswordの値を\nXMLから取り出す', tone: 'ng' },
        { id: 'pw', title: 'ローカルの管理者や\nサービスのパスワード', tone: 'ng' }] },
      { id: 'sys', title: 'SYSVOL の Policies：\nドメインのユーザーが読める', icon: 'folder', nodes: [
        { id: 'xml', title: 'GPP の XML', detail: 'cpassword="…"\n（AESで暗号化）\n鍵はMS-GPPREFで\n公開されている' }] },
      { id: 'gm', title: 'MS14-025\n（2014年5月13日）の後', icon: 'shield-check', nodes: [
        { id: 'm1', title: '入力欄が灰色に', detail: '新しいGPPの項目に\nパスワードを入れられない' },
        { id: 'm2', title: '古い GPO は残る', detail: 'SYSVOLのXMLを\nスクリプトで検索する' },
        { id: 'm3', title: '残っていたら', detail: '読まれたものとして\nパスワードを変える' }] }
    ], links: [{ from: 'adm', to: 'xml', label: '保存', n: 1 }, { from: 'xml', to: 'atk', label: '読む', n: 2 }, { from: 'atk', to: 'dec', label: '復号', n: 3 }, { from: 'dec', to: 'pw', label: '得る', n: 4 }, { from: 'm1', to: 'm2' }, { from: 'm2', to: 'm3' }] }] }
];
