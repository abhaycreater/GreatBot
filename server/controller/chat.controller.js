import { Bot } from "../models/Bot.models";
import { ChatSession } from "../models/ChatSession.models";
import { runAIChat } from "../services/agentEngine";

// load the latest caht session  for a bot , or start a new one
export async function getOrCreateBotChat(req ,res){
    const bot = await Bot.findOne({_id:req.params.botId , userId : req.user._id}).lean();

    if(!bot) return res.status(404).json({error: "Bot not found"});

    let session = await ChatSession.findOne({userId:req.user._id , botId: bot._id}).sort({updatedAt: -1});

    if(!session){
        session = await ChatSession.create({userId: req.user._id , botId: bot._id , message:[]})
    }

    res.json({bot , session})
}

// send a user message to a bot and seve the reply
export async function sendChatMessage(req ,res){
    const messageText = req.body.message?.trim();
    if(!messageText) return res.status(400).josn({error: "Message cannot be empty."});

    const bot = await Bot.findOne({_id: req.params.botId , userId: req.user._id})
    if(!bot) return res.status(404).josn({error: "Bot not found"});

    let session = await ChatSession.findOne({userId: req.user._id , botId: bot._id}).sort({
        updatedAt : -1
    });
    if(!session){
        session = await ChatSession.cxreate({userId: req.user._id , botId:bot._id, message:[]})
    }

    const turnResult = await runAIChat({user: req.user , bot , chatSession:session , userMessage: messageText});

    const reply = {
        role: "assistant",
        content: turnResult.content,
        toolCalls: turnResult.toolCalls || [],
        generatedFiles: turnResult.generatedFiles || [],
        timesstamp : new Date()
    }

    session.messages.push({role: "user" , content: messageText , timestamp: new Date()})
    if(session.messages.length > 100) session.message = session.message.slice(-100);
    await session.save();

    res.json({session , reply})
}

// clear all chat messages and chat files for a bot
export async function clearBotChat(req , res){
    await Promise.all([ChatSession.deleteMany({userId: req.user._id , botId: req.params.botId}) , FileRecord.deleteMany({userId: req.user._id , botId: req.params/botId , taskId:null})])

    res.json({ok: true})
}