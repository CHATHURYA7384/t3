const API_BASE = 'http://localhost:5000/api'; // Swap with Render URL in production

const eventsGrid = document.getElementById('eventsGrid');
const loader = document.getElementById('loader');
const alertBox = document.getElementById('alertBox');
const searchInput = document.getElementById('searchInput');
const categoryFilter = document.getElementById('categoryFilter');

function showAlert(message, type = 'success') {
  alertBox.textContent = message;
  alertBox.className = `alert ${type}`;
  setTimeout(() => alertBox.classList.add('hidden'), 4000);
}

function closeModals() {
  document.getElementById('eventModal').classList.add('hidden');
  document.getElementById('rsvpModal').classList.add('hidden');
}

// 1. GET: Load & render events dynamically without page reload
async function loadEvents() {
  loader.classList.remove('hidden');
  eventsGrid.innerHTML = '';
  try {
    const params = new URLSearchParams({
      search: searchInput.value.trim(),
      category: categoryFilter.value
    });
    const res = await fetch(`${API_BASE}/events?${params}`);
    const events = await res.json();
    if (!res.ok) throw new Error(events.error || 'Failed to load events');

    if (events.length === 0) {
      eventsGrid.innerHTML = '<p>No events found matching your criteria.</p>';
      return;
    }

    eventsGrid.innerHTML = events.map(ev => `
      <article class="card">
        <div>
          <span class="badge">${ev.category}</span>
          <h3>${ev.title}</h3>
          <div class="meta">
            <div>📅 ${new Date(ev.event_date).toLocaleString()}</div>
            <div>📍 ${ev.venue}</div>
            <div>🎟️ ${ev.registered_count || 0} / ${ev.capacity} Confirmed</div>
          </div>
          <p class="desc">${ev.description || 'No description provided.'}</p>
        </div>
        <div class="card-actions">
          <button class="btn primary" onclick="openRsvpModal(${ev.id})">RSVP / Attendees</button>
          <button class="btn secondary" onclick='openEditModal(${JSON.stringify(ev)})'>Edit</button>
          <button class="btn danger" onclick="deleteEvent(${ev.id})">Delete</button>
        </div>
      </article>
    `).join('');
  } catch (err) {
    showAlert(err.message, 'error');
  } finally {
    loader.classList.add('hidden');
  }
}

// 2. POST & PUT: Create or Update an Event
document.getElementById('openCreateModalBtn').addEventListener('click', () => {
  document.getElementById('eventForm').reset();
  document.getElementById('eventId').value = '';
  document.getElementById('eventModalTitle').textContent = 'Create New Event';
  document.getElementById('eventModal').classList.remove('hidden');
});

function openEditModal(ev) {
  document.getElementById('eventId').value = ev.id;
  document.getElementById('title').value = ev.title;
  document.getElementById('category').value = ev.category;
  document.getElementById('eventDate').value = new Date(ev.event_date).toISOString().slice(0, 16);
  document.getElementById('venue').value = ev.venue;
  document.getElementById('capacity').value = ev.capacity;
  document.getElementById('description').value = ev.description || '';
  document.getElementById('eventModalTitle').textContent = 'Edit Event';
  document.getElementById('eventModal').classList.remove('hidden');
}

document.getElementById('eventForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('eventId').value;
  const payload = {
    title: document.getElementById('title').value,
    category: document.getElementById('category').value,
    event_date: document.getElementById('eventDate').value,
    venue: document.getElementById('venue').value,
    capacity: Number(document.getElementById('capacity').value),
    description: document.getElementById('description').value
  };

  try {
    const url = id ? `${API_BASE}/events/${id}` : `${API_BASE}/events`;
    const method = id ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Operation failed');

    closeModals();
    showAlert(id ? 'Event updated successfully!' : 'Event created successfully!');
    loadEvents();
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

// 3. DELETE: Delete an Event
async function deleteEvent(id) {
  if (!confirm('Delete this event and all associated RSVPs?')) return;
  try {
    const res = await fetch(`${API_BASE}/events/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Delete failed');
    showAlert('Event deleted');
    loadEvents();
  } catch (err) {
    showAlert(err.message, 'error');
  }
}

// 4. RSVP CRUD (GET attendees, POST new RSVP, PUT status, DELETE registration)
async function openRsvpModal(eventId) {
  document.getElementById('rsvpEventId').value = eventId;
  document.getElementById('rsvpModal').classList.remove('hidden');
  await refreshAttendees(eventId);
}

async function refreshAttendees(eventId) {
  const listDiv = document.getElementById('attendeesList');
  listDiv.innerHTML = 'Loading attendees...';
  try {
    const res = await fetch(`${API_BASE}/events/${eventId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    document.getElementById('rsvpEventTitle').textContent = `RSVP: ${data.title}`;
    if (data.registrations.length === 0) {
      listDiv.innerHTML = '<p>No registrations yet. Be the first!</p>';
      return;
    }

    listDiv.innerHTML = data.registrations.map(reg => `
      <div class="attendee-row">
        <div>
          <strong>${reg.student_name}</strong> (${reg.roll_number})<br/>
          <small>${reg.student_email}</small>
        </div>
        <div>
          <select onchange="updateRegStatus(${reg.id}, ${eventId}, this.value)">
            <option value="Confirmed" ${reg.status === 'Confirmed' ? 'selected' : ''}>Confirmed</option>
            <option value="Waitlisted" ${reg.status === 'Waitlisted' ? 'selected' : ''}>Waitlisted</option>
            <option value="Cancelled" ${reg.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
          </select>
          <button class="btn danger" onclick="cancelRegistration(${reg.id}, ${eventId})">Remove</button>
        </div>
      </div>
    `).join('');
  } catch (err) {
    listDiv.innerHTML = `<p class="error">${err.message}</p>`;
  }
}

document.getElementById('rsvpForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const eventId = document.getElementById('rsvpEventId').value;
  const payload = {
    student_name: document.getElementById('studentName').value,
    student_email: document.getElementById('studentEmail').value,
    roll_number: document.getElementById('rollNumber').value
  };

  try {
    const res = await fetch(`${API_BASE}/events/${eventId}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    document.getElementById('rsvpForm').reset();
    showAlert(`Registration ${data.status}!`);
    await refreshAttendees(eventId);
    loadEvents();
  } catch (err) {
    showAlert(err.message, 'error');
  }
});

async function updateRegStatus(regId, eventId, status) {
  try {
    const res = await fetch(`${API_BASE}/registrations/${regId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (!res.ok) throw new Error('Status update failed');
    showAlert('Registration status updated');
    loadEvents();
  } catch (err) {
    showAlert(err.message, 'error');
  }
}

async function cancelRegistration(regId, eventId) {
  if (!confirm('Remove this registration?')) return;
  try {
    const res = await fetch(`${API_BASE}/registrations/${regId}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to remove registration');
    showAlert('Registration removed');
    await refreshAttendees(eventId);
    loadEvents();
  } catch (err) {
    showAlert(err.message, 'error');
  }
}

searchInput.addEventListener('input', loadEvents);
categoryFilter.addEventListener('change', loadEvents);
loadEvents();
