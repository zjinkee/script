const STORE_KEY = "Node-Hub";
const CLIENT_UA = "Shadowrocket/3218 CFNetwork/3860.600.12 Darwin/25.5.0 iPhone18.1";

const REGION_RULES = [
  { name: "香港", zh: ["香港"], codes: ["HK"], flag: "🇭🇰" },
  { name: "台湾", zh: ["台湾"], codes: ["TW"], flag: " " },
  { name: "日本", zh: ["日本"], codes: ["JP"], flag: "🇯🇵" },
  { name: "新加坡", zh: ["新加坡"], codes: ["SG"], flag: "🇸🇬" },
  { name: "韩国", zh: ["韩国"], codes: ["KR"], flag: "🇰🇷" },
  { name: "美国", zh: ["美国"], codes: ["US"], flag: "🇺🇸" },
  { name: "英国", zh: ["英国"], codes: ["UK", "GB"], flag: "🇬🇧" },
  { name: "德国", zh: ["德国"], codes: ["DE"], flag: "🇩🇪" },
  { name: "法国", zh: ["法国"], codes: ["FR"], flag: "🇫🇷" },
  { name: "加拿大", zh: ["加拿大"], codes: ["CA"], flag: "🇨🇦" },
  { name: "澳大利亚", zh: ["澳大利亚"], codes: ["AU"], flag: "🇦🇺" },
  { name: "俄罗斯", zh: ["俄罗斯"], codes: ["RU"], flag: "🇷🇺" },
  { name: "印度", zh: ["印度"], codes: ["IN"], flag: "🇮🇳" },
  { name: "马来西亚", zh: ["马来西亚"], codes: ["MY"], flag: "🇲🇾" },
  { name: "泰国", zh: ["泰国"], codes: ["TH"], flag: "🇹🇭" },
  { name: "越南", zh: ["越南"], codes: ["VN"], flag: "🇻🇳" },
  { name: "菲律宾", zh: ["菲律宾"], codes: ["PH"], flag: "🇵🇭" },
  { name: "土耳其", zh: ["土耳其"], codes: ["TR"], flag: "🇹🇷" },
  { name: "阿根廷", zh: ["阿根廷"], codes: ["AR"], flag: "🇦🇷" },
  { name: "巴西", zh: ["巴西"], codes: ["BR"], flag: "🇧🇷" }
];

const NON_NODE_RE = /(到期|过期|官网|网站|续费|套餐|流量|公告|客服|邀请)/i;
const FLAG_EMOJI_RE = /[\u{1F1E6}-\u{1F1FF}]{2}/u;

function defaultSettings() {
  return {
    theme: "default",
    fontScale: 100,
    fontWeight: "normal",
    fontFamily: "system"
  };
}

function normalizeSettings(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  const validThemes = ["default", "seasalt", "oat", "sage"];
  const validWeights = ["light", "normal", "bold"];
  const validFamilies = ["system", "sans", "serif", "mono"];
  const scaleNum = Number(s.fontScale);
  const fontScale = Number.isFinite(scaleNum) ? Math.min(130, Math.max(80, Math.round(scaleNum))) : 100;
  return {
    theme: validThemes.includes(s.theme) ? s.theme : "default",
    fontScale,
    fontWeight: validWeights.includes(s.fontWeight) ? s.fontWeight : "normal",
    fontFamily: validFamilies.includes(s.fontFamily) ? s.fontFamily : "system"
  };
}

function statusTextOf(status) {
  const map = { 200: "OK", 400: "Bad Request", 404: "Not Found", 500: "Internal Server Error", 502: "Bad Gateway" };
  return map[status] || "OK";
}

function stashRespond(status, headers, body) {
  const code = Number(status) || 200;
  $done({
    response: {
      status: code,
      headers: Object.assign({ "Cache-Control": "no-store" }, headers || {}),
      body: String(body ?? "")
    }
  });
}

function sendJson(data, status = 200) {
  stashRespond(
    status,
    { "Content-Type": "application/json; charset=utf-8" },
    JSON.stringify(data, null, 2)
  );
}

function sendText(text, status = 200, extraHeaders = {}) {
  const method = String(($request && $request.method) || "GET").toUpperCase();
  stashRespond(
    status,
    Object.assign({ "Content-Type": "text/plain; charset=utf-8" }, extraHeaders),
    method === "HEAD" ? "" : String(text ?? "")
  );
}

