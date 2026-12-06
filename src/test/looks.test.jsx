import fs from 'node:fs'
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react'
import { getDoc, onSnapshot } from 'firebase/firestore'
import { onAuthStateChanged } from 'firebase/auth'
import { parseAst } from 'rolldown/parseAst'
import App, { LOOKS, LOOK_KEY, STORIES, applyLook, say, dressPage, tripDays, DEFAULT_TRIP, TripManager } from '../App.jsx'
import { FANTASY_WORDS, retitle } from '../fantasyWords.js'

const { steampunk, fantasy } = LOOKS
const FANTASY_TRIP = { ...DEFAULT_TRIP, id: 'trip-f', theme: 'fantasy' }
// gear, anchor, rocket, goggles, bucket, folder and card index: the airship story's icons
const STEAM_ICONS = /[⚙⚓\u{1F680}\u{1F453}\u{1FAA3}\u{1F4C1}\u{1F5C2}]/u

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')
// every way a colour can show up in the page: as written (SVG attributes) or as jsdom rewrites it (inline styles)
const uses = (html, colour) => colour.startsWith('#')
  ? new RegExp(`${colour}|rgba?\\(${rgb(colour)}[,)]`, 'i').test(html)
  : html.includes(colour)
const coloursOnlyIn = (a, b) => {
  const other = new Set(Object.values(b.colors).map((c) => c.toLowerCase()))
  return [...new Set(Object.values(a.colors).map((c) => c.toLowerCase()))].filter((c) => !other.has(c))
}
// Avatar, crew-rank and game-category colours identify people, ranks and kinds of game, so they are the same in both
// looks. The people below are named and ranked to avoid the avatar and rank colours that equal a steampunk theme colour
// (#C07840, #93C5FD). Category chips, and every rank in Crew Ranks, are always on screen, so the colours those badges
// share with the steampunk theme are left out of the check.
const BADGE_COLOURS = ['#f87171', '#60a5fa', '#93c5fd']
const me = { id: 'me', name: 'Mia Hart', onboarded: true, isAdmin: true, crewRank: 'Officer', narrativeRole: 'rebel_arms_buyer', loginHistory: [] }
const CREW = { me, d: { id: 'd', name: 'Dev Ash', crewRank: 'Stowaway', narrativeRole: 'smuggler' } }
const DATA = {
  users: CREW,
  games: { g1: { id: 'g1', name: 'Azul', ownerId: 'me', category: 'Medium', likes: ['d'] }, g2: { id: 'g2', name: 'Brass', ownerId: 'd', category: 'Heavy', likes: [] } },
  food: { f1: { id: 'f1', name: 'Chili', ownerId: 'me', category: 'Main', dietary: [] } },
  supplies: { x1: { id: 'x1', name: 'Card table', ownerId: 'd', category: 'Entertainment' } },
  deckHands: { p1: { id: 'p1', day: 'Nov 26', type: 'prep', task: 'Unpack', claimedBy: 'me', claimedByName: 'Mia Hart' }, c1: { id: 'c1', day: 'Nov 26', type: 'cleanup', task: 'Dishes' } },
}
const PAGES = ['dashboard', 'itinerary', 'games', 'potluck', 'deckhands', 'manifest', 'engineroom', 'profile']

const docs = (entries) => ({ metadata: { fromCache: false }, forEach: (fn) => Object.entries(entries).forEach(([id, data]) => fn({ id, data: () => data })), docChanges: () => [] })
const listenerFor = (name) => onSnapshot.mock.calls.findLast(([ref]) => ref.name === name)?.findLast((a) => typeof a === 'function')
const sendTrip = (trip) => act(() => { listenerFor('settings')(docs(trip ? { trip } : {})) })
const goTo = (page) => act(() => {
  window.history.replaceState(null, '', `#/${page}`)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
})

