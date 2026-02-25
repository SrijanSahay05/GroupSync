import apiClient from './client'
import type { LoginCredentials, RegisterData, AuthTokens, User } from '@/types'

export interface RegisterResponse {
  user: User
  tokens: AuthTokens
}

export interface LoginResponse extends AuthTokens {
  user: User
}

export const authApi = {
  login: async (credentials: LoginCredentials): Promise<LoginResponse> => {
    const { data } = await apiClient.post('/auth/login/', credentials)
    return data
  },

  register: async (userData: RegisterData): Promise<RegisterResponse> => {
    const { data } = await apiClient.post('/auth/register/', userData)
    return data
  },

  logout: async (refreshToken: string): Promise<void> => {
    await apiClient.post('/auth/logout/', { refresh: refreshToken })
  },

  getProfile: async (): Promise<User> => {
    const { data } = await apiClient.get('/auth/profile/')
    return data
  },

  updateProfile: async (updates: Partial<Pick<User, 'first_name' | 'last_name'>>): Promise<User> => {
    const { data } = await apiClient.put('/auth/profile/', updates)
    return data
  },
}
