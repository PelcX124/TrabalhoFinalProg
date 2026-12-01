import express from "express";
import corsMiddleware from "./middlewares/corsMiddleware.js";
import errorMiddleware from "./middlewares/errorMiddleware.js";
import gameRoutes from "./routes/gameRoutes.js";
import playerRoutes from "./routes/playerRoutes.js";
import pokemonRoutes from "./routes/pokemonRoutes.js";

const app = express();

app.use("/api", corsMiddleware);
app.use(express.json());

app.use("/api/pokemons", pokemonRoutes);
app.use("/api", playerRoutes);
app.use("/api", gameRoutes);

app.use(errorMiddleware);

export default app;
