import express from 'express';

const router = express.Router();

// A mission moves DRAFT → OPEN → TAKEN → IN_REVIEW → DONE; each step is its own action.
router.patch('/:id/open', (req, res) => res.send(`Open mission ${req.params.id}`));
router.patch('/:id/take', (req, res) => res.send(`Take mission ${req.params.id}`));
router.patch('/:id/deliver', (req, res) => res.send(`Deliver mission ${req.params.id}`));
router.patch('/:id/release', (req, res) => res.send(`Release mission ${req.params.id}`));
router.patch('/:id/review', (req, res) => res.send(`Review mission ${req.params.id}`));

export default router;
