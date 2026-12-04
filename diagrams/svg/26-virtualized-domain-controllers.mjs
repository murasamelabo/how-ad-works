// 第26章 仮想化されたDCの図（svgfig の型による定義）。中身は diagrams/src/26-virtualized-domain-controllers.mjs と同じ。
export const figures = [
  { id: '26-virtualized-domain-controllers-04', title: 'スナップショットで戻るものと戻らないもの', message: 'スナップショットへ戻した DC だけが過去に戻り、ほかの DC の受信の記録は現在のまま残る',
    blocks: [{ type: 'topology', groups: [
      { id: 'gA', title: 'スナップショットへ戻した DC', icon: 'history', nodes: [{ id: 'a1', title: 'メモリーと OS', detail: '取った時点の状態に戻り得る', icon: 'cpu', tone: 'warn' }, { id: 'a2', title: 'NTDS.DIT と SYSVOL', detail: '取った時点の状態に戻り得る', icon: 'database', tone: 'warn' }] },
      { id: 'gB', title: 'ほかの DC', icon: 'server', nodes: [{ id: 'b1', title: 'ディレクトリのデータ', detail: '現在の状態のまま', icon: 'database' }, { id: 'b2', title: '受信の記録', detail: 'どの DC の変更を\nどこまで受け取ったか', icon: 'list-checks' }] }
    ], links: [{ from: 'a2', to: 'b2', label: '食い違い', dash: true, tone: 'ng' }] }],
    footer: 'ディスクの中身が壊れていなくても、複製の履歴との食い違いは起きる', footerStrong: true },

  { id: '26-virtualized-domain-controllers-14', title: 'RID プールを破棄する理由', message: '戻した DC が同じ RID プールを使い続けると SID が重複する。過去のプールを破棄して新しいプールを受け取る',
    blocks: [{ type: 'topology', groups: [
      { id: 'r1', title: '同じ RID プールを使い続けた場合', icon: 'triangle-alert', nodes: [
        { id: 'a1', title: 'DC-A（戻した DC）', detail: '使った RID の記録が\n過去に戻る', icon: 'server' },
        { id: 'm1', title: '同じプールで続ける', detail: '同じ RID を\n再び割り当てる', icon: 'repeat' },
        { id: 'x1', title: 'SID が重複する', detail: '同じ RID を持つ\n別のオブジェクトができる', icon: 'circle-x', tone: 'ng' }] },
      { id: 'r2', title: '過去のプールを破棄した場合', icon: 'circle-check', nodes: [
        { id: 'a2', title: 'DC-A（戻した DC）', detail: '過去のプールを破棄する', icon: 'server' },
        { id: 'm2', title: 'RID マスター', detail: '新しいプールを渡す', icon: 'hash' },
        { id: 'x2', title: 'SID が重複しない', detail: '新しいプールの RID で\nオブジェクトを作る', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'a1', to: 'm1' }, { from: 'm1', to: 'x1', tone: 'ng' }, { from: 'a2', to: 'm2', label: '新しいプール' }, { from: 'm2', to: 'x2', tone: 'ok' }] }],
    footer: 'RID マスターに届かないと、その DC では新しいユーザー、グループ、コンピューターを作れない' },

  { id: '26-virtualized-domain-controllers-01', title: 'VM-Generation ID の比較と保護の開始', message: 'ホストの値と DIT の保存値が違えば復元かコピーとみなし、保護が働く。同じ値なら働かない',
    blocks: [{ type: 'topology', groups: [
      { id: 'hg', title: 'ホスト', icon: 'server', nodes: [{ id: 'host', title: 'ホスト', detail: '現在の値を公開\n操作で値を変える', icon: 'server' }] },
      { id: 'guest', title: '仮想 DC（ゲスト）', icon: 'monitor', nodes: [
        { id: 'drv', title: 'ドライバー', detail: 'vmgencounter.sys\nが値を読む', icon: 'cpu' },
        { id: 'cmp', title: 'AD DS が値を比べる', icon: 'scale' },
        { id: 'dit', title: 'DIT の保存値', detail: 'msDS-GenerationId\n戻すと取った時点の値', icon: 'database' }] },
      { id: 'rg', title: '保護の結果と回復元', icon: 'git-fork', nodes: [
        { id: 'peer', title: '正常なパートナー', detail: 'NTDS と SYSVOL の回復元', icon: 'server' },
        { id: 'prot', title: '保護が働く', detail: 'invocation ID を変更\nRID プールを破棄', icon: 'shield-check', tone: 'ok' },
        { id: 'same', title: '保護は働かない', detail: '復元を検出できない', icon: 'shield-off', tone: 'ng' }] }
    ], links: [{ from: 'host', to: 'drv' }, { from: 'drv', to: 'cmp' }, { from: 'dit', to: 'cmp' }, { from: 'cmp', to: 'prot', label: '違う', tone: 'ok' }, { from: 'cmp', to: 'same', label: '同じ', tone: 'ng' }, { from: 'peer', to: 'prot', label: '差分を取り込む', tone: 'ok' }] }] },

  { id: '26-virtualized-domain-controllers-05', title: '値が変わる操作と変わらない操作', message: '値が変わるかどうかは、操作で VM の定義が新しくなるかどうかで決まる',
    blocks: [{ type: 'bands', rows: [
      { title: '値が変わる（保護が働く）', note: '', items: [{ name: 'スナップショットの適用', detail: '対応する基盤が値を変える', icon: 'history' }, { name: 'コピーから新しい VM', detail: '作る操作で値が変わる', icon: 'copy' }, { name: '非対応の基盤から移す', detail: '対応する基盤へ移すと\n保護が働く', icon: 'move-right' }] },
      { title: '通常運用では値が変わらない', note: '', items: [{ name: 'OS の再起動', detail: '', icon: 'power' }, { name: '通常の\nライブマイグレーション', detail: '', icon: 'move-right' }, { name: '対応ホスト間の移動', detail: 'VM の定義が変わらない場合', icon: 'server' }] },
      { title: '値が変わらない', note: '', items: [{ name: '対応する基盤どうし', detail: '移行しても値は同じ', icon: 'repeat' }, { name: '対応から非対応へ移す', detail: '値が提供されなくなる', icon: 'ban' }, { name: 'VHD/VHDX の上書き', detail: '古いコピーで置き換える', icon: 'hard-drive' }, { name: 'バックアップソフト', detail: '任意に戻すと値は同じ', icon: 'archive-restore' }] }] }],
    footer: '値が変わるかどうかは、操作で VM の定義が新しくなるかどうかで決まる' },

  { id: '26-virtualized-domain-controllers-07', title: '安全復元の処理の順序', message: '手順1〜4は復元した DC の中で完結し、手順5・6でほかの DC から取り込み、手順7を管理者が確かめる',
    blocks: [{ type: 'topology', groups: [
      { id: 'in', title: '復元した DC の中で完結する処理\n（手順1〜4）', icon: 'server', nodes: [
        { id: 's1', title: '1 値を比べる', detail: 'ホストの値と DIT の値\n違えば復元かコピー', icon: 'scale' },
        { id: 's2', title: '2 invocation ID', detail: '新しい値に変える\n過去の世代と区別する', icon: 'tag' },
        { id: 's3', title: '3 RID プールの破棄', detail: 'SID が重複しないよう\n過去のプールを捨てる', icon: 'hash' },
        { id: 's4', title: '4 新しい値を保存', detail: '以後の比較の\n基準にする', icon: 'save' }] },
      { id: 'peer', title: 'ほかの DC から取り込む処理\n（手順5・6）', icon: 'refresh-cw', nodes: [
        { id: 's5', title: '5 NTDS の差分を取り込む', detail: 'Non-Authoritative Restore\nと同じく正常な DC から', icon: 'database' },
        { id: 's6', title: '6 SYSVOL を同期し直す', detail: 'DFSR のデータベースを削除し\nパートナーから取り込む', icon: 'folder-sync' }] },
      { id: 'adm', title: '管理者の確認\n（手順7）', icon: 'user-check', nodes: [{ id: 's7', title: '7 DC の動作を確かめる', detail: 'DNS・Netlogon・KDC・複製\nSYSVOL の共有・新規作成', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 's1', to: 's2' }, { from: 's2', to: 's3' }, { from: 's3', to: 's4' }, { from: 's4', to: 's5' }, { from: 's5', to: 's6' }, { from: 's6', to: 's7' }] }] },

  { id: '26-virtualized-domain-controllers-15', title: '復元後のイベントと処理の手順の対応', message: '安全復元の手順ごとに、記録されるイベントが対応する。RID プールの破棄はイベント 16654で確かめる',
    blocks: [{ type: 'topology', groups: [
      { id: 'st', title: '処理の手順', icon: 'list-ordered', nodes: [
        { id: 's0', title: '1 値を比べる', detail: '復元かコピーとして扱う', icon: 'scale' },
        { id: 's1', title: '2 invocation ID の変更', detail: '過去の世代と区別する', icon: 'tag' },
        { id: 's2', title: '3 RID プールの破棄', detail: '新しい SID の重複を防ぐ', icon: 'hash' },
        { id: 's3', title: '4 新しい値を保存', detail: '以後の比較の基準にする', icon: 'save' },
        { id: 's4', title: '6 SYSVOL の同期', detail: 'DFSR のデータベースを削除する', icon: 'folder-sync' }] },
      { id: 'ev', title: '記録されるイベント', icon: 'file-text', nodes: [
        { id: 'v0', title: '2170（Directory Service）', detail: 'Generation ID の変化を検出', icon: 'file-text' },
        { id: 'v1', title: '1109（Directory Service）', detail: 'invocation ID の変更とそのときの USN', icon: 'file-text' },
        { id: 'v2', title: '16654（System）', detail: 'RID プールを無効にした', icon: 'file-text', tone: 'ok' },
        { id: 'v3', title: '2179（Directory Service）', detail: 'msDS-GenerationId を新しい値に設定', icon: 'file-text' },
        { id: 'v4', title: '2208・4614・4604', detail: 'SYSVOL の初期化、初期同期の待機、同期の完了', icon: 'file-text' }] }
    ], links: [{ from: 's0', to: 'v0' }, { from: 's1', to: 'v1' }, { from: 's2', to: 'v2' }, { from: 's3', to: 'v3' }, { from: 's4', to: 'v4' }] }] },

  { id: '26-virtualized-domain-controllers-16', title: '安全復元が働く場面と条件', message: '起動時と更新の確定前に値を確かめる。働くには OS の対応、ホストの値の提供、正常なパートナーが要る',
    blocks: [{ type: 'grid', groups: [
      { title: 'DC が値を確かめる場面', cols: 3, rowHeight: 120, items: [
        { name: '電源を切って適用', detail: '適用したあと DC を起動すると\n起動時に値を比べる', icon: 'power' },
        { name: '稼働中に適用', detail: '更新を確定する前にも\n値を比べる', icon: 'play' },
        { name: 'サスペンドの状態で取った場合', detail: '新しい RID プールの要求には\nNTDS サービスの再起動が要る', icon: 'pause' }] },
      { title: '働くための条件', tone: 'ok', cols: 3, rowHeight: 110, items: [
        { name: 'ゲストの OS', detail: 'VM-Generation ID に対応している', icon: 'monitor' },
        { name: 'ハイパーバイザー', detail: '値を正しく提供する', icon: 'server' },
        { name: '正常なパートナー', detail: '書き込み可能な DC に接続できる', icon: 'network' }] }] }],
    footer: 'AD DS に組み込まれた仕組みで、役割や機能を追加せず、取り除いたり無効にしたりもできない' },

  { id: '26-virtualized-domain-controllers-08', title: 'NTDS と SYSVOL で異なる回復の工程', message: 'NTDS は invocation ID の変更と差分の取り込み、SYSVOL は DFSR の削除と同期で取り直す',
    blocks: [{ type: 'topology', groups: [
      { id: 'na', title: 'ディレクトリ（NTDS）', icon: 'database', nodes: [
        { id: 'na1', title: '戻る内容', detail: 'NTDS.DIT の内容と\nUSN が過去に戻る', icon: 'history' },
        { id: 'na2', title: '安全復元の処理', detail: 'invocation ID を変える\nパートナーから\n差分を取り込む', icon: 'shield-check' },
        { id: 'al1', title: '全 DC を同時に戻すと：\n複製は動く', detail: '通常どおり複製する\nドメインが正常とは限らない', icon: 'refresh-cw', tone: 'warn' }] },
      { id: 'sv', title: 'SYSVOL（DFSR）', icon: 'folder-sync', nodes: [
        { id: 'sv1', title: '戻る内容', detail: 'DFSR のデータベースも\n過去の状態に戻る', icon: 'history' },
        { id: 'sv2', title: '安全復元の処理', detail: 'DFSR のデータベースを削除し\n権限のない同期で取り直す', icon: 'shield-check' },
        { id: 'al2', title: '全 DC を同時に戻すと：\n複製が止まる', detail: 'どの DC も権限のない同期で\n互いを待つ\n1台を基準に指定する', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'na1', to: 'na2' }, { from: 'na2', to: 'al1', dash: true }, { from: 'sv1', to: 'sv2' }, { from: 'sv2', to: 'al2', dash: true }] }] },

  { id: '26-virtualized-domain-controllers-09', title: 'VM-Generation ID の保護が及ばない場面', message: '値が変わらない操作、保護が働いても足りない場面、スナップショットの範囲外の障害や攻撃は守れない',
    blocks: [{ type: 'grid', groups: [
      { title: '値が変わらず、保護が働かない', tone: 'weak', cols: 4, rowHeight: 100, items: [
        { name: 'VHD/VHDX の上書き', detail: '古いコピーで置き換える', icon: 'hard-drive' }, { name: 'バックアップソフト', detail: 'ディスク全体などを\n任意に戻す', icon: 'archive-restore' }, { name: 'NTDS.DIT の置き換え', detail: 'OS や SYSVOL と食い違う', icon: 'database' }, { name: '値を提供しない基盤', detail: '世代の変化を検出できない', icon: 'ban' }] },
      { title: '保護が働いても足りない', tone: 'weak', cols: 3, rowHeight: 100, items: [
        { name: '未複製の更新', detail: '戻す元がなく失われる', icon: 'file-x' }, { name: '全 DC を同時に戻す', detail: '取り込む元の\n正常な DC がない', icon: 'layers' }, { name: '設定なしのコピー', detail: '同じ名前と ID の\nDC が二台になる', icon: 'copy' }] },
      { title: 'スナップショットの範囲の外', tone: 'weak', cols: 3, rowHeight: 100, items: [
        { name: '同時に壊れる障害', detail: '同じ障害の範囲にあれば\n一緒に失われる', icon: 'zap' }, { name: 'ランサムウェアなど', detail: '侵害された状態や\n盗まれた秘密が残る', icon: 'bug' }, { name: '古いスナップショット', detail: '残留オブジェクトの\n問題は解消しない', icon: 'history' }] }] }] },

  { id: '26-virtualized-domain-controllers-10', title: 'クローン作成に必要な前提', message: '環境の条件とクローン元の DC に必要なものがそろわないと、DC は DSRM で起動する',
    blocks: [{ type: 'topology', groups: [
      { id: 'env', title: '環境の条件', icon: 'settings', nodes: [
        { id: 'l1', title: 'ハイパーバイザー', detail: 'VM-Generation ID に対応している', icon: 'server' },
        { id: 'l2', title: 'PDC エミュレーター', detail: 'Windows Server 2012以降\nオンラインで直接届く', icon: 'crown' },
        { id: 'l3', title: '複製の状態', detail: '複製が正常に動いている', icon: 'refresh-cw' }] },
      { id: 'src', title: 'クローン元の DC に必要なもの', icon: 'copy', nodes: [
        { id: 'r1', title: 'ゲストの OS', detail: 'クローンに対応している', icon: 'monitor' },
        { id: 'r2', title: 'クローンの権限', detail: 'DS-Clone-Domain-Controller\nの権利を持つ', icon: 'key-round' },
        { id: 'r3', title: '許可リスト', detail: 'クローンと両立しない\nアプリケーションがない', icon: 'list-checks' },
        { id: 'r4', title: 'DCCloneConfig.xml', detail: '名前・サイト・IP アドレスなどを書く', icon: 'file-text' }] }
    ], links: [{ from: 'l1', to: 'r1', label: '値を公開' }, { from: 'l2', to: 'r2', label: '権限を確かめる' }] }],
    footer: '条件が1つでも欠けると、クローン作成は完了せず、DC は DSRM で起動する', footerStrong: true },

  { id: '26-virtualized-domain-controllers-20', title: 'クローンの権限の連鎖', message: 'DC をグループに加えると、ドメインのルートの制御アクセス権でクローンの作成が認可される',
    blocks: [{ type: 'topology', groups: [
      { id: 'dg', title: 'クローン元の DC', icon: 'server', nodes: [{ id: 'dc', title: 'クローン元の DC', detail: 'コンピューターアカウントを\nグループに加える', icon: 'server' }] },
      { id: 'nc', title: 'ドメイン NC', icon: 'network', nodes: [
        { id: 'grp', title: 'Cloneable Domain\nControllers', detail: '既定ではメンバーが空', icon: 'users' },
        { id: 'root', title: 'ドメインのルート', detail: '制御アクセス権\nDS-Clone-Domain-Controller', icon: 'key-round' }] },
      { id: 'pg', title: 'PDC エミュレーター', icon: 'crown', nodes: [{ id: 'pdc', title: 'PDC エミュレーター', detail: '作成の依頼を受けて\n権利を確かめる', icon: 'crown' }] }
    ], links: [{ from: 'dc', to: 'grp', label: 'メンバー' }, { from: 'grp', to: 'root', label: '権利を持つ' }, { from: 'pdc', to: 'root', label: '確かめる' }] }],
    footer: 'グループに DC を加えることは、その DC のクローンを作ってよいと認めること。\nDC に直接与える方法は、後の管理者が気付かず保守が難しく、安全性も上がらないため勧められない', footerStrong: true },

  { id: '26-virtualized-domain-controllers-18', title: '設定ファイルの探索順と許可リストの照合', message: 'DCCloneConfig.xml は3つの場所の順に探す。許可リストにないアプリがあると、クローン作成は失敗する',
    blocks: [{ type: 'topology', groups: [
      { id: 'cf', title: 'DCCloneConfig.xml を探す順序\n（最初に見つけたものを使う）', icon: 'search', nodes: [
        { id: 'k1', title: '1 DSA の作業ディレクトリ', icon: 'folder' },
        { id: 'k2', title: '2 NTDS フォルダー', detail: '%windir%の下', icon: 'folder' },
        { id: 'k3', title: '3 リムーバブルメディア', detail: 'ドライブのルート\n（ドライブ文字の順）', icon: 'hard-drive' }] },
      { id: 'lst', title: '許可リスト', icon: 'list-checks', nodes: [
        { id: 'df', title: 'DefaultDCCloneAllow\nList.xml', detail: 'Windows に含まれるもの', icon: 'file-check' },
        { id: 'cu', title: 'CustomDCCloneAllow\nList.xml', detail: '管理者が追加で認めるもの', icon: 'file-plus' }] },
      { id: 'al', title: 'インストール済みのアプリを\n許可リストと照合する', icon: 'scale', nodes: [
        { id: 'ck', title: '照合する', detail: 'インストール済みの\nサービスとプログラムが\n一覧にあるかを調べる', icon: 'scale' },
        { id: 'rs', title: 'どちらにもない', detail: 'クローン作成は失敗し\nDSRM で起動する', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'k1', to: 'k2', label: 'なければ' }, { from: 'k2', to: 'k3', label: 'なければ' }, { from: 'df', to: 'ck' }, { from: 'cu', to: 'ck' }, { from: 'ck', to: 'rs', tone: 'ng' }] }] },

  { id: '26-virtualized-domain-controllers-11', title: 'クローン元での準備の流れ', message: '除外アプリを調べ、PDC エミュレーターのグループに加えてもらい、設定ファイルを作ってからコピーする',
    blocks: [{ type: 'lanes', lanes: [{ id: 'ld', title: 'クローン元の DC', icon: 'server' }, { id: 'lh', title: 'ハイパーバイザー', icon: 'hard-drive' }, { id: 'lp', title: 'PDC エミュレーター', icon: 'crown' }],
      steps: [
        { id: 'd0', lane: 'ld', row: 0, title: '1 除外アプリを調べる', detail: '許可リストにない\nアプリの一覧' },
        { id: 'd1', lane: 'ld', row: 1, title: '2 クローンの権限を得る', detail: 'グループに加えてもらう' }, { id: 'p1', lane: 'lp', row: 1, title: 'グループの更新', detail: 'クローン元がメンバーになる' },
        { id: 'd2', lane: 'ld', row: 2, title: '3 設定ファイルを作る', detail: '許可リストを書き出してから作る' }, { id: 'p2', lane: 'lp', row: 2, title: '版の検査', detail: 'Windows Server 2012以降か' },
        { id: 'd3', lane: 'ld', row: 3, title: '4 正常に停止する', detail: '設定ファイルは残したまま' }, { id: 'h3', lane: 'lh', row: 3, title: '5 ディスクをコピー', detail: 'コピーからクローンを起動' }, { id: 'p3', lane: 'lp', row: 3, title: '6 グループから外す', detail: 'クローンを作り終えた後' }],
      links: [{ from: 'd0', to: 'd1' }, { from: 'd1', to: 'd2' }, { from: 'd2', to: 'd3' }, { from: 'd1', to: 'p1' }, { from: 'd2', to: 'p2' }, { from: 'd3', to: 'h3' }, { from: 'h3', to: 'p3' }] }] },

  { id: '26-virtualized-domain-controllers-02', title: 'クローンが別の DC になるまで', message: 'クローンは保護を働かせ、PDC エミュレーターに作成を依頼し、RID プールと差分を受け取る',
    blocks: [{ type: 'lanes', lanes: [{ id: 'lp', title: 'PDC エミュレーター', icon: 'crown' }, { id: 'lc', title: 'クローン（新しい VM）', icon: 'copy' }, { id: 'lo', title: 'ほかの DC：RID マスター', icon: 'hash' }, { id: 'lq', title: 'ほかの DC：正常なパートナー', icon: 'server' }],
      steps: [
        { id: 'c0', lane: 'lc', row: 0, title: '検出して保護する', detail: 'VM-Generation ID と\n設定ファイルを検出\nID を変更し\nRID プールを破棄' },
        { id: 'c1', lane: 'lc', row: 1, title: '作成を依頼する', detail: 'IDL_DRSAddCloneDC' }, { id: 'p1', lane: 'lp', row: 1, title: 'クローン権を検証', detail: 'DC のオブジェクトを作る' },
        { id: 'p2', lane: 'lp', row: 2, title: '検証に失敗', detail: 'DSRM のまま\n重複 DC を広告しない', tone: 'ng' },
        { id: 'c2', lane: 'lc', row: 2, title: '昇格を進める', detail: '新しい名前・サイトで\n昇格\nRID プールを取得' }, { id: 'o1', lane: 'lo', row: 2, title: 'RID マスター', detail: '新しい RID プールを\n渡す' },
        { id: 'c3', lane: 'lc', row: 3, title: '差分と SYSVOL を\n取得', detail: '差分を取り込み\nSYSVOL を同期して\n再起動', tone: 'ok' }, { id: 'o2', lane: 'lq', row: 3, title: '正常なパートナー', detail: '差分と SYSVOL を渡す' }],
      links: [{ from: 'c0', to: 'c1' }, { from: 'c1', to: 'p1', label: '認可要求', n: '1', dy: -14 }, { from: 'p1', to: 'c1', label: '作成と応答', n: '2', dy: 14 }, { from: 'p1', to: 'p2', label: '失敗', tone: 'ng' }, { from: 'c1', to: 'c2' }, { from: 'o1', to: 'c2', label: 'RID', n: '3' }, { from: 'c2', to: 'c3' }, { from: 'o2', to: 'c3', label: '差分', n: '4' }] }] },

  { id: '26-virtualized-domain-controllers-17', title: 'クローン作成に必要な通信', message: 'VM-Generation ID は仮想デバイスで伝わる値で、通信ではない。クローンから PDC エミュレーターへは RPC で届く',
    blocks: [{ type: 'topology', groups: [
      { id: 'hg', title: 'ハイパーバイザー', icon: 'server', nodes: [{ id: 'hv', title: 'ハイパーバイザー', detail: 'VM-Generation ID を公開', icon: 'server' }] },
      { id: 'cg', title: 'クローン', icon: 'copy', nodes: [{ id: 'cl', title: 'クローン', detail: '起動して作成を始める', icon: 'copy' }] },
      { id: 'pg', title: 'PDC エミュレーター', icon: 'crown', nodes: [{ id: 'pd', title: 'PDC エミュレーター', detail: 'IDL_DRSAddCloneDC（RPC）\nエンドポイントマッパー TCP 135\n動的ポート 49152〜65535', icon: 'crown' }] }
    ], links: [{ from: 'hv', to: 'cl', label: '通信ではない', dash: true }, { from: 'cl', to: 'pd', label: 'RPC' }] },
      { type: 'grid', groups: [{ title: 'そのほかに確かめる通信', cols: 5, rowHeight: 100, items: [
        { name: 'DNS', detail: 'PDC エミュレーターや\nDC を探す', icon: 'globe' }, { name: 'Kerberos', detail: '', icon: 'key-round' }, { name: 'SMB', detail: '', icon: 'folder-open' }, { name: 'DFSR', detail: 'SYSVOL を同期する', icon: 'folder-sync' }, { name: 'ADWS', detail: '管理に使う', icon: 'terminal' }] }] }] },

  { id: '26-virtualized-domain-controllers-13', title: 'DC を置くホストと共通の障害', message: '全 DC を同じ基盤に置くと1つの障害で全 DC が止まる。DC を別々のホストに分ける',
    blocks: [{ type: 'topology', groups: [
      { id: 'bd', title: '全 DC を同じ基盤に置く', icon: 'triangle-alert', nodes: [{ id: 'bd0', title: 'DC1', icon: 'server' }, { id: 'bd1', title: 'DC2', icon: 'server' }, { id: 'bd2', title: 'DC3', icon: 'server' }] },
      { id: 'sh', title: '共有するもの', icon: 'layers', nodes: [{ id: 'shared', title: '同じ基盤を共有', detail: 'ホスト・ストレージ・電源\nネットワーク・バックアップ管理', icon: 'layers' }] },
      { id: 'br', title: '結果', icon: 'circle-x', nodes: [{ id: 'badres', title: '1つが止まると\n全 DC が止まる', detail: '1台だけの DC と同じ単一障害点', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'bd0', to: 'shared', dash: true }, { from: 'bd1', to: 'shared', dash: true }, { from: 'bd2', to: 'shared', dash: true }, { from: 'shared', to: 'badres', tone: 'ng' }] },
      { type: 'topology', groups: [
        { id: 'gd', title: 'DC を別々のホストに分ける', icon: 'circle-check', nodes: [{ id: 'gd0', title: 'DC1', icon: 'server' }, { id: 'gd1', title: 'DC2', icon: 'server' }, { id: 'gd2', title: 'DC3', icon: 'server' }] },
        { id: 'hs', title: 'ホスト', icon: 'server', nodes: [{ id: 'h0', title: 'ホスト A', detail: '別のホスト', icon: 'server' }, { id: 'h1', title: 'ホスト B', detail: '別のホスト', icon: 'server' }, { id: 'h2', title: 'ホスト C', detail: '別のホスト', icon: 'server' }] },
        { id: 'gr', title: '結果', icon: 'circle-check', nodes: [{ id: 'goodres', title: '耐える障害の範囲を\n決めて配置する', detail: 'ホストの故障が全 DC に及ばない', icon: 'shield-check', tone: 'ok' }] }
      ], links: [{ from: 'gd0', to: 'h0', dash: true }, { from: 'gd1', to: 'h1', dash: true }, { from: 'gd2', to: 'h2', dash: true }, { from: 'h0', to: 'goodres', dash: true }, { from: 'h1', to: 'goodres', dash: true }, { from: 'h2', to: 'goodres', dash: true }] }] },

  { id: '26-virtualized-domain-controllers-19', title: 'AD の停止が回復を妨げる依存', message: 'ホストへのサインイン、バックアップの復号、VM のストレージが AD に頼ると最初の DC を回復できない',
    blocks: [{ type: 'topology', groups: [
      { id: 'ag', title: 'AD が止まる', icon: 'server-off', nodes: [{ id: 'ad', title: 'AD が止まる', detail: 'すべての DC が\n使えない', icon: 'server-off', tone: 'ng' }] },
      { id: 'dg', title: 'AD に頼る回復の手段', icon: 'link', nodes: [
        { id: 'd1', title: 'ホストへのサインイン', detail: 'AD の認証が必要だと\nホストに入れない', icon: 'log-in' },
        { id: 'd2', title: 'バックアップの復号', detail: 'AD の認証が必要だと\n復号できない', icon: 'lock' },
        { id: 'd3', title: '回復元 VM のストレージ', detail: 'AD と連携するサービスが\n止まると使えない', icon: 'hard-drive' }] },
      { id: 'rg', title: '結果', icon: 'circle-x', nodes: [{ id: 'rc', title: '最初の DC を\n回復できない', detail: '回復に必要なものが\nAD の停止で使えない', icon: 'circle-x', tone: 'ng' }] }
    ], links: [{ from: 'ad', to: 'd1' }, { from: 'ad', to: 'd2' }, { from: 'ad', to: 'd3' }, { from: 'd1', to: 'rc', tone: 'ng' }, { from: 'd2', to: 'rc', tone: 'ng' }, { from: 'd3', to: 'rc', tone: 'ng' }] },
      { type: 'grid', groups: [{ title: '備えておくもの', tone: 'ok', cols: 3, rowHeight: 90, items: [
        { name: '緊急用のアクセス手段', detail: 'AD が止まっていても使える', icon: 'key-round' }, { name: '別の認証', detail: 'AD に依存しない', icon: 'shield-check' }, { name: '媒体と鍵', detail: 'オフラインで使える', icon: 'usb' }] }] }] },

  { id: '26-virtualized-domain-controllers-03', title: 'invocation ID を変えない復元と変える復元', message: 'invocation ID を変えないと USN が再利用され、変えれば更新が別の世代として正しく伝わる',
    blocks: [{ type: 'topology', groups: [
      { id: 'r1', title: 'invocation ID を変えずに戻した場合', icon: 'triangle-alert', nodes: [
        { id: 'a1', title: 'DC-A（戻した DC）', detail: 'I1のまま\nUSN 101から再開', icon: 'server' },
        { id: 'b1', title: 'DC-B', detail: 'I1は200まで受信済み\nと記録している', icon: 'server' },
        { id: 'x1', title: '食い違いが残る', detail: 'USN 101を受信済みと\nみなすおそれがある', icon: 'circle-x', tone: 'ng' }] },
      { id: 'r2', title: 'invocation ID を変えた場合', icon: 'circle-check', nodes: [
        { id: 'a2', title: 'DC-A（戻した DC）', detail: 'I2に変更して\nUSN 101から再開', icon: 'server' },
        { id: 'b2', title: 'DC-B', detail: 'I2は1つも\n受け取っていない', icon: 'server' },
        { id: 'x2', title: '更新が正しく伝わる', detail: 'I2の更新をすべて要求する\nDC-A も差分を取り込む', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 'a1', to: 'b1', label: 'USN 101の更新' }, { from: 'b1', to: 'x1', tone: 'ng' }, { from: 'a2', to: 'b2', label: 'USN 101の更新' }, { from: 'b2', to: 'x2', tone: 'ok' }] }],
    footer: 'invocation ID の切り替えは USN 再利用による不整合を防ぐ仕組み。\nスナップショット後に未複製だった更新は戻らないため、システム状態バックアップは別に維持する' },

  { id: '26-virtualized-domain-controllers-06', title: '戻る更新と失われる更新', message: '複製済みの更新1は安全復元の後に DC-B から戻り、どの DC にも複製されていない更新2は失われる',
    blocks: [{ type: 'topology', groups: [
      { id: 's1', title: '戻す前の DC-A', icon: 'server', nodes: [{ id: 'u1', title: '更新1', detail: 'DC-B へ複製済み', icon: 'file-check' }, { id: 'u2', title: '更新2', detail: 'どの DC にも未複製', icon: 'file-x', tone: 'warn' }] },
      { id: 's2', title: 'DC-B', icon: 'server', nodes: [{ id: 'v1', title: '更新1', detail: '受け取り済み', icon: 'file-check' }] },
      { id: 's3', title: '安全復元の後の DC-A', icon: 'server', nodes: [{ id: 'w1', title: '更新1', detail: 'DC-B から戻る', icon: 'file-check', tone: 'ok' }, { id: 'w2', title: '更新2', detail: '失われる', icon: 'file-x', tone: 'ng' }] }
    ], links: [{ from: 'u1', to: 'v1', label: '複製' }, { from: 'v1', to: 'w1', label: '差分を取り込む', tone: 'ok' }, { from: 'u2', to: 'w2', label: '未複製のまま', dash: true, tone: 'ng' }] }],
    footer: '戻す前に、書き込み可能なパートナーの1台が変更をすべて受け取っているかを調べる。\nrepadmin /showrepl と /showchanges で、パートナーが未受信の変更を読む', footerStrong: true },

  { id: '26-virtualized-domain-controllers-12', title: '起動時に DC が選ぶ動作', message: '値が保存値と違うか、DCCloneConfig.xml があるかで、クローン作成・保護だけ・通常起動に分かれる',
    blocks: [{ type: 'topology', groups: [
      { id: 'q', title: '判断', icon: 'git-fork', nodes: [
        { id: 'q1', title: 'VM-Generation ID が\n保存値と違うか', icon: 'circle-help' },
        { id: 'q2', title: 'DCCloneConfig.xml が\nあるか', icon: 'circle-help' }] },
      { id: 'r', title: '起動時の動作', icon: 'power', nodes: [
        { id: 'nm', title: '通常どおり起動', detail: '設定ファイルがあれば\n日時を付けて改名する', icon: 'play', tone: 'ok' },
        { id: 'ok', title: 'クローン作成', detail: '条件がそろえば進む', icon: 'copy', tone: 'ok' },
        { id: 'pr', title: '保護だけが働く', detail: 'invocation ID を変更\nRID プールを破棄\nクローンは始まらない', icon: 'shield-check', tone: 'warn' }] },
      { id: 'f', title: '失敗したとき', icon: 'triangle-alert', nodes: [{ id: 'fl', title: 'DSRM で起動', detail: '元と同じ名前と ID の\nコピーを動かさない', icon: 'wrench', tone: 'ng' }] }
    ], links: [{ from: 'q1', to: 'nm', label: '同じ', tone: 'ok' }, { from: 'q1', to: 'q2', label: '違う' }, { from: 'q2', to: 'ok', label: 'ある', tone: 'ok' }, { from: 'q2', to: 'pr', label: 'ない' }, { from: 'ok', to: 'fl', label: '失敗', tone: 'ng' }] }],
    footer: '保護だけが働いた場合は、同じ名前と ID のままなので、ネットワークから外す。\nVM-Generation ID を提供しない基盤では、設定ファイルがあると、改名して DSRM で起動する' }
];
