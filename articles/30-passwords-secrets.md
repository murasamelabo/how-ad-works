# パスワードとパスワード由来の秘密の仕組み

[前の章：第29章](29-trusts.md)｜[目次](../README.md#章一覧)｜[次の章：第31章](31-kerberos.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。Windows Server 2025 Active Directory Domain Services（AD DS）を主対象に、Windows Server 2016／2019／2022 のドメインコントローラー（DC）と、現行の Windows クライアントでのパスワードの保存、変更、ポリシー、ロックアウトを説明します。[[1]](#ch30-ref-1)[[14]](#ch30-ref-14)

<a id="ch30-key-points" name="ch30-key-points"></a>

**この章のキーポイント**

- AD はパスワードから作った NT ハッシュと [Kerberos](../GLOSSARY.md#term-kerberos) の鍵を別々の属性に暗号化して保存します。この値で複数の認証方式を成り立たせるので、平文のパスワードを保持せず、通信にも流しません。NT ハッシュにはソルトがないので、同じパスワードなら同じ値になり、それだけで NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）の認証に使えます。
- パスワードの「変更」は現在のパスワードを示して実行し、「リセット」は Reset Password の権利で行います。どちらも、ドメインのポリシーかユーザーに適用される Password Settings Object（PSO、`msDS-ResultantPSO` が示す PSO）と、[DC](../GLOSSARY.md#term-dc) に登録されたパスワード フィルターの検査を通ります。
- 誤ったパスワードの回数（`badPwdCount`）は DC ごとに数えられ、複製されません。アカウントがロックアウトしたときの `lockoutTime` の更新は緊急複製の対象になり、同じサイトの DC へ待ち時間なしで通知されます（サイト間は通知設定とスケジュールに従います）。
- パスワード由来の秘密は、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）では読めませんが、[ディレクトリの複製](../GLOSSARY.md#term-ad-replication)では運ばれます。複製の権利、DC のバックアップ、端末のメモリーが、秘密が漏れる経路になります。

**目次**

- [1. 概要：パスワードと秘密の仕組みとは何か、方式別の秘密を暗号化保存するメリット](#ch30-overview)
  - [1.1 パスワードとパスワード由来の秘密とは何か](#ch30-overview-secrets)
  - [1.2 平文を持たず方式別の秘密を暗号化保存するメリット](#ch30-overview-why)
  - [1.3 全体像](#ch30-overview-flow)
- [2. 基本：パスワードと秘密を成り立たせる仕組み](#ch30-basics)
  - [2.1 パスワードから作られる値](#ch30-derived-values)
  - [2.2 AD での保存](#ch30-ad-storage)
  - [2.3 ローカル SAM での保存](#ch30-local-sam)
  - [2.4 パスワードの変更とリセット](#ch30-change-reset)
  - [2.5 ドメインのパスワードポリシー](#ch30-domain-policy)
  - [2.6 きめ細かいパスワードポリシー](#ch30-fgpp)
  - [2.7 アカウントのロックアウト](#ch30-lockout)
  - [2.8 状態の確認に使う値とコマンド](#ch30-observations)
- [3. 詳細：複製、パスワード フィルター、秘密の保護を支える内部構造と詳細](#ch30-details)
  - [3.1 パスワード変更の複製と食い違い](#ch30-replication)
  - [3.2 パスワード フィルターと Microsoft Entra Password Protection](#ch30-filters)
  - [3.3 秘密が漏れる経路と守り方](#ch30-exposure)
  - [3.4 パスワードハッシュ同期](#ch30-phs)
  - [3.5 人以外のアカウントのパスワード](#ch30-nonhuman)
  - [3.6 バージョンによる違い](#ch30-version-differences)
  - [3.7 設定値・既定値・上限の一覧](#ch30-values)
- [4. 実機で確かめる：パスワードポリシー・ロックアウト・秘密保護の動作と設定による違い](#ch30-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch30-ho-tools)
  - [4.2 ユーザーに適用される PSO を確認する](#ch30-observe-pso)
  - [4.3 パスワードの属性の複製メタデータを確認する](#ch30-observe-metadata)
  - [4.4 pwdLastSet の切り替えによる有効期限計算値の変化を確認する](#ch30-observe-pwdlastset-zero-minusone)
  - [4.5 パスワードの変更とリセットの監査イベントを確認する](#ch30-observe-audit)
  - [4.6 PDC エミュレーターへの通知の記録を確認する](#ch30-observe-pdc-notify)
  - [4.7 Password Protection の DC エージェントの記録を確認する](#ch30-observe-password-protection)
  - [4.8 Directory Service Access の監査設定とイベント 4662・SACL ON/OFF の差を確認する](#ch30-observe-ds-replication-audit-4662)
  - [4.9 Kerberos パスワード変更ポート（TCP 464）の到達性と通信を確認する](#ch30-observe-kpasswd-464-pktmon)
  - [4.10 「パスワードを変更できない」設定時の拒否 ACE を確認する](#ch30-observe-cannot-change-password-ace)
  - [4.11 DC ごとの失敗の回数とロックアウトの状態を確認する](#ch30-observe-bad-password)
  - [4.12 試験用のユーザーでロックアウトを確認する](#ch30-observe-lockout-test)
- [まとめ](#ch30-summary)
- [参考資料](#ch30-references)

<a id="ch30-overview" name="ch30-overview"></a>

## 1. 概要：パスワードと秘密の仕組みとは何か、方式別の秘密を暗号化保存するメリット

<a id="ch30-overview-secrets" name="ch30-overview-secrets"></a>

### 1.1 パスワードとパスワード由来の秘密とは何か

[第29章](29-trusts.md#ch29-tdo-and-trust-keys-975ccd3)で扱った信頼鍵と同じく、ユーザーやコンピューターの認証でも、DC が保持するのはパスワードそのものではなく、パスワードから変換した秘密の値です（前提となる[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)の種類は[第34章](34-security-principals.md#ch34-principal-authorities)、緊急複製とパスワード変更の転送は[第11章](11-replication-model.md#ch11-password)）。

利用者がパスワードを入力すると、Windows は一方向の変換で認証用の秘密を作り、[Local Security Authority Subsystem Service](../GLOSSARY.md#term-lsass)（LSASS）のメモリーに置きます[[1]](#ch30-ref-1)。DC 側も同じ変換で作った値を暗号化して保存しており、Kerberos や NTLM の認証では平文をネットワークに流さずに秘密の所持を確かめます。作られた秘密は認証にそのまま使えるため、平文と同じ水準で保護が必要です。

パスワードから導出される秘密の値と、それぞれの値を使う認証の仕組みを[図30-1](#figure-30-passwords-secrets-01)に示します。

<a id="figure-30-passwords-secrets-01" name="figure-30-passwords-secrets-01"></a>

![図30-1 パスワードから作られる値と使われる場所](../images/30-passwords-secrets-01.png)

**図30-1**　パスワードから作られる値と使われる場所

[図30-1](#figure-30-passwords-secrets-01)のとおり、1つのパスワードからは NT ハッシュ、Kerberos の鍵、キャッシュされた検証値、LM ハッシュという 4種類の値が作られ、それぞれ NTLM 認証、Kerberos 認証、オフライン ログオンなどで使われます。このうち LM ハッシュは既定では保存されません（Windows Server 2025 では保存を有効にする設定自体がなく、常に保存しません[[14]](#ch30-ref-14)）。また、[パスワードハッシュ同期](../GLOSSARY.md#term-phs)は NT ハッシュをさらに加工したうえでクラウドへ送ります。

この仕組みの主な特徴は次の 4点です[[1]](#ch30-ref-1)[[2]](#ch30-ref-2)[[14]](#ch30-ref-14)[[23]](#ch30-ref-23)。

| 特徴 | 内容 |
| --- | --- |
| 一方向変換による秘密の導出 | パスワード平文ではなく、認証方式ごとの秘密（NT ハッシュ、Kerberos 鍵、キャッシュ検証値）を生成して利用する |
| データベース暗号化と読み取り分離 | 秘密属性はデータベース上で暗号化され（NT ハッシュは二重）、通常の LDAP 検索では取得できない。複製プロトコルの専用権限だけで取り出せる |
| マルチマスター更新と即時通知 | どの書き込み可能な DC でも変更を受け付け、[PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)（プライマリ ドメインコントローラー・エミュレーター）へ即時通知しつつ通常複製で広める |
| ポリシーとロックアウトによる保護 | ドメインのポリシー、PSO、パスワード フィルターで強度を検査し、誤入力がしきい値に達するとアカウントをロックアウトする |

[AD DS](../GLOSSARY.md#term-ad-ds) は、既定の構成では平文のパスワードを保存せず、LDAP の読み取りでも秘密属性を返しません。一方、導出されたハッシュや鍵が漏えいした後のなりすましは防げません[[1]](#ch30-ref-1)[[4]](#ch30-ref-4)[[22]](#ch30-ref-22)[[35]](#ch30-ref-35)。

| 保証すること | 保証しないこと |
| --- | --- |
| 既定の構成では平文を保存せず、LDAP 読み取りで秘密属性を返さないこと | NT ハッシュや Kerberos 鍵の漏えい後になりすましを防げること |
| パスワード変更・リセットがドメイン ポリシー・PSO・フィルターの検査を通ること | 誤入力回数（`badPwdCount`）が全 DC で同じ値にそろうこと |
| ロックアウト時刻（`lockoutTime`）が緊急複製で同一サイト DC へ即時通知されること | 可逆暗号化を有効にした場合にデータベース上に平文が残らないこと |

パスワードと秘密の仕組みは、次の作業で必要になります。

- 運用：変更直後の認証失敗、DC ごとに異なる `badPwdCount`、PSO の適用結果やロックアウトの原因を切り分ける
- セキュリティ：複製の拡張権限（Replicating Directory Changes All）の洗い出し、バックアップ・端末メモリー・可逆暗号化の保護境界を設計する
- 移行と回復：Windows Server 2025 のセキュリティ アカウント マネージャー（[SAM](../GLOSSARY.md#term-sam)）リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）既定変更への対応、侵害後の `krbtgt` リセット、パスワードハッシュ同期を設計する

<a id="ch30-overview-why" name="ch30-overview-why"></a>

### 1.2 平文を持たず方式別の秘密を暗号化保存するメリット

AD は、パスワードを平文で持たず、複数の秘密属性・即時通知・分散カウントを組み合わせることで、次の要件を満たします[[1]](#ch30-ref-1)[[14]](#ch30-ref-14)[[21]](#ch30-ref-21)[[23]](#ch30-ref-23)。

- ネットワーク上に平文を流さずに、Kerberos・NTLM・オフライン ログオンをすべて成り立たせること
- 複数の書き込み可能な DC で変更と認証を受け付けつつ、変更直後の食い違いを抑えること
- ドメイン全体の要件を統一しつつ、特権アカウントなど一部の対象に別の要件を適用できること
- 認証失敗のたびに複製トラフィックを増やさず、総当たり攻撃を抑止すること

別の方式では次の制約が生じます。

- 平文を DC に保存して照合する方式では、データベースやバックアップの流出で全平文が露出します（可逆暗号化は旧来の特殊プロトコル互換の例外です）[[1]](#ch30-ref-1)[[4]](#ch30-ref-4)。
- 全認証・変更・失敗カウントを 1台に集中させる方式では、拠点 DC が独立して認証を処理できず、単一障害点になります[[23]](#ch30-ref-23)。
- 誤入力のたびに `badPwdCount` を複製する方式では、失敗のたびに複製負荷と競合が生じるため、AD DS では失敗回数を DC ごとに持ち、しきい値到達時の `lockoutTime` だけを複製します[[22]](#ch30-ref-22)。

現在の AD DS では、認証方式ごとの秘密を属性別に暗号化保存し、LDAP 読み取りを遮断したうえで複製プロトコルで運びます[[1]](#ch30-ref-1)[[2]](#ch30-ref-2)[[35]](#ch30-ref-35)。例外として、[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）は変更を書き込み可能な DC へ転送し[[23]](#ch30-ref-23)、ユーザーとコンピューターの秘密は、許可されたアカウントのものだけをキャッシュします。また、ドメイン単位のポリシーに対する例外として PSO が用意されています[[8]](#ch30-ref-8)[[21]](#ch30-ref-21)。

この構成では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 方式ごとの秘密の導出 | 平文を持たずに Kerberos・NTLM・オフライン ログオンを成り立たせる | NT ハッシュ、Kerberos 鍵、キャッシュされた検証値 |
| 秘密の安全な保存と境界の分離 | DC のデータベースとローカル SAM で秘密を暗号化し、LDAP 読み取りから切り離す | `unicodePwd`、`supplementalCredentials`、データベース暗号化、ローカル SAM、複製の拡張権限 |
| 変更とリセットの権限・経路の制御 | 本人変更と管理者リセットを区別し、保護された経路で更新する | Change Password／Reset Password 拡張権限、Kerberos 変更プロトコル、[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）、SAM RPC、`pwdLastSet` |
| 強度の検査と例外の適用 | ドメイン全体の要件を保ちつつ、対象ごとに異なる要件を当てられるようにする | [グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）経由のドメインのパスワードポリシー、きめ細かいパスワードポリシー（PSO・`msDS-ResultantPSO`） |
| 総当たりの抑止と分散環境での整合 | 複製負荷を抑えながら誤入力を数え、ロックアウトを速やかに広める | DC ごとの `badPwdCount`、PDC エミュレーターへの確認転送、`lockoutTime` の緊急複製 |

<a id="ch30-overview-flow" name="ch30-overview-flow"></a>

### 1.3 全体像

パスワードの保存・変更・複製に関わる構成要素と、その間を流れる情報の関係を[図30-2](#figure-30-passwords-secrets-02)に示します。

<a id="figure-30-passwords-secrets-02" name="figure-30-passwords-secrets-02"></a>

![図30-2 パスワードの保存と変更に関わる構成要素](../images/30-passwords-secrets-02.png)

**図30-2**　パスワードの保存と変更に関わる構成要素

[図30-2](#figure-30-passwords-secrets-02)では、処理の中心となる書き込み可能な DC と、端末・RODC・[Microsoft Entra Connect](../GLOSSARY.md#term-entra-connect-sync) の関係を表しています。利用者の端末は書き込み可能な DC に対してパスワードの変更と認証を要求し、RODC は受け付けた変更や手元のキャッシュで検証できない認証を書き込み可能な DC へ転送します[[23]](#ch30-ref-23)。変更を受け付けた DC は新しいパスワードをポリシーとフィルターで検査して書き込み、PDC エミュレーターへ速やかに通知しつつ、ほかの DC へ通常の複製で届けます。さらに Microsoft Entra Connect は複製のプロトコルで DC からハッシュを受け取り、[Microsoft Entra ID](../GLOSSARY.md#term-entra-id) へ同期します[[36]](#ch30-ref-36)。

<a id="ch30-basics" name="ch30-basics"></a>

## 2. 基本：パスワードと秘密を成り立たせる仕組み

<a id="ch30-derived-values" name="ch30-derived-values"></a>

### 2.1 パスワードから作られる値

Windows はパスワードを最大 256文字の Unicode 文字列として扱います。ログオンの画面から入力できるのは 127文字までで、それより長いパスワードはサービスなどがプログラムから設定する場合に限られます[[1]](#ch30-ref-1)。この文字列から、用途の違う複数の値が作られます。どれも平文には戻せない一方向の変換ですが、作り方、ソルトの有無、使える場面が違います。

<a id="ch30-derived-values-nt" name="ch30-derived-values-nt"></a>

#### 2.1.1 NT ハッシュ

NT ハッシュ（NT OWF）は、パスワードを MD4 でハッシュした値です。ソルトは使いません[[1]](#ch30-ref-1)。そのため、同じパスワードからは、どのアカウントでも同じ NT ハッシュになります。

NT ハッシュは、いくつもの場面で使われます。ローカル アカウントでログオンすると、Windows は入力から作った NT ハッシュを、手元に保存された値と比べます。NTLM の応答も、サーバーから受け取ったチャレンジを NT ハッシュで計算して作ります[[1]](#ch30-ref-1)。また、ドメイン アカウントの Kerberos ログオン（RC4-HMAC）でも、NT ハッシュが[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）との Kerberos 事前認証の鍵として使われてきました[[1]](#ch30-ref-1)。Windows Server 2025 の KDC は、RC4 の暗号化の種類でチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を発行しなくなりました[[14]](#ch30-ref-14)。[サービスチケット](../GLOSSARY.md#term-service-ticket)の暗号化の種類の扱いは[第31章 2.13節](31-kerberos.md#ch31-encryption-basics)（番号と段階の細部は[第31章 3.4節](31-kerberos.md#ch31-encryption-selection)）で説明します。

NT ハッシュがそれだけで認証に使えることは、守り方に直接かかわります。認証の相手は、平文を知らなくても、NT ハッシュを持つ者を本人として扱うからです。実際のチャレンジ応答の交換は NTLM 認証プロトコルが行います（[第32章 2.2節](32-ntlm-authentication.md#ch32-three-messages)）。

<a id="ch30-derived-values-lm" name="ch30-derived-values-lm"></a>

#### 2.1.2 LM ハッシュ（歴史的背景）

LM ハッシュは、パスワードを大文字にし、14文字にそろえて2つに分け、それぞれを DES の鍵にして固定の文字列を暗号化した値です[[1]](#ch30-ref-1)。強度が低いため、Windows Vista と Windows Server 2008 以降、LM ハッシュは既定で保存されません[[1]](#ch30-ref-1)。保存を止める設定は「Network security: Do not store LAN Manager hash value on next password change」です。Windows 10 と Windows 11 を対象にした資料では、この設定の実効の既定値は、DC、メンバーサーバー、クライアントのいずれでも有効（保存しない）とされています[[47]](#ch30-ref-47)。この設定は Windows Server 2025 には存在せず、新しいバージョンの Windows には適用されません[[14]](#ch30-ref-14)。古いドメインから引き継いだアカウントの属性に LM の値が残っているかどうかは、[2.2.1節](#ch30-ad-storage-attributes)の `dBCSPwd` と `lmPwdHistory` で決まります。

<a id="ch30-derived-values-kerberos" name="ch30-derived-values-kerberos"></a>

#### 2.1.3 Kerberos の鍵

Kerberos の AES の鍵は、パスワードから暗号化の種類ごとの手順で計算します。ドメインの機能レベルが Windows Server 2008 以上のとき、DC はパスワードが設定されるたびに、RFC 3961 と RFC 3962 の手順で Kerberos の鍵（AES128-SHA1・AES256-SHA1 など）を計算し、`supplementalCredentials` に入れます[[3]](#ch30-ref-3)。Windows Server 2025 では DES が削除されます。既定では無効な RFC 8009 の AES-SHA2 の鍵も、あわせて生成されます（[第31章 3.4.1節](31-kerberos.md#ch31-encryption-selection-10863c4)）。AES の鍵の計算にはソルトが含まれます。ソルトはレルムとアカウント名から作るため、NT ハッシュとは違い、同じパスワードでもアカウントごとに別の値になります（ソルトや暗号化の種類の選択規則は[第31章](31-kerberos.md#ch31-keys-and-kvno-a117841)）。

AES の鍵は、パスワードを設定したときにしか作られません。そのため、古い機能レベルのときからパスワードを変えていないアカウントには、AES の鍵がありません（[第31章](31-kerberos.md#ch31-keys-and-kvno-a117841)）。

<a id="ch30-derived-values-cached" name="ch30-derived-values-cached"></a>

#### 2.1.4 キャッシュされた検証値

ドメインのユーザーがメンバーの端末にログオンすると、端末はパスワードの検証値を保存します。DC に接続できないときに、この値でユーザーを確かめます[[1]](#ch30-ref-1)。検証値は、NT ハッシュにユーザー名をつなげて MD4 でハッシュして計算されます[[1]](#ch30-ref-1)。保存する件数、オフラインでのログオンの流れ、DC での変更がいつ端末に伝わるかは、[第33章](33-interactive-logon.md#ch33-cached-logon-and-sso-2a75336)で説明しています。

[Protected Users](../GLOSSARY.md#term-protected-users) のメンバーでは、サインインやロックの解除のときに検証値が作られず、オフラインでのサインインはできなくなります[[38]](#ch30-ref-38)。

<a id="ch30-derived-values-compare" name="ch30-derived-values-compare"></a>

#### 2.1.5 値ごとの違い

4つの値の違いを次の表にまとめます。どの値も「パスワードのハッシュ」と呼ばれることがありますが、保存先も、漏れたときに使われる処理も違います。

| 値 | 作り方 | ソルト | 主な保存先 | 使う処理 |
| --- | --- | --- | --- | --- |
| NT ハッシュ | パスワードの MD4 | なし | DC の `unicodePwd`、端末の SAM | NTLM、ローカル アカウントの検証、Kerberos の RC4 |
| LM ハッシュ | 大文字化と DES | なし | 既定では保存しない（Windows Server 2025 では保存自体が無効） | Windows Server 2022 以前で保存を有効にしたときの古いクライアントとの互換だけ |
| Kerberos の鍵 | 暗号化の種類ごとの手順 | あり | DC の `supplementalCredentials` | Kerberos の事前認証とチケット |
| キャッシュされた検証値 | NT ハッシュとユーザー名の MD4 | ユーザー名 | メンバーの端末 | DC に届かないときのログオン |

表の出典は[[1]](#ch30-ref-1)と[[3]](#ch30-ref-3)です。

さらに詳しく：[3.3 秘密が漏れる経路と守り方](#ch30-exposure)

<a id="ch30-ad-storage" name="ch30-ad-storage"></a>

### 2.2 AD での保存

DC は、パスワードから作った値を、ユーザーやコンピューターのオブジェクトの属性として [`ntds.dit`](../GLOSSARY.md#term-ntds-dit) に保存します[[1]](#ch30-ref-1)。属性は通常のオブジェクトの一部なので、ほかの属性と同じく複製されます。一方で、LDAP の読み取りでは値を返さない、特別な扱いを受けます。

<a id="ch30-ad-storage-attributes" name="ch30-ad-storage-attributes"></a>

#### 2.2.1 パスワードの属性

パスワードの値を持つ属性は5つあります[[1]](#ch30-ref-1)。現在の NT ハッシュは `unicodePwd`、LM ハッシュは `dBCSPwd` に入ります。`unicodePwd` の値は一方向の形式で、ここから平文には戻せません[[54]](#ch30-ref-54)。過去の値は、NT ハッシュが `ntPwdHistory`、LM ハッシュが `lmPwdHistory` に入ります。Kerberos の鍵などは `supplementalCredentials` に入ります。最後にパスワードを設定した時刻の `pwdLastSet` は秘密ではありませんが、変更のたびに書き換わります。

ユーザー オブジェクトに用意されたパスワード関連の LDAP 属性と、それぞれに格納される値の違いを[図30-3](#figure-30-passwords-secrets-03)に示します。

<a id="figure-30-passwords-secrets-03" name="figure-30-passwords-secrets-03"></a>

![図30-3 ユーザー オブジェクトのパスワードの属性](../images/30-passwords-secrets-03.png)

**図30-3**　ユーザー オブジェクトのパスワードの属性

[図30-3](#figure-30-passwords-secrets-03)に示すとおり、NT ハッシュは `unicodePwd` と `ntPwdHistory`、LM ハッシュは `dBCSPwd` と `lmPwdHistory`、Kerberos の鍵などは `supplementalCredentials` に暗号化して保存されます。このうち `dBCSPwd` と `lmPwdHistory` は、LM ハッシュを保存しない既定の構成では新しい値が書き込まれません。一方、`pwdLastSet` はパスワードを最後に設定した時刻であり、秘密の値ではありません。

<a id="ch30-ad-storage-supplemental" name="ch30-ad-storage-supplemental"></a>

#### 2.2.2 supplementalCredentials の中身

`supplementalCredentials` は、名前と値の組を並べた構造（USER_PROPERTIES）です[[2]](#ch30-ref-2)。パスワードが設定されると、DC は平文をそのまま保存せず、パッケージごとの形に変えて入れます[[2]](#ch30-ref-2)。主なパッケージは次のとおりです。

- `Primary:Kerberos-Newer-Keys`：AES などの Kerberos の鍵[[2]](#ch30-ref-2)[[3]](#ch30-ref-3)
- `Primary:Kerberos`：Kerberos の鍵のもう1つの形式[[2]](#ch30-ref-2)
- `Primary:WDigest`：Digest 認証のためのハッシュ[[2]](#ch30-ref-2)
- `Primary:NTLM-Strong-NTOWF`：パスワードとは関係のない乱数の値[[5]](#ch30-ref-5)
- `Primary:CLEARTEXT`：平文のパスワード。可逆暗号化で保存する設定のときだけ入ります[[4]](#ch30-ref-4)
- `Packages`：上のどのパッケージが入っているかの一覧[[2]](#ch30-ref-2)

`Primary:Kerberos-Newer-Keys` は、鍵の世代を3つ持ちます。新しいパスワードを設定すると、それまでの鍵は `OldCredentials` へ、その前の鍵は `OlderCredentials` へ移り、さらに古い鍵は捨てられます[[3]](#ch30-ref-3)。`Primary:NTLM-Strong-NTOWF` は、Windows Server 2012 R2 以前の DC では作られません[[6]](#ch30-ref-6)。

`supplementalCredentials` に含まれる各種パッケージの構成と、パスワード変更に伴って Kerberos 鍵の世代が繰り下がる仕組みを[図30-4](#figure-30-passwords-secrets-04)に示します。

<a id="figure-30-passwords-secrets-04" name="figure-30-passwords-secrets-04"></a>

![図30-4 supplementalCredentials に入るパッケージ](../images/30-passwords-secrets-04.png)

**図30-4**　supplementalCredentials に入るパッケージ

[図30-4](#figure-30-passwords-secrets-04)が示すように、`Primary:Kerberos-Newer-Keys` は現在・1つ前・2つ前の3世代の鍵を保持しており、パスワードが設定されるたびに既存の鍵が1つずつ古い世代へ押し出されます。そのほかに複数のパッケージが格納されますが、`Primary:CLEARTEXT` は可逆暗号化を有効にした場合にかぎり作成されます。チケットを受け取ったサービスがどの世代の鍵を使うかは、[第31章 3.1.8節](31-kerberos.md#ch31-keys-and-kvno-3567446)で説明しています。

<a id="ch30-ad-storage-encryption" name="ch30-ad-storage-encryption"></a>

#### 2.2.3 データベースでの暗号化

`ntds.dit` の中の NT ハッシュは、二重に暗号化されます。Windows Server 2016 以降では、互換のための DES で暗号化したうえで、Cryptography Application Programming Interface: Next Generation（CNG）の BCrypt による AES-256 で暗号化します[[1]](#ch30-ref-1)。それより前のバージョンは、DES と RC4 の二重の暗号化でした[[1]](#ch30-ref-1)。この暗号化は、ファイルを取り出しただけでは値を読めないようにするためのものです。ただし、DC 自身は認証のために値を復号できます。DC のシステムを動かせる者や、データベースとその鍵を一緒に持ち出せる者には、この暗号化だけでは守りになりません。

<a id="ch30-ad-storage-access" name="ch30-ad-storage-access"></a>

#### 2.2.4 LDAP で読めない属性と複製される属性

`unicodePwd` は、条件を満たせば書き込めますが、読み取れません。LDAP の検索でも値は返らず、オブジェクトの作成時に値を付けることもできません[[9]](#ch30-ref-9)。`supplementalCredentials` も、LDAP からは読み書きできない属性です[[53]](#ch30-ref-53)。管理者であっても、LDAP で秘密の値を取り出すことはできません。

一方で、これらの属性はディレクトリの複製で DC の間を運ばれます。DC ごとに複製されているかどうかは、`repadmin /showobjmeta` で `dBCSPwd`・`unicodePwd`・`ntPwdHistory`・`pwdLastSet`・`lmPwdHistory` のバージョン番号を並べて確かめられます[[49]](#ch30-ref-49)。複製で秘密の値まで受け取るには、ドメインの[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）に対する「Replicating Directory Changes All」（DS-Replication-Get-Changes-All）の権利が要ります。この権利は、秘密のドメイン データの複製を許す制御アクセス権です[[35]](#ch30-ref-35)。ドメインのルートの既定の[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）では、通常の変更を受け取る「Replicating Directory Changes」（DS-Replication-Get-Changes）が `Enterprise Domain Controllers`、`Enterprise Read-only Domain Controllers`、`BUILTIN\Administrators` に与えられています。秘密のデータまで受け取る「Replicating Directory Changes All」（DS-Replication-Get-Changes-All）は、書き込み可能な DC のグループである `Domain Controllers` と `BUILTIN\Administrators` に与えられています。Microsoft のトラブルシューティング資料[[25]](#ch30-ref-25)は、RODC への誤った設定と対比するために、書き込み可能な DC 側を `Enterprise Domain Controllers` と表記しています。ドメイン NC ルートで `Replicating Directory Changes All` を持つ既定の主体は、`Domain Controllers` と `BUILTIN\Administrators` です。

秘密の属性に対して、どのアクセス経路なら値を取得でき、どの経路では取得できないかを[図30-5](#figure-30-passwords-secrets-05)で対比します。

<a id="figure-30-passwords-secrets-05" name="figure-30-passwords-secrets-05"></a>

![図30-5 秘密の属性に届く経路と届かない経路](../images/30-passwords-secrets-05.png)

**図30-5**　秘密の属性に届く経路と届かない経路

[図30-5](#figure-30-passwords-secrets-05)のとおり、通常の LDAP 検索では管理者権限を持つクライアントであっても秘密の属性値を受け取ることはできません。ネットワーク経由のディレクトリ アクセスで値を受け取れるのは、書き込み可能な DC や Microsoft Entra Connect のように、Replicating Directory Changes All の拡張権利を使って複製のプロトコルで要求する経路に限られます。

この権利をほかの主体に与えると、その主体は DC と同じようにパスワードの値を受け取れます。たとえば RODC にこの権利を与えてしまうと、パスワード複製ポリシーで許していないアカウントのパスワードまでキャッシュされてしまいます[[25]](#ch30-ref-25)。

<a id="ch30-observe-ds-repl-get-changes-all-acl" name="ch30-observe-ds-repl-get-changes-all-acl"></a>
<a id="ch30-observe-replication-rights" name="ch30-observe-replication-rights"></a>

#### 2.2.5 複製の秘密の権利を持つ主体の表示

ドメインのルートで Replicating Directory Changes（`1131f6aa-9c07-11d1-f79f-00c04fc2dcd2`）と Replicating Directory Changes All（`1131f6ad-9c07-11d1-f79f-00c04fc2dcd2`）の権利を持つ主体は、ドメイン ルートの ACL から一覧表示できます。ドメインコントローラー（コマンド例の `dc01`）の管理者 PowerShell で次のコマンドを実行してください。

```powershell
Import-Module ActiveDirectory
$domainDn = (Get-ADDomain -Server dc01.ad.example.com).DistinguishedName
$rights = @{
    [guid]'1131f6aa-9c07-11d1-f79f-00c04fc2dcd2' = 'Replicating Directory Changes'
    [guid]'1131f6ad-9c07-11d1-f79f-00c04fc2dcd2' = 'Replicating Directory Changes All'
}
(Get-Acl -Path "AD:\$domainDn").Access |
    Where-Object { $rights.ContainsKey($_.ObjectType) } |
    Select-Object @{ n = 'Right'; e = { $rights[$_.ObjectType] } },
        IdentityReference, AccessControlType, IsInherited |
    Sort-Object Right, IdentityReference |
    Format-Table -AutoSize
```

<a id="ch30-screen-verify-25-19" name="ch30-screen-verify-25-19"></a>
<a id="ch30-screen-verify-25-05" name="ch30-screen-verify-25-05"></a>

![画面30-1 ドメインのルートで 2つの複製の権利を持つ主体の一覧](../images/captures/VERIFY-30-05.png)

**画面30-1**　ドメインのルートで 2つの複製の権利を持つ主体の一覧

ドメインのルートの ACL から 2つの複製の権利を持つ[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）を抜き出すと、[画面30-1](#ch30-screen-verify-25-05)のように表示されます。`Replicating Directory Changes` には `BUILTIN\Administrators`、`NT AUTHORITY\ENTERPRISE DOMAIN CONTROLLERS`、`Enterprise Read-only Domain Controllers` と、Microsoft Entra Connect のコネクタ アカウント（`MSOL_` で始まる 2件）が並びます。秘密のデータの複製まで許す `Replicating Directory Changes All` には `Enterprise Read-only Domain Controllers` と `ENTERPRISE DOMAIN CONTROLLERS` が含まれず、`BUILTIN\Administrators`、`Domain Controllers`、および Entra Connect のコネクタ アカウントだけに限られていることが分かります。ここに用途を説明できないアカウントや一般のグループが現れた場合は、不要な権限や侵害の痕跡としてすぐに調査してください（[3.3.2節](#ch30-exposure-replication-rights)）。

さらに詳しく：[3.3 秘密が漏れる経路と守り方](#ch30-exposure)

実機で確かめる：[4.3 パスワードの属性の複製メタデータを確認する](#ch30-observe-metadata)

<a id="ch30-local-sam" name="ch30-local-sam"></a>

### 2.3 ローカル SAM での保存

メンバーサーバーとクライアントのローカル アカウントのパスワードは、レジストリにあるローカルの SAM データベースに保存されます。ハッシュの作り方と暗号化は、AD と同じです[[1]](#ch30-ref-1)。Windows Server 2016 以降は、ローカル アカウントの `supplementalCredentials` に当たる値も SAM に保存されます[[1]](#ch30-ref-1)。

ローカル アカウントの値は、そのコンピューターの外では使われません。ただし、同じパスワードを複数のコンピューターのローカル Administrator に設定すると、NT ハッシュも同じになります（[2.1.1節](#ch30-derived-values-nt)）。1台から取り出した値が、ほかのコンピューターでも通用することになります。[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（LAPS）は、コンピューターごとに別のパスワードを作って更新する仕組みです（[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)）。

DC には、Active Directory Domain Services（AD DS）を導入した後はローカルのユーザーがありません。例外は[ディレクトリサービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）の管理者で、その扱いは[第61章](61-windows-laps.md#ch61-dsrm-recovery)で説明しています。ドメイン メンバーのローカル アカウントについては、Windows Server 2025 で、リモートからの SAM リモートプロシージャコール（RPC）によるパスワードの変更が既定で拒否されるようになりました（[2.4.5節](#ch30-change-reset-samr)）[[14]](#ch30-ref-14)。

さらに詳しく：[3.3.3 端末のメモリーとキャッシュ](#ch30-exposure-memory)

<a id="ch30-change-reset" name="ch30-change-reset"></a>

### 2.4 パスワードの変更とリセット

パスワードを新しい値にする操作は、2種類あります。本人が現在のパスワードを示して行う「変更」と、管理者などが現在のパスワードを知らずに行う「リセット」（設定）です。どちらも最後は DC が値を書き換えますが、必要な権利と、使えるプロトコルの操作が違います。

<a id="ch30-change-reset-rights" name="ch30-change-reset-rights"></a>

#### 2.4.1 変更とリセットの違い

変更は、現在のパスワードが正しいことを確かめてから行います。リセットには現在のパスワードは要りませんが、アカウントに対する Reset Password の許可が要ります[[10]](#ch30-ref-10)。2つの操作は、それぞれ別の拡張権利で制御されます。変更は User-Change-Password（表示名「Change Password」）、リセットは User-Force-Change-Password（表示名「Reset Password」）です[[12]](#ch30-ref-12)[[13]](#ch30-ref-13)。

ユーザーのプロパティにある「ユーザーはパスワードを変更できない」は、この Change Password の権利の ACE として実装されています。チェックを付けると、Self と Everyone に対する Change Password の拒否の ACE が加わります[[6]](#ch30-ref-6)。そのため、このチェックはリセットには影響しません。

パスワードの変更とリセットの違いを[図30-6](#figure-30-passwords-secrets-06)に示します。

<a id="figure-30-passwords-secrets-06" name="figure-30-passwords-secrets-06"></a>

![図30-6 パスワードの変更とリセットの違い](../images/30-passwords-secrets-06.png)

**図30-6**　パスワードの変更とリセットの違い

[図30-6](#figure-30-passwords-secrets-06)から分かるとおり、変更とリセットでは前提条件・必要な拡張権利・LDAP での書き換え手順・Kerberos のプロトコル・記録される監査イベントのいずれも異なります。変更では現在のパスワードを示して Change Password の権利で更新しますが、リセットでは現在のパスワードを必要とせず、Reset Password の権利を持つ主体であれば対象アカウントのパスワードを直接置き換えられます。ただしどちらの操作であっても、新しいパスワードはドメインのポリシーとパスワード フィルターの検査を通過する必要があります。

<a id="ch30-change-reset-protocols" name="ch30-change-reset-protocols"></a>

#### 2.4.2 変更に使われるプロトコル

DC は、パスワードの変更とリセット（設定）を、複数のプロトコルで受け付けます[[10]](#ch30-ref-10)。

| プロトコル | 変更 | 設定（リセット） | 条件 |
| --- | --- | --- | --- |
| Kerberos | Kerberos の変更プロトコル | Kerberos の設定プロトコル | ポート 464 |
| LDAP | `unicodePwd` の削除と追加 | `unicodePwd` の置換 | 128ビット以上で暗号化した接続 |
| SAM RPC と NetUser API | NetUserChangePassword | NetUserSetInfo | Windows Server 2025 の既定の変更あり（[2.4.5節](#ch30-change-reset-samr)） |

表の出典は[[10]](#ch30-ref-10)です。どのプロトコルが使われるかは、呼び出す側で決まります[[10]](#ch30-ref-10)。

- Ctrl+Alt+Del から本人が変更するとき：Windows Vista 以降は Kerberos の変更プロトコル
- Active Directory Service Interfaces（ADSI）の `ChangePassword`：SSL／TLS で暗号化した LDAP、Kerberos、`NetUserChangePassword` の 3つの経路をフォールバックしながら試す。`IADsUser::ChangePassword` の資料[[11]](#ch30-ref-11)は SSL 上の LDAP、LDAP プロバイダーの解説[[71]](#ch30-ref-71)は Kerberos を先頭に挙げており、利用可能な保護経路に応じて切り替わる
- ADSI の `SetPassword`：暗号化した LDAP、Kerberos の設定プロトコル、`NetUserSetInfo` の 3つの経路を順に試す[[71]](#ch30-ref-71)
- Active Directory ユーザーとコンピューター：ADSI の設定の操作を使う
- Windows 以外の Kerberos クライアント：Kerberos の変更プロトコル

パスワード変更の要求が、呼び出し元からどのプロトコルを通って DC に届くかを[図30-7](#figure-30-passwords-secrets-07)に示します。

<a id="figure-30-passwords-secrets-07" name="figure-30-passwords-secrets-07"></a>

![図30-7 パスワードの変更の要求が DC に届く経路](../images/30-passwords-secrets-07.png)

**図30-7**　パスワードの変更の要求が DC に届く経路

[図30-7](#figure-30-passwords-secrets-07)のとおり、呼び出し元に応じて Kerberos のパスワード変更、暗号化した LDAP、SAM RPC のいずれかのプロトコルで要求が DC へ送られます（ADSI は暗号化した LDAP・Kerberos・NetUser API を順にフォールバックして試します）。どのプロトコルで届いた場合でも、要求を受け付けた DC は同じポリシー検査・フィルター検査と書き込み処理を実行します。なお、どの DC へ要求を送るかは呼び出し元が決めるため、Password Protection はすべての DC に導入する必要があります（[3.2.4節](#ch30-filters-deploy)）。

<a id="ch30-change-reset-ldap" name="ch30-change-reset-ldap"></a>

#### 2.4.3 LDAP による unicodePwd の書き込み

LDAP で `unicodePwd` を書き換えるには、接続を 128ビット以上で暗号化する必要があります。TLS の接続のほか、NTLM や Kerberos のセッション鍵で暗号化した [SASL](../GLOSSARY.md#term-sasl) の接続も、鍵の長さを満たせば使えます[[9]](#ch30-ref-9)。値は、前後を引用符で囲んだ Unicode の文字列にし、Basic Encoding Rules（BER）で符号化して送ります[[9]](#ch30-ref-9)。LDAP の署名と暗号化の仕組みは、[第18章](18-ldap-security.md#ch18-protection-layers-cc0c312)で説明しています。

変更とリセットでは、`unicodePwd` への書き込みの要求の組み立て方が違います[[9]](#ch30-ref-9)。

- 変更：1つの要求に、現在のパスワードを入れた削除の操作と、新しいパスワードを入れた追加の操作を並べます。
- リセット：新しいパスワードを入れた置換の操作を1つだけ送ります。バインドした主体に、ほかのユーザーのパスワードを変える権利が要ります。

暗号化されていない接続で書き込もうとすると、DC は拒否します[[10]](#ch30-ref-10)。アプリケーションからのパスワード設定だけが失敗するときは、まず接続が 128ビット以上で暗号化されているかを確かめてください。

<a id="ch30-observe-ldaps-636-reachability" name="ch30-observe-ldaps-636-reachability"></a>

#### 2.4.4 LDAPS（TCP 636）と LDAP（TCP 389）の到達性の表示

暗号化 LDAP によるパスワード変更では、メンバーサーバーやクライアントから DC の LDAPS（TCP 636）および LDAP（TCP 389）ポートへの TCP 到達性が前提になります。次のコマンドで到達性を表示できます。

```powershell
Test-NetConnection -ComputerName dc01.ad.example.com -Port 636 |
    Select-Object ComputerName, RemoteAddress, RemotePort, TcpTestSucceeded | Format-List

Test-NetConnection -ComputerName dc01.ad.example.com -Port 389 |
    Select-Object ComputerName, RemoteAddress, RemotePort, TcpTestSucceeded | Format-List
```

<a id="ch30-screen-verify-25-13" name="ch30-screen-verify-25-13"></a>

![画面30-2 DC の TCP 636（LDAPS）および TCP 389（LDAP）への到達性確認](../images/captures/VERIFY-30-13.png)

**画面30-2**　DC の TCP 636（LDAPS）および TCP 389（LDAP）への到達性確認

[画面30-2](#ch30-screen-verify-25-13)では、`RemotePort : 636` と `RemotePort : 389` の両方で `TcpTestSucceeded : True` が返っており、ネットワーク経路とファイアウォール上で両ポートに到達できることが分かります。ただし `Test-NetConnection` が確かめるのは TCP の接続成立までです。実際に LDAP で `unicodePwd` を書き換えるには、2.4.3節のとおり、DC に有効なサーバー証明書が入っていて TLS セッションが張れること（LDAPS / [StartTLS](../GLOSSARY.md#term-starttls)）、または 128ビット以上のセッション鍵による SASL 暗号化が成立していることが別途必要になります。

<a id="ch30-change-reset-samr" name="ch30-change-reset-samr"></a>

#### 2.4.5 SAM RPC と Windows Server 2025 の既定

SAM RPC（SAM リモート プロトコル）には、パスワードを変更するメソッドが世代ごとにあります。Windows Server 2025 の DC は、AES を使う最新の `SamrUnicodeChangePasswordUser4` を、リモートからの呼び出しで既定で受け付けます。一方、次の古いメソッドは、リモートから呼ばれると既定で拒否します[[14]](#ch30-ref-14)。

- `SamrChangePasswordUser`
- `SamrOemChangePasswordUser2`
- `SamrUnicodeChangePasswordUser2`

Protected Users のメンバーであるドメイン ユーザーと、ドメイン メンバーのコンピューターのローカル アカウントでは、SAM RPC によるリモートの変更が、`SamrUnicodeChangePasswordUser4` を含めてすべて既定で拒否されます[[14]](#ch30-ref-14)。この動作は、[グループポリシー](../GLOSSARY.md#term-group-policy)の「Computer Configuration\Administrative Templates\System\Security Account Manager」にある「Configure SAM change password RPC methods policy」で制御します[[14]](#ch30-ref-14)。Microsoft は、ドメイン ユーザーのパスワードの変更には Kerberos のような安全なプロトコルを使うよう勧めています[[14]](#ch30-ref-14)。

古いツールや Windows 以外の機器から DC に対してパスワードを変更するとき、変更先の DC を Windows Server 2025 にした後でだけ失敗することがあります。その場合は、その機器が SAM RPC の古いメソッドを使っていないかを確認してください。

<a id="ch30-observe-sam-rpc-netlogon-policy" name="ch30-observe-sam-rpc-netlogon-policy"></a>

#### 2.4.6 リモート SAM 呼び出し制限とセキュアチャネル保護のレジストリ値の表示

クライアントやメンバーサーバー上で、リモートからの SAM RPC 呼び出し自体を絞る `RestrictRemoteSAM` と、コンピューター アカウントのパスワードで張る [Netlogon セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)の署名・暗号化設定（`RequireSignOrSeal`、`RequireStrongKey`）は、レジストリから読み取れます（背景と既定は[2.3節](#ch30-local-sam)、[3.5.1節](#ch30-nonhuman-computer)）。

```powershell
Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -ErrorAction SilentlyContinue |
    Select-Object RestrictRemoteSAM, LmCompatibilityLevel | Format-List

Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters' -ErrorAction SilentlyContinue |
    Select-Object RequireSignOrSeal, RequireStrongKey | Format-List
```

<a id="ch30-screen-verify-25-21" name="ch30-screen-verify-25-21"></a>

![画面30-3 クライアント端末の RestrictRemoteSAM と Netlogon 保護設定の確認](../images/captures/VERIFY-30-21.png)

**画面30-3**　クライアント端末の RestrictRemoteSAM と Netlogon 保護設定の確認

[画面30-3](#ch30-screen-verify-25-21)の上段では、`Control\Lsa` の `RestrictRemoteSAM` と `LmCompatibilityLevel` が未設定で、OS の既定値で動作しています。`RestrictRemoteSAM` は、「Network access: Restrict clients allowed to make remote calls to SAM」でリモートから SAM を呼べる主体をセキュリティ記述子定義言語（SDDL）で制限する設定です。2.4.5節の「Configure SAM change password RPC methods policy」は、これとは別のポリシーです。このポリシーが未構成でも、OS の既定として、古い変更メソッドによるリモートの変更と、メンバー端末のローカル アカウントへのリモートの変更は拒否されます[[14]](#ch30-ref-14)。下段の `Netlogon\Parameters` では、`RequireSignOrSeal` と `RequireStrongKey` がどちらも `1` です。コンピューター アカウントの秘密を使った Netlogon セキュアチャネルで、署名・暗号化と強いセッション鍵が有効だと分かります（3.5.1節、[第32章 2.6節](32-ntlm-authentication.md#ch32-lm-levels)）。

<a id="ch30-change-reset-pwdlastset" name="ch30-change-reset-pwdlastset"></a>

#### 2.4.7 pwdLastSet と次回ログオン時の変更

`pwdLastSet` は、パスワードを最後に設定した時刻を、1601年1月1日（UTC）からの 100 ナノ秒単位で表します[[15]](#ch30-ref-15)。パスワードの有効期限は属性として保存されず、`pwdLastSet` にドメインの最長有効期間を足して計算します[[15]](#ch30-ref-15)。計算された期限は、構築属性の `msDS-UserPasswordExpiryTimeComputed` でも読めます[[61]](#ch30-ref-61)。

「次回ログオン時にパスワード変更が必要」は、`pwdLastSet` の値 0 で表されます。0 のとき、`userAccountControl` に「パスワードを無期限にする」フラグがなければ、ユーザーは次のログオンでパスワードを設定しなければなりません[[60]](#ch30-ref-60)。管理者がこの要求を外すには `pwdLastSet` に -1 を書き込みます。0 と -1 以外の値は、システムしか書き込めません[[16]](#ch30-ref-16)。

`pwdLastSet` の更新は、通常の複製より急いで伝えられることがあります。DC は、この属性が 0 にされたときと、通常のユーザー アカウントで（リセットではなく）変更によって値が変わったときに、緊急複製を始めます[[6]](#ch30-ref-6)。緊急複製では通常の通知遅延を待たずに同じサイトの DC へ更新が伝えられます（[第11章](11-replication-model.md#ch11-password)）。

さらに詳しく：[3.1 パスワード変更の複製と食い違い](#ch30-replication)

実機で確かめる：[4.10 「パスワードを変更できない」設定時の拒否 ACE を確認する](#ch30-observe-cannot-change-password-ace)、[4.4 pwdLastSet の切り替えによる有効期限計算値の変化を確認する](#ch30-observe-pwdlastset-zero-minusone)、[4.9 Kerberos パスワード変更ポート（TCP 464）の到達性と通信を確認する](#ch30-observe-kpasswd-464-pktmon)、[4.5 パスワードの変更とリセットの監査イベントを確認する](#ch30-observe-audit)

<a id="ch30-overview-policy" name="ch30-overview-policy"></a>
<a id="ch30-domain-policy" name="ch30-domain-policy"></a>

### 2.5 ドメインのパスワードポリシー

新しいパスワードを受け付けるかどうかは、ドメインのアカウントでは DC が判定します。判定に使う値は、ドメインのポリシーか、ユーザーに適用される PSO から取ります。ドメインのパスワードポリシーはドメインのルートにリンクした GPO からドメイン オブジェクトの属性へ取り込まれ、長さ・履歴・有効期間・複雑さの基準を決めます。

<a id="ch30-domain-policy-location" name="ch30-domain-policy-location"></a>

#### 2.5.1 ポリシーの値が置かれる場所

DC は、パスワードとロックアウトのポリシーを、ドメインのルートにリンクした GPO からだけ取ります。通常は Default Domain Policy です。[組織単位](../GLOSSARY.md#term-ou)（OU）にリンクした GPO の同じ設定は、その OU のコンピューターのローカル アカウントにだけ適用されます。この範囲の違いは[第47章](47-security-settings.md#ch47-account-policy-75e23ec)で詳しく説明しています。

GPO から取り込んだ値は、ドメイン オブジェクト（`domainDNS`）の属性になります。ドメインのパスワードの設定に当たる属性は、パスワードについての `minPwdLength`、`pwdHistoryLength`、`maxPwdAge`、`minPwdAge`、`pwdProperties` と、ロックアウトについての `lockoutThreshold`、`lockoutDuration`、`lockOutObservationWindow` です[[51]](#ch30-ref-51)。複雑さの要件と可逆暗号化の設定は、`pwdProperties` のビットで表されます[[7]](#ch30-ref-7)。

DC は、パスワードの変更とロックアウトの判定に、ユーザーごとに計算した「有効な値」を使います。計算の規則は MS-SAMR に定められています[[7]](#ch30-ref-7)。ユーザーに適用される PSO（`msDS-ResultantPSO` が示す PSO）があれば PSO の属性を使い、なければドメイン オブジェクトの属性を使います。

パスワードポリシーの設定値が置かれる2つの場所と、ユーザーに有効な値が決まる流れを[図30-8](#figure-30-passwords-secrets-08)に示します。

<a id="figure-30-passwords-secrets-08" name="figure-30-passwords-secrets-08"></a>

![図30-8 パスワード ポリシーの値が置かれる場所](../images/30-passwords-secrets-08.png)

**図30-8**　パスワード ポリシーの値が置かれる場所

[図30-8](#figure-30-passwords-secrets-08)のとおり、ユーザーに適用される PSO（`msDS-ResultantPSO` が示す PSO）の有無によって参照先の属性が切り替わります。適用される PSO が存在しなければ、ドメインルートにリンクされた GPO から取り込まれたドメイン オブジェクトの属性が使われます。一方、適用される PSO が存在すれば、Password Settings Container に置かれた PSO の属性が使われ、いずれの経路でも算出された有効な値がパスワード変更の検査とロックアウトの判定に適用されます。ただし可逆暗号化だけは例外で、ドメインの `pwdProperties` で可逆暗号化が有効なら、PSO が適用されるユーザーでも可逆暗号化で保存されます（[3.3.4節](#ch30-exposure-reversible)）[[7]](#ch30-ref-7)。

<a id="ch30-domain-policy-settings" name="ch30-domain-policy-settings"></a>

#### 2.5.2 各設定と既定値

ドメインのパスワードとロックアウトの設定は、グループポリシーの「Computer Configuration\Windows Settings\Security Settings\Account Policies」の下にあります[[19]](#ch30-ref-19)。既定値と、設定できる範囲は次のとおりです。

| 設定 | DC での既定 | 範囲 | 属性 |
| --- | --- | --- | --- |
| Enforce password history | 24 | 0〜24 | `pwdHistoryLength` |
| Maximum password age | 42日 | 0〜999日（0 は無期限） | `maxPwdAge` |
| Minimum password age | 1日 | 0〜998日 | `minPwdAge` |
| Minimum password length | 7文字 | 0〜14（緩和を有効にすると 0〜128） | `minPwdLength` |
| Password must meet complexity requirements | 有効 | 有効・無効 | `pwdProperties` |
| Store passwords using reversible encryption | 無効 | 有効・無効 | `pwdProperties` |
| Account lockout threshold | 0（ロックアウトしない） | 0〜999回 | `lockoutThreshold` |
| Account lockout duration | なし（しきい値を設定したときだけ意味を持つ） | 0〜99,999分（0 は管理者が解除するまで） | `lockoutDuration` |
| Reset account lockout counter after | なし（しきい値を設定したときだけ意味を持つ） | 1〜99,999分 | `lockOutObservationWindow` |

表の値の出典は[[17]](#ch30-ref-17)[[18]](#ch30-ref-18)[[20]](#ch30-ref-20)で、属性の対応は[[51]](#ch30-ref-51)です。しきい値（`lockoutThreshold`）が既定の `0` の間はロックアウト自体が起きないため期間と観測期間は判定に使われませんが、ドメイン オブジェクトの `lockoutDuration` と `lockOutObservationWindow` の属性にはあらかじめ値（たとえば `-6000000000`＝10分）が入っています（[2.5.3節](#ch30-observe-domain-policy)）。最長有効期間と最短有効期間には相互の制約があり、最長が 1〜999日のとき、最短はそれより短くなければなりません[[17]](#ch30-ref-17)。

Microsoft のセキュリティ ベースラインは、ロックアウトのしきい値として 10回を出発点に挙げています[[20]](#ch30-ref-20)。最小の長さについては、少なくとも 8文字を勧める説明があります[[18]](#ch30-ref-18)。どちらも環境の脅威と運用の負担で決める値で、資料も一律の正解とはしていません[[20]](#ch30-ref-20)。

<a id="ch30-observe-domain-policy" name="ch30-observe-domain-policy"></a>

#### 2.5.3 ドメインの既定のパスワードポリシーの表示

ドメインの既定のパスワードポリシーは、`Get-ADDefaultDomainPasswordPolicy` とドメイン オブジェクトの属性の両方から同じ値を読み取れます。ドメインコントローラー（コマンド例の `dc01`）または ActiveDirectory モジュールを導入した管理端末の PowerShell で実行してください。

```powershell
Get-ADDefaultDomainPasswordPolicy -Server dc01.ad.example.com

$domainDn = (Get-ADDomain -Server dc01.ad.example.com).DistinguishedName
Get-ADObject -Identity $domainDn -Server dc01.ad.example.com `
    -Properties minPwdLength, pwdHistoryLength, maxPwdAge, minPwdAge, pwdProperties,
                lockoutThreshold, lockoutDuration, lockOutObservationWindow |
    Format-List minPwdLength, pwdHistoryLength, maxPwdAge, minPwdAge, pwdProperties,
                lockoutThreshold, lockoutDuration, lockOutObservationWindow
```

<a id="ch30-screen-verify-25-01" name="ch30-screen-verify-25-01"></a>

![画面30-4 ドメインの既定のパスワードポリシーとドメインオブジェクトの属性](../images/captures/VERIFY-30-01.png)

**画面30-4**　ドメインの既定のパスワードポリシーとドメインオブジェクトの属性

ドメインコントローラー（コマンド例の `dc01`）で2つのコマンドを実行すると、[画面30-4](#ch30-screen-verify-25-01)のように表示されます。上段の `Get-ADDefaultDomainPasswordPolicy` では、`MinPasswordLength` が `7`、`PasswordHistoryCount` が `24`、`MaxPasswordAge` が `42.00:00:00`、`MinPasswordAge` が `1.00:00:00`、`ComplexityEnabled` が `True`、`LockoutThreshold` が `0` です。下段のドメイン オブジェクトの属性では、`minPwdLength` が `7`、`pwdHistoryLength` が `24`、`maxPwdAge` が `-36288000000000`、`minPwdAge` が `-864000000000`、`lockoutDuration` と `lockOutObservationWindow` がどちらも `-6000000000`、`pwdProperties` が `1` となっています。期間の属性は負の 100 ナノ秒単位で保存されており、`-864000000000` は 1日、`-36288000000000` は 42日、`-6000000000` は 10分に対応し（`lockoutThreshold` が `0` の間は使われません）、`pwdProperties` の `1` は複雑さの要件（`DOMAIN_PASSWORD_COMPLEX`）が有効なビットを示しています。コマンドレットが返す設定値と2.5.2節のドメイン オブジェクトの属性が、同じ値を別表現で示していることが分かります。

<a id="ch30-observe-net-accounts-domain" name="ch30-observe-net-accounts-domain"></a>

#### 2.5.4 クライアント端末でのドメインのアカウント ポリシーの表示

ActiveDirectory モジュールが入っていないクライアント端末でも、`net accounts /domain` でドメイン オブジェクトのパスワードとロックアウトの設定値を表示できます。

```powershell
net accounts /domain
```

<a id="ch30-screen-verify-25-15" name="ch30-screen-verify-25-15"></a>

![画面30-5 クライアント端末における net accounts /domain 出力](../images/captures/VERIFY-30-15.png)

**画面30-5**　クライアント端末における net accounts /domain 出力

クライアント端末で実行した[画面30-5](#ch30-screen-verify-25-15)では、要求がドメインの DC で処理され、`Minimum password age (days): 1`、`Maximum password age (days): 42`、`Minimum password length: 7`、`Length of password history maintained: 24`、`Lockout threshold: Never` が返っています。これらは[2.5.3節](#ch30-observe-domain-policy)のドメイン オブジェクトの属性と同じ値です。ただし `net accounts /domain` が返すのは常にドメイン全体の既定ポリシーだけであり、サインイン中のユーザーに PSO が適用されていてもここには反映されません（PSO の確認には[4.2節](#ch30-observe-pso)の `Get-ADUserResultantPasswordPolicy` を使ってください）。

<a id="ch30-domain-policy-complexity" name="ch30-domain-policy-complexity"></a>

#### 2.5.5 複雑さの要件

複雑さの要件を有効にすると、既定のパスワード フィルター（`Passfilt.dll`）が新しいパスワードを次の条件で検査します[[17]](#ch30-ref-17)[[70]](#ch30-ref-70)。

- アカウント名（`sAMAccountName`）の全体を含まない（`sAMAccountName` が 3文字未満のときはこの比較を行わない）
- フル ネーム（`displayName`）を区切り文字（カンマ、ピリオド、ハイフンまたはダッシュ、アンダースコア、空白、`#`、タブ）で区切ったトークンのうち、3文字以上の語を含まない（語の中の任意の部分文字列ではなく、区切られた語ごとに大文字・小文字を区別せず照合する）
- 6文字以上である
- 次の 5分類の文字のうち、3分類以上を含む：英大文字（A〜Z）、英小文字（a〜z）、10進数字（0〜9）、英数字以外の記号（`!`、`$`、`#`、`%` など）、大文字・小文字の区別を持たない Unicode 文字（漢字やひらがななど、アルファベット以外の言語の文字）

要件が検査されるのは、パスワードを作るときと変えるときです[[17]](#ch30-ref-17)。設定を有効にしても、すでに使われているパスワードは検査されません。強いパスワードの条件を満たしていても、辞書の語に数字と記号を足しただけのものは弱い、と Microsoft は説明しています[[1]](#ch30-ref-1)。辞書の語や組織の名前を拒否したいときは、[3.2節](#ch30-filters)のパスワード フィルターを加えてください。

<a id="ch30-domain-policy-length" name="ch30-domain-policy-length"></a>

#### 2.5.6 最小の長さの上限の緩和と監査

最小の長さは、従来は 14文字が上限でした。「Relax minimum password length limits」を有効にすると、最小の長さを 128文字まで設定できます。この設定が未定義か無効のときは、14文字までです[[17]](#ch30-ref-17)。「Relax minimum password length limits」による15文字以上への緩和は、Windows Server バージョン 2004（LTSC では Windows Server 2022）以降の DC と Windows 10 バージョン 2004／Windows 11 以降のクライアントで使えます[[72]](#ch30-ref-72)。ドメインで緩和を有効にするには、RODC を含むすべての DC が対応バージョンである必要があり、このポリシーを編集する管理端末も Windows 10 バージョン 2004 または Windows Server 2022 以降を使います[[72]](#ch30-ref-72)。Windows Server 2016（KB4601318 以降）および Windows Server 2019（KB4571748 以降）の DC は、緩和には対応せず、次の監査設定と 15文字以上のパスワードによる認証だけに対応します[[72]](#ch30-ref-72)。

14文字を超える値にすると、クライアント、サービス、アプリケーションとの互換に影響することがあります。Microsoft は、先に「Minimum password length audit」で影響を調べてから値を上げるよう勧めています[[17]](#ch30-ref-17)。監査の設定には 1〜128 を指定します。この値が最小の長さより大きく、新しいパスワードがこの値より短いときに、監査のイベント（`Directory-Services-SAM` の 16978）が記録されます[[17]](#ch30-ref-17)[[72]](#ch30-ref-72)。監査の値が最小の長さ以下なら、イベントは記録されません。

PSO の最小の長さ（`msDS-MinimumPasswordLength`）は、スキーマで 0〜255 の範囲と定義されています[[52]](#ch30-ref-52)。

<a id="ch30-domain-policy-history" name="ch30-domain-policy-history"></a>

#### 2.5.7 履歴と最短有効期間

履歴の設定は、同じパスワードを再び使えるまでに、いくつの新しいパスワードが必要かを決めます[[17]](#ch30-ref-17)。過去の NT ハッシュは `ntPwdHistory` に保存され、新しいパスワードはこの一覧と比べられます[[1]](#ch30-ref-1)。

履歴を有効に働かせるには、最短有効期間を 0 より大きくしてください。最短有効期間が 0 だと、利用者は続けて何度も変更し、履歴を一周させて元のパスワードに戻せるからです[[17]](#ch30-ref-17)。

さらに詳しく：[2.6 きめ細かいパスワードポリシー](#ch30-fgpp)、[3.7 設定値・既定値・上限の一覧](#ch30-values)

<a id="ch30-fgpp" name="ch30-fgpp"></a>

### 2.6 きめ細かいパスワードポリシー

ドメインのポリシーは、ドメインのすべてのアカウントに同じ値を使います。特権アカウントにだけ厳しい設定を使いたいときは、きめ細かいパスワードポリシー（Fine-Grained Password Policy）を使います。ほかのデータ ソースとパスワードを同期するアカウントに、特別なポリシーを使う場合も同じです[[1]](#ch30-ref-1)。

<a id="ch30-fgpp-objects" name="ch30-fgpp-objects"></a>

#### 2.6.1 PSO の保存先と適用先

きめ細かいパスワードポリシーは、PSO（クラス `msDS-PasswordSettings`）として、ドメインの System コンテナーの下にある Password Settings Container に保存されます[[1]](#ch30-ref-1)[[21]](#ch30-ref-21)。GPO ではないので、[ポリシーの結果セット](../GLOSSARY.md#term-rsop)（RSoP）には表れません（[第47章](47-security-settings.md#ch47-account-policy-88a0b2a)）。

PSO を適用できるのは、ユーザー オブジェクト（inetOrgPerson を含む）とグローバル セキュリティ グループだけで、OU には直接適用できません[[19]](#ch30-ref-19)。OU のユーザーにまとめて適用したいときは、OU に対応するグローバル グループ（シャドウ グループ）を作り、そのグループに PSO を適用します。ユーザーを別の OU へ移したら、グループの所属も直す必要があります[[19]](#ch30-ref-19)。PSO には、Kerberos を除くドメインのポリシーのすべての設定とロックアウトの設定を、全部指定します[[19]](#ch30-ref-19)。既定では Domain Admins だけが PSO を設定でき、ほかの主体に委任することもできます[[21]](#ch30-ref-21)。

PSO の主な属性と、対応するドメイン オブジェクトの属性は次のとおりです[[7]](#ch30-ref-7)[[8]](#ch30-ref-8)。

| PSO の属性 | 意味 | ドメイン オブジェクトの属性 |
| --- | --- | --- |
| `msDS-PasswordSettingsPrecedence` | 優先順位（小さいほど優先） | なし |
| `msDS-MinimumPasswordLength` | 最小の長さ | `minPwdLength` |
| `msDS-PasswordHistoryLength` | 履歴の数 | `pwdHistoryLength` |
| `msDS-PasswordComplexityEnabled` | 複雑さの要件 | `pwdProperties` |
| `msDS-PasswordReversibleEncryptionEnabled` | 可逆暗号化 | `pwdProperties` |
| `msDS-MinimumPasswordAge`、`msDS-MaximumPasswordAge` | 最短と最長の有効期間 | `minPwdAge`、`maxPwdAge` |
| `msDS-LockoutThreshold` | ロックアウトのしきい値 | `lockoutThreshold` |
| `msDS-LockoutObservationWindow` | 観測期間 | `lockOutObservationWindow` |
| `msDS-LockoutDuration` | ロックアウト期間 | `lockoutDuration` |

適用先は PSO の `msDS-PSOAppliesTo` に書きます。ユーザーやグループの側からは、バックリンクの `msDS-PSOApplied` で見えます[[8]](#ch30-ref-8)。

きめ細かいパスワードポリシーは Windows Server 2008 で導入されました[[19]](#ch30-ref-19)。管理センターと PowerShell で作る現行の手順は、ドメインの機能レベルが Windows Server 2012 以上であることを前提にしています[[21]](#ch30-ref-21)。

<a id="ch30-fgpp-resultant" name="ch30-fgpp-resultant"></a>

#### 2.6.2 ユーザーに適用される PSO の決まり方

ユーザーに適用される PSO は1つで、構築属性の `msDS-ResultantPSO` が示します。DC は、この属性を読むたびに次の手順で値を作ります[[8]](#ch30-ref-8)。

1. ドメインの機能レベルが Windows Server 2008 以上であり、対象が `user` クラスの通常アカウント（`userAccountControl` に通常アカウントのビットがあるもの）であるかを確かめます。この条件を満たさない場合は、値なしになります。[相対識別子](../GLOSSARY.md#term-rid)（RID）が `krbtgt` の RID（`DOMAIN_USER_RID_KRBTGT`）と等しいアカウントと、`msDS-SecondaryKrbTgtNumber` に値がある RODC の `krbtgt` も、値なしになります。
2. ユーザーに直接適用された PSO（`msDS-PSOApplied`）を集めます。
3. 直接の PSO がなければ、ユーザーが属する、そのドメインのグローバル グループに適用された PSO を集めます。
4. 集めた PSO を `msDS-PasswordSettingsPrecedence` の小さい順に並べ、同じ値なら [`objectGUID`](../GLOSSARY.md#term-object-guid) の小さい順にして、先頭を選びます。

手順1から、コンピューター アカウントには PSO が適用されないことが分かります。コンピューターの `userAccountControl` には、通常のアカウントのビットがないからです。krbtgt を除く規則は、Windows Server 2016 以前では強制されません[[8]](#ch30-ref-8)。

ユーザーに適用される PSO を決定する分岐条件を[図30-9](#figure-30-passwords-secrets-09)に示します。

<a id="figure-30-passwords-secrets-09" name="figure-30-passwords-secrets-09"></a>

![図30-9 ユーザーに効く PSO を選ぶ手順](../images/30-passwords-secrets-09.png)

**図30-9**　ユーザーに効く PSO を選ぶ手順

[図30-9](#figure-30-passwords-secrets-09)のとおり、まず通常のユーザー アカウントでなければ PSO は適用されず、ドメインのポリシーが適用されます。通常のユーザーについては、直接割り当てられた PSO があればその中から選び、なければ所属するグローバル グループに割り当てられた PSO の中から選びます。直接の PSO とグループの PSO の両方があっても比較されるのは直接の PSO だけで、グループの PSO は参照されません。候補が複数ある場合は優先順位の値が最小のもの、同値なら `objectGUID` が小さいものが選ばれ、該当する PSO が1つもなければドメインのポリシーが適用されます。Active Directory 管理センターで同じ結果を確認する方法は[第47章](47-security-settings.md#ch47-account-policy-88a0b2a)にあります。

さらに詳しく：[3.7 設定値・既定値・上限の一覧](#ch30-values)
実機で確かめる：[4.2 ユーザーに適用される PSO を確認する](#ch30-observe-pso)

<a id="ch30-lockout" name="ch30-lockout"></a>

### 2.7 アカウントのロックアウト

ロックアウトは、誤ったパスワードが短い間に続いたとき、そのアカウントをしばらく使えなくする仕組みです。総当たりの推測を遅らせる一方で、だれでも他人のアカウントを止められるという弱点も持ちます。ロックアウトはしきい値・観測期間・ロックアウト期間の3つの設定で決まり、失敗回数は DC ごとに別々に数えられます。

<a id="ch30-lockout-settings" name="ch30-lockout-settings"></a>

#### 2.7.1 ロックアウトの3つの設定

ロックアウトは、次の3つの設定で決まります[[17]](#ch30-ref-17)。

- しきい値：観測期間のうちに何回失敗したらロックアウトするか。0 ならロックアウトしません。
- 観測期間（Reset account lockout counter after）：最後の失敗からこの時間がたつと、失敗の回数が 0 に戻ります。
- ロックアウト期間：ロックアウトしたアカウントが自動で解除されるまでの時間。0 なら、管理者が解除するまでロックアウトしたままです。

しきい値を設定するとき、ロックアウト期間は観測期間以上でなければなりません[[17]](#ch30-ref-17)[[20]](#ch30-ref-20)。

誤ったパスワードの試行回数とアカウントのロックアウト状態が時間とともに変化する様子を[図30-10](#figure-30-passwords-secrets-10)に示します。

<a id="figure-30-passwords-secrets-10" name="figure-30-passwords-secrets-10"></a>

![図30-10 失敗の回数とロックアウトの状態の移り変わり](../images/30-passwords-secrets-10.png)

**図30-10**　失敗の回数とロックアウトの状態の移り変わり

[図30-10](#figure-30-passwords-secrets-10)は、しきい値を 3回とした例で失敗回数とアカウント状態の移り変わりを表したものです。①②③と誤ったパスワードの試行が続いてしきい値に達するとアカウントはロックアウトへ移り、ロックアウト期間が過ぎた④で再び使用可能になります。ロックアウト期間は観測期間以上に設定されるため、④の時点で最後の失敗から観測期間も経過しており、その後の失敗は再び 1回目から数え直されます。なお、③に達する前に観測期間が過ぎた場合も失敗回数は 0 に戻り、ロックアウトは起きません。

ロックアウトの設定には、次の注意点があります[[20]](#ch30-ref-20)。

- しきい値を設定すると、アカウント名を知っているだけで、だれでもそのアカウントをロックアウトさせられます。
- ロックされた端末の解除で誤ったパスワードを入れた場合も、失敗に数えられます。
- 暗号化の種類の交渉のために、Kerberos が自動で試行をやり直し、その分が回数に数えられることがあります。
- 盗まれたハッシュをオフラインで解析する攻撃は、この設定では防げません。

<a id="ch30-lockout-counting" name="ch30-lockout-counting"></a>

#### 2.7.2 DC ごとに数える失敗

誤ったパスワードの回数は `badPwdCount`、最後に誤った時刻は `badPasswordTime` に記録されます。どちらも複製されない属性で、DC ごとに別々に保持されます[[15]](#ch30-ref-15)[[22]](#ch30-ref-22)。`badPwdCount` は、ユーザーがその DC でログオンに成功すると、その DC で 0 に戻ります[[22]](#ch30-ref-22)。

このため、1台の DC で読んだ値は、その DC が受けた失敗しか表しません。ドメイン全体の失敗回数を知るには全 DC の `badPwdCount` を合計し、最後の失敗時刻を知るには全 DC の `badPasswordTime` のうち最も新しい値を使います[[15]](#ch30-ref-15)。

一方、ロックアウトの状態を表す `lockoutTime` は複製される属性です。アカウントがロックアウトして `lockoutTime` が更新されると、DC は緊急複製を始め、通知の待ち時間を省いて同じサイトの複製パートナーへすぐに変更を知らせます[[6]](#ch30-ref-6)[[69]](#ch30-ref-69)。サイト間の複製では、[サイトリンク](../GLOSSARY.md#term-site-link)で変更通知を有効にしていない限り通常の複製スケジュールに従います（[第11章](11-replication-model.md#ch11-urgent)）[[69]](#ch30-ref-69)。

複製されない失敗回数と、緊急複製されるロックアウト状態が DC 間でどう扱われるかを[図30-11](#figure-30-passwords-secrets-11)に示します。

<a id="figure-30-passwords-secrets-11" name="figure-30-passwords-secrets-11"></a>

![図30-11 DC ごとの失敗の回数と複製されるロックアウトの状態](../images/30-passwords-secrets-11.png)

**図30-11**　DC ごとの失敗の回数と複製されるロックアウトの状態

[図30-11](#figure-30-passwords-secrets-11)が表すのは、各 DC にとどまる属性と全 DC へ複製される属性の違いです。`badPwdCount` と `badPasswordTime` は各 DC が独立して保持する属性であり、DC 間で複製されません。これに対して `lockoutTime` は複製される属性であり、ロックアウトが発生して時刻が書き込まれると、緊急複製によって同じサイトの複製パートナーへ待ち時間なしで通知されます（サイト間はサイトリンクの通知設定と複製スケジュールに従います）。そのため、ドメイン全体の失敗回数を知るには全 DC の `badPwdCount` を合計し、最後の失敗時刻は全 DC の `badPasswordTime` の最大値を求めます。

<a id="ch30-observe-badpwdcount-nonrepl" name="ch30-observe-badpwdcount-nonrepl"></a>

#### 2.7.3 スキーマ上の badPwdCount の非複製フラグの表示

スキーマ定義の `systemFlags` では、`badPwdCount` に非複製ビット（`0x1`、`FLAG_ATTR_NOT_REPLICATED`）が立っており、`unicodePwd` や `lockoutTime` とは複製属性の扱いが異なります（[2.2.4節](#ch30-ad-storage-access)）。ドメインコントローラー（コマンド例の `dc01`）またはリモート サーバー管理ツール（RSAT）を導入した管理端末の PowerShell でスキーマ定義と複数 DC の現在値を表示できます。

```powershell
$sch = (Get-ADRootDSE -Server dc01.ad.example.com).schemaNamingContext
Get-ADObject -SearchBase $sch -Server dc01.ad.example.com `
    -LDAPFilter '(|(lDAPDisplayName=badPwdCount)(lDAPDisplayName=lockoutTime)(lDAPDisplayName=unicodePwd))' `
    -Properties lDAPDisplayName, systemFlags, searchFlags |
    Select-Object lDAPDisplayName, systemFlags,
        @{ n = 'NonRepl'; e = { [bool]($_.systemFlags -band 1) } } |
    Format-Table -AutoSize

'dc01.ad.example.com', 'dc02.ad.example.com', 'dc03.ad.example.com' | ForEach-Object {
    $u = Get-ADUser -Identity 'Administrator' -Server $_ -Properties badPwdCount, lockoutTime
    [pscustomobject]@{
        DC          = $_
        badPwdCount = $u.badPwdCount
        lockoutTime = $u.lockoutTime
    }
} | Format-Table -AutoSize
```

<a id="ch30-screen-verify-25-10" name="ch30-screen-verify-25-10"></a>

![画面30-6 badPwdCount・lockoutTime・unicodePwd の systemFlags と DC 間の現在値比較](../images/captures/VERIFY-30-10.png)

**画面30-6**　badPwdCount・lockoutTime・unicodePwd の systemFlags と DC 間の現在値比較

[画面30-6](#ch30-screen-verify-25-10)の上段では、`unicodePwd` と `lockoutTime` の `systemFlags` が `16`（`0x10`、基本スキーマ属性）で `NonRepl`（最下位ビット `0x1` の判定）が `False` であるのに対し、`badPwdCount` は `17`（`0x10 + 0x1`）で `NonRepl` が `True` になっています。下段で複数の DC から同じ `Administrator` アカウントを照会すると、`badPwdCount` が認証を受けた DC だけ `0` で、一度も失敗や検証を記録していないほかの DC では未設定（空欄）になっており、スキーマ定義どおり DC ごとに別々に持つことが分かります。

<a id="ch30-lockout-pdc" name="ch30-lockout-pdc"></a>

#### 2.7.4 PDC エミュレーターへの転送

DC は、手元の値ではパスワードが一致しないとき、すぐには失敗を返しません。既定では、PDC エミュレーターに同じ認証を問い合わせます。PDC エミュレーターで正しければ認証は成功し、問い合わせた DC は変更の複製を受け取ります[[23]](#ch30-ref-23)。パスワードの変更は PDC エミュレーターへすぐに知らされる（[3.1.1節](#ch30-replication-notify)）ので、変更の直後でも、別の DC で新しいパスワードを使って認証できます。

この問い合わせは、レジストリの `HKLM\System\CurrentControlSet\Services\Netlogon\Parameters` にある `AvoidPdcOnWan`（REG_DWORD）で抑えられます。既定では値がなく、0 と同じ扱いです[[23]](#ch30-ref-23)。1 にすると、PDC エミュレーターが別のサイトにあるときに問い合わせません。その場合、DC は手元の古い値で判定して失敗を返します[[23]](#ch30-ref-23)。PDC エミュレーターが同じサイトにあるときは、この値は使われません[[23]](#ch30-ref-23)。

ネットワークの障害などで PDC エミュレーターに届かないときも、問い合わせは行われず、認証は失敗します。このときエラーは記録されません[[23]](#ch30-ref-23)。コンピューター アカウントでは、PDC エミュレーターへの問い合わせは行われません。コンピューターは、認証に失敗すると1つ前のパスワードでやり直します[[23]](#ch30-ref-23)。

手元のパスワードと一致しない認証を受けた DC が、PDC エミュレーターへ問い合わせるかどうかの分岐と結果を[図30-12](#figure-30-passwords-secrets-12)に示します。

<a id="figure-30-passwords-secrets-12" name="figure-30-passwords-secrets-12"></a>

![図30-12 誤ったパスワードを PDC エミュレーターで確かめる流れ](../images/30-passwords-secrets-12.png)

**図30-12**　誤ったパスワードを PDC エミュレーターで確かめる流れ

[図30-12](#figure-30-passwords-secrets-12)の判定の流れでは、受け付けた DC が手元の値で一致を確認できればその場で認証に成功します。一致しなかった場合は、既定では PDC エミュレーターへ問い合わせて最新の値と照合します。ただし、PDC エミュレーターが別サイトにあって `AvoidPdcOnWan` が 1 に設定されている場合や、PDC エミュレーターへ到達できない場合は問い合わせを行わず、手元の値だけで認証失敗と判定します。PDC エミュレーターへ負荷が集まる仕組みは[第14章](14-operations-masters.md#ch14-pdc-emulator-971d702)で説明しています。

<a id="ch30-lockout-state" name="ch30-lockout-state"></a>

#### 2.7.5 ロックアウトの状態と解除

ロックアウトしたアカウントは、`lockoutTime` にその時刻が入ります。値が 0 なら、そのアカウントは現在ロックアウトしていません[[62]](#ch30-ref-62)。逆に、0 でないからといって、ロックアウトしているとは限りません。この値は、ロックアウト期間が過ぎた後も、次にログオンに成功するまでは元に戻らないからです[[62]](#ch30-ref-62)。現在ロックアウトしているかは、`lockoutTime` にロックアウト期間を足して現在の時刻と比べて判定します[[62]](#ch30-ref-62)。計算属性の `msDS-User-Account-Control-Computed` も、現在のロックアウトを UF_LOCKOUT（0x0010）のビットで表します[[68]](#ch30-ref-68)。この計算属性は[第34章](34-security-principals.md#ch34-user-accounts-b115c0f)で説明しています。

`lockoutTime` が 0 にされると、`badPwdCount` も 0 に戻ります[[58]](#ch30-ref-58)。管理者による解除には `Unlock-ADAccount` が使えますが、RODC に対しては動作しないため `-Server` などで書き込み可能な DC を指定してください[[63]](#ch30-ref-63)。

ロックアウトの発生と解除は、Security ログの 4740（ユーザー アカウントがロックアウトされた）と 4767（ロックアウトが解除された）に記録されます。どちらも「Audit User Account Management」の監査で記録されます[[59]](#ch30-ref-59)。繰り返すロックアウトの発信元を、4740 と [Netlogon](../GLOSSARY.md#term-netlogon) のログからたどる手順は[第70章](70-troubleshooting-diagnostics.md#ch70-lockout-source-3544178)にあります。

<a id="ch30-observe-lockout-policy-uac-computed" name="ch30-observe-lockout-policy-uac-computed"></a>

#### 2.7.6 ロックアウト設定と計算属性 msDS-User-Account-Control-Computed の表示

ドメインの既定のロックアウト設定と、現在ロックアウト中かどうかを判定する計算属性 `msDS-User-Account-Control-Computed` は、ドメインコントローラー（コマンド例の `dc01`）または RSAT を導入した管理端末の PowerShell で表示できます。

```powershell
Get-ADDefaultDomainPasswordPolicy -Server dc01.ad.example.com |
    Select-Object LockoutThreshold, LockoutDuration, LockoutObservationWindow,
                  MinPasswordLength, MaxPasswordAge |
    Format-List

Get-ADUser -Identity 'Administrator' -Server dc01.ad.example.com `
    -Properties 'msDS-User-Account-Control-Computed', lockoutTime |
    Format-List SamAccountName, lockoutTime, 'msDS-User-Account-Control-Computed'
```

<a id="ch30-screen-verify-25-14" name="ch30-screen-verify-25-14"></a>

![画面30-7 Get-ADDefaultDomainPasswordPolicy と msDS-User-Account-Control-Computed の確認](../images/captures/VERIFY-30-14.png)

**画面30-7**　Get-ADDefaultDomainPasswordPolicy と msDS-User-Account-Control-Computed の確認

[画面30-7](#ch30-screen-verify-25-14)の上段では、`LockoutThreshold` が既定の `0`（ロックアウト無効）でありながら、`LockoutDuration` と `LockoutObservationWindow` には `00:10:00` が入っています（しきい値を `1` 以上にしたときからこの期間が使われます）。下段では `lockoutTime` が未設定で、`msDS-User-Account-Control-Computed` が `0` になっています。ロックアウト期間が過ぎて自動解除されたあとも `lockoutTime` 自体は次のログオン成功まで `0` に戻らないことがあるため、現在ロックアウト中かどうかをスクリプトから確実に判定するときは、`msDS-User-Account-Control-Computed` に `UF_LOCKOUT`（`0x0010`＝`16`）のビットが含まれるか（または PowerShell の `LockedOut` プロパティ）を確認してください。

<a id="ch30-lockout-rodc" name="ch30-lockout-rodc"></a>

#### 2.7.7 RODC が受けた認証

RODC が誤ったパスワードの認証を受けると、その要求をハブの書き込み可能な DC へ送ります。ハブの DC は、さらに PDC エミュレーターへ送ります[[23]](#ch30-ref-23)。PDC エミュレーターで正しければ、認証は成功します。RODC がそのユーザーのパスワードのキャッシュを許されている場合は、ハブの書き込み可能な DC を経てキャッシュが更新されます（[3.1.3節](#ch30-replication-rodc)）。

さらに詳しく：[3.1 パスワード変更の複製と食い違い](#ch30-replication)

実機で確かめる：[4.11 DC ごとの失敗の回数とロックアウトの状態を確認する](#ch30-observe-bad-password)、[4.12 試験用のユーザーでロックアウトを確認する](#ch30-observe-lockout-test)

<a id="ch30-observations" name="ch30-observations"></a>

### 2.8 状態の確認に使う値とコマンド

パスワードの障害を調べるときは、DC ごとに違う値と全 DC で同じになる値が混じっているため、どの DC のどの値を読んだかを記録に残してください。

| 値・記録 | 何を示すか | 確認する方法 | 説明と実例 |
| --- | --- | --- | --- |
| `pwdLastSet` | 最後にパスワードを設定した時刻。0 は次回ログオン時の変更が必要 | `Get-ADUser -Properties pwdLastSet` | [2.4.7](#ch30-change-reset-pwdlastset)、[4.4](#ch30-observe-pwdlastset-zero-minusone) |
| `msDS-ResultantPSO` | ユーザーに適用される PSO。値がなければドメインのポリシー | `Get-ADUserResultantPasswordPolicy` | [2.6.2](#ch30-fgpp-resultant)、[4.2](#ch30-observe-pso) |
| `badPwdCount`、`badPasswordTime` | その DC が数えた失敗の回数と最後の時刻。複製されない | DC ごとに `Get-ADUser -Server` | [2.7.2](#ch30-lockout-counting)、[2.7.3](#ch30-observe-badpwdcount-nonrepl)、[4.11](#ch30-observe-bad-password) |
| `lockoutTime` | ロックアウトした時刻。0 なら解除済み | `Get-ADUser -Properties lockoutTime, LockedOut` | [2.7.5](#ch30-lockout-state)、[2.7.6](#ch30-observe-lockout-policy-uac-computed)、[4.12](#ch30-observe-lockout-test) |
| パスワードの属性の複製メタデータ | `unicodePwd` などの変更がどの DC で起き、どこまで届いたか（LDAP では値は読めない） | `repadmin /showobjmeta` | [2.2.4](#ch30-ad-storage-access)、[4.3](#ch30-observe-metadata) |
| 複製の拡張権限の ACL | ドメイン ルートで資格情報の複製を許された主体 | `Get-Acl`（ドメイン ルート） | [2.2.5](#ch30-observe-replication-rights)、[3.3.2](#ch30-exposure-replication-rights) |
| Security ログの 4723、4724、4740 | 変更の試み、リセットの試み、ロックアウト | イベント ビューアー（DC の `Security` ログ） | [3.3.5](#ch30-exposure-audit)、[4.5](#ch30-observe-audit)、[4.12](#ch30-observe-lockout-test) |
| Directory Service ログの 3035〜3038 | PDC エミュレーターへの通知の成否 | イベント ビューアー（3035 と 3037 は診断ログの設定が必要） | [3.1.1](#ch30-replication-notify)、[4.6](#ch30-observe-pdc-notify) |

`badPwdCount` のような DC 固有の値と、`unicodePwd` や `lockoutTime` のような複製される値を混同しないよう、取得時は対象 DC を明示して読み比べてください。

さらに詳しく：[3.1 パスワード変更の複製と食い違い](#ch30-replication)、[3.3.5 監査で見る記録](#ch30-exposure-audit)

<a id="ch30-details" name="ch30-details"></a>

## 3. 詳細：複製、パスワード フィルター、秘密の保護を支える内部構造と詳細

パスワードの変更は、受け付けた DC から PDC エミュレーターへの即時通知と通常の複製で各 DC へ伝わります。複製の遅れや RODC の有無によって、直後の認証結果に差が生じることがあります。変更を受け入れるかどうかは、DC に登録されたパスワード フィルターと Microsoft Entra Password Protection が検査します。導出された秘密は、複製の権限、バックアップ、端末のメモリーから漏れる可能性があります。人以外のアカウントや、クラウドへのハッシュ同期も、保護の範囲に含めて管理します。

<a id="ch30-replication" name="ch30-replication"></a>

### 3.1 パスワード変更の複製と食い違い

前提：[2.4 パスワードの変更とリセット](#ch30-change-reset)、[2.7.4 PDC エミュレーターへの転送](#ch30-lockout-pdc)

<a id="ch30-replication-notify" name="ch30-replication-notify"></a>

#### 3.1.1 PDC エミュレーターへの通知

書き込み可能な DC は、パスワードの変更かリセットを受け付けると、まず自分のデータベースに書き込みます。続いて、Netlogon の RPC で、PDC エミュレーターへその変更をすぐに送ります[[23]](#ch30-ref-23)。そのあと、受け付けた DC と PDC エミュレーターの両方が、通常のディレクトリの複製で新しい値を相手に送ります[[23]](#ch30-ref-23)。

2つの DC から同じ変更が届いた DC では、通常の競合の解決が行われます。属性のバージョンは同じで、PDC エミュレーターの書き込みの時刻が少し古いので、最初に受け付けた DC の値が残ります。どちらも同じ新しいパスワードを書き込んでいるので、結果は変わりません[[23]](#ch30-ref-23)。

PDC エミュレーターへの通知が行われない場合もあります[[23]](#ch30-ref-23)。

- `AvoidPdcOnWan` が 1 で、PDC エミュレーターが別のサイトにあるとき。PDC エミュレーターは通常の複製で変更を受け取ります。
- ネットワークの障害などで送れないとき。エラーは記録されず、通常の複製に任されます。
- RODC が変更を受けたとき。RODC は変更を自分では書き込まず、ハブの書き込み可能な DC へ転送します。ハブの DC が、最初に受け付けた DC として振る舞います。

Windows Server 2022 からは、この通知の成否を Directory Service ログで追えるようになりました[[23]](#ch30-ref-23)。

| イベント | 記録する DC | 意味 |
| --- | --- | --- |
| 3035 | PDC エミュレーター | 通知を受けて処理した（情報） |
| 3036 | PDC エミュレーター | 通知の処理に失敗した（警告） |
| 3037 | 通知を送った DC | PDC エミュレーターへ通知を送った（情報） |
| 3038 | 通知を送った DC | 通知を送れなかった（警告） |

表の出典は[[23]](#ch30-ref-23)です。3035 と 3037 は、`HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` の「27 PDC Password Update Notifications」の診断レベルを 4 にしたときに記録されます[[23]](#ch30-ref-23)。3038 のエラー コード c0000225（STATUS_NOT_FOUND）は、受け付けた DC で作ったばかりのユーザーに、PDC エミュレーターへの複製が済む前にパスワードを設定したときに想定される結果です[[23]](#ch30-ref-23)。Windows Server 2022 以降の PDC エミュレーターが、Windows Server 2019 以前の DC からの通知で 3036 とエラー 8440 を記録することもあります。これは、その DC で作ったばかりのユーザーがまだ PDC エミュレーターに複製されていない場合で、通知を送る DC を 2022 以降にすると起きなくなります[[23]](#ch30-ref-23)。

パスワード変更を受け付けた DC から、PDC エミュレーターへの即時通知とほかの DC への通常複製が進む順序を[図30-13](#figure-30-passwords-secrets-13)に示します。

<a id="figure-30-passwords-secrets-13" name="figure-30-passwords-secrets-13"></a>

![図30-13 パスワードの変更の通知と複製](../images/30-passwords-secrets-13.png)

**図30-13**　パスワードの変更の通知と複製

[図30-13](#figure-30-passwords-secrets-13)のとおり、パスワード変更を受け付けた DC はローカルへの書き込みに続けて、①で PDC エミュレーターへ即座に通知します。このとき PDC エミュレーターはイベント 3035、変更を受け付けた DC はイベント 3037 を記録します。続いて②でほかの DC へ通常の複製が進みます。ほかの DC には PDC エミュレーターからも同じ変更が届きますが、競合解決の仕組みによって1つの値に収束します。通知が届かなかった場合、PDC エミュレーターも通常の複製を待つことになり、その間に別の DC で新しいパスワードが拒否される流れは[2.7.4節](#ch30-lockout-pdc)と[第14章](14-operations-masters.md#ch14-pdc-emulator-971d702)で扱っています。

<a id="ch30-replication-mustchange" name="ch30-replication-mustchange"></a>

#### 3.1.2 次回ログオン時の変更と複製の遅れ

PDC エミュレーターへの問い合わせがあっても、複製の遅れで失敗する操作があります。管理者がパスワードをリセットし、「次回ログオン時にパスワード変更が必要」を設定した場合です[[24]](#ch30-ref-24)。リセットは PDC エミュレーターで行われることが多く、利用者は別のサイトの DC でログオンすることがあります。

パスワードのリセット直後に利用者が次回ログオン時の変更を試みて失敗する流れを、[図30-14](#figure-30-passwords-secrets-14)に示します[[24]](#ch30-ref-24)。

<a id="figure-30-passwords-secrets-14" name="figure-30-passwords-secrets-14"></a>

![図30-14 リセットの直後にパスワードの変更が失敗する順序](../images/30-passwords-secrets-14.png)

**図30-14**　リセットの直後にパスワードの変更が失敗する順序

[図30-14](#figure-30-passwords-secrets-14)は、PDC エミュレーターで管理者がパスワード 1 をパスワード 2 へリセットした直後の動きです。①で利用者が新しいパスワード 2 を入力すると、利用者のサイトにある DC はまだパスワード 1 しか知らないため、②で PDC エミュレーターへ認証を転送します。③で PDC エミュレーターが成功とパスワード変更の要求を返し、④で端末が新しいパスワードの入力を促します。しかし⑤で利用者が古いパスワードとしてパスワード 2 を送信すると、サイトの DC は手元に残っているパスワード 1 と照合して変更を拒否します。パスワード 2 がサイトの DC へ複製された後であれば、同じ操作は成功します[[24]](#ch30-ref-24)。

この失敗を避けるには、利用者がログオンするサイトの DC でリセットしてください。Active Directory ユーザーとコンピューターでは、「Connect to Domain Controller」でそのサイトの DC に接続してから操作できます[[24]](#ch30-ref-24)。

<a id="ch30-replication-rodc" name="ch30-replication-rodc"></a>

#### 3.1.3 RODC とパスワードのキャッシュ

RODC が保存するユーザーとコンピューターのパスワードは、パスワード複製ポリシー（PRP）で許したアカウントのものだけです（RODC 自身のアカウントと専用の `krbtgt_<番号>` を除く）。Allowed RODC Password Replication Group には既定でメンバーがいないので、新しい RODC はユーザーの資格情報をキャッシュしません[[26]](#ch30-ref-26)。Denied RODC Password Replication Group には特権の高いアカウントとグループが入っていて、Allowed のグループより優先されます[[26]](#ch30-ref-26)。PRP の属性と、実際にキャッシュされた秘密の確かめ方は[第24章](24-installation-promotion.md#ch24-staged-rodc-66dac66)と[第73章](73-hybrid-identity-entra-connect.md#ch73-kerberos-privileged-scope)にあります。

RODC で認証が誤ったパスワードで失敗すると、RODC はハブの DC へ、ハブの DC は PDC エミュレーターへ要求を送ります。PDC エミュレーターで正しければ認証は成功します[[23]](#ch30-ref-23)。RODC がそのユーザーのパスワードをキャッシュしてよい場合は、ハブの DC にパスワードの複製を求めます。ところが、ハブの DC もまだ古いパスワードしか持っていないことがあります。RODC が新しいパスワードを得るのは通常の複製の後で、それまでは認証のたびにハブの DC か PDC エミュレーターが必要です[[23]](#ch30-ref-23)。

RODC が受けた認証がハブの DC と PDC エミュレーターへ転送され、その後キャッシュが更新されるまでの流れを[図30-15](#figure-30-passwords-secrets-15)に示します。

<a id="figure-30-passwords-secrets-15" name="figure-30-passwords-secrets-15"></a>

![図30-15 RODC が受けた認証とパスワードのキャッシュ](../images/30-passwords-secrets-15.png)

**図30-15**　RODC が受けた認証とパスワードのキャッシュ

[図30-15](#figure-30-passwords-secrets-15)から読み取れるように、RODC で一致しない認証要求が発生すると、①②の順でハブの書き込み可能な DC を経由して PDC エミュレーターへ転送され、③④で成功の応答が逆向きに戻ります。その後、PRP でキャッシュが許可されているユーザーについては、⑤で RODC がハブの DC へパスワードの複製を要求します。ただしハブの DC 自身がまだ古い値しか持っていない間は RODC も新しいパスワードを受け取れず、通常の複製でハブの DC が更新されるまで①から④の転送が続きます。PRP で許可されていないユーザーでは⑤の複製要求は起きず、認証のたびに転送されます。

RODC が秘密を受け取る仕組みには、PRP のほかに、Replicating Directory Changes All の権利があります。この権利を与えられた RODC は、書き込み可能な DC と同じように、PRP に関係なくすべてのパスワードを複製します[[25]](#ch30-ref-25)。この権利は、Enterprise Read-only Domain Controllers グループや RODC のオブジェクトに、直接か別のグループを通して与えられていることがあります。`repadmin /prp` の結果と、管理ツールに表示されるキャッシュ済みのアカウントが食い違うときは、RODC や所属グループにこの権利が付いていないかを確かめてください[[25]](#ch30-ref-25)。

<a id="ch30-replication-oldpassword" name="ch30-replication-oldpassword"></a>

#### 3.1.4 変更の直後に使える古いパスワード

ドメインのユーザーが NTLM でパスワードの変更に成功した後も、既定では 5分間、変更前のパスワードで NTLM のネットワーク アクセスができます[[48]](#ch30-ref-48)。この動作は、DC に有効なパスワード ポリシー（ドメインのポリシーか PSO）の履歴が 2 以上のときだけ起きます[[48]](#ch30-ref-48)。複数のコンピューターで動くサービス アカウントが、変更が伝わるまで動き続けられるようにするための動作です。適用される条件、期間の変え方、パスワードが漏れたときの対処は[第32章 3.7節](32-ntlm-authentication.md#ch32-old-password)で扱い、DC のレジストリの確認は[第32章 3.7.1節](32-ntlm-authentication.md#ch32-observe-old-password-period-lm)にあります。

実機で確かめる：[4.3 パスワードの属性の複製メタデータを確認する](#ch30-observe-metadata)、[4.6 PDC エミュレーターへの通知の記録を確認する](#ch30-observe-pdc-notify)

<a id="ch30-filters" name="ch30-filters"></a>

### 3.2 パスワード フィルターと Microsoft Entra Password Protection

前提：[2.5 ドメインのパスワードポリシー](#ch30-domain-policy)

<a id="ch30-filters-calls" name="ch30-filters-calls"></a>

#### 3.2.1 パスワード フィルターの呼ばれ方

パスワード フィルターは、パスワードの変更のときにローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）が呼び出す DLL で、独自のポリシーを加えるために使います[[27]](#ch30-ref-27)。LSA は、登録されたフィルターを 2回呼びます。1回目は新しいパスワードの検査で、すべてのフィルターが合格を返したときだけ変更が行われます。2回目は、変更が済んだことの通知です[[27]](#ch30-ref-27)。通知は、変更を別のアカウント データベースへ同期する用途に使われます[[27]](#ch30-ref-27)。

ドメインのアカウントに使うときは、フィルターの DLL をドメインのすべての DC に入れて登録します[[28]](#ch30-ref-28)。登録は、`HKEY_LOCAL_MACHINE\SYSTEM\CurrentControlSet\Control\Lsa` の `Notification Packages`（REG_MULTI_SZ）に、拡張子を除いた DLL の名前を加えて行います。既存の値は上書きせず、追記してください[[28]](#ch30-ref-28)。Windows の既定の複雑さの検査と独自のフィルターを両方働かせるには、「Password must meet complexity requirements」を有効にしておいてください[[28]](#ch30-ref-28)。

DC の LSA がパスワード フィルターを検査と通知の2段階で呼び出す流れを[図30-16](#figure-30-passwords-secrets-16)に示します。

<a id="figure-30-passwords-secrets-16" name="figure-30-passwords-secrets-16"></a>

![図30-16 パスワード フィルターの二段階の呼び出し](../images/30-passwords-secrets-16.png)

**図30-16**　パスワード フィルターの二段階の呼び出し

[図30-16](#figure-30-passwords-secrets-16)が示すように、LSA は登録されたパスワード フィルターを二段階で呼び出します。まず①で新しいパスワードを各フィルターへ渡し、②で各フィルターから合否を受け取ります。1つでも不合格を返したフィルターがあれば変更は中止されます。すべてのフィルターが合格を返したときだけ LSA が新しい値を保存し、③で各フィルターへ変更完了を通知します。

<a id="ch30-filters-entra" name="ch30-filters-entra"></a>

#### 3.2.2 Microsoft Entra Password Protection の構成要素

Microsoft Entra Password Protection は、パスワード フィルターの仕組みを使って、オンプレミスの AD DS の変更とリセットを、Microsoft Entra ID と同じ禁止パスワードの一覧で検査します[[29]](#ch30-ref-29)。一覧は、Microsoft が提供するグローバル禁止一覧と、組織が加えるカスタム禁止一覧の組み合わせです[[29]](#ch30-ref-29)。

構成要素は3つです[[29]](#ch30-ref-29)。

- DC エージェントのパスワード フィルター DLL：OS からパスワードの検査の要求を受け、同じ DC で動く DC エージェント サービスへ渡します。
- DC エージェント サービス：手元にあるポリシーで検査し、合否を返します。ポリシーは、ドメインの [SYSVOL](../GLOSSARY.md#term-sysvol) の専用のフォルダーに保存します。ほかの DC から複製されてきたポリシーがあれば、それも使います。
- プロキシ サービス：[フォレスト](../GLOSSARY.md#term-forest)内のドメイン参加のコンピューターで動き、DC エージェントからのポリシーの取得の要求を Microsoft Entra ID へ中継します。

設計上、DC がインターネットへ直接通信する必要はなく、DC に新しいポートも開きません。スキーマの拡張も不要です。利用者の平文のパスワードは、検査のときも含めて DC の外へ出ません[[29]](#ch30-ref-29)。DC エージェントは、サービスの起動時と、その後 1時間ごとにポリシーの古さを調べ、1時間より古ければプロキシを通して新しいポリシーを求めます[[29]](#ch30-ref-29)。DC エージェントとプロキシの間は、TCP の上の RPC です[[29]](#ch30-ref-29)。

Microsoft Entra Password Protection の各構成要素と、禁止パスワードのポリシーが DC へ行き渡る経路を[図30-17](#figure-30-passwords-secrets-17)に示します。

<a id="figure-30-passwords-secrets-17" name="figure-30-passwords-secrets-17"></a>

![図30-17 Microsoft Entra Password Protection の構成](../images/30-passwords-secrets-17.png)

**図30-17**　Microsoft Entra Password Protection の構成

[図30-17](#figure-30-passwords-secrets-17)では、DC 内部で LSA からフィルター DLL、DC エージェント サービスへとパスワード検査の要求が渡される仕組みを示しています。ポリシーの取得は①で DC エージェントがプロキシへ問い合わせ、②でプロキシが Microsoft Entra ID へ中継して行います。受け取ったグローバル禁止一覧とカスタム禁止一覧のポリシーは③で SYSVOL に保存され、SYSVOL 複製を通じてほかの DC へ共有されます。パスワードの検査そのものは DC の内部で完結するため、利用者のパスワードがプロキシやクラウドへ送信されることはありません。なお、手元にポリシーがない DC ではパスワードは合格扱いとなり、その旨を知らせるイベントが記録されます[[29]](#ch30-ref-29)。

Password Protection は、既存の AD DS のパスワードポリシーやほかのパスワード フィルターと並んで、パスワードを検査します。AD DS は、すべての検査に合格したときにだけパスワードを受け付けます[[29]](#ch30-ref-29)。

<a id="ch30-filters-modes" name="ch30-filters-modes"></a>

#### 3.2.3 監査モードと強制モード

Password Protection には、監査モードと強制モードがあります[[31]](#ch30-ref-31)。監査モードでは、ポリシーに反するパスワードもイベントに記録したうえで受け付けます。強制モードでは、そのパスワードを拒否します。違いはこの一点だけで、ほかの動作は同じです[[31]](#ch30-ref-31)。最初は監査モードで導入し、記録を見て運用への影響を確かめてから強制モードへ移すことが勧められています[[31]](#ch30-ref-31)。

強制モードで拒否されたとき、利用者には、長さ、複雑さ、履歴の要件を満たさないという従来のメッセージが表示されます。メッセージはクライアントが決めるので、Password Protection の側では変えられません[[31]](#ch30-ref-31)。設定で「Enable password protection on Windows Server Active Directory」を No にすると、DC エージェントは検査もイベントの記録もせずに、すべてのパスワードを受け付けます[[31]](#ch30-ref-31)。

DC エージェントの Admin ログには、検査の結果がイベントとして残ります[[33]](#ch30-ref-33)。

| 結果 | 変更 | 設定（リセット） |
| --- | --- | --- |
| 合格 | 10014 | 10015 |
| 不合格 | 10016 | 10017 |
| 監査モードで受け付けた | 10024 | 10025 |

表の出典は[[33]](#ch30-ref-33)です。不合格の理由（カスタム禁止一覧、グローバル禁止一覧、ユーザー名）は、同じ CorrelationId を持つ 30000番台のイベントに記録されます[[33]](#ch30-ref-33)。例外として、ユーザー名を含むために監査モードで受け付けた場合は、10024 と 10025 ではなく、変更では 10016 と 30024、設定では 10017 と 30023 が記録されます[[33]](#ch30-ref-33)。

<a id="ch30-filters-deploy" name="ch30-filters-deploy"></a>

#### 3.2.4 すべての DC への導入と DSRM

DC エージェントが検査できるのは、自分が入っている DC に届いた変更だけです。クライアントがどの DC に変更を送るかは制御できないので、一貫して検査するには、ドメインのすべての DC に入れる必要があります[[29]](#ch30-ref-29)。一部の DC だけに入れる構成は試験のためのもので、安全ではありません[[29]](#ch30-ref-29)。DC エージェントの導入と削除には再起動が要ります。パスワード フィルターの DLL は、再起動のときにだけ読み込まれ、外されるのも再起動のときだけだからです[[30]](#ch30-ref-30)。

DSRM で起動した DC では、フィルターの DLL がそれを検知し、ポリシーに関係なく検査を止めます。このとき、すべての変更と設定の要求が承認され、警告のイベント 10023 が記録されます[[32]](#ch30-ref-32)。一方、`ntdsutil` で DSRM のパスワードを設定するときや、[DC の昇格](../GLOSSARY.md#term-dc-promotion)で DSRM のパスワードを指定するときは、そのパスワードもフィルターで検査されます。弱いパスワードは拒否され、昇格が失敗することもあります[[32]](#ch30-ref-32)。降格で指定するローカル Administrator のパスワードも同じです[[32]](#ch30-ref-32)。監査モードの期間に、少なくとも一度は昇格と降格を試すことが勧められています[[30]](#ch30-ref-30)。

<a id="ch30-observe-filters" name="ch30-observe-filters"></a>

#### 3.2.5 DC に登録されたパスワード フィルターの表示

各 DC の LSA に登録されたパスワード フィルターの一覧は、レジストリの `Notification Packages` から読み取れます。フィルターが一部の DC にしかないと変更を受けた DC によって検査の結果が変わるため、Domain Admins 相当の権限を持つ PowerShell から複数 DC の値を並べて表示してください。

```powershell
Invoke-Command -ComputerName dc01.ad.example.com, dc02.ad.example.com -ScriptBlock {
    [pscustomobject]@{
        DC       = $env:COMPUTERNAME
        Packages = (Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' `
                        -Name 'Notification Packages').'Notification Packages' -join ', '
    }
} | Format-Table DC, Packages -AutoSize
```

<a id="ch30-screen-verify-25-08-a" name="ch30-screen-verify-25-08-a"></a>

![画面30-8a DC ごとの Notification Packages の一覧](../images/captures/VERIFY-30-08-a.png)

**画面30-8a**　DC ごとの Notification Packages の一覧

<a id="ch30-screen-verify-25-08-b" name="ch30-screen-verify-25-08-b"></a>

![画面30-8b レジストリエディターで確認した Notification Packages の種類と値](../images/captures/VERIFY-30-08-b.png)

**画面30-8b**　レジストリエディターで確認した Notification Packages の種類と値

2台の DC の `Notification Packages` を並べて表示すると、[画面30-8a](#ch30-screen-verify-25-08-a)のように両方の DC とも既定の `scecli` だけが登録されており、DC 間で構成がそろっていることが分かります。DC のレジストリ エディターで `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` を開いた[画面30-8b](#ch30-screen-verify-25-08-b)では、`Notification Packages` の種類が複数行文字列の `REG_MULTI_SZ` で、データが `scecli` であることを確認できます。同じ画面では、LM ハッシュの保存を止めるレジストリ値 `NoLmHash` が `1` であることも確認できます。Windows Server 2025 では、これを切り替えるグループポリシーの項目がなく、OS が常に LM ハッシュを保存しない動作になっています（[2.1.2節](#ch30-derived-values-lm)）[[14]](#ch30-ref-14)。Microsoft Entra Password Protection などのフィルターを導入している環境では、すべての書き込み可能な DC の `Notification Packages` に同じ DLL 名が並ぶかを確認してください。

さらに詳しく：[3.7 設定値・既定値・上限の一覧](#ch30-values)

実機で確かめる：[4.7 Password Protection の DC エージェントの記録を確認する](#ch30-observe-password-protection)

<a id="ch30-exposure" name="ch30-exposure"></a>

### 3.3 秘密が漏れる経路と守り方

前提：[2.1 パスワードから作られる値](#ch30-derived-values)、[2.2 AD での保存](#ch30-ad-storage)

パスワード由来の秘密は、平文を知らなくても認証に使えます（[2.1.1節](#ch30-derived-values-nt)）。Kerberos のパスワード変更の交換も、パスワード由来の鍵を持っていることで本人を確かめるので、鍵を知る者はそのユーザーとして認証し、パスワードを変えることもできます[[56]](#ch30-ref-56)。そのため、守る対象は平文の入力だけでなく、値が置かれるすべての場所です。場所ごとに、漏えい経路と防御策を組み合わせて守ります。攻撃の手口と検知の相関はセキュリティの検知と対策にまとめられています（[第62章](62-security-attacks-defense-tier-model.md#ch62-credential-protection-4453b22)）。

パスワード由来の秘密が漏えいし得る5つの経路と、それぞれに対応する防御策の組を[図30-18](#figure-30-passwords-secrets-18)に示します。

<a id="figure-30-passwords-secrets-18" name="figure-30-passwords-secrets-18"></a>

![図30-18 パスワード由来の秘密が漏れる経路と守り方](../images/30-passwords-secrets-18.png)

**図30-18**　パスワード由来の秘密が漏れる経路と守り方

[図30-18](#figure-30-passwords-secrets-18)に示すとおり、秘密が漏れ得る経路は「DC のディスクとバックアップ」「複製の権利」「端末のメモリー」「端末のキャッシュ」「可逆暗号化」の5つに分かれます。各対策はあくまで対応する経路を狭めるものであり、別の経路からの漏えいを防ぐものではありません。たとえば端末で Credential Guard を有効にしても、複製の権利を持つ主体が DC から秘密を取得する経路はそのまま残ります。

<a id="ch30-exposure-database" name="ch30-exposure-database"></a>

#### 3.3.1 DC のデータベースとバックアップ

DC は AD DS のデータベースを物理的に保存しているので、DC への特権アクセスを奪われると、ディレクトリのすべてが危険にさらされます[[34]](#ch30-ref-34)。そのため Microsoft は、DC を一般のサーバーと分けて保護するよう勧めています。物理 DC は専用のラックに設置し、トラステッド プラットフォーム モジュール（TPM）と BitLocker ですべてのボリュームを暗号化してください。仮想 DC は一般の仮想マシンとは別の物理ホストへ分離してストレージ管理者が仮想ディスクに触れられないようにし、施錠できる部屋を確保できない拠点では RODC の配置を検討してください[[34]](#ch30-ref-34)。

DC のバックアップとメディアからのインストール（[IFM](../GLOSSARY.md#term-ifm)）のメディアも、データベースの写しを含みます。Backup Operators のメンバーは、DC のファイルをバックアップし、復元し、置き換えられるので、サービスの管理者として扱われます[[26]](#ch30-ref-26)。IFM のメディアと [System State](../GLOSSARY.md#term-system-state) のバックアップも、DC のデータベースと同じ水準で保護する必要があります（IFM のメディアの保護は[第24章](24-installation-promotion.md#ch24-directory-and-replicas-6e40fcd)、System State のバックアップと復元は[第27章](27-recovery-recycle-bin.md#ch27-system-state-backup)）。

<a id="ch30-exposure-replication-rights" name="ch30-exposure-replication-rights"></a>

#### 3.3.2 複製の権利

ディレクトリの複製は、DC が秘密の値を受け渡す正規の経路です（[2.2.4節](#ch30-ad-storage-access)）。Replicating Directory Changes All の権利を持つ主体は、DC でなくても、複製のプロトコルでパスワードの値を要求できます[[35]](#ch30-ref-35)。この権利を悪用する手口は、DC になりすまして複製を要求することから DCSync と呼ばれます。DCSync の成立条件と検知の指標は[第62章](62-security-attacks-defense-tier-model.md#ch62-replication-and-pki-d354d55)に整理されています。

防御では、ドメインのルートでこの権利を持つ主体を継続して洗い出してください。既定では、書き込み可能な DC のグループである `Domain Controllers` と `BUILTIN\Administrators` がこの権利を持ちます（`BUILTIN\Administrators` のメンバーも資格情報の複製を要求できるため、所属アカウントの確認が欠かせません）。Microsoft Entra Connect の AD DS コネクタ アカウントには、導入のときに与えられます[[36]](#ch30-ref-36)。それ以外の主体に付いていたら、付与された理由を確かめてください。RODC に付いていた例は[3.1.3節](#ch30-replication-rodc)のとおりです。コネクタ アカウントを持つ同期のサーバーを [Tier 0](../GLOSSARY.md#term-tier-model) として扱う理由は[第73章](73-hybrid-identity-entra-connect.md#ch73-connector-staging-f41ee9c)にあります。

<a id="ch30-exposure-memory" name="ch30-exposure-memory"></a>

#### 3.3.3 端末のメモリーとキャッシュ

利用者がログオンすると、入力されたパスワードから作った値が LSASS のメモリーに残ります[[1]](#ch30-ref-1)。管理者の権限で動く不正なプログラムは、このメモリーから値を取り出そうとします。

Credential Guard は、仮想化ベースのセキュリティ（VBS）で LSA を2つに分けます。NTLM のパスワードハッシュ、Kerberos の TGT、アプリケーションが保存したドメインの資格情報は、隔離された LSA のプロセス（`LSAIso.exe`）に置かれ、OS のほかの部分からは読めません[[37]](#ch30-ref-37)。Windows 11 22H2 と Windows Server 2025 では、要件を満たせば既定で有効になります。ただし Windows Server 2025 の既定の有効化は、ドメインに参加した DC 以外のサーバーが対象です[[37]](#ch30-ref-37)。LSA 保護との違いと状態の確かめ方は[第33章](33-interactive-logon.md#ch33-credential-protection)で説明しています。

Protected Users のメンバーでは、端末の側で次の値が残らなくなります[[38]](#ch30-ref-38)。

- NTLM の平文の資格情報と NT OWF
- Kerberos の DES と RC4 の鍵、TGT を取得した後の平文の資格情報と長期の鍵
- CredSSP と Windows Digest の平文の資格情報
- キャッシュされた検証値（オフラインのサインインもできなくなる）

DC の側でも、メンバーは NTLM で認証できなくなり、Kerberos の事前認証で DES と RC4 を使えなくなります[[38]](#ch30-ref-38)。Protected Users の制約と適用時の注意は特権アクセス保護の設計に含まれます（[第60章](60-privileged-access.md#ch60-protected-users)）。

<a id="ch30-exposure-reversible" name="ch30-exposure-reversible"></a>

#### 3.3.4 可逆暗号化で保存されたパスワード

「Store passwords using reversible encryption」を有効にすると、平文のパスワードが `supplementalCredentials` の `Primary:CLEARTEXT` に保存されます[[4]](#ch30-ref-4)。可逆暗号化での保存は、平文で保存するのと本質的に同じです。この設定は、認証に平文を必要とする次のプロトコルのためにあります。リモート アクセスとインターネット認証サービス（IAS）の Challenge Handshake Authentication Protocol（CHAP）、および Internet Information Services（IIS）の Digest 認証です。アプリケーションの要件がパスワードの保護より重い場合を除いて、有効にしないよう求められています[[17]](#ch30-ref-17)。

平文が保存されるのは、次のどれかに当たるアカウントです[[4]](#ch30-ref-4)[[7]](#ch30-ref-7)。

- ドメインの `pwdProperties` で可逆暗号化が有効
- ユーザーに適用される PSO（`msDS-ResultantPSO` が示す PSO）の `msDS-PasswordReversibleEncryptionEnabled` が真
- `userAccountControl` に ENCRYPTED_TEXT_PASSWORD_ALLOWED（0x80）がある[[64]](#ch30-ref-64)

設定を無効に戻しても、保存済みの平文はすぐには消えません。保存の条件が満たされなくなった後にパスワードが設定されたとき、DC が `Primary:CLEARTEXT` を取り除きます[[4]](#ch30-ref-4)。そのため、設定を無効へ戻したあとは、対象アカウントのパスワードを利用者に変更してもらうか、管理者がリセットしてください。

<a id="ch30-exposure-audit" name="ch30-exposure-audit"></a>

#### 3.3.5 監査で見る記録

パスワードの操作は、DC の Security ログに記録されます。「Audit User Account Management」は、ユーザー アカウントの作成、変更、ロックアウト、パスワードの設定や変更などを記録する監査のサブカテゴリーです[[46]](#ch30-ref-46)。このサブカテゴリーで記録される主なイベントは次のとおりです[[59]](#ch30-ref-59)。

| イベント | 内容 |
| --- | --- |
| 4723 | アカウントのパスワードの変更が試みられた |
| 4724 | アカウントのパスワードのリセットが試みられた |
| 4740 | ユーザー アカウントがロックアウトされた |
| 4767 | ユーザー アカウントのロックアウトが解除された |
| 4794 | ディレクトリ サービス復元モードのパスワードの設定が試みられた |

表の出典は[[59]](#ch30-ref-59)です。セキュリティ ベースラインは、このサブカテゴリーで成功と失敗の両方を記録するよう推奨しています[[59]](#ch30-ref-59)。ポリシーに合わずに拒否されたリセットは、4724 の失敗の監査として記録されます。これを記録するには、DC で Account Management の失敗の監査を有効にしておく必要があります[[66]](#ch30-ref-66)。

「Audit Other Account Management Events」では、アカウントのパスワードハッシュにアクセスされたこと（4782）と、Password Policy Checking API が呼ばれたこと（4793）が記録されます[[45]](#ch30-ref-45)。4782 は、Active Directory 移行ツールがパスワードのデータを移すときなどに記録されます。このサブカテゴリーは、既定では監査しません[[45]](#ch30-ref-45)。

`Replicating Directory Changes All` の拡張権利を使ってディレクトリの秘密を読み出す操作（DCSync を含む）は、Security ログのイベント `4662` に記録されます。記録を残すには、「Audit Directory Service Access」サブカテゴリーを有効にしたうえで、ドメインのルート オブジェクトの[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）に該当する拡張権利の監査エントリを設定しておく必要があります[[45]](#ch30-ref-45)。名前が似ている「Audit Directory Service Replication」サブカテゴリーを有効にしても、記録されるのは複製の開始と終了（イベント `4932` と `4933`）だけであり、`4662` は出力されません[[45]](#ch30-ref-45)。

さらに詳しく：[第62章 2.3.3 イベント番号、チャネル、システムの役割](62-security-attacks-defense-tier-model.md#ch62-detection-and-correlation-2150750)

実機で確かめる：[4.5 パスワードの変更とリセットの監査イベントを確認する](#ch30-observe-audit)、[4.8 Directory Service Access の監査設定とイベント 4662・SACL ON/OFF の差を確認する](#ch30-observe-ds-replication-audit-4662)

<a id="ch30-phs" name="ch30-phs"></a>

### 3.4 パスワードハッシュ同期

前提：[2.2.4 LDAP で読めない属性と複製される属性](#ch30-ad-storage-access)

Microsoft Entra Connect Sync のパスワードハッシュ同期は、AD のパスワードの値をクラウドの認証に使えるようにします。同期の処理は 2分ごとに動き、この間隔は変えられません[[36]](#ch30-ref-36)。同期の対象は user クラスのオブジェクトだけで、inetOrgPerson は対象外です[[36]](#ch30-ref-36)。

DC から見たパスワードハッシュ同期は、同期のエージェントが MS-DRSR の複製プロトコルで `unicodePwd` を要求し、DC が RPC のセッション鍵とソルトの MD5 から作った鍵で MD4 のハッシュを暗号化して返す、という 1回のやり取りです[[36]](#ch30-ref-36)。AD DS コネクタ アカウントには、Replicate Directory Changes と Replicate Directory Changes All の権利が要ります。エージェントは受け取った値を 64バイトに展開し、ユーザーごとの 10バイトのソルトを加えて PBKDF2（HMAC-SHA256、1,000回）で変換してから、Microsoft Entra ID へ送ります[[36]](#ch30-ref-36)（クラウド側の検証手順は[第73章 2.4節](73-hybrid-identity-entra-connect.md#ch73-cloud-sign-in-8d01e96)）。

元の MD4 のハッシュは Microsoft Entra ID へ送られません。クラウドに保存された値を手に入れても、オンプレミスで NT ハッシュとして使うことはできません[[36]](#ch30-ref-36)。

パスワードハッシュ同期によって DC のハッシュが加工され、Microsoft Entra ID へ送られるまでの流れを[図30-19](#figure-30-passwords-secrets-19)に示します。

<a id="figure-30-passwords-secrets-19" name="figure-30-passwords-secrets-19"></a>

![図30-19 パスワード ハッシュ同期で送られる値](../images/30-passwords-secrets-19.png)

**図30-19**　パスワード ハッシュ同期で送られる値

[図30-19](#figure-30-passwords-secrets-19)のように、同期サーバーのエージェントは①で DC へ複製の要求を送り、②で暗号化された MD4 ハッシュを受け取ります。続いてエージェントは元の MD4 ハッシュをそのまま送るのではなく、PBKDF2 による再ハッシュを施してから③で TLS 経由で Microsoft Entra ID へ送信します。Microsoft Entra Domain Services を利用する構成でのみ、それに対応した追加の同期が行われます。

パスワードのポリシーの扱いは、オンプレミスとクラウドで違います[[36]](#ch30-ref-36)。

- 複雑さ：同期の対象のユーザーには、オンプレミスのポリシーがクラウドのポリシーより優先します。
- 有効期限：既定では、同期したユーザーのクラウドのパスワードは無期限になります。オンプレミスで期限が切れたパスワードでも、クラウドにはサインインできます。CloudPasswordPolicyForPasswordSyncedUsersEnabled を有効にすると、クラウドのポリシーを使えます。
- 次回ログオン時の変更：管理者のリセットで設定した一時的なパスワードをクラウドでも変えさせるには、UserForcePasswordChangeOnLogonEnabled を有効にしてください。
- `accountExpires`：同期されないので、オンプレミスで期限が切れたアカウントもクラウドでは使えます。

Microsoft Entra Domain Services を有効にした場合に限り、Entra Connect は従来の認証のためのハッシュも同期します[[36]](#ch30-ref-36)。Kerberos のハッシュは `supplementalCredentials` から、NTLM のハッシュは `unicodePwd` から取り出し、Domain Services の公開鍵で守った鍵で暗号化して送ります。Domain Services の設定で NTLM のハッシュの同期を無効にすると、パスワードと関係のない乱数のハッシュが代わりに送られます[[36]](#ch30-ref-36)。同期の段階とコネクタ アカウントの権限の確認手順は第73章にまとめられています。

<a id="ch30-nonhuman" name="ch30-nonhuman"></a>

### 3.5 人以外のアカウントのパスワード

前提：[2.4 パスワードの変更とリセット](#ch30-change-reset)

コンピューター、サービス、KDC、信頼も、パスワード由来の秘密で認証します。これらの秘密は人が入力しないので、だれがいつ更新するかが、人のアカウントとは違います。

人以外のアカウントについて、秘密を更新する主体と更新の間隔・条件を[図30-20](#figure-30-passwords-secrets-20)に示します。

<a id="figure-30-passwords-secrets-20" name="figure-30-passwords-secrets-20"></a>

![図30-20 人以外のアカウントの秘密と更新する主体](../images/30-passwords-secrets-20.png)

**図30-20**　人以外のアカウントの秘密と更新する主体

[図30-20](#figure-30-passwords-secrets-20)のとおり、コンピューター、グループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）、委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）、信頼、および Smart card is required for interactive logon を設定したユーザーはいずれも Windows が秘密を自動更新します（スマートカード必須のユーザーの自動更新は、機能レベルと設定の条件を満たす場合に限ります）。これに対して krbtgt アカウントだけは自動更新されず、管理者がリセットの時期を決めて実行する必要があります。

<a id="ch30-nonhuman-computer" name="ch30-nonhuman-computer"></a>

#### 3.5.1 コンピューター アカウント

ドメインのメンバーは、自分のコンピューター アカウントのパスワードを自動で変えます。Windows 2000 以降の既定の間隔は 30日です[[57]](#ch30-ref-57)。間隔は「Domain member: Maximum machine account password age」で決まります[[39]](#ch30-ref-39)。「Domain member: Disable machine account password changes」で自動の変更を止められますが、有効にしないよう求められています[[39]](#ch30-ref-39)。コンピューター アカウントのパスワードは、メンバーと DC の間、DC どうしの間のセキュアチャネルを作るのに使われるからです[[39]](#ch30-ref-39)。

各コンピューターは、現在と1つ前のパスワードを持っています。相手が変更をまだ受け取っていないときは、1つ前のパスワードで認証できます。変更が二度を超えて進むと、互いに認証できなくなり、DC の間の複製が「アクセス拒否」で失敗することもあります[[40]](#ch30-ref-40)。DC のコンピューター アカウントのパスワードは、`netdom resetpwd` で、そのコンピューターと DC の両方に同時に書き込んでリセットできます[[40]](#ch30-ref-40)。誤ったパスワードの PDC エミュレーターへの問い合わせは、コンピューター アカウントでは行われません（[2.7.4節](#ch30-lockout-pdc)）[[23]](#ch30-ref-23)。

Windows Server 2025 の DC は、コンピューター アカウントのパスワードを、コンピューター名から作る既定のパスワードに設定することを拒否します。この動作は「Domain controller: Refuse setting default machine account password」で制御します[[14]](#ch30-ref-14)。Windows Server 2025 には、コンピューター アカウントの秘密を Credential Guard へ移すオプトインの機能（Machine Identity Isolation）もあります。監査モードでは LSA に秘密の写しを残して失敗時にフォールバックし、強制モードでは LSA から秘密を削除します（強制モードから無効へ戻すときはドメインへの再参加が必要です）。ただし、2025年4月のセキュリティ更新（KB5055523）以降、Kerberos でパスワードを更新するときの問題により一時的に無効化されています[[50]](#ch30-ref-50)。コンピューター アカウントはドメイン参加後の Netlogon セキュアチャネルの認証に利用されます（[第34章](34-security-principals.md#ch34-computer-accounts-fed7511)）。

<a id="ch30-nonhuman-gmsa" name="ch30-nonhuman-gmsa"></a>

#### 3.5.2 gMSA と dMSA

gMSA のパスワードは DC が計算し、取得を許可したホストが自動で受け取ります。更新の間隔は既定で 30日で、作成のときにしか指定できません[[41]](#ch30-ref-41)。dMSA は、ホストのマシン アカウントの資格情報から DC が導き出した完全な乱数の秘密を使い、認証をホストの身元に結び付けます[[41]](#ch30-ref-41)。どちらも管理者がパスワードを入力しないので、ドメインの最小の長さのポリシーは実質的に関係しません[[41]](#ch30-ref-41)。仕組みは[第35章](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)で説明しています。

<a id="ch30-nonhuman-krbtgt" name="ch30-nonhuman-krbtgt"></a>

#### 3.5.3 krbtgt と信頼

krbtgt は KDC のサービス アカウントで、TGT はこのアカウントのパスワードから作った鍵で暗号化されます[[42]](#ch30-ref-42)。krbtgt と信頼のアカウントには、強いパスワードが自動で設定されます。ほかの特権のサービス アカウントと同じように、定期的に変えるよう求められています[[42]](#ch30-ref-42)。リセットの後は、System ログに Key-Distribution-Center のイベント 9 が記録されることを確認してください[[42]](#ch30-ref-42)。

krbtgt のパスワードの履歴は 2世代です。侵害からの回復では、ユーザーのチケットとサービスチケットの最長有効期間の既定である 10時間をあけて、2回リセットします[[43]](#ch30-ref-43)。krbtgt のパスワードを入力しても、その値は使われず、システムが強いパスワードを自動で作ります[[43]](#ch30-ref-43)。2回のリセットで現世代と前世代の両方を入れ替える回復手順は[第66章](66-post-compromise-forest-recovery.md#ch66-credential-rotation-37eabb1)に整理されています。

信頼のアカウントのパスワードからは、紹介チケットを暗号化する、領域の間の鍵が作られます[[42]](#ch30-ref-42)。このパスワードは、信頼する側のドメインの PDC エミュレーターが 30日ごとに新しい値を作り、相手のドメインに設定を求めて更新します[[67]](#ch30-ref-67)。更新の流れは[第29章](29-trusts.md#ch29-tdo-and-trust-keys-975ccd3)、鍵の扱いは[第31章](31-kerberos.md#ch31-keys-and-kvno-f4e10ed)で説明しています。

<a id="ch30-nonhuman-smartcard" name="ch30-nonhuman-smartcard"></a>

#### 3.5.4 スマートカード必須のアカウント

「Smart card is required for interactive logon」を設定すると、DC はそのユーザーのパスワードを、だれも知らない値に置き換えます[[36]](#ch30-ref-36)。それでも、置き換えた値から作られた NT ハッシュはアカウントに残り、NTLM で使える秘密になります。

ドメインの機能レベルが Windows Server 2016 以上なら、DC は、公開鍵だけで認証するユーザーの NTLM の秘密を、期限が来たときに自動で更新できます[[44]](#ch30-ref-44)[[55]](#ch30-ref-55)。新しく作ったドメインでは、この更新は既定で有効です。既存のドメインでは、Active Directory 管理センターでドメインのプロパティを開き、次の項目を選んで有効にしてください[[44]](#ch30-ref-44)。

- Enable rolling of expiring NTLM secrets during sign on for users who are required to use [Windows Hello for Business](../GLOSSARY.md#term-whfb) or smart card for interactive logon

この設定は、ドメインの `msDS-ExpirePasswordsOnSmartCardOnlyAccounts` 属性に保存され、`domainprep` が追加したときの既定値は FALSE です[[65]](#ch30-ref-65)。2016年11月8日の更新より前の DC を、この機能を使うドメインに加えると、その DC が停止するおそれがあります[[44]](#ch30-ref-44)。機能レベルとの関係は[第23章](23-functional-levels.md#ch23-feature-requirements-30277cc)で説明しています。

パスワードハッシュ同期を使う環境では、スマートカード必須を設定し直したときの新しい乱数の値も、Entra Connect Sync のバージョン 2.4.18.0 以降でクラウドへ同期されます[[36]](#ch30-ref-36)。

<a id="ch30-observe-smartcard-required-flag" name="ch30-observe-smartcard-required-flag"></a>

#### 3.5.5 スマートカード必須フラグとパスワード設定日時の表示

ドメイン内で「対話型ログオンにスマートカードが必要」（`SmartcardLogonRequired`）が有効なユーザーと `PasswordLastSet` の値は、ドメインコントローラー（コマンド例の `dc01`）または RSAT を導入した管理端末の PowerShell で表示できます。

```powershell
Get-ADUser -Filter 'SmartcardLogonRequired -eq $true' -Server dc01.ad.example.com |
    Select-Object Name, SamAccountName, SmartcardLogonRequired |
    Format-Table -AutoSize

Get-ADUser -Identity 'Administrator' -Server dc01.ad.example.com `
    -Properties SmartcardLogonRequired, PasswordLastSet |
    Format-List SamAccountName, SmartcardLogonRequired, PasswordLastSet
```

<a id="ch30-screen-verify-25-16" name="ch30-screen-verify-25-16"></a>

![画面30-9 SmartcardLogonRequired=TRUE 検索と Administrator の PasswordLastSet 確認](../images/captures/VERIFY-30-16.png)

**画面30-9**　SmartcardLogonRequired=TRUE 検索と Administrator の PasswordLastSet 確認

[画面30-9](#ch30-screen-verify-25-16)では、1つ目の検索に出力がなくスマートカード必須のユーザーがまだ構成されていないことと、2つ目の出力で `Administrator` の `SmartcardLogonRequired` が `False`、`PasswordLastSet` に前回の設定日時が入っていることを確認できます。スマートカード必須のアカウントでは、`SmartcardLogonRequired` が `True` になります。ドメインの `msDS-ExpirePasswordsOnSmartCardOnlyAccounts` が有効なら、有効期限を過ぎた後のサインイン時に `PasswordLastSet` が自動で更新され、古い NT ハッシュが無効化されます。この更新は、`PasswordLastSet` の日時の変化で追跡できます。

<a id="ch30-version-differences" name="ch30-version-differences"></a>

### 3.6 バージョンによる違い

前提：[2.1 パスワードから作られる値](#ch30-derived-values)、[2.4 パスワードの変更とリセット](#ch30-change-reset)、[2.5 ドメインのパスワードポリシー](#ch30-domain-policy)

パスワード由来の秘密の保存、変更プロトコル、ポリシー、通知イベントは、DC の OS バージョンによって既定の動作や対応範囲が異なります。複数のバージョンが混在するドメインでは、変更や認証を処理した DC のバージョンと[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）をあわせて確かめてください。

| 項目 | 2016 | 2019 | 2022 | 2025 | 本文の節 |
| --- | --- | --- | --- | --- | --- |
| `ntds.dit` の NT ハッシュ暗号化[[1]](#ch30-ref-1) | DES と AES-256 | 同左 | 同左 | 同左 | [2.2.3](#ch30-ad-storage-encryption) |
| LM ハッシュ保存を止める GPO 設定[[14]](#ch30-ref-14)[[47]](#ch30-ref-47) | 既定で有効（保存しない） | 同左 | 同左 | 設定自体を廃止（常に保存しない） | [2.1.2](#ch30-derived-values-lm) |
| 最小の長さの 15〜128文字への緩和[[72]](#ch30-ref-72) | 監査のみ対応（KB4601318 以降） | 監査のみ対応（KB4571748 以降） | 緩和・監査ともに対応（全 DC が対応版であること） | 同左 | [2.5.6](#ch30-domain-policy-length) |
| PDC エミュレーターへの通知イベント（3035〜3038）[[23]](#ch30-ref-23) | 記録されない | 記録されない | Directory Service ログで記録可能 | 同左 | [3.1.1](#ch30-replication-notify) |
| リモートの SAM RPC による古いパスワード変更メソッド[[14]](#ch30-ref-14) | 既定で受け付け | 既定で受け付け | 既定で受け付け | 既定で拒否（Protected Users とメンバーのローカル アカウントは全メソッド拒否） | [2.4.5](#ch30-change-reset-samr) |
| コンピューター アカウントの既定パスワード設定の拒否[[14]](#ch30-ref-14) | 拒否しない | 拒否しない | 拒否しない | 拒否（GPO で制御） | [3.5.1](#ch30-nonhuman-computer) |
| スマートカード必須アカウントの NTLM 秘密自動更新[[44]](#ch30-ref-44)[[55]](#ch30-ref-55) | ドメイン機能レベル 2016 以上で対応 | 同左 | 同左 | 同左 | [3.5.4](#ch30-nonhuman-smartcard) |

特に Windows Server 2025 の DC を既存ドメインへ追加するときは、古い SAM RPC メソッドを使う機器や既定パスワードに依存するスクリプトがないかを事前に確かめてください。

<a id="ch30-values" name="ch30-values"></a>

### 3.7 設定値・既定値・上限の一覧

この章で述べた値を、説明している節と実機確認の節とともに一覧にします。ポリシーの値は、DC での既定です。

| 項目 | 値 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| パスワードの最大の長さ | 256文字の Unicode。ログオンの画面からは 127文字まで | [2.1](#ch30-derived-values) | — |
| NT ハッシュと LM ハッシュのソルト | なし | [2.1.1](#ch30-derived-values-nt) | [3.2.5](#ch30-observe-filters)（`NoLmHash`） |
| `Primary:Kerberos-Newer-Keys` の鍵の世代 | 現在、1つ前、2つ前の3世代 | [2.2.2](#ch30-ad-storage-supplemental) | [4.3](#ch30-observe-metadata) |
| `ntds.dit` の NT ハッシュの暗号化 | DES と AES-256 の二重（Windows Server 2016 以降） | [2.2.3](#ch30-ad-storage-encryption) | — |
| LDAP で `unicodePwd` を書く条件 | 128ビット以上で暗号化した接続 | [2.4.3](#ch30-change-reset-ldap) | [2.4.4](#ch30-observe-ldaps-636-reachability) |
| Kerberos のパスワード変更 | ポート 464 | [2.4.2](#ch30-change-reset-protocols) | [4.9](#ch30-observe-kpasswd-464-pktmon) |
| パスワードの履歴 | 24（0〜24） | [2.5.2](#ch30-domain-policy-settings) | [2.5.3](#ch30-observe-domain-policy)、[2.5.4](#ch30-observe-net-accounts-domain) |
| 最長有効期間 | 42日（0〜999日） | [2.5.2](#ch30-domain-policy-settings) | [2.5.3](#ch30-observe-domain-policy)、[4.4](#ch30-observe-pwdlastset-zero-minusone)、[2.5.4](#ch30-observe-net-accounts-domain) |
| 最短有効期間 | 1日（0〜998日） | [2.5.2](#ch30-domain-policy-settings) | [2.5.3](#ch30-observe-domain-policy)、[2.5.4](#ch30-observe-net-accounts-domain) |
| 最小の長さ | 7文字（0〜14、緩和を有効にすると 0〜128） | [2.5.6](#ch30-domain-policy-length) | [2.5.3](#ch30-observe-domain-policy)、[2.5.4](#ch30-observe-net-accounts-domain) |
| 最小の長さの監査 | 1〜128 | [2.5.6](#ch30-domain-policy-length) | — |
| PSO の最小の長さの範囲 | 0〜255（スキーマ） | [2.5.6](#ch30-domain-policy-length) | [4.2](#ch30-observe-pso) |
| 複雑さの要件 | 有効。6文字以上、5分類の文字のうち 3分類以上 | [2.5.5](#ch30-domain-policy-complexity) | [2.5.3](#ch30-observe-domain-policy) |
| 可逆暗号化 | 無効 | [3.3.4](#ch30-exposure-reversible) | [2.5.3](#ch30-observe-domain-policy) |
| ロックアウトのしきい値 | 0（0〜999回）。ベースラインの出発点は 10 | [2.7.1](#ch30-lockout-settings) | [2.5.3](#ch30-observe-domain-policy)、[4.12](#ch30-observe-lockout-test)、[2.7.6](#ch30-observe-lockout-policy-uac-computed) |
| ロックアウト期間 | 0〜99,999分（0 は管理者が解除するまで） | [2.7.1](#ch30-lockout-settings) | [2.5.3](#ch30-observe-domain-policy)、[2.7.6](#ch30-observe-lockout-policy-uac-computed) |
| 観測期間 | 1〜99,999分。ロックアウト期間以下 | [2.7.1](#ch30-lockout-settings) | [2.5.3](#ch30-observe-domain-policy)、[2.7.6](#ch30-observe-lockout-policy-uac-computed) |
| `AvoidPdcOnWan` | 既定は値なし（0 と同じ） | [2.7.4](#ch30-lockout-pdc) | — |
| 通知の診断ログ | 「27 PDC Password Update Notifications」をレベル 4 | [3.1.1](#ch30-replication-notify) | [4.6](#ch30-observe-pdc-notify) |
| `OldPasswordAllowedPeriod` | 値がなければ 5分 | [3.1.4](#ch30-replication-oldpassword) | [第32章 3.7.1節](32-ntlm-authentication.md#ch32-observe-old-password-period-lm) |
| Password Protection のポリシーの確認 | 起動時と 1時間ごと | [3.2.2](#ch30-filters-entra) | [4.7](#ch30-observe-password-protection) |
| パスワードハッシュ同期の間隔 | 2分（変更不可） | [3.4](#ch30-phs) | — |
| PBKDF2 の繰り返し | HMAC-SHA256 を 1,000回 | [3.4](#ch30-phs) | — |
| コンピューター アカウントのパスワードの変更 | 30日（0〜999日） | [3.5.1](#ch30-nonhuman-computer) | [2.4.6](#ch30-observe-sam-rpc-netlogon-policy) |
| gMSA のパスワードの更新 | 30日（作成時にだけ指定） | [3.5.2](#ch30-nonhuman-gmsa) | — |
| krbtgt のパスワードの履歴 | 2世代。回復では 10時間をあけて 2回リセット | [3.5.3](#ch30-nonhuman-krbtgt) | — |
| 信頼のパスワードの更新 | 30日ごと（信頼する側（Outbound 側）の PDC エミュレーター） | [3.5.3](#ch30-nonhuman-krbtgt) | — |

出典は、各行の説明の節に示した参照番号のとおりです。

<a id="ch30-hands-on" name="ch30-hands-on"></a>

## 4. 実機で確かめる：パスワードポリシー・ロックアウト・秘密保護の動作と設定による違い

<a id="ch30-ho-tools" name="ch30-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

この部の確認には、ActiveDirectory モジュールの PowerShell、`repadmin`、`auditpol`、`pktmon`、イベント ログの読み取りを使います。DC の属性と Security ログを読むには、ドメインの管理者か、それに準じる読み取りの権限が要ります。DC ごとに値が違う属性を読むときは、`-Server` で対象の DC を必ず指定してください。指定しないと、コマンドが自動選択した 1台の値しか分からないからです。コマンド例では PDC エミュレーターを `dc01` としています。

日本語版 OS で `auditpol` を実行するときは、`auditpol /get /category:* /r` または `auditpol /list /subcategory:* /v` で確認できるグローバル一意識別子（GUID）を指定してください。

`unicodePwd` や `supplementalCredentials` は、メタデータ（バージョン番号や時刻）だけを読みます。手元で画面やログを残すときも、パスワード、ハッシュ、鍵の値が写らないようにしてください。

[4.7節](#ch30-observe-password-protection)は Password Protection のエージェント導入を前提とします。状態を変える操作の影響と戻し方は次のとおりです。

| 操作 | 変わること | 戻し方 |
| --- | --- | --- |
| 試験用の PSO の作成と適用（[4.2節](#ch30-observe-pso)） | 適用した試験用のユーザーとグループに、PSO の値が適用される | `Remove-ADFineGrainedPasswordPolicySubject` で適用を外し、PSO を削除する |
| 試験用ユーザーのパスワードの変更とリセット（[4.3節](#ch30-observe-metadata)・[4.5節](#ch30-observe-audit)・[4.6節](#ch30-observe-pdc-notify)） | そのユーザーのパスワードと `pwdLastSet` が変わり、全 DC へ複製される | 元のパスワードには戻せないので、試験用のユーザーだけで行い、確認完了後に削除する |
| NTDS の診断ログのレベル（[4.6節](#ch30-observe-pdc-notify)） | Directory Service ログへの記録が増える | 変更前の値を控えておき、試験の後に元の値へ戻す |
| Password Protection の DC エージェント導入（[4.7節](#ch30-observe-password-protection)の前提） | 導入と削除のときに DC の再起動が要り、ポリシーによってはパスワードが拒否される | 監査モードで試し、試験の後は必要ならエージェントを削除して再起動する |
| 試験用の一時 OU・一時ユーザーの作成と `pwdLastSet`・SACL・`CannotChangePassword`・`Directory Service Changes` 監査の一時更新（[4.4節](#ch30-observe-pwdlastset-zero-minusone)・[4.8節](#ch30-observe-ds-replication-audit-4662)の 4.8.1・[4.10節](#ch30-observe-cannot-change-password-ace)） | 試験用 OU と一時ユーザーが作られ、属性・ACE・SACL・パスワード変更／リセット・監査設定が一時的に実行される | スクリプト末尾の `finally` ブロックで監査設定を元の状態へ戻し、一時ユーザーと試験用 OU を削除する |
| `pktmon` のパケット キャプチャ開始と停止（[4.9節](#ch30-observe-kpasswd-464-pktmon)） | ローカル端末でポート 464 の一時キャプチャが有効になる | `pktmon stop` と `pktmon filter remove` を実行し、一時ファイルを削除する |
| 試験用ユーザーでの誤ったパスワードの試行（[4.11節](#ch30-observe-bad-password)） | 認証を受けた DC（と、転送を受けた PDC エミュレーター）の `badPwdCount` が増える。しきい値を設定していればロックアウトする | 正しいパスワードでサインインするか、`Unlock-ADAccount` で解除する |
| クライアント端末での `net use` による認証試行（[4.11節](#ch30-observe-bad-password)・[4.12節](#ch30-observe-lockout-test)） | 成功時にファイル サーバーへの Server Message Block（SMB）セッションが張られ、残っていると別資格情報の `net use` がエラー 1219 で止まる | 試行の前後に `net use \\srv01.ad.example.com\IPC$ /delete`（または `net use * /delete /y`）で接続を閉じる |
| ロックアウトの試験用の PSO とロックアウト（[4.12節](#ch30-observe-lockout-test)） | 試験用ユーザーにだけしきい値が効き、ロックアウトする | `Unlock-ADAccount` で解除し、PSO と試験用ユーザーを削除する |

第4部で作成・使用する試験用オブジェクトの一覧は次のとおりです。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `PSO-Group`、`PSO-Direct`、`PSO-Test-Group`、`test-pso-user` | PSO、グローバル グループ、ユーザー | [4.2節](#ch30-observe-pso)で作成・確認 | [4.2節](#ch30-observe-pso)の末尾で削除 |
| `test-fgpp`、`PSO-Min16Test` | ユーザー、PSO | [4.2節](#ch30-observe-pso)で作成・確認 | [4.2節](#ch30-observe-pso)の末尾で削除 |
| `test-pw` | ユーザー | [4.3節](#ch30-observe-metadata)で作成し、[4.5節](#ch30-observe-audit)・[4.6節](#ch30-observe-pdc-notify)・[4.11節](#ch30-observe-bad-password)で使用（各節単独でも自動作成） | [4.11節](#ch30-observe-bad-password)の末尾で削除 |
| `TempPwdExpiryTest`、`test-pls` | OU、ユーザー | [4.4節](#ch30-observe-pwdlastset-zero-minusone)で作成・確認 | [4.4節](#ch30-observe-pwdlastset-zero-minusone)の末尾で削除 |
| `PSO-MinAge0Test` | PSO | [4.5節](#ch30-observe-audit)で作成・確認 | [4.5節](#ch30-observe-audit)の末尾で削除 |
| `TempSaclTest`、`test-sacl01` | OU、ユーザー | [4.8節](#ch30-observe-ds-replication-audit-4662)（4.8.1）で作成・確認 | [4.8節](#ch30-observe-ds-replication-audit-4662)の該当手順末尾で削除 |
| `TempPwdAceTest`、`test-nochange` | OU、ユーザー | [4.10節](#ch30-observe-cannot-change-password-ace)で作成・確認 | [4.10節](#ch30-observe-cannot-change-password-ace)の末尾で削除 |
| `test-lockout`、`PSO-LockoutTest` | ユーザー、PSO | [4.12節](#ch30-observe-lockout-test)で作成・確認 | [4.12節](#ch30-observe-lockout-test)の末尾で削除 |

障害を調べるときは、まず[2.5.3節](#ch30-observe-domain-policy)や[4.11節](#ch30-observe-bad-password)でポリシーの値と DC ごとの状態を集めてください。次に[4.3節](#ch30-observe-metadata)のメタデータで、変更がどの DC まで届いたかを確かめてください。必要なら[4.5節](#ch30-observe-audit)と[4.6節](#ch30-observe-pdc-notify)の記録も確認してください。繰り返すロックアウトの発信元は、[第70章](70-troubleshooting-diagnostics.md#ch70-lockout-source)の手順でたどれます。

<a id="ch30-observe-pso" name="ch30-observe-pso"></a>

### 4.2 ユーザーに適用される PSO を確認する

Active Directory 管理センター（`dsac.exe`）の `System` → `Password Settings Container` を開くと、登録済みのきめ細かいパスワードポリシー（PSO）と優先順位を GUI で一覧でき、PowerShell の `Get-ADFineGrainedPasswordPolicy` や `Get-ADUserResultantPasswordPolicy` で同じ内容とユーザーへの実効値を取得できます。この手順では、ドメインにある PSO と、[2.6.2節](#ch30-fgpp-resultant)の規則でユーザーに適用される PSO を確認できます。直接の PSO とグループの PSO の両方があるときに、どちらが選ばれるかも確認できます。試験用の PSO を作成して適用するため Domain Admins 相当の権限が必要であり、ドメインコントローラー（コマンド例の `dc01`）または RSAT を導入した管理端末の PowerShell で実行してください。対象ユーザーとグループのパスワード要件が一時的に変わりますが、末尾の `finally` ブロックで適用を外して PSO・グループ・ユーザーを削除します。

```powershell
# 前提：試験用のグローバル グループとユーザーを作成し、グループへ所属させる
$initPw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N').Substring(0, 16) + 'Aa1!') -AsPlainText -Force
New-ADGroup -Name 'PSO-Test-Group' -GroupScope Global -GroupCategory Security -Server dc01.ad.example.com
New-ADUser -Name 'test-pso-user' -SamAccountName 'test-pso-user' -AccountPassword $initPw -Enabled $false -Server dc01.ad.example.com
Add-ADGroupMember -Identity 'PSO-Test-Group' -Members 'test-pso-user' -Server dc01.ad.example.com

try {
    # 試験用のグループ PSO（優先順位 10）と直接適用 PSO（優先順位 20）を作成して適用する
    New-ADFineGrainedPasswordPolicy -Name 'PSO-Group' -Precedence 10 `
        -MinPasswordLength 10 -LockoutThreshold 5 -LockoutDuration '00:15:00' `
        -LockoutObservationWindow '00:15:00' -ComplexityEnabled $true `
        -PasswordHistoryCount 24 -MaxPasswordAge '42.00:00:00' -MinPasswordAge '1.00:00:00' `
        -ReversibleEncryptionEnabled $false -Server dc01.ad.example.com
    Add-ADFineGrainedPasswordPolicySubject -Identity 'PSO-Group' `
        -Subjects 'PSO-Test-Group' -Server dc01.ad.example.com

    New-ADFineGrainedPasswordPolicy -Name 'PSO-Direct' -Precedence 20 `
        -MinPasswordLength 12 -LockoutThreshold 3 -LockoutDuration '00:15:00' `
        -LockoutObservationWindow '00:15:00' -ComplexityEnabled $true `
        -PasswordHistoryCount 24 -MaxPasswordAge '42.00:00:00' -MinPasswordAge '1.00:00:00' `
        -ReversibleEncryptionEnabled $false -Server dc01.ad.example.com
    Add-ADFineGrainedPasswordPolicySubject -Identity 'PSO-Direct' `
        -Subjects 'test-pso-user' -Server dc01.ad.example.com

    # 1. 両方の PSO が適用された状態で結果の PSO を確認する（画面30-10a）
    Get-ADFineGrainedPasswordPolicy -Filter * -Server dc01.ad.example.com |
        Format-Table Name, Precedence, MinPasswordLength, LockoutThreshold, AppliesTo -AutoSize

    Get-ADUserResultantPasswordPolicy -Identity 'test-pso-user' -Server dc01.ad.example.com |
        Select-Object Name, Precedence, MinPasswordLength, LockoutThreshold | Format-List

    Get-ADUser -Identity 'test-pso-user' -Server dc01.ad.example.com `
        -Properties msDS-ResultantPSO, msDS-PSOApplied |
        Format-List Name, msDS-ResultantPSO, msDS-PSOApplied

    # 2. 直接の PSO を外してグループの PSO へ切り替わることを確認する（画面30-10b）
    Remove-ADFineGrainedPasswordPolicySubject -Identity 'PSO-Direct' `
        -Subjects 'test-pso-user' -Server dc01.ad.example.com -Confirm:$false

    Get-ADUserResultantPasswordPolicy -Identity 'test-pso-user' -Server dc01.ad.example.com |
        Select-Object Name, Precedence, MinPasswordLength, LockoutThreshold | Format-List

    Get-ADUser -Identity 'test-pso-user' -Server dc01.ad.example.com `
        -Properties msDS-ResultantPSO, msDS-PSOApplied |
        Format-List Name, msDS-ResultantPSO, msDS-PSOApplied
} finally {
    # 後片付け：試験用の PSO、グループ、ユーザーを削除する
    foreach ($pso in 'PSO-Direct', 'PSO-Group') {
        Set-ADFineGrainedPasswordPolicy -Identity $pso `
            -ProtectedFromAccidentalDeletion $false -Server dc01.ad.example.com -ErrorAction SilentlyContinue
        Remove-ADFineGrainedPasswordPolicy -Identity $pso `
            -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
    }
    Remove-ADUser -Identity 'test-pso-user' -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADGroup -Identity 'PSO-Test-Group' -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch30-screen-verify-25-02-a" name="ch30-screen-verify-25-02-a"></a>

![画面30-10a 直接適用とグループ適用の PSO が両方ある状態](../images/captures/VERIFY-30-02-a.png)

**画面30-10a**　直接適用とグループ適用の PSO が両方ある状態

<a id="ch30-screen-verify-25-02-b" name="ch30-screen-verify-25-02-b"></a>

![画面30-10b 直接適用の PSO を外してグループの PSO に切り替わった状態](../images/captures/VERIFY-30-02-b.png)

**画面30-10b**　直接適用の PSO を外してグループの PSO に切り替わった状態

`test-pso-user` が属するグローバル グループ `PSO-Test-Group` に優先順位 `10` の `PSO-Group` を適用し、`test-pso-user` に直接、優先順位 `20` の `PSO-Direct` を適用した状態で実行すると、[画面30-10a](#ch30-screen-verify-25-02-a)のようになります。数値の小さい `10` の `PSO-Group` があるにもかかわらず、`Get-ADUserResultantPasswordPolicy` の結果も `msDS-ResultantPSO` の値も `PSO-Direct`（最小 12文字、しきい値 3）になっており、直接の PSO がグループの PSO より優先されることが分かります。続いて `Remove-ADFineGrainedPasswordPolicySubject` で `PSO-Direct` の直接の適用を外すと、[画面30-10b](#ch30-screen-verify-25-02-b)のように `msDS-PSOApplied` が空になり、`msDS-ResultantPSO` と適用される PSO が `PSO-Group`（優先順位 `10`、最小 10文字、しきい値 5）へ切り替わります。

#### 4.2.1 きめ細かいパスワードポリシー（PSO）の有無でパスワードの設定結果が変わる

PSO が適用されていない状態（既定のドメイン ポリシー：最小 7文字）と、最小 16文字の PSO を適用した状態では、同じ試験用ユーザーに対する同じ 10文字パスワードの設定結果が次のように変わります。

| 状態 | 実効ポリシー（最小文字数） | 10文字パスワードの設定結果 |
| --- | --- | --- |
| OFF（PSO 未適用） | 既定のドメイン ポリシー（7文字） | **成功**する |
| ON（最小 16文字の PSO を適用） | 適用した PSO（16文字） | **`The password does not meet the length, complexity, or history requirement of the domain.`** で拒否される |

ドメインコントローラー（コマンド例の `dc01`）または管理端末で Domain Admins 相当の権限を持つ PowerShell から、OFF → ON → 元の状態へ戻す手順を実行します。

> [!WARNING]
> 次のスクリプトは試験用ユーザーに一時的な PSO を適用してパスワードを変更し、`finally` ブロックで PSO の適用解除・削除まで実行します。途中で中断した場合は `finally` 内のコマンドを手動で実行して元の状態に戻してください。

```powershell
# 準備：試験用ユーザー test-fgpp を乱数パスワードで作成する
$initPw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N').Substring(0, 16) + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'test-fgpp' -AccountPassword $initPw -Enabled $false -Server dc01.ad.example.com

try {
    # 1) OFF（PSO 未適用・既定ドメインポリシー最小 7 文字）：10 文字の乱数パスワードが成功する
    $pw10 = ConvertTo-SecureString ([guid]::NewGuid().ToString('N').Substring(0, 7) + 'Aa1') -AsPlainText -Force
    Set-ADAccountPassword -Identity 'test-fgpp' -Reset -NewPassword $pw10 -Server dc01.ad.example.com

    # 2) ON（最小 16 文字の PSO を作成して適用）：同じ 10 文字パスワードが拒否される
    New-ADFineGrainedPasswordPolicy -Name 'PSO-Min16Test' -Precedence 5 `
        -MinPasswordLength 16 -ComplexityEnabled $true -PasswordHistoryCount 24 `
        -MaxPasswordAge '42.00:00:00' -MinPasswordAge '0.00:00:00' `
        -LockoutThreshold 0 -LockoutDuration '00:15:00' -LockoutObservationWindow '00:15:00' `
        -ReversibleEncryptionEnabled $false -Server dc01.ad.example.com
    Add-ADFineGrainedPasswordPolicySubject -Identity 'PSO-Min16Test' `
        -Subjects 'test-fgpp' -Server dc01.ad.example.com
    try {
        Set-ADAccountPassword -Identity 'test-fgpp' -Reset -NewPassword $pw10 -Server dc01.ad.example.com -ErrorAction Stop
    } catch {
        "[ON: PSO Min16] $($_.Exception.Message)"
    }
} finally {
    # 3) 元に戻す：PSO の適用解除・削除と試験用ユーザーの削除（既定ドメインポリシーへ復帰）
    Remove-ADFineGrainedPasswordPolicySubject -Identity 'PSO-Min16Test' -Subjects 'test-fgpp' -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
    Set-ADFineGrainedPasswordPolicy -Identity 'PSO-Min16Test' -ProtectedFromAccidentalDeletion $false -Server dc01.ad.example.com -ErrorAction SilentlyContinue
    Remove-ADFineGrainedPasswordPolicy -Identity 'PSO-Min16Test' -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADUser -Identity 'test-fgpp' -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
}
```

実機で確認すると、PSO を外した直後から再び既定のドメイン ポリシーが適用されます。ドメイン全体の最小文字数を上げずに特権アカウントなど一部の対象だけ要件を引き上げたい場合、このように PSO の有無で即座に動作を切り替えられます。

<a id="ch30-observe-metadata" name="ch30-observe-metadata"></a>

### 4.3 パスワードの属性の複製メタデータを確認する

パスワードの属性がどの DC で書き込まれ、ほかの DC へ届いたかを、複製のメタデータで確かめます（仕組みは[2.2.4節](#ch30-ad-storage-access)と[3.1.1節](#ch30-replication-notify)）。値そのものは表示されません。ドメインコントローラー（コマンド例の `dc01`）または RSAT を導入した管理端末の PowerShell で、試験用ユーザー `test-pw` を作成して実行してください。`test-pw` は続く[4.5節](#ch30-observe-audit)・[4.6節](#ch30-observe-pdc-notify)・[4.11節](#ch30-observe-bad-password)でも使い、[4.11節](#ch30-observe-bad-password)の末尾で削除します。この節だけを単独で実行した場合は、確認後に `Remove-ADUser -Identity 'test-pw' -Confirm:$false` で削除してください。パスワードのリセットを伴う場合は Reset Password の権限が必要です。

> [!WARNING]
> 試験用ユーザーの作成とパスワードのリセットを伴うため、Reset Password およびユーザー作成権限が必要です。試験用ユーザーだけを対象にしてください。

```powershell
# 試験用ユーザー test-pw が未作成なら作成する（4.5・4.6・4.11 節でも使用）
if (-not (Get-ADUser -Filter "SamAccountName -eq 'test-pw'" -Server dc01.ad.example.com)) {
    $initPw = Read-Host -AsSecureString 'test-pw の初期パスワード'
    New-ADUser -Name 'test-pw' -SamAccountName 'test-pw' -AccountPassword $initPw -Enabled $true -Server dc01.ad.example.com
}

# PDC エミュレーターでない DC（dc02）で試験用ユーザーのパスワードをリセットする
Set-ADAccountPassword -Identity 'test-pw' -Reset -Server dc02.ad.example.com `
    -NewPassword (Read-Host -AsSecureString 'test-pw の新しいパスワード')

# 複製後に 2 台の DC でパスワード関連属性のメタデータを比較する
$userDn = (Get-ADUser -Identity 'test-pw' -Server dc01.ad.example.com).DistinguishedName
$pat = 'Loc\.USN|unicodePwd|ntPwdHistory|pwdLastSet|supplementalCredentials|dBCSPwd|lmPwdHistory|lockoutTime|badPwdCount|badPasswordTime'
repadmin /showobjmeta dc01.ad.example.com $userDn | Select-String -Pattern $pat
repadmin /showobjmeta dc02.ad.example.com $userDn | Select-String -Pattern $pat
```

<a id="ch30-screen-verify-25-04" name="ch30-screen-verify-25-04"></a>

![画面30-11 2つの DC で一致するパスワード属性の複製メタデータ](../images/captures/VERIFY-30-04.png)

**画面30-11**　2つの DC で一致するパスワード属性の複製メタデータ

PDC エミュレーターでない別の DC で `test-pw` のパスワードをリセットし、複製後に 2台の DC で `repadmin /showobjmeta` の該当属性を抜き出すと、[画面30-11](#ch30-screen-verify-25-04)のようになります。`dBCSPwd`、`unicodePwd`、`ntPwdHistory`、`pwdLastSet`、`lmPwdHistory` はどちらも `Originating DSA` がリセットを受け付けた DC（`DC02`）、`Org.USN` が `162221`、`Ver` が `5`、`supplementalCredentials` は `Org.USN` が `162222`、`Ver` が `4` で、2台の DC の発生元とバージョン番号が一致しています。`Loc.USN` だけは各 DC 固有の番号（PDC エミュレーター側は `173137`、リセットを受け付けた DC 側は `162221` と `162222`）になっています。あわせて検索条件 `$pat` に含めた `badPwdCount` と `badPasswordTime` は複製されない属性のため、どちらの一覧にも現れません。

<a id="ch30-observe-pwdlastset-zero-minusone" name="ch30-observe-pwdlastset-zero-minusone"></a>

### 4.4 pwdLastSet の切り替えによる有効期限計算値の変化を確認する

ユーザーの `pwdLastSet` に `0`（次回ログオン時に変更が必要）と `-1`（現在時刻への更新）を書き込んだとき、[2.4.7節](#ch30-change-reset-pwdlastset)で説明した構築属性 `msDS-UserPasswordExpiryTimeComputed` がどう変わるかを確かめます。試験用の一時 OU と無効状態のユーザーを作成して削除するため、OU とユーザーの作成権限が必要であり、ドメインコントローラー（コマンド例の `dc01`）または管理端末の PowerShell で実行します。`finally` ブロックで一時ユーザーと試験用 OU を削除して元の状態に戻します。

> [!WARNING]
> 試験用の一時 OU と無効ユーザーを作成し、`pwdLastSet` を書き換えます。末尾の `finally` ブロックで元の状態へ戻します。

```powershell
$domainDn = (Get-ADDomain -Server dc01.ad.example.com).DistinguishedName
$ouDn = "OU=TempPwdExpiryTest,$domainDn"
New-ADOrganizationalUnit -Name 'TempPwdExpiryTest' -Path $domainDn `
    -ProtectedFromAccidentalDeletion $false -Server dc01.ad.example.com
try {
    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    New-ADUser -Name 'test-pls' -SamAccountName 'test-pls' -Path $ouDn -AccountPassword $pw `
        -Enabled $false -Server dc01.ad.example.com

    Set-ADUser -Identity 'test-pls' -Replace @{ pwdLastSet = 0 } -Server dc01.ad.example.com
    $s0 = Get-ADUser -Identity 'test-pls' -Properties pwdLastSet, 'msDS-UserPasswordExpiryTimeComputed' `
        -Server dc01.ad.example.com

    Set-ADUser -Identity 'test-pls' -Replace @{ pwdLastSet = -1 } -Server dc01.ad.example.com
    $s1 = Get-ADUser -Identity 'test-pls' -Properties pwdLastSet, 'msDS-UserPasswordExpiryTimeComputed' `
        -Server dc01.ad.example.com

    @(
        [pscustomobject]@{ Step = 'Set 0';  pwdLastSet = $s0.pwdLastSet; Expiry = $s0.'msDS-UserPasswordExpiryTimeComputed' }
        [pscustomobject]@{ Step = 'Set -1'; pwdLastSet = $s1.pwdLastSet; Expiry = $s1.'msDS-UserPasswordExpiryTimeComputed' }
    ) | Format-Table -AutoSize
} finally {
    Remove-ADUser -Identity 'test-pls' -Confirm:$false -Server dc01.ad.example.com -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ouDn -Recursive -Confirm:$false `
        -Server dc01.ad.example.com -ErrorAction SilentlyContinue
}
```

<a id="ch30-screen-verify-25-12" name="ch30-screen-verify-25-12"></a>

![画面30-12 pwdLastSet=0 と pwdLastSet=-1 における msDS-UserPasswordExpiryTimeComputed 比較](../images/captures/VERIFY-30-12.png)

**画面30-12**　pwdLastSet=0 と pwdLastSet=-1 における msDS-UserPasswordExpiryTimeComputed 比較

[画面30-12](#ch30-screen-verify-25-12)の 1行目（`Set 0`）では、`pwdLastSet` が `0` になると同時に、有効期限の構築属性 `Expiry`（`msDS-UserPasswordExpiryTimeComputed`）も `0`（すでに期限切れで次回ログオン時に変更が必要）になります。2行目（`Set -1`）で `-1` を書き込むと、DC は書き込み時点の UTC FILETIME（`134401256398485063`）を `pwdLastSet` に格納します。`Expiry` には、この値にドメインの `maxPwdAge`（42日＝`36288000000000`、100 ナノ秒単位）を足した `134437544398485063` が返ります。

<a id="ch30-observe-audit" name="ch30-observe-audit"></a>

### 4.5 パスワードの変更とリセットの監査イベントを確認する

パスワードの変更（`4723`）とリセット（`4724`）の記録を確かめます（ロックアウトの `4740` と解除の `4767` は[4.12節](#ch30-observe-lockout-test)、監査の仕組みは[3.3.5節](#ch30-exposure-audit)）。監査の設定が有効でなければ記録は残らないので、ドメインコントローラー（コマンド例の `dc01`）の管理者 PowerShell で、先に `auditpol` を使って `User Account Management` の設定を確認します。[4.3節](#ch30-observe-metadata)で作成した試験用ユーザー `test-pw` を使います（この節だけを単独で実行するときは、同節と同様に `test-pw` を作成し、確認後に `Remove-ADUser` で削除してください）。

> [!WARNING]
> パスワードのリセットと変更を実行するため、Reset Password の権限が必要です。既存の業務アカウントには実行せず、試験用のユーザーだけを対象にしてください。

ドメイン既定の最短有効期間（`MinPasswordAge`＝1日）が適用された状態では、リセット直後の本人変更が拒否されます。続けてイベント `4723` の成功を確かめられるよう、次の手順 2 ではスクリプト内で `test-pw` に `MinPasswordAge = 0` の一時 PSO を適用し、`finally` ブロックで削除します。

```powershell
auditpol /get /subcategory:'{0CCE9235-69AE-11D9-BED3-505054503030}'

# 1. リセット（イベント 4724 が記録される）
$pw1 = Read-Host -AsSecureString 'test-pw の一時パスワード'
Set-ADAccountPassword -Identity 'test-pw' -Reset -NewPassword $pw1 -Server dc01.ad.example.com

# 2. 最短有効期間 0 の一時 PSO を適用したうえで、現在のパスワードを示した変更を行う（イベント 4723 が記録される）
New-ADFineGrainedPasswordPolicy -Name 'PSO-MinAge0Test' -Precedence 5 `
    -MinPasswordLength 7 -ComplexityEnabled $true -PasswordHistoryCount 24 `
    -MaxPasswordAge '42.00:00:00' -MinPasswordAge '0.00:00:00' `
    -LockoutThreshold 0 -LockoutDuration '00:15:00' -LockoutObservationWindow '00:15:00' `
    -ReversibleEncryptionEnabled $false -Server dc01.ad.example.com
Add-ADFineGrainedPasswordPolicySubject -Identity 'PSO-MinAge0Test' -Subjects 'test-pw' -Server dc01.ad.example.com
try {
    $pw2 = Read-Host -AsSecureString 'test-pw の変更後パスワード'
    Set-ADAccountPassword -Identity 'test-pw' -OldPassword $pw1 -NewPassword $pw2 -Server dc01.ad.example.com
} finally {
    Remove-ADFineGrainedPasswordPolicySubject -Identity 'PSO-MinAge0Test' -Subjects 'test-pw' -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
    Set-ADFineGrainedPasswordPolicy -Identity 'PSO-MinAge0Test' -ProtectedFromAccidentalDeletion $false -Server dc01.ad.example.com -ErrorAction SilentlyContinue
    Remove-ADFineGrainedPasswordPolicy -Identity 'PSO-MinAge0Test' -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
}
```

リセットと変更を実行したあと、2台の DC の `Security` ログからイベント ID `4723`・`4724` の一覧（[画面30-13c](#ch30-screen-verify-25-06-a)）と `test-pw` を対象とするイベントの内容（[画面30-13a](#ch30-screen-verify-25-06-b)・[画面30-13b](#ch30-screen-verify-25-06-b-4724)）を PowerShell で取得します（イベント ビューアーの `Windows Logs` → `Security`（Windows ログ → セキュリティ）でも同じイベント ID で絞り込めます）。

```powershell
Invoke-Command -ComputerName dc01.ad.example.com, dc02.ad.example.com -ScriptBlock {
    Get-WinEvent -MaxEvents 8 -FilterHashtable @{ LogName = 'Security'; Id = 4723, 4724, 4740, 4767 } -ErrorAction SilentlyContinue |
        Select-Object @{ n = 'DC'; e = { $env:COMPUTERNAME } }, TimeCreated, Id, @{ n = 'Summary'; e = { ($_.Message -split "`r?`n")[0] } }
} | Sort-Object TimeCreated -Descending | Select-Object -First 10 DC, TimeCreated, Id, Summary | Format-Table -AutoSize

foreach ($id in 4724, 4723) {
    Get-WinEvent -ComputerName dc01.ad.example.com -LogName 'Security' `
        -FilterXPath "*[System[EventID=$id] and EventData[Data[@Name='TargetUserName']='test-pw']]" -MaxEvents 1 |
        Select-Object TimeCreated, Id, KeywordsDisplayNames, @{ n = 'Message'; e = { ($_.Message -split "`r?`n")[0..13] -join "`n" } } |
        Format-List
}
```

イベントビューアー（`eventvwr.msc`）の `Windows Logs` → `Security` で **［現在のログをフィルター］**（`Filter Current Log...`）→ **［XML］** タブ → **［手動でクエリを編集する］** に次の XPath 1.0 式を指定すると、パスワード変更（`4723`）とパスワード リセット（`4724`）を絞り込めます。同じ式は `Get-WinEvent -LogName 'Security' -FilterXPath` にも使えます。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。まず単一 DC 上のイベントビューアーで `4723` と `4724` の **［イベントのプロパティ］**（**［全般］** タブ）を確認し、複数 DC 横断の一覧取得には前掲の PowerShell コマンドを使います。

```xml
*[System[(EventID=4723 or EventID=4724)]]
```

<a id="ch30-screen-verify-25-06-b" name="ch30-screen-verify-25-06-b"></a>

![画面30-13a イベントビューアーのイベントのプロパティ（全般タブ）で確認したパスワード変更（イベント 4723）](../images/captures/VERIFY-30-06-b.png)

**画面30-13a**　イベントビューアーのイベントのプロパティ（全般タブ）で確認したパスワード変更（イベント 4723）

<a id="ch30-screen-verify-25-06-b-4724" name="ch30-screen-verify-25-06-b-4724"></a>

![画面30-13b イベントビューアーのイベントのプロパティ（全般タブ）で確認したパスワードリセット（イベント 4724）](../images/captures/VERIFY-30-06-b-4724.png)

**画面30-13b**　イベントビューアーのイベントのプロパティ（全般タブ）で確認したパスワードリセット（イベント 4724）

<a id="ch30-screen-verify-25-06-a" name="ch30-screen-verify-25-06-a"></a>

![画面30-13c User Account Management の監査設定と 2台の DC を横断した 4723・4724 の一覧](../images/captures/VERIFY-30-06-a.png)

**画面30-13c**　User Account Management の監査設定と 2台の DC を横断した 4723・4724 の一覧

[画面30-13a](#ch30-screen-verify-25-06-b)（`4723`：`An attempt was made to change an account's password.`）と[画面30-13b](#ch30-screen-verify-25-06-b-4724)（`4724`：`An attempt was made to reset an account's password.`）の **［イベントのプロパティ］**（**［全般］** タブ）では、どちらも `Target Account` に操作の対象のユーザー、`Subject` に操作を呼び出した実行コンテキスト（管理者のアカウントや `DC01$`／`S-1-5-18`）が記録されます。どちらのイベントも試みの成否にかかわらず同じイベント ID で記録されるため、実際に変更・リセットが成功したか拒否されたかは `Keywords`（`Audit Success` か `Audit Failure` か）で見分けます。続けて 2台の DC を横断して照会した[画面30-13c](#ch30-screen-verify-25-06-a)では、`auditpol` で `User Account Management` が `Success` になっており、リセットを受けた各 DC に `4724`、本人変更を受けた DC に `4723` がそれぞれの処理時刻とともに残っていることが分かります。

| イベント ID | ログ名 | ソース / タスク | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `4723` | `Security` | `Microsoft-Windows-Security-Auditing` / `User Account Management` | `An attempt was made to change an account's password.`、`Subject`（実行主体）、`Target Account`（対象ユーザー） | 現在のパスワードを示した本人変更（Change Password）が試みられた（成否は `Keywords` で確認） |
| `4724` | `Security` | `Microsoft-Windows-Security-Auditing` / `User Account Management` | `An attempt was made to reset an account's password.`、`Subject`（管理者または `DC01$`／`S-1-5-18`）、`Target Account`（対象ユーザー） | 現在のパスワードを使わないリセット（Reset Password）が試みられた（成否は `Keywords` で確認） |

パスワードの変更（`4723`）とリセット（`4724`）では、必要な現在のパスワード、イベントが記録される DC、`Subject` に入る主体が異なります。

| 比較項目 | パスワード変更（`4723`） | パスワードリセット（`4724`） |
| --- | --- | --- |
| 現在のパスワード | 必要 | 不要（`Reset Password` 権利で上書き） |
| イベントが記録される DC | 変更を受け付けた DC の `Security` ログ | リセットを受け付けた DC の `Security` ログ |
| `Subject` に入る主体 | 変更を呼び出した利用者または要求元の実行コンテキスト | リセットを実行した管理者アカウント（またはローカルシステム経由なら `DC01$` / `S-1-5-18`） |

<a id="ch30-observe-pdc-notify" name="ch30-observe-pdc-notify"></a>

### 4.6 PDC エミュレーターへの通知の記録を確認する

PDC エミュレーターでない DC でパスワードをリセットしたときに、その DC が PDC エミュレーターへ通知を送った記録（`3037`）と、PDC エミュレーターが処理した記録（`3035`）を確かめます（通知の仕組みは[3.1.1節](#ch30-replication-notify)）。どちらも Windows Server 2022 以降の DC で、診断ログのレベルを `4` に上げたときに `Directory Service` ログへ記録されます。ドメインコントローラー（コマンド例の `dc01`）または管理端末の管理者 PowerShell で、[4.3節](#ch30-observe-metadata)で作成した試験用ユーザー `test-pw` を使って実行してください。

> [!WARNING]
> 次のスクリプトは DC の診断ログ設定（`27 PDC Password Update Notifications`）を一時的に `4` へ変更するため、Domain Admins 相当の権限が必要です。スクリプトは変更前の値を `$prev` に控えて `finally` ブロックで元の値へ戻しますが、中断した場合はレジストリ値が元の値（未設定時は `0`）に戻っていることを必ず確かめてください。

```powershell
(Get-ADDomain -Server dc01.ad.example.com).PDCEmulator

# 変更前の診断ログ設定を控え、ON（4）にして PDC 以外の DC（dc02）で試験用ユーザーをリセットする
$diag = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics'
$valName = '27 PDC Password Update Notifications'
$prev = Invoke-Command -ComputerName dc01.ad.example.com, dc02.ad.example.com -ScriptBlock {
    [pscustomobject]@{
        DC    = $env:COMPUTERNAME
        Value = (Get-ItemProperty -Path $using:diag -Name $using:valName -ErrorAction SilentlyContinue).($using:valName)
    }
}
try {
    Invoke-Command -ComputerName dc01.ad.example.com, dc02.ad.example.com -ScriptBlock {
        Set-ItemProperty -Path $using:diag -Name $using:valName -Value 4
    }

    Set-ADAccountPassword -Identity 'test-pw' -Reset -Server dc02.ad.example.com `
        -NewPassword (Read-Host -AsSecureString 'test-pw の新しいパスワード')
} finally {
    # 確認後に診断ログを元の値へ戻す（4.11 節へ進まずここで終了する場合は Remove-ADUser -Identity 'test-pw' -Server dc01.ad.example.com -Confirm:$false で試験用ユーザーも削除する）
    foreach ($p in $prev) {
        $restore = if ($null -ne $p.Value) { $p.Value } else { 0 }
        Invoke-Command -ComputerName "$($p.DC).ad.example.com" -ScriptBlock {
            Set-ItemProperty -Path $using:diag -Name $using:valName -Value $using:restore
        }
    }
}
```

PDC エミュレーターと、リセットを受け付けた DC でイベント ビューアー（`eventvwr.msc`）を開き、`Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service）を選択して `Filter Current Log`（現在のログをフィルター）でイベント ID に `3035, 3037`（失敗も見る場合は `3035, 3036, 3037, 3038`）を指定します。

<a id="ch30-screen-verify-25-07" name="ch30-screen-verify-25-07"></a>

![画面30-14 イベントビューアーで見た Directory Service ログ（イベント 3035）](../images/captures/VERIFY-30-07.png)

**画面30-14**　イベントビューアーで見た Directory Service ログ（イベント 3035）

[画面30-14](#ch30-screen-verify-25-07)は、PDC エミュレーターの `Directory Service` ログに記録されたイベント `3035` のプロパティ画面です。記録内容と読み方は次のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Directory Service` | Active Directory データベースとサービスの運用ログ |
| ソース | `ActiveDirectory_DomainService`（プロバイダー名 `Microsoft-Windows-ActiveDirectory_DomainService`） | AD DS コアサービスからの記録 |
| イベント ID | `3035`（送信側 DC では `3037`） | PDC エミュレーターが他 DC からのパスワード更新通知を受信・処理したことを示す |
| レベル / タスク | `Information` / `PDC Password Updates` | 通常の複製スケジュールを待たない緊急の通知処理 |
| 主な内容 | `BDC: DC02`、`User: CN=test-pw,CN=Users,DC=ad,DC=example,DC=com`（対象ユーザーの [DN](../GLOSSARY.md#term-dn)）、`User RID: 1385` | `DC02` で起きたパスワード更新が即座に PDC エミュレーターへ伝わったことが分かる（失敗時は `3036`／`3038`。作成直後のユーザーのパスワードを複製の遅延の内に設定したときは、`3038` に `c0000225`（STATUS_NOT_FOUND）が想定される） |

診断ログ設定 `27 PDC Password Update Notifications` の OFF と ON で変わる出力は次のとおりです。

| `27 PDC Password Update Notifications` | 通常の通知動作 | `Directory Service` ログへの出力 |
| --- | --- | --- |
| OFF（`0`・既定） | PDC エミュレーターへの即時通知自体は行われる | 成功イベント `3035`・`3037` は記録されない |
| ON（`4`） | 同じ即時通知が行われる | 送信側に `3037`、PDC 側に `3035` が記録される（調査後は `0` に戻す） |

<a id="ch30-observe-password-protection" name="ch30-observe-password-protection"></a>

### 4.7 Password Protection の DC エージェントの記録を確認する

Microsoft Entra Password Protection のプロキシと DC エージェントを導入して DC を再起動し、ポリシーを監査モードに設定すると、[3.2.2節](#ch30-filters-entra)と[3.2.3節](#ch30-filters-modes)で説明した検査結果が専用のイベント ログに記録されます。イベント ビューアーでは `Applications and Services Logs` → `Microsoft` → `AzureADPasswordProtection` → `DCAgent` → `Admin`（アプリケーションとサービス ログ → Microsoft → AzureADPasswordProtection → DCAgent → Admin）を開いて確認します。PowerShell で照会するときは、ドメインコントローラー（コマンド例の `dc01`）または管理端末で管理者権限を使って実行します。

```powershell
Get-WinEvent -ListLog '*AzureADPasswordProtection*' -ComputerName dc01.ad.example.com |
    Format-Table LogName, RecordCount, IsEnabled -AutoSize

$adminLog = (Get-WinEvent -ListLog '*AzureADPasswordProtection*DCAgent*Admin*' `
                -ComputerName dc01.ad.example.com).LogName
Get-WinEvent -ComputerName dc01.ad.example.com -LogName $adminLog -MaxEvents 20 |
    Where-Object { $_.Id -in 10014, 10015, 10016, 10017, 10024, 10025, 30006, 30007 } |
    Select-Object TimeCreated, Id, @{ n = 'Summary'; e = { ($_.Message -split "`r?`n")[0] } }
```

DC エージェントを導入していない環境では、1つ目のコマンドはログを返しません。導入済みの監査モード環境で組織の禁止語を含むパスワードへリセットすると、Admin ログに、監査モードで受け付けた設定のイベント `10025` と、同じ `CorrelationId` を持つ `30007` が記録されます。`30006` は、適用中のポリシーを読み込んだときに記録されます。強制モードでは違反したパスワードが拒否されます。

<a id="ch30-observe-ds-replication-audit-4662" name="ch30-observe-ds-replication-audit-4662"></a>

### 4.8 Directory Service Access の監査設定とイベント 4662・SACL ON/OFF の差を確認する

イベント `4662` は、`Directory Service Access` サブカテゴリーの監査設定と、ドメインのルートの SACL の両方がそろったときに記録されます。この節では、この 2 つの設定と、Security ログの `4662` を続けて確認します（`Directory Service Replication` との違いも見ます。仕組みは[3.3.2節](#ch30-exposure-replication-rights)と[3.3.5節](#ch30-exposure-audit)）。

イベント ビューアー（`eventvwr.msc`）では `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、`Filter Current Log`（現在のログをフィルター）でイベント ID `4662`（属性変更の監査も確認する場合は `5136`）を指定します。DC 上で管理者権限を使って構成とイベントをまとめて確認する例は次のとおりです。

```powershell
# ドメイン コントローラー（dc01）の管理者 PowerShell で実行する
Import-Module ActiveDirectory
auditpol /get /subcategory:'Directory Service Access','Directory Service Replication'

# ドメインのルートの SACL 先頭 6 行を一覧表示する（画面30-15a）
(Get-Acl 'AD:\DC=ad,DC=example,DC=com' -Audit).Audit |
    Select-Object -First 6 IdentityReference, ActiveDirectoryRights, AuditFlags |
    Format-Table -AutoSize

# ExtendedRight の対象範囲（AuditFlags と ObjectType）を省略せず確認する例
(Get-Acl 'AD:\DC=ad,DC=example,DC=com' -Audit).Audit |
    Where-Object { $_.ActiveDirectoryRights -match 'ExtendedRight' } |
    Select-Object -First 6 IdentityReference, ActiveDirectoryRights, ObjectType, AuditFlags, InheritanceType |
    Format-List

Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4662 } -MaxEvents 4 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, TaskDisplayName -AutoSize
```

<a id="ch30-screen-verify-25-18" name="ch30-screen-verify-25-18"></a>

![画面30-15a Directory Service Access 監査設定・ドメインルート SACL・イベント 4662 の確認](../images/captures/VERIFY-30-18.png)

**画面30-15a**　Directory Service Access 監査設定・ドメインルート SACL・イベント 4662 の確認

<a id="ch30-screen-verify-25-18-ev" name="ch30-screen-verify-25-18-ev"></a>

![画面30-15b イベントビューアーのイベントのプロパティ（全般タブ）で確認した Security イベント 4662](../images/captures/VERIFY-30-18-ev.png)

**画面30-15b**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した Security イベント 4662

<a id="ch30-screen-verify-25-18-ev-xml" name="ch30-screen-verify-25-18-ev-xml"></a>

![画面30-15c イベントビューアーのイベントのプロパティ（詳細・XML 表示）で確認した 4662 の Properties 要素](../images/captures/VERIFY-30-18-ev-xml.png)

**画面30-15c**　イベントビューアーのイベントのプロパティ（詳細・XML 表示）で確認した 4662 の Properties 要素

イベントビューアーの `Windows Logs` → `Security` で **［現在のログをフィルター］** → **［XML］** タブ → **［手動でクエリを編集する］**（または `Get-WinEvent -LogName 'Security' -FilterXPath`）に次の XPath 1.0 式を指定すると、イベント `4662` を抽出できます。[画面30-15b](#ch30-screen-verify-25-18-ev)の **［全般］** タブでは対象オブジェクトと操作・プロパティ GUID を確認でき、[画面30-15c](#ch30-screen-verify-25-18-ev-xml)の **［詳細］** タブ（XML 表示）では `EventData` の `Properties` フィールド名を確認できます。

```xml
*[System[(EventID=4662)]]
```

[画面30-15a](#ch30-screen-verify-25-18)の 3つの出力から、`Directory Service Access` が `Success and Failure`、ドメインのルートの SACL で `BUILTIN\Administrators` と `Domain Users` に `ExtendedRight` 向けの監査エントリが設定されており、`Directory Service Replication` が `No Auditing` のままでも Security ログにイベント `4662` が記録されていることが分かります。現行の Active Directory（Windows Server 2003 以降のスキーマ）における `domainDNS` クラスの既定の SACL では、全拡張権利（`ObjectType` が `00000000-0000-0000-0000-000000000000`）の成功監査（`Success`）は `BUILTIN\Administrators` と `Domain Users` に設定されています。一方、画面の1行目の `Everyone` の既定エントリは `WriteProperty`・`WriteDacl`・`WriteOwner` の成功監査だけで、`ExtendedRight` や失敗監査は含まれません[[73]](#ch30-ref-73)。画面の4〜6行目にも `Everyone` のエントリがあり、権利に `ExtendedRight` を含みますが、この表示からは対象の GUID（`ObjectType`）と継承範囲が分かりません。コンピューター アカウントや管理サービス アカウントなど `Domain Users` 以外の主体による実行も含めて DCSync（`Replicating Directory Changes`／`Replicating Directory Changes All`）を漏れなくイベント `4662` に記録するには、ドメインのルートの SACL に `Everyone` に対する両拡張権利（`1131f6aa-9c07-11d1-f79f-00c04fc2dcd2`・`1131f6ad-9c07-11d1-f79f-00c04fc2dcd2`）の成功監査を追加してください（追加手順と実機出力：[第62章 4.6.1節](62-security-attacks-defense-tier-model.md#ch62-screen-verify-53-06-a-section)）。拡張権利の対象 GUID（`ObjectType`）や継承範囲（`InheritanceType`）まで確認するときは、2つ目の例のとおり `Format-List` で全項目を表示します。ディレクトリ監査に関わる主なイベントの読み方は次のとおりです。

| イベント ID | ログ名 | 必要な監査サブカテゴリー | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `4662` | `Security` | `Directory Service Access`＋対象 SACL | 対象オブジェクトと操作・拡張権利 GUID（例：`Replicating Directory Changes All`） | 資格情報の複製権利の行使（DCSync を含む）やオブジェクト操作を検知できる |
| `5136` | `Security` | `Directory Service Changes`＋対象 SACL | 変更されたオブジェクトの識別名（DN）、属性名、変更種別（`Value Deleted` / `Value Added`） | どの属性値が何から何へ書き換わったかを追跡できる |

#### 4.8.1 オブジェクトの SACL の OFF と ON で変わる監査イベント（5136）

監査ポリシーを有効にするだけではイベントは記録されず、対象オブジェクトまたは親 OU の SACL に監査ルールが入っている必要があります。`Directory Service Changes` 監査ポリシーが有効な DC 上で、試験用の OU とユーザーを使って SACL の OFF と ON を比較すると、動作は次のように変わります。

| 対象 OU の SACL 設定 | 試験用ユーザーの `description` 属性を変更したときの動作 | `Security` ログのイベント `5136` |
| --- | --- | --- |
| OFF（SACL なし） | 監査ポリシーが有効でも対象が監査範囲外 | **0件**（記録されない） |
| ON（`Everyone` の `WriteProperty` 成功監査 SACL を設定） | 変更前の値削除と変更後の値追加がそれぞれ記録される | **2件**記録（`Value Deleted` と `Value Added`） |

`Directory Service Changes` サブカテゴリーは既定で無効（`No Auditing`）です。次のスクリプトは、変更前の監査設定を一時ファイルへ退避してから有効化し、OFF → ON の差を確かめたあと、`finally` ブロックで元の状態へ戻します。ドメインコントローラー（コマンド例の `dc01`）の管理者 PowerShell で実行してください。

> [!WARNING]
> 次のスクリプトは試験用の OU と一時ユーザーを作成し、`Directory Service Changes` の監査設定と SACL を一時的に変更します。スクリプト末尾の `finally` ブロックが監査設定の復元と試験用 OU の削除を行いますが、中断した場合は `auditpol /get` で監査設定が元に戻っていることを確かめてください。

```powershell
# ドメイン コントローラー（dc01）の管理者 PowerShell で実行する
Import-Module ActiveDirectory
$auditBackup = Join-Path $env:TEMP 'auditpol-5136-before.csv'
auditpol /backup /file:$auditBackup | Out-Null
$domainDn = (Get-ADDomain -Server dc01.ad.example.com).DistinguishedName
$ouDn = "OU=TempSaclTest,$domainDn"
New-ADOrganizationalUnit -Name 'TempSaclTest' -Path $domainDn -ProtectedFromAccidentalDeletion $false -Server dc01.ad.example.com
try {
    auditpol /set /subcategory:'{0CCE923C-69AE-11D9-BED3-505054503030}' /success:enable | Out-Null
    New-ADUser -Name 'test-sacl01' -SamAccountName 'test-sacl01' -Path $ouDn -Description 'before' -Enabled $false -Server dc01.ad.example.com

    # 1) OFF（SACL なし）：description を変更してもイベント 5136 は 0 件
    $t0 = Get-Date
    Set-ADUser -Identity 'test-sacl01' -Description 'off-change' -Server dc01.ad.example.com
    $cOff = @(Get-WinEvent -LogName 'Security' -FilterXPath "*[System[EventID=5136] and EventData[Data[@Name='ObjectDN']='CN=test-sacl01,$ouDn']]" -ErrorAction SilentlyContinue |
        Where-Object { $_.TimeCreated -ge $t0 }).Count

    # 2) ON（OU に Everyone の WriteProperty 成功監査 SACL を追加）：description 変更でイベント 5136 が 2 件記録される
    $acl = Get-Acl -Path "AD:\$ouDn" -Audit
    $rule = [System.DirectoryServices.ActiveDirectoryAuditRule]::new(
        [System.Security.Principal.NTAccount]'Everyone',
        [System.DirectoryServices.ActiveDirectoryRights]::WriteProperty,
        [System.Security.AccessControl.AuditFlags]::Success,
        [System.DirectoryServices.ActiveDirectorySecurityInheritance]::All
    )
    $acl.AddAuditRule($rule)
    Set-Acl -Path "AD:\$ouDn" -AclObject $acl

    $t1 = Get-Date
    Set-ADUser -Identity 'test-sacl01' -Description 'on-change' -Server dc01.ad.example.com
    $cOn = @(Get-WinEvent -LogName 'Security' -FilterXPath "*[System[EventID=5136] and EventData[Data[@Name='ObjectDN']='CN=test-sacl01,$ouDn']]" -ErrorAction SilentlyContinue |
        Where-Object { $_.TimeCreated -ge $t1 }).Count

    [pscustomobject]@{ Event5136_SACL_OFF = $cOff; Event5136_SACL_ON = $cOn } | Format-List
} finally {
    # 3) 元に戻す：監査設定を復元し、試験用ユーザーと試験用 OU を削除する
    auditpol /restore /file:$auditBackup | Out-Null
    Remove-Item -Path $auditBackup -Force -ErrorAction SilentlyContinue
    Remove-ADUser -Identity 'test-sacl01' -Confirm:$false -Server dc01.ad.example.com -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ouDn -Recursive -Confirm:$false -Server dc01.ad.example.com -ErrorAction SilentlyContinue
}
```

実機で確かめると、SACL が OFF の間は 0件だった `5136` が、ON にして同じ属性変更を実行した直後に 2件（変更前の値 `Value Deleted` と変更後の値 `Value Added`）記録されます。イベント ビューアーの `Windows Logs` → `Security`（Windows ログ → セキュリティ）で `5136` に絞り込むと、属性名と新旧の値を確認できます。

<a id="ch30-observe-kpasswd-464-pktmon" name="ch30-observe-kpasswd-464-pktmon"></a>

### 4.9 Kerberos パスワード変更ポート（TCP 464）の到達性と通信を確認する

メンバーサーバーやクライアントから DC の Kerberos パスワード変更・設定プロトコル用のポート（TCP 464）への到達性を `Test-NetConnection` で確かめ、同時に `pktmon` でポート 464 のパケットが送受信されることを確認します（プロトコルの位置付けは[2.4.2節](#ch30-change-reset-protocols)）。`pktmon` の実行にはローカルの管理者権限が必要で、`finally` ブロックでキャプチャ停止・フィルター解除・一時ファイル削除を行って元の状態に戻します。

> [!WARNING]
> ローカル端末で `pktmon` によるパケット キャプチャを開始・停止します。管理者権限が必要であり、終了後は `pktmon stop`・`pktmon filter remove` でキャプチャを解除し、一時ファイルを削除してください。

```powershell
$etlFile = Join-Path $env:TEMP 'kpasswd-464.etl'
$txtFile = Join-Path $env:TEMP 'kpasswd-464.txt'
pktmon filter remove | Out-Null
pktmon filter add -p 464 | Out-Null
pktmon start --capture --pkt-size 128 --file-name $etlFile | Out-Null
try {
    Test-NetConnection -ComputerName dc01.ad.example.com -Port 464 |
        Select-Object ComputerName, RemotePort, TcpTestSucceeded | Format-List
} finally {
    pktmon stop | Out-Null
    pktmon filter remove | Out-Null
}
pktmon etl2txt $etlFile --out $txtFile | Out-Null
Select-String -Path $txtFile -Pattern '464' |
    Select-Object -First 6 |
    ForEach-Object { $_.Line.Trim() }
Remove-Item $etlFile, $txtFile -Force -ErrorAction SilentlyContinue
```

<a id="ch30-screen-verify-25-20" name="ch30-screen-verify-25-20"></a>

![画面30-16 DC の TCP 464 への到達性確認と pktmon のポート 464 キャプチャ出力](../images/captures/VERIFY-30-20.png)

**画面30-16**　DC の TCP 464 への到達性確認と pktmon のポート 464 キャプチャ出力

[画面30-16](#ch30-screen-verify-25-20)の `Test-NetConnection` の出力では、`RemotePort : 464` に対して `TcpTestSucceeded : True` が返っています。`pktmon` の出力では、クライアントから DC（`.11.464`）への SYN（`Flags [SEW]`）、DC からの SYN-ACK（`Flags [S.E]`）、クライアントからの ACK（`Flags [.]`）の TCP 3 ウェイ ハンドシェイクが確認できます。この結果は、DC のポート 464 に KDC（kpasswd）が待ち受け、到達できることを示します。実際のパスワード変更やリセットでは、接続確立後に暗号化された `KRB_PRIV` メッセージがポート 464（TCP または UDP）上でやり取りされます。

<a id="ch30-observe-cannot-change-password-ace" name="ch30-observe-cannot-change-password-ace"></a>

### 4.10 「パスワードを変更できない」設定時の拒否 ACE を確認する

ユーザーに `CannotChangePassword`（「ユーザーはパスワードを変更できない」）を設定したとき、アカウントの[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）に `User-Change-Password` 拡張権利（GUID `ab721a53-1e2f-11d0-9819-00aa0040529b`）の拒否 ACE が追加されることを確かめます（仕組みは[2.4.1節](#ch30-change-reset-rights)）。試験用の一時 OU と無効状態のユーザーを作成して削除するため、OU とユーザーの作成権限が必要です。ドメインコントローラー（`dc01`）の管理者 PowerShell で実行し、`finally` ブロックで一時ユーザーと試験用 OU を削除して元の状態に戻します。

> [!WARNING]
> 試験用の一時 OU と無効ユーザーを作成・削除します。末尾の `finally` ブロックで元の状態へ戻します。

```powershell
$domainDn = (Get-ADDomain -Server dc01.ad.example.com).DistinguishedName
$ouDn = "OU=TempPwdAceTest,$domainDn"
New-ADOrganizationalUnit -Name 'TempPwdAceTest' -Path $domainDn `
    -ProtectedFromAccidentalDeletion $false -Server dc01.ad.example.com
try {
    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    $u = New-ADUser -Name 'test-nochange' -Path $ouDn -AccountPassword $pw `
        -CannotChangePassword $true -Enabled $false -PassThru -Server dc01.ad.example.com
    (Get-Acl -Path "AD:\$($u.DistinguishedName)").Access |
        Where-Object { $_.ObjectType -eq [guid]'ab721a53-1e2f-11d0-9819-00aa0040529b' } |
        Format-Table IdentityReference, AccessControlType, ActiveDirectoryRights -AutoSize
} finally {
    Remove-ADUser -Identity 'test-nochange' -Confirm:$false -Server dc01.ad.example.com -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ouDn -Recursive -Confirm:$false `
        -Server dc01.ad.example.com -ErrorAction SilentlyContinue
}
```

<a id="ch30-screen-verify-25-11" name="ch30-screen-verify-25-11"></a>

![画面30-17 CannotChangePassword 有効ユーザーに追加される Everyone・SELF の Deny ACE](../images/captures/VERIFY-30-11.png)

**画面30-17**　CannotChangePassword 有効ユーザーに追加される Everyone・SELF の Deny ACE

[画面30-17](#ch30-screen-verify-25-11)では、`User-Change-Password` の GUID で絞り込んだ結果として、`Everyone` と `NT AUTHORITY\SELF` の 2行に `AccessControlType : Deny`・`ActiveDirectoryRights : ExtendedRight` が現れています。「ユーザーはパスワードを変更できない」は `userAccountControl` のビットではなく、この 2つの拒否 ACE の有無そのもので表現されます。一方、管理者によるリセットで使われる `User-Force-Change-Password`（Reset Password）には拒否 ACE が付かないため、この設定が有効なアカウントでも管理者はパスワードをリセットできます。

この拒否 ACE の有無が実行時のパスワード操作に与える差を確かめるため、試験用ユーザーに対して `CannotChangePassword` を `$true` にした状態での本人変更と管理者リセット、さらに `$false` へ戻した後の本人変更を続けて実行します。

```powershell
$domainDn = (Get-ADDomain -Server dc01.ad.example.com).DistinguishedName
$ouDn = "OU=TempPwdAceTest,$domainDn"
New-ADOrganizationalUnit -Name 'TempPwdAceTest' -Path $domainDn `
    -ProtectedFromAccidentalDeletion $false -Server dc01.ad.example.com
try {
    $initPw = ConvertTo-SecureString ('Aa1!' + (New-Guid).Guid.Replace('-','').Substring(0,16)) -AsPlainText -Force
    $u = New-ADUser -Name 'test-nochange' -SamAccountName 'test-nochange' -Path $ouDn `
        -AccountPassword $initPw -Enabled $true -PassThru -Server dc01.ad.example.com
    $cred = [pscredential]::new("AD\test-nochange", $initPw)
    $newPw = { ConvertTo-SecureString ('Aa1!' + (New-Guid).Guid.Replace('-','').Substring(0,16)) -AsPlainText -Force }
    $showAce = {
        (Get-Acl "AD:\$($u.DistinguishedName)").Access |
            Where-Object { $_.ObjectType -eq [guid]'ab721a53-1e2f-11d0-9819-00aa0040529b' } |
            Select-Object IdentityReference, AccessControlType, ObjectType | Format-Table -AutoSize
    }
    $trySelf = {
        try {
            Set-ADAccountPassword $u -OldPassword $cred.Password -NewPassword (& $newPw) -Credential $cred -Server dc01.ad.example.com -ErrorAction Stop
            'self change (-OldPassword/-NewPassword): SUCCEEDED'
        } catch {
            'self change (-OldPassword/-NewPassword): FAILED - ' + $_.Exception.Message
        }
    }

    # [1] CannotChangePassword = $true：Deny ACE が付き本人変更は拒否される
    Set-ADUser $u -CannotChangePassword $true -Server dc01.ad.example.com
    & $showAce; & $trySelf

    # [2] 管理者による -Reset（User-Force-Change-Password）はそのまま成功する
    Set-ADAccountPassword $u -Reset -NewPassword $cred.Password -Server dc01.ad.example.com
    'admin reset (-Reset): SUCCEEDED'

    # [3] CannotChangePassword = $false：Allow ACE に戻り本人変更が成功する
    Set-ADUser $u -CannotChangePassword $false -Server dc01.ad.example.com
    & $showAce; & $trySelf
} finally {
    Remove-ADUser -Identity 'test-nochange' -Confirm:$false -Server dc01.ad.example.com -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ouDn -Recursive -Confirm:$false `
        -Server dc01.ad.example.com -ErrorAction SilentlyContinue
}
```

<a id="ch30-screen-verify-30-22" name="ch30-screen-verify-30-22"></a>

![画面30-18 CannotChangePassword の ON/OFF 切り替えによる本人変更の拒否・管理者リセット成功・解除後の本人変更成功](../images/captures/VERIFY-30-22.png)

**画面30-18**　CannotChangePassword の ON/OFF 切り替えによる本人変更の拒否・管理者リセット成功・解除後の本人変更成功

[画面30-18](#ch30-screen-verify-30-22)では、`CannotChangePassword` の ON／OFF に応じて `Everyone` と `NT AUTHORITY\SELF` の `User-Change-Password`（`ab721a53-1e2f-11d0-9819-00aa0040529b`）ACE が `Deny` と `Allow` の間で切り替わり、本人変更の成否だけが反転する一方、管理者リセットは影響を受けないことが確認できます。

| 段階 | 画面の表示（赤枠箇所） | 読み方 |
| --- | --- | --- |
| `[1]` `CannotChangePassword = $true` | 1つ目の赤枠：`Everyone`・`NT AUTHORITY\SELF` がともに `Deny` `ab721a53-1e2f-11d0-9819-00aa0040529b`<br>2つ目の赤枠：`self change (-OldPassword/-NewPassword): FAILED - Access is denied` | `User-Change-Password` への拒否 ACE により、現在のパスワードを知る本人からの変更要求が拒否される |
| `[2]` 管理者リセット（`-Reset`） | 3つ目の赤枠：`admin reset (-Reset): SUCCEEDED` | 管理者リセットは `User-Force-Change-Password`（`00299570-246d-11d0-a768-00aa006e0529`）を使うため、`CannotChangePassword` の拒否 ACE には阻害されない |
| `[3]` `CannotChangePassword = $false` | 4つ目の赤枠：`Everyone`・`NT AUTHORITY\SELF` がともに `Allow` `ab721a53-1e2f-11d0-9819-00aa0040529b`<br>5つ目の赤枠：`self change (-OldPassword/-NewPassword): SUCCEEDED` | 拒否 ACE が許可 ACE へ戻り、同じ本人変更コマンドが成功する |

<a id="ch30-observe-bad-password" name="ch30-observe-bad-password"></a>

### 4.11 DC ごとの失敗の回数とロックアウトの状態を確認する

試験用のユーザー `test-pw` を作成し、誤ったパスワードを試したあとと正しいパスワードで認証に成功したあとの `badPwdCount` と `badPasswordTime` を各 DC から読み、DC ごとに違う値になることを確かめます（仕組みは[2.7.2節](#ch30-lockout-counting)と[2.7.5節](#ch30-lockout-state)）。`test-pw` は[4.3節](#ch30-observe-metadata)・[4.5節](#ch30-observe-audit)・[4.6節](#ch30-observe-pdc-notify)でも使い、確認完了後に削除します。確認の後に正しいパスワードで認証するか、`Unlock-ADAccount` で状態を戻してください。

> [!WARNING]
> 試験用ユーザーの作成と誤ったパスワードによる認証試行を行います。確認後は `net use` 接続を閉じ、試験用ユーザーを削除してください。

```powershell
# 1. DC 上で試験用のユーザー test-pw が未作成なら作成する（4.3・4.5・4.6 節でも使用）
if (-not (Get-ADUser -Filter "SamAccountName -eq 'test-pw'" -Server dc01.ad.example.com)) {
    $pw = Read-Host -AsSecureString 'test-pw の初期パスワード'
    New-ADUser -Name 'test-pw' -SamAccountName 'test-pw' -AccountPassword $pw -Enabled $true -Server dc01.ad.example.com
}
```

```powershell
# 2. クライアント端末で既存の srv01 接続がないことを確かめ、認証先 DC の確認と誤ったパスワードの試行を行う
net use \\srv01.ad.example.com\IPC$ /delete 2>$null
nltest /dsgetdc:ad.example.com
net use \\srv01.ad.example.com\IPC$ /user:AD\test-pw 'WrongPassword!'
```

```powershell
# 3. DC 上で PDC エミュレーターと各 DC の badPwdCount・badPasswordTime を確認する（画面30-19a）
(Get-ADDomain -Server dc01.ad.example.com).PDCEmulator
$checkBadPwd = {
    'dc01.ad.example.com', 'dc02.ad.example.com' | ForEach-Object {
        $dc = $_
        Get-ADUser -Identity 'test-pw' -Server $dc `
            -Properties badPwdCount, badPasswordTime, lockoutTime, LockedOut |
            Select-Object @{ n = 'DC'; e = { $dc } }, badPwdCount,
                @{ n = 'badPasswordTime'; e = {
                    if ($_.badPasswordTime) { [datetime]::FromFileTime($_.badPasswordTime) } else { 0 }
                } }, lockoutTime, LockedOut
    } | Format-Table -AutoSize
}
& $checkBadPwd
```

```powershell
# 4. クライアント端末で正しい初期パスワードを入力して認証に成功させたあと、すぐ SMB 接続を閉じる
net use \\srv01.ad.example.com\IPC$ /user:AD\test-pw *
net use \\srv01.ad.example.com\IPC$ /delete
```

```powershell
# 5. DC 上でもう一度同じ照会を実行し、認証を受けた DC の badPwdCount が 0 に戻ったことを確認する（画面30-19b）
& $checkBadPwd

# 6. 確認をすべて終えたら、4.3 節から使ってきた試験用ユーザー test-pw を削除する
Remove-ADUser -Identity 'test-pw' -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
```

<a id="ch30-screen-verify-25-03-a" name="ch30-screen-verify-25-03-a"></a>

![画面30-19a 誤ったパスワード試行後の DC ごとの badPwdCount](../images/captures/VERIFY-30-03-a.png)

**画面30-19a**　誤ったパスワード試行後の DC ごとの badPwdCount

<a id="ch30-screen-verify-25-03-b" name="ch30-screen-verify-25-03-b"></a>

![画面30-19b 正しいパスワードでの認証成功後に 0 へ戻った badPwdCount](../images/captures/VERIFY-30-03-b.png)

**画面30-19b**　正しいパスワードでの認証成功後に 0 へ戻った badPwdCount

`test-pw` で誤ったパスワードによる接続を試した後、稼働中の 2台の DC から各属性を読むと、[画面30-19a](#ch30-screen-verify-25-03-a)のように表示されます。PDC エミュレーターである 1台目の DC では `badPwdCount` が `4`、`badPasswordTime` に失敗時刻が入っていますが、別の DC の `badPwdCount` は空のままで `badPasswordTime` も `0` であり、失敗回数が DC 間で複製されないことが分かります。`badPwdCount` は、最後に正しいパスワードで認証して以降に、その DC が数えた失敗の回数です。そのため、手順 2 の 1回の `net use` と値が一致するとは限りません。失敗の内訳は、DC の Security ログのイベント `4771`（Kerberos の事前認証の失敗）と `4776`（NTLM の資格情報の検証）で確かめられます（それぞれの失敗の監査を有効にしている場合）。この後、クライアント端末（認証先 DC は `nltest /dsgetdc` で 1台目の DC と確認）から `test-pw` の正しいパスワードで認証に成功すると、[画面30-19b](#ch30-screen-verify-25-03-b)のように認証を受けた DC の `badPwdCount` だけが `0` に戻り、直前の失敗時刻 `badPasswordTime` はそのまま残ります。

<a id="ch30-observe-lockout-test" name="ch30-observe-lockout-test"></a>

### 4.12 試験用のユーザーでロックアウトを確認する

試験用のユーザーにだけしきい値の低い PSO を適用し、誤ったパスワードでロックアウトさせて、`lockoutTime` が同じサイトの DC にすぐ届くことと、4740 が記録されることを確かめます（仕組みは[2.7節](#ch30-lockout)）。PSO は試験用ユーザーにだけ適用するので、ドメイン全体のポリシーは変わりません。PSO と試験用ユーザーの作成・削除に Domain Admins 相当の権限が必要であり、ドメインコントローラー（コマンド例の `dc01`）または管理端末の PowerShell で準備と確認・後片付けを行います。途中で中断した場合は、末尾の `finally` ブロック内のコマンドを実行してロックアウトの解除と試験用 PSO・ユーザーの削除を行ってください。

> [!WARNING]
> 試験用 PSO とユーザーを作成して、実際にロックアウトさせます。末尾の `finally` ブロックでロックアウト解除と PSO・ユーザーの削除を行ってください。

```powershell
# 準備：試験用ユーザー test-lockout を乱数パスワードで作成し、試験用 PSO を適用する
$lockPw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N').Substring(0, 16) + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'test-lockout' -SamAccountName 'test-lockout' -AccountPassword $lockPw -Enabled $true -Server dc01.ad.example.com

New-ADFineGrainedPasswordPolicy -Name 'PSO-LockoutTest' -Precedence 10 `
    -LockoutThreshold 3 -LockoutDuration '00:15:00' -LockoutObservationWindow '00:15:00' `
    -ComplexityEnabled $true -MinPasswordLength 7 -PasswordHistoryCount 24 `
    -MaxPasswordAge '42.00:00:00' -MinPasswordAge '1.00:00:00' `
    -ReversibleEncryptionEnabled $false -Server dc01.ad.example.com
Add-ADFineGrainedPasswordPolicySubject -Identity 'PSO-LockoutTest' `
    -Subjects 'test-lockout' -Server dc01.ad.example.com
```

クライアント端末で、次のコマンドを使って誤ったパスワードでファイル サーバーへの接続を繰り返し試みてください。しきい値 3 の環境で 4回試すと、4回目にロックアウト済みのエラーが返りますクライアント端末に同じサーバーへの既存接続があると、エラー `1219` で認証の試行自体が止まります。先に `net use` で既存の接続を閉じてください。

```powershell
net use \\srv01.ad.example.com\IPC$ /delete 2>$null
1..4 | ForEach-Object {
    net use \\srv01.ad.example.com\IPC$ /user:AD\test-lockout "NotThePassword$_" 2>&1
    Start-Sleep 2
}
```

ロックアウトした直後に DC 上で 2台の DC の属性と PDC エミュレーター（コマンド例の `dc01`）のイベント `4740` を取得します（[画面30-20b](#ch30-screen-verify-25-09-b)）。続けて `Unlock-ADAccount` で解除して 3秒後に再び 2台の DC の状態を比べたあと（[画面30-20d](#ch30-screen-verify-25-09-c)）、`finally` ブロックで試験用 PSO と試験用ユーザーを削除します（イベント ビューアーの `Windows Logs` → `Security`（Windows ログ → セキュリティ）でもイベント ID `4740, 4767` を確認できます）。

```powershell
try {
    # 1. ロックアウト直後に 2 台の DC の状態と PDC エミュレーターのイベント 4740 を確認する（画面30-20b）
    $checkLockout = {
        'dc01.ad.example.com', 'dc02.ad.example.com' | ForEach-Object {
            $dc = $_
            Get-ADUser -Identity 'test-lockout' -Server $dc `
                -Properties badPwdCount, lockoutTime, LockedOut |
                Select-Object @{ n = 'DC'; e = { $dc } }, badPwdCount, lockoutTime, LockedOut
        } | Format-Table -AutoSize
    }
    & $checkLockout
    Get-WinEvent -ComputerName dc01.ad.example.com -LogName 'Security' `
        -FilterXPath "*[System[EventID=4740] and EventData[Data[@Name='TargetUserName']='test-lockout']]" -MaxEvents 1 |
        Select-Object TimeCreated, Id, @{ n = 'Message'; e = { ($_.Message -split "`r?`n")[0..15] -join "`n" } } |
        Format-List

    # 2. PDC エミュレーターでロックアウトを解除し、3 秒後に 2 台の DC の状態を比べる（画面30-20d）
    Unlock-ADAccount -Identity 'test-lockout' -Server dc01.ad.example.com
    Start-Sleep 3
    & $checkLockout
} finally {
    # 3. 後片付け：試験用 PSO と試験用ユーザーを削除する
    Unlock-ADAccount -Identity 'test-lockout' -Server dc01.ad.example.com -ErrorAction SilentlyContinue
    Remove-ADFineGrainedPasswordPolicySubject -Identity 'PSO-LockoutTest' `
        -Subjects 'test-lockout' -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
    Set-ADFineGrainedPasswordPolicy -Identity 'PSO-LockoutTest' `
        -ProtectedFromAccidentalDeletion $false -Server dc01.ad.example.com -ErrorAction SilentlyContinue
    Remove-ADFineGrainedPasswordPolicy -Identity 'PSO-LockoutTest' `
        -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADUser -Identity 'test-lockout' -Server dc01.ad.example.com -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch30-screen-verify-25-09-a" name="ch30-screen-verify-25-09-a"></a>

![画面30-20a 誤ったパスワードを 4回試してロックアウトした net use の出力](../images/captures/VERIFY-30-09-a.png)

**画面30-20a**　誤ったパスワードを 4回試してロックアウトした net use の出力

<a id="ch30-screen-verify-25-09-b" name="ch30-screen-verify-25-09-b"></a>

![画面30-20b ロックアウト後の DC 間の lockoutTime と PDC エミュレーターのイベント 4740](../images/captures/VERIFY-30-09-b.png)

**画面30-20b**　ロックアウト後の DC 間の lockoutTime と PDC エミュレーターのイベント 4740

<a id="ch30-screen-verify-25-09-b-ev" name="ch30-screen-verify-25-09-b-ev"></a>

![画面30-20c イベントビューアーのイベントのプロパティ（全般タブ）で確認した PDC エミュレーターのイベント 4740（Caller Computer Name）。DC 上から試した別の例](../images/captures/VERIFY-30-09-b-ev.png)

**画面30-20c**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した PDC エミュレーターのイベント 4740（Caller Computer Name）。DC 上から試した別の例

<a id="ch30-screen-verify-25-09-c" name="ch30-screen-verify-25-09-c"></a>

![画面30-20d Unlock-ADAccount 直後の DC ごとの状態](../images/captures/VERIFY-30-09-c.png)

**画面30-20d**　Unlock-ADAccount 直後の DC ごとの状態

しきい値 `3` の `PSO-LockoutTest` を `test-lockout` にだけ適用してクライアント端末から `net use` を 4回実行すると、[画面30-20a](#ch30-screen-verify-25-09-a)のように 1〜3回目は `System error 1326`（`The user name or password is incorrect.`）、4回目は `System error 1909`（`The referenced account is currently locked out and may not be logged on to.`）に変わります。直後に 2台の DC の属性と PDC エミュレーターのイベント `4740` を取得した[画面30-20b](#ch30-screen-verify-25-09-b)では、認証を受けた DC は、失敗した認証を PDC エミュレーターへ転送して確かめます。このため、両方の DC がそれぞれ `badPwdCount` を `3` と数えています。ロックアウト時刻の `lockoutTime`（`134399984149821028`）は緊急複製で同じサイトの両方の DC に届き、どちらも `LockedOut: True` になっています。PDC エミュレーターのイベントビューアー（`Windows Logs` → `Security`）で **［現在のログをフィルター］** → **［XML］** タブ → **［手動でクエリを編集する］**（または `Get-WinEvent -LogName 'Security' -FilterXPath`）に次の XPath 1.0 式を指定してイベント `4740` の **［イベントのプロパティ］**（**［全般］** タブ：[画面30-20c](#ch30-screen-verify-25-09-b-ev)）を開くと、`Account That Was Locked Out` と発信元の `Caller Computer Name` を確認できます。この手順の画面30-20b では、`net use` を実行したクライアント端末の名前（`CLIENT01`）が入っています。画面30-20c は、DC 上から試したロックアウトの別の例で、`DC01` が入っています。イベント `4740` の主な内容と読み方は次のとおりです。

```xml
*[System[(EventID=4740)]]
```

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Security` | 認証・アカウント管理の監査ログ（PDC エミュレーターで確認） |
| ソース | `Microsoft-Windows-Security-Auditing` | Windows セキュリティ監査 |
| イベント ID | `4740`（解除は `4767`） | ユーザーアカウントがロックアウトされたことを示す |
| レベル / タスク | `Information` / `User Account Management` | 監査ポリシーの成功監査で記録 |
| 主な内容 | `A user account was locked out.`、`Subject: DC01$`（`S-1-5-18`）、`Account That Was Locked Out`（対象ユーザー）、`Caller Computer Name`（発信元コンピューター名） | `Caller Computer Name` がロックアウトの原因端末をたどる起点になる |

続けて PDC エミュレーターで `Unlock-ADAccount` を実行し、3秒後に値を読み直した[画面30-20d](#ch30-screen-verify-25-09-c)では、解除を処理した DC の `lockoutTime` と `badPwdCount` がすぐに `0`（`LockedOut: False`）へ戻ります（解除時は PDC エミュレーターの `Security` ログにイベント `4767` が記録されます）。3秒後の時点では、解除は同じサイトの別の DC に届いていませんでした（もう一方の DC は `badPwdCount` が `3`、`LockedOut` が `True` のままです）。届くまでの時間は複製の状況で変わります。ロックアウト発生と解除の観測結果の違いは次のとおりです。

| 操作 | 処理 DC の変化 | 同サイトの他 DC への伝わり方 |
| --- | --- | --- |
| ロックアウト発生（しきい値到達） | `lockoutTime` に時刻が入り、`LockedOut: True`（PDC でイベント `4740`） | 緊急複製の対象となり、待ち時間なしで即座に伝わる |
| ロックアウト解除（`Unlock-ADAccount`） | `lockoutTime` と `badPwdCount` が `0` になる（イベント `4767`） | 3秒後の時点では、他 DC に届いていなかった（届くまでの時間は複製の状況で変わる） |

<a id="ch30-summary" name="ch30-summary"></a>

## まとめ

Active Directory は入力されたパスワードを平文で保持せず、NT ハッシュや Kerberos の鍵に変換して暗号化保存し、変更とリセットをドメインのポリシー・PSO・パスワード フィルターで検査します。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 平文を持たずに Kerberos・NTLM・オフライン ログオンをどう成り立たせているか | 1つのパスワードから NT ハッシュ、Kerberos の鍵、キャッシュされた検証値を一方向変換で作ります。NT ハッシュはソルトがないため、同じパスワードなら同じ値になり、それだけで NTLM 認証に使えます | [2.1 パスワードから作られる値](#ch30-derived-values) |
| 秘密の値をどこに保存し、LDAP 読み取りからどう切り離しているか | DC では NT ハッシュを `unicodePwd`、Kerberos の鍵などを `supplementalCredentials` に保存します。NT ハッシュはデータベース上で DES と AES-256 により二重に暗号化されます。どちらも LDAP 検索では返しません。複製で受け取るには Replicating Directory Changes All の権利が要ります。端末ではローカル SAM や LSA Secrets に保存します | [2.2 AD での保存](#ch30-ad-storage)、[2.3 ローカル SAM での保存](#ch30-local-sam) |
| パスワードの変更とリセットはどう区別し、どの経路で更新するか | 変更は現在のパスワードを示して Change Password の権利で、リセットは Reset Password の権利で行います。Kerberos 変更プロトコル（464）、暗号化 LDAP、SAM RPC で更新し、`pwdLastSet` で有効期限や次回変更を管理します | [2.4 パスワードの変更とリセット](#ch30-change-reset) |
| パスワード強度の要件と例外はどの値で検査されるか | ユーザーに適用される PSO（`msDS-ResultantPSO` が示す PSO）があればその値、なければドメイン ルートの GPO から取り込まれたドメイン オブジェクトの属性で検査します。適用される PSO は直接適用を優先し、なければグローバル グループの PSO を優先順位で選びます | [2.5 ドメインのパスワードポリシー](#ch30-domain-policy)、[2.6 きめ細かいパスワードポリシー](#ch30-fgpp) |
| 分散した DC で誤入力の数え方とロックアウトはどう整合させているか | `badPwdCount` は複製せず DC ごとに数え、誤入力時の認証は PDC エミュレーターへ転送して確かめます。しきい値に達した `lockoutTime` は緊急複製で同一サイトの DC へ即座に通知されます | [2.7 アカウントのロックアウト](#ch30-lockout)、[3.1 パスワード変更の複製と食い違い](#ch30-replication) |
| Password Protection は一部の DC に入れれば足りるか | 足りません。DC エージェントは自分の DC に届いた変更しか検査できないため、すべての書き込み可能な DC に導入します | [3.2 パスワード フィルターと Microsoft Entra Password Protection](#ch30-filters) |
| パスワードハッシュ同期でクラウドへ送られる値は DC のハッシュと同じか | 同じではありません。同期エージェントが受け取った MD4 ハッシュにソルトを加えて PBKDF2 で変換するため、クラウド側の値をオンプレミスで NT ハッシュとして使うことはできません | [3.4 パスワードハッシュ同期](#ch30-phs) |
| コンピューター、gMSA、dMSA、krbtgt のパスワードはだれが更新するか | コンピューター、グループ管理サービスアカウント（gMSA）、委任された管理サービスアカウント（dMSA）、信頼は Windows が自動で更新します。`krbtgt` だけは自動更新されず、管理者がリセットします | [3.5 人以外のアカウントのパスワード](#ch30-nonhuman) |

<a id="ch30-related" name="ch30-related"></a>

関係する章は次のとおりです。

- パスワードを持つユーザー、コンピューター、サービス アカウントの種類：[第34章 2.1節](34-security-principals.md#ch34-principal-authorities)
- 緊急複製と PDC エミュレーターへのパスワード変更の転送：[第11章 2.2.6節](11-replication-model.md#ch11-password)
- パスワードから作った鍵がチケットの暗号化に使われる仕組み：[第31章 3.1節](31-kerberos.md#ch31-keys-and-kvno)
- NT ハッシュを使うチャレンジ応答とパススルー認証：[第32章 2.2節](32-ntlm-authentication.md#ch32-three-messages)
- キャッシュされた検証値によるログオンと資格情報の保護：[第33章 2.6節](33-interactive-logon.md#ch33-cached-logon-and-sso)
- gMSA と dMSA のパスワードの計算と更新：[第35章 2.3節](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)
- アカウント ポリシーを配る GPO が適用される範囲：[第47章 2.4節](47-security-settings.md#ch47-account-policy)
- LAPS によるローカル管理者パスワード管理と DSRM 管理者：[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)
- 漏れた秘密が使われる攻撃と管理の設計：[第62章 3.1.3節](62-security-attacks-defense-tier-model.md#ch62-credential-protection-0a24a57)
- 繰り返すロックアウトの発信元をたどる手順：[第70章 3.5節](70-troubleshooting-diagnostics.md#ch70-lockout-source)
- パスワードハッシュ同期の段階とコネクタ アカウントの権限：[第73章 2.4節](73-hybrid-identity-entra-connect.md#ch73-cloud-sign-in)

[第31章](31-kerberos.md#ch31-overview)では、パスワードから作った鍵でクライアントが事前認証し、KDC が `krbtgt` とサービスのアカウントの鍵でチケットを暗号化する流れと、選ばれる暗号化の種類を説明します。

<a id="ch30-references" name="ch30-references"></a>

## 参考資料

- [1] <a id="ch30-ref-1" name="ch30-ref-1"></a>Passwords technical overview。https://learn.microsoft.com/windows-server/security/kerberos/passwords-technical-overview
- [2] <a id="ch30-ref-2" name="ch30-ref-2"></a>[MS-SAMR] 3.1.1.8.11 supplementalCredentials。https://learn.microsoft.com/openspecs/windows_protocols/ms-samr/0705f888-62e1-4a4c-bac0-b4d427f396f8
- [3] <a id="ch30-ref-3" name="ch30-ref-3"></a>[MS-SAMR] 3.1.1.8.11.6 Primary:Kerberos-Newer-Keys Property。https://learn.microsoft.com/openspecs/windows_protocols/ms-samr/f3fd5c77-7a63-43dc-ac8d-598ca374a5a3
- [4] <a id="ch30-ref-4" name="ch30-ref-4"></a>[MS-SAMR] 3.1.1.8.11.5 Primary:CLEARTEXT Property。https://learn.microsoft.com/openspecs/windows_protocols/ms-samr/e348e08f-1c19-42bb-b1a9-687843059414
- [5] <a id="ch30-ref-5" name="ch30-ref-5"></a>[MS-SAMR] 3.1.1.8.11.7 Primary:NTLM-Strong-NTOWF Property。https://learn.microsoft.com/openspecs/windows_protocols/ms-samr/898a260a-d673-4777-a456-a181797b7aed
- [6] <a id="ch30-ref-6" name="ch30-ref-6"></a>[MS-SAMR] Appendix B: Product Behavior。https://learn.microsoft.com/openspecs/windows_protocols/ms-samr/fa61e5fc-f8fb-4d5b-9695-c724af0c3829
- [7] <a id="ch30-ref-7" name="ch30-ref-7"></a>[MS-SAMR] 3.1.1.5 Password Settings Attributes for Originating Update Constraints。https://learn.microsoft.com/openspecs/windows_protocols/ms-samr/6da47028-e678-475e-b015-a5a15ee98212
- [8] <a id="ch30-ref-8" name="ch30-ref-8"></a>[MS-ADTS] 3.1.1.4.5.36 msDS-ResultantPSO。https://learn.microsoft.com/openspecs/windows_protocols/ms-adts/ad735d45-ba6a-42fc-a41c-e91ced8e72d9
- [9] <a id="ch30-ref-9" name="ch30-ref-9"></a>Change a Windows Active Directory and LDS user password through LDAP。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/change-windows-active-directory-user-password
- [10] <a id="ch30-ref-10" name="ch30-ref-10"></a>Description of password-change protocols in Windows（KB264480）。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/password-change-mechanisms
- [11] <a id="ch30-ref-11" name="ch30-ref-11"></a>IADsUser::ChangePassword method。https://learn.microsoft.com/windows/win32/api/iads/nf-iads-iadsuser-changepassword
- [12] <a id="ch30-ref-12" name="ch30-ref-12"></a>User-Change-Password extended right。https://learn.microsoft.com/windows/win32/adschema/r-user-change-password
- [13] <a id="ch30-ref-13" name="ch30-ref-13"></a>User-Force-Change-Password extended right。https://learn.microsoft.com/windows/win32/adschema/r-user-force-change-password
- [14] <a id="ch30-ref-14" name="ch30-ref-14"></a>What's new in Windows Server 2025。https://learn.microsoft.com/windows-server/get-started/whats-new-windows-server-2025
- [15] <a id="ch30-ref-15" name="ch30-ref-15"></a>User Security Attributes。https://learn.microsoft.com/windows/win32/ad/security-properties
- [16] <a id="ch30-ref-16" name="ch30-ref-16"></a>User Must Change Password at Next Logon (LDAP Provider)。https://learn.microsoft.com/windows/win32/adsi/user-must-change-password-at-next-logon
- [17] <a id="ch30-ref-17" name="ch30-ref-17"></a>Policy CSP - DeviceLock。https://learn.microsoft.com/windows/client-management/mdm/policy-csp-devicelock
- [18] <a id="ch30-ref-18" name="ch30-ref-18"></a>Minimum password length。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/minimum-password-length
- [19] <a id="ch30-ref-19" name="ch30-ref-19"></a>Password Policy。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/password-policy
- [20] <a id="ch30-ref-20" name="ch30-ref-20"></a>Account lockout threshold。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/account-lockout-threshold
- [21] <a id="ch30-ref-21" name="ch30-ref-21"></a>Configure fine grained password policies for Active Directory Domain Services。https://learn.microsoft.com/windows-server/identity/ad-ds/get-started/adac/fine-grained-password-policies
- [22] <a id="ch30-ref-22" name="ch30-ref-22"></a>Bad-Pwd-Count attribute。https://learn.microsoft.com/windows/win32/adschema/a-badpwdcount
- [23] <a id="ch30-ref-23" name="ch30-ref-23"></a>Password change processing and conflict resolution functionality in Windows（KB225511）。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/password-change-processing-conflict-resolution-function
- [24] <a id="ch30-ref-24" name="ch30-ref-24"></a>User may not be able to change their password if you configure the 'User must change password at next logon' setting（KB320325）。https://learn.microsoft.com/troubleshoot/windows-server/user-profiles-and-logon/user-must-change-password-at-next-logon-setting
- [25] <a id="ch30-ref-25" name="ch30-ref-25"></a>RODC replicates passwords when it's granted incorrect permissions in Windows Server（KB4050867）。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/rodc-replicates-passwords-grant-incorrect-permissions
- [26] <a id="ch30-ref-26" name="ch30-ref-26"></a>Active Directory security groups。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-security-groups
- [27] <a id="ch30-ref-27" name="ch30-ref-27"></a>Password Filters。https://learn.microsoft.com/windows/win32/secmgmt/password-filters
- [28] <a id="ch30-ref-28" name="ch30-ref-28"></a>Installing and registering a password filter DLL。https://learn.microsoft.com/windows/win32/secmgmt/installing-and-registering-a-password-filter-dll
- [29] <a id="ch30-ref-29" name="ch30-ref-29"></a>Enforce on-premises Microsoft Entra Password Protection for Active Directory Domain Services。https://learn.microsoft.com/entra/identity/authentication/concept-password-ban-bad-on-premises
- [30] <a id="ch30-ref-30" name="ch30-ref-30"></a>Plan and deploy on-premises Microsoft Entra Password Protection。https://learn.microsoft.com/entra/identity/authentication/howto-password-ban-bad-on-premises-deploy
- [31] <a id="ch30-ref-31" name="ch30-ref-31"></a>Enable on-premises Microsoft Entra Password Protection。https://learn.microsoft.com/entra/identity/authentication/howto-password-ban-bad-on-premises-operations
- [32] <a id="ch30-ref-32" name="ch30-ref-32"></a>Troubleshoot: On-premises Microsoft Entra Password Protection。https://learn.microsoft.com/entra/identity/authentication/howto-password-ban-bad-on-premises-troubleshoot
- [33] <a id="ch30-ref-33" name="ch30-ref-33"></a>Monitor on-premises Microsoft Entra Password Protection。https://learn.microsoft.com/entra/identity/authentication/howto-password-ban-bad-on-premises-monitor
- [34] <a id="ch30-ref-34" name="ch30-ref-34"></a>Securing domain controllers against attack。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/securing-domain-controllers-against-attack
- [35] <a id="ch30-ref-35" name="ch30-ref-35"></a>DS-Replication-Get-Changes-All extended right。https://learn.microsoft.com/windows/win32/adschema/r-ds-replication-get-changes-all
- [36] <a id="ch30-ref-36" name="ch30-ref-36"></a>Implement password hash synchronization with Microsoft Entra Connect Sync。https://learn.microsoft.com/entra/identity/hybrid/connect/how-to-connect-password-hash-synchronization
- [37] <a id="ch30-ref-37" name="ch30-ref-37"></a>Credential Guard overview。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/
- [38] <a id="ch30-ref-38" name="ch30-ref-38"></a>Protected Users security group。https://learn.microsoft.com/windows-server/security/credentials-protection-and-management/protected-users-security-group
- [39] <a id="ch30-ref-39" name="ch30-ref-39"></a>Policy CSP - LocalPoliciesSecurityOptions。https://learn.microsoft.com/windows/client-management/mdm/policy-csp-localpoliciessecurityoptions
- [40] <a id="ch30-ref-40" name="ch30-ref-40"></a>Use Netdom.exe to reset machine account passwords of a Windows Server domain controller（KB325850）。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/use-netdom-reset-domain-controller-password
- [41] <a id="ch30-ref-41" name="ch30-ref-41"></a>Service accounts。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-service-accounts
- [42] <a id="ch30-ref-42" name="ch30-ref-42"></a>Active Directory accounts。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-default-user-accounts
- [43] <a id="ch30-ref-43" name="ch30-ref-43"></a>Active Directory Forest Recovery - Reset the krbtgt password。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-reset-the-krbtgt-password
- [44] <a id="ch30-ref-44" name="ch30-ref-44"></a>What's new in Windows Server 2016。https://learn.microsoft.com/windows-server/get-started/whats-new-in-windows-server-2016
- [45] <a id="ch30-ref-45" name="ch30-ref-45"></a>Advanced Audit Policy Configuration。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/advanced-audit-policy-configuration
- [46] <a id="ch30-ref-46" name="ch30-ref-46"></a>Policy CSP - Audit。https://learn.microsoft.com/windows/client-management/mdm/policy-csp-audit
- [47] <a id="ch30-ref-47" name="ch30-ref-47"></a>Network security: Do not store LAN Manager hash value on next password change。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/network-security-do-not-store-lan-manager-hash-value-on-next-password-change
- [48] <a id="ch30-ref-48" name="ch30-ref-48"></a>Setting in NTLM network authentication behavior allows the use of the previous password（KB906305）。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/new-setting-modifies-ntlm-network-authentication
- [49] <a id="ch30-ref-49" name="ch30-ref-49"></a>Active Directory replication error -2146893022 (0x80090322): The target principal name is incorrect。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/replication-error-2146893022
- [50] <a id="ch30-ref-50" name="ch30-ref-50"></a>Credential Guard protected machine accounts。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/delegated-managed-service-accounts/credential-guard-protected-machine-accounts
- [51] <a id="ch30-ref-51" name="ch30-ref-51"></a>Domain-Password property set。https://learn.microsoft.com/windows/win32/adschema/r-domain-password
- [52] <a id="ch30-ref-52" name="ch30-ref-52"></a>ms-DS-Minimum-Password-Length attribute。https://learn.microsoft.com/windows/win32/adschema/a-msds-minimumpasswordlength
- [53] <a id="ch30-ref-53" name="ch30-ref-53"></a>Supplemental-Credentials attribute。https://learn.microsoft.com/windows/win32/adschema/a-supplementalcredentials
- [54] <a id="ch30-ref-54" name="ch30-ref-54"></a>Unicode-Pwd attribute。https://learn.microsoft.com/windows/win32/adschema/a-unicodepwd
- [55] <a id="ch30-ref-55" name="ch30-ref-55"></a>Active Directory Domain Services functional levels。https://learn.microsoft.com/windows-server/identity/ad-ds/active-directory-functional-levels
- [56] <a id="ch30-ref-56" name="ch30-ref-56"></a>Preventing Kerberos change password that uses RC4 secret keys。https://learn.microsoft.com/windows-server/security/kerberos/preventing-kerberos-change-password-that-uses-rc4-secret-keys
- [57] <a id="ch30-ref-57" name="ch30-ref-57"></a>How to disable automatic machine account password changes（KB154501）。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/disable-machine-account-password
- [58] <a id="ch30-ref-58" name="ch30-ref-58"></a>[MS-SAMR] 3.1.1.8.3 lockoutTime。https://learn.microsoft.com/openspecs/windows_protocols/ms-samr/85edb873-7549-401f-9108-01c128b875cb
- [59] <a id="ch30-ref-59" name="ch30-ref-59"></a>Windows security baseline（Azure Policy のゲスト構成）。https://learn.microsoft.com/azure/governance/policy/samples/guest-configuration-baseline-windows
- [60] <a id="ch30-ref-60" name="ch30-ref-60"></a>Pwd-Last-Set attribute。https://learn.microsoft.com/windows/win32/adschema/a-pwdlastset
- [61] <a id="ch30-ref-61" name="ch30-ref-61"></a>ms-DS-User-Password-Expiry-Time-Computed attribute。https://learn.microsoft.com/windows/win32/adschema/a-msds-userpasswordexpirytimecomputed
- [62] <a id="ch30-ref-62" name="ch30-ref-62"></a>Lockout-Time attribute。https://learn.microsoft.com/windows/win32/adschema/a-lockouttime
- [63] <a id="ch30-ref-63" name="ch30-ref-63"></a>Unlock-ADAccount。https://learn.microsoft.com/powershell/module/activedirectory/unlock-adaccount
- [64] <a id="ch30-ref-64" name="ch30-ref-64"></a>User-Account-Control attribute。https://learn.microsoft.com/windows/win32/adschema/a-useraccountcontrol
- [65] <a id="ch30-ref-65" name="ch30-ref-65"></a>Domain-wide schema updates。https://learn.microsoft.com/windows-server/identity/ad-ds/deploy/domain-wide-updates
- [66] <a id="ch30-ref-66" name="ch30-ref-66"></a>Troubleshoot password resets that are blocked by on-premises policy。https://learn.microsoft.com/troubleshoot/entra/entra-id/user-prov-sync/password-writeback-not-compliant-on-premises-ad-pwd-policy
- [67] <a id="ch30-ref-67" name="ch30-ref-67"></a>How trust relationships work for forests in Active Directory。https://learn.microsoft.com/entra/identity/domain-services/concepts-forest-trust
- [68] <a id="ch30-ref-68" name="ch30-ref-68"></a>ms-DS-User-Account-Control-Computed attribute。https://learn.microsoft.com/windows/win32/adschema/a-msds-user-account-control-computed
- [69] <a id="ch30-ref-69" name="ch30-ref-69"></a>NTDS Replication Warning Event IDs 1083 and 1061, and SAM Error Event ID 12294 are logged during Active Directory replication。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/ntds-replication-warning-1083-1061-sam-error-12294
- [70] <a id="ch30-ref-70" name="ch30-ref-70"></a>Strong Password Enforcement and Passfilt.dll。https://learn.microsoft.com/windows/win32/secmgmt/strong-password-enforcement-and-passfilt-dll
- [71] <a id="ch30-ref-71" name="ch30-ref-71"></a>Setting and Changing User Passwords with the LDAP Provider。https://learn.microsoft.com/windows/win32/adsi/setting-user-passwords-for-ldap-providers
- [72] <a id="ch30-ref-72" name="ch30-ref-72"></a>Minimum Password Length auditing and enforcement on certain versions of Windows。https://support.microsoft.com/en-us/servicing/os/windows/2020/08/minimum-password-length-auditing-and-enforcement-on-certain-versions-of-windows
- [73] <a id="ch30-ref-73" name="ch30-ref-73"></a>Domain-DNS class。https://learn.microsoft.com/windows/win32/adschema/c-domaindns

[前の章：第29章](29-trusts.md)｜[目次](../README.md#章一覧)｜[次の章：第31章](31-kerberos.md)
