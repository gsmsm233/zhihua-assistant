// Offline only: transpile the admin module and render with inert hook/JSX mocks.
// Run: node src/admin/check-admin-quota.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
const require = createRequire(import.meta.url);
function load(name, imports) {
  const source = readFileSync(new URL(name, import.meta.url), "utf8");
  const result = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 }, reportDiagnostics: true });
  assert.equal(result.diagnostics?.length, 0);
  const module = { exports: {} };
  new Function("require", "module", "exports", result.outputText)(imports, module, module.exports);
  return module.exports;
}
const helper = load("./adminQuota.ts", require);
for (const quota of [0, 1, 3, 5000, 500000, 500001, 2000000, 123456789, 1_000_000_000]) {
  assert.equal(helper.usdToQuota(helper.quotaToUsd(quota)), quota);
}
for (const bad of ["", " ", "-1", "NaN", "Infinity", "1e999", "90071992547409910000", "2000.000002", "2000.0000001"]) {
  assert.throws(() => helper.usdToQuota(bad));
}
assert.deepEqual(helper.dailyQuotaPatch(true, "0", false, false), { vipDailyQuota: 0 });
assert.deepEqual(helper.dailyQuotaPatch(true, "", true, false), { vipDailyQuota: null });
assert.deepEqual(helper.dailyQuotaPatch(false, "1.000002", false, true), { dailyQuota: 500001, resetUsage: true });
assert.deepEqual(helper.dailyQuotaPatch(false, "", true, false), { dailyQuota: null });
assert.equal(helper.isVipActive({ vip: true, vipExpiresAt: 101 }, 100), true);
assert.equal(helper.isVipActive({ vip: true, vipExpiresAt: 100 }, 100), false);
assert.equal(helper.isVipActive({ vip: true, vipExpiresAt: 0 }, 100), false);
assert.equal(helper.isVipActive({ vip: false, vipExpiresAt: 101 }, 100), false);
assert.match(helper.formatVipExpiry(Date.UTC(2026, 0, 1)), /2026.*01.*01.*08:00:00/);

