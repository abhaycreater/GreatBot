import {Router} from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { cancelTask, createTask, deleteTask, getDashboardStats, getTask, listTasks, retryTask } from '../controller/task.controller';

const taskRouter = Router();

taskRouter.use(requireAuth);

taskRouter.get('/dashboard' , getDashboardStats);
taskRouter.get('/' , listTasks);
taskRouter.get('/' , createTask);
taskRouter.get('/:id' , getTask);
taskRouter.get('/:id/cancel' , cancelTask);
taskRouter.get('/:id/retry' , retryTask);
taskRouter.get('/:id' , deleteTask);

export default taskRouter;