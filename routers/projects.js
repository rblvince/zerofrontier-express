import express from 'express';
import * as controller from '../controllers/projectsController.js';
import { requireVolunteer, identifyVolunteer, requireCurator } from '../middlewares/volunteer.js';

const router = express.Router();

// public reads
router.get('/', controller.index);
router.get('/:id', controller.show);
router.get('/:id/missions', identifyVolunteer, controller.missions);
router.get('/:id/credits', controller.credits);

// the captain
router.post('/', requireVolunteer, controller.store);
router.post('/:id/missions', requireVolunteer, controller.storeMission);
router.put('/:id', requireVolunteer, controller.update);

// the curator
router.patch('/:id/moderate', requireVolunteer, requireCurator, controller.moderate);
router.patch('/:id/captain', requireVolunteer, requireCurator, controller.handOver);

export default router;
