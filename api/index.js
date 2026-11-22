import appModule from "../dist/index.cjs";
const { app, ready } = appModule;
export default async function handler(req, res) {
  try { await ready; } catch { return res.status(503).json({error:"Demo initialization unavailable"}); }
  return app(req,res);
}
