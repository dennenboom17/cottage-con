import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { getDoc, getDocs, onSnapshot } from 'firebase/firestore'
import { onAuthStateChanged } from 'firebase/auth'
import App, { GameChest } from '../App.jsx'
import {
  STORIES, storyOf, NARRATIVE_ROLES, NARRATIVE_FACTIONS, DEFAULT_TRIP, normalizeTrip, requiredRoles,
  resolveWin, unachievableWin, evaluateClaim, submitMissionClaim, pickChatTip, buildLoreContext, fillRumors, victoryText, HUSS_TIP,
  CrewAssistant, OnboardingModal, NarrativeDossier, NarrativeManager, VictoryBanner, TeamStandings, TeamVictoryManager,
  ClaimsReview, TripManager, resetBggMatcher,
} from '../App.jsx'

const { steampunk, fantasy } = STORIES
const FANTASY_TRIP = { ...DEFAULT_TRIP, id: 'trip-f', theme: 'fantasy' }
// words that belong to the airship story and must not reach a player on a fantasy trip
const STEAM = /\b(admiralty|league|gearwrights?|free traders?|airships?|aether|boilers?|telegraph|skiff|cipher|voyage|aboard|vessel|constabulary|constable|foreman|gunsmith|steampunk|pirates?|automaton|clockwork|cogs?|engineer|stoker|commodore|aerodrome|pilot)\b/i

const roleText = (r) => [
  r.title, r.subtitle, r.cover, r.secret, r.suspectHint, ...r.objectives, ...r.tips,
  r.win.text, r.win.proofHint, ...(r.win.slots || []).flatMap((s) => [s.label, s.addText]),
].filter(Boolean)
const mk = (roles) => {
  const people = roles.map((r, i) => ({ id: `p${i}`, name: `Person ${i}`, narrativeRole: r }))
  return { people, users: Object.fromEntries(people.map((p) => [p.id, p])) }
}
const everyone = mk(Object.keys(NARRATIVE_ROLES))
const matchMedia = () => { window.matchMedia = vi.fn(() => ({ matches: false })) }

describe('choosing a story', () => {
  it('is steampunk unless the trip says otherwise', () => {
    expect(storyOf(undefined)).toBe(steampunk)
    expect(storyOf({})).toBe(steampunk)
    expect(storyOf({ theme: 'space-opera' })).toBe(steampunk)
    expect(storyOf({ theme: 'toString' })).toBe(steampunk)
    expect(storyOf({ theme: 'fantasy' })).toBe(fantasy)
    expect(normalizeTrip({}).theme).toBe('steampunk')
    expect(normalizeTrip({ theme: 'fantasy' }).theme).toBe('fantasy')
    expect(normalizeTrip({ theme: 'nonsense' }).theme).toBe('steampunk')
  })

  it('leaves the original story exactly where it was', () => {
    expect(steampunk.roles).toBe(NARRATIVE_ROLES)
    expect(steampunk.factions).toBe(NARRATIVE_FACTIONS)
  })
})

