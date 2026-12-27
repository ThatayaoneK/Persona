import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { clearUnreadable, hasStorageFailed, storageErrorEvent, useStored } from './storage'
import { suggestDetails } from './suggest'
import { useDictation } from './useDictation'

const paths: Record<string, ReactNode> = {
  logo: <><path d="M12 21v-9m0 4C5 16 3 12 3 6c5 0 9 3 9 10Zm0-3c0-6 3-9 9-10 0 6-3 10-9 10Z"/></>,
  overview: <><rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/></>,
  personal: <><path d="M20.8 8.6c0 4.4-8.8 9.4-8.8 9.4s-8.8-5-8.8-9.4A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.8 1.8Z"/></>,
  work: <><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M3 12a21 21 0 0 0 18 0m-9 1v3"/></>,
  timeline: <><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></>,
  wrapped: <><path d="M12 2.5 14.2 9l6.3 3-6.3 2.5-2.2 7-2.5-7L3 12l6.5-3 2.5-6.5ZM20 3v4m-2-2h4"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="m10 3-.8 2.7-2 .9-2.7-1-1.7 3 2 2v2.8l-2 2 1.7 3 2.7-1 2 .9.8 2.7h4l.8-2.7 2-.9 2.7 1 1.7-3-2-2v-2.8l2-2-1.7-3-2.7 1-2-.9L14 3Z"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  bell: <><path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Zm5 3a2.5 2.5 0 0 0 4 0"/></>,
  moon: <path d="M20 15.2A8.5 8.5 0 0 1 8.8 4 8.6 8.6 0 1 0 20 15.2Z"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  chevron: <path d="m9 5 7 7-7 7"/>,
  journal: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v18m3-12h4m-4 4h4"/></>,
  target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
  award: <><circle cx="12" cy="9" r="5"/><path d="m8.5 13-2 8 5.5-3 5.5 3-2-8"/></>,
  pen: <><path d="m4 20 4-.8L20 7l-3-3L5 16l-1 4ZM15 6l3 3"/></>,
  calendar: <><rect x="3.5" y="5.5" width="17" height="15" rx="2"/><path d="M7.5 3v5m9-5v5m-13 3h17"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  search: <><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></>,
  mic: <><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-3 0h6"/></>,
  download: <path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>,
  trash: <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5m4-5v5"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  share: <path d="M12 15V3m-4 4 4-4 4 4M7 11H4v10h16V11h-3"/>,
}
function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">{paths[name] ?? paths.journal}</svg>
}

const sections = ['Overview', 'Personal', 'Work', 'Timeline', 'Wrapped'] as const
type Section = typeof sections[number]
const kinds = ['Interest', 'Intention', 'Commitment', 'Activity', 'Achievement', 'Reflection', 'Learning'] as const
const statuses = ['Planned', 'In progress', 'Completed', 'Paused', 'Abandoned'] as const
type Kind = typeof kinds[number]
type Status = typeof statuses[number]
type Area = 'Personal' | 'Work'
type Entry = { id: string; title: string; note: string; area: Area; kind: Kind; status: Status; progress: number; date: string; history: { date: string; text: string }[] }
type Draft = Omit<Entry, 'id' | 'history'>
type ModalName = 'capture' | 'detail' | 'entry' | 'plan' | 'reflection' | 'settings' | 'reminders' | 'welcome' | 'privacy' | 'profile' | 'export' | 'share'
const now = new Date()
function localDate(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const today = localDate(now)
const monthName = now.toLocaleDateString('en-US', { month: 'long' })
const year = now.getFullYear()
const longDate = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
const dateLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(date.startsWith(String(year)) ? {} : { year: 'numeric' }) })
const past = (days: number) => localDate(new Date(year, now.getMonth(), now.getDate() - days))
function sample(id: number, title: string, note: string, area: Area, kind: Kind, status: Status, days: number, progress = status === 'Completed' ? 100 : 0): Entry {
  const date = past(days)
  return { id: String(id), title, note, area, kind, status, progress, date, history: [{ date, text: `Added as ${kind.toLowerCase()} · ${status}` }] }
}
const initial = [
  sample(1, 'A slower kind of Sunday', 'A long walk, no headphones, and a little time to notice what’s around me.', 'Personal', 'Reflection', 'Completed', 0),
  sample(2, 'Design systems foundations', 'Finished the component audit and mapped the core patterns for the next release.', 'Work', 'Learning', 'In progress', 1, 65),
  sample(3, 'Ran my first 10K', 'At the finish line I felt proud of every slow training run that got me there.', 'Personal', 'Achievement', 'Completed', 3),
  sample(4, 'Make more time for reading', 'Keep a book by the bed and read a few pages before reaching for my phone.', 'Personal', 'Intention', 'In progress', 5, 45),
  sample(5, 'Ship the research playbook', 'Bring interview templates and synthesis examples together for the team.', 'Work', 'Commitment', 'In progress', 7, 75),
  sample(6, 'Botanical illustration', 'Explore simple ink studies of leaves and flowers.', 'Personal', 'Interest', 'Planned', 8),
  sample(7, 'Facilitated the kickoff', 'Led a cross-team workshop and left with a clear set of priorities.', 'Work', 'Achievement', 'Completed', 11),
  sample(8, 'An evening at the ceramics studio', 'Made two uneven bowls and enjoyed every minute of it.', 'Personal', 'Activity', 'Completed', 13),
  sample(9, 'Peer mentoring sessions', 'Revisit scheduling when the current project wraps.', 'Work', 'Commitment', 'Paused', 17, 25),
  sample(10, 'Daily sketch challenge', 'Let go of the daily format and keep sketching for fun.', 'Personal', 'Commitment', 'Abandoned', 21, 30),
]
const month = today.slice(0, 7)
const reflectionId = `reflection-${month}`
const clockTime = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
// crypto.randomUUID only exists on https and localhost.
const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
// Sample entries have numeric ids. One that has been edited has more history and counts as the person's own.
const isUntouchedSample = (e: Entry) => /^\d+$/.test(e.id) && e.history.length === 1
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isEntries = (v: unknown) => Array.isArray(v) && v.every(e => isRecord(e) && ['id', 'title', 'note'].every(k => typeof e[k] === 'string') && /^\d{4,}-\d{2}-\d{2}$/.test(String(e.date)) && (e.area === 'Personal' || e.area === 'Work') && (kinds as readonly unknown[]).includes(e.kind) && (statuses as readonly unknown[]).includes(e.status) && typeof e.progress === 'number' && Array.isArray(e.history) && e.history.every(h => isRecord(h) && typeof h.date === 'string' && typeof h.text === 'string'))
const isPlans = (v: unknown) => isRecord(v) && Object.values(v).every(t => typeof t === 'string')
const defaultPlan = { [month]: 'Make space for what matters.' }
const kindIcon: Record<Kind, string> = { Interest: 'logo', Intention: 'target', Commitment: 'target', Activity: 'calendar', Achievement: 'award', Reflection: 'pen', Learning: 'journal' }
const kindDesc: Record<Kind, string> = { Interest: 'Something you’re curious about.', Intention: 'A direction you want to move in.', Commitment: 'Something you’ve agreed to follow through on.', Activity: 'Something you did or are doing.', Achievement: 'A milestone you’ve reached.', Reflection: 'Something you’ve noticed or learned about yourself.', Learning: 'A skill, idea, or lesson you’re exploring.' }
const blank = (area: Area = 'Personal', kind: Kind = 'Activity'): Draft => ({ title: '', note: '', area, kind, status: kind === 'Achievement' || kind === 'Reflection' ? 'Completed' : 'Planned', progress: kind === 'Achievement' || kind === 'Reflection' ? 100 : 0, date: today })
const card = 'rounded-2xl border border-line bg-panel'
const outline = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-panel px-4 font-semibold text-ink hover:bg-wash'
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#315542] px-4 font-semibold text-white hover:bg-[#254334]'
const danger = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#9b3a2e] px-4 font-semibold text-white hover:bg-[#7f2e24]'
const iconButton = 'inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-panel text-ink hover:bg-wash'
const field = 'min-h-11 w-full rounded-xl border border-line bg-paper px-3 py-2 text-ink'
const eyebrow = 'text-sm font-bold uppercase tracking-[.15em]'

