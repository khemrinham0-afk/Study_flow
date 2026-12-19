import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle, ArrowDown, ArrowUp, Bell, BookOpen, CalendarDays, Check, CheckCircle2,
  ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock3, Eye, EyeOff, FileImage,
  LayoutDashboard, ListTodo, LogOut, Menu, Monitor, Moon, Palette, PanelLeftClose,
  PanelLeftOpen, Plus, RotateCcw, Search, Settings, Sparkles, Sun, TrendingUp, Trash2,
  Type, Upload, X,
} from 'lucide-react'
import { initialAssignments, initialSubjects, initialTimetable, localDate, shiftDate } from './data'
import { parseScheduleDays, parseScheduleFile, parseTextSchedule } from './scheduleImport'
import { LanguageContext, translate, useT } from './i18n'
import Timetable from './Timetable'

const StudyHoursChart = lazy(() => import('./Charts').then((module) => ({ default: module.StudyHoursChart })))
const CompletionChart = lazy(() => import('./Charts').then((module) => ({ default: module.CompletionChart })))
const navigation = [
  ['Dashboard', LayoutDashboard], ['Assignments', ListTodo], ['Subjects', BookOpen],
  ['Calendar', CalendarDays], ['My Timetable', CalendarDays], ['Smart schedule', Sparkles], ['Analytics', TrendingUp],
  ['Assignment scanner', FileImage],
]
const priorities = ['High', 'Medium', 'Low']
const statuses = ['Not Started', 'In Progress', 'Completed']
const colors = ['#6366f1', '#0891b2', '#f59e0b', '#ec4899', '#10b981', '#8b5cf6', '#f97316', '#64748b']
const storageKey = 'studyflow.workspace.v1'
const themeKey = 'studyflow.theme'
const appearanceKey = 'studyflow.appearance.v1'
const languageKey = 'studyflow.language'
const accountKey = 'studyflow.account.v1'
const accountSessionKey = 'studyflow.account.session'
const reminderSettingsKey = 'studyflow.reminders.v1'
const notifiedRemindersKey = 'studyflow.notified-reminders.v1'
const dashboardWidgetIds = ['total', 'pending', 'completed', 'upcoming', 'progress', 'activity', 'schedule']
const defaultAppearance = {
  themeMode: 'system',
  colorPreset: 'ocean-blue',
  layout: 'default',
  sidebar: 'expanded',
  typography: 'modern',
  fontSize: 'medium',
  radius: 'medium',
  cardStyle: 'elevated',
  animations: true,
  dashboardOrder: dashboardWidgetIds,
  dashboardVisible: dashboardWidgetIds,
}
const today = localDate()
const khmerMonths = ['មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ']
const khmerWeekdays = ['ថ្ងៃអាទិត្យ', 'ថ្ងៃចន្ទ', 'ថ្ងៃអង្គារ', 'ថ្ងៃពុធ', 'ថ្ងៃព្រហស្បតិ៍', 'ថ្ងៃសុក្រ', 'ថ្ងៃសៅរ៍']
const shortKhmerWeekdays = ['អាទិ', 'ចន្ទ', 'អង្គ', 'ពុធ', 'ព្រហ', 'សុក្រ', 'សៅរ៍']

function normalizeProfile(value) {
  const profile = value && typeof value === 'object' ? value : {}
  const photo = typeof profile.photo === 'string' && /^data:image\/(?:jpeg|png|webp);base64,/i.test(profile.photo)
    ? profile.photo
    : ''
  return {
    name: typeof profile.name === 'string' ? profile.name.slice(0, 80) : '',
    university: typeof profile.university === 'string' ? profile.university.slice(0, 120) : '',
    department: typeof profile.department === 'string' ? profile.department.slice(0, 120) : '',
    photo,
  }
}

function normalizeTimetableImage(value) {
  return typeof value === 'string' && /^data:image\/(?:jpeg|png|webp);base64,/i.test(value) ? value : ''
}

function profileInitials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'S'
}

async function prepareProfilePhoto(file) {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.')
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose an image smaller than 5 MB.')
  if (typeof createImageBitmap !== 'function') throw new Error('This browser cannot process profile photos.')

  const bitmap = await createImageBitmap(file)
  try {
    const side = Math.min(bitmap.width, bitmap.height)
    if (!side) throw new Error('The image has invalid dimensions.')
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const context = canvas.getContext('2d')
    if (!context) throw new Error('The browser could not prepare this image.')
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256)
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally {
    bitmap.close()
  }
}

function readWorkspace() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (!saved) return { assignments: initialAssignments, subjects: initialSubjects, sessions: [], classes: [], timetable: initialTimetable, timetableImage: '', profile: normalizeProfile(), warning: '' }
    const value = JSON.parse(saved)
    if (!Array.isArray(value.assignments) || !Array.isArray(value.subjects) || !Array.isArray(value.sessions)) {
      throw new Error('Saved StudyFlow data has an unexpected format.')
    }
    const timetable = Array.isArray(value.timetable) ? value.timetable : initialTimetable
    const starterSubjectIds = new Set([
      'subject-calculus',
      'subject-data-structures',
      'subject-physics',
      'subject-english',
    ])
    const hasStarterSubjects = value.subjects.length === 4
      && value.subjects.every((subject) => starterSubjectIds.has(subject.id))
    if (hasStarterSubjects) {
      const subjectMigration = {
        'subject-calculus': 'subject-advanced-programming',
        'subject-data-structures': 'subject-data-structures',
        'subject-physics': 'subject-data-communication',
        'subject-english': 'subject-english',
      }
      const assignments = value.assignments.map((assignment) => ({
        ...assignment,
        subjectId: subjectMigration[assignment.subjectId] ?? assignment.subjectId,
      }))
      return {
        assignments,
        subjects: initialSubjects,
        sessions: value.sessions,
        classes: Array.isArray(value.classes) ? value.classes : [],
        timetable,
        timetableImage: normalizeTimetableImage(value.timetableImage),
        profile: normalizeProfile(value.profile),
        warning: '',
      }
    }
    return { assignments: value.assignments, subjects: value.subjects, sessions: value.sessions, classes: Array.isArray(value.classes) ? value.classes : [], timetable, timetableImage: normalizeTimetableImage(value.timetableImage), profile: normalizeProfile(value.profile), warning: '' }
  } catch (error) {
    return {
      assignments: initialAssignments, subjects: initialSubjects, sessions: [], classes: [], timetable: initialTimetable, timetableImage: '', profile: normalizeProfile(),
      warning: `Saved data could not be loaded: ${error.message}`,
    }
  }
}

function readTheme() {
  try {
    const saved = localStorage.getItem(themeKey)
    return ['dark', 'light', 'system'].includes(saved) ? saved : 'system'
  } catch {
    return 'system'
  }
}

function normalizeAppearance(value = {}) {
  value = value && typeof value === 'object' ? value : {}
  const allowed = {
    themeMode: ['dark', 'light', 'system'],
    colorPreset: ['neon-green', 'ocean-blue', 'royal-purple', 'sunset-orange', 'rose-pink', 'monochrome'],
    layout: ['default', 'compact', 'spacious'],
    sidebar: ['expanded', 'collapsed'],
    typography: ['modern', 'classic'],
    fontSize: ['small', 'medium', 'large'],
    radius: ['sharp', 'medium', 'rounded'],
    cardStyle: ['flat', 'elevated', 'glass'],
  }
  const settings = { ...defaultAppearance }
  Object.entries(allowed).forEach(([key, options]) => {
    if (options.includes(value[key])) settings[key] = value[key]
  })
  if (typeof value.animations === 'boolean') settings.animations = value.animations
  const order = Array.isArray(value.dashboardOrder) ? value.dashboardOrder : defaultAppearance.dashboardOrder
  settings.dashboardOrder = [...new Set(order.filter((id) => dashboardWidgetIds.includes(id)))]
  dashboardWidgetIds.forEach((id) => {
    if (!settings.dashboardOrder.includes(id)) settings.dashboardOrder.push(id)
  })
  const visible = Array.isArray(value.dashboardVisible) ? value.dashboardVisible : defaultAppearance.dashboardVisible
  settings.dashboardVisible = dashboardWidgetIds.filter((id) => visible.includes(id))
  return settings
}

function readAppearance() {
  try {
    const saved = localStorage.getItem(appearanceKey)
    if (saved) return normalizeAppearance(JSON.parse(saved))
    return normalizeAppearance({ themeMode: readTheme() })
  } catch {
    return normalizeAppearance()
  }
}

function readLanguage() {
  let language = 'en'
  try {
    language = localStorage.getItem(languageKey) === 'km' ? 'km' : 'en'
  } catch {
    language = 'en'
  }
  document.documentElement.lang = language
  return language
}

function readAccount() {
  try {
    const account = JSON.parse(localStorage.getItem(accountKey) || 'null')
    return account && typeof account.email === 'string' && typeof account.passwordHash === 'string'
      ? { ...account, access: 'all' }
      : null
  } catch {
    return null
  }
}

function readAccountSession(account) {
  if (!account) return false
  try {
    return sessionStorage.getItem(accountSessionKey) === account.email
  } catch {
    return false
  }
}

function bytesToBase64(bytes) {
  let binary = ''
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary)
}

function base64ToBytes(value) {
  const binary = atob(value)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

async function hashPassword(password, salt) {
  if (!window.crypto?.subtle) throw new Error('Secure browser cryptography is unavailable. Open StudyFlow on HTTPS or localhost.')
  const key = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await window.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
    key,
    256,
  )
  return bytesToBase64(new Uint8Array(bits))
}

function readReminderSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(reminderSettingsKey) || '{}')
    const allowedLeadTimes = [1, 24, 48, 168]
    return {
      enabled: saved.enabled === true,
      leadHours: allowedLeadTimes.includes(saved.leadHours) ? saved.leadHours : 24,
    }
  } catch {
    return { enabled: false, leadHours: 24 }
  }
}

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
function dateLabel(date, options = { month: 'short', day: 'numeric' }) {
  const language = document.documentElement.lang
  if (!date) return translate(language, 'No date')
  const value = new Date(`${date}T12:00:00`)
  if (language !== 'km') return value.toLocaleDateString(undefined, options)
  const parts = []
  if (options.weekday) parts.push(options.weekday === 'short' ? shortKhmerWeekdays[value.getDay()] : khmerWeekdays[value.getDay()])
  if (options.day) parts.push(String(value.getDate()))
  if (options.month) parts.push(khmerMonths[value.getMonth()])
  if (options.year) parts.push(String(value.getFullYear()))
  return parts.join(' ')
}
const getSubject = (subjects, id) => subjects.find((subject) => subject.id === id)
const isOverdue = (assignment) => assignment.status !== 'Completed' && assignment.due < today
const priorityRank = { High: 0, Medium: 1, Low: 2 }
const inputClass = 'field'

function Button({ children, variant = 'secondary', className = '', ...props }) {
  return <button className={`button button-${variant} ${className}`} {...props}>{children}</button>
}

function Card({ title, action, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && <div className="card-heading">{title && <h2>{title}</h2>}{action}</div>}
      {children}
    </section>
  )
}

