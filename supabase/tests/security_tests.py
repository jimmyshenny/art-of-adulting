"""在本機模擬的 Supabase 上，用三個假帳號實際測試 RLS 與權限。"""
import subprocess, sys

DB = sys.argv[1] if len(sys.argv) > 1 else "t1"
S = "11111111-1111-1111-1111-111111111111"  # Shenny
J = "22222222-2222-2222-2222-222222222222"  # Jimmy
X = "33333333-3333-3333-3333-333333333333"  # 其他家的陌生人
Y = "44444444-4444-4444-4444-444444444444"  # 還沒加入任何家的新帳號


def run(sql, user=None, role="authenticated"):
    pre = ""
    if role:
        pre = f"set role {role};"
        if user:
            pre += f"select set_config('request.jwt.claim.sub', '{user}', false) is null;"
    p = subprocess.run(
        ["psql", "-h", "/tmp", "-p", "54329", "-U", "postgres", "-d", DB, "-tA", "-q", "-v", "ON_ERROR_STOP=1", "-c", pre + sql],
        capture_output=True, text=True,
    )
    lines = p.stdout.strip().splitlines()
    if user and lines and lines[0] == "f":
        lines = lines[1:]  # set_config 的輸出
    out = [l for l in lines if l]
    return p.returncode, (out[-1] if out else ""), p.stderr.strip()


results = []


def check(name, ok, detail=""):
    results.append((name, ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))


def expect_error(name, sql, user, needle=""):
    code, out, err = run(sql, user)
    check(name, code != 0 and needle.lower() in err.lower(), err or out)


def expect_value(name, sql, user, value, role="authenticated"):
    code, out, err = run(sql, user, role)
    check(name, code == 0 and out == str(value), err or f"got {out!r}, want {value!r}")


# ---------- 準備資料 ----------
run(f"insert into auth.users(id,email,raw_user_meta_data) values ('{S}','s@x.com','{{\"display_name\":\"Shenny\"}}'),('{J}','j@x.com','{{\"display_name\":\"Jimmy\"}}'),('{X}','x@x.com','{{}}'),('{Y}','y@x.com','{{}}')", role=None)
_, HID, _ = run("select public.create_household('Jimmy & Shenny')", S)
_, CODE, _ = run(f"select code from public.create_invitation('{HID}')", S)
run(f"select public.accept_invitation('{CODE}')", J)
_, HIDX, _ = run("select public.create_household('Other home')", X)

def ins(table, cols, user):
    keys = ",".join(cols)
    vals = ",".join(v if v.startswith("'") or v[0].isdigit() or v in ("true", "false", "null") else f"'{v}'" for v in cols.values())
    return run(f"insert into public.{table} ({keys}) values ({vals}) returning id", user)

_, E_SP, _ = ins("expenses", {"household_id": f"'{HID}'", "visibility": "'personal'", "amount": "500", "spent_on": "'2026-12-10'", "category": "'shopping'", "payer_id": f"'{S}'", "description": "'S private'"}, S)
_, E_SH, _ = ins("expenses", {"household_id": f"'{HID}'", "visibility": "'shared'", "amount": "1000", "spent_on": "'2026-12-10'", "category": "'food'", "payer_id": f"'{J}'", "description": "'groceries'"}, S)
_, E_JP, _ = ins("expenses", {"household_id": f"'{HID}'", "visibility": "'personal'", "amount": "300", "spent_on": "'2026-12-11'", "category": "'dining'", "description": "'J private'"}, J)
_, F_SP, _ = ins("fixed_expenses", {"household_id": f"'{HID}'", "visibility": "'personal'", "name": "'S phone'", "amount": "499", "cycle": "'monthly'", "next_due": "'2026-12-20'"}, S)
_, F_SH, _ = ins("fixed_expenses", {"household_id": f"'{HID}'", "visibility": "'shared'", "name": "'Internet'", "amount": "899", "cycle": "'monthly'", "next_due": "'2026-12-15'"}, S)
_, F_AUTO, _ = ins("fixed_expenses", {"household_id": f"'{HID}'", "visibility": "'shared'", "name": "'National pension'", "amount": "2658", "cycle": "'bimonthly'", "next_due": "'2026-08-31'", "auto_pay": "true"}, S)
ins("budgets", {"household_id": f"'{HID}'", "visibility": "'shared'", "amount": "20000"}, S)
ins("budgets", {"household_id": f"'{HID}'", "visibility": "'personal'", "amount": "5000"}, S)
ins("household_tasks", {"household_id": f"'{HID}'", "visibility": "'personal'", "title": "'S secret task'"}, S)
for v in [HID, CODE, HIDX, E_SP, E_SH, E_JP, F_SP, F_SH, F_AUTO]:
    assert v, "setup failed"

print("\n== 個人／共同資料隔離 ==")
expect_value("1. Jimmy 看不到 Shenny 的個人支出", f"select count(*) from public.expenses where id='{E_SP}'", J, 0)
expect_value("2. Shenny 看不到 Jimmy 的個人支出", f"select count(*) from public.expenses where id='{E_JP}'", S, 0)
expect_value("2b. Jimmy 看不到 Shenny 的個人待辦", "select count(*) from public.household_tasks where visibility='personal'", J, 0)
expect_value("2c. Jimmy 看不到 Shenny 的個人固定支出", f"select count(*) from public.fixed_expenses where id='{F_SP}'", J, 0)
expect_value("2d. Jimmy 看不到 Shenny 的個人預算", "select count(*) from public.budgets where visibility='personal'", J, 0)
expect_value("2e. Jimmy 看得到共同支出（正向確認）", f"select count(*) from public.expenses where id='{E_SH}'", J, 1)

print("\n== 未登入與其他家 ==")
code, out, err = run("select count(*) from public.expenses", None, "anon")
check("3. 未登入者讀不到支出", code != 0 and "permission denied" in err, err or out)
code, out, err = run("select count(*) from public.household_tasks", None, "anon")
check("3b. 未登入者讀不到待辦", code != 0 and "permission denied" in err, err or out)
expect_value("4. 其他家的人讀不到我們的共同支出", "select count(*) from public.expenses", X, 0)
expect_value("4b. 其他家的人讀不到我們的家", f"select count(*) from public.households where id='{HID}'", X, 0)
expect_error("4c. 其他家的人無法把支出寫進我們家", f"insert into public.expenses (household_id, visibility, amount, spent_on) values ('{HID}','shared',1,'2026-12-01')", X, "row-level security")

print("\n== 改 ID／偽造欄位 ==")
code, out, err = run(f"update public.expenses set amount=1 where id='{E_SP}' returning id", J)
expect_value("5. Jimmy 改 ID 也改不到 Shenny 的個人支出", f"select amount from public.expenses where id='{E_SP}'", S, 500)
expect_error("5b. 無法自己指定 owner_id", f"insert into public.expenses (household_id, owner_id, visibility, amount, spent_on) values ('{HID}','{S}','shared',1,'2026-12-01')", J, "permission denied")
expect_error("5c. 無法修改 owner_id", f"update public.expenses set owner_id='{J}' where id='{E_SH}'", J, "permission denied")
expect_error("5d. 無法修改 household_id", f"update public.expenses set household_id='{HIDX}' where id='{E_SH}'", S, "permission denied")
expect_error("5e. 非建立者不能把共同改成個人", f"update public.expenses set visibility='personal' where id='{E_SH}'", J, "only the owner")
expect_error("5f. 付款人不能是其他家的人", f"insert into public.expenses (household_id, visibility, amount, spent_on, payer_id) values ('{HID}','shared',1,'2026-12-01','{X}')", J, "row-level security")
expect_error("5g. 個人支出的付款人只能是自己", f"insert into public.expenses (household_id, visibility, amount, spent_on, payer_id) values ('{HID}','personal',1,'2026-12-01','{S}')", J, "expenses_personal_payer")
expect_error("5h. 金額不能是負數", f"insert into public.expenses (household_id, visibility, amount, spent_on) values ('{HID}','shared',-5,'2026-12-01')", J, "check constraint")

print("\n== 成員與邀請 ==")
expect_error("7. 無法自己新增 household 成員", f"insert into public.household_members (household_id, user_id) values ('{HID}','{X}')", X, "permission denied")
expect_error("7b. 無法把自己改成 owner", f"update public.household_members set role='owner' where user_id='{J}'", J, "permission denied")
expect_error("10. 用過的邀請碼不能再用", f"select public.accept_invitation('{CODE}')", Y, "invalid or expired")
run("insert into public.household_invitations (household_id, code_hash, code_hint, invited_by, expires_at) values ('" + HID + "', encode(extensions.digest('EXPDEXPDEXPD','sha256'),'hex'), 'EXPD', '" + S + "', now() - interval '1 day')", role=None)
expect_error("10d. 過期的邀請碼不能用", "select public.accept_invitation('EXPD-EXPD-EXPD')", Y, "invalid or expired")
expect_error("10b. 讀不到邀請碼雜湊", "select code_hash from public.household_invitations", J, "permission denied")
expect_error("10c. 隨便猜的邀請碼無效", "select public.accept_invitation('AAAA-BBBB-CCCC')", Y, "invalid or expired")

