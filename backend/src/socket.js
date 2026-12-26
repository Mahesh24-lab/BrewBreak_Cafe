const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { config } = require('./config/env');
const { corsOriginDelegate } = require('./config/cors');

let ioInstance = null;

function parseCookieHeader(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  cookieHeader.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const key = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(value);
    } catch (_err) {
      cookies[key] = value;
    }
  });
  return cookies;
}

function sanitizeOrderForWorker(order) {
  if (!order) return null;
  return {
    id: order.id,
    order_id: order.order_id,
    customer_name: order.customer_name,
    special_instructions: order.special_instructions,
    order_status: order.order_status,
    assigned_worker: order.assigned_worker,
    created_at: order.created_at,
    updated_at: order.updated_at,
    items: (Array.isArray(order.items) ? order.items : []).map((item) => ({
      id: item.id,
      product_name: item.product_name,
      quantity: item.quantity,
      addons_json: item.addons_json,
    })),
  };
}

function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: corsOriginDelegate,
      credentials: true,
    },
  });

  ioInstance.on('connection', (socket) => {
    // Public room for live menu stock updates
    socket.join('menu:public');

    // Staff room subscription (always prefers explicit JWT token over shared cookies)
    socket.on('staff:join', ({ token } = {}) => {
      const cookies = parseCookieHeader(socket.handshake.headers?.cookie);
      const effectiveToken =
        token ||
        cookies.bb_receptionist_token ||
        cookies.bb_worker_token ||
        cookies.bb_staff_token;
      if (!effectiveToken) return;
      try {
        const decoded = jwt.verify(effectiveToken, config.jwtSecret);
        if (decoded.role === 'RECEPTIONIST') {
          socket.join('role:RECEPTIONIST');
        } else if (decoded.role === 'WORKER') {
          socket.join('role:WORKER');
        }
      } catch (_err) {
        // Ignore invalid socket token
      }
    });

    // Customer tracking room for a specific order
    socket.on('order:subscribe', ({ orderId } = {}) => {
      if (orderId && typeof orderId === 'string') {
        socket.join(`order:${orderId.trim().toUpperCase()}`);
      }
    });
  });

  return ioInstance;
}

function getIO() {
  return ioInstance;
}

function emitOrderUpdate(order, options = {}) {
  if (!ioInstance || !order) return;
  ioInstance.to('role:RECEPTIONIST').emit('order:updated', order);
  if (
    ['ORDER_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED', 'CANCELLED', 'REJECTED'].includes(
      order.order_status
    )
  ) {
    const workerOrder = sanitizeOrderForWorker(order);
    ioInstance.to('role:WORKER').emit('order:updated', workerOrder);
    if (options.isNewlyAccepted || order.order_status === 'ORDER_ACCEPTED') {
      ioInstance.to('role:WORKER').emit('order:new', workerOrder);
    }
  }
  ioInstance.to(`order:${order.order_id}`).emit('order:status', {
    orderId: order.order_id,
    orderStatus: order.order_status,
    paymentStatus: order.payment_status,
    updatedAt: order.updated_at,
    cancellationReason: order.cancellation_reason || null,
  });
}

function emitNewOrder(order) {
  if (!ioInstance || !order) return;
  ioInstance.to('role:RECEPTIONIST').emit('order:new', order);
}

function emitProductUpdate(product) {
  if (!ioInstance) return;
  ioInstance.to('menu:public').emit('product:updated', product);
  ioInstance.to('role:RECEPTIONIST').emit('product:updated', product);
}

function emitNotificationUpdate(notification) {
  if (!ioInstance) return;
  ioInstance.to('role:RECEPTIONIST').emit('notification:updated', notification);
}

module.exports = {
  initSocket,
  getIO,
  emitOrderUpdate,
  emitNewOrder,
  emitProductUpdate,
  emitNotificationUpdate,
};