function StatCard({ icon: Icon, label, value, note, tone }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${tone}`}><Icon size={19} /></div>
      <div className="stat-copy"><p>{label}</p><strong>{value}</strong><span>{note}</span></div>
    </div>
  )
}

function Empty({ children }) {
  return <div className="empty-state"><span className="empty-icon"><ListTodo size={20} /></span><p>{children}</p></div>
}

function AssignmentForm({ assignment, subjects, onClose, onSave, onDelete }) {
  const t = useT()
  const [form, setForm] = useState(() => ({
    title: '', subjectId: subjects[0]?.id ?? '', teacher: '', description: '',
    assigned: today, due: today, time: '23:59', priority: 'Medium', hours: 1,
    status: 'Not Started', ...assignment,
  }))
  const [error, setError] = useState('')
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const submit = (event) => {
    event.preventDefault()
    if (!form.title.trim()) return setError('Enter an assignment title.')
    if (!form.subjectId) return setError('Create a subject before adding an assignment.')
    if (!Number.isFinite(Number(form.hours)) || Number(form.hours) <= 0) return setError('Estimated hours must be greater than zero.')
    if (form.assigned && form.due && form.due < form.assigned) return setError('The due date cannot be before the assigned date.')
    onSave({ ...form, title: form.title.trim(), subjectId: form.subjectId, hours: Number(form.hours) })
  }
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form className="modal assignment-modal" onSubmit={submit}>
        <div className="modal-heading"><div><span className="eyebrow">{t(assignment ? 'KEEP MAKING PROGRESS' : 'MAKE A PLAN')}</span><h2>{t(assignment ? 'Edit assignment' : 'New assignment')}</h2></div><button type="button" className="icon-button" aria-label={t('Close')} onClick={onClose}><X size={19} /></button></div>
        <label className="form-field form-full">{t('Assignment title')}<input className={inputClass} autoFocus value={form.title} onChange={update('title')} placeholder={t('e.g. Research paper outline')} /></label>
        <div className="form-grid">
          <label className="form-field">{t('Subject')}<select className={inputClass} value={form.subjectId} onChange={update('subjectId')}><option value="">{t('Select a subject')}</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
          <label className="form-field">{t('Teacher')}<input className={inputClass} value={form.teacher} onChange={update('teacher')} placeholder={t('Optional')} /></label>
          <label className="form-field">{t('Assigned date')}<input className={inputClass} type="date" value={form.assigned} onChange={update('assigned')} /></label>
          <label className="form-field">{t('Due date')}<input className={inputClass} type="date" value={form.due} onChange={update('due')} /></label>
          <label className="form-field">{t('Due time')}<input className={inputClass} type="time" value={form.time} onChange={update('time')} /></label>
          <label className="form-field">{t('Estimated hours')}<input className={inputClass} type="number" min="0.5" step="0.5" value={form.hours} onChange={update('hours')} /></label>
          <label className="form-field">{t('Priority')}<select className={inputClass} value={form.priority} onChange={update('priority')}>{priorities.map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></label>
          <label className="form-field">{t('Status')}<select className={inputClass} value={form.status} onChange={update('status')}>{statuses.map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></label>
        </div>
        <label className="form-field form-full">{t('Description / instructions')}<textarea className={inputClass} rows="3" value={form.description} onChange={update('description')} placeholder={t('Add any useful instructions or notes')} /></label>
        {error && <p className="form-error"><AlertCircle size={15} />{t(error)}</p>}
        <div className="modal-actions">{assignment && <Button type="button" variant="danger" onClick={() => onDelete(assignment.id)}><Trash2 size={15} />{t('Delete')}</Button>}<span /><Button type="button" onClick={onClose}>{t('Cancel')}</Button><Button type="submit" variant="primary">{t(assignment ? 'Save changes' : 'Add assignment')}</Button></div>
      </form>
    </div>
  )
}

function SubjectForm({ subject, onClose, onSave }) {
  const t = useT()
  const [name, setName] = useState(subject?.name ?? '')
  const [color, setColor] = useState(subject?.color ?? colors[0])
  const [error, setError] = useState('')
  const submit = (event) => {
    event.preventDefault()
    if (!name.trim()) return setError('Enter a subject name.')
    onSave({ id: subject?.id ?? makeId(), name: name.trim(), color })
  }
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form className="modal subject-modal" onSubmit={submit}>
        <div className="modal-heading"><div><span className="eyebrow">{t('YOUR COURSEWORK')}</span><h2>{t(subject ? 'Edit subject' : 'Add a subject')}</h2></div><button type="button" className="icon-button" aria-label={t('Close')} onClick={onClose}><X size={19} /></button></div>
        <label className="form-field">{t('Subject name')}<input className={inputClass} autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder={t('e.g. Biology')} /></label>
        <div className="form-field"><span>{t('Choose a color')}</span><div className="color-options">{colors.map((value) => <button type="button" key={value} aria-label={t('Choose a color')} className={`color-choice ${color === value ? 'selected' : ''}`} style={{ backgroundColor: value }} onClick={() => setColor(value)} />)}</div></div>
        {error && <p className="form-error"><AlertCircle size={15} />{t(error)}</p>}
        <div className="modal-actions"><span /><Button type="button" onClick={onClose}>{t('Cancel')}</Button><Button type="submit" variant="primary">{t('Save subject')}</Button></div>
      </form>
    </div>
  )
}

function ProfileAvatar({ profile, size = '' }) {
  return (
    <span className={`profile-avatar ${size ? `profile-avatar-${size}` : ''}`}>
      {profile.photo ? <img src={profile.photo} alt="" /> : profileInitials(profile.name)}
    </span>
  )
}

function ProfileForm({ profile, onClose, onSave }) {
  const t = useT()
  const [form, setForm] = useState(profile)
  const [error, setError] = useState('')
  const [readingPhoto, setReadingPhoto] = useState(false)
  const photoInput = useRef(null)
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const readPhoto = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setReadingPhoto(true)
    try {
      const photo = await prepareProfilePhoto(file)
      setForm((current) => ({ ...current, photo }))
      setError('')
    } catch (photoError) {
      setError(`Could not use that photo: ${photoError.message}`)
    } finally {
      setReadingPhoto(false)
    }
  }
  const submit = (event) => {
    event.preventDefault()
    onSave({ ...form, name: form.name.trim(), university: form.university.trim(), department: form.department.trim() })
    onClose()
  }
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form className="modal profile-modal" onSubmit={submit} role="dialog" aria-modal="true" aria-label={t('Edit student profile')}>
        <div className="modal-heading"><div><span className="eyebrow">{t('MAKE IT YOURS')}</span><h2>{t('Student profile')}</h2></div><button type="button" className="icon-button" aria-label={t('Close')} onClick={onClose}><X size={19} /></button></div>
        <div className="profile-photo-editor">
          <ProfileAvatar profile={form} size="large" />
          <div className="profile-photo-actions">
            <Button type="button" onClick={() => photoInput.current?.click()} disabled={readingPhoto}><Upload size={15} />{readingPhoto ? t('Preparing photo…') : t('Upload photo')}</Button>
            {form.photo && <Button type="button" onClick={() => setForm((current) => ({ ...current, photo: '' }))}>{t('Remove photo')}</Button>}
            <input ref={photoInput} className="hidden-input" type="file" accept="image/*" aria-label={t('Choose profile photo')} onChange={readPhoto} />
            <p className="muted">{t('Square-cropped on this device. Maximum 5 MB.')}</p>
          </div>
        </div>
        <div className="form-grid">
          <label className="form-field form-full">{t('Name')}<input className={inputClass} autoFocus maxLength="80" value={form.name} onChange={update('name')} placeholder={t('Your name')} /></label>
          <label className="form-field">{t('University')}<input className={inputClass} maxLength="120" value={form.university} onChange={update('university')} placeholder={t('Your university')} /></label>
          <label className="form-field">{t('Department')}<input className={inputClass} maxLength="120" value={form.department} onChange={update('department')} placeholder={t('Your department')} /></label>
        </div>
        <p className="profile-privacy-note">{t('Profile details and photo stay in this browser on this device.')}</p>
        {error && <p className="form-error" role="alert"><AlertCircle size={15} />{t(error)}</p>}
        <div className="modal-actions"><span /><Button type="button" onClick={onClose}>{t('Cancel')}</Button><Button type="submit" variant="primary" disabled={readingPhoto}>{t('Save profile')}</Button></div>
      </form>
    </div>
  )
}

function AssignmentRow({ assignment, subject, onEdit, onStatus, showDate = true }) {
  const t = useT()
  const overdue = isOverdue(assignment)
  return (
    <article className="assignment-row">
      <span className="subject-dot" style={{ background: subject?.color ?? colors[7] }} />
      <div className="assignment-main"><button className="assignment-title" onClick={() => onEdit(assignment)}>{assignment.title}</button><p>{subject?.name ?? t('Unknown subject')}{assignment.teacher ? ` · ${assignment.teacher}` : ''}{assignment.description ? ` · ${assignment.description}` : ''}</p></div>
      {showDate && <div className={`assignment-date ${overdue ? 'text-danger' : ''}`}>{t(overdue ? 'Overdue' : 'Due')} {dateLabel(assignment.due)}<small>{assignment.time || '23:59'}</small></div>}
      <span className={`priority-badge priority-${(assignment.priority || 'Medium').toLowerCase()}`}>{t(assignment.priority || 'Medium')}</span>
      <select aria-label={t('Status for {title}', { title: assignment.title })} className={`status-select status-${assignment.status === 'Completed' ? 'done' : assignment.status === 'In Progress' ? 'progress' : 'todo'}`} value={assignment.status} onChange={(event) => onStatus(assignment.id, event.target.value)}>{statuses.map((status) => <option key={status} value={status}>{t(status)}</option>)}</select>
      <button className="icon-button row-edit" aria-label={t('Edit {title}', { title: assignment.title })} onClick={() => onEdit(assignment)}><Settings size={16} /></button>
    </article>
  )
}

function Dashboard({ assignments, subjects, sessions, onAdd, onEdit, onStatus, onNavigate, dashboardOrder, dashboardVisible }) {
  const t = useT()
  const stats = useMemo(() => {
    const completed = assignments.filter((item) => item.status === 'Completed').length
    const pending = assignments.filter((item) => item.status !== 'Completed').length
    const overdue = assignments.filter(isOverdue).length
    const nextWeek = shiftDate(today, 7)
    return { completed, pending, overdue, dueSoon: assignments.filter((item) => item.status !== 'Completed' && item.due >= today && item.due <= nextWeek).length }
  }, [assignments])
  const todays = assignments.filter((item) => item.status !== 'Completed' && item.due === today)
  const upcoming = assignments.filter((item) => item.status !== 'Completed' && item.due >= today).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5)
  const recent = assignments.slice().sort((a, b) => (b.assigned || b.due).localeCompare(a.assigned || a.due)).slice(0, 4)
  const planned = sessions.filter((session) => !session.completed && session.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4)
  const weeklyHours = sessions.filter((session) => session.completed && session.date >= shiftDate(today, -6) && session.date <= today).reduce((sum, item) => sum + Number(item.hours), 0)
  const donePercent = assignments.length ? Math.round(stats.completed / assignments.length * 100) : 0
  const chartData = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDate(today, index - 6)
    return { day: dateLabel(date, { weekday: 'short' }), hours: sessions.filter((session) => session.completed && session.date === date).reduce((sum, item) => sum + Number(item.hours), 0) }
  })
  const widgets = {
    total: <StatCard icon={ListTodo} label={t('Total assignments')} value={assignments.length} note={t('Across all your subjects')} tone="tone-indigo" />,
    pending: <StatCard icon={Clock3} label={t('Pending assignments')} value={stats.pending} note={t('Not yet completed')} tone="tone-blue" />,
    completed: <StatCard icon={CheckCircle2} label={t('Completed')} value={stats.completed} note={t('{percent}% completion rate', { percent: donePercent })} tone="tone-green" />,
    upcoming: <Card title={t('Upcoming Deadlines')} action={<button className="text-link" onClick={() => onNavigate('Calendar')}>{t('Open calendar')} <ChevronRight size={15} /></button>}>
      {upcoming.length ? <div className="assignment-list">{upcoming.map((assignment) => <AssignmentRow key={assignment.id} assignment={assignment} subject={getSubject(subjects, assignment.subjectId)} onEdit={onEdit} onStatus={onStatus} />)}</div> : <Empty>{t('No upcoming deadlines. You’re all caught up.')}</Empty>}
    </Card>,
    progress: <Card title={t('Progress Chart')} className="progress-card">
      <Suspense fallback={<div className="chart-placeholder" />}><CompletionChart completed={stats.completed} remaining={Math.max(assignments.length - stats.completed, 0)} percent={donePercent} /></Suspense>
      <p className="progress-note"><span className="legend-dot" />{t('{completed} of {total} assignments finished', { completed: stats.completed, total: assignments.length })}</p><button className="text-link progress-link" onClick={() => onNavigate('Analytics')}>{t('View your analytics')} <ChevronRight size={15} /></button>
    </Card>,
    activity: <Card title={t('Recent Activity')} action={<button className="text-link" onClick={() => onNavigate('Assignments')}>{t('All assignments')} <ChevronRight size={15} /></button>}>
      {recent.length ? <div className="activity-list">{recent.map((assignment) => <div className="activity-row" key={assignment.id}><span className={`activity-mark ${assignment.status === 'Completed' ? 'activity-complete' : ''}`}>{assignment.status === 'Completed' ? <CheckCircle2 size={15} /> : <ListTodo size={15} />}</span><div className="activity-copy"><strong>{assignment.title}</strong><span>{getSubject(subjects, assignment.subjectId)?.name ?? t('Unknown subject')}</span></div><small>{dateLabel(assignment.assigned || assignment.due)}</small></div>)}</div> : <Empty>{t('No recent assignments.')}</Empty>}
      <div className="activity-today"><strong>{t('Due today')}</strong>{todays.length ? <div className="assignment-list">{todays.map((assignment) => <AssignmentRow key={assignment.id} assignment={assignment} subject={getSubject(subjects, assignment.subjectId)} onEdit={onEdit} onStatus={onStatus} showDate={false} />)}</div> : <p>{t('Nothing due today. Enjoy the breathing room, or add a new task.')}</p>}</div>
    </Card>,
    schedule: <Card title={t('Study Schedule')} className="study-schedule-card" action={<button className="text-link" onClick={() => onNavigate('Smart schedule')}>{t('Open schedule')} <ChevronRight size={15} /></button>}>
      {planned.length ? <div className="planned-list">{planned.map((session) => <div className="planned-row" key={session.id}><span><CalendarDays size={14} /></span><div><strong>{session.assignmentTitle}</strong><small>{dateLabel(session.date)}</small></div><b>{session.hours}h</b></div>)}</div> : <Empty>{t('No sessions planned yet. Generate a plan to turn upcoming deadlines into manageable study blocks.')}</Empty>}
      <div className="chart-caption schedule-chart-caption"><strong>{weeklyHours.toFixed(1)} {t('hours')}</strong><span>{t('completed this week')}</span></div>
      <Suspense fallback={<div className="chart-placeholder" />}><StudyHoursChart data={chartData} /></Suspense>
    </Card>,
  }
  const visibleWidgets = dashboardOrder.filter((id) => dashboardVisible.includes(id))
  return (
    <div className="page-stack">
      <div className="welcome-row"><div><p className="eyebrow">{t('YOUR SPACE TO MAKE IT HAPPEN')}</p><h2>{t('Good to see you.')} <span>{t('Let’s get focused.')}</span></h2><p className="muted">{t('A clear plan makes room for your best work.')}</p></div><Button variant="primary" onClick={onAdd}><Plus size={16} />{t('Add assignment')}</Button></div>
      <div className="stats-grid dashboard-summary-stats">
        <StatCard icon={AlertCircle} label={t('Need attention')} value={stats.overdue} note={t('Overdue assignments')} tone="tone-amber" />
        <StatCard icon={CalendarDays} label={t('Due in 7 days')} value={stats.dueSoon} note={t('Upcoming deadlines')} tone="tone-blue" />
      </div>
      {visibleWidgets.length ? <div className="dashboard-widget-grid">{visibleWidgets.map((id) => <div className={`dashboard-widget dashboard-widget-${id}`} key={id}>{widgets[id]}</div>)}</div> : <div className="dashboard-no-widgets"><p>{t('All dashboard widgets are hidden.')}</p><Button onClick={() => onNavigate('Appearance')}>{t('Customize dashboard')}</Button></div>}
    </div>
  )
}

function AssignmentsPage({ assignments, subjects, initialSubject, onAdd, onEdit, onStatus }) {
  const t = useT()
  const [search, setSearch] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [sort, setSort] = useState('deadline')
  useEffect(() => {
    if (initialSubject) setSubjectFilter(initialSubject)
  }, [initialSubject])
  const filtered = useMemo(() => assignments.filter((item) => {
    const query = search.trim().toLowerCase()
    return (!query || `${item.title} ${item.teacher} ${item.description} ${getSubject(subjects, item.subjectId)?.name ?? ''}`.toLowerCase().includes(query))
      && (subjectFilter === 'all' || item.subjectId === subjectFilter)
      && (priorityFilter === 'all' || item.priority === priorityFilter)
  }).sort((a, b) => sort === 'priority' ? priorityRank[a.priority] - priorityRank[b.priority] : sort === 'title' ? a.title.localeCompare(b.title) : a.due.localeCompare(b.due)), [assignments, subjects, search, subjectFilter, priorityFilter, sort])
  return (
    <div className="page-stack">
      <div className="page-intro"><div><p className="eyebrow">{t('STAY ONE STEP AHEAD')}</p><h2>{t('All assignments')}</h2><p className="muted">{t('Keep deadlines, details, and next steps in one place.')}</p></div><Button variant="primary" onClick={onAdd}><Plus size={16} />{t('New assignment')}</Button></div>
      <div className="filter-toolbar">
        <label className="search-field"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search assignments')} /></label>
        <select className={inputClass} aria-label={t('Filter by subject')} value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}><option value="all">{t('All subjects')}</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select>
        <select className={inputClass} aria-label={t('Filter by priority')} value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option value="all">{t('All priorities')}</option>{priorities.map((priority) => <option key={priority} value={priority}>{t(priority)}</option>)}</select>
        <select className={inputClass} aria-label={t('Sort assignments')} value={sort} onChange={(event) => setSort(event.target.value)}><option value="deadline">{t('Sort: deadline')}</option><option value="priority">{t('Sort: priority')}</option><option value="title">{t('Sort: title')}</option></select>
      </div>
      <Card title={t(filtered.length === 1 ? '{count} assignment' : '{count} assignments', { count: filtered.length })}>
        {filtered.length ? <div className="assignment-list">{filtered.map((assignment) => <AssignmentRow key={assignment.id} assignment={assignment} subject={getSubject(subjects, assignment.subjectId)} onEdit={onEdit} onStatus={onStatus} />)}</div> : <Empty>{t('No assignments match these filters. Try changing your search or add a task.')}</Empty>}
      </Card>
    </div>
  )
}

function SubjectsPage({ assignments, subjects, onAdd, onEdit, onDelete, onSubjectAssignments }) {
  const t = useT()
  return (
    <div className="page-stack">
      <div className="page-intro"><div><p className="eyebrow">{t('EVERY CLASS, ORGANIZED')}</p><h2>{t('Your subjects')}</h2><p className="muted">{t('Give each course its own place and color.')}</p></div><Button variant="primary" onClick={onAdd}><Plus size={16} />{t('Add subject')}</Button></div>
      <div className="subject-grid">{subjects.map((subject) => {
        const related = assignments.filter((item) => item.subjectId === subject.id)
        const completed = related.filter((item) => item.status === 'Completed').length
        return <article className="subject-card" key={subject.id}><div className="subject-card-top"><span className="subject-mark" style={{ background: subject.color }}><BookOpen size={19} /></span><div className="subject-actions"><button className="icon-button" aria-label={t('Edit {name}', { name: subject.name })} onClick={() => onEdit(subject)}><Settings size={16} /></button><button className="icon-button" aria-label={t('Delete {name}', { name: subject.name })} onClick={() => onDelete(subject)}><Trash2 size={16} /></button></div></div><h3>{subject.name}</h3><p>{t(related.length === 1 ? '{count} assignment' : '{count} assignments', { count: related.length })} · {t('{count} completed', { count: completed })}</p><div className="subject-progress"><span style={{ width: `${related.length ? completed / related.length * 100 : 0}%`, background: subject.color }} /></div><button className="text-link" onClick={() => onSubjectAssignments(subject.id)}>{t('View assignments')} <ChevronRight size={15} /></button></article>
      })}</div>
      {!subjects.length && <Card><Empty>{t('Add your first subject to start organizing your coursework.')}</Empty></Card>}
    </div>
  )
}

const weekdayNames = (language) => language === 'km'
  ? khmerWeekdays
  : Array.from({ length: 7 }, (_, index) => new Date(2024, 0, index + 7, 12).toLocaleDateString(undefined, { weekday: 'short' }))

function ScheduleImporter({ classes, onImport, onDelete }) {
  const t = useT()
  const weekdays = weekdayNames(document.documentElement.lang)
  const fileInput = useRef(null)
  const [fileName, setFileName] = useState('')
  const [text, setText] = useState('')
  const [preview, setPreview] = useState([])
  const [warnings, setWarnings] = useState([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const useExtractedText = (value) => {
    setText(value)
    const result = parseTextSchedule(value)
    setPreview(result.classes)
    setWarnings(result.warnings)
    setMessage(result.classes.length ? `${result.classes.length} classes detected. Review and edit before adding them.` : 'No classes were detected. Paste a line per class with weekday and time, or add classes manually.')
  }
  const selectFile = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    const extension = file.name.split('.').pop()?.toLowerCase()
    if (!['ics', 'csv', 'pdf', 'png', 'jpg', 'jpeg', 'webp'].includes(extension)) {
      setError('Choose an ICS, CSV, PDF, or image file.')
      return
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('Choose a file smaller than 20 MB.')
      return
    }
    setBusy(true)
    setFileName(file.name)
    setError('')
    setMessage('')
    try {
      if (['png', 'jpg', 'jpeg', 'webp'].includes(extension)) {
        if (!('TextDetector' in window)) {
          setPreview([])
          setWarnings([])
          setMessage('This browser does not support built-in image text recognition. Paste the schedule text below, or add classes manually.')
          return
        }
        const bitmap = await createImageBitmap(file)
        const blocks = await new window.TextDetector().detect(bitmap)
        bitmap.close()
        useExtractedText(blocks.map((block) => block.rawValue).join('\n'))
      } else {
        const result = await parseScheduleFile(file)
        setPreview(result.classes)
        setWarnings(result.warnings)
        setMessage(result.classes.length ? `${result.classes.length} classes found. Review and edit before adding them.` : 'No classes were extracted. You can paste schedule text below or add classes manually.')
      }
    } catch (parseError) {
      setError(`Could not read this schedule: ${parseError.message}`)
    } finally {
      setBusy(false)
      event.target.value = ''
    }
  }
  const updateClass = (id, patch) => setPreview((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item))
  const addManualClass = () => setPreview((current) => [...current, {
    id: makeId(), title: '', location: '', startDate: localDate(), endDate: '', days: [], startTime: '09:00', endTime: '10:00',
  }])
  const confirmImport = () => {
    const valid = preview.filter((item) => item.title.trim() && (item.days.length || item.startDate) && (!item.endDate || item.endDate >= item.startDate))
    if (!valid.length) {
      setError('Add a class name and a valid date or weekday before importing.')
      return
    }
    onImport(valid.map((item) => ({ ...item, title: item.title.trim() })))
    setPreview([])
    setWarnings([])
    setText('')
    setFileName('')
    setMessage(`${valid.length} classes added to your university schedule.`)
    setError('')
  }

  return (
    <Card title={t('University schedule')} className="schedule-import-card">
      <p className="settings-description">{t('Import a calendar, spreadsheet, PDF, or timetable photo. Files are read on this device; review the preview before importing.')}</p>
      {classes.length > 0 && <div className="saved-class-list">{classes.map((item) => <div className="saved-class-row" key={item.id}><span className="class-color-dot" /><span><strong>{item.title}</strong><small>{item.days.length ? item.days.map((day) => weekdays[day]).join(', ') : dateLabel(item.startDate)}{item.startTime ? ` · ${item.startTime}` : ''}{item.location ? ` · ${item.location}` : ''}</small></span><button className="icon-button" aria-label={t('Remove {title} from university schedule', { title: item.title })} onClick={() => onDelete(item.id)}><X size={15} /></button></div>)}</div>}
      <input ref={fileInput} className="hidden-input" type="file" accept=".ics,.csv,.pdf,.png,.jpg,.jpeg,.webp,image/*" onChange={selectFile} />
      <div className="schedule-import-actions">
        <Button onClick={() => fileInput.current?.click()} disabled={busy}><Upload size={15} />{busy ? t('Reading schedule…') : t('Choose schedule file')}</Button>
        <Button onClick={addManualClass}><Plus size={15} />{t('Add class manually')}</Button>
        {fileName && <span className="schedule-file-name">{fileName}</span>}
      </div>
      {(['pdf', 'png', 'jpg', 'jpeg', 'webp'].includes(fileName.split('.').pop()?.toLowerCase()) || text) && (
        <div className="schedule-text-entry">
          <label className="form-field">{t('Schedule text')}<textarea className={inputClass} rows="3" value={text} onChange={(event) => setText(event.target.value)} placeholder={t('For example: Monday 9:00 AM - 10:15 AM Calculus II Room 204')} /></label>
          <Button onClick={() => useExtractedText(text)}><Sparkles size={14} />{t('Read schedule text')}</Button>
        </div>
      )}
      {message && <p className="scanner-message" role="status">{t(message)}</p>}
      {warnings.map((warning, index) => <p className="schedule-warning" key={`${warning}-${index}`}><AlertCircle size={13} />{t(warning)}</p>)}
      {error && <p className="form-error"><AlertCircle size={14} />{t(error)}</p>}
      {preview.length > 0 && (
        <div className="class-preview-list">
          <div className="class-preview-heading"><strong>{t('Review imported classes')}</strong><span>{preview.length} {t('entries')}</span></div>
          {preview.map((item) => (
            <div className="class-preview-row" key={item.id}>
              <div className="class-preview-fields">
                <label className="form-field class-title-field">{t('Class name')}<input className={inputClass} aria-label={t('Class name for {title}', { title: item.title || t('new class') })} value={item.title} onChange={(event) => updateClass(item.id, { title: event.target.value })} /></label>
                <label className="form-field">{t('Room / location')}<input className={inputClass} value={item.location} onChange={(event) => updateClass(item.id, { location: event.target.value })} /></label>
                <label className="form-field">{t('Start date')}<input className={inputClass} type="date" value={item.startDate} onChange={(event) => updateClass(item.id, { startDate: event.target.value })} /></label>
                <label className="form-field">{t('Repeat weekdays')}<input className={inputClass} placeholder={t('One-time class')} value={item.days.map((day) => weekdays[day]).join(', ')} onChange={(event) => updateClass(item.id, { days: parseScheduleDays(event.target.value) })} /></label>
                <label className="form-field">{t('Starts')}<input className={inputClass} type="time" value={item.startTime} onChange={(event) => updateClass(item.id, { startTime: event.target.value })} /></label>
                <label className="form-field">{t('Ends')}<input className={inputClass} type="time" value={item.endTime} onChange={(event) => updateClass(item.id, { endTime: event.target.value })} /></label>
                {item.days.length > 0 && <label className="form-field">{t('Repeat until (optional)')}<input className={inputClass} type="date" value={item.endDate} onChange={(event) => updateClass(item.id, { endDate: event.target.value })} /></label>}
              </div>
              <button className="icon-button class-remove" aria-label={t('Remove {title}', { title: item.title || t('class') })} onClick={() => setPreview((current) => current.filter((entry) => entry.id !== item.id))}><X size={15} /></button>
            </div>
          ))}
          <Button variant="primary" onClick={confirmImport}><Check size={15} />{t('Add classes to calendar')}</Button>
        </div>
      )}
    </Card>
  )
}

function classOccursOn(event, date) {
  if (date < event.startDate || (event.endDate && date > event.endDate)) return false
  if (!event.days?.length) return date === event.startDate
  return event.days.includes(new Date(`${date}T12:00:00`).getDay())
}

function CalendarPage({ assignments, sessions, classes, subjects, onEditAssignment, onSessionDate, onNavigate, onImportClasses, onDeleteClass }) {
  const t = useT()
  const [mode, setMode] = useState('week')
  const [anchor, setAnchor] = useState(today)
  const anchorDate = new Date(`${anchor}T12:00:00`)
  const startOfWeek = shiftDate(anchor, -((anchorDate.getDay() + 6) % 7))
  const monthStart = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1)
  const calendarStart = shiftDate(localDate(new Date(monthStart.getFullYear(), monthStart.getMonth(), 1)), -((monthStart.getDay() + 6) % 7))
  const dates = mode === 'day' ? [anchor] : mode === 'week' ? Array.from({ length: 7 }, (_, index) => shiftDate(startOfWeek, index)) : Array.from({ length: 42 }, (_, index) => shiftDate(calendarStart, index))
  const title = mode === 'day' ? dateLabel(anchor, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : mode === 'month' ? dateLabel(anchor, { month: 'long', year: 'numeric' }) : `${dateLabel(startOfWeek)} – ${dateLabel(shiftDate(startOfWeek, 6), { month: 'short', day: 'numeric', year: 'numeric' })}`
  const weekdays = document.documentElement.lang === 'km'
    ? ['ចន្ទ', 'អង្គ', 'ពុធ', 'ព្រហ', 'សុក្រ', 'សៅរ៍', 'អាទិ']
    : Array.from({ length: 7 }, (_, index) => new Date(2024, 0, index + 1, 12).toLocaleDateString(undefined, { weekday: 'short' }))
  const move = (direction) => setAnchor((current) => {
    if (mode === 'day') return shiftDate(current, direction)
    if (mode === 'week') return shiftDate(current, direction * 7)
    const currentDate = new Date(`${current}T12:00:00`)
    return localDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + direction, 1))
  })
  return (
    <div className="page-stack">
      <div className="page-intro"><div><p className="eyebrow">{t('THE BIG PICTURE')}</p><h2>{t('Your calendar')}</h2><p className="muted">{t('Deadlines and study sessions, together.')}</p></div><div className="calendar-view-switch">{['day', 'week', 'month'].map((view) => <button key={view} className={mode === view ? 'selected' : ''} onClick={() => setMode(view)}>{t(view[0].toUpperCase() + view.slice(1))}</button>)}</div></div>
      <Card className="calendar-card">
        <div className="calendar-toolbar"><div className="calendar-stepper"><button className="icon-button" aria-label={t('Previous period')} onClick={() => move(-1)}><ChevronLeft size={18} /></button><h3>{title}</h3><button className="icon-button" aria-label={t('Next period')} onClick={() => move(1)}><ChevronRight size={18} /></button><Button onClick={() => setAnchor(today)}>{t('Today')}</Button></div><div className="calendar-legend"><span><i className="legend-class" />{t('Class')}</span><span><i className="legend-assignment" />{t('Deadline')}</span><span><i className="legend-session" />{t('Study session')}</span></div></div>
        <div className={`calendar-grid calendar-${mode} ${mode === 'month' ? 'month-grid' : ''}`}>{mode !== 'day' && weekdays.map((day) => <div className="calendar-weekday" key={day}>{day}</div>)}{dates.map((date) => {
          const dateObj = new Date(`${date}T12:00:00`)
          const inMonth = dateObj.getMonth() === anchorDate.getMonth()
          const dayAssignments = assignments.filter((item) => item.due === date)
          const daySessions = sessions.filter((item) => item.date === date)
          const dayClasses = classes.filter((event) => classOccursOn(event, date))
          return <div className={`calendar-day ${mode === 'month' && !inMonth ? 'outside-month' : ''} ${date === today ? 'is-today' : ''}`} key={date}><div className="calendar-date">{mode !== 'day' && <span>{mode === 'month' ? dateObj.getDate() : dateLabel(date, { weekday: 'short' })}</span>}<strong className={date === today ? 'today-number' : ''}>{mode === 'day' ? dateLabel(date, { weekday: 'long', day: 'numeric' }) : mode === 'month' ? '' : dateObj.getDate()}</strong></div><div className="calendar-events">{dayClasses.map((event) => <div key={`c-${event.id}`} className="calendar-event class-event" title={`${event.title}${event.location ? ` · ${event.location}` : ''}`}><span>{event.startTime ? `${event.startTime}${event.endTime ? `–${event.endTime}` : ''} ` : ''}{event.title}</span></div>)}{dayAssignments.map((item) => <button key={`a-${item.id}`} className={`calendar-event deadline-event ${item.status === 'Completed' ? 'event-complete' : ''}`} style={{ '--event-color': getSubject(subjects, item.subjectId)?.color ?? colors[7] }} onClick={() => onEditAssignment(item)} title={t('Deadline: {title}', { title: item.title })}>{item.status === 'Completed' && <Check size={11} />}{item.title}</button>)}{daySessions.map((session) => <div className={`calendar-event session-event ${session.completed ? 'event-complete' : ''}`} key={session.id}><span>{session.completed ? '✓' : '•'} {session.hours}h {t('study')}</span><select aria-label={t('Reschedule study session')} value={session.date} onChange={(event) => onSessionDate(session.id, event.target.value)}><option value={session.date}>{session.assignmentTitle}</option>{Array.from({ length: 14 }, (_, index) => shiftDate(today, index)).filter((value) => value !== session.date).map((value) => <option key={value} value={value}>{dateLabel(value)}</option>)}</select></div>)}</div></div>
        })}</div>
        <p className="calendar-hint">{t('Select an assignment deadline to edit it. Use a study session’s menu to reschedule.')}</p>
        <Button onClick={() => onNavigate('Smart schedule')}><Sparkles size={15} />{t('Plan study sessions')}</Button>
      </Card>
      <ScheduleImporter classes={classes} onImport={onImportClasses} onDelete={onDeleteClass} />
    </div>
  )
}

function buildRecommendations(assignments, completedHours = {}) {
  const planned = []
  const dailyLoad = {}
  const active = assignments.filter((item) => item.status !== 'Completed' && item.due >= today)
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.due.localeCompare(b.due))
  active.forEach((assignment) => {
    let remaining = Math.max(0, (Number(assignment.hours) || 1) - (completedHours[assignment.id] || 0))
    const daysUntilDeadline = Math.ceil((new Date(`${assignment.due}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000)
    const availableDays = Math.max(1, Math.min(30, daysUntilDeadline + 1))
    for (let offset = availableDays - 1; offset >= 0 && remaining > 0; offset -= 1) {
      const date = shiftDate(assignment.due, -offset)
      const room = Math.max(0, 2.5 - (dailyLoad[date] || 0))
      if (!room) continue
      const duration = Math.min(remaining, room)
      planned.push({ id: makeId(), assignmentId: assignment.id, assignmentTitle: assignment.title, date, hours: duration, completed: false })
      dailyLoad[date] = (dailyLoad[date] || 0) + duration
      remaining -= duration
    }
  })
  return planned.sort((a, b) => a.date.localeCompare(b.date))
}

