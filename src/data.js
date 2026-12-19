export function localDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function shiftDate(date, offset) {
  const result = new Date(`${date}T12:00:00`)
  result.setDate(result.getDate() + offset)
  return localDate(result)
}

const date = (offset) => shiftDate(localDate(), offset)

export const initialSubjects = [
  { id: 'subject-advanced-programming', name: 'Advanced Programming Language I', color: '#6366f1' },
  { id: 'subject-data-structures', name: 'Data Structure and Algorithms I', color: '#0891b2' },
  { id: 'subject-data-communication', name: 'Data Communication I', color: '#f59e0b' },
  { id: 'subject-probability-statistics', name: 'Probability and Statistics', color: '#ec4899' },
  { id: 'subject-discrete-math', name: 'Discrete Math', color: '#10b981' },
  { id: 'subject-database', name: 'Database I', color: '#8b5cf6' },
  { id: 'subject-project-practicum', name: 'Project Practicum', color: '#f97316' },
  { id: 'subject-english', name: 'English (Pre-intermediate)', color: '#64748b' },
]

export const initialTimetable = [
  { id: 'timetable-monday-statistics', subjectId: 'subject-probability-statistics', title: 'Probability and Statistics (PB)', day: 'Monday', startTime: '', endTime: '', location: 'Room B008', delivery: 'offline', color: '#ec4899', timeConfirmed: false },
  { id: 'timetable-tuesday-programming', subjectId: 'subject-advanced-programming', title: 'Advanced Programming Language I (APL I)', day: 'Tuesday', startTime: '', endTime: '', location: 'Room B009', delivery: 'offline', color: '#6366f1', timeConfirmed: false },
  { id: 'timetable-tuesday-communication', subjectId: 'subject-data-communication', title: 'Data Communication I (DC I)', day: 'Tuesday', startTime: '', endTime: '', location: 'Online', delivery: 'online', color: '#f59e0b', timeConfirmed: false },
  { id: 'timetable-wednesday-communication', subjectId: 'subject-data-communication', title: 'Data Communication I (DC I)', day: 'Wednesday', startTime: '', endTime: '', location: 'Online', delivery: 'online', color: '#f59e0b', timeConfirmed: false },
  { id: 'timetable-wednesday-discrete', subjectId: 'subject-discrete-math', title: 'Discrete Math (DM)', day: 'Wednesday', startTime: '', endTime: '', location: 'Online', delivery: 'online', color: '#10b981', timeConfirmed: false },
  { id: 'timetable-thursday-project', subjectId: 'subject-project-practicum', title: 'Project Practicum', day: 'Thursday', startTime: '', endTime: '', location: 'Online', delivery: 'online', color: '#f97316', timeConfirmed: false },
  { id: 'timetable-thursday-english', subjectId: 'subject-english', title: 'English (Pre-intermediate)', day: 'Thursday', startTime: '', endTime: '', location: 'Online', delivery: 'online', color: '#64748b', timeConfirmed: false },
  { id: 'timetable-thursday-database', subjectId: 'subject-database', title: 'Database I (DB I)', day: 'Thursday', startTime: '', endTime: '', location: 'Online', delivery: 'online', color: '#8b5cf6', timeConfirmed: false },
  { id: 'timetable-thursday-data-structures', subjectId: 'subject-data-structures', title: 'Data Structure and Algorithms I (DSA I)', day: 'Thursday', startTime: '', endTime: '', location: 'Room B009', delivery: 'offline', color: '#0891b2', timeConfirmed: false },
  { id: 'timetable-friday-data-structures', subjectId: 'subject-data-structures', title: 'Data Structure and Algorithms I (DSA I)', day: 'Friday', startTime: '', endTime: '', location: 'Room B005', delivery: 'offline', color: '#0891b2', timeConfirmed: false },
  { id: 'timetable-friday-database', subjectId: 'subject-database', title: 'Database I (DB I)', day: 'Friday', startTime: '', endTime: '', location: 'Online', delivery: 'online', color: '#8b5cf6', timeConfirmed: false },
]

export const initialAssignments = [
  { id: 'assignment-advanced-programming', title: 'Object-Oriented Programming Exercise', subjectId: 'subject-advanced-programming', teacher: '', description: 'Complete the object-oriented programming exercises and test the solution.', assigned: date(-4), due: date(0), time: '17:00', priority: 'High', hours: 3, status: 'In Progress' },
  { id: 'assignment-linked-list', title: 'Linked List and Algorithm Lab', subjectId: 'subject-data-structures', teacher: '', description: 'Implement and test a doubly linked list.', assigned: date(-2), due: date(2), time: '23:59', priority: 'High', hours: 4, status: 'Not Started' },
  { id: 'assignment-network-model', title: 'Network Model Worksheet', subjectId: 'subject-data-communication', teacher: '', description: '', assigned: date(-5), due: date(-1), time: '09:00', priority: 'Medium', hours: 2, status: 'Not Started' },
  { id: 'assignment-essay', title: 'Pre-intermediate English Writing', subjectId: 'subject-english', teacher: '', description: 'Write and revise the assigned paragraph or short essay.', assigned: date(-3), due: date(5), time: '12:00', priority: 'Medium', hours: 5, status: 'In Progress' },
  { id: 'assignment-statistics', title: 'Probability Problem Set', subjectId: 'subject-probability-statistics', teacher: '', description: '', assigned: date(-1), due: date(7), time: '08:00', priority: 'Low', hours: 2, status: 'Not Started' },
  { id: 'assignment-discrete-math', title: 'Set Theory and Logic Review', subjectId: 'subject-discrete-math', teacher: '', description: '', assigned: date(-12), due: date(-4), time: '23:59', priority: 'Medium', hours: 3, status: 'Completed' },
  { id: 'assignment-database', title: 'Database Schema Lab', subjectId: 'subject-database', teacher: '', description: '', assigned: date(-14), due: date(-6), time: '15:00', priority: 'High', hours: 4, status: 'Completed' },
  { id: 'assignment-project', title: 'Project Practicum Progress Report', subjectId: 'subject-project-practicum', teacher: '', description: '', assigned: date(-16), due: date(-8), time: '10:00', priority: 'Low', hours: 1, status: 'Completed' },
]
