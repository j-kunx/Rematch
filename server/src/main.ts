import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";

const config = loadConfig();
const { server, scribble, geobingo, rooms } = createApp(config);

server.listen(config.port, () => console.log(`Rematch is running on port ${config.port}`));

const shutdown = () => {
  rooms.close();
  geobingo.close();
  scribble.close();
  server.closeAllConnections();
  server.close(() => process.exit(0));
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
