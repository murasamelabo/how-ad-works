// 第18章 LDAPのセキュリティの図（svgfig の型による定義）。中身は diagrams/src/18-ldap-security.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '18-ldap-security-04', title: '通信路の3つの脅威と対策', message: '経路上の第三者は読む・書き換える・中継する。どの保護も効くのは一部の脅威だけ',
    blocks: [{ type: 'topology', groups: [
      { id: 'ag', title: '経路上の第三者', icon: 'user-round-x', nodes: [{ id: 'att', title: '経路上の第三者', detail: 'クライアントと DC の間の通信を\n読み、書き換え、\n中継できる位置にいる', icon: 'user-round-x' }] },
      { id: 'tg', title: '脅威', icon: 'triangle-alert', nodes: [{ id: 't1', title: '盗聴', detail: '検索の内容や結果を\n読み取る', icon: 'eye', tone: 'ng' }, { id: 't2', title: '改ざん', detail: 'メッセージを\n書き換える', icon: 'pencil', tone: 'ng' }, { id: 't3', title: '認証の中継', detail: '別の接続へ認証を流し\n利用者になりすます', icon: 'repeat', tone: 'ng' }] },
      { id: 'pg', title: '効く保護', icon: 'shield-check', nodes: [{ id: 'p1', title: 'sealing・TLS', detail: '内容を暗号化して隠す\n署名だけでは読める', icon: 'lock', tone: 'ok' }, { id: 'p2', title: '署名・sealing・TLS', detail: '書き換えを検出して\n拒否する', icon: 'shield-check', tone: 'ok' }, { id: 'p3', title: 'チャネルバインディング', detail: 'TLS 上の SASL で CBT により\n中継を検出\n暗号化だけでは防げない', icon: 'link', tone: 'ok' }] }
    ], links: [{ from: 'att', to: 't1', tone: 'ng' }, { from: 'att', to: 't2', tone: 'ng' }, { from: 'att', to: 't3', tone: 'ng' }, { from: 't1', to: 'p1', label: '対策', tone: 'ok' }, { from: 't2', to: 'p2', label: '対策', tone: 'ok' }, { from: 't3', to: 'p3', label: '対策', tone: 'ok' }] }],
    footer: '赤は脅威、緑はその脅威に効く保護を表す' },

  { id: '18-ldap-security-01', title: 'LDAP の保護層', message: 'TLS なしの SASL は署名と sealing で守り、TLS ありは TLS が守る。CBT は TLS 上の SASL だけに働く',
    blocks: [{ type: 'topology', groups: [
      { id: 'g1', title: 'TLS を使わない（389）', icon: 'unlock', nodes: [{ id: 'sign', title: '署名', detail: '完全性\n改ざんを検出する', icon: 'pen-line' }, { id: 'sasl0', title: 'SASL バインド', detail: 'Kerberos・NTLM など\n認証でセッション鍵を得る', icon: 'key-round' }, { id: 'seal', title: 'sealing', detail: '機密性と完全性\n内容も暗号化する', icon: 'lock' }, { id: 'nocbt', title: '結び付ける TLS がないので', detail: 'CBT は適用されない', icon: 'ban', tone: 'warn' }] },
      { id: 'g3', title: 'TLS を使う（636／STARTTLS 389）', icon: 'lock', nodes: [{ id: 'tsasl', title: 'SASL バインド', detail: 'CBT で内側の認証を\nTLS に結び付ける', icon: 'link', tone: 'ok' }, { id: 'tls', title: 'TLS の通信保護', detail: '機密性・完全性・相手確認\nLDAP 署名は別には適用されない', icon: 'lock' }, { id: 'tsimple', title: 'シンプルバインド', detail: 'TLS がパスワードを守る\nCBT の適用対象外', icon: 'key-round' }, { id: 'simplenote', title: 'シンプルバインドの安全性は', detail: 'クライアントによる証明書の\n検証で決まる', icon: 'badge-check' }] }
    ], links: [{ from: 'sasl0', to: 'sign', label: 'セッション鍵' }, { from: 'sasl0', to: 'seal', label: '同じ鍵' }, { from: 'tls', to: 'tsasl', label: 'SASL' }, { from: 'tls', to: 'tsimple', label: 'シンプルバインド' }] }] },

  { id: '18-ldap-security-05', title: 'バインドの3つの方式の比較', message: '送るもの、守る仕組み、注意点で比べる。CBT が働くのは TLS 上の SASL バインドだけ',
    blocks: [{ type: 'matrix', labelWidth: 170, rowHeight: 110, columns: [{ title: 'シンプルバインド', icon: 'key-round' }, { title: 'SASL バインド', icon: 'shield' }, { title: '証明書による認証', icon: 'badge-check' }], rows: [
      { title: '送るもの', cells: [{ title: '名前とパスワードを', detail: 'そのまま要求に入れる' }, { title: 'SSPI が作る認証データ', detail: 'Kerberos・NTLM など' }, { title: 'TLS のハンドシェイクで', detail: '秘密鍵の所持を示す' }] },
      { title: '守る仕組み', cells: [{ title: 'TLS だけ', detail: '署名も CBT も働かない' }, { title: '署名・sealing・TLS', detail: 'TLS 上では CBT も使う' }, { title: 'TLS', detail: 'CBT は交換されない' }] },
      { title: '注意点', cells: [{ title: '証明書を検証しないと', detail: '攻撃者の接続にも\nパスワードを送る', tone: 'ng' }, { title: 'Negotiate は NTLM に', detail: '切り替わることがある', tone: 'warn' }, { title: 'DC は次を確かめる', detail: '信頼・用途・失効・権限・\nアカウントへの強いマッピング' }] }] }] },

  { id: '18-ldap-security-14', title: 'Negotiate で Kerberos か NTLM が選ばれる条件', relabel: { 'はい': 'IP アドレスで接続した', 'いいえ': '名前で接続し', '見分ける': 'klist で' },
    message: 'Negotiate は名前から作った ldap/の SPN で Kerberos を試し、IP アドレスや失敗では NTLM になる',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: 'Negotiate', detail: 'Kerberos か NTLM を\n選ばせる指定' }, { title: 'Kerberos を試す', detail: 'ldap/<名前>の SPN のチケットを\nKDC に要求する' }, { title: 'どちらが使われたか', detail: 'klist で接続先の ldap/の\nSPN のチケットを探す' }] },
      { type: 'verdicts', head: ['接続のしかた', '結果'], rowHeight: 96, rows: [
        { cause: 'IP アドレスで接続した', detail: '既定で Kerberos を試さない', icon: 'network', ok: false, verdict: 'NTLM に切り替わる', vdetail: 'IP アドレスでは既定で Kerberos を試さない' },
        { cause: '名前で接続し、チケットを得られた', detail: 'ldap/の SPN のチケット', icon: 'ticket', ok: true, verdict: 'Kerberos で認証', vdetail: 'ldap/の SPN のチケットで認証する' },
        { cause: '名前で接続したが、チケットを得られない', detail: 'SPN の誤り、名前解決、資格情報\nKDC への到達性、ポリシーなど', icon: 'ticket-x', ok: false, verdict: 'NTLM に切り替わる', vdetail: 'klist で確かめる' }] }] },

  { id: '18-ldap-security-06', title: '署名と暗号化（sealing）で経路上から見えるもの', message: '署名だけでは検索の中身が読めるが、書き換えは見つかる。sealing は内容も読めなくする',
    blocks: [{ type: 'matrix', labelWidth: 200, rowHeight: 80, columns: [{ title: '署名だけ（Integrity）', icon: 'pen-line' }, { title: 'sealing（Privacy）', icon: 'lock' }], rows: [
      { title: '経路上のメッセージ', cells: [{ title: '検索の要求は平文のまま', detail: '署名値が付く' }, { title: '検索の要求は暗号化される', detail: '完全性も守られる' }] },
      { title: '読むと', cells: [{ title: '読める', detail: 'DN・フィルター・属性', tone: 'ng' }, { title: '読めない', detail: '中身が暗号化されている', tone: 'ok' }] },
      { title: '書き換えると', cells: [{ title: '書き換えは検出される', detail: '検証に失敗して拒否', tone: 'ok' }, { title: '書き換えは検出される', detail: '検証に失敗して拒否', tone: 'ok' }] },
      { title: '既定の例', cells: ['Windows 11 24H2 より前の\nWindows クライアント', 'Windows 11 24H2 以降と\nWindows Server 2025'] }] }] },

  { id: '18-ldap-security-07', title: 'LDAPS と STARTTLS で TLS が始まる位置', message: 'LDAPS は接続の直後に、STARTTLS は平文の要求と応答の後に TLS を始める',
    blocks: [{ type: 'topology', groups: [
      { id: 'l1', title: 'LDAPS（636）：\n接続の直後に TLS を始める', icon: 'lock', nodes: [{ id: 'a1', title: 'TCP 接続', detail: '636番ポート', icon: 'plug' }, { id: 'a4', title: 'Client Hello', detail: 'すぐに TLS を開始\nStartTLS の往復はない', icon: 'lock' }, { id: 'a5', title: 'TLS の中', detail: 'すべて TLS で保護', icon: 'shield-check', tone: 'ok' }] },
      { id: 'l2', title: 'STARTTLS（389）：\n平文の LDAP で\nTLS の開始を求める', icon: 'lock', nodes: [{ id: 'b1', title: 'TCP 接続', detail: '389番ポート', icon: 'plug' }, { id: 'b2', title: 'StartTLS 要求', detail: '平文の LDAP', icon: 'unlock', tone: 'warn' }, { id: 'b3', title: '成功の応答', detail: '平文の LDAP', icon: 'unlock', tone: 'warn' }, { id: 'b4', title: 'Client Hello', detail: 'ここから TLS', icon: 'lock' }, { id: 'b5', title: 'TLS の中', detail: 'すべて TLS で保護', icon: 'shield-check', tone: 'ok' }] },
      { id: 'fl', title: '失敗の場合', icon: 'triangle-alert', nodes: [{ id: 'fail', title: 'STARTTLS が\n失敗したとき', detail: '平文でシンプルバインド\nを続けると、パスワード\nが平文で流れる', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'a1', to: 'a4' }, { from: 'a4', to: 'a5' }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }, { from: 'b3', to: 'b4' }, { from: 'b4', to: 'b5' }, { from: 'b2', to: 'fail', label: '妨害される', tone: 'ng' }] }],
    footer: '琥珀色は平文の LDAP、緑は TLS で保護された区間を表す' },

  { id: '18-ldap-security-13', title: 'TLS の鍵と SASL のセッション鍵は別々に決まる', message: 'TLS の鍵と SASL のセッション鍵は別々に決まり、CBT が認証を特定の TLS セッションに結び付ける',
    blocks: [{ type: 'compare', panels: [
      { title: '外側：TLS（通信路）', flow: [{ title: 'TLS のハンドシェイク', detail: 'サーバー証明書を検証し\nTLS の鍵を決める', icon: 'handshake', label: '決める' }, { title: 'TLS の鍵', detail: '通信路全体の\n機密性と完全性を守る', icon: 'key-round' }] },
      { title: '内側：SASL バインド（認証）', flow: [{ title: 'SASL の認証', detail: 'Kerberos・NTLM などで\n認証データを送る', icon: 'user-check', label: '得る' }, { title: 'セッション鍵', detail: '認証の結果として得る\nTLS なしの署名と sealing に使う', icon: 'key-round' }] }] },
      { type: 'grid', groups: [{ title: '2つをつなぐもの', cols: 2, rowHeight: 100, items: [
        { name: 'CBT', detail: 'TLS セッションから求めた値を\n認証データに含める', icon: 'link' },
        { name: '2つの鍵は別々に決まる', detail: '結び付けないと、認証データを\n別の TLS セッションで送り直せる', icon: 'split' }] }] }] },

  { id: '18-ldap-security-08', title: 'TLS の上で認証を中継する攻撃', message: '攻撃者が2つの TLS を張って認証データを中継すると、CBT がなければ DC は正規の認証と区別できない',
    blocks: [{ type: 'lanes', lanes: [{ id: 'lc', title: 'クライアント', icon: 'monitor' }, { id: 'la', title: '攻撃者', icon: 'user-round-x' }, { id: 'ld', title: 'DC', icon: S }],
      steps: [
        { id: 'c0', lane: 'lc', row: 0, title: 'TLS を開始', detail: 'TLS A を張る' }, { id: 'a0', lane: 'la', row: 0, title: 'TLS を終端', detail: 'TLS A を受け、\nTLS B を張る' }, { id: 'd0', lane: 'ld', row: 0, title: 'TLS B を確立', detail: '' },
        { id: 'c1', lane: 'lc', row: 1, title: 'NTLM の認証', detail: 'SASL バインドで\n認証データを送る' }, { id: 'a1', lane: 'la', row: 1, title: '認証データを中継', detail: 'そのまま DC へ送る' }, { id: 'd1', lane: 'ld', row: 1, title: '認証を検証', detail: 'CBT がなければ\n正規と区別できない', tone: 'ng' },
        { id: 'a2', lane: 'la', row: 2, title: '利用者になりすます', detail: 'DC に操作を送る' }, { id: 'd2', lane: 'ld', row: 2, title: 'バインド成立', detail: '利用者として扱う', tone: 'ng' }],
      links: [{ from: 'c0', to: 'a0', label: 'TLS A', n: '1' }, { from: 'a0', to: 'd0', label: 'TLS B', n: '2' }, { from: 'c1', to: 'a1', label: '認証データ', n: '3' }, { from: 'a1', to: 'd1', label: 'そのまま送る', n: '4' }, { from: 'd2', to: 'a2', label: '成功', n: '5' },
        { from: 'c0', to: 'c1' }, { from: 'a0', to: 'a1' }, { from: 'a1', to: 'a2' }, { from: 'd0', to: 'd1' }, { from: 'd1', to: 'd2' }] }] },

  { id: '18-ldap-security-02', title: 'CBT が TLS 終端での中継を検出する', message: '同じ TLS 接続なら CBT の値は一致する。途中で TLS が終端されると不一致になり、DC は認証を拒否する',
    blocks: [{ type: 'compare', panels: [
      { title: '直接つなぐ：同じ TLS 接続の情報で照合', flow: [
        { title: 'LDAP クライアント', detail: 'TLS A から CBT A を求め\n認証データに含める', icon: 'monitor', label: 'TLS A（CBT A を含む認証）' },
        { title: 'DC', detail: 'TLS から CBT を求め\n届いた値と比べる', icon: S, label: '照合' },
        { title: '一致', detail: '認証を受け入れる', icon: 'circle-check', tone: 'ok' }] },
      { title: '途中で TLS を終端する：TLS 接続が2つに分かれる', flow: [
        { title: 'LDAP クライアント', detail: 'TLS A から CBT A を求め\n認証データに含める', icon: 'monitor', label: 'TLS A' },
        { title: '別の TLS 終端', detail: '別の証明書・別の接続\n認証データは転送', icon: 'repeat', label: 'TLS B' },
        { title: 'DC', detail: 'TLS B から CBT B を求め\nCBT A と比べる', icon: S, label: '照合' },
        { title: '不一致', detail: '認証を拒否する', icon: 'circle-x', tone: 'ng' }] }] }] },

  { id: '18-ldap-security-09', title: 'TLS 上の SASL バインドが進む順序', message: 'TLS を始めて証明書を検証し、CBT を求めて SASL バインドを送る。認証と CBT が通れば操作が届く',
    blocks: [{ type: 'lanes', lanes: [{ id: 'pc', title: 'クライアント', icon: 'monitor' }, { id: 'pd', title: 'DC', icon: S }],
      steps: [
        { id: 'p0', lane: 'pc', row: 0, title: 'TLS を開始', detail: '名前を解決し TCP で接続する' }, { id: 'q0', lane: 'pd', row: 0, title: '証明書を返す', detail: 'TLS のハンドシェイクに応じる' },
        { id: 'p1', lane: 'pc', row: 1, title: '証明書を検証', detail: '名前・信頼・用途を調べる' }, { id: 'q1', lane: 'pd', row: 1, title: 'ここで失敗すると', detail: 'SASL や ACL より前の問題', tone: 'ng' },
        { id: 'p2', lane: 'pc', row: 2, title: 'CBT を求める', detail: '自分の TLS セッションから' }, { id: 'q2', lane: 'pd', row: 2, title: 'CBT を求める', detail: '自分の TLS セッションから' },
        { id: 'p3', lane: 'pc', row: 3, title: 'SASL バインド', detail: '認証データに CBT を含める' }, { id: 'q3', lane: 'pd', row: 3, title: '認証と CBT を検証', detail: 'ポリシーに応じて拒否する' },
        { id: 'p4', lane: 'pc', row: 4, title: 'LDAP の操作', detail: 'TLS の保護の下で送る' }, { id: 'q4', lane: 'pd', row: 4, title: 'ACL を評価', detail: '操作ごとに別に評価する' }],
      links: [{ from: 'p0', to: 'q0', label: 'TLS 開始', n: '1', dy: -14 }, { from: 'q0', to: 'p0', label: '証明書', n: '2', dy: 14 }, { from: 'p1', to: 'q1', dash: true }, { from: 'p2', to: 'q2', label: '直接なら同じ値', n: '3', dash: true },
        { from: 'p3', to: 'q3', label: '認証データ', n: '4', dy: -14 }, { from: 'q3', to: 'p3', label: '結果', n: '5', dy: 14 }, { from: 'p4', to: 'q4', label: '操作', n: '6' }] }] },

  { id: '18-ldap-security-11', title: 'チャネルバインディングのポリシーの値とクライアントの扱い', message: 'ポリシーの3つの値で、TLS 上の SASL バインドが受け入れられるか拒否されるかが決まる',
    blocks: [{ type: 'matrix', labelWidth: 200, rowHeight: 84, columns: [{ title: 'Never（0）' }, { title: 'When supported（1）' }, { title: 'Always（2）' }], rows: [
      { title: '正しい CBT', cells: [{ title: '検証せず受け入れる' }, { title: '受け入れる', tone: 'ok' }, { title: '受け入れる', tone: 'ok' }] },
      { title: 'CBT 非対応', cells: [{ title: '検証せず受け入れる' }, { title: '受け入れる', detail: '3074・3075を記録', tone: 'warn' }, { title: '拒否する', detail: '3039を記録', tone: 'ng' }] },
      { title: '誤った CBT', cells: [{ title: '検証せず受け入れる' }, { title: '拒否する', detail: '3039を記録', tone: 'ng' }, { title: '拒否する', detail: '3039を記録', tone: 'ng' }] }] }],
    footer: 'TLS 上のシンプルバインドは、どの値でも受け入れる（CBT の対象外）。緑は受け入れ、琥珀色は受け入れて監査のイベントを記録、赤は拒否、灰色は検証せずに受け入れる' },

  { id: '18-ldap-security-03', title: 'LDAP で証明書を検証する段階とバインドを検証する段階', message: 'TLS の失敗はバインドの前に起こる。TLS 確立後にも、SASL の資格情報や CBT で拒否されることがある',
    blocks: [{ type: 'compare', panels: [
      { title: '例1：TLS の確立前に止まる', flow: [
        { title: '接続先の名前', detail: 'クライアントが指定する', icon: 'globe' }, { title: '証明書の照合', detail: '名前が一致せず TLS が張れない', icon: 'circle-x', tone: 'ng' },
        { title: 'SASL バインド', detail: 'この接続ではまだ始まらない', icon: 'key-round' }, { title: 'DC の検証', detail: 'ここまで届かない', icon: S }, { title: 'DC の記録', detail: 'CBT の記録は残らない', icon: 'scroll-text' }] },
      { title: '例2：TLS 確立後に SASL バインドを拒否される', flow: [
        { title: '接続先の名前', detail: 'クライアントが指定する', icon: 'globe' }, { title: '証明書の照合', detail: '検証を通過し TLS を確立', icon: 'circle-check', tone: 'ok' },
        { title: 'SASL バインド', detail: '認証とチャネルの情報を送る', icon: 'key-round' }, { title: 'DC の検証', detail: 'CBT の条件を満たさない', icon: 'circle-x', tone: 'ng' }, { title: 'DC の記録', detail: '3039を記録（診断レベル2）', icon: 'scroll-text' }] }] }],
    footer: 'TLS の失敗は CBT の監査だけではわからない。DC にイベントがない場合は、採取範囲と監査の設定も確認する' },

  { id: '18-ldap-security-12', title: '接続に使う名前は証明書と SPN で照合される', message: '接続に使う名前は、TLS では証明書の名前と、Kerberos では ldap/の SPN と照合される',
    blocks: [{ type: 'matrix', labelWidth: 220, rowHeight: 100, columns: [{ title: '名前の例', icon: 'globe' }, { title: '証明書（TLS）', icon: 'badge-check' }, { title: 'SPN（Kerberos）', icon: 'ticket' }], rows: [
      { title: 'DC の FQDN', cells: ['dc01.ad.example.com\n証明書と SPN にある', { title: '名前が証明書に入っていて検証に通る', tone: 'ok' }, { title: 'ldap/dc01.ad.example.com の\nチケットを得る', tone: 'ok' }] },
      { title: 'DNS の別名', cells: ['alias-dc01.ad.example.com\nDNS に別名を加えただけ', { title: '別名が証明書になければ\nTLS の検証に失敗する', tone: 'ng' }, { title: '別名の SPN がなく、\nチケットを得られず NTLM になる', tone: 'ng' }] },
      { title: 'IP アドレス', cells: ['192.0.2.11\nDC の IP アドレス', { title: 'IP アドレスが証明書になければ\nTLS の検証に失敗する', tone: 'ng' }, { title: '既定では Kerberos を試さず\nNTLM になる', tone: 'ng' }] }] }],
    footer: 'DNS に別名を加えても、証明書の名前と SPN は増えない' },

  { id: '18-ldap-security-17', title: '要件を強める前の手順', message: '調べる、直す、強めるの3つの段階を、番号の順に進める。非対応のクライアントを先に直し、試験をしてから強める',
    blocks: [{ type: 'grid', groups: [
      { title: '調べる', cols: 3, rowHeight: 130, items: [
        { name: '1 棚卸し', detail: 'システム、機器、ライブラリー、\nバインド方式、接続名、\nDC、TLS 終端', icon: 'clipboard-list' },
        { name: '2 設定を記録', detail: '全 DC の OS、更新、\nGPO の実効値、\n既定と明示設定', icon: 'file-text' },
        { name: '3 イベントを観測', detail: '署名と CBT のイベントを、\n通常・月次・復旧の処理を\n含む期間で見る', icon: 'scroll-text' }] },
      { title: '直す', cols: 3, rowHeight: 130, items: [
        { name: '4 平文を TLS へ', detail: '平文のシンプルバインドを\nTLS へ移し、証明書の名前・\n信頼・失効確認を検証する', icon: 'lock' },
        { name: '5 SASL の構成', detail: 'Kerberos、署名／sealing\nまたは TLS、CBT の対応を\n確かめる', icon: 'key-round' },
        { name: '6 非対応クライアント', detail: '更新・代替・隔離を決める', icon: 'monitor-x' }] },
      { title: '強める', cols: 3, rowHeight: 130, items: [
        { name: '7 試験', detail: 'フェイルオーバー、別サイト、\n別 DC、証明書更新、SPN 変更、\n接続プール再作成', icon: 'flask-conical' },
        { name: '8 要件を強める', detail: '承認と変更計画を用意し\nポリシーを変更して\n拒否と許可の両方を観測', icon: 'shield-check' },
        { name: '問題が出たとき', detail: '環境全体の保護を下げず\n対応しないシステムだけを直す', icon: 'triangle-alert' }] }] }] },

  { id: '18-ldap-security-10', title: 'DC の署名と CBT の既定を決める分岐', message: 'DC の OS と導入の経緯で、署名と CBT の既定が決まる。強制のポリシーが有効なら署名を要求する',
    blocks: [{ type: 'matrix', labelWidth: 330, rowHeight: 76, columns: [{ title: '署名', icon: 'pen-line' }, { title: 'CBT', icon: 'link' }], rows: [
      { title: 'Windows Server 2025\n新規展開', cells: [{ title: '署名を要求', tone: 'ok' }, { title: '既定は When supported', tone: 'ok' }] },
      { title: 'Windows Server 2025\nアップグレード・設定済み', cells: ['設定済みの署名ポリシーを維持', '設定済みの CBT ポリシーを維持'] },
      { title: 'Windows Server 2025\nアップグレード・未設定', cells: [{ title: '既定で要求に変化', tone: 'warn' }, '未設定項目は GPO 実効値を確認'] },
      { title: '2016／2019／2022', cells: [{ title: '署名は任意', tone: 'ng' }, { title: 'CBT：Never', tone: 'ng' }] }] }],
    footer: '強制のポリシー：有効なら、署名のレベルにかかわらず署名を要求する。新規展開は未構成も有効' },

  { id: '18-ldap-security-15', title: '署名と CBT のイベントの一覧', message: '署名のイベントは2886〜2889、CBT のイベントは3039〜3041と3074・3075。診断レベル2が要るものがある',
    blocks: [{ type: 'grid', groups: [
      { title: '署名のイベント', cols: 3, rowHeight: 100, items: [
        { name: '2886　署名なしを許す警告', detail: '開始時と24時間ごとに記録', icon: 'triangle-alert' },
        { name: '2887　許可した接続の集計', detail: '過去24時間の非保護バインド', icon: 'list' },
        { name: '2888　拒否した接続の集計', detail: '署名の強制で拒否した24時間分', icon: 'ban' },
        { name: '2889　接続ごとの詳細', detail: 'クライアントの IP と身元。診断レベル2', icon: 'search' },
        { name: '診断レベル2の注意', detail: 'イベント 16=2 の DC のみ記録\n（調査後は0へ）', icon: 'settings' }] },
      { title: 'チャネルバインディングのイベント', cols: 3, rowHeight: 100, items: [
        { name: '3040　保護なしの集計', detail: 'ポリシーが Never のとき。\nLDAPS のバインド', icon: 'list' },
        { name: '3041　強制を促す通知', detail: 'ポリシーが Never のとき。\n開始時と24時間ごと', icon: 'bell' },
        { name: '3039　検証の失敗', detail: 'When supported／Always。\n診断レベル2', icon: 'circle-x' },
        { name: '3074　強制時に検証失敗する接続', detail: 'Always で失敗する接続元を監査。\n診断レベル2', icon: 'search' },
        { name: '3075　CBT 未提供の接続', detail: 'Always で拒否される接続元を監査。\n診断レベル2', icon: 'search' }] }] }],
    footer: '2889・3039・3074・3075は診断レベル2が必要。\n3074と3075は、Windows Server 2022は2023年11月14日以降、Windows Server 2019は2024年1月9日以降の更新で、手動の有効化なしに記録される' },

  { id: '18-ldap-security-16', title: 'LDAP の保護の階層とよくある誤った結論', message: 'LDAP の保護は4つの階層に分かれ、階層ごとに別の仕組みが守る。各階層によくある誤った結論がある',
    blocks: [{ type: 'matrix', labelWidth: 260, rowHeight: 92, columns: [{ title: '守る仕組み', icon: 'shield-check' }, { title: 'よくある誤った結論', icon: 'triangle-alert', tone: 'ng' }], rows: [
      { title: '通信路\n一番外側の階層', cells: [{ title: 'TLS', detail: '盗聴と改ざんを防ぎ\n証明書で接続先を確かめる' }, { title: '389は必ず平文', detail: 'STARTTLS や署名・sealing で\n守られる場合がある', tone: 'ng' }] },
      { title: '認証\n相手がだれかを決める', cells: [{ title: 'SASL と CBT', detail: 'Kerberos・NTLM で認証し\nCBT が TLS に結び付ける' }, { title: '636ならリレー防止済み', detail: 'SASL の方式と CBT の設定で決まる', tone: 'ng' }] },
      { title: 'メッセージ\n個々の要求と応答', cells: [{ title: '署名と sealing', detail: '署名は改ざんを検出し\nsealing は内容も隠す' }, { title: '署名必須なら暗号化済み', detail: '署名だけでは内容を読める', tone: 'ng' }] },
      { title: '主体と操作\n認証されたアカウントが操作を送る', cells: [{ title: 'ACL', detail: 'オブジェクトと属性ごとに\n操作のたびに評価する' }, { title: '成功なら変更できる', detail: 'バインドに成功しても\nACL は別に評価される', tone: 'ng' }] }] }],
    footer: '階層は外側から内側へ並べている' }
];
