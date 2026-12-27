import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  throw new Error("GEMINI_API_KEY is missing from backend/.env");
}

export const gemini = new GoogleGenAI({
  apiKey
});

export const GEMINI_MODEL = "gemini-3.5-flash-lite";