export type JwtPayload = {
  sub: string;
  email: string;
  organizationId: string | null;
  roles: string[];
  permissions: string[];
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
};

export type AuthenticatedUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  organizationId: string | null;
  emailVerified: boolean;
  roles: string[];
  permissions: string[];
  primaryRole: string;
};
