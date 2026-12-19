import OpenAI from "openai";
import type { z } from "zod";

/**
 * A very small LLM interface. The pipeline only depends on this, not on a vendor SDK.
 * - Production: swap OpenAI for Azure OpenAI, Bedrock, Anthropic, etc. by adding one class.
 * - Tests: use a fake client that returns fixed JSON (see tests/).
 */
export interface LlmClient {
  readonly model: string;
  completeJson(system: string, user: string): Promise<string>;
}

/** The model new LLM calls will use: OPENAI_MODEL, or gpt-4.1 by default. */
export function configuredModel(): string {
  return process.env.OPENAI_MODEL || "gpt-4.1";
}

export class OpenAiClient implements LlmClient {
  private client: OpenAI;
  readonly model: string;
  // Newer reasoning models (e.g. gpt-5.x, gpt-6.x) reject temperature 0 and only allow the default.
  private sendTemperature = true;

  constructor() {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is not set. Copy .env.example to .env.local and add your key.");
    }
    // OPENAI_BASE_URL lets you point at any OpenAI-compatible API (Azure, local Ollama, etc.).
    this.client = new OpenAI({ apiKey, baseURL: process.env.OPENAI_BASE_URL || undefined });
    this.model = configuredModel();
  }

  async completeJson(system: string, user: string): Promise<string> {
    const withTemperature = this.sendTemperature;
    try {
      return await this.request(system, user, withTemperature);
    } catch (err) {
      if (!withTemperature || !(err instanceof OpenAI.BadRequestError) || !/temperature/i.test(err.message)) throw err;
      this.sendTemperature = false;
      return this.request(system, user, false);
    }
  }

  private async request(system: string, user: string, withTemperature: boolean): Promise<string> {
    const res = await this.client.chat.completions.create({
      model: this.model,
      ...(withTemperature && { temperature: 0 }), // compliance checks should be repeatable, not creative
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    });
    return res.choices[0]?.message?.content ?? "";
  }
}

/**
 * Call the LLM and validate the JSON against a zod schema.
 * If the output is invalid, retry once and tell the model exactly what was wrong.
 */
export async function callStructured<T>(
  llm: LlmClient,
  system: string,
  user: string,
  schema: z.ZodType<T>,
): Promise<T> {
  let lastError = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const prompt =
      attempt === 1
        ? user
        : `${user}\n\nYour previous answer was not valid. Problem: ${lastError}\nReturn ONLY valid JSON matching the format.`;
    const raw = await llm.completeJson(system, prompt);
    try {
      return schema.parse(JSON.parse(raw));
    } catch (err) {
      lastError = err instanceof Error ? err.message.slice(0, 500) : String(err);
    }
  }
  throw new Error(`LLM returned invalid JSON twice: ${lastError}`);
}
