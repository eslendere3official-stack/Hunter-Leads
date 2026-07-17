import { prisma } from '@hunter-leads/database';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { env } from './config/env.js';

const allowedEmails = new Set(
  env.AUTH_ALLOWED_EMAILS.split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
);

export const googleAuthEnabled = Boolean(
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET,
);

export const auth = betterAuth({
  appName: 'Hunter Leads',
  baseURL: env.AUTH_BASE_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_ORIGIN],
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: !env.AUTH_ALLOW_PASSWORD_SIGNUP,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  account: {
    encryptOAuthTokens: true,
    accountLinking: {
      enabled: true,
      trustedProviders: ['google', 'email-password'],
      allowDifferentEmails: false,
      disableImplicitLinking: true,
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if (
            !env.AUTH_ALLOW_PUBLIC_REGISTRATION &&
            !allowedEmails.has(user.email.toLowerCase())
          ) {
            throw new APIError('FORBIDDEN', {
              message: 'Este correo no tiene una invitación activa.',
            });
          }
          return { data: user };
        },
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  socialProviders: googleAuthEnabled
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID!,
          clientSecret: env.GOOGLE_CLIENT_SECRET!,
          prompt: 'select_account',
        },
      }
    : {},
  advanced: {
    useSecureCookies: env.NODE_ENV === 'production',
  },
});
