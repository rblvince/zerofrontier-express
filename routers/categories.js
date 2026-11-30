import express from 'express';

const router = express.Router();

router.get('/', (req, res) => res.send('Categories with project count')); // index

export default router;
