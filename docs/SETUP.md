# 設定步驟（只需要做一次）

## 1. GitHub
1. 用 jimmyshenny 帳號建立一個**空的** repo，名稱建議 `art-of-adulting`（GitHub 名稱不能有單引號和空格）。
2. 推送程式碼後，到 repo 的 **Settings → Pages → Build and deployment → Source** 選 **GitHub Actions**。
3. 之後每次推送到 `main`，Actions 會自動建置並部署。網址：`https://jimmyshenny.github.io/art-of-adulting/`
4. GitHub 帳號開啟雙重驗證（Settings → Password and authentication）。

## 2. Supabase（Dashboard）
1. **Authentication → URL Configuration**
   - Site URL：`https://jimmyshenny.github.io/art-of-adulting/`
   - Redirect URLs 加入：`https://jimmyshenny.github.io/art-of-adulting/`、`http://localhost:5173/`
   - 沒設定的話，驗證信和重設密碼信的連結會導到錯的地方。
2. **Authentication → Sign In / Providers → Email**
   - 確認「Confirm email」是開啟的。
   - 密碼最短長度設為 10，密碼規則選「字母＋數字」。（前端已經檢查一次，這裡是資料庫端的第二道檢查。）
3. **收得到驗證信**：Supabase 預設的寄信服務只會寄給**組織團隊成員**的信箱，每小時也只能寄少量信件。
   - 最簡單：Organization settings → Team，把 Jimmy 和 Shenny 註冊 App 用的 Email 都邀請進團隊。
   - 之後如果要邀請其他家人，再設定自訂 SMTP（例如 Resend、Brevo）。
4. 兩個人都註冊完成後（選做，建議）：關閉「Allow new users to sign up」，避免陌生人註冊。之後要邀請家人時再打開。
5. Supabase 帳號開啟 MFA（Account → Security）。

## 3. 本機開發（選做）
```bash
cp .env.example .env.local   # 填入 Publishable key
npm install
npm run dev
```

## 金鑰規則
- 前端只能使用 **Publishable key**（`sb_publishable_`）。它本來就會出現在瀏覽器，安全性由 RLS 保護。
- **Secret key（`sb_secret_`）、service_role key、資料庫密碼**：絕對不能放進程式碼、`.env.production` 或 GitHub。
- 如果不小心外流：Supabase → Project Settings → API Keys → 立刻重新產生（rotate），再檢查 GitHub 歷史紀錄。
