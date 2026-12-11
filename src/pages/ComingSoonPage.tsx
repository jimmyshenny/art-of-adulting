import { Ornament } from '../components/Brand'
import type { View } from '../components/Layout'

const CONTENT: Record<Exclude<View, 'home' | 'settings'>, { title: string; zh: string; phase: number; intro: string; items: string[] }> = {
  finances: {
    title: 'Finances',
    zh: '家庭財務',
    phase: 2,
    intro: '了解家裡的錢花到哪裡，一起規劃，但不讓記帳變成壓力。',
    items: ['個人支出與共同支出分開記錄', '每月預算（可隨時修改，初始參考每月生活費 NT$20,000）', '各類別預算與使用比例', '每月自動整理的支出摘要'],
  },
  life: {
    title: 'Home & Life',
    zh: '共同生活',
    phase: 2,
    intro: '把家裡的大小事整理好，誰負責什麼一目了然。',
    items: ['家庭任務與每週／每月重複事項', '共同採買清單（兩個人即時同步）', '個人筆記與共同筆記', '家庭重要資訊、保固與重要日期'],
  },
  cooking: {
    title: 'Cooking',
    zh: '料理',
    phase: 3,
    intro: '慢慢累積屬於我們家的食譜。',
    items: ['食譜庫：食材、份量、步驟與小技巧', '每週菜單規劃', '從菜單自動整理食材並加入採買清單', '做過的料理與兩個人的評價'],
  },
  insurance: {
    title: 'Insurance',
    zh: '保險',
    phase: 3,
    intro: '整理保單與繳費期限，避免忘記重要的事。',
    items: ['Jimmy／Shenny／家庭保單分開檢視', '繳費週期與到期提醒', '保單文件私人儲存（不會有公開網址）', '待確認事項與要問業務員的問題'],
  },
  grow: {
    title: 'Grow Together',
    zh: '共同成長',
    phase: 4,
    intro: '一起研讀聖經中的美好特質，在生活中互相鼓勵、實踐。',
    items: ['特質庫：經文、例子與討論問題', '一起研讀與個人／共同心得', '每週實踐主題與反思筆記', '研讀資料來源連結'],
  },
}

export function ComingSoonPage({ view }: { view: Exclude<View, 'home' | 'settings'> }) {
  const c = CONTENT[view]
  return (
    <div className="max-w-2xl">
      <p className="eyebrow">Chapter · Phase {c.phase}</p>
      <h1 className="mt-3 font-serif text-[44px] font-semibold leading-tight sm:text-[56px]">{c.zh}</h1>
      <p className="mt-1 font-serif text-xl italic text-olive">{c.title}</p>
      <p className="mt-8 text-[17px] leading-relaxed text-ink/75">{c.intro}</p>
      <Ornament className="my-8" />
      <p className="mb-3 font-medium text-ink/80">這一章會有</p>
      <ol className="border-t hairline">
        {c.items.map((item, i) => (
          <li key={item} className="flex gap-4 border-b hairline py-3.5">
            <span className="w-6 font-serif text-lg text-wood">{String(i + 1).padStart(2, '0')}</span>
            <span className="text-[15px] text-ink/80">{item}</span>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-sm text-ink/50">這一章會在 Phase {c.phase} 開放，完成後就能直接在這裡使用。</p>
    </div>
  )
}
