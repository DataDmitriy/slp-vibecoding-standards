import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from '@my-project/shared';

const app = express();

// --- Middleware ---
app.use(helmet());
app.use(
    cors({
        origin: env.ALLOWED_ORIGINS.split(','),
        credentials: true,
    }),
);
app.use(express.json());

// --- Routes ---
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/', (_req, res) => {
    res.json({ message: 'Hello from the API' });
});

// --- Start ---
app.listen(env.PORT, () => {
    console.log(`API running on http://localhost:${env.PORT}`);
});
