/** @type {(phase: string) => import('next').NextConfig} */
const nextConfig = (phase) => ({
  distDir: phase === "phase-development-server" ? ".next-dev" : ".next",
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
});

export default nextConfig;
