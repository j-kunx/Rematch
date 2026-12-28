import { io } from "socket.io-client";

// The login cookie identifies the player, so there is nothing to send along.
const socket = io({ path: "/geobingo/socket.io", transports: ["websocket"] });

let failures = 0;
socket.on("connect", () => (failures = 0));
socket.on("connect_error", async () => {
  // A refused connection usually means the login has run out.
  if (++failures !== 2) return;
  const res = await fetch("/api/me").catch(() => undefined);
  // Reload the whole room page around the iframe, so that the sign-in page shows up there.
  if (res?.status === 401) (window.top ?? window).location.reload();
});

export default socket;
