// 把 Supabase / 資料庫錯誤轉成看得懂的中文

const MAP: [RegExp, string][] = [
  [/Invalid login credentials/i, 'Email 或密碼不正確。'],
  [/Email not confirmed/i, '這個 Email 還沒完成驗證，請先到信箱點驗證連結。'],
  [/Email address not authorized/i, '系統目前無法寄信到這個 Email。請先把它加入 Supabase 團隊成員，或設定自訂寄信服務（見 docs/SETUP.md）。'],
  [/User already registered/i, '這個 Email 已經註冊過了，請直接登入。'],
  [/Password should be|weak.?password|password.*(characters|contain)/i, '密碼強度不足：至少 10 個字元，並同時包含英文字母與數字。'],
  [/New password should be different/i, '新密碼不能和舊密碼相同。'],
  [/rate limit|only request this after|too many requests|over_email_send_rate_limit/i, '操作太頻繁，請稍等一下再試。'],
  [/already in a household/i, '你已經加入一個家了，每個帳號目前只能加入一個。'],
  [/invalid or expired invitation/i, '邀請碼無效或已過期，請對方重新產生一組。'],
  [/too many active invitations/i, '目前已有 3 組有效的邀請碼，請先撤銷舊的再產生。'],
  [/not a member of this household|invitation not found/i, '你沒有這個家的權限。'],
  [/only the owner can change visibility/i, '只有建立者可以切換「個人／共同」。'],
  [/invalid household name/i, '家的名稱需要 1–60 個字。'],
  [/cannot be changed/i, '這個欄位建立後就不能修改。'],
  [/JWT expired|invalid JWT|refresh.?token|Auth session missing/i, '登入已逾時，請重新登入。'],
  [/Failed to fetch|NetworkError|Load failed|network|ERR_INTERNET/i, '網路連線中斷，請確認網路後再試一次。'],
  [/relation .* does not exist|Could not find the (table|function)|schema cache/i, '資料庫還沒更新：請先在 Supabase 執行最新的 SQL。'],
  [/fixed expense not found/i, '找不到這個固定支出，可能已被刪除。'],
  [/personal_payer/i, '個人支出的付款人只能是自己。'],
  [/insured person must be a household member/i, '被保險人必須是家庭成員。'],
  [/Payload too large|exceeded the maximum allowed size|entity too large/i, '檔案太大，單一檔案請在 10 MB 以內。'],
  [/mime type .* not supported|invalid mime/i, '只能上傳 PDF 或照片（JPG、PNG、HEIC）。'],
  [/invalid file path/i, '檔案路徑不正確，請重新上傳。'],
  [/row-level security|permission denied/i, '沒有權限執行這個操作。'],
  [/violates check constraint/i, '內容格式或長度不符合規定。'],
]

export function toMessage(err: unknown): string {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : ''
  for (const [re, msg] of MAP) if (re.test(raw)) return msg
  // 我們自己丟出的中文訊息直接顯示
  if (/[\u4e00-\u9fff]/.test(raw)) return raw
  return '發生錯誤，請稍後再試一次。'
}
