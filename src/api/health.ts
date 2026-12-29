import { API_BASE_URL } from './config'

// ─── Health API ───────────────────────────────────────────────────────────────
// /api/health is excluded from the API secret check intentionally.

export interface HealthResponse {
  status: 'ok' | 'degraded'
  connected: boolean
  timestamp?: string
  error?: string
}

/**
 * Check if the backend is online and the database is connected.
 */
export async function checkHealth(): Promise<HealthResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/health`, {
      headers: { 'Content-Type': 'application/json' },
    })
    return await response.json()
  } catch {
    return { status: 'degraded', connected: false, error: 'Network unreachable' }
  }
}
