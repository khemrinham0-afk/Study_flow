import { localDate } from './data'

const DAY_CODES = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 }
const DAY_NAMES = {
  sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6,
  'អាទិត្យ': 0, 'ថ្ងៃអាទិត្យ': 0, 'ចន្ទ': 1, 'ថ្ងៃចន្ទ': 1, 'អង្គារ': 2, 'ថ្ងៃអង្គារ': 2,
  'ពុធ': 3, 'ថ្ងៃពុធ': 3, 'ព្រហស្បតិ៍': 4, 'ថ្ងៃព្រហស្បតិ៍': 4, 'សុក្រ': 5, 'ថ្ងៃសុក្រ': 5,
  'សៅរ៍': 6, 'ថ្ងៃសៅរ៍': 6,
}

function decodeIcs(value = '') {
  return value.replace(/\\[nN]/g, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\').trim()
}

function dateParts(year, month, day) {
  const candidate = new Date(year, month - 1, day)
  if (candidate.getFullYear() !== year || candidate.getMonth() !== month - 1 || candidate.getDate() !== day) return ''
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function parseDate(value) {
  const text = String(value || '').trim()
  const iso = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (iso) return dateParts(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (us) return dateParts(Number(us[3]), Number(us[1]), Number(us[2]))
  const parsed = new Date(text)
  return Number.isNaN(parsed.getTime()) ? '' : localDate(parsed)
}

function parseIcsDate(value) {
  const text = String(value || '')
  const match = text.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/)
  if (!match) return null
  const [, y, mo, d, h, mi, , utc] = match
  if (!dateParts(Number(y), Number(mo), Number(d)) || Number(h || 0) > 23 || Number(mi || 0) > 59) return null
  if (utc) {
    const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h || 0), Number(mi || 0)))
    return { date: localDate(date), time: h ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` : '' }
  }
  const date = dateParts(Number(y), Number(mo), Number(d))
  return date ? { date, time: h ? `${h}:${mi}` : '' } : null
}

function normalizeTime(value) {
  const text = String(value || '').trim().toLowerCase().replace(/\./g, '')
  if (!text) return ''
  const match = text.match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(am|pm)?$/)
  if (!match) return ''
  let hour = Number(match[1])
  const minute = Number(match[2] || 0)
  if (minute > 59 || hour > 23 || (!match[3] && hour > 23)) return ''
  if (match[3]) {
    if (hour < 1 || hour > 12) return ''
    hour = (hour % 12) + (match[3] === 'pm' ? 12 : 0)
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function normalizeDays(value) {
  const text = String(value || '').trim().toLowerCase()
  if (!text) return []
  if (/^(mwf|m\/w\/f)$/.test(text.replace(/\s+/g, ''))) return [1, 3, 5]
  if (/^(tth|t\/th|tu\/th|tue\/thu)$/.test(text.replace(/\s+/g, ''))) return [2, 4]
  const found = new Set()
  const names = text.match(/\b(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues|tue|wed|thurs|thur|thu|fri|sat)\b/g) || []
  names.forEach((name) => {
    if (DAY_NAMES[name] !== undefined) found.add(DAY_NAMES[name])
  })
  const khmerNames = text.match(/(?:ថ្ងៃ)?(?:អាទិត្យ|ចន្ទ|អង្គារ|ពុធ|ព្រហស្បតិ៍|សុក្រ|សៅរ៍)/g) || []
  khmerNames.forEach((name) => {
    if (DAY_NAMES[name] !== undefined) found.add(DAY_NAMES[name])
  })
  return [...found].sort((a, b) => a - b)
}

function classRecord(values) {
  const title = String(values.title || '').trim()
  const days = [...new Set(values.days || [])].sort((a, b) => a - b)
  const rawStartDate = String(values.startDate || '').trim()
  const rawEndDate = String(values.endDate || '').trim()
  const parsedStartDate = parseDate(rawStartDate)
  const endDate = parseDate(rawEndDate)
  if (rawStartDate && !parsedStartDate) return { error: `“${title || 'Class'}” has an invalid start date.` }
  if (rawEndDate && !endDate) return { error: `“${title || 'Class'}” has an invalid end date.` }
  const startDate = parsedStartDate || (days.length ? localDate() : '')
  const startTime = normalizeTime(values.startTime)
  const endTime = normalizeTime(values.endTime)
  if (!title) return { error: 'Missing class or course name.' }
  if (!days.length && !startDate) return { error: `“${title}” needs a date or weekday.` }
  if (values.startTime && !startTime) return { error: `“${title}” has an invalid start time.` }
  if (values.endTime && !endTime) return { error: `“${title}” has an invalid end time.` }
  if (startDate && endDate && endDate < startDate) return { error: `“${title}” ends before it starts.` }
  return {
    event: {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      title,
      location: String(values.location || '').trim(),
      startDate,
      endDate,
      days,
      startTime,
      endTime,
    },
  }
}

function propertyMap(block) {
  const result = new Map()
  block.split(/\r?\n/).forEach((line) => {
    const colon = line.indexOf(':')
    if (colon < 0) return
    const keyParts = line.slice(0, colon).split(';')
    result.set(keyParts[0].toUpperCase(), { params: keyParts.slice(1), value: line.slice(colon + 1) })
  })
  return result
}

function parseIcs(text) {
  const unfolded = text.replace(/\r?\n[ \t]/g, '')
  const blocks = [...unfolded.matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)\r?\nEND:VEVENT/gi)]
  const classes = []
  const warnings = []
  blocks.forEach(([, block], index) => {
    const properties = propertyMap(block)
    const get = (name) => properties.get(name)?.value ?? ''
    const start = parseIcsDate(get('DTSTART'))
    const end = parseIcsDate(get('DTEND'))
    if (!start) {
      warnings.push(`Event ${index + 1} was skipped because its start date could not be read.`)
      return
    }
    const rule = get('RRULE')
    const frequency = rule.match(/(?:^|;)FREQ=([^;]+)/i)?.[1]?.toUpperCase()
    const byDay = rule.match(/(?:^|;)BYDAY=([^;]+)/i)?.[1]
    let days = []
    if (frequency === 'WEEKLY') {
      days = byDay
        ? byDay.split(',').map((code) => DAY_CODES[code.replace(/^[-+]?\d+/, '').toUpperCase()]).filter((day) => day !== undefined)
        : [new Date(`${start.date}T12:00:00`).getDay()]
    } else if (frequency === 'DAILY') {
      days = [0, 1, 2, 3, 4, 5, 6]
    } else if (frequency && frequency !== 'WEEKLY' && frequency !== 'DAILY') {
      warnings.push(`“${decodeIcs(get('SUMMARY')) || `Event ${index + 1}`}” uses a recurrence rule that is not supported and was imported as a one-time event.`)
    }
    const until = rule.match(/(?:^|;)UNTIL=([^;]+)/i)?.[1]
    const endDate = until ? parseIcsDate(until)?.date || '' : ''
    const result = classRecord({
      title: decodeIcs(get('SUMMARY')),
      location: decodeIcs(get('LOCATION')),
      startDate: start.date,
      endDate: days.length ? endDate : '',
      days,
      startTime: start.time,
      endTime: end?.time || '',
    })
    if (result.event) classes.push(result.event)
    else warnings.push(result.error)
  })
  return blocks.length ? { classes, warnings } : { classes: [], warnings: ['No calendar events (VEVENT) were found in this ICS file.'] }
}

function parseDelimited(text, delimiter) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  const source = text.replace(/^\uFEFF/, '')
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (char === '"') {
      if (quoted && source[index + 1] === '"') {
        cell += '"'
        index += 1
      } else {
        quoted = !quoted
      }
    } else if (char === delimiter && !quoted) {
      row.push(cell.trim())
      cell = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && source[index + 1] === '\n') index += 1
      row.push(cell.trim())
      if (row.some(Boolean)) rows.push(row)
      row = []
      cell = ''
    } else {
      cell += char
    }
  }
  row.push(cell.trim())
  if (row.some(Boolean)) rows.push(row)
  if (quoted) throw new Error('The CSV has an unfinished quoted field.')
  return rows
}

function parseCsv(text) {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim()) || ''
  const delimiter = ['\t', ',', ';'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0]
  const rows = parseDelimited(text, delimiter)
  if (rows.length < 2) return { classes: [], warnings: ['The CSV needs a header row and at least one class row.'] }
  const headers = rows[0].map((header) => header.toLowerCase().replace(/[\s_-]+/g, ''))
  const column = (aliases) => headers.findIndex((header) => aliases.includes(header))
  const indexes = {
    title: column(['title', 'event', 'class', 'course', 'subject', 'name', 'coursename', 'classname']),
    days: column(['days', 'day', 'weekdays', 'weekday', 'dayofweek']),
    startDate: column(['startdate', 'date', 'classdate']),
    endDate: column(['enddate', 'until', 'termend', 'semesterend']),
    startTime: column(['starttime', 'start', 'begintime', 'time']),
    endTime: column(['endtime', 'end', 'finishtime']),
    location: column(['location', 'room', 'place', 'building']),
  }
  if (indexes.title < 0) return { classes: [], warnings: ['Add a column named Course, Class, Subject, Title, or Event.'] }
  if (indexes.days < 0 && indexes.startDate < 0) return { classes: [], warnings: ['Add a Day/Weekday column for recurring classes, or a Date column for one-time events.'] }
  const classes = []
  const warnings = []
  rows.slice(1).forEach((row, index) => {
    const value = (key) => indexes[key] >= 0 ? row[indexes[key]] || '' : ''
    const result = classRecord({
      title: value('title'),
      location: value('location'),
      days: normalizeDays(value('days')),
      startDate: value('startDate'),
      endDate: value('endDate'),
      startTime: value('startTime'),
      endTime: value('endTime'),
    })
    if (result.event) classes.push(result.event)
    else if (row.some(Boolean)) warnings.push(`Row ${index + 2}: ${result.error}`)
  })
  if (!classes.length && !warnings.length) warnings.push('No class rows were found.')
  return { classes, warnings }
}

function parseScheduleText(text) {
  const classes = []
  const warnings = []
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  lines.forEach((line, index) => {
    const timeMatch = line.match(/\b(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?)\s*(?:-|–|—|to)\s*(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?)\b/i)
    const days = normalizeDays(line)
    if (!timeMatch || !days.length) return
    const times = timeMatch[0]
    const room = line.match(/\b(?:room|location|building)\s*[:#-]?\s*([a-z0-9 -]+)/i)?.[1]?.trim() || ''
    const title = line.replace(timeMatch[0], ' ').replace(/\b(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)\b/gi, ' ').replace(/\b(?:room|location|building)\s*[:#-]?\s*[a-z0-9 -]+/i, ' ').replace(/^[\s,;:|–—-]+|[\s,;:|–—-]+$/g, '').trim()
    const result = classRecord({ title, days, startDate: localDate(), startTime: timeMatch[1], endTime: timeMatch[2], location: room })
    if (result.event) classes.push(result.event)
    else if (line !== times) warnings.push(`Line ${index + 1}: ${result.error}`)
  })
  if (!classes.length) warnings.push('No rows with a weekday and time range were detected. Try a timetable CSV, or add/edit classes below.')
  return { classes, warnings }
}

export function parseScheduleFile(file) {
  const name = file.name.toLowerCase()
  if (name.endsWith('.ics')) return file.text().then(parseIcs)
  if (name.endsWith('.csv')) return file.text().then(parseCsv)
  if (name.endsWith('.pdf')) {
    return import('./pdfSchedule').then(({ extractPdfText }) => extractPdfText(file)).then(parseScheduleText)
  }
  throw new Error('Unsupported file type.')
}

export { normalizeDays as parseScheduleDays, parseScheduleText as parseTextSchedule }
