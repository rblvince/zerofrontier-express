import express from 'express';
import * as controller from '../controllers/curatorController.js';
import { requireVolunteer, requireCurator } from '../middlewares/volunteer.js';

const router = express.Router();

router.use(requireVolunteer, requireCurator);

router.get('/', controller.show);

export default router;
