import mongoose from 'mongoose';
import { env } from './env';

let connectPromise: Promise<typeof mongoose> | null = null;

export async function connectDB(): Promise<void> {
  if (mongoose.connection.readyState === 1) return;
  mongoose.set('strictQuery', true);
  if (!connectPromise) {
    connectPromise = mongoose.connect(env.MONGO_URI);
  }
  await connectPromise;
  console.log(`✅ MongoDB connected: ${mongoose.connection.host}`);
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
  console.log('🔌 MongoDB disconnected');
}
