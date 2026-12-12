import { createServer } from "node:http";
import path from "node:path";
import express from "express";
import helmet from "helmet";
import { Server } from "socket.io";
import parser from "socket.io-msgpack-parser";
import { initGameEventSystem } from "./eventSystems";
import { campaignLevel } from "./GameServer";
import logger from "./logger";

export interface ServerConfig {
  port: number;
  host: string;
}

export default function ({ port, host }: ServerConfig) {
  return function start() {
    const app = express();
    app.use(
      helmet({
        contentSecurityPolicy: {
          useDefaults: false,
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            connectSrc: ["'self'", "ws:", "wss:"],
            imgSrc: ["'self'", "data:", "blob:"],
            upgradeInsecureRequests: null,
          },
        },
        hsts: false,
      }),
    );

    const httpServer = createServer(app);

    app.use(express.static(path.join(__dirname, "dist")));

    httpServer.listen(port, host, () => {
      logger.info(`Server listening on http://${host}:${port}`);
    });

    const io = new Server(httpServer, {
      parser,
    });

    const stopGames = initGameEventSystem(io, campaignLevel);

    return function stop() {
      stopGames();
      httpServer.close();
      io.close();
    };
  };
}
