import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import Signup3DButton from "../components/Signup3DButton";
import PasswordInput from "../components/PasswordInput";
import { validateEmail, validateName, validatePassword, validateRequired } from "../utils/validation";

export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const toast = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;

    const nextErrors = {};
    const nameError = validateName(name, { label: "Full name" });
    const emailError = validateEmail(email);
    const passwordError = validatePassword(password);
    const confirmError =
      validateRequired(confirmPassword, "Password confirmation") ||
      (password !== confirmPassword ? "Passwords do not match." : "");

    if (nameError) nextErrors.name = nameError;
    if (emailError) nextErrors.email = emailError;
    if (passwordError) nextErrors.password = passwordError;
    if (confirmError) nextErrors.confirmPassword = confirmError;

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setServerError("");
      return;
    }

    setLoading(true);
    setServerError("");

    try {
      await register(name, email, password);
      toast.success("Account created successfully. Please sign in.");
      navigate("/login");
    } catch (err) {
      const message = err.message || "Registration failed. Please try again.";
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

      <div className="relative w-full max-w-md rounded-2xl bg-white p-5 shadow-lg dark:bg-slate-800 sm:p-7">
        <h1 className="text-center text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
          Sign up
        </h1>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label htmlFor="register-name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
              Full name
            </label>
            <input
              id="register-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((current) => ({ ...current, name: undefined }));
              }}
              placeholder="Your full name"
              minLength={2}
              maxLength={100}
              required
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "register-name-error" : undefined}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm outline-none focus:border-violet-500"
            />
            {errors.name && (
              <p id="register-name-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.name}</p>
            )}
          </div>

          <div>
            <label htmlFor="register-email" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
              Email address
            </label>
            <input
              id="register-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrors((current) => ({ ...current, email: undefined }));
              }}
              placeholder="you@example.com"
              required
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "register-email-error" : undefined}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm outline-none focus:border-violet-500"
            />
            {errors.email && (
              <p id="register-email-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="register-password" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
              Password
            </label>
            <PasswordInput
              id="register-password"
              name="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setErrors((current) => ({ ...current, password: undefined }));
              }}
              placeholder="At least 8 characters"
              minLength={8}
              required
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "register-password-error" : undefined}
            />
            {errors.password && (
              <p id="register-password-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.password}</p>
            )}
          </div>

          <div>
            <label htmlFor="register-confirm-password" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
              Confirm password
            </label>
            <PasswordInput
              id="register-confirm-password"
              name="confirmPassword"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setErrors((current) => ({ ...current, confirmPassword: undefined }));
              }}
              placeholder="Enter your password again"
              required
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={errors.confirmPassword ? "register-confirm-password-error" : undefined}
            />
            {errors.confirmPassword && (
              <p id="register-confirm-password-error" className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.confirmPassword}</p>
            )}
          </div>

          {serverError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
              {serverError}
            </div>
          )}

          <Signup3DButton text="SIGN UP" loading={loading} disabled={loading} />
        </form>

        <p className="mt-4 text-center text-xs text-slate-600 dark:text-slate-300">
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-semibold text-violet-700 dark:text-violet-400 hover:underline"
          >
            Sign in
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
