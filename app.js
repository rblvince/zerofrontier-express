import express from 'express';
import cors from 'cors';
import categoriesRouter from './routers/categories.js';
import projectsRouter from './routers/projects.js';
import missionsRouter from './routers/missions.js';
import volunteersRouter from './routers/volunteers.js';
import meRouter from './routers/me.js';
import curatorRouter from './routers/curator.js';
import loginRouter from './routers/login.js';
import notFound from './middlewares/notFound.js';
import errorHandler from './middlewares/errorHandler.js';
import { writeLimit } from './middlewares/rateLimits.js';

const app = express();
const port = process.env.PORT ?? 3000;

// Before every route: the browser hands an answer to the frontend only if its origin is named here,
// and a write carries the volunteer key in a custom header that must be allowed too.
app.use(cors({
  origin: process.env.FRONTEND_URL,
  allowedHeaders: ['Content-Type', 'X-Volunteer-Key'],
}));
app.use(express.static('public'));
app.use(express.json());
app.use(writeLimit);

app.get('/', (req, res) => {
  res.send('Zero Frontier API — the map ends here. Keep walking.');
});

app.use('/categories', categoriesRouter);
app.use('/projects', projectsRouter);
app.use('/missions', missionsRouter);
app.use('/volunteers', volunteersRouter);
app.use('/me', meRouter);
app.use('/curator', curatorRouter);
app.use('/login', loginRouter);

// After every route: notFound is the last safety net, errorHandler catches what was thrown.
app.use(notFound);
app.use(errorHandler);

// Listen only when started with `pnpm dev`, not when the tests import the app.
if (import.meta.main) {
  app.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`);
  });
}

export default app;
