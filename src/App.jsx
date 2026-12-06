import { useEffect, useMemo, useRef, useState } from 'react'
import { nowaRunda, pytanie } from './slowka.js'

const KLUCZ = 'slowka'
const ZWIERZAKI = [...'🐶🐱🐭🐹🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐦🦄🐝🦋🐢🐙🦕🐳🦒🦓🐘🦔🐉']
// W „Liczymy” było 10 i zwierzaki szły za szybko. Runda daje max 8+2 ⭐, więc nowy zwierzak co ~3 rundy.
const GWIAZDEK_NA_ZWIERZAKA = 30
const BONUS = 2
const POCHWALY = ['Super!', 'Brawo!', 'Świetnie!', 'Great!', 'Good job!', 'Wow!']

const dataStr = d => d.toLocaleDateString('sv')
const dzis = () => dataStr(new Date())

function wczytaj() {
  try { return JSON.parse(localStorage.getItem(KLUCZ)) || { gwiazdki: 0, dni: {} } }
  catch { return { gwiazdki: 0, dni: {} } }
}
// Postęp żyje w D1 (worker /stan), localStorage to tylko kopia na wypadek braku sieci
const pin = () => localStorage.getItem('slowka-pin') ?? ''
const api = (sciezka, opcje = {}) => fetch(sciezka, { ...opcje, headers: { 'x-pin': pin(), ...opcje.headers } })
function zapisz(stan) {
  try { localStorage.setItem(KLUCZ, JSON.stringify(stan)) } catch { /* tryb prywatny itp. */ }
  api('stan', { method: 'PUT', body: JSON.stringify(stan) }).catch(() => {})
}

function seria(dni) {
  const d = new Date()
  if (!dni[dataStr(d)]) d.setDate(d.getDate() - 1)
  let n = 0
  while (dni[dataStr(d)]) { n++; d.setDate(d.getDate() - 1) }
  return n
}

// --- mowa ---
let glos
function wybierzGlos() {
  const g = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'))
  glos = g.find(v => /en-(GB|US)/i.test(v.lang) && v.localService) || g.find(v => /en-(GB|US)/i.test(v.lang)) || g[0]
}
if ('speechSynthesis' in window) { wybierzGlos(); speechSynthesis.onvoiceschanged = wybierzGlos }
// Nagranie z workera (Google TTS, trzymane w R2); TTS przeglądarki tylko awaryjnie
// v= zmieniać razem z głosem w workerze — nagrania mają rok cache w przeglądarce
const audioUrl = en => `audio/${encodeURIComponent(en)}.mp3?v=wiki&pin=${pin()}`
let grajace
function powiedz(en) {
  grajace?.pause()
  grajace = new Audio(audioUrl(en))
  grajace.play().catch(() => powiedzPrzegladarka(en))
}
function powiedzPrzegladarka(tekst) {
  if (!('speechSynthesis' in window)) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(tekst)
  u.lang = glos?.lang || 'en-GB'
  if (glos) u.voice = glos
  u.rate = 0.8
  speechSynthesis.speak(u)
}

// --- dźwięki ---
let ac
function ton(f, t = 0, d = 0.15) {
  try {
    ac = ac || new AudioContext()
    const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t
    o.type = 'triangle'; o.frequency.value = f
    g.gain.setValueAtTime(0.25, s); g.gain.exponentialRampToValueAtTime(0.001, s + d)
    o.connect(g).connect(ac.destination); o.start(s); o.stop(s + d)
  } catch { /* brak dźwięku to nie problem */ }
}
const dzwiekDobrze = () => { ton(660); ton(880, 0.1) }
const dzwiekZle = () => ton(220, 0, 0.3)
const dzwiekKoniec = () => [523, 659, 784, 1046].forEach((f, i) => ton(f, i * 0.12, 0.25))

