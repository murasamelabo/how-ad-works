// 第67章 セキュリティ監査ログの図（svgfig の型による定義）。中身は diagrams/src/67-security-audit-logs.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '67-security-audit-logs-01', title: '監査ログで分かる範囲と盲点', message: '設定を満たした操作だけが記録され、未設定や上書きでは痕跡が残らない',
    blocks: [{ type: 'grid', groups: [
      { title: '監査ログで追えること', tone: 'ok', cols: 3, rowHeight: 130, items: [
        { name: '認証とログオンの成否', detail: '4768・4769・4776・4624・4625\n時刻・IP・アカウント名', icon: 'log-in' },
        { name: 'アカウントとグループ管理', detail: '4720〜4767・4728・4732\n誰が対象を変更したか', icon: 'users' },
        { name: 'SACL 配下のディレクトリ変更', detail: '4662・5136〜5141\n変更前後の値と操作 GUID', icon: 'database' }] },
      { title: '監査ログだけでは見えない盲点', tone: 'weak', cols: 3, rowHeight: 130, items: [
        { name: '無効なサブカテゴリと SACL 欠如', detail: '設定がなければ操作が成功しても\nSecurity ログへ書かれない', icon: 'eye-off' },
        { name: '他機のログオンと端末内処理', detail: 'ログオンの 4624 は接続先に残り\nDC 側だけでは見えない', icon: 'monitor' },
        { name: '循環上書きによる消失', detail: '上限サイズを超えると古い記録が\n順に消えて追えなくなる', icon: 'refresh-cw' }] }
    ] }] },

  { id: '67-security-audit-logs-02', title: '1回のドメインログオンと共有アクセスで記録が残る機械', message: '認証の検証は DC に、ログオンセッションの開始は端末とサーバーに残る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'gc', title: 'クライアント', icon: 'monitor' }, { id: 'gs', title: 'メンバー サーバー', icon: 'hard-drive' }, { id: 'gd', title: 'DC', icon: S }],
      steps: [
        { id: 'c1', lane: 'gc', row: 0, title: 'サインイン要求', detail: '4624（種類 2）\n4672（特権時）' },
        { id: 'd1', lane: 'gd', row: 0, title: 'TGT 発行（AS）', detail: '4768（成功）\n4771（失敗）' },
        { id: 'c2', lane: 'gc', row: 1, title: 'TGS 要求（Kerberos）', detail: '共有向けのサービス\nチケットを取得' },
        { id: 'd2', lane: 'gd', row: 1, title: 'TGS 発行（Kerberos）', detail: '4769（成功・失敗）' },
        { id: 'c3', lane: 'gc', row: 2, title: '共有へ接続', detail: 'チケット提示または\nNTLM 応答' },
        { id: 's2', lane: 'gs', row: 2, title: 'ネットワーク ログオン', detail: '4624（種類 3）\n4625（失敗時）' },
        { id: 'd3', lane: 'gd', row: 2, title: 'NTLM パススルー検証', detail: '4776（成功・失敗）' }],
      links: [{ from: 'c1', to: 'd1', label: 'TGT 要求' }, { from: 'c2', to: 'd2', label: 'TGS 要求（Kerberos）' }, { from: 'c3', to: 's2', label: '接続' }, { from: 's2', to: 'd3', label: 'NTLM 検証' }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'c3' }] }] },

  { id: '67-security-audit-logs-04', title: '高度な監査ポリシーの適用とサブカテゴリによる記録判定', message: 'SCENoApplyLegacyAuditPolicy=1 では、高度な監査のサブカテゴリが実効値になる',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gg', title: 'GPO での監査設定', icon: 'file-text', nodes: [
        { id: 'g1', title: '基本監査ポリシー', detail: '9 カテゴリの粗い設定\n旧互換の仕組み', icon: 'list' },
        { id: 'g2', title: '高度な監査ポリシー', detail: '10 カテゴリ・約 60項目\n現行の標準設定', icon: 'list-checks', tone: 'ok' }] },
      { id: 'gw', title: '上書きの設定', icon: 'toggle-right', nodes: [
        { id: 'sw', title: '強制上書き設定', detail: 'SCENoApplyLegacyAuditPolicy\n= 1 で基本監査を抑止し\n高度な監査を優先', icon: 'toggle-right' }] },
      { id: 'gl', title: '判定', icon: 'shield-check', nodes: [
        { id: 'lsa', title: 'LSA と Security', detail: 'サブカテゴリごとに\n成功・失敗を判定', icon: 'shield-check' }] }
    ], links: [{ from: 'g1', to: 'sw', label: '抑止', dash: true }, { from: 'g2', to: 'sw', label: '優先適用' }, { from: 'sw', to: 'lsa', label: '実効値' }] }] },

  { id: '67-security-audit-logs-05', title: '認証イベントとログオンイベントの記録分担', message: 'Kerberos は DC へ 4768・4769 が、NTLM は 4776 が残る',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gk', title: 'Kerberos 経路', icon: 'ticket', nodes: [
        { id: 'k2', title: 'DC（KDC）', detail: '4768・4769・4771\n暗号化の種類と発信元 IP', icon: S },
        { id: 'k1', title: 'クライアント', detail: 'TGT と TGS を取得し\nサーバーへ直接提示', icon: 'monitor' },
        { id: 'k3', title: '接続先サーバー', detail: '4624（Kerberos）\nチケットをローカル検証', icon: 'hard-drive' }] },
      { id: 'gn', title: 'NTLM 経路', icon: 'key-round', nodes: [
        { id: 'n1', title: 'クライアント', detail: 'チャレンジへ応答', icon: 'monitor' },
        { id: 'n2', title: '接続先サーバー', detail: '4624／4625（NTLM）\nDC へ検証を転送', icon: 'hard-drive' },
        { id: 'n3', title: 'DC（認証検証）', detail: '4776 のみ記録\n接続先名は残らない', icon: S }] }
    ], links: [{ from: 'k1', to: 'k2', label: 'AS／TGS', n: '1', bi: true }, { from: 'k1', to: 'k3', label: 'AP 提示', n: '2' }, { from: 'n1', to: 'n2', label: '応答', n: '1' }, { from: 'n2', to: 'n3', label: '検証要求', n: '2' }] }] },

  { id: '67-security-audit-logs-06', title: '1つのログオンセッションを追うイベントの連鎖', message: '4624 の TargetLogonId を、4672 と 4648 の SubjectLogonId へ対応させる',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gs', title: '同一コンピューター上の呼出元セッション（共通 Logon ID）', icon: 'link', nodes: [
        { id: 's1', title: '4624 ログオン', detail: 'TargetLogonId\nLogonType', icon: 'log-in' },
        { id: 's2', title: '4672 特権付与', detail: 'SubjectLogonId\n管理者特権一覧', icon: 'crown' },
        { id: 's3', title: '4648 明示資格情報', detail: 'SubjectLogonId（呼出元）\n新規ログオン ID は別', icon: 'key-round' },
        { id: 's4', title: '4634／4647 ログオフ', detail: 'TargetLogonId\n4647：ログオフ開始　4634：セッション終了', icon: 'log-out' }] }
    ], links: [{ from: 's1', to: 's2', n: '1' }, { from: 's2', to: 's3', n: '2' }, { from: 's3', to: 's4', n: '3' }] }],
    footer: '4648 の別資格による新しいログオンの TargetLogonId は別であり、アカウント、PID、時刻、非ゼロの LogonGuid で補助相関する' },

  { id: '67-security-audit-logs-03', title: '複数イベントをつなぐ欄の対応', message: '同一機内は Logon ID、機械間は時刻と IP、5136 は OpCorrelationID で結ぶ',
    blocks: [{ type: 'topology', gap: 40, groups: [
      { id: 'g1', title: '同一コンピューター内\n（Logon ID で結合）', icon: 'monitor', nodes: [
        { id: 'a1', title: '4624 ログオン', detail: 'TargetLogonId', icon: 'log-in' },
        { id: 'a2', title: '4672 特権付与', detail: 'SubjectLogonId', icon: 'crown' },
        { id: 'a3', title: '4634 ログオフ', detail: 'TargetLogonId', icon: 'log-out' }] },
      { id: 'g2', title: '機械をまたぐ通信\n（時刻＋IP＋アカウント名で結合）', icon: 'network', nodes: [
        { id: 'b1', title: 'DC の 4769／4776', detail: '時刻・IP・アカウント名', icon: S },
        { id: 'b2', title: 'サーバーの 4624／4625', detail: '同じ時刻・同じ IP・同じユーザー', icon: 'hard-drive' }] },
      { id: 'g3', title: 'ディレクトリ属性変更\n（OpCorrelationID で結合）', icon: 'database', nodes: [
        { id: 'c1', title: '5136 旧値削除', detail: '%%14675（Value Deleted）', icon: 'minus' },
        { id: 'c2', title: '共通 OpCorrelationID', detail: '1回の変更操作を束ねる', icon: 'link' },
        { id: 'c3', title: '5136 新値追加', detail: '%%14674（Value Added）', icon: 'plus' }] }
    ], links: [{ from: 'a1', to: 'a2', label: '同じ ID' }, { from: 'a2', to: 'a3', label: '同じ ID' }, { from: 'b1', to: 'b2', label: '時刻と IP' }, { from: 'c1', to: 'c2' }, { from: 'c2', to: 'c3' }] }] },

  { id: '67-security-audit-logs-07', title: 'アカウント管理・グループ変更・ロックアウトのイベントの流れ', message: '管理操作は書き込みを受けた DC に記録され、4740 の記録元は Computer で確認する',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gt', title: 'アカウントとグループ管理（書き込みを受けた DC）', icon: 'users', nodes: [
        { id: 't1', title: 'ユーザー管理', detail: '4720 作成・4723 変更\n4724 リセット・4726 削除', icon: 'user-cog' },
        { id: 't2', title: 'グループ管理', detail: '4728 グローバル\n4732 ローカル・4756', icon: 'users' },
        { id: 't3', title: 'PC・SIDHistory', detail: '4741〜4743 作成〜削除\n4765・4766 SIDHistory', icon: 'monitor' }] },
      { id: 'gb', title: 'パスワード誤りからロックアウト・解除まで', icon: 'lock', nodes: [
        { id: 'b1', title: '誤パスワード試行', detail: '4771／4776（DC）\n4625（対象機）', icon: 'key-round' },
        { id: 'b2', title: 'しきい値到達・4740', detail: '記録した DC を確認\nCaller Computer Name', icon: 'lock', tone: 'ng' },
        { id: 'b3', title: '解除・4767', detail: '管理者による解除\nSubject に実行者', icon: 'lock-open', tone: 'ok' }] }
    ], links: [{ from: 'b1', to: 'b2', label: '超過', n: '1' }, { from: 'b2', to: 'b3', label: '解除', n: '2' }] }],
    footer: 'ロックアウト 4740 の記録元は Computer で確認し、PDC だけに限定しない' },

  { id: '67-security-audit-logs-08', title: '4662と5136が記録されるまでの2つの条件', message: 'サブカテゴリと SACL の両方がそろったときだけ、イベントが生成される',
    blocks: [{ type: 'topology', gap: 160, groups: [
      { id: 'gg', title: '4662・5136 が記録されるまでの二段階判定', icon: 'list-checks', nodes: [
        { id: 'op', title: 'ディレクトリ操作', detail: '属性変更・作成\n削除・制御権', icon: 'database' },
        { id: 'g1', title: '条件 1 サブカテゴリ', detail: 'DS Access または\nDS Changes 有効', icon: 'toggle-right' },
        { id: 'g2', title: '条件 2 SACL 設定', detail: '対象オブジェクトに\n該当権利の SACL', icon: 'shield-check' }] },
      { id: 'gr', title: '結果', icon: 'file-search', nodes: [
        { id: 'ok', title: 'イベント記録', detail: '4662 または\n5136〜5141', icon: 'circle-check', tone: 'ok' },
        { id: 'ng', title: '記録されない', detail: '操作は成功しても\nログに残らない', icon: 'eye-off', tone: 'ng' }] }
    ], links: [{ from: 'op', to: 'g1', n: '1' }, { from: 'g1', to: 'g2', label: '有効', n: '2' }, { from: 'g2', to: 'ok', label: '一致', tone: 'ok' }, { from: 'g2', to: 'ng', label: '欠如', tone: 'ng' }] }] },

  { id: '67-security-audit-logs-09', title: '5136で旧値削除と新値追加が Correlation ID で対になる仕組み', message: '属性の上書きは 2件に分かれ、共通の OpCorrelationID で 1回の変更に復元できる',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'gq', title: '操作', icon: 'pencil', nodes: [{ id: 'req', title: '属性の上書き', detail: '例：description\nInitial → Updated', icon: 'pencil' }] },
      { id: 'gp', title: 'Security ログの\n5136（2件で 1 組）', icon: 'file-text', nodes: [
        { id: 'd1', title: '1件目：旧値の削除', detail: 'OperationType: %%14675\nAttributeValue: InitialNote', icon: 'minus' },
        { id: 'd2', title: '2件目：新値の追加', detail: 'OperationType: %%14674\nAttributeValue: UpdatedNote', icon: 'plus' }] },
      { id: 'gc', title: '対応づけ', icon: 'link', nodes: [{ id: 'cor', title: '共通 Correlation ID', detail: '同一 GUID で束ね\n変更前後を復元', icon: 'link', tone: 'ok' }] }
    ], links: [{ from: 'req', to: 'd1', n: '1' }, { from: 'req', to: 'd2', n: '2' }, { from: 'd1', to: 'cor' }, { from: 'd2', to: 'cor' }] }] },

  { id: '67-security-audit-logs-10', title: '監査イベントの生成から循環上書きと中央転送までの流れ', message: 'ローカルの Security.evtx は循環上書きされるので、WEF や SIEM で中央保管する',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gg', title: '監査イベントのローカル保持と中央転送', icon: 'workflow', nodes: [
        { id: 'n1', title: 'LSA 監査出力', detail: '認証・ログオン\nDS 変更を書込', icon: 'shield-check' },
        { id: 'n2', title: 'ローカル evtx', detail: '既定は循環上書き\n上限で順に消失', icon: 'hard-drive', tone: 'warn' },
        { id: 'n3', title: '転送・収集', detail: 'WEF や SIEM で\n継続的に収集', icon: 'send' },
        { id: 'n4', title: '中央保管', detail: '全 DC を統合\n1102 後も保持', icon: 'database', tone: 'ok' }] }
    ], links: [{ from: 'n1', to: 'n2', n: '1' }, { from: 'n2', to: 'n3', n: '2' }, { from: 'n3', to: 'n4', n: '3' }] }] },

  { id: '67-security-audit-logs-11', title: 'SACL を配置する主要な対象と継承の範囲', message: 'SACL は対象を限定して置き、全面読み取り監査によるログ溢れを防ぐ',
    caption: 'ドメインルート・AdminSDHolder・Policies・特権グループへ対象を限定して配置し、全面読み取り監査によるログ溢れを防ぐ。',
    blocks: [{ type: 'topology', gap: 160, groups: [
      { id: 'gt', title: 'SACL を配置する、対象を限定した主要箇所', icon: 'shield-check', nodes: [
        { id: 's1', title: 'ドメイン ルート', detail: 'WriteDacl・WriteOwner・複製権限（4662）', icon: 'network' },
        { id: 's2', title: 'CN=AdminSDHolder', detail: '特権アカウントへ SDProp で自動反映', icon: 'shield' },
        { id: 's3', title: 'CN=Policies,CN=System', detail: 'groupPolicyContainer の変更（5136）', icon: 'file-text' },
        { id: 's4', title: '特権グループと重要 OU', detail: 'member 追加・アカウント作成・移動・削除', icon: 'users' }] },
      { id: 'gw', title: '避けるべき配置', icon: 'ban', nodes: [
        { id: 'w1', title: '避けるべき配置', detail: 'ドメイン ルートの\n全面 ReadProperty\n\n4662 が急増し\n数分で上書き', icon: 'triangle-alert', tone: 'ng' }] }
    ], links: [{ from: 's1', to: 'w1', label: '注意', dash: true }] }] },

];
