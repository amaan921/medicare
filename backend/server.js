import express from "express";
import { accounts } from "./accounts.js";
import { visits } from "./visits.js";
import { pharmacy } from "./pharmacy.js";
import { labs } from "./labs.js";
import { dashboard } from "./dashboard.js";
import { errorHandler } from "./core.js";
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
app.use("/api", accounts, visits, pharmacy, labs, dashboard);
app.use((req, res) => res.status(404).json({ error: "Page unavailable" }));
app.use(errorHandler);
app.listen(process.env.PORT ?? 4000, () =>
  console.log("MediCare API listening on " + (process.env.PORT ?? 4000)),
);
