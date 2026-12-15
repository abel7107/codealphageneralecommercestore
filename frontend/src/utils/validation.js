export const MAX_EMAIL_LENGTH = 254;
export const MIN_PASSWORD_BYTES = 8;
export const MAX_PASSWORD_BYTES = 72;

export function utf8ByteLength(value) {
  return new TextEncoder().encode(String(value ?? "")).length;
}

export function validateRequired(value, label) {
  return String(value ?? "").trim() ? "" : `${label} is required.`;
}

export function validateMaxLength(value, max, label) {
  if (String(value ?? "").length <= max) return "";
  return `${label} must be ${max} characters or fewer.`;
}

export function validateName(
  value,
  { label = "Name", min = 2, max = 100 } = {}
) {
  const requiredError = validateRequired(value, label);
  if (requiredError) return requiredError;

  const trimmedLength = String(value).trim().length;
  const maxError = validateMaxLength(value, max, label);
  if (maxError) return maxError;

  if (trimmedLength < min) {
    return `${label} must be at least ${min} characters.`;
  }

  return "";
}

export function isValidEmail(value) {
  const email = String(value ?? "").trim();
  return (
    email.length > 0 &&
    email.length <= MAX_EMAIL_LENGTH &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

export function validateEmail(value, { required = true } = {}) {
  const email = String(value ?? "").trim();

  if (!email) {
    return required ? "Email is required." : "";
  }

  if (email.length > MAX_EMAIL_LENGTH) {
    return `Email must be ${MAX_EMAIL_LENGTH} characters or fewer.`;
  }

  if (!isValidEmail(email)) {
    return "Enter a valid email address.";
  }

  return "";
}

export function validatePassword(
  value,
  { required = true, minBytes = MIN_PASSWORD_BYTES, maxBytes = MAX_PASSWORD_BYTES } = {}
) {
  const password = String(value ?? "");

  if (!password) {
    return required ? "Password is required." : "";
  }

  const bytes = utf8ByteLength(password);

  if (bytes < minBytes) {
    return `Password must be at least ${minBytes} bytes.`;
  }

  if (bytes > maxBytes) {
    return `Password must be ${maxBytes} bytes or fewer.`;
  }

  return "";
}

export function validateNumber(
  value,
  { label = "Value", min = -Infinity, max = Infinity, integer = false } = {}
) {
  if (value === "" || value === null || value === undefined) {
    return `${label} is required.`;
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return `${label} must be a number.`;
  }

  if (integer && !Number.isInteger(number)) {
    return `${label} must be a whole number.`;
  }

  if (number < min) {
    return min === 0
      ? `${label} cannot be negative.`
      : `${label} must be at least ${min}.`;
  }

  if (number > max) {
    return `${label} must be at most ${max}.`;
  }

  return "";
}

export function validatePrice(value, { label = "Price" } = {}) {
  const error = validateNumber(value, { label });
  if (error) return error;

  return Number(value) > 0 ? "" : `${label} must be greater than 0.`;
}

export function validateStock(value, { label = "Stock" } = {}) {
  return validateNumber(value, { label, min: 0, integer: true });
}

export function validateShippingFee(value) {
  return validateNumber(value, {
    label: "Shipping fee",
    min: 0,
  });
}
