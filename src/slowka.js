export const los = (min, max) => min + Math.floor(Math.random() * (max - min + 1))
const tasuj = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = los(0, i); [a[i], a[j]] = [a[j], a[i]] } return a }

// Tylko emoji z Unicode ≤ 12 — Android 10 (tablet) nowszych nie narysuje
const z = (kat, s) => s.trim().split(/\s+/).map(p => { const [en, pl, obraz] = p.split('|'); return { kat, en: en.replace('_', ' '), pl, obraz } })
// Odłożone na później — wróci po sprawdzianie
export const ZAPAS = [
  ...z('zwierzęta', `dog|pies|🐶 cat|kot|🐱 mouse|mysz|🐭 rabbit|królik|🐰 horse|koń|🐴 cow|krowa|🐮 pig|świnia|🐷
    sheep|owca|🐑 chicken|kura|🐔 duck|kaczka|🦆 frog|żaba|🐸 fish|ryba|🐟 bird|ptak|🐦 lion|lew|🦁 tiger|tygrys|🐯
    elephant|słoń|🐘 monkey|małpa|🐵 bear|niedźwiedź|🐻 zebra|zebra|🦓 giraffe|żyrafa|🦒 snake|wąż|🐍 turtle|żółw|🐢
    bee|pszczoła|🐝 butterfly|motyl|🦋 owl|sowa|🦉 penguin|pingwin|🐧 fox|lis|🦊 hamster|chomik|🐹`),
  ...z('owoce i warzywa', `apple|jabłko|🍎 banana|banan|🍌 orange|pomarańcza|🍊 pear|gruszka|🍐 grapes|winogrona|🍇
    strawberry|truskawka|🍓 cherry|wiśnia|🍒 lemon|cytryna|🍋 watermelon|arbuz|🍉 pineapple|ananas|🍍
    carrot|marchewka|🥕 potato|ziemniak|🥔 tomato|pomidor|🍅 cucumber|ogórek|🥒 corn|kukurydza|🌽
    broccoli|brokuł|🥦 onion|cebula|🧅 mushroom|grzyb|🍄`),
  ...z('kolory', `red|czerwony|#e53935 blue|niebieski|#1e6fe0 green|zielony|#2e9e45 yellow|żółty|#ffd600
    orange|pomarańczowy|#fb8c00 purple|fioletowy|#8e3fd6 pink|różowy|#f48fb1 black|czarny|#111 white|biały|#fff
    brown|brązowy|#795548 grey|szary|#9e9e9e`),
  ...z('przedmioty', `ball|piłka|⚽ book|książka|📖 car|samochód|🚗 house|dom|🏠 chair|krzesło|🪑 bed|łóżko|🛏️
    cup|kubek|☕ spoon|łyżka|🥄 key|klucz|🔑 clock|zegar|⏰ phone|telefon|📱 shoe|but|👟 hat|czapka|🧢
    sock|skarpetka|🧦 bag|plecak|🎒 pencil|ołówek|✏️ door|drzwi|🚪 umbrella|parasol|☂️ glasses|okulary|👓 bike|rower|🚲`),
]
// Na sprawdzian: kolory + zabawki
export const SLOWKA = [
  ...ZAPAS.filter(s => s.kat === 'kolory'),
  ...z('zabawki', `doll|lalka|🎎 ball|piłka|⚽ car|samochód|🚗 skateboard|deskorolka|🛹 scooter|hulajnoga|🛴
    robot|robot|🤖 teddy_bear|miś|🧸 bike|rower|🚲`),
]
export const KATEGORIE = [...new Set(SLOWKA.map(s => s.kat))]
export const SLOW_W_RUNDZIE = 8

// Runda: SLOW_W_RUNDZIE różnych słów, po równo z każdej kategorii (najpierw do powtórki, max 2).
// Każde pytanie: słowo + 3 inne z tej samej kategorii, w losowej kolejności.
export function nowaRunda(doPowtorki = []) {
  const wybrane = tasuj(doPowtorki).slice(0, 2).map(en => SLOWKA.find(s => s.en === en)).filter(Boolean)
  const naKat = SLOW_W_RUNDZIE / KATEGORIE.length
  for (const kat of KATEGORIE) {
    const juz = wybrane.filter(s => s.kat === kat).length
    // „orange” jest i owocem, i kolorem — słowo w rundzie tylko raz
    const pula = tasuj(SLOWKA.filter(s => s.kat === kat && !wybrane.some(w => w.en === s.en)))
    wybrane.push(...pula.slice(0, Math.max(0, naKat - juz)))
  }
  return tasuj(wybrane).slice(0, SLOW_W_RUNDZIE).map(pytanie)
}

export function pytanie(slowo) {
  const inne = tasuj(SLOWKA.filter(s => s.kat === slowo.kat && s.en !== slowo.en)).slice(0, 3)
  return { slowo, kafelki: tasuj([slowo, ...inne]) }
}
