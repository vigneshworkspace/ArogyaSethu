import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { streamChatTurn } from '../gatewayChat';
import { setTokenGetter } from '../api';

const enc = new TextEncoder();
const sseResponse = (payload: string): Response =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode(payload));
        c.close();
      },
    }),
    { status: 200 },
  );

const TOKEN_FRAMES = 'event: token\ndata: {"text":"a"}\n\nevent: token\ndata: {"text":"b"}\n\nevent: token\ndata: {"text":"c"}\n\n';

beforeEach(() => {
  setTokenGetter(async () => 'test-token');
});
afterEach(() => {
  vi.restoreAllMocks();
  setTokenGetter(null);
});

describe('streamChatTurn', () => {
  it('streams tokens in order and concludes on result-with-level', async () => {
    const fetchMock = vi.fn(async () =>
      sseResponse(TOKEN_FRAMES + 'event: result\ndata: {"level":"GREEN","rationale":"ok"}\n\n'),
    );
    vi.stubGlobal('fetch', fetchMock);

    const tokens: string[] = [];
    const onResult = vi.fn();
    const onFollowUp = vi.fn();
    await streamChatTurn(
      { sessionId: 's1', messages: [{ role: 'patient', text: 'hi' }] },
      { onToken: (t) => tokens.push(t), onFollowUp, onResult, onError: () => {} },
      new AbortController().signal,
    );
    expect(tokens).toEqual(['a', 'b', 'c']);
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onFollowUp).not.toHaveBeenCalled();
  });

  it('result without level is a follow-up', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sseResponse('event: result\ndata: {"followUpQuestion":"How long?"}\n\n')));
    const onResult = vi.fn();
    const onFollowUp = vi.fn();
    await streamChatTurn(
      { sessionId: 's', messages: [] },
      { onToken: () => {}, onFollowUp, onResult, onError: () => {} },
      new AbortController().signal,
    );
    expect(onFollowUp).toHaveBeenCalledWith('How long?');
    expect(onResult).not.toHaveBeenCalled();
  });

  it('retries identical body once on stream failure', async () => {
    const bodies: string[] = [];
    let call = 0;
    const fetchMock = vi.fn(async (_url: string, init: any) => {
      bodies.push(init.body);
      call += 1;
      if (call === 1) throw new Error('network');
      return sseResponse('event: result\ndata: {"level":"BLUE"}\n\n');
    });
    vi.stubGlobal('fetch', fetchMock);
    const onResult = vi.fn();
    await streamChatTurn(
      { sessionId: 's', messages: [{ role: 'patient', text: 'x' }] },
      { onToken: () => {}, onFollowUp: () => {}, onResult, onError: () => {} },
      new AbortController().signal,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodies[0]).toBe(bodies[1]); // byte-identical replay
    expect(onResult).toHaveBeenCalledTimes(1);
  });

  it('error frame triggers retry path then onError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sseResponse('event: error\ndata: {"detail":"boom"}\n\n')));
    const onError = vi.fn();
    await streamChatTurn(
      { sessionId: 's', messages: [] },
      { onToken: () => {}, onFollowUp: () => {}, onResult: () => {}, onError },
      new AbortController().signal,
    );
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('sends full history and Authorization header', async () => {
    let captured: any = null;
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: any) => {
      captured = init;
      return sseResponse('event: result\ndata: {"level":"GREEN"}\n\n');
    }));
    const messages = [
      { role: 'patient' as const, text: 'first' },
      { role: 'assistant' as const, text: 'q?' },
      { role: 'patient' as const, text: 'second' },
    ];
    await streamChatTurn(
      { sessionId: 's', messages },
      { onToken: () => {}, onFollowUp: () => {}, onResult: () => {}, onError: () => {} },
      new AbortController().signal,
    );
    expect(captured.headers.Authorization).toBe('Bearer test-token');
    const body = JSON.parse(captured.body);
    expect(body.messages).toHaveLength(3);
    expect(body.messages.map((m: any) => m.role)).toEqual(['patient', 'assistant', 'patient']);
  });
});
