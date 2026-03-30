const express = require('express');
const Order = require('../models/order');
const Product = require('../models/product');
const auth = require('../middleware/auth');

const router = express.Router();

// POST /api/orders  — crear orden
router.post('/', auth, async (req, res) => {
  try {
    const { items, shippingAddress } = req.body;

    // Calcular total y verificar stock
    let total = 0;
    const enrichedItems = [];

    for (const item of items) {
      const product = await Product.findById(item.product);
      if (!product) return res.status(404).json({ error: `Producto ${item.product} no encontrado` });
      if (product.stock < item.quantity) return res.status(400).json({ error: `Stock insuficiente para ${product.name}` });

      total += product.price * item.quantity;
      enrichedItems.push({ product: product._id, quantity: item.quantity, price: product.price });

      // Descontar stock
      product.stock -= item.quantity;
      await product.save();
    }

    const order = await Order.create({
      user: req.user.id,
      items: enrichedItems,
      total,
      shippingAddress
    });

    res.status(201).json(await order.populate('items.product', 'name price'));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/orders/my  — órdenes del usuario autenticado
router.get('/my', auth, async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user.id })
      .populate('items.product', 'name price imageUrl')
      .sort('-createdAt');
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orders  — todas las órdenes (solo admin)
router.get('/', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'No autorizado' });
    const orders = await Order.find()
      .populate('user', 'name email')
      .populate('items.product', 'name price')
      .sort('-createdAt');
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/orders/:id/status  — actualizar estado (solo admin)
router.patch('/:id/status', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'No autorizado' });
    const { status } = req.body;
    const order = await Order.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!order) return res.status(404).json({ error: 'Orden no encontrada' });
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
