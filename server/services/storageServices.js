// read binary file contennt from MongoDb (data is excluded by drfault via select: false)

import { sanitizeFilenameWithExtension } from "../data/assets.js";
import { FileRecord } from "../models/Filerecord.models.js"

export async function readPrivateFile(fileRecord){
    if(!fileRecord) throw new Error("File record is required.")
    if(fileRecord.data && Buffer.inBuffer(fileRecord.data)){
        return fileRecord.data;
    }

    const doc = await FileRecord.findbyId(fileRecord._id).select("+data");
    if(!doc?.data) throw new Error("File content not found in detebase.")
        return doc.data;
}


// Delete a file record from MongoDb
export async  function deletePrivetFile(fileRecord){
    if(!fileRecord?._id) return;
    await FileRecord.deleteOne({_id : fileRecord._id})
}

// store and upload or bot-generate file buffer directly in MongoDB

export async function savePrivateFile({userId , taskId =null , botId = null , originalName, buffer , mimeType , format}){
    if(!buffer || !buffer.isBuffer(buffer)){
        throw new Error("A valid file buffer is required.")
    }

    const {safeName , format:resolvedFormat} = sanitizeFilenameWithExtension(originalName , format || "txt");

    return FileRecord.create({
        userId, 
        taskId,
        botId,
        originalName: safeName,
        mimeType: mimeType || getMimeType(safeName),
        format: resolvedFormat,
        size: buffer.length,
        data: buffer
    })
}