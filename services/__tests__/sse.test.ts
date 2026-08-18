import { describe, it, expect } from 'vitest';
import { readSse, SseFrame } from '../sse';

// Build a Response whose body streams the given string chunks.
const streamResponse = (chunks: string[]): Response => {
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
  return new Response(stream);
};

const collect = async (chunks: string[]): Promise<SseFrame[]> => {
  const frames: SseFrame[] = [];
  await readSse(streamResponse(chunks), (f) => frames.push(f));
  return frames;
};

describe('readSse', () => {
  it('parses token then result frames (two frames in one chunk)', async () => {
    const frames = await collect([
      'event: token\ndata: {"text":"hi"}\n\nevent: result\ndata: {"level":"GREEN"}\n\n',
    ]);
    expect(frames).toHaveLength(2);
    expect(frames[0]).toEqual({ event: 'token', data: '{"text":"hi"}' });
    expect(frames[1]).toEqual({ event: 'result', data: '{"level":"GREEN"}' });
  });

  it('handles frame split across chunks', async () => {
    const frames = await collect([
      'event: token\ndata: {"te',
      'xt":"hello"}\n\n',
    ]);
    expect(frames).toHaveLength(1);
    expect(frames[0].event).toBe('token');
    expect(JSON.parse(frames[0].data).text).toBe('hello');
  });

  it('handles multiple data lines per frame (concatenated with \\n)', async () => {
    const frames = await collect(['event: message\ndata: line1\ndata: line2\n\n']);
    expect(frames).toHaveLength(1);
    expect(frames[0].data).toBe('line1\nline2');
  });

  it('ignores trailing partial frame at EOF', async () => {
    const frames = await collect(['event: token\ndata: {"text":"a"}\n\nevent: token\ndata: {"text":"b"']);
    expect(frames).toHaveLength(1);
    expect(frames[0].data).toBe('{"text":"a"}');
  });

  it('handles CRLF line endings', async () => {
    const frames = await collect(['event: token\r\ndata: {"text":"crlf"}\r\n\r\n']);
    expect(frames).toHaveLength(1);
    expect(frames[0].event).toBe('token');
    expect(JSON.parse(frames[0].data).text).toBe('crlf');
  });
});
