import mongoose from 'mongoose'

export const connectDB = async()=>{
    const mongodbUri = process.env.MONGODB_URI

    if(!mongodbUri){
        console.error("MongoDB uri is not defined in environment variable.")
        process.exit(1)
    }

    try {
        mongoose.connection.on("connected",()=>{
            console.log("MongoDB connected")
        })
        await mongoose.connect(mongodbUri)
    } catch (error) { 
        console.error("Failed to connect to mongoDB:" , error?.message || error);

        process.exit(1)
    }
}