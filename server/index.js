const express = require("express");
const cors = require("cors");
const session = require("express-session");
const passport = require("passport");
const LocalStrategy = require("passport-local").Strategy;
const bcrypt = require("bcryptjs");
const { bootstrapUsers } = require("./bootstrap-users");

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

passport.use(
  new LocalStrategy(
    { usernameField: "email", passwordField: "password" },
    async (email, password, done) => {
      try {
        const user = users.find((u) => u.email === email.toLowerCase());
        if (!user) {
          return done(null, false, { message: "Invalid email or password." });
        }

        const isMatch = await bcrypt.compare(password, user.passwordHash);
        if (!isMatch) {
          return done(null, false, { message: "Invalid email or password." });
        }

        return done(null, user);
      } catch (error) {
        return done(error);
      }
    },
  ),
);

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser((id, done) => {
  const user = users.find((u) => u.id === id);
  done(null, user || false);
});

app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  }),
);
app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-session-secret",
    resave: false,
    saveUninitialized: false,
  }),
);
app.use(passport.initialize());
app.use(passport.session());

function requireAuth(req, res, next) {
  if (req.isAuthenticated()) return next();
  return res.status(401).json({ message: "Authentication required." });
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Authentication required." });
    }
    if (req.user.role !== role) {
      return res.status(403).json({ message: "Forbidden for this role." });
    }
    return next();
  };
}

app.get("/api/hello", (_req, res) => {
  res.json({ message: "Hello from Express server!" });
});

app.post("/api/auth/register", async (req, res) => {
  const { email = "", password = "", role = "user" } = req.body;
  const normalizedEmail = String(email).trim().toLowerCase();

  if (!isValidEmail(normalizedEmail)) {
    return res.status(400).json({ message: "Please provide a valid email." });
  }

  const passwordErrors = getPasswordPolicyErrors(String(password));
  if (passwordErrors.length > 0) {
    return res.status(400).json({
      message: "Password does not meet policy.",
      passwordPolicyErrors: passwordErrors,
    });
  }

  const existingUser = users.find((u) => u.email === normalizedEmail);
  if (existingUser) {
    return res.status(409).json({ message: "Email is already registered." });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const newUser = {
    id: getNextUserId(),
    email: normalizedEmail,
    passwordHash,
    role: role === "admin" ? "admin" : "user",
  };
  users.push(newUser);

  return res.status(201).json({
    message: "User registered successfully.",
    user: { id: newUser.id, email: newUser.email, role: newUser.role },
  });
});

app.post("/api/auth/login", (req, res, next) => {
  passport.authenticate("local", (error, user, info) => {
    if (error) return next(error);
    if (!user) {
      return res.status(401).json({ message: info.message });
    }

    return req.logIn(user, (loginError) => {
      if (loginError) return next(loginError);
      return res.json({
        message: "Logged in successfully.",
        user: { id: user.id, email: user.email, role: user.role },
      });
    });
  })(req, res, next);
});

app.post("/api/auth/logout", (req, res, next) => {
  req.logout((error) => {
    if (error) return next(error);
    req.session.destroy(() => {
      res.clearCookie("connect.sid");
      res.json({ message: "Logged out." });
    });
  });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({
    user: { id: req.user.id, email: req.user.email, role: req.user.role },
  });
});

app.get("/api/notes", requireAuth, (req, res) => {
  const viewerEmail = req.user.email;
  const visibleNotes = notes.filter(
    (note) =>
      note.createdByUserId === req.user.id ||
      note.sharedWithEmails.includes(viewerEmail),
  );

  res.json({ notes: visibleNotes });
});

app.post("/api/notes", requireAuth, (req, res) => {
  const { title = "", text = "", sharedWithEmails = [] } = req.body;
  const normalizedTitle = String(title).trim();
  const normalizedText = String(text).trim();

  if (!normalizedTitle) {
    return res.status(400).json({ message: "Title is required." });
  }

  if (!normalizedText) {
    return res.status(400).json({ message: "Text is required." });
  }

  if (!Array.isArray(sharedWithEmails)) {
    return res
      .status(400)
      .json({ message: "sharedWithEmails must be an array of emails." });
  }

  const normalizedSharedWithEmails = [
    ...new Set(
      sharedWithEmails
        .map((email) => String(email).trim().toLowerCase())
        .filter((email) => email.length > 0),
    ),
  ];

  const invalidEmail = normalizedSharedWithEmails.find(
    (email) => !isValidEmail(email),
  );
  if (invalidEmail) {
    return res
      .status(400)
      .json({ message: `Invalid shared email: ${invalidEmail}` });
  }

  const note = {
    id: getNextNoteId(),
    title: normalizedTitle,
    text: normalizedText,
    sharedWithEmails: normalizedSharedWithEmails,
    createdByUserId: req.user.id,
    createdByEmail: req.user.email,
  };
  notes.push(note);

  return res.status(201).json({ note });
});

app.get("/api/admin", requireRole("admin"), (_req, res) => {
  res.json({ message: "Admin-only endpoint: authorization succeeded." });
});

app.get("/api/admin/users", requireRole("admin"), (_req, res) => {
  const registeredUsers = users.map((user) => ({
    id: user.id,
    email: user.email,
    role: user.role,
  }));

  res.json({ users: registeredUsers });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: "Internal server error." });
});

async function startServer() {
  await bootstrapUsers(users, getNextUserId);

  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
