import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import "dotenv/config"
import { errorHandler } from './data/assets.js';
import { connectDB } from './config/db.js';
import authRouter from './routes/auth.route.js';
import botRouter from './routes/bot.routes.js';
import fileRouter from './routes/file.routes.js';
import taskRouter from './routes/tasks.routes.js';
import chatRouter from './routes/chat.routes.js';

const app = express();

// creating middleware
app.use(express.json())
app.use(cors({
    origin: process.env.CLIENT_URL,
    credentials: true
}))
app.use(cookieParser())


// creating request 
app.get("/" ,(req , res)=> res.send("server is live"))

app.use("/api/auth" , authRouter)

app.use("/api/bots" , botRouter)

app.use("/api/files" , fileRouter)

app.use("/api/tasks" , taskRouter)

app.use("/api/chat" , chatRouter)

// handle global error 
app.use(errorHandler)

// connect mongoDB to server
connectDB()

// creating server
const port = process.env.PORT || 3000;

app.listen(port , ()=>{
    console.log(`server running at http://localhost:${port}`)
})