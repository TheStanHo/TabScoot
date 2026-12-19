import { test } from "node:test";
import assert from "node:assert/strict";

// Opt in explicitly. The regular suite runs against the local checkout only.
for (const path of ["/", "/privacy.html", "/index.html", "/?utm_source=redirect-test"]) {
  test("Public HTTP redirects directly to HTTPS for " + path, async () => {
    const options = { redirect: "manual", signal: AbortSignal.timeout(15000) };
    const url = new URL(path, "https://tabscoot.stanho.dev");
    const response = await fetch("http://" + url.host + path, options);
    await response.body?.cancel();
    assert.ok([301, 308].includes(response.status), "Unexpected HTTP status " + response.status);
    assert.equal(response.headers.get("location"), url.href);
    const destination = await fetch(url, options);
    await destination.body?.cancel();
    assert.equal(destination.status, 200);
  });
}
