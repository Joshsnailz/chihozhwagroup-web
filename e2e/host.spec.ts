import { expect, test } from "@playwright/test";
import http from "node:http";

// The app answers only to its own loopback names. A request with any other
// Host (as a page on a rebinding name would send) gets 421, on pages and on
// /api/*, which is forwarded to the back end.

const PORT = Number(process.env.E2E_PORT ?? 3107);

function statusFor(path: string, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port: PORT, path, method: "GET", headers: { Host: host } },
      (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      },
    );
    req.on("error", reject);
    req.end();
  });
}

test.describe("host check", () => {
  for (const path of ["/help", "/api/health", "/api/chat/sessions/unknown"]) {
    test(`refuses another host on ${path}`, async () => {
      expect(await statusFor(path, "evil.example")).toBe(421);
      expect(await statusFor(path, `evil.example:${PORT}`)).toBe(421);
      expect(await statusFor(path, "127.0.0.1")).toBe(421);
      expect(await statusFor(path, `127.0.0.1:${PORT + 1}`)).toBe(421);
      expect(await statusFor(path, `localhost.evil.example:${PORT}`)).toBe(421);
    });
  }

  test("serves its own loopback names", async () => {
    expect(await statusFor("/help", `127.0.0.1:${PORT}`)).toBe(200);
    expect(await statusFor("/help", `localhost:${PORT}`)).toBe(200);
  });
});
