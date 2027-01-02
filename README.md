# 鳴日之心 家庭小窩
（原名 THE ART OF ADULTING）
**Jimmy & Shenny · Our Marriage Handbook**

兩個人一起建立生活的數位手冊。React + TypeScript + Vite + Tailwind CSS + Supabase，部署在 GitHub Pages。

- 設定步驟：[docs/SETUP.md](docs/SETUP.md)
- 安全檢查：[docs/SECURITY.md](docs/SECURITY.md)
- 資料庫：[supabase/phase1.sql](supabase/phase1.sql)
- 預覽與測試（假資料）：[tools/README.md](tools/README.md)

## 資料夾結構
```
src/
  lib/          supabase 連線、型別、日期、錯誤訊息、邀請碼工具
  context/      登入狀態（AuthContext）、家庭與成員（HouseholdContext）
  components/   UI 元件、版面（側邊欄／底部導覽）、Toast
  features/     各功能模組（tasks：待辦 + 即時同步）
  pages/        登入、重設密碼、建立／加入家、首頁、設定、尚未開放的章節
supabase/       資料庫 SQL（依 Phase 編號）
docs/           設定與安全文件
```

## 開發進度
- [x] Phase 1：登入／註冊／Email 驗證／重設密碼、建立家、邀請碼加入、個人與共同權限、首頁 Dashboard、共同待辦（即時同步）
- [x] Phase 2：財務（支出、預算、固定支出、自動扣款）、家庭任務（分類、重複）、共同採買清單、筆記
- [x] Phase 3：料理（食譜、評分、每週菜單、依預算排、購買清單）、保險（保單、待確認事項、私人文件、保費連動固定支出）
- [x] Phase 4：Grow Together（每月成長計畫：弱點 → 本月特質 → 月底回顧；特質庫、研讀資料、研讀心得）
- [ ] Phase 5：完整測試、PWA 離線、部署文件
