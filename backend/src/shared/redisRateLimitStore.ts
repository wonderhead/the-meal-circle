import net from "node:net";
import tls from "node:tls";

type RespValue = string | number;

type RedisConnectionConfig = {
  host: string;
  port: number;
  username: string | null;
  password: string | null;
  database: number;
  useTls: boolean;
};

const encodeRespCommand = (parts: string[]) => {
  const encodedParts = parts.map((part) => {
    const payload = Buffer.from(part, "utf8");
    return Buffer.concat([Buffer.from(`$${payload.length}\r\n`), payload, Buffer.from("\r\n")]);
  });

  return Buffer.concat([Buffer.from(`*${parts.length}\r\n`), ...encodedParts]);
};

const parseRedisUrl = (value: string): RedisConnectionConfig => {
  const parsed = new URL(value);
  if (parsed.protocol !== "redis:" && parsed.protocol !== "rediss:") {
    throw new Error("RATE_LIMIT_REDIS_URL must use redis:// or rediss://");
  }

  const databaseSegment = parsed.pathname.replace("/", "").trim();
  const database = databaseSegment ? Number.parseInt(databaseSegment, 10) : 0;
  if (!Number.isFinite(database) || database < 0) {
    throw new Error("RATE_LIMIT_REDIS_URL has an invalid database index.");
  }

  return {
    host: parsed.hostname,
    port: parsed.port ? Number.parseInt(parsed.port, 10) : 6379,
    username: parsed.username ? decodeURIComponent(parsed.username) : null,
    password: parsed.password ? decodeURIComponent(parsed.password) : null,
    database,
    useTls: parsed.protocol === "rediss:",
  };
};

class RedisSocketClient {
  private readonly config: RedisConnectionConfig;
  private readonly socket: net.Socket | tls.TLSSocket;
  private readonly pending = new Array<{
    resolve: (value: RespValue) => void;
    reject: (error: Error) => void;
  }>();
  private buffer = "";
  private isClosed = false;

  private constructor(
    config: RedisConnectionConfig,
    socket: net.Socket | tls.TLSSocket
  ) {
    this.config = config;
    this.socket = socket;
    this.socket.setEncoding("utf8");
    this.socket.on("data", (chunk: string) => {
      this.buffer += chunk;
      this.flushPending();
    });
    this.socket.on("error", (error) => {
      this.failAll(error instanceof Error ? error : new Error(String(error)));
    });
    this.socket.on("close", () => {
      this.isClosed = true;
      this.failAll(new Error("Redis socket closed unexpectedly."));
    });
  }

  static connect(config: RedisConnectionConfig): Promise<RedisSocketClient> {
    return new Promise((resolve, reject) => {
      const socket = config.useTls
        ? tls.connect({
            host: config.host,
            port: config.port,
            servername: config.host,
          })
        : net.connect({
            host: config.host,
            port: config.port,
          });
      const connectEvent = config.useTls ? "secureConnect" : "connect";

      const onError = (error: Error) => {
        socket.removeListener(connectEvent, onConnect);
        reject(error);
      };

      const onConnect = () => {
        socket.removeListener("error", onError);
        resolve(new RedisSocketClient(config, socket));
      };

      socket.once("error", onError);
      socket.once(connectEvent, onConnect);
    });
  }

  async initialize() {
    if (this.config.password) {
      if (this.config.username) {
        await this.send(["AUTH", this.config.username, this.config.password]);
      } else {
        await this.send(["AUTH", this.config.password]);
      }
    }

    if (this.config.database > 0) {
      await this.send(["SELECT", String(this.config.database)]);
    }
  }

  send(parts: string[]): Promise<RespValue> {
    if (this.isClosed) {
      return Promise.reject(new Error("Redis socket is closed."));
    }

    return new Promise((resolve, reject) => {
      this.pending.push({ resolve, reject });
      this.socket.write(encodeRespCommand(parts));
    });
  }

  close() {
    if (this.isClosed) {
      return;
    }

    this.isClosed = true;
    this.socket.end();
  }

  private flushPending() {
    while (this.pending.length > 0) {
      const parsed = this.tryParseResponse();
      if (!parsed) {
        break;
      }

      const current = this.pending.shift();
      if (!current) {
        continue;
      }

      if (parsed.error) {
        current.reject(parsed.error);
      } else if (parsed.value !== null) {
        current.resolve(parsed.value);
      }
    }
  }

  private failAll(error: Error) {
    while (this.pending.length > 0) {
      const current = this.pending.shift();
      if (current) {
        current.reject(error);
      }
    }
  }

  private tryParseResponse():
    | { value: RespValue | null; error?: undefined }
    | { value: null; error: Error }
    | null {
    const lineEnd = this.buffer.indexOf("\r\n");
    if (lineEnd < 0) {
      return null;
    }

    const line = this.buffer.slice(0, lineEnd);
    this.buffer = this.buffer.slice(lineEnd + 2);
    const type = line[0];
    const payload = line.slice(1);

    if (type === "+") {
      return { value: payload };
    }

    if (type === ":") {
      const parsed = Number.parseInt(payload, 10);
      if (!Number.isFinite(parsed)) {
        return { value: null, error: new Error("Invalid Redis integer response.") };
      }
      return { value: parsed };
    }

    if (type === "-") {
      return { value: null, error: new Error(`Redis error: ${payload}`) };
    }

    return { value: null, error: new Error(`Unsupported Redis response type: ${type}`) };
  }
}

export const consumeRedisRateLimit = async (
  redisUrl: string,
  key: string,
  windowMs: number
) => {
  const config = parseRedisUrl(redisUrl);
  const client = await RedisSocketClient.connect(config);

  try {
    await client.initialize();

    const countRaw = await client.send(["INCR", key]);
    if (typeof countRaw !== "number") {
      throw new Error("Redis INCR returned a non-integer response.");
    }

    if (countRaw === 1) {
      await client.send(["PEXPIRE", key, String(windowMs)]);
    }

    const ttlRaw = await client.send(["PTTL", key]);
    if (typeof ttlRaw !== "number") {
      throw new Error("Redis PTTL returned a non-integer response.");
    }

    return {
      count: countRaw,
      resetAt: Date.now() + Math.max(0, ttlRaw),
    };
  } finally {
    client.close();
  }
};
