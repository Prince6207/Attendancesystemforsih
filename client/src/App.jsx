import React, { useState } from 'react'
import Teacher from './Teacher'
import Student from './Student'

export default function App() {
  const [page, setPage] = useState('teacher')
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: 20 }}>
      <header style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
        <button onClick={() => setPage('teacher')}>Teacher</button>
        <button onClick={() => setPage('student')}>Student</button>
      </header>
      {page === 'teacher' ? <Teacher /> : <Student />}
    </div>
  )
}
