// 第53章 無線ポリシーの図（svgfig の型による定義）。中身は diagrams/src/53-wireless-policy.mjs と同じ。
export const figures = [
  { id: '53-wireless-policy-04', title: 'SSID だけでは接続先を確かめられない', message: '同じ SSID の AP が 2つあるとき、端末は NPS のサーバー証明書の検証で見分ける',
    blocks: [{ type: 'compare', panels: [
      { title: '正規のネットワーク', flow: [
        { title: 'Windows 端末', detail: '同じSSIDを見つけた', icon: 'monitor', label: '接続を試す' },
        { title: 'アクセスポイント', detail: '企業のAP', icon: 'wifi', label: '認証を中継' },
        { title: 'NPS', detail: '企業のCAが発行した\nサーバー証明書', icon: 'server', label: '検証' }],
        result: { ok: true, title: '接続する', detail: 'サーバー証明書を\n検証できた' } },
      { title: '同じ SSID を広告する不正な AP', flow: [
        { title: 'Windows 端末', detail: '同じSSIDを見つけた', icon: 'monitor', label: '接続を試す' },
        { title: '不正な AP', detail: '同じSSIDを広告する', icon: 'wifi', label: '認証を中継' },
        { title: '不正な認証サーバー', detail: '信頼されたCAに\nつながらない証明書', icon: 'server', label: '検証' }],
        result: { ok: false, title: '接続しない', detail: 'サーバー証明書の\n検証に失敗' } }
    ] }],
    footer: '検証を無効にすると、不正なネットワークへ知らずにつながるおそれがある', footerStrong: true },

  { id: '53-wireless-policy-05', title: '端末に届く3つのもの', message: 'プロファイルと 2種類の証明書は別の経路で届き、3つそろって EAP が成立する',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'ds', title: '届ける経路', icon: 'send', nodes: [
        { id: 'r1', title: 'GPO の無線の拡張', detail: 'WLANプロファイルを届ける', icon: 'file-cog' },
        { id: 'r2', title: '信頼されたルートの配布', detail: 'ルート証明書を届ける', icon: 'shield-check' },
        { id: 'r3', title: '証明書の自動登録', detail: 'クライアント証明書を届ける', icon: 'badge-check' }] },
      { id: 'pc', title: 'Windows 端末', icon: 'monitor', nodes: [
        { id: 't1', title: 'WLAN プロファイル', detail: 'SSID・認証方式\nEAPの設定', icon: 'wifi' },
        { id: 't2', title: 'ルート証明書', detail: '信頼されたルートの\nストアに置く', icon: 'file-text' },
        { id: 't3', title: '個人の証明書', detail: '秘密鍵付き', icon: 'key-round' }] },
      { id: 'ea', title: '認証の成立', icon: 'lock', nodes: [
        { id: 'hub', title: 'EAP の認証', detail: '3つがそろって\n初めて成立する\n\nどれかが欠ければ\n接続できない', icon: 'circle-check' }] }
    ], links: [{ from: 'r1', to: 't1' }, { from: 'r2', to: 't2' }, { from: 'r3', to: 't3' }, { from: 't1', to: 'hub' }, { from: 't2', to: 'hub' }, { from: 't3', to: 'hub' }] }],
    footer: 'プロファイルが届いても、秘密鍵付きの証明書がなければ、EAP-TLS は成立しない\n証明書の自動登録に成功しても、プロファイルのサーバー名検証が違うと接続できない' },

  { id: '53-wireless-policy-03', title: '無線 GPO の編集・端末への反映・接続時の認証', message: 'GPO は無線プロファイルを端末へ届けるまで。接続を許可するかどうかは NPS が決める',
    blocks: [{ type: 'lanes', lanes: [{ id: 'mg', title: '管理側（GPO）', icon: 'file-cog' }, { id: 'tm', title: '端末', icon: 'monitor' }, { id: 'np', title: 'NPS（RADIUS）', icon: 'server' }],
      steps: [
        { id: 'mg0', lane: 'mg', row: 0, title: '無線の方針を編集', detail: 'GPOでSSID・認証方式\nEAPの設定を決める' },
        { id: 'tm0', lane: 'tm', row: 0, title: 'プロファイルを取得', detail: 'SSIDとEAP方式を参照' },
        { id: 'tm1', lane: 'tm', row: 1, title: '認証を始める', detail: 'プロファイルのEAP方式で\nAP経由で接続する' },
        { id: 'np1', lane: 'np', row: 1, title: '接続要求を評価', detail: 'サーバー側で認可する' }],
      links: [{ from: 'mg0', to: 'tm0', label: 'GPOで配布', n: 1 }, { from: 'tm1', to: 'np1', label: 'AP経由で認証', n: 2 }, { from: 'tm0', to: 'tm1' }] }],
    footer: '方針の配布と接続の可否は別：WLAN プロファイルは接続先と認証方式を渡す\n秘密鍵や利用者の資格情報はプロファイルに含めない', footerStrong: true },

  { id: '53-wireless-policy-01', title: 'EAP の相手と RADIUS 中継', message: 'EAP は端末と NPS の間で進み、AP が EAPOL と RADIUS を中継する',
    blocks: [{ type: 'topology',     gap: 160, groups: [
      { id: 'pc', title: 'Windows 端末', icon: 'monitor', nodes: [
            { id: 'sup', title: 'サプリカント', detail: 'GPOの無線プロファイル\nクライアントの資格情報' }] },
      { id: 'mid', title: '中継と信頼の基盤', icon: 'network', nodes: [
        { id: 'ap', title: 'アクセスポイント', detail: 'EAPメッセージを中継し\n認証結果で通信の\n可否を決める' },
        { id: 'pki', title: 'PKI：証明書の信頼', detail: '事前に配布したCAの\n情報や失効情報を\n証明書の検証に使う\nクライアントの検証は\nEAP-TLSのとき' }] },
      { id: 'ns', title: 'NPS と AD DS', icon: 'server', nodes: [
        { id: 'eap', title: '認証と認可', detail: 'RADIUSサーバー\nEAPはここで終端\n接続を許可するか判断' },
        { id: 'adn', title: 'AD DS', detail: 'アカウント・グループ' }] }
    ], links: [{ from: 'sup', to: 'ap', label: 'EAPOL', bi: true }, { from: 'ap', to: 'eap', label: 'RADIUS', bi: true },
      { from: 'pki', to: 'sup', label: 'サーバーを検証', dash: true }, { from: 'pki', to: 'eap', label: 'クライアントを検証', dash: true },
      { from: 'eap', to: 'adn', label: 'アカウントを参照' }] }],
    relabel: { 'EAP-TLS：クライアントを検証': 'クライアントを検証' },
    footer: 'NPS の RADIUS クライアントは AP である。AD DS は NPS がアカウントを参照する先で、破線は証明書の検証で PKI の情報を参照する関係である' },

  { id: '53-wireless-policy-06', title: 'NPS が要求を判定する順序', message: 'NPS は AP の登録、接続要求ポリシー、ネットワーク ポリシーの順に判定し、すべてに合えば許可する',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: 'いいえ：右の結果へ',
      steps: [
        { title: 'AP は登録済みの\nRADIUS クライアントか', detail: 'RADIUSクライアントとして\n登録する\n共有秘密をAPとNPSで\n合わせる\nはい：次の判定へ' },
        { title: '接続要求ポリシーに\n合うか', detail: '既定の1件だけなら、\nNPSがローカルで処理する\n転送するポリシーに合えば、\nリモートRADIUSへ転送\nはい：次の判定へ' },
        { title: 'ネットワークポリシーに\n合うか', detail: '一覧の順に、条件と制約の\n両方を見る\nAccess Permissionの\n許可か拒否に従う\nはい：許可へ' },
        { title: 'Access-Accept と属性を\nAP へ返す', tone: 'ok' }],
      responses: [
        { title: '要求を受け付けない', detail: 'APの登録や共有秘密が違う\n利用者証明書を発行し直しても\n解決しない', tone: 'ng' },
        { title: 'Access-Reject', detail: 'どの接続要求ポリシーにも\n合わなかった', tone: 'ng' },
        { title: 'Access-Reject', detail: '条件に合っても制約に合わない\nAccess Permissionが拒否', tone: 'ng' }, null] }] },

  { id: '53-wireless-policy-07', title: 'EAP-TLS で互いに確かめるもの', message: '端末が NPS のサーバー証明書を、NPS が端末のクライアント証明書と秘密鍵を確かめる',
    blocks: [{ type: 'topology',     gap: 260, groups: [
      { id: 'c', title: '端末の側', icon: 'monitor', nodes: [
        { id: 'cl', title: 'Windows 端末', detail: 'クライアント証明書と\n秘密鍵を持つ', icon: 'monitor' },
        { id: 'k1', title: '端末が確かめるサーバー証明書', detail: 'サブジェクト名に値がある\nEKUにServer Authenticationを含む\n信頼されたルートCAにつながる\nSANを使うならサーバーのDNS名を含む\nプロファイルで許可したサーバー名と一致する\n失効していない', icon: 'list-checks' }] },
      { id: 's', title: 'NPS の側', icon: 'server', nodes: [
        { id: 'sv', title: 'NPS', detail: 'サーバー証明書を持つ', icon: 'server' },
        { id: 'k2', title: 'NPS が確かめるクライアント証明書', detail: '秘密鍵を持っている\nEKUにClient Authenticationを含む\nSID拡張または強い対応付けを持つ\nユーザー証明書はSANにUPN\nコンピューター証明書はSANにFQDN\n証明書チェーンの失効を確かめる（既定）', icon: 'list-checks' }] }
    ], links: [{ from: 'sv', to: 'cl', label: 'サーバー証明書を示す', n: 1, dy: -14 }, { from: 'cl', to: 'sv', label: 'クライアント証明書を示す', n: 2, dy: 14 },
      { from: 'cl', to: 'k1', label: '確かめる', dash: true }, { from: 'sv', to: 'k2', label: '確かめる', dash: true }] }] },

  { id: '53-wireless-policy-08', title: '選べる EAP 方式と、NPS の一覧にある方式', message: 'プロファイルで選べる 7 方式と、NPS に追加できる 3 方式は、2 方式だけ重なる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g2', title: 'NPS の一覧にある方式（3）', icon: 'server', nodes: [
        { id: 'tls', title: 'EAP-TLS', detail: '証明書で認証する\nプロファイルにもある' },
        { id: 'peap', title: 'PEAP', detail: 'TLSトンネルの内側に\nEAPを包む\nプロファイルにもある' },
        { id: 'mschap', title: 'EAP-MSCHAP v2', detail: 'Secured password\nNPSの一覧だけ' }] },
      { id: 'g1', title: 'プロファイルだけの方式（5）', icon: 'wifi', nodes: [
        { id: 'sim', title: 'EAP-SIM' }, { id: 'aka', title: 'EAP-AKA' }, { id: 'akp', title: "EAP-AKA'" },
        { id: 'teap', title: 'TEAP', detail: 'NPSはサーバー側で\nサポートしない', tone: 'ng' },
        { id: 'ttls', title: 'EAP-TTLS', detail: 'NPSはサーバー側で\nサポートしない', tone: 'ng' }] },
      { id: 'gp', title: '注意', icon: 'triangle-alert', nodes: [
        { id: 'gap', title: '選べることと、\nNPS が終端できる\nことは別', detail: 'Windowsのエディターで\nTEAPを選べるのは\nクライアント側の対応に\nすぎない\nTEAPを使うなら、\nサーバー側を支える\n別のRADIUS製品が要る', tone: 'warn' }] }
    ], links: [{ from: 'teap', to: 'gap', dash: true }, { from: 'ttls', to: 'gap', dash: true }] }] },

  { id: '53-wireless-policy-09', title: 'サインインの前後で変わる認証の主体', message: 'サインイン前はコンピューター認証、サインイン後はユーザー認証になりうる',
    blocks: [{ type: 'topology',     gap: 220, groups: [
      { id: 'ga', title: 'サインインの前', icon: 'monitor', nodes: [
        { id: 'a1', title: 'コンピューター認証', detail: '端末の資格情報か証明書で\nネットワークへ接続する', icon: 'monitor' },
        { id: 'a2', title: 'この間に要る通信', detail: '起動時のGPO・ドメインサインイン\nGPSI・証明書の自動登録', icon: 'network' },
        { id: 'uo', title: 'ユーザー認証だけにした場合', detail: 'サインイン前のDC通信が使えない\n構成になることがある\nその場合、起動時のGPOと、初めて\nサインインするユーザーの認証が\nDCに届かない', icon: 'circle-alert', tone: 'ng' }] },
      { id: 'gb', title: 'サインインの後', icon: 'user', nodes: [
        { id: 'b1', title: 'ユーザー認証', detail: '利用者の資格情報と\nグループ条件を使う', icon: 'user-check' },
        { id: 'b2', title: '切り替えで変わりうる', detail: 'VLAN・IPアドレス\nDNS・既存の接続・DC到達性', icon: 'network' }] }
    ], links: [{ from: 'a1', to: 'b1', label: 'サインイン', n: 1 }, { from: 'a1', to: 'a2', dash: true }, { from: 'b1', to: 'b2', dash: true }, { from: 'a2', to: 'uo', dash: true }] }] },

  { id: '53-wireless-policy-10', title: 'Windows 11 がサーバー証明書を信頼する条件', message: 'thumbprint が保存済みか、チェーンとルートが条件に合えば、サーバー証明書を信頼する',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'q', title: '信頼の判定', icon: 'list-checks', nodes: [
        { id: 'c1', title: 'thumbprint が保存済みか', detail: 'サーバー証明書のthumbprintが\nプロファイルに保存されている', icon: 'fingerprint-pattern' },
        { id: 'c2', title: 'チェーンとルートが条件に合うか', detail: 'チェーンを信頼できる\nルートのthumbprintが\nプロファイルに指定されている\n名前の検証を有効にしていれば\nサーバー名も一致する', icon: 'link' },
        { id: 'c3', title: '初回の確認画面', detail: '利用者が受け入れると\nthumbprintが\nプロファイルに加わる', icon: 'user-check' }] },
      { id: 'r', title: '結果と対処', icon: 'shield-check', nodes: [
        { id: 'ok', title: '信頼する', detail: 'どちらかの条件を満たすと\nサーバー証明書を信頼する', icon: 'circle-check', tone: 'ok' },
        { id: 'fix', title: '更新後の対処', detail: '失敗が続くなら\nプロファイルにルートの\nthumbprintを指定する', icon: 'wrench' }] }
    ], links: [{ from: 'c1', to: 'c2', label: 'いいえ' }, { from: 'c2', to: 'c3', label: 'いいえ' }, { from: 'c1', to: 'ok', label: 'はい' }, { from: 'c2', to: 'ok', label: 'はい' }, { from: 'c3', to: 'fix', dash: true }] }] },

  { id: '53-wireless-policy-11', title: '無線認証で使う通信の経路', message: '端末・AP・NPS の認証の通信と、DC や証明書に関わる通信は別の経路を通る',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'pc', title: '端末と GPO の取得先', icon: 'monitor', nodes: [
        { id: 'cl', title: 'Windows 端末', detail: 'プロファイルとGPOで\n設定を受ける' },
        { id: 'dcl', title: 'DC（GPO の取得先）', detail: 'DNS・Kerberos\nLDAP（TCP 389）\nSMB（TCP 445）で\nSYSVOLを読む' }] },
      { id: 'mid', title: '中継と証明書の公開', icon: 'network', nodes: [
        { id: 'ap', title: 'アクセスポイント', detail: 'EAPOLをRADIUSに\n中継する' },
        { id: 'pki', title: 'CA と CDP', detail: '証明書の取得と\n失効確認（HTTP(S)）' }] },
      { id: 'np', title: 'NPS と参照先', icon: 'server', nodes: [
        { id: 'nps', title: 'NPS', detail: 'UDP 1812・1813\n旧来の1645・1646も' },
        { id: 'dcr', title: 'AD DS（NPS の参照先）', detail: 'アカウントとグループ' }] }
    ], links: [{ from: 'cl', to: 'ap', label: 'EAPOL', bi: true }, { from: 'ap', to: 'nps', label: 'RADIUS', bi: true },
      { from: 'pki', to: 'cl', label: 'HTTP(S)', bi: true, dash: true }, { from: 'pki', to: 'nps', label: 'HTTP(S)', bi: true, dash: true },
      { from: 'cl', to: 'dcl', label: 'GPOの取得', bi: true }, { from: 'nps', to: 'dcr', label: 'アカウントの参照' }] }] },

  { id: '53-wireless-policy-02', title: '信頼の準備と認証の段階', message: '準備から業務ネットワークへの到達まで、段階ごとに別の判定がある',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ga', title: '準備と本人の確認', icon: 'user-check', nodes: [
        { id: 'g0', title: '事前の準備', detail: 'GPOプロファイル\nCA・秘密鍵', icon: 'file-cog' },
        { id: 'g1', title: 'サーバー証明書検証', detail: '信頼・プロファイル\n名前', icon: 'badge-check' },
        { id: 'g2', title: 'クライアント認証', detail: 'ユーザーまたは\nコンピューター', icon: 'user-check' }] },
      { id: 'gb', title: '承認と到達', icon: 'network', nodes: [
        { id: 'last', title: '到達は別の判定', detail: '電波への関連付けに成功しても\n業務ネットワークへ\n届くとは限らない', tone: 'warn' },
        { id: 'g4', title: '業務ネットワーク到達', detail: 'APのVLAN・DHCP\nDNS・DC', icon: 'network' },
        { id: 'g3', title: 'NPS の承認', detail: 'グループ・接続\n方式の条件', icon: 'shield-check' }] }
    ], links: [{ from: 'g0', to: 'g1', label: 'EAP開始', n: 1 }, { from: 'g1', to: 'g2', label: '検証成功', n: 2 }, { from: 'g2', to: 'g3', label: '本人を確認', n: 3 }, { from: 'g3', to: 'g4', label: 'Access-Accept', n: 4 }, { from: 'g4', to: 'last', dash: true }] }] }
];