function formatFetchError(err) {
  const text = String(typeof err === "string" ? err : ((err && (err.message || err.code)) || ""));
  const codeMatch = text.match(/\b([45]\d{2})\b/);
  if (codeMatch) return "请求失败 (状态码: " + codeMatch[1] + ")";
  const low = text.toLowerCase();
  if (/timeout|timed out|aborted/.test(low)) return "请求超时";
  if (/dns|enotfound|getaddrinfo|resolve/.test(low)) return "域名解析失败";
  if (/refused|econnrefused/.test(low)) return "连接被拒绝";
  if (/reset|econnreset/.test(low)) return "网络连接断开";
  if (/unreachable|enetunreach|ehostunreach/.test(low)) return "网络不可达";
  if (/tls|ssl|cert/.test(low)) return "证书校验失败";
  return "请求失败";
}

function buildSubId12(rawUrl) {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz", src = String(rawUrl || "").trim();
  let s1 = 0x811c9dc5, s2 = 0x9e3779b9;
  for (let i = 0; i < src.length; i++) {
    const c = src.charCodeAt(i);
    s1 = Math.imul((s1 ^ c) >>> 0, 0x01000193) >>> 0;
    s2 = Math.imul((s2 + (c << (i % 8))) >>> 0, 0x85ebca6b) >>> 0;
  }
  let code = "", mix = (s1 ^ s2) >>> 0;
  for (let i = 0; i < 12; i++) {
    mix = Math.imul((mix ^ (i * 0x27d4eb2d + s1)) >>> 0, 0xc2b2ae35) >>> 0;
    code += alphabet[mix % alphabet.length];
    mix = ((mix >>> 7) | (mix << 25)) >>> 0;
  }
  return code;
}

function normalizeRules(rules) {
  const r = rules && typeof rules === "object" ? rules : {};
  const sort = typeof r.sort === "string" ? r.sort : (Array.isArray(r.sort) ? r.sort.map(String).filter(Boolean).join(">") : "");
  const tidyObj = r.tidy && typeof r.tidy === "object" ? r.tidy : {};
  return {
    keep: Array.isArray(r.keep) ? r.keep.map(String) : [],
    exclude: Array.isArray(r.exclude) ? r.exclude.map(String) : [],
    delname: Array.isArray(r.delname) ? r.delname.map(String) : [],
    rename: Array.isArray(r.rename) ? r.rename.map(p => ({ old: String((p && p.old) ?? ""), new: String((p && p.new) ?? "") })) : [],
    sort,
    tidy: Boolean(typeof r.tidy === "object" ? tidyObj.on : r.tidy),
    keepFlag: Boolean(typeof r.keepFlag === "boolean" ? r.keepFlag : tidyObj.keepFlag)
  };
}

function getStorage() {
  let raw = typeof $persistentStore !== "undefined" && typeof $persistentStore.read === "function"
    ? $persistentStore.read(STORE_KEY)
    : null;
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch (_) { raw = null; }
  }
  if (!raw || typeof raw !== "object" || !raw.groups || typeof raw.groups !== "object") {
    const initData = { version: 1, groups: {}, settings: defaultSettings() };
    putStorage(initData);
    return initData;
  }
  raw.settings = normalizeSettings(raw.settings);
  return raw;
}

function putStorage(data) {
  const groups = (data && data.groups) || {}, cleanGroups = {};
  for (const id of Object.keys(groups)) {
    const g = groups[id];
    if (!g || typeof g !== "object") continue;
    cleanGroups[id] = {
      id: String(g.id || id),
      remark: String(g.remark || id),
      url: String(g.url || ""),
      subUrl: String(g.subUrl || ("https://node.hub/sub/" + id)),
      rules: normalizeRules(g.rules),
      updatedAt: Number(g.updatedAt) || Date.now()
    };
  }
  const payload = { version: 1, groups: cleanGroups, settings: normalizeSettings(data && data.settings) };
  const formatted = JSON.stringify(payload, null, 2);
  if (typeof $persistentStore !== "undefined" && typeof $persistentStore.write === "function") {
    $persistentStore.write(formatted, STORE_KEY);
  }
}

