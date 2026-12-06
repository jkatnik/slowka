// Worker Słówek: nagrania słówek (Wikimedia Commons, awaryjnie Google TTS → R2, spis w D1) i postęp dziecka w D1. Dostęp tylko z PIN-em.
import { SLOWKA } from '../src/slowka.js'
// Nagrania ludzi z Wiktionary/Wikimedia Commons (CC BY-SA); lista z jednorazowego skryptu, Google TTS tylko gdy czegoś brak
import WIKI from './wiki.json'

const GLOS = 'en-GB-Neural2-C' // wybrany na ucho 2026-12-06; Chirp3-HD-Aoede mówił „fog” zamiast „frog”
const ZNANE = new Set(SLOWKA.map(s => s.en))
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, x-pin', 'Access-Control-Allow-Methods': 'GET, PUT' }
const odp = (body, status = 200, h = {}) => new Response(body, { status, headers: { ...CORS, ...h } })

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return odp(null, 204)
    const url = new URL(req.url)
    // <audio> nie wyśle nagłówka, więc PIN może też przyjść w ?pin=
    if ((req.headers.get('x-pin') ?? url.searchParams.get('pin')) !== env.PIN) return odp('zły PIN', 401)

    if (url.pathname === '/stan') {
      if (req.method === 'PUT') {
        const dane = await req.text()
        JSON.parse(dane) // śmieci nie nadpiszą postępu
        await env.DB.prepare("INSERT INTO stan VALUES (1, ?, datetime('now')) ON CONFLICT(id) DO UPDATE SET dane = excluded.dane, zmieniono = excluded.zmieniono").bind(dane).run()
        return odp('ok')
      }
      const r = await env.DB.prepare('SELECT dane FROM stan WHERE id = 1').first()
      return odp(r?.dane ?? 'null', 200, { 'content-type': 'application/json' })
    }

    const m = url.pathname.match(/^\/audio\/(.+)\.mp3$/)
    if (m) {
      const slowo = decodeURIComponent(m[1])
      if (!ZNANE.has(slowo)) return odp('nieznane słowo', 404) // tylko słowa z listy — nikt obcy nie nabije kosztów TTS
      const cache = { 'cache-control': 'public, max-age=31536000, immutable' }
      const zrodlo = WIKI[slowo] ? `wiki/${WIKI[slowo]}` : `${GLOS}/${slowo}.mp3`
      const obj = await env.AUDIO.get(zrodlo)
      if (obj) return odp(obj.body, 200, { ...cache, 'content-type': obj.httpMetadata?.contentType ?? 'audio/mpeg' })
      let dane, typ = 'audio/mpeg', klucz = zrodlo
      if (WIKI[slowo]) {
        const r = await fetch('https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(WIKI[slowo]), { headers: { 'User-Agent': 'slowka-kids-app/1.0 (personal, non-commercial)' } })
        if (r.ok) { dane = new Uint8Array(await r.arrayBuffer()); typ = r.headers.get('content-type').replace('application/ogg', 'audio/ogg') }
      }
      if (!dane) { klucz = `${GLOS}/${slowo}.mp3`; dane = await syntezuj(slowo, JSON.parse(env.GOOGLE_TTS_SERVICE_ACCOUNT)) }
      await env.AUDIO.put(klucz, dane, { httpMetadata: { contentType: typ } })
      await env.DB.prepare("INSERT OR REPLACE INTO nagrania VALUES (?, ?, ?, datetime('now'))").bind(slowo, klucz, dane.byteLength).run()
      return odp(dane, 200, { ...cache, 'content-type': typ })
    }
    return odp('?', 404)
  },
}

// --- Google Cloud TTS, logowanie kontem usługi jak w Ostrakonie (apps/panel/src/worker/narration.ts) ---
const b64url = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
async function token(sa) {
  const now = Math.floor(Date.now() / 1000)
  const json = v => b64url(new TextEncoder().encode(JSON.stringify(v)))
  const unsigned = `${json({ alg: 'RS256', typ: 'JWT' })}.${json({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)))
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${b64url(sig)}` }) })
  if (!r.ok) throw new Error('Google token ' + r.status)
  return (await r.json()).access_token
}
async function syntezuj(tekst, sa) {
  const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: { Authorization: `Bearer ${await token(sa)}`, 'x-goog-user-project': sa.project_id, 'content-type': 'application/json' },
    body: JSON.stringify({ input: { text: tekst }, voice: { languageCode: 'en-GB', name: GLOS }, audioConfig: { audioEncoding: 'MP3', speakingRate: 0.9 } }),
  })
  if (!r.ok) throw new Error(`Cloud TTS ${r.status}: ${(await r.text()).slice(0, 300)}`)
  return Uint8Array.from(atob((await r.json()).audioContent), c => c.charCodeAt(0))
}
