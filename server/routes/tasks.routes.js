
import { Router } from "express";

import { requireAuth } from "../middleware/auth.middleware.js";

import {
    cancelTask,
    createTask,
    deleteTask,
    getDashboardStats,
    getTask,
    listTasks,
    retryTask
} from "../controller/task.controller.js";

const taskRouter = Router();

taskRouter.use(requireAuth);

// Dashboard statistics
taskRouter.get("/dashboard", getDashboardStats);

// Get all tasks
taskRouter.get("/", listTasks);

// Create a task
taskRouter.post("/", createTask);

// Get a single task
taskRouter.get("/:id", getTask);

// Cancel a task
taskRouter.patch("/:id/cancel", cancelTask);

// Retry a task
taskRouter.post("/:id/retry", retryTask);

// Delete a task
taskRouter.delete("/:id", deleteTask);

export default taskRouter;
