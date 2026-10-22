import "server-only";
import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { db, mongoClient } from "./db";
import { env } from "./env";
import { sendEmail } from "./email";
import { audit } from "./audit";

const googleEnabled = Boolean(env.googleClientId && env.googleClientSecret);

export const auth = betterAuth({
  appName: "BorrowHere",
  database: mongodbAdapter(db, { client: mongoClient }),
  baseURL: env.authUrl,
  secret: env.authSecret,
  trustedOrigins: [env.siteUrl],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    requireEmailVerification: false,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Reset your BorrowHere password",
        text: `Reset your BorrowHere password using this link: ${url}\n\nIf you did not request this, you can ignore this email.`,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Verify your BorrowHere email",
        text: `Verify your BorrowHere email using this link: ${url}\n\nThe link expires in one hour.`,
      });
    },
  },
  socialProviders: googleEnabled
    ? {
        google: {
          clientId: env.googleClientId!,
          clientSecret: env.googleClientSecret!,
          prompt: "select_account",
        },
      }
    : {},
  account: {
    encryptOAuthTokens: true,
    accountLinking: {
      enabled: true,
      trustedProviders: ["google", "email-password"],
      allowDifferentEmails: false,
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
      strategy: "jwt",
    },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60 * 10, max: 5 },
      "/request-password-reset": { window: 60 * 10, max: 5 },
      "/reset-password": { window: 60 * 10, max: 5 },
    },
  },
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      const newSession = ctx.context.newSession;
      if (!newSession) return;
      if (ctx.path.startsWith("/sign-in/") || ctx.path.startsWith("/callback/")) {
        await audit({
          actorId: newSession.user.id,
          action: "auth.login",
          targetType: "user",
          targetId: newSession.user.id,
        });
      } else if (ctx.path.startsWith("/sign-up/")) {
        await audit({
          actorId: newSession.user.id,
          action: "auth.registration",
          targetType: "user",
          targetId: newSession.user.id,
        });
      }
    }),
  },
  advanced: {
    cookiePrefix: "borrowbox",
    useSecureCookies: process.env.NODE_ENV === "production",
    disableCSRFCheck: false,
    disableOriginCheck: false,
    database: {
      generateId: "uuid",
      defaultFindManyLimit: 100,
      validateSchema: false,
      joins: true,
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
