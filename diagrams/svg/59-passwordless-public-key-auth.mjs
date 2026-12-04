// 第59章 パスワードレスと公開鍵認証の図（svgfig の型による定義）。中身は diagrams/src/59-passwordless-public-key-auth.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '59-passwordless-public-key-auth-01', title: 'パスワード認証と公開鍵認証の検証対象の違い', message: 'パスワードは共有秘密を、公開鍵認証はハードウェアの秘密鍵の署名を検証する',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gp', title: 'パスワードによる Kerberos 認証', icon: 'key-round', nodes: [
        { id: 'p1', title: 'クライアント端末', detail: 'パスワード由来の鍵で\n時刻情報を暗号化', icon: 'monitor' },
        { id: 'p2', title: 'DC（KDC）', detail: 'AD の長期鍵で復号し\n一致を確認して発行', icon: S },
        { id: 'p3', title: '残るリスク', detail: 'フィッシングやハッシュ\n窃取でなりすまし可能', icon: 'triangle-alert', tone: 'ng' }] },
      { id: 'gk', title: '公開鍵によるパスワードレス認証（PKINIT 等）', icon: 'shield-check', nodes: [
        { id: 'k1', title: 'TPM／カード／FIDO2', detail: '秘密鍵はハードウェア内\nに留まり外部へ出ない', icon: 'cpu' },
        { id: 'k2', title: 'KDC／Entra ID', detail: '公開鍵や証明書で署名を\n検証して TGT を発行', icon: S },
        { id: 'k3', title: '標準 Kerberos 認可', detail: '発行後は通常の TGT＋PAC\nで AD リソースへアクセス', icon: 'badge-check', tone: 'ok' }] }
    ], links: [{ from: 'p1', to: 'p2', label: '共有鍵証明', n: '1' }, { from: 'p2', to: 'p3', label: '共有秘密の限界', dash: true }, { from: 'k1', to: 'k2', label: '公開鍵署名', n: '1' }, { from: 'k2', to: 'k3', label: 'TGT＋PAC', n: '2' }] }] },

  { id: '59-passwordless-public-key-auth-03', title: 'PKINIT 初期認証（AS 交換）の署名検証と鍵合意の流れ', message: '署名の検証から KDC 証明書の応答、DH 鍵合意、TGT＋PAC の発行へ進む',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント（端末＋秘密鍵）', icon: 'monitor' }, { id: 'd', title: 'DC（KDC）', icon: S }],
      steps: [
        { id: 'c1', lane: 'c', row: 0, title: 'PA-PK-AS-REQ 作成', detail: 'AuthPack を秘密鍵で署名し\n証明書と DH 公開値を送付' },
        { id: 'd1', lane: 'd', row: 0, title: '署名と信頼の検証', detail: '証明書チェーン／失効または\n登録済み公開鍵を確認' },
        { id: 'd2', lane: 'd', row: 1, title: 'KDC 証明書で署名応答', detail: 'Kerberos Auth 証明書で\nPA-PK-AS-REP に署名' },
        { id: 'c2', lane: 'c', row: 1, title: 'KDC 証明書と鍵検証', detail: 'KDC 証明書の EKU・SAN を\n検証し DH で応答鍵を導出' },
        { id: 'd3', lane: 'd', row: 2, title: 'TGT＋PAC を返却', detail: 'PAC と暗号化 NTOWF を\n応答鍵で保護して返却' },
        { id: 'c3', lane: 'c', row: 2, title: 'TGT＋PAC を復号', detail: '導出した応答鍵で復号し\n標準の TGS 要求へ進む', tone: 'ok' }],
      links: [{ from: 'c1', to: 'd1', label: 'AS_REQ（PA-PK-AS-REQ）', n: '1' }, { from: 'd1', to: 'd2' }, { from: 'd2', to: 'c2', label: 'AS_REP（PA-PK-AS-REP）', n: '2' }, { from: 'd2', to: 'd3' }, { from: 'c2', to: 'c3' }, { from: 'd3', to: 'c3', label: 'TGT＋PAC 受領', n: '3' }] }] },

  { id: '59-passwordless-public-key-auth-04', title: 'スマートカード ログオンの 4つの成立条件', message: 'EKU・NTAuthCertificates・CRL の到達性・強い証明書マッピングの 4つがそろうと成功する',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'g1', title: '4つの成立条件（1つでも欠けると拒否）', icon: 'list-checks', nodes: [
        { id: 'c1', title: '1. 証明書の EKU 要件', detail: 'Smart Card Logon\n（1.3.6.1.4.1.311.20.2.2）を持つ', icon: 'file-badge' },
        { id: 'c2', title: '2. NTAuthCertificates 登録', detail: '発行元 CA が CN=Public Key Services の\nNTAuthCertificates に含まれる', icon: 'folder-tree' },
        { id: 'c3', title: '3. CRL／OCSP の双方到達', detail: 'クライアントと DC の双方から\n失効情報を取得できる', icon: 'globe' },
        { id: 'c4', title: '4. 強い証明書マッピング', detail: 'SID 拡張または altSecurityIdentities の\n強い対応付け（第58章）を満たす', icon: 'link' }] },
      { id: 'g2', title: '検証結果', icon: 'shield-check', nodes: [
        { id: 'ok', title: 'PKINIT 成功', detail: 'KDC が TGT＋PAC 発行\n対話型サインイン完了', icon: 'circle-check', tone: 'ok' },
        { id: 'ng', title: 'PKINIT 拒否', detail: 'Event 19・29・39 等\nを記録しサインイン失敗', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'c4', to: 'ok', label: '全条件一致' }, { from: 'c4', to: 'ng', label: '条件欠落' }] }] },

  { id: '59-passwordless-public-key-auth-05', title: 'Windows Hello for Business の Key Trust と msDS-KeyCredentialLink の権限境界', message: 'NGC 鍵の登録と KDC の公開鍵照合、Key Admins と Shadow Credentials の関係を示す',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gt', title: 'クライアント端末', icon: 'monitor', nodes: [
        { id: 't1', title: 'TPM 2.0（NGC）', detail: 'PIN／生体で保護された\nRSA 2048 秘密鍵を生成', icon: 'cpu' },
        { id: 't2', title: '自己署名で要求', detail: '秘密鍵で署名した要求を\nDC（KDC）へ送信', icon: 'send' }] },
      { id: 'ga', title: 'AD DS（ユーザー属性）', icon: 'database', nodes: [
        { id: 'a1', title: '公開鍵属性', detail: 'msDS-KeyCredentialLink\n構文 2.5.5.7・複数値', icon: 'key-round' },
        { id: 'a2', title: 'KDC の公開鍵照合', detail: '登録済み公開鍵と一致を\n確認し CA 不要で発行', icon: S }] },
      { id: 'gs', title: '権限境界と攻撃面', icon: 'shield-alert', nodes: [
        { id: 's1', title: '正規の書き込み権限', detail: 'Key Admins（526）\nEnterprise Key（527）', icon: 'user-check', tone: 'ok' },
        { id: 's2', title: 'Shadow Credentials', detail: 'GenericWrite 等で鍵を\n不正登録（第59章）', icon: 'triangle-alert', tone: 'ng' }] }
    ], links: [{ from: 't1', to: 'a1', label: '鍵同期', n: '1' }, { from: 't2', to: 'a2', label: 'PKINIT', n: '2' }, { from: 'a1', to: 'a2', label: '参照' }, { from: 's1', to: 'a1', label: '書き込み' }, { from: 's2', to: 'a2', label: '不正鍵認証', dash: true }] }] },

  { id: '59-passwordless-public-key-auth-06', title: 'Cloud Kerberos Trust による WHfB と FIDO2 のオンプレミス認証', message: 'Entra ID の部分 TGT を、書き込み可能 DC で完全な TGT へ交換する',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'ge', title: 'Microsoft Entra ID', icon: 'cloud', nodes: [
        { id: 'e1', title: 'PRT＋部分 TGT\n発行', detail: 'krbtgt_AzureAD の\n鍵で SID のみの\nTGT を署名', icon: 'cloud' }] },
      { id: 'gc', title: 'クライアント端末', icon: 'monitor', nodes: [
        { id: 'c1', title: 'クラウドへ\nサインイン', detail: 'WHfB または FIDO2\nで Entra ID 認証\nを完了', icon: 'monitor' },
        { id: 'c2', title: '部分 TGT を提示', detail: '部分 TGT を使い\n書き込み可能 DC へ\n交換要求', icon: 'ticket' }] },
      { id: 'gd', title: 'AD DS（DC）', icon: S, nodes: [
        { id: 'd1', title: 'PRP 判定と交換', detail: 'AzureADKerberos\nの PRP を確認し\n完全 TGT 返却', icon: S }] },
      { id: 'gr', title: '社内リソースサーバー', icon: 'hard-drive', nodes: [
        { id: 'r1', title: 'Kerberos 接続', detail: 'サービス チケット\nを提示しファイル\n共有へ接続', icon: 'hard-drive', tone: 'ok' }] }
    ], links: [{ from: 'c1', to: 'e1', label: '部分 TGT', n: '1', bi: true }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'd1', label: 'TGT 交換', n: '2', bi: true }, { from: 'd1', to: 'r1', label: 'TGS 接続', n: '3' }] }] },

  { id: '59-passwordless-public-key-auth-07', title: 'PAC_CREDENTIAL_INFO による NTLM・DPAPI 互換と SCRIL の影響', message: 'KDC が暗号化 NTOWF を PAC に入れ、クライアント LSA が復号して互換利用する',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gk', title: 'DC（KDC）', icon: S, nodes: [
        { id: 'k1', title: 'AD から NTOWF 取得', detail: 'ユーザーの現在の NT\nハッシュを SAM から読出', icon: 'database' },
        { id: 'k2', title: 'PAC へ暗号化格納', detail: 'PKINIT 応答鍵で NTOWF\nを保護し PAC に格納', icon: 'lock-keyhole' }] },
      { id: 'gc', title: 'クライアント LSA', icon: 'monitor', nodes: [
        { id: 'c1', title: 'NTOWF を復号', detail: 'AS_REP 復号後に\nログオン セッション\n内へ NTOWF を展開', icon: 'key-round' }] },
      { id: 'ga', title: '後続の互換利用と制約', icon: 'shield-alert', nodes: [
        { id: 'a1', title: 'NTLM／DPAPI 互換', detail: 'NTLM 専用アプリ認証と\nDPAPI マスター鍵復号', icon: 'layers', tone: 'ok' },
        { id: 'a2', title: 'SCRIL 設定の影響', detail: '0x40000 で NT ハッシュ\nがランダム化され変化', icon: 'shuffle', tone: 'warn' }] }
    ], links: [{ from: 'k1', to: 'k2' }, { from: 'k2', to: 'c1', label: 'NTOWF', n: '1' }, { from: 'c1', to: 'a1', label: '互換利用', n: '2' }, { from: 'c1', to: 'a2', label: 'ハッシュ変化', dash: true }] }] },

  { id: '59-passwordless-public-key-auth-08', title: 'KEY_CREDENTIAL バイナリ構造（MS-ADTS 2.2.20）の主要エントリ', message: 'DN-Binary 属性に、Version 0x200 と TLV エントリが並んで格納される',
    blocks: [{ type: 'nest', boxes: [{ title: 'DN-Binary 値（構文 2.5.5.7）：B:<16進の桁数>:<16進データ>:<対象オブジェクト DN>', icon: 'binary', items: [
      [{ title: 'Version（4バイト）', detail: '0x00000200（Version 2）｜以降に TLV エントリが連続', icon: 'hash' }],
      [{ title: '0x01 KeyID（必須）', detail: '32バイト\nKeyMaterial の SHA-256' }, { title: '0x02 KeyHash（推奨）', detail: '32バイト\n後続エントリの SHA-256' }, { title: '0x03 KeyMaterial', detail: '可変長（必須）\nBCRYPT_RSAKEY_BLOB 等' }],
      [{ title: '0x04 KeyUsage（必須）', detail: '1バイト\nNGC（0x01）／FIDO（0x07）' }, { title: '0x07 CustomKeyInformation', detail: '2バイト以上\nTPM／保護属性フラグ' }, { title: '0x08／0x09 時刻（推奨）', detail: '各 8バイト FILETIME\n最終利用時刻と作成時刻' }]
    ] }] }] },

  { id: '59-passwordless-public-key-auth-09', title: 'PKINIT 鍵配送方式（DH 対 RSA）と PKINIT Freshness（RFC 8070）', message: 'WS2025 は DH だけを許可し、Freshness トークンでリプレイを防ぐ',
    blocks: [{ type: 'topology', gap: 80, groups: [
      { id: 'gd', title: '鍵合意方式の世代差（MS-PKCA）', icon: 'arrow-left-right', nodes: [
        { id: 'd1', title: 'Diffie-Hellman（DH）方式\n（現行標準）', detail: 'クライアントと KDC が一時 DH 鍵交換で\n応答鍵を合意。前方秘匿性を備える\nWindows Server 2025 では唯一の許可方式', icon: 'shield-check', tone: 'ok' },
        { id: 'd2', title: 'RSA 暗号化鍵配送\n（廃止・WS2025 拒否）', detail: 'KDC が応答鍵をクライアント公開鍵で\n直接 RSA 暗号化して返却する旧方式\nWS2025 KDC は KRB_ERROR_GENERIC で拒否', icon: 'ban', tone: 'ng' }] },
      { id: 'gf', title: 'PKINIT Freshness（RFC 8070）リプレイ防御', icon: 'timer', nodes: [
        { id: 'fr1', title: '1. KDC から Freshness トークン取得', detail: '事前認証エラー応答で KDC が\n一時トークン（PA_AS_FRESHNESS）を配布', icon: 'ticket' },
        { id: 'fr2', title: '2. AuthPack にトークンを含めて署名', detail: 'クライアントは取得直後のトークンを\nAuthPack へ埋め込み秘密鍵で署名', icon: 'pen-line' },
        { id: 'fr3', title: '3. 事前署名リプレイを遮断', detail: '盗んだスマートカードで事前に作っておいた\nAuthPack の使い回しを KDC が拒否', icon: 'shield-check', tone: 'ok' }] }
    ], links: [{ from: 'fr1', to: 'fr2' }, { from: 'fr2', to: 'fr3' }] }] },

  { id: '59-passwordless-public-key-auth-10', title: 'Authentication Mechanism Assurance（AMA）による OID から PAC SID への変換', message: '発行ポリシー OID を msDS-OIDToGroupLink で、PAC のグループ SID へ写像する',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'g1', title: 'PKINIT 時の AMA 判定と PAC への反映', icon: 'workflow', nodes: [
        { id: 'n1', title: '証明書の発行ポリシー', detail: 'スマートカード証明書に\n発行ポリシー OID を付与', icon: 'file-badge' },
        { id: 'n2', title: 'AD の OID リンク参照', detail: 'CN=OID 配下のオブジェクトで\nmsDS-OIDToGroupLink を解決', icon: 'link' },
        { id: 'n3', title: 'KDC が PAC へ追加', detail: '紐付くユニバーサル セキュリティ\nグループの SID を PAC に注入', icon: S },
        { id: 'n4', title: 'リソースサーバーで認可', detail: 'ファイル共有等の ACL が\nその SID の有無で許可を判定', icon: 'hard-drive', tone: 'ok' }] }
    ], links: [{ from: 'n1', to: 'n2', label: 'OID 抽出', n: '1' }, { from: 'n2', to: 'n3', label: 'SID 特定', n: '2' }, { from: 'n3', to: 'n4', label: 'PAC 提示', n: '3' }] }] },

  { id: '59-passwordless-public-key-auth-11', title: 'SCRIL（UF_SMARTCARD_REQUIRED）と NT ハッシュの自動更新', message: 'SCRIL 設定時はハッシュが 1回だけ変わり、WS2016+ DFL なら期限で自動置換される',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'g1', title: 'SCRIL 設定直後の挙動（既定）', icon: 'lock', nodes: [
        { id: 'a1', title: 'SCRIL 有効化（0x40000）', detail: 'userAccountControl に\nUF_SMARTCARD_REQUIRED 設定', icon: 'credit-card' },
        { id: 'a2', title: 'ランダム NT ハッシュ生成', detail: '利用者が知らない長い値で\nNT ハッシュを 1回書き換え', icon: 'shuffle' },
        { id: 'a3', title: '既定では無期限に残存', detail: '以後は自動更新されず\n窃取済みハッシュが残存', icon: 'triangle-alert', tone: 'ng' }] },
      { id: 'g2', title: 'WS2016+ DFL での自動更新有効化', icon: 'refresh-cw', nodes: [
        { id: 'b1', title: 'ドメイン属性を True へ', detail: 'ExpirePasswordsOnSmartCard\nOnlyAccounts = True', icon: 'toggle-right' },
        { id: 'b2', title: '最大有効期間を適用', detail: 'ドメイン ポリシー（60日等）\n到達でハッシュを期限切れ化', icon: 'clock' },
        { id: 'b3', title: '新ランダム値へ自動置換', detail: '旧 NT ハッシュを無効化し\nPass-the-Hash の悪用を防止', icon: 'shield-check', tone: 'ok' }] }
    ], links: [{ from: 'a1', to: 'a2', n: '1' }, { from: 'a2', to: 'a3', n: '2' }, { from: 'b1', to: 'b2', n: '1' }, { from: 'b2', to: 'b3', n: '2' }] }] },

  { id: '59-passwordless-public-key-auth-12', title: '実機確認環境の構成と役割分担', message: '第4部の実機確認は、ドメイン コントローラーとクライアント端末の 2台で行う',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gd', title: '実機確認環境（ad.example.com）\nDC', icon: S, nodes: [{ id: 'dc', title: 'ドメイン コントローラー', detail: 'Windows Server 2025\nKDC Event 19・29\nKDC 証明書・SCRIL 比較', icon: S }] },
      { id: 'gc', title: '実機確認環境（ad.example.com）\nクライアント', icon: 'monitor', nodes: [{ id: 'cl', title: 'クライアント端末', detail: 'Windows 11\ndsregcmd /status\nSCardSvr サービス\nScPolicySvc サービス', icon: 'monitor' }] }
    ], links: [{ from: 'dc', to: 'cl', label: 'PKINIT / 認証確認', bi: true }] }] }
];
