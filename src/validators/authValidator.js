const Joi = require('joi');

const loginSchema = {
  body: Joi.object({
    name: Joi.string().trim().optional(),
    email: Joi.string().trim().optional(),
    identifier: Joi.string().trim().optional(),
    password: Joi.string().required().messages({
      'any.required': 'Password is required to log in.',
      'string.empty': 'Password cannot be empty.',
    }),
  }).or('name', 'email', 'identifier').messages({
    'object.missing': 'Please provide email or name to log in.',
  }),
};

module.exports = {
  loginSchema,
};
