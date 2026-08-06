import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route for Roblox username verification (CORS-Proof Server Proxy)
  app.get("/api/roblox-checker", async (req: express.Request, res: express.Response) => {
    const username = req.query.username as string;
    const cleanUsername = username ? username.trim().replace(/^@/, '') : '';

    if (!cleanUsername || cleanUsername.length < 3) {
      return res.status(400).json({ success: false, message: 'Username terlalu pendek' });
    }

    try {
      // Request Server-to-Server (Bebas CORS Browser)
      const robloxRes = await fetch('https://users.roblox.com/v1/usernames/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usernames: [cleanUsername],
          excludeBannedUsers: true
        })
      });

      if (!robloxRes.ok) {
        return res.status(robloxRes.status).json({ success: false, message: 'Roblox API Error' });
      }

      const data = (await robloxRes.json()) as any;
      const robloxUser = data.data?.[0];

      if (!robloxUser || !robloxUser.id) {
        return res.status(404).json({ success: false, message: 'Username tidak ditemukan di Roblox' });
      }

      // Direct Roblox CDN Avatar Headshot URL (CORS-free & high-performance)
      const avatarUrl = `https://www.roblox.com/headshot-thumbnail/image?userId=${robloxUser.id}&width=150&height=150&format=png`;

      return res.status(200).json({
        success: true,
        data: {
          userId: robloxUser.id,
          username: robloxUser.name,
          displayName: robloxUser.displayName,
          avatarUrl: avatarUrl
        }
      });

    } catch (error: any) {
      console.error('Server Internal Roblox Checker Error:', error);
      return res.status(500).json({ success: false, message: error.message || 'Server Error' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
