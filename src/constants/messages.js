const MESSAGES = {
  AUTH: {
    REGISTER_SUCCESS: 'User registered successfully',
    LOGIN_SUCCESS: 'User logged in successfully',
    UNAUTHORIZED: 'Authentication required. Token missing or invalid.',
    FORBIDDEN: 'You do not have permission to access this resource.',
    TOKEN_EXPIRED: 'Session expired. Please log in again.',
    INVALID_CREDENTIALS: 'Invalid email/phone or password.',
    USER_EXISTS: 'User with this email/phone already exists.',
    USER_NOT_FOUND: 'User not found.',
  },
  COMMON: {
    HEALTH_OK: 'Server is running healthy',
    NOT_FOUND: 'Resource not found',
    INTERNAL_SERVER_ERROR: 'Internal server error occurred',
    VALIDATION_ERROR: 'Request validation failed',
  },
};

module.exports = MESSAGES;
