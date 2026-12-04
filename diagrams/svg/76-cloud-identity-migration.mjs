// 第76章 クラウド ID への移行の図（svgfig の型による定義）。中身は diagrams/src/76-cloud-identity-migration.mjs と同じ。
export const figures = [
  { id: '76-cloud-identity-migration-01', title: '依存を一覧にし、収束させ、退役させる流れ', message: '記録を一覧の行にし、行ごとに移行の手段を決めて移行の確認段階を通し、残りがゼロになってから DC とドメインを外す',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'ga', title: '一覧', icon: 'book-open', nodes: [
        { id: 'a1', title: '記録を集める', detail: 'DCとサーバーのイベント\nDefender for Identity', icon: 'database' },
        { id: 'a2', title: '一覧の行にする', detail: '送り元・宛先・理由\n件数・最後に見た時刻', icon: 'table' }] },
      { id: 'gb', title: '収束', icon: 'git-merge', nodes: [
        { id: 'b2', title: '移行の手段を決める', detail: 'Entra ID、Intune\n互換の環境、置き換え', icon: 'route' },
        { id: 'b1', title: '移行の確認段階を通す', detail: '変えること・ゼロの指標\n戻し方', icon: 'door-open' }] },
      { id: 'gc', title: '退役', icon: 'power', nodes: [
        { id: 'c1', title: 'ゼロを確かめる', detail: '観測期間にわたって\n残りの行がゼロ', icon: 'circle-check' },
        { id: 'c2', title: 'DC とドメインを外す', detail: '役割を移して降格する\n最後のDCでドメインも消える', icon: 'server-off', tone: 'ok' }] }
    ], links: [{ from: 'a1', to: 'a2' }, { from: 'a2', to: 'b2' }, { from: 'b2', to: 'b1' }, { from: 'b1', to: 'c1' }, { from: 'c1', to: 'c2' }, { from: 'b1', to: 'a1', dash: true }] }],
    footer: '退役へ進めるのは、一覧の残りの行がゼロのときだけ。破線は、移行の確認段階の後に新しい依存が見つかったときに一覧へ戻る経路', footerStrong: true },

  { id: '76-cloud-identity-migration-02', title: 'AD DS への依存の6つの種類', message: 'AD DS への依存を、認証、ディレクトリのデータ、名前解決、端末、サーバーの管理、連携の6種類に分ける',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gk', title: '依存の種類', icon: 'layers', nodes: [
        { id: 'k1', title: '認証', detail: 'Kerberos、NTLM\nLDAPのbind', icon: 'key-round' },
        { id: 'k2', title: 'ディレクトリのデータ', detail: 'LDAPの検索、スキーマ\n書き込み、ACL', icon: 'database' },
        { id: 'k3', title: '名前解決', detail: 'DCのDNS\nDCの探索', icon: 'globe' },
        { id: 'k4', title: '端末', detail: 'ドメイン参加、GPO\nコンピューターの認証', icon: 'monitor' },
        { id: 'k5', title: 'サーバーの管理', detail: 'GPOとConfiguration Manager\nによる管理', icon: 'server-cog' },
        { id: 'k6', title: '連携', detail: 'AD FS、AD CS\nEntra Connect、人事', icon: 'plug' }] },
      { id: 'gd', title: '依存の先', icon: 'server', nodes: [{ id: 'dc', title: 'AD DS の DC', icon: 'server' }] }
    ], links: [{ from: 'k1', to: 'dc' }, { from: 'k2', to: 'dc' }, { from: 'k3', to: 'dc' }, { from: 'k4', to: 'dc' }, { from: 'k5', to: 'dc' }, { from: 'k6', to: 'dc' }] }],
    footer: '最初の2種類とサーバーの管理は Microsoft の移行の資料の分類で、残りは本書が加えた' },

  { id: '76-cloud-identity-migration-03', title: 'AD DS の機能と Entra ID の置き換え先', message: 'AD DS の機能と置き換え先を同じ行に並べる。コンピューターの認証と信頼には置き換え先がない',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'cl', title: 'AD DS の機能', icon: 'server', nodes: [
        { id: 'l0', title: '利用者の認証' }, { id: 'l1', title: 'グループ' }, { id: 'l2', title: 'OU と GPO による端末の設定' },
        { id: 'l3', title: 'LDAP と Kerberos のアプリ' }, { id: 'l4', title: 'コンピューターの認証' }, { id: 'l5', title: 'ドメインとフォレストの信頼' }] },
      { id: 'cr', title: 'クラウドの側の置き換え先', icon: 'cloud', nodes: [
        { id: 'r0', title: 'OIDC・SAML で Entra ID に登録', tone: 'ok' }, { id: 'r1', title: 'クラウドのグループ（SOA）', tone: 'ok' }, { id: 'r2', title: 'Intune で作り直す', tone: 'ok' },
        { id: 'r3', title: '互換の環境か置き換え', tone: 'warn' }, { id: 'r4', title: '置き換え先なし', tone: 'ng' }, { id: 'r5', title: '置き換え先なし', tone: 'ng' }] }
    ], links: [{ from: 'l0', to: 'r0' }, { from: 'l1', to: 'r1' }, { from: 'l2', to: 'r2' }, { from: 'l3', to: 'r3' }, { from: 'l4', to: 'r4' }, { from: 'l5', to: 'r5' }] }],
    footer: '端末の設定は GPO を写さずに Intune で作り直す' },

  { id: '76-cloud-identity-migration-04', title: '5つの段階と3つの流れ', message: '上の帯が Microsoft の示す5つの段階で、下の3つの帯は流れごとの進み具合の例',
    blocks: [{ type: 'timeline', phases: ['1 Cloud Attached', '2 Hybrid', '3 Cloud-First', '4 AD minimized', '5 Cloud Only'], labelWidth: 220, rowHeight: 90, scaleNote: '時間は左から右へ進む。3つの流れは独立に進む', rows: [
      { title: '利用者とグループ', icon: 'users', spans: [{ cols: 2, title: 'Hybrid まで', tone: 'acc' }] },
      { title: 'アプリケーション', icon: 'app-window', spans: [{ cols: 3, title: 'Cloud-First の途中まで', detail: '段階3の途中', tone: 'acc' }] },
      { title: '端末', icon: 'monitor', spans: [{ cols: 3, title: 'Cloud-First まで', tone: 'acc' }] }] }] },

  { id: '76-cloud-identity-migration-05', title: 'Defender for Identity のセンサーを置くサーバー', message: 'sensor v3.x は DC と AD FS、AD CS、Entra Connect のサーバーを対象にし、センサーのない DC の記録は届かない',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'onp', title: 'オンプレミス（ad.example.com）', icon: 'building-2', nodes: [
        { id: 'h1', title: 'DC 1', detail: 'v3.x（Sense）　LocalSystem', icon: 'server', tone: 'ok' },
        { id: 'h2', title: 'DC 2', detail: 'v3.x（Sense）　LocalSystem', icon: 'server', tone: 'ok' },
        { id: 'h3', title: 'AD FS', detail: '手動の有効化（プレビュー）', icon: 'server' },
        { id: 'h4', title: 'AD CS', detail: '手動の有効化（プレビュー）', icon: 'server' },
        { id: 'h5', title: 'Entra Connect', detail: '手動の有効化（プレビュー）', icon: 'server' },
        { id: 'h6', title: 'センサーのない DC', detail: '記録が届かない', icon: 'server-off', tone: 'ng' }] },
      { id: 'gp', title: 'クラウド', icon: 'cloud', nodes: [
        { id: 'portal', title: 'Microsoft Defender ポータル', detail: 'Sensor Management・高度な検索・\n評価（Defender for Identity）', icon: 'shield' }] }
    ], links: [{ from: 'h1', to: 'portal' }, { from: 'h2', to: 'portal' }, { from: 'h3', to: 'portal' }, { from: 'h4', to: 'portal' }, { from: 'h5', to: 'portal' }] }],
    footer: 'DC 以外のサーバーだけに入れる場合も、DC に少なくとも1台の v3.x が要る。DC 以外のサーバーでの手動の有効化はプレビューである', footerStrong: true },

  { id: '76-cloud-identity-migration-06', title: '保持期間と観測期間', message: '高度な検索で問い合わせられるのは既定30日（対象のライセンスで90日）で、それより前は Sentinel などにしか残らない',
    blocks: [{ type: 'timeline', phases: [{ title: '古い側' }, { title: '' }, { title: '' }, { title: '新しい側' }], labelWidth: 280, rowHeight: 100, scaleNote: '時間は左から右へ進む', rows: [
      { title: '高度な検索で\n問い合わせられる期間', icon: 'search', spans: [
        { cols: 1, title: '保持期間の外', detail: '問い合わせに出ない', tone: 'ng' },
        { cols: 3, title: '既定30日（対象のライセンスで90日）', tone: 'ok' }] },
      { title: 'Sentinel などへ送った記録', icon: 'database', spans: [{ cols: 4, title: '送り先で設定した保持期間', tone: 'acc' }] },
      { title: '依存が起きた時刻（例）', icon: 'clock', spans: [
        { cols: 1, title: '年に一度の処理' }, { cols: 2, title: '月末の処理' }, { cols: 1, title: '毎日の処理' }] }] }],
    footer: '観測期間は、もっとも周期の長い処理を覆うように決める。数値の基準は Microsoft の資料にない', footerStrong: true },

  { id: '76-cloud-identity-migration-07', title: '依存一覧の1行', message: '依存一覧の1行は、記録から埋まる5つの欄と、人が決める3つの欄でできている',
    blocks: [{ type: 'matrix', labelWidth: 80, rowHeight: 150, columns: [
      { title: '送り元' }, { title: '宛先' }, { title: 'アカウント' }, { title: 'プロトコルと理由' }, { title: '件数と最終時刻' },
      { title: '所有者', tone: 'acc' }, { title: '移行の手段', tone: 'acc' }, { title: '移行の確認段階', tone: 'acc' }], rows: [
      { title: '1行', cells: ['端末や\nサーバーの\n名前とIP', 'DCや\nサーバー', '利用者か\nサービスの\nアカウント', 'Kerberos\nNTLMと理由\nLDAP', '数えた\n期間も\n書く', 'アプリの\n担当者', '2.2.12・\n2.2.13節の\n振り分け', '2.5節の\n確認段階'] }] }],
    footer: '左の5つは記録から埋まる欄、右の3つは人が決める欄。欄の組み方は本書の例である。\n件数と最後に見た時刻で、移行の確認段階のゼロを判断する', footerStrong: true },

  { id: '76-cloud-identity-migration-08', title: 'NTLM の理由のコードから対処を決める', message: 'クライアントのイベントの Reason ID から、DNS 名・SPN・アプリの改修・プレビューの機能に分ける',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'hl', title: 'Reason ID（クライアントの4020・4021）', icon: 'hash', nodes: [
        { id: 'l0', title: '7：宛先が IP アドレス' }, { id: 'l1', title: '6・8：名前の未解決、重複' }, { id: 'l2', title: '5：名前がない、\n1：アプリが直接呼ぶ' }, { id: 'l3', title: '2：ローカル アカウント' }, { id: 'l4', title: '9：DC に届かない' }] },
      { id: 'hr', title: '対処', icon: 'wrench', nodes: [
        { id: 'r0', title: 'DNS の名前で接続する', detail: '変えられなければTryIPSPN' },
        { id: 'r1', title: 'setspn で SPN を直す' },
        { id: 'r2', title: 'アプリを改修する', detail: '（名前を渡すようにする）' },
        { id: 'r3', title: 'Local KDC（プレビュー）' },
        { id: 'r4', title: 'IAKerb（プレビュー）' }] }
    ], links: [{ from: 'l0', to: 'r0' }, { from: 'l1', to: 'r1' }, { from: 'l2', to: 'r2' }, { from: 'l3', to: 'r3' }, { from: 'l4', to: 'r4' }] }],
    footer: '理由5は多くの場合、アプリが宛先の名前を渡していないことを示す' },

  { id: '76-cloud-identity-migration-09', title: 'アプリの認証方式による振り分け', message: '最新の認証の方式は Entra ID に登録し、従来の方式は互換の環境へ移すか経路を守り、どちらでもなければ WAM の製品ごとに対応する',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gq', title: '判定', icon: 'circle-help', nodes: [
        { id: 'q1', title: 'OIDC・SAML・\nWS-Fed か', icon: 'circle-help' },
        { id: 'q2', title: '従来の方式か\n（Kerberos、\nLDAP など）', icon: 'circle-help' }] },
      { id: 'gr', title: '振り分け先', icon: 'route', nodes: [
        { id: 'r1', title: 'Entra ID に\nアプリを登録', tone: 'ok' },
        { id: 'r2', title: '互換の環境か\n経路の保護', tone: 'ok' },
        { id: 'r3', title: 'WAM の製品ごとの\n対応か置き換え', tone: 'warn' }] }
    ], links: [{ from: 'q1', to: 'r1', label: 'はい' }, { from: 'q1', to: 'q2', label: 'いいえ' }, { from: 'q2', to: 'r2', label: 'はい' }, { from: 'q2', to: 'r3', label: 'いいえ' }] }],
    footer: 'どの場合も、更新して最新の認証へ移せれば、依存がもっとも減る', footerStrong: true },

  { id: '76-cloud-identity-migration-10', title: 'LDAP と Kerberos のアプリを置く3つの方法', message: 'Microsoft の移行の資料の比較の表の4つの項目で、3つの方法を並べる',
    blocks: [{ type: 'matrix', labelWidth: 250, rowHeight: 74, columns: [
      { title: '方法1：Entra Domain Services', icon: 'cloud' }, { title: '方法2：AD DS を IaaS へ広げる', icon: 'server' }, { title: '方法3：独立した AD DS', icon: 'server-cog' }], rows: [
      { title: '既存の AD DS からの切り離し', cells: ['できる', 'できない', 'できる'] },
      { title: 'スキーマの拡張', cells: ['できない', 'できる', 'できる'] },
      { title: '管理者の権限すべて', cells: ['持てない', '持てる', '持てる'] },
      { title: 'アプリの再構成', cells: ['要る場合がある', '要らない', '要る場合がある'] }] }],
    footer: '方法2だけが既存の AD DS から切り離せない。方法1はスキーマの拡張と管理者の権限がない。\n方法1をもっとも推奨し、方法3は最後の手段とする（Microsoft の資料）', footerStrong: true },

  { id: '76-cloud-identity-migration-17', title: '新しい依存を増やさない変更の審査', message: '変更が AD DS への依存を加えるかを評価し、代わりがあれば使い、なければ例外として審査する',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'g0', title: '申請', icon: 'file-input', nodes: [{ id: 'req', title: '変更の申請', icon: 'file-input' }] },
      { id: 'g1', title: '判定', icon: 'circle-help', nodes: [
        { id: 'd1', title: 'AD への依存を\n加えるか', icon: 'circle-help' },
        { id: 'd2', title: 'Entra ID の\n代わりが\nあるか', icon: 'circle-help' }] },
      { id: 'g2', title: '結果', icon: 'route', nodes: [
        { id: 'ok', title: '承認する', tone: 'ok' },
        { id: 'alt', title: '代わりを使う', tone: 'ok' },
        { id: 'ex', title: '例外の審査', detail: '明示の審査と承認', tone: 'warn' }] },
      { id: 'g3', title: '依存一覧', icon: 'book-open', nodes: [{ id: 'led', title: '依存一覧に\n行を足す', detail: '期限と所有者', icon: 'table' }] }
    ], links: [{ from: 'req', to: 'd1' }, { from: 'd1', to: 'ok', label: 'いいえ' }, { from: 'd1', to: 'd2', label: 'はい' }, { from: 'd2', to: 'alt', label: 'ある' }, { from: 'd2', to: 'ex', label: 'ない' }, { from: 'ex', to: 'led' }] }],
    footer: '認めた例外は、期限と所有者を付けて一覧に戻す' },

  { id: '76-cloud-identity-migration-11', title: '端末をドメイン参加から Microsoft Entra 参加へ移す道筋', message: '端末はドメイン参加から Hybrid join を経て Entra join へ進み、Hybrid join からは初期化と再展開で移る',
    blocks: [{ type: 'chains', rowHeight: 190, rows: [{ items: [
      { title: 'ドメイン参加', detail: 'コンピューター\nアカウント、GPO\nマシン認証', icon: 'monitor' },
      { title: 'Hybrid join', detail: 'AD DSの\nアカウントは残る\n途中の段階', icon: 'monitor-cog' },
      { title: 'Entra join', detail: 'AD DSの\nアカウントなし\nIntuneで管理', icon: 'cloud', tone: 'ok' },
      { title: '展開と管理', detail: 'Autopilot：展開\nIntune：設定\nWindows LAPS：\nパスワード', icon: 'settings' }], links: ['構成を追加', '初期化と再展開', ''] }] }],
    footer: 'Hybrid join から Entra join へは変換ではなく、初期化と再展開で移る。Entra join の端末では、コンピューターの認証に頼るリソースは使えない', footerStrong: true },

  { id: '76-cloud-identity-migration-14', title: 'LDAP 署名の移行の確認段階の進め方', message: '2889で送り元を集め、クライアントを直して2887をゼロにしてから署名を必須にし、2888で拒否を見る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'rd', title: 'DC の設定', icon: 'server-cog' }, { id: 'rl', title: 'DC の記録', icon: 'scroll-text' }, { id: 'rc', title: 'クライアントとアプリ', icon: 'monitor' }],
      steps: [
        { id: 'rd1', lane: 'rd', row: 0, title: '署名を求めない（None）' },
        { id: 'rl0', lane: 'rl', row: 0, title: '2887に件数が出る' },
        { id: 'rc1', lane: 'rc', row: 0, title: '署名しないものが残る', tone: 'warn' },
        { id: 'rl1', lane: 'rl', row: 1, title: '①2889で送り元' },
        { id: 'rl2', lane: 'rl', row: 2, title: '②2887がゼロに', tone: 'ok' },
        { id: 'rc2', lane: 'rc', row: 2, title: '②署名する設定に直す' },
        { id: 'rl3', lane: 'rl', row: 3, title: '③2888の拒否を見る' },
        { id: 'rd2', lane: 'rd', row: 3, title: '③署名を必須にする' }],
      links: [{ from: 'rd1', to: 'rd2' }, { from: 'rl0', to: 'rl1' }, { from: 'rl1', to: 'rl2' }, { from: 'rl2', to: 'rl3' }, { from: 'rc1', to: 'rc2' }] }],
    footer: '戻し方：2888が増えたら署名の要求を戻し、送り元を直してから再び強制する。番号は出来事の順を表す', footerStrong: true },

  { id: '76-cloud-identity-migration-15', title: 'プロトコルの移行の確認段階とゼロを確かめる記録', message: 'NTLMv1、LDAP 署名、チャネル バインディング、RC4、NTLM 署名、NTLM のブロックの順に6つの項目を通す',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'NTLMv1', detail: 'SSO の拒否は既定\nゼロ：4024・4025' },
      { title: 'LDAP 署名', detail: 'DC で署名を必須にする\nゼロ：2887・2889' },
      { title: 'チャネル\nバインディング', detail: 'ポリシーを Always にする\nゼロ：3074・3075' },
      { title: 'RC4', detail: 'RC4 の例外を外す\nゼロ：0x17、201〜209' },
      { title: 'NTLM 署名', detail: 'サーバーで必須にする\nゼロ：SIGN のない接続' },
      { title: 'NTLM のブロック', detail: 'SMB などで止める\nゼロ：NTLM の記録' }] }],
    footer: '各カードの下の行がゼロの指標。順序は本書の提案である。Kerberos、NTLMv2、署名付きの LDAP は残る' },

  { id: '76-cloud-identity-migration-12', title: 'グループの SOA の変換と AD へのプロビジョニング', message: 'ユニバーサルにし isCloudManaged を true にすると Connect Sync が止まり、Cloud Sync が AD へ書く',
    blocks: [{ type: 'lanes', lanes: [{ id: 'pa', title: 'AD DS のグループ', icon: 'server' }, { id: 'ps', title: '同期の処理', icon: 'refresh-cw' }, { id: 'pe', title: 'Microsoft Entra ID のグループ', icon: 'cloud' }],
      steps: [
        { id: 'pa1', lane: 'pa', row: 0, title: '変換の前', detail: 'グローバル\nなどの範囲' },
        { id: 'ps1', lane: 'ps', row: 0, title: 'Connect Sync が\n同期する' },
        { id: 'pe1', lane: 'pe', row: 0, title: '同期されたグループ', detail: '読み取り専用' },
        { id: 'pa2', lane: 'pa', row: 1, title: '①ユニバーサルにする' },
        { id: 'pe2', lane: 'pe', row: 1, title: '②isCloudManaged を\ntrue', detail: 'クラウドで編集する' },
        { id: 'ps2', lane: 'ps', row: 2, title: '③同期を止める', detail: 'blockOnPremisesSync\nイベント6956' },
        { id: 'pa3', lane: 'pa', row: 3, title: '④Cloud Sync が\n所属を書く', tone: 'ok' }],
      links: [{ from: 'pa1', to: 'pa2' }, { from: 'pa2', to: 'pa3' }, { from: 'ps1', to: 'ps2' }, { from: 'pe1', to: 'pe2' }] }],
    footer: '番号は順序を表す。時間は上から下へ進む' },

  { id: '76-cloud-identity-migration-13', title: '依存を収束させる移行の確認段階の順序', message: '記録の収集から始め、クラウド側の保護、AD FS、端末と GPO、プロトコル、アプリ、サービス アカウント、利用者とグループの順に完了させる',
    blocks: [{ type: 'chains', rowHeight: 140, rows: [
      { items: [
        { title: '1 記録の収集', detail: '未監視のDCが\nゼロ' }, { title: '2 クラウド側の保護', detail: 'クラウドの管理者を\n同期から外す' }, { title: '3 AD FS の利用ゼロ', detail: 'AD FSで認証する\nアプリがゼロ' }, { title: '4 端末と GPO', detail: 'Entra joinと\nIntuneへ' }], links: ['', '', ''] },
      { items: [
        { title: '5 プロトコル', detail: '図76-14の\n6つの項目' }, { title: '6 LDAP と\nKerberos のアプリ', detail: '互換の環境か\n置き換え' }, { title: '7 サービス\nアカウント', detail: '無効にして観測し\n削除する' }, { title: '8 利用者とグループ', detail: 'SOAを変換し\n同期をゼロに', tone: 'ok' }], links: ['', '', ''] }
    ], cross: { from: [0, 3], to: [1, 0], label: '次の行へ' } }],
    footer: 'すべての確認段階を完了したら、2.6節の DC を外す判断へ進む。順序は本書の組み立てである', footerStrong: true },

  { id: '76-cloud-identity-migration-16', title: 'サービス アカウントを外す順序', message: '使われなくなったサービス アカウントは、無効にして観測期間に失敗のイベントを見てから削除する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ta', title: 'アカウントの状態', icon: 'user-cog' }, { id: 'tr', title: '記録', icon: 'scroll-text' }],
      steps: [
        { id: 'ta1', lane: 'ta', row: 0, title: '有効' },
        { id: 'tr1', lane: 'tr', row: 0, title: 'Last seen が更新される' },
        { id: 'ta2', lane: 'ta', row: 1, title: '①無効にする（観測期間）', tone: 'warn' },
        { id: 'tr2', lane: 'tr', row: 1, title: '失敗のイベントを見る' },
        { id: 'ta3', lane: 'ta', row: 2, title: '②削除する', tone: 'ng' },
        { id: 'tr3', lane: 'tr', row: 2, title: '記録なし', tone: 'ok' }],
      links: [{ from: 'ta1', to: 'ta2' }, { from: 'ta2', to: 'ta3' }, { from: 'tr1', to: 'tr2' }, { from: 'tr2', to: 'tr3' }] }],
    footer: '失敗が出たら、有効に戻して一覧の所有者を探し直す。\n削除の後に戻すには、AD のごみ箱が有効である必要がある。手順は本書の例である', footerStrong: true },

  { id: '76-cloud-identity-migration-18', title: 'DC を外す前の判断', message: '宛先とする通信がゼロで、FSMO と GC を移し、DNS サーバーとして配っていなければ降格に進む',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gn', title: '結果：満たさない', icon: 'route', nodes: [{ id: 'wng', title: '一覧に戻り、\n残りの相手を移す', tone: 'ng' }] },
      { id: 'gw', title: '降格の前の判断', icon: 'circle-help', nodes: [
        { id: 'w1', title: '認証・検索・\nDNS がゼロか', icon: 'circle-help' },
        { id: 'w2', title: 'FSMO と GC を\n移したか', icon: 'circle-help' },
        { id: 'w3', title: 'DNS サーバー\nとして配って\nいないか', icon: 'circle-help' }] },
      { id: 'gr', title: '結果：すべて満たす', icon: 'route', nodes: [{ id: 'wok', title: '降格へ進む', detail: '降格の前提を\n検査してから', tone: 'ok' }] }
    ], links: [{ from: 'w1', to: 'w2', label: 'はい' }, { from: 'w2', to: 'w3', label: 'はい' }, { from: 'w3', to: 'wok', label: 'はい' }, { from: 'w1', to: 'wng', label: 'いいえ' }, { from: 'w2', to: 'wng', label: 'いいえ' }, { from: 'w3', to: 'wng', label: 'いいえ' }] }],
    footer: 'その DC を宛先とする通信がゼロであることが前提。条件の組み合わせは本書のものである' },

  { id: '76-cloud-identity-migration-19', title: '最後の DC を降格すると消えるもの', message: '最後の DC の降格はドメインそのものを取り除き、ドメインの NC、DNS ゾーン、SYSVOL の GPO、ハイブリッドのオブジェクトが消える',
    blocks: [{ type: 'grid', groups: [{ title: '最後の DC が持つドメイン（ad.example.com）', tone: 'weak', cols: 4, rowHeight: 130, items: [
      { name: 'ドメインのNC', detail: 'ユーザー、グループ\nコンピューターのアカウント', icon: 'database' },
      { name: 'ドメインのDNSの\nパーティション', detail: 'ドメインのAD統合ゾーン', icon: 'globe' },
      { name: 'SYSVOL', detail: 'GPOのファイル', icon: 'folder' },
      { name: 'ハイブリッドのオブジェクト', detail: 'AzureADKerberos、krbtgt_AzureAD\nAZUREADSSOACC', icon: 'cloud' }] }] }],
    footer: 'どれも降格の後には戻せない。最後のドメインならフォレストも取り除かれる。\nフォレストの DNS のパーティションは、最後のドメインでなければほかの DC に残る', footerStrong: true },

  { id: '76-cloud-identity-migration-20', title: '高度な検索のテーブルと依存一覧の問い', message: 'テーブルごとに答えられる依存一覧の問いが違い、LDAPS の bind はどのテーブルにも現れない',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gt', title: '高度な検索のテーブル', icon: 'table', nodes: [
        { id: 'tl', title: 'IdentityLogonEvents', detail: 'Protocol、LogonType\nDeviceName\nDestinationDeviceName', icon: 'log-in' },
        { id: 'tq', title: 'IdentityQueryEvents', detail: 'QueryType、QueryTarget', icon: 'search' },
        { id: 'ti', title: 'IdentityInfo', detail: 'Type、AssignedRoles', icon: 'info' }] },
      { id: 'gq', title: '答えられる依存一覧の問い', icon: 'circle-help', nodes: [
        { id: 'qa', title: 'NTLM の送り元と宛先' }, { id: 'qb', title: '平文の LDAP の bind' }, { id: 'qc', title: 'DC ごとの認証' },
        { id: 'qd', title: 'LDAP の検索の送り元' }, { id: 'qe', title: 'サービス アカウントと特権のロール' }] }
    ], links: [{ from: 'tl', to: 'qa' }, { from: 'tl', to: 'qb' }, { from: 'tl', to: 'qc' }, { from: 'tq', to: 'qd' }, { from: 'ti', to: 'qe' }] }],
    footer: 'LDAPS の bind は、どのテーブルにも現れない（DC のイベントと636番ポートの接続元の記録で補う）', footerStrong: true },

  { id: '76-cloud-identity-migration-21', title: 'NTLM の拡張監査のイベントが残る場所', message: '拡張監査は、クライアントに4020・4021、サーバーに4022・4023、DC に4030〜4033を記録する',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'zc', title: 'クライアント端末', icon: 'monitor', nodes: [{ id: 'zc1', title: '4020・4021', detail: 'プロセス、宛先\n理由の番号（Reason ID）', icon: 'scroll-text' }] },
      { id: 'zs', title: 'メンバー サーバー', icon: 'server', nodes: [{ id: 'zs1', title: '4022・4023', detail: '送り元の端末とIP\n状態のコード', icon: 'scroll-text' }] },
      { id: 'zd', title: 'DC', icon: 'server', nodes: [{ id: 'zd1', title: '4030〜4033', detail: '転送された要求\n送り元のサーバー', icon: 'scroll-text' }] }
    ], links: [{ from: 'zc1', to: 'zs1', label: 'NTLM' }, { from: 'zs1', to: 'zd1', label: '転送' }] }],
    footer: '理由の番号は、クライアントの記録にだけある。ログはどれも Microsoft-Windows-NTLM/Operational', footerStrong: true },

  { id: '76-cloud-identity-migration-22', title: '移行に関わる期限と状態の変わる日', message: '認証のプロトコル、同期と連携の基盤、記録の基盤について、既定が変わる日と期限を時間の順に並べる',
    blocks: [{ type: 'timeline', min: 0, max: 7, proportional: false, labelWidth: 230, ticks: [[0, '2024-09-30'], [1, '2026-04-14'], [2, '2026-06-30'], [3, '2026-10-13'], [4, '2026-11-10'], [5, '2026-11-15'], [6, '2027-04-07'], [7, '2027-05']], scaleNote: '時間は左から右へ進む（日付を順に等間隔で並べている）', rows: [
      { title: '認証のプロトコル', icon: 'key-round', points: [
        { at: 1, title: '2026-04-14', detail: 'RC4の既定を強制' }, { at: 3, title: '2026-10-13', detail: 'NTLMv1の\nSSOを拒否' }, { at: 4, title: '2026-11-10', detail: 'NTLM署名\n第1段階' }, { at: 7, title: '2027-05', detail: 'NTLM署名\n第2段階' }] },
      { title: '同期と連携の基盤', icon: 'refresh-cw', points: [
        { at: 0, title: '2024-09-30', detail: 'MFA Serverの終了' }, { at: 2, title: '2026-06-30', detail: 'App Proxyの\nUser.Read' }, { at: 6, title: '2027-04-07', detail: 'Connect Syncの更新' }] },
      { title: '記録の基盤', icon: 'scroll-text', points: [
        { at: 3, title: '2026-10-13', detail: '2019・2022の\n拡張監査' }, { at: 5, title: '2026-11-15', detail: '保持を90日に' }] }] }],
    footer: '2027-04-07 と 2027-05 は、本書の適用日（2026-12-01）より後の予定である' }
];
