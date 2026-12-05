# Windows Server 2025 への Active Directory 移行

<!-- chapter-format: playbook -->

[前の章：第73章](73-hybrid-identity-entra-connect.md)｜[目次](../README.md#章一覧)｜[次の章：第75章](75-forest-restructuring-migration.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と、Windows Server 2016／2019／2022 からの移行です[[1]](#ch74-ref-1)[[2]](#ch74-ref-2)[[3]](#ch74-ref-3)。

<a id="ch74-key-points" name="ch74-key-points"></a>

**この章のキーポイント**

- Windows Server 2025 への[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）の入れ替え、機能レベルの引き上げ、および [32KB ページ](../GLOSSARY.md#term-32kb-pages)の有効化はそれぞれ別々の操作です。1つを終えても次が自動で有効になるわけではありません。
- 既存の DC を上書きアップグレードしても、データベース（DB）は従来の 8KB 形式（`msDS-JetDBPageSize = 8192`）のまま残ります。32KB ページを使うには、クリーンインストールした Windows Server 2025 を新規に[昇格](../GLOSSARY.md#term-dc-promotion)させて旧 DC を降格する必要があります。
- 最初の Windows Server 2025 DC を入れる前に、ドメイン／[フォレスト機能レベル](../GLOSSARY.md#term-ffl)を 2016 以上にし、システムボリューム（[SYSVOL](../GLOSSARY.md#term-sysvol)）の分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）の移行を完了（`Eliminated`）し、RC4 や平文 [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）などの古い認証・暗号への依存を解消してください。
- 機能レベル 2025 自体は 32KB ページを有効化する前であれば PowerShell で 2016 へ引き下げられます。一方、32KB ページの任意機能を有効化すると、機能レベルの引き下げも 8KB シミュレーションへの切り戻しもできなくなります。

**目次**

- [1. 判断の枠組み](#ch74-overview)
  - [1.1 この章で分かること](#ch74-ov-purpose)
  - [1.2 移行で変わる既定の動作とセキュリティ強化](#ch74-ov-security-changes)
  - [1.3 機能レベルを上げる判断と32KB ページを有効にするかの判断](#ch74-ov-decisions)
- [2. 段階ごとの進め方](#ch74-basics)
  - [2.1 段階1 事前の調査](#ch74-stage1-assessment)
  - [2.2 段階2 古い依存を解消する](#ch74-stage2-remediation)
  - [2.3 段階3 新しい DC を昇格する](#ch74-stage3-promote-dc)
  - [2.4 段階4 古い DC を降格する](#ch74-stage4-demote-dc)
  - [2.5 段階5 機能レベルを2025に上げる](#ch74-stage5-functional-level)
  - [2.6 段階6 32KB ページを有効にする](#ch74-stage6-enable-32k)
- [3. 詳細と備え](#ch74-details)
  - [3.1 段階別の切り戻し可否と失敗したときの戻し方](#ch74-rollback-boundaries)
  - [3.2 Windows Server 2025 移行前に解消する古い認証・暗号依存の内部仕様](#ch74-migration-prerequisites-635ba9a)
  - [3.3 32KB ページ有効化の内部条件と8KB 混在時の挙動](#ch74-functional-level-32kb-prereqs)
  - [3.4 よくある失敗](#ch74-common-failures)
  - [3.5 設定値・既定値・上限の一覧](#ch74-settings-summary)
- [4. 段階ごとの確認手順](#ch74-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch74-ho-tools)
  - [4.2 段階1の確認：dfsrmig /getglobalstate と全 DC の DFSR-LocalSettings を確認する](#ch74-observe-all-dc-dfsr-eliminated)
  - [4.3 段階2の確認：古い認証・暗号への依存イベントと設定を確認する](#ch74-observe-stage2-remediation)
  - [4.4 段階3の確認：ForestUpdates・DomainUpdates の revision と adprep ログを確認する](#ch74-observe-adprep-revisions-logs)
  - [4.5 段階4の確認：FSMO 役割・DNS 参照先・旧 DC 降格後のメタデータを確認する](#ch74-observe-stage4-demote)
  - [4.6 段階5・6の確認：機能レベル・スキーマ・全 DC のページ サイズを確認する](#ch74-functional-level-32kb-f2f5f05)
  - [4.7 2025移行で止まったときの切り分け](#ch74-observe-troubleshooting)
- [まとめ](#ch74-summary)
- [参考資料](#ch74-references)

<a id="ch74-overview" name="ch74-overview"></a>

## 1. 判断の枠組み

<a id="ch74-ov-purpose" name="ch74-ov-purpose"></a>
<a id="ch74-server2025-migration" name="ch74-server2025-migration"></a>

### 1.1 この章で分かること

Windows Server 2016／2019／2022 の[フォレスト](../GLOSSARY.md#term-forest)を Windows Server 2025 へ移行する作業は、単なる OS のバージョンアップではありません。OS の入れ替え、機能レベルの引き上げ、および 32KB ページ任意機能の有効化はそれぞれ別々の操作です。データベースの形式は OS の入れ替え方で決まります（[第4章 2.2節](04-database-32k-pages.md#ch04-database-states)、[第23章 2.3節](23-functional-levels.md#ch23-raise-prerequisites)）[[1]](#ch74-ref-1)[[2]](#ch74-ref-2)。

移行方式には、既存 DC の上書きアップグレード（インプレースアップグレード）と、クリーンインストールした Windows Server 2025 を新規に昇格して旧 DC を降格する方式があります。Microsoft は後者のクリーン昇格による入れ替えを推奨しています[[6]](#ch74-ref-6)。上書きアップグレードでは、OS は 2025 になっても [`ntds.dit`](../GLOSSARY.md#term-ntds-dit) が従来の 8KB 形式のまま残り、新しい AD の性能改善や 32KB ページ機能を得られないためです[[2]](#ch74-ref-2)[[6]](#ch74-ref-6)。

本章は、Windows Server 2025 への移行を6つの段階に分けて進めるプレイブックです（[図74-1](#figure-74-windows-server-2025-migration-01)）。

<a id="figure-74-windows-server-2025-migration-01" name="figure-74-windows-server-2025-migration-01"></a>

![図74-1 Windows Server 2025 への移行の6段階](../images/74-windows-server-2025-migration-01.png)

**図74-1**　Windows Server 2025 への移行の6段階

[図74-1](#figure-74-windows-server-2025-migration-01)のとおり、移行は段階1（事前の調査）から段階6（32KB ページの有効化）まで、各段階の終了条件を確かめてから次へ移ります。段階5で機能レベルを 2025 に上げると 2022 以前の DC を追加できなくなりますが、段階6を実行する前であれば PowerShell で機能レベルを 2016 へ戻せます。段階6の 32KB ページ有効化は任意であり、実行後は機能レベルの引き下げも 8KB シミュレーションへの切り戻しもできません[[2]](#ch74-ref-2)[[13]](#ch74-ref-13)。

<a id="ch74-ov-security-changes" name="ch74-ov-security-changes"></a>

### 1.2 移行で変わる既定の動作とセキュリティ強化

Windows Server 2025 の DC は、以前のバージョンより強いセキュリティ既定で動作します。加えて 2025〜2026年の更新プログラムでは、既存 OS の DC を含めて認証・暗号の強化が段階的に進みました。移行計画では、既定の変更で互換性に影響が出る項目と、新しく使える機能を別々の一覧にします。次の表では、上の4行が前者、最後の「新機能」の行が後者です[[1]](#ch74-ref-1)[[12]](#ch74-ref-12)。

| 領域 | Windows Server 2025 での変更点・新機能 | 移行時の影響と対応 |
| --- | --- | --- |
| **Kerberos RC4 廃止と暗号既定** | Windows Server 2025 の[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）は RC4 暗号のチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を発行しません[[1]](#ch74-ref-1)。これとは別に、2026年4月の更新（KB5073381）により `msDS-SupportedEncryptionTypes` 未設定アカウントへの KDC 既定の暗号化の種類も Advanced Encryption Standard（AES）のみ（`0x18`）へ移行しています[[4]](#ch74-ref-4)。2026年7月の更新では、切り戻し用の `RC4DefaultDisablementPhase` のサポートが撤去され、強制だけが残ります[[4]](#ch74-ref-4) | RC4 専用 [keytab](../GLOSSARY.md#term-keytab) を使うサービスが失敗するため、段階1・2でイベント `4769` を調べて AES 化する。7月以降は設定で元の動作へ戻せないため、RC4 が要るサービスは、そのアカウントの `msDS-SupportedEncryptionTypes` に明示する |
| **Lightweight Directory Access Protocol（LDAP）署名・チャネルバインディング** | 新規 2025 展開では [LDAP 署名](../GLOSSARY.md#term-ldap-signing)必須（`LDAP server signing requirements enforcement` 既定有効）と[チャネルバインディング](../GLOSSARY.md#term-ldap-channel-binding)（CBT）の `When supported`・監査イベント `3074`・`3075` が既定です。アップグレード時は、サーバー側の署名ポリシーが明示設定されていればその値を維持し、未設定なら Windows Server 2025 の既定（署名必須）になります。TLS 1.3 と機密属性の暗号化必須も導入されました[[1]](#ch74-ref-1)[[10]](#ch74-ref-10) | 未署名 LDAP や CBT 非対応アプリは、段階1・2でイベント `2887`・`2889`・`3039`・`3074`・`3075` を確認して対応する |
| **Kerberos 証明書認証と強い証明書マッピング** | Public Key Cryptography for Initial Authentication in [Kerberos](../GLOSSARY.md#term-kerberos)（[PKINIT](../GLOSSARY.md#term-pkinit)）で暗号アジリティを導入しハードコードされた旧アルゴリズム依存を排除。KB5014754 の完全強制で弱い証明書マッピングを拒否[[1]](#ch74-ref-1)[[5]](#ch74-ref-5) | 非 [Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）証明書など弱い対応付けの端末は、KDC イベント `39`・`41` を事前解消する |
| **NetBIOS 探索・旧式パスワード変更・NTLMv1** | NetBIOS による DC 探索[[18]](#ch74-ref-18)と旧式セキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）のリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）パスワード変更メソッドを既定で拒否。NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）の NTLMv1 を削除し、Server Message Block（SMB）の外向き NTLM ブロックを追加[[1]](#ch74-ref-1)[[11]](#ch74-ref-11)[[12]](#ch74-ref-12) | [Domain Name System](../GLOSSARY.md#term-dns)（DNS）の `_msdcs` [SRV](../GLOSSARY.md#term-srv) 解決を正常化し、旧式ツールと NTLM 依存を段階2で解消する |
| **新機能（サービスアカウント・ローカル管理者パスワード管理・32KB ページ）** | 委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）、[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（Windows LAPS）のイメージロールバック検出・自動アカウント管理・パスフレーズ、および 32KB データベースページ[[1]](#ch74-ref-1)[[7]](#ch74-ref-7)[[8]](#ch74-ref-8)[[12]](#ch74-ref-12) | dMSA と Windows LAPS の新機能は機能レベル 2016 のまま段階3から利用開始できる。パスフレーズは Windows 11 24H2 および Windows Server 2025 以降の管理対象デバイスで利用でき、Windows Server 2025 の DC は不要。32KB ページは段階6で任意有効化する |

<a id="ch74-ov-decisions" name="ch74-ov-decisions"></a>

### 1.3 機能レベルを上げる判断と32KB ページを有効にするかの判断

移行の各段階は、あとから元に戻せる範囲（可逆性）が大きく異なります。機能レベルの引き上げは 32KB ページの有効化前なら戻せますが、有効化は戻せません。どちらも、必要な前提と業務要件を満たしてから実施してください[[2]](#ch74-ref-2)[[3]](#ch74-ref-3)[[13]](#ch74-ref-13)。

| 判断対象 | 実施の必須度 | 実施後の制約と可逆性 | 進める判断基準 |
| --- | --- | --- | --- |
| **DC の OS の入れ替え（段階3・4）** | 必須（OS サポート維持のため） | 段階4で旧 DC を降格する前までなら 2025 DC を降格して元へ戻せる（機能レベル 2016 の間は旧 OS DC の再昇格も可能） | 段階1・2の前提確認と古い認証・暗号依存の解消が完了していること |
| **機能レベル 2025 への引き上げ（段階5）** | 推奨（32KB ページを使う場合は必須） | 2022 以前の DC を追加不可。ただし 32KB ページ有効化前なら PowerShell で `Windows2016` へ引き下げ可能[[13]](#ch74-ref-13) | 全ドメインの全 DC が 2025 へ入れ替え済みで、旧 OS の DC を戻す予定がないこと |
| **32KB ページの有効化（段階6）** | **任意**（大規模多値属性などの要件がある場合） | **不可逆**（戻せない範囲は[3.1節](#ch74-rollback-boundaries)）。有効化前の 8KB バックアップは[フォレスト回復](../GLOSSARY.md#term-forest-recovery)以外で復元不可[[2]](#ch74-ref-2)[[13]](#ch74-ref-13) | 全 DC（[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）含む）が `32768` かつ、32KB 対応バックアップからの隔離復元試験とメモリー余力確認を完了していること[[2]](#ch74-ref-2) |

上書きアップグレードした DC と新しく昇格させた DC では、OS 名が同じでもデータベース形式が異なります（[図74-2](#figure-74-windows-server-2025-migration-03)）。

<a id="figure-74-windows-server-2025-migration-03" name="figure-74-windows-server-2025-migration-03"></a>

![図74-2 上書きアップグレードした DC と新しく昇格させた DC の比較](../images/74-windows-server-2025-migration-03.png)

**図74-2**　上書きアップグレードした DC と新しく昇格させた DC の比較

[図74-2](#figure-74-windows-server-2025-migration-03)が示すように、OS はどちらも Windows Server 2025 ですが、上書きアップグレードした DC は既存の 8KB 形式 DB を使い続けるため `msDS-JetDBPageSize` が `8192` となり、1台でも残っていると 32KB ページの任意機能を有効化できません。新しく昇格させた DC は 32KB 対応形式（`32768`）で DB を作成し、任意機能を有効化するまで 8KB シミュレーションで動作します[[2]](#ch74-ref-2)。

<a id="ch74-basics" name="ch74-basics"></a>

## 2. 段階ごとの進め方

<a id="ch74-stage1-assessment" name="ch74-stage1-assessment"></a>
<a id="ch74-migration-prerequisites" name="ch74-migration-prerequisites"></a>
<a id="ch74-migration-prerequisites-f0f4013" name="ch74-migration-prerequisites-f0f4013"></a>
<a id="ch74-migration-prerequisites-auth" name="ch74-migration-prerequisites-auth"></a>

### 2.1 段階1 事前の調査

**目的**

Windows Server 2025 の DC を昇格させるための前提条件を満たしているかを確認し、移行後に認証失敗を起こし得る古いプロトコルや暗号への依存を現行 DC のログから洗い出します。

**始める条件**

- 移行対象のフォレストと全ドメインの DC 一覧、バックアップ取得状況、および変更管理の承認体制が整っていること。
- Domain Admins および Enterprise Admins 相当の読み取り確認権限があること。

**作業**

DC を 1台も入れ替えないうちに、次の4点を現行の DC で確認します。

1. **機能レベルの最小要件を確認する**：Windows Server 2025 の DC は 2012 R2 以下の機能レベルでは動作せず、昇格がブロックされます（[第23章 2.2節](23-functional-levels.md#ch23-dc-compatibility)、[第24章 2.3節](24-installation-promotion.md#ch24-promotion-prerequisites)）[[3]](#ch74-ref-3)。全ドメインの[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）とフォレスト機能レベル（FFL）が Windows Server 2016 以上であることを確認します。
2. **SYSVOL の DFSR 移行状態を確認する**：旧ファイル複製サービス（[FRS](../GLOSSARY.md#term-frs)）を SYSVOL の複製に使えるのは Windows Server 2016 までで、2016 以上の機能レベルでは DFSR が必須です。FRS が残るドメインには 2025 DC を追加できません[[3]](#ch74-ref-3)。プライマリドメインコントローラー（PDC）エミュレーターで `dfsrmig /getglobalstate` が `Eliminated` を返すのは、ドメインの目標状態です。全 DC が到達したかどうかは、`dfsrmig /getmigrationstate` と、各 DC の `DFSR-LocalSettings` の `msDFSR-Flags`（`48`）で確認します（[第13章 2.7節](13-sysvol-dfsr.md#ch13-frs-migration)）。
3. **複製・バックアップ・操作マスター到達性を確認する**：`repadmin /replsummary` で複製エラーがないことを確認し、全 DC の[システム状態バックアップ](../GLOSSARY.md#term-system-state)が正常に取得できていることを確かめます。最初の 2025 DC の昇格には[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）のうち[スキーママスター](../GLOSSARY.md#term-schema-master)と[インフラストラクチャマスター](../GLOSSARY.md#term-infrastructure-master)、どの DC の追加でも[相対識別子](../GLOSSARY.md#term-rid)（RID）を割り当てる [RID マスター](../GLOSSARY.md#term-rid-master)への到達性が必要です[[6]](#ch74-ref-6)。新サーバーのシステム要件とアプリケーション互換性も確認します[[6]](#ch74-ref-6)。
4. **古い認証・暗号への依存を 5つの領域で監査する**：現行 DC の監査ログを有効化し、Kerberos RC4、[強い証明書マッピング](../GLOSSARY.md#term-strong-certificate-mapping)、LDAP 署名と CBT、NetBIOS DC 探索と旧式 SAM RPC、および NTLM の廃止・制限という5領域で影響を受ける機器・アプリを特定します（内部仕様とイベント番号の詳細は[3.2節](#ch74-migration-prerequisites-635ba9a)）。

事前に監査する5つの領域と確認イベントの対応を[図74-3](#figure-74-windows-server-2025-migration-02)に示します。

<a id="figure-74-windows-server-2025-migration-02" name="figure-74-windows-server-2025-migration-02"></a>

![図74-3 古い依存を見つける5つの観測点](../images/74-windows-server-2025-migration-02.png)

**図74-3**　古い依存を見つける5つの観測点

[図74-3](#figure-74-windows-server-2025-migration-02)に示した5つの領域は、Windows Server 2025 の既定強化や最近の更新で認証が拒否され得る対象です。DC を入れ替える前に現行 DC でイベントを収集し、月次バッチや連携機器を含めて影響を受ける機器とアプリを一覧にしてください。

**終わる条件**

- [ ] 全ドメインの DFL と FFL が Windows Server 2016 以上であることを確認した（未達なら段階2の作業計画へ組み込んだ）。
- [ ] `dfsrmig /getglobalstate` が `Eliminated` かつ全 DC の `msDFSR-Flags = 48` であることを確認した（未達なら段階2の作業計画へ組み込んだ）。
- [ ] `repadmin /replsummary` で複製エラーが 0件であり、FSMO 到達性とバックアップ健全性を確認した。
- [ ] 古い認証・暗号 5領域の監査ログを収集し、対処対象の一覧を作成した。

`dfsrmig` が SYSVOL の DFSR 移行状態を、`Get-ADForest` と `Get-ADDomain` が機能レベルを返します（[4.2節](#ch74-observe-all-dc-dfsr-eliminated)）。

```powershell
dfsrmig /getglobalstate; (Get-ADForest).ForestMode; (Get-ADDomain).DomainMode
```

<a id="ch74-stage2-remediation" name="ch74-stage2-remediation"></a>

### 2.2 段階2 古い依存を解消する

**目的**

段階1で見つかった前提未達（2012 R2 以下の機能レベルや FRS 残存）と、Windows Server 2025 の既定強化で失敗する古い認証・暗号依存を解消し、2025 DC を安全に投入できる状態にします。

**始める条件**

- 段階1の棚卸しが完了し、依存しているシステム・機器の所有者と修正スケジュールが合意されていること。

**作業**

1. **機能レベル 2016 以上と SYSVOL DFSR 移行を完了する**：2012 R2 以前の DC が残っていれば先に降格し、機能レベルを 2016 へ上げます[[3]](#ch74-ref-3)。SYSVOL が FRS のままの場合は、[第13章 2.7節](13-sysvol-dfsr.md#ch13-frs-migration)の手順で状態 3（`Eliminated`）まで完了させ、全 DC の `msDFSR-Flags` が `48` になったことを確かめます。
2. **Kerberos RC4 依存を AES へ移行する**：イベント `4769` で `Ticket Encryption Type = 0x17` が出たサービスアカウントや機器について、`msDS-SupportedEncryptionTypes` と keytab を AES128／AES256 対応へ更新します（[第31章 3.4節](31-kerberos.md#ch31-encryption-selection)）[[4]](#ch74-ref-4)。
3. **強い証明書マッピングへ切り替える**：KDC イベント `39`・`41` に記録された証明書について、AD CS 証明書は[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）拡張付きへ再発行し、非 AD CS 証明書には `altSecurityIdentities` の強いマッピングを構成します（[第58章 3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline)）[[5]](#ch74-ref-5)。
4. **LDAP の署名と CBT を是正する**：イベント `2887`・`2889`・`3039`・`3074`・`3075` で特定した LDAP クライアントを、[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）または [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）署名に対応させます。LDAPS を使うクライアントは、CBT にも対応させます（[第18章 2.8節](18-ldap-security.md#ch18-policy-rollout)）[[10]](#ch74-ref-10)。
5. **NetBIOS 探索と SAM RPC を是正する**：全端末の `_msdcs` SRV 名前解決を正常化し、旧式パスワード変更ツールを Kerberos／LDAPS へ移行します[[12]](#ch74-ref-12)。
6. **NTLMv1 を廃止する**：イベント `8001`〜`8004` と `4624`（NTLM）で検出した NTLMv1 の利用を廃止します（[第32章 3.5節](32-ntlm-authentication.md#ch32-restrict-ntlm)）[[11]](#ch74-ref-11)[[12]](#ch74-ref-12)。

**終わる条件**

- [ ] 全ドメインが機能レベル 2016 以上、かつ全 DC で SYSVOL が DFSR（`Eliminated`、`msDFSR-Flags = 48`）へ移行完了した。
- [ ] 監査ログ上で RC4（`4769` の `0x17`）、弱い証明書マッピング（`39`・`41`）、未署名 LDAP／CBT 失敗（`2889`・`3039`・`3074`・`3075`）、NTLMv1 の業務依存が解消または例外管理された。

`Get-WinEvent` が、未署名 LDAP・CBT の失敗イベント（`Directory Service` ログ）と強い証明書マッピングの失敗イベント（`System` ログの KDC `39`・`41`）を返します。1件でも返れば、その依存が残っています（Kerberos RC4 を含む詳細は[4.3節](#ch74-observe-stage2-remediation)）。

```powershell
Get-WinEvent -FilterHashtable @{LogName='Directory Service'; Id=2887,2889,3039,3074,3075} -MaxEvents 10 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,LevelDisplayName -AutoSize; Get-WinEvent -FilterHashtable @{LogName='System'; ProviderName='Microsoft-Windows-Kerberos-Key-Distribution-Center'; Id=39,41} -MaxEvents 10 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,LevelDisplayName -AutoSize
```

<a id="ch74-stage3-promote-dc" name="ch74-stage3-promote-dc"></a>
<a id="ch74-replacement-dc-promotion" name="ch74-replacement-dc-promotion"></a>
<a id="ch74-replacement-dc-promotion-4124410" name="ch74-replacement-dc-promotion-4124410"></a>
<a id="ch74-replacement-dc-promotion-8ebca18" name="ch74-replacement-dc-promotion-8ebca18"></a>

### 2.3 段階3 新しい DC を昇格する

**目的**

クリーンインストールした Windows Server 2025 サーバーを DC として昇格させ、[スキーマ](../GLOSSARY.md#term-schema)拡張（`objectVersion = 91`）と 32KB 対応 DB 形式（`msDS-JetDBPageSize = 32768`）の配置を完了します。あわせて、機能レベル 2016 のまま利用できる新機能の展開判断を行います。

**始める条件**

- 段階2が完了し、FSMO（スキーママスター、インフラストラクチャマスター、RID マスター）へ到達できること。
- 最初の 2025 DC 昇格を行うアカウントが Schema Admins、Enterprise Admins、および Domain Admins に属していること[[6]](#ch74-ref-6)。
- 昇格直前の全 DC の複製正常性とバックアップが確認済みであること。

**作業**

1. **クリーンインストールした 2025 サーバーを昇格する**：新しく Windows Server 2025 をインストールしたサーバーへ [AD DS](../GLOSSARY.md#term-ad-ds) 役割を追加し、`Install-ADDSDomainController` でネットワーク越しに複製して昇格します。既存の 2019／2022 DC を上書きアップグレードすると従来の 8KB 形式のデータベースを引き継ぐため、新規昇格による入れ替えを使います（上書きアップグレードは 64ビット版どうしのサポート経路のみ対象です[[6]](#ch74-ref-6)）。ネットワーク越しの新規昇格により、DB は 32KB 対応形式（有効化までは 8KB シミュレーション、`msDS-JetDBPageSize = 32768`）で作成されます[[2]](#ch74-ref-2)[[6]](#ch74-ref-6)。メディアからのインストール（[IFM](../GLOSSARY.md#term-ifm)）を使う場合は、昇格後の DC の `msDS-JetDBPageSize` を必ず確認してください（[第4章 2.2.3節](04-database-32k-pages.md#ch04-database-states-2539f5e)、IFM 作成は[第24章 3.1節](24-installation-promotion.md#ch24-deployment-inputs)）。
2. **Adprep の自動実行とスキーマ更新を確認する**：最初の 2025 DC を新規昇格させると、昇格処理の中で `adprep /forestprep` と `adprep /domainprep` が自動実行され[[6]](#ch74-ref-6)、スキーマの `objectVersion` が `91` になります（スキーマ更新ファイル `Sch89`〜`Sch91` が適用されます）[[1]](#ch74-ref-1)。あわせて `ForestUpdates`・`DomainUpdates` の `revision` も `18` へ更新されます（[第2章 3.3節](02-schema.md#ch02-versions)、[第24章 2.4節](24-installation-promotion.md#ch24-permissions-and-adprep)）。やむを得ず既存 DC を上書きアップグレードする場合は、事前に手動で `adprep` を実行する必要があります[[6]](#ch74-ref-6)。スキーマ拡張は元に戻らず、全 DC へ複製されます。最初の 2025 DC を昇格する前に、変更管理の手順で承認を得てください。
3. **機能レベル 2016 のままで使える 2025 の機能を確認する**：全 DC の入れ替え前でも、スキーマ更新と 2025 DC の配置により次の2機能を使い始められます。
   - **dMSA への移行**：機能レベル 2025 も全 DC の 2025 化も不要で、ホストが [DC ロケーター](../GLOSSARY.md#term-dc-locator)で 2025 DC に到達できれば利用できます（[第35章 2.5.2節](35-managed-service-accounts.md#ch35-dmsa-host-identity-8cefaea)）。dMSA は Windows Server 2025 で導入された機能です[[7]](#ch74-ref-7)。脆弱性 CVE-2025-53779 への対策として、2025 DC へ 2025年8月以降の更新を適用し、dMSA 作成権限を限定してください（[第35章 3.1.3節](35-managed-service-accounts.md#ch35-managed-account-security-8b26faf)）。
   - **Windows LAPS の 2025 新機能**：イメージロールバック検出に使う `msLAPS-CurrentPasswordVersion` 属性は、最初の 2025 DC の昇格でスキーマに追加されます。`Update-LapsADSchema` では追加されません[[8]](#ch74-ref-8)。この機能は、2025 DC が1台あれば Windows 11 24H2／Windows Server 2025 で動作します。自動アカウント管理とパスフレーズは対応デバイスで利用でき、パスフレーズには 2025 DC を置く必要はありません[[8]](#ch74-ref-8)（[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)）。

新規昇格と上書きアップグレードにおける Adprep 実行の違いを[図74-4](#figure-74-windows-server-2025-migration-04)に示します。

<a id="figure-74-windows-server-2025-migration-04" name="figure-74-windows-server-2025-migration-04"></a>

![図74-4 最初の 2025 DC を入れるときの Adprep](../images/74-windows-server-2025-migration-04.png)

**図74-4**　最初の 2025 DC を入れるときの Adprep

[図74-4](#figure-74-windows-server-2025-migration-04)で対比したように、新規昇格では `forestprep` と `domainprep` が自動実行される一方、上書きアップグレードでは事前の手動実行が必要です。完了後はスキーマの `objectVersion` が 91 となり、全 DC へ複製されます。

機能レベル 2016 のまま使い始められる dMSA と Windows LAPS の条件を[図74-5](#figure-74-windows-server-2025-migration-05)に示します。

<a id="figure-74-windows-server-2025-migration-05" name="figure-74-windows-server-2025-migration-05"></a>

![図74-5 機能レベル 2016 のまま使える dMSA と Windows LAPS の新機能](../images/74-windows-server-2025-migration-05.png)

**図74-5**　機能レベル 2016 のまま使える dMSA と Windows LAPS の新機能

[図74-5](#figure-74-windows-server-2025-migration-05)のとおり、dMSA 移行と Windows LAPS の新機能は、機能レベルを 2025 へ引き上げる前でも 2025 DC と対応デバイスの条件を満たせば先行展開できます。

**終わる条件**

- [ ] 各サイトに必要な台数の新規 Windows Server 2025 DC（DNS・[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）冗長を含む）が昇格完了した。
- [ ] スキーマ `objectVersion` が `91`、`ForestUpdates`・`DomainUpdates` の `revision` が `18` であることを確認した。
- [ ] 新規昇格した全 2025 DC の `msDS-JetDBPageSize` が `32768` であり、`repadmin /replsummary` と `SYSVOL`／`NETLOGON` 共有が正常であることを確認した。

次のコマンドは、スキーマの `objectVersion` と、各 DC の `msDS-JetDBPageSize` を返します（詳細は[4.4節](#ch74-observe-adprep-revisions-logs)および[4.6節](#ch74-functional-level-32kb-f2f5f05)）。

```powershell
(Get-ADObject (Get-ADRootDSE).schemaNamingContext -Properties objectVersion).objectVersion; Get-ADObject -SearchBase "CN=Sites,$((Get-ADRootDSE).configurationNamingContext)" -LDAPFilter '(objectClass=nTDSDSA)' -Properties msDS-JetDBPageSize | Select-Object @{N='DC';E={($_.DistinguishedName -split ',')[1]}},msDS-JetDBPageSize
```

<a id="ch74-stage4-demote-dc" name="ch74-stage4-demote-dc"></a>
<a id="ch74-functional-level-32kb-c51a0a0" name="ch74-functional-level-32kb-c51a0a0"></a>

### 2.4 段階4 古い DC を降格する

**目的**

FSMO 役割、GC、DNS 参照先、および周辺機器の固定宛先を Windows Server 2025 DC へ計画的に切り替えたうえで、旧 OS の DC を正常に降格し、孤立メタデータを残さずに撤去します。

**始める条件**

- 段階3が完了し、各サイトで 2025 DC が DNS・GC・認証・複製を安定稼働させていること。
- 旧 DC を IP アドレスやホスト名で固定指定している機器・アプリの切り替え計画が整っていること。

**作業**

旧 DC の降格は、役割の移管と参照元の切り替えを済ませてから段階的に進めます。

1. **GC・DNS・DHCP・NTP・固定宛先を切り替える**：各サイトで 2025 DC が GC を保持し、DNS ゾーンが正常に複製されていることを確認します。次の設定で旧 DC を直接指定している場合は、2025 DC へ切り替えます。
   - Dynamic Host Configuration Protocol（DHCP）スコープオプション
   - 固定 IP サーバーの DNS 参照先
   - [Network Time Protocol](../GLOSSARY.md#term-ntp)（NTP）参照先
   - LDAP・Remote Authentication Dial-In User Service（RADIUS）などの接続先
2. **FSMO 役割を計画的に移管する**：旧 DC が保持している 5つの FSMO 役割を、PowerShell の `Move-ADDirectoryServerOperationMasterRole` で 2025 DC へ転送します（[第14章 2.8節](14-operations-masters.md#ch14-transfer-seizure)）[[6]](#ch74-ref-6)。役割番号 `0`〜`4`（[PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)、RID マスター、インフラストラクチャマスター、スキーママスター、[ドメイン名前付けマスター](../GLOSSARY.md#term-domain-naming-master)）または役割名で指定できます。転送後は `Get-ADDomain` と `Get-ADForest` で新しい保持者を確認します[[6]](#ch74-ref-6)。
3. **旧 OS の DC を正常降格する**：Domain Admins 権限で旧 DC 上から `Uninstall-ADDSDomainController`（またはサーバーマネージャーの役割と機能の削除ウィザード）を実行し、正常に降格します（[第24章 2.9節](24-installation-promotion.md#ch24-dc-demotion)）[[14]](#ch74-ref-14)。降格時にローカル Administrator の新しいパスワードを設定します。他の DC と通信できる状態で `-ForceRemoval`（強制降格）を使ったり、降格前に Deployment Image Servicing and Management（DISM）で AD DS 役割を削除したりすると、起動不能や孤立メタデータの原因になります[[14]](#ch74-ref-14)。
4. **降格後のメタデータと DNS レコードを確認する**：降格後に `Get-ADDomainController -Filter *` で旧 DC が一覧から消えたこと、複製エラーが出ていないこと、DNS の NS／SRV レコードに旧 DC が残っていないことを確かめます。降格の完了後にサーバーを再起動し、恒久撤去する場合は `Uninstall-WindowsFeature -Name AD-Domain-Services -IncludeManagementTools` で役割バイナリを削除します[[14]](#ch74-ref-14)。

参照先切り替えから FSMO 移管・旧 DC 降格・事後確認までの順序を[図74-6](#figure-74-windows-server-2025-migration-08)に示します。

<a id="figure-74-windows-server-2025-migration-08" name="figure-74-windows-server-2025-migration-08"></a>

![図74-6 FSMO 移管・DNS/GC 切替・旧 DC 降格の順序と確認点](../images/74-windows-server-2025-migration-08.png)

**図74-6**　FSMO 移管・DNS/GC 切替・旧 DC 降格の順序と確認点

[図74-6](#figure-74-windows-server-2025-migration-08)の順序で、参照先の切り替えと FSMO 転送を完了してから `Uninstall-ADDSDomainController` を実行すると、業務通信の中断や孤立メタデータの発生を防げます。

**終わる条件**

- [ ] 5つの FSMO 役割がすべて Windows Server 2025 DC へ移管された。
- [ ] クライアント・サーバーの DNS 参照先および LDAP／RADIUS／NTP の固定宛先が 2025 DC へ切り替わった。
- [ ] 全旧 OS DC が `Uninstall-ADDSDomainController` で正常降格され、全ドメインの残存 DC が Windows Server 2025 のみになった。
- [ ] `repadmin /replsummary` で失敗が 0件であり、DNS の NS／SRV レコードに旧 DC が残っていない。

`Get-ADDomainController` が、全 DC の OS、GC かどうか、FSMO の保持者を返します（詳細は[4.5節](#ch74-observe-stage4-demote)）。

```powershell
Get-ADDomainController -Filter * | Select-Object Name,OperatingSystem,IsGlobalCatalog,@{N='FSMO';E={$_.OperationMasterRoles -join ','}} | Format-Table -AutoSize
```

<a id="ch74-stage5-functional-level" name="ch74-stage5-functional-level"></a>

### 2.5 段階5 機能レベルを2025に上げる

**目的**

全 DC が Windows Server 2025 になったドメインから順にドメイン機能レベルを `Windows2025Domain` へ引き上げ、全ドメインで引き上げが終わった段階でフォレスト機能レベルを `Windows2025Forest` へ引き上げます。

**始める条件**

- 対象ドメイン（フォレスト機能レベルの場合はフォレスト内の全ドメイン）に、Windows Server 2022 以前の DC が 1台も残っていないこと[[3]](#ch74-ref-3)。
- DFL 引き上げには Domain Admins 権限と PDC エミュレーターへの到達性、FFL 引き上げには Enterprise Admins 権限とドメイン名前付けマスターへの到達性があること[[15]](#ch74-ref-15)[[16]](#ch74-ref-16)（[第23章 2.3節](23-functional-levels.md#ch23-raise-prerequisites)）。

**作業**

1. **ドメイン機能レベルを上げる**：ドメイン内のすべての DC が 2025 になったら、PDC エミュレーターへ接続し、`Set-ADDomainMode -Identity <ドメイン DNS 名> -DomainMode Windows2025Domain` を実行します。Active Directory Domains and Trusts でも引き上げられます[[15]](#ch74-ref-15)[[16]](#ch74-ref-16)[[17]](#ch74-ref-17)。ドメインの機能レベルはフォレストより高くてよいため、2022 の DC が残る別ドメインがあっても、入れ替え済みのドメインだけを先に引き上げられます[[3]](#ch74-ref-3)。
2. **フォレスト機能レベルを上げる**：フォレスト内の全ドメインの全 DC が 2025 になったら[[3]](#ch74-ref-3)、Enterprise Admins 権限でドメイン名前付けマスターへ接続し、`Set-ADForestMode -Identity <フォレスト ルート DNS 名> -ForestMode Windows2025Forest` を実行します[[15]](#ch74-ref-15)[[16]](#ch74-ref-16)[[17]](#ch74-ref-17)。

複数ドメイン環境におけるドメイン機能レベルとフォレスト機能レベルの引き上げ条件を[図74-7](#figure-74-windows-server-2025-migration-06)に示します。

<a id="figure-74-windows-server-2025-migration-06" name="figure-74-windows-server-2025-migration-06"></a>

![図74-7 ドメインとフォレストの機能レベルを上げる条件](../images/74-windows-server-2025-migration-06.png)

**図74-7**　ドメインとフォレストの機能レベルを上げる条件

[図74-7](#figure-74-windows-server-2025-migration-06)のように、2つのドメインを持つフォレストでは、全 DC が 2025 になったドメイン A を先に `Windows2025Domain` へ上げられます。一方、2022 の DC が残るドメイン B は上げられず、`Windows2025Forest` へ上げられるのは全ドメインの全 DC が 2025 になってからです。段階6の 32KB ページを有効化する前であれば、`Set-ADForestMode` と `Set-ADDomainMode` で機能レベル 2016 へ引き下げられます[[13]](#ch74-ref-13)。

**終わる条件**

- [ ] 全ドメインの `DomainMode` が `Windows2025Domain` になっている。
- [ ] フォレストの `ForestMode` が `Windows2025Forest` になっている。
- [ ] 機能レベル引き上げ後、全 DC への複製が正常に完了している。

`Get-ADForest` と `Get-ADDomain` が、フォレストと各ドメインの機能レベルを返します（詳細は[4.6節](#ch74-functional-level-32kb-f2f5f05)）。

```powershell
(Get-ADForest).ForestMode; (Get-ADForest).Domains | ForEach-Object { Get-ADDomain $_ | Select-Object DNSRoot,DomainMode }
```

<a id="ch74-stage6-enable-32k" name="ch74-stage6-enable-32k"></a>
<a id="ch74-functional-level-32kb" name="ch74-functional-level-32kb"></a>
<a id="ch74-functional-level-32kb-enable" name="ch74-functional-level-32kb-enable"></a>

### 2.6 段階6 32KB ページを有効にする

**目的**

任意機能である `Database 32k Pages Feature` をフォレスト全体で有効化し、[Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）の 32KB データベースページ（64ビット Long Value ID（LID）、多値属性の約 3,200 値への拡張など）を利用可能にします[[1]](#ch74-ref-1)[[2]](#ch74-ref-2)。この段階は**任意**であり、実行すると**元に戻せません**（[第4章 2.5節](04-database-32k-pages.md#ch04-migration)）[[2]](#ch74-ref-2)。

**始める条件**

- 段階5が完了し、`ForestMode` と全ドメインの `DomainMode` が `Windows2025` であること[[2]](#ch74-ref-2)。
- 構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）上のすべての DC（RODC と子ドメインの DC を含む）の `msDS-JetDBPageSize` が `32768` であり、`8192` や空欄の DC が 1台もないこと[[2]](#ch74-ref-2)。
- フォレストとドメインに複製エラーがないこと[[2]](#ch74-ref-2)。
- GC と FSMO を保持する DC のバックアップを取得・検証し、32KB 対応形式のバックアップを隔離環境で復元する試験を完了していること[[2]](#ch74-ref-2)。
- 32KB ページ有効化に伴うメモリー使用量の増加を許容できるハードウェア余力を確認済みであること[[2]](#ch74-ref-2)。

**作業**

1. **最終確認をする**：コマンドで読む値（機能レベル・全 DC の `msDS-JetDBPageSize`・`EnabledScopes`）と、調査と試験で確かめる条件（複製の正常性・バックアップの復元試験）の両方を満たしていることを確かめます。
2. **任意機能を有効化する**：Enterprise Admins 権限で次のコマンドを実行します[[2]](#ch74-ref-2)。

```powershell
Enable-ADOptionalFeature -Identity 'Database 32k Pages Feature' -Scope ForestOrConfigurationSet -Target '<フォレスト ルート DNS 名>'
```

3. **有効化後の状態を確認する**：`Get-ADOptionalFeature -Filter 'Name -eq "Database 32k Pages Feature"'` の `EnabledScopes` に `CN=Partitions` と各書き込み可能 DC の NTDS Settings の識別名（[DN](../GLOSSARY.md#term-dn)）が入ったこと、および全 DC の複製とメモリー使用量が安定していることを確認します。

有効化前にコマンドで読む値と、調査と試験で確かめる条件の全体像を[図74-8](#figure-74-windows-server-2025-migration-07)に示します。

<a id="figure-74-windows-server-2025-migration-07" name="figure-74-windows-server-2025-migration-07"></a>

![図74-8 32KB ページを有効にする前の確認](../images/74-windows-server-2025-migration-07.png)

**図74-8**　32KB ページを有効にする前の確認

[図74-8](#figure-74-windows-server-2025-migration-07)のとおり、1台でも `8192` の DC が残っていたり、バックアップの復元試験が終わっていなかったりする場合は、この段階を実施しないでください。

**終わる条件**

- [ ] `Get-ADOptionalFeature` で `Database 32k Pages Feature` の `EnabledScopes` に `CN=Partitions` および各書き込み可能 DC が登録された。
- [ ] 有効化後の複製エラーが0件であり、各 DC のメモリー使用量とサービス応答が安定している。
- [ ] 有効化後の 32KB 形式バックアップを新たに取得し、運用バックアップ サイクルへ切り替えた。

`Get-ADOptionalFeature` が、`Database 32k Pages Feature` の `EnabledScopes` を返します。空であれば未有効です（詳細は[4.6節](#ch74-functional-level-32kb-f2f5f05)）。

```powershell
Get-ADOptionalFeature -Filter 'Name -eq "Database 32k Pages Feature"' | Select-Object Name,EnabledScopes
```

<a id="ch74-details" name="ch74-details"></a>

## 3. 詳細と備え

<a id="ch74-rollback-boundaries" name="ch74-rollback-boundaries"></a>

### 3.1 段階別の切り戻し可否と失敗したときの戻し方

前提：[1.3 機能レベルを上げる判断と32KB ページを有効にするかの判断](#ch74-ov-decisions)、[2.3 段階3 新しい DC を昇格する](#ch74-stage3-promote-dc)〜[2.6 段階6 32KB ページを有効にする](#ch74-stage6-enable-32k)

移行の途中で問題が起きたときに取れる切り戻し手段は、到達した段階によって決まります（[図74-9](#figure-74-windows-server-2025-migration-09)）。

<a id="figure-74-windows-server-2025-migration-09" name="figure-74-windows-server-2025-migration-09"></a>

![図74-9 段階別の可逆・不可逆境界と切り戻し手段の対応](../images/74-windows-server-2025-migration-09.png)

**図74-9**　段階別の可逆・不可逆境界と切り戻し手段の対応

[図74-9](#figure-74-windows-server-2025-migration-09)が示すように、段階3・4の時点であれば、DC の追加と降格で DC の構成を元に戻せます。スキーマ拡張は元に戻りません。段階5で機能レベルを 2025 へ上げた後も、段階6を実行する前なら PowerShell で機能レベルを 2016 へ戻して旧 OS の DC を再追加できます[[13]](#ch74-ref-13)。一方、段階6の 32KB ページ有効化を越えると、フォレスト全体を以前のバックアップ時点へ戻すフォレスト回復以外では 8KB シミュレーションへ戻せません[[2]](#ch74-ref-2)。

| 段階 | 変更内容 | 切り戻し可否 | 失敗時・切り戻し時の対処 |
| --- | --- | --- | --- |
| 段階1・2 | 調査と古い依存の解消 | 可（設定変更ごと） | 影響が出た個別ポリシー（LDAP 署名・RC4 例外など）を一時的に元の値へ戻して原因を特定する |
| 段階3 | 2025 DC の昇格とスキーマ拡張（`objectVersion = 91`） | DC は可／スキーマは不可逆 | 2025 DC で問題が出た場合は `Uninstall-ADDSDomainController` で降格できる。スキーマ拡張自体は元に戻らないが、既存の 2016／2019／2022 DC と互換性がある |
| 段階4 | FSMO 移管と旧 OS DC の降格 | 可（段階5 実行前） | 機能レベルが 2016 の間は、必要に応じて旧 OS（2016／2019／2022）の DC を新規昇格して戻せる |
| 段階5 | 機能レベル 2025 への引き上げ | **条件付きで可**（段階6実行前） | 32KB ページを有効化していなければ、Enterprise Admins／Domain Admins が `Set-ADForestMode` → `Set-ADDomainMode` の順で `Windows2016` へ引き下げられる。フォレスト機能レベルの引き下げはスキーママスター、ドメイン機能レベルの引き下げは PDC エミュレーターに接続して実行する[[13]](#ch74-ref-13) |
| 段階6 | `Database 32k Pages Feature` の有効化 | **不可逆** | 8KB シミュレーションへの戻しや機能レベル引き下げは不可。重大障害時は承認されたフォレスト回復手順（[第66章](66-post-compromise-forest-recovery.md#ch66-overview)）で有効化前の時点へ戻す[[2]](#ch74-ref-2)[[13]](#ch74-ref-13) |

<a id="ch74-migration-prerequisites-635ba9a" name="ch74-migration-prerequisites-635ba9a"></a>

### 3.2 Windows Server 2025 移行前に解消する古い認証・暗号依存の内部仕様

前提：[2.1 段階1 事前の調査](#ch74-stage1-assessment)、[2.2 段階2 古い依存を解消する](#ch74-stage2-remediation)

Windows Server 2025 の DC と 2025〜2026年の更新プログラムで既定が強化される 5つの領域の変更点は、RC4、証明書マッピング、LDAP、NetBIOS・SAM RPC、NTLM の順に、次の表のとおりです。

| 監査・解消する領域 | Windows Server 2025 と 2025〜2026年の更新での変更点 | 事前に有効化・確認するイベントと参照章 |
|---|---|---|
| **1. Kerberos RC4 依存の解消** | KB5073381 により `msDS-SupportedEncryptionTypes` 未設定アカウントへの KDC 既定が AES のみ（`0x18`）へ移行し、2025 DC は RC4 の TGT も発行しない。KB5073381 の段階は、2026年1月の監査、4月の既定の切り替えと手動の切り戻し、7月の切り戻し用設定（`RC4DefaultDisablementPhase`）と Audit mode の撤去の3つで、7月以降は強制だけが残る。古い RC4 専用 keytab などを持つサービスが失敗する[[1]](#ch74-ref-1)[[4]](#ch74-ref-4) | DC のイベント `4769` の `Ticket Encryption Type`（`0x17`）と `Available Keys`、および System ログの Kdcsvc イベント `201`〜`209`（[第31章 3.4.3節](31-kerberos.md#ch31-encryption-selection-0414b7a)）を調査し、keytab 更新または一時例外を整理する（[第31章 3.4節](31-kerberos.md#ch31-encryption-selection)、[第62章 3.2節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection)） |
| **2. 強い証明書マッピング** | KB5014754 の完全強制（2025年9月以降は互換モードへの切り戻しも廃止）により、SID 拡張も強い `altSecurityIdentities` もない証明書による PKINIT／Schannel 認証が拒否される[[5]](#ch74-ref-5) | 全 DC の KDC イベント `39`・`41` などを確認し、非 AD CS 証明書には Issuer＋Serial などの強いマッピングを構成する（[第58章 3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline)） |
| **3. LDAP 署名とチャネルバインディングトークン（CBT）** | 新規 2025 展開では `LDAP server signing requirements enforcement` が既定有効となり LDAP 署名必須・CBT `When supported` が既定。アップグレード時は、サーバー側の署名ポリシーが明示設定されていればその値を維持し、未設定なら Windows Server 2025 の既定（署名必須）になる[[10]](#ch74-ref-10)[[12]](#ch74-ref-12) | Directory Service ログの `2887`（許可した未署名・平文バインドの集計）と `2889`（クライアントごとの IP。診断レベル 2）、CBT の `3039`・`3074`・`3075`（`When supported` 以上で診断レベル 2）を収集しアプリ側を TLS／SASL に対応させる（[第18章 2.8節](18-ldap-security.md#ch18-policy-rollout)） |
| **4. NetBIOS DC 探索と SAM RPC** | 2025 では NetBIOS による DC 探索が既定で許可されず（`BlockNetBIOSDiscovery`）[[18]](#ch74-ref-18)、リモートからの SAM RPC の旧式パスワード変更メソッド（`SamrChangePasswordUser`、`SamrOemChangePasswordUser2`、`SamrUnicodeChangePasswordUser2`）も既定で拒否される。AES を使う `SamrUnicodeChangePasswordUser4` は受け付けます。[Protected Users](../GLOSSARY.md#term-protected-users) とドメインメンバーのローカルアカウントは、`SamrUnicodeChangePasswordUser4` も既定で拒否します[[12]](#ch74-ref-12) | 全端末の DNS 設定（`_msdcs` SRV 解決）の正常化と、古いパスワード変更ツールの Kerberos／LDAPS 移行を進める（[第5章 3.3節](05-dns-ad.md#ch05-version-differences)、[第33章 3.2節](33-interactive-logon.md#ch33-credential-protection)） |
| **5. NTLM の廃止・制限** | NTLMv1 は Windows 11 24H2 と Windows Server 2025 で削除、LANMAN と NTLMv2 は非推奨（NTLMv2 は引き続き動作）。2025 と Windows 11 24H2 の SMB クライアントは外向きの NTLM を止められる（`Block NTLM (LM, NTLM, NTLMv2)`）[[9]](#ch74-ref-9)[[11]](#ch74-ref-11) | [グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）`Restrict NTLM: Audit NTLM authentication in this domain` などでイベント `8001`〜`8004` と `4624`（NTLM）を集計し、IP 直指定廃止と[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）登録で Kerberos へ移す（[第20章 2.5節](20-service-publication-spn.md#ch20-spn-registration)、[第32章 3.5節](32-ntlm-authentication.md#ch32-restrict-ntlm)・[4.6節](32-ntlm-authentication.md#ch32-observe-ntlm-audit)） |

AD DS そのものを減らしてクラウドの ID へ移す場合も、これらの依存を一覧にし、件数がゼロになるまでイベントを確かめてください（[第76章 2.2節](76-cloud-identity-migration.md#ch76-ledger)）。

<a id="ch74-functional-level-32kb-prereqs" name="ch74-functional-level-32kb-prereqs"></a>

### 3.3 32KB ページ有効化の内部条件と8KB 混在時の挙動

前提：[2.3 段階3 新しい DC を昇格する](#ch74-stage3-promote-dc)、[2.6 段階6 32KB ページを有効にする](#ch74-stage6-enable-32k)

> [!CAUTION]
> 機能レベル 2025 自体は 32KB ページを有効化する前であれば PowerShell で 2016 まで引き下げられますが、32KB ページの任意機能（`Database 32k Pages Feature`）を有効化した後は機能レベルの引き下げも有効化前の 8KB シミュレーションへの切り戻しもできません（[第23章 2.4節](23-functional-levels.md#ch23-rollback-and-recovery)）[[2]](#ch74-ref-2)。32KB ページの有効化には機能レベル 2025 が必要で、特定のフォレスト機能レベルに結びつく機能を有効化すると、それより低い機能レベルへは戻せません[[13]](#ch74-ref-13)。有効化前の 8KB 形式のバックアップはフォレスト全体を以前の時点へ戻すフォレスト回復を除いて使えなくなるため、有効化の前に 32KB 対応形式のバックアップと隔離環境での復元試験を済ませます（[第4章 2.4節](04-database-32k-pages.md#ch04-irreversibility-and-recovery)）[[2]](#ch74-ref-2)。

OS の名前だけでは、上書きアップグレードした DC と新しく昇格させた DC は見分けられません。`Get-ADDomainController -Filter *` の `OperatingSystem` はどちらも `Windows Server 2025` になるからです。DB の形式は、構成 NC にある各 DC の NTDS Settings（`nTDSDSA`）の `msDS-JetDBPageSize` で見分けます（[4.6節](#ch74-functional-level-32kb-f2f5f05)）。Windows Server 2022 の DC を上書きアップグレードした後、OS の列は 2025 になっても `msDS-JetDBPageSize` が `8192` のまま残る例は[第4章 4.2節](04-database-32k-pages.md#ch04-observe-database-states)にあります。

バックアップメディアにもデータベースのページサイズがそのまま保存されます[[2]](#ch74-ref-2)。32KB ページ任意機能を有効化する前であれば、Windows Server 2025 の DC は 8KB 形式・32KB 形式どちらのバックアップからも復元できますが、有効化した後は 32KB 形式のバックアップからしか通常の DC 復元ができません[[2]](#ch74-ref-2)。また、IFM で昇格させた DC の DB 形式は公開資料に記載がないため、昇格後の `msDS-JetDBPageSize` で確かめてください（IFM にはアカウントの秘密が含まれるため、診断目的で新規作成や複製をしないでください）[[2]](#ch74-ref-2)。

32KB ページの有効化には、`ForestMode` とすべての `DomainMode` が 2025 以降であること、および構成 NC 上のすべての DC（RODC と子ドメインの DC を含む）の `msDS-JetDBPageSize` が `32768` であることが必要です。`8192` または空欄の行や、照会に失敗したドメインがあれば条件を満たしていません。`Get-ADOptionalFeature` の `EnabledScopes` が空なのは、機能の定義は見えているもののまだ有効化されていない状態であり、`msDS-JetDBPageSize = 32768` と表示されても機能が有効であることやバックアップを復元できることまでは示しません。有効化によりページサイズが大きくなることでメモリー使用量が増え、サーバー性能へ影響する点も事前に評価してください[[2]](#ch74-ref-2)。

<a id="ch74-common-failures" name="ch74-common-failures"></a>

### 3.4 よくある失敗

前提：[2.1 段階1 事前の調査](#ch74-stage1-assessment)〜[2.6 段階6 32KB ページを有効にする](#ch74-stage6-enable-32k)

Microsoft Learn の移行・降格・32KB ページ資料で明示されている代表的な失敗要因と回避策は次の表のとおりです[[2]](#ch74-ref-2)[[3]](#ch74-ref-3)[[6]](#ch74-ref-6)[[14]](#ch74-ref-14)。

| 失敗のパターン | 起きる現象・リスク | 回避策 |
| --- | --- | --- |
| **既存 DC を上書きアップグレードして 32KB ページの有効化を進める** | OS は 2025 でも `msDS-JetDBPageSize = 8192` のまま残り、1台でも混在する限り `Database 32k Pages Feature` を有効化できない[[2]](#ch74-ref-2)[[6]](#ch74-ref-6) | クリーンインストールした 2025 サーバーを新規昇格し、上書きアップグレード済み DC は降格して置き換える |
| **FRS 移行や機能レベル 2016 引き上げを済ませずに昇格する** | Windows Server 2025 の昇格前提検査で停止する（2012 R2 以下の機能レベルおよび FRS は非対応）[[3]](#ch74-ref-3) | 段階1で `dfsrmig /getglobalstate`・全 DC の `msDFSR-Flags = 48`・機能レベル 2016 以上を確認・完了してから昇格する |
| **他 DC と通信できるのに強制降格や DISM 削除を行う** | `-ForceRemoval` は孤立メタデータを残して AD や連携製品の障害原因となり、未複製変更が失われる。降格前の DISM による役割削除は起動不能を招く[[14]](#ch74-ref-14) | 必ず `Uninstall-ADDSDomainController` で正常降格し、役割バイナリの削除は降格後に `Uninstall-WindowsFeature` で行う |
| **8KB バックアップの互換性を試さずに 32KB ページを有効化する** | 有効化後は 8KB バックアップで通常の DC 復元ができず、切り戻しもフォレスト回復以外できない[[2]](#ch74-ref-2) | 有効化前に 32KB 対応バックアップを取得し、隔離環境で復元できることとバックアップ製品の対応を検証する |
| **AD DS を導入できない役割と同じサーバーに置く** | Microsoft Hyper-V Server や Remote Desktop Connection Broker を動かすサーバーには AD DS をインストールできない[[6]](#ch74-ref-6) | DC は専用の Windows Server 2025 インスタンスとして構築する |

<a id="ch74-settings-summary" name="ch74-settings-summary"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.1 段階1 事前の調査](#ch74-stage1-assessment)〜[2.6 段階6 32KB ページを有効にする](#ch74-stage6-enable-32k)

移行の判定値は、昇格の最小機能レベル、SYSVOL の DFSR 移行完了値、スキーマと更新リビジョン、機能レベルの引き下げ下限、DC ごとの DB ページ形式、32KB ページ有効化の条件の 6 項目です。既定値と要件は次の表のとおりです。

| 項目 | 場所・対象 | 既定値・条件・上限 | 説明の節 | 実機で確認する節 |
| --- | --- | --- | --- | --- |
| Windows Server 2025 DC 昇格の最小機能レベル | ドメイン／フォレスト機能レベル | `Windows2016Domain`／`Windows2016Forest` 以上（2012 R2 以下では昇格不可）[[1]](#ch74-ref-1)[[3]](#ch74-ref-3) | [2.1節](#ch74-stage1-assessment) | [4.6節](#ch74-functional-level-32kb-f2f5f05) |
| SYSVOL の DFSR 移行完了値 | `dfsrmig`／`CN=DFSR-LocalSettings` の `msDFSR-Flags` | グローバル状態 3（`Eliminated`）、全 DC の `msDFSR-Flags = 48`（`0x30`）が必須 | [2.1節](#ch74-stage1-assessment)、[2.2節](#ch74-stage2-remediation) | [4.2節](#ch74-observe-all-dc-dfsr-eliminated) |
| Windows Server 2025 スキーマ・更新リビジョン | スキーマ NC／`ForestUpdates`・`DomainUpdates` | スキーマ `objectVersion = 91`（スキーマ更新ファイル `Sch89`〜`Sch91` の適用後）[[1]](#ch74-ref-1)、`ActiveDirectoryUpdate` の `revision = 18` | [2.3節](#ch74-stage3-promote-dc) | [4.4節](#ch74-observe-adprep-revisions-logs)、[4.6節](#ch74-functional-level-32kb-f2f5f05) |
| 機能レベル 2025 の引き下げ下限 | `Set-ADForestMode`／`Set-ADDomainMode` | 2025 DC が存在する環境での引き下げ下限は `Windows2016`（32KB ページ有効化前のみ可能）[[13]](#ch74-ref-13) | [2.5節](#ch74-stage5-functional-level)、[3.1節](#ch74-rollback-boundaries) | [4.6節](#ch74-functional-level-32kb-f2f5f05) |
| DC ごとの DB ページ形式（`msDS-JetDBPageSize`） | 構成 NC の各 `nTDSDSA` オブジェクト | 上書きアップグレードした 2025 DC は `8192`（8KB 形式）、新規昇格した 2025 DC は `32768`（32KB 対応形式・有効化前は 8KB シミュレーション）[[2]](#ch74-ref-2) | [1.3節](#ch74-ov-decisions)、[3.3節](#ch74-functional-level-32kb-prereqs) | [4.6節](#ch74-functional-level-32kb-f2f5f05) |
| `Database 32k Pages Feature` の有効化条件 | フォレスト任意機能（`EnabledScopes`） | 全ドメイン・フォレスト機能レベルが 2025 かつ全 DC（RODC 含む）が `32768`。未有効化時は `EnabledScopes` が空、有効化後は戻せません（[3.1節](#ch74-rollback-boundaries)）[[2]](#ch74-ref-2)[[13]](#ch74-ref-13) | [2.6節](#ch74-stage6-enable-32k)、[3.3節](#ch74-functional-level-32kb-prereqs) | [4.6節](#ch74-functional-level-32kb-f2f5f05) |

<a id="ch74-hands-on" name="ch74-hands-on"></a>

## 4. 段階ごとの確認手順

<a id="ch74-ho-tools" name="ch74-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認コマンドの実行には DC またはリモートサーバー管理ツール（RSAT）を導入した管理端末から Domain Admins（フォレスト全体の設定や機能確認には Enterprise Admins）相当の権限を使用します。Windows Server 2022 から上書きアップグレードして 8KB の DB を引き継いだ DC では、`msDS-JetDBPageSize` が `8192` になります。複数の機能にまたがる症状では、どの層で止まったかを先に切り分けます（[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)）。

第4部で状態を変える操作は、FSMO 役割の移管と旧 DC の降格、機能レベルの引き上げと 32KB ページの有効化の 2組です。降格と機能レベルの引き上げは条件つきで戻せますが、32KB ページの有効化は戻せません。変わる内容と戻し方は次の表のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| FSMO 役割の移管と旧 DC の降格 | 役割保持者とドメインの DC 構成が変わる | 旧 DC を降格する前なら、2025 DC を降格して戻せる。旧 DC の降格後も、機能レベルが 2016 の間は旧 OS の DC を再昇格して戻せる。旧 DC を降格する前に、DNS／GC とアプリの参照先を 2025 DC へ必ず切り替える |
| 機能レベルの昇格と 32KB ページの有効化 | フォレスト全体に影響し、32KB ページを有効化した後は元の 8KB 形式へ戻せない | 32KB 有効化前なら PowerShell で機能レベル 2016 へ引き下げ可能。32KB 有効化後は承認されたフォレスト回復計画を使う |

<a id="ch74-observe-all-dc-dfsr-eliminated" name="ch74-observe-all-dc-dfsr-eliminated"></a>

### 4.2 段階1の確認：dfsrmig /getglobalstate と全 DC の DFSR-LocalSettings を確認する

ドメインコントローラーの管理者 PowerShell で、Windows Server 2025 の DC を追加する前提（[2.1節](#ch74-stage1-assessment)）として、`dfsrmig /getglobalstate` でドメインの目標状態が `Eliminated` であることを確認します。さらに、`OU=Domain Controllers` 配下の全 DC の `CN=DFSR-LocalSettings` オブジェクトから `msDFSR-Flags` 属性を読み取り、全 DC が状態 3（`48`＝`0x30`、`Eliminated`）へ到達しているかを確かめます。

```powershell
dfsrmig /getglobalstate
Get-ADObject -SearchBase 'OU=Domain Controllers,DC=ad,DC=example,DC=com' -LDAPFilter '(name=DFSR-LocalSettings)' -Properties msDFSR-Flags | Select-Object @{n='DC';e={($_.DistinguishedName -split ',')[1]}},msDFSR-Flags | Format-Table -AutoSize
```

<a id="ch74-screen-verify-61-08" name="ch74-screen-verify-61-08"></a>

![画面74-1 dfsrmig Eliminated 状態と全 DC の msDFSR-Flags=48 一覧](../images/captures/VERIFY-71-08.png)

**画面74-1**　dfsrmig Eliminated 状態と全 DC の msDFSR-Flags=48 一覧

[画面74-1](#ch74-screen-verify-61-08)では、グローバル状態が `Eliminated` であり、RODC を含むドメイン内の全 5台の DC で `msDFSR-Flags` が `48` になっています。

| DFSR 移行状態（`dfsrmig` / `msDFSR-Flags`） | Windows Server 2025 DC の昇格可否 | 確認すること |
|---|---|---|
| 状態 0〜2（`Start`／`Prepared`／`Redirected`・`48` 未満の DC あり） | **昇格できない**（前提検査で停止） | すべての DC が `Eliminated` へ到達してから再実行する |
| 状態 3（`Eliminated`・全 DC で `msDFSR-Flags = 48`） | **昇格可能** | FRS が完全切り離し済みであり、SYSVOL は DFSR のみで複製される |

<a id="ch74-observe-stage2-remediation" name="ch74-observe-stage2-remediation"></a>

### 4.3 段階2の確認：古い認証・暗号への依存イベントと設定を確認する

[2.2節](#ch74-stage2-remediation)および[3.2節](#ch74-migration-prerequisites-635ba9a)の5領域について、現行 DC のイベントログに古い認証・暗号の記録が残っていないかを確認します。

最初に、Kerberos RC4 の[サービスチケット](../GLOSSARY.md#term-service-ticket)をイベント ビューアー（`eventvwr.msc`）で確認します。

1. `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開きます。
2. 右ペインの `Filter Current Log...`（現在のログをフィルター）を選び、イベント ID の欄に `4769` を入力して［OK］を押します。
3. 一覧のイベントを開き、［詳細］タブ（`Details`）の `EventData` で `TicketEncryptionType` を見ます。`0x17` が RC4 で発行されたサービスチケットです。

`TicketEncryptionType` の値は、イベント ID の欄だけでは絞り込めません。［XML］タブでクエリを手動で編集すると絞り込めます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。同じ条件は、次の XPath 1.0 式で表せます。この式は［XML］タブのクエリにも、`Get-WinEvent -FilterXPath` にも使えます。

```text
*[System[EventID=4769] and EventData[Data[@Name='TicketEncryptionType']='0x17']]
```

PowerShell では、5領域のイベントを次のように確認します。

```powershell
# 1. Kerberos RC4 サービスチケット（TicketEncryptionType = 0x17）の直近件数を確認する
Get-WinEvent -LogName Security -FilterXPath "*[System[EventID=4769] and EventData[Data[@Name='TicketEncryptionType']='0x17']]" -MaxEvents 10 -ErrorAction SilentlyContinue |
    Select-Object TimeCreated, Id

# 2. 強い証明書マッピング（KDC 39・41）と LDAP 署名／CBT（2887・2889・3039・3074・3075）を確認する
Get-WinEvent -FilterHashtable @{LogName='System'; ProviderName='Microsoft-Windows-Kerberos-Key-Distribution-Center'; Id=39,41} -MaxEvents 10 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, LevelDisplayName -AutoSize
Get-WinEvent -FilterHashtable @{LogName='Directory Service'; Id=2887,2889,3039,3074,3075} -MaxEvents 10 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, LevelDisplayName -AutoSize
```

RC4 の `4769`（`0x17`）は業務サービスで 0件になること、KDC の `39`・`41` と CBT の `3039`・`3074`・`3075` は 0件になること、`2887` は 0件で `2889` に業務クライアントが出ないことが、段階2の完了の目安です。イベントごとの意味と判断基準は次の表のとおりです。

| ログ名 / イベント ID | 検出される依存 | 段階2 完了の目安 |
|---|---|---|
| `Security` / `4769`（`0x17`） | RC4 で発行された Kerberos サービスチケット | 業務サービスの RC4 発行が 0件（または例外管理済み） |
| `System`（KDC）/ `39`・`41` | 強いマッピングのない証明書認証 | 対象証明書の再発行または `altSecurityIdentities` 登録後に 0件 |
| `Directory Service` / `2887`・`2889` | 未署名・平文の [LDAP バインド](../GLOSSARY.md#term-ldap-bind) | 2887 の件数が 0、かつ 2889 に業務クライアントが出ない |
| `Directory Service` / `3039`・`3074`・`3075` | LDAP チャネルバインディング非対応・失敗 | CBT 必須化対象のクライアントからの失敗イベントが 0件 |

KB5073381 以降の更新を適用した DC では、`msDS-SupportedEncryptionTypes` が未設定のサービスアカウントにも既定で AES-256 のチケット（暗号化の種類 `0x12`）が発行されます。`msDS-SupportedEncryptionTypes` を `4`（RC4）と明示したアカウントだけが、RC4（`0x17`）に固定されます。属性を `24`（`0x18`、AES128 と AES256）に修正すると、チケットの暗号化の種類は直ちに `0x12` に切り替わります。RC4 だけを提示する要求元のコンピューターは `4768` で `Status : 0xe`（`KDC_ERR_ETYPE_NOTSUPP`）に失敗します（実機の比較画面は[第76章](76-cloud-identity-migration.md#ch76-screen-verify-73-34)）。また、Windows Server 2025 DC における `LDAPServerEnforceIntegrity` と `LDAPServerIntegrity`（`1` と `2`）の切り替えによる平文シンプルバインドの拒否・許可と、受け入れ時に記録されるイベント `2889`（`binding type 1`）の実機比較は[第18章 4.7.2節](18-ldap-security.md#ch18-screen-verify-18-19)で確認できます。

<a id="ch74-observe-adprep-revisions-logs" name="ch74-observe-adprep-revisions-logs"></a>

### 4.4 段階3の確認：ForestUpdates・DomainUpdates の revision と adprep ログを確認する

`adprep` を実行した DC、または最初の 2025 DC を昇格した後の DC で、次の 2つの `revision` 属性を読み取り、Windows Server 2025 向けの `forestprep`・`domainprep`（[2.3節](#ch74-stage3-promote-dc)）が反映済みかを確認します。構成 NC の `CN=ActiveDirectoryUpdate,CN=ForestUpdates` と、ドメイン NC の `CN=ActiveDirectoryUpdate,CN=DomainUpdates,CN=System` です。あわせて `C:\Windows\debug\adprep\logs` のログ有無も確かめます。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext; $dn = (Get-ADDomain).DistinguishedName
Get-ADObject "CN=ActiveDirectoryUpdate,CN=ForestUpdates,$cfg" -Properties revision | Format-List DistinguishedName,revision
Get-ADObject "CN=ActiveDirectoryUpdate,CN=DomainUpdates,CN=System,$dn" -Properties revision | Format-List DistinguishedName,revision
Get-ChildItem C:\Windows\debug\adprep\logs -ErrorAction SilentlyContinue | Select-Object -First 6 Name,LastWriteTime | Format-Table -AutoSize
```

<a id="ch74-screen-verify-61-09" name="ch74-screen-verify-61-09"></a>

![画面74-2 ActiveDirectoryUpdate の Forest/Domain リビジョンと adprep ログ確認](../images/captures/VERIFY-71-09.png)

**画面74-2**　ActiveDirectoryUpdate の Forest/Domain リビジョンと adprep ログ確認

[画面74-2](#ch74-screen-verify-61-09)では、`ForestUpdates` と `DomainUpdates` の `revision` がどちらも Windows Server 2025 に対応する `18` になっており、[4.6節](#ch74-functional-level-32kb-f2f5f05)で確認するスキーマの `objectVersion = 91` と整合しています。最初から Windows Server 2025 で構築されたフォレストの DC では、`adprep` による更新が実行されないため `C:\Windows\debug\adprep\logs` は空になり、既存フォレストへ `adprep`（または 2025 DC の初回昇格）を実行した DC でのみ日時別のログフォルダーが生成されます。

<a id="ch74-observe-stage4-demote" name="ch74-observe-stage4-demote"></a>

### 4.5 段階4の確認：FSMO 役割・DNS 参照先・旧 DC 降格後のメタデータを確認する

[2.4節](#ch74-stage4-demote-dc)の FSMO 移管と旧 DC 降格を終えた後、全5役割の保持先、残存 DC の OS、および複製と DNS レコードの整合性を確認します。

```powershell
# 1. FSMO 役割の保持者と全 DC の OS・GC 状態を確認する
Get-ADDomain | Select-Object PDCEmulator, RIDMaster, InfrastructureMaster
Get-ADForest | Select-Object SchemaMaster, DomainNamingMaster
Get-ADDomainController -Filter * | Select-Object Name, HostName, OperatingSystem, IsGlobalCatalog | Format-Table -AutoSize

# 2. 複製エラーと DNS の NS レコードに旧 DC が残っていないか確認する
repadmin /replsummary
Get-DnsServerResourceRecord -ZoneName (Get-ADDomain).DNSRoot -RRType NS |
    Select-Object HostName, @{N='NameServer';E={$_.RecordData.NameServer}} | Format-Table -AutoSize
```

5つの FSMO 役割がすべて 2025 DC を指し、旧 OS の DC が一覧と DNS の NS レコードから消え、複製の失敗が 0件であれば、段階4は完了です。確認項目ごとの正常な状態と異常時の対処は次の表のとおりです。

| 確認項目 | 正常な状態（段階4 完了） | 異常時の対処 |
|---|---|---|
| `Get-ADDomain` / `Get-ADForest` | 5つの FSMO 役割がすべて Windows Server 2025 DC を指している | 未移管の役割を `Move-ADDirectoryServerOperationMasterRole` で移管する |
| `Get-ADDomainController -Filter *` | 降格した旧 OS DC が消え、全 DC の `OperatingSystem` が Windows Server 2025 になっている | 強制降格などで残った場合はメタデータクリーンアップを実施する（[第24章 2.9節](24-installation-promotion.md#ch24-dc-demotion)） |
| `repadmin /replsummary` / DNS NS レコード | 複製失敗 0件、DNS ゾーンの NS／SRV レコードに旧 DC が残っていない | 残存する旧 NS／SRV レコードを手動削除し、クライアント DNS 設定を再確認する |

<a id="ch74-observe-ifm-sysvol-full-creation" name="ch74-observe-ifm-sysvol-full-creation"></a>
<a id="ch74-screen-verify-61-11" name="ch74-screen-verify-61-11"></a>
<a id="ch74-functional-level-32kb-f2f5f05" name="ch74-functional-level-32kb-f2f5f05"></a>

### 4.6 段階5・6の確認：機能レベル・スキーマ・全 DC のページ サイズを確認する

ドメインコントローラーの管理者 PowerShell で、機能レベル引き上げと 32KB ページ有効化の前提条件（[2.5節](#ch74-stage5-functional-level)・[2.6節](#ch74-stage6-enable-32k)・[3.3節](#ch74-functional-level-32kb-prereqs)）をまとめて確かめます。具体的には、`dfsrmig /getglobalstate`、フォレストの機能レベル、スキーマ `objectVersion`、32KB ページ任意機能の状態、および構成 NC 上の全 `nTDSDSA` の `msDS-JetDBPageSize` を照会します。

```powershell
dfsrmig /getglobalstate

$forest = Get-ADForest -ErrorAction Stop
$rootDse = Get-ADRootDSE -ErrorAction Stop
$schemaVer = (Get-ADObject -Identity $rootDse.schemaNamingContext `
    -Properties objectVersion -ErrorAction Stop).objectVersion
$opt32k = @(Get-ADOptionalFeature -Filter 'Name -eq "Database 32k Pages Feature"' -ErrorAction Stop)
if ($opt32k.Count -ne 1) {
    throw "32KB 任意機能の定義を 1 件特定できませんでした: $($opt32k.Count) 件"
}

[PSCustomObject]@{
    ForestMode       = $forest.ForestMode
    SchemaVersion    = $schemaVer
    Feature32kScopes = ($opt32k.EnabledScopes -join ', ')
} | Format-List

Get-ADObject -SearchBase "CN=Sites,$($rootDse.configurationNamingContext)" `
    -LDAPFilter '(objectClass=nTDSDSA)' -Properties msDS-JetDBPageSize -ErrorAction Stop |
    Select-Object @{N='Server';E={($_.DistinguishedName -split ',')[1]}}, msDS-JetDBPageSize, DistinguishedName |
    Format-Table -AutoSize
```

<a id="ch74-screen-verify-59-05" name="ch74-screen-verify-59-05"></a>

![画面74-3 機能レベル 2025 と 32KB ページの有効化の前に行う点検：DFSR の状態、機能レベル、スキーマ、任意機能、全 DC のページ サイズ](../images/captures/VERIFY-71-05.png)

**画面74-3**　機能レベル 2025 と 32KB ページの有効化の前に行う点検：DFSR の状態、機能レベル、スキーマ、任意機能、全 DC のページ サイズ

[画面74-3](#ch74-screen-verify-59-05)は、DC の PowerShell で同じ 5項目を 1行ずつ照会した出力です。本文のコードは、同じ項目を 1つのスクリプトにまとめたもので、出力の値は同じです。`Current DFSR global state: 'Eliminated'` はドメインの目標状態を示します（各 DC の到達は[4.2節](#ch74-observe-all-dc-dfsr-eliminated)で確認します）。`Format-List` の出力では、`ForestMode` が `Windows2016Forest`、`SchemaVersion` が `91`、`Feature32kScopes` が空であり、機能レベルの引き上げも 32KB ページ任意機能の有効化もまだ行われていません。続く表では、構成 NC の全 DC（RODC と子ドメインの DC を含む）のうち 5台は `msDS-JetDBPageSize` が `32768` ですが、上書きアップグレードされた 1台の DC だけが `8192` のまま残っています。

複数ドメインのフォレストでは、あわせて次のコマンドで全ドメインの `DomainMode` も `Windows2025Domain` であることを確かめます。

```powershell
foreach ($domain in (Get-ADForest).Domains) {
    Get-ADDomain -Identity $domain | Select-Object DNSRoot, DomainMode
}
```

| 32KB ページ有効化の前後 | 前提条件と `Get-ADOptionalFeature` の状態 | 起きる動作と制約 |
|---|---|---|
| **有効化前（OFF・8KB DC が混在または機能レベル 2016）** | `EnabledScopes` は空。`msDS-JetDBPageSize = 8192` の DC が 1台でもあると有効化は拒否される | 32768 形式の新規 2025 DC も 8KB シミュレーションで動作し、旧 8KB DC と共存できる |
| **有効化後（ON：全 DC `32768`＋機能レベル 2025 で有効化）** | `EnabledScopes` に `CN=Partitions` コンテナーと各書き込み可能 DC の NTDS Settings の DN が入る | フォレスト全体で 32KB ページ機能が有効になり、**無効化や 8KB 形式 DC の再追加は不可** |

フォレスト機能レベル `Windows2016Forest` のまま `Enable-ADOptionalFeature 'Database 32k Pages Feature'` を実行した際の拒否と、`Windows2025Forest` への引き上げ後に有効化が成功する実測比較は[第4章 4.3.1節](04-database-32k-pages.md#ch04-screen-verify-04-12)で確認できます。また、機能レベル引き上げ時の FSMO パーティション複製検証の確認条件と解消手順の実測は[第23章 4.4節](23-functional-levels.md#ch23-screen-verify-23-13)で確認できます。

<a id="ch74-observe-troubleshooting" name="ch74-observe-troubleshooting"></a>

### 4.7 2025移行で止まったときの切り分け

Windows Server 2025 への移行途中で前提検査や機能有効化が止まったときは、症状に応じて次の箇所を確認します。

1. **Windows Server 2025 の DC 昇格が前提検査で止まる**：[4.2節](#ch74-observe-all-dc-dfsr-eliminated)で `dfsrmig /getglobalstate` が `Eliminated` かつ全 DC の `msDFSR-Flags = 48` になっているか、およびドメイン／フォレストの機能レベルが 2016 以上かを確かめます。`adprep` が失敗する場合は、[4.4節](#ch74-observe-adprep-revisions-logs)の `C:\Windows\debug\adprep\logs` とスキーママスター／インフラストラクチャマスターへの到達性・権限を確認します。
2. **旧 DC 降格後に認証や名前解決の一部が失敗する**：[4.5節](#ch74-observe-stage4-demote)で DNS の NS／SRV レコードと複製を確認し、LDAP・RADIUS・NTP などで旧 DC の IP アドレスを固定指定している機器がないかを切り分けます。
3. **32KB ページの任意機能を有効化できない**：[4.6節](#ch74-functional-level-32kb-f2f5f05)の出力で `ForestMode` と全ドメインの `DomainMode` が 2025 であるか、および構成 NC 上の全 `nTDSDSA`（RODC と子ドメインを含む）に `msDS-JetDBPageSize = 8192` または空欄の DC が残っていないかを確認します。`8192` の DC が残っている場合は新規昇格した 2025 DC へ置き換えてから再実行します。

<a id="ch74-summary" name="ch74-summary"></a>

## まとめ

| 問い | 答え | 詳しい説明 |
| --- | --- | --- |
| 既存の Windows Server 2022 DC をすべて Windows Server 2025 へ上書きアップグレードし、機能レベルを 2025 に上げても 32KB ページを有効化できないのはなぜか | 上書きアップグレードした DC は既存の 8KB 形式データベース（`msDS-JetDBPageSize = 8192`）を引き継ぐためであり、クリーンインストールから新規昇格した DC（`32768`）への入れ替えが必要です。 | [1.3 機能レベルを上げる判断と32KB ページを有効にするかの判断](#ch74-ov-decisions)、[4.6 段階5・6の確認：機能レベル・スキーマ・全 DC のページ サイズを確認する](#ch74-functional-level-32kb-f2f5f05) |
| 最初の Windows Server 2025 DC を昇格させる前に、現行 DC で解消しておくべき前提条件と古い依存は何か | 機能レベル 2016 以上と SYSVOL DFSR 移行完了（`Eliminated`・全 DC `msDFSR-Flags = 48`）に加え、Kerberos RC4、強い証明書マッピング、LDAP 署名・CBT、NetBIOS 探索・旧式 SAM RPC、NTLM の廃止・制限への依存を事前解消します。 | [2.1 段階1 事前の調査](#ch74-stage1-assessment)、[3.2 Windows Server 2025 移行前に解消する古い認証・暗号依存の内部仕様](#ch74-migration-prerequisites-635ba9a) |
| フォレストの全 DC を Windows Server 2025 に置き換える前（機能レベル 2016 のまま）でも使い始められる代表的な機能は何か | スキーマ更新（`objectVersion = 91`）と 2025 DC への到達性で動作する委任された管理サービスアカウント（dMSA）と、Windows LAPS のイメージロールバック検出です。 | [2.3 段階3 新しい DC を昇格する](#ch74-stage3-promote-dc) |
| 機能レベル 2025 への引き上げと 32KB ページ有効化では、切り戻しの境界がどう違うか | 機能レベル 2025 は 32KB ページ有効化前であれば PowerShell で 2016 へ引き下げられますが、32KB ページ任意機能を有効化した後は切り戻しも機能レベル引き下げもできません。 | [2.6 段階6 32KB ページを有効にする](#ch74-stage6-enable-32k)、[3.1 段階別の切り戻し可否と失敗したときの戻し方](#ch74-rollback-boundaries) |

関係する章は次のとおりです。32KB データベースページの内部構造は[第4章](04-database-32k-pages.md#ch04-overview)、SYSVOL の FRS から DFSR への移行は[第13章](13-sysvol-dfsr.md#ch13-overview)、FSMO 役割の移管は[第14章](14-operations-masters.md#ch14-overview)、LDAP 署名と CBT は[第18章](18-ldap-security.md#ch18-overview)にあります。機能レベルの仕様は[第23章](23-functional-levels.md#ch23-overview)、DC の昇格・Adprep・降格は[第24章](24-installation-promotion.md#ch24-overview)、Kerberos 暗号の既定変更は[第31章](31-kerberos.md#ch31-overview)、NTLM の縮小は[第32章](32-ntlm-authentication.md#ch32-overview)で説明しています。dMSA は[第35章](35-managed-service-accounts.md#ch35-overview)、強い証明書マッピングは[第58章](58-certificate-account-mapping.md#ch58-overview)、Windows LAPS は[第61章](61-windows-laps.md#ch61-overview)、フォレスト回復は[第66章](66-post-compromise-forest-recovery.md#ch66-overview)、移行時の横断切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-overview)にあります。

次の[第75章](75-forest-restructuring-migration.md#ch75-overview)は、ドメインやフォレストをまたいでユーザー・グループ・コンピューターを移行するときに使う [sIDHistory](../GLOSSARY.md#term-sid-history) や [SID フィルタリング](../GLOSSARY.md#term-sid-filtering)、パスワード移行の仕組みを扱います。

<a id="ch74-references" name="ch74-references"></a>

## 参考資料

- [1] <a id="ch74-ref-1" name="ch74-ref-1"></a>Microsoft Learn、What's new in Windows Server 2025（Active Directory Domain Services）。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025#active-directory-domain-services
- [2] <a id="ch74-ref-2" name="ch74-ref-2"></a>Microsoft Learn、Database 32k pages for Active Directory on Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/32k-pages-optional-feature
- [3] <a id="ch74-ref-3" name="ch74-ref-3"></a>Microsoft Learn、Active Directory Domain Services functional levels。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/active-directory-functional-levels
- [4] <a id="ch74-ref-4" name="ch74-ref-4"></a>Microsoft Support、KB5073381: How to manage Kerberos KDC usage of RC4 for service account ticket issuance changes。https://support.microsoft.com/help/5073381
- [5] <a id="ch74-ref-5" name="ch74-ref-5"></a>Microsoft Support、KB5014754: Certificate-based authentication changes on Windows domain controllers。https://support.microsoft.com/en-us/topic/kb5014754-certificate-based-authentication-changes-on-windows-domain-controllers-ad2c23b0-15d8-4340-a468-4d4f3b188f16
- [6] <a id="ch74-ref-6" name="ch74-ref-6"></a>Microsoft Learn、Upgrade domain controllers to a newer version of Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/upgrade-domain-controllers
- [7] <a id="ch74-ref-7" name="ch74-ref-7"></a>Microsoft Learn、Delegated Managed Service Accounts (dMSA) overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/delegated-managed-service-accounts/delegated-managed-service-accounts-overview
- [8] <a id="ch74-ref-8" name="ch74-ref-8"></a>Microsoft Learn、Key concepts in Windows LAPS／Windows LAPS passwords and passphrases。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-concepts-overview 、https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-concepts-passwords-passphrases
- [9] <a id="ch74-ref-9" name="ch74-ref-9"></a>Microsoft Learn、Deprecated features for Windows client and Windows Server。https://learn.microsoft.com/en-us/windows/whats-new/deprecated-features
- [10] <a id="ch74-ref-10" name="ch74-ref-10"></a>Microsoft Learn、LDAP signing overview for Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing
- [11] <a id="ch74-ref-11" name="ch74-ref-11"></a>Microsoft Learn、Block NTLM connections on SMB。https://learn.microsoft.com/en-us/windows-server/storage/file-server/smb-ntlm-blocking
- [12] <a id="ch74-ref-12" name="ch74-ref-12"></a>Microsoft Learn、What's new in Windows Server 2025。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [13] <a id="ch74-ref-13" name="ch74-ref-13"></a>Microsoft Learn、Lower AD DS Domain and Forest Functional Levels in Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/lower-domain-forest-functional-levels
- [14] <a id="ch74-ref-14" name="ch74-ref-14"></a>Microsoft Learn、Demote Domain Controllers and Domains。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/demoting-domain-controllers-and-domains--level-200-
- [15] <a id="ch74-ref-15" name="ch74-ref-15"></a>Microsoft Learn、Raise Domain and Forest Functional Levels in AD DS on Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/raise-domain-forest-functional-levels
- [16] <a id="ch74-ref-16" name="ch74-ref-16"></a>Microsoft Learn、`[MS-ADTS]`: msDS-Behavior-Version（Domain NC Functional Level / Forest Functional Level）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/d7422d35-448a-451a-8846-6a7def0044df 、https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/564dc969-6db3-49b3-891a-f2f8d0a68a7f
- [17] <a id="ch74-ref-17" name="ch74-ref-17"></a>Microsoft Learn、Set-ADDomainMode / Set-ADForestMode（ActiveDirectory PowerShell モジュール）。https://learn.microsoft.com/en-us/powershell/module/activedirectory/set-addomainmode?view=windowsserver2025-ps 、https://learn.microsoft.com/en-us/powershell/module/activedirectory/set-adforestmode?view=windowsserver2025-ps
- [18] <a id="ch74-ref-18" name="ch74-ref-18"></a>Microsoft Learn、Locating domain controllers in Windows and Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/dc-locator

[前の章：第73章](73-hybrid-identity-entra-connect.md)｜[目次](../README.md#章一覧)｜[次の章：第75章](75-forest-restructuring-migration.md)
