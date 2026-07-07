import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

export const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'ffm',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

export const initializeDatabase = async () => {
  try {
    const connection = await pool.getConnection();
    
    await connection.query(`
      CREATE TABLE IF NOT EXISTS ffm_flights (
        id INT AUTO_INCREMENT PRIMARY KEY,
        flight_number VARCHAR(50) NOT NULL,
        departure_date_time VARCHAR(50) NOT NULL,
        origin VARCHAR(10) NOT NULL,
        destination VARCHAR(10) NOT NULL,
        arrival_date_time VARCHAR(50),
        aircraft_reg VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS ffm_consignments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        flight_id INT NOT NULL,
        awb_number VARCHAR(50) NOT NULL,
        origin VARCHAR(10) NOT NULL,
        destination VARCHAR(10) NOT NULL,
        pieces INT,
        weight DECIMAL(10,2),
        volume DECIMAL(10,2),
        description VARCHAR(255),
        special_handling VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (flight_id) REFERENCES ffm_flights(id) ON DELETE CASCADE
      )
    `);

    console.log('Database tables initialized successfully.');
    connection.release();
  } catch (error) {
    console.error('Error initializing database tables:', error);
  }
};
