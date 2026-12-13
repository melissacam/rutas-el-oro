// Se ejecuta antes de cada archivo de pruebas. NODE_ENV=test hace que ConfigModule ignore api/.env,
// así ninguna prueba puede conectarse a Atlas: la URI la pone cada suite con su MongoMemoryReplSet.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'secreto-solo-para-pruebas-automatizadas-0123456789';
process.env.JWT_EXPIRES_IN = '1h';
process.env.LOGIN_RATE_LIMIT = '1000';
process.env.LOGIN_RATE_TTL_MS = '60000';
process.env.CORS_ORIGINS = 'http://localhost:8100';
