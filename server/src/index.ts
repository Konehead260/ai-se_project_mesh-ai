import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import express from 'express';
import indexRouter from './routes/index.js';

import morgan from 'morgan';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { logger } from './utils/logger.js';

const app = express();


app.set('trust proxy', 1);
app.use(express.json());
app.use(morgan(process.env.NODE_ENV === 'production' ?  'production' : 'dev'));
app.use(indexRouter);

app.get("/health", (req, res): void => {
  res.status(200).json({
    "success": true,
    "data": { "status": "ok" },
    "error": null
  });
});

app.get('/test-error', () => {
  throw new Error('Test error');
});

app.use(notFoundHandler);

app.use(errorHandler);

const port = process.env.PORT || 3000;
mongoose.connect(process.env.MONGO_URI!)
  .then(() => {
    logger.info('MongoDB connected');
    app.listen(port, () => logger.info(`Server running on port ${port}`));
  })
  .catch((err) => {
    logger.error('Connection error', { error: err.message, stack: err.stack });
  });