import OpenAI from "openai";
import { analysisPrompt } from "./prompts.js";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function analyzePage({ page, checks, complianceNotes }) {
  const prompt = analysisPrompt({ page, checks, complianceNotes });
  const rsp = await client.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2,
    response_format: { type: "json_object" },
  });
  const text = rsp.choices[0].message.content || "{}";
  return JSON.parse(text);
}
