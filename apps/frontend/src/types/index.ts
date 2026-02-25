export interface User {
  id: string
  email: string
  first_name: string
  last_name: string
  full_name: string
  date_joined: string
}

export interface AuthTokens {
  access: string
  refresh: string
}

export interface LoginCredentials {
  email: string
  password: string
}

export interface RegisterData {
  email: string
  password: string
  password_confirm: string
  first_name?: string
  last_name?: string
}

export interface ApiError {
  error: boolean
  status_code: number
  detail: unknown
}
