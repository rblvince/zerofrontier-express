import express from 'express';

const router = express.Router();

router.get('/', (req, res) => res.send('My missions, my projects, my review queue'));
router.post('/rotate-key', (req, res) => res.send('New key, the old one stops working'));

export default router;