async function signedIn(extra = {}) {
  onAuthStateChanged.mockImplementation((_a, cb) => { cb({ uid: 'me', email: 'mia@example.com', emailVerified: true }); return () => {} })
  getDoc.mockResolvedValue({ exists: () => true, data: () => ({ ...me, ...extra }) })
  const view = render(<App />)
  await waitFor(() => expect(listenerFor('settings')).toBeTypeOf('function'))
  await screen.findAllByTitle(/^(Personal Log|Journal)$/)
  act(() => { for (const [name, entries] of Object.entries(DATA)) listenerFor(name)?.(docs(name === 'users' ? { ...entries, me: { ...me, ...extra } } : entries)) })
  return view
}

// everything a player can reach: each page, each Engine Room tab and the chat window
async function visitEverything(check) {
  for (const page of PAGES) {
    goTo(page)
    check(page)
  }
  goTo('engineroom')
  const tabs = ['Itinerary Days', '(Deck Hand|Quest) Slots', 'Deposits', 'Ranks', 'Notify', 'Cost Calculator', 'BGG Index', 'Narrative Roles', 'Mission Claims', 'Team Victory', 'Welcome Tour', 'Trips']
  for (const tab of tabs) {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(tab) }))
    check(`engine room: ${tab}`)
  }
  fireEvent.click(screen.getByRole('button', { name: /^Open (crew assistant|the court wizard)$/ }))
  check('chat')
}

// the airship's places and nautical talk, none of which belongs on a fantasy trip
const NAUTICAL = /\b(bridge|cargo|galley|deck ?hands?|manifests?|engine ?room|personal log|ship'?s?|airships?|voyage|aboard|crew|enlist(ed)?|disembark|officers?|stowaway|dut(y|ies)|captain|stow(ed)?|set sail|telemetry|gauges)\b/i
// everything a person can read or have read to them
const wording = (root) => [root.textContent, ...[...root.querySelectorAll('[title],[aria-label],[placeholder]')]
  .flatMap((e) => ['title', 'aria-label', 'placeholder'].map((a) => e.getAttribute(a) || ''))].join(' | ')
const found = (text) => { const m = NAUTICAL.exec(text); return m ? text.slice(Math.max(0, m.index - 40), m.index + 40) : null }
const iconLinks = () => [...document.querySelectorAll('link[rel="icon"]')].map((l) => [l.getAttribute('href'), l.getAttribute('type')])
const themeColor = () => document.querySelector('meta[name="theme-color"]').getAttribute('content')
const STEAMPUNK_HEAD = [['/favicon.svg', 'image/svg+xml'], ['/icon-96.png', 'image/png']]

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({ matches: false }))
  vi.spyOn(console, 'log').mockImplementation(() => {})
  document.head.innerHTML = '<link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="icon" type="image/png" href="/icon-96.png"><meta name="theme-color" content="#D4A72C">'
})
afterEach(() => {
  onAuthStateChanged.mockImplementation(() => () => {})
  getDoc.mockImplementation(async () => ({ exists: () => false, data: () => ({}) }))
  applyLook('steampunk')
})

