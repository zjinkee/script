const STORE = "Node-Hub";
const SUB_BASE = "https://node.hub/sub/";
const UA = "Shadowrocket/3218 CFNetwork/3860.600.12 Darwin/25.5.0 iPhone18.1";

const decU = s => { try { return decodeURIComponent(s); } catch { return s; } };
const rx = p => { if (!p) return null; try { return new RegExp(p); } catch { return null; } };
const errMsg = e => e && e.message ? e.message : String(e);
const pathOf = u => { const s = String(u || ""), m = s.match(/^[a-zA-Z]+:\/\/[^/]+(\/[^?#]*)?/); return m ? (m[1] || "/") : (s.split("?")[0] || "/"); };
const subId = u => {
  let h1 = 0x811c9dc5, h2 = 0x01000193, s = String(u || "").trim();
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 0x01000193); h2 = Math.imul(h2 ^ (c + (i & 255)), 0x85ebca6b); }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
};

function b64Dec(s) {
  const b64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const c = String(s || "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!c) return "";
  const p = c + "=".repeat((4 - c.length % 4) % 4), out = [];
  for (let i = 0; i < p.length; i += 4) {
    const a = b64.indexOf(p[i]), b = b64.indexOf(p[i + 1]), x = p[i + 2] === "=" ? -1 : b64.indexOf(p[i + 2]), y = p[i + 3] === "=" ? -1 : b64.indexOf(p[i + 3]);
    if (a < 0 || b < 0) break;
    out.push((a << 2) | (b >> 4));
    if (x >= 0) out.push(((b & 15) << 4) | (x >> 2));
    if (y >= 0) out.push(((x & 3) << 6) | y);
  }
  try { return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(out)); } catch { return out.map(n => String.fromCharCode(n)).join(""); }
}

function b64Enc(t) {
  const b64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let bytes;
  try { bytes = new TextEncoder().encode(String(t || "")); } catch { const s = String(t || ""); bytes = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 255; }
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i], b1 = i + 1 < bytes.length ? bytes[i + 1] : -1, b2 = i + 2 < bytes.length ? bytes[i + 2] : -1;
    out += b64[b0 >> 2] + b64[((b0 & 3) << 4) | (b1 >= 0 ? b1 >> 4 : 0)] + (b1 >= 0 ? b64[((b1 & 15) << 2) | (b2 >= 0 ? b2 >> 6 : 0)] : "=") + (b2 >= 0 ? b64[b2 & 63] : "=");
  }
  return out;
}

const parseSize = r => {
  const units = { B: 1, KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776, PB: 1125899906842624 };
  const m = String(r || "").trim().match(/^([\d.]+)\s*([KMGTPE]?B)$/i);
  if (!m) return null;
  const v = parseFloat(m[1]), u = m[2].toUpperCase();
  return isNaN(v) || !units[u] ? null : { val: v, unit: u, bytes: Math.round(v * units[u]) };
};

const fmtUnit = (b, u) => {
  const units = { B: 1, KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776, PB: 1125899906842624 };
  const n = Math.max(0, b / (units[u] || units.GB));
  return (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10) + u;
};

function parseExpire(exp) {
  const s = String(exp || "").trim();
  if (!s || /长期|永久|无限|不限|never/i.test(s)) return 0;
  const m = s.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (!m) return 0;
  const ts = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  return isNaN(ts) ? 0 : Math.floor(ts / 1000);
}

function parseTraffic(text) {
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!/^STATUS=/i.test(line)) continue;
    const exp = (line.match(/Expires:(.+)$/i) || [])[1]?.trim() || "", up = parseSize((line.match(/↑:([^,]+)/) || [])[1]), dn = parseSize((line.match(/↓:([^,]+)/) || [])[1]), tot = parseSize((line.match(/TOT:([^,💡\s]+)/i) || [])[1]);
    const upB = up ? up.bytes : 0, dnB = dn ? dn.bytes : 0, totB = tot ? tot.bytes : 0, expTs = parseExpire(exp);
    const header = (upB || dnB || totB || expTs) ? `upload=${upB}; download=${dnB}; total=${totB}; expire=${expTs}` : "";
    if (!tot) return { traffic_text: exp, userinfo_header: header };
    const rem = Math.max(0, tot.bytes - (upB + dnB));
    return { traffic_text: `${tot.val}${tot.unit} / ${fmtUnit(rem, tot.unit)}${exp ? " " + exp : ""}`, userinfo_header: header };
  }
  return { traffic_text: "", userinfo_header: "" };
}

