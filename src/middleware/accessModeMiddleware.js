const isTestOnlyMode = () => {
  return process.env.FLOFLO_ACCESS_MODE !== "PUBLIC";
};

const isAllowedTestUser = (userId) => {
  if (!isTestOnlyMode()) {
    return true;
  }

  const allowedIds = new Set(
    String(process.env.FLOFLO_TEST_USER_IDS || "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => /^[1-9]\d*$/.test(id))
  );

  return allowedIds.has(String(userId));
};

const requirePublicAccess = (req, res, next) => {
  if (isTestOnlyMode()) {
    return res.status(403).json({
      code: "FLOFLO_TEST_ONLY",
      message:
        "Esta funcionalidad pública se encuentra temporalmente restringida durante la etapa de pruebas de FloFlo.",
    });
  }

  return next();
};

module.exports = {
  isTestOnlyMode,
  isAllowedTestUser,
  requirePublicAccess,
};