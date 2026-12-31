import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { localOnly } from '../../src/server/local-only.ts';

const app = new Hono().use('*', localOnly).get('/', (context) => context.text('ok'));
const status = async (headers: Record<string, string>) =>
  (await app.request('/', { headers })).status;

describe('localOnly', () => {
  it('accepts the app itself', async () => {
    expect(await status({ host: '127.0.0.1:4317', origin: 'http://127.0.0.1:5173' })).toBe(200);
  });
  it('rejects another website', async () => {
    expect(await status({ host: '127.0.0.1:4317', origin: 'https://evil.example' })).toBe(403);
  });
  it('rejects a foreign host name pointed at this computer', async () => {
    expect(await status({ host: 'evil.example:4317' })).toBe(403);
  });
});
