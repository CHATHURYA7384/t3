-- Drop tables if re-running script
DROP TABLE IF EXISTS registrations;
DROP TABLE IF EXISTS events;

-- 1. Events Table
CREATE TABLE events (
    id SERIAL PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL,
    event_date TIMESTAMP NOT NULL,
    venue VARCHAR(150) NOT NULL,
    capacity INT NOT NULL CHECK (capacity > 0),
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Registrations Table (Foreign Key linked to Events)
CREATE TABLE registrations (
    id SERIAL PRIMARY KEY,
    event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    student_name VARCHAR(100) NOT NULL,
    student_email VARCHAR(150) NOT NULL,
    roll_number VARCHAR(50) NOT NULL,
    status VARCHAR(20) DEFAULT 'Confirmed' CHECK (status IN ('Confirmed', 'Waitlisted', 'Cancelled')),
    registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (event_id, student_email)
);

-- Seed Data for Immediate Testing
INSERT INTO events (title, category, event_date, venue, capacity, description) VALUES
('Full-Stack PostgreSQL & REST API Bootcamp', 'Workshop', '2026-12-22 14:00:00', 'CSE Seminar Hall 2', 60, 'Hands-on session building and deploying relational backends.'),
('Campus Competitive Coding Sprint', 'Hackathon', '2026-12-28 10:00:00', 'Main Computing Lab', 100, '3-hour algorithmic problem-solving contest in Java, Python, and C++.');

INSERT INTO registrations (event_id, student_name, student_email, roll_number, status) VALUES
(1, 'Chathurya Singuru', 'chathurya@college.edu', 'CSE25001', 'Confirmed'),
(1, 'Harshini V', 'harshini@college.edu', 'CSE25002', 'Confirmed');
