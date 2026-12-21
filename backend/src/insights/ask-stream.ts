import { HttpException } from '@nestjs/common';
import { Request, Response } from 'express';
import { AskAiDto } from './dto/insights.dto';
import { InsightsService } from './insights.service';

/**
 * Server-Sent Events streaming for the AI analyst answer.
 *
 * The grounded answer is computed first with the exact same logic as
 * POST /ai/ask (backend-calculated evidence, Gemini explanation or the
 * labelled calculated fallback), then streamed to the browser word by
 * word so the UI can render it progressively like a chat assistant:
 *
 *   event: meta   data: { source, sourceLabel, intent, conversationId, datasetId }
 *   event: token  data: { text: "word " }        (repeated)
 *   event: done   data: { ...full ask response }
 *   event: error  data: { message, statusCode }  (on failure)
 *
 * Guard/DTO failures still return normal JSON errors before this runs;
 * failures inside askAi (e.g. dataset not found) arrive as `error` events
 * because the SSE headers are already sent.
 */

/** Split text into word chunks that keep their trailing whitespace. */
export function chunkAnswerWords(text: string): string[] {
  return text.match(/\S+\s*/g) ?? (text ? [text] : []);
}

const TOKEN_DELAY_MS = 12;

function sendEvent(response: Response, event: string, data: unknown): void {
  response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  // Express responses are not buffered by default, but flush explicitly
  // when compression middleware is present.
  const flushable = response as Response & { flush?: () => void };
  flushable.flush?.();
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function streamAskResponse(
  request: Request & { user?: { id: string } },
  response: Response,
  insights: InsightsService,
  dto: AskAiDto,
): Promise<void> {
  response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  response.setHeader('Cache-Control', 'no-cache, no-transform');
  response.setHeader('Connection', 'keep-alive');
  response.setHeader('X-Accel-Buffering', 'no');
  response.flushHeaders();

  let clientGone = false;
  const onClose = () => {
    clientGone = true;
  };
  request.on('close', onClose);
  response.on('close', onClose);

  try {
    const result = await insights.askAi(
      request.user!.id,
      dto.datasetId,
      dto.question,
      dto.conversationId,
    );
    if (clientGone) return;

    sendEvent(response, 'meta', {
      source: result.source,
      sourceLabel: result.sourceLabel,
      intent: result.intent,
      conversationId: result.conversationId,
      datasetId: result.datasetId,
    });

    for (const chunk of chunkAnswerWords(result.answer)) {
      if (clientGone || response.writableEnded) return;
      sendEvent(response, 'token', { text: chunk });
      await delay(TOKEN_DELAY_MS);
    }

    if (!clientGone && !response.writableEnded) {
      sendEvent(response, 'done', result);
    }
  } catch (error) {
    if (!clientGone && !response.writableEnded) {
      const statusCode = error instanceof HttpException ? error.getStatus() : 500;
      const message =
        error instanceof HttpException
          ? error.message
          : 'Something went wrong. Please try again.';
      sendEvent(response, 'error', { message, statusCode });
    }
  } finally {
    request.off('close', onClose);
    response.off('close', onClose);
    if (!response.writableEnded) response.end();
  }
}
