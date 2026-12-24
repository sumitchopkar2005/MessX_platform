const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  mess: { type: mongoose.Schema.Types.ObjectId, ref: 'Mess', required: true },
  type: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

counterSchema.index({ mess: 1, type: 1 }, { unique: true });

counterSchema.statics.next = async function next(messId, type, options = {}) {
  const doc = await this.findOneAndUpdate(
    { mess: messId, type },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true, session: options.session }
  );
  return doc.seq;
};

module.exports = mongoose.model('Counter', counterSchema);
