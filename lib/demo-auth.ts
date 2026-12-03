// Evaluate on the server so VERCEL_ENV does not need to enter the client bundle.
export function allowDemoAuth() {
  return process.env.NODE_ENV !== "production" && process.env.VERCEL_ENV !== "production";
}
