
import { Bot } from "../models/Bot.models.js";
import { ChatSession } from "../models/ChatSession.models.js";
import { FileRecord } from "../models/FileRecord.models.js";
import { runAIChat } from "../services/agentEngine.js";

// Get the latest chat session or create a new one
export async function getOrCreateBotChat(req, res) {

    const bot = await Bot.findOne({
        _id: req.params.botId,
        userId: req.user._id
    }).lean();

    if (!bot) {
        return res.status(404).json({
            error: "Bot not found"
        });
    }

    let session = await ChatSession.findOne({
        userId: req.user._id,
        botId: bot._id
    }).sort({ updatedAt: -1 });

    if (!session) {
        session = await ChatSession.create({
            userId: req.user._id,
            botId: bot._id,
            messages: []
        });
    }

    res.json({ bot, session });
}


// Send a user message to a bot and save the reply
export async function sendChatMessage(req, res) {

    const messageText = req.body.message?.trim();

    if (!messageText) {
        return res.status(400).json({
            error: "Message cannot be empty."
        });
    }

    const bot = await Bot.findOne({
        _id: req.params.botId,
        userId: req.user._id
    });

    if (!bot) {
        return res.status(404).json({
            error: "Bot not found"
        });
    }

    let session = await ChatSession.findOne({
        userId: req.user._id,
        botId: bot._id
    }).sort({ updatedAt: -1 });

    if (!session) {
        session = await ChatSession.create({
            userId: req.user._id,
            botId: bot._id,
            messages: []
        });
    }

    const turnResult = await runAIChat({
        user: req.user,
        bot,
        chatSession: session,
        userMessage: messageText
    });

    const reply = {
        role: "assistant",
        content: turnResult.content,
        toolCalls: turnResult.toolCalls || [],
        generatedFiles: turnResult.generatedFiles || [],
        timestamp: new Date()
    };

    // Save user message
    session.messages.push({
        role: "user",
        content: messageText,
        timestamp: new Date()
    });

    // Save AI response
    session.messages.push(reply);

    // Keep only the latest 100 messages
    if (session.messages.length > 100) {
        session.messages = session.messages.slice(-100);
    }

    await session.save();

    res.json({ session, reply });
}


// Clear all chat messages and chat files for a bot
export async function clearBotChat(req, res) {

    await Promise.all([
        ChatSession.deleteMany({
            userId: req.user._id,
            botId: req.params.botId
        }),

        FileRecord.deleteMany({
            userId: req.user._id,
            botId: req.params.botId,
            taskId: null
        })
    ]);

    res.json({ ok: true });
}