print("\n== 繳費函式 ==")
expect_error("11. Jimmy 不能幫 Shenny 的個人固定支出記帳", f"select public.pay_fixed_expense('{F_SP}')", J, "not found")
expect_error("11b. 其他家的人不能執行我們家的自動扣款", f"select public.settle_auto_payments('{HID}')", X, "not a member")
run(f"select public.pay_fixed_expense('{F_SH}', '2026-12-15', 899)", J)
expect_value("12. 已繳：共同固定支出記成一筆支出", f"select count(*) from public.expenses where fixed_expense_id='{F_SH}'", S, 1)
expect_value("12b. 已繳：下次繳費日往後一個月", f"select next_due from public.fixed_expenses where id='{F_SH}'", S, "2027-01-15")
code, n1, err = run(f"select public.settle_auto_payments('{HID}')", S)
code2, n2, err2 = run(f"select public.settle_auto_payments('{HID}')", J)
check("13. 自動扣款：補記過期的每一期，第二次執行不會重複", n1 not in ("", "0") and n2 == "0", f"{n1} / {n2} {err} {err2}")
expect_value("13b. 自動扣款：國民年金下次繳費日在今天之後", f"select next_due > public.taipei_today() from public.fixed_expenses where id='{F_AUTO}'", None, "t", role=None)


# ---------- Phase 2b（有執行 phase2b_life.sql 才測） ----------
code, has2b, _ = run("select count(*) from information_schema.tables where table_name='shopping_items'", None, None)
if has2b == "1":
    print("\n== Phase 2b 採買／筆記／重複任務 ==")
    ins("shopping_items", {"household_id": f"'{HID}'", "name": "'牛奶'", "quantity": "'2'"}, S)
    expect_value("20. Jimmy 看得到 Shenny 加的採買項目", "select count(*) from public.shopping_items", J, 1)
    expect_value("20b. 其他家的人看不到我們的採買清單", "select count(*) from public.shopping_items", X, 0)
    expect_error("20c. 其他家的人無法加到我們的採買清單", f"insert into public.shopping_items (household_id, name) values ('{HID}','x')", X, "row-level security")
    run("update public.shopping_items set is_bought=true", J)
    expect_value("20d. 勾選已買會記錄是誰買的", f"select bought_by from public.shopping_items", None, J, role=None)
    ins("household_notes", {"household_id": f"'{HID}'", "visibility": "'personal'", "title": "'S diary'"}, S)
    ins("household_notes", {"household_id": f"'{HID}'", "visibility": "'shared'", "title": "'Plans'"}, S)
    expect_value("21. Jimmy 看不到 Shenny 的個人筆記", "select count(*) from public.household_notes where title='S diary'", J, 0)
    expect_value("21b. Jimmy 看得到共同筆記", "select count(*) from public.household_notes where title='Plans'", J, 1)
    expect_error("21c. 非建立者不能把共同筆記改成個人", "update public.household_notes set visibility='personal' where title='Plans'", J, "only the owner")
    expect_error("22. 新增待辦無法指定 owner_id", f"insert into public.household_tasks (household_id, owner_id, title) values ('{HID}','{S}','x')", J, "permission denied")
    _, TID, _ = ins("household_tasks", {"household_id": f"'{HID}'", "visibility": "'shared'", "title": "'倒垃圾'", "due_date": "'2026-12-10'", "repeat": "'weekly'", "category": "'cleaning'"}, S)
    run(f"update public.household_tasks set is_done=true where id='{TID}'", J)
    expect_value("23. 每週任務完成後自動建立下一次", "select count(*) from public.household_tasks where title='倒垃圾' and not is_done", S, 1)
    expect_value("23b. 下一次的建立者仍是原本的人", "select owner_id from public.household_tasks where title='倒垃圾' and not is_done", None, S, role=None)
    expect_value("23c. 下一次的日期在今天之後", "select due_date > public.taipei_today() from public.household_tasks where title='倒垃圾' and not is_done", None, "t", role=None)
    run(f"update public.household_tasks set is_done=false where id='{TID}'", J)
    run(f"update public.household_tasks set is_done=true where id='{TID}'", J)
    expect_value("23d. 反覆勾選同一筆不會重複產生下一次", "select count(*) from public.household_tasks where title='倒垃圾' and not is_done", S, 1)


# ---------- Phase 3a（有執行 phase3a_cooking.sql 才測） ----------
code, has3a, _ = run("select count(*) from information_schema.tables where table_name='recipes'", None, None)
if has3a == "1":
    print("\n== Phase 3a 料理 ==")
    _, R_SH, _ = ins("recipes", {"household_id": f"'{HID}'", "visibility": "'shared'", "title": "'番茄炒蛋'", "est_cost": "120"}, S)
    _, R_SP, _ = ins("recipes", {"household_id": f"'{HID}'", "visibility": "'personal'", "title": "'祕密食譜'"}, S)
    ins("recipe_ingredients", {"recipe_id": f"'{R_SH}'", "name": "'番茄'", "quantity": "2", "unit": "'顆'"}, S)
    ins("recipe_ingredients", {"recipe_id": f"'{R_SP}'", "name": "'祕密醬'"}, S)
    expect_value("30. Jimmy 看得到共同食譜的食材", f"select count(*) from public.recipe_ingredients where recipe_id='{R_SH}'", J, 1)
    expect_value("30b. Jimmy 看不到 Shenny 個人食譜", f"select count(*) from public.recipes where id='{R_SP}'", J, 0)
    expect_value("30c. Jimmy 看不到個人食譜的食材", f"select count(*) from public.recipe_ingredients where recipe_id='{R_SP}'", J, 0)
    expect_error("30d. Jimmy 無法替 Shenny 的個人食譜加食材", f"insert into public.recipe_ingredients (recipe_id, name) values ('{R_SP}','x')", J, "row-level security")
    expect_value("30e. 其他家的人看不到我們的食譜", "select count(*) from public.recipes", X, 0)
    expect_error("30f. 其他家的人無法加食材到我們的食譜", f"insert into public.recipe_ingredients (recipe_id, name) values ('{R_SH}','x')", X, "row-level security")
    run(f"insert into public.recipe_ratings (recipe_id, rating) values ('{R_SH}', 5)", S)
    run(f"insert into public.recipe_ratings (recipe_id, rating) values ('{R_SH}', 4)", J)
    expect_value("31. 兩個人各自評分", f"select count(*) from public.recipe_ratings where recipe_id='{R_SH}'", S, 2)
    run(f"update public.recipe_ratings set rating=1 where recipe_id='{R_SH}' and user_id='{S}'", J)
    expect_value("31b. Jimmy 改不到 Shenny 的評分", f"select rating from public.recipe_ratings where recipe_id='{R_SH}' and user_id='{S}'", S, 5)
    expect_error("31c. 無法冒用別人的名義評分", f"insert into public.recipe_ratings (recipe_id, user_id, rating) values ('{R_SH}','{S}',3)", J, "permission denied")
    ins("meal_plan_items", {"household_id": f"'{HID}'", "plan_date": "'2026-12-14'", "meal": "'dinner'", "recipe_id": f"'{R_SH}'"}, J)
    expect_value("32. 共同食譜可以排進菜單", "select count(*) from public.meal_plan_items", S, 1)
    expect_error("32b. 個人食譜不能放進共同菜單", f"insert into public.meal_plan_items (household_id, plan_date, meal, recipe_id) values ('{HID}','2026-12-15','dinner','{R_SP}')", S, "only shared recipes")
    expect_error("32c. 其他家的人無法改我們的菜單", f"insert into public.meal_plan_items (household_id, plan_date, meal, custom_title) values ('{HID}','2026-12-15','dinner','x')", X, "row-level security")