function parseNodes(text) {
  const lines = String(text || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean), out = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (/^STATUS=/i.test(raw)) continue;
    const m = raw.match(/^([a-zA-Z0-9+.-]+):\/\//);
    if (!m) continue;
    let p = m[1].toLowerCase();
    if (p === "hy2") p = "hysteria2";
    const proto = p.toUpperCase(), hi = raw.indexOf("#");
    let name = hi >= 0 ? decU(raw.slice(hi + 1)).trim() : "";
    if (!name && p === "vmess") { try { name = String(JSON.parse(b64Dec(raw.slice(8).split("#")[0])).ps || "").trim(); } catch {} }
    if (!name && p === "ssr") { try { const rm = (raw.slice(6).split("/?")[1] || "").match(/remarks=([^&]+)/); if (rm) name = b64Dec(rm[1]).trim(); } catch {} }
    name = name || `节点 ${i + 1}`;
    if (/(到期|流量|官网|地址)/i.test(name)) continue;
    out.push({ id: `${i}_${proto}`, name, protocol: proto, raw });
  }
  return out;
}

const sortByText = (list, expr) => {
  const ks = String(expr || "").split(">").map(s => s.trim()).filter(Boolean);
  if (!ks.length) return list.slice();
  const rank = n => { const nm = String(n.name || ""), i = ks.findIndex(k => nm.includes(k)); return i < 0 ? ks.length : i; };
  return list.map((n, i) => ({ n, i, r: rank(n) })).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.n);
};

function applyOrganize(list, flag) {
  const regions = [
    { label: "香港", flag: "🇭🇰", terms: ["香港", "HK", "HKG"] }, { label: "台湾", flag: "🇨🇳", terms: ["台湾", "TW", "TWN"] },
    { label: "日本", flag: "🇯🇵", terms: ["日本", "JP", "JPN"] }, { label: "美国", flag: "🇺🇸", terms: ["美国", "US", "USA"] },
    { label: "新加坡", flag: "🇸🇬", terms: ["新加坡", "SG", "SGP"] }, { label: "韩国", flag: "🇰🇷", terms: ["韩国", "KR", "KOR"] },
    { label: "英国", flag: "🇬🇧", terms: ["英国", "UK", "GB", "GBR"] }, { label: "德国", flag: "🇩🇪", terms: ["德国", "DE", "DEU"] },
    { label: "法国", flag: "🇫🇷", terms: ["法国", "FR", "FRA"] }
  ];
  const m = [], rest = [];
  list.forEach((n, i) => {
    const up = String(n.name || "").toUpperCase();
    const r = regions.findIndex(x => x.terms.some(t => up.includes(t.toUpperCase())));
    if (r >= 0) m.push({ n, i, r }); else rest.push({ ...n });
  });
  m.sort((a, b) => a.r - b.r || a.i - b.i);
  const seq = {};
  return m.map(({ n, r }) => { const reg = regions[r]; seq[reg.label] = (seq[reg.label] || 0) + 1; return { ...n, name: `${flag ? reg.flag : ""}${reg.label}${String(seq[reg.label]).padStart(2, "0")}` }; }).concat(rest);
}

const normRenameRules = x => {
  if (Array.isArray(x.rename_rules)) {
    const list = x.rename_rules.map(it => ({ match: String(it?.match ?? ""), to: String(it?.to ?? "") }));
    return list.length ? list : [{ match: "", to: "" }];
  }
  return [{ match: String(x.rename_match ?? ""), to: String(x.rename_to ?? "") }];
};

