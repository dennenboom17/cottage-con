import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setDoc, deleteDoc, getDoc, getDocs, getDocsFromServer, getDocFromServer, query, onSnapshot } from 'firebase/firestore'
import { onAuthStateChanged } from 'firebase/auth'
import App, {
  DEFAULT_TRIP, COTTAGE_DAYS, normalizeTrip, tripDays, tripRange, departureLabel, carryDutySlots, startNewTrip,
  fetchTripArchives, fetchTripArchive, mergeItineraryDays, Itinerary, DeckHands, RoleGuessBoard, syncLiveProfileFields,
} from '../App.jsx'

vi.setConfig({ testTimeout: 30000 })

// Engine Room → Trips: archive the current trip and start a new one.

// ── an in-memory stand-in for Firestore ──
let store, log, failOn
const colOf = (name) => (store[name] ||= {})
const snap = (docs) => ({ forEach: (fn) => Object.entries(docs).forEach(([id, data]) => fn({ id, data: () => structuredClone(data) })), docChanges: () => [] })
const read = async (ref) => snap(Object.fromEntries(Object.entries(colOf(ref.name)).filter(([, d]) => (ref.filters || []).every((f) => d[f.field] === f.value))))
function useStore(initial) {
  store = structuredClone(initial); log = []; failOn = null
  setDoc.mockImplementation(async (ref, data, opts) => {
    if (failOn?.('set', ref.col, ref.id)) throw new Error('offline')
    log.push(['set', ref.col, ref.id])
    colOf(ref.col)[ref.id] = opts?.merge ? { ...colOf(ref.col)[ref.id], ...structuredClone(data) } : structuredClone(data)
  })
  deleteDoc.mockImplementation(async (ref) => {
    if (failOn?.('delete', ref.col, ref.id)) throw new Error('offline')
    log.push(['delete', ref.col, ref.id])
    delete colOf(ref.col)[ref.id]
  })
  getDocsFromServer.mockImplementation(read)
  getDocs.mockImplementation(read)
  getDocFromServer.mockImplementation(async (ref) => ({ exists: () => !!colOf(ref.col)[ref.id], data: () => colOf(ref.col)[ref.id] }))
  query.mockImplementation((ref, ...filters) => ({ ...ref, filters }))
}

const BIG = 'data:image/png;base64,' + 'A'.repeat(70000)
const slot = (id, day, type, task, who) => ({ id, day, type, task, claimedBy: who ? who.toLowerCase() : null, claimedByName: who || '' })
const world = () => ({
  users: {
    me: { id: 'me', name: 'Mia', email: 'mia@example.com', isAdmin: true, crewRank: 'Captain', deposit: true, narrativeRole: 'smuggler', gamesPlayed: ['Azul'], fcmToken: 'secret-token', loginHistory: [{ ts: 1 }], onboarded: true },
    ann: { id: 'ann', name: 'Ann', crewRank: 'Enlisted', deposit: false, picture: BIG, onboarded: true },
    ben: { id: 'ben', name: 'Ben', crewRank: 'Enlisted', onboarded: true },
  },
  games: { g1: { id: 'g1', name: 'Azul', ownerId: 'ann', likes: ['me'] } },
  food: { f1: { id: 'f1', name: 'Chili', ownerId: 'ben' } },
  supplies: { s1: { id: 's1', name: 'Dice tower', ownerId: 'ann' } },
  voyageMenu: { m1: { id: 'm1', day: 'Nov 26', meal: 'Dinner', dish: 'Stew' } },
  deckHands: {
    prep_Nov260: slot('prep_Nov260', 'Nov 26', 'prep', 'Grocery run', 'Ann'),
    prep_Nov261: slot('prep_Nov261', 'Nov 26', 'prep', 'Unpack & set up'),
    clean_Nov290: slot('clean_Nov290', 'Nov 29', 'cleanup', 'Final sweep', 'Ben'),
  },
  receipts: { r1: { id: 'r1', desc: 'Groceries', amount: '120', image: 'data:image/jpeg;base64,xx', ownerId: 'ann', ownerName: 'Ann' } },
  itinerary: { Nov_26: { id: 'Nov_26', short: 'Nov 26', date: 'Thursday, Nov 26', label: 'Arrival', notes: 'Bring boots' } },
  suspectScores: { me: { checks: 2 } },
  missionClaims: { c1: { id: 'c1', claimantId: 'ben', status: 'approved' } },
  missionProofs: { c1: { id: 'c1', photo: 'data:image/jpeg;base64,yy' } },
  settings: {
    itinMeta: { checkIn: '4 PM', checkInDay: 'Thursday Nov 26', checkOut: '10 AM', checkOutDay: 'Sunday Nov 29', parkingNote: 'Park by the barn', address: '1 Old Road' },
    costCalc: { rental: 900 },
    teamVictory: { endedAt: 5 },
  },
  bggIndex: { current: { games: '[]' } },
})
const NEXT = { id: 'trip-2027-11-25-x', name: 'Cottage Con 2027', place: 'The Red Lodge', startDate: '2027-11-25', dayCount: 4, departureTime: '16:30', theme: 'steampunk' }
const run = (over = {}) => startNewTrip({ current: {}, next: NEXT, address: '2 New Road', attendeeIds: ['me', 'ann'], archivedBy: 'me', now: 1000, ...over })
const OLD = DEFAULT_TRIP.id
const item = (col, id) => store.tripArchiveItems?.[`${OLD}__${col}__${id}`]?.data

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  useStore(world())
})

