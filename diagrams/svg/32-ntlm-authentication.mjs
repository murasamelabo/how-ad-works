// 第32章 NTLM 認証の図（svgfig の型による定義）。中身は diagrams/src/32-ntlm-authentication.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '32-ntlm-authentication-01', title: 'NTLM の構成要素と認証の順序', message: 'クライアントとサーバーが 3つのメッセージを交換し、DC が NT ハッシュで検証する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: 'monitor' }, { id: 's', title: 'リソースを持つサーバー', icon: S }, { id: 'd', title: 'DC', icon: 'key-round' }],
      steps: [
        { id: 'c1', lane: 'c', row: 0, title: 'アプリケーション', detail: 'SSPI を呼ぶ' },
        { id: 's1', lane: 's', row: 0, title: 'アプリケーション', detail: 'SMB・HTTP など' },
        { id: 'c2', lane: 'c', row: 1, title: 'Negotiate', detail: 'Kerberos を使えない\nときに NTLM を選ぶ' },
        { id: 's3', lane: 's', row: 1, title: 'MSV1_0', detail: 'ドメイン アカウントは\nDC に任せる' },
        { id: 'd3', lane: 'd', row: 1, title: 'Netlogon と MSV1_0', detail: 'MSV1_0 が\nNT ハッシュで照合する' },
        { id: 'c3', lane: 'c', row: 2, title: 'NTLM（MSV1_0）', detail: 'NT ハッシュで\n応答を計算する' },
        { id: 'ad', lane: 'd', row: 2, title: 'AD DS', detail: 'NT ハッシュ', icon: 'database' }],
      links: [
        { from: 'c1', to: 's1', n: '1', dy: -24 }, { from: 's1', to: 'c1', n: '2' }, { from: 'c1', to: 's1', n: '3', dy: 24 },
        { from: 'c1', to: 'c2' }, { from: 'c2', to: 'c3' }, { from: 's1', to: 's3' },
        { from: 's3', to: 'd3', label: '応答を渡す', n: '4', dy: -14 }, { from: 'd3', to: 's3', label: '検証情報', n: '5', dy: 14 },
        { from: 'd3', to: 'ad', label: '読む', dash: true }] }],
    footer: 'クライアントは DC と直接やり取りしない' },

  { id: '32-ntlm-authentication-03', title: 'アプリケーションから NTLM までの層', message: 'Negotiate が Kerberos か NTLM を選び、NTLM を直接指定すると Kerberos は試されない',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ga', title: 'アプリケーションから SSPI まで', icon: 'layers', nodes: [
        { id: 'app', title: 'アプリケーション', detail: 'SMB・HTTP・RPC などの通信に\n認証データを載せる', icon: 'monitor' },
        { id: 'sspi', title: 'SSPI', detail: '認証を呼び出す共通の入口\nパッケージを名指しもできる', icon: 'plug' }] },
      { id: 'gn', title: 'Negotiate と NTLM', icon: 'arrow-right-left', nodes: [
        { id: 'neg', title: 'Negotiate', detail: 'Kerberos を優先し\n使えないときに NTLM を選ぶ', icon: 'arrow-right-left' },
        { id: 'ntlm', title: 'NTLM（MSV1_0）', detail: 'チャレンジ応答で認証する', icon: 'shield' }] },
      { id: 'gp', title: 'Kerberos', icon: 'ticket', nodes: [
        { id: 'kerb', title: 'Kerberos', detail: 'チケットで認証する', icon: 'ticket' }] }
    ], links: [
      { from: 'app', to: 'sspi' }, { from: 'sspi', to: 'neg' },
      { from: 'sspi', to: 'ntlm', label: '直接指定' }, { from: 'neg', to: 'ntlm', label: '使えないとき' }, { from: 'neg', to: 'kerb', label: '使えるとき' }] }],
    footer: 'どれも同じ機器の中の呼び出しである' },

  { id: '32-ntlm-authentication-02', title: 'NTLM が使われる主な場面', message: 'Kerberos が使えない場面と、はじめから NTLM しか使えない場面がある',
    blocks: [{ type: 'grid', groups: [
      { title: 'Kerberos を試したが使えなかった場面', cols: 3, rowHeight: 110, items: [
        { name: 'SPN が見つからない', detail: '未登録・重複・\n名前の誤り', icon: 'search-x' },
        { name: 'IP アドレスで接続', detail: '既定では\nKerberos を試さない', icon: 'network' },
        { name: 'DC に届かない', detail: 'クライアントが\nKDC と通信できない', icon: 'wifi-off' }] },
      { title: 'はじめから NTLM しか使えない場面', cols: 3, rowHeight: 110, items: [
        { name: 'ローカル アカウント', detail: '接続先の SAM で\n検証する', icon: 'user' },
        { name: 'ワークグループ', detail: 'ドメインに参加していない\nコンピューターどうし', icon: 'monitor' },
        { name: 'NTLM を直接指定', detail: 'アプリケーションが\nNTLM を名指しする', icon: 'plug' }] }] }],
    footer: 'どの場面も、利用者には接続の成功しか見えない' },

  { id: '32-ntlm-authentication-04', title: 'NTLM の3つのメッセージ', message: 'NEGOTIATE、CHALLENGE、AUTHENTICATE の順に 3つのメッセージを送る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: 'monitor' }, { id: 's', title: 'サーバー', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'NEGOTIATE_MESSAGE', detail: '署名・暗号化などの\n希望をフラグで示す' },
        { id: 's0', lane: 's', row: 0, title: '機能を選ぶ', detail: 'フラグを見て\n合意する機能を決める' },
        { id: 's1', lane: 's', row: 1, title: 'CHALLENGE_MESSAGE', detail: '8バイトのチャレンジと\nターゲット情報' },
        { id: 'c1', lane: 'c', row: 1, title: '応答を計算する', detail: 'NT ハッシュと\nチャレンジから作る' },
        { id: 'c2', lane: 'c', row: 2, title: 'AUTHENTICATE_MESSAGE', detail: 'ユーザー名、応答、\nMIC を送る' },
        { id: 's2', lane: 's', row: 2, title: '応答を検証する', detail: 'ドメイン アカウントは\nDC に任せる' }],
      links: [{ from: 'c0', to: 's0', label: 'NEGOTIATE', n: '1' }, { from: 's0', to: 's1' }, { from: 's1', to: 'c1', label: 'CHALLENGE', n: '2' }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 's2', label: 'AUTHENTICATE', n: '3' }] }] },

  { id: '32-ntlm-authentication-05', title: 'NTLMv2 の応答ができるまで', message: 'パスワードが入るのは NT ハッシュだけなので、NT ハッシュで応答を計算できる',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gi', title: '入力', icon: 'log-in', nodes: [
        { id: 'pw', title: 'パスワード', detail: '利用者が知る秘密', icon: 'key-round' },
        { id: 'nt', title: 'NT ハッシュ', detail: 'パスワードの MD4', icon: 'hash' },
        { id: 'note', title: 'パスワードは不要', detail: 'NT ハッシュがあれば\n右を計算できる', icon: 'info', tone: 'warn' },
        { id: 'ud', title: 'ユーザー名と\nドメイン名', icon: 'user' },
        { id: 'sc', title: 'サーバー チャレンジとデータ', detail: '時刻、クライアントの\nチャレンジ、ターゲット情報', icon: 'dices' }] },
      { id: 'gk', title: '鍵と証明', icon: 'key-round', nodes: [
        { id: 'ntowf', title: 'NTOWFv2', detail: '応答の鍵\nHMAC-MD5', icon: 'key-round' },
        { id: 'proof', title: 'NTProofStr', detail: 'HMAC-MD5 で\n計算した証明', icon: 'shield-check' }] },
      { id: 'go', title: '出力', icon: 'log-out', nodes: [
        { id: 'base', title: 'SessionBaseKey', detail: 'NTOWFv2 と NTProofStr から作る\nDC がサーバーに渡す', icon: 'key-round' },
        { id: 'resp', title: '応答', detail: 'NTProofStr と\nデータを並べる', icon: 'file-text' }] }
    ], links: [
      { from: 'pw', to: 'nt', label: 'MD4', dx: -50 }, { from: 'nt', to: 'note', dash: true },
      { from: 'nt', to: 'ntowf' }, { from: 'ud', to: 'ntowf' }, { from: 'sc', to: 'proof' }, { from: 'ntowf', to: 'proof' },
      { from: 'ntowf', to: 'base' }, { from: 'proof', to: 'base' }, { from: 'proof', to: 'resp' }] }] },

  { id: '32-ntlm-authentication-06', title: 'パススルー認証のやり取り', message: 'サーバーが応答を DC に渡して照合させ、返った検証情報でトークンを作る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: 'monitor' }, { id: 's', title: 'リソースを持つサーバー', icon: S }, { id: 'd', title: 'DC', icon: 'key-round' }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'NEGOTIATE を送る', detail: '望む機能のフラグ' },
        { id: 's0', lane: 's', row: 0, title: 'チャレンジを作る', detail: '8バイトの乱数' },
        { id: 's1', lane: 's', row: 1, title: 'CHALLENGE を返す', detail: 'チャレンジを含む' },
        { id: 'c1', lane: 'c', row: 1, title: '応答を計算する', detail: 'NT ハッシュで計算' },
        { id: 'c2', lane: 'c', row: 2, title: 'AUTHENTICATE を送る', detail: 'ユーザー名と応答' },
        { id: 's2', lane: 's', row: 2, title: '検証を DC に任せる', detail: 'Netlogon で渡す' },
        { id: 'd2', lane: 'd', row: 2, title: '応答を照合する', detail: 'Netlogon 経由で MSV1_0' },
        { id: 's3', lane: 's', row: 3, title: 'トークンを作る', detail: '検証情報から作る', tone: 'ok' },
        { id: 'd3', lane: 'd', row: 3, title: '検証情報を返す', detail: 'SessionBaseKey' }],
      links: [
        { from: 'c0', to: 's0', label: 'NEGOTIATE', n: '1' }, { from: 's0', to: 's1' }, { from: 's1', to: 'c1', label: 'CHALLENGE', n: '2' }, { from: 'c1', to: 'c2' },
        { from: 'c2', to: 's2', label: 'AUTHENTICATE', n: '3' }, { from: 's2', to: 'd2', label: '検証の要求', n: '4' }, { from: 'd2', to: 'd3' }, { from: 'd3', to: 's3', label: '検証情報', n: '5' }] }] },

  { id: '32-ntlm-authentication-07', title: '検証するドメインの選び方', message: '自分の SAM、信頼されたドメイン、接続先の順に検証する場所を決める',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gq', title: '判定', icon: 'list-ordered', nodes: [
        { id: 'd1', title: 'ドメイン名が自分の SAM か', icon: 'circle-help' },
        { id: 'd2', title: '信頼されたドメインか', icon: 'circle-help' }] },
      { id: 'gr', title: '検証する場所', icon: 'flag', nodes: [
        { id: 'r1', title: 'このコンピューターで検証する', detail: 'メンバーはコンピューター名\nDC はドメイン名', icon: 'monitor' },
        { id: 'r2', title: '信頼先へ渡す', detail: 'メンバーはプライマリ ドメインへ\n渡して判断を任せる', icon: 'share-2' },
        { id: 'r3', title: '接続先で処理する', detail: '指定されたドメイン名を\n自分の名前とみなして検証する', icon: S },
        { id: 'n1', title: '名前の違いを区別しない', detail: '存在しない、信頼されていない、\n打ち間違えたドメイン名', icon: 'info', tone: 'warn' }] }
    ], links: [
      { from: 'd1', to: 'r1', label: 'はい' }, { from: 'd1', to: 'd2', label: 'いいえ' }, { from: 'd2', to: 'r2', label: 'はい' }, { from: 'd2', to: 'r3', label: 'いいえ' }, { from: 'r3', to: 'n1', dash: true }] }] },

  { id: '32-ntlm-authentication-08', title: 'ドメイン アカウントとローカル アカウントの検証場所', message: 'ドメイン アカウントは DC が検証して 4776 が残り、ローカル アカウントは接続先に残る',
    blocks: [{ type: 'matrix', labelWidth: 230, rowHeight: 90, columns: [{ title: 'ドメイン アカウント', icon: 'building' }, { title: 'ローカル アカウント', icon: 'user' }],
      rows: [
        { title: '検証する場所', cells: ['DC（パススルー認証）', '接続先のサーバー'] },
        { title: 'NT ハッシュがある場所', cells: ['DC の AD DS', '接続先のサーバーの SAM'] },
        { title: '4776 が残る場所', cells: ['DC の Security ログ', '接続先のサーバー（DC には残らない）'] }] }] },

  { id: '32-ntlm-authentication-09', title: 'NTLM と Kerberos が守るものの違い', message: '5つの項目で、NTLM と Kerberos が守るものを同じ行に並べる',
    blocks: [{ type: 'matrix', labelWidth: 190, rowHeight: 96, columns: [{ title: 'NTLM', icon: 'shield' }, { title: 'Kerberos', icon: 'ticket' }],
      rows: [
        { title: '相手の確認', cells: [{ title: 'クライアントだけを認証', detail: '補う手段：署名（間接の確認）' }, { title: 'AP_REP で相互認証', detail: 'サービスの鍵を確かめる' }] },
        { title: '資格情報', cells: [{ title: 'NT ハッシュで応答を作れる', detail: '補う手段：Credential Guard' }, { title: 'チケットを提示する', detail: 'チケットと短期鍵で証明' }] },
        { title: '接続先への結び付き', cells: [{ title: '設定したときだけ効く', detail: '補う手段：拡張保護（EPA）' }, { title: 'SPN 宛てのチケット', detail: 'サービスの鍵で保護' }] },
        { title: '暗号', cells: [{ title: 'MD4・MD5・RC4', detail: '補う手段：LM・NTLMv1 の排除' }, { title: 'AES を選べる', detail: '暗号化の種類を交渉する' }] },
        { title: 'DC への問い合わせ', cells: [{ title: '認証のたびに DC へ', detail: 'パススルー認証' }, { title: 'チケットを再利用', detail: 'KDC を毎回は呼ばない' }] }] }],
    footer: '補う手段は弱さを減らすもので、追加の設定かアプリケーションの対応が要る。LM・NTLMv1 を排除しても MD4・MD5・RC4 は残る' },

  { id: '32-ntlm-authentication-10', title: 'NTLM の弱さが招く攻撃と防ぐ設定', message: '攻撃が成り立つ条件ごとに閉じる設定があるが、どれも一部の経路しか閉じない',
    blocks: [{ type: 'verdicts', head: ['攻撃が成り立つ条件', '対策（閉じる設定）'], rows: [
      { cause: 'リレー', detail: '認証が接続先に結び付かない', icon: 'repeat', ok: true, verdict: '拡張保護と署名', vdetail: 'CBT とサービス バインディング、\n受信側の署名の強制' },
      { cause: '応答の推測', detail: 'チャレンジと応答を受け取られる', icon: 'search', ok: true, verdict: '送らない・弱めない', vdetail: 'NTLMv2 の強制、SMB の NTLM ブロック' },
      { cause: 'pass-the-hash', detail: 'NT ハッシュで応答を作れる', icon: 'hash', ok: true, verdict: '資格情報の保護', vdetail: 'Credential Guard、Protected Users' },
      { cause: '弱い暗号', detail: 'NTLMv1 と LM の応答の関数', icon: 'lock-open', ok: true, verdict: 'NTLMv1 をなくす', vdetail: 'NTLMv1 の削除、認証レベル 5' }] }],
    footer: '最後は、NTLM を使う場面そのものを減らす' },

  { id: '32-ntlm-authentication-11', title: 'LAN Manager 認証レベルの 0〜5', message: '0〜3 では DC がすべての応答を受け付け、4 で LM、5 で LM と NTLMv1 を拒否する', caption: "左の列はクライアントとして送る応答、右の列は DC が受け付ける応答である。0〜3 では DC が LM・NTLMv1・NTLMv2 のすべてを受け付け、4 で LM、5 で LM と NTLMv1 を拒否して NTLMv2 だけを受け付ける。Policy CSP の既定値は 3 である。",
    blocks: [{ type: 'matrix', labelWidth: 150, rowHeight: 62, columns: [{ title: 'クライアントとして送る応答', icon: 'monitor' }, { title: 'DC が受け付ける応答', icon: S }],
      rows: [
        { title: 'レベル 0', cells: ['LM と NTLMv1', 'LM・NTLMv1・NTLMv2'] },
        { title: 'レベル 1', cells: ['LM と NTLMv1（NTLMv2 のセッション セキュリティ）', 'LM・NTLMv1・NTLMv2'] },
        { title: 'レベル 2', cells: ['NTLMv1 だけ', 'LM・NTLMv1・NTLMv2'] },
        { title: 'レベル 3', cells: [{ title: 'NTLMv2 だけ', detail: 'Policy CSP の既定', tone: 'acc' }, 'LM・NTLMv1・NTLMv2'] },
        { title: 'レベル 4', cells: ['NTLMv2 だけ', { title: 'LM を拒否', detail: 'NTLMv1・NTLMv2', tone: 'ok' }] },
        { title: 'レベル 5', cells: ['NTLMv2 だけ', { title: 'LM と NTLMv1 を拒否', detail: 'NTLMv2 だけ', tone: 'ok' }] }] }],
    footer: 'レジストリーの値は Lsa キーの LmCompatibilityLevel。クライアントのレベルを上げても、古い応答を拒否するのは DC のレベル 4 と 5' },

  { id: '32-ntlm-authentication-12', title: 'NTLM の記録が残る場所', message: 'クライアント、接続先のサーバー、DC に別々の記録が残り、4776 に接続先は残らない', caption: "クライアント、接続先のサーバー、DC に別々の記録が残る。接続先の 4624 はログオン セッション、DC の 4776 は資格情報の検証で、4776 には接続先が残らない。NTLM/Operational には、Restrict NTLM 監査の 8001（クライアント）、8002・8003（サーバー）、8004（DC）に加え、拡張監査の 4020・4021（クライアント）、4022・4023（サーバー）、4030〜4033（DC）が記録される。",
    blocks: [{ type: 'grid', groups: [
      { title: 'クライアント', cols: 3, rowHeight: 110, items: [
        { name: 'klist', detail: '対象のサービス チケットが\nないことを確かめる', icon: 'terminal' },
        { name: 'NTLM/Operational', detail: '8001（送信の監査）\n4020・4021（拡張監査）', icon: 'file-text' }] },
      { title: '接続先のサーバー', cols: 3, rowHeight: 110, items: [
        { name: 'Security ログ', detail: '4624（NTLM の\nログオン セッション）', icon: 'shield' },
        { name: 'NTLM/Operational', detail: '8002・8003（受信の監査）\n4022・4023（拡張監査）', icon: 'file-text' }] },
      { title: 'DC', cols: 3, rowHeight: 110, items: [
        { name: 'Security ログ', detail: '4776：資格情報の検証\n接続先は残らない', icon: 'shield' },
        { name: 'NTLM/Operational', detail: '8004（制限の監査）\n4030〜4033（拡張監査）', icon: 'file-text' },
        { name: 'System ログ', detail: 'Netlogon 5832〜5835\n（信頼と RODC）', icon: 'server' }] }] }] },

  { id: '32-ntlm-authentication-13', title: 'AUTHENTICATE_MESSAGE の欄と保護に関わる AV_PAIR', message: 'ターゲット名は応答の中に入り、MIC があることは MsvAvFlags の 0x2 で示す',
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'gm', title: 'AUTHENTICATE_MESSAGE の主な欄', icon: 'mail', nodes: [
        { id: 'f0', title: 'NegotiateFlags', detail: '交渉した機能' },
        { id: 'f1', title: 'ユーザー名\nドメイン名', detail: '証明する主体' },
        { id: 'f2', title: 'NtChallengeResponse', detail: 'NTLMv2 の応答' },
        { id: 'f3', title: 'MIC', detail: '3つのメッセージの完全性' },
        { id: 'f4', title: 'EncryptedRandom\nSessionKey', detail: '鍵交換の値' }] },
      { id: 'gv', title: 'NTLMv2 の応答の中の AV_PAIR\n（保護に関わるもの）', icon: 'list', nodes: [
        { id: 'v1', title: 'MsvAvTimestamp', detail: 'サーバーの時刻\nあれば MIC を付ける' },
        { id: 'v2', title: 'MsvAvTargetName', detail: '接続先の SPN\nサービス バインディング' },
        { id: 'v3', title: 'MsvAvFlags', detail: '0x2：MIC あり\n0x4：SPN の出所が信頼できない' },
        { id: 'v4', title: 'MsvAvChannelBindings', detail: 'CBT の MD5\nすべて 0 なら CBT なし' }] }
    ], links: [{ from: 'f2', to: 'v2', label: '中に入る', dash: true }, { from: 'f3', to: 'v3', label: '0x2 で示す', dash: true }] }],
    footer: 'サーバーは MIC と CBT を照合し、合わなければ認証を失敗させる。CBT はアプリケーションが渡したときだけ照合し、必須にしていれば値がない場合も拒否する' },

  { id: '32-ntlm-authentication-14', title: 'NTLM の署名の既定が変わる段階', message: '2026年11月にクライアントが署名を提示し、2027年5月に署名しない接続を拒否する予定', caption: "2026年11月10日以降の更新（①）でクライアントが匿名でない接続で署名を提示し、サーバーは署名する接続としない接続の両方を受け付ける。2027年5月（予定）の段階（②）で、サーバーが署名を必須にし、署名しない接続を拒否する。",
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gc', title: 'クライアント', icon: 'monitor', nodes: [
        { id: 'k1', title: '更新の前', detail: 'アプリが求めなければ\n形だけの署名（ALWAYS_SIGN）', icon: 'file-pen' },
        { id: 'k2', title: '① 2026年11月10日以降の更新', detail: '匿名でない NTLM の接続で\nSIGN と KEY_EXCH を提示する\n4020・4021 で記録できる', icon: 'file-pen', tone: 'ok' }] },
      { id: 'gs', title: 'サーバー', icon: S, nodes: [
        { id: 's1', title: '更新の前', detail: '署名しない接続も受け付ける', icon: S },
        { id: 's2', title: '① 2026年11月10日以降の更新', detail: '署名する接続としない接続の\n両方を受け付ける（4022・4023）', icon: S },
        { id: 's3', title: '② 2027年5月（予定）', detail: '署名を必須にする\n署名しない接続を拒否', icon: S, tone: 'ok' }] }
    ], links: [{ from: 'k1', to: 'k2', dx: -40 }, { from: 's1', to: 's2', dx: -40 }, { from: 's2', to: 's3', dx: -40 }] }] },

  { id: '32-ntlm-authentication-15', title: 'リレーと、拡張保護が止める場所', message: '受信サービスが拡張保護で検査していれば、中継された認証を自分宛てでないとして拒否する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: 'monitor' }, { id: 'r', title: '中継する側', icon: 'repeat' }, { id: 't', title: '受信サービス', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 'AUTHENTICATE を送る', detail: 'ターゲット名と CBT は\n中継する側に向けたもの' },
        { id: 'r0', lane: 'r', row: 0, title: 'チャレンジも中継', detail: '受信サービスのチャレンジを渡し\n応答を受け取る' },
        { id: 'r1', lane: 'r', row: 1, title: '応答を渡す', detail: '受信サービスへ転送する' },
        { id: 't1', lane: 't', row: 1, title: 'サービス バインディング', detail: 'ターゲット名が\n自分の SPN と違う', tone: 'ok' },
        { id: 't2', lane: 't', row: 2, title: 'チャネル バインディング', detail: 'CBT が自分との\nTLS のものと違う', tone: 'ok' }],
      links: [{ from: 'c0', to: 'r0', label: 'AUTHENTICATE', n: '1' }, { from: 'r0', to: 'r1' }, { from: 'r1', to: 't1', label: '中継', n: '2' }, { from: 't1', to: 't2', label: 'または', dash: true }] }] },

  { id: '32-ntlm-authentication-16', title: 'Restrict NTLM のポリシーと役割', message: 'クライアントは送信、サーバーは受信、DC はドメインでの検証を受け持つ',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gc', title: 'クライアント（送信）', icon: 'monitor', nodes: [
        { id: 'o1', title: 'Outgoing', detail: 'Allow all／Audit all／\nDeny all', icon: 'send' },
        { id: 'o2', title: '例外の一覧', detail: 'リモート サーバーの\n例外を名前で指定', icon: 'list' },
        { id: 'o3', title: '8001', detail: '止めたら拒否される\n送信の記録', icon: 'file-text' }] },
      { id: 'gs', title: 'サーバー（受信）', icon: S, nodes: [
        { id: 'i1', title: 'Incoming', detail: 'Allow all／Deny all\ndomain accounts など', icon: 'inbox' },
        { id: 'i2', title: '受信の監査', detail: 'Audit Incoming\nNTLM Traffic', icon: 'eye' },
        { id: 'i3', title: '例外の一覧はない', detail: 'サーバーの役割には\n例外の設定がない', icon: 'ban' },
        { id: 'i4', title: '8002・8003', detail: 'ドメインで拒否される\n受信の記録', icon: 'file-text' }] },
      { id: 'gd', title: 'DC（このドメイン）', icon: 'key-round', nodes: [
        { id: 'd1', title: 'in this domain', detail: 'ドメインのアカウントや\nサーバーごとに拒否', icon: 'shield-x' },
        { id: 'd2', title: 'ドメインの監査', detail: 'Audit NTLM\nauthentication', icon: 'eye' },
        { id: 'd3', title: 'サーバーの例外', detail: 'このドメインの\nサーバーの例外', icon: 'list' },
        { id: 'd4', title: '8004', detail: '接続先のサーバー名を\n含む DC の記録', icon: 'file-text' }] }
    ], links: [{ from: 'o1', to: 'i1', label: 'NTLM' }, { from: 'i1', to: 'd1', label: '検証' }] }] },

  { id: '32-ntlm-authentication-17', title: 'NTLM を減らす段階と、いま使える機能', message: '2026年11月の時点で使えるのは第1段階の監査で、削減の機能は製品に入っている', caption: "左の列は Microsoft が公表した3つの段階で、2026年11月の時点で使えるのは第1段階の監査である。右の列は、すでに製品に入っている NTLMv1 の削除と SSO の制限、SMB の NTLM ブロック、SMB の認証レート リミッターである。",
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'gt', title: 'Microsoft の3つの段階', icon: 'milestone', nodes: [
        { id: 'p1', title: '第1段階：監査', detail: 'Server 2025、Windows 11 24H2 以降\nいま使える', icon: 'eye', tone: 'ok' },
        { id: 'p2', title: '第2段階：2026年後半', detail: 'IAKerb と Local KDC\n2026年11月の時点でプレビュー', icon: 'flask-conical' },
        { id: 'p3', title: '第3段階：次のリリース', detail: 'ネットワークの NTLM を\n既定で無効にする（予定）', icon: 'ban' }] },
      { id: 'gb', title: 'すでに製品にある削減の機能', icon: 'package-check', nodes: [
        { id: 'b1', title: 'NTLMv1 の削除と SSO の制限', detail: 'Server 2025、Windows 11 24H2\nSSO の拒否は 2026年10月13日の更新から既定', icon: 'trash-2' },
        { id: 'b2', title: 'SMB の NTLM ブロック', detail: 'Server 2025、Windows 11 24H2', icon: 'ban' },
        { id: 'b3', title: 'SMB の認証レート リミッター', detail: '既定 2,000 ミリ秒\nServer 2025、Windows 11 24H2 以降', icon: 'timer' }] }
    ], links: [{ from: 'p1', to: 'p2', dx: -40 }, { from: 'p2', to: 'p3', dx: -40 }] }] },

  { id: '32-ntlm-authentication-18', title: 'パスワードの変更後に変更前のパスワードが通る期間', message: 'NTLM のネットワーク アクセスでは、変更後も既定の 5分間は変更前のパスワードが通る',
    blocks: [{ type: 'timeline', phases: ['変更の前', '変更から 5分（既定）', 'その後'], phaseLinks: ['', ''], rows: [
      { title: 'NTLM の\nネットワーク アクセス', icon: 'network', spans: [
        { cols: 1, title: '変更前のパスワードが通る' }, { cols: 1, title: '変更前と変更後の\nどちらも通る', tone: 'warn' }, { cols: 1, title: '変更後だけが通る', tone: 'ok' }] },
      { title: '対話型ログオンと\nKerberos', icon: 'ticket', spans: [
        { cols: 1, title: '変更前のパスワードが通る' }, { cols: 2, title: '変更後だけが通る（延長はない）', tone: 'ok' }] }] }],
    footer: '期間は DC の OldPasswordAllowedPeriod（分）で決まり、値がなければ 5分。ドメイン ユーザーと、パスワードの履歴が 2個以上のときに限る' }
];