function Botanical() {
  const leaves = [
    [299, 245, -85, 1.25], [284, 218, 48, 1.03], [275, 195, -111, .96], [258, 170, 37, 1.12],
    [244, 149, -136, 1], [221, 125, 27, .78], [204, 108, -146, .82], [184, 92, 12, .65], [166, 78, -148, .68],
    [304, 261, 78, .8], [323, 222, 66, .95], [332, 196, -48, .8], [341, 175, 59, .75], [347, 154, -51, .68], [354, 133, 58, .6],
    [257, 226, -98, .87], [229, 219, -137, .66], [209, 209, -105, .62], [194, 196, -58, .46],
  ]
  return <svg viewBox="0 0 440 290" className="absolute -right-3 bottom-0 h-full w-[53%] max-w-[490px] text-[#6a8060] opacity-85 max-sm:-right-14 max-sm:w-[72%] max-sm:opacity-35" aria-hidden="true" fill="none">
    <defs><g id="leaf"><path d="M0 0Q-25-25 0-69 25-28 0 0Z" fill="#b7c5a8" fillOpacity=".25"/><path d="M0 0Q3-35 0-69"/>{[9, 16, 23, 30, 37, 44, 51, 57].map((p, i) => <path key={p} d={`M1 ${-p}Q${-5-i*.3} ${-p-8} ${-10 + Math.abs(3-i)*1.65} ${-p-12}M1 ${-p-1}Q${8+i*.25} ${-p-9} ${12 - Math.abs(3-i)*1.65} ${-p-13}`} opacity=".67"/>)}</g></defs>
    <circle cx="272" cy="144" r="116" stroke="currentColor" opacity=".22"/><circle cx="272" cy="144" r="100" stroke="currentColor" opacity=".12"/><path d="M145 145h252M272 18v253" stroke="currentColor" strokeDasharray="2 6" opacity=".17"/>
    <g stroke="currentColor" strokeWidth=".85"><path d="M316 290C294 206 258 143 151 70m165 220c4-49 20-98 44-175m-52 151c-36-36-83-41-125-78"/>{leaves.map(([x,y,r,s]) => <use key={`${x}-${y}`} href="#leaf" transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}/>)}<use href="#leaf" transform="translate(157 73) rotate(-43) scale(.72)"/><use href="#leaf" transform="translate(357 125) rotate(22) scale(.59)"/></g>
    <g stroke="currentColor" opacity=".7"><path d="M112 103v14m-7-7h14m267 87v12m-6-6h12m-23-163v12m-6-6h12"/><circle cx="139" cy="178" r="2"/><circle cx="390" cy="113" r="2"/><circle cx="219" cy="45" r="1.5"/></g>
  </svg>
}
function Orbits() {
  return <svg viewBox="0 0 230 210" className="pointer-events-none absolute -right-15 -top-14 h-62 w-65 text-[#b2c4a7] opacity-35" aria-hidden="true" fill="none" stroke="currentColor">{[33, 45, 57, 69, 81, 93].map(r => <circle key={r} cx="139" cy="91" r={r}/>)}<path d="M89 137v18m-9-9h18m69-33v16m-8-8h16M116 29v12m-6-6h12"/></svg>
}

