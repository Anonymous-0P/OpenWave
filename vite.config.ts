import tailwind from "@tailwindcss/vite";
import {
  defineConfig,
  loadEnv,
  type PreviewServer,
  type ViteDevServer,
} from "vite";
import { onRequest } from "./functions/api/youtube.ts";

function addSearch(server: ViteDevServer | PreviewServer) {
  const { mode, root } = server.config;
  const { YOUTUBE_API_KEY } = loadEnv(mode, root, "YOUTUBE_API_KEY");
  server.middlewares.use("/api/youtube", async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405).end();
      return;
    }
    const url = new URL("http://localhost/api/youtube");
    url.search = req.url?.split("?")[1] || "";
    const request = new Request(url, {
      method: req.method,
      headers: {
        "sec-fetch-site": String(req.headers["sec-fetch-site"] || ""),
        "x-openwave-search": String(req.headers["x-openwave-search"] || ""),
      },
    });
    const result = await onRequest({ request, env: { YOUTUBE_API_KEY } });
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(await result.text());
  });
}
export default defineConfig({
  base: "./",
  plugins: [
    tailwind(),
    {
      name: "openwave-youtube-search",
      configureServer: addSearch,
      configurePreviewServer: addSearch,
    },
  ],
});
