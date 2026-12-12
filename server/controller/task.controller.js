
import {
    ACTIVE_TASK_STATUSES,
    cancelRunningTask,
    hasTaskCapacity,
    MAX_CONCURRENT_TASKS_PER_USER
} from "../data/assets.js";

import { Bot } from "../models/Bot.models.js";
import { FileRecord } from "../models/Filerecord.models.js";
import { Task } from "../models/Task.models.js";

import { startTaskExecution } from "../services/agentEngine.js";


// ============================================
// 1. DASHBOARD STATISTICS
// ============================================

export async function getDashboardStats(req, res) {

    const userId = req.user._id;

    const [
        totalBots,
        statusCounts,
        recentBots,
        activeBots,
        recentTasks
    ] = await Promise.all([

        // Total bots
        Bot.countDocuments({ userId }),

        // Count tasks by status
        Task.aggregate([
            {
                $match: { userId }
            },
            {
                $group: {
                    _id: "$status",
                    count: { $sum: 1 }
                }
            }
        ]),

        // Latest four bots
        Bot.find({ userId })
            .sort({ createdAt: -1 })
            .limit(4)
            .lean(),

        // User's bots
        Bot.find({ userId })
            .select("_id name avatar model")
            .lean(),

        // Latest six tasks
        Task.find({ userId })
            .sort({ createdAt: -1 })
            .limit(6)
            .select("-executionLogs -browserActivity")
            .populate("botId", "name avatar model")
            .lean()
    ]);


    // Convert status counts into an object
    const counts = Object.fromEntries(
        statusCounts.map((item) => [
            item._id,
            item.count
        ])
    );


    res.json({

        stats: {

            totalBots,

            tasksCompleted: counts.completed || 0,

            tasksRunning: counts.running || 0,

            failedTasks: counts.failed || 0,

            totalTasks: Object.values(counts).reduce(
                (total, count) => total + count,
                0
            )
        },

        recentBots,

        activeBots,

        recentTasks
    });
}


// ============================================
// 2. LIST USER TASKS
// ============================================

export async function listTasks(req, res) {

    const filter = {
        userId: req.user._id
    };

    const { status } = req.query;


    // Filter tasks by status
    if (status && status !== "all") {

        if (status === "running") {

            filter.status = {
                $in: ACTIVE_TASK_STATUSES
            };

        } else {

            filter.status = status;
        }
    }


    const tasks = await Task.find(filter)

        .sort({ createdAt: -1 })

        .limit(100)

        .select("-executionLogs -browserActivity")

        .populate("botId", "name avatar model")

        .lean();


    res.json({ tasks });
}


// ============================================
// 3. GET SINGLE TASK
// ============================================

export async function getTask(req, res) {

    const task = await Task.findOne({

        _id: req.params.id,

        userId: req.user._id

    })

        .populate(
            "botId",
            "name avatar model enabledTools"
        )

        .lean();


    if (!task) {

        return res.status(404).json({
            error: "Task not found."
        });
    }


    res.json({ task });
}


// ============================================
// 4. CREATE NEW TASK
// ============================================

export async function createTask(req, res) {

    const {
        botId,
        title,
        description
    } = req.body;


    // Validate request
    if (
        !botId ||
        typeof description !== "string" ||
        !description.trim()
    ) {

        return res.status(400).json({
            error: "Bot and task instructions are required."
        });
    }


    // Verify bot belongs to current user
    const bot = await Bot.findOne({

        _id: botId,

        userId: req.user._id
    });


    if (!bot) {

        return res.status(404).json({
            error: "Selected bot not found."
        });
    }


    // Check concurrent task limit
    if (!hasTaskCapacity(req.user._id)) {

        return res.status(429).json({

            error: `Concurrent task limit (${MAX_CONCURRENT_TASKS_PER_USER}) reached. Wait for a running task to finish.`
        });
    }


    // Create task
    const task = await Task.create({

        userId: req.user._id,

        botId: bot._id,

        title: title?.trim() || description.trim().slice(0, 70),

        description: description.trim(),

        status: "pending",

        executionLogs: [
            {
                timestamp: new Date(),

                type: "created",

                message: `Task created and assigned to ${bot.name}`
            }
        ],

        generatedFiles: [],

        browserActivity: []
    });


    // Start background execution
    setImmediate(() => {

        startTaskExecution(
            task._id,
            req.user._id
        ).catch((error) => {

            console.error(
                "[TaskController] Background execution error:",
                error
            );

        });

    });


    // Return populated task
    const populatedTask = await Task.findById(task._id)

        .populate("botId", "name avatar model")

        .lean();


    res.status(201).json({
        task: populatedTask
    });
}


