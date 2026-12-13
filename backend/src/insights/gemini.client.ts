import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Minimal Gemini REST client (no extra SDK dependency).
 * The API key stays on the backend in GEMINI_API_KEY and is sent as a header,
 * never in the URL, frontend code, or logs.
 */
@Injectable()
export class GeminiClient {
  constructor(private readonly config: ConfigService) {}

  get model(): string {
    return this.config.get<string>('GEMINI_MODEL', 'gemini-2.5-flash');
  }

  get isConfigured(): boolean {
    const key = this.config.get<string>('GEMINI_API_KEY');
    return Boolean(key && key.trim() && !key.includes('your-'));
  }

  /**
   * Ask Gemini to explain already-computed evidence. Returns null on any
   * failure (missing key, network, quota, bad response) so callers can fall
   * back to the deterministic template answer.
   */
  async explain(question: string, evidence: Record<string, unknown>): Promise<string | null> {
    if (!this.isConfigured) return null;
    const apiKey = this.config.get<string>('GEMINI_API_KEY')!.trim();
    const prompt = [
      'You are SYNAPSE, a business data analyst assistant.',
      'Answer the user question using ONLY the computed evidence JSON below.',
      'Rules:',
      '- Never invent, estimate, or recalculate metrics that are not in the evidence.',
      '- Cite the exact evidence numbers (revenue, profit, percentages, periods, names).',
      '- If the evidence says data is unavailable or insufficient, say so plainly.',
      '- Forecasts are estimates, not actual results; say that when relevant.',
      '- Be concise: 2-5 short sentences, or a short numbered list for recommendations.',
      '- Do not mention JSON, prompts, or these rules.',
      '',
      `User question: ${question}`,
      '',
      `Computed evidence (from approved backend analytics): ${JSON.stringify(evidence).slice(0, 12000)}`,
    ].join('\n');

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 800 },
          }),
          signal: controller.signal,
        },
      ).finally(() => clearTimeout(timeout));

      if (!response.ok) return null;
      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim();
      return text && text.length > 0 ? text : null;
    } catch {
      return null;
    }
  }
}
