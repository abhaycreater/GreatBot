
import { Bot } from "../models/Bot.models.js";
import { ChatSession } from "../models/ChatSession.models.js";

// List all bots belonging to the current user
export async function listBots(req, res) {
    const bots = await Bot.find({
        userId: req.user._id
    })
    .sort({ createdAt: -1 })
    .lean();

    res.json({ bots });
}

// Get a single bot
export async function getBot(req, res) {
    const bot = await Bot.findOne({
        _id: req.params.id,
        userId: req.user._id
    }).lean();

    if (!bot) {
        return res.status(404).json({
            error: "Bot not found"
        });
    }

    res.json({ bot });
}

// Create a new bot
export async function createBot(req, res) {
    const { userId, ...body } = req.body;

    const bot = await Bot.create({
        ...body,
        userId: req.user._id
    });

    res.status(201).json({ bot });
}

// Delete bot and its chat history
export async function deleteBot(req, res) {
    const deleted = await Bot.findOneAndDelete({
        _id: req.params.id,
        userId: req.user._id
    });

    if (!deleted) {
        return res.status(404).json({
            error: "Bot not found"
        });
    }

    await ChatSession.deleteMany({
        botId: deleted._id,
        userId: req.user._id
    });

    res.json({ ok: true });
}
