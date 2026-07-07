import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { Shipment, FlightInfo, SystemStats } from "../types";
import { MOCK_SHIPMENTS, MOCK_FLIGHTS, MOCK_WATCHLISTS, CUSTOMS_STATS } from "../data";

dotenv.config();

// Create the connection pool
const dbConfig: any = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'password',
  database: process.env.DB_NAME || 'acip_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  multipleStatements: true
};

if (process.env.DB_SSL) {
  try {
    dbConfig.ssl = JSON.parse(process.env.DB_SSL);
  } catch {
    dbConfig.ssl = { rejectUnauthorized: true };
  }
}

export const pool = mysql.createPool(dbConfig);

export class DatabaseService {
  async getSystemStats(): Promise<SystemStats> {
    const [flightsRes]: any = await pool.query('SELECT COUNT(*) as cnt, SUM(revenueRisk) as revenueRisk FROM flights');
    const [shipmentsRes]: any = await pool.query('SELECT COUNT(*) as cnt FROM shipments');
    const [highRiskRes]: any = await pool.query('SELECT COUNT(*) as cnt FROM shipments WHERE riskScore > 75');
    const [watchlistsRes]: any = await pool.query('SELECT COUNT(*) as cnt FROM watchlists');
    
    return {
      inboundFlights: flightsRes[0]?.cnt || 0,
      totalMAWB: shipmentsRes[0]?.cnt || 0,
      highRiskShipments: highRiskRes[0]?.cnt || 0,
      watchlistMatches: watchlistsRes[0]?.cnt || 0,
      revenueAtRisk: flightsRes[0]?.revenueRisk || 0,
      revenueIncreaseYesterday: CUSTOMS_STATS.revenueIncreaseYesterday // Static data from data.ts
    };
  }

  async getAllFlights(): Promise<FlightInfo[]> {
    const [rows]: any = await pool.query('SELECT * FROM flights');
    return rows;
  }

  async getAllShipments(): Promise<Shipment[]> {
    const [rows]: any = await pool.query('SELECT * FROM shipments ORDER BY rank_order ASC');
    return rows.map((r: any) => ({
      ...r,
      rank: r.rank_order,
      riskFactors: typeof r.riskFactors === 'string' ? JSON.parse(r.riskFactors) : (r.riskFactors || []),
      aiRecommendations: typeof r.aiRecommendations === 'string' ? JSON.parse(r.aiRecommendations) : (r.aiRecommendations || []),
      hawbList: typeof r.hawbList === 'string' ? JSON.parse(r.hawbList) : (r.hawbList || [])
    }));
  }

