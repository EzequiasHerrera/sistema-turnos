
const actions = {
  start: { from: ['idle'], to: 'running' },
  pause: { from: ['running'], to: 'paused' },
  resume: { from: ['paused'], to: 'running' },
  finish: { from: ['running', 'paused'], to: 'finished' },
  reset: { from: ['running', 'paused', 'finished'], to: 'idle' },
};

const idleTimer = { status: 'idle', elapsed_ms: 0, started_at: null, version: 0 };

const isValidId = (id) => /^\d+$/.test(id) && Number(id) > 0 && Number(id) <= 2147483647;

const getSnapshot = async (db, id) => {
  const { rows } = await db.query(`
    SELECT timer.phase, timer.status, timer.elapsed_ms, timer.started_at,
           timer.version, statement_timestamp() AS server_now
    FROM appointments
    LEFT JOIN appointment_timers AS timer ON timer.appointment_id = appointments.id
    WHERE appointments.id = $1
  `, [id]);

  if (rows.length === 0) return null;

  const timers = {};
  for (const { phase, status, elapsed_ms, started_at, version } of rows) {
    if (phase) timers[phase] = { status, elapsed_ms: Number(elapsed_ms), started_at, version };
  }

  return { timers, server_now: rows[0].server_now };
};

export const getAppointmentTimerHistory = async (req, res) => {
  try {
    const { rows } = await req.db.query(`
      SELECT timer.appointment_id, appointment.start_time, timer.phase, timer.elapsed_ms
      FROM appointment_timers AS timer
      JOIN appointments AS appointment ON appointment.id = timer.appointment_id
      WHERE timer.status = 'finished' AND appointment.status <> 'cancelled'
      ORDER BY appointment.start_time, appointment.id
    `);

    return res.set('Cache-Control', 'no-store').json(rows.map((row) => ({
      ...row,
      elapsed_ms: Number(row.elapsed_ms),
    })));
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
};

export const getAppointmentTimers = async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.sendStatus(400);

  try {
    const snapshot = await getSnapshot(req.db, id);
    if (!snapshot) return res.sendStatus(404);

    return res.set('Cache-Control', 'no-store').json(snapshot);
  } catch (error) {
    console.error(error);
    return res.sendStatus(500);
  }
};

export const updateAppointmentTimer = async (req, res) => {
  const { id, phase } = req.params;
  const { action, version } = req.body ?? {};

  if (
    !isValidId(id) || !(/^[a-z0-9_-]{1,64}$/.test(phase)) ||
    typeof action !== 'string' || !Object.hasOwn(actions, action) ||
    !Number.isInteger(version) || version < 0
  ) {
    return res.sendStatus(400);
  }

  let db;
  try {
    db = await req.db.connect();

    // Lock the appointment so the first action and simultaneous edits are serialized.
    const appointment = await db.query('SELECT id FROM appointments WHERE id = $1 FOR UPDATE', [id]);
    if (appointment.rowCount === 0) {
      await db.query('ROLLBACK');
      return res.sendStatus(404);
    }

    const definition = await db.query('SELECT phase FROM appointment_phases WHERE phase = $1', [phase]);
    if (!definition.rowCount) {
      await db.query('ROLLBACK');
      return res.sendStatus(404);
    }
    const snapshot = await getSnapshot(db, id);
    const timer = snapshot.timers[phase] ?? idleTimer;
    const transition = actions[action];

    if (timer.version !== version || !transition.from.includes(timer.status)) {
      await db.query('ROLLBACK');
      return res.status(409).json(snapshot);
    }

    const runningMs = timer.started_at ? Math.max(0, snapshot.server_now - timer.started_at) : 0;
    const nextTimer = {
      status: transition.to,
      elapsed_ms: action === 'reset' ? 0 : timer.elapsed_ms + runningMs,
      started_at: transition.to === 'running' ? snapshot.server_now : null,
      version: timer.version + 1,
    };

    await db.query(`
      INSERT INTO appointment_timers (appointment_id, phase, status, elapsed_ms, started_at, version)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (appointment_id, phase) DO UPDATE SET
        status = EXCLUDED.status,
        elapsed_ms = EXCLUDED.elapsed_ms,
        started_at = EXCLUDED.started_at,
        version = EXCLUDED.version
    `, [id, phase, nextTimer.status, nextTimer.elapsed_ms, nextTimer.started_at, nextTimer.version]);

    await db.query('COMMIT');
    snapshot.timers[phase] = nextTimer;
    return res.json(snapshot);
  } catch (error) {
    if (db) {
      try {
        await db.query('ROLLBACK');
      } catch (rollbackError) {
        db.release(rollbackError);
        db = null;
      }
    }
    console.error(error);
    return res.sendStatus(500);
  } finally {
    db?.release();
  }
};