function SchedulePage({ assignments, sessions, setSessions, onEditAssignment }) {
  const t = useT()
  const generate = () => {
    const activeIds = new Set(assignments.filter((item) => item.status !== 'Completed').map((item) => item.id))
    const existing = sessions.filter((item) => !activeIds.has(item.assignmentId) || item.completed)
    const completedHours = sessions.filter((item) => item.completed).reduce((totals, item) => {
      totals[item.assignmentId] = (totals[item.assignmentId] || 0) + Number(item.hours)
      return totals
    }, {})
    const recommendations = buildRecommendations(assignments, completedHours)
    setSessions([...existing, ...recommendations])
  }
  const update = (id, patch) => setSessions(sessions.map((session) => session.id === id ? { ...session, ...patch } : session))
  const todaySessions = sessions.filter((item) => item.date === today && !item.completed).reduce((sum, item) => sum + Number(item.hours), 0)
  const scheduledHours = sessions.reduce((totals, item) => {
    totals[item.assignmentId] = (totals[item.assignmentId] || 0) + Number(item.hours)
    return totals
  }, {})
  const workloadGaps = sessions.length > 0 && assignments.filter((item) => item.status !== 'Completed' && item.due >= today && Number(item.hours) > (scheduledHours[item.id] || 0))
  const gapHours = workloadGaps ? workloadGaps.reduce((sum, item) => sum + Number(item.hours) - (scheduledHours[item.id] || 0), 0) : 0
  const groups = sessions.slice().sort((a, b) => a.date.localeCompare(b.date)).reduce((acc, session) => {
    const key = session.date
    acc[key] = [...(acc[key] || []), session]
    return acc
  }, {})
  return (
    <div className="page-stack">
      <div className="page-intro"><div><p className="eyebrow">{t('A LITTLE PROGRESS, EVERY DAY')}</p><h2>{t('Smart schedule')}</h2><p className="muted">{t('Balanced study suggestions that you can change anytime.')}</p></div><Button variant="primary" onClick={generate}><Sparkles size={16} />{t('Generate plan')}</Button></div>
      <div className="schedule-banner"><div className="schedule-banner-icon"><Clock3 size={20} /></div><div><strong>{todaySessions.toFixed(1)} {t('hours')} {t('planned today')}</strong><p>{t('Recommendations spread each assignment across available days, with a 2.5-hour daily target. You’re always in control.')}</p></div></div>
      <Card title={t('Your study sessions')} action={sessions.length > 0 && <Button onClick={generate}><ArrowUp size={14} />{t('Refresh suggestions')}</Button>}>
        {Object.keys(groups).length ? <div className="session-groups">{Object.entries(groups).map(([date, items]) => <section className="session-group" key={date}><h3>{dateLabel(date, { weekday: 'long', month: 'long', day: 'numeric' })}{date === today && <span className="today-tag">{t('TODAY')}</span>}</h3>{items.map((session) => <div className={`session-row ${session.completed ? 'session-finished' : ''}`} key={session.id}><button className={`session-check ${session.completed ? 'checked' : ''}`} aria-label={t(session.completed ? 'Mark session incomplete' : 'Mark session complete')} onClick={() => update(session.id, { completed: !session.completed })}>{session.completed && <Check size={14} />}</button><div className="session-info"><button onClick={() => { const assignment = assignments.find((item) => item.id === session.assignmentId); if (assignment) onEditAssignment(assignment) }}>{session.assignmentTitle}</button><span>{t(session.completed ? 'Completed' : 'Suggested study session')}</span></div><input aria-label={t('Study session duration in hours')} className="duration-input" type="number" min="0.5" step="0.5" value={session.hours} onChange={(event) => update(session.id, { hours: Math.max(0.5, Number(event.target.value)) })} /><span className="hours-label">{t('hours')}</span><input aria-label={t('Reschedule session')} className="session-date" type="date" value={session.date} onChange={(event) => update(session.id, { date: event.target.value })} /></div>)}</section>)}</div> : <Empty>{t('No sessions planned yet. Generate a plan to turn upcoming deadlines into manageable study blocks.')}</Empty>}
      </Card>
      {assignments.some((item) => isOverdue(item)) && <p className="inline-notice"><AlertCircle size={16} />{t('Overdue assignments need a new due date before they can be added to a suggested schedule.')}</p>}
      {gapHours > 0 && <p className="inline-notice"><AlertCircle size={16} />{t('{hours} study hours could not fit before the deadlines at the 2.5-hour daily target. Adjust a due date or schedule these sessions manually.', { hours: gapHours.toFixed(1) })}</p>}
    </div>
  )
}

