import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/park/';
const older = `offline-release-starter:${scope}:previous`;
const current = `offline-release-starter:${scope}:v1`;
const home = new URL('index.html', scope).href;

function boot({ missing, store = new Map() } = {}) {
  const handlers = new Map();
  let skipped = 0;
  let claimed = 0;
  const download = async request => new Response(
    request.url.endsWith('/index.html') ? 'new shell' : 'asset',
    { status: request.url.endsWith(missing || '/never') ? 404 : 200 });
  const caches = {
    open: async name => {
      if (!store.has(name)) store.set(name, new Map());
      const cache = store.get(name);
      return {
        async addAll(requests) {
          const responses = await Promise.all(requests.map(download));
          if (responses.some(response => !response.ok)) throw new Error('Missing required file');
          requests.forEach((request, i) => cache.set(request.url, responses[i]));
        },
        match: async key => cache.get(key)?.clone(),
      };
    },
    keys: async () => [...store.keys()],
    delete: async name => store.delete(name),
  };
  const self = {
    registration: { scope },
    addEventListener: (name, handler) => handlers.set(name, handler),
    skipWaiting: async () => { skipped++; },
    clients: { claim: async () => { claimed++; } },
  };
  vm.runInNewContext(source, { self, caches, URL, Request, fetch: download });
  function fire(name, extras = {}) {
    let done;
    handlers.get(name)({
      waitUntil: promise => { done = promise; },
      respondWith: promise => { done = promise; },
      ...extras,
    });
    return done;
  }
  return { fire, store, counts: () => ({ skipped, claimed }) };
}

test('failed release does not skip waiting or remove the prior cache', async () => {
  const old = new Map([[home, new Response('old shell')]]);
  const { fire, store, counts } = boot({ missing: '/style.css', store: new Map([[older, old]]) });
  await assert.rejects(fire('install'), /Missing required file/);
  assert.equal(counts().skipped, 0);
  assert.equal(await store.get(older).get(home).text(), 'old shell');
  assert.equal(store.get(current)?.size, 0);
});

test('successful activation cleans only this scope and serves cached home', async () => {
  const otherScope = 'offline-release-starter:https://example.test/other/:v1';
  const { fire, store, counts } = boot({ store: new Map([[older, new Map()], [otherScope, new Map()], ['other', new Map()]]) });
  await fire('install');
  assert.equal(store.get(current).size, 3);
  await fire('activate');
  assert.deepEqual(counts(), { skipped: 1, claimed: 1 });
  assert.ok(!store.has(older) && store.has(otherScope) && store.has('other'));
  const response = await fire('fetch', { request: { url: scope + '?ref=demo', mode: 'navigate', method: 'GET' } });
  assert.equal(await response.text(), 'new shell');
  assert.equal(fire('fetch', { request: { url: scope + 'api', method: 'GET' } }), undefined);
});