export default function App() {
  const [stan, setStan] = useState(wczytaj)
  const [ekran, setEkran] = useState(pin() ? 'start' : 'pin')
  const [wynik, setWynik] = useState(null)
  const stanRef = useRef(stan)
  useEffect(() => {
    if (ekran !== 'start') return
    api('stan').then(async r => {
      if (r.status === 401) return setEkran('pin')
      const z = await r.json()
      if (z) { stanRef.current = z; localStorage.setItem(KLUCZ, JSON.stringify(z)); setStan(z) }
      else zapisz(stanRef.current) // pierwsze logowanie: wysyłamy to, co było na tym urządzeniu
    }).catch(() => {})
  }, [ekran === 'start'])
  function aktualizuj(nowy) {
    stanRef.current = nowy
    zapisz(nowy)
    setStan(nowy)
  }

  function koniecRundy(wyniki) {
    const s = stanRef.current
    const bledne = Object.keys(wyniki).filter(en => !wyniki[en])
    const dobre = Object.keys(wyniki).length - bledne.length
    const bonus = bledne.length ? 0 : BONUS
    const zdobyte = dobre + bonus
    // trudne słowa wracają w kolejnych rundach, aż dziecko trafi je za pierwszym razem
    const doPowtorki = [...new Set([...(s.doPowtorki ?? []).filter(en => !(en in wyniki)), ...bledne])]
    const nowy = { ...s, gwiazdki: s.gwiazdki + zdobyte, doPowtorki, dni: { ...s.dni } }
    if (!s.dni[dzis()]) nowy.dni[dzis()] = { bledy: bledne.length }
    const zwierzaki = Math.floor(nowy.gwiazdki / GWIAZDEK_NA_ZWIERZAKA)
    const nowyZwierzak = zwierzaki > Math.floor(s.gwiazdki / GWIAZDEK_NA_ZWIERZAKA)
      ? ZWIERZAKI[Math.min(zwierzaki, ZWIERZAKI.length) - 1] : null
    aktualizuj(nowy)
    setWynik({ bledy: bledne.length, bonus, zdobyte, nowyZwierzak, bledne })
    setEkran('koniec')
    dzwiekKoniec()
  }

  const s = seria(stan.dni)
  return (
    <div className="app">
      <div className="top">
        <span className="pill">⭐ {stan.gwiazdki}</span>
        <span className="pill">🔥 {s} {s === 1 ? 'dzień' : 'dni'}</span>
      </div>
      {ekran === 'pin' && <Pin onOk={() => setEkran('start')} />}
      {ekran === 'start' && <Start stan={stan} onStart={() => setEkran('gra')} />}
      {ekran === 'gra' && <Gra doPowtorki={stan.doPowtorki ?? []} onKoniec={koniecRundy} />}
      {ekran === 'koniec' && <Koniec wynik={wynik} onDalej={() => setEkran('start')} />}
    </div>
  )
}

function Pin({ onOk }) {
  const [blad, setBlad] = useState(false)
  async function sprawdz(e) {
    e.preventDefault()
    localStorage.setItem('slowka-pin', e.target.pin.value)
    const r = await api('stan').catch(() => null)
    if (r?.ok) onOk()
    else setBlad(true)
  }
  return <form className="card" onSubmit={sprawdz}>
    <div className="maskotka">🔒</div>
    <h1>Podaj PIN</h1>
    <input name="pin" className="pin" type="password" inputMode="numeric" autoComplete="current-password" autoFocus />
    {blad && <p className="opis">Zły PIN, spróbuj jeszcze raz</p>}
    <button className="big-btn">OK</button>
  </form>
}

function Start({ stan, onStart }) {
  const t = dzis()
  const zrobione = !!stan.dni[t]

  const tydzien = []
  const d = new Date(); d.setDate(d.getDate() - 6)
  for (let k = 0; k < 7; k++, d.setDate(d.getDate() + 1)) {
    const s = dataStr(d)
    tydzien.push(
      <div key={s} className={`dzien ${stan.dni[s] ? 'ok' : ''} ${s === t ? 'dzis' : ''}`}>
        {d.toLocaleDateString('pl', { weekday: 'short' })}<b>{stan.dni[s] ? '⭐' : s === t ? '?' : ''}</b>
      </div>
    )
  }

  const odblokowane = Math.floor(stan.gwiazdki / GWIAZDEK_NA_ZWIERZAKA)
  const doNastepnego = GWIAZDEK_NA_ZWIERZAKA - stan.gwiazdki % GWIAZDEK_NA_ZWIERZAKA

  return <>
    <div className="card">
      <div className="maskotka">{odblokowane ? ZWIERZAKI[Math.min(odblokowane, ZWIERZAKI.length) - 1] : '🦊'}</div>
      <h1>{zrobione ? 'Dzisiaj zrobione!' : 'Let’s learn English!'}</h1>
      <p className="opis">
        {zrobione ? 'Brawo! Możesz poćwiczyć jeszcze trochę 💪'
          : <>Posłuchaj słówka 🔊<br />i wybierz dobry obrazek.</>}
      </p>
      <button className={`big-btn ${zrobione ? 'alt' : ''}`} onClick={onStart}>
        {zrobione ? 'Jeszcze raz ➕' : 'Start! 🚀'}
      </button>
    </div>
    <div className="card"><div className="tydzien">{tydzien}</div></div>
    <div className="card">
      <b className="tytul">Twoje zoo 🏡</b>
      <div className="zoo">
        {ZWIERZAKI.map((z, k) =>
          <span key={k} className={k < odblokowane ? 'mam' : k === odblokowane ? 'zablokowane nastepny' : 'zablokowane'}>{z}</span>)}
      </div>
      <small>Jeszcze {doNastepnego} ⭐ do nowego zwierzaka</small>
    </div>
    <small className="zrodla">Nagrania: <a href="https://commons.wikimedia.org/">Wikimedia Commons</a>, CC BY-SA</small>
  </>
}

