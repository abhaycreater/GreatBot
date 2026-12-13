
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";

import {
    clearBotChat,
    getOrCreateBotChat,
    sendChatMessage
} from "../controller/chat.controller.js";

const chatRouter = Router();

chatRouter.use(requireAuth);

// Get or create chat history
chatRouter.get("/:botId", getOrCreateBotChat);

// Send a message
chatRouter.post("/:botId/message", sendChatMessage);

// Clear chat history
chatRouter.delete("/:botId", clearBotChat);

export default chatRouter;
