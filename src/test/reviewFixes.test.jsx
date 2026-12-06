import React, { useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, act, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setDoc, updateDoc, getDoc, getDocs, onSnapshot, query, runTransaction } from 'firebase/firestore'
import { onAuthStateChanged, createUserWithEmailAndPassword, signOut } from 'firebase/auth'
import App, { Manifest, GameChest, DeckHands, CrewAssistant, chatHistory, fetchTripArchive, resetBggMatcher } from '../App.jsx'

vi.setConfig({ testTimeout: 20000 })

// Regressions for the problems found in the code review.

const me = { uid: 'me', email: 'mia@example.com', emailVerified: true, displayName: 'Mia' }
const profile = (over = {}) => ({ id: 'me', name: 'Mia', email: 'mia@example.com', onboarded: true, crewRank: 'Enlisted', isAdmin: true, loginHistory: [], ...over })
const snapshot = (docs) => ({ forEach: (fn) => Object.entries(docs).forEach(([id, data]) => fn({ id, data: () => data })), docChanges: () => [], metadata: { fromCache: false } })
const callFor = (name) => onSnapshot.mock.calls.findLast(([ref]) => ref.name === name)
const send = (name, docs) => act(() => { callFor(name).find((a) => typeof a === 'function')(snapshot(docs)) })
const fail = (name) => act(() => { callFor(name).filter((a) => typeof a === 'function')[1](new Error('permission-denied')) })
const written = (mock, col) => mock.mock.calls.filter(([ref]) => ref.col === col).map(([ref, data]) => [ref.id, data])

beforeEach(() => {
  for (const m of [setDoc, updateDoc, getDoc, getDocs, onSnapshot, runTransaction, createUserWithEmailAndPassword, signOut]) m.mockClear()
  getDoc.mockResolvedValue({ exists: () => false, data: () => ({}) })
  updateDoc.mockImplementation(async () => {})
  setDoc.mockImplementation(async () => {})
  query.mockImplementation((ref) => ref)
  resetBggMatcher()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

async function openApp(over = {}) {
  onAuthStateChanged.mockImplementation((_a, cb) => { cb(me); return () => {} })
  getDoc.mockResolvedValue({ exists: () => true, data: () => profile(over) })
  const view = render(<App />)
  await screen.findByRole('navigation', { name: 'Main' })
  await waitFor(() => expect(callFor('settings')).toBeTruthy())
  send('settings', {})
  send('users', { me: profile(over), ann: profile({ id: 'ann', name: 'Ann', isAdmin: false }) })
  return { ...view, user: userEvent.setup() }
}
const goTo = (user, tab) => user.click(within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('button', { name: tab })[0])

describe('signing in', () => {
  it('says so, with a way out, when the profile cannot be read', async () => {
    onAuthStateChanged.mockImplementation((_a, cb) => { cb(me); return () => {} })
    getDoc.mockRejectedValue(new Error('client is offline'))
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load your profile")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(signOut).toHaveBeenCalled()
  })

  it('writes only the sign-in details, not the whole user document', async () => {
    await openApp({ picture: 'data:image/png;base64,abc' })
    const [[, data]] = written(setDoc, 'users')
    expect(Object.keys(data).sort()).toEqual(['lastDevice', 'lastLogin', 'loginHistory'])
  })

  it('lets someone with an account but no crew entry set up again', async () => {
    onAuthStateChanged.mockImplementation((_a, cb) => { cb(me); return () => {} })
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /Set Sail/ }))
    await waitFor(() => expect(written(setDoc, 'users')).toHaveLength(1))
    expect(written(setDoc, 'users')[0]).toEqual(['me', expect.objectContaining({ name: 'Mia', email: 'mia@example.com', onboarded: false })])
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled() // the account is already there
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  })
})

