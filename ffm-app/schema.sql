-- Create the database
CREATE DATABASE IF NOT EXISTS ffm;
USE ffm;

-- Create the flights table
CREATE TABLE IF NOT EXISTS ffm_flights (
  id INT AUTO_INCREMENT PRIMARY KEY,
  flight_number VARCHAR(50) NOT NULL,
  departure_date_time VARCHAR(50) NOT NULL,
  origin VARCHAR(10) NOT NULL,
  destination VARCHAR(10) NOT NULL,
  arrival_date_time VARCHAR(50),
  aircraft_reg VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create the consignments table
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
);
