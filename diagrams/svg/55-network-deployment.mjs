// 第55章 ネットワーク展開の図（svgfig の型による定義）。中身は diagrams/src/55-network-deployment.mjs と同じ。
export const figures = [
  { id: '55-network-deployment-04', title: '旧 RIS から現在へ受け継ぐ段階', message: '旧 RIS の起動と導入の選択肢という 2段階は、現在の PXE と WinPE に残る',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'old', title: '旧 RIS（歴史的背景）', icon: 'archive', nodes: [
        { id: 'o1', title: 'PXE 起動', detail: 'DHCPで起動サーバーを探し\nTFTPで起動コードを取得' },
        { id: 'o2', title: 'OSChooser', detail: 'BINLが認証と設定の\n確認に関わり\nOSChooserが選択肢を示し\nGPOが選択肢を絞る' },
        { id: 'o3', title: '引き継がれないもの', detail: 'OSChooser・OSCML・SIF\nBINL・SISと、その画面\n現行の手順にはならない', tone: 'ng' }] },
      { id: 'mid', title: '受け継がれる段階', icon: 'arrow-right-left', nodes: [
        { id: 's1', title: '起動前に渡す', detail: 'ネットワーク情報と\n起動コード' },
        { id: 's2', title: '起動後に取得', detail: '展開方針と\nコンテンツ' }] },
      { id: 'now', title: '現在のネットワーク展開', icon: 'network', nodes: [
        { id: 'n1', title: 'PXE 応答', detail: 'UEFI／BIOSがDHCPと\nPXE応答でIP情報と\n起動プログラムを受け取る' },
        { id: 'n2', title: 'WinPE', detail: 'ブートイメージから起動し\n対象端末を識別して\n展開方針とコンテンツを取得' },
        { id: 'n3', title: '現在の担い手', detail: 'WDS（3.2節）\nConfiguration Manager OSD\n（2.3節）' }] }
    ], links: [{ from: 'o1', to: 's1', dash: true }, { from: 's1', to: 'n1', dash: true }, { from: 'o2', to: 's2', dash: true }, { from: 's2', to: 'n2', dash: true }] }] },

  { id: '55-network-deployment-01', title: 'ネットワークブートと OS 展開', message: 'PXE 応答で起動コードを受け取り、WinPE の起動後に展開方針と OS イメージを取得する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'base', title: 'ネットワーク起動の基盤', icon: 'network' }, { id: 'dev', title: '展開対象の端末', icon: 'monitor' }, { id: 'src', title: '展開の配布元', icon: 'server' }],
      steps: [
        { id: 'b0', lane: 'base', row: 0, title: 'DHCP・PXE 応答', detail: 'IP情報と\n起動コードを返す' },
        { id: 'd0', lane: 'dev', row: 0, title: 'UEFI／BIOS', detail: 'ネットワーク起動を\n要求する' },
        { id: 'b1', lane: 'base', row: 1, title: 'ブートイメージ', detail: 'WinPEの起動環境を\n渡す' },
        { id: 'd1', lane: 'dev', row: 1, title: 'WinPE', detail: 'ネットワークと\nディスクを認識する' },
        { id: 's1', lane: 'src', row: 1, title: '展開方針', detail: '対象端末に許可された\nタスクを渡す' },
        { id: 'd2', lane: 'dev', row: 2, title: 'OS イメージの適用', detail: '対象を検証し\n初期構成を進める' },
        { id: 's2', lane: 'src', row: 2, title: 'コンテンツ', detail: 'OSイメージなどを渡す' }],
      links: [{ from: 'd0', to: 'b0', label: 'ブート要求', n: 1, dy: -14 }, { from: 'b0', to: 'd0', label: 'IPと起動コード', n: 2, dy: 14 },
        { from: 'b1', to: 'd1', label: 'ブートイメージ', n: 3 }, { from: 'd1', to: 's1', label: '対象を識別', n: 4, dy: -14 }, { from: 's1', to: 'd1', label: '展開方針', n: 5, dy: 14 },
        { from: 's2', to: 'd2', label: 'OSイメージ', n: 6 }, { from: 'd0', to: 'd1' }, { from: 'd1', to: 'd2' }] }],
    footer: 'PXE が成功しても、OS イメージを正しく選んで展開できたとは限らない', footerStrong: true },

  { id: '55-network-deployment-06', title: 'ブートイメージとインストールイメージの違い', message: 'boot.wim は起動環境、install.wim は導入する OS の内容を持ち、管理の単位も別',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'bg', title: 'ブートイメージ（boot.wim）', icon: 'power', nodes: [
        { id: 'b1', title: '役割', detail: 'WinPEやセットアップ用の起動環境\n端末がメモリー上で起動する' },
        { id: 'b2', title: 'WDS での置き場所', detail: 'アーキテクチャごとに分かれる\nx86・x64・arm64・arm' },
        { id: 'b3', title: 'ドライバー', detail: 'NICやストレージのドライバーが古いと\nディスクやネットワークが見えない' }] },
      { id: 'ig', title: 'インストールイメージ（install.wim）', icon: 'hard-drive', nodes: [
        { id: 'i1', title: '役割', detail: '導入するOSの内容を持つ\n展開環境が端末のディスクへ適用する' },
        { id: 'i2', title: 'WDS での置き場所', detail: 'イメージ グループに入る\nFiltersとUser Permissionsのタブがある' },
        { id: 'i3', title: 'バージョン', detail: 'ブートイメージとは別に決まる\nOS、ADK、WinPE、展開製品の\n対応する組み合わせを確かめる' }] }
    ], links: [{ from: 'b1', to: 'i1', label: '起動後に適用' }] }] },

  { id: '55-network-deployment-09', title: 'WDS を使う PXE と WDS を使わない PXE', message: 'WDS を使わない PXE 応答はユニキャストだけで、台数に比例して送信負荷が増える',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'wl', title: 'WDS を使う PXE', icon: 'server', nodes: [
        { id: 'w1', title: 'PXE 応答', detail: 'WDSがブートイメージとNBPを提供する\n配布ポイントがWDSに依存する' },
        { id: 'w2', title: 'マルチキャスト', detail: 'WDSに依存する配布方式\n次期Serverでは別の方法へ移す' },
        { id: 'w3', title: '次期 Windows Server', detail: 'WDSロール、PXE、マルチキャストを\n非推奨にする予定（2026-09-21の通知）', tone: 'warn' }] },
      { id: 'rr', title: 'WDS を使わない PXE（PXE responder）', icon: 'radio', nodes: [
        { id: 'p1', title: 'PXE 応答', detail: '配布ポイントがPXE要求に\n直接応答する' },
        { id: 'p2', title: 'ユニキャスト', detail: '端末ごとに送る\nWDS依存のマルチキャストは引き継がない' },
        { id: 'p3', title: '増える負荷', detail: '端末数に比例して配布ポイントと\nネットワークの送信負荷が増える\nイメージサイズや同時台数を評価する', tone: 'warn' }] }
    ], links: [{ from: 'w1', to: 'p1', label: '置き換え' }, { from: 'w2', to: 'p2', label: '変更' }] }] },

  { id: '55-network-deployment-10', title: 'MDT 退役後の移行先は工程ごとに選ぶ', message: 'MDT の移行先は Configuration Manager OSD と Autopilot。サーバーは別に設計する',
    blocks: [{ type: 'topology', gap: 230, groups: [
      { id: 'gm', title: '退役した道具', icon: 'archive', nodes: [
        { id: 'mdt', title: 'MDT（Microsoft\nDeployment Toolkit）', detail: '2026-01-06に即時退役\n更新、修正、サポート、将来の\nWindows互換更新を提供しない', tone: 'ng' }] },
      { id: 'gt', title: '移行先', icon: 'arrow-right', nodes: [
        { id: 'osd', title: 'Configuration\nManager OSD', detail: '空のディスクへ\nOSイメージを展開する' },
        { id: 'ap', title: 'Windows Autopilot', detail: 'OSを持つクライアントの\nセットアップと管理登録' },
        { id: 'srv', title: 'サーバーの\nベアメタル展開', detail: 'Autopilotでは\n置き換えられない\n別に設計する' }] }
    ], links: [{ from: 'mdt', to: 'osd', label: '展開の移行先' }, { from: 'mdt', to: 'ap', label: 'クライアントの移行先' }, { from: 'mdt', to: 'srv', label: '別に設計' }] }],
    footer: 'HTTP(S) Boot：ファームウェアの別の機能であり、Configuration Manager の PXE ベースの OS 展開の\n置き換えとしては示されていない' },

  { id: '55-network-deployment-11', title: 'PXE 起動で端末が交わす通信', message: 'DHCP で IP を得た後、proxyDHCP で起動プログラムの名前を受け取り、TFTP で取得する',
    blocks: [{ type: 'lanes', lanes: [{ id: 'dhcp', title: 'DHCP サーバー', icon: 'server' }, { id: 'cl', title: 'PXE クライアント', icon: 'monitor' }, { id: 'wds', title: 'WDS サーバー', icon: 'server' }],
      steps: [
        { id: 'h0', lane: 'dhcp', row: 0, title: 'IP アドレスを渡す', detail: 'OfferとACKで\nIPを割り当てる' },
        { id: 'c0', lane: 'cl', row: 0, title: 'DHCP Discover', detail: 'PXEクライアントで\nあることを知らせる' },
        { id: 'c1', lane: 'cl', row: 1, title: 'proxyDHCP 要求', detail: 'IPを得た後に\n起動プログラムを尋ねる' },
        { id: 'w1', lane: 'wds', row: 1, title: 'proxyDHCP 応答', detail: '起動プログラムの名前を\n返す（UDP 4011）' },
        { id: 'c2', lane: 'cl', row: 2, title: 'TFTP で取得', detail: '起動プログラムを\n受け取る' },
        { id: 'w2', lane: 'wds', row: 2, title: 'TFTP で配る', detail: '起動プログラムを\n送る（UDP 69）' }],
      links: [{ from: 'c0', to: 'h0', label: 'Discover', n: 1, dy: -14 }, { from: 'h0', to: 'c0', label: 'Offer・ACK', n: 2, dy: 14 },
        { from: 'c1', to: 'w1', label: 'Request', n: 3, dy: -14 }, { from: 'w1', to: 'c1', label: 'ACK', n: 4, dy: 14 },
        { from: 'c2', to: 'w2', label: 'Read Request', n: 5, dy: -14 }, { from: 'w2', to: 'c2', label: 'Data', n: 6, dy: 14 },
        { from: 'c0', to: 'c1' }, { from: 'c1', to: 'c2' }] }] },

  { id: '55-network-deployment-05', title: '旧 RIS で AD DS・SYSVOL・RIS サーバーが持つもの', message: '端末が起動コードを取り、BINL は DC で認証し、OSChooser は SYSVOL の GPO で絞る',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'cd', title: '端末と DHCP サーバー', icon: 'monitor', nodes: [
        { id: 'cl', title: '端末', detail: 'OSを持たない\nPXEファームウェア' },
        { id: 'dhcp', title: 'DHCP サーバー', detail: 'IPアドレスと\n起動サーバーを返す' }] },
      { id: 'ris', title: 'RIS サーバー', icon: 'server', nodes: [
        { id: 'boot', title: '起動コード', detail: 'TFTPで端末へ配る' },
        { id: 'binl', title: 'BINL', detail: '端末の要求を受け\n認証と設定の確認に関わる' },
        { id: 'osc', title: 'OSChooser', detail: '利用者へ導入の\n選択肢を示す' },
        { id: 'files', title: 'インストールファイル', detail: '画面とセットアップに\n必要なファイル' }] },
      { id: 'dc', title: 'DC', icon: 'database', nodes: [
        { id: 'ad', title: 'AD DS', detail: '認証主体\nコンピューター\nオブジェクト\n利用者の対象GPO' },
        { id: 'sysvol', title: 'SYSVOL', detail: 'RISの選択フィルターを\n含むGPOファイル' }] }
    ], links: [{ from: 'cl', to: 'dhcp', label: 'DHCPで探す', n: 1 }, { from: 'cl', to: 'boot', label: 'TFTP', n: 2 }, { from: 'binl', to: 'ad', label: '認証', n: 3 }, { from: 'osc', to: 'sysvol', label: 'GPOを読む', n: 4 }] }] },

  { id: '55-network-deployment-03', title: '旧 RIS の選択画面・ポリシー・セットアップ', message: 'OSChooser が画面と GPO の許可を見比べ、選ばれた項目の SIF で導入が進む',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'gdc', title: 'DC の SYSVOL', icon: 'folder', nodes: [
        { id: 'ini', title: 'oscfilter.ini', detail: 'Choice画面の選択肢ごとに\n許可を記録する\n有効＝許可、無効＝不許可\n未構成＝値を外す' }] },
      { id: 'gm', title: '選択と導入', icon: 'list-checks', nodes: [
        { id: 'chooser', title: 'OSChooser', detail: '画面の内容とGPOの許可を\n見比べて\n利用者に選択肢を示す' },
        { id: 'setup', title: '旧セットアップ', detail: '選ばれた項目のSIFの\n情報で導入を進める' }] },
      { id: 'gris', title: 'RIS サーバー', icon: 'server', nodes: [
        { id: 'oscf', title: '画面ファイル（.osc）', detail: 'OSChooserが画面として読む\nWelcome・Choice・\nOSChoiceなど\nOSCMLでメニューなどを記述する' },
        { id: 'sif', title: 'SIF（.sif）', detail: '導入条件を持つ\nセットアップの情報\n旧Winnt.sifはハードウェアや\nセットアップ条件に関わった' }] }
    ], links: [{ from: 'ini', to: 'chooser', label: 'GPOを参照', dash: true }, { from: 'oscf', to: 'chooser', label: '画面を読む', dash: true }, { from: 'chooser', to: 'setup', label: '選んだ項目' }, { from: 'sif', to: 'setup', label: 'SIFを使う', dash: true }] }],
    footer: '現在のネットワーク起動・展開とは別の構成：旧 GPO やファイルを見つけたときに、何に使われていたかを読む手掛かりになる', footerStrong: true },

  { id: '55-network-deployment-08', title: 'hands-free 展開の応答ファイルが漏れる経路', message: 'Unattend.xml が認証されない RPC 経路で届き、同じネットワークの攻撃者が傍受できる',
    blocks: [{ type: 'topology',         gap: 240, groups: [
      { id: 'gw', title: 'WDS サーバー側', icon: 'server', nodes: [
        { id: 'fix', title: '2026-04-14\n以降の更新', detail: 'hands-freeは\n既定で無効\nサポート対象外', tone: 'ok' },
        { id: 'wds', title: 'WDS サーバー', detail: 'RemoteInstall上の\nUnattend.xml' }] },
      { id: 'gr', title: '通信経路', icon: 'route', nodes: [
        { id: 'route', title: '認証されない RPC 経路', detail: '応答ファイルを\n取得する通信', tone: 'warn' }] },
      { id: 'gc', title: '端末と攻撃者', icon: 'users', nodes: [
        { id: 'cl', title: '展開中の端末', detail: 'ネイティブWDSの\nhands-free展開' },
        { id: 'atk', title: '同じネットワークの\n攻撃者', tone: 'ng' },
        { id: 'leak', title: '公開されるもの', detail: '資格情報\n機密設定\n窃取やコード実行の\nリスクになる', tone: 'ng' }] }
    ], links: [{ from: 'wds', to: 'route', label: '応答ファイル', n: 1 }, { from: 'route', to: 'cl', label: '取得', n: 2 }, { from: 'atk', to: 'route', label: '傍受', n: 3 }, { from: 'atk', to: 'leak', label: '入手', n: 4 }, { from: 'fix', to: 'wds', label: '無効化', dash: true }] }] },

  { id: '55-network-deployment-02', title: '2026年の異なる変更', message: 'MDT の退役、hands-free の無効化、WDS の非推奨化は、日付も対象も別の出来事',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'gd', title: '2026年', icon: 'calendar', nodes: [
        { id: 'd1', title: '2026-01-06', detail: 'MDTを退役' }, { id: 'd2', title: '2026-01-13', detail: 'KB5074952を公開' },
        { id: 'd3', title: '2026-04-14', detail: '以降の更新を導入' }, { id: 'd4', title: '2026-09-21', detail: 'KB5129631で通知' }] },
      { id: 'ga', title: '出来事', icon: 'flag', nodes: [
        { id: 'a1', title: 'MDT', detail: '即時退役\n更新・修正・サポートを提供しない', icon: 'archive' },
        { id: 'a2', title: 'フェーズ1', detail: 'hands-freeの危険を記録するイベントと\n安全な動作を選ぶ仕組み', icon: 'file-search' },
        { id: 'a3', title: 'フェーズ2', detail: 'ネイティブWDSのhands-freeが既定で無効\nサポート対象外', icon: 'shield-check' },
        { id: 'a4', title: 'WDS ロールと PXE', detail: '次期Serverでの非推奨化を予定', icon: 'triangle-alert' }] }
    ], links: [{ from: 'd1', to: 'd2' }, { from: 'd2', to: 'd3' }, { from: 'd3', to: 'd4' }, { from: 'd1', to: 'a1', dash: true }, { from: 'd2', to: 'a2', dash: true }, { from: 'd3', to: 'a3', dash: true }, { from: 'd4', to: 'a4', dash: true }] }],
    footer: 'Windows Server 2025 以前：WDS ロールは現在も利用できる。Windows Server 2025 から即時に削除されるわけではない\nメディアの boot.wim など、個別のワークフローの制約は別である' },

  { id: '55-network-deployment-12', title: 'ネットワーク展開の障害を段階で切り分ける', message: '障害はブート要求から OS 導入後までの段階に分けて調べる',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'gs', weight: 0.7, title: '止まる位置と症状', icon: 'octagon-alert', nodes: [
        { id: 's0', title: '① ブート要求', detail: '応答がない' }, { id: 's1', title: '② 起動コードの転送', detail: 'WinPEの転送で止まる' },
        { id: 's2', title: '③ WinPE の起動', detail: 'ディスクやNICが見えない' }, { id: 's3', title: '④ 展開メニュー', detail: 'タスクシーケンスが出ない' },
        { id: 's4', title: '⑤ イメージの適用', detail: '適用後に起動しない' }, { id: 's5', title: '⑥ OS 導入後', detail: 'OSは起動する' }] },
      { id: 'gc', weight: 1.3, title: 'その段階で調べるもの', icon: 'search', nodes: [
        { id: 'c0', title: '物理ネットワーク、起動方式、DHCP、IP helper、\nPXE responder、除外リスト、対象識別' },
        { id: 'c1', title: 'TFTP のブロックサイズとウィンドウサイズ、ファイアウォール、\nパケット損失、NIC ファームウェア、ブートイメージのバージョン' },
        { id: 'c2', title: 'WinPE に入れた NIC とストレージのドライバー、アーキテクチャ\n（OS イメージ内のドライバーとは別）' },
        { id: 'c3', title: '端末の識別、対象コレクション、管理ポイント、\n配布設定、サイト、ブートイメージの対応' },
        { id: 'c4', title: 'UEFI／BIOS と GPT／MBR、ブート構成、ストレージドライバー、\n選択したディスク、イメージとハードウェアの適合' },
        { id: 'c5', title: '管理登録、ドメイン参加、アプリケーション、更新、業務準備' }] }
    ], links: [{ from: 's0', to: 'c0', dash: true }, { from: 's1', to: 'c1', dash: true }, { from: 's2', to: 'c2', dash: true }, { from: 's3', to: 'c3', dash: true }, { from: 's4', to: 'c4', dash: true }, { from: 's5', to: 'c5', dash: true }] }] }
];
