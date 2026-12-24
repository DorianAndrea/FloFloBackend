const privacyService = require("../services/privacyService");

// ======================================================
// Manejo de errores
// ======================================================

const handleError = (res, error) => {
  const statusCode = error.statusCode;

  if (
    Number.isInteger(statusCode) &&
    statusCode >= 400 &&
    statusCode < 500
  ) {
    return res.status(statusCode).json({
      message: error.message,
    });
  }

  console.error("Error en Privacy & Consent:", error.code || "INTERNAL_ERROR");

  return res.status(500).json({
    message: "Ocurrió un error en el módulo de privacidad.",
  });
};

// ======================================================
// Obtener documentos legales vigentes
// ======================================================

const getCurrentLegalDocuments = async (req, res) => {
  try {
    const documents =
      await privacyService.getCurrentLegalDocuments();

    return res.status(200).json({
      documents,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// ======================================================
// Consultar estado legal del usuario autenticado
// ======================================================

const getMyLegalStatus = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        message: "Usuario no autenticado.",
      });
    }

    res.set("Cache-Control", "no-store");

    const status =
      await privacyService.getUserLegalStatus(userId);

    return res.status(200).json(status);

  } catch (error) {
    return handleError(res, error);
  }
};

// ======================================================
// Registrar aceptación de un documento legal
// ======================================================

const registerLegalAcceptance = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        message: "Usuario no autenticado.",
      });
    }

    res.set("Cache-Control", "no-store");

    const { document_id, action_type } = req.body || {};

    if (!document_id || !action_type) {
      return res.status(400).json({
        message: "Debes indicar el documento y la acción.",
      });
    }

    const result =
      await privacyService.registerLegalAcceptance(
        userId,
        document_id,
        action_type
      );

    return res
      .status(result.already_registered ? 200 : 201)
      .json({
        message: result.already_registered
          ? "El registro legal ya existe."
          : "Registro legal guardado correctamente.",

        ...result,
      });

  } catch (error) {
    return handleError(res, error);
  }
};

// ======================================================
// Vista previa de documentos legales
// ======================================================

const getDraftLegalDocuments = async (req, res) => {
  try {
    const documents =
      await privacyService.getDraftLegalDocuments();

    res.set("Cache-Control", "no-store");

    return res.status(200).json({
      preview: true,
      documents,
    });

  } catch (error) {
    console.error("Error en vista previa legal:", error);

    return res.status(error.statusCode || 500).json({
      message: error.statusCode === 404
        ? "Vista previa no disponible."
        : "Error al obtener los documentos legales.",
    });
  }
};

// ======================================================
// Exportaciones
// ======================================================

module.exports = {
  getCurrentLegalDocuments,
  getDraftLegalDocuments,
  getMyLegalStatus,
  registerLegalAcceptance,
};