function AnalyticsPage({ assignments, subjects, sessions }) {
  const t = useT()
  const completed = assignments.filter((item) => item.status === 'Completed').length
  const completionRate = assignments.length ? Math.round(completed / assignments.length * 100) : 0
  const weekly = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDate(today, index - 6)
    return { day: dateLabel(date, { weekday: 'short' }), hours: sessions.filter((session) => session.completed && session.date === date).reduce((sum, session) => sum + Number(session.hours), 0) }
  })
  const subjectData = subjects.map((subject) => {
    const items = assignments.filter((assignment) => assignment.subjectId === subject.id)
    return { name: subject.name, color: subject.color, total: items.length, completed: items.filter((item) => item.status === 'Completed').length, hours: items.filter((item) => item.status !== 'Completed').reduce((sum, item) => sum + Number(item.hours || 0), 0) }
  })
  const futureWork = assignments.filter((item) => item.status !== 'Completed' && item.due >= today).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5)
  const hoursThisWeek = sessions.filter((session) => session.completed && session.date >= shiftDate(today, -6) && session.date <= today).reduce((sum, session) => sum + Number(session.hours), 0)
  return (
    <div className="page-stack">
      <div className="page-intro"><div><p className="eyebrow">{t('NOTICE HOW FAR YOU’VE COME')}</p><h2>{t('Your progress')}</h2><p className="muted">{t('A snapshot of your study habits and the work ahead.')}</p></div></div>
      <div className="stats-grid analytics-stats"><StatCard icon={TrendingUp} label={t('Completion rate')} value={`${completionRate}%`} note={t('{count} of {total} assignments', { count: completed, total: assignments.length })} tone="tone-indigo" /><StatCard icon={Clock3} label={t('Study hours')} value={`${hoursThisWeek.toFixed(1)}h`} note={t('Completed in the last 7 days')} tone="tone-blue" /><StatCard icon={CalendarDays} label={t('Upcoming workload')} value={`${futureWork.reduce((sum, item) => sum + Number(item.hours || 0), 0)}h`} note={t('{count} nearest assignments', { count: futureWork.length })} tone="tone-amber" /></div>
      <div className="dashboard-grid">
        <Card title={t('Study hours · last 7 days')} className="chart-card"><Suspense fallback={<div className="chart-placeholder" />}><StudyHoursChart data={weekly} height={230} /></Suspense></Card>
        <Card title={t('Subject overview')}>{subjectData.length ? <div className="subject-analytics">{subjectData.map((item) => <div className="analytics-subject" key={item.name}><span className="subject-dot" style={{ background: item.color }} /><div><strong>{item.name}</strong><div className="subject-progress"><span style={{ width: `${item.total ? item.completed / item.total * 100 : 0}%`, background: item.color }} /></div><small>{t('{completed}/{total} complete · {hours}h remaining', { completed: item.completed, total: item.total, hours: item.hours })}</small></div></div>)}</div> : <Empty>{t('Add a subject to see your progress by course.')}</Empty>}</Card>
        <Card title={t("What's coming up")} className="workload-card">{futureWork.length ? <div className="assignment-list">{futureWork.map((item) => <div className="workload-row" key={item.id}><span className="subject-dot" style={{ background: getSubject(subjects, item.subjectId)?.color ?? colors[7] }} /><span>{item.title}</span><strong>{item.hours}h</strong><small>{dateLabel(item.due)}</small></div>)}</div> : <Empty>{t('No upcoming assignment workload.')}</Empty>}</Card>
      </div>
    </div>
  )
}