function reorderGroupsMap(groups, order) {
  const src = groups && typeof groups === "object" ? groups : {};
  const ordered = {};
  if (Array.isArray(order)) {
    for (const rawId of order) {
      const id = String(rawId || "").trim();
      if (id && Object.prototype.hasOwnProperty.call(src, id) && !Object.prototype.hasOwnProperty.call(ordered, id)) {
        ordered[id] = src[id];
      }
    }
  }
  for (const id of Object.keys(src)) {
    if (!Object.prototype.hasOwnProperty.call(ordered, id)) {
      ordered[id] = src[id];
    }
  }
  return ordered;
}

function decodeB64Text(input) {
  const cleaned = String(input || "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!cleaned) return "";
  const b64 = cleaned + (cleaned.length % 4 === 0 ? "" : "=".repeat(4 - (cleaned.length % 4)));
  if (typeof atob === "function") {
    const bin = atob(b64), arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: false }).decode(arr);
  }
  return Buffer.from(b64, "base64").toString("utf8");
}

function encodeB64Text(plain) {
  const text = String(plain || "");
  if (typeof btoa === "function") {
    const bytes = new TextEncoder().encode(text);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  return Buffer.from(text, "utf8").toString("base64");
}

function fmtNum(n) { return String(Number(Number(n).toFixed(2))); }

function parseExpireSeconds(rawExp) {
  const clean = String(rawExp || "").trim();
  if (!clean || /长期|无限|永久|never/i.test(clean)) return 0;
  const norm = clean.replace(/年|月|\./g, "-").replace(/日/g, " ").replace(/\//g, "-").trim();
  let dt = new Date(norm);
  if (Number.isNaN(dt.getTime()) && /^\d{4}-\d{1,2}-\d{1,2}$/.test(norm)) dt = new Date(norm + "T23:59:59");
  return Number.isNaN(dt.getTime()) ? 0 : Math.floor(dt.getTime() / 1000);
}

function parseStatusLine(line) {
  const scaleMap = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4, PB: 1024 ** 5 };
  const parseSize = str => {
    const m = String(str || "").trim().match(/^([\d.]+)\s*([TGMKPB]?B)$/i);
    if (!m) return null;
    const val = parseFloat(m[1]);
    if (!Number.isFinite(val)) return null;
    const unit = m[2].toUpperCase();
    return { val, unit, bytes: Math.round(val * (scaleMap[unit] || 1)) };
  };
  const upItem = parseSize((line.match(/↑\s*[:：]?\s*([\d.]+\s*[TGMKPB]?B)/i) || [])[1]);
  const downItem = parseSize((line.match(/↓\s*[:：]?\s*([\d.]+\s*[TGMKPB]?B)/i) || [])[1]);
  const totItem = parseSize((line.match(/TOT\s*[:：]?\s*([\d.]+\s*[TGMKPB]?B)/i) || [])[1]);
  const expireText = ((line.match(/Expires?\s*[:：]\s*(.+?)(?=\s*(?:💡|\||$))/i) || [])[1] || "").trim();
  const unit = (totItem && totItem.unit) || (upItem && upItem.unit) || (downItem && downItem.unit) || "GB";
  const upBytes = upItem ? upItem.bytes : 0, downBytes = downItem ? downItem.bytes : 0, totBytes = totItem ? totItem.bytes : 0;
  const usedInUnit = (upBytes + downBytes) / (scaleMap[unit] || scaleMap.GB);
  const totalText = totItem ? (fmtNum(totItem.val) + totItem.unit) : "";
  const remText = totItem ? (fmtNum(Math.max(0, totItem.val - usedInUnit)) + totItem.unit) : "";
  const ratio = totItem && totItem.val > 0 ? Math.min(1, Math.max(0, usedInUnit / totItem.val)) : null;
  const parts = [];
  if (totalText) parts.push("总计 " + totalText);
  if (remText) parts.push("剩余 " + remText);
  if (!totalText && !remText && (upItem || downItem)) parts.push("已用 " + fmtNum(usedInUnit) + unit);
  if (expireText) parts.push(expireText);
  return { text: parts.join(" · "), ratio, userinfo: `upload=${upBytes}; download=${downBytes}; total=${totBytes}; expire=${parseExpireSeconds(expireText)}` };
}

function extractUserinfoFromHeaders(headers) {
  if (!headers) return "";
  if (typeof headers.get === "function") return String(headers.get("subscription-userinfo") || "").trim();
  if (typeof headers === "object") {
    for (const k of Object.keys(headers)) {
      if (String(k).toLowerCase() === "subscription-userinfo") return String(headers[k] || "").trim();
    }
  }
  return "";
}

function parseShadowrocketSub(rawBody) {
  let content = String(rawBody || "").trim();
  if (!content) return { nodes: [], traffic: null };
  if (!content.includes("://") && !/STATUS=/i.test(content)) {
    const decoded = decodeB64Text(content);
    if (decoded) content = decoded.trim();
  }
  const list = [];
  let traffic = null;
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^STATUS=/i.test(line)) { traffic = parseStatusLine(line); continue; }
    if (line.startsWith("#") || !line.includes("://")) continue;
    const protoMatch = line.match(/^([a-zA-Z0-9+.-]+):\/\//), hashPos = line.indexOf("#");
    let title = "";
    if (hashPos >= 0) {
      const frag = line.slice(hashPos + 1).trim();
      try { title = decodeURIComponent(frag); } catch (_) { title = frag; }
    }
    const nodeName = title || ("节点" + formatIndex02(list.length + 1));
    if (NON_NODE_RE.test(nodeName)) continue;
    list.push({ id: "n_" + (list.length + 1), name: nodeName, protocol: protoMatch ? protoMatch[1].toUpperCase() : "NODE", raw: line });
  }
  return { nodes: list, traffic };
}