describe('the fantasy story', () => {
  it('has the agreed factions and titles', () => {
    expect(Object.values(fantasy.factions).map((f) => f.name)).toEqual(['The Gilded Crown', 'The Thornwood Covenant', "The Wayfarers' Guild"])
    expect(Object.fromEntries(Object.entries(fantasy.roles).map(([k, r]) => [k, r.title]))).toEqual({
      imperial_security: 'Lord Inquisitor', imperial_agent: 'Royal Spymaster', imperial_mole: 'Turncloak',
      imperial_arms_hunter: 'Master of the Armoury', imperial_smuggler_hunter: 'Gatewarden', fleet_commodore: 'Knight-Commander',
      admiralty_interrogator: 'Truthseer', ordnance_auditor: 'Keeper of the Ledgers',
      rebel_commander: 'Circle Elder', rebel_recruit: 'Runaway Squire', rebel_pilot: 'Gryphon Rider', rebel_spy: 'Palace Scribe',
      rebel_arms_buyer: 'Warband Quartermaster', rebel_black_market_agent: 'Covenant Forager', field_surgeon: 'Hedge Healer',
      telegraph_operator: 'Raven Keeper', boiler_saboteur: 'Wildfire Alchemist',
      smuggler: 'Relic Smuggler', arms_dealer: 'Rogue Smith', information_broker: 'Tavern Bard', thief_taker: 'Bounty Hunter',
      free_cities_consul: 'Envoy of the Free Holds',
    })
  })

  it('retells every role, with its own words, title and icon', () => {
    expect(Object.keys(fantasy.roles)).toEqual(Object.keys(NARRATIVE_ROLES))
    for (const [key, r] of Object.entries(fantasy.roles)) {
      const old = NARRATIVE_ROLES[key]
      expect(r.objectives, key).toHaveLength(4)
      expect(r.tips, key).toHaveLength(3)
      for (const t of roleText(r)) expect(typeof t === 'string' && t.length > 3, `${key}: ${t}`).toBe(true)
      // (a few short lines, such as "Everyone has a price", suit either story and are shared on purpose)
      for (const field of ['title', 'subtitle', 'cover', 'secret']) expect(r[field], `${key}.${field}`).not.toBe(old[field])
      expect(r.win.text, key).toBeTruthy()
    }
    for (const field of ['title', 'icon']) expect(new Set(Object.values(fantasy.roles).map((r) => r[field])).size, field).toBe(22)
  })

  it('plays exactly like the original: same sides, requirements and win mechanics', () => {
    const mechanics = ({ faction, requires, knowsFaction, win }) => ({
      faction, requires, knowsFaction, type: win.type, minShare: win.minShare,
      slots: win.slots?.map(({ label: _l, addText, ...rest }) => ({ ...rest, extra: !!addText })),
      numbered: /\{n\}/.test(win.text),
    })
    for (const key of Object.keys(NARRATIVE_ROLES)) {
      expect(mechanics(fantasy.roles[key]), key).toEqual(mechanics(NARRATIVE_ROLES[key]))
      expect(requiredRoles(key, fantasy.roles), key).toEqual(requiredRoles(key))
    }
  })

  it('has no airship words in any role, faction, lore, rumour, tour card or chat line', () => {
    const texts = [
      ...Object.values(fantasy.roles).flatMap(roleText),
      ...Object.values(fantasy.factions).flatMap((f) => [f.name, f.short]),
      ...Object.values(fantasy.factionLore), ...Object.values(fantasy.roleLore),
      ...fantasy.rumors, ...fantasy.rumorTemplates,
      ...Object.values(fantasy.sides), fantasy.traders, fantasy.edition, fantasy.fieldNote,
      ...Object.values(fantasy.tour.notes), fantasy.tour.welcome('Ann'), fantasy.tour.itinerary,
      fantasy.assistant.greeting('Ann'), fantasy.assistant.persona, fantasy.assistant.secrets, fantasy.assistant.flavour,
      fantasy.assistant.subtitle, fantasy.assistant.button,
    ]
    for (const t of texts) expect(t, t).not.toMatch(STEAM)
  })

  it('says every resolved win in its own words, scaled the same way, at any crew size', () => {
    const all = Object.keys(NARRATIVE_ROLES)
    for (const size of [4, 8, 12, 20]) {
      const crew = mk([...all, ...all].slice(0, size))
      for (const p of crew.people) {
        const a = resolveWin(p.narrativeRole, crew.people, p.id)
        const b = resolveWin(p.narrativeRole, crew.people, p.id, fantasy)
        expect(b.slots.map((s) => [s.role, s.faction]), p.narrativeRole).toEqual(a.slots.map((s) => [s.role, s.faction]))
        expect(b.required).toBe(a.required)
        for (const t of [b.text, ...b.slots.map((s) => s.label)]) {
          expect(t, `${p.narrativeRole} @${size}`).not.toMatch(STEAM)
          expect(t).not.toMatch(/[{}]|undefined/)
        }
      }
    }
  })

  it('adds the big-game witness and buyer in its own words', () => {
    const big = mk([...Object.keys(NARRATIVE_ROLES)])
    expect(resolveWin('rebel_arms_buyer', big.people, 'p0', fantasy).text).toContain('bring a fellow Covenant member along as a witness')
    expect(resolveWin('imperial_smuggler_hunter', big.people, 'p0', fantasy).text).toContain('also name the Covenant member')
  })

  it('names fantasy roles and sides when a win cannot be completed', () => {
    const crew = mk(['rebel_recruit'])
    expect(unachievableWin('rebel_recruit', crew.people, 'p0', fantasy)).toBe('no Circle Elder is assigned')
    const consul = mk(['free_cities_consul', 'imperial_agent', 'smuggler'])
    expect(unachievableWin('free_cities_consul', consul.people, 'p0', fantasy)).toBe('it needs 1 Covenant member but only 0 are assigned')
  })

  it('stores a claim in the words the player was asked in, judged the same way', async () => {
    const claim = await submitMissionClaim({ claimantId: 'p9', roleKey: 'rebel_recruit', picks: ['p8'], photo: 'data:x', users: everyone.users, claims: {}, story: fantasy })
    expect(claim.winText).toBe('Find and meet your Circle Elder.')
    expect(claim.slots).toEqual([{ role: 'rebel_commander', label: 'Your Circle Elder' }])
    expect(evaluateClaim('rebel_recruit', claim.picks, everyone.users, 'p9', claim.slots).ok).toBe(true)
  })
})