# ---------- Phase 3b（有執行 phase3b_insurance.sql 才測） ----------
code, has3b, _ = run("select count(*) from information_schema.tables where table_name='insurance_policies'", None, None)
if has3b == "1":
    print("\n== Phase 3b 保險與文件 ==")
    _, P_SP, _ = ins("insurance_policies", {"household_id": f"'{HID}'", "visibility": "'personal'", "insurer": "'A 人壽'", "name": "'S 醫療險'", "policy_number": "'P123456'", "insured_id": f"'{S}'"}, S)
    _, P_SH, _ = ins("insurance_policies", {"household_id": f"'{HID}'", "visibility": "'shared'", "insurer": "'B 產險'", "name": "'住宅火險'"}, S)
    expect_value("40. Jimmy 看不到 Shenny 的個人保單", f"select count(*) from public.insurance_policies where id='{P_SP}'", J, 0)
    expect_value("40b. Jimmy 看得到共同保單", f"select count(*) from public.insurance_policies where id='{P_SH}'", J, 1)
    expect_value("40c. 其他家的人看不到我們的保單", "select count(*) from public.insurance_policies", X, 0)
    expect_error("40d. 被保險人必須是家庭成員", f"insert into public.insurance_policies (household_id, insurer, name, insured_id) values ('{HID}','x','x','{X}')", S, "household member")
    _, F_X, _ = ins("fixed_expenses", {"household_id": f"'{HIDX}'", "visibility": "'shared'", "name": "'x'", "amount": "1", "next_due": "'2027-01-01'"}, X)
    expect_error("40e. 不能連到別家的固定支出", f"update public.insurance_policies set fixed_expense_id='{F_X}' where id='{P_SH}'", S, "fixed expense not found")
    path_sp = f"{HID}/{P_SP}/a.pdf"
    path_sh = f"{HID}/{P_SH}/b.pdf"
    run(f"insert into storage.objects (bucket_id, name) values ('insurance-docs','{path_sp}')", S)
    run(f"insert into public.insurance_documents (policy_id, file_path, file_name, mime_type, size_bytes) values ('{P_SP}','{path_sp}','a.pdf','application/pdf',100)", S)
    expect_value("41. Shenny 可以上傳自己保單的文件", f"select count(*) from storage.objects where name='{path_sp}'", S, 1)
    expect_value("41b. Jimmy 讀不到 Shenny 個人保單的檔案", f"select count(*) from storage.objects where name='{path_sp}'", J, 0)
    expect_value("41c. Jimmy 讀不到 Shenny 個人保單的文件紀錄", "select count(*) from public.insurance_documents", J, 0)
    expect_error("41d. Jimmy 無法上傳到 Shenny 的個人保單", f"insert into storage.objects (bucket_id, name) values ('insurance-docs','{HID}/{P_SP}/x.pdf')", J, "row-level security")
    expect_error("41e. 其他家的人無法上傳到我們的共同保單", f"insert into storage.objects (bucket_id, name) values ('insurance-docs','{path_sh}')", X, "row-level security")
    expect_error("41f. 亂寫的路徑一律拒絕", "insert into storage.objects (bucket_id, name) values ('insurance-docs','../../etc/passwd')", S, "row-level security")
    expect_error("41g. 文件紀錄的路徑必須和保單相符", f"insert into public.insurance_documents (policy_id, file_path, file_name, mime_type, size_bytes) values ('{P_SH}','{path_sp}','a.pdf','application/pdf',100)", S, "invalid file path")
    expect_error("41h. 不接受 PDF 和圖片以外的檔案", f"insert into public.insurance_documents (policy_id, file_path, file_name, mime_type, size_bytes) values ('{P_SH}','{HID}/{P_SH}/x.exe','x.exe','application/x-msdownload',100)", S, "check constraint")
    code, out, err = run("select count(*) from storage.objects", None, "anon")
    check("41i. 未登入者讀不到任何檔案", code != 0 or out == "0", err or out)
    expect_value("41j. bucket 是私人的（沒有公開網址）", "select public from storage.buckets where id='insurance-docs'", None, "f", role=None)
    run(f"insert into public.insurance_review_items (policy_id, kind, body) values ('{P_SP}','question','理賠要多久？')", S)
    expect_value("42. Jimmy 看不到 Shenny 個人保單的待確認事項", "select count(*) from public.insurance_review_items", J, 0)


# ---------- Phase 4（有執行 phase4_grow.sql 才測） ----------
code, has4, _ = run("select count(*) from information_schema.tables where table_name='qualities'", None, None)
if has4 == "1":
    print("\n== Phase 4 Grow Together ==")
    _, Q1, _ = ins("qualities", {"household_id": f"'{HID}'", "title": "'耐心'"}, S)
    expect_value("50. Jimmy 看得到共同的特質庫", "select count(*) from public.qualities", J, 1)
    expect_value("50b. 其他家的人看不到我們的特質庫", "select count(*) from public.qualities", X, 0)
    expect_error("50c. 研讀資料只接受 https 連結", f"insert into public.study_resources (household_id, title, url) values ('{HID}','x','javascript:alert(1)')", S, "check constraint")
    _, QX, _ = ins("qualities", {"household_id": f"'{HIDX}'", "title": "'x'"}, X)
    expect_error("50d. 不能把別家的特質掛到我們的資料", f"insert into public.study_resources (household_id, quality_id, title) values ('{HID}','{QX}','x')", S, "quality not found")
    ins("study_notes", {"household_id": f"'{HID}'", "quality_id": f"'{Q1}'", "visibility": "'personal'", "body": "'我的心得'"}, S)
    ins("study_notes", {"household_id": f"'{HID}'", "quality_id": f"'{Q1}'", "visibility": "'shared'", "body": "'一起的心得'"}, S)
    expect_value("51. Jimmy 看不到 Shenny 的個人心得", "select count(*) from public.study_notes where body='我的心得'", J, 0)
    expect_value("51b. Jimmy 看得到共同心得", "select count(*) from public.study_notes where body='一起的心得'", J, 1)
    _, C1, _ = ins("practice_challenges", {"household_id": f"'{HID}'", "quality_id": f"'{Q1}'", "week_start": "'2026-12-07'", "theme": "'耐心'"}, S)
    expect_error("52. 每週主題必須從星期一開始", f"insert into public.practice_challenges (household_id, week_start, theme) values ('{HID}','2026-12-09','x')", S, "check constraint")
    _, R1, _ = ins("practice_records", {"challenge_id": f"'{C1}'", "household_id": f"'{HID}'", "record_date": "'2026-12-08'", "reflection": "'有先聽完再回應'"}, S)
    expect_value("53. 實踐紀錄預設只有自己看得到", "select count(*) from public.practice_records", J, 0)
    run(f"update public.practice_records set visibility='shared' where id='{R1}'", S)
    expect_value("53b. 本人選擇分享後，另一半才看得到", "select count(*) from public.practice_records", J, 1)
    run(f"update public.practice_records set reflection='被改了' where id='{R1}'", J)
    expect_value("53c. 另一半不能修改你分享的紀錄", f"select reflection from public.practice_records where id='{R1}'", S, "有先聽完再回應")
    expect_error("53d. 不能替另一半新增實踐紀錄", f"insert into public.practice_records (challenge_id, household_id, owner_id, record_date) values ('{C1}','{HID}','{S}','2026-12-09')", J, "permission denied")
    expect_error("53e. 其他家的人無法寫入我們的實踐主題", f"insert into public.practice_records (challenge_id, household_id, record_date) values ('{C1}','{HIDX}','2026-12-09')", X, "challenge not found")


# ---------- Phase 4b（有執行 phase4b_growth_plans.sql 才測） ----------
code, has4b, _ = run("select count(*) from information_schema.tables where table_name='growth_plans'", None, None)
if has4b == "1":
    print("\n== Phase 4b 每月成長計畫 ==")
    _, G1, _ = ins("growth_plans", {"household_id": f"'{HID}'", "month": "'2026-12-01'", "weaknesses": "'容易急躁'", "quality_title": "'耐心'"}, S)
    expect_value("60. 弱點和計畫預設只有自己看得到", "select count(*) from public.growth_plans", J, 0)
    expect_value("60b. 其他家的人看不到", "select count(*) from public.growth_plans", X, 0)
    run(f"update public.growth_plans set visibility='shared' where id='{G1}'", S)
    expect_value("60c. 本人分享後另一半才看得到", "select count(*) from public.growth_plans", J, 1)
    run(f"update public.growth_plans set review_progress='still' where id='{G1}'", J)
    expect_value("60d. 另一半不能替你寫回顧", f"select coalesce(review_progress,'none') from public.growth_plans where id='{G1}'", S, "none")
    expect_error("60e. 一個人一個月只有一份計畫", f"insert into public.growth_plans (household_id, month, quality_title) values ('{HID}','2026-12-01','x')", S, "duplicate key")
    expect_error("60f. 月份必須是 1 號", f"insert into public.growth_plans (household_id, month, quality_title) values ('{HID}','2027-01-05','x')", S, "check constraint")


# ---------- Phase 4c（有執行 phase4c_gratitude.sql 才測） ----------
code, has4c, _ = run("select count(*) from information_schema.tables where table_name='gratitude_entries'", None, None)
if has4c == "1":
    print("\n== Phase 4c 感謝紀錄 ==")
    _, GR1, _ = ins("gratitude_entries", {"household_id": f"'{HID}'", "kind": "'jehovah'", "body": "'謝謝今天平安'", "entry_date": "'2026-12-12'"}, S)
    _, GR2, _ = ins("gratitude_entries", {"household_id": f"'{HID}'", "kind": "'partner'", "visibility": "'shared'", "body": "'謝謝你幫我洗碗'", "entry_date": "'2026-12-12'"}, S)
    expect_value("70. 「只有我」的感謝另一半看不到", f"select count(*) from public.gratitude_entries where id='{GR1}'", J, 0)
    expect_value("70b. 分享的感謝另一半看得到", f"select count(*) from public.gratitude_entries where id='{GR2}'", J, 1)
    run(f"update public.gratitude_entries set body='改掉' where id='{GR2}'", J)
    expect_value("70c. 另一半不能修改你的感謝", f"select body from public.gratitude_entries where id='{GR2}'", S, "謝謝你幫我洗碗")
    expect_value("70d. 其他家的人看不到", "select count(*) from public.gratitude_entries", X, 0)

