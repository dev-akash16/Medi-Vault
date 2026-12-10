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
    // 1. Connect to MongoDB
    await connectDB();

    // 2. Restore saved users (with logins/passwords), patients, doctors & records from persistent vault / GCS
    let userCount = await User.countDocuments();
    if (userCount === 0) {
      await hydrateVaultFromPersistence().catch((err) =>
        console.warn('[Server] Vault hydration skipped:', err.message)
      );
      userCount = await User.countDocuments();
    }

    if (userCount === 0) {
      console.log('[Server] Database is empty. Running initial demo seeder...');
      await seedDatabase();
    } else {
      console.log(`[Server] Database contains ${userCount} active users. Ready.`);
    }

    // 3. Start HTTP Server immediately on 0.0.0.0 so Cloud Run TCP health checks succeed fast
    const server = http.createServer(app);

    server.listen(PORT, '0.0.0.0', () => {
      console.log(`====================================================`);
      console.log(` MediVault API Server running on port ${PORT}`);
      console.log(` Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(` Client URL:  ${process.env.CLIENT_URL || 'http://localhost:5173'}`);
      console.log(` Health:      http://localhost:${PORT}/api/health`);
      console.log(`====================================================`);
    });

    // 4. Non-blocking background sync to Cloud Storage & Cloud SQL
    Promise.resolve()
      .then(async () => {
        await syncVaultNow().catch(() => {});
        const cloudSqlReady = await initCloudSQL().catch(() => false);
        if (cloudSqlReady) {
          await syncAllToCloudSQL().catch(() => {});
        }
      })
      .catch(() => {});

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
