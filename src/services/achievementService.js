const pool = require("../database/db");

const unlockAchievement = async (userId, achievementId, client = pool) => {
  const result = await client.query(
    `
    INSERT INTO "FloFlo".user_achievement
    (
      user_id,
      achievement_id,
      unlocked_at
    )
    VALUES ($1, $2, NOW())
    ON CONFLICT (user_id, achievement_id)
    DO NOTHING
    RETURNING *
    `,
    [Number(userId), Number(achievementId)],
  );

  return result.rows[0] || null;
};

const checkAndUnlockAchievements = async (userId, client = pool) => {
  const result = await client.query(
    `
    WITH newly_unlocked AS (
      INSERT INTO "FloFlo".user_achievement
      (
        user_id,
        achievement_id,
        unlocked_at
      )
      SELECT
        p.user_id,
        a.id,
        NOW()
      FROM "FloFlo".user_progress p
      CROSS JOIN "FloFlo".achievement a
      WHERE p.user_id = $1
        AND (
          CASE a.required_type
            WHEN 'points'
              THEN COALESCE(p.points, 0)
            WHEN 'completed_conversations'
              THEN COALESCE(p.completed_conversations, 0)
            WHEN 'completed_places'
              THEN COALESCE(p.completed_places, 0)
            WHEN 'completed_routines'
              THEN COALESCE(p.completed_routines, 0)
            WHEN 'completed_moods'
              THEN COALESCE(p.completed_moods, 0)
            WHEN 'level'
              THEN COALESCE(p.level, 1)
            ELSE 0
          END
        ) >= a.required_value
        AND NOT EXISTS (
          SELECT 1
          FROM "FloFlo".user_achievement ua
          WHERE ua.user_id = p.user_id
            AND ua.achievement_id = a.id
        )
      ON CONFLICT (user_id, achievement_id)
      DO NOTHING
      RETURNING achievement_id
    )
    SELECT a.*
    FROM "FloFlo".achievement a
    INNER JOIN newly_unlocked nu
      ON nu.achievement_id = a.id
    ORDER BY a.required_value ASC
    `,
    [Number(userId)],
  );

  return result.rows;
};

const getAchievementsByUser = async (userId) => {
  const result = await pool.query(
    `
    SELECT 
      a.id,
      a.name,
      a.description,
      a.icon,
      CASE 
        WHEN ua.id IS NULL THEN false
        ELSE true
      END AS unlocked,
      ua.unlocked_at
    FROM "FloFlo".achievement a
    LEFT JOIN "FloFlo".user_achievement ua
      ON ua.achievement_id = a.id
      AND ua.user_id = $1
    ORDER BY a.id;
    `,
    [Number(userId)],
  );

  return result.rows;
};

const getAchievementCountByChild = async (childId) => {
  const result = await pool.query(
    `
    SELECT COUNT(*)::integer AS count
    FROM "FloFlo".user_achievement
    WHERE user_id = $1
    `,
    [Number(childId)],
  );

  return Number(result.rows[0]?.count || 0);
};

module.exports = {
  unlockAchievement,
  checkAndUnlockAchievements,
  getAchievementsByUser,
  getAchievementCountByChild,
};