# ---------- Phase 6（有執行 phase6_categories.sql 才測） ----------
code, has6, _ = run("select count(*) from information_schema.tables where table_name='category_settings'", None, None)
if has6 == "1":
    print("\n== Phase 6 自訂分類 ==")
    _, CAT1, _ = ins("category_settings", {"household_id": f"'{HID}'", "kind": "'expense'", "label": "'寵物'"}, S)
    expect_value("80. 另一半看得到共用的自訂分類", f"select count(*) from public.category_settings where id='{CAT1}'", J, 1)
    expect_value("80b. 其他家的人看不到", "select count(*) from public.category_settings", X, 0)
    expect_error("80c. 其他家的人不能在我們家新增分類", f"insert into public.category_settings (household_id, kind, label) values ('{HID}','expense','x')", X, "row-level security")
    _, EC, ecerr = ins("expenses", {"household_id": f"'{HID}'", "visibility": "'shared'", "amount": "200", "spent_on": "'2026-12-12'", "category": f"'c:{CAT1}'", "description": "'飼料'"}, S)
    check("81. 支出可以用自訂分類", len(EC) == 36, ecerr)
    _, CATX, _ = ins("category_settings", {"household_id": f"'{HIDX}'", "kind": "'expense'", "label": "'別人家'"}, X)
    expect_error("81b. 不能用別人家的自訂分類", f"insert into public.expenses (household_id, amount, spent_on, category) values ('{HID}',1,'2026-12-12','c:{CATX}')", S, "找不到這個分類")
    expect_error("81c. 不能把支出分類用在待辦", f"insert into public.household_tasks (household_id, title, category) values ('{HID}','x','c:{CAT1}')", S, "找不到這個分類")
    expect_error("81d. 亂打的分類值會被擋", f"insert into public.expenses (household_id, amount, spent_on, category) values ('{HID}',1,'2026-12-12','hacker')", S, "check constraint")
    expect_error("81e. 內建分類只能是清單裡的值", f"insert into public.category_settings (household_id, kind, builtin, label) values ('{HID}','expense','nope','x')", S, "不認得")
    _, CB, _ = ins("category_settings", {"household_id": f"'{HID}'", "kind": "'expense'", "builtin": "'food'", "label": "'買菜'"}, S)
    expect_error("81f. 同一個內建分類只能設定一次", f"insert into public.category_settings (household_id, kind, builtin, label) values ('{HID}','expense','food','y')", J, "duplicate key")
    run(f"update public.category_settings set household_id='{HIDX}' where id='{CAT1}'", S)
    expect_value("81g. 不能把分類搬到別的家", f"select household_id from public.category_settings where id='{CAT1}'", S, HID)
    expect_error("81h. 不能改分類的種類", f"update public.category_settings set kind='task' where id='{CAT1}'", S, "permission denied")
    run(f"delete from public.category_settings where id='{CAT1}'", X)
    expect_value("81i. 其他家的人刪不掉", f"select count(*) from public.category_settings where id='{CAT1}'", S, 1)
    run(f"delete from public.category_settings where id='{CAT1}'", J)
    expect_value("82. 刪除自訂分類後，用到的支出改回「其他」", f"select category from public.expenses where id='{EC}'", S, "other")

# ---------- Phase 7（有執行 phase7_memories.sql 才測） ----------
code, has7, _ = run("select count(*) from information_schema.tables where table_name='memories'", None, None)
if has7 == "1":
    print("\n== Phase 7 紀念日與回憶 ==")
    _, A1, _ = ins("anniversaries", {"household_id": f"'{HID}'", "title": "'結婚紀念日'", "event_date": "'2027-02-27'"}, S)
    _, A2, _ = ins("anniversaries", {"household_id": f"'{HID}'", "visibility": "'personal'", "title": "'驚喜計畫'", "event_date": "'2027-03-01'"}, S)
    expect_value("90. 紀念日預設是共同的，另一半看得到", f"select count(*) from public.anniversaries where id='{A1}'", J, 1)
    expect_value("90b. 個人的紀念日另一半看不到", f"select count(*) from public.anniversaries where id='{A2}'", J, 0)
    expect_value("90c. 其他家的人看不到", "select count(*) from public.anniversaries", X, 0)
    _, M_SH, _ = ins("memories", {"household_id": f"'{HID}'", "title": "'第一次約會'", "memory_date": "'2024-05-01'"}, S)
    _, M_SP, _ = ins("memories", {"household_id": f"'{HID}'", "visibility": "'personal'", "title": "'私人日記'", "memory_date": "'2026-12-01'"}, S)
    expect_value("91. 共同回憶另一半看得到", f"select count(*) from public.memories where id='{M_SH}'", J, 1)
    expect_value("91b. 個人回憶另一半看不到", f"select count(*) from public.memories where id='{M_SP}'", J, 0)
    expect_error("91c. 不能把回憶建在別人家", f"insert into public.memories (household_id, title, memory_date) values ('{HID}','x','2026-01-01')", X, "row-level security")
    run(f"update public.memories set visibility='personal' where id='{M_SH}'", J)
    expect_value("91d. 只有建立的人能改共同／個人", f"select visibility from public.memories where id='{M_SH}'", S, "shared")
    p_sh = f"{HID}/{M_SH}/a.jpg"
    p_sp = f"{HID}/{M_SP}/b.jpg"
    run(f"insert into storage.objects (bucket_id, name) values ('memory-photos','{p_sh}')", J)
    _, PH1, pherr = run(f"insert into public.memory_photos (memory_id, file_path, mime_type, size_bytes) values ('{M_SH}','{p_sh}','image/jpeg',1000) returning id", J)
    check("92. 另一半可以在共同回憶加照片", len(PH1) == 36, pherr)
    expect_error("92b. 另一半不能上傳到個人回憶", f"insert into storage.objects (bucket_id, name) values ('memory-photos','{p_sp}')", J, "row-level security")
    expect_error("92c. 其他家的人不能上傳", f"insert into storage.objects (bucket_id, name) values ('memory-photos','{HID}/{M_SH}/x.jpg')", X, "row-level security")
    expect_value("92d. 其他家的人讀不到照片", f"select count(*) from storage.objects where bucket_id='memory-photos'", X, 0)
    expect_error("92e. 照片紀錄的路徑必須和回憶相符", f"insert into public.memory_photos (memory_id, file_path, mime_type, size_bytes) values ('{M_SH}','{p_sp}','image/jpeg',1)", S, "invalid file path")
    expect_error("92f. 只接受照片格式", f"insert into public.memory_photos (memory_id, file_path, mime_type, size_bytes) values ('{M_SH}','{HID}/{M_SH}/x.pdf','application/pdf',1)", S, "check constraint")
    expect_error("92g. 單張超過 5 MB 會被擋", f"insert into public.memory_photos (memory_id, file_path, mime_type, size_bytes) values ('{M_SH}','{HID}/{M_SH}/big.jpg','image/jpeg',6000000)", S, "check constraint")
    expect_error("92h. 亂寫的路徑一律拒絕", "insert into storage.objects (bucket_id, name) values ('memory-photos','../x.jpg')", S, "row-level security")
    expect_value("92i. bucket 是私人的", "select public from storage.buckets where id='memory-photos'", None, "f", role=None)
    run(f"insert into storage.objects (bucket_id, name) values ('memory-photos','{p_sp}')", S)
    expect_value("92j. 個人回憶的照片另一半讀不到", f"select count(*) from storage.objects where name='{p_sp}'", J, 0)
    run(f"delete from public.memories where id='{M_SH}'", S)
    expect_value("93. 刪除回憶時照片紀錄一起刪除", f"select count(*) from public.memory_photos where id='{PH1}'", S, 0)

