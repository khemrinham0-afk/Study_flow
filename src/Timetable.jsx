import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle, CalendarDays, Check, ChevronDown, Download, Expand, MapPin, Pencil,
  Minus, Monitor, Plus, RotateCcw, Trash2, X,
} from 'lucide-react'
import { useT } from './i18n'

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const dayLabels = { Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu', Friday: 'Fri', Saturday: 'Sat' }
const timetableImage = '/images/class-timetable-original.webp'
const dayStart = 7 * 60
const dayEnd = 17 * 60
const makeId = () => `timetable-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const minutes = (time) => {
  if (!/^\d{2}:\d{2}$/.test(time || '')) return NaN
  const [hours, mins] = time.split(':').map(Number)
  return hours * 60 + mins
}

function classTimeLabel(item) {
  return item.startTime && item.endTime ? `${item.startTime}–${item.endTime}` : 'Time needs confirmation'
}

function ClassForm({ item, classes, subjects, onClose, onSave, onDelete }) {
  const t = useT()
  const firstSubject = subjects[0]
  const [form, setForm] = useState(() => item ? { ...item } : {
    subjectId: firstSubject?.id ?? '',
    title: firstSubject?.name ?? '',
    day: 'Monday',
    startTime: '',
    endTime: '',
    location: '',
    delivery: 'offline',
    color: firstSubject?.color ?? '#6366f1',
    timeConfirmed: false,
  })
  const [error, setError] = useState('')
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const changeSubject = (event) => {
    const subject = subjects.find((entry) => entry.id === event.target.value)
    if (subject) setForm((current) => ({ ...current, subjectId: subject.id, title: subject.name, color: subject.color }))
  }

  const submit = (event) => {
    event.preventDefault()
    const title = form.title.trim()
    if (!title) return setError('Choose a subject or enter a course name.')
    if (!form.day || !days.includes(form.day)) return setError('Choose a day for this class.')
    if (Boolean(form.startTime) !== Boolean(form.endTime)) return setError('Enter both a start time and an end time.')
    if (!form.startTime && !item) return setError('Add a time for this new class.')
    if (form.startTime) {
      const start = minutes(form.startTime)
      const end = minutes(form.endTime)
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < dayStart || end > dayEnd || end <= start) {
        return setError('Class times must be in order and within 07:00–17:00.')
      }
      const overlap = classes.some((existing) => existing.id !== item?.id
        && existing.day === form.day
        && existing.startTime
        && existing.endTime
        && start < minutes(existing.endTime)
        && end > minutes(existing.startTime))
      if (overlap) return setError('This class overlaps another class on the same day. Choose a different time.')
    }
    if (form.delivery === 'offline' && !form.location.trim()) return setError('Enter a classroom for an offline class.')
    onSave({
      ...form,
      id: item?.id ?? makeId(),
      title,
      location: form.delivery === 'online' ? 'Online' : form.location.trim(),
      timeConfirmed: Boolean(form.startTime && form.endTime),
    })
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form className="modal timetable-modal" onSubmit={submit}>
        <div className="modal-heading">
          <div><span className="eyebrow">{t('MY TIMETABLE')}</span><h2>{t(item ? 'Edit class' : 'Add a class')}</h2></div>
          <button type="button" className="icon-button" aria-label={t('Close')} onClick={onClose}><X size={19} /></button>
        </div>
        <label className="form-field">{t('Subject')}
          <select className="field" value={form.subjectId} onChange={changeSubject}>
            <option value="">{t('Choose a subject')}</option>
            {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
        </label>
        <label className="form-field">{t('Course name')}
          <input className="field" value={form.title} onChange={update('title')} placeholder={t('Course name')} />
        </label>
        <div className="form-grid">
          <label className="form-field">{t('Day')}<select className="field" value={form.day} onChange={update('day')}>{days.map((day) => <option key={day} value={day}>{t(day)}</option>)}</select></label>
          <label className="form-field">{t('Class format')}<select className="field" value={form.delivery} onChange={update('delivery')}><option value="offline">{t('Offline')}</option><option value="online">{t('Online')}</option></select></label>
          {form.delivery === 'offline' && <label className="form-field form-full">{t('Classroom')}<input className="field" value={form.location} onChange={update('location')} placeholder={t('e.g. Room B009')} /></label>}
          <label className="form-field">{t('Start time')}<input className="field" type="time" min="07:00" max="17:00" value={form.startTime} onChange={update('startTime')} /></label>
          <label className="form-field">{t('End time')}<input className="field" type="time" min="07:00" max="17:00" value={form.endTime} onChange={update('endTime')} /></label>
          <label className="form-field form-full timetable-color-field">{t('Subject color')}<span><input type="color" aria-label={t('Subject color')} value={form.color} onChange={update('color')} /><small>{t('Used for this course on the timetable')}</small></span></label>
        </div>
        {item && !form.startTime && <p className="timetable-form-hint"><AlertCircle size={14} />{t('The original time could not be verified. Leave blank to keep this class marked for confirmation.')}</p>}
        {error && <p className="form-error" role="alert"><AlertCircle size={15} />{t(error)}</p>}
        <div className="modal-actions">{item && <button type="button" className="button button-danger" onClick={() => onDelete(item.id)}><Trash2 size={15} />{t('Delete')}</button>}<span /><button type="button" className="button" onClick={onClose}>{t('Cancel')}</button><button type="submit" className="button button-primary"><Check size={15} />{t(item ? 'Save changes' : 'Add class')}</button></div>
      </form>
    </div>
  )
}

function ClassDetails({ item, onEdit, compact = false }) {
  const t = useT()
  return (
    <div className={`timetable-class ${compact ? 'timetable-class-compact' : ''}`} style={{ '--class-color': item.color || '#6366f1' }}>
      <div className="timetable-class-copy">
        <strong>{item.title}</strong>
        <span className="timetable-class-location">{item.delivery === 'online' ? <Monitor size={12} /> : <MapPin size={12} />}{t(item.delivery === 'online' ? 'Online' : item.location)}</span>
      </div>
      {onEdit && <button type="button" className="icon-button timetable-class-edit" aria-label={t('Edit {title}', { title: item.title })} onClick={() => onEdit(item)}><Pencil size={14} /></button>}
    </div>
  )
}

function Timeline({ items, selectedDay, onEdit }) {
  const t = useT()
  const visibleDays = selectedDay ? [selectedDay] : days
  const hours = Array.from({ length: 11 }, (_, index) => index + 7)
  return (
    <div className={`timetable-timeline-wrap ${selectedDay ? 'timetable-daily' : ''}`} role="region" aria-label={t(selectedDay ? 'Daily timetable' : 'Weekly timetable')} tabIndex="0">
      <div className="timetable-timeline" style={{ '--day-count': visibleDays.length }}>
        <div className="timetable-axis-heading">{t('Time')}</div>
        {visibleDays.map((day) => <div className="timetable-day-heading" key={day}>{t(day)}</div>)}
        <div className="timetable-time-axis">{hours.map((hour) => <span key={hour} style={{ top: `${((hour * 60 - dayStart) / (dayEnd - dayStart)) * 100}%` }}>{`${String(hour).padStart(2, '0')}:00`}</span>)}</div>
        {visibleDays.map((day) => {
          const dayItems = items.filter((item) => item.day === day && item.startTime && item.endTime)
          return <div className="timetable-day-track" key={day}>
            {hours.map((hour) => <span className="timetable-hour-line" key={hour} style={{ top: `${((hour * 60 - dayStart) / (dayEnd - dayStart)) * 100}%` }} />)}
            {dayItems.map((item) => {
              const top = ((minutes(item.startTime) - dayStart) / (dayEnd - dayStart)) * 100
              const height = ((minutes(item.endTime) - minutes(item.startTime)) / (dayEnd - dayStart)) * 100
              return <div className="timetable-event" key={item.id} style={{ '--event-top': `${top}%`, '--event-height': `${height}%`, '--class-color': item.color || '#6366f1' }}>
                <span className="timetable-event-time">{classTimeLabel(item)}</span>
                <ClassDetails item={item} onEdit={onEdit} compact />
              </div>
            })}
          </div>
        })}
      </div>
    </div>
  )
}

export default function Timetable({ timetable, subjects, onSave, onDelete }) {
  const t = useT()
  const [tab, setTab] = useState('interactive')
  const [view, setView] = useState('week')
  const [selectedDay, setSelectedDay] = useState('Monday')
  const [editing, setEditing] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [imageAvailable, setImageAvailable] = useState(false)
  const [imageMessage, setImageMessage] = useState('')
  const [showImageError, setShowImageError] = useState(false)
  const viewerRef = useRef(null)
  const sortedItems = useMemo(() => [...timetable].sort((a, b) => days.indexOf(a.day) - days.indexOf(b.day) || (a.startTime || '').localeCompare(b.startTime || '') || String(a.title || '').localeCompare(String(b.title || ''))), [timetable])
  const pending = sortedItems.filter((item) => !item.startTime || !item.endTime || item.timeConfirmed === false)
  const confirmed = sortedItems.filter((item) => item.startTime && item.endTime && item.timeConfirmed !== false)
  const visibleList = view === 'day' ? sortedItems.filter((item) => item.day === selectedDay) : sortedItems

  const openFullscreen = async () => {
    if (!viewerRef.current?.requestFullscreen) {
      setImageMessage(t('Full-screen viewing is not supported by this browser.'))
      return
    }
    try {
      await viewerRef.current.requestFullscreen()
      setImageMessage('')
    } catch (error) {
      setImageMessage(t('Could not open full screen: {message}', { message: error.message }))
    }
  }

  const removeClass = (id) => {
    if (!window.confirm(t('Delete this class from your timetable?'))) return
    onDelete(id)
    setEditing(null)
  }

  return (
    <div className="page-stack timetable-page">
      <div className="page-intro">
        <div><p className="eyebrow">{t('YOUR WEEK AT A GLANCE')}</p><h2>{t('My Timetable')}</h2><p className="muted">{t('View your original schedule or manage your weekly classes.')}</p></div>
        {tab === 'interactive' && <button type="button" className="button button-primary" onClick={() => setEditing({})}><Plus size={15} />{t('Add class')}</button>}
      </div>
      <div className="timetable-tabs" role="tablist" aria-label={t('Timetable views')}>
        <button type="button" role="tab" aria-selected={tab === 'original'} className={tab === 'original' ? 'selected' : ''} onClick={() => setTab('original')}><CalendarDays size={15} />{t('Original Schedule')}</button>
        <button type="button" role="tab" aria-selected={tab === 'interactive'} className={tab === 'interactive' ? 'selected' : ''} onClick={() => setTab('interactive')}><CalendarDays size={15} />{t('Interactive Schedule')}</button>
      </div>

      {tab === 'original' ? (
        <section className="card timetable-original-card">
          <div className="timetable-card-heading"><div><h3>{t('Original class timetable')}</h3><p>{t('Zoom the original image, open it full screen, or download it.')}</p></div><a className={`button ${imageAvailable ? '' : 'button-disabled'}`} href={timetableImage} download="class-timetable-original.webp" aria-disabled={!imageAvailable} onClick={(event) => !imageAvailable && event.preventDefault()}><Download size={15} />{t('Download image')}</a></div>
          <div className="timetable-image-viewer" ref={viewerRef}>
            <div className="timetable-image-toolbar">
              <span>{t('Zoom')}: {Math.round(zoom * 100)}%</span>
              <div><button type="button" className="icon-button" aria-label={t('Zoom out')} disabled={zoom <= 0.5} onClick={() => setZoom((value) => Math.max(0.5, value - 0.25))}><Minus size={16} /></button><button type="button" className="icon-button" aria-label={t('Reset zoom')} onClick={() => setZoom(1)}><RotateCcw size={15} /></button><button type="button" className="icon-button" aria-label={t('Zoom in')} disabled={zoom >= 2.5} onClick={() => setZoom((value) => Math.min(2.5, value + 0.25))}><Plus size={16} /></button><button type="button" className="icon-button" aria-label={t('View full screen')} onClick={openFullscreen}><Expand size={15} /></button></div>
            </div>
            <div className="timetable-image-stage">
              <img src={timetableImage} alt={t('Original uploaded class timetable')} hidden={!imageAvailable} style={{ '--image-zoom': zoom }} onLoad={() => { setImageAvailable(true); setShowImageError(false) }} onError={() => { setImageAvailable(false); setShowImageError(true) }} />
              {showImageError && <div className="timetable-image-missing" role="status"><AlertCircle size={22} /><strong>{t('Original timetable image not found')}</strong><span>{t('Place the unmodified image at public/images/class-timetable-original.webp to display it here.')}</span></div>}
            </div>
          </div>
          {imageMessage && <p className="timetable-form-hint" role="status"><AlertCircle size={14} />{imageMessage}</p>}
        </section>
      ) : (
        <>
          <div className="timetable-toolbar">
            <div className="timetable-view-switch" role="group" aria-label={t('Schedule layout')}>
              {[['week', 'Weekly View'], ['day', 'Daily View'], ['list', 'List View']].map(([value, label]) => <button type="button" key={value} aria-pressed={view === value} className={view === value ? 'selected' : ''} onClick={() => setView(value)}>{t(label)}</button>)}
            </div>
            {view === 'day' && <label className="timetable-day-select">{t('Choose day')}<select className="field" value={selectedDay} onChange={(event) => setSelectedDay(event.target.value)}>{days.map((day) => <option value={day} key={day}>{t(day)}</option>)}</select></label>}
          </div>
          {view !== 'list' && <Timeline items={confirmed} selectedDay={view === 'day' ? selectedDay : null} onEdit={setEditing} />}
          {pending.length > 0 && <section className="timetable-confirmation" aria-labelledby="timetable-confirmation-title">
            <div className="timetable-confirmation-heading"><AlertCircle size={17} /><div><h3 id="timetable-confirmation-title">{t('Time needs confirmation')}</h3><p>{t('The source timetable image was not available to verify these time ranges. Edit each class to enter its exact time.')}</p></div></div>
            <div className="timetable-pending-list">{pending.filter((item) => view !== 'day' || item.day === selectedDay).map((item) => <button type="button" className="timetable-pending-row" key={item.id} onClick={() => setEditing(item)}><span className="timetable-pending-dot" style={{ backgroundColor: item.color }} /><span><strong>{item.title}</strong><small>{t(item.day)} · {item.location || t(item.delivery === 'online' ? 'Online' : 'Classroom not set')}</small></span><span className="timetable-pending-action">{t('Confirm time')} <ChevronDown size={14} /></span></button>)}</div>
          </section>}
          {view === 'list' && <section className="timetable-list">
            {days.map((day) => {
              const dayItems = visibleList.filter((item) => item.day === day)
              return <div className="timetable-list-day" key={day}><h3>{t(day)}</h3>{dayItems.length ? dayItems.map((item) => <div className="timetable-list-row" key={item.id}><span className="timetable-list-time">{classTimeLabel(item)}</span><ClassDetails item={item} onEdit={setEditing} /><button type="button" className="icon-button" aria-label={t('Edit {title}', { title: item.title })} onClick={() => setEditing(item)}><ChevronDown size={15} /></button></div>) : <p className="timetable-empty-day">{t('No classes currently listed.')}</p>}</div>
            })}
          </section>}
          {timetable.length === 0 && <div className="timetable-empty-state"><CalendarDays size={22} /><p>{t('No classes yet. Add a class to build your timetable.')}</p><button className="button button-primary" onClick={() => setEditing({})}><Plus size={15} />{t('Add class')}</button></div>}
        </>
      )}
      {editing && <ClassForm item={editing.id ? editing : null} classes={timetable} subjects={subjects} onClose={() => setEditing(null)} onSave={(value) => { onSave(value); setEditing(null) }} onDelete={removeClass} />}
    </div>
  )
}
