import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Por qué `androidScheme: 'http'`:
 * la API de desarrollo corre en http (http://10.0.2.2:3000 en el emulador).
 * Con el esquema por defecto (https://localhost) el WebView bloquea esas
 * llamadas como contenido mixto. Con http://localhost el origen coincide con
 * el que ya admite CORS_ORIGINS de la API.
 *
 * El tráfico sin cifrar queda limitado por network_security_config.xml:
 * en la variante release solo a 10.0.2.2 y localhost; la variante debug lo
 * abre para poder usar la IP de la PC desde un teléfono físico.
 * Una API publicada debe servirse por https.
 */
const config: CapacitorConfig = {
  appId: 'ec.rutaseloro.app',
  appName: 'Rutas de El Oro',
  webDir: 'www',
  // Por defecto ('debug') el puente escribe en logcat cada resultado de plugin, incluido
  // el JWT que Preferences devuelve al restaurar la sesión. Se depura con chrome://inspect.
  loggingBehavior: 'none',
  server: {
    androidScheme: 'http',
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