describe('trip dates', () => {
  it('default to the original trip, so nothing changes until a new one starts', () => {
    expect(normalizeTrip({})).toEqual(DEFAULT_TRIP)
    expect(tripDays({})).toEqual(COTTAGE_DAYS)
    expect(COTTAGE_DAYS.map((d) => `${d.date}|${d.label}|${d.icon}`)).toEqual([
      'Thursday, Nov 26|Arrival Day|⚓', 'Friday, Nov 27|Full Day|⚙️', 'Saturday, Nov 28|Full Day|🎲', 'Sunday, Nov 29|Departure Day|🚀'])
    expect(tripRange({})).toBe('Nov 26–29')
    expect(departureLabel({})).toBe('Thu Nov 26 · 3:00 PM')
    expect(mergeItineraryDays({})[0].activities).toEqual(['🚂 Arrivals — Thursday', '🎲 Evening games', '🍺 Welcome drinks'])
  })

  it('work across month and year ends and ignore nonsense', () => {
    expect(tripRange({ startDate: '2027-11-29', dayCount: 3 })).toBe('Nov 29–Dec 1')
    expect(tripDays({ startDate: '2027-12-31', dayCount: 2 }).map((d) => d.short)).toEqual(['Dec 31', 'Jan 1'])
    expect(tripRange({ startDate: '2027-07-04', dayCount: 1 })).toBe('Jul 4')
    expect(departureLabel({ startDate: '2027-07-04', departureTime: '00:05' })).toBe('Sun Jul 4 · 12:05 AM')
    expect(normalizeTrip({ startDate: '2027-02-30', dayCount: 99, departureTime: '25:00', name: '  ' })).toEqual(DEFAULT_TRIP)
  })

  it('carries the duty tasks to the new days with nobody signed up', () => {
    const old = COTTAGE_DAYS.flatMap((d, i) => [slot(`prep_${d.short.replace(' ', '')}0`, d.short, 'prep', `Prep ${i}`, 'Ann')])
    const asMap = Object.fromEntries(old.map((x) => [x.id, x]))
    const to = (dayCount) => carryDutySlots(asMap, COTTAGE_DAYS, tripDays({ startDate: '2027-07-01', dayCount }))
    expect(to(4).map((x) => `${x.day}:${x.task}`)).toEqual(['Jul 1:Prep 0', 'Jul 2:Prep 1', 'Jul 3:Prep 2', 'Jul 4:Prep 3'])
    expect(to(6).map((x) => x.task)).toEqual(['Prep 0', 'Prep 1', 'Prep 2', 'Prep 2', 'Prep 2', 'Prep 3'])
    expect(to(2).map((x) => x.task)).toEqual(['Prep 0', 'Prep 3'])
    expect(to(1).map((x) => x.task)).toEqual(['Prep 0'])
    expect(to(4)[0]).toEqual({ id: 'prep_Jul10', day: 'Jul 1', type: 'prep', task: 'Prep 0', claimedBy: null, claimedByName: '' })
    expect(carryDutySlots({}, COTTAGE_DAYS, tripDays(NEXT))).toEqual([])
    // a day that had no duties still has none
    const ends = { a: slot('a', 'Nov 26', 'prep', 'Unpack'), b: slot('b', 'Nov 29', 'cleanup', 'Sweep') }
    expect(carryDutySlots(ends, COTTAGE_DAYS, tripDays({ startDate: '2027-07-01', dayCount: 4 })).map((x) => `${x.day}:${x.task}`)).toEqual(['Jul 1:Unpack', 'Jul 4:Sweep'])
  })
})

