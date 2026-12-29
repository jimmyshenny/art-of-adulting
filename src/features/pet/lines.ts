// Kiwi 會說的話。想改句子、加句子，改這個檔案就好；同一類不會連續說同一句
export type LineKind =
  | 'purr' | 'jump' | 'roll' | 'puff' | 'blink' | 'chin' | 'belly' | 'knead' | 'wake'
  | 'eat' | 'more' | 'full' | 'after' | 'noSnack'
  | 'ball' | 'wand' | 'catch' | 'box' | 'boxOut' | 'zzz' | 'bird' | 'scratch' | 'stretch'

const LINES: Record<LineKind, string[]> = {
  purr: ['呼嚕呼嚕……', '就是這裡，好舒服', '嗯……再摸一下', '頭可以多摸一點'],
  jump: ['喵！', '嗨！', '叫我嗎？'],
  roll: ['翻個肚子給你看', '再玩一下嘛', '今天的肚子也很圓'],
  puff: ['嚇一跳，炸毛了！', '喵！誰啦！', '別怕別怕……是我自己在怕'],
  blink: ['（慢慢眨眼）喜歡你', '（慢慢眨眼）', '你也眨一下，我看得懂'],
  chin: ['下巴不要啦', '換頭頂好不好？', '那裡不行喔'],
  belly: ['肚子只能看，不能摸喔', '再摸就要踢你了', '哼……好吧，一下下'],
  knead: ['踩踩踩……', '左腳，右腳，左腳……', '這裡軟軟的，踩一下'],
  wake: ['唔……你來了呀', '嗯？還沒天亮吧', '我沒有睡，我只是閉眼睛'],
  eat: ['喀滋喀滋，好吃！', '好香好脆', '喀滋……這個是我的', '小魚的味道！'],
  more: ['還要！', '嘴巴停不下來', '剛剛那個不算', '再一個就好，真的'],
  full: ['肚子圓圓的了……', '嗝。', '好飽，先讓我躺一下', '剩下的明天再吃吧'],
  after: ['舔舔嘴巴', '謝謝招待', '吃飽了，來玩嗎？', '鬍子上還有一點'],
  noSnack: ['碗空空的……', '沒有了，我等你', '做完一件事就會有喔'],
  ball: ['毛線球！', '別跑！', '看我的'],
  wand: ['那是什麼！', '不要動喔……', '我快抓到了'],
  catch: ['抓到了！', '是我贏了', '嘿！'],
  box: ['紙箱！我的！', '你看不到我', '這個大小剛剛好'],
  zzz: ['呼……呼……', 'Zzz……', '（夢到小魚餅乾）', '（耳朵動了一下）'],
  bird: ['窗外有小鳥！', '喀喀喀……小鳥……', '今天天氣不錯'],
  scratch: ['抓抓抓……', '磨一下爪子', '這根是我的'],
  stretch: ['伸～～懶～～腰', '睡得好飽'],
  boxOut: ['嗨，我在這裡', '箱子先不要丟喔', '猜我從哪邊出來'],
}

/** 英文名字前後空一格：「再 9 天就是 Jimmy 生日」 */
export const spaced = (s: string) => s.replace(/([\u4e00-\u9fff]) (?=[\u4e00-\u9fff])/g, '$1').replace(/([\u4e00-\u9fff])([A-Za-z0-9])/g, '$1 $2').replace(/([A-Za-z0-9])([\u4e00-\u9fff])/g, '$1 $2')

const last = new Map<string, string>()
function pick(key: string, list: string[]): string {
  const rest = list.length > 1 ? list.filter((x) => x !== last.get(key)) : list
  const line = rest[Math.floor(Math.random() * rest.length)]
  last.set(key, line)
  return line
}
export const say = (kind: LineKind) => pick(kind, LINES[kind])

/** 沒在玩的時候隨口說的話：看時間、點心、你們家今天的事 */
export function chat({ snacks, hour, hints }: { snacks: number; hour: number; hints: string[] }): string {
  const time =
    hour < 5 ? ['這麼晚還沒睡呀', '我幫你顧家，去睡吧'] : hour < 11 ? ['早安！', '先喝杯水喔', '早上的太陽最好'] : hour < 17 ? ['曬太陽中……', '下午最適合睡午覺', '窗外有小鳥！'] : hour < 22 ? ['今天辛苦了', '你回來啦', '晚上想跟你們待在一起'] : ['早點睡喔', '眼睛快要閉起來了']
  const food = snacks > 0 ? ['聞到小魚餅乾了', '那個……是要給我的嗎？', `我數過了，有 ${snacks} 個`, '盤子旁邊那個，我看到了'] : ['做完一件事，就有小魚餅乾喔', '今天慢慢來就好']
  const free = ['我在這裡陪你們', '有紙箱就很開心', '慢慢眨眼，是喜歡你的意思', '頭可以摸，下巴不要', '逗貓棒在哪裡？', '你們今天也很棒']
  // 家裡的事最有趣，多說一點；點心只佔一小部分，不會一直討吃的
  const pools = [hints, hints, time, free, free, food].filter((x) => x.length)
  return spaced(pick('chat', pools[Math.floor(Math.random() * pools.length)]))
}
