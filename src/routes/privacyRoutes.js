const express = require("express");

const privacyController = require("../controllers/privacyController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// ======================================================
// Rutas públicas
// ======================================================

router.get(
  "/documents",
  privacyController.getCurrentLegalDocuments
);

// ======================================================
// Vista previa exclusiva de desarrollo
// ======================================================

if (
  process.env.NODE_ENV === "development" &&
  process.env.LEGAL_PREVIEW_ENABLED === "true"
) {
  router.get(
    "/documents/preview",
    authMiddleware,
    privacyController.getDraftLegalDocuments
  );
}

// ======================================================
// Rutas protegidas
// ======================================================

router.get(
  "/status",
  authMiddleware,
  privacyController.getMyLegalStatus
);

router.post(
  "/acceptance",
  authMiddleware,
  privacyController.registerLegalAcceptance
);

module.exports = router;