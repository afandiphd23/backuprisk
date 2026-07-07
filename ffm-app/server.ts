import express from 'express';
import cors from 'cors';
import { initializeDatabase, pool } from './db.js';
import { parseFFM } from './parser.js';

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.text()); // To accept raw FFM text

// Initialize DB on startup
initializeDatabase();

// Route to handle FFM upload
app.post('/api/ffm', async (req, res) => {
  try {
    const rawData = req.body;
    if (typeof rawData !== 'string' || !rawData.trim()) {
      res.status(400).json({ error: 'Invalid FFM data. Must be plain text.' });
      return;
    }

    const parsed = parseFFM(rawData);
    if (!parsed.flight) {
      res.status(400).json({ error: 'Failed to parse flight data from FFM message.' });
      return;
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Insert Flight
      const [flightResult] = await connection.query(
        `INSERT INTO ffm_flights (flight_number, departure_date_time, origin, destination, arrival_date_time, aircraft_reg) 
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          parsed.flight.flight_number,
          parsed.flight.departure_date_time,
          parsed.flight.origin,
          parsed.flight.destination,
          parsed.flight.arrival_date_time,
          parsed.flight.aircraft_reg
        ]
      );
      
      const flightId = (flightResult as any).insertId;

      // Insert Consignments
      for (const c of parsed.consignments) {
        await connection.query(
          `INSERT INTO ffm_consignments (flight_id, awb_number, origin, destination, pieces, weight, volume, description, special_handling) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            flightId,
            c.awb_number,
            c.origin,
            c.destination,
            c.pieces,
            c.weight,
            c.volume,
            c.description,
            c.special_handling
          ]
        );
      }

      await connection.commit();
      res.status(201).json({ message: 'FFM data parsed and saved successfully', flightId, parsed });
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  } catch (error: any) {
    console.error('Error processing FFM:', error);
    res.status(500).json({ error: 'Internal Server Error', details: error.message });
  }
});

// Route to get all flights with aggregated stats
app.get('/api/flights', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT f.*, 
             COUNT(c.id) as awb_count, 
             SUM(c.pieces) as total_pieces, 
             SUM(c.weight) as total_weight, 
             SUM(c.volume) as total_volume
      FROM ffm_flights f
      LEFT JOIN ffm_consignments c ON f.id = c.flight_id
      GROUP BY f.id
      ORDER BY f.created_at DESC
    `);
    res.json(rows);
  } catch (error) {
    console.error('Error fetching flights:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Route to get consignments for a flight
app.get('/api/consignments', async (req, res) => {
  try {
    const flightId = req.query.flightId;
    let query = 'SELECT * FROM ffm_consignments ORDER BY created_at DESC';
    let params: any[] = [];
    
    if (flightId) {
      query = 'SELECT * FROM ffm_consignments WHERE flight_id = ? ORDER BY created_at DESC';
      params.push(flightId);
    }
    
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (error) {
    console.error('Error fetching consignments:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.listen(port, () => {
  console.log(`Backend server running on port ${port}`);
});
