# RO .68 試點證據包（2026-12-27）

## 結論

- **.68 尚不能成為可信候選基線**：離線閘門 11/16 通過、5 項紅燈。紅燈未清前不建議當基線往上疊版。
- 本試點只新增 `tools/roctl.cjs` 與 `package.json`，未改 helper 行為、未分配版號、未合併 canonical、未改 PR #7。
- 離線結果不證明實機行為；.66–.68 皆未實機驗證。

## 基線與 status（即時重查）

- 基線：`claude/raid-boss-nav` @ `b8e26c3d07454ccc92fe3314b8c8442147f5171f`，v2.0.24.68，2026-12-27 00:40 台北時間；無 .69。
- 全分支（6）：`claude/raid-boss-nav` .68；`upstream/ui-v2.0.18.12` .65（67316e36）；`feature/auto-sell`（16ea02d6，2026-12-14）；`feature/auto-sell-equipment`（52ca0533，2026-12-14）；`main` v2.0.18（4d310fd0）；`upstream/hans-auto-sell`（8a096bc9）。
- Open PR：upstream #7 head=`upstream/ui-v2.0.18.12`@.65，標題／內文停在 v2.0.18.22；#6 亦 open（舊 auto-sell 分支）。
- 分支 tip 無同版號碰撞（僅 tip 範圍；歷史同號 .26/.27 已知）。
- Unknown：Toby 實際安裝版、本機未推送版，GitHub 看不到。
- `roctl status` 在本環境未認證呼叫 GitHub API 被 rate limit（HTTP 403）；工具已支援 `GITHUB_TOKEN` 環境變數，上表由 GitHub connector 即時查證。

## verify（沙箱執行，jsdom 31.3.0）

通過（11）：userscript 語法、console 語法、userscript 版號一致（2.0.24.68）、@match 範圍（4 個遊戲網域、無 localhost）、面板函數存在、5/8 測試（captain-navigation、card-synthesis、raid-any-queue、raid-loot-roll、raid-navigation）、package.json 已宣告 jsdom（本試點新增；原 repo 缺失）。

紅燈（5）與根因分類：

1. `console-script.js` 版號停在 2.0.18.22，與 userscript .68 不一致（入口未同步）。
2. `@updateURL`/`@downloadURL` 指向 `upstream/ui-v2.0.18.12` 分支（.65），未 commit 固定；Tampermonkey 自動更新可能把 .68 降回 .65。
3. `tests/keep-difficulty-gear.cjs` 失敗：預期選中 [0,6]、實際 []；測試 config 與賣裝流程已跟不上現行程式（harness 過期，未證明產品 bug）。
4. `tests/merchant.cjs` 失敗：切片程式引用 `window` 未定義（harness 切片邊界過期）。
5. `tests/raid-fallback.cjs` 失敗：切片程式引用 `isShopWindowOpen` 未定義（harness 切片邊界過期）。

## 安裝／rollback（commit 固定連結，已抓取驗證）

- 安裝 .68：https://raw.githubusercontent.com/toby-0820/ro-survivors-helper/b8e26c3d07454ccc92fe3314b8c8442147f5171f/ro-survivors-helper.user.js
  - @version 與 SCRIPT_VERSION 皆 2.0.24.68；1,485,593 bytes；sha256 `88f58af6f9b28886f5e134f7c045acad725b2b5cb21ab3c1d775901e68557fe9`；blob `b903190bb6a75a718d8f68702cc7b31e014acafc` 與 tree 一致。
  - 警告：因 @updateURL 指向 .65 分支，安裝後自動更新可能降版；修 updateURL 前請留意 Tampermonkey 更新提示。
- Rollback .67：https://raw.githubusercontent.com/toby-0820/ro-survivors-helper/0a0d7061cdef944566605817101d40e3b27ec07e/ro-survivors-helper.user.js
  - 版號皆 2.0.24.67；1,481,871 bytes；sha256 `7b3ea7c9be9f77a09d8f005e0a301d8d6da94a499e3a1adcd7b16a9a7b278c19`。

## 未驗證事項

- .66 綜合配對、.67 入場費跳過、.68 王招逃離：皆未實機驗證。
- 3 個失敗測試是 harness 過期還是產品回歸，未定論；需先修 harness 或取得實機地面真相，不猜修。
- Toby 安裝版與本機未推送版 unknown。

## 下一步建議（需另行確認）

1. 修 @updateURL 指向正確分支或 commit 固定（防降版），同步 console-script 版號。
2. 修 3 個過期測試 harness，讓 `roctl verify` 全綠後再談基線。
3. 實機驗證 .68 一個完整循環後，才把 .68 升為候選基線。
