import { Activity, Bot, ClipboardCheck, Eye, EyeOff, Lock, Mail, TrendingUp } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./Login.css";

// logo: a shield with a heartbeat line
function Logo() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
      <path d="M32 4 L54 12 V30 C54 44 44 54 32 60 C20 54 10 44 10 30 V12 Z" fill="currentColor" />
      <path
        className="beat"
        pathLength="100"
        d="M17 33 H25 L29 23 L35 43 L39 33 H47"
        stroke="#ffffff"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Login() {
  const { login, loading } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");

  // inputs are read only until the user clicks, so the browser can't autofill them
  const [unlocked, setUnlocked] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    try {
      await login(email, password);
      if (remember) {
        localStorage.setItem("remember", "true");
      }
      navigate("/");
    } catch (err) {
      setError(err?.response?.data?.detail || "Invalid Email or Password.");
    }
  }

  return (
    <div className="min-h-screen flex bg-white">
      {/* Left side - logo and animation */}
      <div className="login-left hidden lg:flex lg:w-5/12">
        <div className="glow glow-one"></div>
        <div className="glow glow-two"></div>

        {/* small cards showing what the project does */}
        <div className="chip c1"><Activity size={16} /> Health Risk Prediction</div>
        <div className="chip c2"><TrendingUp size={16} /> Best Plan Ranking</div>
        <div className="chip c3"><ClipboardCheck size={16} /> Claims Tracking</div>
        <div className="chip c4"><Bot size={16} /> AI Insurance Advisor</div>

        <div className="login-content">
          <div className="logo-wrap">
            <span className="ring"></span>
            <span className="ring two"></span>
            <span className="ring three"></span>
            <div className="logo-box">
              <Logo />
            </div>
          </div>

          <h1 className="brand-name">InsureSync AI</h1>
          <p className="tagline">Insure smarter, powered by AI</p>
        </div>
      </div>

      {/* Right side - form */}
      <div className="login-right flex-1 flex items-center justify-center p-6">
        {/* background images and bubbles */}
        <div className="bg-slide s1"></div>
        <div className="bg-slide s2"></div>
        <div className="bg-slide s3"></div>
        <div className="bg-overlay"></div>
        <span className="bubble b1"></span>
        <span className="bubble b2"></span>
        <span className="bubble b3"></span>
        <span className="bubble b4"></span>
        <span className="bubble b5"></span>

        <div className="login-card w-full max-w-sm border border-line rounded-md shadow-card p-8">
          <h2 className="text-2xl font-semibold text-dark">Login</h2>
          <p className="text-sm text-muted mt-1 mb-6">Enter your account details to continue.</p>

          <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
            <div>
              <label className="text-sm font-medium text-dark-light">Email</label>
              <div className="relative mt-1">
                <Mail size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-light" />
                <input
                  type="email"
                  name="insuresync-login-email"
                  autoComplete="off"
                  readOnly={!unlocked}
                  onFocus={() => setUnlocked(true)}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full pl-10 pr-3 py-2 text-sm rounded border border-gray-300 focus:border-brand outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-dark-light">Password</label>
              <div className="relative mt-1">
                <Lock size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-light" />
                <input
                  type={showPassword ? "text" : "password"}
                  name="insuresync-login-secret"
                  autoComplete="new-password"
                  readOnly={!unlocked}
                  onFocus={() => setUnlocked(true)}
                  placeholder="Your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full pl-10 pr-10 py-2 text-sm rounded border border-gray-300 focus:border-brand outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2 cursor-pointer text-muted">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="accent-blue-700"
                />
                Remember me
              </label>
              <Link to="/forgot-password" className="text-brand hover:underline">
                Forgot password?
              </Link>
            </div>

            {error && (
              <div className="rounded border border-red-200 bg-danger-light px-3 py-2 text-sm text-danger">
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="text-sm text-muted text-center mt-6">
            Don't have an account?{" "}
            <Link to="/register" className="text-brand font-medium hover:underline">
              Register
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
