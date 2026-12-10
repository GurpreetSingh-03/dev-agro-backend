const express = require('express');
const ensureDbMiddleware = require('../middlewares/ensureDbMiddleware');

const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const permissionRoutes = require('./permissionRoutes');
const unitRoutes = require('./unitRoutes');
const productSegmentRoutes = require('./productSegmentRoutes');
const productRoutes = require('./productRoutes');
const customerRoutes = require('./customerRoutes');
const supplierRoutes = require('./supplierRoutes');
const supplierProductRoutes = require('./supplierProductRoutes');
const purchaseRoutes = require('./purchaseRoutes');
const inventoryRoutes = require('./inventoryRoutes');
const customerOrderRoutes = require('./customerOrderRoutes');
const customerPaymentRoutes = require('./customerPaymentRoutes');
const dashboardRoutes = require('./dashboardRoutes');

const router = express.Router();

router.use(ensureDbMiddleware);

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/permissions', permissionRoutes);
router.use('/units', unitRoutes);
router.use('/product-segments', productSegmentRoutes);
router.use('/products', productRoutes);
router.use('/customers', customerRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/supplier-products', supplierProductRoutes);
router.use('/purchases', purchaseRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/customer-orders', customerOrderRoutes);
router.use('/customer-payments', customerPaymentRoutes);
router.use('/dashboard', dashboardRoutes);

module.exports = router;

