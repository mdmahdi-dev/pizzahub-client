
import { after } from "next/server";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { MongoClient } from "mongodb";
import { Resend } from "resend";
import { jwt } from "better-auth/plugins";

const mongoUri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME || "pizzahub";
const authSecret = process.env.BETTER_AUTH_SECRET;
const authUrl = process.env.BETTER_AUTH_URL;

const resendApiKey = process.env.RESEND_API_KEY;
const resendFromEmail =
  process.env.RESEND_FROM_EMAIL ||
  "PizzaHub <onboarding@resend.dev>";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

const socialProviders =
  googleClientId && googleClientSecret
    ? {
        google: {
          clientId: googleClientId,
          clientSecret: googleClientSecret,
        },
      }
    : {};

if (!mongoUri) {
  throw new Error("MONGODB_URI is missing.");
}

if (!authSecret) {
  throw new Error("BETTER_AUTH_SECRET is missing.");
}

if (!authUrl) {
  throw new Error("BETTER_AUTH_URL is missing.");
}

// Reuse the MongoDB client during Next.js development.
const globalForMongo = globalThis as typeof globalThis & {
  mongoClient?: MongoClient;
};

const mongoClient =
  globalForMongo.mongoClient ?? new MongoClient(mongoUri);

if (process.env.NODE_ENV !== "production") {
  globalForMongo.mongoClient = mongoClient;
}

const database = mongoClient.db(dbName);

const resend = resendApiKey
  ? new Resend(resendApiKey)
  : null;

export const auth = betterAuth({
  appName: "PizzaHub",
  baseURL: authUrl,
  secret: authSecret,

  database: mongodbAdapter(database, {
    client: mongoClient,
  }),

  socialProviders,

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,

    // Reset links stay valid for one hour.
    resetPasswordTokenExpiresIn: 60 * 60,

    // Invalidate existing sessions after a successful reset.
    revokeSessionsOnPasswordReset: true,

    // Send password reset links through Resend.
    sendResetPassword: async ({ user, url }) => {
      if (!resend) {
        console.error(
          "PizzaHub password reset email skipped: RESEND_API_KEY is missing."
        );
        return;
      }

      const resendClient = resend;

      // Send email after the authentication response.
      after(async () => {
        try {
          const { error } = await resendClient.emails.send({
            from: resendFromEmail,
            to: user.email,
            subject: "Reset your PizzaHub password",

            html: `
              <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 30px; color: #292524;">
                <h1 style="color: #f97316;">PizzaHub</h1>

                <h2>Reset your password</h2>

                <p>
                  We received a request to reset your PizzaHub account password.
                </p>

                <p>
                  Click the button below to choose a new password.
                </p>

                <a
                  href="${url.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"
                  style="display: inline-block; padding: 13px 24px; background: #f97316; color: white; text-decoration: none; border-radius: 8px; font-weight: bold;"
                >
                  Reset Password
                </a>

                <p style="margin-top: 25px; color: #78716c; font-size: 13px;">
                  This link expires after one hour.
                  If you did not request this reset, you can ignore this email.
                </p>
              </div>
            `,

            text: `
              Reset your PizzaHub password:

              ${url}

              This link expires after one hour.
              If you did not request this reset, ignore this email.
            `,
          });

          if (error) {
            console.error("PizzaHub password reset email failed:", error);
          }
        } catch (error) {
          console.error("PizzaHub email delivery error:", error);
        }
      });
    },
  },

  user: {
    modelName: "users",
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "customer",
        input: false,
      },
      isBlocked: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
      businessName: {
        type: "string",
        required: false,
        input: false,
      },
      subscriptionPlan: {
        type: "string",
        required: false,
        defaultValue: "free",
        input: false,
      },
      subscriptionExpiresAt: {
        type: "date",
        required: false,
        input: false,
      },
    },
  },

  session: {
    modelName: "sessions",
  },

  account: {
    modelName: "accounts",

    // Link Google sign-ins to an existing user document with the same
    // verified email instead of creating a duplicate account.
    // Email/password sign-ups are not email-verified locally, so allow
    // linking only for the trusted Google provider.
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
      requireLocalEmailVerified: false,
    },
  },

  verification: {
    modelName: "verifications",
  },

  plugins: [
    jwt({
      jwt: {
        definePayload: ({ user }) => ({
          id: user.id,
          email: user.email,
          role: user.role,
          isBlocked: user.isBlocked,
        }),
      },
    }),
  ],
});
