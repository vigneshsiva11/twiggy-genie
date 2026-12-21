import { app } from "./app.js";
import { config } from "./config/index.js";
app.listen(config.PORT, () =>
  console.info(JSON.stringify({ event: "listening", port: config.PORT })),
);
