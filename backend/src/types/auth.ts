export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface JWTPayload {
  userId: string;
  email: string;
}
