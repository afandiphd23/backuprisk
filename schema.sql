-- Create the database if it doesn't exist
CREATE DATABASE IF NOT EXISTS risiko;
USE risiko;

-- Flights Table
CREATE TABLE IF NOT EXISTS flights (
  id INT AUTO_INCREMENT PRIMARY KEY,
  flight VARCHAR(50) NOT NULL UNIQUE,
  origin VARCHAR(10) NOT NULL,
  dest VARCHAR(10) NOT NULL,
  totalMAWB INT DEFAULT 0,
  highRiskCount INT DEFAULT 0,
  watchlistHits INT DEFAULT 0,
  revenueRisk DECIMAL(15, 2) DEFAULT 0,
  recommendedExam INT DEFAULT 0,
  eta VARCHAR(50),
  terminal VARCHAR(100),
  carrierImage VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Shipments Table
CREATE TABLE IF NOT EXISTS shipments (
  id VARCHAR(50) PRIMARY KEY,
  rank_order INT,
  mawb VARCHAR(50) NOT NULL,
  flight VARCHAR(50) NOT NULL,
  origin VARCHAR(10),
  originCountry VARCHAR(50),
  commodity VARCHAR(255),
  riskScore INT DEFAULT 0,
  status VARCHAR(50),
  shipper VARCHAR(255),
  consignee VARCHAR(255),
  declaredValue DECIMAL(15, 2) DEFAULT 0,
  estMarketValue DECIMAL(15, 2) DEFAULT 0,
  hsSuggestion VARCHAR(50),
  riskFactors JSON,
  aiRecommendations JSON,
  dynamicSummary TEXT,
  hawbList JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Watchlists Table
CREATE TABLE IF NOT EXISTS watchlists (
  id INT AUTO_INCREMENT PRIMARY KEY,
  entity VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL,
  threatLevel VARCHAR(50) NOT NULL,
  reason VARCHAR(255),
  addedBy VARCHAR(100),
  dateAdded VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- FHL Rows Table
CREATE TABLE IF NOT EXISTS fhl_rows (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category VARCHAR(50) NOT NULL,
  payload TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Users Table
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  display_name VARCHAR(255),
  role VARCHAR(50) DEFAULT 'user',
  status ENUM('pending','approved','rejected') DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  type VARCHAR(20) NOT NULL DEFAULT 'info',
  title VARCHAR(255) NOT NULL,
  message TEXT,
  link VARCHAR(500),
  `read` TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
