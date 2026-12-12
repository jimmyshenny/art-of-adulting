# Security checklist · Phase 1

狀態：PASS（已實際測試通過）／FAIL／NOT TESTED（尚未測試）。
**還沒有任何一項標成 PASS 之前，請不要放入真實的財務或保險資料。**

## A. Phase 1 SQL 審查（2026/12/11）

| 項目 | 結果 |
|---|---|
| 5 張表都啟用 RLS | ✅ 有 |
| anon（未登入）沒有任何表格權限 | ✅ `revoke all ... from anon` |
| 欄位層級授權（invitation 的 `code_hash` 前端讀不到） | ✅ |
| 建立家、邀請、加入都走 security definer 函式，並設定 `search_path = ''` | ✅ |
| `owner_id`／`household_id` 建立後不可修改（trigger） | ✅ |
| 個人任務只有擁有者看得到；共同任務只限同一個家 | ✅ |
| 指派對象必須是同一個家的成員 | ✅ |
| 邀請碼只存 SHA-256 雜湊、7 天有效、只能用一次、最多 3 組 | ✅ |
| Realtime 只發布 household_tasks，仍受 RLS 保護 | ✅ |

**低風險、暫不處理（記錄下來）：**
1. `is_household_member`、`is_user_in_household`、`shares_household_with` 開放給已登入者呼叫，理論上可以用來確認「某個 ID 是否屬於某個家」。需要先知道對方的 UUID，風險很低。
2. 共同任務另一半也可以刪除（符合「共同資料雙方都可編輯」的規格），前端有確認視窗。
3. `accept_invitation` 沒有次數限制，但邀請碼有約 59 bits 的隨機性，無法暴力猜中。
4. 任何人都能註冊帳號（但看不到你們的資料）。建議兩人註冊完後關閉註冊，見 SETUP.md。

## B. 前端安全措施
- 只使用 Publishable key；程式啟動時偵測到 `sb_secret_` 會拒絕執行。
- GitHub Actions 會掃描原始碼與建置結果，發現 Secret key 就停止部署。
- 正式網站加上 Content-Security-Policy：只能連到自己的 Supabase 專案。
- 所有權限判斷都在資料庫（RLS），前端隱藏按鈕只是介面輔助。
- 更新任務只送出有授權的欄位；邀請碼明碼只顯示一次。
- 不在 console 印出 token 或個人資料。

## C. 上線前測試（需要兩個真實帳號）

| # | 測試 | 狀態 |
|---|---|---|
| 1 | 另一個帳號看不到 Shenny 的「只有我」資料 | PASS（2026/12/11，用測試帳號實測） |
| 2 | Shenny 看不到另一個帳號的「只有我」資料 | 本機模擬 PASS；Jimmy 加入後再確認 |
| 3 | 未登入者讀不到任何資料表 | NOT TESTED |
| 4 | 其他家的使用者讀不到我們的共同任務 | NOT TESTED |
| 5 | 改 ID 也無法修改別人的個人任務 | NOT TESTED |
| 6 | 保險文件無公開網址 | 本機模擬 PASS；線上待測 |
| 7 | 無法自行修改成員、owner 或 household_id | NOT TESTED |
| 8 | GitHub 與前端 bundle 沒有 Secret key | 自動掃描（每次部署） |
| 9 | 所有資料表都有 RLS（Supabase Security Advisor） | PASS：0 errors（2026/12/11） |
| 10 | 重設密碼與邀請連結：過期、重複使用會失敗 | NOT TESTED |

## C1. Security Advisor 警告說明（2026/12/11：0 errors、15 warnings）

| 警告 | 處理 |
|---|---|
| `rls_auto_enable()` 可被呼叫（2 個） | 已修正：phase5_hardening.sql 收回執行權限（自動啟用 RLS 照常運作） |
| Signed-In Users Can Execute SECURITY DEFINER（12 個） | 刻意保留。這些是登入者本來就要用的功能（建立家、邀請、加入、已繳記帳、自動扣款），或 RLS 判斷權限要用的函式；每個函式內部都會自己檢查身分，本機測試 89 項通過 |
| Leaked Password Protection Disabled | 免費方案無法開啟（Pro 方案才有）。目前用前端規則：至少 10 字元、要有英文和數字 |

