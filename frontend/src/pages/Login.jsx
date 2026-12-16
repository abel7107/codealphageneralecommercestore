import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import Signup3DButton from "../components/Signup3DButton";
import PasswordInput from "../components/PasswordInput";
import { validateEmail, validateRequired } from "../utils/validation";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;

    const nextErrors = {};
    const emailError = validateEmail(email);
    const passwordError = validateRequired(password, "Password");

    if (emailError) nextErrors.email = emailError;
    if (passwordError) nextErrors.password = passwordError;

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setServerError("");
      return;
    }

    setLoading(true);
    setServerError("");

    try {
      const response = await login(email, password);
      toast.success(location.state?.message || "Signed in successfully.");

      const from = location.state?.from || (
        response.user.role === "ADMIN" ? "/admin" : "/"
      );

      if (response.user.role === "ADMIN" && !location.state?.from) {
        navigate("/admin");
      } else {
        navigate(from);
      }
    } catch (err) {
      const message = err.message || "Login failed. Please try again.";
      setServerError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-50 px-4 py-8 dark:bg-slate-900 sm:py-12">
      {/* Animated ecommerce background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-20 -left-20 h-72 w-72 rounded-full bg-violet-300/30 dark:bg-violet-600/20 blur-3xl animate-float" />
        <div className="absolute top-1/3 -right-24 h-80 w-80 rounded-full bg-blue-300/30 dark:bg-blue-600/20 blur-3xl animate-float" style={{ animationDelay: "2s" }} />
        <div className="absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-emerald-300/30 dark:bg-emerald-600/20 blur-3xl animate-float" style={{ animationDelay: "4s" }} />
      </div>

      <div className="relative w-full max-w-sm rounded-2xl bg-white p-5 shadow-lg dark:bg-slate-800 sm:p-7">
        <h1 className="text-center text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
          Sign in
        </h1>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label htmlFor="login-email" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrors((current) => ({ ...current, email: undefined }));
              }}
              placeholder="you@example.com"
              required
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "login-email-error" : undefined}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm outline-none focus:border-violet-500"
            />
            {errors.email && (
              <p id="login-email-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
              Password
            </label>
            <PasswordInput
              id="login-password"
              name="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setErrors((current) => ({ ...current, password: undefined }));
              }}
              placeholder="Enter your password"
              required
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "login-password-error" : undefined}
            />
            {errors.password && (
              <p id="login-password-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.password}</p>
            )}
          </div>

          {serverError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
              {serverError}
            </div>
          )}

          <Signup3DButton
            text="SIGN IN"
            loadingText="Signing in..."
            loading={loading}
            disabled={loading}
          />
        </form>

        <p className="mt-4 text-center text-xs text-slate-600 dark:text-slate-300">
          Don't have an account?{" "}
          <Link
            to="/register"
            className="font-semibold text-violet-700 dark:text-violet-400 hover:underline"
          >
            Create account
          </Link>
        </p>

        <Link
          to="/"
          className="mt-3 block text-center text-xs text-slate-500 dark:text-slate-400 hover:text-violet-700 dark:hover:text-violet-400"
        >
          ← Back to Shopora
        </Link>
      </div>
    </div>
  );
}
