// 第16章 読み取り専用ドメインコントローラーの図（svgfig の型による定義）。中身は diagrams/src/16-read-only-domain-controllers.mjs と同じ。
const S = 'server';
export const figures = [
  { id: '16-read-only-domain-controllers-01', title: '読み取り専用ドメインコントローラーの全体像と 6つの保護機構', message: '本社の書き込み可能 DC と支店の RODC が役割を分け、6つの保護機構で境界を作る',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gh', title: '本社（書き込み可能 DC）', icon: S, nodes: [
        { id: 'h1', title: 'AD DS の完全レプリカ', detail: '全アカウントの秘密と\nスキーマ・構成を保持', icon: 'database' },
        { id: 'h2', title: 'PRP の評価と秘密の提供', detail: '許可対象のみ RODC へ\nオンデマンドで複製', icon: 'key-round' },
        { id: 'h3', title: '書き込み・更新の受け皿', detail: 'LDAP 書き込みと\nDNS 動的更新を処理', icon: 'pencil' }] },
      { id: 'gr', title: '支店サイト（RODC の 6つの保護機構）', icon: 'shield-check', cols: 2, nodes: [
        { id: 'p1', title: '単方向複製', detail: 'AD DS と SYSVOL は\n受信のみで送信しない', icon: 'arrow-down-to-line' },
        { id: 'p2', title: 'フィルター属性（FAS）', detail: 'searchFlags 512 の機密属性を\n複製から除外する', icon: 'filter' },
        { id: 'p3', title: 'パスワード複製（PRP）', detail: '許可した主体だけを\nローカルへキャッシュする', icon: 'key-round' },
        { id: 'p4', title: '専用 krbtgt_<番号>', detail: 'RODC 固有の鍵で署名し\n侵害時の失効を局所化する', icon: 'lock-keyhole' },
        { id: 'p5', title: '読み取り専用 DNS', detail: '更新先は SOA で示し\n応答は支店で高速に処理する', icon: 'globe' },
        { id: 'p6', title: '管理者役割の分離', detail: 'managedBy で支店の管理を\nドメイン権限から分離する', icon: 'user-cog' }] }
    ], links: [{ from: 'h1', to: 'p1', label: '単方向' }, { from: 'h2', to: 'p3', label: '許可分' }] }] },

  { id: '16-read-only-domain-controllers-02', title: '書き込み可能 DC・RODC・グローバルカタログの保持データと役割の対比', message: '3つの DC は、保持するデータ・複製の方向・主な役割が違う',
    blocks: [{ type: 'matrix', labelWidth: 170, columns: [{ title: '書き込み可能 DC', icon: S }, { title: 'RODC（読み取り専用 DC）', icon: 'shield-check', tone: 'acc' }, { title: 'グローバルカタログ（GC）', icon: 'globe' }],
      rows: [
        { title: '保持するデータ', cells: [
          { title: '自ドメイン NC', detail: '読み書きできる\n全アカウントの秘密を保持' },
          { title: '自ドメイン NC', detail: '読み取り専用\nFAS で除外し、PRP が許可した\n秘密だけを保持', tone: 'acc' },
          { title: '他ドメイン NC', detail: '読み取り専用の部分レプリカ\nPAS（部分属性セット）だけ' }] },
        { title: '複製の方向', cells: [
          { title: '双方向（受信・送信）', detail: 'KCC がリング状に構成する' },
          { title: '単方向（受信のみ）', detail: '送信パートナーは 0件', tone: 'acc' },
          { title: '他ドメインから受信', detail: '部分レプリカを受け取る\n自ドメインは DC の種類による' }] },
        { title: '主な役割', cells: [
          { title: '変更の受付・認証・管理', detail: '物理保護された拠点向け' },
          { title: '支店の高速なログオン・検索', detail: '物理保護が弱い支店向け\n（GC を兼ねられる）', tone: 'acc' },
          { title: 'フォレスト横断の検索', detail: 'ユニバーサル グループを展開する' }] }
      ] }] },

  { id: '16-read-only-domain-controllers-03', title: '単方向複製のトポロジー（AD DS データベースと DFSR SYSVOL）', message: 'AD DS も SYSVOL も、書き込み可能 DC から RODC へ一方向にだけ複製される',
    blocks: [{ type: 'topology', gap: 50, groups: [
      { id: 'ga', title: 'AD DS データベース複製（KCC・ISTG）', icon: 'database', nodes: [
        { id: 'a1', title: '書き込み可能 DC', detail: 'ドメイン・構成・スキーマの\n変更の発生元', icon: S },
        { id: 'a2', title: 'RODC の KCC', detail: '書き込み可能 DC 宛ての\n受信接続だけを自動で生成する', icon: 'cable' },
        { id: 'a3', title: 'RODC（受信専用）', detail: '変更を取り込むだけで\n他の DC への送信接続はない', icon: 'shield-check' }] },
      { id: 'gd', title: 'SYSVOL ファイル複製（DFSR）', icon: 'folder-tree', nodes: [
        { id: 'd1', title: '書き込み可能 DC（SYSVOL を読み書き）', detail: 'GPO・スクリプトの\n編集を受け付ける', icon: S },
        { id: 'd2', title: 'DFSR の読み取り専用メンバー設定', detail: 'msDFSR-ReadOnly = TRUE\nローカルでの書き換えを遮断する', icon: 'lock' },
        { id: 'd3', title: 'RODC の SYSVOL', detail: '参照専用で公開する\n他の DC へは送信しない', icon: 'shield-check' }] }
    ], links: [{ from: 'a1', to: 'a2', label: '受信要求' }, { from: 'a2', to: 'a3', label: '単方向反映' }, { from: 'd1', to: 'd2', label: 'MS-FRS2' }, { from: 'd2', to: 'd3', label: '受信のみ' }] }] },

  { id: '16-read-only-domain-controllers-04', title: 'フィルター対象属性セット（FAS）による機密属性の複製除外', message: 'スキーマで FAS ビットが付いた属性は、書き込み可能 DC が複製応答から除外する',
    blocks: [{ type: 'compare', panels: [
      { title: '通常の属性', sub: 'searchFlags のビット 512 = 0　例：displayName・mail',
        flow: [{ title: 'スキーマの定義', detail: 'FAS のビットは付いていない', icon: 'file-text' }, { title: '書き込み可能 DC の複製応答', detail: 'RODC 向けの複製要求でも\nそのまま通過する', icon: S }],
        result: { ok: true, title: '複製されて保持される', detail: '一般のディレクトリ属性\n検索・参照に応答できる' } },
      { title: 'FAS 対象の機密属性', sub: 'ビット 0x200（512）= 1　例：msLAPS-*・msFVE-*・msKds-*',
        flow: [{ title: 'スキーマの定義', detail: 'FAS のビットが付いている', icon: 'file-text' }, { title: '書き込み可能 DC の複製応答', detail: 'RODC 向けの複製要求から\nFAS ビット付きの属性を除外する', icon: S }],
        result: { ok: true, title: 'RODC に存在しない', detail: '複製を遮断するので、物理盗難しても\nLAPS・BitLocker 回復鍵はディスク上に残らない' } }
    ] }] },

  { id: '16-read-only-domain-controllers-05', title: 'パスワード複製ポリシー（PRP）の評価順序と拒否優先の原則', relabel: { '該当（拒否優先）': '拒否リストに該当', '非該当（既定拒否）': 'どちらのリストにも非該当' }, message: '拒否リストを先に評価し、非該当のときだけ許可リストを判定する。拒否が常に優先する',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '対象アカウント', detail: 'RODC が秘密の取得を\n要求した主体' },
      { title: '判定：拒否リスト', detail: 'msDS-NeverRevealGroup\n（Denied・特権）' },
      { title: '判定：許可リスト', detail: 'msDS-RevealOnDemandGroup\n（Allowed PRP など）' }] },
      { type: 'verdicts', head: ['評価の結果', 'キャッシュの可否'], rowHeight: 104, rows: [
        { cause: '拒否リストに該当', detail: '許可リストにも入っていても拒否が優先', icon: 'ban', ok: false, verdict: 'キャッシュを拒否する', vdetail: '秘密を複製せず、毎回ハブの書き込み可能 DC へ\n認証要求を転送する（WAN 切断時は利用できない）' },
        { cause: '拒否リストに非該当で、許可リストに該当', detail: '明示的に許可された主体', icon: 'user-check', ok: true, verdict: 'キャッシュを許可する', vdetail: '秘密を複製し、履歴へ記録する' },
        { cause: 'どちらのリストにも非該当', detail: '許可されていない主体', icon: 'circle-help', ok: false, verdict: '既定でキャッシュを拒否する', vdetail: '秘密を複製せず、毎回ハブの書き込み可能 DC へ\n認証要求を転送する（WAN 切断時は利用できない）' }
      ] }] },

  { id: '16-read-only-domain-controllers-06', title: 'RODC での認証分岐（キャッシュ済みローカル完結と未キャッシュ転送）', relabel: { 'TGT 発行': 'TGT を発行する', '転送・検証': '転送して検証させる' }, message: 'キャッシュ済みの主体は RODC がローカルで TGT を発行し、未キャッシュの主体は書き込み可能 DC で検証する',
    blocks: [{ type: 'compare', panels: [
      { title: '経路 A：資格情報がキャッシュ済み', sub: 'ローカルで完結する',
        flow: [{ title: '支店クライアント', detail: 'AS-REQ を送信する', icon: 'monitor' }, { title: 'RODC（KDC）', detail: 'ローカルの秘密で検証し\nkrbtgt_<番号> で署名した TGT を発行する', icon: 'shield-check' }, { title: 'WAN 切断時も継続', detail: '支店内で認証が完結する\nハブ DC との通信は要らない', tone: 'ok' }] },
      { title: '経路 B：資格情報が未キャッシュ', sub: 'ハブの DC へ転送する',
        flow: [{ title: '支店クライアント', detail: 'AS-REQ を送信する', icon: 'monitor' }, { title: 'RODC（転送役）', detail: '秘密を持たないので、要求を転送して\n書き込み可能 DC に検証させる', icon: 'shield-check' }, { title: '書き込み可能 DC', detail: '認証を検証して TGT を発行する\nPRP が許可なら秘密は後で複製する', icon: S, tone: 'ok' }] }
    ] }] },

  { id: '16-read-only-domain-controllers-07', title: 'RODC への LDAP 書き込み要求におけるリフェラル返却と再接続', relabel: { '再接続して書込': '再接続して書き込む' }, message: 'RODC は LDAP 書き込みを受け付けず、書き込み可能 DC への Referral を返す',
    blocks: [{ type: 'compare', panels: [
      { title: 'リフェラルを追従するクライアント', sub: '標準の Windows クライアントや管理ツール',
        flow: [{ title: 'クライアント／アプリ', detail: 'LDAP Modify／Add を\n最寄りの RODC へ送信する（書込要求）', icon: 'monitor' }, { title: 'RODC（読み取り専用）', detail: 'ローカルへの書き込みを拒否し\n書き込み可能 DC の URI を返す', icon: 'shield-check' }, { title: '書き込み可能 DC', detail: '再接続して書き込む要求を受け\nディレクトリへ書き込む', icon: S, tone: 'ok' }] },
      { title: 'リフェラルを追従しないアプリ', sub: '古いアプリケーションやカスタム スクリプト',
        flow: [{ title: 'クライアント／アプリ', detail: 'LDAP Modify／Add を\n最寄りの RODC へ送信する（書込要求）', icon: 'monitor' }, { title: 'RODC（読み取り専用）', detail: 'ローカルへの書き込みを拒否し\n書き込み可能 DC の URI を返す', icon: 'shield-check' }, { title: 'Referral を追えない（未追従時）', detail: '書き込みエラーで失敗する', tone: 'ng', icon: 'circle-x' }] }
    ] }] },

  { id: '16-read-only-domain-controllers-08', title: '読み取り専用プライマリ DNS ゾーンにおける動的更新の宛先と同期', relabel: { '書込先へ登録': '書き込み先へ登録' }, message: 'RODC の読み取り専用ゾーンは書き込み可能 DNS の SOA を返し、更新後に単一オブジェクト複製で反映する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'c', title: '支店クライアント', icon: 'monitor' }, { id: 'w', title: '書き込み可能 DNS（AD 統合ゾーン）', icon: S }, { id: 'r', title: 'RODC DNS サーバー', icon: 'shield-check' }],
      steps: [
        { id: 'c0', lane: 'c', row: 0, title: '動的更新を送信', detail: 'A／AAAA レコードの\n動的更新を RODC へ送る' },
        { id: 'r0', lane: 'r', row: 0, title: 'SOA を返す', detail: '読み取り専用ゾーンのため\n書き込み可能 DNS の SOA を返す' },
        { id: 'c1', lane: 'c', row: 1, title: '書き込み先へ更新を送る', detail: 'SOA に従い、書き込み可能な\nDNS サーバーへ送る' },
        { id: 'w1', lane: 'w', row: 1, title: '動的更新を受け付ける', detail: 'AD 統合ゾーンへ登録する' },
        { id: 'r2', lane: 'r', row: 1, title: '更新レコードを反映', detail: '単一オブジェクト複製で\n（約 5 分後に）取り込む', tone: 'ok' }],
      links: [{ from: 'c0', to: 'r0', label: '更新要求', n: '1' }, { from: 'c1', to: 'w1', label: '書き込み先へ登録', n: '2' }, { from: 'w1', to: 'r2', label: '単方向複製', n: '3' }] }] },

  { id: '16-read-only-domain-controllers-09', title: 'RODC の物理盗難・侵害時における影響範囲の対比', message: '特権をキャッシュさせない運用なら影響は RODC 単位に収まり、特権のキャッシュや誤委任があると全域へ広がる',
    blocks: [{ type: 'compare', panels: [
      { title: '適切に運用された RODC の盗難', sub: '影響を局所化できる',
        flow: [{ title: '専用 krbtgt_<番号> を無効化する', detail: 'RODC アカウントの削除と同時に\nその RODC が発行した TGT だけを失効させる', icon: 'lock-keyhole' }, { title: 'msDS-RevealedUsers の主体をリセットする', detail: '実際にキャッシュされた支店の\nアカウントだけを対象にリセットする', icon: 'user-cog' }],
        result: { ok: true, title: '残るドメインへの影響はない', detail: 'FAS で除外した属性・特権アカウント\nドメイン共通の krbtgt は無傷のまま' } },
      { title: '特権のキャッシュや誤委任がある場合', sub: 'フォレスト全域の侵害になる',
        flow: [{ title: '特権アカウントの秘密が流出する', detail: 'PRP の拒否を外し Domain Admins 等を\nキャッシュすると、鍵が丸ごと露出する', icon: 'key-round', tone: 'ng' }, { title: '書き込み可能 DC へ横展開される', detail: '奪取した特権の資格情報で\n本社の書き込み可能 DC を制御する', icon: S, tone: 'ng' }],
        result: { ok: false, title: 'フォレスト全体の回復が必要になる', detail: 'krbtgt の二重リセットを含む\n第66章の侵害回復へ発展する' } }
    ] }] },

  { id: '16-read-only-domain-controllers-10', title: '専用 krbtgt_<番号> と 32ビット kvno 上位・下位による KDC ルーティング', message: 'TGT の kvno 上位 16ビットに RODC 番号が入り、検証する DC は対応する krbtgt_<番号> を特定する',
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'gr', title: 'RODC が TGT を発行する', icon: 'shield-check', nodes: [
        { id: 'k1', title: 'RODC のコンピューター属性', detail: 'msDS-KrbTgtLink → CN=krbtgt_29876\n（msDS-SecondaryKrbTgtNumber = 29876）', icon: 'tag' },
        { id: 'k2', title: 'TGT に埋め込まれる kvno（32 bit）', detail: '上位 16 bit：RODC 番号（29876）\n下位 16 bit：鍵バージョン（例：2）', icon: 'hash' }] },
      { id: 'gd', title: 'TGS-REQ を受けた DC', icon: S, nodes: [
        { id: 'k3', title: 'kvno 上位 16 bit の判定', detail: '上位 16 bit = 0 → ドメイン共通 krbtgt\n上位 16 bit ≠ 0 → 該当する krbtgt_<番号>', icon: 'split' },
        { id: 'k4', title: '侵害時の局所的な失効', detail: 'krbtgt_29876 を削除・リセットすれば\nRODC01 が発行した TGT だけを即時に無効化できる', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'k1', to: 'k2', label: '設定' }, { from: 'k2', to: 'k3', label: '提示・参照' }, { from: 'k3', to: 'k4', label: '分離維持' }] }] },

  { id: '16-read-only-domain-controllers-11', title: '通常の複製（拡張操作なし）と単一秘密取得（EXOP_REPL_SECRETS）の分離', message: '通常複製は秘密と FAS を除いて同期し、秘密の取得は 1 オブジェクトずつ PRP を通す',
    blocks: [{ type: 'topology', gap: 50, groups: [
      { id: 'gt', title: '通常の複製：拡張操作なし（秘密・FAS を除く）', icon: 'refresh-cw', nodes: [
        { id: 't1', title: 'RODC（通常同期）', detail: 'Filtered-Set 複製権で\n通常複製を要求する', icon: 'shield-check' },
        { id: 't2', title: '書き込み可能 DC', detail: 'パスワードの秘密と\nFAS 属性を除いて応答する', icon: S },
        { id: 't3', title: 'RODC のデータベース', detail: '公開属性だけを反映する\n秘密は一切入らない', icon: 'database' }] },
      { id: 'gb', title: '秘密取得：EXOP_REPL_SECRETS（1 オブジェクトずつ PRP を検査）', icon: 'key-round', nodes: [
        { id: 'b1', title: 'RODC（秘密を要求）', detail: 'EXOP_REPL_SECRETS で\n対象 1件の DN を指定する', icon: 'shield-check' },
        { id: 'b2', title: '書き込み可能 DC', detail: 'PRP（拒否 → 許可）を評価し\n許可のときだけ秘密を返す', icon: S },
        { id: 'b3', title: '監査と履歴の記録', detail: '許可した主体を\nmsDS-RevealedUsers へ追記する', icon: 'clipboard-list' }] }
    ], links: [{ from: 't1', to: 't2', label: '通常複製' }, { from: 't2', to: 't3', label: '秘密除外' }, { from: 'b1', to: 'b2', label: '単一 DN' }, { from: 'b2', to: 'b3', label: '許可分' }] }] },

  { id: '16-read-only-domain-controllers-12', title: '実機確認環境のサイト配置とドメインコントローラーの役割構成', message: '本社の書き込み可能 DC と、支店の書き込み可能 DC・RODC の複製関係',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'gh', title: '本社サイト（Default-First-Site-Name）', icon: 'building-2', nodes: [
        { id: 'dc1', title: '書き込み可能 DC（dc01）', detail: 'GC を兼ねる　操作マスター\n上流の複製元・管理コマンドの実行元', icon: S },
        { id: 'dc2', title: '書き込み可能 DC（dc02）', detail: 'GC を兼ねる　本社の冗長 DC\n双方向複製に参加する', icon: S }] },
      { id: 'gb', title: '支店サイト（Osaka）', icon: 'building', nodes: [
        { id: 'dc3', title: '書き込み可能 DC（dc03）', detail: 'GC を兼ねる　サイト内の上流の複製元\nRODC01 へ単方向で変更を供給する', icon: S },
        { id: 'rodc', title: '読み取り専用 DC（rodc01）', detail: 'IsReadOnly = True　GC を兼ねる\n専用 krbtgt_29876　読み取り専用 DNS', icon: 'shield-check', tone: 'acc' }] }
    ], links: [{ from: 'dc1', to: 'dc3', label: '双方向複製', bi: true }, { from: 'dc1', to: 'rodc', label: '単方向' }, { from: 'dc3', to: 'rodc', label: '単方向（受信）' }] }] }
];
