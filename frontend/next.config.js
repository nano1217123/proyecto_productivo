/** @type {import('next').NextConfig} */
const nextConfig = {
  // Docker usa la salida standalone. Vercel empaqueta con su propio adaptador.
  output: process.env.VERCEL === '1' ? undefined : 'standalone',
  async rewrites() {
    const configuredUrl = process.env.BACKEND_URL?.trim() || process.env.NEXT_PUBLIC_API_URL?.trim()
    if (process.env.VERCEL === '1') {
      const backend = URL.parse(configuredUrl || '')
      if (!backend || backend.protocol !== 'https:' ||
          backend.username || backend.password || backend.pathname !== '/' ||
          backend.search || backend.hash || !backend.hostname.includes('.') ||
          /^(?:[\d.]+)$|(?:^|\.)localhost\.?$/i.test(backend.hostname)) {
        throw new Error('Configura BACKEND_URL con el origen HTTPS del backend en Vercel.')
      }
    }
    const backendUrl = (configuredUrl || 'http://localhost:4000').replace(/\/+$/, '')
    return [
      { source: '/api/:path*', destination: `${backendUrl}/api/:path*` },
    ]
  },
}

module.exports = nextConfig
