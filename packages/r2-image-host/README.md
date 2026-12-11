# R2 图床（r2-image-host）

## 它能做什么
- 上传图片到 Cloudflare R2，返回直链
- 支持自定义域名访问
- 可选防盗链（按 Referer）
- 单文件大小限制可配（默认 10MB）

## 部署

```bash
# 1. 建桶（只做一次）
npx wrangler r2 bucket create my-images

# 2. 改 wrangler.toml 里的 bucket_name 和 PUBLIC_BASE
# 3. 设置上传令牌
npx wrangler secret put UPLOAD_TOKEN

# 4. 发布
npx wrangler deploy
```

## 验证
1. 打开 Worker 地址 → 看到上传页
2. 填入令牌、选图、上传 → 返回 `{ok:true, url:"..."}`
3. 访问该 url → 应直接显示图片

## 常见问题
| 现象 | 原因 | 解法 |
|---|---|---|
| 401 unauthorized | 令牌不匹配 | 重新 `wrangler secret put UPLOAD_TOKEN` |
| 413 too large | 超过 MAX_SIZE_MB | 改 wrangler.toml 里的值 |
| 403 forbidden | 防盗链拦住 | 把引用站点加进 `allowedReferers` |
| 图片 404 | key 带中文/特殊字符 | URL 需 encodeURIComponent |