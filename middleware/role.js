// Role checking middleware
const checkRole = (allowedRoles) => {
  const normalizedAllowed = allowedRoles.map((r) => String(r).trim().toLowerCase());

  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({ message: "Unauthorized. Role is missing." });
    }

    const userRole = String(req.user.role).trim().toLowerCase();
    if (!normalizedAllowed.includes(userRole)) {
      return res.status(403).json({ message: "Forbidden. Insufficient permissions." });
    }

    next();
  };
};

module.exports = checkRole;
