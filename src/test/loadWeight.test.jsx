import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, act, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { updateDoc, setDoc, getDoc, onSnapshot, query, where } from 'firebase/firestore'
import { onAuthStateChanged } from 'firebase/auth'
import App, { shrinkProfilePhoto, PROFILE_PHOTO_DIM, PROFILE_PHOTO_MAX_CHARS } from '../App.jsx'

vi.setConfig({ testTimeout: 20000 })

// What the app downloads on every load: profile pictures are kept small, the notification history isn't fetched, and
// Deck Hands hears the server's confirmation even when the data didn't change.

const BIG = 'data:image/png;base64,' + 'A'.repeat(PROFILE_PHOTO_MAX_CHARS + 1000)
const SMALL = 'data:image/jpeg;base64,SMALL'

describe('shrinkProfilePhoto', () => {
  it('shrinks a large data-URL picture to avatar size', async () => {
    const compress = vi.fn(async () => SMALL)
    expect(await shrinkProfilePhoto(BIG, compress)).toBe(SMALL)
    expect(compress).toHaveBeenCalledWith(BIG, PROFILE_PHOTO_DIM, expect.any(Number))
  })

  it('leaves small pictures, web links and missing pictures alone', async () => {
    const compress = vi.fn(async () => SMALL)
    const small = 'data:image/png;base64,' + 'A'.repeat(100)
    expect(await shrinkProfilePhoto(small, compress)).toBe(small)
    expect(await shrinkProfilePhoto('https://example.com/' + 'a'.repeat(PROFILE_PHOTO_MAX_CHARS), compress)).toMatch(/^https:/)
    expect(await shrinkProfilePhoto('', compress)).toBe('')
    expect(await shrinkProfilePhoto(undefined, compress)).toBeUndefined()
    expect(compress).not.toHaveBeenCalled()
  })

  it('keeps the original when shrinking fails, does not help or takes too long', async () => {
    expect(await shrinkProfilePhoto(BIG, async () => { throw new Error('bad image') })).toBe(BIG)
    expect(await shrinkProfilePhoto(BIG, async () => BIG + 'more')).toBe(BIG)
    expect(await shrinkProfilePhoto(BIG, async () => 'not an image')).toBe(BIG)
    expect(await shrinkProfilePhoto(BIG, () => new Promise(() => {}), 20)).toBe(BIG) // the image never loads
  })
})

// --- whole app ---
const me = { uid: 'me', email: 'mia@example.com', emailVerified: true, displayName: 'Mia' }
const profile = (over = {}) => ({ id: 'me', name: 'Mia', email: 'mia@example.com', onboarded: true, crewRank: 'Enlisted', loginHistory: [], ...over })
const snapshot = (docs, metadata) => ({ forEach: (fn) => Object.entries(docs).forEach(([id, data]) => fn({ id, data: () => data })), docChanges: () => [], metadata })
const callFor = (name) => onSnapshot.mock.calls.find(([ref]) => ref.name === name)
const listenerFor = (name) => callFor(name)?.find((a) => typeof a === 'function')
const pictureWrites = () => [...setDoc.mock.calls, ...updateDoc.mock.calls].filter(([ref, data]) => ref.col === 'users' && ref.id === 'me' && 'picture' in data)

async function openApp(over = {}) {
  onAuthStateChanged.mockImplementation((_a, cb) => { cb(me); return () => {} })
  getDoc.mockResolvedValue({ exists: () => true, data: () => profile(over) })
  const view = render(<App />)
  await screen.findByRole('navigation', { name: 'Main' })
  await vi.waitFor(() => expect(listenerFor('deckHands')).toBeTypeOf('function'))
  return { ...view, user: userEvent.setup() }
}