# ---------- Phase 8（有執行 phase8_goals.sql 才測） ----------
code, has8, _ = run("select count(*) from information_schema.tables where table_name='goals'", None, None)
if has8 == "1":
    print("\n== Phase 8 共同目標 ==")
    _, G_SH, _ = ins("goals", {"household_id": f"'{HID}'", "title": "'在家辦交往'", "kind": "'count'", "target_count": "3", "unit": "'次'"}, S)
    _, G_SP, _ = ins("goals", {"household_id": f"'{HID}'", "visibility": "'personal'", "title": "'驚喜基金'", "kind": "'money'", "target_amount": "20000"}, S)
    expect_value("100. 共同目標另一半看得到", f"select count(*) from public.goals where id='{G_SH}'", J, 1)
    expect_value("100b. 個人目標另一半看不到", f"select count(*) from public.goals where id='{G_SP}'", J, 0)
    expect_value("100c. 其他家的人看不到", "select count(*) from public.goals", X, 0)
    expect_error("100d. 次數目標一定要有目標次數", f"insert into public.goals (household_id, title, kind) values ('{HID}','x','count')", S, "goals_kind_fields")
    _, E1, e1err = run(f"insert into public.goal_entries (goal_id, note) values ('{G_SH}','邀了王家') returning id", J)
    check("101. 另一半可以在共同目標 +1", len(E1) == 36, e1err)
    expect_value("101b. 紀錄會記下是誰做的", f"select created_by from public.goal_entries where id='{E1}'", S, J)
    expect_error("101c. 不能冒名替對方記錄", f"insert into public.goal_entries (goal_id, created_by) values ('{G_SH}','{S}')", J, "permission denied")
    expect_error("101d. 另一半不能在個人目標記錄", f"insert into public.goal_entries (goal_id, amount) values ('{G_SP}',100)", J, "row-level security")
    expect_error("101e. 其他家的人不能記錄", f"insert into public.goal_entries (goal_id) values ('{G_SH}')", X, "row-level security")
    expect_error("101f. 紀錄不能修改（只能刪掉重記）", f"update public.goal_entries set note='x' where id='{E1}'", J, "permission denied")
    _, ST1, _ = run(f"insert into public.goal_steps (goal_id, title) values ('{G_SH}','準備點心') returning id", S)
    run(f"update public.goal_steps set is_done=true where id='{ST1}'", J)
    expect_value("102. 步驟打勾會記下是誰完成的", f"select done_by from public.goal_steps where id='{ST1}'", S, J)
    expect_value("102b. 其他家的人看不到步驟", "select count(*) from public.goal_steps", X, 0)
    run(f"update public.goals set status='done' where id='{G_SH}'", J)
    expect_value("103. 標記完成會記錄完成時間", f"select done_at is not null from public.goals where id='{G_SH}'", S, "t")
    expect_error("103b. 不能改目標的種類", f"update public.goals set kind='money' where id='{G_SH}'", S, "permission denied")
    run(f"update public.goals set visibility='personal' where id='{G_SH}'", J)
    expect_value("103c. 只有建立的人能改共同／個人", f"select visibility from public.goals where id='{G_SH}'", S, "shared")
    run(f"delete from public.goals where id='{G_SH}'", S)
    expect_value("104. 刪除目標時紀錄和步驟一起刪除", f"select count(*) from public.goal_entries where goal_id='{G_SH}'", None, 0, role=None)

# ---------- Phase 9（有執行 phase9_activity.sql 才測） ----------
code, has9, _ = run("select count(*) from information_schema.tables where table_name='activity_log'", None, None)
if has9 == "1":
    print("\n== Phase 9 動態通知 ==")
    _, T1, _ = ins("household_tasks", {"household_id": f"'{HID}'", "visibility": "'shared'", "title": "'動態測試倒垃圾'"}, S)
    expect_value("110. 新增共同待辦會留下動態，另一半看得到", f"select count(*) from public.activity_log where row_id='{T1}' and action='insert'", J, 1)
    _, T2, _ = ins("household_tasks", {"household_id": f"'{HID}'", "visibility": "'personal'", "title": "'私人動態'"}, S)
    expect_value("110b. 個人資料不留動態", f"select count(*) from public.activity_log where row_id='{T2}'", None, 0, role=None)
    expect_value("110c. 其他家的人看不到動態", f"select count(*) from public.activity_log where household_id='{HID}'", X, 0)
    expect_error("110d. 不能自己寫動態（冒名）", f"insert into public.activity_log (household_id, actor_id, entity, action) values ('{HID}','{J}','task','insert')", S, "permission denied")
    expect_error("110e. 不能刪除動態", "delete from public.activity_log", J, "permission denied")
    run(f"update public.household_tasks set notes='a' where id='{T1}'", S)
    run(f"update public.household_tasks set notes='b' where id='{T1}'", S)
    expect_value("111. 短時間連續修改只留一則", f"select count(*) from public.activity_log where row_id='{T1}'", None, 1, role=None)
    run(f"update public.household_tasks set is_done=true where id='{T1}'", J)
    expect_value("111b. 完成待辦會記成「完成」且記下是誰", f"select actor_id from public.activity_log where row_id='{T1}' and action='complete'", None, J, role=None)
    run(f"update public.household_tasks set visibility='personal' where id='{T1}'", S)
    expect_value("111c. 改成只有我會記一則「不再共同」", f"select count(*) from public.activity_log where row_id='{T1}' and action='unshare'", None, 1, role=None)
    run(f"update public.household_tasks set notes='secret' where id='{T1}'", S)
    expect_value("111d. 變成個人後再修改不再留動態", f"select count(*) from public.activity_log where row_id='{T1}'", None, 3, role=None)
    _, SH1, _ = ins("shopping_items", {"household_id": f"'{HID}'", "name": "'動態牛奶'"}, J)
    run(f"delete from public.shopping_items where id='{SH1}'", S)
    expect_value("112. 刪除共同資料會留下動態", f"select count(*) from public.activity_log where row_id='{SH1}' and action='delete'", S, 1)

# ---------- Phase 10（有執行 phase10_push.sql 才測） ----------
code, has10, _ = run("select count(*) from information_schema.tables where table_name='push_subscriptions'", None, None)
if has10 == "1":
    print("\n== Phase 10 推播通知 ==")
    ep_s = "https://push.example/s1"; ep_j = "https://push.example/j1"
    _, PS, pserr = run(f"insert into public.push_subscriptions (household_id, endpoint, p256dh, auth) values ('{HID}','{ep_s}','{'a'*40}','{'b'*16}') returning id", S)
    check("120. 可以開啟自己手機的通知", len(PS) == 36, pserr)
    run(f"insert into public.push_subscriptions (household_id, endpoint, p256dh, auth) values ('{HID}','{ep_j}','{'c'*40}','{'d'*16}')", J)
    expect_value("120b. 看不到對方的訂閱資料", "select count(*) from public.push_subscriptions", S, 1)
    expect_value("120c. 其他家的人看不到", "select count(*) from public.push_subscriptions", X, 0)
    expect_error("120d. 不能幫別人開通知（冒名）", f"insert into public.push_subscriptions (user_id, household_id, endpoint, p256dh, auth) values ('{J}','{HID}','https://push.example/x','{'a'*40}','{'b'*16}')", S, "permission denied")
    expect_error("120e. 不能把通知訂到別人家", f"insert into public.push_subscriptions (household_id, endpoint, p256dh, auth) values ('{HID}','https://push.example/y','{'a'*40}','{'b'*16}')", X, "row-level security")
    run(f"delete from public.push_subscriptions where endpoint='{ep_j}'", S)
    expect_value("120f. 不能刪掉對方的通知", f"select count(*) from public.push_subscriptions where endpoint='{ep_j}'", None, 1, role=None)
    expect_error("120g. 不能直接呼叫送通知的內部函式", "select public.push_send(array[auth.uid()], '{}'::jsonb)", S, "permission denied")
    run("delete from net.calls", None, None)
    ins("household_tasks", {"household_id": f"'{HID}'", "visibility": "'shared'", "title": "'推播測試'"}, S)
    expect_value("121. 共同動態會通知對方的手機", f"select count(*) from net.calls where body->'subscriptions' @> '[{{\"endpoint\": \"{ep_j}\"}}]'", None, 1, role=None)
    expect_value("121b. 不會通知做這件事的人自己", f"select count(*) from net.calls where body->'subscriptions' @> '[{{\"endpoint\": \"{ep_s}\"}}]'", None, 0, role=None)
    expect_value("121c. 呼叫時附上密語", "select count(*) from net.calls where headers ? 'x-push-secret'", None, 1, role=None)
    run("delete from net.calls", None, None)
    ins("household_tasks", {"household_id": f"'{HID}'", "visibility": "'personal'", "title": "'私人推播'"}, S)
    expect_value("121d. 個人資料不會發通知", "select count(*) from net.calls", None, 0, role=None)
    expect_value("122. 測試通知只送給自己", "select public.push_test()", S, "t")
    expect_value("122b. 測試通知的對象是自己的手機", f"select count(*) from net.calls where body->'subscriptions' @> '[{{\"endpoint\": \"{ep_s}\"}}]' and jsonb_array_length(body->'subscriptions') = 1", None, 1, role=None)

