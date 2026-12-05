# 症状からたどる Active Directory トラブルシューティングと診断の仕組み

[前の章：第69章](69-performance-resource-consumption.md)｜[目次](../README.md#章一覧)｜[次の章：第71章](71-ad-operational-event-logs.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と、ドメイン参加済みの Windows Server および Windows 11／10 です[[1]](#ch70-ref-1)[[2]](#ch70-ref-2)[[3]](#ch70-ref-3)。

<a id="ch70-key-points" name="ch70-key-points"></a>

**この章のキーポイント**

- 最初に、どの端末や利用者で、いつから症状が出るかを確かめます。認証エラーに見えても、原因が [Domain Name System](../GLOSSARY.md#term-dns)（DNS）、時刻、通信にある場合があるため、前提となる下位の層から順に調べます。
- エラー番号だけでは原因を決められません。エラーを記録した機器と失敗した処理を確認し、[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）へ問い合わせている場合は実際の接続先と通信経路も照合します。
- 症状やエラーコードから最初の確認コマンドと詳しい章を探すことで、現象が出ている層と根本原因の層を切り分けられます。
- まず設定を変えずに状態や既存のログを確認します。詳しい診断ログを一時的に有効にした場合は、調査後に設定を必ず元へ戻します。

**目次**

- [1. 概要：症状からたどるトラブルシューティングとは何か](#ch70-overview)
  - [1.1 トラブルシューティングと診断とは何か](#ch70-overview-91e5552)
  - [1.2 症状から範囲を特定し、下の層から順に切り分けるメリット](#ch70-overview-bedc802)
  - [1.3 全体像：症状から確認先と関係する章を引く](#ch70-symptom-reference)
- [2. 基本：下の層からの切り分け順序と状態の確認](#ch70-basics)
  - [2.1 下の層から順に切り分ける考え方](#ch70-layered-triage)
  - [2.2 層ごとに最初に確かめる値](#ch70-first-checks)
  - [2.3 パスワードの失敗が PDC エミュレーターに集まる仕組み](#ch70-lockout-source-c17166a)
  - [2.4 状態の確認に使う値とコマンド](#ch70-observations)
- [3. 詳細：症状別の診断手順と詳細ログの切り替え](#ch70-details)
  - [3.1 4625の状態値と Kerberos のエラー](#ch70-logon-secure-channel-971b229)
  - [3.2 診断ツールの通信経路と詳細ログの切り替え](#ch70-diagnostic-tools)
  - [3.3 DC の探索とドメイン参加が止まった段階の見分け方](#ch70-dc-discovery-join)
  - [3.4 GC 未到達とセキュアチャネル破損の切り分け](#ch70-logon-secure-channel)
  - [3.5 イベント 4740 と netlogon.log によるロックアウト発信元の特定](#ch70-lockout-source)
  - [3.6 ディレクトリの複製エラーと SYSVOL 不整合の切り分け](#ch70-replication-sysvol)
  - [3.7 グループポリシーが適用されない原因の段階的特定](#ch70-group-policy-triage)
  - [3.8 LDAP over TLS（LDAPS）の検証と証明書による認証失敗の切り分け](#ch70-certificate-triage)
  - [3.9 設定値・既定値・上限の一覧](#ch70-values)
- [4. 実機で確かめる：ロックアウト追跡・証明書検証・ADWS と認証コードの確認](#ch70-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch70-ho-tools)
  - [4.2 Security ログの 4625・4771・4768 から認証状態コードを確認する](#ch70-observe-4625-4771-failure-codes)
  - [4.3 ADWS 停止時の Get-ADDomain 失敗と LDAP 到達性を確認する](#ch70-observe-adws-only-stopped)
  - [4.4 DC の探索とドメイン参加の失敗段階を確認する](#ch70-observe-ldap-ping-netjoin-reuse)
  - [4.5 セキュアチャネルの確認・修復と 5719 イベントを確認する](#ch70-observe-dc-os-versions-and-5719)
  - [4.6 ロックアウトの発生時刻と接続元を確認する](#ch70-observe-lockout-source)
  - [4.7 複数 DC 間で badPwdCount と lockoutTime を比較する](#ch70-observe-per-dc-badpwdcount-lockout)
  - [4.8 certutil -verify -urlfetch で DC 証明書の失効確認経路を確認する](#ch70-observe-certutil-urlfetch)
  - [4.9 LDAPS（TCP 636）接続で提示される DC 証明書の Subject と SAN を確認する](#ch70-observe-ldaps-cert-san)
- [まとめ](#ch70-summary)
- [参考資料](#ch70-references)

<a id="ch70-overview" name="ch70-overview"></a>

## 1. 概要：症状からたどるトラブルシューティングとは何か

<a id="ch70-overview-91e5552" name="ch70-overview-91e5552"></a>

### 1.1 トラブルシューティングと診断とは何か

[第69章](69-performance-resource-consumption.md#ch69-overview)で扱った DC の性能を含め、Active Directory は DNS、時刻同期、リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）、[ディレクトリの複製](../GLOSSARY.md#term-ad-replication)、[SYSVOL](../GLOSSARY.md#term-sysvol)、[Kerberos](../GLOSSARY.md#term-kerberos) 認証、[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）、証明書の層で動いています。特定の拠点でのサインイン失敗や繰り返すロックアウト、一部端末での GPO 不適用といった症状から、原因の層と最初に確認するコマンド・ログ・関係する章を切り分ける体系がトラブルシューティングと診断です[[1]](#ch70-ref-1)[[2]](#ch70-ref-2)。

障害調査で使う記録と、セキュリティ監査で使う記録は目的が異なります。症状やエラーコードから原因の層と確認手順を切り分けるのがトラブルシューティングの枠組みです。これに対し、誰がいつどの認証・特権操作・ディレクトリ変更をしたかというセキュリティ証跡は監査ログ（[第67章](67-security-audit-logs.md#ch67-overview)）の `Security` ログに記録されます。NTDS・[Netlogon](../GLOSSARY.md#term-netlogon)・分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）・DNS・[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）・[W32Time](../GLOSSARY.md#term-w32time)・[グループポリシー](../GLOSSARY.md#term-group-policy)など各サービスの稼働状態や内部異常は、専用の運用イベントログ（[第71章](71-ad-operational-event-logs.md#ch71-overview)）に記録されます。

AD のトラブルシューティングには次の原則があります。

- **影響範囲と下位基盤の優先**：1台の端末か、特定の拠点か、特定の利用者か、時間で変わるかを整理し、設定を変えないコマンドで DNS・時刻・RPC・複製を先に確かめます[[1]](#ch70-ref-1)[[2]](#ch70-ref-2)。
- **経路と記録元の照合**：同じエラー番号でも記録した機器や失敗した処理段階によって原因が異なり、確認ツールごと（[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）・RPC・[Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）など）に使う通信経路も違います[[22]](#ch70-ref-22)。
- **一時診断ログの復旧**：Netlogon デバッグログや NTDS 診断ログは調査後に必ず既定値へ戻します[[4]](#ch70-ref-4)。

トラブルシューティングの体系は、次の作業で必要になります。

- **運用**：拠点単位のサインイン障害、繰り返すロックアウト、複製エラー、GPO 不適用、証明書エラーの最初の切り分けをする。
- **セキュリティ**：認証失敗やロックアウトが設定不備によるものか、資格情報の悪用・パスワードスプレーなどの攻撃兆候かを区別する。
- **移行と変更**：OS アップグレード、[LDAP 署名](../GLOSSARY.md#term-ldap-signing)・[チャネルバインディング](../GLOSSARY.md#term-ldap-channel-binding)や[強い証明書マッピング](../GLOSSARY.md#term-strong-certificate-mapping)の強制適用後に起きる互換性障害を切り分ける。

<a id="ch70-overview-bedc802" name="ch70-overview-bedc802"></a>
<a id="ch70-overview-401f471" name="ch70-overview-401f471"></a>

### 1.2 症状から範囲を特定し、下の層から順に切り分けるメリット

AD のトラブルシューティングでは、症状から原因の領域を絞り込み、下位の層から順に確認します。AD のアーキテクチャには次の性質があります[[1]](#ch70-ref-1)[[2]](#ch70-ref-2)[[8]](#ch70-ref-8)。

- 上位の機能（認証、GPO、証明書ログオン）が下位の基盤（DNS の [SRV レコード](../GLOSSARY.md#term-srv)、時刻同期、RPC 到達性、複製）に強く依存しており、下位の障害が上位のエラーとして現れる
- GPO の[グループポリシー コンテナー](../GLOSSARY.md#term-gpc)（GPC）はディレクトリ複製、[グループポリシー テンプレート](../GLOSSARY.md#term-gpt)（GPT）は DFSR と別経路で同期され、管理ツールも ADWS（TCP 9389）・LDAP・RPC と異なるプロトコルを使う[[8]](#ch70-ref-8)[[22]](#ch70-ref-22)
- 認証失敗回数（`badPwdCount`）などの状態は DC ごとの非複製属性として保持され、中継サーバーを経由する認証では発信元が隠れやすい[[4]](#ch70-ref-4)[[7]](#ch70-ref-7)

エラー番号の対照表だけで対処すると、たとえば DNS 未解決と UDP 389 遮断がどちらも `0x54b` で終わる違いや、ADWS 停止と LDAP 停止の違いを見誤り、誤った設定変更で障害を広げます。そのため AD の診断は、影響範囲と下の層からの切り分けを基本とし、次の課題に対処します。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 下の層の障害が上位に現れる現象と通信経路の混同 | 症状の範囲から層を絞り、失敗したアプリと同じ経路のツールで下位から確認する | 依存階層の切り分け順序、ツール別通信経路（[2.1節](#ch70-layered-triage)・[2.2節](#ch70-first-checks)・[3.2.1節](#ch70-diagnostic-tools-e9cca7f)） |
| 同一エラーコードの複数原因 | `4625` の `Sub Status` と KDC エラー、`NetSetup.LOG` の停止段階を突き合わせる | 状態値対照表、`Resolve-DnsName`／`nltest`／`NetSetup.LOG`（[3.1節](#ch70-logon-secure-channel-971b229)・[3.3節](#ch70-dc-discovery-join)） |
| 非複製属性と中継経路の追跡 | 認証した DC とプライマリドメインコントローラー（PDC）エミュレーター、中継サーバーを逆向きにたどる | イベント 4740、`badPwdCount` 比較、`netlogon.log`（[2.3節](#ch70-lockout-source-c17166a)・[3.5節](#ch70-lockout-source)） |
| 複製経路の分離と権限・証明書の段階失敗 | AD 複製と DFSR、GPO 適用4段階、証明書検証3段階を分けて確認する | `repadmin`・DFSR ログ、`gpresult`、`certutil -verify -urlfetch`（[3.6節](#ch70-replication-sysvol)〜[3.8節](#ch70-certificate-triage)） |
| 詳細ログの負荷と設定の戻し忘れ | 既定ログで足りないときだけ有効化し、有効化と復旧コマンドを組で管理する | `nltest /dbflag`、NTDS 診断レベル、CAPI2／SAMLIB ログ（[3.2.2節](#ch70-diagnostic-tools-0804eec)） |

<a id="ch70-symptom-reference" name="ch70-symptom-reference"></a>

### 1.3 全体像：症状から確認先と関係する章を引く

観測された症状やエラーから、最初の確認コマンドと該当する章へ分岐する判断の流れを、[図70-1](#figure-70-troubleshooting-diagnostics-01)に示します。

<a id="figure-70-troubleshooting-diagnostics-01" name="figure-70-troubleshooting-diagnostics-01"></a>

![図70-1 症状から最初の確認コマンドと該当章へ分岐する判断の流れ](../images/70-troubleshooting-diagnostics-01.png)

**図70-1**　症状から最初の確認コマンドと該当章へ分岐する判断の流れ

[図70-1](#figure-70-troubleshooting-diagnostics-01)では、最初に影響範囲（1台の端末・拠点・特定ユーザー・時間帯）を整理したうえで、名前解決・DC 探索・時刻・RPC の下位基盤を確かめ、症状の領域ごとに最初の確認コマンドと詳しい章へ分岐します。具体的には、ログオン失敗・ロックアウト、DC 探索・ドメイン参加失敗、複製・SYSVOL 遅延、GPO 不適用、権限拒否、証明書・[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）失敗、DC 応答遅延の7領域から確認先を絞り込みます。調査のために一時的に有効化した詳細ログは、最後に必ず既定へ戻してください[[1]](#ch70-ref-1)[[2]](#ch70-ref-2)[[4]](#ch70-ref-4)。

次の表で、症状やイベント、エラーから確認先と関係する章を探せます。原因の層が分かったら、該当する章で内部動作と制約を確認してから対処すると、再発を防ぎやすくなります。

| 確認できた症状・イベント・エラー | 最初に確認するコマンド・ログ | 内部動作と制約の参照先 |
|---|---|---|
| DC が見つからない、ドメイン参加失敗（`0x54b`）、遠隔サイトの DC へつながる | `nltest /dsgetdc`、`Resolve-DnsName`、`NetSetup.LOG` | [第1章 4.6節](01-domains-forests.md#ch01-observe-logon-and-join)、[第5章 4.7節](05-dns-ad.md#ch05-diagnosis)、[第6章 4.12節](06-dns.md#ch06-diagnosis)、[第12章 4.10節](12-replication-topology.md#ch12-diagnosis) |
| Kerberos 時刻ずれエラー（`KRB_AP_ERR_SKEW`）、仮想 DC の時刻ドリフト | `w32tm /query /status`、`w32tm /stripchart` | [第7章 4.6節](07-windows-time.md#ch07-diagnosis)、[第26章 2.9節](26-virtualized-domain-controllers.md#ch26-hypervisor-trust)、[第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis) |
| RPC 接続不可（`1722`）、管理コンソールや複製がファイアウォール越しに通らない | `Test-NetConnection -Port 135`、動的ポート範囲確認 | [第8章 4.7節](08-rpc.md#ch08-diagnosis) |
| オブジェクト変更やパスワード変更が他 DC へ伝わらない（`8453`、`8606`、`2095`） | `repadmin /replsummary`、`/showrepl`、`/showobjmeta` | [第10章 4.5節](10-replication-overview.md#ch10-diagnosis)、[第11章 2.10.1節](11-replication-model.md#ch11-errors)・[4.17節](11-replication-model.md#ch11-ho-diagnosis)、[第12章 4.10節](12-replication-topology.md#ch12-diagnosis)、[第26章 4.8節](26-virtualized-domain-controllers.md#ch26-observe-usn-rollback-quarantine-flag) |
| AD 複製は正常だが SYSVOL 共有がない、GPO のファイルが DC 間で食い違う | `Get-SmbShare`、`DFS Replication` ログ（`4012`、`2213`） | [第13章 4.9節](13-sysvol-dfsr.md#ch13-diagnosis)、[第42章 2.7節](42-core-group-policy.md#ch42-gpo-replication) |
| [相対識別子](../GLOSSARY.md#term-rid)（RID）枯渇、パスワード即時転送不全、[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）を持つ DC の長期停止 | `netdom query fsmo`、`dcdiag /test:ridmanager` | [第14章 4.6節](14-operations-masters.md#ch14-diagnosis)、[第36章 4.7節](36-security-identifiers.md#ch36-sid-diagnosis) |
| 複数ドメイン環境でのログオン拒否（`1126`）、3268番検索で属性が返らない | `Test-NetConnection -Port 3268`、[部分属性セット](../GLOSSARY.md#term-pas)（PAS）定義とユニバーサルグループメンバーシップ キャッシュ（UGMC）確認 | [第15章 4.8節](15-global-catalog.md#ch15-diagnosis)、[第17章 2.7節](17-directory-search.md#ch17-gc-and-links) |
| DC の [`lsass.exe`](../GLOSSARY.md#term-lsass) 高 CPU、検索タイムアウト、朝の NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）認証詰まり | イベント `1644`、Perfmon `AD Diagnostics`、`Netlogon` カウンター | [第17章 4.13節](17-directory-search.md#ch17-diagnosis)、[第69章 3.2節](69-performance-resource-consumption.md#ch69-ldap-event-1644) |
| [LDAP バインド](../GLOSSARY.md#term-ldap-bind)拒否：`Strong Authentication Required`、チャネルバインディングトークン（CBT）イベント `3039` | Directory Service ログ（`2889`、`3039`、`3040`）、TLS 終端の確認 | [第18章 4.9節](18-ldap-security.md#ch18-diagnosis) |
| サービス接続だけ NTLM にフォールバックする、または Kerberos エラー（`0x7`、`0x29`、`0xE`） | `klist get <SPN>`、`setspn -Q` / `-X`、イベント `4769` | [第20章 4.12節](20-service-publication-spn.md#ch20-spn-diagnosis)、[第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis)、[第32章 4.2節](32-ntlm-authentication.md#ch32-observe-4624)、[第62章 3.2節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection) |
| グループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）／委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）のサービス起動失敗、パスワード取得失敗 | 実行ホストで gMSA の `Test-ADServiceAccount`、サービスのログ、ホストの Kerberos Operational ログ（307〜309）と DC の Directory Service ログ（3085） | [第35章 4.7節](35-managed-service-accounts.md#ch35-service-account-diagnosis) |
| アカウントが繰り返しロックアウトされる、ログオン種別拒否（`0xC000015B`） | PDC のイベント `4740`、対象サーバーの `4625`、`netlogon.log` | [第30章 2.7.2節](30-passwords-secrets.md#ch30-lockout-counting)、[第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis)、[第33章 4.6節](33-interactive-logon.md#ch33-logon-diagnosis)、[第64章 3.1節](64-tier-model.md#ch64-logon-deny-rights)、本章[3.5節](#ch70-lockout-source) |
| 権限を付けたのにアクセス拒否、保護アカウントに[組織単位](../GLOSSARY.md#term-ou)（OU）の委任が反映されない | [実効アクセス](../GLOSSARY.md#term-effective-access)確認、`adminCount` と継承フラグ、トークン再取得 | [第37章 4.7節](37-access-tokens.md#ch37-token-diagnosis)、[第38章 4.9節](38-security-descriptors-acls.md#ch38-acl-diagnosis)、[第39章 4.9節](39-permissions.md#ch39-access-verification)、[第41章 4.7節](41-administrative-delegation.md#ch41-delegation-diagnosis) |
| GPO が当たらない（`1058`、`1030`）、ユーザー GPO だけフィルタ後に外れる | `gpresult /h`、[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）の Delegation の `Domain Computers` Read 権 | [第42章 4.10節](42-core-group-policy.md#ch42-gp-diagnosis)、[第43章 4.7節](43-gpmc.md#ch43-gpmc-diagnosis)、[第45章 4.7節](45-rsop.md#ch45-result-mismatches) |
| スマートカード／証明書認証失敗、強いマッピング拒否（KDC `39`／`41`） | `certutil -verify -urlfetch`、CAPI2ログ、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）拡張とマッピング属性 | [第57章 4.11節](57-certificate-services.md#ch57-certificate-diagnostics)、[第58章 4.7節](58-certificate-account-mapping.md#ch58-mapping-diagnostics) |
| クラウドへのサインインは成功するが、AD のファイル共有だけ開けない | 同じ利用者のセッションで `dsregcmd /status` と `klist`。部分チケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）、AD の TGT、共有の[サービスチケット](../GLOSSARY.md#term-service-ticket)を別々に見る | [第73章 3.2節](73-hybrid-identity-entra-connect.md#ch73-hybrid-diagnostics)、[第39章 4.4節](39-permissions.md#ch39-observe-smb-ntfs-access) |
| 誤削除からの復元、または侵害後の[フォレスト](../GLOSSARY.md#term-forest)全体の信頼再構築 | `Get-ADObject -IncludeDeletedObjects`、隔離 [System State](../GLOSSARY.md#term-system-state) 復元 | [第27章 2.1節](27-recovery-recycle-bin.md#ch27-recovery-selection)（日常復旧）、[第66章 1.1節](66-post-compromise-forest-recovery.md#ch66-recovery-trust)（侵害回復） |

<a id="ch70-basics" name="ch70-basics"></a>

## 2. 基本：下の層からの切り分け順序と状態の確認

<a id="ch70-layered-triage" name="ch70-layered-triage"></a>

### 2.1 下の層から順に切り分ける考え方

Active Directory の機能は、DNS、時刻、RPC、複製といった下の層の上に成り立っています。障害を調べるときは、影響の範囲で候補を絞ったうえで、下の層から順に確かめます。

<a id="ch70-layered-triage-436c31e" name="ch70-layered-triage-436c31e"></a>

#### 2.1.1 上の層のエラーに現れる下の層の障害

Active Directory の障害が分かりにくいのは、**下の層の障害が、上の層のエラーとして現れる**からです。たとえば「グループポリシーが更新できない」という症状は、グループポリシー管理コンソール（GPMC）の設定をいくら見直しても直らないことがあります。原因は、次のような下の層にあることが多いです。

- 端末が DNS で DC の SRV レコードを名前解決できていない（[第5章 4.7節](05-dns-ad.md#ch05-diagnosis)）
- DC との時刻の差が許容差（既定5分）を超え、Kerberos の認証が `KRB_AP_ERR_SKEW` で失敗している（[第7章 4.6節](07-windows-time.md#ch07-diagnosis)、[第31章 2.11.1節](31-kerberos.md#ch31-names-transport-and-time-05e1626)）
- AD 側の GPC は複製されたが、SYSVOL の DFSR の複製が止まり、GPT のファイルが届いていない（[第13章 4.7.2節](13-sysvol-dfsr.md#ch13-backlog-and-versions-01ae231)、[第42章 3.2節](42-core-group-policy.md#ch42-gpt-versions)）

影響範囲と下位基盤（DNS・時刻・RPC）を先に確かめてから症状ごとの確認先へ分岐する流れは、[図70-1](#figure-70-troubleshooting-diagnostics-01)のとおりです。

<a id="ch70-layered-triage-2b62323" name="ch70-layered-triage-2b62323"></a>

#### 2.1.2 影響の範囲による絞り込み

コマンドを実行する前に、症状がどの範囲で起きているかを[図70-2](#figure-70-troubleshooting-diagnostics-04)の4つの見方で整理すると、原因の層の候補を絞れます。

<a id="figure-70-troubleshooting-diagnostics-04" name="figure-70-troubleshooting-diagnostics-04"></a>

![図70-2 症状の範囲から疑うものを絞る](../images/70-troubleshooting-diagnostics-04.png)

**図70-2**　症状の範囲から疑うものを絞る

[図70-2](#figure-70-troubleshooting-diagnostics-04)のとおり、症状の範囲によって最初に疑う対象が変わります。

- **特定の1台の端末で、どのユーザーも失敗する**：その端末の DNS サーバーの設定の誤り、時刻のずれ、コンピューターアカウントの[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)の破損、端末のファイアウォールやキャッシュの問題を疑います（[3.3節](#ch70-dc-discovery-join)、[3.4節](#ch70-logon-secure-channel)）。
- **特定の拠点（IP サブネット）の端末だけが遅い、または失敗する**：サイトとサブネットの未定義による遠隔 DC への接続、拠点 DC の複製停止、[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）のパスワード複製ポリシー設定を疑います。あわせて、拠点 DC への通信（TCP/UDP 53、88、135、389、445、3268、RPC 動的ポート 49152〜65535）がファイアウォールで遮断されていないかも確かめます（[第5章 4.7節](05-dns-ad.md#ch05-diagnosis)、[第8章 2.7節](08-rpc.md#ch08-firewall-ports)、[第12章 4.10節](12-replication-topology.md#ch12-diagnosis)）。
- **どの端末でも、特定のユーザーやグループだけが失敗する**：まずアカウントの状態（ロックアウト、期限切れ、[Protected Users](../GLOSSARY.md#term-protected-users) の制限、[認証ポリシーとサイロ](../GLOSSARY.md#term-authentication-silo)の条件、`LogonWorkstations` の制限）を疑います。あわせて、所属グループ数によるトークンの肥大や、対象オブジェクトの ACL・継承停止も確かめます（[3.1節](#ch70-logon-secure-channel-971b229)、[3.5節](#ch70-lockout-source)、[第37章 4.7節](37-access-tokens.md#ch37-token-diagnosis)、[第38章 4.9節](38-security-descriptors-acls.md#ch38-acl-diagnosis)）。
- **時間によって結果が変わる、試すたびに成功と失敗が混ざる**：DC の間の差を疑います（[3.6節](#ch70-replication-sysvol)、[3.8節](#ch70-certificate-triage)）。
  - 複製が遅れ、一部の DC にだけ古いデータが残っている
  - 特定の DC で ADWS、DFSR、キー配布センター（KDC）などのサービスが止まっているか、証明機関（[CA](../GLOSSARY.md#term-ca)）の証明書の期限が切れている
  - 更新プログラムの適用の水準（Update Build Revision、UBR）が違う DC が混在し、強制の状態が DC ごとに違う

実機で確かめる：[4.5 セキュアチャネルの確認・修復と 5719 イベントを確認する](#ch70-observe-dc-os-versions-and-5719)

さらに詳しく：[3.2 診断ツールの通信経路と詳細ログの切り替え](#ch70-diagnostic-tools)、[3.3 DC の探索とドメイン参加が止まった段階の見分け方](#ch70-dc-discovery-join)

<a id="ch70-first-checks" name="ch70-first-checks"></a>

### 2.2 層ごとに最初に確かめる値

下位の基盤から上位の機能へ、設定を変えない確認を順に実行します。層ごとの最初の確認と、読む値は次のとおりです。

| 層 | 最初の確認（設定を変えない） | 読む値 | 詳しい節 |
|---|---|---|---|
| 名前解決と DC の探索 | `Resolve-DnsName -Type SRV _ldap._tcp.dc._msdcs.<ドメイン>`、`nltest /dsgetdc:<ドメイン> /force` | SRV の有無、選ばれた DC とサイト | [3.3節](#ch70-dc-discovery-join) |
| 時刻 | `w32tm /stripchart /computer:<DC>` | 時刻差（許容差は既定 5分） | [3.2.1節](#ch70-diagnostic-tools-e9cca7f) |
| 通信 | `Test-NetConnection <DC> -Port 135`（389、445、3268 も） | 到達性 | [3.2.1節](#ch70-diagnostic-tools-e9cca7f) |
| DC の総合状態 | `dcdiag /v /c /e` | 失敗したテスト | [3.2.1節](#ch70-diagnostic-tools-e9cca7f) |
| ディレクトリの複製と SYSVOL | `repadmin /replsummary`、`repadmin /showrepl * /errorsonly`、`net share` | エラー番号、`SYSVOL`・`NETLOGON` の共有 | [3.6節](#ch70-replication-sysvol) |
| 操作マスターと[グローバルカタログ](../GLOSSARY.md#term-gc)（GC） | `netdom query fsmo`、`nltest /dnsgetdc:<ドメイン> /gc /force` | 役割の所有者、GC への到達 | [3.4.1節](#ch70-logon-secure-channel-4294808) |
| 認証 | Security ログの 4625 の `Sub Status`、DC の 4771・4768 | 状態値と Kerberos のエラー | [3.1節](#ch70-logon-secure-channel-971b229) |
| グループポリシーと証明書 | `gpresult /h`、`certutil -verify -urlfetch` | 除外された GPO と理由、失効確認の成否 | [3.7節](#ch70-group-policy-triage)・[3.8節](#ch70-certificate-triage) |

確認ツールは、通信経路の違いを踏まえて選びます。PowerShell の `Get-AD*` コマンドレットは ADWS（TCP 9389）、`ldp.exe` は LDAP、`repadmin` は RPC を使うため、失敗したアプリケーションと同じ経路のツールで結果を照合します。また、GPO の本体は GPC（AD 複製）と GPT（DFSR）の2系統で複製されるため、`repadmin` が正常でも `net share` や DFS Replication ログを別に確かめます。

実機で確かめる：[4.2 Security ログの 4625・4771・4768 から認証状態コードを確認する](#ch70-observe-4625-4771-failure-codes)、[4.4 DC の探索とドメイン参加の失敗段階を確認する](#ch70-observe-ldap-ping-netjoin-reuse)、[4.8 certutil -verify -urlfetch で DC 証明書の失効確認経路を確認する](#ch70-observe-certutil-urlfetch)

さらに詳しく：[3.1 4625の状態値と Kerberos のエラー](#ch70-logon-secure-channel-971b229)、[3.2 診断ツールの通信経路と詳細ログの切り替え](#ch70-diagnostic-tools)、[3.3 DC の探索とドメイン参加が止まった段階の見分け方](#ch70-dc-discovery-join)〜[3.8 LDAP over TLS（LDAPS）の検証と証明書による認証失敗の切り分け](#ch70-certificate-triage)

<a id="ch70-lockout-source-c17166a" name="ch70-lockout-source-c17166a"></a>

### 2.3 パスワードの失敗が PDC エミュレーターに集まる仕組み

問い合わせの多い障害の1つが、本人は正しいパスワードでサインインしているのに、十数分ごとにアカウントがロックアウトされる、という現象です。認証失敗が伝わる経路と、送り元をさかのぼる手順を[図70-3](#figure-70-troubleshooting-diagnostics-02)に示します。

<a id="figure-70-troubleshooting-diagnostics-02" name="figure-70-troubleshooting-diagnostics-02"></a>

![図70-3 アカウントロックアウト発生源を PDC から発信元端末へたどる経路](../images/70-troubleshooting-diagnostics-02.png)

**図70-3**　アカウントロックアウト発生源を PDC から発信元端末へたどる経路

[図70-3](#figure-70-troubleshooting-diagnostics-02)のとおり、古いパスワードを保存している端末が送る認証要求は、中継サーバーや認証を受け付けた DC を経て [PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)へ伝わります。管理者が原因を突き止めるときはこの流れを逆向きにたどり、PDC エミュレーターを起点に認証した DC、中継サーバー、発信元端末へとさかのぼります。

DC は、パスワードが一致しなかったとき、PDC エミュレーターに問い合わせて確かめます（[第14章 2.5節](14-operations-masters.md#ch14-pdc-emulator)）。ただし、ロックアウトが必ず PDC で発生するとは限りません。実際に認証を受けた DC、PDC への到達と転送、イベントの記録元は、記録で確かめます。`badPwdCount` は DC ごとの非複製値で、`lockoutTime` の更新は緊急複製の対象です（[第11章 2.2.5節](11-replication-model.md#ch11-urgent)・[2.2.6節](11-replication-model.md#ch11-password)）。発生元と伝わり方は、各 DC の値と複製メタデータで比べると分かります。

4740 は、アカウントがロックアウトされたときの記録で、User Account Management の監査が必要です。記録先は PDC だけではありません[[7]](#ch70-ref-7)。対象 SID、`Computer`、`Caller Computer Name` を読み、PDC 以外で認証を受けた DC の記録も調べます。

実機で確かめる：[4.6 ロックアウトの発生時刻と接続元を確認する](#ch70-observe-lockout-source)、[4.7 複数 DC 間で badPwdCount と lockoutTime を比較する](#ch70-observe-per-dc-badpwdcount-lockout)

さらに詳しく：[3.5 イベント 4740 と netlogon.log によるロックアウト発信元の特定](#ch70-lockout-source)、[第30章](30-passwords-secrets.md#ch30-lockout-counting)

<a id="ch70-observations" name="ch70-observations"></a>

### 2.4 状態の確認に使う値とコマンド

同じエラー番号でも、記録した機器と失敗した処理によって、示す状態が違います。主な確認先とコマンドは次の表のとおりです。

| 値・状態 | 意味 | 確認方法・コマンド | 関連する節 |
| --- | --- | --- | --- |
| ドメイン参加時の処理と最初のエラー | 端末が DC を探す段階と、接続後に参加の処理を進める段階を区別する | `NetSetup.LOG`、`Resolve-DnsName`、`nltest /dsgetdc`（[画面70-3](#ch70-screen-verify-57-10)） | [3.3.1節](#ch70-dc-discovery-join-f440502)、[4.4節](#ch70-observe-ldap-ping-netjoin-reuse) |
| イベント 4625 の `Sub Status` と KDC 失敗コード | パスワード不一致・ロックアウト・時刻ずれ・権限拒否を切り分ける | `Security` ログの `4625`・`4771`・`4768`（[画面70-1](#ch70-screen-verify-57-09)） | [3.1節](#ch70-logon-secure-channel-971b229)、[4.2節](#ch70-observe-4625-4771-failure-codes) |
| イベント 4740 の発信元と `netlogon.log` | 繰り返すロックアウトについて、調べる接続元や中継サーバーを絞る | PDC エミュレーターの `Security` ログ・`netlogon.log`（[画面70-5b](#ch70-screen-verify-57-03-b)・[画面70-5c](#ch70-screen-verify-57-03-c)） | [3.5.1節](#ch70-lockout-source-3544178)、[4.6節](#ch70-observe-lockout-source) |
| DFSR イベント `4012`／`2213` と `GPT.INI` | コンテンツ鮮度保護やダーティシャットダウンによる SYSVOL 複製停止を判別する | `DFS Replication` ログ、`Get-SmbShare` | [3.6.2節](#ch70-replication-sysvol-e907417) |
| 適用対象から外れたユーザー GPO と Filtering の理由 | 対象端末での評価結果。`Unknown Reason` だけでは `Read` 権限不足を判定できない | `gpresult /scope user /r`、`gpresult /h` | [3.7節](#ch70-group-policy-triage) |

さらに詳しく：[3.1 4625の状態値と Kerberos のエラー](#ch70-logon-secure-channel-971b229)、[3.3 DC の探索とドメイン参加が止まった段階の見分け方](#ch70-dc-discovery-join)〜[3.8 LDAP over TLS（LDAPS）の検証と証明書による認証失敗の切り分け](#ch70-certificate-triage)

<a id="ch70-details" name="ch70-details"></a>

## 3. 詳細：症状別の診断手順と詳細ログの切り替え

<a id="ch70-logon-secure-channel-971b229" name="ch70-logon-secure-channel-971b229"></a>

### 3.1 4625の状態値と Kerberos のエラー

前提：[1.3 全体像：症状から確認先と関係する章を引く](#ch70-symptom-reference)、[2.1 下の層から順に切り分ける考え方](#ch70-layered-triage)

ログオンの失敗は、ログオンしようとしたコンピューターの Security ログに、イベント 4625として記録されます（[第33章 2.1節](33-interactive-logon.md#ch33-logon-authentication-authorization)）。4625の `Status` は多くの場合 `0xC000006D` で、これだけでは原因は分かりません。確認するのは **`Sub Status`** と、DC の側で記録される Kerberos のイベント（4768、4769、4771。失敗の監査を有効にしている場合）の失敗コードです（[第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis)、[第33章 4.6.1節](33-interactive-logon.md#ch33-logon-diagnosis-da096a1)）[[6]](#ch70-ref-6)。ただし、アカウントがロックアウトされているとき（`0xC0000234`）は、理由が `Sub Status` ではなく `Status` に出ます。ログオンの種類の権利がないとき（`0xC000015B`）は、拒否された経路によって `Status` にも `Sub Status` にも出ます（[第64章 3.1節](64-tier-model.md#ch64-logon-deny-rights)）。ロックアウトの 4625 では、`Sub Status` は `0x0` です。4625と、DC の Kerberos のイベントがどこに記録されるかを[図70-4](#figure-70-troubleshooting-diagnostics-06)に示します。

<a id="figure-70-troubleshooting-diagnostics-06" name="figure-70-troubleshooting-diagnostics-06"></a>

![図70-4 4625と Kerberos のイベントが記録される場所](../images/70-troubleshooting-diagnostics-06.png)

**図70-4**　4625と Kerberos のイベントが記録される場所

[図70-4](#figure-70-troubleshooting-diagnostics-06)が示すように、ログオンする PC が DC に Kerberos の事前認証を要求して拒否されると、DC の Security ログに 4771 などの失敗イベントが、ログオンしようとした PC の Security ログに 4625 がそれぞれ記録されます。4625 の `Sub Status` と、DC 側の Kerberos エラーの対応は、次の表のとおりです。

| 4625の `Sub Status`（`0xC0000234` は `Status`、`0xC000015B` はどちらにも出る） | 対応する主な Kerberos エラー | 内部で起きている原因と参照章 |
|---|---|---|
| `0xC0000064` | `0x6` (`KDC_ERR_C_PRINCIPAL_UNKNOWN`) | 指定したユーザー名が存在しない（ドメイン接頭辞や[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）サフィックスの誤りを含む） |
| `0xC000006A` | `0x18` (`KDC_ERR_PREAUTH_FAILED`) | パスワード（または鍵）の不一致。資格情報マネージャーやサービス設定に保存された古いパスワードが原因のことが多い |
| `0xC0000234` | `0x12` (`KDC_ERR_CLIENT_REVOKED`) | アカウントがロックアウトされている。`Status` に出る（`Sub Status` は `0x0`）（発生源の特定は[3.5節](#ch70-lockout-source)） |
| `0xC0000072` / `0xC0000193` | `0x12` (`KDC_ERR_CLIENT_REVOKED`) | アカウントが無効化されている（`0x72`）、または有効期限切れ（`0x193`） |
| `0xC000015B` | ―（接続先ローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）での拒否） | 要求したログオン種別（RDP、ネットワークなど）がユーザー権利の割り当てで許可されていない／拒否されている（第64章 3.1節）[[6]](#ch70-ref-6) |
| `0xC0000133` | `0x25` (`KRB_AP_ERR_SKEW`) | クライアント・サーバー・DC 間の時計が許容差（既定5分）を超えてずれている（[第7章 4.6節](07-windows-time.md#ch07-diagnosis)） |
| `0xC0000413` | `0xC` (`KDC_ERR_POLICY`) | 認証ファイアウォールによる遮断（`STATUS_AUTHENTICATION_FIREWALL_FAILED`）。代表例は、[選択的認証](../GLOSSARY.md#term-selective-authentication)（Selective Authentication。[第29章 2.7.1節](29-trusts.md#ch29-authentication-and-resource-access-6bd71e5)）の信頼で「Allowed to Authenticate」の許可がない場合[[14]](#ch70-ref-14)。認証ポリシーとサイロによる拒否は、DC のイベント 105・106などで確かめる（[第64章 3.2節](64-tier-model.md#ch64-kdc-auth-silos)） |
| ―（サービス接続拒否） | `0x7` (`KDC_ERR_S_PRINCIPAL_UNKNOWN`) | 接続先の[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）が未登録で Kerberos チケットが発行できない。同じ SPN が複数のアカウントに登録されている場合は `KDC_ERR_PRINCIPAL_NOT_UNIQUE`（`0x8`）になる（`setspn -X` で検査。[第20章 2.3.3節](20-service-publication-spn.md#ch20-spn-and-tickets-e0677eb)） |
| ―（サービス復号失敗） | `0x29` (`KRB_AP_ERR_MODIFIED`) | SPN が実際のサービス実行アカウントとは別のアカウントに登録されている、または [keytab](../GLOSSARY.md#term-keytab) の kvno／暗号鍵不一致（[第31章 4.14.2節](31-kerberos.md#ch31-kerberos-diagnosis-9a48d15)） |
| ―（暗号化の種類の不一致） | `0xE` (`KDC_ERR_ETYPE_NOTSUPP`) | KB5073381（暗号の種類を明示していないサービスアカウントのチケットの既定を RC4 から AES に変える強化）や Protected Users、暗号ポリシーにより共通して使える暗号化の種類がない（[第31章 2.13.3節](31-kerberos.md#ch31-encryption-selection-90262f2)、[第62章 3.2節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection)） |

実機で確かめる：[4.2 Security ログの 4625・4771・4768 から認証状態コードを確認する](#ch70-observe-4625-4771-failure-codes)

<a id="ch70-diagnostic-tools" name="ch70-diagnostic-tools"></a>

### 3.2 診断ツールの通信経路と詳細ログの切り替え

前提：[1.3 全体像：症状から確認先と関係する章を引く](#ch70-symptom-reference)、[2.1 下の層から順に切り分ける考え方](#ch70-layered-triage)

[2.1節](#ch70-layered-triage)の順序で各層を確かめるには、ツールが使う通信経路に合わせてコマンドを選び、既定のログで足りないときだけ詳しいログを一時的に有効にします。

<a id="ch70-diagnostic-tools-e9cca7f" name="ch70-diagnostic-tools-e9cca7f"></a>

#### 3.2.1 コマンドとそれが使う通信

[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）には似た情報を表示するツールがいくつもありますが、どのプロトコルでどこに問い合わせているかがそれぞれ違います。あるツールが成功しても、別の通信を使うツールやアプリケーションが成功するとは限りません。失敗したアプリケーションと同じ経路を確かめるには、同じプロトコルと接続先を使うコマンドを選びます[[1]](#ch70-ref-1)[[2]](#ch70-ref-2)。

| ツール・コマンド | 主な確認対象 | 使用する通信経路と診断上の特徴 |
|---|---|---|
| `nltest /dsgetdc:<domain> /force` | [DC Locator](../GLOSSARY.md#term-dc-locator) による DC 発見とサイト判定 | DNS SRV 照会＋CLDAP（UDP 389）Ping を実行し、クライアントが実際に選ぶ DC 名・サイト名・フラグを返す（[第5章 4.7節](05-dns-ad.md#ch05-diagnosis)）[[3]](#ch70-ref-3) |
| `Resolve-DnsName` / `nslookup` | SRV・A・AAAA・CNAME の名前解決 | 指定した DNS サーバーに対して直接レコードの有無と応答元を確かめる（[第6章 4.12節](06-dns.md#ch06-diagnosis)） |
| `w32tm /stripchart /computer:<dc>` | 対象 DC とのリアルタイム時刻差（オフセット） | [NTP](../GLOSSARY.md#term-ntp)（UDP 123）の疎通と現在の秒差をその場で実測できる（[第7章 4.6節](07-windows-time.md#ch07-diagnosis)） |
| `Test-NetConnection -Port` / `portqry` | TCP ポート到達性・RPC エンドポイント照会 | ファイアウォールによる88, 135, 389, 445, 636, 3268, 9389などの遮断を切り分ける（[第8章 4.7節](08-rpc.md#ch08-diagnosis)） |
| `dcdiag /v /c /e` | DC 各サービス・DNS 登録・FSMO・複製・SYSVOL 公開の総合検査 | RPC／LDAP／Server Message Block（SMB）を横断して DC 自身を自己診断する。`/test:dns` などで個別検査も可能[[1]](#ch70-ref-1) |
| `repadmin /replsummary`・`/showrepl`・`/showobjmeta` | DC 間複製の成否、最終同期時刻、属性単位のメタデータ | RPC（DRSUAPI）で各 DC の受信複製状態と属性のバージョン・発生元 DC・更新時刻を直接読む（[第11章 4.17節](11-replication-model.md#ch11-ho-diagnosis)）[[2]](#ch70-ref-2) |
| `klist`・`klist get <SPN>` | 現在のセッションの TGT・サービスチケット取得試験 | 指定 SPN に対するチケット付与サービス（TGS）交換をその場で試し、暗号化の種類・呼び出し先 KDC・SPN 解決成否を確認できる（[第20章 4.12節](20-service-publication-spn.md#ch20-spn-diagnosis)、[第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis)） |
| `gpresult /h report.html` / `/r` | [ポリシーの結果セット](../GLOSSARY.md#term-rsop)（RSoP）の Logging モードによるクライアント上の GPO 適用実績 | 適用された GPO、除外された GPO とその理由（フィルター・アクセス拒否・無効）、[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）ごとの処理結果を表示する（[第45章 4.7節](45-rsop.md#ch45-result-mismatches)） |
| `certutil -verify -urlfetch <cert>` | 証明書チェーン・機関情報アクセス（AIA）・[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）・オンライン証明書状態プロトコル（[OCSP](../GLOSSARY.md#term-ocsp)）の到達性と失効確認 | 実行コンテキスト（ユーザーまたは `-enterprise`／SYSTEM）から失効確認 URL へ実際に到達できるかを検証する（[第57章 4.11節](57-certificate-services.md#ch57-certificate-diagnostics)） |
| `pktmon`（`pktmon etl2pcap`）＋ `tshark` | パケットレベルでの要求・応答・エラーコード確認 | Windows に組み込みの `pktmon` でパケットを採取して `pktmon etl2pcap` で pcapng 形式に変換し、CLDAP、Kerberos エラー（`KRB-ERROR`）、SMB、TLS ハンドシェイクを直接確認できる（手順例：[第5章 4.3節](05-dns-ad.md#ch05-observe-dc-locator)・[第42章 4.9節](42-core-group-policy.md#ch42-observe-protocol-boundaries)） |

ActiveDirectory モジュールの `Get-ADUser` や Active Directory 管理センター（ADAC、`dsac.exe`）は、LDAP ポートではなく **Active Directory Web Services（ADWS、TCP 9389）** で DC へ接続します（[第1章 3.1節](01-domains-forests.md#ch01-protocols-and-apis)）[[22]](#ch70-ref-22)。そのため、対象の DC で ADWS だけが止まっていたり TCP 9389 が遮断されていたりすると、LDAP（389）や `dsa.msc` は正常でも PowerShell のコマンドレットは `ADServerDownException` で失敗します。`dsac.exe` も接続エラー（ADWS を提供する DC が見つからない場合は Win32 エラー `1355`＝`ERROR_NO_SUCH_DOMAIN` など）で開けません[[22]](#ch70-ref-22)（[4.3節](#ch70-observe-adws-only-stopped)）。逆に、コマンドレットが成功してもアプリケーションが 389番や 636番で LDAP へ接続できるとは限りません（[第17章 2.5節](17-directory-search.md#ch17-connection-bind)・[2.1.4節](17-directory-search.md#ch17-observe-adws-vs-ldap-listeners)）。コマンドレットは ADWS（TCP 9389）、`ldp.exe` は LDAP、`repadmin` は RPC を使うため、アプリと同じ経路のツールで結果を確かめます。

実機で確かめる：[4.3 ADWS 停止時の Get-ADDomain 失敗と LDAP 到達性を確認する](#ch70-observe-adws-only-stopped)

<a id="ch70-diagnostic-tools-0804eec" name="ch70-diagnostic-tools-0804eec"></a>

#### 3.2.2 詳しいログの有効化と元に戻す方法

既定のイベントログだけでは原因がわからない場合は、次のログを一時的に有効にします。どれもログの量やディスクの使用量が増えるため、有効にするコマンドと元に戻すコマンドを組で記録しておき、調べ終わったら元へ戻してください[[4]](#ch70-ref-4)[[5]](#ch70-ref-5)。調べる対象ごとの有効化の方法、出力先、戻し方は次のとおりです。

| 調査対象 | 有効化の方法 | 出力先 | 調査完了後に既定へ戻す方法 |
|---|---|---|---|
| **Netlogon デバッグログ**（DC 探索・NTLM 認証・ロックアウト追跡） | `nltest /dbflag:0x2080ffff`（Windows Server 2012 R2 以降は通常、サービスの再起動は不要）[[4]](#ch70-ref-4) | `%windir%\debug\netlogon.log`（既定で20MB に達すると `netlogon.bak` に替わる） | `nltest /dbflag:0x0` |
| **NTDS 診断ログ**（複製詳細・LDAP 高負荷クエリ1644・GC など。1644 の記録条件としきい値は[第71章 3.3節](71-ad-operational-event-logs.md#ch71-1644-thresholds)） | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` の該当カテゴリ値（例：`5 Replication Events`、`15 Field Engineering`）を `2`〜`5` に設定 | イベントビューアー `Directory Service` ログ | 変更したレジストリ値を `0` に戻す |
| **セキュリティアカウントマネージャー（SAM）クライアント デバッグログ**（端末上のどのプロセスが [SAM](../GLOSSARY.md#term-sam) RPC 照会・変更を送っているかの特定） | イベントビューアーの **Applications and Services Logs** > **Microsoft** > **Windows** > **SAMLIB** で **Debug** を右クリックし、**Enable Log** を選ぶ。前提は Windows 11 の 2026 年 6 月のセキュリティ更新プログラム（KB5095093）以降[[23]](#ch70-ref-23) | `Microsoft-Windows-SAMLIB/Debug` | 同じ手順で **Disable Log** を選ぶ |
| **LDAP クライアント Event Tracing for Windows（ETW）トレース**（`wldap32.dll` を使うクライアント プロセスの接続先・バインド・検索の追跡） | `HKLM\System\CurrentControlSet\Services\ldap\Tracing\<プロセス名.exe>` サブキーを作成したうえで、`logman create trace ldap_trace -ow -o .\ldap.etl -p {099614a5-5dd7-4788-8bc9-e29f43db28fc} 0x1a59afa3 0xff -ets` を実行[[24]](#ch70-ref-24) | 指定した `.etl` ファイル（`netsh trace convert` で文字列化） | `logman stop ldap_trace -ets` を実行し、作成した `Tracing\<プロセス名.exe>` サブキーを削除する |
| **Group Policy Operational ログ／セキュリティ CSE ログ**（GPO 取得・CSE 実行詳細） | Operational ログは既定で有効。詳細トレースは `%windir%\debug\usermode` フォルダーを作成し `HKLM\Software\Microsoft\Windows NT\CurrentVersion\Diagnostics` に `GPSvcDebugLevel = 0x30002`（DWORD）を設定、セキュリティ設定 CSE は `HKLM\Software\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{827D319E-6EAC-11D2-A4EA-00C04F79F83A}` の `ExtensionDebugLevel = 2`[[5]](#ch70-ref-5) | `Microsoft-Windows-GroupPolicy/Operational`、`%windir%\debug\usermode\gpsvc.log`、`%windir%\security\logs\winlogon.log` | 追加したレジストリ値を削除または `0` に戻す |
| **Kerberos Operational ログ**（dMSA の移行のイベント 307〜309など。旧アカウントを使うホストで有効にする） | `wevtutil sl Microsoft-Windows-Kerberos/Operational /e:true` | `Microsoft-Windows-Kerberos/Operational` | `wevtutil sl Microsoft-Windows-Kerberos/Operational /e:false` |
| **CAPI2 Operational ログ**（証明書チェーン構築・CRL 取得失敗の詳細） | `wevtutil sl Microsoft-Windows-CAPI2/Operational /e:true` | `Microsoft-Windows-CAPI2/Operational` | `wevtutil sl Microsoft-Windows-CAPI2/Operational /e:false` |

<a id="ch70-dc-discovery-join" name="ch70-dc-discovery-join"></a>

### 3.3 DC の探索とドメイン参加が止まった段階の見分け方

前提：[2.1 下の層から順に切り分ける考え方](#ch70-layered-triage)、[3.2 診断ツールの通信経路と詳細ログの切り替え](#ch70-diagnostic-tools)

クライアントが DC を見つける段階で失敗すると、ドメインへの参加、ログオン、グループポリシーのすべてが失敗するため、ほかの症状より先に DC 探索とドメイン参加の段階を確かめてください。

<a id="ch70-dc-discovery-join-f440502" name="ch70-dc-discovery-join-f440502"></a>

#### 3.3.1 NetSetup.log による失敗の段階の見分け方

ワークグループの端末で、`Add-Computer` やシステムのプロパティからドメインへの参加を実行して失敗したとき、処理を段階ごとに時刻つきで記録しているのが、クライアントの **`C:\Windows\debug\NetSetup.LOG`** です（参加の処理と記録の読み方は[第1章 2.8.2節](01-domains-forests.md#ch01-logon-and-join-618db7a)〜[2.8.3節](01-domains-forests.md#ch01-logon-and-join-241084b)、DC Locator は[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)）[[3]](#ch70-ref-3)[[27]](#ch70-ref-27)。

画面に出るエラーが同じ `The specified domain either does not exist or could not be contacted.` でも、失敗する段階は 3つあり、段階ごとに対処が違います。

1つ目は、DNS で SRV レコードを名前解決できない段階です（状態値 `0x54b`、`ERROR_NO_SUCH_DOMAIN`）[[28]](#ch70-ref-28)。クライアントの NIC に設定した DNS サーバーがインターネットの DNS（`8.8.8.8` など）を指していて、`_ldap._tcp.dc._msdcs.<ドメイン名>` の SRV レコードを解決できない場合が最も多いです。このときの `NetSetup.LOG` では、DC を1台も見つけられないので、接続先の DC を選ぶ `NetpDsGetDcName` の行も、アカウントを作る行も現れず、`0x54b` で終わります（[第1章 4.6節](01-domains-forests.md#ch01-observe-logon-and-join)の[画面1-9d](01-domains-forests.md#ch01-screen-verify-01-02-d)）。Windows Server 2025 の DC Locator は `BlockNetBIOSDiscovery`（既定 `TRUE`）により NetBIOS 方式による DC の探索を既定で無効化しており、Windows 11 24H2 および Windows Server 2025 では SMB の Remote Mailslot（`EnableMailslots`）も既定で無効です（[第5章 3.2.2節](05-dns-ad.md#ch05-flat-name-discovery-2b63d3a)）[[3]](#ch70-ref-3)。mailslot による DC 探索を通すには両方の設定変更が必要であり、これらの OS の端末で DNS の設定が誤っている場合は、以前のように NetBIOS 方式で DC が見つかって参加が成功することは期待できません（古い OS のクライアントや両設定を変更した環境では動作が異なります）。

2つ目は、DNS の名前解決はできたものの、[LDAP ping](../GLOSSARY.md#term-ldap-ping)（CLDAP、UDP 389）や RPC、SMB が届かない段階です。SRV レコードから DC の IP アドレスは得られても、途中のファイアウォールが UDP 389 を止めていると、DC Locator はどの候補の DC からも応答を得られず、やはり `0x54b` を返します。`nltest /dsgetdc:<domain> /force` と `Resolve-DnsName -Type SRV _ldap._tcp.dc._msdcs.<domain>` の結果を並べれば、SRV レコードがないのか、レコードはあるのに通信が届かないのかを見分けられます（[第5章 4.7.2節](05-dns-ad.md#ch05-diagnosis-0d08fca)・[4.7.5節](05-dns-ad.md#ch05-diagnosis-b4c3957)）[[3]](#ch70-ref-3)[[28]](#ch70-ref-28)。

3つ目は、認証、権限、既存のコンピューターアカウントの段階です（アクセス拒否の `0x5`、アカウントの再利用の拒否の `0xaac`（`NERR_AccountReuseBlockedByPolicy`）など）。参加に使うアカウントに、指定した OU で `computer` オブジェクトを作る権限がない場合や、同じ名前の既存のコンピューターアカウントを、その作成者でも許可された所有者でもない利用者が再利用しようとして、KB5020276 以降の再利用の制限で拒否された場合に起きます（第1章 2.8.2節・[4.6.2節](01-domains-forests.md#ch01-observe-machine-quota-reuse-reg)）。なお、成功する参加でも、`NetSetup.LOG` には既存のアカウントを探して見つからない `0x525`（指定したアカウントがない）が一度記録されてから、新しいアカウントの作成に進みます。これは正常な動作です（第1章 2.8.3節）。失敗する3つの段階に、アカウントの作成を加えた4つの段階と、段階ごとに出る番号の対応を[図70-5](#figure-70-troubleshooting-diagnostics-05)に示します。

<a id="figure-70-troubleshooting-diagnostics-05" name="figure-70-troubleshooting-diagnostics-05"></a>

![図70-5 ドメイン参加の段階と失敗の番号](../images/70-troubleshooting-diagnostics-05.png)

**図70-5**　ドメイン参加の段階と失敗の番号

[図70-5](#figure-70-troubleshooting-diagnostics-05)では、ドメイン参加が「SRV を名前解決する」「DC の応答を得る」「認証と権限を確かめる」「アカウントを作る」の4つの段階で進み、つまずく段階によって `NetSetup.LOG` に残る番号が変わります。`0x54b` は SRV を名前解決できない場合と DC に届かない場合の2通りで記録され、`0x5` や `0xaac` は認証と権限の段階で出ます。

DNS の設定を誤った状態にして参加に失敗したときの画面（第1章 4.6節、[画面1-9c](01-domains-forests.md#ch01-screen-verify-01-02-c)）では、`Add-Computer` が `The specified domain either does not exist or could not be contacted.` で失敗し、資格情報を確かめる段階に進む前に止まっています。そのときの `NetSetup.LOG`（画面1-9d）は `0x54b` で終わり、参加に成功したとき（[画面1-9a](01-domains-forests.md#ch01-screen-verify-01-02-a)）にある、接続先の DC を選ぶ `NetpDsGetDcName` の行と、アカウントを作る行がありません。

確認コマンドの結果から次に調べる場所を絞り込む分岐を、[図70-6](#figure-70-troubleshooting-diagnostics-03)に示します。

<a id="figure-70-troubleshooting-diagnostics-03" name="figure-70-troubleshooting-diagnostics-03"></a>

![図70-6 ドメインに連絡できないときに次に見る場所を選ぶ分岐](../images/70-troubleshooting-diagnostics-03.png)

**図70-6**　ドメインに連絡できないときに次に見る場所を選ぶ分岐

[図70-6](#figure-70-troubleshooting-diagnostics-03)の分岐は、名前解決と DC の探索の層で次の調査先を選ぶ手順です。

1. 端末が参照する DNS サーバーで SRV レコードを名前解決できるかを `Resolve-DnsName` で確かめる。名前解決できなければ、端末の DNS サーバー設定と SRV レコードの登録を確認する（[第5章 4.7節](05-dns-ad.md#ch05-diagnosis)）。
2. 名前解決できたら、DC Locator が DC を返すかを `nltest /dsgetdc` で確かめる。応答がなければ、LDAP ping（UDP 389）の到達性と途中のファイアウォールを確認する（[第5章 4.7.5節](05-dns-ad.md#ch05-diagnosis-b4c3957)）。
3. DC が返るなら、`NetSetup.LOG` で DC 選定後のどの段階で止まったかを追い、認証・権限・既存アカウントの扱いを調べる（第1章 2.8.2節〜2.8.3節）。

DNS 解決の失敗も LDAP ping の不通も、`NetSetup.LOG` は `0x54b` で終わるため、原因は `Resolve-DnsName` と `nltest /dsgetdc` の2つの結果で切り分けます。`0x5` や `0xaac` は認証と権限の段階で出るため、エラー番号だけでなくログのどの行の後に出たかもあわせて確認してください。参加後にサインインが失敗するケースやセキュアチャネルの障害は[3.4節](#ch70-logon-secure-channel)で切り分けます。

実機で確かめる：[4.4 DC の探索とドメイン参加の失敗段階を確認する](#ch70-observe-ldap-ping-netjoin-reuse)

<a id="ch70-logon-secure-channel" name="ch70-logon-secure-channel"></a>

### 3.4 GC 未到達とセキュアチャネル破損の切り分け

前提：[2.1 下の層から順に切り分ける考え方](#ch70-layered-triage)、[3.1 4625の状態値と Kerberos のエラー](#ch70-logon-secure-channel-971b229)

DC が見つかっても、パスワードや時刻が正しいのに、認証や認可の段階で失敗することがあります。典型的な原因は、グローバルカタログ（GC）に届かないことと、コンピューターアカウントのセキュアチャネルの破損の2つです。

<a id="ch70-logon-secure-channel-4294808" name="ch70-logon-secure-channel-4294808"></a>

#### 3.4.1 GC に届かない場合とセキュアチャネルの破損

1つ目は、**複数のドメインがあるフォレストで、グローバルカタログ（GC）に届かない**場合です。DC はユーザーのユニバーサルグループの所属を GC から得るため、GC に接続できないとトークンを作れず、ログオンは原則として失敗します。例外は、ユニバーサルグループメンバーシップ キャッシュ（UGMC）に有効なキャッシュを持つアカウントや、端末にキャッシュされた資格情報でのログオンなどに限られます（[第15章 2.4.7節](15-global-catalog.md#ch15-logon-and-gc-bdd23d0)）。DC が GC を見つけられないときは、Directory Service ログに、ソースが NTDS General、カテゴリが Global Catalog のイベント 1126（`Active Directory was unable to establish a connection with the global catalog.`）が記録されます。このときは、`nltest /dnsgetdc:<ドメイン名> /gc /force` で GC を探せるか、GC の `isGlobalCatalogReady` が TRUE か、TCP 3268番に接続できるかを順に調べます[[12]](#ch70-ref-12)。

2つ目は、「このワークステーションとプライマリ ドメインとの信頼関係に失敗しました」と表示される、**コンピューターアカウントのセキュアチャネルの破損**です。端末を仮想マシンのスナップショットや古いディスクイメージに戻すと、端末の LSA シークレット（`$MACHINE.ACC`）にあるパスワードと、AD 上のコンピューターアカウントのパスワードが食い違い、端末はドメインに認証できなくなります（[第1章 2.8.2節](01-domains-forests.md#ch01-logon-and-join-618db7a)、[第33章 2.5.3節](33-interactive-logon.md#ch33-online-domain-logon-3fc0181)）。この場合は、端末にローカルの管理者（Local Administrator Password Solution（LAPS）で管理するアカウントなど）でサインインし、管理者として開いた Windows PowerShell で `Test-ComputerSecureChannel -Verbose` を実行して状態を確かめます。

Microsoft Learn は、AD 側のパスワードが新しい場合の解決として、ドメイン管理者の資格情報で次のどちらかを実行し、実行後に端末を再起動するよう案内しています[[13]](#ch70-ref-13)。手順にドメインからの離脱と再参加は含まれません。

- コマンド プロンプト：`nltest /sc_reset:<ドメイン名>`
- Windows PowerShell：`Test-ComputerSecureChannel -Repair -Credential (Get-Credential)`

`Test-ComputerSecureChannel` はメンバーのコンピューター用で、DC で実行すると誤った結果を返します。DC のセキュアチャネルは `netdom` や `nltest` で調べます[[15]](#ch70-ref-15)。セキュアチャネルが壊れて修復されるまでの流れを[図70-7](#figure-70-troubleshooting-diagnostics-07)に示します。

<a id="figure-70-troubleshooting-diagnostics-07" name="figure-70-troubleshooting-diagnostics-07"></a>

![図70-7 セキュア チャネルが壊れる経緯と修復](../images/70-troubleshooting-diagnostics-07.png)

**図70-7**　セキュア チャネルが壊れる経緯と修復

[図70-7](#figure-70-troubleshooting-diagnostics-07)のとおり、スナップショットを取得した時点では端末と AD のコンピューターアカウントのパスワードは一致しており、その後に自動更新されたパスワードも双方へ反映されます。ところが端末だけを過去のスナップショットへ戻すと、端末側は古いパスワードに戻るのに対し AD 側には新しいパスワードが残るため、食い違いが生じて認証に失敗します。修復コマンドを実行すると両者のパスワードが再びそろいます。

修復の前後では、次のように確かめます。`Test-ComputerSecureChannel` は、セキュアチャネルが正常なら `True`、壊れていれば `False` を返します。`-Verbose` を付けると、どのドメインとのセキュアチャネルを調べ、正常に動いているかどうかの説明も表示されます[[15]](#ch70-ref-15)。`False` が返ったときは、端末をスナップショットやバックアップから戻したことが原因かを確かめます。この状態では、AD 上のコンピューターアカウントの `pwdLastSet`（`Get-ADComputer <コンピューター名> -Properties PasswordLastSet` で確認できます）が、端末の知っている最後のパスワードの変更より新しい値になります。端末の側では、System ログのイベントの日付が数か月飛んでいることや、OS の起動を示す Kernel-General のイベント12が最近の日時であることが、巻き戻しの手がかりになります[[13]](#ch70-ref-13)。修復には、`-Repair` を実行する利用者が端末のローカルの Administrators のメンバーであることが必要で[[15]](#ch70-ref-15)、`-Credential` にはコンピューターアカウントのパスワードをリセットできる Domain Admins などの資格情報を指定します[[13]](#ch70-ref-13)。修復後に再起動することで、新しいセキュアチャネルの状態で各サービスが動き始めます[[13]](#ch70-ref-13)。再起動の後に `Test-ComputerSecureChannel` が `True` を返せば、端末とドメインのセキュアチャネルは張り直されています（具体的な実行手順は[4.5節](#ch70-observe-dc-os-versions-and-5719)にあります）。

Windows Server 2025 のメンバーと Windows Server 2022 以前の DC を組み合わせる環境では、Netlogon の再起動時に 5719（`0xC00000E5`）が一度記録されることがあります。この場合でも Netlogon は従来の方式へ切り替わって正常に接続します[[21]](#ch70-ref-21)。まず接続先の DC と発生時刻を確かめ、単発の 5719 だけでコンピューターアカウントのパスワードをリセットしないでください（[第29章 2.3.1節](29-trusts.md#ch29-tdo-and-trust-keys-3c06023)、4.5節）。

実機で確かめる：[4.5 セキュアチャネルの確認・修復と 5719 イベントを確認する](#ch70-observe-dc-os-versions-and-5719)

<a id="ch70-lockout-source" name="ch70-lockout-source"></a>

### 3.5 イベント 4740 と netlogon.log によるロックアウト発信元の特定

前提：[2.3 パスワードの失敗が PDC エミュレーターに集まる仕組み](#ch70-lockout-source-c17166a)、[3.1 4625の状態値と Kerberos のエラー](#ch70-logon-secure-channel-971b229)

[3.1節](#ch70-logon-secure-channel-971b229)の4625の表の `0xC0000234` は、アカウントがロックアウトされていることを示します。ロックアウトは、本人のサインインとは別の場所から送られた誤ったパスワードで起きることが多く、[2.3節](#ch70-lockout-source-c17166a)のとおりパスワード失敗の集約先から発信元をさかのぼります。

<a id="ch70-lockout-source-3544178" name="ch70-lockout-source-3544178"></a>

#### 3.5.1 イベント 4740と netlogon.log による発信元の特定

イベント 4740の `Caller Computer Name`（呼び出し元のコンピューター名）は、ロックアウトの直前に失敗したログオンの要求を受け取ったコンピューターの名前です[[7]](#ch70-ref-7)。ここに何が入っているかで、次の2つに分かれます。

1. **`Caller Computer Name` にクライアントの PC の名前が入っている場合**: その PC の資格情報マネージャーに保存されたネットワークのパスワードや、ネットワークドライブの再接続、バックグラウンドで動くメール・同期アプリケーションが古いパスワードを送り続けています。Wi-Fi（802.1X の PEAP-MSCHAPv2）のプロファイルや、切断したまま残っている古い RDP セッション内のプロセスも同様の原因になります。
2. **`Caller Computer Name` に Web サーバー、ファイルサーバー、VPN や RADIUS のサーバー、Exchange やプロキシの名前が入っている、または空欄の場合**: そのサーバーは、NTLM のパススルー認証を DC へ中継しただけで、本当の送り元はさらに手前のクライアントやスマートフォンです。この場合は、次の順にさかのぼります。
   - 中継したサーバーの Security ログで、同じ時刻の4625を開き、`Source Network Address`（送り元の IP アドレス）、`Workstation Name`、`Logon Process` を確かめます。
   - Security ログだけでは中継の経路がわからない場合は、PDC エミュレーター、認証した DC、中継したサーバーで、一時的に `nltest /dbflag:0x2080ffff` を有効にし、`C:\Windows\debug\netlogon.log` から対象のユーザー名と、`0xC000006A`（パスワードの誤り）や `0xC0000234`（ロックアウト済み）の行を探します。`netlogon.log` には、`SamLogon: Transitive Network logon of DOMAIN\user from CLIENT_PC (via PROXY_SRV) Returns 0xC000006A` のように、どの端末（`CLIENT_PC`）からどのサーバー（`PROXY_SRV`）を経由して失敗したかが1行で記録されます。中継したサーバーが端末の名前を渡さない場合は、`from` の後が空になり、経由したサーバーの名前だけが残ります[[4]](#ch70-ref-4)[[16]](#ch70-ref-16)。その場合は、中継したサーバーの側の記録（4625の送り元のアドレスや、RADIUS のログなど）で送り元を探します。

`netlogon.log` に記録される1行の項目は、次の表のとおりです。

| 項目 | 読み方 | 内容 |
|---|---|---|
| `SamLogon` | 記録の種類 | ログオンの検証の結果を残す行 |
| `DOMAIN\user` | アカウント | 認証を受けたアカウント |
| `from CLIENT_PC` | 送り元の端末 | `from` の後ろ。中継したサーバーが名前を渡さないと空になる |
| `(via PROXY_SRV)` | 経由したサーバー | `via` の後ろ。認証を中継したサーバーの名前 |
| `Returns 0xC000006A` | 結果の値 | `0xC000006A` はパスワードの誤り、`0xC0000234` はロックアウト済み |

表のとおり、中継したサーバーが端末の名前を渡さないときは、`from` の後ろが空になります。発信元（保存された古い資格情報、サービスやスケジュールされたタスクの実行アカウント、スマートフォンのメール設定など）を修正したら、有効にした Netlogon デバッグログを `nltest /dbflag:0x0` で元に戻してください（イベント `4740` と `netlogon.log` の照合例は[4.6節](#ch70-observe-lockout-source)）。

実機で確かめる：[4.6 ロックアウトの発生時刻と接続元を確認する](#ch70-observe-lockout-source)

<a id="ch70-replication-sysvol" name="ch70-replication-sysvol"></a>

### 3.6 ディレクトリの複製エラーと SYSVOL 不整合の切り分け

前提：[2.1 下の層から順に切り分ける考え方](#ch70-layered-triage)、[3.2 診断ツールの通信経路と詳細ログの切り替え](#ch70-diagnostic-tools)

一部の DC だけが古いデータを持つ状態は、ディレクトリの複製エラーだけでなく、別経路で動く SYSVOL（DFSR）の停止でも起きます。

<a id="ch70-replication-sysvol-ce5e1a5" name="ch70-replication-sysvol-ce5e1a5"></a>

#### 3.6.1 複製のエラーの番号から原因を絞る

「ある DC で作ったユーザーが別の DC に現れない」「パスワードを変えたのに、拠点では古いパスワードが通る、または新しいパスワードが通らない」といった症状では、まず `repadmin /replsummary` と `repadmin /showrepl * /errorsonly` で、各 DC の失敗の有無とエラー番号を確認します[[2]](#ch70-ref-2)。成功と失敗が混じっていたら、[第10章の受信状態の確認](10-replication-overview.md#ch10-screen-verify-09-03-section)に沿って対象の[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）と提供元の組を特定し、複製調査の順序（[第11章 4.17.1節](11-replication-model.md#ch11-ho-diagnosis-order)）と経路の仕組み（[第12章 4.10節](12-replication-topology.md#ch12-diagnosis)）を踏まえて切り分けます。代表的なエラーがどの段階を示すかと調べる箇所は、次のとおりです。

| `repadmin` の主なエラー番号 | 意味と内部で起きている状態 | 主な確認点と対処の方針 |
|---|---|---|
| `1722` (`RPC_S_SERVER_UNAVAILABLE`) / `8524`・イベント `2087`・`2088` | 複製元 DC の RPC エンドポイント（135 または動的ポート）へ到達できない、または `_msdcs` ゾーンにあるディレクトリシステムエージェント（DSA）のグローバル一意識別子（GUID）を使った CNAME レコードを DNS で解決できない。すべての名前解決に失敗して複製が止まるとイベント `2087`、CNAME 解決に失敗しても完全修飾ドメイン名（FQDN）や NetBIOS 名で複製自体は成功すると `2088` が記録される | DNS の CNAME／A レコード整合（`ping <GUID>._msdcs.<forest>`）、ファイアウォールの RPC 動的ポート範囲、相手 DC の稼働確認（[第5章 4.7節](05-dns-ad.md#ch05-diagnosis)、[第8章 4.7節](08-rpc.md#ch08-diagnosis)）[[2]](#ch70-ref-2)[[25]](#ch70-ref-25) |
| `1256` / `1908` / `-2146893022` | 1256は相手のシステムに接続できない（接続の失敗）。1908は KDC に接続できない、または Kerberos のエラー。-2146893022（The target principal name is incorrect）は、接続した相手が要求した SPN の主体ではない（DNS が別の DC を指している、DC のパスワードの食い違いなど） | DC 間の時刻差（`w32tm`）、DNS の CNAME・A レコードと接続先の一致、KDC への到達、マシンパスワードの整合を確認する（[第8章 2.6.1節](08-rpc.md#ch08-ad-interfaces-4e65b41)）[[2]](#ch70-ref-2)[[17]](#ch70-ref-17) |
| `8453` (`ERROR_DS_DRA_ACCESS_DENIED`) | 複製を要求した主体に、対象 NC の複製の権利（Replicating Directory Changes など）がない。定期の複製では、NC の先頭の既定の権限の欠落、RODC の場合の Enterprise Read-Only Domain Controllers の権限の欠落、DC のコンピューターアカウントの `userAccountControl` のフラグの欠落。管理者が手動で複製を起動した場合は、その利用者に権限がない、またはユーザーアカウント制御（UAC）で権限のグループがトークンから外れている | NC の先頭の[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）（`dsacls`）、`dcdiag /test:NCSecDesc`・`/test:MachineAccount`、手動の場合は `whoami /all` を確認する（[第8章 4.7.2節](08-rpc.md#ch08-diagnosis-b7d18dc)）[[2]](#ch70-ref-2)[[18]](#ch70-ref-18) |
| `8606`（Insufficient attributes were given to create an object）/ イベント `1988` | 宛先の DC で削除済みとしてガベージコレクションで消えたオブジェクトについて、送信元の DC が更新を送り、厳密な複製整合性（strict replication consistency）を有効にした宛先がそれを拒否している。送信元に[残留オブジェクト](../GLOSSARY.md#term-lingering-object)（Lingering Object）がある | 1988に示された送信元の DC で、`repadmin /removelingeringobjects` などで残留オブジェクトを除去してから複製を再開する（安易に strict の設定を無効化しない。[第11章 2.7.5節](11-replication-model.md#ch11-strict)・[2.7.6節](11-replication-model.md#ch11-lingering-removal)、[第3章 3.2.3節](03-data-store.md#ch03-deletion-and-links-dcce1a5)）[[2]](#ch70-ref-2)[[19]](#ch70-ref-19) |
| Directory Service イベント `2095` / `2103` | サポートされない方法（スナップショットやイメージ）で戻した DC の更新シーケンス番号（[USN](../GLOSSARY.md#term-usn)）ロールバックの検出。DC は Netlogon を一時停止し、複製を止めて隔離される。[VM-Generation ID](../GLOSSARY.md#term-vm-generation-id) による安全復元が働いた場合は、これらではなく2170・1109などが記録され、障害ではない | [第26章 3.1節](26-virtualized-domain-controllers.md#ch26-usn-rollback-example)・[4.8節](26-virtualized-domain-controllers.md#ch26-observe-usn-rollback-quarantine-flag)、[第11章 2.8.2節](11-replication-model.md#ch11-usn-rollback)に従い、2095の場合は対象 DC の強制降格・再昇格または適切な復元手順をとる[[20]](#ch70-ref-20) |

表にないエラーでは、`8614`（イベント `2042`）がよく問題になります。宛先の DC が、ある送信元からの複製を tombstone の保持期間（tombstone lifetime）以上受け取っていないことを示し、DC の時計が保持期間以上先に飛んだ場合にも起きます（[第11章 2.7.4節](11-replication-model.md#ch11-lingering)）[[17]](#ch70-ref-17)。一方、`repadmin /showrepl` や複製キューに現れる **`8461`** は優先度の高い要求に譲って一時中断された状態、**`8477`** は複製要求がキューに積まれて応答を待っている状態です。いずれも高負荷な DC が複製を順番に直列処理していることを示す情報メッセージであり、長時間滞留し続けない限り致命的な失敗ではありません[[17]](#ch70-ref-17)[[26]](#ch70-ref-26)。また、`1722` は下の層の失敗を RPC の層で表したもので、RPC のサービスを再起動すれば直るという意味ではありません。DNS、ポート、相手の DC の稼働を順に確かめます（[第8章 4.7.3節](08-rpc.md#ch08-diagnosis-39718ba)）[[17]](#ch70-ref-17)。

<a id="ch70-replication-sysvol-e907417" name="ch70-replication-sysvol-e907417"></a>

#### 3.6.2 ディレクトリの複製が正常でも SYSVOL がそろわない場合

`repadmin /replsummary` でエラーが0でも、SYSVOL（`\\<domain>\SYSVOL`）のファイルの複製が正常であるとは限りません。SYSVOL は、ディレクトリの複製（DRSUAPI）ではなく、**DFSR** という別の仕組みで複製されるからです（[第13章 2.1節](13-sysvol-dfsr.md#ch13-sysvol-role)）[[8]](#ch70-ref-8)。2つの複製経路の違いと確認すべき3点を[図70-8](#figure-70-troubleshooting-diagnostics-09)に示します。

<a id="figure-70-troubleshooting-diagnostics-09" name="figure-70-troubleshooting-diagnostics-09"></a>

![図70-8 SYSVOL がそろわない理由](../images/70-troubleshooting-diagnostics-09.png)

**図70-8**　SYSVOL がそろわない理由

[図70-8](#figure-70-troubleshooting-diagnostics-09)のとおり、DC 間では GPC（AD のオブジェクト）がディレクトリの複製で届き、GPT（SYSVOL のファイル）は DFSR で届きます。`repadmin` が検査するのはディレクトリの複製経路だけなので、DFSR が止まった2台目の DC では GPC が最新になっても GPT の `GPT.INI` の `Version` は古いまま残ります。

SYSVOL の食い違いを疑うときは、各 DC で次の3点を順に確かめます。

1. `net share`（または `Get-SmbShare`）で、すべての DC が `SYSVOL` と `NETLOGON` の共有を公開しているか（[第13章 4.9.1節](13-sysvol-dfsr.md#ch13-diagnosis-da9c84b)）。
2. DFS Replication のログに、次のイベントや状態が出ていないか。
   - `4012`：長く切断していたメンバーの複製を、コンテンツの鮮度の保護（`MaxOfflineTimeInDays`）が止めた
   - `2213`：データベースのダーティシャットダウンを検出し、自動回復をせずに複製を止めた。管理者が再開するまで、複製は止まったままになる
   - ステージングの領域の不足
   （[第13章 2.6節](13-sysvol-dfsr.md#ch13-initial-sync-recovery)・[4.9節](13-sysvol-dfsr.md#ch13-diagnosis)）[[8]](#ch70-ref-8)
3. 各 DC の `C:\Windows\SYSVOL\domain\Policies\{GPO-GUID}\GPT.INI` の `Version` の値が、AD 上の GPC（`CN={GPO-GUID},CN=Policies,CN=System,...`）の `versionNumber` 属性と一致しているか（[第13章 4.7.2節](13-sysvol-dfsr.md#ch13-backlog-and-versions-01ae231)、値の読み方は[第42章 3.2節](42-core-group-policy.md#ch42-gpt-versions)）。

GPC と GPT のバージョンを DC ごとに比べた例は、第13章 4.7.2節（[画面13-25a](13-sysvol-dfsr.md#ch13-screen-verify-12-08-a)〜[画面13-25c](13-sysvol-dfsr.md#ch13-screen-verify-12-08-c)）にあります。2台目の DC で DFSR を止めて GPO を変えると、AD 側の `versionNumber` は両方の DC で新しい値になりますが、停止した DC の `GPT.INI` の `Version=` だけが古い値のまま残ります。ディレクトリの複製が正常でも、DFSR が止まった DC では GPC と GPT が食い違い、DFSR を再開すると両方がそろいます。

<a id="ch70-group-policy-triage" name="ch70-group-policy-triage"></a>

### 3.7 グループポリシーが適用されない原因の段階的特定

前提：[2.1 下の層から順に切り分ける考え方](#ch70-layered-triage)、[3.6 ディレクトリの複製エラーと SYSVOL 不整合の切り分け](#ch70-replication-sysvol)

前節の SYSVOL の食い違いは、グループポリシーの障害として見えることが多いです。GPO が意図どおりに反映されないときは、設定の中身を見る前に、[第42章 4.10節](42-core-group-policy.md#ch42-gp-diagnosis)と[第45章 4.7節](45-rsop.md#ch45-result-mismatches)で確認した処理の段階、つまり **①適用する GPO の候補の選択 → ②フィルターと権限 → ③GPC と GPT の取得 → ④CSE による適用と再起動の条件** のどこで止まったかを特定します[[5]](#ch70-ref-5)。よく見る原因と止まる段階の対応を[図70-9](#figure-70-troubleshooting-diagnostics-10)に示します。

<a id="figure-70-troubleshooting-diagnostics-10" name="figure-70-troubleshooting-diagnostics-10"></a>

![図70-9 GPO が反映されない原因を段階で探す](../images/70-troubleshooting-diagnostics-10.png)

**図70-9**　GPO が反映されない原因を段階で探す

[図70-9](#figure-70-troubleshooting-diagnostics-10)のように、GPO が反映されるまでの4段階には、それぞれつまずきやすい典型的な原因があります。どの段階で除外されたかは、`gpresult /h` で出力したレポートから適用されなかった GPO とその理由を一覧で確認できます。4つの原因の具体的な内容は次のとおりです。

1. **コンピューターの構成とユーザーの構成の取り違え**: コンピューターの構成に入れた設定は、ユーザーの OU にリンクしても、ループバック処理を構成しない限り適用されません（[第42章 2.2.1節](42-core-group-policy.md#ch42-gpo-selection-26f4135)・[2.4節](42-core-group-policy.md#ch42-loopback)）。対象のオブジェクト（PC かユーザーか）がある OU に GPO がリンクされているか、GPO をリンクできない既定の `Computers` コンテナーに置かれたままになっていないかを、最初に確かめます。
2. **MS16-072以降のセキュリティフィルターの権限の不足**: 特定のユーザーのグループだけに GPO を適用しようとして、GPMC の「セキュリティフィルター処理」から `Authenticated Users` を削除し、ユーザーのグループだけを加えると、**GPO を取得するコンピューターアカウントが GPO の読み取り（Read）の権限を失い、ユーザーの構成の適用まで失敗します**[[9]](#ch70-ref-9)。MS16-072以降は、ユーザーの GPO もコンピューターのセキュリティコンテキストで取得されるからです。ユーザーで絞る場合でも、委任（Delegation）タブで `Domain Computers`（または `Authenticated Users`）に、Apply group policy を付けない読み取り（Read）を残します。`Domain Computers` をセキュリティフィルターの側に入れると Apply まで付くため、委任のタブで加えます（[第42章 2.3.2節](42-core-group-policy.md#ch42-security-wmi-filtering-5f81b20)、[第43章 2.4.4節](43-gpmc.md#ch43-management-rights-53f5210)）[[9]](#ch70-ref-9)。
3. **GPC や GPT の取得の失敗（イベント 1058、1030など）**: System ログに、`gpt.ini` を読めないことを示す `1058`（SMB の遮断、SMB 署名や NTLM の制限との不一致、DFS 名前空間の参照のキャッシュの食い違い、DFSR の未同期など。詳細のエラーコードが3ならパスがない、5ならアクセス拒否）や、新しい設定の取得に失敗したことを示す `1030`（LDAP のポートの遮断など）が出ていないかを確かめます。DC の LDAP に接続できないときは `1129`、LDAP のバインドに失敗したときは `1006` になります。これらは `ActivityID` で GroupPolicy の Operational ログを絞ると、1回の処理の流れとして確認できます（[第42章 4.10.4節](42-core-group-policy.md#ch42-gp-diagnosis-332c94b)、[第45章 4.6節](45-rsop.md#ch45-activity-id)）[[5]](#ch70-ref-5)。AD 上の GPC を残したまま SYSVOL 側の GPT フォルダーが欠落した状態では、Operational ログに `7017`、System ログに `1058`（`ErrorCode = 3`）が記録され、GPT を復元すると次の更新で復旧します（[第42章](42-core-group-policy.md#ch42-screen-verify-42-30)）。
4. **同期の処理、再起動の条件、低速リンクの判定**: ソフトウェアのインストール（[第49章](49-software-installation.md#ch49-overview)）、[フォルダーリダイレクト](../GLOSSARY.md#term-folder-redirection)（[第51章](51-folder-redirection.md#ch51-overview)）、スタートアップスクリプト（[第48章](48-scripts.md#ch48-overview)）は、`gpupdate` だけでは完了せず、再ログオンや再起動が必要になります。また、VPN 越しなどで低速リンクと判定された端末では、一部の CSE が既定で処理されません（[第42章 2.5.11節](42-core-group-policy.md#ch42-processing-triggers-e537014)）。対象の端末で管理者として `gpresult /h .\gpreport.html` を出力すれば、適用されなかった GPO とその理由を一覧で確かめられます（[第45章 4.4節](45-rsop.md#ch45-gpresult)）。

MS16-072以降のユーザー GPO 除外と修復の実機画面は、[第42章 4.6節](42-core-group-policy.md#ch42-observe-security-wmi-filtering)（[画面42-21a](42-core-group-policy.md#ch42-screen-verify-36-06-a)〜[画面42-21d](42-core-group-policy.md#ch42-screen-verify-36-06-d)）で確認できます。セキュリティフィルターをユーザーだけにした GPO では、委任タブに `Authenticated Users` も `Domain Computers` もなく、`gpresult /scope user /r` ではその GPO が `Filtering: Not Applied (Unknown Reason)` として除外されます。理由はアクセス拒否とは表示されないため、`gpresult` の理由の欄だけでは端末の Read 権限の不足に気づきにくくなります。委任タブで `Domain Computers` に Read だけを加え（Apply group policy が付かないことは[第43章 画面43-16b](43-gpmc.md#ch43-screen-verify-37-03-b) で確認できます）、再取得すると同じ GPO が `Applied Group Policy Objects` に入ります。

<a id="ch70-certificate-triage" name="ch70-certificate-triage"></a>

### 3.8 LDAP over TLS（LDAPS）の検証と証明書による認証失敗の切り分け

前提：[2.1 下の層から順に切り分ける考え方](#ch70-layered-triage)、[3.2 診断ツールの通信経路と詳細ログの切り替え](#ch70-diagnostic-tools)

証明書を使う接続や認証の失敗は、TLS の通信の段階、失効の確認（CRL、OCSP）、AD のアカウントへの対応付けの3つの段階のどれかで起きます（[第18章 2.7節](18-ldap-security.md#ch18-tls-endpoints)・[4.9節](18-ldap-security.md#ch18-diagnosis)、[第57章 2.6節](57-certificate-services.md#ch57-revocation-crl)・[2.7節](57-certificate-services.md#ch57-ocsp-publication)、[第58章 2.2節](58-certificate-account-mapping.md#ch58-candidate-binding)）。段階ごとの原因と確認先を[図70-10](#figure-70-troubleshooting-diagnostics-11)に示します。

<a id="figure-70-troubleshooting-diagnostics-11" name="figure-70-troubleshooting-diagnostics-11"></a>

![図70-10 証明書の失敗を 3つの段階に分ける](../images/70-troubleshooting-diagnostics-11.png)

**図70-10**　証明書の失敗を 3つの段階に分ける

[図70-10](#figure-70-troubleshooting-diagnostics-11)のとおり、証明書を使う接続や認証の失敗は「TLS と名前」「失効の確認」「アカウントへの対応付け」の3つの段階に分かれ、同じ「証明書のエラー」に見えても段階ごとに原因と確認先のログやコマンドが異なります。

1つ目は、LDAPS（636、3269）の接続を確立できない場合です。原因は次のとおりです。

- クライアントが接続に使った名前（IP アドレス、短いホスト名、CNAME の別名など）が、DC のサーバー証明書の主体名（Subject）やサブジェクト代替名（Subject Alternative Name、SAN）に含まれていない。証明書の検証で拒否される（[第17章 2.5節](17-directory-search.md#ch17-connection-bind)、[4.9節](#ch70-observe-ldaps-cert-san)）
- DC に複数の証明書があり、AD DS が、意図しない期限切れの証明書やクライアント認証用の証明書を選んでいる。選ぶ先は、NTDS のサービスの証明書ストアか、ローカル コンピューターのストアである
- 秘密鍵の読み取りの権限が足りず、System ログに Schannel のエラー（`36870`、`36888` など）が出ている
- TLS を終端するロードバランサーを挟んだ構成で、クライアントが受け取る証明書と DC の TLS の証明書が違う。DC の LDAP のチャネルバインディング（CBT）を When supported や Always にすると、CBT に対応したクライアントの TLS 上の [SASL](../GLOSSARY.md#term-sasl) バインドが検証に失敗する。診断レベルを上げていれば、イベント `3039` が記録される（第18章 2.7節・[4.6.2節](18-ldap-security.md#ch18-signing-cbt-events-0faf693)）[[10]](#ch70-ref-10)

2つ目は、CRL や OCSP に届かないことによる認証の失敗です。[PKINIT](../GLOSSARY.md#term-pkinit)（スマート カードや証明書によるログオン）では、クライアントは KDC の証明書の失効を、DC（KDC）はクライアントの証明書の失効を確かめます。ファイアウォールやプロキシが原因で、DC の SYSTEM のコンテキストから HTTP の [CRL 配布ポイント](../GLOSSARY.md#term-cdp)（CDP）に届かないと、証明書そのものは正しくても `CRYPT_E_REVOCATION_OFFLINE` で認証が拒否されます。DC で `certutil -verify -urlfetch` を実行し、CAPI2 の Operational ログ（既定では無効）を有効にして、失効の確認の成否を確かめます（[第57章 4.6節](57-certificate-services.md#ch57-observe-revocation-crl)・[4.7節](57-certificate-services.md#ch57-observe-ocsp-publication)、[4.8節](#ch70-observe-certutil-urlfetch)）。

3つ目は、KB5014754 の Full Enforcement による対応付けの拒否です。2025年2月の更新から Full Enforcement が既定になり、2025年9月以降の更新では互換モードに戻せません（[第58章 3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline)）。DC に、SID 拡張（`1.3.6.1.4.1.311.25.2`）を含まない外部の CA や古い証明書を提示し、対象のアカウントの `altSecurityIdentities` にも強い形式（`X509:<I>...<SR>...`、`<SKI>`、`<SHA1-PUKEY>` など）の対応付けがないと、KDC は対応付けを拒否し、DC の System ログにイベント39を記録します。証明書の SID とアカウントの SID が一致しない場合（アカウントを同じ名前で作り直した場合など）はイベント41になります（[第58章 4.7.1節](58-certificate-account-mapping.md#ch58-mapping-diagnostics-0739751)）[[11]](#ch70-ref-11)。Schannel を使う TLS のクライアント証明書の認証でも、Schannel から要求を受けた KDC が同じ判断をします（[第58章 2.5.1節](58-certificate-account-mapping.md#ch58-schannel-path-5e0b919)）。

実機で確かめる：[4.8 certutil -verify -urlfetch で DC 証明書の失効確認経路を確認する](#ch70-observe-certutil-urlfetch)、[4.9 LDAPS（TCP 636）接続で提示される DC 証明書の Subject と SAN を確認する](#ch70-observe-ldaps-cert-san)

<a id="ch70-values" name="ch70-values"></a>

### 3.9 設定値・既定値・上限の一覧

前提：[2.1 下の層から順に切り分ける考え方](#ch70-layered-triage)、[2.2 層ごとに最初に確かめる値](#ch70-first-checks)

本章で扱う主な既定値、ポート、診断ログの切り替え値は次のとおりです。

| 項目 | 既定値・目安 | 説明の節 | 実機で確かめる節 |
|---|---|---|---|
| Kerberos の時刻差の許容差 | 5分（超えると `KRB_AP_ERR_SKEW`） | [2.1.1節](#ch70-layered-triage-436c31e)・[3.1節](#ch70-logon-secure-channel-971b229) | [4.2節](#ch70-observe-4625-4771-failure-codes) |
| 拠点の DC との通信で通すポート | TCP/UDP 53、88、135、389、445、3268、RPC の動的ポート 49152〜65535。ADWS は TCP 9389 | [2.1.2節](#ch70-layered-triage-2b62323)・[3.2.1節](#ch70-diagnostic-tools-e9cca7f) | [4.3節](#ch70-observe-adws-only-stopped) |
| Netlogon デバッグログ | `nltest /dbflag:0x2080ffff` で有効、`nltest /dbflag:0x0` で無効。`netlogon.log` は 20MB に達すると `netlogon.bak` に替わる | [3.2.2節](#ch70-diagnostic-tools-0804eec) | [4.6節](#ch70-observe-lockout-source) |
| Group Policy のデバッグ | `%windir%\debug\usermode` を作成したうえで `GPSvcDebugLevel = 0x30002` | [3.2.2節](#ch70-diagnostic-tools-0804eec) | — |
| DFSR の保護 | `MaxOfflineTimeInDays`（既定 60日）を超えるとイベント 4012 で複製を停止（AD DS の `tombstoneLifetime` 既定 180日とは別） | [3.6.2節](#ch70-replication-sysvol-e907417) | — |

<a id="ch70-hands-on" name="ch70-hands-on"></a>

## 4. 実機で確かめる：ロックアウト追跡・証明書検証・ADWS と認証コードの確認

<a id="ch70-ho-tools" name="ch70-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

実機確認では、ドメインコントローラー（DC）、メンバーサーバー、クライアント端末上で PowerShell（ActiveDirectory モジュール）、イベントビューアー（`eventvwr.msc`）、`nltest`、`certutil`、`net use` を使います。

状態を変える操作と戻し方は、次の表のとおりです。

| 状態を変える操作（該当節） | 影響すること | 戻し方と確認 |
|---|---|---|
| ADWS サービスの一時停止による切り分け再現（[4.3節](#ch70-observe-adws-only-stopped)） | 停止している間、その DC に対する PowerShell ActiveDirectory モジュールや ADAC（`dsac.exe`）の接続が失敗します。 | 確認後ただちに `Start-Service ADWS` で再開し、`Get-ADDomain` の応答を確認します。 |
| セキュアチャネルの修復と端末の再起動（[4.5節](#ch70-observe-dc-os-versions-and-5719)） | `Test-ComputerSecureChannel -Repair` が、端末のコンピューターアカウントのパスワードをリセットします。 | 修復の前に `Test-ComputerSecureChannel -Verbose` で状態を確かめ、必要な資格情報とローカルの管理者を用意します。修復の後は必要に応じて再起動または再ログオンし、`Test-ComputerSecureChannel` が `True` を返すことを確かめます。 |
| ロックアウトの調査に使う監査・一時 Password Settings Object（PSO）・Netlogon ログ（[4.2節](#ch70-observe-4625-4771-failure-codes)・[4.6節](#ch70-observe-lockout-source)） | 記録を増やすとディスクを消費し、調査対象外の認証情報のメタデータも記録されます。 | 現在の設定を記録し、必要な項目と期間だけ変更します。調査後は `nltest /dbflag:0x0` と元の監査ポリシーへ戻し、一時 PSO と試験ユーザーを削除します。 |

テスト用オブジェクトと一時ファイルの作成・使用・片付けの対応は次のとおりです。

| オブジェクト・ファイル名 | 種類 | 作成・使用する節 | 片付ける節 |
|---|---|---|---|
| `lockout01`・`LockoutTestPso` | 試験ユーザー・しきい値 3 の一時 PSO | [4.6節](#ch70-observe-lockout-source) | [4.6節](#ch70-observe-lockout-source)（末尾で `nltest /dbflag:0x0` とともに削除） |
| `$env:TEMP\dc01.cer` | DC サーバー証明書の公開部分ファイル | [4.8節](#ch70-observe-certutil-urlfetch) | [4.8節](#ch70-observe-certutil-urlfetch)（確認直後に削除） |

<a id="ch70-observe-4625-4771-failure-codes" name="ch70-observe-4625-4771-failure-codes"></a>

### 4.2 Security ログの 4625・4771・4768 から認証状態コードを確認する

DC のイベントビューアー（`eventvwr.msc`）で **Windows Logs → Security**（Windows ログ → セキュリティ）を開きます。右ペインの **Filter Current Log...**（現在のログをフィルター）でイベント ID に **`4625, 4768`**（事前認証失敗も見る場合は **`4771`** を追加）を指定します。該当イベントを開くと、Kerberos チケット要求とログオン失敗の記録（[3.1節](#ch70-logon-secure-channel-971b229)）を確認できます。

<a id="ch70-screen-verify-57-09" name="ch70-screen-verify-57-09"></a>

![画面70-1 イベントビューアーで見た Security ログのイベント 4768 プロパティ](../images/captures/VERIFY-67-09.png)

**画面70-1**　イベントビューアーで見た Security ログのイベント 4768 プロパティ

[画面70-1](#ch70-screen-verify-57-09)は、DC のイベントビューアーで開いたイベント `4768` のプロパティ画面です（詳細欄の下部へスクロールすると `Result Code` や `Ticket Encryption Type` が続きます）。`4768` の主な確認項目を次の表にまとめます。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 | `Security` | DC のセキュリティ監査ログ |
| ソース | `Microsoft-Windows-Security-Auditing` | Windows の認証監査プロバイダー |
| イベント ID | `4768`（失敗時は `4771`・`4625` も対象） | Kerberos 認証チケット（TGT）の要求結果 |
| レベル / タスク | `Information` / `Kerberos Authentication Service` | TGT 発行の監査カテゴリ |
| 主な内容 | アカウント名（例：同期用サービスアカウント）、レルム名（`AD.EXAMPLE.COM`）、下部詳細欄の結果コード `0x0` | 結果コードが `0x0` なら正常発行。`0x18` や `0x25` なら [3.1節](#ch70-logon-secure-channel-971b229) の表と突き合わせる |

複数件のイベントから XML 内の `Status`・`SubStatus`・`FailureCode` だけを一覧で抜き出したい場合は、PowerShell を補助として使えます。

```powershell
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4625,4771,4768} -MaxEvents 10 -ErrorAction SilentlyContinue | ForEach-Object { $x=[xml]$_.ToXml(); $st=($x.Event.EventData.Data | Where-Object {$_.Name -in 'Status','SubStatus','FailureCode'} | ForEach-Object {"$($_.Name)=$($_.'#text')"}) -join ' '; [pscustomobject]@{ Time=$_.TimeCreated; Id=$_.Id; Codes=$st } } | Format-Table -AutoSize
```

| 監査設定と認証結果の状態 | 記録されるイベント | 障害切り分けでの違い |
|---|---|---|
| 失敗監査 OFF（成功のみ）＋認証失敗 | `4771` が出ず、`4768` の成功記録だけが見える | 失敗が起きていないと誤認しやすい（まず `auditpol /get /category:*` で監査設定を確認） |
| 失敗監査 ON＋誤パスワード／時刻ずれ | DC に `4771`（`0x18`・`0x25`）、端末に `4625`（`0xC000006A`・`0xC0000133`） | 16進コードからパスワード不一致・ロックアウト・時刻ずれを即座に切り分けられる |

Windows 11 や Windows Server 2025 のクライアントでは、新規の TGT 取得時に `KRB-ERROR(0x19)` の `stime` でクライアント単独の時刻差が自動補正され、`0x25`（`KRB_AP_ERR_SKEW`）が記録されない場合があります。接続先サーバー側の時計ずれやキャッシュ済み TGT の利用時、非補正クライアントでは引き続き `0x25` が発生します（[第7章](07-windows-time.md#ch07-screen-verify-07-13)）。

失敗監査の前後差を確かめる場合は、まず `auditpol /backup /file:"$env:TEMP\audit-bak.csv"` で現在の監査設定を退避します。そのうえで `auditpol /set /subcategory:"{0CCE9242-69AE-11D9-BED3-505054503030}" /failure:enable`（`Kerberos Authentication Service`、OS 表示言語に依存しない GUID 指定）を有効化し、誤パスワードでのサインインでイベント `4771` が出ることを確認します。確認後は `auditpol /restore /file:"$env:TEMP\audit-bak.csv"` と一時ファイルの削除で元の監査ポリシーへ戻してください。

<a id="ch70-observe-adws-only-stopped" name="ch70-observe-adws-only-stopped"></a>

### 4.3 ADWS 停止時の Get-ADDomain 失敗と LDAP 到達性を確認する

コマンドごとの通信経路の違い（[3.2.1節](#ch70-diagnostic-tools-e9cca7f)）を確かめるため、2台目の DC 上で `ADWS` サービスだけを一時停止し、同じ DC に対する LDAP（TCP 389）は応答し続ける一方で PowerShell の `Get-ADDomain`（TCP 9389）だけが失敗する違いを確認します。確認の直後に `Start-Service ADWS` で復旧を確かめます。

> [!WARNING]
> `Stop-Service ADWS` を実行している間、その DC を接続先に指定した PowerShell ActiveDirectory モジュールや ADAC（`dsac.exe`）はすべて失敗します。本番 DC ではサービスを停止せず、`Get-Service ADWS` と `Test-NetConnection -Port 389`／`-Port 9389` で状態を確認してください。

```powershell
# 2 台目の DC（dc02.ad.example.com）上で管理者権限の PowerShell から実行する
Stop-Service ADWS; "ADWS status: $((Get-Service ADWS).Status)"
try { Get-ADDomain -Server dc02.ad.example.com } catch { '[Get-ADDomain while ADWS stopped] ' + $_.Exception.Message }
@(389,9389) | ForEach-Object { [pscustomobject]@{ Port=$_; Tcp=(Test-NetConnection dc02.ad.example.com -Port $_ -WarningAction SilentlyContinue).TcpTestSucceeded } } | Format-Table -AutoSize
Start-Service ADWS; Start-Sleep 2; "ADWS restored: $((Get-Service ADWS).Status) / Domain=$((Get-ADDomain -Server dc02.ad.example.com).DNSRoot)"
```

<a id="ch70-screen-verify-57-07" name="ch70-screen-verify-57-07"></a>

![画面70-2 ADWS 一時停止時の Get-ADDomain 失敗、TCP 389 成功／9389 失敗、および即時再開](../images/captures/VERIFY-67-07.png)

**画面70-2**　ADWS 一時停止時の Get-ADDomain 失敗、TCP 389 成功／9389 失敗、および即時再開

[画面70-2](#ch70-screen-verify-57-07)では、`ADWS` を停止した状態で `Get-ADDomain` が失敗し、ポート疎通試験も `389 : True` と `9389 : False` に明確に分かれています。`Start-Service ADWS` で再開するとすぐに応答が戻ります。`Get-AD*` が失敗しても、LDAP 全体が止まっているとは限りません。

| ADWS サービスの状態 | `Get-ADDomain`（TCP 9389） | LDAP 接続（TCP 389） | 切り分けの判断 |
|---|---|---|---|
| 稼働中（ON・通常状態） | 成功（ドメイン情報を返す） | 成功（`TcpTestSucceeded : True`） | ADWS・LDAP ともに応答中 |
| 停止中（OFF） | `ADServerDownException` で失敗 | 成功のまま（`TcpTestSucceeded : True`） | 障害は ADWS／9389 に限定され、ディレクトリ本体は稼働中 |

<a id="ch70-observe-ldap-ping-netjoin-reuse" name="ch70-observe-ldap-ping-netjoin-reuse"></a>

### 4.4 DC の探索とドメイン参加の失敗段階を確認する

ドメイン参加の失敗段階（[3.3.1節](#ch70-dc-discovery-join-f440502)）を切り分けるため、クライアント端末で DNS の SRV レコード解決、`nltest /dsgetdc:<domain> /force`（DNS SRV 照会 ＋ UDP 389 LDAP ping）、および `NetSetup.LOG` の末尾を順に確認します。あわせて KB5020276 以降のコンピューターアカウント再利用制限の旧互換キー `NetJoinLegacyAccountReuse` が残っていないかも確認します。

```powershell
# クライアント端末で DNS の SRV 解決、DC Locator、NetSetup.LOG の末尾を確認する
$domain = 'ad.example.com'
Resolve-DnsName -Name "_ldap._tcp.dc._msdcs.$domain" -Type SRV
nltest /dsgetdc:$domain /force | Select-Object -First 12
Get-Content -Path "$env:windir\debug\NetSetup.LOG" -Tail 35
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -ErrorAction SilentlyContinue | Select-Object NetJoinLegacyAccountReuse | Format-List
```

<a id="ch70-screen-verify-57-10" name="ch70-screen-verify-57-10"></a>

![画面70-3 nltest /dsgetdc /force の応答内容と Control\Lsa\NetJoinLegacyAccountReuse 設定](../images/captures/VERIFY-67-10.png)

**画面70-3**　nltest /dsgetdc /force の応答内容と Control\Lsa\NetJoinLegacyAccountReuse 設定

[画面70-3](#ch70-screen-verify-57-10)の上段では、DC Locator が 1台目の DC を選び、`Dc Site Name` と `Our Site Name` がともに `Default-First-Site-Name` で一致し（`CLOSE_SITE` フラグあり）、`PDC GC DS LDAP KDC TIMESERV WRITABLE` などの機能が広告されています。下段の `NetJoinLegacyAccountReuse` は未設定です。2024年8月13日以降の更新を適用した環境（Windows Server 2025 を含む）ではこのキーのサポート自体が撤去されているため、仮に古い設定として `1` が残っていても別所有者の既存コンピューターアカウント再利用は拒否されます（[第1章 3.4節](01-domains-forests.md#ch01-logon-and-join-d761cb9)・[4.6.2節](01-domains-forests.md#ch01-observe-machine-quota-reuse-reg)）。

| 再利用の条件（KB5020276 以降） | 別所有者の既存コンピューター名でドメイン参加したときの動作 | 確認できる結果 |
|---|---|---|
| 許可リストの対象外で、`NetJoinLegacyAccountReuse = 1` だけを設定している場合 | 2024年8月以降の更新ではレジストリ値にかかわらず再利用を拒否する | `NetSetup.LOG` に `0xaac`（`NERR_AccountReuseBlockedByPolicy`）が記録され参加失敗 |
| 作成者本人・管理者作成、または DC の許可リスト ポリシー（`Domain controller: Allow computer account re-use during domain join`）対象 | 要件を満たす所有者の既存アカウントに限り再利用を許可する | 権限と許可リストの条件を満たせば参加が通る |

<a id="ch70-observe-dc-os-versions-and-5719" name="ch70-observe-dc-os-versions-and-5719"></a>

### 4.5 セキュアチャネルの確認・修復と 5719 イベントを確認する

セキュアチャネルの障害を切り分ける際は、まずイベントビューアー（`eventvwr.msc`）の **Windows Logs → System**（Windows ログ → システム）を開き、**Filter Current Log...**（現在のログをフィルター）でイベント ID **`5719`** を指定して、Netlogon のセキュア セッション確立エラーの有無と発生時刻を確認します（[3.4.1節](#ch70-logon-secure-channel-4294808)）。あわせて、接続先となり得るドメイン内の全 DC の OS バージョン（`OperatingSystem`・`OperatingSystemVersion`）を PowerShell で確認し、セキュアチャネルの暗号仕様や DC 世代の混在が関係していないかを切り分けます（[2.1.2節](#ch70-layered-triage-2b62323)）。

```powershell
Get-ADDomainController -Filter * | Select-Object HostName,OperatingSystem,OperatingSystemVersion | Format-Table -AutoSize
```

<a id="ch70-screen-verify-57-12" name="ch70-screen-verify-57-12"></a>

![画面70-4 イベントビューアーで見た System ログの NETLOGON イベント 5719 プロパティ](../images/captures/VERIFY-67-12.png)

**画面70-4**　イベントビューアーで見た System ログの NETLOGON イベント 5719 プロパティ

[画面70-4](#ch70-screen-verify-57-12)は、イベントビューアーの `System` ログに記録された `NETLOGON` のイベント `5719` のプロパティ画面です。記録されたイベントの内容と読み方を次の表に整理します。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 | `System` | OS のネットワーク・サービス層の基本ログ |
| ソース | `NETLOGON` | ドメインとのセキュアチャネルを管理するサービス |
| イベント ID | `5719` | ドメインコントローラーとのセキュア セッション確立に失敗 |
| レベル / タスク | `Error` / `None` | 認証失敗やネットワーク未準備で発生するエラー |
| 主な内容 | 対象ドメインへのセキュア セッション確立失敗（`An internal error occurred` やドメイン未到達） | 起動直後の単発か、現在も継続して発生しているかを時刻で切り分ける |

スナップショットの巻き戻しなどでコンピューターアカウントのセキュアチャネルが破損している場合は、端末にローカルの管理者でサインインし、管理者権限の Windows PowerShell から修復して再起動します（3.4.1節）。

> [!WARNING]
> `Test-ComputerSecureChannel -Repair` はコンピューターアカウントのパスワードをリセットします。修復の前に必ず `Test-ComputerSecureChannel -Verbose` で状態を確認し、単発のイベント `5719` だけで実行しないでください。修復の後は必要に応じて再起動または再ログオンし、`Test-ComputerSecureChannel` が `True` を返すことを確かめます。

```powershell
# メンバー端末で、管理者として開いた Windows PowerShell から実行する
Test-ComputerSecureChannel -Verbose                          # False なら破損
Test-ComputerSecureChannel -Repair -Credential (Get-Credential)
Restart-Computer                                             # 修復の後に再起動する
# 再起動の後にもう一度確認する
Test-ComputerSecureChannel -Verbose                          # True なら修復できている
```

| 発生パターン | 現在の確認結果（`nltest /dsgetdc`・`Test-ComputerSecureChannel`） | 対応の判断 |
|---|---|---|
| 起動・ネットワーク初期化時の単発（正常復旧済み） | 両コマンドとも成功（`True`） | 一過性の記録であり、コンピューターアカウントのリセットは不要 |
| DNS 障害またはセキュアチャネル破損（継続発生） | 失敗（`0x54b` または `False`） | まず DNS・通信を調べ、破損なら `Test-ComputerSecureChannel -Repair` で修復して再起動する |

セキュアチャネルが実際に破損した状態（`Test-ComputerSecureChannel` の `False`、`nltest /sc_verify` の `5 0x5 ERROR_ACCESS_DENIED`、`NETLOGON` イベント `3210`・`5719`）から `Test-ComputerSecureChannel -Repair` で `True` へ復旧するまでの実機出力は、セキュアチャネルの検証手順にまとめています（[第25章 4.3節](25-domain-join-secure-channel.md#ch25-screen-verify-25-13)）。

<a id="ch70-observe-lockout-source" name="ch70-observe-lockout-source"></a>

### 4.6 ロックアウトの発生時刻と接続元を確認する

テスト用アカウント（`lockout01`）に、メンバーサーバー経由で誤ったパスワードの認証を発生させます。PDC エミュレーターへの集約と発信元の追跡（[2.3節](#ch70-lockout-source-c17166a)・[3.5節](#ch70-lockout-source)）は、クライアント側のエラーの変化、`Security` ログのイベント `4740`・`4776`、`netlogon.log` の `SamLogon` 行の3つで確かめます。

> [!WARNING]
> Netlogon デバッグログ（`nltest /dbflag:0x2080ffff`）はログ出力を増やします。確認が終わったら必ず `nltest /dbflag:0x0` で無効へ戻し、一時 PSO と試験ユーザーを削除してください。

```powershell
# 1. PDC エミュレーター上で実行：試験ユーザー lockout01 と一時 PSO を作成し、Netlogon デバッグ ログを有効化する
$pdc = (Get-ADDomain).PDCEmulator
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Server $pdc -Name 'lockout01' -SamAccountName 'lockout01' -AccountPassword $pw -Enabled $true
Remove-Variable pw
New-ADFineGrainedPasswordPolicy -Server $pdc -Name 'LockoutTestPso' -Precedence 50 `
    -LockoutThreshold 3 -LockoutDuration '00:15:00' -LockoutObservationWindow '00:15:00'
Add-ADFineGrainedPasswordPolicySubject -Server $pdc -Identity 'LockoutTestPso' -Subjects 'lockout01'
nltest /dbflag:0x2080ffff
```

手順 2 では、しきい値（3回）の手前まで2回失敗させてから、間隔を置いて3回試します。試行の間を約50秒空けるのは、`netlogon.log` や `Security` ログの時刻から、どの試行の記録かを見分けやすくするためです（待ち時間は目安で、短くしても動作は変わりません）。

```powershell
# 2. クライアント端末で実行：メンバー サーバー（srv01）の IP アドレス宛てに誤ったパスワードで試行してロックアウトを再現する
# （同じ IP への既存接続があるとエラー 1219 で止まるため、先に net use \\$srvIp\IPC$ /delete を確認する）
$srvIp = (Resolve-DnsName srv01.ad.example.com -Type A | Select-Object -First 1).IPAddress
$bad = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 16 | ForEach-Object { [char]$_ })
# 2a. しきい値の手前まで2回失敗させる（どちらも System error 1326）
1..2 | ForEach-Object { net use \\$srvIp\IPC$ $bad /user:AD\lockout01 }
# 2b. 3回目の失敗でロックアウトし、続く2回は System error 1909 になる
foreach ($i in 1..3) { net use \\$srvIp\IPC$ $bad /user:AD\lockout01; Start-Sleep 50 }
Remove-Variable bad
```

<a id="ch70-screen-verify-57-03-a" name="ch70-screen-verify-57-03-a"></a>

![画面70-5a 誤ったパスワードで認証を失敗させ、アカウントをロックアウトさせたクライアントの画面](../images/captures/VERIFY-67-03-a.png)

**画面70-5a**　誤ったパスワードで認証を失敗させ、アカウントをロックアウトさせたクライアントの画面

[画面70-5a](#ch70-screen-verify-57-03-a)は、手順 2b の `net use` を繰り返した画面です。クライアント端末からメンバーサーバーの IP アドレス宛てに、誤ったパスワードで接続しています。Windows クライアントは既定では IP アドレスに対して Kerberos を試みないため、NTLM 認証になります。ユーザー `lockout01` にはロックアウトのしきい値を 3回にしたポリシーを適用しています。画面の最初の `net use` は `System error 1326`（ユーザー名またはパスワードが正しくない）です。この試行の前に 2回失敗していたため、この試行が 3回目の失敗となり、しきい値に達してロックアウトされます。続く 2回の試行は `System error 1909`（アカウントがロックアウトされている）に変わっています。

続いて、PDC エミュレーターの `Security` ログから PowerShell の `Get-WinEvent -ComputerName $pdc` でイベント `4740`（および関連する `4771`・`4776`）を抽出し、`auditpol` で対象サブカテゴリの監査設定を確認します。イベントビューアーの **Windows Logs → Security**（Windows ログ → セキュリティ）でも、イベント ID `4740, 4776` で絞り込めます。

<a id="ch70-screen-verify-57-03-b" name="ch70-screen-verify-57-03-b"></a>

![画面70-5b PDC エミュレーターのイベント 4740 の抽出と、4771・4776 の検索、監査ポリシー](../images/captures/VERIFY-67-03-b.png)

**画面70-5b**　PDC エミュレーターのイベント 4740 の抽出と、4771・4776 の検索、監査ポリシー

[画面70-5b](#ch70-screen-verify-57-03-b)は、PDC エミュレーターに対して下の `4740` 抽出コマンドを実行し、対象ユーザーを `lockout01` に絞った出力です。上段では `TimeCreated` が `2026/11/18 4:58:19`、`LockedUser` が `lockout01`、`CallerComputer`（イベント XML の `TargetDomainName`）が `CLIENT01` と抽出されており、メンバーサーバーを経由した NTLM 認証でも要求元の端末名が DC まで渡ったことがわかります（中継サーバーが端末名を渡さない場合はサーバー名または空欄になります）。中段の `4771`・`4776` の検索結果が空である理由は下段の `auditpol` で裏付けられ、`Credential Validation` と `Kerberos Authentication Service` が `Success` のみで失敗監査が無効だったのに対し、`4740` は `User Account Management` の `Success` 監査で記録されています。あわせて確認するイベント `4776` を含め、主な記録内容を次の表に整理します。

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `4776` | `Security` | `Microsoft-Windows-Security-Auditing` | タスク：`Credential Validation`、パッケージ：`MICROSOFT_AUTHENTICATION_PACKAGE_V1_0`、ログオンアカウント名、発信元ワークステーション | NTLM による資格情報の検証結果。失敗監査が有効なら `Error Code` に `0xC000006A` や `0xC0000234` が出る |
| `4740` | `Security` | `Microsoft-Windows-Security-Auditing` | タスク：`User Account Management`、ロックアウトされたユーザー（`TargetUserName`）、呼び出し元コンピューター名（`Caller Computer Name`） | ロックアウトが成立した時刻と、直前に認証要求を受け取った端末または中継サーバーを特定できる |

PowerShell で直近 24時間の `4740` だけを一覧化したい場合は、次のコマンドも併用できます（`Caller Computer Name` はイベント XML 内で `TargetDomainName` に入っています[[7]](#ch70-ref-7)）。

```powershell
$pdc = (Get-ADDomain).PDCEmulator
Get-WinEvent -ComputerName $pdc -FilterHashtable @{
    LogName   = 'Security'
    Id        = 4740
    StartTime = (Get-Date).AddHours(-24)
} -ErrorAction SilentlyContinue |
    ForEach-Object {
        $xml = [xml]$_.ToXml()
        $d = $xml.Event.EventData.Data
        [PSCustomObject]@{
            TimeCreated    = $_.TimeCreated
            LockedUser     = ($d | Where-Object Name -eq 'TargetUserName').'#text'
            CallerComputer = ($d | Where-Object Name -eq 'TargetDomainName').'#text'
            PdcServer      = $pdc
        }
    } | Format-Table -AutoSize
```

中継サーバー経由の経路まで 1行で追うには、手順 1 で有効化した PDC エミュレーターの `netlogon.log` から、次のように `SamLogon` 行を抽出します。

```powershell
Select-String 'lockout01.*Returns' C:\Windows\debug\netlogon.log | Select-Object -ExpandProperty Line
```

<a id="ch70-screen-verify-57-03-c" name="ch70-screen-verify-57-03-c"></a>

![画面70-5c netlogon.log の lockout01 の行：SamLogon の Returns 0xC000006A と 0xC0000234](../images/captures/VERIFY-67-03-c.png)

**画面70-5c**　netlogon.log の lockout01 の行：SamLogon の Returns 0xC000006A と 0xC0000234

[画面70-5c](#ch70-screen-verify-57-03-c)は、同じ DC の `C:\Windows\debug\netlogon.log` から `lockout01` の `SamLogon` 行を取り出した出力です。5行とも `from CLIENT01 (via SRV01)` と並んでおり、発信元端末と中継サーバーを 1行で突き止められます。最初の3行は `Returns 0xC000006A`（パスワード不一致）で、3行目の時刻が `4740` の発生時刻と一致し、残りの2行は `Returns 0xC0000234`（ロックアウト済み）に変わっています。

| 設定・状態（前後比較） | 起きる動作 | 確認できる結果・イベント |
|---|---|---|
| しきい値未満の誤パスワード（ロックアウト前） | 認証が拒否され、`badPwdCount` が増える | クライアントは `1326`、`netlogon.log` は `0xC000006A` |
| しきい値到達後（ロックアウト後） | ロックアウトが成立し、以降の試行を拒否する | クライアントは `1909`、PDC エミュレーターなどにイベント `4740`、`netlogon.log` は `0xC0000234` |
| Netlogon デバッグログ OFF（既定 `0x0`） | 詳細な中継経路は `netlogon.log` に残らない | `4740` の `Caller Computer Name` と中継先の `4625` から追う |
| Netlogon デバッグログ ON（`0x2080ffff`） | 発信元と中継サーバーを 1行で記録する | `from <端末> (via <中継>) Returns ...` が記録される（調査後は `nltest /dbflag:0x0` で戻す） |

確認を終えたら、Netlogon デバッグログを既定へ戻し、一時 PSO と試験ユーザーを削除してください。

```powershell
# 後片付け（PDC エミュレーター上で実行）：デバッグ ログを既定へ戻し、一時 PSO と試験ユーザーを削除する
nltest /dbflag:0x0
$pdc = (Get-ADDomain).PDCEmulator
Remove-ADFineGrainedPasswordPolicy -Server $pdc -Identity 'LockoutTestPso' -Confirm:$false
Remove-ADUser -Server $pdc -Identity 'lockout01' -Confirm:$false
```

<a id="ch70-observe-per-dc-badpwdcount-lockout" name="ch70-observe-per-dc-badpwdcount-lockout"></a>

### 4.7 複数 DC 間で badPwdCount と lockoutTime を比較する

複数の DC に対して同じアカウントの `badPwdCount`（DC ごとの非複製属性）と `lockoutTime`（複製対象属性）を個別に問い合わせ、どの DC が誤パスワード要求を受け取ったかを比べます（[2.3節](#ch70-lockout-source-c17166a)）。

```powershell
@('dc01.ad.example.com','dc02.ad.example.com') | ForEach-Object { $u=Get-ADUser Administrator -Server $_ -Properties badPwdCount,lockoutTime; [pscustomobject]@{ DC=$_; badPwdCount=$u.badPwdCount; lockoutTime=$u.lockoutTime } } | Format-Table -AutoSize
```

<a id="ch70-screen-verify-57-11" name="ch70-screen-verify-57-11"></a>

![画面70-6 複数 DC における同一アカウントの badPwdCount・lockoutTime 比較](../images/captures/VERIFY-67-11.png)

**画面70-6**　複数 DC における同一アカウントの badPwdCount・lockoutTime 比較

[画面70-6](#ch70-screen-verify-57-11)では、1台目の DC で `badPwdCount : 0`、2台目の DC ではまだ失敗記録が初期化されていない空になっており、`lockoutTime` もロックアウトされていない状態です。テスト用ユーザーに対して誤パスワード認証を発生させる前後で同じコマンドを全 DC へ実行すると、次のように値の動きが分かれます。

| 状態（誤パスワード試行の前後） | 認証を受けた DC | PDC エミュレーター | 認証を受けていない他 DC |
|---|---|---|---|
| 正常サインイン後（試行前） | `badPwdCount` は `0` または未設定、`lockoutTime` は `0`／未設定 | 同左 | 同左 |
| 誤パスワード試行後（しきい値未満） | `badPwdCount` が増加 | パスワード確認転送により `badPwdCount` が増加 | `badPwdCount` は増えない（非複製のため） |
| しきい値到達後（ロックアウト成立） | 緊急複製により `lockoutTime` が更新 | `lockoutTime` にロックアウト時刻が記録 | 複製後に `lockoutTime` がそろう |

通常のディレクトリ複製を一時停止した状態でも、新しいパスワードでの認証は PDC エミュレーターへ転送されて成功し、誤パスワードの試行では認証を受けた DC と PDC エミュレーターの双方で `badPwdCount` が加算されます（実機確認は[第14章 4.6.4節](14-operations-masters.md#ch14-screen-verify-14-23)）。

<a id="ch70-observe-certutil-urlfetch" name="ch70-observe-certutil-urlfetch"></a>

### 4.8 certutil -verify -urlfetch で DC 証明書の失効確認経路を確認する

DC の LDAPS ポート（TCP 636）からサーバー証明書の公開部分を一時フォルダー（`$env:TEMP\dc01.cer`）へ保存し、`certutil -verify -urlfetch` を実行すると、証明書の検証と失効確認（[3.8節](#ch70-certificate-triage)）に必要な証明書チェーンと AIA・CDP・OCSP の各 URL へ実際に到達できるかどうかをまとめて確かめられます。確認後に一時ファイルは削除します。

```powershell
# LDAPS（TCP 636）から DC のサーバー証明書（公開部分）を一時フォルダーへ取得して検証する
$cer = Join-Path $env:TEMP 'dc01.cer'
$tcp = New-Object System.Net.Sockets.TcpClient('dc01.ad.example.com', 636)
$ssl = New-Object System.Net.Security.SslStream($tcp.GetStream(), $false, ({ $true }))
$ssl.AuthenticateAsClient('dc01.ad.example.com')
[System.IO.File]::WriteAllBytes($cer, $ssl.RemoteCertificate.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Cert))
$ssl.Close(); $tcp.Close()

certutil -verify -urlfetch $cer |
    Select-String -Pattern 'Cert Serial Number|CertContext|^  (Issuer|Subject|NotAfter):|dwErrorStatus|Certificate (AIA|CDP|OCSP)|Base CRL CDP|^ +(Verified|OK) |No URLs|\[0\.|ThisUpdate|NextUpdate|revocation check|completed'

Remove-Item $cer -Force
```

<a id="ch70-screen-verify-57-06" name="ch70-screen-verify-57-06"></a>

![画面70-7 certutil -verify -urlfetch による、DC の証明書のチェーンと失効情報の取得の確認](../images/captures/VERIFY-67-06.png)

**画面70-7**　certutil -verify -urlfetch による、DC の証明書のチェーンと失効情報の取得の確認

[画面70-7](#ch70-screen-verify-57-06)では、`CertContext[0][0]` の DC サーバー証明書について `dwErrorStatus=0`（チェーン構築エラーなし）が返り、`Certificate AIA` と `Certificate CDP` の各 LDAP URL ごとに `Verified "Certificate (0)"`、`Verified "Base CRL (0c)"`、`Verified "Delta CRL (0c)"` と取得成功が表示されています。末尾の `Leaf certificate revocation check passed` が失効確認の成功を示します。

| 失効確認経路の状態 | 起きる動作 | `certutil -verify -urlfetch` とログの現れ方 |
|---|---|---|
| 正常（AIA／CDP／OCSP へ到達可・期限内） | 証明書チェーンと失効確認が通り、LDAPS や PKINIT が成立する | `dwErrorStatus=0`、`Verified "Base CRL"`、`Leaf certificate revocation check passed` |
| 異常（CDP 遮断・CRL 期限切れ・URL 不達） | 証明書自体が正しくても失効確認で拒否される | `CERT_TRUST_REVOCATION_STATUS_UNKNOWN` や `CRYPT_E_REVOCATION_OFFLINE` が出力され、CAPI2 Operational ログに取得失敗が残る |

異常側の挙動を確かめる場合は、一時的にテスト端末から HTTP の CDP への通信をファイアウォール規則で遮断して `certutil -verify -urlfetch` を再実行し、確認後に規則を削除して `Verified` へ戻ることを確かめてください。

<a id="ch70-observe-ldaps-cert-san" name="ch70-observe-ldaps-cert-san"></a>

### 4.9 LDAPS（TCP 636）接続で提示される DC 証明書の Subject と SAN を確認する

メンバー端末から DC の TCP 636（LDAPS）へ `SslStream` で TLS ハンドシェイクを送り、DC が実際に提示しているサーバー証明書の `Subject`・`Issuer`・有効期限（`NotAfter`）・拇印（`Thumbprint`）および SAN（OID `2.5.29.17`）を確かめます（[3.8節](#ch70-certificate-triage)）。

```powershell
$tcp = New-Object System.Net.Sockets.TcpClient('dc01.ad.example.com',636)
$ssl = New-Object System.Net.Security.SslStream($tcp.GetStream(),$false,({$true}))
$ssl.AuthenticateAsClient('dc01.ad.example.com')
$cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($ssl.RemoteCertificate)
$cert | Format-List Subject,Issuer,NotAfter,Thumbprint
$cert.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.17' } | ForEach-Object { $_.Format($true) }
$ssl.Close(); $tcp.Close()
```

<a id="ch70-screen-verify-57-08" name="ch70-screen-verify-57-08"></a>

![画面70-8 SslStream による LDAPS 接続で取得した証明書の Subject・Issuer・SAN](../images/captures/VERIFY-67-08.png)

**画面70-8**　SslStream による LDAPS 接続で取得した証明書の Subject・Issuer・SAN

[画面70-8](#ch70-screen-verify-57-08)では、636番ポートが提示した証明書の有効期限（`NotAfter`）と拇印に加えて、SAN（`2.5.29.17`）に複製の相互認証で使われる `DS Object Guid` と DC の FQDN（`DNS Name`）が含まれています。短いホスト名や別名 CNAME、IP アドレスで接続して拒否されるときは、この一覧と接続先文字列を照合します。

| 接続先名と証明書 SAN の関係 | TLS 検証の結果 | 確かめる手順 |
|---|---|---|
| SAN の `DNS Name` に一致（FQDN 接続） | ハンドシェイク成功（`AuthenticateAsClient` が成功する） | 上記コードのコールバックを外し（標準検証を有効にして）FQDN で接続 |
| SAN にない名前（IP アドレス・短いホスト名・未登録 CNAME） | `RemoteCertificateNameMismatch` で接続拒否 | 同じ標準検証で IP アドレスや短縮名を指定するとエラーが再現する |

<a id="ch70-summary" name="ch70-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| PowerShell の `Get-ADUser` だけが失敗するとき、ただちに DC の LDAP（389）停止と判断できないのはなぜか | ActiveDirectory モジュールや ADAC は LDAP ポートではなく ADWS（TCP 9389）を使うため、ADWS の停止や 9389 遮断だけでもコマンドレットは失敗するためです。失敗したアプリと同じ通信経路のツールで下位から確認します。 | [2.1節](#ch70-layered-triage)、[3.2.1節](#ch70-diagnostic-tools-e9cca7f)、[4.3節](#ch70-observe-adws-only-stopped) |
| `NetSetup.LOG` が同じ `0x54b` で終わっていても、原因が2通りに分かれるのはどの段階か | DNS で `_ldap._tcp.dc._msdcs.<domain>` の SRV レコード自体を名前解決できない段階と、SRV は解決できたものの UDP 389（LDAP ping）がファイアウォールなどで届かない段階です。`Resolve-DnsName` と `nltest /dsgetdc` で切り分けます。 | [3.3.1節](#ch70-dc-discovery-join-f440502)、[4.4節](#ch70-observe-ldap-ping-netjoin-reuse) |
| 繰り返すアカウントロックアウトの発信元が中継サーバーに隠れているとき、どの順でさかのぼるか | PDC エミュレーターのイベント `4740`（`Caller Computer Name`）と複数 DC の `badPwdCount` を起点にし、中継サーバーの `4625` と `netlogon.log`（`from ... via ...`）で発信元端末を特定します。 | [2.3節](#ch70-lockout-source-c17166a)、[3.5.1節](#ch70-lockout-source-3544178)、[4.6節](#ch70-observe-lockout-source)、[4.7節](#ch70-observe-per-dc-badpwdcount-lockout) |
| `repadmin /replsummary` がエラー 0件でも GPO の内容が食い違うことや、セキュリティフィルター変更後にユーザー GPO が外れるのはなぜか | `repadmin` は AD 複製（GPC）だけを検査し SYSVOL（GPT）は別経路の DFSR で同期されるためです。また MS16-072 以降はユーザー GPO もコンピューターアカウントが読み取るため、委任タブに `Domain Computers` などの `Read` 権限が必要です。 | [3.6.2節](#ch70-replication-sysvol-e907417)、[3.7節](#ch70-group-policy-triage) |
| Netlogon デバッグログや NTDS 診断ログ・CAPI2 ログを有効化したあと、調査完了時に何を忘れないようにするか | ログ量とディスク負荷が増え続けるのを防ぐため、有効化コマンドと組で控えておいた復旧コマンド（`nltest /dbflag:0x0` やレジストリ値の `0` 戻し、`wevtutil` の `/e:false`）で必ず既定へ戻します。 | [3.2.2節](#ch70-diagnostic-tools-0804eec)、[4.6節](#ch70-observe-lockout-source) |

<a id="ch70-related" name="ch70-related"></a>

**関係する章**

下位基盤の診断は、DNS と DC Locator が[第5章](05-dns-ad.md#ch05-overview)（[4.7節](05-dns-ad.md#ch05-diagnosis)）、RPC が[第8章](08-rpc.md#ch08-overview)（[4.7節](08-rpc.md#ch08-diagnosis)）、複製が[第11章](11-replication-model.md#ch11-overview)（[4.17節](11-replication-model.md#ch11-ho-diagnosis)）、SYSVOL が[第13章](13-sysvol-dfsr.md#ch13-overview)（[4.9節](13-sysvol-dfsr.md#ch13-diagnosis)）、GC が[第15章](15-global-catalog.md#ch15-overview)（[4.8節](15-global-catalog.md#ch15-diagnosis)）です。上位機能の診断は、Kerberos が[第31章](31-kerberos.md#ch31-overview)（[4.14節](31-kerberos.md#ch31-kerberos-diagnosis)）、対話型ログオンが[第33章](33-interactive-logon.md#ch33-overview)（[4.6節](33-interactive-logon.md#ch33-logon-diagnosis)）、グループポリシーが[第42章](42-core-group-policy.md#ch42-overview)（[4.10節](42-core-group-policy.md#ch42-gp-diagnosis)）と[第45章](45-rsop.md#ch45-overview)（[4.7節](45-rsop.md#ch45-result-mismatches)）、強い証明書マッピングが[第58章](58-certificate-account-mapping.md#ch58-overview)（[4.7節](58-certificate-account-mapping.md#ch58-mapping-diagnostics)）にまとまっています。性能面の切り分けは[第69章](69-performance-resource-consumption.md#ch69-overview)（[3.3節](69-performance-resource-consumption.md#ch69-ad-diagnostics-report)）、AD の運用イベントログ辞書は[第71章](71-ad-operational-event-logs.md#ch71-overview)（[3.1節](71-ad-operational-event-logs.md#ch71-event-dictionary)）を参照してください。

次の[第71章](71-ad-operational-event-logs.md#ch71-overview)は、`Directory Service`・`DFS Replication`・`DNS Server`・`System` などの運用イベントログの仕組みと読み方を扱います。

<a id="ch70-references" name="ch70-references"></a>

## 参考資料

- [1] <a id="ch70-ref-1" name="ch70-ref-1"></a>Microsoft Learn、Dcdiag command-line tool reference and Active Directory diagnostics。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/cc731968(v=ws.11)
- [2] <a id="ch70-ref-2" name="ch70-ref-2"></a>Microsoft Learn、Diagnose AD replication failures。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/diagnose-replication-failures
- [3] <a id="ch70-ref-3" name="ch70-ref-3"></a>Microsoft Learn、Locating Active Directory Domain Controllers in Windows and Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/dc-locator
- [4] <a id="ch70-ref-4" name="ch70-ref-4"></a>Microsoft Learn、Enable debug logging for Netlogon service（`nltest /dbflag:2080ffff` and account lockout tracking）。https://learn.microsoft.com/en-us/troubleshoot/windows-client/windows-security/enable-debug-logging-netlogon-service
- [5] <a id="ch70-ref-5" name="ch70-ref-5"></a>Microsoft Learn、Applying Group Policy troubleshooting guidance。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/applying-group-policy-troubleshooting-guidance
- [6] <a id="ch70-ref-6" name="ch70-ref-6"></a>Microsoft Learn、4625(F): An account failed to log on（Status and Sub Status failure codes）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4625
- [7] <a id="ch70-ref-7" name="ch70-ref-7"></a>Microsoft Learn、4740(S): A user account was locked out。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4740
- [8] <a id="ch70-ref-8" name="ch70-ref-8"></a>Microsoft Learn、Troubleshoot missing SYSVOL and Netlogon shares for Distributed File System (DFS) Replication。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/troubleshoot-missing-sysvol-and-netlogon-shares
- [9] <a id="ch70-ref-9" name="ch70-ref-9"></a>Microsoft Learn、Can't apply user Group Policy settings if computer objects don't have GPO Read permissions（MS16-072）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/cannot-apply-user-gpo-when-computer-objects-dont-have-read-permissions
- [10] <a id="ch70-ref-10" name="ch70-ref-10"></a>Microsoft Support、KB4520412: 2020, 2023, and 2024 LDAP channel binding and LDAP signing requirements for Windows（Events 2889, 3039, 3040）。https://support.microsoft.com/en-us/topic/2020-2023-and-2024-ldap-channel-binding-and-ldap-signing-requirements-for-windows-kb4520412-ef185fb8-00f7-167d-744c-f299a66fc00a
- [11] <a id="ch70-ref-11" name="ch70-ref-11"></a>Microsoft Support、KB5014754: Certificate-based authentication changes on Windows domain controllers（KDC Events 39 and 41）。https://support.microsoft.com/en-us/topic/kb5014754-certificate-based-authentication-changes-on-windows-domain-controllers-ad2c23b0-15d8-4340-a468-4d4f3b188f16
- [12] <a id="ch70-ref-12" name="ch70-ref-12"></a>Troubleshooting AD Replication error 8240: "no such object on the server"（Event ID 1126）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/active-directory-replication-error-8240
- [13] <a id="ch70-ref-13" name="ch70-ref-13"></a>Active Directory has a newer password value than the client device。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/active-directory-has-newer-password-value-than-client-device
- [14] <a id="ch70-ref-14" name="ch70-ref-14"></a>A TGS request for the krbtgt account fails with KDC_ERR_POLICY and an extended status of STATUS_AUTHENTICATION_FIREWALL_FAILED (0xC0000413)。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/tgs-request-for-krbtgt-account-fails
- [15] <a id="ch70-ref-15" name="ch70-ref-15"></a>Test-ComputerSecureChannel。https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/test-computersecurechannel?view=powershell-5.1
- [16] <a id="ch70-ref-16" name="ch70-ref-16"></a>Troubleshoot account lockout problems with a Microsoft Entra Domain Services managed domain。https://learn.microsoft.com/en-us/entra/identity/domain-services/troubleshoot-account-lockout
- [17] <a id="ch70-ref-17" name="ch70-ref-17"></a>Troubleshoot common Active Directory replication errors。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/common-active-directory-replication-errors
- [18] <a id="ch70-ref-18" name="ch70-ref-18"></a>Active Directory replication error 8453: Replication access was denied。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/replication-error-8453
- [19] <a id="ch70-ref-19" name="ch70-ref-19"></a>Active Directory Replication Error 8606: Insufficient attributes were given to create an object。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/replication-error-8606
- [20] <a id="ch70-ref-20" name="ch70-ref-20"></a>A Windows Server domain controller logs Directory Services event 2095 when it encounters a USN rollback。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/detect-and-recover-from-usn-rollback
- [21] <a id="ch70-ref-21" name="ch70-ref-21"></a>Event ID 5719 when the Netlogon service restarts。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/event-id-5719-when-netlogon-service-restarts
- [22] <a id="ch70-ref-22" name="ch70-ref-22"></a>Microsoft Learn、What's New in Active Directory Domain Services (AD DS) in Windows Server 2008 R2: Active Directory Web Services。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-r2-and-2008/dd391908(v=ws.10)
- [23] <a id="ch70-ref-23" name="ch70-ref-23"></a>Microsoft Learn、Enable SAM Client Event Logging in Windows（`Microsoft-Windows-SAMLIB/Debug`）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/enable-sam-client-logging-diagnostics
- [24] <a id="ch70-ref-24" name="ch70-ref-24"></a>Microsoft Learn、How to turn on debug logging of the LDAP client (Wldap32.dll)（ETW provider `{099614a5-5dd7-4788-8bc9-e29f43db28fc}`）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/turn-on-debug-logging-ldap-client
- [25] <a id="ch70-ref-25" name="ch70-ref-25"></a>Microsoft Learn、Active Directory replication Event ID 2087 (DNS lookup failure caused replication to fail) / Event ID 2088 - DNS lookup failure occurred with replication success。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/active-directory-replication-event-id-2087 、https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/component-updates/event-id-2088--dns-lookup-failure-occurred-with-replication-success
- [26] <a id="ch70-ref-26" name="ch70-ref-26"></a>Microsoft Learn、Troubleshooting AD Replication error 8461 and 8477（Replication request queued / preempted）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/adrepl-troubleshoot-replication-error-8461
- [27] <a id="ch70-ref-27" name="ch70-ref-27"></a>Microsoft Learn、Domain Join Log Analysis（NetSetup.LOG）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/domain-join-log-analysis
- [28] <a id="ch70-ref-28" name="ch70-ref-28"></a>Microsoft Learn、Domain Join Error Code 0x54b。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/error-code-0x54b

[前の章：第69章](69-performance-resource-consumption.md)｜[目次](../README.md#章一覧)｜[次の章：第71章](71-ad-operational-event-logs.md)
