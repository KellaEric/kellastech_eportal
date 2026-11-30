// Vercel serverless entry. The Express app is created once per warm instance.
import { createApp } from '../server/app.js';
let appPromise;
export default async function handler(req, res) {
  try {
    appPromise ||= createApp();
    const app = await appPromise;
    return app(req, res);
  } catch (e) {
    appPromise = undefined;                         // allow retry on the next request (e.g. DB was briefly unreachable)
    console.error('[boot]', e.message);
    res.statusCode = 503; res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: { message: 'Service is not ready. Check server configuration and logs.', code: 'not_ready' } }));
  }
}