const Obraz = ({ s }) => s.kat === 'kolory'
  ? <span className="kolor" style={{ background: s.obraz }} />
  : <span className="emoji">{s.obraz}</span>

function Gra({ doPowtorki, onKoniec }) {
  const [pytania, setPytania] = useState(() => nowaRunda(doPowtorki))
  const [i, setI] = useState(0)
  const [wyniki, setWyniki] = useState({}) // en → czy za pierwszym razem
  const [kropki, setKropki] = useState([]) // wynik każdego pytania po kolei
  const [odp, setOdp] = useState(null) // { en, stan: 'ok' | 'zle' | 'popraw' }
  const p = pytania[i]

  // pobieramy nagrania całej rundy z góry, żeby nie było czekania na pierwsze odtworzenie
  useEffect(() => { pytania.forEach(q => fetch(audioUrl(q.slowo.en)).catch(() => {})) }, [])
  useEffect(() => {
    const t = setTimeout(() => powiedz(p.slowo.en), 300)
    return () => clearTimeout(t)
  }, [p])

  function dalej(pyt, wyn) {
    if (i + 1 >= pyt.length) return onKoniec(wyn)
    setI(i + 1)
    setOdp(null)
  }

  function wybierz(k) {
    if (odp) return
    const en = p.slowo.en
    const dobrze = k.en === en
    const wyn = en in wyniki ? wyniki : { ...wyniki, [en]: dobrze }
    setWyniki(wyn)
    setKropki([...kropki, dobrze])
    setOdp({ en: k.en, stan: dobrze ? 'ok' : 'zle' })
    if (dobrze) {
      dzwiekDobrze()
      setTimeout(() => powiedz(en), 250)
      setTimeout(() => dalej(pytania, wyn), 1600)
    } else {
      // błędne słowo wraca na końcu rundy, z innymi kafelkami
      const pyt = [...pytania, pytanie(p.slowo)]
      setPytania(pyt)
      dzwiekZle()
      setTimeout(() => { setOdp({ en, stan: 'popraw' }); powiedz(en) }, 700)
      setTimeout(() => dalej(pyt, wyn), 3000)
    }
  }

  const komunikat = !odp ? 'Co słyszysz? 👂'
    : odp.stan === 'ok' ? `${POCHWALY[i % POCHWALY.length]} ${p.slowo.en} = ${p.slowo.pl}`
    : odp.stan === 'zle' ? 'Ups! Spróbujemy jeszcze raz 💪'
    : `${p.slowo.en} = ${p.slowo.pl}`

  return <>
    <div className="postep">
      {pytania.map((_, k) =>
        <i key={k} className={k in kropki ? (kropki[k] ? 'ok' : 'zle') : k === i ? 'teraz' : ''} />)}
    </div>
    <div className="card">
      <button className="glosnik" onClick={() => powiedz(p.slowo.en)} aria-label="Powtórz słówko">🔊</button>
      <div className="komunikat">{komunikat}</div>
    </div>
    <div className={`kafelki ${odp ? 'czeka' : ''}`}>
      {p.kafelki.map(k =>
        <button key={i + k.en} onClick={() => wybierz(k)}
          className={odp && (odp.en === k.en || (odp.stan === 'popraw' && k.en === p.slowo.en)) ? odp.stan + ' pop' : ''}>
          <Obraz s={k} />
        </button>)}
    </div>
  </>
}

function Koniec({ wynik, onDalej }) {
  const { bledy, bonus, zdobyte, nowyZwierzak } = wynik
  const konfetti = useMemo(() => Array.from({ length: 40 }, (_, k) => ({
    znak: ['⭐', '🎉', '🌟', '🎈', '🌈', '✨'][k % 6],
    left: Math.random() * 100 + 'vw',
    animationDuration: 1.8 + Math.random() * 1.8 + 's',
    animationDelay: Math.random() * 0.6 + 's',
  })), [])

  return <>
    {konfetti.map(({ znak, ...style }, k) => <span key={k} className="konfetti" style={style}>{znak}</span>)}
    <div className="card">
      <div className="maskotka">{bledy === 0 ? '🏆' : '🎉'}</div>
      <h1>{bledy === 0 ? 'Perfect!' : 'Well done!'}</h1>
      <div className="nagroda">+{zdobyte} ⭐</div>
      <small>{bonus ? `w tym +${bonus} za bezbłędną rundę` : `Błędy: ${bledy} — te słówka wrócą następnym razem`}</small>
      {nowyZwierzak && <div className="nowy">
        <span className="nowy-zwierzak">{nowyZwierzak}</span>
        <b>Nowy przyjaciel w zoo!</b>
      </div>}
    </div>
    <button className="big-btn" onClick={onDalej}>Dalej ➜</button>
  </>
}
