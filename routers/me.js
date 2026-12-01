import express from 'express';
import * as controller from '../controllers/meController.js';
import { requireVolunteer } from '../middlewares/volunteer.js';

const router = express.Router();

router.use(requireVolunteer);

router.get('/', controller.show);
router.post('/rotate-key', controller.rotateKey);
router.post('/password', controller.setPassword);

export default router;
