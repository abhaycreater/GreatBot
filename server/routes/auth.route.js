import {Router} from 'express'
import { login, logout, me, signup } from '../controller/auth.controller';
import { requireAuth } from '../middleware/auth.middleware';

const authRouter = Router();

authRouter.post('/signup' , signup);
authRouter.post('/login' , login);
authRouter.post('/logout' , requireAuth, logout);
authRouter.post('/me' ,requireAuth ,  me);

export default authRouter