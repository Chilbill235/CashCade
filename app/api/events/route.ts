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
  const requested = Number(url.searchParams.get('lastId') ?? 0);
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

      controller.enqueue(encoder.encode('retry: 2500\n\n'));
      send('ready', { at: new Date().toISOString(), cursor });

      req.signal.addEventListener('abort', () => {
        closed = true;
      });

      let loops = 0;
      while (!closed && Date.now() - startedAt < STREAM_MS) {
        try {
          const events = await eventsSince(account.id, cursor, 40);
          for (const event of events) {
            cursor = Math.max(cursor, event.id);
            send('message', event);
          }
        } catch (error) {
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
        await sleep(1_800);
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
