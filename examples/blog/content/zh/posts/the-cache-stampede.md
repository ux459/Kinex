---
title: "缓存雪崩：当一个过期的 key 拖垮数据库"
date: "2026-12-20"
summary: "午夜，一个热点 key 过期，十万个请求在同一瞬间落到数据库上。下面是雪崩如何开始、为什么“加个缓存”还不够，以及真正能阻止它的是什么。"
tags: ["缓存", "系统", "性能"]
---

午夜，一个缓存 key 过期。十万个请求到达。缓存只是照吩咐办事，对每一个请求都回答*未命中*。它们同时涌向数据库。数据库的容量是按每个 key 每秒大约一次请求规划的，而不是十万次，于是它停止响应。这就是**缓存雪崩**：也称作惊群（dogpiling）或缓存未命中风暴（cache miss storm）。

有意思的是，雪崩并不是缓存的缺陷。它是三个平常事实同时发生的结果：key 非常热、它过期了，而且没有任何机制协调回填。

<figure class="kx-motion kx-motion--cause" data-kx="cause" data-kx-from="kx-cause-expire" data-kx-to="kx-cause-miss" data-kx-duration="1200">
  <div class="kx-motion-stage">
    <div class="kx-node kx-node--source" id="kx-cause-expire">
      <span class="kx-node-title">一个热点 key 过期</span>
      <span class="kx-node-meta">TTL 归零</span>
    </div>
    <div class="kx-node-arrow" aria-hidden="true">→</div>
    <div class="kx-node kx-node--target" id="kx-cause-miss">
      <span class="kx-node-title">10 万次未命中</span>
      <span class="kx-node-meta">全都发生在同一瞬间</span>
    </div>
  </div>
  <figcaption>因果：一次过期就够了。所有需要这个热点 key 的请求会一起落空，而缓慢的部分恰好在同一时刻开始。</figcaption>
</figure>

## 它是如何开始的

假设一个商品页从一个存在五分钟的 key 读取数据。稳定状态下，数据库对这个 key 大约每五分钟只看到一次读取，其余都由缓存吸收。当 key 过期时，第一批新请求会在第一次回填完成前全部未命中。

| 层 | 稳定状态 | 过期时 |
| --- | --- | --- |
| 浏览器 | 1 个请求 | 10 万个请求 |
| 缓存 | 每 5 分钟 99,999 次命中 | 0 次命中 |
| 数据库 | 每 5 分钟 1 次读取 | 同时 10 万次读取 |

一个热点 key 就足够了。你不需要整个缓存失效；只需要一行所有人都想要的数据。

## 为什么“加个缓存”不是修复

缓存降低的是*平均*负载。它无法限制 key 消失时出现的*峰值*负载。更糟的是，缓存越高效，数据库通常就被规划得越小，这会让过期的瞬间更加尖锐。

> 缓存是一种推迟机制。它把负载延后，而不是消除负载。雪崩就是账单到达的时刻。

有三种经典方式，可以以更温和的条件支付这笔账单：

1. **请求合并**（也叫 single-flight）。只有一个请求回填 key；其余请求等待那一个结果。
2. **提前刷新。** 值仍然有效时，由一个请求在后台刷新。读者继续拿到略微陈旧的值。
3. **概率性提前过期。** 每次读取都有一个很小、逐渐增加的概率在 key 真正过期前刷新，从而把回填分散到更长时间里。

single-flight 锁通常是首先应该添加的东西，因为它把十万次数据库读取变成一次。其余两种方式则降低那次读取进行期间的延迟尖峰。

<figure class="kx-motion kx-motion--aggregate" data-kx="aggregate" data-kx-inputs="kx-agg-req-1,kx-agg-req-2,kx-agg-req-3" data-kx-target="kx-agg-db">
  <div class="kx-motion-stage kx-motion-stage--aggregate">
    <div class="kx-inputs">
      <div class="kx-node kx-node--input" id="kx-agg-req-1">
        <span class="kx-node-title">请求 1</span>
        <span class="kx-node-meta">缓存未命中</span>
      </div>
      <div class="kx-node kx-node--input" id="kx-agg-req-2">
        <span class="kx-node-title">请求 2</span>
        <span class="kx-node-meta">缓存未命中</span>
      </div>
      <div class="kx-node kx-node--input" id="kx-agg-req-3">
        <span class="kx-node-title">请求 3</span>
        <span class="kx-node-meta">缓存未命中</span>
      </div>
    </div>
    <div class="kx-node-arrow" aria-hidden="true">→</div>
    <div class="kx-node kx-node--target" id="kx-agg-db">
      <span class="kx-node-title">数据库</span>
      <span class="kx-node-meta">10 万次并发读取</span>
    </div>
  </div>
  <figcaption>汇聚：单个未命中无害；叠加起来，它们会同时撞向同一行数据。这个趋同正是数据库从未被规划承受的负载。</figcaption>
</figure>

## single-flight 草图

核心是一个从缓存 key 到进行中 Promise 的映射：

<figure class="kx-motion kx-motion--flow" data-kx="flow" data-kx-from="kx-flow-request" data-kx-via="kx-flow-cache,kx-flow-app" data-kx-to="kx-flow-db">
  <div class="kx-motion-stage kx-motion-stage--flow">
    <div class="kx-node kx-node--source" id="kx-flow-request">
      <span class="kx-node-title">请求</span>
      <span class="kx-node-meta">热点 key</span>
    </div>
    <div class="kx-node kx-node--via" id="kx-flow-cache">
      <span class="kx-node-title">缓存</span>
      <span class="kx-node-meta">未命中</span>
    </div>
    <div class="kx-node kx-node--via" id="kx-flow-app">
      <span class="kx-node-title">应用</span>
      <span class="kx-node-meta">single-flight</span>
    </div>
    <div class="kx-node kx-node--target" id="kx-flow-db">
      <span class="kx-node-title">数据库</span>
      <span class="kx-node-meta">只回填一次</span>
    </div>
  </div>
  <figcaption>流转：请求穿过缓存未命中，到达应用，然后才访问数据库。请求合并保持路径不变，但让一次回填服务所有等待者。</figcaption>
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

## 需要注意的地方

- **锁需要超时。** 如果回填挂住，所有等待者也会一起挂住。给 single-flight Promise 设上边界，并允许一个等待者重试。
- **stale-while-revalidate 胜过硬未命中。** 比起同步回填，多提供几秒过期值几乎总是更便宜。
- **部署后预热缓存。** 新缓存加流量洪峰，和午夜过期是同一件事。

### 第一个补丁

- [x] 合并热点 key 的并发未命中
- [x] 给 TTL 加抖动，避免 key 同时过期
- [ ] 监控每个 key 的回填延迟

缓存做好了它的工作。雪崩，是当没人协调未命中之后会发生什么时，所发生的事。
