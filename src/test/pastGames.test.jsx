import React, { useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { getDocs, query } from 'firebase/firestore'
import { GameChest, DEFAULT_TRIP, applyLook, fetchMyPastGames, pastGameCopy } from '../App.jsx'

// Cargo Hold → From Past Trips: copy games you brought on earlier trips into this one.

const OLD = 'trip-2025-11-27-a', OLDER = 'trip-2024-11-28-b', NOW = DEFAULT_TRIP.id
const archived = (tripId, id, data, col = 'games') => ({ tripId, col, docId: id, data })
const game = (name, ownerId, more = {}) => ({ name, ownerId, likes: ['ann'], isRequest: false, ...more })

let items, summaries, asked
function useArchive() {
  asked = []
  query.mockImplementation((ref, ...filters) => ({ ...ref, filters }))
  getDocs.mockImplementation(async (ref) => {
    asked.push({ name: ref.name, filters: ref.filters })
    const all = ref.name === 'tripArchive' ? summaries : items
    if (all instanceof Error) throw all
    const at = (d, path) => path.split('.').reduce((o, k) => o?.[k], d)
    const hits = all.filter((d) => (ref.filters || []).every((f) => at(d, f.field) === f.value))
    return { forEach: (fn) => hits.forEach((d, i) => fn({ id: d.id || String(i), data: () => structuredClone(d) })) }
  })
}

beforeEach(() => {
  items = [
    archived(OLDER, 'a', game('Wingspan', 'me', { category: 'Light', minPlayers: '1', maxPlayers: '5' })),
    archived(OLD, 'b', game('wingspan!', 'me', { category: 'Medium', minPlayers: '2', maxPlayers: '5', bggUrl: 'https://bgg/266192', description: 'Birds' })),
    archived(OLDER, 'c', game('Azul', 'me')),
    archived(OLD, 'd', game('Brass', 'me')),
    archived(OLD, 'e', game('Root', 'ann')),
    archived(OLD, 'f', game('Gloomhaven', 'me', { isRequest: true })),
    archived(NOW, 'g', game('Half Archived', 'me')),
    archived(OLD, 'h', game('Chili', 'me'), 'food'),
  ]
  summaries = [
    { id: OLDER, name: 'Cottage Con 2024', startDate: '2024-11-28' },
    { id: OLD, name: 'Cottage Con 2025', startDate: '2025-11-27' },
  ]
  useArchive()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => applyLook('steampunk'))

describe('finding your past games', () => {
  it('asks only for your own games and returns each title once, as it was last', async () => {
    const list = await fetchMyPastGames('me', NOW)
    expect(asked[0]).toEqual({ name: 'tripArchiveItems', filters: [
      { field: 'col', op: '==', value: 'games' }, { field: 'data.ownerId', op: '==', value: 'me' },
    ] })
    expect(list.map((p) => p.game.name)).toEqual(['Azul', 'Brass', 'wingspan!'])
    expect(list[2]).toMatchObject({ tripName: 'Cottage Con 2025', game: { category: 'Medium' } })
    expect(list[0].tripName).toBe('Cottage Con 2024')
  })

  it('still works for someone who cannot read the trip summaries', async () => {
    summaries = new Error('permission-denied')
    const list = await fetchMyPastGames('me', NOW)
    expect(list.map((p) => p.game.name)).toEqual(['Azul', 'Brass', 'wingspan!'])
    expect(list.every((p) => p.tripName === '')).toBe(true)
  })

  it('keeps titles written without Latin letters apart', async () => {
    items = [archived(OLD, 'a', game('囲碁', 'me')), archived(OLD, 'b', game('将棋', 'me'))]
    expect(await fetchMyPastGames('me', NOW)).toHaveLength(2)
  })

  it('copies the details but not the votes, ids or request state', () => {
    expect(pastGameCopy({ id: 'old', ...game(' Azul ', 'ann', { category: 'Light' }), notes: 'x' }, 'me', 'new')).toEqual({
      id: 'new', name: 'Azul', bggUrl: '', minPlayers: '', maxPlayers: '', category: 'Light', description: '',
      ownerId: 'me', likes: [], isRequest: false,
    })
  })
})

let saved, toasts, failSave
function Hold({ start = {} }) {
  const [games, setGames] = useState(start)
  const ctx = {
    games, users: { me: { id: 'me', name: 'Mia Moss' }, ann: { id: 'ann', name: 'Ann Lee' } }, food: {},
    authUser: { uid: 'me' }, profile: { id: 'me', gamesPlayed: [] }, trip: DEFAULT_TRIP, isAdmin: false,
    doSaveGame: async (g) => {
      if (failSave) throw new Error('offline')
      saved.push(g)
      setGames((all) => ({ ...all, [g.id]: g }))
    },
    showToast: (m) => toasts.push(m),
  }
  return <GameChest ctx={ctx} />
}

describe('the From Past Trips panel', () => {
  beforeEach(() => { saved = []; toasts = []; failSave = false })
  const open = async (start) => {
    const user = userEvent.setup()
    render(<Hold start={start} />)
    await user.click(screen.getByRole('button', { name: /From Past Trips/ }))
    return user
  }
  const box = (name) => screen.findByRole('checkbox', { name: new RegExp(name, 'i') })

  it('reads nothing until it is opened', () => {
    render(<Hold />)
    expect(asked).toEqual([])
  })

  it('copies just the ticked games into this trip', async () => {
    const user = await open()
    expect(await box('wingspan')).not.toBeChecked()
    expect(screen.queryByRole('checkbox', { name: /Root|Gloomhaven|Chili|Half/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Load into Hold (0)' })).toBeDisabled()

    await user.click(await box('wingspan'))
    await user.click(screen.getByRole('button', { name: 'Load into Hold (1)' }))

    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ name: 'wingspan!', ownerId: 'me', likes: [], isRequest: false,
      category: 'Medium', minPlayers: '2', maxPlayers: '5', bggUrl: 'https://bgg/266192', description: 'Birds' })
    expect(saved[0].id).not.toBe('b')
    expect(toasts).toEqual(['Game loaded into the hold! 🎲'])
    // it is now in the hold, so it can't be copied twice
    expect(await box('wingspan')).toBeDisabled()
    expect(await box('wingspan')).toBeChecked()
  })

  it('can take them all at once', async () => {
    const user = await open()
    await box('Azul')
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    await user.click(screen.getByRole('button', { name: 'Load into Hold (3)' }))
    expect(saved.map((g) => g.name).sort()).toEqual(['Azul', 'Brass', 'wingspan!'])
    expect(new Set(saved.map((g) => g.id)).size).toBe(3)
    expect(toasts).toEqual(['3 games loaded into the hold! 🎲'])
    expect(screen.queryByRole('button', { name: /Load into Hold \(/ })).toBeNull()
  })

  it('marks what you have already added, and who else is bringing a title', async () => {
    const user = await open({
      x: { id: 'x', ...game('AZUL', 'me', { likes: [] }) },
      y: { id: 'y', ...game('Brass', 'ann', { likes: [] }) },
      z: { id: 'z', ...game('Wingspan', 'ann', { likes: [], isRequest: true }) },
    })
    const azul = await box('Azul')
    expect(azul).toBeDisabled()
    expect(azul.closest('label')).toHaveTextContent('Already in the hold')
    expect((await box('Brass')).closest('label')).toHaveTextContent('Ann is bringing it too')
    expect((await box('Brass'))).toBeEnabled()
    expect((await box('wingspan')).closest('label')).not.toHaveTextContent('bringing') // a request isn't bringing it
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    expect(screen.getByRole('button', { name: 'Load into Hold (2)' })).toBeEnabled()
  })

  it('says so when there is nothing from before', async () => {
    items = []
    await open()
    expect(await screen.findByText("You haven't added any games on a past trip yet.")).toBeInTheDocument()
  })

  it('offers another try when the archive cannot be read', async () => {
    const good = items
    items = new Error('permission-denied')
    const user = await open()
    expect(await screen.findByText(/Couldn't load your games from past trips/)).toBeInTheDocument()
    items = good
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await box('Azul')).toBeInTheDocument()
  })

  it('keeps the choice and says so when copying fails', async () => {
    const user = await open()
    await user.click(await box('Azul'))
    failSave = true
    await user.click(screen.getByRole('button', { name: 'Load into Hold (1)' }))
    expect(toasts[0]).toMatch(/Couldn't copy/)
    expect(screen.getByRole('button', { name: 'Load into Hold (1)' })).toBeEnabled()
  })

  it('closes when another form is opened', async () => {
    const user = await open()
    await box('Azul')
    await user.click(screen.getByRole('button', { name: /Request Game/ }))
    expect(screen.queryByText('Games from past trips')).toBeNull()
    await user.click(screen.getByRole('button', { name: /From Past Trips/ }))
    expect(screen.queryByText('📜 Request a Game')).toBeNull()
    await user.click(within((await box('Azul')).closest('div').parentElement).getByRole('button', { name: 'Close' }))
    expect(screen.queryByText('Games from past trips')).toBeNull()
  })

  it('speaks of the vault on a fantasy trip', async () => {
    applyLook('fantasy')
    await open({ x: { id: 'x', ...game('Azul', 'me', { likes: [] }) } })
    expect((await box('Azul')).closest('label')).toHaveTextContent('Already in the vault')
    expect(screen.getByRole('button', { name: 'Place in the Vault (0)' })).toBeInTheDocument()
  })
})