describe('archiving and starting a new trip', () => {
  it('copies everything about the old trip into the archive, with who attended', async () => {
    const before = world()
    await run()
    for (const col of ['games', 'food', 'supplies', 'voyageMenu', 'deckHands', 'receipts', 'itinerary', 'suspectScores', 'missionClaims', 'missionProofs', 'settings']) {
      for (const [id, data] of Object.entries(before[col])) expect(item(col, id)).toEqual(data)
    }
    expect(store.tripArchive[OLD]).toMatchObject({ name: 'Cottage Con 2026', startDate: '2026-11-26', address: '1 Old Road', status: 'complete', archivedBy: 'me',
      attendees: [{ id: 'me', name: 'Mia' }, { id: 'ann', name: 'Ann' }] })
    // crew: what matters about the trip, never sign-in history, tokens or oversized pictures
    expect(item('users', 'me')).toEqual({ id: 'me', name: 'Mia', crewRank: 'Captain', deposit: true, narrativeRole: 'smuggler', gamesPlayed: ['Azul'] })
    expect(item('users', 'ann').picture).toBeUndefined()
    expect(JSON.stringify(store.tripArchiveItems)).not.toContain('secret-token')
  })

  it('clears the trip but keeps accounts, ranks, admins, the duty tasks and cottage details', async () => {
    await run()
    for (const col of ['games', 'food', 'supplies', 'voyageMenu', 'receipts', 'itinerary', 'suspectScores', 'missionClaims', 'missionProofs']) expect(store[col]).toEqual({})
    expect(Object.keys(store.users)).toEqual(['me', 'ann', 'ben'])
    expect(store.users.me).toMatchObject({ isAdmin: true, crewRank: 'Captain', fcmToken: 'secret-token', onboarded: true, deposit: false, narrativeRole: null, gamesPlayed: [] })
    expect(Object.values(store.deckHands).map((x) => `${x.day}|${x.type}|${x.task}|${x.claimedBy}`).sort()).toEqual([
      'Nov 25|prep|Grocery run|null', 'Nov 25|prep|Unpack & set up|null', 'Nov 28|cleanup|Final sweep|null'])
    expect(store.settings).toEqual({
      trip: NEXT,
      itinMeta: { checkIn: '4 PM', checkInDay: 'Thursday Nov 25', checkOut: '10 AM', checkOutDay: 'Sunday Nov 28', parkingNote: 'Park by the barn', address: '2 New Road' },
    })
    expect(store.bggIndex.current).toBeDefined() // not trip data
  })

  it('removes nothing until the whole archive is written, and writes the new duties before dropping the old', async () => {
    await run()
    const firstDelete = log.findIndex(([op]) => op === 'delete')
    const lastItem = log.findLastIndex(([, col]) => col === 'tripArchiveItems')
    const summary = log.findIndex(([, col]) => col === 'tripArchive')
    expect(lastItem).toBeLessThan(summary)
    expect(summary).toBeLessThan(firstDelete)
    expect(log.findIndex(([op, col]) => op === 'set' && col === 'deckHands')).toBeLessThan(log.findIndex(([op, col]) => op === 'delete' && col === 'deckHands'))
    expect(log.findIndex(([, col, id]) => col === 'settings' && id === 'trip')).toBe(log.length - 2) // then only "complete"
  })

  it('leaves everything in place when the archive cannot be written', async () => {
    failOn = (op, col, id) => col === 'tripArchiveItems' && id.includes('__receipts__')
    await expect(run()).rejects.toMatchObject({ phase: 'archive' })
    expect(log.filter(([op, col]) => op === 'delete' || col !== 'tripArchiveItems')).toEqual([])
    expect(store.games.g1).toBeDefined()
    expect(store.settings.trip).toBeUndefined()
  })

  it('leaves everything in place when the server cannot be read', async () => {
    getDocsFromServer.mockImplementation(async () => { throw new Error('offline') })
    await expect(run()).rejects.toMatchObject({ phase: 'archive' })
    expect(log).toEqual([])
  })

  it('can be run again after failing part way, without overwriting the archive with half-cleared data', async () => {
    failOn = (op, col) => op === 'delete' && col === 'receipts'
    await expect(run()).rejects.toMatchObject({ phase: 'clear' })
    expect(store.tripArchive[OLD].status).toBe('archived')
    expect(store.settings.trip).toBeUndefined() // still the old trip
    failOn = null
    colOf('games').late = { id: 'late', name: 'Added in between' }
    await run({ attendeeIds: ['me', 'ann'], now: 2000 })

    expect(item('games', 'g1')).toBeDefined()
    expect(item('games', 'late')).toMatchObject({ name: 'Added in between' })
    expect(item('users', 'me')).toMatchObject({ deposit: true, narrativeRole: 'smuggler', gamesPlayed: ['Azul'] }) // not the reset values
    expect(item('settings', 'itinMeta').address).toBe('1 Old Road')
    expect(item('deckHands', 'prep_Nov260').claimedByName).toBe('Ann')
    expect(Object.keys(store.tripArchiveItems).filter((k) => k.includes('__deckHands__'))).toHaveLength(3)
    expect(store.tripArchive[OLD]).toMatchObject({ status: 'complete', address: '1 Old Road' })
    expect(store.receipts).toEqual({})
    expect(store.games).toEqual({})
    expect(Object.values(store.deckHands).map((x) => x.day).sort()).toEqual(['Nov 25', 'Nov 25', 'Nov 28'])
    expect(store.settings.itinMeta).toMatchObject({ checkIn: '4 PM', parkingNote: 'Park by the barn' })
    expect(store.settings.trip).toEqual(NEXT)
  })

  it('keeps the archived values when only the very last step failed', async () => {
    failOn = (op, col, id) => col === 'settings' && id === 'trip' // crew and cottage details are already reset by then
    await expect(run()).rejects.toMatchObject({ phase: 'clear' })
    expect(store.users.me.deposit).toBe(false)
    expect(store.settings.itinMeta.address).toBe('2 New Road')
    failOn = null
    await run({ now: 2000 })
    expect(item('users', 'me')).toMatchObject({ deposit: true, narrativeRole: 'smuggler', gamesPlayed: ['Azul'] })
    expect(item('settings', 'itinMeta').address).toBe('1 Old Road')
    expect(item('games', 'g1')).toBeDefined()
    expect(store.settings.trip).toEqual(NEXT)
    expect(Object.keys(store.deckHands)).toHaveLength(3)
  })

  it('keeps each trip\'s archive separate and reads them back, newest first', async () => {
    await run()
    colOf('games').g2 = { id: 'g2', name: 'Brass' }
    await run({ current: NEXT, next: { ...NEXT, id: 'trip-2028', startDate: '2028-11-23' }, now: 3000 })
    expect((await fetchTripArchives()).map((t) => t.name)).toEqual(['Cottage Con 2027', 'Cottage Con 2026'])
    expect((await fetchTripArchive(OLD)).games.map((g) => g.name)).toEqual(['Azul'])
    expect((await fetchTripArchive(NEXT.id)).games.map((g) => g.name)).toEqual(['Brass'])
  })
})

