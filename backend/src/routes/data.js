const express = require('express');
const { pool } = require('../db');
const router = express.Router();
const requireAuth = (req, res, next) => req.session.user ? next() : res.status(401).json({ error: 'Please sign in to access your AutoCare data.' });
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const [v, r, s] = await Promise.all([
      pool.query('SELECT id, make, model, year, mileage FROM vehicles WHERE user_id=$1 ORDER BY id', [userId]),
      pool.query('SELECT id, vehicle_id AS "vehicleID", vehicle_name AS "vehicleName", category, description, service_date::text AS date, mileage, cost FROM maintenance_records WHERE user_id=$1 ORDER BY service_date DESC, id DESC', [userId]),
      pool.query("SELECT id, vehicle_id AS \"vehicleID\", vehicle_name AS \"vehicleName\", category, description, schedule_type AS \"scheduleType\", due_date::text AS \"dueDate\", due_mileage AS \"dueMileage\", created_at AS \"createdAt\" FROM scheduled_maintenance WHERE user_id=$1 ORDER BY COALESCE(due_date, DATE '9999-12-31'), due_mileage, id", [userId])
    ]);
    const numeric = rows => rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, ['id', 'vehicleID', 'vehicle_id', 'year', 'mileage', 'dueMileage'].includes(key) && value !== null ? Number(value) : (key === 'cost' && value !== null ? Number(value) : value)])));
    res.json({ vehicles: numeric(v.rows), maintenanceRecords: numeric(r.rows), scheduledMaintenance: numeric(s.rows) });
  } catch (error) { next(error); }
});

// Replace this account's snapshot atomically. IDs are client-generated numeric IDs used by the current UI.
router.put('/snapshot', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const userId = req.session.user.id;
    const vehicles = Array.isArray(req.body.vehicles) ? req.body.vehicles : [];
    const records = Array.isArray(req.body.maintenanceRecords) ? req.body.maintenanceRecords : [];
    const scheduled = Array.isArray(req.body.scheduledMaintenance) ? req.body.scheduledMaintenance : [];
    if (vehicles.length > 500 || records.length > 5000 || scheduled.length > 2000) return res.status(413).json({ error: 'The submitted data exceeds AutoCare limits.' });
    const vehicleIds = new Set(vehicles.map(v => String(v.id)));
    if (records.some(r => !vehicleIds.has(String(r.vehicleID))) || scheduled.some(s => !vehicleIds.has(String(s.vehicleID)))) return res.status(400).json({ error: 'Every maintenance item must reference one of your vehicles.' });
    await client.query('BEGIN');
    await client.query('DELETE FROM scheduled_maintenance WHERE user_id=$1', [userId]);
    await client.query('DELETE FROM maintenance_records WHERE user_id=$1', [userId]);
    await client.query('DELETE FROM vehicles WHERE user_id=$1', [userId]);
    for (const v of vehicles) {
      await client.query('INSERT INTO vehicles (id,user_id,make,model,year,mileage) VALUES ($1,$2,$3,$4,$5,$6)', [v.id,userId,String(v.make),String(v.model),Number(v.year),Number(v.mileage)]);
    }
    for (const r of records) {
      await client.query('INSERT INTO maintenance_records (id,user_id,vehicle_id,vehicle_name,category,description,service_date,mileage,cost) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [r.id,userId,r.vehicleID,String(r.vehicleName || ''),String(r.category),String(r.description),r.date,Number(r.mileage),Number(r.cost)]);
    }
    for (const s of scheduled) {
      await client.query('INSERT INTO scheduled_maintenance (id,user_id,vehicle_id,vehicle_name,category,description,schedule_type,due_date,due_mileage) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [s.id,userId,s.vehicleID,String(s.vehicleName || ''),String(s.category),String(s.description),s.scheduleType,s.scheduleType === 'date' ? s.dueDate : null,s.scheduleType === 'mileage' ? Number(s.dueMileage) : null]);
    }
    await client.query('COMMIT');
    res.json({ message: 'AutoCare data saved.', counts: { vehicles: vehicles.length, maintenanceRecords: records.length, scheduledMaintenance: scheduled.length } });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    if (error.code === '23503' || error.code === '23514' || error.code === '22P02') return res.status(400).json({ error: 'Some submitted vehicle or maintenance information is invalid.' });
    next(error);
  } finally { client.release(); }
});
module.exports = router;
