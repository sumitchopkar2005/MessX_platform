let ioRef = null;

function init(io) {
  ioRef = io;
}

function getIO() {
  return ioRef;
}

function emitToUser(userId, event, payload) {
  if (!ioRef) return;
  ioRef.to(`user:${String(userId)}`).emit(event, payload);
}

function emitToMess(messId, event, payload) {
  if (!ioRef) return;
  ioRef.to(`mess:${String(messId)}`).emit(event, payload);
}

module.exports = { init, getIO, emitToUser, emitToMess };
