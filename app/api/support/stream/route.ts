import { handler } from '@/lib/api';
import { getSessionAccount } from '@/lib/auth';
import { HttpError } from '@/lib/api';
import { streamDelta } from '@/lib/support';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 25;

/**
 * Server-Sent Events live stream. Every second it runs a small indexed delta
 * read and pushes only rows that changed since the cursor. The stream closes
 * before the serverless timeout so EventSource reconnects with the latest
 * cursor and no message is dropped.
 */
export async function GET(req: Request) {
  return handler(async () => {
    const account = await getSessionAccount();
    if (!account) throw new HttpError(401, 'Please sign in to continue.', 'unauthenticated');

    const url = new URL(req.url);
    const ticketId = url.searchParams.get('ticketId');
    const rawSince = url.searchParams.get('since');
    const parsed = rawSince ? Date.parse(rawSince) : NaN;
    const since = Number.isFinite(parsed) ? new Date(parsed).toISOString() : new Date(Date.now() - 1000).toISOString();

    const encoder = new TextEncoder();
    let closed = false;
    req.signal.addEventListener('abort', () => {
      closed = true;
    });

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: string, data: unknown) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
          } catch {
            closed = true;
          }
        };
        send('retry', { ms: 1500 });

        let cursor = since;
        let lastPresenceKey = '';
        let tick = 0;
        const startedAt = Date.now();

        // Close before the 25s serverless limit so the reconnect event is delivered.
        while (!closed && Date.now() - startedAt < 20_000) {
          try {
            const delta = await streamDelta(account, cursor, ticketId);
            cursor = new Date().toISOString();
            for (const ticket of delta.tickets) send('ticket_updated', { ticket });
            for (const message of delta.newMessages) {
              send('new_message', { ticketId: message.ticketId, message });
            }
            for (const receipt of delta.readReceipts) {
              send('read_receipt', receipt);
            }
            if (delta.presenceKey !== lastPresenceKey) {
              lastPresenceKey = delta.presenceKey;
              send('presence_updated', {
                ticketId: ticketId ?? null,
                presence: ticketId ? delta.presence.filter((p) => p.ticketId === ticketId) : delta.presence,
              });
            }
            if (tick % 5 === 0) send('heartbeat', { at: new Date().toISOString() });
          } catch (error) {
            if (process.env.NODE_ENV !== 'production') {
              console.warn('[support-stream] delta failed', error);
            }
          }
          tick += 1;
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }

        // Tell EventSource to reconnect right away; it re-sends the fresh cursor.
        send('reconnect', { since: cursor });
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      },
      cancel() {
        closed = true;
      },
    });

    return new Response(stream, {
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      },
    });
  });
}
