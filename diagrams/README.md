# 技術図の一覧

本書の図 1,392点の、番号と題の一覧です。図の番号から、本文の図の位置へ移れます。

図は、章ごとの図の定義（[diagrams/svg](svg)）から、図の道具（[tools/svgfig](../tools/svgfig/README.md)）で描いています。図の定義には、図の型と中身（文字・値・関係）を書いています。図を直して使うときは、定義を書き換えて描き直してください。

図のアイコンは [Lucide](https://lucide.dev/) のもので、ISC ライセンスに従います。

## 序章 Active Directory とは

[本文](../articles/00-what-is-active-directory.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図0-1](../articles/00-what-is-active-directory.md#figure-00-what-is-active-directory-01) | Active Directory Domain Services が担う4つの役割と利用の流れ | [PNG](../images/00-what-is-active-directory-01.png) |
| [図0-2](../articles/00-what-is-active-directory.md#figure-00-what-is-active-directory-02) | 「Active Directory」の名を持つ役割群とクラウド ID の位置づけ | [PNG](../images/00-what-is-active-directory-02.png) |
| [図0-3](../articles/00-what-is-active-directory.md#figure-00-what-is-active-directory-03) | 本書の案内図：3つの経路と11の部 | [PNG](../images/00-what-is-active-directory-03.png) |

## 第1章　ドメインとフォレストの仕組み

[本文](../articles/01-domains-forests.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図1-1](../articles/01-domains-forests.md#figure-01-domains-forests-03) | フォレスト、ドメイン、サイトの関係 | [PNG](../images/01-domains-forests-03.png) |
| [図1-2](../articles/01-domains-forests.md#figure-01-domains-forests-01) | フォレストの共有情報とレプリカの範囲 | [PNG](../images/01-domains-forests-01.png) |
| [図1-3](../articles/01-domains-forests.md#figure-01-domains-forests-06) | NC への問い合わせを支える3つの仕組み | [PNG](../images/01-domains-forests-06.png) |
| [図1-4](../articles/01-domains-forests.md#figure-01-domains-forests-07) | ツリーとフォレストルートの関係 | [PNG](../images/01-domains-forests-07.png) |
| [図1-5](../articles/01-domains-forests.md#figure-01-domains-forests-08) | 子ドメインの追加と、情報が広がる順序 | [PNG](../images/01-domains-forests-08.png) |
| [図1-6](../articles/01-domains-forests.md#figure-01-domains-forests-09) | 名前、信頼、レプリカ集合の3つのグラフ | [PNG](../images/01-domains-forests-09.png) |
| [図1-7](../articles/01-domains-forests.md#figure-01-domains-forests-29) | ログオン名の2つの形と、解決の経路 | [PNG](../images/01-domains-forests-29.png) |
| [図1-8](../articles/01-domains-forests.md#figure-01-domains-forests-10) | DN、RDN、正規名の構成 | [PNG](../images/01-domains-forests-10.png) |
| [図1-9](../articles/01-domains-forests.md#figure-01-domains-forests-11) | ACL の許可は名前ではなく SID に結びつく | [PNG](../images/01-domains-forests-11.png) |
| [図1-10](../articles/01-domains-forests.md#figure-01-domains-forests-12) | 名前の一意性が検査される範囲 | [PNG](../images/01-domains-forests-12.png) |
| [図1-11](../articles/01-domains-forests.md#figure-01-domains-forests-13) | リフェラルで検索を別の DC へ引き継ぐ流れ | [PNG](../images/01-domains-forests-13.png) |
| [図1-12](../articles/01-domains-forests.md#figure-01-domains-forests-14) | フォレスト全体を調べるときの検索先 | [PNG](../images/01-domains-forests-14.png) |
| [図1-13](../articles/01-domains-forests.md#figure-01-domains-forests-15) | 信頼の方向とアクセスの方向 | [PNG](../images/01-domains-forests-15.png) |
| [図1-14](../articles/01-domains-forests.md#figure-01-domains-forests-05) | 複数のドメインにまたがる信頼とリソースの認可 | [PNG](../images/01-domains-forests-05.png) |
| [図1-15](../articles/01-domains-forests.md#figure-01-domains-forests-02) | 発見・認証・認可の分離 | [PNG](../images/01-domains-forests-02.png) |
| [図1-16](../articles/01-domains-forests.md#figure-01-domains-forests-28) | 信頼の種類 | [PNG](../images/01-domains-forests-28.png) |
| [図1-17](../articles/01-domains-forests.md#figure-01-domains-forests-16) | 別のドメインのサービスに Kerberos で到達する流れ | [PNG](../images/01-domains-forests-16.png) |
| [図1-18](../articles/01-domains-forests.md#figure-01-domains-forests-17) | NTLM で認証の経路が伸びる順序 | [PNG](../images/01-domains-forests-17.png) |
| [図1-19](../articles/01-domains-forests.md#figure-01-domains-forests-18) | DC Locator が候補を絞る順序 | [PNG](../images/01-domains-forests-18.png) |
| [図1-20](../articles/01-domains-forests.md#figure-01-domains-forests-19) | DC を表す2つのオブジェクト | [PNG](../images/01-domains-forests-19.png) |
| [図1-21](../articles/01-domains-forests.md#figure-01-domains-forests-20) | ドメインログオンの段階と使う通信 | [PNG](../images/01-domains-forests-20.png) |
| [図1-22](../articles/01-domains-forests.md#figure-01-domains-forests-21) | ドメイン参加で端末と DC に残るもの | [PNG](../images/01-domains-forests-21.png) |
| [図1-23](../articles/01-domains-forests.md#figure-01-domains-forests-22) | マルチマスター複製で更新が届くまで | [PNG](../images/01-domains-forests-22.png) |
| [図1-24](../articles/01-domains-forests.md#figure-01-domains-forests-27) | フォレストを回復する順序 | [PNG](../images/01-domains-forests-27.png) |
| [図1-25](../articles/01-domains-forests.md#figure-01-domains-forests-23) | OU、ドメイン、フォレストが区切るもの | [PNG](../images/01-domains-forests-23.png) |
| [図1-26](../articles/01-domains-forests.md#figure-01-domains-forests-24) | OU、ドメイン、フォレストの選び方 | [PNG](../images/01-domains-forests-24.png) |
| [図1-27](../articles/01-domains-forests.md#figure-01-domains-forests-25) | RPC の接続の手順 | [PNG](../images/01-domains-forests-25.png) |
| [図1-28](../articles/01-domains-forests.md#figure-01-domains-forests-26) | OS、スキーマ、機能レベル、任意機能の4つの状態 | [PNG](../images/01-domains-forests-26.png) |

## 第2章　Active Directory スキーマの仕組み

[本文](../articles/02-schema.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図2-1](../articles/02-schema.md#figure-02-schema-05) | 定義と実体は別の NC にある | [PNG](../images/02-schema-05.png) |
| [図2-2](../articles/02-schema.md#figure-02-schema-01) | スキーマ定義と実体操作の分離 | [PNG](../images/02-schema-01.png) |
| [図2-3](../articles/02-schema.md#figure-02-schema-04) | rootDSE からスキーマの定義を見つける | [PNG](../images/02-schema-04.png) |
| [図2-4](../articles/02-schema.md#figure-02-schema-06) | 属性定義の識別子と使う場面 | [PNG](../images/02-schema-06.png) |
| [図2-5](../articles/02-schema.md#figure-02-schema-07) | forward リンクと back リンク | [PNG](../images/02-schema-07.png) |
| [図2-6](../articles/02-schema.md#figure-02-schema-08) | 検索・複製・保護の設定は別々 | [PNG](../images/02-schema-08.png) |
| [図2-7](../articles/02-schema.md#figure-02-schema-09) | searchFlags の各ビットと値 13 の内訳 | [PNG](../images/02-schema-09.png) |
| [図2-8](../articles/02-schema.md#figure-02-schema-10) | 値が見えない・書けない・残る理由 | [PNG](../images/02-schema-10.png) |
| [図2-9](../articles/02-schema.md#figure-02-schema-11) | 属性定義の項目が働く段階 | [PNG](../images/02-schema-11.png) |
| [図2-10](../articles/02-schema.md#figure-02-schema-12) | クラス定義が決める4つのこと | [PNG](../images/02-schema-12.png) |
| [図2-11](../articles/02-schema.md#figure-02-schema-13) | クラスの4つの種類 | [PNG](../images/02-schema-13.png) |
| [図2-12](../articles/02-schema.md#figure-02-schema-03) | クラスの継承とディレクトリ上の配置 | [PNG](../images/02-schema-03.png) |
| [図2-13](../articles/02-schema.md#figure-02-schema-14) | 補助クラスの2つの関連づけ | [PNG](../images/02-schema-14.png) |
| [図2-14](../articles/02-schema.md#figure-02-schema-15) | 実効的な必須・任意属性の求め方 | [PNG](../images/02-schema-15.png) |
| [図2-15](../articles/02-schema.md#figure-02-schema-16) | objectClass と objectCategory の違い | [PNG](../images/02-schema-16.png) |
| [図2-16](../articles/02-schema.md#figure-02-schema-17) | Add が受理される条件 | [PNG](../images/02-schema-17.png) |
| [図2-17](../articles/02-schema.md#figure-02-schema-18) | 同じ形の GUID が指すもの | [PNG](../images/02-schema-18.png) |
| [図2-18](../articles/02-schema.md#figure-02-schema-19) | 新しいオブジェクトの SD の決まり方 | [PNG](../images/02-schema-19.png) |
| [図2-19](../articles/02-schema.md#figure-02-schema-22) | データの整合を守る層 | [PNG](../images/02-schema-22.png) |
| [図2-20](../articles/02-schema.md#figure-02-schema-02) | スキーマ更新の配布とローカル反映 | [PNG](../images/02-schema-02.png) |
| [図2-21](../articles/02-schema.md#figure-02-schema-20) | 定義を追加する順序 | [PNG](../images/02-schema-20.png) |
| [図2-22](../articles/02-schema.md#figure-02-schema-21) | スキーマキャッシュが更新される契機 | [PNG](../images/02-schema-21.png) |
| [図2-23](../articles/02-schema.md#figure-02-schema-23) | 無効化（defunct）した定義の状態と操作 | [PNG](../images/02-schema-23.png) |
| [図2-24](../articles/02-schema.md#figure-02-schema-24) | objectVersion と Windows Server 2025 の更新 | [PNG](../images/02-schema-24.png) |

## 第3章　Active Directory データストアの仕組み

[本文](../articles/03-data-store.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図3-1](../articles/03-data-store.md#figure-03-data-store-07) | 整合が及ぶ範囲：DC の中と DC の間 | [PNG](../images/03-data-store-07.png) |
| [図3-2](../articles/03-data-store.md#figure-03-data-store-01) | DC の境界と DSA・データベース層・ESE の分担 | [PNG](../images/03-data-store-01.png) |
| [図3-3](../articles/03-data-store.md#figure-03-data-store-08) | DSA の6つの処理 | [PNG](../images/03-data-store-08.png) |
| [図3-4](../articles/03-data-store.md#figure-03-data-store-06) | データストアに届く3つの入口 | [PNG](../images/03-data-store-06.png) |
| [図3-5](../articles/03-data-store.md#figure-03-data-store-09) | 複製の RPC が接続するまで | [PNG](../images/03-data-store-09.png) |
| [図3-6](../articles/03-data-store.md#figure-03-data-store-10) | OU 間の移動で変わる値と変わらない値 | [PNG](../images/03-data-store-10.png) |
| [図3-7](../articles/03-data-store.md#figure-03-data-store-11) | DC の識別子と、値が変わる出来事 | [PNG](../images/03-data-store-11.png) |
| [図3-8](../articles/03-data-store.md#figure-03-data-store-12) | USN ロールバックと、それを防ぐ復元 | [PNG](../images/03-data-store-12.png) |
| [図3-9](../articles/03-data-store.md#figure-03-data-store-13) | rootDSE が公開する3種類の情報 | [PNG](../images/03-data-store-13.png) |
| [図3-10](../articles/03-data-store.md#figure-03-data-store-40) | rootDSE の読む属性と書く属性 | [PNG](../images/03-data-store-40.png) |
| [図3-11](../articles/03-data-store.md#figure-03-data-store-41) | LDAP の基本操作と DSA の確認 | [PNG](../images/03-data-store-41.png) |
| [図3-12](../articles/03-data-store.md#figure-03-data-store-05) | 1台の DC が持つディレクトリパーティション | [PNG](../images/03-data-store-05.png) |
| [図3-13](../articles/03-data-store.md#figure-03-data-store-14) | 親への参照で DN を組み立てる | [PNG](../images/03-data-store-14.png) |
| [図3-14](../articles/03-data-store.md#figure-03-data-store-15) | 構成 NC の直下にあるコンテナー | [PNG](../images/03-data-store-15.png) |
| [図3-15](../articles/03-data-store.md#figure-03-data-store-16) | ドメイン NC の直下にある領域 | [PNG](../images/03-data-store-16.png) |
| [図3-16](../articles/03-data-store.md#figure-03-data-store-17) | GPO の2つの保存先 | [PNG](../images/03-data-store-17.png) |
| [図3-17](../articles/03-data-store.md#figure-03-data-store-18) | 参照ドメインの既定の決まり方 | [PNG](../images/03-data-store-18.png) |
| [図3-18](../articles/03-data-store.md#figure-03-data-store-22) | 検索が結果になるまでの段階 | [PNG](../images/03-data-store-22.png) |
| [図3-19](../articles/03-data-store.md#figure-03-data-store-23) | 1回の書き込みが処理される順序 | [PNG](../images/03-data-store-23.png) |
| [図3-20](../articles/03-data-store.md#figure-03-data-store-24) | replace が別のクライアントの値を消す流れ | [PNG](../images/03-data-store-24.png) |
| [図3-21](../articles/03-data-store.md#figure-03-data-store-25) | スナップショットとバージョンストア | [PNG](../images/03-data-store-25.png) |
| [図3-22](../articles/03-data-store.md#figure-03-data-store-26) | 途中で失敗したアプリケーションの処理 | [PNG](../images/03-data-store-26.png) |
| [図3-23](../articles/03-data-store.md#figure-03-data-store-02) | コミット、フラッシュ、クラッシュ回復 | [PNG](../images/03-data-store-02.png) |
| [図3-24](../articles/03-data-store.md#figure-03-data-store-27) | チェックポイントが分けるログの列 | [PNG](../images/03-data-store-27.png) |
| [図3-25](../articles/03-data-store.md#figure-03-data-store-28) | コミット済みと未コミットの変更の回復 | [PNG](../images/03-data-store-28.png) |
| [図3-26](../articles/03-data-store.md#figure-03-data-store-29) | データベースのフォルダーにあるファイル | [PNG](../images/03-data-store-29.png) |
| [図3-27](../articles/03-data-store.md#figure-03-data-store-30) | Dirty Shutdown と物理的な破損の違い | [PNG](../images/03-data-store-30.png) |
| [図3-28](../articles/03-data-store.md#figure-03-data-store-04) | ディレクトリの階層とデータ表・リンク表・SD 表の対応（概念図） | [PNG](../images/03-data-store-04.png) |
| [図3-29](../articles/03-data-store.md#figure-03-data-store-19) | ページ・レコード・Long Value ツリー | [PNG](../images/03-data-store-19.png) |
| [図3-30](../articles/03-data-store.md#figure-03-data-store-20) | 多値属性を同時に更新したときの違い | [PNG](../images/03-data-store-20.png) |
| [図3-31](../articles/03-data-store.md#figure-03-data-store-21) | セキュリティ記述子の共用 | [PNG](../images/03-data-store-21.png) |
| [図3-32](../articles/03-data-store.md#figure-03-data-store-03) | 削除状態と空間回収 | [PNG](../images/03-data-store-03.png) |
| [図3-33](../articles/03-data-store.md#figure-03-data-store-31) | 残留オブジェクトが生まれる経過 | [PNG](../images/03-data-store-31.png) |
| [図3-34](../articles/03-data-store.md#figure-03-data-store-32) | 厳密な複製整合性が決める DC-A の動作 | [PNG](../images/03-data-store-32.png) |
| [図3-35](../articles/03-data-store.md#figure-03-data-store-33) | ファントムとインフラストラクチャマスター | [PNG](../images/03-data-store-33.png) |
| [図3-36](../articles/03-data-store.md#figure-03-data-store-34) | 回収した空間はファイルの中に残る | [PNG](../images/03-data-store-34.png) |
| [図3-37](../articles/03-data-store.md#figure-03-data-store-35) | クォータを判定する DC | [PNG](../images/03-data-store-35.png) |
| [図3-38](../articles/03-data-store.md#figure-03-data-store-36) | lastLogon と lastLogonTimestamp の違い | [PNG](../images/03-data-store-36.png) |
| [図3-39](../articles/03-data-store.md#figure-03-data-store-37) | ファイルのコピーと AD に対応したバックアップ | [PNG](../images/03-data-store-37.png) |
| [図3-40](../articles/03-data-store.md#figure-03-data-store-38) | 回復の用語：ESE の層と AD の層 | [PNG](../images/03-data-store-38.png) |
| [図3-41](../articles/03-data-store.md#figure-03-data-store-39) | DC が起動してサービスを広告するまで | [PNG](../images/03-data-store-39.png) |

## 第4章　Active Directory 32KB データベースページの仕組み

[本文](../articles/04-database-32k-pages.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図4-1](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-01) | DB 作成経路と32KB ページの不可逆な状態遷移 | [PNG](../images/04-database-32k-pages-01.png) |
| [図4-2](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-04) | ESE のページと LDAP の検索制御の違い | [PNG](../images/04-database-32k-pages-04.png) |
| [図4-3](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-05) | 32KB ページの条件になる5つの別々の事実 | [PNG](../images/04-database-32k-pages-05.png) |
| [図4-4](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-08) | 同じ2025の DC でも DB の形式が混ざる | [PNG](../images/04-database-32k-pages-08.png) |
| [図4-5](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-09) | 任意機能の対象はフォレストの全 DC | [PNG](../images/04-database-32k-pages-09.png) |
| [図4-6](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-03) | データベースのページ形式と複製する変更の違い | [PNG](../images/04-database-32k-pages-03.png) |
| [図4-7](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-10) | エンジンは同じでも DB の形式は違う | [PNG](../images/04-database-32k-pages-10.png) |
| [図4-8](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-11) | ESE の更新はログが先、DB ファイルは後 | [PNG](../images/04-database-32k-pages-11.png) |
| [図4-9](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-12) | 有効化の前後で復元に使えるメディア | [PNG](../images/04-database-32k-pages-12.png) |
| [図4-10](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-02) | 有効化前に証拠をそろえる6つの確認項目 | [PNG](../images/04-database-32k-pages-02.png) |
| [図4-11](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-13) | DB の形式の影響を受けるソフトと受けないソフト | [PNG](../images/04-database-32k-pages-13.png) |
| [図4-12](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-14) | 移行の5つの段階 | [PNG](../images/04-database-32k-pages-14.png) |
| [図4-13](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-06) | オブジェクトの値が置かれる3つの場所 | [PNG](../images/04-database-32k-pages-06.png) |
| [図4-14](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-07) | 32KB ページで広がるものと変わらないもの | [PNG](../images/04-database-32k-pages-07.png) |
| [図4-15](../articles/04-database-32k-pages.md#figure-04-database-32k-pages-15) | 本章の観測点と読み取れること | [PNG](../images/04-database-32k-pages-15.png) |

## 第5章　DNS による Active Directory サポートの仕組み

[本文](../articles/05-dns-ad.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図5-1](../articles/05-dns-ad.md#figure-05-dns-ad-03) | DNS が返すものと DC が決めるもの | [PNG](../images/05-dns-ad-03.png) |
| [図5-2](../articles/05-dns-ad.md#figure-05-dns-ad-01) | DC 登録と DNS 経由の候補発見 | [PNG](../images/05-dns-ad-01.png) |
| [図5-3](../articles/05-dns-ad.md#figure-05-dns-ad-04) | 優先と代替の DNS サーバーの使われ方 | [PNG](../images/05-dns-ad-04.png) |
| [図5-4](../articles/05-dns-ad.md#figure-05-dns-ad-06) | ゾーンの複製範囲の4つの選択 | [PNG](../images/05-dns-ad-06.png) |
| [図5-5](../articles/05-dns-ad.md#figure-05-dns-ad-07) | AD DS の複製とゾーン転送の違い | [PNG](../images/05-dns-ad-07.png) |
| [図5-6](../articles/05-dns-ad.md#figure-05-dns-ad-08) | DSA の GUID から DC のアドレスまで | [PNG](../images/05-dns-ad-08.png) |
| [図5-7](../articles/05-dns-ad.md#figure-05-dns-ad-09) | SRV レコードの読み方 | [PNG](../images/05-dns-ad-09.png) |
| [図5-8](../articles/05-dns-ad.md#figure-05-dns-ad-10) | DC が動的更新でレコードを登録する手順 | [PNG](../images/05-dns-ad-10.png) |
| [図5-9](../articles/05-dns-ad.md#figure-05-dns-ad-11) | 同じ名前を作り直すと更新が拒否される | [PNG](../images/05-dns-ad-11.png) |
| [図5-10](../articles/05-dns-ad.md#figure-05-dns-ad-12) | 登録を確かめる3つの場所 | [PNG](../images/05-dns-ad-12.png) |
| [図5-11](../articles/05-dns-ad.md#figure-05-dns-ad-13) | DC Locator の処理の順序 | [PNG](../images/05-dns-ad-13.png) |
| [図5-12](../articles/05-dns-ad.md#figure-05-dns-ad-14) | DNS の問い合わせから LDAP ping まで | [PNG](../images/05-dns-ad-14.png) |
| [図5-13](../articles/05-dns-ad.md#figure-05-dns-ad-15) | 古い答えが残る場所 | [PNG](../images/05-dns-ad-15.png) |
| [図5-14](../articles/05-dns-ad.md#figure-05-dns-ad-16) | サイトとサブネットのデータ | [PNG](../images/05-dns-ad-16.png) |
| [図5-15](../articles/05-dns-ad.md#figure-05-dns-ad-02) | サイト判定と再探索 | [PNG](../images/05-dns-ad-02.png) |
| [図5-16](../articles/05-dns-ad.md#figure-05-dns-ad-18) | 自分のサイトに DC がないときの探索 | [PNG](../images/05-dns-ad-18.png) |
| [図5-17](../articles/05-dns-ad.md#figure-05-dns-ad-19) | 自動サイトカバレッジの例 | [PNG](../images/05-dns-ad-19.png) |
| [図5-18](../articles/05-dns-ad.md#figure-05-dns-ad-20) | 一致するとは限らない3つの境界 | [PNG](../images/05-dns-ad-20.png) |
| [図5-19](../articles/05-dns-ad.md#figure-05-dns-ad-22) | 探索と利用で使うポート | [PNG](../images/05-dns-ad-22.png) |
| [図5-20](../articles/05-dns-ad.md#figure-05-dns-ad-05) | AD 統合ゾーンのデータの入れ物 | [PNG](../images/05-dns-ad-05.png) |
| [図5-21](../articles/05-dns-ad.md#figure-05-dns-ad-21) | 短い名前を DNS 名に対応付ける順序 | [PNG](../images/05-dns-ad-21.png) |
| [図5-22](../articles/05-dns-ad.md#figure-05-dns-ad-17) | サブネットを削除したときの変化 | [PNG](../images/05-dns-ad-17.png) |
| [図5-23](../articles/05-dns-ad.md#figure-05-dns-ad-23) | UDP 389だけを遮断したときの探索 | [PNG](../images/05-dns-ad-23.png) |
| [図5-24](../articles/05-dns-ad.md#figure-05-dns-ad-24) | 障害の切り分けの8つの段階 | [PNG](../images/05-dns-ad-24.png) |

## 第6章　DNS の仕組み

[本文](../articles/06-dns.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図6-1](../articles/06-dns.md#figure-06-dns-03) | 端末、再帰 DNS サーバー、権威 DNS サーバーの関係 | [PNG](../images/06-dns-03.png) |
| [図6-2](../articles/06-dns.md#figure-06-dns-11) | DNS の名前階層とゾーンの境界 | [PNG](../images/06-dns-11.png) |
| [図6-3](../articles/06-dns.md#figure-06-dns-04) | 親ゾーンの委任と子ゾーンの権威 | [PNG](../images/06-dns-04.png) |
| [図6-4](../articles/06-dns.md#figure-06-dns-14) | リソースレコードの構成と RRset | [PNG](../images/06-dns-14.png) |
| [図6-5](../articles/06-dns.md#figure-06-dns-15) | 名前と型の有無で決まる応答 | [PNG](../images/06-dns-15.png) |
| [図6-6](../articles/06-dns.md#figure-06-dns-16) | SOA の値と使い道 | [PNG](../images/06-dns-16.png) |
| [図6-7](../articles/06-dns.md#figure-06-dns-17) | CNAME の連鎖と段ごとの TTL | [PNG](../images/06-dns-17.png) |
| [図6-8](../articles/06-dns.md#figure-06-dns-05) | 逆引きの名前と PTR の答え | [PNG](../images/06-dns-05.png) |
| [図6-9](../articles/06-dns.md#figure-06-dns-18) | SRV の項目と接続までの二段の解決 | [PNG](../images/06-dns-18.png) |
| [図6-10](../articles/06-dns.md#figure-06-dns-06) | 端末内の名前解決と DNS への問い合わせ | [PNG](../images/06-dns-06.png) |
| [図6-11](../articles/06-dns.md#figure-06-dns-22) | 問い合わせる名前の作り方 | [PNG](../images/06-dns-22.png) |
| [図6-12](../articles/06-dns.md#figure-06-dns-12) | 問い合わせる名前と登録する名前 | [PNG](../images/06-dns-12.png) |
| [図6-13](../articles/06-dns.md#figure-06-dns-23) | 応答がないときの再試行の時点 | [PNG](../images/06-dns-23.png) |
| [図6-14](../articles/06-dns.md#figure-06-dns-13) | 複数のインターフェイスを持つ端末の DNS 設定 | [PNG](../images/06-dns-13.png) |
| [図6-15](../articles/06-dns.md#figure-06-dns-01) | 再帰問い合わせと反復問い合わせ | [PNG](../images/06-dns-01.png) |
| [図6-16](../articles/06-dns.md#figure-06-dns-24) | 再帰 DNS が名前を最後まで解決する手順 | [PNG](../images/06-dns-24.png) |
| [図6-17](../articles/06-dns.md#figure-06-dns-26) | 条件付き転送、スタブゾーン、セカンダリゾーンの違い | [PNG](../images/06-dns-26.png) |
| [図6-18](../articles/06-dns.md#figure-06-dns-07) | 転送先とルートヒントの違い | [PNG](../images/06-dns-07.png) |
| [図6-19](../articles/06-dns.md#figure-06-dns-27) | 解決の経路を選ぶ順序 | [PNG](../images/06-dns-27.png) |
| [図6-20](../articles/06-dns.md#figure-06-dns-29) | 再帰の有無による応答の違い | [PNG](../images/06-dns-29.png) |
| [図6-21](../articles/06-dns.md#figure-06-dns-41) | ゾーンの種類を決める3つの軸 | [PNG](../images/06-dns-41.png) |
| [図6-22](../articles/06-dns.md#figure-06-dns-30) | セカンダリがゾーンを取得して保つ流れ | [PNG](../images/06-dns-30.png) |
| [図6-23](../articles/06-dns.md#figure-06-dns-08) | DNS ゾーン転送と AD 統合ゾーンの複製 | [PNG](../images/06-dns-08.png) |
| [図6-24](../articles/06-dns.md#figure-06-dns-31) | AD 統合ゾーンの保存場所と複製の届く範囲 | [PNG](../images/06-dns-31.png) |
| [図6-25](../articles/06-dns.md#figure-06-dns-33) | 支店の RODC が受け持つ範囲 | [PNG](../images/06-dns-33.png) |
| [図6-26](../articles/06-dns.md#figure-06-dns-43) | UPDATE の結果と応答コード | [PNG](../images/06-dns-43.png) |
| [図6-27](../articles/06-dns.md#figure-06-dns-34) | 端末が更新先を見つける手順 | [PNG](../images/06-dns-34.png) |
| [図6-28](../articles/06-dns.md#figure-06-dns-02) | セキュア動的更新とディレクトリ保存 | [PNG](../images/06-dns-02.png) |
| [図6-29](../articles/06-dns.md#figure-06-dns-35) | DHCP サーバーの代行登録と名前の所有者 | [PNG](../images/06-dns-35.png) |
| [図6-30](../articles/06-dns.md#figure-06-dns-36) | タイムスタンプが古くなるまでの時間 | [PNG](../images/06-dns-36.png) |
| [図6-31](../articles/06-dns.md#figure-06-dns-46) | レコードが削除されるための条件 | [PNG](../images/06-dns-46.png) |
| [図6-32](../articles/06-dns.md#figure-06-dns-19) | DNS メッセージの構成 | [PNG](../images/06-dns-19.png) |
| [図6-33](../articles/06-dns.md#figure-06-dns-20) | 応答の種類と区画の中身 | [PNG](../images/06-dns-20.png) |
| [図6-34](../articles/06-dns.md#figure-06-dns-21) | UDP で収まらない応答の TCP 取り直しと EDNS | [PNG](../images/06-dns-21.png) |
| [図6-35](../articles/06-dns.md#figure-06-dns-47) | 接続先を選ぶ主体の違い | [PNG](../images/06-dns-47.png) |
| [図6-36](../articles/06-dns.md#figure-06-dns-37) | ポリシーのある DC だけが答えを分ける | [PNG](../images/06-dns-37.png) |
| [図6-37](../articles/06-dns.md#figure-06-dns-38) | DNSSEC の信頼の連鎖 | [PNG](../images/06-dns-38.png) |
| [図6-38](../articles/06-dns.md#figure-06-dns-44) | NSEC と NSEC3 の連鎖 | [PNG](../images/06-dns-44.png) |
| [図6-39](../articles/06-dns.md#figure-06-dns-45) | セキュア動的更新、DNSSEC、DNS ポリシーの役割 | [PNG](../images/06-dns-45.png) |
| [図6-40](../articles/06-dns.md#figure-06-dns-10) | 旧 DNS の WINS 参照 | [PNG](../images/06-dns-10.png) |
| [図6-41](../articles/06-dns.md#figure-06-dns-28) | 再帰全体の時間枠と転送先ごとの待ち時間 | [PNG](../images/06-dns-28.png) |
| [図6-42](../articles/06-dns.md#figure-06-dns-09) | AD 統合ゾーンでレコードが保存される場所 | [PNG](../images/06-dns-09.png) |
| [図6-43](../articles/06-dns.md#figure-06-dns-32) | dnsRecord 属性の保存形式 | [PNG](../images/06-dns-32.png) |
| [図6-44](../articles/06-dns.md#figure-06-dns-42) | UPDATE メッセージの区画と適用の規則 | [PNG](../images/06-dns-42.png) |
| [図6-45](../articles/06-dns.md#figure-06-dns-39) | 動的更新の6つの段階 | [PNG](../images/06-dns-39.png) |
| [図6-46](../articles/06-dns.md#figure-06-dns-40) | 1つの変更が4つの層に届く時刻 | [PNG](../images/06-dns-40.png) |

## 第7章　Windows Time サービスの仕組み

[本文](../articles/07-windows-time.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図7-1](../articles/07-windows-time.md#figure-07-windows-time-03) | 正確さと一貫性は別の指標 | [PNG](../images/07-windows-time-03.png) |
| [図7-2](../articles/07-windows-time.md#figure-07-windows-time-01) | ドメインの時刻の階層と外部の時刻源 | [PNG](../images/07-windows-time-01.png) |
| [図7-3](../articles/07-windows-time.md#figure-07-windows-time-04) | AD で時刻に頼る処理 | [PNG](../images/07-windows-time-04.png) |
| [図7-4](../articles/07-windows-time.md#figure-07-windows-time-05) | W32Time の構成要素と時刻サンプルの流れ | [PNG](../images/07-windows-time-05.png) |
| [図7-5](../articles/07-windows-time.md#figure-07-windows-time-06) | NTP の1回の交換で測る4つの時刻 | [PNG](../images/07-windows-time-06.png) |
| [図7-6](../articles/07-windows-time.md#figure-07-windows-time-08) | 応答が時計の補正に使われる条件 | [PNG](../images/07-windows-time-08.png) |
| [図7-7](../articles/07-windows-time.md#figure-07-windows-time-09) | DC が上流の時刻源を選ぶ手順と点数 | [PNG](../images/07-windows-time-09.png) |
| [図7-8](../articles/07-windows-time.md#figure-07-windows-time-10) | 時刻の上流は親の方向へ向かう | [PNG](../images/07-windows-time-10.png) |
| [図7-9](../articles/07-windows-time.md#figure-07-windows-time-11) | 署名が付く同期と付かない同期 | [PNG](../images/07-windows-time-11.png) |
| [図7-10](../articles/07-windows-time.md#figure-07-windows-time-12) | Type の値と同期先 | [PNG](../images/07-windows-time-12.png) |
| [図7-11](../articles/07-windows-time.md#figure-07-windows-time-13) | 高精度の条件がかかる経路 | [PNG](../images/07-windows-time-13.png) |
| [図7-12](../articles/07-windows-time.md#figure-07-windows-time-02) | 仮想マシンの2つの時刻入力 | [PNG](../images/07-windows-time-02.png) |
| [図7-13](../articles/07-windows-time.md#figure-07-windows-time-07) | 往路と復路の遅延が違うと偏差に誤差が出る | [PNG](../images/07-windows-time-07.png) |
| [図7-14](../articles/07-windows-time.md#figure-07-windows-time-14) | 時刻の問題を調べる順序 | [PNG](../images/07-windows-time-14.png) |

## 第8章　RPC の仕組み

[本文](../articles/08-rpc.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図8-1](../articles/08-rpc.md#figure-08-rpc-03) | RPC は複数のサービスが使う共通の土台 | [PNG](../images/08-rpc-03.png) |
| [図8-2](../articles/08-rpc.md#figure-08-rpc-01) | RPC の探索と本体通信 | [PNG](../images/08-rpc-01.png) |
| [図8-3](../articles/08-rpc.md#figure-08-rpc-02) | スタブとランタイムを通る RPC 呼び出し | [PNG](../images/08-rpc-02.png) |
| [図8-4](../articles/08-rpc.md#figure-08-rpc-04) | バインディングの文字列の読み方 | [PNG](../images/08-rpc-04.png) |
| [図8-5](../articles/08-rpc.md#figure-08-rpc-05) | 1つのインターフェイスと複数のエンドポイント | [PNG](../images/08-rpc-05.png) |
| [図8-6](../articles/08-rpc.md#figure-08-rpc-06) | RPC を運ぶトランスポートの種類 | [PNG](../images/08-rpc-06.png) |
| [図8-7](../articles/08-rpc.md#figure-08-rpc-07) | RPC の認証レベル | [PNG](../images/08-rpc-07.png) |
| [図8-8](../articles/08-rpc.md#figure-08-rpc-08) | RPC で動く処理と、RPC を使わない通信 | [PNG](../images/08-rpc-08.png) |
| [図8-9](../articles/08-rpc.md#figure-08-rpc-09) | ファイアウォールで許可するポートの選び方 | [PNG](../images/08-rpc-09.png) |
| [図8-10](../articles/08-rpc.md#figure-08-rpc-10) | RPC の呼び出しが止まる段階と症状 | [PNG](../images/08-rpc-10.png) |
| [図8-11](../articles/08-rpc.md#figure-08-rpc-11) | 動的ポートの遮断と権限の不足の違い | [PNG](../images/08-rpc-11.png) |

## 第9章　Active Directory のネットワークとファイアウォール設計の仕組み

[本文](../articles/09-network-firewall-architecture.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図9-1](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-01) | Active Directory 通信の全体像とプロトコル層 | [PNG](../images/09-network-firewall-architecture-01.png) |
| [図9-2](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-02) | 通信ペアごとの必須プロトコルと方向 | [PNG](../images/09-network-firewall-architecture-02.png) |
| [図9-3](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-03) | ファイアウォール遮断と経路変更が引き起こす主な障害 | [PNG](../images/09-network-firewall-architecture-03.png) |
| [図9-4](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-04) | 処理フェーズごとに使われるポートの順序 | [PNG](../images/09-network-firewall-architecture-04.png) |
| [図9-5](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-05) | RPC 動的ポート方式と静的ポート固定方式の比較 | [PNG](../images/09-network-firewall-architecture-05.png) |
| [図9-6](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-06) | 境界配置の 4 パターンと適用先 | [PNG](../images/09-network-firewall-architecture-06.png) |
| [図9-7](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-07) | 書き込み可能 DC を DMZ や NAT 内に置くと破綻する仕組み | [PNG](../images/09-network-firewall-architecture-07.png) |
| [図9-8](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-08) | DC 前面のロードバランサーが認証とディレクトリ通信を壊す仕組み | [PNG](../images/09-network-firewall-architecture-08.png) |
| [図9-9](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-09) | UDP と TCP の使い分け・Kerberos と MTU の制御 | [PNG](../images/09-network-firewall-architecture-09.png) |
| [図9-10](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-10) | ステートフル ファイアウォールのアイドル切断と KeepAlive の関係 | [PNG](../images/09-network-firewall-architecture-10.png) |
| [図9-11](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-11) | Windows Defender ファイアウォールと IPsec 接続セキュリティ規則の役割の違い | [PNG](../images/09-network-firewall-architecture-11.png) |
| [図9-12](../articles/09-network-firewall-architecture.md#figure-09-network-firewall-architecture-12) | 実機確認の構成と一時遮断による動作差の検証 | [PNG](../images/09-network-firewall-architecture-12.png) |

## 第10章　Active Directory 複製の全体像

[本文](../articles/10-replication-overview.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図10-1](../articles/10-replication-overview.md#figure-10-replication-overview-02) | 保存の成功と、ほかの DC から読めるまでの時間差 | [PNG](../images/10-replication-overview-02.png) |
| [図10-2](../articles/10-replication-overview.md#figure-10-replication-overview-01) | 複製の3つの役割と、別系統の SYSVOL 複製 | [PNG](../images/10-replication-overview-01.png) |
| [図10-3](../articles/10-replication-overview.md#figure-10-replication-overview-03) | NC ごとに決まる複製の範囲 | [PNG](../images/10-replication-overview-03.png) |
| [図10-4](../articles/10-replication-overview.md#figure-10-replication-overview-04) | KCC が作る受信接続 | [PNG](../images/10-replication-overview-04.png) |
| [図10-5](../articles/10-replication-overview.md#figure-10-replication-overview-05) | RODC への複製は一方向 | [PNG](../images/10-replication-overview-05.png) |
| [図10-6](../articles/10-replication-overview.md#figure-10-replication-overview-06) | 宛先が提供元から変更を取得する流れ | [PNG](../images/10-replication-overview-06.png) |
| [図10-7](../articles/10-replication-overview.md#figure-10-replication-overview-07) | 同じサイトと別のサイトで違う取得の時刻 | [PNG](../images/10-replication-overview-07.png) |
| [図10-8](../articles/10-replication-overview.md#figure-10-replication-overview-09) | 同じ属性への競合を決める順序 | [PNG](../images/10-replication-overview-09.png) |
| [図10-9](../articles/10-replication-overview.md#figure-10-replication-overview-10) | 属性全体の複製とリンク値複製の違い | [PNG](../images/10-replication-overview-10.png) |
| [図10-10](../articles/10-replication-overview.md#figure-10-replication-overview-11) | 削除の複製と、保持期間を超えた切断 | [PNG](../images/10-replication-overview-11.png) |
| [図10-11](../articles/10-replication-overview.md#figure-10-replication-overview-08) | high-watermark と UTD が覚えること | [PNG](../images/10-replication-overview-08.png) |
| [図10-12](../articles/10-replication-overview.md#figure-10-replication-overview-12) | 複製の問題を調べる順序 | [PNG](../images/10-replication-overview-12.png) |

## 第11章　Active Directory 複製モデルの仕組み

[本文](../articles/11-replication-model.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図11-1](../articles/11-replication-model.md#figure-11-replication-model-41) | 変更が DC から DC へ伝わる流れ | [PNG](../images/11-replication-model-41.png) |
| [図11-2](../articles/11-replication-model.md#figure-11-replication-model-38) | 複製モデルの全体像 | [PNG](../images/11-replication-model-38.png) |
| [図11-3](../articles/11-replication-model.md#figure-11-replication-model-11) | ディレクトリの複製と SYSVOL の複製の境界 | [PNG](../images/11-replication-model-11.png) |
| [図11-4](../articles/11-replication-model.md#figure-11-replication-model-07) | 書き込み直後の読み取りとアクセストークン | [PNG](../images/11-replication-model-07.png) |
| [図11-5](../articles/11-replication-model.md#figure-11-replication-model-24) | 1つの複製関係が現れる3か所 | [PNG](../images/11-replication-model-24.png) |
| [図11-6](../articles/11-replication-model.md#figure-11-replication-model-04) | 通知・変更の要求・取得後の適用 | [PNG](../images/11-replication-model-04.png) |
| [図11-7](../articles/11-replication-model.md#figure-11-replication-model-34) | 通知を送るまでの待ち時間 | [PNG](../images/11-replication-model-34.png) |
| [図11-8](../articles/11-replication-model.md#figure-11-replication-model-25) | パスワードの変更と PDC エミュレーター | [PNG](../images/11-replication-model-25.png) |
| [図11-9](../articles/11-replication-model.md#figure-11-replication-model-03) | 発生元更新と複製更新 | [PNG](../images/11-replication-model-03.png) |
| [図11-10](../articles/11-replication-model.md#figure-11-replication-model-06) | 2台の DC で追う発生元とローカル USN | [PNG](../images/11-replication-model-06.png) |
| [図11-11](../articles/11-replication-model.md#figure-11-replication-model-14) | 送る変更を絞り込む3段階 | [PNG](../images/11-replication-model-14.png) |
| [図11-12](../articles/11-replication-model.md#figure-11-replication-model-15) | 輪になった経路でも同じ変更を送り直さない | [PNG](../images/11-replication-model-15.png) |
| [図11-13](../articles/11-replication-model.md#figure-11-replication-model-39) | 同時の更新が1つの値に収束する仕組み | [PNG](../images/11-replication-model-39.png) |
| [図11-14](../articles/11-replication-model.md#figure-11-replication-model-16) | スタンプの項目と比較の順序 | [PNG](../images/11-replication-model-16.png) |
| [図11-15](../articles/11-replication-model.md#figure-11-replication-model-17) | 同じ属性への変更の勝敗：3つのケース | [PNG](../images/11-replication-model-17.png) |
| [図11-16](../articles/11-replication-model.md#figure-11-replication-model-02) | 属性とリンク値の競合単位 | [PNG](../images/11-replication-model-02.png) |
| [図11-17](../articles/11-replication-model.md#figure-11-replication-model-40) | 削除の伝わり方と履歴が途切れる2つの状態 | [PNG](../images/11-replication-model-40.png) |
| [図11-18](../articles/11-replication-model.md#figure-11-replication-model-21) | 削除されたオブジェクトが消えるまで | [PNG](../images/11-replication-model-21.png) |
| [図11-19](../articles/11-replication-model.md#figure-11-replication-model-22) | 切断された DC に残留オブジェクトができるまで | [PNG](../images/11-replication-model-22.png) |
| [図11-20](../articles/11-replication-model.md#figure-11-replication-model-23) | strict replication consistency の有無による違い | [PNG](../images/11-replication-model-23.png) |
| [図11-21](../articles/11-replication-model.md#figure-11-replication-model-31) | Non-Authoritative Restore で世代が変わり追い付く | [PNG](../images/11-replication-model-31.png) |
| [図11-22](../articles/11-replication-model.md#figure-11-replication-model-32) | 世代を変えた復元と世代を変えない巻き戻し | [PNG](../images/11-replication-model-32.png) |
| [図11-23](../articles/11-replication-model.md#figure-11-replication-model-35) | Authoritative Restore を行うかで変わる競合の結果 | [PNG](../images/11-replication-model-35.png) |
| [図11-24](../articles/11-replication-model.md#figure-11-replication-model-28) | 提供元に接続するまでの4つの段階 | [PNG](../images/11-replication-model-28.png) |
| [図11-25](../articles/11-replication-model.md#figure-11-replication-model-29) | RODC への一方向の複製 | [PNG](../images/11-replication-model-29.png) |
| [図11-26](../articles/11-replication-model.md#figure-11-replication-model-09) | 1回の複製で区別する4つの段階 | [PNG](../images/11-replication-model-09.png) |
| [図11-27](../articles/11-replication-model.md#figure-11-replication-model-08) | DC の内側で複製を担う部品 | [PNG](../images/11-replication-model-08.png) |
| [図11-28](../articles/11-replication-model.md#figure-11-replication-model-01) | 発生元の識別と2種類の進捗 | [PNG](../images/11-replication-model-01.png) |
| [図11-29](../articles/11-replication-model.md#figure-11-replication-model-18) | 同じ名前のオブジェクトが2つ作られたとき | [PNG](../images/11-replication-model-18.png) |
| [図11-30](../articles/11-replication-model.md#figure-11-replication-model-19) | リンク値の追加・削除・再追加の履歴 | [PNG](../images/11-replication-model-19.png) |
| [図11-31](../articles/11-replication-model.md#figure-11-replication-model-20) | 非リンク多値属性とメンバーの並行追加 | [PNG](../images/11-replication-model-20.png) |
| [図11-32](../articles/11-replication-model.md#figure-11-replication-model-05) | 複製は変更の応答を分けて取得できる | [PNG](../images/11-replication-model-05.png) |
| [図11-33](../articles/11-replication-model.md#figure-11-replication-model-27) | 受信した属性を採用するかの判断 | [PNG](../images/11-replication-model-27.png) |
| [図11-34](../articles/11-replication-model.md#figure-11-replication-model-30) | 同じオブジェクトの変更が別の応答で届くとき | [PNG](../images/11-replication-model-30.png) |
| [図11-35](../articles/11-replication-model.md#figure-11-replication-model-36) | ユーザーを復元したときの所属の戻り方 | [PNG](../images/11-replication-model-36.png) |
| [図11-36](../articles/11-replication-model.md#figure-11-replication-model-33) | 複製の問題を調べる順序 | [PNG](../images/11-replication-model-33.png) |

## 第12章　Active Directory 複製トポロジーの仕組み

[本文](../articles/12-replication-topology.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図12-1](../articles/12-replication-topology.md#figure-12-replication-topology-50) | サイト内とサイト間の受信接続ができるまで | [PNG](../images/12-replication-topology-50.png) |
| [図12-2](../articles/12-replication-topology.md#figure-12-replication-topology-51) | 複製が届かないときの確認箇所 | [PNG](../images/12-replication-topology-51.png) |
| [図12-3](../articles/12-replication-topology.md#figure-12-replication-topology-03) | サイトリンク、接続オブジェクト、複製の通信の関係 | [PNG](../images/12-replication-topology-03.png) |
| [図12-4](../articles/12-replication-topology.md#figure-12-replication-topology-20) | KCC と ISTG が作る複製トポロジーの全体像 | [PNG](../images/12-replication-topology-20.png) |
| [図12-5](../articles/12-replication-topology.md#figure-12-replication-topology-04) | KCC が読む情報と書き込む情報 | [PNG](../images/12-replication-topology-04.png) |
| [図12-6](../articles/12-replication-topology.md#figure-12-replication-topology-05) | サイト内の KCC とサイト間の ISTG | [PNG](../images/12-replication-topology-05.png) |
| [図12-7](../articles/12-replication-topology.md#figure-12-replication-topology-21) | サイト内とサイト間の複製の違い | [PNG](../images/12-replication-topology-21.png) |
| [図12-8](../articles/12-replication-topology.md#figure-12-replication-topology-06) | 複数ドメインの DC が同じサイトにある場合 | [PNG](../images/12-replication-topology-06.png) |
| [図12-9](../articles/12-replication-topology.md#figure-12-replication-topology-22) | クライアントの IP アドレスからサイトを決める流れ | [PNG](../images/12-replication-topology-22.png) |
| [図12-10](../articles/12-replication-topology.md#figure-12-replication-topology-43) | DC を指す2つの識別子 | [PNG](../images/12-replication-topology-43.png) |
| [図12-11](../articles/12-replication-topology.md#figure-12-replication-topology-07) | Sites 配下の階層と fromServer の参照先 | [PNG](../images/12-replication-topology-07.png) |
| [図12-12](../articles/12-replication-topology.md#figure-12-replication-topology-08) | 双方向の複製を支える2つの受信接続 | [PNG](../images/12-replication-topology-08.png) |
| [図12-13](../articles/12-replication-topology.md#figure-12-replication-topology-23) | 接続オブジェクトの3つの区分と KCC の扱い | [PNG](../images/12-replication-topology-23.png) |
| [図12-14](../articles/12-replication-topology.md#figure-12-replication-topology-24) | KCC が NC の保有関係を読む場所 | [PNG](../images/12-replication-topology-24.png) |
| [図12-15](../articles/12-replication-topology.md#figure-12-replication-topology-25) | 複製の種類ごとの供給の向き | [PNG](../images/12-replication-topology-25.png) |
| [図12-16](../articles/12-replication-topology.md#figure-12-replication-topology-26) | サイトリンクの設定項目 | [PNG](../images/12-replication-topology-26.png) |
| [図12-17](../articles/12-replication-topology.md#figure-12-replication-topology-27) | Bridge all site links の設定とサイト間のコスト | [PNG](../images/12-replication-topology-27.png) |
| [図12-18](../articles/12-replication-topology.md#figure-12-replication-topology-01) | サイトリンク推移性と NC 保有者 | [PNG](../images/12-replication-topology-01.png) |
| [図12-19](../articles/12-replication-topology.md#figure-12-replication-topology-09) | 中間サイトで保存して渡す場合と両端の直接複製 | [PNG](../images/12-replication-topology-09.png) |
| [図12-20](../articles/12-replication-topology.md#figure-12-replication-topology-10) | サイトを共有する2つのブリッジの境界 | [PNG](../images/12-replication-topology-10.png) |
| [図12-21](../articles/12-replication-topology.md#figure-12-replication-topology-44) | ハブ・スポークが働く4つの条件 | [PNG](../images/12-replication-topology-44.png) |
| [図12-22](../articles/12-replication-topology.md#figure-12-replication-topology-28) | スケジュールと複製間隔の違い | [PNG](../images/12-replication-topology-28.png) |
| [図12-23](../articles/12-replication-topology.md#figure-12-replication-topology-29) | UTC で保存したスケジュールの表示 | [PNG](../images/12-replication-topology-29.png) |
| [図12-24](../articles/12-replication-topology.md#figure-12-replication-topology-11) | 直接接続の共通窓と中間 DC を使う複製 | [PNG](../images/12-replication-topology-11.png) |
| [図12-25](../articles/12-replication-topology.md#figure-12-replication-topology-45) | 未設定のスケジュールと、すべて閉じたスケジュール | [PNG](../images/12-replication-topology-45.png) |
| [図12-26](../articles/12-replication-topology.md#figure-12-replication-topology-30) | 多段の経路で待ちが積み上がる様子 | [PNG](../images/12-replication-topology-30.png) |
| [図12-27](../articles/12-replication-topology.md#figure-12-replication-topology-31) | 複製に出てくる時間の値と、その違い | [PNG](../images/12-replication-topology-31.png) |
| [図12-28](../articles/12-replication-topology.md#figure-12-replication-topology-32) | KCC の1回の実行の6つの処理 | [PNG](../images/12-replication-topology-32.png) |
| [図12-29](../articles/12-replication-topology.md#figure-12-replication-topology-48) | KCC が接続を削除する条件 | [PNG](../images/12-replication-topology-48.png) |
| [図12-30](../articles/12-replication-topology.md#figure-12-replication-topology-12) | 1つの受信接続を NC ごとの複製パートナーに対応付ける | [PNG](../images/12-replication-topology-12.png) |
| [図12-31](../articles/12-replication-topology.md#figure-12-replication-topology-02) | 受信接続の方向と RODC | [PNG](../images/12-replication-topology-02.png) |
| [図12-32](../articles/12-replication-topology.md#figure-12-replication-topology-13) | 同じサイトに重なる複数の NC のリング | [PNG](../images/12-replication-topology-13.png) |
| [図12-33](../articles/12-replication-topology.md#figure-12-replication-topology-46) | 故障した DC をはさんだリング | [PNG](../images/12-replication-topology-46.png) |
| [図12-34](../articles/12-replication-topology.md#figure-12-replication-topology-35) | ブリッジヘッドの候補を絞る順序 | [PNG](../images/12-replication-topology-35.png) |
| [図12-35](../articles/12-replication-topology.md#figure-12-replication-topology-36) | 優先ブリッジヘッド（Preferred Bridgehead）の指定と候補 | [PNG](../images/12-replication-topology-36.png) |
| [図12-36](../articles/12-replication-topology.md#figure-12-replication-topology-37) | サイト間の木の一辺が2つの受信接続になる | [PNG](../images/12-replication-topology-37.png) |
| [図12-37](../articles/12-replication-topology.md#figure-12-replication-topology-16) | ハブに DC を追加した後の既存接続と新しい候補 | [PNG](../images/12-replication-topology-16.png) |
| [図12-38](../articles/12-replication-topology.md#figure-12-replication-topology-38) | RODC との通信：複製は一方向、要求は逆向き | [PNG](../images/12-replication-topology-38.png) |
| [図12-39](../articles/12-replication-topology.md#figure-12-replication-topology-39) | 新しい支店を加えたときの流れ | [PNG](../images/12-replication-topology-39.png) |
| [図12-40](../articles/12-replication-topology.md#figure-12-replication-topology-19) | 接続を開始する向きと変更が届く向き | [PNG](../images/12-replication-topology-19.png) |
| [図12-41](../articles/12-replication-topology.md#figure-12-replication-topology-49) | サイトリンクの options が接続の options になる | [PNG](../images/12-replication-topology-49.png) |
| [図12-42](../articles/12-replication-topology.md#figure-12-replication-topology-40) | 複製の相手に届くまでの4つの段階 | [PNG](../images/12-replication-topology-40.png) |
| [図12-43](../articles/12-replication-topology.md#figure-12-replication-topology-41) | 複製が届かない障害の3つの種類 | [PNG](../images/12-replication-topology-41.png) |
| [図12-44](../articles/12-replication-topology.md#figure-12-replication-topology-17) | 中間サイトの停止と代替接続の成立条件 | [PNG](../images/12-replication-topology-17.png) |
| [図12-45](../articles/12-replication-topology.md#figure-12-replication-topology-42) | 5つのサイトの設計例 | [PNG](../images/12-replication-topology-42.png) |
| [図12-46](../articles/12-replication-topology.md#figure-12-replication-topology-33) | ISTG の引継ぎの順序 | [PNG](../images/12-replication-topology-33.png) |
| [図12-47](../articles/12-replication-topology.md#figure-12-replication-topology-34) | ISTG がサイト間の接続を計算する流れ | [PNG](../images/12-replication-topology-34.png) |
| [図12-48](../articles/12-replication-topology.md#figure-12-replication-topology-47) | 2つのリンクを1つの内部辺に集約する | [PNG](../images/12-replication-topology-47.png) |
| [図12-49](../articles/12-replication-topology.md#figure-12-replication-topology-15) | サイトリンクの候補と NC をつなぐ全域木 | [PNG](../images/12-replication-topology-15.png) |
| [図12-50](../articles/12-replication-topology.md#figure-12-replication-topology-18) | 旧 OS におけるハブのブリッジヘッド選択 | [PNG](../images/12-replication-topology-18.png) |
| [図12-51](../articles/12-replication-topology.md#figure-12-replication-topology-14) | リングに短絡接続を加える理由 | [PNG](../images/12-replication-topology-14.png) |

## 第13章　旧 FRS と現行 SYSVOL DFSR 複製の仕組み

[本文](../articles/13-sysvol-dfsr.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図13-1](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-11) | SYSVOL のフォルダー構成と共有名 | [PNG](../images/13-sysvol-dfsr-11.png) |
| [図13-2](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-12) | 1つの GPO が2つの経路で届く | [PNG](../images/13-sysvol-dfsr-12.png) |
| [図13-3](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-13) | DFSR・AD DS の複製・DFSN の違い | [PNG](../images/13-sysvol-dfsr-13.png) |
| [図13-4](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-14) | DFSR の複製グループを構成する要素 | [PNG](../images/13-sysvol-dfsr-14.png) |
| [図13-5](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-01) | AD DS 複製と DFSR の責任分担 | [PNG](../images/13-sysvol-dfsr-01.png) |
| [図13-6](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-15) | AD DS の中にある DFSR の構成 | [PNG](../images/13-sysvol-dfsr-15.png) |
| [図13-7](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-16) | SYSVOL の接続の置き場所 | [PNG](../images/13-sysvol-dfsr-16.png) |
| [図13-8](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-41) | 一般の複製グループと SYSVOL の違い | [PNG](../images/13-sysvol-dfsr-41.png) |
| [図13-9](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-17) | DFSR がボリューム上に持つデータ | [PNG](../images/13-sysvol-dfsr-17.png) |
| [図13-10](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-08) | SYSVOL 共有と複製のルート | [PNG](../images/13-sysvol-dfsr-08.png) |
| [図13-11](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-19) | USN ジャーナルが押し出される様子 | [PNG](../images/13-sysvol-dfsr-19.png) |
| [図13-12](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-02) | 変更検出から受信確定まで | [PNG](../images/13-sysvol-dfsr-02.png) |
| [図13-13](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-20) | RDC は違うブロックだけを送る | [PNG](../images/13-sysvol-dfsr-20.png) |
| [図13-14](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-21) | 競合・削除・長い切断の扱い | [PNG](../images/13-sysvol-dfsr-21.png) |
| [図13-15](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-40) | 変更が複製される条件 | [PNG](../images/13-sysvol-dfsr-40.png) |
| [図13-16](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-35) | DFSR が複製するものと複製しないもの | [PNG](../images/13-sysvol-dfsr-35.png) |
| [図13-17](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-47) | DFSR の複製とバックアップの違い | [PNG](../images/13-sysvol-dfsr-47.png) |
| [図13-18](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-27) | 新しい DC で SYSVOL が使えるまで | [PNG](../images/13-sysvol-dfsr-27.png) |
| [図13-19](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-28) | 権限のない同期と権限のある同期の違い | [PNG](../images/13-sysvol-dfsr-28.png) |
| [図13-20](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-46) | 回復の種類と影響の範囲 | [PNG](../images/13-sysvol-dfsr-46.png) |
| [図13-21](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-29) | FRS と DFSR が使える範囲 | [PNG](../images/13-sysvol-dfsr-29.png) |
| [図13-22](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-03) | SYSVOL 移行の安定状態 | [PNG](../images/13-sysvol-dfsr-03.png) |
| [図13-23](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-30) | 移行の目標と各 DC の到達状態 | [PNG](../images/13-sysvol-dfsr-30.png) |
| [図13-24](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-50) | 移行の段階ごとに確かめること | [PNG](../images/13-sysvol-dfsr-50.png) |
| [図13-25](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-49) | 権限の不足で移行が止まる流れ | [PNG](../images/13-sysvol-dfsr-49.png) |
| [図13-26](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-22) | DFSR のメンバー間の通信 | [PNG](../images/13-sysvol-dfsr-22.png) |
| [図13-27](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-42) | MS-FRS2の抽象データモデル | [PNG](../images/13-sysvol-dfsr-42.png) |
| [図13-28](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-23) | 接続とセッションを確立する手順 | [PNG](../images/13-sysvol-dfsr-23.png) |
| [図13-29](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-43) | FRS_UPDATE が持つ項目 | [PNG](../images/13-sysvol-dfsr-43.png) |
| [図13-30](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-24) | version chain vector と知識の交換 | [PNG](../images/13-sysvol-dfsr-24.png) |
| [図13-31](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-25) | RequestUpdates の credit とページング | [PNG](../images/13-sysvol-dfsr-25.png) |
| [図13-32](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-26) | RDC による転送の呼び出しの順 | [PNG](../images/13-sysvol-dfsr-26.png) |
| [図13-33](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-44) | 同時の更新と削除が収束する例 | [PNG](../images/13-sysvol-dfsr-44.png) |
| [図13-34](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-45) | 競合と名前の競合の違い | [PNG](../images/13-sysvol-dfsr-45.png) |
| [図13-35](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-33) | 旧 FRS の DB にある表と待ち行列 | [PNG](../images/13-sysvol-dfsr-33.png) |
| [図13-36](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-04) | 旧 FRS のサービスと保存先 | [PNG](../images/13-sysvol-dfsr-04.png) |
| [図13-37](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-05) | 旧 FRS で接続オブジェクトを置く2つの場所 | [PNG](../images/13-sysvol-dfsr-05.png) |
| [図13-38](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-06) | 旧 FRS の差分確認と参加時の履歴比較 | [PNG](../images/13-sysvol-dfsr-06.png) |
| [図13-39](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-10) | 旧 FRS のバージョンベクトルを発生元ごとに比べる | [PNG](../images/13-sysvol-dfsr-10.png) |
| [図13-40](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-07) | 旧 FRS で変更の伝達とファイル転送を分ける | [PNG](../images/13-sysvol-dfsr-07.png) |
| [図13-41](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-39) | 旧 FRS の staging が小さすぎるときの繰り返し | [PNG](../images/13-sysvol-dfsr-39.png) |
| [図13-42](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-09) | 旧 FRS で複製するファイルと作業領域 | [PNG](../images/13-sysvol-dfsr-09.png) |
| [図13-43](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-18) | ファイルを識別子で追う | [PNG](../images/13-sysvol-dfsr-18.png) |
| [図13-44](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-31) | backlog の3つの結果の読み方 | [PNG](../images/13-sysvol-dfsr-31.png) |
| [図13-45](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-32) | GPO のバージョンが DC ごとにずれる | [PNG](../images/13-sysvol-dfsr-32.png) |
| [図13-46](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-37) | 読むだけの操作と状態を変える操作 | [PNG](../images/13-sysvol-dfsr-37.png) |
| [図13-47](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-34) | 複製が止まったときの5つの切り分け | [PNG](../images/13-sysvol-dfsr-34.png) |
| [図13-48](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-48) | 共有が公開されないときに調べる順序 | [PNG](../images/13-sysvol-dfsr-48.png) |
| [図13-49](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-36) | 同じ GPO で結果が違うときの切り分け | [PNG](../images/13-sysvol-dfsr-36.png) |
| [図13-50](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-51) | ハードクォータで複製が拒否され続ける例 | [PNG](../images/13-sysvol-dfsr-51.png) |
| [図13-51](../articles/13-sysvol-dfsr.md#figure-13-sysvol-dfsr-38) | 被害の範囲に合わせて戻し方を選ぶ | [PNG](../images/13-sysvol-dfsr-38.png) |

## 第14章　操作マスターの仕組み

[本文](../articles/14-operations-masters.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図14-1](../articles/14-operations-masters.md#figure-14-operations-masters-03) | 後から解ける競合と解けない競合 | [PNG](../images/14-operations-masters-03.png) |
| [図14-2](../articles/14-operations-masters.md#figure-14-operations-masters-01) | 操作マスターの範囲と所有者の保存場所 | [PNG](../images/14-operations-masters-01.png) |
| [図14-3](../articles/14-operations-masters.md#figure-14-operations-masters-04) | 所有者の値が指す NTDS Settings | [PNG](../images/14-operations-masters-04.png) |
| [図14-4](../articles/14-operations-masters.md#figure-14-operations-masters-05) | PDC エミュレーターの所有者を伝える2つの経路 | [PNG](../images/14-operations-masters-05.png) |
| [図14-5](../articles/14-operations-masters.md#figure-14-operations-masters-06) | ドメインの追加と crossRef の登録 | [PNG](../images/14-operations-masters-06.png) |
| [図14-6](../articles/14-operations-masters.md#figure-14-operations-masters-07) | RID の範囲が DC に渡る流れ | [PNG](../images/14-operations-masters-07.png) |
| [図14-7](../articles/14-operations-masters.md#figure-14-operations-masters-08) | RID の範囲を表す 8バイトの値 | [PNG](../images/14-operations-masters-08.png) |
| [図14-8](../articles/14-operations-masters.md#figure-14-operations-masters-10) | PDC エミュレーターに集まる処理 | [PNG](../images/14-operations-masters-10.png) |
| [図14-9](../articles/14-operations-masters.md#figure-14-operations-masters-11) | パスワード変更の直後のサインイン | [PNG](../images/14-operations-masters-11.png) |
| [図14-10](../articles/14-operations-masters.md#figure-14-operations-masters-12) | ファントムが更新される流れ | [PNG](../images/14-operations-masters-12.png) |
| [図14-11](../articles/14-operations-masters.md#figure-14-operations-masters-13) | インフラストラクチャマスターの仕事の有無 | [PNG](../images/14-operations-masters-13.png) |
| [図14-12](../articles/14-operations-masters.md#figure-14-operations-masters-14) | 複製が届いても役割の DC に届かない例 | [PNG](../images/14-operations-masters-14.png) |
| [図14-13](../articles/14-operations-masters.md#figure-14-operations-masters-02) | 協調転送と強制転送の違い | [PNG](../images/14-operations-masters-02.png) |
| [図14-14](../articles/14-operations-masters.md#figure-14-operations-masters-15) | 役割を再開する前の初期同期 | [PNG](../images/14-operations-masters-15.png) |
| [図14-15](../articles/14-operations-masters.md#figure-14-operations-masters-19) | 2つの島に所有者が2台できたとき | [PNG](../images/14-operations-masters-19.png) |
| [図14-16](../articles/14-operations-masters.md#figure-14-operations-masters-16) | 強制転送で RID の開始位置が進む | [PNG](../images/14-operations-masters-16.png) |
| [図14-17](../articles/14-operations-masters.md#figure-14-operations-masters-17) | 旧所有者を戻す2つの方法 | [PNG](../images/14-operations-masters-17.png) |
| [図14-18](../articles/14-operations-masters.md#figure-14-operations-masters-09) | RID の上限の保護が働く段階 | [PNG](../images/14-operations-masters-09.png) |
| [図14-19](../articles/14-operations-masters.md#figure-14-operations-masters-20) | アカウントを作れない原因と強制転送 | [PNG](../images/14-operations-masters-20.png) |
| [図14-20](../articles/14-operations-masters.md#figure-14-operations-masters-21) | 役割が健全といえる4つの条件 | [PNG](../images/14-operations-masters-21.png) |
| [図14-21](../articles/14-operations-masters.md#figure-14-operations-masters-18) | RID マスター停止の影響を受ける DC | [PNG](../images/14-operations-masters-18.png) |

## 第15章　グローバルカタログの仕組み

[本文](../articles/15-global-catalog.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図15-1](../articles/15-global-catalog.md#figure-15-global-catalog-06) | GC が処理する内容と処理しない内容 | [PNG](../images/15-global-catalog-06.png) |
| [図15-2](../articles/15-global-catalog.md#figure-15-global-catalog-07) | GC が使われる3つの場面 | [PNG](../images/15-global-catalog-07.png) |
| [図15-3](../articles/15-global-catalog.md#figure-15-global-catalog-01) | GC の完全レプリカと部分レプリカ | [PNG](../images/15-global-catalog-01.png) |
| [図15-4](../articles/15-global-catalog.md#figure-15-global-catalog-08) | 完全レプリカと部分レプリカで読める属性の差 | [PNG](../images/15-global-catalog-08.png) |
| [図15-5](../articles/15-global-catalog.md#figure-15-global-catalog-05) | 同じフォレストでもデータを供給できる向きは NC で違う | [PNG](../images/15-global-catalog-05.png) |
| [図15-6](../articles/15-global-catalog.md#figure-15-global-catalog-09) | 属性の定義が別々に決める5つの設定 | [PNG](../images/15-global-catalog-09.png) |
| [図15-7](../articles/15-global-catalog.md#figure-15-global-catalog-10) | ポートで変わる検索の対象 | [PNG](../images/15-global-catalog-10.png) |
| [図15-8](../articles/15-global-catalog.md#figure-15-global-catalog-11) | PAS にない属性を条件にすると0件になる | [PNG](../images/15-global-catalog-11.png) |
| [図15-9](../articles/15-global-catalog.md#figure-15-global-catalog-12) | GC で探して保存ドメインの DC で読む二段階の検索 | [PNG](../images/15-global-catalog-12.png) |
| [図15-10](../articles/15-global-catalog.md#figure-15-global-catalog-14) | ユニバーサルグループの member だけが GC に複製される | [PNG](../images/15-global-catalog-14.png) |
| [図15-11](../articles/15-global-catalog.md#figure-15-global-catalog-15) | 入れ子のグループと SID が加わる場所 | [PNG](../images/15-global-catalog-15.png) |
| [図15-12](../articles/15-global-catalog.md#figure-15-global-catalog-02) | ログオンで GC を利用する2つの目的 | [PNG](../images/15-global-catalog-02.png) |
| [図15-13](../articles/15-global-catalog.md#figure-15-global-catalog-16) | UPN のログオンで GC に問い合わせる場合 | [PNG](../images/15-global-catalog-16.png) |
| [図15-14](../articles/15-global-catalog.md#figure-15-global-catalog-17) | GC に届かないときログオンできるか | [PNG](../images/15-global-catalog-17.png) |
| [図15-15](../articles/15-global-catalog.md#figure-15-global-catalog-04) | ユニバーサルグループ所属の初回キャッシュ | [PNG](../images/15-global-catalog-04.png) |
| [図15-16](../articles/15-global-catalog.md#figure-15-global-catalog-18) | 2回目以降のログオンでキャッシュを使うか | [PNG](../images/15-global-catalog-18.png) |
| [図15-17](../articles/15-global-catalog.md#figure-15-global-catalog-19) | グループから外した権限が止まるまでの5つの段階 | [PNG](../images/15-global-catalog-19.png) |
| [図15-18](../articles/15-global-catalog.md#figure-15-global-catalog-20) | GC の指定から使われるまでの6つの段階 | [PNG](../images/15-global-catalog-20.png) |
| [図15-19](../articles/15-global-catalog.md#figure-15-global-catalog-21) | クライアントが DC ロケーターで GC を見つける手順 | [PNG](../images/15-global-catalog-21.png) |
| [図15-20](../articles/15-global-catalog.md#figure-15-global-catalog-22) | WAN が切れたときに成功する処理と失敗する処理 | [PNG](../images/15-global-catalog-22.png) |
| [図15-21](../articles/15-global-catalog.md#figure-15-global-catalog-13) | 3268に届いた検索が通る層 | [PNG](../images/15-global-catalog-13.png) |
| [図15-22](../articles/15-global-catalog.md#figure-15-global-catalog-23) | 復元の時点がずれると GC の部分レプリカに差が出る | [PNG](../images/15-global-catalog-23.png) |
| [図15-23](../articles/15-global-catalog.md#figure-15-global-catalog-03) | UGMC のキャッシュとサイト アフィニティ | [PNG](../images/15-global-catalog-03.png) |

## 第16章　読み取り専用ドメインコントローラーの仕組み

[本文](../articles/16-read-only-domain-controllers.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図16-1](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-01) | 読み取り専用ドメインコントローラーの全体像と 6つの保護機構 | [PNG](../images/16-read-only-domain-controllers-01.png) |
| [図16-2](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-02) | 書き込み可能 DC・RODC・グローバルカタログの保持データと役割の対比 | [PNG](../images/16-read-only-domain-controllers-02.png) |
| [図16-3](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-03) | 単方向複製のトポロジー（AD DS データベースと DFSR SYSVOL） | [PNG](../images/16-read-only-domain-controllers-03.png) |
| [図16-4](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-04) | フィルター対象属性セット（FAS）による機密属性の複製除外 | [PNG](../images/16-read-only-domain-controllers-04.png) |
| [図16-5](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-05) | パスワード複製ポリシー（PRP）の評価順序と拒否優先の原則 | [PNG](../images/16-read-only-domain-controllers-05.png) |
| [図16-6](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-06) | RODC での認証分岐（キャッシュ済みローカル完結と未キャッシュ転送） | [PNG](../images/16-read-only-domain-controllers-06.png) |
| [図16-7](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-07) | RODC への LDAP 書き込み要求におけるリフェラル返却と再接続 | [PNG](../images/16-read-only-domain-controllers-07.png) |
| [図16-8](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-08) | 読み取り専用プライマリ DNS ゾーンにおける動的更新の宛先と同期 | [PNG](../images/16-read-only-domain-controllers-08.png) |
| [図16-9](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-09) | RODC の物理盗難・侵害時における影響範囲の対比 | [PNG](../images/16-read-only-domain-controllers-09.png) |
| [図16-10](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-10) | 専用 krbtgt_<番号> と 32ビット kvno 上位・下位による KDC ルーティング | [PNG](../images/16-read-only-domain-controllers-10.png) |
| [図16-11](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-11) | 通常の複製（拡張操作なし）と単一秘密取得（EXOP_REPL_SECRETS）の分離 | [PNG](../images/16-read-only-domain-controllers-11.png) |
| [図16-12](../articles/16-read-only-domain-controllers.md#figure-16-read-only-domain-controllers-12) | 実機確認環境のサイト配置とドメインコントローラーの役割構成 | [PNG](../images/16-read-only-domain-controllers-12.png) |

## 第17章　Active Directory 検索の仕組み

[本文](../articles/17-directory-search.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図17-1](../articles/17-directory-search.md#figure-17-directory-search-07) | 検索の段階と、止まったときの現れ方 | [PNG](../images/17-directory-search-07.png) |
| [図17-2](../articles/17-directory-search.md#figure-17-directory-search-03) | 通常の LDAP 検索と GC への検索の接続先と範囲 | [PNG](../images/17-directory-search-03.png) |
| [図17-3](../articles/17-directory-search.md#figure-17-directory-search-08) | アプリケーションから DC までの経路 | [PNG](../images/17-directory-search-08.png) |
| [図17-4](../articles/17-directory-search.md#figure-17-directory-search-09) | TCP、BER、TLS、SASL の役割 | [PNG](../images/17-directory-search-09.png) |
| [図17-5](../articles/17-directory-search.md#figure-17-directory-search-47) | クラスの継承と objectClass、objectCategory の値 | [PNG](../images/17-directory-search-47.png) |
| [図17-6](../articles/17-directory-search.md#figure-17-directory-search-11) | 属性が結果に出ない4つの理由 | [PNG](../images/17-directory-search-11.png) |
| [図17-7](../articles/17-directory-search.md#figure-17-directory-search-06) | DN をオブジェクトから親へ読む | [PNG](../images/17-directory-search-06.png) |
| [図17-8](../articles/17-directory-search.md#figure-17-directory-search-12) | OU の移動で変わるものと変わらないもの | [PNG](../images/17-directory-search-12.png) |
| [図17-9](../articles/17-directory-search.md#figure-17-directory-search-13) | rootDSE が答える内容 | [PNG](../images/17-directory-search-13.png) |
| [図17-10](../articles/17-directory-search.md#figure-17-directory-search-05) | LDAP 検索のベース DN と3つのスコープ | [PNG](../images/17-directory-search-05.png) |
| [図17-11](../articles/17-directory-search.md#figure-17-directory-search-14) | 範囲、行、列を決める3つの指定 | [PNG](../images/17-directory-search-14.png) |
| [図17-12](../articles/17-directory-search.md#figure-17-directory-search-15) | 検索の応答の3種類のメッセージ | [PNG](../images/17-directory-search-15.png) |
| [図17-13](../articles/17-directory-search.md#figure-17-directory-search-16) | 処理できない制御の扱い | [PNG](../images/17-directory-search-16.png) |
| [図17-14](../articles/17-directory-search.md#figure-17-directory-search-46) | フィルターは演算子と条件の木になる | [PNG](../images/17-directory-search-46.png) |
| [図17-15](../articles/17-directory-search.md#figure-17-directory-search-17) | 属性のないオブジェクトは NOT の条件に一致する | [PNG](../images/17-directory-search-17.png) |
| [図17-16](../articles/17-directory-search.md#figure-17-directory-search-18) | (objectCategory=contact)の置き換え | [PNG](../images/17-directory-search-18.png) |
| [図17-17](../articles/17-directory-search.md#figure-17-directory-search-19) | ANR が条件を書き換える仕組み | [PNG](../images/17-directory-search-19.png) |
| [図17-18](../articles/17-directory-search.md#figure-17-directory-search-01) | LDAP 検索の段階 | [PNG](../images/17-directory-search-01.png) |
| [図17-19](../articles/17-directory-search.md#figure-17-directory-search-45) | 接続を使い回すときのバインドの状態 | [PNG](../images/17-directory-search-45.png) |
| [図17-20](../articles/17-directory-search.md#figure-17-directory-search-20) | 通常のバインドと高速バインド（Fast Bind）の違い | [PNG](../images/17-directory-search-20.png) |
| [図17-21](../articles/17-directory-search.md#figure-17-directory-search-21) | LDAP に関わるポートと用途 | [PNG](../images/17-directory-search-21.png) |
| [図17-22](../articles/17-directory-search.md#figure-17-directory-search-23) | リフェラルが返る2つの形 | [PNG](../images/17-directory-search-23.png) |
| [図17-23](../articles/17-directory-search.md#figure-17-directory-search-24) | ベース DN に応じて DC が返す応答 | [PNG](../images/17-directory-search-24.png) |
| [図17-24](../articles/17-directory-search.md#figure-17-directory-search-25) | 参照を追跡する手順 | [PNG](../images/17-directory-search-25.png) |
| [図17-25](../articles/17-directory-search.md#figure-17-directory-search-26) | GC の部分レプリカ | [PNG](../images/17-directory-search-26.png) |
| [図17-26](../articles/17-directory-search.md#figure-17-directory-search-02) | GC とドメイン完全レプリカ | [PNG](../images/17-directory-search-02.png) |
| [図17-27](../articles/17-directory-search.md#figure-17-directory-search-27) | 空のベース DN の意味は組み合わせで変わる | [PNG](../images/17-directory-search-27.png) |
| [図17-28](../articles/17-directory-search.md#figure-17-directory-search-40) | forward リンクと back リンクの関係 | [PNG](../images/17-directory-search-40.png) |
| [図17-29](../articles/17-directory-search.md#figure-17-directory-search-28) | 接続先で変わる memberOf | [PNG](../images/17-directory-search-28.png) |
| [図17-30](../articles/17-directory-search.md#figure-17-directory-search-31) | 候補が結果になるまでの ACL の判定 | [PNG](../images/17-directory-search-31.png) |
| [図17-31](../articles/17-directory-search.md#figure-17-directory-search-41) | 利用者とサービスアカウントで変わる見える範囲 | [PNG](../images/17-directory-search-41.png) |
| [図17-32](../articles/17-directory-search.md#figure-17-directory-search-33) | ページングのやり取り | [PNG](../images/17-directory-search-33.png) |
| [図17-33](../articles/17-directory-search.md#figure-17-directory-search-04) | ページングと範囲取得（range retrieval）が分けるもの | [PNG](../images/17-directory-search-04.png) |
| [図17-34](../articles/17-directory-search.md#figure-17-directory-search-34) | range 付きの応答の読み方 | [PNG](../images/17-directory-search-34.png) |
| [図17-35](../articles/17-directory-search.md#figure-17-directory-search-43) | メンバーを取得するときの往復の回数 | [PNG](../images/17-directory-search-43.png) |
| [図17-36](../articles/17-directory-search.md#figure-17-directory-search-44) | 差分同期で使う値と cookie の違い | [PNG](../images/17-directory-search-44.png) |
| [図17-37](../articles/17-directory-search.md#figure-17-directory-search-38) | 「見つからない」に含まれる7つの状態 | [PNG](../images/17-directory-search-38.png) |
| [図17-38](../articles/17-directory-search.md#figure-17-directory-search-29) | 候補の選択で変わるアクセスしたエントリ数 | [PNG](../images/17-directory-search-29.png) |
| [図17-39](../articles/17-directory-search.md#figure-17-directory-search-10) | DC の内側で検索が通る層 | [PNG](../images/17-directory-search-10.png) |
| [図17-40](../articles/17-directory-search.md#figure-17-directory-search-30) | searchFlags のビット | [PNG](../images/17-directory-search-30.png) |
| [図17-41](../articles/17-directory-search.md#figure-17-directory-search-32) | DC が使うクエリポリシーの決まり方 | [PNG](../images/17-directory-search-32.png) |
| [図17-42](../articles/17-directory-search.md#figure-17-directory-search-42) | 検索が時間切れになる4つのタイマー | [PNG](../images/17-directory-search-42.png) |
| [図17-43](../articles/17-directory-search.md#figure-17-directory-search-35) | VLV が取り出す窓 | [PNG](../images/17-directory-search-35.png) |
| [図17-44](../articles/17-directory-search.md#figure-17-directory-search-36) | ASQ の検索範囲 | [PNG](../images/17-directory-search-36.png) |
| [図17-45](../articles/17-directory-search.md#figure-17-directory-search-37) | 削除の状態と、検索で見える範囲 | [PNG](../images/17-directory-search-37.png) |
| [図17-46](../articles/17-directory-search.md#figure-17-directory-search-22) | 署名・暗号化・TLS・チャネルバインディング | [PNG](../images/17-directory-search-22.png) |

## 第18章　LDAP 署名・暗号化・チャネルバインディングの仕組み

[本文](../articles/18-ldap-security.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図18-1](../articles/18-ldap-security.md#figure-18-ldap-security-04) | 通信路の3つの脅威と対策 | [PNG](../images/18-ldap-security-04.png) |
| [図18-2](../articles/18-ldap-security.md#figure-18-ldap-security-01) | LDAP の保護層 | [PNG](../images/18-ldap-security-01.png) |
| [図18-3](../articles/18-ldap-security.md#figure-18-ldap-security-05) | バインドの3つの方式の比較 | [PNG](../images/18-ldap-security-05.png) |
| [図18-4](../articles/18-ldap-security.md#figure-18-ldap-security-14) | Negotiate で Kerberos か NTLM が選ばれる条件 | [PNG](../images/18-ldap-security-14.png) |
| [図18-5](../articles/18-ldap-security.md#figure-18-ldap-security-06) | 署名と暗号化（sealing）で経路上から見えるもの | [PNG](../images/18-ldap-security-06.png) |
| [図18-6](../articles/18-ldap-security.md#figure-18-ldap-security-07) | LDAPS と STARTTLS で TLS が始まる位置 | [PNG](../images/18-ldap-security-07.png) |
| [図18-7](../articles/18-ldap-security.md#figure-18-ldap-security-13) | TLS の鍵と SASL のセッション鍵は別々に決まる | [PNG](../images/18-ldap-security-13.png) |
| [図18-8](../articles/18-ldap-security.md#figure-18-ldap-security-08) | TLS の上で認証を中継する攻撃 | [PNG](../images/18-ldap-security-08.png) |
| [図18-9](../articles/18-ldap-security.md#figure-18-ldap-security-02) | CBT が TLS 終端での中継を検出する | [PNG](../images/18-ldap-security-02.png) |
| [図18-10](../articles/18-ldap-security.md#figure-18-ldap-security-09) | TLS 上の SASL バインドが進む順序 | [PNG](../images/18-ldap-security-09.png) |
| [図18-11](../articles/18-ldap-security.md#figure-18-ldap-security-11) | チャネルバインディングのポリシーの値とクライアントの扱い | [PNG](../images/18-ldap-security-11.png) |
| [図18-12](../articles/18-ldap-security.md#figure-18-ldap-security-03) | LDAP で証明書を検証する段階とバインドを検証する段階 | [PNG](../images/18-ldap-security-03.png) |
| [図18-13](../articles/18-ldap-security.md#figure-18-ldap-security-12) | 接続に使う名前は証明書と SPN で照合される | [PNG](../images/18-ldap-security-12.png) |
| [図18-14](../articles/18-ldap-security.md#figure-18-ldap-security-17) | 要件を強める前の手順 | [PNG](../images/18-ldap-security-17.png) |
| [図18-15](../articles/18-ldap-security.md#figure-18-ldap-security-10) | DC の署名と CBT の既定を決める分岐 | [PNG](../images/18-ldap-security-10.png) |
| [図18-16](../articles/18-ldap-security.md#figure-18-ldap-security-15) | 署名と CBT のイベントの一覧 | [PNG](../images/18-ldap-security-15.png) |
| [図18-17](../articles/18-ldap-security.md#figure-18-ldap-security-16) | LDAP の保護の階層とよくある誤った結論 | [PNG](../images/18-ldap-security-16.png) |

## 第19章　Active Directory 管理インターフェイスと Active Directory Web Services の仕組み

[本文](../articles/19-management-interfaces-adws.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図19-1](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-02) | ADWS 停止・TCP 9389遮断時に失敗するツールと成功するツール | [PNG](../images/19-management-interfaces-adws-02.png) |
| [図19-2](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-01) | 管理ツールからディレクトリへ届くまでの通信スタックの全体像 | [PNG](../images/19-management-interfaces-adws-01.png) |
| [図19-3](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-03) | ADWS の内部構成とローカル変換の流れ | [PNG](../images/19-management-interfaces-adws-03.png) |
| [図19-4](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-04) | ActiveDirectory モジュールの DC 検出と AD:ドライブ初期化 | [PNG](../images/19-management-interfaces-adws-04.png) |
| [図19-5](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-05) | -Filter・-LDAPFilter・Where-Object の評価位置と通信量の違い | [PNG](../images/19-management-interfaces-adws-05.png) |
| [図19-6](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-06) | 管理インターフェイスと API の選定基準 | [PNG](../images/19-management-interfaces-adws-06.png) |
| [図19-7](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-07) | 書き込み直後の読み取りで-Server を固定すべき理由 | [PNG](../images/19-management-interfaces-adws-07.png) |
| [図19-8](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-08) | TCP 9389上の ADWS プロトコルスタック | [PNG](../images/19-management-interfaces-adws-08.png) |
| [図19-9](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-09) | ADWS 構成上限と Default Query Policy の二層制限 | [PNG](../images/19-management-interfaces-adws-09.png) |
| [図19-10](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-10) | ADWS の偽装とセキュリティ監査ログへの記録 | [PNG](../images/19-management-interfaces-adws-10.png) |
| [図19-11](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-11) | 第4部の手順で使う構成 | [PNG](../images/19-management-interfaces-adws-11.png) |
| [図19-12](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-12) | TCP 9389遮断時の管理ツール別挙動比較（ON／OFF） | [PNG](../images/19-management-interfaces-adws-12.png) |
| [図19-13](../articles/19-management-interfaces-adws.md#figure-19-management-interfaces-adws-13) | AD 管理インターフェイスと ADWS 切り分けの全体マップ | [PNG](../images/19-management-interfaces-adws-13.png) |

## 第20章　サービス公開と SPN の仕組み

[本文](../articles/20-service-publication-spn.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図20-1](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-05) | クライアントの4つの別々の通信 | [PNG](../images/20-service-publication-spn-05.png) |
| [図20-2](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-01) | SCP と SPN が同じサービスにたどり着く経路 | [PNG](../images/20-service-publication-spn-01.png) |
| [図20-3](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-06) | SCP の属性と役割 | [PNG](../images/20-service-publication-spn-06.png) |
| [図20-4](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-07) | SCP を置く場所と複製の範囲 | [PNG](../images/20-service-publication-spn-07.png) |
| [図20-5](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-08) | SCP の2段階の検索 | [PNG](../images/20-service-publication-spn-08.png) |
| [図20-6](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-03) | 公開先を探す SCP とサービスを認証する SPN | [PNG](../images/20-service-publication-spn-03.png) |
| [図20-7](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-09) | SCP が書き換えられても認証で止まる | [PNG](../images/20-service-publication-spn-09.png) |
| [図20-8](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-04) | 接続情報を公開するオブジェクトのクラス | [PNG](../images/20-service-publication-spn-04.png) |
| [図20-9](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-10) | SPN の形式 | [PNG](../images/20-service-publication-spn-10.png) |
| [図20-10](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-11) | SPN・アカウント・鍵の対応と失敗 | [PNG](../images/20-service-publication-spn-11.png) |
| [図20-11](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-12) | HOST による代用と明示的な SPN | [PNG](../images/20-service-publication-spn-12.png) |
| [図20-12](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-02) | 複数の SPN と1つの所有者 | [PNG](../images/20-service-publication-spn-02.png) |
| [図20-13](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-13) | 複製可能サービスの SPN の付け方 | [PNG](../images/20-service-publication-spn-13.png) |
| [図20-14](../articles/20-service-publication-spn.md#figure-20-service-publication-spn-14) | アカウントの切替で同時には変わらないもの | [PNG](../images/20-service-publication-spn-14.png) |

## 第21章　Active Directory Lightweight Directory Services の仕組み

[本文](../articles/21-ad-lds.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図21-1](../articles/21-ad-lds.md#figure-21-ad-lds-05) | 接続からデータの読み書きまでの道筋 | [PNG](../images/21-ad-lds-05.png) |
| [図21-2](../articles/21-ad-lds.md#figure-21-ad-lds-06) | AD DS の DC と AD LDS の違い | [PNG](../images/21-ad-lds-06.png) |
| [図21-3](../articles/21-ad-lds.md#figure-21-ad-lds-01) | AD LDS の構成セットとレプリカ | [PNG](../images/21-ad-lds-01.png) |
| [図21-4](../articles/21-ad-lds.md#figure-21-ad-lds-07) | 分ける単位と、それでも共有するもの | [PNG](../images/21-ad-lds-07.png) |
| [図21-5](../articles/21-ad-lds.md#figure-21-ad-lds-08) | 1台のサーバーに置く複数のインスタンス | [PNG](../images/21-ad-lds-08.png) |
| [図21-6](../articles/21-ad-lds.md#figure-21-ad-lds-03) | AD LDS インスタンス内の処理と保存 | [PNG](../images/21-ad-lds-03.png) |
| [図21-7](../articles/21-ad-lds.md#figure-21-ad-lds-09) | インスタンスを指す名前と使う場面 | [PNG](../images/21-ad-lds-09.png) |
| [図21-8](../articles/21-ad-lds.md#figure-21-ad-lds-10) | 復元後の USN の重なりと Invocation ID | [PNG](../images/21-ad-lds-10.png) |
| [図21-9](../articles/21-ad-lds.md#figure-21-ad-lds-11) | 3種類のパーティションの役割 | [PNG](../images/21-ad-lds-11.png) |
| [図21-10](../articles/21-ad-lds.md#figure-21-ad-lds-12) | 構成パーティションのコンテナー | [PNG](../images/21-ad-lds-12.png) |
| [図21-11](../articles/21-ad-lds.md#figure-21-ad-lds-13) | unique インスタンスと replica の作成 | [PNG](../images/21-ad-lds-13.png) |
| [図21-12](../articles/21-ad-lds.md#figure-21-ad-lds-14) | rootDSE から読めること | [PNG](../images/21-ad-lds-14.png) |
| [図21-13](../articles/21-ad-lds.md#figure-21-ad-lds-15) | リフェラルで別のインスタンスへ向かう流れ | [PNG](../images/21-ad-lds-15.png) |
| [図21-14](../articles/21-ad-lds.md#figure-21-ad-lds-16) | SCP でインスタンスの所在を探す流れ | [PNG](../images/21-ad-lds-16.png) |
| [図21-15](../articles/21-ad-lds.md#figure-21-ad-lds-02) | AD LDS の認証源と認可 | [PNG](../images/21-ad-lds-02.png) |
| [図21-16](../articles/21-ad-lds.md#figure-21-ad-lds-17) | bind proxy を通した bind の流れ | [PNG](../images/21-ad-lds-17.png) |
| [図21-17](../articles/21-ad-lds.md#figure-21-ad-lds-18) | 構成セットの設定と、ホスト・インスタンスの設定 | [PNG](../images/21-ad-lds-18.png) |
| [図21-18](../articles/21-ad-lds.md#figure-21-ad-lds-19) | セキュリティ コンテキストの組み立て | [PNG](../images/21-ad-lds-19.png) |
| [図21-19](../articles/21-ad-lds.md#figure-21-ad-lds-04) | AD LDS のロールが置かれる範囲 | [PNG](../images/21-ad-lds-04.png) |
| [図21-20](../articles/21-ad-lds.md#figure-21-ad-lds-20) | AD LDS のユーザーの SID を書ける範囲 | [PNG](../images/21-ad-lds-20.png) |
| [図21-21](../articles/21-ad-lds.md#figure-21-ad-lds-21) | 同じ属性の更新が競合したときの判定 | [PNG](../images/21-ad-lds-21.png) |
| [図21-22](../articles/21-ad-lds.md#figure-21-ad-lds-22) | 接続オブジェクトと複製されるパーティション | [PNG](../images/21-ad-lds-22.png) |
| [図21-23](../articles/21-ad-lds.md#figure-21-ad-lds-23) | 更新の直後に別のインスタンスから読む | [PNG](../images/21-ad-lds-23.png) |
| [図21-24](../articles/21-ad-lds.md#figure-21-ad-lds-24) | 複数の LDAP 要求は 1つの処理にならない | [PNG](../images/21-ad-lds-24.png) |
| [図21-25](../articles/21-ad-lds.md#figure-21-ad-lds-25) | Authoritative Restore の有無で変わる複製の扱い | [PNG](../images/21-ad-lds-25.png) |
| [図21-26](../articles/21-ad-lds.md#figure-21-ad-lds-26) | 削除されたはずのオブジェクトが残る流れ | [PNG](../images/21-ad-lds-26.png) |
| [図21-27](../articles/21-ad-lds.md#figure-21-ad-lds-27) | アプリケーションが依存する 3つのもの | [PNG](../images/21-ad-lds-27.png) |
| [図21-28](../articles/21-ad-lds.md#figure-21-ad-lds-28) | 通信の経路とポート | [PNG](../images/21-ad-lds-28.png) |

## 第22章　Active Directory 設計の判断

[本文](../articles/22-ad-design-decisions.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図22-1](../articles/22-ad-design-decisions.md#figure-22-ad-design-decisions-01) | 変更コストで分ける Active Directory 設計判断の2つの分類 | [PNG](../images/22-ad-design-decisions-01.png) |
| [図22-2](../articles/22-ad-design-decisions.md#figure-22-ad-design-decisions-02) | Active Directory 設計の判断順序と要素間の依存関係 | [PNG](../images/22-ad-design-decisions-02.png) |
| [図22-3](../articles/22-ad-design-decisions.md#figure-22-ad-design-decisions-03) | フォレスト数とドメイン数を決める判断フロー | [PNG](../images/22-ad-design-decisions-03.png) |
| [図22-4](../articles/22-ad-design-decisions.md#figure-22-ad-design-decisions-04) | DNS 名前空間の設計方式と公開 Web・ハイブリッド連携への影響 | [PNG](../images/22-ad-design-decisions-04.png) |
| [図22-5](../articles/22-ad-design-decisions.md#figure-22-ad-design-decisions-05) | 拠点の条件に応じた DC・RODC・WAN 越し認証の選定と役割配置 | [PNG](../images/22-ad-design-decisions-05.png) |
| [図22-6](../articles/22-ad-design-decisions.md#figure-22-ad-design-decisions-06) | Tier モデルと委任・GPO 適用を両立させる OU 階層の設計例 | [PNG](../images/22-ad-design-decisions-06.png) |
| [図22-7](../articles/22-ad-design-decisions.md#figure-22-ad-design-decisions-07) | AGDLP および AGUDLP による役割グループとリソース権限グループの分離 | [PNG](../images/22-ad-design-decisions-07.png) |
| [図22-8](../articles/22-ad-design-decisions.md#figure-22-ad-design-decisions-08) | サービスアカウントの選定フロー（コンピューターアカウント・gMSA・dMSA） | [PNG](../images/22-ad-design-decisions-08.png) |
| [図22-9](../articles/22-ad-design-decisions.md#figure-22-ad-design-decisions-09) | 役割グループ単位の最小権限委任の型と AdminSDHolder の保護境界 | [PNG](../images/22-ad-design-decisions-09.png) |
| [図22-10](../articles/22-ad-design-decisions.md#figure-22-ad-design-decisions-10) | フォレスト内の共有パーティションとドメイン境界を越える制御経路 | [PNG](../images/22-ad-design-decisions-10.png) |

## 第23章　Active Directory 機能レベルの仕組み

[本文](../articles/23-functional-levels.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図23-1](../articles/23-functional-levels.md#figure-23-functional-levels-03) | 機能レベルは全 DC が満たす下限 | [PNG](../images/23-functional-levels-03.png) |
| [図23-2](../articles/23-functional-levels.md#figure-23-functional-levels-04) | 機能が機能レベルを要求するかの判定 | [PNG](../images/23-functional-levels-04.png) |
| [図23-3](../articles/23-functional-levels.md#figure-23-functional-levels-01) | 機能レベルごとに動かせる DC の OS | [PNG](../images/23-functional-levels-01.png) |
| [図23-4](../articles/23-functional-levels.md#figure-23-functional-levels-10) | ドメインとフォレストの機能レベルの引き上げの違い | [PNG](../images/23-functional-levels-10.png) |
| [図23-5](../articles/23-functional-levels.md#figure-23-functional-levels-11) | 機能レベルの引き上げを受け付ける DC | [PNG](../images/23-functional-levels-11.png) |
| [図23-6](../articles/23-functional-levels.md#figure-23-functional-levels-12) | 機能レベルを下げられるかの判定 | [PNG](../images/23-functional-levels-12.png) |
| [図23-7](../articles/23-functional-levels.md#figure-23-functional-levels-13) | HQ と Branch が混在する期間の例 | [PNG](../images/23-functional-levels-13.png) |
| [図23-8](../articles/23-functional-levels.md#figure-23-functional-levels-05) | 機能レベルの値を持つ3つのオブジェクト | [PNG](../images/23-functional-levels-05.png) |
| [図23-9](../articles/23-functional-levels.md#figure-23-functional-levels-06) | OS と機能レベルと値の対応 | [PNG](../images/23-functional-levels-06.png) |
| [図23-10](../articles/23-functional-levels.md#figure-23-functional-levels-07) | スキーマの準備と機能レベルの引き上げの違い | [PNG](../images/23-functional-levels-07.png) |
| [図23-11](../articles/23-functional-levels.md#figure-23-functional-levels-08) | 機能レベルごとに加わる機能 | [PNG](../images/23-functional-levels-08.png) |
| [図23-12](../articles/23-functional-levels.md#figure-23-functional-levels-02) | 2025導入から32KB 有効化までの段階 | [PNG](../images/23-functional-levels-02.png) |
| [図23-13](../articles/23-functional-levels.md#figure-23-functional-levels-09) | DB の形式とバックアップの条件 | [PNG](../images/23-functional-levels-09.png) |
| [図23-14](../articles/23-functional-levels.md#figure-23-functional-levels-14) | 上げた直後に DC ごとに値が違う例 | [PNG](../images/23-functional-levels-14.png) |

## 第24章　AD DS のインストールと DC 昇格の仕組み

[本文](../articles/24-installation-promotion.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図24-1](../articles/24-installation-promotion.md#figure-24-installation-promotion-01) | 役割の導入から DC として提供するまでの段階 | [PNG](../images/24-installation-promotion-01.png) |
| [図24-2](../articles/24-installation-promotion.md#figure-24-installation-promotion-04) | 1台の DC を表す3つのオブジェクト | [PNG](../images/24-installation-promotion-04.png) |
| [図24-3](../articles/24-installation-promotion.md#figure-24-installation-promotion-03) | 昇格の形態ごとに作るものと受け取るもの | [PNG](../images/24-installation-promotion-03.png) |
| [図24-4](../articles/24-installation-promotion.md#figure-24-installation-promotion-16) | DNS の参照先で変わる前提の検査の結果 | [PNG](../images/24-installation-promotion-16.png) |
| [図24-5](../articles/24-installation-promotion.md#figure-24-installation-promotion-06) | Adprep の3つの準備と接続する操作マスター | [PNG](../images/24-installation-promotion-06.png) |
| [図24-6](../articles/24-installation-promotion.md#figure-24-installation-promotion-08) | 子ドメインを作る昇格の流れ | [PNG](../images/24-installation-promotion-08.png) |
| [図24-7](../articles/24-installation-promotion.md#figure-24-installation-promotion-09) | 追加の DC が既存の DC から受け取るもの | [PNG](../images/24-installation-promotion-09.png) |
| [図24-8](../articles/24-installation-promotion.md#figure-24-installation-promotion-02) | IFM を使っても残るネットワークへの依存 | [PNG](../images/24-installation-promotion-02.png) |
| [図24-9](../articles/24-installation-promotion.md#figure-24-installation-promotion-10) | IFM のメディアと新しい DC でそろえる条件 | [PNG](../images/24-installation-promotion-10.png) |
| [図24-10](../articles/24-installation-promotion.md#figure-24-installation-promotion-11) | GPO のオブジェクトとファイルの複製 | [PNG](../images/24-installation-promotion-11.png) |
| [図24-11](../articles/24-installation-promotion.md#figure-24-installation-promotion-17) | DC として働く主なサービス | [PNG](../images/24-installation-promotion-17.png) |
| [図24-12](../articles/24-installation-promotion.md#figure-24-installation-promotion-14) | 通常の降格と強制降格の使い分け | [PNG](../images/24-installation-promotion-14.png) |
| [図24-13](../articles/24-installation-promotion.md#figure-24-installation-promotion-07) | ふだんのサインインと DSRM のサインイン | [PNG](../images/24-installation-promotion-07.png) |
| [図24-14](../articles/24-installation-promotion.md#figure-24-installation-promotion-12) | RODC の2段階の展開 | [PNG](../images/24-installation-promotion-12.png) |
| [図24-15](../articles/24-installation-promotion.md#figure-24-installation-promotion-13) | RODC だけで続くことと書き込み可能な DC に頼ること | [PNG](../images/24-installation-promotion-13.png) |
| [図24-16](../articles/24-installation-promotion.md#figure-24-installation-promotion-05) | 昇格するサーバーが既存の DC と使う通信 | [PNG](../images/24-installation-promotion-05.png) |
| [図24-17](../articles/24-installation-promotion.md#figure-24-installation-promotion-15) | 失敗した段階と読むログ | [PNG](../images/24-installation-promotion-15.png) |

## 第25章　ドメイン参加と Netlogon セキュアチャネルの仕組み

[本文](../articles/25-domain-join-secure-channel.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図25-1](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-02) | ドメイン参加後に自動継続する3つのライフサイクル | [PNG](../images/25-domain-join-secure-channel-02.png) |
| [図25-2](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-01) | ドメイン参加で AD 側とローカル端末側に作られる状態 | [PNG](../images/25-domain-join-secure-channel-01.png) |
| [図25-3](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-04) | オンラインドメイン参加の5段階の処理フロー | [PNG](../images/25-domain-join-secure-channel-04.png) |
| [図25-4](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-05) | 参加権限の既定設定と推奨構成の防御境界 | [PNG](../images/25-domain-join-secure-channel-05.png) |
| [図25-5](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-06) | オフラインドメイン参加（ODJ）の二段階フロー | [PNG](../images/25-domain-join-secure-channel-06.png) |
| [図25-6](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-07) | Netlogon セキュアチャネルの確立と RPC シール強制 | [PNG](../images/25-domain-join-secure-channel-07.png) |
| [図25-7](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-08) | 30日周期のコンピューター アカウントのパスワードの自動更新と復旧コマンド | [PNG](../images/25-domain-join-secure-channel-08.png) |
| [図25-8](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-03) | スナップショット復元やクローンで信頼関係が破綻する仕組み | [PNG](../images/25-domain-join-secure-channel-03.png) |
| [図25-9](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-09) | MS-NRPC の認証子・ネゴシエーションと RPC 保護層 | [PNG](../images/25-domain-join-secure-channel-09.png) |
| [図25-10](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-10) | Windows Server 2025のパスワード保護と NetSetup.LOG エラー | [PNG](../images/25-domain-join-secure-channel-10.png) |
| [図25-11](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-11) | MS-ODJ プロビジョニングパッケージの内部構造 | [PNG](../images/25-domain-join-secure-channel-11.png) |
| [図25-12](../articles/25-domain-join-secure-channel.md#figure-25-domain-join-secure-channel-12) | 第4部で使用する実機確認環境の役割構成 | [PNG](../images/25-domain-join-secure-channel-12.png) |

## 第26章　仮想化ドメインコントローラーと復元保護の仕組み

[本文](../articles/26-virtualized-domain-controllers.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図26-1](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-04) | スナップショットで戻るものと戻らないもの | [PNG](../images/26-virtualized-domain-controllers-04.png) |
| [図26-2](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-14) | RID プールを破棄する理由 | [PNG](../images/26-virtualized-domain-controllers-14.png) |
| [図26-3](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-01) | VM-Generation ID の比較と保護の開始 | [PNG](../images/26-virtualized-domain-controllers-01.png) |
| [図26-4](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-05) | 値が変わる操作と変わらない操作 | [PNG](../images/26-virtualized-domain-controllers-05.png) |
| [図26-5](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-07) | 安全復元の処理の順序 | [PNG](../images/26-virtualized-domain-controllers-07.png) |
| [図26-6](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-15) | 復元後のイベントと処理の手順の対応 | [PNG](../images/26-virtualized-domain-controllers-15.png) |
| [図26-7](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-16) | 安全復元が働く場面と条件 | [PNG](../images/26-virtualized-domain-controllers-16.png) |
| [図26-8](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-08) | NTDS と SYSVOL で異なる回復の工程 | [PNG](../images/26-virtualized-domain-controllers-08.png) |
| [図26-9](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-09) | VM-Generation ID の保護が及ばない場面 | [PNG](../images/26-virtualized-domain-controllers-09.png) |
| [図26-10](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-10) | クローン作成に必要な前提 | [PNG](../images/26-virtualized-domain-controllers-10.png) |
| [図26-11](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-20) | クローンの権限の連鎖 | [PNG](../images/26-virtualized-domain-controllers-20.png) |
| [図26-12](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-18) | 設定ファイルの探索順と許可リストの照合 | [PNG](../images/26-virtualized-domain-controllers-18.png) |
| [図26-13](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-11) | クローン元での準備の流れ | [PNG](../images/26-virtualized-domain-controllers-11.png) |
| [図26-14](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-02) | クローンが別の DC になるまで | [PNG](../images/26-virtualized-domain-controllers-02.png) |
| [図26-15](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-17) | クローン作成に必要な通信 | [PNG](../images/26-virtualized-domain-controllers-17.png) |
| [図26-16](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-13) | DC を置くホストと共通の障害 | [PNG](../images/26-virtualized-domain-controllers-13.png) |
| [図26-17](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-19) | AD の停止が回復を妨げる依存 | [PNG](../images/26-virtualized-domain-controllers-19.png) |
| [図26-18](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-03) | invocation ID を変えない復元と変える復元 | [PNG](../images/26-virtualized-domain-controllers-03.png) |
| [図26-19](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-06) | 戻る更新と失われる更新 | [PNG](../images/26-virtualized-domain-controllers-06.png) |
| [図26-20](../articles/26-virtualized-domain-controllers.md#figure-26-virtualized-domain-controllers-12) | 起動時に DC が選ぶ動作 | [PNG](../images/26-virtualized-domain-controllers-12.png) |

## 第27章　AD Recycle Bin とフォレスト回復の仕組み

[本文](../articles/27-recovery-recycle-bin.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図27-1](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-03) | 回復する範囲から手段を選ぶ分岐 | [PNG](../images/27-recovery-recycle-bin-03.png) |
| [図27-2](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-04) | 誤削除は複製で全 DC に広がる | [PNG](../images/27-recovery-recycle-bin-04.png) |
| [図27-3](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-05) | Recycle Bin を有効にした記録の置き場所 | [PNG](../images/27-recovery-recycle-bin-05.png) |
| [図27-4](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-01) | Recycle Bin 有効後の状態遷移 | [PNG](../images/27-recovery-recycle-bin-01.png) |
| [図27-5](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-06) | リンク属性は削除と復元でどう動くか | [PNG](../images/27-recovery-recycle-bin-06.png) |
| [図27-6](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-10) | 通常のモードと DSRM の違い | [PNG](../images/27-recovery-recycle-bin-10.png) |
| [図27-7](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-11) | Non-Authoritative と Authoritative の違い | [PNG](../images/27-recovery-recycle-bin-11.png) |
| [図27-8](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-12) | Authoritative Restore の手順 | [PNG](../images/27-recovery-recycle-bin-12.png) |
| [図27-9](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-02) | 隔離した回復用ネットワークと2つの系統 | [PNG](../images/27-recovery-recycle-bin-02.png) |
| [図27-10](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-13) | フォレスト回復の主な工程 | [PNG](../images/27-recovery-recycle-bin-13.png) |
| [図27-11](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-16) | 復元した直後と整えた後の DC の状態 | [PNG](../images/27-recovery-recycle-bin-16.png) |
| [図27-12](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-14) | SYSVOL の権限のある同期 | [PNG](../images/27-recovery-recycle-bin-14.png) |
| [図27-13](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-07) | 削除済みオブジェクトとバックアップの期間 | [PNG](../images/27-recovery-recycle-bin-07.png) |
| [図27-14](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-15) | Recycle Bin で復元する前の判断 | [PNG](../images/27-recovery-recycle-bin-15.png) |
| [図27-15](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-08) | 親から順に復元する | [PNG](../images/27-recovery-recycle-bin-08.png) |
| [図27-16](../articles/27-recovery-recycle-bin.md#figure-27-recovery-recycle-bin-09) | 復元に必要な権限と制約 | [PNG](../images/27-recovery-recycle-bin-09.png) |

## 第28章　ドメイン名変更の仕組みと適用限界

[本文](../articles/28-domain-rename.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図28-1](../articles/28-domain-rename.md#figure-28-domain-rename-05) | UPN の変更とドメイン名の変更の違い | [PNG](../images/28-domain-rename-05.png) |
| [図28-2](../articles/28-domain-rename.md#figure-28-domain-rename-06) | 名前を変えたい目的と選べる手段 | [PNG](../images/28-domain-rename-06.png) |
| [図28-3](../articles/28-domain-rename.md#figure-28-domain-rename-07) | 名前変更のサポートについて資料から言えること | [PNG](../images/28-domain-rename-07.png) |
| [図28-4](../articles/28-domain-rename.md#figure-28-domain-rename-08) | 名前変更で変わるものと保たれるもの | [PNG](../images/28-domain-rename-08.png) |
| [図28-5](../articles/28-domain-rename.md#figure-28-domain-rename-09) | 制御端末と DC の間で流れる指示と要求 | [PNG](../images/28-domain-rename-09.png) |
| [図28-6](../articles/28-domain-rename.md#figure-28-domain-rename-10) | Rendom が扱う2つのファイルと更新スクリプト | [PNG](../images/28-domain-rename-10.png) |
| [図28-7](../articles/28-domain-rename.md#figure-28-domain-rename-01) | 各 DC の状態と遷移 | [PNG](../images/28-domain-rename-01.png) |
| [図28-8](../articles/28-domain-rename.md#figure-28-domain-rename-11) | 旧手順の全体像 | [PNG](../images/28-domain-rename-11.png) |
| [図28-9](../articles/28-domain-rename.md#figure-28-domain-rename-22) | 名前依存の6つの種類 | [PNG](../images/28-domain-rename-22.png) |
| [図28-10](../articles/28-domain-rename.md#figure-28-domain-rename-03) | 子ドメインを別の親へ移す前後の信頼 | [PNG](../images/28-domain-rename-03.png) |
| [図28-11](../articles/28-domain-rename.md#figure-28-domain-rename-04) | ドメイン再配置の前に用意する信頼の三例 | [PNG](../images/28-domain-rename-04.png) |
| [図28-12](../articles/28-domain-rename.md#figure-28-domain-rename-12) | メンバーのプライマリ DNS サフィックスは変わるか | [PNG](../images/28-domain-rename-12.png) |
| [図28-13](../articles/28-domain-rename.md#figure-28-domain-rename-13) | Domainlist.xml の1項目の構成 | [PNG](../images/28-domain-rename-13.png) |
| [図28-14](../articles/28-domain-rename.md#figure-28-domain-rename-14) | コマンドごとに変わる crossRef と Partitions の値 | [PNG](../images/28-domain-rename-14.png) |
| [図28-15](../articles/28-domain-rename.md#figure-28-domain-rename-15) | 新名の SRV が指すホスト名 | [PNG](../images/28-domain-rename-15.png) |
| [図28-16](../articles/28-domain-rename.md#figure-28-domain-rename-16) | 事前公開がないと起きる循環 | [PNG](../images/28-domain-rename-16.png) |
| [図28-17](../articles/28-domain-rename.md#figure-28-domain-rename-17) | フォレスト名を含む2つの名前と事前公開 | [PNG](../images/28-domain-rename-17.png) |
| [図28-18](../articles/28-domain-rename.md#figure-28-domain-rename-02) | 新名の事前公開と複製継続 | [PNG](../images/28-domain-rename-02.png) |
| [図28-19](../articles/28-domain-rename.md#figure-28-domain-rename-18) | /prepare と /execute で DC の中で起こること | [PNG](../images/28-domain-rename-18.png) |
| [図28-20](../articles/28-domain-rename.md#figure-28-domain-rename-19) | Replication Epoch が違う DC 同士は複製できない | [PNG](../images/28-domain-rename-19.png) |
| [図28-21](../articles/28-domain-rename.md#figure-28-domain-rename-20) | Gpfixup が直すものと直さないもの | [PNG](../images/28-domain-rename-20.png) |
| [図28-22](../articles/28-domain-rename.md#figure-28-domain-rename-21) | NC Rename が検証する条件と書き換える対象 | [PNG](../images/28-domain-rename-21.png) |

## 第29章　ドメインとフォレストの信頼関係の仕組み

[本文](../articles/29-trusts.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図29-1](../articles/29-trusts.md#figure-29-trusts-08) | 信頼を越えるアクセスが通る段階 | [PNG](../images/29-trusts-08.png) |
| [図29-2](../articles/29-trusts.md#figure-29-trusts-01) | 信頼宣言とリソースアクセスは逆向き | [PNG](../images/29-trusts-01.png) |
| [図29-3](../articles/29-trusts.md#figure-29-trusts-04) | 信頼の記録と認証の担当 | [PNG](../images/29-trusts-04.png) |
| [図29-4](../articles/29-trusts.md#figure-29-trusts-09) | 信頼の共有秘密と30日ごとの更新 | [PNG](../images/29-trusts-09.png) |
| [図29-5](../articles/29-trusts.md#figure-29-trusts-10) | 六種類の信頼が結ぶ範囲 | [PNG](../images/29-trusts-10.png) |
| [図29-6](../articles/29-trusts.md#figure-29-trusts-02) | フォレスト内部の推移と第三フォレスト境界 | [PNG](../images/29-trusts-02.png) |
| [図29-7](../articles/29-trusts.md#figure-29-trusts-06) | 外部信頼とフォレスト信頼の範囲 | [PNG](../images/29-trusts-06.png) |
| [図29-8](../articles/29-trusts.md#figure-29-trusts-07) | レルム信頼で推移性を選ぶと変わる範囲 | [PNG](../images/29-trusts-07.png) |
| [図29-9](../articles/29-trusts.md#figure-29-trusts-11) | 信頼が扱うものと扱わないもの | [PNG](../images/29-trusts-11.png) |
| [図29-10](../articles/29-trusts.md#figure-29-trusts-12) | KDC が SPN の所在を探す順序 | [PNG](../images/29-trusts-12.png) |
| [図29-11](../articles/29-trusts.md#figure-29-trusts-05) | フォレストをまたぐ Kerberos のチケット取得 | [PNG](../images/29-trusts-05.png) |
| [図29-12](../articles/29-trusts.md#figure-29-trusts-03) | SID 境界、認証入口、リソース認可の別判断 | [PNG](../images/29-trusts-03.png) |
| [図29-13](../articles/29-trusts.md#figure-29-trusts-17) | 外部の利用者がリソースへ届くグループの連鎖 | [PNG](../images/29-trusts-17.png) |
| [図29-14](../articles/29-trusts.md#figure-29-trusts-20) | 二フォレスト協業の設計と確かめる結果 | [PNG](../images/29-trusts-20.png) |
| [図29-15](../articles/29-trusts.md#figure-29-trusts-13) | PAC の構造：目録とバッファー | [PNG](../images/29-trusts-13.png) |
| [図29-16](../articles/29-trusts.md#figure-29-trusts-14) | 暗号化、署名、SID フィルタリングの3つの問い | [PNG](../images/29-trusts-14.png) |
| [図29-17](../articles/29-trusts.md#figure-29-trusts-15) | SID フィルタリングが落とす SID | [PNG](../images/29-trusts-15.png) |
| [図29-18](../articles/29-trusts.md#figure-29-trusts-16) | 境界の種類ごとに通す SID | [PNG](../images/29-trusts-16.png) |
| [図29-19](../articles/29-trusts.md#figure-29-trusts-18) | NTLM のパススルー認証の経路 | [PNG](../images/29-trusts-18.png) |
| [図29-20](../articles/29-trusts.md#figure-29-trusts-19) | 信頼を通る通信の向き | [PNG](../images/29-trusts-19.png) |

## 第30章　パスワードとパスワード由来の秘密の仕組み

[本文](../articles/30-passwords-secrets.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図30-1](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-01) | パスワードから作られる値と使われる場所 | [PNG](../images/30-passwords-secrets-01.png) |
| [図30-2](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-02) | パスワードの保存と変更に関わる構成要素 | [PNG](../images/30-passwords-secrets-02.png) |
| [図30-3](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-03) | ユーザー オブジェクトのパスワードの属性 | [PNG](../images/30-passwords-secrets-03.png) |
| [図30-4](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-04) | supplementalCredentials に入るパッケージ | [PNG](../images/30-passwords-secrets-04.png) |
| [図30-5](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-05) | 秘密の属性に届く経路と届かない経路 | [PNG](../images/30-passwords-secrets-05.png) |
| [図30-6](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-06) | パスワードの変更とリセットの違い | [PNG](../images/30-passwords-secrets-06.png) |
| [図30-7](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-07) | パスワードの変更の要求が DC に届く経路 | [PNG](../images/30-passwords-secrets-07.png) |
| [図30-8](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-08) | パスワード ポリシーの値が置かれる場所 | [PNG](../images/30-passwords-secrets-08.png) |
| [図30-9](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-09) | ユーザーに効く PSO を選ぶ手順 | [PNG](../images/30-passwords-secrets-09.png) |
| [図30-10](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-10) | 失敗の回数とロックアウトの状態の移り変わり | [PNG](../images/30-passwords-secrets-10.png) |
| [図30-11](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-11) | DC ごとの失敗の回数と複製されるロックアウトの状態 | [PNG](../images/30-passwords-secrets-11.png) |
| [図30-12](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-12) | 誤ったパスワードを PDC エミュレーターで確かめる流れ | [PNG](../images/30-passwords-secrets-12.png) |
| [図30-13](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-13) | パスワードの変更の通知と複製 | [PNG](../images/30-passwords-secrets-13.png) |
| [図30-14](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-14) | リセットの直後にパスワードの変更が失敗する順序 | [PNG](../images/30-passwords-secrets-14.png) |
| [図30-15](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-15) | RODC が受けた認証とパスワードのキャッシュ | [PNG](../images/30-passwords-secrets-15.png) |
| [図30-16](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-16) | パスワード フィルターの二段階の呼び出し | [PNG](../images/30-passwords-secrets-16.png) |
| [図30-17](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-17) | Microsoft Entra Password Protection の構成 | [PNG](../images/30-passwords-secrets-17.png) |
| [図30-18](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-18) | パスワード由来の秘密が漏れる経路と守り方 | [PNG](../images/30-passwords-secrets-18.png) |
| [図30-19](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-19) | パスワード ハッシュ同期で送られる値 | [PNG](../images/30-passwords-secrets-19.png) |
| [図30-20](../articles/30-passwords-secrets.md#figure-30-passwords-secrets-20) | 人以外のアカウントの秘密と更新する主体 | [PNG](../images/30-passwords-secrets-20.png) |

## 第31章　Kerberos 認証プロトコルの仕組み

[本文](../articles/31-kerberos.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図31-1](../articles/31-kerberos.md#figure-31-kerberos-35) | NTLM と Kerberos が本人を確かめる経路の違い | [PNG](../images/31-kerberos-35.png) |
| [図31-2](../articles/31-kerberos.md#figure-31-kerberos-04) | クライアント、KDC、対象のサービスとチケットの順序 | [PNG](../images/31-kerberos-04.png) |
| [図31-3](../articles/31-kerberos.md#figure-31-kerberos-38) | KDC に長期鍵を集める仕組み | [PNG](../images/31-kerberos-38.png) |
| [図31-4](../articles/31-kerberos.md#figure-31-kerberos-39) | KDC の2つの役割と、参照する AD DS の情報 | [PNG](../images/31-kerberos-39.png) |
| [図31-5](../articles/31-kerberos.md#figure-31-kerberos-13) | アクセスできないときに処理が止まる5つの場所 | [PNG](../images/31-kerberos-13.png) |
| [図31-6](../articles/31-kerberos.md#figure-31-kerberos-01) | AS・TGS・AP 交換と鍵 | [PNG](../images/31-kerberos-01.png) |
| [図31-7](../articles/31-kerberos.md#figure-31-kerberos-37) | 標準の Kerberos と、Windows・AD が加えたもの | [PNG](../images/31-kerberos-37.png) |
| [図31-8](../articles/31-kerberos.md#figure-31-kerberos-06) | アプリケーションと認証パッケージの境界 | [PNG](../images/31-kerberos-06.png) |
| [図31-9](../articles/31-kerberos.md#figure-31-kerberos-14) | Negotiate が Kerberos と NTLM を選ぶ流れ | [PNG](../images/31-kerberos-14.png) |
| [図31-10](../articles/31-kerberos.md#figure-31-kerberos-15) | ログオンセッションごとのチケットのキャッシュ | [PNG](../images/31-kerberos-15.png) |
| [図31-11](../articles/31-kerberos.md#figure-31-kerberos-40) | ログオンの種類と、TGT を得られるか | [PNG](../images/31-kerberos-40.png) |
| [図31-12](../articles/31-kerberos.md#figure-31-kerberos-08) | AS 交換で最初の TGT を受け取る | [PNG](../images/31-kerberos-08.png) |
| [図31-13](../articles/31-kerberos.md#figure-31-kerberos-18) | サービスチケットがキャッシュにあるかの分岐 | [PNG](../images/31-kerberos-18.png) |
| [図31-14](../articles/31-kerberos.md#figure-31-kerberos-36) | 利用者に見える操作と、裏で動く Kerberos | [PNG](../images/31-kerberos-36.png) |
| [図31-15](../articles/31-kerberos.md#figure-31-kerberos-09) | TGS 交換でサービス宛てのチケットを取得する | [PNG](../images/31-kerberos-09.png) |
| [図31-16](../articles/31-kerberos.md#figure-31-kerberos-10) | AP 交換の相手は KDC ではなく対象サービス | [PNG](../images/31-kerberos-10.png) |
| [図31-17](../articles/31-kerberos.md#figure-31-kerberos-17) | チケットだけでは本人を確認できない理由 | [PNG](../images/31-kerberos-17.png) |
| [図31-18](../articles/31-kerberos.md#figure-31-kerberos-16) | TGT の有効期間と更新 | [PNG](../images/31-kerberos-16.png) |
| [図31-19](../articles/31-kerberos.md#figure-31-kerberos-32) | アカウントを無効にした後に残るもの | [PNG](../images/31-kerberos-32.png) |
| [図31-20](../articles/31-kerberos.md#figure-31-kerberos-05) | サービスチケットの中の PAC と、受信側が確かめる3つのこと | [PNG](../images/31-kerberos-05.png) |
| [図31-21](../articles/31-kerberos.md#figure-31-kerberos-41) | グループの所属が、アクセス判定に届くまで | [PNG](../images/31-kerberos-41.png) |
| [図31-22](../articles/31-kerberos.md#figure-31-kerberos-20) | PAC 検証の経路と、DC への照会を省く場合 | [PNG](../images/31-kerberos-20.png) |
| [図31-23](../articles/31-kerberos.md#figure-31-kerberos-21) | 2つの realm の間の紹介 | [PNG](../images/31-kerberos-21.png) |
| [図31-24](../articles/31-kerberos.md#figure-31-kerberos-02) | ドメイン間紹介 | [PNG](../images/31-kerberos-02.png) |
| [図31-25](../articles/31-kerberos.md#figure-31-kerberos-22) | 認証の境界と認可の境界 | [PNG](../images/31-kerberos-22.png) |
| [図31-26](../articles/31-kerberos.md#figure-31-kerberos-42) | SPN を登録したアカウントの数で決まること | [PNG](../images/31-kerberos-42.png) |
| [図31-27](../articles/31-kerberos.md#figure-31-kerberos-28) | SPN の登録先と実際のサービスの鍵が違う例 | [PNG](../images/31-kerberos-28.png) |
| [図31-28](../articles/31-kerberos.md#figure-31-kerberos-43) | クライアントが KDC を見つける流れ | [PNG](../images/31-kerberos-43.png) |
| [図31-29](../articles/31-kerberos.md#figure-31-kerberos-44) | RODC が認証を処理する場所の分かれ方 | [PNG](../images/31-kerberos-44.png) |
| [図31-30](../articles/31-kerberos.md#figure-31-kerberos-45) | 時計がずれた機器と、エラー37が現れる交換 | [PNG](../images/31-kerberos-45.png) |
| [図31-31](../articles/31-kerberos.md#figure-31-kerberos-03) | 委任と許可の配置 | [PNG](../images/31-kerberos-03.png) |
| [図31-32](../articles/31-kerberos.md#figure-31-kerberos-24) | 3つの委任方式の違い | [PNG](../images/31-kerberos-24.png) |
| [図31-33](../articles/31-kerberos.md#figure-31-kerberos-33) | 暗号化の種類を決める3つの条件と、イベントの項目 | [PNG](../images/31-kerberos-33.png) |
| [図31-34](../articles/31-kerberos.md#figure-31-kerberos-27) | KB5073381による既定の変更の段階 | [PNG](../images/31-kerberos-27.png) |
| [図31-35](../articles/31-kerberos.md#figure-31-kerberos-30) | 認証を記録する4つの地点 | [PNG](../images/31-kerberos-30.png) |
| [図31-36](../articles/31-kerberos.md#figure-31-kerberos-31) | チケットの種類と、チケットを暗号化する鍵 | [PNG](../images/31-kerberos-31.png) |
| [図31-37](../articles/31-kerberos.md#figure-31-kerberos-07) | Kerberos チケットの外側と暗号化部分 | [PNG](../images/31-kerberos-07.png) |
| [図31-38](../articles/31-kerberos.md#figure-31-kerberos-19) | KDC 応答の2つの暗号化部分 | [PNG](../images/31-kerberos-19.png) |
| [図31-39](../articles/31-kerberos.md#figure-31-kerberos-29) | Kerberos に関係する通信の経路とポート | [PNG](../images/31-kerberos-29.png) |
| [図31-40](../articles/31-kerberos.md#figure-31-kerberos-26) | 暗号の組み合わせで決まる4つの結果 | [PNG](../images/31-kerberos-26.png) |
| [図31-41](../articles/31-kerberos.md#figure-31-kerberos-12) | Kerberos の proxy チケットと転送された TGT | [PNG](../images/31-kerberos-12.png) |
| [図31-42](../articles/31-kerberos.md#figure-31-kerberos-23) | S4U2Self と S4U2Proxy の流れ | [PNG](../images/31-kerberos-23.png) |
| [図31-43](../articles/31-kerberos.md#figure-31-kerberos-25) | 証明書信頼と鍵信頼で KDC が確かめるもの | [PNG](../images/31-kerberos-25.png) |
| [図31-44](../articles/31-kerberos.md#figure-31-kerberos-11) | 通常のサービス認証と User-to-user 認証 | [PNG](../images/31-kerberos-11.png) |
| [図31-45](../articles/31-kerberos.md#figure-31-kerberos-46) | 実機確認で使う環境の構成と、各コンピューターで見る情報 | [PNG](../images/31-kerberos-46.png) |
| [図31-46](../articles/31-kerberos.md#figure-31-kerberos-47) | 接続先の指定（名前か IP アドレスか）で分かれる認証と記録 | [PNG](../images/31-kerberos-47.png) |
| [図31-47](../articles/31-kerberos.md#figure-31-kerberos-48) | グループに追加しても、サインインし直すまで共有を開けない理由 | [PNG](../images/31-kerberos-48.png) |
| [図31-48](../articles/31-kerberos.md#figure-31-kerberos-49) | MaxPacketSize の設定値と要求サイズで分かれる通信経路 | [PNG](../images/31-kerberos-49.png) |

## 第32章　NTLM 認証の仕組み

[本文](../articles/32-ntlm-authentication.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図32-1](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-01) | NTLM の構成要素と認証の順序 | [PNG](../images/32-ntlm-authentication-01.png) |
| [図32-2](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-03) | アプリケーションから NTLM までの層 | [PNG](../images/32-ntlm-authentication-03.png) |
| [図32-3](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-02) | NTLM が使われる主な場面 | [PNG](../images/32-ntlm-authentication-02.png) |
| [図32-4](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-04) | NTLM の3つのメッセージ | [PNG](../images/32-ntlm-authentication-04.png) |
| [図32-5](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-05) | NTLMv2 の応答ができるまで | [PNG](../images/32-ntlm-authentication-05.png) |
| [図32-6](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-06) | パススルー認証のやり取り | [PNG](../images/32-ntlm-authentication-06.png) |
| [図32-7](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-07) | 検証するドメインの選び方 | [PNG](../images/32-ntlm-authentication-07.png) |
| [図32-8](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-08) | ドメイン アカウントとローカル アカウントの検証場所 | [PNG](../images/32-ntlm-authentication-08.png) |
| [図32-9](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-09) | NTLM と Kerberos が守るものの違い | [PNG](../images/32-ntlm-authentication-09.png) |
| [図32-10](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-10) | NTLM の弱さが招く攻撃と防ぐ設定 | [PNG](../images/32-ntlm-authentication-10.png) |
| [図32-11](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-11) | LAN Manager 認証レベルの 0〜5 | [PNG](../images/32-ntlm-authentication-11.png) |
| [図32-12](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-12) | NTLM の記録が残る場所 | [PNG](../images/32-ntlm-authentication-12.png) |
| [図32-13](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-13) | AUTHENTICATE_MESSAGE の欄と保護に関わる AV_PAIR | [PNG](../images/32-ntlm-authentication-13.png) |
| [図32-14](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-14) | NTLM の署名の既定が変わる段階 | [PNG](../images/32-ntlm-authentication-14.png) |
| [図32-15](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-15) | リレーと、拡張保護が止める場所 | [PNG](../images/32-ntlm-authentication-15.png) |
| [図32-16](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-16) | Restrict NTLM のポリシーと役割 | [PNG](../images/32-ntlm-authentication-16.png) |
| [図32-17](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-17) | NTLM を減らす段階と、いま使える機能 | [PNG](../images/32-ntlm-authentication-17.png) |
| [図32-18](../articles/32-ntlm-authentication.md#figure-32-ntlm-authentication-18) | パスワードの変更後に変更前のパスワードが通る期間 | [PNG](../images/32-ntlm-authentication-18.png) |

## 第33章　対話型ログオンの仕組み

[本文](../articles/33-interactive-logon.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図33-1](../articles/33-interactive-logon.md#figure-33-interactive-logon-05) | 認証、ログオンの許可、認可の3つの判断 | [PNG](../images/33-interactive-logon-05.png) |
| [図33-2](../articles/33-interactive-logon.md#figure-33-interactive-logon-01) | 入力からシェル起動まで | [PNG](../images/33-interactive-logon-01.png) |
| [図33-3](../articles/33-interactive-logon.md#figure-33-interactive-logon-06) | SAS が作る信頼された経路 | [PNG](../images/33-interactive-logon-06.png) |
| [図33-4](../articles/33-interactive-logon.md#figure-33-interactive-logon-07) | アプリケーションと LSA の分担 | [PNG](../images/33-interactive-logon-07.png) |
| [図33-5](../articles/33-interactive-logon.md#figure-33-interactive-logon-08) | ユーザー SID、ログオン ID、セッション番号 | [PNG](../images/33-interactive-logon-08.png) |
| [図33-6](../articles/33-interactive-logon.md#figure-33-interactive-logon-09) | トークンの中身と出どころ | [PNG](../images/33-interactive-logon-09.png) |
| [図33-7](../articles/33-interactive-logon.md#figure-33-interactive-logon-03) | ローカル ログオンとドメイン ログオンの検証先 | [PNG](../images/33-interactive-logon-03.png) |
| [図33-8](../articles/33-interactive-logon.md#figure-33-interactive-logon-10) | コンピューターとユーザーの2つの認証 | [PNG](../images/33-interactive-logon-10.png) |
| [図33-9](../articles/33-interactive-logon.md#figure-33-interactive-logon-11) | ドメイン ログオンで DC を探して検証する流れ | [PNG](../images/33-interactive-logon-11.png) |
| [図33-10](../articles/33-interactive-logon.md#figure-33-interactive-logon-02) | オンラインとオフライン | [PNG](../images/33-interactive-logon-02.png) |
| [図33-11](../articles/33-interactive-logon.md#figure-33-interactive-logon-12) | オフラインで古いパスワードが通る理由 | [PNG](../images/33-interactive-logon-12.png) |
| [図33-12](../articles/33-interactive-logon.md#figure-33-interactive-logon-04) | ロック・切断とログオフで残るもの | [PNG](../images/33-interactive-logon-04.png) |
| [図33-13](../articles/33-interactive-logon.md#figure-33-interactive-logon-14) | UAC が分ける2つのトークン | [PNG](../images/33-interactive-logon-14.png) |
| [図33-14](../articles/33-interactive-logon.md#figure-33-interactive-logon-13) | スマートカード ログオンで確かめる場所 | [PNG](../images/33-interactive-logon-13.png) |
| [図33-15](../articles/33-interactive-logon.md#figure-33-interactive-logon-15) | Credential Guard と LSA 保護が守るもの | [PNG](../images/33-interactive-logon-15.png) |
| [図33-16](../articles/33-interactive-logon.md#figure-33-interactive-logon-16) | ログオンの種類とその意味 | [PNG](../images/33-interactive-logon-16.png) |

## 第34章　セキュリティプリンシパルの仕組み

[本文](../articles/34-security-principals.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図34-1](../articles/34-security-principals.md#figure-34-security-principals-04) | セキュリティプリンシパルの種類 | [PNG](../images/34-security-principals-04.png) |
| [図34-2](../articles/34-security-principals.md#figure-34-security-principals-01) | 主体の保存と評価 | [PNG](../images/34-security-principals-01.png) |
| [図34-3](../articles/34-security-principals.md#figure-34-security-principals-05) | ユーザー オブジェクトの名前と識別子 | [PNG](../images/34-security-principals-05.png) |
| [図34-4](../articles/34-security-principals.md#figure-34-security-principals-06) | 同じ名前の Administrator は3つある | [PNG](../images/34-security-principals-06.png) |
| [図34-5](../articles/34-security-principals.md#figure-34-security-principals-07) | 操作ごとに SID はどうなるか | [PNG](../images/34-security-principals-07.png) |
| [図34-6](../articles/34-security-principals.md#figure-34-security-principals-08) | userAccountControl はビットの足し算 | [PNG](../images/34-security-principals-08.png) |
| [図34-7](../articles/34-security-principals.md#figure-34-security-principals-09) | 組み込みのサービス ID の権限と身元 | [PNG](../images/34-security-principals-09.png) |
| [図34-8](../articles/34-security-principals.md#figure-34-security-principals-10) | セキュリティ グループと配布グループ | [PNG](../images/34-security-principals-10.png) |
| [図34-9](../articles/34-security-principals.md#figure-34-security-principals-02) | 業務ロールとリソースグループ | [PNG](../images/34-security-principals-02.png) |
| [図34-10](../articles/34-security-principals.md#figure-34-security-principals-11) | グループ スコープの変換 | [PNG](../images/34-security-principals-11.png) |
| [図34-11](../articles/34-security-principals.md#figure-34-security-principals-12) | 所属の情報は4か所に分かれる | [PNG](../images/34-security-principals-12.png) |
| [図34-12](../articles/34-security-principals.md#figure-34-security-principals-13) | 所属が増えたときの3つの限界 | [PNG](../images/34-security-principals-13.png) |
| [図34-13](../articles/34-security-principals.md#figure-34-security-principals-14) | グループの変更が効く時刻 | [PNG](../images/34-security-principals-14.png) |
| [図34-14](../articles/34-security-principals.md#figure-34-security-principals-18) | ユーザー権利とアクセス許可の分担 | [PNG](../images/34-security-principals-18.png) |
| [図34-15](../articles/34-security-principals.md#figure-34-security-principals-15) | 既定のグループの6つの分類 | [PNG](../images/34-security-principals-15.png) |
| [図34-16](../articles/34-security-principals.md#figure-34-security-principals-03) | OU の委任と保護された主体 | [PNG](../images/34-security-principals-03.png) |
| [図34-17](../articles/34-security-principals.md#figure-34-security-principals-16) | 保護グループから外した後も残る印 | [PNG](../images/34-security-principals-16.png) |
| [図34-18](../articles/34-security-principals.md#figure-34-security-principals-17) | ログオンの方式で変わる特殊 ID | [PNG](../images/34-security-principals-17.png) |

## 第35章　gMSA と dMSA の仕組み

[本文](../articles/35-managed-service-accounts.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図35-1](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-07) | 従来のアカウントと管理されたアカウントの分担 | [PNG](../images/35-managed-service-accounts-07.png) |
| [図35-2](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-01) | gMSA のパスワードを DC が計算してホストへ渡す仕組み | [PNG](../images/35-managed-service-accounts-01.png) |
| [図35-3](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-15) | 取得の許可が Install と Test の結果を分ける | [PNG](../images/35-managed-service-accounts-15.png) |
| [図35-4](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-05) | ルート キーを作ってから管理パスワードを計算できるまで | [PNG](../images/35-managed-service-accounts-05.png) |
| [図35-5](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-16) | gMSA を作ってサービスで使うまでの手順 | [PNG](../images/35-managed-service-accounts-16.png) |
| [図35-6](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-06) | ホストがサービスを起動するまでの流れ | [PNG](../images/35-managed-service-accounts-06.png) |
| [図35-7](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-09) | SPN の所有者で変わるチケットの復号 | [PNG](../images/35-managed-service-accounts-09.png) |
| [図35-8](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-02) | 旧サービス アカウントから dMSA への移行の段階 | [PNG](../images/35-managed-service-accounts-02.png) |
| [図35-9](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-14) | 分断されたサイトで dMSA が使える条件 | [PNG](../images/35-managed-service-accounts-14.png) |
| [図35-10](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-12) | 移行リンクを KDC が確かめる範囲と CVE-2025-53779 | [PNG](../images/35-managed-service-accounts-12.png) |
| [図35-11](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-10) | パスワードの更新前後でチケットを復号できる理由 | [PNG](../images/35-managed-service-accounts-10.png) |
| [図35-12](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-08) | 移行の進み具合を記録するイベントの場所 | [PNG](../images/35-managed-service-accounts-08.png) |
| [図35-13](../articles/35-managed-service-accounts.md#figure-35-managed-service-accounts-03) | gMSA を使うサービスで分けて調べる3つの判断 | [PNG](../images/35-managed-service-accounts-03.png) |

## 第36章　セキュリティ識別子 SID の仕組み

[本文](../articles/36-security-identifiers.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図36-1](../articles/36-security-identifiers.md#figure-36-security-identifiers-03) | 改名・削除・作り直しで変わる SID と ACE | [PNG](../images/36-security-identifiers-03.png) |
| [図36-2](../articles/36-security-identifiers.md#figure-36-security-identifiers-04) | RID マスターが RID のブロックを配る仕組み | [PNG](../images/36-security-identifiers-04.png) |
| [図36-3](../articles/36-security-identifiers.md#figure-36-security-identifiers-02) | ドメイン間の移動と SIDHistory | [PNG](../images/36-security-identifiers-02.png) |
| [図36-4](../articles/36-security-identifiers.md#figure-36-security-identifiers-05) | 旧 SID を指す ACL が適用される条件 | [PNG](../images/36-security-identifiers-05.png) |
| [図36-5](../articles/36-security-identifiers.md#figure-36-security-identifiers-06) | SID の系統と値を定めるもの | [PNG](../images/36-security-identifiers-06.png) |
| [図36-6](../articles/36-security-identifiers.md#figure-36-security-identifiers-11) | サービスの実行コンテキスト3つの身元 | [PNG](../images/36-security-identifiers-11.png) |
| [図36-7](../articles/36-security-identifiers.md#figure-36-security-identifiers-10) | 名前から SID へ解決するときに探す順序 | [PNG](../images/36-security-identifiers-10.png) |
| [図36-8](../articles/36-security-identifiers.md#figure-36-security-identifiers-01) | SID の文字列の読み方 | [PNG](../images/36-security-identifiers-01.png) |
| [図36-9](../articles/36-security-identifiers.md#figure-36-security-identifiers-08) | SID のバイナリー構造 | [PNG](../images/36-security-identifiers-08.png) |
| [図36-10](../articles/36-security-identifiers.md#figure-36-security-identifiers-07) | 同じ SID でも評価するコンピューターで指す対象が変わる | [PNG](../images/36-security-identifiers-07.png) |
| [図36-11](../articles/36-security-identifiers.md#figure-36-security-identifiers-09) | アクセス制御の4つの層 | [PNG](../images/36-security-identifiers-09.png) |

## 第37章　Windows アクセストークンの仕組み

[本文](../articles/37-access-tokens.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図37-1](../articles/37-access-tokens.md#figure-37-access-tokens-08) | アクセスの判定に使う入力と順序 | [PNG](../images/37-access-tokens-08.png) |
| [図37-2](../articles/37-access-tokens.md#figure-37-access-tokens-10) | 4つの「トークン」の違い | [PNG](../images/37-access-tokens-10.png) |
| [図37-3](../articles/37-access-tokens.md#figure-37-access-tokens-01) | プロセスのプライマリ トークンとスレッドの偽装トークン | [PNG](../images/37-access-tokens-01.png) |
| [図37-4](../articles/37-access-tokens.md#figure-37-access-tokens-04) | リソース側のコンピューターがトークンを作る | [PNG](../images/37-access-tokens-04.png) |
| [図37-5](../articles/37-access-tokens.md#figure-37-access-tokens-07) | SID、ログオン ID、Token ID、セッション番号 | [PNG](../images/37-access-tokens-07.png) |
| [図37-6](../articles/37-access-tokens.md#figure-37-access-tokens-03) | グループの所属、チケット、トークンが変わる時点 | [PNG](../images/37-access-tokens-03.png) |
| [図37-7](../articles/37-access-tokens.md#figure-37-access-tokens-09) | 偽装レベルごとにできること | [PNG](../images/37-access-tokens-09.png) |
| [図37-8](../articles/37-access-tokens.md#figure-37-access-tokens-15) | 二段目のネットワークアクセスで調べるもの | [PNG](../images/37-access-tokens-15.png) |
| [図37-9](../articles/37-access-tokens.md#figure-37-access-tokens-02) | UAC のフィルター済みトークンと完全なトークン | [PNG](../images/37-access-tokens-02.png) |
| [図37-10](../articles/37-access-tokens.md#figure-37-access-tokens-14) | 制限トークンの2つのアクセス チェック | [PNG](../images/37-access-tokens-14.png) |
| [図37-11](../articles/37-access-tokens.md#figure-37-access-tokens-12) | クレームを使うための設定と結果 | [PNG](../images/37-access-tokens-12.png) |
| [図37-12](../articles/37-access-tokens.md#figure-37-access-tokens-13) | MIC が DACL より先に書き込みを止める例 | [PNG](../images/37-access-tokens-13.png) |

## 第38章　セキュリティ記述子と ACL の仕組み

[本文](../articles/38-security-descriptors-acls.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図38-1](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-07) | アクセス チェックの3つの入力 | [PNG](../images/38-security-descriptors-acls-07.png) |
| [図38-2](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-01) | セキュリティ記述子の構成部分 | [PNG](../images/38-security-descriptors-acls-01.png) |
| [図38-3](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-08) | SDDL の ACE 文字列の6つの欄 | [PNG](../images/38-security-descriptors-acls-08.png) |
| [図38-4](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-10) | 所有者の暗黙の権利が使われる条件 | [PNG](../images/38-security-descriptors-acls-10.png) |
| [図38-5](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-02) | 祖先階層ごとの DACL 正規順序 | [PNG](../images/38-security-descriptors-acls-02.png) |
| [図38-6](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-12) | 同じ DACL に当てる2つの要求 | [PNG](../images/38-security-descriptors-acls-12.png) |
| [図38-7](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-13) | MIC が DACL より先に書き込みを止める | [PNG](../images/38-security-descriptors-acls-13.png) |
| [図38-8](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-14) | 新しい AD オブジェクトの記述子の材料 | [PNG](../images/38-security-descriptors-acls-14.png) |
| [図38-9](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-15) | OI の ACE がフォルダー階層を下る様子 | [PNG](../images/38-security-descriptors-acls-15.png) |
| [図38-10](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-06) | 親の ACE を変更したときに差し替わる行 | [PNG](../images/38-security-descriptors-acls-06.png) |
| [図38-11](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-03) | 通常 OU 継承と AdminSDHolder の別経路 | [PNG](../images/38-security-descriptors-acls-03.png) |
| [図38-12](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-05) | ACL の構造とオブジェクト固有の ACE | [PNG](../images/38-security-descriptors-acls-05.png) |
| [図38-13](../articles/38-security-descriptors-acls.md#figure-38-security-descriptors-acls-04) | セキュリティ記述子の相対形式と絶対形式 | [PNG](../images/38-security-descriptors-acls-04.png) |

## 第39章　アクセス許可と実効アクセスの仕組み

[本文](../articles/39-permissions.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図39-1](../articles/39-permissions.md#figure-39-permissions-04) | 許可・特権・ログオン権の置き場所 | [PNG](../images/39-permissions-04.png) |
| [図39-2](../articles/39-permissions.md#figure-39-permissions-03) | アクセスマスクの汎用・標準・型固有の権利 | [PNG](../images/39-permissions-03.png) |
| [図39-3](../articles/39-permissions.md#figure-39-permissions-05) | 実効アクセスを決める5つの入力 | [PNG](../images/39-permissions-05.png) |
| [図39-4](../articles/39-permissions.md#figure-39-permissions-06) | ファイルを削除できる2つの権利 | [PNG](../images/39-permissions-06.png) |
| [図39-5](../articles/39-permissions.md#figure-39-permissions-13) | 提出フォルダーで作られるファイルの所有者と権利 | [PNG](../images/39-permissions-13.png) |
| [図39-6](../articles/39-permissions.md#figure-39-permissions-01) | アクセス経路と MIC の先行評価 | [PNG](../images/39-permissions-01.png) |
| [図39-7](../articles/39-permissions.md#figure-39-permissions-07) | 同じフォルダーへ書き込む3つの経路 | [PNG](../images/39-permissions-07.png) |
| [図39-8](../articles/39-permissions.md#figure-39-permissions-02) | AD の管理タスクから権利への分解 | [PNG](../images/39-permissions-02.png) |
| [図39-9](../articles/39-permissions.md#figure-39-permissions-08) | 属性の権利とプロパティ セットの権利 | [PNG](../images/39-permissions-08.png) |
| [図39-10](../articles/39-permissions.md#figure-39-permissions-11) | 特権が ACL を越える3つの条件 | [PNG](../images/39-permissions-11.png) |
| [図39-11](../articles/39-permissions.md#figure-39-permissions-09) | レジストリではキーだけが記述子を持つ | [PNG](../images/39-permissions-09.png) |
| [図39-12](../articles/39-permissions.md#figure-39-permissions-10) | SCM とサービスの二段階の確認 | [PNG](../images/39-permissions-10.png) |
| [図39-13](../articles/39-permissions.md#figure-39-permissions-12) | 開いたハンドルは権利を保つ | [PNG](../images/39-permissions-12.png) |
| [図39-14](../articles/39-permissions.md#figure-39-permissions-14) | 失敗を切り分ける4つの段階 | [PNG](../images/39-permissions-14.png) |

## 第40章　クレーム・複合認証・動的アクセス制御の仕組み

[本文](../articles/40-claims-compound-auth-dac.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図40-1](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-01) | 静的グループのみの制御とクレーム・条件付き ACE による制御の比較 | [PNG](../images/40-claims-compound-auth-dac-01.png) |
| [図40-2](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-02) | クレーム・複合認証・動的アクセス制御・認証サイロの全体像 | [PNG](../images/40-claims-compound-auth-dac-02.png) |
| [図40-3](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-04) | クレーム型定義から PAC とアクセス トークンへの伝達 | [PNG](../images/40-claims-compound-auth-dac-04.png) |
| [図40-4](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-05) | Kerberos Armoring（FAST）と複合認証の仕組み | [PNG](../images/40-claims-compound-auth-dac-05.png) |
| [図40-5](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-03) | クレーム発行から条件付きアクセス判定までの処理フロー | [PNG](../images/40-claims-compound-auth-dac-03.png) |
| [図40-6](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-06) | リソースプロパティ・中央アクセス規則・中央アクセス ポリシーの階層と配布 | [PNG](../images/40-claims-compound-auth-dac-06.png) |
| [図40-7](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-07) | 中央アクセス ポリシーのステージング評価とイベント 4818 | [PNG](../images/40-claims-compound-auth-dac-07.png) |
| [図40-8](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-08) | 認証ポリシーと認証ポリシー サイロによる KDC 発行時判定 | [PNG](../images/40-claims-compound-auth-dac-08.png) |
| [図40-9](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-09) | 条件付き ACE（XA・XD）とローカル DACL・CAP の二重評価 | [PNG](../images/40-claims-compound-auth-dac-09.png) |
| [図40-10](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-10) | KDC のポリシー・0x20000・認証方式で変わるデバイス クレームの有無 | [PNG](../images/40-claims-compound-auth-dac-10.png) |
| [図40-11](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-11) | フォレスト信頼を越えるクレーム変換ポリシーの適用順序 | [PNG](../images/40-claims-compound-auth-dac-11.png) |
| [図40-12](../articles/40-claims-compound-auth-dac.md#figure-40-claims-compound-auth-dac-12) | 第4部の実機確認環境の構成 | [PNG](../images/40-claims-compound-auth-dac-12.png) |

## 第41章　Active Directory 管理権限委任の仕組み

[本文](../articles/41-administrative-delegation.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図41-1](../articles/41-administrative-delegation.md#figure-41-administrative-delegation-03) | 管理権限委任と Kerberos 委任の違い | [PNG](../images/41-administrative-delegation-03.png) |
| [図41-2](../articles/41-administrative-delegation.md#figure-41-administrative-delegation-01) | ロールグループ、OU、ACE、実行時評価 | [PNG](../images/41-administrative-delegation-01.png) |
| [図41-3](../articles/41-administrative-delegation.md#figure-41-administrative-delegation-04) | OU の管理スコープとフォレストのセキュリティ境界 | [PNG](../images/41-administrative-delegation-04.png) |
| [図41-4](../articles/41-administrative-delegation.md#figure-41-administrative-delegation-05) | 入れ子のグループ経由で届く委任 | [PNG](../images/41-administrative-delegation-05.png) |
| [図41-5](../articles/41-administrative-delegation.md#figure-41-administrative-delegation-06) | コンピューター参加の判断 | [PNG](../images/41-administrative-delegation-06.png) |
| [図41-6](../articles/41-administrative-delegation.md#figure-41-administrative-delegation-07) | 1つのタスクが OU に残る2つの ACE | [PNG](../images/41-administrative-delegation-07.png) |
| [図41-7](../articles/41-administrative-delegation.md#figure-41-administrative-delegation-08) | GPO のリンクの権限と編集の権限 | [PNG](../images/41-administrative-delegation-08.png) |
| [図41-8](../articles/41-administrative-delegation.md#figure-41-administrative-delegation-02) | 通常委任と保護アカウントの境界 | [PNG](../images/41-administrative-delegation-02.png) |
| [図41-9](../articles/41-administrative-delegation.md#figure-41-administrative-delegation-09) | TTL 付きメンバーシップとスクリプトによる除去 | [PNG](../images/41-administrative-delegation-09.png) |
| [図41-10](../articles/41-administrative-delegation.md#figure-41-administrative-delegation-11) | 管理操作が通る接続・認証・ACL 判断 | [PNG](../images/41-administrative-delegation-11.png) |
| [図41-11](../articles/41-administrative-delegation.md#figure-41-administrative-delegation-10) | 撤回後に残る操作の経路 | [PNG](../images/41-administrative-delegation-10.png) |

## 第42章　グループポリシー基盤の仕組み

[本文](../articles/42-core-group-policy.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図42-1](../articles/42-core-group-policy.md#figure-42-core-group-policy-08) | GPO を管理、保存と複製、適用の3つの領域で見る | [PNG](../images/42-core-group-policy-08.png) |
| [図42-2](../articles/42-core-group-policy.md#figure-42-core-group-policy-01) | GPC と GPT の保存先と、編集から読み取りまでの経路 | [PNG](../images/42-core-group-policy-01.png) |
| [図42-3](../articles/42-core-group-policy.md#figure-42-core-group-policy-11) | ユーザーの構成を選ぶ起点はユーザーの OU | [PNG](../images/42-core-group-policy-11.png) |
| [図42-4](../articles/42-core-group-policy.md#figure-42-core-group-policy-05) | 設定の競合を LSDOU の順に解決する例 | [PNG](../images/42-core-group-policy-05.png) |
| [図42-5](../articles/42-core-group-policy.md#figure-42-core-group-policy-02) | 適用候補が絞り込まれる流れ | [PNG](../images/42-core-group-policy-02.png) |
| [図42-6](../articles/42-core-group-policy.md#figure-42-core-group-policy-13) | ユーザー限定の GPO に必要な権限 | [PNG](../images/42-core-group-policy-13.png) |
| [図42-7](../articles/42-core-group-policy.md#figure-42-core-group-policy-14) | WMI フィルターの本体と、ログオン先での評価 | [PNG](../images/42-core-group-policy-14.png) |
| [図42-8](../articles/42-core-group-policy.md#figure-42-core-group-policy-16) | 処理の契機と、進行が処理を待つかどうか | [PNG](../images/42-core-group-policy-16.png) |
| [図42-9](../articles/42-core-group-policy.md#figure-42-core-group-policy-06) | GPO の拡張情報から端末の CSE を呼び出す | [PNG](../images/42-core-group-policy-06.png) |
| [図42-10](../articles/42-core-group-policy.md#figure-42-core-group-policy-04) | GPC と GPT が別々に届く間に端末が読む組み合わせ | [PNG](../images/42-core-group-policy-04.png) |
| [図42-11](../articles/42-core-group-policy.md#figure-42-core-group-policy-18) | 別の DC で同じ GPO を同時に編集した場合 | [PNG](../images/42-core-group-policy-18.png) |
| [図42-12](../articles/42-core-group-policy.md#figure-42-core-group-policy-09) | GPO の名前と、GPC と GPT を結ぶ識別子 | [PNG](../images/42-core-group-policy-09.png) |
| [図42-13](../articles/42-core-group-policy.md#figure-42-core-group-policy-10) | gPLink の読み方と GPO への参照 | [PNG](../images/42-core-group-policy-10.png) |
| [図42-14](../articles/42-core-group-policy.md#figure-42-core-group-policy-19) | GPO の取得で端末が使う通信 | [PNG](../images/42-core-group-policy-19.png) |
| [図42-15](../articles/42-core-group-policy.md#figure-42-core-group-policy-20) | GPO が効かないとき、落ちる段階と確かめる場所 | [PNG](../images/42-core-group-policy-20.png) |
| [図42-16](../articles/42-core-group-policy.md#figure-42-core-group-policy-07) | GPO の保存内容、Results、Modeling で分かること | [PNG](../images/42-core-group-policy-07.png) |
| [図42-17](../articles/42-core-group-policy.md#figure-42-core-group-policy-21) | 失敗した段階と System ログのイベント ID | [PNG](../images/42-core-group-policy-21.png) |
| [図42-18](../articles/42-core-group-policy.md#figure-42-core-group-policy-22) | 書き込む DC と端末が読む DC | [PNG](../images/42-core-group-policy-22.png) |

## 第43章　Group Policy Management Console の仕組み

[本文](../articles/43-gpmc.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図43-1](../articles/43-gpmc.md#figure-43-gpmc-01) | GPMC が読み書きするデータと通信の経路 | [PNG](../images/43-gpmc-01.png) |
| [図43-2](../articles/43-gpmc.md#figure-43-gpmc-03) | GPMC のツリーに現れる GPO の実体とリンク | [PNG](../images/43-gpmc-03.png) |
| [図43-3](../articles/43-gpmc.md#figure-43-gpmc-13) | リンクの Order と継承タブの Precedence | [PNG](../images/43-gpmc-13.png) |
| [図43-4](../articles/43-gpmc.md#figure-43-gpmc-04) | 選んだ DC によって見える版が違う | [PNG](../images/43-gpmc-04.png) |
| [図43-5](../articles/43-gpmc.md#figure-43-gpmc-05) | 操作ごとに必要な許可の置き場所 | [PNG](../images/43-gpmc-05.png) |
| [図43-6](../articles/43-gpmc.md#figure-43-gpmc-06) | 同じ GPO の2回のバックアップと ID | [PNG](../images/43-gpmc-06.png) |
| [図43-7](../articles/43-gpmc.md#figure-43-gpmc-07) | GPO バックアップに入るものと、GPO の外にあるもの | [PNG](../images/43-gpmc-07.png) |
| [図43-8](../articles/43-gpmc.md#figure-43-gpmc-02) | Backup、Restore、Import、Copy の流れと結果 | [PNG](../images/43-gpmc-02.png) |
| [図43-9](../articles/43-gpmc.md#figure-43-gpmc-11) | GPO を削除して Restore してもリンクは戻らない | [PNG](../images/43-gpmc-11.png) |
| [図43-10](../articles/43-gpmc.md#figure-43-gpmc-08) | Migration Table が参照を書き換える流れ | [PNG](../images/43-gpmc-08.png) |
| [図43-11](../articles/43-gpmc.md#figure-43-gpmc-12) | Modeling と Results の処理場所と得られるもの | [PNG](../images/43-gpmc-12.png) |
| [図43-12](../articles/43-gpmc.md#figure-43-gpmc-10) | Delegation の1行が AD と SYSVOL に別の形で書かれる | [PNG](../images/43-gpmc-10.png) |
| [図43-13](../articles/43-gpmc.md#figure-43-gpmc-09) | GPO を本番へ導入する流れ | [PNG](../images/43-gpmc-09.png) |

## 第44章　グループポリシー編集の仕組み

[本文](../articles/44-gpo-editor.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図44-1](../articles/44-gpo-editor.md#figure-44-gpo-editor-01) | 編集側の拡張と適用側の CSE | [PNG](../images/44-gpo-editor-01.png) |
| [図44-2](../articles/44-gpo-editor.md#figure-44-gpo-editor-02) | ドメイン GPO とローカル GPO の違い | [PNG](../images/44-gpo-editor-02.png) |
| [図44-3](../articles/44-gpo-editor.md#figure-44-gpo-editor-03) | 1回の保存で更新される場所 | [PNG](../images/44-gpo-editor-03.png) |
| [図44-4](../articles/44-gpo-editor.md#figure-44-gpo-editor-04) | 保存から機能への反映までの五段階 | [PNG](../images/44-gpo-editor-04.png) |
| [図44-5](../articles/44-gpo-editor.md#figure-44-gpo-editor-05) | 定義と保存された値の対応 | [PNG](../images/44-gpo-editor-05.png) |
| [図44-6](../articles/44-gpo-editor.md#figure-44-gpo-editor-07) | 編集の権限とリンクの権限 | [PNG](../images/44-gpo-editor-07.png) |
| [図44-7](../articles/44-gpo-editor.md#figure-44-gpo-editor-08) | 二人が同じ GPO を編集した場合 | [PNG](../images/44-gpo-editor-08.png) |
| [図44-8](../articles/44-gpo-editor.md#figure-44-gpo-editor-06) | 編集拡張ごとの保存と解除 | [PNG](../images/44-gpo-editor-06.png) |
| [図44-9](../articles/44-gpo-editor.md#figure-44-gpo-editor-09) | 編集した設定が動かないときの調べ方 | [PNG](../images/44-gpo-editor-09.png) |

## 第45章　ポリシー結果セット RSoP の仕組み

[本文](../articles/45-rsop.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図45-1](../articles/45-rsop.md#figure-45-rsop-01) | Logging の実績と Planning の予測 | [PNG](../images/45-rsop-01.png) |
| [図45-2](../articles/45-rsop.md#figure-45-rsop-02) | 4つの観測の見比べ | [PNG](../images/45-rsop-02.png) |
| [図45-3](../articles/45-rsop.md#figure-45-rsop-03) | Logging の情報の書き込みと読み取り | [PNG](../images/45-rsop-03.png) |
| [図45-4](../articles/45-rsop.md#figure-45-rsop-04) | 端末の値を書く仕組みと RSoP が示す範囲 | [PNG](../images/45-rsop-04.png) |
| [図45-5](../articles/45-rsop.md#figure-45-rsop-05) | Modeling の計算に使うものと使わないもの | [PNG](../images/45-rsop-05.png) |
| [図45-6](../articles/45-rsop.md#figure-45-rsop-06) | RSoP の取得に使う通信の経路 | [PNG](../images/45-rsop-06.png) |
| [図45-7](../articles/45-rsop.md#figure-45-rsop-08) | Enforced の有無で Winning GPO が入れ替わる | [PNG](../images/45-rsop-08.png) |
| [図45-8](../articles/45-rsop.md#figure-45-rsop-09) | ActivityID で追う1回のポリシー処理 | [PNG](../images/45-rsop-09.png) |

## 第46章　管理用テンプレートの仕組み

[本文](../articles/46-administrative-templates.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図46-1](../articles/46-administrative-templates.md#figure-46-administrative-templates-01) | 定義と設定ペイロードの分離 | [PNG](../images/46-administrative-templates-01.png) |
| [図46-2](../articles/46-administrative-templates.md#figure-46-administrative-templates-03) | 定義を更新したときに変わるものと変わらないもの | [PNG](../images/46-administrative-templates-03.png) |
| [図46-3](../articles/46-administrative-templates.md#figure-46-administrative-templates-04) | 定義の置き場所と設定の置き場所 | [PNG](../images/46-administrative-templates-04.png) |
| [図46-4](../articles/46-administrative-templates.md#figure-46-administrative-templates-06) | エディターが使う定義の参照先 | [PNG](../images/46-administrative-templates-06.png) |
| [図46-5](../articles/46-administrative-templates.md#figure-46-administrative-templates-07) | 定義の更新方法：上書きと組み立て直し | [PNG](../images/46-administrative-templates-07.png) |
| [図46-6](../articles/46-administrative-templates.md#figure-46-administrative-templates-02) | Central Store の管理境界 | [PNG](../images/46-administrative-templates-02.png) |
| [図46-7](../articles/46-administrative-templates.md#figure-46-administrative-templates-09) | 同じ設定が複数の場所に現れたときの結果 | [PNG](../images/46-administrative-templates-09.png) |
| [図46-8](../articles/46-administrative-templates.md#figure-46-administrative-templates-10) | 有効・無効・未構成で保存される内容 | [PNG](../images/46-administrative-templates-10.png) |
| [図46-9](../articles/46-administrative-templates.md#figure-46-administrative-templates-05) | ポリシー定義と Registry.pol の対応 | [PNG](../images/46-administrative-templates-05.png) |
| [図46-10](../articles/46-administrative-templates.md#figure-46-administrative-templates-08) | Registry.pol のファイル構造 | [PNG](../images/46-administrative-templates-08.png) |
| [図46-11](../articles/46-administrative-templates.md#figure-46-administrative-templates-11) | 管理用テンプレートの障害を調べる順序 | [PNG](../images/46-administrative-templates-11.png) |

## 第47章　セキュリティ設定拡張の仕組み

[本文](../articles/47-security-settings.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図47-1](../articles/47-security-settings.md#figure-47-security-settings-01) | テンプレートの取得から実効状態の構成まで | [PNG](../images/47-security-settings-01.png) |
| [図47-2](../articles/47-security-settings.md#figure-47-security-settings-04) | 編集拡張と CSE の分担 | [PNG](../images/47-security-settings-04.png) |
| [図47-3](../articles/47-security-settings.md#figure-47-security-settings-05) | セキュリティエンジンの4つのモード | [PNG](../images/47-security-settings-05.png) |
| [図47-4](../articles/47-security-settings.md#figure-47-security-settings-03) | GPO の競合で一覧が置き換わる例 | [PNG](../images/47-security-settings-03.png) |
| [図47-5](../articles/47-security-settings.md#figure-47-security-settings-07) | アカウントポリシーが効く範囲 | [PNG](../images/47-security-settings-07.png) |
| [図47-6](../articles/47-security-settings.md#figure-47-security-settings-08) | ユーザーに効く PSO の決まり方 | [PNG](../images/47-security-settings-08.png) |
| [図47-7](../articles/47-security-settings.md#figure-47-security-settings-09) | Restricted Groups の Members と Member Of | [PNG](../images/47-security-settings-09.png) |
| [図47-8](../articles/47-security-settings.md#figure-47-security-settings-10) | 基本監査と高度な監査の処理の違い | [PNG](../images/47-security-settings-10.png) |
| [図47-9](../articles/47-security-settings.md#figure-47-security-settings-11) | GPO が外れたあとに残る設定 | [PNG](../images/47-security-settings-11.png) |
| [図47-10](../articles/47-security-settings.md#figure-47-security-settings-06) | Security Settings の分野と処理する拡張 | [PNG](../images/47-security-settings-06.png) |
| [図47-11](../articles/47-security-settings.md#figure-47-security-settings-02) | GPO と OSConfig が同じ設定を管理する場合 | [PNG](../images/47-security-settings-02.png) |
| [図47-12](../articles/47-security-settings.md#figure-47-security-settings-12) | 設定が効かないときの切り分けの順序 | [PNG](../images/47-security-settings-12.png) |

## 第48章　グループポリシースクリプトの仕組み

[本文](../articles/48-scripts.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図48-1](../articles/48-scripts.md#figure-48-scripts-01) | 登録を届ける処理とコードを動かすイベント | [PNG](../images/48-scripts-01.png) |
| [図48-2](../articles/48-scripts.md#figure-48-scripts-03) | 4つのイベントと実行主体 | [PNG](../images/48-scripts-03.png) |
| [図48-3](../articles/48-scripts.md#figure-48-scripts-04) | スクリプト本体の置き場所 | [PNG](../images/48-scripts-04.png) |
| [図48-4](../articles/48-scripts.md#figure-48-scripts-05) | PowerShell を先に実行する設定と順序 | [PNG](../images/48-scripts-05.png) |
| [図48-5](../articles/48-scripts.md#figure-48-scripts-02) | ログオンスクリプトの開始遅延と実行時間 | [PNG](../images/48-scripts-02.png) |
| [図48-6](../articles/48-scripts.md#figure-48-scripts-06) | ログオンが遅いときの5つの待ち | [PNG](../images/48-scripts-06.png) |
| [図48-7](../articles/48-scripts.md#figure-48-scripts-08) | 実行ポリシーのスコープと優先順位 | [PNG](../images/48-scripts-08.png) |
| [図48-8](../articles/48-scripts.md#figure-48-scripts-09) | GPO を解除したときに戻るものと残るもの | [PNG](../images/48-scripts-09.png) |
| [図48-9](../articles/48-scripts.md#figure-48-scripts-07) | ランタイムの状態と Server 2025 の変更 | [PNG](../images/48-scripts-07.png) |
| [図48-10](../articles/48-scripts.md#figure-48-scripts-10) | スクリプトが動かないときの切り分けの順序 | [PNG](../images/48-scripts-10.png) |

## 第49章　グループポリシーによるソフトウェア配布の仕組み

[本文](../articles/49-software-installation.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図49-1](../articles/49-software-installation.md#figure-49-software-installation-01) | GPO の登録情報と MSI の配布元の分離 | [PNG](../images/49-software-installation-01.png) |
| [図49-2](../articles/49-software-installation.md#figure-49-software-installation-04) | Deploy Software で選べる項目 | [PNG](../images/49-software-installation-04.png) |
| [図49-3](../articles/49-software-installation.md#figure-49-software-installation-03) | ソフトウェアの割り当てと公開で導入が始まる時点 | [PNG](../images/49-software-installation-03.png) |
| [図49-4](../articles/49-software-installation.md#figure-49-software-installation-05) | 登録情報の保存場所 | [PNG](../images/49-software-installation-05.png) |
| [図49-5](../articles/49-software-installation.md#figure-49-software-installation-09) | 共有の Read を外した起動と戻した起動 | [PNG](../images/49-software-installation-09.png) |
| [図49-6](../articles/49-software-installation.md#figure-49-software-installation-10) | 導入のあとに残る配布元の情報 | [PNG](../images/49-software-installation-10.png) |
| [図49-7](../articles/49-software-installation.md#figure-49-software-installation-02) | バックグラウンド更新とフォアグラウンドでの導入 | [PNG](../images/49-software-installation-02.png) |
| [図49-8](../articles/49-software-installation.md#figure-49-software-installation-11) | 変更の適用に必要なログオンの回数 | [PNG](../images/49-software-installation-11.png) |
| [図49-9](../articles/49-software-installation.md#figure-49-software-installation-06) | MSI の階層と識別子 | [PNG](../images/49-software-installation-06.png) |
| [図49-10](../articles/49-software-installation.md#figure-49-software-installation-07) | アドバタイズされたショートカットから修復まで | [PNG](../images/49-software-installation-07.png) |
| [図49-11](../articles/49-software-installation.md#figure-49-software-installation-08) | トランザクションとロールバック | [PNG](../images/49-software-installation-08.png) |
| [図49-12](../articles/49-software-installation.md#figure-49-software-installation-12) | 障害を調べる順序と各段の記録 | [PNG](../images/49-software-installation-12.png) |

## 第50章　ソフトウェア制限と現行アプリケーション制御の仕組み

[本文](../articles/50-application-control.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図50-1](../articles/50-application-control.md#figure-50-application-control-04) | 配布されたコードが業務に使われるまで | [PNG](../images/50-application-control-04.png) |
| [図50-2](../articles/50-application-control.md#figure-50-application-control-05) | SRP・AppLocker・App Control の比較 | [PNG](../images/50-application-control-05.png) |
| [図50-3](../articles/50-application-control.md#figure-50-application-control-01) | デバイス全体の強制とユーザー別制御 | [PNG](../images/50-application-control-01.png) |
| [図50-4](../articles/50-application-control.md#figure-50-application-control-08) | AppLocker が規則を評価する仕組み | [PNG](../images/50-application-control-08.png) |
| [図50-5](../articles/50-application-control.md#figure-50-application-control-09) | 2つの GPO から決まる実効ポリシー | [PNG](../images/50-application-control-09.png) |
| [図50-6](../articles/50-application-control.md#figure-50-application-control-10) | AppLocker が1つのファイルを判定する順序 | [PNG](../images/50-application-control-10.png) |
| [図50-7](../articles/50-application-control.md#figure-50-application-control-11) | Help Desk だけに許可する2つの設計 | [PNG](../images/50-application-control-11.png) |
| [図50-8](../articles/50-application-control.md#figure-50-application-control-16) | 発行元条件の4つの要素とハッシュ条件 | [PNG](../images/50-application-control-16.png) |
| [図50-9](../articles/50-application-control.md#figure-50-application-control-02) | 監査から強制への切り替え条件 | [PNG](../images/50-application-control-02.png) |
| [図50-10](../articles/50-application-control.md#figure-50-application-control-03) | 旧 SRP の設定配布と実行時の評価 | [PNG](../images/50-application-control-03.png) |
| [図50-11](../articles/50-application-control.md#figure-50-application-control-18) | ショートカットを開くときの SRP の検査点 | [PNG](../images/50-application-control-18.png) |
| [図50-12](../articles/50-application-control.md#figure-50-application-control-07) | 旧 SRP の規則の種類と優先順位 | [PNG](../images/50-application-control-07.png) |
| [図50-13](../articles/50-application-control.md#figure-50-application-control-12) | App Control のポリシー形式と配布の経路 | [PNG](../images/50-application-control-12.png) |
| [図50-14](../articles/50-application-control.md#figure-50-application-control-13) | 基本ポリシーと補助ポリシーの合成 | [PNG](../images/50-application-control-13.png) |
| [図50-15](../articles/50-application-control.md#figure-50-application-control-14) | スクリプトのホストごとの強制点 | [PNG](../images/50-application-control-14.png) |
| [図50-16](../articles/50-application-control.md#figure-50-application-control-15) | 監査と強制で記録されるイベント | [PNG](../images/50-application-control-15.png) |
| [図50-17](../articles/50-application-control.md#figure-50-application-control-06) | SRP の確認の三段階と OS ごとの結果 | [PNG](../images/50-application-control-06.png) |
| [図50-18](../articles/50-application-control.md#figure-50-application-control-17) | ログごとの主なイベント ID | [PNG](../images/50-application-control-17.png) |

## 第51章　フォルダーリダイレクトの仕組み

[本文](../articles/51-folder-redirection.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図51-1](../articles/51-folder-redirection.md#figure-51-folder-redirection-03) | アプリが共有のファイルを開くまでの経路 | [PNG](../images/51-folder-redirection-03.png) |
| [図51-2](../articles/51-folder-redirection.md#figure-51-folder-redirection-01) | パス方針とファイル・キャッシュの分離 | [PNG](../images/51-folder-redirection-01.png) |
| [図51-3](../articles/51-folder-redirection.md#figure-51-folder-redirection-04) | 保存先の決め方の3つの選択 | [PNG](../images/51-folder-redirection-04.png) |
| [図51-4](../articles/51-folder-redirection.md#figure-51-folder-redirection-05) | CSE が方針を処理する5つの段階 | [PNG](../images/51-folder-redirection-05.png) |
| [図51-5](../articles/51-folder-redirection.md#figure-51-folder-redirection-06) | 切り替わるまでの3回のサインイン | [PNG](../images/51-folder-redirection-06.png) |
| [図51-6](../articles/51-folder-redirection.md#figure-51-folder-redirection-07) | 共有ルートの権限と継承 | [PNG](../images/51-folder-redirection-07.png) |
| [図51-7](../articles/51-folder-redirection.md#figure-51-folder-redirection-02) | 移動と方針削除のデータの動き | [PNG](../images/51-folder-redirection-02.png) |
| [図51-8](../articles/51-folder-redirection.md#figure-51-folder-redirection-08) | オフライン編集から競合の解決まで | [PNG](../images/51-folder-redirection-08.png) |
| [図51-9](../articles/51-folder-redirection.md#figure-51-folder-redirection-14) | アプリがパスを得る2つの方法 | [PNG](../images/51-folder-redirection-14.png) |
| [図51-10](../articles/51-folder-redirection.md#figure-51-folder-redirection-09) | DFS のターゲットが1つの場合と複数の場合 | [PNG](../images/51-folder-redirection-09.png) |
| [図51-11](../articles/51-folder-redirection.md#figure-51-folder-redirection-10) | 主コンピューターの判定 | [PNG](../images/51-folder-redirection-10.png) |
| [図51-12](../articles/51-folder-redirection.md#figure-51-folder-redirection-11) | 共有から OneDrive の KFM へ移す順序 | [PNG](../images/51-folder-redirection-11.png) |
| [図51-13](../articles/51-folder-redirection.md#figure-51-folder-redirection-12) | リダイレクトの各段階と観測点 | [PNG](../images/51-folder-redirection-12.png) |
| [図51-14](../articles/51-folder-redirection.md#figure-51-folder-redirection-13) | 管理者が作ったフォルダーと CSE が作ったフォルダー | [PNG](../images/51-folder-redirection-13.png) |

## 第52章　IPsec ポリシーと接続セキュリティ規則の仕組み

[本文](../articles/52-ipsec-policy.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図52-1](../articles/52-ipsec-policy.md#figure-52-ipsec-policy-05) | IPsec 通信が成立するまでの道筋と止まる場所 | [PNG](../images/52-ipsec-policy-05.png) |
| [図52-2](../articles/52-ipsec-policy.md#figure-52-ipsec-policy-06) | 端末の規則を置く3つのストア | [PNG](../images/52-ipsec-policy-06.png) |
| [図52-3](../articles/52-ipsec-policy.md#figure-52-ipsec-policy-07) | メインモードとクイックモード | [PNG](../images/52-ipsec-policy-07.png) |
| [図52-4](../articles/52-ipsec-policy.md#figure-52-ipsec-policy-08) | DC との通信を必須にしたときの循環依存 | [PNG](../images/52-ipsec-policy-08.png) |
| [図52-5](../articles/52-ipsec-policy.md#figure-52-ipsec-policy-09) | 方向ごとの SA と SPI、ESP パケット | [PNG](../images/52-ipsec-policy-09.png) |
| [図52-6](../articles/52-ipsec-policy.md#figure-52-ipsec-policy-02) | 通信保護とアプリケーション許可 | [PNG](../images/52-ipsec-policy-02.png) |
| [図52-7](../articles/52-ipsec-policy.md#figure-52-ipsec-policy-10) | 保護を要求する場合と必須にする場合 | [PNG](../images/52-ipsec-policy-10.png) |
| [図52-8](../articles/52-ipsec-policy.md#figure-52-ipsec-policy-11) | ドメイン隔離とサーバー隔離の範囲 | [PNG](../images/52-ipsec-policy-11.png) |
| [図52-9](../articles/52-ipsec-policy.md#figure-52-ipsec-policy-01) | 方針の経路と、SA を作る経路 | [PNG](../images/52-ipsec-policy-01.png) |
| [図52-10](../articles/52-ipsec-policy.md#figure-52-ipsec-policy-03) | 旧 IPsec ポリシーの参照と端末での反映 | [PNG](../images/52-ipsec-policy-03.png) |
| [図52-11](../articles/52-ipsec-policy.md#figure-52-ipsec-policy-12) | 障害の切り分けの順序 | [PNG](../images/52-ipsec-policy-12.png) |

## 第53章　無線ネットワークポリシーの仕組み

[本文](../articles/53-wireless-policy.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図53-1](../articles/53-wireless-policy.md#figure-53-wireless-policy-04) | SSID だけでは接続先を確かめられない | [PNG](../images/53-wireless-policy-04.png) |
| [図53-2](../articles/53-wireless-policy.md#figure-53-wireless-policy-05) | 端末に届く3つのもの | [PNG](../images/53-wireless-policy-05.png) |
| [図53-3](../articles/53-wireless-policy.md#figure-53-wireless-policy-03) | 無線 GPO の編集・端末への反映・接続時の認証 | [PNG](../images/53-wireless-policy-03.png) |
| [図53-4](../articles/53-wireless-policy.md#figure-53-wireless-policy-01) | EAP の相手と RADIUS 中継 | [PNG](../images/53-wireless-policy-01.png) |
| [図53-5](../articles/53-wireless-policy.md#figure-53-wireless-policy-06) | NPS が要求を判定する順序 | [PNG](../images/53-wireless-policy-06.png) |
| [図53-6](../articles/53-wireless-policy.md#figure-53-wireless-policy-07) | EAP-TLS で互いに確かめるもの | [PNG](../images/53-wireless-policy-07.png) |
| [図53-7](../articles/53-wireless-policy.md#figure-53-wireless-policy-08) | 選べる EAP 方式と、NPS の一覧にある方式 | [PNG](../images/53-wireless-policy-08.png) |
| [図53-8](../articles/53-wireless-policy.md#figure-53-wireless-policy-09) | サインインの前後で変わる認証の主体 | [PNG](../images/53-wireless-policy-09.png) |
| [図53-9](../articles/53-wireless-policy.md#figure-53-wireless-policy-10) | Windows 11 がサーバー証明書を信頼する条件 | [PNG](../images/53-wireless-policy-10.png) |
| [図53-10](../articles/53-wireless-policy.md#figure-53-wireless-policy-11) | 無線認証で使う通信の経路 | [PNG](../images/53-wireless-policy-11.png) |
| [図53-11](../articles/53-wireless-policy.md#figure-53-wireless-policy-02) | 信頼の準備と認証の段階 | [PNG](../images/53-wireless-policy-02.png) |

## 第54章　旧 IE Maintenance と現行ブラウザーポリシーの仕組み

[本文](../articles/54-browser-policy.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図54-1](../articles/54-browser-policy.md#figure-54-browser-policy-04) | IEM と ADMX ポリシーの仕組みの違い | [PNG](../images/54-browser-policy-04.png) |
| [図54-2](../articles/54-browser-policy.md#figure-54-browser-policy-01) | Edge の編集定義と実効ポリシー | [PNG](../images/54-browser-policy-01.png) |
| [図54-3](../articles/54-browser-policy.md#figure-54-browser-policy-05) | edge://policy の1行の読み方 | [PNG](../images/54-browser-policy-05.png) |
| [図54-4](../articles/54-browser-policy.md#figure-54-browser-policy-07) | コンピューター、Windows ユーザー、Edge プロファイルの関係 | [PNG](../images/54-browser-policy-07.png) |
| [図54-5](../articles/54-browser-policy.md#figure-54-browser-policy-02) | 通常 Web と IE モードの限定的な分岐 | [PNG](../images/54-browser-policy-02.png) |
| [図54-6](../articles/54-browser-policy.md#figure-54-browser-policy-11) | 旧 IEM の項目を要件から現行の設定へ | [PNG](../images/54-browser-policy-11.png) |
| [図54-7](../articles/54-browser-policy.md#figure-54-browser-policy-03) | 旧 IEM の編集データとクライアントでの反映 | [PNG](../images/54-browser-policy-03.png) |
| [図54-8](../articles/54-browser-policy.md#figure-54-browser-policy-10) | IE モードのサイトリストの優先順位 | [PNG](../images/54-browser-policy-10.png) |
| [図54-9](../articles/54-browser-policy.md#figure-54-browser-policy-12) | 障害の切り分けの順序 | [PNG](../images/54-browser-policy-12.png) |

## 第55章　旧 RIS と現行ネットワーク展開の仕組み

[本文](../articles/55-network-deployment.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図55-1](../articles/55-network-deployment.md#figure-55-network-deployment-04) | 旧 RIS から現在へ受け継ぐ段階 | [PNG](../images/55-network-deployment-04.png) |
| [図55-2](../articles/55-network-deployment.md#figure-55-network-deployment-01) | ネットワークブートと OS 展開 | [PNG](../images/55-network-deployment-01.png) |
| [図55-3](../articles/55-network-deployment.md#figure-55-network-deployment-06) | ブートイメージとインストールイメージの違い | [PNG](../images/55-network-deployment-06.png) |
| [図55-4](../articles/55-network-deployment.md#figure-55-network-deployment-09) | WDS を使う PXE と WDS を使わない PXE | [PNG](../images/55-network-deployment-09.png) |
| [図55-5](../articles/55-network-deployment.md#figure-55-network-deployment-10) | MDT 退役後の移行先は工程ごとに選ぶ | [PNG](../images/55-network-deployment-10.png) |
| [図55-6](../articles/55-network-deployment.md#figure-55-network-deployment-11) | PXE 起動で端末が交わす通信 | [PNG](../images/55-network-deployment-11.png) |
| [図55-7](../articles/55-network-deployment.md#figure-55-network-deployment-05) | 旧 RIS で AD DS・SYSVOL・RIS サーバーが持つもの | [PNG](../images/55-network-deployment-05.png) |
| [図55-8](../articles/55-network-deployment.md#figure-55-network-deployment-03) | 旧 RIS の選択画面・ポリシー・セットアップ | [PNG](../images/55-network-deployment-03.png) |
| [図55-9](../articles/55-network-deployment.md#figure-55-network-deployment-08) | hands-free 展開の応答ファイルが漏れる経路 | [PNG](../images/55-network-deployment-08.png) |
| [図55-10](../articles/55-network-deployment.md#figure-55-network-deployment-02) | 2026年の異なる変更 | [PNG](../images/55-network-deployment-02.png) |
| [図55-11](../articles/55-network-deployment.md#figure-55-network-deployment-12) | ネットワーク展開の障害を段階で切り分ける | [PNG](../images/55-network-deployment-12.png) |

## 第56章　Group Policy Preferences と MDM 併用の仕組み

[本文](../articles/56-group-policy-preferences.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図56-1](../articles/56-group-policy-preferences.md#figure-56-group-policy-preferences-01) | ポリシー・基本設定・MDM の書き込み先と解除後の差 | [PNG](../images/56-group-policy-preferences-01.png) |
| [図56-2](../articles/56-group-policy-preferences.md#figure-56-group-policy-preferences-07) | GPP の SYSVOL 保存から CSE 処理・項目適用・ログ記録までの全体像 | [PNG](../images/56-group-policy-preferences-07.png) |
| [図56-3](../articles/56-group-policy-preferences.md#figure-56-group-policy-preferences-02) | GPO のリンクを外した後に残る値と消える値 | [PNG](../images/56-group-policy-preferences-02.png) |
| [図56-4](../articles/56-group-policy-preferences.md#figure-56-group-policy-preferences-03) | 基本設定の4つのアクションと撤去のオプション | [PNG](../images/56-group-policy-preferences-03.png) |
| [図56-5](../articles/56-group-policy-preferences.md#figure-56-group-policy-preferences-04) | WMI フィルターとアイテム レベルのターゲット設定 | [PNG](../images/56-group-policy-preferences-04.png) |
| [図56-6](../articles/56-group-policy-preferences.md#figure-56-group-policy-preferences-08) | アイテム レベルのターゲット評価と共通オプションの処理分岐 | [PNG](../images/56-group-policy-preferences-08.png) |
| [図56-7](../articles/56-group-policy-preferences.md#figure-56-group-policy-preferences-05) | GPO と Intune で同じ設定を構成したときの優先 | [PNG](../images/56-group-policy-preferences-05.png) |
| [図56-8](../articles/56-group-policy-preferences.md#figure-56-group-policy-preferences-06) | cpassword が SYSVOL の XML から読まれる経路 | [PNG](../images/56-group-policy-preferences-06.png) |

## 第57章　Active Directory Certificate Services の仕組み

[本文](../articles/57-certificate-services.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図57-1](../articles/57-certificate-services.md#figure-57-certificate-services-09) | 証明書による認証が成り立つ5つの判断 | [PNG](../images/57-certificate-services-09.png) |
| [図57-2](../articles/57-certificate-services.md#figure-57-certificate-services-04) | CA、申請者、検証する側、失効情報の公開先の関係 | [PNG](../images/57-certificate-services-04.png) |
| [図57-3](../articles/57-certificate-services.md#figure-57-certificate-services-11) | 発行に必要な3つの独立した ACL 条件 | [PNG](../images/57-certificate-services-11.png) |
| [図57-4](../articles/57-certificate-services.md#figure-57-certificate-services-10) | 本人申請の流れ：クライアントと CA の分担 | [PNG](../images/57-certificate-services-10.png) |
| [図57-5](../articles/57-certificate-services.md#figure-57-certificate-services-08) | Web 登録で CA の種類によって変わる処理 | [PNG](../images/57-certificate-services-08.png) |
| [図57-6](../articles/57-certificate-services.md#figure-57-certificate-services-06) | 直接登録と HTTPS 経由の登録で異なる接続先 | [PNG](../images/57-certificate-services-06.png) |
| [図57-7](../articles/57-certificate-services.md#figure-57-certificate-services-07) | 本人が申請する場合と登録エージェントが署名する場合 | [PNG](../images/57-certificate-services-07.png) |
| [図57-8](../articles/57-certificate-services.md#figure-57-certificate-services-16) | オフライン Root の署名済みファイルの公開 | [PNG](../images/57-certificate-services-16.png) |
| [図57-9](../articles/57-certificate-services.md#figure-57-certificate-services-03) | 署名階層と失効情報の取得 | [PNG](../images/57-certificate-services-03.png) |
| [図57-10](../articles/57-certificate-services.md#figure-57-certificate-services-13) | 失効が検証する側に伝わるまでの5つの段階 | [PNG](../images/57-certificate-services-13.png) |
| [図57-11](../articles/57-certificate-services.md#figure-57-certificate-services-14) | ベース CRL とデルタ CRL の組み合わせ | [PNG](../images/57-certificate-services-14.png) |
| [図57-12](../articles/57-certificate-services.md#figure-57-certificate-services-15) | Online Responder が失効状態を答える流れ | [PNG](../images/57-certificate-services-15.png) |
| [図57-13](../articles/57-certificate-services.md#figure-57-certificate-services-18) | 証明書に書かれた取得先は発行時の設定のまま残る | [PNG](../images/57-certificate-services-18.png) |
| [図57-14](../articles/57-certificate-services.md#figure-57-certificate-services-19) | 鍵のアーカイブと回復の流れ | [PNG](../images/57-certificate-services-19.png) |
| [図57-15](../articles/57-certificate-services.md#figure-57-certificate-services-01) | 発行経路と秘密鍵の所有境界 | [PNG](../images/57-certificate-services-01.png) |
| [図57-16](../articles/57-certificate-services.md#figure-57-certificate-services-05) | CA エンジンとポリシーモジュール、終了モジュール | [PNG](../images/57-certificate-services-05.png) |
| [図57-17](../articles/57-certificate-services.md#figure-57-certificate-services-17) | PKI の共通設定を置く AD DS のコンテナー | [PNG](../images/57-certificate-services-17.png) |
| [図57-18](../articles/57-certificate-services.md#figure-57-certificate-services-02) | 申請の状態と失効情報の公開までの流れ | [PNG](../images/57-certificate-services-02.png) |
| [図57-19](../articles/57-certificate-services.md#figure-57-certificate-services-20) | 証明書が使えないときに調べる段階と記録 | [PNG](../images/57-certificate-services-20.png) |

## 第58章　証明書と AD アカウントの強いマッピングの仕組み

[本文](../articles/58-certificate-account-mapping.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図58-1](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-03) | 信頼とアカウントの2つの判断で主体が決まり、認可が続く | [PNG](../images/58-certificate-account-mapping-03.png) |
| [図58-2](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-01) | PKINIT と証明書 S4U の経路 | [PNG](../images/58-certificate-account-mapping-01.png) |
| [図58-3](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-05) | KDC が候補アカウントを探す順序 | [PNG](../images/58-certificate-account-mapping-05.png) |
| [図58-4](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-06) | 弱い対応付けと強い対応付けの分類 | [PNG](../images/58-certificate-account-mapping-06.png) |
| [図58-5](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-02) | 発行時 SID と認証時 SID の比較 | [PNG](../images/58-certificate-account-mapping-02.png) |
| [図58-6](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-07) | SID 拡張の構造 | [PNG](../images/58-certificate-account-mapping-07.png) |
| [図58-7](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-08) | CA が SID 拡張を加える条件 | [PNG](../images/58-certificate-account-mapping-08.png) |
| [図58-8](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-09) | KDC が証明書を結び付ける判定の流れ | [PNG](../images/58-certificate-account-mapping-09.png) |
| [図58-9](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-10) | 複数値属性への追加・削除・置換 | [PNG](../images/58-certificate-account-mapping-10.png) |
| [図58-10](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-11) | 表示された Issuer と Serial から登録値へ | [PNG](../images/58-certificate-account-mapping-11.png) |
| [図58-11](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-12) | Thumbprint・公開鍵ハッシュ・SKI の違い | [PNG](../images/58-certificate-account-mapping-12.png) |
| [図58-12](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-18) | Schannel の CertificateMappingMethods の既定値 | [PNG](../images/58-certificate-account-mapping-18.png) |
| [図58-13](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-14) | だれがだれの証明書を何のために調べるか | [PNG](../images/58-certificate-account-mapping-14.png) |
| [図58-14](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-15) | 同じ名前で作り直したアカウントの SID | [PNG](../images/58-certificate-account-mapping-15.png) |
| [図58-15](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-04) | 強い対応付けがないときの KDC の判定（互換モードは2025年9月より前の動作） | [PNG](../images/58-certificate-account-mapping-04.png) |
| [図58-16](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-17) | KB5014754 の主な時点 | [PNG](../images/58-certificate-account-mapping-17.png) |
| [図58-17](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-13) | Key Trust が信頼の根拠にするもの | [PNG](../images/58-certificate-account-mapping-13.png) |
| [図58-18](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-16) | 対応付けの失敗で記録が残る場所 | [PNG](../images/58-certificate-account-mapping-16.png) |
| [図58-19](../articles/58-certificate-account-mapping.md#figure-58-certificate-account-mapping-19) | 読み取りだけで進める診断の順序 | [PNG](../images/58-certificate-account-mapping-19.png) |

## 第59章　パスワードレス認証と公開鍵資格情報の仕組み

[本文](../articles/59-passwordless-public-key-auth.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図59-1](../articles/59-passwordless-public-key-auth.md#figure-59-passwordless-public-key-auth-01) | パスワード認証と公開鍵認証の検証対象の違い | [PNG](../images/59-passwordless-public-key-auth-01.png) |
| [図59-2](../articles/59-passwordless-public-key-auth.md#figure-59-passwordless-public-key-auth-03) | PKINIT 初期認証（AS 交換）の署名検証と鍵合意の流れ | [PNG](../images/59-passwordless-public-key-auth-03.png) |
| [図59-3](../articles/59-passwordless-public-key-auth.md#figure-59-passwordless-public-key-auth-04) | スマートカード ログオンの 4つの成立条件 | [PNG](../images/59-passwordless-public-key-auth-04.png) |
| [図59-4](../articles/59-passwordless-public-key-auth.md#figure-59-passwordless-public-key-auth-05) | Windows Hello for Business の Key Trust と msDS-KeyCredentialLink の権限境界 | [PNG](../images/59-passwordless-public-key-auth-05.png) |
| [図59-5](../articles/59-passwordless-public-key-auth.md#figure-59-passwordless-public-key-auth-06) | Cloud Kerberos Trust による WHfB と FIDO2 のオンプレミス認証 | [PNG](../images/59-passwordless-public-key-auth-06.png) |
| [図59-6](../articles/59-passwordless-public-key-auth.md#figure-59-passwordless-public-key-auth-07) | PAC_CREDENTIAL_INFO による NTLM・DPAPI 互換と SCRIL の影響 | [PNG](../images/59-passwordless-public-key-auth-07.png) |
| [図59-7](../articles/59-passwordless-public-key-auth.md#figure-59-passwordless-public-key-auth-08) | KEY_CREDENTIAL バイナリ構造（MS-ADTS 2.2.20）の主要エントリ | [PNG](../images/59-passwordless-public-key-auth-08.png) |
| [図59-8](../articles/59-passwordless-public-key-auth.md#figure-59-passwordless-public-key-auth-09) | PKINIT 鍵配送方式（DH 対 RSA）と PKINIT Freshness（RFC 8070） | [PNG](../images/59-passwordless-public-key-auth-09.png) |
| [図59-9](../articles/59-passwordless-public-key-auth.md#figure-59-passwordless-public-key-auth-10) | Authentication Mechanism Assurance（AMA）による OID から PAC SID への変換 | [PNG](../images/59-passwordless-public-key-auth-10.png) |
| [図59-10](../articles/59-passwordless-public-key-auth.md#figure-59-passwordless-public-key-auth-11) | SCRIL（UF_SMARTCARD_REQUIRED）と NT ハッシュの自動更新 | [PNG](../images/59-passwordless-public-key-auth-11.png) |
| [図59-11](../articles/59-passwordless-public-key-auth.md#figure-59-passwordless-public-key-auth-12) | 実機確認環境の構成と役割分担 | [PNG](../images/59-passwordless-public-key-auth-12.png) |

## 第60章　特権アクセスの保護の仕組み

[本文](../articles/60-privileged-access.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図60-1](../articles/60-privileged-access.md#figure-60-privileged-access-04) | Tier 境界と特権アクセス保護コンポーネントの対応 | [PNG](../images/60-privileged-access-04.png) |
| [図60-2](../articles/60-privileged-access.md#figure-60-privileged-access-18) | 管理者グループの外にあるコントロール プレーンへの能力 | [PNG](../images/60-privileged-access-18.png) |
| [図60-3](../articles/60-privileged-access.md#figure-60-privileged-access-01) | クリーンソースとコントロール プレーンへの管理経路 | [PNG](../images/60-privileged-access-01.png) |
| [図60-4](../articles/60-privileged-access.md#figure-60-privileged-access-05) | クリーンソースの原則と依存先 | [PNG](../images/60-privileged-access-05.png) |
| [図60-5](../articles/60-privileged-access.md#figure-60-privileged-access-06) | PAW で使うもの・混ぜないもの | [PNG](../images/60-privileged-access-06.png) |
| [図60-6](../articles/60-privileged-access.md#figure-60-privileged-access-07) | 期限付きの所属と TGT・トークンの寿命 | [PNG](../images/60-privileged-access-07.png) |
| [図60-7](../articles/60-privileged-access.md#figure-60-privileged-access-08) | JEA エンドポイントの仕組み | [PNG](../images/60-privileged-access-08.png) |
| [図60-8](../articles/60-privileged-access.md#figure-60-privileged-access-09) | 管理操作を制限する4つの仕組み | [PNG](../images/60-privileged-access-09.png) |
| [図60-9](../articles/60-privileged-access.md#figure-60-privileged-access-19) | Protected Users の制限が効く場所 | [PNG](../images/60-privileged-access-19.png) |

## 第61章　Windows LAPS の仕組み

[本文](../articles/61-windows-laps.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図61-1](../articles/61-windows-laps.md#figure-61-windows-laps-01) | パスワードの使い回しとデバイスごとの管理 | [PNG](../images/61-windows-laps-01.png) |
| [図61-2](../articles/61-windows-laps.md#figure-61-windows-laps-02) | どの実装がパスワードを管理するか | [PNG](../images/61-windows-laps-02.png) |
| [図61-3](../articles/61-windows-laps.md#figure-61-windows-laps-03) | LAPS の保存先の二者択一 | [PNG](../images/61-windows-laps-03.png) |
| [図61-4](../articles/61-windows-laps.md#figure-61-windows-laps-04) | 期限管理、属性読取、復号の別能力 | [PNG](../images/61-windows-laps-04.png) |
| [図61-5](../articles/61-windows-laps.md#figure-61-windows-laps-05) | 復号主体は暗号化した時点で決まる | [PNG](../images/61-windows-laps-05.png) |
| [図61-6](../articles/61-windows-laps.md#figure-61-windows-laps-06) | パスワード更新の処理の流れと確かめる記録 | [PNG](../images/61-windows-laps-06.png) |
| [図61-7](../articles/61-windows-laps.md#figure-61-windows-laps-07) | DSRM のパスワードを取得する2つの経路 | [PNG](../images/61-windows-laps-07.png) |
| [図61-8](../articles/61-windows-laps.md#figure-61-windows-laps-08) | 通信路・ACL・暗号化の3つの層 | [PNG](../images/61-windows-laps-08.png) |
| [図61-9](../articles/61-windows-laps.md#figure-61-windows-laps-09) | 事後認証のリセットの流れ | [PNG](../images/61-windows-laps-09.png) |
| [図61-10](../articles/61-windows-laps.md#figure-61-windows-laps-10) | OS の巻き戻しの検出 | [PNG](../images/61-windows-laps-10.png) |

## 第62章　Active Directory への攻撃経路と検知

[本文](../articles/62-security-attacks-defense-tier-model.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図62-1](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-05) | 端末の侵害がコントロール プレーンの侵害になる経路 | [PNG](../images/62-security-attacks-defense-tier-model-05.png) |
| [図62-2](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-06) | DC を制御できる DC 以外の対象 | [PNG](../images/62-security-attacks-defense-tier-model-06.png) |
| [図62-3](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-01) | 資格情報と変更権限からコントロール プレーンへ到達する経路 | [PNG](../images/62-security-attacks-defense-tier-model-01.png) |
| [図62-4](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-31) | 攻撃の流れと本章が扱う範囲 | [PNG](../images/62-security-attacks-defense-tier-model-31.png) |
| [図62-5](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-02) | 複数の観測点を相関して調査と回復へつなぐ流れ | [PNG](../images/62-security-attacks-defense-tier-model-02.png) |
| [図62-6](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-04) | ディレクトリのアクセス記録と変更記録 | [PNG](../images/62-security-attacks-defense-tier-model-04.png) |
| [図62-7](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-17) | 検知から封じ込めまでの段階と、それぞれの条件 | [PNG](../images/62-security-attacks-defense-tier-model-17.png) |
| [図62-8](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-27) | 侵害の広がりに応じた封じ込めとフォレスト回復の境界 | [PNG](../images/62-security-attacks-defense-tier-model-27.png) |
| [図62-9](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-28) | BloodHound の攻撃経路グラフと PingCastle のリスク評価の役割分担 | [PNG](../images/62-security-attacks-defense-tier-model-28.png) |
| [図62-10](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-60) | 探索とはどういう攻撃か | [PNG](../images/62-security-attacks-defense-tier-model-60.png) |
| [図62-11](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-62) | パスワード スプレーとはどういう攻撃か | [PNG](../images/62-security-attacks-defense-tier-model-62.png) |
| [図62-12](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-20) | パスワードスプレーが単一アカウントの検知を避ける仕組み | [PNG](../images/62-security-attacks-defense-tier-model-20.png) |
| [図62-13](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-42) | Pass-the-Hash とはどういう攻撃か | [PNG](../images/62-security-attacks-defense-tier-model-42.png) |
| [図62-14](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-44) | Pass-the-Ticket とはどういう攻撃か | [PNG](../images/62-security-attacks-defense-tier-model-44.png) |
| [図62-15](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-12) | Protected Users に加えたときの変化 | [PNG](../images/62-security-attacks-defense-tier-model-12.png) |
| [図62-16](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-46) | Kerberoasting とはどういう攻撃か | [PNG](../images/62-security-attacks-defense-tier-model-46.png) |
| [図62-17](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-07) | Kerberoasting と AS-REP roasting の流れ | [PNG](../images/62-security-attacks-defense-tier-model-07.png) |
| [図62-18](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-19) | KDC の RC4 関連の変更の段階 | [PNG](../images/62-security-attacks-defense-tier-model-19.png) |
| [図62-19](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-21) | 4769の暗号の欄を決める申告・設定・鍵 | [PNG](../images/62-security-attacks-defense-tier-model-21.png) |
| [図62-20](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-13) | Golden Ticket と Silver Ticket が狙う鍵 | [PNG](../images/62-security-attacks-defense-tier-model-13.png) |
| [図62-21](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-48) | Golden Ticket とはどういう攻撃か | [PNG](../images/62-security-attacks-defense-tier-model-48.png) |
| [図62-22](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-50) | Silver Ticket とはどういう攻撃か | [PNG](../images/62-security-attacks-defense-tier-model-50.png) |
| [図62-23](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-51) | Silver Ticket を見つける手掛かり：DC に要求のないチケットで、サーバーにログオンがある | [PNG](../images/62-security-attacks-defense-tier-model-51.png) |
| [図62-24](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-14) | krbtgt のパスワードを2回リセットする手順 | [PNG](../images/62-security-attacks-defense-tier-model-14.png) |
| [図62-25](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-58) | 強制認証と NTLM リレーとはどういう攻撃か | [PNG](../images/62-security-attacks-defense-tier-model-58.png) |
| [図62-26](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-08) | NTLM リレーで認証交換が中継される流れ | [PNG](../images/62-security-attacks-defense-tier-model-08.png) |
| [図62-27](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-29) | 強制認証から AD CS Web 登録（ESC8）を経由してコントロール プレーンに至る経路と遮断点 | [PNG](../images/62-security-attacks-defense-tier-model-29.png) |
| [図62-28](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-30) | 特権グループ外の変更権限の連鎖と AdminSDHolder による ACL 上書き | [PNG](../images/62-security-attacks-defense-tier-model-30.png) |
| [図62-29](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-15) | Kerberos 委任の3つの方式と設定の場所 | [PNG](../images/62-security-attacks-defense-tier-model-15.png) |
| [図62-30](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-56) | RBCD の書き換えとはどういう攻撃か | [PNG](../images/62-security-attacks-defense-tier-model-56.png) |
| [図62-31](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-52) | DCSync とはどういう攻撃か | [PNG](../images/62-security-attacks-defense-tier-model-52.png) |
| [図62-32](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-09) | DCSync が複製の API で秘密を取得する流れ | [PNG](../images/62-security-attacks-defense-tier-model-09.png) |
| [図62-33](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-16) | 証明書の発行と認証は別の条件で決まる | [PNG](../images/62-security-attacks-defense-tier-model-16.png) |
| [図62-34](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-22) | 強いマッピングが保護する処理と保護の外 | [PNG](../images/62-security-attacks-defense-tier-model-22.png) |
| [図62-35](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-54) | Shadow Credentials とはどういう攻撃か | [PNG](../images/62-security-attacks-defense-tier-model-54.png) |
| [図62-36](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-23) | dMSA の移行元リンクの修正前と修正後 | [PNG](../images/62-security-attacks-defense-tier-model-23.png) |
| [図62-37](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-24) | オンプレミスとクラウドをつなぐ経路と、回復の2つの半分 | [PNG](../images/62-security-attacks-defense-tier-model-24.png) |
| [図62-38](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-32) | 列挙とパスワード スプレーの流れと検知の余地 | [PNG](../images/62-security-attacks-defense-tier-model-32.png) |
| [図62-39](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-61) | 探索を見つける手掛かり：ふつうの端末が出さない、広い検索 | [PNG](../images/62-security-attacks-defense-tier-model-61.png) |
| [図62-40](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-63) | パスワード スプレーを見つける手掛かり：1つの送信元から、多数のアカウントに少しずつ | [PNG](../images/62-security-attacks-defense-tier-model-63.png) |
| [図62-41](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-39) | Pass-the-Hash の流れと検知の余地 | [PNG](../images/62-security-attacks-defense-tier-model-39.png) |
| [図62-42](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-43) | Pass-the-Hash を見つける手掛かり：あるはずの記録がない | [PNG](../images/62-security-attacks-defense-tier-model-43.png) |
| [図62-43](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-40) | Pass-the-Ticket の流れと検知の余地 | [PNG](../images/62-security-attacks-defense-tier-model-40.png) |
| [図62-44](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-45) | Pass-the-Ticket を見つける手掛かり：チケットを受け取った端末と、使った端末が違う | [PNG](../images/62-security-attacks-defense-tier-model-45.png) |
| [図62-45](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-34) | Kerberoasting の流れと検知の余地 | [PNG](../images/62-security-attacks-defense-tier-model-34.png) |
| [図62-46](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-47) | Kerberoasting を見つける手掛かり：使わないサービスのチケットを、まとめて求める | [PNG](../images/62-security-attacks-defense-tier-model-47.png) |
| [図62-47](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-41) | Golden Ticket の流れと検知の余地 | [PNG](../images/62-security-attacks-defense-tier-model-41.png) |
| [図62-48](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-49) | Golden Ticket を見つける手掛かり：発行の記録がない TGT が使われる | [PNG](../images/62-security-attacks-defense-tier-model-49.png) |
| [図62-49](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-35) | RBCD の書き換えの流れと検知の余地 | [PNG](../images/62-security-attacks-defense-tier-model-35.png) |
| [図62-50](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-57) | RBCD の書き換えを見つける手掛かり：作られたばかりのアカウントが、代理を許される | [PNG](../images/62-security-attacks-defense-tier-model-57.png) |
| [図62-51](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-36) | 強制認証から NTLM リレーへの流れと検知の余地 | [PNG](../images/62-security-attacks-defense-tier-model-36.png) |
| [図62-52](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-59) | 強制認証と NTLM リレーを見つける手掛かり：DC の認証が、DC でない所から届く | [PNG](../images/62-security-attacks-defense-tier-model-59.png) |
| [図62-53](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-37) | Shadow Credentials の流れと検知の余地 | [PNG](../images/62-security-attacks-defense-tier-model-37.png) |
| [図62-54](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-55) | Shadow Credentials を見つける手掛かり：鍵を登録するはずのない主体が、鍵を書く | [PNG](../images/62-security-attacks-defense-tier-model-55.png) |
| [図62-55](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-38) | DCSync の流れと検知の余地 | [PNG](../images/62-security-attacks-defense-tier-model-38.png) |
| [図62-56](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-53) | DCSync を見つける手掛かり：DC でない相手が、複製を求める | [PNG](../images/62-security-attacks-defense-tier-model-53.png) |
| [図62-57](../articles/62-security-attacks-defense-tier-model.md#figure-62-security-attacks-defense-tier-model-26) | MDI・MDE のアラートから、端末と DC の記録を同じ時刻でたどる調査手順 | [PNG](../images/62-security-attacks-defense-tier-model-26.png) |

## 第63章　Active Directory のハーデニング

[本文](../articles/63-ad-hardening.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図63-1](../articles/63-ad-hardening.md#figure-63-ad-hardening-01) | ハーデニングの6つの層 | [PNG](../images/63-ad-hardening-01.png) |
| [図63-2](../articles/63-ad-hardening.md#figure-63-ad-hardening-02) | 導入の型 | [PNG](../images/63-ad-hardening-02.png) |
| [図63-3](../articles/63-ad-hardening.md#figure-63-ad-hardening-12) | 特権を減らす2つの作業 | [PNG](../images/63-ad-hardening-12.png) |
| [図63-4](../articles/63-ad-hardening.md#figure-63-ad-hardening-03) | 拒否の GPO のリンク先 | [PNG](../images/63-ad-hardening-03.png) |
| [図63-5](../articles/63-ad-hardening.md#figure-63-ad-hardening-04) | ディレクトリの中で点検する場所 | [PNG](../images/63-ad-hardening-04.png) |
| [図63-6](../articles/63-ad-hardening.md#figure-63-ad-hardening-13) | 委任、フラグ、krbtgt の点検 | [PNG](../images/63-ad-hardening-13.png) |
| [図63-7](../articles/63-ad-hardening.md#figure-63-ad-hardening-05) | 認証プロトコルを強化する順序 | [PNG](../images/63-ad-hardening-05.png) |
| [図63-8](../articles/63-ad-hardening.md#figure-63-ad-hardening-06) | DC を守る層 | [PNG](../images/63-ad-hardening-06.png) |
| [図63-9](../articles/63-ad-hardening.md#figure-63-ad-hardening-14) | DC の秘密を守る3つの対策 | [PNG](../images/63-ad-hardening-14.png) |
| [図63-10](../articles/63-ad-hardening.md#figure-63-ad-hardening-07) | DC を制御できるシステム | [PNG](../images/63-ad-hardening-07.png) |
| [図63-11](../articles/63-ad-hardening.md#figure-63-ad-hardening-15) | 監視と評価の点検サイクル | [PNG](../images/63-ad-hardening-15.png) |
| [図63-12](../articles/63-ad-hardening.md#figure-63-ad-hardening-08) | ベースラインの2つの配り方 | [PNG](../images/63-ad-hardening-08.png) |
| [図63-13](../articles/63-ad-hardening.md#figure-63-ad-hardening-16) | DC 用ベースラインが構成する領域 | [PNG](../images/63-ad-hardening-16.png) |
| [図63-14](../articles/63-ad-hardening.md#figure-63-ad-hardening-09) | ベースラインと対象の範囲 | [PNG](../images/63-ad-hardening-09.png) |
| [図63-15](../articles/63-ad-hardening.md#figure-63-ad-hardening-17) | 導入の5つの段階と進む条件 | [PNG](../images/63-ad-hardening-17.png) |
| [図63-16](../articles/63-ad-hardening.md#figure-63-ad-hardening-10) | 3つの波 | [PNG](../images/63-ad-hardening-10.png) |
| [図63-17](../articles/63-ad-hardening.md#figure-63-ad-hardening-18) | 例外の台帳と期限 | [PNG](../images/63-ad-hardening-18.png) |
| [図63-18](../articles/63-ad-hardening.md#figure-63-ad-hardening-11) | ベースラインを当てる試験の構成 | [PNG](../images/63-ad-hardening-11.png) |
| [図63-19](../articles/63-ad-hardening.md#figure-63-ad-hardening-21) | 設定を厳しくした後に動かなくなったときの調べ方 | [PNG](../images/63-ad-hardening-21.png) |

## 第64章　Active Directory Tier モデルの設計と導入

[本文](../articles/64-tier-model.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図64-1](../articles/64-tier-model.md#figure-64-tier-model-03) | 上位の管理者のログオンと下位の変更権限がコントロール プレーンへ届く経路 | [PNG](../images/64-tier-model-03.png) |
| [図64-2](../articles/64-tier-model.md#figure-64-tier-model-04) | 見た目の分類ではなく制御できる範囲で決まる層 | [PNG](../images/64-tier-model-04.png) |
| [図64-3](../articles/64-tier-model.md#figure-64-tier-model-05) | 3つの制御が塞ぐ経路 | [PNG](../images/64-tier-model-05.png) |
| [図64-4](../articles/64-tier-model.md#figure-64-tier-model-07) | 既存環境へ Tier モデルを導入する7つの段階 | [PNG](../images/64-tier-model-07.png) |
| [図64-5](../articles/64-tier-model.md#figure-64-tier-model-16) | 権限を外した後に残るもの | [PNG](../images/64-tier-model-16.png) |
| [図64-6](../articles/64-tier-model.md#figure-64-tier-model-06) | ログオンの拒否は接続先の LSA が判定する | [PNG](../images/64-tier-model-06.png) |
| [図64-7](../articles/64-tier-model.md#figure-64-tier-model-15) | GPO で拒否を配るときの3つの失敗 | [PNG](../images/64-tier-model-15.png) |
| [図64-8](../articles/64-tier-model.md#figure-64-tier-model-18) | ドメイン直下のログオン拒否 GPO の除外方式と緊急用アカウントの扱い | [PNG](../images/64-tier-model-18.png) |
| [図64-9](../articles/64-tier-model.md#figure-64-tier-model-08) | 認証ポリシーとサイロの関係と判定の場所 | [PNG](../images/64-tier-model-08.png) |
| [図64-10](../articles/64-tier-model.md#figure-64-tier-model-17) | KDC の判定が届く経路と届かない経路 | [PNG](../images/64-tier-model-17.png) |
| [図64-11](../articles/64-tier-model.md#figure-64-tier-model-09) | ログオン先と認証を制御する仕組みが働く場所 | [PNG](../images/64-tier-model-09.png) |
| [図64-12](../articles/64-tier-model.md#figure-64-tier-model-10) | 展開スクリプトと監査スクリプトの役割 | [PNG](../images/64-tier-model-10.png) |
| [図64-13](../articles/64-tier-model.md#figure-64-tier-model-02) | ActiveDirectoryTierModel の展開フェーズと構成対象 | [PNG](../images/64-tier-model-02.png) |
| [図64-14](../articles/64-tier-model.md#figure-64-tier-model-11) | 展開される OU の構造 | [PNG](../images/64-tier-model-11.png) |
| [図64-15](../articles/64-tier-model.md#figure-64-tier-model-14) | 制限 GPO が拒否する Tier の管理グループ | [PNG](../images/64-tier-model-14.png) |
| [図64-16](../articles/64-tier-model.md#figure-64-tier-model-13) | 再実行と監査のスクリプトが確かめる範囲 | [PNG](../images/64-tier-model-13.png) |

## 第65章　PAW の構築例

[本文](../articles/65-paw-build-example.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図65-1](../articles/65-paw-build-example.md#figure-65-paw-build-example-01) | 管理の起点と途中の部品は、接続先と同じ層になる | [PNG](../images/65-paw-build-example-01.png) |
| [図65-2](../articles/65-paw-build-example.md#figure-65-paw-build-example-07) | PAW が満たす6つの防御要件 | [PNG](../images/65-paw-build-example-07.png) |
| [図65-3](../articles/65-paw-build-example.md#figure-65-paw-build-example-08) | PAW の2つの例と、Intune で構成する PAW をオンプレミス管理に統合する経路 | [PNG](../images/65-paw-build-example-08.png) |
| [図65-4](../articles/65-paw-build-example.md#figure-65-paw-build-example-09) | Intune で構成する PAW から Tier 0 を管理するときのアカウント分離 | [PNG](../images/65-paw-build-example-09.png) |
| [図65-5](../articles/65-paw-build-example.md#figure-65-paw-build-example-02) | PAW の OU と、リンクする GPO | [PNG](../images/65-paw-build-example-02.png) |
| [図65-6](../articles/65-paw-build-example.md#figure-65-paw-build-example-20) | 段階1で作る置き場所と役割分担 | [PNG](../images/65-paw-build-example-20.png) |
| [図65-7](../articles/65-paw-build-example.md#figure-65-paw-build-example-10) | 段階2・段階3：端末の土台と、ローカルの管理者の固定 | [PNG](../images/65-paw-build-example-10.png) |
| [図65-8](../articles/65-paw-build-example.md#figure-65-paw-build-example-11) | 段階4：ログオンできる利用者と端末を双方向に限定する | [PNG](../images/65-paw-build-example-11.png) |
| [図65-9](../articles/65-paw-build-example.md#figure-65-paw-build-example-03) | PAW が接続できる先と、遮断するもの | [PNG](../images/65-paw-build-example-03.png) |
| [図65-10](../articles/65-paw-build-example.md#figure-65-paw-build-example-12) | 段階6：アプリ制御の許可対象と、強制への移行 | [PNG](../images/65-paw-build-example-12.png) |
| [図65-11](../articles/65-paw-build-example.md#figure-65-paw-build-example-13) | 段階7：資格情報を端末と接続先で多重に守る | [PNG](../images/65-paw-build-example-13.png) |
| [図65-12](../articles/65-paw-build-example.md#figure-65-paw-build-example-14) | 段階8：ベースラインの優先順位と、保守経路の分離 | [PNG](../images/65-paw-build-example-14.png) |
| [図65-13](../articles/65-paw-build-example.md#figure-65-paw-build-example-04) | 例2の入口：準拠した PAW だけが管理ポータルに入れる | [PNG](../images/65-paw-build-example-04.png) |
| [図65-14](../articles/65-paw-build-example.md#figure-65-paw-build-example-15) | 段階9・段階10：クラウド専用の特権アカウントと PAW の登録 | [PNG](../images/65-paw-build-example-15.png) |
| [図65-15](../articles/65-paw-build-example.md#figure-65-paw-build-example-16) | 段階11・段階12：準拠判定と条件付きアクセスの多段の制御 | [PNG](../images/65-paw-build-example-16.png) |
| [図65-16](../articles/65-paw-build-example.md#figure-65-paw-build-example-05) | Bastion の形の経路と、各所で効く制御 | [PNG](../images/65-paw-build-example-05.png) |
| [図65-17](../articles/65-paw-build-example.md#figure-65-paw-build-example-23) | PAW 用 OU と Tier 0 管理用サーバー OU の GPO・LAPS 分離 | [PNG](../images/65-paw-build-example-23.png) |
| [図65-18](../articles/65-paw-build-example.md#figure-65-paw-build-example-17) | 段階15・段階16：PIM の有効化から DC の操作まで | [PNG](../images/65-paw-build-example-17.png) |
| [図65-19](../articles/65-paw-build-example.md#figure-65-paw-build-example-21) | Azure Bastion の接続方式と SKU 境界 | [PNG](../images/65-paw-build-example-21.png) |
| [図65-20](../articles/65-paw-build-example.md#figure-65-paw-build-example-19) | Azure Bastion 経由でオンプレミス AD を管理するときの責務と境界 | [PNG](../images/65-paw-build-example-19.png) |
| [図65-21](../articles/65-paw-build-example.md#figure-65-paw-build-example-22) | 2台以上の PAW による相互復旧と、緊急用アカウントの分離・監視 | [PNG](../images/65-paw-build-example-22.png) |

## 第66章　AD 侵害からの回復：攻撃者の追い出しとフォレスト回復

[本文](../articles/66-post-compromise-forest-recovery.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図66-1](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-04) | 障害の復旧と侵害からの回復の違い | [PNG](../images/66-post-compromise-forest-recovery-04.png) |
| [図66-2](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-07) | 回復の方法 A・B・C を選ぶ順序 | [PNG](../images/66-post-compromise-forest-recovery-07.png) |
| [図66-3](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-05) | 侵入の前後で変わるバックアップの選び方 | [PNG](../images/66-post-compromise-forest-recovery-05.png) |
| [図66-4](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-21) | 再接続後に下位の層へ攻撃者が残っていても DC と Tier 0 を再び奪えない構造 | [PNG](../images/66-post-compromise-forest-recovery-21.png) |
| [図66-5](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-22) | 攻撃者の追い出しプロジェクトの時系列と24時間切替の流れ | [PNG](../images/66-post-compromise-forest-recovery-22.png) |
| [図66-6](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-17) | 準備中・切替日・再接続後の判断（前倒し・中止と延期・再発時） | [PNG](../images/66-post-compromise-forest-recovery-17.png) |
| [図66-7](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-15) | 部分的な対処と、切断まで伏せて一斉に行う追い出し | [PNG](../images/66-post-compromise-forest-recovery-15.png) |
| [図66-8](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-13) | 追い出しの前にそろえるものと切り戻し手段 | [PNG](../images/66-post-compromise-forest-recovery-13.png) |
| [図66-9](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-14) | 追い出しの切替日からの作業順序（段階3〜段階10） | [PNG](../images/66-post-compromise-forest-recovery-14.png) |
| [図66-10](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-27) | 切断の主な手段はネットワーク機器、ホストの規則は補助 | [PNG](../images/66-post-compromise-forest-recovery-27.png) |
| [図66-11](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-23) | 古い DC に新しい資格情報を渡さない DC 入れ替えの手順（段階4） | [PNG](../images/66-post-compromise-forest-recovery-23.png) |
| [図66-12](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-24) | 段階5におけるサービス先行切替とログオン拒否 GPO 強制の順序 | [PNG](../images/66-post-compromise-forest-recovery-24.png) |
| [図66-13](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-01) | 侵害時に点検・排除するコントロール プレーンの永続化経路 | [PNG](../images/66-post-compromise-forest-recovery-01.png) |
| [図66-14](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-06) | 永続化の10の領域が置かれる場所 | [PNG](../images/66-post-compromise-forest-recovery-06.png) |
| [図66-15](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-10) | krbtgt の鍵の世代と2回のリセット | [PNG](../images/66-post-compromise-forest-recovery-10.png) |
| [図66-16](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-16) | krbtgt のほかに更新する5つの秘密 | [PNG](../images/66-post-compromise-forest-recovery-16.png) |
| [図66-17](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-11) | CA の侵害の2つの場合と対処 | [PNG](../images/66-post-compromise-forest-recovery-11.png) |
| [図66-18](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-12) | Entra Connect とクラウドの回復の順序 | [PNG](../images/66-post-compromise-forest-recovery-12.png) |
| [図66-19](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-25) | 段階9：一時アカウント削除から段階的な再接続までの順序 | [PNG](../images/66-post-compromise-forest-recovery-25.png) |
| [図66-20](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-26) | 段階10：復帰直後の想定内のエラーと再侵入兆候の切り分け | [PNG](../images/66-post-compromise-forest-recovery-26.png) |
| [図66-21](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-03) | バックアップ、隔離した回復環境、再接続する本番のネットワークの位置関係 | [PNG](../images/66-post-compromise-forest-recovery-03.png) |
| [図66-22](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-18) | 復元の起点で変わる不正なプログラムの扱い | [PNG](../images/66-post-compromise-forest-recovery-18.png) |
| [図66-23](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-02) | 隔離環境での1台復元から信頼再確立までの順序 | [PNG](../images/66-post-compromise-forest-recovery-02.png) |
| [図66-24](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-08) | 復元する DC と取り除く DC の関係 | [PNG](../images/66-post-compromise-forest-recovery-08.png) |
| [図66-25](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-20) | フォレスト回復から本番へ戻る条件 | [PNG](../images/66-post-compromise-forest-recovery-20.png) |
| [図66-26](../articles/66-post-compromise-forest-recovery.md#figure-66-post-compromise-forest-recovery-19) | 平常時に用意する5つの備え | [PNG](../images/66-post-compromise-forest-recovery-19.png) |

## 第67章　Active Directory セキュリティ監査ログの仕組み

[本文](../articles/67-security-audit-logs.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図67-1](../articles/67-security-audit-logs.md#figure-67-security-audit-logs-01) | 監査ログで分かる範囲と盲点 | [PNG](../images/67-security-audit-logs-01.png) |
| [図67-2](../articles/67-security-audit-logs.md#figure-67-security-audit-logs-02) | 1回のドメインログオンと共有アクセスで記録が残る機械 | [PNG](../images/67-security-audit-logs-02.png) |
| [図67-3](../articles/67-security-audit-logs.md#figure-67-security-audit-logs-04) | 高度な監査ポリシーの適用とサブカテゴリによる記録判定 | [PNG](../images/67-security-audit-logs-04.png) |
| [図67-4](../articles/67-security-audit-logs.md#figure-67-security-audit-logs-05) | 認証イベントとログオンイベントの記録分担 | [PNG](../images/67-security-audit-logs-05.png) |
| [図67-5](../articles/67-security-audit-logs.md#figure-67-security-audit-logs-06) | 1つのログオンセッションを追うイベントの連鎖 | [PNG](../images/67-security-audit-logs-06.png) |
| [図67-6](../articles/67-security-audit-logs.md#figure-67-security-audit-logs-03) | 複数イベントをつなぐ欄の対応 | [PNG](../images/67-security-audit-logs-03.png) |
| [図67-7](../articles/67-security-audit-logs.md#figure-67-security-audit-logs-07) | アカウント管理・グループ変更・ロックアウトのイベントの流れ | [PNG](../images/67-security-audit-logs-07.png) |
| [図67-8](../articles/67-security-audit-logs.md#figure-67-security-audit-logs-08) | 4662と5136が記録されるまでの2つの条件 | [PNG](../images/67-security-audit-logs-08.png) |
| [図67-9](../articles/67-security-audit-logs.md#figure-67-security-audit-logs-09) | 5136で旧値削除と新値追加が Correlation ID で対になる仕組み | [PNG](../images/67-security-audit-logs-09.png) |
| [図67-10](../articles/67-security-audit-logs.md#figure-67-security-audit-logs-10) | 監査イベントの生成から循環上書きと中央転送までの流れ | [PNG](../images/67-security-audit-logs-10.png) |
| [図67-11](../articles/67-security-audit-logs.md#figure-67-security-audit-logs-11) | SACL を配置する主要な対象と継承の範囲 | [PNG](../images/67-security-audit-logs-11.png) |

## 第68章　Active Directory 平時の運用

[本文](../articles/68-routine-operations.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図68-1](../articles/68-routine-operations.md#figure-68-routine-operations-01) | 平時の運用・障害対応・侵害回復の関係と予防サイクル | [PNG](../images/68-routine-operations-01.png) |
| [図68-2](../articles/68-routine-operations.md#figure-68-routine-operations-02) | 日次・週次・月次・四半期／年次の4周期運用カレンダーと対応フロー | [PNG](../images/68-routine-operations-02.png) |
| [図68-3](../articles/68-routine-operations.md#figure-68-routine-operations-03) | 日次点検の4領域と異常検知時の一次切り分けフロー | [PNG](../images/68-routine-operations-03.png) |
| [図68-4](../articles/68-routine-operations.md#figure-68-routine-operations-04) | 週次の特権グループ監査とアカウントの棚卸しのライフサイクル | [PNG](../images/68-routine-operations-04.png) |
| [図68-5](../articles/68-routine-operations.md#figure-68-routine-operations-05) | 月次の更新適用・構成ドリフト検出・定期ポスチャ評価サイクル | [PNG](../images/68-routine-operations-05.png) |
| [図68-6](../articles/68-routine-operations.md#figure-68-routine-operations-06) | 平時と侵害時の krbtgt リセット（どちらも2回）の鍵世代の推移 | [PNG](../images/68-routine-operations-06.png) |
| [図68-7](../articles/68-routine-operations.md#figure-68-routine-operations-07) | 複数 DC への累積更新プログラムのリング展開順序と再起動分散 | [PNG](../images/68-routine-operations-07.png) |
| [図68-8](../articles/68-routine-operations.md#figure-68-routine-operations-08) | AD セキュリティ更新の3段階ライフサイクル（Deployment→Audit→Enforcement） | [PNG](../images/68-routine-operations-08.png) |
| [図68-9](../articles/68-routine-operations.md#figure-68-routine-operations-09) | 最小権限（gMSA）による定常点検の自動化アーキテクチャ | [PNG](../images/68-routine-operations-09.png) |
| [図68-10](../articles/68-routine-operations.md#figure-68-routine-operations-10) | 評価ツール結果の3段階トリアージ（Tier 0 到達経路→横展開→棚卸しの項目） | [PNG](../images/68-routine-operations-10.png) |

## 第69章　Active Directory パフォーマンスと内部リソース消費の仕組み

[本文](../articles/69-performance-resource-consumption.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図69-1](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-01) | lsass.exe 内部の ATQ スレッドと ESE キャッシュの処理経路 | [PNG](../images/69-performance-resource-consumption-01.png) |
| [図69-2](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-05) | 重い検索が ATQ のスレッドを占める様子 | [PNG](../images/69-performance-resource-consumption-05.png) |
| [図69-3](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-06) | LDAP の管理制限が効く場所 | [PNG](../images/69-performance-resource-consumption-06.png) |
| [図69-4](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-07) | ESE のキャッシュに収まる場合と収まらない場合 | [PNG](../images/69-performance-resource-consumption-07.png) |
| [図69-5](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-02) | 検索、認証、接続の確立で負荷が生じる場所と観測の方法 | [PNG](../images/69-performance-resource-consumption-02.png) |
| [図69-6](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-08) | インデックスが効かない検索の 4つの型 | [PNG](../images/69-performance-resource-consumption-08.png) |
| [図69-7](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-09) | Kerberos と NTLM のパススルー認証の通信の違い | [PNG](../images/69-performance-resource-consumption-09.png) |
| [図69-8](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-10) | Netlogon のセマフォの詰まりの見分け方 | [PNG](../images/69-performance-resource-consumption-10.png) |
| [図69-9](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-03) | LDAPS の検索100回の所要時間：毎回接続する場合と使い回す場合（実測） | [PNG](../images/69-performance-resource-consumption-03.png) |
| [図69-10](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-11) | グループ ポリシー、トークン、複製の負荷 | [PNG](../images/69-performance-resource-consumption-11.png) |
| [図69-11](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-14) | NUMA とプロセッサ グループへの対応の違い | [PNG](../images/69-performance-resource-consumption-14.png) |
| [図69-12](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-04) | LDAP 検索が調べた数と返した数を比べる | [PNG](../images/69-performance-resource-consumption-04.png) |
| [図69-13](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-15) | 検索 1件の費用と DC 全体の負荷 | [PNG](../images/69-performance-resource-consumption-15.png) |
| [図69-14](../articles/69-performance-resource-consumption.md#figure-69-performance-resource-consumption-13) | Active Directory Diagnostics のレポートで見る場所 | [PNG](../images/69-performance-resource-consumption-13.png) |

## 第70章　症状からたどる Active Directory トラブルシューティングと診断の仕組み

[本文](../articles/70-troubleshooting-diagnostics.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図70-1](../articles/70-troubleshooting-diagnostics.md#figure-70-troubleshooting-diagnostics-01) | 症状から最初の確認コマンドと該当章へ分岐する判断の流れ | [PNG](../images/70-troubleshooting-diagnostics-01.png) |
| [図70-2](../articles/70-troubleshooting-diagnostics.md#figure-70-troubleshooting-diagnostics-04) | 症状の範囲から疑うものを絞る | [PNG](../images/70-troubleshooting-diagnostics-04.png) |
| [図70-3](../articles/70-troubleshooting-diagnostics.md#figure-70-troubleshooting-diagnostics-02) | アカウントロックアウト発生源を PDC から発信元端末へたどる経路 | [PNG](../images/70-troubleshooting-diagnostics-02.png) |
| [図70-4](../articles/70-troubleshooting-diagnostics.md#figure-70-troubleshooting-diagnostics-06) | 4625と Kerberos のイベントが記録される場所 | [PNG](../images/70-troubleshooting-diagnostics-06.png) |
| [図70-5](../articles/70-troubleshooting-diagnostics.md#figure-70-troubleshooting-diagnostics-05) | ドメイン参加の段階と失敗の番号 | [PNG](../images/70-troubleshooting-diagnostics-05.png) |
| [図70-6](../articles/70-troubleshooting-diagnostics.md#figure-70-troubleshooting-diagnostics-03) | ドメインに連絡できないときに次に見る場所を選ぶ分岐 | [PNG](../images/70-troubleshooting-diagnostics-03.png) |
| [図70-7](../articles/70-troubleshooting-diagnostics.md#figure-70-troubleshooting-diagnostics-07) | セキュア チャネルが壊れる経緯と修復 | [PNG](../images/70-troubleshooting-diagnostics-07.png) |
| [図70-8](../articles/70-troubleshooting-diagnostics.md#figure-70-troubleshooting-diagnostics-09) | SYSVOL がそろわない理由 | [PNG](../images/70-troubleshooting-diagnostics-09.png) |
| [図70-9](../articles/70-troubleshooting-diagnostics.md#figure-70-troubleshooting-diagnostics-10) | GPO が反映されない原因を段階で探す | [PNG](../images/70-troubleshooting-diagnostics-10.png) |
| [図70-10](../articles/70-troubleshooting-diagnostics.md#figure-70-troubleshooting-diagnostics-11) | 証明書の失敗を 3つの段階に分ける | [PNG](../images/70-troubleshooting-diagnostics-11.png) |

## 第71章　Active Directory 運用イベントログの仕組み

[本文](../articles/71-ad-operational-event-logs.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図71-1](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-01) | Active Directory に関係する運用イベントログの地図 | [PNG](../images/71-ad-operational-event-logs-01.png) |
| [図71-2](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-03) | 症状の切り分け層から運用イベントログを選ぶ順序 | [PNG](../images/71-ad-operational-event-logs-03.png) |
| [図71-3](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-04) | Directory Service ログ内の主要ソースと担当領域 | [PNG](../images/71-ad-operational-event-logs-04.png) |
| [図71-4](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-02) | NTDS 診断ログのレベルと出力されるイベントの増え方 | [PNG](../images/71-ad-operational-event-logs-02.png) |
| [図71-5](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-05) | AD DS 起動・LDAPS 有効化・ESE オンラインデフラグのイベントの流れ | [PNG](../images/71-ad-operational-event-logs-05.png) |
| [図71-6](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-06) | 複製障害の発生からトポロジー警告・墓石期限超過までの時間軸 | [PNG](../images/71-ad-operational-event-logs-06.png) |
| [図71-7](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-07) | SYSVOL の DFSR 状態遷移と主なイベント ID | [PNG](../images/71-ad-operational-event-logs-07.png) |
| [図71-8](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-08) | LDAP 検索負荷1644と LDAP 保護イベントの観測点 | [PNG](../images/71-ad-operational-event-logs-08.png) |
| [図71-9](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-09) | System ログに記録される Netlogon・KDC・SAM イベントの分担 | [PNG](../images/71-ad-operational-event-logs-09.png) |
| [図71-10](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-10) | NTLM Operational ログのクライアント・サーバー・DC の記録分担 | [PNG](../images/71-ad-operational-event-logs-10.png) |
| [図71-11](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-11) | GroupPolicy ログで GPO 処理を ActivityId でたどる流れ | [PNG](../images/71-ad-operational-event-logs-11.png) |
| [図71-12](../articles/71-ad-operational-event-logs.md#figure-71-ad-operational-event-logs-12) | イベント 1644 の 3つのしきい値判定と絞り込みの手順 | [PNG](../images/71-ad-operational-event-logs-12.png) |

## 第72章　非 Windows 環境と Active Directory 連携の仕組み

[本文](../articles/72-non-windows-integration.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図72-1](../articles/72-non-windows-integration.md#figure-72-non-windows-integration-01) | 非 Windows 環境と AD DS を結ぶ3つの連携層 | [PNG](../images/72-non-windows-integration-01.png) |
| [図72-2](../articles/72-non-windows-integration.md#figure-72-non-windows-integration-03) | 非 Windows 連携で認証・認可が止まる主な箇所 | [PNG](../images/72-non-windows-integration-03.png) |
| [図72-3](../articles/72-non-windows-integration.md#figure-72-non-windows-integration-04) | Linux ドメイン参加と認証・名前解決の構成要素 | [PNG](../images/72-non-windows-integration-04.png) |
| [図72-4](../articles/72-non-windows-integration.md#figure-72-non-windows-integration-05) | UID／GID マッピングの二方式と共有ストレージへの影響 | [PNG](../images/72-non-windows-integration-05.png) |
| [図72-5](../articles/72-non-windows-integration.md#figure-72-non-windows-integration-06) | サービス keytab の生成・配置とチケット復号の流れ | [PNG](../images/72-non-windows-integration-06.png) |
| [図72-6](../articles/72-non-windows-integration.md#figure-72-non-windows-integration-07) | アプライアンスと OSS の LDAP バインド方式と保護要件 | [PNG](../images/72-non-windows-integration-07.png) |
| [図72-7](../articles/72-non-windows-integration.md#figure-72-non-windows-integration-08) | SSSD の SID ハッシュによるスライス割り当てと RID 上限 | [PNG](../images/72-non-windows-integration-08.png) |
| [図72-8](../articles/72-non-windows-integration.md#figure-72-non-windows-integration-09) | Kerberos AES ソルトの導出と kvno 世代ずれの発生 | [PNG](../images/72-non-windows-integration-09.png) |
| [図72-9](../articles/72-non-windows-integration.md#figure-72-non-windows-integration-10) | SSSD による AD グループポリシーのアクセス制御評価 | [PNG](../images/72-non-windows-integration-10.png) |
| [図72-10](../articles/72-non-windows-integration.md#figure-72-non-windows-integration-11) | 実機確認環境の構成と通信経路 | [PNG](../images/72-non-windows-integration-11.png) |
| [図72-11](../articles/72-non-windows-integration.md#figure-72-non-windows-integration-12) | 非 Windows 連携の障害切り分け手順（4段階の確認順） | [PNG](../images/72-non-windows-integration-12.png) |

## 第73章　ハイブリッド ID 連携と Cloud Kerberos Trust の仕組み

[本文](../articles/73-hybrid-identity-entra-connect.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図73-1](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-04) | AD DS と Entra ID をつなぐ3つの経路 | [PNG](../images/73-hybrid-identity-entra-connect-04.png) |
| [図73-2](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-01) | 同期のサーバーを通るオブジェクトの同期とパスワード ハッシュ同期 | [PNG](../images/73-hybrid-identity-entra-connect-01.png) |
| [図73-3](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-05) | 同期サイクルの Import・Synchronization・Export | [PNG](../images/73-hybrid-identity-entra-connect-05.png) |
| [図73-4](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-06) | 同期エンジンの置き場所の違い | [PNG](../images/73-hybrid-identity-entra-connect-06.png) |
| [図73-5](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-07) | ユーザーを別のフォレストへ移したときの sourceAnchor | [PNG](../images/73-hybrid-identity-entra-connect-07.png) |
| [図73-6](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-10) | クラウドへ送るパスワード ハッシュの作り方 | [PNG](../images/73-hybrid-identity-entra-connect-10.png) |
| [図73-7](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-11) | Seamless SSO で Kerberos のチケットを使う流れ | [PNG](../images/73-hybrid-identity-entra-connect-11.png) |
| [図73-8](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-12) | Set-AzureADKerberosServer が作るオブジェクト | [PNG](../images/73-hybrid-identity-entra-connect-12.png) |
| [図73-9](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-02) | Cloud Kerberos Trust で部分 TGT を交換する流れ | [PNG](../images/73-hybrid-identity-entra-connect-02.png) |
| [図73-10](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-13) | DC が部分 TGT を完全な TGT に交換する条件 | [PNG](../images/73-hybrid-identity-entra-connect-13.png) |
| [図73-11](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-08) | 同期のサーバーから DC の秘密に届く経路 | [PNG](../images/73-hybrid-identity-entra-connect-08.png) |
| [図73-12](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-03) | 本番のサーバーとステージング モードのサーバー | [PNG](../images/73-hybrid-identity-entra-connect-03.png) |
| [図73-13](../articles/73-hybrid-identity-entra-connect.md#figure-73-hybrid-identity-entra-connect-14) | OnPremTgt の値で切り分ける | [PNG](../images/73-hybrid-identity-entra-connect-14.png) |

## 第74章　Windows Server 2025 への Active Directory 移行

[本文](../articles/74-windows-server-2025-migration.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図74-1](../articles/74-windows-server-2025-migration.md#figure-74-windows-server-2025-migration-01) | Windows Server 2025 への移行の6段階 | [PNG](../images/74-windows-server-2025-migration-01.png) |
| [図74-2](../articles/74-windows-server-2025-migration.md#figure-74-windows-server-2025-migration-03) | 上書きアップグレードした DC と新しく昇格させた DC の比較 | [PNG](../images/74-windows-server-2025-migration-03.png) |
| [図74-3](../articles/74-windows-server-2025-migration.md#figure-74-windows-server-2025-migration-02) | 古い依存を見つける5つの観測点 | [PNG](../images/74-windows-server-2025-migration-02.png) |
| [図74-4](../articles/74-windows-server-2025-migration.md#figure-74-windows-server-2025-migration-04) | 最初の 2025 DC を入れるときの Adprep | [PNG](../images/74-windows-server-2025-migration-04.png) |
| [図74-5](../articles/74-windows-server-2025-migration.md#figure-74-windows-server-2025-migration-05) | 機能レベル 2016 のまま使える dMSA と Windows LAPS の新機能 | [PNG](../images/74-windows-server-2025-migration-05.png) |
| [図74-6](../articles/74-windows-server-2025-migration.md#figure-74-windows-server-2025-migration-08) | FSMO 移管・DNS/GC 切替・旧 DC 降格の順序と確認点 | [PNG](../images/74-windows-server-2025-migration-08.png) |
| [図74-7](../articles/74-windows-server-2025-migration.md#figure-74-windows-server-2025-migration-06) | ドメインとフォレストの機能レベルを上げる条件 | [PNG](../images/74-windows-server-2025-migration-06.png) |
| [図74-8](../articles/74-windows-server-2025-migration.md#figure-74-windows-server-2025-migration-07) | 32KB ページを有効にする前の確認 | [PNG](../images/74-windows-server-2025-migration-07.png) |
| [図74-9](../articles/74-windows-server-2025-migration.md#figure-74-windows-server-2025-migration-09) | 段階別の可逆・不可逆境界と切り戻し手段の対応 | [PNG](../images/74-windows-server-2025-migration-09.png) |

## 第75章　フォレスト間・ドメイン間の再編とオブジェクト移行の仕組み

[本文](../articles/75-forest-restructuring-migration.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図75-1](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-01) | 組織再編における 3つの AD 移行方式の比較 | [PNG](../images/75-forest-restructuring-migration-01.png) |
| [図75-2](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-02) | 段階移行で新 SID 発行と旧リソースアクセスを両立する全体像 | [PNG](../images/75-forest-restructuring-migration-02.png) |
| [図75-3](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-03) | 段階移行の 4段階とオブジェクト移行の依存順序 | [PNG](../images/75-forest-restructuring-migration-03.png) |
| [図75-4](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-04) | フォレスト内移動とフォレスト間移行の識別子と実体数の違い | [PNG](../images/75-forest-restructuring-migration-04.png) |
| [図75-5](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-05) | sIDHistory によるアクセス継続と信頼境界の SID フィルタリング評価 | [PNG](../images/75-forest-restructuring-migration-05.png) |
| [図75-6](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-06) | SID フィルタリング緩和による Tier 0 信頼境界の拡大リスク | [PNG](../images/75-forest-restructuring-migration-06.png) |
| [図75-7](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-07) | ADMT 3.2／PES 3.1 の歴史的構成と現行の移行アーキテクチャ | [PNG](../images/75-forest-restructuring-migration-07.png) |
| [図75-8](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-08) | IDL_DRSAddSidHistory の前提条件と RPC 検証・監査イベントの流れ | [PNG](../images/75-forest-restructuring-migration-08.png) |
| [図75-9](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-09) | 信頼属性フラグと MS-PAC 境界種別による通過 SID の違い | [PNG](../images/75-forest-restructuring-migration-09.png) |
| [図75-10](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-10) | sIDHistory 蓄積による Kerberos PAC・トークン肥大化と対策 | [PNG](../images/75-forest-restructuring-migration-10.png) |
| [図75-11](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-11) | ハイブリッド環境での mS-DS-ConsistencyGuid 引き継ぎと同期整合 | [PNG](../images/75-forest-restructuring-migration-11.png) |
| [図75-12](../articles/75-forest-restructuring-migration.md#figure-75-forest-restructuring-migration-12) | 第4部の実機確認環境と信頼関係の構成 | [PNG](../images/75-forest-restructuring-migration-12.png) |

## 第76章　Active Directory からクラウド ID への移行の仕組み

[本文](../articles/76-cloud-identity-migration.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図76-1](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-01) | 依存を一覧にし、収束させ、退役させる流れ | [PNG](../images/76-cloud-identity-migration-01.png) |
| [図76-2](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-02) | AD DS への依存の6つの種類 | [PNG](../images/76-cloud-identity-migration-02.png) |
| [図76-3](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-03) | AD DS の機能と Entra ID の置き換え先 | [PNG](../images/76-cloud-identity-migration-03.png) |
| [図76-4](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-04) | 5つの段階と3つの流れ | [PNG](../images/76-cloud-identity-migration-04.png) |
| [図76-5](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-05) | Defender for Identity のセンサーを置くサーバー | [PNG](../images/76-cloud-identity-migration-05.png) |
| [図76-6](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-06) | 保持期間と観測期間 | [PNG](../images/76-cloud-identity-migration-06.png) |
| [図76-7](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-07) | 依存一覧の1行 | [PNG](../images/76-cloud-identity-migration-07.png) |
| [図76-8](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-08) | NTLM の理由のコードから対処を決める | [PNG](../images/76-cloud-identity-migration-08.png) |
| [図76-9](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-09) | アプリの認証方式による振り分け | [PNG](../images/76-cloud-identity-migration-09.png) |
| [図76-10](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-10) | LDAP と Kerberos のアプリを置く3つの方法 | [PNG](../images/76-cloud-identity-migration-10.png) |
| [図76-11](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-17) | 新しい依存を増やさない変更の審査 | [PNG](../images/76-cloud-identity-migration-17.png) |
| [図76-12](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-11) | 端末をドメイン参加から Microsoft Entra 参加へ移す道筋 | [PNG](../images/76-cloud-identity-migration-11.png) |
| [図76-13](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-14) | LDAP 署名の移行の確認段階の進め方 | [PNG](../images/76-cloud-identity-migration-14.png) |
| [図76-14](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-15) | プロトコルの移行の確認段階とゼロを確かめる記録 | [PNG](../images/76-cloud-identity-migration-15.png) |
| [図76-15](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-12) | グループの SOA の変換と AD へのプロビジョニング | [PNG](../images/76-cloud-identity-migration-12.png) |
| [図76-16](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-13) | 依存を収束させる移行の確認段階の順序 | [PNG](../images/76-cloud-identity-migration-13.png) |
| [図76-17](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-16) | サービス アカウントを外す順序 | [PNG](../images/76-cloud-identity-migration-16.png) |
| [図76-18](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-18) | DC を外す前の判断 | [PNG](../images/76-cloud-identity-migration-18.png) |
| [図76-19](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-19) | 最後の DC を降格すると消えるもの | [PNG](../images/76-cloud-identity-migration-19.png) |
| [図76-20](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-20) | 高度な検索のテーブルと依存一覧の問い | [PNG](../images/76-cloud-identity-migration-20.png) |
| [図76-21](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-21) | NTLM の拡張監査のイベントが残る場所 | [PNG](../images/76-cloud-identity-migration-21.png) |
| [図76-22](../articles/76-cloud-identity-migration.md#figure-76-cloud-identity-migration-22) | 移行に関わる期限と状態の変わる日 | [PNG](../images/76-cloud-identity-migration-22.png) |

## 付録A NTDS 診断ログの実測

[本文](../articles/appendix-a-ntds-diagnostics.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図A-1](../articles/appendix-a-ntds-diagnostics.md#figure-appendix-a-ntds-diagnostics-01) | NTDS\Diagnostics 項目別のレベル5出力イベント件数とイベントを出した操作の内訳 | [PNG](../images/appendix-a-ntds-diagnostics-01.png) |
| [図A-2](../articles/appendix-a-ntds-diagnostics.md#figure-appendix-a-ntds-diagnostics-02) | 診断レベル1・3・5の段階差と全27項目同時レベル5の負荷比較 | [PNG](../images/appendix-a-ntds-diagnostics-02.png) |

## 付録B パフォーマンスの実測

[本文](../articles/appendix-b-performance-benchmarks.md)

| 図 | 題 | 画像 |
|---|---|---|
| [図B-1](../articles/appendix-b-performance-benchmarks.md#figure-appendix-b-performance-benchmarks-01) | オブジェクト数と検索条件による LDAP 応答時間の推移（対数軸） | [PNG](../images/appendix-b-performance-benchmarks-01.png) |
| [図B-2](../articles/appendix-b-performance-benchmarks.md#figure-appendix-b-performance-benchmarks-02) | 同時検索スレッド数によるスループットと p95 応答時間・lsass CPU の変化 | [PNG](../images/appendix-b-performance-benchmarks-02.png) |
| [図B-3](../articles/appendix-b-performance-benchmarks.md#figure-appendix-b-performance-benchmarks-03) | 認証方式（Kerberos・NTLM・LDAPS Simple）と接続再利用の有無による処理性能比較 | [PNG](../images/appendix-b-performance-benchmarks-03.png) |
| [図B-4](../articles/appendix-b-performance-benchmarks.md#figure-appendix-b-performance-benchmarks-04) | 10万件追加・一括削除・tombstoneLifetime 経過後 GC における ntds.dit 物理容量と内部空き領域（1646）の推移 | [PNG](../images/appendix-b-performance-benchmarks-04.png) |
| [図B-5](../articles/appendix-b-performance-benchmarks.md#figure-appendix-b-performance-benchmarks-05) | 10万件環境での DC 再起動直後（コールドキャッシュ）と2回目以降（ウォームキャッシュ）の検索時間・ディスク読み取り比較 | [PNG](../images/appendix-b-performance-benchmarks-05.png) |
