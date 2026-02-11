import { z } from 'zod';

// --- Environment schema ---
const EnvSchema = z.object({
    DATABASE_URL: z.string().url().optional(),
    JWT_SECRET: z.string().min(32).optional(),
    PORT: z.coerce.number().default(3000),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
    REDIS_URL: z.string().url().optional(),
});

export const env = EnvSchema.parse(process.env);
export type Env = z.infer<typeof EnvSchema>;

// --- Custom error class ---
export class AppError extends Error {
    constructor(
        message: string,
        public readonly statusCode: number = 500,
        public readonly code: string = 'INTERNAL_ERROR',
    ) {
        super(message);
        this.name = 'AppError';
    }
}

// --- Common types ---
export interface ApiResponse<T = unknown> {
    data?: T;
    error?: {
        code: string;
        message: string;
    };
}