# ---------- Phase 11（有執行 phase11_notice.sql 才測） ----------
code, has11, _ = run("select count(*) from pg_proc where proname='post_notice'", None, None)
if has11 == "1":
    print("\n== Phase 11 系統公告 ==")
    code, N1, err = run("select public.post_notice('測試公告', '補充')", S)
    check("130. 家庭建立者可以發系統公告", len(N1) == 36, err)
    expect_value("130b. 公告不記作者", f"select actor_id is null from public.activity_log where id='{N1}'", None, "t", role=None)
    expect_value("130c. 另一半看得到公告", f"select count(*) from public.activity_log where id='{N1}'", J, 1)
    expect_error("130d. 一般成員不能發公告", "select public.post_notice('x')", J, "只有家庭建立者")
    expect_error("130f. 空白公告會被擋", "select public.post_notice('   ')", S, "1～120")
    run(f"select public.delete_notice('{N1}')", J)
    expect_value("131. 一般成員刪不掉公告", f"select count(*) from public.activity_log where id='{N1}'", None, 1, role=None)
    run(f"select public.delete_notice('{N1}')", X)
    expect_value("131b. 其他家的人刪不掉公告", f"select count(*) from public.activity_log where id='{N1}'", None, 1, role=None)
    run(f"select public.delete_notice('{N1}')", S)
    expect_value("131c. 建立者可以刪公告", f"select count(*) from public.activity_log where id='{N1}'", None, 0, role=None)
    for _ in range(10): run("select public.post_notice('連發')", S)
    expect_error("132. 一天最多 10 則", "select public.post_notice('第 11 則')", S, "10 則")

# ---------- Phase 11（有執行 phase11_home.sql 才測） ----------
code, has11, _ = run("select count(*) from information_schema.tables where table_name='household_home'", None, None)
if has11 == "1":
    print("\n== Phase 11 首頁合照與經文 ==")
    code, _, err = run(f"insert into public.household_home (household_id, verse_text, verse_ref) values ('{HID}','愛是永恆的','林前13:8')", S)
    check("130. 可以設定自己家的首頁經文", code == 0, err)
    expect_value("130b. 另一半看得到", f"select verse_ref from public.household_home where household_id='{HID}'", J, "林前13:8")
    run(f"update public.household_home set verse_text='彼此相愛' where household_id='{HID}'", J)
    expect_value("130c. 另一半也可以改", f"select verse_text from public.household_home where household_id='{HID}'", S, "彼此相愛")
    expect_value("130d. 會記下是誰改的", f"select updated_by from public.household_home where household_id='{HID}'", None, J, role=None)
    expect_value("130e. 其他家的人看不到", "select count(*) from public.household_home", X, 0)
    run(f"update public.household_home set verse_text='hack' where household_id='{HID}'", X)
    expect_value("130f. 其他家的人改不了", f"select verse_text from public.household_home where household_id='{HID}'", None, "彼此相愛", role=None)
    expect_error("130g. 不能設定別人家的首頁", f"insert into public.household_home (household_id) values ('{HID}')", X, "row-level security")
    expect_error("130h. 照片只接受 JPEG 資料", f"update public.household_home set photo='https://evil.example/x.jpg' where household_id='{HID}'", S, "check constraint")
    expect_error("130i. 照片太大會被擋", f"update public.household_home set photo='data:image/jpeg;base64,' || repeat('A', 460000) where household_id='{HID}'", S, "check constraint")
    expect_error("130j. 不能搬到別的家", f"update public.household_home set household_id='{HIDX}' where household_id='{HID}'", S, "permission denied")

# ---------- Phase 12（有執行 phase12_health.sql 才測） ----------
code, has12, _ = run("select count(*) from information_schema.tables where table_name='health_visits'", None, None)
if has12 == "1":
    print("\n== Phase 12 健康紀錄 ==")
    _, HP, hperr = run(f"insert into public.health_profiles (household_id, blood_type, allergies) values ('{HID}','O','盤尼西林') returning id", S)
    check("140. 可以建立自己的健康資料卡", len(HP) == 36, hperr)
    expect_value("140b. 預設共同，另一半看得到", f"select allergies from public.health_profiles where id='{HP}'", J, "盤尼西林")
    expect_value("140c. 其他家的人看不到", "select count(*) from public.health_profiles", X, 0)
    expect_error("140d. 每人只有一張資料卡", f"insert into public.health_profiles (household_id) values ('{HID}')", S, "duplicate key")
    run(f"update public.health_profiles set allergies='改掉' where id='{HP}'", J)
    expect_value("141. 另一半不能改我的健康資料", f"select allergies from public.health_profiles where id='{HP}'", S, "盤尼西林")
    run(f"delete from public.health_profiles where id='{HP}'", J)
    expect_value("141b. 另一半不能刪我的健康資料", f"select count(*) from public.health_profiles where id='{HP}'", S, 1)
    _, V1, _ = run(f"insert into public.health_visits (household_id, visibility, visit_date, reason, next_visit) values ('{HID}','personal','2026-12-20','皮膚過敏','2027-01-03') returning id", S)
    expect_value("142. 只有我的看診紀錄另一半看不到", f"select count(*) from public.health_visits where id='{V1}'", J, 0)
    expect_error("142b. 不能替別人新增健康紀錄", f"insert into public.medications (household_id, owner_id, name) values ('{HID}','{J}','x')", S, "permission denied")
    expect_error("142c. 不能把健康紀錄建到別人家", f"insert into public.medications (household_id, name) values ('{HID}','x')", X, "row-level security")
    _, M1, _ = run(f"insert into public.medications (household_id, name, dosage) values ('{HID}','抗組織胺','1 顆') returning id", S)
    expect_value("143. 共同用藥另一半看得到", f"select count(*) from public.medications where id='{M1}'", J, 1)
    expect_value("143b. 動態不寫健康內容", f"select coalesce(title,'') || coalesce(detail,'') from public.activity_log where row_id='{M1}'", None, "", role=None)
    expect_value("143c. 只有我的健康紀錄不留動態", f"select count(*) from public.activity_log where row_id='{V1}'", None, 0, role=None)
    _, C1, _ = run(f"insert into public.health_checkups (household_id, kind, title, last_date, interval_months, next_due) values ('{HID}','dental','洗牙','2026-07-01',6,'2027-01-01') returning id", J)
    expect_value("144. 定期檢查另一半看得到（共同）", f"select title from public.health_checkups where id='{C1}'", S, "洗牙")
    expect_error("144b. 間隔月數有範圍", f"update public.health_checkups set interval_months=999 where id='{C1}'", J, "check constraint")

# ---------- Phase 12b ----------
code, has12b, _ = run("select count(*) from information_schema.columns where table_name='health_visits' and column_name='checkup_id'", None, None)
if has12b == "1":
    print("\n== Phase 12b 定期檢查紀錄 ==")
    _, CK, _ = run(f"insert into public.health_checkups (household_id, kind, title, interval_months) values ('{HID}','dental','洗牙',6) returning id", S)
    _, VR, vrerr = run(f"insert into public.health_visits (household_id, visit_date, reason, checkup_id) values ('{HID}','2026-12-20','洗牙','{CK}') returning id", S)
    check("150. 可以替自己的定期檢查留紀錄", len(VR) == 36, vrerr)
    expect_error("150b. 不能連到別人的定期檢查", f"insert into public.health_visits (household_id, visit_date, reason, checkup_id) values ('{HID}','2026-12-20','x','{CK}')", J, "找不到這項定期檢查")
    run(f"delete from public.health_checkups where id='{CK}'", S)
    expect_value("150c. 刪除定期檢查時紀錄保留", f"select count(*) from public.health_visits where id='{VR}' and checkup_id is null", S, 1)

# ---------- Phase 13 ----------
code, has13, _ = run("select count(*) from information_schema.columns where table_name='recipes' and column_name='tools'", None, None)
if has13 == "1":
    print("\n== Phase 13 食譜器具 ==")
    _, RT, rterr = run(f"insert into public.recipes (household_id, title, visibility, tools) values ('{HID}','器具測試','personal',array['平底鍋','氣炸鍋']) returning id", S)
    check("160. 可以幫食譜填使用器具", len(RT) == 36, rterr)
    expect_value("160b. 別人看不到個人食譜的器具", f"select count(*) from public.recipes where id='{RT}'", J, 0)
    run(f"update public.recipes set tools=array['駭客'] where id='{RT}'", J)
    expect_value("160c. 別人不能改個人食譜的器具", f"select array_to_string(tools, ',') from public.recipes where id='{RT}'", S, "平底鍋,氣炸鍋")
    expect_error("160d. 器具數量有上限", f"update public.recipes set tools=array_fill('鍋'::text, array[13]) where id='{RT}'", S, "check constraint")
    run(f"delete from public.recipes where id='{RT}'", S)

