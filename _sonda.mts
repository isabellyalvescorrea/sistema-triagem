import { GoogleGenAI } from "@google/genai";
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
const schema = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] };
for (const model of ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-latest", "gemini-flash-lite-latest"]) {
  const t = Date.now();
  try {
    const r = await ai.models.generateContent({ model, contents: 'Responda {"ok": true}', config: { responseMimeType: "application/json", responseJsonSchema: schema } });
    console.log(`✔ ${model}: ${r.text?.trim()} em ${Date.now() - t} ms (modelVersion ${r.modelVersion})`);
  } catch (e) {
    const m = (e as Error).message; console.log(`✖ ${model}: ${m.match(/"code":\s*(\d+)/)?.[1] ?? "?"} ${m.match(/"message":\s*"([^"]{0,140})/)?.[1] ?? m.slice(0, 140)}`);
  }
  await new Promise((r) => setTimeout(r, 1500));
}
