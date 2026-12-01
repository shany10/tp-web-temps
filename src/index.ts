import express from "express";
import path from "path";

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

const port = process.env.PORT ?? 3000;
app.listen(port, () => console.log(`Serveur sur http://localhost:${port}`));
