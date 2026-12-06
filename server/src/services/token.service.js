
const jwt = require('jsonwebtoken');

function getSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET is missing or too short');
  }

  return secret;
}

// Generate a signed token for the authenticated user.
function generateToken(user) {
  return jwt.sign(
    { sub: user._id.toString() },
    getSecret(),
    {
      algorithm: 'HS256',
      expiresIn: '1h',
    }
  );
}

// Verify the signature and expiration time.
function verifyToken(token) {
  return jwt.verify(token, getSecret(), {
    algorithms: ['HS256'],
  });
}

module.exports = { generateToken, verifyToken };
