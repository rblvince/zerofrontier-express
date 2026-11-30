import express from 'express';
import prisma from '../lib/prismaClient.js';

const router = express.Router();

// index: every category with the number of its published projects
router.get('/', async (req, res) => {
  const categories = await prisma.category.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { projects: { where: { isPublished: true } } } } },
  });
  res.json(categories.map(({ id, name, _count }) => ({ id, name, projectCount: _count.projects })));
});

export default router;