describe('the two looks', () => {
  it('fantasy replaces every colour and icon, so nothing steampunk shows through', () => {
    expect(Object.keys(fantasy.colors).sort()).toEqual(Object.keys(steampunk.colors).sort())
    expect(Object.keys(fantasy.glyphs).sort()).toEqual(Object.keys(steampunk.glyphs).sort())
    for (const key of Object.keys(steampunk.glyphs)) expect(fantasy.glyphs[key], key).not.toBe(steampunk.glyphs[key])
    expect(Object.keys(fantasy.tabIcons)).toEqual(Object.keys(steampunk.tabIcons))
    expect(coloursOnlyIn(steampunk, fantasy).length).toBeGreaterThan(30)
  })

  it('ships the fantasy tab icon it points at', () => {
    expect(fs.existsSync(`${process.cwd()}/public${fantasy.favicon}`)).toBe(true)
  })

  it('gives the itinerary days different icons', () => {
    expect(tripDays(DEFAULT_TRIP).map((d) => d.icon).join('')).toMatch(STEAM_ICONS)
    expect(tripDays(FANTASY_TRIP).map((d) => d.icon).join('')).not.toMatch(STEAM_ICONS)
  })

  it('changes the tab icon and toolbar colour, and puts the originals back', () => {
    dressPage('fantasy')
    expect(document.documentElement.dataset.look).toBe('fantasy')
    expect(iconLinks()).toEqual([[fantasy.favicon, 'image/svg+xml'], [fantasy.favicon, 'image/svg+xml']])
    expect(themeColor()).toBe(fantasy.themeColor)
    dressPage('fantasy') // again: the originals must not be overwritten by the fantasy ones
    dressPage('steampunk')
    expect(document.documentElement.dataset.look).toBe('steampunk')
    expect(iconLinks()).toEqual(STEAMPUNK_HEAD)
    expect(themeColor()).toBe('#D4A72C')
  })

  it('treats an unknown look as steampunk', () => {
    for (const key of ['space-opera', 'toString', undefined, null]) {
      dressPage(key)
      expect(document.documentElement.dataset.look, String(key)).toBe('steampunk')
      expect(() => applyLook(key)).not.toThrow()
    }
  })

  it('says in the Trips form that the colours change with the theme', () => {
    render(<TripManager ctx={{ users: {}, isAdmin: true, itinMeta: {}, tripLoaded: true, trip: DEFAULT_TRIP }} />)
    expect(screen.getByText(/Sets the look/)).toHaveTextContent('page names')
  })
})

describe('the app wears the trip’s theme', () => {
  it('shows the fantasy artwork, logo, tab icon and title mark', async () => {
    await signedIn()
    sendTrip(FANTASY_TRIP)
    expect(screen.getByTestId('backdrop-fantasy')).toBeInTheDocument()
    expect(screen.queryByTestId('backdrop-steampunk')).toBeNull()
    expect(screen.getAllByTestId('logo-fantasy').length).toBeGreaterThan(0)
    expect(document.documentElement.dataset.look).toBe('fantasy')
    expect(iconLinks()[0][0]).toBe(fantasy.favicon)
    expect(themeColor()).toBe(fantasy.themeColor)
    await waitFor(() => expect(document.title).toContain(fantasy.glyphs.mark))
    expect(document.title).not.toContain(steampunk.glyphs.mark)
  })

  it('leaves a steampunk trip as it was', async () => {
    await signedIn()
    sendTrip(null)
    expect(screen.getByTestId('backdrop-steampunk')).toBeInTheDocument()
    expect(screen.queryByTestId('backdrop-fantasy')).toBeNull()
    expect(screen.queryByTestId('logo-fantasy')).toBeNull()
    expect(iconLinks()).toEqual(STEAMPUNK_HEAD)
    expect(document.title).toContain(steampunk.glyphs.mark)
  })

  it('has no airship or nautical wording on any page of a fantasy trip', async () => {
    const { container } = await signedIn()
    sendTrip(FANTASY_TRIP)
    await visitEverything((where) => expect(found(wording(container)), where).toBeNull())
  }, 30000)

  it('has no steampunk colour or icon anywhere on a fantasy trip', async () => {
    const { container } = await signedIn()
    sendTrip(FANTASY_TRIP)
    const old = coloursOnlyIn(steampunk, fantasy).filter((c) => !BADGE_COLOURS.includes(c))
    await visitEverything((where) => {
      const html = container.innerHTML
      expect(old.filter((c) => uses(html, c)), where).toEqual([])
      expect(container.textContent.match(STEAM_ICONS)?.[0], where).toBeUndefined()
      // (only in the navigation: pages may use any of these for their own content)
      const tabIcons = [...container.querySelectorAll('nav i.ti')].flatMap((i) => [...i.classList])
      expect(tabIcons.length, where).toBeGreaterThan(5)
      for (const icon of ['ti-layout-dashboard', 'ti-box-multiple', 'ti-tools-kitchen', 'ti-bucket', 'ti-receipt', 'ti-settings-cog']) {
        expect(tabIcons, `${where}: ${icon}`).not.toContain(icon)
      }
    })
  }, 30000)

  it('goes back completely when the next trip is steampunk', async () => {
    const { container } = await signedIn()
    sendTrip(FANTASY_TRIP)
    goTo('games')
    sendTrip(DEFAULT_TRIP)
    const fantasyOnly = coloursOnlyIn(fantasy, steampunk)
    await visitEverything((where) => {
      const html = container.innerHTML
      expect(fantasyOnly.filter((c) => uses(html, c)), where).toEqual([])
      expect(screen.queryByTestId('backdrop-fantasy'), where).toBeNull()
    })
    expect(container.querySelector('i.ti-building-castle, i.ti-chess-knight, i.ti-sword, i.ti-crown')).toBeNull()
    expect(iconLinks()).toEqual(STEAMPUNK_HEAD)
    
  }, 30000)
})