function inferFields(text, subjects) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const subject = subjects.find((item) => text.toLowerCase().includes(item.name.toLowerCase()))
  const teacherMatch = text.match(/(?:teacher|instructor|professor)\s*[:\-]\s*([^\n,]+)/i)
  const hoursMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/i)
  const isoDate = text.match(/\b20\d{2}-\d{1,2}-\d{1,2}\b/)
  const slashDate = text.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/)
  let due = ''
  if (isoDate && !Number.isNaN(new Date(`${isoDate[0]}T12:00:00`).getTime())) due = isoDate[0]
  else if (slashDate && (Number(slashDate[1]) > 12 || Number(slashDate[2]) > 12)) {
    const month = Number(slashDate[1]) > 12 ? Number(slashDate[2]) : Number(slashDate[1])
    const day = Number(slashDate[1]) > 12 ? Number(slashDate[1]) : Number(slashDate[2])
    const candidate = new Date(Number(slashDate[3]), month - 1, day)
    if (candidate.getFullYear() === Number(slashDate[3]) && candidate.getMonth() === month - 1 && candidate.getDate() === day) {
      due = `${slashDate[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }
  const title = lines.find((line) => line.length > 3 && !/^(assignment|instructions|due date|teacher|instructor)\b/i.test(line)) || ''
  const highPriority = /\b(urgent|high priority|asap)\b/i.test(text)
  return {
    title, subjectId: subject?.id ?? subjects[0]?.id ?? '', teacher: teacherMatch?.[1]?.trim() ?? '',
    description: text.trim(), assigned: today, due, time: '23:59',
    priority: highPriority ? 'High' : 'Medium', hours: hoursMatch ? Number(hoursMatch[1]) : 1,
    status: 'Not Started',
  }
}

function ScannerPage({ subjects, onSave }) {
  const t = useT()
  const inputRef = useRef(null)
  const [image, setImage] = useState('')
  const [fileName, setFileName] = useState('')
  const [sourceText, setSourceText] = useState('')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => () => { if (image) URL.revokeObjectURL(image) }, [image])
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const useText = (text) => {
    setSourceText(text)
    setForm(inferFields(text, subjects))
    setError('')
    setMessage(text.trim() ? 'Review the suggestions below. Nothing is saved until you confirm.' : 'No readable text was found. Fill in the assignment details below.')
  }
  const selectImage = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) return setError('Choose an image file to scan.')
    if (file.size > 10 * 1024 * 1024) return setError('Choose an image smaller than 10 MB.')
    if (image) URL.revokeObjectURL(image)
    setImage(URL.createObjectURL(file))
    setFileName(file.name)
    setError('')
    setMessage('Image ready. Extract text in your browser when supported, or type/paste the instructions below.')
  }
  const extract = async () => {
    if (!image) return setError('Choose an assignment image first.')
    if (!('TextDetector' in window)) {
      setMessage('This browser does not support built-in text recognition. Type or paste the assignment text below; your image stays on this device.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const bitmap = await createImageBitmap(await (await fetch(image)).blob())
      const detector = new window.TextDetector()
      const blocks = await detector.detect(bitmap)
      bitmap.close()
      useText(blocks.map((block) => block.rawValue).join('\n'))
    } catch (scanError) {
      setError(`Text recognition failed: ${scanError.message}. You can still enter the details manually.`)
    } finally {
      setBusy(false)
    }
  }
  const confirm = (event) => {
    event.preventDefault()
    if (!form?.title?.trim()) return setError('Add an assignment title before saving.')
    if (!form.subjectId) return setError('Create or select a subject before saving.')
    onSave({ ...form, id: makeId(), title: form.title.trim(), subjectId: form.subjectId, hours: Number(form.hours) || 1 })
    setForm(null)
    setSourceText('')
    setImage('')
    setFileName('')
    setMessage('Assignment added. Please review any details that were uncertain.')
  }
  return (
    <div className="page-stack scanner-page">
      <div className="page-intro"><div><p className="eyebrow">{t('LESS COPYING, MORE LEARNING')}</p><h2>{t('Assignment scanner')}</h2><p className="muted">{t('Turn a photo of your assignment into an editable draft.')}</p></div></div>
      <div className="scanner-notice"><Sparkles size={17} /><p>{t('Text recognition runs in your browser where supported. Student documents are never sent to an AI service. Always check extracted details before saving.')}</p></div>
      <div className="scanner-grid">
        <Card title={t('1. Add your assignment photo')}>
          <input ref={inputRef} className="hidden-input" type="file" accept="image/*" onChange={selectImage} />
          {image ? <div className="image-preview"><img src={image} alt={t('Selected assignment')} /><button className="image-remove" aria-label={t('Remove image')} onClick={() => { URL.revokeObjectURL(image); setImage(''); setFileName('') }}><X size={16} /></button><span>{fileName}</span></div> : <button className="upload-zone" onClick={() => inputRef.current?.click()}><span><FileImage size={24} /></span><strong>{t('Choose a photo or screenshot')}</strong><small>{t('JPG, PNG, or WebP · up to 10 MB')}</small></button>}
          <Button className="scan-button" onClick={extract} disabled={!image || busy}><Sparkles size={15} />{busy ? t('Reading image…') : t('Extract text')}</Button>
          <div className="privacy-note"><CheckCircle2 size={15} /><span>{t('Private by design. Images stay on this device.')}</span></div>
        </Card>
        <Card title={t('2. Review and confirm')}>
          <label className="form-field">{t('Assignment text')}<textarea className={inputClass} rows="5" value={sourceText} onChange={(event) => setSourceText(event.target.value)} placeholder={t('Text detected from your image appears here. You can also paste assignment instructions.')} /></label>
          <Button className="parse-button" onClick={() => useText(sourceText)}><Sparkles size={15} />{t('Suggest details from text')}</Button>
          {message && <p className="scanner-message">{t(message)}</p>}
          {form && <form className="scanner-fields" onSubmit={confirm}>
            <label className="form-field">{t('Title')}<input className={inputClass} value={form.title} onChange={update('title')} /></label>
            <div className="form-grid"><label className="form-field">{t('Subject')}<select className={inputClass} value={form.subjectId} onChange={update('subjectId')}>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label><label className="form-field">{t('Teacher')}<input className={inputClass} value={form.teacher} onChange={update('teacher')} /></label><label className="form-field">{t('Due date')}<input className={inputClass} type="date" value={form.due} onChange={update('due')} /></label><label className="form-field">{t('Due time')}<input className={inputClass} type="time" value={form.time} onChange={update('time')} /></label><label className="form-field">{t('Priority')}<select className={inputClass} value={form.priority} onChange={update('priority')}>{priorities.map((priority) => <option key={priority} value={priority}>{t(priority)}</option>)}</select></label><label className="form-field">{t('Estimated hours')}<input className={inputClass} type="number" min="0.5" step="0.5" value={form.hours} onChange={update('hours')} /></label></div>
            <label className="form-field">{t('Instructions / description')}<textarea className={inputClass} rows="3" value={form.description} onChange={update('description')} /></label>
            {error && <p className="form-error"><AlertCircle size={15} />{error}</p>}
            <Button type="submit" variant="primary"><Check size={16} />{t('Confirm and add assignment')}</Button>
          </form>}
          {!form && error && <p className="form-error"><AlertCircle size={15} />{error}</p>}
          {!subjects.length && <p className="form-error">{t('Add a subject first to save scanned assignments.')}</p>}
        </Card>
      </div>
    </div>
  )
}

function AuthScreen({ account, onLogin, onSignup }) {
  const t = useT()
  const [mode, setMode] = useState(account ? 'login' : 'signup')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail || !password) {
      setError(t('Enter your email and password.'))
      return
    }
    if (mode === 'signup' && !name.trim()) {
      setError(t('Enter your name.'))
      return
    }
    setBusy(true)
    try {
      if (mode === 'signup') await onSignup({ name: name.trim(), email: normalizedEmail, password })
      else await onLogin({ email: normalizedEmail, password })
    } catch (authError) {
      setError(t(authError.message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={submit}>
        <img className="auth-logo" src="/studyflow-logo.png" alt="StudyFlow" />
        <p className="eyebrow">{mode === 'signup' ? t('CREATE YOUR ACCOUNT') : t('WELCOME BACK')}</p>
        <h1>{mode === 'signup' ? t('Start with StudyFlow') : t('Log in to StudyFlow')}</h1>
        <p className="auth-description">{t('One local account gives you full access to every StudyFlow feature. No payment or external service is required.')}</p>
        {mode === 'signup' && (
          <label className="form-field">{t('Name')}<input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} maxLength="80" autoComplete="name" placeholder={t('Your name')} /></label>
        )}
        <label className="form-field">{t('Email')}<input className={inputClass} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="student@example.com" /></label>
        <label className="form-field">{t('Password')}<input className={inputClass} type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={mode === 'signup' ? 8 : undefined} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder={mode === 'signup' ? t('At least 8 characters') : t('Your password')} /></label>
        {error && <p className="form-error" role="alert"><AlertCircle size={15} />{error}</p>}
        <Button type="submit" variant="primary" className="auth-submit" disabled={busy}>{busy ? t('Please wait…') : mode === 'signup' ? t('Create account') : t('Log in')}</Button>
        {!account && mode === 'signup' && <button type="button" className="auth-switch" onClick={() => setMode('login')}>{t('Already have an account? Log in')}</button>}
      </form>
    </div>
  )
}

function SettingsPage({
  assignments, subjects, sessions, classes, timetable, timetableImage, profile, onEditProfile, onImport, onNavigate,
  language, onLanguageChange,
  reminders, onRemindersChange, reminderMessage, onReminderMessage,
}) {
  const t = useT()
  const [message, setMessage] = useState('')
  const [requestingPermission, setRequestingPermission] = useState(false)
  const institution = [profile.department, profile.university].filter(Boolean).join(' · ')
  const exportData = () => {
    const blob = new Blob([JSON.stringify({ version: 1, assignments, subjects, sessions, classes, timetable, timetableImage, profile }, null, 2)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'studyflow-backup.json'
    link.click()
    URL.revokeObjectURL(link.href)
  }
  const importData = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const value = JSON.parse(await file.text())
      if (!Array.isArray(value.assignments) || !Array.isArray(value.subjects) || !Array.isArray(value.sessions)) throw new Error('This file is not a valid StudyFlow backup.')
      onImport(value)
      setMessage('Backup restored successfully.')
    } catch (error) {
      setMessage(`Could not restore backup: ${error.message}`)
    }
    event.target.value = ''
  }
  const toggleReminders = async () => {
    if (reminders.enabled) {
      onRemindersChange({ ...reminders, enabled: false })
      onReminderMessage('Deadline reminders are paused.')
      return
    }
    if (!('Notification' in window)) {
      onReminderMessage('This browser does not support desktop notifications.')
      return
    }
    if (Notification.permission === 'denied') {
      onReminderMessage('Notifications are blocked for this site. Allow them in your browser’s site settings, then try again.')
      return
    }
    setRequestingPermission(true)
    try {
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
      if (permission === 'granted') {
        onRemindersChange({ ...reminders, enabled: true })
        onReminderMessage('Reminders are on. StudyFlow checks deadlines while this app is open.')
      } else {
        onReminderMessage('Notification permission was not granted. You can enable it later in browser settings.')
      }
    } catch (error) {
      onReminderMessage(`Could not enable notifications: ${error.message}`)
    } finally {
      setRequestingPermission(false)
    }
  }
  return (
    <div className="page-stack">
      <div className="page-intro"><div><p className="eyebrow">{t('YOUR DATA, YOUR WAY')}</p><h2>{t('Settings')}</h2><p className="muted">{t('Manage your appearance and workspace data.')}</p></div></div>
      <Card title={t('Student profile')}>
        <div className="profile-settings-row"><ProfileAvatar profile={profile} size="large" /><div className="profile-settings-copy"><strong>{profile.name || t('Your name')}</strong><p>{institution || t('Add your university and department.')}</p></div><Button onClick={onEditProfile}>{t('Edit profile')}</Button></div>
        <p className="settings-description">{t('Your profile is saved locally and included in workspace backups.')}</p>
      </Card>
      <Card title={t('Language')}>
        <p className="settings-description">{t('Choose the language for the StudyFlow interface.')}</p>
        <label className="form-field language-select">{t('Language')}<select className={inputClass} value={language} onChange={(event) => onLanguageChange(event.target.value)}><option value="en">English</option><option value="km">ភាសាខ្មែរ</option></select></label>
      </Card>
      <Card title={t('Appearance')}>
        <p className="settings-description">{t('Personalize colors, layout density, typography, and dashboard widgets.')}</p>
        <Button onClick={() => onNavigate('Appearance')}><Palette size={15} />{t('Customize appearance')}</Button>
      </Card>
      <Card title={t('Deadline reminders')}>
        <p className="settings-description">{t('Get a browser notification before an assignment is due. Choose how early to be reminded.')}</p>
        <div className="reminder-controls">
          <label className="reminder-lead">{t('Remind me')}
            <select className={inputClass} value={reminders.leadHours} onChange={(event) => onRemindersChange({ ...reminders, leadHours: Number(event.target.value) })}>
              <option value="1">{t('1 hour before')}</option><option value="24">{t('1 day before')}</option><option value="48">{t('2 days before')}</option><option value="168">{t('1 week before')}</option>
            </select>
          </label>
          <Button variant={reminders.enabled ? 'secondary' : 'primary'} onClick={toggleReminders} disabled={requestingPermission}>
            <Bell size={15} />{requestingPermission ? t('Waiting for permission…') : reminders.enabled ? t('Pause reminders') : t('Enable reminders')}
          </Button>
        </div>
        <p className="reminder-note">{t('Reminders work while StudyFlow is open. Your browser must allow notifications; alarms are not sent when the app or browser is closed.')}</p>
        {reminderMessage && <p className="scanner-message" role="status">{t(reminderMessage)}</p>}
      </Card>
      <Card title={t('Your StudyFlow data')}>
        <p className="settings-description">{t('Your profile, assignments, subjects, and study sessions are saved in this browser on this device. Export a backup before clearing browser data or switching devices.')}</p>
        <div className="settings-data"><span>{t('{assignments} assignments · {subjects} subjects · {sessions} study sessions · {classes} classes', { assignments: assignments.length, subjects: subjects.length, sessions: sessions.length, classes: classes.length })}</span><div><Button onClick={exportData}><ArrowDown size={15} />{t('Download backup')}</Button><label className="button button-secondary import-button"><Upload size={15} />{t('Restore backup')}<input type="file" accept="application/json,.json" onChange={importData} /></label></div></div>
        {message && <p className="scanner-message">{t(message)}</p>}
      </Card>
      <Card title={t('About StudyFlow')}><p className="settings-description">{t('Plan Smart. Study Better. Achieve More. This version works locally without an account or external AI service.')}</p><p className="muted settings-footnote">{t('For multi-device sync, managed accounts, or server-side AI scanning, connect a secure backend before adding API credentials.')}</p></Card>
    </div>
  )
}

function AppearanceOption({ value, selected, label, description, swatch, icon: Icon, onClick }) {
  return (
    <button type="button" className={`appearance-option ${selected ? 'selected' : ''}`} aria-pressed={selected} onClick={onClick}>
      {swatch ? <span className="appearance-swatch" style={{ '--swatch': swatch }} /> : Icon && <Icon size={18} />}
      <span><strong>{label}</strong>{description && <small>{description}</small>}</span>
    </button>
  )
}

function AppearanceSection({ title, description, children }) {
  return <section className="appearance-panel"><div className="appearance-panel-heading"><h3>{title}</h3>{description && <p>{description}</p>}</div>{children}</section>
}

function AppearancePage({ settings, onPreview, onApply, onReset, onCancel, saveMessage }) {
  const t = useT()
  const [draft, setDraft] = useState(settings)
  useEffect(() => setDraft(settings), [settings])
  useEffect(() => { onPreview(draft) }, [draft, onPreview])

  const update = (patch) => setDraft((current) => ({ ...current, ...patch }))
  const moveWidget = (id, offset) => setDraft((current) => {
    const order = current.dashboardOrder.slice()
    const index = order.indexOf(id)
    const target = index + offset
    if (target < 0 || target >= order.length) return current
    ;[order[index], order[target]] = [order[target], order[index]]
    return { ...current, dashboardOrder: order }
  })
  const toggleWidget = (id) => setDraft((current) => ({
    ...current,
    dashboardVisible: current.dashboardVisible.includes(id)
      ? current.dashboardVisible.filter((widget) => widget !== id)
      : [...current.dashboardVisible, id],
  }))

  const themeOptions = [
    { value: 'light', label: t('Light'), description: t('Bright and focused'), icon: Sun },
    { value: 'dark', label: t('Dark'), description: t('Easy on the eyes'), icon: Moon },
    { value: 'system', label: t('System Default'), description: t('Match your device setting'), icon: Monitor },
  ]
  const presetOptions = [
    ['neon-green', t('Neon Green'), '#7cfc00'],
    ['ocean-blue', t('Ocean Blue'), '#2563eb'],
    ['royal-purple', t('Royal Purple'), '#7c3aed'],
    ['sunset-orange', t('Sunset Orange'), '#c2410c'],
    ['rose-pink', t('Rose Pink'), '#be185d'],
    ['monochrome', t('Monochrome'), '#4b5563'],
  ]
  const widgetLabels = {
    total: t('Total Assignments'),
    pending: t('Pending Assignments'),
    completed: t('Completed Assignments'),
    upcoming: t('Upcoming Deadlines'),
    progress: t('Progress Chart'),
    activity: t('Recent Activity'),
    schedule: t('Study Schedule'),
  }

  return (
    <div className="page-stack appearance-page">
      <div className="page-intro"><div><p className="eyebrow">{t('SETTINGS')} / {t('APPEARANCE')}</p><h2>{t('Appearance')}</h2><p className="muted">{t('Make StudyFlow feel like yours. Changes preview live and are saved when you apply.')}</p></div></div>
      <Card className="appearance-live-preview">
        <span className="appearance-live-dot" />
        <div><strong>{t('Live preview')}</strong><p>{t('Your current colors, type, and card style update as you make changes.')}</p></div>
        <Button variant="primary" disabled>{t('Preview action')}</Button>
      </Card>
      <div className="appearance-grid">
        <AppearanceSection title={t('Theme')} description={t('Choose a theme or follow your device preference.')}>
          <div className="appearance-options appearance-options-three">
            {themeOptions.map((option) => <AppearanceOption key={option.value} {...option} selected={draft.themeMode === option.value} onClick={() => update({ themeMode: option.value })} />)}
          </div>
        </AppearanceSection>
        <AppearanceSection title={t('Color preset')} description={t('Set the accent color used throughout the interface.')}>
          <div className="appearance-options appearance-presets">
            {presetOptions.map(([value, label, swatch]) => <AppearanceOption key={value} value={value} label={label} swatch={swatch} selected={draft.colorPreset === value} onClick={() => update({ colorPreset: value })} />)}
          </div>
        </AppearanceSection>
        <AppearanceSection title={t('Layout')} description={t('Adjust the density of pages and navigation.')}>
          <div className="appearance-options">
            {[['default', t('Default Layout')], ['compact', t('Compact Layout')], ['spacious', t('Spacious Layout')]].map(([value, label]) => <AppearanceOption key={value} value={value} label={label} selected={draft.layout === value} onClick={() => update({ layout: value })} />)}
          </div>
          <div className="appearance-options appearance-sidebar-choice">
            <AppearanceOption value="expanded" label={t('Sidebar Expanded')} icon={PanelLeftOpen} selected={draft.sidebar === 'expanded'} onClick={() => update({ sidebar: 'expanded' })} />
            <AppearanceOption value="collapsed" label={t('Sidebar Collapsed')} icon={PanelLeftClose} selected={draft.sidebar === 'collapsed'} onClick={() => update({ sidebar: 'collapsed' })} />
          </div>
        </AppearanceSection>
        <AppearanceSection title={t('Typography')} description={t('Choose a type style and comfortable reading size.')}>
          <div className="appearance-options">
            {[['modern', t('Modern')], ['classic', t('Classic')]].map(([value, label]) => <AppearanceOption key={value} value={value} label={label} icon={Type} selected={draft.typography === value} onClick={() => update({ typography: value })} />)}
          </div>
          <div className="form-field appearance-select"><label htmlFor="appearance-font-size">{t('Font size')}</label><select id="appearance-font-size" className={inputClass} value={draft.fontSize} onChange={(event) => update({ fontSize: event.target.value })}><option value="small">{t('Small')}</option><option value="medium">{t('Medium')}</option><option value="large">{t('Large')}</option></select></div>
        </AppearanceSection>
        <AppearanceSection title={t('UI components')} description={t('Fine-tune shapes, card depth, and motion.')}>
          <div className="appearance-subcontrol"><strong>{t('Border radius')}</strong><div className="appearance-options">{[['sharp', t('Sharp')], ['medium', t('Medium')], ['rounded', t('Rounded')]].map(([value, label]) => <AppearanceOption key={value} value={value} label={label} selected={draft.radius === value} onClick={() => update({ radius: value })} />)}</div></div>
          <div className="appearance-subcontrol"><strong>{t('Card style')}</strong><div className="appearance-options">{[['flat', t('Flat')], ['elevated', t('Elevated')], ['glass', t('Glass')]].map(([value, label]) => <AppearanceOption key={value} value={value} label={label} selected={draft.cardStyle === value} onClick={() => update({ cardStyle: value })} />)}</div></div>
          <label className="appearance-toggle"><span><strong>{t('Animations')}</strong><small>{t('Use subtle transitions and motion effects.')}</small></span><input type="checkbox" checked={draft.animations} onChange={(event) => update({ animations: event.target.checked })} /></label>
        </AppearanceSection>
        <AppearanceSection title={t('Dashboard widgets')} description={t('Show, hide, and reorder your dashboard. Changes preview as you edit.')}>
          <div className="widget-preferences">
            {draft.dashboardOrder.map((id, index) => {
              const visible = draft.dashboardVisible.includes(id)
              return <div className={`widget-preference ${visible ? '' : 'widget-hidden'}`} key={id}>
                <span className="widget-order">{index + 1}</span><strong>{widgetLabels[id]}</strong>
                <button type="button" className="icon-button" aria-label={t('Move {widget} up', { widget: widgetLabels[id] })} disabled={index === 0} onClick={() => moveWidget(id, -1)}><ChevronUp size={17} /></button>
                <button type="button" className="icon-button" aria-label={t('Move {widget} down', { widget: widgetLabels[id] })} disabled={index === draft.dashboardOrder.length - 1} onClick={() => moveWidget(id, 1)}><ChevronDown size={17} /></button>
                <button type="button" className="icon-button widget-visibility" aria-label={t(visible ? 'Hide {widget}' : 'Show {widget}', { widget: widgetLabels[id] })} aria-pressed={visible} onClick={() => toggleWidget(id)}>{visible ? <Eye size={17} /> : <EyeOff size={17} />}</button>
              </div>
            })}
          </div>
          <div className="widget-preview" aria-live="polite"><strong>{t('Dashboard preview order')}</strong><div>{draft.dashboardOrder.filter((id) => draft.dashboardVisible.includes(id)).map((id) => <span key={id}>{widgetLabels[id]}</span>)}</div></div>
        </AppearanceSection>
      </div>
      {saveMessage && <p className="appearance-save-message" role="status">{saveMessage}</p>}
      <div className="appearance-actions">
        <Button onClick={onReset}><RotateCcw size={15} />{t('Reset to default')}</Button><span />
        <Button onClick={onCancel}>{t('Cancel')}</Button><Button variant="primary" onClick={() => onApply(draft)}><Check size={15} />{t('Apply')}</Button>
      </div>
    </div>
  )
}

export default function App() {
  const [language, setLanguage] = useState(readLanguage)
  const t = (message, values) => translate(language, message, values)
  const [account, setAccount] = useState(readAccount)
  const [loggedIn, setLoggedIn] = useState(() => readAccountSession(account))
  const [initial] = useState(readWorkspace)
  const [assignments, setAssignments] = useState(initial.assignments)
  const [subjects, setSubjects] = useState(initial.subjects)
  const [sessions, setSessions] = useState(initial.sessions)
  const [classes, setClasses] = useState(initial.classes)
  const [timetable, setTimetable] = useState(initial.timetable)
  const [timetableImage, setTimetableImage] = useState(initial.timetableImage)
  const [profile, setProfile] = useState(initial.profile)
  const [storageWarning, setStorageWarning] = useState(initial.warning)
  const [storageBlocked, setStorageBlocked] = useState(Boolean(initial.warning))
  const [appearanceSettings, setAppearanceSettings] = useState(readAppearance)
  const [appearancePreview, setAppearancePreview] = useState(null)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  const [themeWarning, setThemeWarning] = useState('')
  const [languageWarning, setLanguageWarning] = useState('')
  const [reminders, setReminders] = useState(readReminderSettings)
  const [reminderMessage, setReminderMessage] = useState('')
  const [page, setPage] = useState('Dashboard')
  const [mobileNav, setMobileNav] = useState(false)
  const [assignmentDialog, setAssignmentDialog] = useState(null)
  const [subjectDialog, setSubjectDialog] = useState(null)
  const [sessionMessage, setSessionMessage] = useState('')
  const [selectedSubject, setSelectedSubject] = useState(null)
  const [profileDialog, setProfileDialog] = useState(false)
  const activeAppearance = appearancePreview ?? appearanceSettings
  const theme = activeAppearance.themeMode === 'system' ? (systemDark ? 'dark' : 'light') : activeAppearance.themeMode

  const previewAppearance = useCallback((next) => {
    setAppearancePreview(next ? normalizeAppearance(next) : null)
  }, [])
  const applyAppearance = useCallback((next) => {
    setAppearanceSettings(normalizeAppearance(next))
    setAppearancePreview(null)
  }, [])

  useEffect(() => {
    if (storageBlocked) return
    try {
      localStorage.setItem(storageKey, JSON.stringify({ assignments, subjects, sessions, classes, timetable, timetableImage, profile }))
      if (storageWarning) setStorageWarning('')
    } catch (error) {
      setStorageWarning(`Your changes could not be saved in this browser: ${error.message}`)
    }
  }, [assignments, subjects, sessions, classes, timetable, timetableImage, profile])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.preset = activeAppearance.colorPreset
    document.documentElement.dataset.layout = activeAppearance.layout
    document.documentElement.dataset.sidebar = activeAppearance.sidebar
    document.documentElement.dataset.typography = activeAppearance.typography
    document.documentElement.dataset.fontSize = activeAppearance.fontSize
    document.documentElement.dataset.radius = activeAppearance.radius
    document.documentElement.dataset.cardStyle = activeAppearance.cardStyle
    document.documentElement.dataset.animations = String(activeAppearance.animations)
  }, [theme, activeAppearance])

  useEffect(() => {
    try {
      localStorage.setItem(appearanceKey, JSON.stringify(appearanceSettings))
      localStorage.setItem(themeKey, appearanceSettings.themeMode)
      setThemeWarning('')
    } catch (error) {
      setThemeWarning(`Appearance preferences could not be saved: ${error.message}`)
    }
  }, [appearanceSettings])

  useEffect(() => {
    const preference = window.matchMedia('(prefers-color-scheme: dark)')
    const updateSystemTheme = (event) => setSystemDark(event.matches)
    preference.addEventListener('change', updateSystemTheme)
    return () => preference.removeEventListener('change', updateSystemTheme)
  }, [])

  useEffect(() => {
    document.documentElement.lang = language === 'km' ? 'km' : 'en'
    try {
      localStorage.setItem(languageKey, language)
      setLanguageWarning('')
    } catch (error) {
      setLanguageWarning(`Language preference could not be saved: ${error.message}`)
    }
  }, [language])

  useEffect(() => {
    try {
      localStorage.setItem(reminderSettingsKey, JSON.stringify(reminders))
    } catch (error) {
      setReminderMessage(`Reminder settings could not be saved: ${error.message}`)
    }
  }, [reminders])

  useEffect(() => {
    if (!reminders.enabled || !('Notification' in window) || Notification.permission !== 'granted') return undefined

    let notified
    try {
      const saved = JSON.parse(localStorage.getItem(notifiedRemindersKey) || '[]')
      if (!Array.isArray(saved)) throw new Error('Saved reminder history has an unexpected format.')
      notified = new Set(saved)
    } catch (error) {
      setReminderMessage(`Could not load reminder history: ${error.message}`)
      return undefined
    }

    const checkDeadlines = () => {
      const now = Date.now()
      let updated = false
      try {
        assignments.forEach((assignment) => {
          if (assignment.status === 'Completed' || !assignment.due) return
          const dueTime = assignment.time || '23:59'
          const dueAt = new Date(`${assignment.due}T${dueTime}:00`).getTime()
          const reminderKey = `${assignment.id}:${assignment.due}:${dueTime}:${reminders.leadHours}`
          const remaining = dueAt - now
          if (!Number.isFinite(dueAt) || remaining <= 0 || remaining > reminders.leadHours * 60 * 60 * 1000 || notified.has(reminderKey)) return

          const subject = getSubject(subjects, assignment.subjectId)
          const notification = new Notification(translate(language, 'Deadline coming up: {title}', { title: assignment.title }), {
            body: translate(language, 'Due {date} at {time}{subject}', { date: dateLabel(assignment.due), time: dueTime, subject: subject ? ` · ${subject.name}` : '' }),
            tag: `studyflow-${reminderKey}`,
          })
          notification.onclick = () => {
            window.focus()
            notification.close()
          }
          notified.add(reminderKey)
          updated = true
        })
        if (updated) localStorage.setItem(notifiedRemindersKey, JSON.stringify([...notified].slice(-250)))
      } catch (error) {
        setReminderMessage(`A deadline reminder could not be shown: ${error.message}`)
      }
    }

    checkDeadlines()
    const interval = window.setInterval(checkDeadlines, 60_000)
    return () => window.clearInterval(interval)
  }, [assignments, subjects, reminders, language])

  const saveAssignment = (assignment) => {
    setAssignments((current) => assignment.id && current.some((item) => item.id === assignment.id) ? current.map((item) => item.id === assignment.id ? assignment : item) : [...current, { ...assignment, id: assignment.id ?? makeId() }])
    setAssignmentDialog(null)
  }
  const updateStatus = (id, status) => setAssignments((current) => current.map((item) => item.id === id ? { ...item, status } : item))
  const deleteAssignment = (id) => {
    if (!window.confirm(t('Delete this assignment and its study sessions?'))) return
    setAssignments((current) => current.filter((item) => item.id !== id))
    setSessions((current) => current.filter((item) => item.assignmentId !== id))
    setAssignmentDialog(null)
  }
  const saveSubject = (subject) => {
    setSubjects((current) => subjectDialog && current.some((item) => item.id === subject.id) ? current.map((item) => item.id === subject.id ? subject : item) : [...current, subject])
    setSubjectDialog(null)
  }
  const deleteSubject = (subject) => {
    const count = assignments.filter((item) => item.subjectId === subject.id).length
    if (count && !window.confirm(t('{name} has {count} assignment(s). Delete the subject and its assignments?', { name: subject.name, count }))) return
    if (count) setAssignments((current) => current.filter((item) => item.subjectId !== subject.id))
    setSessions((current) => current.filter((session) => assignments.some((item) => item.id === session.assignmentId && item.subjectId !== subject.id)))
    setSubjects((current) => current.filter((item) => item.id !== subject.id))
  }
  const navigate = (next) => { if (next === 'Assignments') setSelectedSubject(null); setAppearancePreview(null); setPage(next); setMobileNav(false) }
  const editSubjectAssignments = (subjectId) => { setSelectedSubject(subjectId); setPage('Assignments'); setMobileNav(false) }
  const restoreData = (value) => {
    if (!window.confirm(t('Replace this browser’s StudyFlow data with the selected backup?'))) return
    setAssignments(value.assignments)
    setSubjects(value.subjects)
    setSessions(value.sessions)
    setClasses(Array.isArray(value.classes) ? value.classes : [])
    setTimetable(Array.isArray(value.timetable) ? value.timetable : initialTimetable)
    setTimetableImage(normalizeTimetableImage(value.timetableImage))
    if (value.profile !== undefined) setProfile(normalizeProfile(value.profile))
  }
  const changeLanguage = (next) => {
    const selected = next === 'km' ? 'km' : 'en'
    document.documentElement.lang = selected
    setLanguage(selected)
  }
  const importClasses = (newClasses) => setClasses((current) => [...current, ...newClasses])
  const deleteClass = (id) => setClasses((current) => current.filter((item) => item.id !== id))
  const toggleTheme = () => applyAppearance({ ...activeAppearance, themeMode: theme === 'dark' ? 'light' : 'dark' })
  const cancelAppearance = () => { setAppearancePreview(null); setPage('Settings') }
  const resetAppearance = () => applyAppearance(normalizeAppearance())

  const signupAccount = async ({ name, email, password }) => {
    if (password.length < 8) throw new Error('Use a password with at least 8 characters.')
    const salt = window.crypto.getRandomValues(new Uint8Array(16))
    const passwordHash = await hashPassword(password, salt)
    const nextAccount = { name, email, salt: bytesToBase64(salt), passwordHash, access: 'all' }
    localStorage.setItem(accountKey, JSON.stringify(nextAccount))
    sessionStorage.setItem(accountSessionKey, email)
    setAccount(nextAccount)
    setProfile((current) => normalizeProfile({ ...current, name: current.name || name }))
    setLoggedIn(true)
  }

  const loginAccount = async ({ email, password }) => {
    const saved = readAccount()
    if (!saved || saved.email !== email) throw new Error('No account was found for this email.')
    const passwordHash = await hashPassword(password, base64ToBytes(saved.salt))
    if (passwordHash !== saved.passwordHash) throw new Error('Incorrect email or password.')
    sessionStorage.setItem(accountSessionKey, email)
    setProfile((current) => normalizeProfile({ ...current, name: current.name || saved.name }))
    setLoggedIn(true)
  }

  const logoutAccount = () => {
    try { sessionStorage.removeItem(accountSessionKey) } catch {}
    setLoggedIn(false)
  }

  return (
    <LanguageContext.Provider value={language}>
    {!loggedIn ? (
      <AuthScreen account={account} onLogin={loginAccount} onSignup={signupAccount} />
    ) : (
    <div className="app-shell">
      {mobileNav && <button className="mobile-backdrop" aria-label={t('Close navigation')} onClick={() => setMobileNav(false)} />}
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <button className="brand" aria-label={t('Go to StudyFlow dashboard')} onClick={() => navigate('Dashboard')}><img src="/studyflow-logo.png" alt="" /></button>
        <div className="nav-caption">{t('WORKSPACE')}</div>
        <nav className="main-nav">{navigation.map(([label, Icon]) => <button key={label} title={t(label)} aria-current={page === label ? 'page' : undefined} onClick={() => navigate(label)} className={`nav-item ${page === label ? 'nav-active' : ''}`}><Icon size={18} strokeWidth={1.8} /><span>{t(label)}</span>{label === 'Assignments' && <span className="nav-count">{assignments.filter((item) => item.status !== 'Completed').length}</span>}</button>)}</nav>
        <div className="sidebar-bottom"><div className="sidebar-tip"><span><Sparkles size={16} /></span><strong>{t('Small steps add up.')}</strong><p>{t('A little progress today is better than a perfect plan tomorrow.')}</p></div><button title={t('Settings & backup')} aria-current={page === 'Settings' || page === 'Appearance' ? 'page' : undefined} className={`nav-item settings-link ${page === 'Settings' || page === 'Appearance' ? 'nav-active' : ''}`} onClick={() => navigate('Settings')}><Settings size={18} /><span>{t('Settings & backup')}</span></button></div>
      </aside>
      <main className="main-panel">
        <header className="topbar"><div className="topbar-title"><button className="mobile-menu icon-button" aria-label={t('Open navigation')} onClick={() => setMobileNav(true)}><Menu size={20} /></button><span>{t('My workspace')}</span><ChevronRight size={14} /><strong>{t(page)}</strong></div><div className="topbar-right"><button className="icon-button theme-quick-toggle" aria-label={t(theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode')} title={t(theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode')} onClick={toggleTheme}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button><span className="today-chip"><CalendarDays size={15} />{dateLabel(today, { weekday: 'short', month: 'short', day: 'numeric' })}</span><button className="icon-button" aria-label={t('Log out')} title={t('Log out')} onClick={logoutAccount}><LogOut size={16} /></button><button className="avatar" aria-label={profile.name ? t('Edit {name} profile', { name: profile.name }) : t('Set up student profile')} title={profile.name || t('Student profile')} onClick={() => setProfileDialog(true)}><ProfileAvatar profile={profile} /></button></div></header>
        <div className="page-content">
          {storageWarning && <div className="storage-warning"><AlertCircle size={16} /><span>{t(storageWarning)}</span>{storageBlocked && <button className="storage-repair" onClick={() => { setStorageBlocked(false); setStorageWarning('') }}>{t('Start a fresh local workspace')}</button>}</div>}
          {themeWarning && <div className="storage-warning"><AlertCircle size={16} /><span>{t(themeWarning)}</span></div>}
          {languageWarning && <div className="storage-warning"><AlertCircle size={16} /><span>{t(languageWarning)}</span></div>}
          {sessionMessage && <div className="storage-warning"><AlertCircle size={16} /><span>{t(sessionMessage)}</span><button onClick={() => setSessionMessage('')} aria-label={t('Dismiss')}>×</button></div>}
          {page === 'Dashboard' && <Dashboard assignments={assignments} subjects={subjects} sessions={sessions} onAdd={() => setAssignmentDialog({})} onEdit={setAssignmentDialog} onStatus={updateStatus} onNavigate={navigate} dashboardOrder={activeAppearance.dashboardOrder} dashboardVisible={activeAppearance.dashboardVisible} />}
          {page === 'Assignments' && <AssignmentsPage assignments={assignments} subjects={subjects} initialSubject={selectedSubject} onAdd={() => setAssignmentDialog({})} onEdit={setAssignmentDialog} onStatus={updateStatus} />}
          {page === 'Subjects' && <SubjectsPage assignments={assignments} subjects={subjects} onAdd={() => setSubjectDialog({})} onEdit={setSubjectDialog} onDelete={deleteSubject} onSubjectAssignments={editSubjectAssignments} />}
          {page === 'Calendar' && <CalendarPage assignments={assignments} sessions={sessions} classes={classes} subjects={subjects} onEditAssignment={setAssignmentDialog} onSessionDate={(id, date) => setSessions((current) => current.map((item) => item.id === id ? { ...item, date } : item))} onNavigate={navigate} onImportClasses={importClasses} onDeleteClass={deleteClass} />}
          {page === 'My Timetable' && <Timetable timetable={timetable} timetableImage={timetableImage} onImageChange={setTimetableImage} subjects={subjects} onSave={(entry) => setTimetable((current) => current.some((item) => item.id === entry.id) ? current.map((item) => item.id === entry.id ? entry : item) : [...current, entry])} onImport={(entries) => setTimetable((current) => [...current, ...entries])} onDelete={(id) => setTimetable((current) => current.filter((item) => item.id !== id))} />}
          {page === 'Smart schedule' && <SchedulePage assignments={assignments} sessions={sessions} setSessions={setSessions} onEditAssignment={setAssignmentDialog} />}
          {page === 'Analytics' && <AnalyticsPage assignments={assignments} subjects={subjects} sessions={sessions} />}
          {page === 'Assignment scanner' && <ScannerPage subjects={subjects} onSave={saveAssignment} />}
          {page === 'Settings' && <SettingsPage assignments={assignments} subjects={subjects} sessions={sessions} classes={classes} timetable={timetable} timetableImage={timetableImage} profile={profile} onEditProfile={() => setProfileDialog(true)} onImport={restoreData} onNavigate={navigate} language={language} onLanguageChange={changeLanguage} reminders={reminders} onRemindersChange={setReminders} reminderMessage={reminderMessage} onReminderMessage={setReminderMessage} />}
          {page === 'Appearance' && <AppearancePage settings={appearanceSettings} onPreview={previewAppearance} onApply={applyAppearance} onReset={resetAppearance} onCancel={cancelAppearance} saveMessage={themeWarning ? t(themeWarning) : ''} />}
        </div>
      </main>
      <button className="scanner-fab" title={t('Scan assignment')} aria-label={t('Scan assignment')} onClick={() => navigate('Assignment scanner')}><FileImage size={17} /><span>{t('Scan assignment')}</span></button>
      {assignmentDialog && <AssignmentForm assignment={assignmentDialog.id ? assignmentDialog : null} subjects={subjects} onClose={() => setAssignmentDialog(null)} onSave={saveAssignment} onDelete={deleteAssignment} />}
      {subjectDialog && <SubjectForm subject={subjectDialog.id ? subjectDialog : null} onClose={() => setSubjectDialog(null)} onSave={saveSubject} />}
      {profileDialog && <ProfileForm profile={profile} onClose={() => setProfileDialog(false)} onSave={setProfile} />}
    </div>
    )}
    </LanguageContext.Provider>
  )
}
