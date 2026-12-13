
import { Router } from "express";

import {
    createBot,
    deleteBot,
    getBot,
    listBots
} from "../controller/bot.Controller.js";

import { requireAuth } from "../middleware/auth.middleware.js";

const botRouter = Router();

// Apply authentication to all bot routes
botRouter.use(requireAuth);

// Get all bots
botRouter.get("/", listBots);

// Create a new bot
botRouter.post("/", createBot);

// Get a single bot
botRouter.get("/:id", getBot);

// Delete a bot
botRouter.delete("/:id", deleteBot);

export default botRouter;
