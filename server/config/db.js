import mongoose from 'mongoose';

let mongoMemoryServerInstance = null;

export const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/medivault';
  const isCloudRunWithLocalDefault = Boolean(process.env.K_SERVICE) && uri.includes('127.0.0.1');

  if (!isCloudRunWithLocalDefault) {
    try {
      // Attempt connecting to configured MongoDB instance
      mongoose.set('strictQuery', false);
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 2000,
      });
      console.log(`[MongoDB] Connected to external MongoDB instance at ${uri}`);
      return;
    } catch (err) {
      console.warn(`[MongoDB] Could not connect to external MongoDB at ${uri}: ${err.message}`);
    }
  }

  if (process.env.USE_MEMORY_DB_FALLBACK !== 'false') {
    try {
      console.log('[MongoDB] Initializing in-memory MongoDB fallback server...');
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      mongoMemoryServerInstance = await MongoMemoryServer.create();
      const memoryUri = mongoMemoryServerInstance.getUri();
      await mongoose.connect(memoryUri);
      console.log(`[MongoDB] Successfully connected to In-Memory MongoDB at ${memoryUri}`);
      return;
    } catch (memErr) {
      console.error('[MongoDB] Failed to initialize in-memory MongoDB:', memErr.message);
      throw memErr;
    }
  } else {
    throw new Error('External MongoDB unavailable and memory fallback disabled.');
  }
};

export const closeDB = async () => {
  await mongoose.disconnect();
  if (mongoMemoryServerInstance) {
    await mongoMemoryServerInstance.stop();
  }
};
