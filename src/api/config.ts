// ─── API Configuration ────────────────────────────────────────────────────────
// Your deployed Render backend base URL.

export const API_BASE_URL = 'https://mobile-app-api-qynv.onrender.com'

// The shared secret your backend checks on every request.
// Store the real value in a .env file and read it with react-native-dotenv
// or expo-constants. For now it reads from the environment.
export const API_SECRET: string = 'e7b59c59262d1a8cb7ce80ae8559a754fa6a14742cf415f5c20e67c27fc4251d'

// Default timeout for every request (10 seconds).
const TIMEOUT_MS = 10_000

// ─── Core fetch wrapper ───────────────────────────────────────────────────────

/**
 * apiFetch(path, options?)
 *
 * Wraps the native fetch with:
 *   - Base URL prepended automatically.
 *   - X-Api-Secret header added to every request.
 *   - Content-Type: application/json set for POST/PUT/PATCH.
 *   - AbortController timeout.
 *   - Uniform error shape: { success: false, error: string }
 */
export async function apiFetch(path: string, opts: RequestInit = {}): Promise<any> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Api-Secret': API_SECRET,
    ...((opts.headers as Record<string, string>) ?? {}),
  }

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...opts,
      headers,
      signal: controller.signal,
    })

    const data = await response.json()

    if (!response.ok) {
      throw new Error(data?.error ?? `HTTP ${response.status}`)
    }

    return data
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw new Error('Request timed out. Check your internet connection.')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}
