import jwt from 'jsonwebtoken'
import { User } from '../models/user.models.js';

export async function requireAuth(req, res, next){
    try {
        const token = req.cookies?.token;
        if(!token){
            return res.status(401).json({error: "Authentication required"})
        }

        const decoded = jwt.verify(token , process.env.JWT_SECERET_KEY)
        const user = await User.findById(decoded.userId).select('-passwordHash').lean()

        if(!user){
            return res.status(401).json({error: "user not found"})
        }

        req.user = user
        next()
    } catch (error) {
        return res.status(401).json({error: "invalied or expired token"})
    }
}