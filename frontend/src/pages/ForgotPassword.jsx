import { ArrowLeft, Car, CheckCircle2, Eye, EyeOff, Heart, House, Lock, Mail, Shield, Umbrella, User } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/client";
import "./login.css";
import "./forgot.css";

export default function ForgotPassword() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  // inputs are read only until the user clicks, so the browser can't autofill them
  const [unlocked, setUnlocked] = useState(false);
  const noFill = { readOnly: !unlocked, onFocus: () => setUnlocked(true) };

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await api.post("/auth/reset-password", {
        email: email.trim(),
        full_name: fullName.trim(),
        new_password: newPassword,
      });
      setSuccess(true);
      setTimeout(() => navigate("/login"), 2500);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(
        typeof detail === "string"
          ? detail
          : "Could not reach the server. Make sure the backend is running."
      );
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full pl-10 pr-3 py-2 text-sm rounded border border-gray-300 focus:border-brand outline-none";

  return (
    <div className="login-right min-h-screen flex items-center justify-center p-6">
      <div className="bg-slide s1"></div>
      <div className="bg-slide s2"></div>
      <div className="bg-slide s3"></div>
      <div className="bg-overlay"></div>
            <div className="bg-overlay"></div>

      {/* animated background: glowing blobs, bubbles and floating icons */}
      <span className="blob bl1"></span>
      <span className="blob bl2"></span>
      <span className="bubble b1"></span>
      <span className="bubble b2"></span>
      <span className="bubble b3"></span>
      <span className="bubble b4"></span>
      <span className="bubble b5"></span>
      <Shield size={46} className="float-icon fi1" />
      <Heart size={38} className="float-icon fi2" />
      <Umbrella size={42} className="float-icon fi3" />
      <Car size={40} className="float-icon fi4" />
      <House size={36} className="float-icon fi5" />
      <Shield size={30} className="float-icon fi6" />

      <div className="login-card w-full max-w-sm border border-line rounded-md shadow-card p-8"></div>

      <div className="login-card w-full max-w-sm border border-line rounded-md shadow-card p-8">
        {success ? (
          <div className="text-center py-4">
            <CheckCircle2 size={48} className="mx-auto text-green-600" />
            <h2 className="text-xl font-semibold text-dark mt-4">Password updated</h2>
            <p className="text-sm text-muted mt-2">Taking you to the login page...</p>
            <Link to="/login" className="btn-primary inline-block mt-5 px-6 py-2">
              Go to Login
            </Link>
          </div>
        ) : (
          <>
            <h2 className="text-2xl font-semibold text-dark">Reset password</h2>
            <p className="text-sm text-muted mt-1 mb-6">
              Enter the email and full name you registered with, then choose a new password.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
              <div>
                <label className="text-sm font-medium text-dark-light">Email</label>
                <div className="relative mt-1">
                  <Mail size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-light" />
                  <input
                    type="email"
                    name="insuresync-reset-email"
                    autoComplete="off"
                    {...noFill}
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-dark-light">Full name</label>
                <div className="relative mt-1">
                  <User size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-light" />
                  <input
                    type="text"
                    name="insuresync-reset-fullname"
                    autoComplete="off"
                    {...noFill}
                    placeholder="Name used at registration"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-dark-light">New password</label>
                <div className="relative mt-1">
                  <Lock size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-light" />
                  <input
                    type={showPassword ? "text" : "password"}
                    name="insuresync-reset-newsecret"
                    autoComplete="new-password"
                    {...noFill}
                    placeholder="At least 6 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    className={inputClass + " pr-10"}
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

              <div>
                <label className="text-sm font-medium text-dark-light">Confirm new password</label>
                <div className="relative mt-1">
                  <Lock size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-light" />
                  <input
                    type={showPassword ? "text" : "password"}
                    name="insuresync-reset-confirmsecret"
                    autoComplete="new-password"
                    {...noFill}
                    placeholder="Repeat the new password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                    className={inputClass}
                  />
                </div>
              </div>

              {error && (
                <div className="rounded border border-red-200 bg-danger-light px-3 py-2 text-sm text-danger">
                  {error}
                </div>
              )}

              <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
                {loading ? "Updating..." : "Reset Password"}
              </button>
            </form>

            <Link
              to="/login"
              className="flex items-center justify-center gap-1 text-sm text-brand hover:underline mt-6"
            >
              <ArrowLeft size={15} /> Back to login
            </Link>
          </>
        )}
      </div>
    </div>
  );
}