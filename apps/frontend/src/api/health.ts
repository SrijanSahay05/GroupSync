import apiClient from './client'

export interface HealthStatus {
  status: 'healthy' | 'degraded'
  timestamp: string
  version: string
  services: {
    database: string
    redis: string
    celery: string
    ollama: string
  }
}

export const healthApi = {
  check: async (): Promise<HealthStatus> => {
    const { data } = await apiClient.get('/health/')
    return data
  },
}