describe('screens follow the current trip', () => {
  const ctx = { trip: NEXT, itinerary: {}, itinMeta: {}, deckHands: {}, users: {}, authUser: { uid: 'me' }, profile: {} }

  it('shows the new dates and cottage on the Itinerary', () => {
    render(<Itinerary ctx={ctx} />)
    expect(screen.getByText('Red Lodge · Nov 25–28, 2027')).toBeInTheDocument()
    expect(screen.getByText('The Red Lodge')).toBeInTheDocument()
    expect(screen.getByText('Thursday, Nov 25')).toBeInTheDocument()
    expect(screen.queryByText(/Nov 26–29/)).not.toBeInTheDocument()
  })

  it('offers the new days on Deck Hands', () => {
    const deckHands = { a: slot('a', 'Nov 25', 'prep', 'Grocery run'), b: slot('b', 'Nov 27', 'cleanup', 'Sweep') }
    render(<DeckHands ctx={{ ...ctx, deckHands, doInitDeckHands: vi.fn() }} />)
    expect(screen.getByRole('button', { name: /Nov 25/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Nov 27/ })).toBeInTheDocument()
    expect(screen.getByText('Grocery run')).toBeInTheDocument()
  })

  it('starts the suspect board afresh, keeping the first trip\'s notes where they were', () => {
    localStorage.setItem('cc-role-guesses:me', JSON.stringify({ ann: 'smuggler' }))
    const users = { me: { name: 'Mia' }, ann: { name: 'Ann' } }
    const { unmount } = render(<RoleGuessBoard uid="me" users={users} tripId={DEFAULT_TRIP.id} />)
    expect(screen.getByRole('combobox').value).toBe('smuggler')
    unmount()
    render(<RoleGuessBoard uid="me" users={users} tripId={NEXT.id} />)
    expect(screen.getByRole('combobox').value).toBe('')
    localStorage.clear()
  })

  it('does not let a signed-in player\'s stale profile bring back last trip\'s games played', () => {
    const profile = { id: 'me', gamesPlayed: ['Azul'] }
    expect(syncLiveProfileFields(profile, { gamesPlayed: [] }).gamesPlayed).toEqual([])
    expect(syncLiveProfileFields(profile, { gamesPlayed: ['Azul'] })).toBe(profile) // unchanged: no needless update
  })
})

