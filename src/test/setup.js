import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// ── Firebase is mocked wholesale: importing App.jsx must never touch the network ──
vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(() => ({ name: 'test-app' })),
}))

vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({ name: 'test-auth' })),
  onAuthStateChanged: vi.fn(() => () => {}),
  createUserWithEmailAndPassword: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(async () => {}),
  updateProfile: vi.fn(async () => {}),
  sendPasswordResetEmail: vi.fn(async () => {}),
  sendEmailVerification: vi.fn(async () => {}),
}))

// `collection(db, name)` returns a plain tagged object so tests can tell listeners apart by collection name
vi.mock('firebase/firestore', () => ({
  getFirestore: vi.fn(() => ({ name: 'test-db' })),
  doc: vi.fn((db, col, id) => ({ col, id })),
  collection: vi.fn((db, name) => ({ name })),
  // a query keeps its collection's name, so tests still find the listener by collection
  query: vi.fn((ref) => ref),
  where: vi.fn((field, op, value) => ({ field, op, value })),
  setDoc: vi.fn(async () => {}),
  getDoc: vi.fn(async () => ({ exists: () => false, data: () => ({}) })),
  deleteDoc: vi.fn(async () => {}),
  getDocs: vi.fn(async () => ({ forEach: () => {} })),
  getDocsFromServer: vi.fn(async () => ({ forEach: () => {} })),
  getDocFromServer: vi.fn(async () => ({ exists: () => false, data: () => undefined })),
  onSnapshot: vi.fn(() => () => {}),
  updateDoc: vi.fn(async () => {}),
  arrayUnion: vi.fn((...values) => ({ arrayUnion: values })),
  arrayRemove: vi.fn((...values) => ({ arrayRemove: values })),
  // a transaction reads with getDoc and writes with updateDoc, so tests can see both
  runTransaction: vi.fn(async (db, work) => {
    const { getDoc, updateDoc } = await import('firebase/firestore')
    return work({ get: (ref) => getDoc(ref), update: (ref, patch) => updateDoc(ref, patch) })
  }),
}))

vi.mock('firebase/messaging', () => ({
  getMessaging: vi.fn(() => ({})),
  getToken: vi.fn(async () => 'test-token'),
  onMessage: vi.fn(() => () => {}),
  isSupported: vi.fn(async () => false),
}))

// jsdom gaps the app relies on
window.scrollTo = vi.fn()
Element.prototype.scrollIntoView = vi.fn()

afterEach(() => {
  cleanup()
  // the app mirrors the current page in the URL hash, and jsdom keeps the URL between tests
  window.history.replaceState(null, "", window.location.pathname + window.location.search)
  window.sessionStorage.clear() // each test is a fresh browser session
  window.localStorage?.removeItem?.("cc-look") // the look remembered for the sign-in screen
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