describe('before the trip is known (sign-in and loading screens)', () => {
  const signedOut = () => {
    onAuthStateChanged.mockImplementation((_a, cb) => { cb(null); return () => {} })
    return render(<App />)
  }

  it('is steampunk on a device that has seen no trip', () => {
    signedOut()
    expect(screen.getByTestId('backdrop-steampunk')).toBeInTheDocument()
  })

  it('uses the look this device saw last', () => {
    window.localStorage.setItem(LOOK_KEY, 'fantasy')
    signedOut()
    expect(screen.getByTestId('backdrop-fantasy')).toBeInTheDocument()
    expect(screen.getByTestId('logo-fantasy')).toBeInTheDocument()
    expect(document.documentElement.dataset.look).toBe('fantasy')
  })

  it('remembers the look once the trip has loaded, and not before', async () => {
    window.localStorage.setItem(LOOK_KEY, 'fantasy')
    await signedIn()
    expect(window.localStorage.getItem(LOOK_KEY)).toBe('fantasy') // not overwritten with the default while loading
    expect(screen.getByTestId('backdrop-fantasy')).toBeInTheDocument()
    sendTrip(DEFAULT_TRIP)
    expect(window.localStorage.getItem(LOOK_KEY)).toBe('steampunk')
    sendTrip(FANTASY_TRIP)
    expect(window.localStorage.getItem(LOOK_KEY)).toBe('fantasy')
  })

  it('still works when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    signedOut()
    expect(screen.getByTestId('backdrop-steampunk')).toBeInTheDocument()
  })
})