function safeRegex(pattern) {
  const pat = String(pattern || "").trim();
  if (!pat) return null;
  try { return new RegExp(pat); } catch (_) { return null; }
}

function matchRegionRule(name) {
  const raw = String(name || "");
  for (const item of REGION_RULES) {
    for (const z of item.zh) {
      if (raw.includes(z)) return item;
    }
  }
  const upper = raw.toUpperCase();
  for (const item of REGION_RULES) {
    for (const code of item.codes) {
      const re = new RegExp(`(?:^|[^A-Z0-9])${code}(?:[^A-Z0-9]|$)`);
      if (re.test(upper)) return item;
    }
  }
  return null;
}

function hasOriginalFlag(name) {
  return FLAG_EMOJI_RE.test(String(name || ""));
}

function extractFlagEmoji(name, fallbackRule) {
  const raw = String(name || "");
  const m = raw.match(FLAG_EMOJI_RE);
  if (m) return m[0];
  return (fallbackRule && fallbackRule.flag) || "";
}

function formatIndex02(num) {
  return String(num).padStart(2, "0");
}

function renameNodeRaw(node, nextName, extraMeta) {
  const idx = node.raw.indexOf("#");
  const nextRaw = idx >= 0 ? node.raw.slice(0, idx + 1) + encodeURIComponent(nextName) : (node.raw ? node.raw + "#" + encodeURIComponent(nextName) : nextName);
  return Object.assign({ id: node.id, name: nextName, protocol: node.protocol, raw: nextRaw }, extraMeta || {});
}

function composeTidyName(region, index02, flagEmoji, keepFlag, hadFlag) {
  const shouldShowFlag = keepFlag ? (hadFlag ? Boolean(flagEmoji) : true) : false;
  const prefix = shouldShowFlag && flagEmoji ? flagEmoji : "";
  return `${prefix}${region}${index02}`;
}

function renumberTidyNodes(nodes, keepFlag) {
  const counts = {};
  return nodes.map(n => {
    const rawName = String(n.name || "");
    const hadFlag = typeof n._hadFlag === "boolean" ? n._hadFlag : hasOriginalFlag(rawName);
    const baseMatch = rawName.match(/^(?:[\u{1F1E6}-\u{1F1FF}]{2})?(.+?)\d{2,}$/u);
    const rule = n._regionName ? REGION_RULES.find(x => x.name === n._regionName) || matchRegionRule(rawName) : matchRegionRule(rawName);
    const region = n._regionName || (baseMatch ? baseMatch[1].trim() : (rule ? rule.name : ""));
    if (!region) return n;
    const flagEmoji = n._flagEmoji || extractFlagEmoji(rawName, rule);
    counts[region] = (counts[region] || 0) + 1;
    return renameNodeRaw(n, composeTidyName(region, formatIndex02(counts[region]), flagEmoji, keepFlag, hadFlag), { _hadFlag: hadFlag, _regionName: region, _flagEmoji: flagEmoji });
  });
}

