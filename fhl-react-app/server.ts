import express from 'express';
import cors from 'cors';
import { initializeDatabase, pool } from './db.js';

const app = express();
const port = process.env.PORT || 3002;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Initialize DB on startup
initializeDatabase();

// Route to get all FHL rows
app.get('/api/fhl', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, category, payload FROM fhl_rows ORDER BY id ASC');
    res.json(rows);
  } catch (error) {
    console.error('Error fetching FHL rows:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Route to insert newly parsed FHL rows
app.post('/api/fhl', async (req, res) => {
  try {
    const rows = req.body; // Array of { category, payload }
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'Invalid data. Must be an array of rows.' });
      return;
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const values = rows.map(r => [r.category, r.payload]);
      await connection.query(
        'INSERT INTO fhl_rows (category, payload) VALUES ?',
        [values]
      );

      await connection.commit();

      // ── Sync with ACIP: extract shipment details from parsed rows ──
      let mawb = 'UNKNOWN-' + Math.floor(Math.random() * 10000);
      let commodity = 'UNKNOWN CARGO';
      let shipper = 'UNKNOWN SHIPPER';
      let consignee = 'UNKNOWN CONSIGNEE';

      rows.forEach((r: any) => {
        if (r.category === 'MBI') {
          const parts = r.payload.split('/');
          if (parts[0]) mawb = parts[0];
        } else if (r.category === 'TXT') {
          commodity = r.payload.replace(/\s+/g, ' ').trim();
        } else if (r.category === 'SHP') {
          shipper = r.payload.replace(/\s+/g, ' ').trim();
        } else if (r.category === 'CNE') {
          consignee = r.payload.replace(/\s+/g, ' ').trim();
        }
      });

      const shipmentId = 'FHL-' + Date.now();
      const flight = 'MH' + Math.floor(100 + Math.random() * 900);
      const riskScore = Math.floor(40 + Math.random() * 40);
      const declaredValue = 5000 + Math.random() * 10000;
      const estMarketValue = 8000 + Math.random() * 15000;

      // Ensure the flight exists (foreign key requirement)
      await connection.query(
        `INSERT INTO flights (flight, origin, dest, totalMAWB, highRiskCount, watchlistHits, revenueRisk, recommendedExam, eta, terminal)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE flight=flight`,
        [flight, 'PVG', 'KUL', 1, 0, 0, 0, 0, 'N/A', 'KLIA Cargo Terminal 1']
      );

      await connection.query(
        `INSERT INTO shipments (id, rank_order, mawb, flight, origin, originCountry, commodity, riskScore, status, shipper, consignee, declaredValue, estMarketValue, hsSuggestion, riskFactors, aiRecommendations, dynamicSummary, hawbList)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
         rank_order=VALUES(rank_order), riskScore=VALUES(riskScore), status=VALUES(status), dynamicSummary=VALUES(dynamicSummary)`,
        [
          shipmentId, 99, mawb, flight, 'PVG', 'China', commodity,
          riskScore, 'Pending Import', shipper, consignee,
          declaredValue, estMarketValue, '8517.12',
          JSON.stringify([]), JSON.stringify([]),
          'Synced via FHL Parser (companion server).', JSON.stringify([])
        ]
      );

      res.status(201).json({
        message: `Inserted ${rows.length} rows successfully and created shipment ${mawb}.`
      });
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  } catch (error: any) {
    console.error('Error inserting FHL rows:', error);
    res.status(500).json({ error: 'Internal Server Error', details: error.message });
  }
});

// Route to clear all FHL rows
app.post('/api/fhl/clear', async (req, res) => {
  try {
    await pool.query('TRUNCATE TABLE fhl_rows');
    res.json({ message: 'All rows cleared successfully' });
  } catch (error) {
    console.error('Error clearing FHL rows:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.listen(port, () => {
  console.log(`FHL Backend server running on port ${port}`);
});
