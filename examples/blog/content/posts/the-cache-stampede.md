---
title: "The Cache Stampede: When One Expired Key Takes Down the Database"
date: "2026-12-20"
summary: "One hot key expires at midnight and a hundred thousand requests fall through to the database at the same instant. Here is how the stampede starts, why 'just use a cache' is not enough, and what actually stops it."
tags: ["caching", "systems", "performance"]
---

At midnight a single cache key expires. One hundred thousand requests arrive. The cache, doing exactly what it was told, says *miss* to every one of them. They all go to the database at once. The database was sized for roughly one request per key per second, not a hundred thousand, and it stops answering. This is a **cache stampede**: also known as dogpiling or cache miss storm.

The interesting part is that the stampede is not a bug in the cache. It is the result of three ordinary facts arriving at the same time: the key was very hot, it expired, and nothing coordinated the refill.

<figure class="kx-motion kx-motion--cause" data-kx="cause" data-kx-from="kx-cause-expire" data-kx-to="kx-cause-miss" data-kx-duration="1200">
  <div class="kx-motion-stage">
    <div class="kx-node kx-node--source" id="kx-cause-expire">
      <span class="kx-node-title">One hot key expires</span>
      <span class="kx-node-meta">TTL reaches zero</span>
    </div>
    <div class="kx-node-arrow" aria-hidden="true">→</div>
    <div class="kx-node kx-node--target" id="kx-cause-miss">
      <span class="kx-node-title">100,000 misses</span>
      <span class="kx-node-meta">all at the same instant</span>
    </div>
  </div>
  <figcaption>Cause: a single expiry is enough. Every request that wanted the hot key now misses together, and the slow part starts at exactly the same moment.</figcaption>
</figure>

## How it starts

Suppose a product page reads its data from a key that lives for five minutes. In steady state the database sees about one read per five minutes for that key, and the cache absorbs everything else. When the key expires, the next wave of requests all miss before the first refill finishes.

| Layer | Steady state | At expiry |
| --- | --- | --- |
| Browser | 1 request | 100,000 requests |
| Cache | 99,999 hits per 5 min | 0 hits |
| Database | 1 read per 5 min | 100,000 reads at once |

A single hot key is enough. You do not need the whole cache to fail; you only need one row that everyone wants.

## Why "just add a cache" is not a fix

Caches reduce the *average* load. They do nothing to limit the *peak* load that appears when a key disappears. Worse, the more efficient the cache, the smaller the database is usually sized to be, which makes the moment of expiry sharper.

> A cache is a deferral mechanism. It postpones load; it does not remove it. The stampede is the bill arriving.

There are three classic ways to pay that bill on friendlier terms:

1. **Request coalescing** (also called single-flight). Only one request refills the key; the rest wait for that one result.
2. **Early refresh.** While a value is still valid, one request refreshes it in the background. Readers keep getting the slightly stale value.
3. **Probabilistic early expiry.** Each read has a small, increasing chance of refreshing before the key actually expires, which spreads the refill over time.

A single-flight lock is usually the first thing to add because it turns 100,000 database reads into one. The others reduce the latency spike that happens while that one read is in progress.

<figure class="kx-motion kx-motion--aggregate" data-kx="aggregate" data-kx-inputs="kx-agg-req-1,kx-agg-req-2,kx-agg-req-3" data-kx-target="kx-agg-db">
  <div class="kx-motion-stage kx-motion-stage--aggregate">
    <div class="kx-inputs">
      <div class="kx-node kx-node--input" id="kx-agg-req-1">
        <span class="kx-node-title">Request 1</span>
        <span class="kx-node-meta">cache miss</span>
      </div>
      <div class="kx-node kx-node--input" id="kx-agg-req-2">
        <span class="kx-node-title">Request 2</span>
        <span class="kx-node-meta">cache miss</span>
      </div>
      <div class="kx-node kx-node--input" id="kx-agg-req-3">
        <span class="kx-node-title">Request 3</span>
        <span class="kx-node-meta">cache miss</span>
      </div>
    </div>
    <div class="kx-node-arrow" aria-hidden="true">→</div>
    <div class="kx-node kx-node--target" id="kx-agg-db">
      <span class="kx-node-title">Database</span>
      <span class="kx-node-meta">100,000 concurrent reads</span>
    </div>
  </div>
  <figcaption>Aggregate: individual misses are harmless; aggregated, they converge on the same row at once. That convergence is the load the database was never sized for.</figcaption>
</figure>

## A single-flight sketch

The core is a map from cache key to an in-flight promise:

<figure class="kx-motion kx-motion--flow" data-kx="flow" data-kx-from="kx-flow-request" data-kx-via="kx-flow-cache,kx-flow-app" data-kx-to="kx-flow-db">
  <div class="kx-motion-stage kx-motion-stage--flow">
    <div class="kx-node kx-node--source" id="kx-flow-request">
      <span class="kx-node-title">Request</span>
      <span class="kx-node-meta">hot key</span>
    </div>
    <div class="kx-node kx-node--via" id="kx-flow-cache">
      <span class="kx-node-title">Cache</span>
      <span class="kx-node-meta">miss</span>
    </div>
    <div class="kx-node kx-node--via" id="kx-flow-app">
      <span class="kx-node-title">App</span>
      <span class="kx-node-meta">single-flight</span>
    </div>
    <div class="kx-node kx-node--target" id="kx-flow-db">
      <span class="kx-node-title">Database</span>
      <span class="kx-node-meta">one refill</span>
    </div>
  </div>
  <figcaption>Flow: a request crosses the cache miss, reaches the app, and only then touches the database. Request coalescing keeps the path the same but lets a single refill serve every waiter.</figcaption>
</figure>

```js
const inflight = new Map();

export async function readThrough(cache, key, load) {
  const hit = await cache.get(key);
  if (hit !== undefined) return hit;

  if (inflight.has(key)) return inflight.get(key);

  const pending = load(key).then(async (value) => {
    await cache.set(key, value, { ttl: 300 });
    return value;
  });

  inflight.set(key, pending);
  try {
    return await pending;
  } finally {
    inflight.delete(key);
  }
}
```

## What to watch for

- **Locks need a timeout.** If the refill hangs, every waiter hangs with it. Bound the single-flight promise and let one waiter retry.
- **Stale-while-revalidate beats a hard miss.** Serving a value a few seconds past its TTL is almost always cheaper than a synchronized refill.
- **Warm the cache after deploys.** A fresh cache and a traffic spike are the same event as midnight expiry.

### First patch

- [x] Coalesce concurrent misses for hot keys
- [x] Add jitter to TTLs so keys do not expire together
- [ ] Monitor refill latency per key

The cache did its job. The stampede is what happens when nobody coordinates what comes after the miss.
