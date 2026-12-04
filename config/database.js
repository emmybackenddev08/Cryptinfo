import mongoose from 'mongoose';

async function connectDatabase() {
  const atlasUri = process.env.ATLAS_URI;

  if (!atlasUri) {
    throw new Error('ATLAS_URI is missing from the environment');
  }

  await mongoose.connect(atlasUri, { serverSelectionTimeoutMS: 10000 });
  console.log('Connected to MongoDB');
}

export default connectDatabase;
