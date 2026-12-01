import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });

let prisma;

export const maxDatabaseInt = 2147483647;

export function database() {
    if (!prisma) {
        const connectionString = process.env.DATABASE_URL;
        if (!connectionString) throw new Error('DATABASE_URL ausente.');
        const adapter = new PrismaPg({ connectionString, max: 4, connectionTimeoutMillis: 5000 });
        prisma = new PrismaClient({ adapter, errorFormat: 'minimal' });
    }
    return prisma;
}
