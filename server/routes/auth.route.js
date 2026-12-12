import {Router} from 'express'
import { login, logout, me, signup } from '../controller/auth.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const authRouter = Router();

authRouter.post('/signup' , signup);
authRouter.post('/login' , login);
authRouter.post('/logout' , logout);
authRouter.post('/me' ,requireAuth ,  me);

export default authRouter