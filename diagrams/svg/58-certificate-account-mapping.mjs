// 第58章 証明書とアカウントの対応付けの図（svgfig の型による定義）。中身は diagrams/src/58-certificate-account-mapping.mjs と同じ。
export const figures = [
  { id: '58-certificate-account-mapping-03', title: '信頼とアカウントの2つの判断で主体が決まり、認可が続く', message: '証明書の信頼とアカウントの対応付けは別の判断で、どちらも満たして主体が決まる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'ga', title: '提示', icon: 'file-badge', nodes: [{ id: 'pres', title: '提示した資格情報', detail: '証明書と\n鍵の保有証明' }] },
      { id: 'gb', title: '2つの別の判断', icon: 'scale', nodes: [
        { id: 'trust', title: '証明書の信頼', detail: 'チェーン・用途\n期限・失効' },
        { id: 'map', title: 'アカウントの対応付け', detail: 'SID・Serial\n鍵の一致' }] },
      { id: 'gc', title: '主体と認可', icon: 'user-check', nodes: [
        { id: 'who', title: '認証された主体', detail: 'ADアカウントと\n利用条件' },
        { id: 'res', title: 'リソースの認可', detail: 'トークン・ACL\nポリシー' }] }
    ], links: [{ from: 'pres', to: 'trust', label: '信頼の判断' }, { from: 'pres', to: 'map', label: '対応付けの判断' }, { from: 'trust', to: 'who', label: '必要条件' }, { from: 'map', to: 'who', label: '必要条件' }, { from: 'who', to: 'res', label: '認可' }] }],
    footer: '失敗した判断が分かれば、調べる対象を絞れる：鍵、信頼、対応付け、アカウント、認可のどれかに絞り込める', footerStrong: true },

  { id: '58-certificate-account-mapping-01', title: 'PKINIT と証明書 S4U の経路', message: 'PKINIT はクライアントが KDC へ直接送り、TLS は Schannel が KDC へ証明書 S4U を要求する',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gt', title: 'TLS の側', icon: 'monitor', nodes: [
        { id: 'tls', title: 'TLS\nクライアント', detail: 'クライアント証明書を\n提示する' }] },
      { id: 'app', title: 'アプリケーションサーバー', icon: 'server', nodes: [
        { id: 'sch', title: 'Schannel', detail: 'Windowsアカウントへの\n対応付けを要求' }] },
      { id: 'dc', title: 'PKINIT クライアントと DC', icon: 'server', nodes: [
        { id: 'pk', title: 'PKINIT\nクライアント', detail: '証明書と\n秘密鍵で証明' },
        { id: 'kdc', title: 'KDC', detail: 'PKINITと証明書S4Uの\n要求を受ける\n候補を探し\n対応付けの強さを確認' },
        { id: 'ad', title: 'AD アカウント', detail: 'SID・明示的な対応付け・鍵' }] }
    ], links: [{ from: 'tls', to: 'sch', label: 'TLS接続', n: 1 }, { from: 'sch', to: 'kdc', label: '証明書S4U', n: 2 }, { from: 'pk', to: 'kdc', label: 'PKINIT（AS交換）' }, { from: 'kdc', to: 'ad', label: 'ADの情報と比較', dash: true }] }],
    footer: '証明書の発行は事前の別工程：ここでは認証で使う2つの経路を比べる', footerStrong: true },

  { id: '58-certificate-account-mapping-05', title: 'KDC が候補アカウントを探す順序', message: 'KDC は cname で探し、見つからず NT-X500-PRINCIPAL なら明示的な対応付けで探す',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'g1', title: '① アカウントを探す', icon: 'search', nodes: [
        { id: 'c1', title: 'cname で探す', detail: 'AS要求に書かれた\nクライアント名' },
        { id: 'x1', title: '明示的な対応付け', detail: 'altSecurityIdentities\n（見つからず、名前の種類が\nNT-X500-PRINCIPALのとき）' },
        { id: 'unk', title: 'KDC_ERR_C_\nPRINCIPAL_UNKNOWN', tone: 'ng' }] },
      { id: 'g2', title: '候補', icon: 'user', nodes: [
        { id: 'cand', title: '候補アカウント', detail: 'cnameまたは\n明示的な対応付けで\n見つかったアカウント' }] },
      { id: 'g3', title: '② 証明書の名前で確かめる', icon: 'badge-check', nodes: [
        { id: 'u1', title: 'SAN の DNSName で\n確かめる', detail: 'コンピューターや\nDCのアカウント' },
        { id: 'd', title: 'WT・ST の\nビットが立つか', icon: 'circle-help' },
        { id: 'u2', title: 'SAN の UPNName で\n確かめる', detail: '次に明示的な対応付けでも\n確かめる' }] }
    ], links: [{ from: 'c1', to: 'x1', label: '見つからない' }, { from: 'x1', to: 'unk', label: '見つからない' }, { from: 'c1', to: 'cand', label: '見つかった' }, { from: 'x1', to: 'cand', label: '見つかった' },
      { from: 'cand', to: 'd' }, { from: 'd', to: 'u1', label: '立つ' }, { from: 'd', to: 'u2', label: 'どちらも立たない' }] }] },

  { id: '58-certificate-account-mapping-06', title: '弱い対応付けと強い対応付けの分類', message: '名前に基づく対応付けは弱く、再利用できない識別子に基づくものは強い',
    blocks: [{ type: 'grid', groups: [
      { title: '弱い（名前やメールアドレスに基づく）', tone: 'weak', cols: 4, rowHeight: 120, items: [
        { name: 'SANの\nUPN・DNSName', detail: '名前は変更・\n再利用できる', icon: 'at-sign' }, { name: 'Issuerと\nSubject', detail: '同じ名前の別証明書を\n区別しない', icon: 'file-text' },
        { name: 'Subjectのみ', detail: '発行者や鍵を\n固定しない', icon: 'user' }, { name: 'RFC822メール', detail: 'アドレスを\n再利用できる', icon: 'mail' }] },
      { title: '強い（再利用できない識別子に基づく）', tone: 'ok', cols: 3, rowHeight: 120, items: [
        { name: 'IssuerとSerial', detail: '特定の証明書を\n固定する', icon: 'hash' }, { name: 'SKI', detail: '証明書の鍵識別値', icon: 'fingerprint-pattern' }, { name: '公開鍵ハッシュ', detail: 'SHA-1で公開鍵を識別', icon: 'key-round' },
        { name: '証明書のSID', detail: '対象アカウントの\nobjectSidと一致', icon: 'shield-check' }, { name: 'Key Trust', detail: '登録済みの公開鍵と\n一致', icon: 'key-round' }, { name: 'IssuerとSID', detail: '発行者とSIDを固定\n（OSと更新の条件付き）', icon: 'badge-check' }] }
    ] }],
    footer: '弱い分類は候補を見つける手掛かりで、認証を許す根拠にはならない\n強い分類は識別情報を固定するが、登録するときの本人確認は別に必要', footerStrong: true },

  { id: '58-certificate-account-mapping-02', title: '発行時 SID と認証時 SID の比較', message: '発行時に証明書へ入れた SID を、認証時に候補アカウントの現在の objectSid と比べる',
    blocks: [{ type: 'topology',     gap: 200, groups: [
      { id: 'gi', title: '発行時（Enterprise CA）', icon: 'badge-check', nodes: [
        { id: 'ad', title: 'AD オブジェクト', detail: '対象のobjectSid' },
        { id: 'ca', title: 'Enterprise CA', detail: '対象情報を構築し\nSID拡張を加えて署名' },
        { id: 'nw', title: '発行済みの証明書', detail: 'AD CSの更新で\nSIDは追加されない' }] },
      { id: 'gm', title: '比べる2つの SID', icon: 'scale', nodes: [
        { id: 'cert', title: '署名済み証明書', detail: 'SID拡張を含む\n発行後は不変' },
        { id: 'cand', title: '候補アカウント', detail: '現在のobjectSid' }] },
      { id: 'gv', title: '認証時（KDC）', icon: 'server', nodes: [
        { id: 'ok', title: '強い対応付け', detail: '認証へ進む', tone: 'ok' },
        { id: 'cmp', title: 'SID を比較', icon: 'circle-help' },
        { id: 'ng', title: '認証を拒否', detail: 'イベント41', tone: 'ng' }] }
    ], links: [{ from: 'ca', to: 'ad', label: 'SIDを取得', n: 1 }, { from: 'ca', to: 'cert', label: '発行', n: 2 }, { from: 'cert', to: 'cmp', label: '証明書SID', n: 3 }, { from: 'cand', to: 'cmp', label: '現在のobjectSid', n: 4 }, { from: 'cmp', to: 'ok', label: '一致' }, { from: 'cmp', to: 'ng', label: '不一致' }] }] },

  { id: '58-certificate-account-mapping-07', title: 'SID 拡張の構造', message: 'SID 拡張は OID と critical、DER の値からなり、値に対象の objectSid が入る',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ext', title: 'SID 拡張（証明書の拡張の1つ）\n└ 値：OtherName 構造（DER）', icon: 'file-text', nodes: [
        { id: 'oid', title: '拡張の OID', detail: '1.3.6.1.4.1.311.25.2' },
        { id: 'crit', title: 'critical', detail: 'FALSE' },
        { id: 'oid2', title: 'SID 識別 OID', detail: '1.3.6.1.4.1.311.25.2.1' },
        { id: 'oct', title: 'OCTET STRING', detail: '対象のobjectSidの文字列' }] },
      { id: 'ex', title: '各欄の説明', icon: 'book-open', nodes: [
        { id: 'e1', title: 'MS-WCCE での名前', detail: 'szOID_NTDS_CA_SECURITY_EXT' },
        { id: 'e2', title: 'FALSE（non-critical）', detail: 'SIDを理解しない検証者は、\n証明書をそのまま扱える場合がある\nKDCは認証の入力にする' },
        { id: 'e3', title: 'SID を表す識別 OID', detail: 'OtherName構造の中に入る' },
        { id: 'e4', title: 'OCTET STRING の中身', detail: '対象のobjectSidを文字列の形で入れる\n対象者のSIDで、CAや運用者のSIDではない' }] }
    ], links: [{ from: 'oid', to: 'e1', dash: true }, { from: 'crit', to: 'e2', dash: true }, { from: 'oid2', to: 'e3', dash: true }, { from: 'oct', to: 'e4', dash: true }] }] },

  { id: '58-certificate-account-mapping-08', title: 'CA が SID 拡張を加える条件', message: '抑止フラグがなく、申請者が Subject を供給しないときだけ、CA が SID 拡張を加える',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'g1', title: '証明書の申請', icon: 'file-input', nodes: [
        { id: 'qc', title: '拡張を抑止する\nフラグがあるか', icon: 'circle-help' },
        { id: 'qa', title: '申請者が\nSubject を供給', icon: 'circle-help' }] },
      { id: 'g2', title: '結果', icon: 'flag', nodes: [
        { id: 'none', title: 'SID 拡張なし', detail: 'msPKI-Enrollment-Flagの\n0x00080000が立っている', tone: 'ng' },
        { id: 'add', title: 'SID 拡張を加える', detail: 'CAがADからobjectSidを\n取り出して入れる', tone: 'ok' },
        { id: 'sup', title: '要求の SID 拡張を使う', detail: '要求にあれば加える\nなければSIDは入らない', tone: 'warn' }] }
    ], links: [{ from: 'qc', to: 'none', label: 'ある' }, { from: 'qc', to: 'qa', label: 'ない' }, { from: 'qa', to: 'add', label: 'いいえ' }, { from: 'qa', to: 'sup', label: 'はい' }] }],
    footer: '第三者 CA・Standalone CA・管理製品の代理発行：Enterprise CA の既定の SID 拡張は及ばない\nCA のベンダー対応か、別の強い対応付けが必要', footerStrong: true },

  { id: '58-certificate-account-mapping-09', title: 'KDC が証明書を結び付ける判定の流れ', message: '強い明示的な対応付けがなければ、証明書の SID を候補の objectSid と比べる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'kg', title: 'KDC が証明書と候補アカウントを\n結び付ける判定', icon: 'server', nodes: [
        { id: 'q1', title: '強い明示的な\n対応付けが成立', icon: 'circle-help' },
        { id: 'q2', title: '証明書に\nSID があるか', icon: 'circle-help' },
        { id: 'q3', title: '証明書の SID が\n一致するか', icon: 'circle-help' }] },
      { id: 'gr', title: '結果', icon: 'flag', nodes: [
        { id: 'o1', title: '明示的な対応付け', detail: 'その値で結び付ける', tone: 'ok' },
        { id: 'r2', title: '強い対応付けなし', detail: '強制モードでは拒否\nイベント39', tone: 'ng' },
        { id: 'o3', title: 'SID で結び付ける', detail: '強い対応付け', tone: 'ok' },
        { id: 'r3', title: 'SID が不一致', detail: 'KDC_ERR_CERTIFICATE_\nMISMATCH（イベント41）', tone: 'ng' }] }
    ], links: [{ from: 'q1', to: 'o1', label: 'はい' }, { from: 'q1', to: 'q2', label: 'いいえ' }, { from: 'q2', to: 'r2', label: 'ない' }, { from: 'q2', to: 'q3', label: 'ある' }, { from: 'q3', to: 'o3', label: '一致' }, { from: 'q3', to: 'r3', label: '不一致' }] }],
    footer: '前段で候補が見つからない場合：KDC_ERR_C_PRINCIPAL_UNKNOWN', footerStrong: true },

  { id: '58-certificate-account-mapping-10', title: '複数値属性への追加・削除・置換', message: '-Add と -Remove は指定した値だけを変え、-Replace は別用途の値も消す',
    blocks: [{ type: 'matrix', labelWidth: 180, rowHeight: 80, columns: [{ title: '-Add', icon: 'plus' }, { title: '-Remove', icon: 'minus' }, { title: '-Replace', icon: 'replace' }],
      rows: [
        { title: '操作', cells: ['新証明書の値を足す', '旧証明書の値を外す', '新しい値に置き換える'] },
        { title: '操作前の値', cells: ['旧証明書の値\n別用途の値', '旧証明書の値\n別用途の値', '旧証明書の値\n別用途の値'] },
        { title: '操作後の値', cells: [{ title: '旧証明書の値', detail: '別用途の値\n新証明書の値', tone: 'ok' }, { title: '別用途の値', detail: '旧証明書の値は外れる', tone: 'ok' }, { title: '新証明書の値', detail: '別用途の値が消える', tone: 'ng' }] }] }] },

  { id: '58-certificate-account-mapping-11', title: '表示された Issuer と Serial から登録値へ', message: 'Issuer は RDN の順を、Serial はバイト単位の順を逆にして、1つの値につなぐ',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gi', title: 'Issuer（RDN の並び）', icon: 'list', nodes: [
        { id: 'ia', title: 'CN=Demo-Issuing-CA,\nDC=ad,DC=example,DC=com', detail: '証明書の表示にあるIssuer' },
        { id: 'ib', title: 'DC=com,DC=example,\nDC=ad,CN=Demo-Issuing-CA', detail: '対応付けの表現（RDNの順が逆）' }] },
      { id: 'gf', title: '登録値', icon: 'file-input', nodes: [
        { id: 'fin', title: 'X509:<I>DC=com,\nDC=example,DC=ad,\nCN=Demo-Issuing-CA\n<SR>C3B2107A', detail: 'altSecurityIdentitiesに入れる形\n（説明用の架空の値）', tone: 'ok' }] },
      { id: 'gs', title: 'Serial（バイトの並び）', icon: 'hash', nodes: [
        { id: 'sa', title: '7A 10 B2 C3', detail: '表示されたSerial' },
        { id: 'sb', title: 'C3 B2 10 7A', detail: '16進数字を1文字ずつは\n反転しない' }] }
    ], links: [{ from: 'ia', to: 'ib', label: 'RDNの順を逆にする' }, { from: 'sa', to: 'sb', label: 'バイト単位で逆にする' }, { from: 'ib', to: 'fin', label: '<I>' }, { from: 'sb', to: 'fin', label: '<SR>' }] }] },

  { id: '58-certificate-account-mapping-12', title: 'Thumbprint・公開鍵ハッシュ・SKI の違い', message: '証明書のどの部分から、Thumbprint、公開鍵ハッシュ、SKI ができるかが違う',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'gc', title: '証明書', icon: 'file-badge', nodes: [
        { id: 'cert', title: '証明書', detail: '公開鍵\nSKI拡張\n有効期間\nSerial\nその他の拡張\nCA署名' }] },
      { id: 'go', title: 'ハッシュにする部分', icon: 'scissors', nodes: [
        { id: 'o1', title: '証明書全体', detail: '期間・Serial・拡張・\nCA署名まで含む' },
        { id: 'o2', title: '公開鍵', detail: '算出対象は公開資料に\n明示がない' },
        { id: 'o3', title: 'SKI 拡張の値', detail: '発行CAが入れた値' }] },
      { id: 'gv', title: 'できる値', icon: 'hash', nodes: [
        { id: 'v1', title: 'Thumbprint（拇印）', detail: '証明書全体のハッシュ\n更新で値が変わる' },
        { id: 'v2', title: '公開鍵のハッシュとされる値', detail: 'X509:<SHA1-PUKEY>\n鍵を再利用した更新では\n値が続くと考えられる' },
        { id: 'v3', title: 'SKI', detail: 'X509:<SKI>\n公開鍵のSHA-1と\n同じとは限らない' }] }
    ], links: [{ from: 'cert', to: 'o1' }, { from: 'cert', to: 'o2' }, { from: 'cert', to: 'o3' }, { from: 'o1', to: 'v1', label: 'ハッシュ' }, { from: 'o2', to: 'v2', label: 'SHA-1 とされる' }, { from: 'o3', to: 'v3', label: '拡張の値' }] }] },

  { id: '58-certificate-account-mapping-18', title: 'Schannel の CertificateMappingMethods の既定値', message: '以前の 0x1F から現在の既定 0x18 へ。弱い3つの方法が無効になり、強い2つだけが残る',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'go', title: '以前の値', icon: 'history', nodes: [
        { id: 'r0', title: '以前の値 0x1F', detail: 'すべての方法が有効', icon: 'list-checks' },
        { id: 'a0', title: 'Subject/Issuer', detail: '0x0001　有効（弱い方法）' }, { id: 'a1', title: 'Issuer', detail: '0x0002　有効（弱い方法）' }, { id: 'a2', title: 'UPN', detail: '0x0004　有効（弱い方法）' },
        { id: 'c0', title: 'S4U2Self', detail: '0x0008　有効（強い方法）' }, { id: 'c1', title: 'S4U2Self explicit', detail: '0x0010　有効（強い方法）' }] },
      { id: 'gn', title: '現在の既定', icon: 'shield-check', nodes: [
        { id: 'r1', title: '現在の既定 0x18', detail: '0x0008と0x0010の和', icon: 'list-checks' },
        { id: 'b0', title: 'Subject/Issuer', detail: '0x0001　無効（弱い方法）', tone: 'ng' }, { id: 'b1', title: 'Issuer', detail: '0x0002　無効（弱い方法）', tone: 'ng' }, { id: 'b2', title: 'UPN', detail: '0x0004　無効（弱い方法）', tone: 'ng' },
        { id: 'd0', title: 'S4U2Self', detail: '0x0008　有効（強い方法）', tone: 'ok' }, { id: 'd1', title: 'S4U2Self explicit', detail: '0x0010　有効（強い方法）', tone: 'ok' }] }
    ], links: [{ from: 'r0', to: 'r1', label: '変更' }] }] },

  { id: '58-certificate-account-mapping-14', title: 'だれがだれの証明書を何のために調べるか', message: 'LDAPS、クライアント証明書の認証、EAP-TLS で、調べる側と調べる内容が違う',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gc', title: '調べる側（上の2つ）と端末', icon: 'monitor', nodes: [
        { id: 'c1', title: 'クライアント', detail: 'サーバー証明書を検証' },
        { id: 'c2', title: 'クライアント', detail: 'クライアント証明書を提示' },
        { id: 'c3', title: '端末', detail: '無線LANやVPNの接続' }] },
      { id: 'gs', title: '相手のサーバー', icon: 'server', nodes: [
        { id: 's1', title: 'DC', detail: 'LDAPSのサーバー' },
        { id: 's2', title: 'サーバー側', detail: 'Schannel・KDC' },
        { id: 's3', title: 'NPS', detail: 'RADIUSサーバー' }] },
      { id: 'gj', title: '調べる内容', icon: 'list-checks', nodes: [
        { id: 'j1', title: 'クライアントが調べる', detail: 'サーバー名・用途・チェーン\n期間・失効\nSID拡張は要らない' },
        { id: 'j2', title: 'サーバー側が調べる', detail: '証明書の信頼\nADアカウントへの対応付け' },
        { id: 'j3', title: '向きが逆の2つの判断', detail: '端末は認証サーバーの\n証明書を信頼するか\nサーバー側は端末の証明書を\nADアカウントへ対応付けるか' }] }
    ], links: [{ from: 's1', to: 'c1', label: 'サーバー証明書' }, { from: 'c2', to: 's2', label: 'クライアント証明書' }, { from: 's3', to: 'c3', label: 'サーバー証明書', dy: -14 }, { from: 'c3', to: 's3', label: '端末の証明書', dy: 14 },
      { from: 's1', to: 'j1', dash: true }, { from: 's2', to: 'j2', dash: true }, { from: 's3', to: 'j3', dash: true }] }] },

  { id: '58-certificate-account-mapping-15', title: '同じ名前で作り直したアカウントの SID', message: '同じ名前で作り直すと新しい SID になり、旧アカウント向けの証明書は拒否される',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gc', title: '証明書', icon: 'file-badge', nodes: [
        { id: 'cert', title: '旧アカウントに\n発行した証明書', detail: 'SID拡張には\n…-1311 が入っている' }] },
      { id: 'ga', title: 'アカウント', icon: 'users', nodes: [
        { id: 'old', title: '削除前のアカウント', detail: '名前: sales02\nSID: …-1311\n証明書のSIDと一致', tone: 'ok' },
        { id: 'new', title: '作り直したアカウント', detail: '名前: sales02\nSID: …-1312\nイベント41で拒否', tone: 'ng' }] }
    ], links: [{ from: 'cert', to: 'old', label: '一致' }, { from: 'cert', to: 'new', label: '不一致' }, { from: 'old', to: 'new', label: '削除して同名で作り直す' }] }],
    footer: '名前と UPN は同じ：SID は新しくなる', footerStrong: true },

  { id: '58-certificate-account-mapping-04', title: '強い対応付けがないときの KDC の判定（互換モードは2025年9月より前の動作）', message: 'KDC は強い対応付けか SID の一致を確かめ、なければ強制モードの値で判定する',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gr', title: '結果', icon: 'flag', nodes: [
        { id: 'ok', title: '許可', detail: '強い対応付けあり', tone: 'ok' },
        { id: 'deny39', title: '拒否', detail: 'イベント39（エラー）', tone: 'ng' }] },
      { id: 'kdcg', title: 'KDC が証明書で\n認証要求を受けたとき', icon: 'server', nodes: [
        { id: 'd1', title: '強い対応付けまたは\nSID 一致', icon: 'circle-help' },
        { id: 'd2', title: 'KDC の\n強制モード', icon: 'circle-help' }] },
      { id: 'mig', title: '互換モード\n（移行期間）', icon: 'clock', nodes: [
        { id: 'warn', title: '許可と警告', detail: 'イベント39（警告）', tone: 'warn' },
        { id: 'd3', title: 'アカウントが\n証明書より古い', icon: 'circle-help' },
        { id: 'deny40', title: '拒否', detail: 'イベント40（エラー）', tone: 'ng' }] }
    ], links: [{ from: 'd1', to: 'ok', label: 'ある' }, { from: 'd1', to: 'd2', label: 'ない' }, { from: 'd2', to: 'deny39', label: '値2 Full Enforcement' }, { from: 'd2', to: 'd3', label: '値1 互換' }, { from: 'd3', to: 'warn', label: 'はい' }, { from: 'd3', to: 'deny40', label: 'いいえ' }] }],
    footer: '値0（Disabled）：2023年4月11日の更新以降は設定が無視される', footerStrong: true },

  { id: '58-certificate-account-mapping-17', title: 'KB5014754 の主な時点', message: 'KB5014754 の主な時点を上から下へ並べ、その時点の変更を示す',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'p1', title: 'Full Enforcement が既定になる前', icon: 'calendar', nodes: [
        { id: 'm0', title: '2022年5月10日', detail: 'SID拡張・監査・\n互換モードの導入' },
        { id: 'm1', title: '2023年4月11日', detail: 'Disabledモード\n（値0）の設定を\n無視する' },
        { id: 'm2', title: '2024年2月13日以降', detail: '対応クライアントの\nADUCが強い\nIssuer/Serialを選ぶ' }] },
      { id: 'p2', title: 'Full Enforcement が既定になった後', icon: 'calendar-check', nodes: [
        { id: 'm3', title: '2025年2月11日', detail: 'Full Enforcementへ\n既定を移行', tone: 'warn' },
        { id: 'm4', title: '2025年9月9日以降', detail: '戻し設定が\nサポート対象外', tone: 'ng' },
        { id: 'm5', title: '2026年12月1日', detail: '本書の適用日\n強い対応付けを\n前提に設計', tone: 'ok' }] }
    ], links: [{ from: 'm0', to: 'm1' }, { from: 'm1', to: 'm2' }, { from: 'm3', to: 'm4' }, { from: 'm4', to: 'm5' }] }] },

  { id: '58-certificate-account-mapping-13', title: 'Key Trust が信頼の根拠にするもの', message: 'KDC は名前と鍵の両方でアカウントを探し、別のアカウントなら拒否する',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gc', weight: 0.7, title: 'クライアント', icon: 'monitor', nodes: [
        { id: 'cl', title: 'クライアント', detail: '登録した鍵で署名' }] },
      { id: 'dc', weight: 1.3, title: 'DC', icon: 'server', nodes: [
        { id: 'acct', title: 'AD アカウント', detail: 'msDS-KeyCredentialLink\n（登録済みの公開鍵）' },
        { id: 'kdc', title: 'KDC', detail: '鍵で署名された\n要求を受ける\n名前と鍵で\nアカウントを探す' },
        { id: 'mm', title: 'KDC_ERR_CLIENT_\nNAME_MISMATCH', detail: '名前のアカウントと\n鍵のアカウントが違う', tone: 'ng' },
        { id: 'nt', title: 'CA チェーンの信頼は\n必須ではない', detail: 'Key Trustの経路だけの例外\n信頼の根拠は登録済みの鍵', tone: 'warn' }] }
    ], links: [{ from: 'cl', to: 'kdc', label: '鍵で署名', n: 1, dy: -14 }, { from: 'kdc', to: 'cl', label: 'DC証明書', n: 2, dy: 14 },
      { from: 'kdc', to: 'acct', label: '名前', n: 3, dx: -60 }, { from: 'kdc', to: 'acct', label: '鍵', n: 4, dx: 60 }, { from: 'kdc', to: 'mm', label: '違えば拒否' }] }] },

  { id: '58-certificate-account-mapping-16', title: '対応付けの失敗で記録が残る場所', message: 'クライアントと DC のログを突き合わせ、証明書は CA の発行記録と結び付ける',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'gs', title: '要求した側', icon: 'monitor', nodes: [
        { id: 'cl', title: 'クライアント', detail: 'Security-Kerberos\nOperational ログ' },
        { id: 'app', title: 'アプリケーション\nサーバー', detail: '要求元の\n関連イベント' }] },
      { id: 'gd', title: 'DC', icon: 'server', nodes: [
        { id: 'dc', title: 'DC の System ログ', detail: 'イベント39・40・41\n対象のユーザー\n証明書のSubject\nIssuer・Serial Number\nThumbprint' }] },
      { id: 'gc', title: 'CA', icon: 'badge-check', nodes: [
        { id: 'ca', title: 'CA', detail: 'Request ID\n発行レコード' }] }
    ], links: [{ from: 'cl', to: 'dc', label: 'PKINIT' }, { from: 'app', to: 'dc', label: '証明書S4U' }, { from: 'dc', to: 'ca', label: '発行記録', dash: true }] }],
    footer: '一か所の記録だけで判断しない：同じ要求の記録を結び付けて読む', footerStrong: true },

  { id: '58-certificate-account-mapping-19', title: '読み取りだけで進める診断の順序', message: '提示された証明書を固定し、経路と DC、イベント、候補アカウント、チェーンの順に調べる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '証明書を\n固定する', detail: 'certutil -dump\nで項目を読む' }, { title: '経路と DC を\n特定する', detail: 'PKINITかS4Uか\n処理したDC' },
      { title: 'イベントを\n読む', detail: 'SystemログのID\n39・40・41' }, { title: 'アカウントと\n見比べる', detail: 'objectSidと\naltSecurityIdentities' },
      { title: 'チェーンと\n失効を調べる', detail: 'certutil -verify\n-urlfetch', tone: 'ok' }] },
      { type: 'grid', groups: [{ title: '診断の注意', cols: 2, rowHeight: 150, items: [
        { name: '読み取りだけで行う', detail: '権限を持つ担当者が、承認された環境で使う\nPFXは集めず、秘密鍵を調査メールへ添付しない\n出力に識別情報が含まれるので、取得情報を保護する', icon: 'eye' },
        { name: 'イベントが0件でも、\n失敗がなかったとは限らない', detail: '別のDCが処理した場合\nログを読む権限が足りない場合\nログそのものがない場合と見分けてから判断する', icon: 'triangle-alert' }] }] }] }
];