// ── Engine Room → Trips, in the whole app ──
const me = { uid: 'me', email: 'mia@example.com', emailVerified: true, displayName: 'Mia' }
const listenerFor = (name) => onSnapshot.mock.calls.find(([ref]) => ref.name === name)?.find((a) => typeof a === 'function')

async function openTrips() {
  onAuthStateChanged.mockImplementation((_a, cb) => { cb(me); return () => {} })
  getDoc.mockResolvedValue({ exists: () => true, data: () => ({ ...store.users.me, loginHistory: [] }) })
  render(<App />)
  await vi.waitFor(() => expect(listenerFor('users')).toBeTypeOf('function'))
  await screen.findByRole('navigation', { name: 'Main' })
  for (const name of ['users', 'settings', 'deckHands']) act(() => listenerFor(name)(snap(store[name])))
  const user = userEvent.setup()
  await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: 'Engine Room' }))
  await user.click(await screen.findByRole('button', { name: /🧭 Trips/ }))
  return user
}
const startButton = () => screen.getByRole('button', { name: /Archive and start new trip/ })
async function fillIn(user) {
  const { fireEvent } = await import('@testing-library/react')
  fireEvent.change(screen.getByLabelText('First day'), { target: { value: '2027-11-25' } })
  await user.clear(screen.getByLabelText('Cottage name'))
  await user.type(screen.getByLabelText('Cottage name'), 'The Red Lodge')
}