const normRules = r => {
  const x = r || {};
  const renameRules = normRenameRules(x);
  return {
    order: Array.isArray(x.order) ? x.order : ["keep", "exclude", "remove", "rename", "organize", "sort"],
    keep: x.keep || "",
    exclude: x.exclude || "",
    remove: x.remove || "",
    rename_rules: renameRules,
    rename_match: renameRules[0]?.match || "",
    rename_to: renameRules[0]?.to || "",
    sort: x.sort || "",
    organize: !!x.organize,
    organize_flag: !!x.organize_flag
  };
};

function applyRules(nodes, rawRules = {}) {
  const r = normRules(rawRules), k = rx(r.keep), e = rx(r.exclude), rm = rx(r.remove);
  const renames = r.rename_rules.map(it => ({ re: rx(it.match), to: String(it.to || "") })).filter(it => it.re);
  let list = (nodes || []).map(n => ({ ...n }));
  for (const op of r.order) {
    if (op === "keep" && k) list = list.filter(n => k.test(n.name));
    else if (op === "exclude" && e) list = list.filter(n => !e.test(n.name));
    else if (op === "remove" && rm) { const g = new RegExp(rm.source, rm.flags.includes("g") ? rm.flags : rm.flags + "g"); list = list.map(n => ({ ...n, name: n.name.replace(g, "").trim() || n.name })); }
    else if (op === "rename" && renames.length) {
      for (const item of renames) {
        const g = new RegExp(item.re.source, item.re.flags.includes("g") ? item.re.flags : item.re.flags + "g");
        list = list.map(n => ({ ...n, name: item.re.test(n.name) ? n.name.replace(g, item.to) : n.name }));
      }
    }
    else if (op === "organize" && r.organize) list = applyOrganize(list, r.organize_flag);
    else if (op === "sort" && r.sort) list = sortByText(list, r.sort);
  }
  return list;
}