// jsdom can't decode images or draw on a canvas: stand in for both so the real compressImage runs
let realGetContext, realToDataURL
beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  setDoc.mockClear()
  vi.stubGlobal('Image', class { set src(_v) { setTimeout(() => { this.width = 1600; this.height = 1200; this.onload?.() }, 0) } })
  realGetContext = HTMLCanvasElement.prototype.getContext
  realToDataURL = HTMLCanvasElement.prototype.toDataURL
  HTMLCanvasElement.prototype.getContext = function () { return { drawImage: () => {} } }
  HTMLCanvasElement.prototype.toDataURL = function () { return `data:image/jpeg;base64,SMALL-${this.width}x${this.height}` }
})
afterEach(() => {
  vi.unstubAllGlobals()
  HTMLCanvasElement.prototype.getContext = realGetContext
  HTMLCanvasElement.prototype.toDataURL = realToDataURL
})

describe('profile pictures', () => {
  it('shrinks your own old full-size picture when you sign in, writing only the picture', async () => {
    await openApp({ picture: BIG })
    await vi.waitFor(() => expect(pictureWrites().some(([, d]) => Object.keys(d).length === 1)).toBe(true))
    const [, data] = pictureWrites().find(([, d]) => Object.keys(d).length === 1)
    expect(data).toEqual({ picture: 'data:image/jpeg;base64,SMALL-256x192' }) // 1600x1200 scaled to fit 256
  })

  it('leaves a picture that is already small alone', async () => {
    await openApp({ picture: 'data:image/jpeg;base64,tiny' })
    await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
    expect(pictureWrites().filter(([, d]) => Object.keys(d).length === 1)).toEqual([])
  })

  it('shrinks a newly chosen picture when the Personal Log is saved', async () => {
    const { user, container } = await openApp()
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('button', { name: 'Personal Log' })[0])
    await user.click(await screen.findByText(/Click to change portrait/).then((hint) => hint.previousElementSibling))
    const input = container.querySelector('input[type=file]')
    fireEvent.change(input, { target: { files: [new File(['x'.repeat(100000)], 'me.png', { type: 'image/png' })] } })
    await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
    setDoc.mockClear()
    updateDoc.mockClear()
    await user.click(screen.getByRole('button', { name: /Update Ship's Log/ }))
    await vi.waitFor(() => expect(pictureWrites()).toHaveLength(1))
    expect(pictureWrites()[0][1]).toEqual({ picture: 'data:image/jpeg;base64,SMALL-256x192' }) // only what changed
  })
})

describe('Deck Hands loading', () => {
  it('asks to hear the server confirming the duty list even when nothing changed', async () => {
    await openApp()
    expect(callFor('deckHands')[1]).toEqual({ includeMetadataChanges: true })
  })

  it('leaves the loading spinner once the server confirms a list that first came from the cache', async () => {
    window.history.replaceState(null, '', '#/deckhands')
    await openApp()
    const slot = { id: 'prep_Nov260', day: 'Nov 26', type: 'prep', task: 'Grocery run', claimedBy: 'ann', claimedByName: 'Ann' }
    act(() => listenerFor('deckHands')(snapshot({ [slot.id]: slot }, { fromCache: true })))
    expect(screen.getByText('Loading the roster…')).toBeInTheDocument()
    act(() => listenerFor('settings')(snapshot({}, { fromCache: false })))
    act(() => listenerFor('deckHands')(snapshot({ [slot.id]: slot }, { fromCache: false }))) // metadata-only change
    expect(await screen.findByText('Ann')).toBeInTheDocument()
  })
})

describe('notifications', () => {
  it('only listens for recent notifications instead of downloading the whole history', async () => {
    const before = Date.now()
    await openApp()
    expect(callFor('notifications')).toBeTruthy()
    expect(query).toHaveBeenCalledWith(expect.objectContaining({ name: 'notifications' }), expect.objectContaining({ field: 'createdAt', op: '>=' }))
    const [, , since] = where.mock.calls.find(([field]) => field === 'createdAt')
    expect(since).toBeLessThanOrEqual(before)
    expect(since).toBeGreaterThanOrEqual(before - 15 * 60 * 1000)
    expect(since).toBeLessThan(before - 60 * 1000) // a margin for devices whose clocks disagree
  })
})