## C2. 本機模擬測試（2026/12/11，Phase 1 ~ 4）

用 PostgreSQL 16 模擬 Supabase 的 `auth.uid()`、`anon`、`authenticated` 角色，實際執行 phase1.sql 與 phase2a_finances.sql，
再用 4 個假帳號（Shenny、Jimmy、其他家的人、新帳號）測試：**124/124 PASS**。
測試程式：`supabase/tests/security_tests.py`。

涵蓋：個人支出／待辦／固定支出／預算互相看不到、未登入讀不到、其他家讀不到也寫不進、改 ID 改不到、
無法偽造 owner_id／household_id、非建立者不能切換個人／共同、付款人必須是家庭成員、
無法自己加成員或升級成 owner、邀請碼用過／過期／亂猜都無效、讀不到邀請碼雜湊、
繳費函式不能動別人的個人項目、自動扣款不會重複記帳、
採買清單只有家庭成員看得到、個人筆記另一半看不到、重複任務完成後只產生一次下一筆、
個人食譜和它的食材另一半看不到、個人食譜不能放進共同菜單、不能冒用別人的名義評分、
個人保單／文件／待確認事項另一半看不到、保單文件 bucket 為私人、無法上傳到別人的保單、亂寫的檔案路徑一律拒絕、只接受 PDF 與圖片、
個人研讀心得另一半看不到、實踐紀錄預設只有自己看得到且分享後對方也不能修改、研讀資料只接受 https 連結、
每月成長計畫（弱點、回顧）預設只有自己看得到、分享後另一半也不能替你寫回顧、
感謝紀錄「只有我」另一半看不到、分享後也不能修改。

注意：這是本機模擬，不等於線上 Supabase 已通過。上線前仍要用兩個真實帳號做 C 表的測試。

## D. 備份
- 免費方案沒有自動備份。設定頁有「下載完整備份」（.json）和「支出 CSV」。
- 備份只包含共同資料和匯出者自己的個人資料，兩個人都要各自備份。
- 保單 PDF／照片不在備份檔中，要個別下載。
- 超過 30 天沒備份，首頁會提醒。
- 還原：目前尚未提供一鍵還原；備份檔是完整的資料表內容，必要時可以用來重建。
- GitHub 不是資料庫備份；備份檔不要放進 repo。

## 離線可看（Offline）

- `public/sw.js` 只快取 App 本身（網頁、程式、圖示），**不攔截任何 Supabase 請求**。
- 資料的離線快取在 `src/lib/offlineCache.ts`：只存成功的讀取（GET `/rest/v1/`），依登入者 id 分開存在這台裝置的 Cache Storage。
- 不存：登入／token、RPC、寫入、Storage 簽名網址，以及任何查詢參數含 `policy_number` 的請求（保單號碼不會留在裝置上）。
- 登出（或 Supabase 通知 SIGNED_OUT）時整個資料快取會被刪除。
- 離線時無法新增或修改；token 過期且離線時，只會沿用裝置上已存的登入狀態顯示快取資料，恢復連線後由 Supabase 重新驗證。
- 已測試：線上讀取會存快取、離線改用快取、不同使用者讀不到彼此的快取、含保單號碼的查詢不快取、寫入離線會失敗、登出後快取清空。

## 紀念日與回憶（Phase 7）

- `anniversaries`、`memories` 與其他資料相同：個人的只有自己看得到，只有建立者能改共同／個人。
- 回憶照片放在私人 bucket `memory-photos`，路徑 `<household_id>/<memory_id>/<隨機檔名>.jpg`，只能用 10 分鐘簽名網址讀取。
- 照片上傳前在手機上縮到長邊 1600px 並重新編碼成 JPEG，會去掉 GPS 等 EXIF 資訊；資料庫與 bucket 都限制單張 5 MB、只接受 JPEG/PNG/WebP、每則最多 9 張。
- 照片的權限跟著回憶：看得到回憶才看得到、加得了照片。
- 離線快取不存照片簽名網址，離線時看不到照片。
- 已測試：個人回憶與照片另一半看不到、其他家無法讀寫、路徑必須與回憶相符、亂寫的路徑一律拒絕、bucket 不公開、刪除回憶時照片紀錄一起刪除。
