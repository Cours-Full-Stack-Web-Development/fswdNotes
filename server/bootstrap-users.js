const bcrypt = require("bcryptjs");

const BOOTSTRAP_PASSWORD = "Test#1234";
const BOOTSTRAP_EMAILS = [
  "alice@example.com",
  "bob@example.com",
  "cathy@example.com",
  "david@example.com",
];
const ADMIN_BOOTSTRAP_EMAIL = "admin@example.com";

async function bootstrapUsers(users, getNextUserId) {
  const passwordHash = await bcrypt.hash(BOOTSTRAP_PASSWORD, 10);

  for (const email of BOOTSTRAP_EMAILS) {
    const normalizedEmail = email.toLowerCase();
    const alreadyExists = users.some((user) => user.email === normalizedEmail);

    if (alreadyExists) continue;

    users.push({
      id: getNextUserId(),
      email: normalizedEmail,
      passwordHash,
      role: "user",
    });
  }

  const normalizedAdminEmail = ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
  const existingAdmin = users.find((user) => user.email === normalizedAdminEmail);
  if (!existingAdmin) {
    users.push({
      id: getNextUserId(),
      email: normalizedAdminEmail,
      passwordHash,
      role: "admin",
    });
  }
}

module.exports = {
  bootstrapUsers,
  BOOTSTRAP_PASSWORD,
  BOOTSTRAP_EMAILS,
  ADMIN_BOOTSTRAP_EMAIL,
};
