// 第66章 侵害後のフォレスト回復の図（svgfig の型による定義）。中身は diagrams/src/66-post-compromise-forest-recovery.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '66-post-compromise-forest-recovery-04', title: '障害の復旧と侵害からの回復の違い', message: '障害は複製で復旧できるが、侵害後は汚染や盗まれた鍵が残る',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 's0', title: '障害：1台の DC が壊れた', icon: 'server-off', nodes: [
        { id: 'a_src', title: '稼働中の DC', detail: 'データは正しい', icon: S },
        { id: 'a_new', title: '新しい DC', detail: '昇格させる', icon: S },
        { id: 'a_res', title: '複製で復旧できる', detail: '再昇格や通常の復元で\n稼働中のDCから受け取る', icon: 'circle-check', tone: 'ok' }] },
      { id: 's1', title: '侵害：クリーンな DC を加える', icon: 'shield-alert', nodes: [
        { id: 'b_src', title: '稼働中の DC', detail: 'すべて信頼できない', icon: S, tone: 'ng' },
        { id: 'b_new', title: '新しい DC', detail: 'クリーンなOS', icon: S },
        { id: 'b_res', title: '数分で汚染が届く', detail: '特権アカウント\n書き換えたACL\n悪性のGPO', icon: 'triangle-alert', tone: 'ng' }] },
      { id: 's2', title: '侵害：全 DC を数日前へ戻す', icon: 'history', nodes: [
        { id: 'c_snap', title: 'スナップショット', detail: '数日前の状態', icon: 'camera' },
        { id: 'c_all', title: '全 DC', detail: 'まとめて戻す', icon: S },
        { id: 'c_res', title: '持ち出された鍵は有効', detail: 'ハッシュ、krbtgtの鍵、\nCAの秘密鍵', icon: 'key-round', tone: 'ng' }] }
    ], links: [{ from: 'a_src', to: 'a_new', label: '複製' }, { from: 'a_new', to: 'a_res' }, { from: 'b_src', to: 'b_new', label: '複製' }, { from: 'b_new', to: 'b_res' }, { from: 'c_snap', to: 'c_all', label: '戻す' }, { from: 'c_all', to: 'c_res' }] }] },

  { id: '66-post-compromise-forest-recovery-07', title: '回復の方法 A・B・C を選ぶ順序', message: '3つの質問に順に答え、AD 内の変更を追えるかとバックアップの有無で方法を選ぶ',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gq', title: '質問（上から順に答える）', icon: 'circle-help', nodes: [
        { id: 'q0', title: 'DPAPI のキー', detail: 'バックアップ キーが\n盗まれたか', icon: 'key-round' },
        { id: 'q1', title: 'AD 内の変更', detail: 'AD 内の複製される変更を\n追えるか（追えないときは\n方法AかBへ進む）', icon: 'server' },
        { id: 'q2', title: 'バックアップ', detail: '改ざんされていない\n時点のものがあるか', icon: 'hard-drive' }] },
      { id: 'gr', title: '選ぶ方法', icon: 'route', nodes: [
        { id: 'r_b1', title: 'B 新しいフォレスト', detail: 'どの時点にも同じ\nキーが入っている', icon: 'git-branch', tone: 'warn' },
        { id: 'r_c', title: 'C 追い出し（A と比較）', detail: 'PAW・連絡・監視を整え、\n計画に沿って一斉に行う\n下位端末の足場は\nAssume Breach の境界で封じる', icon: 'shield-check' },
        { id: 'r_a', title: 'A バックアップから', detail: '隔離環境で1台を復元\nして浄化する\nAD 外の潜伏は残るので\n追い出しの工程も要る', icon: 'hard-drive', tone: 'ok' },
        { id: 'r_b2', title: 'B 新しいフォレスト', detail: '戻せるバックアップが\nない場合', icon: 'git-branch', tone: 'warn' }] }
    ], links: [{ from: 'q0', to: 'q1', label: 'いいえ' }, { from: 'q1', to: 'q2', label: 'いいえ' }, { from: 'q2', to: 'r_b2', label: 'いいえ' }, { from: 'q0', to: 'r_b1', label: 'はい' }, { from: 'q1', to: 'r_c', label: 'はい' }, { from: 'q2', to: 'r_a', label: 'はい' }] }],
    footer: 'バックアップ回復（方法 A）でも AD 外の潜伏は残るため、追い出しの工程が要る\n下位端末の足場は、追い出し（方法 C）の Assume Breach の境界で封じる' },

  { id: '66-post-compromise-forest-recovery-05', title: '侵入の前後で変わるバックアップの選び方', message: '時間軸の上のバックアップ A・B のどちらへ戻すかで、起きることが変わる',
    blocks: [{ type: 'chains', rowHeight: 120, rows: [
      { items: [
        { title: 'バックアップ A', detail: '侵入の数日前', icon: 'hard-drive' },
        { title: '最初の侵入', detail: '発覚の数週間から\n数か月前のこともある', icon: 'skull', tone: 'ng' },
        { title: 'バックアップ B', detail: '侵入のあと', icon: 'hard-drive' },
        { title: '侵害の発覚', detail: '調査で侵入の時期が分かる', icon: 'search' }], links: ['時間', '時間', '時間'] }] },
      { type: 'verdicts', head: ['戻す先', '起きること'], rowHeight: 110, rows: [
        { cause: 'Aへ戻すと', detail: '侵入の数日前のバックアップ', icon: 'history', verdict: '戻すと失うもの', vdetail: 'バックアップの後に作ったアカウント\nパスワードが変わった端末はセキュア チャネルが壊れる' },
        { cause: 'Bへ戻すと', detail: '侵入のあとのバックアップ', icon: 'history', verdict: '含みうるもの', vdetail: '攻撃者が残した仕掛け\n盗まれた鍵\n復元後の浄化が必須' }] }],
    footer: '時間の流れは左が過去、右がいまである' },

  { id: '66-post-compromise-forest-recovery-21', title: '再接続後に下位の層へ攻撃者が残っていても DC と Tier 0 を再び奪えない構造', message: '再接続の後に下位へ攻撃者が残っていても、再接続時の境界で止まり、Tier 0 には届かない',
    sources: ['https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/best-practices-for-securing-active-directory', 'https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-access-model'],
    blocks: [{ type: 'topology', gap: 160, groups: [
      { id: 'low', title: '攻撃者が残る下位', icon: 'bug', weight: 1, nodes: [
        { id: 'l1', title: 'Tier 1 のサーバー', detail: '攻撃者が残っている\n（侵害を前提にする：\nAssume Breach）', icon: 'server', tone: 'ng' },
        { id: 'l2', title: 'Tier 2 の端末', detail: '攻撃者が残っている', icon: 'laptop', tone: 'ng' }] },
      { id: 'bd', title: '再接続の時点の Tier 0 の境界', icon: 'shield-check', weight: 1.5, nodes: [
        { id: 'b2', title: 'ログオン拒否 GPO\n（ユーザー権利の割り当て）', icon: 'user-lock', tone: 'ok' },
        { id: 'b3', title: 'PAW と\n新 Tier 0 アカウント', icon: 'monitor-check', tone: 'ok' },
        { id: 'b1', title: '入れ替えた\nクリーンな DC', icon: 'server-cog', tone: 'ok' },
        { id: 'b4', title: 'krbtgt を2回リセットし、\n秘密を更新済み', icon: 'refresh-cw', tone: 'ok' },
        { id: 'b5', title: '永続化を\n10領域で除去済み', icon: 'brush-cleaning', tone: 'ok' }] },
      { id: 't0', title: '守られる Tier 0', icon: 'shield', weight: 0.9, nodes: [
        { id: 'dc', title: 'DC', icon: 'server' },
        { id: 'ca', title: 'AD CS', icon: 'file-badge' },
        { id: 'sy', title: '同期基盤', icon: 'refresh-cw' },
        { id: 'pw', title: 'PAW', icon: 'monitor-check' }] }],
      links: [
        { from: 'l1', to: 'bd', label: '× 届かない', tone: 'ng' },
        { from: 'l2', to: 'bd', label: '× 届かない', tone: 'ng' },
        { from: 'bd', to: 't0', label: '守る', tone: 'ok' }] }],
    footer: '完了の条件は「攻撃者がいなくなったこと」ではなく、「残っていても DC と Tier 0 を再び奪えない状態になったこと」\n認証ポリシーとサイロは再接続後に段階的に重ねる', footerStrong: true },

  { id: '66-post-compromise-forest-recovery-22', title: '攻撃者の追い出しプロジェクトの時系列と24時間切替の流れ', message: '全期を通して侵害を想定して動き、切断の日（例：24時間）に入れ替え・管理環境・更新を順に進める',
    sources: ['https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-guide'],
    blocks: [{ type: 'timeline', labelWidth: 130,
      phases: [{ title: '① 気付かれないように調べる' }, { title: '② 準備', sub: '事前合意・リハーサル' }, { title: '③ 切断と一斉作業', sub: '例：24時間' }, { title: '④ 通信先を制限した再接続' }, { title: '⑤ 継続監視' }],
      rows: [
        { title: '通信', spans: [
          { cols: 2, title: 'つながったまま', detail: '気づかれないよう、通常の運用を続ける' },
          { title: '切断している', detail: '外部・拠点間・\nクラウド同期を止める\n両側に届く作業だけ\n必要な宛先を許可リストで開く', tone: 'ng' },
          { cols: 2, title: '通信先を制限して戻す', detail: '監視を付け、信頼できる順に戻す', tone: 'ok' }] },
        { title: '全期の原則', spans: [
          { cols: 5, title: '侵害を想定して動く（Assume Breach）', detail: '調査・準備・切断・再接続・監視のすべての期で、攻撃者が残っていると想定して進める' }] },
        { title: '進め方', spans: [
          { cols: 2, title: '切断まで伏せて進める', detail: '計画は許可された人以外に話さない\n調べる間も準備の間も、ふだんどおり過ごす' },
          { title: '切断と同時に\n一斉に進める', detail: 'DC 入れ替え・管理環境・\n除去・更新を同じ期間に\n段階4・5は、その日だけ\n使う特権アカウントで進める\n段階6から新 Tier 0 の\nアカウントを使う' },
          { cols: 2, title: '通信先を制限して戻し、監視を続ける', detail: '残存を前提にした監視で、\n再び奪われる兆候を追う' }] },
        { title: '主な作業', spans: [
          { title: '秘匿して調べる', detail: '段階1 気付かれずに調べ、\n範囲をつかむ\n別のチャンネルで連絡' },
          { title: '切断の準備', detail: '段階2 準備する\nメディア・新 DC ホスト\nPAW 2台以上と\nクラウド作業用 PAW・回線\n緊急用アカウント\nチェックポイントと切り戻し手段\nリハーサル' },
          { title: '切替日の作業順', detail: '3 切断する\n4 DC を入れ替える\n（krbtgt 1回目まで）\n5 安全な管理環境を作り直す\n（サービスの切替の後に\nログオン拒否 GPO を強制）\n6 仕掛けを取り除く\n7 鍵と秘密を更新する\n（krbtgt 2回目まで）\n8 AD CS・ハイブリッドの\n信頼を作り直す', tone: 'ok' },
          { title: '通信先を制限して\n再接続', detail: '9 最初に新 Tier 0 の\nアカウントで管理を確かめ、\n一時アカウントを削除し、\n通信先を制限して\n再接続する' },
          { title: '残存を前提に監視', detail: '10 侵害を想定して\n監視する\n再侵害の兆候の追跡' }] }] }] },

  { id: '66-post-compromise-forest-recovery-17', title: '準備中・切替日・再接続後の判断（前倒し・中止と延期・再発時）', message: '準備中・切替日・再接続後の3つの場面で、兆候に応じて前倒し、中止と延期、再発時の対処を判断する',
    caption: '準備中は破壊行動の兆候で切替日を前倒しし、切替日はチェックポイント未達や最大延長の超過で中止・延期する。再接続後に再侵害の兆候が出たら、スポンサーと合意した判断基準に従い、決めておいた対処へ移る。仕掛けを1つずつ消す対応は繰り返さない。',
    relabel: { 'ある': '決めた基準に従う' },
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'g1', title: '① 準備中', icon: 'clipboard-list', nodes: [
        { id: 's1', title: '破壊行動が始まった', detail: '攻撃者が行動を始め、\n暗号化や削除などの\n破壊に動く兆候', icon: 'triangle-alert', tone: 'warn' },
        { id: 'j1', title: '準備の状況を見る', detail: 'できている準備で\n切断できるかを見る', icon: 'scale' },
        { id: 'a1', title: '切替日を前倒しする', detail: '準備の途中でも、\n切断と DC の入れ替えへ進む', icon: 'fast-forward', tone: 'ok' }] },
      { id: 'g2', title: '② 切替日', icon: 'calendar-clock', nodes: [
        { id: 's2', title: 'チェックポイント未達\n最大延長を超える', detail: '例：新DCの複製に失敗\nPAWでサインインできない', icon: 'triangle-alert', tone: 'warn' },
        { id: 'j2', title: 'ケースバイケースで判断', detail: '進める・止めるの材料を\n事前に決めておく', icon: 'scale' },
        { id: 'a2', title: '作業の中止・延期', detail: 'スポンサーと事前に\n合意した対処に従う', icon: 'circle-pause', tone: 'ok' }] },
      { id: 'g3', title: '③ 再接続後', icon: 'search', nodes: [
        { id: 's3', title: 'Tier 0 の再侵害の兆候', detail: '取り除いたはずの特権や\n委任が再び現れる\nDC以外のアカウントから\nDCSyncが行われる', icon: 'triangle-alert', tone: 'warn' },
        { id: 'j3', title: '仕掛けが残っていた', detail: '調査で見落とした\n仕掛けが残っている', icon: 'skull', tone: 'ng' },
        { id: 'a3', title: '事前に決めた対処へ移る', detail: 'スポンサーと合意した\n判断基準に従い、\n決めておいた対処へ進む', icon: 'route', tone: 'ok' }] }
    ], links: [{ from: 's1', to: 'j1' }, { from: 'j1', to: 'a1' }, { from: 's2', to: 'j2' }, { from: 'j2', to: 'a2' }, { from: 's3', to: 'j3' }, { from: 'j3', to: 'a3', label: '決めた基準に従う' }] }],
    footer: '前倒し・中止・延期の条件と、最大で許される延長は、スポンサーと事前に決めておく\n1つずつ消す対応を繰り返さない。どの兆候で事前に決めた対処へ移るかに一律の基準はない' },

  { id: '66-post-compromise-forest-recovery-15', title: '部分的な対処と、切断まで伏せて一斉に行う追い出し', message: '準備なしの部分的な対処は攻撃者に気づかれて破壊へ移られ、計画的な追い出しは切断と同時に一斉に進める',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'ga', title: '準備なしの部分的な対処', icon: 'ban', nodes: [
        { id: 'act', title: '個別の対処だけで終わらせる', detail: '切断も計画もないまま\nkrbtgt 1回変更などの\n単発の駆除や変更に手を付ける', icon: 'user-cog', tone: 'warn' },
        { id: 'r1', title: '資格情報を盗まれ、\n対処に気づかれる', detail: '管理者が使った資格情報や\nPAW 以外の端末のセッションが\nその場で盗まれることもある', icon: 'eye', tone: 'ng' },
        { id: 'r2', title: '別の経路や破壊へ移られる', detail: '残った経路から全DCの暗号化、\nバックアップの削除、\nクラウドの消去へ移る', icon: 'flame', tone: 'ng' }] },
      { id: 'gp', title: '計画的な追い出し', icon: 'shield-check', nodes: [
        { id: 'p1', title: '段階1・2 秘密裏に調べ、準備する', detail: '計画は許可された人以外に話さず、\nふだんどおり過ごす', icon: 'search' },
        { id: 'p2', title: '段階3 切断する', detail: '外部通信・拠点間・\nクラウド同期を止める', icon: 'unplug' },
        { id: 'p3', title: '切断と同時に一斉に進める', detail: 'DC の入れ替え・管理環境の作り直し・\n永続化の除去を同じ期間に行う', icon: 'shield-check', tone: 'ok' }] }
    ], links: [{ from: 'act', to: 'r1' }, { from: 'r1', to: 'r2' }, { from: 'p1', to: 'p2' }, { from: 'p2', to: 'p3' }] }] },

  { id: '66-post-compromise-forest-recovery-13', title: '追い出しの前にそろえるものと切り戻し手段',   message: '段階2では、リハーサルを含む6つの準備を済ませ、切り戻し手段を確保しておく',
    caption: '段階2では、クリーン OS メディアと新 DC ホスト、2台以上の PAW とクラウド作業用の PAW・独立した回線、緊急用アカウント（接続元を制限するポリシーから外し、下位の層へのログオン拒否 GPO からは外さない）、Tier 0 の範囲・事前の 4624 調査・サービス アカウントの特権の仕分け・スクリプト（AD へはまだ作らない）、チェックポイントと切り戻し手段の合意、隔離した環境でのリハーサルの6つの準備を整える。あわせて「切り戻し手段の確保：隔離する DC とオフラインのフル サーバー バックアップ」を用意する。',
    blocks: [{ type: 'grid', groups: [
        { title: '段階2で整える6つの準備', tone: 'ok', cols: 3, rowHeight: 120, items: [
          { name: '① クリーン OS メディアと\n新 DC ホスト', detail: 'ハッシュと署名を確かめた\n公式メディアで用意する', icon: 'disc' },
          { name: '② PAW 2台以上と\nクラウド作業用 PAW・独立回線', detail: '公式メディアから PAW を作る\nクラウド側の作業は別の PAW と\n独立した回線で行う', icon: 'monitor' },
          { name: '③ 緊急用アカウント', detail: '接続元制限からは外し、\n下位の層へのログオン拒否 GPO\nからは外さない', icon: 'life-buoy' },
          { name: '④ Tier 0 の範囲・事前の\n4624 調査・特権の仕分け・スクリプト', detail: '4624 で旧特権の依存先を調べ、\nサービス アカウントの特権を仕分ける\nスクリプトは AD へまだ作らない', icon: 'file-code' },
          { name: '⑤ チェックポイントと\n切り戻し手段の合意', detail: 'あきらめる基準・最大延長時間と\nともにスポンサーと合意する', icon: 'list-checks' },
          { name: '⑥ 隔離した環境での\nリハーサル', detail: 'PAW のサインインと\nDC の操作を全員で試す', icon: 'rotate-ccw' }] },
        { title: '切り戻し手段の確保：隔離する DC とオフラインのフル サーバー バックアップ', cols: 2, rowHeight: 140, items: [
          { name: '隔離する DC', detail: '各ドメインで安全とわかる\nDC を1台（できれば2台）\n切り離すか停止する', icon: 'server-off' },
          { name: 'オフラインのフル サーバー バックアップ', detail: 'ネットワークから離して保存する', icon: 'hard-drive' }] }
    ] }] },

  { id: '66-post-compromise-forest-recovery-14', title: '追い出しの切替日からの作業順序（段階3〜段階10）', message: '切断、DC の入れ替え、管理環境の作り直しと除去、更新、再接続と監視の順に進める',
    caption: '切替日からの作業を、段階3から段階10の順に4つの列で並べた。左の列で切断し、その日だけ使う特権アカウントで DC を入れ替え、終盤に krbtgt の1回目をリセットする（段階4）。段階4と段階5は、このアカウントで作業する。次の列で、PAW をドメインに参加させ、サービスとタスクの切替と、特権を残すサービス アカウントの作り直しを済ませる。続いて新しい Tier 0 のアカウントを作り、ログオン拒否 GPO を強制して安全な管理環境を作り直す（段階5）。段階5の最後に、人が使う古い特権アカウントを無効化し、新しい Tier 0 のアカウントで PAW から管理できると確かめ、段階6からはこのアカウントで作業して、永続化の仕掛けを取り除く（段階6）。その後、人が使う古い管理者アカウントと緊急用アカウントを作り直し、特権を外して残したサービス アカウントなどの秘密を更新し、チケットの有効期間が過ぎてから krbtgt の2回目を行う。最後の列の冒頭で、新しい Tier 0 のアカウントでの管理を最終確認し、予備として残していた、その日だけ使う特権アカウントを削除する。通信先を制限して再接続し、侵害を想定して監視する。',
    blocks: [{ type: 'steps', gapAfter: 36, steps: [
      { title: '段階3 切断する', detail: '外部通信・拠点間・\nクラウド同期の停止' },
      { title: '段階4 DC を入れ替える', detail: '冒頭：その日だけ使う特権アカウントを作る\n（段階4・5はこのアカウントで行う）\n新 DC・新 RODC を昇格し、FSMO を移す\n旧 DC・旧 RODC を降格して廃棄する\n終盤：krbtgt と新 RODC の\nkrbtgt_<番号> を1回目リセットする' },
      { title: '段階5 安全な管理環境を\n作り直す', detail: 'PAW をドメインに参加させる\nサービスとタスクを切り替え、\n特権を残すサービス アカウントを\n作り直す\n新しい Tier 0 アカウントを作り、\nProtected Users に追加する\n切替の後に、下位へのログオン拒否 GPO\nを強制する\n最後に、新 Tier 0 アカウントで\n管理できると確かめる', tone: 'ok' },
      { title: '段階6 永続化の仕掛けを\n取り除く', detail: '10領域を検査して除去する\n完了直後に KDS ルート キーを作り、\n10時間の待機を始める' }] },
      { type: 'steps', steps: [
      { title: '段階7 鍵と秘密を更新する', detail: '人が使う古い管理者アカウントと\n緊急用アカウントは削除して作り直す\n特権を外して残したサービス アカウントの\nパスワードを更新する\n組み込み Administrator 等は更新する\ngMSA を切り替える\n有効期間の経過後に krbtgt と新 RODC の\nkrbtgt_<番号> を2回目リセットする' },
      { title: '段階8 AD CS とハイブリッド\n基盤の信頼を作り直す', detail: 'CA の再構築と失効\nEntra Connect\nクラウドの浄化' },
      { title: '段階9 通信先を制限して\n再接続する', detail: '最初に、新 Tier 0 アカウントでの\n管理を最終確認し、予備に残した\nその日だけ使う特権アカウントを削除する\n監視を付け、信頼できる順に戻す' },
      { title: '段階10 侵害を想定して\n監視する', detail: '再び奪われる兆候を追う', tone: 'ok' }] }],    footer: '段階4で旧 DC を降格して廃棄してから、段階5以降の作業に着手する。段階6を終えた直後に KDS ルート キーを作り、10時間の待機を始める\n段階4・5は、その日だけ使う特権アカウントで行い、段階6〜8は新 Tier 0 アカウントで行う。段階1・2（調査と準備）は切断の前に済ませておく' },

  { id: '66-post-compromise-forest-recovery-27', title: '切断の主な手段はネットワーク機器、ホストの規則は補助', message: '外とつながる経路をネットワーク機器ですべて断ち、ホストの許可リストは補助として重ねる',
    sources: ['https://www.cisa.gov/news-events/analysis-reports/ar21-134a', 'https://learn.microsoft.com/en-us/security/ransomware/incident-response-playbook-dart-ransomware-approach'],
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 'ext', title: '外からの経路', icon: 'globe', weight: 1, nodes: [
        { id: 'e1', title: 'インターネット', detail: 'C2 の通信\n遠隔操作', icon: 'globe', tone: 'ng' },
        { id: 'e2', title: 'クラウド側の\nVPN ゲートウェイ', detail: 'クラウドから\nオンプレミスへ入る', icon: 'cloud', tone: 'ng' },
        { id: 'e3', title: '一覧の外の回線', detail: '予備の回線\nモバイル ルーター\n遠隔保守の回線', icon: 'router', tone: 'ng' }] },
      { id: 'dev', title: 'ネットワーク機器で断つ（主な手段）', icon: 'shield-check', weight: 1.3, nodes: [
        { id: 'd1', title: 'インターネットの出口', detail: '境界ファイアウォール\nプロキシ', icon: 'brick-wall', tone: 'ok' },
        { id: 'd2', title: 'VPN・リモート アクセス', detail: 'オンプレミス側で切り\nクラウド側も無効にする', icon: 'lock', tone: 'ok' },
        { id: 'd3', title: '拠点間の回線・コア スイッチ', detail: '拠点の直接接続と\n横移動の経路も閉じる', icon: 'network', tone: 'ok' }] },
      { id: 'in', title: 'オンプレミスのネットワーク', icon: 'building', weight: 1.1, nodes: [
        { id: 'i1', title: 'DC と Tier 0', detail: 'ホストの許可リストを\n補助として重ねる', icon: S },
        { id: 'i2', title: 'メンバー サーバー', detail: 'ホストの許可リストを\n補助として重ねる', icon: S },
        { id: 'i3', title: '端末', detail: 'ネットワーク機器での\n遮断で守る', icon: 'laptop' }] }],
      links: [
        { from: 'ext', to: 'dev', label: '× すべて断つ', tone: 'ng' },
        { from: 'dev', to: 'in', label: '守る', tone: 'ok' }] }],
    footer: 'ホストの Windows ファイアウォールの規則は補助にとどめる：管理者の権限を持つ攻撃者は、ホストの規則を無効にできる\n例外は、ITDR・EDR のセンサーの送信など、境界ファイアウォール・プロキシの許可リストで承認した宛先だけ', footerStrong: true },

  { id: '66-post-compromise-forest-recovery-23',title: '古い DC に新しい資格情報を渡さない DC 入れ替えの手順（段階4）', message: '古い DC には、その日だけ使う特権アカウントの資格情報だけを渡し、新しい Tier 0 の資格情報は渡さない',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '各手順で守ること', steps: [
      { title: 'その日だけ使う\n特権アカウントを作る', detail: '既存の管理者で、既存 DC の\nコンソールから1回だけ作る' },
      { title: '新 DC・新 RODC を\n昇格する', detail: 'クリーンな新しいホストに、\n一時アカウントの資格情報で\n昇格する' },
      { title: 'FSMO を移す', detail: '複製・DNS・GC を確かめてから\n5つの役割を新 DC へ移す' },
      { title: '古い DC・RODC を\n降格・廃棄する', detail: '一時アカウントだけで降格し、\n残骸と旧 RODC の\nkrbtgt_<番号> を消す' },
      { title: 'krbtgt を\n1回目リセットする', detail: '各ドメインの krbtgt と\n新 RODC の krbtgt_<番号> を\nリセットする', tone: 'ok' }],
      responses: [
        { tone: 'warn', title: '既存の管理者は1回だけ', detail: '既存の管理者は段階7で\n更新または削除する' },
        { title: '既存 DC を使わない', detail: 'IFM の作成元にしない\nDSRM は DC ごとに新設する' },
        { title: 'Schema Admins から外す', detail: 'スキーマ マスターを移した\nその場で外す' },
        { title: '降格の前に DNS を切替', detail: '参照先 DNS を新 DC へ切り替える\n降格できない DC はメタデータと\nNS・SRV を削除' },
        { tone: 'ok', title: '待機の計測を始める', detail: '2回目までの待機\n（既定10時間）を数える' }] }],
    footer: '新しい Tier 0 アカウントは段階5で作る。古い DC に入力する資格情報は、その日だけ使う特権アカウントだけにする', footerStrong: true },

  { id: '66-post-compromise-forest-recovery-24', title: '段階5におけるサービス先行切替とログオン拒否 GPO 強制の順序', message: 'サービスの切替と作り直しを先に済ませてから、下位の層へのログオン拒否 GPO を強制する',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '各手順の注意', steps: [
      { title: '準備済みの PAW を\nドメイン参加させる', detail: '新 DC へ参加させ、\nTier 0 OU に配置する' },
      { title: '依存サービスを\n先に切り替える', detail: '4624 の調査で見つけた\nサービスとタスクを切り替える\n特権を外す。要特権なら作り直す', tone: 'warn' },
      { title: '新しい Tier 0\n管理アカウントを作る', detail: '専用グループとともに作り、\nProtected Users へ追加する' },
      { title: 'ログオン拒否 GPO を\n強制する', detail: '下位の層へのログオンを\n拒否する', tone: 'ok' }],
      responses: [
        { title: 'PAW から管理する', detail: '以後の管理は PAW から行う\n段階5は一時アカウントを使う' },
        { tone: 'warn', title: 'GPO の強制より先', detail: '拒否 GPO はサービス ログオンと\nバッチ ログオンも拒否する' },
        { title: '確認は段階5の最後', detail: '作成と追加を行う\n新アカウントでの管理の確認は\n段階5の最後に行う' },
        { tone: 'ok', title: '作業は止まらない', detail: '一時アカウントも新アカウントも、\n拒否の対象外の Tier 0 の機器だけで使う' }] }],
    footer: '段階5は一時的な特権アカウントで作業する。段階5の最後に新 Tier 0 アカウントで管理できると確かめ、段階6〜8はそのアカウントで作業する\n一時アカウントは予備として残し、段階9の最初に削除する' },

  { id: '66-post-compromise-forest-recovery-01', title: '侵害時に点検・排除するコントロール プレーンの永続化経路', message: '5つの永続化の場所を、復元した 1台の DC 上で取り除く',
    relabel: { '2回回転': '2回リセット' },
    blocks: [{ type: 'topology', gap: 220, groups: [
      { id: 'gp', title: '5つの永続化の場所', icon: 'skull', nodes: [
        { id: 'c_k', title: '認証鍵と信頼秘密', detail: 'krbtgt・RODC鍵\n信頼パスワード・DSRM', icon: 'key-round' },
        { id: 'c_a', title: '特権 ACL と保護機構', detail: 'AdminSDHolder\nNCルートの複製権限', icon: 'lock' },
        { id: 'c_l', title: '代替鍵と委任リンク', detail: 'KeyCredentialLink\nRBCD・dMSA・SID履歴', icon: 'link' },
        { id: 'c_g', title: 'GPO・SYSVOL・PKI', detail: '悪性スクリプト・GPP\nCA秘密鍵・テンプレート', icon: 'file-badge' },
        { id: 'c_h', title: '同期と仮想化基盤', detail: 'MSOLアカウント・PRT\nハイパーバイザー管理', icon: 'refresh-cw' }] },
      { id: 'gc', title: '復元した1台の DC', icon: S, nodes: [
        { id: 'clean', title: '復元した1台の DC', detail: '永続化を取り除き、すべての秘密と\n信頼を作り直す\n検査と除去は2.6節、鍵と秘密は2.7節\nCAとクラウドは2.8節', icon: S, tone: 'ok' }] }
    ], links: [{ from: 'c_k', to: 'clean', label: '2回リセット' }, { from: 'c_a', to: 'clean', label: 'ACE浄化' }, { from: 'c_l', to: 'clean', label: '属性検査' }, { from: 'c_g', to: 'clean', label: '失効・再建' }, { from: 'c_h', to: 'clean', label: '隔離・更新' }] }],
    footer: '不審なユーザーを削除するだけでは再侵入を防げない' },

  { id: '66-post-compromise-forest-recovery-06', title: '永続化の10の領域が置かれる場所', message: '10 の領域は、ntds.dit の中、DC のファイルと OS、AD DS の外に分かれる',
    blocks: [{ type: 'grid', groups: [
      { title: 'ディレクトリのデータ（ntds.dit）', cols: 3, rowHeight: 120, items: [
        { name: '1 Kerberos基盤鍵', detail: 'krbtgt、RODCの鍵\n信頼の共有秘密', icon: 'key-round' },
        { name: '2 特権グループと保護機構', detail: '保護グループへの潜伏\nAdminSDHolderのACE', icon: 'users' },
        { name: '3 ドメイン・NCルートのACL', detail: '複製の拡張権利\nWriteDacl、Owner変更', icon: 'lock' },
        { name: '4 代替資格情報と委任リンク', detail: 'KeyCredentialLink\nRBCD、dMSAのリンク', icon: 'link' },
        { name: '5 SIDHistoryと特殊属性', detail: 'SIDHistoryの特権SID\nUACフラグの改ざん', icon: 'fingerprint-pattern' },
        { name: '9 スキーマ・構成NCの不正定義', detail: 'defaultSecurity\nDescriptorの改ざん', icon: 'database' }] },
      { title: 'DC のファイルと OS', cols: 2, rowHeight: 120, items: [
        { name: '6 GPOとSYSVOL', detail: 'スタートアップとログオンのスクリプト\nGPP\nSYSVOL内の実行ファイル', icon: 'file-text' },
        { name: '8 ローカルSAM・DSRM・LAPS', detail: 'DSRMのパスワード\nSSP、Runキー、WMI\nLAPSの復号権限', icon: S }] },
      { title: 'AD DS の外', cols: 2, rowHeight: 120, items: [
        { name: '7 AD CS（PKI）の発行と鍵', detail: 'CAの秘密鍵\n危険なテンプレート\n不正に発行した証明書', icon: 'file-badge' },
        { name: '10 ハイブリッド同期と周辺基盤', detail: 'MSOL_アカウント\nAD FSの署名証明書\nクラウドの管理者\n仮想化ホスト', icon: 'cloud' }] }
    ] }] },

  { id: '66-post-compromise-forest-recovery-10', title: 'krbtgt の鍵の世代と2回のリセット', message: 'krbtgt は 2世代を保持し、2回リセットして盗まれた鍵を履歴から外す',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'x0', title: 'リセットの前', icon: 'key-round', nodes: [
        { id: 'k2', title: '現在の鍵', detail: 'KVNO 2\n攻撃者が盗んだ鍵', icon: 'key-round', tone: 'ng' }] },
      { id: 'x1', title: '1回目のリセットの後', icon: 'refresh-cw', nodes: [
        { id: 'k3', title: '現在の鍵', detail: 'KVNO 3\n1回目のリセットで作成', icon: 'key-round' },
        { id: 'k2b', title: '1つ前の鍵', detail: 'KVNO 2\nこの鍵のTGTを受け付ける', icon: 'key-round', tone: 'ng' }] },
      { id: 'x2', title: '2回目のリセットの後', icon: 'refresh-cw', nodes: [
        { id: 'k4', title: '現在の鍵', detail: 'KVNO 4\n2回目のリセットで作成', icon: 'key-round', tone: 'ok' },
        { id: 'k3b', title: '1つ前の鍵', detail: 'KVNO 3\nこの鍵のTGTを受け付ける', icon: 'key-round' },
        { id: 'k2c', title: '履歴から外れた鍵', detail: 'KVNO 2\n受け付けない', icon: 'ban', tone: 'ok' }] }
    ], links: [{ from: 'k2', to: 'k3', label: 'リセット', n: '1' }, { from: 'k3', to: 'k4', label: 'リセット', n: '2' }] }],
    footer: '2回のリセットの間隔：ユーザー チケットとサービス チケットの最長有効期間のうち長いほうを超える時間をあける' },

  { id: '66-post-compromise-forest-recovery-16', title: 'krbtgt のほかに更新する5つの秘密', message: 'krbtgt を 2回リセットしても残る5つの秘密も、更新して設定し直す',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gp', title: 'krbtgt のリセット後', icon: 'key-round', weight: 1.1, nodes: [
        { id: 'par', title: 'krbtgt を2回リセット\nしても残るもの', detail: '古い鍵で作ったTGTと\nGolden Ticketは使えなくなるが\n次の5つの資格情報は、\n有効なまま残る', icon: 'triangle-alert', tone: 'warn' }] },
      { id: 'gk', title: '残る5つの資格情報', icon: 'list-checks', weight: 0.8, nodes: [
        { id: 'k1', title: '管理者の鍵', detail: '', icon: 'user-cog' },
        { id: 'k2', title: 'gMSA と KDS', detail: '', icon: 'key-round' },
        { id: 'k3', title: 'DC と DSRM', detail: '', icon: S },
        { id: 'k4', title: '信頼', detail: '', icon: 'handshake' },
        { id: 'k5', title: 'LAPS', detail: '', icon: 'lock' }] },
      { id: 'gd', title: '対処', icon: 'wrench', weight: 1.3, nodes: [
        { id: 'd1', title: '全管理者', detail: '古い管理者と緊急用\nアカウントは削除して作り直す\n特権を外して残すサービス アカウントは\nパスワードを更新する\n（要特権なら段階5で作り直す）\n組み込み Administrator 等は更新', icon: 'user-cog', tone: 'ok' },
        { id: 'd2', title: 'gMSA の再作成', detail: 'KDSルート キーを取得された可能性。\n新しいキーを作りgMSAを作り直す', icon: 'refresh-cw', tone: 'ok' },
        { id: 'd3', title: 'DSRM とコンピューター アカウント', detail: 'DSRM は各 DC で個別に更新する。\nDC 自身のコンピューター アカウントの\n2回リセットは1台からの復元（方法 A）のみ', icon: 'refresh-cw', tone: 'ok' },
        { id: 'd4', title: '信頼の鍵', detail: '鍵が盗まれると紹介チケットを偽造される。\n片側でリセットする', icon: 'key-round', tone: 'ok' },
        { id: 'd5', title: 'LAPS の更新', detail: '属性を読まれた可能性があれば\n各端末のローカル管理者を更新する', icon: 'refresh-cw', tone: 'ok' }] }
    ], links: [{ from: 'par', to: 'k1' }, { from: 'par', to: 'k2' }, { from: 'par', to: 'k3' }, { from: 'par', to: 'k4' }, { from: 'par', to: 'k5' }, { from: 'k1', to: 'd1', dash: true }, { from: 'k2', to: 'd2', dash: true }, { from: 'k3', to: 'd3', dash: true }, { from: 'k4', to: 'd4', dash: true }, { from: 'k5', to: 'd5', dash: true }] }] },

  { id: '66-post-compromise-forest-recovery-11', title: 'CA の侵害の2つの場合と対処', message: '秘密鍵が盗まれたかで、信頼からの除去か、証明書の失効かが分かれる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'ra', title: 'CA の秘密鍵まで盗まれた場合', icon: 'key-round', nodes: [
        { id: 'a1', title: '偽の証明書', detail: '攻撃者がCAの鍵で署名\nCAには記録されない', icon: 'file-badge', tone: 'ng' },
        { id: 'a2', title: '失効では防げない', detail: '偽の証明書は\nCRLにも載らない', icon: 'ban', tone: 'ng' },
        { id: 'a3', title: 'CA を信頼から外す', detail: 'NTAuthCertificates\nなどから除去する\nクリーンなサーバーで\n新しいCAを再構築', icon: 'shield-check', tone: 'ok' }] },
      { id: 'rb', title: 'CA の秘密鍵は無事で、\n不正なテンプレートから証明書が発行された場合', icon: 'shield-check', nodes: [
        { id: 'b1', title: '不正なテンプレート', detail: '修正するか\n無効にする', icon: 'file-text' },
        { id: 'b2', title: '発行済みの証明書', detail: 'CAのデータベースから\n侵害の期間の分を特定', icon: 'database' },
        { id: 'b3', title: '失効させる', detail: 'CRLとデルタCRLを\n発行して反映する', icon: 'ban', tone: 'ok' }] }
    ], links: [{ from: 'a1', to: 'a2' }, { from: 'a2', to: 'a3' }, { from: 'b1', to: 'b2' }, { from: 'b2', to: 'b3' }] }] },

  { id: '66-post-compromise-forest-recovery-12', title: 'Entra Connect とクラウドの回復の順序', message: 'AD の浄化後に、クラウドの点検、新しい Entra Connect の導入、同期の再開へ進む',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'q0', title: 'Entra ID（クラウド）', icon: 'cloud', nodes: [
        { id: 'c1', title: '1 クラウドの点検', detail: '特権ロール・条件付き\nアクセス・アプリの\n資格情報・信頼設定\nセッションと\nトークンの失効', icon: 'cloud' },
        { id: 'cloud', title: 'クラウド側に作られたバックドア', detail: '不審なGlobal Administrator\n不正なフェデレーション信頼ドメイン\nサービスプリンシパルの\nクライアントシークレットと証明書\n窃取済みのリフレッシュトークンとPRT', icon: 'skull', tone: 'ng' }] },
      { id: 'q1', title: '新しい Entra Connect', icon: 'refresh-cw', nodes: [
        { id: 'c2', title: '2 ステージングで導入', detail: 'クリーンな\nWindows Serverへ\nPending Exportsに\n意図しない削除や\n特権変更がないか見る', icon: 'server' }] },
      { id: 'q2', title: 'オンプレミス AD', icon: S, nodes: [
        { id: 'c3', title: '3 同期の再開', detail: '旧アカウントの\nMSOL_<hex>を削除\n新しい最小権限の\nコネクタ アカウントで\n同期を再開する', icon: 'refresh-cw', tone: 'ok' }] }
    ], links: [{ from: 'c1', to: 'c2' }, { from: 'c2', to: 'c3' }] }],
    footer: 'オンプレミスの AD の浄化を終えてから、Entra Connect をつなぎ直す：汚染されたオブジェクトや属性が、同期でクラウドへ送られるため', footerStrong: true },

  { id: '66-post-compromise-forest-recovery-25', title: '段階9：一時アカウント削除から段階的な再接続までの順序', message: '一時アカウントを削除して端末を整え、スポンサー承認のもと小さなまとまりから再接続する',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: '各手順で確かめること', steps: [
      { title: '最終確認と\n一時アカウント削除', detail: '新 Tier 0 で PAW 管理を確認\n一時アカウントを削除し、\n侵害端末を作り直す', tone: 'acc' },
      { title: 'DNS 消去と\n再起動・鍵更新', detail: 'DNS キャッシュを消去し、\n端末パスワード期間を 2〜3 日へ\n短縮して再起動する' },
      { title: 'スポンサー報告と\n再接続の承認', detail: '完了・未完・残存リスクを\nスポンサーと経営層へ報告し、\n再接続の可否を決める', tone: 'warn' },
      { title: '監視下の\n段階的な再接続', detail: '信頼できるまとまりから戻し、\n送信は許可先のみ開放。\nEntra Connect 同期を再開', tone: 'ok' }],
      responses: [
        { tone: 'ok', title: '引き継ぎと足元を確認', detail: 'PAW・最小制限・緊急用・\nITDR／EDR 稼働を確認済みにする' },
        { title: '旧鍵と常駐を排除', detail: '古い TGT を切り替え、\nメモリー常駐型を排除する' },
        { tone: 'warn', title: '全面開放の圧力を抑止', detail: '承認済みの段階開放計画を\n維持し、無制限開放を避ける' },
        { tone: 'ok', title: 'C2 再接続を封じ込め', detail: '認証・GPO・業務を確認してから\n次のまとまりへ広げる' }] }],
    footer: '再接続後は 60 日をめどに Tier 1・Tier 2 への展開、認証ポリシー強制、Windows LAPS、構成ドリフト監視へ進める' },

  { id: '66-post-compromise-forest-recovery-26', title: '段階10：復帰直後の想定内のエラーと再侵入兆候の切り分け', message: '再接続後の 60 日以上は重点イベントを監視し、正規の追従エラーと再奪取の試行を切り分ける',
    blocks: [{ type: 'matrix', labelWidth: 230, rowHeight: 88,
      columns: [
        { title: '残存する正規システムのエラー', icon: 'wrench', tone: 'warn' },
        { title: '攻撃者の再侵入・Tier 0 再奪取の兆候', icon: 'shield-alert', tone: 'ng' }],
      rows: [
        { title: '主なイベント ID', cells: [
          { title: '4771・NETLOGON 5722', detail: 'パスワード変更や新 DC へ追従していない\n未更新サービスや放置端末の認証失敗' },
          { title: '1102・4719・4728・4765・4794・4662', detail: '監査消去・特権追加・SIDHistory 追加・DSRM 変更・\nDC 外からの DCSync・PAW 外からの Tier 0 ログオン', tone: 'ng' }] },
        { title: '発生元と\n突き合わせ', cells: [
          { title: '段階 9 の再接続一覧と一致する', detail: '発生元ホスト・対象アカウント・時間帯が\n再接続した正規資産や旧サービスと一致する' },
          { title: '一覧にない主体・経路からの試行', detail: '除去済みの特権や委任の再出現、\n緊急用アカウントの想定外利用が観測される', tone: 'ng' }] },
        { title: '初動の対処', cells: [
          { title: '1 件ずつ解消して一覧を更新する', detail: 'サービス資格情報やセキュア チャネルを修復し、\nノイズを減らしてアラート埋没を防ぐ', tone: 'ok' },
          { title: '個別削除で済ませず合意手順へ移行', detail: '1.7 節の判断基準に従い、スポンサー承認済みの\n再封じ込め・対処へ直ちに移行する', tone: 'ng' }] },
        { title: '監視の継続期間', cells: [
          { title: '通知を緩めず 60 日以上維持する', detail: '監視チームの疲弊で閾値を緩めると、\n再侵入のアラートが埋もれるおそれがある', tone: 'warn' },
          { title: '戦略的な強化（2.9.1 節）へ引き継ぐ', detail: 'Tier 1・Tier 2 展開、特権の継続的な見直し、\n構成ドリフト定期監査へ移行する', tone: 'acc' }] }] }],
    footer: '想定内のエラーの解消と重点監視を並行して 60 日以上続け、未解決の再侵入兆候 0 件と戦略的な強化への引き継ぎを目指す' },

  { id: '66-post-compromise-forest-recovery-03', title: 'バックアップ、隔離した回復環境、再接続する本番のネットワークの位置関係', message: '隔離環境で復元・浄化した新しい DC から、本番へ再接続する',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gb', title: 'バックアップ', icon: 'hard-drive', nodes: [{ id: 'bak', title: 'バックアップ', detail: '侵害の前の\nフル サーバー バックアップ', icon: 'hard-drive' }] },
      { id: 'iso', title: '隔離した回復環境（本番から遮断）', icon: 'shield-check', nodes: [
        { id: 'paw', title: '管理端末（PAW）', detail: '仕掛けの除去と\n鍵の更新', icon: 'monitor' },
        { id: 'rest', title: '復元した DC', detail: '各ドメインに1台', icon: S },
        { id: 'new', title: '新しい DC', detail: 'クリーンなOSで昇格', icon: S, tone: 'ok' }] },
      { id: 'prod', title: '本番のネットワーク', icon: 'network', nodes: [
        { id: 'old', title: '古い DC', detail: 'OSを入れ直すまで\n戻さない', icon: 'server-off', tone: 'ng' },
        { id: 'mem', title: 'メンバーと端末', detail: 'クリーンなものから\n戻す', icon: 'monitor' }] }
    ], links: [{ from: 'bak', to: 'rest', label: '復元', n: '1' }, { from: 'paw', to: 'rest', n: '2' }, { from: 'rest', to: 'new', label: '複製', n: '3' }, { from: 'new', to: 'mem', label: '再接続', n: '4', bi: true }] }] },

  { id: '66-post-compromise-forest-recovery-18', title: '復元の起点で変わる不正なプログラムの扱い', message: '侵害の疑いがあるイメージからは、OS の改変も戻るおそれがある',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'h1', title: '復元の起点', icon: 'hard-drive', nodes: [
        { id: 's1', title: 'BMR・VM のイメージ', detail: '侵害の疑いがある時点のもの', icon: 'camera', tone: 'ng' },
        { id: 's2', title: '別の OS へ復元', detail: '信頼できる時点の\nフル サーバー バックアップ', icon: 'hard-drive', tone: 'ok' }] },
      { id: 'h2', title: '戻るもの', icon: 'rotate-ccw', nodes: [
        { id: 'w1', title: 'OS ごと戻る', detail: 'ADのデータに加えて\nドライバー、サービス、\nレジストリまで戻る', icon: 'layers' },
        { id: 'w2', title: 'OS とデータを復元', detail: '新規インストールに\nSystem State だけは戻さない', icon: 'database' }] },
      { id: 'h3', title: '本番へ戻す前の判断', icon: 'scale', nodes: [
        { id: 'm1', title: '本番に戻さない', detail: 'OS の改変も\n一緒に戻るおそれがある', icon: 'ban', tone: 'ng' },
        { id: 'm2', title: '隔離したまま検証', detail: '設定とログを照合して\n本番へ戻せるか判断する', icon: 'search', tone: 'ok' }] }
    ], links: [{ from: 's1', to: 'w1' }, { from: 'w1', to: 'm1' }, { from: 's2', to: 'w2' }, { from: 'w2', to: 'm2' }] }],
    footer: '32KB ページを有効にしたフォレストの注意：復元に使えるのは、32KB 対応の形式のバックアップだけである\n有効にする前に取った8KB の形式は、フォレスト全体の回復を除いて使えない' },

  { id: '66-post-compromise-forest-recovery-02', title: '隔離環境での1台復元から信頼再確立までの順序', message: '1台の復元から本番復帰・監視までを、3つのまとまりで進める',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'p0', title: '1台に限定して足場を作る', icon: 'filter', nodes: [
        { id: 'r1', title: '段階4 1台復元と整理', detail: '各ドメイン1台を復元\nFSMO取得・メタデータ削除\nDNS整理・RID引き上げ\nSYSVOL権限のある同期', icon: S },
        { id: 'r4', title: '段階5 管理環境（必須）', detail: 'Tier 0分離とログオン拒否GPO\nクリーンなPAWの導入\nDCへITDR・EDRセンサー導入', icon: 'shield-check', tone: 'warn' }] },
      { id: 'p1', title: '浄化と鍵の更新', icon: 'key-round', nodes: [
        { id: 'r2', title: '段階6 永続化の検査と除去', detail: '永続化10領域の検査と除去\nAdminSDHolder・ACL・委任\nGPO・SYSVOL・スキーマ基準', icon: 'search' },
        { id: 'r3', title: '段階7 鍵と資格情報の更新', detail: 'krbtgtを2回リセット（RODC含む）\n間は、ユーザー チケットと\nサービス チケットの最長有効期間の\nうち長いほうを超える時間をあける\n管理者・DC・DSRM・信頼\nKDS／gMSA・LAPSも更新', icon: 'refresh-cw' }] },
      { id: 'p2', title: '信頼再建と復帰・監視', icon: 'eye', nodes: [
        { id: 'r5', title: '段階8 CA・クラウド再建', detail: '侵害CAの失効・信頼除去\nクラウド点検・トークン失効\nEntra Connectを段階導入', icon: 'cloud' },
        { id: 'r6', title: '段階9〜10 復帰と監視', detail: 'クリーンOSでDCを増設\n試験端末から段階復帰\n復帰後60日以上の監視', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'r1', to: 'r4' }, { from: 'r4', to: 'r2' }, { from: 'r2', to: 'r3' }, { from: 'r3', to: 'r5' }, { from: 'r5', to: 'r6' }] }] },

  { id: '66-post-compromise-forest-recovery-08', title: '復元する DC と取り除く DC の関係', message: '各ドメインで書き込み可能な DC を 1台だけ復元し、残りは取り除く',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'dr', title: 'フォレスト（隔離した回復環境）\nルート ドメイン（先に回復）', icon: 'network', nodes: [
        { id: 'r_a', title: '復元する1台', detail: '書き込み可能なDC', icon: S, tone: 'ok' },
        { id: 'r_b', title: '取り除く DC', detail: 'メタデータを削除する', icon: 'server-off' },
        { id: 'r_c', title: 'RODC', detail: '最後に作り直す', icon: 'shield-check' }] },
      { id: 'dc', title: 'フォレスト（隔離した回復環境）\n子ドメイン（後に回復）', icon: 'network', nodes: [
        { id: 'c_a', title: '復元する1台', detail: '書き込み可能なDC', icon: S, tone: 'ok' },
        { id: 'c_b', title: '取り除く DC', detail: 'メタデータを削除する', icon: 'server-off' },
        { id: 'c_c', title: 'RODC', detail: '最後に作り直す', icon: 'shield-check' }] }
    ], links: [{ from: 'r_a', to: 'c_a', label: '親を先に', tone: 'ok' }] }] },

  { id: '66-post-compromise-forest-recovery-20', title: 'フォレスト回復から本番へ戻る条件', message: '隔離内の検証、DC の増設、試験端末の接続を、判定の記録を見て進める',
    blocks: [{ type: 'steps', numbered: false, steps: [
      { title: '① 隔離内で検証', detail: '' }, { title: '② 新しい DC を増設', detail: '' }, { title: '③ 本番の接続を試験', detail: '' }],
      responsesTitle: '各段階の判定に使う記録', responses: [
        { title: 'ドメインごとに 1台', detail: 'DNS、GC、SYSVOL を検証\n安定したらバックアップ' },
        { title: '健全な DC から複製', detail: '各 NC と SYSVOL を確認\n旧 DC は接続しない' },
        { title: '試験端末から接続', detail: '認証、GPO、業務アクセス\n成功したら次の組へ' }] }],
    footer: '失敗した段階で止める：次の接続は保留し、その段階のログと時刻を照合する', footerStrong: true },

  { id: '66-post-compromise-forest-recovery-19', title: '平常時に用意する5つの備え', message: '5つの備えがないと、事故の後に手順を読み始めて数日から数週間停止する',
    blocks: [{ type: 'matrix', labelWidth: 110, rowHeight: 190, columns: [
      { title: 'バックアップ', icon: 'hard-drive' }, { title: 'DSRM の保管', icon: 'key-round' }, { title: '構造の記録', icon: 'file-text' }, { title: '回復の道具', icon: 'wrench' }, { title: '定期的な復元演習', icon: 'refresh-cw' }],
      rows: [{ title: '備えの内容', cells: [
        { title: '改ざん不能', detail: '独立した保管領域に\nSystem Stateを\n各ドメインの複数の\nDCぶん保持し\n32KB対応を試験する' },
        { title: 'AD に頼らない', detail: 'DSRMの\nパスワードを、\nADに頼らない\n保管庫にも置く。\nLAPSも試験する' },
        { title: '定期的な書き出し', detail: 'ドメイン、サイト、\nFSMO、GC、DNS、\n信頼、SPN、CAの\n階層を、定期的に\nAD外へ書き出す' },
        { title: 'オフラインで常備', detail: 'クリーンなISO、\nドライバー、\n検証済みの\nスクリプトを\nオフラインで常備' },
        { title: '隔離した環境', detail: '本番から隔離して\n1台の復元から\n2台目の昇格まで通し\nRTOと手順の\n抜けを測る' }] }] }],
    footer: '備えがないと：DSRM のパスワードがわからない、バックアップが復元できない、クリーンな ISO がない、といった理由で、数日から数週間、停止する', footerStrong: true }
];
