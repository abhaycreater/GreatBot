import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { clearBotChat, getOrCreateBotChat, sendChatMessage } from "../controller/chat.controller";

const chatRouter = Router();

chatRouter.use(requireAuth);

chatRouter.get("/:botId" , getOrCreateBotChat);
chatRouter.get("/:botId/message" , sendChatMessage);
chatRouter.get("/:botId" , clearBotChat);

export default chatRouter;