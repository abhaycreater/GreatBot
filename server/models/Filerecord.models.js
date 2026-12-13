
import mongoose from "mongoose";

const FilerecordSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },

    taskId: {
        type: mongoose.Types.ObjectId,
        ref: "Task",
        default: null,
        index: true
    },

    botId: {
        type: mongoose.Types.ObjectId,
        ref: "Bot",
        default: null
    },

    originalName: {
        type: String,
        required: true
    },

    mimeType: {
        type: String,
        required: true
    },

    format: {
        type: String,
        required: true
    },

    size: {
        type: Number,
        required: true
    },

    data: {
        type: Buffer,
        required: true
    },

}, { timestamps: true });

FilerecordSchema.index({ userId: 1, createdAt: -1 });

export const FileRecord =
    mongoose.models.FileRecord ||
    mongoose.model("FileRecord", FilerecordSchema);
