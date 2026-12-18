import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts'
import { useT } from './i18n'

export function StudyHoursChart({ data, height = 185 }) {
  const t = useT()
  return (
    <div className="chart-area" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barSize={22} margin={{ top: 8, right: 4, left: -22, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#eef0f5" />
          <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#8b91a1', fontSize: 11 }} />
          <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#8b91a1', fontSize: 11 }} />
          <Tooltip cursor={{ fill: '#f4f5ff' }} formatter={(value) => [`${value} ${t('hours')}`, t('Study time')]} />
          <Bar dataKey="hours" fill="#6668ed" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CompletionChart({ completed, remaining, percent }) {
  const t = useT()
  return (
    <div className="progress-chart">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={[{ name: t('Completed'), value: completed, color: '#6668ed' }, { name: t('Remaining'), value: remaining, color: '#e9eaf2' }]} dataKey="value" innerRadius={62} outerRadius={78} stroke="none" startAngle={90} endAngle={-270}>
            {[{ color: '#6668ed' }, { color: '#e9eaf2' }].map((entry, index) => <Cell key={index} fill={entry.color} />)}
          </Pie>
          <Tooltip />
        </PieChart>
      </ResponsiveContainer>
      <div className="progress-center"><strong>{percent}%</strong><span>{t('complete')}</span></div>
    </div>
  )
}
