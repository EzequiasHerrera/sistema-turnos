import express from 'express';
import appointmentRoutes from './routes/appointmentRoutes.js';
import clientRoutes from './routes/clientRoutes.js';
import accountRoutes, { requireAccount } from './routes/accountRoutes.js';

const app = express();
app.disable('x-powered-by');
const origin = process.env.APP_ORIGIN || (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1'
  ? 'https://sistema-turnos-xlco.vercel.app'
  : 'http://localhost:5173');

app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  if (!['GET', 'HEAD'].includes(req.method) && req.get('Origin') !== origin) {
    return res.sendStatus(403);
  }
  next();
});

app.use(express.json({ limit: '400kb' }));

app.get('/', (req, res) => res.send('Hello World!'));
app.use('/api/account', accountRoutes);
app.use('/api/appointments', requireAccount, appointmentRoutes);
app.use('/api/clients', requireAccount, clientRoutes);

const port = process.env.PORT || 3000;
app.listen(port, () => console.log('Server is running on port ' + port));
