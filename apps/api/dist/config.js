import dotenv from "dotenv";
import path from "node:path";
import { z } from "zod";
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), "apps/api/.env") });
const envSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.string().default("4000"),
    DATABASE_URL: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(16),
    JWT_REFRESH_SECRET: z.string().min(16),
    APP_URL: z.string().default("http://localhost:5173")
});
export const config = envSchema.parse(process.env);
