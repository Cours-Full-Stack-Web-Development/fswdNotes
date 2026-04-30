const session = require("express-session");
const passport = require("passport");
const LocalStrategy = require("passport-local").Strategy;
const bcrypt = require("bcryptjs");

function configurePassport(users) {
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
}

function applyAuthMiddleware(app) {
  app.use(
    session({
      secret: process.env.SESSION_SECRET || "dev-session-secret",
      resave: false,
      saveUninitialized: false,
    }),
  );
  app.use(passport.initialize());
  app.use(passport.session());
}

async function authenticateLocalUser(req, res, email, password) {
  return new Promise((resolve, reject) => {
    req.body = { email, password };
    passport.authenticate("local", (error, user, info = {}) => {
      if (error) return reject(error);
      if (!user) return reject(new Error(info.message || "Login failed."));

      return req.logIn(user, (loginError) => {
        if (loginError) return reject(loginError);
        return resolve(user);
      });
    })(req, res, reject);
  });
}

module.exports = {
  configurePassport,
  applyAuthMiddleware,
  authenticateLocalUser,
};
