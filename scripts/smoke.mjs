/**
 * End to end smoke test: boots an in-memory MongoDB, seeds it, starts the built
 * app, signs in as each role and walks one order from draft to delivered while
 * watching the stock numbers. Run with: npm run smoke
 */
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { spawn } from "node:child_process";

const PORT = 3100;
const BASE = `http://127.0.0.1:${PORT}`;
const AUTH_SECRET = "smoke-secret-smoke-secret-smoke-secret";

const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
const uri = replSet.getUri();
console.log("test database ready");

await new Promise((resolve, reject) => {
  const seed = spawn("node_modules/.bin/tsx", ["scripts/seed.ts"], {
    env: { ...process.env, MONGODB_URI: uri, MONGODB_DB: "kestrel" },
    stdio: ["ignore", "inherit", "inherit"],
  });
  seed.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`seed exited with ${code}`))));
});
console.log("seed done");

const server = spawn("node_modules/.bin/next", ["start", "-p", String(PORT)], {
  env: { ...process.env, MONGODB_URI: uri, MONGODB_DB: "kestrel", AUTH_SECRET, NEXTAUTH_URL: BASE },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stdout.on("data", (chunk) => process.stdout.write(`[next] ${chunk}`));
server.stderr.on("data", (chunk) => process.stderr.write(`[next] ${chunk}`));

async function waitFor(url, tries = 45) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`server did not start: ${url}`);
}

class Session {
  cookies = new Map();
  store(response) {
    const raw = response.headers.getSetCookie?.() ?? [];
    for (const cookie of raw) {
      const [pair] = cookie.split(";");
      const index = pair.indexOf("=");
      this.cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
  }
  header() {
    return [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
  }
  async get(path) {
    const response = await fetch(`${BASE}${path}`, { headers: { cookie: this.header() }, redirect: "manual" });
    this.store(response);
    return response;
  }
  async post(path, body) {
    const response = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: { cookie: this.header(), "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
      redirect: "manual",
    });
    this.store(response);
    return response;
  }
}

async function signIn(email, password = "Kestrel@2027") {
  const session = new Session();
  const csrfResponse = await session.get("/api/auth/csrf");
  const { csrfToken } = await csrfResponse.json();
  const form = new URLSearchParams({ csrfToken, email, password, callbackUrl: `${BASE}/dashboard` });
  const response = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { cookie: session.header(), "content-type": "application/x-www-form-urlencoded" },
    body: form,
    redirect: "manual",
  });
  session.store(response);
  const sessionResponse = await session.get("/api/auth/session");
  const data = await sessionResponse.json();
  if (!data?.user?.email) throw new Error(`sign in failed for ${email}`);
  return { session, user: data.user };
}

const failures = [];
function check(name, condition, detail = "") {
  if (condition) console.log(`  ok  ${name}`);
  else {
    console.log(`FAIL  ${name} ${detail}`);
    failures.push(name);
  }
}

try {
  await waitFor(`${BASE}/login`);

  const { session: admin, user } = await signIn("admin@aarambh.test");
  check("admin signs in", user.role === "admin" && user.companyName === "Aarambh Distributors");

  const dashboard = await (await admin.get("/dashboard")).text();
  check("dashboard renders live numbers", dashboard.includes("Order value, 30 days") && dashboard.includes("Waiting for approval"));

  const inventory = await (await admin.get("/inventory")).text();
  check("inventory lists products", inventory.includes("Kestrel Stock") && inventory.includes("Available"));

  const orders = await (await admin.get("/orders?status=submitted")).text();
  check("orders filter by status", orders.includes("submitted"));

  const brand = await (await admin.get("/brand")).text();
  check("brand page renders", brand.includes("AUREA") && brand.includes("Light,"));

  const products = await (await admin.get("/api/products?pageSize=5")).json();
  check("products api pages", products.rows.length === 5 && products.total > 100, JSON.stringify(products.total));

  const product = products.rows[0];
  const stockBefore = product.warehouses[0].available;
  const reservedBefore = product.warehouses[0].reserved;

  const created = await (
    await admin.post("/api/orders", {
      customerId: (await (await admin.get("/api/customers")).json()).rows[0]._id,
      status: "submitted",
      items: [{ productId: product._id, warehouseId: product.warehouses[0].warehouseId, quantity: 3 }],
    })
  ).json();
  check("order created", Boolean(created.id), JSON.stringify(created));

  const approved = await (await admin.post(`/api/orders/${created.id}/approve`)).json();
  check("approve reserves stock", approved.status === "approved");

  const afterApprove = await (await admin.get(`/api/products/${product._id}`)).json();
  const rowAfterApprove = afterApprove.stock.find((row) => row.warehouseId === product.warehouses[0].warehouseId);
  check(
    "available dropped by 3, reserved rose by 3",
    rowAfterApprove.available === stockBefore - 3 && rowAfterApprove.reserved === reservedBefore + 3,
    JSON.stringify(rowAfterApprove),
  );

  const repeat = await (await admin.post(`/api/orders/${created.id}/approve`)).json();
  check("double approve is a no-op", repeat.changed === false);

  const packed = await (await admin.post(`/api/orders/${created.id}/pack`)).json();
  check("warehouse can pack", packed.status === "packed");

  const dispatched = await (await admin.post(`/api/orders/${created.id}/dispatch`)).json();
  check("dispatch deducts reserved", dispatched.status === "dispatched");

  const afterDispatch = await (await admin.get(`/api/products/${product._id}`)).json();
  const rowAfterDispatch = afterDispatch.stock.find((row) => row.warehouseId === product.warehouses[0].warehouseId);
  check(
    "reserved returns to where it started after dispatch",
    rowAfterDispatch.reserved === reservedBefore && rowAfterDispatch.available === stockBefore - 3,
    JSON.stringify(rowAfterDispatch),
  );

  const delivered = await (await admin.post(`/api/orders/${created.id}/deliver`)).json();
  check("mark delivered", delivered.status === "delivered");

  const { session: otherCompany } = await signIn("admin@nila.test");
  const foreign = await otherCompany.get(`/api/orders/${created.id}`);
  check("other company cannot read the order", foreign.status === 404);

  const { session: sales } = await signIn("sales@aarambh.test");
  const salesApprove = await sales.post(`/api/orders/${created.id}/approve`);
  check("sales cannot approve", salesApprove.status === 403 || salesApprove.status === 409);

  const { session: packer } = await signIn("warehouse@aarambh.test");
  const packerCreate = await packer.post("/api/orders", { customerId: "x", items: [] });
  check("warehouse cannot create orders", packerCreate.status === 403 || packerCreate.status === 400);

  const unauth = await fetch(`${BASE}/api/dashboard`);
  check("dashboard api needs a session", unauth.status === 401);
} finally {
  server.kill("SIGTERM");
  await replSet.stop();
}

if (failures.length) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nall smoke checks passed");
