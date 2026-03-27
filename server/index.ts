import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { EnvironmentStrategy } from "./config/environmentStrategy";
import { HttpClientFactory } from "./http/httpClientFactory";
import { createCheckoutRouter } from "./routes/checkoutRoutes";
import { BempaggoCheckoutService } from "./services/bempaggoCheckoutService";

dotenv.config({ path: ".env.proxy" });

const app = express();
const env = new EnvironmentStrategy(process.env);
const httpClient = HttpClientFactory.create(env.timeoutMs);
const service = new BempaggoCheckoutService(env, httpClient);

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_, response) => {
  response.status(200).json({ status: "ok" });
});

app.use("/api/demo/checkout", createCheckoutRouter(service));

app.listen(env.port, () => {
  console.log(`Proxy API rodando na porta ${env.port}`);
});
