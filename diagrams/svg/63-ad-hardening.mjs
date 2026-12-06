// 第63章 AD のハーデニングの図（svgfig の型による定義）。図案は work/hardening-2026-12/draft/hardening-draft-v3.md の【図74-N（図案）】。
const BP = 'https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/best-practices-for-securing-active-directory';
const SCT = 'https://learn.microsoft.com/en-us/windows/security/operating-system-security/device-management/windows-security-configuration-framework/windows-security-baselines';
const OSC = 'https://learn.microsoft.com/en-us/windows-server/security/osconfig/osconfig-overview';
const SOURCES = { '63-ad-hardening-08': [SCT, OSC], '63-ad-hardening-09': [SCT, OSC], '63-ad-hardening-11': [SCT] };
const defs = [
  { id: '63-ad-hardening-01', title: 'ハーデニングの6つの層', message: '攻撃の流れの段を断つ設定は6つの層に分かれ、層ごとに設定する場所が違う',
    blocks: [{ type: 'bands', rows: [
      { title: '特権', note: 'グループ、組み込みの Administrator、\n管理用のアカウント', items: [
        { name: 'ディレクトリのオブジェクト', detail: 'グループのメンバーとアカウント', icon: 'folder-tree' },
        { name: 'GPO', detail: 'ログオンを拒否する権利を配る', icon: 'file-cog' }] },
      { title: 'ディレクトリの構成', note: 'MachineAccountQuota、委任、アカウント フラグ、\nACL', items: [
        { name: 'ディレクトリのオブジェクト', detail: 'オブジェクトと属性', icon: 'folder-tree' },
        { name: 'ACL', detail: 'ドメインのルート、AdminSDHolder、\n機密グループ', icon: 'lock-keyhole' }] },
      { title: '認証プロトコル', note: 'LDAP、NTLM、Kerberos、SMB', items: [
        { name: 'GPO', detail: 'DC の OS の設定として配る', icon: 'file-cog' },
        { name: 'ベースライン', detail: 'セキュリティ ベースラインで配る', icon: 'shield-check' }] },
      { title: 'DC 自体', note: 'Server Core、リモート接続の接続元、\n更新、サービス', items: [
        { name: 'GPO', detail: 'DC の OS の設定として配る', icon: 'file-cog' },
        { name: 'サービスの構成', detail: '更新、サービス、接続元の制限', icon: 'server-cog' }] },
      { title: 'DC 以外のコントロール プレーンと信頼', note: 'AD CS、同期基盤、バックアップ、\n信頼', items: [
        { name: 'サービスの構成', detail: 'AD CS、同期基盤などの各システム', icon: 'server-cog' },
        { name: 'ディレクトリのオブジェクト', detail: '外部信頼、フォレスト信頼の設定', icon: 'folder-tree' }] },
      { title: '監視と評価', note: '監査、態勢の評価\n（ほかの5つの層の状態を測り続ける）', items: [
        { name: 'GPO', detail: '監査の設定', icon: 'file-cog' },
        { name: 'サービスの構成', detail: '態勢の評価', icon: 'server-cog' }] }
    ] }],
    footer: 'ベースラインが扱うのは OS の設定だけなので、特権とディレクトリの構成は別に直す', footerStrong: true },

  { id: '63-ad-hardening-02', title: '導入の型', message: '測る、監査、一部で試す、強制、続けて確かめる、の順に進み、監査で止まる通信は強制の前に直す',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'g1', title: '測る', nodes: [{ id: 'n1', title: '現状の一覧' }] },
      { id: 'g2', title: '監査', weight: 1.3, nodes: [
        { id: 'n2', title: '影響を調べる' },
        { id: 'n2b', title: '相手を直す、\nまたは期限付きの\n例外にする', tone: 'warn' }] },
      { id: 'g3', title: '一部で試す', nodes: [{ id: 'n3', title: '限定した範囲', detail: 'DC や\nコンピューター' }] },
      { id: 'g4', title: '強制', nodes: [{ id: 'n4', title: '全体へ' }] },
      { id: 'g5', title: '続けて確かめる', nodes: [{ id: 'n5', title: '逸脱と例外の\n確認' }] }],
      links: [
        { from: 'n1', to: 'n2' },
        { from: 'n2', to: 'n2b', label: '止まる通信あり', tone: 'warn' },
        { from: 'n2', to: 'n3' },
        { from: 'n3', to: 'n4', dy: -14 },
        { from: 'n4', to: 'n3', label: '戻し方', dash: true, dy: 14 },
        { from: 'n4', to: 'n5' }] }],
    footer: '監査の段で止まる通信が見つかったときは、強制へ進まずに相手を直す。強制から戻る線は、戻し方を強制の前に決めておくことを表す', footerStrong: false },

  { id: '63-ad-hardening-12', title: '特権を減らす2つの作業', message: '特権グループの整理と、日常用と管理用のアカウントの分離を、別の作業として進める',
    blocks: [{ type: 'grid', groups: [
      { title: '特権グループを整理する', tone: 'ok', cols: 2, rowHeight: 92, items: [
        { name: '常設のメンバーを減らす', detail: '日常用のアカウントを入れず、\n必要なときだけ追加する', icon: 'users' },
        { name: '組み込みの Administrator を守る', detail: '委任不可のフラグと\nスマート カードの必須。無効にはしない', icon: 'user-lock' },
        { name: 'Operators のグループを空にする', detail: 'Server、Backup、Print、Account。\n必要な権限だけを委任する', icon: 'user-minus' },
        { name: 'DnsAdmins から\n特権でないメンバーを外す', detail: '必要なアクセスだけを与える', icon: 'user-x' }] },
      { title: '管理用のアカウントを分ける', cols: 3, rowHeight: 92, items: [
        { name: '最低限', detail: 'Domain Admins などを\n別のアカウントにする', icon: 'user' },
        { name: 'より良い', detail: '権限を限定した管理にも\n別のアカウントを作る', icon: 'user-cog' },
        { name: '理想', detail: '職務ごとに\n別のアカウントを使う', icon: 'users-round' }] }] }],
    footer: '管理用のアカウントでは、メールやインターネットを使わない。どの項目も、グループの変更の監査と組み合わせる' },

  { id: '63-ad-hardening-03', title: '拒否の GPO のリンク先', message: '拒否の GPO はメンバー サーバーとワークステーションの OU にリンクし、ドメイン直下にはリンクしない',
    blocks: [{ type: 'nest', boxes: [
      { title: 'ドメイン', icon: 'globe', items: [
        [{ title: 'ドメイン直下', detail: '組み込みの Administrator を含む拒否の GPO は、リンクしない', icon: 'globe', tone: 'warn' }],
        [{ title: 'リンクする', detail: '拒否の GPO のリンク先', icon: 'link', tone: 'acc', items: [
          { title: 'メンバー サーバーの OU と\nワークステーションの OU', detail: '組み込みの Administrator、Enterprise Admins、\nDomain Admins、Administrators の拒否をリンクする', icon: 'folder', tone: 'acc' },
          { title: 'Domain Controllers OU', detail: '組み込みの Administrator の4つの拒否だけを\nリンクする。Administrators へのログオンを許可する', icon: 'folder', tone: 'acc' }] },
        { title: 'リンクしない・リンクできない', detail: '拒否の GPO の置き場所にしない', icon: 'unlink', tone: 'warn', items: [
          { title: '踏み台サーバーと PAW の OU', detail: '拒否の GPO をリンクしない\nドメイン直下からの継承も届かせない', icon: 'folder', tone: 'warn' },
          { title: 'CN=Computers', detail: 'コンテナーなので、\nGPO を直接リンクできない', icon: 'folder-lock', tone: 'warn' }] }]] }] }],
    footer: 'DC の OU と管理に使う端末の OU に Enterprise Admins や Domain Admins の拒否を置くと、DC を管理する経路がなくなる\n    Tier モデルで未分類の端末の安全網としてドメイン直下に置く場合は、Domain Controllers OU、Tier 0 のサーバーと PAW の OU には継承させず、\n拒否対象グループに組み込み Administrator を含めない', footerStrong: true },

  { id: '63-ad-hardening-04', title: 'ディレクトリの中で点検する場所', message: 'GPO では配れない設定は、ドメインのルート、AdminSDHolder、アカウントとグループ、GPO の4か所にある',
    blocks: [{ type: 'grid', groups: [
      { title: 'ドメインのルート オブジェクト：1つの値や ACL がドメイン全体に効く', cols: 4, rowHeight: 50, items: [
        { name: 'ms-DS-MachineAccountQuota', icon: 'database' },
        { name: '複製の権利の ACL', icon: 'lock-keyhole' }] },
      { title: 'CN=System の AdminSDHolder：1つの値や ACL がドメイン全体に効く', cols: 4, rowHeight: 50, items: [
        { name: 'AdminSDHolder の ACL', icon: 'lock-keyhole' }] },
      { title: 'アカウントとグループ：アカウントやグループの数だけ点検する', cols: 4, rowHeight: 76, items: [
        { name: 'アカウント フラグ', icon: 'flag' },
        { name: 'SPN', icon: 'tag' },
        { name: 'sIDHistory', icon: 'history' },
        { name: 'krbtgt の pwdLastSet', icon: 'key-round' },
        { name: 'Pre-Windows 2000\nCompatible Access のメンバー', icon: 'users' },
        { name: '機密グループの ACL', icon: 'lock-keyhole' },
        { name: 'Guest', icon: 'user-x' }] },
      { title: 'GPO：GPO の数だけ点検する', cols: 2, rowHeight: 76, items: [
        { name: 'AD のコンテナーと SYSVOL の\nテンプレートの権限', icon: 'folder-lock' },
        { name: '基本設定の cpassword', icon: 'file-key' }] }] }],
    footer: '上の2か所は、1つの値や ACL がドメイン全体に効く。下の2か所は、アカウントや GPO の数だけ点検する対象がある' },

  { id: '63-ad-hardening-13', title: '委任、フラグ、krbtgt の点検', message: '委任、アカウント フラグ、krbtgt の3つは、洗い出してから外すか変える',
    blocks: [{ type: 'bands', rows: [
      { title: '委任', note: '非制約委任の除去と、\n委任不可のフラグ', items: [
        { name: '非制約委任を除く', detail: '先に制約付き委任へ移す', icon: 'unlink' },
        { name: '委任不可のフラグを付ける', detail: 'AccountNotDelegated。特権アカウントすべて。\n委任が要る所は除く', icon: 'shield-ban' }] },
      { title: 'アカウント フラグと SPN', note: '認証を弱くするものを\n洗い出して外す', items: [
        { name: 'パスワード不要、事前認証なし', detail: 'PASSWD_NOTREQD、\nDONT_REQ_PREAUTH', icon: 'flag' },
        { name: '特権アカウントの SPN', detail: 'サービスを gMSA などへ\n移してから外す', icon: 'tag' }] },
      { title: 'krbtgt', note: 'パスワードの古さを測り、\n計画して変える', items: [
        { name: '平時：周期ごとに2回（間隔をあけて）', detail: '間隔をあけるので、\n発行済みの TGT は使える', icon: 'refresh-cw' },
        { name: '侵害の後：2回', detail: 'RODC の krbtgt を含め、間隔はチケット有効期間\n（既定10時間）以上。盗まれた鍵を履歴から消す', icon: 'key-round', }] }] }],
    footer: '間をあけずに krbtgt を2回変えると、発行済みの TGT が一斉に使えなくなる', footerStrong: true },

  { id: '63-ad-hardening-05', title: '認証プロトコルを強化する順序',   message: '監査を最初に有効にし、記録がなくなってから強制し、RC4 の除去は AES の鍵の用意の後、NTLM の制限は最後に置く',
      caption: '監査を最初に有効にし、記録がなくなってから強制し、RC4 の除去は AES の鍵の用意の後、NTLM の制限は最後に置く',
    blocks: [
      { type: 'steps', numbered: true, steps: [
        { title: '監査の\n有効化', detail: 'LDAP、NTLM、\nKerberos、SMB' },
        { title: '強制済みの\n項目の確認', detail: 'Netlogon、\n証明書の強い\n対応付け' },
        { title: 'LAN Manager\n認証レベル' },
        { title: 'LDAP\n署名' },
        { title: 'LDAP の\nチャネル\nバインディング' },
        { title: 'RC4 の\n除去', detail: 'AES の鍵の\n用意の後', tone: 'acc' },
        { title: 'SMB 署名\nと SMBv1' },
        { title: 'NTLM の\n制限', detail: '1 の NTLM の\n監査の後、\n最後に置く', tone: 'acc' }] },
      { type: 'grid', groups: [{ title: 'どの段とも並行して進められる（列の外）', cols: 1, rowHeight: 64, items: [
        { name: 'パスワード ポリシーと Windows LAPS', icon: 'key-round' }] }] }],
    footer: '藍色は依存のある項目：RC4 の除去は AES の鍵の用意の後、NTLM の制限は 1 の NTLM の監査の後。図は順序だけを示す' },

  { id: '63-ad-hardening-06', title: 'DC を守る層', message: 'DC 自体の保護は、物理保護からアプリ制御まで、5つの層を外から内へ重ねて成り立つ',
    caption: 'DC 自体の保護は、物理保護からアプリ制御まで、5つの層を外から内へ重ねて成り立つ',
    blocks: [{ type: 'nest', boxes: [
      { title: '物理保護と仮想化基盤', detail: 'ラック、TPM と BitLocker、ホストの管理者', icon: 'building-2', items: [
        { title: 'OS・Server Core・管理経路', detail: 'Server Core、RDP の接続元、PAW、踏み台サーバー、境界のファイアウォール', icon: 'route', items: [
          { title: '更新・構成管理の分離と導入ソフト', detail: '更新と構成管理の別系統、不要なソフトウェアの削除', icon: 'cpu', items: [
            { title: '不要サービスの停止と LSA 保護', detail: 'Print Spooler の停止、LSA の保護', icon: 'lock', items: [
              { title: 'アプリ制御・ファイアウォール・RODC', detail: 'アプリケーションの許可リスト、DC のファイアウォール、RODC', icon: 'server' }] }] }] }] }] }],
    footer: '外の層が破られても内の層が残る。ベースラインが配るのは、内側の層にある OS の設定の一部だけ\n物理の保護、Server Core、管理経路、更新の別系統は、ベースラインに入っていないので、この節の項目で決める' },

  { id: '63-ad-hardening-14', title: 'DC の秘密を守る3つの対策', message: 'Print Spooler は印刷に使わなければ止め、LSA の保護は有効にし、Credential Guard は DC では有効にしない',
    blocks: [{ type: 'matrix',     labelWidth: 200, rowHeight: 90, columns: [
      { title: 'Print Spooler', icon: 'printer' },
      { title: 'LSA の保護', icon: 'shield-check', tone: 'ok' },
      { title: 'Credential Guard', icon: 'shield-off' }],
      rows: [
        { title: 'DC での扱い', cells: [
          '印刷サーバーでなければ無効にする。\n使っているなら止めずに強化する',
          { title: '有効にする', detail: 'RunAsPPL。監査モードで試してから', tone: 'ok' },
          '有効にしない'] },
        { title: '守る対象', cells: [
          'DC のコンピューター アカウントの資格情報\n（強制認証の入口）',
          'LSASS のプロセスと、読み込まれるプラグイン',
          '―'] },
        { title: '注意', cells: [
          '古い印刷キュー オブジェクトの\n自動の削除が止まる',
          'UEFI ロックは戻しにくい。\n署名のないプラグインは読み込まれない',
          '追加の保護にならず、互換性の問題を起こしうる'] }] }],
    footer: 'Windows Server 2025 の既定で Credential Guard が有効になるのは、DC 以外のサーバー' },

  { id: '63-ad-hardening-07', title: 'DC を制御できるシステム', message: 'DC の外のシステムも、証明書、複製の権利、バックアップ、ディスク、エージェントを通じて DC と同じ結果に届く',
    blocks: [{ type: 'topology', gap: 430, groups: [
      { id: 'sys', title: 'DC の外にあるシステム（Tier 0 として守る）', icon: 'layers', weight: 1.5, nodes: [
        { id: 'adcs', title: 'AD CS', detail: '証明機関のサーバー', icon: 'file-badge' },
        { id: 'aadc', title: 'Microsoft Entra Connect', detail: '同期サーバー', icon: 'refresh-cw' },
        { id: 'bak', title: 'バックアップ基盤', icon: 'hard-drive' },
        { id: 'virt', title: '仮想化基盤', icon: 'cloud' },
        { id: 'mon', title: '監視・配布の基盤', icon: 'activity' }] },
      { id: 'dcg', title: '制御される側', icon: 'shield', weight: 1, nodes: [
        { id: 'dc', title: 'DC', detail: 'ここに届くと、\nDC と同じ結果になる', icon: 'server', tone: 'ng' }] }],
      links: [
        { from: 'adcs', to: 'dc', label: '任意のアカウントに対応付く証明書の発行', tone: 'ng' },
        { from: 'aadc', to: 'dc', label: '複製の権利', tone: 'ng' },
        { from: 'bak', to: 'dc', label: 'System State の取得と復元', tone: 'ng' },
        { from: 'virt', to: 'dc', label: 'ディスクとメモリー', tone: 'ng' },
        { from: 'mon', to: 'dc', label: 'SYSTEM の権限でのコードの実行', tone: 'ng' }] }],
    footer: '線のラベルが、そのシステムの管理者が DC に対してできること。Tier モデルでは、どれも Tier 0 に入る' },

  { id: '63-ad-hardening-15', title: '監視と評価の点検サイクル', message: '監査で記録し、経路を調べ、評価の結果を前回と比べ、直してからまた測る',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '監査で記録する', detail: '高度な監査ポリシーの\nサブカテゴリ' },
      { title: '攻撃経路を調べる', detail: '権限と委任の関係から、\n特権への経路を一覧にする' },
      { title: '態勢を評価する', detail: '結果に日付を付けて保存し、\n前回との差を見る' },
      { title: '直す', detail: '新しいリスクを増やす設定を先に、\nたまった整理を後に' },
      { title: '同じ道具で測り直す', detail: '経路の数が減ったかを確かめる', tone: 'ok' }],
      responsesTitle: '使う道具と進め方',
      responses: [
        { title: 'auditpol と\nアラート' },
        { title: 'BloodHound、\nPingCastle' },
        { title: 'MDI の\n態勢の評価' },
        { title: '導入の型に従う', detail: '測る、監査、試す、強制' },
        { title: '定期の点検', detail: '週次、月次、評価のたび' }] }],
    footer: '評価のしきい値は評価が指摘する基準で、変更の周期ではない。周期は組織で決める' },

  { id: '63-ad-hardening-08', title: 'ベースラインの2つの配り方', message: 'SCT の GPO は AD から OU の単位で配り、OSConfig は各サーバーで適用し、どちらも値を戻す',
    blocks: [{ type: 'compare', shared: { ok: false, title: '同じ設定に、2つの方法で違う値を入れない', detail: 'SCT の GPO と OSConfig の両方が、同じ設定を扱うことがある。\nどちらか1つで値を決める', height: 120 },
      panels: [
        { title: 'SCT の GPO', sub: 'AD から OU の単位で配る', flow: [
          { title: 'GPO のバックアップを取り込む', detail: 'ベースラインの GPO を作る', icon: 'download' },
          { title: 'OU にリンクする', detail: '対象は版ごとの Windows Server', icon: 'link' }],
          result: { title: 'ずれは、グループ ポリシーの更新で戻る', detail: '次の更新で GPO の値に戻る' } },
        { title: 'OSConfig', sub: '各サーバーで適用する', flow: [
          { title: '各サーバーでシナリオを適用する', detail: 'コマンドを実行する', icon: 'terminal' },
          { title: '対象は Windows Server 2025 だけ', detail: '版ごとのベースラインではない', icon: 'server' }],
          result: { title: 'ずれは、ドリフト制御で戻る', detail: '自動的に値に戻る' } }] }] },

  { id: '63-ad-hardening-16', title: 'DC 用ベースラインが構成する領域', message: 'DC 用の GPO はログオンの権利、通信、LSA、監査を、Domain Security の GPO はパスワードを設定する',
    blocks: [{ type: 'nest', weights: [3, 1.3], boxes: [
      { title: 'MSFT Windows Server 2025 - Domain Controller の GPO', icon: 'server', cols: 2, items: [
        { title: 'ユーザー権利', detail: 'ログオンと特権の権利を\n管理者などに限る', icon: 'user-check' },
        { title: '通信署名と NTLM の制限', detail: 'LDAP と SMB の署名、\nLAN Manager 認証レベル、NTLM の監査', icon: 'signature' },
        { title: 'LSA とサービス', detail: 'LSASS を保護されたプロセスで動かす。\nカスタムの SSP と AP を読み込まない', icon: 'lock' },
        { title: '監査のサブカテゴリ', detail: '30のサブカテゴリを設定する。\n記録が減るものがある', icon: 'scroll-text' }] },
      { title: 'Domain Security の GPO', icon: 'globe', items: [
        { title: 'パスワードと\nロックアウト', detail: '14文字以上。\n3回の失敗でロックアウト', icon: 'key-round' }] }] }],
    footer: '設定するのは DC の OS とドメインのパスワード ポリシーまで。当てる前に、既存の GPO の値を記録する' },

  { id: '63-ad-hardening-09', title: 'ベースラインと対象の範囲', message: 'SCT の GPO と OSConfig が届くのは DC の OS の設定とドメインのパスワード ポリシーまでで、特権の整理には届かない',
    blocks: [{ type: 'bands', rows: [
      { title: 'ベースラインが配る', note: 'GPO か OSConfig を当てれば、\n値がそろう', items: [
        { name: 'DC の OS', detail: 'ユーザー権利、セキュリティ オプション、\n監査、サービス、LSA の保護', icon: 'server' },
        { name: 'ドメイン', detail: 'パスワードとロックアウト', icon: 'globe' }] },
      { title: '別に行う', note: '当てても、何も変わらない', items: [
        { name: 'ディレクトリの中', detail: 'MachineAccountQuota、委任、アカウント フラグ、SPN、\nSIDHistory、krbtgt、ACL', icon: 'folder-tree' },
        { name: '特権', detail: 'グループの整理、拒否の GPO', icon: 'users' }] },
      { title: '配り方で違う', note: 'SCT の GPO と OSConfig で\n扱いが違う', items: [
        { name: 'Print Spooler の無効化', detail: '配り方によって、設定のしかたが違う', icon: 'printer' }] }] }],
    footer: '上の帯と中の帯の境目が、ベースラインの届く範囲の終わり', footerStrong: true },

  { id: '63-ad-hardening-17', title: '導入の5つの段階と進む条件', message: '測る、監査、一部で試す、強制、続けて確かめる、の5段で進み、戻し方は強制の前に決める',
    caption: '測る、監査、一部で試す、強制、続けて確かめる、の5段で進み、戻し方は強制の前に決める',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '現状を測る', detail: '現行の値と、動いている\n機器や利用者を記録する' },
      { title: '監査で記録する',       detail: '強制しない設定で、\n止まる通信の記録を出す。\n期間に月次と復旧を含める' },
      { title: '一部で試す', detail: '1つのサイト、1台の DC、\n試験用の OU で強制する' },
      { title: '全体へ強制する', detail: '値がそろったことを確かめる' },
      { title: '続けて確かめる', detail: '強制の後も、拒否の記録を見る', tone: 'ok' }],
      responsesTitle: '次の段階へ進む条件',
      responses: [
        { title: '対象の DC と\n値の一覧がある' },
        { title: '記録に出た相手を\nすべて説明できる', detail: '止まる相手は直すか、\n期限付きの例外にする' },
        { title: '拒否と許可の両方を\n確かめた', detail: '戻し方を強制の前に\n決めておく', tone: 'warn' },
        { title: '止まる通信の\n記録がない' },
        { title: '定期の点検に\n入っている' }] }],
    footer: '保護の水準は、全体では下げない。未対応の機器やアプリケーションだけを個別に直す' },

  { id: '63-ad-hardening-10', title: '3つの波', message: '影響が限られるもの、監査の期間が要るもの、設計の変更が要るものの順に進め、後の波ほど準備が長くなる',
    blocks: [{ type: 'matrix', labelWidth: 220, columns: [{ title: '各波の主な項目', icon: 'list-checks' }, { title: '準備に要るもの', icon: 'clipboard-check' }],
      rows: [
        { title: '第1波\n影響が対象に限られる', cells: [
          '現状の測定と、増やす監査の追加\nMachineAccountQuota を 0 にする\n特権グループにいる休眠アカウントを外す\n特権アカウントに委任不可のフラグを付ける\nSchema Admins を空にする',
          '現行の値の記録、緊急用のアカウントの確保\n対象のアカウントで動くサービス、タスク、\n機器の確認\nMachineAccountQuota は、委任した参加の手順があること'] },
        { title: '第2波\n調べる期間が要る', cells: [
          'SCT の監査の GPO の適用\nLDAP 署名とチャネル バインディングの強制\nRC4 の除去、SMB 署名と SMBv1 の無効化\nNTLM の制限、LSA の保護（監査モードから）\n非制約委任の除去、SIDHistory の整理',
          '記録、調べる期間、パイロット\nACL と委任は、権限を使っている製品と\n担当の確認'] },
        { title: '第3波\n設計の変更が要る', cells: [
          '特権グループの常設のメンバーの削減\n（必要なときだけ足す運用への移行）\n管理用のアカウントの分離、PAW と踏み台サーバー\nへの管理経路の移行\nTier モデルの導入（展開の範囲を設計して決める）\nDC の更新の分離、Server Core への移行',
          'Tier の設計と管理用の端末、変更の計画\n展開の範囲（Tier 0 だけか、Tier 1・Tier 2\nまで広げるか）を、運用の設計で決める'] },
        { title: '波と独立に進める\nほかの項目に依存しない', cells: [
          'ドメインのパスワード ポリシー、FGPP、\nMicrosoft Entra Password Protection\nWindows LAPS',
          'ロックアウトの記録を調べる\nパスワードを読める主体の整理'] }] }],
    footer: '下の波ほど、強制の前に要る準備が長くなる。この分け方は本章の整理で、Microsoft の文書にある区分ではない' },

  { id: '63-ad-hardening-18', title: '例外の台帳と期限', message: '期限と所有者を付けて記録した例外は解消へ向かい、記録のない例外は恒久になる',
    blocks: [{ type: 'compare', panels: [
      { title: '台帳で管理する例外', sub: '対象を限定した明示の設定', flow: [
        { title: '対象と設定を記録する', detail: '機器、アカウント、値', icon: 'clipboard-list' },
        { title: '理由、所有者、期限を付ける', detail: '直す計画も書く', icon: 'calendar-clock' },
        { title: '期限の前に見直す', detail: '記録がまだ出ているか', icon: 'search-check' }],
        result: { ok: true, title: '解消か、再承認になる', detail: '定期の点検で確かめる' } },
      { title: '台帳のない例外', sub: '期限も所有者もない', flow: [
        { title: '広い設定で例外を置く', detail: '業務が止まらないようにする', icon: 'toggle-left' },
        { title: '誰も見直さない', detail: '理由も期限も残らない', icon: 'eye-off' },
        { title: '例外が積み重なる', detail: '解消の計画がない', icon: 'layers' }],
        result: { ok: false, title: '実質的に元へ戻る', detail: '厳しくした設定が働かなくなる' } }] }],
    footer: '例外にしても、弱い暗号などのリスクは残る。例外ごとに対象、期限、解消の計画を管理する' },

  { id: '63-ad-hardening-11', title: 'ベースラインを当てる試験の構成', message: 'GPO は OU にリンクするが、適用は dc02 だけ。dc01 と dc02 を IP アドレスで直接つなぐと、NTLM の記録は dc02 にだけ残る',
    caption: 'GPO は Domain Controllers OU にリンクするが、適用は dc02 だけに限定する。dc01 と dc02 を IP アドレスで直接つなぐと、8001（発信）と 8002（受信）は dc02 にだけ記録される',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'g1', title: 'GPO を適用しない DC', weight: 1, nodes: [
        { id: 'dc01', title: 'dc01', detail: 'GPO を適用しない\n比較の相手\n8001・8002 は記録しない', icon: 'server' }] },
      { id: 'g2', title: 'GPO を適用する DC', weight: 1.3, nodes: [
        { id: 'dc02', title: 'dc02', detail: 'NTLM 監査の GPO を適用する\nMicrosoft-Windows-NTLM/Operational に\n8001（発信）・8002（受信）を記録する', icon: 'server', tone: 'ok' },
        { id: 'gpo', title: 'セキュリティ フィルター', detail: 'GPO の対象は dc02 だけ', icon: 'filter', tone: 'acc' }] }],
      links: [
        { from: 'dc01', to: 'dc02', label: 'IP アドレスで接続（NTLM）', dy: -14 },
        { from: 'dc02', to: 'dc01', label: 'IP アドレスで接続（NTLM）', dy: 14 },
        { from: 'gpo', to: 'dc02', label: '適用する', tone: 'ok' }] }],
    footer: 'リンクは OU 全体だが、適用は dc02 だけ。IP アドレスで dc02 へつなぐと 8002、dc02 から dc01 へつなぐと 8001 が dc02 に残り、dc01 には残らない' },
  { id: '63-ad-hardening-21', title: '設定を厳しくした後に動かなくなったときの調べ方', message: '時刻と対象を決めてログを見て、止まった相手を直すか期限付きの例外にする。保護の水準は全体で下げない',
    blocks: [{ type: 'steps', numbered: true, steps: [
      { title: '時刻と対象を\n決める', detail: '症状が出た時刻と\n対象の端末' },
      { title: '同じ時刻で\nログを見る', detail: '対象と DC のログ' },
      { title: '直前に変えた\n設定を確かめる' },
      { title: '止まった相手を直す', detail: 'または期限付きの例外', tone: 'ok' },
      { title: '全体の水準は\n下げない', tone: 'warn' }],
      responsesTitle: '症状ごとの戻し方の例',
      responses: [
        { title: 'LDAP の失敗', detail: '署名の要求を戻し、\n接続元を直す' },
        { title: 'NTLM の拒否', detail: '拒否を外すか、\n例外の一覧へ加える' },
        { title: 'Kerberos の失敗', detail: '対象のアカウントへ\n例外を明示する' },
        { title: '管理者のログオン拒否', detail: 'GPO のリンクを外し、\n記録した値で上書きする' },
        { title: '証明書のログオン', detail: '互換モードへは戻せない。\n証明書を再発行する' }] }],
    footer: 'DC 全体の Kerberos の既定を変えるのは最後の手段。表は主な症状だけで、3.4節の全項目は扱わない' }
];

    export const figures = defs.map(f => ({ ...f, sources: SOURCES[f.id] ?? [BP] }));

