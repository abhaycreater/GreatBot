import {Router} from 'express'
import { createBot, deleteBot, getBot, listBots } from '../controller/bot.Controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const botRouter = Router();

botRouter.use(requireAuth)

botRouter.get('/' , listBots);
botRouter.get('/' , createBot);
botRouter.get('/:id' , getBot);
botRouter.get('/:id' , deleteBot);

export default botRouter;