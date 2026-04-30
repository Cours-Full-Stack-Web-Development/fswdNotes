function assertAuthenticated(req) {
  if (!req.isAuthenticated()) {
    throw new Error("Authentication required.");
  }
}

function assertRole(req, role) {
  assertAuthenticated(req);
  if (req.user.role !== role) {
    throw new Error("Forbidden for this role.");
  }
}

module.exports = {
  assertAuthenticated,
  assertRole,
};
