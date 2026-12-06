# Windows アクセストークンの仕組み

[前の章：第36章](36-security-identifiers.md)｜[目次](../README.md#章一覧)｜[次の章：第38章](38-security-descriptors-acls.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 です。Windows Server 2016、2019、2022 と現行 Windows クライアントに共通する動作も扱います。

<a id="ch37-key-points" name="ch37-key-points"></a>

**この章のキーポイント**

- Windows は、ログオン時に[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）と特権を集めてカーネルの[アクセストークン](../GLOSSARY.md#term-access-token)へ固定します。これにより、アクセス要求のたびにディレクトリへ所属を照会せずに済み、オフライン時にも一貫してアクセスを判定できます。
- プロセスはプライマリ トークンを持ち、サーバーのスレッドがクライアントの身元で処理するときは偽装トークンを使います。Windows はトークンの SID・属性・特権・整合性レベルを組み合わせてアクセスを判定します。
- トークンは作成時点のグループ所属を保持します。Active Directory（AD）で所属を変え、[Kerberos](../GLOSSARY.md#term-kerberos) のチケットを取り直しても、実行中のプロセスのトークンが作り直されるわけではありません。
- トークンに SID が載っていても、許可の根拠になるとは限りません。たとえばユーザーアカウント制御（UAC）の通常用トークンに含まれる拒否専用（deny-only）の管理者 SID は、拒否の判定にだけ使われます。

**目次**

- [1. 概要：アクセストークンとは何か](#ch37-overview)
  - [1.1 Windows アクセストークンとは何か](#ch37-overview-3507a31)
  - [1.2 ログオン時に権限をアクセストークンへ保持するメリット](#ch37-overview-4aa02f7)
  - [1.3 全体像](#ch37-overview-8bb0254)
- [2. 基本：アクセストークンを成り立たせる仕組み](#ch37-basics)
  - [2.1 アクセストークンとほかの「トークン」](#ch37-token-purpose)
  - [2.2 プライマリ トークンと偽装トークン](#ch37-token-kinds)
  - [2.3 トークンの論理構造](#ch37-token-fields)
  - [2.4 トークンが作られる順序](#ch37-logon-token)
  - [2.5 実効アクセスの順序](#ch37-access-check)
  - [2.6 偽装レベル](#ch37-impersonation-level)
  - [2.7 UAC の2つのコンテキスト](#ch37-uac)
  - [2.8 状態の確認に使う値とコマンド](#ch37-observations)
- [3. 詳細：制限トークン・トークン操作・クレームと強制整合性](#ch37-details)
  - [3.1 制限トークン](#ch37-restricted-token)
  - [3.2 トークン API と必要な権限](#ch37-token-api)
  - [3.3 ハンドルとトークンの保護](#ch37-handle-protection)
  - [3.4 クレーム、デバイス、強制整合性](#ch37-claims-integrity)
  - [3.5 Windows Server 2025 での状態と歴史的背景](#ch37-version-history)
  - [3.6 設定値・既定値・上限の一覧](#ch37-settings-limits)
- [4. 実機で確かめる：アクセストークンの動作と設定による違い](#ch37-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch37-ho-tools)
  - [4.2 新規ファイルへの既定所有者とプライマリ グループの反映を確認する](#ch37-observe-token-fields)
  - [4.3 ログオン ID とグループ所属変更の反映を確認する](#ch37-observe-logon-token)
  - [4.4 拒否 ACE によるアクセス拒否を確認する](#ch37-observe-admin-deny-ace)
  - [4.5 UAC の昇格前後のトークンを確認する](#ch37-observe-uac)
  - [4.6 クレームと整合性レベルを確認する](#ch37-observe-claims-integrity)
  - [4.7 トークンの違いとアクセスが拒否された理由を確認する](#ch37-token-diagnosis)
- [まとめ](#ch37-summary)
- [参考資料](#ch37-references)

<a id="ch37-overview" name="ch37-overview"></a>

## 1. 概要：アクセストークンとは何か

<a id="ch37-overview-3507a31" name="ch37-overview-3507a31"></a>

### 1.1 Windows アクセストークンとは何か

セキュリティ識別子（SID）がアカウントやグループを一意に表す（[第36章](36-security-identifiers.md#ch36-overview)）のに対し、アクセストークンは、ログオン時に集めた SID と特権を保持し、プロセスやスレッドがどの主体としてリソースへアクセスするかをカーネルへ伝えるオブジェクトです[[1]](#ch37-ref-1)[[2]](#ch37-ref-2)。

同じアカウント名で操作していても、サーバーのスレッドがクライアントを偽装しているか、UAC で昇格したプロセスかによって、アクセス判定に使われるトークンは変わります。Windows アクセストークンの主な特徴は次のとおりです[[1]](#ch37-ref-1)[[2]](#ch37-ref-2)[[4]](#ch37-ref-4)[[6]](#ch37-ref-6)。

| 特徴 | 内容 |
| --- | --- |
| カーネルが保護するスナップショット | ログオン時に各コンピューターのローカル セキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）が作成し、以後のアクセス判定で再利用する |
| プライマリ トークンと偽装トークンの分離 | プロセスは常にプライマリ トークンを持ち、サーバーのスレッドがクライアントの身元で処理する間だけ偽装トークンを使う |
| 属性付きの SID と特権・整合性レベルの束 | SID の有無だけでなく、有効／拒否専用（deny-only）の属性、特権の有効／無効、整合性レベルを併せて評価する |
| コンピューターごとの組み立て | 認証で得たユーザーとグループの SID に、リソース側コンピューターのローカル グループと特権を加えて作成する |

アクセストークンはログオン時点の SID・特権・整合性レベルに基づいてカーネル内で一貫してアクセスを判定しますが、作成後の AD 変更の自動反映や偽装トークンだけでの2段目接続は保証しません[[1]](#ch37-ref-1)[[2]](#ch37-ref-2)[[3]](#ch37-ref-3)[[4]](#ch37-ref-4)[[18]](#ch37-ref-18)。

| 保証すること | 保証しないこと |
| --- | --- |
| ログオン時点で確定した SID・特権・整合性レベルに基づき、ローカルのカーネル内で一貫してアクセスを判定すること | AD のグループ所属変更や `klist purge` が、実行中の既存トークンへ即座に反映されること |
| 偽装中のスレッドで、サービス自身の権限ではなくクライアントの権限でローカルリソースを評価すること | 取得済みのファイルなどのハンドルに付いた権限が、後から再評価されること |
| UAC の Admin Approval Mode で、管理者の日常操作を標準ユーザー水準のフィルター済みトークンに抑えること | 偽装トークンだけで、別サーバーへの2段目のネットワーク接続が成立すること |

アクセストークンの仕組みは、次の作業で必要になります。

- 運用：AD でグループへ追加したのに権限が変わらない原因や、管理者アカウントで拒否される原因（UAC の非昇格、特権の Disabled、整合性レベル）を切り分ける
- セキュリティ：偽装レベル、制限トークン、強制整合性制御（Mandatory Integrity Control：MIC）の適用順序を踏まえて、サービスの権限を設計し、監査イベント（4624・4672）を追う
- 移行：[`SIDHistory`](../GLOSSARY.md#term-sid-history) やグループ所属が増えて、トークンのグループ上限（1,024個）を超え、ログオンが失敗する（`0xc000015a`）のを防ぐ

<a id="ch37-overview-4aa02f7" name="ch37-overview-4aa02f7"></a>

### 1.2 ログオン時に権限をアクセストークンへ保持するメリット

Windows のアクセストークンは、ログオン時点の内容をコンピューターごとのカーネルオブジェクトとして保持することで、次の要件を満たします[[1]](#ch37-ref-1)[[2]](#ch37-ref-2)[[3]](#ch37-ref-3)[[4]](#ch37-ref-4)。

- ファイル、レジストリ、ディレクトリなどのリソースを開くたびに[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）へ所属を問い合わせず、ローカルのカーネル内で高速かつオフライン時にも一貫してアクセス判定できること
- 単一のサービスプロセスが複数クライアントの要求を並行処理する際、サービス自身の強い権限ではなく要求元クライアントの権限で安全にリソースを操作できること
- 管理者アカウントであっても日常操作では最小権限で動かし、管理操作のときだけ昇格できること

アクセス要求のたびにディレクトリへ所属を照会する方式では、操作ごとのネットワーク往復で遅延と DC 負荷が増大し、切断時にはローカルリソースの判定も成立しません。これに対し、ログオン時に認証情報とローカルの所属・特権を集めてカーネルオブジェクトへ保持するスナップショット方式では、ディレクトリへの照会なしでローカルのアクセス判定を完結できます[[1]](#ch37-ref-1)[[2]](#ch37-ref-2)[[6]](#ch37-ref-6)。

ネットワーク越しの接続では、送信元の端末と接続先のサーバーでローカルグループの所属もローカルセキュリティポリシーの特権も異なるため、クライアント端末のプライマリ トークンをそのまま使うことはできません。各リソース側のコンピューターが認証で得た情報をもとに自環境用のトークンを組み立てます[[6]](#ch37-ref-6)[[28]](#ch37-ref-28)。

クライアントの代理操作では、プロセス全体のトークンを差し替えると並行する別スレッドへ他クライアントの権限が漏れます。スレッド単位の偽装トークンと偽装レベルを使うことで、プロセス全体の権限を変えずにクライアント単位の代理操作を分離できます[[2]](#ch37-ref-2)[[3]](#ch37-ref-3)。ただし、`CreateProcess` と、`SE_TCB_NAME`・`SE_AUDIT_NAME` を要する API は、偽装中でもプロセスのプライマリ トークンを参照します[[3]](#ch37-ref-3)。

UAC のフィルター済みトークンは、管理者グループの SID を削除せず拒否専用（deny-only）として残します。そのため、管理者宛ての拒否[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）は、通常操作でも確実に適用されます[[4]](#ch37-ref-4)[[8]](#ch37-ref-8)。

この設計には、次の課題があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| プロセスとスレッドの権限分離 | サービス自身の権限とクライアントの権限を混同せず、API ごとの例外も安全に扱う | プライマリ トークンと偽装トークンの分離（[2.2節](#ch37-token-kinds)） |
| 判定材料と属性・上限の管理 | SID の有無だけでなく属性・特権・既定値・識別子を区別し、上限超過を防ぐ | トークンの論理構造、グループ属性、特権の状態、1,024 SID 上限（[2.3節](#ch37-token-fields)） |
| リソース側での生成と更新のずれ | 接続先ごとのローカル所属と特権を反映し、作成後の所属変更が既存トークンへ入らない前提を扱う | LSA によるリソース側トークン生成、ログオン種別とセッション、再サインイン・再起動での更新（[2.4節](#ch37-logon-token)） |
| 複数要素の評価順序とハンドル維持 | 整合性レベル、[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）、制限 SID を一貫した順序で評価する | [実効アクセス](../GLOSSARY.md#term-effective-access)の評価順序とハンドル付与権限の保持（[2.5節](#ch37-access-check)） |
| 偽装の範囲制限と復帰 | ローカル偽装と二段目ネットワーク接続を区別し、スレッド使い回し時の権限漏れを防ぐ | 4段階の偽装レベル、Kerberos 委任条件、`RevertToSelf` による復帰（[2.6節](#ch37-impersonation-level)） |
| 管理者の日常操作と昇格の分離 | 同じ管理者アカウントで通常利用と管理操作の権限を分け、拒否 ACE も維持する | UAC のフィルター済みトークンと完全トークンの分割（[2.7節](#ch37-uac)） |

<a id="ch37-overview-8bb0254" name="ch37-overview-8bb0254"></a>

### 1.3 全体像

実効トークンの選択から整合性の検査、DACL の評価、ハンドルの作成までの流れを[図37-1](#figure-37-access-tokens-08)に示します。

<a id="figure-37-access-tokens-08" name="figure-37-access-tokens-08"></a>

![図37-1 アクセスの判定に使う入力と順序](../images/37-access-tokens-08.png)

**図37-1**　アクセスの判定に使う入力と順序

[図37-1](#figure-37-access-tokens-08)が表すように、アクセス判定はスレッドの実効トークン、要求されたアクセス マスク、対象オブジェクトのセキュリティ記述子の3つを入力として進みます。Windows はまず実効トークンを決定し（1）、DACL の評価（3）より先に強制整合性の検査を済ませ（2）、すべて許可された場合にのみハンドルを発行します（4）。なお、実効トークンは十分な偽装レベルで偽装していればスレッドの偽装トークン、そうでなければプロセスのプライマリ トークンが選ばれます。

<a id="ch37-basics" name="ch37-basics"></a>

## 2. 基本：アクセストークンを成り立たせる仕組み

<a id="ch37-token-purpose" name="ch37-token-purpose"></a>

### 2.1 アクセストークンとほかの「トークン」

アクセストークンは、Windows のカーネルが保護するセキュリティ オブジェクトであり、プロセスやスレッドがどの主体として動作するかを表します[[1]](#ch37-ref-1)[[2]](#ch37-ref-2)。「トークン」と呼ばれる仕組みはほかにもあります。HTTP の Bearer ヘッダーへ載せる OAuth アクセストークンや JSON Web Token（JWT）、Kerberos [サービスチケット](../GLOSSARY.md#term-service-ticket)、Security Support Provider Interface（SSPI）が相手へ渡す認証用バイナリートークンです。名前は同じでも保管場所、発行者、利用目的、検証方法が異なります。4つの「トークン」の違いを[図37-2](#figure-37-access-tokens-10)に示します。

<a id="figure-37-access-tokens-10" name="figure-37-access-tokens-10"></a>

![図37-2 4つの「トークン」の違い](../images/37-access-tokens-10.png)

**図37-2**　4つの「トークン」の違い

[図37-2](#figure-37-access-tokens-10)のとおり、サーバーは受け取ったサービスチケットを検証してから、ローカルのカーネルが管理する Windows のアクセストークンを組み立てます。なお、SSPI の認証用トークンや Kerberos サービスチケットは認証の交換で提示され、ローカル認可ではアクセストークンが使われます。また、OAuth アクセストークンや JWT は Windows のカーネル認可と直接対応しないため、両者を結び付けるにはアプリケーション側の設計が別に必要です。

トークンは「今この実行で誰として振る舞うか」を表すログオン時点のスナップショットであり、永続オブジェクトである AD のアカウントとはライフサイクルが別です。トークンの作成後に AD でグループ所属を変えても、既存のトークンは書き換わらないため、グループから外した利用者がログオンし直すまで古いトークンのままリソースへアクセスし続けることがあります（更新の時点は[2.4.6節](#ch37-logon-token-2269378)）。

さらに詳しく：[3.5 Windows Server 2025 での状態と歴史的背景](#ch37-version-history)、[第31章 2.7節](31-kerberos.md#ch31-pac-and-authorization)

<a id="ch37-token-kinds" name="ch37-token-kinds"></a>

### 2.2 プライマリ トークンと偽装トークン

サービスが自身の権限と接続元クライアントの権限を混同せずに処理するため、Windows はプロセスのプライマリ トークンとスレッドの偽装トークンを分けています（[図37-3](#figure-37-access-tokens-01)）。

<a id="figure-37-access-tokens-01" name="figure-37-access-tokens-01"></a>

![図37-3 プロセスのプライマリ トークンとスレッドの偽装トークン](../images/37-access-tokens-01.png)

**図37-3**　プロセスのプライマリ トークンとスレッドの偽装トークン

[図37-3](#figure-37-access-tokens-01)が示すように、サービスなどのプロセスは常に自身のプライマリ トークンを持ちますが、クライアントが認証して接続すると、サーバーはそのクライアントを表す偽装トークンを、処理中のスレッドに一時的に関連付けます。スレッドは偽装トークンが付いていればそれを、付いていなければプロセスのプライマリ トークンを実効トークンとしてリソースへアクセスし、偽装を解除すると再びプライマリ トークンへ戻ります。

<a id="ch37-token-kinds-80baf47" name="ch37-token-kinds-80baf47"></a>

#### 2.2.1 プライマリ トークン

すべてのプロセスにはプライマリ トークン（primary token）があります。通常のアプリケーションでは起動したユーザーのコンテキスト、サービスではサービス実行アカウントのコンテキストを表します。スレッドが偽装していないとき、一般のリソースアクセスの実効主体はそのプロセスのプライマリ トークンに基づきます[[2]](#ch37-ref-2)。

偽装中のスレッドが `CreateProcess` を呼んでも、新しいプロセスは呼び出し側プロセスのプライマリ トークンを受け継ぎます [[3]](#ch37-ref-3)。親スレッドがクライアントを偽装していても、新しいプロセスがクライアントのプライマリ トークンに自動で切り替わるわけではありません。クライアントの権限でプロセスを動かすには、偽装トークンを `DuplicateTokenEx` でプライマリ トークンに変換して `CreateProcessAsUser` に渡します [[11]](#ch37-ref-11)。`CreateProcessAsUser` の呼び出し側には通常 `SE_INCREASE_QUOTA_NAME` が必要で、トークンが割り当て可能でなければ `SE_ASSIGNPRIMARYTOKEN_NAME` も要ります [[11]](#ch37-ref-11)。環境やプロファイルの処理も別に必要です。

<a id="ch37-token-kinds-2f62ab9" name="ch37-token-kinds-2f62ab9"></a>

#### 2.2.2 偽装トークン

サーバーは認証済みクライアントを表す偽装トークンをスレッドに関連付けられます。偽装中のスレッドがファイルなどを開く際、一般にクライアントの SID と特権でアクセスが評価されます。偽装はスレッドごとの状態なので、サービスのプロセスのプライマリ トークンはそのまま残ります。

サービスが LocalSystem で動く場合、通常の処理は強いサービス権限で行いますが、利用者のファイル要求だけを偽装スレッドで行えば、利用者の[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）に従って処理できます。偽装の関数が失敗すると、クライアントは偽装されず、要求はプロセス自身のコンテキストで実行されます。そのため呼び出し側のプログラムで必ず戻り値を確かめ、偽装に失敗したときは要求の処理を中止してください [[12]](#ch37-ref-12)。失敗したまま処理を続けると、サービス自身の強い権限で利用者の要求を実行してしまいます。

[図37-3](#figure-37-access-tokens-01)の処理スレッドは、偽装を終えるとプライマリ トークンに戻ります。偽装はスレッド単位の状態なので、同じプロセス内のほかのスレッドや、スレッド プール・非同期処理で渡した仕事には引き継がれず、その仕事はサービスのプライマリ トークンで実行されます。そのため、ログにサービス アカウントだけを記録すると、実際にリソースを開いたのが誰の権限だったのかを追えません。

<a id="ch37-token-kinds-a03cf42" name="ch37-token-kinds-a03cf42"></a>

#### 2.2.3 プライマリ トークンが使われる例外

一般のアクセスでは偽装トークンを使いますが、すべての API が常にそれだけを使うわけではありません。偽装中でもプライマリ トークンが使われる場面は、次の4つです [[3]](#ch37-ref-3)。

1. 偽装中のスレッドが `CreateProcess` を呼ぶと、新しいプロセスは常に呼び出し側プロセスのプライマリ トークンを受け継ぎます。
2. `LsaLogonUser` のように `SE_TCB_NAME` が必要な関数は、特権の確認に常にプロセスのプライマリ トークンを使います。`SeTcbPrivilege` は、信頼コンピューティング ベース（Trusted Computing Base、TCB。OS の中核部）の一部として動作するための特権です。`LogonUser` の通常の呼び出しには、`SE_TCB_NAME` は不要です[[3]](#ch37-ref-3)[[32]](#ch37-ref-32)。
3. `ObjectOpenAuditAlarm` のように `SE_AUDIT_NAME` が必要な関数も同じです。
4. `OpenThreadToken` では、アクセスの判定に偽装トークンとプライマリ トークンのどちらを使うかを、呼び出し側が `OpenAsSelf` で指定できます。

偽装中に呼び出す API ごとにどちらのトークンが使われるかを次の表に示します。

| API・操作 | 偽装トークン（クライアントの身元） | プライマリ トークン（サービス自身の身元） |
|---|---|---|
| ファイルなどを開く（一般のリソースアクセス） | 使う（クライアントの身元と特権） | 使わない |
| `CreateProcess`（新しいプロセスを作る） | 使わない | 使う（新しいプロセスが受け継ぐ） |
| `LsaLogonUser` など（`SE_TCB_NAME` が必要な関数） | 使わない | 使う（特権の確認に使う） |
| `ObjectOpenAuditAlarm` など（`SE_AUDIT_NAME` が必要な関数） | 使わない | 使う（特権の確認に使う） |
| `OpenThreadToken`（スレッドのトークンを開く） | どちらも選べる（判定に使うトークンを `OpenAsSelf` で指定できる） | どちらも選べる（判定に使うトークンを `OpenAsSelf` で指定できる） |

偽装中のスレッドであっても、すべての API が偽装トークンで評価されるわけではありません。`CreateProcess` や、`SE_TCB_NAME`・`SE_AUDIT_NAME` を要求する関数は、クライアントの身元ではなく常にプロセスのプライマリ トークンを使います。また、`OpenThreadToken` では呼び出し側が `OpenAsSelf` の指定によってどちらのトークンで判定するかを選べます。

このように、偽装中でも API によってはサービス自身の特権で判定されるので、「スレッド偽装中だから、どの操作もクライアントの権限である」とは言えません。プログラムを実装・調査するときは、対象の API がどちらのトークンの権利を検査するか、取得するハンドルのアクセス権、偽装の開始・終了条件を公開仕様で確かめてください。

さらに詳しく：[3.2 トークン API と必要な権限](#ch37-token-api)、[3.3 ハンドルとトークンの保護](#ch37-handle-protection)

<a id="ch37-token-fields" name="ch37-token-fields"></a>

### 2.3 トークンの論理構造

トークンの情報は、公開インターフェイスの `GetTokenInformation` などで取り出します [[2]](#ch37-ref-2)。OS 内部の物理レイアウトやオフセットは公開されておらず、運用や実装では公開された論理構造の意味に基づいて扱います。次の表は、`GetTokenInformation` などで取り出せる情報を、認可での役割と並べ、役割で 4つに分類したものです。表中のローカル一意識別子（Locally Unique Identifier、LUID）は、そのコンピューターの中だけで一意な 64ビットの識別子です。`whoami /all` の出力に対応するのは、表の要素のうち User、Groups、Privileges、Integrity level、Claims です（[2.3.7節](#ch37-screen-verify-32-01-a-section)）。Groups には Logon SID が含まれず、Logon SID は `whoami /logonid` で確認します[[19]](#ch37-ref-19)[[20]](#ch37-ref-20)。

| 分類 | 要素 | 論理的な内容 | 認可での役割 |
|---|---|---|---|
| 誰として照合されるか | User | アカウントの SID | 利用者またはサービス アカウントの識別 |
| 誰として照合されるか | Groups | SID と属性の一覧 | 有効・拒否専用などに従う ACE 照合 |
| 誰として照合されるか | Logon SID | 今回のログオンを表す SID | セッションに限定したリソースの制御 |
| 誰として照合されるか | Restricted SIDs | 制限用 SID の一覧 | 通常の許可に追加の制限を加える |
| SID 以外の判定材料 | Privileges | 特権の LUID と属性 | システム操作や特権付きアクセス |
| SID 以外の判定材料 | Integrity level | 強制整合性レベル（整合性 SID） | DACL とは別の制限 |
| SID 以外の判定材料 | Claims／Device groups など | 現行認可の追加情報 | 条件付き認可や複合 ID |
| 新しいリソースの既定値 | Owner | 既定の所有者 SID | 新規リソースの所有者に関係 |
| 新しいリソースの既定値 | Primary group | プライマリ グループ SID | 新しいオブジェクトのセキュリティ記述子に入る既定のプライマリ グループ [[2]](#ch37-ref-2) |
| 新しいリソースの既定値 | Default DACL | 新規オブジェクトに使う既定の DACL | 明示情報がない作成処理の既定 |
| トークン自身の種類と追跡 | Type／Impersonation level | 一次／偽装とレベル | どこまで他主体として使えるか |
| トークン自身の種類と追跡 | Source／Statistics | 発行・識別・変更などの情報 | セッション・トークンを追跡 |
| トークン自身の種類と追跡 | Session ID | 対話セッションとの関連 | 表示・プロセス配置などに関係 |

表の分類のとおり、アクセストークンに含まれる要素は認可上の役割によって4つに大別できます。User、Groups、Logon SID、Restricted SIDs は ACE の照合で誰として扱われるかを決め、Privileges、Integrity level、Claims、Device groups は SID 以外の判定材料となります。Owner、Primary group、Default DACL は新しいリソースを作るときの既定値として使われ、Type、偽装レベル、Source、Statistics、Session ID はトークン自身の属性や追跡のために保持されます。

`whoami /all` のグループ一覧には、AD のセキュリティ グループのほかに、次の SID が並びます。

- そのコンピューターのローカル グループ（Type が `Alias` の `BUILTIN\Users` など）
- ログオンの種類を表す SID（`INTERACTIVE`、`CONSOLE LOGON`、`LOCAL`）
- ログオン セッションの認証方式を表す SID（`Authentication authority asserted identity`、`S-1-18-1`）[[20]](#ch37-ref-20)
- 整合性レベル（`Mandatory Label\…`）

特権の `Disabled` は「トークンには含まれているが、現時点では有効になっていない」という意味であり、必要なプログラムが API で有効化してから使います（[2.3.3節](#ch37-token-fields-b841ae7)）。Kerberos のクレーム対応が無効な端末では末尾に `User claims unknown.` と表示され、有効にするとクレームの内容が出力されます（[3.4節](#ch37-claims-integrity)）。また、`whoami /groups` や `whoami /all` はログオン SID（`S-1-5-5-X-Y`）を一覧に出さないため [[20]](#ch37-ref-20)、トークン内のすべての SID が並ぶわけではありません。ログオン SID は `whoami /logonid` で表示できます [[19]](#ch37-ref-19)。

ログオン SID（`S-1-5-5-X-Y`）と `AuthenticationId`（ログオン セッションの LUID）は別の識別子です（[2.3.6節](#ch37-token-fields-791c782)、[2.3.8節](#ch37-observe-whoami-logonid)）。`whoami /logonid` の公式説明には「現在のユーザーの logon ID」とありますが [[19]](#ch37-ref-19)、実際に返されるのはログオン SID（`S-1-5-5-X-Y`）であり、`klist` の `Current LogonId` やイベント 4624 の `Logon ID` に記録される 16進の LUID とは異なります。

<a id="ch37-token-fields-5ab19b6" name="ch37-token-fields-5ab19b6"></a>

#### 2.3.1 User と Groups

User は主体の SID です。Groups は認可に関係する SID を属性付きで保持します。AD の直接所属に加え、推移的所属、SIDHistory、対象側のローカル グループ、ログオン方式の特殊 ID が関係します。Groups に見えるものが、すべて管理者が編集する AD グループとは限りません。`BUILTIN\Users`（Alias）や `NT AUTHORITY\INTERACTIVE` がその例です（[2.3.7節](#ch37-screen-verify-32-01-a-section)）。

1つのアクセストークンのグループ配列が持てる SID の数には **1,024** 個の上限があります。トークンには `Everyone`、`Authenticated Users`、ログオン種別 SID などの既定 SID も加わるため、所属できるセキュリティ グループの数（入れ子や `SIDHistory` を含む）の限度は、ログオン種別や OS によって変わります。約 **1,010** 個以上のグループに所属すると失敗するおそれがあり、資料は 1,010 個未満に抑えることを勧めています[[20]](#ch37-ref-20)。合計が 1,024個を超えると、LSA がトークンを生成できず、エラー `0xc000015a`（`STATUS_TOO_MANY_CONTEXT_IDS`）でログオンが失敗します[[20]](#ch37-ref-20)[[30]](#ch37-ref-30)。

この `1,024` 個の上限は認証プロトコル（Kerberos か NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）か）に関係なく LSA のトークン生成にかかる上限です。Kerberos がチケットや特権属性証明書（[PAC](../GLOSSARY.md#term-pac)）を受け取る SSPI バッファーの上限 `MaxTokenSize` とは別の制限です[[20]](#ch37-ref-20)[[35]](#ch37-ref-35)。`MaxTokenSize` は、Windows Server 2012／Windows 8 以降で既定 `48,000` バイト、推奨上限は `65,535` バイト未満です。値は `HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters` に置かれます（[第31章 3.3.3節](31-kerberos.md#ch31-names-transport-and-time-75d5da8)・[第34章 2.6.3節](34-security-principals.md#ch34-membership-expansion-bf98dbf)）。また `MaxTokenSize` を増やしても、この `1,024` 個の SID 上限や IIS などの HTTP ヘッダー長上限は緩和されません。トークンの肥大化を防ぐには、使われていないセキュリティ グループの削除や配布グループへの変換（配布グループはトークンに入りません）、深い入れ子の整理、移行完了後の不要な `sIDHistory` の撤去を行ってください[[20]](#ch37-ref-20)。

SIDHistory は、過去の SID にもとづく ACL を継続するために認可情報へ入る場合があります。信頼の境界で [SID フィルタリング](../GLOSSARY.md#term-sid-filtering)が働くと、信頼の種類で決まる範囲の外にある SIDHistory の SID は除かれます（[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)）。そのため、同じ利用者でもアクセス先のドメインによって、トークンに入る SID が違います。PAC は Kerberos チケットに入る認可データで、所属グループの SID などを運びます（[第31章 2.7節](31-kerberos.md#ch31-pac-and-authorization)）。PAC の検証や所属範囲によっても情報が削られることがあるため、AD に属性が存在するだけで、どのサーバーのトークンにも入るとは限りません。

<a id="ch37-token-fields-cab8130" name="ch37-token-fields-cab8130"></a>

#### 2.3.2 グループ属性

`SE_GROUP_ENABLED` は、許可・拒否の通常の照合に使う有効な SID を表します。`SE_GROUP_USE_FOR_DENY_ONLY` は、拒否 ACE の評価には使いますが、許可 ACE による権限付与には使いません。`SE_GROUP_ENABLED` も `SE_GROUP_USE_FOR_DENY_ONLY` もない SID は、アクセス チェックで無視され、許可 ACE にも拒否 ACE にも照合されません [[8]](#ch37-ref-8)。つまり、無効な SID には拒否 ACE も適用されませんが、deny-only の SID には拒否 ACE が評価されます。UAC の通常用のトークンでは Administrators が「無効」ではなく「拒否専用」なので、Administrators への拒否 ACE は通常用のトークンにも適用されます（[2.7節](#ch37-uac)）[[1]](#ch37-ref-1)[[2]](#ch37-ref-2)。3つの状態による照合の違いを次の表で比較します。

| SID の状態 | フラグと `whoami` の表示 | 許可 ACE に当たるか | 拒否 ACE に当たるか |
|---|---|---|---|
| 有効 | `SE_GROUP_ENABLED`（`Enabled group`） | 当たる（許可の根拠になる） | 当たる（拒否が効く） |
| 拒否専用（deny-only） | `SE_GROUP_USE_FOR_DENY_ONLY`（`Group used for deny only`） | 当たらない（許可の根拠にならない） | 当たる（拒否が効く） |
| どちらでもない | `SE_GROUP_ENABLED` も `SE_GROUP_USE_FOR_DENY_ONLY` もない | 当たらない（照合されない） | 当たらない（拒否も効かない） |

表の中で、UAC における通常用トークンの Administrators は拒否専用の状態に置かれます。

deny-only の SID は、許可にも使える有効な SID に戻せません。名前が一覧に出ていても、属性が拒否専用であれば、許可の判定には使われないためです。そのため、UAC のフィルター済みトークンや制限トークンを、SID 一覧に Administrators が見えるという理由で、完全な管理者トークンと判断してはいけません [[8]](#ch37-ref-8)。`whoami /groups` の Attributes 列、特権、整合性レベルを併せて確認してください（[4.5.1節](#ch37-screen-verify-32-04-a-section)）。

`whoami /groups` の Attributes 列の語と、トークンの属性の対応は次のとおりです [[8]](#ch37-ref-8)[[9]](#ch37-ref-9)。

| `whoami` の表示 | トークンの属性 | 意味 |
|---|---|---|
| Mandatory group | `SE_GROUP_MANDATORY` | `AdjustTokenGroups` で無効にできない |
| Enabled by default | `SE_GROUP_ENABLED_BY_DEFAULT` | 既定で有効 |
| Enabled group | `SE_GROUP_ENABLED` | 現在有効 |
| Group used for deny only | `SE_GROUP_USE_FOR_DENY_ONLY` | 拒否 ACE の評価にだけ使う |
| Group owner | `SE_GROUP_OWNER` | オブジェクトの所有者として割り当てられる SID |
| （表示なし） | `SE_GROUP_LOGON_ID` | ログオン SID |
| （表示なし） | `SE_GROUP_INTEGRITY` | 整合性 SID |
| （表示なし） | `SE_GROUP_RESOURCE` | ドメイン ローカル グループ |

グループ名だけを表示するツールは、`SE_GROUP_LOGON_ID` や `SE_GROUP_INTEGRITY` などの `Attributes` 列の属性を省略することがあります。実効認可を調べるときは、公開 API か、属性まで表示する標準ツールを使います。

<a id="ch37-token-fields-b841ae7" name="ch37-token-fields-b841ae7"></a>

#### 2.3.3 Privileges

特権はバックアップ、復元、所有権取得、デバッグ、監査、トークンの割当てなど、通常のオブジェクト ACL と異なる管理操作を許します。トークンには特権の識別子と、有効・無効などの状態が入ります。アカウント名が管理者でも、今回のトークンで特権が除去・無効化されていれば、そのまま使えません。特権は各コンピューターのローカル セキュリティ ポリシーでアカウントに割り当てられ、ログオンのときにトークンへ入ります。割り当てを変えても既存のトークンは変わらず、ログオンし直すと反映されます [[16]](#ch37-ref-16)。

特権を使った操作が成功するには、特権がトークンにあり、状態が `Enabled` で、呼び出した API がその特権を使う、という 3つの条件がそろう必要があります。`SeShutdownPrivilege` などのようにトークンに入っていても状態が Disabled であれば、プログラムが有効にするまで使えません（[2.3.7節](#ch37-screen-verify-32-01-a-section)）。特権を「管理者だから全操作が自動成功するフラグ」と扱うと、これらのどれかが欠けたときに操作が失敗します。操作が失敗したときは、呼んだ API が必要とする特権、その特権を有効化したか、対象オブジェクトに別の条件があるかを順に調べます。バックアップ特権を使った読み取りは、バックアップ用の開き方で行うので、通常のファイル読み取りとは呼ぶ API が違います（[第39章 2.7節](39-permissions.md#ch39-privileges)）。

<a id="ch37-observe-token-privileges-subset" name="ch37-observe-token-privileges-subset"></a>

#### 2.3.4 主要セキュリティ特権の表示

メンバーサーバー上の昇格セッションで `whoami /priv` を実行すると、主要な管理特権の有無と初期状態（`Enabled`／`Disabled`）が表示されます（特権の調整は[3.2.3節](#ch37-token-api-8da6622)）。

```powershell
whoami /priv | Select-String -Pattern 'Privilege Name|SeSecurity|SeTakeOwnership|SeBackup|SeRestore|SeDebug|SeChangeNotify'
```

<a id="ch37-screen-verify-32-12" name="ch37-screen-verify-32-12"></a>

![画面37-1 whoami /priv による主要管理特権の有効／無効状態](../images/captures/VERIFY-37-12.png)

**画面37-1**　whoami /priv による主要管理特権の有効／無効状態

[画面37-1](#ch37-screen-verify-32-12)のように、ACL を迂回する主要な管理特権だけを名指しで絞り込むと、各特権がトークンに存在するか、初期状態が有効か無効かを一目で確かめられます。`SeChangeNotifyPrivilege` と `SeDebugPrivilege` は `Enabled` です。一方、[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）操作用の `SeSecurityPrivilege`、所有権取得用の `SeTakeOwnershipPrivilege`、バックアップ・復元用の `SeBackupPrivilege` と `SeRestorePrivilege` はすべて `Disabled` です。管理コマンドが `AdjustTokenPrivileges` で有効化すべき対象を切り分けるときに使えます。

<a id="ch37-token-fields-05821ff" name="ch37-token-fields-05821ff"></a>

#### 2.3.5 所有者と既定 DACL

既定の所有者は、そのトークンのコンテキストで作るオブジェクトの所有者に、どの SID を設定するかの既定値です。既定 DACL は明示的なセキュリティ記述子がない新規作成の既定情報として使います。既存の対象ファイルに付いている DACL の代わりではありません。

新しく作られるオブジェクトの ACL は、作成先の親からの継承、オブジェクトの型ごとの既定の規則、明示的に指定したセキュリティ記述子によっても決まります。そのため、トークンの Default DACL を見ただけでは、新規ファイルの ACL は決まりません。偽装スレッドで作ったリソースの所有者の既定値には、クライアントのトークンの既定の所有者が使われることがあり、サービスのトークンの既定の所有者とは異なります。

<a id="ch37-token-fields-791c782" name="ch37-token-fields-791c782"></a>

#### 2.3.6 Source、Origin、Statistics

Token ID、Authentication ID、Modified ID などの統計情報は、トークンやログオン セッションを追跡するために使います。ユーザー SID と同じ識別子ではありません。`TokenId` は、このトークンオブジェクトの実体を識別する LUID です。`AuthenticationId` は、トークンが表すログオン セッションの LUID で、1つのログオン セッションに多数のトークンがあり得ます。そのため、トークンを複製すると `TokenId` は新しくなりますが `AuthenticationId` は同じで、同じユーザーが別にログオンすると `AuthenticationId` が変わります。`AuthenticationId` は、`klist` の `Current LogonId` やイベント 4624 の `Logon ID` に出るログオン ID と同じものです（[4.3.1節](#ch37-screen-verify-32-02-a-section)、[4.7節](#ch37-token-diagnosis)）。

`ModifiedId` は、トークンが変更されるたびに変わり、前に使ったときからセキュリティ コンテキストが変わったかの判定に使えます [[10]](#ch37-ref-10)。

Sandbox inert は、`CreateRestrictedToken` で指定する公開フラグ `SANDBOX_INERT` です。このフラグが付いたトークンでは、[AppLocker](../GLOSSARY.md#term-applocker) の規則とソフトウェア制限ポリシーが省略されます。付与の有無は `GetTokenInformation` で確認できます [[14]](#ch37-ref-14)。アプリケーション制御を回避できるフラグなので、扱いに注意が要ります（[第50章 2.2節](50-application-control.md#ch50-enforcement-points)・[4.7節](50-application-control.md#ch50-control-events)）。

<a id="ch37-screen-verify-32-01-a-section" name="ch37-screen-verify-32-01-a-section"></a>

#### 2.3.7 標準ユーザーの whoami /all の表示

標準ユーザーでサインインしたクライアント端末の PowerShell で `whoami /all` を実行すると、トークンに含まれるユーザー SID・グループ SID・特権・クレームが出力されます。[画面37-2a](#ch37-screen-verify-32-01-a)と[画面37-2b](#ch37-screen-verify-32-01-b)は、同じ出力を前半と後半に分けたものです。

```powershell
whoami /all
```

<a id="ch37-screen-verify-32-01-a" name="ch37-screen-verify-32-01-a"></a>

![画面37-2a 標準ユーザーの whoami /all（ユーザーとグループ）](../images/captures/VERIFY-37-01-a.png)

**画面37-2a**　標準ユーザーの whoami /all（ユーザーとグループ）

<a id="ch37-screen-verify-32-01-b" name="ch37-screen-verify-32-01-b"></a>

![画面37-2b 標準ユーザーの whoami /all（特権とクレーム）](../images/captures/VERIFY-37-01-b.png)

**画面37-2b**　標準ユーザーの whoami /all（特権とクレーム）

[画面37-2a](#ch37-screen-verify-32-01-a)・[画面37-2b](#ch37-screen-verify-32-01-b)から読み取れる値は次のとおりです。

- `USER INFORMATION`：ドメイン名の付いたユーザー名と、末尾の[相対識別子](../GLOSSARY.md#term-rid)（RID）が `1196` の SID
- `GROUP INFORMATION`：`Everyone`、`BUILTIN\Users`（Alias）、`NT AUTHORITY\INTERACTIVE`、`CONSOLE LOGON`、`NT AUTHORITY\Authenticated Users`、`NT AUTHORITY\This Organization`、`LOCAL`、所属するグローバルグループ（Group、RID `1195`）、`Authentication authority asserted identity`（`S-1-18-1`）、`Mandatory Label\Medium Mandatory Level`（`S-1-16-8192`）。ラベルの行を除いて Attributes は `Mandatory group, Enabled by default, Enabled group` で、`BUILTIN\Administrators` の行はありません
- `PRIVILEGES INFORMATION`：`SeChangeNotifyPrivilege` が `Enabled`、`SeShutdownPrivilege`、`SeUndockPrivilege`、`SeIncreaseWorkingSetPrivilege`、`SeTimeZonePrivilege` が `Disabled`
- 末尾：`User claims unknown.` と `Kerberos support for Dynamic Access Control on this device has been disabled.`

<a id="ch37-observe-whoami-logonid" name="ch37-observe-whoami-logonid"></a>

#### 2.3.8 whoami /logonid の表示形式とログオン SID の表示

アカウントの SID とログオン SID（`S-1-5-5-X-Y`）は別の識別子であり、メンバー端末で `whoami /user`、`whoami /logonid`、`whoami /groups /fo csv` を並べると表記と表示有無の違いが表れます。

```powershell
whoami /user
whoami /logonid
whoami /groups /fo csv | Select-String 'S-1-5-5-'
```

<a id="ch37-screen-verify-32-08" name="ch37-screen-verify-32-08"></a>

![画面37-3 whoami /user と whoami /logonid の SID 形式の違い](../images/captures/VERIFY-37-08.png)

**画面37-3**　whoami /user と whoami /logonid の SID 形式の違い

[画面37-3](#ch37-screen-verify-32-08)では、`whoami /user` が返すドメイン ユーザーのアカウント SID（末尾の RID が `1194`）とは別に、`whoami /logonid` がログオン セッション固有の SID（`S-1-5-5-0-117369`）を出力しています。続く `whoami /groups /fo csv | Select-String 'S-1-5-5-'` の出力が空であるとおり、ログオン SID は `whoami /groups` の一覧には表示されず、またイベント 4624 や `klist` の 16進 LUID（`AuthenticationId`）とも別の識別子であることが分かります。

さらに詳しく：[3.2.4 問い合わせ](#ch37-token-api-b6461f8)、[3.4 クレーム、デバイス、強制整合性](#ch37-claims-integrity)

実機で確かめる：[4.2 新規ファイルへの既定所有者とプライマリ グループの反映を確認する](#ch37-observe-token-default-owner-file)

<a id="ch37-logon-token" name="ch37-logon-token"></a>

### 2.4 トークンが作られる順序

<a id="ch37-logon-token-f749eca" name="ch37-logon-token-f749eca"></a>

#### 2.4.1 認証から主体情報へ

ログオン要求は、LSA（ログオンを処理してトークンを作る OS の構成要素）と認証パッケージが処理します。ドメイン ユーザーなら Kerberos などで得た認証・認可情報、ローカルユーザーならセキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）の情報が出発点になります。認証の成功で確かめられるのは、その主体として扱えることです。リソースごとの許可は、リソース側が別に判定します。

ログオンしたコンピューターのトークンには、ユーザー SID と、所属するグローバル・ユニバーサル グループ（入れ子を含む）の SID が入ります。ドメイン ローカル グループの扱いはリソースのドメインと認証経路にもよるため、同一ドメインの端末のトークンに入る場合もあります。別のコンピューターのリソースにアクセスすると、対象ドメインのドメイン ローカル グループや、そのコンピューターのローカル グループを含めて、リソース側で使うトークンが作られます[[28]](#ch37-ref-28)。 端末の `whoami` だけではリソース側の所属と属性を確定できません（[2.4.2節](#ch37-logon-token-6cfd8d2)）。SIDHistory や特殊 ID も、SID の収集の対象です。

<a id="ch37-logon-token-6cfd8d2" name="ch37-logon-token-6cfd8d2"></a>

#### 2.4.2 対象側の情報を加える

対象コンピューターでは、サインインのたびにそのコンピューターの LSA が、認証で返されたユーザーとグループの SID に、ローカル グループの所属と、ローカル セキュリティ ポリシーで割り当てた特権を加えてトークンを作ります [[6]](#ch37-ref-6)。ログオン権は、トークンの特権一覧とは別に、その種類のログオンを許可するかの判定に使います。そのため、同じユーザーでもコンピューターごとにセキュリティ コンテキストが違います [[6]](#ch37-ref-6)。同じドメイン ユーザーでも、コンピューター A ではローカル Administrators に、コンピューター B ではローカル Users にだけ所属しているなら、A と B のトークンは同じ権限ではありません。

ネットワークサーバーは、クライアントを自分で認証し、その情報から自分の環境で使うクライアントコンテキストを作ります。クライアントの端末にあるプライマリ トークンが、そのまま届くことはありません。サインインのたびにそのコンピューターの LSA がトークンを作る [[6]](#ch37-ref-6) ので、Windows クライアントで `whoami /priv` に見える特権が、そのままリモートサーバーでも有効な特権一覧だとは限りません。

この仕組みを[図37-4](#figure-37-access-tokens-04)に示します。

<a id="figure-37-access-tokens-04" name="figure-37-access-tokens-04"></a>

![図37-4 リソース側のコンピューターがトークンを作る](../images/37-access-tokens-04.png)

**図37-4**　リソース側のコンピューターがトークンを作る

[図37-4](#figure-37-access-tokens-04)のとおり、クライアントのプライマリ トークンがそのままネットワーク越しにリソース側へ送られるわけではありません。クライアント認証で得たユーザーとグループの SID を受け取ると、コンピューター A と B のそれぞれの LSA が自端末のローカル グループや特権を加えて別個のトークンを組み立てます。コンピューター A ではローカル Administrators、B ではローカル Users に属するといった差があるため、同じドメイン ユーザーでも接続先によってトークンの権限が異なります。

<a id="ch37-observe-remote-endpoint-acl" name="ch37-observe-remote-endpoint-acl"></a>

#### 2.4.3 リソース側サーバーのリモート エンドポイント ACL と Remote Management Users の表示

リソース側のメンバーサーバーでネットワーク越しのリモート管理接続を受け付ける際の許可条件は、対象サーバーのローカル グループ `Remote Management Users` と `Microsoft.PowerShell` エンドポイント構成の `Permission` に表れます。次のコマンドの実行には対象サーバー上の管理者権限が必要です。

```powershell
Get-LocalGroupMember 'Remote Management Users' -ErrorAction SilentlyContinue |
    Format-Table Name,ObjectClass,PrincipalSource -AutoSize
Get-PSSessionConfiguration -Name Microsoft.PowerShell |
    Select-Object Name,Permission | Format-List
```

<a id="ch37-screen-verify-32-10" name="ch37-screen-verify-32-10"></a>

![画面37-4 メンバー サーバーの Remote Management Users と Microsoft.PowerShell セッション構成 ACL](../images/captures/VERIFY-37-10.png)

**画面37-4**　メンバー サーバーの Remote Management Users と Microsoft.PowerShell セッション構成 ACL

[画面37-4](#ch37-screen-verify-32-10)では、`Remote Management Users` グループのメンバーは未登録（空）です。一方、`Get-PSSessionConfiguration` の `Permission` 欄には `NT AUTHORITY\INTERACTIVE`、`BUILTIN\Administrators`、`BUILTIN\Remote Management Users` の 3主体が `AccessAllowed` として並んでいます。クライアント端末側で管理者であっても、接続先サーバー側で作られたトークンに `BUILTIN\Administrators` または `BUILTIN\Remote Management Users` が入らなければ、PowerShell リモート エンドポイントの ACL から許可されません。

<a id="ch37-logon-token-81eb4b7" name="ch37-logon-token-81eb4b7"></a>

#### 2.4.4 ログオン種別とセッション

Interactive、Network、Batch、Service、Remote Interactive などのログオン種別は、トークンへ入る特殊 SID とログオン権利の評価に関係します。たとえば、対話型のトークンには `NT AUTHORITY\INTERACTIVE`（`S-1-5-4`）、ネットワーク経由のログオンには `NT AUTHORITY\NETWORK`（`S-1-5-2`）が入り、対話型のトークンには `NETWORK` は入りません [[21]](#ch37-ref-21)。同じユーザーのパスワードを使っても、サービスログオンと対話型ログオンでコンテキストは異なります。

ローカル `Administrators` に所属する管理者が対話型でサインインすると、[2.7節](#ch37-uac)で説明する UAC により、通常用と管理用の 2つのトークンが作られ、それぞれ別々のログオン セッション（リンクされたログオン）に属します。ユーザー SID と画面のセッション番号（`SessionId`）は通常用と昇格後で同じですが、ログオン ID はトークンの `AuthenticationId`（LUID）であるため [[10]](#ch37-ref-10)、2つのトークンで異なる値になります。

Kerberos のチケットはログオン セッションごとに保持され、`klist` は現在のログオン セッションのチケットだけを表示するため [[18]](#ch37-ref-18)、キャッシュされているチケット件数も両者で独立しています。この 2つのログオン セッションは、イベント 4624 の `Linked Logon ID` で互いを指します（[4.7節](#ch37-token-diagnosis)）。4つの識別子（SID、ログオン ID、Token ID、セッション番号）の関係を[図37-5](#figure-37-access-tokens-07)に示します。

<a id="figure-37-access-tokens-07" name="figure-37-access-tokens-07"></a>

![図37-5 SID、ログオン ID、Token ID、セッション番号](../images/37-access-tokens-07.png)

**図37-5**　SID、ログオン ID、Token ID、セッション番号

[図37-5](#figure-37-access-tokens-07)では、セッション番号 1 のリモートデスクトップ画面の中に、ログオン ID が `0x32aaf` と `0x26aea` という 2つのログオン セッションが並び、それぞれに通常用トークンと管理用トークンが属します。両トークンともユーザー SID は同じ（RID は 1118）ですが、Token ID はトークンごとに異なる値が付きます。Kerberos チケットはログオン セッション単位で保持されるため、`klist` に表示されるチケット数も 8件と 5件のように独立して分かれます。

<a id="ch37-observe-logon-type-special-sids" name="ch37-observe-logon-type-special-sids"></a>

#### 2.4.5 ログオン種別ごとの特殊 SID の表示

対話型でサインインしたクライアント端末で `whoami /groups` を実行すると、ログオン種別に応じてトークンへ自動で付く特殊 SID が表示されます。

```powershell
whoami /groups | Select-String -Pattern 'BATCH|SERVICE|INTERACTIVE|NETWORK|LOCAL|Authenticated'
```

<a id="ch37-screen-verify-32-13" name="ch37-screen-verify-32-13"></a>

![画面37-5 現行ログオントークンの特殊 SID 抽出結果](../images/captures/VERIFY-37-13.png)

**画面37-5**　現行ログオントークンの特殊 SID 抽出結果

[画面37-5](#ch37-screen-verify-32-13)のようにログオン種別に関わる特殊 SID だけに絞り込むと、どの種類のログオンとして評価されるかを素早く確かめられます。対話型セッションでは `NT AUTHORITY\INTERACTIVE`（`S-1-5-4`）、`NT AUTHORITY\Authenticated Users`（`S-1-5-11`）、`LOCAL`（`S-1-2-0`）の各行が `Enabled group` として現れ、`NETWORK`（`S-1-5-2`）、`BATCH`、`SERVICE` の行は現れません。そのため、`INTERACTIVE` のみに許可を与えた DACL はネットワーク経由のアクセスには一致しないことが分かります。

<a id="ch37-logon-token-2269378" name="ch37-logon-token-2269378"></a>

#### 2.4.6 所属の変更とトークンの更新

グループ所属を変えると、その後に作る認可情報には反映されますが、既存のトークンは自動更新されません。新しい所属を反映させる方法は、トークンの種類ごとに異なります。

- 対話型のトークン：サインアウトしてサインインし直す
- サービス：サービスを再起動する
- ネットワーク経由のアクセス：リソース側で新しいログオン セッションが作られたときにトークンが作り直される

特権の割り当ても同じで、既存のトークンは変わらず、ログオンし直すと反映されます [[1]](#ch37-ref-1)[[16]](#ch37-ref-16)。

DC 上でユーザーを新しいグローバルグループに追加しても、サインイン済みの PowerShell プロセスが持つプライマリ トークンはログオン時点のままであり、新しいグループ SID は現れません。同じウィンドウで `klist purge` を実行しても、消去されるのは現在のログオン セッションが持つ Kerberos チケットだけであり [[18]](#ch37-ref-18)、プロセスのアクセストークンは作り直されません。サインアウトしてサインインし直したときに初めて、新しいグループ SID を含むトークンが作られます。グループ変更からトークン反映までの経過を[図37-6](#figure-37-access-tokens-03)に示します。

<a id="figure-37-access-tokens-03" name="figure-37-access-tokens-03"></a>

![図37-6 グループの所属、チケット、トークンが変わる時点](../images/37-access-tokens-03.png)

**図37-6**　グループの所属、チケット、トークンが変わる時点

[図37-6](#figure-37-access-tokens-03)が示すように、DC 側の AD 所属、端末のログオン セッションが持つ Kerberos チケット、実行中の PowerShell プロセスのトークンは、それぞれ更新されるタイミングが異なります。DC でグループへ追加しても（①）端末のチケットとトークンはサインイン当時のままであり、`klist purge` を実行しても（②）消えるのは Kerberos チケットだけで既存プロセスのトークンは書き換わりません。追加後の所属がトークンへ反映されるのは、サインインし直して新しいログオン セッションとトークンが作られた時点（③）です。

この例は対話型のサインインで作られたトークンでの流れです。サービスのトークンはサービス再起動時に、ネットワーク経由のアクセスでリソース側に作られるトークンは新しいセッションの作成時に作り直されます。②の後に取り直したチケットの PAC に新しいグループが入る動きは、[第31章 4.6節](31-kerberos.md#ch31-observe-pac-and-authorization)で確認できます。

新しいチケットを取っても、既存のファイルハンドルの許可は再判定されません。認証資格情報、トークン、ハンドル、アプリケーションセッションは、それぞれ別のライフサイクルを持ちます。

さらに詳しく：[3.4 クレーム、デバイス、強制整合性](#ch37-claims-integrity)、[3.5 Windows Server 2025 での状態と歴史的背景](#ch37-version-history)

実機で確かめる：[4.3.1 昇格前後の SID・ログオン ID・セッション番号を比較する](#ch37-screen-verify-32-02-a-section)、[4.3.2 グループ追加の前後と klist purge の後のトークンを比較する](#ch37-screen-verify-32-03-a-section)

<a id="ch37-access-check" name="ch37-access-check"></a>

### 2.5 実効アクセスの順序

トークンが実際に使われるのは、リソースへのアクセスを判定するときです。リソースアクセスは、要求したアクセスマスク、対象のセキュリティ記述子、実効トークンを入力に評価されます。一般にスレッドが十分なレベルで偽装していればその偽装トークン、そうでなければプロセスのプライマリ トークンが使われます。対象の型により Generic 権限を具体的な権限へ対応付ける処理もあります。

DACL の許可・拒否 ACE は SID と属性に従って評価されます（[第38章 2.4節](38-security-descriptors-acls.md#ch38-ace-evaluation)）。deny-only の SID は拒否の評価にだけ使い、無効な SID は許可にも拒否にも使いません [[8]](#ch37-ref-8)。整合性レベル（[3.4節](#ch37-claims-integrity)）、制限 SID（[3.1節](#ch37-restricted-token)）、特権、条件付き認可などは、SID と属性による ACE の照合に加えて評価される条件や例外です。整合性の検査は DACL の評価より前に行われます [[17]](#ch37-ref-17)。結果が許可なら、要求した権限をもつハンドルが作られます（判定の全体像は[図37-1](#figure-37-access-tokens-08)）。

ハンドルを取得した後の操作は、通常、そのハンドルに付いた権限を使います。後から AD のグループを変えても、既存のハンドルが持つ権利は変わりません。偽装終了後も偽装中に開いたハンドルを不適切に共用すると、別ユーザーがそのアクセス能力を利用する危険があります。ハンドルを受け渡したり、プールして使い回したりする設計では、トークンの偽装を解除するだけでは足りず、ハンドルの共用範囲も管理する必要があります。

さらに詳しく：[3.1 制限トークン](#ch37-restricted-token)、[3.4 クレーム、デバイス、強制整合性](#ch37-claims-integrity)

実機で確かめる：[4.4 拒否 ACE によるアクセス拒否を確認する](#ch37-observe-admin-deny-ace)

<a id="ch37-impersonation-level" name="ch37-impersonation-level"></a>

### 2.6 偽装レベル

公開 `SECURITY_IMPERSONATION_LEVEL` は4つのレベルを定義します[[3]](#ch37-ref-3)。

| レベル | 基本的な能力 |
|---|---|
| SecurityAnonymous | クライアントを識別・偽装できない |
| SecurityIdentification | 身元と特権を問い合わせられるが、その主体でリソース操作しない |
| SecurityImpersonation | サーバーのローカル環境でクライアントとして操作できる |
| SecurityDelegation | 条件が整えばリモート環境でもクライアントとして操作できる |

4つの偽装レベルが許す操作の範囲を[図37-7](#figure-37-access-tokens-09)で比較します。

<a id="figure-37-access-tokens-09" name="figure-37-access-tokens-09"></a>

![図37-7 偽装レベルごとにできること](../images/37-access-tokens-09.png)

**図37-7**　偽装レベルごとにできること

[図37-7](#figure-37-access-tokens-09)のとおり、クライアントの主体としてローカル リソースのアクセス チェックを行うには Impersonation 以上が必要です。さらにネットワーク越しに後段サーバーへ進むには Delegation レベルに加えて、Kerberos 委任の設定やサービスアカウントの条件が別にそろっていなければなりません。また、クライアントが API で要求したレベルと、ネットワーク経由でサーバー側が実際に受け取るレベルは一致しないことがあります（[2.6.1節](#ch37-impersonation-level-ab9800d)）。

<a id="ch37-impersonation-level-ab9800d" name="ch37-impersonation-level-ab9800d"></a>

#### 2.6.1 Identification と Impersonation の違い

Identification は、クライアントの情報にもとづいてサーバー自身が認可を判断する用途に使います。このレベルのトークンでは偽装そのものができません。偽装には `SecurityImpersonation` 以上が必要で、`SecurityIdentification` のトークンは、呼び出し側が `SeImpersonatePrivilege` を持っていても偽装に使えません [[12]](#ch37-ref-12)。偽装の関数が失敗したのに処理を続けると、要求はサービスのプロセス自身のコンテキスト、つまりサービスのプライマリ トークンで実行されます [[12]](#ch37-ref-12)。なおリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）では、サーバーが `SeImpersonatePrivilege` を持たず、認証された ID も呼び出し側と同じでない場合、得られるトークンの偽装レベルは Identification までです [[13]](#ch37-ref-13)。

クライアント・サーバーの API では、クライアントが Security Quality of Service（SQoS、偽装レベルなどを指定する設定）で偽装レベルを指定します。ただし、ネットワーク経由ではプロトコル、アカウントの委任設定、サービスの能力で結果が変わります。たとえば、名前付きパイプ、RPC、Dynamic Data Exchange（DDE）の接続がリモートのときは、クライアントが `CreateFile` で指定した偽装レベルのフラグは無視され、サーバーのアカウントのディレクトリ上の設定で決まります。サーバーが委任を許可されていれば、クライアントが Identification を指定してもレベルは Delegation になります [[3]](#ch37-ref-3)。逆に、クライアントがフラグで SecurityDelegation を要求しても、サーバーが委任を許可されていなければ、サーバー側のトークンは SecurityDelegation になりません。

<a id="ch37-impersonation-level-ed8ad05" name="ch37-impersonation-level-ed8ad05"></a>

#### 2.6.2 二段目のネットワークアクセス

通常の SecurityImpersonation で可能になるのは、サーバーのローカルリソースに対する偽装です。前段のサーバーが利用者として別サーバーへ認証するには、Kerberos 委任などの条件が必要です。前段のサーバーは利用者のパスワードを持たず、利用者のチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）も、委任の条件が整った場合にしか使えません。

前段でファイル A を開けるのに後段のデータベース B へ利用者として接続できない場合、管理者は B の ACL だけでなく、委任方式、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）（[第20章 2.3節](20-service-publication-spn.md#ch20-spn-and-tickets)）、サービスアカウント、利用者の委任不可制約、認証パッケージを調べてください。非制約委任を広く有効化することは、二段目の設計を省略する危険な代替になります。前段と後段の関係と切り分け時に確認すべき項目を[図37-8](#figure-37-access-tokens-15)に示します。

<a id="figure-37-access-tokens-15" name="figure-37-access-tokens-15"></a>

![図37-8 二段目のネットワークアクセスで調べるもの](../images/37-access-tokens-15.png)

**図37-8**　二段目のネットワークアクセスで調べるもの

[図37-8](#figure-37-access-tokens-15)のとおり、二段目の接続が失敗するときは、後段の ACL だけでなく委任方式、SPN、サービスアカウント、利用者の委任不可制約、認証パッケージを順に確認します。なお、前段コンピューターで `S4U2Self` による偽装トークンを得ただけでは後段共有への接続は拒否されます。後段サーバーにリソースベースの制約付き委任（RBCD）を設定して `S4U2Proxy` が成功することで、初めて後段のイベント `4624` に利用者名の Kerberos ネットワークログオン（`LogonType = 3`）が記録されます（実測は[第31章 4.10.2節](31-kerberos.md#ch31-screen-verify-31-45)）。

<a id="ch37-impersonation-level-6077b8f" name="ch37-impersonation-level-6077b8f"></a>

#### 2.6.3 復帰

`RevertToSelf` などで偽装を終了すると、通常のスレッド処理はサービスのプライマリ トークンへ戻ります。例外・キャンセル・タイムアウトを含め、必ず適切に復帰する必要があります。復帰失敗時にクライアント間でスレッドを使い回すと、別利用者の権限を引き継ぐ危険があります。

偽装トークンのハンドルを閉じることと、スレッドの偽装を終了することは同じ操作ではありません。スレッドの偽装は、スレッドにトークンを関連付けた状態であり、`RevertToSelf` などでその関連付けを外して終わります。トークンのハンドルを閉じても関連付けは外れません。ユーザー SID が同じでも、ログオン セッションや属性が違えば別のトークンです（[2.3.6節](#ch37-token-fields-791c782)）。トークンやハンドルを再利用するキャッシュは、ユーザー SID だけでなく、ログオン セッション、グループ属性、特権の状態、認証状態を区別して設計してください。

さらに詳しく：[3.3 ハンドルとトークンの保護](#ch37-handle-protection)、[第31章 2.12節](31-kerberos.md#ch31-delegation-basics)

<a id="ch37-uac" name="ch37-uac"></a>

### 2.7 UAC の2つのコンテキスト

UAC の Admin Approval Mode は、同じ管理者アカウントで日常操作と管理操作の権限を分けるため、サインイン時にフィルター済みトークンと完全なトークンの2つを作成します（[図37-9](#figure-37-access-tokens-02)）。

<a id="figure-37-access-tokens-02" name="figure-37-access-tokens-02"></a>

![図37-9 UAC のフィルター済みトークンと完全なトークン](../images/37-access-tokens-02.png)

**図37-9**　UAC のフィルター済みトークンと完全なトークン

[図37-9](#figure-37-access-tokens-02)では、同じ管理者のサインインからフィルター済みトークンと完全なトークンの2つが作られる違いを並べています。エクスプローラーとその子プロセスが使うフィルター済みトークンでは Administrators が拒否専用となり、特権は 5件、整合性レベルは Medium に抑えられます。これに対して昇格して起動した新しいプロセスが使う完全なトークンでは、Administrators が有効になり、特権が 24件、整合性レベルが High になります。どちらのトークンでもユーザー SID 自体は同一です。

Admin Approval Mode（管理者承認モード）で管理者がログオンすると、通常利用用のフィルター済みトークンと、管理操作用の完全なトークンが関連付けられます。通常用のトークンは管理用と同じユーザーの情報を持つ一方で、管理用の Windows 特権と SID が取り除かれた状態です。エクスプローラーはこの通常用のトークンで動き、そこから起動したプロセスも同じトークンを受け継ぎます。管理操作のために昇格して起動した新規プロセスは、もう一方の完全なトークンを使います。ユーザー SID 自体は両者で同じですが、グループ SID の属性、特権、整合性レベルは別個です[[4]](#ch37-ref-4)。

フィルター済み側では、Administrators などの管理者用の SID が拒否専用（deny-only）になり、管理者用の特権が取り除かれます。拒否専用の SID は、拒否 ACE の評価には使われますが許可 ACE には使われません（[2.3.2節](#ch37-token-fields-cab8130)）[[8]](#ch37-ref-8)。そのため `Administrators` の名前が一覧に表示されていても、許可 ACE はその SID には適用されず、Administrators への拒否 ACE は通常用のトークンにも適用されます。`whoami /groups` の属性と `whoami /priv` を併せて確認してください。

UAC のトークン分割には、アカウントの種類とログオン種別による例外が2つあります。

- ビルトイン `Administrator` アカウント（RID `500`）は、既定（`FilterAdministratorToken = 0`）では Admin Approval Mode の対象外です。資料はビルトイン Administrator アカウントについて、すべてのアプリケーションが完全な管理特権で実行されると説明しています。セキュリティ オプション `User Account Control: Admin Approval Mode for the Built-in Administrator account`（ユーザー アカウント制御: ビルトイン Administrator アカウントのための管理者承認モード）を有効にすると、RID `500` でもトークンが分割されます。この設定の実体は、`HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` の `FilterAdministratorToken = 1` です [[4]](#ch37-ref-4)[[33]](#ch37-ref-33)。
- ネットワーク越しのリモート管理接続（`LogonType = 3`）では、ローカル アカウントが `BUILTIN\Administrators` に所属していても、既定（`LocalAccountTokenFilterPolicy = 0`）ではフィルター済みトークンが作られ、管理共有（`ADMIN$`、`C$`）などへのアクセスが拒否されます [[31]](#ch37-ref-31)。ただし、ビルトイン `Administrator`（RID `500`）は既定の `FilterAdministratorToken = 0` の状態では対象外となります [[33]](#ch37-ref-33)[[34]](#ch37-ref-34)。一方、`BUILTIN\Administrators` に所属するドメイン アカウントのネットワーク ログオンでは、フィルター処理が行われず完全なトークンが作られます [[31]](#ch37-ref-31)。

昇格は、既存の全プロセスのトークンを後から管理用に書き換える処理ではなく、別のプロセスを起動し、そのプロセスのコンテキストで管理操作を行います。標準ユーザーが別の管理者の資格情報を入力して昇格する場合は、別のアカウントとして起動し、そのトークンも別のアカウントのものになります。

UAC を無効にすると、管理者のプロセスが常に完全なトークンで動き、通常の操作まで管理者の権限で行われます。アプリケーションが安定したように見えても、最小権限の設計にはなりません。要求するフォルダー、レジストリ、サービス、管理 API の権限を調べ、通常利用と管理操作を分けてください。UAC の2つのトークンは、同じ管理者のログオンから作られる、通常用と管理用の権限の組です。

さらに詳しく：[3.1 制限トークン](#ch37-restricted-token)、[3.6 設定値・既定値・上限の一覧](#ch37-settings-limits)

実機で確かめる：[4.5.1 昇格していない PowerShell と昇格した PowerShell の whoami /groups と /priv](#ch37-screen-verify-32-04-a-section)、[4.7 トークンの違いとアクセスが拒否された理由を確認する](#ch37-token-diagnosis)

<a id="ch37-observations" name="ch37-observations"></a>

### 2.8 状態の確認に使う値とコマンド

アクセス拒否や権限不足を切り分けるときは、アカウント名だけでなく、実行中のトークンに含まれるグループ SID の属性、特権の有効／無効、整合性レベル、およびログオン イベントの昇格状態を対応付けて確認してください。主な値と確認方法は次のとおりです。

| 値・状態 | 何を示すか | 確認する方法 | 説明と実例 |
| --- | --- | --- | --- |
| グループ SID と `Enabled`／`deny-only` | 実行コンテキストで SID が許可 ACE の判定にも使われるか | `whoami /groups` | [2.3.2節](#ch37-token-fields-cab8130)、[2.7節](#ch37-uac)、[4.5.1節](#ch37-screen-verify-32-04-a-section) |
| 特権の有無と `Enabled`／`Disabled` | トークンが保有する特権と、現時点で有効な特権の区別 | `whoami /priv` | [2.3.3節](#ch37-token-fields-b841ae7)、[2.3.4節](#ch37-observe-token-privileges-subset)、[4.5.1節](#ch37-screen-verify-32-04-a-section) |
| ユーザー SID・ログオン SID・整合性レベル・クレーム | 現行プロセスのトークンに含まれる主要要素の一覧 | `whoami /all`、`whoami /logonid`、`whoami /claims` | [2.3.7節](#ch37-screen-verify-32-01-a-section)、[2.3.8節](#ch37-observe-whoami-logonid)、[3.4.1節](#ch37-observe-token-mandatory-label) |
| ログオン ID とチケットの対応 | UAC の通常用と管理用で分かれたログオン セッションとキャッシュ済みチケット | `klist`、`(Get-Process -Id $PID).SessionId` | [2.4.4節](#ch37-logon-token-81eb4b7)、[4.3.1節](#ch37-screen-verify-32-02-a-section) |
| `Elevated Token` と `Linked Logon ID` | ログオン時に昇格トークンが作られたか、および通常用・管理用セッションの対応 | イベント ビューアー（Security ログ、イベント 4624・4672） | [2.7節](#ch37-uac)、[4.7節](#ch37-token-diagnosis) |

<a id="ch37-details" name="ch37-details"></a>

## 3. 詳細：制限トークン・トークン操作・クレームと強制整合性

<a id="ch37-restricted-token" name="ch37-restricted-token"></a>

### 3.1 制限トークン

前提：[2.3 トークンの論理構造](#ch37-token-fields)、[2.5 実効アクセスの順序](#ch37-access-check)

`CreateRestrictedToken` は既存トークンから制限された一次または偽装トークンを作ります。特権の削除、SID の deny-only 化、制限 SID の追加などにより、親アプリケーションより低いアクセス能力で子プロセスを実行します[[1]](#ch37-ref-1)[[2]](#ch37-ref-2)[[5]](#ch37-ref-5)。 `DISABLE_MAX_PRIVILEGE` を指定すると、`SeChangeNotifyPrivilege` 以外の特権がすべて無効になります [[14]](#ch37-ref-14)。呼び出し元が自分のトークンを制限したものを `CreateProcessAsUser` に渡すなら `SE_ASSIGNPRIMARYTOKEN_NAME` は不要なので、一般のアプリケーションも制限されたプロセスを作れます [[5]](#ch37-ref-5)[[11]](#ch37-ref-11)。

制限 SID がある場合、通常 SID に対するアクセス チェックと、制限 SID に対するアクセス チェックの両方が必要になります。OS のアクセス チェックは、両方の評価で許可されたときに限って操作を認めます。制限 SID に広い許可を付けても、通常 SID の拒否は覆りません。制限トークンに対する二重のアクセス チェックの仕組みを[図37-10](#figure-37-access-tokens-14)に示します。

<a id="figure-37-access-tokens-14" name="figure-37-access-tokens-14"></a>

![図37-10 制限トークンの2つのアクセス チェック](../images/37-access-tokens-14.png)

**図37-10**　制限トークンの2つのアクセス チェック

[図37-10](#figure-37-access-tokens-14)のとおり、制限トークンは元のトークンから `CreateRestrictedToken` によって作られ、特権の削除、SID の deny-only 化、制限 SID の追加によって権限を狭めます。制限トークンで許可されるアクセスは、元のトークンで許可されるアクセスを超えません。

制限 SID は許可を増やさず、2回目のアクセス チェックの照合先を加えます。一方、制限トークンだけで、ファイル・レジストリ・ネットワーク・プロセス間通信のすべてを完全にサンドボックス化できるとは限りません。たとえば、制限トークンのアプリケーションが既定のデスクトップで動いていると、`SendMessage`／`PostMessage` で同じデスクトップの制限されていないアプリケーションを攻撃できるので、別のデスクトップで動かすべきとされます [[14]](#ch37-ref-14)。ハンドル継承、サービスの代理操作、アプリケーション固有の認可も確認します。

AppContainer や capability は、現行のアプリケーション隔離で使われる別の情報を加えます。制限 SID、整合性レベル、AppContainer は、評価の仕方も許可の表し方もそれぞれ違うので、1つの「低権限」の指定にはまとめられません。

<a id="ch37-token-api" name="ch37-token-api"></a>

### 3.2 トークン API と必要な権限

前提：[2.2 プライマリ トークンと偽装トークン](#ch37-token-kinds)、[2.3 トークンの論理構造](#ch37-token-fields)

<a id="ch37-token-api-8afadc2" name="ch37-token-api-8afadc2"></a>

#### 3.2.1 トークンを開く API と複製する API

`OpenProcessToken` と `OpenThreadToken` は既存のトークンへのハンドルを取得するだけで、新しいトークンは作りません。要求するトークンアクセス権はトークンオブジェクトの DACL などで制御されます[[2]](#ch37-ref-2)。

`DuplicateToken` は偽装トークンを、`DuplicateTokenEx` は条件に応じて一次または偽装トークンを複製します。複製は既存コンテキストを基にし、元のトークンにない管理者 SID や特権を新規に付与する機能ではありません。複製には `TOKEN_DUPLICATE`、プライマリ トークンとしてプロセスに割り当てるには `TOKEN_ASSIGN_PRIMARY` のアクセス権が要り [[11]](#ch37-ref-11)、さらに `CreateProcessAsUser` の呼び出し側の特権（[2.2.1節](#ch37-token-kinds-80baf47)）も要ります。つまり、複製できることと、複製したトークンでプロセスを起動できることは、別の権限です。

<a id="ch37-token-api-7fd508a" name="ch37-token-api-7fd508a"></a>

#### 3.2.2 グループ調整

`AdjustTokenGroups` は、トークン内にすでにあるグループの有効・無効を切り替えます。変わるのはトークンの中の属性だけで、AD グループの `member` 属性は変わらず、トークンにないグループを加えることもできません。たとえば、`SE_GROUP_MANDATORY` の SID とユーザー SID は無効にできず、拒否専用の SID は有効に戻せません [[8]](#ch37-ref-8)。

プライマリ トークンのグループの状態を変えると、そのプロセスのすべてのスレッドに反映されます。権限の広いプライマリ トークンの状態を変えて複数のスレッドで共用すると、別の処理の途中で意図しない権限が有効になる可能性があります。そのため実装では、必要な範囲に複製・制限したトークンをスレッド単位で使い、状態を変えた処理の範囲と復帰を管理してください。

<a id="ch37-token-api-8da6622" name="ch37-token-api-8da6622"></a>

#### 3.2.3 特権調整

`AdjustTokenPrivileges` はすでに存在する特権を有効・無効にし、条件に応じて削除できますが、存在しない特権を新規に付与しません [[2]](#ch37-ref-2)。この関数が成功として戻っても、指定した特権の一部がトークンになければ、`GetLastError` が `ERROR_NOT_ALL_ASSIGNED` を返します。1つも調整されなかった場合でもこうなります [[15]](#ch37-ref-15)。そのため、戻り値だけでなく、エラー状態も確認する必要があります。

「SeDebugPrivilege を有効化するコードを入れたので、どのユーザーでも全プロセスを読める」という設計は誤りです。有効にできるのは、トークンにその特権がすでにある場合だけであり、保護プロセスやその他の制約も残ります。特権の付与はローカル セキュリティ ポリシーなどの管理で行い、アプリケーションの調整 API とは別です。割り当てを変えても既存のトークンは変わらず、ログオンし直すと反映されます [[16]](#ch37-ref-16)。

<a id="ch37-token-api-b6461f8" name="ch37-token-api-b6461f8"></a>

#### 3.2.4 問い合わせ

`GetTokenInformation` で、SID、属性、特権、型、レベル、整合性、統計などの公開情報を取得します。`CheckTokenMembership` は、指定した SID がトークンに存在し、かつ有効かを調べます。UAC の通常用のトークンで拒否専用になっている Administrators は、所属していないと判定されます [[8]](#ch37-ref-8)。この関数は、対象リソースへの全アクセス権を判定するものではありません。`PrivilegeCheck` は特権の有効状態を確認します。`IsTokenRestricted` は、トークンが制限 SID の一覧を持つかを調べます [[2]](#ch37-ref-2)。

管理者グループ所属を1つ調べても、「このファイルを開ける」とは判定できません。結果は、要求するアクセス、対象の ACL、整合性、特権、偽装の有無で変わるからです。そのため、実際のリソース操作と同じ条件でアクセス チェックする必要があります。

<a id="ch37-observe-windowsidentity-token-info" name="ch37-observe-windowsidentity-token-info"></a>

#### 3.2.5 WindowsIdentity によるトークン情報の表示

.NET の公開クラス `System.Security.Principal.WindowsIdentity::GetCurrent()` を呼び出すと、現在のプロセスまたはスレッドの認証方式、偽装レベル、グループ SID 数、およびトークンハンドル値を取得できます（プライマリ トークンと偽装トークンの違いは[2.2節](#ch37-token-kinds)）。

```powershell
$id = [System.Security.Principal.WindowsIdentity]::GetCurrent()
[pscustomobject]@{
    Name               = $id.Name
    AuthType           = $id.AuthenticationType
    ImpersonationLevel = $id.ImpersonationLevel
    GroupsCount        = $id.Groups.Count
    TokenHandle        = $id.Token
} | Format-List
```

<a id="ch37-screen-verify-32-15" name="ch37-screen-verify-32-15"></a>

![画面37-6 WindowsIdentity（Name・AuthType・ImpersonationLevel・GroupsCount・TokenHandle）](../images/captures/VERIFY-37-15.png)

**画面37-6**　WindowsIdentity（Name・AuthType・ImpersonationLevel・GroupsCount・TokenHandle）

[画面37-6](#ch37-screen-verify-32-15)では、`AuthType` が `Kerberos`、`ImpersonationLevel` が `None`、`GroupsCount` が `10`、`TokenHandle` がカーネルハンドルの整数値（`2260`）として返されています。`ImpersonationLevel : None` はスレッドがクライアントを偽装しておらずプロセスのプライマリ トークンで動作していることを示し、`AuthType : Kerberos` はこのログオン セッションのトークンが Kerberos 認証パッケージによって生成されたことを表しています。

<a id="ch37-handle-protection" name="ch37-handle-protection"></a>

### 3.3 ハンドルとトークンの保護

前提：[2.2 プライマリ トークンと偽装トークン](#ch37-token-kinds)、[2.6 偽装レベル](#ch37-impersonation-level)

トークン自身も保護されるオブジェクトであり、誰が問い合わせ・複製・調整・割当てなどをできるかというアクセス権があります。トークンへのアクセス権は、トークンが表すユーザーのファイル権限とは別のものです。問い合わせのハンドルを持つだけでは、偽装に使える複製権や、別のユーザーとしてプロセスを起動する権限を持つことにはなりません。

トークンのハンドルを別のプロセスへ渡すと、受け取った側がそのトークンで偽装やプロセスの起動を試みられます。不用意なハンドル継承、別プロセスへの複製、デバッグやプロセス間通信（IPC）によるトークンの受け渡しは、実行主体を広げる経路になります。サービスが高権限トークンのハンドルを低権限クライアントへ渡さないよう、IPC とオブジェクトの DACL で受け渡しを制限し、名前の表示ではなく認証済みトークン自体の権限で判定してください。

偽装の関数が要求どおりに偽装を許すのは、次のいずれかの場合です [[12]](#ch37-ref-12)。

- 呼び出し側が `SeImpersonatePrivilege` を持つ。
- 呼び出し側のログオン セッションのプロセスが、明示的な資格情報（`LogonUser`／`LsaLogonUser`）でトークンを作った。
- 認証された ID が呼び出し側と同じである。

RPC では、サーバーが `SeImpersonatePrivilege` を持たず、認証された ID も呼び出し側と同じでない場合、得られるトークンの偽装レベルは Identification までです [[13]](#ch37-ref-13)。このユーザー権利（Impersonate a client after authentication）は、接続してきたクライアントを、権限のないサーバーが偽装するのを防ぐためにあります [[29]](#ch37-ref-29)。昇格した管理者のトークンでは `SeImpersonatePrivilege` が Enabled になっています（[4.5.1節](#ch37-screen-verify-32-04-a-section)）。`SeImpersonatePrivilege` を広く配ると、権限のないプロセスがクライアントを偽装できてしまい、この権利の目的が失われます。権限エラーを避ける目的で安易に割り当てず、どの API と認証経路に必要かを公開仕様で確かめたうえで、サーバー設計の一部として付与先を決めてください。

<a id="ch37-claims-integrity" name="ch37-claims-integrity"></a>

### 3.4 クレーム、デバイス、強制整合性

前提：[2.3 トークンの論理構造](#ch37-token-fields)、[2.5 実効アクセスの順序](#ch37-access-check)

現行の認可は、ユーザー SID と通常グループだけでなく、ユーザー クレーム、デバイス クレーム、デバイスグループ、複合 ID などを含む場合があります。これらは属性と値による条件付きアクセスに使う情報で、AD グループの SID とは別にトークンに入ります。

ユーザー クレームを使うには、次の 3つの設定が必要です [[22]](#ch37-ref-22)。AD でクレームの種類（`msDS-ClaimType`）を定義すること、すべての DC の[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）のポリシー（`EnableCbacAndArmor` と `CbacAndArmorLevel`）でクレームのサポートを有効にすること、クライアントの Kerberos のポリシー（`EnableCbacAndArmor`）でクレームのサポートを有効にすることです。この 3つがそろった状態でサインインし直すと、AD 属性値から作られたクレームがトークンに入り、あわせてユーザー クレームが使われていることを示す特殊 SID `NT AUTHORITY\Claims Valid`（`S-1-5-21-0-0-0-497`）がグループ一覧に加わります [[20]](#ch37-ref-20)。クレームがトークンに入るための設定と結果の関係を[図37-11](#figure-37-access-tokens-12)に示します。

<a id="figure-37-access-tokens-12" name="figure-37-access-tokens-12"></a>

![図37-11 クレームを使うための設定と結果](../images/37-access-tokens-12.png)

**図37-11**　クレームを使うための設定と結果

[図37-11](#figure-37-access-tokens-12)に整理したとおり、トークンにユーザー クレームを含めるにはサインインし直す前に3つの設定を整えておく必要があります。まず AD でクレームの種類 `department` を定義してユーザーの `department` 属性に `Sales` を設定し（1）、次に DC の KDC ポリシー（2）とクライアントの Kerberos ポリシー（3）の双方でクレームのサポートを有効にします。これら3つがそろった状態でサインインし直すと、初めてトークンに `department` のクレームと `Claims Valid` の SID が含まれます。

クレームは、条件付き ACE（トラスティの SID に加えてユーザー クレームやデバイス クレーム、リソース属性による条件式を持つ ACE）や中央アクセス ポリシー（ファイル サーバーのリソースに適用する中央アクセス規則の束）の条件として評価され、通常の ACL の評価に条件を加えます（[第38章 2.3.2節](38-security-descriptors-acls.md#ch38-dacl-sacl-341ba17)、[第38章 2.4節](38-security-descriptors-acls.md#ch38-ace-evaluation)）。通常の ACE の照合は、クレームがあっても同じように行われます。信頼境界で情報がフィルタリングされる場合もあり、クライアント側トークンの全情報が別[フォレスト](../GLOSSARY.md#term-forest)のサーバーへそのまま伝わるとは限りません。

MIC は、トークンの整合性レベルと対象オブジェクトの整合性ラベルを比べてアクセスを制限する仕組みで、DACL より前に評価されます [[17]](#ch37-ref-17)。オブジェクト側の整合性ラベルは SACL に記録され、ラベルのないオブジェクトは既定で Medium として `No-Write-Up`（`NW`）方針で評価されます（[第38章 2.5節](38-security-descriptors-acls.md#ch38-mandatory-integrity)）。

トークン側では、標準ユーザーと UAC の通常用のトークンが Medium（`S-1-16-8192`）、昇格したトークンが High（`S-1-16-12288`）を持ちます（[2.3.7節](#ch37-screen-verify-32-01-a-section)、[4.5.1節](#ch37-screen-verify-32-04-a-section)）。そのため、DACL が `Everyone` にフルコントロールを許していても、High ラベルが付いたファイルへの Medium プロセスからの書き込みは MIC で拒否されます [[17]](#ch37-ref-17)。

トークンの整合性レベルは、`whoami /groups` では所属グループと同じ一覧に `Mandatory Label` として表示されますが、評価は DACL とは別の段階で行われます。Medium と High の PowerShell から High ラベルのファイルへ書き込むときの結果の違いを[図37-12](#figure-37-access-tokens-13)で比較します。

<a id="figure-37-access-tokens-13" name="figure-37-access-tokens-13"></a>

![図37-12 MIC が DACL より先に書き込みを止める例](../images/37-access-tokens-13.png)

**図37-12**　MIC が DACL より先に書き込みを止める例

[図37-12](#figure-37-access-tokens-13)のように、対象ファイルの DACL が `Everyone` にフルコントロールを許可していても、整合性ラベルに High `(NW)` が付いていると判定結果が分かれます。Medium 整合性の PowerShell からの書き込みは DACL の評価へ進む前の整合性検査で止められて `Access is denied.` になる一方、High 整合性の PowerShell は整合性検査と DACL 評価の双方を通過して追記に成功します。

<a id="ch37-observe-token-mandatory-label" name="ch37-observe-token-mandatory-label"></a>

#### 3.4.1 Mandatory Label と所属グループ一覧の表示

`whoami /all /fo list` の一覧形式で出力すると、現在のトークンのユーザー名、所属グループ、および整合性レベル（`Mandatory Label`）が縦に並んで表示されます（トークンの論理構造は[2.3節](#ch37-token-fields)）。

```powershell
whoami /all /fo list | Select-String -Pattern 'User Name|Mandatory Label|Group Name' | Select-Object -First 16
```

<a id="ch37-screen-verify-32-14" name="ch37-screen-verify-32-14"></a>

![画面37-7 whoami /all /fo list の User Name・Mandatory Label・Group Name](../images/captures/VERIFY-37-14.png)

**画面37-7**　whoami /all /fo list の User Name・Mandatory Label・Group Name

[画面37-7](#ch37-screen-verify-32-14)では、表形式ではなく `/fo list` 形式で出力を絞り込むことで、`User Name`、各 `Group Name`、そして末尾の `Group Name: Mandatory Label\High Mandatory Level` を縦に並べて確認できます。トークンの整合性レベルは `whoami` の出力上では `Group Name` の 1項目として現れますが、内部では `SE_GROUP_INTEGRITY` 属性を持つ整合性 SID として管理されます（昇格前後の違いは[4.5.1節](#ch37-screen-verify-32-04-a-section)）。

実機で確かめる：[4.6.1 department のクレームの種類を作る](#ch37-screen-verify-32-05-a-section)、[4.6.2 High のラベルと Everyone:(F) を持つファイル](#ch37-screen-verify-32-06-a-section)

<a id="ch37-version-history" name="ch37-version-history"></a>

### 3.5 Windows Server 2025 での状態と歴史的背景

前提：[2.1 アクセストークンとほかの「トークン」](#ch37-token-purpose)、[2.4 トークンが作られる順序](#ch37-logon-token)

Windows Server 2025 でも、プライマリ トークンと偽装トークンの区別と、SID にもとづく認可は変わりません。NTLMv1 と Data Encryption Standard（DES）の削除 [[26]](#ch37-ref-26) は認証の方式の変化であり、トークンの構造やトークンで認可する仕組みは変わりません。Kerberos の PAC は、サーバーがトークンを作るときの材料（所属グループの SID など）を運ぶ認可データです（[第31章 2.7節](31-kerberos.md#ch31-pac-and-authorization)）。PAC には改ざんを検出するための署名があり [[27]](#ch37-ref-27)、その検証が強化されると、トークンに入る認可情報を信頼できるものにする効果があります。

Credential Guard は、NTLM のパスワードハッシュや Kerberos の TGT などの資格情報を保護する機能です。Credential Guard を使っても、一般のアプリケーションは Windows トークンや認可済みの操作能力をこれまでどおり使えます。PC 上のマルウェアが、資格情報に付随する権限を使うことも、Credential Guard では防げません [[25]](#ch37-ref-25)。正当にログオンしたプロセスを悪意あるコードが操作すれば、そのプロセスの権限でリソースに到達されるおそれが残ります。そのため、資格情報の保護と、実行中のコード・プロセス・ハンドル・IPC の保護は、別々の対策として考えます。

Windows NT 4.0 混在モード向けのグループ制約は、Windows Server 2025 には存在しません。一方、トークンの参照が公開 API の情報クラス（`TOKEN_INFORMATION_CLASS`）に限られる点や、ログオン後の AD 変更が既存のトークンや取得済みのハンドルへ遡って反映されない点（[2.4.6節](#ch37-logon-token-2269378)、[2.5節](#ch37-access-check)）は、Windows Server 2025 でも変わらない基本設計です。

<a id="ch37-settings-limits" name="ch37-settings-limits"></a>

### 3.6 設定値・既定値・上限の一覧

前提：[2.3 トークンの論理構造](#ch37-token-fields)、[2.7 UAC の2つのコンテキスト](#ch37-uac)、[3.4 クレーム、デバイス、強制整合性](#ch37-claims-integrity)

本章で扱ったアクセストークンの上限、UAC・クレームのレジストリ値とセキュリティ オプション、整合性レベルの既定値を一覧にまとめます。

| 項目・設定場所 | 既定値・上限 | 意味・影響 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| アクセストークン内のグループ所属上限 | 約 1,010 グループ以上で失敗するおそれ（トークン内のグループ SID 配列上限は 1,024個。1,010 個未満に抑えることを推奨） | 入れ子・`SIDHistory` を含め上限を超えると LSA がトークンを作れずログオンに失敗する [[20]](#ch37-ref-20)[[30]](#ch37-ref-30) | [2.3.1節](#ch37-token-fields-5ab19b6) | [2.3.7節](#ch37-screen-verify-32-01-a-section)、[3.2.5節](#ch37-observe-windowsidentity-token-info) |
| `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` `EnableLUA` | `1`（有効） | Admin Approval Mode の有効／無効 [[4]](#ch37-ref-4)[[33]](#ch37-ref-33) | [2.7節](#ch37-uac) | [4.5.1節](#ch37-screen-verify-32-04-a-section)、[4.7節](#ch37-token-diagnosis) |
| 同キー `FilterAdministratorToken` | `0`（無効） | `0` では RID `500` のビルトイン `Administrator` がトークン分割の対象外になる [[4]](#ch37-ref-4)[[33]](#ch37-ref-33) | [2.7節](#ch37-uac) | [4.5.1節](#ch37-screen-verify-32-04-a-section) |
| 同キー `LocalAccountTokenFilterPolicy` | 未設定（`0` 相当：フィルター有効） | ローカル管理者のネットワークログオン（`LogonType = 3`）で管理権限を除去する。ドメイン管理者は対象外 [[31]](#ch37-ref-31) | [2.7節](#ch37-uac) | [4.7節](#ch37-token-diagnosis)、[2.4.3節](#ch37-observe-remote-endpoint-acl) |
| `User Account Control: Behavior of the elevation prompt for administrators in Admin Approval Mode`（ユーザー アカウント制御: 管理者承認モードでの管理者に対する昇格プロンプトの動作、`ConsentPromptBehaviorAdmin`） | 既定：`5`（Prompt for consent for non-Windows binaries） | 管理者の昇格時に、確認を出さない・資格情報を求める・同意を求める、のどれにするかを決める [[33]](#ch37-ref-33) | [2.7節](#ch37-uac) | [4.5.1節](#ch37-screen-verify-32-04-a-section) |
| `User Account Control: Behavior of the elevation prompt for standard users`（ユーザー アカウント制御: 標準ユーザーに対する昇格プロンプトの動作、`ConsentPromptBehaviorUser`） | 既定：`3`（Prompt for credentials） | 標準ユーザーが昇格するとき、資格情報を求めるか、昇格を拒否するかを決める [[33]](#ch37-ref-33) | [2.7節](#ch37-uac) | — |
| `User Account Control: Switch to the secure desktop when prompting for elevation`（ユーザー アカウント制御: 昇格のプロンプト時にセキュリティで保護されたデスクトップに切り替える、`PromptOnSecureDesktop`） | 既定：`1`（有効） | 有効なら、昇格の確認はすべて安全なデスクトップに出る [[33]](#ch37-ref-33) | [2.7節](#ch37-uac) | — |
| `HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters` `MaxTokenSize` | 48,000バイト（Windows Server 2012／Windows 8 以降の既定。65,535 未満を推奨） | Kerberos 認証トークン（チケット／PAC）の受信バッファー上限。LSA の 1,024 SID 上限とは独立 [[20]](#ch37-ref-20)[[35]](#ch37-ref-35) | [2.3.1節](#ch37-token-fields-5ab19b6)、[第31章 3.3.3節](31-kerberos.md#ch31-names-transport-and-time-75d5da8) | — |
| `HKLM\Software\Microsoft\Windows\CurrentVersion\Policies\System\KDC\Parameters` `EnableCbacAndArmor` / `CbacAndArmorLevel` | 未構成（無効） | DC 側のクレーム・複合認証・Kerberos Armoring サポート（`1` / `1` で Enabled・Supported）[[22]](#ch37-ref-22) | [3.4節](#ch37-claims-integrity) | [4.6.1節](#ch37-screen-verify-32-05-a-section) |
| `HKLM\Software\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters` `EnableCbacAndArmor` | 未構成（無効） | クライアント側のクレーム・複合認証・Kerberos Armoring サポート（`1` で有効）[[22]](#ch37-ref-22) | [3.4節](#ch37-claims-integrity) | [4.6.1節](#ch37-screen-verify-32-05-a-section) |
| オブジェクトの既定整合性ラベルと MIC 方針 | ラベルなしは `Medium`（`S-1-16-8192`）、`No-Write-Up`（`NW`） | 標準トークン（`Medium`）から `High`（`S-1-16-12288`）ラベル付き対象への書き込みを DACL 評価前に拒否する [[17]](#ch37-ref-17) | [2.5節](#ch37-access-check)、[3.4節](#ch37-claims-integrity) | [4.6.2節](#ch37-screen-verify-32-06-a-section)、[3.4.1節](#ch37-observe-token-mandatory-label) |

<a id="ch37-hands-on" name="ch37-hands-on"></a>

## 4. 実機で確かめる：アクセストークンの動作と設定による違い

<a id="ch37-ho-tools" name="ch37-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認はクライアント端末（標準ユーザー `user01` と管理者アカウント）と DC で行います。

確認に使う主な道具は、`whoami`、`klist`、`icacls`、`runas`、イベント ビューアー（`eventvwr.msc`）、PowerShell の ActiveDirectory・GroupPolicy モジュールです。Security ログの参照とクレーム定義の作成には管理者権限が必要です。

第4部で作成・削除する主な試験用オブジェクトの一覧は次のとおりです。各節の末尾で後片付けまで完結させるため、必要な節だけ単独で実行しても環境を汚さずに試せます。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `$env:TEMP\owner-test.txt` | 一時ファイル | [4.2節](#ch37-observe-token-default-owner-file) | 4.2節の末尾 |
| 試験グループ `Project Alpha`（または既存検証グループの所属変更） | AD グループ | [4.3.2節](#ch37-screen-verify-32-03-a-section) | 4.3.2節の末尾 |
| `$env:TEMP\DenyTest` | 一時フォルダー・ファイル | [4.4節](#ch37-observe-admin-deny-ace) | 4.4節の末尾 |
| `C:\Temp\uac-test` | 一時フォルダー・管理者専用ファイル | [4.5.1節](#ch37-screen-verify-32-04-a-section) | 4.5.1節の末尾 |
| クレーム定義 `department`・試験ユーザー `claim-user`・クレーム検証用 [GPO](../GLOSSARY.md#term-gpo) 2件 | AD クレーム定義・AD ユーザー・GPO | [4.6.1節](#ch37-screen-verify-32-05-a-section) | 4.6.1節の末尾 |
| `$env:TEMP\MicTest` | 一時フォルダー・ファイル | [4.6.2節](#ch37-screen-verify-32-06-a-section) | 4.6.2節の末尾 |

状態を変える操作ごとの影響と戻し方は、次の表のとおりです。

| 状態を変える操作 | 影響すること | 戻し方 |
| --- | --- | --- |
| 一時ファイルの作成（4.2節） | `$env:TEMP\owner-test.txt` が作られる | `finally` ブロックの `Remove-Item` で削除する |
| グループ所属の変更と `klist purge`（4.3.2節） | 検証用グループが作成され、試験ユーザーの所属が広がり、実行中セッションの Kerberos チケットが消去される | `Remove-ADGroupMember` で追加した所属を外し、`Remove-ADGroup` で検証用グループを削除する。チケットはサービスへ再接続して再取得する |
| 一時フォルダーの拒否 ACE 設定（4.4節） | `$env:TEMP\DenyTest` 配下に検証用フォルダーとファイルが作られる | `icacls /remove:d` で拒否 ACE を外し、`Remove-Item -Recurse -Force` で削除する |
| 管理者専用 DACL 付き一時ファイルの作成と所有権取得（4.5.1節） | `C:\Temp\uac-test\admin-only.txt` が作成され、`takeown /f` で所有者が変更される | 確認後に昇格した PowerShell で `Remove-Item 'C:\Temp\uac-test' -Recurse -Force` を実行して削除する |
| クレーム定義の作成・GPO 適用・試験ユーザーの作成（4.6.1節） | 構成パーティションに `msDS-ClaimType` が追加され、DC・クライアントの Kerberos クレーム設定が変わる | クレーム対応 GPO のリンク解除・削除後に `Remove-ADClaimType` と試験ユーザーの削除を行う |
| 一時フォルダーの整合性ラベル設定（4.6.2節） | `$env:TEMP\MicTest` 配下に検証用フォルダーとファイルが作られる | `Remove-Item -Recurse -Force` で削除する |

<a id="ch37-observe-token-fields" name="ch37-observe-token-fields"></a>
<a id="ch37-observe-token-default-owner-file" name="ch37-observe-token-default-owner-file"></a>

### 4.2 新規ファイルへの既定所有者とプライマリ グループの反映を確認する

昇格した PowerShell（ローカル管理者権限）でクライアント端末のユーザー一時ディレクトリ（`$env:TEMP`）にテスト用ファイルを新規作成し、`Get-Acl` の `Owner` と `Group` に現行トークンの既定所有者とプライマリ グループが入ることを確認します（[2.3.5節](#ch37-token-fields-05821ff)）。コマンド末尾の `finally` ブロックで一時ファイルを削除します。

```powershell
$f = "$env:TEMP\owner-test.txt"
Set-Content -Path $f -Value 'test'
try {
    $a = Get-Acl $f
    [pscustomobject]@{
        File   = $f
        Owner  = $a.Owner
        Group  = $a.Group
        Whoami = (whoami)
    } | Format-List
} finally {
    Remove-Item $f -Force -ErrorAction SilentlyContinue
}
```

<a id="ch37-screen-verify-32-11" name="ch37-screen-verify-32-11"></a>

![画面37-8 一時ファイルの Get-Acl（Owner・Group）と whoami の一致確認](../images/captures/VERIFY-37-11.png)

**画面37-8**　一時ファイルの Get-Acl（Owner・Group）と whoami の一致確認

[画面37-8](#ch37-screen-verify-32-11)は、昇格した PowerShell で一時ファイルを作成した結果です。実行ユーザー（`Whoami`）はドメイン ユーザーですが、作成されたファイルの `Owner` はユーザー個人の SID ではなく `BUILTIN\Administrators` になり、`Group` にはプライマリ グループである `Domain Users` が設定されています。[画面37-12b](#ch37-screen-verify-32-04-b)で `BUILTIN\Administrators` に `Group owner` 属性が付いていたとおり、ローカル `Administrators` が有効なトークンでは、既定の所有者が `BUILTIN\Administrators` になります。この結果が、実際のファイルの `Owner` に表れています。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `Owner` | `BUILTIN\Administrators` | 昇格トークンの既定所有者。ユーザー個人の SID にはならない |
| `Group` | `Domain Users` | トークンのプライマリ グループ |
| `Whoami` | ドメイン ユーザー | ファイルを作成した実行ユーザー。`Owner` とは別 |

<a id="ch37-observe-logon-token" name="ch37-observe-logon-token"></a>

### 4.3 ログオン ID とグループ所属変更の反映を確認する

同じアカウントでも、UAC の昇格前後でログオン ID が異なり、AD でグループを追加しても実行中のトークンはすぐには変わりません（[2.4節](#ch37-logon-token)）。

<a id="ch37-screen-verify-32-02-a-section" name="ch37-screen-verify-32-02-a-section"></a>

#### 4.3.1 昇格前後の SID・ログオン ID・セッション番号を比較する

ログオン セッションは資格情報の管理に、リモートデスクトップサービスのセッションは画面や接続に関係します（[2.4.4節](#ch37-logon-token-81eb4b7)）。同じ管理者ユーザーの通常の PowerShell と「管理者として実行」で開いた PowerShell で次を実行し、`whoami /user`、`klist` の `Current LogonId` と `Cached Tickets`、および `SessionId` を比べます。

```powershell
whoami /user
klist
(Get-Process -Id $PID).SessionId
```

<a id="ch37-screen-verify-32-02-a" name="ch37-screen-verify-32-02-a"></a>

![画面37-9a 昇格していない PowerShell の SID・ログオン ID・セッション番号](../images/captures/VERIFY-37-02-a.png)

**画面37-9a**　昇格していない PowerShell の SID・ログオン ID・セッション番号

<a id="ch37-screen-verify-32-02-b" name="ch37-screen-verify-32-02-b"></a>

![画面37-9b 昇格した PowerShell の SID・ログオン ID・セッション番号](../images/captures/VERIFY-37-02-b.png)

**画面37-9b**　昇格した PowerShell の SID・ログオン ID・セッション番号

[画面37-9a](#ch37-screen-verify-32-02-a)（昇格前）と[画面37-9b](#ch37-screen-verify-32-02-b)（昇格後）では、ユーザー SID（末尾の RID は `1118`）と画面のセッション番号（`SessionId` は `1`）が一致しています。一方、`klist` 先頭の `Current LogonId` は、昇格前が `0:0x32aaf`、昇格後が `0:0x26aea` と別の値です。ログオン ID はトークンの `AuthenticationId`（LUID）を表すため [[10]](#ch37-ref-10)、UAC で分割された 2つのトークンが別々のログオン セッションに属していることが分かります。また、Kerberos のチケットはログオン セッションごとに保持されるため [[18]](#ch37-ref-18)、`Cached Tickets` の件数も `8` 件と `5` 件で独立しています。

| 項目 | 昇格前（画面37-9a） | 昇格後（画面37-9b） | 読み方 |
| --- | --- | --- | --- |
| ユーザー SID の RID | `1118` | `1118` | 同じユーザー |
| `SessionId` | `1` | `1` | 同じ画面のセッション |
| `Current LogonId` | `0:0x32aaf` | `0:0x26aea` | 別のログオン セッション |
| `Cached Tickets` | `8` 件 | `5` 件 | チケットはログオン セッションごとに保持される |

<a id="ch37-screen-verify-32-03-a-section" name="ch37-screen-verify-32-03-a-section"></a>

#### 4.3.2 グループ追加の前後と klist purge の後のトークンを比較する

> [!WARNING]
> グループへの追加で許可が広がり、`klist purge` は対象セッションのチケットを消去します（実行中セッションのアクセストークンは更新しません）。確認後は手順 4 の `Remove-ADGroupMember` と `Remove-ADGroup` を実行して元の状態に戻してください（チケットは必要なサービスへ再接続すると再取得されます）。

既存の PowerShell のまま DC でグループ所属を追加し、さらに `klist purge` を実行した場合と、サインアウトしてサインインし直した場合とで、`whoami /groups` のドメイングループ一覧を比較します（[2.4.6節](#ch37-logon-token-2269378)）。

```powershell
# 0. DC 上（Domain Admins）で検証用グループを用意する
New-ADGroup -Name 'Project Alpha' -GroupScope Global -GroupCategory Security

# 1. クライアント端末（user01 の既存 PowerShell）で追加前の所属を確認する
whoami /groups | Select-String '^AD\\'

# 2. DC 上で user01 をグループへ追加した後、クライアントの同じ PowerShell で追加直後と klist purge 後を確認する
# （DC 側）Add-ADGroupMember -Identity 'Project Alpha' -Members 'user01'
whoami /groups | Select-String '^AD\\'
klist purge
whoami /groups | Select-String '^AD\\'

# 3. クライアント端末でサインアウトしてサインインし直した新しい PowerShell で確認する
whoami /groups | Select-String '^AD\\'

# 4. 確認後に DC 上で所属を外し、検証用グループを削除する
Remove-ADGroupMember -Identity 'Project Alpha' -Members 'user01' -Confirm:$false
Remove-ADGroup -Identity 'Project Alpha' -Confirm:$false
```

<a id="ch37-screen-verify-32-03-a" name="ch37-screen-verify-32-03-a"></a>

![画面37-10a グループ追加の前後と klist purge の後（同じ PowerShell）](../images/captures/VERIFY-37-03-a.png)

**画面37-10a**　グループ追加の前後と klist purge の後（同じ PowerShell）

<a id="ch37-screen-verify-32-03-b" name="ch37-screen-verify-32-03-b"></a>

![画面37-10b サインインし直した後](../images/captures/VERIFY-37-03-b.png)

**画面37-10b**　サインインし直した後

[画面37-10a](#ch37-screen-verify-32-03-a)は、サインイン時点で `Sales Team` に所属しているユーザーの PowerShell ウィンドウで、同じコマンドを 3回続けて実行した出力です。実行したのは、DC 上で別のグローバルグループ `Project Alpha` に追加する前、追加した直後、`klist purge` を実行した後（`Current LogonId is 0:0x345e5`、`Ticket(s) purged!`）です。3回とも `Sales Team` の 1行だけが表示され、`Project Alpha` の行は現れません。[画面37-10b](#ch37-screen-verify-32-03-b)は、サインアウトしてサインインし直した後の新しい PowerShell で、`Sales Team` と `Project Alpha`（どちらも `Type` は `Group`）の 2行が並んでいます。`klist purge` が消すのは Kerberos チケットだけであり、実行中プロセスのアクセストークンに新しいグループを反映するには再サインインが必要だと分かります。

グループ追加の前後で何が変わり、何が変わらないかを並べると次のとおりです。

| 操作の段階 | AD 上のグループ所属 | セッション内の Kerberos チケット | 実行中プロセスのトークン（`whoami /groups`） |
| --- | --- | --- | --- |
| 1. グループ追加前 | `Sales Team` のみ | 追加前の PAC を含むチケット | `Sales Team` のみ（[画面37-10a](#ch37-screen-verify-32-03-a)） |
| 2. DC で `Project Alpha` に追加直後 | `Sales Team`＋`Project Alpha` | 追加前のチケットのまま | 変わらず `Sales Team` のみ |
| 3. 同じウィンドウで `klist purge` 実行後 | `Sales Team`＋`Project Alpha` | チケットはいったん消去される | 変わらず `Sales Team` のみ（トークンは作り直されない） |
| 4. サインアウト→サインインし直し後 | `Sales Team`＋`Project Alpha` | 新しい PAC を含むチケットを再取得 | **`Sales Team`＋`Project Alpha` の 2件に更新**（[画面37-10b](#ch37-screen-verify-32-03-b)） |

<a id="ch37-observe-admin-deny-ace" name="ch37-observe-admin-deny-ace"></a>

### 4.4 拒否 ACE によるアクセス拒否を確認する

> [!WARNING]
> 次のスクリプトは検証用一時フォルダー（`$env:TEMP\DenyTest`）を作成して `BUILTIN\Administrators` への拒否 ACE を設定し、確認後に拒否 ACE の解除とフォルダー削除まで実行します。既存の業務フォルダーやシステム フォルダーには絶対に適用せず、途中で中断した場合は末尾の `icacls ... /remove:d` と `Remove-Item` を手動で実行してください。

一時フォルダーに `BUILTIN\Administrators` への読み取り拒否 ACE を設定し、`Administrators` が有効（`Enabled group`）になっている昇格セッションでも拒否 ACE によって読み取りが遮断されることを確認します（[2.3.2節](#ch37-token-fields-cab8130)、[2.5節](#ch37-access-check)）。

```powershell
$d = "$env:TEMP\DenyTest"
New-Item -ItemType Directory -Force $d | Out-Null
Set-Content "$d\secret.txt" 'ok'
icacls $d /deny 'BUILTIN\Administrators:(OI)(CI)R' | Select-String 'processed'
whoami /groups | Select-String 'Administrators'
try {
    Get-Content "$d\secret.txt" -ErrorAction Stop
} catch {
    '[Elevated Admin with Deny ACE] ' + $_.Exception.Message
}
icacls $d /remove:d 'BUILTIN\Administrators' | Out-Null
Remove-Item $d -Recurse -Force
"Cleaned: $(-not (Test-Path $d))"
```

<a id="ch37-screen-verify-32-09" name="ch37-screen-verify-32-09"></a>

![画面37-11 一時フォルダーへの BUILTIN\Administrators 拒否 ACE 適用時のアクセス拒否と削除](../images/captures/VERIFY-37-09.png)

**画面37-11**　一時フォルダーへの BUILTIN\Administrators 拒否 ACE 適用時のアクセス拒否と削除

[画面37-11](#ch37-screen-verify-32-09)では、`whoami /groups` の出力で `BUILTIN\Administrators`（`S-1-5-32-544`）が `Mandatory group, Enabled by default, Enabled group, Group owner` となった有効な昇格トークンであることを確認できます。それでも、`icacls` で `(OI)(CI)R` の拒否 ACE を付与した後は `Get-Content` が `Access is denied` で拒否されます。DACL では拒否 ACE が許可 ACE より先に評価されるため、有効な `Administrators` SID でも、UAC の通常用のトークンで拒否専用になった `Administrators` SID でも、拒否 ACE が評価され、読み取りは拒否されます。末尾の `Cleaned: True` で一時フォルダーの削除完了まで確認できます。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `BUILTIN\Administrators`（`S-1-5-32-544`） | 型 `Alias`、`Mandatory group, Enabled by default, Enabled group, Group owner` | 昇格トークンで有効な SID |
| `icacls` の結果 | `Successfully processed 1 files; Failed processing 0 files` | 拒否 ACE `(OI)(CI)R` を設定できた |
| `Get-Content` の結果 | `Access is denied` | 有効な SID でも拒否 ACE が当たる |
| 末尾の出力 | `Cleaned: True` | 一時フォルダーを削除できた |

<a id="ch37-observe-uac" name="ch37-observe-uac"></a>

### 4.5 UAC の昇格前後のトークンを確認する

UAC の通常用と管理用のトークンでは、同じグループ SID でも属性が異なります（[2.7節](#ch37-uac)）。通常のトークン、管理者昇格トークン、さらに制限トークン（[3.1節](#ch37-restricted-token)）で特権とグループ属性がどう変わるかを比べます。

<a id="ch37-screen-verify-32-04-a-section" name="ch37-screen-verify-32-04-a-section"></a>

#### 4.5.1 昇格していない PowerShell と昇格した PowerShell の whoami /groups と /priv

通常の PowerShell と「管理者として実行」で開いた PowerShell、さらに制限付きトークンで起動したコマンドプロンプト（`runas /trustlevel:0x20000`）で `whoami /groups` と `whoami /priv` を比べます。

```powershell
# 通常の PowerShell と「管理者として実行」の PowerShell でそれぞれ実行する
whoami /groups
whoami /priv

# 参考：管理者アカウントから、制限付きトークン（通常ユーザー水準）で別ウィンドウを起動する
runas /trustlevel:0x20000 "cmd /k whoami /groups & whoami /priv"
```

<a id="ch37-screen-verify-32-04-a" name="ch37-screen-verify-32-04-a"></a>

![画面37-12a 昇格していない PowerShell の whoami /groups と /priv](../images/captures/VERIFY-37-04-a.png)

**画面37-12a**　昇格していない PowerShell の whoami /groups と /priv

<a id="ch37-screen-verify-32-04-b" name="ch37-screen-verify-32-04-b"></a>

![画面37-12b 昇格した PowerShell の whoami /groups](../images/captures/VERIFY-37-04-b.png)

**画面37-12b**　昇格した PowerShell の whoami /groups

[画面37-9a](#ch37-screen-verify-32-02-a)と同じ管理者ユーザーで、通常の PowerShell と「管理者として実行」で開いた PowerShell（タイトルが `Administrator: Windows PowerShell`）を使い、`whoami /groups` と `whoami /priv` を実行すると、[画面37-12a](#ch37-screen-verify-32-04-a)〜[画面37-12c](#ch37-screen-verify-32-04-c)のようになります。

- [画面37-12a](#ch37-screen-verify-32-04-a)（通常の PowerShell）：`BUILTIN\Administrators` は `Group used for deny only`、`Mandatory Label` は `Medium Mandatory Level`（`S-1-16-8192`）です。`whoami /priv` の特権は `SeShutdownPrivilege`、`SeChangeNotifyPrivilege`（`Enabled`）、`SeUndockPrivilege`、`SeIncreaseWorkingSetPrivilege`、`SeTimeZonePrivilege` の 5件で、[画面37-2b](#ch37-screen-verify-32-01-b)の標準ユーザーと同じ特権しか持ちません [[4]](#ch37-ref-4)。`Administrators` は一覧にあっても拒否専用のため、許可 ACE では何も許可されず拒否 ACE だけが評価されます [[8]](#ch37-ref-8)。
- [画面37-12b](#ch37-screen-verify-32-04-b)（昇格した PowerShell の `whoami /groups`）：`BUILTIN\Administrators` は `Mandatory group, Enabled by default, Enabled group, Group owner` と有効になり、オブジェクトの所有者として割り当てられる SID を表す `Group owner` も付きます [[9]](#ch37-ref-9)。`Mandatory Label` は `High Mandatory Level`（`S-1-16-12288`）です。

<a id="ch37-screen-verify-32-04-c" name="ch37-screen-verify-32-04-c"></a>

![画面37-12c 昇格した PowerShell の whoami /priv](../images/captures/VERIFY-37-04-c.png)

**画面37-12c**　昇格した PowerShell の whoami /priv

[画面37-12c](#ch37-screen-verify-32-04-c)は昇格した PowerShell の `whoami /priv` で、特権は 24件に増え、`SeDebugPrivilege`、`SeImpersonatePrivilege`、`SeCreateGlobalPrivilege`、`SeChangeNotifyPrivilege` が `Enabled`、ほかは `Disabled` です。昇格した側でも多くの特権は `Disabled` で、必要なプログラムが使うときに有効にします（[2.3.3節](#ch37-token-fields-b841ae7)）。

同じ管理者アカウントで起動したプロセスでも、UAC の通常起動・管理者昇格・制限付きトークンの3つでは、グループ属性と特権、整合性レベルが次のように変わります。

| トークンの状態 | `BUILTIN\Administrators` の属性 | 保有特権数 | 整合性レベル（MIC） | 管理操作・保護領域への書き込み |
| --- | --- | --- | --- | --- |
| **通常起動（UAC フィルター済みトークン）**（[画面37-12a](#ch37-screen-verify-32-04-a)） | `Group used for deny only`（許可に使えず、拒否 ACE だけ有効） | 5件（標準ユーザーと同じ） | `Medium`（`S-1-16-8192`） | 拒否（許可 ACE が適用されず、High ラベルでも止まる） |
| **管理者として実行（昇格トークン）**（[画面37-12b](#ch37-screen-verify-32-04-b)・[画面37-12c](#ch37-screen-verify-32-04-c)） | `Mandatory group, Enabled by default, Enabled group, Group owner` | 24件（4件 `Enabled`、20件 `Disabled`） | `High`（`S-1-16-12288`） | 許可（必要な特権も有効化して使える） |
| **制限付きトークン（`CreateRestrictedToken` / `runas /trustlevel:0x20000`）** | 管理者 SID を `deny-only` 化し、必要に応じて制限 SID も追加 | 管理者特権を削除（`DISABLE_MAX_PRIVILEGE` なら `SeChangeNotifyPrivilege` 以外の特権がすべて無効になる） | 元以下へ制限可能 | 通常 SID と制限 SID の**両方**で許可されたリソースだけ許可 |

さらに、`BUILTIN\Administrators` の `Group used for deny only` 属性と `SeTakeOwnershipPrivilege` の有無が実際のファイル読み取りと所有権取得の成否へ直結することを確かめます。昇格した PowerShell で `SYSTEM:(F)` と `BUILTIN\Administrators:(F)` だけを明示設定したファイルを作成し、同じ管理者アカウントの通常（フィルター済み）トークンと昇格トークンの双方から `Get-Content` と `takeown /f` を実行します（確認後は一時フォルダーを削除します）。

```powershell
# 1. 昇格した PowerShell で Administrators と SYSTEM のみを許可するファイルを作る
$dir = 'C:\Temp\uac-test'
New-Item -ItemType Directory -Force $dir | Out-Null
Set-Content "$dir\admin-only.txt" 'admin-only payload'
icacls "$dir\admin-only.txt" /inheritance:r /grant 'NT AUTHORITY\SYSTEM:(F)' /grant 'BUILTIN\Administrators:(F)'
icacls "$dir\admin-only.txt"

# 2. 同じ管理者アカウントの「通常（非昇格）」と「昇格」の各 PowerShell で同じ 5 行を実行する
whoami; whoami /groups | Select-String 'Mandatory Level'
whoami /groups | Select-String 'BUILTIN\\Administrators'
Get-Content "$dir\admin-only.txt"
whoami /priv | Select-String 'SeTakeOwnershipPrivilege'
takeown /f "$dir\admin-only.txt"

# 3. 確認後に昇格した PowerShell で一時フォルダーを削除する
# Remove-Item 'C:\Temp\uac-test' -Recurse -Force
```

<a id="ch37-screen-verify-37-16" name="ch37-screen-verify-37-16"></a>

![画面37-13 同一管理者アカウントの非昇格トークンと昇格トークンによるファイル読み取りと takeown の成否比較](../images/captures/VERIFY-37-16.png)

**画面37-13**　同一管理者アカウントの非昇格トークンと昇格トークンによるファイル読み取りと takeown の成否比較

[画面37-13](#ch37-screen-verify-37-16)では、同じ管理者アカウントが同じファイル（明示 DACL は `NT AUTHORITY\SYSTEM:(F)` と `BUILTIN\Administrators:(F)` のみ）へアクセスしても、トークンの分割によって読み取りと所有権取得の結果が正反対に分かれます。

| 確認項目 | 非昇格（フィルター済み）トークン | 昇格トークン | 動作の理由 |
| --- | --- | --- | --- |
| 整合性レベル | `Medium Mandatory Level`（`S-1-16-8192`） | `High Mandatory Level`（`S-1-16-12288`） | UAC が通常用トークンの整合性レベルを `Medium` へ下げる |
| `BUILTIN\Administrators`（`S-1-5-32-544`） | `Group used for deny only` | `Mandatory group, Enabled by default, Enabled group, Group owner` | `deny-only` の SID は許可 ACE には一致しない |
| `Get-Content` | `Access to the path '...' is denied.` | `admin-only payload`（成功） | 非昇格側では `Administrators:(F)` の許可 ACE が評価対象から外れる |
| `SeTakeOwnershipPrivilege` | トークン内に存在しない（出力なし） | `Disabled`（トークン内に存在） | 昇格トークンだけが管理特権を保持し、必要時に有効化できる |
| `takeown /f` | `ERROR: Access is denied.` | `SUCCESS: The file (or folder): "..." now owned by user ...` | 非昇格トークンは `SeTakeOwnershipPrivilege` を持たないため所有権を奪えない |

<a id="ch37-observe-claims-integrity" name="ch37-observe-claims-integrity"></a>

### 4.6 クレームと整合性レベルを確認する

ユーザーの属性から生成されたクレームがトークンに入る動作と、ファイルの整合性ラベルが低い整合性レベルからの書き込みを遮断する動作を確かめます（[3.4節](#ch37-claims-integrity)）。

<a id="ch37-screen-verify-32-05-a-section" name="ch37-screen-verify-32-05-a-section"></a>

#### 4.6.1 department のクレームの種類を作る

> [!WARNING]
> クレーム定義の作成（`New-ADClaimType`）はフォレストの構成パーティションを変更し、DC およびクライアント向けグループポリシーオブジェクト（GPO）の設定は Kerberos のアーマリング・クレーム動作に影響します。Enterprise Admins / Domain Admins 権限が要り、確認後は必ず手順 4・手順 5 を実行して検証用 GPO・試験ユーザー・クレーム定義を削除してください。

DC 上で `department` 属性からユーザー クレームを生成する定義と試験ユーザーを用意し、KDC・クライアント双方の GPO を構成します。その後、クライアント端末を再起動して試験ユーザーでサインインし直し、`whoami /claims` と `whoami /groups` を確認します。

```powershell
# 1. DC 上（Enterprise Admins / Domain Admins）でクレーム定義と試験ユーザーを作成し、department 属性を設定する
New-ADClaimType -DisplayName 'department' -SourceAttribute 'department' -AppliesToClasses 'user'
Get-ADClaimType -Filter "DisplayName -eq 'department'"
$pw = Read-Host -AsSecureString 'claim-user の初期パスワード'
New-ADUser -Name 'claim-user' -SamAccountName 'claim-user' -AccountPassword $pw -Enabled $true
Set-ADUser -Identity 'claim-user' -Department 'Sales'

# 2. DC 上で DC 向け・クライアント向けの検証用 GPO を作成してリンクし、DC 側で gpupdate /force を実行する
$dcGpo = 'Domain Controllers Kerberos Claims'
$clGpo = 'Client Kerberos Claims'
$kdcKey = 'HKLM\Software\Microsoft\Windows\CurrentVersion\Policies\System\KDC\Parameters'
$krbKey = 'HKLM\Software\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters'
New-GPO -Name $dcGpo | New-GPLink -Target 'OU=Domain Controllers,DC=ad,DC=example,DC=com' | Out-Null
Set-GPRegistryValue -Name $dcGpo -Key $kdcKey -ValueName 'EnableCbacAndArmor' -Type DWord -Value 1 | Out-Null
Set-GPRegistryValue -Name $dcGpo -Key $kdcKey -ValueName 'CbacAndArmorLevel' -Type DWord -Value 1 | Out-Null
$clParent = (Get-ADComputer 'client01').DistinguishedName -replace '^CN=[^,]+,',''
$clTarget = if ($clParent -like 'OU=*') { $clParent } else { (Get-ADDomain).DistinguishedName }
New-GPO -Name $clGpo | New-GPLink -Target $clTarget | Out-Null
Set-GPRegistryValue -Name $clGpo -Key $krbKey -ValueName 'EnableCbacAndArmor' -Type DWord -Value 1 | Out-Null
gpupdate /force /target:computer | Out-Null
Get-GPRegistryValue -Name $dcGpo -Key $kdcKey
Get-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Policies\System\KDC\Parameters'

# 3. クライアント端末で gpupdate /force 後に再起動して claim-user でサインインし、クレームとグループを確認する
whoami /claims
whoami /groups | Select-String 'Claims Valid'

# 4. クライアント端末で claim-user からサインアウトした後、DC 上（Enterprise Admins / Domain Admins）で検証用 GPO・試験ユーザー・クレーム定義を削除する
Remove-GPO -Name $dcGpo -Confirm:$false
Remove-GPO -Name $clGpo -Confirm:$false
Remove-ADUser -Identity 'claim-user' -Confirm:$false
Remove-ADClaimType -Identity (Get-ADClaimType -Filter "DisplayName -eq 'department'") -Confirm:$false
gpupdate /force /target:computer | Out-Null

# 5. クライアント端末（client01）の管理者セッションで GPO 解除を反映する
gpupdate /force /target:computer | Out-Null
```

<a id="ch37-screen-verify-32-05-a" name="ch37-screen-verify-32-05-a"></a>

![画面37-14a department のクレームの種類を作る](../images/captures/VERIFY-37-05-a.png)

**画面37-14a**　department のクレームの種類を作る

<a id="ch37-screen-verify-32-05-b" name="ch37-screen-verify-32-05-b"></a>

![画面37-14b DC に適用する GPO の値と、gpupdate /force の後の DC のレジストリ](../images/captures/VERIFY-37-05-b.png)

**画面37-14b**　DC に適用する GPO の値と、gpupdate /force の後の DC のレジストリ

<a id="ch37-screen-verify-32-05-e" name="ch37-screen-verify-32-05-e"></a>

![画面37-14c グループポリシー管理エディターで KDC のクレームのサポートが Enabled・Supported になっている](../images/captures/VERIFY-37-05-e.png)

**画面37-14c**　グループポリシー管理エディターで KDC のクレームのサポートが Enabled・Supported になっている

<a id="ch37-screen-verify-32-05-c" name="ch37-screen-verify-32-05-c"></a>

![画面37-14d クライアントで Kerberos のクレームのサポートを有効にする](../images/captures/VERIFY-37-05-c.png)

**画面37-14d**　クライアントで Kerberos のクレームのサポートを有効にする

<a id="ch37-screen-verify-32-05-d" name="ch37-screen-verify-32-05-d"></a>

![画面37-14e whoami /claims に department が現れる](../images/captures/VERIFY-37-05-d.png)

**画面37-14e**　whoami /claims に department が現れる

[画面37-14a](#ch37-screen-verify-32-05-a)〜[画面37-14e](#ch37-screen-verify-32-05-d)の各段階で確認できる値は次のとおりです。

| 画面 | 項目 | 画面の値 | 読み方 |
| --- | --- | --- | --- |
| [画面37-14a](#ch37-screen-verify-32-05-a) | `Get-ADClaimType` の `ClaimSourceType`、`Enabled` | `AD`、`True` | AD の属性から作るクレームの種類が有効 |
| 同上 | `AppliesToClasses`、`SourceAttribute` | `CN=User,…`、`CN=Department,…` | user クラスの `department` 属性が元 |
| 同上 | 対象ユーザーの `Department` | `Sales` | クレームの値になる |
| [画面37-14b](#ch37-screen-verify-32-05-b)・[画面37-14c](#ch37-screen-verify-32-05-e) | DC 向け GPO「KDC support for claims, compound authentication and Kerberos armoring」 | `Enabled`、オプション `Supported` | DC がクレームをサポートする設定 |
| 同上 | `KDC\Parameters` の `EnableCbacAndArmor`、`CbacAndArmorLevel` | どちらも `1`（`DWord`） | GPO の値が DC のレジストリに反映された |
| [画面37-14d](#ch37-screen-verify-32-05-c) | クライアント向け GPO の `GpoStatus`、リンクの `Enabled` | `AllSettingsEnabled`、`True` | `Kerberos\Parameters` の `EnableCbacAndArmor` を `1` にする GPO をリンクした |
| [画面37-14e](#ch37-screen-verify-32-05-d) | `whoami /claims` | `"department"`（Type `String`、Value `"Sales"`） | 再サインイン後のトークンにクレームが入る |
| 同上 | `whoami /groups` | `NT AUTHORITY\Claims Valid`（`S-1-5-21-0-0-0-497`） | クレームが使われていることを示す SID |

<a id="ch37-screen-verify-32-06-a-section" name="ch37-screen-verify-32-06-a-section"></a>

#### 4.6.2 High のラベルと Everyone:(F) を持つファイル

> [!WARNING]
> 次の手順は検証用フォルダーとファイルを作成して ACL と整合性ラベルを変更します。ユーザー一時フォルダー（`$env:TEMP`）配下だけで実行し、確認後は末尾の `Remove-Item "$env:TEMP\MicTest" -Recurse -Force` を実行してテスト用フォルダーごと削除してください。

DACL で `Everyone:(F)` を許可しつつ整合性ラベルを `High` に設定したファイルに対し、昇格していない PowerShell（`Medium`）と昇格した PowerShell（`High`）の双方から追記を試みます（[2.5節](#ch37-access-check)、[3.4節](#ch37-claims-integrity)）。

```powershell
# 昇格した PowerShell でテスト用ファイルに Everyone:(F) と High 整合性ラベルを設定する
New-Item -ItemType Directory -Force "$env:TEMP\MicTest" | Out-Null
Set-Content -Path "$env:TEMP\MicTest\test.txt" -Value 'init'
icacls "$env:TEMP\MicTest\test.txt" /grant 'Everyone:F' /setintegritylevel 'H'
icacls "$env:TEMP\MicTest\test.txt"

# 同じ管理者アカウントの昇格していない PowerShell（Medium）で実行する（拒否される）
whoami /groups | Select-String 'Mandatory Label'
cmd /c "echo normal >> `"$env:TEMP\MicTest\test.txt`""
Get-Content "$env:TEMP\MicTest\test.txt"

# 同じ管理者アカウントの昇格した PowerShell（High）で実行する（追記が成功する）
whoami /groups | Select-String 'Mandatory Label'
cmd /c "echo elevated >> `"$env:TEMP\MicTest\test.txt`""
Get-Content "$env:TEMP\MicTest\test.txt"

# 確認後に昇格した PowerShell でテスト用フォルダーを削除する
Remove-Item "$env:TEMP\MicTest" -Recurse -Force
```

<a id="ch37-screen-verify-32-06-a" name="ch37-screen-verify-32-06-a"></a>

![画面37-15a High のラベルと Everyone:(F) を持つファイル](../images/captures/VERIFY-37-06-a.png)

**画面37-15a**　High のラベルと Everyone:(F) を持つファイル

<a id="ch37-screen-verify-32-06-b" name="ch37-screen-verify-32-06-b"></a>

![画面37-15b Medium の PowerShell からの追記は拒否される](../images/captures/VERIFY-37-06-b.png)

**画面37-15b**　Medium の PowerShell からの追記は拒否される

<a id="ch37-screen-verify-32-06-c" name="ch37-screen-verify-32-06-c"></a>

![画面37-15c High の PowerShell からの追記は成功する](../images/captures/VERIFY-37-06-c.png)

**画面37-15c**　High の PowerShell からの追記は成功する

[画面37-15a](#ch37-screen-verify-32-06-a)〜[画面37-15c](#ch37-screen-verify-32-06-c)の読み取り点は次のとおりです。

- [画面37-15a](#ch37-screen-verify-32-06-a)（ファイルの ACL と整合性ラベル）：`icacls` の出力には `Everyone:(F)` と `Mandatory Label\High Mandatory Level:(NW)` が並び、DACL は `Everyone` にフルコントロールを許しつつ、SACL の整合性ラベルで `High` と `No-Write-Up`（`NW`）が付いていることが分かります。
- [画面37-15b](#ch37-screen-verify-32-06-b)（`Medium` の昇格していない PowerShell）：`Mandatory Label\Medium Mandatory Level`（`S-1-16-8192`）のシェルからの追記は `Access is denied.` で弾かれ、ファイル内容は `init` のままです。
- [画面37-15c](#ch37-screen-verify-32-06-c)（`High` の昇格した PowerShell）：`High Mandatory Level`（`S-1-16-12288`）のシェルからの `echo elevated >>` は成功し、ファイル内容は `init` と `elevated` の 2行になります。

MIC が、DACL の評価より前に、低い整合性レベルからの書き込みを遮断しています。

| プロセスの整合性レベル | ファイルの DACL | ファイルの整合性ラベル | 追記（書き込み）の結果 |
| --- | --- | --- | --- |
| **`Medium`（昇格していない PowerShell）**（[画面37-15b](#ch37-screen-verify-32-06-b)） | `Everyone:(F)` | `High (NW)` | **拒否（`Access is denied.`）**（DACL 評価より前に MIC で遮断） |
| **`High`（昇格した PowerShell）**（[画面37-15c](#ch37-screen-verify-32-06-c)） | `Everyone:(F)` | `High (NW)` | **成功**（MIC を通過し、DACL でも許可） |

<a id="ch37-token-diagnosis" name="ch37-token-diagnosis"></a>

### 4.7 トークンの違いとアクセスが拒否された理由を確認する

トークン自体は画面に見えないため、調査では `whoami /all` の出力と、イベント ビューアーで Security ログに記録されたログオン イベントを突き合わせます（[2.3.6節](#ch37-token-fields-791c782)、[2.7節](#ch37-uac)）。イベント `4624`（ログオンの成功）は `Logon`、`4672`（特別な特権の割り当て）は `Special Logon` の監査サブカテゴリが有効なときに記録されます [[23]](#ch37-ref-23)。

#### 4.7.1 イベント ビューアーでの確認手順

1. 対象の端末またはサーバーで **Event Viewer**（イベント ビューアー、`eventvwr.msc`）を開きます。
2. 左ツリーから **Windows Logs** → **Security**（Windows ログ → セキュリティ）を選びます。
3. 右ペインの **Filter Current Log...**（現在のログをフィルター...）をクリックし、イベント ID に `4624, 4672` を入力して絞り込みます。
4. 対象の `4624` イベントをダブルクリックして **Event Properties**（イベントのプロパティ）を開きます。
5. **General**（全般）タブの **Logon Information** 欄で **Logon Type** と **Elevated Token** を確認し、下にスクロールして **New Logon** 欄の **Logon ID** と **Linked Logon ID** を読み取ります。

[画面37-16](#ch37-screen-verify-32-07-b)は、ネットワーク経由の `Logon Type: 3` で `Elevated Token: Yes` となった例の上部表示です。

<a id="ch37-screen-verify-32-07-b" name="ch37-screen-verify-32-07-b"></a>

![画面37-16 イベントビューアーで見た Security ログのイベント 4624（Elevated Token の確認）](../images/captures/VERIFY-37-07-b.png)

**画面37-16**　イベントビューアーで見た Security ログのイベント 4624（Elevated Token の確認）

[画面37-16](#ch37-screen-verify-32-07-b)に表示されているイベント `4624` の主な項目は次のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Security` | 認証・ログオン・アクセス制御の監査ログ |
| ソース | `Microsoft Windows security auditing.` | Windows セキュリティ監査サブシステムからの記録 |
| イベント ID | `4624` | アカウントのログオン成功（`An account was successfully logged on.`） |
| レベル / タスク | `Information` / `Logon` | 正常なログオンイベント（キーワードは `Audit Success`） |
| Logon Information | `Logon Type: 3`、`Virtual Account: No`、`Elevated Token: Yes` | ネットワーク経由のログオンで、昇格（完全）トークンが作られたことを示す |
| Subject 欄 | `Security ID: NULL SID`、`Logon ID: 0x0` | ネットワーク越しの認証要求のため、ローカルの発行元主体は空になる |

同じイベント ビューアーの `Security` ログで、管理者ユーザーがコンソールにサインインしたときの対話型ログオン（`Logon Type: 2`）を開くと、1回のサインインに対して `4624` が 2件記録されます。一方は `Elevated Token: No`（通常用のフィルター済みトークン）、もう一方は `Elevated Token: Yes`（管理用の完全トークン）で、それぞれの `Logon ID` と `Linked Logon ID` が互いを指し合います [[24]](#ch37-ref-24)。また、イベント `4672`（特別な特権の割り当て）は昇格側（`Elevated Token: Yes`）の `Logon ID` だけに記録されます [[23]](#ch37-ref-23)。通常用の側には[画面37-12a](#ch37-screen-verify-32-04-a)のとおり機微な特権が含まれないためです。

大量のイベントを特定のユーザーや `Logon Type` で絞り込むには、PowerShell の `Get-WinEvent` を使います [[7]](#ch37-ref-7)。`whoami /all` の出力と組み合わせて確認すると、トークンとログオン イベントを対応付けられます [[19]](#ch37-ref-19)。言語やイベントの版が異なる複数の端末で調べるときは、XML の `EventData` を開き、`TargetUserName`、`LogonType`、`TargetLogonId` のようにフィールド名で見分けます。

```powershell
whoami /all
Get-WinEvent -FilterHashtable @{
    LogName      = 'Security'
    ProviderName = 'Microsoft-Windows-Security-Auditing'
    Id           = 4624, 4672
    StartTime    = (Get-Date).AddHours(-2)
} -MaxEvents 50

# 管理者アカウント（例：ここでは $env:USERNAME）の対話型サインイン（LogonType = 2）から ElevatedToken と TargetLinkedLogonId を XML の EventData で抜き出す
$targetUser = $env:USERNAME
Get-WinEvent -FilterHashtable @{
    LogName      = 'Security'
    ProviderName = 'Microsoft-Windows-Security-Auditing'
    Id           = 4624
    StartTime    = (Get-Date).AddHours(-2)
} | ForEach-Object {
    $xml = [xml]$_.ToXml()
    $d = @{}; foreach ($n in $xml.Event.EventData.Data) { $d[$n.Name] = $n.'#text' }
    if ($d['TargetUserName'] -eq $targetUser -and $d['LogonType'] -eq '2') {
        [pscustomobject]@{
            TimeCreated         = $_.TimeCreated
            TargetUserName      = $d['TargetUserName']
            LogonType           = $d['LogonType']
            TargetLogonId       = $d['TargetLogonId']
            TargetLinkedLogonId = $d['TargetLinkedLogonId']
            ElevatedToken       = $d['ElevatedToken']
        }
    }
} | Format-Table -AutoSize
```

XML の `EventData` では、`ElevatedToken` の値として `%%1842` が Yes（昇格トークン）、`%%1843` が No（通常用トークン）を表します。

`whoami /all` が示すのは、そのコマンドを実行したプロセスのコンテキストだけです [[19]](#ch37-ref-19)。別サービスの偽装スレッド、別ユーザーのプロセス、リモート側で新たに作られたトークンは表示されません。同じ名前のユーザーでも、昇格したウィンドウと通常のウィンドウ、別の資格情報で起動したウィンドウでは結果が異なります。

たとえばファイル共有で拒否されたとき、クライアントの `whoami` と、ファイルサーバーが受け付けたログオンは別の記録です。サーバーが受け付けた主体は、サーバー側のイベント ビューアーで `4624` の `New Logon` 欄を確認します。監査を突き合わせるときは、同じコンピューターの `Logon ID` と時刻を使います。`Logon ID` の数値だけでは、別のコンピューターや再起動をまたいだログを結び付けられません。

イベント `4672` が示すのはトークン作成時の特権の割り当てであり、個々のファイルやレジストリ操作が許可された証拠ではありません。サービスが特定のリソースにアクセスした理由を調べるときは、リソース側の監査イベントやアプリケーションログも合わせて確認してください。

次の表は、典型的な症状と、最初に確認する情報を対応させたものです。

| 症状 | 確認する情報 |
|---|---|
| 管理者のはずなのに拒否 | SID 属性、特権、整合性、UAC 昇格状態 |
| グループ追加が反映されない | トークン・チケット発行時刻、DC 複製、対象ローカル所属 |
| 偽装の有無で結果が違う | 実効スレッドトークン、偽装レベル、復帰 |
| ローカル成功・2段目失敗 | 委任資格情報、SPN、前段・後段認証 |
| 特権の有効化が反映されない | 元トークンの特権保有、API の契約、結果確認 |
| 別ユーザーが前ユーザーのリソースへ到達 | トークン・ハンドルの共用、スレッドプール、偽装復帰 |

たとえば「グループ追加が反映されない」ときは、[画面37-10a](#ch37-screen-verify-32-03-a)のとおり、まずトークンが追加の前に作られたものかを確かめます。

<a id="ch37-summary" name="ch37-summary"></a>

## まとめ

アクセストークンは、ログオン時に集めた SID・特権・整合性レベルをカーネルに保持し、プロセスとスレッドが誰としてリソースへアクセスするかを決める仕組みです。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| プロセスとスレッドの権限をどう分離するか | プロセスは常にプライマリ トークンを持ち、サーバースレッドがクライアントの身元で処理する間だけ偽装トークンを関連付けます。`CreateProcess` など一部の API は偽装中でもプライマリ トークンを使います | [2.2 プライマリ トークンと偽装トークン](#ch37-token-kinds) |
| SID の有無だけで許可が決まらないのはなぜか | グループ SID には `Enabled` や `deny-only` の属性があり、特権にも `Enabled`／`Disabled` の状態があるためです。グループ配列には 1,024個の上限もあります | [2.3 トークンの論理構造](#ch37-token-fields) |
| リソース側のトークンはいつ作られ、いつ更新されるか | 認証で得た SID にリソース側コンピューターのローカル グループと特権を加えて LSA が作成します。AD の所属変更や `klist purge` では既存トークンは変わらず、再サインインやサービス再起動で更新されます | [2.4 トークンが作られる順序](#ch37-logon-token) |
| 整合性ラベルや DACL はどの順で評価されるか | 実効トークンを選んだあと、DACL の評価より先に MIC の整合性検査を行い、すべて許可された場合に権限付きハンドルを発行します | [2.5 実効アクセスの順序](#ch37-access-check) |
| 偽装トークンだけで別サーバーへ接続できないのはなぜか | 通常の `SecurityImpersonation` はローカルリソースに限定され、二段目のネットワーク接続には Kerberos 委任などの追加条件が必要なためです | [2.6 偽装レベル](#ch37-impersonation-level) |
| UAC の管理者が通常のウィンドウで操作を拒否されるのはなぜか | 通常用のフィルター済みトークンでは管理者特権が除かれ、`BUILTIN\Administrators` が `deny-only`（許可に使えず拒否 ACE だけ有効）になるためです | [2.7 UAC の2つのコンテキスト](#ch37-uac) |
| 制限トークンに制限 SID を追加すると判定はどう変わるか | 通常のグループ SID による評価と制限 SID の一覧による評価の両方が実行され、双方で許可された操作だけが認められます | [3.1 制限トークン](#ch37-restricted-token) |

<a id="ch37-related" name="ch37-related"></a>

関係する章は次のとおりです。

- SID の構造と割り当て：[第36章](36-security-identifiers.md#ch36-overview)
- Kerberos チケットと PAC の認可データ：[第31章 2.7節](31-kerberos.md#ch31-pac-and-authorization)
- 対話型ログオンと UAC の昇格画面：[第33章 2.8節](33-interactive-logon.md#ch33-uac-elevation)
- セキュリティ記述子、ACL、整合性ラベルのオブジェクト側評価：[第38章](38-security-descriptors-acls.md#ch38-overview)
- 特権・ユーザー権利と各種リソースのアクセス許可：[第39章 2.7節](39-permissions.md#ch39-privileges)
- クレーム、複合認証、[動的アクセス制御](../GLOSSARY.md#term-dac)（DAC）：[第40章](40-claims-compound-auth-dac.md#ch40-overview)
- 症状からの横断的な診断：[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)

[第38章](38-security-descriptors-acls.md#ch38-overview)では、トークンと照合されるリソース側のセキュリティ記述子と ACL の構造、およびアクセス チェックの評価順序を説明します。

<a id="ch37-references" name="ch37-references"></a>

## 参考資料

- [1] <a id="ch37-ref-1" name="ch37-ref-1"></a>How Access Tokens Work（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc783557(v=ws.10)
- [2] <a id="ch37-ref-2" name="ch37-ref-2"></a>Access tokens。https://learn.microsoft.com/windows/win32/secauthz/access-tokens
- [3] <a id="ch37-ref-3" name="ch37-ref-3"></a>Impersonation Levels。https://learn.microsoft.com/windows/win32/secauthz/impersonation-levels
- [4] <a id="ch37-ref-4" name="ch37-ref-4"></a>How User Account Control works。https://learn.microsoft.com/windows/security/application-security/application-control/user-account-control/how-it-works
- [5] <a id="ch37-ref-5" name="ch37-ref-5"></a>Restricted tokens。https://learn.microsoft.com/windows/win32/secauthz/restricted-tokens
- [6] <a id="ch37-ref-6" name="ch37-ref-6"></a>Security principals。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-security-principals
- [7] <a id="ch37-ref-7" name="ch37-ref-7"></a>Get-WinEvent。https://learn.microsoft.com/powershell/module/microsoft.powershell.diagnostics/get-winevent
- [8] <a id="ch37-ref-8" name="ch37-ref-8"></a>SID Attributes in an Access Token。https://learn.microsoft.com/windows/win32/secauthz/sid-attributes-in-an-access-token
- [9] <a id="ch37-ref-9" name="ch37-ref-9"></a>TOKEN_GROUPS structure (winnt.h)。https://learn.microsoft.com/windows/win32/api/winnt/ns-winnt-token_groups
- [10] <a id="ch37-ref-10" name="ch37-ref-10"></a>TOKEN_STATISTICS structure (winnt.h)。https://learn.microsoft.com/windows/win32/api/winnt/ns-winnt-token_statistics
- [11] <a id="ch37-ref-11" name="ch37-ref-11"></a>CreateProcessAsUserW function (processthreadsapi.h)。https://learn.microsoft.com/windows/win32/api/processthreadsapi/nf-processthreadsapi-createprocessasuserw
- [12] <a id="ch37-ref-12" name="ch37-ref-12"></a>ImpersonateLoggedOnUser function (securitybaseapi.h)。https://learn.microsoft.com/windows/win32/api/securitybaseapi/nf-securitybaseapi-impersonateloggedonuser
- [13] <a id="ch37-ref-13" name="ch37-ref-13"></a>RpcImpersonateClient function (rpcdce.h)。https://learn.microsoft.com/windows/win32/api/rpcdce/nf-rpcdce-rpcimpersonateclient
- [14] <a id="ch37-ref-14" name="ch37-ref-14"></a>CreateRestrictedToken function (securitybaseapi.h)。https://learn.microsoft.com/windows/win32/api/securitybaseapi/nf-securitybaseapi-createrestrictedtoken
- [15] <a id="ch37-ref-15" name="ch37-ref-15"></a>AdjustTokenPrivileges function (securitybaseapi.h)。https://learn.microsoft.com/windows/win32/api/securitybaseapi/nf-securitybaseapi-adjusttokenprivileges
- [16] <a id="ch37-ref-16" name="ch37-ref-16"></a>Assigning Privileges to an Account。https://learn.microsoft.com/windows/win32/secbp/assigning-privileges-to-an-account
- [17] <a id="ch37-ref-17" name="ch37-ref-17"></a>Mandatory Integrity Control。https://learn.microsoft.com/windows/win32/secauthz/mandatory-integrity-control
- [18] <a id="ch37-ref-18" name="ch37-ref-18"></a>klist。https://learn.microsoft.com/windows-server/administration/windows-commands/klist
- [19] <a id="ch37-ref-19" name="ch37-ref-19"></a>whoami。https://learn.microsoft.com/windows-server/administration/windows-commands/whoami
- [20] <a id="ch37-ref-20" name="ch37-ref-20"></a>Logging on a user account that is a member of more than 1,010 groups may fail on a Windows Server-based computer。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/logging-on-user-account-fails
- [21] <a id="ch37-ref-21" name="ch37-ref-21"></a>Security identifiers（Windows Server）。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-security-identifiers
- [22] <a id="ch37-ref-22" name="ch37-ref-22"></a>Policy CSP - ADMX_kdc。https://learn.microsoft.com/windows/client-management/mdm/policy-csp-admx-kdc
- [23] <a id="ch37-ref-23" name="ch37-ref-23"></a>4672(S): Special privileges assigned to new logon。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4672
- [24] <a id="ch37-ref-24" name="ch37-ref-24"></a>What's new in Windows 10 Enterprise LTSC 2015。https://learn.microsoft.com/windows/whats-new/ltsc/whats-new-windows-10-2015
- [25] <a id="ch37-ref-25" name="ch37-ref-25"></a>How Credential Guard works。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/how-it-works
- [26] <a id="ch37-ref-26" name="ch37-ref-26"></a>Features removed or no longer developed in Windows Server。https://learn.microsoft.com/windows-server/get-started/removed-deprecated-features-windows-server
- [27] <a id="ch37-ref-27" name="ch37-ref-27"></a>MS-PAC: Privilege Attribute Certificate Data Structure。https://learn.microsoft.com/openspecs/windows_protocols/ms-pac/166d8064-c863-41e1-9c23-edaaa5f36962
- [28] <a id="ch37-ref-28" name="ch37-ref-28"></a>How Security Groups are Used in Access Control。https://learn.microsoft.com/windows/win32/ad/how-security-groups-are-used-in-access-control
- [29] <a id="ch37-ref-29" name="ch37-ref-29"></a>Overview of the impersonate a client after authentication and the create global objects security settings。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/seimpersonateprivilege-secreateglobalprivilege
- [30] <a id="ch37-ref-30" name="ch37-ref-30"></a>Active Directory Domain Services maximum limits and scalability。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/active-directory-domain-services-maximum-limits
- [31] <a id="ch37-ref-31" name="ch37-ref-31"></a>User Account Control and remote restrictions - Windows Server。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/user-account-control-and-remote-restriction
- [32] <a id="ch37-ref-32" name="ch37-ref-32"></a>LogonUserW function (winbase.h)。https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-logonuserw
- [33] <a id="ch37-ref-33" name="ch37-ref-33"></a>User Account Control settings and configuration。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/user-account-control/settings-and-configuration
- [34] <a id="ch37-ref-34" name="ch37-ref-34"></a>Authentication for Remote Connections - Win32 apps。https://learn.microsoft.com/en-us/windows/win32/winrm/authentication-for-remote-connections
- [35] <a id="ch37-ref-35" name="ch37-ref-35"></a>Registry entries about Kerberos protocol and Key Distribution Center (KDC)。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/kerberos-protocol-registry-kdc-configuration-keys

[前の章：第36章](36-security-identifiers.md)｜[目次](../README.md#章一覧)｜[次の章：第38章](38-security-descriptors-acls.md)
