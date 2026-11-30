import express from 'express';
import * as controller from '../controllers/missionsController.js';
import { requireVolunteer } from '../middlewares/volunteer.js';

const router = express.Router();

// public: the board of open missions
router.get('/', controller.board);

router.use(requireVolunteer);

router.patch('/:id/open', controller.open);
router.patch('/:id/take', controller.take);
router.patch('/:id/deliver', controller.deliver);
router.patch('/:id/release', controller.release);
router.patch('/:id/review', controller.review);

export default router;
