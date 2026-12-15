// Only the synthetic workspace can opt in. Use an explicit list of test inboxes.
export function allowed(config, env, email) {
  if (config?.mode !== "synthetic" || env.VERCEL_ENV === "production" ||
      env.PORTFOLIO_TEST_OTP !== "enabled" || typeof email !== "string") return false;
  const address = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+$/.test(address) && address.length <= 254 &&
    (env.PORTFOLIO_TEST_INBOXES || "").split(",").some(entry => entry.trim().toLowerCase() === address);
}

export async function issueCode(config, env, request, email, invited = false) {
  if (!allowed(config, env, email)) return "disabled";
  try {
    const res = await request("/auth/v1/otp", undefined, {
      email: email.trim().toLowerCase(), create_user: invited === true,
    });
    return res.ok ? "requested" : "retry";
  } catch {
    return "retry";
  }
}

export async function confirmCode(config, env, request, email, code) {
  if (!allowed(config, env, email) || !/^\d{6,10}$/.test(code)) return null;
  const address = email.trim().toLowerCase();
  try {
    const res = await request("/auth/v1/verify", undefined, {
      type: "email", email: address, token: code,
    });
    if (!res.ok) return null;
    const result = await res.json();
    if (typeof result.access_token !== "string" || !result.access_token ||
        !Number.isSafeInteger(result.expires_in) || result.expires_in <= 0 ||
        !result.user?.id) return null;
    const verified = await request("/auth/v1/user", result.access_token);
    if (!verified.ok) return null;
    const user = await verified.json();
    if (!user.email_confirmed_at || user.id !== result.user.id ||
        user.email?.toLowerCase() !== address) return null;
    return {token:result.access_token, maxAge:Math.min(1800,result.expires_in)};
  } catch {
    return null;
  }
}