# ---------- Phase 14 ----------
code, has14, _ = run("select count(*) from information_schema.columns where table_name='recipes' and column_name='extra_categories'", None, None)
if has14 == "1":
    print("\n== Phase 14 食譜分類複選 ==")
    _, C1, _ = run(f"insert into public.category_settings (household_id, kind, label) values ('{HID}','recipe','下酒菜') returning id", S)
    _, CX, _ = run(f"insert into public.category_settings (household_id, kind, label) values ('{HID}','note','別種分類') returning id", S)
    _, RC, rcerr = run(f"insert into public.recipes (household_id, title, visibility, category, extra_categories) values ('{HID}','分類測試','shared','lunch',array['meal_prep','dinner','c:{C1}','meal_prep']) returning id", S)
    check("170. 可以複選分類", len(RC) == 36, rcerr)
    expect_value("170b. 午餐變正餐、重複的自動去掉", f"select category || ':' || array_to_string(extra_categories, ',') from public.recipes where id='{RC}'", S, f"dinner:meal_prep,c:{C1}")
    expect_error("170c. 不能用別種資料的自訂分類", f"update public.recipes set extra_categories=array['c:{CX}'] where id='{RC}'", S, "找不到這個分類")
    expect_error("170d. 不能亂填分類", f"update public.recipes set extra_categories=array['hacker'] where id='{RC}'", J, "找不到這個分類")
    run(f"update public.recipes set category='c:{C1}', extra_categories=array['side'] where id='{RC}'", S)
    run(f"delete from public.category_settings where id='{C1}'", J)
    expect_value("170e. 刪除自訂分類時由下一個分類遞補", f"select category || ':' || cardinality(extra_categories) from public.recipes where id='{RC}'", S, "side:0")
    run(f"delete from public.recipes where id='{RC}'", S); run(f"delete from public.category_settings where id='{CX}'", S)

# ---------- Phase 15 ----------
code, has15, _ = run("select count(*) from information_schema.columns where table_name='recipes' and column_name='wait_note'", None, None)
if has15 == "1":
    print("\n== Phase 15 食譜等待時間 ==")
    _, RW, rwerr = run(f"insert into public.recipes (household_id, title, visibility, wait_note) values ('{HID}','等待測試','personal','冰一晚') returning id", S)
    check("180. 可以填另外要等的時間", len(RW) == 36, rwerr)
    run(f"update public.recipes set wait_note='駭客' where id='{RW}'", J)
    expect_value("180b. 別人不能改個人食譜的等待時間", f"select wait_note from public.recipes where id='{RW}'", S, "冰一晚")
    expect_error("180c. 等待時間有字數上限", f"update public.recipes set wait_note=repeat('等', 31) where id='{RW}'", S, "check constraint")
    run(f"delete from public.recipes where id='{RW}'", S)

# ---------- Phase 16 ----------
code, has16, _ = run("select count(*) from information_schema.tables where table_schema='public' and table_name='nutrition_targets'", None, None)
if has16 == "1":
    print("\n== Phase 16 營養 ==")
    _, RG, rgerr = run(f"insert into public.recipes (household_id, title, visibility, food_groups) values ('{HID}','營養測試','personal',array['protein','veg']) returning id", S)
    check("190. 可以自己改食譜的營養分類", len(RG) == 36, rgerr)
    run(f"update public.recipes set food_groups=array['starch'] where id='{RG}'", J)
    expect_value("190b. 別人不能改個人食譜的營養分類", f"select array_to_string(food_groups, ',') from public.recipes where id='{RG}'", S, "protein,veg")
    expect_error("190c. 不能亂填分類", f"update public.recipes set food_groups=array['hacker'] where id='{RG}'", S, "check constraint")
    run(f"delete from public.recipes where id='{RG}'", S)
    NT = "public.nutrition_targets (household_id, user_id, sex, age_group, activity)"
    code, _, nterr = run(f"insert into {NT} values ('{HID}','{S}','female','19-30','light')", S)
    check("191. 可以設定自己的營養標準", code == 0, nterr)
    code, _, nterr = run(f"insert into {NT} values ('{HID}','{J}','male','19-30','light')", S)
    check("191b. 可以替同一家的人設定", code == 0, nterr)
    run(f"update public.nutrition_targets set protein_g=80 where user_id='{S}'", J)
    expect_value("191c. 兩個人都可以改", f"select protein_g from public.nutrition_targets where user_id='{S}'", S, 80)
    expect_error("191d. 不能替別人家的人設定", f"insert into {NT} values ('{HID}','{X}','male','19-30','low')", S, "row-level security")
    expect_value("191e. 別人家看不到", "select count(*) from public.nutrition_targets", X, 0)
    run(f"update public.nutrition_targets set kcal=3000 where user_id='{S}'", X)
    expect_value("191f. 別人家改不到", f"select coalesce(kcal::text,'null') from public.nutrition_targets where user_id='{S}'", S, "null")
    expect_error("191g. 熱量不能低於 1200", f"update public.nutrition_targets set kcal=800 where user_id='{S}'", S, "check constraint")
    expect_error("191h. 不能改成別人的資料列", f"update public.nutrition_targets set user_id='{J}' where user_id='{S}'", S, "permission denied")
    code, _, err = run("select count(*) from public.nutrition_targets", None, "anon")
    check("191i. 沒登入讀不到", code != 0 and "permission denied" in err, err)

# ---------- Phase 17 ----------
code, has17, _ = run("select count(*) from information_schema.tables where table_schema='public' and table_name='household_info'", None, None)
if has17 == "1":
    print("\n== Phase 17 家庭重要資訊 ==")
    HI = "public.household_info (household_id, kind, title, start_date, end_date)"
    _, HA, hierr = run(f"insert into {HI} values ('{HID}','appliance','客廳冷氣','2026-07-01','2029-06-30') returning id", S)
    check("200. 可以新增家電保固", len(HA) == 36, hierr)
    expect_value("200b. 建立的人自動帶入", f"select owner_id from public.household_info where id='{HA}'", S, S)
    expect_value("200c. 另一半看得到", f"select title from public.household_info where id='{HA}'", J, "客廳冷氣")
    run(f"update public.household_info set phone='0800-000-000' where id='{HA}'", J)
    expect_value("200d. 另一半可以改", f"select phone || ':' || (updated_by='{J}') from public.household_info where id='{HA}'", S, "0800-000-000:true")
    expect_value("200e. 別人家看不到", "select count(*) from public.household_info", X, 0)
    run(f"update public.household_info set title='駭客' where id='{HA}'", X)
    run(f"delete from public.household_info where id='{HA}'", X)
    expect_value("200f. 別人家改不到、刪不掉", f"select title from public.household_info where id='{HA}'", S, "客廳冷氣")
    expect_error("200g. 不能新增到別人家", f"insert into {HI} values ('{HID}','contact','假的',null,null)", X, "row-level security")
    expect_error("200h. 不能假冒別人新增", f"insert into public.household_info (household_id, owner_id, kind, title) values ('{HID}','{J}','contact','房東')", S, "permission denied")
    expect_error("200i. 不能改擁有者", f"update public.household_info set owner_id='{J}' where id='{HA}'", S, "permission denied")
    expect_error("200j. 不能改種類", f"update public.household_info set kind='contact' where id='{HA}'", S, "permission denied")
    expect_error("200k. 保固到期日不能早於購買日", f"update public.household_info set end_date='2026-01-01' where id='{HA}'", S, "check constraint")
    expect_error("200l. 重要日期一定要有日期", f"insert into {HI} values ('{HID}','date','租約到期',null,null)", S, "check constraint")
    code, _, err = run("select count(*) from public.household_info", None, "anon")
    check("200m. 沒登入讀不到", code != 0 and "permission denied" in err, err)
    run(f"delete from public.household_info where id='{HA}'", J)
    expect_value("200n. 另一半可以刪除", f"select count(*) from public.household_info where id='{HA}'", S, 0)

# ---------- Phase 18 ----------
code, has18, _ = run("select count(*) from information_schema.columns where table_name='recipes' and column_name='is_salty'", None, None)
if has18 == "1":
    print("\n== Phase 18 料理風格 ==")
    _, RS, rserr = run(f"insert into public.recipes (household_id, title, visibility, cuisine, is_salty) values ('{HID}','風格測試','personal','jp',true) returning id", S)
    check("210. 可以自己改風格和鹹淡", len(RS) == 36, rserr)
    run(f"update public.recipes set cuisine='zh', is_salty=false where id='{RS}'", J)
    expect_value("210b. 別人不能改個人食譜的風格", f"select cuisine || ':' || is_salty from public.recipes where id='{RS}'", S, "jp:true")
    expect_error("210c. 不能亂填風格", f"update public.recipes set cuisine='hacker' where id='{RS}'", S, "check constraint")
    run(f"delete from public.recipes where id='{RS}'", S)

# ---------- Phase 23 ----------
code, has23, _ = run("select count(*) from information_schema.columns where table_name='recipes' and column_name='pair_with'", None, None)
if has23 == "1":
    print("\n== Phase 23 配飯配麵 ==")
    _, RP, rperr = run(f"insert into public.recipes (household_id, title, visibility, pair_with) values ('{HID}','配麵測試','personal','noodle') returning id", S)
    check("260. 可以自己選配飯配麵", len(RP) == 36, rperr)
    run(f"update public.recipes set pair_with='rice' where id='{RP}'", J)
    expect_value("260b. 別人不能改個人食譜的配飯配麵", f"select pair_with from public.recipes where id='{RP}'", S, "noodle")
    expect_error("260c. 不能亂填", f"update public.recipes set pair_with='hacker' where id='{RP}'", S, "check constraint")
    code, _, err = run(f"update public.recipes set pair_with='rice' where id='{RP}'", None, "anon")
    check("260d. 沒登入不能改", code != 0 and "permission denied" in err, err)
    run(f"delete from public.recipes where id='{RP}'", S)

