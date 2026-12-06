# How the Active Directory works 2026

本書は、Microsoft が TechNet で公開していた Windows Server 2003 の技術解説のうち、「How Domains and Forests Work」「How the Active Directory Replication Model Works」のように「How 〜 Works」と題した記事群から着想を得て、現行の Windows Server 2025 を対象に書き起こしたものです。

Active Directory は、多くの組織で認証とアクセス制御の中心を担っています。その Active Directory が、さまざまなセキュリティインシデントをきっかけに、改めて注目されています。このタイミングで、Active Directory がどのように動くのかを改めてまとめ、公開しておきたいと考えました。

1台のドメインコントローラー（DC）で変更した情報は、どの DC へ伝わり、検索や認証ではどう使われるのでしょうか。アカウントが認証されてもリソースへアクセスできないのは、どの判断が残っているためなのでしょうか。本書はこうした動作を、構成要素と処理の順序から読み解く Active Directory の技術解説書です。

主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。序章に続く全76章を11の部に分け、構造・通信・複製・設計・認証・グループポリシー・証明書・防御と回復・平時の運用と診断・外部連携と移行まで、前の章が次の章の前提になる順に解説しています。実測の記録は、付録A・付録Bにまとめています。

本文は公開仕様と公式資料を基にした独自の解説であり、Microsoft 公式文書の翻訳・転載ではありません。本文の動作と成立条件には、各章の参考資料の番号で出典を示しています。

本文には、まだ確かめきれていない箇所や、最新の OS の動作に追いついていない箇所が残っているかもしれません。誤りや古くなった記述に気づいたときは、GitHub の Issue でお知らせいただけるとありがたいです。

| 資料 | 内容 |
|---|---|
| [Active Directory 用語リファレンス](GLOSSARY.md) | 用語の索引。各章の本文で対象の用語が最初に出る箇所からも引けます |
| [技術図の一覧](diagrams/README.md) | 全図の番号と題の一覧 |

## 読み方

本書の部は、次の5つのまとまりに分かれます。

- **基盤（第I〜IV部）**：データの構造、DNS・時刻・RPC などの通信の基盤、複製、DC の役割と検索。
- **設計と導入（第V部）**：設計の判断、機能レベル、DC の昇格、ドメイン参加、仮想化した DC、回復、信頼関係。
- **認証と設定の配布（第VI〜VIII部）**：認証とアクセス制御、グループポリシー、証明書と公開鍵による認証。
- **防御と運用（第IX〜X部）**：特権の保護、攻撃の検知、ハーデニング、侵害からの回復、監査ログ、平時の運用、性能、障害の診断。
- **連携と移行（第XI部）**：Windows 以外の環境との連携、Microsoft Entra ID とのハイブリッド連携、移行、フォレストの再編。

![本書の案内図：3つの経路と11の部](images/00-what-is-active-directory-03.png)

**本書の案内図**　3つの経路と11の部

