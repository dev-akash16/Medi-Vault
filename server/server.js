import dotenv from 'dotenv';
dotenv.config();

// Load auto-sync plugin BEFORE Mongoose models so all 17 schemas auto-persist locally + to GCS
import './services/persistentVaultService.js';
import { hydrateVaultFromPersistence, syncVaultNow } from './services/persistentVaultService.js';

import http from 'http';
import app from './app.js';
import { connectDB } from './config/db.js';
import User from './models/User.js';
import { seedDatabase } from './seeders/seed.js';
import { initCloudSQL, hydrateFromCloudSQL, syncAllToCloudSQL } from './services/cloudSqlService.js';

const PORT = process.env.PORT || 5001;

const startServer = async () => {
  try {
    // 1. Connect to MongoDB & initialize Google Cloud SQL (if configured)
    await connectDB();
    const cloudSqlReady = await initCloudSQL();

    // 2. Restore saved users (with logins/passwords), patients, doctors & records from persistent vault / GCS / Cloud SQL
    let userCount = await User.countDocuments();
    if (userCount === 0) {
      await hydrateVaultFromPersistence();
      userCount = await User.countDocuments();
    }
    if (userCount === 0 && cloudSqlReady) {
      await hydrateFromCloudSQL();
      userCount = await User.countDocuments();
    }

    if (userCount === 0) {
      console.log('[Server] Database is empty. Running initial demo seeder...');
      await seedDatabase();
    } else {
      console.log(`[Server] Database contains ${userCount} active users. Ready.`);
    }

    // Mirror current state immediately to Google Cloud Storage (+ Cloud SQL if configured)
    await syncVaultNow();
    if (cloudSqlReady) {
      syncAllToCloudSQL().catch(() => {});
    }

    // 3. Start HTTP Server
    const server = http.createServer(app);

    server.listen(PORT, () => {
      console.log(`====================================================`);
      console.log(` MediVault API Server running on port ${PORT}`);
      console.log(` Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(` Client URL:  ${process.env.CLIENT_URL || 'http://localhost:5173'}`);
      console.log(` Health:      http://localhost:${PORT}/api/health`);
      console.log(`====================================================`);
    });

    const shutdown = async () => {
      console.log('[Server] Gracefully shutting down & saving vault...');
      await syncVaultNow().catch(() => {});
      server.close(() => {
        console.log('[Server] HTTP server closed.');
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('[Server Error] Failed to start server:', err);
    process.exit(1);
  }
};

startServer();
