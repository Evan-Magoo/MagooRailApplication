const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const db = mysql.createConnection({
    host: 'localhost',
    port: 3306,
    user: 'sketti',
    password: 'SQL-Password21',
    database: 'magoo_rail_tracks'
});

db.connect((err) => {
    if (err) {
        console.error('Error connecting to local MySQL:', err.message);
        return;
    }
    console.log('Connected successfully to local MySQL database.');
});

app.post('/api/query', (req, res) => {
  const incomingSql = req.body.sql;

  if (!incomingSql) {
    return res.status(400).json({ error: 'No SQL query text provided.' });
  }

  // Execute the raw user-typed query inside the database engine
  db.query(incomingSql, (err, results) => {
    if (err) {
        // Return raw SQL engine syntax errors so they show up directly on your UI dashboard
        return res.status(400).json({ error: err.message });
    }
    res.json(results);
  });
});

// Update train position, speed, and current track segment
app.post('/api/trains/update', (req, res) => {
    const { train_id, speed, current_segment, status } = req.body;
    
    const sql = 'UPDATE trains SET speed = ?, current_segment = ?, status = ? WHERE train_id = ?';
    db.query(sql, [speed, current_segment, status, train_id], (err, result) => {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ success: true, affectedRows: result.affectedRows });
    });
});

// Update track segment occupancy and switch lock state
app.post('/api/tracks/update', (req, res) => {
    const { segment_id, is_occupied, switch_locked } = req.body;
    
    const sql = 'UPDATE track_segments SET is_occupied = ?, switch_locked = ? WHERE segment_id = ?';
    db.query(sql, [is_occupied, switch_locked, segment_id], (err, result) => {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ success: true, affectedRows: result.affectedRows });
    });
});

app.listen(3000, () => console.log('SQL Pipeline running at http://localhost:3000'));