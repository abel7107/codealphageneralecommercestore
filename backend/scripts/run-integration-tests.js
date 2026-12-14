import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const backendRoot = path.resolve(
  fileURLToPath(new URL("..", import.meta.url))
);

const localTestEnv = path.join(backendRoot, ".env.test");

if (existsSync(localTestEnv)) {
  dotenv.config({ path: localTestEnv, override: false });
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();

if (!testDatabaseUrl) {
  console.error(
    "TEST_DATABASE_URL is not set. Copy .env.test.example to .env.test and " +
      "point it at a dedicated PostgreSQL test database (for example " +
      "shopora_test_db)."
  );
  process.exit(1);
}

let databaseName = "";

try {
  databaseName = decodeURIComponent(
    new URL(testDatabaseUrl).pathname.replace(/^\//, "")
  );
} catch {
  console.error("TEST_DATABASE_URL is not a valid PostgreSQL URL.");
  process.exit(1);
}

if (!/test/i.test(databaseName)) {
  console.error(
    `Refusing to run destructive integration tests against "${databaseName}": ` +
      "the test database name must contain \"test\"."
  );
  process.exit(1);
}

if (
  process.env.DATABASE_URL &&
  process.env.DATABASE_URL.trim() === testDatabaseUrl
) {
  console.error(
    "TEST_DATABASE_URL must not point at the development database."
  );
  process.exit(1);
}

const env = {
  ...process.env,
  NODE_ENV: "test",
  DATABASE_URL: testDatabaseUrl,
  TEST_DATABASE_URL: testDatabaseUrl,
  JWT_SECRET:
    process.env.JWT_SECRET || "shopora-integration-test-only-secret",
};

const prismaBin = path.join(backendRoot, "node_modules", ".bin", "prisma");
const vitestBin = path.join(backendRoot, "node_modules", ".bin", "vitest");

console.log("Generating Prisma client...");

execFileSync(prismaBin, ["generate"], {
  cwd: backendRoot,
  env,
  stdio: "inherit",
});

console.log(`Applying migrations to test database "${databaseName}"...`);

execFileSync(prismaBin, ["migrate", "deploy"], {
  cwd: backendRoot,
  env,
  stdio: "inherit",
});

execFileSync(vitestBin, ["run", "--config", "vitest.integration.config.js"], {
  cwd: backendRoot,
  env,
  stdio: "inherit",
});