describe('page names and wording', () => {
  // every line App.jsx passes to say(), found by parsing it
  const spoken = () => {
    const lines = new Set()
    const strings = (n) => {
      if (n.type === 'Literal' && typeof n.value === 'string') lines.add(n.value)
      if (n.type === 'ConditionalExpression') { strings(n.consequent); strings(n.alternate) }
      if (n.type === 'LogicalExpression') { strings(n.left); strings(n.right) }
    }
    const walk = (n) => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) return n.forEach(walk)
      if (n.type === 'CallExpression' && n.callee?.name === 'say') strings(n.arguments[0])
      Object.values(n).forEach(walk)
    }
    walk(parseAst(fs.readFileSync(`${process.cwd()}/src/App.jsx`, 'utf8'), { lang: 'jsx' }))
    return lines
  }
  // lines said through a variable: tab labels and crew ranks
  const DYNAMIC = ['Bridge', 'Cargo Hold', 'Galley', 'Deck Hands', 'Manifest', 'Engine Room', 'Personal Log', 'Officer', 'Enlisted', 'Stowaway']

  it('has a fantasy version of every line the app says, and no leftovers', () => {
    const lines = spoken()
    expect(lines.size).toBeGreaterThan(120)
    expect([...lines].filter((l) => !Object.hasOwn(FANTASY_WORDS, l))).toEqual([])
    expect(Object.keys(FANTASY_WORDS).filter((k) => !lines.has(k) && !DYNAMIC.includes(k))).toEqual([])
  })

  it('keeps the same gaps to fill, and no nautical talk, in the fantasy lines', () => {
    const gaps = (t) => (t.match(/\{\w+\}/g) || []).sort()
    for (const [line, fantasyLine] of Object.entries(FANTASY_WORDS)) {
      expect(gaps(fantasyLine), line).toEqual(gaps(line))
      expect(found(fantasyLine), line).toBeNull()
    }
  })

  it('says the line as written on a steampunk trip and the fantasy one on a fantasy trip', () => {
    expect(say('Cargo Hold')).toBe('Cargo Hold')
    expect(say('{name} removed from the crew.', { name: 'Sam' })).toBe('Sam removed from the crew.')
    applyLook('fantasy')
    expect(say('Cargo Hold')).toBe('Game Vault')
    expect(say('{name} removed from the crew.', { name: 'Sam' })).toBe('Sam removed from the company.')
    for (const unknown of ['Wingspan', 'toString', 'constructor']) expect(say(unknown)).toBe(unknown)
    applyLook('steampunk')
    expect(say('Cargo Hold')).toBe('Cargo Hold')
  })

  it('renames the navigation and the browser tab, and renames them back', async () => {
    await signedIn()
    sendTrip(FANTASY_TRIP)
    const nav = screen.getByRole('navigation')
    for (const name of ['Great Hall', 'Itinerary', 'Game Vault', 'Feast Hall', 'Quests', 'Ledger', 'Council Chamber']) {
      expect(nav, name).toHaveTextContent(name)
    }
    goTo('games')
    await waitFor(() => expect(document.title).toContain('Game Vault'))
    sendTrip(DEFAULT_TRIP)
    expect(screen.getByRole('navigation')).toHaveTextContent('Cargo Hold')
    expect(screen.getByRole('navigation')).not.toHaveTextContent('Game Vault')
  })

  it('has fantasy wording all the way through the welcome tour', async () => {
    const { container } = await signedIn({ onboarded: false })
    sendTrip(FANTASY_TRIP)
    let pages = 0
    for (;;) {
      pages++
      expect(found(wording(container)), `tour page ${pages}`).toBeNull()
      const next = screen.queryByRole('button', { name: /^Next/ })
      if (!next) break
      fireEvent.click(next)
    }
    expect(pages).toBeGreaterThan(10)
    expect(screen.getByRole('button', { name: /The Company Is Ready/ })).toBeInTheDocument()
  }, 30000)

  it('has fantasy wording before signing in', () => {
    window.localStorage.setItem(LOOK_KEY, 'fantasy')
    onAuthStateChanged.mockImplementation((_a, cb) => { cb(null); return () => {} })
    const { container } = render(<App />)
    expect(screen.getByRole('button', { name: /Enter the Hall/ })).toBeInTheDocument()
    expect(found(wording(container))).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Join' }))
    expect(found(wording(container))).toBeNull()
  })

  const askTheChat = async (trip) => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Aye.' }] } }] }) }))
    vi.stubGlobal('fetch', f)
    await signedIn()
    sendTrip(trip)
    // something a person typed that happens to use the old words must reach the model untouched
    act(() => { listenerFor('games')(docs({ g: { id: 'g', name: 'Galley Crew', ownerId: 'me', likes: [] } })) })
    fireEvent.click(screen.getByRole('button', { name: /^Open (crew assistant|the court wizard)$/ }))
    const box = screen.getByPlaceholderText(/Ask anything/)
    fireEvent.change(box, { target: { value: 'How do I add a game?' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(f.mock.calls.length).toBeGreaterThan(0))
    const body = JSON.parse(f.mock.calls.at(-1)[1].body)
    return { system: body.system_instruction.parts[0].text, context: body.contents.at(-1).parts[0].text }
  }

  it('tells the chat assistant the fantasy page names, leaving what people typed alone', async () => {
    const { system, context } = await askTheChat(FANTASY_TRIP)
    expect(context).toContain('ADD A GAME: Game Vault tab -> tap Add Game')
    expect(context).toContain('Galley Crew')
    expect(context).toContain('(Champion)')
    expect(found(system)).toBeNull()
    expect(found(context.replaceAll('Galley Crew', ''))).toBeNull()
  }, 30000)

  it('leaves the steampunk chat instructions as they were', async () => {
    const { system, context } = await askTheChat(DEFAULT_TRIP)
    expect(system).toContain('You are the Cottage Con crew assistant.')
    expect(context).toContain('ADD A GAME: Cargo Hold tab -> tap Load Cargo')
    expect(context).toContain('=== CREW ===')
    expect(context).toContain('(Officer)')
  }, 30000)

  it('only rewrites whole words', () => {
    expect(retitle('screwdriver crewel crew')).toBe('screwdriver crewel company')
  })
})

