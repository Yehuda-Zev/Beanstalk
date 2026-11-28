// The address this site is reached at: BASE_URL in production, localhost while developing.
module.exports = () => (process.env.NODE_ENV === 'production'
  ? (process.env.BASE_URL || '').replace(/\/$/, '')
  : (process.env.BASE_URL_LOCAL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, ''));