describe('Engine Room → Trips', () => {
  it('needs a date, two confirmations and the word ARCHIVE', async () => {
    const user = await openTrips()
    expect(screen.getByText(/Current trip:/)).toHaveTextContent('Cottage Con 2026 · The Yellow Cottage · Nov 26–29, 2026')
    expect(startButton()).toBeDisabled()
    await fillIn(user)
    expect(screen.getByLabelText('Cottage address')).toHaveValue('1 Old Road') // carried over
    await user.click(startButton())
    expect(screen.getByRole('alertdialog', { name: 'Confirm new trip' })).toHaveTextContent('Nov 25–28, 2027')
    await user.click(screen.getByRole('button', { name: 'Yes, continue' }))
    const final = screen.getByRole('button', { name: 'Archive and start' })
    expect(final).toBeDisabled()
    await user.type(screen.getByLabelText('Type ARCHIVE to confirm'), 'archiv')
    expect(final).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(store.tripArchive?.[OLD]).toBeUndefined()
    expect(store.games.g1).toBeDefined()
  })

  it('archives with the ticked attendees and starts the new trip, then shows the old one read-only', async () => {
    const user = await openTrips()
    await fillIn(user)
    await user.click(screen.getByRole('checkbox', { name: 'Attended: Ben' })) // Ben did not come
    expect(screen.getByText(/Who attended Cottage Con 2026\? \(2 of 3\)/)).toBeInTheDocument()
    await user.click(startButton())
    await user.click(screen.getByRole('button', { name: 'Yes, continue' }))
    await user.type(screen.getByLabelText('Type ARCHIVE to confirm'), 'ARCHIVE')
    await user.click(screen.getByRole('button', { name: 'Archive and start' }))
    expect(await screen.findByText(/New trip started/)).toBeInTheDocument()
    expect(store.tripArchive[OLD].attendees.map((a) => a.name)).toEqual(['Ann', 'Mia'])
    expect(store.settings.trip).toMatchObject({ name: 'Cottage Con 2027', place: 'The Red Lodge', startDate: '2027-11-25', dayCount: 4 })
    expect(store.settings.trip.id).not.toBe(OLD)

    act(() => listenerFor('settings')(snap(store.settings)))
    expect(screen.getByText(/Current trip:/)).toHaveTextContent('Cottage Con 2027 · The Red Lodge · Nov 25–28, 2027')
    await user.click(await screen.findByRole('button', { name: 'View Cottage Con 2026' }))
    expect(await screen.findByText('Attended (2)')).toBeInTheDocument()
    expect(screen.getByText('Mia · Captain · deposit paid · Aether Smuggler · played Azul')).toBeInTheDocument()
    expect(screen.getByText('Azul — Ann · 1 votes')).toBeInTheDocument()
    expect(screen.getByText('Chili — Ben')).toBeInTheDocument()
    expect(screen.getByText('Nov 26 · Prep · Grocery run — Ann')).toBeInTheDocument()
    expect(screen.getByText(/Groceries/)).toBeInTheDocument()
    expect(screen.getByText('1 Old Road')).toBeInTheDocument()
  })

  it('says nothing was removed when the archive fails', async () => {
    const user = await openTrips()
    await fillIn(user)
    failOn = (op, col) => col === 'tripArchiveItems'
    await user.click(startButton())
    await user.click(screen.getByRole('button', { name: 'Yes, continue' }))
    await user.type(screen.getByLabelText('Type ARCHIVE to confirm'), 'ARCHIVE')
    await user.click(screen.getByRole('button', { name: 'Archive and start' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('nothing was removed')
    expect(store.games.g1).toBeDefined()
  })

  it('is refused to someone who is not an admin, even while nobody is', async () => {
    store.users.me.isAdmin = false
    await openTrips()
    expect(screen.getByText(/Only an admin can manage trips/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Archive and start new trip/ })).not.toBeInTheDocument()
  })
})