const packSub = nodes => b64Enc((nodes || []).map(n => {
  const raw = String(n.raw || "").trim(), name = String(n.name || "").trim();
  if (!raw || !name) return raw;
  const base = raw.includes("#") ? raw.slice(0, raw.indexOf("#")) : raw;
  if (/^vmess:\/\//i.test(raw)) { try { const o = JSON.parse(b64Dec(base.slice(8))); o.ps = name; return "vmess://" + b64Enc(JSON.stringify(o)); } catch {} }
  return `${base}#${encodeURIComponent(name)}`;
}).filter(Boolean).join("\n"));

function readStore() {
  const raw = $persistentStore.read(STORE);
  if (raw === undefined || raw === null || raw === "") {
    const init = { subscriptions: [] };
    $persistentStore.write(JSON.stringify(init), STORE);
    return init;
  }
  try { const o = JSON.parse(raw); return o && Array.isArray(o.subscriptions) ? o : { subscriptions: [] }; } catch { return { subscriptions: [] }; }
}

function writeStore(store) {
  $persistentStore.write(JSON.stringify(store), STORE);
}

function httpGet(url, headers, timeout) {
  return new Promise((resolve, reject) => {
    $httpClient.get({ url, headers, timeout }, (error, response, data) => {
      if (error) return reject(new Error(error));
      const status = response ? (response.status ?? response.statusCode ?? 0) : 0;
      const text = typeof data === "string" ? data : (data ? new TextDecoder("utf-8", { fatal: false }).decode(data) : "");
      resolve({ status, text });
    });
  });
}

async function fetchSub(url) {
  if (!/^https?:\/\//i.test(String(url || "").trim())) throw new Error("订阅地址无效");
  const resp = await httpGet(url.trim(), { "User-Agent": UA }, 15);
  if (resp.status < 200 || resp.status >= 300) throw new Error(`HTTP ${resp.status}`);
  const text = resp.text, dec = b64Dec(text), src = dec.includes("://") || /STATUS=/i.test(dec) ? dec : text, rawNodes = parseNodes(src);
  if (!rawNodes.length) throw new Error("未解析到有效小火箭节点");
  const tr = parseTraffic(src);
  return { raw_nodes: rawNodes, traffic_text: tr.traffic_text, userinfo_header: tr.userinfo_header };
}

const cors = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const req = (typeof $request !== "undefined" && $request) ? $request : {};
const method = String(req.method || "GET").toUpperCase();
const pathname = pathOf(req.url || "");
const json = (d, status = 200) => ({ response: { status, headers: cors, body: JSON.stringify(d) } });
const subRes = (body, status = 200, userinfo = "") => { const h = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Profile-Update-Interval": "24" }; if (userinfo) h["Subscription-Userinfo"] = userinfo; return { response: { status, headers: h, body: method === "HEAD" ? "" : body } }; };

let store = readStore();
if (!store || !Array.isArray(store.subscriptions)) { store = { subscriptions: [] }; writeStore(store); }

if (pathname.startsWith("/sub/")) {
  const id = decU(pathname.slice(5).split("/")[0] || "").trim(), idx = store.subscriptions.findIndex(x => x.id === id);
  if (idx < 0) {
    $done(subRes("Not found", 404));
  } else {
    const s = store.subscriptions[idx], fb = Array.isArray(s.raw_nodes) ? s.raw_nodes : [];
    try {
      const fetched = await fetchSub(s.source_url);
      const next = { id: s.id, share_url: s.share_url || (SUB_BASE + s.id), name: s.name, source_url: s.source_url, traffic_text: fetched.traffic_text || s.traffic_text || "", userinfo_header: fetched.userinfo_header || s.userinfo_header || "", rules: normRules(s.rules), raw_nodes: fetched.raw_nodes, updated_at: Date.now() };
      store.subscriptions[idx] = next; writeStore(store);
      $done(subRes(packSub(applyRules(next.raw_nodes, next.rules)), 200, next.userinfo_header));
    } catch (err) {
      const label = String(s.name || "").trim() || "机场";
      const detail = `${label}：${errMsg(err)}`;
      $notification.post("请求失败", "", `${detail}\n返回旧的缓存节点`);
      $done(subRes(packSub(applyRules(fb, s.rules)), 200, s.userinfo_header || ""));
    }
  }
} else if (method === "OPTIONS") {
  $done({ response: { status: 204, headers: cors, body: "" } });
} else {
  const path = pathname.replace(/^\/api/, "") || "/";
  const subMatch = path.match(/^\/subscriptions\/([^/]+)$/);
  const refreshMatch = path.match(/^\/subscriptions\/([^/]+)\/refresh$/);

  if (method === "GET" && path === "/subscriptions") {
    $done(json({ ok: true, subscriptions: store.subscriptions }));
  } else if (method === "GET" && subMatch) {
    const id = decU(subMatch[1]).trim(), s = store.subscriptions.find(x => x.id === id);
    $done(s ? json({ ok: true, subscription: { ...s, nodes: applyRules(s.raw_nodes || [], s.rules) } }) : json({ ok: false, error: "订阅不存在" }, 404));
  } else if (method === "DELETE" && subMatch) {
    const id = decU(subMatch[1]).trim();
    store.subscriptions = store.subscriptions.filter(x => x.id !== id); writeStore(store);
    $done(json({ ok: true, subscriptions: store.subscriptions }));
  } else if (method === "POST" && refreshMatch) {
    const id = decU(refreshMatch[1]).trim(), idx = store.subscriptions.findIndex(x => x.id === id);
    if (idx < 0) {
      $done(json({ ok: false, error: "订阅不存在" }, 404));
    } else {
      const s = store.subscriptions[idx];
      try {
        const fetched = await fetchSub(s.source_url);
        const updated = { id: s.id, share_url: s.share_url || (SUB_BASE + s.id), name: s.name, source_url: s.source_url, traffic_text: fetched.traffic_text || s.traffic_text || "", userinfo_header: fetched.userinfo_header || s.userinfo_header || "", rules: normRules(s.rules), raw_nodes: fetched.raw_nodes, updated_at: Date.now() };
        store.subscriptions[idx] = updated; writeStore(store);
        $done(json({ ok: true, subscription: { ...updated, nodes: applyRules(updated.raw_nodes, updated.rules) }, subscriptions: store.subscriptions }));
      } catch (err) {
        const label = String(s.name || "").trim() || STORE;
        const detail = `${label}：${errMsg(err)}`;
        $notification.post("请求失败", "", `${detail}\n返回旧的缓存节点`);
        $done(json({ ok: false, error: detail, fallback: "返回旧的缓存节点" }, 502));
      }
    }
  } else {
    let body = {}, badJson = false;
    if (method === "POST" && req.body) {
      try { body = typeof req.body === "string" ? JSON.parse(req.body) : req.body; } catch { badJson = true; }
    }
    if (badJson) {
      $done(json({ ok: false, error: "Invalid JSON" }, 400));
    } else if (method === "POST" && path === "/nodes/fetch") {
      const srcUrl = String(body.source_url || "").trim();
      try {
        const fetched = await fetchSub(srcUrl), nodes = applyRules(fetched.raw_nodes, body.rules), id = subId(srcUrl);
        $done(json({ ok: true, id, share_url: SUB_BASE + id, traffic_text: fetched.traffic_text, userinfo_header: fetched.userinfo_header, raw_count: fetched.raw_nodes.length, count: nodes.length, raw_nodes: fetched.raw_nodes, nodes }));
      } catch (err) {
        const label = String(body.name || "").trim() || "拉取订阅";
        const detail = `${label}：${errMsg(err)}`;
        $notification.post("请求失败", "", detail);
        $done(json({ ok: false, error: detail }, 502));
      }
    } else if (method === "POST" && path === "/nodes/preview") {
      $done(json({ ok: true, count: applyRules(body.raw_nodes || [], body.rules).length, nodes: applyRules(body.raw_nodes || [], body.rules) }));
    } else if (method === "POST" && path === "/subscriptions") {
      const name = String(body.name || "").trim() || "未命名订阅", sourceUrl = String(body.source_url || "").trim(), id = subId(sourceUrl), rules = normRules(body.rules), rawNodes = Array.isArray(body.raw_nodes) ? body.raw_nodes : [];
      const reqId = body.id ? String(body.id).trim() : "", byIdIdx = reqId ? store.subscriptions.findIndex(x => x.id === reqId) : -1;
      const prev = byIdIdx >= 0 ? store.subscriptions[byIdIdx] : store.subscriptions.find(x => x.id === id);
      const sid = byIdIdx >= 0 ? store.subscriptions[byIdIdx].id : (reqId || id);
      const item = { id: sid, share_url: SUB_BASE + sid, name, source_url: sourceUrl, traffic_text: String(body.traffic_text ?? prev?.traffic_text ?? ""), userinfo_header: String(body.userinfo_header ?? prev?.userinfo_header ?? ""), rules, raw_nodes: rawNodes, updated_at: Date.now() };
      if (byIdIdx >= 0) store.subscriptions[byIdIdx] = item;
      else { const i = store.subscriptions.findIndex(x => x.id === item.id); if (i >= 0) store.subscriptions[i] = item; else store.subscriptions.unshift(item); }
      const keepIdx = byIdIdx >= 0 ? byIdIdx : store.subscriptions.findIndex(y => y.id === item.id);
      store.subscriptions = store.subscriptions.filter((x, i) => x.id !== item.id || i === keepIdx);
      writeStore(store);
      $done(json({ ok: true, subscription: { ...item, nodes: applyRules(item.raw_nodes, item.rules) }, subscriptions: store.subscriptions }));
    } else if (method === "POST" && path === "/subscriptions/order") {
      const ids = Array.isArray(body.subscription_ids) ? body.subscription_ids.map(String) : [], map = new Map(store.subscriptions.map(s => [s.id, s])), next = [];
      for (const id of ids) { if (map.has(id)) { next.push(map.get(id)); map.delete(id); } }
      for (const s of store.subscriptions) { if (map.has(s.id)) next.push(s); }
      store.subscriptions = next; writeStore(store);
      $done(json({ ok: true, subscriptions: store.subscriptions }));
    } else {
      $done(json({ ok: false, error: "Not Found" }, 404));
    }
  }
}
