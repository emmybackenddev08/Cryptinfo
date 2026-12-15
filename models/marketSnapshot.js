import mongoose from 'mongoose';

const { Schema } = mongoose;

const marketSnapshotSchema = new Schema(
  {
    source: {
      type: String,
      required: true,
      enum: ['CoinGecko'],
    },
    category: {
      type: String,
      required: true,
      enum: ['solana-ecosystem'],
    },
    currency: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    page: {
      type: Number,
      required: true,
      min: 1,
    },
    perPage: {
      type: Number,
      required: true,
      min: 1,
      max: 250,
    },
    count: {
      type: Number,
      required: true,
      min: 1,
    },
    retrievedAt: {
      type: Date,
      required: true,
    },
    hashAlgorithm: {
      type: String,
      required: true,
      enum: ['SHA-256'],
    },
    fingerprint: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/,
    },
    attribution: {
      type: new Schema({
        creator: { type: String, trim: true, maxlength: 120 },
        copyrightNotice: { type: String, trim: true, maxlength: 300 },
        license: { type: String, trim: true, maxlength: 120 },
      }, { _id: false }),
      default: undefined,
    },
    solanaCluster: {
      type: String,
      enum: ['devnet'],
      default: null,
    },
    solanaTransactionSignature: {
      type: String,
      default: null,
    },
    solanaAuthorityAddress: {
      type: String,
      default: null,
    },
    solanaSubmissionStatus: {
      type: String,
      enum: ['submitted'],
      default: null,
    },
    solanaSubmittedAt: {
      type: Date,
      default: null,
    },
    marketData: {
      type: [Schema.Types.Mixed],
      required: true,
      validate: {
        validator: (records) => Array.isArray(records) && records.length > 0,
        message: 'A snapshot must contain at least one market record.',
      },
    },
  },
  { timestamps: true }
);

marketSnapshotSchema.index({ category: 1, retrievedAt: -1 });

const MarketSnapshot = mongoose.model('MarketSnapshot', marketSnapshotSchema);

export default MarketSnapshot;
