import { Eye, EyeOff, Lock, Mail, ShieldCheck, User } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const ROLES = [
  {
    value: "customer",
    label: "Insurance Customer",
    desc: "Find and manage insurance policies.",
  },
  {
    value: "provider",
    label: "Healthcare Provider",
    desc: "Manage claims and patient workflow.",
  },
];

export default function Register() {
  const { register, loading } = useAuth();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  // Inputs stay read-only until the user clicks them, so the browser cannot autofill them.
  const [unlocked, setUnlocked] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "customer",
  });

  function update(key, value) {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (form.role === "admin") {
      setError("Administrator registration is not allowed.");
      return;
    }

    try {
      await register(form.full_name, form.email, form.password, form.role);
      navigate("/");
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not create your account.");
    }
  }

  return (
    <div className="min-h-screen flex bg-white">
      {/* Left side - project info */}
      <div className="hidden lg:flex lg:w-5/12 bg-brand-dark text-white flex-col justify-between p-12">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white rounded flex items-center justify-center">
              <ShieldCheck size={22} className="text-brand-dark" />
            </div>
            <span className="text-xl font-semibold">InsureSync AI</span>
          </div>

          <h1 className="text-4xl font-semibold mt-16 leading-snug">
            Create your
            <br />
            account
          </h1>
          <p className="mt-4 text-blue-100 max-w-sm">
            Register as a customer to get insurance plan recommendations, or as a provider to review claims and prior
            authorization requests.
          </p>

          <ul className="mt-10 space-y-3 text-sm text-blue-100">
            <li>&#10003; Upload your health documents</li>
            <li>&#10003; See your estimated health risk</li>
            <li>&#10003; Get the best matching plans</li>
            <li>&#10003; Track claim status in real time</li>
          </ul>
        </div>

        <p className="text-sm text-blue-200">Insurance Recommendations Platform</p>
      </div>

      {/* Right side - form */}
      <div className="flex-1 flex items-center justify-center p-6 bg-page">
        <div className="w-full max-w-sm bg-white border border-line rounded-md shadow-card p-8">
          <h2 className="text-2xl font-semibold text-dark">Register</h2>
          <p className="text-sm text-muted mt-1 mb-6">Fill in the details to create an account.</p>

          <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
            <div>
              <label className="text-sm font-medium text-dark-light">Full Name</label>
              <div className="relative mt-1">
                <User size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-light" />
                <input
                  name="insuresync-register-name"
                  autoComplete="off"
                  readOnly={!unlocked}
                  onFocus={() => setUnlocked(true)}
                  value={form.full_name}
                  onChange={(e) => update("full_name", e.target.value)}
                  placeholder="John Doe"
                  required
                  className="w-full pl-10 pr-3 py-2 text-sm rounded border border-gray-300 focus:border-brand outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-dark-light">Email</label>
              <div className="relative mt-1">
                <Mail size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-light" />
                <input
                  type="email"
                  name="insuresync-register-email"
                  autoComplete="off"
                  readOnly={!unlocked}
                  onFocus={() => setUnlocked(true)}
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  placeholder="you@example.com"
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
                  name="insuresync-register-secret"
                  autoComplete="new-password"
                  readOnly={!unlocked}
                  onFocus={() => setUnlocked(true)}
                  value={form.password}
                  onChange={(e) => update("password", e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                  minLength={6}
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

            <div>
              <label className="text-sm font-medium text-dark-light block mb-1">I am a</label>
              <div className="space-y-2">
                {ROLES.map((role) => (
                  <label
                    key={role.value}
                    className={`flex items-start gap-3 rounded border p-3 cursor-pointer ${
                      form.role === role.value ? "border-brand bg-brand-light" : "border-gray-300 hover:bg-gray-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="role"
                      checked={form.role === role.value}
                      onChange={() => update("role", role.value)}
                      className="mt-1 accent-blue-700"
                    />
                    <span>
                      <span className="block text-sm font-medium text-dark">{role.label}</span>
                      <span className="block text-xs text-muted">{role.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {error && (
              <div className="rounded border border-red-200 bg-danger-light px-3 py-2 text-sm text-danger">
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
              {loading ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <p className="text-sm text-muted text-center mt-6">
            Already have an account?{" "}
            <Link to="/login" className="text-brand font-medium hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
