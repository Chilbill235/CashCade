import { getSessionAccount } from '@/lib/auth';
import { eventsSince, latestEventId, pruneEvents } from '@/lib/realtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 55;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const STREAM_MS = 50_000;

export async function GET(req: Request) {
  let account;
  try {
    account = await getSessionAccount();
  } catch {
    account = null;
  }
  if (!account) return new Response('Unauthorized', { status: 401 });

  const url = new URL(req.url);
  // EventSource sends Last-Event-ID on reconnect; the query parameter is kept
  // for the first connection and for older clients.
  const requested = Number(url.searchParams.get('lastId') ?? req.headers.get('last-event-id') ?? 0);
  let cursor = Number.isFinite(requested) && requested > 0 ? requested : await latestEventId(account.id);
  const encoder = new TextEncoder();
  const startedAt = Date.now();
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };

      controller.enqueue(encoder.encode('retry: 2000\n\n'));
      send('ready', { at: new Date().toISOString(), cursor });

      req.signal.addEventListener('abort', () => {
        closed = true;
      });

      let loops = 0;
      // Fast while something is happening, slower when the account is idle.
      // This keeps the UI near-instant without one query every 1.8s per open
      // tab, which is what made the stream expensive at scale.
      let delay = 1_200;
      while (!closed && Date.now() - startedAt < STREAM_MS) {
        try {
          const events = await eventsSince(account.id, cursor, 40);
          for (const event of events) {
            cursor = Math.max(cursor, event.id);
            send('message', event);
          }
          delay = events.length ? 1_200 : Math.min(3_000, delay + 250);
        } catch (error) {
          delay = 3_000;
          send('stream_error', { message: 'temporary' });
        }
        loops += 1;
        if (loops % 10 === 0) {
          try {
            controller.enqueue(encoder.encode(`: keepalive ${Date.now()}\n\n`));
          } catch {
            closed = true;
          }
        }
        await sleep(delay);
      }

      try {
        controller.close();
      } catch {
        /* already closed */
      }
      pruneEvents();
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
}
