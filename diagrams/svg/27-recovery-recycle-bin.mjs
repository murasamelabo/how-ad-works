// 第27章 回復とRecycle Binの図（svgfig の型による定義）。中身は diagrams/src/27-recovery-recycle-bin.mjs と同じ。
export const figures = [
  { id: '27-recovery-recycle-bin-03', title: '回復する範囲から手段を選ぶ分岐', message: '障害の範囲で回復手段を切り分け、オブジェクトの誤削除は Recycle Bin で戻せるかで選ぶ',
    blocks: [{ type: 'topology', groups: [
      { id: 'h', title: '故障の発生', icon: 'triangle-alert', nodes: [{ id: 'hit', title: '故障の発生', icon: 'triangle-alert', tone: 'ng' }, { id: 'q1', title: '何を回復するか', detail: '障害の範囲で手段を分ける', icon: 'git-fork' }] },
      { id: 's', title: '障害の範囲', icon: 'target', nodes: [
        { id: 'forest', title: 'フォレストの回復', detail: '隔離して作り直す\n2.7節・第66章', icon: 'trees' },
        { id: 'dc', title: 'DC の再構築', detail: '再昇格（第24章）か\nNon-Authoritative\nRestore（2.6節）', icon: 'server' },
        { id: 'sysvol', title: 'SYSVOL の回復', detail: '正常な DC を基準に\nDFSR を同期\n2.8節・第13章', icon: 'folder-sync' },
        { id: 'q2', title: 'Recycle Bin で\n戻せるか', icon: 'circle-help' }] },
      { id: 'o', title: 'オブジェクトの誤削除', icon: 'trash-2', nodes: [
        { id: 'rb', title: 'Recycle Bin', detail: '対象だけを戻す\n2.2〜2.4節・4.7節', icon: 'recycle', tone: 'ok' },
        { id: 'auth', title: 'バックアップから戻す', detail: 'Authoritative\nRestore で対象を絞る\n2.5〜2.6節', icon: 'archive-restore' }] }
    ], links: [{ from: 'hit', to: 'q1' }, { from: 'q1', to: 'forest', label: 'フォレスト' }, { from: 'q1', to: 'dc', label: '1台の DC' }, { from: 'q1', to: 'sysvol', label: 'SYSVOL' }, { from: 'q1', to: 'q2', label: 'オブジェクト' }, { from: 'q2', to: 'rb', label: 'はい', tone: 'ok' }, { from: 'q2', to: 'auth', label: 'いいえ' }] }] },

  { id: '27-recovery-recycle-bin-04', title: '誤削除は複製で全 DC に広がる', message: '複製は誤削除も正しい変更と同じように運ぶ。削除の前のコピーは残らない',
    blocks: [{ type: 'topology', groups: [
      { id: 'b', title: '削除の前', icon: 'clock', nodes: [{ id: 'a1', title: 'dc01', detail: 'ユーザーがある', icon: 'server' }, { id: 'a2', title: 'dc02', detail: 'ユーザーがある', icon: 'server' }, { id: 'r1', title: '同じ内容を持つ', detail: 'どちらの DC にも\nユーザーがある', icon: 'circle-check', tone: 'ok' }] },
      { id: 'c', title: '削除の後', icon: 'trash-2', nodes: [{ id: 'b1', title: 'dc01', detail: 'ユーザーを削除した', icon: 'server' }, { id: 'b2', title: 'dc02', detail: '削除を受け取った', icon: 'server' }, { id: 'r2', title: 'どちらからも消える', detail: 'dc02は削除の前の\nコピーを持ち続けない', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'a1', to: 'a2', label: '複製' }, { from: 'a2', to: 'r1' }, { from: 'a1', to: 'b1', label: '削除する', tone: 'ng' }, { from: 'b1', to: 'b2', label: '削除を複製' }, { from: 'b2', to: 'r2', tone: 'ng' }] }] },

  { id: '27-recovery-recycle-bin-05', title: 'Recycle Bin を有効にした記録の置き場所', message: '有効にした記録は構成 NC の EnabledScopes に書かれ、複製で全 DC に届く。有効にすると無効へ戻せない',
    blocks: [{ type: 'topology', groups: [
      { id: 'ag', title: '管理者', icon: 'user-cog', nodes: [{ id: 'adm', title: '管理者', detail: '有効にすると\n無効へ戻せない', icon: 'user-cog', tone: 'warn' }] },
      { id: 'cfg', title: '構成 NC（フォレスト全体で共有）', icon: 'settings', nodes: [
        { id: 'feat', title: 'Recycle Bin Feature', detail: '任意機能（optional feature）\n必要なフォレスト機能レベル\nWindows2008R2Forest', icon: 'recycle' },
        { id: 'scope', title: 'EnabledScopes', detail: 'CN=Partitions,\nCN=Configuration\n各 DC の CN=NTDS Settings', icon: 'list-checks' }] },
      { id: 'dcs', title: '各 DC', icon: 'server', nodes: [{ id: 'd1', title: 'dc01', detail: 'NTDS Settings にも記録される', icon: 'server' }, { id: 'd2', title: 'dc02', detail: 'NTDS Settings にも記録される', icon: 'server' }] }
    ], links: [{ from: 'adm', to: 'feat', label: '有効化' }, { from: 'feat', to: 'scope', label: '記録' }, { from: 'scope', to: 'd1', label: '複製' }, { from: 'scope', to: 'd2', label: '複製' }] }],
    footer: 'すべての DC に複製されるまで、Recycle Bin は完全には機能しない' },

  { id: '27-recovery-recycle-bin-01', title: 'Recycle Bin 有効後の状態遷移', message: '復元できるのは Deleted の間だけ。有効にする前の削除は Tombstone になり、復元の対象にならない',
    blocks: [{ type: 'topology', groups: [
      { id: 'A', title: 'Recycle Bin を有効にした後の削除', icon: 'recycle', nodes: [
        { id: 'live', title: 'Live', detail: '通常のオブジェクト', icon: 'circle-check', tone: 'ok' },
        { id: 'del', title: 'Deleted', detail: 'isDeleted=True\n属性とリンクを保持', icon: 'trash-2', tone: 'warn' },
        { id: 'rec', title: 'Recycled', detail: 'isRecycled=True\n属性が取り除かれる', icon: 'recycle', tone: 'ng' },
        { id: 'rem', title: 'Removed', detail: 'ガベージコレクションで除去', icon: 'x' }] },
      { id: 'sd', title: '確認と例外', icon: 'info', nodes: [
        { id: 'chk', title: '復元の前に確かめる', detail: 'objectGUID・元の親\n有効期間', icon: 'list-checks' },
        { id: 'tomb', title: 'Tombstone', detail: '無効のときの削除\nまたは有効化の前の削除', icon: 'ban', tone: 'ng' }] }
    ], links: [{ from: 'live', to: 'del', label: '削除', dx: -48 }, { from: 'del', to: 'live', label: '復元', dx: 48, tone: 'ok' }, { from: 'del', to: 'rec', label: '有効期間' }, { from: 'rec', to: 'rem', label: 'GC' }, { from: 'del', to: 'chk', dash: true }, { from: 'rec', to: 'tomb', label: '同じ扱い', dash: true }] }],
    footer: '有効にする前に削除したオブジェクトは、有効にした後も復元の対象にならない', footerStrong: true },

  { id: '27-recovery-recycle-bin-06', title: 'リンク属性は削除と復元でどう動くか', message: '削除してもリンクの値は削除済みのユーザーに保持され、復元すると member と memberOf が元に戻る',
    blocks: [{ type: 'topology', groups: [
      { id: 'p1', title: '削除の前', icon: 'clock', nodes: [{ id: 'g1', title: 'demo-grp01', detail: 'member: demo.link01', icon: 'users' }, { id: 'u1', title: 'demo.link01', detail: 'memberOf: demo-grp01\nSID と ObjectGUID', icon: 'user' }] },
      { id: 'p2', title: '削除した後', icon: 'trash-2', nodes: [{ id: 'g2', title: 'demo-grp01', detail: 'member: {}', icon: 'users' }, { id: 'u2', title: 'demo.link01', detail: '削除済み\nmemberOf: demo-grp01\nSID と ObjectGUID は同じ', icon: 'user-x', tone: 'warn' }] },
      { id: 'p3', title: '復元した後', icon: 'circle-check', nodes: [{ id: 'g3', title: 'demo-grp01', detail: 'member: demo.link01', icon: 'users' }, { id: 'u3', title: 'demo.link01', detail: 'memberOf: demo-grp01\nSID と ObjectGUID は同じ', icon: 'user', tone: 'ok' }] }
    ], links: [{ from: 'g1', to: 'u1', label: 'member', dash: true }, { from: 'g2', to: 'u2', label: '見えない', dash: true }, { from: 'g3', to: 'u3', label: 'member', dash: true }] }],
    footer: 'リンクの値は削除済みのオブジェクトに保持され、復元すると所属が戻る' },

  { id: '27-recovery-recycle-bin-10', title: '通常のモードと DSRM の違い', message: '通常のモードでは AD DS が動きドメインのアカウントで、DSRM では AD DS が止まりローカルの管理者でサインインする',
    blocks: [{ type: 'topology', groups: [
      { id: 'nm', title: '通常のモード', icon: 'play', nodes: [
        { id: 'n1', title: 'AD DS', detail: 'NTDS が動いている（Running）', icon: 'database', tone: 'ok' },
        { id: 'n2', title: 'サインイン', detail: 'ドメインのアカウント', icon: 'user' },
        { id: 'n3', title: '確かめる先', detail: 'ディレクトリでユーザーを確かめる', icon: 'folder-tree' },
        { id: 'n4', title: '起動の設定', detail: 'safeboot の行はない', icon: 'settings' }] },
      { id: 'ds', title: 'DSRM', icon: 'wrench', nodes: [
        { id: 'm1', title: 'AD DS', detail: 'NTDS が止まっている（Stopped）', icon: 'database', tone: 'ng' },
        { id: 'm2', title: 'サインイン', detail: 'DC 自身のローカルの管理者\n（DSRM のパスワード）', icon: 'user-lock' },
        { id: 'm3', title: '確かめる先', detail: 'レジストリの SAM で確かめる', icon: 'file-key' },
        { id: 'm4', title: '起動の設定', detail: 'safeboot: DsRepair', icon: 'settings' }] }
    ], links: [{ from: 'n1', to: 'm1', label: 'DSRM で再起動', dy: -14 }, { from: 'm1', to: 'n1', label: '設定を消して再起動', dy: 14 }] }] },

  { id: '27-recovery-recycle-bin-11', title: 'Non-Authoritative と Authoritative の違い', message: 'Non-Authoritative では削除が複製されて再び消え、Authoritative では対象を削除より新しい変更として複製する',
    blocks: [{ type: 'topology', groups: [
      { id: 'ra', title: 'Non-Authoritative Restore', icon: 'archive-restore', nodes: [
        { id: 's1', title: 'ほかの DC', detail: '削除を持つ', icon: 'server' },
        { id: 's2', title: '戻した DC', detail: 'バックアップの時点の\nオブジェクトを持つ', icon: 'server' },
        { id: 'x1', title: '再び削除される', detail: '復元したオブジェクトも\n削除の複製で消える', icon: 'circle-x', tone: 'ng' }] },
      { id: 'rb', title: 'Authoritative Restore', icon: 'archive-restore', nodes: [
        { id: 's3', title: '戻した DC', detail: '対象のバージョンを\n既定で 100,000 引き上げる', icon: 'server' },
        { id: 's4', title: 'ほかの DC', detail: '削除を持つ', icon: 'server' },
        { id: 'x2', title: '対象が戻る', detail: '削除より新しい変更として\n受け取る', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 's1', to: 's2', label: '削除を複製' }, { from: 's2', to: 'x1', tone: 'ng' }, { from: 's3', to: 's4', label: '新しい変更を複製' }, { from: 's4', to: 'x2', tone: 'ok' }] }],
    footer: 'Authoritative Restore は対象を絞る。広すぎるとバックアップ後の更新を古い値で上書きする' },

  { id: '27-recovery-recycle-bin-12', title: 'Authoritative Restore の手順', message: 'DSRM で System State を復元して対象を指定し、通常のモードで起動して LDIF でリンクを戻す',
    blocks: [{ type: 'topology', groups: [
      { id: 'dr', title: 'DSRM で起動（NTDS は停止）', icon: 'wrench', nodes: [
        { id: 'p1', title: '1 System State を復元', detail: 'wbadmin start systemstaterecovery\nバックアップの時点に戻す', icon: 'archive-restore' },
        { id: 'p2', title: '2 対象を Authoritative\nRestore に指定', detail: 'ntdsutil の restore object で\n対象の DN を指定する\n（バックリンクがあれば LDIF も作られる）', icon: 'target' }] },
      { id: 'nr', title: '通常のモードで起動', icon: 'play', nodes: [
        { id: 'p3', title: '3 起動して複製', detail: '引き上げたバージョンが\nほかの DC へ広がる', icon: 'refresh-cw' },
        { id: 'p4', title: '4 LDIF を読み込む', detail: 'ldifde -i -k -f で\nリンクを戻す', icon: 'file-input' },
        { id: 'p5', title: '5 結果を確かめる', detail: 'ユーザー\nメンバーシップ\n複製の状態', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'p1', to: 'p2' }, { from: 'p3', to: 'p4' }, { from: 'p4', to: 'p5' }] }] },

  { id: '27-recovery-recycle-bin-02', title: '隔離した回復用ネットワークと2つの系統', message: '信頼できるバックアップから隔離した回復用ネットワークに回復 DC を立て、NTDS と SYSVOL を別々に広げる',
    blocks: [{ type: 'topology', groups: [
      { id: 'out', title: '回復用ネットワークの外', icon: 'shield', nodes: [
        { id: 'bk', title: '信頼できるバックアップ', detail: '安全な時点・寿命・鍵', icon: 'archive' },
        { id: 'old', title: '危険な旧 DC', detail: '停止して隔離する', icon: 'server-off', tone: 'ng' }] },
      { id: 'iso', title: '隔離した回復用ネットワーク', icon: 'network', nodes: [{ id: 'seed', title: '隔離した回復 DC', detail: '各ドメインの出発点\n信頼できるバックアップから\nフォレストルートドメインを\n最初に戻す', icon: 'server', tone: 'ok' }] },
      { id: 'sys', title: '回復用ネットワークの中の\n2つの系統', icon: 'git-fork', nodes: [
        { id: 'ntds', title: 'NTDS 系統', detail: 'ディレクトリの\nオブジェクトと複製', icon: 'database' },
        { id: 'sv', title: 'SYSVOL 系統', detail: '基準の DC を決めて\nDFSR で権限のある\n同期を行う', icon: 'folder-sync' }] }
    ], links: [{ from: 'bk', to: 'seed', label: '復元', tone: 'ok' }, { from: 'old', to: 'seed', label: '接続しない', dash: true, tone: 'ng' }, { from: 'seed', to: 'ntds' }, { from: 'seed', to: 'sv' }] }] },

  { id: '27-recovery-recycle-bin-13', title: 'フォレスト回復の主な工程', message: 'フォレスト回復は、事故の宣言と隔離から業務の接続の再開まで10段階で進む',
    blocks: [{ type: 'chains', gap: 60, rowHeight: 110, rows: [
      { items: [{ title: '1 事故の宣言と\n隔離', icon: 'siren' }, { title: '2回復点の選択', icon: 'target' }, { title: '3 ルートドメイン\nの DC の復元', icon: 'archive-restore' }, { title: '4 DNS・時刻・\nログオンの再開', icon: 'clock' }, { title: '5 FSMO の役割を\n再確立', icon: 'crown' }], links: ['', '', '', ''] },
      { items: [{ title: '6 ほかのドメイン\nの回復', icon: 'network' }, { title: '7 古い DC の\nメタデータ削除', icon: 'trash-2' }, { title: '8 必要な秘密の\nリセット', icon: 'key-round' }, { title: '9 追加の DC を\n安全に再構築', icon: 'server-cog' }, { title: '10 業務の接続を\n再開', icon: 'plug', tone: 'ok' }], links: ['', '', '', ''] }] }],
    footer: '回復点の時点に戻るので、その後の変更は失われる。失ってよい範囲（RPO）を先に評価する', footerStrong: true },

  { id: '27-recovery-recycle-bin-16', title: '復元した直後と整えた後の DC の状態', message: '復元した直後の状態を、5つの操作で整えた後の状態にする',
    blocks: [{ type: 'topology', gap: 300, groups: [
      { id: 'bf', title: '復元した直後', icon: 'history', nodes: [
        { id: 'b_ro', title: '操作マスター', detail: '失われたDCが持ったまま', icon: 'crown', tone: 'ng' },
        { id: 'b_dc', title: 'NTDS Settings', detail: 'ほかのDCの分が残る', icon: 'database', tone: 'ng' },
        { id: 'b_dn', title: 'DNS のレコード', detail: '消えたDCのNSとSRV', icon: 'globe', tone: 'ng' },
        { id: 'b_ri', title: 'RID の範囲', detail: 'バックアップ時点のまま', icon: 'hash', tone: 'ng' },
        { id: 'b_sv', title: 'SYSVOL 共有', detail: '同期を待ち公開されない', icon: 'folder-tree', tone: 'ng' }] },
      { id: 'af', title: '整えた後', icon: 'circle-check', nodes: [
        { id: 'a_ro', title: '操作マスター', detail: 'すべてこのDCが持つ', icon: 'crown', tone: 'ok' },
        { id: 'a_dc', title: 'NTDS Settings', detail: 'このDCの分だけ', icon: 'database', tone: 'ok' },
        { id: 'a_dn', title: 'DNS のレコード', detail: 'このDCのものだけ', icon: 'globe', tone: 'ok' },
        { id: 'a_ri', title: 'RID の範囲', detail: '100,000引き上げ', icon: 'hash', tone: 'ok' },
        { id: 'a_sv', title: 'SYSVOL 共有', detail: 'SYSVOLとNETLOGON', icon: 'folder-tree', tone: 'ok' }] }
    ], links: [{ from: 'b_ro', to: 'a_ro', label: '強制転送', n: '1' }, { from: 'b_dc', to: 'a_dc', label: 'メタデータの削除', n: '2' }, { from: 'b_dn', to: 'a_dn', label: 'DNSの整理', n: '3' }, { from: 'b_ri', to: 'a_ri', label: '引き上げと無効化', n: '4' }, { from: 'b_sv', to: 'a_sv', label: '共有の確認', n: '5' }] }] },
  { id: '27-recovery-recycle-bin-14', title: 'SYSVOL の権限のある同期', message: '1台を権限のある同期の基準に定める。すべての DC が権限のない同期だと、互いを待って進まない',
    blocks: [{ type: 'topology', groups: [
      { id: 'ok', title: '1台を出発点にする', icon: 'circle-check', nodes: [
        { id: 'hub', title: '権限のある\n同期の基準 DC', detail: '1台を SYSVOL の出発点に定める\nwbadmin の-authsysvol\nまたは msDFSR-Options を1にする', icon: 'crown', tone: 'ok' }] },
      { id: 'oc', title: 'ほかの DC', icon: 'server', nodes: [
        { id: 'c1', title: 'ほかの DC', detail: '権限のない同期', icon: 'server' },
        { id: 'c2', title: 'ほかの DC', detail: '権限のない同期', icon: 'server' }] }
    ], links: [{ from: 'hub', to: 'c1', label: '同期', tone: 'ok' }, { from: 'hub', to: 'c2', label: '同期', tone: 'ok' }] },
      { type: 'topology', groups: [
        { id: 'ng', title: 'すべての DC が権限のない同期', icon: 'triangle-alert', nodes: [
          { id: 'x1', title: 'DC', detail: '権限のない同期', icon: 'server' },
          { id: 'x2', title: 'DC', detail: '権限のない同期', icon: 'server' }] },
        { id: 'rs', title: '結果', icon: 'circle-x', nodes: [{ id: 'stop', title: '同期が進まない', detail: 'どの DC も正常な複製元を待つ', icon: 'circle-x', tone: 'ng' }] }
              ], links: [{ from: 'x1', to: 'x2', label: '互いを待つ', dash: true }, { from: 'x1', to: 'stop', dash: true }, { from: 'x2', to: 'stop', dash: true }] }],
    footer: 'NTDS のオブジェクトの Authoritative Restore は、SYSVOL を権限のある同期の基準にしない' },

  { id: '27-recovery-recycle-bin-07', title: '削除済みオブジェクトとバックアップの期間', message: 'Recycle Bin で復元できるのは Deleted の間だけ。使えるバックアップの期間は2つの有効期間の短いほう',
    blocks: [{ type: 'topology', groups: [
      { id: 'g1', title: '2つの有効期間', icon: 'clock', nodes: [
        { id: 'hA', title: '削除済みオブジェクトの\n有効期間', detail: 'msDS-DeletedObjectLifetime\n未設定のときは次の値と同じ', icon: 'timer' },
        { id: 'hB', title: 'tombstone の\n有効期間', detail: 'tombstoneLifetime\n未設定のときは60日', icon: 'timer' }] },
      { id: 'g2', title: 'Recycle Bin の復元', icon: 'recycle', nodes: [
        { id: 'bar1', title: 'Recycle Bin で復元できる', detail: 'Deleted の間だけ', icon: 'circle-check', tone: 'ok' },
        { id: 'r1', title: 'Recycled になる', detail: '完全には復元できない', icon: 'circle-x', tone: 'ng' }] },
      { id: 'g3', title: 'DB とバックアップ', icon: 'database', nodes: [
        { id: 'bar2', title: 'DB に残る期間', detail: '2つの期間の合計', icon: 'database' },
        { id: 'bar3', title: '使えるバックアップの期間', detail: '2つの期間の短いほう', icon: 'archive' },
        { id: 'r3', title: '古いバックアップ', detail: '残留オブジェクトの原因になる', icon: 'triangle-alert', tone: 'ng' }] }
    ], links: [{ from: 'hA', to: 'hB' }, { from: 'bar1', to: 'r1', label: '過ぎると', tone: 'ng' }, { from: 'bar3', to: 'r3', label: '超えると', tone: 'ng' }] }] },

  { id: '27-recovery-recycle-bin-15', title: 'Recycle Bin で復元する前の判断', message: '原因・復元できる状態・元の親を順に確かめ、3つとも「はい」なら対象だけを復元する',
    blocks: [{ type: 'topology', groups: [
      { id: 'q', title: '復元の前に確かめる', icon: 'git-fork', nodes: [
        { id: 'q1', title: '原因は誤削除だけか', icon: 'circle-help' },
        { id: 'q2', title: '復元できる状態か', icon: 'circle-help' },
        { id: 'q3', title: '元の親は存在するか', icon: 'circle-help' },
        { id: 'nt', title: '復元の後', detail: '親から順に、GUID と SID・属性・\nリンク・ACL・複製を確かめる', icon: 'list-checks' }] },
      { id: 'r', title: '結果', icon: 'circle-check', nodes: [
        { id: 'o1', title: '復元を先に行わない', detail: '原因が残ると\n同じことが起きる', icon: 'ban', tone: 'warn' },
        { id: 'o2', title: 'バックアップから\nAuthoritative Restore で戻す', detail: '2.5〜2.6節', icon: 'archive-restore', tone: 'warn' },
        { id: 'o3', title: '親から順に復元する', detail: 'または承認を得て\n同じ NC の別の場所へ', icon: 'folder-tree', tone: 'warn' },
        { id: 'go', title: '対象だけを復元する', detail: '4.7.1節の権限を持つ\n管理者が行う', icon: 'recycle', tone: 'ok' }] }
    ], links: [{ from: 'q1', to: 'q2', label: 'はい' }, { from: 'q2', to: 'q3', label: 'はい' }, { from: 'q1', to: 'o1', label: 'いいえ' }, { from: 'q2', to: 'o2', label: 'いいえ' }, { from: 'q3', to: 'o3', label: 'いいえ' }, { from: 'q3', to: 'go', label: 'はい', tone: 'ok' }] }] },

  { id: '27-recovery-recycle-bin-08', title: '親から順に復元する', message: '子を先に復元すると親が削除済みのため失敗する。OU を先に復元してから子を復元すると、OU の下へ戻る',
    blocks: [{ type: 'topology', groups: [
      { id: 'lo', title: '管理者の操作', icon: 'user-cog', nodes: [
        { id: 'o1', title: '1 子を先に復元', detail: 'Restore-ADObject で\n子を指定する', icon: 'undo-2' },
        { id: 'o2', title: '2 OU を復元', detail: 'RestoreTestOU を復元する', icon: 'undo-2' },
        { id: 'o3', title: '3 子をもう一度復元', detail: 'OU が戻った後に復元する', icon: 'undo-2' }] },
      { id: 'lt', title: '削除済みの対象', icon: 'trash-2', nodes: [
        { id: 't1', title: 'demo.child01', detail: '削除済み\n元の親\nRestoreTestOU も\n削除済み', icon: 'user-x' },
        { id: 't2', title: 'RestoreTestOU', detail: '削除済みの OU', icon: 'folder-x' },
        { id: 't3', title: 'demo.child01', detail: '元の親が、復元した\nOU に変わっている', icon: 'user' }] },
      { id: 'lr', title: '結果', icon: 'git-fork', nodes: [
        { id: 'x1', title: '失敗', detail: '親が削除済みで\n復元できない', icon: 'circle-x', tone: 'ng' },
        { id: 'x2', title: 'OU だけが戻る', detail: '配下は戻らない', icon: 'folder-check', tone: 'warn' },
        { id: 'x3', title: 'OU の下に戻る', detail: '子が復元される', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'o1', to: 't1' }, { from: 't1', to: 'x1', tone: 'ng' }, { from: 'o2', to: 't2' }, { from: 't2', to: 'x2' }, { from: 'o3', to: 't3' }, { from: 't3', to: 'x3', tone: 'ok' }] }] },

  { id: '27-recovery-recycle-bin-09', title: '復元に必要な権限と制約', message: '復元には NC のルート・復元対象・復元先の親コンテナーで権限が要り、制約を満たさなければ失敗する',
    blocks: [{ type: 'topology', groups: [
      { id: 'rg', title: 'ドメイン NC\n（復元は同じ NC の中だけ）\nNC のルート', icon: 'folder-tree', nodes: [{ id: 'root', title: 'NC のルート：\nReanimate-Tombstones', detail: 'その NC での復活の\n操作を認可する', icon: 'shield-check' }] },
      { id: 'del', title: 'Deleted Objects', icon: 'trash-2', nodes: [{ id: 'obj', title: '復元対象', detail: '名前の変更（rename）に\n必要な権限\n（name への書き込みなど）', icon: 'user-x' }] },
      { id: 'ou', title: '復元先の親コンテナー', icon: 'folder', nodes: [{ id: 'cc', title: 'CREATE_CHILD', detail: '復元する種類の\nobjectClass について\n親の下に置く権限', icon: 'folder-plus' }] }
    ], links: [{ from: 'obj', to: 'cc', label: '復元' }] },
      { type: 'grid', groups: [
        { title: '要らない権限', tone: 'weak', cols: 2, rowHeight: 80, items: [{ name: '対象の DELETE', detail: '', icon: 'ban' }, { name: '元の親の DELETE_CHILD', detail: '', icon: 'ban' }] },
        { title: '復元の制約', tone: 'weak', cols: 5, rowHeight: 80, items: [{ name: '親は同じ NC の中', detail: '', icon: 'folder-tree' }, { name: '自分自身は復元できない', detail: '', icon: 'user-x' }, { name: 'Deleted の状態にある', detail: '', icon: 'trash-2' }, { name: 'UPN と SPN が一意', detail: '', icon: 'fingerprint-pattern' }, { name: 'リンクの処理中でない', detail: '', icon: 'link' }] }] }] }
];
