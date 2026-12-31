import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { findFreePort, parsePort } from "../bin/port.mjs";

test("port must be a whole number from 1 to 65535", () => {
  assert.equal(parsePort("3000"), 3000);
  for (const value of ["3000abc", "0", "65536", "-1", "1.5", "", "0x10"]) {
    assert.equal(parsePort(value), null, value);
  }
});

test("CLI refuses an invalid port", () => {
  const result = spawnSync(process.execPath, [path.join("bin", "mcp-portal.mjs"), "--port", "3000abc"], {
    encoding: "utf8",
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Invalid --port/);
});

test("a busy port moves to the next one", async (t) => {
  const busy = createServer();
  await new Promise((resolve) => busy.listen(0, "127.0.0.1", resolve));
  t.after(() => busy.close());

  assert.ok((await findFreePort(busy.address().port, "127.0.0.1")) > busy.address().port);
});

test("errors other than a busy port are not retried", async () => {
  // TEST-NET-1 is not assigned to this machine, so binding fails with EADDRNOTAVAIL.
  await assert.rejects(findFreePort(3000, "192.0.2.1"), { code: "EADDRNOTAVAIL" });
});
