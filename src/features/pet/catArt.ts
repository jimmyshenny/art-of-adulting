// Kiwi 的畫法：平常是圓圓一團的「麻糬貓」，炸毛時蓬起來變成長毛貓。和「我的手語詞典」同一隻，全部用程式畫、不用圖檔。
// f 是圓潤程度（0～1）。class="fur" 是蓬起來的毛，平常收著；外層有 .puff 才會彈出來。身體的顏色跟著文字顏色（currentColor）。
const K = 'currentColor', E = '#FFE9B8', B = '#FFC9CC', H = '#64504A', R = '#EF7F5F';
const p = (d: string, c: string, w: number, fill = 'none') => `<path d="${d}" fill="${fill}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fillK = (d: string, w = 4) => p(d, K, w, K), both = (s: string) => s + `<g transform="scale(-1 1)">${s}</g>`, limb = (d: string, w = 14) => p(d, K, w);
const at = (x: number, y: number, s: string, r = 0, k = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})">${s}</g>`;
const fur = (s: string) => `<g class="fur">${s}</g>`, hair = (d: string) => fur(fillK(d, 6)), n1 = (v: number) => +v.toFixed(1);
const pad = (x: number, y: number, r = 4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${B}"/>`;
const wrap = (n: string, s: string, w: number, x = 100) => `<svg class="p-${n}" viewBox="0 0 200 160" aria-hidden="true"><ellipse cx="${x}" cy="150" rx="${n1(w)}" ry="5" fill="#5B4033" opacity=".16"/>${s}</svg>`;

/* 頭：原點在頭的中心。dx 是臉往右轉多少，look 是眼珠看的方向 */
const HEAD = 'M-41 9C-44-7-40-20-35-28C-35-35-33-41-28-41C-23-41-16-33-12-27C-5-29 5-29 12-27C16-33 23-41 28-41C33-41 35-35 35-28C40-20 44-7 41 9C38 25 20 31 0 31C-20 31-38 25-41 9Z';
const EAR = fur(fillK('M11-25C15-37 23-46 29.500-46 36-44 39-30 38-17Z', 5) + `<path d="M33-26C33-34 31.500-39.500 29.500-40 26-39 21-33 17.500-27.500 23-29 28-28.500 33-26Z" fill="${H}"/>`);
const CHEEK = 'M16-30C32-28 40-21 43-12Q49-9 53-2Q48 0 45 2Q52 6 55 13Q49 14 45 15Q48 20 48 27Q41 27 36 25Q28 31 14 32Z';
function head(dx = 0, lx = 0, ly = 0) {
  const eye = (x: number) => `<circle cx="${x}" cy="2" r="9" fill="${K}" stroke="${E}" stroke-width="3.800"/><circle cx="${x + 2.6 + lx}" cy="${-0.8 + ly}" r="2.400" fill="#fff"/>`, arc = (x: number, d: number) => `M${x - 9} ${d > 0 ? 0 : 5}q9 ${d * 9} 18 0`;
  return `<g class="head">${both(p('M41 6l12-2.500M41 12l11 1.500', K, 1.900) + hair(CHEEK))}${fillK(HEAD)}${both(EAR)}${fur(p('M-3-29Q-5-38 1-42M4-30Q5-37 10-39', K, 5))}<g transform="translate(${dx} 0)">
<g class="e-open">${eye(-15.5)}${eye(15.5)}</g><g class="e-shut">${p(arc(-15.5, 1) + arc(15.5, 1), E, 3.600)}</g><g class="e-glad">${p(arc(-15.5, -1) + arc(15.5, -1), E, 3.600)}</g>
</g></g>`;
}
/* 尾巴：平常是一條，炸毛時變成大刷子 */
const tail = (d: string, w: number, plume: string, x = 0, y = 0, r = 0) => `<g class="tail" style="transform-origin:${d.match(/^M(-?[\d.]+) (-?[\d.]+)/)!.slice(1).join('px ')}px"><g class="slim">${limb(d, w)}</g><g transform="translate(${x} ${y}) rotate(${r})">${hair(plume)}</g></g>`;
const UP = 'M52 112C42 106 40 98 42 92Q35 90 30 84Q33 82 33 79Q25 74 22 65Q26 64 27 61Q23 52 28 43Q40 42 47 53Q54 66 52 78Q56 92 68 98Z';
const SIDE = 'M128 142C146 146 151 134 148 122Q142 116 145 107Q149 107 151 103Q147 94 153 86Q158 87 160 84Q161 75 169 72Q181 80 183 97Q185 123 171 137Q157 150 132 146Z';
const foot = (x: number, y0: number, y1 = 144, w = 9) => fillK(`M${x - w} ${y0}L${x - w + 4} ${y1}Q${x} ${y1 + 5} ${x + w - 4} ${y1}L${x + w} ${y0}Z`);

const paw = (x: number, n: number) => `<g class="kn${n}"><path d="M${x - 11} 146c-3-12 2-22 11-22s14 10 11 22q-11 6-22 0z" fill="${K}" stroke="${H}" stroke-width="2.200"/>${p(`M${x - 4} 147v-5M${x + 4} 147v-5`, H, 2)}</g>`
function sit(f: number, act: 'sit' | 'play' | 'knead' = 'sit') {
  const wave = act === 'play'
  const e = n1(16 * f - 6), l = 50 - e, r = 150 + e;
  return wrap(act, `${tail(`M${134 + e} 138C${158 + e} 144 ${172 + e} 130 ${166 + e} 114`, 15, SIDE, 6 + e)}<g class="body">${hair(`M70 84Q${60 - e} 91 ${53 - e} 98Q${56 - e} 100 ${59 - e} 101Q${49 - e} 109 ${44 - e} 118Q${49 - e} 119 ${52 - e} 119Q${45 - e} 127 ${42 - e} 137Q${47 - e} 137 ${50 - e} 136Q${51 - e} 142 ${56 - e} 146H${144 + e}Q${149 + e} 142 ${150 + e} 136Q${153 + e} 137 ${158 + e} 137Q${155 + e} 127 ${148 + e} 119Q${151 + e} 119 ${156 + e} 118Q${151 + e} 109 ${141 + e} 101Q${144 + e} 100 ${147 + e} 98Q${140 + e} 91 130 84Z`)}
${fillK(`M68 76C${57 - e / 2} 92 ${l - 2} 111 ${l} 130 ${l + 1} 143 ${l + 13} 148 ${l + 29} 148H93C96 144.500 103 144.500 106 148H${r - 29}C${r - 11} 148 ${r} 143 ${r} 130 ${r + 2} 111 ${143 + e / 2} 92 132 76Z`)}${act === 'knead' ? paw(82, 1) + paw(118, 2) : ''}${wave ? `<g class="arm">${limb('M126 104 156 86', 15)}${pad(157, 85.5)}</g>` : ''}${at(100, 62, head(wave ? 4 : 0, 0, wave ? 3 : 0), wave ? 6 : -6, 1.02)}</g>`, 56 + e);
}
function walk(f: number) {
  const e = n1(12 * f - 3), leg = (x: number, n: number) => `<g class="leg l${n}" style="transform-origin:${x}px 118px">${foot(x, 116)}</g>`;
  return wrap('walk', `<g class="bob">${tail(`M${44 - e} 98C${28 - e} 90 ${24 - e} 70 ${36 - e} 60`, 14, UP, -11 - e, -5)}${leg(62, 1)}${leg(120, 2)}${hair(`M44 104Q40 88 ${46 - e / 2} ${80 - e}Q${49 - e / 2} ${81 - e} 52 ${82 - e}Q54 ${74 - e} 62 ${69 - e}Q64 ${72 - e} 67 ${76 - e}Q72 ${69 - e} 81 ${67 - e}Q82 ${71 - e} 84 ${75 - e}Q92 ${69 - e} 101 ${70 - e}L118 100 134 126Q129 133 122 ${136 + e / 2}Q119 133 115 ${131 + e / 2}Q108 137 100 ${139 + e / 2}Q98 134 94 ${132 + e / 2}Q86 138 78 ${138 + e / 2}Q77 133 74 ${131 + e / 2}Z`)}
${fillK(`M${36 - e} 104C${36 - e} ${84 - e} 56 ${76 - e} 86 ${76 - e} 114 ${74 - e} 146 76 147 102 148 120 142 ${131 + e / 2} 122 ${132 + e}H60C42 ${131 + e / 2} ${36 - e} 120 ${36 - e} 104Z`)}${leg(48, 3)}${leg(106, 4)}${at(134, 72, head(6), 3, 0.99)}</g>`, 62, 94);
}
function sleep(f: number) {
  const e = n1(12 * f - 3);
  return wrap('sleep', `<g class="body">${tail(`M${48 - e} 140C${26 - e} 143 ${22 - e} 128 ${32 - e} 118`, 13, 'M44 144C26 144 22 132 32 122Q38 120 42 121Q43 125 47 125Q55 123 61 127L84 146Z', -5 - e, 2)}${hair(`M44 126Q40 112 ${46 - e / 2} ${104 - e}Q${49 - e / 2} ${105 - e} 52 ${106 - e}Q53 ${96 - e} 61 ${90 - e}Q63 ${93 - e} 66 ${96 - e}Q71 ${87 - e} 81 ${83 - e}Q82 ${87 - e} 84 ${90 - e}Q91 ${82 - e} 101 ${81 - e}L120 120Z`)}${fillK(`M${38 - e} 124C${39 - e} ${98 - e} 66 ${86 - e} 98 ${86 - e} 134 ${86 - e} 162 100 163 125 163 142 150 148 100 148S${36 - e} 143 ${38 - e} 124Z`)}${at(120, 105, head(3), 4)}</g><g class="fur">${p('M46 137Q62 136 76 143', H, 2)}</g>`, 74);
}
function roll(f: number) {
  const e = n1(12 * f - 3), leg = (x: number, y: number, r: number, n: number) => `<g transform="translate(${x} ${y}) rotate(${r})"><g class="kick k${n}">${fillK('M-9 8-5.500-20Q0-27 5.500-20L9 8Z')}${pad(0, -18.5)}</g></g>`;
  return wrap('roll', `<g class="sway">${tail(`M${38 - e} 136C${18 - e} 144 ${8 - e} 132 ${14 - e} 119`, 14, 'M-4 6Q-8 2-9-6Q-17-7-22-14Q-18-16-18-20Q-25-25-25-34Q-21-35-20-39Q-23-47-17-56Q-3-54 1-41Q6-28 4-17Q12-10 20 0Z', 40 - e, 138, -38)}${leg(52, 104 - e, -20, 1)}${leg(74, 98 - e, -8, 2)}${leg(100, 98 - e, 8, 3)}${leg(121, 103 - e, 22, 4)}${hair(`M44 128Q40 114 ${44 - e / 2} ${108 - e}Q48 ${109 - e} 51 ${110 - e}Q54 ${100 - e} 62 ${95 - e}Q64 ${98 - e} 67 ${101 - e}Q74 ${92 - e} 84 ${90 - e}Q85 ${94 - e} 88 ${97 - e}Q97 ${90 - e} 107 ${92 - e}Q107 ${96 - e} 109 ${99 - e}Q118 ${95 - e} 126 ${100 - e}L120 130Z`)}${fillK(`M${30 - e} 126C${30 - e} ${105 - e} 56 ${96 - e} 88 ${96 - e} 122 ${96 - e} 144 107 144 125 144 142 118 148 86 148S${30 - e} 145 ${30 - e} 126Z`)}${at(147, 107, head(0), 30)}</g>`, 78);
}
function stretch(f: number) {
  const e = n1(8 * f - 2);
  return wrap('stretch', `<g class="pull">${tail('M46 82C31 68 33 46 50 40', 14, UP, 0, -20, 8)}${foot(48, 104)}${foot(68, 108)}${hair(`M44 96Q40 82 50 ${72 - e}Q52 ${74 - e} 55 ${76 - e}Q62 ${69 - e} 72 ${70 - e}Q72 ${74 - e} 74 ${78 - e}Q83 ${75 - e} 92 ${81 - e}Q91 ${85 - e} 92 ${89 - e}Q102 ${87 - e} 110 ${95 - e}L110 118Z`)}${fillK(`M35 97C35 ${76 - e} 57 ${70 - e} 78 ${81 - e} 102 ${93 - e} 124 104 148 122 148 145 120 148 98 ${139 + e / 2} 84 ${131 + e} 76 ${125 + e} 62 ${123 + e} 44 ${121 + e} 35 112 35 97Z`)}${limb('M126 140H176', 13)}${limb('M118 143H164', 13)}${at(140, 106, head(5, 1, 0), 6)}</g>`, 78);
}
function box() {
  return wrap('box', `${tail('M146 104C166 96 168 72 156 60', 13, UP, 196, -14, 0).replace(/translate\(196 -14\) rotate\(0\)/, 'translate(200 -2) scale(-1 1)')}<g class="peekaboo">${at(100, 74, head(), 0, 1.06)}</g><path d="M50 100h100l-6 48H56z" fill="#D9A26C" stroke="#8A5B38" stroke-width="2.600" stroke-linejoin="round"/>${p('M50 100 34 116 52 118M150 100l16 16-18 2', '#8A5B38', 2.600, '#E8BC8B')}${p('M100 101v14', '#8A5B38', 2)}${limb('M76 98v5', 15)}${limb('M124 98v5', 15)}<path d="M100 141c-8-5-11-9-8-13 3-3 7-1 8 2 1-3 5-5 8-2 3 4 0 8-8 13z" fill="${R}"/>`, 60);
}

export type Pose = 'sit' | 'play' | 'knead' | 'walk' | 'roll' | 'sleep' | 'stretch' | 'box'
/** 所有姿勢疊在一起，用 data-pose 決定顯示哪一個 */
export const catPoses = (f: number) => sit(f) + sit(f, 'play') + sit(f, 'knead') + walk(f) + roll(f) + sleep(f) + stretch(f) + box()
/** 只有頭和兩隻前腳：從卡片後面探頭 */
export const catPeek = () => `<svg viewBox="-58 -50 116 86" aria-hidden="true">${head()}${limb('M-23 27v5M23 27v5', 15)}</svg>`
