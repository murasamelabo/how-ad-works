// 第75章 フォレスト再編・移行の図（svgfig の型による定義）。中身は diagrams/src/75-forest-restructuring-migration.mjs と同じ。
export const figures = [
  { id: '75-forest-restructuring-migration-01', title: '組織再編における 3つの AD 移行方式の比較', message: 'ドメイン名変更、AD 間再編・統合、クラウド移行の目的、SID・ACL の扱い、適用限界を比べる',
    blocks: [{ type: 'matrix', labelWidth: 190, rowHeight: 120, columns: [
      { title: '1. ドメイン名変更（第28章）', icon: 'tag' }, { title: '2. AD 間再編・統合（本章）', icon: 'git-merge' }, { title: '3. クラウド移行（第76章）', icon: 'cloud' }], rows: [
      { title: '対象と目的', cells: ['単一フォレストの DNS 名を\nインプレースで変更', 'M&A 統合や事業分割で\n別ドメインへ段階移行', 'AD 依存をゼロへ減らし\nEntra ID 単独へ移行'] },
      { title: 'SID・ACL の扱い', cells: ['objectSID・GUID を維持\n名前依存は個別修正', '新 objectSID を発行\n履歴と ACL 変換で共存', 'オンプレミスリソースを廃止\nクラウド認可へ置換'] },
      { title: '適用限界', cells: ['現行アプリは非対応\n社名変更は UPN 優先', '緩和で Tier 0 境界拡大\nACL 置換と撤去が必須', 'Kerberos・LDAP 依存が\n残る間は退役できない'] }] }] },

  { id: '75-forest-restructuring-migration-02', title: '段階移行で新 SID 発行と旧リソースアクセスを両立する全体像', message: '新しい objectSID を発行する前提で、信頼、sIDHistory、セキュリティ変換、撤去の 4 要素で共存と切り替えを行う',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'gs', title: '移行元フォレスト（contoso.net）', icon: 'building-2', nodes: [
        { id: 's1', title: '旧ユーザーと旧グループ', detail: 'objectSID: OLD-5109\n移行元パスワードと属性を保持', icon: 'users' },
        { id: 's2', title: '旧ファイル サーバー・アプリ', detail: 'ACL に旧 SID（OLD-5109）を記載\n切替前は旧 SID で認可を判定', icon: 'hard-drive' },
        { id: 's3', title: '旧端末・メンバー サーバー', detail: 'プロファイルとローカル グループに\n旧 SID の参照が残る', icon: 'monitor' }] },
      { id: 'gt', title: '移行先フォレスト（ad.example.com）', icon: 'building', nodes: [
        { id: 't1', title: '新ユーザーと新グループ', detail: '新 objectSID: NEW-2605\nsIDHistory に OLD-5109 を追加', icon: 'users' },
        { id: 't2', title: 'セキュリティ変換（ACL 更新）', detail: 'Add で新 SID を併記して共存\n切替後に Replace／Remove で除去', icon: 'refresh-cw' },
        { id: 't3', title: '移行後の撤去（収束）', detail: 'SID フィルタリングを既定へ戻し\nsIDHistory を消去して境界を閉じる', icon: 'circle-check', tone: 'ok' }] }
    ], links: [{ from: 's1', to: 't1', label: '複製＋sIDHistory', n: '1' }, { from: 't2', to: 's2', label: '信頼経由アクセス', n: '2', bi: true }, { from: 's3', to: 't3', label: '端末切替・撤去', n: '3' }, { from: 't1', to: 't2' }, { from: 't2', to: 't3' }] }] },

  { id: '75-forest-restructuring-migration-03', title: '段階移行の 4段階とオブジェクト移行の依存順序', message: 'DNS・信頼の準備から、グループ・ユーザー、ACL 変換と端末切替を経て、Replace／Remove と履歴削除へ収束する',
    blocks: [{ type: 'topology', gap: 60, groups: [
      { id: 'p1', title: '段階 1：基盤と信頼', icon: 'network', nodes: [
        { id: 'a1', title: 'DNS 条件付き転送', detail: '双方向の名前解決と\nSRV 到達性を確保' },
        { id: 'a2', title: '信頼と前提設定', detail: 'フォレスト信頼・監査\n<Domain>$$$ を準備' }] },
      { id: 'p2', title: '段階 2：アカウント', icon: 'users', nodes: [
        { id: 'b1', title: 'サービス・グループ', detail: '入れ子を整理し、メンバーに\nなるグループを先に移す' },
        { id: 'b2', title: 'ユーザー移行', detail: 'sIDHistory 付与と\nパスワード同期' }] },
      { id: 'p3', title: '段階 3：リソースと端末', icon: 'hard-drive', nodes: [
        { id: 'c1', title: 'ACL 変換（Add）', detail: 'ファイル・共有・端末へ\n新 SID を追加併記' },
        { id: 'c2', title: '端末・サーバー移行', detail: '端末・サーバーを再参加\n（順序は影響範囲で選択）' }] },
      { id: 'p4', title: '段階 4：収束と撤去', icon: 'circle-check', nodes: [
        { id: 'd1', title: 'Replace／Remove', detail: '旧 SID の ACE を\n新 SID へ完全置換' },
        { id: 'd2', title: '信頼復帰と履歴削除', detail: 'SID フィルタ復帰\nsIDHistory 消去', tone: 'ok' }] }
    ], links: [{ from: 'a1', to: 'a2' }, { from: 'a1', to: 'b1', n: '1' }, { from: 'b1', to: 'b2' }, { from: 'b1', to: 'c1', n: '2' }, { from: 'c1', to: 'c2' }, { from: 'c1', to: 'd1', n: '3' }, { from: 'd1', to: 'd2' }] }],
    footer: '依存順序の原則：グループをユーザーより先に移すとメンバー参照の欠落を防げる。\nACL の Add を済ませてから端末とサーバーを切り替える', footerStrong: true },

  { id: '75-forest-restructuring-migration-04', title: 'フォレスト内移動とフォレスト間移行の識別子と実体数の違い', message: 'フォレスト内移動は objectGUID を維持して 1つの実体を移し、フォレスト間移行は別の実体を複製して並行稼働させる',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g1', title: 'フォレスト内移動（Move-ADObject／movetree）', icon: 'move-right', nodes: [
        { id: 'm1', title: '移動元ドメイン', detail: '移動後に旧実体は消滅\nフォレスト内に 1 実体' },
        { id: 'm2', title: 'RID マスター経由移動', detail: '同一フォレストの GC 整合\n戻すには逆方向へ再移動' },
        { id: 'm3', title: '移動先ドメイン', detail: 'objectGUID：同一を維持\nobjectSID：新規発行\nsIDHistory：旧 SID を自動追加' }] },
      { id: 'g2', title: 'フォレスト間移行（Clone／コピー作成）', icon: 'copy', nodes: [
        { id: 'c1', title: '移行元フォレスト', detail: '旧実体がそのまま残存\n障害時は旧側へ切戻し可' },
        { id: 'c2', title: '複製と sIDHistory 付与', detail: '別実体を移行先へ作成\nパスワードと属性を同期' },
        { id: 'c3', title: '移行先フォレスト', detail: 'objectGUID：新規発行\nobjectSID：新規発行\nsIDHistory：RPC で付与' }] }
    ], links: [{ from: 'm1', to: 'm2', label: '移動', n: '1' }, { from: 'm2', to: 'm3', label: '確定', n: '2' }, { from: 'c1', to: 'c2', label: '複製', n: '1' }, { from: 'c2', to: 'c3', label: '作成', n: '2' }] }] },

  { id: '75-forest-restructuring-migration-05', title: 'sIDHistory によるアクセス継続と信頼境界の SID フィルタリング評価', message: '移行済みユーザーの sIDHistory は、リソース側 DC の信頼境界の設定で通過するか除外される',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'ga', title: 'アカウント側（移行先）', icon: 'building', nodes: [
        { id: 'a1', title: '移行済みユーザー', detail: 'objectSID: NEW-2605\nsIDHistory: OLD-5109', icon: 'user' },
        { id: 'a2', title: 'アカウント側 KDC', detail: 'PAC の ExtraSids に\nsIDHistory を格納し\n紹介チケットを発行', icon: 'server' }] },
      { id: 'gb', title: '信頼境界（リソース側 DC の\nPAC 検証）', icon: 'shield', nodes: [
        { id: 'b1', title: '既定（フィルタ有効）', detail: 'enablesidhistory:no\nリソース側や外部の SID 除外\nイベント 4675 を記録', icon: 'shield-check', tone: 'ok' },
        { id: 'b2', title: '移行期間のみ緩和', detail: 'enablesidhistory:yes 等\n許可対象（RID >= 1000）通過\nRID 1000 未満の特権・予約 SID\nはなお除外', icon: 'shield-alert', tone: 'warn' }] },
      { id: 'gc', title: 'リソースサーバー（移行元）', icon: 'hard-drive', nodes: [
        { id: 'c1', title: 'アクセス拒否', detail: 'トークンに旧 SID なし\n旧 ACL に一致せず失敗', tone: 'ng', icon: 'circle-x' },
        { id: 'c2', title: 'アクセス許可', detail: 'トークンに旧 SID が残り\n旧 ACL に一致して許可', tone: 'ok', icon: 'circle-check' }] }
    ], links: [{ from: 'a1', to: 'a2' }, { from: 'a2', to: 'b1', n: '1' }, { from: 'a2', to: 'b2', n: '1' }, { from: 'b1', to: 'c1', n: '2' }, { from: 'b2', to: 'c2', n: '2' }] }] },

  { id: '75-forest-restructuring-migration-06', title: 'SID フィルタリング緩和による Tier 0 信頼境界の拡大リスク', message: '信頼の検疫や SID フィルタリングを緩めると、移行元 DC の侵害が移行先の権限昇格へ直結する',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'g1', title: '侵害された移行元（旧環境）', icon: 'skull', nodes: [
        { id: 's1', title: '旧 DC の krbtgt 奪取', detail: '旧フォレストで任意 SID の\n偽造チケットを作成', icon: 'key-round', tone: 'ng' },
        { id: 's2', title: 'ExtraSids へ特権注入', detail: '第3ドメインや\n旧ドメインの高権限 SID\n（RID >= 1000）を挿入', icon: 'syringe', tone: 'ng' }] },
      { id: 'g2', title: '緩和された信頼境界', icon: 'shield-alert', nodes: [
        { id: 'm1', title: 'quarantine:no／緩和', detail: 'RID >= 1000 の特権 SID や\n外部ドメイン SID が通過', icon: 'shield-off', tone: 'warn' }] },
      { id: 'g3', title: '移行先フォレスト（Tier 0）', icon: 'building', nodes: [
        { id: 't1', title: '移行先での権限昇格', detail: '移行元 DC が移行先と\n同等の Tier 0 コントロール プレーン化', icon: 'triangle-alert', tone: 'ng' },
        { id: 't2', title: '必須の防御策', detail: '緩和は期限付きで運用し\n完了直後に既定へ戻す', icon: 'shield-check', tone: 'ok' }] }
    ], links: [{ from: 's1', to: 's2', n: '1' }, { from: 's2', to: 'm1', n: '2' }, { from: 'm1', to: 't1', n: '3' }, { from: 't1', to: 't2', dash: true }] }] },

  { id: '75-forest-restructuring-migration-07', title: 'ADMT 3.2／PES 3.1 の歴史的構成と現行の移行アーキテクチャ', message: '旧来の ADMT 3.2 と PES 3.1 の構成を、現行の移行構成と対比する',
    blocks: [{ type: 'grid', groups: [
      { title: '歴史的構成：ADMT 3.2 ＋ PES 3.1', tone: 'weak', cols: 3, rowHeight: 130, items: [
        { name: 'ADMT 3.2 コンソール＋SQL DB', detail: '対象管理・エージェント配布・\nセキュリティ変換を一括実行', icon: 'monitor-cog' },
        { name: 'Password Export Server（PES 3.1）', detail: '移行元 DC に常駐し暗号鍵ファイルで\nパスワード ハッシュを転送', icon: 'server' },
        { name: '現行環境での制約', detail: 'Windows Server 2012 R2 以降に対応する更新なし\nコードベースは非推奨、サポートは best effort', icon: 'triangle-alert' }] },
      { title: '現行の運用構成（WS2022／2025・ハイブリッド）', tone: 'ok', cols: 3, rowHeight: 130, items: [
        { name: 'DsAddSidHistory＋商用ツール', detail: '標準 API（IDL_DRSAddSidHistory）を基盤に\nQuest 等や PowerShell で段階制御', icon: 'terminal' },
        { name: 'パスワード再設定・クラウド認証併用', detail: 'PES 非依存の初期パスワード再発行や\nEntra ID パスワードレス認証へ切替', icon: 'key-round' },
        { name: 'mS-DS-ConsistencyGuid の引き継ぎ', detail: 'Entra Connect の Source Anchor を維持し\nクラウド ユーザーの重複・孤立を防止', icon: 'fingerprint-pattern' }] }] }] },

  { id: '75-forest-restructuring-migration-08', title: 'IDL_DRSAddSidHistory の前提条件と RPC 検証・監査イベントの流れ', message: '移行元 PDC エミュレーター側の設定と、移行先 DC の重複検査・イベント 4765／4766 記録の関係を示す',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'g1', title: '移行元 PDC エミュレーター（contoso.net）', icon: 'server', nodes: [
        { id: 's1', title: '<Domain>$$$ と TcpipClientSupport', detail: '移行元ローカル グループと\nLsa の TcpipClientSupport = 1' },
        { id: 's2', title: 'アカウント管理監査（成功／失敗）', detail: 'User／Security Group Management\n未設定時は API 呼び出しを拒否' },
        { id: 's3', title: '移行元 PDC の SID 検証応答', detail: 'RPC over TCP で移行元主体の\n実在と SID を確認して返却' }] },
      { id: 'g2', title: '移行先 DC（ad.example.com）', icon: 'server', nodes: [
        { id: 't1', title: 'IDL_DRSAddSidHistory 受信', detail: '通常の LDAP 変更では\nsIDHistory を追加できない' },
        { id: 't2', title: '重複 SID 検査と書き込み', detail: 'フォレスト内に同一 SID がないか確認し\nsIDHistory（多値属性）へ追加' },
        { id: 't3', title: 'Security ログへ監査記録', detail: '成功：イベント 4765\n失敗：イベント 4766', tone: 'ok' }] }
    ], links: [{ from: 't1', to: 's1', label: 'RPC 検証', n: '1' }, { from: 's2', to: 't2', label: '監査確認', n: '2' }, { from: 's3', to: 't3', label: '結果記録', n: '3' }, { from: 't1', to: 't2' }, { from: 't2', to: 't3' }] }] },

  { id: '75-forest-restructuring-migration-09', title: '信頼属性フラグと MS-PAC 境界種別による通過 SID の違い', message: 'trustAttributes（0x4・0x8・0x40）が MS-PAC の境界種別に対応し、通過する SID を決める',
    blocks: [{ type: 'topology', gap: 110, groups: [
      { id: 'g1', title: 'TDO の trustAttributes（[MS-LSAD]）', icon: 'file-cog', nodes: [
        { id: 'f1', title: '0x4（QUARANTINED_DOMAIN）', detail: '外部信頼の既定（/quarantine:yes）\n直接信頼した相手ドメインのみ許可' },
        { id: 'f2', title: '0x8（FOREST_TRANSITIVE）', detail: 'フォレスト信頼の既定（disabled）\nFtInfo 登録済みの相手フォレスト内のみ' },
        { id: 'f3', title: '0x40（TREAT_AS_EXTERNAL）', detail: 'フォレスト信頼の /enablesidhistory:yes\n外部信頼相当へ切り替え履歴を通過', tone: 'warn' }] },
      { id: 'g2', title: 'MS-PAC 境界種別と通過 SID（[MS-PAC]）', icon: 'shield', nodes: [
        { id: 'p1', title: 'QuarantinedExternal 境界', detail: '直接信頼先ドメイン SID のみ通過\n第3ドメインの sIDHistory は除外（4675）' },
        { id: 'p2', title: 'CrossForest 境界', detail: '相手フォレスト内の信頼対象 SID のみ通過\n自フォレスト SID・第3フォレストは除外' },
        { id: 'p3', title: 'External 境界（緩和状態）', detail: '他ドメイン一般 SID（RID >= 1000）を通過\nRID 1000 未満の特権・予約 SID と\nLogonDomainId が自フォレストを指す PAC は除外', tone: 'warn' }] }
    ], links: [{ from: 'f1', to: 'p1' }, { from: 'f2', to: 'p2' }, { from: 'f3', to: 'p3' }] }] },

  { id: '75-forest-restructuring-migration-10', title: 'sIDHistory 蓄積による Kerberos PAC・トークン肥大化と対策', message: 'sIDHistory の蓄積が UDP 上限や MaxTokenSize に与える影響と、ACL 置換後の履歴消去による根本対策を示す',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g1', title: 'トークン肥大化の要因', icon: 'scale', nodes: [
        { id: 'a1', title: 'ユーザー sIDHistory', detail: '1件あたり約 40バイト\n複数回の再編で累積増加' },
        { id: 'a2', title: 'グループ sIDHistory', detail: '所属する全グループの\n旧 SID が PAC へ展開' },
        { id: 'a3', title: 'トークン内 SID 上限', detail: '1,024個（約 1,010 グループで\n失敗するおそれ）', tone: 'ng' }] },
      { id: 'g2', title: 'PAC と通信・バッファーへの影響', icon: 'network', nodes: [
        { id: 'b1', title: 'UDP → TCP 切替', detail: 'MaxPacketSize 1,465 B\n超過時は TCP 88番で再送' },
        { id: 'b2', title: 'MaxTokenSize（SSPI）', detail: '既定 48,000 B（WS2012〜）\n超過時は認証や HTTP 失敗', tone: 'ng' },
        { id: 'b3', title: 'HTTP ヘッダー上限', detail: 'IIS の MaxFieldLength 連動\n拡張は全端末へ波及' }] },
      { id: 'g3', title: '対策と上限の収束', icon: 'circle-check', nodes: [
        { id: 'c1', title: 'ACL 置換後の履歴削除', detail: 'sIDHistory 消去が根本対策\n上限拡大は暫定処置のみ', tone: 'ok' },
        { id: 'c2', title: '不要グループの整理', detail: '移行前に未使用を整理し\nPAC 膨張を未然に抑制', tone: 'ok' }] }
    ], links: [{ from: 'a1', to: 'b1' }, { from: 'a2', to: 'b2' }, { from: 'b2', to: 'c1' }] }] },

  { id: '75-forest-restructuring-migration-11', title: 'ハイブリッド環境での mS-DS-ConsistencyGuid 引き継ぎと同期整合', message: '移行元の値を移行先へ転写すると、Entra Connect が同じ immutableId で無停止のまま結合する',
    blocks: [{ type: 'topology', gap: 100, groups: [
      { id: 'g1', title: '移行元／移行先 AD フォレスト', icon: 'server', nodes: [
        { id: 's1', title: '旧ユーザー（移行元）', detail: 'objectGUID: AAAA-...\nConsistencyGuid: AAAA' },
        { id: 's2', title: '新ユーザー（移行先）', detail: '新 objectGUID: BBBB-...\nConsistencyGuid: AAAA\n（移行元の値を転写）' }] },
      { id: 'g2', title: 'Microsoft Entra Connect Sync', icon: 'refresh-cw', nodes: [
        { id: 'm1', title: 'Source Anchor 照合', detail: 'ConsistencyGuid を Base64\n化して immutableId と結合' },
        { id: 'm2', title: 'スコープ切替の順序', detail: '旧ユーザー除外前に新側へ\n同一値を転写して結合' }] },
      { id: 'g3', title: 'Microsoft Entra ID', icon: 'cloud', nodes: [
        { id: 'c1', title: '既存クラウド ユーザー', detail: 'immutableId: Base64(A)\n移行前から同期済み' },
        { id: 'c2', title: '無停止での結合維持', detail: 'メール・ライセンスを\n重複や削除なく継続', tone: 'ok' }] }
    ], links: [{ from: 's1', to: 'm1', n: '1' }, { from: 's1', to: 's2', label: '属性転写', n: '2' }, { from: 's2', to: 'm2', n: '3' }, { from: 'm1', to: 'c1' }, { from: 'm2', to: 'c2', n: '4' }, { from: 'c1', to: 'c2', label: '同一 ID', dash: true }] }] },

  { id: '75-forest-restructuring-migration-12', title: '第4部の実機確認環境と信頼関係の構成', message: 'ルート ドメインの dc01、子ドメイン、別フォレスト contoso.net の fdc01 の関係を示す',
    blocks: [{ type: 'topology', gap: 170, groups: [
      { id: 'g1', title: 'フォレスト A（ad.example.com）', icon: 'trees', nodes: [
        { id: 'dc1', title: 'ルート DC（dc01）', detail: 'ad.example.com（Windows Server 2025）\nGet-ADTrust・netdom trust・\nSecurity ログ（4675/4765/4766）を確認', icon: 'server' },
        { id: 'eu1', title: '子ドメイン（eu.ad.example.com）', detail: 'フォレスト内双方向信頼\nForestTransitive = False（比較対象）', icon: 'server' }] },
      { id: 'g2', title: '別フォレスト B（contoso.net）', icon: 'trees', nodes: [
        { id: 'fdc1', title: '別フォレスト DC（fdc01）', detail: 'contoso.net（Outbound 信頼先）\nForestTransitive = True', icon: 'server' },
        { id: 'n1', title: '確認時の注意', detail: '4.2・4.4 は読み取り専用。4.3 は\n一時切替して戻す。緩和は恒久にしない', icon: 'triangle-alert', tone: 'warn' }] }
    ], links: [{ from: 'dc1', to: 'eu1', label: 'フォレスト内双方向', bi: true }, { from: 'dc1', to: 'fdc1', label: 'Outbound' }] }] }
];
