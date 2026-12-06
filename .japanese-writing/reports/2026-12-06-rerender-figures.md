# 描き直しが要る図（用語の置き換え、2026-12-06）

`claude/term-check` ブランチで用語を置き換えたとき、図の定義（`diagrams/svg/*.mjs`）の文字も変えた。PNG（`images/`）は描き直していないので、図の中の文字は古い語のままになっている。Windows の環境（本の図と同じフォント）で、次の図を描き直して差し替える。

対象は 28 章、80 枚。クラウドの環境で文字のはみ出しの検査（`layout issues`。Yu Gothic UI の字幅で見積もる）を 28 章すべてで行い、置き換えで長くなった 8 枚の文字を短くして、0 件にしてある（2026-12-06）。

## 手順

1. リポジトリの根で、変えた章の図を `out` に描く。各章の最後の行の `layout issues` が 0 でないときは、文字がはみ出しているので、図の定義の文字を短くする。

   ```powershell
   $stems = @('01-domains-forests', '08-rpc', '12-replication-topology', '14-operations-masters', '15-global-catalog', '17-directory-search', '21-ad-lds', '22-ad-design-decisions', '23-functional-levels', '25-domain-join-secure-channel', '27-recovery-recycle-bin', '28-domain-rename', '32-ntlm-authentication', '36-security-identifiers', '37-access-tokens', '42-core-group-policy', '49-software-installation', '60-privileged-access', '61-windows-laps', '62-security-attacks-defense-tier-model', '63-ad-hardening', '64-tier-model', '65-paw-build-example', '66-post-compromise-forest-recovery', '68-routine-operations', '74-windows-server-2025-migration', '75-forest-restructuring-migration', 'appendix-a-ntds-diagnostics')
   foreach ($s in $stems) { node tools/svgfig/render.mjs $s out --png }
   ```

2. 下の一覧の PNG だけを、`out` から `images/` の同じ名前のファイルに置き換える（ほかの図は変えていない）。

   ```powershell
   Get-Content .japanese-writing/reports/2026-12-06-rerender-figures.md | Select-String -Pattern '^- `(.+)`$' | ForEach-Object { $id = $_.Matches[0].Groups[1].Value; Copy-Item "out/$id.png" "images/$id.png" }
   ```

画面の写し（`images/captures/`）は描き直せない。題を変えた画面（第66章の画面66-1、66-2、66-5a、66-11、66-14 など）は、画面の中のコメントやコマンドの出力が元の語のままでもよい（画面の内容は実際の出力のため）。

## 図の一覧

### 01-domains-forests（1 枚）

- `01-domains-forests-14`

### 08-rpc（1 枚）

- `08-rpc-08`

### 12-replication-topology（4 枚）

- `12-replication-topology-04`
- `12-replication-topology-12`
- `12-replication-topology-32`
- `12-replication-topology-39`

### 14-operations-masters（6 枚）

- `14-operations-masters-02`
- `14-operations-masters-09`
- `14-operations-masters-16`
- `14-operations-masters-17`
- `14-operations-masters-19`
- `14-operations-masters-20`

### 15-global-catalog（3 枚）

- `15-global-catalog-03`
- `15-global-catalog-04`
- `15-global-catalog-10`

### 17-directory-search（9 枚）

- `17-directory-search-05`
- `17-directory-search-07`
- `17-directory-search-14`
- `17-directory-search-23`
- `17-directory-search-24`
- `17-directory-search-27`
- `17-directory-search-29`
- `17-directory-search-36`
- `17-directory-search-38`

### 21-ad-lds（3 枚）

- `21-ad-lds-09`
- `21-ad-lds-14`
- `21-ad-lds-15`

### 22-ad-design-decisions（1 枚）

- `22-ad-design-decisions-01`

### 23-functional-levels（1 枚）

- `23-functional-levels-08`

### 25-domain-join-secure-channel（4 枚）

- `25-domain-join-secure-channel-01`
- `25-domain-join-secure-channel-02`
- `25-domain-join-secure-channel-06`
- `25-domain-join-secure-channel-08`

### 27-recovery-recycle-bin（1 枚）

- `27-recovery-recycle-bin-16`

### 28-domain-rename（1 枚）

- `28-domain-rename-22`

### 32-ntlm-authentication（2 枚）

- `32-ntlm-authentication-05`
- `32-ntlm-authentication-06`

### 36-security-identifiers（2 枚）

- `36-security-identifiers-01`
- `36-security-identifiers-08`

### 37-access-tokens（3 枚）

- `37-access-tokens-01`
- `37-access-tokens-04`
- `37-access-tokens-08`

### 42-core-group-policy（1 枚）

- `42-core-group-policy-08`

### 49-software-installation（2 枚）

- `49-software-installation-03`
- `49-software-installation-07`

### 60-privileged-access（4 枚）

- `60-privileged-access-01`
- `60-privileged-access-04`
- `60-privileged-access-05`
- `60-privileged-access-18`

### 61-windows-laps（1 枚）

- `61-windows-laps-05`

### 62-security-attacks-defense-tier-model（9 枚）

- `62-security-attacks-defense-tier-model-01`
- `62-security-attacks-defense-tier-model-05`
- `62-security-attacks-defense-tier-model-22`
- `62-security-attacks-defense-tier-model-24`
- `62-security-attacks-defense-tier-model-26`
- `62-security-attacks-defense-tier-model-27`
- `62-security-attacks-defense-tier-model-29`
- `62-security-attacks-defense-tier-model-30`
- `62-security-attacks-defense-tier-model-31`

### 63-ad-hardening（3 枚）

- `63-ad-hardening-01`
- `63-ad-hardening-09`
- `63-ad-hardening-10`

### 64-tier-model（2 枚）

- `64-tier-model-03`
- `64-tier-model-09`

### 65-paw-build-example（3 枚）

- `65-paw-build-example-02`
- `65-paw-build-example-14`
- `65-paw-build-example-23`

### 66-post-compromise-forest-recovery（8 枚）

- `66-post-compromise-forest-recovery-01`
- `66-post-compromise-forest-recovery-02`
- `66-post-compromise-forest-recovery-13`
- `66-post-compromise-forest-recovery-14`
- `66-post-compromise-forest-recovery-16`
- `66-post-compromise-forest-recovery-22`
- `66-post-compromise-forest-recovery-25`
- `66-post-compromise-forest-recovery-26`

### 68-routine-operations（2 枚）

- `68-routine-operations-04`
- `68-routine-operations-10`

### 74-windows-server-2025-migration（1 枚）

- `74-windows-server-2025-migration-02`

### 75-forest-restructuring-migration（1 枚）

- `75-forest-restructuring-migration-06`

### appendix-a-ntds-diagnostics（1 枚）

- `appendix-a-ntds-diagnostics-01`
