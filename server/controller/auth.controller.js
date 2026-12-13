
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { User } from "../models/user.models.js";

// Register a new user
export async function signup(req, res) {
    const { email, name, password } = req.body;

    if (!email || !name || !password) {
        return res.status(400).json({
            error: "Name, email and password are required"
        });
    }

    if (await User.exists({ email })) {
        return res.status(409).json({
            error: "An account with this email already exists."
        });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await User.create({
        name,
        email,
        passwordHash
    });

    const token = jwt.sign(
        { userId: user._id },
        process.env.JWT_SECRET_KEY,
        { expiresIn: "7d" }
    );

    res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.status(201).json({
        user: {
            id: user._id,
            name: user.name,
            email: user.email,
            createdAt: user.createdAt
        }
    });
}

// Login user
export async function login(req, res) {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            error: "Email and password are required"
        });
    }

    const user = await User.findOne({ 
        email: email.trim().toLowerCase() 
    });

    console.log("Email received:", email);
console.log("User found:", !!user);

if (user) {
    console.log("Password hash exists:", !!user.passwordHash);

    const isMatch = await bcrypt.compare(
        password,
        user.passwordHash
    );

    console.log("Password matches:", isMatch);
}

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return res.status(401).json({
            error: "Invalid email or password"
        });
    }

    const token = jwt.sign(
        { userId: user._id },
        process.env.JWT_SECRET_KEY,
        { expiresIn: "7d" }
    );

    res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({
        user: {
            id: user._id,
            name: user.name,
            email: user.email,
            createdAt: user.createdAt
        }
    });
}

// Logout user
export async function logout(_req, res) {
    res.clearCookie("token", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/"
    });

    res.json({ ok: true });
}

// Get current user
export async function me(req, res) {
    const { _id: id, email, name, createdAt } = req.user;

    res.json({
        user: { id, name, email, createdAt }
    });
}