  async getShipmentByMawb(mawb: string): Promise<Shipment | null> {
    const [rows]: any = await pool.query('SELECT * FROM shipments WHERE mawb = ?', [mawb]);
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      ...r,
      rank: r.rank_order,
      riskFactors: typeof r.riskFactors === 'string' ? JSON.parse(r.riskFactors) : (r.riskFactors || []),
      aiRecommendations: typeof r.aiRecommendations === 'string' ? JSON.parse(r.aiRecommendations) : (r.aiRecommendations || []),
      hawbList: typeof r.hawbList === 'string' ? JSON.parse(r.hawbList) : (r.hawbList || [])
    };
  }

  async getHighRiskShipments(threshold: number = 75): Promise<Shipment[]> {
    const [rows]: any = await pool.query('SELECT * FROM shipments WHERE riskScore > ? ORDER BY riskScore DESC', [threshold]);
    return rows.map((r: any) => ({
      ...r,
      rank: r.rank_order,
      riskFactors: typeof r.riskFactors === 'string' ? JSON.parse(r.riskFactors) : (r.riskFactors || []),
      aiRecommendations: typeof r.aiRecommendations === 'string' ? JSON.parse(r.aiRecommendations) : (r.aiRecommendations || []),
      hawbList: typeof r.hawbList === 'string' ? JSON.parse(r.hawbList) : (r.hawbList || [])
    }));
  }

  async getShipmentsByOrigin(originCode: string): Promise<Shipment[]> {
    const [rows]: any = await pool.query('SELECT * FROM shipments WHERE origin = ?', [originCode]);
    return rows.map((r: any) => ({
      ...r,
      rank: r.rank_order,
      riskFactors: typeof r.riskFactors === 'string' ? JSON.parse(r.riskFactors) : (r.riskFactors || []),
      aiRecommendations: typeof r.aiRecommendations === 'string' ? JSON.parse(r.aiRecommendations) : (r.aiRecommendations || []),
      hawbList: typeof r.hawbList === 'string' ? JSON.parse(r.hawbList) : (r.hawbList || [])
    }));
  }

  async getWatchlists() {
    const [rows]: any = await pool.query('SELECT * FROM watchlists');
    return rows;
  }

  async addWatchlist(entity: string, type: string, threatLevel: string, reason: string, addedBy: string) {
    const dateAdded = new Date().toISOString().split('T')[0];
    const [result]: any = await pool.query(
      `INSERT INTO watchlists (entity, type, threatLevel, reason, addedBy, dateAdded) VALUES (?, ?, ?, ?, ?, ?)`,
      [entity, type, threatLevel, reason, addedBy, dateAdded]
    );
    return { id: result.insertId, entity, type, threatLevel, reason, addedBy, dateAdded };
  }

  async deleteWatchlist(id: number) {
    await pool.query('DELETE FROM watchlists WHERE id = ?', [id]);
  }

  async checkWatchlistMatch(entityName: string) {
    if (!entityName) return null;
    const [rows]: any = await pool.query('SELECT * FROM watchlists WHERE LOWER(entity) = LOWER(?)', [entityName]);
    return rows.length > 0 ? rows[0] : null;
  }

  async addFlight(flight: FlightInfo) {
    await pool.query(
      `INSERT INTO flights (flight, origin, dest, totalMAWB, highRiskCount, watchlistHits, revenueRisk, recommendedExam, eta, terminal, carrierImage) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) 
       ON DUPLICATE KEY UPDATE 
       totalMAWB=VALUES(totalMAWB), highRiskCount=VALUES(highRiskCount), watchlistHits=VALUES(watchlistHits), revenueRisk=VALUES(revenueRisk)`,
      [flight.flight, flight.origin, flight.dest, flight.totalMAWB, flight.highRiskCount, flight.watchlistHits, flight.revenueRisk, flight.recommendedExam, flight.eta, flight.terminal, flight.carrierImage]
    );
  }

  async addShipments(newShipments: Shipment[]) {
    for (const s of newShipments) {
      await pool.query(
        `INSERT INTO shipments (id, rank_order, mawb, flight, origin, originCountry, commodity, riskScore, status, shipper, consignee, declaredValue, estMarketValue, hsSuggestion, riskFactors, aiRecommendations, dynamicSummary, hawbList)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE 
         rank_order=VALUES(rank_order), riskScore=VALUES(riskScore), status=VALUES(status), dynamicSummary=VALUES(dynamicSummary)`,
        [s.id, s.rank || 0, s.mawb, s.flight, s.origin, s.originCountry, s.commodity, s.riskScore, s.status, s.shipper, s.consignee, s.declaredValue, s.estMarketValue, s.hsSuggestion, JSON.stringify(s.riskFactors || []), JSON.stringify(s.aiRecommendations || []), s.dynamicSummary || '', JSON.stringify(s.hawbList || [])]
      );
    }
  }

  async updateShipmentByMawb(mawb: string, updates: Partial<Shipment>) {
    const setClause: string[] = [];
    const values: any[] = [];
    for (const [key, value] of Object.entries(updates)) {
      if (key === 'rank') {
        setClause.push('rank_order = ?');
        values.push(value);
      } else if (['riskFactors', 'aiRecommendations', 'hawbList'].includes(key)) {
        setClause.push(`${key} = ?`);
        values.push(JSON.stringify(value));
      } else {
        setClause.push(`${key} = ?`);
        values.push(value);
      }
    }
    
    if (setClause.length === 0) return;
    
    values.push(mawb);
    await pool.query(`UPDATE shipments SET ${setClause.join(', ')} WHERE mawb = ?`, values);
  }

  async clearData() {
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    await pool.query('TRUNCATE TABLE shipments');
    await pool.query('TRUNCATE TABLE flights');
    await pool.query('TRUNCATE TABLE watchlists');
    await pool.query('TRUNCATE TABLE fhl_rows');
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
  }

  async resetData() {
    await this.clearData();
    for (const f of MOCK_FLIGHTS) await this.addFlight(f);
    await this.addShipments(MOCK_SHIPMENTS);
    // Watchlists no longer auto-seeded — entries must be added via CRUD API
  }

  // ─── Users ──────────────────────────────────────────────────────────────────
  async registerUser(email: string, displayName: string) {
    const [result]: any = await pool.query(
      'INSERT INTO users (email, display_name, status) VALUES (?, ?, ?)',
      [email.toLowerCase().trim(), displayName.trim(), 'pending']
    );
    return { id: result.insertId, email: email.toLowerCase().trim(), displayName: displayName.trim(), status: 'pending' };
  }

  async getPendingUsers() {
    const [rows]: any = await pool.query(
      'SELECT id, email, display_name, created_at FROM users WHERE status = ? ORDER BY created_at ASC',
      ['pending']
    );
    return rows.map((r: any) => ({ id: r.id, email: r.email, displayName: r.display_name, createdAt: r.created_at }));
  }

  async getApprovedUsers() {
    const [rows]: any = await pool.query(
      'SELECT id, email, display_name, role FROM users WHERE status = ? ORDER BY created_at ASC',
      ['approved']
    );
    return rows.map((r: any) => ({ id: r.id, email: r.email, displayName: r.display_name, role: r.role }));
  }

  async getUserByEmail(email: string) {
    const [rows]: any = await pool.query(
      'SELECT id, email, display_name, role, status FROM users WHERE email = ?',
      [email.toLowerCase().trim()]
    );
    if (rows.length === 0) return null;
    const r = rows[0];
    return { id: r.id, email: r.email, displayName: r.display_name, role: r.role, status: r.status };
  }

  async approveUser(email: string) {
    const [result]: any = await pool.query(
      "UPDATE users SET status = 'approved' WHERE email = ?",
      [email.toLowerCase().trim()]
    );
    return result.affectedRows > 0;
  }

  async rejectUser(email: string) {
    const [result]: any = await pool.query(
      "UPDATE users SET status = 'rejected' WHERE email = ?",
      [email.toLowerCase().trim()]
    );
    return result.affectedRows > 0;
  }

  async seedSuperadmin() {
    await pool.query(
      `INSERT INTO users (email, display_name, role, status) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE role = VALUES(role), status = VALUES(status)`,
      ['afandi.amin@customs.gov.my', 'Afandi Amin', 'superadmin', 'approved']
    );
  }

  async initializeDatabase() {
    try {
      try {
        await pool.query("SHOW TABLES");
      } catch (e: any) {
        if (e.code === 'ER_BAD_DB_ERROR') {
          console.log("Database does not exist. Creating...");
          const fallbackConfig: any = {
            host: process.env.DB_HOST || 'localhost',
            port: Number(process.env.DB_PORT) || 3306,
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || 'password',
            multipleStatements: true
          };
          if (process.env.DB_SSL) {
            try { fallbackConfig.ssl = JSON.parse(process.env.DB_SSL); } catch {}
          }
          const conn = await mysql.createConnection(fallbackConfig);
          const schemaPath = path.join(process.cwd(), 'schema.sql');
          const schema = fs.readFileSync(schemaPath, 'utf8');
          await conn.query(schema);
          await conn.end();
        } else {
          throw e;
        }
      }

      // Ensure fhl_rows table exists (may have been added after initial setup)
      await pool.query(`CREATE TABLE IF NOT EXISTS fhl_rows (
        id INT AUTO_INCREMENT PRIMARY KEY,
        category VARCHAR(50) NOT NULL,
        payload TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`);

      // Ensure notifications table exists
      await pool.query(`CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        type VARCHAR(20) NOT NULL DEFAULT 'info',
        title VARCHAR(255) NOT NULL,
        message TEXT,
        link VARCHAR(500),
        \`read\` TINYINT(1) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`);

      // Check if flights table exists
      const [rows]: any = await pool.query("SHOW TABLES LIKE 'flights'");
      if (rows.length === 0) {
        console.log("Tables don't exist. Initializing schema...");
        const fallbackConfig: any = {
          host: process.env.DB_HOST || 'localhost',
          port: Number(process.env.DB_PORT) || 3306,
          user: process.env.DB_USER || 'root',
          password: process.env.DB_PASSWORD || 'password',
          database: process.env.DB_NAME || 'acip_db',
          multipleStatements: true
        };
        if (process.env.DB_SSL) {
          try { fallbackConfig.ssl = JSON.parse(process.env.DB_SSL); } catch {}
        }
        const conn = await mysql.createConnection(fallbackConfig);
        const schemaPath = path.join(process.cwd(), 'schema.sql');
        const schema = fs.readFileSync(schemaPath, 'utf8');
        await conn.query(schema);
        await conn.end();

        console.log("Schema initialized.");
      }

      // Ensure users table exists
      await pool.query(`CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        display_name VARCHAR(255),
        role VARCHAR(50) DEFAULT 'user',
        status ENUM('pending','approved','rejected') DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`);

      // Seed superadmin
      await this.seedSuperadmin();

      console.log("MySQL Database ready.");
    } catch (err) {
      console.error("Error initializing database:", err);
    }
  }
}

export const db = new DatabaseService();
