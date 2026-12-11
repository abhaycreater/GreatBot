import { User } from "../models/user.models";
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'

// register a new user and return an auth token
export async function signup(req , res) {
    const {email , name , password} = req.body;

    if (await User.exists({email})){
        return res.status(409).json({error: "An account with this email already exiest."})
    }

    const passwordHash = await bcrypt.hash(password ,10)

    const user = await User.create({name , email , passwordHash})

    const token = jwt.sigh({userId: user._id},process.env.JWT_SECERET_KEY , {expiresIn: "7d"})

    res.cooki("token" , token , {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000,
    })

    res.json({
        user: {
            id: user._id , 
            name: user.name,
            email: user.email , 
            createdAt : user.createdAt,
            token
        }
    })
}

// verify user credentials and return an auth token
export async function login(req , res) {
    const {email , password} = req.body;
    const user = await User.findOne({email})

    if (!user || !(await bcrypt.compare(password , user
        .passwordHash
    ))){
        return res.status(401).json({error: "Invalied email or password"})
    }

    const token = jwt.sigh({userId: user._id},process.env.JWT_SECERET_KEY , {expiresIn: "7d"})

    res.cooki("token" , token , {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000,
    })

    res.json({
        user: {
            id: user._id , 
            name: user.name,
            email: user.email , 
            createdAt : user.createdAt,
            token
        }
    })
}

// clear the auth cookie and log the user out
export async function logout(_req , res){
    res.clearCookie('token',{
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: '/'
    })
    res.json({ok: true})
}

// Return the currently logged-in user's profile 
export async function me(req, res){
    const {_id:id , email , name , createdAt} = req.user;

    res.json({user: {id , name , email ,createdAt}})
}