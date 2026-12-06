// 第72章 非Windows環境との連携の図（svgfig の型による定義）。中身は diagrams/src/72-non-windows-integration.mjs と同じ。
export const figures = [
  { id: '72-non-windows-integration-01', title: '非 Windows 環境と AD DS を結ぶ3つの連携層', message: '非 Windows 環境は3つの層を標準プロトコルで AD DS と接続する',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'gn', title: '非 Windows ホスト・機器', icon: 'terminal', nodes: [
        { id: 'n1', title: 'Linux サーバー', detail: 'SSSD／Winbind\nNSS・PAM・SSH', icon: 'terminal' },
        { id: 'n2', title: '業務サービス', detail: 'Web／DB／Java\nkeytab＋GSSAPI', icon: 'boxes' },
        { id: 'n3', title: 'アプライアンス', detail: 'NW 機器・OSS\nLDAPS／StartTLS', icon: 'router' }] },
      { id: 'gl', title: '標準プロトコルによる3つの連携層', icon: 'layers', nodes: [
        { id: 'l1', title: '層 1：名前解決と時刻', detail: 'DNS SRV 探索・正引き／逆引き\nNTP による 5分以内の時刻同期', icon: 'globe' },
        { id: 'l2', title: '層 2：認証と通信保護', detail: 'Kerberos v5（AS／TGS／AP）\nLDAPS／StartTLS・SASL GSSAPI', icon: 'key-round' },
        { id: 'l3', title: '層 3：ID 解決とアクセス制御', detail: 'UID／GID（SID 計算・RFC 2307）\nNSS／PAM・sudo・GPO ログオン権', icon: 'user-check' }] },
      { id: 'gd', title: 'AD DS（DC）', icon: 'server', nodes: [
        { id: 'd1', title: 'DNS・W32Time', detail: 'SRV レコード\nNTP 時刻源', icon: 'server' },
        { id: 'd2', title: 'KDC・LDAP', detail: 'チケット発行\nバインド検証', icon: 'server' },
        { id: 'd3', title: 'AD DB・SYSVOL', detail: 'SID・POSIX 属性\nGPO・グループ', icon: 'database' }] }
    ], links: [
      { from: 'n1', to: 'l1', bi: true }, { from: 'n2', to: 'l2', bi: true }, { from: 'n3', to: 'l3', bi: true },
      { from: 'l1', to: 'd1', bi: true }, { from: 'l2', to: 'd2', bi: true }, { from: 'l3', to: 'd3', bi: true }] }] },

  { id: '72-non-windows-integration-03', title: '非 Windows 連携で認証・認可が止まる主な箇所', message: '名前解決と時刻、鍵と暗号化の種類、UID/GID 解決、通信保護と認可で典型的な症状が異なる',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gf', title: '非 Windows 連携で障害が起きやすい4つの境界', icon: 'octagon-alert', nodes: [
        { id: 's1', title: '1. 名前解決と時刻', detail: 'DNS SRV 未解決\n逆引きで SPN 変化\n5分超の時刻差', icon: 'globe' },
        { id: 's2', title: '2. 鍵と暗号化の種類', detail: 'kvno の世代ずれ\nRC4 のみ旧 keytab\nソルト不一致', icon: 'key-round' },
        { id: 's3', title: '3. UID／GID 解決', detail: 'マッピング方式混在\nRID スライス上限超\nPOSIX 属性未設定', icon: 'user-check' },
        { id: 's4', title: '4. 通信保護と認可', detail: '未署名 LDAP 拒否\nCBT 不整合\nGPO ログオン拒否', icon: 'shield-check' }] },
      { id: 'go', title: '主な症状', icon: 'circle-alert', nodes: [
        { id: 'o1', title: '主な症状', detail: 'KDC に到達できない\nClock skew', tone: 'ng' },
        { id: 'o2', title: '主な症状', detail: 'AP_ERR_MODIFIED\n暗号化の種類のエラー（14）', tone: 'ng' },
        { id: 'o3', title: '主な症状', detail: 'id を解決できない\nNFS 所有者不一致', tone: 'ng' },
        { id: 'o4', title: '主な症状', detail: '強認証要求エラー\nSSH ログイン拒否', tone: 'ng' }] }
    ], links: [{ from: 's1', to: 's2', n: '1' }, { from: 's2', to: 's3', n: '2' }, { from: 's3', to: 's4', n: '3' }, { from: 's1', to: 'o1', dash: true }, { from: 's2', to: 'o2', dash: true }, { from: 's3', to: 'o3', dash: true }, { from: 's4', to: 'o4', dash: true }] }] },

  { id: '72-non-windows-integration-04', title: 'Linux ドメイン参加と認証・名前解決の構成要素', message: 'realmd が探索と構成を、adcli がアカウントと keytab を、SSSD が認証と ID 解決を担う',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gl', title: 'Linux ホスト（realmd ＋ adcli ＋ SSSD）', icon: 'terminal', nodes: [
        { id: 'rl', title: 'realmd', detail: 'ドメイン探索と構成統括\nDNS SRV＋CLDAP 検出', icon: 'compass' },
        { id: 'ad', title: 'adcli', detail: 'コンピューター作成\nkeytab 生成・30日更新', icon: 'user-plus' },
        { id: 'ca', title: 'SSSD キャッシュ', detail: '/var/lib/sss/mc・db\n高速解決・オフライン保持', icon: 'database' },
        { id: 'ns', title: 'NSS／PAM 窓口', detail: 'libnss_sss（id 等）\npam_sss（SSH・認証）', icon: 'door-open' },
        { id: 'ss', title: 'SSSD デーモン', detail: 'AD プロバイダーで認証\n属性取得とキャッシュ', icon: 'cog' },
        { id: 'kt', title: '/etc/krb5.keytab', detail: 'HOST$・host/FQDN 鍵\nSSSD の SASL バインド用', icon: 'key-round' }] },
      { id: 'gd', title: 'AD DS（DC）', icon: 'server', nodes: [
        { id: 'dc1', title: 'DNS・CLDAP', detail: 'SRV レコード応答\nサイト・ドメイン情報', icon: 'globe' },
        { id: 'dc2', title: 'KDC・LDAP・SYSVOL', detail: 'TGT／TGS 発行\nユーザー属性・GPO', icon: 'server' },
        { id: 'dc3', title: 'コンピューター属性', detail: 'HOST$ の鍵と kvno\n30日ごとの自動更新', icon: 'database' }] }
    ], links: [
      { from: 'rl', to: 'ad', label: '参加指示', n: '1' }, { from: 'ad', to: 'dc1', label: '探索・作成' },
      { from: 'ns', to: 'ca', label: 'キャッシュ', bi: true, dash: true }, { from: 'ns', to: 'ss', label: '照会・認証', bi: true },
      { from: 'ss', to: 'dc2', label: '認証・照会', bi: true }, { from: 'ss', to: 'kt', label: '鍵参照', dash: true }, { from: 'kt', to: 'dc3', label: '鍵照合', bi: true }] }] },

  { id: '72-non-windows-integration-05', title: 'UID／GID マッピングの二方式と共有ストレージへの影響', message: 'SID ハッシュの動的マッピングと RFC 2307 属性は異なる数値 UID を返すので、混在を避ける',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'g1', title: '方式 A：動的マッピング\n（ldap_id_mapping = True）', icon: 'hash', nodes: [
        { id: 'a1', title: '入力：AD のオブジェクト SID', detail: 'Domain SID ＋ RID（例：1501）\nAD 側の POSIX 属性は不要' },
        { id: 'a2', title: '結果：決定的ハッシュで算出', detail: 'uid=544601501（linuser1）\ngid=544600513（domain users）' }] },
      { id: 'g3', title: '混在の禁止', icon: 'ban', nodes: [
        { id: 'w1', title: '共有ストレージでの所有者不整合', detail: '同じドメインの複数ホストで\n方式 A と方式 B を混ぜたり\n途中で切り替えたりすると、\n同一ユーザーの数値 UID が\n544601501 と 10051 に分裂し、\n共有ファイルの所有権と\n権限判定が崩れる（NFS）', tone: 'ng' }] },
      { id: 'g2', title: '方式 B：RFC 2307 属性\n（ldap_id_mapping = False）', icon: 'file-text', nodes: [
        { id: 'b1', title: '入力：AD の POSIX 属性', detail: 'uidNumber・gidNumber\nunixHomeDirectory・loginShell' },
        { id: 'b2', title: '結果：AD 登録値をそのまま採用', detail: 'uid=10051（linuser1）\ngid=10050（unix-ops）' }] }
    ], links: [{ from: 'a1', to: 'a2', label: 'スライス計算' }, { from: 'b1', to: 'b2', label: '属性読取' }, { from: 'a2', to: 'w1', dash: true }, { from: 'b2', to: 'w1', dash: true }] }] },

  { id: '72-non-windows-integration-06', title: 'サービス keytab の生成・配置とチケット復号の流れ', message: 'アカウントの鍵から作った keytab を配置し、チケットを SPN・kvno・暗号化の種類の一致でローカル復号する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ga', title: 'AD DS（KDC）', icon: 'server' }, { id: 'gm', title: '鍵の書き出し・配布', icon: 'package' }, { id: 'gc', title: 'クライアント', icon: 'monitor' }, { id: 'gs', title: '非 Windows サービス ホスト', icon: 'terminal' }],
      steps: [
        { id: 'a1', lane: 'ga', row: 0, title: 'サービス アカウント', detail: 'svc-linweb\nUPN／SPN：\nHTTP/linux01...' },
        { id: 'm1', lane: 'gm', row: 0, title: 'ktpass／\nmsktutil／adcli', detail: 'アカウント鍵から\n生成し安全な経路で\n配置' },
        { id: 's1', lane: 'gs', row: 0, title: '/etc/\nkrb5.http.keytab', detail: 'kvno=3・aes256-cts\nSPN：\nHTTP/linux01...' },
        { id: 'a2', lane: 'ga', row: 1, title: '暗号化の種類と\n鍵世代', detail: 'SupportedEncryption\nTypes = 24\n（AES128＋AES256）\nKeyVersionNumber = 3' },
        { id: 'a3', lane: 'ga', row: 2, title: 'TGS チケット発行', detail: '最新 kvno（3）の\nAES 鍵でチケット\n暗号化部分を生成' },
        { id: 'c1', lane: 'gc', row: 2, title: 'ブラウザ／curl 等', detail: 'KDC から TGS を\n取得し AP-REQ\n（SPNEGO）で提示' },
        { id: 's2', lane: 'gs', row: 2, title: 'GSSAPI\nローカル復号', detail: 'SPN・kvno・\n暗号化の種類を\nkeytab と照合して復号\n（DC 照会なしで検証）', tone: 'ok' }],
      links: [{ from: 'a1', to: 'm1', label: '鍵抽出', n: '1' }, { from: 'm1', to: 's1', label: '配置', n: '2' }, { from: 'a3', to: 'c1', label: 'TGS', n: '3' }, { from: 'c1', to: 's2', label: 'AP 提示', n: '4' }, { from: 's1', to: 's2', label: '鍵参照' }] }] },

  { id: '72-non-windows-integration-07', title: 'アプライアンスと OSS の LDAP バインド方式と保護要件', message: '平文 Simple Bind は署名強制で拒否されるため、LDAPS/StartTLS または SASL GSSAPI を選ぶ',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'g1', title: '1. 平文 Simple Bind\n（TCP 389）', icon: 'lock-open', nodes: [
        { id: 'a1', title: '機器／OSS', detail: 'DN＋パスワードを\n平文送信' },
        { id: 'a2', title: '保護なし', detail: '盗聴・改ざんの危険\n署名強制時は拒否', tone: 'ng' },
        { id: 'a3', title: 'DC の応答', detail: '診断ログ有効時に 2889\n署名強制時は拒否', tone: 'ng' }] },
      { id: 'g2', title: '2. LDAPS／StartTLS\n＋ Simple Bind', icon: 'lock', nodes: [
        { id: 'b1', title: '機器／OSS', detail: 'LDAPS 636／StartTLS 389\nDC 証明書を検証し Bind' },
        { id: 'b2', title: 'TLS 暗号化あり', detail: 'Simple Bind は CBT 非対象\n証明書失効・CA 信頼が必要', tone: 'ok' },
        { id: 'b3', title: 'DC の応答', detail: '署名要求を満たす\n広く互換性が高い', tone: 'ok' }] },
      { id: 'g3', title: '3. SASL GSSAPI\n（TCP 389）', icon: 'key-round', nodes: [
        { id: 'c1', title: 'Linux／SSSD 等', detail: 'TGT から ldap/DC の\nTGS を取得して Bind' },
        { id: 'c2', title: '署名・暗号化（SASL）', detail: '389 でも SASL で保護\n未署名の SASL は拒否', tone: 'ok' },
        { id: 'c3', title: 'DC の応答', detail: '署名要求を満たす\nTLS 未使用で CBT 対象外', tone: 'ok' }] },
      { id: 'g4', title: '4. LDAPS／StartTLS\n＋ SASL', icon: 'shield-check', nodes: [
        { id: 'd1', title: '機器／OSS', detail: 'TLS 確立後に\nSASL（GSSAPI／NTLM）\nで Bind' },
        { id: 'd2', title: 'CBT が必須', detail: 'CBT 未送信・不一致は拒否\n古いライブラリーは送れない', tone: 'ok' },
        { id: 'd3', title: 'DC の応答', detail: 'TLS 終端 LB 越しは\nCBT 不一致で失敗', tone: 'ng' }] }
    ], links: [{ from: 'a1', to: 'a2' }, { from: 'a2', to: 'a3' }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'c3' }, { from: 'd1', to: 'd2' }, { from: 'd2', to: 'd3' }] }] },

  { id: '72-non-windows-integration-08', title: 'SSSD の SID ハッシュによるスライス割り当てと RID 上限', message: 'Domain SID を MurmurHash3 でスライスに割り当てて RID を加算し、既定の幅200,000を超えると拡張が要る',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gm', title: 'SSSD の動的 ID マッピング計算（既定スライス幅：200,000）', icon: 'calculator', nodes: [
        { id: 's1', title: 'Domain SID', detail: '例：S-1-5-21-...\n（ドメイン固有部）', icon: 'fingerprint-pattern' },
        { id: 's2', title: 'MurmurHash3', detail: 'スライス番号を決定\n開始値 200,000〜\n全体幅 2,000,000,000', icon: 'hash' },
        { id: 's3', title: 'RID 加算の判定', detail: 'RID < 200,000 か？\n（既定 slice_size）', icon: 'circle-help' }] },
      { id: 'gr', title: '判定の結果', icon: 'git-branch', nodes: [
        { id: 'ok', title: '一次スライスで解決', detail: '例：544,600,000\n＋ RID 1501\n＝ 544,601,501', tone: 'ok' },
        { id: 'ng', title: '200,000 以上の場合', detail: '既定 1 スライス超過\n追加スライス割当や\n幅の拡張が必要', tone: 'ng' }] }
    ], links: [{ from: 's1', to: 's2', n: '1' }, { from: 's2', to: 's3', label: '基底値', n: '2' }, { from: 's3', to: 'ok', label: '範囲内' }, { from: 's3', to: 'ng', label: '超過' }] }] },

  { id: '72-non-windows-integration-09', title: 'Kerberos AES ソルトの導出と kvno 世代ずれの発生', message: 'ユーザーとコンピューターでソルトの導出規則が違い、ktpass /pass は kvno を進めて未更新ホストを失敗させる',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'gt', title: 'AD（MS-KILE）における AES 鍵のソルト導出', icon: 'key-round', nodes: [
        { id: 't1', title: 'ユーザー アカウント', detail: 'REALM（大文字）＋ sAMAccountName\nまたは UPN のユーザー部\n（UPN 変更でソルトが変化）', icon: 'user' },
        { id: 't2', title: 'コンピューター アカウント', detail: 'REALM（大文字）＋ "host" ＋\n小文字のホスト名（$ 除去）＋ドメイン名', icon: 'monitor' }] },
      { id: 'gb', title: 'ktpass /pass 実行で kvno ずれが起きる経路', icon: 'triangle-alert', nodes: [
        { id: 'b1', title: 'ktpass /pass 実行', detail: 'AD パスワードを再設定\nkvno が 2 → 3 へ増加' },
        { id: 'b2', title: 'KDC のチケット発行', detail: '最新 kvno=3 の鍵で\nTGS を暗号化' },
        { id: 'b3', title: '未更新ホストの keytab', detail: '旧 kvno=2 の鍵のまま\n復号に失敗（エラー 41）', tone: 'ng' }] }
    ], links: [{ from: 'b1', to: 'b2', label: 'AD 更新', n: '1' }, { from: 'b2', to: 'b3', label: '世代不一致', n: '2' }] }] },

  { id: '72-non-windows-integration-10', title: 'SSSD による AD グループポリシーのアクセス制御評価', message: 'SSSD は LDAP で適用 GPO を特定し、SYSVOL の GptTmpl.inf のログオン権を PAM サービスへ適用する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'gp', title: 'Linux ホスト（PAM ＋ SSSD）', icon: 'terminal' }, { id: 'gd', title: 'AD DS（DC）', icon: 'server' }],
      steps: [
        { id: 'p1', lane: 'gp', row: 0, title: 'PAM サービス', detail: 'sshd／login／su\n認証完了後に照会' },
        { id: 'p2', lane: 'gp', row: 1, title: 'SSSD Access Provider', detail: 'ad_gpo_access_control\n= enforcing（既定）' },
        { id: 'd1', lane: 'gd', row: 1, title: 'LDAP（GPC 照会）', detail: '対象 OU・サイトにリンクされた\nGPO 一覧と gPCFileSysPath' },
        { id: 'd2', lane: 'gd', row: 2, title: 'SMB SYSVOL（GPT 取得）', detail: 'GptTmpl.inf の特権定義\nSeRemoteInteractive\nLogonRight 等' },
        { id: 'p3', lane: 'gp', row: 2, title: '権利の対応付け評価', detail: 'sshd → RemoteInteractive\nlogin → Interactive\nDeny 優先で許可／拒否' },
        { id: 'p4', lane: 'gp', row: 3, title: 'ログオン結果', detail: '許可：シェル起動\n拒否：PAM 認証失敗', tone: 'ok' }],
      links: [{ from: 'p1', to: 'p2', label: '認可照会', n: '1' }, { from: 'p2', to: 'd1', label: 'LDAP', n: '2' }, { from: 'd1', to: 'd2', label: 'パス解決', n: '3' }, { from: 'd2', to: 'p3', label: 'SMB', n: '4' }, { from: 'p3', to: 'p4', label: '判定', n: '5' }] }] },

  { id: '72-non-windows-integration-11', title: '実機確認環境の構成と通信経路', message: 'DC、管理端末、ドメイン参加済み Linux の三台で、AD 属性・SSSD・keytab・GSSAPI の動作を確認する',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gw', title: 'Windows 側（管理・AD 基盤）', icon: 'server', nodes: [
        { id: 'cl', title: '管理端末（client01）', detail: 'PowerShell（AD モジュール）\nOpenSSH クライアントで接続', icon: 'monitor' },
        { id: 'dc', title: 'ドメイン コントローラー（dc01）', detail: 'Windows Server 2025\nAD DS・DNS・KDC・LDAP・NTP\nPOSIX 属性とサービス アカウント', icon: 'server' }] },
      { id: 'gl', title: '非 Windows 側（検証対象 Linux ホスト）', icon: 'terminal', nodes: [
        { id: 'op', title: '確認する操作と出力', detail: 'id（ON／OFF）・klist -ke\nkinit -k（HTTP keytab）・ldapwhoami', icon: 'terminal' },
        { id: 'ln', title: 'Linux メンバー（linux01）', detail: 'Debian Linux（ドメイン参加済み）\nrealmd・adcli・SSSD・krb5-user\nkrb5.keytab＋krb5.http.keytab', icon: 'terminal' }] }
    ], links: [{ from: 'dc', to: 'ln', label: 'Kerberos／LDAP', bi: true }, { from: 'cl', to: 'dc', label: 'AD 照会' }, { from: 'cl', to: 'op', label: 'SSH 実行' }, { from: 'ln', to: 'op', dash: true }] }] },

  { id: '72-non-windows-integration-12', title: '非 Windows 連携の障害切り分け手順（4段階の確認順）', message: 'DNS と時刻、鍵と暗号化の種類、ID とキャッシュ、LDAP と認可の4段階を下位の手順から順に切り分ける',
    blocks: [{ type: 'topology', gap: 50, groups: [
      { id: 'g1', title: '手順 1', icon: 'globe', nodes: [{ id: 'k1', title: 'DNS と時刻', detail: 'dig SRV _ldap._tcp\n_kerberos._tcp\nrdns = false 確認\nchronyc で 5分以内' }] },
      { id: 'g2', title: '手順 2', icon: 'key-round', nodes: [{ id: 'k2', title: '鍵と暗号化の種類', detail: 'klist -ke で kvno\nAD の kvno と比較\n暗号化の種類=24（AES）\nkinit -k で検証' }] },
      { id: 'g3', title: '手順 3', icon: 'user-check', nodes: [{ id: 'k3', title: 'ID とキャッシュ', detail: 'id・getent で解決\nldap_id_mapping\nsss_cache -E 実行\nPOSIX 属性確認' }] },
      { id: 'g4', title: '手順 4', icon: 'shield-check', nodes: [{ id: 'k4', title: 'LDAP と認可', detail: 'ldapwhoami GSSAPI\nLDAPS 証明書検証\nSSSD ログ・GPO\nDC 4768／4769／2889' }] }
    ], links: [{ from: 'k1', to: 'k2', n: '1' }, { from: 'k2', to: 'k3', n: '2' }, { from: 'k3', to: 'k4', n: '3' }] }],
    footer: '非 Windows 連携の障害切り分け：下位の手順から順に確認する', footerStrong: true }
];