function tidyNodes(nodes, keepFlag) {
  const groups = new Map(), unmatched = [];
  for (const n of nodes) {
    const rule = matchRegionRule(n.name);
    if (rule) {
      const hadFlag = hasOriginalFlag(n.name);
      const flagEmoji = extractFlagEmoji(n.name, rule);
      if (!groups.has(rule.name)) groups.set(rule.name, []);
      groups.get(rule.name).push({ node: n, hadFlag, flagEmoji });
    } else {
      unmatched.push(n);
    }
  }
  const matchedOrdered = [];
  for (const [region, list] of groups.entries()) {
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      matchedOrdered.push(renameNodeRaw(item.node, composeTidyName(region, formatIndex02(i + 1), item.flagEmoji, keepFlag, item.hadFlag), { _hadFlag: item.hadFlag, _regionName: region, _flagEmoji: item.flagEmoji }));
    }
  }
  return matchedOrdered.concat(unmatched);
}

function stripInternalMeta(nodes) {
  return nodes.map(n => ({ id: n.id, name: n.name, protocol: n.protocol, raw: n.raw }));
}

function applyNodeFilterAndRename(nodes, rules) {
  let current = Array.isArray(nodes) ? nodes.map(n => ({ id: n.id, name: String(n.name || ""), protocol: String(n.protocol || ""), raw: String(n.raw || "") })).filter(n => n.name && !NON_NODE_RE.test(n.name)) : [];
  const r = normalizeRules(rules);
  const keepList = r.keep.map(safeRegex).filter(Boolean);
  if (keepList.length) current = current.filter(n => keepList.some(re => re.test(n.name)));
  const excludeList = r.exclude.map(safeRegex).filter(Boolean);
  if (excludeList.length) current = current.filter(n => !excludeList.some(re => re.test(n.name)));
  const delList = r.delname.map(safeRegex).filter(Boolean);
  if (delList.length) {
    current = current.map(n => {
      let nextName = n.name;
      for (const re of delList) nextName = nextName.replace(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"), "");
      return { ...n, name: nextName };
    });
  }
  for (const pair of r.rename) {
    const matchRe = safeRegex(pair && pair.old);
    if (!matchRe) continue;
    const repl = String((pair && pair.new) ?? ""), gRe = new RegExp(matchRe.source, matchRe.flags.includes("g") ? matchRe.flags : matchRe.flags + "g");
    current = current.map(n => ({ ...n, name: n.name.replace(gRe, repl) }));
  }
  current = current.map(n => renameNodeRaw(n, n.name.trim())).filter(n => n.name.length > 0 && !NON_NODE_RE.test(n.name));

  if (r.tidy && current.length > 0) {
    current = tidyNodes(current, r.keepFlag);
  }

  const orderKeys = String(r.sort || "").split(">").map(k => k.trim()).filter(Boolean);
  if (orderKeys.length > 0 && current.length > 1) {
    const matched = [], rest = current.slice();
    for (const key of orderKeys) {
      for (let i = rest.length - 1; i >= 0; i--) {
        if (rest[i].name.includes(key)) { matched.push(rest[i]); rest.splice(i, 1); }
      }
    }
    current = matched.concat(rest);
    if (r.tidy) current = renumberTidyNodes(current, r.keepFlag);
  }
  return stripInternalMeta(current);
}

function parseJsonBody() {
  const raw = ($request && $request.body) || "";
  if (typeof raw === "object" && raw !== null) return raw;
  try { return JSON.parse(String(raw || "{}")); } catch (_) { return {}; }
}

function httpGetAsync(url, options) {
  return new Promise((resolve, reject) => {
    const opts = Object.assign({ url }, options || {});
    $httpClient.get(opts, (error, response, data) => {
      if (error) return reject(error);
      const status = Number((response && (response.status ?? response.statusCode)) || 200);
      resolve({
        status,
        headers: (response && response.headers) || {},
        text: async () => String(data ?? "")
      });
    });
  });
}

(async () => {
  const req = typeof $request !== "undefined" ? $request : null;
  if (!req || !req.url) return $done({});

  const parsedUrl = new URL(req.url);
  if (parsedUrl.hostname !== "node.hub") return $done({});

  const path = parsedUrl.pathname.replace(/\/+$/, "") || "/";
  const method = String(req.method || "GET").toUpperCase();

  if (method === "POST" && path === "/api/init") {
    return sendJson({ ok: true, config: getStorage() });
  }

  if (method === "POST" && path === "/api/fetch") {
    const body = parseJsonBody();
    const subUrl = String(body.url || "").trim();
    if (!subUrl) return sendJson({ ok: false, error: "订阅地址不能为空" }, 400);
    try {
      const res = await httpGetAsync(subUrl, { headers: { "User-Agent": CLIENT_UA }, timeout: 15 });
      if (res.status >= 400) return sendJson({ ok: false, error: "请求失败 (状态码: " + res.status + ")" }, 502);
      const { nodes, traffic } = parseShadowrocketSub(await res.text());
      return sendJson({ ok: true, nodes, previewNodes: applyNodeFilterAndRename(nodes, body.rules), traffic });
    } catch (err) {
      return sendJson({ ok: false, error: formatFetchError(err) }, 500);
    }
  }

  if (method === "POST" && path === "/api/preview") {
    const body = parseJsonBody();
    return sendJson({ ok: true, previewNodes: applyNodeFilterAndRename(Array.isArray(body.nodes) ? body.nodes : [], body.rules) });
  }

  if (method === "POST" && path === "/api/save") {
    const body = parseJsonBody();
    const subUrl = String(body.url || "").trim();
    if (!subUrl) return sendJson({ ok: false, error: "订阅地址不能为空" }, 400);
    const store = getStorage(), id = buildSubId12(subUrl), prevId = String(body.prevId || "").trim();
    const existingGroup = prevId && store.groups[prevId] ? store.groups[prevId] : store.groups[id];
    const group = {
      id,
      remark: String(body.remark || "").trim() || id,
      url: subUrl,
      subUrl: "https://node.hub/sub/" + id,
      rules: normalizeRules(body.rules),
      updatedAt: Date.now()
    };
    const nextGroups = {};
    for (const k of Object.keys(store.groups)) {
      if (k === prevId || k === id) {
        nextGroups[id] = group;
      } else {
        nextGroups[k] = store.groups[k];
      }
    }
    if (!nextGroups[id]) nextGroups[id] = group;
    store.groups = Array.isArray(body.order) && body.order.length ? reorderGroupsMap(nextGroups, body.order.map(x => x === prevId ? id : x)) : nextGroups;
    putStorage(store);
    return sendJson({ ok: true, group: store.groups[id] || existingGroup, config: store });
  }

  if (method === "POST" && path === "/api/reorder") {
    const body = parseJsonBody();
    const store = getStorage();
    store.groups = reorderGroupsMap(store.groups, body.order);
    putStorage(store);
    return sendJson({ ok: true, config: store });
  }

  if (method === "POST" && path === "/api/settings") {
    const body = parseJsonBody();
    const store = getStorage();
    store.settings = normalizeSettings(Object.assign({}, store.settings, body.settings || body));
    putStorage(store);
    return sendJson({ ok: true, settings: store.settings, config: store });
  }

  if (method === "POST" && path === "/api/delete") {
    const body = parseJsonBody();
    const id = String(body.id || "").trim(), store = getStorage();
    if (id && store.groups[id]) { delete store.groups[id]; putStorage(store); }
    return sendJson({ ok: true, config: store });
  }

  const subMatch = path.match(/^\/sub\/([0-9A-Za-z]{12})$/);
  if (subMatch && (method === "GET" || method === "HEAD")) {
    const group = getStorage().groups[subMatch[1]];
    if (!group) return sendText("Subscription not found", 404);
    let baseNodes = [], traffic = null, userinfoHeader = "";
    try {
      const res = await httpGetAsync(group.url, { headers: { "User-Agent": CLIENT_UA }, timeout: 15 });
      if (res.status < 400) {
        userinfoHeader = extractUserinfoFromHeaders(res.headers);
        const parsed = parseShadowrocketSub(await res.text());
        baseNodes = parsed.nodes;
        traffic = parsed.traffic;
      }
    } catch (_) {}
    if (!userinfoHeader && traffic && traffic.userinfo) userinfoHeader = traffic.userinfo;
    const rawLines = applyNodeFilterAndRename(baseNodes, group.rules).map(n => n.raw).filter(Boolean).join("\n");
    return sendText(encodeB64Text(rawLines), 200, userinfoHeader ? { "subscription-userinfo": userinfoHeader } : {});
  }

  return $done({});
})().catch(() => $done({}));
