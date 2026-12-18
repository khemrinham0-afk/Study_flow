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
  { id: 'subject-calculus', name: 'Calculus II', color: '#6366f1' },
  { id: 'subject-data-structures', name: 'Data Structures', color: '#0891b2' },
  { id: 'subject-physics', name: 'Physics', color: '#f59e0b' },
  { id: 'subject-english', name: 'English Writing', color: '#ec4899' },
]

export const initialAssignments = [
  { id: 'assignment-integration', title: 'Integration Problem Set', subjectId: 'subject-calculus', teacher: 'Dr. Sok', description: 'Complete problems 1–12 and show your working.', assigned: date(-4), due: date(0), time: '17:00', priority: 'High', hours: 3, status: 'In Progress' },
  { id: 'assignment-linked-list', title: 'Linked List Lab', subjectId: 'subject-data-structures', teacher: 'Ms. Chan', description: 'Implement and test a doubly linked list.', assigned: date(-2), due: date(2), time: '23:59', priority: 'High', hours: 4, status: 'Not Started' },
  { id: 'assignment-kinematics', title: 'Kinematics Worksheet', subjectId: 'subject-physics', teacher: 'Mr. Vann', description: '', assigned: date(-5), due: date(-1), time: '09:00', priority: 'Medium', hours: 2, status: 'Not Started' },
  { id: 'assignment-essay', title: 'Argumentative Essay Draft', subjectId: 'subject-english', teacher: 'Ms. Lim', description: 'Bring a first draft for peer review.', assigned: date(-3), due: date(5), time: '12:00', priority: 'Medium', hours: 5, status: 'In Progress' },
  { id: 'assignment-series', title: 'Series Convergence Quiz Prep', subjectId: 'subject-calculus', teacher: 'Dr. Sok', description: '', assigned: date(-1), due: date(7), time: '08:00', priority: 'Low', hours: 2, status: 'Not Started' },
  { id: 'assignment-binary-tree', title: 'Binary Tree Traversal', subjectId: 'subject-data-structures', teacher: 'Ms. Chan', description: '', assigned: date(-12), due: date(-4), time: '23:59', priority: 'Medium', hours: 3, status: 'Completed' },
  { id: 'assignment-pendulum', title: 'Lab Report: Pendulum', subjectId: 'subject-physics', teacher: 'Mr. Vann', description: '', assigned: date(-14), due: date(-6), time: '15:00', priority: 'High', hours: 4, status: 'Completed' },
  { id: 'assignment-reading', title: 'Reading Response #3', subjectId: 'subject-english', teacher: 'Ms. Lim', description: '', assigned: date(-16), due: date(-8), time: '10:00', priority: 'Low', hours: 1, status: 'Completed' },
]
