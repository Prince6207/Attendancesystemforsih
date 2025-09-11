import express from 'express';
import http from 'http';
import WebSocket, { WebSocketServer } from 'ws';
import crypto from 'crypto';
import cors from 'cors';

// --- Server Setup and Configuration ---
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const HTTP_PORT = process.env.PORT || 3000;
const HMAC_SECRET = process.env.HMAC_SECRET;

app.use(cors({
    origin: 'http://localhost:5173',
    credentials: true
}));

// Ensure HMAC_SECRET is set
if (!HMAC_SECRET) {
    console.error('Error: HMAC_SECRET environment variable is not set. Please set it before running.');
    process.exit(1);
}

// --- Middleware ---
// app.use(express.json()); // Parses incoming JSON requests

// --- Data Stores (in-memory for this example) ---
// In a real application, you would use a database.
const sessions = new Map();
const students = new Map();

// Populate with some dummy data for testing
const session1 = {
    id: 'session-1',
    whitelistedStudents: new Set(['student-101', 'student-102', 'student-103']),
    attendees: new Map(),
    endedAt: null,
};
const session2 = {
    id: 'session-2',
    whitelistedStudents: new Set(['student-104', 'student-105']),
    attendees: new Map(),
    endedAt: null,
};
sessions.set(session1.id, session1);
sessions.set(session2.id, session2);

students.set('student-101', { id: 'student-101', name: 'Alice Smith' });
students.set('student-102', { id: 'student-102', name: 'Bob Johnson' });
students.set('student-103', { id: 'student-103', name: 'Charlie Brown' });

// --- Helper Functions ---
// Simple token signing function
const signToken = (payload) => {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = crypto.createHmac('sha256', HMAC_SECRET).update(`${header}.${body}`).digest('base64url');
    return `${header}.${body}.${signature}`;
};

// Simple token verification function
const verifySignedToken = (token, maxAgeMs) => {
    const [headerB64, bodyB64, signatureB64] = token.split('.');
    const calculatedSignature = crypto.createHmac('sha256', HMAC_SECRET).update(`${headerB64}.${bodyB64}`).digest('base64url');
    if (calculatedSignature !== signatureB64) {
        return null;
    }
    const payload = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf-8'));
    if (payload.exp && Date.now() > payload.exp) {
        return null;
    }
    return payload;
};

// Broadcast function for WebSockets
const broadcast = (channel, data) => {
    const message = JSON.stringify({ channel, data });
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
};

// --- Routes ---

// Simple welcome route for testing
app.get('/', (req, res) => {
    res.send('Attendance system server is running.');
});

// Simple export CSV
app.get('/session/:id/export.csv', (req, res) => {
    const sid = req.params.id;
    const session = sessions.get(sid);
    if (!session) return res.status(404).send('Not found');
    let csv = 'studentId,name,timestamp\n';
    for (const [studentId, entry] of session.attendees) {
        csv += `${entry.id},"${entry.name}",${new Date(entry.ts).toISOString()}\n`;
    }
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="attendance-${sid}.csv"`);
    res.send(csv);
});

// Attendance mark
// client will send { token, sessionId, studentId }
// For demo, studentId is sent by client; in real app derive from auth
const COOLDOWN_MS = 10 * 1000; // 10 seconds
const lastMarked = new Map(); // key studentId|sessionId -> ts

app.post('/attendance.mark', (req, res) => {
    const { token, sessionId, studentId } = req.body;
    if (!token || !sessionId || !studentId) return res.status(400).json({ error: 'missing' });
    const v = verifySignedToken(token, 5000);
    if (!v) return res.status(400).json({ error: 'invalid_or_expired_token' });
    if (v.sessionId !== sessionId) return res.status(400).json({ error: 'token_session_mismatch' });
    const session = sessions.get(sessionId);
    if (!session || session.endedAt) return res.status(400).json({ error: 'session_closed_or_not_found' });

    if (!session.whitelistedStudents.has(studentId)) return res.status(403).json({ error: 'not_enrolled' });

    const key = `${studentId}|${sessionId}`;
    const now = Date.now();
    const lastTs = lastMarked.get(key) || 0;
    if (now - lastTs < COOLDOWN_MS) return res.status(429).json({ error: 'cooldown' });
    lastMarked.set(key, now);

    // write attendance
    const studentInfo = students.get(studentId) || { id: studentId, name: studentId };
    session.attendees.set(studentId, { id: studentId, name: studentInfo.name, ts: now });

    // Broadcast update (counts + attendee list size)
    broadcast(`session:${sessionId}`, {
        type: 'attendance_update',
        total: session.whitelistedStudents.size,
        present: session.attendees.size,
        absent: session.whitelistedStudents.size - session.attendees.size,
    });

    res.json({ ok: true });
});

// Simple helper to fetch session summary
app.get('/session/:id/summary', (req, res) => {
    const sid = req.params.id;
    const session = sessions.get(sid);
    if (!session) return res.status(404).json({ error: 'not found' });
    res.json({
        total: session.whitelistedStudents.size,
        present: session.attendees.size,
        absent: session.whitelistedStudents.size - session.attendees.size,
        ended: !!session.endedAt,
    });
});


// --- Start the Server ---
server.listen(HTTP_PORT, () => {
    console.log(`Server listening on port ${HTTP_PORT}`);
    console.log(`Open http://localhost:${HTTP_PORT}`);
});
