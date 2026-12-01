import express from 'express';
import * as controller from '../controllers/authController.js';
import { loginLimit, nicknameLoginLimit } from '../middlewares/rateLimits.js';

const router = express.Router();

router.post('/', loginLimit, nicknameLoginLimit, controller.login);

export default router;
