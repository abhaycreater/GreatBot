import {Router} from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { deleteFile, downloadFile, listFiles } from '../controller/file.controller.js';

const fileRouter = Router();

fileRouter.use(requireAuth);

fileRouter.get('/' , listFiles);
fileRouter.get('/:id/download' , downloadFile);
fileRouter.delete('/:id' , deleteFile);

export default fileRouter;