// ============================================
// 5. CANCEL TASK
// ============================================

export async function cancelTask(req, res) {

    const task = await Task.findOne({

        _id: req.params.id,

        userId: req.user._id
    });


    if (!task) {

        return res.status(404).json({
            error: "Task not found."
        });
    }


    // Only active tasks can be cancelled
    if (!ACTIVE_TASK_STATUSES.includes(task.status)) {

        return res.status(400).json({

            error: "Only active tasks can be cancelled."
        });
    }


    // Try aborting an existing controller
    const controllerCancelled = cancelRunningTask(
        req.user._id,
        task._id
    );


    // If no controller exists, update the pending task directly
    if (!controllerCancelled) {

        const completedAt = new Date();

        const durationMs = task.startedAt
            ? completedAt.getTime() - new Date(task.startedAt).getTime()
            : 0;


        task.status = "cancelled";

        task.error = "Task cancelled by user.";

        task.completedAt = completedAt;

        task.durationMs = durationMs;


        task.executionLogs.push({

            timestamp: new Date(),

            type: "cancelled",

            message: "Task cancelled by user."
        });


        await task.save();
    }


    res.json({

        ok: true,

        status: "cancelled"
    });
}


// ============================================
// 6. RETRY TASK
// ============================================

export async function retryTask(req, res) {

    const oldTask = await Task.findOne({

        _id: req.params.id,

        userId: req.user._id
    });


    if (!oldTask) {

        return res.status(404).json({
            error: "Task not found."
        });
    }


    // Do not retry an already active task
    if (ACTIVE_TASK_STATUSES.includes(oldTask.status)) {

        return res.status(400).json({

            error: "This task is already pending or running."
        });
    }


    // Check task capacity
    if (!hasTaskCapacity(req.user._id)) {

        return res.status(429).json({

            error: `Concurrent task limit (${MAX_CONCURRENT_TASKS_PER_USER}) reached.`
        });
    }


    // Reset task fields
    Object.assign(oldTask, {

        status: "pending",

        error: "",

        finalResult: "",

        startedAt: null,

        completedAt: null,

        durationMs: 0
    });


    // Add retry log
    oldTask.executionLogs.push({

        timestamp: new Date(),

        type: "created",

        message: "Task retried by user."
    });


    await oldTask.save();


    // Start task again in background
    setImmediate(() => {

        startTaskExecution(
            oldTask._id,
            req.user._id
        ).catch((error) => {

            console.error(
                "[TaskController] Retry execution error:",
                error
            );

        });

    });


    res.json({
        task: oldTask
    });
}


// ============================================
// 7. DELETE TASK
// ============================================

export async function deleteTask(req, res) {

    const task = await Task.findOne({

        _id: req.params.id,

        userId: req.user._id
    });


    if (!task) {

        return res.status(404).json({
            error: "Task not found."
        });
    }


    // Cancel active execution before deleting
    if (ACTIVE_TASK_STATUSES.includes(task.status)) {

        cancelRunningTask(
            req.user._id,
            task._id
        );
    }


    // Delete task record
    await Task.deleteOne({
        _id: task._id,
        userId: req.user._id
    });


    // Delete files belonging to this task
    await FileRecord.deleteMany({

        taskId: task._id,

        userId: req.user._id
    });


    res.json({

        ok: true,

        message: "Task and its generated files deleted successfully."
    });
}
