import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

const STORAGE_KEY = 'monthly-task-tracker-v1'
const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December']
const pad = n => String(n).padStart(2, '0')
const monthKey = (year, month) => `${year}-${pad(month + 1)}`
const daysInMonth = (year, month) => new Date(year, month + 1, 0).getDate()

function readStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function App() {
  const today = new Date()
  const [year, setYear] = useState(today.getFullYear())
  const [month, setMonth] = useState(today.getMonth())
  const [store, setStore] = useState(readStore)
  const [taskInput, setTaskInput] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editingText, setEditingText] = useState('')
  const [activeTab, setActiveTab] = useState('tracker')
  const [showAdd, setShowAdd] = useState(false)
  const [notice, setNotice] = useState('')
  const importRef = useRef(null)

  const key = monthKey(year, month)
  const record = store[key] || { tasks: [], checks: {} }
  const tasks = record.tasks || []
  const totalDays = daysInMonth(year, month)
  const isCurrentMonth = year === today.getFullYear() && month === today.getMonth()
  const todayNumber = isCurrentMonth ? today.getDate() : null

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)) } catch {
      setNotice('Could not save data. Your browser storage may be full.')
    }
  }, [store])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3200)
    return () => clearTimeout(timer)
  }, [notice])

  function updateMonth(updater) {
    setStore(prev => {
      const current = prev[key] || { tasks: [], checks: {} }
      const next = typeof updater === 'function' ? updater(current) : updater
      return { ...prev, [key]: next }
    })
  }

  function addTask(e) {
    e?.preventDefault()
    const name = taskInput.trim()
    if (!name) return
    if (tasks.some(t => t.name.toLowerCase() === name.toLowerCase())) {
      setNotice('This task is already in your list.')
      return
    }
    updateMonth(current => ({
      ...current,
      tasks: [...current.tasks, { id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, name }]
    }))
    setTaskInput('')
    setShowAdd(false)
  }

  function deleteTask(id) {
    if (!window.confirm('Delete this task and its completion history for this month?')) return
    updateMonth(current => {
      const checks = { ...current.checks }
      delete checks[id]
      return { ...current, tasks: current.tasks.filter(t => t.id !== id), checks }
    })
  }

  function saveEdit(id) {
    const name = editingText.trim()
    if (!name) { setNotice('Task name cannot be empty.'); return }
    if (tasks.some(t => t.id !== id && t.name.toLowerCase() === name.toLowerCase())) {
      setNotice('A task with this name already exists.')
      return
    }
    updateMonth(current => ({ ...current, tasks: current.tasks.map(t => t.id === id ? { ...t, name } : t) }))
    setEditingId(null)
    setEditingText('')
  }

  function toggleCheck(taskId, day) {
    updateMonth(current => {
      const checks = { ...current.checks }
      const taskChecks = { ...(checks[taskId] || {}) }
      if (taskChecks[day]) delete taskChecks[day]
      else taskChecks[day] = true
      checks[taskId] = taskChecks
      return { ...current, checks }
    })
  }

  function countFor(taskId) {
    return Object.keys(record.checks?.[taskId] || {}).filter(day => record.checks[taskId][day]).length
  }

  const completedCells = tasks.reduce((sum, task) => sum + countFor(task.id), 0)
  const possibleCells = tasks.length * totalDays
  const overall = possibleCells ? Math.round((completedCells / possibleCells) * 100) : 0
  const reportRows = useMemo(() => tasks.map(task => {
    const done = countFor(task.id)
    return { ...task, done, percent: totalDays ? Math.round(done / totalDays * 100) : 0 }
  }), [tasks, record.checks, totalDays])

  function changeMonth(delta) {
    const date = new Date(year, month + delta, 1)
    setYear(date.getFullYear())
    setMonth(date.getMonth())
  }

  function goToToday() {
    setYear(today.getFullYear())
    setMonth(today.getMonth())
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify({ app: 'Monthly Task Tracker', version: 1, exportedAt: new Date().toISOString(), data: store }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `task-tracker-backup-${key}.json`
    a.click()
    URL.revokeObjectURL(url)
    setNotice('Backup downloaded.')
  }

  function importBackup(event) {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result)
        const data = parsed.data || parsed
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid backup')
        setStore(data)
        setNotice('Backup restored successfully.')
      } catch {
        setNotice('Could not read this backup file.')
      }
      event.target.value = ''
    }
    reader.readAsText(file)
  }

  const days = Array.from({ length: totalDays }, (_, i) => i + 1)

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={e => { e.preventDefault(); setActiveTab('tracker') }}>
          <span className="brand-mark">✓</span>
          <span>Daymark<span className="brand-dot">.</span></span>
        </a>
        <div className="top-actions">
          <button className="button button-quiet backup-button" onClick={exportBackup} title="Download a copy of your data">↓ <span>Export backup</span></button>
          <button className="button button-quiet backup-button" onClick={() => importRef.current?.click()} title="Restore from a backup">↑ <span>Import</span></button>
          <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={importBackup} />
          <span className="avatar">K</span>
        </div>
      </header>

      <main className="main-content">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">YOUR PERSONAL CONSISTENCY SPACE</p>
            <h1>Small steps. <span>Every day.</span></h1>
            <p className="subtitle">Add your tasks once, check them off daily, and see how consistently you show up.</p>
          </div>
          <div className="month-picker">
            <button className="icon-button" onClick={() => changeMonth(-1)} aria-label="Previous month">‹</button>
            <div className="month-label"><strong>{monthNames[month]}</strong><span>{year}</span></div>
            <button className="icon-button" onClick={() => changeMonth(1)} aria-label="Next month">›</button>
            {!isCurrentMonth && <button className="today-button" onClick={goToToday}>Today</button>}
          </div>
        </section>

        <section className="stats-grid">
          <div className="stat-card stat-primary">
            <div className="stat-top"><span>Monthly completion</span><span className="stat-icon">↗</span></div>
            <div className="stat-value">{overall}<small>%</small></div>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${overall}%` }} /></div>
            <p>{completedCells} of {possibleCells} possible check-ins</p>
          </div>
          <div className="stat-card">
            <div className="stat-top"><span>Tasks this month</span><span className="stat-icon soft">☷</span></div>
            <div className="stat-value">{tasks.length}</div>
            <p>Tasks on your list</p>
          </div>
          <div className="stat-card">
            <div className="stat-top"><span>Days in this month</span><span className="stat-icon soft">▦</span></div>
            <div className="stat-value">{totalDays}</div>
            <p>{monthNames[month]} {year}</p>
          </div>
          <div className="stat-card">
            <div className="stat-top"><span>Check-ins completed</span><span className="stat-icon soft">✓</span></div>
            <div className="stat-value">{completedCells}<small>/{possibleCells}</small></div>
            <p>Across all your tasks</p>
          </div>
        </section>

        <div className="tabs">
          <button className={activeTab === 'tracker' ? 'tab active' : 'tab'} onClick={() => setActiveTab('tracker')}>Daily tracker</button>
          <button className={activeTab === 'report' ? 'tab active' : 'tab'} onClick={() => setActiveTab('report')}>Monthly report</button>
        </div>

        {activeTab === 'tracker' ? (
          <section className="panel">
            <div className="panel-heading">
              <div><h2>Your monthly tasks</h2><p>One task list. A separate check-in for every day.</p></div>
              <button className="button button-primary" onClick={() => setShowAdd(v => !v)}>＋ Add a task</button>
            </div>

            {showAdd && (
              <form className="add-form" onSubmit={addTask}>
                <input autoFocus value={taskInput} onChange={e => setTaskInput(e.target.value)} placeholder="e.g. Study Python for 1 hour" maxLength={80} />
                <button className="button button-primary" type="submit">Save task</button>
                <button className="button button-quiet" type="button" onClick={() => { setShowAdd(false); setTaskInput('') }}>Cancel</button>
              </form>
            )}

            {tasks.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">☑</div>
                <h3>Your task list starts here</h3>
                <p>Add the tasks you want to track this month. You only need to add each task once.</p>
                <button className="button button-primary" onClick={() => setShowAdd(true)}>＋ Add your first task</button>
              </div>
            ) : (
              <>
                <div className="grid-hint"><span><i className="legend-dot done-dot" /> Completed</span><span><i className="legend-dot missed-dot" /> Not completed</span><span className="hint-right">Select any day to update its record</span></div>
                <div className="table-wrap">
                  <table className="tracker-table">
                    <thead><tr><th className="task-column">TASK</th>{days.map(day => <th key={day} className={day === todayNumber ? 'today-column' : ''}>{day}</th>)}<th className="total-column">DONE</th><th className="actions-column"></th></tr></thead>
                    <tbody>
                      {tasks.map(task => {
                        const done = countFor(task.id)
                        return <tr key={task.id}>
                          <td className="task-name-cell">
                            {editingId === task.id ? (
                              <div className="edit-inline"><input value={editingText} autoFocus onChange={e => setEditingText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') saveEdit(task.id); if (e.key === 'Escape') setEditingId(null) }} /><button onClick={() => saveEdit(task.id)} aria-label="Save task">✓</button></div>
                            ) : <span className="task-name">{task.name}</span>}
                          </td>
                          {days.map(day => {
                            const checked = Boolean(record.checks?.[task.id]?.[day])
                            return <td key={day} className={day === todayNumber ? 'today-column' : ''}>
                              <button className={`day-check ${checked ? 'checked' : ''}`} onClick={() => toggleCheck(task.id, day)} aria-label={`${task.name}, day ${day}, ${checked ? 'completed' : 'not completed'}`} title={`Day ${day}: ${checked ? 'Completed' : 'Not completed'}`}>{checked ? '✓' : ''}</button>
                            </td>
                          })}
                          <td className="total-cell"><strong>{done}</strong><span>/{totalDays}</span></td>
                          <td className="row-actions">
                            <button className="mini-action" title="Rename task" onClick={() => { setEditingId(task.id); setEditingText(task.name) }}>✎</button>
                            <button className="mini-action delete-action" title="Delete task" onClick={() => deleteTask(task.id)}>×</button>
                          </td>
                        </tr>
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="table-footer"><span>Showing {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'} across {totalDays} days</span><span>Changes save automatically</span></div>
              </>
            )}
          </section>
        ) : (
          <section className="panel report-panel">
            <div className="panel-heading"><div><h2>{monthNames[month]} performance</h2><p>Your consistency, measured one task at a time.</p></div><span className="report-badge">{overall}% overall</span></div>
            {tasks.length === 0 ? <div className="empty-state compact"><h3>No report yet</h3><p>Add some tasks in the Daily tracker to see your monthly report.</p><button className="button button-primary" onClick={() => setActiveTab('tracker')}>Go to daily tracker</button></div> : (
              <>
                <div className="report-summary"><div><span>Completed check-ins</span><strong>{completedCells}</strong></div><div><span>Missed / unchecked</span><strong>{possibleCells - completedCells}</strong></div><div><span>Possible check-ins</span><strong>{possibleCells}</strong></div></div>
                <div className="report-list">
                  {reportRows.map(task => <div className="report-row" key={task.id}>
                    <div className="report-row-top"><strong>{task.name}</strong><span>{task.done}/{totalDays} days <b>{task.percent}%</b></span></div>
                    <div className="progress-track"><div className="progress-fill" style={{ width: `${task.percent}%` }} /></div>
                  </div>)}
                </div>
                <p className="report-note">Unchecked days are counted as not completed. You can still update any day from the Daily tracker.</p>
              </>
            )}
          </section>
        )}

        <footer className="footer"><span>Daymark · Your progress belongs to you.</span><span>Saved on this browser <i className="save-dot" /></span></footer>
      </main>
      {notice && <div className="toast" role="status">{notice}</div>}
    </div>
  )
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>)
