import express from 'express';
import * as controller from '../controllers/volunteersController.js';
import { nicknameLimit } from '../middlewares/rateLimits.js';

const router = express.Router();

router.post('/', nicknameLimit, controller.store);

export default router;