describe('live data', () => {
  it('says which information could not be loaded', async () => {
    await openApp()
    expect(screen.queryByText(/couldn't be loaded/)).toBeNull()
    fail('receipts')
    fail('food')
    expect(screen.getByRole('alert')).toHaveTextContent("couldn't be loaded (receipts, food)")
  })

  it('changes only your own vote, so votes cast together are all kept', async () => {
    const { user } = await openApp()
    send('games', { g: { id: 'g', name: 'Azul', ownerId: 'ann', likes: ['bo'] } })
    await goTo(user, 'Cargo Hold')
    await user.click(await screen.findByTitle('❤️ Vote for this game'))
    expect(written(updateDoc, 'games')).toEqual([['g', { likes: { arrayUnion: ['me'] } }]])
    send('games', { g: { id: 'g', name: 'Azul', ownerId: 'ann', likes: ['bo', 'me'] } })
    await user.click(screen.getByTitle('❤️ Vote for this game'))
    expect(written(updateDoc, 'games').at(-1)).toEqual(['g', { likes: { arrayRemove: ['me'] } }])
    expect(written(setDoc, 'games')).toEqual([])
  })

  const slot = (over = {}) => ({ id: 's', day: 'Nov 26', type: 'prep', task: 'Grocery run', claimedBy: null, claimedByName: '', ...over })
  const server = (data) => getDoc.mockResolvedValue({ exists: () => true, data: () => data })

  it('signs you up only if the duty is still free on the server', async () => {
    const { user } = await openApp()
    send('deckHands', { s: slot() })
    await goTo(user, 'Deck Hands')
    server(slot({ claimedBy: 'ann', claimedByName: 'Ann' })) // taken a moment ago
    await user.click(await screen.findByRole('button', { name: 'Sign Up' }))
    expect(await screen.findByText('Someone else just took that one.')).toBeInTheDocument()
    expect(written(updateDoc, 'deckHands')).toEqual([])

    server(slot())
    await user.click(screen.getByRole('button', { name: 'Sign Up' }))
    await waitFor(() => expect(written(updateDoc, 'deckHands')).toEqual([['s', { claimedBy: 'me', claimedByName: 'Mia' }]]))
  })

  it("does not drop a duty that is no longer yours", async () => {
    const { user } = await openApp()
    send('deckHands', { s: slot({ claimedBy: 'me', claimedByName: 'Mia' }) })
    await goTo(user, 'Deck Hands')
    server(slot({ claimedBy: 'ann', claimedByName: 'Ann' }))
    await user.click(await screen.findByRole('button', { name: 'Drop' }))
    await waitFor(() => expect(runTransaction).toHaveBeenCalled())
    expect(written(updateDoc, 'deckHands')).toEqual([])
  })
})

describe('Deck Hands set-up', () => {
  it('stops spinning and offers another try when it fails', async () => {
    const doInitDeckHands = vi.fn(async () => { throw new Error('denied') })
    const ctx = { deckHands: {}, users: {}, authUser: { uid: 'me' }, profile: {}, doInitDeckHands }
    render(<DeckHands ctx={ctx} />)
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't set up the sign-up list")
    expect(doInitDeckHands).toHaveBeenCalledTimes(1) // no retry loop
    doInitDeckHands.mockImplementation(async () => {})
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(doInitDeckHands).toHaveBeenCalledTimes(2))
  })
})

describe('receipts', () => {
  let realGetContext, realToDataURL, saved, doSave
  const reply = (text) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) })))
  beforeEach(() => {
    vi.stubGlobal('Image', class { set src(_v) { setTimeout(() => { this.width = 800; this.height = 600; this.onload?.() }, 0) } })
    realGetContext = HTMLCanvasElement.prototype.getContext
    realToDataURL = HTMLCanvasElement.prototype.toDataURL
    HTMLCanvasElement.prototype.getContext = () => ({ drawImage: () => {} })
    HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,NEW'
    reply('AMOUNT: 72.50 DESC: Scanned words')
    saved = []
    doSave = vi.fn(async (r) => { saved.push(r) })
    window.scrollTo = vi.fn()
  })
  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = realGetContext
    HTMLCanvasElement.prototype.toDataURL = realToDataURL
  })

  const old = { id: 'r1', desc: 'Groceries', amount: '120.00', image: 'data:image/jpeg;base64,OLD', ownerId: 'me', createdAt: 1 }
  const show = (receipts = {}) => render(<Manifest ctx={{ receipts, users: {}, authUser: { uid: 'me' }, profile: { name: 'Mia' }, doSaveReceipt: doSave, doDelReceipt: vi.fn(), showToast: vi.fn() }} />)
  const choose = (container) => fireEvent.change(container.querySelectorAll('input[type=file]')[1], { target: { files: [new File(['x'], 'r.jpg', { type: 'image/jpeg' })] } })

  it('keeps what you typed and lets the scan fill only the blanks', async () => {
    const { container } = show()
    await userEvent.type(screen.getByPlaceholderText('e.g. 42.50'), '84.15')
    choose(container)
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]).toMatchObject({ amount: '84.15', desc: 'Scanned words' })
  })

  it('uses the scan when nothing was typed', async () => {
    const { container } = show()
    choose(container)
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]).toMatchObject({ amount: '72.50', desc: 'Scanned words' })
  })

  it('replaces the photo of the receipt being edited instead of adding a second one', async () => {
    const { container } = show({ r1: old })
    await userEvent.click(screen.getByTitle('Edit'))
    choose(container)
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]).toMatchObject({ id: 'r1', desc: 'Groceries', amount: '120.00', image: 'data:image/jpeg;base64,NEW', ownerId: 'me', createdAt: 1 })
    expect(fetch).not.toHaveBeenCalled() // no paid scan for a replacement
  })

  it('says so and frees the buttons when saving fails', async () => {
    doSave.mockImplementation(async () => { throw new Error('too large') })
    const { container } = show()
    choose(container)
    expect(await screen.findByText(/Couldn't save that receipt/)).toBeInTheDocument()
    expect(screen.getByTitle('Take a photo')).toBeEnabled()
  })

  it('refuses a photo too big for the database', async () => {
    HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,' + 'A'.repeat(950000)
    const { container } = show()
    choose(container)
    expect(await screen.findByText(/Couldn't shrink that photo/)).toBeInTheDocument()
    expect(doSave).not.toHaveBeenCalled()
  })
})

describe('late BoardGameGeek answers', () => {
  let answers, saved
  beforeEach(() => {
    answers = []
    saved = []
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => answers.push((name) => resolve({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: `NAME: ${name}\nMINP: 2\nMAXP: 4\nBGG_ID: 5` }] } }] }) })))))
  })
  function Hold() {
    const [games] = useState({})
    return <GameChest ctx={{ games, users: {}, food: {}, authUser: { uid: 'me' }, profile: { gamesPlayed: [] }, doSaveGame: async (g) => { saved.push(g) }, showToast: () => {} }} />
  }
  const start = async () => {
    const user = userEvent.setup()
    render(<Hold />)
    await user.click(screen.getByRole('button', { name: /Load Cargo/ }))
    const name = screen.getByPlaceholderText('e.g. Wingspan')
    await user.type(name, 'Azul')
    return { user, name }
  }

  it('does not overwrite a name that has been changed since', async () => {
    const { user, name } = await start()
    await user.tab()
    await waitFor(() => expect(answers).toHaveLength(1))
    await user.clear(name)
    await user.type(name, 'Brass')
    await act(async () => { answers[0]('Azul') })
    expect(name).toHaveValue('Brass')
  })

  it('waits for the lookup when saved straight away', async () => {
    const { user } = await start()
    await user.click(screen.getByRole('button', { name: 'Load into Hold' }))
    // the click blurred the name box, which disables nothing yet: the save is waiting
    await waitFor(() => expect(answers).toHaveLength(1))
    expect(saved).toEqual([])
    await act(async () => { answers[0]('Azul') })
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]).toMatchObject({ name: 'Azul', minPlayers: '2', maxPlayers: '4' })
    expect(saved[0].bggUrl).toContain('/boardgame/5')
  })

  it('starts no lookup when the form is cancelled', async () => {
    const { user } = await start()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('the chat assistant', () => {
  const user_ = (text) => ({ role: 'user', text })
  const model = (text, more) => ({ role: 'model', text, ...more })

  it('sends back only recent exchanges that worked', () => {
    const messages = [{ role: 'model', welcome: true }, user_('a'), model('A'), user_('b'), model('⚠️ Rate limit', { error: true }), user_('c'), model('C')]
    expect(chatHistory(messages).map((m) => [m.role, m.parts[0].text])).toEqual([['user', 'a'], ['model', 'A'], ['user', 'c'], ['model', 'C']])
    const long = [{ role: 'model', welcome: true }, ...Array.from({ length: 20 }, (_, i) => [user_(`q${i}`), model(`a${i}`)]).flat()]
    const kept = chatHistory(long)
    expect(kept).toHaveLength(12)
    expect(kept[0]).toEqual({ role: 'user', parts: [{ text: 'q14' }] })
  })

  it('is told what each receipt was for', async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Aye.' }] } }] }) }))
    vi.stubGlobal('fetch', f)
    render(<CrewAssistant ctx={{ profile: { name: 'Mia' }, authUser: { uid: 'me' }, users: {}, games: {}, receipts: { r: { desc: 'Firewood', amount: '30' } } }} />)
    await userEvent.click(screen.getByRole('button', { name: 'Open crew assistant' }))
    await userEvent.type(screen.getByPlaceholderText(/Ask anything/), 'What did we buy?{Enter}')
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(JSON.parse(f.mock.calls.at(-1)[1].body).contents.at(-1).parts[0].text).toContain('$30 — Firewood')
  })
})

describe('opening a past trip', () => {
  it('does not download proof photos or scores', async () => {
    const asked = []
    query.mockImplementation((ref, ...filters) => { asked.push(filters.find((f) => f.field === 'col')?.value); return ref })
    await fetchTripArchive('trip-x')
    expect(asked).toContain('games')
    expect(asked).toContain('missionClaims')
    expect(asked).not.toContain('missionProofs')
    expect(asked).not.toContain('suspectScores')
  })
})