let slots = [], cursor = 0;
const react = {
  useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial; return [slots[i], value => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }]; },
  useRef(initial) { const i = cursor++; return slots[i] ??= { current: initial }; },
  useEffect() {}, useCallback(fn) { return fn; }, useMemo(fn) { return fn(); },
};
const storage = new Map();
globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
globalThis.window = { confirm: () => true };
const account = { id: "mock-member", email: "mock@example.invalid", name: "离线成员", role: "user", status: "active", vip: false, vipExpiresAt: 0, dailyQuota: 500000, quotaTotal: 500000, quotaUsed: 100000, quotaRemaining: 400000, lastLoginAt: 0 };
const stats = { teamName: "离线团队", registrationOpen: true, signupQuota: 500000, dailyQuota: 500000, vipDailyQuota: 1000000, defaultModel: "unchanged", newapiBaseUrl: "mock", signupCode: "", accounts: 1, active: 1, totalQuota: 500000, totalUsed: 100000, totalRemaining: 400000, newapiDb: true };
let requests = [], failure = false;
globalThis.fetch = async (path, options) => {
  requests.push({ path, ...options, json: options.body ? JSON.parse(options.body) : undefined });
  if (failure) return { ok: false, status: 409, text: async () => JSON.stringify({ error: { message: "离线冲突，请刷新" } }) };
  const data = path === "/api/admin/stats" ? stats : path === "/api/admin/accounts" ? { accounts: [account] } : path === "/api/pricing" ? { models: [] } : {};
  return { ok: true, status: 200, text: async () => JSON.stringify(data) };
};
const jsx = (type, props) => ({ type, props: props ?? {} });
const modules = {
  react, "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
  "lucide-react": new Proxy({}, { get: (_, key) => key }),
  "./adminQuota": helper, "../lib/quota": { formatQuota: q => `$${q / 500000}`, quotaPercent: (r, t) => t ? r / t * 100 : 0 },
  "../lib/models": { DEFAULT_MODEL: "unchanged", MODEL_OPTIONS: [] },
  "../lib/client-crypto": { clientVersionHeaders: () => ({}), signRequest: () => ({}) },
  "../lib/version": { CLIENT_VERSION: "offline" },
};
const { AdminApp } = load("./AdminApp.tsx", name => { assert.ok(name in modules, `Unexpected import ${name}`); return modules[name]; });
const render = () => { cursor = 0; return AdminApp(); };
const children = node => Array.isArray(node) ? node.flatMap(children) : node && typeof node === "object" ? [node, ...children(node.props.children)] : [];
const text = node => Array.isArray(node) ? node.map(text).join("") : node && typeof node === "object" ? text(node.props.children) : node == null ? "" : String(node);
const button = (tree, label) => { const found = children(tree).find(n => n.type === "button" && text(n) === label); assert.ok(found, `Missing button: ${label}`); return found; };
render(); slots[1] = { email: "admin@example.invalid", role: "admin" }; slots[3] = false; slots[10] = stats; slots[11] = [account];
let tree = render();
assert.doesNotMatch(text(tree), /不限额|不限量|无限/);
assert.equal(requests.length, 0, "render must not mutate");
button(tree, "开通30天").props.onClick(); tree = render();
assert.equal(requests.length, 0, "opening confirmation must not mutate");
const confirm = button(tree, "确认开通30天");
confirm.props.onClick(); confirm.props.onClick();
assert.deepEqual(requests.filter(r => r.method === "PATCH").map(r => r.json), [{ vipAction: "grant30", vipExpectedExpiresAt: 0 }]);
await new Promise(resolve => setImmediate(resolve));
assert.equal(slots[16], null, "successful mutation closes modal");
for (const [action, label] of [["extend30", "续期30天"], ["revoke", "取消VIP"]]) {
  const vipAccount = { ...account, vip: true, vipExpiresAt: 1_900_000_000_000 };
  requests = []; slots[16] = { type: "vip", account: vipAccount, action }; tree = render(); button(tree, `确认${label}`).props.onClick(); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(requests.find(r => r.method === "PATCH").json, { vipAction: action, vipExpectedExpiresAt: vipAccount.vipExpiresAt });
}
requests = []; slots[16] = { type: "quota", account, usd: "0", vip: true, followDefault: false, reset: false }; tree = render(); button(tree, "确认保存").props.onClick(); await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(requests.find(r => r.method === "PATCH").json, { vipDailyQuota: 0 });
requests = []; slots[16] = { type: "quota", account, usd: "", vip: true, followDefault: true, reset: true }; tree = render(); button(tree, "确认保存").props.onClick(); await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(requests.find(r => r.method === "PATCH").json, { vipDailyQuota: null, resetUsage: true });
requests = []; slots[14] = { ...slots[14], dailyUsd: "0", vipDailyUsd: "1.000002" }; tree = render(); button(tree, "保存团队设置").props.onClick(); await new Promise(resolve => setImmediate(resolve));
const settingsRequest = requests.find(r => r.path === "/api/admin/settings");
assert.equal(settingsRequest.json.dailyQuota, 0);
assert.equal(settingsRequest.json.vipDailyQuota, 500001);
assert.equal(settingsRequest.json.defaultModel, "unchanged");
assert.equal("signupQuota" in settingsRequest.json, false);
window.confirm = () => false; requests = []; tree = render(); button(tree, "保存团队设置").props.onClick(); await new Promise(resolve => setImmediate(resolve));
assert.equal(requests.length, 0, "declining settings confirmation must not write");
window.confirm = () => true;
failure = true; requests = []; slots[16] = { type: "vip", account, action: "grant30" }; tree = render(); button(tree, "确认开通30天").props.onClick(); await new Promise(resolve => setImmediate(resolve));
assert.equal(slots[16].type, "vip", "failed mutation keeps dialog");
assert.match(text(render()), /离线冲突，请刷新/);
assert.equal(slots[17], false, "failure unlocks retry");
assert.match(text(render()), /关闭此窗口并刷新成员列表/);
const noticeBeforeRetry = slots[6];
requests = []; tree = render(); button(tree, "确认开通30天").props.onClick(); await new Promise(resolve => setImmediate(resolve));
assert.equal(slots[16].type, "vip", "409 retry must not close or silently succeed");
assert.equal(slots[6], noticeBeforeRetry, "409 must not emit a success notice");
assert.deepEqual(requests.find(r => r.method === "PATCH").json, { vipAction: "grant30", vipExpectedExpiresAt: 0 });
failure = false; requests = []; slots[16] = { type: "quota", account, usd: "2000.000002", vip: true, followDefault: false, reset: false }; tree = render(); button(tree, "确认保存").props.onClick(); await new Promise(resolve => setImmediate(resolve));
assert.equal(requests.length, 0, "over-limit personal quota must be rejected before fetch");
assert.match(text(render()), /\$2000/);
requests = []; slots[16] = null; slots[14] = { ...slots[14], vipDailyUsd: "2001" }; tree = render(); button(tree, "保存团队设置").props.onClick(); await new Promise(resolve => setImmediate(resolve));
assert.equal(requests.length, 0, "over-limit default quota must be rejected before fetch");
console.log("PASS: admin precision, zero/default/reset payloads, expiry, mocked VIP confirmations, duplicate-submit lock and error retention. No real API called.");
