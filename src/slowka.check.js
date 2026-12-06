import assert from 'node:assert'
import { SLOWKA, KATEGORIE, SLOW_W_RUNDZIE, nowaRunda } from './slowka.js'

for (const kat of KATEGORIE) assert(SLOWKA.filter(s => s.kat === kat).length >= 8, kat)
for (let i = 0; i < 2000; i++) {
  const r = nowaRunda(i % 2 ? ['dog', 'red', 'nieistnieje'] : [])
  assert.equal(r.length, SLOW_W_RUNDZIE)
  assert.equal(new Set(r.map(p => p.slowo.en)).size, SLOW_W_RUNDZIE, 'słowa w rundzie się powtarzają')
  for (const kat of KATEGORIE) assert(r.filter(p => p.slowo.kat === kat).length >= 1, 'brak kategorii ' + kat)
  for (const { slowo, kafelki } of r) {
    assert.equal(kafelki.length, 4)
    assert.equal(new Set(kafelki.map(k => k.en)).size, 4)
    assert(kafelki.includes(slowo))
    assert(kafelki.every(k => k.kat === slowo.kat))
  }
}
console.log('ok')
