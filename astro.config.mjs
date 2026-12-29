import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';

// Vercel men-set environment variable VERCEL=1 saat build.
// Di Vercel gunakan adapter Vercel (serverless + Build Output API),
// secara lokal tetap pakai adapter Node standalone (untuk `astro preview`).
const isVercel = Boolean(process.env.VERCEL);

// https://astro.build/config
export default defineConfig({
  output: 'server',
  // Batasi durasi function agar request macet tidak menahan slot/anggaran
  // komputasi terlalu lama ketika traffic sedang tinggi.
  adapter: isVercel ? vercel({ maxDuration: 10 }) : node({ mode: 'standalone' }),
  site: 'https://xclips-liard.vercel.app',
  // Astro origin check complements the explicit Origin and Fetch Metadata checks in middleware.
  security: {
    checkOrigin: true,
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data: blob: https: http:",
        "media-src 'self' blob: https: http:",
        "worker-src 'self' blob:",
        "connect-src 'self' https: http: wss: ws:",
        "frame-src 'self' https: http:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
      scriptDirective: {
        resources: ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://cdn.jsdelivr.net', 'https://bancadeltempoidea.org'],
      },
      styleDirective: {
        resources: ["'self'", "'unsafe-inline'"],
      },
    },
  },
  devToolbar: {
    enabled: false,
  },
  vite: {
    plugins: [tailwindcss()],
    server: {
      allowedHosts: ['batting-pendant-showroom.ngrok-free.dev', '.ngrok-free.dev'],
    },
  },
});
