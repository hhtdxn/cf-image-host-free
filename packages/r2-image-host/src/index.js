// 图床：同一份代码，R2 和 KV 两种后端都能跑
// - 绑定 R2 时用 R2（10GB 免费额度，需绑卡开通）
// - 绑定 KV 时用 KV（1GB 免费额度，零绑卡）
// 判定方式：R2 bucket 有 .head()，KV 没有
import { CONFIG } from "./config.js";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...cors() },
  });

const cors = () => ({ "access-control-allow-origin": CONFIG.allowOrigin });

const isR2 = (bucket) => !!bucket && typeof bucket.head === "function";

function checkReferer(req) {
  if (!CONFIG.hotlinkGuard) return true;
  const ref = req.headers.get("referer") || "";
  if (!ref) return true;
  return CONFIG.allowedReferers.some((d) => ref.includes(d));
}

function extOf(name) {
  const m = /\.([a-z0-9]{2,5})$/i.exec(name || "");
  return m ? m[1].toLowerCase() : "bin";
}

function keyOf(name) {
  const d = new Date();
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  return `${ymd}/${rand}.${extOf(name)}`;
}

// —— 存储适配层：这里隔离 R2 / KV 的差异 ——
async function putObject(bucket, key, file) {
  const ct = file.type || "application/octet-stream";
  if (isR2(bucket)) {
    await bucket.put(key, file.stream(), { httpMetadata: { contentType: ct } });
    return;
  }
  // KV：value 上限 25MB，metadata 上限 1024B，这里只放 contentType
  await bucket.put(key, await file.arrayBuffer(), { metadata: { ct } });
}

async function getObject(bucket, key) {
  if (isR2(bucket)) {
    const obj = await bucket.get(key);
    if (!obj) return null;
    const h = new Headers();
    obj.writeHttpMetadata(h);
    h.set("etag", obj.httpEtag);
    return { body: obj.body, headers: h };
  }
  const { value, metadata } = await bucket.getWithMetadata(key, "arrayBuffer");
  if (value === null || value === undefined) return null;
  const h = new Headers();
  h.set("content-type", (metadata && metadata.ct) || "application/octet-stream");
  return { body: value, headers: h };
}

export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch (e) {
      // 对外只给一个笼统错误，细节留给 wrangler tail 看
      console.error("img-host error:", e && e.stack ? e.stack : e);
      return json({ ok: false, error: "internal" }, 500);
    }
  },
};

async function handle(req, env) {
  {
    const url = new URL(req.url);

    if (req.method === "OPTIONS") return new Response(null, { headers: cors() });

    // 读图
    if (req.method === "GET" && url.pathname.startsWith("/img/")) {
      if (!checkReferer(req)) return new Response("forbidden", { status: 403 });
      const key = decodeURIComponent(url.pathname.slice(5));
      const obj = await getObject(env.IMAGES, key);
      if (!obj) return new Response("not found", { status: 404 });
      const h = new Headers(obj.headers);
      h.set("cache-control", "public, max-age=31536000, immutable");
      h.set("access-control-allow-origin", CONFIG.allowOrigin);
      return new Response(obj.body, { headers: h });
    }

    // 上传
    if (req.method === "POST" && url.pathname === "/upload") {
      if (req.headers.get("x-upload-token") !== env.UPLOAD_TOKEN)
        return json({ ok: false, error: "unauthorized" }, 401);

      const form = await req.formData();
      const file = form.get("file");
      if (!file || typeof file === "string") return json({ ok: false, error: "no file" }, 400);
      if (file.size > Number(env.MAX_SIZE_MB || 10) * 1024 * 1024)
        return json({ ok: false, error: "too large" }, 413);

      const key = keyOf(file.name);
      await putObject(env.IMAGES, key, file);
      return json({ ok: true, key, url: `${env.PUBLIC_BASE}/img/${key}` });
    }

    // 首页：极简上传页
    if (req.method === "GET" && url.pathname === "/") {
      return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8" } });
    }

    return new Response("not found", { status: 404 });
  }
}

const PAGE = `<!doctype html><meta charset=utf-8><title>图床</title>
<style>body{font:14px/1.6 system-ui;max-width:640px;margin:60px auto;padding:0 20px}
#out{white-space:pre-wrap;background:#f5f5f5;padding:12px;border-radius:8px;display:none}</style>
<h2>图床</h2>
<p>令牌 <input id=tk placeholder="UPLOAD_TOKEN" size=36></p>
<p><input type=file id=f></p>
<button onclick=up()>上传</button>
<div id=out></div>
<script>
async function up(){
  const f=document.getElementById('f').files[0]; if(!f) return alert('选个文件');
  const fd=new FormData(); fd.append('file',f);
  const r=await fetch('/upload',{method:'POST',headers:{'x-upload-token':document.getElementById('tk').value},body:fd});
  const j=await r.json(); const o=document.getElementById('out');
  o.style.display='block'; o.textContent=JSON.stringify(j,null,2);
  if(j.ok){ const a=document.createElement('a'); a.href=j.url; a.textContent='打开 '+j.url; o.appendChild(document.createElement('br')); o.appendChild(a); }
}
</script>`;