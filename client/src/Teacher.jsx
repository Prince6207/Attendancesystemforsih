import React, { useEffect, useState, useRef } from 'react'

const API = 'http://localhost:3000'

export default function Teacher() {
  const [sessionId, setSessionId] = useState(null)
  const [streamUrl, setStreamUrl] = useState(null)
  const wsRef = useRef(null)
  const [token, setToken] = useState(null)
  const [summary, setSummary] = useState({ total: 0, present: 0, absent: 0 })
  const [ended, setEnded] = useState(false)

  async function createSession() {
    const r = await fetch(API + '/session.create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    const j = await r.json()
    setSessionId(j.sessionId)
    setStreamUrl(j.streamUrl)
  }

  useEffect(() => {
    if (!streamUrl) return;
    // connect websocket
    const ws = new WebSocket(streamUrl)
    wsRef.current = ws
    ws.onmessage = (ev) => {
      const data = JSON.parse(ev.data)
      if (data.type === 'token') {
        setToken(data.token)
      } else if (data.type === 'attendance_update') {
        setSummary({ total: data.total, present: data.present, absent: data.absent })
      } else if (data.type === 'ended') {
        setEnded(true)
      }
    }
    return () => ws.close()
  }, [streamUrl])

  useEffect(() => {
    // fetch summary periodically
    if (!sessionId) return;
    let id = setInterval(async () => {
      const r = await fetch(API + `/session/${sessionId}/summary`)
      const j = await r.json()
      setSummary(j)
      if (j.ended) setEnded(true)
    }, 2000)
    return () => clearInterval(id)
  }, [sessionId])

  async function endSession() {
    if (!sessionId) return;
    await fetch(API + '/session.end', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId }) })
    setEnded(true)
  }

  function qrUrl() {
    if (!token || !sessionId) return ''
    // We'll encode a simple string: tk:...;sid:...
    const payload = encodeURIComponent(JSON.stringify({ token, sessionId }))
    return `https://api.qrserver.com/v1/create-qr-code/?data=${payload}&size=300x300`
  }

  return (
    <div style={{ display: 'flex', gap: 20 }}>
      <div style={{ flex: 1 }}>
        <h2>Teacher — Start Attendance</h2>
        {!sessionId ? (
          <button onClick={createSession}>Start Session</button>
        ) : (
          <div>
            <div style={{ marginBottom: 8 }}>Session ID: <code>{sessionId}</code></div>
            <div style={{ position: 'relative', width: 320, height: 320, borderRadius: 6, overflow: 'hidden' }}>
              {token ? (
                <img src={qrUrl()} alt="qr" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div style={{ padding: 40 }}>Waiting for token...</div>
              )}
              <div style={{ position: 'absolute', left: 8, top: 8, background: 'rgba(255,255,255,0.9)', padding: '6px 8px', borderRadius: 6, fontSize: 12 }}>
                {token ? <div>token rotating (server pushes every 2s)</div> : null}
              </div>
            </div>
            <div style={{ marginTop: 12 }}>
              <button onClick={endSession} disabled={ended}>End Session</button>
              {' '}
              {sessionId && <a href={`${API}/session/${sessionId}/export.csv`} target="_blank" rel="noreferrer"><button>Export CSV</button></a>}
            </div>
          </div>
        )}
      </div>

      <aside style={{ width: 220, borderLeft: '1px solid #eee', paddingLeft: 20 }}>
        <h3>Live</h3>
        <div>Total: {summary.total}</div>
        <div>Present: {summary.present}</div>
        <div>Absent: {summary.absent}</div>
        <div style={{ marginTop: 12, color: ended ? 'red' : 'green' }}>{ended ? 'Session ended' : 'Active'}</div>
      </aside>
    </div>
  )
}