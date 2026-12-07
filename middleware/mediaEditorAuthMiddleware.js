import { timingSafeEqual } from 'node:crypto';

function mediaEditorAuth(req, res, next) {
  const expectedKey = process.env.MEDIA_EDITOR_API_KEY;
  if (!expectedKey) {
    return res.status(503).json({
      error: 'Editorial publishing is not configured. Set MEDIA_EDITOR_API_KEY on the server.',
    });
  }

  const providedKey = req.get('x-media-editor-key') ?? '';
  const expectedBytes = Buffer.from(expectedKey, 'utf8');
  const providedBytes = Buffer.from(providedKey, 'utf8');
  if (expectedBytes.length < 32) {
    return res.status(503).json({ error: 'MEDIA_EDITOR_API_KEY must contain at least 32 bytes.' });
  }
  const keysMatch = expectedBytes.length === providedBytes.length
    && timingSafeEqual(expectedBytes, providedBytes);

  if (!keysMatch) {
    return res.status(401).json({ error: 'A valid media editor key is required.' });
  }

  return next();
}

export default mediaEditorAuth;