# ---------- Phase 19 ----------
code, has19, _ = run("select count(*) from information_schema.tables where table_schema='public' and table_name='household_pet'", None, None)
if has19 == "1":
    print("\n== Phase 19 貓咪 Kiwi ==")
    PET = f"from public.household_pet where household_id='{HID}'"
    expect_value("220. 現有的家自動有一隻", f"select count(*) {PET}", S, 1)
    run(f"update public.household_pet set earned=0, eaten=0 where household_id='{HID}'", None, None)
    _, PT, _ = run(f"insert into public.household_tasks (household_id, title, visibility) values ('{HID}','洗碗','shared') returning id", S)
    code, _, pterr = run(f"update public.household_tasks set is_done=true where id='{PT}'", S)
    check("220b. 完成待辦得到 1 個", code == 0 and run(f"select earned::text || ':' || (last_earned_by='{S}') {PET}", S)[1] == "1:true", pterr)
    run(f"update public.household_tasks set is_done=false where id='{PT}'", S); run(f"update public.household_tasks set is_done=true where id='{PT}'", S)
    expect_value("220c. 取消再勾不會重複得到", f"select earned {PET}", S, 1)
    _, PS, _ = run(f"insert into public.shopping_items (household_id, name) values ('{HID}','貓糧') returning id", J)
    run(f"update public.shopping_items set is_bought=true where id='{PS}'", J)
    expect_value("220d. 買好採買得到 1 個", f"select earned {PET}", S, 2)
    _, PR, _ = run(f"insert into public.recipes (household_id, title, visibility) values ('{HID}','貓飯','shared') returning id", S)
    run(f"insert into public.cooking_logs (recipe_id, cooked_on) values ('{PR}', current_date)", J)
    expect_value("220e. 照食譜煮菜得到 1 個", f"select earned {PET}", S, 3)
    run(f"insert into public.gratitude_entries (household_id, kind, body, entry_date, visibility) values ('{HID}','partner','謝謝','2026-12-29','personal')", S)
    run(f"insert into public.memories (household_id, title, memory_date) values ('{HID}','散步','2026-12-29')", S)
    expect_value("220f. 寫感謝、記回憶各 1 個", f"select earned {PET}", S, 5)
    expect_error("221. 不能自己加點心", f"update public.household_pet set earned=99 where household_id='{HID}'", S, "permission denied")
    expect_error("221b. 不能自己新增一隻", f"insert into public.household_pet (household_id) values ('{HID}')", S, "permission denied")
    expect_error("221c. 讀不到發點心的紀錄（個人的事不外洩）", "select * from public.pet_rewards", J, "permission denied")
    expect_error("221d. 不能直接呼叫發點心", "select public.award_pet_snack()", S, "permission denied")
    expect_value("222. 餵一個", f"select eaten from public.feed_pet('{HID}')", J, 1)
    expect_error("222b. 別人家不能餵", f"select * from public.feed_pet('{HID}')", X, "not a household member")
    code, _, err = run(f"select * from public.feed_pet('{HID}')", None, "anon")
    check("222c. 沒登入不能餵", code != 0 and "permission denied" in err, err)
    for _ in range(5): run(f"select * from public.feed_pet('{HID}')", S)
    expect_value("222d. 沒點心就餵不了，不會變負的", f"select eaten || '/' || earned {PET}", S, "5/5")
    expect_value("222e. 沒點心時回傳空的", f"select count(*) from public.feed_pet('{HID}')", S, 0)
    run(f"update public.household_pet set name='奇異果' where household_id='{HID}'", J)
    expect_value("223. 兩個人都可以改名字", f"select name {PET}", S, "奇異果")
    expect_error("223b. 名字有字數上限", f"update public.household_pet set name=repeat('貓',13) where household_id='{HID}'", S, "check constraint")
    expect_value("223c. 別人家看不到", f"select count(*) {PET}", X, 0)
    run(f"update public.household_pet set name='駭客' where household_id='{HID}'", X)
    expect_value("223d. 別人家改不到", f"select name {PET}", S, "奇異果")
    run("alter table public.household_pet rename to household_pet_x", None, None)
    code, _, err = run(f"update public.household_tasks set is_done=false where id='{PT}'; update public.household_tasks set is_done=true where id='{PT}'", S)
    check("224. 貓咪壞掉時，待辦照樣可以勾", code == 0, err)
    run("alter table public.household_pet_x rename to household_pet", None, None)
    run(f"delete from public.household_tasks where id='{PT}'", S); run(f"delete from public.shopping_items where id='{PS}'", J); run(f"delete from public.recipes where id='{PR}'", S)

# ---------- Phase 20 ----------
code, has20, _ = run("select count(*) from information_schema.columns where table_name='meal_plan_items' and column_name='custom_cost'", None, None)
if has20 == "1":
    print("\n== Phase 20 外食金額 ==")
    _, MC, mcerr = run(f"insert into public.meal_plan_items (household_id, plan_date, meal, custom_title, custom_cost) values ('{HID}','2026-12-30','dinner','外食',500) returning id", S)
    check("230. 可以填外食金額", len(MC) == 36, mcerr)
    run(f"update public.meal_plan_items set custom_cost=650 where id='{MC}'", J)
    expect_value("230b. 另一半可以改", f"select custom_cost from public.meal_plan_items where id='{MC}'", S, 650)
    run(f"update public.meal_plan_items set custom_cost=1 where id='{MC}'", X)
    expect_value("230c. 別人家改不到", f"select custom_cost from public.meal_plan_items where id='{MC}'", S, 650)
    expect_error("230d. 金額不能是負的", f"update public.meal_plan_items set custom_cost=-1 where id='{MC}'", S, "check constraint")
    run(f"delete from public.meal_plan_items where id='{MC}'", S)

# ---------- Phase 21 ----------
code, has21, _ = run("select count(*) from information_schema.columns where table_name='recipe_steps' and column_name='kind'", None, None)
if has21 == "1":
    print("\n== Phase 21 步驟：備料／開始煮 ==")
    _, R21, _ = run(f"insert into public.recipes (household_id, title, category, visibility) values ('{HID}','備料測試','dinner','shared') returning id", S)
    _, ST, sterr = run(f"insert into public.recipe_steps (recipe_id, position, body, kind) values ('{R21}',0,'切菜','prep') returning id", S)
    check("240. 可以標備料", len(ST) == 36, sterr)
    run(f"update public.recipe_steps set kind='cook' where id='{ST}'", J)
    expect_value("240b. 另一半可以改", f"select kind from public.recipe_steps where id='{ST}'", S, "cook")
    run(f"update public.recipe_steps set kind='prep' where id='{ST}'", X)
    expect_value("240c. 別人家改不到", f"select kind from public.recipe_steps where id='{ST}'", S, "cook")
    expect_error("240d. 只能是備料或開始煮", f"update public.recipe_steps set kind='x' where id='{ST}'", S, "check constraint")
    run(f"delete from public.recipes where id='{R21}'", S)

# ---------- Phase 22 ----------
code, has22, _ = run("select count(*) from information_schema.columns where table_name='meal_plan_items' and column_name='custom_portions'", None, None)
if has22 == "1":
    print("\n== Phase 22 外食份量 ==")
    _, MP, mperr = run(f"insert into public.meal_plan_items (household_id, plan_date, meal, custom_title, custom_portions) values ('{HID}','2026-12-30','lunch','雞腿便當','{{\"protein\":3}}') returning id", S)
    check("250. 可以填外食份量", len(MP) == 36, mperr)
    run(f"update public.meal_plan_items set custom_portions='{{\"protein\":2}}' where id='{MP}'", J)
    expect_value("250b. 另一半可以改", f"select custom_portions->>'protein' from public.meal_plan_items where id='{MP}'", S, 2)
    run(f"update public.meal_plan_items set custom_portions='{{\"protein\":9}}' where id='{MP}'", X)
    expect_value("250c. 別人家改不到", f"select custom_portions->>'protein' from public.meal_plan_items where id='{MP}'", S, 2)
    expect_value("250d. 別人家看不到", f"select count(*) from public.meal_plan_items where id='{MP}'", X, 0)
    expect_error("250e. 格式不對會擋下", f"update public.meal_plan_items set custom_portions='[1]' where id='{MP}'", S, "check constraint")
    expect_error("250f. 塞太多東西會擋下", f"update public.meal_plan_items set custom_portions=jsonb_build_object('x', (select string_agg(md5(i::text),'') from generate_series(1,40) i)) where id='{MP}'", S, "check constraint")
    run(f"delete from public.meal_plan_items where id='{MP}'", S)

passed = sum(1 for _, ok in results if ok)
print(f"\n{passed}/{len(results)} PASS")
sys.exit(0 if passed == len(results) else 1)
