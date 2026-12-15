const express = require('express');
const cors = require('cors');
const pool = require('./db');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Health Check
app.get('/', (req, res) => {
  res.status(200).json({ message: 'Tech Event & RSVP API is running' });
});

// ==================== EVENTS CRUD ====================

// GET: Fetch all events (with optional category/search filter & RSVP count)
app.get('/api/events', async (req, res) => {
  try {
    const { category, search } = req.query;
    let query = `
      SELECT e.*, 
             COUNT(r.id) FILTER (WHERE r.status = 'Confirmed')::INT AS registered_count
      FROM events e
      LEFT JOIN registrations r ON e.id = r.event_id
    `;
    const conditions = [];
    const values = [];

    if (category && category !== 'All') {
      values.push(category);
      conditions.push(`e.category = $${values.length}`);
    }
    if (search) {
      values.push(`%${search}%`);
      conditions.push(`(e.title ILIKE $${values.length} OR e.venue ILIKE $${values.length})`);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }
    query += ' GROUP BY e.id ORDER BY e.event_date ASC';

    const result = await pool.query(query, values);
    res.status(200).json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error while fetching events' });
  }
});

// GET: Fetch single event + its registrations
app.get('/api/events/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const eventRes = await pool.query('SELECT * FROM events WHERE id = $1', [id]);
    if (eventRes.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }
    const regRes = await pool.query(
      'SELECT * FROM registrations WHERE event_id = $1 ORDER BY registered_at DESC',
      [id]
    );
    res.status(200).json({ ...eventRes.rows[0], registrations: regRes.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve event details' });
  }
});

// POST: Create a new event
app.post('/api/events', async (req, res) => {
  try {
    const { title, category, event_date, venue, capacity, description } = req.body;
    if (!title || !category || !event_date || !venue || !capacity || capacity <= 0) {
      return res.status(400).json({ error: 'All required fields and positive capacity must be provided' });
    }

    const result = await pool.query(
      `INSERT INTO events (title, category, event_date, venue, capacity, description)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [title.trim(), category, event_date, venue.trim(), Number(capacity), description || '']
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create event' });
  }
});

// PUT: Update an existing event
app.put('/api/events/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, category, event_date, venue, capacity, description } = req.body;
    if (!title || !category || !event_date || !venue || !capacity || capacity <= 0) {
      return res.status(400).json({ error: 'Invalid input data' });
    }

    const result = await pool.query(
      `UPDATE events
       SET title = $1, category = $2, event_date = $3, venue = $4, capacity = $5, description = $6
       WHERE id = $7 RETURNING *`,
      [title.trim(), category, event_date, venue.trim(), Number(capacity), description || '', id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update event' });
  }
});

// DELETE: Remove an event
app.delete('/api/events/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM events WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }
    res.status(200).json({ message: 'Event deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete event' });
  }
});

// ==================== REGISTRATIONS (RSVP) CRUD ====================

// POST: Register a student for an event
app.post('/api/events/:id/rsvp', async (req, res) => {
  try {
    const { id } = req.params;
    const { student_name, student_email, roll_number } = req.body;

    if (!student_name || !student_email || !roll_number) {
      return res.status(400).json({ error: 'Name, email, and roll number are required' });
    }

    const eventCheck = await pool.query(
      `SELECT capacity, (SELECT COUNT(*) FROM registrations WHERE event_id = $1 AND status = 'Confirmed')::INT AS count
       FROM events WHERE id = $1`,
      [id]
    );
    if (eventCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const { capacity, count } = eventCheck.rows[0];
    const status = count >= capacity ? 'Waitlisted' : 'Confirmed';

    const result = await pool.query(
      `INSERT INTO registrations (event_id, student_name, student_email, roll_number, status)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, student_name.trim(), student_email.trim().toLowerCase(), roll_number.trim().toUpperCase(), status]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'This email is already registered for the event' });
    }
    res.status(500).json({ error: 'Failed to register participant' });
  }
});

// PUT: Update registration status
app.put('/api/registrations/:regId', async (req, res) => {
  try {
    const { regId } = req.params;
    const { status } = req.body;
    if (!['Confirmed', 'Waitlisted', 'Cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status value' });
    }

    const result = await pool.query(
      'UPDATE registrations SET status = $1 WHERE id = $2 RETURNING *',
      [status, regId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Registration not found' });
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update registration status' });
  }
});

// DELETE: Cancel/remove a registration
app.delete('/api/registrations/:regId', async (req, res) => {
  try {
    const { regId } = req.params;
    const result = await pool.query('DELETE FROM registrations WHERE id = $1 RETURNING *', [regId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Registration not found' });
    }
    res.status(200).json({ message: 'Registration cancelled' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to cancel registration' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
