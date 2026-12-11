# 02 图床（R2 / KV 双后端）

## 两种后端怎么选

| | R2 | KV |
|---|---|---|
| 免费额度 | 10 GB + 每月 100 万次 A 类 / 1000 万次 B 类 | 1 GB 存储，读写各 10 万次/天 |
| 要不要绑卡 | **要**（订阅 R2 时必须确认付款方式） | **不要** |
| 单文件上限 | 5 GiB | 25 MB（本项目限 10 MB） |
| 适合 | 正经图床、长期存图 | 先试水、博客配图、几十张图 |

同一份 `src/index.js` 同时支持两者，靠绑定类型自动判断（R2 bucket 有 `.head()`，KV 没有）。

- 用 R2：`wrangler deploy`（读 `wrangler.toml`）
- 用 KV：`wrangler deploy -c wrangler.kv.toml`

## 为什么优先考虑 R2
R2 的最大优势是**出站流量免费**。自建图床最怕的就是图片被引用后流量费爆表，R2 把这块成本归零。
免费额度：10 GB 存储 + 每月 100 万次 A 类操作 + 1000 万次 B 类操作。

**注意**：建桶报 `code: 10042 Please enable R2 through the Cloudflare Dashboard` 不是权限问题，是没订阅 R2。订阅页要确认付款方式，这一步绕不过去，额度内不扣费。

## 零绑卡方案（KV 后端）

```bash
npx wrangler kv namespace create KIT_IMAGES
cd packages/r2-image-host
# 把返回的 id 填进 wrangler.kv.toml
npx wrangler secret put UPLOAD_TOKEN -c wrangler.kv.toml
npx wrangler deploy -c wrangler.kv.toml
```

实测结果（2026-12-11，1,010,580 字节 PNG）：上传 200 → 回读 200 `image/png` → **字节完全一致**，`cache-control: public, max-age=31536000, immutable`；错令牌 401；不存在的 key 404。

## 第一次部署（R2 后端）

```bash
npx wrangler r2 bucket create my-images
cd packages/r2-image-host
# 编辑 wrangler.toml：bucket_name 改成 my-images
npx wrangler secret put UPLOAD_TOKEN
npx wrangler deploy
```

部署后会得到一个 `xxx.workers.dev` 地址，先在这个地址上验证跑通。

## 绑定自定义域名

1. Cloudflare 控制台 → Workers & Pages → 你的 Worker → Settings → Domains & Routes
2. Add → Custom domain → 填 `img.你的域名.com`
3. 等待证书签发（通常 1–3 分钟）

绑定后把 `wrangler.toml` 里的 `PUBLIC_BASE` 改成这个域名，重新 `deploy`——否则返回的图片地址还是 workers.dev。

## 防盗链

`src/config.js`：

```js
export const CONFIG = {
  hotlinkGuard: true,
  allowedReferers: ["你的域名.com", "localhost"],
  allowOrigin: "*",
};
```

注意：Referer 是客户端自愿发送的，**不是安全边界**，只防君子。真正的安全靠"别人猜不到你的 key"——本项目的 key 是 UUID，已经足够。

## 上传接口

```bash
curl -X POST https://img.你的域名.com/upload \
  -H "x-upload-token: 你的令牌" \
  -F "file=@test.jpg"
```

返回：

```json
{"ok":true,"key":"202612/ab12cd34ef56.jpg","url":"https://img.你的域名.com/img/202612/ab12cd34ef56.jpg"}
```

## 与图床 SaaS 的取舍
- 优点：不限额、不掉图、无月费、数据自己控制
- 代价：要自己会部署，出问题自己查