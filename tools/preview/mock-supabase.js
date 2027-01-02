// 預覽和測試用的假 Supabase：人名、金額、健康、保單全部是編的，不會出現在正式網站
const params = new URLSearchParams(location.search)
const scenario = location.hash.slice(1) || params.get('mock') || 'home'
const ME = 'u-an', LE = 'u-le', HID = 'h-1'
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const now = new Date().toISOString()
const _m = (o) => { const d = new Date(); const x = new Date(d.getFullYear(), d.getMonth() + o, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-01` }
const THIS_MONTH = _m(0), PREV_MONTH = _m(-1), PREV2_MONTH = _m(-2)
const WEEK = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10) })()

const svg = (a, b) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><circle cx="300" cy="80" r="40" fill="#fff" opacity=".5"/></svg>`)
const PHOTO = { 'p1': svg('#9DBBC8', '#F3D9B1'), 'p2': svg('#D4C5AC', '#6F8790'), 'p3': svg('#E8C4B8', '#3F5B68'), 'p4': svg('#B8D0DB', '#F8F5EF'), 'p5': svg('#6B5E4B', '#D4C5AC') }
const ago = (min) => new Date(Date.now() - min * 60000).toISOString()
const db = {
  household_messages: new URLSearchParams(location.search).has('empty') ? [] : [
    ...(new URLSearchParams(location.search).has('many') ? Array.from({ length: 70 }, (_, i) => ({ id: 'mm' + i, household_id: 'h-1', author_id: i % 3 ? 'u-le' : 'u-an', body: '第 ' + (i + 1) + ' 句話', created_at: ago(60 * 24 * 3 + (70 - i) * 50), seen_at: ago(60) })) : []),
    { id: 'm1', household_id: 'h-1', author_id: 'u-le', body: '早餐在桌上，記得吃', created_at: ago(60 * 27), seen_at: ago(60 * 26) },
    { id: 'm2', household_id: 'h-1', author_id: 'u-an', body: '好好吃！謝謝你 ❤️', created_at: ago(60 * 25), seen_at: ago(60 * 24) },
    { id: 'm3', household_id: 'h-1', author_id: 'u-le', body: '今天下班會晚一點，我順便買牛奶回來～', created_at: ago(5), seen_at: null },
  ],
  household_pet: [{ household_id: 'h-1', name: 'Kiwi', earned: 63, eaten: 60, last_earned_by: 'u-le', last_fed_by: 'u-le', last_fed_at: new Date(Date.now() - 25 * 60000).toISOString() }],
  nutrition_targets: [{ household_id: 'h-1', user_id: 'u-an', sex: 'female', age_group: '19-30', activity: 'moderate', kcal: null, protein_g: null }, { household_id: 'h-1', user_id: 'u-le', sex: 'male', age_group: '19-30', activity: 'moderate', kcal: null, protein_g: null }],
  household_info: scenario === 'empty' ? [] : [
    { id: 'hi1', household_id: 'h-1', owner_id: 'u-an', kind: 'appliance', title: '客廳冷氣', model: '範例型號 A-100', store: '範例電器行', phone: '0800-000-000', start_date: iso(-300), end_date: iso(795), notes: '保固書放在玄關抽屜' },
    { id: 'hi2', household_id: 'h-1', owner_id: 'u-le', kind: 'appliance', title: '洗衣機', model: null, store: null, phone: null, start_date: iso(-1090), end_date: iso(6), notes: null },
    { id: 'hi3', household_id: 'h-1', owner_id: 'u-le', kind: 'contact', title: '房東', model: null, store: null, phone: '0912-345-678', start_date: null, end_date: null, notes: '週日不接電話' },
    { id: 'hi4', household_id: 'h-1', owner_id: 'u-an', kind: 'date', title: '租約到期', model: null, store: null, phone: null, start_date: null, end_date: iso(27), notes: '要提前兩個月通知' },
  ],
  health_profiles: [
    { id: 'hp1', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', blood_type: 'O', allergies: '範例過敏原', conditions: null, doctors: '範例診所 陳醫師', emergency_contact: '媽媽 0912-345-678', notes: null, updated_at: now },
  ],
  medications: [
    { id: 'md1', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', name: '範例藥品', dosage: '1 顆', frequency: '睡前', start_date: iso(-5), end_date: iso(9), notes: null },
  ],
  health_visits: [
    { id: 'hv1', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', visit_date: iso(-5), clinic: '範例診所', department: '家醫科', reason: '範例就診原因', doctor_notes: '範例醫囑', prescription: '範例藥膏', cost: 150, next_visit: iso(9), claimable: false, checkup_id: null },
    { id: 'hv2', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', visit_date: iso(-170), clinic: '範例牙醫', department: null, reason: '洗牙', doctor_notes: '牙齦有點發炎，記得用牙線', prescription: null, cost: 0, next_visit: null, claimable: false, checkup_id: 'hc1' },
    { id: 'hv3', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', visit_date: iso(-352), clinic: '範例牙醫', department: null, reason: '洗牙', doctor_notes: '狀況良好', prescription: null, cost: 0, next_visit: null, claimable: false, checkup_id: 'hc1' },
  ],
  health_checkups: [
    { id: 'hc1', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', kind: 'dental', title: '洗牙', last_date: iso(-170), interval_months: 6, next_due: iso(12), notes: null },
    { id: 'hc2', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', kind: 'vaccine', title: '流感疫苗', last_date: iso(-380), interval_months: 12, next_due: iso(-15), notes: null },
  ],
  household_home: [{ household_id: 'h-1', photo: PHOTO.p3, photo_focus: 'center', layout: new URLSearchParams(location.search).has('overlay') ? 'overlay' : 'split', verse_text: '愛是永恆的', verse_ref: '林前13:8' }],
  activity_log: [
    { id: 'ac0', household_id: 'h-1', actor_id: null, entity: 'notice', action: 'insert', row_id: null, title: '新功能上線：手機通知！到「設定 → 通知」按「開啟通知」，之後對方更新共同的東西時，你的 iPhone 就會收到通知', detail: '記得要從主畫面的 App 圖示打開，才能開啟通知喔', created_at: new Date(Date.now() - 60000).toISOString() },
    { id: 'ac1', household_id: 'h-1', actor_id: 'u-le', entity: 'shopping', action: 'bought', row_id: null, title: '牛奶 x2', detail: null, created_at: new Date(Date.now() - 5 * 60000).toISOString() },
    { id: 'ac2', household_id: 'h-1', actor_id: 'u-le', entity: 'expense', action: 'insert', row_id: null, title: '晚餐', detail: 'NT$420', created_at: new Date(Date.now() - 42 * 60000).toISOString() },
    { id: 'ac3', household_id: 'h-1', actor_id: 'u-le', entity: 'goal_entry', action: 'insert', row_id: null, title: '請朋友來家裡吃飯', detail: '+1', created_at: new Date(Date.now() - 180 * 60000).toISOString() },
    { id: 'ac4', household_id: 'h-1', actor_id: 'u-le', entity: 'task', action: 'complete', row_id: null, title: '倒垃圾', detail: null, created_at: new Date(Date.now() - 1200 * 60000).toISOString() },
    { id: 'ac5', household_id: 'h-1', actor_id: 'u-le', entity: 'note', action: 'delete', row_id: null, title: '週末要討論的事', detail: null, created_at: new Date(Date.now() - 1560 * 60000).toISOString() },
    { id: 'ac6', household_id: 'h-1', actor_id: 'u-le', entity: 'memory', action: 'insert', row_id: null, title: '第一次一起去墾丁', detail: null, created_at: new Date(Date.now() - 4320 * 60000).toISOString() },
  ],
  goals: [
    { id: 'g1', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', title: '一起讀完 1 本書', why: '想找時間一起看書聊天。', kind: 'count', target_count: 1, unit: '個', target_amount: null, habit_period: null, habit_times: null, due_date: '2027-08-31', status: 'active', done_at: null, created_at: '2026-12-01T00:00:00Z' },
    { id: 'g2', household_id: 'h-1', owner_id: 'u-le', visibility: 'shared', title: '請朋友來家裡吃飯', why: null, kind: 'count', target_count: 3, unit: '次', target_amount: null, habit_period: null, habit_times: null, due_date: '2027-12-31', status: 'active', done_at: null, created_at: '2026-12-01T00:00:00Z' },
    { id: 'g3', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', title: '蜜月基金', why: null, kind: 'money', target_count: null, unit: null, target_amount: 100000, habit_period: null, habit_times: null, due_date: '2027-06-30', status: 'active', done_at: null, created_at: '2026-11-01T00:00:00Z' },
    { id: 'g4', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', title: '一起散步', why: null, kind: 'habit', target_count: null, unit: null, target_amount: null, habit_period: 'week', habit_times: 3, due_date: null, status: 'active', done_at: null, created_at: '2026-11-01T00:00:00Z' },
  ],
  goal_entries: [
    { id: 'ge1', goal_id: 'g2', created_by: 'u-le', entry_date: iso(-5), amount: null, count: 1, note: '請同事來吃火鍋', created_at: now },
    { id: 'ge2', goal_id: 'g3', created_by: 'u-an', entry_date: iso(-20), amount: 30000, count: 1, note: '年終獎金', created_at: now },
    { id: 'ge3', goal_id: 'g3', created_by: 'u-le', entry_date: iso(-3), amount: 12000, count: 1, note: null, created_at: now },
    { id: 'ge4', goal_id: 'g4', created_by: 'u-an', entry_date: iso(0), amount: null, count: 1, note: null, created_at: now },
    { id: 'ge5', goal_id: 'g4', created_by: 'u-le', entry_date: iso(-8), amount: null, count: 1, note: null, created_at: now },
  ],
  goal_steps: [
    { id: 'gs1', goal_id: 'g1', title: '一起去書店挑書', position: 0, is_done: true, done_by: 'u-le', done_at: now },
    { id: 'gs2', goal_id: 'g1', title: '每週讀一章', position: 10, is_done: false, done_by: null, done_at: null },
    { id: 'gs3', goal_id: 'g1', title: '讀完聊心得', position: 20, is_done: false, done_by: null, done_at: null },
  ],
  anniversaries: [
    { id: 'an1', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', title: '結婚紀念日', kind: 'anniversary', event_date: '2027-05-05', yearly: true, note: null, created_at: '2026-12-01' },
    ...(new URLSearchParams(location.search).has('nosoon') ? [] : [{ id: 'an2', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', title: '小樂生日', kind: 'birthday', event_date: iso(9).replace(/^\d{4}/, '1995'), yearly: true, note: null, created_at: '2026-12-01' }]),
    { id: 'an3', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', title: '交往紀念日', kind: 'anniversary', event_date: iso(70).replace(/^\d{4}/, '2022'), yearly: true, note: null, created_at: '2026-12-01' },
  ],
  memories: [
    { id: 'me1', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', title: '求婚成功', body: '範例回憶：天氣很好，散步完一起吃了宵夜。', memory_date: '2026-10-18', place: '河邊', created_at: now },
    { id: 'me2', household_id: 'h-1', owner_id: 'u-le', visibility: 'shared', title: '第一次一起去墾丁', body: '範例回憶：曬到脫皮。', memory_date: '2025-07-12', place: '墾丁', created_at: now },
    { id: 'me3', household_id: 'h-1', owner_id: 'u-an', visibility: 'shared', title: '第一次約會', body: null, memory_date: '2022-02-19', place: '台北', created_at: now },
  ],
  memory_photos: ['p1','p2','p3','p4','p5'].map((p, i) => ({ id: 'ph' + i, memory_id: i < 5 ? 'me1' : 'me2', file_path: p, mime_type: 'image/jpeg', size_bytes: 1000, width: 400, height: 300, position: i, uploaded_by: 'u-an', created_at: now })).concat([{ id: 'ph9', memory_id: 'me2', file_path: 'p2', mime_type: 'image/jpeg', size_bytes: 1, width: 1, height: 1, position: 0, uploaded_by: 'u-le', created_at: now }]),
  category_settings: [{ id: 'cat-pet', household_id: 'h-1', kind: 'expense', builtin: null, label: '寵物', hidden: false, position: 115 }, { id: 'cat-food', household_id: 'h-1', kind: 'expense', builtin: 'travel', label: '旅行', hidden: true, position: 100 }],
  profiles: [{ id: ME, display_name: '小安', avatar_url: null }, { id: LE, display_name: '小樂', avatar_url: null }],
  household_members: scenario === 'onboarding' ? [] : [
    { household_id: HID, user_id: ME, role: 'owner', joined_at: '2026-12-01T10:00:00Z' },
    { household_id: HID, user_id: LE, role: 'member', joined_at: '2026-12-02T09:00:00Z' },
  ],
  households: [{ id: HID, name: '小安 & 小樂', created_by: ME, created_at: now }],
  household_invitations: [
    { id: 'i1', household_id: HID, code_hint: 'K7QM', invited_by: ME, expires_at: '2026-12-09T10:00:00Z', used_by: LE, used_at: '2026-12-02T09:00:00Z', revoked_at: null, created_at: '2026-12-01T10:00:00Z' },
  ],
  accounts: scenario === 'empty' ? [] : [
    { id: 'a1', household_id: HID, owner_id: ME, holder_id: null, visibility: 'shared', name: '共同帳戶', kind: 'bank', opening_balance: 48000, in_total: true, is_archived: false, position: 10, created_at: now },
    { id: 'a2', household_id: HID, owner_id: ME, holder_id: null, visibility: 'shared', name: '家用錢包', kind: 'cash', opening_balance: 3200, in_total: true, is_archived: false, position: 20, created_at: now },
    { id: 'a3', household_id: HID, owner_id: LE, holder_id: null, visibility: 'shared', name: '甲銀行信用卡', kind: 'card', opening_balance: -1200, in_total: true, is_archived: false, position: 30, created_at: now },
    { id: 'a4', household_id: HID, owner_id: ME, holder_id: ME, visibility: 'personal', name: '我的存款', kind: 'bank', opening_balance: 26500, in_total: true, is_archived: false, position: 40, created_at: now },
    { id: 'a5', household_id: HID, owner_id: LE, holder_id: LE, visibility: 'shared', name: '小樂薪轉', kind: 'bank', opening_balance: 31200, in_total: true, is_archived: false, position: 50, created_at: now },
    { id: 'a6', household_id: HID, owner_id: ME, holder_id: ME, visibility: 'shared', name: '儲蓄險', kind: 'other', opening_balance: 120000, in_total: false, is_archived: false, position: 60, created_at: now },
    { id: 'a7', household_id: HID, owner_id: ME, holder_id: ME, visibility: 'shared', name: '悠遊卡', kind: 'emoney', opening_balance: 240, in_total: true, is_archived: false, position: 70, created_at: now },
  ],
  incomes: scenario === 'empty' ? [] : [
    { id: 'i1', household_id: HID, owner_id: ME, visibility: 'personal', amount: 38000, received_on: iso(-4), category: 'salary', account_id: 'a4', description: '12 月薪水', notes: null, created_at: now, updated_at: now },
    { id: 'i2', household_id: HID, owner_id: LE, visibility: 'shared', amount: 600, received_on: iso(-1), category: 'refund', account_id: 'a1', description: '', notes: null, created_at: now, updated_at: now },
  ],
  fixed_incomes: scenario === 'empty' ? [] : [
    { id: 'fi1', household_id: HID, owner_id: ME, visibility: 'personal', name: '薪水', amount: 38000, category: 'salary', cycle: 'monthly', next_due: iso(26), auto_add: true, is_active: true, account_id: 'a4', notes: null },
    { id: 'fi2', household_id: HID, owner_id: ME, visibility: 'shared', name: '兼職收入', amount: 4800, category: 'other', cycle: 'monthly', next_due: iso(2), auto_add: false, is_active: true, account_id: 'a1', notes: null },
  ],
  transfers: scenario === 'empty' ? [] : [
    { id: 't1', household_id: HID, owner_id: ME, kind: 'transfer', from_account: 'a4', to_account: 'a1', amount: 10000, moved_on: iso(-3), description: '這個月的家用', created_at: now },
  ],
  money_templates: scenario === 'empty' ? [] : [
    { id: 'mt1', household_id: HID, owner_id: ME, visibility: 'shared', kind: 'expense', name: '早餐', amount: 130, category: 'dining', account_id: 'a2', position: 10 },
    { id: 'mt2', household_id: HID, owner_id: ME, visibility: 'shared', kind: 'expense', name: '全聯', amount: null, category: 'food', account_id: 'a3', position: 20 },
    { id: 'mt3', household_id: HID, owner_id: ME, visibility: 'personal', kind: 'expense', name: '加油', amount: null, category: 'transport', account_id: 'a4', position: 30 },
  ],
  expenses: scenario === 'empty' ? [] : [
    ex('e1', 1280, iso(0), 'food', 'shared', '全聯買菜', LE),
    ex('e2', 420, iso(0), 'dining', 'shared', '晚餐 拉麵', ME),
    ex('e3', 350, iso(-1), 'shopping', 'personal', '書', ME),
    ex('e4', 2380, iso(-2), 'household', 'shared', 'IKEA 收納盒', LE),
    ex('e5', 160, iso(-2), 'transport', 'shared', '計程車', ME),
    ex('e6', 3150, iso(-4), 'food', 'shared', 'Costco', ME),
    ex('e7', 599, iso(-5), 'bills', 'shared', '網路費', LE, 'f2'),
  ],
  fixed_expenses: scenario === 'empty' ? [] : [
    fx('f1', '停車位租金', 2658, 'insurance', 'bimonthly', iso(6), 'personal', true),
    fx('f2', '網路費', 599, 'bills', 'monthly', iso(25), 'shared', false),
    fx('f3', '手機費', 499, 'bills', 'monthly', iso(3), 'personal', false),
    fx('f4', '房租', 18000, 'household', 'monthly', iso(12), 'shared', false),
  ],
  shopping_items: scenario === 'empty' ? [] : [
    { id: 's1', household_id: HID, owner_id: LE, name: '牛奶', category: 'groceries', quantity: '2', notes: null, is_bought: false, bought_by: null, bought_at: null, created_at: now },
    { id: 's2', household_id: HID, owner_id: ME, name: '雞蛋', category: 'groceries', quantity: '1盒', notes: null, is_bought: false, bought_by: null, bought_at: null, created_at: now },
    { id: 's3', household_id: HID, owner_id: ME, name: '洗碗精', category: 'household_supplies', quantity: null, notes: null, is_bought: false, bought_by: null, bought_at: null, created_at: now },
    { id: 's4', household_id: HID, owner_id: LE, name: '衛生紙', category: 'household_supplies', quantity: null, notes: null, is_bought: true, bought_by: LE, bought_at: now, created_at: now },
  ],
  household_notes: scenario === 'empty' ? [] : [
    { id: 'n1', household_id: HID, owner_id: ME, visibility: 'shared', title: '過年回誰家', body: '除夕一邊、初二另一邊。\n伴手禮要提早訂。', category: 'decisions', pinned: true, updated_by: LE, created_at: now, updated_at: now },
    { id: 'n2', household_id: HID, owner_id: ME, visibility: 'shared', title: '想一起去的地方', body: '北海道看雪、花蓮慢遊', category: 'together', pinned: false, updated_by: ME, created_at: now, updated_at: now },
    { id: 'n3', household_id: HID, owner_id: ME, visibility: 'personal', title: '給小樂的生日驚喜', body: '偷偷記下他說想要的東西', category: 'ideas', pinned: false, updated_by: ME, created_at: now, updated_at: now },
  ],
  recipes: scenario === 'empty' ? [] : [
    { ...rc('r1', '番茄炒蛋', 'dinner', 120, 10, 10, 'easy'), tools: ['平底鍋'] },
    { ...rc('r20', '台式泡菜', 'side', 60, 0, 0, 'easy'), ...{"id": "r20", "title": "台式泡菜", "category": "side", "est_cost": 60, "prep_minutes": 20, "cook_minutes": null, "servings": 8, "extra_categories": ["meal_prep"], "tips": "・冷藏 7 天內吃完。每次用乾淨、乾的筷子夾，要吃多少拿多少，不要整盒放在桌上。\n・喜歡甜一點，糖可以多加 1～2 大匙。", "wait_note": "冰一晚", "tools": ["保鮮盒"]} },
    { ...rc('r21', '涼拌干絲', 'side', 75, 0, 0, 'easy'), ...{"id": "r21", "title": "涼拌干絲", "category": "side", "est_cost": 75, "prep_minutes": 10, "cook_minutes": 5, "servings": 6, "extra_categories": ["meal_prep"], "tips": "・冷藏 3 天內吃完。每次用乾淨、乾的筷子夾，要吃多少拿多少，不要整盒放在桌上。", "wait_note": null, "tools": ["湯鍋"]} },
    { ...rc('r22', '香菇豆干肉燥', 'dinner', 270, 0, 0, 'easy'), ...{"id": "r22", "title": "香菇豆干肉燥", "category": "dinner", "est_cost": 270, "prep_minutes": 15, "cook_minutes": 45, "servings": 6, "extra_categories": ["meal_prep"], "tips": "・一次煮 6 人份，放涼後分裝：冷藏 3 天內吃完，冷凍大約可以放 1 個月。豆腐類冷凍後口感會變，怕的話豆干可以少放。", "wait_note": "香菇先泡軟", "tools": ["燉鍋", "鍋蓋"]} },
    { ...rc('r23', '白飯', 'other', 10, 0, 0, 'easy'), ...{"id": "r23", "title": "白飯", "category": "other", "est_cost": 10, "prep_minutes": 5, "cook_minutes": 40, "servings": 2, "extra_categories": [], "tips": "・1 米杯的米大約煮成 2 碗飯，剛好兩個人各 1 碗；想吃多一點就煮 1.5 米杯，內鍋的水跟著加，外鍋還是 1 米杯。\n・糙米：1 米杯配 1.5～2 米杯的水，要先泡 4 小時。\n・吃不完的飯，煮好 2 小時內裝盒放冰箱，隔天拿來炒飯剛好。", "wait_note": "泡米 30 分鐘", "tools": ["電鍋"]} },
    { ...rc('r24', '煮麵條', 'other', 20, 0, 0, 'easy'), ...{"id": "r24", "title": "煮麵條", "category": "other", "est_cost": 20, "prep_minutes": 2, "cook_minutes": 12, "servings": 2, "extra_categories": [], "tips": "・麵撈起來放著會黏，菜和醬先煮好，最後再煮麵。\n・醬太乾，加 1～2 大匙煮麵水就會滑順。\n・烏龍麵：一人一包，照包裝煮 1～3 分鐘就好。", "wait_note": null, "tools": ["湯鍋", "漏勺"]} },
    { ...rc('r25', '煎荷包蛋', 'side', 20, 0, 0, 'easy'), ...{"id": "r25", "title": "煎荷包蛋", "category": "side", "est_cost": 20, "prep_minutes": 1, "cook_minutes": 5, "servings": 2, "extra_categories": [], "tips": "・鍋子夠熱再放蛋，比較不會黏鍋。\n・蛋黃還會流動就是沒有全熟，給小孩、長輩或孕婦吃，要煎到蛋黃凝固。", "wait_note": null, "tools": ["平底鍋", "鍋蓋"]} },
    { ...rc('r26', '青蔥炒蛋', 'side', 35, 0, 0, 'easy'), ...{"id": "r26", "title": "青蔥炒蛋", "category": "side", "est_cost": 35, "prep_minutes": 5, "cook_minutes": 4, "servings": 2, "extra_categories": [], "tips": "・想要煎成一整片（蔥花煎蛋）：倒下去不要推，小火煎到底部金黃，再翻面煎 1 分鐘。\n・怕鹹可以不加鹽，起鍋再淋一點醬油。", "wait_note": null, "tools": ["平底鍋"]} },
    rc('r2', '三杯雞', 'dinner', 320, 15, 25, 'medium'),
    rc('r3', '咖哩飯', 'meal_prep', 260, 20, 40, 'easy'),
    rc('r4', '味噌湯', 'soup', 90, 5, 10, 'easy'),
    rc('r5', '蒜炒高麗菜', 'side', 70, 5, 5, 'easy'),
    { ...rc('r6', '鮭魚炊飯', 'dinner', 380, 10, 40, 'medium'), tools: ['炒鍋', '電鍋'] },
    { ...rc('r8', '台式滷肉飯', 'dinner', 490, 25, 170, 'medium'), servings: 6, tools: ['燉鍋', '鍋蓋'], extra_categories: ['meal_prep'], wait_note: '冰一晚' },
    { ...rc('r9', '伯爵紅茶乳酪蛋糕', 'dessert', 370, 40, 10, 'medium'), servings: 4, tools: ['保鮮盒', '打蛋器'], wait_note: '冷藏到凝固，要冰兩次' },
    rc('r7', '麻婆豆腐', 'dinner', 150, 10, 15, 'medium'),
    { ...rc('r10', '清炒水蓮', 'side', 80, 5, 5, 'easy'), wait_note: '泡水 10 分鐘' },
    { ...rc('r11', '馬鈴薯煎餅', 'side', 40, 10, 15, 'easy'), extra_categories: ['breakfast'] },
    rc('r13', '香蕉奶昔', 'breakfast', 65, 5, 0, 'easy'), rc('r14', '木瓜牛奶', 'breakfast', 75, 8, 0, 'easy'), rc('r15', '蒜炒菠菜', 'side', 50, 5, 5, 'easy'), rc('r16', '蒸蛋', 'side', 30, 5, 15, 'easy'), rc('r17', '起司蛋餅', 'breakfast', 50, 5, 10, 'easy'), rc('r18', '芒果奶昔', 'breakfast', 105, 8, 0, 'easy'),
    { ...rc('r12', '家常漢堡排', 'dinner', 130, 20, 20, 'easy'), extra_categories: ['meal_prep'] },
  ],
  recipe_ingredients: [
    { ...ig('r20', 0, '高麗菜', 600, "g"), note: null },
    { ...ig('r20', 1, '紅蘿蔔', 0.5, "根"), note: "切細條" },
    { ...ig('r20', 2, '蒜頭', 3, "瓣"), note: "切片" },
    { ...ig('r20', 3, '辣椒', 1, "根"), note: "可省略" },
    { ...ig('r20', 4, '鹽', 1, "大匙"), note: "讓菜出水用" },
    { ...ig('r20', 5, '砂糖', 3, "大匙"), note: null },
    { ...ig('r20', 6, '白醋', 120, "ml"), note: null },
    { ...ig('r21', 0, '豆干絲', 300, "g"), note: null },
    { ...ig('r21', 1, '芹菜', 100, "g"), note: "切段" },
    { ...ig('r21', 2, '紅蘿蔔', 0.5, "根"), note: "切絲" },
    { ...ig('r21', 3, '蒜頭', 2, "瓣"), note: "切末" },
    { ...ig('r21', 4, '醬油', 1.5, "大匙"), note: null },
    { ...ig('r21', 5, '白醋', 1, "大匙"), note: null },
    { ...ig('r21', 6, '香油', 1, "大匙"), note: null },
    { ...ig('r21', 7, '糖', 1, "小匙"), note: null },
    { ...ig('r22', 0, '豬絞肉', 600, "g"), note: null },
    { ...ig('r22', 1, '豆干', 6, "片"), note: "切丁" },
    { ...ig('r22', 2, '乾香菇', 8, "朵"), note: "泡軟切丁" },
    { ...ig('r22', 3, '水煮蛋', 6, "顆"), note: "剝殼" },
    { ...ig('r22', 4, '油蔥酥', 3, "大匙"), note: null },
    { ...ig('r22', 5, '蒜頭', 4, "瓣"), note: "切末" },
    { ...ig('r22', 6, '醬油', 6, "大匙"), note: null },
    { ...ig('r22', 7, '米酒', 2, "大匙"), note: null },
    { ...ig('r22', 8, '冰糖', 1, "大匙"), note: null },
    { ...ig('r22', 9, '五香粉', 0.5, "小匙"), note: null },
    { ...ig('r22', 10, '水', 600, "ml"), note: null },
    { ...ig('r22', 11, '食用油', 1, "大匙"), note: null },
    { ...ig('r23', 0, '白米', 1, "米杯"), note: "電鍋附的量米杯，大約 150g" },
    { ...ig('r23', 1, '水', 1.1, "米杯"), note: "喜歡軟一點可以加到 1.2" },
    { ...ig('r24', 0, '乾麵條', 200, "g"), note: "一人 100g；買生麵的話大約 300g" },
    { ...ig('r24', 1, '水', 2, "公升"), note: "水要多，麵才不會黏在一起" },
    { ...ig('r24', 2, '香油', 1, "小匙"), note: "沒有要馬上吃再拌" },
    { ...ig('r25', 0, '雞蛋', 2, "顆"), note: null },
    { ...ig('r25', 1, '食用油', 1, "大匙"), note: null },
    { ...ig('r25', 2, '鹽', null, "少許"), note: "也可以改淋一點醬油" },
    { ...ig('r26', 0, '雞蛋', 3, "顆"), note: null },
    { ...ig('r26', 1, '青蔥', 2, "根"), note: "切蔥花，蔥白和蔥綠分開" },
    { ...ig('r26', 2, '鹽', 0.25, "小匙"), note: null },
    { ...ig('r26', 3, '水', 1, "大匙"), note: "讓蛋比較嫩，可省略" },
    { ...ig('r26', 4, '食用油', 1.5, "大匙"), note: null },
    { ...ig('r1', 0, '番茄', 2, '顆'), note: '切塊' }, ig('r1', 1, '雞蛋', 3, '顆'), { ...ig('r1', 2, '蔥', 1, '支'), note: '可省略，作者說蔥最近有點貴，不加也很好吃' }, ig('r1', 3, '糖', 1, '小匙'),
    ig('r2', 0, '雞腿肉', 600, 'g'), ig('r2', 1, '九層塔', 1, '把'), ig('r2', 2, '蒜頭', 8, '瓣'), ig('r2', 3, '薑', 1, '小塊'), ig('r2', 4, '醬油', 3, '大匙'), ig('r8', 0, '五花肉', 600, 'g'), ig('r8', 1, '醬油', 60, 'ml'), ig('r4', 0, '味噌', 2, '大匙'), ig('r13', 0, '香蕉', 2, '根'), ig('r13', 1, '牛奶', 480, 'ml'), ig('r14', 0, '木瓜', 300, 'g'), ig('r14', 1, '牛奶', 480, 'ml'), ig('r15', 0, '菠菜', 300, 'g'), ig('r15', 1, '蒜頭', 3, '瓣'), ig('r16', 0, '雞蛋', 3, '顆'), ig('r17', 0, '蛋餅皮', 2, '張'), ig('r17', 1, '雞蛋', 2, '顆'), ig('r17', 2, '起司片', 2, '片'), ig('r18', 0, '芒果', 300, 'g'), ig('r18', 1, '牛奶', 480, 'ml'), ig('r6', 0, '鮭魚', 300, 'g'), ig('r6', 1, '白米', 1, '米杯'), ig('r4', 1, '嫩豆腐', 0.5, '盒'),
    ig('r3', 0, '咖哩塊', 1, '盒'), ig('r3', 1, '馬鈴薯', 2, '顆'), ig('r3', 2, '紅蘿蔔', 1, '根'), ig('r3', 3, '洋蔥', 1, '顆'),
    ig('r5', 0, '高麗菜', 0.5, '顆'), ig('r5', 1, '蒜頭', 3, '瓣'), ig('r10', 0, '水蓮', 1, '把'), ig('r10', 1, '鮮菇', 1, '包'), ig('r11', 0, '馬鈴薯', 2, '顆'), ig('r12', 0, '絞肉', 300, 'g'), ig('r12', 1, '洋蔥', 0.5, '顆'), ig('r12', 2, '雞蛋', 1, '顆'), ig('r12', 3, '牛奶', 2, '湯匙'),
    ig('r7', 0, '豆腐', 1, '盒'), ig('r7', 1, '豬絞肉', 150, 'g'), ig('r7', 2, '蒜頭', 3, '瓣'), ig('r7', 3, '蔥', 2, '支'),
  ],
  recipe_steps: [{"id": "str23-0", "recipe_id": "r23", "position": 0, "body": "白米放進內鍋，加水輕輕攪一攪，馬上把水倒掉，洗 2～3 次。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str23-1", "recipe_id": "r23", "position": 1, "body": "瀝乾後加入 1.1 米杯的水，泡 30 分鐘。", "minutes": 30, "heat": null, "tip": "泡過水，米心才會煮透", "kind": null}, {"id": "str23-2", "recipe_id": "r23", "position": 2, "body": "用電鍋：外鍋放 1 米杯的水，蓋上蓋子，按下開關。用電子鍋：不用放外鍋的水，直接按「煮飯」。", "minutes": 25, "heat": null, "tip": "時間是大概的，開關自己跳起來就是好了", "kind": null}, {"id": "str23-3", "recipe_id": "r23", "position": 3, "body": "開關跳起來先不要開蓋，燜 15 分鐘。", "minutes": 15, "heat": null, "tip": "馬上打開，米心容易沒熟透", "kind": null}, {"id": "str23-4", "recipe_id": "r23", "position": 4, "body": "用飯匙把飯翻鬆，就可以盛了。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str24-0", "recipe_id": "r24", "position": 0, "body": "用大一點的鍋子把水煮到大滾。", "minutes": null, "heat": "high", "tip": "水還沒滾就放麵，麵會軟爛", "kind": null}, {"id": "str24-1", "recipe_id": "r24", "position": 1, "body": "麵條放下去，馬上用筷子攪散。", "minutes": 1, "heat": "high", "tip": null, "kind": null}, {"id": "str24-2", "recipe_id": "r24", "position": 2, "body": "照包裝寫的時間煮，乾麵大約 5～7 分鐘。", "minutes": 6, "heat": "medium", "tip": "生麵比較快：細麵約 3 分鐘，寬麵約 6 分鐘", "kind": null}, {"id": "str24-3", "recipe_id": "r24", "position": 3, "body": "中間水快滾出來時，倒半碗冷水，再滾起來就好；細麵加 2 次，寬麵加 3 次。", "minutes": null, "heat": null, "tip": "這叫「點水」，麵會比較 Q", "kind": null}, {"id": "str24-4", "recipe_id": "r24", "position": 4, "body": "夾一根試吃，中間沒有白白的硬心就撈起來，瀝乾。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str24-5", "recipe_id": "r24", "position": 5, "body": "乾拌麵：直接拌醬汁。湯麵：放進另外煮好的湯裡。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str25-0", "recipe_id": "r25", "position": 0, "body": "平底鍋開中火燒熱，下油，轉一轉鍋子讓油鋪滿。", "minutes": 1, "heat": "medium", "tip": null, "kind": null}, {"id": "str25-1", "recipe_id": "r25", "position": 1, "body": "蛋先打進小碗，再輕輕滑進鍋裡。", "minutes": null, "heat": null, "tip": "先打進碗裡，蛋黃不容易破，也不會掉到蛋殼", "kind": null}, {"id": "str25-2", "recipe_id": "r25", "position": 2, "body": "轉中小火，不要動它，煎到底部定型、邊邊金黃。", "minutes": 2, "heat": "low", "tip": null, "kind": null}, {"id": "str25-3", "recipe_id": "r25", "position": 3, "body": "想吃全熟：翻面再煎 1～2 分鐘。想要蛋白熟、蛋黃軟：沿鍋邊加 1 大匙水，蓋鍋蓋燜 1 分鐘。", "minutes": 2, "heat": "low", "tip": null, "kind": null}, {"id": "str25-4", "recipe_id": "r25", "position": 4, "body": "撒一點鹽，或淋一點醬油。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str26-0", "recipe_id": "r26", "position": 0, "body": "青蔥洗乾淨，切成蔥花，蔥白和蔥綠分開放。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str26-1", "recipe_id": "r26", "position": 1, "body": "雞蛋加鹽和水打勻，再拌入蔥綠。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str26-2", "recipe_id": "r26", "position": 2, "body": "平底鍋下油，放入蔥白，炒到有香味。", "minutes": 1, "heat": "medium", "tip": null, "kind": null}, {"id": "str26-3", "recipe_id": "r26", "position": 3, "body": "倒入蛋液，邊邊凝固後，用鍋鏟從外面往中間推。", "minutes": 1, "heat": "medium", "tip": "不要一直翻，慢慢推，蛋才會嫩、大塊", "kind": null}, {"id": "str26-4", "recipe_id": "r26", "position": 4, "body": "推到蛋液都凝固，就可以關火起鍋。", "minutes": 1, "heat": "low", "tip": null, "kind": null}, {"id": "str20-0", "recipe_id": "r20", "position": 0, "body": "高麗菜剝下來洗乾淨，瀝乾，撕成一口大小。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str20-1", "recipe_id": "r20", "position": 1, "body": "高麗菜和紅蘿蔔加鹽拌勻，放 1 小時，中間翻動幾次，讓菜變軟、出水。", "minutes": 60, "heat": null, "tip": "輕輕翻就好，不要用力搓，吃起來才會脆", "kind": null}, {"id": "str20-2", "recipe_id": "r20", "position": 2, "body": "倒掉鹽水，用冷開水沖一下，擠乾。", "minutes": null, "heat": null, "tip": "一定要用冷開水，用生水容易壞", "kind": null}, {"id": "str20-3", "recipe_id": "r20", "position": 3, "body": "白醋和砂糖攪到糖融化，加入蒜片和辣椒。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str20-4", "recipe_id": "r20", "position": 4, "body": "和高麗菜拌勻，裝進乾淨的保鮮盒，冷藏一晚入味。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str21-0", "recipe_id": "r21", "position": 0, "body": "水煮滾，放入干絲煮 3 分鐘。", "minutes": 3, "heat": "medium", "tip": "先煮過可以去掉豆腥味，也會變軟", "kind": null}, {"id": "str21-1", "recipe_id": "r21", "position": 1, "body": "放入芹菜和紅蘿蔔絲，再燙 1 分鐘，一起撈起來。", "minutes": 1, "heat": "medium", "tip": null, "kind": null}, {"id": "str21-2", "recipe_id": "r21", "position": 2, "body": "沖冷開水，瀝乾。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str21-3", "recipe_id": "r21", "position": 3, "body": "加入蒜末、醬油、白醋、香油和糖，拌勻。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str22-0", "recipe_id": "r22", "position": 0, "body": "熱鍋下油，放入豬絞肉，炒到變色、水分收乾。", "minutes": 6, "heat": "medium", "tip": null, "kind": null}, {"id": "str22-1", "recipe_id": "r22", "position": 1, "body": "加入蒜末、香菇丁和豆干丁，炒出香味。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str22-2", "recipe_id": "r22", "position": 2, "body": "加入醬油、米酒、冰糖、五香粉和油蔥酥，拌炒均勻。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str22-3", "recipe_id": "r22", "position": 3, "body": "倒入水，煮滾後放入水煮蛋，轉小火，蓋上鍋蓋滷 35 分鐘。", "minutes": 35, "heat": "low", "tip": "中間攪拌一兩次，幫蛋翻面", "kind": null}, {"id": "str22-4", "recipe_id": "r22", "position": 4, "body": "淋在白飯上，再配一盤燙青菜。", "minutes": null, "heat": null, "tip": null, "kind": null},{"id": "str1-0", "recipe_id": "r1", "position": 0, "body": "雞蛋加一點鹽打散。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str1-1", "recipe_id": "r1", "position": 1, "body": "熱鍋下油，倒入蛋液，炒到半熟就先盛起來。", "minutes": null, "heat": "high", "tip": "等一下還會回鍋，不要炒太老", "kind": null}, {"id": "str1-2", "recipe_id": "r1", "position": 2, "body": "原鍋放入番茄，炒到變軟出汁，加番茄醬、糖、鹽和水煮一下。", "minutes": 4, "heat": "medium", "tip": null, "kind": null}, {"id": "str1-3", "recipe_id": "r1", "position": 3, "body": "蛋放回鍋裡拌勻，炒到全熟，撒上蔥花。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str12-0", "recipe_id": "r12", "position": 0, "body": "洋蔥切丁，下鍋炒軟，放涼一下。", "minutes": null, "heat": null, "tip": "也可以用微波爐加熱到變軟", "kind": "prep"}, {"id": "str12-1", "recipe_id": "r12", "position": 1, "body": "絞肉加入洋蔥、麵包粉、雞蛋、鹽、白胡椒粉和牛奶，攪拌均勻。", "minutes": null, "heat": null, "tip": null, "kind": "prep"}, {"id": "str12-2", "recipe_id": "r12", "position": 2, "body": "平均分成 4 份，用手拍打，把空氣排出來，再捏成圓形。", "minutes": null, "heat": null, "tip": "空氣排乾淨，煎的時候比較不會裂開", "kind": "prep"}, {"id": "str12-3", "recipe_id": "r12", "position": 3, "body": "醬汁先調好：水 200ml、味醂 2 湯匙、醬油 1 湯匙、番茄醬 1 湯匙拌勻。", "minutes": null, "heat": null, "tip": null, "kind": "prep"}, {"id": "str12-4", "recipe_id": "r12", "position": 4, "body": "鍋子熱了放入漢堡排，中火把兩面煎到金黃。", "minutes": null, "heat": "medium", "tip": null, "kind": null}, {"id": "str12-5", "recipe_id": "r12", "position": 5, "body": "加入一小塊奶油增加香氣，再倒入醬汁。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str12-6", "recipe_id": "r12", "position": 6, "body": "蓋上鍋蓋，中小火燜煮，煮到漢堡排全熟、醬汁變濃稠。", "minutes": null, "heat": null, "tip": "醬汁下鍋後可以稍微轉大火，但不要讓醬汁燒焦", "kind": null}, {"id": "str12-7", "recipe_id": "r12", "position": 7, "body": "盛盤，淋上醬汁，撒一點蔥花。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str8-0", "recipe_id": "r8", "position": 0, "body": "五花肉切成一口大小，水煮蛋剝殼備用。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str8-1", "recipe_id": "r8", "position": 1, "body": "鍋裡放油和砂糖，慢慢炒到糖融化、變成深琥珀色。", "minutes": null, "heat": "medium", "tip": "用中小火，顏色到了就馬上下肉", "kind": null}, {"id": "str8-2", "recipe_id": "r8", "position": 2, "body": "放入五花肉，翻炒到每塊都裹上糖色，再加蒜頭炒到肉熟。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str8-3", "recipe_id": "r8", "position": 3, "body": "加素蠔油拌勻，再把水煮蛋放進肉之間。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str8-4", "recipe_id": "r8", "position": 4, "body": "加醬油、米酒、水、冰糖和整根青蔥。", "minutes": null, "heat": null, "tip": "滷汁大約到肉和蛋的一半高", "kind": null}, {"id": "str8-5", "recipe_id": "r8", "position": 5, "body": "蓋上鍋蓋小火慢滷 2 小時，偶爾幫蛋翻面。", "minutes": 120, "heat": "low", "tip": "滷汁變少太多就加一點水", "kind": null}, {"id": "str8-6", "recipe_id": "r8", "position": 6, "body": "關火放涼，放冰箱冰一晚。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str8-7", "recipe_id": "r8", "position": 7, "body": "隔天小火再滷 30 分鐘，淋在熱白飯上。", "minutes": 30, "heat": "low", "tip": null, "kind": null}, {"id": "str15-0", "recipe_id": "r15", "position": 0, "body": "菠菜洗乾淨、切段。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str15-1", "recipe_id": "r15", "position": 1, "body": "水煮滾，放入菠菜燙 30 秒，撈起來瀝乾。", "minutes": null, "heat": null, "tip": "先燙過比較不會澀", "kind": null}, {"id": "str15-2", "recipe_id": "r15", "position": 2, "body": "熱鍋下油，爆香蒜末，放入菠菜大火快炒 1 分鐘。", "minutes": 1, "heat": "high", "tip": null, "kind": null}, {"id": "str15-3", "recipe_id": "r15", "position": 3, "body": "加鹽拌勻，馬上起鍋。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str10-0", "recipe_id": "r10", "position": 0, "body": "水蓮洗乾淨、切段，泡冷水 10 分鐘，瀝乾。", "minutes": 10, "heat": null, "tip": "先泡過水，炒起來更清脆", "kind": null}, {"id": "str10-1", "recipe_id": "r10", "position": 1, "body": "先煮好 100ml 的滾水備用。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str10-2", "recipe_id": "r10", "position": 2, "body": "熱鍋加一點油，放入薑絲和鮮菇，炒出香氣。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str10-3", "recipe_id": "r10", "position": 3, "body": "轉大火，放入瀝乾的水蓮，倒入 100ml 滾水，快速拌炒 30 秒。", "minutes": null, "heat": "high", "tip": null, "kind": null}, {"id": "str10-4", "recipe_id": "r10", "position": 4, "body": "加鹽和胡椒調味，拌一下馬上起鍋。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str13-0", "recipe_id": "r13", "position": 0, "body": "香蕉剝皮、切塊。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str13-1", "recipe_id": "r13", "position": 1, "body": "香蕉、牛奶和冰塊放進果汁機，打 30 秒到滑順。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str13-2", "recipe_id": "r13", "position": 2, "body": "倒進杯子，馬上喝。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str9-0", "recipe_id": "r9", "position": 0, "body": "焦糖餅乾壓成碎，加融化的奶油攪拌均勻。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str9-1", "recipe_id": "r9", "position": 1, "body": "保鮮盒裡鋪一層烘焙紙或保鮮膜，倒入餅乾碎，用杯底壓平，放冰箱冷藏備用。", "minutes": null, "heat": null, "tip": "鋪紙才好脫模", "kind": null}, {"id": "str9-2", "recipe_id": "r9", "position": 2, "body": "做紅茶牛奶：50g 熱牛奶加 20g 糖、泡軟的 10g 吉利丁和 5g 紅茶，攪勻。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str9-3", "recipe_id": "r9", "position": 3, "body": "奶油乳酪壓到細膩滑順，加入紅茶牛奶拌勻。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str9-4", "recipe_id": "r9", "position": 4, "body": "鮮奶油加 40g 糖，攪拌 3 分鐘左右。", "minutes": 3, "heat": null, "tip": "打到像優格的狀態就好", "kind": null}, {"id": "str9-5", "recipe_id": "r9", "position": 5, "body": "把鮮奶油和乳酪糊充分拌勻，倒進保鮮盒，冷藏到凝固。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str9-6", "recipe_id": "r9", "position": 6, "body": "做紅茶凍：茶包放進 200g 熱牛奶和 25g 糖裡煮一下，放涼到溫熱後，加入泡軟的 8g 吉利丁拌勻。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str9-7", "recipe_id": "r9", "position": 7, "body": "紅茶凍過篩，倒在蛋糕上，再冷藏到凝固。", "minutes": null, "heat": null, "tip": "一定要過篩，濾掉奶皮和小顆粒，表面才會像鏡面", "kind": null}, {"id": "str9-8", "recipe_id": "r9", "position": 8, "body": "提起烘焙紙脫模，切塊就可以吃。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str16-0", "recipe_id": "r16", "position": 0, "body": "雞蛋打散，加入溫水和鹽，輕輕拌勻，不要打出泡泡。", "minutes": null, "heat": null, "tip": "水用溫的，不要用滾水，蛋會直接熟掉", "kind": null}, {"id": "str16-1", "recipe_id": "r16", "position": 1, "body": "用濾網過篩，倒進碗裡，蓋上盤子。", "minutes": null, "heat": null, "tip": null, "kind": null}, {"id": "str16-2", "recipe_id": "r16", "position": 2, "body": "放進電鍋，外鍋放 1 杯水，鍋蓋邊夾一根筷子留縫，蒸約 12～15 分鐘。", "minutes": 15, "heat": null, "tip": "留一點縫，蒸出來才不會有洞", "kind": null}, {"id": "str16-3", "recipe_id": "r16", "position": 3, "body": "輕輕搖一下，中間不會流動就是熟了，淋上醬油，撒蔥花。", "minutes": null, "heat": null, "tip": null, "kind": null}],
  recipe_ratings: [
    { recipe_id: 'r1', user_id: ME, rating: 5, comment: null, updated_at: now },
    { recipe_id: 'r1', user_id: LE, rating: 4, comment: '可以再甜一點', updated_at: now },
    { recipe_id: 'r2', user_id: LE, rating: 5, comment: null, updated_at: now },
  ],
  cooking_logs: [
    { id: 'cl1', recipe_id: 'r1', user_id: ME, cooked_on: iso(-3), adjust: '番茄可以多一顆', created_at: now },
  ],
  meal_plan_items: [
    mp(0, 'breakfast', 'r17'), mp(0, 'lunch', 'r3'), mp(0, 'dinner', 'r1'), mp(0, 'dinner', 'r5'), mp(1, 'dinner', 'r8'), mp(1, 'dinner', 'r10'), mp(2, 'dinner', null, '外食'), mp(3, 'lunch', 'r2'),
  ],
  insurance_policies: scenario === 'empty' ? [] : [
    pol('p1', '甲人壽', '實支實付醫療險', 'medical', ME, 'personal', 12800, 'yearly', iso(40), 'f5'),
    pol('p2', '乙產險', '住宅火險＋地震險', 'other', null, 'shared', 1580, 'yearly', iso(120), null),
    pol('p3', '丙人壽', '意外險', 'accident', LE, 'shared', 450, 'monthly', iso(9), null),
  ],
  insurance_documents: [
    { id: 'd1', policy_id: 'p1', file_path: HID + '/p1/x.pdf', file_name: '醫療險保單.pdf', mime_type: 'application/pdf', size_bytes: 1830000, uploaded_by: ME, created_at: now },
  ],
  insurance_review_items: [
    { id: 'ri1', policy_id: 'p1', kind: 'question', body: '住院理賠要附哪些文件？', is_resolved: false, created_by: ME, created_at: now },
    { id: 'ri2', policy_id: 'p1', kind: 'confirmed', body: '實支實付上限 20 萬', is_resolved: true, created_by: ME, created_at: now },
  ],
  qualities: scenario === 'empty' ? [] : [
    { id: 'q1', household_id: HID, owner_id: ME, title: '耐心', en_title: 'Patience', intro: null, scriptures: '加拉太書 5:22\n以弗所書 4:2\n傳道書 7:8', examples: null, questions: '最近一次失去耐心是什麼情況？\n對方做什麼會讓你覺得被耐心對待？', practice: '今天是否耐心聆聽對方？\n發生意見不同時，是否先理解再回應？\n是否有留意對方的感受？', position: 1 },
    { id: 'q2', household_id: HID, owner_id: ME, title: '愛心', en_title: 'Love', intro: null, scriptures: '哥林多前書 13:4-8\n約翰一書 4:8', examples: null, questions: null, practice: null, position: 0 },
    { id: 'q3', household_id: HID, owner_id: ME, title: '感恩', en_title: 'Gratitude', intro: null, scriptures: '歌羅西書 3:15\n帖撒羅尼迦前書 5:18', examples: null, questions: null, practice: null, position: 2 },
  ],
  study_resources: [
    { id: 'sr1', household_id: HID, owner_id: ME, quality_id: 'q1', kind: 'article', title: '怎樣在婚姻中培養耐心', url: 'https://www.jw.org/', source: 'jw.org', note: null, created_at: now },
  ],
  study_notes: [
    { id: 'sn1', household_id: HID, owner_id: LE, visibility: 'shared', quality_id: 'q1', body: '我發現累的時候比較沒耐心，下班後想先休息十分鐘再聊。', created_at: now, updated_at: now },
  ],
  gratitude_entries: scenario === 'empty' ? [] : [
    { id: 'gt1', household_id: HID, owner_id: ME, visibility: 'personal', kind: 'jehovah', body: '今天一切順利，很感恩。', entry_date: iso(0), created_at: now },
    { id: 'gt2', household_id: HID, owner_id: LE, visibility: 'shared', kind: 'partner', body: '謝謝妳昨天陪我去看醫生，還幫我買粥。', entry_date: iso(0), created_at: now },
    { id: 'gt3', household_id: HID, owner_id: ME, visibility: 'shared', kind: 'partner', body: '謝謝你下班還幫忙洗碗。', entry_date: iso(-1), created_at: now },
  ],
  growth_plans: scenario === 'empty' ? [] : [
    { id: 'gp1', household_id: HID, owner_id: ME, visibility: 'personal', month: PREV_MONTH, weaknesses: '累的時候說話比較衝', quality_id: 'q1', quality_title: '耐心', goal: '吵架前先深呼吸 10 秒', review_progress: null, review_note: null, reviewed_at: null, updated_at: now },
    { id: 'gp0', household_id: HID, owner_id: ME, visibility: 'personal', month: PREV2_MONTH, weaknesses: null, quality_id: 'q3', quality_title: '感恩', goal: null, review_progress: 'better', review_note: '每天睡前講一件感謝的事，有變得比較會看到對方的好。', reviewed_at: now, updated_at: now },
    { id: 'gp3', household_id: HID, owner_id: ME, visibility: 'shared', month: THIS_MONTH, weaknesses: null, quality_id: 'q2', quality_title: '溫和', goal: '說話前先停一下', review_progress: 'better', review_note: '這個月比較少大聲說話了，下個月想繼續。', reviewed_at: now, updated_at: now },
    { id: 'gp2', household_id: HID, owner_id: LE, visibility: 'shared', month: THIS_MONTH, weaknesses: '常常忘記回訊息', quality_id: null, quality_title: '體貼', goal: '下班前傳訊息說幾點到家', review_progress: null, review_note: null, reviewed_at: null, updated_at: now },
  ],
  practice_challenges: scenario === 'empty' ? [] : [
    { id: 'pc1', household_id: HID, owner_id: ME, quality_id: 'q1', week_start: WEEK, theme: '耐心', prompts: '今天是否耐心聆聽對方？\n發生意見不同時，是否先理解再回應？\n是否有留意對方的感受？' },
  ],
  practice_records: [
    { id: 'pr1', challenge_id: 'pc1', household_id: HID, owner_id: ME, visibility: 'personal', record_date: iso(-2), practiced: true, reflection: null, updated_at: now },
    { id: 'pr2', challenge_id: 'pc1', household_id: HID, owner_id: ME, visibility: 'personal', record_date: iso(-1), practiced: false, reflection: '今天有點急躁', updated_at: now },
    { id: 'pr3', challenge_id: 'pc1', household_id: HID, owner_id: LE, visibility: 'shared', record_date: iso(-1), practiced: true, reflection: '吵架前先深呼吸，有效！', updated_at: now },
  ],
  budgets: scenario === 'empty' ? [] : [
    { id: 'b1', household_id: HID, owner_id: ME, visibility: 'shared', category: null, amount: 20000 },
    { id: 'b2', household_id: HID, owner_id: ME, visibility: 'shared', category: 'food', amount: 10000 },
    { id: 'b3', household_id: HID, owner_id: ME, visibility: 'shared', category: 'dining', amount: 3500 },
  ],
  household_tasks: scenario === 'empty' ? [] : [
    t('1', '繳十二月水電費', 'shared', { assignee_id: LE, due_date: iso(0), priority: 'high' }),
    t('2', '買衛生紙和洗衣精', 'shared', { assignee_id: ME, due_date: iso(2), owner_id: LE }),
    t('3', '預約婚紗試穿', 'personal', { due_date: iso(-1) }),
    t('4', '整理冰箱', 'shared', { category: 'cleaning', repeat: 'weekly', due_date: iso(1) }),
    t('7', '倒垃圾', 'shared', { category: 'cleaning', repeat: 'weekly', due_date: iso(2), assignee_id: LE }),
    t('5', '研究保險要問的問題', 'personal', { remind_on: iso(5) }),
    t('6', '換客廳燈泡', 'shared', { is_done: true, completed_by: LE, completed_at: now, owner_id: LE }),
  ],
}
function rc(id, title, category, est_cost, prep, cook, difficulty) {
  return { id, household_id: HID, owner_id: ME, visibility: 'shared', title, category, difficulty, prep_minutes: prep, cook_minutes: cook, servings: 2, est_cost, tips: id === 'r1' ? '番茄先炒出汁再放蛋，顏色和味道都會比較好。' : null, notes: null, source_url: null, updated_by: ME, created_at: now, updated_at: now }
}
function ig(recipe_id, position, name, quantity, unit) {
  return { id: recipe_id + position, recipe_id, position, name, quantity, unit, note: null }
}
function mp(offset, meal, recipe_id, custom_title = null) {
  return { id: 'mp' + offset + meal + (recipe_id ?? ''), household_id: HID, owner_id: ME, plan_date: iso(offset), meal, recipe_id, custom_title, servings: 2, notes: null }
}
function pol(id, insurer, name, policy_type, insured_id, visibility, premium, cycle, next_payment, fixed_expense_id) {
  return { id, household_id: HID, owner_id: ME, visibility, insured_id, insurer, name, policy_type, policyholder: null, policy_number: 'A123456789', coverage_amount: id === 'p1' ? 200000 : null, premium, cycle, next_payment, start_date: '2024-03-01', end_date: null, coverage_summary: id === 'p1' ? '住院日額 2,000\n實支實付 20 萬\n手術 依表給付' : null, notes: null, agent_contact: id === 'p1' ? '王小姐 0912-xxx-xxx' : null, fixed_expense_id, updated_by: ME, created_at: now, updated_at: now }
}
function ex(id, amount, spent_on, category, visibility, description, payer, fixed) {
  return { id, household_id: HID, owner_id: ME, visibility, amount, spent_on, category, payer_id: visibility === 'personal' ? ME : payer, payment_method: 'card', description, notes: null, fixed_expense_id: fixed ?? null, updated_by: ME, created_at: now, updated_at: now }
}
function fx(id, name, amount, category, cycle, next_due, visibility, auto_pay) {
  return { id, household_id: HID, owner_id: ME, visibility, name, amount, category, cycle, next_due, payer_id: visibility === 'shared' ? LE : ME, auto_pay, is_active: true, notes: null, updated_by: ME, created_at: now, updated_at: now }
}
function t(id, title, visibility, extra) {
  return { id, household_id: HID, owner_id: ME, visibility, title, notes: null, assignee_id: null, due_date: null, remind_on: null, priority: 'normal', category: null, repeat: 'none', repeat_days: null, is_done: false, completed_at: null, completed_by: null, updated_by: ME, created_at: now, updated_at: now, ...extra }
}

let session = scenario === 'auth' ? null : { user: { id: ME, email: 'an@example.com' } }
const listeners = []

// 預覽用：做完事情得到小魚餅乾
const REWARDED = new Set()
const award = (key) => { if (REWARDED.has(key)) return; REWARDED.add(key); const p = db.household_pet[0]; p.earned++; p.last_earned_by = ME }
class Q {
  constructor(table) { this.table = table; this.filters = []; this.op = 'select'; this.one = null; this.lim = null; this.orders = [] }
  select(c) { this.cols = c; return this }
  eq(c, v) { this.filters.push((r) => r[c] === v); return this }
  gte(c, v) { this.filters.push((r) => r[c] >= v); return this }
  lt(c, v) { this.filters.push((r) => r[c] < v); return this }
  in(c, vs) { this.filters.push((r) => vs.includes(r[c])); return this }
  order(c, o = {}) { this.orders.push([c, o.ascending !== false]); return this }
  limit(n) { this.lim = n; return this }
  not(c, op, v) { this.filters.push((r) => (op === 'is' ? r[c] != null : r[c] !== v)); return this }
  neq(col, v) {
    this.filters.push((r) => r[col] !== v)
    return this
  }
  or(str) {
    const parts = str.split(',').map((x) => { const [c, op, ...rest] = x.split('.'); return [c, op, rest.join('.').replace(/%/g, '').toLowerCase()] })
    this.filters.push((r) => parts.some(([c, op, q]) => op === 'is' ? r[c] == null : op === 'neq' ? r[c] != null && String(r[c]).toLowerCase() !== q : String(r[c] ?? '').toLowerCase().includes(q)))
    return this
  }
  range(a, b) { this.rng = [a, b]; return this }
  maybeSingle() { this.one = 'maybe'; return this }
  single() { this.one = 'single'; return this }
  insert(row) { this.op = 'insert'; this.row = row; return this }
  update(p) { this.op = 'update'; this.patch = p; return this }
  delete() { this.op = 'delete'; return this }
  then(res, rej) { return new Promise((r) => setTimeout(r, 120)).then(() => this.run()).then(res, rej) }
  run() {
    if (params.has('no24') && (['accounts', 'incomes', 'fixed_incomes', 'transfers', 'money_templates', 'account_balances'].includes(this.table))) return { data: null, error: { message: `Could not find the table 'public.${this.table}' in the schema cache` } }
    if (params.has('no24') && /account_id/.test(this.cols ?? '')) return { data: null, error: { message: `column ${this.table}.account_id does not exist` } }
    if (this.table === 'account_balances') {
      const sum = (t, f) => db[t].filter(f).reduce((n, r) => n + r.amount, 0)
      return { data: db.accounts.map((a) => ({ account_id: a.id, balance: a.opening_balance + sum('incomes', (r) => r.received_on <= iso(0) && r.account_id === a.id) - sum('expenses', (r) => r.spent_on <= iso(0) && r.account_id === a.id) + sum('transfers', (r) => r.moved_on <= iso(0) && r.to_account === a.id) - sum('transfers', (r) => r.moved_on <= iso(0) && r.from_account === a.id) })), error: null }
    }
    if (params.has('no26') && this.table === 'household_messages') return { data: null, error: { message: "Could not find the table 'public.household_messages' in the schema cache" } }
    const rows = db[this.table]
    if (this.op === 'insert') {
      let lastId = null
      for (const row of Array.isArray(this.row) ? this.row : [this.row]) {
        const id = String(Math.random()); lastId = id
        if (['cooking_logs', 'gratitude_entries', 'memories'].includes(this.table)) award(id)
        if (this.table === 'household_tasks') rows.push(t(id, row.title, row.visibility, { ...row, owner_id: ME }))
        else if (this.table === 'recipe_ratings') rows.push({ user_id: ME, updated_at: new Date().toISOString(), comment: null, ...row })
        else if (this.table === 'household_messages') rows.push({ id, author_id: ME, created_at: new Date().toISOString(), seen_at: null, ...row })
        else rows.push({ id, owner_id: ME, user_id: ME, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), updated_by: ME, fixed_expense_id: null, notes: null, ...row })
      }
      return { data: this.one ? { id: lastId } : null, error: null }
    }
    let out = rows.filter((r) => this.filters.every((f) => f(r)))
    // 跟資料庫的 keep_schedule 一樣（簡化：只處理每月）
    const normPlan = (r) => { if (!['fixed_expenses', 'fixed_incomes'].includes(this.table)) return; r.skipped ??= []; while (r.skipped.includes(r.next_due)) { const [y, m, d] = r.next_due.split('-').map(Number); const n = new Date(y, m, d, 12); r.next_due = n.toISOString().slice(0, 10) } r.skipped = r.skipped.filter((x) => x >= r.next_due); if (r.ends_before && r.next_due >= r.ends_before) r.is_active = false }
    if (this.op === 'update') { out.forEach((r) => { Object.assign(r, this.patch, { updated_by: ME, updated_at: new Date().toISOString() }); normPlan(r); if ((this.table === 'household_tasks' && this.patch.is_done === true) || (this.table === 'shopping_items' && this.patch.is_bought === true)) award(r.id); if (this.patch.is_done === true) { r.completed_by = ME; r.completed_at = new Date().toISOString() } }); return { data: null, error: null } }
    if (this.op === 'delete' && this.table === 'transfers') db.expenses = db.expenses.filter((e) => !out.some((o) => o.id === e.transfer_id))
    if (this.op === 'delete') { db[this.table] = rows.filter((r) => !out.includes(r)); return { data: null, error: null } }
    if (this.table === 'household_tasks') out = out.filter((r) => r.owner_id === ME || r.visibility === 'shared')
    for (const [c, asc] of this.orders.slice().reverse()) out = out.slice().sort((a, b) => ((a[c] ?? '￿') > (b[c] ?? '￿') ? 1 : -1) * (asc ? 1 : -1))
    if (this.lim) out = out.slice(0, this.lim)
    if (this.rng) out = out.slice(this.rng[0], this.rng[1] + 1)
    if (this.one) return { data: out[0] ? { ...out[0] } : null, error: null }
    return { data: out.map((r) => ({ ...r })), error: null }
  }
}

for (const [id, acct] of [['e1', 'a3'], ['e2', 'a1'], ['e3', 'a4'], ['e4', 'a3'], ['e6', 'a1'], ['e7', 'a1']]) { const e = db.expenses.find((x) => x.id === id); if (e) { e.account_id = acct; if (['a1', 'a3'].includes(acct)) e.payer_id = null } }
for (const f of db.fixed_expenses) f.account_id = f.id === 'f4' ? 'a1' : null

// 跟正式的 supabase-js 一樣：每次回到 App 都會再通知一次 SIGNED_IN，而且是新的物件
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && session) { session = JSON.parse(JSON.stringify(session)); listeners.forEach((l) => l('SIGNED_IN', session)) } })

export function createClient() {
  return {
    auth: {
      getSession: async () => ({ data: { session } }),
      onAuthStateChange: (cb) => { listeners.push(cb); return { data: { subscription: { unsubscribe() {} } } } },
      signInWithPassword: async () => { await new Promise((r) => setTimeout(r, 300)); session = { user: { id: ME, email: 'an@example.com' } }; listeners.forEach((l) => l('SIGNED_IN', session)); return { error: null } },
      signUp: async () => { await new Promise((r) => setTimeout(r, 300)); return { data: { session: null }, error: null } },
      signOut: async () => { session = null; listeners.forEach((l) => l('SIGNED_OUT', null)); return { error: null } },
      resetPasswordForEmail: async () => ({ error: null }),
      updateUser: async () => ({ error: null }),
    },
    from: (table) => new Q(table),
    rpc: async (fn, args) => {
      await new Promise((r) => setTimeout(r, 150))
      if (fn === 'see_messages') { db.household_messages.forEach((m) => { if (args.p_ids.includes(m.id) && m.author_id !== ME) m.seen_at ??= new Date().toISOString() }); return { data: null, error: null } }
      if (fn === 'feed_pet') { const p = db.household_pet[0]; if (p.eaten >= p.earned) return { data: [], error: null }; p.eaten++; p.last_fed_by = ME; p.last_fed_at = new Date().toISOString(); return { data: [{ ...p }], error: null } }
      const uid = () => String(Math.random()), ts = new Date().toISOString()
      if (fn === 'account_balance_on') { const A = db.accounts.find((x) => x.id === args.p_account); const sum = (t, k, f) => db[t].filter((r) => r[k] <= args.p_date && f(r)).reduce((n, r) => n + r.amount, 0); return { data: A.opening_balance + sum('incomes', 'received_on', (r) => r.account_id === A.id) - sum('expenses', 'spent_on', (r) => r.account_id === A.id) + sum('transfers', 'moved_on', (r) => r.to_account === A.id) - sum('transfers', 'moved_on', (r) => r.from_account === A.id), error: null } }
      if (fn === 'save_transfer') {
        const id = args.p_id ?? uid(); const row = { from_account: args.p_from, to_account: args.p_to, amount: args.p_amount, moved_on: args.p_moved_on, description: args.p_description }
        if (args.p_id) Object.assign(db.transfers.find((x) => x.id === id), row); else db.transfers.push({ id, household_id: HID, owner_id: ME, kind: 'transfer', created_at: ts, ...row })
        db.expenses = db.expenses.filter((e) => e.transfer_id !== id); const A = db.accounts.find((x) => x.id === args.p_from)
        if (args.p_fee > 0) db.expenses.push({ ...ex(uid(), args.p_fee, args.p_moved_on, 'other', A.visibility, '轉帳手續費', A.visibility === 'shared' ? null : ME), account_id: A.id, transfer_id: id })
        return { data: id, error: null }
      }
      if (fn === 'receive_fixed_income') { const f = db.fixed_incomes.find((x) => x.id === args.p_fixed_id); db.incomes.push({ id: uid(), household_id: HID, owner_id: ME, visibility: f.visibility, amount: f.amount, received_on: args.p_received_on, category: f.category, account_id: f.account_id, description: f.name, notes: null, created_at: ts, updated_at: ts }); const d = new Date(f.next_due); d.setMonth(d.getMonth() + 1); f.next_due = d.toISOString().slice(0, 10); return { data: 'x', error: null } }
      if (fn === 'settle_auto_payments') return { data: 0, error: null }
      if (fn === 'pay_fixed_expense') {
        const f = db.fixed_expenses.find((x) => x.id === args.p_fixed_id)
        db.expenses.push({ ...ex(String(Math.random()), args.p_amount, args.p_paid_on, f.category, f.visibility, f.name, ME, f.id), account_id: f.account_id ?? null })
        const d = new Date(f.next_due); d.setMonth(d.getMonth() + ({ monthly: 1, bimonthly: 2, quarterly: 3, semiannual: 6, yearly: 12 })[f.cycle]); f.next_due = d.toISOString().slice(0, 10)
        return { data: 'x', error: null }
      }
      if (fn === 'create_invitation') return { data: [{ code: 'H4KQ7MZP2XRA', expires_at: new Date(Date.now() + 7 * 864e5).toISOString() }], error: null }
      if (fn === 'accept_invitation') { db.household_members.push({ household_id: HID, user_id: ME, role: 'member', joined_at: now }, { household_id: HID, user_id: LE, role: 'owner', joined_at: now }); return { data: HID, error: null } }
      if (fn === 'create_household') { db.households[0].name = args.p_name; db.household_members.push({ household_id: HID, user_id: ME, role: 'owner', joined_at: now }); return { data: HID, error: null } }
      return { data: null, error: null, args }
    },
    storage: { from: () => ({ upload: async () => ({ error: null }), createSignedUrl: async () => ({ data: { signedUrl: 'about:blank' }, error: null }), createSignedUrls: async (paths) => ({ data: paths.map((p) => ({ path: p, signedUrl: PHOTO[p] ?? svg('#ccc', '#eee') })), error: null }), remove: async () => ({ error: null }) }) },
    channel: () => ({ on(_, f, cb) { if (f?.table === 'household_messages') window.addEventListener('mock:msg', cb); if (f?.table === 'anniversaries') window.addEventListener('mock:ann', cb); return this }, subscribe() { return this } }),
    removeChannel: async () => {},
  }
}

// 測試用：假裝對方傳來一句話／看過了
window.__partner = (body) => { db.household_messages.push({ id: String(Math.random()), household_id: 'h-1', author_id: 'u-le', body, created_at: new Date().toISOString(), seen_at: null }); window.dispatchEvent(new Event('mock:msg')) }
window.__partnerSaw = () => { db.household_messages.forEach((m) => { if (m.author_id === 'u-an') m.seen_at ??= new Date().toISOString() }); window.dispatchEvent(new Event('mock:msg')) }

setInterval(() => { const k = JSON.stringify(db.anniversaries); if (window.__ann !== undefined && window.__ann !== k) window.dispatchEvent(new Event('mock:ann')); window.__ann = k }, 300) // 假裝即時同步
window.__db = db
