import "dotenv/config";
import { expect, test } from "bun:test";

import { GET, POST } from "./route";

const at = (path: string, method = "GET") => new Request(`http://localhost:3000/api/auth/${path}`, { method });

(process.env.DATABASE_URL ? test : test.skip)("the admin endpoints do not exist from outside, the others do", async () => {
  for (const path of ["admin/list-users", "/admin/list-users", "%61dmin/list-users", "Admin/list-users"]) {
    expect((await GET(at(path))).status).toBe(404);
  }
  expect((await POST(at("admin/set-user-password", "POST"))).status).toBe(404);
  expect((await GET(at("get-session"))).status).toBe(200);
});
