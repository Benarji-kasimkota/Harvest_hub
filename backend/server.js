const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

// Fail fast with a clear message instead of crashing on the first login
const missing = ['MONGO_URI', 'JWT_SECRET'].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`❌ Missing required environment variables: ${missing.join(', ')}. Copy backend/.env.example to backend/.env and fill them in.`);
  process.exit(1);
}

const app = require('./app');

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.log('❌ MongoDB Error:', err));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
