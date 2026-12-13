

import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
    MailIcon,
    LockIcon,
    UserIcon,
    ArrowRight,
    Sparkles,
    ShieldCheck,
    Zap,
    Bot
} from "lucide-react";
import toast from "react-hot-toast";

import { Input } from "../components/ui/Input.jsx";
import { Button } from "../components/ui/Button.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export function LoginPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const { login, signup } = useAuth();

    const [isRegister, setIsRegister] = useState(false);
    const [form, setForm] = useState({
        name: "",
        email: "",
        password: ""
    });
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const updateField = (key, value) => {
        setForm((prev) => ({
            ...prev,
            [key]: value
        }));
    };

    const switchMode = () => {
        setIsRegister((prev) => !prev);
        setError("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        const email = form.email.trim().toLowerCase();

        if (isRegister) {
            if (form.name.trim().length < 2) {
                return setError("Name must be at least 2 characters.");
            }

            if (!email) {
                return setError("Please enter your email.");
            }

            if (form.password.length < 8) {
                return setError("Password must be at least 8 characters.");
            }
        } else {
            if (!email || !form.password) {
                return setError("Please enter your email and password.");
            }
        }

        setIsLoading(true);

        try {
            if (isRegister) {
                // Correct argument order: email, password, name
                await signup(email, form.password, form.name.trim());

                toast.success("Account created successfully!");
            } else {
                await login(email, form.password);

                toast.success("Welcome back!");
            }

            const redirectTo = location.state?.from?.pathname || "/";
            navigate(redirectTo, { replace: true });

        } catch (err) {
            setError(
                err.response?.data?.error ||
                err.message ||
                "Something went wrong. Please try again."
            );
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <main className="auth-page min-h-screen bg-[#050816] text-white">

            {/* Animated background */}
            <div className="auth-background">
                <div className="auth-grid" />
                <div className="glow-orb orb-one" />
                <div className="glow-orb orb-two" />
                <div className="glow-orb orb-three" />
            </div>

            <div className="relative z-10 min-h-screen grid lg:grid-cols-2">

                {/* LEFT BRAND SECTION */}
                <section className="auth-hero hidden lg:flex flex-col justify-between p-12 xl:p-16">

                    <div className="auth-brand flex items-center gap-3">
                        <div className="brand-icon">
                            <img
                                src="/logo.svg"
                                alt="GreatBot"
                                className="w-9 h-9"
                            />
                        </div>

                        <span className="text-3xl font-bold tracking-tight">
                            Great<span className="text-blue-400">Bot</span>
                        </span>
                    </div>

                    <div className="hero-content max-w-xl">

                        <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/20 bg-blue-400/10 px-4 py-2 text-xs text-blue-300 mb-7">
                            <Sparkles size={14} />
                            YOUR INTELLIGENT AUTOMATION PLATFORM
                        </div>

                        <h1 className="text-5xl xl:text-6xl font-bold leading-[1.15] tracking-tight">
                            Build smarter.
                            <br />
                            Work faster.
                            <br />
                            <span className="hero-gradient">
                                Think beyond.
                            </span>
                        </h1>

                        <p className="mt-7 max-w-md text-base leading-8 text-slate-400">
                            Meet your next generation AI workspace.
                            Create intelligent agents, automate complex
                            workflows, and turn your ideas into action.
                        </p>

                        {/* Feature cards */}
                        <div className="mt-12 grid grid-cols-2 gap-4">

                            <div className="feature-card">
                                <div className="feature-icon">
                                    <Bot size={20} />
                                </div>
                                <h3>AI Agents</h3>
                                <p>Intelligent task automation</p>
                            </div>

                            <div className="feature-card">
                                <div className="feature-icon">
                                    <Zap size={20} />
                                </div>
                                <h3>Fast Workflow</h3>
                                <p>Get more done in less time</p>
                            </div>

                        </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>© 2026 GreatBot. All rights reserved.</span>

                        <div className="flex items-center gap-2">
                            <ShieldCheck size={15} />
                            Secure authentication
                        </div>
                    </div>
                </section>

                {/* RIGHT AUTH SECTION */}
                <section className="flex items-center justify-center p-5 sm:p-8 lg:p-12">

                    <div className="auth-card w-full max-w-md">

                        {/* Mobile logo */}
                        <div className="flex lg:hidden items-center justify-center gap-3 mb-10">
                            <img
                                src="/logo.svg"
                                alt="GreatBot"
                                className="w-9 h-9"
                            />
                            <span className="text-3xl font-bold">
                                Great<span className="text-blue-400">Bot</span>
                            </span>
                        </div>

                        <div className="mb-8">

                            <div className="auth-top-icon">
                                {isRegister ? (
                                    <Sparkles size={25} />
                                ) : (
                                    <LockIcon size={25} />
                                )}
                            </div>

                            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-blue-400 mb-3">
                                {isRegister ? "GET STARTED" : "WELCOME BACK"}
                            </p>

                            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
                                {isRegister
                                    ? "Create your account"
                                    : "Sign in to GreatBot"}
                            </h2>

                            <p className="mt-3 text-sm leading-6 text-slate-400">
                                {isRegister
                                    ? "Create your account and start building intelligent workflows."
                                    : "Enter your credentials to access your AI workspace."}
                            </p>
                        </div>

                        {/* Form */}
                        <form onSubmit={handleSubmit} className="space-y-5">

                            {error && (
                                <div className="auth-error" role="alert">
                                    {error}
                                </div>
                            )}

                            <div className="auth-fields" key={isRegister ? "register" : "login"}>

                                {isRegister && (
                                    <div className="auth-field">
                                        <Input
                                            label="Full Name"
                                            icon={UserIcon}
                                            placeholder="Abhay Dilip Patere"
                                            value={form.name}
                                            onChange={(e) =>
                                                updateField("name", e.target.value)
                                            }
                                            autoComplete="name"
                                            required
                                        />
                                    </div>
                                )}

                                <div className="auth-field">
                                    <Input
                                        label="Email Address"
                                        type="email"
                                        icon={MailIcon}
                                        placeholder="you@example.com"
                                        value={form.email}
                                        onChange={(e) =>
                                            updateField("email", e.target.value)
                                        }
                                        autoComplete="email"
                                        required
                                    />
                                </div>

                                <div className="auth-field">
                                    <Input
                                        label="Password"
                                        type="password"
                                        icon={LockIcon}
                                        placeholder="Enter your password"
                                        value={form.password}
                                        onChange={(e) =>
                                            updateField("password", e.target.value)
                                        }
                                        autoComplete={
                                            isRegister
                                                ? "new-password"
                                                : "current-password"
                                        }
                                        required
                                    />
                                </div>

                            </div>

                            <Button
                                type="submit"
                                variant="primary"
                                className="auth-submit w-full h-12"
                                isLoading={isLoading}
                            >
                                <span className="flex items-center justify-center gap-2 font-semibold">
                                    {isRegister ? "Create Account" : "Sign In"}
                                    {!isLoading && <ArrowRight size={17} />}
                                </span>
                            </Button>

                        </form>

                        {/* Switch login / register */}
                        <div className="mt-8 text-center">

                            <p className="text-sm text-slate-400">
                                {isRegister
                                    ? "Already have an account?"
                                    : "Don't have an account yet?"}

                                <button
                                    type="button"
                                    onClick={switchMode}
                                    className="ml-2 font-semibold text-blue-400 hover:text-blue-300 transition-colors"
                                >
                                    {isRegister ? "Sign in" : "Create account"}
                                </button>
                            </p>

                        </div>

                        <div className="mt-9 flex items-center justify-center gap-2 text-xs text-slate-500">
                            <ShieldCheck size={15} />
                            Your workspace is protected and secure.
                        </div>

                    </div>
                </section>

            </div>
        </main>
    );
}

export default LoginPage;
