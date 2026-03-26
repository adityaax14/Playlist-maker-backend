
import dotenv from "dotenv";
dotenv.config();
import mongoose from "mongoose";
import { app } from "../src/app.js";

// ✅ Cache connection across serverless invocations
let isConnected = false;

const connectDB = async () => {
  if (isConnected) return;
  
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
  });
  
  isConnected = true;
  console.log("MongoDB connected");
};

// ✅ Wrap app to connect before handling requests
const handler = async (req, res) => {
  await connectDB();
  return app(req, res);
};

export default handler; // ← Vercel uses this, NOT app.listen()