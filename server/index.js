const express = require("express");
const cors = require("cors");
const { ApolloServer } = require("@apollo/server");
const { expressMiddleware } = require("@as-integrations/express5");
const { bootstrapUsers } = require("./bootstrap-users");
const {
  configurePassport,
  applyAuthMiddleware,
  authenticateLocalUser,
} = require("./auth/passport");
const { typeDefs } = require("./graphql/schema");
const { createResolvers } = require("./graphql/resolvers");

const app = express();
const PORT = process.env.PORT || 3000;

// In-memory user store for demo purposes.
const users = [];
let nextUserId = 1;
const notes = [];
let nextNoteId = 1;

function getNextUserId() {
  return nextUserId++;
}

function getNextNoteId() {
  return nextNoteId++;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function getPasswordPolicyErrors(password) {
  const errors = [];

  if (password.length < 8)
    errors.push("Password must be at least 8 characters.");
  if (!/[A-Z]/.test(password))
    errors.push("Password must contain at least one uppercase letter.");
  if (!/[a-z]/.test(password))
    errors.push("Password must contain at least one lowercase letter.");
  if (!/[0-9]/.test(password))
    errors.push("Password must contain at least one number.");
  if (!/[^A-Za-z0-9]/.test(password))
    errors.push("Password must contain at least one special character.");

  return errors;
}

configurePassport(users);

app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  }),
);
app.use(express.json());
applyAuthMiddleware(app);

const apolloServer = new ApolloServer({
  typeDefs,
  resolvers: createResolvers({
    users,
    notes,
    getNextUserId,
    getNextNoteId,
    isValidEmail,
    getPasswordPolicyErrors,
    authenticateLocalUser,
  }),
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: "Internal server error." });
});

async function startServer() {
  await bootstrapUsers(users, getNextUserId);
  await apolloServer.start();

  app.use(
    "/graphql",
    expressMiddleware(apolloServer, {
      context: async ({ req, res }) => {
        const user = req.isAuthenticated?.() ? req.user : null;
        return {
          req,
          res,
          user,
          isAuthenticated: Boolean(user),
          requireAuth: () => {
            if (!user) {
              throw new Error("Authentication required.");
            }
            return user;
          },
          requireRole: (role) => {
            if (!user) {
              throw new Error("Authentication required.");
            }
            if (user.role !== role) {
              throw new Error("Forbidden for this role.");
            }
            return user;
          },
        };
      },
    }),
  );

  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
