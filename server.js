import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';
import connectDatabase from './config/database.js';

const port = Number(process.env.PORT || 3000);
let server;

async function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  process.exit(0);
}

async function startServer() {
  try {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('PORT must be an integer from 1 to 65535.');
    }

    // Start accepting requests only after MongoDB is connected.
    await connectDatabase();

    server = app.listen(port, () => {
      console.log(`CryptInfo API is listening on port ${port}`);
    });

    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    // Avoid printing the connection error, which can sometimes include the URI.
    console.error(error.message === 'PORT must be an integer from 1 to 65535.'
      ? error.message
      : 'Could not start the API. Check the MongoDB connection settings.');
    process.exit(1);
  }
}

startServer();
