import { sanitizeProfile, type Profile, type Settings } from '../core/profile';
export type Slot = 'auto' | 'slot1' | 'slot2' | 'slot3';
export const SLOTS: Slot[] = ['auto', 'slot1', 'slot2', 'slot3'];
interface Backend { get(k: string): Promise<unknown>; set(k: string, v: unknown): Promise<void>; name: string }
const DB = 'tetherline', STORE = 'saves';

function openIdb(): Promise<Backend> {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
    r.onsuccess = () => { const db = r.result; const run = <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, no) => { const t = db.transaction(STORE, mode), q = f(t.objectStore(STORE)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); res({ name: 'IndexedDB', get: (k) => run('readonly', (s) => s.get(k)), set: async (k, v) => { await run('readwrite', (s) => s.put(v, k)); } }); };
  });
}
function openLocal(): Backend { localStorage.setItem('tl_probe', '1'); localStorage.removeItem('tl_probe'); return { name: 'localStorage', get: async (k) => JSON.parse(localStorage.getItem('tl_' + k) ?? 'null'), set: async (k, v) => localStorage.setItem('tl_' + k, JSON.stringify(v)) }; }
function openMemory(): Backend { const m = new Map<string, unknown>(); return { name: '메모리(새로고침 시 사라짐)', get: async (k) => m.get(k) ?? null, set: async (k, v) => { m.set(k, structuredClone(v)); } }; }

/** IndexedDB → localStorage → 메모리 순으로 물러난다. 저장 직전 이전 값을 백업해 손상에 대비한다. */
export class SaveManager {
  private constructor(private b: Backend) {}
  get backend() { return this.b.name; }
  static async open(force?: Backend) { if (force) return new SaveManager(force); try { return new SaveManager(await Promise.race([openIdb(), new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 2500))])); } catch { try { return new SaveManager(openLocal()); } catch { return new SaveManager(openMemory()); } } }
  async save(slot: Slot, p: Profile): Promise<boolean> { try { const old = await this.b.get(slot); if (sanitizeProfile(old)) await this.b.set(slot + '.bak', old); await this.b.set(slot, { ...structuredClone(p), savedAt: Date.now() }); return true; } catch { return false; } }
  async load(slot: Slot): Promise<Profile | null> { try { return sanitizeProfile(await this.b.get(slot)) ?? sanitizeProfile(await this.b.get(slot + '.bak')); } catch { return null; } }
  async latest(): Promise<Profile | null> { const all = (await Promise.all(SLOTS.map((s) => this.load(s)))).filter((p): p is Profile => !!p); return all.sort((a, b) => b.savedAt - a.savedAt)[0] ?? null; }
  async saveSettings(s: Settings) { try { await this.b.set('settings', s); } catch { /* 설정 저장 실패는 치명적이지 않다 */ } }
  async loadSettings(): Promise<Partial<Settings> | null> { try { return (await this.b.get('settings')) as Partial<Settings> | null; } catch { return null; } }
}
