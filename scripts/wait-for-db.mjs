/**
 * Waits until the database in DATABASE_URL accepts connections.
 * Used by the Docker entrypoint before applying migrations.
 */
import net from "node:net";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const parsed = new URL(url);
const host = parsed.hostname;
const port = Number(parsed.port || 5432);
const MAX_ATTEMPTS = 60;

function tryConnect(attempt) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port }, () => {
      socket.end();
      resolve(true);
    });
    socket.on("error", () => {
      socket.destroy();
      resolve(false);
    });
    socket.setTimeout(2000, () => {
      socket.destroy();
      resolve(false);
    });
  });
}

for (let i = 1; i <= MAX_ATTEMPTS; i++) {
  const ok = await tryConnect(i);
  if (ok) {
    console.log(`Database is reachable at ${host}:${port}`);
    process.exit(0);
  }
  console.log(`Waiting for database (${i}/${MAX_ATTEMPTS})…`);
  await new Promise((r) => setTimeout(r, 1000));
}

console.error("Database did not become reachable in time.");
process.exit(1);
