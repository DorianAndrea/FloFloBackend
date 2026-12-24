const pool = require("../database/db");

const createHttpError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isValidId = (value) => {
  if (
    typeof value !== "string" &&
    typeof value !== "number" &&
    typeof value !== "bigint"
  ) {
    return false;
  }

  if (
    typeof value === "number" &&
    !Number.isSafeInteger(value)
  ) {
    return false;
  }

  return (
    /^\d+$/.test(String(value)) &&
    BigInt(value) > 0n &&
    BigInt(value) <= 9223372036854775807n
  );
};

const DOCUMENT_ACTIONS = Object.freeze({
  TERMS_AND_CONDITIONS: "ACCEPTED",
  PRIVACY_POLICY: "ACKNOWLEDGED",
});

// ======================================================
// Vista previa de documentos legales en desarrollo
// ======================================================

const getDraftLegalDocuments = async () => {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.LEGAL_PREVIEW_ENABLED !== "true"
  ) {
    throw createHttpError(
      "Vista previa no disponible.",
      404
    );
  }

  const result = await pool.query(`
    SELECT
      id,
      document_type,
      version,
      title,
      content,
      status,
      requires_reacceptance,
      effective_at,
      published_at

    FROM "FloFlo".privacy_legal_document

    WHERE status = 'DRAFT'
      AND version = '1.0'
      AND document_type IN (
        'TERMS_AND_CONDITIONS',
        'PRIVACY_POLICY'
      )

    ORDER BY document_type
  `);

  return result.rows;
};

// ======================================================
// Obtener documentos legales vigentes
// ======================================================

const getCurrentLegalDocuments = async () => {
  const result = await pool.query(`
    SELECT
      id,
      document_type,
      version,
      title,
      content,
      requires_reacceptance,
      effective_at,
      published_at
    FROM "FloFlo".privacy_legal_document
    WHERE status = 'PUBLISHED'
      AND published_at <= NOW()
      AND effective_at <= NOW()
    ORDER BY document_type
  `);

  return result.rows;
};

// ======================================================
// Consultar el estado legal de un usuario
// ======================================================

const getUserLegalStatus = async (userId) => {
  if (!isValidId(userId)) {
    throw createHttpError("Usuario inválido.");
  }

  const result = await pool.query(
    `
    SELECT
      d.id AS document_id,
      d.document_type,
      d.version,
      d.title,
      d.requires_reacceptance,
      a.recorded_at,
      a.action_type,
      (a.id IS NOT NULL) AS is_completed

    FROM "FloFlo".privacy_legal_document d

    LEFT JOIN "FloFlo".privacy_legal_acceptance a
      ON a.document_id = d.id
      AND a.user_id = $1
      AND a.action_type = CASE
        WHEN d.document_type = 'TERMS_AND_CONDITIONS'
          THEN 'ACCEPTED'
        WHEN d.document_type = 'PRIVACY_POLICY'
          THEN 'ACKNOWLEDGED'
      END

    WHERE d.status = 'PUBLISHED'
      AND d.published_at <= NOW()
      AND d.effective_at <= NOW()

    ORDER BY d.document_type
    `,
    [userId]
  );

  const documents = result.rows;

  const configurationReady = Object.keys(
    DOCUMENT_ACTIONS
  ).every((type) =>
    documents.some(
      (document) => document.document_type === type
    )
  );

  return {
    configuration_ready: configurationReady,

    all_completed:
      configurationReady &&
      documents.every(
        (document) => document.is_completed
      ),

    documents,
  };
};

// ======================================================
// Registrar una aceptación legal
// ======================================================

const registerLegalAcceptance = async (
  userId,
  documentId,
  actionType
) => {
  if (!isValidId(userId)) {
    throw createHttpError("Usuario inválido.");
  }

  if (!isValidId(documentId)) {
    throw createHttpError("Documento inválido.");
  }

  const client = await pool.connect();

  let releaseError;

  try {
    await client.query("BEGIN");

    const documentResult = await client.query(
      `
      SELECT
        id,
        document_type,
        version

      FROM "FloFlo".privacy_legal_document

      WHERE id = $1
        AND status = 'PUBLISHED'
        AND published_at <= NOW()
        AND effective_at <= NOW()

      FOR SHARE
      `,
      [documentId]
    );

    if (documentResult.rowCount === 0) {
      throw createHttpError(
        "El documento legal no está vigente.",
        409
      );
    }

    const document = documentResult.rows[0];

    const expectedAction =
      DOCUMENT_ACTIONS[document.document_type];

    if (actionType !== expectedAction) {
      throw createHttpError(
        "La acción no corresponde al tipo de documento."
      );
    }

    const acceptanceResult = await client.query(
      `
      INSERT INTO "FloFlo".privacy_legal_acceptance (
        user_id,
        document_id,
        action_type
      )

      VALUES ($1, $2, $3)

      ON CONFLICT (
        user_id,
        document_id,
        action_type
      )

      DO NOTHING

      RETURNING
        id,
        user_id,
        document_id,
        action_type,
        recorded_at
      `,
      [userId, documentId, actionType]
    );

    let acceptance = acceptanceResult.rows[0];

    if (!acceptance) {
      const existingResult = await client.query(
        `
        SELECT
          id,
          user_id,
          document_id,
          action_type,
          recorded_at

        FROM "FloFlo".privacy_legal_acceptance

        WHERE user_id = $1
          AND document_id = $2
          AND action_type = $3
        `,
        [userId, documentId, actionType]
      );

      acceptance = existingResult.rows[0];
    }

    if (!acceptance) {
      throw createHttpError(
        "No se pudo recuperar la aceptación legal.",
        500
      );
    }

    await client.query("COMMIT");

    return {
      already_registered:
        acceptanceResult.rowCount === 0,

      acceptance,
      document,
    };

  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      releaseError = rollbackError;
    }

    throw error;

  } finally {
    client.release(releaseError);
  }
};

// ======================================================
// Exportaciones
// ======================================================

module.exports = {
  getCurrentLegalDocuments,
  getDraftLegalDocuments,
  getUserLegalStatus,
  registerLegalAcceptance,
};