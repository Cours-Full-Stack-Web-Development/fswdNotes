const bcrypt = require("bcryptjs");

function createResolvers({
  users,
  notes,
  getNextUserId,
  getNextNoteId,
  isValidEmail,
  getPasswordPolicyErrors,
  authenticateLocalUser,
}) {
  return {
    Query: {
      me: (_parent, _args, ctx) => {
        if (!ctx.isAuthenticated) return null;
        return {
          id: ctx.user.id,
          email: ctx.user.email,
          role: ctx.user.role,
        };
      },
      notes: (_parent, _args, ctx) => {
        const viewer = ctx.requireAuth();
        const viewerEmail = viewer.email;
        return notes.filter(
          (note) =>
            note.createdByUserId === viewer.id ||
            note.sharedWithEmails.includes(viewerEmail),
        );
      },
      adminMessage: (_parent, _args, ctx) => {
        ctx.requireRole("admin");
        return "Admin-only endpoint: authorization succeeded.";
      },
      adminUsers: (_parent, _args, ctx) => {
        ctx.requireRole("admin");
        return users.map((user) => ({
          id: user.id,
          email: user.email,
          role: user.role,
        }));
      },
    },
    Mutation: {
      register: async (_parent, args) => {
        const normalizedEmail = String(args.email).trim().toLowerCase();
        const password = String(args.password);

        if (!isValidEmail(normalizedEmail)) {
          throw new Error("Please provide a valid email.");
        }

        const passwordErrors = getPasswordPolicyErrors(password);
        if (passwordErrors.length > 0) {
          throw new Error(
            `Password does not meet policy: ${passwordErrors.join(" ")}`,
          );
        }

        const existingUser = users.find((u) => u.email === normalizedEmail);
        if (existingUser) {
          throw new Error("Email is already registered.");
        }

        const passwordHash = await bcrypt.hash(password, 10);
        const newUser = {
          id: getNextUserId(),
          email: normalizedEmail,
          passwordHash,
          role: args.role === "admin" ? "admin" : "user",
        };
        users.push(newUser);

        return {
          message: "User registered successfully.",
          user: { id: newUser.id, email: newUser.email, role: newUser.role },
        };
      },
      login: async (_parent, args, ctx) => {
        const user = await authenticateLocalUser(
          ctx.req,
          ctx.res,
          String(args.email),
          String(args.password),
        );
        return {
          message: "Logged in successfully.",
          user: { id: user.id, email: user.email, role: user.role },
        };
      },
      logout: async (_parent, _args, ctx) => {
        await new Promise((resolve, reject) => {
          ctx.req.logout((error) => {
            if (error) return reject(error);
            return resolve();
          });
        });

        await new Promise((resolve) => {
          ctx.req.session.destroy(() => resolve());
        });

        ctx.res.clearCookie("connect.sid");
        return "Logged out.";
      },
      createNote: (_parent, args, ctx) => {
        const viewer = ctx.requireAuth();
        const normalizedTitle = String(args.title).trim();
        const normalizedText = String(args.text).trim();

        if (!normalizedTitle) {
          throw new Error("Title is required.");
        }

        if (!normalizedText) {
          throw new Error("Text is required.");
        }

        const sharedWithEmails = Array.isArray(args.sharedWithEmails)
          ? args.sharedWithEmails
          : [];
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
          throw new Error(`Invalid shared email: ${invalidEmail}`);
        }

        const note = {
          id: getNextNoteId(),
          title: normalizedTitle,
          text: normalizedText,
          sharedWithEmails: normalizedSharedWithEmails,
          createdByUserId: viewer.id,
          createdByEmail: viewer.email,
        };
        notes.push(note);
        return note;
      },
    },
  };
}

module.exports = {
  createResolvers,
};
