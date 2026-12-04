import 'dotenv/config';
import app from './app.js';
import connectDatabase from './config/database.js';

const port = Number(process.env.PORT)

async function startServer() {
  try {
    // Start accepting requests only after MongoDB is connected.
    await connectDatabase();

    app.listen(port, () => {
      console.log(`CryptInfo API is listening on port ${port}`);
    });
  } catch (error) {
    // Avoid printing the connection error, which can sometimes include the URI.
    console.error(
      error.message
    );
    process.exit(1);
  }
}

startServer();
