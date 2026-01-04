import type { Request, Response, NextFunction } from "express";
import { createRemoteJWKSet, jwtVerify, errors, JWTPayload } from "jose";
import { config } from "../config/index.js";

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    roles: string[];
    permissions: string[];
    sessionId?: string;
  };
}

// JWT Configuration
const ISSUER = "auth-service";
const AUDIENCE = "ecomm-platform";

// JWKS remote set (fetches and caches keys automatically)
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJWKS() {
  if (!jwks) {
    const jwksUrl = new URL(`${config.AUTH_SERVICE_URL}/auth/.well-known/jwks.json`);
    jwks = createRemoteJWKSet(jwksUrl);
  }
  return jwks;
}

interface TokenPayload extends JWTPayload {
  sub: string;
  email: string;
  roles: string[];
  permissions: string[];
  sessionId?: string;
}

async function verifyAccessToken(token: string): Promise<TokenPayload | null> {
  try {
    const { payload } = await jwtVerify<TokenPayload>(token, getJWKS(), {
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    return {
      ...payload,
      sub: payload.sub!,
      email: payload.email || "",
      roles: payload.roles || [],
      permissions: payload.permissions || [],
    };
  } catch (error) {
    if (error instanceof errors.JWTExpired) {
      console.log("Access token expired");
    }
    return null;
  }
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  // Method 1: Gateway headers (x-user-*)
  const userId = req.headers["x-user-id"] as string;
  const userEmail = req.headers["x-user-email"] as string;
  const userRoles = req.headers["x-user-roles"] as string;
  const userPermissions = req.headers["x-user-permissions"] as string;

  if (userId) {
    req.user = {
      id: userId,
      email: userEmail || "",
      roles: userRoles ? JSON.parse(userRoles) : [],
      permissions: userPermissions ? JSON.parse(userPermissions) : [],
    };
    next();
    return;
  }

  // Method 2: JWT from cookie
  const cookieToken = req.cookies?.access_token;
  if (cookieToken) {
    const payload = await verifyAccessToken(cookieToken);
    if (payload) {
      req.user = {
        id: payload.sub,
        email: payload.email,
        roles: payload.roles,
        permissions: payload.permissions,
        sessionId: payload.sessionId,
      };
      next();
      return;
    }
  }

  // Method 3: Bearer token
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    const payload = await verifyAccessToken(token);
    if (payload) {
      req.user = {
        id: payload.sub,
        email: payload.email,
        roles: payload.roles,
        permissions: payload.permissions,
        sessionId: payload.sessionId,
      };
      next();
      return;
    }
  }

  res.status(401).json({
    success: false,
    error: {
      code: "UNAUTHORIZED",
      message: "Authentication required",
    },
  });
}

const ADMIN_ROLES = ["admin", "ADMIN", "SUPER_ADMIN", "STAFF"];

export function isAdmin(roles: string[] | undefined): boolean {
  return roles?.some((role) => ADMIN_ROLES.includes(role)) ?? false;
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "Authentication required",
      },
    });
    return;
  }

  if (!isAdmin(req.user.roles)) {
    res.status(403).json({
      success: false,
      error: {
        code: "FORBIDDEN",
        message: "Admin access required",
      },
    });
    return;
  }

  next();
}
