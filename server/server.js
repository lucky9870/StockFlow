const app = require('./app');
const connectDB = require('./config/db');
const env = require('./config/env');

async function startServer() {
  try {
    await connectDB();
    app.listen(env.port, () => {
      console.log(`StockFlow API server running on http://localhost:${env.port} (${env.nodeEnv})`);
    });
  } catch (err) {
    console.error('Failed to start StockFlow server:', err.message);
    process.exit(1);
  }
}

startServer();
