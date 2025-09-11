import React, { useEffect, useRef, useState } from 'react'

const API = 'http://localhost:3000'

export default function Student() {
  const videoRef = useRef(null)
  const [supported, setSupported] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if ('BarcodeDetector' in window) {
      setSupported(true)
    } else {
      setSupported(false)
    }
  }, [])

  useEffect(() => {
    // open camera
    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (videoRef.current) videoRef.current.srcObject = stream
        if (window.BarcodeDetector) {
          const detector = new BarcodeDetector({ formats: ['qr_code'] })
          const scanLoop = async () => {
            if (!videoRef.current) return
            try {
              const barcodes = await detector.detect(videoRef.current)
              if (barcodes.length) {
                handleScan(barcodes[0].rawValue)
              }
            } catch (e) {
              // ignore
            }
            requestAnimationFrame(scanLoop)
          }
          requestAnimationFrame(scanLoop)
        }
      } catch (e) {
        console.warn('camera permission denied or not available', e)
      }
    }
    start()
  }, [])

  async function handleScan(raw) {
    // raw is the encoded payload we put in teacher -> JSON string
    try {
      const parsed = JSON.parse(decodeURIComponent(raw))
      const { token, sessionId } = parsed
      // For demo, studentId is picked randomly or from prompt
      const studentId = prompt('Enter your student id (e.g. student:1)') || 'student:1'
      const r = await fetch(API + '/attendance.mark', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, sessionId, studentId })
      })
      const j = await r.json()
      if (j.ok) setMessage('✅ Attendance marked')
      else setMessage('❌ ' + (j.error || 'unknown'))
    } catch (e) {
      setMessage('Invalid QR payload')
    }
  }

  return (
    <div>
      <h2>Student — Scan to mark attendance</h2>
      <div>
        {supported ? <div>Camera scanning…</div> : <div>Your browser does not support BarcodeDetector. Please paste QR payload below.</div>}
        <video ref={videoRef} autoPlay playsInline muted style={{ width: 320, height: 240, background: '#000' }} />
      </div>
      <div style={{ marginTop: 12 }}>
        <input placeholder="Paste QR payload here" onKeyDown={async (e) => { if (e.key === 'Enter') { await handleScan(e.target.value) } }} />
        <div style={{ marginTop: 8 }}>{message}</div>
      </div>
    </div>
  )
}