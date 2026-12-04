// 第73章 ハイブリッド ID と Entra Connect の図（svgfig の型による定義）。中身は diagrams/src/73-hybrid-identity-entra-connect.mjs と同じ。
export const figures = [
  { id: '73-hybrid-identity-entra-connect-04', title: 'AD DS と Entra ID をつなぐ3つの経路', message: 'AD DS と Entra ID は別のディレクトリで、同期、クラウドへのサインイン、Kerberos 認証の3経路でつながる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'onp', title: 'オンプレミス', icon: 'building-2', nodes: [
        { id: 'sync', title: '同期のサーバー', detail: 'Microsoft Entra Connect Sync\nまたはCloud Syncのエージェント', icon: 'refresh-cw' },
        { id: 'dc', title: 'DC', detail: 'AD DS', icon: 'server' }] },
      { id: 'cld', title: 'クラウド', icon: 'cloud', nodes: [{ id: 'entra', title: 'Microsoft\nEntra ID', icon: 'cloud' }] },
      { id: 'dev', title: 'Windows 端末', icon: 'monitor', nodes: [
        { id: 'prt', title: 'クラウドへのサインイン', detail: 'パスワードの検証方式と\nシングル サインオン', icon: 'log-in' },
        { id: 'tgt', title: 'オンプレミスのリソース', detail: 'KerberosのTGTで認証して\nファイル共有などを開く', icon: 'folder-open' }] }
    ], links: [
      { from: 'dc', to: 'sync', label: '変更を読む', n: '1' }, { from: 'sync', to: 'entra', label: '書き込み', n: '1' },
      { from: 'prt', to: 'entra', label: 'サインイン', n: '2', bi: true }, { from: 'tgt', to: 'dc', label: 'TGTの交換', n: '3', bi: true }, { from: 'prt', to: 'tgt', label: '部分TGT' }] }],
    footer: '番号の1は同期、2はクラウドへのサインイン、3はオンプレミスのリソースへの Kerberos 認証。Windows 端末は2と3の両方を使う' },

  { id: '73-hybrid-identity-entra-connect-01', title: '同期のサーバーを通るオブジェクトの同期とパスワード ハッシュ同期', message: 'AD の変更は同期のサーバーを通って Entra ID へ届き、パスワード ハッシュは別の経路で送られる',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'dcg', title: 'オンプレミスの DC', icon: 'server', nodes: [
        { id: 'obj', title: 'AD の\nオブジェクト', icon: 'user' },
        { id: 'hash', title: 'パスワードの\nハッシュ', icon: 'key-round' }] },
      { id: 'sync', title: '同期のサーバー：\nMicrosoft Entra Connect Sync', icon: 'refresh-cw', nodes: [
        { id: 'adcs', title: 'AD の\nコネクタ空間', detail: '取り込んだ写し', icon: 'database' },
        { id: 'mv', title: 'メタバース', detail: '結合・変換', icon: 'database' },
        { id: 'ecs', title: 'Entra の\nコネクタ空間', detail: '送る前の変更', icon: 'database' },
        { id: 'phs', title: 'PHS のエージェント', detail: '約2分ごとに読み出し\n変換してから送る', icon: 'cog' }] },
      { id: 'ent', title: 'Microsoft\nEntra ID', icon: 'cloud', nodes: [
        { id: 'eobj', title: '同期された\nオブジェクト', icon: 'user' },
        { id: 'ehash', title: '変換した\nハッシュ', icon: 'key-round' }] }
    ], links: [
      { from: 'obj', to: 'adcs', label: 'Import', n: '1' }, { from: 'adcs', to: 'mv', n: '2' }, { from: 'mv', to: 'ecs' }, { from: 'ecs', to: 'eobj', label: 'Export', n: '3' },
      { from: 'hash', to: 'phs', label: '複製', tone: 'warn' }, { from: 'phs', to: 'ehash', label: 'TLS', tone: 'warn' }] }],
    footer: '同期用のアカウントが複製の権利を持つため、同期のサーバーも DC と同じ Tier 0 として守る', footerStrong: true },

  { id: '73-hybrid-identity-entra-connect-05', title: '同期サイクルの Import・Synchronization・Export', message: 'Import で AD と Entra ID の変更を取り込み、Synchronization で送る変更を決め、Export で相手へ送る',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'lad', title: 'AD DS', icon: 'server', nodes: [
        { id: 'ad0', title: 'AD の変更', detail: '前回からの差分を\nDirSyncで読み出せる', icon: 'file-diff' },
        { id: 'ad2', title: 'AD への書き戻し', detail: '有効にした機能だけが\nADの一部の属性へ書く', icon: 'pencil' }] },
      { id: 'lsv', title: '同期のサーバー', icon: 'refresh-cw', nodes: [
        { id: 'sv0', title: 'Import', detail: '各コネクタ空間へ取り込む\n相手へはまだ書かない', icon: 'download' },
        { id: 'sv1', title: 'Synchronization', detail: '結合・投影と属性の変換\nPending Exportsを計算', icon: 'git-merge' },
        { id: 'sv2', title: 'Export', detail: 'Pending Exportsを\n相手へ送る', icon: 'upload' }] },
      { id: 'len', title: 'Microsoft Entra ID', icon: 'cloud', nodes: [
        { id: 'en0', title: 'Entra ID の変更', detail: '同じ段階で\nこちらも読み取る', icon: 'file-diff' },
        { id: 'en2', title: 'Entra ID への反映', detail: '書き出した内容は\n次のImportで読み直す', icon: 'cloud-upload' }] }
    ], links: [
      { from: 'ad0', to: 'sv0', label: 'Import', n: '1' }, { from: 'en0', to: 'sv0', label: 'Import', n: '1' }, { from: 'sv0', to: 'sv1', n: '2' }, { from: 'sv1', to: 'sv2' },
      { from: 'sv2', to: 'ad2', label: 'Export', n: '3', dash: true }, { from: 'sv2', to: 'en2', label: 'Export', n: '3' }, { from: 'en2', to: 'en0', label: '読み直す', dash: true }] }],
    footer: '破線は、書き戻しを有効にした場合だけ AD へ書く経路（AD への書き戻し）と、次の Import で読み直す経路' },

  { id: '73-hybrid-identity-entra-connect-06', title: '同期エンジンの置き場所の違い', message: 'Connect Sync はエンジンをオンプレミスの1台に、Cloud Sync はクラウドに持つ',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'oL', title: 'Connect Sync：\nオンプレミス', icon: 'building-2', nodes: [
        { id: 'adL', title: 'AD DS', icon: 'server' },
        { id: 'svL', title: '同期のサーバー', detail: '同期エンジンと\nデータベースを持つ\n1台だけが動く\n止まると同期も止まる', icon: 'cog', tone: 'warn' }] },
      { id: 'cL', title: 'Connect Sync：\nクラウド', icon: 'cloud', nodes: [
        { id: 'rL', title: '書き込み先', detail: 'ユーザーなどの\nオブジェクトが届く', icon: 'users' }] },
      { id: 'oR', title: 'Cloud Sync：\nオンプレミス', icon: 'building-2', nodes: [
        { id: 'adR', title: 'AD DS', icon: 'server' },
        { id: 'agR', title: 'プロビジョニング\nエージェント', detail: 'gMSAで動く\n複数台を同時に動かせる\n1台が止まっても続く\n3台を推奨\n（Microsoft）', icon: 'plug' }] },
      { id: 'cR', title: 'Cloud Sync：\nクラウド', icon: 'cloud', nodes: [
        { id: 'engR', title: '同期エンジン', detail: '同期の処理と構成を\nクラウドに持つ', icon: 'cog', tone: 'warn' }] }
    ], links: [{ from: 'adL', to: 'svL' }, { from: 'svL', to: 'rL' }, { from: 'adR', to: 'agR' }, { from: 'agR', to: 'engR', bi: true }] }],
    footer: 'Entra Connect Sync：エンジンはオンプレミス。Entra Cloud Sync：エンジンはクラウド。歯車の印が同期エンジンのある場所を示す' },

  { id: '73-hybrid-identity-entra-connect-07', title: 'ユーザーを別のフォレストへ移したときの sourceAnchor', message: 'mS-DS-ConsistencyGuid へ元の値を写せば、移しても sourceAnchor は変わらず、クラウドとの対応を保てる',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'ra', title: 'sourceAnchor に objectGUID を使う\n（以前の方式）', icon: 'fingerprint-pattern', nodes: [
        { id: 'ra1', title: '移す前', detail: 'objectGUID：A\nsourceAnchor：A' },
        { id: 'ra2', title: '別のフォレストへ移す', detail: '移した先に新しい\nオブジェクトができ、\nobjectGUIDがBになる' },
        { id: 'ra3', title: 'Entra ID での結果', detail: 'sourceAnchorがBに変わり、\nEntra IDは別の人として\n扱う', tone: 'ng' }] },
      { id: 'rb', title: 'sourceAnchor に\nmS-DS-ConsistencyGuid を使う', icon: 'fingerprint-pattern', nodes: [
        { id: 'rb1', title: '移す前', detail: 'mS-DS-ConsistencyGuid：A\nsourceAnchor：A' },
        { id: 'rb2', title: '別のフォレストへ移す', detail: '移行のときに元の値Aを\n新しいオブジェクトの\nmS-DS-ConsistencyGuidへ写す' },
        { id: 'rb3', title: 'Entra ID での結果', detail: 'sourceAnchorはAのまま、\nクラウドのユーザーとの\n対応を保てる', tone: 'ok' }] }
    ], links: [{ from: 'ra1', to: 'ra2' }, { from: 'ra2', to: 'ra3' }, { from: 'rb1', to: 'rb2' }, { from: 'rb2', to: 'rb3' }] }] },

  { id: '73-hybrid-identity-entra-connect-10', title: 'クラウドへ送るパスワード ハッシュの作り方', message: 'DC から受け取った MD4 ハッシュを PBKDF2 で作り直して TLS で送り、保存されるのはさらにハッシュした値',
    blocks: [{ type: 'lanes', lanes: [{ id: 'jd', title: 'DC', icon: 'server' }, { id: 'ja', title: 'PHS のエージェント', icon: 'cog' }, { id: 'je', title: 'Microsoft Entra ID', icon: 'cloud' }],
      steps: [
        { id: 'a0', lane: 'ja', row: 0, title: 'ハッシュを要求', detail: '約2分ごとに\nMS-DRSRで要求する' },
        { id: 'd0', lane: 'jd', row: 0, title: 'ハッシュを返す', detail: 'unicodePwdを暗号化して返す\n要求する側には\n複製の拡張権利が要る' },
        { id: 'a1', lane: 'ja', row: 1, title: 'ハッシュを作り直す', detail: 'MD4ハッシュに戻す\n16進の文字列にして\nUTF-16の64バイトにする\nソルト10バイトを加える\nPBKDF2（HMAC-SHA256を\n1,000回）で32バイトにする' },
        { id: 'e1', lane: 'je', row: 1, title: '保存される値', detail: 'MD4ハッシュを\nさらにハッシュした値', tone: 'ok' }],
      links: [{ from: 'a0', to: 'd0', label: '要求', n: '1', dy: -14 }, { from: 'd0', to: 'a0', label: '暗号化', n: '2', dy: 14 }, { from: 'a0', to: 'a1', n: '3' }, { from: 'a1', to: 'e1', label: 'TLS', n: '4' }] }] },

  { id: '73-hybrid-identity-entra-connect-11', title: 'Seamless SSO で Kerberos のチケットを使う流れ', message: 'ブラウザーが DC から AZUREADSSOACC$宛のチケットを取って送り、Entra ID が復号して利用者を識別する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'kd', title: 'DC', icon: 'server' }, { id: 'kb', title: 'ブラウザー（社内の PC）', icon: 'monitor' }, { id: 'ke', title: 'Microsoft Entra ID', icon: 'cloud' }],
      steps: [
        { id: 'b0', lane: 'kb', row: 0, title: 'サインインを始める', detail: 'Entra IDのサインインの\nページを開く' },
        { id: 'e0', lane: 'ke', row: 0, title: 'チケットを求める', detail: 'ブラウザーに\nKerberosのチケットを求める' },
        { id: 'b1', lane: 'kb', row: 1, title: 'チケットを取得する', detail: 'DCにサービス チケットを\n要求する' },
        { id: 'd1', lane: 'kd', row: 1, title: 'チケットを発行する', detail: 'AZUREADSSOACC$宛の\nサービス チケット' },
        { id: 'b2', lane: 'kb', row: 2, title: 'チケットを送る', detail: '取得したチケットを\nEntra IDへ渡す' },
        { id: 'e2', lane: 'ke', row: 2, title: '利用者を識別する', detail: '共有した鍵でチケットを\n復号して識別する', tone: 'ok' }],
      links: [{ from: 'b0', to: 'e0', label: 'アクセス', n: '1', dy: -14 }, { from: 'e0', to: 'b0', label: '要求', n: '2', dy: 14 }, { from: 'b0', to: 'b1' }, { from: 'b1', to: 'd1', label: '要求', n: '3', dy: -14 }, { from: 'd1', to: 'b1', label: '発行', n: '4', dy: 14 }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'e2', label: 'チケット', n: '5' }] }],
    footer: 'うまくいかなければ、通常のパスワードの入力に戻る' },

  { id: '73-hybrid-identity-entra-connect-12', title: 'Set-AzureADKerberosServer が作るオブジェクト', message: 'AD に AzureADKerberos と krbtgt_AzureAD が作られ、後者の鍵は Entra ID にも公開される',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gadm', title: '実行する操作', icon: 'terminal', nodes: [
        { id: 'adm', title: 'ドメインごとに\nSet-AzureADKerberos\nServer を実行する', detail: 'ドメインのDomain Admins、\nフォレストのEnterprise Admins\nのアカウントと、Entra IDの\nHybrid Identity Administrator\nのロールが要る', icon: 'terminal' }] },
      { id: 'mad', title: 'AD DS', icon: 'server', nodes: [
        { id: 'azk', title: 'AzureADKerberos', detail: 'OU=Domain Controllers\nコンピューター オブジェクト\nRODCのように見えるが\nサーバーとは結び付かない', icon: 'server' },
        { id: 'krb', title: 'krbtgt_AzureAD', detail: 'CN=Users\n無効のユーザー アカウント\nTGTの暗号化の鍵を持つ', icon: 'user-x' }] },
      { id: 'men', title: 'Microsoft Entra ID', icon: 'cloud', nodes: [
        { id: 'key', title: 'krbtgt_AzureAD の鍵', detail: '鍵がEntra IDにも\n安全に公開される\n部分TGTの発行に使う', icon: 'key-round' }] }
    ], links: [{ from: 'adm', to: 'azk', label: '作成' }, { from: 'adm', to: 'krb', label: '作成' }, { from: 'krb', to: 'key', label: '鍵を公開' }] }] },

  { id: '73-hybrid-identity-entra-connect-02', title: 'Cloud Kerberos Trust で部分 TGT を交換する流れ', message: 'Entra ID が部分 TGT を発行し、書き込み可能な DC が完全な TGT に交換して、ファイル サーバーへ接続する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'win', title: 'Windows 端末', icon: 'monitor' }, { id: 'ent', title: 'Microsoft Entra ID', icon: 'cloud' }, { id: 'ad', title: 'オンプレミスの AD DS', icon: 'server' }, { id: 'fs', title: 'ファイル サーバー', icon: 'hard-drive' }],
      steps: [
        { id: 'c1', lane: 'win', row: 0, title: '鍵でサインイン', detail: 'WHfBやFIDO2の鍵で\nEntra IDに認証する' },
        { id: 'ent1', lane: 'ent', row: 0, title: 'Entra ID', detail: 'krbtgt_AzureADの鍵で\n部分TGTを発行する\n（利用者のSIDだけ\nを持つ）' },
        { id: 'azk', lane: 'ad', row: 0, title: 'AzureADKerberos', detail: 'RODCのように見える\n特権アカウントを\n既定で拒否' },
        { id: 'c2', lane: 'win', row: 1, title: '部分 TGT を交換', detail: 'DCに部分TGTを渡し\n完全なTGTを受け取る' },
        { id: 'dc', lane: 'ad', row: 1, title: '書き込み可能な DC', detail: 'PRPで交換を判定し\nPAC付きのTGTを返す' },
        { id: 'c3', lane: 'win', row: 2, title: '共有を開く', detail: 'cifs/srv01の\nサービス チケットを提示' },
        { id: 'fsn', lane: 'fs', row: 2, title: 'ファイル サーバー', detail: '通常のKerberos認証', tone: 'ok' }],
      links: [{ from: 'c1', to: 'ent1', label: '鍵で認証', n: '1', dy: -14 }, { from: 'ent1', to: 'c1', label: 'PRTと部分TGT', n: '2', dy: 14 }, { from: 'ent1', to: 'azk', label: '鍵を共有', dash: true }, { from: 'c2', to: 'dc', label: '部分TGT', n: '3', dy: -14 }, { from: 'dc', to: 'c2', label: '完全なTGT', n: '4', dy: 14 }, { from: 'c3', to: 'fsn', label: 'サービス チケット', n: '5' }] }],
    footer: '破線は、Entra ID と AzureADKerberos が鍵を共有していることを示す' },

  { id: '73-hybrid-identity-entra-connect-13', title: 'DC が部分 TGT を完全な TGT に交換する条件', message: '許可の一覧にあり、拒否の一覧にないときだけ、DC は部分 TGT を完全な TGT に交換する',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gin', title: '判定の入力', icon: 'inbox', nodes: [
        { id: 'prp', title: 'AzureADKerberos の PRP', detail: '許可の一覧：\nmsDS-RevealOnDemandGroup\n拒否の一覧：\nmsDS-NeverRevealGroup', icon: 'shield-check' },
        { id: 'st', title: '部分 TGT', detail: 'クライアントがDCへ渡す', icon: 'ticket' }] },
      { id: 'gd', title: 'DC の判定', icon: 'circle-help', nodes: [
        { id: 'dec', title: '許可の一覧にあり、\n拒否の一覧にない？', icon: 'circle-help' }] },
      { id: 'gr', title: '結果', icon: 'git-branch', nodes: [
        { id: 'ok', title: '完全な TGT を返す', detail: 'SIDとすべてのグループの\n所属を含むPACと\nセッションの鍵を持つ', tone: 'ok' },
        { id: 'ng', title: '交換を拒否する', detail: '完全なTGTは発行しない', tone: 'ng' }] }
    ], links: [{ from: 'prp', to: 'dec', label: '判定に使う', dash: true }, { from: 'st', to: 'dec', n: '1' }, { from: 'dec', to: 'ok', label: 'はい' }, { from: 'dec', to: 'ng', label: 'いいえ' }] }],
    footer: '既定の拒否の一覧は、組み込みの特権グループ。独自の Tier 0・Tier 1 の管理グループは入らない。\n許可の一覧の対象なら、拒否の一覧（msDS-NeverRevealGroup）へ加えておく', footerStrong: true },

  { id: '73-hybrid-identity-entra-connect-08', title: '同期のサーバーから DC の秘密に届く経路', message: '下位の Tier から同期のサーバーに届くと、複製の権利を通じて全アカウントの NT ハッシュを読まれるおそれがある',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gl', title: '下位の Tier', icon: 'user-round', nodes: [{ id: 'low', title: '下位の Tier の管理者と\nエージェント', icon: 'user-round', tone: 'ng' }] },
      { id: 't0', title: 'Tier 0 の境界：DC と同じ扱いで守る', icon: 'shield', nodes: [
        { id: 'sv', title: '同期のサーバー', detail: 'MSOL_の資格情報を\nDPAPIで保護した鍵で\n暗号化してDBに保存', icon: 'refresh-cw' },
        { id: 'acc', title: 'コネクタ アカウント', detail: 'ドメインNCの先頭で\n複製の拡張権利を2つ持つ\n（DCSyncと同じ権利）', icon: 'user-cog' },
        { id: 'dc', title: 'DC', detail: 'AD DS', icon: 'server' },
        { id: 'res', title: '全アカウントの NT ハッシュ', detail: 'krbtgtと\nDomain Adminsを含む', icon: 'key-round', tone: 'ng' },
        { id: 'n0', title: 'この境界に入れるサーバー', detail: '同期のサーバー（待機系も）、\nCloud Syncのプロビジョニング エージェントのサーバー', icon: 'shield-check', tone: 'ok' }] }
    ], links: [{ from: 'low', to: 'sv', label: '管理の経路', n: '1' }, { from: 'sv', to: 'acc', label: '取り出す', n: '2' }, { from: 'acc', to: 'dc', label: '複製を要求', n: '3' }, { from: 'dc', to: 'res', label: 'NTハッシュ', n: '4' }] }] },

  { id: '73-hybrid-identity-entra-connect-03', title: '本番のサーバーとステージング モードのサーバー', message: 'どちらも Import と Synchronization を動かすが、Export するのは本番のサーバーだけ',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'bp', title: '本番のサーバー', icon: 'server', nodes: [
        { id: 'bpi', title: 'Import', detail: '接続先から\n変更を取り込む', icon: 'download' },
        { id: 'bps', title: 'Synchronization', detail: '同期規則に従って\n処理する', icon: 'git-merge' },
        { id: 'bpx', title: 'Export', detail: '変更をEntra IDへ\n書き出す', icon: 'upload' }] },
      { id: 'ent', title: 'Microsoft\nEntra ID', icon: 'cloud', nodes: [
        { id: 'e1', title: '変更が届く', icon: 'circle-check', tone: 'ok' },
        { id: 'e2', title: '何も届かない', icon: 'circle-x', tone: 'ng' }] },
      { id: 'bs', title: 'ステージング モードのサーバー', icon: 'server-cog', nodes: [
        { id: 'bsi', title: 'Import', detail: '接続先から\n変更を取り込む', icon: 'download' },
        { id: 'bss', title: 'Synchronization', detail: '同期規則に従って\n処理する', icon: 'git-merge' },
        { id: 'bsx', title: 'Pending Exports', detail: '変更はここに残る\nPHSとパスワードの\n書き戻しもしない', icon: 'clock' }] }
    ], links: [{ from: 'bpi', to: 'bps' }, { from: 'bps', to: 'bpx' }, { from: 'bsi', to: 'bss' }, { from: 'bss', to: 'bsx' }, { from: 'bpx', to: 'e1', label: '書き出し' }, { from: 'bsx', to: 'e2', label: '送らない', dash: true, tone: 'ng' }] }],
    footer: '同期規則の変更は2台の間で自動では写らない。待機系からの手動 Export は、本番へ切り替えるときだけ実行する', footerStrong: true },

  { id: '73-hybrid-identity-entra-connect-14', title: 'OnPremTgt の値で切り分ける', message: 'OnPremTgt が NO なら Entra ID の側を、YES なのに AD のリソースへ入れないなら DC との交換の段階を調べる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gc', title: 'クライアントで確認', icon: 'terminal', nodes: [
        { id: 'st', title: 'クライアントで確認', detail: 'dsregcmd /status\nSSO Stateの欄を読む', icon: 'terminal' },
        { id: 'f1', title: 'AzureAdPrt', detail: 'YESならPRTがある' },
        { id: 'f2', title: 'OnPremTgt', detail: 'YESならADのリソースのための\n部分TGTを受け取っている' },
        { id: 'f3', title: 'CloudTgt', detail: 'クラウドのリソースのための\nクラウドTGTを表す' }] },
      { id: 'gq', title: '判定', icon: 'circle-help', nodes: [{ id: 'q', title: 'OnPremTgt は\nYES か？', icon: 'circle-help' }] },
      { id: 'gr', title: '次に調べるもの', icon: 'search', nodes: [
        { id: 'no', title: 'Entra ID の側を疑う', detail: 'AzureADKerberosの公開\n端末ポリシーと属性の同期\nサインインの方法', tone: 'ng' },
        { id: 'yes', title: 'DC との交換を疑う', detail: 'DCに届くか（DCロケーター、88番ポート）\n更新を適用したDCがあるか\nPRPで拒否されていないか\nKeyVersionとCloudKeyVersionが同じか', tone: 'warn' },
        { id: 'chk', title: 'klist で確かめる', detail: 'ADのドメインのTGT\n（krbtgt/<ドメイン名>）が\n出なければ交換で止まっている' }] }
    ], links: [{ from: 'f2', to: 'q', dash: true }, { from: 'st', to: 'q' }, { from: 'q', to: 'no', label: 'NO' }, { from: 'q', to: 'yes', label: 'YES' }, { from: 'yes', to: 'chk' }] }] }
];
