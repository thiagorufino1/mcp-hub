import { createServer } from "net";

export function parsePort(value) {
  const port = /^\d+$/.test(value) ? Number(value) : NaN;
  return port >= 1 && port <= 65535 ? port : null;
}

/** Moves to the next port only when the current one is taken. */
export function findFreePort(startPort, host) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", (error) => {
      if (error.code === "EADDRINUSE" && startPort < 65535) {
        resolve(findFreePort(startPort + 1, host));
      } else {
        reject(error);
      }
    });
    server.listen(startPort, host, () => {
      server.close(() => resolve(startPort));
    });
  });
}