function EntryRow({ entry, open }: { entry: Entry; open: () => void }) {
  const tint = entry.kind === 'Achievement' ? 'bg-[#f2e9d7] text-[#775924]' : entry.area === 'Work' ? 'bg-[#e9edf1] text-[#42556b]' : 'bg-[#e8eee4] text-[#42624b]'
  return <button type="button" onClick={open} className="group flex min-h-[76px] w-full items-center gap-3.5 px-4 py-3 text-left hover:bg-wash sm:px-5">
    <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tint}`}><Icon name={kindIcon[entry.kind]} size={19}/></span>
    <span className="min-w-0 flex-1"><span className="block break-words font-bold text-ink">{entry.title}</span><span className="mt-0.5 block text-muted">{entry.area} <span aria-hidden="true">·</span> {entry.kind}{entry.status !== 'Completed' ? ` · ${entry.status}${entry.progress ? ` (${entry.progress}%)` : ''}` : ''}</span></span>
    <span className="shrink-0 text-muted">{dateLabel(entry.date)}</span><span className="hidden text-muted sm:block"><Icon name="chevron" size={15}/></span>
  </button>
}

function Dialog({ title, description, close, children }: { title: string; description?: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const el = ref.current; el?.showModal(); return () => { el?.close() } }, [])
  return <dialog ref={ref} onCancel={e => { e.preventDefault(); close() }} aria-labelledby="dialog-title" className="fixed inset-0 mx-auto my-0 h-dvh max-h-none w-full max-w-[480px] overflow-y-auto overscroll-contain border-0 bg-paper p-0 text-ink shadow-xl backdrop:bg-black/35">
    <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-paper px-5 pt-[max(.5rem,env(safe-area-inset-top))] pb-2">
      <button autoFocus className="inline-flex min-h-11 items-center gap-2 rounded-lg pr-3 font-bold text-accent" onClick={close}><span className="rotate-180"><Icon name="chevron" size={18}/></span>Back</button>
      <span className="flex items-center gap-2 text-muted"><Icon name="lock" size={15}/> Private archive</span>
    </div>
    <div className="px-5 pt-6 pb-[max(2rem,env(safe-area-inset-bottom))]"><div className="mb-5"><h2 id="dialog-title" className="break-words font-display text-[34px] leading-tight tracking-[-.04em]">{title}</h2>{description && <p className="mt-2 text-base text-muted">{description}</p>}</div>{children}</div>
  </dialog>
}

export default function App() {
  const [section, setSection] = useState<Section>('Overview')
  const [entries, setEntries] = useStored<Entry[]>('entries', initial, isEntries)
  const [dark, setDark] = useStored('dark', false)
  const [name, setName] = useStored('name', '')
  const [nameDraft, setNameDraft] = useState('')
  const [startEmpty, setStartEmpty] = useState(false)
  const [onboarded, setOnboarded] = useStored('onboarded', false)
  const [modal, setModal] = useState<ModalName | null>(onboarded ? null : 'welcome')
  const [editing, setEditing] = useState<Entry | null>(null)
  const [draft, setDraft] = useState<Draft>(blank())
  const [query, setQuery] = useState('')
  const [area, setArea] = useState('All areas')
  const [filter, setFilter] = useState('All types')
  const [status, setStatus] = useState('All statuses')
  const [showFilters, setShowFilters] = useState(false)
  const [notice, setNotice] = useState('')
  const [plans, setPlans] = useStored<Record<string, string>>('plans', defaultPlan, isPlans)
  const plan = plans[month] ?? ''
  const [planDraft, setPlanDraft] = useState(plan)
  const [reflectDraft, setReflectDraft] = useState('')
  const [method, setMethod] = useState<'Text' | 'Audio'>('Text')
  const dictation = useDictation(text => setDraft(d => ({ ...d, note: d.note.trim() ? `${d.note.trimEnd()} ${text}` : text })))
  const recording = dictation.state === 'recording' || dictation.state === 'stopping'
  const [suggest, setSuggest] = useState(false)
  const [onboarding, setOnboarding] = useState(0)
  const [reminders, setReminders] = useStored('reminders', false)
  const [reminderTime, setReminderTime] = useStored('reminder-time', '19:00')
  const [remindedOn, setRemindedOn] = useStored('reminded-on', '')
  const [reminderDue, setReminderDue] = useState(false)
  const [confirming, setConfirming] = useState<'delete' | 'samples' | 'all' | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [exportType, setExportType] = useState<'Excel' | 'PDF'>('Excel')
  const [shareAchievements, setShareAchievements] = useState(false)
  const offline = !online

  useLayoutEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update); window.addEventListener('offline', update)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 3600); return () => clearTimeout(t) }, [notice])
  useEffect(() => {
    const fail = () => setSaveFailed(true)
    if (hasStorageFailed()) fail()
    window.addEventListener(storageErrorEvent, fail)
    return () => window.removeEventListener(storageErrorEvent, fail)
  }, [])
  useEffect(() => {
    const tick = () => {
      // Dates are worked out when the page loads, so start fresh once the day changes.
      if (localDate(new Date()) !== today) { if (!modal && !saveFailed) window.location.reload(); return }
      if (!reminders || remindedOn === today || clockTime() < reminderTime) return
      setRemindedOn(today)
      setReminderDue(true)
      // Some mobile browsers do not allow this constructor. The in-app reminder still shows.
      try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Persona', { body: 'Take a moment to reflect on your day.', icon: `${import.meta.env.BASE_URL}favicon.png` }) } catch { /* in-app reminder only */ }
    }
    tick()
    const t = setInterval(tick, 15000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [modal, saveFailed, reminders, reminderTime, remindedOn, setRemindedOn])

  function go(next: Section) { setSection(next); setFilter('All types'); setStatus('All statuses'); setArea('All areas'); setQuery(''); setShowFilters(false); window.scrollTo(0, 0) }
  function capture() { setDraft(blank(section === 'Work' ? 'Work' : 'Personal')); setEditing(null); setMethod('Text'); dictation.reset(); setSuggest(false); setModal('capture') }
  function openEntry(entry: Entry) { setEditing(entry); setDraft(entry); setConfirming(null); setModal('detail') }
  function close() { setModal(null); dictation.reset(); setSuggest(false); setConfirming(null); setOnboarded(true) }
  function saveReminder() {
    const time = reminderTime || '19:00'
    setReminderTime(time)
    // If today's time has already passed, the first reminder is tomorrow.
    setRemindedOn(clockTime() >= time ? today : '')
    setReminderDue(false)
    close()
    if (reminders) setNotice(`Daily reminder set for ${time}.`)
  }
  function toggleReminders(on: boolean) {
    setReminders(on)
    // Wait for Done before today's reminder can appear.
    setRemindedOn(today)
    if (on && 'Notification' in window && Notification.permission === 'default') void Promise.resolve(Notification.requestPermission()).catch(() => {})
  }
  function deleteEntry(entry: Entry) {
    setEntries(items => items.filter(item => item.id !== entry.id))
    close(); setNotice('Entry deleted.')
  }
  function eraseAll() {
    setEntries([]); setPlans({}); setName(''); setReminders(false); setReminderTime('19:00'); setRemindedOn(''); setReminderDue(false); setDark(false); clearUnreadable()
    go('Overview'); close(); setNotice('Everything was erased from this device.')
  }
  function save(e: FormEvent) {
    e.preventDefault()
    const title = draft.title.trim()
    if (!title) return
    const clean = { ...draft, title, note: draft.note.trim() }
    if (editing) {
      const labels: Record<keyof Draft, string> = { title: 'title', note: 'note', area: 'area', kind: 'type', status: 'status', progress: 'progress', date: 'date' }
      const changes = (Object.keys(labels) as (keyof Draft)[]).filter(key => editing[key] !== clean[key]).map(key => key === 'note' ? 'Updated note' : `${labels[key]}: ${editing[key]} → ${clean[key]}`)
      const updated = { ...clean, id: editing.id, history: changes.length ? [...editing.history, { date: today, text: changes.join(' · ') }] : editing.history }
      setEntries(items => changes.length ? items.map(item => item.id === editing.id ? updated : item) : items)
      setEditing(updated)
      setModal('detail')
    } else {
      const id = newId()
      setEntries(items => [{ ...clean, id, history: [{ date: today, text: `Added as ${clean.kind.toLowerCase()} · ${clean.status}` }] }, ...items])
      close()
    }
    setNotice(editing ? 'Changes saved.' : 'Captured in your private archive.')
  }
  const sorted = [...entries].sort((a,b) => b.date.localeCompare(a.date))
  const active = entries.filter(e => e.status === 'In progress')
  const achievements = entries.filter(e => e.kind === 'Achievement' && e.status === 'Completed')
  const work = sorted.filter(e => e.area === 'Work')
  const annual = sorted.filter(e => e.date.startsWith(String(year)))
  const annualAwards = annual.filter(e => e.kind === 'Achievement' && e.status === 'Completed')
  const monthly = entries.filter(e => e.date.startsWith(month))
  const visible = sorted.filter(e => (section === 'Timeline' ? area === 'All areas' || e.area === area : e.area === section) && (filter === 'All types' || e.kind === filter) && (status === 'All statuses' || e.status === status) && `${e.title} ${e.note} ${e.kind}`.toLowerCase().includes(query.trim().toLowerCase()))
  const firstName = name.trim().split(/\s+/)[0]
  const reflection = entries.find(e => e.id === reflectionId)?.note ?? ''
  const samples = entries.filter(isUntouchedSample)
  const suggestion = suggestDetails(draft.note)
  const suggestedKind = suggestion.kind ?? draft.kind
  const filtering = Boolean(query.trim()) || area !== 'All areas' || filter !== 'All types' || status !== 'All statuses'
  const openPlan = () => { setPlanDraft(plan); setModal('plan') }
  const openProfile = () => { setNameDraft(name); setStartEmpty(false); setModal('profile') }
  const openReflection = () => { setReflectDraft(reflection); setModal('reflection') }
  const shareText = `${year} Persona Wrapped · ${annual.length} moments captured · ${annualAwards.length} achievements${shareAchievements && annualAwards.length ? `\n${annualAwards.map(e => `• ${e.title}`).join('\n')}` : ''}`
  function downloadExcel() {
    const cell = (value: string | number) => `"${String(value).replace(/^[=+\-@\t\r]/, x => `'${x}`).replaceAll('"', '""')}"`
    const rows = [['Date', 'Title', 'Type', 'Status', 'Progress', 'Notes'], ...work.map(e => [e.date, e.title, e.kind, e.status, `${e.progress}%`, e.note])]
    const url = URL.createObjectURL(new Blob(['\uFEFF', rows.map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8;' }))
    const a = document.createElement('a'); a.href = url; a.download = `persona-work-${today}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice('Excel-compatible CSV downloaded.')
  }
  async function copyShare() {
    try { await navigator.clipboard.writeText(shareText); setNotice('Summary copied. Nothing was posted.') }
    catch { setNotice('Clipboard unavailable. Select and copy the preview text.') }
  }

  const entryFields = <div className="grid gap-4">
    <label className="grid gap-1.5 font-semibold">Title<input className={field} required pattern=".*\S.*" title="Enter a title" maxLength={100} placeholder="Give this moment a name" value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label>
    <label className="grid gap-1.5 font-semibold">Notes<textarea className={`${field} min-h-24 resize-y`} placeholder="What would you like to remember?" value={draft.note} onChange={e => setDraft({ ...draft, note: e.target.value })}/></label>
    <div className="grid grid-cols-2 gap-3">
      <label className="grid min-w-0 gap-1.5 font-semibold">Area<select className={field} value={draft.area} onChange={e => setDraft({ ...draft, area: e.target.value as Area })}><option>Personal</option><option>Work</option></select></label>
      <label className="grid min-w-0 gap-1.5 font-semibold">Type<select className={field} value={draft.kind} onChange={e => setDraft({ ...draft, kind: e.target.value as Kind })}>{kinds.map(k => <option key={k}>{k}</option>)}</select></label>
      <p className="col-span-2 text-muted">{kindDesc[draft.kind]}</p>
      <label className="grid min-w-0 gap-1.5 font-semibold">Status<select className={field} value={draft.status} onChange={e => { const next = e.target.value as Status; setDraft({ ...draft, status: next, progress: next === 'Completed' ? 100 : draft.progress === 100 ? 0 : draft.progress }) }}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
      <label className="grid min-w-0 gap-1.5 font-semibold">Date<input className={`${field} min-w-0`} required type="date" value={draft.date} onChange={e => setDraft({ ...draft, date: e.target.value })}/></label>
    </div>
    <label className="grid gap-1 font-semibold"><span className="flex justify-between">Progress <span>{draft.progress}%</span></span><input aria-label="Progress percentage" className="h-11 w-full accent-[#537760]" type="range" min="0" max="100" step="5" value={draft.progress} onChange={e => { const progress = Number(e.target.value); setDraft({ ...draft, progress, status: progress === 100 ? 'Completed' : (draft.status === 'Completed' || (draft.status === 'Planned' && progress > 0)) ? 'In progress' : draft.status }) }}/></label>
  </div>

  return <>
    <div className="mx-auto min-h-dvh max-w-[480px] bg-paper text-ink shadow-[0_0_0_1px_var(--line),0_12px_60px_#111a1219] print:hidden">
      <div>
        <header className="sticky top-0 z-20 border-b border-line bg-paper pt-[env(safe-area-inset-top)]">
          <div className="flex min-h-16 items-center justify-between gap-2 px-4">
            <button onClick={() => go('Overview')} className="flex min-h-11 items-center gap-2"><span className="grid size-8 place-items-center rounded-[10px] bg-[#315542] text-white"><Icon name="logo" size={18}/></span><span className="font-display text-[25px] tracking-[-.06em]">Persona.</span></button>
            <div className="flex items-center gap-2">
              <button onClick={() => setDark(!dark)} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} aria-pressed={dark} className={iconButton}><Icon name={dark ? 'sun' : 'moon'} size={19}/></button>
              <button onClick={() => setModal('reminders')} aria-label="Reminders" className={`${iconButton} relative`}><Icon name="bell" size={19}/>{reminders && <span className="absolute right-2 top-2 size-2 rounded-full bg-[#80a388]"/>}</button>
              <button onClick={() => setModal('settings')} aria-label="Settings" className={iconButton}><Icon name="settings" size={19}/></button>
            </div>
          </div>
        </header>

        <main className="px-4 pt-5 pb-[calc(8.5rem+env(safe-area-inset-bottom))]">
          {offline && <div role="status" className={`${card} mb-4 px-4 py-3 text-muted`}><strong className="text-ink">Offline.</strong> Your archive still opens and saves on this device. Dictation may need a connection.</div>}
          {saveFailed && <div role="alert" className={`${card} mb-4 px-4 py-3 text-muted`}><strong className="text-ink">Changes are not being saved.</strong> This browser is blocking storage or is out of space, so new changes will be lost when you close the page.</div>}
          {reminderDue && <div role="status" className={`${card} mb-4 p-4`}><p className="font-bold">Time for your daily reflection</p><p className="mt-1 text-muted">What do you want to remember about today?</p><div className="mt-3 flex flex-wrap gap-2"><button className={primary} onClick={() => { setReminderDue(false); capture(); setDraft(blank('Personal', 'Reflection')) }}>Write a reflection</button><button className={outline} onClick={() => setReminderDue(false)}>Dismiss</button></div></div>}
          {section === 'Overview' && <>
            <section className="relative isolate overflow-hidden rounded-[22px] border border-[#dce4d5] bg-[#e8eee1] px-5 py-6 text-[#232d23]">
              <Botanical/>
              <div className="relative max-w-[570px]">
                <p className={`${eyebrow} flex items-center gap-2.5 text-[#47604a]`}><Icon name="calendar" size={16}/>{longDate}</p>
                <h1 className="mt-3.5 break-words font-display text-[2.5rem] leading-[1.08] tracking-[-.052em]">{firstName ? 'Welcome back, ' : 'Welcome '}<em className="font-normal text-[#365842]">{firstName || 'back'}.</em></h1>
                <p className="mt-3 max-w-[370px] text-base leading-relaxed text-[#4a5a4a]">A quiet space for the moments, goals, and little things that make up your life.</p>
              </div>
            </section>
            <section aria-labelledby="glance" className="mt-7">
              <div className="mb-3.5 flex items-baseline justify-between gap-3"><h2 id="glance" className="font-display text-[27px] tracking-[-.03em]">At a glance</h2><span className="text-muted">All time</span></div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Archive entries', value: entries.length, icon: 'journal', color: 'bg-[#e8eee4] text-[#42624b]', hint: 'Moments documented', click: () => go('Timeline') },
                  { label: 'In progress', value: active.length, icon: 'target', color: 'bg-[#eeebe1] text-[#695838]', hint: 'Things you’re working on', click: () => { go('Timeline'); setStatus('In progress') } },
                  { label: 'Achievements', value: achievements.length, icon: 'award', color: 'bg-[#f2e9d7] text-[#775924]', hint: 'Milestones worth keeping', click: () => { go('Timeline'); setFilter('Achievement'); setStatus('Completed') } },
                ].map(m => <button key={m.label} onClick={m.click} aria-label={`${m.value} ${m.label}. ${m.hint}`} className={`${card} flex min-w-0 flex-col items-start gap-2 p-2.5 text-left hover:bg-wash min-[360px]:p-3`}><span className={`grid size-8 shrink-0 place-items-center rounded-lg ${m.color}`}><Icon name={m.icon} size={17}/></span><span className="font-display text-[30px] leading-none">{m.value}</span><span className="break-words font-semibold leading-tight tracking-tight text-muted">{m.label}</span></button>)}
              </div>
            </section>
            <div className="mt-5 grid items-start gap-5">
              <section aria-labelledby="recent">
                <div className="mb-2.5 flex min-h-11 flex-wrap items-center justify-between gap-x-2"><h2 id="recent" className="font-display text-[27px] tracking-[-.03em]">Recent entries</h2><button className="inline-flex min-h-11 items-center gap-2 font-bold text-accent hover:underline" onClick={() => go('Timeline')}>View timeline <Icon name="arrow" size={16}/></button></div>
                <div className={`${card} divide-y divide-line overflow-hidden`}>{sorted.length ? sorted.slice(0, 4).map(entry => <EntryRow key={entry.id} entry={entry} open={() => openEntry(entry)}/>) : <p className="p-5 text-muted">Nothing here yet. Tap Capture to add your first moment.</p>}</div>
              </section>
              <section aria-labelledby="monthly">
                <div className="mb-2.5 flex min-h-11 items-center"><h2 id="monthly" className="font-display text-[27px] tracking-[-.03em]">This month</h2></div>
                <div className="relative isolate overflow-hidden rounded-2xl bg-[#294936] p-5 text-[#faf8ed] xl:p-6"><Orbits/><div className="relative"><p className={`${eyebrow} flex items-center gap-2 text-[#d6e3d0]`}><Icon name="calendar" size={16}/>{monthName} {year}</p><h3 className="mt-3 max-w-[260px] break-words font-display text-[28px] leading-[1.17]">{plan || 'Set a direction for the month.'}</h3><p className="mt-2.5 text-[#e0e8dc]">{monthly.length} {monthly.length === 1 ? 'entry' : 'entries'} in your archive this month.</p><button onClick={openPlan} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#e8eee1] px-3.5 font-bold text-[#2c4a36] hover:bg-white">Monthly plan <Icon name="arrow" size={16}/></button></div></div>
                <button onClick={openReflection} className={`${card} mt-3.5 flex w-full items-center gap-3 p-3.5 text-left hover:bg-wash`}><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#ecebe3] text-[#53634f]"><Icon name="pen" size={19}/></span><span className="flex-1"><span className="block font-bold">Monthly reflection</span><span className="block text-muted">{reflection ? 'Revisit what you noticed' : 'Pause and look back'}</span></span><Icon name="chevron" size={16}/></button>
              </section>
            </div>
          </>}

          {(section === 'Personal' || section === 'Work' || section === 'Timeline') && <>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
              <div><p className={`${eyebrow} mb-2 text-accent`}>{section === 'Timeline' ? 'Your life archive' : 'Your workspace'}</p><h1 className="font-display text-[clamp(2.6rem,5vw,4rem)] leading-tight tracking-[-.05em]">{section}</h1><p className="mt-2 text-base text-muted">{section === 'Personal' ? 'Make room for interests, intentions, and everyday moments.' : section === 'Work' ? 'Keep a record of your projects, goals, accomplishments, and learning.' : 'Find the moments you’ve kept, in the order they happened.'}</p></div>
              {section === 'Work' && <button className={outline} onClick={() => setModal('export')}><Icon name="download" size={18}/> Professional export</button>}
              {section === 'Personal' && <button className={outline} onClick={capture}><Icon name="plus" size={18}/> New entry</button>}
            </div>
            <div className="mb-4 flex gap-2">
              <label className="relative min-w-0 flex-1"><span className="sr-only">Search</span><span className="pointer-events-none absolute left-3 top-3 text-muted"><Icon name="search" size={19}/></span><input type="search" placeholder="Search your archive" className={`${field} bg-panel pl-10`} value={query} onChange={e => setQuery(e.target.value)}/></label>
              <button className={outline} aria-expanded={showFilters} aria-controls="archive-filters" onClick={() => setShowFilters(!showFilters)}>Filters{[area !== 'All areas', filter !== 'All types', status !== 'All statuses'].filter(Boolean).length > 0 && <span className="rounded-full bg-wash px-2 text-accent">{[area !== 'All areas', filter !== 'All types', status !== 'All statuses'].filter(Boolean).length}</span>}</button>
            </div>
            <div id="archive-filters" hidden={!showFilters} className={`${card} mb-5 ${showFilters ? 'grid' : 'hidden'} grid-cols-2 gap-3 p-3`}>
              {section === 'Timeline' && <label className="grid gap-1 font-semibold">Area<select className={field} value={area} onChange={e => setArea(e.target.value)}>{['All areas', 'Personal', 'Work'].map(v => <option key={v}>{v}</option>)}</select></label>}
              <label className="grid gap-1 font-semibold">Type<select className={field} value={filter} onChange={e => setFilter(e.target.value)}>{['All types', ...kinds].map(v => <option key={v}>{v}</option>)}</select></label>
              <label className="grid gap-1 font-semibold">Status<select className={field} value={status} onChange={e => setStatus(e.target.value)}>{['All statuses', ...statuses].map(v => <option key={v}>{v}</option>)}</select></label>
            </div>
            <p className="mb-3 text-muted" aria-live="polite">{visible.length} {visible.length === 1 ? 'entry' : 'entries'}</p>
            {visible.length ? <div className={`${card} divide-y divide-line overflow-hidden`}>{visible.map(entry => <EntryRow key={entry.id} entry={entry} open={() => openEntry(entry)}/>)}</div> : <div className={`${card} p-8 text-center`}><div className="mx-auto mb-3 grid size-12 place-items-center rounded-xl bg-wash text-accent"><Icon name="search"/></div><h2 className="font-display text-2xl">{filtering ? 'No entries found' : 'Nothing here yet'}</h2><p className="mt-2 text-muted">{filtering ? 'Try a different search or clear your filters.' : 'Tap Capture to add your first moment.'}</p>{filtering && <button className={`${outline} mt-4`} onClick={() => { setQuery(''); setFilter('All types'); setStatus('All statuses'); setArea('All areas') }}>Clear filters</button>}</div>}
          </>}

          {section === 'Wrapped' && <>
            <section className="relative isolate overflow-hidden rounded-[22px] bg-[#294936] p-6 text-[#faf8ed] sm:p-10"><Orbits/><div className="relative"><p className={`${eyebrow} text-[#d6e3d0]`}>Your year in review</p><h1 className="mt-3 font-display text-[clamp(2.7rem,6vw,5rem)] leading-none tracking-[-.05em]">{year} <em>Wrapped</em></h1><p className="mt-4 text-base text-[#e0e8dc]">A look at what you did, what you learned, and what mattered to you.</p><button onClick={() => { setShareAchievements(false); setModal('share') }} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#e8eee1] px-4 font-bold text-[#294936] hover:bg-white"><Icon name="share" size={18}/> Sharing controls</button></div></section>
            <div className="my-5 grid grid-cols-3 gap-2">{[['Moments', annual.length], ['Achievements', annualAwards.length], ['Reflections', annual.filter(e => e.kind === 'Reflection').length]].map(([label, value]) => <div key={label} className={`${card} min-w-0 p-2.5 min-[360px]:p-3`}><p className="break-words leading-tight tracking-tight text-muted">{label}</p><p className="mt-1 font-display text-4xl">{value}</p></div>)}</div>
            <h2 className="mb-3 font-display text-[27px]">Milestones</h2><div className={`${card} divide-y divide-line overflow-hidden`}>{annualAwards.length ? annualAwards.map(entry => <EntryRow key={entry.id} entry={entry} open={() => openEntry(entry)}/>) : <p className="p-5 text-muted">No achievements recorded for {year} yet.</p>}</div>
          </>}
          <footer className="mt-8 flex items-center gap-2 border-t border-line pt-4 text-muted"><Icon name="lock" size={15}/> Your archive is private by default.</footer>
        </main>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-[480px] justify-end px-4"><button onClick={capture} className={`${primary} pointer-events-auto min-h-12 rounded-full px-5 shadow-lg`}><Icon name="plus" size={19}/> Capture</button></div>
      <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-20 mx-auto grid max-w-[480px] grid-cols-5 border-t border-line bg-rail pt-1 pb-[max(.25rem,env(safe-area-inset-bottom))]">{sections.map(s => <button key={s} onClick={() => go(s)} aria-current={section === s ? 'page' : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg text-sm font-semibold tracking-tight ${section === s ? 'bg-wash text-accent' : 'text-muted hover:bg-panel'}`}><Icon name={s.toLowerCase()} size={19}/>{s}</button>)}</nav>
      {notice && <div role="status" className="fixed bottom-[calc(8rem+env(safe-area-inset-bottom))] left-1/2 z-30 w-max max-w-[min(440px,calc(100%-2rem))] -translate-x-1/2 rounded-xl bg-[#294936] px-4 py-3 text-white shadow-lg">{notice}</div>}
    </div>

    {modal === 'detail' && editing && <Dialog title={editing.title} description={`${editing.area} · ${editing.kind} · ${dateLabel(editing.date)}`} close={close}>
      <div className={`${card} p-5`}>
        <div className="flex items-center justify-between gap-3"><span className="rounded-full bg-wash px-3 py-1 font-bold text-accent">{editing.status}</span><span className="font-bold">{editing.progress}%</span></div>
        <progress aria-label="Entry progress" value={editing.progress} max={100} className="mt-3 block h-2 w-full accent-[#537760]"/>
        <h3 className="mt-5 font-bold">Notes</h3><p className="mt-2 whitespace-pre-wrap break-words leading-relaxed text-muted">{editing.note || 'No notes for this entry yet.'}</p>
      </div>
      <button className={`${primary} mt-4 w-full`} onClick={() => { setDraft(editing); setModal('entry') }}><Icon name="pen" size={17}/> Edit entry</button>
      <h3 className="mb-3 mt-6 font-display text-2xl">Activity history</h3>
      <ol className={`${card} divide-y divide-line`}>{[...editing.history].reverse().map((h,i) => <li key={i} className="break-words p-3 text-muted"><strong className="text-ink">{dateLabel(h.date)}</strong> · {h.text}</li>)}</ol>
      {notice && <p role="status" className="mt-4 text-accent">{notice}</p>}
      {confirming === 'delete' ? <div role="alert" className={`${card} mt-6 p-4`}><p className="font-bold">Delete this entry and its history?</p><p className="mt-1 text-muted">This can’t be undone.</p><div className="mt-3 flex flex-wrap gap-2"><button className={danger} onClick={() => deleteEntry(editing)}>Delete entry</button><button className={outline} onClick={() => setConfirming(null)}>Keep it</button></div></div> : <button className={`${outline} mt-6 w-full`} onClick={() => setConfirming('delete')}><Icon name="trash" size={17}/> Delete entry</button>}
    </Dialog>}
    {(modal === 'capture' || modal === 'entry') && <Dialog title={modal === 'capture' ? 'Capture a moment' : 'Edit entry'} description={modal === 'capture' ? 'Keep a thought, a milestone, or something you want to do.' : 'Update this entry without losing its history.'} close={modal === 'entry' ? () => setModal('detail') : close}>
      <form onSubmit={save}>
        {modal === 'capture' && <div className="mb-4">
          <div className="mb-3 flex gap-2" aria-label="Capture method">{(['Text', 'Audio'] as const).map(m => <button type="button" key={m} aria-pressed={method === m} className={method === m ? primary : outline} onClick={() => { setMethod(m); dictation.reset(); setSuggest(false) }}><Icon name={m === 'Text' ? 'pen' : 'mic'} size={18}/>{m}</button>)}</div>
          {method === 'Audio' && <div className={`${card} p-4`}>{!dictation.supported ? <p className="text-muted">This browser can’t turn speech into text. Try Chrome, Edge or Safari, or type your note below.</p> : <>
            <p className="mb-2 text-muted">Speak and your words are added to Notes. Your browser does the transcription and may send the audio to its own speech service. Persona doesn’t keep a recording.</p>
            {(dictation.state === 'idle' || dictation.state === 'done' || dictation.state === 'error') && <>
              {dictation.state === 'done' && <p role="status" className="mb-2 flex items-center gap-2 text-accent"><Icon name="check" size={17}/> Added to Notes.</p>}
              {dictation.state === 'error' && <p role="alert" className="mb-2">{dictation.error}</p>}
              <button type="button" className={outline} onClick={dictation.start}><Icon name="mic" size={18}/> {dictation.state === 'idle' ? 'Start recording' : dictation.state === 'done' ? 'Record more' : 'Try again'}</button>
            </>}
            {dictation.state === 'recording' && <button type="button" className={primary} onClick={dictation.stop}>Stop recording · {Math.floor(dictation.seconds / 60)}:{String(dictation.seconds % 60).padStart(2, '0')}</button>}
            {dictation.state === 'stopping' && <p role="status" className="flex items-center gap-2"><span className="size-4 animate-spin rounded-full border-2 border-line border-t-accent"/> Finishing…</p>}
            {dictation.interim && <p className="mt-2 italic text-muted">{dictation.interim}</p>}
          </>}</div>}
        </div>}
        {entryFields}
        {modal === 'capture' && <div className="mt-3">
          {!suggest ? <button type="button" className={outline} onClick={() => { if (draft.note.trim()) setSuggest(true) }} disabled={!draft.note.trim()} style={{ opacity: draft.note.trim() ? 1 : .7 }}><Icon name="wrapped" size={18}/> Suggest title and type</button> : <div className="rounded-xl border border-line bg-wash p-4"><p className="font-bold">Suggestion</p><p className="mt-1 text-muted">File this as {suggestedKind} in {suggestion.area ?? draft.area}{!draft.title.trim() ? ` with the title “${suggestion.title}”` : ''}. This is a guess from the words in your note, made on this device.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" className={primary} onClick={() => { setDraft(d => ({ ...d, title: d.title.trim() || suggestion.title, kind: suggestedKind, area: suggestion.area ?? d.area, ...(suggestedKind === 'Reflection' || suggestedKind === 'Achievement' ? { status: 'Completed' as const, progress: 100 } : {}) })); setSuggest(false) }}>Use suggestion</button><button type="button" className={outline} onClick={() => setSuggest(false)}>Dismiss</button></div></div>}
        </div>}
        <div className="mt-5"><button className={`${primary} w-full disabled:opacity-60`} type="submit" disabled={recording}>{recording ? 'Stop recording to save' : modal === 'entry' ? 'Save changes' : 'Save private entry'}</button></div>
      </form>
    </Dialog>}

    {modal === 'plan' && <Dialog title={`${monthName} plan`} description="Give this month a direction you can come back to." close={close}><form className="grid gap-4" onSubmit={e => { e.preventDefault(); setPlans(all => ({ ...all, [month]: planDraft.trim() })); close(); setNotice('Monthly plan saved.') }}><label className="grid gap-2 font-semibold">Monthly focus<input className={field} value={planDraft} maxLength={100} onChange={e => setPlanDraft(e.target.value)}/></label><p className="text-muted">In progress this month: {monthly.filter(e => e.status === 'In progress').length}</p><div className="flex flex-wrap justify-between gap-2"><button type="button" className={outline} onClick={openReflection}>Monthly reflection</button><button className={primary}>Save plan</button></div></form></Dialog>}
    {modal === 'reflection' && <Dialog title={`${monthName} reflection`} description="What stayed with you? What would you do differently?" close={close}><form className="grid gap-4" onSubmit={e => {
      e.preventDefault(); const note = reflectDraft.trim(); if (!note) return
      const id = reflectionId
      setEntries(items => { const previous = items.find(item => item.id === id); return previous ? items.map(item => item.id === id ? { ...item, note, history: note === item.note ? item.history : [...item.history, { date: today, text: 'Updated monthly reflection' }] } : item) : [{ ...blank('Personal', 'Reflection'), title: `${monthName} reflection`, note, id, history: [{ date: today, text: 'Added monthly reflection' }] }, ...items] })
      close(); setNotice('Monthly reflection saved privately.')
    }}><label className="grid gap-2 font-semibold">Your reflection<textarea className={`${field} min-h-36`} required value={reflectDraft} placeholder="This month, I noticed…" onChange={e => setReflectDraft(e.target.value)}/></label><button disabled={!reflectDraft.trim()} className={`${primary} justify-self-end disabled:opacity-60`}>Save reflection</button></form></Dialog>}
    {modal === 'settings' && <Dialog title="Settings" description="Manage your archive and preferences." close={close}><div className="grid gap-3">
      <label className="grid gap-1.5 font-semibold">Your name<input className={field} value={name} maxLength={45} onChange={e => setName(e.target.value)}/></label>
      <button className={outline} aria-pressed={dark} onClick={() => setDark(!dark)}><Icon name={dark ? 'sun' : 'moon'} size={18}/>{dark ? 'Switch to light mode' : 'Switch to dark mode'}</button>
      {([{ name: 'Reminders', icon: 'bell', target: 'reminders' }, { name: 'Privacy', icon: 'lock', target: 'privacy' }, { name: 'Welcome and onboarding', icon: 'logo', target: 'welcome' }] as const).map(item => <button key={item.target} className={`${outline} justify-start!`} onClick={() => { setOnboarding(0); setConfirming(null); setModal(item.target) }}><Icon name={item.icon} size={18}/>{item.name}<span className="ml-auto"><Icon name="chevron" size={16}/></span></button>)}
      <p className="text-muted">Everything is saved in this browser on this device. Clearing your browser’s site data removes it.</p>
      {(['samples', 'all'] as const).map(what => what === 'samples' && !samples.length ? null : confirming === what
        ? <div key={what} role="alert" className={`${card} p-4`}><p className="font-bold">{what === 'samples' ? `Remove ${samples.length} sample ${samples.length === 1 ? 'entry' : 'entries'}?` : 'Erase all entries, plans and settings?'}</p><p className="mt-1 text-muted">{what === 'samples' ? 'Entries you added or edited stay.' : 'This can’t be undone.'}</p><div className="mt-3 flex flex-wrap gap-2"><button className={danger} onClick={() => { if (what === 'all') { eraseAll(); return } setEntries(items => items.filter(e => !isUntouchedSample(e))); close(); setNotice('Sample entries removed.') }}>{what === 'samples' ? 'Remove samples' : 'Erase everything'}</button><button className={outline} onClick={() => setConfirming(null)}>Cancel</button></div></div>
        : <button key={what} className={`${outline} justify-start!`} onClick={() => setConfirming(what)}><Icon name="trash" size={18}/>{what === 'samples' ? 'Remove sample entries' : 'Erase everything on this device'}</button>)}
    </div></Dialog>}
    {modal === 'reminders' && <Dialog title="Reminders" description="Get a daily nudge to check in with your archive. It appears while Persona is open, or the next time you open it that day." close={saveReminder}><div className="grid gap-4"><label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className="size-5 accent-[#537760]" checked={reminders} onChange={e => toggleReminders(e.target.checked)}/> Daily reflection reminder</label>{reminders && <label className="grid gap-1 font-semibold">Reminder time<input type="time" className={field} value={reminderTime} onChange={e => { setRemindedOn(today); setReminderTime(e.target.value) }}/></label>}<button className={`${primary} justify-self-end`} onClick={saveReminder}>Done</button></div></Dialog>}
    {modal === 'privacy' && <Dialog title="Private by default" description="Your archive is yours." close={close}><div className="grid gap-3 text-muted"><p>Your entries are saved in this browser on this device. There’s no account, cloud storage, or AI service. Anyone who can use this browser profile can open them.</p><p>Sharing only copies the Wrapped summary you approve. Professional exports are created only when you download or print them.</p><p>If you dictate a note, your browser may send the audio to its own speech service. Persona never stores the recording.</p><p>Clearing your browser’s site data erases your archive. You can also erase it in Settings.</p></div><button className={`${primary} mt-5`} onClick={close}>Got it</button></Dialog>}
    {modal === 'welcome' && <Dialog title={['Welcome to Persona', 'Give each moment a place', 'Your archive stays private'][onboarding]} description={['A quiet place to keep track of what you care about, what you do, and what you learn.', 'Explore your Personal and Work spaces, or capture a thought whenever it comes to you.', 'Everything you write is saved in this browser on this device. Persona doesn’t upload or share it.'][onboarding]} close={close}>
      <div className="relative isolate mb-4 min-h-35 overflow-hidden rounded-2xl bg-[#e8eee1] p-5 text-[#305441]"><Botanical/><div className="relative grid size-12 place-items-center rounded-xl bg-[#315542] text-white"><Icon name={['logo', 'journal', 'lock'][onboarding]} size={23}/></div><p className="relative mt-3 font-bold">Step {onboarding + 1} of 3</p></div><div className="flex flex-wrap justify-between gap-2"><button className={outline} onClick={() => onboarding > 0 ? setOnboarding(onboarding - 1) : close()}>{onboarding > 0 ? 'Back' : 'Skip for now'}</button><button className={primary} onClick={() => onboarding < 2 ? setOnboarding(onboarding + 1) : openProfile()}>{onboarding < 2 ? 'Continue' : 'Set up your archive'}</button></div>
    </Dialog>}
    {modal === 'profile' && <Dialog title="Set up your archive" description="You can change this later in Settings." close={close}>
      <form className="grid gap-4" onSubmit={e => { e.preventDefault(); setName(nameDraft.trim()); if (startEmpty) setEntries(items => items.filter(item => !isUntouchedSample(item))); close(); go('Overview'); setNotice('Your archive is ready.') }}>
        <label className="grid gap-1.5 font-semibold">What should we call you?<input className={field} value={nameDraft} maxLength={45} autoComplete="given-name" placeholder="Your name" onChange={e => setNameDraft(e.target.value)}/></label>
        {samples.length > 0 && <fieldset><legend className="mb-1 font-semibold">How would you like to start?</legend>{([['With the sample entries', false], ['With an empty archive', true]] as const).map(([label, empty]) => <label key={label} className="flex min-h-11 items-center gap-3"><input type="radio" name="start" className="size-5 accent-[#537760]" checked={startEmpty === empty} onChange={() => setStartEmpty(empty)}/> {label}</label>)}</fieldset>}
        <button className={primary}>Open my archive</button>
      </form>
    </Dialog>}
    {modal === 'export' && <Dialog title="Professional export" description="Preview your Work entries before exporting. Personal entries are excluded." close={close}>
      <div className="mb-4 flex gap-2" aria-label="Export format">{(['Excel', 'PDF'] as const).map(t => <button key={t} aria-pressed={exportType === t} className={exportType === t ? primary : outline} onClick={() => setExportType(t)}>{t}</button>)}</div>
      <div className={`${card} overflow-auto`}><table className="w-full text-left"><caption className="px-3 py-2 text-left font-bold">{work.length} Work entries · {exportType} preview</caption><thead className="bg-wash"><tr>{['Title', 'Status', 'Progress'].map(s => <th key={s} className="px-3 py-2">{s}</th>)}</tr></thead><tbody>{work.map(e => <tr key={e.id} className="border-t border-line"><td className="px-3 py-2">{e.title}</td><td className="px-3 py-2">{e.status}</td><td className="px-3 py-2">{e.progress}%</td></tr>)}</tbody></table></div>
      <p className="my-3 text-muted">{exportType === 'Excel' ? 'Downloads a CSV you can open in Excel.' : 'Opens the browser print dialog. Choose Save as PDF where available.'}</p><button className={primary} onClick={exportType === 'Excel' ? downloadExcel : () => { close(); requestAnimationFrame(() => requestAnimationFrame(() => window.print())) }}><Icon name="download" size={18}/>{exportType === 'Excel' ? 'Download CSV' : 'Print / Save as PDF'}</button>{notice && <p className="mt-3 text-accent" role="status">{notice}</p>}
    </Dialog>}
    {modal === 'share' && <Dialog title="Share your Wrapped" description="Nothing is posted automatically. Choose what appears in the summary before copying it." close={close}>
      <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className="size-5 accent-[#537760]" checked={shareAchievements} onChange={e => setShareAchievements(e.target.checked)}/> Include achievement titles</label><div className={`${card} my-3 whitespace-pre-wrap break-words p-4`}>{shareText}</div><button className={primary} onClick={copyShare}><Icon name="share" size={18}/>Copy approved summary</button>{notice && <p className="mt-3 text-accent" role="status">{notice}</p>}
    </Dialog>}
    <div className="hidden p-8 text-black print:block"><h1 className="mb-2 font-display text-4xl">Persona · Professional archive</h1><p className="mb-5">{longDate} · {work.length} Work entries</p><table className="w-full text-left"><thead><tr>{['Date', 'Title', 'Type', 'Status', 'Progress', 'Notes'].map(h => <th className="border-b p-2" key={h}>{h}</th>)}</tr></thead><tbody>{work.map(e => <tr className="break-inside-avoid border-b" key={e.id}>{[e.date,e.title,e.kind,e.status,`${e.progress}%`,e.note].map((v,i) => <td key={i} className="p-2">{v}</td>)}</tr>)}</tbody></table></div>
  </>
}
