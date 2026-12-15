import mongoose from 'mongoose';

const { Schema } = mongoose;

const sourceLinkSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  url: {
    type: String,
    required: true,
    trim: true,
    validate: {
      validator: (value) => {
        try {
          return new URL(value).protocol === 'https:';
        } catch {
          return false;
        }
      },
      message: 'Source links must use HTTPS.',
    },
  },
}, { _id: false });

const mediaCommentarySchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  content: { type: String, required: true, maxlength: 15_000 },
  authorName: { type: String, required: true, trim: true, maxlength: 120 },
  authorRole: { type: String, default: null, trim: true, maxlength: 120 },
  sourceLinks: { type: [sourceLinkSchema], default: [] },
  relatedCoinIds: { type: [String], default: [] },
  copyrightNotice: { type: String, required: true, trim: true, maxlength: 300 },
  license: { type: String, required: true, trim: true, maxlength: 120 },
  publishedAt: { type: Date, required: true },
  hashAlgorithm: { type: String, required: true, enum: ['SHA-256'] },
  fingerprint: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
  solanaCluster: { type: String, enum: ['devnet'], default: null },
  solanaTransactionSignature: { type: String, default: null },
  solanaAuthorityAddress: { type: String, default: null },
  solanaSubmittedAt: { type: Date, default: null },
}, { timestamps: true });

mediaCommentarySchema.index({ publishedAt: -1 });

const MediaCommentary = mongoose.model('MediaCommentary', mediaCommentarySchema);

export default MediaCommentary;
