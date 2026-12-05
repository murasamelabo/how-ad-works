// 第64章 Tier モデルの設計と導入の図（svgfig の型による定義）。中身は diagrams/src/64-tier-model.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '64-tier-model-03', title: '上位の管理者のログオンと下位の変更権限がコントロール プレーンへ届く経路', message: '残った資格情報と、下位に付与した変更権限が、DC へ届く',
    blocks: [{ type: 'topology', gap: 190, groups: [
      { id: 't1', title: 'Tier 1', icon: S, nodes: [
        { id: 'rights', title: '下位に付与した\n変更権限', detail: 'GPO編集・OUのACL変更\nバックアップの復元など', icon: 'key-round', tone: 'warn' },
        { id: 'ops', title: '下位の運用担当者', detail: '', icon: 'user-cog' }] },
      { id: 't0', title: 'Tier 0', icon: 'crown', nodes: [
        { id: 'adm', title: 'Tier 0 の管理者', detail: '', icon: 'user-cog' },
        { id: 'dc', title: 'DC', detail: 'ディレクトリ全体を制御される', icon: S, tone: 'ng' }] },
      { id: 't2', title: 'Tier 2', icon: 'monitor', nodes: [
        { id: 'pc', title: '侵害された端末', detail: 'Tier 0の管理者が\nログオンした下位の端末\n攻撃者に侵害されている', icon: 'monitor', tone: 'ng' },
        { id: 'cred', title: '端末に残る資格情報', detail: 'TGTやパスワードのハッシュ', icon: 'key-round' },
        { id: 'atk', title: '攻撃者', detail: '', icon: 'skull', tone: 'ng' }] }
    ], links: [{ from: 'adm', to: 'pc', label: 'ログオン', n: '1' }, { from: 'atk', to: 'cred', n: '2', tone: 'ng' }, { from: 'atk', to: 'dc', n: '3', tone: 'ng' }, { from: 'ops', to: 'dc', n: '4', tone: 'ng' }, { from: 'pc', to: 'cred', dash: true }, { from: 'rights', to: 'ops', dash: true }] }] },

  { id: '64-tier-model-04', title: '見た目の分類ではなく制御できる範囲で決まる層', message: 'DC 以外の基盤も、奪われると互いを制御できるので Tier 0 になる',
    blocks: [{ type: 'grid', groups: [
      { title: 'Tier 0：奪われると互いを制御できる資産', tone: 'weak', cols: 3, rowHeight: 120, items: [
        { name: 'DC', detail: 'KDCと複製を担う\nRODCを含む\n見た目：サーバー', icon: S },
        { name: '認証用CA', detail: '認証用の証明書を発行する\nエンタープライズCA\n見た目：メンバーサーバー', icon: 'file-badge' },
        { name: 'ID同期', detail: 'Entra Connect等\n複製権限を持つ\n見た目：メンバーサーバー', icon: 'refresh-cw' },
        { name: '仮想化の基盤', detail: 'DCの仮想マシンを収容\nホストとストレージ\n見た目：インフラ機器', icon: 'cpu' },
        { name: '管理・配布の基盤', detail: 'EDR・構成管理・\nバックアップ基盤\n見た目：運用サーバー', icon: 'settings' },
        { name: 'Tier 0のPAW', detail: 'Tier 0管理者の\n操作の起点の端末\n見た目：クライアント端末', icon: 'monitor' }] },
      { title: 'Tier 1：業務に閉じる資産', cols: 1, rowHeight: 90, items: [
        { name: '業務DB・Webアプリ', detail: '見た目：メンバーサーバー　制御範囲が業務に閉じるよう分離した場合', icon: 'database' }] },
      { title: 'Tier 2：一般の利用者が使う端末', cols: 1, rowHeight: 90, items: [
        { name: '一般利用者のPC', detail: '見た目：クライアント端末　メールやWebを閲覧し、最も晒されやすい', icon: 'monitor' }] }
    ] }], footer: '層は、サーバーかクライアントかという見た目ではなく、奪った者が制御できる範囲で決まる', footerStrong: true },

  { id: '64-tier-model-05', title: '3つの制御が塞ぐ経路', message: '3つの侵害の経路を、それぞれの制御が遮断する',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'gu', title: '上向き：変更権限', icon: 'arrow-up', nodes: [
        { id: 'u2', title: '下位の管理主体', detail: '上位を書き換える経路', icon: 'user-cog', tone: 'ng' },
        { id: 'u1', title: '変更権限の分離', detail: '最小権限の委任と継承保護\nGPO編集権の分離', icon: 'shield-check' },
        { id: 'u0', title: '上位の対象', detail: 'アカウント・OU・GPO\nグループ', icon: 'crown' }] },
      { id: 'gd', title: '下向き：資格情報', icon: 'arrow-down', nodes: [
        { id: 'd0', title: '上位の資格情報', detail: 'TGT・ハッシュ', icon: 'key-round', tone: 'ng' },
        { id: 'd1', title: 'ログオンと認証の分離', detail: '拒否のユーザー権利\nProtected Users\n認証ポリシーとサイロ', icon: 'shield-check' },
        { id: 'd2', title: '下位の OS', detail: '上位の秘密が置かれる', icon: S }] },
      { id: 'gp', title: '起点：管理操作', icon: 'terminal', nodes: [
        { id: 'p2', title: '侵害された端末', detail: '一般の端末から乗っ取る', icon: 'monitor', tone: 'ng' },
        { id: 'p1', title: '起点端末の分離', detail: 'PAW・ハードウェア保護\nIPsec・ファイアウォール', icon: 'shield-check' },
        { id: 'p0', title: '上位の管理操作', detail: '踏み台・WinRM・MMC', icon: 'crown' }] }
    ], links: [{ from: 'u2', to: 'u1', tone: 'ng' }, { from: 'u1', to: 'u0', label: '遮断', dash: true }, { from: 'd0', to: 'd1', tone: 'ng' }, { from: 'd1', to: 'd2', label: '遮断', dash: true }, { from: 'p2', to: 'p1', tone: 'ng' }, { from: 'p1', to: 'p0', label: '遮断', dash: true }] }] },

  { id: '64-tier-model-07', title: '既存環境へ Tier モデルを導入する7つの段階', message: '棚卸しから監査モード、強制切替、Tier 1・2 の展開、ドリフト管理へ進む',
    blocks: [{ type: 'steps', steps: [
      { title: '段階1\n現状の棚卸し', detail: '特権グループ・既定\nコンテナー・攻撃経路\nを洗い出す' },
      { title: '段階2\nTier 0 範囲確定', detail: 'DC・AD CS・同期・\n仮想化などを確定、\n緊急用アカウントと\nSystem State\nバックアップを確保' },
      { title: '段階3\n管理 ID と PAW 準備', detail: '並行OU・Tier別管理\nID・PAW用意・\nサービス特権分離' },
      { title: '段階4\n監査モードで検証', detail: 'Enforce=$falseで\nID 305/306・4624を\n観測、NTLM/LDAP点検' },
      { title: '段階5\n強制へ切替', detail: '試行OUから拒否GPO\n適用、最後に\nEnforce=$trueへ' },
      { title: '段階6\nTier 1・2へ展開', detail: 'サーバー/端末をOUへ\n移行、Account\nRestrictions適用' },
      { title: '段階7\n構成ドリフト管理', detail: 'Audit-TierModelの\n定期実行と、メンバー・\nACLの継続監視' }] },
      { type: 'grid', groups: [{ title: '強制（段階5）の前に確かめること', tone: 'ok', cols: 3, rowHeight: 100, items: [
        { name: '監視に届く', detail: '許可しない端末から試して\nID 305が記録され監視に届く', icon: 'eye' },
        { name: '未処理が0件', detail: '代表期間に未処理のID 305が\n全DCで0件', icon: 'list-checks' },
        { name: '緊急用アカウント', detail: 'どのサイロにも入っていない', icon: 'key-round' }] }] }] },

  { id: '64-tier-model-16', title: '権限を外した後に残るもの', message: '権限を外しても、adminCount とチケット、セッションの効果が残る',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'ga', title: 'adminCount と DACL の継承（一括で0にしない）', icon: 'shield-alert', nodes: [
        { id: 'a0', title: '残るもの', detail: 'adminCountが1のまま\nDACLの継承が無効\nグループから外しても', icon: 'history' },
        { id: 'a1', title: '起きること', detail: 'Tier 1・2のOUへ\n移しても、OUの委任の\nACEを受け継がない', icon: 'triangle-alert', tone: 'ng' },
        { id: 'a2', title: '対処', detail: '入れ子を含めて所属を\n確かめた上で、アカウント\nごとに消去と再有効化を\n計画する', icon: 'wrench', tone: 'ok' }] },
      { id: 'gb', title: '発行済みのチケットとセッション', icon: 'ticket', nodes: [
        { id: 'b0', title: '残るもの', detail: '発行済みのTGTと\nサービス チケット\n確立したSMBのセッション', icon: 'history' },
        { id: 'b1', title: '起きること', detail: '期限が切れるか\n破棄されるまで使える', icon: 'triangle-alert', tone: 'ng' },
        { id: 'b2', title: '対処', detail: '設定を変えた時刻だけで\nなく、チケットの最長の\n有効期間を考える', icon: 'wrench', tone: 'ok' }] }
    ], links: [{ from: 'a0', to: 'a1' }, { from: 'a1', to: 'a2' }, { from: 'b0', to: 'b1' }, { from: 'b1', to: 'b2' }] }] },

  { id: '64-tier-model-06', title: 'ログオンの拒否は接続先の LSA が判定する', message: 'KDC はチケットを発行し、接続先の LSA がログオンを拒否する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'kd', title: 'KDC（DC）', icon: S }, { id: 'cl', title: 'クライアント', icon: 'monitor' }, { id: 'sv', title: '接続先のサーバー', icon: 'hard-drive' }],
      steps: [
        { id: 'c0', lane: 'cl', row: 0, title: 'チケットを要求', detail: 'Tier 0の管理者が\n接続先へSMBでアクセス' },
        { id: 'k0', lane: 'kd', row: 0, title: 'チケットを発行', detail: 'DCに4769が\n記録される' },
        { id: 'c1', lane: 'cl', row: 1, title: 'チケットを提示', detail: '接続先のサーバーへ\nAP-REQを送る' },
        { id: 'k2', lane: 'kd', row: 1, title: 'KDC は判定しない', detail: 'チケットの要求は\n止まらない', tone: 'warn' },
        { id: 's1', lane: 'sv', row: 1, title: 'LSA が判定', detail: 'ログオンの種類ごとの\n権利を調べる' },
        { id: 's2', lane: 'sv', row: 2, title: 'ログオンを拒否', detail: 'Securityログに4625\n0xC000015B', tone: 'ng' }],
      links: [{ from: 'c0', to: 'k0', label: 'TGS-REQ', n: '1', dy: -14 }, { from: 'k0', to: 'c0', label: 'TGS-REP', n: '2', dy: 14 }, { from: 'c1', to: 's1', label: 'AP-REQ', n: '3' }, { from: 'c0', to: 'c1' }, { from: 's1', to: 's2' }] }] },

  { id: '64-tier-model-15', title: 'GPO で拒否を配るときの3つの失敗', message: 'GPO が届かない、優先関係、KDC への要求が止まらない、の3つに備える',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'ga', title: 'GPO が届かない', icon: 'file-x', nodes: [
        { id: 'a0', title: '状況', detail: '新しく参加した\nコンピューターが\nComputersコンテナー\nに置かれたまま', icon: 'monitor' },
        { id: 'a1', title: '起きること', detail: '専用OUの拒否GPOが\n当たらず、上位IDの\nログオン拒否が\n抜けるおそれ', icon: 'triangle-alert', tone: 'ng' },
        { id: 'a2', title: '対処', detail: 'redircmpで作成先を\n管理下のOUへ変える\nルートのGPOと併用', icon: 'wrench', tone: 'ok' }] },
      { id: 'gb', title: '許可と拒否の優先関係', icon: 'scale', nodes: [
        { id: 'b0', title: '状況', detail: '同じ端末の実効\nポリシーで許可と\n拒否の両方に当たる', icon: 'monitor' },
        { id: 'b1', title: '起きること', detail: '拒否が優先される\nDC や Tier 0 機器に届く\n拒否の GPO に入れ子で入ると\nDC のコンソールでも\n緊急用アカウントが\n使えなくなる', icon: 'triangle-alert', tone: 'ng' },
        { id: 'b2', title: '対処', detail: '展開の前に\nグループを展開して\n確かめる', icon: 'wrench', tone: 'ok' }] },
      { id: 'gc', title: 'KDC への要求は止まらない', icon: S, nodes: [
        { id: 'c0', title: '状況', detail: '拒否を判定するのは\n接続先のOS', icon: 'hard-drive' },
        { id: 'c1', title: '起きること', detail: '接続先の管理者権限を\n奪われ、ポリシー処理を\n改ざんされると\n拒否を保てない', icon: 'triangle-alert', tone: 'ng' },
        { id: 'c2', title: '対処', detail: 'KDCの側から補う\n認証ポリシーとサイロ', icon: 'wrench', tone: 'ok' }] }
    ], links: [{ from: 'a0', to: 'a1', label: '起きる' }, { from: 'a1', to: 'a2', label: '対処' }, { from: 'b0', to: 'b1', label: '起きる' }, { from: 'b1', to: 'b2', label: '対処' }, { from: 'c0', to: 'c1', label: '起きる' }, { from: 'c1', to: 'c2', label: '対処' }] }] },

  { id: '64-tier-model-18', title: 'ドメイン直下のログオン拒否 GPO の除外方式と緊急用アカウントの扱い', message: '拒否 GPO は専用の Tier 0 管理グループを拒否し、DC と Tier 0 を適用から除く。緊急用アカウントは接続元制限だけから外す',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gg', title: '拒否の対象', icon: 'users', weight: 1.3, nodes: [
        { id: 'tg', title: '専用の Tier 0\n管理グループ', detail: 'Tier0Admins など\n組み込みの\nAdministrator を含まない', icon: 'users', tone: 'ok' },
        { id: 'da', title: 'Domain Admins', detail: '組み込みの Administrator\nを含む。グループの拒否では\n個人を外せないため、対象にしない', icon: 'user-x', tone: 'ng' }] },
      { id: 'gp', title: 'ドメイン直下の\nGPO', icon: 'file-lock', weight: 1.0, nodes: [
        { id: 'gpo', title: '安全網の\n拒否 GPO', detail: '下位の層への\nログオンを拒否する\n「強制」にしない', icon: 'ban', tone: 'acc' }] },
      { id: 'gt', title: '届く先と除外する先', icon: 'network', weight: 1.5, nodes: [
        { id: 't12', title: 'Tier 1・Tier 2 の端末と OU', detail: '拒否が届く', icon: 'monitor', tone: 'ok' },
        { id: 'dc', title: 'Domain Controllers と\nRead-only Domain Controllers', detail: 'セキュリティ フィルターで\nApply group policy を拒否', icon: S },
        { id: 't0', title: 'DC 以外の Tier 0 サーバー OU と\nTier 0 PAW OU', detail: 'Apply group policy を拒否、または\n各 OU の専用 GPO で上書き', icon: 'shield-check' }] }],
      links: [
        { from: 'tg', to: 'gpo', label: '拒否する', tone: 'ok' },
        { from: 'da', to: 'gpo', label: '× 入れない', tone: 'ng', dash: true },
        { from: 'gpo', to: 't12', label: '適用', tone: 'ok' },
        { from: 'gpo', to: 'dc', label: '適用しない', tone: 'ng', dash: true },
        { from: 'gpo', to: 't0', label: '適用しない', tone: 'ng', dash: true }] },
      { type: 'matrix', labelWidth: 230, rowHeight: 84,
        columns: [{ title: '接続元を制限するポリシー', icon: 'file-lock' }, { title: '下位の層へのログオン拒否 GPO', icon: 'ban' }],
        rows: [
          { title: '緊急用アカウント', cells: [
            { title: '対象から外す', detail: '認証ポリシー、サイロ、スマート カード必須', tone: 'ok' },
            { title: '対象から外さない', detail: '下位 OU の拒否 GPO で効かせる\n安全網 GPO を使う場合は\n拒否対象グループにも含める', tone: 'warn' }] },
          { title: '使う場所', cells: ['DC のコンソールだけ', '下位の層の端末では使わない'] }] }],
    footer: '拒否の対象を専用グループにし、DC と Tier 0 を GPO の適用から除く。緊急用アカウントは、締め出すおそれのあるポリシーだけから外す', footerStrong: true },
  { id: '64-tier-model-08', title: '認証ポリシーとサイロの関係と判定の場所', message: 'KDC が条件を判定し、強制モードは拒否、監査モードは発行して記録する',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gl', title: 'サイロと認証ポリシー', icon: 'layers', nodes: [
        { id: 'silo', title: 'サイロ', detail: 'アカウントを\nまとめる入れ物\n1つのサイロにだけ属す', icon: 'users' },
        { id: 'pol', title: '認証ポリシー', detail: 'TGTの有効期間\nサインインできるデバイス\nサービス チケットの発行条件', icon: 'file-text' },
        { id: 'ex', title: '条件の例', detail: 'Tier 0のPAWのグループの\nコンピューターから要求された\nときだけTGTを発行する', icon: 'monitor' }] },
      { id: 'gk', title: 'KDC（DC）', icon: S, weight: 0.8, nodes: [
        { id: 'kdc', title: 'KDC（DC）', detail: 'TGTとサービス\nチケットの発行時に\n条件を判定する', icon: S }] },
      { id: 'gr', title: '判定の結果', icon: 'list-checks', weight: 1.2, nodes: [
        { id: 'ok', title: '条件を満たす', detail: 'チケットを発行する', icon: 'circle-check', tone: 'ok' },
        { id: 'enf', title: '強制モード', detail: '条件を満たさない\n拒否して記録する\nTGT：105\nサービス チケット：106', icon: 'ban', tone: 'ng' },
        { id: 'aud', title: '監査モード', detail: '条件を満たさない\n発行して記録する\nTGT：305\nサービス チケット：306', icon: 'eye', tone: 'warn' }] }
    ], links: [{ from: 'silo', to: 'pol', label: '指す' }, { from: 'pol', to: 'kdc', label: '条件' }, { from: 'kdc', to: 'ok' }, { from: 'kdc', to: 'enf' }, { from: 'kdc', to: 'aud' }, { from: 'pol', to: 'ex', dash: true }] }],
    footer: 'サイロに属するアカウントのサインインでは、所属するサイロを示すクレームがチケットに加わる' },

  { id: '64-tier-model-17', title: 'KDC の判定が届く経路と届かない経路', message: '新規の TGT 要求と NTLM 認証は DC で判定し、別の経路は別の対策で補う',
    blocks: [{ type: 'topology', gap: 90, groups: [
      { id: 'in', title: 'KDC が判定する経路', icon: 'shield-check', nodes: [
        { id: 'tgt', title: '新規の TGT 要求', detail: 'デバイス条件などを評価\n不一致なら拒否して105\n（監査モードは305）\n全DCのログを有効にする', icon: 'ticket', tone: 'ok' },
        { id: 'ntlm', title: 'NTLM 認証', detail: 'アクセス制御条件が\nあるユーザーは、NTLMで\nデバイス条件を証明\nできないので、DCが\n拒否して101', icon: 'key-round', tone: 'ok' }] },
      { id: 'out', title: '判定が届かない経路', icon: 'shield-off', nodes: [
        { id: 'c1', title: 'キャッシュされた\nログオン', detail: 'DCへ問い合わせず\n端末ローカルで成立', icon: 'monitor' },
        { id: 'c2', title: 'RID 500 の\nアカウント', detail: '制限の対象から除外\n（ロックアウト防止）', icon: 'user' },
        { id: 'c3', title: 'LDAP シンプルバインド\n証明書マッピング等', detail: 'TGT発行時の判定とは\n経路が異なる', icon: 'link' }] },
      { id: 'mm', title: '組み合わせる対策', icon: 'shield-plus', nodes: [
        { id: 'm1', title: '組み合わせる対策', detail: 'GPOのログオン拒否と\nキャッシュログオン\n回数の制限（PAW以外）', icon: 'shield-check', tone: 'ok' },
        { id: 'm2', title: '組み合わせる対策', detail: '日常管理に使わない\n緊急用に厳重に保管\n使用時はイベントで検知', icon: 'shield-check', tone: 'ok' },
        { id: 'm3', title: '組み合わせる対策', detail: 'LDAP署名とCBTの強制\n強い証明書マッピング\nを併用', icon: 'shield-check', tone: 'ok' }] }
    ], links: [{ from: 'c1', to: 'm1' }, { from: 'c2', to: 'm2' }, { from: 'c3', to: 'm3' }] }] },

  { id: '64-tier-model-09', title: 'ログオン先と認証を制御する仕組みが働く場所', message: '拒否は接続先の LSA、Protected Users はクライアント、サイロは KDC で働く',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'kd', title: 'KDC（DC）', icon: S, nodes: [
        { id: 'k0', title: 'チケットを発行', detail: 'TGTとサービス チケット', icon: 'ticket' },
        { id: 'k1', title: '認証ポリシーとサイロ', detail: '発行時に条件を判定する', icon: 'shield-check' },
        { id: 'k2', title: '判定の外の経路', detail: 'キャッシュされたログオン\nRID 500・別の認証経路', icon: 'shield-off', tone: 'warn' }] },
      { id: 'cl', title: 'クライアント', icon: 'monitor', nodes: [
        { id: 'c0', title: '資格情報を使う', detail: '資格情報のキャッシュ\nNTLMなどの利用', icon: 'key-round' },
        { id: 'c1', title: 'Protected Users', detail: 'キャッシュとNTLMなどの\n利用を抑える', icon: 'users', tone: 'ok' }] },
      { id: 'sv', title: '接続先の端末', icon: 'hard-drive', nodes: [
        { id: 's0', title: 'ログオンを受ける', detail: 'LSAがログオン\nセッションを作る', icon: 'log-in' },
        { id: 's1', title: 'ユーザー権利の割り当て', detail: '拒否の権利を判定する', icon: 'ban', tone: 'ok' }] }
    ], links: [{ from: 'c0', to: 'k0', label: '要求', n: '1' }, { from: 'c0', to: 's0', label: '接続', n: '2' }, { from: 'c0', to: 'c1', dash: true }, { from: 'k0', to: 'k1', dash: true }, { from: 's0', to: 's1', dash: true }, { from: 'k1', to: 'k2', dash: true }] }] },

  { id: '64-tier-model-10', title: '展開スクリプトと監査スクリプトの役割', message: '展開は既定で計画を出すだけで、監査は AD を変更せず差分を報告する',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gl', title: '入力と前提', icon: 'file-text', nodes: [
        { id: 'cfg', title: '構成データ', detail: 'JSONの構成・GPOのバックアップ\nADMXのテンプレート', icon: 'file-json' },
        { id: 'req', title: '実行の前提', detail: 'PowerShell 7以降\nActiveDirectoryとGroupPolicyのモジュール\nDomain Admins、-PreferredDcの指定', icon: 'list-checks' }] },
      { id: 'gr', title: 'スクリプトと AD', icon: 'terminal', nodes: [
        { id: 'dep', title: 'Deploy-TierModel.ps1', detail: '既定は計画を出力するだけ\n-ConfirmApplyでADへ書く', icon: 'terminal' },
        { id: 'ad', title: 'AD', detail: '計画モードでは\n変更されない', icon: S },
        { id: 'aud', title: 'Audit-TierModel.ps1', detail: 'ADを変更せず\n差分を報告する', icon: 'file-search' }] }
    ], links: [{ from: 'cfg', to: 'dep', label: '読む' }, { from: 'cfg', to: 'aud', label: '読む' }, { from: 'dep', to: 'ad', label: '書き込む' }, { from: 'ad', to: 'aud', label: '読む' }] }] },

  { id: '64-tier-model-02', title: 'ActiveDirectoryTierModel の展開フェーズと構成対象', message: '6つの Phase は番号の順に、前の段階のオブジェクトを使って作る',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gp', title: '展開の 6つの Phase', icon: 'list-ordered', nodes: [
        { id: 'p1_ou', title: 'Phase 1：OU 構造', detail: '管理用のOUと\n管理される側のOU', icon: 'folder-tree' },
        { id: 'p2_grp', title: 'Phase 2：グループ', detail: '役割と資産のグループ\nログオン拒否の対象', icon: 'users' },
        { id: 'p3_join', title: 'Phase 3：参加用 ID', detail: 'ドメイン参加用の\nアカウント3つ（無効）', icon: 'user-plus' },
        { id: 'p4_acl', title: 'Phase 4：ACL 委任', detail: '層ごとのOUに\n最小の権限を委任', icon: 'lock' },
        { id: 'p5_gpo', title: 'Phase 5：GPO', detail: 'ログオン拒否・監査の\nGPOを作成してリンク', icon: 'file-text' },
        { id: 'p6_admx', title: 'Phase 6：ADMX', detail: 'Central Storeに\nテンプレートを配置', icon: 'file-code' }] },
      { id: 'go', title: '展開の後', icon: 'plus-circle', nodes: [
        { id: 'opt', title: '任意の機能', detail: 'サービスアカウントの委任\nLAPSの委任\nサイロ（監査モード）', icon: 'plus' },
        { id: 'audit', title: '差分の監査', detail: 'Audit-TierModel.ps1\nADを変えずに報告', icon: 'file-search' }] }
    ], links: [{ from: 'p1_ou', to: 'p2_grp', n: '1' }, { from: 'p2_grp', to: 'p3_join', n: '2' }, { from: 'p3_join', to: 'p4_acl', n: '3' }, { from: 'p4_acl', to: 'p5_gpo', n: '4' }, { from: 'p5_gpo', to: 'p6_admx', n: '5' }, { from: 'p6_admx', to: 'opt', label: '任意', dash: true }, { from: 'opt', to: 'audit', label: '展開の後' }] }] },

  { id: '64-tier-model-11', title: '展開される OU の構造', message: '管理する側と管理される側が Tier ごとに対応し、継承とリンクの境界を一致させる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'adm', title: 'ドメインのルート\n管理する側：Tier Model Administration', icon: 'folder-tree', nodes: [
        { id: 'a0', title: 'Tier 0', detail: 'Accounts・Groups\nPAW Devices・Service Accounts', icon: 'crown' },
        { id: 'a1', title: 'Tier 1', detail: 'Accounts・Groups\nPAW Devices・Service Accounts', icon: S },
        { id: 'a2', title: 'Tier 2', detail: 'Accounts・Groups\nPAW Devices・Service Accounts', icon: 'monitor' },
        { id: 'paw', title: 'PAW Staging・PAW VPN Accounts', detail: '', icon: 'monitor' }] },
      { id: 'mgd', title: 'ドメインのルート\n管理される側', icon: 'folder-tree', nodes: [
        { id: 'm0', title: 'Tier 0 Member Servers', detail: 'Server Staging', icon: 'crown' },
        { id: 'm1', title: 'Tier 1 Member Servers', detail: 'Server Staging', icon: S },
        { id: 'm2', title: 'Tier 2 End-User', detail: 'Accounts・Devices・Groups', icon: 'monitor' },
        { id: 'qua', title: 'Tier Model Computer Quarantine', detail: '', icon: 'shield-alert' }] }
    ], links: [{ from: 'a0', to: 'm0', label: '管理' }, { from: 'a1', to: 'm1', label: '管理' }, { from: 'a2', to: 'm2', label: '管理' }] }] },

  { id: '64-tier-model-14', title: '制限 GPO が拒否する Tier の管理グループ', message: '制限 GPO がネットワーク ログオンの拒否に入れるグループは、行ごとに違う',
    blocks: [{ type: 'matrix', labelWidth: 330, rowHeight: 130, columns: [{ title: 'Tier 0 の管理グループ', icon: 'crown' }, { title: 'Tier 1 の管理グループ', icon: S }, { title: 'Tier 2 の管理グループ', icon: 'monitor' }],
      rows: [
        { title: '*- Tier 1 Servers\nAccount Restrictions\n（Tier 1 Member Servers に\nリンクされる制限 GPO）', cells: [
          { title: '拒否', detail: 'Tier0Admins など\n5グループ', tone: 'ng' },
          { title: '一部を拒否', detail: 'Tier1VpnAccountsだけ\n自分のTierの管理者は\n拒否しない', tone: 'warn' },
          { title: '拒否', detail: 'Tier2Admins など\n11グループ', tone: 'ng' }] },
        { title: '*- Tier 2 EUD\nAccount Restrictions\n（Tier 2 の端末の OU に\nリンクされる制限 GPO）', cells: [
          { title: '拒否', detail: 'Tier0Admins など\n5グループ', tone: 'ng' },
          { title: '拒否', detail: 'Tier1Admins など\n5グループ', tone: 'ng' },
          { title: '一部を拒否', detail: 'Tier2VpnAccountsだけ\n自分のTierの管理者は\n拒否しない', tone: 'warn' }] }
      ] }], footer: '各セルは、その行の制限 GPO がネットワーク ログオンの拒否に入れるグループを表す' },

  { id: '64-tier-model-13', title: '再実行と監査のスクリプトが確かめる範囲', message: '再実行は作成を飛ばすだけで、監査は構成データとの差を報告する',
    blocks: [{ type: 'grid', groups: [
      { title: '再実行で起きること', cols: 4, rowHeight: 110, items: [
        { name: '既にあるものは飛ばす', detail: 'OU・グループ・\nユーザー・GPO', icon: 'skip-forward' },
        { name: 'OUのACLは飛ばす', detail: 'グループのACEが\n1つあれば', icon: 'skip-forward' },
        { name: 'リンク順序は直さない', detail: 'GPOのリンク順序の違いは\n警告だけ', icon: 'triangle-alert' },
        { name: '余分なACEは消さない', detail: '余分なACEを消す\n処理はない', icon: 'ban' }] },
      { title: '監査スクリプトの報告', cols: 4, rowHeight: 110, items: [
        { name: 'OU', detail: '削除防止と継承の\nブロックを含む', icon: 'folder-tree' },
        { name: 'グループ・ユーザー・GPO', detail: 'GPOの有無・リンク・順序', icon: 'users' },
        { name: 'ACEとADMX', detail: 'OUの委任のACEの有無\nADMXのハッシュ', icon: 'lock' },
        { name: '任意の委任', detail: 'LAPSや各種サービス\nアカウントの委任（任意）', icon: 'key-round' }] },
      { title: 'どちらの検査にも入らない', tone: 'weak', cols: 3, rowHeight: 120, items: [
        { name: 'グループのメンバー', detail: 'メンバーの変化', icon: 'users' },
        { name: '余分なACE', detail: '期待していない\n余分なACE', icon: 'lock' },
        { name: '例', detail: 'Tier 0の管理者グループに一般の\nアカウントを加えて戻し忘れる', icon: 'triangle-alert' }] }
    ] }], footer: '展開と監査のスクリプトだけでは、運用中に加わった権限や所属の変化は見つからない', footerStrong: true }
];
