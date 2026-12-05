// 第25章 ドメイン参加とセキュア チャネルの図（svgfig の型による定義）。中身は diagrams/src/25-domain-join-secure-channel.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '25-domain-join-secure-channel-02', title: 'ドメイン参加後に自動継続する3つのライフサイクル', message: '参加後の端末は、DC の探索、セキュア チャネルの確立、コンピューター アカウントのパスワードの自動更新を続ける',
    blocks: [{ type: 'chains', rowHeight: 170, rows: [
      { items: [
        { title: 'DC ロケーター探索', detail: 'DNS SRV レコードと LDAP Ping で\n最寄りの DC を選ぶ\n（nltest /dsgetdc）', icon: 'search' },
        { title: 'セキュア チャネル', detail: 'MS-NRPC で相互認証し\nRPC シールの通信路を維持する\n（nltest /sc_query）', icon: 'lock-keyhole' },
        { title: 'コンピューター アカウントのパスワードの更新', detail: '既定 30日ごとに Netlogon が\n新しい鍵を作り\nAD と LSA を更新する', icon: 'key-round' }], links: ['DC 決定', '30日周期'] }
    ] }] },

  { id: '25-domain-join-secure-channel-01', title: 'ドメイン参加で AD 側とローカル端末側に作られる状態', message: '参加すると、AD 側とローカル端末側に作られ、コンピューター アカウントのパスワードは両側が共有する',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gad', title: 'Active Directory 側（DC）に作られる状態', icon: S, nodes: [
        { id: 'a1', title: 'computer オブジェクトを作る', detail: 'userAccountControl = 0x1000\n（WORKSTATION_TRUST_ACCOUNT）', icon: 'monitor' },
        { id: 'a2', title: 'SPN と暗号型を登録する', detail: 'HOST/・RestrictedKrbHost/\nmsDS-SupportedEncryptionTypes', icon: 'tag' },
        { id: 'a3', title: 'コンピューター アカウントのパスワードを保存する', detail: 'unicodePwd と pwdLastSet\n現在・前回の 2世代を保持', icon: 'key-round' }] },
      { id: 'gloc', title: 'ローカル端末側（参加先 OS）に作られる状態', icon: 'monitor', nodes: [
        { id: 'l1', title: 'ローカル SAM グループを更新する', detail: 'Administrators ← Domain Admins\nUsers ← Domain Users', icon: 'users' },
        { id: 'l2', title: 'DNS サフィックスと時刻階層', detail: 'プライマリ DNS サフィックスを設定\nW32Time を NT5DS へ切り替える', icon: 'clock' },
        { id: 'l3', title: 'LSA シークレット $MACHINE.ACC', detail: 'ドメイン SID とコンピューター アカウントのパスワード\n現在・前回の 2世代を保持', icon: 'lock-keyhole' }] }
    ], links: [{ from: 'a3', to: 'l3', label: '共有秘密', dash: true }] }] },

  { id: '25-domain-join-secure-channel-04', title: 'オンラインドメイン参加の5段階の処理フロー', message: 'オンライン参加は 5段階で進み、各段階の結果は NetSetup.LOG に記録される',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'DC を探す', detail: 'DNS SRV と LDAP Ping で\nDC を決める' },
      { title: '資格を認証する', detail: '管理資格で LDAP／RPC の\n接続を確立する' },
      { title: 'オブジェクトを用意する', detail: 'computer を作成する\nまたは検証して再利用する' },
      { title: '鍵と属性を登録する', detail: '機械鍵を設定し\nSPN・暗号型・DNS を登録する' },
      { title: 'ローカルへ反映する', detail: 'LSA の鍵を保存する\nSAM を変更して再起動する' }] }],
    footer: '各段階の結果とエラーコードは、参加先端末の C:\\Windows\\debug\\NetSetup.LOG に順に記録される' },

  { id: '25-domain-join-secure-channel-05', title: '参加権限の既定設定と推奨構成の防御境界', message: '既定のクォータ 10 を 0 に下げ、OU 単位の委任と所有者検証を組み合わせて悪用を防ぐ',
    blocks: [{ type: 'matrix', labelWidth: 190, rowHeight: 130, columns: [{ title: '既定設定', icon: 'shield-alert', tone: 'ng' }, { title: '推奨構成', icon: 'shield-check', tone: 'ok' }],
      rows: [
        { title: '作成できる主体', cells: [
          { title: '一般ユーザー全員が最大 10台作成できる', detail: 'Authenticated Users に既定で付与\nCN=Computers へ作成される\n（ms-DS-MachineAccountQuota = 10）', tone: 'ng' },
          { title: 'クォータを 0 に引き下げる', detail: 'ms-DS-MachineAccountQuota = 0\n一般ユーザーによる無制限の作成を遮断する', tone: 'ok' }] },
        { title: '攻撃面と委任', cells: [
          { title: '攻撃面に悪用される（RBCD・SPN 悪用）', detail: '攻撃者が制御下のコンピューターを作り\nリソースベース制約付き委任の足場にする', tone: 'ng' },
          { title: 'OU 単位で最小権限を委任する', detail: '特定の OU の Create/Delete Computer を\n展開担当者のグループへ委任する', tone: 'ok' }] },
        { title: '既存アカウントの再利用', cells: [
          { title: '他人のコンピューターを乗っ取れる', detail: 'KB5020276 以前は所有者の検証が弱く\n他人のコンピューターを再利用できた', tone: 'ng' },
          { title: 'KB5020276 で所有者の検証を強制する', detail: '再利用できるのは次の 3 条件のいずれか\n作成者本人／Domain Admins 等の作成／所有者が許可リスト\n別の担当者の作成物は 0xaac で拒否', tone: 'ok' }] }
      ] }] },

  { id: '25-domain-join-secure-channel-06', title: 'オフラインドメイン参加（ODJ）の二段階フロー', message: 'オンライン側で BLOB を作って搬送し、オフライン側で適用して、再起動後の初回接続でセキュア チャネルを確立する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'on', title: 'オンライン環境（DC と通信可能）', icon: S }, { id: 'off', title: 'オフライン環境（展開対象の端末）', icon: 'monitor' }],
      steps: [
        { id: 'd1', lane: 'on', row: 0, title: 'djoin /provision を実行', detail: 'AD に computer オブジェクトを作り\n初期のコンピューター アカウントのパスワードを生成して\nODJ BLOB のファイルへ書き出す' },
        { id: 'c1', lane: 'off', row: 0, title: 'djoin /requestodj を実行', detail: 'BLOB をオフラインイメージ\nまたは /localos へ注入する' },
        { id: 'd2', lane: 'on', row: 1, title: 'ODJ BLOB を機密として扱う', detail: '平文相当の初期のコンピューター アカウントのパスワードを含む\n暗号化した経路で搬送し\n適用後はすぐ削除する', tone: 'warn' },
        { id: 'c2', lane: 'off', row: 1, title: '再起動して初回接続', detail: 'ローカルの LSA へ参加状態を反映する\n接続後にセキュア チャネルを確立する', tone: 'ok' }],
      links: [{ from: 'd1', to: 'c1', label: 'BLOB 搬送', n: '1' }, { from: 'c1', to: 'c2', n: '2' }] }] },

  { id: '25-domain-join-secure-channel-07', title: 'Netlogon セキュアチャネルの確立と RPC シール強制', message: '乱数の交換と資格の検証で相互認証し、フラグを合意して、以後は RPC シールで通信する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'メンバー端末（Netlogon）', icon: 'monitor' }, { id: 'd', title: 'DC（Netlogon）', icon: S }],
      steps: [
        { id: 'c1', lane: 'c', row: 0, title: 'クライアントの乱数を送る', detail: '8バイトの乱数を送信する\n（ClientChallenge）' },
        { id: 'd1', lane: 'd', row: 0, title: 'サーバーの乱数を返す', detail: '8バイトの乱数を返す\n（ServerChallenge）' },
        { id: 'c2', lane: 'c', row: 1, title: '鍵を導出して資格を送る', detail: '$MACHINE.ACC から鍵を導出し\nClientCredential を送信する' },
        { id: 'd2', lane: 'd', row: 1, title: '資格を検証してフラグを決める', detail: 'AD の機械鍵で検証し\nNegotiateFlags を合意する' },
        { id: 'c3', lane: 'c', row: 2, title: 'RPC シール通信を維持する', detail: 'RequireSignOrSeal = 1\nAES-CFB8 ですべての RPC を暗号化する', tone: 'ok' },
        { id: 'd3', lane: 'd', row: 2, title: 'Zerologon の保護を強制する', detail: 'RPC シールのない接続を拒否する\n拒否は System ログ 5827／5828', tone: 'ok' }],
      links: [{ from: 'c1', to: 'd1', label: 'NetrServerReqChallenge', n: '1' }, { from: 'c2', to: 'd2', label: 'NetrServerAuthenticate3', n: '2' }, { from: 'c3', to: 'd3', label: '保護済み MS-NRPC 通信', n: '3' }] }] },

  { id: '25-domain-join-secure-channel-08', title: '30日周期のコンピューター アカウントのパスワードの自動更新と復旧コマンド', message: 'Netlogon が既定 30日ごとに更新して 2世代を持ち、破綻したときは再参加せずコマンドで復旧する',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '経過日数を判定する', detail: '端末の Netlogon が\n経過日数と無効化の設定を確認する\n（MaximumPasswordAge = 30日）' },
      { title: '新しいパスワードを送る', detail: 'セキュア チャネル経由で\nNetrServerPasswordSet2 を\nDC へ送って更新する' },
      { title: '2世代を並行して持つ', detail: 'AD・LSA とも現在と前回を保持する\n複製の遅延中に別の DC で認証しても\n一時的な不一致を吸収する', tone: 'ok' }] },
      { type: 'grid', groups: [{ title: '破綻したときの復旧コマンド（再参加なしで修復する）', cols: 3, rowHeight: 140, items: [
        { name: 'Test-ComputerSecureChannel\n-Repair', detail: '資格情報を指定して\nセキュア チャネルを検証し\nコンピューター アカウントのパスワードを再同期する', icon: 'wrench' },
        { name: 'Reset-ComputerMachine\nPassword', detail: '資格情報を指定して\nコンピューター アカウントのパスワードを\n新しい値へ再設定する', icon: 'refresh-cw' },
        { name: 'netdom resetpwd', detail: '指定した DC と資格情報で\nローカルと AD の機械鍵を\n強制的に再設定する', icon: 'terminal' }] }] }] },

  { id: '25-domain-join-secure-channel-03', title: 'スナップショット復元やクローンで信頼関係が破綻する仕組み', relabel: { '認証失敗（3210・5722・5723）': '認証失敗（3210・5722）' }, message: '2回以上更新が進んだ後に古いスナップショットへ戻すと、世代が一致せず認証に失敗する',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gok', title: '通常運用（2世代が一致して通信できる）', icon: 'circle-check', nodes: [
        { id: 'o1', title: '端末の LSA：$MACHINE.ACC', detail: '現在：第3世代\n前回：第2世代', icon: 'monitor' },
        { id: 'o2', title: 'AD（DC）：computer', detail: '現在：第3世代\n前回：第2世代', icon: S }] },
      { id: 'gng', title: 'スナップショットの復元・クローンの後（世代が一致せず破綻する）', icon: 'circle-x', nodes: [
        { id: 'n1', title: '復元した端末：$MACHINE.ACC', detail: 'スナップショット時点へ戻り\n現在：第1世代のみ保持', icon: 'monitor' },
        { id: 'n2', title: 'AD（DC）：computer', detail: '2回以上の更新が進み\n現在：第4世代／前回：第3世代', icon: S }] }
    ], links: [{ from: 'o1', to: 'o2', label: '認証成功（NERR_Success）', tone: 'ok' }, { from: 'n1', to: 'n2', label: '認証失敗（3210・5722）', tone: 'ng' }] }] },

  { id: '25-domain-join-secure-channel-09', title: 'MS-NRPC の認証子・ネゴシエーションと RPC 保護層', message: 'セッション鍵を導出し、認証子を連鎖して検証し、RPC シールで盗聴と改ざんを防ぐ',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'セッション鍵を導出する', detail: 'AES のときは HMAC-SHA256\n両方の乱数と共有の機械鍵から算出する' },
      { title: '認証子の連鎖を検証する', detail: 'Credential とタイムスタンプを\nセッション鍵で暗号化し\nRPC 呼び出しごとに検証する' },
      { title: 'RPC レベルで保護する（Seal）', detail: 'RPC PKT_PRIVACY\nAES-CFB8（0x01000000）で\nペイロード全体を暗号化する', tone: 'ok' }] },
      { type: 'grid', groups: [{ title: '保護を強制する設定', cols: 2, rowHeight: 130, items: [
        { name: 'クライアント側の設定', detail: 'RequireSignOrSeal = 1\nSealSecureChannel = 1\nRequireStrongKey = 1', icon: 'monitor' },
        { name: 'DC 側の設定（CVE-2020-1472 の後）', detail: 'RPC シールのない接続は 5827／5828 で拒否\n例外は許可リストのアカウントだけ（5830／5831）', icon: S }] }] }] },

  { id: '25-domain-join-secure-channel-10', title: 'Windows Server 2025のパスワード保護と NetSetup.LOG エラー', relabel: { 'WS2025 強化': 'WS2025 の強化' }, message: 'WS2025 は SAMR のパスワード設定を AES にし、KDC は RC4 の TGT を既定で出さない', caption: "Windows Server 2025 では、SMB 上の SAMR と RC4 に頼る従来の経路に対し、SAMR のパスワード設定が AES 暗号化になり、KDC は RC4 の TGT を既定で発行しない。参加に失敗したときは NetSetup.LOG のエラーコードで切り分ける。",
    blocks: [{ type: 'chains', rowHeight: 160, rows: [
      { items: [
        { title: '従来：SMB 上の SAMR＋RC4', detail: 'SMB 名前付きパイプ上の\nSamrSetInformationUser2 で設定する\n古い RC4 暗号化の経路に依存する', icon: 'file-lock-2' },
        { title: 'WS2025：SAMR＋AES', detail: 'SAMR のパスワード設定が AES 暗号化になる\nKDC も RC4 の TGT を\n既定で発行しない', icon: 'shield-check', tone: 'ok' }], links: ['WS2025 の強化'] }] },
      { type: 'grid', groups: [{ title: 'NetSetup.LOG で切り分ける代表的なエラーコード', cols: 2, rowHeight: 120, items: [
        { name: '0x54b（1355）', detail: 'ERROR_NO_SUCH_DOMAIN\nDNS SRV の解決・DC への到達に失敗', icon: 'search' },
        { name: '0x5（5）', detail: 'ERROR_ACCESS_DENIED\n参加権限の不足', icon: 'ban' },
        { name: '0x216d（8557）', detail: 'ERROR_DS_MACHINE_ACCOUNT_QUOTA_EXCEEDED\nクォータ超過', icon: 'gauge' },
        { name: '0xaac（2732）', detail: 'NERR_AccountReuseBlockedByPolicy\nKB5020276 の所有者不一致で拒否', icon: 'user-x' }] }] }] },

  { id: '25-domain-join-secure-channel-11', title: 'MS-ODJ プロビジョニングパッケージの内部構造', message: 'OP_PACKAGE はヘッダーと、必須の ODJ_WIN7BLOB、省略できる拡張パートでできている',
    blocks: [{ type: 'nest', boxes: [
      { title: 'OP_PACKAGE（Base64 テキスト／NDR 構造体）', icon: 'package', items: [
        { title: 'パッケージ ヘッダー', detail: 'バージョンとパートの配列（OP_PACKAGE_PART_COLLECTION）', icon: 'file-text' },
        { title: 'パートの配列', icon: 'layers', cols: 2, items: [
          { title: 'ODJ_WIN7BLOB（必須パート）', detail: 'ドメイン名・ドメイン SID\nコンピューター名・初期パスワード\nDC 情報（DC 名・アドレス・サイト）', icon: 'key-round', tone: 'acc' },
          { title: '拡張パート（省略可能）', detail: 'OP_JOINPROV2 / OP_JOINPROV3\n証明書テンプレート・ルート CA 証明書\nローカル ポリシー・アプリ設定', icon: 'puzzle' }] }] }
    ] }] },

  { id: '25-domain-join-secure-channel-12', title: '第4部で使用する実機確認環境の役割構成', message: 'DC の dc01 を中心に、参加済みの srv01 と参加前の jointest01 で、参加と認証に関わる設定を確認する',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'gw', title: '参加する端末（jointest01）', icon: 'monitor', weight: 0.95, nodes: [
        { id: 'w1', title: 'ワークグループの端末', detail: 'ホスト名：jointest01\nWindows 11', icon: 'monitor' },
        { id: 'w2', title: '端末側で確かめる項目', detail: 'クォータ 0 での参加\nNetSetup.LOG のコード', icon: 'list-checks' }] },
      { id: 'gd', title: 'ドメイン コントローラー（dc01）', icon: S, weight: 1.15, nodes: [
        { id: 'd1', title: 'AD DS・DNS・KDC・Netlogon', detail: 'ドメイン：ad.example.com\nWindows Server 2025', icon: S },
        { id: 'd2', title: 'DC 側で確かめる項目', detail: 'ms-DS-MachineAccountQuota\n（既定 10、一時的に 0）\nSRV01 の UAC・暗号型・更新日時\ndjoin /provision（ODJ-TMP01）', icon: 'list-checks' }] },
      { id: 'gm', title: 'メンバー サーバー（srv01）', icon: 'monitor', nodes: [
        { id: 'm1', title: '参加済みのサーバー', detail: 'srv01.ad.example.com\nWindows Server 2025', icon: S },
        { id: 'm2', title: 'メンバー側で確かめる項目', detail: 'Test-ComputerSecureChannel\nnltest /sc_query・/sc_verify\nNetlogon\\Parameters', icon: 'list-checks' }] }
    ], links: [{ from: 'd1', to: 'm1', label: 'NRPC／Kerberos' }, { from: 'w1', to: 'd1', label: '参加の試行', dash: true }] }] }
];