describe('fantasy tips, lore and rumours', () => {
  it('draws the closing tip from the asker’s own fantasy role', () => {
    expect(pickChatTip('rebel_pilot', () => 0, fantasy)).toBe(`Tip: ${HUSS_TIP}`)
    expect(pickChatTip('rebel_pilot', () => 0.999, fantasy)).toBe(`Tip: ${fantasy.roles.rebel_pilot.tips[2]}`)
  })

  it('gives the model fantasy lore and only the asker’s own briefing', () => {
    const text = buildLoreContext('rebel_spy', () => 0.5, ['Ben', 'Cora'], fantasy).join('\n')
    expect(text).toContain('Role: Palace Scribe of The Thornwood Covenant.')
    expect(text).toContain('Lord Inquisitor (Crown):')
    expect(text).not.toMatch(STEAM)
    for (const [key, r] of Object.entries(fantasy.roles)) if (key !== 'rebel_spy') expect(text, key).not.toContain(r.secret)
  })

  it('has lore for every role that repeats no private text', () => {
    expect(Object.keys(fantasy.roleLore).sort()).toEqual(Object.keys(NARRATIVE_ROLES).sort())
    expect(Object.keys(fantasy.factionLore).sort()).toEqual(Object.keys(NARRATIVE_FACTIONS).sort())
    for (const [key, lore] of Object.entries(fantasy.roleLore)) {
      const r = fantasy.roles[key]
      for (const secret of [r.secret, r.subtitle, r.suspectHint, ...r.objectives, ...r.tips]) expect(lore, key).not.toContain(secret)
    }
  })

  it('never writes a rumour that pairs a person with a role', () => {
    for (const t of fantasy.rumorTemplates) expect(/\{[ab]\}/.test(t) && /\{[rs]\}/.test(t), t).toBe(false)
    const out = fillRumors(['Ann', 'Ben', 'Cora'], () => 0.4, fantasy.rumorTemplates, fantasy.roles)
    expect(out).toHaveLength(fantasy.rumorTemplates.length)
    for (const r of out) expect(r).not.toMatch(/[{}]|undefined/)
  })
})

