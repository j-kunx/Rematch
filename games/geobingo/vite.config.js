import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";

const target = "http://localhost:3000";

export default {
  plugins: [
    sveltekit({
      adapter: adapter({ fallback: "index.html" }),
      paths: { base: "/geobingo", relative: false },
      alias: { $lib: "src/lib", $site: "../../server/public/assets" },
      // The components still use Svelte 4 syntax, which Svelte 5 runs as is.
      onwarn(warning, handler) {
        if (/^a11y|deprecated|perf_|self_closing/.test(warning.code)) return;
        handler(warning);
      },
    }),
  ],
  // `npm run dev -w games/geobingo` uses the running hub for login, config and game traffic.
  server: {
    proxy: {
      "/geobingo/socket.io": { target, ws: true },
      "/geobingo/config.js": target,
      "/api": target,
      "/assets": target,
      "/fonts": target,
    },
    // The site's stylesheet and characters live outside this folder.
    fs: { allow: ["../.."] },
  },
};