describe('the sundial', () => {
  const at = (iso) => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso)) }
  const tip = () => Number(/L([\d.]+),/.exec(screen.getByTestId('sundial-shadow').getAttribute('d'))[1])

  it('replaces the countdown on a fantasy trip, with the time left on tablets', async () => {
    at('2026-11-24T13:30:05')
    const { container } = await signedIn()
    sendTrip(FANTASY_TRIP)
    expect(screen.getByRole('img', { name: /^Sundial: \d+\.\d% of the wait has passed$/ })).toBeInTheDocument()
    expect(screen.queryByText(/Departure Countdown|LOADING PROGRESS/)).toBeNull()
    expect(screen.getByText(/The Sundial/)).toHaveTextContent('Nov 26')
    expect(container.textContent).toContain('02DAYS01HOURS29MINUTES55SECONDS')
  })

  it('moves the shadow round as departure draws near', async () => {
    const seen = []
    for (const when of ['2026-01-02T00:00:00', '2026-06-15T00:00:00', '2026-11-26T14:00:00']) {
      at(when)
      const view = await signedIn()
      sendTrip(FANTASY_TRIP)
      seen.push(tip())
      view.unmount()
      vi.useRealTimers()
    }
    // the tip travels from the left of the dial to the right
    expect(seen[0]).toBeLessThan(seen[1])
    expect(seen[1]).toBeLessThan(seen[2])
  }, 30000)

  it('is not shown on a steampunk trip', async () => {
    at('2026-11-24T13:30:05')
    await signedIn()
    sendTrip(DEFAULT_TRIP)
    expect(screen.queryByTestId('sundial')).toBeNull()
    expect(screen.getByText(/Departure Countdown/)).toBeInTheDocument()
    expect(screen.getByText('LOADING PROGRESS')).toBeInTheDocument()
  })

  it('swaps between the two countdowns without React complaining', async () => {
    at('2026-11-24T13:30:05')
    const complaints = vi.spyOn(console, 'error')
    await signedIn()
    for (const trip of [FANTASY_TRIP, DEFAULT_TRIP, FANTASY_TRIP]) sendTrip(trip)
    expect(complaints.mock.calls.filter((c) => String(c[0]).includes('style property'))).toEqual([])
    complaints.mockRestore()
  })

  it('announces the gathering once departure has passed', async () => {
    at('2026-11-27T10:00:00')
    await signedIn()
    sendTrip(FANTASY_TRIP)
    expect(screen.queryByTestId('sundial')).toBeNull()
    expect(screen.getByText('The gathering has begun!')).toBeInTheDocument()
  })
})
