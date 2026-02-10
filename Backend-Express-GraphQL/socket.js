// socket.js
const socketIO = require('socket.io');

let io;

const init = (server) => {
    console.log('Initializing Socket.io...');
  io = socketIO(server, {
    cors: {
      origin: "*", // sau orice altă origine permisă
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"]
    }
  });
  console.log('socket.io initialized');
  io.on('connection', (socket) => {
    console.log('A client connected');
  });
  return io;
};

const getIO = () => {
  if (!io) {
    throw new Error('Socket.io not initialized!');
  }
  return io;
};

module.exports = {
  init,
  getIO
};