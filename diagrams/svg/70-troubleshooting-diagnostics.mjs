// 第70章 トラブルシューティングと診断の図（svgfig の型による定義）。中身は diagrams/src/70-troubleshooting-diagnostics.mjs と同じ。
export const figures = [
  { id: '70-troubleshooting-diagnostics-01', title: '症状から最初の確認コマンドと該当章へ分岐する判断の流れ', message: '影響範囲と下位基盤を先に確認し、症状ごとに最初の確認コマンドと該当章へ分岐する',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gs', title: '最初に確認する', icon: 'list-checks', nodes: [
        { id: 'start', title: '① 影響範囲と下位基盤を確認', detail: '1台・拠点・特定ユーザー・\n時間帯を切り分け、\nResolve-DnsName・w32tm・\nTest-NetConnectionで\nDNS・時刻・RPCを確かめる', icon: 'search' }] },
      { id: 'gb', title: '観測された症状ごとの最初の確認と詳しい章', icon: 'git-branch', nodes: [
        { id: 'b_auth', title: 'ログオン失敗・ロックアウト', detail: '4625・4771・4740・netlogon.log\n第30・31・33・64章', icon: 'lock' },
        { id: 'b_join', title: 'DC 探索・参加失敗', detail: 'nltest /dsgetdc・NetSetup.LOG\n第1・5・6・12章', icon: 'log-in' },
        { id: 'b_repl', title: '複製遅延・SYSVOL 不整合', detail: 'repadmin /showrepl・DFSRログ\n第10〜13章・第26章', icon: 'refresh-cw' },
        { id: 'b_gpo', title: 'GPO 不適用', detail: 'gpresult /h・DelegationのRead権\n第42・43・45章', icon: 'file-text' },
        { id: 'b_acl', title: '権限拒否・保護アカウント', detail: '実効アクセス・adminCount・継承\n第37〜39・41章', icon: 'shield-alert' },
        { id: 'b_cert', title: '証明書・LDAPS 失敗', detail: 'certutil -verify -urlfetch・KDC 39/41\n第18・57・58章', icon: 'badge-check' },
        { id: 'b_perf', title: 'DC 応答遅延・高 CPU・詰まり', detail: '1644・AD Diagnostics・Netlogon\n第17・69章', icon: 'gauge' }] }
    ], links: [
      { from: 'start', to: 'b_auth', label: '認証/ロック' }, { from: 'start', to: 'b_join', label: '探索/参加' }, { from: 'start', to: 'b_repl', label: '複製' }, { from: 'start', to: 'b_gpo', label: 'GPO' },
      { from: 'start', to: 'b_acl', label: '権限/ACL' }, { from: 'start', to: 'b_cert', label: '証明書' }, { from: 'start', to: 'b_perf', label: '性能/遅延' }] }],
    footer: '調査後の復旧（全分岐共通）：一時有効化した dbflag・NTDS Diagnostics・CAPI2 等を必ず既定へ戻す', footerStrong: true },

  { id: '70-troubleshooting-diagnostics-04', title: '症状の範囲から疑うものを絞る', message: '症状の範囲が決まると、先に調べる層の候補を絞れる',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'g1', title: '症状の範囲', icon: 'scan-search', nodes: [
        { id: 'sc0', title: 'ある1台の端末', detail: 'どの利用者も失敗する', icon: 'monitor' },
        { id: 'sc1', title: '特定の拠点', detail: '遅い、または失敗する', icon: 'building-2' },
        { id: 'sc2', title: '特定の利用者', detail: 'どの端末でも失敗する', icon: 'user' },
        { id: 'sc3', title: '時間で変わる', detail: '成功と失敗が混ざる', icon: 'clock' }] },
      { id: 'g2', title: '疑うもの', icon: 'search', nodes: [
        { id: 'su0', title: '端末の設定と状態', detail: 'DNSサーバーの設定の誤り、時刻のずれ、セキュア チャネルの破損\n端末のファイアウォールやキャッシュの問題' },
        { id: 'su1', title: 'サイトの定義、通信、拠点の DC', detail: 'サイトとサブネットの未定義、拠点のDCへの通信の遮断、拠点のDCの複製停止\nRODCのパスワード複製ポリシー' },
        { id: 'su2', title: 'アカウントの状態、トークン、ACL', detail: 'ロックアウト、期限切れ、Protected Users、認証ポリシー\nLogonWorkstationsの制限、トークンの大きさ、ACLと継承の停止' },
        { id: 'su3', title: 'DC 間の差とサービスの停止', detail: '複製の遅れで、一部のDCにだけ古いデータが残る\nADWS、DFSR、KDC、CAの停止、UBRの違うDCの混在' }] }
    ], links: [{ from: 'sc0', to: 'su0' }, { from: 'sc1', to: 'su1' }, { from: 'sc2', to: 'su2' }, { from: 'sc3', to: 'su3' }] }] },

  { id: '70-troubleshooting-diagnostics-02', title: 'アカウントロックアウト発生源を PDC から発信元端末へたどる経路', message: 'PDC エミュレーターを起点に、4740・4625・netlogon.log の順で送り元をさかのぼる',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ls', title: '本当の送り元', icon: 'monitor' }, { id: 'lm', title: '中継したサーバー', icon: 'server' }, { id: 'la', title: '認証した DC', icon: 'server' }, { id: 'lp', title: 'PDC エミュレーター', icon: 'key-round' }],
      steps: [
        { id: 'lsc', lane: 'ls', row: 0, title: '古いパスワード', detail: '資格情報マネージャー\nや切断したRDPなどが\n送り続ける' },
        { id: 'lmc', lane: 'lm', row: 0, title: 'NTLM を\nDC へ中継', detail: 'Web、ファイル、VPN\nRADIUS、Exchange' },
        { id: 'lac', lane: 'la', row: 0, title: 'PDC への照会経路', detail: '不一致時の転送と\nPDCへの到達を確認する' },
        { id: 'lpc', lane: 'lp', row: 0, title: '調査の起点', detail: '4740の記録元を確認\nlockoutTimeの発生元と\n伝播を追う' },
        { id: 'lp4', lane: 'lp', row: 1, title: '4740を読む', detail: 'ComputerとCaller\nComputer Nameを\n照合する' },
        { id: 'lm4', lane: 'lm', row: 1, title: '4625を読む', detail: '同じ時刻の4625の\nSource Network\nAddressを確かめる' },
        { id: 'ls4', lane: 'ls', row: 1, title: '送り元を特定', detail: 'netlogon.logの\nfrom CLIENT_PCと\n照合する', tone: 'ok' }],
      links: [{ from: 'lsc', to: 'lmc', n: '1' }, { from: 'lmc', to: 'lac', n: '2' }, { from: 'lac', to: 'lpc', n: '3' }, { from: 'lpc', to: 'lp4', n: '4' }, { from: 'lp4', to: 'lm4', n: '5' }, { from: 'lm4', to: 'ls4', n: '6' }] }] },

  { id: '70-troubleshooting-diagnostics-06', title: '4625と Kerberos のイベントが記録される場所', message: '失敗コードは要求を受けた DC に、4625はログオンしようとしたコンピューターに記録される',
    blocks: [{ type: 'topology', gap: 250, groups: [
      { id: 'gc', title: 'ログオンする PC', icon: 'monitor', nodes: [
        { id: 'cl', title: 'ログオンする PC', detail: 'Securityログ', icon: 'monitor' },
        { id: 'e1', title: '4625（ログオンの失敗）', detail: 'Statusは多くの場合0xC000006D\n原因はSub Statusを読む' }] },
      { id: 'gd', title: 'DC（KDC）', icon: 'server', nodes: [
        { id: 'dc', title: 'DC（KDC）', detail: 'Securityログ', icon: 'server' },
        { id: 'e2', title: '4771（事前認証の失敗）', detail: '4768・4769も失敗コードを記録する\n失敗の監査を有効にしたときだけ記録' }] }
    ], links: [{ from: 'cl', to: 'dc', label: 'Kerberosの事前認証の要求', n: '1', dy: -16 }, { from: 'dc', to: 'cl', label: 'KRB-ERROR（失敗コード）', n: '2', dy: 16 }, { from: 'cl', to: 'e1', dash: true }, { from: 'dc', to: 'e2', dash: true }] },
      { type: 'matrix', labelWidth: 330, rowHeight: 50, columns: [{ title: '4625 の Status／Sub Status' }, { title: 'Kerberos のエラー' }], rows: [
        { title: 'パスワードまたは鍵の不一致', cells: ['0xC000006A', '0x18'] },
        { title: 'アカウントのロックアウト', cells: ['0xC0000234', '0x12'] },
        { title: '時計のずれ（許容差は既定5分）', cells: ['0xC0000133', '0x25'] }] }],
    footer: '4625 の Status／Sub Status と Kerberos のエラーの対応（主な例）' },

  { id: '70-troubleshooting-diagnostics-05', title: 'ドメイン参加の段階と失敗の番号', message: 'SRV の解決、DC の応答、認証と権限、アカウント作成の順に進み、段階ごとに失敗の番号が違う',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '失敗の番号', steps: [
      { title: 'SRV を引く', detail: 'DNSでDCのSRV\nレコードを解決する' },
      { title: 'DC の応答', detail: 'LDAP pingで\nDCの応答を得る' },
      { title: '認証と権限', detail: '選んだDCで認証し、\nOUで作る権限を確かめる' },
      { title: 'アカウント作成', detail: '既存のアカウントを\n探して作成する（0x525は正常）' }],
      responses: [
        { title: '0x54b：SRV を引けない', detail: 'NICのDNSがインターネットのDNSを指し、\nSRVを引けない\nDCを選ぶ行がなく0x54bで終わる', tone: 'ng' },
        { title: '0x54b：DC に届かない', detail: 'SRVは引けたが、UDP 389が途中で止まり、\nどの候補のDCからも応答がない', tone: 'ng' },
        { title: '0x5、0xaac：認証と権限', detail: '0x5：OUでコンピューターを作る権限がない\n0xaac：既存のアカウントの再利用が\n制限（KB5020276以降）で拒否される', tone: 'ng' },
        null] }],
    footer: 'ドメイン参加の処理は、NetSetup.LOG に残る順に進む' },

  { id: '70-troubleshooting-diagnostics-03', title: 'ドメインに連絡できないときに次に見る場所を選ぶ分岐', message: '画面のエラーが同じでも、止まった段階によって次に調べる場所が分かれる',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '止まったときに次に調べる場所', steps: [
      { title: 'DNS で SRV を引けるか', detail: '引けない場合は\nDNSを調べる' },
      { title: 'DC Locator が DC を返すか', detail: '返さない場合は\nDCへの到達を調べる' },
      { title: 'NetSetup.LOG を読む', detail: 'DCを選んだ後、どの\n段階で止まったか' }],
      responses: [
        { title: '引けない：DNS を調べる', detail: 'NetSetup.LOGは0x54b\n端末のDNSサーバーの指定、\n_msdcsのSRVレコード（第5章 4.7節）', tone: 'ng' },
        { title: '返さない：DC への到達を調べる', detail: 'NetSetup.LOGは同じ0x54b\nLDAP ping（UDP 389）、\n途中のファイアウォール（第5章 4.7.5節）', tone: 'ng' },
        { title: '後の段階：認証と権限を調べる', detail: '0x5、0xaac など\nアカウントを作る権限、\n既存のアカウントの再利用（第1章 2.8.3節）', tone: 'ng' }] }],
    footer: 'SRV を引けない場合も、DC に到達できない場合も、NetSetup.LOG は同じ0x54b で終わる', footerStrong: true },

  { id: '70-troubleshooting-diagnostics-07', title: 'セキュア チャネルが壊れる経緯と修復', message: 'スナップショットへ戻すと端末のパスワードが AD と食い違い、-Repair で両方がそろう',
    blocks: [{ type: 'timeline', phases: ['① スナップショットを取る', '② パスワードの更新', '③ 端末を戻す', '④ 修復する'], labelWidth: 220, rowHeight: 110, rows: [
      { title: '操作', icon: 'terminal', spans: [
        { title: 'スナップショットを取る', detail: 'ADと端末の状態を保存', icon: 'camera' },
        { title: 'パスワードの更新', detail: '端末とADの両方で更新', icon: 'key-round' },
        { title: '端末を戻す', detail: 'スナップショットへ', icon: 'undo-2' },
        { title: '修復する', detail: '-Repairを実行', icon: 'wrench' }] },
      { title: '端末と AD の\nパスワード', icon: 'key-round', spans: [
        { title: '一致', detail: '端末のパスワードと\nADのパスワードが同じ', tone: 'ok' },
        { title: '一致', detail: '更新後の新しい\nパスワードが両方に入る', tone: 'ok' },
        { title: '食い違い', detail: '端末は古いパスワード\nADは新しいパスワード', tone: 'ng' },
        { title: '一致', detail: '端末とADの\nパスワードがそろう', tone: 'ok' }] }] }],
    footer: '巻き戻しを確かめる手がかり：AD の pwdLastSet が、端末の知る最後のパスワードの変更より新しい。\nSystem ログの日付が数か月飛び、Kernel-General のイベント ID 12 が最近の日時', footerStrong: false },

  { id: '70-troubleshooting-diagnostics-09', title: 'SYSVOL がそろわない理由', message: 'GPC はディレクトリの複製、GPT は DFSR で届くので、DFSR が止まると GPT だけ古いまま残る',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'd1', title: 'DC01', icon: 'server', nodes: [
        { id: 'gpc1', title: 'GPC（AD のオブジェクト）', detail: 'versionNumber：新しい値', icon: 'database' },
        { id: 'gpt1', title: 'GPT（SYSVOL のファイル）', detail: 'GPT.INIのVersion：新しい値', icon: 'folder' }] },
      { id: 'd2', title: 'DC02：DFSR が止まっている', icon: 'server-off', nodes: [
        { id: 'gpc2', title: 'GPC（AD のオブジェクト）', detail: 'versionNumber：新しい値', icon: 'database', tone: 'ok' },
        { id: 'gpt2', title: 'GPT（SYSVOL のファイル）', detail: 'GPT.INIのVersion：古いまま', icon: 'folder', tone: 'ng' }] }
    ], links: [{ from: 'gpc1', to: 'gpc2', label: 'ディレクトリの複製' }, { from: 'gpt1', to: 'gpt2', label: 'DFSRの複製' }] },
      { type: 'grid', groups: [{ title: 'SYSVOL の食い違いを疑うときに各 DC で確かめる3点', cols: 3, rowHeight: 90, items: [
        { name: '① 共有', detail: 'net shareで、SYSVOLと\nNETLOGONが見えるか', icon: 'folder-open' },
        { name: '② DFSRのログ', detail: '4012：鮮度の保護が停止\n2213：ダーティ シャットダウン', icon: 'scroll-text' },
        { name: '③ バージョン', detail: 'GPT.INIのVersionと\nGPCのversionNumberが同じか', icon: 'hash' }] }] }] },

  { id: '70-troubleshooting-diagnostics-10', title: 'GPO が反映されない原因を段階で探す', message: 'GPO の反映を4段階に分け、止まった段階を特定してからその段階の原因を調べる',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '各段階で起きる原因', steps: [
      { title: '候補の選択', detail: 'リンクの場所と\nループバックの有無' },
      { title: 'フィルターと権限', detail: 'フィルターと\nReadの権限' },
      { title: 'GPC と GPT の取得', detail: 'ADのGPCと\nSYSVOLのGPT' },
      { title: 'CSE の適用', detail: '再ログオンや再起動\n低速リンクの判定' }],
      responses: [
        { title: '構成の取り違え', detail: 'コンピューターの構成を\nユーザーのOUにリンクしても\n適用されない', tone: 'ng' },
        { title: 'MS16-072 の Read 不足', detail: 'Authenticated Usersを外すと、\nコンピューターがGPOを読めず\n適用されない', tone: 'ng' },
        { title: '取得の失敗', detail: 'イベント1058、1030\n（LDAPなら1129、1006）\nActivityIDで流れを読む', tone: 'ng' },
        { title: '同期処理と低速リンク', detail: '再ログオンか再起動が必要\n低速リンクで一部のCSEが\n既定では処理されない', tone: 'ng' }] }],
    footer: '適用されなかった GPO の確かめ方：gpresult /h で、適用されなかった GPO とその理由を一覧で確かめる', footerStrong: true },

  { id: '70-troubleshooting-diagnostics-11', title: '証明書の失敗を 3つの段階に分ける', message: 'TLS と名前、失効の確認、アカウントへの対応付けの順に、原因の例と確かめるものを示す',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'g1', title: '段階 1', icon: 'lock', nodes: [
        { id: 's1', title: '① TLS と名前', detail: 'LDAPSの接続（636、3269）', icon: 'lock' },
        { id: 'c1', title: '原因の例', detail: '接続に使った名前がSANにない\n期限切れや意図しない証明書\n秘密鍵の読み取り権限の不足', tone: 'ng' },
        { id: 'k1', title: '確かめるもの', detail: 'SystemログのSchannel\n36870、36888\nCBTのイベント3039', tone: 'ok' }] },
      { id: 'g2', title: '段階 2', icon: 'ban', nodes: [
        { id: 's2', title: '② 失効の確認', detail: 'CRLとOCSP\nPKINITでも確かめる', icon: 'ban' },
        { id: 'c2', title: '原因の例', detail: 'DC（SYSTEM）からHTTPのCDPに\n届かない（ファイアウォール、プロキシ）', tone: 'ng' },
        { id: 'k2', title: '確かめるもの', detail: 'certutil -verify -urlfetch\nCAPI2 Operationalログ', tone: 'ok' }] },
      { id: 'g3', title: '段階 3', icon: 'link', nodes: [
        { id: 's3', title: '③ 対応付け', detail: 'KB5014754の\nFull Enforcement', icon: 'link' },
        { id: 'c3', title: '原因の例', detail: 'SID拡張のない証明書で、\n強い形式の対応付けがない\n（SIDの不一致は41）', tone: 'ng' },
        { id: 'k3', title: '確かめるもの', detail: 'DCのSystemログ\nイベント39（拒否）\nイベント41（SIDの不一致）', tone: 'ok' }] }
    ], links: [{ from: 's1', to: 'c1', dash: true }, { from: 'c1', to: 'k1' }, { from: 's2', to: 'c2', dash: true }, { from: 'c2', to: 'k2' }, { from: 's3', to: 'c3', dash: true }, { from: 'c3', to: 'k3' }, { from: 's1', to: 's2' }, { from: 's2', to: 's3' }] }] }
];
