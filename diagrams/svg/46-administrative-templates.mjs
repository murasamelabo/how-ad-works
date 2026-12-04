// 第46章 管理用テンプレートの図（svgfig の型による定義）。中身は diagrams/src/46-administrative-templates.mjs と同じ。
export const figures = [
  { id: '46-administrative-templates-01', title: '定義と設定ペイロードの分離', message: 'ADMX・ADML は編集の定義、選んだ値は Registry.pol に保存され、端末の CSE が構成する',
    blocks: [{ type: 'topology', gap: 140, groups: [
      { id: 'adm', title: '管理端末（編集側）', icon: 'monitor', nodes: [
        { id: 'def', title: 'ADMX／ADML', detail: 'キー・型・表示・説明', icon: 'book-open' },
        { id: 'edt', title: 'エディター', detail: '有効／無効／未構成\nと入力要素', icon: 'file-pen' }] },
      { id: 'dc', title: 'DC（GPO）', icon: 'server', nodes: [{ id: 'pol', title: 'Registry.pol', detail: 'Machine・User の\n選択値', icon: 'file-text' }] },
      { id: 'tgt', title: '対象端末（適用側）', icon: 'hard-drive', nodes: [
        { id: 'cse', title: 'Registry CSE', detail: 'GPO 一覧・条件で処理', icon: 'puzzle' },
        { id: 'reg', title: 'HKLM／HKCU', detail: 'ポリシー用レジストリ値', icon: 'database' },
        { id: 'app', title: 'OS／アプリ', detail: '対応した版が必要\n再読み込みも必要', icon: 'app-window' }] }
    ], links: [{ from: 'def', to: 'edt', label: '定義', n: 1 }, { from: 'edt', to: 'pol', label: '保存', n: 2 }, { from: 'pol', to: 'cse', label: '取得', n: 3 },
      { from: 'cse', to: 'reg', label: '構成', n: 4 }, { from: 'reg', to: 'app', label: '消費', n: 5 }] }] },

  { id: '46-administrative-templates-03', title: '定義を更新したときに変わるものと変わらないもの', message: 'ADMX・ADML を更新すると、エディターの表示とこれから保存する値が変わる',
    blocks: [{ type: 'topology', gap: 200, groups: [
      { id: 'src', title: '更新', icon: 'refresh-cw', nodes: [{ id: 'src', title: '定義の更新', detail: 'Central Store へ\n新しい ADMX・ADML を置く', icon: 'refresh-cw' }] },
      { id: 'rs', title: '更新の影響', icon: 'list-checks', nodes: [
        { id: 'chg', title: '変わるもの', detail: 'エディターの表示（名称・説明・入力欄）\n値の読み替え（有効・無効のときの値）\nこれから保存する値', tone: 'ok', icon: 'circle-check' },
        { id: 'keep', title: '変わらないもの', detail: 'GPO に保存済みの Registry.pol\n対象端末のレジストリの値と機能の動作\nADMX から消えた設定の値（端末に届き続ける）', icon: 'lock' }] }
    ], links: [{ from: 'src', to: 'chg', label: '変わる' }, { from: 'src', to: 'keep', label: '変わらない' }] }],
    footer: '対象端末に ADMX がなくても、ドメイン GPO のレジストリ設定は適用される\nCSE が読むのは Registry.pol で、ADMX はエディターが表示と保存のときに読む', footerStrong: true },

  { id: '46-administrative-templates-04', title: '定義の置き場所と設定の置き場所', message: 'Policies の下には、表示に使う定義と、端末へ届く設定を持つ GPO ごとのフォルダーが並ぶ',
    blocks: [{ type: 'nest', weights: [1], boxes: [
      { title: 'Policies', detail: '\\\\ad.example.com\\SYSVOL\\ad.example.com\\Policies\\', icon: 'folder', cols: 2, items: [
        { title: 'PolicyDefinitions（Central Store）', icon: 'book-open', items: [
          { title: '*.admx', detail: 'ポリシーの定義（言語に依存しない）' },
          { title: 'ja-JP\\*.adml', detail: '日本語の表示文字列' },
          { title: 'en-US\\*.adml', detail: '英語の表示文字列' },
          { title: '読むのは管理端末のエディター', detail: '表示のための入力', tone: 'acc' }] },
        { title: '{GPO 識別子}（GPO の GPT）', icon: 'folder', items: [
          { title: 'Machine\\Registry.pol', detail: 'コンピューター設定の値' },
          { title: 'User\\Registry.pol', detail: 'ユーザー設定の値' },
          { title: '読むのは対象端末の CSE', detail: '端末への設定の入力', tone: 'acc' }] }] }] }],
    footer: '2つは役割が違う：定義はエディターの表示に使い、設定は端末へ届く', footerStrong: true },

  { id: '46-administrative-templates-06', title: 'エディターが使う定義の参照先', message: 'ドメイン GPO の編集では、既定で Central Store の定義を使い、なければローカルの定義を使う',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: 'いいえなら、使う定義',
      steps: [
        { title: '編集するのはドメイン GPO か', detail: 'はい：次の判断へ' }, { title: 'ローカル優先が 1 ではないか', detail: 'はい：次の判断へ' },
        { title: '中央の定義があるか', detail: 'はい：Central Store を使う' }, { title: 'Central Store', detail: 'SYSVOL にある\n共有の定義集合', tone: 'ok' }],
      responses: [
        { title: 'ローカル GPO', detail: '編集する端末の\n定義を使う', tone: 'warn' },
        { title: 'ローカルの定義', detail: 'ローカル優先が\n1 のとき', tone: 'warn' },
        { title: 'ローカルの定義', detail: '中央の定義が\nないとき', tone: 'warn' }, null] }],
    footer: 'ローカルの定義は、管理端末のローカル PolicyDefinitions である\nローカル優先は EnableLocalStoreOverride で決まり、0 が既定、1 ならいつもローカルを使う', footerStrong: true },

  { id: '46-administrative-templates-07', title: '定義の更新方法：上書きと組み立て直し', message: '上書きではエラーが起き、新しいフォルダーを組み立てて切り替えれば古い版へ戻せる',
    blocks: [{ type: 'topology', gap: 150, groups: [
      { id: 'ow', title: '現用のフォルダーへ順に上書きする\n（重複や食い違いが起きる）', icon: 'triangle-alert', nodes: [
        { id: 'u1', title: '現用のフォルダー', detail: 'PolicyDefinitions\n古い定義が入っている', icon: 'folder' },
        { id: 'u2', title: '上書きを重ねる', detail: 'バージョンの違う\nファイルを順にコピーする', icon: 'copy' },
        { id: 'u3', title: 'エディターのエラー', detail: '重複した名前空間\nADML と ADMX の食い違い', icon: 'circle-x', tone: 'ng' }] },
      { id: 'nw', title: '新しいフォルダーを組み立てて切り替える\n（古いフォルダーへ戻せる）', icon: 'circle-check', nodes: [
        { id: 'n1', title: '1　新しいフォルダー', detail: 'バージョン名を付けて\nOS の基本のリリースを\nコピーする', icon: 'folder-plus' },
        { id: 'n2', title: '2　定義を加える', detail: 'OS の拡張と\nアプリの ADMX・ADML', icon: 'file-plus' },
        { id: 'n3', title: '3　名前を入れ替える', detail: '現用を前のバージョン名へ\n新しいフォルダーを\nPolicyDefinitions へ変える', icon: 'arrow-left-right', tone: 'ok' }] }
    ], links: [{ from: 'u1', to: 'u2' }, { from: 'u2', to: 'u3' }, { from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3' }] }] },

  { id: '46-administrative-templates-02', title: 'Central Store の管理境界', message: '管理者が整合した定義を Central Store に置き、エディターは既定でそれを読む',
    blocks: [{ type: 'topology', gap: 120, groups: [
      { id: 'src', title: '定義を置く側', icon: 'users', nodes: [
        { id: 'adm0', title: '管理者', detail: '整合した\n定義を置く', icon: 'user' },
        { id: 'osup', title: 'OS・製品の更新', detail: 'Central Store には\n自動で入らない', icon: 'download' }] },
      { id: 'dc', title: 'DC（SYSVOL）', icon: 'server', nodes: [
        { id: 'cs', title: 'Central Store', detail: 'SYSVOL にある\n共有の定義集合\nPolicyDefinitions\nDFSR で複製される', icon: 'book-open' },
        { id: 'pol', title: 'Registry.pol', detail: 'GPO の Machine・User\n定義を更新しても\n変わらない', icon: 'file-text' }] },
      { id: 'ad', title: '管理端末', icon: 'monitor', nodes: [
        { id: 'ed', title: 'ドメイン GPO の編集', detail: '既定の参照先：\nCentral Store\n中央がないとき：\nローカルの定義', icon: 'file-pen' },
        { id: 'lc', title: 'ローカルの定義', detail: 'ローカルの\nPolicyDefinitions', icon: 'folder' }] }
    ], links: [{ from: 'adm0', to: 'cs', label: '更新', n: 1 }, { from: 'osup', to: 'cs', label: '自動なし', dash: true },
      { from: 'cs', to: 'ed', label: '既定参照' }, { from: 'ed', to: 'pol', label: '保存' }, { from: 'lc', to: 'ed', label: '中央がないとき', dash: true }] }] },

  { id: '46-administrative-templates-09', title: '同じ設定が複数の場所に現れたときの結果', message: '同じ値の名前は優先度の高い GPO が勝ち、別の値の名前は共存する',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'c1', title: 'ケース 1：同じ値の名前', icon: 'equal', nodes: [
        { id: 'c1a', title: 'GPO A', detail: '優先度が低い\n値 X', icon: 'file-text' },
        { id: 'c1r', title: '高い方の値が結果', detail: '優先度の高い GPO B の\n値 Y が適用される', tone: 'ok' },
        { id: 'c1b', title: 'GPO B', detail: '優先度が高い\n値 Y', icon: 'file-text' }] },
      { id: 'c2', title: 'ケース 2：別の値の名前', icon: 'files', nodes: [
        { id: 'c2a', title: 'GPO A', detail: '値の名前 P', icon: 'file-text' },
        { id: 'c2r', title: '両方が共存する', detail: '別の値の名前なら\nどちらも端末に届く', tone: 'ok' },
        { id: 'c2b', title: 'GPO B', detail: '値の名前 Q', icon: 'file-text' }] },
      { id: 'c3', title: 'ケース 3：Computer と User', icon: 'split', nodes: [
        { id: 'c3a', title: 'Computer 設定', detail: 'HKLM へ書く', icon: 'monitor' },
        { id: 'c3r', title: '採用は読む側が決める', detail: 'CSE は1つにまとめない\n製品の仕様による', tone: 'warn' },
        { id: 'c3b', title: 'User 設定', detail: 'HKCU へ書く', icon: 'user' }] }
    ], links: [{ from: 'c1a', to: 'c1r' }, { from: 'c1b', to: 'c1r' }, { from: 'c2a', to: 'c2r' }, { from: 'c2b', to: 'c2r' }, { from: 'c3a', to: 'c3r' }, { from: 'c3b', to: 'c3r' }] }],
    footer: 'CSE は HKLM と HKCU の値を1つにまとめない\n例：「Download missing COM components」は両方を構成すると Computer Configuration が優先する', footerStrong: true },

  { id: '46-administrative-templates-10', title: '有効・無効・未構成で保存される内容', message: '有効は値を保存し、無効は削除の指示などを保存し、未構成は項目を持たない',
    blocks: [{ type: 'topology', gap: 70, groups: [
      { id: 'on', title: '有効（Enabled）', icon: 'circle-check', nodes: [
        { id: 'onb', title: 'Get-GPRegistryValue', detail: 'PolicyState：Set\nValue：1' },
        { id: 'ona', title: '保存される内容', detail: 'NoRun = 1 を\nRegistry.pol に保存する', icon: 'file-text' },
        { id: 'onc', title: '端末に届いたあと', detail: 'ファイル名を指定して実行する\n機能が使えなくなる' }] },
      { id: 'off', title: '無効（Disabled）', icon: 'circle-x', nodes: [
        { id: 'offb', title: 'Get-GPRegistryValue', detail: 'PolicyState：Delete\nValue は空' },
        { id: 'offa', title: '保存される内容', detail: '無効時の定義に従う\n削除の指示か別の値を保存する', icon: 'file-text' },
        { id: 'offc', title: '端末に届いたあと', detail: '削除の指示なら値が消え、\n別の値ならその値になる' }] },
      { id: 'nc', title: '未構成（Not Configured）', icon: 'circle-dashed', nodes: [
        { id: 'ncb', title: 'Get-GPRegistryValue', detail: '設定が見つからない\nエラーになる' },
        { id: 'nca', title: '保存される内容', detail: 'この GPO には\nこの設定の項目がない', icon: 'file-text' },
        { id: 'ncc', title: '端末に届いたあと', detail: 'この GPO は何も書かない\n上位 GPO の有効が残り得る' }] }
    ], links: [{ from: 'ona', to: 'onb', label: '読取' }, { from: 'ona', to: 'onc', label: '適用' }, { from: 'offa', to: 'offb', label: '読取' }, { from: 'offa', to: 'offc', label: '適用' }, { from: 'nca', to: 'ncb', label: '読取' }, { from: 'nca', to: 'ncc', label: '適用' }] }],
    footer: '中央が Registry.pol の内容、上が Get-GPRegistryValue の結果、下が端末に届いたあとの状態である', footerStrong: true },

  { id: '46-administrative-templates-05', title: 'ポリシー定義と Registry.pol の対応', message: '定義は表示名を ADML の文字列 ID で参照し、保存先のキーと値の名前を Registry.pol に使う',
    blocks: [{ type: 'topology', gap: 130, groups: [
      { id: 'a', title: 'Desktop.adml\n（言語ごとの文字列）', icon: 'languages', nodes: [{ id: 'as', title: 'NoRecycleBinIcon\nの文字列', detail: 'en-US：Remove Recycle Bin\nicon from desktop\nja-JP：デスクトップから [ごみ箱]\nアイコンを削除する', icon: 'languages' }] },
      { id: 'x', title: 'Desktop.admx のポリシー\nNoRecycleBinIcon', icon: 'book-open', nodes: [
        { id: 'cl', title: 'class', detail: 'User：ユーザー側の設定\nUser フォルダーの Registry.pol へ保存' },
        { id: 'dn', title: 'displayName', detail: '$(string.NoRecycleBinIcon)\nADML の文字列 ID を指す' },
        { id: 'ky', title: 'key', detail: 'Software\\Microsoft\\Windows\\\nCurrentVersion\\Policies\\NonEnum' },
        { id: 'vn', title: 'valueName', detail: '{645FF040-…}\nごみ箱の CLSID' }] },
      { id: 'p', title: 'User\\Registry.pol\n（保存される値）', icon: 'file-text', nodes: [{ id: 'ps', title: '保存される項目', detail: 'キー\n値の名前\n型とデータ', icon: 'file-text' }] }
    ], links: [{ from: 'dn', to: 'as', label: 'ID で参照' }, { from: 'ky', to: 'ps', label: '保存先' }, { from: 'vn', to: 'ps', label: '保存先' }] }] },

  { id: '46-administrative-templates-08', title: 'Registry.pol のファイル構造', message: 'Registry.pol は、署名とバージョンのヘッダーに、キーから値までの項目が続く',
    blocks: [{ type: 'matrix', labelWidth: 280, rowHeight: 96, columns: [{ title: '部分' }, { title: '形式と内容' }],
      rows: [
        { title: 'PReg　　1', cells: [{ title: 'ヘッダー', detail: '先頭の 8バイト' }, '署名：PReg（0x67655250）\n形式のバージョン：1\nGPO の世代とは別'] },
        { title: 'キー　　値の名前', cells: [{ title: 'キーと値の名前' }, 'UTF-16LE の文字列\nキーに HKLM・HKCU は含めず\nMachine・User で対象が決まる'] },
        { title: '型　　サイズ', cells: [{ title: '型とサイズ' }, '型：32ビットの数値（REG_DWORD や REG_SZ など）\nサイズ：データのバイト数（32ビット格納・上限 65,535B）'] },
        { title: 'データ', cells: [{ title: 'データ' }, 'バイト列\n型のとおりにレジストリへ書く'] }] }],
    footer: 'Registry.pol の並び：PReg　1　[ キー ; 値の名前 ; 型 ; サイズ ; データ ]', footerStrong: true },

  { id: '46-administrative-templates-11', title: '管理用テンプレートの障害を調べる順序', message: '障害の起きた所で、確かめる場所が変わる',
    blocks: [{ type: 'steps', numbered: true, responsesTitle: 'いいえなら、調べる場所',
      steps: [
        { title: '定義を読み込めるか', detail: 'はい：次の判断へ' }, { title: 'レジストリに値が届いたか', detail: 'はい：次の判断へ' },
        { title: '機能が値を採用したか', detail: 'はい：次の判断へ' }, { title: '解除すると意図した状態か', detail: 'はい：意図どおり' },
        { title: '意図どおり', detail: '解除後の状態も\n確認できる', tone: 'ok' }],
      responses: [
        { title: '定義の問題', detail: 'ADMX と ADML の組\n中央か端末かの参照先', tone: 'warn' },
        { title: '保存と適用の問題', detail: 'リンク・フィルター\nGPC・GPT の世代と CSE', tone: 'warn' },
        { title: '機能側の問題', detail: '対応 OS と値の型\nComputer と User の優先', tone: 'warn' },
        { title: '解除後に残る値', detail: '上位 GPO・ローカル GPO\nGPP・スクリプト・MDM', tone: 'warn' }, null] }],
    footer: '左の判断から順に進み、いいえになった判断の下の項目を調べる', footerStrong: true }
];
