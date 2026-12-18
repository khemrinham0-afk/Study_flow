import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

function isHttpsUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const useHttps = mode === 'https' || env.DEV_HTTPS === 'true'
  const secureDeployment = mode === 'production' || useHttps
  const port = Number(env.PORT || 5173)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port between 1 and 65535.')
  }
  const frontendUrl = env.FRONTEND_URL?.trim()
  if (secureDeployment && frontendUrl && !isHttpsUrl(frontendUrl)) {
    throw new Error('FRONTEND_URL must use HTTPS in HTTPS development and production modes.')
  }
  const apiBaseUrl = env.VITE_API_BASE_URL?.trim()
  if (apiBaseUrl && secureDeployment) {
    const secureApiUrl = (apiBaseUrl.startsWith('/') && !apiBaseUrl.startsWith('//')) || isHttpsUrl(apiBaseUrl)
    if (!secureApiUrl) {
      throw new Error('VITE_API_BASE_URL must be an HTTPS URL or same-origin path in HTTPS and production modes.')
    }
  }

  let https
  if (useHttps) {
    if (!env.SSL_CERT_FILE || !env.SSL_KEY_FILE) {
      throw new Error('HTTPS development requires SSL_CERT_FILE and SSL_KEY_FILE. See .env.example.')
    }
    try {
      https = {
        cert: readFileSync(resolve(process.cwd(), env.SSL_CERT_FILE)),
        key: readFileSync(resolve(process.cwd(), env.SSL_KEY_FILE)),
        minVersion: 'TLSv1.2',
      }
    } catch (error) {
      throw new Error(`Could not load the local TLS certificate or private key: ${error.message}`)
    }
  }

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: false,
        workbox: {
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          globPatterns: ['**/*.{html,js,mjs,css,ico,png,svg,webmanifest}'],
          navigateFallback: 'index.html',
          skipWaiting: true,
        },
      }),
    ],
    server: {
      host: env.DEV_HOST || 'localhost',
      port,
      strictPort: true,
      ...(https ? { https } : {}),
    },
  }
})
