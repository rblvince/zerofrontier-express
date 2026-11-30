import express from 'express';

const router = express.Router();

router.get('/', (req, res) => res.send('Published projects'));                              // index
router.get('/:id', (req, res) => res.send(`Project ${req.params.id}`));                     // show
router.get('/:id/missions', (req, res) => res.send(`Missions of project ${req.params.id}`));
router.get('/:id/credits', (req, res) => res.send(`Credits of project ${req.params.id}`));
router.post('/', (req, res) => res.send('Propose a project'));                              // store
router.post('/:id/missions', (req, res) => res.send(`New draft mission in project ${req.params.id}`));
router.put('/:id', (req, res) => res.send(`Edit project ${req.params.id}`));                // update
router.patch('/:id/moderate', (req, res) => res.send(`Moderate project ${req.params.id}`));
router.patch('/:id/captain', (req, res) => res.send(`Hand over project ${req.params.id}`));

export default router;