describe('what players see on a fantasy trip', () => {
  const dossierCtx = { authUser: { uid: 'p9' }, profile: everyone.users.p9, users: everyone.users, suspectScores: {}, missionClaims: {}, trip: FANTASY_TRIP }
  const outcome = {
    phase: 'open', winner: null, threshold: 0.65, endTime: null, ended: false, gameOver: false,
    standings: Object.fromEntries(Object.keys(NARRATIVE_FACTIONS).map((f) => [f, { members: 2, done: 0, share: 0, needed: 2, times: [] }])),
  }

  it('has a dossier, win condition, standings and suspect board in the fantasy story', async () => {
    render(<NarrativeDossier ctx={{ ...dossierCtx, teamOutcome: outcome }} />)
    const user = userEvent.setup()
    expect(document.body.textContent).toContain('The Thornwood Covenant')
    await user.click(screen.getByRole('button', { name: /open your dossier/i }))
    const text = document.body.textContent
    expect(text).toContain('Runaway Squire')
    expect(text).toContain('Find and meet your Circle Elder.')
    expect(text).toContain('A Whisper')
    expect(text).toContain('The Crown and the Covenant each win')
    expect(text).toContain('The Wayfarers win if the game ends')
    expect(screen.getByLabelText('Your Circle Elder')).toBeInTheDocument()
    expect(screen.getAllByRole('option', { name: /Gryphon Rider/ }).length).toBeGreaterThan(0)
    expect(text).not.toMatch(STEAM)
  })

  it('waits for the trip before telling the role in either voice', () => {
    render(<NarrativeDossier ctx={{ ...dossierCtx, tripLoaded: false }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Opening your dossier')
    expect(screen.queryByRole('button', { name: /open your dossier/i })).not.toBeInTheDocument()
  })

  it('announces the winner by their fantasy name', () => {
    const won = { ...outcome, phase: 'won', winner: 'independent', reason: 'time' }
    expect(victoryText(won, fantasy)).toBe("🏆 The Wayfarers' Guild win! Neither the Crown nor the Covenant reached 65% in time.")
    expect(victoryText({ ...won, winner: null, phase: 'ended', reason: 'nobody' }, fantasy)).toContain('no Wayfarers were in play')
    render(<VictoryBanner outcome={{ ...outcome, phase: 'won', winner: 'rebellion', reason: 'threshold' }} story={fantasy} />)
    expect(screen.getByRole('status')).toHaveTextContent('The Thornwood Covenant have won!')
  })

  it('shows standings by fantasy name', () => {
    render(<TeamStandings outcome={outcome} story={fantasy} />)
    expect(screen.getByRole('progressbar', { name: 'The Gilded Crown progress' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(STEAM)
  })

  it('uses fantasy names in the organiser’s screens', () => {
    const claim = { id: 'c1', claimantId: 'p9', roleKey: 'rebel_recruit', picks: ['p0'], status: 'pending', createdAt: 1 }
    const ctx = { users: everyone.users, trip: FANTASY_TRIP, teamOutcome: outcome, teamSettings: {}, missionClaims: { c1: claim }, suspectScores: {} }
    const roles = render(<NarrativeManager ctx={ctx} />)
    expect(roles.container.textContent).toContain('Lord Inquisitor')
    expect(roles.container.textContent).not.toMatch(STEAM)
    roles.unmount()
    const claims = render(<ClaimsReview ctx={ctx} />)
    expect(claims.container.textContent).toContain('Runaway Squire')
    expect(claims.container.textContent).toContain('actually Lord Inquisitor')
    expect(claims.container.textContent).not.toMatch(STEAM)
    claims.unmount()
    const victory = render(<TeamVictoryManager ctx={ctx} />)
    expect(victory.container.textContent).toContain('The Gilded Crown')
    expect(victory.container.textContent).not.toMatch(STEAM)
  })

  describe('the welcome tour', () => {
    beforeEach(matchMedia)
    const tour = (over = {}) => <OnboardingModal ctx={{ profile: { name: 'Ann Lee', onboarded: false }, doUpdateProfile: vi.fn(), trip: FANTASY_TRIP, ...over }} />

    it('is told in the fantasy story, on every card, without naming a role', async () => {
      render(tour())
      const user = userEvent.setup()
      expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Well met, Ann!')
      expect(document.body.textContent).toContain("The Gilded Crown, the Thornwood Covenant, and the Wayfarers' Guild")
      let seen = ''
      for (let i = 0; i < 40; i++) {
        seen += document.body.textContent
        const next = screen.queryByRole('button', { name: /next/i })
        if (!next) break
        await user.click(next)
      }
      expect(seen).toContain('Your forgetful court wizard')
      // "Voyage Menu" and "voyage" page wording are page names, which a later step renames
      expect(seen.replace(/Voyage Menu/g, '')).not.toMatch(STEAM)
      for (const r of Object.values(fantasy.roles)) expect(seen, r.title).not.toContain(r.title)
    })

    it('waits for the trip before appearing', () => {
      render(tour({ tripLoaded: false }))
      expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument()
    })
  })

  describe('the chat assistant', () => {
    const reply = (text) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }), text: async () => text })
    const ctx = { profile: { name: 'Ann Lee' }, authUser: { uid: 'me' }, users: { me: { id: 'me', name: 'Ann Lee', narrativeRole: 'rebel_spy' } }, games: {}, food: {}, supplies: {}, voyageMenu: {}, deckHands: {}, receipts: {}, itinerary: {} }
    beforeEach(() => { resetBggMatcher(); getDoc.mockResolvedValue({ exists: () => false, data: () => ({}) }); vi.spyOn(console, 'log').mockImplementation(() => {}) })
    afterEach(() => resetBggMatcher())

    it('is a court wizard, in what it shows and what the model is told', async () => {
      const f = vi.fn(async () => reply('ok'))
      vi.stubGlobal('fetch', f)
      const user = userEvent.setup()
      render(<CrewAssistant ctx={{ ...ctx, trip: FANTASY_TRIP }} />)
      await user.click(screen.getByLabelText('Open crew assistant'))
      expect(screen.getByText(/Court wizard at your service/)).toBeInTheDocument()
      await user.type(screen.getByPlaceholderText(/Ask anything/), "What's for dinner tonight?{Enter}")
      await screen.findByText('ok')
      const body = JSON.parse(f.mock.calls[0][1].body)
      const system = body.system_instruction.parts[0].text
      expect(system).toContain('slightly forgetful court wizard')
      expect(system).toContain('never get a name, date, time, address, link or any other fact wrong')
      expect(system).toContain('refuse in character (the old magic keeps its secrets)')
      expect(system).toContain('STRICT TOPIC RULES')
      expect(system).not.toMatch(STEAM)
      const sent = body.contents.at(-1).parts[0].text
      expect(sent).toContain('Role: Palace Scribe of The Thornwood Covenant.')
      expect(sent).toContain('Tap the wizard button')
      expect(sent).not.toContain('Cipher Clerk')
    })

    it('changes its greeting when the trip arrives after the chat has mounted', async () => {
      const user = userEvent.setup()
      const view = render(<CrewAssistant ctx={ctx} />)
      await user.click(screen.getByLabelText('Open crew assistant'))
      expect(screen.getByText(/Sky-pirate automaton at your service/)).toBeInTheDocument()
      view.rerender(<CrewAssistant ctx={{ ...ctx, trip: FANTASY_TRIP }} />)
      expect(screen.getByText(/Court wizard at your service/)).toBeInTheDocument()
      expect(screen.queryByText(/Sky-pirate/)).not.toBeInTheDocument()
    })
  })
})

describe('picking the story for a new trip', () => {
  const startTrip = async (trip, pick) => {
    const doStartNewTrip = vi.fn(async () => ({ ok: true }))
    const user = userEvent.setup()
    render(<TripManager ctx={{ users: { me: { id: 'me', name: 'Mia' } }, isAdmin: true, itinMeta: {}, tripLoaded: true, trip, doStartNewTrip }} />)
    const select = screen.getByLabelText('Story theme')
    const before = select.value
    if (pick) await user.selectOptions(select, pick)
    await user.type(screen.getByLabelText('First day'), '2027-07-01')
    await user.click(screen.getByRole('button', { name: /archive and start new trip/i }))
    const confirm = screen.getByRole('alertdialog').textContent
    await user.click(screen.getByRole('button', { name: /yes, continue/i }))
    await user.type(screen.getByLabelText('Type ARCHIVE to confirm'), 'ARCHIVE')
    await user.click(screen.getByRole('button', { name: /archive and start$/i }))
    return { before, confirm, next: doStartNewTrip.mock.calls[0][0].next }
  }

  it('offers both and sends the chosen one', async () => {
    const r = await startTrip(DEFAULT_TRIP, 'fantasy')
    expect(r.before).toBe('steampunk')
    expect(r.confirm).toContain('Fantasy kingdom')
    expect(r.next.theme).toBe('fantasy')
  })

  it('keeps the current story unless changed, and can change back', async () => {
    expect((await startTrip(FANTASY_TRIP)).next.theme).toBe('fantasy')
    document.body.innerHTML = ''
    expect((await startTrip(FANTASY_TRIP, 'steampunk')).next.theme).toBe('steampunk')
  })
})

describe('the rest of the app follows the trip', () => {
  const docs = (entries) => ({ forEach: (fn) => Object.entries(entries).forEach(([id, data]) => fn({ id, data: () => data })), docChanges: () => [] })
  const listenerFor = (name) => onSnapshot.mock.calls.findLast(([ref]) => ref.name === name)?.findLast((a) => typeof a === 'function')

  it('themes the result banner and the footer from the saved trip', async () => {
    window.matchMedia = vi.fn(() => ({ matches: false }))
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const me = { id: 'me', name: 'Mia', onboarded: true, loginHistory: [] }
    onAuthStateChanged.mockImplementation((_a, cb) => { cb({ uid: 'me', email: 'mia@example.com', emailVerified: true }); return () => {} })
    getDoc.mockResolvedValue({ exists: () => true, data: () => me })
    render(<App />)
    await waitFor(() => expect(listenerFor('settings')).toBeTypeOf('function'))
    await screen.findAllByTitle('Personal Log')
    act(() => {
      listenerFor('users')(docs({ me, s: { id: 's', name: 'Sam', narrativeRole: 'smuggler' } }))
      listenerFor('settings')(docs({ trip: FANTASY_TRIP, teamVictory: { endedAt: 1 } }))
    })
    expect(screen.getByRole('status', { name: 'Game result' })).toHaveTextContent("The Wayfarers' Guild win!")
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Fantasy Edition')
    expect(screen.getByRole('contentinfo')).not.toHaveTextContent('Steampunk')
    onAuthStateChanged.mockImplementation(() => () => {})
  })

  it('gives the game recommender the same voice', async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Play Azul.' }] } }] }) }))
    vi.stubGlobal('fetch', f)
    const games = { g1: { id: 'g1', name: 'Azul', likes: [], ownerId: 'me' } }
    render(<GameChest ctx={{ games, users: { me: { id: 'me', name: 'Mia' } }, authUser: { uid: 'me' }, profile: { name: 'Mia' }, food: {}, trip: FANTASY_TRIP }} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /recommend/i }))
    await user.click(screen.getByRole('button', { name: /what should we play/i }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(JSON.parse(f.mock.calls[0][1].body).system_instruction.parts[0].text).toContain('court wizard')
  })

  it('shows each past trip with the role names it was played with', async () => {
    const past = [
      { id: 'old-f', name: 'Fable Weekend', place: 'Lodge', startDate: '2027-05-01', dayCount: 2, theme: 'fantasy', status: 'complete', attendees: [{ id: 'me', name: 'Mia' }] },
      { id: 'old-s', name: 'First Voyage', place: 'Lodge', startDate: '2026-05-01', dayCount: 2, status: 'complete', attendees: [{ id: 'me', name: 'Mia' }] },
    ]
    const snap = (list) => ({ forEach: (fn) => list.forEach((x) => fn({ id: x.id, data: () => x })) })
    getDocs.mockImplementation(async (ref) => {
      if (ref.name === 'tripArchive') return snap(past)
      return snap([{ id: 'x', col: 'users', docId: 'me', data: { name: 'Mia', narrativeRole: 'rebel_spy' } }])
    })
    const user = userEvent.setup()
    // the current trip is the other theme from the one being looked at, both ways round
    render(<TripManager ctx={{ users: {}, isAdmin: true, itinMeta: {}, tripLoaded: true, trip: FANTASY_TRIP }} />)
    await user.click(await screen.findByRole('button', { name: 'View First Voyage' }))
    expect(await screen.findByText(/Mia · Cipher Clerk/)).toBeInTheDocument() // saved before themes existed: steampunk
    await user.click(screen.getByRole('button', { name: 'View Fable Weekend' }))
    expect(await screen.findByText(/Mia · Palace Scribe/)).toBeInTheDocument()
    getDocs.mockImplementation(async () => ({ forEach: () => {} }))
  })
})
