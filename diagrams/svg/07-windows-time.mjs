// 第7章 Windows の時刻の図（svgfig の型による定義）。中身は diagrams/src/07-windows-time.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '07-windows-time-03', title: '正確さと一貫性は別の指標', message: '時刻がそろっていること（一貫性）と UTC に近いこと（正確さ）は別で、全員が同じ誤った時刻でもそろう',
    blocks: [{ type: 'matrix', labelWidth: 220, rowHeight: 130, columns: [{ title: 'ドメイン内でそろっていない', icon: 'unlink' }, { title: 'ドメイン内でそろっている', icon: 'link' }],
      rows: [
        { title: 'UTC に近い', cells: [
          { title: '別々の外部時刻源に同期', detail: 'ネットワークや設定の差で\n相互差が大きくなることがある' },
          { title: '階層で配り、根が正確に同期', detail: 'ドメイン内がそろい、UTC にも近い\n両方の処理に使える', tone: 'ok' }] },
        { title: 'UTC から遠い', cells: [
          { title: 'どちらも満たさない', detail: '互いのずれも\nUTC とのずれも大きい', tone: 'ng' },
          { title: '全員が同じ誤った時刻', detail: '互いの差は小さいが\nUTC に対する正確さは悪い', tone: 'warn' }] }
      ] },
      { type: 'grid', groups: [{ title: '性質が効く処理', cols: 2, rowHeight: 100, items: [
        { name: '一貫性が効く処理', detail: 'Kerberos のように相手と\n時刻を比べる処理', icon: 'shield-check' },
        { name: '正確さが効く処理', detail: 'ログを外部の記録と\n突き合わせる場面', icon: 'clock' }] }] }] },

  { id: '07-windows-time-01', title: 'ドメインの時刻の階層と外部の時刻源', message: 'フォレスト ルートの PDC エミュレーターが最上位で、外部の時刻源から階層を下へ配られる',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'ex', title: '外部', icon: 'globe', nodes: [{ id: 'ext', title: '外部の時刻源', detail: 'NTP サーバーなど', icon: 'globe' }] },
      { id: 'rd', title: 'フォレスト ルート ドメイン', icon: 'folder-tree', nodes: [
        { id: 'r_pdc', title: 'PDC エミュレーター', detail: '階層の最上位', icon: 'key-round' },
        { id: 'r_dc', title: 'ほかの DC', detail: '点数で上流を選ぶ', icon: S },
        { id: 'r_mem', title: 'メンバー', detail: 'サーバーと端末', icon: 'monitor' }] },
      { id: 'cd', title: '子ドメイン', icon: 'folder-tree', nodes: [
        { id: 'c_pdc', title: 'PDC エミュレーター', detail: '子ドメインの最上位', icon: 'key-round' },
        { id: 'c_dc', title: 'ほかの DC', detail: '点数で上流を選ぶ', icon: S },
        { id: 'c_mem', title: 'メンバー', detail: 'サーバーと端末', icon: 'monitor' }] }
    ], links: [
      { from: 'ext', to: 'r_pdc', label: '手動で指定' },
      { from: 'r_pdc', to: 'r_dc', label: '階層で同期' }, { from: 'r_dc', to: 'r_mem', label: '既定の時刻源' },
      { from: 'r_pdc', to: 'c_pdc', label: '親ドメインの DC から' },
      { from: 'c_pdc', to: 'c_dc', label: '階層で同期' }, { from: 'c_dc', to: 'c_mem', label: '既定の時刻源' }] }],
    footer: '矢印は時刻が配られる向き。2つのドメインはフォレストに含まれ、この階層は複製のトポロジーとは別のもの' },

  { id: '07-windows-time-04', title: 'AD で時刻に頼る処理', message: 'AD の時刻を使う処理は、必要な性質で 3つに分かれる',
    blocks: [{ type: 'grid', groups: [
      { title: '一貫性が必要な処理', cols: 2, rowHeight: 130, items: [
        { name: 'Kerberos 認証', detail: '認証子の時刻を\n自分の時刻と比べる\n既定の許容差は5分', icon: 'shield-check' },
        { name: '複製の競合の解決', detail: 'バージョン、更新時刻、\ninvocation ID の順に\n比べて勝つ値を決める', icon: 'refresh-cw' }] },
      { title: '正確さも必要な場面', cols: 2, rowHeight: 130, items: [
        { name: 'イベントログ', detail: '出来事の順序を読む\n外部の記録と\n突き合わせる場面', icon: 'file-text' }] },
      { title: 'そのほか時刻を使う処理', cols: 2, rowHeight: 110, items: [
        { name: '証明書の有効期間', detail: '有効期間の内か\n時刻で確かめる', icon: 'badge-check' },
        { name: '署名の検証', detail: '検証に\n時刻を使う', icon: 'file-signature' }] }
    ] }] },

  { id: '07-windows-time-05', title: 'W32Time の構成要素と時刻サンプルの流れ', message: '入力プロバイダーのサンプルを集めて Clock Discipline が時計を補正し、NtpServer が時刻を返す',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'in', title: 'W32Time の入力プロバイダー', icon: 'download', nodes: [
        { id: 'ntpc', title: 'NtpClient', detail: '入力プロバイダー\nネットワークから取得', icon: 'network' },
        { id: 'vmic', title: 'VMICTimeProvider', detail: '入力プロバイダー\nホストから受け取る', icon: 'monitor' },
        { id: 'othr', title: 'ほかのプロバイダー', detail: 'ハードウェアの時計など\n追加や差し替えができる', icon: 'plug' }] },
      { id: 'core', title: 'サービスの管理と\nW32Time（Windows Time サービス）', icon: 'clock', nodes: [
        { id: 'scm', title: 'Service Control Manager', detail: 'サービスの起動・停止を\n管理する', icon: 'settings' },
        { id: 'sm', title: 'Windows Time\nService Manager', detail: 'プロバイダーを動かす\nサンプルを集める\nClock Discipline へ渡す\n時刻源の状態を提供\nイベントログへ記録', icon: 'workflow' },
        { id: 'cd', title: 'Clock\nDiscipline', detail: '最適なサンプルを選び\n時計の速さを変えるか\n時刻を直接設定する', icon: 'gauge' }] },
      { id: 'out', title: '出力プロバイダーと補正先', icon: 'upload', nodes: [
        { id: 'ntps', title: 'NtpServer', detail: '出力プロバイダー\n要求に応えて\n時刻を返す', icon: 'send' },
        { id: 'peers', title: 'ほかの\nコンピューター', icon: 'monitor' },
        { id: 'clock', title: 'システム時計', icon: 'clock' }] }
    ], links: [
      { from: 'scm', to: 'sm' },
      { from: 'ntpc', to: 'sm', label: 'サンプル' }, { from: 'vmic', to: 'sm', label: 'サンプル' }, { from: 'othr', to: 'sm', label: 'サンプル' },
      { from: 'sm', to: 'cd', label: 'サンプル' },
      { from: 'cd', to: 'clock', label: '補正' }, { from: 'sm', to: 'ntps', label: '動かす', dash: true },
      { from: 'ntps', to: 'peers' }] }] },

  { id: '07-windows-time-06', title: 'NTP の1回の交換で測る4つの時刻', message: 'クライアントとサーバーが t1〜t4 を記録し、往復の時間から遅延と偏差を推定する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: 'クライアント', icon: 'monitor' }, { id: 's', title: 'サーバー（時刻源）', icon: S }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: 't1　要求を送る', detail: 'クライアントの時計で\n送信時刻を記録' },
        { id: 's0', lane: 's', row: 0, title: 't2　要求を受ける', detail: 'サーバーの時計で\n受信時刻を記録' },
        { id: 's1', lane: 's', row: 1, title: 't3　応答を送る', detail: 'サーバーの時計で\n送信時刻を記録' },
        { id: 'c1', lane: 'c', row: 1, title: 't4　応答を受ける', detail: 'クライアントの時計で\n受信時刻を記録' }],
      links: [
        { from: 'c0', to: 's0', label: '要求（往路の遅延 d1）', n: '1' },
        { from: 's1', to: 'c1', label: '応答（復路の遅延 d2）', n: '2' },
        { from: 'c0', to: 'c1', label: '往復 t4−t1' },
        { from: 's0', to: 's1', label: '処理 t3−t2' }] },
      { type: 'grid', groups: [{ title: '4つの時刻から遅延と偏差を推定する', cols: 2, rowHeight: 90, items: [
        { name: '往復の遅延', detail: '(t4−t1)−(t3−t2)', icon: 'timer' },
        { name: '偏差', detail: '往路と復路で見た時刻差の平均', icon: 'gauge' }] }] }] },

  { id: '07-windows-time-08', title: '応答が時計の補正に使われる条件', message: 'NTP の応答は 3つの条件を順に通って初めて時計の補正に使われ、外れると補正されない',
    blocks: [{ type: 'steps', numbered: false, steps: [
      { title: 'NTP の応答', detail: '時刻サンプル' },
      { title: '応答の信頼性', detail: '通ると\n次の条件へ進む' },
      { title: 'スパイク', detail: '通ると\n次の条件へ進む' },
      { title: '補正量の上限', detail: '通ると\n時計を補正する' },
      { title: '時計を補正する', detail: '小さい偏差は速さを調整\n大きい偏差は直接設定', tone: 'ok' }],
      responsesTitle: '止まると、時計の補正から外れる',
      responses: [null,
        { title: '使われない', detail: '署名がない・誤っている\n（ドメイン階層の同期）\n同期できていない上流\n（NoSync の根と信頼できる\n時刻源を除く）', tone: 'ng' },
        { title: '無視される', detail: '既定で5秒以上の\nずれは900秒続くまで\n採用しない', tone: 'ng' },
        { title: '補正されない', detail: '補正量が上限を超えると\nイベントを記録するだけ', tone: 'ng' },
        null] }],
    footer: '応答が返ったことと、時計が補正されたことは別である。\n同期できているかは w32tm /query /status の Source・Last Successful Sync Time・Last Sync Error で確かめる', footerStrong: true },

  { id: '07-windows-time-09', title: 'DC が上流の時刻源を選ぶ手順と点数', message: 'DC は最大 6回の問い合わせで候補を集め、点数を加算して最高点の候補を上流に選ぶ',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '問い合わせる', detail: 'DC の種類と場所ごとに\n最大6回' },
      { title: '候補を得る', detail: '各問い合わせが\n時刻源に使える DC の\n一覧を返す' },
      { title: '点数をつける', detail: '場所・信頼性・\n階層・役割ごとに\n加算する' },
      { title: '最高点を選ぶ', detail: '取り得る最高点の\n候補が見つかれば\n以後の問い合わせを省く', tone: 'ok' }] },
      { type: 'grid', groups: [
        { title: '点数の付け方（加算する）', cols: 4, rowHeight: 90, items: [
          { name: '+8', detail: '同一サイトにある', icon: 'map-pin' },
          { name: '+4', detail: '信頼できる時刻源\nとして広告される', icon: 'badge-check' },
          { name: '+2', detail: '親ドメインにある', icon: 'folder-tree' },
          { name: '+1', detail: 'PDC エミュレーター\nである', icon: 'key-round' }] },
        { title: '例：同一サイトの別 DC から見た PDC', cols: 2, rowHeight: 90, items: [
          { name: '同一サイトの PDC', detail: '8 + 1 = 9点', icon: S },
          { name: '同一サイトで信頼できる時刻源でもある PDC', detail: '8 + 4 + 1 = 13点（同一サイトから見た PDC）', icon: S }] }] }] },

  { id: '07-windows-time-10', title: '時刻の上流は親の方向へ向かう', message: '正常な上流は親の方向へ向かい、2台が互いを参照する循環は外部の参照に戻れない',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'ok', title: '正常：上流をたどると\n親の方向へ向かう', icon: 'circle-check', nodes: [
        { id: 'x0', title: '外部の時刻源', detail: 'NTP サーバーなど', icon: 'globe' },
        { id: 'x1', title: 'ルートの PDC', detail: 'フォレストルート\nドメイン', icon: 'key-round' },
        { id: 'x2', title: '子ドメインの DC', detail: '親の方向に\n同期する', icon: S },
        { id: 'rule1', title: '信頼できる時刻源', detail: '親ドメインの DC にしか\n同期しない' },
        { id: 'rule2', title: 'PDC エミュレーター', detail: '自分のドメインの\n信頼できる時刻源か\n親ドメインにしか\n同期しない' }] },
      { id: 'ng', title: '循環：互いを参照し合う', icon: 'refresh-cw', nodes: [
        { id: 'y1', title: 'DC A', icon: S, tone: 'ng' },
        { id: 'y2', title: 'DC B', icon: S, tone: 'ng' },
        { id: 'loop', title: '外部の参照に戻れない', detail: '同じ誤った時刻を渡し合うだけで\n誤りを正す手段がなくなる', tone: 'ng' }] }
    ], links: [{ from: 'x0', to: 'x1' }, { from: 'x1', to: 'x2' }, { from: 'y1', to: 'y2', label: '相互参照', bi: true, tone: 'ng' }] }],
    footer: 'DC が上流を選ぶ規則が、この循環を防ぐ' },

  { id: '07-windows-time-11', title: '署名が付く同期と付かない同期', message: 'ドメインの鍵で署名が付くのは、鍵を共有する相手との同期だけである',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'sg', title: '署名が付く同期', icon: 'shield-check', cols: 2, nodes: [
        { id: 'lu1', title: 'DC', detail: 'コンピューターの\nセッション鍵で署名', icon: S },
        { id: 'lu2', title: '親ドメインの DC', detail: '信頼アカウントの\nセッション鍵で署名', icon: S },
        { id: 'ld1', title: 'メンバー', detail: '署名がなければ\n採用しない', icon: 'monitor' },
        { id: 'ld2', title: '子ドメインの DC', icon: S }] },
      { id: 'ug', title: '署名が付かない同期', icon: 'shield-off', cols: 2, nodes: [
        { id: 'ru1', title: '手動で指定した\nNTP サーバー', detail: '別フォレストの\n相手も同じ', icon: 'globe' },
        { id: 'ru2', title: '時刻源（DC など）', detail: '測定用の問い合わせに\n署名は付かない', icon: S },
        { id: 'rd1', title: 'ルート PDC など', detail: '上流を持たない機械', icon: 'key-round' },
        { id: 'rd2', title: 'w32tm\n/stripchart', icon: 'terminal' }] }
    ], links: [
      { from: 'lu1', to: 'ld1', label: '署名あり', tone: 'ok' }, { from: 'lu2', to: 'ld2', label: '署名あり', tone: 'ok' },
      { from: 'ru1', to: 'rd1', label: '署名なし', tone: 'ng' }, { from: 'ru2', to: 'rd2', label: '署名なし', tone: 'ng' }] },
      { type: 'grid', groups: [{ title: '署名の範囲と、認証でできること', cols: 2, rowHeight: 100, items: [
        { name: '署名が使える範囲', detail: 'ドメインの鍵を共有する相手との間だけ', icon: 'key-round' },
        { name: '認証は時刻の正しさを保証しない', detail: '支えるのは、期待する相手の応答で\n改ざんされていないことである', icon: 'circle-alert' }] }] }],
    footer: '矢印は時刻が配られる向き。緑の線は署名あり、赤の線は署名なし' },

  { id: '07-windows-time-12', title: 'Type の値と同期先', message: 'Type の 4つの値で同期先が決まり、実際の動作は下段の要素にも左右される',
    blocks: [{ type: 'grid', groups: [
      { title: 'Type の値と同期先', cols: 2, rowHeight: 150, items: [
        { name: 'NT5DS', detail: 'ドメイン階層に従う\n既定：ドメインメンバー', icon: 'folder-tree' },
        { name: 'NTP', detail: 'NtpServer に列挙した相手に同期する\n既定：ドメインに参加していないコンピューター', icon: 'network' },
        { name: 'AllSync', detail: 'ドメイン階層と同期する（時刻の平均はしない）\n構成によっては、階層と同期できなくなると\nNtpServer の時刻源へ切り替える', icon: 'refresh-cw' },
        { name: 'NoSync', detail: 'ほかの時刻源と同期しない\nサービスは動き続ける', icon: 'ban' }] },
      { title: 'Type のほかに動作を左右するもの', tone: 'weak', cols: 5, rowHeight: 100, items: [
        { name: 'ドメイン参加', icon: 'folder-tree' },
        { name: 'DC か PDC か', icon: S },
        { name: '有効な入力\nプロバイダー', icon: 'plug' },
        { name: 'peer 一覧', icon: 'list-checks' },
        { name: 'ポリシーによる\n上書き', icon: 'file-text' }] }
    ] }] },

  { id: '07-windows-time-13', title: '高精度の条件がかかる経路', message: '1秒の目標は遅延 d1〜d3 の合計、50ms と 1ms の目標は直近の時刻サーバーとの遅延 d3 が条件',
    blocks: [{ type: 'lanes', lanes: [
      { id: 'ref', title: '高精度の参照', icon: 'satellite' }, { id: 'sv1', title: '時刻サーバー', icon: S }, { id: 'sv2', title: '時刻サーバー', icon: S }, { id: 'tgt', title: '対象機', icon: 'monitor' }],
      steps: [
        { id: 'r0', lane: 'ref', row: 1, title: 'GPS 機器など' },
        { id: 'a0', lane: 'sv1', row: 1, title: '途中の\n時刻サーバー', detail: '全台が\n条件を満たす' },
        { id: 'b0', lane: 'sv2', row: 1, title: '途中の\n時刻サーバー', detail: '全台が\n条件を満たす' },
        { id: 't0', lane: 'tgt', row: 1, title: '時刻を受ける', detail: 'd3は直近の時刻\nサーバーとの遅延' },
        { id: 'h0', lane: 'tgt', row: 0, title: '仮想化ホスト', detail: '一日平均 CPU も条件', icon: 'cpu' }],
      links: [{ from: 'r0', to: 'a0', label: '遅延 d1' }, { from: 'a0', to: 'b0', label: '遅延 d2' }, { from: 'b0', to: 't0', label: '遅延 d3' }, { from: 'h0', to: 't0', label: '仮想マシンの場合', dash: true }] },
      { type: 'grid', groups: [{ title: 'd1〜d3は区間ごとのネットワーク遅延。精度の目標ごとの条件', cols: 3, rowHeight: 140, items: [
        { name: '1秒の目標', detail: 'd1＋d2＋d3が100ms 以下\n（根までの遅延の合計）', icon: 'timer' },
        { name: '50ms の目標', detail: 'd3が5ms より良好\nstratum 5以内・hop 6以下\n各 stratum の CPU 90%以下', icon: 'timer' },
        { name: '1ms の目標', detail: 'd3が0.1ms より良好\nstratum 5以内・hop 4以下\n各 stratum の CPU 80%以下', icon: 'timer' }] }] }] },

  { id: '07-windows-time-02', title: '仮想マシンの2つの時刻入力', message: 'NTP の入力とホストからの入力が別のプロバイダーを通り、Service Manager で 1つに集まる',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'src', title: '時刻の入力元', icon: 'download', nodes: [
        { id: 'dc', title: '上流の時刻源', detail: 'DC など', icon: S },
        { id: 'hv', title: 'ホスト', detail: 'Hyper-V など', icon: 'cpu' }] },
      { id: 'pv', title: 'ゲスト OS の W32Time\n入力プロバイダー', icon: 'clock', nodes: [
        { id: 'ntpc', title: 'NtpClient', detail: 'NTP 入力\nネットワークの\n時刻サンプル', icon: 'network' },
        { id: 'vmic', title: 'VMICTimeProvider', detail: '仮想化基盤の入力\n対象基盤の構成に依存', icon: 'monitor' }] },
      { id: 'vm', title: 'ゲスト OS の W32Time\nサンプルの処理', icon: 'clock', nodes: [
        { id: 'sm', title: 'Service\nManager', detail: 'サンプルを\n集めて渡す', icon: 'workflow' },
        { id: 'cd', title: 'Clock\nDiscipline', detail: 'サンプルの選択とフィルター\n速度補正と\n必要な時刻補正', icon: 'gauge' }] }
    ], links: [
      { from: 'dc', to: 'ntpc', label: 'NTP' }, { from: 'hv', to: 'vmic', label: 'ホスト時刻' },
      { from: 'ntpc', to: 'sm', label: '候補' }, { from: 'vmic', to: 'sm', label: '別入力' },
      { from: 'sm', to: 'cd', label: '採用' }] }] },

  { id: '07-windows-time-07', title: '往路と復路の遅延が違うと偏差に誤差が出る', message: '往路と復路の遅延が非対称だと、20ms の進みが 12ms と推定され 8ms の誤差が混ざる',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'ag', title: '遅延が対称（往路2ms・復路2ms）', icon: 'equal', nodes: [
        { id: 'ac', title: 'クライアント', icon: 'monitor' },
        { id: 'as', title: 'サーバー', detail: '時計が20ms 進んでいる', icon: S },
        { id: 'ae', title: '推定した偏差', detail: '20ms に近い値になる', tone: 'ok' },
        { id: 'ax', title: '誤差', detail: 'ほとんどない', tone: 'ok' }] },
      { id: 'bg', title: '遅延が非対称（往路2ms・復路18ms）', icon: 'scale', nodes: [
        { id: 'bc', title: 'クライアント', icon: 'monitor' },
        { id: 'bs', title: 'サーバー', detail: '時計が20ms 進んでいる', icon: S },
        { id: 'be', title: '推定した偏差', detail: '12ms（実際の差より8ms 小さい）', tone: 'warn' },
        { id: 'bx', title: '誤差', detail: '−8ms（上限は往復の遅延の半分）', tone: 'ng' }] }
    ], links: [
      { from: 'ac', to: 'as', label: '1 往路 2ms', dx: -60 }, { from: 'as', to: 'ac', label: '2 復路 2ms', dx: 60 },
      { from: 'bc', to: 'bs', label: '1 往路 2ms', dx: -60 }, { from: 'bs', to: 'bc', label: '2 復路 18ms', dx: 60 }] }],
    footer: '測れるのは往復の遅延だけで、往路と復路には分けられない', footerStrong: true },

  { id: '07-windows-time-14', title: '時刻の問題を調べる順序', message: '構成、状態、原因の順に読む。各段階で使うコマンドは読み取り用である',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '構成を確かめる', detail: 'OS・ドメイン参加・役割\n同期種別・プロバイダー\npeer 設定とその由来' },
      { title: '状態を読む', detail: '選ばれている時刻源\nstratum・最後の成功同期\n偏差・遅延・品質' },
      { title: '原因を調べる', detail: 'ネットワークの到達\n署名の検証・補正条件\nCPU と仮想化の負荷' }],
      responsesTitle: '各段階で使う読み取り用のコマンド',
      responses: [
        { title: '構成の値と由来', detail: 'w32tm /query\n/configuration' },
        { title: '時刻源・stratum・偏差', detail: 'w32tm /query\n/status /verbose' },
        { title: '相手との遅延とずれ', detail: 'w32tm /stripchart\n/computer:<名前>' }] }],
    footer: '上のコマンドはどれも状態を読むだけである。\nw32tm /resync /rediscover は時刻源の探索をやり直させる操作で、状態を変える', footerStrong: true }
];
