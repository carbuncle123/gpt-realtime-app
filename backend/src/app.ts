import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRealtimeRouter } from "./routes/realtime.js";

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirPath = path.dirname(currentFilePath);
const backendDirPath = path.resolve(currentDirPath, "..");
const repoRootDirPath = path.resolve(backendDirPath, "..");

dotenv.config({ path: path.join(repoRootDirPath, ".env") });
dotenv.config();

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: process.env.FRONTEND_ORIGIN || "http://localhost:5173",
    }),
  );
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/api/realtime", createRealtimeRouter());

  return app;
}
