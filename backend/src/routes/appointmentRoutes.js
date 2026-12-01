
import { Router } from 'express';

import {
    createAppointment,
    getAppointmentById,
    getAppointments,
    getAppointmentsByClientId,
    updateAppointment,
    updateAppointmentStatus,
    updateAppointmentPayment,
    deleteAppointment
} from '../controllers/appointmentController.js';
import { getAppointmentTimerHistory, getAppointmentTimers, updateAppointmentTimer } from '../controllers/appointmentTimerController.js';

const router = Router();

router.get('/', getAppointments);
router.get('/timer-history', getAppointmentTimerHistory);
router.get('/client/:client_id', getAppointmentsByClientId);
router.get('/:id/timers', getAppointmentTimers);
router.get('/:id', getAppointmentById);

router.post('/', createAppointment);

router.put('/:id', updateAppointment);

router.patch('/:id/status', updateAppointmentStatus);
router.patch('/:id/payment', updateAppointmentPayment);
router.patch('/:id/timers/:phase', updateAppointmentTimer);

router.delete('/:id', deleteAppointment);

export default router;