DC を中心に、利用者の要求（第II部、第VI部）、設定の配布（第VII部）、DC 間の複製（第III部）の3つの経路が同時に動きます。案内図の説明は、序章の[図0-3](articles/00-what-is-active-directory.md#figure-00-what-is-active-directory-03)にあります。

仕組みを解説する章は、次の部で構成しています。導入・構築・回復・移行を段階を追って進める5つの章（第64〜66章、第74章、第76章）は、段階ごとの進め方を中心にしたプレイブックの形です。

| 部 | 書いてあること |
|---|---|
| 1. 概要 | その仕組みが何か、満たす要件と解決する課題、全体像 |
| 2. 基本 | 課題に答える仕組み、用語、標準の動作、日常の監視で見る状態 |
| 3. 詳細 | 内部の構造と仕様、例外、既定値と上限、バージョンによる違い |
| 4. 実機で確かめる | 操作や設定を変えたときの結果を示す実機の画面とコマンド。最後に障害の調べ方 |
| まとめ | 振り返りの問いと答え、関係する章 |

目的ごとに、最初に読む章は次のとおりです。

| 目的 | 最初に読む章 | 続けて読む章 |
|---|---|---|
| 仕組みを基礎から理解する | [序章](articles/00-what-is-active-directory.md)、[第1章](articles/01-domains-forests.md)（ドメインとフォレスト）、[第10章](articles/10-replication-overview.md)（複製の全体像） | 第I〜IV部を順に、続けて第VI部 |
| 新しく設計する | [第22章](articles/22-ad-design-decisions.md)（設計の判断） | 第9章、第12章、第23章、第24章 |
| 認証と権限を理解する | [第31章](articles/31-kerberos.md)（Kerberos）、[第37章](articles/37-access-tokens.md)（アクセストークン） | 第30〜41章、第57〜59章 |
| グループポリシーを設計・運用する | [第42章](articles/42-core-group-policy.md)（グループポリシーの基盤） | 第43〜56章 |
| セキュリティを強化する | [第60章](articles/60-privileged-access.md)（特権アクセスの保護）、[第63章](articles/63-ad-hardening.md)（ハーデニング） | 第61〜65章、第67章 |
| 運用と障害の調査 | [第68章](articles/68-routine-operations.md)（平時の運用）、[第70章](articles/70-troubleshooting-diagnostics.md)（症状からたどる診断） | 第69章、第71章 |
| 移行や回復を計画する | [第74章](articles/74-windows-server-2025-migration.md)（Windows Server 2025 への移行）、[第66章](articles/66-post-compromise-forest-recovery.md)（侵害からの回復） | 第27章、第73章、第75章、第76章 |

## 対象と前提

- 対象は Windows Server の AD DS とその関連技術です。AD LDS は第21章、Microsoft Entra ID との連携は第73章で扱います。
- OS の版、機能レベル、更新プログラム、ポリシーは、それぞれ別の条件です。新しい OS を入れただけでは、既定の動作やポリシーは変わりません。
- 本文とコマンド例の名前（`ad.example.com`、`dc01`、`client01` など）は説明用の例で、実際の組織や環境を示すものではありません。

## 本書の画面について

- 画面（「画面N-M」）は、検証用の環境で 2026年11月〜12月に取得しました。画面に写る検証環境の名前（`ad.murasamelabo.net` など）は、本文の例の名前に読み替えてください。
- UI とコマンドの出力は、ほとんどが英語版です。メニューや列の名前は、画面どおり英語で示します。
- 秘密の値は塗りつぶし、SID と GUID の多くは一部を伏せています。日時、USN、IP アドレスなどは環境ごとに変わるので、値そのものではなく表示の形と値どうしの関係を見てください。

## 実機で試すときの注意

- 各章の第4部のコマンドは、本番ではなく検証環境で実行してください。状態を変える操作と、その影響・戻し方は、各章の第4部の最初の節に表で示しています。
- 試験用のオブジェクトは、各章で示す試験用の OU（`OU=Tests` の下）に作り、確認が終わったら OU ごと削除してください。
- 32KB ページ、機能レベル、DFSR への移行、CA の構成、フォレストの回復には、元に戻せない操作が含まれます。本番に適用する前に、本文の条件と注意書きを確かめてください。
- チケットの詳細、keytab、パケットの取得ファイルなどには、鍵やパスワードが含まれることがあります。確認が終わったら消し、共有の場所へ貼り付けないでください。

## 章一覧


### 序章

| 章 | タイトル | 概要 |
|---:|---|---|
| 序章 | [Active Directory とは](articles/00-what-is-active-directory.md) | ディレクトリサービスの役割、Windows NT 4.0 から Windows Server 2025 までの歩み、AD の名を持つ製品群と Microsoft Entra ID の違い、管理画面と全体像 |

### 第I部 AD の構造とデータ

ドメインとフォレストの論理構造から、スキーマ、データストア（ntds.dit）、Windows Server 2025 で加わった 32KB データベースページまで、AD のデータがどのように定義され、どこに保存されるかをたどります。

| 章 | タイトル | 概要 |
|---:|---|---|
| 1 | [ドメインとフォレストの仕組み](articles/01-domains-forests.md) | フォレスト・ドメイン・OU の3層の論理構造と、物理的な配置を表すサイトとの分離。境界ごとに決まる複製・管理・安全性の範囲 |
| 2 | [Active Directory スキーマの仕組み](articles/02-schema.md) | クラスと属性の定義、スキーマ名前付けコンテキストと DC のスキーマキャッシュ、スキーマの拡張と変更の制約 |
| 3 | [Active Directory データストアの仕組み](articles/03-data-store.md) | ESE と ntds.dit によるデータの保存、DSA の役割、ログとチェックポイント、データベースの保守と復元 |
| 4 | [Active Directory 32KB データベースページの仕組み](articles/04-database-32k-pages.md) | Windows Server 2025 で加わった 32KB ページ形式の条件と有効化の手順、有効化が取り消せないことの影響 |

### 第II部 名前解決・時刻・RPC・通信の基盤

DC を見つけるための DNS の使われ方（DC Locator）、DNS サーバー自体の動作、Kerberos や複製の前提になる Windows Time サービス、AD DS の通信を支える RPC に加え、通信相手ごとの必須ポート・RPC 動的ポート制限・境界ファイアウォール設計を扱います。以降の複製・認証・グループポリシーの前提になる基盤です。

| 章 | タイトル | 概要 |
|---:|---|---|
| 5 | [DNS による Active Directory サポートの仕組み](articles/05-dns-ad.md) | DC Locator が SRV レコードと LDAP ping でサイトに合う DC を見つける流れと、DC が登録する DNS レコード |
| 6 | [DNS の仕組み](articles/06-dns.md) | 名前空間とゾーンの委任、再帰と反復の問い合わせ、キャッシュと TTL、AD 統合ゾーンと動的更新 |
| 7 | [Windows Time サービスの仕組み](articles/07-windows-time.md) | ドメイン階層（NT5DS）による時刻同期の経路、PDC エミュレーターの役割、許容される時刻のずれと監視 |
| 8 | [RPC の仕組み](articles/08-rpc.md) | MS-RPC の呼び出しの流れ、エンドポイントマッパーと動的ポート、認証と保護のレベル |
| 9 | [Active Directory のネットワークとファイアウォール設計の仕組み](articles/09-network-firewall-architecture.md) | DC・クライアント・信頼先など通信相手ごとに必要なポート、RPC 動的ポートの制限、境界への配置と NAT・負荷分散の制約 |

### 第III部 複製

複製の全体像から、変更を追跡する複製モデルと経路を決める複製トポロジーへ進み、ディレクトリ複製とは別系統の SYSVOL（DFSR）複製までを一続きにたどります。

| 章 | タイトル | 概要 |
|---:|---|---|
| 10 | [Active Directory 複製の全体像](articles/10-replication-overview.md) | マルチマスター複製で変更が全 DC へ収束するまでの流れと、複製の単位、経路、監視の全体像 |
| 11 | [Active Directory 複製モデルの仕組み](articles/11-replication-model.md) | USN・高水位標・最新性ベクター・属性メタデータによる変更の追跡、競合の解決、削除と tombstone の扱い |
| 12 | [Active Directory 複製トポロジーの仕組み](articles/12-replication-topology.md) | サイトとサイトリンク、KCC と ISTG による接続の自動生成、ブリッジヘッドサーバー、サイト内とサイト間の複製 |
| 13 | [旧 FRS と現行 SYSVOL DFSR 複製の仕組み](articles/13-sysvol-dfsr.md) | SYSVOL の構成と、構成を AD DS で・ファイルを DFSR で届ける複製、変更の検出と差分の転送、初期同期と権限のある同期・ない同期 |

### 第IV部 DC の役割・検索・管理基盤・サービス公開

複製の上に成り立つ DC の役割として、操作マスター（FSMO）、グローバルカタログ（GC）、読み取り専用ドメインコントローラー（RODC）を整理し、続いて LDAP 検索とその保護、Active Directory Web Services（ADWS）と PowerShell などの管理インターフェイス、サービス公開とサービスプリンシパル名（SPN）、AD LDS を取り上げます。

| 章 | タイトル | 概要 |
|---:|---|---|
| 14 | [操作マスターの仕組み](articles/14-operations-masters.md) | 5つの操作マスターの役割と置き場所、役割の転送と強制取得、停止したときに影響が出る処理 |
| 15 | [グローバルカタログの仕組み](articles/15-global-catalog.md) | グローバルカタログの部分属性セット、フォレストを横断する検索、ユニバーサルグループの展開とキャッシュ |
| 16 | [読み取り専用ドメインコントローラーの仕組み](articles/16-read-only-domain-controllers.md) | 単方向の複製とフィルター属性セット、パスワード複製ポリシー、RODC 専用の krbtgt と盗まれたときの影響範囲 |
| 17 | [Active Directory 検索の仕組み](articles/17-directory-search.md) | LDAP の検索範囲とフィルター、インデックスの使われ方、クエリポリシーと件数の上限、ページングと差分同期の制御 |
| 18 | [LDAP 署名・暗号化・チャネルバインディングの仕組み](articles/18-ldap-security.md) | LDAP 署名、暗号化、TLS、チャネルバインディングがそれぞれ守るもの、接続方式ごとの違いと既定値が成り立つ条件 |
| 19 | [Active Directory 管理インターフェイスと Active Directory Web Services の仕組み](articles/19-management-interfaces-adws.md) | PowerShell と ADAC が使う ADWS（TCP 9389）の内部の通信、LDAP・RPC・ADSI など管理 API の使い分け、検索の上限 |
| 20 | [サービス公開と SPN の仕組み](articles/20-service-publication-spn.md) | サービス接続ポイント（SCP）による公開と、Kerberos のチケットの宛先を決める SPN の登録、重複したときの影響 |
| 21 | [Active Directory Lightweight Directory Services の仕組み](articles/21-ad-lds.md) | ドメインを持たずにアプリケーション専用の LDAP ディレクトリとして動く AD LDS のインスタンス、構成セット、複製 |

### 第V部 設計・導入・回復と信頼関係

フォレスト・ドメイン・DNS 名・サイト・OU・グループ・サービスアカウント・委任の設計判断から始め、機能レベルと DC 昇格、メンバー機のドメイン参加と Netlogon セキュアチャネル、仮想化 DC の保護、AD Recycle Bin と回復、ドメイン名変更、信頼関係までを順にたどります。

| 章 | タイトル | 概要 |
|---:|---|---|
| 22 | [Active Directory 設計の判断](articles/22-ad-design-decisions.md) | フォレストとドメインの境界、DNS 名、サイトと DC の配置、OU・グループ・サービスアカウント・委任の設計の判断 |
| 23 | [Active Directory 機能レベルの仕組み](articles/23-functional-levels.md) | ドメインとフォレストの機能レベルが有効にする機能、引き上げの条件と順序、引き下げの制限 |
| 24 | [AD DS のインストールと DC 昇格の仕組み](articles/24-installation-promotion.md) | 役割の導入と DC への昇格の段階、形態ごとの前提の検査、IFM による昇格、降格とメタデータの削除 |
| 25 | [ドメイン参加と Netlogon セキュアチャネルの仕組み](articles/25-domain-join-secure-channel.md) | コンピューターアカウントの作成と再利用の保護、オフライン参加、機械パスワードの更新とセキュアチャネルの保護 |
| 26 | [仮想化ドメインコントローラーと復元保護の仕組み](articles/26-virtualized-domain-controllers.md) | VM-Generation ID による巻き戻しの検出と保護、仮想 DC の複製（クローン）、バックアップと復元の役割 |
| 27 | [AD Recycle Bin とフォレスト回復の仕組み](articles/27-recovery-recycle-bin.md) | 削除したオブジェクトの復元（Recycle Bin）、System State の復元と権威のある復元、フォレスト全体の回復の考え方 |
| 28 | [ドメイン名変更の仕組みと適用限界](articles/28-domain-rename.md) | ドメイン名の変更が識別名・DNS・SPN・証明書に及ぼす影響、変更の手順と適用できない環境 |
| 29 | [ドメインとフォレストの信頼関係の仕組み](articles/29-trusts.md) | 信頼の方向と推移性、信頼の種類、信頼を越えた認証の流れ、SID フィルタリングと選択的認証 |

### 第VI部 認証とアクセス制御

パスワードと由来の秘密、Kerberos 認証、NT LAN Manager（NTLM）認証と対話型ログオンを順にたどります。さらにグループ管理サービスアカウント（gMSA）・委任管理サービスアカウント（dMSA）を含むセキュリティプリンシパルと SID、アクセストークン、セキュリティ記述子とアクセス制御リスト（ACL）、実効アクセス、クレーム・複合認証・動的アクセス制御（DAC）、管理権限の委任まで、認証結果が認可判断へ変わる過程を追います。

| 章 | タイトル | 概要 |
|---:|---|---|
| 30 | [パスワードとパスワード由来の秘密の仕組み](articles/30-passwords-secrets.md) | パスワードから作る NT ハッシュと Kerberos の鍵の保存、パスワードの変更とポリシー、漏れたときに使われる秘密 |
| 31 | [Kerberos 認証プロトコルの仕組み](articles/31-kerberos.md) | KDC が発行する TGT とサービスチケット、事前認証、PAC、暗号化の種類、委任の方式 |
| 32 | [NTLM 認証の仕組み](articles/32-ntlm-authentication.md) | NTLM のチャレンジ応答と DC へのパススルー、Kerberos と比べた弱点、監査と利用を減らす手順 |
| 33 | [対話型ログオンの仕組み](articles/33-interactive-logon.md) | 資格情報プロバイダー、Winlogon、LSA と認証パッケージの分担、キャッシュ ログオンとログオンの種類 |
| 34 | [セキュリティプリンシパルの仕組み](articles/34-security-principals.md) | ユーザー、グループ、コンピューターなどのセキュリティプリンシパル、ドメインとローカル（SAM）のアカウント、既定のグループ |
| 35 | [gMSA と dMSA の仕組み](articles/35-managed-service-accounts.md) | パスワードを自動で更新する sMSA・gMSA・dMSA の仕組み、パスワードを取得できるホストの制御、移行の方式 |
| 36 | [セキュリティ識別子 SID の仕組み](articles/36-security-identifiers.md) | SID の構造と発行・RID の割り当て、特殊な主体を表す SID、SIDHistory、SID の解決 |
| 37 | [Windows アクセストークンの仕組み](articles/37-access-tokens.md) | ログオン時に SID と特権を集めて作るアクセストークン、制限付きトークンと UAC、トークンの大きさの上限 |
| 38 | [セキュリティ記述子と ACL の仕組み](articles/38-security-descriptors-acls.md) | 所有者・DACL・SACL から成るセキュリティ記述子、ACE の種類と並び、継承と保護 |
| 39 | [アクセス許可と実効アクセスの仕組み](articles/39-permissions.md) | ファイル・共有・AD オブジェクトなどのアクセス許可と、ローカルポリシーの特権・ログオン権、実効アクセスの判定 |
| 40 | [クレーム・複合認証・動的アクセス制御の仕組み](articles/40-claims-compound-auth-dac.md) | KDC が PAC へ入れるクレーム、Kerberos Armoring と複合 ID、条件付き ACE と中央アクセスポリシー、認証サイロ |
| 41 | [Active Directory 管理権限委任の仕組み](articles/41-administrative-delegation.md) | OU の ACL へ ACE を記録する管理権限の委任、委任の設計と確認、AdminSDHolder による保護 |

### 第VII部 グループポリシーと各拡張機能

グループポリシーコンテナー（GPC）とグループポリシーテンプレート（GPT）から成る基盤、GPMC、GPO 編集、ポリシーの結果セット（RSoP）、管理用テンプレート（ADMX）を押さえます。続いてセキュリティ設定、スクリプト、ソフトウェア配布、アプリケーション制御、フォルダーリダイレクト、IPsec、無線・ブラウザーポリシー、ネットワーク展開、Group Policy Preferences（GPP）と MDM 併用までを一貫して扱います。

| 章 | タイトル | 概要 |
|---:|---|---|
| 42 | [グループポリシー基盤の仕組み](articles/42-core-group-policy.md) | GPC と GPT から成る GPO、端末が取りに行くプル型の適用、処理の順序と継承、ループバック、フィルター |
| 43 | [Group Policy Management Console の仕組み](articles/43-gpmc.md) | GPMC での GPO 本体・リンク・権限の管理、バックアップと Restore・Import・Copy、移行テーブル |
| 44 | [グループポリシー編集の仕組み](articles/44-gpo-editor.md) | 編集拡張とクライアント側拡張（CSE）の分担、GPO のバージョン番号、編集の結果が GPC と GPT に保存される流れ |
| 45 | [ポリシー結果セット RSoP の仕組み](articles/45-rsop.md) | 端末での実際の適用結果（Logging）と、DC での仮定の試算（Planning）、gpresult での確かめ方 |
| 46 | [管理用テンプレートの仕組み](articles/46-administrative-templates.md) | ADMX と ADML による編集画面、Central Store、Registry.pol と Policies キーへの書き込み |
| 47 | [セキュリティ設定拡張の仕組み](articles/47-security-settings.md) | アカウントポリシー、特権、サービス、ファイルとレジストリのアクセス許可を構成するセキュリティ設定と、セキュリティエンジンによる適用 |
| 48 | [グループポリシースクリプトの仕組み](articles/48-scripts.md) | 起動・シャットダウン・ログオン・ログオフのスクリプトの登録と実行の条件、実行の順序と待ち時間 |
| 49 | [グループポリシーによるソフトウェア配布の仕組み](articles/49-software-installation.md) | GPO による MSI パッケージの割り当てと公開、配布元の共有、導入の時期と削除 |
| 50 | [ソフトウェア制限と現行アプリケーション制御の仕組み](articles/50-application-control.md) | 旧ソフトウェア制限ポリシーと、App Control for Business・AppLocker による現行のアプリケーション制御 |
| 51 | [フォルダーリダイレクトの仕組み](articles/51-folder-redirection.md) | 既知フォルダーの保存先の切り替え、ログオン時の処理、共有と NTFS の ACL、Offline Files との関係 |
| 52 | [IPsec ポリシーと接続セキュリティ規則の仕組み](articles/52-ipsec-policy.md) | WFAS の接続セキュリティ規則による IPsec の構成、認証の方式、複数の GPO にある規則の統合 |
| 53 | [無線ネットワークポリシーの仕組み](articles/53-wireless-policy.md) | GPO で配る WLAN プロファイルと、AP と RADIUS サーバー（NPS）による 802.1X の認証の分担 |
| 54 | [旧 IE Maintenance と現行ブラウザーポリシーの仕組み](articles/54-browser-policy.md) | 旧 IE Maintenance が使えなくなった理由と、ADMX による Microsoft Edge のポリシーの配布 |
| 55 | [旧 RIS と現行ネットワーク展開の仕組み](articles/55-network-deployment.md) | 旧 RIS から現行の展開への移り変わりと、Preboot Execution Environment（PXE）起動、WinPE でのイメージの適用、導入後の設定の工程 |
| 56 | [Group Policy Preferences と MDM 併用の仕組み](articles/56-group-policy-preferences.md) | GPP の21種類の拡張とアイテムレベルのターゲット設定、適用対象から外れたときの残り方、MDM との併用 |

### 第VIII部 証明書サービスと公開鍵認証

Active Directory Certificate Services（AD CS）の構成と動作、証明書と AD アカウントの強いマッピングを説明し、Public Key Cryptography for Initial Authentication（PKINIT）・スマートカード・Windows Hello for Business・FIDO2 によるパスワードレス認証と公開鍵資格情報の仕組みまでを一貫して読み解きます。

| 章 | タイトル | 概要 |
|---:|---|---|
| 57 | [Active Directory Certificate Services の仕組み](articles/57-certificate-services.md) | AD CS の構成、証明書テンプレート、自動登録、失効の確認、AD を使った信頼の配布 |
| 58 | [証明書と AD アカウントの強いマッピングの仕組み](articles/58-certificate-account-mapping.md) | 証明書の信頼、AD アカウントへの対応付け（強いマッピング）、リソースの認可という別々の判断と、強制モードへの移行 |
| 59 | [パスワードレス認証と公開鍵資格情報の仕組み](articles/59-passwordless-public-key-auth.md) | PKINIT、スマートカード、Windows Hello for Business、FIDO2 の鍵の検証と認証の流れの比較 |

### 第IX部 特権アクセス保護・攻撃検知・ハーデニング・Tier モデル・PAW・回復と監査

特権アクセスを守るコンポーネント（PAW、Just-In-Time（JIT）管理、Just Enough Administration（JEA）、Protected Users）と、ローカル管理者のパスワードを端末ごとに分ける Windows Local Administrator Password Solution（LAPS）、AD への攻撃経路と検知を押さえたうえで、AD 全体のハーデニングとセキュリティベースライン、AD Tier モデルの設計と導入、PAW の段階的構築例、侵害からの攻撃者追い出しとフォレスト回復、セキュリティ監査ログの設計と追跡へと進みます。

| 章 | タイトル | 概要 |
|---:|---|---|
| 60 | [特権アクセスの保護の仕組み](articles/60-privileged-access.md) | 特権の範囲の考え方と、PAW・JIT・JEA・Protected Users で、管理を始める端末、権限を持つ時間と操作、認証の材料を限る設計 |
| 61 | [Windows LAPS の仕組み](articles/61-windows-laps.md) | ローカル管理者と DSRM のパスワードをデバイスごとに生成・更新して AD または Entra ID に保存し、読取と復号の権限を分けて、1台の侵害からの横展開を防ぐ仕組み |
| 62 | [Active Directory への攻撃経路と検知](articles/62-security-attacks-defense-tier-model.md) | 業務端末の侵害から制御面へ至る攻撃の経路と、各段階で防げる設定と検知できる記録、評価の道具 |
| 63 | [Active Directory のハーデニング](articles/63-ad-hardening.md) | 特権・ディレクトリ構成・認証プロトコル・DC 保護・制御面と信頼・継続評価の6層の強化と、セキュリティベースラインの段階的導入 |
| 64 | [Active Directory Tier モデルの設計と導入](articles/64-tier-model.md) | Tier 0・Tier 1・Tier 2 の分類とログオン制限、ActiveDirectoryTierModel を含む段階導入と侵害時の短縮手順、導入後の不変条件と運用手順 |
| 65 | [PAW の構築例](articles/65-paw-build-example.md) | GPO で構成する PAW（オンプレミス AD 用）、Intune で構成する PAW（クラウド特権用）、Intune で構成する PAW から Azure Bastion 経由でオンプレミス AD を管理する構成の構築と確認手順 |
| 66 | [AD 侵害からの回復：攻撃者の追い出しとフォレスト回復](articles/66-post-compromise-forest-recovery.md) | 制御面侵害時の追い出しと作り直しの判断、秘匿準備・切断・DC 入れ替え・永続化10領域除去・krbtgt 2回リセットと鍵更新・Tier 0 導入の一斉実行、隔離フォレスト回復と再構築 |
| 67 | [Active Directory セキュリティ監査ログの仕組み](articles/67-security-audit-logs.md) | 高度な監査ポリシーと SACL の条件、認証・ログオン・変更のイベントの意味、複数のログを突き合わせる読み方 |

### 第X部 平時の運用・パフォーマンスと障害診断

日次・週次・月次・四半期／年次の定常点検と段階的強制の追跡を扱う平時の運用から始め、lsass.exe 内部の ATQ スレッド・ESE キャッシュとベースライン計測、症状から原因領域を切り分ける横断診断、AD 運用イベントログの読み方を体系化します。

| 章 | タイトル | 概要 |
|---:|---|---|
| 68 | [Active Directory 平時の運用](articles/68-routine-operations.md) | 日次・週次・月次・年次の点検、累積更新と段階的な強制の追跡、点検の自動化と状態の評価 |
| 69 | [Active Directory パフォーマンスと内部リソース消費の仕組み](articles/69-performance-resource-consumption.md) | lsass.exe 内の ATQ スレッドと ESE キャッシュ、インデックスを使わない検索と 1644 イベントによる診断、認証の方式ごとの負荷 |
| 70 | [症状からたどる Active Directory トラブルシューティングと診断の仕組み](articles/70-troubleshooting-diagnostics.md) | DNS・時刻・通信など下位の層から順に調べる切り分けと、症状やイベントから原因の章へたどる道筋 |
| 71 | [Active Directory 運用イベントログの仕組み](articles/71-ad-operational-event-logs.md) | Directory Service・DFSR・System・Operational の各ログの役割、診断ログのレベル、運用で見るイベント |

### 第XI部 外部連携と移行

Linux・macOS・LDAP 対応機器などの非 Windows 環境との連携、Microsoft Entra Connect／Cloud Sync と Cloud Kerberos Trust によるハイブリッド ID 連携を押さえたうえで、Windows Server 2025 への段階移行プレイブック、フォレスト間・ドメイン間の再編移行、クラウド ID への移行プレイブックを整理します。

| 章 | タイトル | 概要 |
|---:|---|---|
| 72 | [非 Windows 環境と Active Directory 連携の仕組み](articles/72-non-windows-integration.md) | Linux の SSSD・Winbind による参加、keytab の鍵の世代と暗号化の種類、POSIX 属性と LDAPS による連携 |
| 73 | [ハイブリッド ID 連携と Cloud Kerberos Trust の仕組み](articles/73-hybrid-identity-entra-connect.md) | Entra Connect による同期と Tier 0 としての保護、クラウドへのサインイン方式、Cloud Kerberos Trust のチケット交換、エンタープライズ アクセス モデルと RaMP |
| 74 | [Windows Server 2025 への Active Directory 移行](articles/74-windows-server-2025-migration.md) | 事前の調査、依存の解消、新しい DC の昇格、旧 DC の降格、機能レベルの引き上げ、32KB ページの有効化の6段階の移行 |
| 75 | [フォレスト間・ドメイン間の再編とオブジェクト移行の仕組み](articles/75-forest-restructuring-migration.md) | 信頼と sIDHistory を使った段階的な移行、SID フィルタリングを緩めるリスク、ACL の変換と切り替えの順序 |
| 76 | [Active Directory からクラウド ID への移行の仕組み](articles/76-cloud-identity-migration.md) | AD への依存を種類ごとに数え、移行の段階ごとに減らしてゼロを確かめ、DC とドメインを外すまでの手順 |

### 付録

| 付録 | タイトル | 概要 |
|---:|---|---|
| 付録A | [NTDS 診断ログの実測](articles/appendix-a-ntds-diagnostics.md) | NTDS\Diagnostics 全27項目を個別にレベル 5 としたときの操作別出力イベント、レベル 1・3・5 の段階差、全項目同時レベル 5 の負荷、および現象別の逆引き指針 |
| 付録B | [パフォーマンスの実測](articles/appendix-b-performance-benchmarks.md) | 10万オブジェクト規模までの LDAP インデックス有無、並列スレッド飽和、認証方式と接続再利用、大量削除後の ntds.dit 容量と 1646 空き領域、ESE コールド／ウォームキャッシュの実測 |


## フォルダー構成

- [README.md](README.md)：本書の読み方と章一覧。
- [GLOSSARY.md](GLOSSARY.md)：用語の短い定義と、詳しい解説への索引。
- [articles](articles)：章ごとの Markdown の本文。
- [images](images)：本文に埋め込む図（PNG）。実機の画面と出力の画像は `images/captures` にあります。
- [diagrams](diagrams)：[技術図の一覧](diagrams/README.md)と、図の定義（`diagrams/svg`。図の型と中身（文字・値・関係）を章ごとに書いたファイル）。
- [tools/svgfig](tools/svgfig)：図の定義から SVG と PNG を描く道具。使い方は [tools/svgfig/README.md](tools/svgfig/README.md) にあります。

本文、図、索引は相対リンクでつながっています。移したり共有したりするときは、フォルダー全体をそのまま保ってください。Markdown だけを写すと、図や関係する章への参照が切れます。

## 主要な現行参照先

- [AD DS 機能レベル](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/active-directory-functional-levels)
- [Windows Server 2025 の新機能](https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025)
- [Windows Server の削除・非推奨機能](https://learn.microsoft.com/en-us/windows-server/get-started/removed-deprecated-features-windows-server)
- [AD の 32KB データベースページ](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/32k-pages-optional-feature)
- [LDAP 署名](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing)
- [LDAP チャネルバインディング](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-channel-binding)
- [グループポリシーの処理](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-processing)
- [AD フォレスト回復手順](https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/ad-forest-recovery-procedures)

## 情報の扱い

版によらず変わらない原理と、版や更新で変わる実装・既定値・対応 OS・推奨構成は、分けて書いています。公開仕様からサポートの範囲を確定できない点は、その限界を本文に書いています。

更新プログラムに依存する動作が有効になるのは、対象の更新プログラムと設定の両方がそろったときです。暦の上で期日が過ぎても、未更新の DC の実装は変わりません。各章に示したサポート技術情報（KB）、対象 OS、実効ポリシーを、環境へ適用する際の判断材料にしてください。

## ライセンス

本文、表、本書で作った図と図の定義は、[クリエイティブ・コモンズ 表示 4.0 国際（CC BY 4.0）](https://creativecommons.org/licenses/by/4.0/deed.ja)で提供します。図の道具（`tools/svgfig`）のライセンスと、次の例外は [LICENSE](LICENSE) に書いています。

- 図のアイコンは [Lucide](https://lucide.dev/) のもので、ISC ライセンスに従います。
- 画面に写る Windows Server などの製品の画面（UI）の権利は、Microsoft にあります。
- Microsoft、Windows、Windows Server、Active Directory、Microsoft Entra は、Microsoft グループの商標です。そのほかの会社名と製品名は、各社の商標または登録商標です。

## 改訂の履歴

- **2026年12月4日**：初版発行。
- **2026年12月6日**：用語の統一。AI エージェント用の日本語の文章のスキル（[japanese-writing-skills](https://github.com/murasamelabo/japanese-writing-skills)）で用語を点検し、本文62章、図103枚、用語リファレンスの用語をそろえました。そろえるときに使った用語の辞書は [.japanese-writing](.japanese-writing) にあります。
- **2026年12月6日**：[第17章](articles/17-directory-search.md)に表を追加。DirSync の制約と、DirSync で差分同期を作るときに設計で行うことをまとめました。
