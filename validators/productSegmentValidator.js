const Joi = require('joi');
const { STATUS } = require('../constants/appConstants');

const createSegmentSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(150).required().messages({
      'any.required': 'Segment name is required.',
      'string.empty': 'Segment name cannot be empty.',
      'string.min': 'Segment name must be at least 2 characters.',
      'string.max': 'Segment name cannot exceed 150 characters.',
    }),
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).default(STATUS.ACTIVE),
  }),
};

const updateSegmentSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(150).optional(),
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).optional(),
  }),
};

module.exports = {
  createSegmentSchema,
  updateSegmentSchema,
};
