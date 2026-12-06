const multer = require('multer');
const ApiError = require('../helpers/apiError');

const ALLOWED_EXTENSIONS = ['.xlsx', '.xls', '.csv'];

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const fileName = file.originalname || '';
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => fileName.toLowerCase().endsWith(ext));

  if (!hasValidExt) {
    return cb(
      ApiError.badRequest('Invalid file format. Please upload an Excel (.xlsx, .xls) or CSV (.csv) file.')
    );
  }

  return cb(null, true);
};

const uploadSpreadsheet = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
  fileFilter,
});

module.exports = {
  uploadSpreadsheet,
};

