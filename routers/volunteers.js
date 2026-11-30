import express from 'express';

const router = express.Router();

router.post('/', (req, res) => res.send(`New volunteer ${req.body?.nickname ?? ''}`.trim())); // store

export default router;
