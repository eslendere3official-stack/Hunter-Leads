import { config } from 'dotenv';

// Los scripts de npm se ejecutan dentro del paquete; el .env compartido está en la raíz.
config({ path: ['.env', '../../.env'], quiet: true });
