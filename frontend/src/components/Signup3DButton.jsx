import { LoaderCircle } from "lucide-react";
import "./Signup3DButton.css";

export default function Signup3DButton({ text = "SIGN UP", loadingText = "Creating account...", onClick, disabled = false, loading = false, type = "submit" }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`signup3d-btn ${disabled || loading ? "signup3d-btn--disabled" : ""}`}
      aria-label={text}
    >
      <span className="signup3d-circle" aria-hidden="true">
        <span className="signup3d-chevron">{"\u00BB"}</span>
      </span>
      <span className="signup3d-text">
        {loading ? loadingText : text}
      </span>
      {loading && <LoaderCircle size={18} className="signup3d-spinner" />}
    </button>
  );
}
