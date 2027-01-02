# 測試工具

全部用**假資料**，不會連到正式的 Supabase。假資料裡的人名、金額、健康、保單都是編的。

這個專案是公開的：**不要把真實的帳戶、健康、保單、留言放進來**，測試要用的資料一律自己編。

## 改畫面時

```bash
node tools/ui/run.mjs --serve     # 開預覽：http://localhost:8765/?mock=home
node tools/ui/run.mjs             # 全部畫面測試（約 12 分鐘）
node tools/ui/run.mjs ui note     # 只跑這幾個，會印出細節
```

| 改到哪裡 | 至少跑 |
|---|---|
| 任何畫面 | `ui` `hit`（每一頁打得開、沒有錯誤） |
| 視窗、捲動 | `scroll` `ipad`，改很多時加 `monkey`（隨機亂點） |
| 首頁、貓咪、留言 | `note` `cloud` `over` `ann` `quick` `kiwi` |
| 財務 | `fin2`～`fin5` `plan` `plandel` `adj` |
| 料理 | `cost` `cut` `nut` `outui` `pairui` `rice2` |
| 備份還原、滑出去再回來 | `rest` `resume` |

`monkey` 和 `kiwi` 比較久，要點名才會跑。截圖在 `/tmp/pr1.png`～`pr5.png`，要用眼睛看過才算數。

預覽網址可以加的參數：`&view=finances`（直接開某一頁）、`&empty`（沒有留言）、`&many`（很多留言）、`&overlay`（滿版照片）、`&nosoon`（沒有倒數）、`&no24`、`&no26`（模擬還沒跑那份 SQL）。

- 新用到圖示時，要在 `preview/lucide-stub.js` 補一行，不然預覽會建不起來。
- 新增資料表時，要在 `preview/mock-supabase.js` 補假資料。
- 測試裡寫死日期時，用 `modules.mjs` 的 `startAt` 固定時間。

## 改資料庫時

```bash
bash tools/db-test.sh
```

從空的資料庫開始，照順序跑完 `supabase/` 所有 phase（16 之後的都跑兩次），再跑 `supabase/tests/security_tests.py`。新的 phase 檔會自動跑到，記得在安全測試加上對應的項目。需要 PostgreSQL 16。

## 測不到的

- 沒有 Safari，iPhone、iPad 專屬的問題要用真的手機確認
- 手機通知、即時同步，要在正式環境試

## 需要的套件

Claude 的環境已經裝好（`/opt/npm-tools`）。其他電腦要自己裝，再用 `TOOLS_MODULES` 指到那個 `node_modules`：

```bash
npm i --prefix ~/aoa-tools esbuild tailwindcss@4 react@19 react-dom@19 react-icons@5 playwright
npx --prefix ~/aoa-tools playwright install chromium
TOOLS_MODULES=~/aoa-tools/node_modules node tools/ui/run.mjs ui
```
